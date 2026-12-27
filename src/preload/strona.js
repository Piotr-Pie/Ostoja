'use strict';
const { contextBridge, ipcRenderer, webFrame } = require('electron');
const GLOWNA = process.isMainFrame;

if (location.protocol === 'ostoja:') {
  contextBridge.exposeInMainWorld('ostoja', async (co, arg) => { const r = await ipcRenderer.invoke('strona', co, arg); if (r?.blad) throw new Error(r.blad); return r?.w; });
  ipcRenderer.on('skorka', () => { const l = document.querySelector('link[href^="skorka.css"]'); if (l) l.href = 'skorka.css?' + Date.now(); });
  ipcRenderer.on('w-karcie', () => dispatchEvent(new Event('w-karcie')));
} else if (location.protocol === 'http:' || location.protocol === 'https:') {
  const ust = ipcRenderer.sendSync('kosmetyka'); // synchronicznie: te reguły muszą zadziałać przed skryptami strony
  if (ust?.jest) reklamy(ust);
  if (ust?.yt && GLOWNA) youtube();
  sekrety();
  gotowe(() => { linki(); if (GLOWNA) { if (ust?.kontakty) kontakty(); czytanie(); jezyk(); } });
  if (GLOWNA) tlumacz();
}
function gotowe(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f, { once: true }); else f(); }

function wstaw(w) {
  if (!w) return;
  if (w.style) webFrame.insertCSS(w.style, { cssOrigin: 'user' });
  for (const s of w.skrypty || []) webFrame.executeJavaScript(s).catch(() => {});
}
function reklamy(pierwsze) {
  wstaw(pierwsze);
  const znane = new Set();
  obserwuj((el) => {
    const dom = { klasy: [], ids: [], hrefs: [] };
    const dodaj = (t, v) => { if (v && !znane.has(t + v)) { znane.add(t + v); dom[t].push(v); } };
    for (const e of el) {
      if (e.id) dodaj('ids', e.id);
      for (const k of e.classList) dodaj('klasy', k);
      if (e.localName === 'a') dodaj('hrefs', e.getAttribute('href'));
    }
    if (dom.klasy.length || dom.ids.length || dom.hrefs.length) ipcRenderer.invoke('kosmetyka-dom', dom).then(wstaw).catch(() => {});
  });
}
// Zapas na wypadek, gdy YouTube przemyci reklamę mimo filtrów: pomija ją od razu.
function youtube() {
  setInterval(() => {
    const g = document.querySelector('.html5-video-player.ad-showing'); if (!g) return;
    g.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern,.ytp-ad-skip-button')?.click();
    const v = g.querySelector('video'); if (v && isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - 0.2) { v.muted = true; v.currentTime = v.duration - 0.1; v.addEventListener('playing', () => { if (!document.querySelector('.ad-showing')) v.muted = false; }, { once: true }); }
  }, 400);
}

function linki() {
  // Losowa nazwa atrybutu, żeby strona nie mogła z góry przygotować stylu chowającego ostrzeżenie.
  const atr = 'data-o' + Math.random().toString(36).slice(2, 10);
  let styl = false;
  const wedlugAdresu = new Map(); // adres -> null (sprawdzony) albo werdykt
  const oznacz = (a, w) => {
    a.setAttribute(atr, w.poziom);
    a.title = (w.poziom === 'grozna' ? 'Niebezpieczny link. ' : 'Podejrzany link. ') + w.powod;
  };
  obserwuj((el) => {
    const nowe = new Map(), pary = [];
    for (const a of el) {
      if (a.localName !== 'a' && a.localName !== 'area') continue;
      const h = a.href;
      if (typeof h !== 'string' || !/^https?:/.test(h)) { a.removeAttribute(atr); continue; }
      if (wedlugAdresu.has(h)) { const w = wedlugAdresu.get(h); if (w) oznacz(a, w); else a.removeAttribute(atr); continue; }
      if (a.host === location.host && !a.username) { a.removeAttribute(atr); continue; }
      if (!nowe.has(h)) nowe.set(h, []);
      nowe.get(h).push(a);
      const t = (a.textContent || '').trim(); if (t.length < 80 && /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(t)) pary.push([h, t]);
    }
    const adresy = [...nowe.keys()];
    for (let i = 0; i < adresy.length; i += 500) {
      ipcRenderer.invoke('linki', adresy.slice(i, i + 500), i ? [] : pary).then((zle) => {
        for (const a of adresy.slice(i, i + 500)) wedlugAdresu.set(a, null);
        if (!zle.length) return;
        if (!styl) {
          styl = true;
          const znak = `content:"⚠ NIEBEZPIECZNY LINK"!important;display:inline-block!important;visibility:visible!important;opacity:1!important;margin:0 0 0 6px!important;padding:1px 6px!important;border-radius:3px!important;font:700 11px/16px system-ui,sans-serif!important;letter-spacing:0!important;text-transform:none!important;text-decoration:none!important;background:#b3261e!important;color:#fff!important;`;
          webFrame.insertCSS(`a[${atr}=grozna]{outline:2px solid #b3261e!important;outline-offset:2px!important}a[${atr}=grozna]::after{${znak}}a[${atr}=podejrzana]{outline:2px dashed #b26a00!important;outline-offset:2px!important}a[${atr}=podejrzana]::after{${znak.replace('NIEBEZPIECZNY', 'PODEJRZANY').replace('#b3261e', '#8a5200')}}`, { cssOrigin: 'user' });
        }
        for (const w of zle) { wedlugAdresu.set(w.adres, w); for (const a of nowe.get(w.adres) || []) if (a.href === w.adres) oznacz(a, w); }
      }).catch(() => {});
    }
  });
}

// E-maile i telefony w treści strony. Numery tylko te wyraźnie oznaczone, żeby nie łapać cen i kodów.
function kontakty() {
  const znane = new Map(), miejsca = [], EMAIL = /[a-z0-9._%+-]{1,64}@(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}/gi, TEL = /(?:(?:tel|telefon|kom|infolinia|sms|zadzwoń|numer)[^\d+\n]{0,25}((?:\+|00)?\d[\d \-()]{3,17}\d))|((?:\+|00)\d{1,3}[ -]?\d[\d \-()]{6,14}\d)/gi;
  const hl = 'ostoja-' + Math.random().toString(36).slice(2, 8); let kol = null;
  const zbierz = (korzen) => {
    const n = new Map(), dodaj = (typ, tekst, zakres) => { const k = typ + tekst.toLowerCase(); if (!n.has(k)) n.set(k, { typ, tekst, z: [] }); n.get(k).z.push(zakres); };
    for (const a of korzen.querySelectorAll?.('a[href^="mailto:"],a[href^="tel:"],a[href^="sms:"]') || []) { let t = a.getAttribute('href').replace(/^\w+:/, '').split('?')[0]; try { t = decodeURIComponent(t); } catch { /* surowy */ } if (t) { const r = new Range(); r.selectNodeContents(a); dodaj(a.protocol === 'mailto:' ? 'email' : 'telefon', t, r); } }
    const w = document.createTreeWalker(korzen, NodeFilter.SHOW_TEXT, (x) => (x.data.length > 5 && !/^(script|style|noscript|textarea)$/.test(x.parentElement?.localName) ? 1 : 3)); let ile = 0;
    for (let x; (x = w.nextNode()) && ile < 6000; ile++) { const t = x.data; if (t.includes('@')) for (const m of t.matchAll(EMAIL)) dodaj('email', m[0], zakres(x, m.index, m[0].length)); if (/\d{3}/.test(t)) for (const m of t.matchAll(TEL)) { const g = m[1] || m[2]; if (g.replace(/\D/g, '').length >= 4) dodaj('telefon', g.trim(), zakres(x, m.index + m[0].indexOf(g), g.length)); } }
    const pyt = [...n.values()].filter((x) => { const k = x.typ + x.tekst.toLowerCase(); if (znane.has(k)) { if (znane.get(k)) pokaz(x.z); return false; } znane.set(k, false); return true; }).slice(0, 300);
    if (pyt.length) ipcRenderer.invoke('kontakty', pyt.map(({ typ, tekst }) => ({ typ, tekst }))).then((zle) => { for (const z of zle) { znane.set(z.typ + z.tekst.toLowerCase(), true); const x = pyt.find((y) => y.typ === z.typ && y.tekst === z.tekst); if (x) pokaz(x.z); } }).catch(() => {});
  };
  const zakres = (x, i, d) => { const r = new Range(); r.setStart(x, i); r.setEnd(x, i + d); return r; };
  const pokaz = (z) => { if (!kol) { kol = new Highlight(); CSS.highlights.set(hl, kol); webFrame.insertCSS(`::highlight(${hl}){background-color:#ffd54a;color:#3a2500;text-decoration:underline wavy #b3261e 2px}`, { cssOrigin: 'user' }); } for (const r of z) { kol.add(r); miejsca.push(r); } };
  let nr = 0; ipcRenderer.on('pokaz-kontakt', () => { const r = miejsca[nr++ % miejsca.length]; r?.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  const zrob = () => requestIdleCallback(() => zbierz(document.body), { timeout: 1500 }); setTimeout(zrob, 400);
  let zegar; new MutationObserver((zm) => { if (zm.some((z) => z.addedNodes.length)) { clearTimeout(zegar); zegar = setTimeout(zrob, 1500); } }).observe(document.body, { childList: true, subtree: true });
}

// Hasło i numer karty zna tylko program na tym komputerze, żeby porównać je z tym, co wysyłają skrypty.
function sekrety() {
  addEventListener('input', (e) => {
    const p = e.target; if (p?.localName !== 'input') return; const karta = /cc-(number|csc)/.test(p.autocomplete || '') || /card.?num|cardnumber|numer.?karty/i.test(p.name + p.id);
    if (p.type !== 'password' && !karta) return; 
    // Synchronicznie, żeby program znał wpisany znak, zanim skrypt strony zdąży go wysłać.
    ipcRenderer.sendSync('sekret', karta ? p.value.replace(/\s/g, '') : p.value, karta ? 'karta' : 'haslo');
  }, true);
  const zatw = () => ipcRenderer.send('zatwierdzono');
  addEventListener('submit', zatw, true);
  addEventListener('keydown', (e) => { if (e.isTrusted && e.key === 'Enter' && e.target?.localName === 'input') zatw(); }, true);
  addEventListener('click', (e) => { if (e.isTrusted && e.target?.closest?.('button,[role=button],input[type=submit],input[type=button],a')) zatw(); }, true);
  addEventListener('copy', () => ipcRenderer.send('skopiowano'), true);
}

function czytanie() {
  let ruch = Date.now(), klucz; for (const z of ['scroll', 'mousemove', 'keydown', 'wheel', 'touchmove']) addEventListener(z, () => { ruch = Date.now(); }, { passive: true, capture: true });
  setInterval(() => { if (document.visibilityState !== 'visible' || !document.hasFocus() || Date.now() - ruch > 60e3) return; klucz ??= document.querySelector('meta[name="keywords"]')?.content || ''; ipcRenderer.send('puls', document.body?.textContent.length || 0, klucz); }, 5000);
}
function jezyk() { setTimeout(() => { const t = (document.body?.innerText || '').slice(0, 4000); if (t.length > 250) ipcRenderer.send('jezyk', t, document.documentElement.lang); }, 900); }

// Tłumaczenie całej strony: podmieniamy same napisy, układ i linki zostają.
function tlumacz() {
  let praca = null; const org = new Map(), zrobione = new WeakSet();
  const POMIN = 'script,style,noscript,textarea,input,select,code,pre,kbd,samp,svg,math,[translate=no],.notranslate,[contenteditable=""],[contenteditable=true]';
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const blokowy = (e) => { while (e.parentElement && /^(inline|contents)/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
  const zbierz = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) => (n.nodeType === 1 ? (n.matches(POMIN) ? 2 : 3) : /\p{L}{2}/u.test(n.data) && !zrobione.has(n) ? 1 : 3)), g = new Map();
    for (let n; (n = w.nextNode());) { const b = blokowy(n.parentElement); if (!g.has(b)) g.set(b, []); g.get(b).push(n); }
    const wys = innerHeight, l = [...g].map(([e, wezly]) => { const r = e.getBoundingClientRect(); return { blok: e, wezly, y: !r.width && !r.height ? 1e7 : r.bottom < 0 ? 1e6 - r.bottom : r.top, wid: r.bottom > 0 && r.top < wys }; });
    return l.sort((a, b) => a.y - b.y); // najpierw to, co widać
  };
  const zapisz = (n, t) => { if (!org.has(n)) org.set(n, n.data); const [, a, , b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.data); zrobione.add(n); n.data = a + t.trim() + b; };
  // Tłumaczenie bywa w innej kolejności niż oryginał, więc przestawiamy też pogrubienia i linki.
  const porz = new Map(), tekstW = (n, t) => { if (!org.has(n)) org.set(n, n.data); zrobione.add(n); n.data = t; };
  function zeZnacznikami(blok, wezly, html) {
    const seg = [], d = new DOMParser().parseFromString(html, 'text/html'); let ost = 0;
    const idz = (e) => { for (const c of e.childNodes) { if (c.nodeType === 3) { if (seg.at(-1)?.i === ost) seg.at(-1).t += c.data; else if (c.data) seg.push({ i: ost, t: c.data }); } else { const k = +c.dataset?.i; if (Number.isInteger(k) && k < wezly.length) ost = k; idz(c); } } }; idz(d.body);
    const gora = (n) => { while (n.parentNode && n.parentNode !== blok) n = n.parentNode; return n; }, prosta = seg.every((x, i) => !i || x.i > seg[i - 1].i), uzyte = new Set();
    if (prosta || blok.querySelector('iframe,video,audio,object,embed') || wezly.some((n) => gora(n).parentNode !== blok)) { for (const x of seg) { const n = wezly[x.i]; if (uzyte.has(x.i)) n.data += ' ' + x.t.trim(); else { uzyte.add(x.i); tekstW(n, x.t); } } wezly.forEach((n, i) => { if (!uzyte.has(i)) tekstW(n, ''); }); return; }
    const dzieci = [...blok.childNodes], l = [], byly = new Set(); if (!porz.has(blok)) porz.set(blok, dzieci);
    for (const x of seg) {
      const n = wezly[x.i], c = gora(n);
      if (!uzyte.has(x.i)) { uzyte.add(x.i); tekstW(n, x.t); if (!byly.has(c)) { byly.add(c); l.push(c); } } else if (c === n) { const k = new Text(x.t); zrobione.add(k); l.push(k); } else if (wezly.filter((y) => gora(y) === c).length === 1) { const k = c.cloneNode(true), w2 = document.createTreeWalker(k, NodeFilter.SHOW_TEXT); let pierwszy = true; k.removeAttribute('id'); for (let y; (y = w2.nextNode());) { y.data = pierwszy ? x.t : ''; pierwszy = false; zrobione.add(y); } l.push(k); } else n.data += x.t;
    }
    wezly.forEach((n, i) => { if (!uzyte.has(i)) tekstW(n, ''); });
    dzieci.forEach((c, i) => { if (byly.has(c)) return; const j = i ? l.indexOf(dzieci[i - 1]) + 1 : 0; l.splice(j, 0, c); }); blok.append(...l);
  }
  async function przetworz(p) {
    if (p.trwa) { p.jeszcze = true; return; } p.trwa = true;
    try {
      do {
        p.jeszcze = false; const l = zbierz();
        for (let i = 0; i < l.length && praca === p;) {
          const paczka = []; let zn = 0; while (i < l.length && paczka.length < 40 && zn < 2500) { paczka.push(l[i]); zn += l[i].wezly.reduce((a, n) => a + n.data.length, 0); i++; }
          const w = await ipcRenderer.invoke('tlumacz-bloki', paczka.map(({ wezly }) => (wezly.length === 1 ? { t: wezly[0].data.replace(/\s+/g, ' ').trim() } : { html: true, t: wezly.map((n, j) => `<b data-i="${j}">${esc(n.data.replace(/\s+/g, ' '))}</b>`).join('') })), i >= l.length);
          if (!w || praca !== p) return;
          paczka.forEach(({ wezly }, j) => {
            if (wezly.length === 1) return zapisz(wezly[0], w[j]);
zeZnacznikami(paczka[j].blok, wezly, w[j]);
          });
        }
        if (!l.length) await ipcRenderer.invoke('tlumacz-bloki', [], true);
      } while (p.jeszcze && praca === p);
    } finally { p.trwa = false; }
  }
  let obs, zegar;
  ipcRenderer.on('tlumacz', (_, z) => {
    obs?.disconnect(); clearTimeout(zegar);
    if (praca || !z) { for (const [n, t] of org) { n.data = t; zrobione.delete(n); } org.clear(); for (const [b, k] of porz) b.replaceChildren(...k); porz.clear(); }
    praca = z; if (!z) return;
    przetworz(z); obs = new MutationObserver((zm) => { if (zm.some((m) => m.addedNodes.length)) { clearTimeout(zegar); zegar = setTimeout(() => przetworz(z), 500); } }); obs.observe(document.body, { childList: true, subtree: true });
  });
}

// Zbiera nowe elementy i oddaje je paczkami, w wolnej chwili przeglądarki.
function obserwuj(f) {
  let czekaja = new Set(), zaplanowane = false;
  const oddaj = () => { zaplanowane = false; const p = czekaja; czekaja = new Set(); if (p.size) f(p); };
  const zaplanuj = () => { if (!zaplanowane) { zaplanowane = true; requestIdleCallback(oddaj, { timeout: 400 }); } };
  const dodaj = (w) => { if (w.nodeType !== 1) return; czekaja.add(w); for (const e of w.querySelectorAll('[id],[class],a[href],area[href]')) czekaja.add(e); };
  gotowe(() => {
    dodaj(document.documentElement); zaplanuj();
    new MutationObserver((zm) => {
      for (const z of zm) { if (z.type === 'attributes') czekaja.add(z.target); else for (const n of z.addedNodes) dodaj(n); }
      if (czekaja.size) zaplanuj();
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'class', 'id'] });
  });
}
