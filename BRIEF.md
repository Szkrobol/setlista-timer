# Setlista i timer koncertowy

**Status:** w budowie · **Właściciel:** Tymoteusz Szkrobol · **Repo:** https://github.com/Szkrobol/setlista-timer · **Demo:** https://szkrobol.github.io/setlista-timer/
**Brief z:** 11.12.2026 · **Orchestrator:** sesja Superagent, Issue #1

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


- [ ] Działa na GitHub Pages pod publicznym linkiem wpisanym w README.
- [ ] Działa na telefonie (360 px) i na desktopie, bez poziomego przewijania.
- [ ] Zero requestów do Base44 i zero zależności od płatnych usług.
- [ ] README: co robi, jak uruchomić lokalnie, jak wdrożyć, link do demo, ograniczenia.
- [ ] `LICENSE` (MIT), `.gitignore`, `BRIEF.md` zaktualizowany o decyzje podjęte w trakcie.
- [ ] Testy logiki w `tests/` z runnerem bez zależności (`node tests/run.js` albo `python tests/run.py`), wszystkie przechodzą.
- [ ] Lighthouse (mobile) min. 90 w każdej kategorii poza PWA, jeśli PWA nie dotyczy.
- [ ] Commit po polsku: `projekt: co zmieniono`, jedna zmiana = jeden commit.
- [ ] Issue z etykietą `orchestrator` zamknięte z linkiem do demo i listą tego, co zostało poza zakresem.

- [ ] Działa w trybie samolotowym po pierwszym uruchomieniu (sprawdzone i opisane).
- [ ] Wake Lock działa na Androidzie Chrome; na iOS jest opisany fallback.
- [ ] Tryb koncertu czytelny z 3 metrów (kontrast i rozmiar sprawdzone zrzutem).
- [ ] Timer nie rozjeżdża się przy przełączeniu aplikacji (liczony z timestampów, nie z interwału).

## Poza zakresem

Metronom, zmiana tonacji, akordy, współdzielenie setlisty między urządzeniami, integracja ze streamingiem.

## Ryzyka

Telefon na scenie bywa zawodny. Rozwiązanie: brak zależności od sieci, dane w localStorage z eksportem, duży przycisk „pauza".

---

## Definicja ukończenia

Projekt uznajemy za skończony, gdy wszystkie punkty z „Kryteria akceptacji" są spełnione i sprawdzone, demo działa pod publicznym linkiem, a Issue #1 jest zamknięte z podsumowaniem.
