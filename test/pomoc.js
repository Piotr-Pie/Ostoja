'use strict';
// Wspólna oprawa testów: uruchamia prawdziwy program i lokalny serwer stron.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');
const { app } = require('electron');
process.env.OSTOJA_TEST = '1';
process.env.OSTOJA_BEZ_AKTUALIZACJI = '1';
process.env.OSTOJA_DANE ||= fs.mkdtempSync(path.join(os.tmpdir(), 'ostoja-test-'));
if (process.env.JEZYKI) { fs.mkdirSync(process.env.OSTOJA_DANE, { recursive: true }); fs.symlinkSync(process.env.JEZYKI, path.join(process.env.OSTOJA_DANE, 'jezyki')); } // gotowe słowniki, żeby nie pobierać ich przy każdym teście
// Na GitHubie błędy trafiają także do adnotacji, widocznych bez logowania.
const zglos = (t, m) => { if (process.env.GITHUB_ACTIONS) console.log(`::error title=${process.platform} ${path.basename(process.argv.find((a) => /test[\\/]\w+\.js$/.test(a)) || 'test')}: ${t.replace(/[:,\n]/g, ' ')}::${String(m).replace(/%/g, '%25').replace(/\r?\n/g, '%0A').slice(0, 1500)}`); };
process.on('uncaughtException', (e) => { zglos('wyjątek', e.stack); console.log('BŁĄD  wyjątek:', e.stack); app.exit(1); });
const czekaj = (ms) => new Promise((r) => setTimeout(r, ms));
async function az(f, opis, ms = 8000) {
  const k = Date.now() + ms; let blad;
  while (Date.now() < k) { try { const w = await f(); if (w) return w; } catch (e) { blad = e; } await czekaj(40); }
  throw new Error(`Nie doczekano: ${opis}${blad ? ' / ' + blad.message : ''}`);
}
module.exports = function uruchom({ strony = {}, zestaw }) {
  let zle = 0, port;
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), s = strony[u.pathname];
    if (!s) { r.writeHead(404); return r.end('404'); }
    const w = typeof s === 'function' ? s(q, u) : s;
    r.writeHead(w.kod || 200, { 'content-type': 'text/html; charset=utf-8', ...w.nagl }); r.end(w.tresc ?? w);
  }).listen(port = 20000 + (process.pid % 20000), '127.0.0.1');
  app.commandLine.appendSwitch('host-resolver-rules', `MAP *.lokalnie.example 127.0.0.1:${port}, MAP *.proba.test 127.0.0.1:${port}`);
  require('../src/main/index.js');
  app.whenReady().then(async () => {
    const t = {
      port, czekaj, az, prog: globalThis.prog,
      adres: (p, h = 'strona.proba.test') => `http://${h}${p}`,
      async ok(nazwa, f, limit = 100e3) { const s = Date.now(); if (process.env.GITHUB_ACTIONS) fs.writeFileSync('postep.txt', nazwa); try { const w = await Promise.race([Promise.resolve().then(f), czekaj(limit).then(() => { throw new Error(`test nie skończył się w ${limit / 1000} s, adres karty: ${globalThis.prog?.okna[0]?.aktywna?.url}`); })]); console.log(`OK    ${nazwa}${w !== undefined && w !== true ? ' -> ' + (typeof w === 'string' ? w : JSON.stringify(w)) : ''} (${Date.now() - s} ms)`); } catch (e) { zle++; console.log(`BŁĄD  ${nazwa}: ${e.message}`); zglos(nazwa, e.message); } },
      rowne(a, b, o = '') { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${o} jest ${JSON.stringify(a)}, miało być ${JSON.stringify(b)}`); },
      ui: (o, kod) => o.ui.webContents.executeJavaScript(kod, true),
      js: (o, kod) => o.aktywna.wc.executeJavaScript(kod, true),
      async wejdz(o, url, ms) { o.polecenie('idz', url); await az(() => o.aktywna.url !== 'ostoja://nowa/' && !o.aktywna.laduje && o.aktywna.wc.getURL() !== '', 'załadowanie ' + url, ms); await czekaj(150); },
      zdjecie(nazwa) { const d = process.env.ZDJECIA; if (d) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'x11grab', '-video_size', process.env.SKALA === '2' ? '2720x1720' : '1360x860', '-i', process.env.DISPLAY, '-frames:v', '1', path.join(d, nazwa + '.png')]); },
    };
    try { await az(() => (t.prog = globalThis.prog) && t.prog.okna[0], 'okno'); t.okno = t.prog.okna[0]; await az(() => t.ui(t.okno, '!!S && !!S.strona'), 'interfejs'); await zestaw(t); } catch (e) { zle++; console.log('BŁĄD  przerwano:', e.stack); zglos('przerwano', e.stack); }
    console.log(zle ? `NIEUDANE: ${zle}` : 'WSZYSTKO OK');
    srv.close(); app.exit(zle ? 1 : 0);
  });
};
