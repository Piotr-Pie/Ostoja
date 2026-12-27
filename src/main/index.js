'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { app, session, ipcMain, nativeTheme, protocol, Menu, net, Notification } = require('electron');
const { Dane } = require('./dane');
const { Ochrona } = require('./ochrona');
const { Reklamy } = require('./reklamy');
const { Aktualizacje } = require('./aktualizacje');
const { Pobieranie } = require('./pobieranie');
const { Okno } = require('./okno');
const sesje = require('./sesja');
const { podlacz } = require('./protokol');
const skorki = require('./skorki');
const { Zadania } = require('./zadania');
const { Tlumacz } = require('./tlumacz');
const { Maskotka } = require('./maskotka');
const { Dokumenty } = require('./dokumenty');
const { Chmura } = require('./chmura');
const { Straznik } = require('./straznik');
const { Przeglad } = require('./przeglad');
const { Wyciek } = require('./wyciek');
const { Odtwarzacz } = require('./odtwarzacz');
const { Narzedzia } = require('./narzedzia');
const { kanaly } = require('./kanaly');

if (process.env.OSTOJA_DANE) app.setPath('userData', process.env.OSTOJA_DANE);
app.setAppUserModelId('pl.ostoja.przegladarka');
app.enableSandbox();
// Pamięć podręczna rośnie najwyżej do tego rozmiaru; najdawniej używane pliki silnik usuwa sam.
let limitCache = 512e6; try { const d = fs.statfsSync(path.dirname(app.getPath('userData'))); limitCache = Math.round(Math.min(1.2e9, Math.max(256e6, d.bavail * d.bsize * 0.03))); } catch { /* zostaje domyślny */ }
app.commandLine.appendSwitch('disk-cache-size', String(limitCache));
app.commandLine.appendSwitch('enable-smooth-scrolling');
protocol.registerSchemesAsPrivileged([{ scheme: 'ostoja', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
Menu.setApplicationMenu(null);

const zArgumentow = (argv) => argv.slice(1).find((a) => /^https?:\/\//i.test(a));

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start);

function start() {
  const folder = app.getPath('userData');
  const wbudowane = app.isPackaged ? path.join(process.resourcesPath, 'listy') : path.join(__dirname, '..', '..', 'listy');
  const swieze = path.join(folder, 'listy');
  const prog = {
    okna: [], karty: new Map(), licznik: 0, bezHttps: new Set(), limitCache,
    dane: new Dane(folder), ochrona: new Ochrona(), reklamy: new Reklamy(), okienka: new Reklamy(), wyciek: new Wyciek(),
    siec: (u, o) => net.fetch(u, o),
    skorka: (prywatne) => skorki.wybierz(prog.dane.ustawienia, prog.systemCiemny, prywatne),
    powiadom({ tytul, tresc, klik }) { if (process.env.OSTOJA_TEST) { (prog.powiadomienia ||= []).push({ tytul, tresc, klik }); return; } if (!Notification.isSupported()) return; const n = new Notification({ title: tytul, body: tresc, icon: path.join(__dirname, '..', '..', 'zasoby', 'ikona.png') }); n.on('click', () => { const o = prog.okna.find((x) => !x.prywatne) || prog.noweOkno(); if (o.win.isMinimized()) o.win.restore(); o.win.focus(); klik?.(o); }); n.show(); },
    kartaPoId: (id) => prog.karty.get(id),
    odswiezWszystkie: () => prog.okna.forEach((o) => o.odswiez()),
    noweOkno({ prywatne = false, url, karty, ses } = {}) {
      ses ||= prywatne ? session.fromPartition(`prywatna-${Date.now()}`) : session.fromPartition('persist:strony');
      if (!ses.ostojaZgody) sesje.przygotuj(ses, prog, prywatne);
      const o = new Okno(prog, { ses, prywatne, karty: karty || (url ? [{ url }] : []) });
      prog.okna.push(o);
      return o;
    },
    oknoZamkniete(o) {
      prog.okna = prog.okna.filter((x) => x !== o);
      if (o.prywatne && !prog.okna.some((x) => x.ses === o.ses)) o.ses.clearStorageData().catch(() => {});
    },
    zapiszSesje() {
      const okna = prog.okna.filter((o) => !o.prywatne).map((o) => o.karty.filter((k) => /^https?:/.test(k.adres())).map((k) => ({ url: k.adres(), tytul: k.tytul, ikona: k.ikona, aktywna: k === o.aktywna })));
      if (prog.okna.some((o) => !o.prywatne)) prog.dane.zapiszSesje(okna.filter((o) => o.length));
    },
    zapiszSesjeZaChwile() { clearTimeout(prog.zegarSesji); prog.zegarSesji = setTimeout(() => prog.zapiszSesje(), 1500); },
  };
  prog.sesjaStron = session.fromPartition('persist:strony');
  // Motyw systemu odczytujemy zanim skórka narzuci swój.
  nativeTheme.themeSource = 'system'; prog.systemCiemny = nativeTheme.shouldUseDarkColors;
  prog.nowaSkorka = () => { const s = prog.dane.ustawienia.skorka, cel = s === 'system' ? 'system' : prog.skorka().ciemna ? 'dark' : 'light'; if (nativeTheme.themeSource !== cel) nativeTheme.themeSource = cel; if (s === 'system') prog.systemCiemny = nativeTheme.shouldUseDarkColors; prog.okna.forEach((o) => o.nowaSkorka()); };
  nativeTheme.on('updated', () => { if (prog.dane.ustawienia.skorka === 'system' && prog.systemCiemny !== nativeTheme.shouldUseDarkColors) prog.nowaSkorka(); });
  prog.nowaSkorka();
  prog.dokumenty = new Dokumenty(prog); prog.chmura = new Chmura(prog);
  prog.pobieranie = new Pobieranie(prog);
  prog.zadania = new Zadania(path.join(folder, 'zadania.db'));
  prog.tlumacz = new Tlumacz({ folder: path.join(folder, 'jezyki'), pobierz: prog.siec, postep: (p) => prog.okna.forEach((o) => o.doUi('postep-jezyka', p)) });
  prog.maskotka = new Maskotka({ plik: path.join(folder, 'tropek.json'), pobierz: prog.siec, ochrona: prog.ochrona });
  prog.odtwarzacz = new Odtwarzacz(prog, folder);
  prog.straznik = new Straznik(prog); prog.przeglad = new Przeglad(prog); prog.narzedzia = new Narzedzia(prog);
  prog.ochrona.wczytajZDysku([swieze, wbudowane]);
  prog.reklamy.wczytaj([path.join(swieze, 'reklamy.bin'), path.join(wbudowane, 'reklamy.bin')]);
  prog.okienka.wczytaj([path.join(swieze, 'okienka.bin'), path.join(wbudowane, 'okienka.bin')]);
  prog.aktualizacje = new Aktualizacje({ folder: swieze, ochrona: prog.ochrona, reklamy: prog.reklamy, okienka: prog.okienka, poZmianie: () => prog.odswiezWszystkie() });

  prog.sesjaUi = session.fromPartition('interfejs');
  podlacz(prog.sesjaUi, prog, { interfejs: true });
  prog.sesjaUi.setPermissionRequestHandler((_, upr, cb) => cb(upr === 'display-capture' || upr === 'media'));
  prog.sesjaUi.setPermissionCheckHandler((_, upr) => upr === 'display-capture' || upr === 'media');
  // Equalizer dostaje wyłącznie dźwięk karty wskazanej przez program.
  prog.sesjaUi.setDisplayMediaRequestHandler((zad, cb) => {
    const o = prog.okna.find((x) => x.ui.webContents.mainFrame === zad.frame) || prog.okna.find((x) => x.eqDla);
    const f = o?.eqDla?.zyje() && o.eqDla.wc.mainFrame;
    cb(f ? { video: f, audio: f } : null);
  });
  kanaly(prog);

  const adres = zArgumentow(process.argv);
  const stare = prog.dane.ustawienia.przywracaj ? prog.dane.sesja : [];
  if (stare.length) stare.forEach((karty) => prog.noweOkno({ karty }));
  if (adres) { if (prog.okna.length) prog.okna[0].nowaKarta({ url: adres }); else prog.noweOkno({ url: adres }); }
  if (!prog.okna.length) prog.noweOkno();
  if (!process.env.OSTOJA_BEZ_AKTUALIZACJI) setTimeout(() => { prog.aktualizacje.start(); prog.straznik.start(); prog.narzedzia.start(); require('./wydania').start(prog); }, 4000);

  app.on('second-instance', (_, argv) => {
    const u = zArgumentow(argv), o = prog.okna.find((x) => !x.prywatne);
    if (!o) return prog.noweOkno({ url: u });
    if (u) o.nowaKarta({ url: u });
    if (o.win.isMinimized()) o.win.restore();
    o.win.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { prog.konczy = true; });
  app.on('will-quit', () => { prog.pobieranie.posprzataj(); prog.dokumenty.koniec(); });
  if (process.env.OSTOJA_TEST) globalThis.prog = prog;
}
