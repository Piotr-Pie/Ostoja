'use strict';
const path = require('node:path'), fs = require('node:fs'), crypto = require('node:crypto');
const { app, shell, dialog, clipboard, session } = require('electron');
const { Segmenty, Limit, zbadaj } = require('./segmenty');
const { skanuj } = require('./skaner');

const RYZYKOWNE = new Set(['exe', 'msi', 'msix', 'appx', 'scr', 'com', 'pif', 'bat', 'cmd', 'ps1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'hta', 'lnk', 'reg', 'jar', 'iso', 'img', 'vhd', 'dll', 'cpl', 'apk', 'deb', 'rpm', 'sh', 'appimage', 'run', 'docm', 'xlsm', 'pptm', 'url', 'chm', 'gadget', 'inf']);
const RODZAJE = {
  Dokumenty: 'pdf doc docx docm odt rtf txt xls xlsx xlsm ods csv ppt pptx pptm odp epub mobi md',
  Obrazy: 'jpg jpeg png gif webp avif svg bmp tif tiff heic raw psd ico', Filmy: 'mp4 mkv webm avi mov wmv m4v mpg mpeg ts',
  Muzyka: 'mp3 flac wav ogg opus m4a aac wma mid', Archiwa: 'zip rar 7z tar gz xz bz2 zst iso img', Programy: 'exe msi msix appx apk deb rpm appimage dmg jar bat cmd ps1 sh', Modele3D: 'stl 3mf obj step stp gcode blend fbx glb gltf',
};
const rodzaj = (n) => { const e = path.extname(n).slice(1).toLowerCase(); return Object.keys(RODZAJE).find((r) => RODZAJE[r].split(' ').includes(e)) || 'Inne'; };
const TRWA = new Set(['trwa', 'kolejka', 'pauza', 'przerwane', 'pytanie', 'skan']);

class Pobieranie {
  constructor(prog) {
    this.prog = prog; this.limit = new Limit(); this.adresy = new Set();
    this.plikStanu = path.join(app.getPath('userData'), 'pobrane.json');
    try { this.lista = JSON.parse(fs.readFileSync(this.plikStanu, 'utf8')); } catch { this.lista = []; }
    this.nr = this.lista.reduce((a, p) => Math.max(a, p.id), 0);
    for (const p of this.lista) {
      if (!TRWA.has(p.stan)) continue;
      if (p.segmenty && fs.existsSync(p.tymczasowy)) p.stan = p.zgoda ? 'pauza' : 'pytanie';
      else { fs.rmSync(p.tymczasowy, { force: true }); p.stan = 'blad'; p.blad = 'Przerwane zamknięciem programu'; p.mam = 0; }
    }
    this.limit.ile = this.ust().limit * 1024;
    setInterval(() => this.zmierz(), 500).unref();
  }
  ust() { return this.prog.dane.ustawienia.pobieranie; }
  ustaw(z) {
    const u = { ...this.ust() };
    if (Number.isFinite(z.limit) && z.limit >= 0) u.limit = Math.round(z.limit);
    if (Number.isInteger(z.polaczen) && z.polaczen >= 1 && z.polaczen <= 16) u.polaczen = z.polaczen;
    if (Number.isInteger(z.naraz) && z.naraz >= 1 && z.naraz <= 10) u.naraz = z.naraz;
    for (const k of ['pytaj', 'sortuj']) if (typeof z[k] === 'boolean') u[k] = z[k];
    this.prog.dane.ustaw({ pobieranie: u }); this.limit.ile = u.limit * 1024; this.limit.wolne = 0; this.pchnij();
  }
  folderDocelowy() { return this.folder || this.ust().folder || app.getPath('downloads'); }
  wybierzFolder(win) {
    const w = dialog.showOpenDialogSync(win, { defaultPath: this.folderDocelowy(), properties: ['openDirectory', 'createDirectory'] });
    if (w) this.prog.dane.ustaw({ pobieranie: { ...this.ust(), folder: w[0] } });
  }

  // Każde pobranie zaczyna się w silniku Chromium; duże pliki przejmujemy na kilka połączeń.
  nowe(e, item, karta, ses) {
    const url = item.getURL(), zSieci = /^https?:/.test(url);
    if (item.getURLChain().some((u) => this.prog.ochrona.sprawdz(u).poziom === 'grozna')) {
      e.preventDefault();
      (karta?.okno || this.prog.okna[0])?.doUi('komunikat', 'Zatrzymano pobieranie z niebezpiecznej strony');
      return;
    }
    const nazwa = czystaNazwa(item.getFilename());
    if (this.prog.dokumenty.przyjmij(item, karta, nazwa)) return;
    let folder = this.folderDocelowy();
    if (this.ust().sortuj) folder = path.join(folder, rodzaj(nazwa));
    fs.mkdirSync(folder, { recursive: true });
    let plik = wolnaNazwa(folder, nazwa, this.lista);
    if (this.ust().pytaj && !process.env.OSTOJA_TEST) {
      const w = dialog.showSaveDialogSync(karta?.okno.win, { defaultPath: plik });
      if (!w) return e.preventDefault();
      plik = w;
    }
    const ryzyko = RYZYKOWNE.has(path.extname(plik).slice(1).toLowerCase());
    let host = ''; try { host = new URL(karta?.url && !zSieci ? karta.url : url).host; } catch { /* zostaje puste */ }
    const p = { id: ++this.nr, url: zSieci ? url : '', skad: /^https?:/.test(karta?.url || '') ? karta.url : '', nazwa: path.basename(plik), plik, tymczasowy: plik + '.pobieranie', rodzaj: rodzaj(plik), host, ryzyko, zgoda: !ryzyko, stan: ryzyko ? 'pytanie' : 'kolejka', mam: 0, calosc: item.getTotalBytes(), dodano: Date.now() };
    ukryte(p, { item, ses, prywatne: !!karta?.okno.prywatne || ses !== this.prog.sesjaStron });
    item.setSavePath(p.tymczasowy);
    item.pause();
    this.lista.unshift(p);
    item.on('updated', () => { p.mam = item.getReceivedBytes(); p.calosc = item.getTotalBytes(); if (p.stan === 'trwa' && item.isPaused() === false && item.getState() === 'interrupted') { p.stan = 'przerwane'; this.zmiana(); } });
    item.once('done', (_, s) => {
      if (p.item !== item) return; // przejęte przez kilka połączeń
      p.item = null; p.mam = item.getReceivedBytes();
      if (s === 'completed') { if (p.zgoda) this.gotowe(p); else p.pobrany = true; }
      else if (p.stan !== 'anulowane') { p.stan = 'blad'; p.blad = 'Połączenie przerwane'; }
      this.zmiana(); this.pchnij();
    });
    karta?.okno.pokazPobieranie(ryzyko);
    this.pchnij(); this.zmiana();
  }

  // Plik już gotowy na dysku (podgląd dokumentu, zapis strony do PDF) albo w pamięci.
  async gotowyPlik({ zrodlo, nazwa, url = '', prywatne = false, okno }) {
    let folder = this.folderDocelowy(); nazwa = czystaNazwa(nazwa); if (this.ust().sortuj) folder = path.join(folder, rodzaj(nazwa));
    fs.mkdirSync(folder, { recursive: true });
    const plik = wolnaNazwa(folder, nazwa, this.lista), ryzyko = RYZYKOWNE.has(path.extname(plik).slice(1).toLowerCase()); let host = ''; try { host = new URL(url).host; } catch { /* bez adresu */ }
    const p = { id: ++this.nr, url, skad: '', nazwa: path.basename(plik), plik, tymczasowy: plik + '.pobieranie', rodzaj: rodzaj(plik), host, ryzyko, zgoda: true, stan: 'skan', mam: 0, calosc: 0, dodano: Date.now() };
    ukryte(p, { prywatne }); this.lista.unshift(p);
    if (Buffer.isBuffer(zrodlo)) await fs.promises.writeFile(p.tymczasowy, zrodlo); else await fs.promises.copyFile(zrodlo, p.tymczasowy);
    p.mam = p.calosc = fs.statSync(p.tymczasowy).size; await this.gotowe(p);
    okno?.doUi('komunikat', p.stan === 'gotowe' ? `Zapisano „${p.nazwa}” w folderze Pobrane` : 'Nie udało się zapisać pliku'); return p;
  }

  pchnij() {
    let wolne = this.ust().naraz - this.lista.filter((p) => p.stan === 'trwa').length;
    for (const p of [...this.lista].reverse()) { if (wolne <= 0) break; if (p.stan === 'kolejka') { wolne--; this.ruszaj(p); } }
  }
  async ruszaj(p) {
    p.stan = 'trwa'; p.blad = null; p.predkosc = 0;
    try {
      if (p.segmenty) return await this.segmentami(p);
      if (p.item && p.url && !p.item.getReceivedBytes?.() || p.item && p.calosc > 1048576 && p.url) {
        const w = p.calosc && p.calosc < 1048576 ? null : await this.badanie(p);
        if (p.stan !== 'trwa' || !p.item) return;
        if (w) {
          const stary = p.item; p.item = null; stary.cancel(); await new Promise((r) => setTimeout(r, 50));
          fs.rmSync(p.tymczasowy, { force: true });
          Object.assign(p, { calosc: w.calosc, znacznik: w.znacznik, segmenty: [], mam: 0 });
          return await this.segmentami(p);
        }
      }
      p.item?.resume();
    } catch (e) { p.stan = 'blad'; p.blad = e.message; this.zmiana(); this.pchnij(); }
  }
  naglowki(p) { return p.skad ? { Referer: p.skad } : {}; }
  pobierz(p) { const ses = p.ses || this.prog.sesjaStron; return (u, o) => ses.fetch(u, { ...o, credentials: 'include' }); }
  async badanie(p) { this.adresy.add(p.url); try { return await zbadaj(this.pobierz(p), p.url, this.naglowki(p), p.calosc); } catch { return null; } }
  async segmentami(p) {
    if (this.prog.ochrona.sprawdz(p.url).poziom === 'grozna') throw new Error('Adres trafił na listę niebezpiecznych');
    this.adresy.add(p.url);
    if (p.segmenty.length && !fs.existsSync(p.tymczasowy)) p.segmenty = [];
    const s = new Segmenty({ pobierz: this.pobierz(p), url: p.url, naglowki: this.naglowki(p), plik: p.tymczasowy, calosc: p.calosc, znacznik: p.znacznik, segmenty: p.segmenty, polaczen: this.ust().polaczen, limit: this.limit });
    ukryte(p, { silnik: s });
    try {
      await s.start();
      p.mam = p.calosc; p.segmenty = null; p.silnik = null; await this.gotowe(p);
    } catch (e) {
      if (p.stan === 'anulowane') fs.rmSync(p.tymczasowy, { force: true });
      else { p.segmenty = s.stan(); p.mam = s.mam; if (!s.przerwane) { p.stan = 'blad'; p.blad = e.message; if (/zmienił/.test(e.message)) p.segmenty = null; } }
    } finally { p.silnik = null; this.zmiana(); this.pchnij(); }
  }
  async gotowe(p) {
    p.stan = 'skan'; p.mam = p.calosc || p.mam; this.zmiana();
    const w = await skanuj(p.tymczasowy, p.nazwa).catch(() => ({ av: 'brak' }));
    if (p.stan !== 'skan') return;
    p.skan = w.av; p.uwaga = w.uwaga;
    if (w.av === 'wirus') { fs.rmSync(p.tymczasowy, { force: true }); p.stan = 'wirus'; this.zmiana(); this.pchnij(); return; }
    if (!fs.existsSync(p.tymczasowy)) { p.stan = 'wirus'; this.zmiana(); this.pchnij(); return; } // antywirus usunął go sam
    this.zapiszNaMiejsce(p); this.zmiana(); this.pchnij();
  }
  zapiszNaMiejsce(p) {
    try {
      if (fs.existsSync(p.plik)) { p.plik = wolnaNazwa(path.dirname(p.plik), path.basename(p.plik), this.lista); p.nazwa = path.basename(p.plik); }
      fs.renameSync(p.tymczasowy, p.plik);
      // Znacznik „z internetu”: dzięki niemu Windows SmartScreen i Office sprawdzają ten plik.
      if (process.platform === 'win32') try { fs.writeFileSync(p.plik + ':Zone.Identifier', `[ZoneTransfer]\r\nZoneId=3\r\n${p.prywatne || !p.url ? '' : `HostUrl=${p.url}\r\n`}`); } catch { /* dysk bez NTFS */ }
      p.stan = 'gotowe'; p.koniec = Date.now(); p.mam = p.calosc = fs.statSync(p.plik).size;
    } catch (e) { p.stan = 'blad'; p.blad = 'Nie udało się zapisać pliku: ' + e.code; }
  }

  zmierz() {
    let ruch = false;
    for (const p of this.lista) {
      if (p.stan !== 'trwa') { if (p.predkosc) p.predkosc = 0; continue; }
      ruch = true;
      if (p.silnik) p.mam = p.silnik.mam;
      const t = performance.now(), o = p.ost || { t, mam: p.mam };
      const v = t > o.t ? ((p.mam - o.mam) / (t - o.t)) * 1000 : 0;
      p.predkosc = p.predkosc ? p.predkosc * 0.7 + v * 0.3 : v;
      ukryte(p, { ost: { t, mam: p.mam } });
    }
    if (ruch) { this.prog.odswiezWszystkie(); if (!this.zapisano || Date.now() - this.zapisano > 2000) this.zapisz(); }
  }
  zapisz() {
    this.zapisano = Date.now();
    const l = this.lista.filter((p) => !p.prywatne).slice(0, 500).map((p) => ({ ...p, predkosc: 0, segmenty: p.silnik ? p.silnik.stan() : p.segmenty }));
    try { fs.writeFileSync(this.plikStanu + '.tmp', JSON.stringify(l)); fs.renameSync(this.plikStanu + '.tmp', this.plikStanu); } catch (e) { console.error('pobrane', e.message); }
  }
  zmiana() { this.zapisz(); this.prog.odswiezWszystkie(); }
  aktywne() { return this.lista.filter((p) => p.stan === 'trwa' || p.stan === 'kolejka').length; }
  posprzataj() {
    for (const p of this.lista) {
      if (p.silnik) { p.segmenty = p.silnik.stan(); p.silnik.przerwij(); p.silnik = null; }
      if ((p.prywatne && p.stan !== 'gotowe') || (p.stan === 'pytanie' && !p.segmenty)) { try { p.item?.cancel(); } catch { /* już zamknięte */ } fs.rmSync(p.tymczasowy, { force: true }); }
    }
    this.zapisz();
  }

  widok(prywatne, ile = 1000) {
    return this.lista.filter((p) => !p.prywatne || prywatne).slice(0, ile).map((p) => ({ id: p.id, nazwa: p.nazwa, host: p.host, url: p.url, rodzaj: p.rodzaj, stan: p.stan, ryzyko: p.ryzyko, mam: p.mam, calosc: p.calosc, predkosc: Math.round(p.predkosc || 0), zostalo: p.predkosc > 1 && p.calosc ? Math.round((p.calosc - p.mam) / p.predkosc) : null, polaczen: p.silnik ? p.silnik.segmenty.filter((s) => s.zajety).length : 0, blad: p.blad, dodano: p.dodano, sha: p.sha, skan: p.skan, uwaga: p.uwaga }));
  }
  async polecenie(id, co, okno) {
    if (co === 'pauzaWszystkie') for (const p of this.lista) { if (p.stan === 'trwa' || p.stan === 'kolejka') this.polecenie(p.id, 'pauza'); }
    if (co === 'wznowWszystkie') for (const p of [...this.lista].reverse()) { if (p.stan === 'pauza' || p.stan === 'przerwane') this.polecenie(p.id, 'wznow'); }
    if (co === 'usunGotowe') this.lista = this.lista.filter((p) => TRWA.has(p.stan));
    const p = this.lista.find((x) => x.id === id);
    if (p) switch (co) {
      case 'zgoda': if (p.stan === 'pytanie') { p.zgoda = true; if (p.pobrany) this.gotowe(p); else { p.stan = 'kolejka'; this.pchnij(); } } break;
      case 'pauza': if (p.stan === 'trwa' || p.stan === 'kolejka') { p.stan = 'pauza'; p.silnik?.przerwij(); p.item?.pause(); this.pchnij(); } break;
      case 'wznow': if ((p.stan === 'pauza' || p.stan === 'przerwane') && !p.silnik) { p.stan = 'kolejka'; this.pchnij(); } break;
      case 'ponow': if (p.stan === 'blad' || p.stan === 'anulowane') { if (p.segmenty?.length) { p.stan = 'kolejka'; this.pchnij(); } else if (p.url) { this.lista = this.lista.filter((x) => x !== p); this.prog.dokumenty.wprost.add(p.url); (p.ses || this.prog.sesjaStron).downloadURL(p.url, { headers: this.naglowki(p) }); } } break;
      case 'anuluj': if (TRWA.has(p.stan)) { p.stan = 'anulowane'; if (p.silnik) p.silnik.przerwij(); else { p.item?.cancel(); p.item = null; fs.rmSync(p.tymczasowy, { force: true }); } p.segmenty = null; this.pchnij(); } break;
      case 'folder': if (p.stan === 'gotowe') shell.showItemInFolder(p.plik); break;
      case 'otworz': if (p.stan === 'gotowe' && !p.ryzyko && !(okno && this.prog.dane.ustawienia.podglad && this.prog.dokumenty.otworzPlik(okno, p.plik))) shell.openPath(p.plik); break;
      case 'system': if (p.stan === 'gotowe' && !p.ryzyko) shell.openPath(p.plik); break;
      case 'kopiuj': if (p.url) clipboard.writeText(p.url); break;
      case 'sha': if (p.stan === 'gotowe') { p.sha = await suma(p.plik).catch(() => 'Pliku już nie ma'); } break;
      case 'usun': if (!TRWA.has(p.stan)) this.lista = this.lista.filter((x) => x !== p); break;
    }
    this.zmiana();
  }
  // Adresy wklejone przez użytkownika, po jednym w wierszu.
  dodaj(tekst, ses) {
    const a = [...new Set(String(tekst).split(/\s+/).filter((x) => /^https?:\/\/[^\s]+$/i.test(x)))].slice(0, 200);
    for (const u of a) { this.prog.dokumenty.wprost.add(u); ses.downloadURL(u); }
    return a.length;
  }
}
// Pola robocze, które nie trafiają do pliku ze stanem.
function ukryte(p, pola) { for (const [k, v] of Object.entries(pola)) Object.defineProperty(p, k, { value: v, writable: true, configurable: true, enumerable: false }); }
function czystaNazwa(n) {
  n = path.basename(n || '').replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/g, '_').replace(/[. ]+$/, '').slice(-180);
  return !n || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n) ? 'plik_' + n : n;
}
function wolnaNazwa(folder, nazwa, lista) {
  const { name, ext } = path.parse(nazwa);
  for (let i = 0; ; i++) {
    const p = path.join(folder, i ? `${name} (${i})${ext}` : nazwa);
    if (!fs.existsSync(p) && !fs.existsSync(p + '.pobieranie') && !lista.some((x) => x.plik === p && TRWA.has(x.stan))) return p;
  }
}
const suma = (plik) => new Promise((ok, zle) => { const h = crypto.createHash('sha256'); fs.createReadStream(plik).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', zle); });
module.exports = { Pobieranie, czystaNazwa };
