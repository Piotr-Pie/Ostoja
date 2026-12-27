'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const KANALY = ['stan', 'pobieranie', 'cel', 'dymek', 'panel', 'panel-pokaz', 'narzedzie', 'zakladka', 'postep-jezyka', 'szukaj', 'do-paska', 'znaleziono', 'komunikat', 'karta-zmieniona', 'strona-aktywna'];
contextBridge.exposeInMainWorld('most', {
  polecenie: (co, arg) => ipcRenderer.send('polecenie', co, arg),
  podpowiedzi: (t) => ipcRenderer.invoke('podpowiedzi', t),
  pytaj: async (co, arg) => { const r = await ipcRenderer.invoke('pytaj', co, arg); if (r?.blad) throw new Error(r.blad); return r?.w; },
  na: (kanal, f) => { if (KANALY.includes(kanal)) ipcRenderer.on(kanal, (_, d) => f(d)); },
});
ipcRenderer.on('skorka', () => { const l = document.querySelector('link[href^="skorka.css"]'); if (l) l.href = 'skorka.css?' + Date.now(); });
