'use strict';
// electron skrypty/ikona.js : zasoby/ikona.svg -> ikona.png
const { app, BrowserWindow } = require('electron'); const fs = require('node:fs'), path = require('node:path');
const z = path.join(__dirname, '..', 'zasoby');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 512, height: 512, show: false, transparent: true, frame: false, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html;base64,' + Buffer.from('<body style="margin:0;overflow:hidden"><style>svg{width:512px;height:512px;display:block}</style>' + fs.readFileSync(path.join(z, 'ikona.svg'))).toString('base64'));
  await new Promise((r) => setTimeout(r, 500));
  fs.writeFileSync(path.join(z, 'ikona.png'), (await w.capturePage()).resize({ width: 512, height: 512 }).toPNG()); app.quit();
});
