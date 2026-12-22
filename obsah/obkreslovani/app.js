/* Obkreslování kamerou – rozhraní stránky.
   Výpočty: jadro.js (OBKRESLOVANI), úložiště: projekty.js (ObkresProjekty), snímky a časosběr: zaznam.js (ObkresZaznam).

   Model polohy: předloha má čtyři rohy `rohyRef` (celý obrázek bez ořezu) v referenčním prostoru.
   Bez kalibrace je referenční prostor = pixely scény. Po kalibraci papíru = milimetry papíru
   a na obrazovku se promítají homografií papíru (Rm). Gesta se proto počítají v referenčním
   prostoru – po kalibraci se předloha posouvá a zvětšuje „po papíře“, ne po displeji. */
(() => {
'use strict';
const J = window.OBKRESLOVANI, P = window.ObkresProjekty, Z = window.ObkresZaznam;
const $ = id => document.getElementById(id);
const scena = $('scena'), video = $('video'), platno = $('predloha'), uvod = $('uvod');
const uchytyObr = [...document.querySelectorAll('.roh.obr')], uchytyPap = [...document.querySelectorAll('.roh.papir')];
const uchytyZmeny = [...document.querySelectorAll('.roh.zmena')], uchytOtoceni = document.querySelector('.roh.otoceni');
const KLIC = 'webapp_obkreslovani';
const MAX_ROZMER = Math.min(2000, Math.max(screen.width, screen.height) * (devicePixelRatio || 1) * 1.2 | 0) || 1600;
const BARVY = ['#ff2a2a', '#00c8ff', '#22dd55', '#ffd400', '#ff3df2', '#111111', '#ffffff'];
const JEDNOTKOVY = J.obdelnik(1, 1);
const ROZLISENI = { 720: [1280, 720], 1080: [1920, 1080], 2160: [3840, 2160] };
const CAROVE = ['obrys', 'cary', 'zony'];
const KLICE_PROJEKTU = ['pruhlednost', 'rezim', 'kontrast', 'jas', 'negativ', 'prahHran', 'vyhlazeni', 'drobnosti', 'prahCary', 'tloustka',
  'urovne', 'obrysyZon', 'barva', 'invert', 'zrcH', 'zrcV', 'mrizkaS', 'mrizkaR', 'osy', 'okraje', 'popisky', 'orez',
  'pruhZap', 'pruhBarva', 'pruhPrah', 'format', 'orientace', 'vlastni', 'okrajMm'];
const DELENI = [2, 3, 4, 5, 6, 8, 10, 12, 16];

// ---------- nastavení ----------
const VYCHOZI = {
  pruhlednost: 50, rezim: 'original', kontrast: 0, jas: 0, negativ: false, prahHran: 60, vyhlazeni: 1.4, drobnosti: 15, prahCary: 128, tloustka: 1,
  urovne: 4, obrysyZon: true, barva: '#ff2a2a', invert: false, zrcH: false, zrcV: false, mrizkaS: 0, mrizkaR: 0, osy: false, okraje: false,
  popisky: true, ztmavit: true, uchyty: true, pruhZap: false, pruhBarva: '#ffffff', pruhPrah: 8,
  orez: { l: 0, t: 0, r: 0, b: 0 },
  zrcKamera: false, rozliseni: '1080', pozadi: 'seda', drzet: true, ovladac: true, zamceno: false, kameraId: '',
  format: 'A4', orientace: 'vyska', vlastni: { w: 210, h: 297 }, okrajMm: 10,
  papirOkraj: true, pravitko: false, cmMrizka: false, hlidat: true, dorovnavat: false,
  interval: 5, umisteni: null, pole: null, projektId: null, projektNazev: ''
};
let nast = JSON.parse(JSON.stringify(VYCHOZI));
try { Object.assign(nast, JSON.parse(localStorage.getItem(KLIC) || '{}')); } catch (e) { /* poškozené – výchozí */ }
nast.orez = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, nast.orez);
nast.vlastni = Object.assign({ w: 210, h: 297 }, nast.vlastni);
/** Starší uložení: `mrizka` = počet čtverců podél delší strany → teď stejné dělení N × N. */
function prevedStare(n) {
  if (n.mrizka != null) { if (n.mrizkaS == null) n.mrizkaS = n.mrizkaR = +n.mrizka || 0; delete n.mrizka; }
  delete n.prahObrys;
  return n;
}
prevedStare(nast);
// uložené umístění si vzít hned – než ho první uloz() při startu přepíše (předloha se načítá z IndexedDB později)
const ulozeneUmisteni = nast.umisteni, ulozenaPoloha = nast.poloha;
let startHotov = false;
// do 2. 12. 2026 bylo výchozí pozadí bez kamery bílé – teď tmavě šedé (bílé zůstává jako prosvětlovací deska)
if (!nast.pozadiV2) { if (nast.pozadi === 'bila') nast.pozadi = 'seda'; nast.pozadiV2 = true; }
const maMrizku = () => nast.mrizkaS > 0 && nast.mrizkaR > 0;

// ---------- stav ----------
let W = scena.clientWidth || 1, H = scena.clientHeight || 1;
let obr = null, blobPredlohy = null;
let cw = 1, ch = 1;                  // rozměr zpracovaného (oříznutého) plátna
let rohyRef = null;                  // rohy celé předlohy v referenčním prostoru
let papir = null;                    // {rohy: 4 body scény} – kalibrovaný papír
let Rm = null, RmInv = null;         // mm papíru ↔ scéna
let kalibrace = false, prvniKalibrace = false;
let perspektiva = false, skryto = false, blik = false, cisty = false, pipeta = false;
let poleRezim = false, pole = nast.pole || { i: 0, j: 0 };
let projektId = nast.projektId || null, projektNazev = nast.projektNazev || '';
const historie = [], budoucnost = [];

let casUlozeni = 0;
const zaokr = r => r && r.map(p => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) }));
let ulozeniVypnuto = false;   // po „Výchozí nastavení“ už nic nezapisovat
function ulozHned() {
  clearTimeout(casUlozeni);
  if (ulozeniVypnuto || !startHotov) return;
  nast.umisteni = { W, H, rohyRef: zaokr(rohyRef), papir: papir ? { rohy: zaokr(papir.rohy) } : null };
  nast.pole = pole; nast.projektId = projektId; nast.projektNazev = projektNazev;
  delete nast.poloha;
  try { localStorage.setItem(KLIC, JSON.stringify(nast)); } catch (e) { /* plné úložiště */ }
}
function uloz() {
  clearTimeout(casUlozeni);
  if (ulozeniVypnuto || !startHotov) return;
  casUlozeni = setTimeout(ulozHned, 300);
}

// ---------- drobnosti ----------
let casZpravy = 0;
function zprava(text, ms = 2400) {
  const z = $('zprava'); z.textContent = text; z.classList.add('zobraz');
  clearTimeout(casZpravy); casZpravy = setTimeout(() => z.classList.remove('zobraz'), ms);
}
const chyba = text => window.Dialog ? Dialog.chyba(text) : zprava(text, 5000);
const f1 = v => v.toFixed(1);
const bod = e => { const r = scena.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

// ---------- papír a referenční prostor ----------
function rozmerPapiru() {
  let [w, h] = nast.format === 'vlastni' ? [+nast.vlastni.w || 210, +nast.vlastni.h || 297] : (J.FORMATY[nast.format] || J.FORMATY.A4);
  if ((nast.orientace === 'sirka') !== (w > h) && w !== h) [w, h] = [h, w];
  return { w, h };
}
const nazevFormatu = () => { const { w, h } = rozmerPapiru(); return (nast.format === 'vlastni' ? '' : nast.format + ' ') + Math.round(w) + ' × ' + Math.round(h) + ' mm'; };
function obnovR() {
  if (papir) {
    const { w, h } = rozmerPapiru();
    Rm = J.homografie(J.obdelnik(w, h), papir.rohy);
    RmInv = J.homografie(papir.rohy, J.obdelnik(w, h));
    if (!Rm || !RmInv) { papir = null; Rm = RmInv = null; }
  } else Rm = RmInv = null;
}
const naScenu = q => (Rm ? J.promitni(Rm, q) : q);
const naRef = p => (RmInv ? J.promitni(RmInv, p) : p);
/**
 * Změna papíru (body, formát, orientace). Při první kalibraci předloha drží své současné místo
 * na displeji (vezme se těsně před změnou – i po posunu či zvětšení předlohy během kalibrace),
 * jinak drží milimetry a jde s papírem.
 */
function zmenPapir(zmena) {
  const naDispleji = prvniKalibrace && rohyRef ? rohyRef.map(naScenu) : null;
  zmena();
  obnovR();
  if (naDispleji && papir) rohyRef = naDispleji.map(naRef);
}
function orezRohy() {
  const o = nast.orez, l = o.l / 100, t = o.t / 100, r = 1 - o.r / 100, b = 1 - o.b / 100;
  return [{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }];
}
function zobrazeneRef() {
  const Hf = J.homografie(JEDNOTKOVY, rohyRef);
  return orezRohy().map(p => J.promitni(Hf, p));
}
function nastavZobrazeneRef(nove) {
  const Hf = J.homografie(orezRohy(), nove);
  if (!Hf) return false;
  const r = JEDNOTKOVY.map(p => J.promitni(Hf, p));
  if (!J.jeKonvexni(r) || r.some(p => !isFinite(p.x) || !isFinite(p.y))) return false;
  rohyRef = r; return true;
}
const zobrazeneScena = () => zobrazeneRef().map(naScenu);

function zmenRef(fn) {
  if (!rohyRef) return false;
  const n = rohyRef.map(fn);
  if (!J.jeKonvexni(n)) return false;
  rohyRef = n; vykresli(); uloz(); return true;
}
function stredZobrazene() { return J.teziste(zobrazeneRef()); }
/** Posun předlohy o (dx, dy) px obrazovky – v referenčním prostoru u středu předlohy. */
function posunVScene(dx, dy) {
  if (!rohyRef) return;
  const c = J.teziste(zobrazeneScena()), a = naRef(c), b = naRef({ x: c.x + dx, y: c.y + dy });
  zmenRef(p => ({ x: p.x + b.x - a.x, y: p.y + b.y - a.y }));
}
/** Celý obraz scény se změnil (velikost, rozlišení kamery, posun telefonu) – přepočítat body scény. */
/**
 * Body scény uložené při jiné velikosti scény (W1 × H1) → teď. Jen posun podle středu, bez měřítka:
 * velikost scény při startu chvíli „skáče“ (lišta, písma) a přeškálování tam a zpět by kalibraci zmenšovalo.
 */
function keStredu(r, W1, H1) {
  if (!(W1 > 0 && H1 > 0)) return r;
  return r.map(p => ({ x: p.x + (W - W1) / 2, y: p.y + (H - H1) / 2 }));
}
function prepocetObrazovky(fn) {
  // afinní posun scény: papír i předloha v mm se posunou stejně (fn ∘ homografie)
  if (papir) { papir.rohy = papir.rohy.map(fn); obnovR(); }
  else if (rohyRef) rohyRef = rohyRef.map(fn);
  // i uložené kroky Zpět/Znovu jsou v bodech scény – přepočítat, ať po Ctrl+Z nic neskočí
  const prepocti = t => { const o = JSON.parse(t); if (o.papir) o.papir.rohy = o.papir.rohy.map(fn); else if (o.rohyRef) o.rohyRef = o.rohyRef.map(fn); return JSON.stringify(o); };
  for (const sez of [historie, budoucnost]) for (let i = 0; i < sez.length; i++) sez[i] = prepocti(sez[i]);
  vykresli(); uloz();
}

// ---------- zpět / znovu ----------
const snap = () => JSON.stringify({ rohyRef, papir, format: nast.format, orientace: nast.orientace, vlastni: nast.vlastni });
function zapamatuj(stav) {
  historie.push(stav || snap()); if (historie.length > 100) historie.shift();
  budoucnost.length = 0; obnovHistorii();
}
let cekajiciSnap = null;   // stav před gestem – do historie až při prvním skutečném pohybu
function obnovStav(s) {
  const o = JSON.parse(s);
  rohyRef = o.rohyRef; papir = o.papir;
  if (o.format) { nast.format = o.format; nast.orientace = o.orientace; nast.vlastni = o.vlastni || nast.vlastni; }
  // Zpět až před začátek kalibrace: papír zmizel → kalibrace končí
  if (kalibrace && !papir) { kalibrace = false; prvniKalibrace = false; if (!$('panelPapir').hidden) prepniPanel('panelPapir', false); }
  obnovR(); vykresli(); obnovPapirUI(); uloz();
}
function zpet() { if (!historie.length) return; budoucnost.push(snap()); obnovStav(historie.pop()); obnovHistorii(); }
function znovu() { if (!budoucnost.length) return; historie.push(snap()); obnovStav(budoucnost.pop()); obnovHistorii(); }
function obnovHistorii() { $('btnZpet').disabled = !historie.length; $('btnZnovu').disabled = !budoucnost.length; }

// ---------- vykreslení ----------
function cestaCar(cary) {
  return cary.map(([a, b]) => { const p = naScenu(a), q = naScenu(b); return `M${f1(p.x)} ${f1(p.y)}L${f1(q.x)} ${f1(q.y)}`; }).join('');
}
function vykresliPapir() {
  $('stitekPapir').hidden = !papir || kalibrace;
  if (papir) {
    const spatne = nesouladPapiru() > 1.3;
    $('stitekPapirText').textContent = 'Kalibrace papíru ' + nazevFormatu() + (spatne ? ' – ⚠ body nesedí k formátu' : '');
    $('stitekPapir').classList.toggle('varovani', spatne);
  }
  const vidimPapir = !!papir && (kalibrace || nast.papirOkraj || nast.pravitko || nast.cmMrizka);
  $('papirVrstva').style.display = vidimPapir ? '' : 'none';
  uchytyPap.forEach((e, i) => {
    e.hidden = !kalibrace || !papir;
    if (papir) { e.style.left = papir.rohy[i].x + 'px'; e.style.top = papir.rohy[i].y + 'px'; }
  });
  if (!vidimPapir) return;
  const { w, h } = rozmerPapiru();
  $('papirObrys').setAttribute('points', papir.rohy.map(p => f1(p.x) + ',' + f1(p.y)).join(' '));
  $('papirObrys').style.display = kalibrace || nast.papirOkraj ? '' : 'none';
  if (nast.cmMrizka) {
    const m = J.mrizkaPapiru(w, h, 10);
    $('papirSlabe').setAttribute('d', cestaCar(m.slabe)); $('papirSilne').setAttribute('d', cestaCar(m.silne));
  } else { $('papirSlabe').setAttribute('d', ''); $('papirSilne').setAttribute('d', ''); }
  if (nast.pravitko) {
    const pr = J.pravitko(w, h);
    $('pravitkoCesta').setAttribute('d', cestaCar(pr.cary));
    $('pravitkoText').innerHTML = pr.popisky.map(t => { const p = naScenu(t); return `<text class="pravitko-text" x="${f1(p.x)}" y="${f1(p.y)}">${t.text}</text>`; }).join('');
  } else { $('pravitkoCesta').setAttribute('d', ''); $('pravitkoText').innerHTML = ''; }
}
function vykresli() {
  vykresliPapir();
  const maPredlohu = !!(obr && rohyRef);
  ['mrizkaCesta', 'osyCesta', 'reflektor', 'otoceniCara'].forEach(id => { if (!maPredlohu) $(id).setAttribute('d', ''); });
  if (!maPredlohu) {
    uchytyObr.forEach(e => { e.hidden = true; });
    uchytyZmeny.forEach(e => { e.hidden = true; }); uchytOtoceni.hidden = true;
    $('polyRohu').style.display = 'none'; $('poleObrys').style.display = 'none'; $('popiskyPoli').innerHTML = '';
    return;
  }
  const scr = zobrazeneScena();
  const m = J.matice3d(cw, ch, scr);
  if (m) platno.style.transform = m;
  uchytyObr.forEach((e, i) => { e.hidden = !perspektiva || nast.zamceno; e.style.left = scr[i].x + 'px'; e.style.top = scr[i].y + 'px'; });
  $('polyRohu').setAttribute('points', scr.map(p => f1(p.x) + ',' + f1(p.y)).join(' '));
  $('polyRohu').style.display = perspektiva ? '' : 'none';
  // úchyty velikosti v rozích a otočení nad horní hranou (směrem od středu)
  const vidimUchyty = nast.uchyty && !nast.zamceno && !perspektiva && !kalibrace && !pipeta;
  uchytyZmeny.forEach((e, i) => { e.hidden = !vidimUchyty; e.style.left = scr[i].x + 'px'; e.style.top = scr[i].y + 'px'; });
  uchytOtoceni.hidden = !vidimUchyty;
  if (vidimUchyty) {
    const c = J.teziste(scr), m0 = { x: (scr[0].x + scr[1].x) / 2, y: (scr[0].y + scr[1].y) / 2 };
    const d = Math.hypot(m0.x - c.x, m0.y - c.y) || 1, ven = (m0.x - c.x) / d, dolu = (m0.y - c.y) / d;
    let o = { x: m0.x + ven * 38, y: m0.y + dolu * 38 };
    // mimo scénu by nešel chytit – pak dovnitř pod hranu
    if (o.x < 18 || o.y < 18 || o.x > W - 18 || o.y > H - 18) o = { x: m0.x - ven * 38, y: m0.y - dolu * 38 };
    uchytOtoceni.style.left = o.x + 'px'; uchytOtoceni.style.top = o.y + 'px';
    $('otoceniCara').setAttribute('d', `M${f1(m0.x)} ${f1(m0.y)}L${f1(o.x)} ${f1(o.y)}`);
  } else $('otoceniCara').setAttribute('d', '');

  // mřížka, osy, okraje a pole: přímky v perspektivě zůstávají přímkami – stačí promítnout konce
  const Hs = J.homografie(J.obdelnik(cw, ch), scr), pr = p => J.promitni(Hs, p);
  const S = +nast.mrizkaS, R = +nast.mrizkaR, mr = J.mrizka(cw, ch, S, R), cesta = $('mrizkaCesta');
  const usek = (a, b) => { const p = pr(a), q = pr(b); return `M${f1(p.x)} ${f1(p.y)}L${f1(q.x)} ${f1(q.y)}`; };
  cesta.setAttribute('d', (mr.aktivni ? mr.svisle.map(x => usek({ x, y: 0 }, { x, y: ch })).join('') + mr.vodorovne.map(y => usek({ x: 0, y }, { x: cw, y })).join('') : '')
    + (mr.aktivni || nast.okraje ? 'M' + scr.map(p => f1(p.x) + ' ' + f1(p.y)).join('L') + 'Z' : ''));
  $('osyCesta').setAttribute('d', nast.osy ? J.osy(cw, ch).map(([a, b]) => usek(a, b)).join('') : '');
  let popisky = '';
  if (mr.aktivni && nast.popisky) {
    const b = J.bunky(cw, ch, S, R), meritko = J.rozmery(scr).sirka / cw, od = 12 / Math.max(1e-6, meritko);
    for (let i = 0; i < b.sloupce.length - 1; i++) { const p = pr({ x: (b.sloupce[i] + b.sloupce[i + 1]) / 2, y: -od }); popisky += `<text x="${f1(p.x)}" y="${f1(p.y)}">${J.popisPole(i, 0).replace(/\d+$/, '')}</text>`; }
    for (let j = 0; j < b.radky.length - 1; j++) { const p = pr({ x: -od, y: (b.radky[j] + b.radky[j + 1]) / 2 }); popisky += `<text x="${f1(p.x)}" y="${f1(p.y)}">${j + 1}</text>`; }
  }
  $('popiskyPoli').innerHTML = popisky;
  if (poleRezim && mr.aktivni) {
    let q = J.rohyPole(cw, ch, S, R, pole.i, pole.j);
    if (!q) { pole = { i: 0, j: 0 }; q = J.rohyPole(cw, ch, S, R, 0, 0); }
    const qs = q.map(pr), body = qs.map(p => f1(p.x) + ' ' + f1(p.y));
    $('reflektor').setAttribute('d', nast.ztmavit ? 'M-100000 -100000H100000V100000H-100000ZM' + body.join('L') + 'Z' : '');
    $('poleObrys').setAttribute('points', body.join(' ')); $('poleObrys').style.display = '';
    $('poleNazev').textContent = J.popisPole(pole.i, pole.j);
  } else { $('reflektor').setAttribute('d', ''); $('poleObrys').style.display = 'none'; }
  obnovRozmerUI();
}

// ---------- zpracování předlohy ----------
const zdroj = document.createElement('canvas');
let casZprac = 0;
function prekresliPozdeji(hned) {
  clearTimeout(casZprac);
  if (hned) zpracuj(); else casZprac = setTimeout(zpracuj, 70);
}
function zpracuj() {
  if (!obr) return;
  // obrys, čáry a zóny stačí v menším rozlišení – úprava je pak plynulá i na telefonu
  const limit = CAROVE.includes(nast.rezim) ? Math.min(MAX_ROZMER, 1400) : MAX_ROZMER;
  const { w: fw, h: fh } = J.zmensi(obr.naturalWidth || obr.width, obr.naturalHeight || obr.height, limit);
  const o = nast.orez;
  const x0 = Math.round(fw * o.l / 100), x1 = Math.max(x0 + 1, Math.round(fw * (1 - o.r / 100)));
  const y0 = Math.round(fh * o.t / 100), y1 = Math.max(y0 + 1, Math.round(fh * (1 - o.b / 100)));
  const w = x1 - x0, h = y1 - y0;
  zdroj.width = w; zdroj.height = h;
  const zc = zdroj.getContext('2d', { willReadFrequently: true });
  zc.setTransform(1, 0, 0, 1, 0, 0); zc.clearRect(0, 0, w, h);
  // ořez platí v zobrazení (po zrcadlení): nejdřív posun výřezu, pak zrcadlení celého obrázku
  zc.translate(-x0, -y0);
  zc.translate(nast.zrcH ? fw : 0, nast.zrcV ? fh : 0);
  zc.scale(nast.zrcH ? -1 : 1, nast.zrcV ? -1 : 1);
  zc.drawImage(obr, 0, 0, fw, fh);
  zc.setTransform(1, 0, 0, 1, 0, 0);
  platno.width = w; platno.height = h;
  platno.style.width = w + 'px'; platno.style.height = h + 'px';
  const c = platno.getContext('2d');
  if (nast.rezim === 'original' && !+nast.kontrast && !+nast.jas && !nast.negativ && !nast.pruhZap) c.drawImage(zdroj, 0, 0);
  else {
    const data = zc.getImageData(0, 0, w, h);
    if (nast.pruhZap) J.barvaDoPruhlednosti(data.data, nast.pruhBarva, nast.pruhPrah / 100);
    J.uprav(data.data, w, h, {
      rezim: nast.rezim, kontrast: nast.kontrast, jas: nast.jas, negativ: nast.negativ, barva: nast.barva,
      tloustka: nast.tloustka, invert: nast.invert, urovne: nast.urovne, obrysyZon: nast.obrysyZon,
      vyhlazeni: nast.vyhlazeni, drobnosti: nast.drobnosti,
      prah: nast.rezim === 'cary' ? nast.prahCary : nast.prahHran
    });
    c.putImageData(data, 0, 0);
  }
  cw = w; ch = h;
  vykresli();
}

/** Cíl „přizpůsobit“: přes papír s okrajem, bez kalibrace 90 % obrazovky. */
function cilPrizpusobeni(vyplnit) {
  if (papir) {
    const { w, h } = rozmerPapiru(), m = vyplnit ? 0 : Math.max(0, Math.min(+nast.okrajMm || 0, w / 2 - 1, h / 2 - 1));
    const s = (vyplnit ? Math.max : Math.min)((w - 2 * m) / cw, (h - 2 * m) / ch);
    return J.rohyZRozmeru(w / 2, h / 2, cw * s, ch * s, 0);
  }
  const s = (vyplnit ? Math.max : Math.min)(W / cw, H / ch) * (vyplnit ? 1 : 0.9);
  return J.rohyZRozmeru(W / 2, H / 2, cw * s, ch * s, 0);
}

/** SVG bez width/height má v prohlížeči náhradní rozměr 300 × 150 – doplnit podle viewBox, ať drží poměr stran. */
async function opravSvg(blob) {
  if (!/svg/i.test(blob.type || '')) return blob;
  try {
    const text = await blob.text(), hlava = /<svg\b[^>]*>/i.exec(text);
    if (!hlava || (/\swidth\s*=/.test(hlava[0]) && /\sheight\s*=/.test(hlava[0]))) return blob;
    const vb = /viewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(hlava[0]);
    if (!vb) return blob;
    const k = 1000 / Math.max(+vb[1], +vb[2]);
    const nova = hlava[0].replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, '').replace(/<svg\b/i, `<svg width="${(+vb[1] * k).toFixed(2)}" height="${(+vb[2] * k).toFixed(2)}"`);
    return new Blob([text.replace(hlava[0], nova)], { type: 'image/svg+xml' });
  } catch (e) { return blob; }
}
let idNacteni = 0;   // pozdější načítání vyhrává; starší se po dekódování zahodí
/** Dekóduje obrázek; při chybě ohlásí a vrátí null. */
async function dekoduj(blob) {
  if (!blob) return null;
  blob = await opravSvg(blob);
  const url = URL.createObjectURL(blob), img = new Image();
  img.decoding = 'async'; img.src = url;
  try { await img.decode(); return { img, blob }; }
  catch (e) { URL.revokeObjectURL(url); chyba('Tenhle soubor se nepodařilo otevřít jako obrázek.'); return null; }
}
async function nactiObrazek(blob, volby = {}) {
  const id = ++idNacteni;
  const dek = await dekoduj(blob);
  if (!dek) return false;
  if (id !== idNacteni) { URL.revokeObjectURL(dek.img.src); return false; }
  return pouzijObrazek(dek, volby);
}
function pouzijObrazek({ img, blob }, { ulozit = true, rohy = null } = {}) {
  if (obr && obr.src.startsWith('blob:')) URL.revokeObjectURL(obr.src);
  obr = img; blobPredlohy = blob;
  zpracuj();
  rohyRef = null;
  if (rohy && rohy.length === 4 && J.jeKonvexni(rohy)) rohyRef = rohy;
  else nastavZobrazeneRef(cilPrizpusobeni());
  platno.hidden = false; uvod.hidden = true;
  $('btnOdebrat').disabled = false;
  obnovZamek(); vykresli(); obnovViditelnost(); uloz();
  if (ulozit) P.ulozPosledni(blob);
  drzDisplej();
  return true;
}

// ---------- předloha z jiné stránky a postup po krocích ----------
// Perspektiva a Kurz kreslení uloží { nazev, svg, w, h (mm), kroky?: [{ nazev, svg }] } do localStorage a přejdou sem.
const KLIC_PREDLOHY = 'webapp_obkreslovani_predloha';
let kroky = null;   // { nazev, i, w, h, seznam: [{ nazev, svg }] } – poslední krok je hotová kresba
const svgBlob = svg => new Blob([svg], { type: 'image/svg+xml' });
function nastavKroky(k, bezUlozeni) { kroky = k; obnovKroky(); if (!bezUlozeni) P.ulozKroky(k); }
function obnovKroky() {
  $('krokNav').hidden = !kroky; if (!kroky) return;
  const n = kroky.seznam.length, k = kroky.seznam[kroky.i];
  $('krokNazev').textContent = `${kroky.i + 1}/${n}`; $('krokPopis').textContent = k.nazev;
  document.querySelector('[data-prikaz="krokPredchozi"]').disabled = kroky.i <= 0;
  document.querySelector('[data-prikaz="krokDalsi"]').disabled = kroky.i >= n - 1;
}
/** Další / předchozí krok: vymění jen obrázek, poloha na papíře zůstane. */
async function posunKrok(o) {
  if (!kroky) return;
  const i = Math.max(0, Math.min(kroky.seznam.length - 1, kroky.i + o)); if (i === kroky.i) return;
  const tento = kroky; kroky.i = i; obnovKroky();
  const ok = await nactiObrazek(svgBlob(kroky.seznam[i].svg), { rohy: rohyRef });
  if (ok && kroky === tento) { P.ulozKroky(kroky); zprava((i + 1) + '. ' + kroky.seznam[i].nazev); }
}
/** Rozměr v mm: na zkalibrovaném papíře 1 : 1 (větší se zmenší), jinak se jen přizpůsobí. */
function rohyMm(w, h) {
  if (!papir || !(w > 0 && h > 0)) return null;
  const p = rozmerPapiru(), s = Math.min(1, p.w / w, p.h / h);
  return J.rohyZRozmeru(p.w / 2, p.h / 2, w * s, h * s, 0);
}
async function nactiPredanou() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(KLIC_PREDLOHY) || 'null'); localStorage.removeItem(KLIC_PREDLOHY); } catch (e) { /* poškozená */ }
  if (!o || typeof o.svg !== 'string' || !/^\s*(<\?xml[^>]*>\s*)?<svg/i.test(o.svg)) return false;
  const seznam = Array.isArray(o.kroky) ? o.kroky.filter(k => k && typeof k.svg === 'string').map(k => ({ nazev: String(k.nazev || ''), svg: k.svg })) : [];
  if (seznam.length) seznam.push({ nazev: TT('Hotová kresba'), svg: o.svg });
  projektId = null; projektNazev = '';
  // čáry na průhledném podkladu, ať je pod předlohou vidět papír
  Object.assign(nast, { orez: { l: 0, t: 0, r: 0, b: 0 }, rezim: 'original', negativ: false, kontrast: 0, jas: 0, zrcH: false, zrcV: false, pruhZap: true, pruhBarva: '#ffffff', pruhPrah: 8, zamceno: false });
  if (nast.pruhlednost < 50) nast.pruhlednost = 70;
  obnovUpravy();
  nastavKroky(seznam.length > 1 ? { nazev: String(o.nazev || ''), i: 0, w: o.w, h: o.h, seznam } : null);
  const ok = await nactiObrazek(svgBlob(seznam.length > 1 ? seznam[0].svg : o.svg), { rohy: rohyMm(+o.w, +o.h) });
  if (ok) zprava((o.nazev ? o.nazev + ' – ' : '') + TT(seznam.length > 1 ? 'kresli krok po kroku, dál šipkou ▶ dole' : 'předloha je připravená'), 5000);
  return ok;
}
const TT = s => (window.I18N && I18N.t) ? I18N.t(s) : s;

function nactiSoubor(f) {
  nastavKroky(null);
  projektId = null; projektNazev = '';
  // ořez patří k předchozímu obrázku – nový se ukáže celý ve svém poměru stran
  if (nast.orez.l || nast.orez.r || nast.orez.t || nast.orez.b) { nast.orez = { l: 0, t: 0, r: 0, b: 0 }; obnovUpravy(); }
  historie.length = budoucnost.length = 0; obnovHistorii();
  return nactiObrazek(f);
}

async function odebrat(bezPtani) {
  if (!bezPtani && window.Dialog && !(await Dialog.potvrd('Odebrat předlohu?'))) return;
  if (obr && obr.src.startsWith('blob:')) URL.revokeObjectURL(obr.src);
  idNacteni++;   // rozběhnuté načítání starší předlohy už nic nepřepíše
  nastavKroky(null);
  obr = null; blobPredlohy = null; rohyRef = null; projektId = null; projektNazev = '';
  historie.length = budoucnost.length = 0; obnovHistorii();
  platno.hidden = true; uvod.hidden = false;
  $('btnOdebrat').disabled = true;
  if (perspektiva) prepniPerspektivu();
  if (poleRezim) prepniPole();
  P.smazPosledni(); vykresli(); obnovViditelnost(); uloz(); drzDisplej();
}

function ukazka() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
<rect width="800" height="1000" fill="#fff"/>
<g fill="none" stroke="#111" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
<path d="M400 560 C 395 680, 410 760, 400 820"/>
<path d="M402 700 C 470 640, 560 640, 600 600 C 540 690, 470 720, 402 720"/>
<path d="M398 760 C 330 700, 240 690, 200 650 C 260 740, 330 770, 398 780"/>
${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<ellipse cx="400" cy="270" rx="58" ry="150" transform="rotate(${i * 45} 400 420)"/>`).join('')}
<circle cx="400" cy="420" r="72"/>
<circle cx="380" cy="405" r="10" fill="#111"/><circle cx="425" cy="405" r="10" fill="#111"/>
<path d="M370 445 Q 402 475 432 445"/>
<path d="M250 820 L 550 820 L 515 960 L 285 960 Z"/>
<path d="M235 820 L 565 820"/>
<path d="M120 140 q 25 -30 50 0 q 25 -30 50 0"/><path d="M590 110 q 20 -24 40 0 q 20 -24 40 0"/>
</g></svg>`;
  nactiSoubor(new Blob([svg], { type: 'image/svg+xml' }));
}

// ---------- viditelnost ----------
function obnovViditelnost() {
  const schovat = skryto || blik || !obr;
  platno.style.opacity = (nast.pruhlednost / 100).toFixed(2);
  platno.style.visibility = schovat ? 'hidden' : 'visible';
  ['mrizkaCesta', 'osyCesta'].forEach(id => {
    const mc = $(id);
    mc.style.opacity = Math.max(0.5, nast.pruhlednost / 100).toFixed(2);
    mc.setAttribute('stroke', nast.barva);
  });
  ['mrizkaCesta', 'osyCesta', 'popiskyPoli', 'reflektor', 'poleObrys'].forEach(id => { $(id).style.visibility = schovat ? 'hidden' : 'visible'; });
  $('pruhlednost').value = nast.pruhlednost;
  $('pruhlHodn').textContent = nast.pruhlednost + ' %';
  $('prepSkryt').setAttribute('aria-pressed', skryto);
}
function nastavPruhlednost(v) { nast.pruhlednost = Math.max(0, Math.min(100, Math.round(v))); obnovViditelnost(); uloz(); }

// ---------- kamera ----------
let proud = null, stopa = null, obnovitKameru = false, mapaVidea = null, zmrazeno = false;
let genKamery = 0, restartKamery = false;   // generace: pozdější zapnutí/vypnutí ruší rozběhnuté zapínání
const aktualniMapa = () => (proud && video.videoWidth ? J.pokryti(video.videoWidth, video.videoHeight, W, H) : null);
const stejnaMapa = (a, b) => a && b && Math.abs(a.k - b.k) < 1e-9 && Math.abs(a.ox - b.ox) < 1e-6 && Math.abs(a.oy - b.oy) < 1e-6;
/** Bod scény → pixel snímku kamery (zohlední zrcadlení a ořez object-fit: cover). */
function scenaNaVideo(p) {
  const m = mapaVidea || aktualniMapa();
  const x = nast.zrcKamera ? W - p.x : p.x;
  return { x: (x - m.ox) / m.k, y: (p.y - m.oy) / m.k };
}
function videoNaScenu(p) {
  const m = mapaVidea || aktualniMapa();
  const x = p.x * m.k + m.ox;
  return { x: nast.zrcKamera ? W - x : x, y: p.y * m.k + m.oy };
}

async function zapniKameru(deviceId) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    chyba('Prohlížeč tu kameru nepovoluje. Kamera funguje jen na zabezpečené adrese (https) v novějším prohlížeči.');
    return false;
  }
  const staraMapa = mapaVidea;
  vypniKameru(true);
  const gen = ++genKamery;
  restartKamery = true;
  const [rw, rh] = ROZLISENI[nast.rozliseni] || ROZLISENI[1080];
  const zaklad = { width: { ideal: rw }, height: { ideal: rh } };
  const pokusy = deviceId ? [{ ...zaklad, deviceId: { exact: deviceId } }] : [];
  pokusy.push({ ...zaklad, facingMode: { ideal: 'environment' } }, true);
  let posledni = null, novy = null;
  for (const v of pokusy) {
    try { novy = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); break; }
    catch (e) { posledni = e; if (e.name === 'NotAllowedError' || e.name === 'SecurityError') break; }
    if (gen !== genKamery) break;
  }
  const zastav = s => s && s.getTracks().forEach(t => t.stop());
  if (gen !== genKamery) { zastav(novy); return false; }   // mezitím vypnuto nebo zapnuto znovu
  restartKamery = false;
  if (novy && document.hidden) { zastav(novy); obnovitKameru = true; return false; }   // stránka se mezitím schovala
  proud = novy;
  if (!proud) {
    mapaVidea = null;
    const n = posledni && posledni.name;
    chyba(n === 'NotAllowedError' || n === 'SecurityError'
      ? 'Přístup ke kameře byl zamítnut. Povol kameru pro tuto stránku v nastavení prohlížeče (ikona zámku vedle adresy) a zkus to znovu.'
      : n === 'NotFoundError' || n === 'OverconstrainedError'
        ? 'Nenašla se žádná kamera.'
        : 'Kameru se nepodařilo zapnout' + (n ? ' (' + n + ')' : '') + '. Možná ji právě používá jiná aplikace.');
    obnovKameruUI();
    return false;
  }
  stopa = proud.getVideoTracks()[0];
  const s = stopa.getSettings ? stopa.getSettings() : {};
  nast.kameraId = s.deviceId || ''; uloz();
  video.srcObject = proud;
  video.hidden = false;
  try { await video.play(); } catch (e) { /* video je ztlumené, poběží */ }
  if (!video.videoWidth) await new Promise(r => {
    const hotovo = () => { clearTimeout(t); video.removeEventListener('loadedmetadata', hotovo); r(); };
    const t = setTimeout(hotovo, 1500);
    video.addEventListener('loadedmetadata', hotovo);
  });
  if (gen !== genKamery) return false;
  const nova = aktualniMapa();
  // jiné rozlišení či poměr stran: papír i předloha zůstanou na stejném místě obrazu kamery
  if (staraMapa && nova && !stejnaMapa(staraMapa, nova)) { mapaVidea = staraMapa; prepocetObrazovky(p => J.podleVidea([p], staraMapa, nova)[0]); }
  mapaVidea = nova;
  resetPosun();
  obnovKameruUI();
  drzDisplej();
  return true;
}
function vypniKameru(restart) {
  genKamery++;   // případné rozběhnuté zapínání se po getUserMedia samo zastaví
  restartKamery = false;
  if (proud) proud.getTracks().forEach(t => t.stop());
  proud = stopa = null; zmrazeno = false;
  video.srcObject = null; video.hidden = true;
  if (!restart) { mapaVidea = null; resetPosun(); obnovKameruUI(); drzDisplej(); }
}
function obnovKameruUI() {
  const zap = !!proud;
  ['btnKamera', 'btnKamera2'].forEach(id => $(id).setAttribute('aria-pressed', zap));
  video.style.transform = nast.zrcKamera ? 'scaleX(-1)' : '';
  $('prepZrcKamera').setAttribute('aria-pressed', !!nast.zrcKamera);
  $('prepZmrazit').setAttribute('aria-pressed', zmrazeno);
  $('rozliseni').value = nast.rozliseni;
  const cap = stopa && stopa.getCapabilities ? stopa.getCapabilities() : {};
  const set = stopa && stopa.getSettings ? stopa.getSettings() : {};
  $('prepSvitilna').disabled = !cap.torch;
  $('prepSvitilna').setAttribute('aria-pressed', !!set.torch);
  const rozsah = (id, c, hodnota, radek) => {
    const el = $(id);
    if (c && c.max > c.min) {
      el.min = c.min; el.max = c.max; el.step = c.step || (c.max - c.min) / 100; el.value = hodnota != null ? hodnota : c.min;
      $(radek).hidden = false; return true;
    }
    $(radek).hidden = true; return false;
  };
  if (rozsah('zoomKamery', cap.zoom, set.zoom, 'radekZoom')) $('zoomHodn').textContent = (+$('zoomKamery').value).toFixed(1) + '×';
  if (rozsah('expozice', cap.exposureCompensation, set.exposureCompensation, 'radekExpozice')) $('expoziceHodn').textContent = (+$('expozice').value).toFixed(1);
  const umiOstreni = Array.isArray(cap.focusMode) && cap.focusMode.includes('manual');
  $('prepOstreni').hidden = !umiOstreni;
  $('prepOstreni').setAttribute('aria-pressed', set.focusMode === 'manual');
  if (!(umiOstreni && set.focusMode === 'manual' && rozsah('ostreni', cap.focusDistance, set.focusDistance, 'radekOstreni'))) $('radekOstreni').hidden = true;
  document.querySelectorAll('[data-pozadi]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pozadi === nast.pozadi));
  scena.dataset.pozadi = nast.pozadi;
}
async function nastavStopu(o) {
  if (!stopa) return false;
  try { await stopa.applyConstraints({ advanced: [o] }); return true; } catch (e) { return false; }
}
async function prepniKameru() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  if (!proud && !(await zapniKameru(nast.kameraId))) return;
  const kamery = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  if (kamery.length < 2) { zprava('Je k dispozici jen jedna kamera.'); return; }
  const ted = stopa && stopa.getSettings ? stopa.getSettings().deviceId : '';
  const i = kamery.findIndex(k => k.deviceId === ted);
  const dalsi = kamery[(i + 1) % kamery.length];
  if (await zapniKameru(dalsi.deviceId)) zprava('📷 ' + (dalsi.label || ('Kamera ' + ((i + 1) % kamery.length + 1))));
}
async function svitilna() {
  if (!stopa) return;
  if (!(await nastavStopu({ torch: !stopa.getSettings().torch }))) zprava('Svítilnu se nepodařilo přepnout.');
  obnovKameruUI();
}
async function zamekOstreni() {
  if (!stopa) return;
  const ted = stopa.getSettings().focusMode === 'manual';
  if (!(await nastavStopu({ focusMode: ted ? 'continuous' : 'manual' }))) zprava('Ostření se nepodařilo přepnout.');
  else zprava(ted ? 'Ostření automatické' : '🎯 Ostření zamčené – ruka ho už nerozhodí');
  obnovKameruUI();
}
function zmrazit() {
  if (!proud) { zprava('Kamera není zapnutá.'); return; }
  zmrazeno = !zmrazeno;
  if (zmrazeno) video.pause(); else { video.play().catch(() => {}); resetPosun(); }
  zprava(zmrazeno ? '❄️ Obraz zmrazený – kreslit podle něj nejde, jen srovnat polohu' : 'Obraz kamery běží');
  obnovKameruUI();
}
$('zoomKamery').addEventListener('input', async e => {
  $('zoomHodn').textContent = (+e.target.value).toFixed(1) + '×';
  await nastavStopu({ zoom: +e.target.value }); resetPosun();
});
$('expozice').addEventListener('input', async e => {
  $('expoziceHodn').textContent = (+e.target.value).toFixed(1);
  await nastavStopu({ exposureMode: 'continuous', exposureCompensation: +e.target.value });
});
$('ostreni').addEventListener('input', e => nastavStopu({ focusMode: 'manual', focusDistance: +e.target.value }));
$('rozliseni').addEventListener('change', e => { nast.rozliseni = e.target.value; uloz(); if (proud) zapniKameru(nast.kameraId); });
video.addEventListener('resize', () => {   // jiné rozlišení nebo otočení telefonu
  if (restartKamery) return;   // při zapínání kamery přepočítá zapniKameru jednou sama
  const nova = aktualniMapa();
  if (mapaVidea && nova && !stejnaMapa(mapaVidea, nova)) { const stara = mapaVidea; mapaVidea = nova; prepocetObrazovky(p => J.podleVidea([p], stara, nova)[0]); resetPosun(); }
  else if (nova) mapaVidea = nova;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (proud) { obnovitKameru = true; vypniKameru(true); obnovKameruUI(); } }
  else if (obnovitKameru) { obnovitKameru = false; zapniKameru(nast.kameraId); }
  drzDisplej();
});

// ---------- hlídání posunu telefonu ----------
const maly = document.createElement('canvas');
let posunRef = null, posunMinule = null, posunKlid = 0, posunNavrh = null;
function resetPosun() { posunRef = null; posunMinule = null; posunNavrh = null; $('upozPosun').hidden = true; }
function mapaZKamery(sirka) {
  if (!proud || !video.videoWidth) return null;
  const sw = sirka, sh = Math.max(1, Math.round(sw * video.videoHeight / video.videoWidth));
  maly.width = sw; maly.height = sh;
  const g = maly.getContext('2d', { willReadFrequently: true });
  g.drawImage(video, 0, 0, sw, sh);
  const s = J.sedaMapa(g.getImageData(0, 0, sw, sh).data, sw, sh, sw);
  return { L: s.L, w: s.w, h: s.h };
}
function kontrolaPosunu() {
  const aktivni = nast.hlidat && proud && !zmrazeno && !document.hidden && !kalibrace && (papir || (obr && nast.zamceno));
  if (!aktivni) { if (posunRef) resetPosun(); return; }
  const m = mapaZKamery(240); if (!m) return;
  m.G = J.mapaHran(m.L, m.w, m.h);
  if (!posunRef || posunRef.w !== m.w || posunRef.h !== m.h) { posunRef = m; return; }
  if (posunNavrh) return;                         // čeká na rozhodnutí
  const od = J.odhadPosunu(posunRef.G, m.G, m.w, m.h, 12);
  if (!od.celeDx && !od.celeDy) {
    posunMinule = null;
    // obraz stojí: občas obnovit referenci, ať v ní je i nová kresba
    if (++posunKlid >= 15) { posunRef = m; posunKlid = 0; }
    return;
  }
  posunKlid = 0;
  if (od.kvalita < 0.12) { posunMinule = null; return; }
  // potvrdit až ve dvou měřeních po sobě (ruka v záběru dělá krátké výkyvy)
  if (!posunMinule || Math.abs(posunMinule.dx - od.dx) > 1.2 || Math.abs(posunMinule.dy - od.dy) > 1.2) { posunMinule = od; return; }
  posunMinule = null;
  const k = (video.videoWidth / m.w) * (mapaVidea || aktualniMapa()).k;
  const dx = od.dx * k * (nast.zrcKamera ? -1 : 1), dy = od.dy * k;
  if (Math.hypot(dx, dy) < 2) return;
  if (nast.dorovnavat) { pouzijPosun({ dx, dy, mapa: m }); zprava('📱 Posun telefonu dorovnán'); return; }
  posunNavrh = { dx, dy, mapa: m };
  let popis = Math.round(Math.hypot(dx, dy)) + ' px';
  if (papir) { const c = { x: W / 2, y: H / 2 }, a = naRef(c), b = naRef({ x: c.x + dx, y: c.y + dy }); popis = '~' + Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y))) + ' mm'; }
  $('upozText').textContent = '📱 Telefon nebo papír se pohnul o ' + popis;
  $('upozPosun').hidden = false;
}
function pouzijPosun(n) {
  zapamatuj();
  prepocetObrazovky(p => ({ x: p.x + n.dx, y: p.y + n.dy }));
  posunRef = n.mapa; posunNavrh = null; $('upozPosun').hidden = true;
}
$('btnDorovnat').onclick = () => { if (posunNavrh) pouzijPosun(posunNavrh); };
$('btnPonechat').onclick = () => { if (posunNavrh) posunRef = posunNavrh.mapa; posunNavrh = null; $('upozPosun').hidden = true; };
setInterval(kontrolaPosunu, 900);

// ---------- kalibrace papíru ----------
function prepniKalibraci() {
  if (kalibrace) return dokonciKalibraci();
  zapamatuj();
  kalibrace = true;
  if (!papir) {
    const { w, h } = rozmerPapiru();
    prvniKalibrace = true;
    zmenPapir(() => { papir = { rohy: J.rohyNaStred(w, h, W, H, 0.7) }; });
  }
  prepniPanel('panelPapir', true);
  obnovPapirUI(); vykresli();
  zprava('Přetáhni zelené body 1–4 na rohy papíru');
}
/**
 * Orientace papíru podle tvaru, který mu uživatel dal body: delší strana nahoře = na šířku.
 * Bez toho by papír položený na šířku s nastavením „na výšku“ promítal milimetry přeházeně
 * a předloha by se roztáhla (A4 o ~ 2×). Přepíná jen při zřetelném rozdílu (perspektiva nevadí).
 */
function orientaceZTvaru() {
  if (!papir) return;
  const r = J.rozmery(papir.rohy), { w, h } = rozmerPapiru();
  if (Math.abs(w - h) < 1) return;
  const tvarNaSirku = r.sirka > r.vyska * 1.12, tvarNaVysku = r.vyska > r.sirka * 1.12;
  const chci = tvarNaSirku ? 'sirka' : tvarNaVysku ? 'vyska' : null;
  if (chci && chci !== nast.orientace) {
    zmenFormat(() => { nast.orientace = chci; });
    zprava(chci === 'sirka' ? '📐 Papír leží na šířku – orientace přepnuta' : '📐 Papír stojí na výšku – orientace přepnuta');
  }
}
function dokonciKalibraci() {
  orientaceZTvaru();
  // po první kalibraci: předloha držela místo na displeji, v mm je proto lehce zkosená –
  // srovnat na skutečný obdélník s poměrem stran předlohy (na papíře pak nic nezkreslí)
  if (prvniKalibrace && rohyRef && papir) nastavZobrazeneRef(J.bezPerspektivy(zobrazeneRef(), cw, ch));
  kalibrace = false; prvniKalibrace = false;
  if (!$('panelPapir').hidden) prepniPanel('panelPapir', false);
  resetPosun(); obnovPapirUI(); vykresli(); uloz();
  if (papir) zprava('📐 Papír ' + nazevFormatu() + ' – rozměry teď platí v milimetrech');
}
async function zrusKalibraci() {
  if (!papir) return;
  if (!kalibrace && window.Dialog && !(await Dialog.potvrd('Zrušit kalibraci papíru? Předloha pak zůstane, jak je na obrazovce, a rozměry budou v pixelech (jde vrátit Ctrl+Z).'))) return;
  zapamatuj();
  if (rohyRef) rohyRef = rohyRef.map(naScenu);
  papir = null; kalibrace = false; prvniKalibrace = false; obnovR();
  if (!$('panelPapir').hidden) prepniPanel('panelPapir', false);
  resetPosun(); obnovPapirUI(); vykresli(); uloz();
  zprava('Kalibrace zrušena');
}
/** Jak moc tvar bodů papíru na obrazovce nesedí k formátu (1 = sedí; perspektiva dá běžně do ~1,2). */
function nesouladPapiru() {
  if (!papir) return 1;
  const r = J.rozmery(papir.rohy), { w, h } = rozmerPapiru(), k = (r.sirka / r.vyska) / (w / h);
  return Math.max(k, 1 / k);
}
/**
 * Ruční změna formátu nebo orientace. Body papíru zůstanou, pokud k novému formátu zhruba sedí
 * (uživatel jen opravuje formát skutečného papíru). Když zjevně nesedí, obrys se přetvaruje
 * na nový poměr stran (střed, plocha a natočení zůstanou) – jinak by se předloha v mm zdeformovala.
 */
function zmenFormat(fn, rucne) {
  if (rucne) zapamatuj();
  zmenPapir(() => {
    fn();
    if (rucne && papir && nesouladPapiru() > 1.25) {
      const r = J.rozmery(papir.rohy), { w, h } = rozmerPapiru(), plocha = J.plocha(papir.rohy), a = w / h;
      papir.rohy = J.rohyZRozmeru(r.x, r.y, Math.sqrt(plocha * a), Math.sqrt(plocha / a), r.uhel);
      zprava('📐 Obrys papíru upraven na ' + nazevFormatu() + ' – dolaď body na rohy papíru');
    }
  });
  obnovPapirUI(); vykresli(); uloz();
}
async function najdiPapir() {
  if (!proud || !video.videoWidth) { zprava('Zapni kameru – papír se hledá v jejím obraze.'); return; }
  const m = mapaZKamery(320);
  const nal = J.najdiPapir(m.L, m.w, m.h);
  if (!nal) { chyba('Papír se nenašel. Polož ho na tmavší podklad, ať je celý v záběru, nebo nastav rohy ručně.'); return; }
  const k = video.videoWidth / m.w;
  const rohy = J.seradRohy(nal.rohy.map(p => videoNaScenu({ x: p.x * k, y: p.y * k })));
  if (!kalibrace) prepniKalibraci(); else zapamatuj();   // prepniKalibraci si krok Zpět uloží sám
  const r = J.rozmery(rohy);
  zmenPapir(() => { nast.orientace = r.sirka > r.vyska ? 'sirka' : 'vyska'; papir = { rohy }; });
  resetPosun(); obnovPapirUI(); vykresli(); uloz();
  zprava('🎯 Papír nalezen – zkontroluj body v rozích');
}
function obnovPapirUI() {
  $('btnKalibrace').setAttribute('aria-pressed', kalibrace);
  $('btnZrusKalibraci').disabled = !papir;
  $('format').value = nast.format;
  $('vlastniRozmer').hidden = nast.format !== 'vlastni';
  $('vlastniW').value = nast.vlastni.w; $('vlastniH').value = nast.vlastni.h;
  document.querySelectorAll('[data-orientace]').forEach(b => b.setAttribute('aria-pressed', b.dataset.orientace === nast.orientace));
  const prep = { prepPapirOkraj: 'papirOkraj', prepPravitko: 'pravitko', prepCmMrizka: 'cmMrizka', prepHlidat: 'hlidat', prepDorovnavat: 'dorovnavat' };
  Object.entries(prep).forEach(([id, k]) => $(id).setAttribute('aria-pressed', !!nast[k]));
  const chk = { chkOkraj: 'papirOkraj', chkPravitko: 'pravitko', chkCmMrizka: 'cmMrizka', chkHlidat: 'hlidat', chkDorovnavat: 'dorovnavat' };
  Object.entries(chk).forEach(([id, k]) => { $(id).checked = !!nast[k]; });
}
$('format').addEventListener('change', e => zmenFormat(() => { nast.format = e.target.value; }, true));
$('vlastniW').addEventListener('change', e => zmenFormat(() => { nast.vlastni.w = Math.max(20, +e.target.value || 210); }, true));
$('vlastniH').addEventListener('change', e => zmenFormat(() => { nast.vlastni.h = Math.max(20, +e.target.value || 297); }, true));
document.querySelectorAll('[data-orientace]').forEach(b => b.addEventListener('click', () => zmenFormat(() => { nast.orientace = b.dataset.orientace; }, true)));
const PREPINACE = { chkOkraj: 'papirOkraj', chkPravitko: 'pravitko', chkCmMrizka: 'cmMrizka', chkHlidat: 'hlidat', chkDorovnavat: 'dorovnavat' };
Object.entries(PREPINACE).forEach(([id, k]) => $(id).addEventListener('change', e => { nast[k] = e.target.checked; obnovPapirUI(); vykresli(); uloz(); }));
function prepni(k) { nast[k] = !nast[k]; obnovPapirUI(); vykresli(); uloz(); if (k === 'hlidat' && !nast.hlidat) resetPosun(); }

// ---------- panely ----------
const PANELY = ['panelUprava', 'panelPapir', 'panelRozmer'];
function prepniPanel(id, ukaz) {
  const zobraz = ukaz === undefined ? $(id).hidden : ukaz;
  // jiný panel by schoval kalibraci i s tlačítkem Hotovo – kalibraci tedy dokončit
  if (zobraz && id !== 'panelPapir' && kalibrace) dokonciKalibraci();
  PANELY.forEach(p => { if (p === id) $(p).hidden = !zobraz; else if (zobraz) $(p).hidden = true; });
  $('btnUprava').setAttribute('aria-pressed', !$('panelUprava').hidden);
  $('btnRozmer').setAttribute('aria-pressed', !$('panelRozmer').hidden);
  $('btnKalibrace').setAttribute('aria-pressed', kalibrace);
  if (!$('panelRozmer').hidden) obnovRozmerUI();
}

// ---------- rozměr a poloha v číslech ----------
const ROZ = ['rozSirka', 'rozVyska', 'rozX', 'rozY', 'rozUhel'];
function obnovRozmerUI() {
  if ($('panelRozmer').hidden) return;
  const mm = !!papir;
  document.querySelectorAll('.jednotka').forEach(e => { e.textContent = mm ? 'mm' : 'px'; });
  $('rozmerTip').textContent = mm ? 'Papír ' + nazevFormatu() + ' – střed se měří od levého horního rohu papíru.'
    : 'Bez kalibrace papíru jsou hodnoty v pixelech obrazovky. Pro milimetry zkalibruj papír 📐.';
  $('rozOkraj').closest('label').hidden = !mm;
  if (document.activeElement !== $('rozOkraj')) $('rozOkraj').value = nast.okrajMm;
  const vypnout = !rohyRef || !obr;
  ROZ.forEach(id => { $(id).disabled = vypnout; });
  if (vypnout) return;
  const r = J.rozmery(zobrazeneRef()), des = mm ? 1 : 0;
  const rs = J.rozmery(zobrazeneScena()), nw = obr.naturalWidth || obr.width, nh = obr.naturalHeight || obr.height;
  const cele = nast.orez.l || nast.orez.r || nast.orez.t || nast.orez.b ? ' (po ořezu ' + (cw / ch).toFixed(2) + ')' : '';
  $('rozmerInfo').textContent = 'Předloha ' + nw + ' × ' + nh + ' px, poměr stran ' + (nw / nh).toFixed(2) + cele
    + (mm ? ' · na papíře ' + (r.sirka / r.vyska).toFixed(2) : '') + ' · na obrazovce ' + (rs.sirka / rs.vyska).toFixed(2)
    + (mm ? ' (po kalibraci se liší podle perspektivy papíru)' : '');
  let uhel = r.uhel * 180 / Math.PI; uhel = ((uhel + 180) % 360 + 360) % 360 - 180;
  const hodnoty = { rozSirka: r.sirka.toFixed(des), rozVyska: r.vyska.toFixed(des), rozX: r.x.toFixed(des), rozY: r.y.toFixed(des), rozUhel: uhel.toFixed(1) };
  ROZ.forEach(id => { if (document.activeElement !== $(id)) $(id).value = hodnoty[id]; });
}
function zmenRozmer(id, hodnota) {
  if (!rohyRef || !isFinite(hodnota)) return;
  const r = J.rozmery(zobrazeneRef()), c = { x: r.x, y: r.y };
  zapamatuj();
  if (id === 'rozSirka' && hodnota > 0) zmenRef(J.kolemBodu(c, hodnota / r.sirka, 0));
  else if (id === 'rozVyska' && hodnota > 0) zmenRef(J.kolemBodu(c, hodnota / r.vyska, 0));
  else if (id === 'rozX') zmenRef(p => ({ x: p.x + hodnota - r.x, y: p.y }));
  else if (id === 'rozY') zmenRef(p => ({ x: p.x, y: p.y + hodnota - r.y }));
  else if (id === 'rozUhel') zmenRef(J.kolemBodu(c, 1, hodnota * Math.PI / 180 - r.uhel));
  obnovRozmerUI();
}
ROZ.forEach(id => $(id).addEventListener('change', e => zmenRozmer(id, parseFloat(String(e.target.value).replace(',', '.')))));
$('rozOkraj').addEventListener('change', e => { nast.okrajMm = Math.max(0, +e.target.value || 0); uloz(); });

// ---------- zámek, perspektiva předlohy, pole po poli ----------
function obnovZamek() {
  ['btnZamek', 'btnZamek2'].forEach(id => {
    const b = $(id); b.setAttribute('aria-pressed', !!nast.zamceno);
    b.firstChild.textContent = nast.zamceno ? '🔒' : '🔓';
  });
  const t = $('btnZamek').querySelector('.txt'); if (t) t.textContent = nast.zamceno ? ' Zamčeno' : ' Zamknout';
  scena.classList.toggle('zamceno', !!nast.zamceno);
  $('btnPersp').setAttribute('aria-pressed', perspektiva);
  vykresli();
}
function prepniZamek() {
  nast.zamceno = !nast.zamceno; obnovZamek(); uloz(); resetPosun();
  zprava(nast.zamceno ? '🔒 Poloha zamčená – můžeš kreslit' : '🔓 Odemčeno – předlohu jde posouvat');
}
function prepniPerspektivu() {
  if (!obr && !perspektiva) { zprava('Nejdřív nahraj předlohu.'); return; }
  perspektiva = !perspektiva;
  if (perspektiva && nast.zamceno) { nast.zamceno = false; uloz(); }
  obnovZamek();
  if (perspektiva) zprava(papir ? 'Rohy předlohy – na papíře obvykle stačí kalibrace, tohle je pro zvláštní případy' : 'Táhni za rohy, až předloha sedí na papíře');
}
function prepniPole() {
  if (!poleRezim && !obr) { zprava('Nejdřív nahraj předlohu.'); return; }
  poleRezim = !poleRezim;
  if (poleRezim && !maMrizku()) { nast.mrizkaS = nast.mrizkaR = 3; obnovUpravy(); zprava('🔦 Zapnutá mřížka 3 × 3 – klepnutím vybereš pole'); }
  else if (poleRezim) zprava('🔦 Pole ' + J.popisPole(pole.i, pole.j) + ' – klepnutím vybereš jiné');
  $('btnPole').setAttribute('aria-pressed', poleRezim);
  $('poleNav').hidden = !poleRezim;
  vykresli(); uloz();
}
function posunPole(k) {
  if (!poleRezim) { prepniPole(); return; }
  pole = J.dalsiPole(cw, ch, nast.mrizkaS, nast.mrizkaR, pole, k); vykresli(); uloz();
}
function vyberPoleVBode(p) {
  const Hs = J.homografie(zobrazeneScena(), J.obdelnik(cw, ch));
  if (!Hs) return;
  const v = J.poleVBode(cw, ch, nast.mrizkaS, nast.mrizkaR, J.promitni(Hs, p));
  if (v) { pole = v; vykresli(); uloz(); }
}

// ---------- gesta ----------
const ukazatele = new Map();
let tah = null, klepnuti = null, upozornenoZamek = 0;
function zachyt(e, p) {
  e.preventDefault();
  try { scena.setPointerCapture(e.pointerId); } catch (er) { /* nic */ }
  ukazatele.set(e.pointerId, p);
  scena.classList.add('tahne');
}
scena.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  if (e.target.closest('.spodni, .panel, .uvod .karta, .upozorneni, #vratitUI, .stitek-papir, button, [data-prikaz]')) return;
  // při tahu úchytem (roh papíru, velikost, otočení) další prsty nic nedělají
  if (tah && tah.typ !== 'predloha' && ukazatele.size) return;
  const p = bod(e), roh = e.target.closest('.roh');
  if (roh && roh.classList.contains('papir') && papir) {
    if (!ukazatele.size) cekajiciSnap = snap();
    tah = { typ: 'papir', i: +roh.dataset.roh }; ukazatele.clear(); zachyt(e, p); return;
  }
  if (!obr) return;
  if (pipeta) { e.preventDefault(); naberBarvu(p); return; }
  klepnuti = { x: p.x, y: p.y, t: Date.now() };
  if (nast.zamceno) {
    if (!poleRezim && Date.now() - upozornenoZamek > 4000) { zprava('🔒 Poloha je zamčená'); upozornenoZamek = Date.now(); }
    return;
  }
  if (!ukazatele.size) cekajiciSnap = snap();
  if (roh && roh.classList.contains('zmena')) {
    const z = zobrazeneRef(), i = +roh.dataset.roh;
    tah = { typ: 'zmena', start: rohyRef.slice(), kotva: z[(i + 2) % 4], stred: J.teziste(z), p0: naRef(p) };
    ukazatele.clear();
  } else if (roh && roh.classList.contains('otoceni')) {
    const z = zobrazeneRef(), st = J.teziste(z), p0 = naRef(p);
    tah = { typ: 'otoceni', start: rohyRef.slice(), stred: st, uhel0: Math.atan2(p0.y - st.y, p0.x - st.x), uhelPredlohy: J.rozmery(z).uhel };
    ukazatele.clear();
  } else if (roh) { tah = { typ: 'roh', i: +roh.dataset.roh }; ukazatele.clear(); }
  else if (!tah || tah.typ !== 'predloha') tah = { typ: 'predloha' };
  zachyt(e, p);
});
scena.addEventListener('pointermove', e => {
  if (!ukazatele.has(e.pointerId) || !tah) return;
  const nove = bod(e), stare = ukazatele.get(e.pointerId);
  const dx = nove.x - stare.x, dy = nove.y - stare.y;
  if (!dx && !dy) return;
  ukazatele.set(e.pointerId, nove);
  if (cekajiciSnap) { zapamatuj(cekajiciSnap); cekajiciSnap = null; }
  if (tah.typ === 'papir') {
    const r = papir.rohy.slice(); r[tah.i] = { x: r[tah.i].x + dx, y: r[tah.i].y + dy };
    if (J.jeKonvexni(r)) { zmenPapir(() => { papir.rohy = r; }); vykresli(); uloz(); }
    return;
  }
  if (tah.typ === 'zmena') {
    // měřítko = průmět tahu na spojnici kotva → místo uchopení; poměr stran zůstává
    const kotva = e.altKey ? tah.stred : tah.kotva, p = naRef(nove);
    const v0 = { x: tah.p0.x - kotva.x, y: tah.p0.y - kotva.y }, v = { x: p.x - kotva.x, y: p.y - kotva.y };
    const d0 = v0.x * v0.x + v0.y * v0.y;
    if (d0 < 1e-9) return;
    const k = Math.max(0.02, (v.x * v0.x + v.y * v0.y) / d0);
    const n = tah.start.map(J.kolemBodu(kotva, k, 0));
    if (J.jeKonvexni(n)) { rohyRef = n; vykresli(); uloz(); }
    return;
  }
  if (tah.typ === 'otoceni') {
    const p = naRef(nove);
    let o = Math.atan2(p.y - tah.stred.y, p.x - tah.stred.x) - tah.uhel0;
    if (e.shiftKey) { const krok = Math.PI / 12, cil = Math.round((tah.uhelPredlohy + o) / krok) * krok; o = cil - tah.uhelPredlohy; }
    rohyRef = tah.start.map(J.kolemBodu(tah.stred, 1, o)); vykresli(); uloz();
    let st = (tah.uhelPredlohy + o) * 180 / Math.PI; st = ((st + 180) % 360 + 360) % 360 - 180;
    zprava('↻ ' + st.toFixed(1) + '°', 700);
    return;
  }
  if (tah.typ === 'roh') {
    const s = zobrazeneScena(); s[tah.i] = { x: s[tah.i].x + dx, y: s[tah.i].y + dy };
    if (J.jeKonvexni(s) && nastavZobrazeneRef(s.map(naRef))) { vykresli(); uloz(); }
    return;
  }
  if (ukazatele.size === 1) {
    const a = naRef(stare), b = naRef(nove);
    zmenRef(p => ({ x: p.x + b.x - a.x, y: p.y + b.y - a.y }));
  } else {
    const jiny = [...ukazatele.keys()].find(id => id !== e.pointerId);
    const q = ukazatele.get(jiny);
    zmenRef(J.podobnost(naRef(stare), naRef(q), naRef(nove), naRef(q)));
  }
});
function konecTahu(e) {
  ukazatele.delete(e.pointerId);
  if (!ukazatele.size) {
    if (tah && tah.typ === 'papir' && !cekajiciSnap) orientaceZTvaru();
    tah = null; cekajiciSnap = null; scena.classList.remove('tahne');
  }
}
scena.addEventListener('pointerup', e => {
  if (klepnuti && poleRezim && maMrizku()) {
    const p = bod(e);
    if (Math.hypot(p.x - klepnuti.x, p.y - klepnuti.y) < 8 && Date.now() - klepnuti.t < 450 && !e.target.closest('.roh')) vyberPoleVBode(p);
  }
  klepnuti = null; konecTahu(e);
});
scena.addEventListener('pointercancel', e => { klepnuti = null; konecTahu(e); });
let casKolecka = 0;
scena.addEventListener('wheel', e => {
  if (!obr || e.target.closest('.panel, .uvod .karta, .spodni')) return;
  e.preventDefault();
  if (nast.zamceno) return;
  if (Date.now() - casKolecka > 600) zapamatuj();
  casKolecka = Date.now();
  const p = naRef(bod(e));
  if (e.shiftKey) zmenRef(J.kolemBodu(p, 1, (e.deltaY || e.deltaX) * 0.0025));
  else zmenRef(J.kolemBodu(p, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), 0));
}, { passive: false });

// podržení = dočasně skrýt předlohu
const blikZap = e => { e.preventDefault(); blik = true; obnovViditelnost(); };
const blikVyp = () => { if (blik) { blik = false; obnovViditelnost(); } };
$('btnBlik').addEventListener('pointerdown', blikZap);
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => $('btnBlik').addEventListener(t, blikVyp));
$('btnBlik').addEventListener('contextmenu', e => e.preventDefault());

// ---------- změna velikosti scény ----------
new ResizeObserver(() => {
  const nW = scena.clientWidth, nH = scena.clientHeight;
  if (!nW || !nH || (nW === W && nH === H)) return;
  const stara = mapaVidea, oW = W, oH = H;
  W = nW; H = nH;
  const nova = aktualniMapa();
  if (stara && nova) { mapaVidea = nova; prepocetObrazovky(p => J.podleVidea([p], stara, nova)[0]); }
  else prepocetObrazovky(p => ({ x: p.x + (W - oW) / 2, y: p.y + (H - oH) / 2 }));   // bez kamery jen posun se středem – vratné
  mapaVidea = nova;
  resetPosun();
}).observe(scena);

// ---------- panel úprav ----------
function obnovUpravy() {
  document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rezim === nast.rezim));
  const r = nast.rezim, cary = r === 'obrys' || r === 'cary', foto = r === 'original' || r === 'seda';
  $('poleKontrast').hidden = $('poleJas').hidden = $('poleNegativ').hidden = !foto;
  $('polePrah').hidden = !cary;
  $('poleVyhlazeni').hidden = $('poleDrobnosti').hidden = r !== 'obrys';
  $('vyhlazeni').value = nast.vyhlazeni; $('vyhlazeniHodn').textContent = (+nast.vyhlazeni).toFixed(1);
  $('drobnosti').value = nast.drobnosti; $('drobnostiHodn').textContent = nast.drobnosti ? '< ' + nast.drobnosti + ' px' : 'ne';
  $('poleTloustka').hidden = !(cary || (r === 'zony' && nast.obrysyZon));
  $('poleUrovne').hidden = $('poleObrysyZon').hidden = r !== 'zony';
  $('poleInvert').hidden = r !== 'cary';
  $('prahPopis').textContent = r === 'cary' ? 'Práh tmavosti' : 'Citlivost obrysu';
  const prah = r === 'cary' ? nast.prahCary : 255 - nast.prahHran;   // obrys: vyšší = citlivější
  $('prah').value = Math.max(0, Math.min(255, prah));
  $('prahHodn').textContent = Math.round($('prah').value / 2.55) + ' %';
  $('kontrast').value = nast.kontrast; $('kontrastHodn').textContent = nast.kontrast;
  $('jas').value = nast.jas; $('jasHodn').textContent = nast.jas;
  $('negativ').checked = !!nast.negativ;
  $('urovne').value = nast.urovne; $('urovneHodn').textContent = nast.urovne;
  $('obrysyZon').checked = !!nast.obrysyZon;
  $('tloustka').value = nast.tloustka; $('tloustkaHodn').textContent = nast.tloustka;
  $('invert').checked = !!nast.invert;
  $('zrcH').checked = !!nast.zrcH; $('zrcV').checked = !!nast.zrcV;
  $('orezL').value = nast.orez.l; $('orezR').value = nast.orez.r; $('orezT').value = nast.orez.t; $('orezB').value = nast.orez.b;
  const S = +nast.mrizkaS || 0, R = +nast.mrizkaR || 0, vlastni = S && R && (S !== R || !DELENI.includes(S));
  $('mrizka').value = !S || !R ? '0' : vlastni ? 'vlastni' : String(S);
  $('mrizkaVlastni').hidden = !vlastni && $('mrizka').value !== 'vlastni';
  if (document.activeElement !== $('mrizkaS')) $('mrizkaS').value = S || 3;
  if (document.activeElement !== $('mrizkaR')) $('mrizkaR').value = R || 3;
  $('osy').checked = !!nast.osy; $('okraje').checked = !!nast.okraje;
  $('pruhZap').checked = !!nast.pruhZap; $('pruhBarva').value = nast.pruhBarva;
  $('pruhPrah').value = nast.pruhPrah; $('pruhPrahHodn').textContent = nast.pruhPrah + ' %';
  $('btnPipeta').setAttribute('aria-pressed', pipeta);
  $('prepUchyty').setAttribute('aria-pressed', !!nast.uchyty);
  $('barva').value = nast.barva;
  $('prepPopisky').setAttribute('aria-pressed', !!nast.popisky);
  $('prepZtmavit').setAttribute('aria-pressed', !!nast.ztmavit);
  document.querySelectorAll('#barvy [data-barva]').forEach(b => { b.style.outline = b.dataset.barva === nast.barva ? '2px solid var(--accent)' : ''; });
}
BARVY.forEach(c => {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.barva = c; b.style.background = c; b.title = c; b.setAttribute('aria-label', 'Barva ' + c);
  b.onclick = () => { nast.barva = c; obnovUpravy(); obnovViditelnost(); prekresliPozdeji(true); uloz(); };
  $('barvy').insertBefore(b, $('barva'));
});
document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => {
  nast.rezim = b.dataset.rezim;
  if ((nast.rezim === 'obrys' || nast.rezim === 'cary') && nast.pruhlednost < 70) nastavPruhlednost(85);
  obnovUpravy(); prekresliPozdeji(true); uloz();
}));
const posuvnik = (id, fn, hned) => $(id).addEventListener('input', e => { fn(+e.target.value); obnovUpravy(); prekresliPozdeji(hned); uloz(); });
posuvnik('kontrast', v => { nast.kontrast = v; });
posuvnik('jas', v => { nast.jas = v; });
posuvnik('urovne', v => { nast.urovne = v; });
posuvnik('tloustka', v => { nast.tloustka = v; });
posuvnik('prah', v => { if (nast.rezim === 'cary') nast.prahCary = v; else nast.prahHran = 255 - v; });
posuvnik('vyhlazeni', v => { nast.vyhlazeni = v; });
posuvnik('drobnosti', v => { nast.drobnosti = v; });
posuvnik('pruhPrah', v => { nast.pruhPrah = v; nast.pruhZap = true; });
const zaskrtavatko = (id, k) => $(id).addEventListener('change', e => { nast[k] = e.target.checked; obnovUpravy(); prekresliPozdeji(true); uloz(); });
zaskrtavatko('negativ', 'negativ'); zaskrtavatko('obrysyZon', 'obrysyZon'); zaskrtavatko('invert', 'invert');
zaskrtavatko('zrcH', 'zrcH'); zaskrtavatko('zrcV', 'zrcV');
[['orezL', 'l', 'r'], ['orezR', 'r', 'l'], ['orezT', 't', 'b'], ['orezB', 'b', 't']].forEach(([id, k, protejsi]) => {
  $(id).addEventListener('input', e => {
    nast.orez[k] = Math.min(+e.target.value, 90 - nast.orez[protejsi]);
    obnovUpravy(); prekresliPozdeji(); uloz();
  });
});
$('btnBezOrezu').onclick = () => { nast.orez = { l: 0, t: 0, r: 0, b: 0 }; obnovUpravy(); prekresliPozdeji(true); uloz(); };
$('mrizka').addEventListener('change', e => {
  const v = e.target.value;
  if (v === 'vlastni') {
    $('mrizkaVlastni').hidden = false;
    nast.mrizkaS = Math.max(1, +$('mrizkaS').value || 3); nast.mrizkaR = Math.max(1, +$('mrizkaR').value || 3);
  } else nast.mrizkaS = nast.mrizkaR = +v;
  if (!maMrizku() && poleRezim) prepniPole();
  pole = { i: 0, j: 0 };
  obnovUpravy(); if (v === 'vlastni') $('mrizkaVlastni').hidden = false;
  vykresli(); uloz();
});
['mrizkaS', 'mrizkaR'].forEach(id => $(id).addEventListener('change', e => {
  nast[id] = Math.max(1, Math.min(50, Math.round(+e.target.value) || 1)); e.target.value = nast[id];
  pole = { i: 0, j: 0 }; vykresli(); uloz();
}));
[['osy', 'osy'], ['okraje', 'okraje']].forEach(([id, k]) => $(id).addEventListener('change', e => { nast[k] = e.target.checked; obnovViditelnost(); vykresli(); uloz(); }));
$('pruhZap').addEventListener('change', e => { nast.pruhZap = e.target.checked; prekresliPozdeji(true); uloz(); });
$('pruhBarva').addEventListener('input', e => { nast.pruhBarva = e.target.value; nast.pruhZap = true; obnovUpravy(); prekresliPozdeji(); uloz(); });
$('btnPruhBila').onclick = () => { nast.pruhBarva = '#ffffff'; nast.pruhZap = true; obnovUpravy(); prekresliPozdeji(true); uloz(); };
$('btnPipeta').onclick = () => prepniPipetu();
function prepniPipetu(zap) {
  pipeta = zap === undefined ? !pipeta : zap;
  if (pipeta && !obr) { pipeta = false; zprava('Nejdřív nahraj předlohu.'); }
  scena.classList.toggle('pipeta', pipeta);
  obnovUpravy(); vykresli();
  if (pipeta) zprava('🎯 Klepni do předlohy na barvu, která má zmizet');
}
/** Pipeta: barva původní předlohy (po ořezu a zrcadlení, před úpravami) pod bodem scény. */
function naberBarvu(p) {
  const Hs = J.homografie(zobrazeneScena(), J.obdelnik(cw, ch));
  const q = Hs && J.promitni(Hs, p);
  prepniPipetu(false);
  if (!q || q.x < 0 || q.y < 0 || q.x >= cw || q.y >= ch) { zprava('Klepni přímo do předlohy.'); return; }
  const d = zdroj.getContext('2d', { willReadFrequently: true }).getImageData(Math.floor(q.x), Math.floor(q.y), 1, 1).data;
  if (d[3] < 10) { zprava('Tohle místo už je průhledné.'); return; }
  nast.pruhBarva = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
  nast.pruhZap = true;
  obnovUpravy(); prekresliPozdeji(true); uloz();
  zprava('Barva ' + nast.pruhBarva + ' je teď průhledná');
}
$('barva').addEventListener('input', e => { nast.barva = e.target.value; obnovUpravy(); obnovViditelnost(); prekresliPozdeji(); uloz(); });
$('pruhlednost').addEventListener('input', e => nastavPruhlednost(+e.target.value));

// ---------- vstupy obrázku ----------
$('soubor').addEventListener('change', e => { const f = e.target.files[0]; if (f) nactiSoubor(f); e.target.value = ''; });
$('fotak').addEventListener('change', e => { const f = e.target.files[0]; if (f) nactiSoubor(f); e.target.value = ''; });
scena.addEventListener('dragover', e => { e.preventDefault(); scena.classList.add('preta'); });
scena.addEventListener('dragleave', () => scena.classList.remove('preta'));
scena.addEventListener('drop', e => {
  e.preventDefault(); scena.classList.remove('preta');
  const soubory = [...(e.dataTransfer.files || [])];
  const proj = soubory.find(f => /\.json$/i.test(f.name));
  if (proj) return importujProjekt(proj);
  const f = soubory.find(f => f.type.startsWith('image/'));
  if (f) nactiSoubor(f); else zprava('Přetáhni sem soubor s obrázkem.');
});
document.addEventListener('paste', e => {
  const it = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.type.startsWith('image/'));
  if (it) { e.preventDefault(); nactiSoubor(it.getAsFile()); }
});
async function zeSchranky() {
  try {
    for (const polozka of await navigator.clipboard.read()) {
      const typ = polozka.types.find(t => t.startsWith('image/'));
      if (typ) { nactiSoubor(await polozka.getType(typ)); return; }
    }
    zprava('Ve schránce není obrázek.');
  } catch (e) { zprava('Schránku se nepodařilo přečíst – zkus Ctrl+V.'); }
}

// ---------- projekty ----------
async function nahled() {
  const s = Math.min(1, 240 / Math.max(platno.width, platno.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(platno.width * s)); c.height = Math.max(1, Math.round(platno.height * s));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(platno, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
}
function stavProjektu() {
  const n = {}; KLICE_PROJEKTU.forEach(k => { n[k] = JSON.parse(JSON.stringify(nast[k])); });
  return { nast: n, umisteni: { W, H, rohyRef: zaokr(rohyRef), papir: papir ? { rohy: zaokr(papir.rohy) } : null }, pole };
}
async function ulozProjekt(jako) {
  if (!obr) { zprava('Nejdřív nahraj předlohu.'); return; }
  let nazev = projektNazev;
  if (jako || !projektId) {
    nazev = await Dialog.zeptej('Název projektu', projektNazev || 'Kresba ' + new Date().toLocaleDateString('cs-CZ'));
    if (!nazev || !nazev.trim()) return;
    nazev = nazev.trim();
  }
  const id = jako || !projektId ? P.noveId() : projektId;
  let puvodni = null;
  if (id === projektId) { try { puvodni = await P.nacti(id); } catch (e) { /* nový */ } }
  const p = { id, nazev, vytvoreno: puvodni ? puvodni.vytvoreno : Date.now(), upraveno: Date.now(), obrazek: blobPredlohy, nahled: await nahled(), kroky, ...stavProjektu() };
  try { await P.uloz(p); projektId = id; projektNazev = nazev; uloz(); zprava('💾 Uloženo: ' + nazev); }
  catch (e) { chyba('Projekt se nepodařilo uložit: ' + (e && e.message || e)); }
}
async function otevriProjekt(p) {
  // nejdřív obrázek – když nejde otevřít, nic dalšího se nemění
  const id = ++idNacteni;
  const dek = await dekoduj(p.obrazek);
  if (!dek) return false;
  if (id !== idNacteni) { URL.revokeObjectURL(dek.img.src); return false; }
  if (p.nast) prevedStare(p.nast);
  // zkalibrovaný papír leží tam, kde leží teď – jeho formát zůstává (jinak by mm projektu sedly na cizí body)
  const formatTed = papir ? { format: nast.format, orientace: nast.orientace, vlastni: nast.vlastni } : null;
  KLICE_PROJEKTU.forEach(k => { if (p.nast && k in p.nast) nast[k] = JSON.parse(JSON.stringify(p.nast[k])); });
  if (formatTed) Object.assign(nast, formatTed);
  nast.orez = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, nast.orez);
  nast.vlastni = Object.assign({ w: 210, h: 297 }, nast.vlastni);
  const um = p.umisteni || {};
  let rohy = null;
  if (um.papir) {
    // poloha v mm; aktuální kalibrace má přednost (papír leží tam, kde leží teď)
    if (!papir) papir = { rohy: keStredu(um.papir.rohy, um.W, um.H) };
    rohy = um.rohyRef;
  } else if (um.rohyRef) rohy = keStredu(um.rohyRef, um.W, um.H);
  prvniKalibrace = false; obnovR();
  if (rohy && !um.papir && papir) rohy = rohy.map(naRef);
  pole = p.pole || { i: 0, j: 0 };
  historie.length = budoucnost.length = 0; obnovHistorii();
  obnovUpravy(); obnovPapirUI(); obnovViditelnost();
  const ok = pouzijObrazek(dek, { rohy });
  if (ok) nastavKroky(p.kroky && Array.isArray(p.kroky.seznam) && p.kroky.seznam.length && p.kroky.seznam.every(k => k && typeof k.svg === 'string') ? { ...p.kroky, i: Math.max(0, Math.min(p.kroky.seznam.length - 1, p.kroky.i | 0)) } : null);
  if (ok) { projektId = p.id || null; projektNazev = p.nazev || ''; uloz(); }
  return ok;
}
let urlNahledu = [];
async function ukazProjekty() {
  const s = $('seznamProjektu'); s.innerHTML = '';
  urlNahledu.forEach(u => URL.revokeObjectURL(u)); urlNahledu = [];
  let seznam = [];
  try { seznam = await P.seznam(); } catch (e) { s.innerHTML = '<p class="prazdne">Úložiště projektů není dostupné.</p>'; }
  if (!seznam.length && !s.innerHTML) s.innerHTML = '<p class="prazdne">Zatím žádné uložené projekty. Rozpracovanou kresbu ulož přes 💾 Projekt → Uložit projekt.</p>';
  for (const p of seznam) {
    const k = document.createElement('div');
    k.className = 'pk' + (p.id === projektId ? ' aktivni' : '');
    const img = document.createElement('img');
    img.alt = p.nazev;
    if (p.nahled) { const u = URL.createObjectURL(p.nahled); urlNahledu.push(u); img.src = u; }
    const otevri = async () => { $('dlgProjekty').close(); if (await otevriProjekt(p)) zprava('📂 ' + p.nazev); };
    img.onclick = otevri;
    const n = document.createElement('div'); n.className = 'nazev'; n.textContent = p.nazev;
    const d = document.createElement('div'); d.className = 'datum'; d.textContent = new Date(p.upraveno).toLocaleString('cs-CZ');
    const a = document.createElement('div'); a.className = 'akce';
    const tl = (text, titulek, fn) => { const b = document.createElement('button'); b.className = 'tl'; b.textContent = text; b.title = titulek; b.onclick = fn; a.appendChild(b); };
    tl('📂', 'Otevřít', otevri);
    tl('✎', 'Přejmenovat', async () => {
      const nn = await Dialog.zeptej('Nový název projektu', p.nazev);
      if (!nn || !nn.trim()) return;
      p.nazev = nn.trim(); p.upraveno = Date.now();
      try { await P.uloz(p); } catch (er) { chyba('Projekt se nepodařilo přejmenovat: ' + (er && er.message || er)); return; }
      if (p.id === projektId) { projektNazev = p.nazev; uloz(); }
      ukazProjekty();
    });
    tl('🗑', 'Smazat', async () => {
      if (!(await Dialog.potvrd('Smazat projekt „' + p.nazev + '“?'))) return;
      try { await P.smaz(p.id); } catch (er) { chyba('Projekt se nepodařilo smazat: ' + (er && er.message || er)); return; }
      if (p.id === projektId) { projektId = null; uloz(); }
      ukazProjekty();
    });
    k.append(img, n, d, a); s.appendChild(k);
  }
  const dlg = $('dlgProjekty'); if (!dlg.open) dlg.showModal();
}
$('projektyZavrit').onclick = () => $('dlgProjekty').close();
$('dlgProjekty').addEventListener('close', () => { urlNahledu.forEach(u => URL.revokeObjectURL(u)); urlNahledu = []; });
async function exportujProjekt() {
  if (!obr) { zprava('Nejdřív nahraj předlohu.'); return; }
  const nazev = projektNazev || 'kresba';
  const data = { typ: 'obkreslovani-projekt', verze: 1, nazev, ...stavProjektu(), kroky, obrazek: await P.naDataUrl(blobPredlohy) };
  P.stahni(new Blob([JSON.stringify(data)], { type: 'application/json' }), P.jmenoSouboru(nazev, '.obkres.json'));
}
async function importujProjekt(soubor) {
  try {
    const o = JSON.parse(await soubor.text());
    if (!o || o.typ !== 'obkreslovani-projekt' || !o.obrazek) throw new Error('Tohle není projekt obkreslování.');
    if ($('dlgProjekty').open) $('dlgProjekty').close();
    if (await otevriProjekt({ ...o, id: null, obrazek: P.zDataUrl(o.obrazek) })) {
      projektNazev = o.nazev || ''; uloz();
      zprava('⤒ Načteno „' + (o.nazev || '') + '“ – ulož ho přes 💾 Uložit projekt');
    }
  } catch (e) { chyba('Soubor se nepodařilo načíst: ' + (e && e.message || e)); }
}
$('souborProjektu').addEventListener('change', e => { const f = e.target.files[0]; if (f) importujProjekt(f); e.target.value = ''; });
async function novyProjekt() {
  if (obr && !(await Dialog.potvrd('Začít nový projekt? Neuložené změny rozpracované kresby se zahodí.'))) return;
  await odebrat(true);
  nast.orez = { l: 0, t: 0, r: 0, b: 0 }; pole = { i: 0, j: 0 };
  historie.length = budoucnost.length = 0; obnovHistorii(); obnovUpravy(); uloz();
}

// ---------- snímek a časosběr ----------
async function snimekKamery(max) {
  if (!proud || !video.videoWidth) { zprava('Zapni kameru 📷 – snímek se bere z jejího obrazu.'); return null; }
  const vw = video.videoWidth, vh = video.videoHeight;
  const c = document.createElement('canvas'); c.width = vw; c.height = vh;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(video, 0, 0);
  if (papir) {
    const { w, h } = rozmerPapiru();
    const Hm = J.homografie(J.obdelnik(w, h), papir.rohy.map(scenaNaVideo));
    if (Hm) {
      const px = Math.min(max / Math.max(w, h), 8);
      const s = J.srovnejPapir(g.getImageData(0, 0, vw, vh).data, vw, vh, Hm, w, h, px);
      const o = document.createElement('canvas'); o.width = s.w; o.height = s.h;
      o.getContext('2d').putImageData(new ImageData(s.data, s.w, s.h), 0, 0);
      o.sken = true; o.pxNaMm = px;
      return o;
    }
  }
  const k = Math.min(1, max / Math.max(vw, vh));
  const o = document.createElement('canvas'); o.width = Math.round(vw * k); o.height = Math.round(vh * k);
  const og = o.getContext('2d');
  if (nast.zrcKamera) { og.translate(o.width, 0); og.scale(-1, 1); }
  og.drawImage(c, 0, 0, o.width, o.height);
  return o;
}
function obnovZaznamUI() {
  const s = Z.stav();
  $('btnCasosber').setAttribute('aria-pressed', s.bezi);
  $('btnCasosber').classList.toggle('nahrava', s.bezi);
  $('zaznamInfo').hidden = !s.bezi && !s.pocet;
  $('zaznamText').textContent = (s.bezi ? '⏺ ' + s.text + ' · ' : '⏸ ') + s.pocet + ' sn.';
  $('btnVideo').disabled = $('btnZahodit').disabled = !s.pocet;
}
Z.init({
  snimek: snimekKamery,
  porovnani: pxNaMm => (papir && obr && rohyRef ? { platno, rohy: zobrazeneRef().map(p => ({ x: p.x * pxNaMm, y: p.y * pxNaMm })) } : null),
  zprava, priZmene: obnovZaznamUI
});
setInterval(() => { if (Z.stav().bezi) obnovZaznamUI(); }, 1000);
async function zahoditCasosber() {
  if (Z.stav().pocet && !(await Dialog.potvrd('Zahodit ' + Z.stav().pocet + ' snímků časosběru?'))) return;
  Z.zahodit();
}

// ---------- displej ----------
let zamekDispleje = null, zadostDispleje = false;
const chciDisplej = () => !!(nast.drzet && !document.hidden && (proud || obr));
async function drzDisplej() {
  if (chciDisplej()) {
    if (zamekDispleje || zadostDispleje || !('wakeLock' in navigator)) return;
    zadostDispleje = true;   // jediná rozběhnutá žádost – souběžná volání by zamkla dvakrát
    try {
      const z = await navigator.wakeLock.request('screen');
      zamekDispleje = z;
      z.addEventListener('release', () => { if (zamekDispleje === z) zamekDispleje = null; });
    } catch (e) { zamekDispleje = null; }
    zadostDispleje = false;
    if (!chciDisplej()) drzDisplej();   // mezitím už nechci → uvolnit
  } else if (zamekDispleje) {
    const z = zamekDispleje; zamekDispleje = null;
    try { await z.release(); } catch (e) { /* už uvolněný */ }
  }
}
function celaObrazovka() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => zprava('Celá obrazovka tu není dostupná.'));
  else zprava('Celá obrazovka tu není dostupná.');
}
function prepniCisty(zap) {
  cisty = zap === undefined ? !cisty : zap;
  document.body.classList.toggle('cisty', cisty);
  $('vratitUI').hidden = !cisty;
  zavriNabidky();
  if (cisty) zprava('Ovládání vrátíš ☰ vlevo nahoře nebo klávesou Esc');
}
function projektor() {
  if (proud) vypniKameru();
  nast.pozadi = 'cerna';
  if (nast.rezim === 'original' || nast.rezim === 'seda') nast.rezim = 'obrys';
  nast.barva = '#ffffff';
  nastavPruhlednost(100);
  obnovUpravy(); obnovKameruUI(); obnovViditelnost(); prekresliPozdeji(true); uloz();
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  prepniCisty(true);
  zprava('📽 Projektor: obraz na zdi srovnej ⬚ Rohy předlohy (P), ovládání vrátíš Esc', 5000);
}

// ---------- příkazy ----------
const otocO = st => { if (rohyRef) { zapamatuj(); zmenRef(J.kolemBodu(stredZobrazene(), 1, st * Math.PI / 180)); } };
const PRIKAZY = {
  otevrit: () => $('soubor').click(),
  vyfotit: () => $('fotak').click(),
  schranka: zeSchranky,
  ukazka,
  odebrat: () => odebrat(false),
  uprava: () => prepniPanel('panelUprava'),
  rozmer: () => prepniPanel('panelRozmer'),
  kamera: () => (proud ? (obnovitKameru = false, vypniKameru()) : zapniKameru(nast.kameraId)),
  prepnoutKameru: prepniKameru,
  zmrazit,
  zrcKamera: () => { nast.zrcKamera = !nast.zrcKamera; obnovKameruUI(); resetPosun(); uloz(); },
  svitilna,
  zamekOstreni,
  kalibrace: prepniKalibraci,
  najdiPapir,
  zrusKalibraci,
  papirOkraj: () => prepni('papirOkraj'),
  pravitko: () => prepni('pravitko'),
  cmMrizka: () => prepni('cmMrizka'),
  hlidat: () => prepni('hlidat'),
  dorovnavat: () => prepni('dorovnavat'),
  zamek: prepniZamek,
  perspektiva: prepniPerspektivu,
  zpet, znovu,
  zrusPerspektivu: () => { if (rohyRef) { zapamatuj(); nastavZobrazeneRef(J.bezPerspektivy(zobrazeneRef(), cw, ch)); vykresli(); uloz(); } },
  prizpusobit: () => { if (rohyRef) { zapamatuj(); nastavZobrazeneRef(cilPrizpusobeni(false)); vykresli(); uloz(); } },
  vyplnit: () => { if (rohyRef) { zapamatuj(); nastavZobrazeneRef(cilPrizpusobeni(true)); vykresli(); uloz(); } },
  naStred: () => {
    if (!rohyRef) return;
    zapamatuj();
    const c = stredZobrazene(), cil = papir ? (s => ({ x: s.w / 2, y: s.h / 2 }))(rozmerPapiru()) : { x: W / 2, y: H / 2 };
    zmenRef(p => ({ x: p.x + cil.x - c.x, y: p.y + cil.y - c.y }));
  },
  narovnat: () => { if (rohyRef) { zapamatuj(); zmenRef(J.kolemBodu(stredZobrazene(), 1, -J.rozmery(zobrazeneRef()).uhel)); } },
  otocVpravo: () => otocO(90),
  otocVlevo: () => otocO(-90),
  zvetsit: () => { if (rohyRef) { zapamatuj(); zmenRef(J.kolemBodu(stredZobrazene(), 1.1, 0)); } },
  zmensit: () => { if (rohyRef) { zapamatuj(); zmenRef(J.kolemBodu(stredZobrazene(), 1 / 1.1, 0)); } },
  polePoPoli: prepniPole,
  poleDalsi: () => posunPole(1),
  krokDalsi: () => posunKrok(1),
  krokPredchozi: () => posunKrok(-1),
  polePredchozi: () => posunPole(-1),
  ztmavit: () => { nast.ztmavit = !nast.ztmavit; obnovUpravy(); vykresli(); uloz(); },
  uchyty: () => { nast.uchyty = !nast.uchyty; obnovUpravy(); vykresli(); uloz(); },
  popisky: () => { nast.popisky = !nast.popisky; obnovUpravy(); vykresli(); uloz(); },
  snimek: () => Z.vyfot(),
  casosber: () => { Z.prepni(+nast.interval); if (Z.stav().bezi) zprava(proud ? '⏺ Časosběr běží – snímek každých ' + nast.interval + ' s' : '⏺ Časosběr čeká na kameru'); },
  video: () => Z.otevriVideo(),
  zahoditCasosber,
  celaObrazovka,
  cisty: () => prepniCisty(),
  projektor,
  drzet: () => { nast.drzet = !nast.drzet; $('prepDrzet').setAttribute('aria-pressed', nast.drzet); drzDisplej(); uloz(); },
  ovladac: () => { nast.ovladac = !nast.ovladac; $('prepOvladac').setAttribute('aria-pressed', nast.ovladac); $('spodni').hidden = !nast.ovladac; uloz(); },
  skryt: () => { skryto = !skryto; obnovViditelnost(); },
  napoveda: () => { const d = $('napoveda'); if (!d.open) d.showModal(); },
  novyProjekt,
  projekty: ukazProjekty,
  ulozProjekt: () => ulozProjekt(false),
  ulozProjektJako: () => ulozProjekt(true),
  exportProjektu: exportujProjekt,
  importProjektu: () => $('souborProjektu').click(),
  vychozi: async () => {
    if (window.Dialog && !(await Dialog.potvrd('Vrátit stránku do výchozího stavu? Smaže se kalibrace papíru, ořez, poloha a rozpracovaná předloha. Uložené projekty zůstanou.'))) return;
    clearTimeout(casUlozeni); ulozeniVypnuto = true;
    vypniKameru(true);
    try { localStorage.removeItem(KLIC); } catch (e) { /* nic */ }
    await P.smazPosledni(); await P.ulozKroky(null);
    location.reload();
  }
};
function prikaz(id) {
  zavriNabidky();
  if (id.startsWith('pozadi:')) { nast.pozadi = id.slice(7); obnovKameruUI(); uloz(); return; }
  const f = PRIKAZY[id]; if (f) f();
}
$('napovedaZavrit').onclick = () => $('napoveda').close();
$('interval').addEventListener('change', e => { nast.interval = +e.target.value; uloz(); if (Z.stav().bezi) { Z.stop(); Z.start(nast.interval); } });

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
  const b = e.target.closest('[data-prikaz]');
  if (b && !b.disabled) { e.stopPropagation(); return prikaz(b.dataset.prikaz); }
  if (!e.target.closest('.nabidka')) zavriNabidky();
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.nabidka, [data-nabidka]')) zavriNabidky(); });
addEventListener('resize', zavriNabidky);

// ---------- klávesy ----------
document.addEventListener('keydown', e => {
  const cil = e.target && e.target.closest ? e.target : document.body;
  if (cil.closest('input, select, textarea') || document.querySelector('dialog[open]')) return;
  const k = e.key;
  if (e.ctrlKey || e.metaKey) {
    const kl = k.toLowerCase();
    if (kl === 'z' && !e.shiftKey) { e.preventDefault(); return zpet(); }
    if (kl === 'y' || (kl === 'z' && e.shiftKey)) { e.preventDefault(); return znovu(); }
    if (kl === 's') { e.preventDefault(); return ulozProjekt(false); }
    return;
  }
  if (e.altKey) return;
  if (k === 'Escape') {
    if (pipeta) return prepniPipetu(false);
    if (cisty) return prepniCisty(false);
    zavriNabidky();
    if (kalibrace) return dokonciKalibraci();
    PANELY.forEach(p => { if (!$(p).hidden) prepniPanel(p, false); });
    return;
  }
  const mapa = {
    o: 'otevrit', k: 'kamera', l: 'zamek', p: 'perspektiva', u: 'uprava', f: 'celaObrazovka', v: 'skryt', c: 'kalibrace', r: 'rozmer',
    g: 'polePoPoli', n: 'poleDalsi', b: 'polePredchozi', s: 'snimek', t: 'casosber', z: 'zmrazit', j: 'cisty', F1: 'napoveda',
    PageDown: 'poleDalsi', PageUp: 'polePredchozi', '.': 'krokDalsi', ',': 'krokPredchozi'
  };
  const id = mapa[k] || mapa[k.toLowerCase()];
  if (id) { e.preventDefault(); return prikaz(id); }
  if (k === 'h' || k === 'H') { if (!e.repeat) { blik = true; obnovViditelnost(); } return; }
  if (/^[1-9]$/.test(k)) return nastavPruhlednost(+k * 10);
  if (k === ')' || (k === '0' && e.shiftKey)) return nastavPruhlednost(100);
  if (k === '0' || k === 'Home') { e.preventDefault(); return nast.zamceno || prikaz('prizpusobit'); }
  if (nast.zamceno && /^(Arrow|q|e|Q|E|\+|-|=)/.test(k)) { zprava('🔒 Poloha je zamčená'); return; }
  const krok = e.shiftKey ? 40 : 4;
  const posun = (dx, dy) => { e.preventDefault(); if (!e.repeat) zapamatuj(); posunVScene(dx, dy); };
  switch (k) {
    case 'ArrowLeft': return posun(-krok, 0);
    case 'ArrowRight': return posun(krok, 0);
    case 'ArrowUp': return posun(0, -krok);
    case 'ArrowDown': return posun(0, krok);
    case '+': case '=': return prikaz('zvetsit');
    case '-': return prikaz('zmensit');
    case 'q': case 'Q': return otocO(e.shiftKey ? -15 : -1);
    case 'e': case 'E': return otocO(e.shiftKey ? 15 : 1);
  }
});
document.addEventListener('keyup', e => { if (e.key === 'h' || e.key === 'H') blikVyp(); });
addEventListener('blur', blikVyp);   // H podržené a přepnutí okna – keyup už nepřijde
document.addEventListener('visibilitychange', () => { if (document.hidden) blikVyp(); });

// ---------- start ----------
$('btnCela').disabled = !document.fullscreenEnabled;
$('prepDrzet').setAttribute('aria-pressed', !!nast.drzet);
$('prepOvladac').setAttribute('aria-pressed', !!nast.ovladac);
$('spodni').hidden = !nast.ovladac;
$('interval').value = String(nast.interval);
// obnovení rozpracované práce (i ze starší verze stránky, která ukládala jen `poloha`)
(function obnovUmisteni() {
  const um = ulozeneUmisteni;
  if (um && um.papir && um.papir.rohy) { papir = { rohy: keStredu(um.papir.rohy, um.W, um.H) }; obnovR(); }
  // starší uložení mohlo mít orientaci, která nesedí k tvaru bodů (předloha pak byla zdeformovaná)
  if (papir) orientaceZTvaru();
})();
obnovUpravy(); obnovKameruUI(); obnovZamek(); obnovViditelnost(); obnovPapirUI(); obnovHistorii(); obnovZaznamUI(); vykresli();
P.posledni().then(async blob => {
  if (await nactiPredanou()) return;
  const k = await P.kroky();
  if (k && blob && !obr && !idNacteni) nastavKroky(k, true);
  if (!blob || obr || idNacteni) return;   // uživatel mezitím nahrál vlastní obrázek
  const um = ulozeneUmisteni, stara = ulozenaPoloha;
  let rohy = null;
  if (um && um.rohyRef) rohy = um.papir ? um.rohyRef : keStredu(um.rohyRef, um.W, um.H);
  else if (stara && stara.rohy) rohy = keStredu(stara.rohy, stara.W, stara.H);
  await nactiObrazek(blob, { ulozit: false, rohy });
}).catch(() => {}).finally(() => { startHotov = true; uloz(); });
setTimeout(() => { if (!startHotov) { startHotov = true; } }, 5000);   // pojistka, kdyby úložiště neodpovědělo
window.addEventListener('pagehide', () => { ulozHned(); vypniKameru(true); });

// pro testy: stav bez sahání do uzávěru
window.__obkres = { stav: () => ({ rohyRef, papir, cw, ch, W, H, kalibrace, poleRezim, pole, projektId, kroky: kroky && { i: kroky.i, n: kroky.seznam.length }, historie: historie.length }), naScenu, naRef, zobrazeneScena, zobrazeneRef };
})();
