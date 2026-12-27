'use strict';
// Zakładki: foldery, tagi, szukanie w treści, podpowiadanie miejsca, porządki. Wszystko lokalnie.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { parse } = require('tldts');

const PASEK = 1;
// Temat -> znane strony i początki słów (bez polskich znaków).
const TEMATY = {
  'Zakupy': ['allegro.pl olx.pl vinted.pl amazon.pl amazon.com ceneo.pl aliexpress.com temu.com zalando.pl media-expert.pl x-kom.pl morele.net empik.com ikea.com castorama.pl', 'sklep koszyk kup cena promocj zamow dostaw rabat'],
  'Wiadomości': ['onet.pl wp.pl interia.pl gazeta.pl tvn24.pl polsatnews.pl rmf24.pl bbc.com cnn.com reuters.com pap.pl', 'wiadomosc aktualnosc newsy polityk kraj swiat'],
  'Wideo': ['youtube.com netflix.com twitch.tv vimeo.com cda.pl player.pl hbomax.com disneyplus.com', 'film serial odcinek zwiastun stream'],
  'Muzyka': ['spotify.com soundcloud.com tidal.com bandcamp.com last.fm', 'muzyk piosenk album playlist gitar koncert'],
  'Programowanie': ['github.com gitlab.com stackoverflow.com npmjs.com developer.mozilla.org python.org docs.rs dev.to', 'javascript python kod programow api framework bibliotek linux serwer docker'],
  'Druk 3D': ['printables.com thingiverse.com makerworld.com prusa3d.com bambulab.com thangs.com cults3d.com', 'filament drukark druk 3d stl slicer orcaslicer petg'],
  'Motoryzacja': ['otomoto.pl autocentrum.pl motocykl-online.pl scigacz.pl', 'motocykl samochod silnik opon czesci auto motor'],
  'Gry': ['steampowered.com gog.com epicgames.com gry-online.pl itch.io ign.com', 'gra gier gry gameplay mod steam'],
  'Kuchnia': ['kwestiasmaku.com aniagotuje.pl przepisy.pl mojewypieki.com', 'przepis ciast obiad skladnik piecz gotow zupa'],
  'Zdrowie': ['medonet.pl mp.pl znanylekarz.pl pacjent.gov.pl', 'zdrow lekarz objaw leczen diet lek'],
  'Finanse i urzędy': ['mbank.pl pkobp.pl ipko.pl santander.pl ing.pl bankier.pl gov.pl podatki.gov.pl zus.pl', 'bank kredyt podatk konto faktur urzad ubezpiecz'],
  'Podróże': ['booking.com airbnb.com skyscanner.pl ryanair.com wizzair.com rozklad-pkp.pl', 'hotel lot podroz wakacj nocleg bilet wyciecz'],
  'Nauka': ['wikipedia.org coursera.org khanacademy.org duolingo.com edx.org', 'kurs lekcj nauk szkol cwiczen poradnik'],
  'Społeczności': ['facebook.com instagram.com x.com twitter.com reddit.com linkedin.com wykop.pl discord.com tiktok.com', 'forum grup spolecznosc'],
};
const bezZnakow = (t) => String(t || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const STOP = new Set('oraz jest jako przez tego tylko ktory ktora ktore bardzo moze wiec twoj twoja nasz the and for with from this that your strona glowna home page online www com html polska'.split(' '));
const slowa = (t) => bezZnakow(t).match(/[a-z0-9]{3,}/g)?.filter((s) => !STOP.has(s)) || [];
const rdzen = (s) => s.slice(0, Math.max(4, Math.min(6, s.length - 2))); // zgrubnie obcina polską odmianę
const domena = (u) => parse(u).domain || parse(u).hostname || '';
// Ten sam adres mimo www, http, ukośnika i znaczników kampanii.
function klucz(url) {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|msclkid|igsh|mc_|_ga|ref_?$|si$)/i.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    const q = u.searchParams.toString();
    return u.host.replace(/^(www|m)\./, '') + u.pathname.replace(/\/+$/, '') + (q ? '?' + q : '') + (/^#!?\//.test(u.hash) ? u.hash : '');
  } catch { return url; }
}

class Zakladki {
  constructor(plik) {
    const b = this.baza = new DatabaseSync(plik);
    b.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS foldery(id INTEGER PRIMARY KEY, nazwa TEXT NOT NULL, rodzic INTEGER, kol INTEGER DEFAULT 0);
      INSERT OR IGNORE INTO foldery VALUES(1,'Pasek zakładek',NULL,0);
      CREATE TABLE IF NOT EXISTS zakladki(id INTEGER PRIMARY KEY, url TEXT NOT NULL, klucz TEXT, tytul TEXT, folder INTEGER, tagi TEXT DEFAULT '', notatka TEXT DEFAULT '', opis TEXT DEFAULT '', ikona TEXT,
        dodano INTEGER, wizyty INTEGER DEFAULT 0, ostatnio INTEGER, kol INTEGER DEFAULT 0, naPotem INTEGER DEFAULT 0, stan TEXT, usunieto INTEGER);
      CREATE INDEX IF NOT EXISTS zk ON zakladki(klucz); CREATE INDEX IF NOT EXISTS zf ON zakladki(folder);
      CREATE VIRTUAL TABLE IF NOT EXISTS szukaj USING fts5(tytul,url,tagi,notatka,opis,tresc,prefix='2 3');`);
    b.prepare('DELETE FROM szukaj WHERE rowid IN (SELECT id FROM zakladki WHERE usunieto<?)').run(Date.now() - 30 * 864e5);
    b.prepare('DELETE FROM zakladki WHERE usunieto<?').run(Date.now() - 30 * 864e5);
    this.pytania = new Map();
  }
  p(sql) { let q = this.pytania.get(sql); if (!q) this.pytania.set(sql, q = this.baza.prepare(sql)); return q; }
  razem(f) { this.baza.exec('BEGIN'); try { const w = f(); this.baza.exec('COMMIT'); return w; } catch (e) { this.baza.exec('ROLLBACK'); throw e; } }

  znajdz(url) { return wiersz(this.p('SELECT * FROM zakladki WHERE klucz=? AND usunieto IS NULL ORDER BY id LIMIT 1').get(klucz(url))); }
  wez(id) { return wiersz(this.p('SELECT * FROM zakladki WHERE id=?').get(id)); }
  indeks(id, tresc) {
    const z = this.wez(id); if (!z) return;
    if (tresc === undefined) tresc = this.p('SELECT tresc FROM szukaj WHERE rowid=?').get(id)?.tresc || '';
    this.p('DELETE FROM szukaj WHERE rowid=?').run(id);
    this.p('INSERT INTO szukaj(rowid,tytul,url,tagi,notatka,opis,tresc) VALUES(?,?,?,?,?,?,?)').run(id, ...[z.tytul, z.url, z.tagi.join(' '), z.notatka, z.opis, tresc].map(bezZnakow));
  }
  dodaj({ url, tytul, folder = null, tagi = [], notatka = '', opis = '', ikona = null, tresc = '', dodano, naPotem = 0 }) {
    const kol = this.p('SELECT COALESCE(MAX(kol),0)+1 AS k FROM zakladki WHERE folder IS ?').get(folder).k;
    const id = Number(this.p('INSERT INTO zakladki(url,klucz,tytul,folder,tagi,notatka,opis,ikona,dodano,kol,naPotem) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(url, klucz(url), tytul || url, folder, tekstTagow(tagi), notatka, opis, ikona && ikona.length < 20000 ? ikona : null, dodano || Date.now(), kol, naPotem ? 1 : 0).lastInsertRowid);
    this.indeks(id, tresc.slice(0, 20000));
    return id;
  }
  zmien(id, z) {
    const s = this.wez(id); if (!s) return;
    const n = { ...s, ...z };
    this.p('UPDATE zakladki SET url=?,klucz=?,tytul=?,folder=?,tagi=?,notatka=?,naPotem=? WHERE id=?').run(n.url, klucz(n.url), String(n.tytul).slice(0, 500), n.folder ?? null, tekstTagow(n.tagi), String(n.notatka).slice(0, 5000), n.naPotem ? 1 : 0, id);
    this.indeks(id);
  }
  usun(ids) { for (const id of ids) this.p('UPDATE zakladki SET usunieto=? WHERE id=?').run(Date.now(), id); }
  przywroc(ids) { for (const id of ids) this.p('UPDATE zakladki SET usunieto=NULL WHERE id=?').run(id); }
  wizyta(url) { this.p('UPDATE zakladki SET wizyty=wizyty+1, ostatnio=?, naPotem=0 WHERE klucz=? AND usunieto IS NULL').run(Date.now(), klucz(url)); }

  // ---- foldery ----
  foldery() { return this.p('SELECT f.*, (SELECT COUNT(*) FROM zakladki z WHERE z.folder=f.id AND usunieto IS NULL) AS ile FROM foldery f ORDER BY kol, nazwa COLLATE NOCASE').all().map((x) => ({ ...x })); }
  folder(nazwa, rodzic = null) {
    nazwa = String(nazwa).trim().slice(0, 80); if (!nazwa) return null;
    const jest = this.p('SELECT id FROM foldery WHERE nazwa=? COLLATE NOCASE AND rodzic IS ?').get(nazwa, rodzic);
    return jest ? jest.id : Number(this.p('INSERT INTO foldery(nazwa,rodzic,kol) VALUES(?,?,1)').run(nazwa, rodzic).lastInsertRowid);
  }
  zmienFolder(id, { nazwa, rodzic }) {
    if (id === PASEK) return;
    if (nazwa?.trim()) this.p('UPDATE foldery SET nazwa=? WHERE id=?').run(nazwa.trim().slice(0, 80), id);
    if (rodzic !== undefined && !this.poddrzewo(id).includes(rodzic)) this.p('UPDATE foldery SET rodzic=? WHERE id=?').run(rodzic, id);
  }
  poddrzewo(id) { return this.p('WITH RECURSIVE t(id) AS (SELECT ? UNION SELECT f.id FROM foldery f JOIN t ON f.rodzic=t.id) SELECT id FROM t').all(id).map((x) => x.id); }
  usunFolder(id) {
    if (id === PASEK) return;
    this.razem(() => { for (const f of this.poddrzewo(id)) { this.p('UPDATE zakladki SET usunieto=?, folder=NULL WHERE folder=?').run(Date.now(), f); this.p('DELETE FROM foldery WHERE id=?').run(f); } });
  }
  sciezka(id) { const m = new Map(this.foldery().map((f) => [f.id, f])), w = []; for (let f = m.get(id); f && w.length < 20; f = m.get(f.rodzic)) w.unshift(f.nazwa); return w.join(' / '); }

  // ---- widoki ----
  lista({ widok = 'wszystkie', folder, tag, szukaj, ochrona }) {
    if (szukaj?.trim()) return this.szukaj(szukaj);
    const w = (war, ...a) => this.p(`SELECT * FROM zakladki WHERE usunieto IS NULL AND ${war} LIMIT 3000`).all(...a).map(wiersz);
    if (folder) return w('folder=? ORDER BY kol, id', folder);
    if (tag) return w("tagi LIKE ? ORDER BY dodano DESC", `%|${tag}|%`);
    switch (widok) {
      case 'luzne': return w('folder IS NULL ORDER BY dodano DESC');
      case 'czeste': return w('wizyty>0 ORDER BY wizyty DESC, ostatnio DESC').slice(0, 50);
      case 'potem': return w('naPotem=1 ORDER BY dodano DESC');
      case 'zapomniane': return w('dodano<? AND COALESCE(ostatnio,dodano)<? ORDER BY COALESCE(ostatnio,dodano)', Date.now() - 180 * 864e5, Date.now() - 180 * 864e5);
      case 'martwe': return w("stan='martwa' ORDER BY tytul");
      case 'duplikaty': return w('klucz IN (SELECT klucz FROM zakladki WHERE usunieto IS NULL GROUP BY klucz HAVING COUNT(*)>1) ORDER BY klucz, id');
      case 'grozne': return w('1 ORDER BY tytul').filter((z) => ochrona.sprawdz(z.url).poziom !== 'ok');
      case 'kosz': return this.p('SELECT * FROM zakladki WHERE usunieto IS NOT NULL ORDER BY usunieto DESC').all().map(wiersz);
      default: return w('1 ORDER BY dodano DESC, id DESC');
    }
  }
  // Szuka w tytule, adresie, tagach, notatce i treści strony. #tag zawęża do tagu.
  szukaj(t, ile = 300) {
    const tagi = [...t.matchAll(/#([\p{L}\d_-]+)/gu)].map((m) => m[1].toLowerCase()), s = bezZnakow(t.replace(/#[\p{L}\d_-]+/gu, ' ')).match(/[a-z0-9]+/g) || [];
    const wTagach = (w) => w.filter((z) => tagi.every((x) => z.tagi.some((y) => bezZnakow(y).startsWith(bezZnakow(x)))));
    if (!s.length) return tagi.length ? wTagach(this.lista({})) : [];
    const pyt = (sl) => this.p('SELECT z.* FROM szukaj s JOIN zakladki z ON z.id=s.rowid WHERE szukaj MATCH ? AND z.usunieto IS NULL ORDER BY bm25(szukaj,10,4,8,5,3,1) - min(z.wizyty,20)*0.15 LIMIT ?').all(sl.map((x) => `"${x}"*`).join(' '), ile).map(wiersz);
    let w = pyt(s);
    for (const o of [2, 3]) if (!w.length) w = pyt(s.map((x) => x.slice(0, Math.max(4, x.length - o)))); // inna odmiana słowa
    return wTagach(w);
  }
  tagi() {
    const m = new Map();
    for (const { tagi } of this.p("SELECT tagi FROM zakladki WHERE usunieto IS NULL AND tagi<>''").all()) for (const t of tagi.split('|')) if (t) m.set(t, (m.get(t) || 0) + 1);
    return [...m].map(([nazwa, ile]) => ({ nazwa, ile })).sort((a, b) => b.ile - a.ile || a.nazwa.localeCompare(b.nazwa));
  }
  liczniki(ochrona) { return Object.fromEntries(['wszystkie', 'luzne', 'czeste', 'potem', 'zapomniane', 'martwe', 'duplikaty', 'grozne', 'kosz'].map((w) => [w, this.lista({ widok: w, ochrona }).length])); }
  pasek() {
    const f = this.foldery(), wez = (id) => this.lista({ folder: id }).slice(0, 200).map(({ id: i, url, tytul, ikona }) => ({ id: i, url, tytul, ikona }));
    return { zakladki: wez(PASEK), foldery: f.filter((x) => x.rodzic === PASEK).map((x) => ({ id: x.id, nazwa: x.nazwa, zakladki: this.poddrzewo(x.id).flatMap(wez).slice(0, 200) })) };
  }

  // ---- inteligentne podpowiedzi ----
  // Kolejność: ta sama strona -> podobne słowa w folderach -> znany temat.
  podpowiedz({ url, tytul = '', opis = '', slowaKlucz = '', tresc = '' }, pominId = 0) {
    const dom = domena(url), tekst = `${tytul} ${opis} ${slowaKlucz}`, moje = new Set(slowa(tekst).map(rdzen));
    const tagi = this.podpowiedzTagi(tekst, tresc, dom);
    const inne = this.p('SELECT id,url,tytul,opis,tagi,folder FROM zakladki WHERE usunieto IS NULL AND folder IS NOT NULL AND folder<>1 AND id<>? ORDER BY id DESC LIMIT 5000').all(pominId);
    const zHosta = new Map(); let ile = 0;
    for (const z of inne) if (dom && domena(z.url) === dom) { ile++; zHosta.set(z.folder, (zHosta.get(z.folder) || 0) + 1); }
    const [f1, n1] = [...zHosta].sort((a, b) => b[1] - a[1])[0] || [];
    if (f1 && n1 / ile >= 0.6) return { folder: f1, nazwa: this.sciezka(f1), powod: `Masz tam już inne strony z ${dom}.`, tagi };
    // Podobieństwo słów: rzadkie słowa ważą więcej.
    const foldery = new Map(), df = new Map();
    for (const z of inne) { const s = new Set(slowa(`${z.tytul} ${z.opis} ${z.tagi}`).map(rdzen)); let f = foldery.get(z.folder); if (!f) foldery.set(z.folder, f = { n: 0, s: new Map() }); f.n++; for (const x of s) { f.s.set(x, (f.s.get(x) || 0) + 1); df.set(x, (df.get(x) || 0) + 1); } }
    let naj = null;
    for (const [id, f] of foldery) {
      if (f.n < 2) continue;
      let pkt = 0; const trafione = [];
      for (const x of moje) if (f.s.has(x)) { const v = (f.s.get(x) / f.n) * Math.log(1 + inne.length / df.get(x)); pkt += v; trafione.push(x); }
      pkt /= Math.sqrt(moje.size || 1);
      if (trafione.length && pkt > (naj?.pkt || 0.35)) naj = { id, pkt };
    }
    if (naj) return { folder: naj.id, nazwa: this.sciezka(naj.id), powod: 'Podobne strony są już w tym folderze.', tagi };
    const t = temat(dom, tekst, tresc);
    if (t) { const jest = this.p('SELECT id FROM foldery WHERE nazwa=? COLLATE NOCASE').get(t); return { folder: jest?.id || null, nowy: jest ? null : t, nazwa: t, powod: 'Pasuje do tematu strony.', tagi }; }
    return { folder: null, nazwa: '', powod: '', tagi };
  }
  podpowiedzTagi(tekst, tresc, dom) {
    const s = slowa(tekst), r = new Set(s.map(rdzen)), w = [];
    for (const { nazwa } of this.tagi()) { const tr = slowa(nazwa).map(rdzen); if (tr.length && tr.every((x) => r.has(x))) w.push(nazwa); }
    const t = temat(dom, tekst, tresc);
    if (t && t.length < 14) w.push(t.toLowerCase());
    return [...new Set(w)].slice(0, 4);
  }
  // Propozycje dla zakładek bez folderu. Nic nie przenosi, dopóki użytkownik nie zatwierdzi.
  planPorzadkow() {
    return this.lista({ widok: 'luzne' }).map((z) => ({ z, p: this.podpowiedz({ url: z.url, tytul: z.tytul, opis: z.opis, tresc: this.p('SELECT tresc FROM szukaj WHERE rowid=?').get(z.id)?.tresc || '' }, z.id) })).filter((x) => x.p.folder || x.p.nowy)
      .map(({ z, p }) => ({ id: z.id, tytul: z.tytul, url: z.url, folder: p.folder, nowy: p.nowy, nazwa: p.nazwa, powod: p.powod, tagi: p.tagi }));
  }
  zastosujPlan(plan) { return this.razem(() => { let n = 0; for (const x of plan) { const z = this.wez(x.id); if (!z) continue; this.zmien(z.id, { folder: x.folder || this.folder(x.nowy), tagi: [...new Set([...z.tagi, ...(x.tagi || [])])] }); n++; } return n; }); }
  // Zostaje najstarsza, przejmuje tagi, notatki i licznik pozostałych.
  scalDuplikaty() {
    const g = Map.groupBy(this.lista({ widok: 'duplikaty' }), (z) => klucz(z.url)); let n = 0;
    this.razem(() => { for (const [, l] of g) { const [a, ...r] = l; this.zmien(a.id, { folder: a.folder ?? r.find((x) => x.folder)?.folder ?? null, tagi: [...new Set(l.flatMap((x) => x.tagi))], notatka: [...new Set(l.map((x) => x.notatka).filter(Boolean))].join('\n') }); this.p('UPDATE zakladki SET wizyty=? WHERE id=?').run(l.reduce((s, x) => s + x.wizyty, 0), a.id); this.usun(r.map((x) => x.id)); n += r.length; } });
    return n;
  }
  async sprawdzLinki(pobierz, ochrona, postep) {
    const l = this.lista({}), kol = [...l]; let zrobione = 0, martwe = 0;
    const jedna = async (z) => {
      if (!/^https?:/.test(z.url) || ochrona.sprawdz(z.url).poziom === 'grozna') return null;
      for (const method of ['HEAD', 'GET']) try {
        const r = await pobierz(z.url, { method, credentials: 'omit', signal: AbortSignal.timeout(12000) }); r.body?.cancel().catch(() => {});
        if (r.status < 400) return 'dziala';
        if (method === 'GET') return r.status === 404 || r.status === 410 ? 'martwa' : 'dziala'; // 403 i 5xx nie znaczą, że strony nie ma
      } catch (e) { if (/NAME_NOT_RESOLVED/.test(e.message)) return 'martwa'; if (method === 'GET') return null; }
    };
    await Promise.all(Array.from({ length: 6 }, async () => { for (let z; (z = kol.pop());) { const s = await jedna(z); if (s) this.p('UPDATE zakladki SET stan=? WHERE id=?').run(s, z.id); if (s === 'martwa') martwe++; postep?.(++zrobione, l.length); } }));
    return { sprawdzone: l.length, martwe };
  }

  // ---- import i eksport ----
  importuj(drzewo, rodzic = null) {
    let n = 0, pominiete = 0;
    const idz = (el, f) => { for (const e of el) { if (e.dzieci) idz(e.dzieci, e.pasek ? PASEK : this.folder(e.nazwa || 'Bez nazwy', f)); else if (/^https?:/i.test(e.url || '')) { if (this.znajdz(e.url)) pominiete++; else { this.dodaj({ url: e.url, tytul: e.nazwa, folder: f, tagi: e.tagi, dodano: e.dodano, ikona: e.ikona }); n++; } } } };
    this.razem(() => idz(drzewo, rodzic));
    return { dodane: n, pominiete };
  }
  eksport() {
    const f = this.foldery(), e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const jedna = (z, w) => `${w}<DT><A HREF="${e(z.url)}" ADD_DATE="${Math.floor(z.dodano / 1000)}"${z.tagi.length ? ` TAGS="${e(z.tagi.join(','))}"` : ''}>${e(z.tytul)}</A>\n`;
    const drz = (rodzic, w) => f.filter((x) => x.rodzic === rodzic).map((x) => `${w}<DT><H3${x.id === PASEK ? ' PERSONAL_TOOLBAR_FOLDER="true"' : ''}>${e(x.nazwa)}</H3>\n${w}<DL><p>\n${drz(x.id, w + '    ')}${this.lista({ folder: x.id }).map((z) => jedna(z, w + '    ')).join('')}${w}</DL><p>\n`).join('');
    return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${drz(null, '    ')}${this.lista({ widok: 'luzne' }).map((z) => jedna(z, '    ')).join('')}</DL><p>\n`;
  }
}
function wiersz(z) { return z ? { ...z, tagi: z.tagi.split('|').filter(Boolean) } : null; }
function tekstTagow(t) { const c = [...new Set((t || []).map((x) => String(x).replace(/[|#,]/g, '').trim().toLowerCase().slice(0, 40)).filter(Boolean))]; return c.length ? `|${c.join('|')}|` : ''; }
function temat(dom, tekst, tresc = '') {
  const s = slowa(tekst), t = slowa(tresc.slice(0, 6000)); let naj = null, pkt = 3.5;
  for (const [nazwa, [hosty, sl]] of Object.entries(TEMATY)) {
    let p = hosty.split(' ').includes(dom) ? 10 : 0;
    for (const x of sl.split(' ')) { p += 2 * Math.min(2, s.filter((y) => y.startsWith(x)).length); p += 0.25 * Math.min(6, t.filter((y) => y.startsWith(x)).length); }
    if (p > pkt) { pkt = p; naj = nazwa; }
  }
  return naj;
}

// Plik HTML z dowolnej przeglądarki (format Netscape).
function zHtml(html) {
  const od = (t) => t.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, x) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" })[x]).trim();
  const kor = [], stos = [kor]; let czeka = null;
  for (const m of html.matchAll(/<H3([^>]*)>([\s\S]*?)<\/H3>|<A\s([^>]*)>([\s\S]*?)<\/A>|<(\/?)DL>/gi)) {
    if (m[2] !== undefined) { czeka = { nazwa: od(m[2]), dzieci: [], pasek: /PERSONAL_TOOLBAR_FOLDER="true"/i.test(m[1]) }; stos.at(-1).push(czeka); }
    else if (m[4] !== undefined) { const a = (n) => od(new RegExp(`${n}="([^"]*)"`, 'i').exec(m[3])?.[1] || ''); stos.at(-1).push({ url: a('HREF'), nazwa: od(m[4]), dodano: +a('ADD_DATE') * 1000 || undefined, tagi: a('TAGS').split(',').filter(Boolean) }); }
    else if (m[5]) { if (stos.length > 1) stos.pop(); } else if (czeka) { stos.push(czeka.dzieci); czeka = null; }
  }
  return kor;
}
// Plik „Bookmarks” z Chrome, Edge, Brave, Opery, Vivaldi.
function zChromium(json) {
  const n = (e) => (e.type === 'folder' ? { nazwa: e.name, dzieci: (e.children || []).map(n) } : { url: e.url, nazwa: e.name, dodano: Math.round(+e.date_added / 1000 - 11644473600000) || undefined });
  const r = JSON.parse(json).roots || {};
  return [{ nazwa: 'Pasek', pasek: true, dzieci: (r.bookmark_bar?.children || []).map(n) }, ...(r.other?.children || []).map(n), ...(r.synced?.children || []).map(n)];
}
function przegladarki() {
  const L = process.env.LOCALAPPDATA || '', R = process.env.APPDATA || '', K = path.join(os.homedir(), '.config');
  const m = process.platform === 'win32'
    ? { Chrome: `${L}/Google/Chrome/User Data`, Edge: `${L}/Microsoft/Edge/User Data`, Brave: `${L}/BraveSoftware/Brave-Browser/User Data`, Vivaldi: `${L}/Vivaldi/User Data`, Opera: `${R}/Opera Software/Opera Stable`, 'Opera GX': `${R}/Opera Software/Opera GX Stable` }
    : { Chrome: `${K}/google-chrome`, Chromium: `${K}/chromium`, Edge: `${K}/microsoft-edge`, Brave: `${K}/BraveSoftware/Brave-Browser`, Vivaldi: `${K}/vivaldi`, Opera: `${K}/opera` };
  const w = [];
  for (const [nazwa, f] of Object.entries(m)) {
    let prof = []; try { prof = fs.readdirSync(f).filter((x) => /^(Default|Profile \d+)$/.test(x)); } catch { continue; }
    for (const x of ['', ...prof]) { const p = path.join(f, x, 'Bookmarks'); if (fs.existsSync(p)) w.push({ nazwa: nazwa + (x && x !== 'Default' ? ` (${x})` : ''), plik: p }); }
  }
  return w;
}
module.exports = { Zakladki, zHtml, zChromium, przegladarki, klucz, PASEK };
