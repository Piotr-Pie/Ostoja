'use strict';
const { DatabaseSync } = require('node:sqlite');
const H = 3600e3, D = 24 * H;
const DNI = { niedziel: 0, 'poniedział': 1, poniedzial: 1, wtor: 2, 'środ': 3, srod: 3, czwart: 4, 'piąt': 5, piat: 5, sobot: 6 };
const LICZBY = { 'pół': 0.5, pol: 0.5, jedna: 1, 'jedną': 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, 'pięć': 5, piec: 5, 'sześć': 6, 'dziesięć': 10, 'piętnaście': 15, 'dwadzieścia': 20, 'trzydzieści': 30 };

// „obejrzyj za 2 godziny”, „jutro o 9 zapłacić !”, „codziennie o 8 #praca”, „notatka z tej strony”
function rozumiej(tekst, teraz = Date.now()) {
  let t = ` ${String(tekst).trim()} `, termin = null, godz = null, powtarzaj = '', priorytet = 0, lista = '', akcja = null;
  const wez = (r, f) => { const m = r.exec(t); if (m && f(m) !== false) { t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); return true; } return false; };
  const dzis = new Date(teraz), dzien = (n) => { const d = new Date(dzis); d.setDate(d.getDate() + n); d.setHours(9, 0, 0, 0); return d; };
  wez(/\s#([\p{L}\d_-]+)/u, (m) => { lista = m[1]; });
  wez(/\s(!{1,2}|pilne|ważne|wazne)(?=\s)/i, () => { priorytet = 2; });
  wez(/\s(codziennie|co dzień|co tydzień|co tydzien|co miesiąc|co miesiac|w dni robocze)(?=\s)/i, (m) => { const x = m[1].toLowerCase(); powtarzaj = /robocze/.test(x) ? 'robocze' : /dzie|dzień/.test(x) && !/ty/.test(x) ? 'dzien' : /ty/.test(x) ? 'tydzien' : 'miesiac'; });
  wez(/\sza\s+(?:(\d+(?:[.,]\d+)?)|(pół|pol|jedną|jedna|dwa|dwie|trzy|cztery|pięć|piec|sześć|dziesięć|piętnaście|dwadzieścia|trzydzieści))?\s*(min\S*|godz\S*|h|dni|dzień|dzien|tydzień|tydzien|tygodni\S*|miesiąc\S*|miesiac\S*|miesięcy)(?=\s)/i, (m) => {
    const n = m[1] ? parseFloat(m[1].replace(',', '.')) : m[2] ? LICZBY[m[2].toLowerCase()] : 1, j = m[3].toLowerCase();
    if (/^mi[eę]?s|^miesi/.test(j)) { const d = dzien(0); d.setMonth(d.getMonth() + n); termin = d.getTime(); godz = 'domyslna'; } else if (/^min/.test(j)) termin = teraz + n * 60e3; else if (/^(godz|h)/.test(j)) termin = teraz + n * H;
    else { termin = dzien(n * (/^ty/.test(j) ? 7 : 1)).getTime(); godz = 'domyslna'; }
  });
  const ust = (d) => { if (termin === null) { termin = d.getTime(); godz = 'domyslna'; } };
  if (termin === null) {
    wez(/\s(dziś|dzis|dzisiaj)(?=\s)/i, () => ust(dzien(0))) || wez(/\spojutrze(?=\s)/i, () => ust(dzien(2))) || wez(/\sjutro(?=\s)/i, () => ust(dzien(1))) || wez(/\s(w\s+weekend)(?=\s)/i, () => ust(dzien((6 - dzis.getDay() + 7) % 7 || 7)))
    || wez(/\s(?:we?\s+)?(niedziel|poniedzia[łl]|wtor|[śs]rod|czwart|pi[ąa]t|sobot)\p{L}*(?=\s)/iu, (m) => { const n = DNI[m[1].toLowerCase()]; ust(dzien((n - dzis.getDay() + 7) % 7 || 7)); })
    || wez(/\s(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?(?=\s)/, (m) => { const d = new Date(+m[3] || dzis.getFullYear(), m[2] - 1, +m[1], 9); if (+m[2] > 12 || +m[1] > 31) return false; if (!m[3] && d.getTime() < teraz - D) d.setFullYear(d.getFullYear() + 1); ust(d); });
  }
  const oGodz = (g, m) => { if (g > 23 || m > 59) return false; const d = termin === null ? new Date(dzis) : new Date(termin), bez = termin === null; d.setHours(g, m, 0, 0); if (bez && d.getTime() <= teraz) d.setDate(d.getDate() + 1); termin = d.getTime(); godz = 'jest'; };
  if (termin === null || godz === 'domyslna') wez(/\s(?:o|na|przed)\s+(\d{1,2})(?:[:.](\d{2}))?(?=\s)/i, (m) => oGodz(+m[1], +(m[2] || 0))) || wez(/\s(\d{1,2}):(\d{2})(?=\s)/, (m) => oGodz(+m[1], +m[2])) || wez(/\s(rano|wieczorem|w południe|w poludnie|po południu|po poludniu)(?=\s)/i, (m) => { const x = m[1].toLowerCase(); oGodz(x === 'rano' ? 8 : /wiecz/.test(x) ? 19 : /^w /.test(x) ? 12 : 15, 0); });
  if (powtarzaj && termin === null) termin = dzien(dzis.getHours() < 9 ? 0 : 1).getTime();
  if (godz === 'domyslna' && termin <= teraz) termin = teraz + H; // „dziś” po dziewiątej
  if (/notatk\S*[^.]{0,20}(z|ze) (tej )?(stron|artyku)/i.test(t)) akcja = 'notatka';
  else if (/(punkt|streszcz|podsumuj|podsumowanie|najważniejsz|najwazniejsz)/i.test(t) && /(stron|artyku|teg|z tej|mi )/i.test(t)) akcja = 'punkty';
  return { tytul: t.replace(/\s+/g, ' ').trim() || 'Zadanie', termin, powtarzaj, priorytet, lista, akcja };
}
function nastepny(termin, powtarzaj, teraz = Date.now()) {
  const d = new Date(termin);
  do { if (powtarzaj === 'miesiac') { const dz = d.getDate(); d.setMonth(d.getMonth() + 1); if (d.getDate() !== dz) d.setDate(0); } else d.setDate(d.getDate() + (powtarzaj === 'tydzien' ? 7 : 1)); } while (d.getTime() <= teraz || (powtarzaj === 'robocze' && [0, 6].includes(d.getDay())));
  return d.getTime();
}

class Zadania {
  constructor(plik) {
    this.baza = new DatabaseSync(plik);
    this.baza.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS zadania(id INTEGER PRIMARY KEY, tytul TEXT, notatka TEXT DEFAULT '', url TEXT, strona TEXT, termin INTEGER, powtarzaj TEXT DEFAULT '', priorytet INTEGER DEFAULT 0, lista TEXT DEFAULT '', kroki TEXT DEFAULT '[]', utworzono INTEGER, zrobiono INTEGER, przypomniano INTEGER);
      CREATE TABLE IF NOT EXISTS notatki(id INTEGER PRIMARY KEY, tytul TEXT, tresc TEXT, url TEXT, utworzono INTEGER, zmieniono INTEGER);`);
  }
  wez(id) { return czytaj(this.baza.prepare('SELECT * FROM zadania WHERE id=?').get(id)); }
  dodaj({ tytul, notatka = '', url = null, strona = null, termin = null, powtarzaj = '', priorytet = 0, lista = '', kroki = [] }) {
    return Number(this.baza.prepare('INSERT INTO zadania(tytul,notatka,url,strona,termin,powtarzaj,priorytet,lista,kroki,utworzono) VALUES(?,?,?,?,?,?,?,?,?,?)').run(String(tytul).slice(0, 500), notatka, url, strona, termin, powtarzaj, priorytet, lista, JSON.stringify(kroki), Date.now()).lastInsertRowid);
  }
  zmien(id, z) {
    const s = this.wez(id); if (!s) return; const n = { ...s, ...z };
    this.baza.prepare('UPDATE zadania SET tytul=?,notatka=?,termin=?,powtarzaj=?,priorytet=?,lista=?,kroki=?,przypomniano=? WHERE id=?').run(String(n.tytul).slice(0, 500), String(n.notatka).slice(0, 20000), n.termin ?? null, n.powtarzaj || '', +n.priorytet || 0, String(n.lista || '').slice(0, 40), JSON.stringify((n.kroki || []).slice(0, 200)), n.termin === s.termin ? s.przypomniano : null, id);
  }
  // Zadanie cykliczne po odhaczeniu przechodzi na następny termin.
  zrobione(id, tak = true) {
    const z = this.wez(id); if (!z) return;
    if (tak && z.powtarzaj) { this.zmien(id, { termin: nastepny(z.termin || Date.now(), z.powtarzaj), kroki: z.kroki.map((k) => ({ ...k, ok: false })) }); this.dodajZrobione(z); } else this.baza.prepare('UPDATE zadania SET zrobiono=? WHERE id=?').run(tak ? Date.now() : null, id);
  }
  dodajZrobione(z) { const id = this.dodaj({ ...z, powtarzaj: '' }); this.baza.prepare('UPDATE zadania SET zrobiono=? WHERE id=?').run(Date.now(), id); }
  usun(id) { this.baza.prepare('DELETE FROM zadania WHERE id=?').run(id); }
  odloz(id, ms) { this.zmien(id, { termin: Date.now() + ms }); }
  otwarte() { return this.baza.prepare('SELECT * FROM zadania WHERE zrobiono IS NULL ORDER BY termin IS NULL, termin, priorytet DESC, id').all().map(czytaj); }
  gotowe() { return this.baza.prepare('SELECT * FROM zadania WHERE zrobiono IS NOT NULL ORDER BY zrobiono DESC LIMIT 200').all().map(czytaj); }
  // Zadania, o których trzeba teraz przypomnieć; każde tylko raz na termin.
  doPrzypomnienia(teraz = Date.now()) {
    const w = this.baza.prepare('SELECT * FROM zadania WHERE zrobiono IS NULL AND termin<=? AND przypomniano IS NULL').all(teraz).map(czytaj);
    for (const z of w) this.baza.prepare('UPDATE zadania SET przypomniano=? WHERE id=?').run(teraz, z.id);
    return w;
  }
  zalegle(teraz = Date.now()) { return this.baza.prepare('SELECT COUNT(*) AS n FROM zadania WHERE zrobiono IS NULL AND termin<=?').get(teraz).n; }
  notatki() { return this.baza.prepare('SELECT * FROM notatki ORDER BY zmieniono DESC').all().map((x) => ({ ...x })); }
  notatka({ id, tytul, tresc, url = null }) {
    if (id) { this.baza.prepare('UPDATE notatki SET tytul=?,tresc=?,zmieniono=? WHERE id=?').run(String(tytul).slice(0, 300), String(tresc).slice(0, 200000), Date.now(), id); return id; }
    return Number(this.baza.prepare('INSERT INTO notatki(tytul,tresc,url,utworzono,zmieniono) VALUES(?,?,?,?,?)').run(String(tytul).slice(0, 300), tresc, url, Date.now(), Date.now()).lastInsertRowid);
  }
  usunNotatke(id) { this.baza.prepare('DELETE FROM notatki WHERE id=?').run(id); }
}
const czytaj = (z) => (z ? { ...z, kroki: JSON.parse(z.kroki || '[]') } : null);
module.exports = { Zadania, rozumiej, nastepny };
