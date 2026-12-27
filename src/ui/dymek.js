'use strict';
const d = document.getElementById('d'), b = document.getElementById('b');
const el = (t, w = {}, ...r) => { const e = Object.assign(document.createElement(t), w); e.append(...r.filter((x) => x != null)); return e; };
const py = (co, a) => most.pytaj(co, a).catch(() => {}), zamknij = () => most.polecenie('dymekZamknij');
const prz = (tekst, f, g) => el('button', { textContent: tekst, className: g ? 'g' : '', onclick: () => { f?.(); zamknij(); } });
const link = (x) => el('a', { href: x.url, textContent: x.tytul, title: x.url, onclick: (e) => { e.preventDefault(); py('tropekReakcja', { powod: x.powod, dobra: true, url: x.url }); py('otworz', x.url); zamknij(); } });
const NIE = (x) => prz('To mnie nie ciekawi', () => py('tropekReakcja', { powod: x.powod, dobra: false, url: x.url }));
most.na('dymek', (x) => {
  if (!x) { d.classList.add('znika'); return; }
  d.className = ''; d.hidden = true; void d.offsetWidth;
  b.replaceChildren(...({
    hej: () => [el('p', {}, el('strong', { textContent: 'Cześć, jestem Tropek!' })), el('p', { textContent: 'Mogę uczyć się, co Cię ciekawi, i dawać cynk o nowościach. Wszystko zostaje na tym komputerze.' }), el('div', { className: 'p' }, prz('Jasne, działaj', () => py('tropekZgoda', true), true), prz('Nie, dzięki', () => py('tropekZgoda', false)))],
    wiesc: () => [el('p', { className: 'c', textContent: `Mam cynk${x.powod ? `, bo lubisz „${x.powod}”` : ''}. ${x.host || ''}` }), link(x), el('div', { className: 'p' }, prz('Później'), NIE(x))],
    strona: () => [el('p', { className: 'c', textContent: 'Na tej stronie może Cię zaciekawić:' }), ...x.linki.map(link), el('div', { className: 'p' }, prz('Zamknij'))],
    cisza: () => [el('p', { textContent: x.zgoda === false ? 'Teraz odpoczywam i niczego się nie uczę.' : x.uczy ? 'Jeszcze Cię poznaję. Poczytaj trochę, a zacznę podpowiadać.' : 'Na razie nic nowego. Dam znać, gdy coś wytropię.' }), el('div', { className: 'p' }, x.zgoda === false ? prz('Obudź Tropka', () => py('tropekZgoda', true), true) : prz('Co o mnie wiesz?', () => py('strona', 'tropek')), prz('Zamknij'))],
  })[x.typ]()); d.hidden = false;
});
