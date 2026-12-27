'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { parse } = require('tldts');
const { Zakladki, PASEK } = require('./zakladki');

const WYSZUKIWARKI = {
  duckduckgo: { nazwa: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  google: { nazwa: 'Google', url: 'https://www.google.com/search?q=' },
  startpage: { nazwa: 'Startpage', url: 'https://www.startpage.com/do/search?q=' },
  brave: { nazwa: 'Brave Search', url: 'https://search.brave.com/search?q=' },
};
const DOMYSLNE = {
  wyszukiwarka: 'duckduckgo', https: true, przywracaj: true,
  reklamy: true, reklamyYT: true, okienka: true, ciasteczka: false, // przełączniki blokowania
  kontakty: true, wyciek: true, czytanie: true, podglad: true, tlumacz: true, tlumaczNa: 'pl', bezTlumaczenia: ['pl'],
  skorka: 'system', wlasnaSkorka: { tlo: '#f3efe6', pasek: '#e2d9c6', akcent: '#8a4b1f', rog: 12, tapeta: false }, animacje: 'pelne', pasekZakladek: false, pasekNarzedzi: true,
  uspienie: 'normalnie', pobieranie: { limit: 0, polaczen: 6, naraz: 3, pytaj: false, sortuj: false, folder: '' },
  bezReklamOff: [], // hosty, na których użytkownik wyłączył blokowanie
  eq: { wlaczony: false, przedwzmacniacz: 0, auto: true, limiter: true, pasma: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preset: 'Płasko', wlasne: {}, efekty: { szerokosc: 0, bas: 0, przestrzen: 0, sluchawki: false, rownaj: false } },
};
const YT = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/;

function zapiszAtomowo(plik, dane) {
  fs.writeFileSync(plik + '.tmp', JSON.stringify(dane));
  fs.renameSync(plik + '.tmp', plik);
}
function czytaj(plik, domyslne) {
  try { return JSON.parse(fs.readFileSync(plik, 'utf8')); } catch { return domyslne; }
}

class Dane {
  constructor(folder) {
    fs.mkdirSync(folder, { recursive: true });
    this.p = (n) => path.join(folder, n);
    const u = czytaj(this.p('ustawienia.json'), {});
    this.ustawienia = { ...structuredClone(DOMYSLNE), ...u, eq: { ...structuredClone(DOMYSLNE.eq), ...u.eq, efekty: { ...DOMYSLNE.eq.efekty, ...u.eq?.efekty } }, pobieranie: { ...DOMYSLNE.pobieranie, ...u.pobieranie } };
    this.zakladki = new Zakladki(this.p('zakladki.db'));
    this.sesja = czytaj(this.p('sesja.json'), []);
    this.baza = new DatabaseSync(this.p('historia.db'));
    this.baza.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS historia(url TEXT PRIMARY KEY, tytul TEXT, host TEXT, ile INTEGER, czas INTEGER);
      CREATE INDEX IF NOT EXISTS czas ON historia(czas DESC);`);
    this.z = {
      wizyta: this.baza.prepare('INSERT INTO historia VALUES(?,?,?,1,?) ON CONFLICT(url) DO UPDATE SET ile=ile+1, czas=excluded.czas'),
      tytul: this.baza.prepare('UPDATE historia SET tytul=? WHERE url=?'),
      szukaj: this.baza.prepare("SELECT url,tytul,host,ile,czas FROM historia WHERE url LIKE ? ESCAPE '\\' OR tytul LIKE ? ESCAPE '\\' ORDER BY czas DESC LIMIT ?"),
      podpowiedzi: this.baza.prepare("SELECT url,tytul,host,ile FROM historia WHERE url LIKE ? ESCAPE '\\' OR tytul LIKE ? ESCAPE '\\' ORDER BY (host LIKE ? ESCAPE '\\') DESC, ile DESC, czas DESC LIMIT 6"),
      czeste: this.baza.prepare('SELECT host, SUM(ile) AS ile, MAX(czas) AS czas FROM historia GROUP BY host ORDER BY ile DESC, czas DESC LIMIT 8'),
      usun: this.baza.prepare('DELETE FROM historia WHERE url=?'),
    };
  }

  ustaw(zmiany) { Object.assign(this.ustawienia, zmiany); this.zapiszUstawienia(); }
  zapiszUstawienia() { zapiszAtomowo(this.p('ustawienia.json'), this.ustawienia); }
  zapiszSesje(okna) { zapiszAtomowo(this.p('sesja.json'), okna); }

  wizyta(url, tytul) { this.z.wizyta.run(url, tytul || '', new URL(url).host, Date.now()); }
  tytul(url, tytul) { this.z.tytul.run(tytul, url); }
  historia(szukane = '', ile = 300) { const w = wzor(szukane); return this.z.szukaj.all(w, w, ile); }
  podpowiedzi(t) {
    const w = wzor(t);
    const zak = this.zakladki.szukaj(t, 3).slice(0, 3).map((z) => ({ url: z.url, tytul: z.tytul, zakladka: true }));
    const byly = new Set(zak.map((z) => z.url));
    return [...zak, ...this.z.podpowiedzi.all(w, w, w).filter((h) => !byly.has(h.url))].slice(0, 6);
  }
  czeste() { return this.z.czeste.all(); }
  usunZHistorii(url) { this.z.usun.run(url); }
  wyczyscHistorie() { this.baza.exec('DELETE FROM historia'); }

  czyZakladka(url) { return !!this.zakladki.znajdz(url); }
  // Hosty z historii, na które nikt nie wchodził od podanego czasu.
  dawneHosty(ms) { return this.baza.prepare('SELECT host FROM historia GROUP BY host HAVING MAX(czas)<?').all(Date.now() - ms).map((x) => x.host); }
  sprzataj() { this.baza.prepare('DELETE FROM historia WHERE czas<?').run(Date.now() - 365 * 864e5); for (const b of [this.baza, this.zakladki.baza]) b.exec('PRAGMA optimize; PRAGMA wal_checkpoint(TRUNCATE);'); }

  bezReklam(host) { const u = this.ustawienia; return u.bezReklamOff.includes(host) || !(YT.test(host) ? u.reklamyYT : u.reklamy); }

  // Tekst z paska adresu: adres albo wyszukiwanie.
  naAdres(tekst) {
    const t = tekst.trim();
    if (/^(https?|ostoja):\/\//i.test(t)) return t;
    const host = t.split(/[/?#]/)[0];
    const nazwa = /^[^\s@]+$/.test(host) && !/\s/.test(t) &&
      (/^localhost(:\d+)?$/i.test(host) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(host) || (host.includes('.') && (parse('http://' + host).isIcann || /\.(local|lan|home|internal|test)(:\d+)?$/i.test(host))));
    if (nazwa) { try { return new URL('http://' + t).href; } catch { /* szukamy */ } }
    return this.szukaj(t);
  }
  szukaj(t) { return (WYSZUKIWARKI[this.ustawienia.wyszukiwarka] || WYSZUKIWARKI.duckduckgo).url + encodeURIComponent(t); }
}
const wzor = (t) => '%' + t.replace(/[\\%_]/g, '\\$&') + '%';

module.exports = { Dane, WYSZUKIWARKI, YT, PASEK };
