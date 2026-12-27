'use strict';
ostoja('sprawa').then((s) => {
  if (!s) return ostoja('wroc');
  $('#t').append(el('h1', { textContent: 'Ta strona nie szyfruje połączenia' }), el('p', { className: 'adres', textContent: s.host }),
    el('p', { textContent: 'Nie udało się połączyć przez HTTPS. Bez szyfrowania inni w tej samej sieci mogą podejrzeć lub zmienić to, co widzisz. Możesz poczytać, ale nie wpisuj haseł ani danych karty.' }),
    el('div', { className: 'akcje' }, el('button', { className: 'glowny', textContent: 'Wróć', onclick: () => ostoja('wroc') }), el('button', { id: 'mimo', textContent: 'Otwórz bez szyfrowania', onclick: () => ostoja('mimoWszystko') })));
});
