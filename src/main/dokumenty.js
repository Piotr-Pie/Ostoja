'use strict';
// Podgląd dokumentów w okienku nad stroną. Pliki leżą w folderze tymczasowym i znikają po zamknięciu programu.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { dialog, shell } = require('electron');
const { oznaki } = require('./skaner');
const TYPY = {
  pdf: 'pdf', docx: 'word', dotx: 'word', docm: 'word', xlsx: 'arkusz', xlsm: 'arkusz', xlsb: 'arkusz', xls: 'arkusz', ods: 'arkusz', csv: 'arkusz', tsv: 'arkusz', pptx: 'prezentacja', ppsx: 'prezentacja', pptm: 'prezentacja',
  doc: 'stary', ppt: 'stary', pps: 'stary', rtf: 'stary', odt: 'stary', odp: 'stary', txt: 'tekst', md: 'tekst', log: 'tekst',
};
const MIME = { 'application/pdf': 'pdf', 'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.ms-excel': 'xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/vnd.ms-powerpoint': 'ppt', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx', 'application/vnd.oasis.opendocument.text': 'odt', 'application/vnd.oasis.opendocument.spreadsheet': 'ods', 'application/rtf': 'rtf', 'text/csv': 'csv' };
const NAJWIEKSZY = 200 * 1024 * 1024;

class Dokumenty {
  constructor(prog) { this.prog = prog; this.mapa = new Map(); this.nr = 0; this.wprost = new Set(); this.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ostoja-dok-')); }
  rodzaj(nazwa, mime) { const e = path.extname(nazwa).slice(1).toLowerCase(); return TYPY[e] ? { ext: e, typ: TYPY[e] } : MIME[mime] ? { ext: MIME[mime], typ: TYPY[MIME[mime]] } : null; }
  nowy(okno, d) { const x = { id: String(++this.nr), okno, prywatne: !!okno?.prywatne, postep: 0, ...d }; x.plik ||= path.join(this.folder, `${x.id}.${x.ext}`); this.mapa.set(x.id, x); return x; }
  wez(id) { return this.mapa.get(String(id)); }

  // Zwraca true, gdy zamiast pobierania pokażemy podgląd.
  przyjmij(item, karta, nazwa) {
    const url = item.getURL();
    if (this.wprost.delete(url) || !karta || !this.prog.dane.ustawienia.podglad) return false;
    const r = this.rodzaj(nazwa, item.getMimeType()); if (!r || item.getTotalBytes() > NAJWIEKSZY) return false;
    const d = this.nowy(karta.okno, { nazwa: path.extname(nazwa) ? nazwa : `${nazwa}.${r.ext}`, ...r, url: /^https?:/.test(url) ? url : '', skad: karta.url });
    item.setSavePath(d.plik);
    item.on('updated', () => { d.postep = item.getTotalBytes() ? item.getReceivedBytes() / item.getTotalBytes() : 0; });
    item.once('done', async (_, s) => { if (s !== 'completed') { d.blad = 'Nie udało się wczytać dokumentu. Sprawdź połączenie i spróbuj jeszcze raz.'; return; } d.rozmiar = item.getReceivedBytes(); d.uwaga = await oznaki(d.plik, d.nazwa).catch(() => null); d.gotowy = true; });
    // Karta otwarta tylko po to, żeby pobrać plik, zostałaby pusta.
    const pusta = !karta.wc.getURL() && karta.okno.karty.length > 1;
    karta.okno.pokazPodglad(`ostoja://dokument/?id=${d.id}`);
    if (pusta) setImmediate(() => karta.zamknij());
    return true;
  }
  otworzPlik(okno, plik, nazwa = path.basename(plik)) {
    const r = this.rodzaj(nazwa); if (!r) return false;
    const d = this.nowy(okno, { nazwa, ...r, url: '', gotowy: true, zDysku: plik }); fs.copyFileSync(plik, d.plik); d.rozmiar = fs.statSync(d.plik).size;
    okno.pokazPodglad(`ostoja://dokument/?id=${d.id}`); return true;
  }
  wybierz(okno) { const w = dialog.showOpenDialogSync(okno.win, { properties: ['openFile'], filters: [{ name: 'Dokumenty', extensions: Object.keys(TYPY) }] }); if (w) this.otworzPlik(okno, w[0]); }
  opis(d) { return { id: d.id, nazwa: d.nazwa, ext: d.ext, typ: d.typ, postep: d.postep, gotowy: !!d.gotowy, blad: d.blad, uwaga: d.uwaga, rozmiar: d.rozmiar, publiczny: !!d.url && !d.prywatne && /^https?:\/\/[^/]*\.[a-z]{2,}(:\d+)?\//i.test(d.url), chmura: this.prog.chmura.stan() }; }
  // Zapis do folderu pobranych; dane = zmieniona wersja z edytora albo tłumacza.
  async zapisz(d, okno, { dane, nazwa } = {}) { return this.prog.pobieranie.gotowyPlik({ zrodlo: dane ? Buffer.from(dane) : d.plik, nazwa: nazwa || d.nazwa, url: d.url, prywatne: d.prywatne, okno }); }
  async wProgramie(d, okno) { const p = await this.zapisz(d, okno); if (p?.stan === 'gotowe') { const b = await shell.openPath(p.plik); if (b) throw new Error('Windows nie ma programu do tego pliku.'); } }
  sprzataj() { const uzywane = new Set(this.prog.okna.flatMap((o) => [...o.karty, o.podglad].filter(Boolean).map((k) => /^ostoja:\/\/dokument\/\?id=(\d+)/.exec(k.url)?.[1]))); for (const [id, d] of this.mapa) if (d.gotowy && !uzywane.has(id)) { fs.rmSync(d.plik, { force: true }); this.mapa.delete(id); } }
  koniec() { fs.rmSync(this.folder, { recursive: true, force: true }); }
}
module.exports = { Dokumenty, TYPY };
