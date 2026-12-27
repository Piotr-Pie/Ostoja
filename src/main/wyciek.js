'use strict';
// Pilnuje, czy skrypt na stronie nie wysyła wpisywanego hasła, i czy strona nie podkłada poleceń do schowka.
const crypto = require('node:crypto');
const { parse } = require('tldts');
const WAZNE = 180e3;
// Serwisy logowania, do których uczciwe strony wysyłają hasło przed przejściem dalej.
const LOGOWANIE = /(^|\.)(auth0\.com|okta\.com|oktapreview\.com|googleapis\.com|google\.com|microsoftonline\.com|live\.com|microsoft\.com|amazoncognito\.com|amazonaws\.com|firebaseapp\.com|supabase\.co|clerk\.(com|dev)|workos\.com|stytch\.com|appleid\.apple\.com|apple\.com|facebook\.com|recaptcha\.net|hcaptcha\.com|cloudflare\.com|stripe\.com|przelewy24\.pl|payu\.com|adyen\.com|braintreegateway\.com|paypal\.com)$/;
const domena = (u) => { const p = parse(u); return p.domain || p.hostname || ''; };

function postacie(t) {
  const h = (a, k) => crypto.createHash(a).update(t).digest(k), b = Buffer.from(t).toString('base64').replace(/=+$/, '');
  return [t, encodeURIComponent(t), JSON.stringify(t).slice(1, -1), b, encodeURIComponent(b), Buffer.from(t).toString('hex'), h('md5', 'hex'), h('sha1', 'hex'), h('sha256', 'hex')].filter((x, i, a) => x.length >= 6 && a.indexOf(x) === i);
}
class Wyciek {
  constructor() { this.karty = new Map(); }
  // Zapamiętane tylko w pamięci, na chwilę, do porównania z wysyłanymi danymi.
  wpisano(id, adres, wartosc, rodzaj) { if (typeof wartosc !== 'string' || wartosc.length < 6 || wartosc.length > 200) return; this.karty.set(id, { d: domena(adres), rodzaj, czas: Date.now(), p: postacie(wartosc), zatwierdzone: false }); }
  zatwierdzono(id) { const k = this.karty.get(id); if (k) { k.zatwierdzone = true; k.czas = Date.now(); } }
  zapomnij(id) { this.karty.delete(id); }
  // null albo { domena, rodzaj, przed } : przed = wysłano, zanim użytkownik nacisnął „Zaloguj”.
  sprawdz(id, d) {
    const k = this.karty.get(id); if (!k) return null;
    if (Date.now() - k.czas > WAZNE) { this.karty.delete(id); return null; }
    const cel = domena(d.url); if (!cel || cel === k.d) return null;
    let t = d.url.length < 20000 ? d.url : d.url.slice(0, 20000);
    for (const c of d.uploadData || []) if (c.bytes && c.bytes.length < 2e6) t += '\n' + c.bytes.toString('latin1') + '\n' + c.bytes.toString('utf8');
    if (!k.p.some((x) => t.includes(x) || (/^[0-9a-f]+$/.test(x) && t.includes(x.toUpperCase())))) return null;
    if (LOGOWANIE.test(new URL(d.url).hostname)) return null;
    return { domena: cel, rodzaj: k.rodzaj, przed: !k.zatwierdzone };
  }
}
// „Naciśnij Win+R i wklej”: polecenie, które pobiera i uruchamia program.
const POLECENIE = [/\bmshta(\.exe)?\s+["']?(https?:|vbscript:|javascript:)/i, /powershell(\.exe)?\b[^\n]*(-e(nc|ncodedcommand)?\s+[a-z0-9+/=]{20,}|-w(indowstyle)?\s+h|iex|invoke-expression|downloadstring|frombase64)/i, /\b(irm|iwr|invoke-webrequest|invoke-restmethod)\b[^\n]*\|\s*(iex|invoke-expression)/i, /\bcmd(\.exe)?\s+\/[ck]\b[^\n]*(curl|bitsadmin|certutil|powershell|mshta|start\s+\/min)/i, /\b(bitsadmin|certutil)\b[^\n]*https?:/i, /\b(rundll32|regsvr32|msiexec|wscript|cscript)\b[^\n]*(https?:|\\\\\d+\.)/i, /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/i];
const podstepnePolecenie = (t) => POLECENIE.some((r) => r.test(String(t).slice(0, 20000)));
module.exports = { Wyciek, podstepnePolecenie, postacie };
