'use strict';
const { execFileSync } = require('node:child_process'); const fs = require('node:fs');
const d = fs.mkdtempSync('/tmp/ostoja-kod-'); const V = ['-f', 'lavfi', '-i', 'testsrc=s=192x108:r=15:d=2'], A = ['-f', 'lavfi', '-i', 'sine=440:d=2'];
const pliki = { 'H.264 + AAC (mp4)': ['a.mp4', 'video/mp4', [...V, ...A, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart']], 'VP9 + Opus (webm)': ['b.webm', 'video/webm', [...V, ...A, '-c:v', 'libvpx-vp9', '-cpu-used', '8', '-deadline', 'realtime', '-c:a', 'libopus']], 'AV1 (mp4)': ['c.mp4', 'video/mp4', [...V, '-c:v', 'libaom-av1', '-cpu-used', '8', '-usage', 'realtime', '-movflags', '+faststart']], 'HEVC (mp4)': ['d.mp4', 'video/mp4', [...V, '-c:v', 'libx265', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p', '-x265-params', 'log-level=none', '-movflags', '+faststart']], MP3: ['e.mp3', 'audio/mpeg', [...A, '-c:a', 'libmp3lame']], FLAC: ['f.flac', 'audio/flac', [...A]], 'Vorbis (ogg)': ['g.ogg', 'audio/ogg', [...A, '-c:a', 'libvorbis']], WAV: ['h.wav', 'audio/wav', [...A]], 'AC-3 (mp4)': ['i.mp4', 'video/mp4', [...V, ...A, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'ac3', '-movflags', '+faststart']] };
const strony = { '/': '<title>k</title><video id=v muted></video>' };
for (const [n, [p, typ, arg]] of Object.entries(pliki)) { try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...arg, d + '/' + p]); const b = fs.readFileSync(d + '/' + p); strony['/' + p] = () => ({ tresc: b, nagl: { 'content-type': typ, 'content-length': b.length } }); } catch (e) { console.log('nie zakodowano', n, e.message.slice(0, 80)); } }
fs.rmSync(d, { recursive: true });
require('./pomoc')({ strony, async zestaw(t) {
  await t.wejdz(t.okno, t.adres('/'));
  for (const [n, [p]] of Object.entries(pliki)) if (strony['/' + p]) {
    const w = await t.js(t.okno, `new Promise(r=>{v.onerror=()=>r('nie gra: '+v.error.message);v.ontimeupdate=()=>v.currentTime>.4&&r('gra '+[v.videoWidth&&'obraz '+v.videoWidth+'x'+v.videoHeight,v.webkitAudioDecodedByteCount&&'dźwięk'].filter(Boolean).join(' + '));setTimeout(()=>r('nie gra: czas'),5000);v.src='/${p}';v.play().catch(()=>{})})`);
    console.log(`${w.startsWith('gra') ? 'OK   ' : 'BRAK '} ${n}: ${w}`);
  }
} });
