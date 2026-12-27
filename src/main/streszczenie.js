'use strict';
// Wybiera najważniejsze zdania z tekstu strony. Niczego nie dopisuje: każde zdanie pochodzi ze strony.
const norm = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const STOP = new Set('oraz jest jako przez tego tylko ktory ktora ktore ktorych bardzo moze wiec takze byly bylo jego jej ich nich gdy albo lub ale nie sie the and for with from this that are was were has have been they their which will would can not but its into also than then'.split(' '));
const rdzenie = (t) => (norm(t).match(/[a-z0-9]{3,}/g) || []).filter((s) => !STOP.has(s)).map((s) => s.slice(0, Math.max(4, Math.min(7, s.length - 2))));
function zdania(akapit) {
  return akapit.replace(/\s+/g, ' ').replace(/\b(np|m\.in|itp|itd|tzw|tj|dr|prof|inż|mgr|ul|al|nr|str|ok|godz|r|w|św|im|Mr|Mrs|Dr|vs|e\.g|i\.e)\. /gi, (m) => m.slice(0, -2) + '\u0001 ')
    .split(/(?<=[.!?…]["”»)]?)\s+(?=["„«(]?[\p{Lu}\d])/u).map((z) => z.replace(/\u0001/g, '.').trim()).filter((z) => z.length > 35 && z.length < 420 && /\s\S+\s/.test(z));
}
function streszcz({ tytul = '', czesci = [] }, ile = 6) {
  // czesci: [{ naglowek, akapity: [] }]
  const w = [];
  czesci.forEach((c, ci) => c.akapity.forEach((a, ai) => zdania(a).forEach((z, zi) => w.push({ z, ci, naglowek: c.naglowek, poz: w.length, wstep: ci === 0 && ai < 2, pierwsze: zi === 0, s: new Set(rdzenie(z)) }))));
  const slow = czesci.reduce((a, c) => a + c.akapity.reduce((b, x) => b + x.split(/\s+/).length, 0), 0);
  if (!w.length) return { punkty: [], slow, minut: Math.max(1, Math.round(slow / 200)) };
  const czest = new Map(); for (const x of w) for (const s of x.s) czest.set(s, (czest.get(s) || 0) + 1);
  const tyt = new Set(rdzenie(tytul));
  for (const x of w) {
    let p = 0; for (const s of x.s) p += Math.log(1 + czest.get(s)) * (czest.get(s) > 1 ? 1 : 0.2);
    p /= Math.sqrt(x.s.size + 4);
    p += [...x.s].filter((s) => tyt.has(s)).length * 0.5 + (x.wstep ? 0.6 : 0) + (x.pierwsze ? 0.35 : 0) + (/\d/.test(x.z) ? 0.2 : 0);
    if (/\?$|ciasteczk|cookie|newsletter|zaloguj|subskry|czytaj (też|więcej|także)|zobacz (też|także)|fot\.|reklama/i.test(x.z)) p -= 2;
    x.p = p;
  }
  const wyb = [], zostalo = [...w];
  while (wyb.length < Math.min(ile, w.length) && zostalo.length) {
    let naj = null, np = -Infinity;
    for (const x of zostalo) { const podob = Math.max(0, ...wyb.map((y) => [...x.s].filter((s) => y.s.has(s)).length / Math.min(x.s.size || 1, y.s.size || 1))); const p = x.p - podob * 2.5 - wyb.filter((y) => y.ci === x.ci).length * 0.25; if (podob < 0.75 && p > np) { np = p; naj = x; } }
    if (!naj) break; wyb.push(naj); zostalo.splice(zostalo.indexOf(naj), 1);
  }
  wyb.sort((a, b) => a.poz - b.poz);
  return { punkty: wyb.map((x) => ({ tekst: x.z, naglowek: x.naglowek || '' })), slow, minut: Math.max(1, Math.round(slow / 200)) };
}
// Wykonywane na stronie, w odizolowanym świecie: wyciąga główny tekst.
const WYCIAG = `(() => {
  const widac = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const zle = 'nav,footer,aside,header,form,figure,[role=navigation],[role=dialog],[class*=comment i],[class*=cookie i],[class*=related i],[class*=sidebar i],.infobox,.reference,sup';
  const p = [...document.querySelectorAll('p,li,blockquote,h1,h2,h3')].filter((e) => !e.closest(zle) && widac(e));
  const pkt = new Map(); for (const e of p) if (e.localName === 'p' && e.innerText.length > 60) { let r = e.parentElement; for (let i = 0; r && i < 3; i++, r = r.parentElement) pkt.set(r, (pkt.get(r) || 0) + e.innerText.length / (i + 1)); }
  const kor = document.querySelector('article') || [...pkt].sort((a, b) => b[1] - a[1])[0]?.[0] || document.body;
  const czesci = [{ naglowek: '', akapity: [] }];
  for (const e of p) { if (!kor.contains(e)) continue; const t = e.innerText.trim(); if (/^h[123]$/.test(e.localName)) { if (t) czesci.push({ naglowek: t.slice(0, 160), akapity: [] }); } else if (t.length > (e.localName === 'p' ? 40 : 60) && !e.querySelector('p')) czesci.at(-1).akapity.push(t.slice(0, 5000)); }
  const m = (n) => document.querySelector('meta[name="' + n + '"],meta[property="' + n + '"]')?.content || '';
  const pel = (document.body?.innerText || '');
  return { tytul: document.querySelector('h1')?.innerText.trim() || document.title, opis: (m('description') || m('og:description')).slice(0, 500), slowaKlucz: m('keywords').slice(0, 300), autor: m('author').slice(0, 100), jezyk: document.documentElement.lang, czesci: czesci.filter((c) => c.akapity.length).slice(0, 200), tresc: pel.slice(0, 20000), dlugosc: pel.length };
})()`;
module.exports = { streszcz, zdania, WYCIAG };
