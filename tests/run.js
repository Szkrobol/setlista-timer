#!/usr/bin/env node
/*
 * Testy logiki setlisty i timera. Bez zależności: node tests/run.js
 */
'use strict';

var C = require('../assets/setlist-core.js');

var passed = 0;
var failed = 0;

function eq(actual, expected, label) {
  var a = JSON.stringify(actual);
  var e = JSON.stringify(expected);
  if (a === e) {
    passed++;
  } else {
    failed++;
    console.error('  ✗ ' + label + '\n      oczekiwano: ' + e + '\n      otrzymano: ' + a);
  }
}

function ok(value, label) {
  if (value) passed++;
  else {
    failed++;
    console.error('  ✗ ' + label);
  }
}

function group(name, fn) {
  console.log('\n' + name);
  fn();
}

group('parseDuration', function () {
  eq(C.parseDuration('4:20'), 260, 'mm:ss');
  eq(C.parseDuration('45'), 45, 'same sekundy');
  eq(C.parseDuration('1:02:03'), 3723, 'h:mm:ss');
  eq(C.parseDuration('3,45'), 225, 'przecinek jako separator');
  eq(C.parseDuration(' 4:20 '), 260, 'spacje wokół');
  eq(C.parseDuration(''), null, 'pusty string');
  eq(C.parseDuration('abc'), null, 'tekst');
  eq(C.parseDuration('4:'), null, 'urwany separator');
  eq(C.parseDuration(-5), 0, 'ujemna liczba przycięta do zera');
  eq(C.parseDuration(260), 260, 'liczba');
  eq(C.parseDuration(null), null, 'null');
  eq(C.parseDuration('0:00'), 0, 'zero');
});

group('formatClock i formatSigned', function () {
  eq(C.formatClock(260), '4:20', '4:20');
  eq(C.formatClock(0), '0:00', 'zero');
  eq(C.formatClock(59), '0:59', 'minuta z sekundami');
  eq(C.formatClock(3600), '1:00:00', 'godzina');
  eq(C.formatClock(-80), '-1:20', 'ujemny');
  eq(C.formatSigned(260), '+4:20', 'zapas');
  eq(C.formatSigned(-260), '-4:20', 'przekroczenie');
  eq(C.formatSigned(0), '0:00', 'zero bez znaku');
});

group('suma i tryb skrócony', function () {
  var songs = [
    { id: 'a', title: 'A', durSec: 200, skipWhenShort: false },
    { id: 'b', title: 'B', durSec: 300, skipWhenShort: true },
    { id: 'c', title: 'C', durSec: 100, skipWhenShort: false }
  ];
  eq(C.sumDurations(songs), 600, 'suma wszystkich');
  eq(C.sumDurations(C.effectiveSongs(songs, false)), 600, 'pełny set');
  eq(C.sumDurations(C.effectiveSongs(songs, true)), 300, 'skrócony set pomija oznaczone');
  eq(C.effectiveSongs(songs, true).map(function (s) { return s.id; }), ['a', 'c'], 'kolejność po skróceniu');
  eq(C.sumDurations([]), 0, 'pusta lista');
  eq(C.sumDurations([{ durSec: null }, { durSec: 30 }]), 30, 'odporne na braki');
  ok(C.effectiveSongs(songs, true) !== songs, 'zwraca kopię, nie tę samą tablicę');
});

group('slot', function () {
  var st = C.slotStatus(2700, 2700);
  eq(st.exact, true, 'dokładnie w slocie');
  eq(st.diffSec, 0, 'brak różnicy');
  var over = C.slotStatus(2960, 2700);
  eq(over.over, true, 'przekroczenie');
  eq(over.diffSec, -260, 'różnica ujemna');
  eq(C.describeSlot(2960, 2700), 'Przekraczasz slot o 4:20.', 'opis przekroczenia');
  eq(C.describeSlot(2440, 2700), 'Mieścisz się. Zapas 4:20.', 'opis zapasu');
  eq(C.describeSlot(2700, 2700), 'Dokładnie w slocie.', 'opis równo');
  eq(C.describeSlot(2700, 0), 'Slot nie jest ustawiony.', 'brak slotu');
  eq(C.progressRatio(30, 60), 0.5, 'postęp 50%');
  eq(C.progressRatio(90, 60), 1, 'postęp przycięty do 1');
  eq(C.progressRatio(10, 0), 0, 'brak czasu = 0');
});

group('timer z timestampów', function () {
  eq(C.timerElapsedMs({ accumulatedMs: 0, startedAt: 1000 }, 61000), 60000, 'minuta od startu');
  eq(C.timerElapsedMs({ accumulatedMs: 5000, startedAt: null }, 99999), 5000, 'pauza trzyma stan');
  eq(C.timerElapsedMs({ accumulatedMs: 5000, startedAt: 2000 }, 7000), 10000, 'wznowienie dolicza');
  eq(C.timerElapsedMs(null, 1000), 0, 'brak timera');
  eq(C.timerRemainingSec(240, 60000), 180, 'pozostało z utworu');
  eq(C.timerRemainingSec(240, 300000), -60, 'utwór przedłużony');
});

group('alerty progowe', function () {
  var th = [300, 120];
  eq(C.crossedAlerts(301, 299, th), [300], 'przejście 5 minut');
  eq(C.crossedAlerts(301, 119, th), [300, 120], 'przejście obu progów naraz (np. po powrocie do aplikacji)');
  eq(C.crossedAlerts(200, 190, th), [], 'brak przejścia');
  eq(C.crossedAlerts(null, 100, th), [300, 120], 'pierwszy pomiar poniżej progów');
  eq(C.crossedAlerts(null, 1000, th), [], 'pierwszy pomiar powyżej progów');
  eq(C.crossedAlerts(121, 120, th), [120], 'dokładnie na progu');
  eq(C.crossedAlerts(300, 300, th), [], 'bez ruchu');
  eq(C.crossedAlerts(130, 10, th), [120], 'tylko drugi próg');
});

group('poziom alarmu', function () {
  var th = [300, 120];
  eq(C.statusLevel(2000, th), 'ok', 'spokojnie');
  eq(C.statusLevel(300, th), 'warn', 'na progu ostrzeżenia');
  eq(C.statusLevel(250, th), 'warn', 'w strefie ostrzeżenia');
  eq(C.statusLevel(120, th), 'danger', 'na progu krytycznym');
  eq(C.statusLevel(60, th), 'danger', 'poniżej progu krytycznego');
  eq(C.statusLevel(0, th), 'over', 'slot się skończył');
  eq(C.statusLevel(-30, th), 'over', 'slot przekroczony');
  eq(C.statusLevel(500, []), 'ok', 'brak progów');
});

group('czas zakończenia', function () {
  var start = new Date(2026, 11, 11, 20, 0, 0).getTime();
  eq(C.formatTimeOfDay(C.projectEnd(start, 2700)), '20:45', 'slot kończy się o 20:45');
  eq(C.formatTimeOfDay(C.projectEnd(start, -60)), '20:00', 'ujemny zapas nie cofa zegara');
  eq(C.formatTimeOfDay('bzdura'), '--:--', 'zła data');
});

group('normalizacja utworu', function () {
  var s = C.normalizeSong({ title: '  Noc  ', durSec: '4:20', note: ' solo ', skipWhenShort: 'true' });
  eq(s.title, 'Noc', 'przycina tytuł');
  eq(s.durSec, 260, 'parsuje czas');
  eq(s.note, 'solo', 'przycina notatkę');
  eq(s.skipWhenShort, true, 'parsuje boolean');
  ok(typeof s.id === 'string' && s.id.length > 0, 'nadaje id');
  eq(C.normalizeSong({ title: '   ' }), null, 'odrzuca pusty tytuł');
  eq(C.normalizeSong(null), null, 'odrzuca null');
  eq(C.normalizeSong({ title: 'X' }).durSec, 0, 'domyślny czas 0');
});

group('normalizacja setlisty i magazynu', function () {
  var sl = C.normalizeSetlist({ name: ' Piątek ', slot: '50:00', songs: [{ title: 'A', durSec: 100 }] });
  eq(sl.name, 'Piątek', 'nazwa przycięta');
  eq(sl.slotSec, 3000, 'slot z pola slot');
  eq(sl.songs.length, 1, 'utwory zachowane');
  eq(C.normalizeSetlist({}).name, 'Bez nazwy', 'domyślna nazwa');
  eq(C.normalizeSetlist({}).slotSec, C.DEFAULT_SETTINGS.slotSec, 'domyślny slot');

  var fromArray = C.normalizeStore([{ name: 'A' }, { name: 'B' }]);
  eq(fromArray.setlists.length, 2, 'przyjmuje tablicę setlist');
  eq(fromArray.version, C.DATA_VERSION, 'wersja danych');

  var dupes = C.normalizeStore({ setlists: [{ id: 'x', name: 'A' }, { id: 'x', name: 'B' }] });
  eq(dupes.setlists.length, 1, 'usuwa duplikaty id');

  var broken = C.normalizeStore('to nie json');
  eq(broken.setlists.length, 0, 'odporne na zły JSON');
  eq(broken.settings.slotSec, C.DEFAULT_SETTINGS.slotSec, 'domyślne ustawienia');

  var settings = C.normalizeSettings({ slotSec: '40:00', alerts: ['10:00', '2:00'], sound: 'false' });
  eq(settings.slotSec, 2400, 'slot z tekstu');
  eq(settings.alerts, [600, 120], 'alerty posortowane malejąco');
  eq(settings.sound, false, 'boolean z tekstu');
  eq(C.normalizeSettings({ alerts: [] }).alerts, C.DEFAULT_SETTINGS.alerts, 'puste alerty wracają do domyślnych');
});

group('kolejność i nawigacja', function () {
  eq(C.reorder([1, 2, 3], 0, 2), [2, 3, 1], 'przesunięcie w dół');
  eq(C.reorder([1, 2, 3], 2, 0), [3, 1, 2], 'przesunięcie w górę');
  eq(C.reorder([1, 2, 3], 1, 1), [1, 2, 3], 'bez zmian');
  eq(C.reorder([1, 2, 3], 5, 0), [1, 2, 3], 'zły indeks');
  eq(C.nextIndex(0, 3), 1, 'następny');
  eq(C.nextIndex(2, 3), 2, 'koniec listy');
  eq(C.prevIndex(1), 0, 'poprzedni');
  eq(C.prevIndex(0), 0, 'początek listy');
});

group('nowe obiekty', function () {
  var song = C.newSong('Test', 180);
  eq(song.title, 'Test', 'tytuł');
  eq(song.durSec, 180, 'czas');
  eq(song.skipWhenShort, false, 'domyślnie nie pomijany');
  var set = C.newSetlist('Set', 2700);
  eq(set.slotSec, 2700, 'slot nowej setlisty');
  eq(set.songs.length, 0, 'pusta lista utworów');
  ok(C.newSong('A').id !== C.newSong('A').id, 'unikalne id');
});

console.log('\n' + (failed === 0 ? 'OK' : 'BŁĄD') + ': ' + passed + ' przeszło, ' + failed + ' nie przeszło.');
process.exit(failed === 0 ? 0 : 1);
