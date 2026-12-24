/* Dechové cvičení – výpočty bez DOM (DECH): techniky, poloha v rytmu, délka sezení, historie.
   Všechno se počítá z uplynulého času, nic se nesčítá po snímcích, takže rytmus neujíždí. */
(function (koren) {
'use strict';
/* fáze: [druh, sekundy]; druhy: nadech, prinadech (krátké dotažení), zadrz, vydech, pauza (zádrž po výdechu) */
const TECHNIKY = [
  { id: 'vyrovnany', nazev: 'Vyrovnaný dech', rytmus: '5 – 5', faze: [['nadech', 5], ['vydech', 5]], delka: { typ: 'min', n: 5 },
    popis: 'Stejně dlouhý nádech a výdech, šest dechů za minutu. Dobrý začátek: nic se nezadržuje.',
    vime: 'Pomalý dech kolem šesti za minutu během cvičení zvětšuje přirozené kolísání tepu. Ve velké studii z roku 2023 ale lidem ulevil stejně jako klidné dýchání dvanáctkrát za minutu.' },
  { id: 'dlouhy', nazev: 'Dlouhý výdech', rytmus: '4 – 6', faze: [['nadech', 4], ['vydech', 6]], delka: { typ: 'min', n: 5 },
    popis: 'Výdech je o kousek delší než nádech. Hodí se večer nebo když potřebuješ zpomalit.',
    vime: 'Při výdechu se tep přirozeně mírně zpomaluje. Jestli je delší výdech lepší než stejně dlouhý, studie spolehlivě neukázaly.' },
  { id: 'ctverec', nazev: 'Čtverec', rytmus: '4 – 4 – 4 – 4', faze: [['nadech', 4], ['zadrz', 4], ['vydech', 4], ['pauza', 4]], delka: { typ: 'min', n: 4 },
    popis: 'Čtyři stejné strany: nádech, zádrž, výdech, zádrž. Pravidelnost pomáhá udržet pozornost u dechu.',
    vime: 'Ve studii z roku 2023 lidé po měsíci pěti minut denně hlásili o něco lepší náladu. Zádrže nejsou nutné, klidně je vynech.' },
  { id: '478', nazev: '4-7-8', rytmus: '4 – 7 – 8', faze: [['nadech', 4], ['zadrz', 7], ['vydech', 8]], delka: { typ: 'cykly', n: 4 },
    popis: 'Nádech nosem, dlouhá zádrž a pomalý výdech pusou. Na začátek stačí čtyři cykly; důležitý je poměr, ne sekundy.',
    vime: 'Techniku zpopularizoval lékař Andrew Weil. Že by uspávala, zatím spolehlivě doloženo není – mnoha lidem je ale příjemná.' },
  { id: 'povzdech', nazev: 'Dvojitý nádech', rytmus: '2 + 1 – 6', faze: [['nadech', 2], ['prinadech', 1], ['vydech', 6]], delka: { typ: 'min', n: 5 },
    popis: 'Fyziologický povzdech: nádech nosem, ještě krátce dotáhnout a dlouze vydechnout pusou.',
    vime: 'V jedné menší studii (2023) se lidem po měsíci pěti minut denně zlepšila nálada víc než při meditaci; úzkost klesla v obou skupinách podobně.' },
  { id: 'vlastni', nazev: 'Vlastní rytmus', rytmus: '', faze: null, delka: { typ: 'min', n: 5 },
    popis: 'Nastav si délku každé části podle sebe. Dech má být pohodlný, ne na výkon.', vime: '' },
];
const VLASTNI = { nadech: 4, zadrz: 0, vydech: 6, pauza: 0 };
const MEZE = { nadech: [2, 10], zadrz: [0, 10], vydech: [2, 14], pauza: [0, 10] };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const technika = id => TECHNIKY.find(t => t.id === id) || TECHNIKY[0];

function faze(id, vlastni, tempo) {
  const t = technika(id), k = clamp(+tempo || 1, 0.5, 2);
  if (t.id !== 'vlastni') return t.faze.map(([d, s]) => ({ druh: d, s: s * k }));
  const v = Object.assign({}, VLASTNI, vlastni), out = [];
  for (const d of ['nadech', 'zadrz', 'vydech', 'pauza']) {
    const s = clamp(Number.isFinite(+v[d]) ? +v[d] : VLASTNI[d], MEZE[d][0], MEZE[d][1]);
    if (s > 0) out.push({ druh: d, s });
  }
  return out;
}
const cyklus = f => f.reduce((a, x) => a + x.s, 0);
const zadrzuje = f => f.some(x => x.druh === 'zadrz' || x.druh === 'pauza');

/* naplnění plic 0–1 na začátku a konci každé části */
function hladiny(f) {
  const ma2 = f.some(x => x.druh === 'prinadech'); let h = 0;
  return f.map(x => { const z = h; if (x.druh === 'nadech') h = ma2 ? 0.76 : 1; else if (x.druh === 'prinadech') h = 1; else if (x.druh === 'vydech') h = 0; return [z, h]; });
}
/* měkký rozběh a doběh, uprostřed téměř stálá rychlost */
const prubeh = u => u + (0.5 - 0.5 * Math.cos(Math.PI * u) - u) * 0.8;

/* kde v rytmu jsem po t sekundách: {cyklus, i, druh, u (0–1), zbyva (s), dech (0–1)} */
function stav(f, t) {
  const c = cyklus(f), tt = Math.max(0, t), k = Math.floor(tt / c + 1e-9);
  let r = Math.max(0, tt - k * c), i = 0;
  while (i < f.length - 1 && r >= f[i].s - 1e-9) { r -= f[i].s; i++; }
  const u = clamp(r / f[i].s, 0, 1), [a, b] = hladiny(f)[i];
  return { cyklus: k, i, druh: f[i].druh, u, zbyva: Math.max(0, f[i].s - r), dech: a + (b - a) * prubeh(u), vCyklu: (tt - k * c) / c };
}
/* délka sezení na celé cykly – konec nikdy neutne výdech */
function delka(f, d) {
  const c = cyklus(f), n = d.typ === 'cykly' ? Math.max(1, Math.round(d.n)) : Math.max(1, Math.ceil(d.n * 60 / c - 0.02));
  return { cyklu: n, sekund: n * c };
}
/* lomená čára rytmu pro ukazatel: body [podíl cyklu, naplnění] */
function krivka(f, kroku) {
  const c = cyklus(f), n = kroku || 60, b = [];
  for (let i = 0; i <= n; i++) b.push([i / n, i === n ? 0 : stav(f, i / n * c).dech]);
  return b;
}

/* ---------- historie: {dny: {'2026-12-24': [sekund, sezení]}} ---------- */
const denKlic = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function historie(o) {
  const h = { dny: {} };
  if (o && o.dny && typeof o.dny === 'object') for (const k in o.dny) { const v = o.dny[k]; if (/^\d{4}-\d\d-\d\d$/.test(k) && Array.isArray(v) && v[0] > 0) h.dny[k] = [+v[0], Math.max(1, +v[1] || 1)]; }
  return h;
}
function pridej(h, datum, sekund) {
  if (!(sekund >= 20)) return h;                 // omylem spuštěné se nepočítá
  const k = denKlic(datum), z = h.dny[k] || (h.dny[k] = [0, 0]); z[0] += Math.round(sekund); z[1]++;
  const vse = Object.keys(h.dny).sort(); while (vse.length > 400) delete h.dny[vse.shift()];
  return h;
}
function souhrn(h, dnes) {
  const dny = []; let celkem = 0, sezeni = 0;
  for (let i = 13; i >= 0; i--) { const d = new Date(dnes.getFullYear(), dnes.getMonth(), dnes.getDate() - i, 12), v = h.dny[denKlic(d)]; dny.push({ den: denKlic(d), datum: d, s: v ? v[0] : 0, n: v ? v[1] : 0 }); }
  for (const k in h.dny) { celkem += h.dny[k][0]; sezeni += h.dny[k][1]; }
  return { dny, celkem, sezeni, dnes: dny[13].s };
}
const API = { TECHNIKY, VLASTNI, MEZE, technika, faze, cyklus, zadrzuje, hladiny, stav, delka, krivka, historie, pridej, souhrn, denKlic, clamp };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else koren.DECH = API;
})(typeof window !== 'undefined' ? window : globalThis);
