'use strict';
// Equalizer: dźwięk kart -> przedwzmacniacz -> 10 pasm -> limiter -> głośniki.
const eq = (() => {
  const CZEST = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const PRESETY = {
    'Płasko': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    'Mocny bas': [7, 6, 4.5, 2, 0, 0, 0, 0, 0, 0],
    'Rock': [4.5, 3.5, 2, 0, -1, -0.5, 1, 2.5, 3.5, 3.5],
    'Pop': [-1, 0, 1.5, 3, 3.5, 2.5, 1, 0, -0.5, -1],
    'Elektroniczna': [5.5, 4.5, 2, 0, -1.5, 0.5, 0, 1.5, 3.5, 4.5],
    'Klasyczna': [3, 2, 0, 0, 0, 0, -0.5, 1, 2.5, 3],
    'Wyraźna mowa': [-6, -4, -2, 0, 1.5, 3.5, 4, 3, 0.5, -2],
    'Film': [4, 3, 1, 0, 0.5, 2, 2.5, 2, 1.5, 1],
    'Słuchawki': [3, 2, 0.5, -0.5, -1, 0, 1, 2, 1.5, 2.5],
    'Cicho, nocą': [-5, -3, -1, 0.5, 1.5, 2, 1.5, 0.5, -1, -3],
  };
  const TRYBY = { 'Bez efektów': { szerokosc: 0, bas: 0, przestrzen: 0, sluchawki: false, rownaj: false }, 'Kino': { szerokosc: 45, bas: 45, przestrzen: 30, sluchawki: false, rownaj: false }, 'Koncert': { szerokosc: 60, bas: 20, przestrzen: 60, sluchawki: false, rownaj: false }, 'Słuchawki': { szerokosc: 15, bas: 25, przestrzen: 15, sluchawki: true, rownaj: false }, 'Nocą': { szerokosc: 0, bas: 0, przestrzen: 0, sluchawki: false, rownaj: true } };
  let ust = { wlaczony: true, efekty: TRYBY['Bez efektów'], pasma: CZEST.map(() => 0), przedwzmacniacz: 0, auto: true, limiter: true };
  let ctx, wejscie, filtry, lim, analiza, ef;
  const karty = new Map();

  const dB = (x) => 10 ** (x / 20);
  // Automat obniża poziom o szczyt krzywej, żeby podbicie pasm nie przesterowało.
  const wzmocnienie = () => ust.przedwzmacniacz - (ust.auto ? Math.max(0, szczyt()) : 0);
  function szczyt() { return Math.max(...ust.pasma, ...(krzywa(64) || [])); }

  async function przygotuj() {
    if (ctx) return;
    ctx = new AudioContext({ latencyHint: 'interactive' });
    await ctx.audioWorklet.addModule('limiter.js');
    wejscie = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit' });
    filtry = CZEST.map((f, i) => new BiquadFilterNode(ctx, { type: i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking', frequency: i === 0 ? 45 : i === 9 ? 11500 : f, Q: 1.41 }));
    lim = new AudioWorkletNode(ctx, 'limiter', { outputChannelCount: [2] });
    analiza = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0.75 });
    ef = efekty(); [wejscie, ...filtry, ef.we].reduce((a, b) => (a.connect(b), b)); [ef.wy, lim, analiza].reduce((a, b) => (a.connect(b), b));
    analiza.connect(ctx.destination);
    zastosuj();
  }
  // Efekty zerowe nie dotykają sygnału: ścieżka główna ma wtedy wzmocnienie dokładnie 1.
  function efekty() {
    const G = (g = 0) => new GainNode(ctx, { gain: g, channelCount: 2, channelCountMode: 'explicit' }), we = G(1), wy = G(1), e = { we, wy };
    // Bas: małe głośniki nie zagrają 50 Hz, więc dokładamy jego harmoniczne, które ucho słyszy jako głębszy dół.
    const dol = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 120, Q: 0.7 }), ks = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1; return Math.tanh(3 * x) * 0.6 + 0.4 * x * Math.abs(x); }), oversample: '4x' }), hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 60, Q: 0.7 }), lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 320, Q: 0.7 });
    e.bas = G(); const po = G(1); we.connect(po); we.connect(dol).connect(ks).connect(hp).connect(lp).connect(e.bas).connect(po);
    // Szerokość i słuchawki: każde ucho dostaje własny kanał i regulowaną część drugiego.
    const sp = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 }), me = new ChannelMergerNode(ctx, { numberOfInputs: 2 }), M = (g) => new GainNode(ctx, { gain: g }); po.connect(sp); e.wprost = [M(1), M(1)]; e.krzyz = [M(0), M(0)]; e.sluch = [M(0), M(0)];
    for (const i of [0, 1]) { sp.connect(e.wprost[i], i); e.wprost[i].connect(me, 0, i); sp.connect(e.krzyz[i], i); e.krzyz[i].connect(me, 0, 1 - i); const op = new DelayNode(ctx, { delayTime: 0.0003 }), ci = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 700, Q: 0.5 }); sp.connect(op, i); op.connect(ci).connect(e.sluch[i]); e.sluch[i].connect(me, 0, 1 - i); }
    // Przestrzeń: krótki pogłos sali, liczony na miejscu.
    const n = Math.round(ctx.sampleRate * 1.3), b = ctx.createBuffer(2, n, ctx.sampleRate); for (const c of [0, 1]) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; l += ((Math.random() * 2 - 1) - l) * (0.75 - 0.5 * Math.min(1, t)); d[i] = t < 0.012 ? 0 : l * Math.exp(-t * 4.6); } }
    const pog = new ConvolverNode(ctx, { buffer: b }), ph = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 180 }); e.pog = G(); const suma = G(1); me.connect(suma); me.connect(ph).connect(pog).connect(e.pog).connect(suma);
    const k = new DynamicsCompressorNode(ctx, { threshold: -32, knee: 24, ratio: 4, attack: 0.008, release: 0.25 }); e.czysty = G(1); e.rowny = G(); suma.connect(e.czysty).connect(wy); suma.connect(k).connect(e.rowny).connect(wy); return e;
  }
  function zastosujEfekty(t) {
    const u = ust.wlaczony ? ust.efekty : TRYBY['Bez efektów'], na = (w, v) => w.gain.setTargetAtTime(v, t, 0.03), s = 1 + (u.szerokosc / 100) * 0.9, sl = u.sluchawki ? 1 : 0;
    na(ef.bas, (u.bas / 100) * 0.9); for (const i of [0, 1]) { na(ef.wprost[i], ((1 + s) / 2) * (sl ? 0.82 : 1)); na(ef.krzyz[i], (1 - s) / 2); na(ef.sluch[i], sl * 0.32); } na(ef.pog, (u.przestrzen / 100) * 0.5); na(ef.czysty, u.rownaj ? 0 : 1); na(ef.rowny, u.rownaj ? 1 : 0);
  }
  function zastosuj() {
    if (!analiza) return;
    const t = ctx.currentTime;
    filtry.forEach((f, i) => f.gain.setTargetAtTime(ust.wlaczony ? ust.pasma[i] : 0, t, 0.02));
    wejscie.gain.setTargetAtTime(ust.wlaczony ? dB(wzmocnienie()) : 1, t, 0.02);
    lim.parameters.get('wlaczony').value = ust.limiter && ust.wlaczony ? 1 : 0; zastosujEfekty(t);
  }
  async function dolacz(id) {
    try {
      odlacz(id);
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { width: 16, height: 16, frameRate: 1 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      s.getVideoTracks().forEach((t) => t.stop());
      await przygotuj();
      if (ctx.state !== 'running') await ctx.resume();
      const zrodlo = ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks()));
      zrodlo.connect(wejscie);
      karty.set(id, { s, zrodlo });
      return true;
    } catch (e) { return String(e); }
  }
  function odlacz(id) {
    const k = karty.get(id);
    if (!k) return;
    k.s.getTracks().forEach((t) => t.stop());
    k.zrodlo.disconnect();
    karty.delete(id);
    if (!karty.size) ctx?.suspend();
  }

  // Charakterystyka w dB dla n punktów 20 Hz - 20 kHz (wzory RBJ, jak w Web Audio).
  const czestPkt = (n) => Float32Array.from({ length: n }, (_, i) => 20 * 1000 ** (i / (n - 1)));
  let pomoc;
  function krzywa(n) {
    pomoc ||= new OfflineAudioContext(1, 1, 48000);
    const f = czestPkt(n), suma = new Float32Array(n), m = new Float32Array(n), faza = new Float32Array(n);
    CZEST.forEach((c, i) => {
      if (!ust.pasma[i]) return;
      new BiquadFilterNode(pomoc, { type: i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking', frequency: i === 0 ? 45 : i === 9 ? 11500 : c, Q: 1.41, gain: ust.pasma[i] }).getFrequencyResponse(f, m, faza);
      for (let k = 0; k < n; k++) suma[k] += 20 * Math.log10(m[k]);
    });
    return suma;
  }
  return {
    CZEST, PRESETY, TRYBY, dolacz, odlacz, krzywa, wzmocnienie,
    ustaw(u) { ust = u; zastosuj(); },
    widmo() { if (!karty.size || !analiza) return null; const d = new Float32Array(analiza.frequencyBinCount); analiza.getFloatFrequencyData(d); return { d, hz: ctx.sampleRate / analiza.fftSize }; },
    aktywne: () => karty.size,
  };
})();
globalThis.eq = eq;
