'use strict';
// Kopiuje do folderu biblioteki/ gotowe pliki, których używa podgląd dokumentów (razem z licencjami).
const fs = require('node:fs'), path = require('node:path');
const K = path.join(__dirname, '..'), N = path.join(K, 'node_modules'), B = path.join(K, 'biblioteki');
const PLIKI = {
  'jszip.js': 'jszip/dist/jszip.min.js', 'docx.js': 'docx-preview/dist/docx-preview.min.js', 'xlsx.js': 'xlsx/dist/xlsx.full.min.js', 'pptx.mjs': '@aiden0z/pptx-renderer/dist/aiden0z-pptx-renderer.browser.es.js',
  'pdf.mjs': 'pdfjs-dist/build/pdf.min.mjs', 'pdf-watek.mjs': 'pdfjs-dist/build/pdf.worker.min.mjs', 'pdf-lib.js': '@cantoo/pdf-lib/dist/pdf-lib.min.js', 'fontkit.js': '@cantoo/fontkit/dist/fontkit.umd.min.js',
};
fs.mkdirSync(B, { recursive: true });
for (const [na, z] of Object.entries(PLIKI)) fs.copyFileSync(path.join(N, z), path.join(B, na));
const lic = [];
for (const p of ['jszip', 'docx-preview', 'xlsx', '@aiden0z/pptx-renderer', 'pdfjs-dist', '@cantoo/pdf-lib', '@cantoo/fontkit', '@ghostery/adblocker', '@browsermt/bergamot-translator', 'tldts', 'electron-updater', 'electron']) {
  const f = path.join(N, p), j = JSON.parse(fs.readFileSync(path.join(f, 'package.json'))), l = fs.readdirSync(f).find((x) => /^(licen[sc]e|copying)/i.test(x) && fs.statSync(path.join(f, x)).isFile());
  lic.push(`${j.name} ${j.version} (${j.license})\n${j.homepage || ''}\n\n${l ? fs.readFileSync(path.join(f, l), 'utf8').trim() : 'Pełny tekst licencji: https://spdx.org/licenses/' + j.license}`);
}
lic.push('Noto Sans (OFL-1.1)\n\n' + fs.readFileSync(path.join(K, 'zasoby', 'czcionki', 'OFL.txt'), 'utf8').trim());
fs.writeFileSync(path.join(B, 'LICENCJE.txt'), lic.join('\n\n' + '='.repeat(72) + '\n\n') + '\n');
console.log('biblioteki:', fs.readdirSync(B).length, 'plików');
