/* Malovaný les – jádro bez DOM: náhoda ze seedu, šum, barvy, nastavení, kompozice a růst stromů.
   Jednotky obrazu: kratší strana = 1000, počátek vlevo nahoře. Na velikosti v pixelech nic nezávisí,
   takže náhled i velký export jsou tentýž obraz. Používá stránka, worker (malba.js) i node test. */
(function (root) {
'use strict';

// ── náhoda a šum ────────────────────────────────────────────
function hash(s) {
  let h = 2166136261;
  s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}
/* Generátor (mulberry32) s pomocníky; každá vrstva obrazu má vlastní, aby změna trávy nehnula stromy. */
function nahoda(klic) {
  let a = hash(klic);
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.mezi = (x, y) => x + (y - x) * r();
  r.cele = (x, y) => Math.floor(x + (y - x + 1) * r());
  r.vyber = p => p[Math.floor(r() * p.length)];
  r.pul = () => (r() < .5 ? -1 : 1);
  r.gauss = () => (r() + r() + r() + r() - 2) * .866;   // σ ≈ 0,5
  return r;
}
function sum2(klic) {
  const s = hash(klic);
  const mriz = (x, y) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + s | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const f = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
    const a = mriz(xi, yi), b = mriz(xi + 1, yi), c = mriz(xi, yi + 1), d = mriz(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  f.fbm = (x, y, n = 3) => { let v = 0, a = .5, z = 0; for (let i = 0; i < n; i++) { v += a * f(x + i * 17.3, y - i * 9.1); z += a; a *= .5; x *= 2; y *= 2; } return v / z; };
  return f;
}
const mez = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const hladce = (a, b, x) => { const t = mez((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ── barvy ───────────────────────────────────────────────────
const zHex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const naHex = c => '#' + c.map(v => Math.round(mez(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const michej = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = c => 'rgb(' + (mez(c[0], 0, 255) | 0) + ',' + (mez(c[1], 0, 255) | 0) + ',' + (mez(c[2], 0, 255) | 0) + ')';
const svetlost = (c, k) => k >= 0 ? michej(c, [255, 250, 235], k) : michej(c, [12, 10, 14], -k);
function prechod(barvy, t) {
  t = mez(t, 0, 1) * (barvy.length - 1);
  const i = Math.min(barvy.length - 2, Math.floor(t));
  return barvy.length < 2 ? barvy[0] : michej(barvy[i], barvy[i + 1], t - i);
}
function posunBarvu(c, dh, ks, dl) {   // odstín °, sytost ×, světlost −1…1
  let [r, g, b] = c.map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0, l = (mx + mn) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = ((h * 60 + dh) % 360 + 360) % 360; s = mez(s * ks, 0, 1); l = dl >= 0 ? l + (1 - l) * dl : l * (1 + dl);
  const q = (1 - Math.abs(2 * l - 1)) * s, x = q * (1 - Math.abs((h / 60) % 2 - 1)), m = l - q / 2;
  [r, g, b] = h < 60 ? [q, x, 0] : h < 120 ? [x, q, 0] : h < 180 ? [0, q, x] : h < 240 ? [0, x, q] : h < 300 ? [x, 0, q] : [q, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

/* Palety. nebe = barevná pole pozadí, zaves = svislé pruhy nad obzorem, stuhy = světelné stuhy,
   kura = od nejtmavší po nejsvětlejší, listi, zeme (od obzoru dolů), trava, voda, cesta, mlha, svetlo. */
const PALETY = [
  { id: 'soumrak', nazev: 'Podzimní soumrak', nebe: ['#8b7f97', '#c98a86', '#e0708c', '#e39a5c', '#efb02e', '#d98a3a', '#cf7f86', '#8fa39c'], zaves: ['#d8527f', '#e8788f', '#e9a05a', '#c96a86'],
    stuhy: ['#3f9c98', '#5fb3a8', '#a9b13a'], kura: ['#1d1814', '#3d2a1c', '#7a3f1c', '#bb5a1f', '#d9973a'], listi: ['#d98f1f', '#b8661c', '#c9a92e', '#a8432a'],
    zeme: ['#5b7f3c', '#2f7a58', '#4c9582', '#3d8a7c', '#5a6b5c'], trava: ['#1d5e45', '#2f7f4a', '#7f9a2e', '#c0b43a'], voda: ['#33506a', '#5b7f92', '#4f9a8c'], cesta: ['#5a3d2a', '#8f5a38', '#b98a5a'], mlha: '#f1ebe2', svetlo: '#fff3d6' },
  { id: 'zlaty', nazev: 'Zlatý podzim', nebe: ['#e8c46a', '#f0b23c', '#f3d08a', '#e58f3a', '#d9743a', '#f2dca6', '#b9c49a'], zaves: ['#f0b040', '#e07f32', '#f6d27a', '#c9622e'],
    stuhy: ['#f7e6a8', '#cfd6a0', '#f2c25a'], kura: ['#201712', '#46301f', '#6f4a2a', '#a06a35', '#d3a35e'], listi: ['#f0b020', '#e0801c', '#c9501f', '#f4cf4a'],
    zeme: ['#a8873a', '#8a7a34', '#9a6a2c', '#7d5a2c', '#5e4a2c'], trava: ['#6f6a24', '#9a8a2c', '#c9a63a', '#e0c45a'], voda: ['#3f5a66', '#7a8a78', '#c79a4a'], cesta: ['#6a4526', '#a0703a', '#d3a662'], mlha: '#fdf2d8', svetlo: '#fff2c0' },
  { id: 'jaro', nazev: 'Jarní svítání', nebe: ['#bfe0e6', '#d9ecd2', '#f6d7dc', '#f3c6d3', '#fbe9c6', '#a9d3dd', '#cfe3b0'], zaves: ['#cfe6a8', '#f4c8d4', '#e6f0c4', '#a9d6c4'],
    stuhy: ['#ffffff', '#f7b9cc', '#a7dcd2'], kura: ['#2a211e', '#54413a', '#7d6350', '#a58a6c', '#cfb996'], listi: ['#9cc84a', '#c3dc6a', '#7fb24a', '#f7c4d4'],
    zeme: ['#9cc65a', '#7ab456', '#5fa362', '#6fae7a', '#86b48a'], trava: ['#3f8a45', '#63ab45', '#9ccb4c', '#d5e27a'], voda: ['#4f8fae', '#86bfcf', '#a9d9cf'], cesta: ['#8a6a4c', '#b8966c', '#dcc49a'], mlha: '#ffffff', svetlo: '#fffbe0' },
  { id: 'leto', nazev: 'Letní zeleň', nebe: ['#8fc3c9', '#b9d8a0', '#dfe59a', '#f1e7a6', '#7fb0a4', '#a5c66a', '#6ea58c'], zaves: ['#cfdc74', '#8fbc5c', '#f0e6a0', '#5f9c6c'],
    stuhy: ['#f4f3b8', '#6fc3b4', '#d5e66a'], kura: ['#17160f', '#33291b', '#5c4427', '#86683a', '#b79a60'], listi: ['#4f8a2c', '#7fae35', '#a9c843', '#2f6a35'],
    zeme: ['#6d9a3a', '#4a8740', '#3a7548', '#2f6a4c', '#47684a'], trava: ['#1f5a33', '#3a7d35', '#75a634', '#bccb4a'], voda: ['#1f5a66', '#3f8a86', '#7ab89a'], cesta: ['#6a5232', '#9a7c4a', '#cdb47c'], mlha: '#f2f7e6', svetlo: '#fffbd0' },
  { id: 'zima', nazev: 'Zimní ticho', nebe: ['#c3ced9', '#dfe4ea', '#b0bfd0', '#d8cfdc', '#eedfd8', '#9fb2c6', '#cdd9e2'], zaves: ['#e8dfe6', '#c3d0e0', '#f3e6dc', '#aebfd4'],
    stuhy: ['#ffffff', '#a8c8dc', '#dcd2ec'], kura: ['#17181d', '#2f3038', '#4c4a50', '#746e70', '#a9a4a4'], listi: ['#f4f7fb', '#dde6f0', '#c6d4e4', '#a8b9cc'],
    zeme: ['#dfe7ef', '#eef2f6', '#cfdbe7', '#dce5ee', '#b9c8d8'], trava: ['#8a8f88', '#a9a894', '#c9c6b0', '#e8ecef'], jehlici: ['#1f3438', '#36504f', '#5f7a7a', '#e6edf3', '#ffffff'], voda: ['#3d566e', '#6d8aa2', '#a9c0d0'], cesta: ['#a9b4c0', '#cbd5df', '#eef2f6'], mlha: '#ffffff', svetlo: '#fff6e8' },
  { id: 'noc', nazev: 'Měsíční noc', nebe: ['#16203f', '#22386a', '#2f5688', '#1b2c55', '#3f6c98', '#2c3f78', '#4a4a8c'], zaves: ['#35639a', '#253f78', '#5b83b0', '#3a3a7c'],
    stuhy: ['#9fd0e8', '#6fb0d8', '#8f8fd8'], kura: ['#07090f', '#11151f', '#1f2838', '#36486a', '#6d8fb4'], listi: ['#1f3a5c', '#2f5a7c', '#4a7f9c', '#16294a'],
    zeme: ['#1f4a5c', '#173a50', '#1f4f5f', '#143048', '#0f2238'], trava: ['#0d2530', '#164048', '#2a6464', '#5f9a94'], voda: ['#152c50', '#2f5a88', '#7fb0d0'], cesta: ['#2a3044', '#4a5470', '#8595b0'], mlha: '#cfe2f2', svetlo: '#eaf4ff' },
  { id: 'sen', nazev: 'Purpurový sen', nebe: ['#5a3f8a', '#8a4fa8', '#c85fa8', '#e88ab4', '#6a6ac8', '#4a86c0', '#f0b0a8'], zaves: ['#d84fa0', '#8f4fc0', '#f08fb8', '#5f5fc8'],
    stuhy: ['#5fe0d8', '#f8d070', '#f090e0'], kura: ['#150f22', '#2f1d48', '#57306f', '#8f4a94', '#d88ab8'], listi: ['#e85fa0', '#a85fd0', '#f8a0b8', '#5f70d8'],
    zeme: ['#4f4a98', '#3f6aa0', '#357f98', '#4a4f90', '#38306c'], trava: ['#2a2a68', '#3f5aa0', '#4fa0a8', '#c07fd0'], voda: ['#30408c', '#5f80c8', '#70d0d0'], cesta: ['#4a2f60', '#805088', '#c890b8'], mlha: '#f4e4fa', svetlo: '#fff0fa' },
  { id: 'ohen', nazev: 'Ohnivý les', nebe: ['#4a1a18', '#8f2a1a', '#d84a1a', '#f08020', '#f8b838', '#a8321f', '#f05a28'], zaves: ['#f86a20', '#c02f1c', '#fbb440', '#8a1f1c'],
    stuhy: ['#ffe080', '#ff9a40', '#d83a50'], kura: ['#0f0a0a', '#24120f', '#4f1f14', '#94381a', '#ee8a30'], listi: ['#f05a1c', '#f8a028', '#c02818', '#ffd050'],
    zeme: ['#7a2f1a', '#5a241a', '#8f401c', '#42201a', '#2a1614'], trava: ['#3a1814', '#7a2c18', '#c85a20', '#f8b040'], voda: ['#401c28', '#8f3a28', '#f09038'], cesta: ['#3a1f1a', '#783c22', '#c87a3c'], mlha: '#fbdcb8', svetlo: '#fff0b0' },
  { id: 'mlha', nazev: 'Mlžné ráno', nebe: ['#b9bdb6', '#d3d2c6', '#a3aeab', '#c9c3b4', '#dcd8cc', '#94a3a2', '#bfb6aa'], zaves: ['#e2ddd0', '#aab4b0', '#cfc4b2', '#98a5a4'],
    stuhy: ['#eef0ea', '#8fb0aa', '#cdc9a8'], kura: ['#1e1f1f', '#343432', '#514e48', '#787064', '#a59c8a'], listi: ['#8f8f6a', '#aaa27a', '#77806a', '#b89a6a'],
    zeme: ['#8c9680', '#79887a', '#6d7f78', '#7f8b84', '#5f6d69'], trava: ['#3f4f45', '#5f7058', '#8a9470', '#b9b690'], voda: ['#4f6266', '#82969a', '#b4c0bc'], cesta: ['#6a6258', '#928878', '#bfb4a0'], mlha: '#f6f6f1', svetlo: '#fffaf0' },
  { id: 'tyrkys', nazev: 'Tyrkysové pralesní šero', nebe: ['#0f4a50', '#1f7a78', '#4fb0a0', '#a8d890', '#2a5f70', '#f0d870', '#187068'], zaves: ['#60c8a8', '#1f8a88', '#d8e880', '#0f5a68'],
    stuhy: ['#c8f8d8', '#f8e070', '#60d8e0'], kura: ['#0a1212', '#15261f', '#2f4a30', '#587038', '#a0b050'], listi: ['#1f7a4a', '#58a840', '#a8d048', '#0f5a50'],
    zeme: ['#1f7058', '#18605a', '#208070', '#104a50', '#0c383f'], trava: ['#0a3a34', '#177050', '#58a040', '#c8e060'], voda: ['#0c404c', '#208888', '#80e0c8'], cesta: ['#30382a', '#606a40', '#a8a868'], mlha: '#e0faf0', svetlo: '#fdffd8' },
  { id: 'sepie', nazev: 'Sépiová kresba', nebe: ['#d8c4a0', '#c4a880', '#e6d8ba', '#b09068', '#ecdfc6', '#a88860', '#d0b890'], zaves: ['#e6d4b0', '#b89870', '#cdb084', '#987a54'],
    stuhy: ['#f4ead4', '#a08058', '#d8c090'], kura: ['#1c130c', '#38281a', '#5c422a', '#866440', '#b8946a'], listi: ['#7a5a38', '#9a7850', '#b89868', '#5c4028'],
    zeme: ['#a08258', '#8c6e48', '#9a7a52', '#7a5e3c', '#604830'], trava: ['#3f2c1a', '#644a2c', '#92744a', '#c4a87a'], voda: ['#6a543c', '#a08c6c', '#d0bc98'], cesta: ['#7a5c3c', '#aa8a60', '#d8c09a'], mlha: '#f8f0de', svetlo: '#fffaea' },
  { id: 'inkoust', nazev: 'Inkoust a krev', nebe: ['#d8d6d2', '#bcbab8', '#eceae6', '#a09e9e', '#d0c8c6', '#f4f2ee', '#8a888a'], zaves: ['#b8282c', '#d8d4d0', '#8f8c8c', '#e8584c'],
    stuhy: ['#c0282c', '#f8f6f2', '#605e62'], kura: ['#08080a', '#161618', '#2a292c', '#48464a', '#7f7c80'], listi: ['#c4242a', '#8f181f', '#e04a42', '#2a292c'],
    zeme: ['#8a8888', '#6c6a6c', '#9c9a98', '#504e52', '#38363a'], trava: ['#141416', '#38363a', '#6c6a6c', '#b03034'], voda: ['#303036', '#727076', '#c4c2c0'], cesta: ['#58565a', '#94928f', '#d4d0ca'], mlha: '#ffffff', svetlo: '#ffffff' }
];
/* role barev, které jde v panelu přebarvit ručně */
const ROLE = [['nebe', 'Pozadí'], ['zaves', 'Pruhy nad obzorem'], ['stuhy', 'Stuhy světla'], ['kura', 'Kůra stromů'], ['listi', 'Listí'], ['zeme', 'Zem'], ['trava', 'Tráva'], ['voda', 'Voda'], ['cesta', 'Cesta']];

// ── druhy stromů ────────────────────────────────────────────
const STROMY = [
  { id: 'krouceny', nazev: 'Kroucený', ikona: '🌳' }, { id: 'dub', nazev: 'Dub', ikona: '🌰' }, { id: 'javor', nazev: 'Javor', ikona: '🍁' },
  { id: 'briza', nazev: 'Bříza', ikona: '🤍' }, { id: 'vrba', nazev: 'Vrba', ikona: '🌿' }, { id: 'sakura', nazev: 'Kvetoucí', ikona: '🌸' },
  { id: 'smrk', nazev: 'Smrk', ikona: '🌲' }, { id: 'borovice', nazev: 'Borovice', ikona: '🟠' }, { id: 'topol', nazev: 'Topol', ikona: '🔥' }, { id: 'souska', nazev: 'Souška', ikona: '🪵' },
  { id: 'jablon', nazev: 'Jabloň', ikona: '🍎' }, { id: 'pinie', nazev: 'Pinie', ikona: '⛱️' }, { id: 'banaty', nazev: 'Baobab', ikona: '🏺' }, { id: 'spirala', nazev: 'Strom života', ikona: '🌀' }, { id: 'houba', nazev: 'Obří houba', ikona: '🍄' },
  { id: 'palma', nazev: 'Palma', ikona: '🌴' }, { id: 'cypris', nazev: 'Cypřiš', ikona: '🕯️' }, { id: 'bambus', nazev: 'Bambus', ikona: '🎋' }, { id: 'bonsaj', nazev: 'Bonsaj', ikona: '🪴' }, { id: 'jerab', nazev: 'Jeřabina', ikona: '🔴' }, { id: 'vistarie', nazev: 'Vistárie', ikona: '💜' }
];
/* tvar: k = kroucení ×, h = výška ×, w = tloušťka ×, kmen = podíl kmene, roz = rozevření, list = přirozené olistění 0–1, zuz = zúžení kmene */
const TVARY = {
  krouceny: { k: 1, h: 1.08, w: 1, kmen: .34, roz: 1, list: 0 },
  dub: { k: .75, h: .95, w: 1.35, kmen: .24, roz: 1.2, list: .75 },
  javor: { k: .35, h: 1, w: .8, kmen: .34, roz: .85, list: 1 },
  briza: { k: .22, h: 1.15, w: .42, kmen: .7, roz: .7, list: .55 },
  vrba: { k: .6, h: .85, w: 1.15, kmen: .32, roz: 1, list: .6 },
  sakura: { k: .85, h: .85, w: .85, kmen: .26, roz: 1.15, list: 1 },
  smrk: { k: .05, h: 1.15, w: .5, kmen: 1, roz: 1, list: 1 },
  borovice: { k: .25, h: 1.15, w: .6, kmen: .68, roz: 1.25, list: 1 },
  topol: { k: .1, h: 1.2, w: .5, kmen: 1, roz: .4, list: 1 },
  souska: { k: .7, h: .8, w: .95, kmen: .45, roz: 1, list: 0 },
  jablon: { k: .7, h: .78, w: .9, kmen: .25, roz: 1.2, list: 1 },
  pinie: { k: .35, h: 1.1, w: .62, kmen: .68, roz: 1.3, list: 1 },
  banaty: { k: .3, h: .85, w: 2.2, kmen: .5, roz: 1.3, list: .5 },
  spirala: { k: .55, h: .95, w: 1.05, kmen: .34, roz: 1.2, list: .3 },
  houba: { k: .45, h: .62, w: 1.1, kmen: .8, roz: 1, list: 0 },
  palma: { k: .5, h: .95, w: .42, kmen: .8, roz: 1, list: 1 },
  cypris: { k: .06, h: 1.12, w: .4, kmen: 1, roz: .3, list: 1 },
  bambus: { k: .12, h: 1.1, w: .5, kmen: 1, roz: 1, list: 1 },
  bonsaj: { k: 1.5, h: .66, w: .95, kmen: .55, roz: 1.35, list: 1 },
  jerab: { k: .45, h: .88, w: .62, kmen: .32, roz: 1, list: 1 },
  vistarie: { k: .95, h: .82, w: 1.1, kmen: .3, roz: 1.25, list: .8 }
};

// ── nastavení ───────────────────────────────────────────────
const FORMATY = [['2:3', 'Na výšku 2 : 3', 2 / 3], ['3:4', 'Na výšku 3 : 4', 3 / 4], ['a4v', 'Papír A na výšku', 210 / 297], ['1:1', 'Čtverec', 1], ['a4s', 'Papír A na šířku', 297 / 210], ['3:2', 'Na šířku 3 : 2', 1.5], ['16:9', 'Tapeta 16 : 9', 16 / 9], ['21:9', 'Panorama 21 : 9', 21 / 9], ['9:19', 'Telefon 9 : 19,5', 9 / 19.5]];
const TVARY_CESTY = [['cesta', '⬆️ Jedna cesta'], ['rozcesti', '🔱 Rozcestí'], ['krizovatka', '✚ Křižovatka'], ['tun', '⚪ Tůň'], ['mokrina', '〰️ Mokřina'], ['serpentina', '🐍 Klikatá'], ['okruh', '⭕ Dvě ramena'], ['jezero', '🏞️ Jezero v dálce'], ['ostrov', '🏝️ Tůň s ostrovem'], ['nic', '🌾 Bez cesty']];
const POVRCHY = [['voda', '💧 Voda'], ['hlina', '🟤 Hlína'], ['dlazba', '🪨 Kameny'], ['listi', '🍂 Listí'], ['trava', '🌱 Vyšlapaná tráva'], ['pisek', '🏖️ Písek'], ['prkna', '🪵 Dřevěný chodník'], ['schody', '🪜 Kamenné schody'], ['koleje', '🚂 Koleje']];
const SKLADBY = [['brana', 'Brána – stromy rámují střed'], ['alej', 'Alej podél cesty'], ['vlevo', 'Těžiště vlevo'], ['vpravo', 'Těžiště vpravo'], ['soliter', 'Jeden velký strom'], ['volne', 'Volně rozeseté']];
const SVETLA = [['zadne', 'Rozptýlené'], ['slunce', '☀️ Slunce'], ['mesic', '🌕 Měsíc']];
const RAMY = [['nic', 'Bez okraje'], ['platno', 'Okraj plátna'], ['pasparta', 'Bílá pasparta'], ['ram', 'Dřevěný rám'], ['zlaty', 'Zlatý rám'], ['oval', 'Oválný výřez'], ['kruh', 'Kruhový výřez'], ['okno', 'Gotické okno']];
const TECHNIKY = [['olej', '🖌️ Olej'], ['impasto', '🧈 Impasto'], ['akvarel', '💧 Akvarel'], ['pastel', '🖍️ Pastel'], ['body', '🔵 Pointilismus'], ['kresba', '✒️ Detailní kresba'], ['vitraz', '🪟 Vitráž'], ['mozaika', '🔷 Mozaika'], ['linoryt', '⬛ Linoryt']];
const OVZDUSI = [['paprsky', '🌤️ Paprsky'], ['svetlusky', '✨ Světlušky'], ['snezeni', '❄️ Sněžení'], ['dest', '🌧️ Déšť'], ['okvetni', '🌸 Okvětní lístky']];
const DOPLNKY = [['rozcestnik', '🪧 Rozcestník'], ['lavka', '🌉 Lávka'], ['kameny', '🪨 Balvany'], ['lucerny', '🏮 Lucerny'], ['chaloupka', '🏠 Chaloupka'], ['poutnik', '🚶 Poutník'], ['houby', '🍄 Houby'], ['ptaci', '🐦 Ptáci'],
  ['plot', '🚧 Dřevěný plot'], ['lavicka', '🪑 Lavička'], ['studna', '🪣 Studna'], ['ohniste', '🔥 Ohniště'], ['lodka', '🛶 Loďka'], ['houpacka', '🎠 Houpačka na větvi'], ['dvirka', '🚪 Dvířka ve stromě'], ['menhiry', '🗿 Kamenný kruh'], ['brana', '⛩️ Kamenná brána'],
  ['stan', '⛺ Stan'], ['kaplicka', '✝️ Boží muka'], ['strasak', '👒 Strašák'], ['snehulak', '⛄ Sněhulák'], ['uly', '🐝 Úly'], ['baliky', '🟡 Balíky slámy'], ['domek', '🛖 Dům na stromě'], ['most', '🌁 Kamenný most']];
const NEBESA = [['mraky', '☁️ Mraky'], ['hvezdy', '⭐ Hvězdy'], ['duha', '🌈 Duha'], ['zare', '🌌 Polární záře'], ['balon', '🎈 Balon'], ['kometa', '☄️ Padající hvězda'], ['vir', '🌀 Vír hvězd'], ['blesk', '⚡ Blesk'], ['lampiony', '🏮 Létající lampiony'], ['drak', '🪁 Papírový drak']];
/* druhy trávy: hust = počet trsů ×, ks = stébel v trsu, vys, sir, ohyb ×, klasy = podíl stébel s klasem, pop = stébla v popředí; puvodni = kresba z prvních verzí (staré odkazy) */
const TRAVNIKY = [['louka', '🌿 Louka'], ['vysoka', '🌾 Vysoká'], ['kratka', '🟩 Krátká'], ['trsy', '🌱 Trsy'], ['klasy', '🌾 S klasy'], ['puvodni', '〰️ Řídká (původní)']];

const ZVIRATA = [['jelen', '🦌 Jelen'], ['liska', '🦊 Liška'], ['zajic', '🐇 Zajíci'], ['vlk', '🐺 Vlci'], ['sova', '🦉 Sova'], ['havran', '🐦‍⬛ Havrani'], ['medved', '🐻 Medvěd'], ['jezek', '🦔 Ježek'], ['volavka', '🪶 Volavka'], ['kachny', '🦆 Kachny'], ['motyli', '🦋 Motýli'],
  ['srny', '🫎 Srny'], ['kun', '🐎 Kůň'], ['jednorozec', '🦄 Jednorožec'], ['divocak', '🐗 Divočáci'], ['veverka', '🐿️ Veverka'], ['labute', '🦢 Labutě'], ['zaba', '🐸 Žába'], ['netopyri', '🦇 Netopýři']];
const PODROST = [['kapradi', '🌿 Kapradí'], ['kvety', '🌼 Květy'], ['brectan', '🍃 Břečťan'], ['kmen', '🪵 Padlý kmen'], ['rakosi', '🎋 Rákosí'], ['maky', '🌺 Vlčí máky'], ['kere', '🫐 Keře s bobulemi'], ['leknin', '🪷 Lekníny'], ['slunecnice', '🌻 Slunečnice'], ['levandule', '🪻 Levandule'], ['dyne', '🎃 Dýně'], ['parezy', '🟫 Pařezy']];
const VYHLED = [['hory', '🏔️ Hory'], ['zricenina', '🏰 Zřícenina'], ['vodopad', '💦 Vodopád'], ['mlyn', '🌬️ Větrný mlýn'], ['vesnice', '⛪ Vesnice'], ['majak', '🗼 Maják'], ['sopka', '🌋 Sopka'], ['viadukt', '🚂 Viadukt s vlakem'], ['zamek', '🏯 Pohádkový zámek']];

const VYCHOZI = {
  seed: 'sova-14', zamky: { pozadi: '', stromy: '', cesta: '' }, format: '2:3',
  cesta: { tvar: 'cesta', povrch: 'voda', sirka: 45, vinuti: 45, vetve: 2, rozevreni: 55, odlesky: 55, body: null },
  stromy: { druhy: ['krouceny'], skladba: 'brana', pocet: 5, velikost: 70, krouceni: 60, vetveni: 65, listi: 8, zilky: 70, koreny: 45, dalka: 45, seznam: null },
  krajina: { obzor: 66, kopce: 0, trava: 60, mlha: 50, spad: 20, svetlo: 'zadne', ovzdusi: [], vyhled: [], obdobi: '', doba: '', nebe: [], travnik: 'louka' },
  barvy: { paleta: 'soumrak', odstin: 0, sytost: 100, jas: 0, kontrast: 18, vlastni: null },
  malba: { technika: 'olej', sila: 65, stetec: 50, vlneni: 55, stuhy: 50, zaves: 55, platno: 45, plasticita: 50, ram: 'platno', podpis: '' },
  doplnky: [], zvirata: [], podrost: [], umisteni: null
};
const MEZE = {
  cesta: { sirka: [5, 100], vinuti: [0, 100], vetve: [2, 4], rozevreni: [10, 100], odlesky: [0, 100] },
  stromy: { pocet: [0, 14], velikost: [10, 100], krouceni: [0, 100], vetveni: [10, 100], listi: [0, 100], zilky: [0, 100], koreny: [0, 100], dalka: [0, 100] },
  krajina: { obzor: [35, 85], kopce: [0, 100], trava: [0, 100], mlha: [0, 100], spad: [0, 100] },
  barvy: { odstin: [-180, 180], sytost: [0, 180], jas: [-50, 50], kontrast: [0, 100] },
  malba: { sila: [0, 100], stetec: [10, 100], vlneni: [0, 100], stuhy: [0, 100], zaves: [0, 100], platno: [0, 100], plasticita: [0, 100] }
};
/* vlastní formát „50x70“ v cm (poměr stran nejvýš 4 : 1) → [š, v], jinak null */
function pomerCm(f) { const m = /^(\d{1,3}(?:\.\d)?)x(\d{1,3}(?:\.\d)?)$/.exec(f); if (!m) return null; const a = +m[1], b = +m[2]; return a >= 5 && b >= 5 && a <= 500 && b <= 500 && Math.max(a / b, b / a) <= 4 ? [a, b] : null; }
const klon = o => JSON.parse(JSON.stringify(o));
const obsahuje = (seznam, id) => seznam.some(x => (Array.isArray(x) ? x[0] : x.id) === id);

/* Srovná cokoli (odkaz, soubor, starší uložený stav) na platné nastavení. */
function normalizuj(v) {
  const s = klon(VYCHOZI), je = x => x && typeof x === 'object' && !Array.isArray(x);
  if (!je(v)) return s;
  if (v.seed !== undefined && v.seed !== null) s.seed = String(v.seed).trim().slice(0, 60) || VYCHOZI.seed;
  for (const k in s.zamky) if (je(v.zamky) && v.zamky[k]) s.zamky[k] = String(v.zamky[k]).slice(0, 60);
  if (obsahuje(FORMATY, v.format) || pomerCm(v.format)) s.format = v.format;
  for (const sk in MEZE) for (const k in MEZE[sk]) {
    const h = je(v[sk]) ? v[sk][k] : undefined, x = typeof h === 'number' ? h : NaN;
    if (Number.isFinite(x)) s[sk][k] = Math.round(mez(x, MEZE[sk][k][0], MEZE[sk][k][1]));
  }
  const volba = (sk, k, sez) => { if (je(v[sk]) && obsahuje(sez, v[sk][k])) s[sk][k] = v[sk][k]; };
  volba('cesta', 'tvar', TVARY_CESTY); volba('cesta', 'povrch', POVRCHY); volba('stromy', 'skladba', SKLADBY);
  volba('krajina', 'svetlo', SVETLA); volba('krajina', 'obdobi', OBDOBI); volba('krajina', 'doba', DOBY); volba('krajina', 'travnik', TRAVNIKY); volba('malba', 'ram', RAMY); volba('malba', 'technika', TECHNIKY);
  if (je(v.krajina) && Array.isArray(v.krajina.ovzdusi)) s.krajina.ovzdusi = OVZDUSI.map(d => d[0]).filter(d => v.krajina.ovzdusi.includes(d)); volba('barvy', 'paleta', PALETY);
  const cis = (x, a, b, z) => Number.isFinite(+x) && x !== null ? mez(+x, a, b) : z;
  if (je(v.stromy)) {
    if (Array.isArray(v.stromy.druhy)) { const d = STROMY.map(t => t.id).filter(t => v.stromy.druhy.includes(t)); if (d.length) s.stromy.druhy = d; }
    if (Array.isArray(v.stromy.seznam)) s.stromy.seznam = v.stromy.seznam.filter(je).slice(0, 20).map((t, i) => ({
      x: cis(t.x, -.15, 1.15, .5), d: cis(t.d, 0, 1, .5), typ: obsahuje(STROMY, t.typ) ? t.typ : 'krouceny',
      vel: cis(t.vel, .3, 2, 1), seed: String(t.seed ?? i).slice(0, 40), naklon: cis(t.naklon, -40, 40, 0) }));
  }
  if (je(v.cesta) && je(v.cesta.body)) {
    const b = v.cesta.body, bod = {};
    if (Number.isFinite(b.start)) bod.start = mez(b.start, -.3, 1.3);
    if (Array.isArray(b.uzel) && b.uzel.every(Number.isFinite) && b.uzel.length === 2) bod.uzel = [mez(b.uzel[0], -.1, 1.1), mez(b.uzel[1], .08, .92)];
    if (Array.isArray(b.cile)) bod.cile = b.cile.slice(0, 4).map(c => Number.isFinite(c) ? mez(c, -.5, 1.5) : null);
    if (Object.keys(bod).length) s.cesta.body = bod;
  }
  if (je(v.barvy) && je(v.barvy.vlastni)) {
    const o = {};
    for (const [r] of ROLE) if (Array.isArray(v.barvy.vlastni[r])) { const c = v.barvy.vlastni[r].filter(x => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 8); if (c.length > 1) o[r] = c; }
    if (Object.keys(o).length) s.barvy.vlastni = o;
  }
  if (je(v.malba) && typeof v.malba.podpis === 'string') s.malba.podpis = v.malba.podpis.replace(/\s+/g, ' ').trim().slice(0, 40);
  const vyber = (z, sez) => Array.isArray(z) ? sez.map(d => d[0]).filter(d => z.includes(d)) : [];
  s.zvirata = vyber(v.zvirata, ZVIRATA); s.podrost = vyber(v.podrost, PODROST); if (je(v.krajina)) { s.krajina.vyhled = vyber(v.krajina.vyhled, VYHLED); s.krajina.nebe = vyber(v.krajina.nebe, NEBESA); }
  if (Array.isArray(v.doplnky)) s.doplnky = DOPLNKY.map(d => d[0]).filter(d => v.doplnky.includes(d));
  if (je(v.umisteni)) {
    const o = {}, znam = druhyVeci(); let n = 0;
    for (const klic of Object.keys(v.umisteni).sort()) {
      const m = /^([a-z]+)(?:\.([1-9]\d?))?$/.exec(klic), u = v.umisteni[klic]; if (!m || !znam.has(m[1]) || !maVec(s, m[1]) || !je(u) || n >= 120) continue; n++;
      o[klic] = u.pryc ? { pryc: 1 } : { x: +cis(u.x, -.3, 1.3, .5).toFixed(4), y: +cis(u.y, -.1, 1.2, .4).toFixed(4), v: +cis(u.v, .3, 3, 1).toFixed(2), ...(u.z ? { z: 1 } : {}) };
    }
    if (n) s.umisteni = o;
  }
  return s;
}
/* Ruční umístění věcí: umisteni = { 'lavicka': { x, y, v, z }, 'zajic.1': { pryc: 1 }, … }. x = podíl šířky; y = hloubka 0–1 od obzoru
   ke spodnímu okraji, u věcí na nebi a ve větvích podíl výšky nebe; v = velikost ×, z = zrcadlově. Číslo za tečkou je pořadí kusu,
   pořadí nad obvyklý počet jsou kusy přidané ručně. Co v seznamu není, stojí podle seedu. */
const maVec = (s, d) => d === 'svetlo' ? s.krajina.svetlo !== 'zadne' : [s.doplnky, s.zvirata, s.podrost, s.krajina.vyhled, s.krajina.nebe].some(p => p.includes(d));
const druhyVeci = () => new Set([...DOPLNKY, ...ZVIRATA, ...VYHLED, ...NEBESA, ['kmen'], ['dyne'], ['parezy'], ['svetlo']].map(d => d[0]));
/* Zkrácený zápis (odkaz, Moje obrazy) nese jen rozdíly proti ZAKLAD. Trávník se v něm uvádí vždy, když není původní;
   starší odkazy ho neznají, a tak se namalují přesně jako dřív. */
const ZAKLAD = klon(VYCHOZI); ZAKLAD.krajina.travnik = 'puvodni';
const zRozdilu = o => { const v = je2(o) ? klon(o) : {}; v.krajina = je2(v.krajina) ? v.krajina : {}; if (!v.krajina.travnik) v.krajina.travnik = 'puvodni'; return normalizuj(v); };
const je2 = x => !!x && typeof x === 'object' && !Array.isArray(x);
const VODNI = ['tun', 'mokrina', 'jezero', 'ostrov'];       // tvary, které jsou vždycky z vody
const maVodu = s => VODNI.includes(s.cesta.tvar) || (s.cesta.tvar !== 'nic' && s.cesta.povrch === 'voda');
const seedCasti = (s, cast) => s.zamky[cast] || s.seed;
function barvyPalety(s) {   // hexy po ručním přebarvení, před posunem odstínu
  const p = PALETY.find(q => q.id === s.barvy.paleta) || PALETY[0], o = {};
  for (const [r] of ROLE) o[r] = (s.barvy.vlastni && s.barvy.vlastni[r]) || p[r];
  o.mlha = [p.mlha]; o.svetlo = [p.svetlo];
  if (s.krajina.obdobi === 'podzim') { o.jehlici = ['#1d3528', '#335239', '#547247', '#8a9a68']; return o; }      // jehličnany na podzim nezežloutnou
  o.jehlici = (!(s.barvy.vlastni && s.barvy.vlastni.trava) && p.jehlici) || [o.trava[0], o.trava[1], naHex(michej(zHex(o.trava[1]), zHex(o.listi[0]), .4)), o.trava[Math.min(2, o.trava.length - 1)]];
  return o;
}
function paleta(s) {
  const b = barvyPalety(s), o = {}, { odstin, sytost, jas } = s.barvy;
  for (const r in b) o[r] = b[r].map(h => posunBarvu(zHex(h), odstin, sytost / 100, jas / 100));
  if (s.krajina.doba) osvetli(o, s);
  o.mlha = o.mlha[0]; o.svetlo = o.svetlo[0];
  return o;
}

/* Předvolby námětů – mění námět, ne seed. */
const NAMETY = [
  { id: 'soumrak', nazev: 'Mokřina za soumraku', z: {} },
  { id: 'rozcesti', nazev: 'Rozcestí v listí', z: { cesta: { tvar: 'rozcesti', povrch: 'listi', sirka: 45, vinuti: 30 }, stromy: { druhy: ['krouceny', 'dub'], listi: 45, pocet: 6 }, krajina: { spad: 70, mlha: 30, trava: 45 }, barvy: { paleta: 'zlaty' }, malba: { stuhy: 25 }, doplnky: ['rozcestnik'] } },
  { id: 'brizy', nazev: 'Březová alej', z: { cesta: { povrch: 'hlina', sirka: 35, vinuti: 25 }, stromy: { druhy: ['briza'], skladba: 'alej', pocet: 12, listi: 60, dalka: 70 }, krajina: { mlha: 35, ovzdusi: ['paprsky'] }, barvy: { paleta: 'leto' }, malba: { technika: 'impasto', stuhy: 15, zaves: 60 } } },
  { id: 'tresne', nazev: 'Rozkvetlý sad', z: { cesta: { povrch: 'trava', vinuti: 60 }, stromy: { druhy: ['sakura'], pocet: 6, listi: 75 }, krajina: { kopce: 45, spad: 55, mlha: 40 }, barvy: { paleta: 'jaro' }, malba: { technika: 'akvarel', stuhy: 35 } } },
  { id: 'smrky', nazev: 'Zimní smrčina', z: { cesta: { povrch: 'hlina', vinuti: 55, sirka: 35 }, stromy: { druhy: ['smrk'], pocet: 9, listi: 60, dalka: 80 }, krajina: { kopce: 55, trava: 20, mlha: 45, ovzdusi: ['snezeni'] }, barvy: { paleta: 'zima' }, malba: { stuhy: 20 }, doplnky: ['chaloupka'] } },
  { id: 'noc', nazev: 'Noční tůň s měsícem', z: { cesta: { tvar: 'tun', povrch: 'voda', sirka: 60, odlesky: 75 }, stromy: { druhy: ['vrba', 'krouceny'], pocet: 4, listi: 40, velikost: 62 }, krajina: { svetlo: 'mesic', mlha: 50, ovzdusi: ['svetlusky'] }, barvy: { paleta: 'noc' }, malba: { stuhy: 40 } } },
  { id: 'soliter', nazev: 'Starý dub na stezce', z: { format: '3:2', cesta: { povrch: 'hlina', vinuti: 65 }, stromy: { druhy: ['dub'], skladba: 'soliter', pocet: 3, velikost: 70, listi: 60, dalka: 20 }, krajina: { kopce: 60, svetlo: 'slunce', mlha: 30 }, barvy: { paleta: 'zlaty' } } },
  { id: 'poutnik', nazev: 'Poutník v ohnivém lese', z: { cesta: { povrch: 'hlina', sirka: 55, vinuti: 20 }, stromy: { druhy: ['souska', 'krouceny'], pocet: 8, skladba: 'alej' }, krajina: { mlha: 45, trava: 30 }, barvy: { paleta: 'ohen' }, malba: { technika: 'impasto', stuhy: 45, zaves: 80 }, doplnky: ['poutnik'] } },
  { id: 'krizovatka', nazev: 'Křižovatka s lucernami', z: { cesta: { tvar: 'krizovatka', povrch: 'dlazba', sirka: 45 }, stromy: { druhy: ['krouceny', 'topol'], pocet: 7, listi: 35 }, krajina: { mlha: 60 }, barvy: { paleta: 'sen' }, malba: { technika: 'body' }, doplnky: ['lucerny', 'rozcestnik'] } },
  { id: 'bor', nazev: 'Borový les u potoka', z: { cesta: { povrch: 'voda', vinuti: 75, sirka: 40 }, stromy: { druhy: ['borovice'], pocet: 8, skladba: 'volne', listi: 60, dalka: 65 }, krajina: { kopce: 40 }, barvy: { paleta: 'tyrkys' }, doplnky: ['lavka', 'kameny'] } },
  { id: 'jelen', nazev: 'Jelen pod horami', z: { cesta: { povrch: 'voda', vinuti: 60, sirka: 40 }, stromy: { druhy: ['krouceny'], skladba: 'brana', pocet: 4, dalka: 12 }, krajina: { vyhled: ['hory'], mlha: 40, ovzdusi: ['paprsky'] }, barvy: { paleta: 'leto' }, malba: { stuhy: 20, zaves: 30 }, zvirata: ['jelen', 'sova'], podrost: ['kapradi', 'kvety'] } },
  { id: 'liska', nazev: 'Liška ve zlatém listí', z: { format: '3:2', cesta: { povrch: 'listi', vinuti: 45, sirka: 35 }, stromy: { druhy: ['dub', 'javor'], pocet: 5, listi: 55, dalka: 35 }, krajina: { spad: 80, mlha: 35 }, barvy: { paleta: 'zlaty' }, malba: { stuhy: 15 }, zvirata: ['liska', 'zajic'], podrost: ['kapradi', 'kmen'] } },
  { id: 'vlci', nazev: 'Vlci za úplňku', z: { cesta: { povrch: 'hlina', sirka: 40 }, stromy: { druhy: ['smrk', 'souska'], pocet: 6, skladba: 'brana', listi: 55, dalka: 30 }, krajina: { svetlo: 'mesic', vyhled: ['hory'], mlha: 55 }, barvy: { paleta: 'noc' }, malba: { stuhy: 25 }, zvirata: ['vlk', 'havran'] } },
  { id: 'zricenina', nazev: 'Zřícenina nad lesem', z: { format: '3:2', cesta: { povrch: 'hlina', vinuti: 65, sirka: 40 }, stromy: { druhy: ['borovice', 'krouceny'], pocet: 4, skladba: 'brana', listi: 40, dalka: 8 }, krajina: { vyhled: ['zricenina'], kopce: 35, svetlo: 'slunce', mlha: 30 }, barvy: { paleta: 'soumrak' }, malba: { stuhy: 20, zaves: 20 }, zvirata: ['havran'], podrost: ['brectan', 'kvety'] } },
  { id: 'jezirko', nazev: 'Jezírko v rákosí', z: { cesta: { tvar: 'tun', povrch: 'voda', sirka: 70, odlesky: 70 }, stromy: { druhy: ['vrba', 'briza'], pocet: 5, listi: 60, dalka: 40 }, krajina: { mlha: 45, ovzdusi: ['svetlusky'] }, barvy: { paleta: 'tyrkys' }, malba: { technika: 'impasto', stuhy: 25 }, zvirata: ['zajic', 'sova'], podrost: ['rakosi', 'kapradi', 'kvety'] } },
  { id: 'zivota', nazev: 'Strom života', z: { cesta: { tvar: 'ostrov', povrch: 'voda', sirka: 55, odlesky: 65 }, stromy: { druhy: ['spirala'], pocet: 1, velikost: 78, listi: 45, dalka: 25 }, krajina: { mlha: 35, ovzdusi: ['svetlusky'] }, barvy: { paleta: 'soumrak' }, malba: { stuhy: 45 }, podrost: ['leknin', 'kvety'] } },
  { id: 'lodka', nazev: 'Jezero s loďkou', z: { format: '3:2', cesta: { tvar: 'jezero', povrch: 'voda', sirka: 60, odlesky: 70 }, stromy: { druhy: ['borovice', 'briza'], pocet: 4, skladba: 'brana', listi: 50, dalka: 45 }, krajina: { vyhled: ['hory'], nebe: ['mraky'], mlha: 30 }, barvy: { paleta: 'leto' }, malba: { stuhy: 15, zaves: 25 }, doplnky: ['lodka'], zvirata: ['volavka', 'kachny'], podrost: ['rakosi'] } },
  { id: 'houby', nazev: 'Les obřích hub', z: { cesta: { tvar: 'serpentina', povrch: 'hlina', sirka: 40 }, stromy: { druhy: ['houba'], pocet: 7, velikost: 60, dalka: 45 }, krajina: { mlha: 40, travnik: 'trsy', ovzdusi: ['svetlusky'] }, barvy: { paleta: 'sen' }, malba: { stuhy: 40 }, doplnky: ['dvirka', 'houby'], zvirata: ['jezek'], podrost: ['kapradi'] } },
  { id: 'zare', nazev: 'Polární záře nad ohněm', z: { cesta: { tvar: 'jezero', povrch: 'voda', sirka: 75, odlesky: 80 }, stromy: { druhy: ['smrk'], pocet: 3, skladba: 'brana', velikost: 42, listi: 55, dalka: 22 }, krajina: { nebe: ['hvezdy', 'zare'], mlha: 25, travnik: 'kratka' }, barvy: { paleta: 'noc' }, malba: { stuhy: 0, zaves: 15 }, doplnky: ['ohniste'] } },
  { id: 'sad', nazev: 'Jabloňový sad za vsí', z: { format: '3:2', cesta: { povrch: 'pisek', vinuti: 60, sirka: 38 }, stromy: { druhy: ['jablon'], pocet: 5, listi: 65, dalka: 6 }, krajina: { vyhled: ['vesnice'], nebe: ['mraky'], mlha: 15, travnik: 'klasy', kopce: 40 }, barvy: { paleta: 'leto' }, malba: { stuhy: 10, zaves: 15 }, doplnky: ['plot', 'lavicka'], zvirata: ['motyli'], podrost: ['maky'] } },
  { id: 'kruh', nazev: 'Kamenný kruh v mlze', z: { cesta: { povrch: 'trava', vinuti: 55, sirka: 40 }, stromy: { druhy: ['krouceny', 'souska'], pocet: 4, skladba: 'brana', listi: 30, dalka: 30 }, krajina: { mlha: 55, travnik: 'vysoka', svetlo: 'slunce' }, barvy: { paleta: 'mlha' }, malba: { stuhy: 20 }, doplnky: ['menhiry'], zvirata: ['havran'], podrost: ['kapradi'] } },
  { id: 'vitraz', nazev: 'Gotické okno s jelenem', z: { cesta: { povrch: 'voda', vinuti: 60, sirka: 45 }, stromy: { druhy: ['krouceny'], skladba: 'brana', pocet: 4, listi: 30, dalka: 12 }, krajina: { vyhled: ['hory'], mlha: 30, svetlo: 'slunce' }, barvy: { paleta: 'soumrak', sytost: 120 }, malba: { technika: 'vitraz', sila: 70, stetec: 35, stuhy: 30, ram: 'okno' }, zvirata: ['jelen'] } },
  { id: 'mozaika', nazev: 'Cypřiše v mozaice', z: { cesta: { povrch: 'pisek', vinuti: 60, sirka: 45 }, stromy: { druhy: ['cypris', 'pinie'], pocet: 5, listi: 70, dalka: 10 }, krajina: { vyhled: ['vesnice'], kopce: 60, mlha: 12, svetlo: 'slunce', doba: 'zapad' }, barvy: { paleta: 'zlaty' }, malba: { technika: 'mozaika', sila: 65, stetec: 25, stuhy: 20 } } },
  { id: 'linoryt', nazev: 'Noční linoryt', z: { cesta: { povrch: 'hlina', vinuti: 40, sirka: 40 }, stromy: { druhy: ['souska'], pocet: 3, skladba: 'brana', dalka: 4 }, krajina: { svetlo: 'mesic', vyhled: ['hory'], mlha: 55, trava: 25, travnik: 'kratka', spad: 0 }, barvy: { paleta: 'noc' }, malba: { technika: 'linoryt', sila: 45, stetec: 45, stuhy: 15, zaves: 5 }, zvirata: ['jelen', 'sova'] } },
  { id: 'levandule', nazev: 'Levandulové pole', z: { format: '3:2', cesta: { povrch: 'pisek', vinuti: 40, sirka: 32 }, stromy: { druhy: ['cypris'], pocet: 5, listi: 75, dalka: 5, velikost: 45 }, krajina: { vyhled: ['viadukt'], kopce: 30, mlha: 15, svetlo: 'slunce', doba: 'den', nebe: ['mraky'], travnik: 'kratka' }, barvy: { paleta: 'leto' }, malba: { technika: 'impasto', stuhy: 10, zaves: 10 }, doplnky: ['uly'], zvirata: ['motyli'], podrost: ['levandule'] } },
  { id: 'hvezdy', nazev: 'Hvězdná noc nad vsí', z: { format: '3:2', cesta: { povrch: 'trava', vinuti: 55, sirka: 35 }, stromy: { druhy: ['cypris'], pocet: 3, skladba: 'brana', velikost: 72, listi: 75, dalka: 5 }, krajina: { svetlo: 'mesic', nebe: ['hvezdy', 'vir'], vyhled: ['vesnice'], kopce: 60, mlha: 5 }, barvy: { paleta: 'noc', sytost: 145 }, malba: { technika: 'impasto', stetec: 65, sila: 80, stuhy: 45, zaves: 5 } } },
  { id: 'laguna', nazev: 'Laguna s palmami', z: { format: '3:2', cesta: { tvar: 'jezero', povrch: 'voda', sirka: 65, odlesky: 75 }, stromy: { druhy: ['palma'], pocet: 5, skladba: 'brana', listi: 75, dalka: 5 }, krajina: { vyhled: ['sopka'], doba: 'zapad', svetlo: 'slunce', nebe: ['mraky'], mlha: 15, travnik: 'trsy' }, barvy: { paleta: 'tyrkys' }, malba: { stuhy: 15, zaves: 10 }, doplnky: ['lodka'], podrost: ['kvety'] } },
  { id: 'zahrada', nazev: 'Bambusová zahrada', z: { cesta: { povrch: 'pisek', vinuti: 60, sirka: 42 }, stromy: { druhy: ['sakura', 'bambus', 'bonsaj'], pocet: 7, listi: 65, dalka: 15 }, krajina: { vyhled: ['hory'], ovzdusi: ['okvetni'], mlha: 40, travnik: 'kratka' }, barvy: { paleta: 'jaro' }, malba: { technika: 'akvarel', stuhy: 15 }, doplnky: ['lucerny', 'most', 'kameny'], zvirata: ['srny'] } },
  { id: 'dyne', nazev: 'Dýňová noc', z: { cesta: { povrch: 'listi', vinuti: 60, sirka: 42 }, stromy: { druhy: ['souska', 'krouceny'], pocet: 6, listi: 25, dalka: 25 }, krajina: { svetlo: 'mesic', doba: 'noc', mlha: 60, spad: 60, travnik: 'vysoka' }, barvy: { paleta: 'zlaty' }, malba: { stuhy: 25 }, doplnky: ['strasak'], zvirata: ['netopyri', 'havran'], podrost: ['dyne'] } },
  { id: 'jednorozec', nazev: 'Jednorožec pod zámkem', z: { format: '3:2', cesta: { povrch: 'trava', vinuti: 65, sirka: 38 }, stromy: { druhy: ['vistarie'], pocet: 3, skladba: 'brana', velikost: 45, listi: 60, dalka: 0 }, krajina: { vyhled: ['zamek'], doba: 'svitani', svetlo: 'slunce', mlha: 25 }, barvy: { paleta: 'jaro' }, malba: { stuhy: 20, zaves: 10 }, zvirata: ['jednorozec', 'motyli'], podrost: ['kvety'], umisteni: { zamek: { x: .5, y: .4, v: 1.35 } } } }
];
/* Tentýž les ve čtyřech ročních obdobích: kompozice a tvary stromů zůstávají, mění se barvy, listí, květy a počasí. */
const OBDOBI = [['jaro', '🌱 Jaro'], ['leto', '☀️ Léto'], ['podzim', '🍂 Podzim'], ['zima', '❄️ Zima']];
function obdobi(s, id) {
  const o = klon(s), z = { jaro: ['jaro', 28, 25, []], leto: ['leto', 75, 0, []], podzim: ['zlaty', 45, 80, []], zima: ['zima', 7, 0, ['snezeni']] }[id]; if (!z) return o;
  const ovzdusi = id === 'zima' ? [] : s.krajina.ovzdusi.filter(q => q !== 'snezeni');
  o.barvy.paleta = z[0]; o.barvy.vlastni = null; o.barvy.odstin = 0; o.stromy.listi = z[1]; o.krajina.spad = z[2]; o.krajina.ovzdusi = [...ovzdusi, ...z[3]]; o.krajina.obdobi = id; if (id === 'jaro') o.podrost.push('kvety');
  return normalizuj(o);
}
const SPI = ['medved', 'jezek', 'motyli', 'zaba', 'netopyri'];      // v zimě nejsou vidět
const VZIME = ['kmen', 'rakosi', 'parezy'], LETNI = ['kvety', 'maky', 'levandule', 'slunecnice'];      // co z podrostu v zimě zůstane a co na podzim nekvete
/* Co z nastavení je v daném období opravdu vidět. Uložený stav zůstává celý, takže se ze zimy dá vrátit do léta. */
function sezona(s) {
  const id = s.krajina.obdobi; if (id !== 'zima' && id !== 'podzim') return s;
  const o = klon(s); o.podrost = o.podrost.filter(p => id === 'zima' ? VZIME.includes(p) : !LETNI.includes(p)); if (id === 'zima') o.zvirata = o.zvirata.filter(z => !SPI.includes(z)); if (id === 'zima') o.krajina.trava = Math.round(o.krajina.trava * .3);
  return o;
}
/* Denní doba: tentýž les v jiném světle. Místní barvy zůstanou, jen se srovná jejich světlost a obarví je nebe.
   zem = cílová střední světlost krajiny (0–1), ton a kolik = barva světla a jak moc prosvítá, nebe/zaves/stuhy = barvy oblohy. */
const DOBY = [['svitani', '🌅 Svítání'], ['den', '🌤️ Den'], ['zapad', '🌇 Západ slunce'], ['noc', '🌙 Noc']];
const SVETLO_DOBY = {
  svitani: { zem: .43, ton: '#f3b9a8', kolik: .2, nebe: ['#a9b8d8', '#c9c4dc', '#f2c9c4', '#f9d8b4', '#f7c3a4', '#b8c8e0', '#e6c6d6'], zaves: ['#f9cfb0', '#f4b8b4', '#d8c0dc', '#fbe2c0'], stuhy: ['#ffe9c8', '#f3b6bc', '#c2d2ee'], mlha: '#fdeee6', svetlo: '#fff0cc' },
  den: { zem: .47, ton: '#fff3c8', kolik: .1, nebe: ['#7db6e2', '#a4d0ee', '#c6e2f2', '#e2eff2', '#94c4e8', '#d2e6ec', '#8cc0e6'], zaves: ['#dcebea', '#b9dcee', '#eaf0dc', '#a8d0e8'], stuhy: ['#ffffff', '#d8eefa', '#fbf3c8'], mlha: '#ffffff', svetlo: '#fffbe2' },
  zapad: { zem: .33, ton: '#f07a34', kolik: .24, nebe: ['#4c4a84', '#8a5590', '#d0607a', '#f08a4c', '#fbbe58', '#e0705c', '#6a5490'], zaves: ['#f7a04c', '#e8685c', '#b85a88', '#fbc868'], stuhy: ['#ffd884', '#f07a5c', '#8a6ab4'], mlha: '#fbd8bc', svetlo: '#ffe6a0' },
  noc: { zem: .17, ton: '#2c4c8c', kolik: .4, nebe: ['#0f1838', '#182a58', '#22406e', '#13204a', '#2c5080', '#1c2c60', '#2a2f68'], zaves: ['#274a7c', '#1b2f62', '#3a6494', '#2a2c64'], stuhy: ['#8fc0e0', '#5f94c8', '#7f82cc'], mlha: '#bcd2ea', svetlo: '#eef6ff' }
};
function osvetli(o, s) {
  const D = SVETLO_DOBY[s.krajina.doba]; if (!D) return; const jedn = s.barvy.paleta === 'sepie' || s.barvy.paleta === 'inkoust', kNebi = jedn ? .55 : .8, sed = c => { const j = c[0] * .3 + c[1] * .59 + c[2] * .11; return michej(c, s.barvy.paleta === 'sepie' ? [j * 1.08 + 8, j, j * .84] : [j, j, j], jedn ? .8 : 0); }, B = h => sed(zHex(h));
  for (const r of ['nebe', 'zaves', 'stuhy', 'mlha', 'svetlo']) { const c = [].concat(D[r]); o[r] = o[r].map((q, i) => michej(q, B(c[i % c.length]), kNebi)); }
  const jas = c => (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255, vse = ['zeme', 'trava', 'cesta', 'listi'], stred = vse.reduce((a, r) => a + o[r].reduce((b, c) => b + jas(c), 0) / o[r].length, 0) / vse.length, zima = s.barvy.paleta === 'zima' ? 1.45 : 1;
  const g = mez(D.zem * zima / Math.max(.05, stred), .22, 2.6), ton = B(D.ton), uprav = (c, sila) => { const G = lerp(1, g, sila), d = c.map(v => v * G), mx = Math.max(...d); return michej(mx > 250 ? michej(d.map(v => v * 250 / mx), [250, 250, 250], mez((mx - 250) / 260, 0, .7)) : d, ton, D.kolik * (s.krajina.doba === 'noc' ? 1 : .8)); };
  for (const r of ['zeme', 'trava', 'cesta', 'listi', 'jehlici']) o[r] = o[r].map(c => uprav(c, 1)); o.kura = o.kura.map((c, i) => uprav(c, i < 2 ? .35 : .75)); o.voda = o.voda.map((c, i) => michej(uprav(c, .9), B(D.nebe[i]), .35));
}
function doba(s, id) {
  const o = klon(s); if (!SVETLO_DOBY[id]) { if (o.krajina.doba === 'noc' && o.barvy.paleta !== 'noc') { o.krajina.nebe = o.krajina.nebe.filter(n => n !== 'hvezdy'); if (o.krajina.svetlo === 'mesic') o.krajina.svetlo = 'slunce'; } o.krajina.doba = ''; return normalizuj(o); }
  o.krajina.doba = id; o.krajina.svetlo = id === 'noc' ? 'mesic' : 'slunce'; const pryc = id === 'noc' ? ['duha'] : ['hvezdy', 'zare', 'kometa', 'vir', ...(id === 'den' ? ['lampiony'] : [])]; o.krajina.nebe = o.krajina.nebe.filter(n => !pryc.includes(n));
  if (id === 'noc') o.krajina.nebe.push('hvezdy'); o.krajina.ovzdusi = o.krajina.ovzdusi.filter(q => q !== (id === 'noc' ? 'paprsky' : 'svetlusky')); return normalizuj(o);
}
const kvete = s => !s.krajina.obdobi || s.krajina.obdobi === 'jaro';      // sakura v létě a na podzim má listí
/* Název obrazu podle seedu a toho, co na něm je. Skládá se ze slov, která se nemusí ohýbat. */
const SLOVA_NAZVU = {
  cs: { co: ['Mlčení', 'Šepot', 'Paměť', 'Sen', 'Píseň', 'Tajemství', 'Dech', 'Ozvěna', 'Klid', 'Stíny', 'Příběh', 'Rozhovor'],
    ceho: { krouceny: 'kroucených stromů', dub: 'starých dubů', javor: 'javorů', briza: 'bříz', vrba: 'vrb', sakura: 'rozkvetlého sadu', sad: 'starého sadu', smrk: 'smrků', borovice: 'borovic', topol: 'topolů', souska: 'suchých stromů', jablon: 'staré jabloně', pinie: 'pinií', banaty: 'baobabů', spirala: 'stromu života', houba: 'obřích hub', palma: 'palem', cypris: 'cypřišů', bambus: 'bambusového háje', bonsaj: 'starých bonsají', jerab: 'jeřabin', vistarie: 'vistárií' },
    kdo: { krouceny: 'Kroucené stromy', dub: 'Staré duby', javor: 'Javory', briza: 'Břízy', vrba: 'Vrby', sakura: 'Rozkvetlý sad', sad: 'Starý sad', smrk: 'Smrky', borovice: 'Borovice', topol: 'Topoly', souska: 'Suché stromy', jablon: 'Jabloňový sad', pinie: 'Pinie', banaty: 'Baobaby', spirala: 'Strom života', houba: 'Obří houby', palma: 'Palmy', cypris: 'Cypřiše', bambus: 'Bambusový háj', bonsaj: 'Staré bonsaje', jerab: 'Jeřabiny', vistarie: 'Vistárie' },
    zvire: { jelen: 'Jelen', liska: 'Liška', zajic: 'Zajíci', vlk: 'Vlci', sova: 'Sova', havran: 'Havrani', medved: 'Medvěd', jezek: 'Ježek', volavka: 'Volavka', kachny: 'Kachny', motyli: 'Motýli', srny: 'Srny', kun: 'Kůň', jednorozec: 'Jednorožec', divocak: 'Divočáci', veverka: 'Veverka', labute: 'Labutě', zaba: 'Žába', netopyri: 'Netopýři' },
    kde: { serpentina: 'u klikaté cesty', okruh: 'mezi dvěma stezkami', jezero: 'u jezera', ostrov: 'u ostrůvku', vodopad: 'pod vodopádem', mlyn: 'pod mlýnem', vesnice: 'nad vesnicí', rozcesti: 'na rozcestí', krizovatka: 'na křižovatce', tun: 'u tůně', mokrina: 'v mokřině', voda: 'u potoka', cesta: 'u cesty', nic: 'v hloubi lesa', hory: 'pod horami', zricenina: 'pod zříceninou', majak: 'pod majákem', sopka: 'pod sopkou', viadukt: 'pod viaduktem', zamek: 'pod zámkem' },
    kdy: { soumrak: 'za soumraku', zlaty: 'v babím létě', jaro: 'na jaře', leto: 'v létě', zima: 'v zimě', noc: 'v noci', sen: 've snu', ohen: 'v ohni podzimu', mlha: 'v ranní mlze', tyrkys: 'v zeleném šeru', sepie: 'ze staré knihy', inkoust: 'v inkoustu' } },
  en: { co: ['The Silence', 'The Whisper', 'The Memory', 'The Dream', 'The Song', 'The Secret', 'The Breath', 'The Echo', 'The Calm', 'The Shadows', 'The Story', 'The Conversation'],
    ceho: { krouceny: 'of the Twisted Trees', dub: 'of the Old Oaks', javor: 'of the Maples', briza: 'of the Birches', vrba: 'of the Willows', sakura: 'of the Blossoming Orchard', sad: 'of the Old Orchard', smrk: 'of the Spruces', borovice: 'of the Pines', topol: 'of the Poplars', souska: 'of the Dead Trees', jablon: 'of the Old Apple Tree', pinie: 'of the Stone Pines', banaty: 'of the Baobabs', spirala: 'of the Tree of Life', houba: 'of the Giant Mushrooms', palma: 'of the Palms', cypris: 'of the Cypresses', bambus: 'of the Bamboo Grove', bonsaj: 'of the Old Bonsais', jerab: 'of the Rowans', vistarie: 'of the Wisterias' },
    kdo: { krouceny: 'Twisted Trees', dub: 'Old Oaks', javor: 'Maples', briza: 'Birches', vrba: 'Willows', sakura: 'Blossoming Orchard', sad: 'Old Orchard', smrk: 'Spruces', borovice: 'Pines', topol: 'Poplars', souska: 'Dead Trees', jablon: 'Apple Orchard', pinie: 'Stone Pines', banaty: 'Baobabs', spirala: 'The Tree of Life', houba: 'Giant Mushrooms', palma: 'Palms', cypris: 'Cypresses', bambus: 'The Bamboo Grove', bonsaj: 'Old Bonsais', jerab: 'Rowans', vistarie: 'Wisterias' },
    zvire: { jelen: 'A Stag', liska: 'A Fox', zajic: 'Hares', vlk: 'Wolves', sova: 'An Owl', havran: 'Ravens', medved: 'A Bear', jezek: 'A Hedgehog', volavka: 'A Heron', kachny: 'Ducks', motyli: 'Butterflies', srny: 'Does', kun: 'A Horse', jednorozec: 'A Unicorn', divocak: 'Wild Boars', veverka: 'A Squirrel', labute: 'Swans', zaba: 'A Frog', netopyri: 'Bats' },
    kde: { serpentina: 'by the Winding Path', okruh: 'between Two Paths', jezero: 'by the Lake', ostrov: 'by the Island', vodopad: 'below the Waterfall', mlyn: 'below the Windmill', vesnice: 'above the Village', rozcesti: 'at the Fork', krizovatka: 'at the Crossroads', tun: 'by the Pool', mokrina: 'in the Marsh', voda: 'by the Stream', cesta: 'by the Path', nic: 'Deep in the Forest', hory: 'below the Mountains', zricenina: 'below the Ruin', majak: 'below the Lighthouse', sopka: 'below the Volcano', viadukt: 'below the Viaduct', zamek: 'below the Castle' },
    kdy: { soumrak: 'at Dusk', zlaty: 'in Golden Autumn', jaro: 'in Spring', leto: 'in Summer', zima: 'in Winter', noc: 'at Night', sen: 'in a Dream', ohen: 'in Autumn Fire', mlha: 'in Morning Mist', tyrkys: 'in Green Twilight', sepie: 'from an Old Book', inkoust: 'in Ink' } }
};
function nazev(s, jazyk) {
  s = sezona(s); const zv = s.zvirata.filter(z => (z !== 'kachny' && z !== 'labute') || maVodu(s));
  const J = SLOVA_NAZVU[jazyk] || SLOVA_NAZVU.cs, r = nahoda(s.seed + '|nazev'), a = r(), b = r(), c = r(), d0 = s.stromy.druhy[Math.floor(b * s.stromy.druhy.length)], d = d0 === 'sakura' && (!kvete(s) || s.barvy.paleta === 'zima') ? 'sad' : d0, t = s.cesta.tvar;
  const kde = s.krajina.vyhled.length && c < .6 ? J.kde[s.krajina.vyhled[s.krajina.vyhled.length - 1]] : J.kde[['cesta', 'serpentina', 'okruh'].includes(t) && s.cesta.povrch === 'voda' ? 'voda' : t], kdy = J.kdy[s.barvy.paleta], co = J.co[Math.floor(r() * J.co.length)];
  if (zv.length && a < .75) return J.zvire[zv[Math.floor(c * zv.length)]] + ' ' + (b < .55 ? kde : kdy);
  return a < .4 ? `${co} ${J.ceho[d]}` : a < .7 ? `${co} ${J.ceho[d]} ${b < .5 ? kde : kdy}` : `${J.kdo[d]} ${b < .5 ? kde : kdy}`;
}
function pouzijNamet(s, id) {
  const n = NAMETY.find(x => x.id === id); if (!n) return s;
  const o = klon(VYCHOZI);
  for (const k in n.z) o[k] = Array.isArray(n.z[k]) || typeof n.z[k] !== 'object' ? n.z[k] : Object.assign(o[k] || {}, klon(n.z[k]));
  o.seed = s.seed;
  return normalizuj(o);
}
/* Barvy z fotky: RGBA pole → role palety pro barvy.vlastni. Shluky v prostoru OKLab; horní část fotky dává nebe, dolní zem. */
function zFotky(data, w, h) {
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, krok = Math.max(1, Math.round(Math.sqrt(w * h / 6000))), B = [];
  const lab = c => { const [r, g, b] = c.map(lin), l = Math.cbrt(.4122 * r + .5363 * g + .0815 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
  for (let y = krok >> 1; y < h; y += krok) for (let x = krok >> 1; x < w; x += krok) { const i = (y * w + x) * 4; if (data[i + 3] < 128) continue; const c = [data[i], data[i + 1], data[i + 2]]; B.push({ c, l: lab(c), y: y / h }); }
  if (B.length < 20) return null;
  const r = nahoda('fotka'), vz = (a, b) => (a[0] - b[0]) ** 2 + ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) * 2.2, st = [B[Math.floor(r() * B.length)].l];
  while (st.length < 12) { const d = B.map(p => Math.min(...st.map(q => vz(p.l, q)))), z = d.reduce((a, b) => a + b, 0); if (z < 1e-6) break; let u = r() * z, i = 0; while (i < d.length - 1 && (u -= d[i]) > 0) i++; st.push(B[i].l); }
  let sk = [];
  for (let k = 0; k < 9; k++) { sk = st.map(() => ({ n: 0, l: [0, 0, 0], c: [0, 0, 0], y: 0 })); for (const p of B) { let j = 0, m = 1e9; for (let q = 0; q < st.length; q++) { const d = vz(p.l, st[q]); if (d < m) { m = d; j = q; } } const g = sk[j]; g.n++; g.y += p.y; for (let q = 0; q < 3; q++) { g.l[q] += p.l[q]; g.c[q] += p.c[q]; } } sk.forEach((g, j) => { if (g.n) st[j] = g.l.map(v => v / g.n); }); }
  const S = sk.filter(g => g.n).map(g => { const c = g.c.map(v => v / g.n), l = lab(c); return { c, L: l[0], syt: Math.hypot(l[1], l[2]), a: l[1], b: l[2], n: g.n / B.length, y: g.y / g.n }; });
  const podle = f => [...S].sort((a, b) => f(b) - f(a)), jas = (a, b) => b.L - a.L, naL = (g, L) => { const c = g.c || g, k = lab(c)[0]; return L > k ? svetlost(c, mez((L - k) / (1.02 - k), 0, 1)) : svetlost(c, -mez(1 - L / k, 0, 1) * .9); };
  const vypln = (z, n) => { const o = z.slice(0, n).map(g => g.c); for (let i = 0; o.length < n; i++) o.push(svetlost(michej(o[i % o.length], o[(i + 1) % o.length], .5), i % 2 ? .12 : -.12)); return o; };
  const nahore = podle(g => Math.sqrt(g.n) * (1.25 - g.y) * (g.L > .3 ? 1 : .5)), dole = podle(g => Math.sqrt(g.n) * (.25 + g.y)), pestre = podle(g => g.syt * Math.pow(g.n, .22)), tm = [...S].sort((a, b) => a.L - b.L)[0], sv = [...S].sort(jas);
  const tepla = podle(g => (g.b * .8 + g.a * .5 + .05) * Math.pow(g.n, .15))[0], zel = podle(g => (-g.a * 1.4 + g.b * .5) + .3 * g.y * g.syt)[0], modra = podle(g => -g.b + .1 * g.n)[0];
  const o = {
    nebe: vypln(nahore, 7), zaves: vypln(podle(g => (g.syt + .03) * (1.3 - g.y)), 4).map(c => posunBarvu(c, 0, 1.2, .04)), stuhy: vypln([...sv.slice(0, 1), ...pestre.slice(0, 2)], 3).map((c, i) => svetlost(c, i ? .3 : .15)),
    kura: [naL(tm, .13), naL(michej(tm.c, tepla.c, .3), .25), naL(michej(tm.c, tepla.c, .7), .42), naL(tepla, .58), naL(tepla, .76)], listi: vypln(pestre, 4),
    zeme: vypln(dole.slice(0, 5).sort(jas), 5).map((c, i) => naL(c, mez(lab(c)[0], .3 - i * .02, .86))), trava: [naL(zel, .3), naL(zel, .46), naL(michej(zel.c, dole[0].c, .25), .62), naL(zel, .8)], voda: [naL(modra, .36), naL(modra, .56), naL(michej(modra.c, nahore[0].c, .5), .74)], cesta: [naL(michej(tepla.c, tm.c, .4), .4), naL(michej(tepla.c, dole[0].c, .4), .58), naL(michej(tepla.c, sv[0].c, .4), .76)]
  };
  for (const k in o) o[k] = o[k].map(naHex); return o;
}
/* Náhodné nastavení celého obrazu (🎲 Překvap mě); r = nahoda(...) */
function prekvap(seed, r) {
  const s = klon(VYCHOZI), kolem = (m, x) => Math.round(mez(m + r.gauss() * x, 0, 100));
  s.seed = seed;
  s.cesta.tvar = r.vyber(['cesta', 'cesta', 'cesta', 'rozcesti', 'rozcesti', 'krizovatka', 'tun', 'mokrina', 'nic']);
  s.cesta.povrch = s.cesta.tvar === 'tun' || s.cesta.tvar === 'mokrina' ? 'voda' : r.vyber(['voda', 'hlina', 'hlina', 'dlazba', 'listi', 'trava']);
  s.cesta.sirka = r.cele(25, 65); s.cesta.vinuti = r.cele(10, 85); s.cesta.vetve = r() < .75 ? 2 : 3; s.cesta.rozevreni = r.cele(40, 85);
  const d = [r.vyber(STROMY).id]; if (r() < .45) d.push(r.vyber(STROMY).id);
  Object.assign(s.stromy, { druhy: d, skladba: r.vyber(['brana', 'brana', 'alej', 'vlevo', 'vpravo', 'soliter', 'volne']), pocet: r.cele(3, 10), velikost: r.cele(45, 75), krouceni: kolem(55, 45), vetveni: kolem(60, 35), listi: r.cele(5, 75), zilky: kolem(65, 40), koreny: kolem(45, 45), dalka: kolem(50, 50) });
  Object.assign(s.krajina, { obzor: r.cele(56, 74), kopce: r() < .5 ? 0 : r.cele(30, 80), trava: kolem(55, 45), mlha: kolem(45, 45), spad: r() < .4 ? 0 : r.cele(15, 80), svetlo: r.vyber(['zadne', 'zadne', 'slunce', 'mesic']) });
  s.barvy.paleta = r.vyber(PALETY).id;
  s.malba.technika = r.vyber(['olej', 'olej', 'olej', 'impasto', 'akvarel', 'pastel', 'body']);
  if (r() < .25) s.krajina.ovzdusi = [s.krajina.svetlo === 'mesic' ? 'svetlusky' : s.barvy.paleta === 'zima' ? 'snezeni' : 'paprsky'];
  Object.assign(s.malba, { stetec: kolem(50, 35), vlneni: kolem(55, 45), stuhy: r() < .3 ? 0 : kolem(45, 45), zaves: kolem(55, 45) });
  for (const [x] of DOPLNKY.slice(0, 8)) if (r() < .12 && (x !== 'rozcestnik' || s.cesta.tvar === 'rozcesti' || s.cesta.tvar === 'krizovatka')) s.doplnky.push(x);
  // zvířata, podrost a výhled mají vlastní náhodu
  const z = nahoda(seed + '|zivot'); if (z() < .5) s.zvirata.push(z.vyber(ZVIRATA)[0]); if (z() < .2) s.zvirata.push(z.vyber(ZVIRATA)[0]); for (const [p] of PODROST) if (z() < .2) s.podrost.push(p); if (z() < .25) { s.krajina.vyhled.push(z.vyber(VYHLED)[0]); s.stromy.dalka = Math.min(s.stromy.dalka, 25); s.stromy.pocet = Math.min(s.stromy.pocet, 5); s.stromy.velikost = Math.min(s.stromy.velikost, 60); s.stromy.listi = Math.min(s.stromy.listi, 45); }
  // nové tvary a prvky opět s vlastní náhodou
  const n = nahoda(seed + '|prvky');
  if (n() < .3) { s.cesta.tvar = n.vyber(['serpentina', 'okruh', 'jezero', 'ostrov']); if (s.cesta.tvar === 'jezero' || s.cesta.tvar === 'ostrov') s.cesta.povrch = 'voda'; } else if (n() < .25 && s.cesta.povrch !== 'voda') s.cesta.povrch = n.vyber(['pisek', 'prkna', 'schody']);
  if (n() < .28) s.stromy.druhy = [n.vyber(['jablon', 'pinie', 'banaty', 'spirala', 'houba']), ...(n() < .4 ? s.stromy.druhy.slice(0, 1) : [])];
  for (const [d] of DOPLNKY.slice(8, 17)) if (n() < (d === 'lodka' && maVodu(s) ? .3 : .09)) s.doplnky.push(d);
  const tma = s.krajina.svetlo === 'mesic' || s.barvy.paleta === 'noc'; for (const [d] of NEBESA.slice(0, 6)) if (n() < (tma ? { hvezdy: .7, zare: .25, kometa: .15, mraky: .15 }[d] || 0 : { mraky: .25, duha: .07, balon: .08 }[d] || 0)) s.krajina.nebe.push(d);
  s.krajina.travnik = n.vyber(['louka', 'louka', 'louka', 'vysoka', 'kratka', 'trsy', 'klasy']); if (n() < .12) s.malba.ram = n.vyber(['oval', 'kruh', 'okno']);
  // třetí várka prvků, zase s vlastní náhodou
  const y = nahoda(seed + '|treti'), zima = s.barvy.paleta === 'zima'; if (y() < .22) s.stromy.druhy = [y.vyber(['palma', 'cypris', 'bambus', 'bonsaj', 'jerab', 'vistarie']), ...(y() < .3 ? s.stromy.druhy.slice(0, 1) : [])];
  for (const [d] of DOPLNKY.slice(17)) if (y() < (d === 'snehulak' ? (zima ? .35 : 0) : zima && (d === 'baliky' || d === 'uly') ? 0 : .06)) s.doplnky.push(d);
  for (const [d] of NEBESA.slice(6)) if (y() < (tma ? { vir: .16, lampiony: .12, blesk: .05 }[d] || 0 : { drak: .05, blesk: .02, lampiony: s.barvy.paleta === 'soumrak' ? .08 : 0 }[d] || 0)) s.krajina.nebe.push(d);
  if (y() < .07 && s.cesta.povrch !== 'voda' && ['cesta', 'serpentina', 'rozcesti'].includes(s.cesta.tvar)) s.cesta.povrch = 'koleje'; if (y() < .14) s.malba.technika = y.vyber(['vitraz', 'mozaika', 'linoryt']); if (s.malba.technika === 'vitraz' && y() < .5) s.malba.ram = 'okno';
  if (y() < .2) s.krajina.doba = y.vyber(DOBY)[0]; if (s.krajina.doba) Object.assign(s, doba(s, s.krajina.doba));
  if (!s.krajina.ovzdusi.length && y() < .14) { if (s.stromy.druhy.includes('sakura') || s.barvy.paleta === 'jaro') s.krajina.ovzdusi = ['okvetni']; else if (!zima && s.krajina.svetlo === 'zadne') s.krajina.ovzdusi = ['dest']; }
  // co by v tomhle obraze nedávalo smysl
  const bezVody = maVodu(s) ? [] : ['lodka', 'leknin', 'rakosi', 'kachny', 'labute'], bezCesty = s.cesta.tvar === 'nic' || s.cesta.tvar === 'jezero' ? ['lavka', 'most'] : []; for (const q of ['doplnky', 'podrost', 'zvirata']) s[q] = s[q].filter(x => !bezVody.includes(x) && !bezCesty.includes(x)); s.doplnky = s.doplnky.slice(0, 5);
  return normalizuj(s);
}

// ── kompozice ───────────────────────────────────────────────
function rozmery(s) {
  const f = FORMATY.find(f => f[0] === s.format), v = f ? null : pomerCm(s.format), p = f ? f[2] : v[0] / v[1];
  return p >= 1 ? { W: 1000 * p, H: 1000 } : { W: 1000, H: 1000 / p };
}
/* rozměry výstupu v px podle delší strany */
const pixely = (s, delsi) => { const { W, H } = rozmery(s), m = Math.max(W, H); return [Math.round(delsi * W / m), Math.round(delsi * H / m)]; };
/* tvarovaný výřez obrazu (ovál, kruh, gotické okno): obrys do cesty plátna a vzdálenost bodu od okraje dovnitř */
function vyrez(s) {
  const t = s.malba.ram; if (!['oval', 'kruh', 'okno'].includes(t)) return null; const { W, H } = rozmery(s), o = 52;
  if (t === 'okno') { const w = Math.min(W - 2 * o, (H - 2 * o) / 1.25), l = (W - w) / 2, p = l + w, lom = w * .866, y0 = o + lom; return { cesta: x => { x.moveTo(l, H - o); x.lineTo(l, y0); x.arc(p, y0, w, Math.PI, Math.PI * 4 / 3); x.arc(l, y0, w, Math.PI * 5 / 3, Math.PI * 2); x.lineTo(p, H - o); x.closePath(); }, dovnitr: (X, Y) => Y > y0 ? Math.min(X - l, p - X, H - o - Y) : Math.min(w - Math.hypot(X - p, Y - y0), w - Math.hypot(X - l, Y - y0)) }; }
  const rx = t === 'kruh' ? Math.min(W, H) / 2 - o : W / 2 - o, ry = t === 'kruh' ? rx : H / 2 - o;
  return { cesta: x => x.ellipse(W / 2, H / 2, rx, ry, 0, 0, Math.PI * 2), dovnitr: (X, Y) => (1 - Math.hypot((X - W / 2) / rx, (Y - H / 2) / ry)) * Math.min(rx, ry) };
}
/* perspektiva: q = 0 na obzoru, 1 u spodního okraje */
const persp = q => .03 + .97 * Math.pow(mez(q, 0, 1.5), 1.45);

function slozCesty(s, W, H, yh) {
  const c = s.cesta, r = nahoda(seedCasti(s, 'cesta') + '|cesta'), sum = sum2(seedCasti(s, 'cesta') + '|cesta-sum');
  const start0 = .5 + r.gauss() * .16, uzelX0 = .5 + r.gauss() * .12, uzelQ0 = r.mezi(.3, .42), cil0 = .5 + r.gauss() * .2;
  const faze = r() * 6.28, faze2 = r() * 6.28, smer = r.pul(), jitter = [r.gauss(), r.gauss(), r.gauss(), r.gauss()];
  const b = c.body || {}, start = (b.start ?? start0) * W, uzel = b.uzel || [uzelX0, uzelQ0], ux = uzel[0] * W, uq = uzel[1];
  const w0 = 45 + c.sirka * 3.4, vlna = c.vinuti / 100;
  const vetvi = c.tvar === 'rozcesti' ? c.vetve : ['cesta', 'mokrina', 'krizovatka', 'serpentina', 'okruh'].includes(c.tvar) ? 1 : 0;
  const cile = [];
  for (let i = 0; i < vetvi; i++) {
    const roz = vetvi > 1 ? (i / (vetvi - 1) - .5) * (c.rozevreni / 100) * 1.7 * Math.max(1, 1000 / W * .8) : 0;
    const zakl = vetvi > 1 ? uzel[0] + roz + jitter[i] * .05 : cil0;
    cile.push(((b.cile && b.cile[i]) ?? zakl) * W);
  }
  const prumer = cile.reduce((a, x) => a + x, 0) / (cile.length || 1), sklon = (start - prumer) * .55;
  const hermit = (a, ta, z, tz, t) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * ta + (-2 * t3 + 3 * t2) * z + (t3 - t2) * tz; };
  const amp = vlna * 330 * smer;
  const trasy = cile.map((cil, i) => {
    const osa = q => {
      if (q >= uq) {
        const t = (q - uq) / (1 - uq);
        return hermit(ux, sklon * (1 - uq), start, (start - ux) * .7, Math.min(t, 1)) + (t > 1 ? (start - ux) * .7 * (t - 1) : 0) + amp * Math.sin(Math.PI * Math.min(t, 1)) * Math.sin(faze + t * 2.2) * .8;
      }
      const t = Math.max(0, q) / uq, tc = vetvi > 1 ? (ux - cil) * 1.2 : (ux - cil) * .4;
      return hermit(cil, tc, ux, sklon * uq, t) + amp * .42 * Math.sin(Math.PI * t) * Math.sin(faze2 + i * 1.7 + (1 - t) * 4);
    };
    const pul = q => w0 * persp(q) * (vetvi > 1 ? lerp(.72, 1, hladce(uq * .6, uq * 1.25, q)) : 1);
    return { osa, pul, cil };
  });
  if (c.tvar === 'serpentina') {        // zatáčky, které se s dálkou zhušťují; uzlem cesta dál prochází
    const zakl = trasy[0].osa, fi = q => 6.283 * 2.05 * Math.pow(Math.max(0, q), .52), f0 = fi(uq), A = 70 + 3.1 * c.vinuti;
    trasy[0].osa = q => lerp(zakl(q), ux, .35) + smer * A * (.12 + .95 * Math.max(0, q)) * Math.sin(fi(q) - f0);
  }
  if (c.tvar === 'okruh') {             // dvě ramena kolem ostrůvku, dole i nahoře jedna cesta
    const zakl = trasy[0].osa, sire = trasy[0].pul, q0 = uq * .3, q1 = Math.min(.95, uq + .46), od = q => { const t = mez((q - q0) / (q1 - q0), 0, 1); return Math.pow(Math.sin(Math.PI * t), .75) * (sire(q) * .8 + (90 + 1.6 * c.vinuti + c.rozevreni) * (.22 + q)); }, pul = q => sire(q) * lerp(1, .66, hladce(0, 60, od(q)));
    trasy[0] = { osa: q => zakl(q) - od(q), pul, cil: trasy[0].cil }; trasy.push({ osa: q => zakl(q) + od(q), pul, cil: trasy[0].cil });
  }
  const Q = y => (y - yh) / (H - yh), Y = q => yh + q * (H - yh);
  let vodo = null, tun = null, ostrov = null, jezero = null;
  if (c.tvar === 'krizovatka') {
    const y0 = Y(uq), sk = (jitter[1] * .08 + .02 * smer), hh = w0 * persp(uq) * .5;
    vodo = { osa: x => y0 + (x - ux) * sk + Math.sin(x / 210 + faze) * hh * .5 * vlna, pul: hh };
  }
  if (c.tvar === 'tun') tun = { x: ux, y: Y(Math.max(.34, uq)), rx: 130 + c.sirka * 5.2, ry: Math.min((H - yh) * .4, (40 + c.sirka * 1.7)) };
  if (c.tvar === 'ostrov') { tun = { x: ux, y: Y(Math.max(.42, uq + .06)), rx: 210 + c.sirka * 5.4, ry: Math.min((H - yh) * .4, 78 + c.sirka * 1.9) }; ostrov = { x: tun.x + jitter[2] * 14, y: tun.y - tun.ry * .12, rx: tun.rx * .4, ry: tun.ry * .36 }; }
  if (c.tvar === 'jezero') { const q = .14 + c.sirka * .0042, a = (12 + 34 * vlna) * (H - yh) / 500; jezero = { q, breh: x => Y(q) + a * (sum(x / 260 + 3, 5.5) + .4 * sum(x / 90, 9.5)) }; }
  /* vzdálenost od okraje cesty/vody; záporná = uvnitř */
  const vzdal = (x, y) => {
    let m = 1e9; const q = Q(y);
    if (q < 0) return m;
    for (const t of trasy) m = Math.min(m, Math.abs(x - t.osa(q)) - t.pul(q) * (1 + .16 * sum(y / 45, x / 160 + 7)));
    if (vodo) m = Math.min(m, (Math.abs(y - vodo.osa(x)) - vodo.pul * (1 + .15 * sum(x / 60, 3))) * 2);
    if (tun) { const dx = (x - tun.x) / tun.rx, dy = (y - tun.y) / tun.ry; m = Math.min(m, (Math.hypot(dx, dy) - 1 + .13 * sum(Math.atan2(dy, dx) * 1.6 + 9, vlna * 3)) * tun.rx); }
    if (ostrov) { const dx = (x - ostrov.x) / ostrov.rx, dy = (y - ostrov.y) / ostrov.ry; m = Math.max(m, (1 - Math.hypot(dx, dy) + .16 * sum(Math.atan2(dy, dx) * 1.3 + 21, 4)) * ostrov.rx); }
    if (jezero) m = Math.min(m, (y - jezero.breh(x)) * 2.2);
    if (c.tvar === 'mokrina') m = Math.min(m, (.12 - c.sirka / 500 - sum.fbm(x / 230, q * 5 / persp(q + .3), 2)) * 420);
    return m;
  };
  return { trasy, vodo, tun, ostrov, jezero, vzdal, start, uzel: [ux, uq], cile, w0, Q, Y, vetvi, maUzel: !['nic', 'mokrina', 'jezero'].includes(c.tvar) };
}

/* Z několika rozvrhů vybere ten, který nechá vidět cestu, nemá srostlé kmeny a drží rovnováhu. */
function rozmistiStromy(s, k) {
  let nej = null, b = -1e9;
  for (let i = 0; i < 7; i++) { const z = rozvrh(s, k, i), v = ohodnot(z, s, k); if (v > b + 1e-9) { b = v; nej = z; } }
  return nej;
}
function ohodnot(sez, s, k) {
  let b = 0, vaha = 0, levo = 0;
  const P = sez.map(t => ({ x: t.x * k.W, y: yStromu(k, t.d), w: 58 * meritko(t.d) * t.vel * TVARY[t.typ].w * (.5 + s.stromy.velikost / 100) }));
  for (const t of k.cesta.trasy) for (let q = .04; q < .75; q += .06) { const X = t.osa(q), Y = k.cesta.Y(q); if (P.some(p => p.y > Y && Math.abs(p.x - X) < p.w)) b -= q < k.cesta.uzel[1] + .06 ? 1 : .6; }
  if (k.cesta.tun) { const t = k.cesta.tun; for (const p of P) if (p.y > t.y && Math.abs(p.x - t.x) < t.rx * .75) b -= 2; }
  P.forEach((p, i) => { const m = p.w * (p.x > 0 && p.x < k.W ? 1 : .6); vaha += m; levo += m * (p.x / k.W - .5); for (let j = 0; j < i; j++) { const o = P[j], d = Math.abs(o.x - p.x) / (o.w + p.w); if (d < .75) b -= (.75 - d) * 2.2; } });
  if (vaha && !['vlevo', 'vpravo', 'soliter'].includes(s.stromy.skladba)) b -= Math.abs(levo / vaha) * 7;
  return b;
}
function rozvrh(s, k, pokus) {
  const { W } = k, r = nahoda(seedCasti(s, 'stromy') + '|rozmisteni' + (pokus || '')), n = s.stromy.pocet, sez = [];
  const typ = () => r.vyber(s.stromy.druhy), sk = s.stromy.skladba;
  const strana0 = r.pul();
  for (let i = 0; i < n; i++) {
    const st = i % 2 ? -strana0 : strana0, f = n > 1 ? i / (n - 1) : 0;
    let x, d, vel = r.mezi(.85, 1.18);
    if (sk === 'brana') {       // první dva mohutné u krajů, další blíž středu a dál
      d = i < 2 ? r.mezi(.42, .62) : mez(.5 - .4 * ((i - 2) / Math.max(1, n - 3)) + r.gauss() * .1, .04, .6);
      x = .5 + st * (i < 2 ? r.mezi(.33, .43) : r.mezi(.14, .46));
    } else if (sk === 'alej') {
      const rada = Math.floor(i / 2) / Math.max(1, Math.ceil(n / 2) - 1);
      d = mez(.78 * Math.pow(1 - rada, 1.7) + .03 + r.gauss() * .02, .03, .85);
      const osa = k.cesta.trasy[0] ? k.cesta.trasy[0].osa(d) / W : .5, pul = k.cesta.trasy[0] ? k.cesta.trasy[0].pul(d) / W : .1;
      x = osa + st * (pul + .05 + (.05 + .2 * d) * Math.max(.7, 1000 / W)) + r.gauss() * .02; vel = r.mezi(.92, 1.08);
    } else if (sk === 'vlevo' || sk === 'vpravo') {
      const z = sk === 'vlevo' ? 1 : -1, hl = i % 4 !== 3;
      d = i === 0 ? r.mezi(.55, .72) : r.mezi(.05, .62); x = hl ? .5 - z * r.mezi(.12, .5) : .5 + z * r.mezi(.2, .48);
      if (i === 0) { x = .5 - z * r.mezi(.28, .38); vel = 1.2; } else if (!hl) vel *= .8;
    } else if (sk === 'soliter') {
      d = i ? r.mezi(.02, .16) : r.mezi(.38, .5); x = i ? r.mezi(.02, .98) : .5 + strana0 * r.mezi(.14, .24); if (!i) vel = 1.35;
    } else { d = Math.pow((i + r()) / n, 1.2) * .72 + .03; x = mez(((i * .618 + r() * .22 + (strana0 + 1) * .2) % 1), .02, .98); }
    const t = { x, d, typ: typ(), vel, seed: seedCasti(s, 'stromy') + '/' + i, naklon: 0 }, vD = Y => mez(((Y - k.yh) / (k.H - k.yh) - .03) / .86, 0, .95);
    if (k.cesta.jezero) t.d = lerp(vD(k.cesta.jezero.breh(t.x * W)) + .05, .86, t.d / .86);      // stromy stojí na bližším břehu
    if (k.cesta.ostrov && i === n - 1) { const o = k.cesta.ostrov; sez.push({ ...t, x: o.x / W, d: vD(o.y + o.ry * .25), vel: .92, naklon: r.gauss() * 4 }); continue; }
    odsunZCesty(t, k);
    // rozestup kmenů v podobné hloubce
    for (let p = 0; p < 8; p++) {
      const bl = sez.find(o => Math.abs(o.d - t.d) < .16 && Math.abs(o.x - t.x) * W < 95 * (.4 + t.d)); if (!bl) break;
      t.x += (t.x >= bl.x ? 1 : -1) * 60 * (.4 + t.d) / W; odsunZCesty(t, k);
      if (t.x < -.04 || t.x > 1.04) { t.x = r.mezi(0, 1); t.d = r.mezi(.03, .4); odsunZCesty(t, k); }
    }
    t.x = mez(t.x, -.06, 1.06);
    t.naklon = mez((.5 - t.x) * 10 * (sk === 'brana' ? .9 : .4) + r.gauss() * 7, -16, 16);
    sez.push(t);
  }
  return sez.map(t => ({ ...t, x: +t.x.toFixed(4), d: +t.d.toFixed(4), vel: +t.vel.toFixed(3), naklon: +t.naklon.toFixed(1) }));
}
const yStromu = (k, d) => k.yh + (k.H - k.yh) * (.03 + .86 * d);
const meritko = d => .24 + .86 * Math.pow(d, .8);
function odsunZCesty(t, k) {
  if (k.cesta.tun === null && !k.cesta.trasy.length) return;
  const y = yStromu(k, t.d), rez = 30 * meritko(t.d) + 6;
  const z = t.x >= (k.cesta.trasy[0] ? k.cesta.trasy[0].osa(k.cesta.Q(y)) / k.W : .5) ? 1 : -1;
  if (k.cesta.vzdal(t.x * k.W, y) >= rez) return;
  for (let i = 1; i < 60; i++) for (const m of [z, -z]) {
    const x = t.x + m * i * .015;
    if (x > -.05 && x < 1.05 && k.cesta.vzdal(x * k.W, y) >= rez) { t.x = x; return; }
  }
}
/* Celý rozvrh obrazu: potřebuje ho malba i úchyty na stránce. */
function kompozice(s) {
  const { W, H } = rozmery(s), yh = H * s.krajina.obzor / 100, k = { W, H, yh };
  k.cesta = slozCesty(s, W, H, yh);
  k.stromy = (s.stromy.seznam || rozmistiStromy(s, k)).map(t => ({ ...t }));
  for (const t of k.stromy) { t.px = t.x * W; t.py = yStromu(k, t.d); t.m = meritko(t.d) * t.vel; }
  const r = nahoda(seedCasti(s, 'pozadi') + '|svetlo');
  k.svetlo = { druh: s.krajina.svetlo, x: 0, y: yh * r.mezi(.2, .42), r: 42 + r() * 26, L: r.pul() };
  /* nejvolnější místo mezi předními stromy (slunce, měsíc, chaloupka) */
  k.volno = (kand, y) => { let nej = kand[0], b = -1; for (const x of kand) { let v = 1e9; for (const t of k.stromy) if (t.py >= y) v = Math.min(v, Math.abs(t.px + t.naklon * 6 - x) / Math.pow(t.m, .7)); if (v > b + 1) { b = v; nej = x; } } return nej; };
  k.svetlo.x = k.volno([0, 1, 2, 3, 4, 5].map(() => W * r.mezi(.2, .8)), 0);
  if (s.krajina.doba === 'svitani' || s.krajina.doba === 'zapad') k.svetlo.y = yh * lerp(.7, .86, hash(seedCasti(s, 'pozadi') + '|nizke') / 4294967296);      // slunce těsně nad obzorem
  const us = s.umisteni && s.umisteni.svetlo; if (us && !us.pryc) { k.svetlo.x = us.x * W; k.svetlo.y = us.y * yh; k.svetlo.r *= us.v; }
  if (k.svetlo.druh !== 'zadne') k.svetlo.L = k.svetlo.x > W / 2 ? 1 : -1;
  return k;
}

// ── růst stromu ─────────────────────────────────────────────
/* Strom je svazek vláken: větev si při rozvětvení odnese část průřezu rodiče i s jejími léty,
   proto kresba dřeva plyne z kmene do větví bez švu. Výsledek: větve {b:[x,y,půlšířka,…], u0,u1 (podíl
   průřezu kmene), s0 (vzdálenost od země), z (pořadí), gen} a listy [x,y,velikost,úhel]. */
function vypestuj(t, s, k, jemnost) {
  const T = TVARY[t.typ], r = nahoda('strom|' + t.seed + '|' + t.typ), sum = sum2('strom|' + t.seed);
  const st = s.stromy, kr = st.krouceni / 100 * T.k, m = t.m * (.5 + st.velikost / 100);
  const vys = (k.yh * .95 + 210) * m * T.h, w0 = Math.max(3, Math.min(vys * .12, 112 * m) * T.w), ve = st.vetveni / 100;
  const vetve = [], listy = [], wmin = t.typ === 'spirala' ? Math.max(1.6, w0 * lerp(.13, .05, ve)) : Math.max(.9, w0 * lerp(.045, .009, ve)) / (jemnost || 1);
  const strop = Math.round(lerp(160, 1500, ve) * mez(m * 1.3, .22, 1));
  const nahoru = -Math.PI / 2, nakl = t.naklon * Math.PI / 180;
  const krok = Math.max(2.5, 7 * m);

  /* jedna větev: spojitý směr, tloušťka w(t) */
  function vetev(o) {
    const n = Math.max(5, Math.ceil(o.L / (o.spir ? krok * .55 : krok))), ds = o.L / n, b = new Array((n + 1) * 3);
    let x = o.x, y = o.y, a = o.a; const f = r.mezi(.4, .95) * (o.f || 1), fz = r() * 6.28, A = kr * (o.gen ? r.mezi(.35, .95) : r.mezi(.2, .42)), sf = Math.sin(fz);
    const konec = [];
    for (let i = 0; i <= n; i++) {
      const p = i / n;
      let w = o.w0 + (o.w1 - o.w0) * hladce(0, .22, p); w *= lerp(1, o.zuz, p); if (o.koren) w *= Math.pow(Math.sin(Math.PI * Math.min(1, .1 + p * .9)), .8);      // z kmene se vynoří a do země zase zmizí
      else if (o.spir) w *= Math.pow(1 - p * .93, .8);
      else if (o.spicka) w *= Math.pow(1 - p, 1.05);
      if (!o.gen && t.typ === 'banaty') w *= (1 + .16 * Math.sin(Math.PI * Math.min(1, p * 1.15))) * lerp(1, .55, hladce(.72, 1, p)) * (1 + .25 * Math.exp(-p * 14)) + .04 * sum(p * 5, 3);
      else if (!o.gen) w *= 1 + .75 * Math.exp(-p * o.L / (w0 * .55)) + .09 * sum(p * 5, 3);
      else w *= 1 + .07 * sum(p * 4 + o.x * .1, o.y * .1);
      b[i * 3] = x; b[i * 3 + 1] = y; b[i * 3 + 2] = Math.max(.12, w / 2);
      konec[0] = w;
      a = o.a + o.ohyb * hladce(0, .6, p) + A * (Math.sin(fz + 6.283 * f * p) - sf) + kr * .35 * sum(o.s0 / 60 + p * 3, o.u0 * 9 + 5) * Math.min(1, p * 4);
      if (o.spir) a = o.a + o.spir * Math.pow(p, 1.75);      // čím blíž konci, tím se zavíjí těsněji
      if (o.dolu) a = lerp(a, (o.a < nahoru ? -1.5 : .5) * Math.PI + .12 * Math.sin(fz + p * 4), hladce(0, .3, p));   // převis se překlápí na tu stranu, kam větev míří
      if (i < n) { x += Math.cos(a) * ds; y += Math.sin(a) * ds; }
    }
    if (o.koren) { let q = 2; while (q <= n && b[q * 3 + 1] < t.py + 7 * t.m) q++; b.length = Math.min(n, Math.max(2, q)) * 3 + 3; }   // dál už je kořen pod zemí
    b[0] -= Math.cos(o.a) * 1.6 * m; b[1] -= Math.sin(o.a) * 1.6 * m;     // přesah, ať mezi větvemi neprosvítá spára
    const v = { b, c0: o.c0 ?? -1, c1: o.c1 ?? 1, u0: o.u0, u1: o.u1, s0: o.s0, L: o.L, z: o.z, gen: o.gen, a, w: konec[0], x, y };
    vetve.push(v); return v;
  }
  const bodNa = (v, p) => { const n = v.b.length / 3 - 1, i = Math.min(n - 1, Math.floor(p * n)), g = i * 3, b = v.b; return { x: b[g], y: b[g + 1], w: b[g + 2] * 2, a: Math.atan2(b[g + 4] - b[g + 1], b[g + 3] - b[g]) }; };
  /* dítě, které začíná v části průřezu [c0,c1] ⊂ [−1,1] rodiče */
  function dite(P, pr, c0, c1, o) {
    const sir = (c1 - c0) / 2, st2 = (c0 + c1) / 2, nx = -Math.sin(P.a), ny = Math.cos(P.a), du = pr.u1 - pr.u0;
    const w1 = P.w * Math.pow(sir, .62);
    const L = o.L || vys * .3 * Math.pow(w1 / w0, .47) * r.mezi(.65, 1.35) * (T.roz > 1 ? 1.08 : 1);
    return vetev({ x: P.x + nx * st2 * P.w / 2, y: P.y + ny * st2 * P.w / 2, a: P.a, c0, c1, ohyb: o.ohyb, w0: P.w * sir, w1, zuz: o.zuz || .82, L, u0: pr.u0 + du * (c0 + 1) / 2, u1: pr.u0 + du * (c1 + 1) / 2, s0: o.s0, z: o.z, gen: pr.gen + 1, spicka: o.spicka, dolu: o.dolu, f: o.f, spir: o.spir });
  }
  const omez = (a, ohyb, max) => { let c = a + ohyb, od = c - nahoru; if (Math.abs(od) > .5) { ohyb -= od * .22; c = a + ohyb; od = c - nahoru; } return Math.abs(od) > max ? nahoru + Math.sign(od) * max - a : ohyb; };
  function olisti(v, hust) {
    const n = v.b.length / 3;
    for (let i = Math.floor(n * .25); i < n; i++) if (r() < hust) listy.push([v.b[i * 3] + r.gauss() * 26 * m, v.b[i * 3 + 1] + r.gauss() * 24 * m, r.mezi(.6, 1.4) * 9 * m, v.a + r.gauss()]);
  }

  if (t.typ === 'bambus') return bambus();
  // kmen
  const Lk = vys * T.kmen * r.mezi(.85, 1.15);
  const kmen = vetev({ x: t.px, y: t.py, a: nahoru + nakl * .3, ohyb: nakl, w0, w1: w0, zuz: t.typ === 'houba' ? .62 : T.kmen >= 1 ? .07 : T.kmen >= .6 ? .3 : .8, L: Lk, u0: -1, u1: 1, s0: 0, z: 0, gen: 0, f: 1 });

  if (t.typ === 'smrk' || t.typ === 'topol' || t.typ === 'cypris') return jehlan();
  if (t.typ === 'palma') return palma();
  if (t.typ === 'bonsaj') return bonsaj();
  if (t.typ === 'houba') { const rx = w0 * r.mezi(1.9, 2.7); return Object.assign(hotovo(), { klobouk: { x: kmen.x, y: kmen.y, rx, ry: rx * r.mezi(.62, .85), a: mez((kmen.a - nahoru) * .6, -.35, .35), b: r() } }); }
  if (t.typ === 'pinie') return pinie();
  const fronta = [];
  const vysoky = T.kmen >= .6;
  // vysoké druhy (bříza, borovice): větve z horní části kmene; ostatní: rozvětvení na konci
  if (vysoky) {
    const nv = Math.round(lerp(8, 20, ve)), od = t.typ === 'borovice' ? .62 : .38;
    for (let i = 0; i < nv; i++) {
      const p = lerp(od, .97, Math.pow(i / nv, .85)), P = bodNa(kmen, p), z = i % 2 ? 1 : -1, sir = r.mezi(.3, .55);
      fronta.push(dite(P, kmen, z > 0 ? 1 - sir : -1, z > 0 ? 1 : -1 + sir, { ohyb: omez(P.a, z * r.mezi(.5, 1.25) * T.roz, 1.75), L: vys * r.mezi(.12, .24) * (t.typ === 'borovice' ? 1.25 : 1.15 - p * .5), s0: p * Lk, z: r.gauss() }));
    }
  }
  const konecKmene = { x: kmen.x, y: kmen.y, w: kmen.w, a: kmen.a };
  rozvetvi(kmen, konecKmene);
  function rozvetvi(pr, P) {
    const tri = pr.gen === 0 && r() < .45, s0 = pr.s0 + pr.L;
    const c = tri ? [-1, r.mezi(-.45, -.2), r.mezi(.15, .45), 1] : [-1, r.mezi(-.38, .38), 1];
    for (let i = 0; i < c.length - 1; i++) {
      const sir = (c[i + 1] - c[i]) / 2, z = tri ? i - 1 : i ? 1 : -1;
      const uhel = (z || r.gauss() * .4) * lerp(.95, .3, sir) * T.roz * r.mezi(.75, 1.25);
      fronta.push(dite(P, pr, c[i], c[i + 1], { ohyb: omez(P.a, uhel, 1.85), s0, z: pr.z + r.gauss() * .6 }));
    }
  }
  // růst do šířky: nejdřív tlusté větve, ať strop počtu nesní korunu
  while (fronta.length && vetve.length < (t.typ === 'spirala' ? 40 + 90 * ve : strop)) {
    let nej = 0; for (let i = 1; i < fronta.length; i++) if (fronta[i].w > fronta[nej].w) nej = i;
    const v = fronta.splice(nej, 1)[0];
    // postranní výhony
    const nb = v.gen < 6 ? Math.round(r.mezi(0, 2.4) * ve * (v.gen < 3 ? 1.3 : 1)) : 0;
    for (let i = 0; i < nb; i++) {
      const P = bodNa(v, r.mezi(.25, .9)), z = r.pul(), sir = r.mezi(.12, .3); if (P.w * sir < wmin * .8) continue;
      fronta.push(dite(P, v, z > 0 ? 1 - 2 * sir : -1, z > 0 ? 1 : -1 + 2 * sir, { ohyb: omez(P.a, z * r.mezi(.6, 1.35), 2.1), s0: v.s0 + v.L * .5, z: v.z + r.gauss() * .8 }));
    }
    if (v.w < wmin * 2.2) { spicka(v); continue; }
    if (t.typ === 'souska' && v.gen > 1 && r() < .38) {      // ulomená větev: konec se roztřepí do hrotu
      const n = v.b.length / 3; for (let i = Math.floor(n * .72); i < n; i++) v.b[i * 3 + 2] *= Math.max(.06, 1 - Math.pow(Math.max(0, i / (n - 1) - .72) / .28, 1.4));
      continue;
    }
    rozvetvi(v, { x: v.x, y: v.y, w: v.w, a: v.a });
  }
  for (const v of fronta) spicka(v);
  function spicka(v) {
    const P = { x: v.x, y: v.y, w: v.w, a: v.a };
    if (t.typ === 'vrba') {
      const n = 1 + (r() < .5);
      for (let i = 0; i < n; i++) { const d = dite(P, v, -1, 1, { ohyb: 0, L: vys * r.mezi(.16, .42), s0: v.s0 + v.L, z: v.z + r.gauss(), spicka: true, dolu: true }); d.prut = true; olisti2(d); }
      return;
    }
    if (t.typ === 'vistarie') {      // dlouhé převislé hrozny květů
      const d = dite(P, v, -1, 1, { ohyb: omez(P.a, r.gauss() * .9, 2), L: Math.max(10 * m, vys * r.mezi(.03, .08)), s0: v.s0 + v.L, z: v.z, spicka: true }), n = d.b.length / 3;
      for (let j = 0; j < 4; j++) { const g = Math.floor(n * r.mezi(.2, 1)) * 3, X = d.b[Math.min(g, d.b.length - 3)] + r.gauss() * 10 * m, Y = d.b[Math.min(g + 1, d.b.length - 2)], D = vys * r.mezi(.05, .15), ks = 9 + Math.floor(D / m / 5); for (let i = 0; i < ks; i++) { const f = i / ks; listy.push([X + r.gauss() * 13 * m * (1.05 - f), Y + f * D, r.mezi(.6, 1.1) * (8.5 - 4 * f) * m, r() * 3]); } }
      return;
    }
    if (t.typ === 'spirala') {
      const z = Math.abs(P.a - nahoru) > .25 ? Math.sign(P.a - nahoru) : r.pul(), d = dite(P, v, -1, 1, { ohyb: 0, L: vys * r.mezi(.15, .3), s0: v.s0 + v.L, z: v.z + r.gauss(), spir: (r() < .8 ? z : -z) * r.mezi(8.5, 12.5) }), n = d.b.length / 3;
      for (let i = 2; i < n; i += 2) if (r() < .5) { const q = i * 3, a = Math.atan2(d.b[q + 1] - d.b[q - 2], d.b[q] - d.b[q - 3]) + r.pul() * 1.57; listy.push([d.b[q] + Math.cos(a) * 9 * m, d.b[q + 1] + Math.sin(a) * 9 * m, r.mezi(.8, 1.5) * 8 * m, a]); }
      return;
    }
    const d = dite(P, v, -1, 1, { ohyb: omez(P.a, r.gauss() * .9, 2), L: Math.max(10 * m, vys * r.mezi(.04, .11)), s0: v.s0 + v.L, z: v.z, spicka: true });
    if (T.list || st.listi > 5) { olisti(d, .8); if (r() < .5) olisti(v, .35); }
  }
  function olisti2(v) { const n = v.b.length / 3; for (let i = 2; i < n; i++) if (r() < .75) listy.push([v.b[i * 3] + r.gauss() * 4 * m, v.b[i * 3 + 1], r.mezi(.6, 1.2) * 7 * m, Math.PI / 2 + r.gauss() * .6]); }
  if (t.typ === 'borovice') for (const v of vetve) if (v.gen > 0 && v.gen < 4) olisti(v, .5);

  // kořeny
  koreny(); return hotovo();
  function koreny() {
  const nk = Math.round(st.koreny / 100 * 6 * (T.w > .7 ? 1 : .5));
  for (let i = 0; i < nk; i++) {
    const z = i % 2 ? 1 : -1, wk = w0 * r.mezi(.3, .44), P = bodNa(kmen, Math.min(.5, w0 * r.mezi(.35, .7) / Lk)), of = z * r.mezi(.3, .62) * P.w / 2;
    vetev({ x: P.x - Math.sin(P.a) * of, y: P.y + Math.cos(P.a) * of, a: Math.PI / 2 - z * r.mezi(.1, .35), ohyb: -z * r.mezi(.35, .8), w0: wk, w1: wk, zuz: .8, L: w0 * r.mezi(.8, 1.15), u0: z > 0 ? .5 : -1, u1: z > 0 ? 1 : -.5, s0: 0, z: .1 + r() * .3, gen: 1, koren: true, f: .5 });
  }
  }
  /* pinie: holý kmen, vějíř větví a ploché polštáře jehličí v jedné výšce */
  function pinie() {
    const n = Math.round(lerp(9, 15, ve)), strecha = kmen.y - vys * .13;
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, P = bodNa(kmen, r.mezi(.8, .98)), cilX = kmen.x + u * vys * .34 + r.gauss() * 8 * m, cilY = strecha + Math.abs(u) ** 2.2 * vys * .085 + r.gauss() * vys * .014, a = Math.atan2(cilY - P.y, cilX - P.x), d = Math.hypot(cilX - P.x, cilY - P.y);
      const v = dite(P, kmen, mez(u - .28, -1, .5), mez(u + .28, -.5, 1), { ohyb: (a - P.a) * 1.05, L: d * 1.1, zuz: .4, s0: Lk * .9, z: r.gauss() }); dite({ x: v.x, y: v.y, w: v.w, a: v.a }, v, -1, 1, { ohyb: -u * .5, L: vys * .07, s0: Lk, z: v.z, spicka: true });
      const rx = vys * r.mezi(.075, .12), ry = rx * r.mezi(.26, .36), ks = Math.round(46 * mez(m * 1.4, .3, 1.5));
      for (let j = 0; j < ks; j++) { const w = r() * 6.283, R = Math.sqrt(r()); listy.push([v.x + Math.cos(w) * rx * R, v.y - ry * .5 + Math.sin(w) * ry * R * (Math.sin(w) > 0 ? .55 : 1.1), r.mezi(.7, 1.3) * 9 * m, nahoru + r.gauss() * .8]); }
    }
    koreny(); return hotovo();
  }

  /* palma: prohnutý kmen a vějíř zpeřených listů, které se vlastní vahou ohýbají k zemi */
  function palma() {
    const n = Math.round(lerp(13, 22, ve)), fz = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const u = (i + .5) / n * 2 - 1, a = nahoru + u * 1.75 + r.gauss() * .16, z = Math.abs(u) < .06 ? r.pul() : Math.sign(u), L = vys * r.mezi(.27, .37) * (1 - .12 * Math.abs(u));
      const v = vetev({ x: kmen.x + r.gauss() * 3 * m, y: kmen.y + 3 * m, a, ohyb: 0, w0: w0 * .16, w1: w0 * .11, zuz: .3, L, u0: mez(u - .2, -1, .8), u1: mez(u + .2, -.8, 1), s0: Lk, z: .4 + Math.sin(fz + i * 2.4), gen: 1, spicka: true }), k2 = v.b.length / 3, pad = r.mezi(.55, .95) * (.45 + .75 * Math.abs(u));
      for (let q = 0; q < k2; q++) { const p = q / (k2 - 1); v.b[q * 3 + 1] += L * pad * p * p; v.b[q * 3] += z * L * .1 * p * p; }      // průhyb
      for (let q = 1; q < k2; q++) for (const st2 of [-1, 1]) for (let j = 0; j < 2; j++) { const p = (q - j * .5) / (k2 - 1), g = q * 3, sm = Math.atan2(v.b[g + 1] - v.b[g - 2], v.b[g] - v.b[g - 3]), d = L * .27 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + p * .86)), .7), uh = sm + st2 * r.mezi(.75, 1.05), ex = Math.cos(uh) * d, ey = Math.sin(uh) * d + d * .38, xs = v.b[g] - j * (v.b[g] - v.b[g - 3]) * .5, ys = v.b[g + 1] - j * (v.b[g + 1] - v.b[g - 2]) * .5; listy.push([xs + ex * .5, ys + ey * .5, Math.hypot(ex, ey) * .66, Math.atan2(ey, ex)]); }
    }
    return Object.assign(hotovo(), { plody: { x: kmen.x, y: kmen.y + 7 * m, r: 7.5 * m } });
  }
  /* bambus: trs štíhlých článkovaných stébel, listí až v horní půlce */
  function bambus() {
    const n = Math.round(lerp(7, 14, ve)), ws = Math.max(1.6, w0 * .2);
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, L = vys * r.mezi(.68, 1.04) * (1 - .18 * u * u), v = vetev({ x: t.px + u * w0 * .95 + r.gauss() * 5 * m, y: t.py + r.mezi(-4, 7) * m, a: nahoru + nakl * .5 + u * .09 + r.gauss() * .05, ohyb: nakl * .4 + u * .3 + r.gauss() * .16, w0: ws * r.mezi(.75, 1.2), w1: ws, zuz: .38, L, u0: -1, u1: 1, s0: i * 97, z: r.gauss(), gen: 0, f: .5 }), k2 = v.b.length / 3;
      for (let q = Math.floor(k2 * .34); q < k2; q++) if (r() < .55 + .4 * ve) { const g = q * 3, p = q / k2, z = r.pul(), d = vys * r.mezi(.03, .085); for (let j = 0; j < 5; j++) { const f = (j + 1) / 5, X = v.b[g] + z * d * f, Y = v.b[g + 1] - d * .35 * f + d * .8 * f * f; listy.push([X + r.gauss() * 4 * m, Y + 6 * m, r.mezi(.7, 1.25) * (15 - 3 * p) * m, Math.PI / 2 - z * r.mezi(.15, .95)]); } }
    }
    return hotovo();
  }
  /* bonsaj: zprohýbaný kmen a pár větví s tvarovanými polštáři jehličí v patrech */
  function bonsaj() {
    const n = Math.round(lerp(5, 9, ve)), polstar = (X, Y, rx) => { const ry = rx * r.mezi(.34, .44), ks = Math.round(105 * mez(m * 1.4, .3, 1.5)); for (let j = 0; j < ks; j++) { const w = r() * 6.283, R = Math.sqrt(r()), sy = Math.sin(w); listy.push([X + Math.cos(w) * rx * R, Y - ry * .45 + sy * ry * R * (sy > 0 ? .42 : 1.15), r.mezi(.7, 1.25) * 7.5 * m, nahoru + r.gauss() * .9]); } };
    for (let i = 0; i < n; i++) {
      const p = lerp(.34, .95, i / Math.max(1, n - 1)), P = bodNa(kmen, p), z = i % 2 ? 1 : -1, L = vys * lerp(.4, .16, p) * r.mezi(.8, 1.15), v = dite(P, kmen, z > 0 ? .2 : -1, z > 0 ? 1 : -.2, { ohyb: nahoru + z * r.mezi(1.25, 1.62) - P.a, L, zuz: .35, s0: p * Lk, z: r.gauss() });
      polstar(v.x, v.y, vys * lerp(.17, .11, p) * r.mezi(.85, 1.15)); if (L > vys * .24) { const g = Math.floor(v.b.length / 3 * .55) * 3; polstar(v.b[g], v.b[g + 1] - vys * .03, vys * .08); }
    }
    const v = dite({ x: kmen.x, y: kmen.y, w: kmen.w, a: kmen.a }, kmen, -1, 1, { ohyb: nahoru - kmen.a, L: vys * .1, zuz: .4, s0: Lk, z: .5 }); polstar(v.x, v.y, vys * r.mezi(.14, .18));
    koreny(); return hotovo();
  }

  function jehlan() {
    const smrk = t.typ === 'smrk', pater = Math.round(lerp(14, 26, ve)), x0 = t.px;
    for (let i = 0; i < pater; i++) {
      const p = lerp(smrk ? .13 : t.typ === 'cypris' ? .035 : .1, .98, i / (pater - 1)), P = bodNa(kmen, p), dosah = smrk ? vys * .24 * Math.pow(1 - p, .8) + 6 * m : vys * (t.typ === 'cypris' ? .085 * Math.max(Math.sin(Math.PI * Math.pow(1 - p, .75)) ** .5, p < .4 ? .62 + p * .9 : 0) : .2 * Math.sin(Math.PI * Math.pow(1 - p, .75)) ** .5) + 5 * m;
      for (const z of [-1, 1]) for (let j = 0; j < 2; j++) {
        const v = dite(P, kmen, z > 0 ? .7 : -1, z > 0 ? 1 : -.7, { ohyb: smrk ? z * (1.95 + r.gauss() * .25) : z * (.42 + r.gauss() * .14), L: dosah * r.mezi(.55, 1.05), s0: p * Lk, z: r.gauss(), spicka: true });
        const n = v.b.length / 3;
        for (let q = 0; q < n; q++) for (let g = 0; g < (smrk ? 2 : t.typ === 'cypris' ? 7 : 3); g++) {
          const X = v.b[q * 3], Y = v.b[q * 3 + 1];
          listy.push([X + r.gauss() * 9 * m, Y + (smrk ? r.mezi(0, 16) : r.gauss() * 18) * m, r.mezi(.7, 1.5) * (smrk ? 12 : 11) * m, smrk ? Math.PI / 2 - z * r.mezi(.1, .9) : nahoru + z * .25 + r.gauss() * .4]);
        }
      }
    }
    return hotovo();
  }
  function hotovo() {
    vetve.sort((a, b) => a.z - b.z);
    return { vetve, listy, w0, vys, m, typ: t.typ };
  }
}

root.LES = { hash, nahoda, sum2, mez, lerp, hladce, zHex, naHex, michej, css, svetlost, prechod, posunBarvu, PALETY, ROLE, STROMY, TVARY, FORMATY, TVARY_CESTY, POVRCHY, SKLADBY, SVETLA, RAMY, TECHNIKY, OVZDUSI, DOPLNKY, ZVIRATA, PODROST, VYHLED, NEBESA, TRAVNIKY, VODNI, maVodu, SPI, VYCHOZI, ZAKLAD, zRozdilu, vyrez, MEZE, NAMETY,
  OBDOBI, obdobi, DOBY, doba, VZIME, LETNI, druhyVeci, sezona, kvete, nazev, klon, normalizuj, pomerCm, zFotky, seedCasti, barvyPalety, paleta, pouzijNamet, prekvap, rozmery, pixely, persp, kompozice, rozmistiStromy, meritko, yStromu, vypestuj };
if (typeof module !== 'undefined') module.exports = root.LES;
})(typeof self !== 'undefined' ? self : globalThis);
