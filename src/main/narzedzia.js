'use strict';
// Jedna lista czynności dla bocznego paska i stron wewnętrznych.
const fs = require('node:fs');
const { app, dialog, clipboard, nativeImage } = require('electron');
const { parse } = require('tldts');
const { WYSZUKIWARKI, PASEK } = require('./dane');
const { zHtml, zChromium, przegladarki } = require('./zakladki');
const { rozumiej } = require('./zadania');
const { streszcz, WYCIAG } = require('./streszczenie');
const { wykryj, NAZWY } = require('./tlumacz');
const { serwis } = require('./muzyka');
const skorki = require('./skorki');
const kontakty = require('./kontakty');
const H = 3600e3;

const USTAWIENIA = {
  wyszukiwarka: (v) => v in WYSZUKIWARKI, skorka: (v) => v === 'system' || v === 'wlasna' || v in skorki.GOTOWE, animacje: (v) => ['pelne', 'spokojne', 'brak'].includes(v), uspienie: (v) => ['oszczednie', 'normalnie', 'nigdy'].includes(v), tlumaczNa: (v) => v in NAZWY,
  bezReklamOff: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), bezTlumaczenia: (v) => Array.isArray(v) && v.every((x) => x in NAZWY),
  wlasnaSkorka: (v) => ['tlo', 'pasek', 'akcent'].every((k) => skorki.KOLOR.test(v?.[k])) && v.rog >= 0 && v.rog <= 20,
  ...Object.fromEntries(['reklamy', 'reklamyYT', 'okienka', 'ciasteczka', 'https', 'przywracaj', 'kontakty', 'wyciek', 'czytanie', 'podglad', 'tlumacz', 'pasekZakladek', 'pasekNarzedzi'].map((k) => [k, (v) => typeof v === 'boolean'])),
};

class Narzedzia {
  constructor(prog) { this.prog = prog; this.czytane = new Set(); }
  start() {
    const { prog } = this; this.przypominaj(); setInterval(() => this.przypominaj(), 20e3).unref();
    const obieg = () => prog.maskotka.przegladaj().then(() => prog.odswiezWszystkie()).catch(() => {}); setTimeout(obieg, 20e3).unref(); setInterval(obieg, 30 * 60e3).unref();
    setInterval(() => this.cynk(), 60e3).unref();
    // Przedstawia się raz, chwilę po starcie.
    if (prog.maskotka.s.zgoda === null) setTimeout(() => prog.okna.find((o) => !o.prywatne)?.dymekPokaz({ typ: 'hej' }), 25e3).unref();
  }
  cynk() { const o = this.prog.okna[0]; if (!o || o.prywatne || o.dymekD || o.podglad || !o.win.isFocused()) return; const a = this.prog.maskotka.coPowiedziec(); if (a) { a.widziana = true; o.dymekPokaz({ typ: 'wiesc', url: a.url, tytul: a.tytul, powod: a.powod, host: parse(a.url).domain }); } }

  // ---- zadania i czytanie ----
  przypominaj() {
    const { prog } = this;
    for (const z of prog.zadania.doPrzypomnienia()) {
      const otworz = (o) => (z.url ? o.nowaKarta({ url: z.url }) : o.doUi('panel-pokaz', 'zadania'));
      prog.powiadom({ tytul: z.tytul, tresc: z.strona && z.strona !== z.tytul ? z.strona : 'Przypomnienie z Ostoi', klik: otworz });
      const k = prog.okna.find((o) => !o.prywatne)?.aktywna;
      k?.belka({ id: 'zadanie-' + z.id, rodzaj: 'zadanie', waga: 5, tekst: `Przypomnienie: ${z.tytul}`, przyciski: [...(z.url ? [{ tekst: 'Otwórz stronę', glowny: true, f: () => otworz(k.okno) }] : []), { tekst: 'Zrobione', f: () => { prog.zadania.zrobione(z.id); prog.odswiezWszystkie(); } }, { tekst: 'Za godzinę', f: () => { prog.zadania.odloz(z.id, H); prog.odswiezWszystkie(); } }] });
    }
    prog.odswiezWszystkie();
  }
  przypomnijLink(okno, url, tekst) { this.prog.zadania.dodaj({ tytul: `Obejrzyj: ${tekst || url}`.slice(0, 200), url, strona: tekst || '', termin: Date.now() + 2 * H }); okno.doUi('komunikat', 'Przypomnę za 2 godziny'); this.prog.odswiezWszystkie(); }
  dlugoCzyta(k) {
    const { dane } = this.prog; if (!dane.ustawienia.czytanie || k.okno.prywatne || this.czytane.has(k.url) || dane.czyZakladka(k.url)) return; this.czytane.add(k.url);
    const p = dane.zakladki.podpowiedz({ url: k.url, tytul: k.tytul, slowaKlucz: k.slowaKlucz }), gdzie = p.nazwa;
    k.belka({ id: 'czytanie', waga: 1, tekst: gdzie ? `Czytasz to już chwilę. Zapisać w folderze „${gdzie}”?` : 'Czytasz to już chwilę. Zapisać w zakładkach?', przyciski: [{ tekst: 'Zapisz', glowny: true, f: () => this.zapiszSzybko(k).then(() => k.okno.doUi('komunikat', gdzie ? `Zapisano w „${gdzie}”` : 'Zapisano w zakładkach')) }, { tekst: 'Przypomnij jutro', f: () => { this.prog.zadania.dodaj({ tytul: `Doczytaj: ${k.tytul}`, url: k.url, strona: k.tytul, termin: rozumiej('jutro o 18').termin }); k.okno.doUi('komunikat', 'Przypomnę jutro o 18:00'); this.prog.odswiezWszystkie(); } }, { tekst: 'Nie teraz' }] });
  }
  async wyciag(k) { if (!k?.zyje() || !/^https?:/.test(k.url)) throw new Error('Otwórz najpierw stronę z tekstem.'); return Promise.race([k.wc.executeJavaScriptInIsolatedWorld(999, [{ code: WYCIAG }]), new Promise((_, z) => setTimeout(() => z(new Error('Strona nie odpowiada.')), 6000))]); }
  async zapiszSzybko(k) {
    const { dane } = this.prog; if (!/^https?:/.test(k.url)) throw new Error('Tej strony nie da się dodać do zakładek.');
    const jest = dane.zakladki.znajdz(k.url); if (jest) return { z: jest, nowa: false, podpowiedz: null };
    const w = await this.wyciag(k).catch(() => ({})), p = dane.zakladki.podpowiedz({ url: k.url, tytul: k.tytul, opis: w.opis, slowaKlucz: w.slowaKlucz, tresc: w.tresc });
    const id = dane.zakladki.dodaj({ url: k.url, tytul: k.tytul || k.url, folder: p.folder || (p.nowy ? dane.zakladki.folder(p.nowy) : null), tagi: p.tagi, opis: w.opis, ikona: k.ikona, tresc: k.okno.prywatne ? '' : w.tresc }); this.prog.odswiezWszystkie();
    return { z: dane.zakladki.wez(id), nowa: true, podpowiedz: p };
  }
  async punkty(k) { const w = await this.wyciag(k), s = streszcz(w); return { tytul: w.tytul, url: k.url, ...s }; }

  // ---- tłumaczenie strony ----
  async tlumaczStrone(k, na) {
    const u = this.prog.dane.ustawienia; na ||= u.tlumaczNa; if (!k.zyje() || !/^https?:/.test(k.url)) throw new Error('Tej strony nie da się przetłumaczyć.');
    const w = await k.wc.executeJavaScriptInIsolatedWorld(999, [{ code: '({ t: (document.body?.innerText || "").slice(0, 4000), l: document.documentElement.lang })' }]), z = wykryj(w.t, w.l);
    if (!z) throw new Error('Nie udało się rozpoznać języka tej strony.'); if (z === na) throw new Error(`Ta strona jest już po ${doJ(na)}.`);
    await this.prog.tlumacz.droga(z, na); k.zdejmijBelke('tlumacz'); k.tlumaczenie = { z, na, stan: 'trwa' }; k.wc.send('tlumacz', { z, na }); this.prog.odswiezWszystkie(); return k.tlumaczenie;
  }
  oryginal(k) { k.tlumaczenie = null; if (k.zyje()) k.wc.send('tlumacz', null); this.prog.odswiezWszystkie(); }
  // Strona zgłasza swój język; proponujemy tłumaczenie, gdy jest obcy.
  jezykStrony(k, tekst, lang) {
    const u = this.prog.dane.ustawienia; if (!u.tlumacz || k.tlumaczenie || !/^https?:/.test(k.url)) return; const j = wykryj(tekst, lang); if (!j || j === u.tlumaczNa || u.bezTlumaczenia.includes(j) || !(j in NAZWY)) return;
    k.belka({ id: 'tlumacz', waga: 0, tekst: `Ta strona jest po ${doJ(j)}.`, przyciski: [{ tekst: `Przetłumacz na ${NAZWY[u.tlumaczNa]}`, glowny: true, f: () => this.tlumaczStrone(k).catch((e) => k.okno.doUi('komunikat', e.message)) }, { tekst: `Nie pytaj o ${NAZWY[j]}`, f: () => this.prog.dane.ustaw({ bezTlumaczenia: [...u.bezTlumaczenia, j] }) }, { tekst: 'Zamknij' }] });
  }

  czynnosci(okno, k) {
    const { prog } = this, { dane, zadania, ochrona, maskotka, straznik, przeglad, tlumacz } = prog, zak = dane.zakladki, od = prog.odtwarzacz, m = od.m, pr = okno.prywatne, zm = (w) => { prog.odswiezWszystkie(); return w; };
    const nieP = () => { if (pr) throw new Error('W oknie prywatnym nic nie zapisujemy. Otwórz zwykłe okno.'); };
    return {
      // zakładki
      zapiszSzybko: () => { nieP(); return this.zapiszSzybko(k).then((w) => ({ ...w, foldery: zak.foldery().map((f) => ({ id: f.id, nazwa: zak.sciezka(f.id) })), tagi: zak.tagi().slice(0, 30).map((t) => t.nazwa) })); },
      zakladki: (a) => ({ lista: zak.lista({ ...a, ochrona }).slice(0, 1500).map(({ id, url, tytul, folder, tagi, notatka, ikona, dodano, wizyty, naPotem, stan }) => ({ id, url, tytul, folder, tagi, notatka, ikona, dodano, wizyty, naPotem, stan })), foldery: zak.foldery(), tagi: zak.tagi(), liczniki: a?.bezLicznikow ? null : zak.liczniki(ochrona) }),
      pasekZakladek: () => zak.pasek(), zmienZakladke: ({ id, nowyFolder, ...z }) => { if (nowyFolder) z.folder = zak.folder(nowyFolder); zak.zmien(id, z); return zm(); }, usunZakladki: (ids) => zm(zak.usun(ids)), przywrocZakladki: (ids) => zm(zak.przywroc(ids)),
      nowyFolder: ({ nazwa, rodzic }) => zm(zak.folder(nazwa, rodzic ?? null)), zmienFolder: ({ id, ...z }) => zm(zak.zmienFolder(id, z)), usunFolder: (id) => zm(zak.usunFolder(id)),
      planPorzadkow: () => zak.planPorzadkow(), zastosujPlan: (p) => zm(zak.zastosujPlan(p)), scalDuplikaty: () => zm(zak.scalDuplikaty()), sprawdzLinki: () => zak.sprawdzLinki(prog.siec, ochrona).then(zm),
      przegladarki: () => przegladarki().map((x, i) => ({ i, nazwa: x.nazwa })), importuj: (i) => { if (i == null) { const w = dialog.showOpenDialogSync(okno.win, { properties: ['openFile'], filters: [{ name: 'Zakładki', extensions: ['html', 'htm', 'json'] }] }); if (!w) return null; const t = fs.readFileSync(w[0], 'utf8'); return zm(zak.importuj(/^\s*\{/.test(t) ? zChromium(t) : zHtml(t))); } return zm(zak.importuj(zChromium(fs.readFileSync(przegladarki()[i].plik, 'utf8')))); },
      eksportuj: () => { const p = dialog.showSaveDialogSync(okno.win, { defaultPath: 'zakladki-ostoja.html' }); if (p) fs.writeFileSync(p, zak.eksport()); return !!p; },
      // zadania i notatki
      zadania: () => ({ otwarte: zadania.otwarte(), gotowe: zadania.gotowe().slice(0, 50), notatki: zadania.notatki().map((n) => ({ ...n, tresc: n.tresc.slice(0, 20000) })), strona: /^https?:/.test(k?.url || '') ? { url: k.url, tytul: k.tytul } : null }),
      noweZadanie: async ({ tekst, zeStrona }) => {
        nieP(); const r = rozumiej(tekst), s = /^https?:/.test(k?.url || '') && (zeStrona || /\b(t[ęeąa]|tej|to)\b.*\b(stron|artyku|film)/i.test(tekst) || /^(obejrz|przeczyt|doczyt|wr[óo][ćc])/i.test(r.tytul)) ? { url: k.url, strona: k.tytul } : {};
        if (r.akcja && k) { const p = await this.punkty(k); if (!p.punkty.length) throw new Error('Na tej stronie jest za mało tekstu.'); const id = zadania.notatka({ tytul: p.tytul, tresc: p.punkty.map((x) => `• ${x.tekst}`).join('\n'), url: k.url }); return zm({ notatka: id }); }
        return zm({ zadanie: zadania.wez(zadania.dodaj({ ...r, ...s })) });
      },
      rozumiej: (t) => rozumiej(t), zadanieZrobione: ({ id, tak = true }) => { zadania.zrobione(id, tak); okno.karty.forEach((x) => x.zdejmijBelke('zadanie-' + id)); return zm(); }, zadanieUsun: (id) => zm(zadania.usun(id)), zadanieOdloz: ({ id, ms }) => zm(zadania.odloz(id, ms)), zadanieZmien: ({ id, ...z }) => zm(zadania.zmien(id, z)),
      notatka: (n) => { nieP(); return zm(zadania.notatka(n)); }, notatkaUsun: (id) => zm(zadania.usunNotatke(id)), punkty: () => this.punkty(k),
      otworz: (url) => { if (/^(https?:|ostoja:)/.test(url)) okno.nowaKarta({ url }); }, idzUi: (url) => okno.aktywna.idz(dane.naAdres(String(url))), kopiuj: (t) => clipboard.writeText(String(t)), strona: (n) => okno.otworzWewn(n),
      // tłumacz
      jezyki: async () => ({ lista: await tlumacz.jezyki(), na: dane.ustawienia.tlumaczNa, strona: k?.tlumaczenie || null }), tlumaczStrone: (a) => this.tlumaczStrone(k, a?.na), oryginal: () => this.oryginal(k),
      tlumaczTekst: async ({ tekst, z, na }) => { tekst = String(tekst).slice(0, 20000); na ||= dane.ustawienia.tlumaczNa; z ||= wykryj(tekst); if (!z) throw new Error('Nie rozpoznano języka. Wybierz go z listy.'); if (z === na) na = na === 'pl' ? 'en' : 'pl'; const w = await tlumacz.tlumacz(tekst.split('\n'), z, na); return { tekst: w.join('\n'), z, na }; },
      // ochrona
      sprawdzTekst: (t) => kontakty.wiadomosc(t, ochrona), przeglad: () => ({ ...przeglad.widok(), blokady: { reklamy: dane.ustawienia.reklamy, reklamyYT: dane.ustawienia.reklamyYT, okienka: dane.ustawienia.okienka, ciasteczka: dane.ustawienia.ciasteczka } }), przegladUruchom: () => przeglad.uruchom(),
      przegladAkcja: async (co) => { if (co === 'ciasteczka') return przeglad.usunCiasteczka(); if (co === 'zgody') { prog.sesjaStron.ostojaZgody.clear(); return przeglad.uruchom(); } if (co === 'listy') { await prog.aktualizacje.obieg(true); return przeglad.uruchom(); } },
      // muzyka
      muzyka: () => ({ playlisty: m.d.playlisty, teraz: od.widok(), strona: /^https?:/.test(k?.url || '') && k !== od.karta ? { url: k.url, tytul: k.tytul, serwis: serwis(k.url)?.id !== 'inne' ? serwis(k.url)?.nazwa : null } : null }), muzykaDodaj: async ({ lista, url }) => { nieP(); return zm(await m.dodaj(lista, url || k.url)); },
      muzykaNowa: (n) => zm(m.nowa(n)), muzykaUsunListe: (id) => zm(m.usunListe(id)), muzykaNazwa: ({ id, nazwa }) => zm(m.zmienNazwe(id, nazwa)), muzykaUsun: ({ lista, id }) => zm(m.usun(lista, id)), muzykaPrzesun: ({ lista, id, na }) => zm(m.przesun(lista, id, na)), muzykaGraj: ({ lista, id }) => zm(od.graj(okno, lista, id)), muzykaSteruj: ({ co, arg }) => od.steruj(co, arg).then(zm),
      // Tropek
      tropek: () => maskotka.widok(), tropekZgoda: (t) => { maskotka.zgoda(t); if (t) maskotka.przegladaj().then(zm); return zm(); }, tropekUstaw: (z) => { maskotka.ustaw(z); if (z.kanaly || z.sledzone) maskotka.przegladaj().then(zm); return zm(); }, tropekZapomnij: (s) => zm(maskotka.zapomnij(s)), tropekReakcja: ({ powod, dobra, url }) => zm(maskotka.reakcja(powod, dobra, url)),
      tropekKlik: () => { const s = okno.dymekD; if (s) return okno.dymekZamknij(); if (maskotka.s.zgoda === null) return okno.dymekPokaz({ typ: 'hej' }); return this.tropekNaStronie(k).then((w) => { const a = w.length ? null : maskotka.wiesci.find((x) => !x.widziana); if (a) a.widziana = true; okno.dymekPokaz(w.length ? { typ: 'strona', linki: w } : a ? { typ: 'wiesc', url: a.url, tytul: a.tytul, powod: a.powod, host: parse(a.url).domain } : { typ: 'cisza', uczy: maskotka.s.zgoda && !maskotka.nauczona(), zgoda: maskotka.s.zgoda }); prog.odswiezWszystkie(); }); },
      // płynność
      plynnosc: () => straznik.widok(), przyspiesz: () => straznik.przyspiesz().then(zm), wyczyscCache: () => straznik.wyczyscCache(),
      // ustawienia
      ustawienia: () => ({ ...dane.ustawienia, eq: undefined, wyszukiwarki: Object.entries(WYSZUKIWARKI).map(([id, w]) => ({ id, nazwa: w.nazwa })), skorki: Object.entries(skorki.GOTOWE).map(([id, s]) => ({ id, ...s })), jezykiNazwy: NAZWY, listy: ochrona.daty, reklamyData: prog.reklamy.data, wersja: app.getVersion(), nowaWersja: prog.nowaWersja, chromium: process.versions.chrome, folder: prog.pobieranie.folderDocelowy(), chmura: prog.chmura.stan() }),
      ustaw: (arg) => { for (const [n, v] of Object.entries(arg)) if (USTAWIENIA[n]?.(v)) dane.ustaw({ [n]: n === 'wlasnaSkorka' ? { ...dane.ustawienia.wlasnaSkorka, tlo: v.tlo, pasek: v.pasek, akcent: v.akcent, rog: Math.round(v.rog) } : v }); if ('skorka' in arg || 'wlasnaSkorka' in arg) prog.nowaSkorka(); return zm(); },
      tapeta: (tak) => { if (tak) { const w = dialog.showOpenDialogSync(okno.win, { properties: ['openFile'], filters: [{ name: 'Obrazy', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] }); if (!w) return; const n = nativeImage.createFromPath(w[0]), r = n.getSize(); fs.writeFileSync(dane.p('tapeta'), n.isEmpty() ? fs.readFileSync(w[0]) : (r.width > 2560 ? n.resize({ width: 2560, quality: 'best' }) : n).toJPEG(86)); } dane.ustaw({ wlasnaSkorka: { ...dane.ustawienia.wlasnaSkorka, tapeta: !!tak } }); prog.nowaSkorka(); },
      pobieranieUstaw: (z) => prog.pobieranie.ustaw(z), pobieranieFolder: () => prog.pobieranie.wybierzFolder(okno.win), pobierzAdresy: (t) => prog.pobieranie.dodaj(t, okno.ses), odswiezListy: () => prog.aktualizacje.obieg(true), odlaczChmure: (x) => prog.chmura.odlacz(x),
    };
  }
  async tropekNaStronie(k) { if (!k?.zyje() || k.okno.prywatne || !/^https?:/.test(k.url)) return []; const l = await k.wc.executeJavaScriptInIsolatedWorld(999, [{ code: `[...document.querySelectorAll('a[href^="http"]')].slice(0, 800).map((a) => ({ url: a.href, tekst: (a.innerText || a.title || '').slice(0, 220) }))` }]).catch(() => []); return this.prog.maskotka.naStronie(l, k.url); }
}
const PO = { pl: 'polsku', en: 'angielsku', de: 'niemiecku', uk: 'ukraińsku', cs: 'czesku', fr: 'francusku', es: 'hiszpańsku', it: 'włosku', pt: 'portugalsku', ru: 'rosyjsku', nl: 'niderlandzku', sk: 'słowacku', sv: 'szwedzku', da: 'duńsku', nb: 'norwesku', fi: 'fińsku', hu: 'węgiersku', ro: 'rumuńsku', bg: 'bułgarsku', lt: 'litewsku', lv: 'łotewsku', et: 'estońsku', tr: 'turecku', el: 'grecku', ja: 'japońsku', zh: 'chińsku', ko: 'koreańsku', ar: 'arabsku', hr: 'chorwacku', sl: 'słoweńsku', ca: 'katalońsku', fa: 'persku', hi: 'hindi', id: 'indonezyjsku', vi: 'wietnamsku', is: 'islandzku' };
const doJ = (j) => PO[j] || NAZWY[j] || j;
module.exports = { Narzedzia, PASEK };
