# Jak pomóc

Dziękujemy za chęć pomocy. Najbardziej przydają się zgłoszenia błędów z prawdziwego użycia.

## Zgłoszenie błędu

Otwórz [nowe zgłoszenie](../../issues/new/choose). Napisz, co się stało, co miało się stać i jak to powtórzyć. Przed wklejeniem zrzutu zakryj hasła, adresy i inne dane.

Strona działa źle przez blokowanie reklam? Podaj jej adres. Oszukańczą stronę zgłoś do CERT Polska na [incydent.cert.pl](https://incydent.cert.pl/), stamtąd trafi na listy.

## Zmiana w kodzie

1. Przy większej zmianie najpierw opisz pomysł w zgłoszeniu.
2. `npm install`, `npm run przygotuj`, `npm start`.
3. Dopisz test do `test/jednostki.js`. Zachowanie w oknie sprawdzają testy uruchamiane przez `npm run test:okno` (Linux, potrzebne `xvfb`, `ffmpeg`, `pulseaudio`, `poppler-utils`).
4. Wyślij pull request z krótkim opisem.

## Zasady projektu

- **Najpierw prostota.** Funkcja ma być zrozumiała bez instrukcji. Teksty są krótkie i po polsku.
- **Dane zostają na komputerze.** Nowe połączenie z siecią wymaga opisu w README i zgody użytkownika, jeśli zdradza coś o nim.
- **Strona to obcy kod.** Strony działają w piaskownicy, a proces główny sprawdza każdą wiadomość od nich.
- Nowa biblioteka musi mieć licencję zgodną z GPL-3.0.
