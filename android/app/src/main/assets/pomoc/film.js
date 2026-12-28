'use strict';
// Mówi programowi, czy na stronie gra film, i na czas małego okienka zostawia na ekranie sam film.
(() => {
  let port = null, okno = false, ostatni = '', znaczone = [];
  const film = () => {
    let naj = null, pole = 0;
    for (const v of document.querySelectorAll('video')) {
      if (!v.videoWidth || v.ended) continue;
      const r = v.getBoundingClientRect(), p = r.width * r.height * (v.paused ? 1 : 4);
      if (p > pole && r.width > 120) { naj = v; pole = p; }
    }
    return naj;
  };
  const polacz = () => {
    if (port) return port;
    try {
      port = browser.runtime.connectNative('ostoja');
      port.onMessage.addListener((m) => { if (m.co === 'okienko') ustaw(m.tak); });
      port.onDisconnect.addListener(() => { port = null; ostatni = ''; });
    } catch { port = null; }
    return port;
  };
  const zglos = () => {
    const v = okno ? znaczone[0] : film(), m = v ? { co: 'film', jest: true, gra: !v.paused, w: v.videoWidth, h: v.videoHeight } : { co: 'film', jest: false, gra: false, w: 0, h: 0 }, t = JSON.stringify(m);
    if (t === ostatni || (!v && !ostatni)) return;
    if (polacz()) { ostatni = t; port.postMessage(m); }
  };
  function ustaw(tak) {
    for (const e of znaczone) e.removeAttribute('data-ostoja-film');
    znaczone = []; okno = false;
    const v = tak && film();
    if (v) {
      okno = true; znaczone.push(v); v.setAttribute('data-ostoja-film', 'film');
      for (let e = v.parentElement; e && e !== document.documentElement; e = e.parentElement) { e.setAttribute('data-ostoja-film', 'droga'); znaczone.push(e); }
    }
    document.documentElement.toggleAttribute('data-ostoja-okno', okno);
    zglos();
  }
  for (const z of ['play', 'playing', 'pause', 'ended', 'loadedmetadata', 'emptied', 'resize']) document.addEventListener(z, (e) => { if (e.target instanceof HTMLVideoElement) setTimeout(zglos, 60); }, true);
  // Strona może podmienić film bez żadnego zdarzenia, np. po przejściu na inną podstronę.
  setInterval(() => { if (ostatni) zglos(); }, 1500);
  window.addEventListener('pageshow', (e) => { if (e.persisted) { port = null; ostatni = ''; zglos(); } });
})();
