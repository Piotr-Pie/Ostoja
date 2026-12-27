'use strict';
// Osobny wątek z silnikiem Bergamot (ten sam, którego używa Firefox).
// Pakiet podaje się za moduł ES, a ten skrypt jest w CommonJS, więc wczytujemy go wprost.
const fs = require('node:fs'), path = require('node:path'), Modul = require('node:module');
const plik = require.resolve('@browsermt/bergamot-translator/worker/translator-worker.js');
const m = new Modul(plik); m.filename = plik; m.paths = Modul._nodeModulePaths(path.dirname(plik));
m._compile(fs.readFileSync(plik, 'utf8'), plik, 'commonjs');
// Oryginalne wczytywanie WASM gubi się na ścieżkach Windows i spacjach w nazwach folderów.
globalThis.self.fetch = async () => new Response(fs.readFileSync(path.join(path.dirname(plik), 'bergamot-translator-worker.wasm')), { headers: { 'Content-Type': 'application/wasm' } });
