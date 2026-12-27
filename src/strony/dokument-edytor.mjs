// Edytor PDF. Obiekty leżą w SVG nad obrazem strony, w punktach PDF; do pliku trafiają dopiero przy zapisie.
import { biblioteka, kolory, linie, obraz, usunTekst, uv, wczytajPdf, xy, zakryj } from './pdf-tekst.mjs';
const NS = 'http://www.w3.org/2000/svg', sv = (t, a = {}, ...d) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...d); return e; };
const NARZ = [['wybierz', 'Przesuwaj', 'Przesuń, powiększ lub usuń (Delete) to, co dodasz'], ['popraw', 'Popraw tekst', 'Kliknij wiersz w dokumencie i wpisz nowy'], ['tekst', 'Dodaj tekst', 'Kliknij miejsce i pisz'], ['pisak', 'Pisak', ''], ['zakresl', 'Zakreślacz', 'Przeciągnij po tekście'], ['zaslon', 'Zasłoń', 'Zaznaczony fragment zniknie z pliku na dobre']];
const KOLORY = ['#111111', '#1a4fb8', '#c4281c', '#1c7a3e', '#ffd400'], hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export async function otworzEdytor({ dane, T, N, zapisz, anuluj }) {
  const L = await biblioteka(), zrodla = []; let strony = [], narz = 'popraw', kolor = KOLORY[0], roz = 14, wyb = null, podpis = null; const cofnij = [];
  const dodajZrodlo = async (d) => { const doc = await L.PDFDocument.load(d, { updateMetadata: false }), js = await wczytajPdf(d); zrodla.push({ d, doc, js }); return zrodla.length - 1; };
  const zeZrodla = async (z) => { const w = []; for (let i = 0; i < zrodla[z].js.numPages; i++) { const p = await zrodla[z].js.getPage(i + 1), o = p.getViewport({ scale: 1 }); w.push({ z, nr: i, p, o, obrot: 0, ob: [] }); } return w; };
  strony = await zeZrodla(await dodajZrodlo(dane)); N.hidden = false;
  const krok = (f) => { cofnij.push(f); if (cofnij.length > 200) cofnij.shift(); };

  // ---- narzędzia ----
  function pasek() {
    N.replaceChildren(...NARZ.map(([k, n, op]) => { const b = przycisk(n, () => { narz = k; odznacz(); pasek(); for (const s of strony) s.rys?.(); }, k === narz ? 'wl' : ''); b.title = op; return b; }), przycisk('Podpis', podpisz), przycisk('Obraz', () => plik('image/png,image/jpeg', wstawObraz)), el('i'),
      ...KOLORY.map((k) => { const b = przycisk('', () => { kolor = k; if (wyb?.o.kolor) { const s = wyb.o.kolor; wyb.o.kolor = k; const { o, s: st } = wyb; krok(() => { o.kolor = s; st.rys(); }); st.rys(); } pasek(); }, 'kolor' + (k === kolor ? ' wl' : '')); b.style.background = k; b.ariaLabel = 'Kolor'; return b; }), el('input', { type: 'range', min: 6, max: 60, value: roz, title: 'Wielkość tekstu i grubość pisaka', oninput: (e) => { roz = +e.target.value; if (wyb && ['tekst', 'popraw'].includes(wyb.o.typ)) { wyb.o.roz = roz; wyb.s.rys(); } } }), el('i'), przycisk('Cofnij', () => { cofnij.pop()?.(); }), przycisk('Dołącz PDF', () => plik('application/pdf', async (d) => { const n = await zeZrodla(await dodajZrodlo(d)); strony.push(...n); krok(() => { strony = strony.filter((s) => !n.includes(s)); uloz(); }); uloz(); n[0].ramka.scrollIntoView(); })),
      el('span', { className: 'odstep' }), przycisk('Anuluj', koniec(anuluj)), przycisk('Zapisz kopię', async (e) => { const b = e.currentTarget; await zajety(b, 'Zapisuję…', async () => { try { const d = await zloz(); sprzatnij(); await zapisz(d); } catch (x) { console.error(x); powiedz('Nie udało się zapisać tego PDF.'); } }); }, 'glowny'));
  }
  const plik = (typ, f) => { const i = el('input', { type: 'file', accept: typ, onchange: async () => { const p = i.files[0]; if (p) try { await f(new Uint8Array(await p.arrayBuffer()), p.type); } catch (e) { console.error(e); powiedz('Tego pliku nie da się wczytać.'); } } }); i.click(); };
  const wWidoku = () => { const y = T.scrollTop + T.clientHeight / 2; return strony.reduce((a, s) => (Math.abs(s.ramka.offsetTop + s.ramka.offsetHeight / 2 - y) < Math.abs(a.ramka.offsetTop + a.ramka.offsetHeight / 2 - y) ? s : a)); };
  function dodaj(s, o) { s.ob.push(o); krok(() => { s.ob = s.ob.filter((x) => x !== o); if (wyb?.o === o) wyb = null; s.rys(); }); s.rys(); return o; }
  async function wstawObraz(d, typ) { const src = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([d], { type: typ })); }), i = new Image(); i.src = src; await i.decode(); const s = wWidoku(), sk = Math.min(1, (s.o.width * 0.4) / i.width); narz = 'wybierz'; const o = dodaj(s, { typ: 'obraz', src, d, png: typ === 'image/png', w: i.width, h: i.height, x: s.o.width * 0.3, y: s.o.height * 0.35, sk }); wyb = { s, o }; pasek(); s.rys(); }
  function podpisz() {
    const c = el('canvas', { width: 560, height: 200 }), x = c.getContext('2d'); let kr = [], b = null; x.lineWidth = 3; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = kolor;
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); b = [[e.offsetX, e.offsetY]]; kr.push(b); }; c.onpointermove = (e) => { if (!b) return; b.push([e.offsetX, e.offsetY]); x.beginPath(); x.moveTo(...b.at(-2)); x.lineTo(...b.at(-1)); x.stroke(); }; c.onpointerup = () => { b = null; };
    const wstaw = (k) => { const X = k.flat().map((p) => p[0]), Y = k.flat().map((p) => p[1]), x0 = Math.min(...X), y0 = Math.min(...Y), s = wWidoku(); podpis = k; narz = 'wybierz'; const o = dodaj(s, { typ: 'pisak', kreski: k.map((l) => l.map(([a, q]) => [a - x0, q - y0])), kolor, gr: 3, x: s.o.width * 0.55, y: s.o.height * 0.7, sk: Math.min(0.5, (s.o.width * 0.3) / Math.max(1, Math.max(...X) - x0)) }); wyb = { s, o }; d.close(); pasek(); s.rys(); };
    const d = el('dialog', { onclose: () => d.remove() }, el('strong', { textContent: 'Podpisz się myszą lub palcem' }), c, el('div', {}, podpis ? przycisk('Użyj poprzedniego', () => wstaw(podpis)) : '', przycisk('Wyczyść', () => { kr = []; x.clearRect(0, 0, 560, 200); }), przycisk('Anuluj', () => d.close()), przycisk('Wstaw', () => { if (kr.length) wstaw(kr); }, 'glowny'))); document.body.append(d); d.showModal();
  }

  // ---- strony ----
  const zauwaz = new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) maluj(x.target.strona); }, { root: T, rootMargin: '700px' });
  async function maluj(s) {
    if (s.malowana) return; s.malowana = true; const k = (s.szer / s.o.width) * devicePixelRatio, o = s.p.getViewport({ scale: Math.min(4, k) }), c = s.plotno; c.width = Math.round(o.width); c.height = Math.round(o.height);
    await s.p.render({ canvas: null, canvasContext: c.getContext('2d'), viewport: o, annotationMode: 1 }).promise; s.linie = await linie(s.p); s.rys();
  }
  function uloz() {
    zauwaz.disconnect(); T.replaceChildren(...strony.map((s) => {
      if (!s.ramka) { s.plotno = el('canvas'); s.svg = sv('svg', { viewBox: `0 0 ${s.o.width} ${s.o.height}` }); s.str = el('div', { className: 'str' }, s.plotno, s.svg); s.przy = el('div', { className: 'przy' }); s.ramka = el('div', { className: 'ramka' }, s.str, s.przy); s.ramka.strona = s; s.rys = () => rysuj(s); mysz(s); }
      s.szer = Math.min(s.o.width * 1.45, T.clientWidth - 130); const w = s.szer, h = (w * s.o.height) / s.o.width, bok = s.obrot % 180; Object.assign(s.str.style, { width: w + 'px', height: h + 'px', transform: `rotate(${s.obrot}deg)`, margin: bok ? `${(w - h) / 2 + 22}px auto` : '' }); s.ramka.style.setProperty('--w', (bok ? h : w) + 'px');
      const ik = (t, op, f) => { const b = przycisk(t, f, 'ikona'); b.title = b.ariaLabel = op; return b; }, i = strony.indexOf(s), przes = (o) => () => { const st = [...strony]; strony.splice(i, 1); strony.splice(i + o, 0, s); krok(() => { strony = st; uloz(); }); uloz(); s.ramka.scrollIntoView({ block: 'center' }); };
      s.przy.replaceChildren(...[i ? ik('↑', 'Przesuń stronę wyżej', przes(-1)) : null, i < strony.length - 1 ? ik('↓', 'Przesuń stronę niżej', przes(1)) : null, ik('⟳', 'Obróć stronę', () => { s.obrot = (s.obrot + 90) % 360; krok(() => { s.obrot = (s.obrot + 270) % 360; uloz(); }); uloz(); }), strony.length > 1 ? ik('✕', 'Usuń stronę', () => { const st = [...strony]; strony = strony.filter((x) => x !== s); krok(() => { strony = st; uloz(); }); uloz(); powiedz('Usunięto stronę. Możesz to cofnąć.'); }) : null].filter(Boolean)); zauwaz.observe(s.ramka); return s.ramka;
    })); for (const s of strony) s.rys();
  }
  const odznacz = () => { const s = wyb?.s; wyb = null; s?.rys(); };
  function rysuj(s) {
    const ob = s.ob.map((o) => {
      const g = sv('g', { class: 'ob' + (wyb?.o === o ? ' wyb' : ''), transform: `translate(${o.x} ${o.y}) scale(${o.sk || 1})` }); g.obiekt = o; let w, h;
      if (o.typ === 'tekst' || o.typ === 'popraw') {
        const d = el('div', { className: 'pt', contentEditable: 'plaintext-only', textContent: o.t, spellcheck: false, style: `font-size:${o.roz}px;color:${o.kolor};${o.typ === 'popraw' ? `background:rgb(${o.tlo});min-width:${o.w0}px;` : ''}${o.gruby ? 'font-weight:700' : ''}`, oninput: () => { o.t = d.innerText.replace(/\n$/, ''); }, onblur: () => { if (!o.t.trim() && o.typ === 'tekst') { s.ob = s.ob.filter((x) => x !== o); s.rys(); } }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape') d.blur(); } }), f = sv('foreignObject', { width: s.o.width * 2, height: o.roz * 1.2 * (o.t.split('\n').length + 8), 'pointer-events': 'none' }, d); d.style.pointerEvents = 'auto'; g.append(f); o.pole = d;
      } else if (o.typ === 'pisak') { const P = o.kreski.flat(); w = Math.max(...P.map((p) => p[0])); h = Math.max(...P.map((p) => p[1])); g.append(sv('rect', { class: 'obrys', x: -4, y: -4, width: w + 8, height: h + 8 }), sv('path', { d: sciezka(o), fill: 'none', stroke: o.kolor, 'stroke-width': o.gr, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); } else if (o.typ === 'obraz') { w = o.w; h = o.h; g.append(sv('image', { href: o.src, width: w, height: h }), sv('rect', { class: 'obrys', width: w, height: h })); } else { w = o.w; h = o.h; g.append(sv('rect', { width: w, height: h, fill: o.typ === 'zaslon' ? '#000' : o.kolor, style: o.typ === 'zakresl' ? 'mix-blend-mode:multiply;opacity:.45' : '' }), sv('rect', { class: 'obrys', width: w, height: h })); }
      if (wyb?.o === o && w) g.append(sv('circle', { class: 'uch', cx: w, cy: h, r: 5 / (o.sk || 1) })); return g;
    });
    s.svg.style.cursor = narz === 'tekst' ? 'text' : ['pisak', 'zakresl', 'zaslon'].includes(narz) ? 'crosshair' : '';
    const ak = narz === 'popraw' && s.linie ? s.linie.filter((l) => !s.ob.some((o) => o.linia === l)).map((l) => { const r = sv('polygon', { class: 'akap', points: [[l.u0 - 1, l.v + l.roz * 0.95], [l.u1 + 1, l.v + l.roz * 0.95], [l.u1 + 1, l.v - l.roz * 0.28], [l.u0 - 1, l.v - l.roz * 0.28]].map(([u, v]) => s.o.convertToViewportPoint(...xy(u, v, l.kat)).join()).join(' ') }); r.onclick = () => popraw(s, l); return r; }) : [];
    s.svg.replaceChildren(...ak, ...ob);
  }
  const sciezka = (o) => o.kreski.map((l) => 'M' + l.map((p) => p.map((q) => q.toFixed(1)).join(' ')).join('L')).join('');
  async function popraw(s, l) {
    const k = l.kat + ((s.p.rotate || 0) * -Math.PI) / 180; if (Math.abs(Math.sin(k)) > 0.02 || Math.cos(k) < 0) return powiedz('Poprawiać można tylko tekst ułożony poziomo.');
    s.obrazK ||= await obraz(s.p); const c = kolory(s.obrazK, { ...l, dol: l.v }), [x, y] = s.o.convertToViewportPoint(...xy(l.u0, l.v, l.kat)), h = (q) => '#' + q.map((v) => v.toString(16).padStart(2, '0')).join('');
    const o = dodaj(s, { typ: 'popraw', linia: l, t: l.t.trim(), roz: l.roz, x, y: y - l.roz * 0.988, w0: l.u1 - l.u0, kolor: h(c.tekst), tlo: c.tlo, gruby: l.gruby }); wyb = { s, o }; s.rys(); o.pole.focus(); getSelection().selectAllChildren(o.pole);
  }
  function mysz(s) {
    const pkt = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(s.svg.getScreenCTM().inverse()); return [p.x, p.y]; };
    s.svg.onpointerdown = (e) => {
      if (e.button) return; const [x, y] = pkt(e), g = e.target.closest?.('.ob'), o = g?.obiekt;
      if (o && (narz === 'wybierz' || narz === 'popraw' || (narz === 'tekst' && o.typ === 'tekst'))) {
        const pole = e.target.closest('.pt'); if (pole && document.activeElement === pole) return; const uch = e.target.classList.contains('uch'), st = { x: o.x, y: o.y, sk: o.sk || 1 }; let ruch = false; if (wyb?.o !== o) { wyb = { s, o }; if (!pole) s.rys(); }
        const r = (m) => { const [a, b] = pkt(m); if (!ruch && Math.hypot(a - x, b - y) < 2) return; ruch = true; if (uch) { const q = Math.max(0.05, (a - o.x) / Math.max(1, x - o.x)); o.sk = st.sk * q; } else { o.x = st.x + a - x; o.y = st.y + b - y; } s.rys(); };
        const k = () => { removeEventListener('pointermove', r); removeEventListener('pointerup', k); if (ruch) krok(() => { Object.assign(o, st); s.rys(); }); }; addEventListener('pointermove', r); addEventListener('pointerup', k); if (!pole) e.preventDefault(); return;
      }
      odznacz(); if (narz === 'tekst') { e.preventDefault(); const n = dodaj(s, { typ: 'tekst', t: '', roz, kolor, x, y: y - roz * 0.7 }); wyb = { s, o: n }; s.rys(); setTimeout(() => n.pole.focus()); return; }
      if (!['pisak', 'zakresl', 'zaslon'].includes(narz)) return; e.preventDefault();
      const n = narz === 'pisak' ? { typ: 'pisak', kreski: [[[0, 0]]], kolor, gr: Math.max(1, roz / 7), x, y, sk: 1 } : { typ: narz, x, y, w: 0.1, h: 0.1, kolor: kolor === '#111111' ? '#ffd400' : kolor }; s.ob.push(n);
      const r = (m) => { for (const z of narz === 'pisak' ? m.getCoalescedEvents?.() || [m] : [m]) { const [a, b] = pkt(z); if (n.typ === 'pisak') n.kreski[0].push([a - x, b - y]); else Object.assign(n, { x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(a - x), h: Math.abs(b - y) }); } s.rys(); };
      const k = () => { removeEventListener('pointermove', r); removeEventListener('pointerup', k); if (n.typ === 'pisak') { if (n.kreski[0].length < 2) n.kreski[0].push([0.1, 0]); const l = n.kreski[0], mx = Math.min(...l.map((p) => p[0])), my = Math.min(...l.map((p) => p[1])); n.kreski[0] = l.map(([a, b]) => [a - mx, b - my]); n.x += mx; n.y += my; } else if (n.w < 2 || n.h < 2) { s.ob = s.ob.filter((q) => q !== n); return s.rys(); } s.rys(); krok(() => { s.ob = s.ob.filter((q) => q !== n); s.rys(); }); }; addEventListener('pointermove', r); addEventListener('pointerup', k);
    };
  }
  const klaw = (e) => { if (document.activeElement?.isContentEditable || $('dialog[open]')) return; if (['Delete', 'Backspace'].includes(e.key) && wyb) { const { s, o } = wyb; s.ob = s.ob.filter((x) => x !== o); wyb = null; krok(() => { s.ob.push(o); s.rys(); }); s.rys(); } if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); cofnij.pop()?.(); } }; addEventListener('keydown', klaw);
  const sprzatnij = () => { removeEventListener('keydown', klaw); zauwaz.disconnect(); for (const z of zrodla) z.js.loadingTask.destroy(); }, koniec = (f) => () => { sprzatnij(); return f(); };

  // ---- zapis ----
  async function zloz() {
    document.activeElement?.blur(); const wy = await L.PDFDocument.create(); wy.registerFontkit(L.fontkit); let font; const noto = async () => (font ||= await wy.embedFont(L.noto, { subset: true }));
    for (const s of strony) {
      const zas = s.ob.filter((o) => o.typ === 'zaslon'), pop = s.ob.filter((o) => o.typ === 'popraw'), r = s.p.rotate || 0; let st;
      if (zas.length) {
        // Zasłonięta strona staje się obrazem, więc ukrytego tekstu nie da się już skopiować ani odsłonić.
        const sk = 200 / 72, { c, x } = await obraz(s.p, sk); x.fillStyle = '#000'; for (const o of zas) x.fillRect(o.x * sk, o.y * sk, o.w * sk, o.h * sk); const jp = await wy.embedJpg(await (await new Promise((q) => c.toBlob(q, 'image/jpeg', 0.92))).arrayBuffer()); st = wy.addPage([s.o.width, s.o.height]); st.drawImage(jp, { x: 0, y: 0, width: s.o.width, height: s.o.height });
        st.pt = (x1, y1) => [x1, s.o.height - y1]; st.kat = 0; for (const o of pop) { const [px, py] = st.pt(o.x, o.y + o.roz * 1.2); st.drawRectangle({ x: px - 1, y: py, width: o.w0 + 2, height: o.roz * 1.2, color: L.rgb(...o.tlo.map((v) => v / 255)) }); }
      } else {
        [st] = await wy.copyPages(zrodla[s.z].doc, [s.nr]); wy.addPage(st); st.pt = (x1, y1) => s.o.convertToPdfPoint(x1, y1); st.kat = r;
        if (pop.length) { const a = pop.map((o) => ({ ...o.linia, dol: o.linia.v, linie: [o.linia] })), zn = usunTekst(L, wy, st, a); a.forEach((q, i) => { if (!zn.has(i)) zakryj(L, st, q, pop[i].tlo); }); }
      }
      const kol = (h) => L.rgb(...hx(h).map((v) => v / 255));
      for (const o of s.ob) {
        const sk = o.sk || 1;
        if (o.typ === 'tekst' || o.typ === 'popraw') { const f = await noto(), kr = f.embedder.font; o.t.split('\n').forEach((l, i) => { const [x, y] = st.pt(o.x, o.y + o.roz * (0.988 + 1.2 * i)), t = [...l].filter((z) => kr.hasGlyphForCodePoint(z.codePointAt(0))).join(''); if (t) st.drawText(t, { x, y, size: o.roz, font: f, color: kol(o.kolor), rotate: L.degrees(st.kat), ...(o.gruby ? { renderMode: L.TextRenderingMode.FillAndOutline, strokeWidth: o.roz * 0.028, strokeColor: kol(o.kolor) } : {}) }); }); } else if (o.typ === 'pisak') { const [cr, cg, cb] = hx(o.kolor).map((v) => v / 255); st.pushOperators(L.pushGraphicsState(), L.setStrokingRgbColor(cr, cg, cb), L.setLineWidth(o.gr * sk), L.setLineCap(1), L.setLineJoin(1), ...o.kreski.flatMap((l) => l.map(([a, b], i) => (i ? L.lineTo : L.moveTo)(...st.pt(o.x + a * sk, o.y + b * sk)))), L.stroke(), L.popGraphicsState()); } else if (o.typ === 'obraz') { const im = o.png ? await wy.embedPng(o.d) : await wy.embedJpg(o.d), [x, y] = st.pt(o.x, o.y + o.h * sk); st.drawImage(im, { x, y, width: o.w * sk, height: o.h * sk, rotate: L.degrees(st.kat) }); } else if (o.typ === 'zakresl') { const [x, y] = st.pt(o.x, o.y + o.h); st.drawRectangle({ x, y, width: o.w, height: o.h, color: kol(o.kolor), opacity: 0.45, blendMode: L.BlendMode.Multiply, rotate: L.degrees(st.kat) }); }
      }
      if (s.obrot) st.setRotation(L.degrees(((zas.length ? 0 : r) + s.obrot) % 360));
    }
    return wy.save();
  }
  pasek(); uloz(); return { zloz, get strony() { return strony; } };
}
export { uv };
