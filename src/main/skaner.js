'use strict';
// Sprawdzanie pobranego pliku: antywirus z systemu i proste oznaki podstępu.
const fs = require('node:fs'), path = require('node:path');
const { execFile } = require('node:child_process');
const PROGRAM = /\.(exe|msi|scr|com|pif|bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta|lnk|jar|cpl|dll|reg|iso|img)$/i;

function defender() {
  if (process.env.OSTOJA_TEST && process.env.OSTOJA_SKANER) return process.env.OSTOJA_SKANER;
  if (process.platform !== 'win32') return null;
  const plat = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows Defender', 'Platform');
  try {
    const w = fs.readdirSync(plat).filter((x) => /^\d/.test(x)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse().map((x) => path.join(plat, x, 'MpCmdRun.exe')).find((x) => fs.existsSync(x));
    if (w) return w;
  } catch { /* starsza instalacja */ }
  const s = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe');
  return fs.existsSync(s) ? s : null;
}
// 'czysty' | 'wirus' | 'brak' (antywirus niedostępny lub nie odpowiedział)
function antywirus(plik) {
  const prog = defender();
  if (!prog) return Promise.resolve('brak');
  return new Promise((r) => execFile(prog, ['-Scan', '-ScanType', '3', '-File', plik, '-DisableRemediation'], { timeout: 180e3, windowsHide: true }, (e, out) => {
    const t = String(out);
    if (/found no threats/i.test(t) || (!e && !/threat/i.test(t))) return r('czysty');
    r(/found \d+ threat|Threat\s+information|LIST OF DETECTED THREATS/i.test(t) ? 'wirus' : 'brak');
  }));
}

// Spis plików z archiwum ZIP (także docx/xlsx), bez rozpakowywania.
async function spisZip(u, rozmiar) {
  const n = Math.min(rozmiar, 65557), b = Buffer.alloc(n);
  await u.read(b, 0, n, rozmiar - n);
  const k = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (k < 0 || k + 20 > n) return [];
  const dl = Math.min(b.readUInt32LE(k + 12), 4e6), od = b.readUInt32LE(k + 16), kat = Buffer.alloc(dl), w = [];
  await u.read(kat, 0, dl, od);
  for (let i = 0; i + 46 <= dl && kat.readUInt32LE(i) === 0x02014b50 && w.length < 5000;) {
    const nl = kat.readUInt16LE(i + 28);
    w.push({ nazwa: kat.toString('utf8', i + 46, i + 46 + nl), haslo: !!(kat.readUInt16LE(i + 8) & 1) });
    i += 46 + nl + kat.readUInt16LE(i + 30) + kat.readUInt16LE(i + 32);
  }
  return w;
}
async function oznaki(plik, nazwa) {
  if (/\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|txt|zip|mp[34]|csv)[\s._-]*\.(exe|scr|com|pif|bat|cmd|js|vbs|lnk|hta|msi)$/i.test(nazwa)) return 'Plik ma dwa rozszerzenia i tylko udaje dokument. Tak rozsyła się wirusy i keyloggery.';
  const u = await fs.promises.open(plik, 'r');
  try {
    const { size } = await u.stat(), g = Buffer.alloc(8);
    await u.read(g, 0, 8, 0);
    if (g[0] === 0x4d && g[1] === 0x5a && size > 64 && !/\.(exe|dll|scr|com|cpl|sys|ocx|msix?|efi|mui|drv|bin|tmp)$/i.test(nazwa)) return `Plik udaje „${path.extname(nazwa) || 'zwykły plik'}”, a w środku jest programem.`;
    if (g.readUInt32LE(0) === 0x04034b50) {
      const s = await spisZip(u, size);
      if (s.some((x) => /vbaProject\.bin$/i.test(x.nazwa))) return 'Dokument zawiera makra, czyli kod uruchamiany przy otwarciu. Nie włączaj ich, jeśli nie znasz nadawcy.';
      const pr = s.find((x) => PROGRAM.test(x.nazwa));
      if (pr && !/\.(jar|apk|xpi|crx|nupkg|whl|aab|ipa)$/i.test(nazwa)) return pr.haslo ? `Archiwum jest na hasło i zawiera program „${path.basename(pr.nazwa)}”. Hasło ukrywa zawartość przed antywirusem.` : `W archiwum jest program „${path.basename(pr.nazwa)}”.`;
    }
    return null;
  } finally { await u.close(); }
}
async function skanuj(plik, nazwa) {
  const [av, uwaga] = await Promise.all([antywirus(plik), oznaki(plik, nazwa).catch(() => null)]);
  return { av, uwaga };
}
module.exports = { skanuj, oznaki, defender };
