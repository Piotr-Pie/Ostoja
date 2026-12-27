'use strict';
// Edycja w Google i Microsoft 365: wysyła wskazany plik na konto użytkownika i otwiera go w edytorze online.
// Dostęp ograniczony: Google widzi tylko pliki wysłane z Ostoi. Klucze trzymamy zaszyfrowane przez system.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { app, safeStorage } = require('electron');
const b64 = (b) => b.toString('base64url');
const DOSTAWCY = {
  google: { nazwa: 'Google', auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', api: 'https://www.googleapis.com', host: '127.0.0.1', zakres: 'https://www.googleapis.com/auth/drive.file', dod: { access_type: 'offline', prompt: 'consent' }, strona: 'https://drive.google.com/drive/my-drive' },
  microsoft: { nazwa: 'Microsoft 365', auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', api: 'https://graph.microsoft.com', host: 'localhost', zakres: 'Files.ReadWrite offline_access', dod: { prompt: 'select_account' }, strona: 'https://onedrive.live.com/' },
};
const GOOGLE = { word: 'document', arkusz: 'spreadsheet', prezentacja: 'presentation' };
const EXT = { doc: 'word', rtf: 'word', odt: 'word', ppt: 'prezentacja', pps: 'prezentacja', odp: 'prezentacja' };

class Chmura {
  constructor(prog, { dostawcy = DOSTAWCY, klucze, plik = path.join(app.getPath('userData'), 'konta.bin') } = {}) {
    Object.assign(this, { prog, dostawcy, plik }); this.konta = {};
    // Identyfikatory programu nadaje Google i Microsoft osobie, która wydaje przeglądarkę. Bez nich zostaje ręczne wgranie pliku.
    this.klucze = klucze || {}; if (!klucze) for (const f of [path.join(app.getPath('userData'), 'chmura.json'), path.join(__dirname, '..', '..', 'zasoby', 'chmura.json')]) try { this.klucze = { ...JSON.parse(fs.readFileSync(f, 'utf8')), ...this.klucze }; } catch { /* brak */ }
    try { this.konta = JSON.parse(safeStorage.decryptString(fs.readFileSync(plik))); } catch { /* nie połączono */ }
  }
  stan() { return Object.fromEntries(Object.entries(this.dostawcy).map(([k, d]) => [k, { nazwa: d.nazwa, gotowe: !!this.klucze[k]?.id, polaczone: !!this.konta[k]?.odnowa }])); }
  zapisz() { if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(this.plik, safeStorage.encryptString(JSON.stringify(this.konta))); }
  odlacz(k) { delete this.konta[k]; this.zapisz(); }
  async pytaj(url, o) { const r = await this.prog.siec(url, { ...o, credentials: 'omit', signal: AbortSignal.timeout(120e3) }), t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch { /* pusto */ } if (!r.ok) throw Object.assign(new Error(j.error_description || j.error?.message || `Serwer odpowiedział ${r.status}`), { status: r.status }); return j; }
  async tokenDla(k, dane) {
    const d = this.dostawcy[k], w = await this.pytaj(d.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: this.klucze[k].id, ...(this.klucze[k].sekret ? { client_secret: this.klucze[k].sekret } : {}), ...dane }).toString() });
    this.konta[k] = { ...this.konta[k], dostep: w.access_token, do: Date.now() + (w.expires_in - 60) * 1000, odnowa: w.refresh_token || this.konta[k]?.odnowa }; this.zapisz(); return w.access_token;
  }
  // Logowanie odbywa się na prawdziwej stronie Google lub Microsoft, w zwykłej karcie. Hasła program nie widzi.
  async polacz(k, okno) {
    const d = this.dostawcy[k]; if (!this.klucze[k]?.id) throw new Error(`Połączenie z ${d.nazwa} nie jest jeszcze skonfigurowane w tym wydaniu.`);
    const spr = b64(crypto.randomBytes(32)), stan = b64(crypto.randomBytes(16)); let karta;
    const { kod, adres } = await new Promise((ok, zle) => {
      const s = http.createServer((q, r) => {
        const u = new URL(q.url, 'http://x'); if (u.pathname !== '/' || (!u.searchParams.get('code') && !u.searchParams.get('error'))) { r.writeHead(404); return r.end(); }
        const dobrze = u.searchParams.get('state') === stan && u.searchParams.get('code');
        r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(`<title>Ostoja</title><body style="font:18px system-ui;padding:15vh 10vw">${dobrze ? 'Konto połączone. Możesz wrócić do dokumentu.' : 'Nie udało się połączyć konta.'}`);
        koniec(); dobrze ? ok({ kod: dobrze, adres: s.adres }) : zle(new Error('Logowanie przerwane.'));
      });
      const zegar = setTimeout(() => { koniec(); zle(new Error('Logowanie trwało za długo.')); }, 300e3), koniec = () => { clearTimeout(zegar); setTimeout(() => s.close(), 500).unref(); };
      s.on('error', zle); s.listen(0, '127.0.0.1', () => {
        s.adres = `http://${d.host}:${s.address().port}`;
        karta = okno.nowaKarta({ url: `${d.auth}?${new URLSearchParams({ client_id: this.klucze[k].id, response_type: 'code', redirect_uri: s.adres, scope: d.zakres, state: stan, code_challenge: b64(crypto.createHash('sha256').update(spr).digest()), code_challenge_method: 'S256', ...d.dod })}` });
      });
    });
    await this.tokenDla(k, { grant_type: 'authorization_code', code: kod, redirect_uri: adres, code_verifier: spr }); setTimeout(() => karta?.zamknij(), 900); return true;
  }
  async dostep(k) { const c = this.konta[k]; if (!c?.odnowa) return null; if (c.dostep && c.do > Date.now()) return c.dostep; try { return await this.tokenDla(k, { grant_type: 'refresh_token', refresh_token: c.odnowa }); } catch (e) { if (e.status === 400) { this.odlacz(k); return null; } throw e; } }
  // Zwraca adres edytora albo { recznie: adres strony dysku }, gdy nie da się wysłać pliku samemu.
  async edytuj(k, { plik, nazwa, typ, ext }, okno) {
    const d = this.dostawcy[k]; if (!this.klucze[k]?.id) return { recznie: d.strona };
    if (!await this.dostep(k)) await this.polacz(k, okno);
    const t = await this.dostep(k), tresc = await fs.promises.readFile(plik); typ = EXT[ext] || typ;
    if (k === 'google') {
      const g = GOOGLE[typ], b = 'ostoja' + crypto.randomBytes(12).toString('hex'), meta = { name: nazwa, ...(g ? { mimeType: `application/vnd.google-apps.${g}` } : {}) };
      const cialo = Buffer.concat([Buffer.from(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/octet-stream\r\n\r\n`), tresc, Buffer.from(`\r\n--${b}--`)]);
      const w = await this.pytaj(`${d.api}/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', headers: { authorization: `Bearer ${t}`, 'content-type': `multipart/related; boundary=${b}` }, body: cialo }); return { url: w.webViewLink };
    }
    const w = await this.pytaj(`${d.api}/v1.0/me/drive/root:/Ostoja/${encodeURIComponent(nazwa)}:/content?@microsoft.graph.conflictBehavior=rename`, { method: 'PUT', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/octet-stream' }, body: tresc }); return { url: w.webUrl };
  }
}
module.exports = { Chmura };
