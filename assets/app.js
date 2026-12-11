/*
 * app.js - interfejs aplikacji Setlista.
 * Zero zależności, zero sieci (poza service workerem), dane w localStorage.
 */
(function () {
  'use strict';

  var C = window.SetlistCore;
  var STORE_KEY = 'setlista-timer:v1';
  var LIVE_KEY = 'setlista-timer:live:v1';
  var APP_VERSION = '1.0.0';

  function $(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------------- magazyn ---------------- */

  var state = loadStore();
  var ui = {
    view: 'list',
    editId: null,
    live: null,
    jumpOpen: false,
    tickHandle: null,
    saveTimer: null,
    deferredPrompt: null
  };

  function seedStore() {
    var store = C.normalizeStore(null);
    var example = C.newSetlist('Przykład: Zelene Nebo · 45 min', 2700);
    example.songs = [
      { id: C.uid('song'), title: 'Prolog', durSec: 210, note: 'samo intro', skipWhenShort: false },
      { id: C.uid('song'), title: 'Noc nad Bielskiem', durSec: 265, note: '', skipWhenShort: false },
      { id: C.uid('song'), title: 'Droga w górach', durSec: 300, note: 'dłuższe solo', skipWhenShort: true },
      { id: C.uid('song'), title: 'Cisza przed burzą', durSec: 240, note: '', skipWhenShort: false },
      { id: C.uid('song'), title: 'Powrót', durSec: 320, note: 'finał', skipWhenShort: false }
    ];
    store.setlists.push(example);
    return store;
  }

  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return seedStore();
      return C.normalizeStore(JSON.parse(raw));
    } catch (e) {
      return seedStore();
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      toast('Nie udało się zapisać. Pamięć przeglądarki może być pełna.');
    }
  }

  function saveStoreSoon() {
    if (ui.saveTimer) clearTimeout(ui.saveTimer);
    ui.saveTimer = setTimeout(function () {
      ui.saveTimer = null;
      saveStore();
    }, 300);
  }

  function findSetlist(id) {
    for (var i = 0; i < state.setlists.length; i++) {
      if (state.setlists[i].id === id) return state.setlists[i];
    }
    return null;
  }

  function touch(setlist) {
    if (setlist) setlist.updatedAt = new Date().toISOString();
  }

  /* ---------------- pomocnicze UI ---------------- */

  var toastTimer = null;
  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, 2600);
  }

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function slug(text) {
    return String(text || 'setlista')
      .toLowerCase()
      .replace(/[ąàáâã]/g, 'a')
      .replace(/[ćč]/g, 'c')
      .replace(/[ęèéêë]/g, 'e')
      .replace(/[ł]/g, 'l')
      .replace(/[ńñ]/g, 'n')
      .replace(/[óòôõö]/g, 'o')
      .replace(/[śš]/g, 's')
      .replace(/[úùûü]/g, 'u')
      .replace(/[żźž]/g, 'z')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'setlista';
  }

  function setView(name) {
    ui.view = name;
    ['list', 'edit', 'live', 'settings'].forEach(function (view) {
      var el = $('view-' + view);
      if (el) el.hidden = view !== name;
    });
    document.body.classList.toggle('is-live', name === 'live');
    var nav = document.querySelectorAll('.appbar__nav a[data-nav]');
    for (var i = 0; i < nav.length; i++) {
      var target = nav[i].getAttribute('data-nav');
      if ((name === 'settings' && target === 'settings') || (name !== 'settings' && target === 'list')) {
        nav[i].setAttribute('aria-current', 'page');
      } else {
        nav[i].removeAttribute('aria-current');
      }
    }
    window.scrollTo(0, 0);
  }

  /* ---------------- routing ---------------- */

  function route() {
    var clean = (location.hash || '#/').replace(/^#\/?/, '');
    var parts = clean.split('/').filter(Boolean);
    var name = parts[0] || 'list';
    if (name === 'edit' && parts[1]) {
      renderEditor(parts[1]);
    } else if (name === 'live' && parts[1]) {
      enterLive(parts[1], true);
    } else if (name === 'settings') {
      renderSettings();
    } else {
      renderList();
    }
  }

  function go(hash) {
    if (location.hash === hash) {
      route();
    } else {
      location.hash = hash;
    }
  }

  /* ---------------- widok: lista ---------------- */

  function renderList() {
    exitLiveCleanup();
    setView('list');
    var grid = $('setlistGrid');
    var html = '';
    var list = state.setlists.slice().sort(function (a, b) {
      return String(b.updatedAt).localeCompare(String(a.updatedAt));
    });

    list.forEach(function (sl) {
      var total = C.sumDurations(sl.songs);
      var st = C.slotStatus(total, sl.slotSec);
      var statusClass = st.exact ? 'status-exact' : st.over ? 'status-over' : 'status-ok';
      html +=
        '<article class="setlist-card" data-id="' + esc(sl.id) + '">' +
        '<h2>' + esc(sl.name) + '</h2>' +
        '<div class="setlist-card__meta">' +
        '<span>' + sl.songs.length + (sl.songs.length === 1 ? ' utwór' : ' utworów') + '</span>' +
        '<span>suma ' + C.formatClock(total) + '</span>' +
        '<span>slot ' + C.formatClock(sl.slotSec) + '</span>' +
        '</div>' +
        '<div class="setlist-card__status ' + statusClass + '">' + esc(C.describeSlot(total, sl.slotSec)) + '</div>' +
        '<div class="setlist-card__actions">' +
        '<button class="btn btn--primary btn--sm" data-act="start" type="button">Start</button>' +
        '<button class="btn btn--sm" data-act="edit" type="button">Edytuj</button>' +
        '<button class="btn btn--sm btn--ghost" data-act="export" type="button">JSON</button>' +
        '</div>' +
        '</article>';
    });

    grid.innerHTML = html;
    $('emptyState').hidden = list.length > 0;
    renderResumeCard();
  }

  function renderResumeCard() {
    var card = $('resumeCard');
    var saved = loadLiveState();
    if (!saved) {
      card.hidden = true;
      return;
    }
    var sl = findSetlist(saved.setlistId);
    if (!sl) {
      card.hidden = true;
      return;
    }
    var songs = C.effectiveSongs(sl.songs, saved.shorten);
    var song = songs[saved.index];
    card.hidden = false;
    $('resumeText').textContent =
      sl.name +
      (song ? ' · ' + song.title : '') +
      ' · na scenie ' + C.formatClock((Date.now() - saved.stageStart) / 1000);
    card.dataset.setlist = sl.id;
  }

  /* ---------------- widok: edytor ---------------- */

  function renderEditor(id) {
    var sl = findSetlist(id);
    if (!sl) {
      go('#/');
      return;
    }
    ui.editId = id;
    setView('edit');
    $('editName').value = sl.name;
    $('editSlot').value = C.formatClock(sl.slotSec);
    $('editSlot').removeAttribute('aria-invalid');
    renderSongs();
  }

  function renderSongs() {
    var sl = findSetlist(ui.editId);
    if (!sl) return;
    var list = $('songList');
    if (!sl.songs.length) {
      list.innerHTML = '<li class="empty">Pusta setlista. Dodaj pierwszy utwór.</li>';
    } else {
      list.innerHTML = sl.songs
        .map(function (song, i) {
          return (
            '<li class="song" draggable="true" data-index="' + i + '" data-id="' + esc(song.id) + '">' +
            '<span class="song__handle" aria-hidden="true" title="Przeciągnij, aby zmienić kolejność">⠿</span>' +
            '<div class="song__main">' +
            '<input class="song__title" type="text" data-field="title" value="' + esc(song.title) + '" ' +
            'aria-label="Tytuł utworu ' + (i + 1) + '" maxlength="120" autocomplete="off">' +
            '<div class="song__sub">' +
            '<input class="song__dur" type="text" inputmode="numeric" data-field="dur" value="' + esc(C.formatClock(song.durSec)) + '" ' +
            'aria-label="Czas utworu ' + (i + 1) + ' (mm:ss)" autocomplete="off">' +
            '<input class="song__note" type="text" data-field="note" value="' + esc(song.note) + '" ' +
            'aria-label="Notatka do utworu ' + (i + 1) + '" maxlength="160" placeholder="notatka (opcjonalnie)" autocomplete="off">' +
            '</div>' +
            '<label class="song__skip"><input type="checkbox" data-field="skip" ' + (song.skipWhenShort ? 'checked' : '') + '> ' +
            'pomiń w skróconym secie</label>' +
            '</div>' +
            '<div class="song__actions">' +
            '<button type="button" data-act="up" aria-label="Przesuń wyżej" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
            '<button type="button" data-act="down" aria-label="Przesuń niżej" ' + (i === sl.songs.length - 1 ? 'disabled' : '') + '>↓</button>' +
            '<button type="button" data-act="del" aria-label="Usuń utwór">✕</button>' +
            '</div>' +
            '</li>'
          );
        })
        .join('');
    }
    updateTotals();
  }

  function updateTotals() {
    var sl = findSetlist(ui.editId);
    if (!sl) return;
    var total = C.sumDurations(sl.songs);
    var st = C.slotStatus(total, sl.slotSec);
    $('editTotal').textContent = C.formatClock(total);
    var status = $('editStatus');
    status.textContent = C.describeSlot(total, sl.slotSec);
    status.className = st.exact ? 'status-exact' : st.over ? 'status-over' : 'status-ok';
  }

  function songIndexFromNode(node) {
    var li = node.closest ? node.closest('.song') : null;
    if (!li) return -1;
    return Number(li.getAttribute('data-index'));
  }

  function bindEditor() {
    var list = $('songList');

    list.addEventListener('input', function (e) {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      var li = e.target.closest('.song');
      if (!li) return;
      var index = Number(li.getAttribute('data-index'));
      var song = sl.songs[index];
      if (!song) return;
      var field = e.target.getAttribute('data-field');
      if (field === 'title') {
        song.title = e.target.value;
        touch(sl);
        saveStoreSoon();
      } else if (field === 'note') {
        song.note = e.target.value;
        touch(sl);
        saveStoreSoon();
      }
    });

    list.addEventListener('change', function (e) {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      var li = e.target.closest('.song');
      if (!li) return;
      var index = Number(li.getAttribute('data-index'));
      var song = sl.songs[index];
      if (!song) return;
      var field = e.target.getAttribute('data-field');
      if (field === 'dur') {
        var sec = C.parseDuration(e.target.value);
        if (sec === null) {
          e.target.setAttribute('aria-invalid', 'true');
          toast('Czas podaj jako mm:ss, np. 4:20');
          return;
        }
        e.target.removeAttribute('aria-invalid');
        song.durSec = sec;
        e.target.value = C.formatClock(sec);
        touch(sl);
        saveStore();
        updateTotals();
      } else if (field === 'skip') {
        song.skipWhenShort = e.target.checked;
        touch(sl);
        saveStore();
      }
    });

    list.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      var index = songIndexFromNode(btn);
      if (index < 0) return;
      var act = btn.getAttribute('data-act');
      if (act === 'up' && index > 0) {
        sl.songs = C.reorder(sl.songs, index, index - 1);
      } else if (act === 'down' && index < sl.songs.length - 1) {
        sl.songs = C.reorder(sl.songs, index, index + 1);
      } else if (act === 'del') {
        sl.songs.splice(index, 1);
      } else {
        return;
      }
      touch(sl);
      saveStore();
      renderSongs();
    });

    // przeciąganie
    var dragFrom = -1;
    list.addEventListener('dragstart', function (e) {
      var li = e.target.closest('.song');
      if (!li) return;
      dragFrom = Number(li.getAttribute('data-index'));
      li.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try {
          e.dataTransfer.setData('text/plain', String(dragFrom));
        } catch (err) {}
      }
    });
    list.addEventListener('dragend', function (e) {
      var li = e.target.closest('.song');
      if (li) li.classList.remove('is-dragging');
      var marked = list.querySelectorAll('.is-drop-target');
      for (var i = 0; i < marked.length; i++) marked[i].classList.remove('is-drop-target');
    });
    list.addEventListener('dragover', function (e) {
      var li = e.target.closest('.song');
      if (!li || dragFrom < 0) return;
      e.preventDefault();
      li.classList.add('is-drop-target');
    });
    list.addEventListener('dragleave', function (e) {
      var li = e.target.closest('.song');
      if (li) li.classList.remove('is-drop-target');
    });
    list.addEventListener('drop', function (e) {
      var li = e.target.closest('.song');
      if (!li || dragFrom < 0) return;
      e.preventDefault();
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      var to = Number(li.getAttribute('data-index'));
      sl.songs = C.reorder(sl.songs, dragFrom, to);
      dragFrom = -1;
      touch(sl);
      saveStore();
      renderSongs();
    });

    $('editName').addEventListener('input', function (e) {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      sl.name = e.target.value;
      touch(sl);
      saveStoreSoon();
    });

    $('editSlot').addEventListener('change', function (e) {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      var sec = C.parseDuration(e.target.value);
      if (sec === null || sec <= 0) {
        e.target.setAttribute('aria-invalid', 'true');
        toast('Slot podaj jako mm:ss, np. 45:00');
        return;
      }
      e.target.removeAttribute('aria-invalid');
      sl.slotSec = sec;
      e.target.value = C.formatClock(sec);
      touch(sl);
      saveStore();
      updateTotals();
    });

    $('addSong').addEventListener('click', function () {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      var song = C.newSong('Utwór ' + (sl.songs.length + 1), 240);
      sl.songs.push(song);
      touch(sl);
      saveStore();
      renderSongs();
      var rows = $('songList').querySelectorAll('.song__title');
      var last = rows[rows.length - 1];
      if (last) {
        last.focus();
        last.select();
      }
    });

    $('editStart').addEventListener('click', function () {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      if (!sl.songs.length) {
        toast('Dodaj przynajmniej jeden utwór.');
        return;
      }
      saveStore();
      go('#/live/' + sl.id);
    });

    $('exportSetlist').addEventListener('click', function () {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      download('setlista-' + slug(sl.name) + '.json', JSON.stringify(sl, null, 2));
      toast('Wyeksportowano plik JSON.');
    });

    $('duplicateSetlist').addEventListener('click', function () {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      var copy = C.normalizeSetlist(JSON.parse(JSON.stringify(sl)));
      copy.id = C.uid('set');
      copy.name = sl.name + ' (kopia)';
      copy.songs = copy.songs.map(function (s) {
        s.id = C.uid('song');
        return s;
      });
      copy.updatedAt = new Date().toISOString();
      state.setlists.push(copy);
      saveStore();
      toast('Utworzono kopię.');
      go('#/edit/' + copy.id);
    });

    $('deleteSetlist').addEventListener('click', function () {
      var sl = findSetlist(ui.editId);
      if (!sl) return;
      if (!window.confirm('Usunąć setlistę „' + sl.name + '“? Tego nie da się cofnąć.')) return;
      state.setlists = state.setlists.filter(function (item) {
        return item.id !== sl.id;
      });
      saveStore();
      toast('Setlista usunięta.');
      go('#/');
    });
  }

  /* ---------------- widok: ustawienia ---------------- */

  function renderSettings() {
    exitLiveCleanup();
    setView('settings');
    $('setSlot').value = C.formatClock(state.settings.slotSec);
    var alerts = state.settings.alerts.slice().sort(function (a, b) {
      return b - a;
    });
    $('setAlert1').value = Math.round((alerts[0] || 300) / 60);
    $('setAlert2').value = Math.round((alerts[1] || 120) / 60);
    $('setSound').checked = !!state.settings.sound;
    $('setVibrate').checked = !!state.settings.vibrate;
    $('setWakeLock').checked = !!state.settings.wakeLock;
    $('appVersion').textContent = APP_VERSION;

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      $('swStatus').textContent = 'aktywny, aplikacja działa offline';
    } else if ('serviceWorker' in navigator) {
      $('swStatus').textContent = 'rejestracja w toku (odśwież stronę)';
    } else {
      $('swStatus').textContent = 'brak wsparcia w tej przeglądarce';
    }
    $('wakeStatus').textContent = 'wakeLock' in navigator ? 'obsługiwany' : 'brak (iOS: patrz README)';
  }

  function bindSettings() {
    function saveSettings() {
      saveStore();
    }

    $('setSlot').addEventListener('change', function (e) {
      var sec = C.parseDuration(e.target.value);
      if (sec === null || sec <= 0) {
        e.target.setAttribute('aria-invalid', 'true');
        toast('Slot podaj jako mm:ss, np. 45:00');
        return;
      }
      e.target.removeAttribute('aria-invalid');
      state.settings.slotSec = sec;
      e.target.value = C.formatClock(sec);
      saveSettings();
      toast('Domyślny slot zapisany.');
    });

    function updateAlerts() {
      var a = Math.max(1, Math.min(60, Number($('setAlert1').value) || 5)) * 60;
      var b = Math.max(1, Math.min(60, Number($('setAlert2').value) || 2)) * 60;
      state.settings.alerts = [Math.max(a, b), Math.min(a, b)];
      saveSettings();
    }
    $('setAlert1').addEventListener('change', updateAlerts);
    $('setAlert2').addEventListener('change', updateAlerts);

    $('setSound').addEventListener('change', function (e) {
      state.settings.sound = e.target.checked;
      saveSettings();
    });
    $('setVibrate').addEventListener('change', function (e) {
      state.settings.vibrate = e.target.checked;
      saveSettings();
    });
    $('setWakeLock').addEventListener('change', function (e) {
      state.settings.wakeLock = e.target.checked;
      saveSettings();
    });

    $('exportAll').addEventListener('click', function () {
      download('setlisty-eksport.json', JSON.stringify(state, null, 2));
      toast('Wyeksportowano wszystkie setlisty.');
    });

    $('wipeAll').addEventListener('click', function () {
      if (!window.confirm('Usunąć wszystkie setlisty i ustawienia z tej przeglądarki?')) return;
      state = C.normalizeStore(null);
      saveStore();
      toast('Dane usunięte.');
      go('#/');
    });
  }

  /* ---------------- import ---------------- */

  function importFromFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (e) {
        toast('Nie udało się odczytać pliku JSON.');
        return;
      }
      var incoming = C.normalizeStore(parsed);
      var list = incoming.setlists;
      if (!list.length && parsed && !Array.isArray(parsed) && parsed.songs) {
        var single = C.normalizeSetlist(parsed);
        if (single) list = [single];
      }
      if (!list.length) {
        toast('W pliku nie ma setlist.');
        return;
      }
      list.forEach(function (sl) {
        if (findSetlist(sl.id)) sl.id = C.uid('set');
        state.setlists.push(sl);
      });
      saveStore();
      toast('Zaimportowano ' + list.length + (list.length === 1 ? ' setlistę.' : ' setlist(y).'));
      go('#/');
    };
    reader.onerror = function () {
      toast('Nie udało się odczytać pliku.');
    };
    reader.readAsText(file);
  }

  /* ---------------- tryb koncertu ---------------- */

  function loadLiveState() {
    try {
      var raw = localStorage.getItem(LIVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.setlistId || !data.stageStart) return null;
      if (Date.now() - data.stageStart > 24 * 3600 * 1000) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function saveLiveState() {
    if (!ui.live) return;
    try {
      localStorage.setItem(
        LIVE_KEY,
        JSON.stringify({
          setlistId: ui.live.setlistId,
          index: ui.live.index,
          songAccumMs: ui.live.songAccumMs,
          songStartedAt: ui.live.songStartedAt,
          stageStart: ui.live.stageStart,
          running: ui.live.running,
          shorten: ui.live.shorten,
          finished: ui.live.finished,
          savedAt: Date.now()
        })
      );
    } catch (e) {}
  }

  function clearLiveState() {
    try {
      localStorage.removeItem(LIVE_KEY);
    } catch (e) {}
  }

  function enterLive(id, fromRoute) {
    var sl = findSetlist(id);
    if (!sl) {
      go('#/');
      return;
    }
    if (ui.live && ui.live.setlistId === id) {
      setView('live');
      renderLive();
      return;
    }
    if (ui.live) exitLiveCleanup();

    var saved = loadLiveState();
    var restore = saved && saved.setlistId === id && !ui.forceFresh;
    ui.forceFresh = false;
    var songs = C.effectiveSongs(sl.songs, restore ? !!saved.shorten : false);

    ui.live = {
      setlistId: id,
      allSongs: sl.songs.slice(),
      songs: songs,
      index: restore ? C.clamp(Number(saved.index) || 0, 0, Math.max(0, songs.length - 1)) : 0,
      running: restore ? saved.running !== false : true,
      songAccumMs: restore ? Number(saved.songAccumMs) || 0 : 0,
      songStartedAt: !restore || saved.running !== false ? Date.now() : null,
      stageStart: restore ? Number(saved.stageStart) : Date.now(),
      shorten: restore ? !!saved.shorten : false,
      finished: restore ? !!saved.finished : false,
      lastRemaining: null,
      alertUntil: 0,
      audioCtx: null,
      wakeLock: null
    };

    var initialSlot = sl.slotSec || state.settings.slotSec;
    ui.live.lastRemaining = initialSlot - Math.max(0, (Date.now() - ui.live.stageStart) / 1000);

    setView('live');
    if (!fromRoute) history.replaceState(null, '', '#/live/' + id);
    renderLive();
    startTick();
    requestWakeLock();
    if (!restore) saveLiveState();
    // dźwięk wymaga gestu użytkownika
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) ui.live.audioCtx = new Ctx();
    } catch (e) {}
  }

  function exitLiveCleanup() {
    stopTick();
    releaseWakeLock();
    ui.live = null;
    ui.jumpOpen = false;
    document.body.classList.remove('is-live');
  }

  function currentSong() {
    if (!ui.live) return null;
    return ui.live.songs[ui.live.index] || null;
  }

  function songElapsedMs(now) {
    if (!ui.live) return 0;
    return C.timerElapsedMs(
      { accumulatedMs: ui.live.songAccumMs, startedAt: ui.live.running ? ui.live.songStartedAt : null },
      now
    );
  }

  function stageElapsedSec(now) {
    if (!ui.live) return 0;
    return Math.max(0, (now - ui.live.stageStart) / 1000);
  }

  function renderLive() {
    var live = ui.live;
    if (!live) return;
    var sl = findSetlist(live.setlistId);
    if (!sl) return;
    var slotSec = sl.slotSec || state.settings.slotSec;

    $('liveSetName').textContent = sl.name;
    $('liveSongIndex').textContent = live.songs.length
      ? Math.min(live.index + 1, live.songs.length) + ' / ' + live.songs.length
      : '0 / 0';

    var jump = $('liveJump');
    jump.innerHTML = live.songs
      .map(function (song, i) {
        return (
          '<button type="button" data-jump="' + i + '" aria-current="' + (i === live.index) + '">' +
          '<span class="t">' + (i + 1) + '. ' + esc(song.title) + '</span>' +
          '<span class="d">' + esc(C.formatClock(song.durSec)) + '</span>' +
          '</button>'
        );
      })
      .join('');
    jump.hidden = !ui.jumpOpen;
    $('liveJumpToggle').setAttribute('aria-expanded', String(ui.jumpOpen));

    var shortenBtn = $('liveShorten');
    shortenBtn.setAttribute('aria-pressed', String(!!live.shorten));

    var song = currentSong();
    if (live.finished) {
      $('liveSongIndex').textContent = 'koniec setu';
      $('liveSongTitle').textContent = 'Koniec setu';
      $('liveNext').textContent = 'Wciśnij ⏮, aby wrócić do ostatniego utworu.';
      $('liveNote').hidden = true;
      $('liveSongOf').textContent = '';
      $('livePlay').disabled = true;
      $('liveNextBtn').disabled = true;
    } else if (!song) {
      $('liveSongTitle').textContent = 'Brak utworów';
      $('liveNext').textContent = 'Dodaj utwory w edytorze.';
      $('liveNote').hidden = true;
      $('liveSongOf').textContent = '';
      $('livePlay').disabled = true;
      $('liveNextBtn').disabled = true;
    } else {
      $('liveSongTitle').textContent = song.title;
      $('liveSongOf').textContent = 'z ' + C.formatClock(song.durSec);
      $('liveNote').hidden = !song.note;
      $('liveNote').textContent = song.note ? '„' + song.note + '“' : '';
      $('livePlay').disabled = false;
      $('liveNextBtn').disabled = false;
      var next = live.songs[live.index + 1];
      $('liveNext').textContent = next
        ? 'Następny: ' + next.title + ' · ' + C.formatClock(next.durSec)
        : 'Ostatni utwór w secie';
    }

    $('livePlay').textContent = live.running ? '⏸' : '▶';
    $('livePlay').setAttribute('aria-label', live.running ? 'Pauza' : 'Wznów');
    $('livePrev').disabled = live.index === 0 && !live.finished;

    var planned = C.sumDurations(live.songs);
    var stage = stageElapsedSec(Date.now());
    $('liveHint').textContent =
      'Set: ' + C.formatClock(planned) + ' · slot ' + C.formatClock(slotSec) +
      (live.shorten ? ' · tryb skrócony' : '');

    updateLiveTimes();
  }

  function updateLiveTimes() {
    var live = ui.live;
    if (!live) return;
    var sl = findSetlist(live.setlistId);
    if (!sl) return;
    var now = Date.now();
    var slotSec = sl.slotSec || state.settings.slotSec;
    var stage = stageElapsedSec(now);
    var remaining = slotSec - stage;
    var level = C.statusLevel(remaining, state.settings.alerts);
    var liveEl = $('view-live');
    liveEl.classList.toggle('is-warn', level === 'warn');
    liveEl.classList.toggle('is-danger', level === 'danger' || level === 'over');
    liveEl.classList.toggle('is-over', level === 'over');

    $('liveSlotRemaining').textContent = C.formatClock(remaining);
    $('liveSlotBar').style.width = (C.progressRatio(stage, slotSec) * 100).toFixed(2) + '%';

    var end = C.projectEnd(now, remaining);
    $('liveStage').textContent =
      'na scenie ' + C.formatClock(stage) + ' · slot do ' + C.formatTimeOfDay(end);

    var song = currentSong();
    if (song && !live.finished) {
      var elapsedMs = songElapsedMs(now);
      var elapsedSec = elapsedMs / 1000;
      $('liveSongTime').textContent = C.formatClock(elapsedSec);
      $('liveSongTime').style.color = song.durSec && elapsedSec > song.durSec ? '#ffd479' : '';
      $('liveSongBar').style.width = (C.progressRatio(elapsedSec, song.durSec) * 100).toFixed(2) + '%';
    } else if (live.finished) {
      $('liveSongTime').textContent = C.formatClock(stage);
      $('liveSongTime').style.color = '';
      $('liveSongBar').style.width = '100%';
    }

    // alerty progowe
    var crossed = C.crossedAlerts(live.lastRemaining, remaining, state.settings.alerts);
    live.lastRemaining = remaining;
    if (crossed.length) {
      fireAlert(crossed[crossed.length - 1], remaining);
    }
    if (live.alertUntil && now > live.alertUntil) {
      $('liveAlert').hidden = true;
      live.alertUntil = 0;
    }
  }

  function fireAlert(thresholdSec, remainingSec) {
    var live = ui.live;
    if (!live) return;
    var minutes = thresholdSec / 60;
    var label =
      minutes >= 1 && thresholdSec % 60 === 0
        ? minutes + ' min do końca slotu'
        : C.formatClock(thresholdSec) + ' do końca slotu';
    var alert = $('liveAlert');
    alert.hidden = false;
    alert.dataset.level = thresholdSec <= Math.min.apply(null, state.settings.alerts) ? 'danger' : 'warn';
    alert.textContent = label + (remainingSec < 0 ? ' (slot przekroczony)' : '');
    live.alertUntil = Date.now() + 12000;

    if (state.settings.vibrate && navigator.vibrate) {
      navigator.vibrate(thresholdSec <= Math.min.apply(null, state.settings.alerts) ? [300, 120, 300, 120, 500] : [200, 120, 200]);
    }
    if (state.settings.sound) beep(thresholdSec <= Math.min.apply(null, state.settings.alerts) ? 3 : 2);
  }

  function beep(count) {
    var live = ui.live;
    if (!live) return;
    try {
      var ctx = live.audioCtx;
      if (!ctx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        ctx = live.audioCtx = new Ctx();
      }
      if (ctx.state === 'suspended') ctx.resume();
      for (var i = 0; i < count; i++) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = i === count - 1 ? 1046 : 880;
        var start = ctx.currentTime + i * 0.22;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.2);
      }
    } catch (e) {}
  }

  function startTick() {
    stopTick();
    ui.tickHandle = setInterval(updateLiveTimes, 250);
  }

  function stopTick() {
    if (ui.tickHandle) {
      clearInterval(ui.tickHandle);
      ui.tickHandle = null;
    }
  }

  function togglePlay() {
    var live = ui.live;
    if (!live) return;
    var now = Date.now();
    if (live.running) {
      live.songAccumMs = songElapsedMs(now);
      live.songStartedAt = null;
      live.running = false;
    } else {
      live.songStartedAt = now;
      live.running = true;
    }
    saveLiveState();
    renderLive();
  }

  function resetSongClock() {
    var live = ui.live;
    if (!live) return;
    live.songAccumMs = 0;
    live.songStartedAt = live.running ? Date.now() : null;
  }

  function goNext() {
    var live = ui.live;
    if (!live || !live.songs.length) return;
    if (live.index >= live.songs.length - 1) {
      live.finished = true;
      live.running = false;
      live.songAccumMs = 0;
      live.songStartedAt = null;
      saveLiveState();
      renderLive();
      return;
    }
    live.index = C.nextIndex(live.index, live.songs.length);
    live.finished = false;
    resetSongClock();
    saveLiveState();
    renderLive();
  }

  function goPrev() {
    var live = ui.live;
    if (!live || !live.songs.length) return;
    if (live.finished) {
      live.finished = false;
      live.index = live.songs.length - 1;
    } else if (live.index === 0) {
      resetSongClock();
    } else {
      live.index = C.prevIndex(live.index);
    }
    resetSongClock();
    saveLiveState();
    renderLive();
  }

  function jumpTo(index) {
    var live = ui.live;
    if (!live) return;
    if (!(index >= 0 && index < live.songs.length)) return;
    live.index = index;
    live.finished = false;
    resetSongClock();
    ui.jumpOpen = false;
    saveLiveState();
    renderLive();
  }

  function toggleShorten() {
    var live = ui.live;
    if (!live) return;
    var currentId = currentSong() ? currentSong().id : null;
    live.shorten = !live.shorten;
    live.songs = C.effectiveSongs(live.allSongs, live.shorten);
    if (!live.songs.length) {
      live.shorten = false;
      live.songs = C.effectiveSongs(live.allSongs, false);
      toast('Wszystkie utwory są oznaczone do pominięcia.');
      return;
    }
    var newIndex = -1;
    for (var i = 0; i < live.songs.length; i++) {
      if (live.songs[i].id === currentId) newIndex = i;
    }
    live.index = newIndex >= 0 ? newIndex : C.clamp(live.index, 0, live.songs.length - 1);
    live.finished = false;
    saveLiveState();
    renderLive();
    toast(live.shorten ? 'Tryb skrócony: pomijam oznaczone utwory.' : 'Tryb pełny.');
  }

  function toggleFullscreen() {
    var el = document.documentElement;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
      return;
    }
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(function () {
        toast('Pełny ekran niedostępny w tej przeglądarce.');
      });
    } else {
      toast('Pełny ekran niedostępny. Na iPhonie użyj „Dodaj do ekranu początkowego".');
    }
  }

  function requestWakeLock() {
    if (!state.settings.wakeLock) return;
    if (!('wakeLock' in navigator)) {
      $('liveHint').textContent = 'Ekran może gasnąć: Wake Lock niedostępny (iOS). Zablokuj automatyczne blokowanie w Ustawieniach.';
      return;
    }
    navigator.wakeLock
      .request('screen')
      .then(function (lock) {
        if (ui.live) ui.live.wakeLock = lock;
        lock.addEventListener('release', function () {
          if (ui.live) ui.live.wakeLock = null;
        });
      })
      .catch(function () {
        // brak zgody lub karta w tle
      });
  }

  function releaseWakeLock() {
    var live = ui.live;
    if (live && live.wakeLock) {
      try {
        live.wakeLock.release();
      } catch (e) {}
      live.wakeLock = null;
    }
  }

  function bindLive() {
    $('liveExit').addEventListener('click', function () {
      exitLiveCleanup();
      clearLiveState();
      go('#/');
    });
    $('livePlay').addEventListener('click', togglePlay);
    $('liveNextBtn').addEventListener('click', goNext);
    $('livePrev').addEventListener('click', goPrev);
    $('liveShorten').addEventListener('click', toggleShorten);
    $('liveFullscreen').addEventListener('click', toggleFullscreen);
    $('liveJumpToggle').addEventListener('click', function () {
      ui.jumpOpen = !ui.jumpOpen;
      var jump = $('liveJump');
      jump.hidden = !ui.jumpOpen;
      $('liveJumpToggle').setAttribute('aria-expanded', String(ui.jumpOpen));
    });
    $('liveJump').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-jump]');
      if (!btn) return;
      jumpTo(Number(btn.getAttribute('data-jump')));
    });

    document.addEventListener('visibilitychange', function () {
      if (!ui.live) return;
      if (document.visibilityState === 'visible') {
        // licznik i tak liczy z timestampów; tylko odświeżamy i odzyskujemy wake lock
        updateLiveTimes();
        if (!ui.live.wakeLock) requestWakeLock();
      }
    });

    ['pointerdown', 'touchstart', 'keydown'].forEach(function (evt) {
      document.addEventListener(
        evt,
        function () {
          if (ui.live && ui.live.audioCtx && ui.live.audioCtx.state === 'suspended') {
            ui.live.audioCtx.resume().catch(function () {});
          }
        },
        { passive: true }
      );
    });

    document.addEventListener('keydown', function (e) {
      if (!ui.live || ui.view !== 'live') return;
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    });
  }

  /* ---------------- PWA ---------------- */

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker
        .register('./sw.js')
        .then(function () {
          if ($('swStatus') && navigator.serviceWorker.controller) {
            $('swStatus').textContent = 'aktywny, aplikacja działa offline';
          }
        })
        .catch(function () {
          if ($('swStatus')) $('swStatus').textContent = 'nie udało się zarejestrować';
        });
    });
  }

  function bindInstall() {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      ui.deferredPrompt = e;
      $('installBtn').classList.remove('is-hidden');
    });
    $('installBtn').addEventListener('click', function () {
      if (!ui.deferredPrompt) {
        toast('Instalacja: menu przeglądarki → „Zainstaluj aplikację".');
        return;
      }
      ui.deferredPrompt.prompt();
      ui.deferredPrompt.userChoice.then(function () {
        ui.deferredPrompt = null;
        $('installBtn').classList.add('is-hidden');
      });
    });
    window.addEventListener('appinstalled', function () {
      $('installBtn').classList.add('is-hidden');
      toast('Aplikacja zainstalowana.');
    });
  }

  /* ---------------- start ---------------- */

  function bindList() {
    $('newSetlist').addEventListener('click', function () {
      var sl = C.newSetlist('Nowa setlista', state.settings.slotSec);
      state.setlists.push(sl);
      saveStore();
      go('#/edit/' + sl.id);
    });

    $('setlistGrid').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var card = btn.closest('.setlist-card');
      var id = card.getAttribute('data-id');
      var sl = findSetlist(id);
      if (!sl) return;
      var act = btn.getAttribute('data-act');
      if (act === 'start') {
        if (!sl.songs.length) {
          toast('Ta setlista nie ma utworów.');
          return;
        }
        ui.forceFresh = true;
        go('#/live/' + id);
      } else if (act === 'edit') {
        go('#/edit/' + id);
      } else if (act === 'export') {
        download('setlista-' + slug(sl.name) + '.json', JSON.stringify(sl, null, 2));
        toast('Wyeksportowano plik JSON.');
      }
    });

    $('resumeBtn').addEventListener('click', function () {
      var id = $('resumeCard').dataset.setlist;
      if (id) go('#/live/' + id);
    });
    $('resumeDrop').addEventListener('click', function () {
      clearLiveState();
      $('resumeCard').hidden = true;
    });

    $('importAllBtn').addEventListener('click', function () {
      $('importAllInput').click();
    });
    $('importAll2').addEventListener('click', function () {
      $('importAllInput').click();
    });
    $('importAllInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) importFromFile(file);
      e.target.value = '';
    });
  }

  function boot() {
    bindList();
    bindEditor();
    bindSettings();
    bindLive();
    bindInstall();
    registerServiceWorker();

    window.addEventListener('hashchange', route);
    window.addEventListener('pagehide', saveStore);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') saveStore();
    });
    // pierwszy start: zapisz dane startowe, żeby przetrwały odświeżenie
    try {
      if (!localStorage.getItem(STORE_KEY)) saveStore();
    } catch (e) {}
    route();
  }

  // Skrypt jest ostatnim elementem body, więc DOM jest już sparsowany.
  // Renderujemy od razu, przed pierwszym malowaniem: mniej przesunięć układu.
  try {
    boot();
  } catch (e) {
    if (window.console) console.error(e);
  }
  document.documentElement.classList.add('ready');
})();
