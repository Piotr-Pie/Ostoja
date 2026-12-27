'use strict';
const path = require('node:path');
const { BaseWindow, WebContentsView, Menu, clipboard, app, dialog, systemPreferences } = require('electron');
const skorki = require('./skorki');
const { parse } = require('tldts');
const { Karta } = require('./karta');
const { wewnetrzna } = require('./protokol');

const WIN = process.platform === 'win32';

const MARG = 6; // strona leży na tle okna jak karta, z odstępem i zaokrągleniem
const latwo = (x) => 1 - (1 - x) ** 3;

class Okno {
  constructor(prog, { ses, prywatne = false, karty = [] }) {
    Object.assign(this, { prog, ses, prywatne, karty: [], gora: 88, lewo: 72, zamkniete: [], eqKolejka: Promise.resolve() });
    this.win = new BaseWindow({
      width: 1360, height: 860, minWidth: 620, minHeight: 420, title: 'Ostoja', show: false,
      backgroundColor: this.kolory().pasek, titleBarStyle: 'hidden', icon: path.join(__dirname, '..', '..', 'zasoby', 'ikona.png'),
      titleBarOverlay: this.przyciskiOkna(),
    });
    const wp = { session: prog.sesjaUi, sandbox: true, contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, '..', 'preload', 'interfejs.js') };
    const widok = (plik, dod) => { const v = new WebContentsView({ webPreferences: { ...wp, ...dod } }); v.setBackgroundColor('#00000000'); this.win.contentView.addChildView(v); v.webContents.loadURL(`ostoja://ui/${plik}`); return v; };
    this.ui = widok('', { backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' });
    this.cel = widok('cel.html'); this.cel.setVisible(false);
    this.dymek = widok('dymek.html'); this.dymek.setVisible(false);
    this.ui.webContents.on('before-input-event', (e, i) => this.skrot(e, i));
    this.ui.webContents.on('will-navigate', (e) => e.preventDefault());
    this.ui.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.ui.webContents.once('did-finish-load', () => { this.pokazOkno(); this.odswiez(); if (this.aktywna && !this.aktywna.url.startsWith('http')) this.doPaska(); });
    this.win.on('resize', () => this.uloz());
    this.win.on('focus', () => prog.okna.sort((x) => (x === this ? -1 : 1)));
    this.win.on('close', (e) => this.zamykanie(e));
    this.win.on('closed', () => { clearInterval(this.ruch?.zegar); for (const k of [...this.karty, this.podglad].filter(Boolean)) { k.porzucPytania(); if (k.zyje()) k.wc.close(); } for (const v of [this.ui, this.cel, this.dymek]) v.webContents?.close(); prog.oknoZamkniete(this); });
    this.win.on('leave-full-screen', () => { if (this.pelny) { this.pelny = false; this.aktywna?.wc.executeJavaScript('document.exitFullscreen().catch(()=>{})').catch(() => {}); this.uloz(); } });
    if (!karty.length) karty = [{ url: 'ostoja://nowa/' }];
    for (const k of karty) this.nowaKarta({ ...k, wTle: true });
    this.wybierz(this.karty[Math.max(0, karty.findIndex((k) => k.aktywna))]);
    this.uloz();
  }

  // ---- ruch ----
  animacje() { const u = this.prog.dane.ustawienia.animacje; if (u === 'brak' || this.win.isDestroyed()) return 0; try { if (systemPreferences.getAnimationSettings().prefersReducedMotion) return 0; } catch { /* nie na tym systemie */ } return u === 'spokojne' ? 0.5 : 1; }
  krycie(z, na, ms, potem) {
    const s = performance.now(); clearInterval(this.zegarKrycia); this.win.setOpacity(z);
    this.zegarKrycia = setInterval(() => { if (this.win.isDestroyed()) return clearInterval(this.zegarKrycia); const p = Math.min(1, (performance.now() - s) / ms); this.win.setOpacity(z + (na - z) * latwo(p)); if (p === 1) { clearInterval(this.zegarKrycia); potem?.(); } }, 8);
  }
  pokazOkno() { if (WIN && this.animacje()) { this.win.setOpacity(0); this.win.show(); this.krycie(0, 1, 180); } else this.win.show(); }
  zamykanie(e) {
    const ostatnie = this.prog.okna.length === 1, ile = this.prog.pobieranie.aktywne();
    if (ostatnie && ile && !this.potwierdzone && !process.env.OSTOJA_TEST) {
      const w = dialog.showMessageBoxSync(this.win, { type: 'question', buttons: ['Zostań', 'Zamknij'], defaultId: 0, cancelId: 0, message: ile === 1 ? 'Trwa pobieranie pliku' : `Trwa pobieranie plików: ${ile}`, detail: 'Po zamknięciu pobieranie się wstrzyma. Wznowisz je w panelu Pobrane.' });
      if (w === 0) { e.preventDefault(); this.prog.konczy = false; return; }
      this.potwierdzone = true;
    }
    if (!this.prywatne && !this.zamykane) this.prog.zapiszSesje();
    if (WIN && this.animacje() && !this.prog.konczy && !this.zamykane) { e.preventDefault(); this.zamykane = true; this.krycie(1, 0, 130, () => this.win.close()); return; }
    this.zamykane = true;
  }
  // Nowa strona wjeżdża nad poprzednią. Zmienia się samo położenie, więc strona nie układa się od nowa i nie gubi klatek.
  wjazd(widok, dx, dy, ms, potem) {
    this.ruch?.koniec(); const cel = widok.getBounds(), sila = this.animacje();
    if (!sila || !this.win.isVisible()) return potem?.();
    dx *= sila; dy *= sila; const s = performance.now(), zyje = () => !this.win.isDestroyed() && widok.webContents && !widok.webContents.isDestroyed();
    const koniec = () => { clearInterval(ruch.zegar); if (this.ruch === ruch) this.ruch = null; if (zyje()) { potem?.(); this.uloz(); } };
    const krok = () => { if (!zyje()) return koniec(); const p = Math.min(1, (performance.now() - s) / ms), r = 1 - latwo(p); widok.setBounds({ ...cel, x: Math.round(cel.x + dx * r), y: Math.round(cel.y + dy * r) }); if (p === 1) koniec(); };
    const ruch = this.ruch = { widok, koniec, zegar: setInterval(krok, 7) }; krok();
  }

  kolory() { const k = this.prog.skorka(this.prywatne); return { pasek: k.pasek, tekst: k.tekst, strona: k.tlo, rog: k.rog ?? 10 }; }
  przyciskiOkna() { const k = this.kolory(); const c = (h) => (this.podglad ? skorki.mieszaj(h, '#000000', 0.45) : h); return { color: c(k.pasek), symbolColor: k.tekst, height: 39 }; }
  przyciemnij() { if (!this.win.isDestroyed()) this.win.setTitleBarOverlay(this.przyciskiOkna()); }
  tlo(url) { return !url || wewnetrzna(url) ? this.kolory().strona : '#ffffff'; }
  nowaSkorka() {
    if (this.win.isDestroyed()) return;
    this.win.setTitleBarOverlay(this.przyciskiOkna()); this.win.setBackgroundColor(this.kolory().pasek);
    for (const v of [this.ui, this.cel, this.dymek]) v.webContents.send('skorka');
    for (const k of [...this.karty, this.podglad]) if (k?.zyje() && wewnetrzna(k.url)) { k.widok.setBackgroundColor(this.tlo(k.url)); k.wc.send('skorka'); }
    this.uloz(); this.odswiez();
  }

  uloz() {
    if (this.win.isDestroyed()) return;
    const { width: w, height: h } = this.win.getContentBounds();
    this.ui.setBounds({ x: 0, y: 0, width: w, height: h });
    const v = this.aktywna?.widok;
    if (v && this.ruch?.widok !== v) { v.setBorderRadius(this.pelny ? 0 : this.kolory().rog); v.setBounds(this.pelny ? { x: 0, y: 0, width: w, height: h } : { x: this.lewo, y: this.gora, width: Math.max(0, w - this.lewo - MARG), height: Math.max(0, h - this.gora - MARG) }); }
    if (this.podglad?.widok) { const pw = Math.min(1080, w - 96), ph = h - 72; if (this.ruch?.widok !== this.podglad.widok) this.podglad.widok.setBounds({ x: Math.round((w - pw) / 2), y: 44, width: pw, height: ph }); this.podglad.widok.setBorderRadius(12); }
    this.dymek.setBounds({ x: this.lewoPaska ? this.lewoPaska - 4 : 8, y: h - 236, width: 400, height: 230 });
    this.ulozCel();
  }
  // Podpowiedzi i menu wychodzą na stronę: na ten czas interfejs przechodzi na wierzch.
  nakladka(tak) {
    if (this.zNakladka === tak) return;
    this.zNakladka = tak;
    this.kolejnosc();
  }
  kolejnosc(poprz) {
    const c = this.win.contentView;
    if (poprz) c.addChildView(poprz);
    if (this.aktywna?.widok) c.addChildView(this.aktywna.widok);
    c.addChildView(this.cel); c.addChildView(this.dymek);
    if ((this.zNakladka || this.podglad) && !this.pelny) c.addChildView(this.ui);
    if (this.podglad?.widok) c.addChildView(this.podglad.widok);
  }
  pelnyEkran(tak) { this.pelny = tak; this.win.setFullScreen(tak); this.kolejnosc(); this.uloz(); }

  // ---- podgląd dokumentu nad stroną ----
  pokazPodglad(url) {
    if (this.podglad) this.zamknijPodglad();
    const k = this.podglad = new Karta(this, { url }); k.wPodgladzie = true; k.stworz(); k.idz(url);
    this.przyciemnij(); this.kolejnosc(); this.uloz(); this.wjazd(k.widok, 0, 46, 230); k.wc.focus(); this.odswiez();
  }
  zamknijPodglad() {
    const k = this.podglad; if (!k) return; this.ruch?.koniec(); this.podglad = null; this.przyciemnij();
    if (k.widok && !this.win.isDestroyed()) this.win.contentView.removeChildView(k.widok);
    if (k.zyje()) k.wc.close(); this.kolejnosc(); this.aktywna?.wc?.focus(); this.odswiez();
  }
  podgladDoKarty() {
    const k = this.podglad; if (!k) return; this.ruch?.koniec(); this.podglad = null; this.przyciemnij(); k.wPodgladzie = false;
    this.win.contentView.removeChildView(k.widok); this.karty.splice(this.karty.indexOf(this.aktywna) + 1, 0, k); k.wc.send('w-karcie'); this.wybierz(k);
  }
  podgladDoOkna() { const k = this.podglad; if (!k) return; const url = k.url; this.zamknijPodglad(); this.prog.noweOkno({ url, ses: this.ses, prywatne: this.prywatne }); }

  // ---- Tropek ----
  dymekPokaz(d) { if (this.prywatne || this.pelny || this.win.isDestroyed()) return; this.dymekD = d; this.dymek.webContents.send('dymek', d); this.dymek.setVisible(true); }
  dymekZamknij() { if (!this.dymekD) return; this.dymekD = null; if (this.win.isDestroyed()) return; this.dymek.webContents.send('dymek', null); setTimeout(() => { if (!this.dymekD && !this.win.isDestroyed()) this.dymek.setVisible(false); }, 260); }

  pokazCel(url) {
    if (this.celUrl === url || this.win.isDestroyed()) return;
    this.celUrl = url;
    if (!url || wewnetrzna(url)) { this.cel.setVisible(false); return; }
    const w = this.prog.ochrona.sprawdz(url);
    let tekst = url; try { tekst = decodeURI(url); } catch { /* surowy adres wystarczy */ }
    if (tekst.length > 110) tekst = tekst.slice(0, 109) + '…';
    this.celSzer = Math.max(tekst.length, w.poziom === 'ok' ? 0 : 12 + w.powod.length) * 7.2 + 28;
    this.celWys = w.poziom === 'ok' ? 26 : 46;
    this.cel.webContents.send('cel', { tekst, poziom: w.poziom, powod: w.powod });
    this.ulozCel();
    this.cel.setVisible(true);
  }
  ulozCel() {
    if (!this.celSzer) return;
    const { width: w, height: h } = this.win.getContentBounds();
    this.cel.setBounds({ x: this.lewo, y: h - this.celWys, width: Math.round(Math.min(this.celSzer, w * 0.75)), height: this.celWys });
  }

  // ---- karty ----
  nowaKarta({ wTle, po, ...o } = {}) {
    const k = new Karta(this, { url: 'ostoja://nowa/', ...o });
    const i = po ? this.karty.indexOf(po) + 1 : this.karty.length;
    this.karty.splice(i || this.karty.length, 0, k);
    if (!wTle) this.wybierz(k);
    this.odswiez();
    this.prog.zapiszSesjeZaChwile();
    return k;
  }
  wybierz(k) {
    if (!k || k === this.aktywna) return;
    this.ruch?.koniec();
    const poprz = this.aktywna, z = this.karty.indexOf(poprz), na = this.karty.indexOf(k), pw = poprz?.widok, nowa = !k.byla;
    if (poprz) poprz.uzyta = Date.now();
    this.aktywna = k; k.byla = true; k.uzyta = Date.now();
    k.obudz();
    this.kolejnosc(pw);
    this.uloz();
    const zdejmij = () => { if (pw && pw !== this.aktywna?.widok) this.win.contentView.removeChildView(pw); };
    if (pw && z >= 0) this.wjazd(k.widok, nowa ? 0 : na > z ? 56 : -56, nowa ? 44 : 0, nowa ? 230 : 190, zdejmij); else zdejmij();
    this.pokazCel(''); this.dymekZamknij();
    this.doUi('karta-zmieniona');
    if (k.url === 'ostoja://nowa/') this.doPaska(); else k.wc.focus();
    this.odswiez();
  }
  usunieta(k) {
    if (k === this.podglad) return this.zamknijPodglad();
    const i = this.karty.indexOf(k);
    if (i < 0) return;
    this.eqOdlacz(k);
    if (/^https?:/.test(k.url)) this.zamkniete.push({ url: k.url, tytul: k.tytul, i });
    if (this.win.isDestroyed()) return;
    if (k.widok) this.win.contentView.removeChildView(k.widok);
    this.karty.splice(i, 1);
    if (this.aktywna === k) { if (this.pelny) this.pelnyEkran(false); this.aktywna = null; }
    if (this.zamykane) return;
    if (!this.karty.length) return this.win.close();
    if (!this.aktywna) this.wybierz(this.karty[Math.min(i, this.karty.length - 1)]);
    this.odswiez();
    this.prog.zapiszSesjeZaChwile();
  }
  otworzWewn(nazwa) {
    const url = `ostoja://${nazwa}/`; if (this.podglad) this.zamknijPodglad();
    const jest = this.karty.find((k) => k.url === url);
    if (jest) return this.wybierz(jest);
    if (this.aktywna.url === 'ostoja://nowa/') this.aktywna.idz(url); else this.nowaKarta({ url });
  }
  doPaska() { this.ui.webContents.focus(); this.doUi('do-paska'); }
  // Nie zabieramy panelu, z którego ktoś korzysta, chyba że plik czeka na decyzję.
  pokazPobieranie(wazne = false) { this.doUi('pobieranie', wazne); }

  // ---- equalizer ----
  eqOdswiez() { for (const k of this.karty) this.eqKarta(k); }
  eqKarta(k) {
    clearTimeout(k.eqKoniec);
    const chce = (this.prog.dane.ustawienia.eq.wlaczony || k.muzyka) && k.zyje() && !k.wc.isAudioMuted();
    if (!chce) return this.eqOdlacz(k);
    if (k.slychac) return this.eqDolacz(k);
    if (k.eq) k.eqKoniec = setTimeout(() => this.eqOdlacz(k), 120e3);
  }
  eqDolacz(k) {
    if (k.eq) return;
    k.eq = true;
    this.eqKolejka = this.eqKolejka.then(async () => {
      if (!k.eq || !k.zyje()) return;
      this.eqDla = k;
      const wynik = await this.ui.webContents.executeJavaScript(`eq.dolacz(${k.id})`, true);
      this.eqDla = null;
      if (wynik !== true) { k.eq = false; this.doUi('komunikat', 'Equalizer nie mógł przejąć dźwięku tej karty'); console.error('eq', wynik); }
    }).catch((e) => { k.eq = false; console.error('eq', e.message); });
  }
  eqOdlacz(k) {
    clearTimeout(k.eqKoniec);
    if (!k.eq) return;
    k.eq = false;
    this.eqKolejka = this.eqKolejka.then(() => { if (!this.win.isDestroyed()) return this.ui.webContents.executeJavaScript(`eq.odlacz(${k.id})`); }).catch(() => {});
  }

  // ---- stan dla interfejsu ----
  doUi(kanal, dane) { if (!this.win.isDestroyed() && !this.ui.webContents.isDestroyed()) this.ui.webContents.send(kanal, dane); }
  odswiez() {
    if (this.czeka) return;
    this.czeka = setTimeout(() => { this.czeka = null; this.doUi('stan', this.stan()); }, 16);
  }
  stan() {
    const a = this.aktywna, d = this.prog.dane, h = a?.zyje() ? a.wc.navigationHistory : null;
    let host = ''; try { host = new URL(a.url).hostname; } catch { /* brak */ }
    return {
      win: WIN, prywatne: this.prywatne, animacje: this.animacje(), podglad: !!this.podglad, pasekZakladek: d.ustawienia.pasekZakladek, pasekNarzedzi: d.ustawienia.pasekNarzedzi,
      karty: this.karty.map((k) => k.doUi()), aktywna: a?.id,
      strona: a && { adres: a.adres(), stan: a.stan(), powod: this.prog.ochrona.sprawdz(a.adres()).powod, host, zablokowane: a.blokad, sledzacy: [...a.sledzacy].sort((x, y) => y[1] - x[1]).slice(0, 40), wyjatek: d.ustawienia.bezReklamOff.includes(host), tlumaczenie: a.tlumaczenie || null, zakladka: d.czyZakladka(a.url), wstecz: !!h?.canGoBack(), dalej: !!h?.canGoForward(), laduje: !!a.laduje, zoom: a.zyje() ? Math.round(a.wc.getZoomFactor() * 100) : 100 },
      belki: a ? a.belki.slice(0, 2).map((b) => ({ id: b.id, rodzaj: b.rodzaj || '', tekst: b.tekst, przyciski: (b.przyciski || []).map((p) => ({ tekst: p.tekst, glowny: !!p.glowny })) })) : [],
      blokady: (({ reklamy, reklamyYT, okienka, ciasteczka }) => ({ reklamy, reklamyYT, okienka, ciasteczka }))(d.ustawienia), zalegle: this.prywatne ? 0 : this.prog.zadania.zalegle(), muzyka: this.prog.odtwarzacz.widok(), nieprzeczytane: this.prog.maskotka.wiesci.filter((x) => !x.widziana).length,
      pytania: a ? a.pytania.map(({ odpowiedz, ...p }) => p) : [],
      pobrane: this.prog.pobieranie.widok(this.prywatne, 60), eq: d.ustawienia.eq,
    };
  }

  // ---- polecenia ----
  polecenie(co, arg) {
    const a = this.aktywna;
    const p = {
      uklad: () => { this.gora = Math.round(arg.gora); this.lewo = Math.round(arg.lewo); this.lewoPaska = Math.round(arg.pasek); this.uloz(); },
      belka: () => a.klikBelki(arg.id, arg.i), zamknijPodglad: () => this.zamknijPodglad(), dymekZamknij: () => this.dymekZamknij(),
      pdf: () => this.doPdf(a), otworzPlik: () => this.prog.dokumenty.wybierz(this), przeciagnij: () => { const p = this.prog.pobieranie.lista.find((x) => x.id === arg && x.stan === 'gotowe'); if (p) app.getFileIcon(p.plik).then((icon) => this.ui.webContents.startDrag({ file: p.plik, icon })).catch(() => {}); },
      blokada: () => { if (['reklamy', 'reklamyYT', 'okienka', 'ciasteczka'].includes(arg.co)) { this.prog.dane.ustaw({ [arg.co]: !!arg.tak }); this.prog.odswiezWszystkie(); if (arg.co !== 'okienka' && /^http/.test(a.url)) a.wc.reload(); } },
      pasekZakladek: () => { this.prog.dane.ustaw({ pasekZakladek: !this.prog.dane.ustawienia.pasekZakladek }); this.prog.odswiezWszystkie(); },
      pasekNarzedzi: () => { this.prog.dane.ustaw({ pasekNarzedzi: !this.prog.dane.ustawienia.pasekNarzedzi }); this.prog.odswiezWszystkie(); },
      nakladka: () => this.nakladka(!!arg),
      idz: () => { a.idz(this.prog.dane.naAdres(String(arg))); a.wc.focus(); },
      wstecz: () => a.wc.navigationHistory.goBack(), dalej: () => a.wc.navigationHistory.goForward(),
      odswiez: () => (a.sprawa && a.adres() !== a.url ? a.idz(a.adres()) : a.wc.reload()), odswiezMocno: () => a.wc.reloadIgnoringCache(), stop: () => a.wc.stop(),
      nowa: () => this.nowaKarta(), noweOkno: () => this.prog.noweOkno(), prywatne: () => this.prog.noweOkno({ prywatne: true }),
      wybierz: () => this.wybierz(this.karta(arg)), zamknij: () => (arg ? this.karta(arg) : a)?.zamknij(),
      zamknijInne: () => this.karty.filter((k) => k.id !== arg).forEach((k) => k.zamknij()),
      przywroc: () => { const z = this.zamkniete.pop(); if (z) this.nowaKarta(z); },
      przesun: () => { const k = this.karta(arg.id); if (!k) return; this.karty.splice(this.karty.indexOf(k), 1); this.karty.splice(arg.na, 0, k); this.odswiez(); },
      wycisz: () => { const k = this.karta(arg); if (k?.zyje()) { k.wc.setAudioMuted(!k.wc.isAudioMuted()); this.eqKarta(k); this.odswiez(); } },
      menuKarty: () => this.menuKarty(this.karta(arg)),
      zakladka: () => this.doUi('zakladka'),
      reklamyTu: () => {
        const u = this.prog.dane.ustawienia, h = new URL(a.url).hostname;
        this.prog.dane.ustaw({ bezReklamOff: u.bezReklamOff.includes(h) ? u.bezReklamOff.filter((x) => x !== h) : [...u.bezReklamOff, h] });
        a.wc.reload();
      },
      odpowiedz: () => a.odpowiedz(arg.id, !!arg.tak),
      szukaj: () => (arg.tekst ? a.wc.findInPage(arg.tekst, { forward: !arg.wstecz, findNext: !!arg.nowe }) : a.wc.stopFindInPage('clearSelection')),
      szukajKoniec: () => { a.wc.stopFindInPage('keepSelection'); a.wc.focus(); },
      zoom: () => this.zoom(arg), pobrany: () => this.prog.pobieranie.polecenie(arg.id, arg.co, this),
      eq: () => { this.prog.dane.ustaw({ eq: { ...this.prog.dane.ustawienia.eq, ...arg } }); this.prog.okna.forEach((o) => { o.eqOdswiez(); o.odswiez(); }); },
      otworz: () => this.otworzWewn(arg), drukuj: () => a.wc.print(), narzedzia: () => a.wc.toggleDevTools(),
      doStrony: () => a.wc.focus(), pelny: () => this.win.setFullScreen(!this.win.isFullScreen()), zakoncz: () => app.quit(),
    }[co];
    if (p && a) p();
  }
  async doPdf(k) {
    if (!k.zyje()) return; this.doUi('komunikat', 'Zapisuję stronę jako PDF…');
    try { const d = await k.wc.printToPDF({ printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false, generateDocumentOutline: true }); await this.prog.pobieranie.gotowyPlik({ zrodlo: d, nazwa: `${(k.tytul || 'strona').slice(0, 90)}.pdf`, url: /^http/.test(k.url) ? k.url : '', prywatne: this.prywatne, okno: this }); this.pokazPobieranie(); } catch { this.doUi('komunikat', 'Tej strony nie da się zapisać jako PDF'); }
  }
  karta(id) { return this.karty.find((k) => k.id === id); }
  zoom(kier) {
    const kroki = [0.3, 0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3], wc = this.aktywna.wc, t = wc.getZoomFactor();
    wc.setZoomFactor(!kier ? 1 : kier > 0 ? kroki.find((z) => z > t + 0.01) || 3 : kroki.findLast((z) => z < t - 0.01) || 0.3);
    this.odswiez();
  }

  skrot(e, i) {
    if (i.type !== 'keyDown') return;
    const m = (i.control ? 'C' : '') + (i.shift ? 'S' : '') + (i.alt ? 'A' : '');
    const k = i.key.length === 1 ? i.key.toLowerCase() : i.key;
    if (m === 'CA') return; // AltGr: polskie znaki
    const mapa = {
      'C+t': ['nowa'], 'C+n': ['noweOkno'], 'CS+n': ['prywatne'], 'C+w': ['zamknij'], 'CS+t': ['przywroc'], 'C+r': ['odswiez'], '+F5': ['odswiez'], 'CS+r': ['odswiezMocno'], 'C+F5': ['odswiezMocno'],
      'A+ArrowLeft': ['wstecz'], 'A+ArrowRight': ['dalej'], 'C+d': ['zakladka'], 'CS+b': ['pasekZakladek'], 'C+p': ['drukuj'], 'CS+p': ['pdf'], 'C+o': ['otworzPlik'], 'C+h': ['otworz', 'historia'], 'CS+o': ['otworz', 'zakladki'],
      'C+=': ['zoom', 1], 'C++': ['zoom', 1], 'CS++': ['zoom', 1], 'C+-': ['zoom', -1], 'C+0': ['zoom', 0], '+F12': ['narzedzia'], 'CS+i': ['narzedzia'], '+F11': ['pelny'],
    };
    const klucz = `${m}+${k}`;
    let zrobione = true;
    if (this.podglad && ['+Escape', 'C+w'].includes(klucz)) { e.preventDefault(); return this.zamknijPodglad(); }
    if (mapa[klucz]) this.polecenie(...mapa[klucz]);
    else if (klucz === 'C+l' || klucz === '+F6' || klucz === 'A+d') this.doPaska();
    else if (klucz === 'C+f') { this.ui.webContents.focus(); this.doUi('szukaj'); }
    else if (klucz === 'C+j') this.doUi('panel', 'pobrane');
    else if (klucz === 'C+e') this.doUi('panel', 'eq');
    else if (klucz === 'CS+z') this.doUi('panel', 'zadania');
    else if (klucz === 'CS+l') this.doUi('panel', 'tlumacz');
    else if (klucz === 'CS+m') this.doUi('panel', 'muzyka');
    else if (klucz === 'C+Tab' || klucz === 'CS+Tab') { const n = this.karty.length; this.wybierz(this.karty[(this.karty.indexOf(this.aktywna) + (i.shift ? n - 1 : 1)) % n]); }
    else if (m === 'C' && k >= '1' && k <= '9') this.wybierz(k === '9' ? this.karty.at(-1) : this.karty[k - 1]);
    else if (klucz === '+Escape' && this.dymekD) this.dymekZamknij();
    else if (klucz === '+Escape' && this.aktywna?.laduje) this.polecenie('stop');
    else zrobione = false;
    if (zrobione && klucz !== '+Escape') e.preventDefault();
  }

  menuKarty(k) {
    if (!k) return;
    Menu.buildFromTemplate([
      { label: 'Odśwież', enabled: k.zyje(), click: () => k.wc.reload() },
      { label: k.przypieta ? 'Nie trzymaj w pamięci' : 'Nigdy nie usypiaj', click: () => { k.przypieta = !k.przypieta; } },
      { label: 'Powiel', click: () => this.nowaKarta({ url: k.url, po: k }) },
      { label: k.zyje() && k.wc.isAudioMuted() ? 'Włącz dźwięk' : 'Wycisz', click: () => this.polecenie('wycisz', k.id) },
      { type: 'separator' },
      { label: 'Zamknij', click: () => k.zamknij() },
      { label: 'Zamknij pozostałe', enabled: this.karty.length > 1, click: () => this.polecenie('zamknijInne', k.id) },
      { label: 'Przywróć zamkniętą', enabled: !!this.zamkniete.length, click: () => this.polecenie('przywroc') },
    ]).popup({ window: this.win });
  }
  menuStrony(k, p) {
    const wc = k.wc, m = [], kreska = () => m.length && m.at(-1).type !== 'separator' && m.push({ type: 'separator' });
    if (/^https?:/.test(p.linkURL)) {
      const w = this.prog.ochrona.sprawdz(p.linkURL);
      if (w.poziom !== 'ok') m.push({ label: w.poziom === 'grozna' ? '⚠ Niebezpieczny link' : '⚠ Podejrzany link', enabled: false });
      m.push({ label: 'Otwórz link w nowej karcie', click: () => this.nowaKarta({ url: p.linkURL, wTle: true, po: k }) });
      if (!this.prywatne) m.push({ label: 'Otwórz link w oknie prywatnym', click: () => this.prog.noweOkno({ prywatne: true, url: p.linkURL }) });
      m.push({ label: 'Przypomnij mi o tym linku za 2 godziny', visible: !this.prywatne, click: () => this.prog.narzedzia.przypomnijLink(this, p.linkURL, p.linkText) }, { label: 'Zapisz plik z linku', click: () => { this.prog.dokumenty.wprost.add(p.linkURL); wc.downloadURL(p.linkURL); } });
      m.push({ label: 'Kopiuj adres linku', click: () => clipboard.writeText(p.linkURL) });
      kreska();
    }
    if (p.mediaType === 'image' && p.srcURL) {
      m.push({ label: 'Otwórz obraz w nowej karcie', enabled: /^https?:/.test(p.srcURL), click: () => this.nowaKarta({ url: p.srcURL, po: k }) }, { label: 'Zapisz obraz', click: () => wc.downloadURL(p.srcURL) }, { label: 'Kopiuj obraz', click: () => wc.copyImageAt(p.x, p.y) });
      kreska();
    }
    if (p.isEditable) m.push({ role: 'undo', label: 'Cofnij' }, { role: 'cut', label: 'Wytnij' }, { role: 'copy', label: 'Kopiuj' }, { role: 'paste', label: 'Wklej' }, { role: 'selectAll', label: 'Zaznacz wszystko' });
    else if (p.selectionText.trim()) {
      const t = p.selectionText.trim();
      m.push({ role: 'copy', label: 'Kopiuj' }, { label: `Szukaj „${t.slice(0, 30)}${t.length > 30 ? '…' : ''}”`, click: () => this.nowaKarta({ url: this.prog.dane.szukaj(t), po: k }) }, { label: 'Przetłumacz zaznaczenie', click: () => this.doUi('narzedzie', { panel: 'tlumacz', tekst: t.slice(0, 5000) }) }, { label: 'Sprawdź, czy to nie oszustwo', click: () => this.doUi('narzedzie', { panel: 'ochrona', tekst: t.slice(0, 5000) }) }, { label: 'Zapisz jako notatkę', visible: !this.prywatne, click: () => { this.prog.zadania.notatka({ tytul: k.tytul || 'Notatka', tresc: t, url: /^http/.test(k.url) ? k.url : null }); this.doUi('komunikat', 'Notatka zapisana'); } });
    }
    if (!m.length) {
      const h = wc.navigationHistory;
      m.push({ label: 'Wstecz', enabled: h.canGoBack(), click: () => h.goBack() }, { label: 'Dalej', enabled: h.canGoForward(), click: () => h.goForward() }, { label: 'Odśwież', click: () => this.polecenie('odswiez') }, { type: 'separator' }, { label: 'Przetłumacz stronę', enabled: /^http/.test(k.url), click: () => this.prog.narzedzia.tlumaczStrone(k).catch((b) => this.doUi('komunikat', b.message)) }, { label: 'Zapisz jako PDF', click: () => this.doPdf(k) }, { label: 'Drukuj', click: () => wc.print() });
    }
    kreska();
    m.push({ label: 'Zbadaj element', click: () => wc.inspectElement(p.x, p.y) });
    Menu.buildFromTemplate(m).popup({ window: this.win });
  }
}
module.exports = { Okno };
