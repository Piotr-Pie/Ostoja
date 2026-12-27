'use strict';
// Odświeżanie list na żywo, przywracanie kart i czas startu.
require('./pomoc')({ strony: { '/a': '<title>A</title>a', '/dl': '<title>D</title><script>onbeforeunload=e=>e.preventDefault()</script>' }, async zestaw(t) {
  const { ok, okno: o, prog, wejdz, adres, rowne, az, czekaj } = t; const fs = require('node:fs'), path = require('node:path');
  await ok('czas od startu procesu do gotowego okna', () => Math.round(performance.now()) + ' ms');
  await ok('pobranie świeżych list', async () => { rowne(await prog.aktualizacje.obieg(true), []); return fs.readdirSync(path.join(process.env.OSTOJA_DANE, 'listy')); });
  await ok('po odświeżeniu blokada i reklamy nadal działają', () => { rowne(prog.ochrona.sprawdz('https://amiprotected.it/').poziom, 'grozna'); rowne(prog.reklamy.sprawdz('https://securepubads.g.doubleclick.net/tag/js/gpt.js', 'script', 'https://www.onet.pl/') !== null, true); });
  await ok('uszkodzona lista odrzucona', () => { const { ZAGROZENIA } = require('../src/main/zrodla'); let rzucil; try { prog.ochrona.wczytaj(ZAGROZENIA[0], '<html>awaria</html>', 1); } catch { rzucil = true; } rowne(rzucil, true); rowne(prog.ochrona.daty.cert.wpisy > 20000, true); });
  await ok('karta z przywracania śpi do czasu kliknięcia', async () => { const p = prog.noweOkno({ karty: [{ url: adres('/a'), tytul: 'pierwsza' }, { url: adres('/a'), tytul: 'druga', aktywna: true }] }); await az(() => p.aktywna.url === adres('/a') && !p.aktywna.laduje && p.aktywna.tytul === 'A', 'aktywna'); rowne([p.karty[0].widok === undefined, p.karty.indexOf(p.aktywna)], [true, 1]); p.wybierz(p.karty[0]); await az(() => p.karty[0].widok && p.karty[0].tytul === 'A', 'obudzenie'); p.win.close(); await az(() => prog.okna.length === 1, 'zamknięcie'); });
  await ok('awaria karty: komunikat, program działa', async () => { await wejdz(o, adres('/a')); o.aktywna.wc.forcefullyCrashRenderer(); await az(() => o.aktywna.url === 'ostoja://blad/', 'strona błędu'); });
  await ok('pamięć procesów', () => require('electron').app.getAppMetrics().reduce((a, m) => a + m.memory.workingSetSize, 0) / 1024 | 0);
} });
