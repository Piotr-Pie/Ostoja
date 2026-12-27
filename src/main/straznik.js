'use strict';
// Pilnuje płynności: usypia nieużywane karty, sprząta pamięć podręczną i bazy, gdy nikt nie patrzy.
const os = require('node:os');
const { app, powerMonitor } = require('electron');
const MIN = 60e3, DOBA = 864e5, GB = 1024 ** 3;
const PO = { oszczednie: 10 * MIN, normalnie: 40 * MIN, nigdy: Infinity };

class Straznik {
  constructor(prog) { this.prog = prog; this.uspionych = 0; this.odzyskano = 0; }
  start() { this.zegar = setInterval(() => this.obieg().catch((e) => console.error('straznik', e)), MIN); this.zegar.unref(); }
  pamiec() {
    const p = app.getAppMetrics(), kb = (x) => x.memory.privateBytes || x.memory.workingSetSize;
    return { program: p.reduce((a, x) => a + kb(x), 0) * 1024, procesy: p.length, wolne: os.freemem(), calosc: os.totalmem(), poPid: new Map(p.map((x) => [x.pid, kb(x) * 1024])) };
  }
  brakuje(m = this.pamiec()) { return m.wolne < Math.max(0.6 * GB, m.calosc * 0.08) && m.program > 0.7 * GB; }
  // Nie usypiamy karty, która gra, pobiera, używa kamery, ma niewysłany formularz albo jest potrzebna.
  async wolnoUspic(k) {
    if (!k.zyje() || k === k.okno.aktywna || k.laduje || k.slychac || k.muzyka || k.przypieta || k.pytania.length || !/^https?:/.test(k.url)) return false;
    if (k.wc.isCurrentlyAudible() || k.wc.isBeingCaptured() || k.wc.isDevToolsOpened()) return false;
    if (this.prog.pobieranie.lista.some((p) => p.stan === 'trwa' && p.item && p.skad === k.url)) return false;
    try { return !(await Promise.race([k.wc.executeJavaScriptInIsolatedWorld(999, [{ code: `(() => { for (const e of document.querySelectorAll('input,textarea,select')) { if (e.type === 'hidden' || e.type === 'search') continue; if (e.type === 'checkbox' || e.type === 'radio' ? e.checked !== e.defaultChecked : e.localName === 'select' ? false : e.value !== e.defaultValue && e.value) return true; } return !!document.querySelector('[contenteditable=true]:focus') || !!document.pictureInPictureElement; })()` }]), new Promise((r) => setTimeout(() => r(true), 1500))])); } catch { return false; }
  }
  async uspij(prog = 0) {
    const l = this.prog.okna.flatMap((o) => o.karty).filter((k) => k.widok && k !== k.okno.aktywna && Date.now() - (k.uzyta || 0) >= prog).sort((a, b) => (a.uzyta || 0) - (b.uzyta || 0));
    let n = 0;
    for (const k of l) { if (prog < 5 * MIN && prog > 0 && !this.brakuje()) break; if (await this.wolnoUspic(k)) { k.uspij(); n++; } }
    this.uspionych += n; return n;
  }
  async obieg() {
    const u = this.prog.dane.ustawienia;
    if (u.uspienie !== 'nigdy') { await this.uspij(PO[u.uspienie] || PO.normalnie); if (this.brakuje()) await this.uspij(2 * MIN); }
    this.prog.tlumacz?.odpocznij(5 * MIN);
    if (powerMonitor.getSystemIdleTime() > 240 && Date.now() - (u.sprzatano || 0) > DOBA) { this.prog.dane.ustaw({ sprzatano: Date.now() }); await this.posprzataj(); this.prog.przeglad?.wTle(); }
  }
  // Rozmiar pamięci podręcznej pilnuje silnik (limit z index.js). Tu znikają zapasy stron nieodwiedzanych od dwóch miesięcy;
  // logowania i ciasteczka zostają.
  async posprzataj() {
    const { dane, sesjaStron: s } = this.prog, przed = await this.cache(), dawne = dane.dawneHosty(60 * DOBA).slice(0, 400);
    if (dawne.length) await s.clearData({ origins: dawne.map((h) => `https://${h}`), dataTypes: ['cache', 'serviceWorkers', 'backgroundFetch'], originMatchingMode: 'origin-in-all-contexts' }).catch((e) => console.error('sprzatanie', e.message));
    dane.sprzataj(); this.prog.dokumenty?.sprzataj();
    const w = Math.max(0, przed - await this.cache()); this.odzyskano += w; return { stron: dawne.length, odzyskano: w };
  }
  async wyczyscCache() { const p = await this.cache(), s = this.prog.sesjaStron; await s.clearCache(); await s.clearCodeCaches({}).catch(() => {}); return Math.max(0, p - await this.cache()); }
  cache() { return this.prog.sesjaStron.getCacheSize().catch(() => 0); }
  async przyspiesz() { const p = this.pamiec().program, uspione = await this.uspij(0); this.prog.tlumacz?.odpocznij(0); const s = await this.posprzataj(); await new Promise((r) => setTimeout(r, 700)); return { uspione, pamiec: Math.max(0, p - this.pamiec().program), ...s }; }
  async widok() {
    const m = this.pamiec(), karty = this.prog.okna.filter((o) => !o.prywatne).flatMap((o) => o.karty);
    return { program: m.program, wolne: m.wolne, calosc: m.calosc, cache: await this.cache(), limitCache: this.prog.limitCache, karty: karty.length, uspione: karty.filter((k) => !k.widok).length, najwieksze: karty.filter((k) => k.zyje()).map((k) => ({ id: k.id, tytul: k.doUi().tytul, pamiec: m.poPid.get(k.wc.getOSProcessId()) || 0 })).sort((a, b) => b.pamiec - a.pamiec).slice(0, 5) };
  }
}
module.exports = { Straznik };
