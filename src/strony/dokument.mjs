// Podgląd dokumentu: jeden pasek, jeden dokument. Biblioteki wczytują się tylko dla potrzebnego formatu.
const S = 'http://www.w3.org/2000/svg', IK = { karta: 'M4 6h16v13H4zM4 10h16M9 6v4', okno: 'M14 4h6v6M20 4l-8 8M18 14v5H5V6h5', x: 'M6 6l12 12M18 6L6 18' };
const ikona = (n, t, f) => { const b = przycisk('', f, 'ikona'), v = document.createElementNS(S, 'svg'), p = document.createElementNS(S, 'path'); v.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', IK[n]); v.append(p); b.append(v); b.title = t; b.ariaLabel = t; return b; };
let o, oryginal, wersja = null, adresPdf; // wersja = { dane, nazwa, opis } po tłumaczeniu lub edycji
const skrypt = (s) => new Promise((ok, zle) => document.head.append(el('script', { src: s, onload: ok, onerror: () => zle(new Error('Nie udało się wczytać podglądu.')) })));
const T = $('#tresc'), biezace = () => wersja?.dane || oryginal, koncowka = (d) => o.nazwa.replace(/(\.[^.]+)?$/, ` (${d})$1`);

async function start() {
  o = await os('opis').catch((e) => { srodek('Nie ma tego dokumentu', e.message); throw e; }); document.title = o.nazwa; $('#nazwa').textContent = o.nazwa; $('#nazwa').title = o.nazwa; pasek();
  if (!o.gotowy && !o.blad) { const m = el('progress', { max: 1 }); T.replaceChildren(el('div', { className: 'srodek' }, el('p', { className: 'cichy', textContent: 'Wczytuję dokument' }), m)); while (!o.gotowy && !o.blad) { await new Promise((r) => setTimeout(r, 120)); o = await ostoja('opis'); if (o.postep) m.value = o.postep; } }
  if (o.blad) return srodek('Nie udało się wczytać', o.blad); $('#info').textContent = rozmiar(o.rozmiar || 0);
  if (o.uwaga && !o.zgoda) return srodek('Ten plik wygląda podejrzanie', `${o.uwaga} Podgląd nie uruchamia makr ani programów, więc samo obejrzenie jest bezpieczne.`, przycisk('Pokaż podgląd', () => { o.zgoda = true; wczytaj(); }, 'glowny'), przycisk('Zamknij', () => os('zamknij')));
  await wczytaj();
}
async function wczytaj() {
  oryginal = new Uint8Array(await (await fetch(`plik/${o.id}.${o.ext}`)).arrayBuffer()); pasek();
  if (o.uwaga) { const w = $('#wstega'); w.hidden = false; w.className = 'ostrz'; w.replaceChildren(el('span', { textContent: o.uwaga })); } await pokaz();
}
function srodek(t, opis, ...b) { T.replaceChildren(el('div', { className: 'srodek' }, el('h1', { textContent: t }), el('p', { className: 'cichy', textContent: opis }), b.length ? el('div', { className: 'grupa', style: 'justify-content:center' }, ...b) : '')); }

// ---- pasek i menu ----
function pasek() {
  const g = !!oryginal, tl = g && DA_SIE.has(o.ext), biuro = ['word', 'arkusz', 'prezentacja', 'stary'].includes(o.typ);
  $('#akcje').replaceChildren(...[tl ? przycisk('Przetłumacz', (e) => menuTlumacz(e.currentTarget)) : null, g && o.typ === 'pdf' ? przycisk('Edytuj PDF', edytuj) : null, g ? przycisk(biuro ? 'Edytuj' : 'Otwórz w…', (e) => menuEdytuj(e.currentTarget, biuro)) : null, g ? przycisk('Pobierz', () => pobierz(), 'glowny') : null].filter(Boolean));
  $('#okienkowe').replaceChildren(...(o.wPodgladzie ? [ikona('karta', 'Otwórz w nowej karcie', () => os('karta')), ikona('okno', 'Otwórz w osobnym oknie', () => os('okno')), ikona('x', 'Zamknij podgląd (Esc)', () => os('zamknij'))] : []));
}
const pobierz = () => (wersja ? os('zapiszZmieniony', { dane: wersja.dane, nazwa: wersja.nazwa }) : os('zapisz')).then(() => powiedz('Zapisano w pobranych'));
function menu(b, ...d) { $('.menu')?.remove(); const r = b.getBoundingClientRect(), m = el('div', { className: 'menu', style: `top:${r.bottom + 6}px;right:${Math.max(8, innerWidth - r.right)}px` }, ...d); document.body.append(m); const zam = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', zam, true); removeEventListener('keydown', zam, true); if (e.type === 'keydown') e.stopPropagation(); } }; setTimeout(() => { addEventListener('pointerdown', zam, true); addEventListener('keydown', zam, true); }); return m; }
const poz = (t, opis, f) => { const b = przycisk('', async () => { $('.menu')?.remove(); try { await f(); } catch { /* komunikat już widać */ } }); b.append(t, el('small', { textContent: opis })); return b; };
function menuEdytuj(b, biuro) {
  const c = o.chmura, ch = (k, n) => poz(n, c[k].polaczone ? 'Otworzy się od razu w Twoim koncie.' : c[k].gotowe ? 'Za pierwszym razem poprosimy o zalogowanie.' : 'Zapiszemy plik i otworzymy Twój dysk. Przeciągnij go tam.', () => { powiedz('Otwieram…'); return os('edytuj', k); });
  menu(b, ...(biuro ? [ch('microsoft', 'Microsoft 365'), ch('google', 'Dokumenty Google')] : []), poz('Program na tym komputerze', biuro ? 'Word, Excel, LibreOffice lub inny domyślny.' : 'Domyślny program Windows.', () => os('program')), biuro && o.publiczny ? poz('Pokaż w Microsoft bez konta', 'Tylko podgląd. Adres tego pliku trafi do Microsoftu.', () => os('bezKonta')) : '');
}
const DA_SIE = new Set(['pdf', 'docx', 'dotx', 'docm', 'pptx', 'ppsx', 'pptm', 'txt', 'md', 'log']);
async function menuTlumacz(b) {
  const j = await os('jezyki'), s = el('select', {}, ...j.map((x) => el('option', { value: x.id, textContent: x.nazwa }))); s.value = o.na;
  menu(b, el('label', {}, 'Na język', s), przycisk('Przetłumacz i pobierz', () => tlumacz(s.value, j, true), 'glowny'), przycisk('Przetłumacz i tylko pokaż', () => tlumacz(s.value, j, false)), el('p', { textContent: 'Tekst nie opuszcza tego komputera. Na górze dokumentu dopiszemy, że to tłumaczenie.' }));
}
async function tlumacz(na, j, zapisz) {
  $('.menu')?.remove(); const w = $('#wstega'), pr = el('progress', { max: 1 }), nazwy = Object.fromEntries(j.map((x) => [x.id, x.nazwa])); w.hidden = false; w.className = ''; w.replaceChildren(el('span', { textContent: 'Tłumaczę dokument. Możesz w tym czasie czytać oryginał.' }), pr); for (const b of $('#akcje').children) b.disabled = true;
  try {
    const { przetlumacz } = await import('./dokument-tlumacz.mjs'), r = await przetlumacz({ dane: oryginal, ext: o.ext, na, nazwy, postep: (q) => { pr.value = q; } });
    const tl = { dane: r.dane, nazwa: koncowka(`tłumaczenie ${na}`), opis: r.uwaga }; wersja = tl; await pokaz(); if (zapisz) await pobierz();
    const prz = przycisk('Pokaż oryginał', async () => { wersja = wersja ? null : tl; prz.textContent = wersja ? 'Pokaż oryginał' : 'Pokaż tłumaczenie'; await pokaz(); }); w.replaceChildren(el('span', { textContent: r.uwaga }), prz);
  } catch (e) { w.hidden = true; w.replaceChildren(); powiedz(e.message.replace(/^.*?Error: /, '')); console.error(e); } finally { pasek(); }
}
async function edytuj() {
  const { otworzEdytor } = await import('./dokument-edytor.mjs');
  await otworzEdytor({ dane: biezace(), T, N: $('#narzedzia'), zapisz: async (d) => { wersja = { dane: d, nazwa: koncowka('zmieniony') }; await koniecEdycji(); await pobierz(); }, anuluj: koniecEdycji }).catch((e) => { console.error(e); powiedz(/password|encrypt/i.test(e.message) ? 'Ten PDF jest zabezpieczony przed zmianami.' : 'Tego PDF nie da się edytować.'); return koniecEdycji(); });
  if (!$('#narzedzia').hidden) $('#akcje').replaceChildren();
}
async function koniecEdycji() { $('#narzedzia').hidden = true; $('#narzedzia').replaceChildren(); T.replaceChildren(); pasek(); await pokaz(); }

// ---- widoki ----
async function pokaz() {
  const d = biezace(); T.scrollTop = 0;
  try {
    if (o.typ === 'pdf') { if (adresPdf) URL.revokeObjectURL(adresPdf); adresPdf = wersja ? URL.createObjectURL(new Blob([d], { type: 'application/pdf' })) : null; T.replaceChildren(el('iframe', { src: (adresPdf || `plik/${o.id}.pdf`) + '#navpanes=0', title: o.nazwa })); }
    else if (o.typ === 'word') { if (!globalThis.docx) await skrypt('lib/docx.js'); const c = el('div'); await docx.renderAsync(d, c, null, { useBase64URL: true, renderAltChunks: false, experimental: true }); T.replaceChildren(c); }
    else if (o.typ === 'arkusz') await arkusz(d);
    else if (o.typ === 'prezentacja') { const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = await import('./lib/pptx.mjs'), c = el('div', { id: 'slajdy' }); T.replaceChildren(c); await PptxViewer.open(d.slice().buffer, c, { zipLimits: RECOMMENDED_ZIP_LIMITS, lazySlides: true, lazyMedia: true, listOptions: { windowed: true, initialSlides: 4, batchSize: 4 }, pdfjs: { moduleUrl: new URL('lib/pdf.mjs', location).href, workerUrl: new URL('lib/pdf-watek.mjs', location).href } }); }
    else if (o.typ === 'tekst') { let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(d); } catch { t = new TextDecoder('windows-1250').decode(d); } T.replaceChildren(el('pre', { className: 'tekst', textContent: t.slice(0, 5e6) })); }
    else srodek('Tego formatu nie pokażemy sami', `To starszy format .${o.ext}. Otwórz go w swoim programie albo na dysku Microsoft lub Google.`, przycisk('Otwórz w programie', () => os('program'), 'glowny'), przycisk('Inne sposoby', (e) => menuEdytuj(e.currentTarget, true)));
  } catch (e) { console.error(e); srodek('Nie udało się pokazać dokumentu', 'Plik może być uszkodzony albo zabezpieczony hasłem. Spróbuj otworzyć go w programie.', przycisk('Otwórz w programie', () => os('program'), 'glowny')); }
}
async function arkusz(d) {
  if (!globalThis.XLSX) await skrypt('lib/xlsx.js'); const csv = ['csv', 'tsv'].includes(o.ext); let wb;
  if (csv) { let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(d); } catch { t = new TextDecoder('windows-1250').decode(d); } wb = XLSX.read(t.replace(/^\ufeff/, ''), { type: 'string', raw: true, dense: true }); } else wb = XLSX.read(d, { dense: true, cellDates: false });
  const zak = el('div', { id: 'zakl' }), t = el('table', { className: 'ark' }), wid = wb.SheetNames.filter((_, i) => !wb.Workbook?.Sheets?.[i]?.Hidden);
  const rysuj = (n) => {
    for (const b of zak.children) b.classList.toggle('wl', b.textContent === n); const a = wb.Sheets[n], w = a['!data'] || [], z = a['!ref'] ? XLSX.utils.decode_range(a['!ref']) : { e: { r: -1, c: 0 }, s: { r: 0, c: 0 } }, kol = Math.min(z.e.c + 1, 200), sc = a['!merges'] || [], pom = new Set(), roz = new Map(); let r = 0;
    for (const m of sc) { roz.set(`${m.s.r},${m.s.c}`, m); if ((m.e.r - m.s.r + 1) * (m.e.c - m.s.c + 1) < 5000) for (let y = m.s.r; y <= m.e.r; y++) for (let x = m.s.c; x <= m.e.c; x++) if (y !== m.s.r || x !== m.s.c) pom.add(`${y},${x}`); }
    const cialo = el('tbody'); t.replaceChildren(el('thead', {}, el('tr', {}, el('th'), ...Array.from({ length: kol }, (_, i) => el('th', { textContent: XLSX.utils.encode_col(i) })))), cialo); T.querySelector('.reszta')?.remove();
    // Duży arkusz dochodzi partiami przy przewijaniu.
    const dalej = () => { const f = document.createDocumentFragment(); for (const k = Math.min(r + 400, z.e.r + 1); r < k; r++) { const tr = el('tr', {}, el('th', { textContent: r + 1 })); for (let c = 0; c < kol; c++) { if (pom.has(`${r},${c}`)) continue; const k2 = w[r]?.[c], m = roz.get(`${r},${c}`), v = k2 ? k2.w ?? (k2.v == null ? '' : String(k2.v)) : ''; tr.append(el('td', { textContent: v, title: v.length > 40 ? v : '', className: k2?.t === 'n' ? 'l' : '', ...(m ? { colSpan: m.e.c - m.s.c + 1, rowSpan: m.e.r - m.s.r + 1 } : {}) })); } f.append(tr); } cialo.append(f); };
    dalej(); T.onscroll = () => { if (r <= z.e.r && T.scrollTop + T.clientHeight > T.scrollHeight - 1200) dalej(); }; T.scrollTo(0, 0);
  };
  zak.append(...wid.map((n) => przycisk(n, () => rysuj(n)))); T.replaceChildren(zak, t); rysuj(wid[0]);
}
// Odnośniki z dokumentu otwieramy jako zwykłą kartę, ze zwykłym sprawdzaniem adresu.
addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (!a) return; e.preventDefault(); const h = a.getAttribute('href'); if (h.startsWith('#')) document.getElementById(h.slice(1))?.scrollIntoView(); else if (/^https?:/.test(a.href)) window.open(a.href); });
addEventListener('w-karcie', () => { o.wPodgladzie = false; pasek(); });
addEventListener('keydown', (e) => { if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); if (oryginal && $('#narzedzia').hidden) pobierz(); } });
start();
