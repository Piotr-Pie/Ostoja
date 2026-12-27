// Tłumaczenie całych dokumentów na tym komputerze, z zachowaniem układu.
import { akapity, biblioteka, kolory, obraz, usunTekst, wczytajPdf, wpisz, xy, zakryj } from './pdf-tekst.mjs';

const BEZ_CZCIONKI = new Set(['ja', 'zh', 'ko', 'ar', 'fa', 'he', 'hi', 'th']); // Noto Sans nie ma tych liter
const slowa = (t) => /\p{L}{2}/u.test(t) && !/^\s*(https?:|www\.)?\S+[@./]\S+\s*$/.test(t), od = (j) => ({ polski: 'polskiego', angielski: 'angielskiego', niemiecki: 'niemieckiego', ukraiński: 'ukraińskiego', czeski: 'czeskiego', francuski: 'francuskiego', hiszpański: 'hiszpańskiego', włoski: 'włoskiego', rosyjski: 'rosyjskiego', hindi: 'hindi' }[j] || (/i$/.test(j) ? j + 'ego' : /y$/.test(j) ? j.slice(0, -1) + 'ego' : j));

export async function przetlumacz({ dane, ext, na, nazwy, postep }) {
  if (ext === 'pdf' && BEZ_CZCIONKI.has(na)) throw new Error(`PDF-ów nie umiemy jeszcze zapisać w języku: ${nazwy[na]}.`);
  let z; const pam = new Map();
  const jezyk = async (probka) => { if (z) return; if (!slowa(probka)) throw new Error('W tym dokumencie nie ma tekstu. To pewnie skan, czyli same zdjęcia stron.'); z = await ostoja('wykryj', probka.slice(0, 4000)); if (!z) throw new Error('Nie udało się rozpoznać języka dokumentu.'); if (z === na) throw new Error(`Ten dokument jest już w wybranym języku (${nazwy[na]}).`); };
  // Paczki po kilkadziesiąt akapitów, powtórzenia tłumaczymy raz.
  // Numer i punktor zostają poza tłumaczeniem, bo model potrafi je powtórzyć.
  const tl = async (teksty, html = false, krok) => { if (html) return paczki(teksty, true, krok); const pre = teksty.map((t) => /^\s*(\(?\d{1,3}[.)]|[•‣▪◦●○■–—-])\s+/.exec(t)?.[0] || ''), w = await paczki(teksty.map((t, i) => t.slice(pre[i].length)), false, krok); return w.map((t, i) => pre[i] + t); };
  const paczki = async (teksty, html, krok) => { const n = [...new Set(teksty)].filter((t) => slowa(html ? t.replace(/<[^>]+>/g, '') : t) && !pam.has(html + t)); for (let i = 0; i < n.length; i += 24) { const cz = n.slice(i, i + 24), w = await ostoja('tlumacz', { teksty: cz, z, na, html }); cz.forEach((t, j) => pam.set(html + t, w[j])); krok?.((i + cz.length) / n.length); } return teksty.map((t) => pam.get(html + t) ?? t); };
  const uwaga = () => `Tłumaczenie maszynowe z ${od(nazwy[z] || z)} na ${nazwy[na]}. To nie jest oryginalny dokument i może zawierać błędy.`;
  async function tekst() { const l = new TextDecoder().decode(dane).split(/\r?\n/); await jezyk(l.join(' ').slice(0, 6000)); return new TextEncoder().encode(`${uwaga()}\n\n${(await tl(l, false, postep)).join('\n')}`); }

  async function pdf() {
    const p = await wczytajPdf(dane), L = await biblioteka(), str = []; let probka = '';
    for (let i = 1; i <= p.numPages; i++) { const s = await p.getPage(i), a = await akapity(s); str.push(a); if (probka.length < 6000) probka += ' ' + a.map((x) => x.tekst).join(' '); }
    await jezyk(probka); let doc; try { doc = await L.PDFDocument.load(dane, { updateMetadata: false }); } catch (e) { throw new Error(/encrypt/i.test(e.message) ? 'Ten PDF jest zabezpieczony przed zmianami.' : 'Tego pliku PDF nie da się przerobić.'); }
    doc.registerFontkit(L.fontkit); const font = await doc.embedFont(L.noto, { subset: true });
    for (let i = 0; i < str.length; i++) {
      const wsz = str[i], ak = wsz.filter((a) => slowa(a.tekst)), t = await tl(ak.map((a) => a.tekst)), zm = ak.map((a, j) => [a, t[j]]).filter(([a, x]) => x !== a.tekst), s = doc.getPage(i), mb = s.getCropBox();
      if (zm.length) { const js = await p.getPage(i + 1), ob = await obraz(js), gr = { x0: mb.x, y0: mb.y, x1: mb.x + mb.width, y1: mb.y + mb.height, akapity: wsz }, kol = zm.map(([a]) => kolory(ob, a)), znikly = usunTekst(L, doc, s, zm.map(([a]) => a)); zm.forEach(([a], j) => { if (!znikly.has(j)) zakryj(L, s, a, kol[j].tlo); }); zm.forEach(([a, x], j) => wpisz(L, s, font, a, x, kol[j], gr)); ob.c.width = 0; js.cleanup(); }
      naglowek(L, s, font, uwaga()); postep((i + 1) / str.length);
    }
    p.loadingTask.destroy(); const ti = doc.getTitle(); if (ti) doc.setTitle(`${ti} (tłumaczenie maszynowe)`); return doc.save();
  }
  // Strona rośnie o pasek z informacją, więc nic z treści nie zostaje zasłonięte.
  function naglowek(L, s, font, t) {
    const r = ((s.getRotation().angle % 360) + 360) % 360, b = s.getCropBox(), H = 24, sz = r % 180 ? b.height : b.width, n = { ...b }; let roz = 9; while (font.widthOfTextAtSize(t, roz) > sz - 24 && roz > 4) roz -= 0.25;
    const p = { 0: [b.x, b.y + b.height], 90: [b.x, b.y], 180: [b.x + b.width, b.y], 270: [b.x + b.width, b.y + b.height] }[r]; if (r === 0) n.height += H; else if (r === 90) { n.x -= H; n.width += H; } else if (r === 180) { n.y -= H; n.height += H; } else n.width += H;
    s.setMediaBox(n.x, n.y, n.width, n.height); s.setCropBox(n.x, n.y, n.width, n.height); const k = (r * Math.PI) / 180, pt = (u, v) => { const [x, y] = xy(u, v, k); return { x: p[0] + x, y: p[1] + y }; };
    s.drawRectangle({ ...pt(0, 0), width: sz, height: H, color: L.rgb(1, 0.93, 0.75), rotate: L.degrees(r) }); s.drawText(t, { ...pt(12, (H - roz * 0.72) / 2), size: roz, font, color: L.rgb(0.3, 0.2, 0), rotate: L.degrees(r) });
  }

  // ---- Word i PowerPoint: akapity w XML, formatowanie wraca przez znaczniki <b data-i> ----
  async function xmlAkapity(zip, pliki, pre, W) {
    const dok = [], zad = [], e = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    for (const f of pliki) {
      const x = new DOMParser().parseFromString(await zip.file(f).async('string'), 'application/xml'); if (x.querySelector('parsererror')) continue; dok.push([f, x]);
      for (const p of x.getElementsByTagNameNS(W, 'p')) {
        let gr = []; const seg = [gr];
        for (const r of p.getElementsByTagNameNS(W, 'r')) { let wl = r.parentNode; while (wl && !(wl.localName === 'p' && wl.namespaceURI === W)) wl = wl.parentNode; if (wl !== p) continue; const t = [...r.children].filter((c) => c.localName === 't'), inne = [...r.children].some((c) => !['t', 'rPr', 'lastRenderedPageBreak'].includes(c.localName)); if (inne) { if (t.length) seg.push([{ t, k: Symbol('sam') }]); seg.push((gr = [])); continue; } if (!t.length) continue; const pr = [...r.children].find((c) => c.localName === 'rPr'), kl = pr ? pr.outerHTML.replace(/<w:(lang|noProof|proofErr)[^>]*>/g, '').replace(/ (lang|altLang|dirty|err|smtClean)="[^"]*"/g, '') : '', o = gr.at(-1); if (o && o.k === kl) o.t.push(...t); else gr.push({ t, k: kl }); }
        for (const g of seg) { const c = g.map((o) => o.t.map((n) => n.textContent).join('')); if (slowa(c.join(''))) zad.push({ g, html: g.length > 1, t: g.length > 1 ? c.map((s, i) => `<b data-i="${i}">${e(s)}</b>`).join('') : c[0] }); }
      }
    }
    await jezyk(zad.map((x) => x.t.replace(/<[^>]+>/g, '')).join(' ').slice(0, 6000)); const zw = zad.filter((x) => !x.html), ht = zad.filter((x) => x.html), cal = zad.length; const a = await tl(zw.map((x) => x.t), false, (q) => postep((q * zw.length) / cal)), b = await tl(ht.map((x) => x.t), true, (q) => postep((zw.length + q * ht.length) / cal));
    const wstaw = (o, s) => o.t.forEach((n, i) => { n.textContent = i ? '' : s; if (!i && pre === 'w') n.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); });
    zw.forEach((x, i) => { const s = x.g[0].t.map((n) => n.textContent).join(''); wstaw(x.g[0], (/^\s/.exec(s) || [''])[0] + a[i].trim() + (/\s$/.exec(s) || [''])[0]); });
    ht.forEach((x, i) => {
      const h = new DOMParser().parseFromString(b[i], 'text/html').body, seg = []; let ost = 0; const kr = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      for (let n; (n = kr.nextNode());) { const q = n.parentElement.closest('[data-i]'); if (q) ost = Math.min(+q.dataset.i, x.g.length - 1); if (seg.at(-1)?.i === ost) seg.at(-1).t += n.data; else seg.push({ i: ost, t: n.data }); }
      if (!seg.some((q) => q.t.trim())) return; const cz = x.g.map((_, j) => seg.find((q) => q.i === j)?.t || '');
      if (seg.every((q, j) => !j || q.i > seg[j - 1].i)) return x.g.forEach((o, j) => wstaw(o, cz[j]));
      // Inna kolejność niż w oryginale: układamy na nowo całe fragmenty razem z ich formatowaniem.
      const lan = (o) => { const w2 = [o.t[0].parentNode]; while (!(w2.at(-1).parentNode.localName === 'p' && w2.at(-1).parentNode.namespaceURI === W)) w2.push(w2.at(-1).parentNode); return w2; }, pierwszy = lan(x.g[0]).at(-1), kop = seg.map((q) => { const o = x.g[q.i], l = lan(o); let k = l[0].cloneNode(true); const t = [...k.children].filter((c) => c.localName === 't'); t.slice(1).forEach((c) => c.remove()); wstaw({ t: [t[0]] }, q.t); for (const r of l.slice(1)) { const n = r.cloneNode(false); n.append(k); k = n; } return k; });
      for (const k of kop) pierwszy.parentNode.insertBefore(k, pierwszy); for (const o of x.g) for (const n of o.t) n.textContent = '';
    }); return dok;
  }
  const pisz = (zip, dok) => { for (const [f, x] of dok) zip.file(f, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + new XMLSerializer().serializeToString(x.documentElement)); return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }); };
  const el2 = (x, xml) => x.importNode(new DOMParser().parseFromString(xml, 'application/xml').documentElement, true), otw = async () => { try { return await JSZip.loadAsync(dane); } catch { throw new Error('Tego pliku nie da się odczytać. Może być zabezpieczony hasłem.'); } };
  async function word() {
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', zip = await otw(), pl = Object.keys(zip.files).filter((f) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(f)).sort((a) => (a === 'word/document.xml' ? -1 : 1)), dok = await xmlAkapity(zip, pl, 'w', W), x = dok.find(([f]) => f === 'word/document.xml')[1], b = x.getElementsByTagNameNS(W, 'body')[0];
    b.insertBefore(el2(x, `<w:p xmlns:w="${W}"><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="FFEDBF"/><w:spacing w:before="0" w:after="200"/></w:pPr><w:r><w:rPr><w:color w:val="4D3300"/><w:sz w:val="18"/></w:rPr><w:t>${uwaga()}</w:t></w:r></w:p>`), b.firstChild); return pisz(zip, dok);
  }
  async function slajdy() {
    const A = 'http://schemas.openxmlformats.org/drawingml/2006/main', P = 'http://schemas.openxmlformats.org/presentationml/2006/main', zip = await otw(), nr = (f) => +/(\d+)\.xml$/.exec(f)[1], sl = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => nr(a) - nr(b)), nt = Object.keys(zip.files).filter((f) => /^ppt\/(notesSlides\/notesSlide|diagrams\/data)\d+\.xml$/.test(f)), dok = await xmlAkapity(zip, [...sl, ...nt], 'a', A), sz = /<p:sldSz[^>]*cx="(\d+)"/.exec(await zip.file('ppt/presentation.xml').async('string'))?.[1] || 12192000;
    for (const [f, x] of dok) if (sl.includes(f)) x.getElementsByTagNameNS(P, 'spTree')[0].append(el2(x, `<p:sp xmlns:p="${P}" xmlns:a="${A}"><p:nvSpPr><p:cNvPr id="9901" name="Informacja o tłumaczeniu"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${sz}" cy="260000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FFEDBF"/></a:solidFill></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="36000" bIns="0"/><a:p><a:r><a:rPr sz="900"><a:solidFill><a:srgbClr val="4D3300"/></a:solidFill></a:rPr><a:t>${uwaga()}</a:t></a:r></a:p></p:txBody></p:sp>`)); return pisz(zip, dok);
  }
  const w = ext === 'pdf' ? await pdf() : /^(doc|dot)/.test(ext) ? await word() : /^pp/.test(ext) ? await slajdy() : await tekst();
  return { dane: w, z, uwaga: uwaga() };
}
