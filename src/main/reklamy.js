'use strict';
const fs = require('node:fs');
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { parse } = require('tldts');

const TYPY = { mainFrame: 'main_frame', subFrame: 'sub_frame', stylesheet: 'stylesheet', script: 'script', image: 'image', font: 'font', object: 'object', xhr: 'xhr', ping: 'ping', cspReport: 'csp_report', media: 'media', webSocket: 'websocket', other: 'other' };

class Reklamy {
  constructor() { this.silnik = null; }

  wczytaj(pliki) {
    for (const p of pliki) {
      try {
        this.silnik = FiltersEngine.deserialize(new Uint8Array(fs.readFileSync(p)));
        this.data = fs.statSync(p).mtimeMs;
        return true;
      } catch { /* inna wersja silnika albo brak pliku */ }
    }
    return false;
  }

  zadanie(url, typ, zrodlo) {
    return Request.fromRawDetails({ url, type: TYPY[typ] || 'other', sourceUrl: zrodlo || undefined });
  }

  // null, { blokuj: true } albo { zamien: 'data:...' }
  sprawdz(url, typ, zrodlo) {
    if (!this.silnik) return null;
    const { match, redirect } = this.silnik.match(this.zadanie(url, typ, zrodlo));
    if (redirect) return { zamien: redirect.dataUrl };
    return match ? { blokuj: true } : null;
  }

  csp(url, typ) { return this.silnik ? this.silnik.getCSPDirectives(this.zadanie(url, typ, url)) : undefined; }

  // Ukrywanie pustych miejsc po reklamach i skrypty rozbrajające.
  kosmetyka(url, dom) {
    if (!this.silnik) return null;
    const p = parse(url);
    const pierwszy = !dom;
    const w = this.silnik.getCosmeticsFilters({
      url, hostname: p.hostname || '', domain: p.domain || '',
      classes: dom?.klasy, ids: dom?.ids, hrefs: dom?.hrefs,
      getBaseRules: pierwszy, getInjectionRules: pierwszy, getExtendedRules: false,
      getRulesFromHostname: pierwszy, getRulesFromDOM: !pierwszy,
    });
    return w.active === false ? null : { style: w.styles, skrypty: w.scripts };
  }
}
module.exports = { Reklamy };
