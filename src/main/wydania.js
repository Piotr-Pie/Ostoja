'use strict';
// Aktualizacje programu z wydań na GitHubie. Działa tylko w zainstalowanej wersji.
const { app } = require('electron');
const fs = require('node:fs'), path = require('node:path');
function start(prog) {
  if (!app.isPackaged || !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) return;
  const { autoUpdater: a } = require('electron-updater');
  a.autoDownload = true; a.autoInstallOnAppQuit = true; a.logger = null; a.on('error', () => {});
  a.on('update-downloaded', (i) => { prog.nowaWersja = i.version; prog.powiadom({ tytul: 'Nowa wersja Ostoi jest gotowa', tresc: 'Zainstaluje się po zamknięciu przeglądarki.' }); });
  const sprawdz = () => a.checkForUpdates().catch(() => {}); sprawdz(); setInterval(sprawdz, 6 * 3600e3).unref();
}
module.exports = { start };
