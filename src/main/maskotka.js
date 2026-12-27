'use strict';
// Tropek: uczy się zainteresowań wyłącznie na tym komputerze i dopiero po zgodzie.
// Pamięta słowa i tematy, nie listę stron. Tematy wrażliwe są pomijane.
const fs = require('node:fs');
const DOBA = 864e5;
const KANALY = {
  'Wiadomości': ['https://wiadomosci.wp.pl/rss.xml', 'https://wiadomosci.onet.pl/.feed', 'https://www.rmf24.pl/fakty/feed', 'https://www.polsatnews.pl/rss/wszystkie.xml'],
  'Technologia i sprzęt': ['https://www.purepc.pl/rss_all.xml', 'https://ithardware.pl/rss.xml', 'https://www.benchmark.pl/rss/aktualnosci-pliki.xml', 'https://spidersweb.pl/feed', 'https://www.telepolis.pl/rss', 'https://tech.wp.pl/rss.xml'],
  'Motoryzacja': ['https://moto.wp.pl/rss.xml', 'https://autokult.pl/rss.xml'], 'Gry': ['https://www.gry-online.pl/rss/news.xml', 'https://cdaction.pl/feed'],
  'Bezpieczeństwo w sieci': ['https://niebezpiecznik.pl/feed/', 'https://zaufanatrzeciastrona.pl/feed/'], 'Finanse': ['https://www.bankier.pl/rss/wiadomosci.xml'], 'Nauka': ['https://naukawpolsce.pl/rss.xml'],
  'Druk 3D': ['https://centrumdruku3d.pl/feed/'], 'Kuchnia': ['https://www.kwestiasmaku.com/rss.xml'], 'Sport': ['https://sportowefakty.wp.pl/rss.xml', 'https://www.sport.pl/pub/rss/sport.xml'], 'Muzyka': ['https://muzyka.interia.pl/feed'], 'Film': ['https://filmweb.pl/feed/news/latest'],
};
const WRAZLIWE = /(bank|kredyt|po[żz]yczk|lekarz|chorob|leczen|objaw|depresj|terapi|ci[ąa][żz]|aborcj|hiv|nowotw|psychi|uzale[żz]n|porn|sex|erot|randk|religi|ko[śs]ci[óo][łl]|modlitw|partia|wybory|poselsk|zwi[ąa]zkow|s[ąa]d|rozw[óo]d|alimen|pesel|poczta|mail|logowan|zaloguj|koszyk|p[łl]atno|checkout|account|konto)/i;
const STOP = new Set('oraz jest jako przez tego tylko ktory ktora ktore ktorych bardzo moze wiec takze byly bylo jego jej ich nich lub ale nie sie dla czy jak juz jeszcze kiedy gdzie wszystko nowy nowa nowe nowych dzis roku lat dni polska polsce polski wideo zdjecia sprawdz zobacz czytaj wiecej strona glowna artykul the and for with from this that are was new how you your what cena ceny pierwszy najlepsze najlepszy'.split(' '));
const norm = (t) => String(t).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const rdzen = (s) => (/\d/.test(s) ? s : s.slice(0, Math.max(4, Math.min(8, s.length - 2))));
function cechy(tekst) { // rdzeń -> słowo do pokazania
  const m = new Map(), sl = String(tekst).match(/[\p{L}\d][\p{L}\d-]{2,}/gu) || [];
  for (const s of sl) { const n = norm(s); if (n.length < 3 || STOP.has(n) || /^\d+$/.test(n)) continue; const r = rdzen(n); if (!STOP.has(r) && !m.has(r)) m.set(r, s); }
  return m;
}

class Maskotka {
  constructor({ plik, pobierz, ochrona }) {
    Object.assign(this, { plik, pobierz, ochrona });
    this.s = { zgoda: null, spokoj: 'normalnie', wzrost: 0, slowa: {}, sledzone: [], kanaly: ['Wiadomości', 'Technologia i sprzęt', 'Motoryzacja'], widziane: {}, odrzucone: {}, ostatnio: 0 };
    try { Object.assign(this.s, JSON.parse(fs.readFileSync(plik, 'utf8'))); } catch { /* pierwszy start */ }
    this.wiesci = [];
  }
  zapisz() { fs.writeFileSync(this.plik + '.tmp', JSON.stringify(this.s)); fs.renameSync(this.plik + '.tmp', this.plik); }
  zgoda(tak) { this.s.zgoda = !!tak; if (!tak) this.s.slowa = {}; this.zapisz(); }
  zapomnij(slowo) { if (slowo) { const r = rdzen(norm(slowo)); delete this.s.slowa[r]; this.s.odrzucone[r] = 9; } else Object.assign(this.s, { slowa: {}, odrzucone: {}, widziane: {}, wzrost: 0 }); this.zapisz(); }

  // Czas czytania waży więcej niż samo wejście. Zainteresowania powoli blakną (połowa po 30 dniach).
  ucz({ url, tytul, slowaKlucz = '', sekundy = 0 }) {
    if (!this.s.zgoda || !/^https:/.test(url) || WRAZLIWE.test(new URL(url).hostname + ' ' + new URL(url).pathname + ' ' + tytul)) return false;
    const t = Date.now(), waga = sekundy >= 120 ? 3 : sekundy >= 30 ? 1.5 : sekundy >= 8 ? 0.4 : 0; if (!waga) return false;
    for (const [r, s] of cechy(`${tytul.split(/ [|–-] /)[0]} ${slowaKlucz.slice(0, 200)}`)) { const x = this.s.slowa[r] || { p: 0, t, s }; x.p = x.p * 0.5 ** ((t - x.t) / (30 * DOBA)) + waga; x.t = t; this.s.slowa[r] = x; }
    const w = Object.entries(this.s.slowa); if (w.length > 600) this.s.slowa = Object.fromEntries(w.sort((a, b) => this.sila(b[1]) - this.sila(a[1])).slice(0, 450));
    this.s.wzrost++; this.zapisz(); return true;
  }
  sila(x) { return x.p * 0.5 ** ((Date.now() - x.t) / (30 * DOBA)); }
  zainteresowania(ile = 30) { return Object.entries(this.s.slowa).map(([r, x]) => ({ slowo: x.s, r, sila: +this.sila(x).toFixed(1) })).filter((x) => x.sila >= 1.5 && !(this.s.odrzucone[x.r] >= 3)).sort((a, b) => b.sila - a.sila).slice(0, ile); }
  nauczona() { return this.s.zgoda && (this.s.wzrost >= 12 || this.s.sledzone.length > 0); }

  // Zwraca { pkt, powod } dla tytułu; powód to słowo, które zdecydowało.
  ocen(tytul) {
    const c = cechy(tytul), n = ' ' + norm(tytul) + ' ';
    for (const f of this.s.sledzone) { const sl = norm(f).match(/[a-z0-9]+/g) || []; if (sl.length && sl.every((x) => (x.length < 4 ? new RegExp(`[^a-z0-9]${x}[^a-z0-9]`).test(n) : [...c.keys()].some((r) => r.startsWith(rdzen(x)) || rdzen(x).startsWith(r)) || n.includes(' ' + x)))) return { pkt: 10, powod: f, sledzone: true }; }
    let pkt = 0, naj = null, ile = 0;
    for (const r of c.keys()) { const x = this.s.slowa[r]; if (!x || this.s.odrzucone[r] >= 3) continue; const v = Math.min(3, Math.log2(1 + this.sila(x))); if (v < 0.9) continue; pkt += v; ile++; if (!naj || v > naj.v) naj = { v, s: x.s }; }
    return { pkt: ile >= 2 ? pkt : pkt * 0.6, powod: naj?.s || '' };
  }
  // Odnośniki na otwartej stronie, które pasują do zainteresowań.
  naStronie(linki, adres) {
    if (!this.nauczona()) return [];
    const w = [], byly = new Set();
    for (const { url, tekst } of linki.slice(0, 600)) { const t = tekst.replace(/\s+/g, ' ').trim(); if (t.length < 25 || t.length > 200 || byly.has(url) || url === adres || this.s.widziane[url] || this.ochrona.sprawdz(url).poziom !== 'ok') continue; byly.add(url); const o = this.ocen(t); if (o.pkt >= 3) w.push({ url, tytul: t, ...o }); }
    return w.sort((a, b) => b.pkt - a.pkt).slice(0, 3);
  }

  async przegladaj() {
    if (!this.s.zgoda || this.trwa) return []; this.trwa = true;
    try {
      const adresy = this.s.kanaly.flatMap((k) => KANALY[k] || []);
      const w = (await Promise.all(adresy.map(async (u) => { try { const r = await this.pobierz(u, { credentials: 'omit', signal: AbortSignal.timeout(15e3) }); return r.ok ? rss(await r.text()) : []; } catch { return []; } }))).flat();
      const swieze = Date.now() - 2 * DOBA, tyt = new Set(), n = [];
      for (const a of w) { if (a.czas < swieze || this.s.widziane[a.url] || this.s.pokazane?.[a.url] || this.ochrona.sprawdz(a.url).poziom !== 'ok') continue; const k = norm(a.tytul).slice(0, 60); if (tyt.has(k)) continue; tyt.add(k); const o = this.ocen(a.tytul); if (o.pkt >= 3.2) n.push({ ...a, ...o }); }
      this.wiesci = n.sort((a, b) => b.pkt - a.pkt || b.czas - a.czas).slice(0, 30); this.ostatniObieg = Date.now();
      return this.wiesci;
    } finally { this.trwa = false; }
  }
  // Jedna wieść naraz i nie częściej, niż pozwala ustawiony spokój.
  coPowiedziec() {
    const odst = { cicho: Infinity, rzadko: 4 * 3600e3, normalnie: 3600e3, czesto: 15 * 60e3 }[this.s.spokoj] ?? 3600e3;
    if (!this.nauczona() || Date.now() - this.s.ostatnio < odst) return null;
    const a = this.wiesci.find((x) => !this.s.pokazane?.[x.url]); if (!a) return null;
    this.s.pokazane = Object.fromEntries([...Object.entries(this.s.pokazane || {}).slice(-400), [a.url, Date.now()]]); this.s.ostatnio = Date.now(); this.zapisz(); return a;
  }
  reakcja(powod, dobra, url) {
    const r = rdzen(norm(powod || ''));
    if (dobra) { if (this.s.slowa[r]) this.s.slowa[r].p += 1; this.s.odrzucone[r] = 0; } else if (r && !this.s.sledzone.includes(powod)) { this.s.odrzucone[r] = (this.s.odrzucone[r] || 0) + 1; if (this.s.slowa[r]) this.s.slowa[r].p *= 0.5; }
    if (url) this.s.widziane = Object.fromEntries([...Object.entries(this.s.widziane).slice(-800), [url, 1]]);
    this.zapisz();
  }
  ustaw(z) {
    if (['cicho', 'rzadko', 'normalnie', 'czesto'].includes(z.spokoj)) this.s.spokoj = z.spokoj;
    if (Array.isArray(z.sledzone)) this.s.sledzone = [...new Set(z.sledzone.map((x) => String(x).trim().slice(0, 60)).filter((x) => x.length > 1))].slice(0, 50);
    if (Array.isArray(z.kanaly)) this.s.kanaly = z.kanaly.filter((k) => k in KANALY);
    this.zapisz();
  }
  widok() { const { zgoda, spokoj, sledzone, kanaly, wzrost } = this.s; return { zgoda, spokoj, sledzone, kanaly, wzrost, nauczona: this.nauczona(), wszystkieKanaly: Object.keys(KANALY), zainteresowania: this.zainteresowania(), wiesci: this.wiesci }; }
}
function rss(x) {
  const od = (t) => (t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[n]).trim();
  return [...x.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].map(([b]) => { const p = (t) => od(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(b)?.[1]); return { tytul: p('title').slice(0, 250), url: p('link') || od(/<link[^>]*href="([^"]+)"/.exec(b)?.[1]), czas: Date.parse(p('pubDate') || p('published') || p('updated') || p('dc:date')) || 0 }; }).filter((a) => a.tytul && /^https?:\/\//.test(a.url));
}
module.exports = { Maskotka, rss, cechy, KANALY };
