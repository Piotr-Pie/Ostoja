'use strict';
// Strony wewnętrzne ostoja://<nazwa>/ czytane z dysku, z ostrą polityką CSP.
const path = require('node:path'), fs = require('node:fs');
const skorki = require('./skorki');

const KATALOG = path.join(__dirname, '..'), STRONY = path.join(KATALOG, 'strony'), UI = path.join(KATALOG, 'ui'), BIBLIOTEKI = path.join(KATALOG, '..', 'biblioteki'), CZCIONKI = path.join(KATALOG, '..', 'zasoby', 'czcionki');
const TYPY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const NAZWY = new Set(['nowa', 'historia', 'zakladki', 'ustawienia', 'zablokowana', 'blad', 'bez-https', 'dokument', 'bezpieczenstwo', 'zadania', 'tropek']);
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
// Dokument z internetu nie może się z nikim połączyć ani wczytać obrazka śledzącego.
const CSP_DOK = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; media-src blob: data:; connect-src 'self' blob: data:; frame-src 'self' blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'";

function podlacz(ses, prog, { interfejs = false, prywatne = false } = {}) {
  ses.protocol.handle('ostoja', async (req) => {
    const u = new URL(req.url), ui = u.hostname === 'ui', dok = u.hostname === 'dokument', brak = () => new Response('Nie ma takiej strony', { status: 404 });
    if (ui !== interfejs || (!ui && !NAZWY.has(u.hostname))) return brak();
    const oddaj = (dane, typ, dod) => new Response(dane, { headers: { 'content-type': typ, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'content-security-policy': dok ? CSP_DOK : CSP, ...dod } });
    if (u.pathname === '/skorka.css') return oddaj(skorki.css(prog.skorka(prywatne)), TYPY['.css']);
    if (u.pathname === '/tapeta') { try { const b = await fs.promises.readFile(prog.dane.p('tapeta')); return oddaj(b, b[0] === 0x89 ? 'image/png' : b[0] === 0x52 ? 'image/webp' : 'image/jpeg'); } catch { return brak(); } }
    if (dok && u.pathname.startsWith('/plik/')) {
      const d = prog.dokumenty.wez(path.basename(u.pathname).split('.')[0]);
      if (!d?.gotowy || d.prywatne !== prywatne) return brak();
      const b = await fs.promises.readFile(d.plik).catch(() => null);
      return b ? oddaj(b, d.typ === 'pdf' ? 'application/pdf' : 'application/octet-stream', { 'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(d.nazwa)}` }) : brak();
    }
    const folder = dok && u.pathname.startsWith('/lib/') ? BIBLIOTEKI : dok && u.pathname.startsWith('/font/') ? CZCIONKI : ui ? UI : STRONY;
    const p = path.join(folder, u.pathname === '/' ? (ui ? 'index.html' : `${u.hostname}.html`) : path.basename(u.pathname)), typ = TYPY[path.extname(p)];
    let dane; try { dane = typ && await fs.promises.readFile(p); } catch { /* niżej 404 */ }
    return dane ? oddaj(dane, typ) : brak();
  });
}
const wewnetrzna = (url) => typeof url === 'string' && url.startsWith('ostoja://');
module.exports = { podlacz, wewnetrzna };
