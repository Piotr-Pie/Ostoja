'use strict';
// Rozpoznawanie szkodliwych adresów: listy (pewne) i oznaki oszustwa (podejrzenie).
// Wszystko sprawdzane jest na komputerze, żaden odwiedzany adres nie jest nigdzie wysyłany.
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('tldts');
const { ZAGROZENIA, POWODY } = require('./zrodla');
const { MARKI, podrobka } = require('./marki');
const ZRODLO = new Map(ZAGROZENIA.map((z) => [z.id, z]));
const TYLKO_POCZTA = new Set(['spam', 'jednorazowe']);

const DOMENA = /^(?=.{3,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z0-9-]{2,63}$/;

function rozbierzListe(tekst, format) {
  const wynik = [];
  for (let w of tekst.split('\n')) {
    w = w.trim();
    if (!w || w[0] === '#' || w[0] === '!') continue;
    if (format === 'domeny') {
      w = w.toLowerCase();
      if (DOMENA.test(w)) wynik.push(w);
    } else {
      try {
        const u = new URL(w);
        if (u.protocol === 'http:' || u.protocol === 'https:') wynik.push(u.hostname + u.pathname + u.search);
      } catch { /* pomijamy uszkodzony wiersz */ }
    }
  }
  return wynik;
}

const RYZYKOWNE_TLD = new Set(['cfd', 'sbs', 'click', 'icu', 'top', 'xyz', 'cyou', 'shop', 'store', 'online', 'site', 'live', 'buzz', 'rest', 'bond', 'lol', 'monster', 'quest', 'support', 'help', 'info', 'club', 'fun', 'space', 'website', 'vip', 'pw', 'cc', 'ru', 'su', 'tk', 'ml', 'ga', 'cf', 'gq']);
const OK = Object.freeze({ poziom: 'ok' });

class Ochrona {
  constructor() {
    this.domeny = new Map(); // id listy -> Set domen
    this.adresy = new Set();
    this.wyjatki = new Set(); // hosty przepuszczone świadomie, do zamknięcia programu
    this.daty = {};
  }

  // Zwraca liczbę wpisów; zbyt krótkiej (uszkodzonej) listy nie przyjmuje.
  wczytaj(zrodlo, tekst, data) {
    const wpisy = rozbierzListe(tekst, zrodlo.format);
    if (wpisy.length < zrodlo.min) throw new Error(`${zrodlo.nazwa}: za mało wpisów (${wpisy.length})`);
    if (zrodlo.format === 'domeny') this.domeny.set(zrodlo.id, new Set(wpisy));
    else this.adresy = new Set(wpisy);
    this.daty[zrodlo.id] = { nazwa: zrodlo.nazwa, wpisy: wpisy.length, data };
    return wpisy.length;
  }

  wczytajZDysku(foldery) {
    for (const z of ZAGROZENIA) {
      for (const f of foldery) {
        try {
          const p = path.join(f, `${z.id}.txt`);
          this.wczytaj(z, fs.readFileSync(p, 'utf8'), fs.statSync(p).mtimeMs);
          break;
        } catch { /* następny folder */ }
      }
    }
  }

  naLiscie(host, sciezka = '/', poczta = false) {
    const nazwy = [];
    let h = host.replace(/\.$/, '');
    const koniec = parse(h, { allowPrivateDomains: true }).publicSuffix;
    // Domena i jej nadrzędne, ale nigdy cała końcówka (np. .pl albo vercel.app).
    while (h.includes('.') && h !== koniec) {
      for (const [id, zbior] of this.domeny) if (zbior.has(h) && (poczta || !TYLKO_POCZTA.has(id))) nazwy.push(id);
      if (nazwy.length) break;
      h = h.slice(h.indexOf('.') + 1);
    }
    if (this.adresy.has(host + sciezka) || this.adresy.has(host + '/')) nazwy.push('openphish');
    return nazwy;
  }

  sprawdz(adres) {
    let u;
    try { u = new URL(adres); } catch { return OK; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return OK;
    const host = u.hostname;
    const listy = this.naLiscie(host, u.pathname + u.search);
    if (listy.length) {
      return {
        poziom: 'grozna', host, przepuszczona: this.wyjatki.has(host),
        rodzaj: ZRODLO.get(listy[0]).rodzaj, powod: POWODY[ZRODLO.get(listy[0]).rodzaj],
        zrodlo: listy.map((id) => ZRODLO.get(id).nazwa).join(', '),
      };
    }
    const powod = this.oznaki(u, host);
    return powod ? { poziom: 'podejrzana', host, powod } : OK;
  }

  oznaki(u, host) {
    if (u.username) return `Adres udaje stronę „${bezpiecznieDekoduj(u.username).slice(0, 40)}”, a prowadzi do ${host}.`;
    const d = parse(host, { allowPrivateDomains: true });
    if (d.isIp || !d.domain) return null;
    if (host.includes('xn--') && mieszanyAlfabet(host)) return 'Nazwa strony miesza litery z różnych alfabetów, żeby przypominać inną.';
    const podr = podrobka(d.domainWithoutSuffix || '', d.domain);
    if (podr) return `Nazwa „${d.domain}” udaje markę „${podr}”.`;
    const czesci = host.slice(0, host.length - (d.publicSuffix || '').length).split(/[.-]/);
    for (const [marka, prawdziwe] of Object.entries(MARKI)) {
      if (!czesci.includes(marka) || prawdziwe.includes(d.domain)) continue;
      const zlozona = czesci.filter(Boolean).length > 1 && host.includes('-');
      if (RYZYKOWNE_TLD.has(d.publicSuffix) || zlozona) return `Nazwa zawiera „${marka}”, ale to nie jest oficjalna strona tej firmy.`;
    }
    return null;
  }

  przepusc(host) { this.wyjatki.add(host); }
}

function bezpiecznieDekoduj(t) {
  try { return decodeURIComponent(t); } catch { return t; }
}

function mieszanyAlfabet(host) {
  const { domainToUnicode } = require('node:url');
  return domainToUnicode(host).split('.').some((c) => {
    const ile = [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u].filter((r) => r.test(c)).length;
    return ile > 1 || /^[асеорхуіѕԁһӏ0-9-]+$/u.test(c); // cały wyraz z cyrylicy wyglądającej jak łacina
  });
}

module.exports = { Ochrona, rozbierzListe };
