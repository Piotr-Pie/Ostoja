'use strict';
// Tłumaczenie na komputerze użytkownika. Z sieci pobierane są tylko modele językowe, tekst nigdzie nie wychodzi.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const zlib = require('node:zlib');
// Otwarty rejestr projektu mozilla/translations (modele MPL-2.0).
const BAZA = 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/';
const NAZWY = { pl: 'polski', en: 'angielski', de: 'niemiecki', uk: 'ukraiński', cs: 'czeski', fr: 'francuski', es: 'hiszpański', it: 'włoski', pt: 'portugalski', ru: 'rosyjski', nl: 'niderlandzki', sk: 'słowacki', sv: 'szwedzki', da: 'duński', nb: 'norweski', fi: 'fiński', hu: 'węgierski', ro: 'rumuński', bg: 'bułgarski', lt: 'litewski', lv: 'łotewski', et: 'estoński', tr: 'turecki', el: 'grecki', ja: 'japoński', zh: 'chiński', ko: 'koreański', ar: 'arabski', hr: 'chorwacki', sl: 'słoweński', ca: 'kataloński', fa: 'perski', hi: 'hindi', id: 'indonezyjski', vi: 'wietnamski', is: 'islandzki' };
const PROBKI = { pl: 'nie jest się na że do to jak ale przez oraz może tylko być dla są', en: 'the and of to is that for with are this have from not you was', de: 'der die und das ist nicht mit für auf ein eine den von zu werden', fr: 'les des est dans une pour que qui pas sur avec sont par du au', es: 'los las que una por con para del está como más pero sus al', it: 'che di della per una sono con non più del alla anche gli nel', pt: 'que não uma para com os dos mais por como foi são ao pela', cs: 'je se na že jsou jako ale pro který tak bylo nebo podle také', sk: 'je sa na že sú ako ale pre ktorý bolo alebo podľa tiež', nl: 'de het een van en is dat niet op voor met zijn aan ook', sv: 'och att det som en är av för med den inte på till har', da: 'og at det som en er af for med den ikke på til har', ro: 'și în că este pentru care din nu sunt mai cu sau', hu: 'és hogy nem egy az van ez meg volt csak mint', tr: 've bir bu için ile olarak daha çok olan gibi', lt: 'ir kad yra su bei tai kaip buvo iš' };

function wykryj(tekst, lang = '') {
  const t = String(tekst).slice(0, 4000).toLowerCase(), ile = (r) => (t.match(r) || []).length, lit = ile(/\p{L}/gu) || 1;
  if (ile(/[\u3040-\u30ff]/g) / lit > 0.1) return 'ja'; if (ile(/[\uac00-\ud7af]/g) / lit > 0.3) return 'ko'; if (ile(/[\u4e00-\u9fff]/g) / lit > 0.3) return 'zh'; if (ile(/[\u0370-\u03ff]/g) / lit > 0.4) return 'el'; if (ile(/[\u0600-\u06ff]/g) / lit > 0.4) return 'ar';
  if (ile(/[\u0400-\u04ff]/g) / lit > 0.4) return ile(/[іїєґ]/g) > 1 ? 'uk' : ile(/ъ/g) / lit > 0.01 ? 'bg' : 'ru';
  const s = t.match(/\p{L}+/gu) || []; let naj = '', pkt = 0;
  for (const [j, w] of Object.entries(PROBKI)) { const z = new Set(w.split(' ')); let p = s.filter((x) => z.has(x)).length / (s.length || 1); if (j === 'pl') p += ile(/[ąęłśżźćń]/g) / lit; if (lang.toLowerCase().startsWith(j)) p += 0.04; if (p > pkt) { pkt = p; naj = j; } }
  const zeStrony = lang.toLowerCase().split('-')[0];
  return pkt > 0.06 ? naj : NAZWY[zeStrony] ? zeStrony : naj || '';
}

class Tlumacz {
  constructor({ folder, pobierz, postep }) { Object.assign(this, { folder, pobierz, postep }); this.modele = new Map(); this.nr = 0; this.czekaja = new Map(); this.pamiec = new Map(); fs.mkdirSync(folder, { recursive: true }); }
  async rejestr() {
    if (this.spis) return this.spis;
    const plik = path.join(this.folder, 'rejestr.json'); let d;
    try { if (Date.now() - fs.statSync(plik).mtimeMs < 7 * 864e5) d = JSON.parse(fs.readFileSync(plik, 'utf8')); } catch { /* pobierzemy */ }
    if (!d) try { const r = await this.pobierz(BAZA + 'db/models.json'); if (!r.ok) throw new Error(String(r.status)); d = (await r.json()).models; fs.writeFileSync(plik, JSON.stringify(d)); } catch { try { d = JSON.parse(fs.readFileSync(plik, 'utf8')); } catch { throw new Error('Nie udało się pobrać spisu języków. Sprawdź internet.'); } }
    const m = new Map(), wez = (l) => l?.find((x) => x.releaseStatus === 'Release') || l?.find((x) => /^Release/.test(x.releaseStatus || ''));
    for (const [k, l] of Object.entries(d)) { const x = wez(l); if (x) m.set(k, x.files); }
    if (!m.has('hr-en') && m.has('hbs-en')) m.set('hr-en', m.get('hbs-en')); // wspólny model dla chorwackiego, serbskiego i bośniackiego
    return (this.spis = m);
  }
  async jezyki() { const s = await this.rejestr(), k = new Set([...s.keys()].flatMap((x) => x.split('-'))); return Object.entries(NAZWY).filter(([j]) => k.has(j)).map(([id, nazwa]) => ({ id, nazwa })); }
  async droga(z, na) {
    const s = await this.rejestr();
    if (s.has(`${z}-${na}`)) return [[z, na]]; // brak pary: przez angielski
    if (s.has(`${z}-en`) && s.has(`en-${na}`)) return [[z, 'en'], ['en', na]];
    throw new Error(`Tłumacz nie zna jeszcze pary: ${NAZWY[z] || z} – ${NAZWY[na] || na}.`);
  }
  wolaj(name, ...args) { const id = ++this.nr; return new Promise((ok, zle) => { this.czekaja.set(id, { ok, zle }); this.watek.postMessage({ id, name, args }); }); }
  async silnik() {
    return (this.gotowy ||= (async () => {
      const w = this.watek = new Worker(path.join(__dirname, 'tlumacz-watek.js'));
      w.on('message', ({ id, result, error }) => { const c = this.czekaja.get(id); if (!c) return; this.czekaja.delete(id); error ? c.zle(new Error(error.message)) : c.ok(result); });
      w.on('error', (e) => { for (const c of this.czekaja.values()) c.zle(e); this.czekaja.clear(); this.gotowy = null; this.modele.clear(); });
      w.unref(); await this.wolaj('initialize', { cacheSize: 0 });
    })());
  }
  // Silnik z modelami zajmuje setki MB, więc po przerwie go zwalniamy.
  odpocznij(ms) { if (!this.watek || this.czekaja.size || Date.now() - (this.ostatnio || 0) < ms) return false; this.watek.terminate(); this.watek = this.gotowy = null; this.modele.clear(); return true; }
  model(z, na) {
    const k = `${z}-${na}`;
    if (!this.modele.has(k)) this.modele.set(k, (async () => {
      const pliki = Object.entries((await this.rejestr()).get(k)), f = path.join(this.folder, k); fs.mkdirSync(f, { recursive: true });
      const calosc = 24e6; let mam = 0; const b = {}, skrot = (d) => crypto.createHash('sha256').update(d).digest('hex');
      for (const [rodzaj, p] of pliki) {
        const plik = path.join(f, skrot(p.path).slice(0, 16)); let d;
        // Obok pliku leży jego skrót, więc uszkodzony lub podmieniony pobierze się od nowa.
        try { d = fs.readFileSync(plik); if (skrot(d) !== (p.uncompressedHash || fs.readFileSync(plik + '.sha', 'utf8'))) d = null; } catch { d = null; }
        if (!d) {
          const r = await this.pobierz(BAZA + p.path); if (!r.ok) throw new Error('Nie udało się pobrać słownika. Sprawdź internet i spróbuj jeszcze raz.');
          const cz = []; for await (const c of r.body) { cz.push(c); mam += c.length; this.postep?.({ para: k, procent: Math.min(99, Math.round((mam / calosc) * 100)) }); }
          d = Buffer.concat(cz); if (d[0] === 0x1f && d[1] === 0x8b) d = zlib.gunzipSync(d); if (p.uncompressedHash && skrot(d) !== p.uncompressedHash) throw new Error('Słownik pobrał się z błędem. Spróbuj jeszcze raz.');
          fs.writeFileSync(plik + '.tmp', d); fs.renameSync(plik + '.tmp', plik); fs.writeFileSync(plik + '.sha', skrot(d));
        }
        b[rodzaj] = new Uint8Array(d).buffer;
      }
      await this.silnik();
      await this.wolaj('loadTranslationModel', { from: z, to: na }, { model: b.model, shortlist: b.lexicalShortlist, vocabs: b.vocab ? [b.vocab] : [b.srcVocab, b.trgVocab], qualityModel: null, config: {} });
      this.postep?.({ para: k, procent: 100 });
    })().catch((e) => { this.modele.delete(k); throw e; }));
    return this.modele.get(k);
  }
  // teksty: tablica napisów; html: znaczniki <b data-i> zostają na swoich słowach.
  async tlumacz(teksty, z, na, html = false) {
    if (z === na) return teksty;
    this.ostatnio = Date.now();
    const d = await this.droga(z, na); for (const [a, b] of d) await this.model(a, b);
    const klucz = (t) => `${z}-${na}-${html ? 1 : 0}-${t}`, nowe = [...new Set(teksty.filter((t) => t.trim() && !this.pamiec.has(klucz(t))))];
    if (nowe.length) {
      const w = await this.wolaj('translate', { models: d.map(([from, to]) => ({ from, to })), texts: nowe.map((text) => ({ text, html, qualityScores: false })) });
      if (this.pamiec.size > 20000) this.pamiec.clear();
      nowe.forEach((t, i) => this.pamiec.set(klucz(t), w[i].target.text));
    }
    return teksty.map((t) => (t.trim() ? this.pamiec.get(klucz(t)) ?? t : t));
  }
}
module.exports = { Tlumacz, wykryj, NAZWY };
