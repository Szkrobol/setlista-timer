# Setlista i timer koncertowy

**Status:** gotowe (11.12.2026) · **Właściciel:** Tymoteusz Szkrobol · **Repo:** https://github.com/Szkrobol/setlista-timer · **Demo:** https://szkrobol.github.io/setlista-timer/
**Brief z:** 11.12.2026 · **Orchestrator:** sesja Superagent, Issue #1 · **Ukończone:** 11.12.2026

Setlista i timer koncertowy jako PWA: czasy utworów, licznik slotu, alert przed końcem, praca offline na scenie.

---

## Cel

Na koncercie mieć przed oczami setlistę i czas: ile zostało do końca slotu, który utwór leci, co wypada, jeśli trzeba skrócić. Duże cyfry czytelne ze sceny, zero zasięgu jako wymóg.

## Dla kogo

1. Zelene Nebo i Tymoteusz: narzędzie do codziennej pracy.
2. Zespoły i muzycy: mała, darmowa aplikacja, dobry przykład PWA w portfolio.

## Zakres MVP

- Edycja setlisty: dodawanie utworów, czas trwania, kolejność przez przeciąganie, notatka do utworu.
- Sumaryczny czas setu i porównanie z długością slotu („mieszczę się / przekraczam o 4:20").
- Tryb koncertu: pełny ekran, wielkie cyfry, licznik bieżącego utworu, licznik setu, pasek postępu, alert kolorem i wibracją na 5 i 2 minuty przed końcem.
- Sterowanie: następny utwór, pauza, cofnij, skok do utworu, tryb „skróć set" (pomija oznaczony utwór i przelicza czas).
- Zapis lokalny (localStorage) i eksport/import JSON, kilka setlist.
- PWA: service worker, instalacja na telefonie, praca bez internetu, Wake Lock API (ekran nie gaśnie).

## Ekrany

1. Lista setlist.
2. Edytor setlisty.
3. Tryb koncertu (najważniejszy ekran, projektowany pod ciemną scenę).
4. Ustawienia (slot, alerty, dźwięk).

## Stos i ograniczenia


- **Frontend:** HTML + CSS + JavaScript (vanilla, bez frameworka i bez build-stepu). Jeśli okaże się, że framework daje realną korzyść, decyzja musi być uzasadniona w README.
- **Zależności:** tylko biblioteki ładowane lokalnie z `vendor/` (żadnych CDN w produkcji), wersje przypięte.
- **Dane:** pliki JSON w repo albo localStorage. Żadnych encji Base44, żadnych backend functions, żadnych workflowów Base44.
- **Hosting:** GitHub Pages z gałęzi `main`, katalog główny.
- **Sekrety:** `.env` lokalnie, GitHub Secrets w CI. Zero kluczy w repo i w historii commitów.
- **Wygląd:** wspólny motyw `assets/theme.css` (ciemny, responsywny, dostępny), własne SVG zamiast obrazków, bez zewnętrznych fontów.

- Zero backendu. Wszystko lokalnie, także dane.

## Kryteria akceptacji


- [x] Działa na GitHub Pages pod publicznym linkiem wpisanym w README.
- [x] Działa na telefonie (360 px) i na desktopie, bez poziomego przewijania.
- [x] Zero requestów do Base44 i zero zależności od płatnych usług.
- [x] README: co robi, jak uruchomić lokalnie, jak wdrożyć, link do demo, ograniczenia.
- [x] `LICENSE` (MIT), `.gitignore`, `BRIEF.md` zaktualizowany o decyzje podjęte w trakcie.
- [x] Testy logiki w `tests/` z runnerem bez zależności (`node tests/run.js` albo `python tests/run.py`), wszystkie przechodzą.
- [x] Lighthouse (mobile) min. 90 w każdej kategorii poza PWA, jeśli PWA nie dotyczy.
- [x] Commit po polsku: `projekt: co zmieniono`, jedna zmiana = jeden commit.
- [x] Issue z etykietą `orchestrator` zamknięte z linkiem do demo i listą tego, co zostało poza zakresem.

- [x] Działa w trybie samolotowym po pierwszym uruchomieniu (sprawdzone i opisane).
- [x] Wake Lock działa na Androidzie Chrome; na iOS jest opisany fallback.
- [x] Tryb koncertu czytelny z 3 metrów (kontrast i rozmiar sprawdzone zrzutem).
- [x] Timer nie rozjeżdża się przy przełączeniu aplikacji (liczony z timestampów, nie z interwału).

## Poza zakresem

Metronom, zmiana tonacji, akordy, współdzielenie setlisty między urządzeniami, integracja ze streamingiem.

## Ryzyka

Telefon na scenie bywa zawodny. Rozwiązanie: brak zależności od sieci, dane w localStorage z eksportem, duży przycisk „pauza".

---

## Definicja ukończenia

Projekt uznajemy za skończony, gdy wszystkie punkty z „Kryteria akceptacji" są spełnione i sprawdzone, demo działa pod publicznym linkiem, a Issue #1 jest zamknięte z podsumowaniem.

---

## Decyzje podjęte w trakcie

1. **Vanilla JS, bez frameworka i bez `vendor/`.** Aplikacja to jeden ekran z czterema widokami i jednym
   magazynem w `localStorage`. Framework nie dałby tu nic poza build-stepem, więc `vendor/` w ogóle nie powstał:
   zero CDN, zero paczek, zero zależności do aktualizowania.
2. **Logika oddzielona od DOM (`assets/setlist-core.js`).** Czyste funkcje (parsowanie czasów, suma, slot, alerty,
   normalizacja importu) testuje Node bez przeglądarki — 99 sprawdzeń w `node tests/run.js`. Ten sam plik działa
   w przeglądarce jako `window.SetlistCore`.
3. **Timer z timestampów, nie z interwału.** `pozostało = slot − (Date.now() − startKonceru)`, interwał 250 ms
   tylko odświeża ekran. Test potwierdza, że 3 s poza kartą to dokładnie 3 s odjęte od licznika.
4. **Dwa zegary: set i utwór.** Czas na scenie biegnie od startu koncertu także przy pauzie (rozmowa z publicznością
   też zajmuje slot), licznik utworu pauzuje i zeruje się przy zmianie utworu. Inaczej „ile zostało do końca slotu"
   kłamałoby po każdym postoju.
5. **Progi alertów w ustawieniach, nie na sztywno.** Domyślnie 5 i 2 minuty, ale edytowalne (1–60 min).
   Przekroczenie progu daje kolor, wibrację i sygnał z Web Audio (bez plików dźwiękowych).
6. **Zapis w `localStorage` + eksport/import JSON.** Zero backendu i zero konta. Import przyjmuje pojedynczą setlistę
   albo cały magazyn i nadaje nowe identyfikatory przy kolizji; dane są normalizowane, więc ręcznie pisany JSON
   nie psuje aplikacji.
7. **Wznowienie przerwanego koncertu.** Stan trybu koncertu (start, indeks utworu, tryb skrócony) leci do
   `localStorage`; po restarcie telefonu na liście pojawia się „Przerwany koncert". Świadome ograniczenie:
   stan starszy niż 24 h jest ignorowany.
8. **Pełny ekran i Wake Lock jako progresywne ulepszenia.** `requestFullscreen` i `wakeLock` są wywoływane
   w geście użytkownika i mają fallback: na iOS pokazujemy podpowiedź o automatycznym blokowaniu ekranu.
9. **Ciemny motyw wymuszony w trybie koncertu.** Wspólny `theme.css` respektuje jasny motyw systemu, ale ekran
   sceniczny ma własne kolory (tło #05070a, cyfry #f8fafc) niezależnie od preferencji — scena bywa ciemna,
   a kontrast cyfr to 19:1.
10. **Bez zewnętrznych fontów i obrazów.** Fonty systemowe, ikony jako SVG + wygenerowane PNG (192, 512, maskable),
    więc instalacja PWA nie zależy od sieci.
11. **Weryfikacja w przeglądarce poza repozytorium.** Puppeteer + systemowy Chrome: 46 sprawdzeń funkcjonalnych
    (tryb koncertu, pauza, skróć set, edytor, import/eksport, offline, 320 i 360 px). Skrypty nie trafiły do repo,
    bo wymagałyby `npm install`; w repo zostaje runner bez zależności (`tests/run.js`).
12. **Wynik Lighthouse (mobile) na produkcji: 100 / 100 / 100 / 100** (performance, accessibility, best-practices, SEO), CLS 0.
    Dwa błędy wyłapane audytem i naprawione: kontrast statusów w jasnym motywie (1.5:1 → AA) oraz przesunięcie
    układu 0.20 wywołane pojawianiem się przycisku „Zainstaluj" w nagłówku (teraz rezerwuje miejsce).

## Znane ograniczenia

- Brak synchronizacji setlist między urządzeniami (poza zakresem briefu).
- Brak metronomu, akordów, zmiany tonacji (poza zakresem).
- Wake Lock nie istnieje w iOS Safari; obejście opisane w README.
- Wibracja i pełny ekran zależą od systemu i przeglądarki.
- Alert dźwiękowy wymaga gestu użytkownika (polityka autoplay); wejście w tryb koncertu jest gestem.
