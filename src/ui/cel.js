'use strict';
const c = document.getElementById('cel');
most.na('cel', ({ tekst, poziom, powod }) => {
  c.className = poziom;
  c.querySelector('span').textContent = tekst;
  const b = c.querySelector('b');
  b.hidden = !powod;
  b.textContent = powod ? (poziom === 'grozna' ? 'Niebezpieczne. ' : 'Podejrzane. ') + powod : '';
});
