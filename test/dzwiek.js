'use strict';
// Nagrywa to, co naprawdę trafia na głośniki, i mierzy poziomy tonów.
const { spawn, execFileSync } = require('node:child_process'); const fs = require('node:fs'), path = require('node:path');
const d = fs.mkdtempSync('/tmp/ostoja-dzw-');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=62:d=60:r=48000', '-f', 'lavfi', '-i', 'sine=1000:d=60:r=48000', '-f', 'lavfi', '-i', 'sine=8000:d=60:r=48000', '-filter_complex', '[0][1][2]amix=3:normalize=0,volume=0.8,pan=stereo|c0=c0|c1=c0', '-c:a', 'flac', d + '/t.flac']);
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', d + '/t.flac', '-ac', '1', d + '/m.flac']);
const mono = fs.readFileSync(d + '/m.flac');
const muz = fs.readFileSync(d + '/t.flac'); fs.rmSync(d, { recursive: true });
const strona = (n) => `<title>${n}</title><audio id=a loop src="http://127.0.0.1:PORT/t.flac"></audio>`;
let port;
const strony = { '/m.flac': () => ({ tresc: mono, nagl: { 'content-type': 'audio/flac', 'content-length': mono.length } }), '/m': () => strona('m').replace('PORT', port).replace('t.flac', 'm.flac'), '/t.flac': () => ({ tresc: muz, nagl: { 'content-type': 'audio/flac', 'content-length': muz.length } }), '/a': () => strona('a').replace('PORT', port), '/b': () => strona('b').replace('PORT', port) };
require('./pomoc')({ strony, async zestaw(t) {
  port = t.port; const { ok, az, okno: o, ui, js, wejdz, adres, czekaj } = t;
  const rec = spawn('parec', ['-d', 't.monitor', '--rate=48000', '--channels=1', '--format=s16le', '--latency-msec=30']); let dane = Buffer.alloc(0); rec.stdout.on('data', (b) => { dane = Buffer.concat([dane, b]); });
  const mierz = async (ms = 900) => { await czekaj(700); const od = dane.length; await czekaj(ms); const b = dane.subarray(od - (od % 2), dane.length - (dane.length % 2)), n = b.length >> 1, x = new Float64Array(n); let szczyt = 0; for (let i = 0; i < n; i++) { x[i] = b.readInt16LE(i * 2) / 32768; szczyt = Math.max(szczyt, Math.abs(x[i])); }
    // Mediana odcinków po 100 ms: korekta zegara w torze przechwytywania (ułamek próbki) nie udaje wtedy zmiany barwy.
    const N = 4800, g = (f) => { const w = []; for (let p = 0; p + N <= n; p += N / 2) { let s = 0, c = 0; for (let i = 0; i < N; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), k = 2 * Math.PI * f * i / 48000; s += x[p + i] * h * Math.sin(k); c += x[p + i] * h * Math.cos(k); } w.push(20 * Math.log10(Math.max(1e-6, 4 * Math.hypot(s, c) / N))); } w.sort((q, r) => q - r); return +w[w.length >> 1].toFixed(1); };
    return { f62: g(62), f1k: g(1000), f8k: g(8000), szczyt: +szczyt.toFixed(3) }; };
  const blisko = (a, b, tol, n) => { if (Math.abs(a - b) > tol) throw new Error(`${n}: ${a} dB, miało być ${b} dB`); };
  const eq = (z) => o.polecenie('eq', z); const pasma = (z) => Array.from({ length: 10 }, (_, i) => z[i] || 0);
  let baza;
  await wejdz(o, adres('/a')); await js(o, 'a.play()');
  await ok('dźwięk bez equalizera', async () => { await az(() => o.aktywna.slychac, 'dźwięk'); baza = await mierz(); if (baza.f1k < -40) throw new Error('cisza ' + JSON.stringify(baza)); return baza; });
  await ok('equalizer płaski nie zmienia poziomu', async () => { eq({ wlaczony: true, auto: false, limiter: false }); await az(() => ui(o, 'eq.aktywne()===1'), 'przejęcie'); const m = await mierz(); for (const f of ['f62', 'f1k', 'f8k']) blisko(m[f] - baza[f], 0, 0.7, f); return m; });
  await ok('pasmo 62 Hz +12 dB, 8 kHz −12 dB', async () => { eq({ pasma: pasma({ 1: 12, 8: -12 }) }); const m = await mierz(), w = await ui(o, '(()=>{const k=eq.krzywa(601),i=f=>k[Math.round(Math.log10(f/20)/3*600)];return [i(62),i(1000),i(8000)]})()'); blisko(m.f62 - baza.f62, w[0], 1, '62 Hz'); blisko(m.f1k - baza.f1k, w[1], 1, '1 kHz'); blisko(m.f8k - baza.f8k, w[2], 1, '8 kHz'); return { zmierzone: [m.f62 - baza.f62, m.f1k - baza.f1k, m.f8k - baza.f8k].map((x) => +x.toFixed(1)), krzywa: w.map((x) => +x.toFixed(1)) }; });
  await ok('limiter trzyma sufit', async () => { eq({ pasma: pasma({}), przedwzmacniacz: 12, limiter: true }); const m = await mierz(); if (m.szczyt > 0.975) throw new Error('szczyt ' + m.szczyt); return m; });
  await ok('automatyczne obniżanie', async () => { eq({ przedwzmacniacz: 0, auto: true, pasma: pasma({ 1: 12 }) }); const m = await mierz(); blisko(m.f62 - baza.f62, 0, 1.2, '62 Hz'); blisko(m.f1k - baza.f1k, -12, 1.2, '1 kHz'); return m; });
  t.zdjecie('x'); await ui(o, 'otworzPanel("eq")'); await czekaj(600); t.zdjecie('11-eq-gra');
  await ok('zmiana strony nie przerywa equalizera', async () => { await wejdz(o, adres('/b')); await js(o, 'a.play()'); const m = await mierz(); blisko(m.f1k - m.f62, baza.f1k - baza.f62 - 12, 1.2, 'różnica pasm'); return m; });
  await ok('wyciszenie karty', async () => { o.polecenie('wycisz', o.aktywna.id); const m = await mierz(500); if (m.szczyt > 0.001) throw new Error('słychać ' + m.szczyt); o.polecenie('wycisz', o.aktywna.id); await az(() => ui(o, 'eq.aktywne()===1'), 'powrót'); const p = await mierz(); blisko(p.f1k - baza.f1k, -12, 1.2, '1 kHz po powrocie'); });
  await ok('wyłączenie equalizera przywraca oryginał', async () => { eq({ wlaczony: false }); await az(() => ui(o, 'eq.aktywne()===0'), 'zwolnienie'); const m = await mierz(); for (const f of ['f62', 'f1k', 'f8k']) blisko(m[f] - baza[f], 0, 0.7, f); return m; });
  await ok('nagranie mono: ta sama głośność', async () => { eq({ wlaczony: false, pasma: pasma({}), auto: false }); await wejdz(o, adres('/m')); await js(o, 'a.play()'); const a = await mierz(); eq({ wlaczony: true, limiter: false }); await az(() => ui(o, 'eq.aktywne()===1'), 'przejęcie'); const b = await mierz(); blisko(b.f1k - a.f1k, 0, 0.7, '1 kHz'); return { a, b }; });
  rec.kill();
} });
