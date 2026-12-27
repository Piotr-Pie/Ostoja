'use strict';
// Limiter z wyprzedzeniem 3 ms: żadna próbka nie przekroczy sufitu, więc podbicie basu nie trzeszczy.
class Limiter extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'wlaczony', defaultValue: 1, automationRate: 'k-rate' }]; }
  constructor() {
    super();
    this.n = Math.round(sampleRate * 0.003);
    this.buf = [new Float32Array(this.n), new Float32Array(this.n)];
    this.szczyty = new Float32Array(this.n);
    this.i = 0; this.wzm = 1;
    this.zwolnij = 1 - Math.exp(-1 / (sampleRate * 0.12));
    this.atak = 1 - Math.exp(-5 / this.n);
    this.max = 0; this.maxWiek = 0;
  }
  process([we], [wy], p) {
    const sufit = 0.966; // -0,3 dB
    const wl = p.wlaczony[0] > 0.5, ile = wy[0].length, n = this.n;
    const L = we[0], P = we[1] || we[0];
    for (let s = 0; s < ile; s++) {
      const l = L ? L[s] : 0, r = P ? P[s] : 0;
      const a = Math.max(Math.abs(l), Math.abs(r));
      this.szczyty[this.i] = a;
      if (a >= this.max) { this.max = a; this.maxWiek = 0; }
      else if (++this.maxWiek >= n) { let m = 0; for (let k = 0; k < n; k++) if (this.szczyty[k] > m) m = this.szczyty[k]; this.max = m; this.maxWiek = 0; }
      const cel = wl && this.max > sufit ? sufit / this.max : 1;
      this.wzm += (cel - this.wzm) * (cel < this.wzm ? this.atak : this.zwolnij);
      const nast = (this.i + 1) % n;
      let ol = this.buf[0][nast] * this.wzm, or = this.buf[1][nast] * this.wzm;
      this.buf[0][this.i] = l; this.buf[1][this.i] = r;
      if (wl) { ol = Math.max(-sufit, Math.min(sufit, ol)); or = Math.max(-sufit, Math.min(sufit, or)); }
      wy[0][s] = ol; if (wy[1]) wy[1][s] = or;
      this.i = nast;
    }
    return true;
  }
}
registerProcessor('limiter', Limiter);
