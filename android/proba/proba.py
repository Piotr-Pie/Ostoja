#!/usr/bin/env python3
"""Próba na wirtualnym telefonie: uruchamia program, klika jak człowiek i sprawdza, co się stało.
Użycie: proba.py <plik.apk>. Potrzebuje adb i ffmpeg."""
import http.server, json, os, re, subprocess, sys, threading, time, xml.etree.ElementTree as ET
PAK, OKNO = 'io.github.piotrpie.ostoja', 'io.github.piotrpie.ostoja/.Glowna'
TU = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(TU, 'wynik'); os.makedirs(W, exist_ok=True)
S = 'http://10.0.2.2:8123/'
stan, bledy, nr = {}, [], [0]

FILM = '''<!doctype html><meta name=viewport content="width=device-width"><title>Film</title><style>body{margin:0;font:18px sans-serif}.o{transform:translateZ(0);overflow:hidden;contain:content;margin:60px 0 0;background:#ccc}video{width:100%;display:block}</style>
<h1>Tytuł strony</h1><div class=o><div class=o><video src=film.mp4 autoplay muted loop playsinline></video></div></div><p>Opis filmu</p>
<script>const v=document.querySelector('video');setInterval(()=>{const r=v.getBoundingClientRect();fetch('/stan',{method:'POST',body:JSON.stringify({film:{czas:v.currentTime,gra:!v.paused,x:r.x,y:r.y,w:r.width,h:r.height,ow:innerWidth,oh:innerHeight,widac:document.visibilityState}})})},300)</script>'''
REKL = '''<!doctype html><meta name=viewport content="width=device-width"><title>Reklamy</title><h1>Strona z reklamami</h1><div id=AD_300>Ramka reklamowa</div><script>
const t=(n,u)=>new Promise(k=>{const s=document.createElement('script');s.src=u;s.onload=()=>k([n,'wczytany']);s.onerror=()=>k([n,'zablokowany']);document.head.append(s)});
Promise.all([t('taboola','https://cdn.taboola.com/libtrc/unip/1/tfa.js'),t('criteo','https://static.criteo.net/js/ld/ld.js'),t('regula','/js/flyad.js'),t('zwykly','/zwykly.js')]).then(async w=>{await new Promise(k=>setTimeout(k,700));w.push(['ramka',getComputedStyle(document.getElementById('AD_300')).display==='none'?'zablokowany':'wczytany']);fetch('/stan',{method:'POST',body:JSON.stringify({reklamy:Object.fromEntries(w)})})})</script>'''
RESZTA = '''<!doctype html><meta name=viewport content="width=device-width"><title>Różne</title><style>*{font-size:26px}a,select,button{display:block;margin:26px 10px}</style>
<a href=plik.zip>Pobierz archiwum</a><select id=s onchange="fetch('/stan',{method:'POST',body:JSON.stringify({wybor:this.value})})"><option value=a>Pierwsza</option><option value=b>Druga pozycja</option></select>
<a href=druga.html target=_blank>Nowe okno</a><script>setTimeout(()=>{const w=open('druga.html');fetch('/stan',{method:'POST',body:JSON.stringify({okienko:!!w})})},500)</script>'''

class Serwer(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def daj(self, b, typ='text/html; charset=utf-8', **n):
        b = b if isinstance(b, bytes) else b.encode(); kod = 200; z = self.headers.get('Range')
        cale = len(b)
        if z and typ.startswith('video'):
            m = re.match(r'bytes=(\d+)-(\d*)', z); a = int(m[1]); k = int(m[2]) if m[2] else cale - 1; b = b[a:k + 1]; kod = 206
        self.send_response(kod); self.send_header('Content-Type', typ); self.send_header('Content-Length', str(len(b))); self.send_header('Accept-Ranges', 'bytes')
        if kod == 206: self.send_header('Content-Range', f'bytes {a}-{k}/{cale}')
        for x, y in n.items(): self.send_header(x.replace('_', '-'), y)
        self.end_headers()
        try: self.wfile.write(b)
        except OSError: pass
    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/film.html': self.daj(FILM)
        elif p == '/film.mp4': self.daj(open(os.path.join(W, 'film.mp4'), 'rb').read(), 'video/mp4')
        elif p == '/reklamy.html': self.daj(REKL)
        elif p == '/reszta.html': self.daj(RESZTA)
        elif p == '/druga.html': self.daj('<!doctype html><meta name=viewport content="width=device-width"><title>Druga</title><h1>Druga strona</h1>')
        elif p in ('/zwykly.js', '/js/flyad.js'): self.daj('1', 'text/javascript', Cache_Control='no-store')
        elif p == '/plik.zip': self.daj(b'PK' + b'\0' * 5000, 'application/zip', Content_Disposition='attachment; filename="archiwum.zip"')
        else: self.send_error(404)
    def do_POST(self):
        stan.update(json.loads(self.rfile.read(int(self.headers['Content-Length'])))); stan['kiedy'] = time.time(); self.daj('ok')

def adb(*a, limit=60): return subprocess.run(['adb', *a], capture_output=True, timeout=limit).stdout.decode('utf8', 'replace')
def sh(k, **o): return adb('shell', k, **o)
def zdjecie(n):
    nr[0] += 1
    with open(os.path.join(W, f'{nr[0]:02d}-{n}.png'), 'wb') as f: f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout)
def ekran():
    sh('rm -f /sdcard/e.xml; uiautomator dump /sdcard/e.xml'); t = adb('exec-out', 'cat', '/sdcard/e.xml')
    try: return [(e.get('text') or '', e.get('content-desc') or '', [int(x) for x in re.findall(r'\d+', e.get('bounds'))]) for e in ET.fromstring(t).iter('node')]
    except ET.ParseError: return []
def znajdz(t):
    for a, b, r in ekran():
        if (t in a or t in b) and r[2] > r[0] and r[3] > r[1]: return r
def az(f, co, limit=20):
    k = time.time() + limit
    while time.time() < k:
        w = f()
        if w: return w
        time.sleep(.4)
    raise AssertionError('Nie doczekano: ' + co)
def widac(t, limit=25): return az(lambda: znajdz(t), f'„{t}” na ekranie', limit)
def klik(t, limit=25): r = widac(t, limit); sh(f'input tap {(r[0] + r[2]) // 2} {(r[1] + r[3]) // 2}')
def otworz(u): sh(f"am start -n {OKNO} -a android.intent.action.VIEW -d '{u}'")
def wOkienku(): return 'windowingMode=pinned' in (d := sh('dumpsys activity activities')) or 'mode=pinned' in d
def film(): return stan.get('film') or {}
def gra():
    a = film().get('czas', 0); time.sleep(1.2); return film().get('czas', 0) != a
def wypelnia(): f = film(); return f and f['w'] >= f['ow'] - 2 and f['h'] >= f['oh'] - 2 and abs(f['x']) < 2 and abs(f['y']) < 2

def ok(n, f):
    t = time.time()
    try: w = f(); print(f'OK   {n} ({time.time() - t:.1f} s) {w or ""}', flush=True)
    except Exception as e:
        bledy.append(n); zdjecie('BLAD')
        print(f'BŁĄD {n}: {e}', flush=True); print(f'::error title={n}::{e} | ekran: {[a or b for a, b, _ in ekran() if a or b][:25]}'.replace('\n', ' '), flush=True)

def start():
    sh(f'am start -W -n {OKNO}'); widac('Szukaj lub wpisz adres', 60); widac('YouTube', 30); r = widac('Otwarte strony'); stan['przycisk'] = ((r[0] + r[2]) // 2 - (r[2] - r[0]), (r[1] + r[3]) // 2); zdjecie('nowa-strona')
# Bez skryptów, za które uBlock podstawia atrapy (Google, Outbrain): one zawsze się wczytują.
BLOK = {'taboola': 'zablokowany', 'criteo': 'zablokowany', 'regula': 'zablokowany', 'ramka': 'zablokowany', 'zwykly': 'wczytany'}
def wynikReklam(): return az(lambda: stan.get('reklamy'), 'wynik reklam', 40)
def odswiez(): stan.pop('reklamy', None); klik('Menu'); klik('Odśwież'); return wynikReklam()
def reklamyStart():
    # Zaraz po instalacji blokada wczytuje listy; mierzymy, ile to trwa.
    a = time.time(); stan.pop('reklamy', None); otworz(S + 'reklamy.html'); r = wynikReklam(); pierwszy = r
    while r != BLOK:
        assert time.time() - a < 90, f'reklamy przechodzą po 90 s: {r}'
        r = odswiez()
    return f'po {time.time() - a:.0f} s, pierwszy wynik: {pierwszy}'
def przelacznik():
    # Bez blokady te same skrypty muszą się wczytać, inaczej próba niczego nie dowodzi.
    stan.pop('reklamy', None); klik('Menu'); klik('Blokada reklam'); r = wynikReklam(); sh('input keyevent BACK'); assert set(r.values()) == {'wczytany'}, r
    stan.pop('reklamy', None); klik('Menu'); klik('Blokada reklam'); wynikReklam(); sh('input keyevent BACK'); az(lambda: odswiez() == BLOK, 'blokada po włączeniu', 60)
def kolory():
    # Ile różnych kolorów widać w małym okienku: czarny prostokąt ma jeden.
    d = sh('dumpsys activity activities'); m = re.search(r'mBounds=Rect\((\d+), (\d+) - (\d+), (\d+)\)[^\n]*pinned|pinned[^\n]*?mBounds=Rect\((\d+), (\d+) - (\d+), (\d+)\)', d)
    assert m, 'brak położenia okienka: ' + ' '.join(x.strip()[:200] for x in d.splitlines() if 'pinned' in x)[:600]
    a, b, c, e = [int(x) for x in m.groups() if x]
    p = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout
    o = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-vf', f'crop={c - a - 60}:{e - b - 60}:{a + 30}:{b + 30},scale=32:18:flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], input=p, capture_output=True).stdout
    return len({(o[i] // 32, o[i + 1] // 32, o[i + 2] // 32) for i in range(0, len(o) - 2, 3)})
def obraz():
    k = []
    for _ in range(8):
        k.append(kolory())
        if k[-1] >= 5: return k
        time.sleep(1)
    zdjecie('czarne'); sh('input keyevent 0'); raise AssertionError(f'okienko jest puste, liczba kolorów: {k}, film: {film()}')
def reklamy(): stan.pop('reklamy', None); otworz(S + 'reklamy.html'); r = wynikReklam(); assert r == BLOK, r
def filmStrona():
    otworz(S + 'film.html'); az(lambda: film().get('gra') and film()['czas'] > .5, 'film gra'); time.sleep(1); zdjecie('film'); stan['przed'] = dict(film())
def doOkienka():
    x, y = stan['przycisk']; sh(f'input tap {x} {y}'); az(wOkienku, 'małe okienko'); az(wypelnia, f'film na całe okienko {film()}'); assert gra(), 'film stanął'; zdjecie('okienko'); return obraz()
def zOkienka():
    sh(f'am start -n {OKNO}'); az(lambda: not wOkienku(), 'powrót na pełny ekran'); time.sleep(1.5); a, b = stan['przed'], film()
    assert all(abs(a[x] - b[x]) < 3 for x in 'xywh'), f'układ strony się zmienił: {a} → {b}'; assert gra(), 'film stanął'
def dom():
    sh('input keyevent HOME'); az(wOkienku, 'okienko po wyjściu do ekranu głównego'); az(wypelnia, f'film na całe okienko {film()}'); assert gra(), 'film stanął'; zdjecie('okienko-na-pulpicie'); k = obraz(); sh(f'am start -n {OKNO}'); az(lambda: not wOkienku(), 'powrót'); return k
def oszustwo():
    l = [x for x in open(os.path.join(TU, '../app/src/main/assets/listy/cert.txt')).read().split() if '.' in x]
    otworz(f'https://{l[len(l) // 2]}/konto'); widac('Zatrzymaliśmy niebezpieczną stronę'); widac('CERT Polska'); zdjecie('oszustwo'); klik('Wróć w bezpieczne miejsce'); widac('YouTube')
def okienka():
    stan.pop('okienko', None); otworz(S + 'reszta.html'); az(lambda: 'okienko' in stan, 'próba otwarcia okienka'); assert stan['okienko'] is False, 'wyskakujące okienko przeszło'
def lista():
    a, b = widac('Pobierz archiwum'), widac('Nowe okno'); sh(f'input tap {a[0] + 90} {(a[3] + b[1]) // 2}'); klik('Druga pozycja'); az(lambda: stan.get('wybor') == 'b', 'wybór z listy')
def pobranie():
    klik('Pobierz archiwum'); widac('archiwum.zip'); zdjecie('pobieranie'); klik('Pobierz'); az(lambda: 'archiwum.zip' in sh('ls -l /sdcard/Download'), 'plik w folderze Pobrane'); widac('Pobrano'); assert ' 5002 ' in sh('ls -l /sdcard/Download/archiwum.zip'), 'zły rozmiar'; klik('Nie')
def noweOkno():
    klik('Nowe okno'); widac('Druga strona'); klik('Otwarte strony'); widac('Różne'); zdjecie('otwarte-strony'); klik('Różne'); widac('Pobierz archiwum')
def menu():
    klik('Menu'); widac('Blokada reklam'); zdjecie('menu'); sh('input keyevent BACK')
def powrot():
    # Program zabity w tle ma wrócić z tymi samymi stronami.
    sh('input keyevent HOME'); time.sleep(2); sh(f'am kill {PAK}'); time.sleep(1); sh(f'am force-stop {PAK}'); sh(f'am start -W -n {OKNO}'); widac('Pobierz archiwum', 40); reklamy()
def ciemny():
    sh('cmd uimode night yes'); time.sleep(2); klik('Strona główna'); widac('YouTube'); zdjecie('ciemny'); sh('cmd uimode night no')
def wpisanie():
    klik('Szukaj lub wpisz adres'); sh("input text '10.0.2.2:8123/druga.html'"); sh('input keyevent ENTER'); widac('Druga strona')
def youtube():
    otworz('https://m.youtube.com/watch?v=aqz-KE-bpKQ'); time.sleep(20); zdjecie('youtube'); return [a for a, _, _ in ekran() if a][:12]
def awarie():
    t = adb('logcat', '-d', '-b', 'crash'); assert PAK not in t, t[-1500:]
    t = [x for x in adb('logcat', '-d', '-b', 'system,main').splitlines() if 'ANR in ' + PAK in x]; assert not t, t[:3]

if __name__ == '__main__':
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=20', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-movflags', '+faststart', os.path.join(W, 'film.mp4')], check=True)
    threading.Thread(target=http.server.ThreadingHTTPServer(('0.0.0.0', 8123), Serwer).serve_forever, daemon=True).start()
    print(adb('install', '-r', '-g', sys.argv[1], limit=240)); adb('logcat', '-c')
    # Świeży wirtualny telefon bywa zajęty i zasłania ekran komunikatem o własnym programie startowym.
    # Awarie Ostoi i tak wykrywa ostatni test, który czyta dziennik.
    sh('settings put global hide_error_dialogs 1'); sh('input keyevent HOME'); time.sleep(15)
    if znajdz("isn't responding"): klik('Wait')
    ok('start i strona główna', start); ok('blokada reklam po instalacji', reklamyStart); ok('przełącznik reklam', przelacznik); ok('film na stronie', filmStrona); ok('film w okienku', doOkienka); ok('powrót z okienka', zOkienka)
    ok('okienko po wyjściu', dom); ok('niebezpieczna strona', oszustwo); ok('wyskakujące okienka', okienka); ok('lista wyboru', lista); ok('pobieranie', pobranie)
    ok('nowe okno i lista stron', noweOkno); ok('menu', menu); ok('powrót po zamknięciu i reklamy od razu', powrot); ok('tryb ciemny', ciemny); ok('wpisanie adresu', wpisanie); ok('YouTube (podgląd)', youtube); ok('bez awarii', awarie)
    open(os.path.join(W, 'dziennik.txt'), 'w').write(adb('logcat', '-d', '-t', '4000'))
    os.remove(os.path.join(W, 'film.mp4')); print('WSZYSTKO OK' if not bledy else f'BŁĘDY: {bledy}'); sys.exit(bool(bledy))
