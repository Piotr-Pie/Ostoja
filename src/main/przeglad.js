'use strict';
// Przegląd bezpieczeństwa: pliki, ciasteczka, historia, zgody i miejsca w Windows, w których siedzą szkodniki.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { app } = require('electron');
const { skanuj, defender } = require('./skaner');
const DOBA = 864e5;

// Zbiera dane, niczego nie zmienia.
const SKRYPT = String.raw`$ErrorActionPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8
function Podpis($p){ if($p -and (Test-Path -LiteralPath $p)){ $s=Get-AuthenticodeSignature -LiteralPath $p; @{stan="$($s.Status)";kto="$($s.SignerCertificate.Subject)"} } else { @{stan='brak pliku';kto=''} } }
function Plik($c){ $c=[Environment]::ExpandEnvironmentVariables("$c"); if($c -match '^\s*"([^"]+)"'){$matches[1]} elseif($c -match '^\s*(.+?\.(exe|dll|bat|cmd|vbs|js|ps1|scr|lnk))(\s|,|$)'){$matches[1]} else {''} }
$auto=@()
foreach($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run','HKLM:\Software\Microsoft\Windows\CurrentVersion\Run','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run'){ $i=Get-Item $k; if($i){ foreach($n in $i.GetValueNames()){ $c="$($i.GetValue($n))"; $p=Plik $c; $auto+=@{nazwa=$n;polecenie=$c;plik=$p;podpis=(Podpis $p)} } } }
$sh=New-Object -ComObject WScript.Shell
foreach($f in [Environment]::GetFolderPath('Startup'),[Environment]::GetFolderPath('CommonStartup')){ Get-ChildItem -LiteralPath $f -File | Where-Object Name -ne 'desktop.ini' | ForEach-Object { $p=$_.FullName; if($_.Extension -eq '.lnk'){ $p=$sh.CreateShortcut($p).TargetPath }; $auto+=@{nazwa=$_.Name;polecenie=$p;plik=$p;podpis=(Podpis $p)} } }
$proc=@(Get-Process | Where-Object Path | Select-Object -Property ProcessName,Path -Unique | ForEach-Object { $x=@{nazwa=$_.ProcessName;plik=$_.Path}; if($_.Path -match '\\(Temp|Downloads|AppData|ProgramData|Public)\\'){ $x.podpis=(Podpis $_.Path) }; $x })
$is=Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings'
$hosts=@([IO.File]::ReadAllLines("$env:SystemRoot\System32\drivers\etc\hosts") | Where-Object { $_ -match '^\s*[0-9a-fA-F:.]+\s+\S' } | Select-Object -First 500)
$cert=@(Get-ChildItem Cert:\CurrentUser\Root,Cert:\LocalMachine\Root | ForEach-Object { "$($_.Subject)" } | Select-Object -Unique)
$d=Get-MpComputerStatus
@{auto=$auto;procesy=$proc;proxy=@{wl=[int]$is.ProxyEnable;serwer="$($is.ProxyServer)";skrypt="$($is.AutoConfigURL)"};hosts=$hosts;certyfikaty=$cert;defender=@{jest=[bool]$d;naZywo=[bool]$d.RealTimeProtectionEnabled;wiek=[int]$d.AntivirusSignatureAge}} | ConvertTo-Json -Depth 5 -Compress`;

const SZPIEDZY = /^(ardamax|akl|refog|mpk|mpkview|spyrix|spyrixfreekeylogger|kidlogger|revealer|rkfree|actualkeylogger|elitekeylogger|perfectkeylogger|bpk|allinonekeylogger|netbull|spytector|winspy|flexispy|mspy|hoverwatch|realtimespy|webwatcher|iwantsoft|njrat|darkcomet|quasar|asyncrat|remcos|nanocore|warzone)\d*$/i;
const PULPITY = { anydesk: 'AnyDesk', teamviewer: 'TeamViewer', rustdesk: 'RustDesk', ultraviewer: 'UltraViewer', ultraviewer_desktop: 'UltraViewer', supremo: 'Supremo', screenconnect: 'ScreenConnect', ammyy: 'Ammyy Admin', aa_v3: 'Ammyy Admin', 'quickassist': 'Szybka pomoc', aweray: 'AweSun', aeroadmin: 'AeroAdmin' };
const ZLE_CERT = /superfish|edellroot|dsdtestprovider|privdog|komodia|lavasoft|wajam|browser ?guard|adguard ?personal|socketdrv/i, NARZ_CERT = /fiddler|mitmproxy|charles proxy|portswigger|burp|http ?toolkit|proxyman/i;
const WYKONAWCY = /\\(wscript|cscript|mshta|powershell|cmd|rundll32|regsvr32)\.exe$/i;

function ocenSystem(d) {
  const w = [], dodaj = (id, nazwa, stan, opis, wiecej) => w.push({ id, nazwa, stan, opis, wiecej });
  const procesy = d.procesy || [], auto = d.auto || [], nz = (n) => String(n).toLowerCase().replace(/[^a-z0-9_]/g, '');
  const szp = [...procesy, ...auto].filter((p) => SZPIEDZY.test(nz(p.nazwa)) || SZPIEDZY.test(nz(path.win32.basename(p.plik || '', '.exe'))));
  dodaj('szpiedzy', 'Programy szpiegujące', szp.length ? 'zle' : 'ok', szp.length ? 'Działa program znany z podsłuchiwania klawiatury. Odłącz internet i uruchom pełne skanowanie Windows Defenderem.' : 'Nie znaleziono znanych keyloggerów ani programów szpiegujących.', szp.map((p) => `${p.nazwa}: ${p.plik}`));
  const tymcz = /\\(Temp|Downloads|Public)\\/i, zlyPodpis = (p) => p.podpis && p.podpis.stan !== 'Valid' && p.podpis.stan !== 'brak pliku';
  const dziwne = procesy.filter((p) => tymcz.test(p.plik) && zlyPodpis(p));
  dodaj('procesy', 'Uruchomione programy', dziwne.length ? 'uwaga' : 'ok', dziwne.length ? 'Te programy działają z folderu tymczasowego lub pobranych i nie mają podpisu producenta. Jeśli ich nie znasz, przeskanuj je.' : 'Żaden program bez podpisu nie działa z folderu tymczasowego.', dziwne.map((p) => p.plik));
  const start = auto.filter((a) => (zlyPodpis(a) && /\\(Temp|AppData|ProgramData|Public|Downloads)\\/i.test(a.plik)) || (WYKONAWCY.test(a.plik || '') && /https?:|-enc|-w(indowstyle)?\s+h|\.vbs|\.js\b|javascript:/i.test(a.polecenie)));
  dodaj('autostart', 'Programy startujące z Windows', start.length ? 'uwaga' : 'ok', start.length ? 'Keyloggery najczęściej uruchamiają się razem z systemem. Sprawdź te pozycje w Menedżerze zadań, zakładka „Aplikacje autostartu”.' : `Sprawdzone programy: ${auto.length}. Wszystkie wyglądają zwyczajnie.`, start.map((a) => `${a.nazwa}: ${a.polecenie}`));
  const pul = [...new Set(procesy.map((p) => Object.entries(PULPITY).find(([k]) => nz(p.nazwa).startsWith(k))?.[1]).filter(Boolean))];
  dodaj('pulpit', 'Zdalny dostęp do komputera', pul.length ? 'uwaga' : 'ok', pul.length ? `Działa ${pul.join(', ')}. Jeśli ktoś przez telefon prosił o jego instalację, zamknij go i zadzwoń do banku.` : 'Żaden program do zdalnego sterowania nie działa.');
  const px = d.proxy || {}; const lok = /^(https?=)?(127\.0\.0\.1|localhost|\[::1\])/i.test(px.serwer || '');
  dodaj('proxy', 'Droga ruchu w internecie', px.skrypt || px.wl ? 'uwaga' : 'ok', px.skrypt || px.wl ? `Ruch przechodzi przez pośrednika${lok ? ' na tym komputerze' : ''}. W firmie to normalne. W domu może podsłuchiwać strony.` : 'Połączenia idą prosto, bez pośrednika.', [px.skrypt, px.wl ? px.serwer : ''].filter(Boolean));
  const h = (d.hosts || []).map((l) => String(l?.value ?? l).trim().split(/\s+/)), podm = h.filter(([ip, ...n]) => !/^(0\.0\.0\.0|127\.|::1?$|255\.|fe80)/i.test(ip) && n.some((x) => /bank|google|microsoft|allegro|facebook|gov\.pl|windowsupdate|mbank|pkobp|ing\.pl|santander|paypal/i.test(x))), blok = h.filter(([ip, ...n]) => /^(0\.0\.0\.0|127\.)/.test(ip) && n.some((x) => /windowsupdate|defender|malwarebytes|kaspersky|eset\.|avast|virustotal/i.test(x)));
  dodaj('hosts', 'Podmienione adresy stron', podm.length ? 'zle' : blok.length ? 'uwaga' : 'ok', podm.length ? 'Plik hosts kieruje znane strony pod obcy adres. To typowy ślad wirusa bankowego.' : blok.length ? 'Plik hosts odcina strony z ochroną antywirusową.' : 'Plik hosts nie przekierowuje znanych stron.', [...podm, ...blok].map((x) => x.join(' ')));
  const c = d.certyfikaty || [], zc = c.filter((x) => ZLE_CERT.test(x)), nc = c.filter((x) => NARZ_CERT.test(x));
  dodaj('certyfikaty', 'Certyfikaty podsłuchujące', zc.length ? 'zle' : nc.length ? 'uwaga' : 'ok', zc.length ? 'Zainstalowano certyfikat, który pozwala czytać szyfrowane strony, także bankowe.' : nc.length ? 'Zainstalowano certyfikat narzędzia do podglądu ruchu. Programiści ich używają. Jeśli nie znasz tej nazwy, usuń go.' : 'Nie ma znanych certyfikatów, które podsłuchują szyfrowane strony.', [...zc, ...nc]);
  const a = d.defender || {}; if (a.jest) dodaj('antywirus', 'Windows Defender', !a.naZywo ? 'uwaga' : a.wiek > 7 ? 'uwaga' : 'ok', !a.naZywo ? 'Ochrona na żywo jest wyłączona. Jeśli nie masz innego antywirusa, włącz ją w Zabezpieczeniach Windows.' : a.wiek > 7 ? `Baza wirusów ma ${a.wiek} dni. Uruchom Windows Update.` : 'Działa i ma świeżą bazę wirusów.');
  return w;
}

class Przeglad {
  constructor(prog) { this.prog = prog; this.plik = path.join(app.getPath('userData'), 'przeglad.json'); try { this.s = JSON.parse(fs.readFileSync(this.plik, 'utf8')); } catch { this.s = {}; } this.s.zdarzenia ||= []; }
  zapisz() { try { fs.writeFileSync(this.plik + '.tmp', JSON.stringify(this.s)); fs.renameSync(this.plik + '.tmp', this.plik); } catch (e) { console.error('przeglad', e.message); } }
  zdarzenie(z) { this.s.zdarzenia = [{ czas: Date.now(), ...z }, ...this.s.zdarzenia].slice(0, 200); this.zapisz(); }
  widok() { return { ...this.s, trwa: !!this.trwa }; }
  system() {
    if (process.platform !== 'win32') return Promise.resolve(null);
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    return new Promise((r) => execFile(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(SKRYPT, 'utf16le').toString('base64')], { timeout: 90e3, windowsHide: true, maxBuffer: 2e7 }, (e, out) => { try { r(JSON.parse(out)); } catch { r(null); } }));
  }
  async ciasteczka() {
    const { sesjaStron: s, reklamy, ochrona } = this.prog, c = await s.cookies.get({}), sl = [], zl = [];
    for (const x of c) { const h = x.domain.replace(/^\./, ''), u = `https://${h}/`; if (ochrona.sprawdz(u).poziom === 'grozna') zl.push(x); else if (reklamy.sprawdz(u, 'script', 'https://przyklad.example/') || reklamy.sprawdz(`${u}pixel.gif`, 'image', 'https://przyklad.example/')) sl.push(x); }
    return { wszystkie: c.length, sledzace: sl, zle: zl };
  }
  async usunCiasteczka() { const c = await this.ciasteczka(), s = this.prog.sesjaStron, l = [...c.sledzace, ...c.zle]; for (const x of l) await s.cookies.remove(`http${x.secure ? 's' : ''}://${x.domain.replace(/^\./, '')}${x.path}`, x.name).catch(() => {}); await this.uruchom(); return l.length; }
  async pobrane() {
    const f = this.prog.pobieranie.folderDocelowy(); let l = [];
    try { l = fs.readdirSync(f, { withFileTypes: true }).filter((x) => x.isFile()).map((x) => { const p = path.join(f, x.name); return { p, nazwa: x.name, czas: fs.statSync(p).mtimeMs }; }).sort((a, b) => b.czas - a.czas).slice(0, 60); } catch { /* brak folderu */ }
    const zle = []; let av = 'brak';
    // Jeden plik naraz, żeby skanowanie nie spowolniło komputera.
    for (const x of l) { const w = await skanuj(x.p, x.nazwa).catch(() => null); if (!w) continue; if (w.av !== 'brak') av = 'jest'; if (w.av === 'wirus' || w.uwaga) zle.push({ nazwa: x.nazwa, wirus: w.av === 'wirus', uwaga: w.uwaga }); }
    return { ile: l.length, zle, av };
  }
  programu() {
    // Pliki programu porównane ze stanem zapisanym przy pierwszym uruchomieniu tej wersji.
    if (!app.isPackaged) return null;
    const p = path.join(process.resourcesPath, 'app.asar'), h = crypto.createHash('sha256').update(require('original-fs').readFileSync(p)).digest('hex'), k = app.getVersion();
    if (this.s.odcisk?.wersja !== k) { this.s.odcisk = { wersja: k, h }; return true; }
    return this.s.odcisk.h === h;
  }
  async uruchom() {
    if (this.trwa) return this.trwa;
    return (this.trwa = (async () => {
      const w = [], dodaj = (id, nazwa, stan, opis, r = {}) => w.push({ id, nazwa, stan, opis, ...r }), { prog } = this;
      const [sys, cia, pob] = await Promise.all([this.system(), this.ciasteczka(), this.pobrane()]);
      const cale = this.programu(); if (cale !== null) dodaj('program', 'Pliki przeglądarki', cale ? 'ok' : 'zle', cale ? 'Nikt ich nie zmienił od instalacji.' : 'Pliki przeglądarki zostały podmienione. Zainstaluj ją od nowa z oficjalnej strony.');
      dodaj('pobrane', 'Pobrane pliki', pob.zle.some((x) => x.wirus) ? 'zle' : pob.zle.length ? 'uwaga' : 'ok', pob.zle.length ? 'Te pliki wyglądają podejrzanie. Nie otwieraj ich, jeśli nie znasz źródła.' : `Sprawdzone ostatnie pliki: ${pob.ile}${pob.av === 'jest' ? ' razem z Windows Defenderem' : ''}. Nic podejrzanego.`, { wiecej: pob.zle.map((x) => `${x.nazwa}: ${x.wirus ? 'wykryto wirusa' : x.uwaga}`) });
      const ile = cia.sledzace.length + cia.zle.length;
      dodaj('ciasteczka', 'Ciasteczka śledzące', cia.zle.length ? 'zle' : ile ? 'uwaga' : 'ok', ile ? `${ile} z ${cia.wszystkie} ciasteczek należy do firm śledzących. Usunięcie ich nie wyloguje Cię ze zwykłych stron.` : `Sprawdzone ciasteczka: ${cia.wszystkie}. Żadne nie należy do znanych firm śledzących.`, { akcja: ile ? { co: 'ciasteczka', tekst: 'Usuń je' } : null, wiecej: [...new Set([...cia.zle, ...cia.sledzace].map((x) => x.domain.replace(/^\./, '')))].slice(0, 40) });
      const byly = prog.dane.historia('', 5000).filter((h) => Date.now() - h.czas < 90 * DOBA && prog.ochrona.sprawdz(h.url).poziom === 'grozna'), hosty = [...new Set(byly.map((h) => h.host))];
      dodaj('historia', 'Odwiedzone strony', hosty.length ? 'zle' : 'ok', hosty.length ? 'Te strony trafiły na listy oszustw już po Twojej wizycie. Jeśli podano na nich hasło lub kartę, zmień hasło i zadzwoń do banku.' : 'Żadna strona z ostatnich 90 dni nie jest dziś na liście oszustw.', { wiecej: hosty });
      const zg = [...prog.sesjaStron.ostojaZgody].filter(([, tak]) => tak).map(([k]) => k.split('|')), kam = [...new Set(zg.filter(([, u]) => u === 'media').map(([o]) => o))];
      dodaj('zgody', 'Kamera i mikrofon', kam.length ? 'uwaga' : 'ok', kam.length ? 'Te strony mogą teraz używać kamery lub mikrofonu. Zgoda wygasa po zamknięciu przeglądarki.' : 'Żadna strona nie ma teraz dostępu.', { wiecej: kam, akcja: kam.length ? { co: 'zgody', tekst: 'Odbierz zgody' } : null });
      const st = Object.values(prog.ochrona.daty), naj = Math.min(...st.map((l) => l.data)); dodaj('listy', 'Bazy zagrożeń', st.length && Date.now() - naj < 4 * DOBA ? 'ok' : 'uwaga', st.length ? `${st.length} baz, razem ${st.reduce((a, l) => a + l.wpisy, 0).toLocaleString('pl-PL')} adresów.` : 'Bazy się nie wczytały. Odśwież je w ustawieniach.', { akcja: { co: 'listy', tekst: 'Odśwież bazy' } });
      let oceny = null; try { oceny = sys && ocenSystem(sys); } catch (e) { console.error('przegląd systemu', e); }
      if (oceny) w.push(...oceny); else dodaj('system', 'System Windows', 'info', process.platform === 'win32' ? 'Windows nie pozwolił sprawdzić ustawień systemu.' : 'Sprawdzanie systemu działa tylko w Windows.');
      if (process.platform === 'win32' && !defender()) dodaj('defender', 'Antywirus', 'info', 'Nie znaleziono Windows Defendera, więc pliki sprawdzane są tylko po budowie.');
      Object.assign(this.s, { czas: Date.now(), wyniki: w }); this.zapisz(); return w;
    })().finally(() => { this.trwa = null; }));
  }
  async wTle() {
    const przed = new Set((this.s.wyniki || []).filter((x) => x.stan === 'zle').map((x) => x.id)), w = await this.uruchom().catch(() => []), n = w.filter((x) => x.stan === 'zle' && !przed.has(x.id));
    if (n.length) this.prog.powiadom({ tytul: 'Ostoja znalazła zagrożenie', tresc: n.map((x) => x.nazwa).join(', '), klik: (o) => o.otworzWewn('bezpieczenstwo') });
  }
}
module.exports = { Przeglad, ocenSystem, SKRYPT };
