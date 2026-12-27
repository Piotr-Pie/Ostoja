'use strict';
const PORZADKI = { grozne: 'Podejrzane adresy', martwe: 'Nie działają', duplikaty: 'Powtórzone', kosz: 'Kosz' }, WIDOKI = { wszystkie: 'Wszystkie', potem: 'Na potem', czeste: 'Najczęściej otwierane', luzne: 'Bez folderu', zapomniane: 'Dawno nieotwierane' };
let w = { widok: 'wszystkie' }, d, zazn = new Set(), lista = [];
const PASEK = 1, pod = (r) => d.foldery.filter((f) => f.rodzic === r), sciezki = () => { const w2 = [], idz = (r, g) => pod(r).forEach((f) => { w2.push({ ...f, g }); idz(f.id, g + 1); }); idz(null, 0); return w2; };
const przenies = async (ids, folder) => { for (const id of ids) await os('zmienZakladke', { id, folder }); zazn.clear(); await rysuj(); powiedz(ids.length > 1 ? `Przeniesiono: ${ids.length}` : 'Przeniesiono'); };

async function rysuj() {
  const q = $('#q').value.trim(), cel = JSON.stringify([w, q]); const n = await os('zakladki', q ? { szukaj: q } : w.folder ? { folder: w.folder } : w.tag ? { tag: w.tag } : { widok: w.widok }); if (JSON.stringify([w, $('#q').value.trim()]) !== cel) return;
  d = n; lista = d.lista; zazn = new Set([...zazn].filter((i) => lista.some((z) => z.id === i))); spis(); narz(); wiersze();
  $('#tyt').textContent = q ? 'Wyniki' : w.folder ? d.foldery.find((f) => f.id === w.folder)?.nazwa || 'Zakładki' : w.tag ? `#${w.tag}` : w.widok === 'wszystkie' ? 'Zakładki' : WIDOKI[w.widok] || PORZADKI[w.widok];
}
const idz = (x) => { w = x; $('#q').value = ''; zazn.clear(); $('#info').replaceChildren(); rysuj(); scrollTo(0, 0); };
function spis() {
  const q = !!$('#q').value.trim(), l = d.liczniki, poz = (t, ile, x, wl, g = 0) => { const b = el('button', { className: wl && !q ? 'wl' : '', onclick: () => idz(x), style: g ? `padding-left:${10 + g * 16}px` : '' }, el('span', { textContent: t }), el('small', { textContent: ile || '' })); return b; };
  const fol = (f) => { const b = poz(f.nazwa, f.ile, { folder: f.id }, w.folder === f.id, f.g); b.ondragover = (e) => { e.preventDefault(); b.classList.add('cel'); }; b.ondragleave = () => b.classList.remove('cel'); b.ondrop = (e) => { e.preventDefault(); b.classList.remove('cel'); const i = JSON.parse(e.dataTransfer.getData('text/x-ostoja') || '[]'); if (i.length) przenies(i, f.id); }; return b; };
  const por = Object.keys(PORZADKI).filter((k) => l[k]);
  $('#spis').replaceChildren(...Object.entries(WIDOKI).filter(([k]) => k === 'wszystkie' || l[k]).map(([k, t]) => poz(t, l[k], { widok: k }, w.widok === k)), el('h3', { textContent: 'Foldery' }), ...sciezki().map(fol), nowyFolder(),
    ...(d.tagi.length ? [el('h3', { textContent: 'Tagi' }), el('div', { className: 'grupa', style: 'padding:0 8px;gap:6px' }, ...d.tagi.slice(0, 24).map((t) => { const b = przycisk(t.nazwa, () => idz({ tag: t.nazwa }), 'zeton' + (w.tag === t.nazwa ? ' wl' : '')); b.style = 'width:auto;border:1px solid var(--linia);padding:3px 10px'; return b; }))] : []),
    ...(por.length ? [el('h3', { textContent: 'Do posprzątania' }), ...por.map((k) => poz(PORZADKI[k], l[k], { widok: k }, w.widok === k))] : []));
}
function nowyFolder() { const b = el('button', { onclick: () => { const i = el('input', { type: 'text', placeholder: 'Nazwa folderu', style: 'width:100%', onkeydown: async (e) => { if (e.key === 'Enter' && i.value.trim()) { const id = await os('nowyFolder', { nazwa: i.value, rodzic: w.folder ?? null }); idz({ folder: id }); } if (e.key === 'Escape') rysuj(); } }); b.replaceWith(i); i.focus(); } }, el('span', { textContent: '+ Nowy folder', className: 'cichy' })); return b; }
function wyborFolderu(wart, f) { const s = el('select', { ariaLabel: 'Folder', onchange: () => f(s.value ? +s.value : null) }, el('option', { value: '', textContent: 'Bez folderu' }), ...sciezki().map((x) => el('option', { value: x.id, textContent: '\u2003'.repeat(x.g) + x.nazwa }))); s.value = wart ?? ''; return s; }
function narz() {
  const n = $('#narz'), ids = [...zazn]; document.body.classList.toggle('zaznaczanie', !!ids.length);
  if (ids.length) { const s = wyborFolderu(null, (f) => przenies(ids, f)); s.prepend(el('option', { textContent: 'Przenieś do…', value: 'x' })); s.value = 'x';
    return n.replaceChildren(el('span', { className: 'zlicz', textContent: `Zaznaczone: ${ids.length}` }), ...(w.widok === 'kosz' ? [przycisk('Przywróć', async () => { await os('przywrocZakladki', ids); zazn.clear(); rysuj(); }, 'glowny')] : [przycisk('Otwórz', () => { lista.filter((z) => zazn.has(z.id)).slice(0, 15).forEach((z) => os('otworz', z.url)); }), s, tagujWiele(ids), przycisk('Usuń', async () => { await os('usunZakladki', ids); zazn.clear(); await rysuj(); powiedz('Przeniesiono do kosza'); })]), przycisk('Zaznacz wszystkie', () => { lista.forEach((z) => zazn.add(z.id)); narz(); wiersze(); }, 'lekki'), przycisk('Odznacz', () => { zazn.clear(); narz(); wiersze(); }, 'lekki')); }
  const f = w.folder && w.folder !== PASEK ? d.foldery.find((x) => x.id === w.folder) : null;
  n.replaceChildren(...[f ? przycisk('Zmień nazwę', (e) => { const i = el('input', { type: 'text', value: f.nazwa, onkeydown: async (k) => { if (k.key === 'Enter') { await os('zmienFolder', { id: f.id, nazwa: i.value }); rysuj(); } if (k.key === 'Escape') rysuj(); } }); e.target.replaceWith(i); i.select(); }) : null, f ? napewno('Usuń folder', async () => { await os('usunFolder', f.id); idz({ widok: 'wszystkie' }); powiedz('Zakładki z folderu są w koszu'); }) : null,
    w.widok === 'duplikaty' ? przycisk('Połącz powtórzone', async () => { const i = await os('scalDuplikaty'); powiedz(`Połączono: ${i}`); idz({ widok: 'wszystkie' }); }, 'glowny') : null,
    ...(w.widok && w.widok !== 'kosz' && w.widok !== 'duplikaty' ? [przycisk('Uporządkuj za mnie', plan, 'glowny'), przycisk('Sprawdź linki', (e) => zajety(e.target, 'Sprawdzam…', async () => { const r = await os('sprawdzLinki'); await rysuj(); powiedz(d.liczniki.martwe ? `Nie działa: ${d.liczniki.martwe}` : 'Wszystkie zakładki działają'); return r; })), przycisk('Wczytaj z innej przeglądarki', wczytaj), przycisk('Zapisz do pliku', async () => { if (await os('eksportuj')) powiedz('Zakładki zapisane do pliku'); })] : [])].filter(Boolean));
}
function tagujWiele(ids) { const b = przycisk('Dodaj tag', () => { const i = el('input', { type: 'text', placeholder: 'Tag, potem Enter', onkeydown: async (e) => { if (e.key !== 'Enter' || !i.value.trim()) return; for (const z of lista.filter((x) => zazn.has(x.id))) await os('zmienZakladke', { id: z.id, tagi: [...z.tagi, i.value] }); rysuj(); } }); b.replaceWith(i); i.focus(); }); return b; }
function wiersze() {
  const l = $('#lista'), PUSTE = { wszystkie: 'Nie masz jeszcze zakładek. Dodasz je gwiazdką w pasku adresu albo wczytasz z innej przeglądarki.', potem: 'Nic nie czeka na później.' };
  if (!lista.length) return l.replaceChildren(el('p', { className: 'cichy', textContent: $('#q').value.trim() ? 'Nic nie pasuje. Spróbuj innego słowa ze strony.' : PUSTE[w.widok] || 'Tu jest pusto. Przeciągnij zakładki na nazwę folderu po lewej.' }));
  l.replaceChildren(...lista.map((z) => {
    const c = el('input', { type: 'checkbox', checked: zazn.has(z.id), ariaLabel: `Zaznacz ${z.tytul}`, onchange: () => { c.checked ? zazn.add(z.id) : zazn.delete(z.id); r.classList.toggle('zazn', c.checked); narz(); } });
    const r = el('div', { className: 'zak' + (zazn.has(z.id) ? ' zazn' : ''), draggable: true, ondragstart: (e) => { e.dataTransfer.setData('text/x-ostoja', JSON.stringify(zazn.has(z.id) ? [...zazn] : [z.id])); } }, c, obrazek(z), el('a', { href: z.url, title: z.url, draggable: false }, el('strong', { textContent: z.tytul }), el('small', { textContent: host(z.url) + (z.notatka ? ` · ${z.notatka}` : '') })), ...z.tagi.slice(0, 3).map((t) => przycisk(t, () => idz({ tag: t }), 'tag')),
      ...(w.widok === 'kosz' ? [przycisk('Przywróć', async () => { await os('przywrocZakladki', [z.id]); rysuj(); })] : [przycisk('Zmień', () => edytuj(z, r)), przycisk('Usuń', async () => { await os('usunZakladki', [z.id]); r.remove(); rysuj(); powiedz('Przeniesiono do kosza'); })])); return r;
  }));
}
function edytuj(z, r) {
  let folder = z.folder; const t = el('input', { type: 'text', value: z.tytul, ariaLabel: 'Nazwa' }), u = el('input', { type: 'text', value: z.url, ariaLabel: 'Adres' }), g = el('input', { type: 'text', value: z.tagi.join(', '), placeholder: 'Tagi, po przecinku' }), n = el('textarea', { rows: 2, value: z.notatka || '', placeholder: 'Notatka' }), p = el('input', { type: 'checkbox', checked: !!z.naPotem, className: 'przel' });
  const zap = async () => { await os('zmienZakladke', { id: z.id, tytul: t.value, url: u.value, tagi: g.value.split(','), notatka: n.value, naPotem: p.checked, folder }); rysuj(); };
  r.replaceWith(el('div', { className: 'edycja', onkeydown: (e) => { if (e.key === 'Enter' && e.target !== n) zap(); if (e.key === 'Escape') rysuj(); } }, t, u, wyborFolderu(z.folder, (f) => { folder = f; }), g, n, el('label', { style: 'display:flex;gap:10px;align-items:center' }, p, 'Na potem'), el('div', { className: 'akcje' }, przycisk('Anuluj', rysuj), przycisk('Zapisz', zap, 'glowny')))); t.focus();
}
async function plan() {
  const p = await os('planPorzadkow'), i = $('#info'); if (!p.length) return powiedz(d.liczniki.luzne ? 'Dla reszty nie mam dobrego folderu' : 'Wszystko jest już w folderach');
  const wyb = new Map(p.map((x) => [x.id, x]));
  i.replaceChildren(el('div', { className: 'propoz' }, el('h2', { textContent: 'Tak to ułożę' }), el('p', { className: 'cichy', textContent: 'Odznacz to, co ma zostać na swoim miejscu.' }), ...p.map((x) => el('label', { title: x.powod }, el('input', { type: 'checkbox', checked: true, onchange: (e) => { e.target.checked ? wyb.set(x.id, x) : wyb.delete(x.id); } }), el('span', { textContent: x.tytul }), el('b', { textContent: x.nazwa }))),
    el('div', { className: 'grupa' }, przycisk('Przenieś', async () => { const n = await os('zastosujPlan', [...wyb.values()]); i.replaceChildren(); await rysuj(); powiedz(`Uporządkowano: ${n}`); }, 'glowny'), przycisk('Anuluj', () => i.replaceChildren())))); scrollTo(0, 0);
}
async function wczytaj() {
  const l = await os('przegladarki'), i = $('#info'), wez = (k) => async () => { const r = await os('importuj', k); if (!r) return; i.replaceChildren(); await rysuj(); powiedz(`Wczytano: ${r.dodane}${r.pominiete ? `, pominięto powtórzone: ${r.pominiete}` : ''}`); };
  i.replaceChildren(el('div', { className: 'propoz' }, el('h2', { textContent: 'Skąd wczytać zakładki?' }), el('div', { className: 'grupa' }, ...l.map((x) => przycisk(x.nazwa, wez(x.i), 'glowny')), przycisk('Z pliku HTML', wez(null)), przycisk('Anuluj', () => i.replaceChildren(), 'lekki')), l.length ? null : el('p', { className: 'cichy', textContent: 'Nie widać tu Chrome, Edge ani podobnej przeglądarki. W Firefoksie zapisz zakładki do pliku HTML i wskaż go tutaj.' })));
}
let zeg; $('#q').oninput = () => { clearTimeout(zeg); zeg = setTimeout(rysuj, 90); };
addEventListener('focus', () => { if (!zazn.size && !$('.edycja') && !$('.propoz') && document.activeElement.tagName !== 'INPUT') rysuj(); });
rysuj();
