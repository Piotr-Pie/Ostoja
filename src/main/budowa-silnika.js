'use strict';
// Buduje silnik blokowania reklam z tekstu list. Działa w osobnym wątku,
// bo parsowanie trwa sekundy i zamroziłoby okno.
const { parentPort, workerData, isMainThread } = require('node:worker_threads');
const fs = require('node:fs');

function zbuduj(teksty, zasoby) {
  const { FiltersEngine } = require('@ghostery/adblocker');
  const silnik = FiltersEngine.parse(teksty.join('\n'), { enableCompression: false, loadExtendedSelectors: false });
  if (zasoby) silnik.updateResources(zasoby, String(zasoby.length));
  return silnik.serialize();
}

if (!isMainThread && workerData && workerData.plik) {
  const dane = zbuduj(workerData.teksty, workerData.zasoby);
  fs.writeFileSync(workerData.plik + '.tmp', dane);
  fs.renameSync(workerData.plik + '.tmp', workerData.plik);
  parentPort.postMessage({ rozmiar: dane.length });
}
module.exports = { zbuduj };
