/* Pexeso – jádro bez DOM (window.PEXESO; testuje se v node: _test/pexeso_test.js).
   Obrázková položka: { k:'vlaky/parni', cs, en, obr:url }, textová dvojice: { k, a, b }.
   Dvojice ze dvou různých obrázků má navíc cs2, en2, obr2; vtyp:'nazev' = dvojici tvoří vždy obrázek a název.
   Líc karty: { t:'obr', p, d } (d = 1: druhý obrázek) nebo { t:'txt', text }. Karta ve hře: { par, str, lic, stav, kdo }. */
(function (G) {
'use strict';
const SKRYTA = 0, OTOCENA = 1, NALEZENA = 2;
const VELIKOSTI = [12, 16, 20, 24, 30, 36, 48, 64];
const PAPIRY = { A4: [210, 297], A3: [297, 420], A5: [148, 210], Letter: [215.9, 279.4] };

/* ---------- náhoda ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function zamichej(pole, r) {
  const v = pole.slice();
  for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
  return v;
}

/* ---------- sady z pravidel ---------- */
const PISMENA = 'A B C Č D Ď E F G H I J K L M N O P Q R Ř S Š T Ť U V W X Y Z Ž'.split(' ');
const pismena = () => PISMENA.map(x => ({ k: 'pismena/' + x, a: x, b: x.toLocaleLowerCase('cs') }));
/* Násobilka: výsledek se nesmí opakovat (2×6 a 3×4 by byly dvě možné dvojice), proto na každý součin jediný příklad. */
function nasobilka(r) {
  const podle = new Map();
  for (let a = 2; a <= 10; a++) for (let b = 2; b <= 10; b++) { const s = a * b; if (!podle.has(s)) podle.set(s, []); podle.get(s).push([a, b]); }
  return [...podle].map(([s, m]) => { const [a, b] = m[Math.floor(r() * m.length)]; return { k: 'nasobilka/' + s, a: a + ' × ' + b, b: String(s) }; });
}
/* Sčítání a odčítání do 100, každý výsledek jen jednou. */
function pocitani(r) {
  return zamichej(Array.from({ length: 91 }, (_, i) => i + 5), r).slice(0, 40).map(s => {
    const plus = r() < .5, m = plus ? 1 + Math.floor(r() * (s - 1)) : 1 + Math.floor(r() * (100 - s));
    return { k: 'pocitani/' + s, a: plus ? (s - m) + ' + ' + m : (s + m) + ' − ' + m, b: String(s) };
  });
}
/* „pes = dog“, jeden řádek = jedna dvojice; oddělovač = ; tabulátor nebo pomlčka s mezerami */
function zTextu(text, predpona) {
  const dvojice = [], chybne = [], mam = new Set();
  String(text || '').split(/\r?\n/).forEach((r, i) => {
    if (!r.trim()) return;
    const m = r.split(/\s*(?:=|;|\t|\s[–—-]\s)\s*/).map(x => x.trim()).filter(Boolean);
    if (m.length !== 2) { chybne.push(i + 1); return; }
    const kl = [norm(m[0]), norm(m[1])];
    if (mam.has(kl[0]) || mam.has(kl[1])) { chybne.push(i + 1); return; }   // opakované slovo = nejednoznačná dvojice
    kl.forEach(x => mam.add(x));
    dvojice.push({ k: (predpona || 'text') + '/' + i, a: m[0], b: m[1] });
  });
  return { dvojice, chybne };
}

/* ---------- výběr dvojic ---------- */
const norm = s => String(s).trim().toLocaleLowerCase('cs');
function podoby(p) { return (p.a !== undefined ? [p.a, p.b] : [p.cs, p.en, p.cs2, p.en2]).filter(Boolean).map(norm); }
/* Vybere n položek, ze všech sad pokud možno stejně; stejně pojmenované věci (jablko ze dvou sad) vezme jen jednou. */
function vyber(sady, n, r) {
  const fronty = zamichej(sady.filter(s => s.length), r).map(s => zamichej(s, r)), mam = new Set(), v = [];
  while (v.length < n && fronty.some(f => f.length)) for (const f of fronty) {
    if (v.length >= n) break;
    while (f.length) {
      const p = f.pop(), po = podoby(p);
      if (po.some(x => mam.has(x))) continue;
      po.forEach(x => mam.add(x)); v.push(p); break;
    }
  }
  return v;
}
const dostupne = sady => vyber(sady, Infinity, rng(1)).length;
/* Dvě strany dvojice. typ: obrazek | nazev | cizi | slova; jazyk = jazyk stránky (cs/en) */
function strany(p, typ, jazyk) {
  const txt = s => ({ t: 'txt', text: s }), obr = { t: 'obr', p }, druhy = p.obr2 ? { t: 'obr', p, d: 1 } : obr;
  if (typ === 'obrazek' && p.vtyp) typ = p.vtyp;
  if (p.a !== undefined) return [txt(p.a), txt(p.b)];
  const moje = (jazyk === 'cs' ? p.cs : p.en) || p.cs || p.en, cizi = jazyk === 'cs' ? p.en : p.cs;
  if (typ === 'obrazek' || !moje) return [obr, druhy];
  if (typ === 'nazev' || !cizi || norm(cizi) === norm(moje)) return [obr, txt(moje)];
  return typ === 'slova' ? [txt(moje), txt(cizi)] : [obr, txt(cizi)];
}
const obrLice = l => (l.d ? l.p.obr2 : l.p.obr);
/* Jméno v daném jazyce: strana 0 | 1, bez strany obě („Kuře – Slepice“) */
function jmeno(p, jazyk, strana) {
  const v = d => { const c = p['cs' + d], e = p['en' + d]; return (jazyk === 'cs' ? c : e) || c || e || ''; };
  if (strana !== undefined || !p.obr2) return v(strana ? '2' : '');
  return [v(''), v('2')].filter((x, i, a) => x && a.indexOf(x) === i).join(' – ');
}
function balicek(polozky, typ, jazyk, r) {
  const k = [];
  polozky.forEach((p, par) => strany(p, typ, jazyk).forEach((lic, str) => k.push({ par, str, lic, stav: SKRYTA, kdo: -1 })));
  return zamichej(k, r);
}

/* ---------- hra ---------- */
function novaHra(karty, hracu) {
  return { karty, hracu: hracu || 1, naTahu: 0, skore: Array(hracu || 1).fill(0), tahy: 0, otocene: [], videne: {}, zbytecne: 0, serie: 0, nejSerie: 0, konec: false };
}
/* Otočí kartu. Vrací null (nejde), 'prvni', 'shoda', 'konec' nebo 'vedle' (pak je potřeba zavolat zakryj()). */
function otoc(h, i) {
  const k = h.karty[i];
  if (h.konec || !k || k.stav !== SKRYTA || h.otocene.length >= 2) return null;
  const mate = h.karty.findIndex((x, j) => j !== i && x.par === k.par);
  k.stav = OTOCENA; h.otocene.push(i);
  if (h.otocene.length === 1) { h.znalPrvni = !!h.videne[i]; h.znalDruhou = !!h.videne[mate]; h.videne[i] = 1; return 'prvni'; }
  const a = h.karty[h.otocene[0]]; h.tahy++;
  if (a.par === k.par) {
    a.stav = k.stav = NALEZENA; a.kdo = k.kdo = h.naTahu; h.skore[h.naTahu]++; h.otocene = []; h.videne[i] = 1;
    h.nejSerie = Math.max(h.nejSerie, ++h.serie);
    if (h.karty.every(x => x.stav === NALEZENA)) { h.konec = true; return 'konec'; }
    return 'shoda';
  }
  if (h.znalDruhou || h.videne[i]) h.zbytecne++;   // druhá do dvojice už byla vidět, nebo se zbytečně otočila známá karta
  h.videne[i] = 1; h.serie = 0;
  return 'vedle';
}
function zakryj(h) {
  if (h.otocene.length !== 2) return false;
  h.otocene.forEach(i => { h.karty[i].stav = SKRYTA; }); h.otocene = []; h.naTahu = (h.naTahu + 1) % h.hracu;
  return true;
}
function vitezove(h) { const m = Math.max(...h.skore); return h.skore.map((s, i) => (s === m ? i : -1)).filter(i => i >= 0); }

/* ---------- počítačový soupeř ----------
   Pamatuje si, co bylo otočeno (kýmkoli): zapamatuje s pravděpodobností `vstipi`, po každém tahu zapomene s `zapomene`. */
const UROVNE = { lehky: { vstipi: .35, zapomene: .2 }, stredni: { vstipi: .7, zapomene: .07 }, tezky: { vstipi: .95, zapomene: .015 }, dokonaly: { vstipi: 1, zapomene: 0 } };
function videl(pamet, i, par, u, r) { if (pamet[i] === undefined && r() < UROVNE[u].vstipi) pamet[i] = par; }
function zapomen(pamet, u, r) { for (const i of Object.keys(pamet)) if (r() < UROVNE[u].zapomene) delete pamet[i]; }
function tahPocitace(h, pamet, r) {
  const skryte = h.karty.map((k, i) => (k.stav === SKRYTA ? i : -1)).filter(i => i >= 0), nahodne = v => v[Math.floor(r() * v.length)];
  const nezname = skryte.filter(i => pamet[i] === undefined);
  if (h.otocene.length) {
    const par = h.karty[h.otocene[0]].par, m = skryte.find(i => pamet[i] === par);
    return m !== undefined ? m : nahodne(nezname.length ? nezname : skryte);
  }
  const podle = {};
  for (const i of skryte) { const p = pamet[i]; if (p === undefined) continue; if (podle[p] !== undefined) return i; podle[p] = i; }
  return nahodne(nezname.length ? nezname : skryte);
}

/* ---------- hodnocení ----------
   Průměr tahů při dokonalé paměti: (3 − 2 ln 2)·n + 7/8 − 2 ln 2 (Velleman, Warrington 2013) */
const idealne = n => Math.max(n, (3 - 2 * Math.LN2) * n + 7 / 8 - 2 * Math.LN2);
function hvezdy(n, tahy) { const p = tahy / idealne(n); return p <= 1.3 ? 3 : p <= 1.9 ? 2 : 1; }

/* ---------- stůl: kolik sloupců, aby byly karty co největší ---------- */
function stul(n, w, h, mezera) {
  let nej = null;
  for (let s = 2; s <= n; s++) {
    const r = Math.ceil(n / s), v = Math.min((w - mezera * (s - 1)) / s, (h - mezera * (r - 1)) / r), prazdne = s * r - n, b = v * (1 - .15 * prazdne);
    if (v > 0 && (!nej || b > nej.b + 1e-9)) nej = { sloupcu: s, radku: r, strana: v, b };
  }
  return nej || { sloupcu: Math.ceil(Math.sqrt(n)), radku: Math.ceil(n / Math.ceil(Math.sqrt(n))), strana: 20, b: 0 };
}

/* ---------- archy k tisku (mm) ----------
   o: { papir, naSirku, okraj, karta, mezera, zahlavi } → mřížka vystředěná na listu, aby rub lícoval */
function arch(o) {
  let [w, h] = PAPIRY[o.papir] || PAPIRY.A4; if (o.naSirku) [w, h] = [h, w];
  const z = o.zahlavi || 0, k = o.karta, m = o.mezera, E = 1e-6;
  const s = Math.max(0, Math.floor((w - 2 * o.okraj + m + E) / (k + m))), r = Math.max(0, Math.floor((h - 2 * o.okraj - 2 * z + m + E) / (k + m)));   // místo na záhlaví je i dole: mřížka zůstane uprostřed
  const x0 = (w - s * k - (s - 1) * m) / 2, y0 = (h - r * k - (r - 1) * m) / 2, mista = [];
  for (let j = 0; j < r; j++) for (let i = 0; i < s; i++) mista.push({ x: x0 + i * (k + m), y: y0 + j * (k + m), s: i, r: j });
  return { w, h, sloupcu: s, radku: r, naList: s * r, x0, y0, mista };
}
/* Největší karta (po 0,5 mm), se kterou se n karet vejde na daný počet listů; zkusí obě orientace. */
function nejvetsiKarta(n, listu, o) {
  for (let k = 120; k >= 12; k -= .5) for (const naSirku of [false, true]) if (arch({ ...o, naSirku, karta: k }).naList * listu >= n) return { karta: k, naSirku };
  return null;
}
/* Pořadí míst na rubu: list se otočí kolem dlouhé nebo krátké hrany. */
function zrcadlo(a, hrana) {
  const svisle = (hrana !== 'kratka') === (a.h >= a.w);   // true = prohodí se sloupce
  return a.mista.map(p => a.mista.find(q => (svisle ? q.r === p.r && q.s === a.sloupcu - 1 - p.s : q.s === p.s && q.r === a.radku - 1 - p.r)));
}

/* ---------- text na kartu ----------
   mer(text) = šířka textu písmem velikosti 1; vrátí největší velikost a řádky, které se vejdou do w × h */
function vsad(text, w, h, mer, max) {
  const slova = String(text).split(/\s+/).filter(Boolean), VR = 1.16;
  const lam = v => {
    const r = []; let t = '';
    for (const s of slova) { if (mer(s) * v > w) return null; const z = t ? t + ' ' + s : s; if (mer(z) * v <= w) t = z; else { r.push(t); t = s; } }
    if (t) r.push(t);
    return r.length * v * VR <= h ? r : null;
  };
  let a = 0, b = max || h, nej = null;
  if ((nej = lam(b))) return { vel: b, radky: nej, vr: VR };
  for (let i = 0; i < 24; i++) { const c = (a + b) / 2, r = lam(c); if (r) { a = c; nej = r; } else b = c; }
  return { vel: a, radky: nej || [String(text)], vr: VR };
}

const API = { SKRYTA, OTOCENA, NALEZENA, VELIKOSTI, PAPIRY, UROVNE, rng, zamichej, pismena, nasobilka, pocitani, zTextu, vyber, dostupne, strany, obrLice, jmeno, balicek, novaHra, otoc, zakryj, vitezove, videl, zapomen, tahPocitace, idealne, hvezdy, stul, arch, nejvetsiKarta, zrcadlo, vsad };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else G.PEXESO = API;
})(typeof window !== 'undefined' ? window : globalThis);
