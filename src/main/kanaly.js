'use strict';
// Jedyne przejście między stronami, interfejsem i programem. Każdy kanał sprawdza, kto woła.
const { ipcMain } = require('electron');
const { parse } = require('tldts');
const { wewnetrzna } = require('./protokol');
const { WYSZUKIWARKI, YT } = require('./dane');
const { MARKI } = require('./marki');
const { wykryj } = require('./tlumacz');
const kontakty = require('./kontakty');

// Cofa do ostatniej zwykłej strony: omija ostrzeżenia i adres, który je wywołał.
function wrocBezpiecznie(k) {
  const h = k.wc.navigationHistory, zla = k.sprawa?.url;
  for (let i = h.getActiveIndex() - 1; i >= 0; i--) { const u = h.getEntryAtIndex(i)?.url; if (u && u !== zla && !/^ostoja:\/\/(zablokowana|bez-https|blad)\//.test(u)) return h.goToIndex(i); }
  k.idz('ostoja://nowa/');
}
const zeSieci = (u) => /^https?:/.test(u || '');

function kanaly(prog) {
  const { dane, ochrona } = prog;
  const oknoUi = (e) => prog.okna.find((o) => [o.ui, o.cel, o.dymek].some((v) => v.webContents === e.sender));
  ipcMain.on('polecenie', (e, co, arg) => { try { oknoUi(e)?.polecenie(co, arg); } catch (b) { console.error('polecenie', co, b); } });
  ipcMain.handle('podpowiedzi', (e, t) => (oknoUi(e) ? dane.podpowiedzi(String(t)) : []));
  // Błąd wraca jako { blad }, żeby interfejs pokazał zwykłe zdanie zamiast komunikatu technicznego.
  const wykonaj = async (f, co) => { try { return { w: await f() }; } catch (b) { if (b.name !== 'Error' || b.code) console.error(co, b); return { blad: b.name === 'Error' && !b.code ? b.message : 'Coś poszło nie tak. Spróbuj jeszcze raz.' }; } };
  ipcMain.handle('pytaj', (e, co, arg) => { const o = oknoUi(e); return o ? wykonaj(() => prog.narzedzia.czynnosci(o, o.aktywna)[co]?.(arg), co) : { blad: 'Brak dostępu' }; });

  // ---- ze stron internetowych: tylko główna ramka znanej karty ----
  const karta = (e) => { const k = prog.karty.get(e.sender.id); return k && zeSieci(e.senderFrame?.url) ? k : null; }, glowna = (e) => { const k = karta(e); return k && e.senderFrame === k.wc?.mainFrame ? k : null; };
  ipcMain.handle('linki', (e, adresy, pary) => {
    const w = []; if (!karta(e) || !Array.isArray(adresy)) return w;
    for (const a of adresy.slice(0, 600)) { const s = ochrona.sprawdz(String(a)); if (s.poziom !== 'ok') w.push({ adres: a, poziom: s.poziom, powod: s.powod }); }
    // Tekst linku pokazuje adres znanej firmy, a link prowadzi gdzie indziej.
    for (const [a, t] of (pary || []).slice(0, 200)) { const pokaz = parse(String(t).trim()).domain, cel = parse(String(a)).domain; if (!pokaz || !cel || pokaz === cel || w.some((x) => x.adres === a)) continue; const m = Object.entries(MARKI).find(([, d]) => d.includes(pokaz)); if (m && !m[1].includes(cel)) w.push({ adres: a, poziom: 'podejrzana', powod: `Napis pokazuje ${pokaz}, a link prowadzi do ${cel}.` }); }
    return w;
  });
  ipcMain.handle('kontakty', (e, l) => {
    const k = glowna(e); if (!k || !dane.ustawienia.kontakty || !Array.isArray(l)) return []; const w = [];
    for (const { typ, tekst } of l.slice(0, 300)) { const s = typ === 'email' ? kontakty.email(String(tekst).slice(0, 320), ochrona) : kontakty.telefon(String(tekst).slice(0, 40)); if (s.poziom !== 'ok') w.push({ typ, tekst, poziom: s.poziom, powod: s.powod }); }
    if (w.length) { const p = w[0]; k.belka({ id: 'kontakty', waga: 4, rodzaj: 'uwaga', tekst: `Miej się na baczności: ${w.length > 1 ? `podejrzanych kontaktów na tej stronie: ${w.length}. Pierwszy to ` : p.typ === 'email' ? 'na tej stronie jest podejrzany adres ' : 'na tej stronie jest podejrzany numer '}${p.tekst}. ${p.powod}`, przyciski: [{ tekst: 'Pokaż na stronie', zostaw: true, f: () => k.wc.send('pokaz-kontakt') }, { tekst: 'Zamknij' }] }); }
    return w;
  });
  ipcMain.on('puls', (e, dl, klucz) => { const k = glowna(e); if (k && k === k.okno.aktywna) { k.slowaKlucz = String(klucz || '').slice(0, 300); k.puls(+dl || 0); } });
  ipcMain.on('jezyk', (e, t, l) => { const k = glowna(e); if (k) prog.narzedzia.jezykStrony(k, String(t).slice(0, 4000), String(l).slice(0, 12)); });
  ipcMain.on('sekret', (e, w, rodzaj) => { e.returnValue = null; const k = karta(e); if (k && dane.ustawienia.wyciek) prog.wyciek.wpisano(k.wcId, k.url, w, rodzaj === 'karta' ? 'karta' : 'haslo'); });
  ipcMain.on('zatwierdzono', (e) => { const k = karta(e); if (k) prog.wyciek.zatwierdzono(k.wcId); });
  ipcMain.on('skopiowano', (e) => karta(e)?.schowek());
  ipcMain.handle('tlumacz-bloki', async (e, bloki, koniec) => {
    const k = glowna(e), t = k?.tlumaczenie; if (!t || !Array.isArray(bloki)) return null;
    try {
      const zw = bloki.filter((b) => !b.html).map((b) => b.t), ht = bloki.filter((b) => b.html).map((b) => b.t), [a, b] = [await prog.tlumacz.tlumacz(zw, t.z, t.na), await prog.tlumacz.tlumacz(ht, t.z, t.na, true)]; let i = 0, j = 0;
      if (koniec && k.tlumaczenie === t) { t.stan = 'gotowe'; prog.odswiezWszystkie(); } return bloki.map((x) => (x.html ? b[j++] : a[i++]));
    } catch (b) { if (k.tlumaczenie === t) { k.tlumaczenie = null; k.okno.doUi('komunikat', b.message); prog.odswiezWszystkie(); } return null; }
  });
  const reguly = (e, dom) => {
    const k = prog.karty.get(e.sender.id), url = e.senderFrame?.url; if (!k?.wc || !zeSieci(url)) return null;
    let host; try { host = new URL(k.wc.mainFrame === e.senderFrame ? url : k.url).hostname; } catch { return null; }
    const w = dane.bezReklam(host) ? null : prog.reklamy.kosmetyka(url, dom), c = dane.ustawienia.ciasteczka && !dane.ustawienia.bezReklamOff.includes(host) ? prog.okienka.kosmetyka(url, dom) : null;
    const r = w || c ? { style: [w?.style, c?.style].filter(Boolean).join('\n'), skrypty: [...(w?.skrypty || []), ...(c?.skrypty || [])] } : null;
    return dom ? r : { ...(r || {}), jest: !!r, yt: YT.test(host) && !dane.bezReklam(host), kontakty: dane.ustawienia.kontakty };
  };
  ipcMain.on('kosmetyka', (e) => { try { e.returnValue = reguly(e); } catch (b) { console.error('kosmetyka', b); e.returnValue = null; } });
  ipcMain.handle('kosmetyka-dom', (e, dom) => reguly(e, dom));

  // ---- ze stron wewnętrznych ostoja:// ----
  ipcMain.handle('strona', async (e, co, arg) => {
    const k = prog.karty.get(e.sender.id);
    if (!k || !wewnetrzna(e.senderFrame?.url) || e.senderFrame !== k.wc.mainFrame) throw new Error('Brak dostępu');
    const strona = new URL(e.senderFrame.url).hostname, { okno } = k;
    // Strona z dokumentem czyta obce pliki, więc dostaje wyłącznie czynności na tym jednym dokumencie.
    if (strona === 'dokument') return wykonaj(() => dokument(k, okno, new URL(e.senderFrame.url).searchParams.get('id'), co, arg), co);
    const p = {
      start: () => ({ prywatne: okno.prywatne, czeste: okno.prywatne ? [] : dane.czeste(), zakladki: dane.zakladki.pasek().zakladki.slice(0, 8), licznik: prog.licznik, szukarka: WYSZUKIWARKI[dane.ustawienia.wyszukiwarka]?.nazwa, listy: ochrona.daty, zadania: okno.prywatne ? [] : prog.zadania.otwarte().filter((z) => z.termin && z.termin < Date.now() + 864e5).slice(0, 4) }),
      idz: () => k.idz(dane.naAdres(String(arg))), historia: () => dane.historia(String(arg || '')), usunHistorie: () => dane.usunZHistorii(String(arg)), wyczyscHistorie: () => dane.wyczyscHistorie(),
      wyczysc: async () => { dane.wyczyscHistorie(); await okno.ses.clearData(); }, sprawa: () => k.sprawa,
      wroc: () => wrocBezpiecznie(k), ponow: () => k.sprawa && k.idz(k.sprawa.url),
      mimoWszystko: () => { const s = k.sprawa; if (!s) return; if (strona === 'zablokowana') ochrona.przepusc(s.host); else if (strona === 'bez-https') prog.bezHttps.add(s.host); else return; k.idz(s.url); },
    };
    return wykonaj(() => (p[co] || prog.narzedzia.czynnosci(okno, k)[co])?.(arg), co);
  });
  async function dokument(k, okno, id, co, arg) {
    const d = prog.dokumenty.wez(id); if (!d || d.prywatne !== okno.prywatne) throw new Error('Tego dokumentu już nie ma. Otwórz go jeszcze raz.');
    const p = {
      opis: () => ({ ...prog.dokumenty.opis(d), wPodgladzie: !!k.wPodgladzie, na: dane.ustawienia.tlumaczNa, jezyki: undefined }), zapisz: () => prog.dokumenty.zapisz(d, okno).then(() => okno.pokazPobieranie()), zapiszZmieniony: () => prog.dokumenty.zapisz(d, okno, { dane: arg.dane, nazwa: String(arg.nazwa).slice(0, 200) }).then(() => okno.pokazPobieranie()),
      program: () => prog.dokumenty.wProgramie(d, okno), karta: () => okno.podgladDoKarty(), okno: () => okno.podgladDoOkna(), zamknij: () => (k.wPodgladzie ? okno.zamknijPodglad() : k.zamknij()),
      // Tylko publiczny adres i tylko po kliknięciu: serwer Microsoftu sam pobiera wtedy plik.
      bezKonta: () => { if (!d.url || d.prywatne) throw new Error('Ten dokument nie ma publicznego adresu.'); okno.zamknijPodglad(); okno.nowaKarta({ url: `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(d.url)}` }); },
      edytuj: async () => { const w = await prog.chmura.edytuj(arg, d, okno); if (w.recznie) { await prog.dokumenty.zapisz(d, okno); okno.zamknijPodglad(); okno.nowaKarta({ url: w.recznie }); okno.pokazPobieranie(true); okno.doUi('komunikat', 'Przeciągnij plik z panelu Pobrane na tę stronę'); return; } if (k.wPodgladzie) okno.zamknijPodglad(); if (/^https:/.test(w.url)) okno.nowaKarta({ url: w.url }); },
      jezyki: () => prog.tlumacz.jezyki(), wykryj: () => wykryj(String(arg).slice(0, 4000)), tlumacz: () => prog.tlumacz.tlumacz(arg.teksty.map(String), arg.z, arg.na, !!arg.html),
    };
    if (!Object.hasOwn(p, co)) throw new Error('Brak dostępu'); return p[co]();
  }
}
module.exports = { kanaly };
