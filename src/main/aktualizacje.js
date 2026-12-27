'use strict';
// Odświeża listy w tle. Nowa lista zastępuje starą dopiero po sprawdzeniu.
const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { net } = require('electron');
const { ZAGROZENIA, REKLAMY, OKIENKA, REKLAMY_ZASOBY, GODZ } = require('./zrodla');

class Aktualizacje {
  constructor({ folder, ochrona, reklamy, okienka, poZmianie }) {
    Object.assign(this, { folder, ochrona, reklamy, okienka, poZmianie });
    fs.mkdirSync(folder, { recursive: true });
    this.proby = {};
  }
  start() {
    this.obieg();
    this.zegar = setInterval(() => this.obieg(), 10 * 60e3);
  }
  async pobierz(url) {
    const r = await net.fetch(url, { cache: 'no-cache', credentials: 'omit', signal: AbortSignal.timeout(60e3) });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.text();
  }
  pora(id, data, co) {
    const t = Date.now();
    if (t - (data || 0) < co || t - (this.proby[id] || 0) < Math.min(co, GODZ) * 0.9) return false;
    this.proby[id] = t;
    return true;
  }
  async obieg(wymus = false) {
    if (wymus) this.proby = {};
    const zadania = ZAGROZENIA.filter((z) => wymus || this.pora(z.id, this.ochrona.daty[z.id]?.data, z.co)).map(async (z) => {
      const t = await this.pobierz(z.url);
      this.ochrona.wczytaj(z, t, Date.now());
      const p = path.join(this.folder, `${z.id}.txt`);
      await fs.promises.writeFile(p + '.tmp', t);
      await fs.promises.rename(p + '.tmp', p);
    });
    // Instalator nie zawiera wszystkich filtrów, więc pierwsze pobranie nie czeka doby.
    if (wymus || this.pora('reklamy', fs.existsSync(path.join(this.folder, 'reklamy.bin')) ? this.reklamy.data : 0, 24 * GODZ)) zadania.push(this.reklamyOdNowa());
    const w = await Promise.allSettled(zadania);
    this.bledy = w.filter((x) => x.status === 'rejected').map((x) => String(x.reason?.message || x.reason));
    if (zadania.length) this.poZmianie();
    return this.bledy;
  }
  async reklamyOdNowa() {
    const zasoby = await this.pobierz(REKLAMY_ZASOBY);
    for (const [nazwa, adresy, silnik] of [['okienka.bin', OKIENKA, this.okienka], ['reklamy.bin', REKLAMY, this.reklamy]]) {
      const teksty = await Promise.all(adresy.map((u) => this.pobierz(u)));
      const plik = path.join(this.folder, nazwa);
      await new Promise((ok, zle) => {
        const w = new Worker(path.join(__dirname, 'budowa-silnika.js'), { workerData: { teksty, zasoby, plik } });
        w.once('message', ok); w.once('error', zle);
      });
      silnik.wczytaj([plik]);
    }
  }
}
module.exports = { Aktualizacje };
