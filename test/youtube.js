'use strict';
require('./pomoc')({ async zestaw(t) {
  const { okno: o, az, js, ok, czekaj, ui } = t;
  await ok('YouTube: film rusza', async () => { o.polecenie('idz', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ'); await az(() => o.aktywna.wc.getURL().includes('youtube') && !o.aktywna.laduje, 'strona', 15000); await czekaj(3000); t.zdjecie('y-1');
    const zg = await js(o, `(()=>{const b=[...document.querySelectorAll('button')].find(b=>/Odrzuć wszystko|Reject all/.test(b.ariaLabel||b.innerText));if(b)b.click();return !!b})()`); await czekaj(3000);
    await js(o, 'document.querySelector("video")?.play().catch(()=>{});0'); await czekaj(4000); t.zdjecie('y-2');
    return { zg, tytul: o.aktywna.tytul, blokad: o.aktywna.blokad, w: await js(o, '(()=>{const v=document.querySelector("video");return v&&[v.currentTime,v.videoWidth,v.error&&v.error.message,document.querySelector(".ad-showing")!==null]})()') }; });
} });
