/*
 * setlist-core.js - czysta logika setlisty i timera.
 * Bez DOM, bez zależności. Działa w przeglądarce (window.SetlistCore) i w Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SetlistCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DATA_VERSION = 1;

  var DEFAULT_SETTINGS = {
    slotSec: 2700, // 45 minut
    alerts: [300, 120], // 5 i 2 minuty przed końcem slotu
    sound: true,
    vibrate: true,
    wakeLock: true
  };

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function clamp(n, min, max) {
    if (!isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function uid(prefix) {
    var rnd;
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      rnd = crypto.randomUUID().slice(0, 8);
    } else {
      rnd = Math.random().toString(36).slice(2, 10);
    }
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + rnd;
  }

  /* ---------- czas ---------- */

  // "4:20" -> 260, "45" -> 45, "1:02:03" -> 3723, "3,45" -> 225, "" -> null
  function parseDuration(input) {
    if (typeof input === 'number') {
      return isFinite(input) ? Math.max(0, Math.round(input)) : null;
    }
    if (typeof input !== 'string') return null;
    var s = input.trim().replace(',', ':').replace(/\s+/g, '');
    if (!s) return null;
    if (!/^\d+(:\d{1,2}){0,2}$/.test(s)) return null;
    var parts = s.split(':').map(Number);
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  // 260 -> "4:20", -80 -> "-1:20", 3723 -> "1:02:03"
  function formatClock(sec) {
    var neg = sec < 0;
    var t = Math.abs(Math.round(sec));
    var h = Math.floor(t / 3600);
    var m = Math.floor((t % 3600) / 60);
    var s = t % 60;
    var body = h > 0 ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
    return (neg ? '-' : '') + body;
  }

  // 260 -> "+4:20", -260 -> "-4:20", 0 -> "0:00"
  function formatSigned(sec) {
    var r = Math.round(sec);
    if (r > 0) return '+' + formatClock(r);
    if (r < 0) return formatClock(r);
    return '0:00';
  }

  /* ---------- setlista ---------- */

  function sumDurations(songs) {
    return (songs || []).reduce(function (acc, song) {
      var d = Number(song && song.durSec);
      return acc + (isFinite(d) && d > 0 ? d : 0);
    }, 0);
  }

  // Lista utworów faktycznie granych: w trybie "skróć set" pomijamy oznaczone.
  function effectiveSongs(songs, shorten) {
    var list = songs || [];
    if (!shorten) return list.slice();
    return list.filter(function (s) {
      return !s.skipWhenShort;
    });
  }

  function slotStatus(totalSec, slotSec) {
    var slot = Number(slotSec) || 0;
    var total = Number(totalSec) || 0;
    var diff = slot - total;
    return {
      totalSec: total,
      slotSec: slot,
      diffSec: diff,
      over: diff < 0,
      exact: diff === 0,
      fits: diff >= 0
    };
  }

  function describeSlot(totalSec, slotSec) {
    var st = slotStatus(totalSec, slotSec);
    if (st.slotSec <= 0) return 'Slot nie jest ustawiony.';
    if (st.exact) return 'Dokładnie w slocie.';
    if (st.over) return 'Przekraczasz slot o ' + formatClock(-st.diffSec) + '.';
    return 'Mieścisz się. Zapas ' + formatClock(st.diffSec) + '.';
  }

  function progressRatio(elapsedSec, totalSec) {
    var total = Number(totalSec) || 0;
    if (total <= 0) return 0;
    return clamp((Number(elapsedSec) || 0) / total, 0, 1);
  }

  /* ---------- timer liczony z timestampów ---------- */

  // timer: { accumulatedMs, startedAt }. startedAt = null oznacza pauzę.
  function timerElapsedMs(timer, now) {
    if (!timer) return 0;
    var base = Number(timer.accumulatedMs) || 0;
    var since = timer.startedAt ? Math.max(0, now - timer.startedAt) : 0;
    return Math.max(0, base + since);
  }

  // Ile zostało z utworu (może być ujemne, gdy utwór się przedłuża).
  function timerRemainingSec(songDurSec, elapsedMs) {
    return (Number(songDurSec) || 0) - (Number(elapsedMs) || 0) / 1000;
  }

  // Progi, które zostały przekroczone między dwoma pomiarami (schodząc w dół).
  // thresholds: [300, 120]. Zwraca listę przekroczonych progów, malejąco.
  function crossedAlerts(prevRemainingSec, nextRemainingSec, thresholds) {
    var list = (thresholds || []).slice().sort(function (a, b) {
      return b - a;
    });
    var out = [];
    var prev = typeof prevRemainingSec === 'number' && isFinite(prevRemainingSec) ? prevRemainingSec : null;
    var next = Number(nextRemainingSec);
    if (!isFinite(next)) return out;
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (prev === null) {
        if (next <= t) out.push(t);
      } else if (prev > t && next <= t) {
        out.push(t);
      }
    }
    return out;
  }

  // Poziom alarmu dla pozostałego czasu slotu.
  function statusLevel(remainingSec, thresholds) {
    var list = (thresholds || []).slice().sort(function (a, b) {
      return a - b;
    });
    var r = Number(remainingSec);
    if (!isFinite(r)) return 'ok';
    if (r <= 0) return 'over';
    if (!list.length) return 'ok';
    if (r <= list[0]) return 'danger';
    if (r <= list[list.length - 1]) return 'warn';
    return 'ok';
  }

  function projectEnd(nowMs, remainingSec) {
    return new Date(Number(nowMs) + Math.max(0, Number(remainingSec) || 0) * 1000);
  }

  function formatTimeOfDay(date) {
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '--:--';
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* ---------- porządkowanie danych ---------- */

  function toBool(value, fallback) {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === 1 || value === '1') return true;
    if (value === 'false' || value === 0 || value === '0') return false;
    return fallback;
  }

  function normalizeSong(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 120) : '';
    if (!title) return null;
    var dur = parseDuration(raw.durSec);
    if (dur === null && typeof raw.duration === 'string') dur = parseDuration(raw.duration);
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : uid('song'),
      title: title,
      durSec: dur === null ? 0 : dur,
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 160) : '',
      skipWhenShort: toBool(raw.skipWhenShort, false)
    };
  }

  function normalizeSetlist(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
    var songs = Array.isArray(raw.songs) ? raw.songs.map(normalizeSong).filter(Boolean) : [];
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : uid('set'),
      name: name || 'Bez nazwy',
      slotSec: (function () {
        var s = parseDuration(raw.slotSec);
        if (s === null) s = parseDuration(raw.slot);
        return s === null ? DEFAULT_SETTINGS.slotSec : s;
      })(),
      songs: songs,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
    };
  }

  function normalizeSettings(raw) {
    var s = raw && typeof raw === 'object' ? raw : {};
    var slot = parseDuration(s.slotSec);
    if (slot === null) slot = parseDuration(s.slot);
    var alerts = Array.isArray(s.alerts)
      ? s.alerts
          .map(function (v) {
            return parseDuration(v);
          })
          .filter(function (v) {
            return v !== null && v > 0;
          })
      : null;
    if (!alerts || !alerts.length) alerts = DEFAULT_SETTINGS.alerts.slice();
    alerts = alerts.sort(function (a, b) {
      return b - a;
    }).slice(0, 4);
    return {
      slotSec: slot === null ? DEFAULT_SETTINGS.slotSec : slot,
      alerts: alerts,
      sound: toBool(s.sound, DEFAULT_SETTINGS.sound),
      vibrate: toBool(s.vibrate, DEFAULT_SETTINGS.vibrate),
      wakeLock: toBool(s.wakeLock, DEFAULT_SETTINGS.wakeLock)
    };
  }

  // Przyjmuje pełny store, tablicę setlist albo pojedynczą setlistę.
  function normalizeStore(raw) {
    var source = raw;
    if (typeof source === 'string') {
      try {
        source = JSON.parse(source);
      } catch (e) {
        source = null;
      }
    }
    if (Array.isArray(source)) source = { setlists: source };
    if (!source || typeof source !== 'object') {
      return { version: DATA_VERSION, settings: normalizeSettings(null), setlists: [] };
    }
    var setlists = Array.isArray(source.setlists)
      ? source.setlists.map(normalizeSetlist).filter(Boolean)
      : [];
    var seen = {};
    setlists = setlists.filter(function (sl) {
      if (seen[sl.id]) return false;
      seen[sl.id] = true;
      return true;
    });
    return {
      version: DATA_VERSION,
      settings: normalizeSettings(source.settings),
      setlists: setlists,
      activeSetlistId: typeof source.activeSetlistId === 'string' ? source.activeSetlistId : null
    };
  }

  function newSong(title, durSec) {
    return {
      id: uid('song'),
      title: title || 'Nowy utwór',
      durSec: Number(durSec) || 0,
      note: '',
      skipWhenShort: false
    };
  }

  function newSetlist(name, slotSec) {
    return {
      id: uid('set'),
      name: name || 'Nowa setlista',
      slotSec: Number(slotSec) || DEFAULT_SETTINGS.slotSec,
      songs: [],
      updatedAt: new Date().toISOString()
    };
  }

  function reorder(list, from, to) {
    var copy = (list || []).slice();
    if (from < 0 || from >= copy.length) return copy;
    var target = clamp(to, 0, copy.length - 1);
    var item = copy.splice(from, 1)[0];
    copy.splice(target, 0, item);
    return copy;
  }

  function nextIndex(index, length) {
    return Math.min(length - 1, index + 1);
  }

  function prevIndex(index) {
    return Math.max(0, index - 1);
  }

  return {
    DATA_VERSION: DATA_VERSION,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    uid: uid,
    clamp: clamp,
    parseDuration: parseDuration,
    formatClock: formatClock,
    formatSigned: formatSigned,
    sumDurations: sumDurations,
    effectiveSongs: effectiveSongs,
    slotStatus: slotStatus,
    describeSlot: describeSlot,
    progressRatio: progressRatio,
    timerElapsedMs: timerElapsedMs,
    timerRemainingSec: timerRemainingSec,
    crossedAlerts: crossedAlerts,
    statusLevel: statusLevel,
    projectEnd: projectEnd,
    formatTimeOfDay: formatTimeOfDay,
    normalizeSong: normalizeSong,
    normalizeSetlist: normalizeSetlist,
    normalizeSettings: normalizeSettings,
    normalizeStore: normalizeStore,
    newSong: newSong,
    newSetlist: newSetlist,
    reorder: reorder,
    nextIndex: nextIndex,
    prevIndex: prevIndex
  };
});
