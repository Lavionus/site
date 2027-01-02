/* Pexeso – archy k vystřižení. Líc každé karty se nakreslí jednou na plátno (300 dpi) a tentýž obrázek jde do náhledu, tisku i PDF.
   Mřížka a rub jsou v jadro.js (arch, zrcadlo, nejvetsiKarta). */
(function () {
'use strict';
const P = window.PEXESO, U = window.PEX, T = U.T, $ = id => document.getElementById(id), S = U.stav, N = () => S.tisk;
const MEZE = { dvojic: [2, 96], karta: [20, 120], mezera: [0, 20], okraj: [0, 30] }, ZAHLAVI = 11;
let listy = [], A = null, token = 0, cas = 0, adresy = [], karty = [], vyreseno = '';
const n2 = x => +x.toFixed(2);

/* ---------- co se tiskne ---------- */
function vyberKarty() {
  const o = N(), r = P.rng(o.semeno), v = P.vyber(U.zvolene().map(s => U.povolene(s, r)), o.dvojic, r), m = o.nadpis;
  let k = P.balicek(v, o.typ, U.jazyk(), r); if (o.poradi === 'vedle') k.sort((a, b) => a.par - b.par || a.str - b.str);
  return { k, dvojic: v.length, nadpis: m || U.nazevSad() };
}
const popisky = l => { const o = N().popisek, p = l.p, d = l.d || 0; if (o === 'ne' || p.a !== undefined) return []; const v = (o === 'oba' ? ['cs', 'en'] : [o]).map(j => P.jmeno(p, j, d)); return v.filter((x, i, a) => x && a.indexOf(x) === i); };
const klicLice = l => (l.t === 'txt' ? 't|' + l.text : 'o|' + l.p.k + (l.d ? '|2' : ''));
const obrazky = new Map();
function nacti(url) { if (!obrazky.has(url)) { const i = new Image(); i.src = url; obrazky.set(url, i.decode().then(() => i, () => { obrazky.delete(url); return null; })); } return obrazky.get(url); }
/* Líc na plátno v × v: bílá karta, obrázek s bílým okrajem (nepřesný střih nevadí), případně popisek */
async function lic(c, v, l) {
  c.fillStyle = '#fff'; c.fillRect(0, 0, v, v); c.fillStyle = '#16181c'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const pis = (t, x, y, w, h, max) => { const r = P.vsad(t, w, h, U.mer, max); c.font = `700 ${r.vel}px ${U.PISMO}`; r.radky.forEach((q, i) => c.fillText(q, x, y + (i - (r.radky.length - 1) / 2) * r.vel * r.vr)); };
  if (l.t === 'txt') { pis(l.text, v / 2, v / 2, v * .86, v * .86, v * .36); return true; }
  const po = popisky(l), dole = po.length ? v * (po.length > 1 ? .2 : .13) : 0, o = v * .045, img = await nacti(P.obrLice(l)); if (!img) return false;
  const a = v - 2 * o, hh = v - o - (dole || o);   // obrázek se při popisku ořízne nahoře a dole jen tolik, kolik je potřeba
  const pom = Math.max(a / img.naturalWidth, hh / img.naturalHeight), sw = a / pom, sh = hh / pom; c.imageSmoothingQuality = 'high';
  if (c.roundRect) { c.save(); c.beginPath(); c.roundRect(o, o, a, hh, v * .03); c.clip(); }
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, o, o, a, hh); if (c.roundRect) c.restore();
  po.forEach((t, i) => pis(t, v / 2, v - dole + dole * (i + .5) / po.length, v * .92, dole / po.length * .92, v * .1));
  return true;
}
const naBlob = (p, q) => new Promise(r => p.toBlob(r, 'image/jpeg', q || .92));

/* ---------- sestavení archů ---------- */
function rozvrh() { const o = N(); return P.arch({ ...o, zahlavi: o.zahlavi ? ZAHLAVI : 0 }); }
async function sestav() {
  const ja = ++token, o = N(), v = vyberKarty(); A = rozvrh(); ovladani(v);
  if (!A.naList || !v.k.length) { listy = []; karty = []; $('listy').innerHTML = ''; vyreseno = ''; return false; }
  const px = Math.round(Math.min(1000, Math.max(300, o.karta / 25.4 * 300))), otisk = JSON.stringify([o, S.rub, U.rubBarva(), U.rubZnak(), v.nadpis, v.k.map(k => klicLice(k.lic))]);
  if (otisk === vyreseno) return true;
  $('listy').classList.add('pracuje');
  const pl = document.createElement('canvas'), c = pl.getContext('2d'), hotove = new Map(); let chybi = 0;
  pl.width = pl.height = px;
  await Promise.all(v.k.filter(k => k.lic.t === 'obr').map(k => nacti(P.obrLice(k.lic))));
  for (const k of v.k) { const kl = klicLice(k.lic); if (hotove.has(kl)) continue; if (!await lic(c, px, k.lic)) chybi++; hotove.set(kl, await naBlob(pl)); if (ja !== token) return false; }
  let rub = null; if (o.rub) { U.kresliRub(c, px, S.rub, U.rubBarva(), U.rubZnak()); rub = await naBlob(pl); }
  let hlava = null; if (o.zahlavi) { const h = document.createElement('canvas'), hw = A.w - 2 * Math.max(5, o.okraj); h.width = Math.round(hw * 12); h.height = ZAHLAVI * 12; const x = h.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, h.width, h.height); x.fillStyle = '#16181c'; x.textBaseline = 'middle';
    const r = P.vsad(v.nadpis.replace(/\s+/g, '\u00a0'), h.width * .96, h.height, U.mer, 74); x.font = `700 ${r.vel}px ${U.PISMO}`; x.textAlign = 'center'; x.fillText(r.radky[0], h.width / 2, h.height * .45); hlava = { blob: await naBlob(h), w: hw }; }
  if (ja !== token) return false;
  adresy.forEach(a => URL.revokeObjectURL(a)); adresy = []; const url = b => { const a = URL.createObjectURL(b); adresy.push(a); return a; };
  const u = new Map([...hotove].map(([k, b]) => [k, url(b)])), ur = rub && url(rub), uh = hlava && url(hlava.blob);
  karty = v.k; listy = [];
  for (let z = 0; z < v.k.length; z += A.naList) { const d = v.k.slice(z, z + A.naList); listy.push({ typ: 'lic', karty: d }); if (rub) listy.push({ typ: 'rub', karty: d }); }
  const zrc = P.zrcadlo(A, o.hrana), k = o.karta; let cl = 0;
  $('listy').innerHTML = listy.map(l => {
    if (l.typ === 'lic') cl++;
    const mista = l.karty.map((_, i) => (l.typ === 'lic' ? A.mista[i] : zrc[i])), sp = Math.min(1.5, o.mezera / 2);   // rub přesahuje do mezery, aby posun papíru neudělal bílý proužek
    const obr = l.karty.map((x, i) => { const m = mista[i]; return l.typ === 'lic' ? `<image href="${u.get(klicLice(x.lic))}" x="${n2(m.x)}" y="${n2(m.y)}" width="${k}" height="${k}"/>` : `<image href="${ur}" x="${n2(m.x - sp)}" y="${n2(m.y - sp)}" width="${k + 2 * sp}" height="${k + 2 * sp}"/>`; }).join('');
    const hl = uh && l.typ === 'lic' ? `<image href="${uh}" x="${n2((A.w - hlava.w) / 2)}" y="${n2(A.y0 - ZAHLAVI)}" width="${n2(hlava.w)}" height="${ZAHLAVI}"/>` : '';
    const nz = l.typ === 'lic' ? T('List {n}', { n: cl }) : T('List {n} – rub', { n: cl });
    return `<div class="list-obal"><svg class="list" viewBox="0 0 ${A.w} ${A.h}" style="--w:${A.w}mm;--h:${A.h}mm" role="img" aria-label="${U.esc(nz)}">${obr}${hl}${l.typ === 'lic' ? cary(l.karty.length).map(svgCara).join('') : ''}</svg><span>${U.esc(nz)}</span></div>`;
  }).join('');
  $('stylStrana').textContent = `@page{size:${A.w}mm ${A.h}mm;margin:0}@media print{.list-obal{width:${A.w}mm!important;height:${n2(A.h - .1)}mm!important}.list{width:${A.w}mm!important;height:${A.h}mm!important}}`;
  sestav.data = { hotove, rub, hlava, zrc }; $('listy').classList.remove('pracuje'); vyreseno = chybi ? '' : otisk;
  if (chybi) Dialog.chyba(T('Některé obrázky se nepodařilo načíst: {n}', { n: chybi }));
  await Promise.all(adresy.map(a => { const i = new Image(); i.src = a; return i.decode().catch(() => {}); }));
  return ja === token;
}
/* Čáry pro stříhání v mm: { x1, y1, x2, y2 } nebo zaoblený obdélník { x, y, k, r } */
function cary(pocet) {
  const o = N(), k = o.karta, v = [], m = A.mista.slice(0, pocet); if (o.rez === 'ne' || !pocet) return v;
  if (o.rez === 'rohy') return m.map(p => ({ x: p.x, y: p.y, k, r: k * .06 }));
  const xs = [...new Set(m.flatMap(p => [n2(p.x), n2(p.x + k)]))].sort((a, b) => a - b), ys = [...new Set(m.flatMap(p => [n2(p.y), n2(p.y + k)]))].sort((a, b) => a - b);
  const xa = xs[0], xb = xs[xs.length - 1], ya = ys[0], yb = ys[ys.length - 1];
  if (o.rez === 'znacky') {
    const d = Math.max(1.5, Math.min(4, xa - 1.5, ya - 1.5));
    for (const x of xs) v.push({ x1: x, y1: ya - 1 - d, x2: x, y2: ya - 1 }, { x1: x, y1: yb + 1, x2: x, y2: yb + 1 + d });
    for (const y of ys) v.push({ x1: xa - 1 - d, y1: y, x2: xa - 1, y2: y }, { x1: xb + 1, y1: y, x2: xb + 1 + d, y2: y });
    return v;
  }
  if (!o.mezera) {   // společné hrany jen jednou, u neúplné poslední řady ne přes prázdno
    const posl = m.length % A.sloupcu || A.sloupcu, rad = ys.length - 1;
    ys.forEach((y, i) => v.push({ x1: xa, y1: y, x2: i === rad && rad > 1 ? xa + posl * k : xb, y2: y })); xs.forEach((x, i) => v.push({ x1: x, y1: ya, x2: x, y2: i <= posl || rad === 1 ? yb : yb - k })); return v;
  }
  return m.map(p => ({ x: p.x, y: p.y, k, r: 0 }));
}
const svgCara = c => (c.k ? `<rect x="${n2(c.x)}" y="${n2(c.y)}" width="${c.k}" height="${c.k}" rx="${n2(c.r)}" fill="none" stroke="#8a8f98" stroke-width=".2"/>` : `<path d="M${n2(c.x1)} ${n2(c.y1)}L${n2(c.x2)} ${n2(c.y2)}" stroke="#8a8f98" stroke-width=".2"/>`);

/* ---------- ovládání ---------- */
function ovladani(v) {
  const o = N(); document.querySelectorAll('[data-t]').forEach(e => { if (e === document.activeElement && e.type !== 'checkbox' && e.tagName !== 'SELECT') return; const h = o[e.dataset.t]; if (e.type === 'checkbox') e.checked = h; else e.value = 'ano' in e.dataset ? (h ? '1' : '') : String(h); });
  $('polHrana').hidden = !o.rub; $('polNadpis').hidden = !o.zahlavi; $('tiskSady').innerHTML = `<span data-i18n="ne"><b>${U.esc(U.nazevSad())}</b></span>`;
  const i = $('tiskInfo'), listu = A.naList ? Math.ceil(v.k.length / A.naList) : 0; i.classList.toggle('chyba', !A.naList || v.dvojic < 2);
  i.textContent = !A.naList ? T('Karta se na list nevejde. Zmenšete ji, nebo zvolte větší papír.') : !v.dvojic ? T('V sadě nejsou žádné obrázky.')
    : T('Karet: {k} (dvojic {d}), na jeden list se jich vejde {n}, listů papíru: {l}.', { k: v.k.length, d: v.dvojic, n: A.naList, l: listu }) + (v.dvojic < o.dvojic ? ' ' + T('Víc dvojic ve vybraných sadách není.') : '') + ' ' + T('V tiskovém okně nechte skutečnou velikost (100 %).') + (o.rub ? ' ' + T('Zvolte oboustranný tisk.') : '');
}
U.tiskZmena = () => { clearTimeout(cas); if (S.rezim === 'tisk') cas = setTimeout(sestav, 120); };
document.addEventListener('change', e => { const t = e.target, k = t.dataset.t; if (!k) return;
  let v = t.type === 'checkbox' ? t.checked : 'ano' in t.dataset ? t.value === '1' : t.value;
  if ('cislo' in t.dataset) { v = parseFloat(String(t.value).replace(',', '.')); const [a, b] = MEZE[k]; if (!Number.isFinite(v)) v = N()[k]; v = Math.min(b, Math.max(a, k === 'dvojic' ? Math.round(v) : Math.round(v * 2) / 2)); t.value = v; }
  N()[k] = v; U.uloz(); U.tiskZmena(); });
document.addEventListener('click', e => { const b = e.target.closest('[data-predvolba]'); if (!b) return; const o = N(), p = b.dataset.predvolba;
  if (p === 'list' || p === 'dva') { const r = P.nejvetsiKarta(vyberKarty().k.length, p === 'list' ? 1 : 2, { papir: o.papir, okraj: o.okraj, mezera: o.mezera, zahlavi: o.zahlavi ? ZAHLAVI : 0 });
    if (!r || r.karta < 20) { Dialog.chyba(T('Karty by vyšly menší než 2 cm. Uberte dvojice nebo zvolte větší papír.')); return; } o.karta = r.karta; o.naSirku = r.naSirku; } else o.karta = +p;
  U.uloz(); U.tiskZmena(); });

/* ---------- výstup ---------- */
async function pripraveno() { clearTimeout(cas); if (S.rezim !== 'tisk') U.rezim('tisk'); clearTimeout(cas); for (let i = 0; i < 3; i++) if (await sestav()) return listy.length > 0; return false; }
U.PRIKAZY.tisk = async () => { if (await pripraveno()) { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); window.print(); } else Dialog.chyba($('tiskInfo').textContent); };
U.PRIKAZY.jine = () => { N().semeno = (N().semeno * 7 + 11) % 1e6; U.uloz(); U.tiskZmena(); };
let jspdf = null;
const nactiJspdf = () => (window.jspdf ? Promise.resolve(window.jspdf) : jspdf || (jspdf = new Promise((ok, ne) => { const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js'; s.onload = () => ok(window.jspdf); s.onerror = () => { jspdf = null; ne(new Error('jsPDF')); }; document.head.appendChild(s); })));
let pdfBezi = false;
U.pdf = async () => {
  if (!await pripraveno()) { Dialog.chyba($('tiskInfo').textContent); return null; }
  const lib = await nactiJspdf(), o = N(), d = sestav.data, k = o.karta, na = A.w > A.h ? 'landscape' : 'portrait', doc = new lib.jsPDF({ unit: 'mm', format: [A.w, A.h], orientation: na, compress: true });
  const bajty = new Map(); for (const [kl, b] of d.hotove) bajty.set(kl, new Uint8Array(await b.arrayBuffer())); const br = d.rub && new Uint8Array(await d.rub.arrayBuffer()), bh = d.hlava && new Uint8Array(await d.hlava.blob.arrayBuffer());
  listy.forEach((l, j) => {
    if (j) doc.addPage([A.w, A.h], na); const sp = Math.min(1.5, o.mezera / 2);
    l.karty.forEach((x, i) => { if (l.typ === 'lic') { const m = A.mista[i], kl = klicLice(x.lic); doc.addImage(bajty.get(kl), 'JPEG', m.x, m.y, k, k, kl, 'FAST'); } else { const m = d.zrc[i]; doc.addImage(br, 'JPEG', m.x - sp, m.y - sp, k + 2 * sp, k + 2 * sp, 'rub', 'FAST'); } });
    if (l.typ === 'rub') return; if (bh) doc.addImage(bh, 'JPEG', (A.w - d.hlava.w) / 2, A.y0 - ZAHLAVI, d.hlava.w, ZAHLAVI, 'hlava', 'FAST');
    doc.setDrawColor(138, 143, 152); doc.setLineWidth(.2); for (const c of cary(l.karty.length)) if (c.k) { if (c.r) doc.roundedRect(c.x, c.y, c.k, c.k, c.r, c.r, 'S'); else doc.rect(c.x, c.y, c.k, c.k, 'S'); } else doc.line(c.x1, c.y1, c.x2, c.y2);
  });
  return doc.output('blob');
};
U.PRIKAZY.pdf = async () => { if (pdfBezi) return; pdfBezi = true; Dialog.info(T('Připravuji PDF…')); try { const b = await U.pdf(); if (b) U.stahni(b, 'pexeso-' + U.doJmena(U.nazevSad()) + '.pdf'); } catch { Dialog.chyba(T('PDF se nepodařilo vytvořit.')); } finally { pdfBezi = false; } };
U.tisk = { sestav, listy: () => listy, arch: () => A, karty: () => karty };
U.start();
})();
