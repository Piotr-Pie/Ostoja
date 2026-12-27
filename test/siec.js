'use strict';
// Prawdziwe strony: czas otwarcia i liczba żądań z blokowaniem i bez. Kolejność na zmianę, pamięć podręczna czyszczona.
const STR = (process.env.STRONY || 'https://www.onet.pl/,https://www.wp.pl/,https://pl.wikipedia.org/wiki/Kraków').split(',');
require('./pomoc')({ async zestaw(t) {
  const { okno: o, prog, az, czekaj } = t; const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  for (const u of STR) {
    const w = { true: [], false: [] };
    for (const bl of [true, false, false, true, true, false]) {
      prog.dane.ustawienia.reklamy = bl; await o.ses.clearData(); const k = o.nowaKarta({ url: 'about:blank' }); await czekaj(150);
      const s = Date.now(); k.idz(u);
      try { await az(() => k.url.startsWith('http') && k.laduje, 'start', 8000); await az(() => !k.laduje, 'koniec', 12000); } catch { /* liczymy jako 12 s+ */ }
      const ms = Date.now() - s; let n = 0; try { n = await k.wc.executeJavaScript('performance.getEntriesByType("resource").length'); } catch { /* brak */ }
      w[bl].push([ms, n, k.blokad, k.tytul.slice(0, 40)]); if (bl && w[bl].length === 1) { await czekaj(600); t.zdjecie('s-' + new URL(u).hostname); }
      o.karty.length > 1 && k.zamknij(); await czekaj(100);
    }
    console.log(u, JSON.stringify({ tytul: w.true[0][3], zBlokada_ms: med(w.true.map((x) => x[0])), bez_ms: med(w.false.map((x) => x[0])), zadaniaZ: med(w.true.map((x) => x[1])), zadaniaBez: med(w.false.map((x) => x[1])), zatrzymane: w.true[0][2], surowe: [w.true.map((x) => x[0]), w.false.map((x) => x[0])] }));
  }
} });
