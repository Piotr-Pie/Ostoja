'use strict';
const tap = () => document.body.classList.toggle('tap', getComputedStyle(document.body).backgroundImage !== 'none');
$('#skorka').onload = tap; tap();
os('start').then((s) => {
  $('#q').placeholder = `Szukaj w ${s.szukarka} albo wpisz adres`;
  const widziane = new Set();
  const poz = [...s.zakladki.map((z) => ({ url: z.url, nazwa: z.tytul, host: new URL(z.url).host, ikona: z.ikona })), ...s.czeste.map((c) => ({ url: `https://${c.host}/`, nazwa: c.host.replace(/^www\./, ''), host: c.host }))].filter((p) => !widziane.has(p.host) && widziane.add(p.host)).slice(0, 8);
  $('#skroty').hidden = !poz.length;
  $('#skroty').append(...poz.map((p) => el('a', { href: p.url, title: p.nazwa }, el('i', { textContent: p.host.replace(/^www\./, '')[0].toUpperCase() }), el('span', { textContent: p.nazwa }))));
  if (s.zadania.length) { $('#dzis').hidden = false; $('#dzis').append(el('h3', { textContent: 'Do zrobienia' }), ...s.zadania.map((z) => el(z.url ? 'a' : 'div', z.url ? { href: z.url } : {}, el('time', { textContent: kiedy(z.termin), className: z.termin < Date.now() ? 'zle' : '' }), el('span', { textContent: z.tytul })))); }
  const ile = Object.values(s.listy).reduce((a, l) => a + l.wpisy, 0);
  $('#stopka').textContent = s.prywatne ? 'Okno prywatne: historia i ciasteczka znikną po jego zamknięciu. Dostawca internetu i odwiedzane strony nadal widzą Twój ruch.'
    : ile ? `Ochrona zna ${liczba(ile)} szkodliwych adresów. Od uruchomienia zatrzymała ${liczba(s.licznik)} reklam i skryptów śledzących.` : 'Listy szkodliwych stron jeszcze się nie wczytały. Sprawdź połączenie z internetem.';
});
$('#f').onsubmit = (e) => { e.preventDefault(); const t = $('#q').value.trim(); if (t) ostoja('idz', t); };
