'use strict';
// Reguły dla ruchu stron: zagrożenia, HTTPS, reklamy, uprawnienia, pobieranie.
const path = require('node:path');
const { podlacz, wewnetrzna } = require('./protokol');

const BEZ_PYTANIA = new Set(['fullscreen', 'automatic-fullscreen', 'pointerLock', 'keyboardLock', 'clipboard-sanitized-write', 'mediaKeySystem', 'screen-wake-lock', 'storage-access', 'top-level-storage-access', 'sensors']);
const PYTAJ = new Set(['media', 'geolocation', 'geolocation-approximate', 'notifications', 'clipboard-read', 'openExternal']);

const lokalny = (host) => host === 'localhost' || host.endsWith('.localhost') || /\.(local|lan|home|internal|test)$/.test(host) || !host.includes('.') ||
  /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.startsWith('[');

function przygotuj(ses, prog, prywatne) {
  const { ochrona, reklamy, dane, kartaPoId, wyciek } = prog;
  ses.ostojaZgody = new Map();
  podlacz(ses, prog, { prywatne });
  ses.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, '..', 'preload', 'strona.js') });
  // Bez nazwy programu i „Electron”: mniej cech do śledzenia i mniej fałszywych blokad na stronach.
  ses.setUserAgent(ses.getUserAgent().replace(/ (ostoja|Ostoja|Electron)\/\S+/g, ''));
  ses.setSpellCheckerEnabled(false); // słownik byłby pobierany z serwerów Google

  ses.webRequest.onBeforeRequest((d, cb) => {
    try { cb(decyzja(d)); } catch (e) { console.error('onBeforeRequest', e); cb({}); }
  });

  function decyzja(d) {
    const glowna = d.resourceType === 'mainFrame';
    const karta = kartaPoId(d.webContentsId);
    if (wewnetrzna(d.url)) return { cancel: !glowna && !wewnetrzna(karta?.url) && !(d.webContentsId === undefined && d.url.startsWith('ostoja://dokument/lib/')) }; // wątek czytający PDF nie należy do żadnej karty
    if (!/^(https?|wss?):/.test(d.url)) return {};
    const u = new URL(d.url);
    const w = ochrona.sprawdz(d.url.replace(/^ws/, 'http'));
    if (w.poziom === 'grozna' && !w.przepuszczona) {
      if (glowna && karta) karta.zablokuj(d.url, w);
      return { cancel: true };
    }
    // Hasło lub numer karty w danych wysyłanych do obcej domeny.
    if (!glowna && karta && dane.ustawienia.wyciek) {
      const k = wyciek.sprawdz(d.webContentsId, d);
      if (k) {
        if (k.przed) { karta.wyciek(k); return { cancel: true }; }
        if (reklamy.sprawdz(d.url, 'script', karta.url)) { karta.wyciek(k); return { cancel: true }; }
      }
    }
    if (prog.pobieranie.adresy.has(d.url)) return {};
    if (glowna) {
      if (u.protocol === 'http:' && dane.ustawienia.https && !lokalny(u.hostname) && !prog.bezHttps.has(u.hostname)) {
        if (karta && !karta.ulepsz(u.hostname, d.url)) return { cancel: true };
        return { redirectURL: 'https:' + d.url.slice(5) };
      }
      return {};
    }
    const zrodlo = karta?.url || d.referrer;
    if (!zrodlo || !/^https?:/.test(zrodlo) || dane.bezReklam(new URL(zrodlo).hostname)) return {};
    const r = reklamy.sprawdz(d.url, d.resourceType, zrodlo);
    if (!r) return {};
    karta?.policzBlokade(u.hostname);
    return r.zamien ? { redirectURL: r.zamien } : { cancel: true };
  }

  ses.webRequest.onBeforeSendHeaders((d, cb) => cb({ requestHeaders: { ...d.requestHeaders, 'Sec-GPC': '1', DNT: '1' } }));

  ses.webRequest.onHeadersReceived((d, cb) => {
    if (d.resourceType !== 'mainFrame' && d.resourceType !== 'subFrame') return cb({});
    // PDF kierujemy do podglądu nad stroną, żeby nie zabierał karty.
    if (d.resourceType === 'mainFrame' && dane.ustawienia.podglad && /^https?:/.test(d.url)) {
      const h = d.responseHeaders || {}, k = (n) => Object.keys(h).find((x) => x.toLowerCase() === n), typ = String(h[k('content-type')]?.[0] || '');
      if (/^application\/(x-)?pdf/i.test(typ) && kartaPoId(d.webContentsId)) { const c = k('content-disposition'), v = String(h[c]?.[0] || ''); return cb({ responseHeaders: { ...h, [c || 'Content-Disposition']: [/^inline/i.test(v) ? v.replace(/^inline/i, 'attachment') : v || 'attachment'] } }); }
    }
    if (!/^https?:/.test(d.url) || dane.bezReklam(new URL(d.url).hostname)) return cb({});
    const csp = reklamy.csp(d.url, d.resourceType);
    if (!csp) return cb({});
    // Osobny nagłówek tylko zaostrza zasady strony, nigdy ich nie zastępuje.
    const h = { ...d.responseHeaders };
    const klucz = Object.keys(h).find((k) => k.toLowerCase() === 'content-security-policy') || 'Content-Security-Policy';
    h[klucz] = [...(h[klucz] || []), csp];
    cb({ responseHeaders: h });
  });

  ses.setPermissionCheckHandler((wc, upr, pochodzenie) => { if (upr === 'clipboard-sanitized-write' && wc) kartaPoId(wc.id)?.schowek(); return BEZ_PYTANIA.has(upr) || ses.ostojaZgody.get(`${origin(pochodzenie)}|${upr}`) === true; });
  ses.setPermissionRequestHandler((wc, upr, cb, szcz) => {
    if (upr === 'clipboard-sanitized-write' && wc) kartaPoId(wc.id)?.schowek();
    if (BEZ_PYTANIA.has(upr)) return cb(true);
    const karta = wc && kartaPoId(wc.id);
    if (!karta || !PYTAJ.has(upr)) return cb(false);
    const o = origin(szcz.requestingUrl || wc.getURL());
    const klucz = `${o}|${upr}` + (upr === 'media' ? `|${(szcz.mediaTypes || []).join('+')}` : '');
    if (upr !== 'openExternal' && ses.ostojaZgody.has(klucz)) return cb(ses.ostojaZgody.get(klucz));
    karta.zapytaj({ typ: upr, skad: o, media: szcz.mediaTypes, cel: szcz.externalURL }, (tak) => {
      if (upr !== 'openExternal') ses.ostojaZgody.set(klucz, tak);
      if (upr === 'media' && tak) ses.ostojaZgody.set(`${o}|media`, true);
      cb(tak);
    });
  });
  ses.setDevicePermissionHandler(() => false);
  ses.on('will-download', (e, item, wc) => prog.pobieranie.nowe(e, item, wc && kartaPoId(wc.id), ses));
}
function origin(u) { try { return new URL(u).origin; } catch { return String(u); } }

module.exports = { przygotuj, lokalny };
