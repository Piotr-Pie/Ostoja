'use strict';
// Skórki: użytkownik wybiera tło, pasek i akcent, resztę liczymy tak, żeby tekst był zawsze czytelny.
const GOTOWE = {
  jasna: { nazwa: 'Jasna', tlo: '#f6f8f7', pasek: '#dde4e0', akcent: '#1c6b57' },
  polciemna: { nazwa: 'Półciemna', tlo: '#3a4346', pasek: '#2d3538', akcent: '#8fd0c0' },
  ciemna: { nazwa: 'Ciemna', tlo: '#262e2b', pasek: '#161c1a', akcent: '#6cc4a8' },
  noc: { nazwa: 'Noc', tlo: '#0b0d10', pasek: '#000000', akcent: '#7fb4ff' },
  morze: { nazwa: 'Morze', tlo: '#eef4fa', pasek: '#c9dcec', akcent: '#0b5c94' },
  wrzos: { nazwa: 'Wrzos', tlo: '#f8f4fa', pasek: '#e4d8ec', akcent: '#7a3b91' },
  zachod: { nazwa: 'Zachód', tlo: '#33222b', pasek: '#241720', akcent: '#ffa46b' },
  las: { nazwa: 'Las', tlo: '#1c2a20', pasek: '#121c15', akcent: '#a7d36f' },
  kontrast: { nazwa: 'Wysoki kontrast', tlo: '#000000', pasek: '#000000', akcent: '#ffe100' },
};
const PRYWATNA = { nazwa: 'Prywatna', tlo: '#2a2333', pasek: '#1b1623', akcent: '#c9a7f0' };
const KOLOR = /^#[0-9a-f]{6}$/i;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
const jasnosc = (h) => { const [r, g, b] = rgb(h).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const kontrast = (a, b) => { const [x, y] = [jasnosc(a), jasnosc(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mieszaj = (a, b, ile) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * ile)); };
// Przesuwa kolor w stronę bieli lub czerni, aż będzie czytelny na wszystkich podanych tłach.
function czytelny(kolor, tla, ile) {
  const naj = (k) => Math.min(...tla.map((t) => kontrast(k, t)));
  if (naj(kolor) >= ile) return kolor;
  const cel = naj('#ffffff') >= naj('#000000') ? '#ffffff' : '#000000';
  for (let i = 1; i <= 20; i++) { const k = mieszaj(kolor, cel, i / 20); if (naj(k) >= ile) return k; }
  return cel;
}
function zbuduj({ tlo, pasek, akcent }) {
  // Ciemna strona z jasnym paskiem (albo odwrotnie) nie ma wspólnego czytelnego tekstu, więc pasek zbliżamy do tła.
  const wspolny = (a, b) => Math.max(...['#ffffff', '#000000'].map((t) => Math.min(kontrast(t, a), kontrast(t, b)))), dany = pasek; for (let i = 1; i <= 20 && wspolny(tlo, pasek) < Math.min(5.5, wspolny(tlo, tlo)); i++) pasek = mieszaj(dany, tlo, i / 20);
  const ciemna = kontrast(tlo, '#ffffff') > kontrast(tlo, '#000000'), biel = ciemna ? '#ffffff' : '#000000';
  const pole = ciemna ? mieszaj(tlo, '#000000', 0.28) : mieszaj(tlo, '#ffffff', 0.75), tla = [tlo, pasek, pole];
  const tekst = czytelny(mieszaj(tlo, biel, 0.86), tla, 7), akc = czytelny(akcent, [tlo, pole], 4.5), akcTlo = mieszaj(tlo, akc, 0.2);
  return { ciemna, tlo, pasek, pole, tekst, cichy: czytelny(mieszaj(tlo, tekst, 0.62), tla, 4.5), linia: mieszaj(tlo, tekst, 0.17), akcent: akc, 'akcent-tlo': akcTlo, 'na-akcencie': kontrast(akc, '#ffffff') > kontrast(akc, '#000000') ? '#ffffff' : '#000000', najazd: ciemna ? 'rgba(255,255,255,.09)' : 'rgba(0,20,15,.07)', zle: czytelny('#c4392f', [tlo, pole], 4.5), uwaga: czytelny('#a8660a', [tlo, pole], 4.5) };
}
function wybierz(ust, systemCiemny, prywatne) {
  if (prywatne) return zbuduj(PRYWATNA);
  const s = ust.skorka;
  if (s === 'wlasna') { const w = ust.wlasnaSkorka || {}; if ([w.tlo, w.pasek, w.akcent].every((k) => KOLOR.test(k))) return { ...zbuduj(w), rog: Math.max(0, Math.min(20, +w.rog || 0)), tapeta: !!w.tapeta }; }
  return zbuduj(GOTOWE[s] || GOTOWE[systemCiemny ? 'ciemna' : 'jasna']);
}
const css = (k) => `:root{color-scheme:${k.ciemna ? 'dark' : 'light'};--rog:${k.rog ?? 10}px;${Object.entries(k).filter(([, v]) => typeof v === 'string').map(([n, v]) => `--${n}:${v}`).join(';')}}` + (k.tapeta ? 'body.nowa{background:var(--tlo) url(tapeta) center/cover fixed}' : '');
module.exports = { GOTOWE, KOLOR, zbuduj, wybierz, css, kontrast, mieszaj };
