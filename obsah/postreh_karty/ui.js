/* Karty na postřeh – obsluha stránky (matematika a rozvržení jsou v jadro.js → window.POSTREH).
   Stav = jeden objekt (POSTREH.normalizuj) v localStorage; vlastní obrázky v IndexedDB.
   Karta se kreslí dvakrát stejnou geometrií: jako SVG (náhled, tisk, hra) a na plátno (PNG, PDF). */
(function () {
'use strict';
const P = window.POSTREH;
const $ = id => document.getElementById(id);
const KLIC = 'webapp_postreh_karty', KLIC_REKORD = 'webapp_hra_postreh_karty', DB_JMENO = 'webapp_postreh_karty';
const MAX_OBR = 384, MAX_OBRAZKU = 120;

const dosad = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (c, k) => (p[k] === undefined ? c : p[k])) : s);
function ceskyTvar(z, p) {
  if (typeof z === 'string') return z;
  const n = p ? Math.abs(Number(p.n)) : NaN;
  return (n === 1 && z.one) || (n >= 2 && n <= 4 && Number.isInteger(n) && z.few) || z.other;
}
const T = (s, p) => ((window.I18N && I18N.t) ? I18N.t(s, p) : dosad(ceskyTvar(s, p), p));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cis = (x, d) => (window.I18N && I18N.cislo ? I18N.cislo(x, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 })
  : x.toLocaleString('cs-CZ', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }));
const n1 = x => (Math.round(x * 10) / 10).toString();
const n3 = x => (Math.round(x * 1000) / 1000).toString();

const PISMO = 'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif';
const PISMO_EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
const PISMO_ATR = PISMO.replace(/"/g, "'"), PISMO_EMOJI_ATR = PISMO_EMOJI.replace(/"/g, "'");
const EMOJI_VELIKOST = 1.5;      // velikost písma emoji v násobcích poloměru kruhu symbolu
const EMOJI_DY = 0.36;           // posun účaří dolů, aby obrázek seděl na střed
const TEXT_DY = 0.35;
const BARVA_OBRYSU = '#333', BARVA_TEXTU = '#111';

/* ---------- stav ---------- */
let stav = P.vychozi();
let obrazky = [];                 // { id, nazev, url, img, w, h }
let bal = null, balKlic = '', overeni = null;
let sym = null, kres = [];        // symboly balíčku a jejich podoba ke kreslení
let nepouzite = [];
let pripraveno = false;
const zastarale = { karty: true, tisk: true };

function nactiStav() {
  try { stav = P.normalizuj(JSON.parse(localStorage.getItem(KLIC) || 'null')); }
  catch { stav = P.vychozi(); }
}
let casUlozeni = 0;
function ulozHned() {
  clearTimeout(casUlozeni); casUlozeni = 0;
  try { localStorage.setItem(KLIC, JSON.stringify(stav)); } catch { /* soukromé okno – jen se nezapamatuje */ }
}
function uloz() { clearTimeout(casUlozeni); casUlozeni = setTimeout(ulozHned, 250); }
addEventListener('pagehide', () => { if (casUlozeni) ulozHned(); });

/* ---------- vlastní obrázky (IndexedDB) ---------- */
const DB = (() => {
  let slib = null;
  function otevri() {
    if (!slib) slib = new Promise((ok, ne) => {
      const r = indexedDB.open(DB_JMENO, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('obrazky', { keyPath: 'id', autoIncrement: true }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ne(r.error);
      r.onblocked = () => ne(new Error('blocked'));
    });
    return slib;
  }
  const tx = (rezim, f) => otevri().then(d => new Promise((ok, ne) => {
    const t = d.transaction('obrazky', rezim), v = f(t.objectStore('obrazky'));
    t.oncomplete = () => ok(v.result); t.onerror = t.onabort = () => ne(t.error);
  }));
  return {
    vse: () => tx('readonly', s => s.getAll()),
    pridej: z => tx('readwrite', s => s.add(z)),
    smaz: id => tx('readwrite', s => s.delete(id)),
    smazVse: () => tx('readwrite', s => s.clear()),
  };
})();

function doSeznamu(z) {
  const url = URL.createObjectURL(z.blob), img = new Image();
  img.src = url;
  const o = { id: z.id, nazev: z.nazev || '', url, img, w: z.w, h: z.h };
  obrazky.push(o);
  return img.decode().catch(() => {});
}
async function nactiObrazky() {
  const vse = await DB.vse();
  obrazky.forEach(o => URL.revokeObjectURL(o.url));
  obrazky = [];
  await Promise.all(vse.map(doSeznamu));
  obrazky.sort((a, b) => a.id - b.id);
}
async function zmensi(soubor) {
  const url = URL.createObjectURL(soubor);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w0 = img.naturalWidth || 300, h0 = img.naturalHeight || 300;
    const m = Math.min(1, MAX_OBR / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * m)); c.height = Math.max(1, Math.round(h0 * m));
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    let blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.9));
    if (!blob) blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return { blob, w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(url); }
}
async function pridejObrazky(soubory) {
  const seznam = Array.from(soubory || []).filter(s => !s.type || s.type.startsWith('image/'));
  if (!seznam.length) { Dialog.chyba(T('Mezi soubory není žádný obrázek.')); return 0; }
  let pridano = 0, vadne = 0, prebytek = 0;
  for (const s of seznam) {
    if (obrazky.length >= MAX_OBRAZKU) { prebytek++; continue; }
    try {
      const z = await zmensi(s);
      const zaznam = { nazev: String(s.name || '').replace(/\.[a-z0-9]+$/i, '').slice(0, 60), blob: z.blob, w: z.w, h: z.h };
      try { zaznam.id = await DB.pridej(zaznam); }
      catch { zaznam.id = Date.now() + pridano; zaznam.docasny = true; }   // úložiště nedostupné: obrázek vydrží jen do zavření stránky
      await doSeznamu(zaznam);
      pridano++;
    } catch { vadne++; }
  }
  obrazky.sort((a, b) => a.id - b.id);
  if (pridano && !stav.vlastni) stav.vlastni = true;
  if (vadne) Dialog.chyba(T({ one: '{n} soubor se nepodařilo načíst jako obrázek.', few: '{n} soubory se nepodařilo načíst jako obrázek.', other: '{n} souborů se nepodařilo načíst jako obrázek.' }, { n: vadne }));
  else if (prebytek) Dialog.chyba(T('Vlastních obrázků může být nejvýš {n}.', { n: MAX_OBRAZKU }));
  else if (pridano) Dialog.info(T({ one: 'Přidán {n} obrázek.', few: 'Přidány {n} obrázky.', other: 'Přidáno {n} obrázků.' }, { n: pridano }));
  obnov();
  return pridano;
}
function zapomenObrazek(id) {
  const i = obrazky.findIndex(o => o.id === id);
  if (i < 0) return;
  URL.revokeObjectURL(obrazky[i].url);
  obrazky.splice(i, 1);
  Object.keys(stav.vymeny).forEach(k => { const v = stav.vymeny[k]; if (v.typ === 'obr' && v.h === id) delete stav.vymeny[k]; });
}
async function smazObrazek(id) {
  try { await DB.smaz(id); } catch { /* nebyl uložený */ }
  zapomenObrazek(id);
  obnov();
}
async function smazObrazky() {
  if (!obrazky.length) return;
  if (!await Dialog.potvrd(T('Smazat všechny vlastní obrázky z tohoto prohlížeče?'))) return;
  try { await DB.smazVse(); } catch { /* nic */ }
  obrazky.slice().forEach(o => zapomenObrazek(o.id));
  obnov();
}

/* ---------- symboly ke kreslení ---------- */
const merCtx = document.createElement('canvas').getContext('2d');
const sirky = new Map();
function mer(text) {
  let s = sirky.get(text);
  if (s === undefined) {
    merCtx.font = '700 100px ' + PISMO;
    s = merCtx.measureText(text).width / 100;
    if (sirky.size > 4000) sirky.clear();
    sirky.set(text, s);
  }
  return s;
}
function pripravSymbol(s, i) {
  if (s.typ === 'obr') {
    const o = obrazky.find(x => x.id === s.h);
    if (o) return { typ: 'obr', h: s.h, url: o.url, img: o.img, w: o.w, hh: o.h, popis: T('obrázek {nazev}', { nazev: o.nazev || String(i + 1) }), vymena: !!s.vymena };
    return { typ: 'emoji', h: '❓', popis: '❓', vymena: !!s.vymena };
  }
  if (s.typ === 'text') return { typ: 'text', h: s.h, sazba: P.sazba(s.h, mer), barva: stav.barevny ? P.BARVY_TEXTU[i % P.BARVY_TEXTU.length] : BARVA_TEXTU, popis: s.h, vymena: !!s.vymena };
  return { typ: 'emoji', h: s.h, popis: s.h, vymena: !!s.vymena };
}
function platneVymeny() {
  const out = {};
  Object.keys(stav.vymeny).forEach(k => {
    const v = stav.vymeny[k];
    if (v.typ === 'obr' && !obrazky.some(o => o.id === v.h)) return;
    out[k] = v;
  });
  return out;
}
function zakladSymbolu() {
  return { zdroj: stav.zdroj, sada: stav.sada, slova: stav.slova, vlastni: stav.vlastni ? obrazky.map(o => o.id) : [], vymeny: platneVymeny() };
}

/* ---------- SVG ---------- */
function tvarKarty(atributy) {
  return stav.tvar === 'ctverec' ? '<rect x="-100" y="-100" width="200" height="200" rx="8" ' + atributy + '/>' : '<circle r="100" ' + atributy + '/>';
}
function svgObsahSymbolu(k, R) {
  if (k.typ === 'emoji') {
    const fs = R * EMOJI_VELIKOST;
    return '<text font-family="' + PISMO_EMOJI_ATR + '" font-size="' + n1(fs) + '" y="' + n1(fs * EMOJI_DY) + '" text-anchor="middle">' + esc(k.h) + '</text>';
  }
  if (k.typ === 'obr') {
    const s = stav.obrKruh ? R * 1.96 : R * 1.4;
    return '<image href="' + k.url + '" x="' + n1(-s / 2) + '" y="' + n1(-s / 2) + '" width="' + n1(s) + '" height="' + n1(s) + '" preserveAspectRatio="xMidYMid ' +
      (stav.obrKruh ? 'slice" clip-path="url(#pkOrezObr)"' : 'meet"') + '/>';
  }
  const z = k.sazba, fs = z.velikost * R, L = z.radky.length;
  let h = '<text font-family="' + PISMO_ATR + '" font-weight="700" font-size="' + n1(fs) + '" text-anchor="middle" fill="' + k.barva + '">';
  z.radky.forEach((r, j) => { h += '<tspan x="0" y="' + n1(((j - (L - 1) / 2) * P.VYSKA_RADKU + TEXT_DY) * fs) + '">' + esc(r) + '</tspan>'; });
  h += '</text>';
  if (stav.otaceni) {
    const y = ((L - 1) / 2 * P.VYSKA_RADKU + 0.62) * fs, w = z.sirka * fs * 0.35;
    h += '<line x1="' + n1(-w) + '" x2="' + n1(w) + '" y1="' + n1(y) + '" y2="' + n1(y) + '" stroke="' + k.barva + '" stroke-width="' + n1(Math.max(0.6, fs * 0.06)) + '" stroke-linecap="round"/>';
  }
  return h;
}
function svgSymboly(karta, volby) {
  const v = volby || {};
  let h = '';
  karta.symboly.forEach((s, j) => {
    const m = karta.mista[j], k = kres[s], R = m.r * 100;
    h += '<g class="sym' + (v.nalezeny === s ? ' nalezeny' : '') + '" data-s="' + s + '" transform="translate(' + n1(m.x * 100) + ' ' + n1(m.y * 100) + ')' + (m.uhel ? ' rotate(' + m.uhel + ')' : '') + '"' +
      (v.hra ? ' tabindex="0" role="button" aria-label="' + esc(k.popis) + '"' : '') + '>' +
      (v.hra ? '<circle class="zasah" r="' + n1(R) + '"/>' : '') + svgObsahSymbolu(k, R) + '</g>';
  });
  return h;
}
function svgKarta(karta, volby) {
  const v = volby || {};
  return '<svg class="karta" viewBox="-103 -103 206 206" xmlns="http://www.w3.org/2000/svg"' +
    (v.popis ? (v.hra ? ' role="group"' : ' role="img"') + ' aria-label="' + esc(v.popis) + '"' : ' aria-hidden="true" focusable="false"') + '>' +
    tvarKarty('fill="#fff" stroke="' + BARVA_OBRYSU + '" stroke-width="1.6"') + svgSymboly(karta, v) + '</svg>';
}
function nahledSymbolu(k) {
  if (k.typ === 'emoji') return '<span class="nahled-sym em">' + esc(k.h) + '</span>';
  if (k.typ === 'obr') return '<span class="nahled-sym"><img src="' + k.url + '" alt="' + esc(k.popis) + '"></span>';
  return '<span class="nahled-sym tx' + (k.h.length <= 3 ? ' kratky' : k.h.length > 16 ? ' dlouhy' : '') + '" style="color:' + k.barva + '">' + esc(k.h) + '</span>';
}

/* ---------- rub ---------- */
const svetla = (hex, podil) => '#' + [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(hex.substr(i, 2), 16)) * podil).toString(16).padStart(2, '0')).join('');
function rubPodoba() {
  const barva = P.RUB_BARVY[stav.rubBarva], napis = stav.rubNapis.trim();
  return { barva, podklad: svetla(barva, stav.rubVzor === 'plna' ? 0.85 : 0.16), tvary: P.rubTvary(stav.rubVzor), napis, sazba: napis ? P.sazba(napis, mer) : null, R: 44 };
}
function obnovRubSvg() {
  const r = rubPodoba();
  let h = '<rect x="-101" y="-101" width="202" height="202" fill="' + r.podklad + '"/>';
  r.tvary.forEach(t => {
    if (t.typ === 'kruh') h += '<circle cx="' + t.x + '" cy="' + t.y + '" r="' + t.r + '" fill="' + r.barva + '"/>';
    else if (t.typ === 'cara') h += '<line x1="' + t.x1 + '" y1="' + t.y1 + '" x2="' + t.x2 + '" y2="' + t.y2 + '" stroke="' + r.barva + '" stroke-width="' + t.w + '"/>';
    else h += '<polygon points="' + t.body.map(b => n1(b[0]) + ',' + n1(b[1])).join(' ') + '" fill="' + r.barva + '"/>';
  });
  if (r.napis) {
    const fs = r.sazba.velikost * r.R * 0.9, L = r.sazba.radky.length;
    h += '<circle r="' + r.R + '" fill="#fff" stroke="' + r.barva + '" stroke-width="2.5"/>' +
      '<text font-family="' + PISMO_ATR + '" font-weight="700" font-size="' + n1(fs) + '" text-anchor="middle" fill="' + r.barva + '">' +
      r.sazba.radky.map((x, j) => '<tspan x="0" y="' + n1(((j - (L - 1) / 2) * P.VYSKA_RADKU + TEXT_DY) * fs) + '">' + esc(x) + '</tspan>').join('') + '</text>';
  }
  $('pkRub').innerHTML = h;
}
const svgRub = () => '<g clip-path="url(#' + (stav.tvar === 'ctverec' ? 'pkOrezCtverec' : 'pkOrezKruh') + ')"><use href="#pkRub"/></g>';

/* ---------- plátno (PNG, PDF) ---------- */
function cestaKarty(ctx) {
  ctx.beginPath();
  if (stav.tvar === 'ctverec') {
    const r = 8;
    ctx.moveTo(-100 + r, -100); ctx.arcTo(100, -100, 100, 100, r); ctx.arcTo(100, 100, -100, 100, r); ctx.arcTo(-100, 100, -100, -100, r); ctx.arcTo(-100, -100, 100, -100, r);
    ctx.closePath();
  } else ctx.arc(0, 0, 100, 0, 2 * Math.PI);
}
function kresliSymbol(ctx, k, m) {
  const R = m.r * 100;
  ctx.save();
  ctx.translate(m.x * 100, m.y * 100);
  if (m.uhel) ctx.rotate(m.uhel * Math.PI / 180);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (k.typ === 'emoji') {
    const fs = R * EMOJI_VELIKOST;
    ctx.font = fs + 'px ' + PISMO_EMOJI; ctx.fillStyle = '#000';
    ctx.fillText(k.h, 0, fs * EMOJI_DY);
  } else if (k.typ === 'obr') {
    const s = stav.obrKruh ? R * 1.96 : R * 1.4, iw = k.img.naturalWidth || k.w || 1, ih = k.img.naturalHeight || k.hh || 1;
    const mer2 = stav.obrKruh ? Math.max(s / iw, s / ih) : Math.min(s / iw, s / ih);
    if (stav.obrKruh) { ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, 2 * Math.PI); ctx.clip(); }
    try { ctx.drawImage(k.img, -iw * mer2 / 2, -ih * mer2 / 2, iw * mer2, ih * mer2); } catch { /* obrázek se nenačetl */ }
  } else {
    const z = k.sazba, fs = z.velikost * R, L = z.radky.length;
    ctx.font = '700 ' + fs + 'px ' + PISMO; ctx.fillStyle = k.barva;
    z.radky.forEach((r, j) => ctx.fillText(r, 0, ((j - (L - 1) / 2) * P.VYSKA_RADKU + TEXT_DY) * fs));
    if (stav.otaceni) {
      const y = ((L - 1) / 2 * P.VYSKA_RADKU + 0.62) * fs, w = z.sirka * fs * 0.35;
      ctx.strokeStyle = k.barva; ctx.lineWidth = Math.max(0.6, fs * 0.06); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }
  ctx.restore();
}
/* Karta se středem [cx, cy] a poloměrem R (v pixelech plátna). */
function kresliKartu(ctx, karta, cx, cy, R, obrys) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(R / 100, R / 100);
  cestaKarty(ctx); ctx.fillStyle = '#fff'; ctx.fill();
  karta.symboly.forEach((s, j) => kresliSymbol(ctx, kres[s], karta.mista[j]));
  if (obrys) { cestaKarty(ctx); ctx.strokeStyle = BARVA_OBRYSU; ctx.lineWidth = 1.6; ctx.stroke(); }
  ctx.restore();
}
function kresliRub(ctx, cx, cy, R) {
  const r = rubPodoba();
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(R / 100, R / 100);
  cestaKarty(ctx); ctx.clip();
  ctx.fillStyle = r.podklad; ctx.fillRect(-101, -101, 202, 202);
  ctx.fillStyle = r.barva; ctx.strokeStyle = r.barva;
  r.tvary.forEach(t => {
    ctx.beginPath();
    if (t.typ === 'kruh') { ctx.arc(t.x, t.y, t.r, 0, 2 * Math.PI); ctx.fill(); }
    else if (t.typ === 'cara') { ctx.lineWidth = t.w; ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke(); }
    else { t.body.forEach((b, i) => (i ? ctx.lineTo(b[0], b[1]) : ctx.moveTo(b[0], b[1]))); ctx.closePath(); ctx.fill(); }
  });
  if (r.napis) {
    const fs = r.sazba.velikost * r.R * 0.9, L = r.sazba.radky.length;
    ctx.beginPath(); ctx.arc(0, 0, r.R, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
    ctx.font = '700 ' + fs + 'px ' + PISMO; ctx.fillStyle = r.barva; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    r.sazba.radky.forEach((x, j) => ctx.fillText(x, 0, ((j - (L - 1) / 2) * P.VYSKA_RADKU + TEXT_DY) * fs));
  }
  ctx.restore();
}

/* ---------- pravidla ---------- */
function pravidlaObsah() {
  return {
    nadpis: T('Karty na postřeh – pravidla'),
    uvod: T('Každé dvě karty v balíčku mají společný právě jeden symbol – může být jinak velký a jinak natočený. Kdo ho najde první a řekne nahlas, vyhrává kolo. Hrát mohou dva až osm hráčů.'),
    hry: [
      [T('1. Věž'), T('Každý dostane jednu kartu lícem dolů, zbytek leží uprostřed jako balíček lícem nahoru. Na znamení všichni svou kartu otočí a hledají symbol, který má společný s vrchní kartou balíčku. Kdo ho první pojmenuje, vezme si kartu z balíčku a položí ji na svou – dál hraje s ní. Vyhrává ten, kdo má na konci nejvíc karet.')],
      [T('2. Studna'), T('Opačně: karty se rozdají hráčům, jedna zůstane uprostřed lícem nahoru. Kdo najde společný symbol své vrchní karty a karty uprostřed, řekne ho a svou kartu na střed odloží. Vyhrává ten, kdo se první zbaví všech karet.')],
      [T('3. Horký brambor'), T('Hraje se na kola. Každý drží jednu kartu na dlani lícem dolů a na znamení ji otočí. Kdo najde společný symbol s kartou spoluhráče, řekne ho a položí mu svou kartu na dlaň – ten pak hledá podle nové vrchní karty. Komu nakonec zůstanou všechny karty, kolo prohrál.')],
      [T('4. Trojice'), T('Na stůl se vyloží devět karet lícem nahoru. Hledají se tři karty se stejným symbolem. Kdo je najde, vezme si je a místa se doplní z balíčku. Když žádná trojice na stole není, přidají se tři další karty. Vyhrává ten, kdo nasbírá nejvíc karet.')],
    ],
    procNadpis: T('Proč to funguje'),
    proc: T('Karty jsou přímky a symboly body konečné projektivní roviny: každé dvě přímky se v ní protnou právě v jednom bodě, a proto mají každé dvě karty právě jeden společný symbol.'),
    paticka: T('Tento balíček: karet {k}, symbolů na kartě {s}, různých symbolů {m}.', { k: bal.karty.length, s: bal.naKarte, m: bal.symbolu }),
  };
}
function htmlPravidla() {
  const p = pravidlaObsah();
  return '<h2>' + esc(p.nadpis) + '</h2><p>' + esc(p.uvod) + '</p>' + p.hry.map(h => '<h3>' + esc(h[0]) + '</h3><p>' + esc(h[1]) + '</p>').join('') +
    '<h3>' + esc(p.procNadpis) + '</h3><p>' + esc(p.proc) + '</p><p class="paticka">' + esc(p.paticka) + '</p>';
}
/* List pravidel na plátno; k = pixelů na milimetr. */
function kresliPravidla(ctx, W, H, k) {
  const p = pravidlaObsah(), x0 = 18 * k, sirka = W - 36 * k, bod = k * 25.4 / 72;
  let y = 16 * k;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  function odstavec(text, pt, tucne, barva, pred) {
    ctx.font = (tucne ? '700 ' : '') + pt * bod + 'px ' + PISMO; ctx.fillStyle = barva || BARVA_TEXTU;
    y += (pred || 0) * k;
    let radek = '';
    const vypis = () => { y += pt * bod * 1.42; ctx.fillText(radek, x0, y); };
    text.split(/\s+/).forEach(s => {
      const zk = radek ? radek + ' ' + s : s;
      if (radek && ctx.measureText(zk).width > sirka) { vypis(); radek = s; } else radek = zk;
    });
    if (radek) vypis();
  }
  odstavec(p.nadpis, 20, true);
  odstavec(p.uvod, 11, false, null, 2);
  p.hry.forEach(h => { odstavec(h[0], 13, true, null, 5); odstavec(h[1], 11); });
  odstavec(p.procNadpis, 13, true, null, 5); odstavec(p.proc, 11);
  odstavec(p.paticka, 9.5, false, '#444', 7);
}

/* ---------- přepočet a vykreslení ---------- */
function prepocitej() {
  const klic = JSON.stringify([stav.naKarte, stav.pocetKaret, stav.seminko, stav.tvar, stav.otaceni, stav.ruzne]);
  if (klic !== balKlic) {
    bal = P.sestav(stav); balKlic = klic;
    overeni = P.over(bal.karty.map(k => k.symboly), bal.symbolu === bal.plnych && bal.karty.length === bal.plnych ? bal.naKarte : 0);
  }
  const zaklad = zakladSymbolu();
  sym = P.sestavSymboly(Object.assign({ pocet: bal.symbolu }, zaklad));
  kres = sym.symboly.map(pripravSymbol);
  nepouzite = bal.symbolu < bal.plnych ? P.sestavSymboly(Object.assign({ pocet: bal.plnych }, zaklad)).symboly.slice(bal.symbolu).map((s, i) => pripravSymbol(s, bal.symbolu + i)) : [];
}
function obnov() {
  stav = P.normalizuj(stav);
  prepocitej();
  zastarale.karty = zastarale.tisk = true;
  doFormulare();
  vykresliObrazky();
  vykresliHlasky();
  if (stav.rezim === 'karty') vykresliKarty();
  else if (stav.rezim === 'tisk') vykresliListy();
  if (hra.klic !== balKlic + '|' + JSON.stringify(sym.symboly) + stav.obrKruh + stav.barevny) hraZrus();
  hraOvladani();
  uloz();
}

function doFormulare() {
  document.querySelectorAll('[data-s]').forEach(el => {
    const h = stav[el.dataset.s];
    if (el.type === 'checkbox') el.checked = !!h;
    else if (el !== document.activeElement || el.tagName === 'SELECT') el.value = String(h);
  });
  const pk = $('pocetKaret');
  pk.max = bal.plnych;
  if (pk !== document.activeElement) pk.value = bal.karty.length;
  $('slovaObal').hidden = stav.zdroj !== 'slova';
  $('barevnyObal').hidden = stav.zdroj === 'emoji' && !kres.some(k => k.typ === 'text');
  $('sadaPopis').textContent = stav.zdroj === 'emoji' ? T('Sada') : T('Doplnit ze sady');
  $('obrVolby').hidden = !obrazky.length;
  $('rubObal').hidden = !stav.rub;
  $('prumerPopis').textContent = stav.tvar === 'ctverec' ? T('Strana karty (mm)') : T('Průměr karty (mm)');
  document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stav.rezim)));
  $('rozvrh').dataset.mod = stav.rezim;       // ne data-rezim – to mají tlačítka režimů a klik by se spletl
}

function vykresliObrazky() {
  $('obrazky').innerHTML = obrazky.map(o => '<figure><img src="' + o.url + '" alt="' + esc(o.nazev) + '" title="' + esc(o.nazev) + '">' +
    '<button type="button" data-smaz-obr="' + o.id + '" aria-label="' + esc(T('Smazat obrázek {nazev}', { nazev: o.nazev })) + '">✕</button></figure>').join('');
}

function vykresliHlasky() {
  // balíček
  const N = bal.plnych, k = bal.karty.length;
  $('infoBalicek').textContent = k < N
    ? T('Plný balíček má {n} karet; vybráno {k} tak, aby se symboly opakovaly co nejrovnoměrněji.', { n: N, k })
    : T('Plný balíček: {n} karet a stejný počet různých symbolů.', { n: N });
  // symboly
  const casti = [], sada = T(P.SADY[stav.sada].nazev), pocetObr = obrazky.length;
  let pozor = false;
  if (sym.zVlastnich) casti.push(T({ one: 'Použit {n} vlastní obrázek.', few: 'Použity {n} vlastní obrázky.', other: 'Použito {n} vlastních obrázků.' }, { n: sym.zVlastnich }));
  if (stav.vlastni && pocetObr > sym.zVlastnich) casti.push(T({ one: '{n} vlastní obrázek se už nevešel.', few: '{n} vlastní obrázky se už nevešly.', other: '{n} vlastních obrázků se už nevešlo.' }, { n: pocetObr - sym.zVlastnich }));
  if (sym.doplneno) {
    pozor = true;
    if (stav.zdroj === 'emoji') casti.push(T('Sada „{sada}“ má jen {m} symbolů, zbývajících {n} se doplnilo ze smíšené sady.', { sada, m: P.SADY[stav.sada].emoji.length, n: sym.doplneno }));
    else if (stav.zdroj === 'pismena') casti.push(T('Písmen je jen {m}, zbývajících {n} symbolů doplnily emoji ze sady „{sada}“.', { m: P.PISMENA.length, n: sym.doplneno, sada }));
    else casti.push(T('Zadaných slov: {m}, balíček potřebuje {k} symbolů. Zbývajících {n} doplnily emoji ze sady „{sada}“.', { m: P.radkySlov(stav.slova).length, k: bal.symbolu, n: sym.doplneno, sada }));
  } else if (stav.zdroj === 'slova' && sym.nadbytek) {
    casti.push(T('Balíček potřebuje jen {k} symbolů – slova navíc ({n}) se nepoužijí.', { k: bal.symbolu, n: P.radkySlov(stav.slova).length - sym.zeZdroje }));
  } else casti.push(T('Balíček potřebuje {k} různých symbolů a tolik jich je.', { k: bal.symbolu }));
  if (sym.vymeneno) casti.push(T('Ručně vyměněno: {n}.', { n: sym.vymeneno }));
  $('infoSymboly').textContent = casti.join(' ');
  $('infoSymboly').className = 'hlaska' + (pozor ? ' pozor' : '');
  // tisk
  const L = P.rozvrhListu(stav), it = $('infoTisk');
  if (!L.naList) {
    it.className = 'hlaska chyba';
    it.textContent = T('Karta {d} mm se s okrajem {o} mm na list {f} nevejde. Zmenšete kartu nebo okraj, případně zvolte větší papír.', { d: cis(stav.prumer, stav.prumer % 1 ? 1 : 0), o: cis(stav.okraj, stav.okraj % 1 ? 1 : 0), f: stav.format });
  } else {
    it.className = 'hlaska';
    it.textContent = popisTisku(L);
  }
}
function prehledListu(L) {
  const lic = L.naList ? Math.ceil(bal.karty.length / L.naList) : 0;
  return { lic, rub: stav.rub ? lic : 0, pravidla: stav.pravidla ? 1 : 0, celkem: lic * (stav.rub ? 2 : 1) + (stav.pravidla ? 1 : 0) };
}
function popisTisku(L) {
  const p = prehledListu(L);
  let t = T('Na list {f} {jak} se vejde {n} karet ({s} × {r}).', { f: stav.format, jak: L.naSirku ? T('na šířku') : T('na výšku'), n: L.naList, s: L.sloupcu, r: L.radku }) + ' ' +
    T({ one: 'Balíček zabere {n} list.', few: 'Balíček zabere {n} listy.', other: 'Balíček zabere {n} listů.' }, { n: p.lic });
  if (p.rub) t += ' ' + T('Rub jde vždy hned za lícem (líc, rub, líc, rub…), tedy na druhou stranu téhož papíru.');
  if (p.pravidla) t += ' ' + T('Na konci je list s pravidly.');
  return t + ' ' + T({ one: 'Celkem {n} strana.', few: 'Celkem {n} strany.', other: 'Celkem {n} stran.' }, { n: p.celkem });
}

function vykresliKarty() {
  zastarale.karty = false;
  const k = bal.karty.length, min = Math.min(...bal.pouziti), max = Math.max(...bal.pouziti);
  const s = $('souhrn');
  s.textContent = T('Karet: {k} · symbolů na kartě: {s} · různých symbolů: {m}.', { k, s: bal.naKarte, m: bal.symbolu }) + ' ';
  const o = document.createElement('span');
  const dup = P.duplicity(sym.symboly).length;
  if (overeni.ok && !dup) {
    o.className = 'ok';
    o.textContent = '✔ ' + T('Ověřeno: každé dvě karty mají právě jeden společný symbol.') + ' ' +
      (min === max ? T({ one: 'Každý symbol je na {n} kartě.', few: 'Každý symbol je na {n} kartách.', other: 'Každý symbol je na {n} kartách.' }, { n: min }) : T('Každý symbol je na {a} až {b} kartách.', { a: min, b: max }));
  } else {
    o.className = 'spatne';
    o.textContent = dup ? '✖ ' + T('Některý symbol je v balíčku dvakrát – vyměňte ho v přehledu symbolů.') : '✖ ' + T('Balíček neprošel kontrolou.');
  }
  s.appendChild(o);
  $('prehledPocet').textContent = '(' + kres.length + ')';
  $('prehled').innerHTML = kres.map((x, i) => '<button type="button" class="symtl' + (x.vymena ? ' vymena' : '') + '" data-vymen="' + i + '" aria-label="' +
    esc(T('Vyměnit symbol {s}', { s: x.popis })) + '">' + nahledSymbolu(x) + '<span class="kolik">' + bal.pouziti[i] + '×</span></button>').join('');
  $('nepouziteObal').hidden = !nepouzite.length;
  if (nepouzite.length) {
    $('nepouziteText').textContent = T({ one: 'Menší balíček nevyužije {n} symbol z {m}. Nepoužije se', few: 'Menší balíček nevyužije {n} symboly z {m}. Nepoužijí se', other: 'Menší balíček nevyužije {n} symbolů z {m}. Nepoužijí se' }, { n: nepouzite.length, m: bal.plnych }) + ':';
    $('nepouzite').innerHTML = nepouzite.map(x => '<span class="symtl nepouzity" title="' + esc(x.popis) + '">' + nahledSymbolu(x) + '</span>').join('');
  }
  $('karty').innerHTML = bal.karty.map((karta, i) => '<button type="button" class="karta-tl" data-karta="' + i + '" aria-label="' + esc(T('Karta {n} – zvětšit', { n: i + 1 })) + '">' +
    svgKarta(karta) + '<span aria-hidden="true">' + (i + 1) + '</span></button>').join('');
}

/* Listy v pořadí tisku: líc (a hned za ním rub), nakonec pravidla. */
function sestavListy() {
  const L = P.rozvrhListu(stav), listy = [];
  if (!L.naList) return { L, listy };
  for (let i = 0; i < bal.karty.length; i += L.naList) {
    const karty = [];
    for (let j = i; j < Math.min(bal.karty.length, i + L.naList); j++) karty.push(j);
    listy.push({ typ: 'lic', karty });
    if (stav.rub) listy.push({ typ: 'rub', karty });
  }
  if (stav.pravidla) listy.push({ typ: 'pravidla' });
  return { L, listy };
}
function svgList(list, L) {
  const m = stav.prumer / 200, mista = list.typ === 'rub' ? P.zrcadlo(L.mista, L.sirka) : L.mista;
  const cara = stav.obrys === 'zadny' ? 'stroke="none"' : 'stroke="#555" stroke-width="' + n3(0.25 / m) + '"' + (stav.obrys === 'carkovany' ? ' stroke-dasharray="' + n3(2 / m) + ' ' + n3(1.5 / m) + '"' : '');
  let h = '<svg class="list" viewBox="0 0 ' + L.sirka + ' ' + L.vyska + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(list.popis) + '"><rect width="' + L.sirka + '" height="' + L.vyska + '" fill="#fff"/>';
  list.karty.forEach((ki, j) => {
    const p = mista[j];
    h += '<g class="tk" transform="translate(' + n3(p.x) + ' ' + n3(p.y) + ') scale(' + n3(m) + ')">' +
      (list.typ === 'rub' ? svgRub() + tvarKarty('fill="none" ' + cara) : tvarKarty('fill="#fff" ' + cara) + svgSymboly(bal.karty[ki])) + '</g>';
  });
  return h + '</svg>';
}
function vykresliListy() {
  zastarale.tisk = false;
  const { L, listy } = sestavListy(), el = $('listy');
  $('stylStrana').textContent = '@page{size:' + L.sirka + 'mm ' + L.vyska + 'mm;margin:0}@media print{.list{width:' + L.sirka + 'mm!important;height:' + L.vyska + 'mm!important}}';
  $('souhrnTisk').textContent = L.naList ? popisTisku(L) : $('infoTisk').textContent;
  document.querySelectorAll('#rezTisk [data-prikaz]').forEach(b => { b.disabled = !L.naList; });
  if (stav.rub) obnovRubSvg();
  let lic = 0;
  el.innerHTML = listy.map((list, i) => {
    if (list.typ === 'lic') lic++;
    list.popis = list.typ === 'pravidla' ? T('Strana {n}: pravidla', { n: i + 1 }) : list.typ === 'rub' ? T('Strana {n}: rub listu {l}', { n: i + 1, l: lic }) : T('Strana {n}: list {l}', { n: i + 1, l: lic });
    const telo = list.typ === 'pravidla'
      ? '<section class="list pravidla" style="aspect-ratio:' + L.sirka + '/' + L.vyska + '">' + htmlPravidla() + '</section>'
      : svgList(list, L);
    return '<div class="list-obal">' + telo + '<span>' + esc(list.popis) + '</span></div>';
  }).join('');
  return listy.length;
}

/* ---------- výstupy ---------- */
const UI = {};
function stahni(blob, nazev) {
  UI.stazeno = { nazev, velikost: blob.size, typ: blob.type };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nazev;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function tisk() {
  if (!P.rozvrhListu(stav).naList) { Dialog.chyba($('infoTisk').textContent); return; }
  vykresliListy();
  window.print();
}
addEventListener('beforeprint', () => { if (pripraveno && zastarale.tisk) vykresliListy(); });

function platnoKarty(i, px) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  kresliKartu(c.getContext('2d'), bal.karty[i], px / 2, px / 2, px / 2 * (100 / 103), true);
  return c;
}
function pngKarty(i) {
  return new Promise(ok => platnoKarty(i, 1200).toBlob(b => { stahni(b, 'karta-' + String(i + 1).padStart(2, '0') + '.png'); ok(b); }, 'image/png'));
}

let jspdfSlib = null;
function nactiJspdf() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  if (jspdfSlib) return jspdfSlib;
  jspdfSlib = new Promise((ok, ne) => {
    const s = document.createElement('script');
    s.src = 'lib/jspdf.umd.min.js';
    s.onload = () => ok(window.jspdf); s.onerror = () => { jspdfSlib = null; ne(new Error('jsPDF')); };
    document.head.appendChild(s);
  });
  return jspdfSlib;
}
let pdfBezi = false;
async function ulozPdf() {
  if (pdfBezi) return;
  const { L, listy } = sestavListy();
  if (!L.naList) { Dialog.chyba($('infoTisk').textContent); return; }
  pdfBezi = true;
  Dialog.info(T('Připravuji PDF…'));
  try {
    const lib = await nactiJspdf();
    const orient = L.naSirku ? 'landscape' : 'portrait', d = stav.prumer;
    const doc = new lib.jsPDF({ unit: 'mm', format: [L.sirka, L.vyska], orientation: orient, compress: true });
    const px = Math.max(400, Math.min(1400, Math.round(d / 25.4 * 300)));
    const c = document.createElement('canvas'), ctx = c.getContext('2d');
    c.width = c.height = px;
    let rubData = null;
    const obrys = (x, y) => {
      if (stav.obrys === 'zadny') return;
      doc.setDrawColor(85); doc.setLineWidth(0.25);
      doc.setLineDashPattern(stav.obrys === 'carkovany' ? [2, 1.5] : [], 0);
      if (stav.tvar === 'ctverec') doc.roundedRect(x - d / 2, y - d / 2, d, d, d * 0.04, d * 0.04, 'S'); else doc.circle(x, y, d / 2, 'S');
    };
    for (let i = 0; i < listy.length; i++) {
      const list = listy[i];
      if (i) doc.addPage([L.sirka, L.vyska], orient);
      if (list.typ === 'pravidla') {
        const k = 150 / 25.4, pc = document.createElement('canvas');
        pc.width = Math.round(L.sirka * k); pc.height = Math.round(L.vyska * k);
        kresliPravidla(pc.getContext('2d'), pc.width, pc.height, k);
        doc.addImage(pc.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, L.sirka, L.vyska, undefined, 'FAST');
        continue;
      }
      const mista = list.typ === 'rub' ? P.zrcadlo(L.mista, L.sirka) : L.mista;
      list.karty.forEach((ki, j) => {
        const p = mista[j];
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, px, px);
        if (list.typ === 'rub') {
          if (!rubData) { kresliRub(ctx, px / 2, px / 2, px / 2); rubData = c.toDataURL('image/jpeg', 0.92); }
          doc.addImage(rubData, 'JPEG', p.x - d / 2, p.y - d / 2, d, d, 'rub', 'FAST');
        } else {
          kresliKartu(ctx, bal.karty[ki], px / 2, px / 2, px / 2, false);
          doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', p.x - d / 2, p.y - d / 2, d, d, undefined, 'FAST');
        }
        obrys(p.x, p.y);
      });
      await new Promise(r => setTimeout(r, 0));
    }
    const blob = doc.output('blob');
    UI.pdfStran = doc.getNumberOfPages();
    stahni(blob, 'karty-na-postreh.pdf');
  } catch (e) {
    Dialog.chyba(T('PDF se nepodařilo vytvořit.'));
    UI.pdfChyba = String(e && e.message || e);
  } finally { pdfBezi = false; }
}

/* ---------- okna ---------- */
let kartaI = 0;
function ukazKartu(i) {
  kartaI = (i + bal.karty.length) % bal.karty.length;
  $('dlgKartaNadpis').textContent = T('Karta {n} z {k}', { n: kartaI + 1, k: bal.karty.length });
  $('dlgKartaObsah').innerHTML = svgKarta(bal.karty[kartaI], { popis: T('Karta {n} z {k}', { n: kartaI + 1, k: bal.karty.length }) });
  if (!$('dlgKarta').open) $('dlgKarta').showModal();
}

let vymI = -1;
function vykresliVymEmoji() {
  const pouzite = new Set(sym.symboly.map(P.klicSymbolu));
  const volne = P.SADY[$('vymSada').value].emoji.filter(e => !pouzite.has('emoji:' + e));
  $('vymEmoji').innerHTML = volne.length
    ? volne.map(e => '<button type="button" class="symtl" data-vym-emoji="' + esc(e) + '" aria-label="' + esc(e) + '"><span class="nahled-sym em">' + esc(e) + '</span></button>').join('')
    : '<span class="napoveda">' + esc(T('Celá sada už v balíčku je.')) + '</span>';
}
function otevriVymenu(i) {
  vymI = i;
  const k = kres[i];
  $('vymTed').innerHTML = nahledSymbolu(k);
  $('vymPopis').textContent = T('Symbol č. {n}.', { n: i + 1 }) + ' ' + T({ one: 'Je na {n} kartě.', few: 'Je na {n} kartách.', other: 'Je na {n} kartách.' }, { n: bal.pouziti[i] });
  $('vymText').value = k.typ === 'text' ? k.h : '';
  const pouzite = new Set(sym.symboly.map(P.klicSymbolu));
  const volneObr = obrazky.filter(o => !pouzite.has('obr:' + o.id));
  $('vymObrObal').hidden = !volneObr.length;
  $('vymObr').innerHTML = volneObr.map(o => '<button type="button" class="symtl" data-vym-obr="' + o.id + '" aria-label="' + esc(T('obrázek {nazev}', { nazev: o.nazev })) + '"><span class="nahled-sym"><img src="' + o.url + '" alt=""></span></button>').join('');
  $('vymSada').value = stav.sada;
  vykresliVymEmoji();
  $('vymPuvodni').disabled = !(i in stav.vymeny);
  $('dlgVymena').showModal();
}
function pouzijVymenu(s) {
  const klic = P.klicSymbolu(s);
  if (sym.symboly.some((x, j) => j !== vymI && P.klicSymbolu(x) === klic)) { Dialog.chyba(T('Tento symbol už v balíčku je – každý smí být jen jednou.')); return; }
  stav.vymeny[vymI] = s;
  $('dlgVymena').close();
  obnov();
}

/* ---------- hra ---------- */
const hra = { bezi: false, konec: false, klic: '', dvojice: null, spolecny: -1, hotovo: 0, chyby: 0, start: 0, cas: 0, zamek: false, casovac: 0, casZamku: 0 };
let rekord = null, rekordKlic = '';
const PAUZA_PO_CHYBE = 1000;
const fmtCas = s => T('{n} s', { n: cis(s, 1) });

function hraOvladani() {
  document.querySelectorAll('[data-hra]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hra === stav.hraRezim)));
  $('hraDvojicObal').hidden = stav.hraRezim !== 'cas';
  $('hraRekord').hidden = stav.hraRezim !== 'cas';
  $('hraStart').textContent = hra.bezi ? '■ ' + T('Konec') : '▶ ' + (hra.konec ? T('Hrát znovu') : T('Hrát'));
  const klic = KLIC_REKORD + '_' + bal.naKarte + '_' + stav.hraDvojic;
  if (klic !== rekordKlic) {
    rekordKlic = klic;
    rekord = Rekord.sleduj(klic, { vyssiLepsi: false, format: fmtCas, popisek: T('Nejlepší čas') });
    rekord.prvek($('hraRekord'));
  }
  hraStavRadek();
}
function hraStavRadek() {
  const cas = hra.bezi ? (performance.now() - hra.start) / 1000 : hra.cas;
  if (!hra.bezi && !hra.konec) { $('hraPostup').textContent = ''; $('hraCas').textContent = ''; $('hraChyby').textContent = ''; return; }
  $('hraPostup').textContent = stav.hraRezim === 'cas'
    ? T('Dvojice {a} z {b}', { a: Math.min(hra.hotovo + (hra.bezi ? 1 : 0), hra.cil), b: hra.cil })
    : T('Nalezeno: {n}', { n: hra.hotovo });
  $('hraCas').textContent = T('Čas: {t}', { t: fmtCas(cas) });
  $('hraChyby').textContent = T('Chyby: {n}', { n: hra.chyby });
}
function hraZprava(text, trida) { const z = $('hraZprava'); z.textContent = text; z.className = 'hra-zprava' + (trida ? ' ' + trida : ''); }
function hraVykresli(fokus) {
  const el = $('hraKarty');
  $('hraPrazdno').hidden = !!hra.dvojice;
  el.innerHTML = hra.dvojice ? hra.dvojice.map((ki, j) => svgKarta(bal.karty[ki], { hra: true, popis: j ? T('Druhá karta') : T('První karta'), nalezeny: hra.konec ? hra.spolecny : -1 })).join('') : '';
  if (fokus) { const prvni = el.querySelector('.sym'); if (prvni) prvni.focus(); }
}
function hraDalsi(fokus) {
  const n = bal.karty.length, minula = hra.dvojice || [];
  let a, b, pokus = 0;
  do { a = Math.floor(Math.random() * n); b = Math.floor(Math.random() * n); pokus++; }
  while (a === b || (pokus < 30 && n > 3 && (minula.indexOf(a) >= 0 || minula.indexOf(b) >= 0)));
  hra.dvojice = [a, b];
  hra.spolecny = P.spolecne(bal.karty[a].symboly, bal.karty[b].symboly)[0];
  hraVykresli(fokus);
}
function hraZrus() {
  clearInterval(hra.casovac); clearTimeout(hra.casZamku);
  Object.assign(hra, { bezi: false, konec: false, dvojice: null, spolecny: -1, hotovo: 0, chyby: 0, cas: 0, zamek: false });
  hra.klic = balKlic + '|' + JSON.stringify(sym.symboly) + stav.obrKruh + stav.barevny;
  $('hraKarty').classList.remove('zamek');
  hraZprava('');
  hraVykresli(false);
}
function hraStart() {
  hraZrus();
  hra.bezi = true; hra.cil = stav.hraDvojic; hra.start = performance.now();
  hraDalsi(false);
  hra.casovac = setInterval(hraStavRadek, 100);
  hraZprava(T('Najdi symbol, který je na obou kartách.'));
  hraOvladani();
}
function hraKonec(dohrano) {
  clearInterval(hra.casovac); clearTimeout(hra.casZamku);
  hra.cas = (performance.now() - hra.start) / 1000;
  hra.bezi = false; hra.konec = true; hra.zamek = false;
  $('hraKarty').classList.remove('zamek');
  if (stav.hraRezim === 'cas' && dohrano) {
    const novy = rekord.zapis(Math.round(hra.cas * 10) / 10);
    hraZprava(T('Hotovo! Dvojic: {n}, čas {t}, chyb: {ch}.', { n: hra.hotovo, t: fmtCas(hra.cas), ch: hra.chyby }) + (novy ? ' ' + T('To je nový rekord!') : ''), 'ok');
  } else if (hra.hotovo) {
    hraZprava(T('Konec. Nalezeno dvojic: {n}, průměrně {t} na dvojici, chyb: {ch}.', { n: hra.hotovo, t: fmtCas(hra.cas / hra.hotovo), ch: hra.chyby }));
  } else hraZprava(T('Konec hry.'));
  hraVykresli(false);
  hraOvladani();
}
function hraKlik(s, zKlavesnice) {
  if (!hra.bezi || hra.zamek) return;
  if (s === hra.spolecny) {
    hra.hotovo++;
    if (stav.hraRezim === 'cas' && hra.hotovo >= hra.cil) { hraKonec(true); return; }
    hraZprava('✔ ' + T('Správně!'), 'ok');
    hraDalsi(zKlavesnice);
    hraStavRadek();
  } else {
    hra.chyby++; hra.zamek = true;
    $('hraKarty').classList.add('zamek');
    hraZprava('✖ ' + T('To není společný symbol – chvilku počkej.'), 'spatne');
    hraStavRadek();
    hra.casZamku = setTimeout(() => { hra.zamek = false; $('hraKarty').classList.remove('zamek'); if (hra.bezi) hraZprava(T('Najdi symbol, který je na obou kartách.')); }, PAUZA_PO_CHYBE);
  }
}

/* ---------- příkazy a události ---------- */
function prepniRezim(r) {
  if (stav.rezim === 'hra' && r !== 'hra' && hra.bezi) hraKonec(false);
  stav.rezim = r;
  if (r === 'tisk') $('sekTisk').open = true;
  doFormulare();
  if (r === 'karty' && zastarale.karty) vykresliKarty();
  if (r === 'tisk' && zastarale.tisk) vykresliListy();
  hraOvladani();
  uloz();
}
const PRIKAZY = {
  zamichat: () => { stav.seminko = Math.random().toString(36).slice(2, 8); $('seminko').value = stav.seminko; obnov(); },
  vychozi: async () => {
    if (!await Dialog.potvrd(T('Vrátit všechna nastavení na výchozí? Vlastní obrázky zůstanou.'))) return;
    const rezim = stav.rezim; stav = P.vychozi(); stav.rezim = rezim;
    document.activeElement && document.activeElement.blur();
    obnov();
  },
  vratVymeny: () => {
    if (!Object.keys(stav.vymeny).length) { Dialog.info(T('Žádný symbol není ručně vyměněný.')); return; }
    stav.vymeny = {}; obnov();
  },
  tisk, pdf: ulozPdf,
  pngKarty: () => { prepniRezim('karty'); ukazKartu(0); },
  smazObrazky,
  napoveda: () => $('dlgNapoveda').showModal(),
};

function zavriNabidky() {
  document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
  document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
  e.stopPropagation();
  const n = $(b.dataset.nabidka), bylo = !n.hidden;
  zavriNabidky();
  if (bylo) return;
  n.hidden = false; b.setAttribute('aria-expanded', 'true');
  const r = b.getBoundingClientRect();
  n.style.top = (r.bottom + 4) + 'px';
  n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
}));

document.addEventListener('click', e => {
  const c = e.target;
  const zav = c.closest('[data-zavri]');
  if (zav) { zav.closest('dialog').close(); return; }
  const rez = c.closest('[data-rezim]');
  if (rez) { zavriNabidky(); prepniRezim(rez.dataset.rezim); return; }
  const pr = c.closest('[data-prikaz]');
  if (pr && !pr.disabled) { e.preventDefault(); zavriNabidky(); const f = PRIKAZY[pr.dataset.prikaz]; if (f) f(); return; }
  if (!c.closest('.nabidka')) zavriNabidky();
  const so = c.closest('[data-smaz-obr]');
  if (so) { e.preventDefault(); smazObrazek(Number(so.dataset.smazObr)); return; }
  const vy = c.closest('[data-vymen]');
  if (vy) { otevriVymenu(Number(vy.dataset.vymen)); return; }
  const ka = c.closest('[data-karta]');
  if (ka) { ukazKartu(Number(ka.dataset.karta)); return; }
  const ve = c.closest('[data-vym-emoji]');
  if (ve) { pouzijVymenu({ typ: 'emoji', h: ve.dataset.vymEmoji }); return; }
  const vo = c.closest('[data-vym-obr]');
  if (vo) { pouzijVymenu({ typ: 'obr', h: Number(vo.dataset.vymObr) }); return; }
  const hr = c.closest('[data-hra]');
  if (hr) { if (hra.bezi) hraKonec(false); stav.hraRezim = hr.dataset.hra; hraZrus(); hraOvladani(); uloz(); return; }
  const s = c.closest('#hraKarty .sym');
  if (s) hraKlik(Number(s.dataset.s), false);
});
$('hraKarty').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const s = e.target.closest('.sym');
  if (!s) return;
  e.preventDefault();
  hraKlik(Number(s.dataset.s), true);
});
$('hraStart').addEventListener('click', () => { if (hra.bezi) hraKonec(false); else hraStart(); });
$('kartaPred').addEventListener('click', () => ukazKartu(kartaI - 1));
$('kartaDalsi').addEventListener('click', () => ukazKartu(kartaI + 1));
$('kartaPng').addEventListener('click', () => pngKarty(kartaI));
$('dlgKarta').addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') ukazKartu(kartaI - 1);
  if (e.key === 'ArrowRight') ukazKartu(kartaI + 1);
});
$('vymSada').addEventListener('change', vykresliVymEmoji);
function vymenaTextem() {
  const t = $('vymText').value.replace(/\s+/g, ' ').trim().slice(0, P.MAX_TEXT);
  if (!t) { Dialog.chyba(T('Napište text, který má symbol nahradit.')); return; }
  pouzijVymenu({ typ: 'text', h: t });
}
$('vymTextOk').addEventListener('click', vymenaTextem);
$('vymText').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); vymenaTextem(); } });
$('vymPuvodni').addEventListener('click', () => { delete stav.vymeny[vymI]; $('dlgVymena').close(); obnov(); });

// formulář
function zFormulare(el) {
  const k = el.dataset.s;
  let h = el.type === 'checkbox' ? el.checked : el.value;
  if ('cislo' in el.dataset) { h = Number(String(h).replace(',', '.')); if (!Number.isFinite(h) || el.value === '') return false; }
  if (k === 'seminko' && !h) return false;
  if (stav[k] === h) return false;
  stav[k] = h;
  if (k === 'naKarte') stav.pocetKaret = 0;
  if (k === 'zdroj' || k === 'sada' || k === 'naKarte') stav.vymeny = {};
  return true;
}
function zmena(el) {
  if (el.id === 'pocetKaret') {
    const n = Math.round(Number(el.value));
    if (!Number.isFinite(n) || el.value === '' || n < 2) return;
    const novy = n >= bal.plnych ? 0 : n;
    if (novy !== stav.pocetKaret) { stav.pocetKaret = novy; obnov(); }
    return;
  }
  if (!el.dataset || !el.dataset.s) return;
  if (el.dataset.s === 'hraDvojic' && hra.bezi) hraKonec(false);
  if (zFormulare(el)) obnov();
}
document.addEventListener('input', e => zmena(e.target));
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'soubory') { const f = Array.from(el.files); el.value = ''; if (f.length) pridejObrazky(f); return; }
  if (el.id === 'ukazka') {
    const pre = el.value && document.querySelector('#ukazkySlov [data-ukazka="' + el.value + '"]');
    el.value = '';
    if (!pre) return;
    stav.slova = pre.textContent.trim();
    const pocet = P.radkySlov(stav.slova).length;
    // ukázky mají 13 slov = přesně balíček se 4 symboly na kartě
    const naKarte = P.NA_KARTE.find(n => (n - 1) * (n - 1) + n >= pocet) || stav.naKarte;
    if (naKarte !== stav.naKarte) { stav.naKarte = naKarte; stav.pocetKaret = 0; }
    stav.vymeny = {};
    obnov();
    Dialog.info(T('Vloženo slov: {n}. Symbolů na kartě: {s}.', { n: pocet, s: stav.naKarte }));
    return;
  }
  zmena(el);
  srovnejPole(el);
});
// po dokončení úprav srovnat zobrazenou hodnotu se stavem (meze, prázdné pole)
function srovnejPole(el) {
  if (el.id === 'pocetKaret') el.value = bal.karty.length;
  else if (el.dataset && el.dataset.s && el.type !== 'checkbox' && el.tagName !== 'SELECT') el.value = String(stav[el.dataset.s]);
}
document.addEventListener('focusout', e => srovnejPole(e.target));

// přetažení obrázků
const zona = $('zona');
['dragenter', 'dragover'].forEach(u => zona.addEventListener(u, e => { e.preventDefault(); zona.classList.add('nad'); }));
['dragleave', 'drop'].forEach(u => zona.addEventListener(u, e => { e.preventDefault(); zona.classList.remove('nad'); }));
zona.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) pridejObrazky(e.dataTransfer.files); });

addEventListener('resize', zavriNabidky);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') zavriNabidky();
  if (e.key === 'F1') { e.preventDefault(); PRIKAZY.napoveda(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); tisk(); }
});

/* ---------- start ---------- */
function naplnVolby() {
  $('naKarte').innerHTML = P.NA_KARTE.map(n => '<option value="' + n + '">' + esc(T('{n} (balíček {k} karet)', { n, k: (n - 1) * (n - 1) + n })) + '</option>').join('');
  const sady = Object.keys(P.SADY).map(k => '<option value="' + k + '">' + esc(T(P.SADY[k].nazev)) + '</option>').join('');
  $('sada').innerHTML = sady; $('vymSada').innerHTML = sady;
  // nápověda v poli slov: pole <textarea> překladové jádro přeskakuje, proto přes T()
  $('slova').placeholder = [T('pes'), T('kočka'), T('dům')].join('\n');
}
function start() {
  if (pripraveno) return;
  pripraveno = true; UI.pripraveno = true;
  obnov();
}
nactiStav();
naplnVolby();
// na telefonu je nastavení nad kartami – ať k nim není daleko, zůstane otevřená jen první sekce
if (innerWidth <= 820) $('sekSymboly').open = false;
prepocitej();
doFormulare();
// obrázky se čtou z IndexedDB; kdyby úložiště neodpovídalo, stránka se rozběhne bez nich
nactiObrazky().catch(() => {}).then(() => { if (pripraveno) obnov(); else start(); });
setTimeout(start, 1500);

Object.assign(UI, {
  stav: () => stav, balicek: () => bal, symboly: () => sym.symboly, overeni: () => overeni, obrazky: () => obrazky.map(o => ({ id: o.id, nazev: o.nazev, w: o.w, h: o.h })),
  nastav: zmeny => { Object.assign(stav, zmeny); obnov(); }, rezim: prepniRezim, prikaz: n => PRIKAZY[n](),
  pridejObrazky, smazObrazek, pngKarty, ulozPdf, ukazKartu, otevriVymenu, listy: () => sestavListy(),
  hra: () => ({ bezi: hra.bezi, konec: hra.konec, dvojice: hra.dvojice, spolecny: hra.spolecny, hotovo: hra.hotovo, chyby: hra.chyby, zamek: hra.zamek, cas: hra.cas }),
  ulozHned,
});
window.POSTREH_UI = UI;
})();
