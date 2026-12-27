'use strict';
// Ocena adresów e-mail, numerów telefonu i całych wiadomości. Działa lokalnie.
const dns = require('node:dns').promises;
const { parse } = require('tldts');
const { MARKI, podrobka } = require('./marki');

const DARMOWE = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'icloud.com', 'proton.me', 'protonmail.com', 'wp.pl', 'o2.pl', 'onet.pl', 'op.pl', 'interia.pl', 'interia.eu', 'poczta.fm', 'gazeta.pl', 'tlen.pl', 'vp.pl', 'autograf.pl', 'buziaczek.pl', 'gmx.com', 'gmx.de', 'mail.ru', 'yandex.ru', 'yandex.com', 'aol.com', 'mail.com']);
const EMAIL = /[a-z0-9._%+-]{1,64}@(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}/gi;
// Kierunki powtarzające się w oszustwach „na oddzwonienie”.
const KIERUNKI = { 225: 'Wybrzeże Kości Słoniowej', 243: 'DR Konga', 222: 'Mauretania', 216: 'Tunezja', 53: 'Kuba', 232: 'Sierra Leone', 252: 'Somalia', 235: 'Czad', 228: 'Togo', 229: 'Benin', 242: 'Kongo', 257: 'Burundi', 269: 'Komory', 675: 'Papua-Nowa Gwinea', 677: 'Wyspy Salomona', 678: 'Vanuatu', 674: 'Nauru', 682: 'Wyspy Cooka', 685: 'Samoa', 686: 'Kiribati', 881: 'telefonia satelitarna', 882: 'sieci międzynarodowe', 883: 'sieci międzynarodowe', 979: 'międzynarodowe numery premium', 1876: 'Jamajka', 1809: 'Dominikana', 1473: 'Grenada', 1649: 'Turks i Caicos' };
const PL = new Set('12 13 14 15 16 17 18 22 23 24 25 26 29 32 33 34 39 41 42 43 44 45 46 47 48 50 51 52 53 54 55 56 57 58 59 60 61 62 63 65 66 67 68 69 70 71 72 73 74 75 76 77 78 79 80 81 82 83 84 85 86 87 88 89 91 94 95'.split(' '));
const ok = (opis) => ({ poziom: 'ok', opis }), uwaga = (powod) => ({ poziom: 'podejrzana', powod }), zle = (powod) => ({ poziom: 'grozna', powod });

function email(adres, ochrona) {
  const [lok, dom] = adres.toLowerCase().split('@');
  const d = parse(dom);
  if (!lok || !d.domain || !d.isIcann) return uwaga('Taka domena nie istnieje, więc adres jest zmyślony.');
  const listy = ochrona.naLiscie(dom, '/', true);
  if (listy.some((l) => l !== 'spam' && l !== 'jednorazowe')) return zle('Domena tego adresu jest na liście oszustw lub szkodliwych stron.');
  const p = podrobka(d.domainWithoutSuffix, d.domain);
  if (p) return uwaga(`Domena „${d.domain}” udaje markę „${p}”.`);
  const slowa = (lok + '.' + d.domainWithoutSuffix).split(/[^a-z0-9]+/);
  for (const [marka, domeny] of Object.entries(MARKI)) {
    if (!slowa.some((s) => s === marka || (marka.length > 4 && s.startsWith(marka))) || domeny.includes(d.domain)) continue;
    if (DARMOWE.has(d.domain)) return uwaga(`Firma „${marka}” nie pisze z darmowej skrzynki ${d.domain}.`);
    if (d.domainWithoutSuffix.split('-').includes(marka)) return uwaga(`Domena „${d.domain}” nie należy do firmy „${marka}”.`);
  }
  if (listy.includes('jednorazowe')) return uwaga('To jednorazowa skrzynka, która znika po krótkim czasie. Nadawca nie chce, żeby dało się go odnaleźć.');
  if (listy.includes('spam')) return uwaga('Z tej domeny wysyłano spam.');
  return ok(DARMOWE.has(d.domain) ? 'Darmowa skrzynka. Każdy może taką założyć na dowolne nazwisko.' : 'Brak oznak oszustwa.');
}

function telefon(tekst) {
  let n = String(tekst).replace(/^tel:/i, '').replace(/[^\d+]/g, ''), zagr = false;
  if (n.startsWith('00')) n = '+' + n.slice(2);
  if (n.startsWith('+48')) n = n.slice(3); else if (n.startsWith('+')) { zagr = true; n = n.slice(1); } else if (n.length === 11 && n.startsWith('48')) n = n.slice(2);
  if (zagr) {
    const k = Object.keys(KIERUNKI).sort((a, b) => b.length - a.length).find((x) => n.startsWith(x));
    if (k) return uwaga(`Numer zagraniczny (${KIERUNKI[k]}), kierunek częsty w oszustwach „na oddzwonienie”. Połączenie może dużo kosztować.`);
    return n.length < 7 || n.length > 15 ? uwaga('Numer ma złą długość.') : ok('Numer zagraniczny. Sprawdź koszt, zanim zadzwonisz.');
  }
  if (/^7\d{3,4}$/.test(n)) return uwaga(`SMS premium. Wysłanie kosztuje około ${n[1] === '0' ? '0,62' : (n[1] * 1.23).toFixed(2).replace('.', ',')} zł z VAT.`);
  if (/^9[1-2]\d{3}$/.test(n)) return uwaga(`SMS premium. Wysłanie kosztuje około ${(n.slice(1, 3) * 1.23).toFixed(2).replace('.', ',')} zł z VAT.`);
  if (n.length < 9) return ok('Numer krótki lub specjalny.');
  if (n.length !== 9) return uwaga('Numer ma złą liczbę cyfr.');
  if (n.startsWith('70')) return uwaga('Numer o podwyższonej opłacie. Minuta może kosztować kilka złotych.');
  if (n.startsWith('800')) return ok('Bezpłatna infolinia.');
  if (/^80[14]/.test(n)) return ok('Infolinia, płatna według cennika operatora.');
  if (!PL.has(n.slice(0, 2))) return uwaga('Taki numer nie występuje w polskiej numeracji. Mógł zostać podrobiony.');
  return ok('Numer wygląda zwyczajnie. Oszust może jednak podszyć się pod dowolny numer.');
}

const ZWROTY = [
  [/dop[łl]a[ćct]|niedop[łl]at|op[łl]at[aęy] (celn|za przesy)/i, 'Prośba o drobną dopłatę to najczęstszy początek wyłudzenia danych karty.'],
  [/(paczk|przesy[łl]k)\S*[^.]{0,60}(wstrzyman|zatrzyman|nie mog|problem|b[łl][ęe]dny adres)/i, 'Wiadomość o wstrzymanej paczce. Sprawdź ją w aplikacji przewoźnika, nie przez link.'],
  [/(kont\S*|kart\S*|dost[ęe]p\S*)[^.]{0,40}(zablokowan|zawieszon|wygas)/i, 'Straszenie blokadą konta ma wymusić pośpiech.'],
  [/kod\S* blik|blik\S*[^.]{0,30}kod/i, 'Nikt uczciwy nie prosi o kod BLIK w wiadomości.'],
  [/anydesk|teamviewer|rustdesk|quicksupport/i, 'Prośba o program do zdalnej pomocy: oszust może przejąć komputer i konto w banku.'],
  [/(gwarantowan\S* zysk|zysk\S* gwarant|inwestycj\S*[^.]{0,40}(zysk|zarob)|kryptowalut\S*[^.]{0,40}zysk)/i, 'Obietnica pewnego zysku to znak fałszywej inwestycji.'],
  [/(cze[śs][ćc] |hej |hey )?(mamo|tato)[^.]{0,60}(telefon|numer)/i, 'Metoda „na dziecko”: zadzwoń na stary numer bliskiej osoby i sprawdź.'],
  [/(natychmiast|pilnie|w ci[ąa]gu (24|12|48) ?(h|godz)|ostatnie wezwanie|dzi[śs] up[łl]ywa)/i, 'Wiadomość pogania. Pośpiech ma odebrać czas na sprawdzenie.'],
  [/(has[łl]\S*|pesel|numer karty|cvv|cvc)[^.]{0,40}(poda|wpisz|potwierd|zweryfik)|(poda|wpisz|potwierd|zweryfik)\S*[^.]{0,40}(has[łl]|pesel|numer karty|cvv|cvc)/i, 'Prośba o hasło, PESEL lub dane karty.'],
  [/komornik|prokuratur|policj\S*[^.]{0,40}(zap[łl]a|przelew)|mandat[^.]{0,30}(link|zap[łl]a)/i, 'Powoływanie się na urząd. Prawdziwe wezwania nie przychodzą SMS-em z linkiem.'],
];

// Analiza wklejonej wiadomości.
async function wiadomosc(tekst, ochrona, { siec = true } = {}) {
  tekst = String(tekst).slice(0, 20000);
  const poz = [], reszta = tekst.replace(EMAIL, (a) => { poz.push({ typ: 'E-mail', tekst: a, ...email(a, ochrona) }); return ' '; })
    .replace(/(?:https?:\/\/|www\.)[^\s<>"')]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,24}(?:\/[^\s<>"')]*)?/gi, (a) => {
      a = a.replace(/[.,;:!?]+$/, '');
      if (!/^https?:/i.test(a) && !parse(a).isIcann) return a;
      const url = /^https?:/i.test(a) ? a : 'https://' + a, w = ochrona.sprawdz(url);
      const skrot = /^(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|goo\.gl|rebrand\.ly|shorturl\.at|t\.ly|ow\.ly|s\.id)$/i.test(parse(url).hostname || '');
      poz.push({ typ: 'Link', tekst: a, ...(w.poziom !== 'ok' ? { poziom: w.poziom, powod: w.powod + (w.zrodlo ? ` Źródło: ${w.zrodlo}.` : '') } : skrot ? uwaga('Skrócony link ukrywa, dokąd prowadzi.') : ok('Nie ma go na listach zagrożeń. Nowe oszustwa trafiają tam z opóźnieniem.')) });
      return ' ';
    });
  for (const m of reszta.matchAll(/(?<![\d,.])(?:(?:\+|00)\d{1,3}[ -]?)?(?:\(?\d{2,4}\)?[ -]?){2,5}\d{0,4}(?![\d,.]\d)/g)) {
    const c = m[0].replace(/\D/g, ''); if (c.length < 9 || c.length > 15) continue;
    poz.push({ typ: 'Telefon', tekst: m[0].trim(), ...telefon(m[0]) });
  }
  for (const m of reszta.matchAll(/(?:sms\S*|numer|nr)\D{0,40}\b([79]\d{3,4})\b/gi)) poz.push({ typ: 'SMS', tekst: m[1], ...telefon(m[1]) });
  if (siec) await Promise.all(poz.filter((p) => p.typ === 'E-mail' && p.poziom === 'ok').map(async (p) => { if (await przyjmujePoczte(p.tekst.split('@')[1]) === false) Object.assign(p, uwaga('Ta domena nie odbiera poczty, więc na taki adres nie da się odpisać.')); }));
  const sygnaly = ZWROTY.filter(([r]) => r.test(tekst)).map(([, o]) => o);
  const poziom = poz.some((p) => p.poziom === 'grozna') ? 'grozna' : poz.some((p) => p.poziom === 'podejrzana') || sygnaly.length ? 'podejrzana' : 'ok';
  return { poziom, pozycje: poz.filter((p, i) => poz.findIndex((x) => x.tekst === p.tekst) === i), sygnaly };
}
// true / false / null (nie wiadomo, np. brak internetu)
async function przyjmujePoczte(domena) {
  const limit = new Promise((r) => setTimeout(() => r(null), 3000));
  const pyt = (async () => {
    try { const mx = await dns.resolveMx(domena); if (mx.some((m) => m.exchange && m.exchange !== '.')) return true; if (mx.length) return false; } catch (e) { if (!['ENODATA', 'ENOTFOUND'].includes(e.code)) return null; if (e.code === 'ENOTFOUND') return false; }
    try { return (await dns.resolve4(domena)).length > 0; } catch (e) { return ['ENODATA', 'ENOTFOUND'].includes(e.code) ? false : null; }
  })();
  return Promise.race([pyt, limit]);
}
module.exports = { email, telefon, wiadomosc, przyjmujePoczte };
