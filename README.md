# Setlista i timer koncertowy

Setlista, czasy utworów, licznik slotu, alert przed końcem, praca offline na scenie.

**Status:** gotowe · **Demo:** https://szkrobol.github.io/setlista-timer/ · **Licencja:** MIT

## Co to jest

Aplikacja na scenę: przed oczami masz setlistę, bieżący utwór, licznik setu i czas do końca slotu.
Duże cyfry, ciemny ekran, alert kolorem, dźwiękiem i wibracją na 5 i 2 minuty przed końcem.
Po pierwszym uruchomieniu działa bez internetu i instaluje się jak zwykła aplikacja (PWA).

## Demo

https://szkrobol.github.io/setlista-timer/

## Funkcje

- **Setlisty:** wiele list, nazwa, własny slot, dodawanie i usuwanie utworów, notatka do utworu.
- **Kolejność:** przeciąganie uchwytem na komputerze, strzałki na telefonie (i klawiatura po fokusie).
- **Czas:** suma utworów i porównanie ze slotem wprost („Mieścisz się. Zapas 4:20." / „Przekraczasz slot o 4:20.").
- **Tryb koncertu:** pełny ekran, wielkie cyfry, licznik utworu i setu, dwa paski postępu, następny utwór.
- **Sterowanie:** następny, poprzedni, pauza, skok do dowolnego utworu, tryb „skróć set" (pomija oznaczone utwory i przelicza plan).
- **Alerty:** próg ostrzegawczy i krytyczny (domyślnie 5 i 2 minuty), kolor, wibracja, sygnał dźwiękowy.
- **Zapis:** localStorage, eksport i import JSON (pojedyncza setlista albo wszystkie).
- **PWA:** service worker, instalacja na telefonie, praca offline, Wake Lock (ekran nie gaśnie).
- **Wznowienie:** jeśli telefon się zrestartuje w trakcie koncertu, na liście pojawia się „Przerwany koncert".

Skróty klawiszowe w trybie koncertu: `spacja` pauza, `→` następny, `←` poprzedni, `F` pełny ekran.

## Uruchomienie lokalne

Projekt jest statyczny, bez build-stepu:

```bash
git clone https://github.com/Szkrobol/setlista-timer.git
cd setlista-timer
python -m http.server 8000
# otwórz http://localhost:8000
```

Nie otwieraj `index.html` bezpośrednio z dysku (`file://`): service worker i instalacja PWA wymagają HTTP.
Testy logiki: `node tests/run.js` (bez żadnych zależności, Node 18+).

## Wdrożenie

GitHub Pages z gałęzi `main`, katalog główny. Push do `main` publikuje zmiany w ciągu minuty.
W ustawieniach repozytorium: **Settings → Pages → Source: Deploy from a branch → main / (root)**.

Alternatywy bez zmian w kodzie (katalog jest statyczny): Netlify, Cloudflare Pages albo Vercel,
publish directory `.` i brak komendy build.

## Struktura

```
.
├── index.html              # punkt wejścia, wszystkie ekrany
├── assets/
│   ├── theme.css           # wspólny motyw (ciemny + jasny)
│   ├── app.css             # układ aplikacji i tryb koncertu
│   ├── setlist-core.js     # czysta logika: czasy, slot, alerty, dane (testowana)
│   ├── app.js              # interfejs, timer, localStorage, PWA
│   └── icons/              # ikony SVG i PNG (192, 512, maskable)
├── manifest.webmanifest    # manifest PWA
├── sw.js                   # service worker (cache offline)
├── tests/run.js            # 99 testów logiki, bez zależności
├── BRIEF.md                # zakres, kryteria akceptacji, decyzje
└── README.md
```

`vendor/` nie istnieje, bo aplikacja nie ma żadnej biblioteki zewnętrznej: zero CDN, zero paczek, zero build-stepu.

## Jak to działa

### Timer liczony z timestampów

Liczniki nie są „nabijane" interwałem, tylko liczone z zegara systemowego:
`pozostało = slot − (Date.now() − startKonceru)`. Interwał 250 ms służy wyłącznie do odświeżania ekranu.
Dzięki temu przełączenie aplikacji, zablokowanie ekranu czy zwolnienie wątku nie rozjeżdża czasu,
a po powrocie do karty licznik pokazuje realny czas (sprawdzone testem: 3 s w tle = 3 s odjęte).

### Dwa zegary

- **Czas na scenie** liczy się od startu koncertu i biegnie cały czas, także przy pauzie. To on decyduje o slocie,
  bo rozmowa z publicznością też zjada slot.
- **Licznik utworu** zatrzymuje się na pauzie i zeruje przy zmianie utworu.

### Tryb „skróć set"

Utwory z zaznaczonym „pomiń w skróconym" wypadają z listy, plan setu i liczniki przeliczają się od razu.
Bieżący utwór zostaje ten sam, jeśli nie jest oznaczony.

### Offline

Service worker (`sw.js`) przy instalacji zapisuje powłokę aplikacji, a przy żądaniach nawigacji
serwuje sieć z fallbackiem do cache. Po pierwszym uruchomieniu aplikacja działa w trybie samolotowym:
sprawdzone w Chrome z wyłączoną siecią (`Network.emulateNetworkConditions`, offline) — strona wczytuje się
z cache, setlisty są widoczne, logika działa.

### Wake Lock

Na Androidzie Chrome (i innych Chromium) `navigator.wakeLock.request('screen')` trzyma ekran włączony;
blokada jest odzyskiwana po powrocie do karty. **iOS/Safari nie ma Wake Lock API** — wtedy aplikacja
pokazuje podpowiedź, a obejściem jest `Ustawienia → Ekran i jasność → Automatyczne blokowanie → Nigdy`
albo uruchomienie z zainstalowanej ikony PWA (standalone). To ograniczenie systemu, nie aplikacji.

### Dane

Wszystko w `localStorage` pod kluczem `setlista-timer:v1`. Zero backendu, zero konta, zero sieci.
Eksport JSON jest pojedynczym plikiem setlisty albo całym magazynem (Ustawienia → Eksport wszystkich).
Import przyjmuje oba formaty i nadaje nowe identyfikatory przy kolizji.

## Testy i jakość

- `node tests/run.js` — 99 sprawdzeń logiki: parsowanie czasów, suma setu, porównanie ze slotem,
  timer z timestampów, progi alertów, normalizacja importu, kolejność utworów.
- Testy w przeglądarce (Puppeteer + Chrome, poza repozytorium): 46 sprawdzeń — tryb koncertu, pauza,
  następny/poprzedni, skróć set, skok do utworu, klawiatura, edytor, zapis po odświeżeniu,
  eksport i import JSON, wznowienie koncertu, offline, brak poziomego przewijania na 320 i 360 px.
- Lighthouse (mobile) na produkcji https://szkrobol.github.io/setlista-timer/, 11.12.2026:
  **performance 100 · accessibility 100 · best-practices 100 · SEO 100**, CLS 0,
  FCP 0,9 s, LCP 1,0 s, TBT 70 ms. Na serwerze lokalnym wychodziło 99/100/100/100.
- Tryb koncertu: cyfry 68 px na ekranie 360×640 i 190 px na desktopie, kontrast cyfr 19:1,
  kontrast licznika slotu 13:1 (WCAG AAA), wszystkie elementy w kadrze bez przewijania na 320×568, 360×640, 390×844.

## Ograniczenia

- Brak synchronizacji między urządzeniami i brak współdzielenia setlisty (świadomie poza zakresem).
- Brak metronomu, akordów i zmiany tonacji.
- Alert dźwiękowy wymaga wcześniejszego dotknięcia ekranu (polityka autoplay w przeglądarkach);
  pierwsze wejście w tryb koncertu to gest, więc w praktyce działa.
- Wibracja zależy od systemu; na iPhonie Safari `navigator.vibrate` nie istnieje.
- Pełny ekran na iPhonie jest niedostępny dla zwykłej karty — działa w trybie zainstalowanej PWA.
- Dane są w przeglądarce: wyczyszczenie danych strony usuwa setlisty (dlatego jest eksport JSON).
- Slot jest ustawiany w minutach i sekundach, bez godzin (koncerty bywają krótsze).

## Zasady projektu

1. **Zero zależności od Base44.** Żadnych encji, backend functions, workflowów ani hostingu Base44.
2. **Zero sekretów w repo.** `.env` lokalnie, GitHub Secrets w CI.
3. **Bez frameworka.** Statyczny HTML/CSS/JS, brak build-stepu, brak bibliotek z CDN.
4. **Dane w przeglądarce albo w repo.** Nic, co ginie po wygaśnięciu subskrypcji.
5. **Test przed commitem.** `tests/` musi przechodzić.
6. **Commit po polsku:** `projekt: co zmieniono`.

## Brief i kryteria akceptacji

Pełny zakres, ekrany i lista kryteriów: [BRIEF.md](BRIEF.md). Zadanie orchestratora: [Issue #1](https://github.com/Szkrobol/setlista-timer/issues/1).

## Licencja

MIT, szczegóły w [LICENSE](LICENSE).
