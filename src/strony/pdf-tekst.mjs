// Czytanie akapitów z PDF, usuwanie wybranego tekstu ze strumienia strony i wpisywanie nowego.
import * as pdfjs from './lib/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('lib/pdf-watek.mjs', location).href;
export const wczytajPdf = (dane) => pdfjs.getDocument({ data: dane.slice(), isEvalSupported: false, enableXfa: false, disableFontFace: false }).promise;
let bibl; // pdf-lib waży ponad pół megabajta, więc wczytuje się dopiero przy pierwszym użyciu
export const biblioteka = () => (bibl ||= (async () => { for (const s of ['pdf-lib', 'fontkit']) await new Promise((ok, zle) => document.head.append(el('script', { src: `lib/${s}.js`, onload: ok, onerror: zle }))); return { ...globalThis.PDFLib, fontkit: globalThis.fontkit, noto: new Uint8Array(await (await fetch('font/NotoSans.ttf')).arrayBuffer()) }; })());

// ---- akapity: współrzędne u (wzdłuż tekstu) i v (w górę) w układzie obróconym razem z tekstem ----
const uv = (x, y, k) => [x * Math.cos(k) + y * Math.sin(k), -x * Math.sin(k) + y * Math.cos(k)];
const xy = (u, v, k) => [u * Math.cos(k) - v * Math.sin(k), u * Math.sin(k) + v * Math.cos(k)];
const PUNKT = /^\s*([•‣▪◦●○■\-–—*\uf0b7\uf0a7]|\(?\d{1,3}[.)]|\(?[a-z][.)])\s/i;
export async function linie(strona) {
  await strona.getOperatorList(); // wczytuje czcionki, bez tego nie wiadomo, co jest pogrubione
  const { items } = await strona.getTextContent({ disableNormalization: false }), w = [];
  for (const i of items) {
    if (!i.str) continue; const [a, b, c, d, e, f] = i.transform, roz = Math.hypot(c, d) || Math.hypot(a, b), kat = Math.round(Math.atan2(b, a) * 1000) / 1000; if (!roz) continue;
    const [u, v] = uv(e, f, kat), o = w.at(-1), dl = i.width;
    if (o && o.kat === kat && Math.abs(o.v - v) < 0.35 * Math.max(roz, o.roz) && u - o.u1 < 1.1 * o.roz && u - o.u1 > -0.6 * o.roz) {
      if (!i.str.trim()) { if (!/\s$/.test(o.t)) o.t += ' '; continue; }
      if (u - o.u1 > 0.14 * roz && !/\s$/.test(o.t) && !/^\s/.test(i.str)) o.t += ' '; o.t += i.str; o.u1 = Math.max(o.u1, u + dl); if (Math.abs(o.roz - roz) > 0.5 && i.str.length > o.t.length / 2) o.roz = roz;
    } else if (i.str.trim()) w.push({ t: i.str, kat, roz, u0: u, u1: u + dl, v, font: i.fontName });
  }
  for (const l of w) { let c; try { c = strona.commonObjs.get(l.font); } catch { /* font jeszcze niewczytany */ } l.gruby = !!(c?.bold || c?.black); l.t = l.t.replace(/\uf0b7|\uf0a7/g, '•'); }
  return w;
}
export async function akapity(strona) {
  const w = [];
  for (const l of await linie(strona)) {
    const a = w.at(-1), p = a?.linie.at(-1), sr = (x) => (x.u0 + x.u1) / 2; let razem = false;
    if (a && p && a.kat === l.kat && a.gruby === l.gruby && Math.max(a.roz, l.roz) / Math.min(a.roz, l.roz) < 1.12) {
      const odst = (p.v - l.v) / a.roz, lewo = Math.abs(l.u0 - a.u0) < 1.6 * a.roz || (a.linie.length === 1 && l.u0 < p.u0 && p.u0 - l.u0 < 3 * a.roz) || (PUNKT.test(a.linie[0].t) && l.u0 > a.u0 && l.u0 - a.u0 < 3 * a.roz), srodek = Math.abs(sr(l) - sr(p)) < 0.6 * a.roz;
      const ost = p.t.trim(), krotka = p.u1 < a.u1 - 0.22 * (a.u1 - a.u0) || (p.u1 - p.u0 < 0.75 * (l.u1 - l.u0)), koniec = /[.!?:;]["”»)]?$/.test(ost), stala = !a.lead || Math.abs(odst - a.lead) < 0.22;
      razem = odst > 0.7 && odst < 1.9 && (lewo || srodek) && !PUNKT.test(l.t) && stala && !(krotka && (koniec || /^[\p{Lu}\d]/u.test(l.t.trim()) && !srodek)); if (razem) a.lead ??= odst;
    }
    if (!razem) { w.push({ kat: l.kat, roz: l.roz, gruby: l.gruby, u0: l.u0, u1: l.u1, v: l.v, dol: l.v, tekst: l.t, linie: [l], lead: null }); continue; }
    a.tekst = /[\p{L}]-$/u.test(a.tekst.trim()) && /^\p{Ll}/u.test(l.t) ? a.tekst.trim().slice(0, -1) + l.t : `${a.tekst.trim()} ${l.t}`; a.linie.push(l); a.u0 = Math.min(a.u0, l.u0); a.u1 = Math.max(a.u1, l.u1); a.dol = l.v;
  }
  for (const a of w) { const s = a.linie.map((l) => (l.u0 + l.u1) / 2); a.srodek = a.linie.length > 1 && Math.max(...s) - Math.min(...s) < 0.8 * a.roz && Math.max(...a.linie.map((l) => l.u0)) - a.u0 > a.roz; a.tekst = a.tekst.replace(/\s+/g, ' ').trim(); }
  return w;
}

// ---- kolory z obrazu strony ----
export async function obraz(strona, skala = 2) { const o = strona.getViewport({ scale: skala }), c = el('canvas', { width: Math.ceil(o.width), height: Math.ceil(o.height) }), x = c.getContext('2d', { willReadFrequently: true }); await strona.render({ canvas: null, canvasContext: x, viewport: o, annotationMode: 1 }).promise; return { c, x, o }; }
export function kolory({ c, x, o }, a) {
  const r = [[a.u0, a.v + a.roz * 0.8], [a.u1, a.v + a.roz * 0.8], [a.u0, a.dol - a.roz * 0.2], [a.u1, a.dol - a.roz * 0.2]].map(([u, v]) => o.convertToViewportPoint(...xy(u, v, a.kat))), X = r.map((p) => p[0]), Y = r.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), sz = Math.min(c.width - x0, Math.ceil(Math.max(...X)) - x0), wy = Math.min(c.height - y0, Math.ceil(Math.max(...Y)) - y0); if (sz < 1 || wy < 1) return { tlo: [255, 255, 255], tekst: [0, 0, 0] };
  const d = x.getImageData(x0, y0, sz, wy).data, h = new Map(); for (let i = 0; i < d.length; i += 4) { const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3), e = h.get(k); if (e) { e.n++; } else h.set(k, { n: 1, k: [d[i], d[i + 1], d[i + 2]] }); }
  const l = [...h.values()].sort((p, q) => q.n - p.n), tlo = l[0].k, od = (k) => Math.hypot(k[0] - tlo[0], k[1] - tlo[1], k[2] - tlo[2]), naj = Math.max(...l.map((e) => od(e.k)));
  return { tlo, tekst: naj < 40 ? (tlo[0] + tlo[1] + tlo[2] > 380 ? [0, 0, 0] : [255, 255, 255]) : l.find((e) => od(e.k) > naj * 0.82).k };
}

// ---- usuwanie tekstu ze strumienia ----
const mn = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const naTekst = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return s; }, naBajty = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
// trafia(x, y) zwraca numer akapitu albo -1. Wynik: treść bez wskazanych napisów.
function wytnij(s, ctm, trafia, formularz, zobacz) {
  const n = s.length, BI = ' \t\r\n\f\0', DEL = '()<>[]{}/%'; let i = 0, wy = '', od = 0, st = [], start = -1, gs = { ctm, tl: 0, tr: 0 }; const stos = []; let tm = [1, 0, 0, 1, 0, 0], tlm = tm, swieza = true, dec = -1, ile = 0;
  const nowa = (tx, ty) => { tlm = mn([1, 0, 0, 1, tx, ty], tlm); tm = tlm; swieza = true; };
  const pokaz = (zast, koniec) => { if (swieza) { const m = mn(tm, gs.ctm); dec = trafia(m[4], m[5]); swieza = false; } if (dec >= 0) { zobacz(dec, gs.tr); wy += s.slice(od, start) + zast; od = koniec; ile++; } };
  while (i < n) {
    const c = s[i];
    if (BI.includes(c)) { i++; continue; }
    if (c === '%') { while (i < n && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
    const p = i; let tok;
    if (c === '(') { let g = 0; do { if (s[i] === '\\') i++; else if (s[i] === '(') g++; else if (s[i] === ')') g--; i++; } while (g && i < n); tok = null; } else if (c === '<' && s[i + 1] !== '<') { while (i < n && s[i] !== '>') i++; i++; tok = null; } else if ((c === '<' || c === '>') && s[i + 1] === c) { i += 2; tok = null; } else if ('[]{}'.includes(c)) { i++; tok = null; } else {
      i++; while (i < n && !BI.includes(s[i]) && !DEL.includes(s[i])) i++; tok = s.slice(p, i);
      if (c === '/') { st.push(tok); if (start < 0) start = p; continue; } if (/^[+-]?[\d.]/.test(tok)) { st.push(parseFloat(tok) || 0); if (start < 0) start = p; continue; }
    }
    if (tok === null) { if (start < 0) start = p; continue; }
    if (start < 0) start = p;
    switch (tok) {
      case 'q': stos.push({ ...gs }); break; case 'Q': gs = stos.pop() || gs; break; case 'cm': gs.ctm = mn(st.slice(-6), gs.ctm); break;
      case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; swieza = true; break; case 'Tm': tm = tlm = st.slice(-6); swieza = true; break; case 'Td': nowa(...st.slice(-2)); break; case 'TD': gs.tl = -st.at(-1); nowa(...st.slice(-2)); break; case 'TL': gs.tl = st.at(-1); break; case 'T*': nowa(0, -gs.tl); break; case 'Tr': gs.tr = st.at(-1); break;
      case 'Tj': case 'TJ': pokaz(' ', i); break; case "'": nowa(0, -gs.tl); pokaz(' T* ', i); break; case '"': nowa(0, -gs.tl); pokaz(` ${st[0]} Tw ${st[1]} Tc T* `, i); break;
      case 'Do': formularz(st.at(-1), gs.ctm); break;
      case 'BI': { const k = s.indexOf('ID', i); const e = /[\s]EI(?=[\s]|$)/g; e.lastIndex = k + 3; const m = e.exec(s); i = m ? m.index + 3 : n; break; }
    }
    st = []; start = -1;
  }
  return { tresc: wy + s.slice(od), ile };
}
// Zwraca zbiór akapitów, których tekst był widoczny i zniknął. Pozostałe trzeba zakryć kolorem tła.
export function usunTekst(L, doc, strona, ak) {
  const { PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream } = L, ctx = doc.context, nm = (x) => PDFName.of(x), znik = new Set(), ukryte = new Set(), byly = new Set();
  const trafia = (x, y) => ak.findIndex((a) => { const [u, v] = uv(x, y, a.kat); return a.linie.some((l) => Math.abs(l.v - v) < 0.32 * a.roz && u >= l.u0 - 0.8 * a.roz && u <= l.u1 + 0.3 * a.roz); }), zobacz = (i, tr) => (tr === 3 || tr === 7 ? ukryte : znik).add(i);
  const czytaj = (st) => naTekst(st instanceof PDFRawStream ? decodePDFRawStream(st).decode() : st.getUnencodedContents ? st.getUnencodedContents() : st.getContents());
  const przejdz = (tresc, zas, ctm, g) => wytnij(tresc, ctm, trafia, (n, m) => {
    if (g > 6 || !zas || !n) return; const x = zas.lookup(nm('XObject')); if (!(x instanceof PDFDict)) return; const ref = x.get(nm(n.slice(1))), o = ctx.lookup(ref); if (!o?.dict || o.dict.get(nm('Subtype')) !== nm('Form') || byly.has(ref)) return; byly.add(ref);
    const mac = o.dict.lookup(nm('Matrix')), M = mac instanceof PDFArray ? mac.asArray().map((v) => ctx.lookup(v).asNumber()) : [1, 0, 0, 1, 0, 0], r = o.dict.lookup(nm('Resources')), w = przejdz(czytaj(o), r instanceof PDFDict ? r : zas, mn(M, m), g + 1);
    if (w.ile) { const nowy = ctx.flateStream(naBajty(w.tresc)); for (const [k, v] of o.dict.entries()) if (!['/Length', '/Filter', '/DecodeParms'].includes(k.toString())) nowy.dict.set(k, v); ctx.assign(ref, nowy); }
  }, zobacz);
  try {
    const c = strona.node.Contents(), cz = c instanceof PDFArray ? c.asArray().map((r) => ctx.lookup(r)) : c ? [c] : [], w = przejdz(cz.map(czytaj).join('\n'), strona.node.Resources(), [1, 0, 0, 1, 0, 0], 0);
    if (w.ile) strona.node.set(nm('Contents'), ctx.register(ctx.flateStream(naBajty(w.tresc))));
  } catch (e) { console.warn('usuwanie tekstu', e); return new Set(); }
  return new Set([...znik].filter((i) => !ukryte.has(i)));
}

// ---- wpisywanie ----
const czyscZnaki = (font, t) => { const f = font.embedder.font; return [...t.normalize('NFC')].map((z) => (f.hasGlyphForCodePoint(z.codePointAt(0)) ? z : /\s/.test(z) ? ' ' : /[\u2010-\u2015]/.test(z) ? '-' : '')).join(''); };
export function zawin(font, t, roz, szer) {
  const w = []; let l = '';
  for (const s of t.split(/\s+/)) { const n = l ? `${l} ${s}` : s; if (!l || font.widthOfTextAtSize(n, roz) <= szer) l = n; else { w.push(l); l = s; } } if (l) w.push(l); return w;
}
export function wpisz(L, strona, font, a, tekst, kol, granice) {
  const k = a.kat, inne = granice.akapity.filter((x) => x !== a && x.kat === k), gora = a.v + a.roz * 0.9, dol0 = a.dol - a.roz * 0.25;
  const rogi = [[granice.x0, granice.y0], [granice.x1, granice.y0], [granice.x0, granice.y1], [granice.x1, granice.y1]].map(([x, y]) => uv(x, y, k)), U1 = Math.max(...rogi.map((r) => r[0])), U0 = Math.min(...rogi.map((r) => r[0])), V0 = Math.min(...rogi.map((r) => r[1]));
  const prawo = Math.max(a.u1, Math.min(U1 - Math.min(36, Math.max(14, a.u0 - U0)), ...inne.filter((x) => x.u0 > a.u1 - 1 && x.v + x.roz > dol0 && x.dol - x.roz * 0.25 < gora).map((x) => x.u0 - a.roz * 0.6)));
  const jeden = a.linie.length === 1, S0 = (U0 + U1) / 2, sr = a.srodek || (jeden && Math.abs((a.u0 + a.u1) / 2 - S0) < 3 && a.u0 - U0 > (U1 - U0) * 0.14), szer = sr ? 2 * Math.min((a.u0 + a.u1) / 2 - U0 - 14, U1 - 14 - (a.u0 + a.u1) / 2, Math.max((a.u1 - a.u0) / 2 + 2, jeden ? 1e9 : 0)) : (jeden ? prawo : Math.max(a.u1, Math.min(prawo, a.u1 + a.roz))) - a.u0 + 1;
  const spod = Math.max(V0 + 8, ...inne.filter((x) => x.v < a.dol - 1 && x.u0 < a.u0 + szer && x.u1 > a.u0).map((x) => x.v + x.roz * 0.95)), lead0 = a.lead || 1.22; tekst = czyscZnaki(font, tekst); let roz = a.roz, ls, lead;
  for (let i = 0; i < 16; i++, roz = a.roz * (1 - i * 0.035)) { ls = zawin(font, tekst, roz, szer); lead = roz * Math.max(1.08, lead0 - i * 0.02); if (a.v - (ls.length - 1) * lead - roz * 0.25 >= Math.min(spod, dol0) - 0.5 && ls.every((l) => font.widthOfTextAtSize(l, roz) <= szer + 0.5)) break; }
  const farba = L.rgb(...kol.tekst.map((x) => x / 255)), kat = L.radians(k);
  ls.forEach((l, i) => { const w = font.widthOfTextAtSize(l, roz), [x, y] = xy(sr ? (a.u0 + a.u1) / 2 - w / 2 : a.u0, a.v - i * lead, k); strona.drawText(l, { x, y, size: roz, font, color: farba, rotate: kat, ...(a.gruby ? { renderMode: L.TextRenderingMode.FillAndOutline, strokeWidth: roz * 0.028, strokeColor: farba } : {}) }); });
}
export function zakryj(L, strona, a, tlo) { const h = a.v - a.dol + a.roz * 1.22, [x, y] = xy(a.u0 - 1, a.dol - a.roz * 0.27, a.kat); strona.drawRectangle({ x, y, width: a.u1 - a.u0 + 2, height: h, color: L.rgb(...tlo.map((c) => c / 255)), rotate: L.radians(a.kat) }); }
export { uv, xy };
