'use strict';
const { WebContentsView, dialog, clipboard } = require('electron');
const { parse } = require('tldts');
const { wewnetrzna } = require('./protokol');
const { podstepnePolecenie } = require('./wyciek');
let nr = 0;

const ADRESY_WEWN = { 'ostoja://nowa/': '', 'ostoja://historia/': 'ostoja://historia', 'ostoja://zakladki/': 'ostoja://zakladki', 'ostoja://ustawienia/': 'ostoja://ustawienia', 'ostoja://bezpieczenstwo/': 'ostoja://bezpieczenstwo', 'ostoja://zadania/': 'ostoja://zadania', 'ostoja://tropek/': 'ostoja://tropek' };

class Karta {
  // Karta bez widoku jest uśpiona: nie zajmuje pamięci, dopóki jej nie otworzysz.
  constructor(okno, { url, tytul, ikona, webContents, webPreferences }) {
    Object.assign(this, { id: ++nr, okno, prog: okno.prog, url: url || '', tytul: tytul || '', ikona, blokad: 0, sledzacy: new Map(), pytania: [], belki: [], gest: 0, sekundy: 0, uzyta: Date.now() });
    if (webContents || webPreferences) this.stworz({ webContents, webPreferences });
  }

  stworz(opcje = {}) {
    const wp = { ...opcje.webPreferences, session: this.okno.ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, safeDialogs: true, plugins: true, preload: undefined, autoplayPolicy: 'document-user-activation-required' };
    this.widok = new WebContentsView(opcje.webContents ? { webContents: opcje.webContents, webPreferences: wp } : { webPreferences: wp });
    this.wc = this.widok.webContents;
    this.widok.setBackgroundColor(this.okno.tlo(this.url));
    this.prog.karty.set(this.wc.id, this);
    this.podlacz();
  }
  obudz() {
    if (this.widok) return;
    this.stworz();
    const h = this.historia; this.historia = null;
    if (h?.entries.length) this.wc.navigationHistory.restore(h).catch(() => this.idz(this.url)); else this.idz(this.url || 'ostoja://nowa/');
  }
  // Zwalnia pamięć. Adres, historia karty i miejsce przewinięcia wracają po obudzeniu.
  uspij() {
    if (!this.zyje()) return;
    const h = this.wc.navigationHistory, v = this.widok, wc = this.wc;
    this.historia = { entries: h.getAllEntries(), index: h.getActiveIndex() };
    this.okno.eqOdlacz(this); this.zakonczWizyte(); this.widok = this.wc = null; this.laduje = this.slychac = false; this.belki = [];
    this.prog.karty.delete(this.wcId); if (!this.okno.win.isDestroyed()) this.okno.win.contentView.removeChildView(v); wc.close(); this.okno.odswiez();
  }
  idz(url) {
    this.url = url;
    if (!this.widok) return;
    this.wc.loadURL(url).catch(() => { /* błąd obsługuje did-fail-load */ });
  }

  // Adres do pokazania na pasku; przy stronach ostrzegawczych pokazujemy adres, którego dotyczą.
  adres() {
    const u = this.url;
    if (u.startsWith('ostoja://dokument/')) return this.tytul || 'Dokument';
    if (this.sprawa && /^ostoja:\/\/(zablokowana|blad|bez-https)\//.test(u)) return this.sprawa.url;
    return u in ADRESY_WEWN ? ADRESY_WEWN[u] : u;
  }
  stan() {
    if (/^ostoja:\/\/zablokowana/.test(this.url)) return 'grozna';
    if (/^ostoja:\/\/(blad|bez-https)/.test(this.url)) return 'blad';
    if (!this.url || wewnetrzna(this.url)) return 'wewnetrzna';
    const w = this.prog.ochrona.sprawdz(this.url);
    if (w.poziom !== 'ok') return w.poziom;
    return this.url.startsWith('https:') ? 'bezpieczna' : 'http';
  }

  zablokuj(url, werdykt) { this.pokazSprawe('zablokowana', { url, ...werdykt }); }
  pokazSprawe(strona, sprawa) {
    clearTimeout(this.czekaHttps);
    this.ulepszona = null;
    this.sprawa = sprawa;
    setImmediate(() => { if (this.zyje()) this.wc.loadURL(`ostoja://${strona}/`).catch(() => {}); });
  }
  // Zamiana http na https. Zwraca false, gdy strona odsyła nas w kółko.
  ulepsz(host, url) {
    const p = this.ulepszona;
    const ile = p && p.host === host ? p.ile + 1 : 1;
    if (ile > 4) { this.pokazSprawe('bez-https', { url, host }); return false; }
    this.ulepszona = { host, url, ile };
    clearTimeout(this.czekaHttps);
    this.czekaHttps = setTimeout(() => { if (this.zyje() && this.ulepszona) this.pokazSprawe('bez-https', { url, host }); }, 10e3);
    return true;
  }
  policzBlokade(host) { this.blokad++; this.prog.licznik++; const d = parse(host || '').domain || host; if (d) this.sledzacy.set(d, (this.sledzacy.get(d) || 0) + 1); this.okno.odswiez(); }

  // ---- belki z informacją pod paskiem adresu ----
  belka(b) { this.belki = [...this.belki.filter((x) => x.id !== b.id), b].sort((x, y) => (y.waga || 0) - (x.waga || 0)); this.okno.odswiez(); }
  zdejmijBelke(id) { const n = this.belki.length; this.belki = this.belki.filter((x) => x.id !== id); if (n !== this.belki.length) this.okno.odswiez(); }
  klikBelki(id, i) { const b = this.belki.find((x) => x.id === id), p = b?.przyciski?.[i]; if (!p?.zostaw) this.zdejmijBelke(id); p?.f?.(); }
  alarm(id, tekst, przyciski = []) {
    if (this.belki.some((b) => b.id === id)) return;
    if (!this.okno.prywatne) this.prog.przeglad.zdarzenie({ strona: parse(this.url).hostname || '', tekst });
    this.belka({ id, rodzaj: 'zle', waga: 9, tekst, przyciski: [...przyciski, { tekst: 'Rozumiem' }] });
  }
  wyciek({ domena, rodzaj, przed }) {
    const co = rodzaj === 'karta' ? 'Numer karty' : 'Hasło';
    this.alarm('wyciek-' + domena, `${co} wpisywane na tej stronie próbowano wysłać do ${domena}${przed ? ', zanim cokolwiek zatwierdzono' : ''}. Zatrzymaliśmy to. Lepiej nie podawaj tu danych.`);
  }
  // Strona skopiowała coś do schowka: sprawdzamy, czy nie jest to polecenie dla systemu.
  schowek() {
    clearTimeout(this.zegarSchowka);
    this.zegarSchowka = setTimeout(async () => { const t = await clipboard.readText(); if (this.zyje() && podstepnePolecenie(t)) this.alarm('schowek', 'Ta strona włożyła do schowka polecenie, które pobiera i uruchamia program. Jeśli każe nacisnąć Win+R i wkleić, to oszustwo.', [{ tekst: 'Wyczyść schowek', f: () => clipboard.clear() }]); }, 250);
  }

  // Czas aktywnego czytania, liczony co 5 sekund przez skrypt na stronie.
  puls(dlugosc) {
    this.sekundy += 5; this.dlugosc = dlugosc;
    if (this.sekundy >= 180 && dlugosc > 2500) this.prog.narzedzia.dlugoCzyta(this);
  }
  zakonczWizyte() {
    if (this.sekundy && !this.okno.prywatne && /^https:/.test(this.url)) this.prog.maskotka.ucz({ url: this.url, tytul: this.tytul, slowaKlucz: this.slowaKlucz, sekundy: this.sekundy });
    this.sekundy = 0; this.slowaKlucz = '';
  }

  zapytaj(pytanie, odpowiedz) {
    const p = { ...pytanie, id: ++nr, odpowiedz };
    this.pytania.push(p);
    this.okno.odswiez();
  }
  odpowiedz(id, tak) {
    const i = this.pytania.findIndex((p) => p.id === id);
    if (i >= 0) { const [p] = this.pytania.splice(i, 1); p.odpowiedz(tak); this.okno.odswiez(); }
  }
  porzucPytania() { for (const p of this.pytania.splice(0)) p.odpowiedz(false); }

  zyje() { return this.wc && !this.wc.isDestroyed(); }

  podlacz() {
    const { wc, okno, prog } = this;
    const zmiana = () => okno.odswiez();
    const poNawigacji = (url) => {
      clearTimeout(this.czekaHttps);
      this.url = url;
      this.widok.setBackgroundColor(okno.tlo(url));
      if (/^https?:/.test(url)) {
        this.sprawa = null;
        if (!okno.prywatne) { prog.dane.wizyta(url, ''); prog.dane.zakladki.wizyta(url); prog.zapiszSesjeZaChwile(); }
      }
      zmiana();
    };
    wc.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) { this.porzucPytania(); this.najechany = ''; okno.pokazCel(''); } });
    wc.on('did-navigate', (_, url) => { this.zakonczWizyte(); prog.wyciek.zapomnij(this.wcId); this.sledzacy.clear(); this.belki = []; this.tlumaczenie = null; this.blokad = 0; this.ikona = null; this.ulepszona = null; this.tytul = ''; poNawigacji(url); });
    wc.on('did-navigate-in-page', (_, url, glowna) => { if (glowna) { if (url.split('#')[0] !== this.url.split('#')[0]) this.zakonczWizyte(); poNawigacji(url); } });
    wc.on('did-start-loading', () => { this.laduje = true; zmiana(); });
    wc.on('did-stop-loading', () => { this.laduje = false; zmiana(); });
    wc.on('page-title-updated', (_, t) => { this.tytul = t; if (!okno.prywatne && /^https?:/.test(this.url)) prog.dane.tytul(this.url, t); zmiana(); });
    wc.on('page-favicon-updated', (_, f) => { this.ikona = f.find((x) => /^(https:|data:image)/.test(x)) || null; zmiana(); });
    wc.on('update-target-url', (_, url) => {
      okno.pokazCel(url);
      // Połączenie z serwerem gotowe, zanim padnie kliknięcie.
      clearTimeout(this.zegarLinku);
      if (!okno.prywatne && /^https:/.test(url) && url.split('/')[2] !== this.url.split('/')[2]) this.zegarLinku = setTimeout(() => { if (prog.ochrona.sprawdz(url).poziom === 'ok') try { okno.ses.preconnect({ url, numSockets: 1 }); } catch { /* bez znaczenia */ } }, 90);
    });
    wc.on('audio-state-changed', () => { this.slychac = wc.isCurrentlyAudible(); okno.eqKarta(this); zmiana(); });
    wc.on('found-in-page', (_, w) => okno.doUi('znaleziono', { teraz: w.activeMatchOrdinal, ile: w.matches }));
    wc.on('input-event', (_, i) => { if (/^(mouseDown|rawKeyDown|keyDown|gestureTap|touchStart|pointerDown)$/.test(i.type)) { this.gest = Date.now(); if (i.type === 'mouseDown') okno.dymekZamknij(); } });
    wc.on('before-input-event', (e, i) => okno.skrot(e, i));
    wc.on('zoom-changed', (_, kier) => okno.zoom(kier === 'in' ? 1 : -1));
    wc.on('context-menu', (_, p) => okno.menuStrony(this, p));
    wc.on('enter-html-full-screen', () => okno.pelnyEkran(true));
    wc.on('leave-html-full-screen', () => okno.pelnyEkran(false));
    wc.on('focus', () => okno.doUi('strona-aktywna'));
    wc.on('will-attach-webview', (e) => e.preventDefault());

    wc.on('did-fail-load', (_, kod, opis, url, glowna) => {
      if (!glowna || kod === -3 || kod === 0 || wewnetrzna(url)) return;
      if (kod === -20 && this.sprawa) return; // to my zatrzymaliśmy
      if (this.ulepszona && url.startsWith('https:')) return this.pokazSprawe('bez-https', { url: this.ulepszona.url, host: this.ulepszona.host });
      this.pokazSprawe('blad', { url, kod, opis });
    });
    wc.on('render-process-gone', (_, d) => { if (d.reason !== 'clean-exit') this.pokazSprawe('blad', { url: this.adres(), kod: 'KARTA', opis: d.reason }); });

    // Strona z sieci nie może otwierać stron wewnętrznych programu.
    wc.on('will-frame-navigate', (e) => { if (/^ostoja:\/\/dokument\//.test(this.url) && /^https?:/.test(e.url)) { e.preventDefault(); return; } if (wewnetrzna(e.url) && !wewnetrzna(this.url)) e.preventDefault(); });
    wc.on('will-prevent-unload', (e) => {
      const w = dialog.showMessageBoxSync(okno.win, { type: 'question', buttons: ['Opuść stronę', 'Zostań'], defaultId: 1, cancelId: 1, message: 'Opuścić tę stronę?', detail: 'Wprowadzone zmiany mogą nie zostać zapisane.' });
      if (w === 0) e.preventDefault();
    });
    wc.setWindowOpenHandler(({ url, disposition }) => {
      // Odnośnik z dokumentu: dokument zostaje jako karta, a strona otwiera się obok.
      if (/^ostoja:\/\/dokument\//.test(this.url)) { if (/^https?:/.test(url)) setImmediate(() => { if (this.wPodgladzie) okno.podgladDoKarty(); okno.nowaKarta({ url, po: this }); }); return { action: 'deny' }; }
      if (wewnetrzna(url) && !wewnetrzna(this.url)) return { action: 'deny' };
      if (prog.dane.ustawienia.okienka && !wewnetrzna(this.url)) {
        const swoja = parse(url).domain === parse(this.url).domain, reklama = !swoja && /^https?:/.test(url) && !prog.dane.ustawienia.bezReklamOff.includes(parse(this.url).hostname) && (prog.reklamy.sprawdz(url, 'subFrame', this.url) || prog.reklamy.sprawdz(url, 'script', this.url));
        if (Date.now() - this.gest > 5000 || reklama) { this.belka({ id: 'okienko', waga: 2, tekst: `Zablokowano wyskakujące okienko${/^https?:/.test(url) ? ` z ${parse(url).hostname}` : ''}.`, przyciski: [...(/^https?:/.test(url) ? [{ tekst: 'Otwórz je', f: () => okno.nowaKarta({ url, po: this }) }] : []), { tekst: 'Zamknij' }] }); return { action: 'deny' }; }
      }
      this.gest = 0;
      return {
        action: 'allow',
        outlivesOpener: true,
        createWindow: (o) => {
          const k = okno.nowaKarta({ url, wTle: disposition === 'background-tab', po: this, webContents: o.webContents, webPreferences: o.webPreferences || {} });
          if (!o.webContents) k.idz(url);
          return k.wc;
        },
      };
    });
    wc.once('destroyed', () => { if (this.wc !== wc) return; prog.karty.delete(this.wcId); prog.wyciek.zapomnij(this.wcId); okno.usunieta(this); });
    this.wcId = wc.id;
  }

  zamknij() {
    this.porzucPytania(); this.zakonczWizyte();
    clearTimeout(this.czekaHttps);
    if (this.zyje()) this.wc.close({ waitForBeforeUnload: true });
    else this.okno.usunieta(this);
  }

  doUi() {
    return { id: this.id, tytul: this.tytul || (this.url && (!wewnetrzna(this.url) || this.sprawa) ? this.adres().replace(/^https?:\/\/(www\.)?/, '') : 'Nowa karta'), ikona: this.ikona, muzyka: !!this.muzyka, laduje: !!this.laduje, slychac: !!this.slychac, wyciszona: this.zyje() ? this.wc.isAudioMuted() : false, uspiona: !this.widok };
  }
}
module.exports = { Karta };
