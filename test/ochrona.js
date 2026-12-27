'use strict';
const pasek = (o) => o.stan();
const strony = {
  '/a': '<title>Strona A</title><h1>A</h1><p>igła w stogu, igła</p><a id=z href="https://amiprotected.it/">zły</a> <a id=p href="https://allegro-platnosc.cfd/">podrobiony</a> <a id=d href="https://allegro.pl/">dobry</a><a id=w href="ostoja://ustawienia/">wewn</a><a id=n href="/b" target="_blank">nowa karta</a>',
  '/b': '<title>Strona B</title>B<script>document.title=typeof require+typeof process+typeof ostoja+typeof most</script>',
  '/popup': '<title>P</title><script>window.open("/b")</script>',
  '/ramka': '<title>R</title><iframe src="ostoja://ustawienia/"></iframe><iframe src="https://amiprotected.it/"></iframe>',
  '/reklama': '<title>Rek</title><div class="ad_banner">reklama</div><script>window.wynik=0</script><script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js" onerror="wynik=1"></script><script src="https://www.google-analytics.com/analytics.js" onerror="wynik+=2"></script>',
  '/prog.exe': () => ({ tresc: 'MZ-proba', nagl: { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="faktura.exe"' } }),
  '/plik.txt': () => ({ tresc: 'ala', nagl: { 'content-disposition': 'attachment; filename="plik.txt"' } }),
  '/zgoda': '<title>Z</title>',
  '/naglowki': (q) => JSON.stringify(q.headers),
};
require('electron').app.commandLine.appendSwitch('use-fake-device-for-media-stream');
require('./pomoc')({ strony, async zestaw(t) {
  const { ok, rowne, az, okno: o, prog, ui, js, wejdz, adres, czekaj } = t;
  const fs = require('node:fs'), path = require('node:path');
  await ok('nowa karta: fokus w pasku adresu', async () => { await az(() => ui(o, 'document.activeElement.id==="adres"'), 'fokus'); await czekaj(400); t.zdjecie('1-nowa'); });
  await ok('rozpoznawanie adresu i wyszukiwania', () => { const n = (x) => prog.dane.naAdres(x); rowne(n('allegro.pl'), 'http://allegro.pl/'); rowne(n('node.js jak zacząć').startsWith('https://duckduckgo.com'), true); rowne(n('node.js').startsWith('https://duckduckgo.com'), true); rowne(n('localhost:3000/x'), 'http://localhost:3000/x'); rowne(n('192.168.0.1'), 'http://192.168.0.1/'); rowne(n('javascript:alert(1)').startsWith('https://duckduckgo.com'), true); rowne(n('file:///etc/passwd').startsWith('https://duckduckgo.com'), true); });
  await ok('wejście na stronę i tytuł', async () => { await wejdz(o, adres('/a')); rowne(o.aktywna.tytul, 'Strona A'); });
  await ok('oznaczenie linków', async () => {
    const w = await az(() => js(o, `(()=>{const s=i=>getComputedStyle(document.getElementById(i),'::after').content;return s('z')!=='none'&&[s('z'),s('p'),s('d')]})()`), 'oznaczenie');
    rowne(w, ['"⚠ NIEBEZPIECZNY LINK"', '"⚠ PODEJRZANY LINK"', 'none']); t.zdjecie('2-linki');
  });
  await ok('strona nie otworzy stron wewnętrznych', async () => { await js(o, 'document.getElementById("w").click()'); await czekaj(300); rowne(o.aktywna.url, adres('/a')); });
  await ok('kliknięcie w zły link: czerwona strona', async () => { await js(o, 'document.getElementById("z").click()'); await az(() => o.aktywna.url === 'ostoja://zablokowana/', 'blokada'); await az(() => js(o, '!!document.querySelector("#t h1")'), 'treść'); rowne(pasek(o).strona.adres, 'https://amiprotected.it/'); rowne(pasek(o).strona.stan, 'grozna'); await czekaj(300); t.zdjecie('3-zablokowana'); });
  await ok('powrót z czerwonej strony', async () => { await js(o, 'document.querySelector("button.glowny").click()'); await az(() => o.aktywna.url === adres('/a'), 'powrót'); });
  await ok('wpisanie złego adresu http też blokuje', async () => { o.polecenie('idz', 'amiprotected.it'); await az(() => o.aktywna.url === 'ostoja://zablokowana/', 'blokada'); });
  await ok('piaskownica i brak dostępu do programu', async () => { await wejdz(o, adres('/b')); await az(() => o.aktywna.tytul === 'undefinedundefinedundefinedundefined', 'typy, jest: ' + o.aktywna.tytul); });
  await ok('wyskakujące okno bez kliknięcia zablokowane', async () => { o.aktywna.gest = 0; const n = o.karty.length; await wejdz(o, adres('/popup')); await czekaj(300); rowne(o.karty.length, n); });
  await ok('link z target=_blank po kliknięciu', async () => {
    await wejdz(o, adres('/a')); const n = o.karty.length, r = await js(o, 'JSON.parse(JSON.stringify(document.getElementById("n").getBoundingClientRect()))');
    const p = { x: Math.round(r.x + 5), y: Math.round(r.y + 5), button: 'left', clickCount: 1 };
    o.aktywna.wc.sendInputEvent({ type: 'mouseDown', ...p }); o.aktywna.wc.sendInputEvent({ type: 'mouseUp', ...p });
    await az(() => o.karty.length === n + 1 && o.aktywna.url === adres('/b'), 'nowa karta'); await czekaj(200); o.polecenie('zamknij'); await az(() => o.karty.length === n, 'zamknięcie');
  });
  await ok('ramki: wewnętrzna i groźna nie wczytane', async () => { await wejdz(o, adres('/ramka')); await czekaj(400); const r = await Promise.all(o.aktywna.wc.mainFrame.frames.map((f) => f.executeJavaScript('location.href+"|"+(document.body?.innerText.length||0)').catch(() => 'brak'))); if (r.some((u) => /^(ostoja:|https:)/.test(u))) throw new Error(JSON.stringify(r)); return r; });
  await ok('reklamy i śledzenie zatrzymane, puste miejsce ukryte', async () => { await wejdz(o, adres('/reklama')); await czekaj(700); const w = await js(o, '[wynik, getComputedStyle(document.querySelector(".ad_banner")).display]'); rowne(w, [w[0], "none"], "ukrycie"); if (!o.aktywna.blokad) throw new Error('nic nie zablokowano ' + JSON.stringify(w)); return { w, blokad: o.aktywna.blokad }; });
  await ok('wyłączenie blokady na stronie', async () => { o.polecenie('reklamyTu'); await czekaj(1200); rowne(o.aktywna.blokad, 0); rowne(prog.dane.ustawienia.bezReklamOff, ['strona.proba.test']); o.polecenie('reklamyTu'); await czekaj(600); });
  await ok('strona tylko po http: pytanie, potem zgoda', async () => { o.polecenie('idz', 'http://stara.lokalnie.example/a'); await az(() => o.aktywna.url === 'ostoja://bez-https/', 'pytanie'); await az(() => js(o, '!!document.getElementById("mimo")'), 'przycisk'); await czekaj(200); t.zdjecie('4-bez-https'); await js(o, 'document.getElementById("mimo").click()'); await az(() => o.aktywna.url === 'http://stara.lokalnie.example/a', 'wejście'); rowne(pasek(o).strona.stan, 'http'); });
  await ok('nagłówki: bez Electrona, z GPC', async () => { await wejdz(o, adres('/naglowki')); const h = JSON.parse(await js(o, 'document.body.innerText')); if (/electron|ostoja/i.test(JSON.stringify(h))) throw new Error(h['user-agent']); rowne(h['sec-gpc'], '1'); return h['user-agent']; });
  const pob = path.join(process.env.OSTOJA_DANE, 'pobrane'); fs.mkdirSync(pob, { recursive: true }); prog.pobieranie.folder = pob; prog.dane.ustaw({ podglad: false });
  await ok('pobieranie pliku', async () => { o.aktywna.wc.downloadURL(adres('/plik.txt')); await az(() => prog.pobieranie.lista[0]?.stan === 'gotowe', 'gotowe'); rowne(fs.readFileSync(path.join(pob, 'plik.txt'), 'utf8'), 'ala'); });
  await ok('plik exe czeka na decyzję', async () => { o.aktywna.wc.downloadURL(adres('/prog.exe')); await az(() => prog.pobieranie.lista[0]?.nazwa === 'faktura.exe', 'pytanie'); await czekaj(500); rowne(prog.pobieranie.lista[0].stan, 'pytanie'); rowne(fs.existsSync(path.join(pob, 'faktura.exe')), false); await ui(o, 'S.pobrane[0].stan').then((x) => rowne(x, 'pytanie')); t.zdjecie('5-pobrane'); prog.pobieranie.polecenie(prog.pobieranie.lista[0].id, 'zgoda'); await az(() => prog.pobieranie.lista[0].stan === 'gotowe', 'po zgodzie'); rowne(fs.readdirSync(pob).sort(), ['faktura.exe', 'plik.txt']); });
  await ok('pytanie o mikrofon: odmowa', async () => { await wejdz(o, 'http://localhost:' + t.port + '/zgoda'); js(o, 'navigator.mediaDevices.getUserMedia({audio:true}).then(()=>window.r="tak",e=>window.r=e.name);0'); const p = await az(() => o.aktywna.pytania[0], 'pytanie'); await az(() => ui(o, '!!document.querySelector("#belki .belka")'), 'belka'); o.polecenie('odpowiedz', { id: p.id, tak: false }); rowne(await az(() => js(o, 'window.r'), 'wynik'), 'NotAllowedError'); });
  await ok('szukanie na stronie', async () => { await wejdz(o, adres('/a')); await ui(o, 'otworzSzukajke(); szp.value="igła"; szp.oninput()'); await az(async () => (await ui(o, '$("#ile").textContent')) === '1 z 2', 'licznik'); await ui(o, 'zamknijSzukajke()'); });
  await ok('zakładka, historia i podpowiedzi', async () => { await ui(o, 'gwiazdka()'); await az(() => prog.dane.czyZakladka(adres('/a')), 'zakładka'); await czekaj(300); t.zdjecie('6-gwiazdka'); await ui(o, 'zamknijOkienko()'); rowne(prog.dane.historia('Strona A').length > 0, true); o.ui.webContents.focus(); await ui(o, 'pole.focus(); pole.value="Strona"; pole.dispatchEvent(new Event("input"))'); await az(() => ui(o, '!lista.hidden && lista.children.length>0'), 'lista'); await czekaj(300); t.zdjecie('6-podpowiedzi'); await ui(o, 'pole.blur()'); rowne(await ui(o, 'lista.hidden'), true); });
  await ok('menu na wierzchu strony', async () => { await ui(o, '$("#menu-przycisk").click()'); await czekaj(300); rowne(o.zNakladka, true); t.zdjecie('7-menu'); await ui(o, 'zamknijOkienko()'); await czekaj(100); rowne(o.zNakladka, false); });
  await ok('skróty klawiszowe', async () => { const n = o.karty.length, k = (keyCode, m) => o.aktywna.wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers: m }); k('t', ['control']); await az(() => o.karty.length === n + 1, 'Ctrl+T'); await czekaj(200); k('w', ['control']); await az(() => o.karty.length === n, 'Ctrl+W'); });
  await ok('strony wewnętrzne', async () => { for (const [n, s] of [['ustawienia', '.ust'], ['historia', '.wpis'], ['zakladki', '.zak'], ['bezpieczenstwo', '.punkt'], ['zadania', '.zad, #lista p'], ['tropek', '.hej']]) { o.polecenie('otworz', n); await az(() => o.aktywna.url === `ostoja://${n}/`, n); await az(() => js(o, `!!document.querySelector("${s}")`), 'treść ' + n); await czekaj(250); t.zdjecie('8-' + n); } });
  await ok('okno prywatne nie zostawia historii', async () => { const p = prog.noweOkno({ prywatne: true }); await az(() => ui(p, '!!S && !!S.strona'), 'interfejs'); await wejdz(p, adres('/b')); rowne(prog.dane.historia('Strona B').length, 0); await czekaj(200); t.zdjecie('9-prywatne'); p.win.close(); await az(() => prog.okna.length === 1, 'zamknięcie'); });
  await ok('błąd: nie ma takiej strony', async () => { o.polecenie('idz', 'https://nie-ma-takiej-strony.invalid/'); await az(() => o.aktywna.url === 'ostoja://blad/', 'błąd'); });
  await ok('zapis sesji', () => { prog.zapiszSesje(); const s = JSON.parse(fs.readFileSync(path.join(process.env.OSTOJA_DANE, 'sesja.json'))); if (!s.length || !s[0].length) throw new Error('pusto'); return s[0].length + ' kart'; });
  await ok('ciemny wygląd', async () => { require('electron').nativeTheme.themeSource = 'dark'; await wejdz(o, adres('/a')); await ui(o, 'otworzPanel("eq")'); await czekaj(700); t.zdjecie('10-ciemny-eq'); });
} });
