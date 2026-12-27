'use strict';
// Steruje kartą „Muzyka”: puszcza utwory z playlisty po kolei, niezależnie od serwisu.
const path = require('node:path');
const { Muzyka, STAN, STERUJ, serwis, czysty } = require('./muzyka');
const ten = (a, b) => { try { return czysty(a) === czysty(b); } catch { return a === b; } };

class Odtwarzacz {
  constructor(prog, folder) { this.prog = prog; this.m = new Muzyka({ plik: path.join(folder, 'muzyka.json'), pobierz: prog.siec }); this.losowo = false; this.powtarzaj = false; this.stan = null; }
  widok() { const s = this.stan, k = this.cel(); if (!k || (!s && !k.slychac)) return null; const u = this.karta === k ? this.m.obecny() : null; return { karta: k.id, tytul: u?.tytul || s?.tytul || k.tytul, wykonawca: u?.wykonawca || s?.wykonawca || '', okladka: u?.okladka || s?.okladka || '', zrodlo: u?.zrodlo || serwis(k.url)?.nazwa || '', id: u?.id, gra: s ? !!s.gra : !!k.slychac, t: s?.t || 0, d: s?.d || 0, kolejka: !!u, losowo: this.losowo, powtarzaj: this.powtarzaj, blad: this.blad }; }
  // Nasza karta z muzyką albo ta, w której coś teraz słychać.
  cel() { if (this.karta?.zyje()) return this.karta; const k = this.prog.okna.filter((o) => !o.prywatne).flatMap((o) => o.karty).find((x) => x.zyje() && x.slychac); if (k) this.inna = k; return this.inna?.zyje() ? this.inna : null; }
  graj(okno, lista, id) { const u = this.m.ustawKolejke(lista, id, { losowo: this.losowo }); if (!u) return; const p = u.drm ? (id ? null : this.m.skok(1, false)) : u; if (!p) throw new Error(`${u.zrodlo} wymaga zabezpieczenia DRM, którego ta wersja nie ma. Utwór zostaje na liście, ale tu nie zagra.`); this.pusc(p, okno); }
  pusc(u, okno) {
    if (!this.karta?.zyje()) { okno ||= this.prog.okna.find((o) => !o.prywatne); if (!okno) return; this.karta = okno.nowaKarta({ url: u.url, tytul: u.tytul, wTle: true }); this.karta.muzyka = true; this.karta.obudz(); } else this.karta.idz(u.url);
    this.adres = u.url; this.prob = 0; this.bylo = false; this.blad = null; this.stan = { gra: false, t: 0, d: 0 }; this.zegar ||= setInterval(() => this.tik(), 1000); this.prog.odswiezWszystkie();
  }
  async czytaj(k) { try { return await Promise.race([k.wc.executeJavaScript(STAN), new Promise((r) => setTimeout(() => r(null), 900))]); } catch { return null; } }
  async tik() {
    const k = this.cel(); if (!k) { clearInterval(this.zegar); this.zegar = null; this.stan = null; this.prog.odswiezWszystkie(); return; }
    const s = await this.czytaj(k); if (!s) return; this.stan = s;
    if (k === this.karta && this.adres) {
      if (s.gra) this.bylo = true;
      if (!this.bylo && !k.laduje && this.prob < 12) { this.prob++; await k.wc.executeJavaScript(STERUJ.graj, true).catch(() => {}); if (this.prob === 12) this.blad = 'Serwis nie pozwolił włączyć utworu. Kliknij odtwarzanie w karcie z muzyką.'; }
      // Koniec utworu albo serwis sam przeszedł do swojego następnego.
      if (this.bylo && !s.reklama && (s.koniec || (s.d > 5 && !s.gra && s.t >= s.d - 1) || (serwis(s.url)?.id === serwis(this.adres)?.id && czystyLubNic(s.url) && !ten(s.url, this.adres)))) this.nastepny(1);
    }
    this.prog.odswiezWszystkie();
  }
  nastepny(o) { const u = this.m.skok(o, this.powtarzaj); if (u) this.pusc(u); else { this.adres = null; this.karta?.wc?.executeJavaScript(STERUJ.pauza).catch(() => {}); } }
  async steruj(co, arg) {
    if (co === 'losowo' || co === 'powtarzaj') { this[co] = !this[co]; if (co === 'losowo' && this.m.kolejka) this.m.ustawKolejke(this.m.kolejka.lista, this.m.obecny()?.id, { losowo: this.losowo }); return; }
    if (co === 'dalej' || co === 'wstecz') return this.nastepny(co === 'dalej' ? 1 : -1);
    const k = this.cel(); if (!k) return; this.zegar ||= setInterval(() => this.tik(), 1000);
    if (co === 'pauza') { const s = await this.czytaj(k); await k.wc.executeJavaScript(s?.gra ? STERUJ.pauza : STERUJ.graj, true).catch(() => {}); } else if (co === 'skocz') await k.wc.executeJavaScript(STERUJ.skocz(arg), true).catch(() => {}); else if (co === 'pokaz') k.okno.wybierz(k);
    setTimeout(() => this.tik(), 150);
  }
}
const czystyLubNic = (u) => { try { return czysty(u); } catch { return null; } };
module.exports = { Odtwarzacz };
