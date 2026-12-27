'use strict';
// Playlisty z różnych serwisów w jednym miejscu. Gra oryginalna strona serwisu, my tylko nią sterujemy.
const fs = require('node:fs');
const SERWISY = [
  { id: 'youtube', nazwa: 'YouTube', r: /^(www\.|m\.|music\.)?youtube\.com$|^youtu\.be$/, oembed: 'https://www.youtube.com/oembed?format=json&url=' }, { id: 'soundcloud', nazwa: 'SoundCloud', r: /(^|\.)soundcloud\.com$/, oembed: 'https://soundcloud.com/oembed?format=json&url=' },
  { id: 'bandcamp', nazwa: 'Bandcamp', r: /\.bandcamp\.com$/ }, { id: 'mixcloud', nazwa: 'Mixcloud', r: /(^|\.)mixcloud\.com$/, oembed: 'https://app.mixcloud.com/oembed/?format=json&url=' },
  { id: 'spotify', nazwa: 'Spotify', r: /^open\.spotify\.com$/, oembed: 'https://open.spotify.com/oembed?url=', drm: true }, { id: 'tidal', nazwa: 'Tidal', r: /(^|\.)tidal\.com$/, drm: true }, { id: 'apple', nazwa: 'Apple Music', r: /^music\.apple\.com$/, drm: true }, { id: 'deezer', nazwa: 'Deezer', r: /(^|\.)deezer\.com$/, drm: true },
];
const serwis = (url) => { let u; try { u = new URL(url); } catch { return null; } if (!/^https?:$/.test(u.protocol)) return null; return SERWISY.find((s) => s.r.test(u.hostname)) || (/\.(mp3|flac|ogg|opus|m4a|aac|wav|m3u8)$/i.test(u.pathname) ? { id: 'plik', nazwa: 'Plik lub radio' } : { id: 'inne', nazwa: u.hostname.replace(/^www\./, '') }); };
// Adres jednego utworu, bez doklejonej kolejki i śledzenia.
function czysty(url) {
  const u = new URL(url), s = serwis(url);
  if (s.id === 'youtube') { const v = u.hostname === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || /^\/(?:shorts|live|embed)\/([\w-]+)/.exec(u.pathname)?.[1]; return v ? `https://${u.hostname.startsWith('music.') ? 'music' : 'www'}.youtube.com/watch?v=${v}` : null; }
  if (s.id === 'soundcloud' && u.pathname.split('/').filter(Boolean).length < 2) return null;
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|si$|fbclid)/.test(k)) u.searchParams.delete(k);
  return u.href;
}
class Muzyka {
  constructor({ plik, pobierz }) { Object.assign(this, { plik, pobierz }); this.d = { playlisty: [], nr: 0, glosnosc: 1 }; try { Object.assign(this.d, JSON.parse(fs.readFileSync(plik, 'utf8'))); } catch { /* pusto */ } this.gra = null; }
  zapisz() { fs.writeFileSync(this.plik + '.tmp', JSON.stringify(this.d)); fs.renameSync(this.plik + '.tmp', this.plik); }
  lista(id) { return this.d.playlisty.find((p) => p.id === id); }
  nowa(nazwa) { const p = { id: ++this.d.nr, nazwa: String(nazwa || '').trim().slice(0, 80) || 'Moja playlista', utwory: [] }; this.d.playlisty.push(p); this.zapisz(); return p.id; }
  usunListe(id) { this.d.playlisty = this.d.playlisty.filter((p) => p.id !== id); this.zapisz(); }
  zmienNazwe(id, n) { const p = this.lista(id); if (p && String(n).trim()) { p.nazwa = String(n).trim().slice(0, 80); this.zapisz(); } }
  async dodaj(idListy, url, znane = {}) {
    let p = this.lista(idListy) || this.d.playlisty[0]; if (!p) p = this.lista(this.nowa('Ulubione'));
    const s = serwis(url), u = s && czysty(url); if (!u) throw new Error('To nie jest adres pojedynczego utworu.');
    if (p.utwory.some((x) => x.url === u)) return { jest: true, lista: p.nazwa };
    let { tytul, wykonawca = '', okladka = '' } = znane;
    if (!tytul && s.oembed) try { const r = await this.pobierz(s.oembed + encodeURIComponent(u), { credentials: 'omit', signal: AbortSignal.timeout(6000) }); if (r.ok) { const j = await r.json(); tytul = j.title; wykonawca = j.author_name || ''; okladka = j.thumbnail_url || ''; } } catch { /* zostaje adres */ }
    p.utwory.push({ id: ++this.d.nr, url: u, serwis: s.id, zrodlo: s.nazwa, drm: !!s.drm, tytul: String(tytul || decodeURIComponent(new URL(u).pathname.split('/').pop() || u)).slice(0, 200), wykonawca: String(wykonawca).slice(0, 120), okladka: /^https:/.test(okladka) ? okladka : '' }); this.zapisz();
    return { dodano: true, lista: p.nazwa };
  }
  usun(idListy, id) { const p = this.lista(idListy); if (p) { p.utwory = p.utwory.filter((u) => u.id !== id); this.zapisz(); } }
  przesun(idListy, id, na) { const p = this.lista(idListy), i = p?.utwory.findIndex((u) => u.id === id); if (i >= 0) { const [u] = p.utwory.splice(i, 1); p.utwory.splice(na, 0, u); this.zapisz(); } }
  // Kolejka: kolejność z playlisty albo losowa bez powtórek.
  ustawKolejke(idListy, id, { losowo } = {}) { const p = this.lista(idListy); if (!p?.utwory.length) return null; let k = p.utwory.map((u) => u.id); if (losowo) { for (let i = k.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [k[i], k[j]] = [k[j], k[i]]; } if (id) k = [id, ...k.filter((x) => x !== id)]; } this.kolejka = { lista: idListy, k, i: id ? Math.max(0, k.indexOf(id)) : 0 }; return this.obecny(); }
  obecny() { const q = this.kolejka; return q ? this.lista(q.lista)?.utwory.find((u) => u.id === q.k[q.i]) || null : null; }
  skok(o, powtarzaj) { const q = this.kolejka; if (!q) return null; for (let n = 0; n < q.k.length; n++) { q.i += o; if (q.i < 0) q.i = 0; if (q.i >= q.k.length) { if (!powtarzaj) { this.kolejka = null; return null; } q.i = 0; } const u = this.obecny(); if (u && !u.drm) return u; if (o < 0 && q.i === 0) return u; } return null; }
}
// Uruchamiane na stronie serwisu: stan odtwarzania i sterowanie.
const STAN = `(() => { const m = [...document.querySelectorAll('video,audio')].filter((x) => x.src || x.currentSrc).sort((a, b) => (b.duration || 0) - (a.duration || 0))[0], md = navigator.mediaSession?.metadata; const w = { tytul: md?.title || '', wykonawca: md?.artist || '', okladka: md?.artwork?.at(-1)?.src || '', url: location.href, reklama: !!document.querySelector('.ad-showing') };
 if (m) return { ...w, t: m.currentTime, d: isFinite(m.duration) ? m.duration : 0, gra: !m.paused, koniec: m.ended };
 const sc = document.querySelector('.playbackTimeline__progressWrapper'), pb = document.querySelector('.playControl'); if (sc && pb) return { ...w, t: +sc.getAttribute('aria-valuenow'), d: +sc.getAttribute('aria-valuemax'), gra: pb.classList.contains('playing'), koniec: false };
 return { ...w, brak: true }; })()`;
const STERUJ = { graj: `(() => { const m = document.querySelector('video,audio'); if (m && (m.src || m.currentSrc)) { m.play().catch(() => {}); return true; } const b = document.querySelector('.playControl:not(.playing),.soundTitle__playButton,.sc-button-play,.inline_player .playbutton,[class*=PlayButton]'); b?.click(); return !!b; })()`, pauza: `(() => { let n = 0; for (const m of document.querySelectorAll('video,audio')) if (!m.paused) { m.pause(); n++; } if (!n) document.querySelector('.playControl.playing')?.click(); })()`, skocz: (t) => `(() => { const m = [...document.querySelectorAll('video,audio')].find((x) => x.duration); if (m) m.currentTime = ${+t || 0}; })()` };
module.exports = { Muzyka, serwis, czysty, STAN, STERUJ };
