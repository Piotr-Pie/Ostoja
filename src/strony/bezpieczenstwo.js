'use strict';
const ZNAK = { ok: 'M5 12.5l4.5 4.5L19 7.5', uwaga: 'M12 4L2.8 20h18.4zM12 10v4.5M12 17.3v.1', zle: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4', info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 7.8v.1' }, SL = { ok: 'W porządku', uwaga: 'Do sprawdzenia', zle: 'Zagrożenie', info: 'Informacja' };
const znak = (s) => { const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); v.setAttribute('viewBox', '0 0 24 24'); v.setAttribute('role', 'img'); v.setAttribute('aria-label', SL[s]); p.setAttribute('d', ZNAK[s]); v.append(p); return v; };
const KOL = { zle: 0, uwaga: 1, info: 2, ok: 3 };
async function rysuj() {
  const d = await os('przeglad'), w = [...(d.wyniki || [])].sort((a, b) => KOL[a.stan] - KOL[b.stan]), zle = w.filter((x) => x.stan === 'zle').length, uw = w.filter((x) => x.stan === 'uwaga').length;
  if (!d.czas) { $('#lista').replaceChildren(el('p', { className: 'cichy', textContent: d.trwa ? 'Trwa pierwszy przegląd.' : 'Jeszcze nic nie sprawdzano.' })); return; }
  $('#lista').replaceChildren(el('p', { className: 'ocena', textContent: zle ? `Trzeba działać. Zagrożeń: ${zle}` : uw ? `Rzeczy do sprawdzenia: ${uw}` : 'Nie znaleziono nic groźnego' }), el('p', { className: 'cichy', style: 'margin:0 0 10px', textContent: `Ostatni przegląd ${kiedy(d.czas)}. Powtarzamy go sami raz dziennie, gdy komputer odpoczywa.` }),
    ...w.map((x) => el('div', { className: `punkt ${x.stan}` }, znak(x.stan), el('div', {}, el('strong', { textContent: x.nazwa }), el('p', { textContent: x.opis }), x.wiecej?.length ? el('details', { open: x.stan === 'zle' }, el('summary', { textContent: `Pokaż (${x.wiecej.length})` }), ...x.wiecej.map((t) => el('p', { textContent: t }))) : null), x.akcja ? przycisk(x.akcja.tekst, (e) => zajety(e.target, 'Chwila…', async () => { await os('przegladAkcja', x.akcja.co); await rysuj(); })) : el('span'))),
    ...(d.zdarzenia.length ? [el('h2', { textContent: 'Co zatrzymaliśmy' }), ...d.zdarzenia.slice(0, 60).map((z) => el('div', { className: 'ust' }, el('div', {}, z.tekst, el('p', { textContent: `${z.strona || ''}, ${kiedy(z.czas)}` }))))] : []),
    el('p', { className: 'cichy', style: 'margin-top:28px', textContent: 'Ten przegląd łapie znane programy szpiegujące i typowe ślady włamania. Nie zastępuje antywirusa: nowy keylogger może się ukryć przed każdym programem.' }));
}
const start = () => zajety($('#start'), 'Sprawdzam…', async () => { if (!$('#lista .punkt')) $('#lista').replaceChildren(el('p', { className: 'cichy', textContent: 'Trwa pierwszy przegląd. To może potrwać do minuty.' })); await os('przegladUruchom'); await rysuj(); });
$('#start').onclick = start;
rysuj().then(async () => { const d = await os('przeglad'); if (!d.czas) start(); });
