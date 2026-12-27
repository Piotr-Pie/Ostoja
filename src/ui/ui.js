'use strict';
const $ = (s, w = document) => w.querySelector(s);
const el = (tag, wl = {}, ...dzieci) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(wl)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...dzieci.filter((d) => d != null));
  return e;
};
const ikona = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#i-${n}`); s.append(u); return s; };
const P = most.polecenie;
let S = null, panel = null, okienko = null, okienkoPo = null, pisze = false, ostatniAdres = null;
const pole = $('#adres');

// ---- układ okna ----
const MARG = 6;
function uklad() {
  const g = $('#gora').offsetHeight, sz = $('#szyna').hidden ? MARG : 72, p = $('#panel');
  $('#szyna').style.top = p.style.top = g + 'px'; p.style.left = sz + 'px';
  P('uklad', { gora: g, lewo: sz + (panel ? p.offsetWidth + MARG : 0), pasek: sz });
}
const py = (co, arg) => most.pytaj(co, arg).catch((e) => { komunikat(e.message.replace(/^Error: /, '')); throw e; });
new ResizeObserver(uklad).observe($('#gora'));
const nakladka = () => P('nakladka', !$('#podpowiedzi').hidden || !!okienko || !$('#komunikat').hidden);
const ikonka = (z) => { const lit = () => el('i', { className: 'ikonka', textContent: (z.tytul || '?').trim()[0]?.toUpperCase() || '?' }); if (!z.ikona) return lit(); const i = el('img', { className: 'ikonka', alt: '', loading: 'lazy' }); i.onerror = () => i.replaceWith(lit()); i.src = z.ikona; return i; };

// ---- karty ----
const wezly = new Map();
function rysujKarty() {
  const k = $('#karty');
  for (const [id, w] of wezly) if (!S.karty.some((x) => x.id === id)) { wezly.delete(id); w.style.width = w.offsetWidth + 'px'; void w.offsetWidth; w.classList.add('znika'); setTimeout(() => w.remove(), S.animacje ? 200 : 0); }
  if (lapana) return; // w trakcie przesuwania kolejność trzyma mysz
  const stoja = [...k.children].filter((x) => !x.classList.contains('znika'));
  S.karty.forEach((t, i) => {
    let w = wezly.get(t.id);
    if (!w) {
      w = el('div', { className: 'karta', role: 'tab' },
        el('span', { className: 'kropka' }), el('img', { alt: '', hidden: true, onerror: (e) => { e.target.zle = e.target.src; e.target.hidden = true; $('.kropka', w).hidden = false; } }), el('span', { className: 't' }),
        el('button', { className: 'dzw', hidden: true, onmousedown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); P('wycisz', t.id); } }),
        el('button', { className: 'x', title: 'Zamknij kartę (Ctrl+W)', onmousedown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); P('zamknij', t.id); } }, ikona('stop')));
      w.addEventListener('pointerdown', (e) => { if (e.button === 0 && !e.target.closest('button')) { P('wybierz', t.id); chwyc(w, t.id, e); } });
      w.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
      w.addEventListener('auxclick', (e) => { if (e.button === 1) P('zamknij', t.id); });
      w.addEventListener('contextmenu', (e) => { e.preventDefault(); P('menuKarty', t.id); });
      if (wezly.size && S.animacje) { w.dataset.nowa = 1; setTimeout(() => { delete w.dataset.nowa; w.classList.remove('nowa'); }, 260); }
      wezly.set(t.id, w);
    }
    if (stoja[i] !== w) { const j = stoja.indexOf(w); if (j >= 0) stoja.splice(j, 1); k.insertBefore(w, stoja[i] || null); stoja.splice(i, 0, w); }
    w.className = `karta${t.id === S.aktywna ? ' akt' : ''}${t.laduje ? ' laduje' : ''}${t.uspiona ? ' uspiona' : ''}${w.dataset.nowa ? ' nowa' : ''}`;
    w.setAttribute('aria-selected', t.id === S.aktywna);
    w.title = t.tytul;
    $('.t', w).textContent = t.tytul;
    const img = $('img', w), zIkona = !!t.ikona && !t.laduje && img.zle !== t.ikona;
    if (t.ikona && img.src !== t.ikona && img.zle !== t.ikona) img.src = t.ikona;
    img.hidden = !zIkona; $('.kropka', w).hidden = zIkona;
    const d = $('.dzw', w), stan = t.wyciszona ? 'cisza' : t.slychac ? 'dzwiek' : '';
    if (d.dataset.stan !== stan) { d.dataset.stan = stan; d.hidden = !stan; d.title = t.wyciszona ? 'Włącz dźwięk' : 'Wycisz kartę'; if (stan) d.replaceChildren(ikona(stan)); }
  });
  k.classList.toggle('waskie', S.karty.length && innerWidth / S.karty.length < 110);
}

// Łapanie karty: idzie za myszą, a sąsiednie płynnie robią jej miejsce.
let lapana = null;
function chwyc(w, id, e0) {
  const x0 = e0.clientX; let poz = null;
  const ruch = (e) => {
    const dx = e.clientX - x0;
    if (!lapana) { if (Math.abs(dx) < 6) return; w.setPointerCapture(e0.pointerId); const l = [...wezly.values()].sort((a, b) => a.offsetLeft - b.offsetLeft); lapana = { l, z: l.indexOf(w), r: l.map((x) => ({ x: x.offsetLeft, s: x.offsetWidth })) }; w.classList.add('lapana'); }
    const { l, z, r } = lapana, min = r[0].x - r[z].x, max = r.at(-1).x + r.at(-1).s - r[z].x - r[z].s, d = Math.max(min, Math.min(max, dx)), sr = r[z].x + d + r[z].s / 2;
    poz = z; r.forEach((q, i) => { if (i < z && sr < q.x + q.s / 2 + 1) poz = Math.min(poz, i); if (i > z && sr > q.x + q.s / 2 - 1) poz = Math.max(poz, i); });
    w.style.transform = `translateX(${d}px)`; const kr = r[z].s + 3;
    l.forEach((x, i) => { if (x !== w) x.style.transform = i > z && i <= poz ? `translateX(${-kr}px)` : i < z && i >= poz ? `translateX(${kr}px)` : ''; });
  };
  const koniec = () => {
    removeEventListener('pointermove', ruch); removeEventListener('pointerup', koniec); removeEventListener('pointercancel', koniec);
    if (!lapana) return; const { l, z, r } = lapana;
    // Najpierw dosuwa się na miejsce, dopiero potem zmienia się kolejność, więc nic nie skacze.
    const cel = poz > z ? r[poz].x + r[poz].s - r[z].s - r[z].x : r[poz].x - r[z].x; w.classList.remove('lapana'); w.classList.add('puszczona'); w.style.transform = `translateX(${cel}px)`;
    setTimeout(() => { for (const x of l) { x.style.transition = 'none'; x.style.transform = ''; } w.classList.remove('puszczona'); lapana = null; const t = S.karty.splice(S.karty.findIndex((x) => x.id === id), 1); S.karty.splice(poz, 0, ...t); rysujKarty(); if (poz !== z) P('przesun', { id, na: poz }); requestAnimationFrame(() => requestAnimationFrame(() => { for (const x of l) x.style.transition = ''; })); }, S.animacje ? 170 : 0);
  };
  addEventListener('pointermove', ruch); addEventListener('pointerup', koniec); addEventListener('pointercancel', koniec);
}

// ---- pasek adresu ----
const STANY = { bezpieczna: ['klodka', ''], http: ['uwaga', 'Niezabezpieczona'], podejrzana: ['uwaga', 'Podejrzana'], grozna: ['uwaga', 'Niebezpieczna'], blad: ['uwaga', ''], wewnetrzna: ['lupa', ''] };
// Litery w ścieżce pokazujemy normalnie (Jeż zamiast Je%C5%BC); spacje, znaki sterujące i odwracające kierunek zostają zakodowane.
const litery = (t) => t.replace(/(?:%[89a-f][0-9a-f])+/gi, (k) => { try { const d = decodeURIComponent(k); return /^[\p{L}\p{M}\p{N}]+$/u.test(d) ? d : k; } catch { return k; } });
function ladnyAdres(a) { return litery(a.replace(/^https:\/\//, '').replace(/^([^/]+)\/$/, '$1')); }
function rysuj() {
  document.body.className = S.animacje ? '' : 'bez-ruchu';
  if ($('#szyna').hidden === S.pasekNarzedzi) { $('#szyna').hidden = !S.pasekNarzedzi; if (!S.pasekNarzedzi && panel) otworzPanel(panel); uklad(); }
  $('#zaslona').hidden = !S.podglad; $('#tropek').hidden = S.prywatne;
  rysujKarty();
  const s = S.strona;
  if (!s) return;
  if (s.adres !== ostatniAdres) { ostatniAdres = s.adres; if (!pisze) pole.value = ladnyAdres(s.adres); }
  pole.placeholder = S.prywatne ? 'Okno prywatne. Wpisz adres lub szukaj' : 'Wpisz adres lub szukaj';
  const [ik, opis] = STANY[s.stan], st = $('#stan');
  st.className = s.stan; $('use', st).setAttribute('href', `#i-${ik}`); $('span', st).textContent = opis;
  $('#wstecz').disabled = !s.wstecz; $('#dalej').disabled = !s.dalej;
  $('#postep').classList.toggle('trwa', s.laduje); $('#odswiez use').setAttribute('href', s.laduje ? '#i-stop' : '#i-odswiez'); $('#odswiez').title = s.laduje ? 'Zatrzymaj (Esc)' : 'Odśwież (Ctrl+R)';
  $('#gwiazda').classList.toggle('jest', s.zakladka); $('#gwiazda').hidden = s.stan === 'wewnetrzna';
  $('#gwiazda').title = s.zakladka ? 'Zmień zakładkę (Ctrl+D)' : 'Zapisz w zakładkach (Ctrl+D)';
  $('#powieksz').hidden = s.zoom === 100; $('#powieksz').textContent = s.zoom + '%';
  const b = $('#tarcza b'); b.hidden = !s.zablokowane; b.textContent = s.zablokowane > 999 ? '999+' : s.zablokowane;
  const trwa = S.pobrane.filter((p) => ['trwa', 'kolejka', 'pytanie', 'skan'].includes(p.stan)).length, lb = (n, ile) => { const b = $(n + ' b'); b.hidden = !ile; b.textContent = ile > 99 ? '99+' : ile; };
  lb('[data-p=pobrane]', trwa); lb('[data-p=zadania]', S.zalegle); lb('#tropek', S.nieprzeczytane);
  $('[data-p=eq]').classList.toggle('dziala', S.eq.wlaczony); $('[data-p=muzyka]').classList.toggle('dziala', !!S.muzyka?.gra); $('[data-p=tlumacz]').classList.toggle('dziala', !!s.tlumaczenie);
  for (const b of document.querySelectorAll('#szyna [data-p]')) { b.classList.toggle('wl', panel === b.dataset.p); b.setAttribute('aria-pressed', panel === b.dataset.p); }
  if (S.pasekZakladek === $('#pasek-zakladek').hidden) { $('#pasek-zakladek').hidden = !S.pasekZakladek; if (S.pasekZakladek) rysujPasek(); }
  rysujPytania();
  eq.ustaw(S.eq);
  if (panel === 'eq') odswiezEq(); else if (panel) PANELE[panel]?.stan?.();
}

const OPISY = { geolocation: 'poznać Twoje położenie', 'geolocation-approximate': 'poznać Twoje przybliżone położenie', notifications: 'wysyłać powiadomienia', 'clipboard-read': 'odczytać schowek' };
function opisPytania(p) {
  if (p.typ === 'media') { const m = p.media || []; return 'używać ' + (m.includes('video') && m.includes('audio') ? 'kamery i mikrofonu' : m.includes('video') ? 'kamery' : 'mikrofonu'); }
  if (p.typ === 'openExternal') return `otworzyć inny program na komputerze (${String(p.cel || '').split(':')[0]}:)`;
  return OPISY[p.typ] || p.typ;
}
let pytaniaKlucz = '';
function rysujPytania() {
  const klucz = JSON.stringify([S.pytania.map((p) => p.id), S.belki]);
  if (klucz === pytaniaKlucz) return;
  pytaniaKlucz = klucz;
  $('#belki').replaceChildren(...S.pytania.map((p) => el('div', { className: 'belka', role: 'alertdialog' },
    el('p', {}, el('strong', { textContent: p.skad.replace(/^https?:\/\//, '') }), ` chce ${opisPytania(p)}.`),
    el('button', { className: 'tekst', textContent: 'Odmów', onclick: () => P('odpowiedz', { id: p.id, tak: false }) }),
    el('button', { className: 'tekst', textContent: 'Zezwól', onclick: () => P('odpowiedz', { id: p.id, tak: true }) }))),
    ...S.belki.map((b) => el('div', { className: `belka ${b.rodzaj}`, role: b.rodzaj === 'zle' ? 'alert' : 'status' }, el('p', { textContent: b.tekst }), ...b.przyciski.map((p, i) => el('button', { className: p.glowny ? 'pelny' : 'tekst', textContent: p.tekst, onclick: () => P('belka', { id: b.id, i }) })))));
}

// ---- podpowiedzi ----
const lista = $('#podpowiedzi');
let wyb = -1, poz = [], nrPyt = 0;
async function podpowiadaj() {
  const t = pole.value.trim(), nr = ++nrPyt;
  if (!t) return zamknijPodpowiedzi();
  const w = await most.podpowiedzi(t);
  if (nr !== nrPyt || !pisze) return;
  poz = w; wyb = -1;
  if (!w.length) return zamknijPodpowiedzi();
  lista.replaceChildren(...w.map((h, i) => el('button', { role: 'option', onmousedown: (e) => { e.preventDefault(); idz(h.url); } }, el('span', { textContent: h.tytul || ladnyAdres(h.url) }), el('small', { textContent: (h.zakladka ? '★ ' : '') + ladnyAdres(h.url) }))));
  const r = $('#pole').getBoundingClientRect();
  Object.assign(lista.style, { left: r.left + 'px', top: r.bottom + 4 + 'px', width: r.width + 'px' });
  lista.hidden = false; nakladka();
}
function zamknijPodpowiedzi() { nrPyt++; if (!lista.hidden) { lista.hidden = true; nakladka(); } }
function idz(t) { pisze = false; zamknijPodpowiedzi(); ostatniAdres = null; pole.blur(); P('idz', t); }
pole.addEventListener('focus', () => { zamknijOkienko(); if (S?.strona) pole.value = pisze ? pole.value : S.strona.adres; setTimeout(() => pole.select()); });
pole.addEventListener('blur', () => { pisze = false; zamknijPodpowiedzi(); if (S?.strona) pole.value = ladnyAdres(S.strona.adres); });
pole.addEventListener('input', () => { pisze = true; podpowiadaj(); });
pole.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && pole.value.trim()) idz(wyb >= 0 ? poz[wyb].url : e.ctrlKey && !/[.\s]/.test(pole.value) ? `www.${pole.value}.com` : pole.value);
  if (e.key === 'Escape') { pisze = false; zamknijPodpowiedzi(); pole.value = S.strona.adres; pole.select(); }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !lista.hidden) {
    e.preventDefault(); wyb = (wyb + (e.key === 'ArrowDown' ? 1 : -1) + poz.length + 1) % (poz.length + 1); if (wyb === poz.length) wyb = -1;
    [...lista.children].forEach((x, i) => x.classList.toggle('wyb', i === wyb));
  }
});

// ---- menu i okienko strony ----
function zamknijOkienko() { if (okienko) { const po = okienkoPo; okienko = okienkoPo = null; po?.(); $('#okienko').hidden = true; nakladka(); } }
function pokazOkienko(rodzaj, lewo, ...tresc) {
  if (okienko === rodzaj) return zamknijOkienko();
  okienko = rodzaj;
  const o = $('#okienko'); o.className = rodzaj; o.replaceChildren(...tresc); o.style.left = lewo == null ? '' : lewo + 'px';
  o.style.top = $('#narzedzia').getBoundingClientRect().bottom - 2 + 'px'; o.hidden = false; nakladka();
}
const poz1 = (nazwa, skrot, f) => el('button', { className: 'poz', role: 'menuitem', onclick: () => { zamknijOkienko(); f(); } }, el('span', { textContent: nazwa }), el('kbd', { textContent: skrot }));
$('#menu-przycisk').onclick = () => pokazOkienko('menu', null,
  poz1('Nowa karta', 'Ctrl+T', () => P('nowa')), poz1('Nowe okno', 'Ctrl+N', () => P('noweOkno')), poz1('Nowe okno prywatne', 'Ctrl+Shift+N', () => P('prywatne')), el('hr'),
  poz1('Historia', 'Ctrl+H', () => P('otworz', 'historia')), poz1('Wszystkie zakładki', 'Ctrl+Shift+O', () => P('otworz', 'zakladki')), poz1(S.pasekZakladek ? 'Ukryj pasek zakładek' : 'Pokaż pasek zakładek', 'Ctrl+Shift+B', () => P('pasekZakladek')), poz1(S.pasekNarzedzi ? 'Ukryj narzędzia z boku' : 'Pokaż narzędzia z boku', '', () => P('pasekNarzedzi')), el('hr'), poz1('Otwórz plik z komputera', 'Ctrl+O', () => P('otworzPlik')), poz1('Zapisz stronę jako PDF', 'Ctrl+Shift+P', () => P('pdf')),
  poz1('Powiększ', 'Ctrl++', () => P('zoom', 1)), poz1('Pomniejsz', 'Ctrl+−', () => P('zoom', -1)), poz1('Znajdź na stronie', 'Ctrl+F', otworzSzukajke), poz1('Drukuj', 'Ctrl+P', () => P('drukuj')), el('hr'), poz1('Pełny ekran', 'F11', () => P('pelny')), poz1('Narzędzia dla programistów', 'F12', () => P('narzedzia')), el('hr'),
  poz1('Ustawienia', '', () => P('otworz', 'ustawienia')), poz1('Zakończ', '', () => P('zakoncz')));

function oStronie(kto) {
  const s = S.strona;
  const T = {
    bezpieczna: ['Połączenie szyfrowane', 'Nikt po drodze nie odczyta tego, co wysyłasz. Sama kłódka nie oznacza, że strona jest uczciwa. Tej strony nie ma na listach oszustw.'],
    http: ['Połączenie bez szyfrowania', 'Nie wpisuj tu haseł ani numeru karty. Inni w tej samej sieci mogą je odczytać.'],
    podejrzana: ['Ta strona wygląda podejrzanie', s.powod], grozna: ['Strona z listy oszustw', `${s.powod || ''} Nie podawaj tu żadnych danych.`],
    blad: ['Strona się nie otworzyła', s.adres], wewnetrzna: ['Strona przeglądarki', 'Ta strona jest częścią Ostoi i nie łączy się z internetem.'],
  }[s.stan];
  const zSieci = /^https?:/.test(s.adres) && s.stan !== 'blad' && s.host;
  pokazOkienko('stan', Math.min($(kto).getBoundingClientRect().left, innerWidth - 372),
    el('h2', { textContent: T[0] }), el('p', { textContent: T[1] }),
    zSieci ? el('div', {}, ...BLOKADY.map(([co, n]) => przelacznik(n, S.blokady[co], (t) => { zamknijOkienko(); P('blokada', { co, tak: t }); })), el('hr'),
      przelacznik(`Wyjątek dla ${s.host}`, s.wyjatek, () => { zamknijOkienko(); P('reklamyTu'); }),
      el('p', { textContent: s.wyjatek ? 'Na tej stronie niczego nie blokujemy.' : s.zablokowane ? `Zatrzymane na tej stronie: ${s.zablokowane}` : 'Ta strona nie próbowała Cię śledzić.', style: 'margin:8px 0 4px' }),
      s.sledzacy.length ? el('details', {}, el('summary', { textContent: `Kto próbował śledzić (${s.sledzacy.length})` }), ...s.sledzacy.map(([d, n]) => el('div', { className: 'opcja', style: 'padding:3px 0' }, el('span', { textContent: d }), el('span', { textContent: n })))) : null) : null);
}
const BLOKADY = [['reklamy', 'Blokuj reklamy i śledzenie'], ['reklamyYT', 'Blokuj reklamy na YouTube'], ['okienka', 'Blokuj wyskakujące okienka'], ['ciasteczka', 'Ukrywaj pytania o ciasteczka']];
const przelacznik = (nazwa, wl, f, opis) => el('label', { className: 'opcja' }, el('span', {}, nazwa, opis ? el('small', { className: 'opis', style: 'display:block;margin:0', textContent: opis }) : null), el('input', { type: 'checkbox', className: 'przel', checked: wl, onchange: (e) => f(e.target.checked) }));
$('#stan').onclick = () => oStronie('#stan');
$('#tarcza').onclick = () => oStronie('#tarcza');
document.addEventListener('mousedown', (e) => {
  if (okienko && !e.target.closest('#okienko,#menu-przycisk,#stan,#tarcza,#gwiazda,#pasek-zakladek')) zamknijOkienko();
  if (!e.target.closest('#pole,#podpowiedzi') && document.activeElement === pole) pole.blur();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { zamknijOkienko(); if (!$('#szukajka').hidden) zamknijSzukajke(); } });

// ---- przyciski ----
for (const id of ['wstecz', 'dalej', 'nowa']) $('#' + id).onclick = () => P(id);
$('#odswiez').onclick = () => P(S.strona.laduje ? 'stop' : 'odswiez');
$('#gwiazda').onclick = () => gwiazdka();
$('#powieksz').onclick = () => P('zoom', 0);
for (const b of document.querySelectorAll('#szyna [data-p]')) b.onclick = () => otworzPanel(b.dataset.p);
$('#tropek').onclick = () => py('tropekKlik');
$('#zaslona').onclick = () => P('zamknijPodglad');

// ---- szukanie na stronie ----
const sz = $('#szukajka'), szp = $('input', sz);
function otworzSzukajke() { sz.hidden = false; szp.focus(); szp.select(); if (szp.value) P('szukaj', { tekst: szp.value, nowe: true }); }
function zamknijSzukajke() { sz.hidden = true; $('#ile').textContent = ''; P('szukajKoniec'); }
szp.oninput = () => { if (!szp.value) $('#ile').textContent = ''; P('szukaj', { tekst: szp.value, nowe: true }); };
sz.onsubmit = (e) => { e.preventDefault(); P('szukaj', { tekst: szp.value }); };
szp.onkeydown = (e) => { if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); P('szukaj', { tekst: szp.value, wstecz: true }); } };
$('[data-s=wstecz]').onclick = () => P('szukaj', { tekst: szp.value, wstecz: true });
$('[data-s=koniec]').onclick = zamknijSzukajke;

// ---- panel boczny ----
function otworzPanel(n, dane) {
  panel = panel === n && !dane ? null : n;
  const p = $('#panel'); p.hidden = !panel; p.replaceChildren(); p.className = ''; p.scrollTop = 0;
  if (panel) { void p.offsetWidth; p.className = 'wjazd'; if (panel === 'eq') budujEq(); else PANELE[panel].buduj(p, dane); }
  uklad(); if (S) rysuj();
}
const zamknijX = () => el('button', { className: 'ik', title: 'Zamknij panel', onclick: () => otworzPanel(panel) }, ikona('stop'));
const MB = (b) => (b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.ceil(b / 1e3) + ' KB').replace('.', ',');

// ---- equalizer ----
const znak = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',');
let eqW = null;
const zmienEq = (z) => { S.eq = { ...S.eq, ...z }; eq.ustaw(S.eq); odswiezEq(); clearTimeout(zmienEq.t); zmienEq.t = setTimeout(() => P('eq', S.eq), 'wlaczony' in z ? 0 : 150); };
function budujEq() {
  const p = $('#panel'), w = eqW = {};
  w.wl = el('input', { type: 'checkbox', className: 'przel', ariaLabel: 'Włącz equalizer', onchange: () => zmienEq({ wlaczony: w.wl.checked }) });
  w.preset = el('select', { ariaLabel: 'Ustawienie', onchange: () => zmienEq({ preset: w.preset.value, pasma: [...(S.eq.wlasne[w.preset.value] || eq.PRESETY[w.preset.value])], wlaczony: true }) });
  w.zapisz = el('button', { className: 'tekst', textContent: 'Zapisz', onclick: () => {
    w.nazwa.hidden = false; w.preset.hidden = true; w.nazwa.focus();
  } });
  w.nazwa = el('input', { type: 'text', hidden: true, maxLength: 30, placeholder: 'Nazwa, potem Enter', style: 'flex:1;height:30px;border:1px solid var(--linia);border-radius:6px;background:var(--pole);padding:0 8px;min-width:0', onkeydown: (e) => {
    const n = w.nazwa.value.trim();
    if (e.key === 'Enter' && n && !eq.PRESETY[n]) { w.koniecNazwy(); zmienEq({ preset: n, wlasne: { ...S.eq.wlasne, [n]: [...S.eq.pasma] } }); }
    if (e.key === 'Escape') { e.stopPropagation(); w.koniecNazwy(); }
  }, onblur: () => w.koniecNazwy() });
  w.koniecNazwy = () => { w.nazwa.hidden = true; w.nazwa.value = ''; w.preset.hidden = false; };
  w.usun = el('button', { className: 'tekst', textContent: 'Usuń', onclick: () => { const wl = { ...S.eq.wlasne }; delete wl[S.eq.preset]; zmienEq({ wlasne: wl, preset: 'Własne' }); } });
  w.wykres = el('canvas', { id: 'wykres', role: 'img', ariaLabel: 'Krzywa equalizera i widmo dźwięku' });
  w.pasma = eq.CZEST.map((f, i) => {
    const o = el('output'), r = el('input', { type: 'range', min: -12, max: 12, step: 0.5, ariaLabel: `${f} Hz`, title: 'Dwuklik zeruje', oninput: () => { const ps = [...S.eq.pasma]; ps[i] = +r.value; zmienEq({ pasma: ps, preset: 'Własne', wlaczony: true }); }, ondblclick: () => { const ps = [...S.eq.pasma]; ps[i] = 0; zmienEq({ pasma: ps, preset: 'Własne' }); } });
    return { o, r, w: el('label', { className: 'pasmo' }, o, r, el('span', { textContent: f >= 1000 ? f / 1000 + 'k' : f })) };
  });
  w.wzm = el('input', { type: 'range', min: -12, max: 12, step: 0.5, ariaLabel: 'Przedwzmacniacz', oninput: () => zmienEq({ przedwzmacniacz: +w.wzm.value }) }); w.wzmO = el('output');
  w.auto = el('input', { type: 'checkbox', className: 'przel', ariaLabel: 'Wyrównaj głośność', onchange: () => zmienEq({ auto: w.auto.checked }) });
  w.lim = el('input', { type: 'checkbox', className: 'przel', ariaLabel: 'Limiter', onchange: () => zmienEq({ limiter: w.lim.checked }) });
  p.replaceChildren(el('div', { className: 'rzad' }, el('h2', { textContent: 'Dźwięk' }), w.wl, zamknijX()), el('div', { className: 'rzad' }, w.preset, w.nazwa, w.zapisz, w.usun), w.wykres,
    el('div', { className: 'pasma' }, ...w.pasma.map((x) => x.w)),
    el('div', { className: 'reszta' }, el('label', { className: 'suwak' }, el('span', { textContent: 'Przedwzmacniacz' }), w.wzm, w.wzmO),
      el('div', { className: 'opcja' }, el('span', { textContent: 'Obniżaj poziom przy podbiciu pasm' }), w.auto), el('div', { className: 'opcja' }, el('span', { textContent: 'Limiter przeciw trzaskom' }), w.lim)),
    el('h3', { textContent: 'Efekty' }), el('div', { className: 'grupa' }, ...Object.entries(eq.TRYBY).map(([n, e]) => el('button', { className: 'zeton', textContent: n, onclick: () => zmienEq({ efekty: { ...e }, wlaczony: true }) }))),
    ...(w.ef = [['przestrzen', 'Przestrzeń'], ['szerokosc', 'Szerokość stereo'], ['bas', 'Głębia basu']].map(([k, n]) => { const r = el('input', { type: 'range', min: 0, max: 100, step: 5, ariaLabel: n, oninput: () => zmienEq({ efekty: { ...S.eq.efekty, [k]: +r.value }, wlaczony: true }) }), o = el('output'); return { k, r, o, w: el('label', { className: 'suwak' }, el('span', { textContent: n }), r, o) }; })).map((x) => x.w),
    w.sl = przelacznik('Łagodniej na słuchawkach', false, (t) => zmienEq({ efekty: { ...S.eq.efekty, sluchawki: t }, wlaczony: true })), w.ro = przelacznik('Wyrównuj ciche i głośne fragmenty', false, (t) => zmienEq({ efekty: { ...S.eq.efekty, rownaj: t }, wlaczony: true })),
    el('p', { className: 'opis', textContent: 'Działa na dźwięk ze wszystkich kart. Filmy z zabezpieczeniem DRM mogą go omijać.' }));
  odswiezEq(); requestAnimationFrame(rysujWykres);
}
function odswiezEq() {
  const w = eqW, u = S.eq;
  if (!w || panel !== 'eq') return;
  $('#panel').classList.toggle('wylaczony', !u.wlaczony);
  const nazwy = [...Object.keys(eq.PRESETY), ...Object.keys(u.wlasne)]; if (!nazwy.includes(u.preset)) nazwy.push('Własne');
  if (w.klucz !== nazwy.join()) { w.klucz = nazwy.join(); w.preset.replaceChildren(...nazwy.map((n) => el('option', { value: n, textContent: n }))); }
  w.preset.value = nazwy.includes(u.preset) ? u.preset : 'Własne';
  w.usun.hidden = !(u.preset in u.wlasne); w.zapisz.hidden = u.preset !== 'Własne';
  w.wl.checked = u.wlaczony; w.auto.checked = u.auto; w.lim.checked = u.limiter; w.wzm.value = u.przedwzmacniacz; w.wzmO.textContent = znak(u.przedwzmacniacz) + ' dB';
  w.pasma.forEach((x, i) => { x.r.value = u.pasma[i]; x.o.textContent = znak(u.pasma[i]); });
  w.ef.forEach((x) => { x.r.value = u.efekty[x.k]; x.o.textContent = u.efekty[x.k] ? u.efekty[x.k] + '%' : 'wył.'; }); $('input', w.sl).checked = u.efekty.sluchawki; $('input', w.ro).checked = u.efekty.rownaj;
  w.krzywa = null;
}
function rysujWykres() {
  if (panel !== 'eq') return;
  const c = eqW.wykres, g = c.getContext('2d'), k = devicePixelRatio, W = c.clientWidth, H = c.clientHeight, st = getComputedStyle(document.documentElement), kol = (n) => st.getPropertyValue(n);
  if (c.width !== Math.round(W * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
  const x = (f) => (Math.log10(f / 20) / 3) * W, y = (d) => H / 2 - (d / 16) * (H / 2);
  g.strokeStyle = kol('--linia'); g.lineWidth = 1; g.font = '10px system-ui'; g.fillStyle = kol('--cichy');
  for (const d of [-12, -6, 0, 6, 12]) { g.globalAlpha = d ? 0.5 : 1; g.beginPath(); g.moveTo(0, y(d)); g.lineTo(W, y(d)); g.stroke(); }
  g.globalAlpha = 1; for (const d of [12, -12]) g.fillText(znak(d).replace(',0', ''), 5, y(d) - 3);
  for (const [f, n] of [[100, '100'], [1000, '1k'], [10000, '10k']]) g.fillText(n, x(f) - 8, H - 4);
  const wi = eq.widmo();
  if (wi) {
    g.fillStyle = kol('--akcent'); g.globalAlpha = 0.3;
    const n = 48, sz1 = W / n;
    for (let i = 0; i < n; i++) {
      const a = 20 * 1000 ** (i / n), b = 20 * 1000 ** ((i + 1) / n); let m = -120;
      for (let j = Math.max(1, Math.floor(a / wi.hz)); j <= Math.ceil(b / wi.hz) && j < wi.d.length; j++) m = Math.max(m, wi.d[j]);
      const h = Math.max(0, (m + 95) / 85) * H; g.fillRect(i * sz1 + 1, H - h, sz1 - 2, h);
    }
    g.globalAlpha = 1;
  }
  const kr = eqW.krzywa ||= eq.krzywa(160);
  g.strokeStyle = kol('--akcent'); g.lineWidth = 2; g.beginPath(); kr.forEach((d, i) => g.lineTo((i / 159) * W, y(d))); g.stroke();
  // Bez dźwięku wykres stoi, więc wystarczy rysować rzadko.
  if (eq.aktywne()) requestAnimationFrame(rysujWykres); else setTimeout(() => requestAnimationFrame(rysujWykres), 120);
}

// ---- wiadomości z programu ----
most.na('stan', (s) => { S = s; if (globalThis.PANELE) rysuj(); });
most.na('panel', (n) => otworzPanel(n));
most.na('pobieranie', (wazne) => { if (!panel || (wazne && panel !== 'pobrane')) otworzPanel('pobrane'); else if (panel !== 'pobrane') komunikat('Plik jest w panelu Pobrane'); });
most.na('panel-pokaz', (n) => { if (panel !== n) otworzPanel(n); });
most.na('narzedzie', ({ panel: n, ...d }) => otworzPanel(n, d));
most.na('zakladka', () => gwiazdka());
most.na('postep-jezyka', (p) => { S.jezykPostep = p.procent < 100 ? p : null; PANELE.tlumacz.postep(p); });
most.na('szukaj', otworzSzukajke);
most.na('znaleziono', (w) => { $('#ile').textContent = w.ile ? `${w.teraz} z ${w.ile}` : 'Nie znaleziono'; });
most.na('do-paska', () => { pole.focus(); pole.select(); });
most.na('karta-zmieniona', () => { pisze = false; zamknijPodpowiedzi(); zamknijOkienko(); ostatniAdres = null; if (!sz.hidden) { sz.hidden = true; $('#ile').textContent = ''; } });
most.na('strona-aktywna', () => { zamknijOkienko(); zamknijPodpowiedzi(); if (document.activeElement === pole) pole.blur(); });
function komunikat(t) { const k = $('#komunikat'); k.textContent = t; k.hidden = false; k.style.top = $('#gora').offsetHeight + 10 + 'px'; nakladka(); clearTimeout(k.t); k.t = setTimeout(() => { k.hidden = true; nakladka(); }, 3000); }
most.na('komunikat', komunikat);
