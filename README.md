<p align="center"><img src="zasoby/ikona.svg" width="88" alt=""></p>
<h1 align="center">Ostoja</h1>
<p align="center">Darmowa przeglądarka dla Windows, która ostrzega przed oszustwami, zanim zaszkodzą.</p>
<p align="center"><a href="../../releases/latest"><b>Pobierz instalator</b></a> · <a href="#co-potrafi">Co potrafi</a> · <a href="#prywatność">Prywatność</a> · <a href="#czego-nie-potrafi">Ograniczenia</a> · <a href="#in-english">English</a></p>

![Nowa karta](obrazy/nowa-karta.png)

> **To wersja beta.** Do bankowości używaj na razie dojrzałej przeglądarki, na przykład Firefoksa lub Chrome.

## Co potrafi

**Zatrzymuje oszustwa.** Każdy adres porównuje z dziewięcioma publicznymi bazami, w tym z listą CERT Polska. Szkodliwe linki oznacza na stronie, a wejście zatrzymuje czerwonym ekranem.

![Zatrzymana strona](obrazy/oszustwo.png)

**Sprawdza podejrzane wiadomości.** Wklej SMS lub maila, a Ostoja oceni linki, adresy e-mail i numery telefonów. Powie wprost, co budzi podejrzenia.

![Sprawdzanie wiadomości](obrazy/wiadomosc.png)

**Pilnuje haseł.** Zatrzymuje skrypt, który próbuje wysłać wpisywane hasło lub numer karty do obcej firmy. Ostrzega, gdy strona podłoży do schowka polecenie dla systemu.

**Przegląda komputer.** W Windows szuka znanych keyloggerów, podejrzanych programów startowych, podmienionych adresów banków i certyfikatów do podsłuchu. Pobrane pliki sprawdza Windows Defenderem.

**Blokuje reklamy.** Osobne przełączniki mają reklamy, wyskakujące okienka, reklamy na YouTube i okienka o ciasteczkach.

**Otwiera dokumenty w okienku.** PDF, Word, Excel i PowerPoint pojawiają się nad stroną, bez instalowania pakietu biurowego. PDF można poprawić, podpisać i uzupełnić.

**Tłumaczy strony i dokumenty.** Tłumaczenie działa na Twoim komputerze, treść nigdzie nie jest wysyłana. Przetłumaczony PDF, Word lub PowerPoint ma na górze informację, że to nie oryginał.

![Dokument po tłumaczeniu](obrazy/dokument.png)

**Ma prawdziwy equalizer.** Dziesięć pasm, własne ustawienia, limiter przeciw trzaskom, dźwięk przestrzenny i tryb słuchawkowy. Działa na dźwięku z każdej strony.

![Equalizer](obrazy/equalizer.png)

**Porządkuje zakładki.** Szuka także w treści zapisanych stron, sam proponuje foldery i tagi, znajduje duplikaty i martwe linki.

![Zakładki](obrazy/zakladki.png)

**I jeszcze:**

- pobieranie w kilku częściach naraz, z wznawianiem i kolejką,
- jedna playlista dla utworów z różnych serwisów,
- zadania i przypomnienia („wróć do tej strony za 2 godziny”), notatki i najważniejsze punkty ze strony,
- usypianie nieużywanych kart i sprzątanie pamięci podręcznej w tle,
- jasny, półciemny i ciemny wygląd oraz własna skórka,
- Tropek, jeż, który za Twoją zgodą uczy się zainteresowań i daje cynk o nowościach.

## Instalacja

1. Pobierz plik `Ostoja-…-instalator.exe` z [najnowszego wydania](../../releases/latest).
2. Uruchom go. Instaluje się tylko dla Ciebie, bez uprawnień administratora.

Instalator nie ma płatnego podpisu cyfrowego, więc Windows może pokazać okno „System Windows ochronił ten komputer”. Wybierz wtedy **Więcej informacji**, a potem **Uruchom mimo to**. Suma SHA-256 pliku jest w opisie wydania.

Wymagania: Windows 10 lub 11, wersja 64-bitowa.

## Prywatność

Ostoja nie ma kont, telemetrii ani reklam. Historia, zakładki, notatki i zainteresowania zostają na Twoim komputerze. Sama łączy się tylko w tych sprawach:

| Kiedy | Z czym |
| --- | --- |
| Co kilka godzin | Serwery z listami szkodliwych stron i reklam. Pobierana jest cała lista, odwiedzane adresy nie są wysyłane. |
| Pierwsze użycie języka w tłumaczu | Słowniki projektu Mozilla Translations |
| Ocena adresu e-mail | Zapytanie DNS, czy domena przyjmuje pocztę |
| Dodanie utworu do playlisty | Serwis, z którego pochodzi utwór, po tytuł i okładkę |
| Po włączeniu Tropka | Kanały RSS serwisów informacyjnych |
| Co 6 godzin | GitHub, czy jest nowa wersja |

Pełna lista adresów jest w plikach [`zrodla.js`](src/main/zrodla.js) i [`maskotka.js`](src/main/maskotka.js).

## Czego nie potrafi

- **Netflix, Spotify, Tidal, Apple Music i Deezer nie zagrają**, bo potrzebują modułu Widevine (DRM), którego ta wersja nie ma. Ich utwory można zapisać na liście, ale nie odtworzyć.
- Nie ma jeszcze menedżera haseł, synchronizacji między urządzeniami ani dodatków z Chrome Web Store.
- Stare pliki `.doc` i `.ppt` otwiera w programie systemowym. Nie tłumaczy arkuszy ani skanów bez warstwy tekstowej.
- Obraz HEVC działa, gdy obsługuje go karta graficzna. Dźwięku AC-3 nie odtwarza.
- Nie istnieje publiczna baza numerów oszustów, dlatego numery telefonów ocenia po budowie i opisie.
- Żaden program nie wykryje każdego keyloggera. Ostoja nie zastępuje antywirusa.

## Dla programistów

Ostoja jest napisana w JavaScripcie na [Electronie](https://www.electronjs.org/), czyli na silniku Chromium. Potrzebny jest Node.js 24.

```bash
npm install
npm run przygotuj    # biblioteki dokumentów i listy ochrony
npm start
npm test             # testy bez okna
npm run instalator   # instalator Windows w folderze dist
```

| Folder | Co w nim jest |
| --- | --- |
| `src/main` | proces główny: ochrona, karty, pobieranie, zakładki, tłumacz |
| `src/preload` | skrypty łączące strony z programem |
| `src/ui` | pasek kart, panele, equalizer |
| `src/strony` | nowa karta, ustawienia, podgląd i edycja dokumentów |
| `test` | testy jednostkowe i testy w prawdziwym oknie |

Chcesz pomóc? Zajrzyj do [CONTRIBUTING.md](CONTRIBUTING.md). Lukę w bezpieczeństwie zgłoś tak, jak opisuje [SECURITY.md](SECURITY.md).

## Licencja i podziękowania

Kod jest na licencji [GPL-3.0-or-later](LICENSE). Ostoja korzysta z pracy wielu projektów i list, wymienionych w [LICENCJE.md](LICENCJE.md). Zdjęcie jeża na zrzutach pochodzi z Wikipedii (CC BY-SA).

## In English

Ostoja (“refuge”) is a free, open-source Windows browser built on Chromium via Electron. It checks every address against nine public threat lists, stops scripts that leak passwords as you type, blocks ads and pop-ups, opens and edits PDF files, previews Office documents, translates pages and documents entirely on your device, and has a 10-band equalizer. No accounts, no telemetry. The interface is in Polish. This is a beta: please keep using a mature browser for banking.
