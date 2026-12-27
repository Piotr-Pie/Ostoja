'use strict';
const OPISY = {
  '-105': ['Nie ma takiej strony', 'Sprawdź, czy w adresie nie ma literówki.'], '-137': ['Nie ma takiej strony', 'Sprawdź, czy w adresie nie ma literówki.'],
  '-106': ['Brak internetu', 'Sprawdź kabel, Wi-Fi albo router.'], '-102': ['Strona odrzuciła połączenie', 'Serwer nie odpowiada pod tym adresem. Spróbuj za chwilę.'],
  '-118': ['Strona nie odpowiada', 'Serwer nie odezwał się na czas. Spróbuj za chwilę.'], '-7': ['Strona nie odpowiada', 'Serwer nie odezwał się na czas. Spróbuj za chwilę.'], '-310': ['Strona przekierowuje w kółko', 'Pomóc może usunięcie ciasteczek w ustawieniach.'],
  KARTA: ['Karta przestała działać', 'Strona zużyła za dużo pamięci albo trafiła na błąd. Pozostałe karty działają dalej.'],
};
ostoja('sprawa').then((s) => {
  if (!s) return ostoja('wroc');
  const cert = s.kod <= -200 && s.kod > -300;
  const [t, o] = cert ? ['Nie można potwierdzić, że to prawdziwa strona', 'Certyfikat strony jest nieprawidłowy albo wygasł. Ktoś może się pod nią podszywać, dlatego jej nie otwieramy.'] : OPISY[s.kod] || ['Strona się nie otworzyła', 'Spróbuj jeszcze raz za chwilę.'];
  document.title = t;
  $('#t').append(el('h1', { textContent: t }), el('p', { className: 'adres', textContent: s.url }), el('p', { textContent: o }), el('div', { className: 'akcje' }, el('button', { className: 'glowny', textContent: 'Spróbuj ponownie', onclick: () => ostoja('ponow') }), el('button', { textContent: 'Wróć', onclick: () => ostoja('wroc') })), el('p', { className: 'cichy', textContent: `Kod: ${s.opis || s.kod}` }));
});
