'use strict';
// Panele bocznego paska. Każdy ma buduj(panel, dane) i opcjonalnie stan(), wołane przy zmianie stanu programu.
const naglowek = (t, ...r) => el('div', { className: 'rzad' }, el('h2', { textContent: t }), ...r, zamknijX());
const guzik = (t, f, k = 'tekst') => el('button', { className: k, textContent: t, onclick: f });
const ikPrz = (n, t, f) => el('button', { className: 'ik', title: t, ariaLabel: t, onclick: (e) => { e.stopPropagation(); f(e); } }, ikona(n));
const pusto = (t) => el('p', { className: 'opis', textContent: t });
const kiedy = (t) => { const d = new Date(t), dz = new Date(); dz.setHours(0, 0, 0, 0); const r = Math.floor((new Date(t).setHours(0, 0, 0, 0) - dz) / 864e5 + 0.1), g = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }); return (r === 0 ? 'dziś' : r === 1 ? 'jutro' : r === -1 ? 'wczoraj' : d.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short' })) + ` ${g}`; };
// Dwa kliknięcia zamiast okienka z pytaniem.
const napewno = (t, f) => { const b = guzik(t, () => { if (b.dataset.p) return f(); b.dataset.p = 1; b.textContent = 'Na pewno?'; setTimeout(() => { delete b.dataset.p; b.textContent = t; }, 2500); }); return b; };
const czekaj1 = async (b, t, f) => { const s = b.textContent; b.disabled = true; b.textContent = t; try { return await f(); } catch { /* komunikat już pokazany */ } finally { b.disabled = false; b.textContent = s; } };

globalThis.PANELE = {
  // ---- zakładki ----
  zakladki: (() => {
    let l, q; const rys = async () => {
      const t = q.value.trim(), d = await py('zakladki', t ? { szukaj: t, bezLicznikow: true } : { bezLicznikow: true }); if (panel !== 'zakladki' || q.value.trim() !== t) return;
      const poz = (z) => el('button', { className: 'wiersz', title: z.url, onclick: (e) => (e.ctrlKey ? py('otworz', z.url) : py('idzUi', z.url)), onauxclick: (e) => { if (e.button === 1) py('otworz', z.url); } }, ikonka(z), el('div', {}, el('strong', { textContent: z.tytul }), el('small', { textContent: ladnyAdres(z.url) })));
      if (t) return l.replaceChildren(...(d.lista.length ? d.lista.slice(0, 80).map(poz) : [pusto('Nic nie pasuje. Szukam też w treści zapisanych stron.')]));
      const wF = Map.groupBy(d.lista, (z) => z.folder);
      l.replaceChildren(...d.foldery.filter((f) => f.ile).map((f) => el('details', { open: d.foldery.length < 4 }, el('summary', { className: 'wiersz' }, ikona('folder'), el('div', {}, el('strong', { textContent: f.nazwa })), el('small', { textContent: f.ile })), ...(wF.get(f.id) || []).slice(0, 100).map(poz))), ...(wF.get(null) || []).slice(0, 100).map(poz), ...(d.lista.length ? [] : [pusto('Zapisz pierwszą stronę gwiazdką w pasku adresu. Folder dobierzemy sami.')]));
    };
    return { buduj(p) { q = el('input', { className: 'pole', type: 'text', placeholder: 'Szukaj w zakładkach i w treści stron', oninput: rys }); l = el('div'); p.replaceChildren(naglowek('Zakładki'), /^https?:/.test(S.strona?.adres) ? guzik(S.strona.zakladka ? 'Zmień zakładkę tej strony' : 'Zapisz tę stronę', () => gwiazdka(), 'szeroki') : null, el('div', { style: 'margin:10px 0' }, q), l, el('div', { className: 'grupa' }, guzik('Wszystkie i porządki', () => P('otworz', 'zakladki')))); [...p.childNodes].forEach((x) => { if (x.nodeType === 3) x.remove(); }); rys(); } };
  })(),

  // ---- zadania ----
  zadania: (() => {
    let l, n, wpis; const rys = async () => {
      const d = await py('zadania'); if (panel !== 'zadania') return; const t = Date.now();
      const poz = (z) => el('div', { className: 'wiersz' }, el('input', { type: 'checkbox', className: 'ptak', ariaLabel: `Zrobione: ${z.tytul}`, onchange: () => setTimeout(() => py('zadanieZrobione', { id: z.id }).then(rys), 220) }), el('button', { className: 'srodek', title: z.url || z.tytul, onclick: () => z.url && py('otworz', z.url) }, el('strong', { textContent: (z.priorytet ? '❗ ' : '') + z.tytul }), el('small', { className: z.termin && z.termin < t ? 'zle' : '', textContent: [z.termin ? kiedy(z.termin) : '', z.powtarzaj ? 'powtarza się' : '', z.url ? ladnyAdres(z.url).replace(/^http:\/\//, '').split('/')[0] : '', z.lista ? '#' + z.lista : ''].filter(Boolean).join(' · ') })), ikPrz('zegar', 'Odłóż o godzinę', () => py('zadanieOdloz', { id: z.id, ms: 3600e3 }).then(rys)), ikPrz('kosz', 'Usuń', () => py('zadanieUsun', z.id).then(rys)));
      const gr = [['Zaległe', d.otwarte.filter((z) => z.termin && z.termin <= t)], ['Dziś i jutro', d.otwarte.filter((z) => z.termin > t && z.termin < t + 48 * 3600e3)], ['Później', d.otwarte.filter((z) => z.termin >= t + 48 * 3600e3)], ['Bez terminu', d.otwarte.filter((z) => !z.termin)]].filter(([, x]) => x.length);
      l.replaceChildren(...(gr.length ? gr.flatMap(([g, x]) => [el('h3', { textContent: g }), ...x.map(poz)]) : [pusto('Nic do zrobienia. Wpisz na przykład „obejrzyj tę stronę za 2 godziny”.')]));
      n.replaceChildren(...(d.notatki.length ? [el('h3', { textContent: 'Notatki' }), ...d.notatki.slice(0, 20).map((x) => el('div', { className: 'wiersz' }, el('button', { className: 'srodek', onclick: () => PANELE.zadania.notatka(x) }, el('strong', { textContent: x.tytul || 'Notatka' }), el('small', { textContent: x.tresc.slice(0, 90) })), ikPrz('kosz', 'Usuń', () => py('notatkaUsun', x.id).then(rys))))] : []));
    };
    const dodaj = async (tekst, zeStrona) => { const w = await py('noweZadanie', { tekst, zeStrona }); if (w.notatka) { komunikat('Zapisano najważniejsze punkty'); const d = await py('zadania'); return PANELE.zadania.notatka(d.notatki.find((x) => x.id === w.notatka)); } const z = w.zadanie; komunikat(z.termin ? `Przypomnę ${kiedy(z.termin)}` : 'Zapisano bez terminu'); rys(); };
    return {
      buduj(p) {
        const st = /^https?:/.test(S.strona?.adres || ''); wpis = el('input', { className: 'pole', type: 'text', placeholder: 'Np. zapłać fakturę jutro o 9', ariaLabel: 'Nowe zadanie', onkeydown: (e) => { if (e.key === 'Enter' && wpis.value.trim()) { dodaj(wpis.value).then(() => { wpis.value = ''; }).catch(() => {}); } } }); l = el('div'); n = el('div');
        p.replaceChildren(naglowek('Zadania'), wpis, ...(st ? [el('h3', { textContent: 'Wróć do tej strony' }), el('div', { className: 'grupa' }, ...[['za godzinę', 'za 1 godzinę'], ['za 2 godziny', 'za 2 godziny'], ['wieczorem', 'dziś wieczorem'], ['jutro', 'jutro o 9'], ['w weekend', 'w weekend o 10']].map(([a, b]) => el('button', { className: 'zeton', textContent: a, onclick: () => dodaj(`Obejrzyj: ${(S.karty.find((k) => k.id === S.aktywna)?.tytul || 'stronę').replace(/[#!]/g, '')} ${b}`, true).catch(() => {}) }))), el('div', { className: 'dwa' }, guzik('Najważniejsze punkty', (e) => czekaj1(e.target, 'Czytam…', () => PANELE.zadania.punkty()), 'szeroki cichszy'), guzik('Nowa notatka', () => PANELE.zadania.notatka({ tytul: S.karty.find((k) => k.id === S.aktywna)?.tytul || '', tresc: '', url: S.strona.adres }), 'szeroki cichszy'))] : [guzik('Nowa notatka', () => PANELE.zadania.notatka({ tytul: '', tresc: '' }), 'szeroki cichszy')]), l, n); rys(); setTimeout(() => wpis.focus());
      },
      async punkty() {
        const w = await py('punkty'), p = $('#panel'); if (!w.punkty.length) return komunikat('Na tej stronie jest za mało tekstu');
        p.replaceChildren(naglowek('Najważniejsze punkty'), el('strong', { textContent: w.tytul }), pusto(`Zdania wybrane ze strony, bez zmian. Całość to około ${w.minut} min czytania.`), el('ul', { className: 'czytelny', style: 'padding-left:18px;white-space:normal' }, ...w.punkty.map((x) => el('li', { textContent: x.tekst, style: 'margin:0 0 8px' }))),
          guzik('Zapisz jako notatkę', () => py('notatka', { tytul: w.tytul, url: w.url, tresc: w.punkty.map((x) => '• ' + x.tekst).join('\n') }).then(() => { komunikat('Notatka zapisana'); PANELE.zadania.buduj(p); }), 'szeroki'), guzik('Zrób z nich listę zadań', () => Promise.all(w.punkty.map((x) => most.pytaj('noweZadanie', { tekst: x.tekst.slice(0, 200).replace(/[#!]/g, '') }))).then(() => PANELE.zadania.buduj(p)), 'szeroki cichszy'), guzik('Wróć', () => PANELE.zadania.buduj(p)));
      },
      notatka(x) {
        const p = $('#panel'), t = el('input', { className: 'pole', type: 'text', value: x.tytul || '', placeholder: 'Tytuł' }), tr = el('textarea', { className: 'pole', value: x.tresc || '', placeholder: 'Treść notatki', rows: 16, style: 'margin-top:8px' }), st = el('small', { className: 'opis' }); let z, id = x.id;
        const zap = () => { clearTimeout(z); z = setTimeout(async () => { if (!t.value.trim() && !tr.value.trim()) return; id = await py('notatka', { id, tytul: t.value, tresc: tr.value, url: x.url }); st.textContent = 'Zapisano'; }, 350); st.textContent = ''; }; t.oninput = tr.oninput = zap;
        p.replaceChildren(naglowek('Notatka'), t, tr, st, el('div', { className: 'grupa' }, guzik('Wróć', () => PANELE.zadania.buduj(p)), guzik('Kopiuj', () => py('kopiuj', `${t.value}\n\n${tr.value}`).then(() => komunikat('Skopiowano'))), x.url ? guzik('Otwórz stronę', () => py('otworz', x.url)) : ''));
      },
      stan() { if (this.z !== S.zalegle) { this.z = S.zalegle; if (l?.isConnected) rys(); } },
    };
  })(),

  // ---- muzyka ----
  muzyka: (() => {
    let w = {}, wyb = null, przeciag = false; const czas = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const rys = async () => {
      const d = await py('muzyka'); if (panel !== 'muzyka' || !w.listy) return; const l = d.playlisty.find((x) => x.id === wyb) || d.playlisty[0]; wyb = l?.id ?? null;
      w.dodaj.replaceChildren(...(d.strona?.serwis ? [guzik(`Dodaj ten utwór z ${d.strona.serwis}`, () => py('muzykaDodaj', { lista: wyb }).then((r) => { komunikat(r.jest ? 'Ten utwór już tu jest' : `Dodano do „${r.lista}”`); rys(); }), 'szeroki')] : []));
      w.listy.replaceChildren(...d.playlisty.map((x) => el('button', { className: 'zeton' + (x.id === wyb ? ' wl' : ''), textContent: x.nazwa, onclick: () => { wyb = x.id; rys(); } })), el('button', { className: 'zeton', textContent: '+ Nowa playlista', onclick: () => { const i = el('input', { className: 'pole', placeholder: 'Nazwa, potem Enter', onkeydown: (e) => { if (e.key === 'Enter') py('muzykaNowa', i.value).then((id) => { wyb = id; rys(); }); if (e.key === 'Escape') { e.stopPropagation(); rys(); } } }); w.listy.append(i); i.focus(); } }));
      w.utwory.replaceChildren(...(l?.utwory.length ? l.utwory.map((u, i) => el('div', { className: `wiersz${S.muzyka?.id === u.id ? ' teraz' : ''}${u.drm ? ' niegra' : ''}` }, u.okladka ? el('img', { src: u.okladka, alt: '', style: 'width:36px;height:36px;border-radius:5px;object-fit:cover' }) : ikona('muzyka'), el('button', { className: 'srodek', title: u.drm ? 'Ten serwis wymaga DRM i tu nie zagra' : 'Odtwórz', onclick: () => py('muzykaGraj', { lista: l.id, id: u.id }).then(rys) }, el('strong', { textContent: u.tytul }), el('small', { textContent: [u.wykonawca, u.zrodlo, u.drm ? 'tu nie zagra' : ''].filter(Boolean).join(' · ') })), i ? ikPrz('wstecz', 'Wyżej', () => py('muzykaPrzesun', { lista: l.id, id: u.id, na: i - 1 }).then(rys)) : null, ikPrz('kosz', 'Usuń z playlisty', () => py('muzykaUsun', { lista: l.id, id: u.id }).then(rys)))) : [pusto('Otwórz utwór na YouTube, SoundCloud, Bandcamp lub Mixcloud i dodaj go jednym kliknięciem. Możesz też wkleić adres niżej.')]));
      w.usun.replaceChildren(...(l ? [napewno('Usuń tę playlistę', () => py('muzykaUsunListe', l.id).then(rys))] : []));
    };
    const graj = () => {
      const m = S.muzyka; if (!w.t) return; w.t.textContent = m?.tytul || 'Nic teraz nie gra'; w.kto.textContent = m ? [m.wykonawca, m.zrodlo].filter(Boolean).join(' · ') : 'Wybierz utwór z playlisty'; w.pg.replaceChildren(ikona(m?.gra ? 'pauza' : 'graj')); w.pg.title = m?.gra ? 'Wstrzymaj' : 'Odtwórz';
      w.po.disabled = !m?.d; w.po.max = m?.d || 1; if (!przeciag) w.po.value = m?.t || 0; w.cz.textContent = m?.d ? `${czas(m.t)} / ${czas(m.d)}` : ''; w.lo.classList.toggle('wl', !!m?.losowo); w.pw.classList.toggle('wl', !!m?.powtarzaj); w.bl.textContent = m?.blad || ''; if (w.id !== m?.id) { w.id = m?.id; rys(); }
    };
    const st = (co) => () => py('muzykaSteruj', { co }).then(graj);
    return {
      buduj(p) {
        w = { t: el('strong'), kto: el('small'), pg: el('button', { className: 'ik duzy', onclick: st('pauza') }), po: el('input', { type: 'range', min: 0, step: 1, ariaLabel: 'Miejsce w utworze', oninput: () => { przeciag = true; }, onchange: () => { przeciag = false; py('muzykaSteruj', { co: 'skocz', arg: +w.po.value }); } }), cz: el('small'), lo: ikPrz('losowo', 'Losowo', st('losowo')), pw: ikPrz('powtorz', 'Powtarzaj', st('powtarzaj')), bl: el('small', { className: 'ryz' }), dodaj: el('div', { style: 'margin:14px 0 8px' }), listy: el('div', { className: 'grupa' }), utwory: el('div'), usun: el('div', { className: 'grupa' }) };
        const c = el('canvas', { id: 'wizual', ariaLabel: 'Wizualizacja dźwięku', role: 'img', title: 'Kliknij, by zmienić wzór' }), url = el('input', { className: 'pole', placeholder: 'Wklej adres utworu', onkeydown: (e) => { if (e.key === 'Enter' && url.value.trim()) py('muzykaDodaj', { lista: wyb, url: url.value.trim() }).then(() => { url.value = ''; rys(); }).catch(() => {}); } });
        p.replaceChildren(naglowek('Muzyka'), c, el('div', { className: 'gra' }, w.t, w.kto, w.po, w.cz, w.bl), el('div', { className: 'stery' }, w.lo, ikPrz('poprz', 'Poprzedni', st('wstecz')), w.pg, ikPrz('nast', 'Następny', st('dalej')), w.pw), w.dodaj, w.listy, w.utwory, url, w.usun, pusto('Spotify, Tidal, Apple Music i Deezer wymagają zabezpieczenia DRM. Zapiszesz stamtąd utwory na liście, ale zagrają tylko w swoich aplikacjach.')); w.id = undefined; graj(); rys(); wizual(c);
      }, stan: graj,
    };
  })(),

  // ---- tłumacz ----
  tlumacz: (() => {
    let w = {}, wynik = null; const JEZ = {}; const stan = () => { const t = S.strona?.tlumaczenie; if (!w.strona) return; const zs = /^https?:/.test(S.strona?.adres || ''); w.strona.replaceChildren(...(!zs ? [] : t ? [guzik(t.stan === 'trwa' ? 'Tłumaczę… Pokaż oryginał' : 'Pokaż oryginał', () => py('oryginal'), 'szeroki cichszy')] : [guzik('Przetłumacz całą stronę', (e) => czekaj1(e.target, 'Zaczynam…', () => py('tlumaczStrone', { na: w.na.value })), 'szeroki')])); };
    const tlum = async () => { if (!w.we.value.trim()) return; w.wy.textContent = 'Tłumaczę…'; try { const r = await py('tlumaczTekst', { tekst: w.we.value, z: w.z.value || undefined, na: w.na.value }); wynik = r.tekst; w.wy.textContent = r.tekst; w.info.textContent = `${JEZ[r.z] || r.z} → ${JEZ[r.na] || r.na}`; w.kop.hidden = false; } catch { w.wy.textContent = ''; } };
    return {
      async buduj(p, d) {
        w = { strona: el('div', { style: 'margin-bottom:14px' }), z: el('select', { className: 'pole', ariaLabel: 'Z języka' }), na: el('select', { className: 'pole', ariaLabel: 'Na język', onchange: () => py('ustaw', { tlumaczNa: w.na.value }) }), we: el('textarea', { className: 'pole', rows: 5, placeholder: 'Wpisz albo wklej tekst', value: d?.tekst || '', style: 'margin-top:8px', onkeydown: (e) => { if (e.key === 'Enter' && e.ctrlKey) tlum(); } }), wy: el('div', { className: 'czytelny', style: 'margin:12px 0' }), info: el('small', { className: 'opis' }), kop: guzik('Kopiuj tłumaczenie', () => py('kopiuj', wynik).then(() => komunikat('Skopiowano'))), po: el('p', { className: 'opis' }) }; w.kop.hidden = true;
        p.replaceChildren(naglowek('Tłumacz'), w.strona, el('div', { className: 'dwa' }, w.z, el('span', { textContent: '→', style: 'flex:none' }), w.na), w.we, guzik('Przetłumacz tekst', (e) => czekaj1(e.target, 'Tłumaczę…', tlum), 'szeroki cichszy'), w.wy, w.info, w.kop, w.po, pusto('Tłumaczenie powstaje na tym komputerze, tekst nigdzie nie jest wysyłany. Przy pierwszym użyciu języka pobierze się słownik, około 20 do 40 MB.')); stan();
        const j = await py('jezyki').catch(() => ({ lista: [{ id: 'pl', nazwa: 'polski' }, { id: 'en', nazwa: 'angielski' }], na: 'pl' })); for (const x of j.lista) JEZ[x.id] = x.nazwa; const op = () => j.lista.map((x) => el('option', { value: x.id, textContent: x.nazwa })); w.z.replaceChildren(el('option', { value: '', textContent: 'wykryj język' }), ...op()); w.na.replaceChildren(...op()); w.na.value = j.na; if (d?.tekst) tlum();
      }, stan, postep(p) { if (w.po?.isConnected) w.po.textContent = p.procent < 100 ? `Pobieram słownik ${p.para}: ${p.procent}%` : ''; },
    };
  })(),

  // ---- pobrane ----
  pobrane: (() => {
    let w = {}; const STAN = { trwa: 'pobieranie', kolejka: 'czeka w kolejce', pauza: 'wstrzymane', przerwane: 'przerwane', gotowe: '', anulowane: 'anulowane', pytanie: 'czeka na decyzję', skan: 'sprawdzam plik', wirus: 'usunięty, zawierał wirusa' };
    const czas = (s) => (s > 3600 ? `${Math.floor(s / 3600)} godz. ${Math.floor((s % 3600) / 60)} min` : s > 60 ? `${Math.ceil(s / 60)} min` : `${s} s`), prz = (n, p, co) => guzik(n, () => P('pobrany', { id: p.id, co }));
    const AKC = { pytanie: (p) => [prz('Pobierz mimo to', p, 'zgoda'), prz('Odrzuć', p, 'anuluj')], trwa: (p) => [prz('Wstrzymaj', p, 'pauza'), prz('Anuluj', p, 'anuluj')], pauza: (p) => [prz('Wznów', p, 'wznow'), prz('Anuluj', p, 'anuluj')], gotowe: (p) => [p.ryzyko ? null : prz('Otwórz', p, 'otworz'), prz('Folder', p, 'folder'), prz('Usuń z listy', p, 'usun')], blad: (p) => [p.url ? prz('Ponów', p, 'ponow') : null, prz('Usuń z listy', p, 'usun')], skan: () => [] };
    const rys = () => {
      const l = S.pobrane, kl = JSON.stringify(l); if (kl === w.kl) return; w.kl = kl; const trwa = l.filter((p) => p.stan === 'trwa').length, st = l.filter((p) => ['pauza', 'przerwane'].includes(p.stan)).length;
      // Wiersze zostają w miejscu, więc postęp nie kasuje najechania ani fokusu.
      for (const [id, x] of w.m) if (!l.some((p) => p.id === id)) { x.w.remove(); w.m.delete(id); }
      l.forEach((p, i) => {
        let x = w.m.get(p.id); if (!x) { x = { w: el('div', { className: 'plik', draggable: true, ondragstart: (e) => { e.preventDefault(); P('przeciagnij', p.id); } }, el('strong'), el('small'), el('progress'), el('p', { className: 'ryz' }), el('div')) }; w.m.set(p.id, x); }
        const [n, o, pg, r, a] = x.w.children; n.textContent = p.nazwa; o.textContent = [p.stan === 'trwa' && p.calosc ? `${MB(p.mam)} z ${MB(p.calosc)}` : MB(p.calosc || p.mam), p.stan === 'trwa' && p.predkosc ? `${MB(p.predkosc)}/s` : '', p.stan === 'trwa' && p.zostalo != null ? `zostało ${czas(p.zostalo)}` : '', p.stan === 'trwa' && p.polaczen > 1 ? `${p.polaczen} połączeń` : '', p.stan === 'blad' ? p.blad || 'nie udało się pobrać' : STAN[p.stan], p.stan === 'gotowe' && p.skan === 'czysty' ? 'sprawdzony' : '', p.host].filter(Boolean).join(' · ');
        pg.hidden = !['trwa', 'pauza', 'skan', 'kolejka'].includes(p.stan); if (p.calosc && p.stan !== 'skan') { pg.max = p.calosc; pg.value = p.mam; } else pg.removeAttribute('value');
        r.textContent = p.stan === 'pytanie' ? 'Ten rodzaj pliku może uruchomić program na komputerze. Pobierz go tylko wtedy, gdy ufasz stronie.' : p.stan === 'gotowe' && p.uwaga ? p.uwaga : ''; r.hidden = !r.textContent; const k = p.stan + p.ryzyko; if (x.k !== k) { x.k = k; a.replaceChildren(...(AKC[p.stan] || AKC[{ przerwane: 'pauza', kolejka: 'trwa' }[p.stan]] || AKC.blad)(p).filter(Boolean)); }
        if (w.l.children[i] !== x.w) w.l.insertBefore(x.w, w.l.children[i] || null);
      }); w.pusto.hidden = !!l.length; w.gr.replaceChildren(...[trwa > 1 ? guzik('Wstrzymaj wszystkie', () => P('pobrany', { co: 'pauzaWszystkie' })) : null, st > 1 ? guzik('Wznów wszystkie', () => P('pobrany', { co: 'wznowWszystkie' })) : null, l.some((p) => p.stan === 'gotowe') ? guzik('Wyczyść listę', () => P('pobrany', { co: 'usunGotowe' })) : null].filter(Boolean));
    };
    return {
      buduj(p) {
        w = { m: new Map(), l: el('div'), gr: el('div', { className: 'grupa' }), pusto: pusto('Pobrane pliki pojawią się tutaj. Dokumenty otwierają się w podglądzie, bez pobierania.') }; const ad = el('textarea', { className: 'pole', rows: 3, placeholder: 'Adresy plików, każdy w osobnym wierszu' });
        p.replaceChildren(naglowek('Pobrane'), w.gr, w.l, w.pusto, el('details', { style: 'margin-top:14px' }, el('summary', { textContent: 'Pobierz z adresu' }), ad, guzik('Pobierz', () => py('pobierzAdresy', ad.value).then((n) => { if (n) ad.value = ''; else komunikat('Wklej pełny adres, zaczynający się od https://'); }), 'szeroki cichszy')), el('div', { className: 'grupa' }, guzik('Ustawienia pobierania', () => P('otworz', 'ustawienia')))); rys();
      }, stan: () => { if (w.l?.isConnected) rys(); },
    };
  })(),

  // ---- ochrona ----
  ochrona: (() => {
    let w = {}; const T = { ok: 'Nie widać oznak oszustwa', podejrzana: 'Może być coś podejrzanego', grozna: 'To wygląda na oszustwo' };
    const spr = async () => {
      const r = await py('sprawdzTekst', w.we.value); w.wy.replaceChildren(el('div', { className: `wynik ${r.poziom}` }, el('strong', { textContent: T[r.poziom] }), el('p', { textContent: r.poziom === 'ok' ? 'Nowe oszustwa trafiają na listy z opóźnieniem, więc i tak zachowaj ostrożność.' : 'Miej się na baczności. Nie klikaj, nie oddzwaniaj i nie podawaj danych.' })),
        ...r.sygnaly.map((x) => el('p', { textContent: '• ' + x })), ...r.pozycje.map((x) => el('div', { className: 'wiersz' }, el('div', {}, el('strong', { textContent: x.tekst, title: x.tekst }), el('small', { className: x.poziom === 'ok' ? '' : 'zle', style: 'white-space:normal', textContent: `${x.typ}. ${x.powod || x.opis || ''}` })))), r.poziom === 'ok' ? '' : pusto('Podejrzany SMS prześlij dalej na numer 8080 (CERT Polska), a stronę zgłoś na incydent.cert.pl.'));
    };
    const prz = async () => { const d = await py('przeglad'); if (!w.prz?.isConnected) return; const zle = (d.wyniki || []).filter((x) => x.stan === 'zle').length, uw = (d.wyniki || []).filter((x) => x.stan === 'uwaga').length; w.prz.replaceChildren(el('div', { className: `wynik ${zle ? 'grozna' : uw ? 'podejrzana' : ''}` }, el('strong', { textContent: !d.czas ? 'Jeszcze nie było przeglądu' : zle ? 'Trzeba działać' : uw ? 'Jest na co spojrzeć' : 'Wszystko w porządku' }), el('p', { textContent: d.czas ? `${zle + uw ? `Do sprawdzenia: ${zle + uw}. ` : ''}Ostatni przegląd ${kiedy(d.czas)}.` : 'Sprawdzimy pliki, ciasteczka, historię i ustawienia Windows.' })), guzik('Sprawdź teraz', (e) => czekaj1(e.target, 'Sprawdzam…', () => py('przegladUruchom')).then(prz), 'szeroki'), guzik('Szczegóły przeglądu', () => P('otworz', 'bezpieczenstwo'), 'szeroki cichszy'), ...(d.zdarzenia.length ? [el('h3', { textContent: 'Ostatnie ostrzeżenia' }), ...d.zdarzenia.slice(0, 4).map((z) => el('p', { className: 'opis', textContent: `${kiedy(z.czas)}, ${z.strona}: ${z.tekst}` }))] : [])); };
    return { buduj(p, d) { w = { we: el('textarea', { className: 'pole', rows: 4, placeholder: 'Wklej SMS, e-mail, link albo numer telefonu', value: d?.tekst || '' }), wy: el('div'), prz: el('section') }; p.replaceChildren(naglowek('Ochrona'), el('h3', { textContent: 'Czy to oszustwo?', style: 'margin-top:0' }), w.we, guzik('Sprawdź wiadomość', (e) => w.we.value.trim() && czekaj1(e.target, 'Sprawdzam…', spr), 'szeroki'), w.wy, el('h3', { textContent: 'Przegląd bezpieczeństwa' }), w.prz, el('h3', { textContent: 'Blokowanie' }), ...BLOKADY.map(([co, n]) => przelacznik(n, S.blokady[co], (t) => P('blokada', { co, tak: t })))); prz(); if (d?.tekst) spr(); } };
  })(),
};

// ---- gwiazdka: zapisuje od razu, okienko służy tylko do poprawek ----
async function gwiazdka() {
  if (!/^https?:/.test(S.strona?.adres || '')) return komunikat('Tej strony nie da się dodać do zakładek');
  const d = await py('zapiszSzybko').catch(() => null); if (!d) return; const z = d.z;
  const t = el('input', { className: 'pole', value: z.tytul, ariaLabel: 'Nazwa' }), f = el('select', { className: 'pole', ariaLabel: 'Folder', onchange: () => { if (f.value === 'nowy') { nf.hidden = false; nf.focus(); } else nf.hidden = true; } }, el('option', { value: '', textContent: 'Bez folderu' }), ...d.foldery.map((x) => el('option', { value: x.id, textContent: x.nazwa })), el('option', { value: 'nowy', textContent: 'Nowy folder…' })), nf = el('input', { className: 'pole', placeholder: 'Nazwa nowego folderu', hidden: true, style: 'margin-top:6px' }), tg = el('input', { className: 'pole', value: z.tagi.join(', '), placeholder: 'Tagi, po przecinku' }), pn = el('input', { type: 'checkbox', className: 'przel', checked: !!z.naPotem }); f.value = z.folder ?? '';
  let usunieta = false; const zap = () => { if (!usunieta) py('zmienZakladke', { id: z.id, tytul: t.value.trim() || z.tytul, folder: f.value && f.value !== 'nowy' ? +f.value : null, nowyFolder: f.value === 'nowy' ? nf.value.trim() || undefined : undefined, tagi: tg.value.split(','), naPotem: pn.checked }).then(() => { if (S.pasekZakladek) rysujPasek(); }).catch(() => {}); };
  okienko = null; pokazOkienko('gwiazdka', null, el('h2', { textContent: d.nowa ? 'Zapisano w zakładkach' : 'Zmień zakładkę' }), d.podpowiedz?.powod ? el('p', { textContent: `Folder „${d.podpowiedz.nazwa}”. ${d.podpowiedz.powod}` }) : '', t, el('div', { style: 'height:6px' }), f, nf, el('div', { style: 'height:6px' }), tg, el('label', { className: 'opcja' }, el('span', { textContent: 'Na potem' }), pn), el('div', { style: 'display:flex;justify-content:flex-end;gap:6px' }, guzik('Usuń', () => { usunieta = true; py('usunZakladki', [z.id]).then(() => komunikat('Usunięto z zakładek')); zamknijOkienko(); }), guzik('Gotowe', zamknijOkienko, 'pelny')));
  okienkoPo = zap; $('#okienko').onkeydown = (e) => { if (e.key === 'Enter') zamknijOkienko(); };
}

async function rysujPasek() {
  const d = await py('pasekZakladek'), otw = (z) => ({ title: `${z.tytul}\n${z.url}`, onclick: (e) => (e.ctrlKey ? py('otworz', z.url) : py('idzUi', z.url)), onauxclick: (e) => { if (e.button === 1) py('otworz', z.url); } });
  $('#pasek-zakladek').replaceChildren(...d.zakladki.map((z) => el('button', otw(z), ikonka(z), el('span', { textContent: z.tytul }))), ...d.foldery.map((f) => el('button', { onclick: (e) => { pokazOkienko('folder' + f.id, Math.min(e.currentTarget.getBoundingClientRect().left, innerWidth - 330), ...f.zakladki.map((z) => el('button', { className: 'poz', style: 'justify-content:flex-start;gap:8px', title: z.url, onclick: () => { zamknijOkienko(); py('otworz', z.url); } }, ikonka(z), el('span', { textContent: z.tytul, style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' })))); $('#okienko').style.right = 'auto'; } }, ikona('folder'), el('span', { textContent: f.nazwa }))), ...(d.zakladki.length + d.foldery.length ? [] : [el('span', { className: 'opis', style: 'margin:0 6px', textContent: 'Zapisz stronę w folderze „Pasek zakładek”, a pojawi się tutaj.' })]));
}

// ---- wizualizacja liczona na karcie graficznej ----
let wzor1 = 0;
function wizual(c) {
  const g = c.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }); if (!g) { c.hidden = true; return; } c.onclick = () => { wzor1 = (wzor1 + 1) % 3; };
  const sh = (t, z) => { const s = g.createShader(t); g.shaderSource(s, z); g.compileShader(s); return s; }, pr = g.createProgram();
  g.attachShader(pr, sh(g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'));
  g.attachShader(pr, sh(g.FRAGMENT_SHADER, `#version 300 es
precision highp float;uniform vec2 r;uniform float t,bas;uniform int w;uniform vec3 k;uniform sampler2D s;out vec4 o;
float f(float x){return texture(s,vec2(clamp(x,.004,.996),.5)).r;}
void main(){vec2 u=gl_FragCoord.xy/r;float a=r.x/r.y;vec3 tlo=mix(vec3(.02,.03,.03),k*.12,u.y*.6),c=tlo;vec3 k2=k.zxy*.7+k*.4;
if(w==0){float n=56.,i=floor(u.x*n)/n,h=f(i+.5/n)*.92,q=fract(u.x*n);float m=smoothstep(.0,.12,q)*smoothstep(1.,.82,q);float p=step(u.y,h+.012);c=mix(c,mix(k*.55,mix(k,k2,i),u.y/max(h,.05)),p*m);c+=k*.5*exp(-abs(u.y-h)*26.)*m*h;}
else if(w==1){for(int j=0;j<5;j++){float z=float(j),y=.5+(f(u.x*.7+z*.03)-.12)*(.42-.06*z)*sin(u.x*(5.+z*1.7)+t*(.7+z*.23)+z*1.3);c+=mix(k,k2,z/4.)*(.0045+.006*bas)/abs(u.y-y);}}
else{vec2 p=(u-.5)*vec2(a,1.);float d=length(p),g=abs(atan(p.x,p.y))/3.14159,h=.17+.05*bas+f(g*.8)*.26;c+=mix(k,k2,g)*(.006/abs(d-h)+smoothstep(h,h-.12,d)*.16);c+=k*.09/(d+.15)*bas;}
o=vec4(pow(c,vec3(.9)),1);}`)); g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) { c.hidden = true; return; } g.useProgram(pr);
  const U = (n) => g.getUniformLocation(pr, n), N = 256, d = new Uint8Array(N), gl = new Float32Array(N), tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, tex); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  const kol = () => { const x = getComputedStyle(document.documentElement).getPropertyValue('--akcent').trim(); return [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255); }; let spok = 0, p0 = performance.now();
  const klatka = (t) => {
    if (!c.isConnected || panel !== 'muzyka') { g.getExtension('WEBGL_lose_context')?.loseContext(); return; }
    const k = devicePixelRatio, W = Math.round(c.clientWidth * k), H = Math.round(c.clientHeight * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const dt = Math.min(0.1, (t - p0) / 1000); p0 = t;
    const wi = eq.widmo(); let bas = 0, suma = 0; for (let i = 0; i < N; i++) { let m = -100; if (wi) { const a = 30 * 500 ** (i / N), b = 30 * 500 ** ((i + 1) / N); for (let j = Math.max(1, Math.floor(a / wi.hz)); j <= Math.ceil(b / wi.hz) && j < wi.d.length; j++) m = Math.max(m, wi.d[j]); } const v = Math.max(0, Math.min(1, (m + 88) / 70)); gl[i] += (v - gl[i]) * Math.min(1, dt * (v > gl[i] ? 28 : 7)); d[i] = gl[i] * 255; suma += gl[i]; if (i < 50) bas += gl[i] / 50; }
    g.viewport(0, 0, W, H); g.texImage2D(g.TEXTURE_2D, 0, g.R8, N, 1, 0, g.RED, g.UNSIGNED_BYTE, d); g.uniform2f(U('r'), W, H); g.uniform1f(U('t'), t / 1000); g.uniform1f(U('bas'), bas); g.uniform1i(U('w'), wzor1); g.uniform3fv(U('k'), kol()); g.drawArrays(g.TRIANGLES, 0, 3);
    // W ciszy rysujemy rzadko, żeby nie obciążać karty graficznej.
    spok = suma < 1 ? spok + 1 : 0; if (spok > 60) setTimeout(() => requestAnimationFrame(klatka), 250); else requestAnimationFrame(klatka);
  }; requestAnimationFrame(klatka);
}
if (S) rysuj();
