'use strict';
// Pobiera listy do folderu listy/, który trafia do instalatora.
// Z opcją --wydanie pomija listy, których licencja nie pozwala rozdawać razem z programem.
// Dzięki temu ochrona działa od pierwszej sekundy, zanim program pobierze świeże wersje.
const fs = require('node:fs');
const path = require('node:path');
const { ZAGROZENIA, REKLAMY, REKLAMY_OSOBNO, OKIENKA, REKLAMY_ZASOBY } = require('../src/main/zrodla');
const { zbuduj } = require('../src/main/budowa-silnika');
const { rozbierzListe } = require('../src/main/ochrona');
const wydanie = process.argv.includes('--wydanie'), cel = path.join(__dirname, '..', wydanie ? 'listy-wydanie' : 'listy');

async function tekst(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.text();
    } catch (e) { if (i >= 2) throw e; }
  }
}
(async () => {
  fs.mkdirSync(cel, { recursive: true });
  await Promise.all(ZAGROZENIA.filter((z) => !wydanie || !z.osobno).map(async (z) => {
    const t = await tekst(z.url);
    const n = rozbierzListe(t, z.format).length;
    if (n < z.min) throw new Error(`${z.nazwa}: tylko ${n} wpisów, lista wygląda na uszkodzoną`);
    fs.writeFileSync(path.join(cel, `${z.id}.txt`), t);
    console.log(z.nazwa, n);
  }));
  const [zasoby, ...teksty] = await Promise.all([REKLAMY_ZASOBY, ...REKLAMY.filter((u) => !wydanie || !REKLAMY_OSOBNO.includes(u))].map(tekst));
  const dane = zbuduj(teksty, zasoby);
  fs.writeFileSync(path.join(cel, 'reklamy.bin'), dane);
  const okienka = zbuduj(await Promise.all(OKIENKA.map(tekst)), zasoby);
  fs.writeFileSync(path.join(cel, 'okienka.bin'), okienka);
  console.log('silnik reklam', dane.length, 'okienka', okienka.length);
})().catch((e) => { console.error(e); process.exit(1); });
