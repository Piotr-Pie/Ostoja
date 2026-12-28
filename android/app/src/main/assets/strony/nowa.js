'use strict';
function pokaz() {
  let l = []; try { l = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { /* bez skrótów */ }
  document.querySelector('nav').replaceChildren(...l.slice(0, 8).map(([nazwa, url]) => {
    const a = document.createElement('a'), i = document.createElement('i'), s = document.createElement('span');
    a.href = url; i.textContent = (nazwa.trim()[0] || '?').toUpperCase(); s.textContent = nazwa; a.append(i, s); return a;
  }));
}
addEventListener('hashchange', pokaz); pokaz();
