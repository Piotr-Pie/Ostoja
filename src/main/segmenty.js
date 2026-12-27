'use strict';
// Pobieranie jednego pliku kilkoma połączeniami naraz, z pauzą i wznawianiem po restarcie.
const fs = require('node:fs');
const MIN_PODZIAL = 2 * 1024 * 1024;
const czekaj = (ms, sygnal) => new Promise((ok, zle) => { const z = setTimeout(ok, ms); sygnal?.addEventListener('abort', () => { clearTimeout(z); zle(new Error('stop')); }, { once: true }); });

// Wspólny limit prędkości dla wszystkich pobrań (bajty na sekundę, 0 = bez limitu).
class Limit {
  constructor() { this.ile = 0; this.wolne = 0; }
  async wez(n, sygnal) {
    if (!this.ile) return;
    const t = performance.now();
    this.wolne = Math.max(this.wolne, t) + (n / this.ile) * 1000;
    const zwloka = this.wolne - t - 100;
    if (zwloka > 0) await czekaj(Math.min(zwloka, 5000), sygnal);
  }
}

// Czy serwer pozwala pobierać fragmenty i czy to na pewno ten sam plik.
async function zbadaj(pobierz, url, naglowki, calosc) {
  const r = await pobierz(url, { headers: { ...naglowki, Range: 'bytes=0-0' }, cache: 'no-store', signal: AbortSignal.timeout(6000) });
  await r.body?.cancel().catch(() => {});
  const m = /^bytes 0-0\/(\d+)$/.exec(r.headers.get('content-range') || '');
  if (r.status !== 206 || !m || !+m[1] || (calosc && +m[1] !== calosc)) return null;
  if ((r.headers.get('content-encoding') || 'identity') !== 'identity') return null;
  const etag = r.headers.get('etag');
  return { calosc: +m[1], znacznik: etag && !etag.startsWith('W/') ? etag : r.headers.get('last-modified') || null };
}

class Segmenty {
  constructor({ pobierz, url, naglowki = {}, plik, calosc, znacznik, segmenty, polaczen = 6, limit, postep }) {
    Object.assign(this, { pobierz, url, naglowki, plik, calosc, znacznik, polaczen, limit, postep });
    this.segmenty = segmenty?.length ? segmenty.map((s) => ({ ...s })) : podziel(calosc, polaczen);
  }
  get mam() { return this.segmenty.reduce((a, s) => a + s.mam, 0); }
  stan() { return this.segmenty.map(({ od, koniec, mam }) => ({ od, koniec, mam })); }

  async start() {
    this.stop = new AbortController();
    const { signal } = this.stop;
    this.uchwyt = await fs.promises.open(this.plik, fs.existsSync(this.plik) ? 'r+' : 'w+');
    try {
      if ((await this.uchwyt.stat()).size !== this.calosc) await this.uchwyt.truncate(this.calosc);
      let blad;
      const praca = Array.from({ length: this.polaczen }, (_, i) => this.pracownik(i, signal).catch((e) => { if (!signal.aborted) { blad ||= e; this.stop.abort(); } }));
      await Promise.all(praca);
      if (blad) throw blad;
      if (this.przerwane) throw new Error('stop');
      if (this.mam !== this.calosc) throw new Error('Plik jest niepełny');
      await this.uchwyt.sync();
    } finally { await this.uchwyt.close(); }
  }
  przerwij() { this.przerwane = true; this.stop?.abort(); }

  nastepny() {
    const wolny = this.segmenty.find((s) => !s.zajety && s.od + s.mam <= s.koniec);
    if (wolny) return wolny;
    // Szybkie połączenie pomaga najwolniejszemu: dzielimy największy pozostały kawałek.
    const zostalo = (s) => s.koniec + 1 - s.od - s.mam;
    const duzy = this.segmenty.filter((s) => s.zajety).sort((a, b) => zostalo(b) - zostalo(a))[0];
    if (!duzy || zostalo(duzy) < MIN_PODZIAL) return null;
    const srodek = duzy.od + duzy.mam + Math.ceil(zostalo(duzy) / 2);
    const nowy = { od: srodek, koniec: duzy.koniec, mam: 0 };
    duzy.koniec = srodek - 1;
    this.segmenty.push(nowy);
    return nowy;
  }
  async pracownik(nr, signal) {
    if (nr) await czekaj(nr * 60, signal);
    for (let s; (s = this.nastepny());) {
      s.zajety = true;
      try { await this.kawalek(s, signal, nr); } finally { s.zajety = false; }
      if (this.zaDuzo && nr >= this.zaDuzo) return; // serwer prosi o mniej połączeń
    }
  }
  async kawalek(s, signal, nr) {
    for (let proba = 0; s.od + s.mam <= s.koniec;) {
      const przed = s.mam;
      try {
        const poz = s.od + s.mam;
        const r = await this.pobierz(this.url, { headers: { ...this.naglowki, Range: `bytes=${poz}-${s.koniec}`, ...(this.znacznik ? { 'If-Range': this.znacznik } : {}) }, cache: 'no-store', signal });
        if (r.status === 429 || r.status === 503) { if (nr) { this.zaDuzo = Math.max(1, Math.min(this.zaDuzo || 99, nr)); await r.body?.cancel(); return; } throw new Error(`Serwer zajęty (${r.status})`); }
        if (r.status === 200) throw Object.assign(new Error('Plik na serwerze się zmienił'), { ostateczny: true });
        if (r.status !== 206) throw Object.assign(new Error(`Serwer odpowiedział ${r.status}`), { ostateczny: [401, 403, 404, 410, 416].includes(r.status) });
        if (!(r.headers.get('content-range') || '').startsWith(`bytes ${poz}-`)) throw Object.assign(new Error('Serwer przysłał inny fragment'), { ostateczny: true });
        const cz = r.body.getReader();
        for (;;) {
          const { done, value } = await cz.read();
          if (done) break;
          const miejsce = s.koniec + 1 - s.od - s.mam; // koniec mógł się przesunąć po podziale
          const ile = Math.min(value.length, miejsce);
          if (ile > 0) { await this.uchwyt.write(value, 0, ile, s.od + s.mam); s.mam += ile; this.postep?.(ile); await this.limit?.wez(ile, signal); }
          if (value.length >= miejsce) { await cz.cancel().catch(() => {}); break; }
        }
        if (s.od + s.mam <= s.koniec) throw new Error('Połączenie przerwane');
      } catch (e) {
        if (signal.aborted || e.ostateczny) throw e;
        proba = s.mam > przed ? 1 : proba + 1;
        if (proba > 6) throw e;
        await czekaj(Math.min(15e3, 400 * 2 ** proba), signal);
      }
    }
  }
}
function podziel(calosc, n) {
  n = Math.max(1, Math.min(n, Math.ceil(calosc / (1024 * 1024))));
  const kaw = Math.ceil(calosc / n);
  return Array.from({ length: n }, (_, i) => ({ od: i * kaw, koniec: Math.min(calosc, (i + 1) * kaw) - 1, mam: 0 })).filter((s) => s.od <= s.koniec);
}
module.exports = { Segmenty, Limit, zbadaj };
