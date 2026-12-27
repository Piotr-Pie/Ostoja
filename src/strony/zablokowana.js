'use strict';
ostoja('sprawa').then((s) => {
  if (!s) return ostoja('wroc');
  $('#t').append(el('h1', { textContent: 'Zatrzymaliśmy niebezpieczną stronę' }), el('p', { className: 'adres', textContent: s.host }),
    el('p', { textContent: `${s.powod} Źródło: ${s.zrodlo}.` }), el('p', { textContent: 'Jeśli trafiasz tu z SMS-a, maila lub ogłoszenia, to najpewniej próba oszustwa. Nic nie zostało wysłane.' }),
    el('div', { className: 'akcje' }, el('button', { className: 'glowny', textContent: 'Wróć w bezpieczne miejsce', onclick: () => ostoja('wroc') })),
    el('details', {}, el('summary', { textContent: 'Wiem, co robię' }), el('p', { textContent: 'Strona może wyłudzić hasła, pieniądze albo zainstalować szkodliwy program.' }), el('button', { id: 'mimo', textContent: 'Otwórz mimo ostrzeżenia', onclick: () => ostoja('mimoWszystko') })));
});
