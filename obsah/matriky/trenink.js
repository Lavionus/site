/* Trénink čtení: skládá smyšlené zápisy a vyhodnocuje přepis slovo po slovu (prohlížeč: window.MATRIKY_TRENINK, node: require). */
(function (koren) {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports;
const M = uzel ? require('./jadro.js') : koren.MATRIKY, V = (uzel ? require('./vzory.js') : koren.MATRIKY_VZORY).VZORY, K = M.K;

/* ---------- stavebnice zápisů: každý tvar je vypsaný, nic se neskloňuje odhadem ---------- */
const MUZI = [['Joannes', 'Johann', 'Jan', 'Jana'], ['Josephus', 'Joseph', 'Josef', 'Josefa'], ['Franciscus', 'Franz', 'František', 'Františka'], ['Wenceslaus', 'Wenzel', 'Václav', 'Václava'], ['Martinus', 'Martin', 'Martin', 'Martina'], ['Georgius', 'Georg', 'Jiří', 'Jiřího'], ['Antonius', 'Anton', 'Antonín', 'Antonína'], ['Jacobus', 'Jakob', 'Jakub', 'Jakuba'], ['Paulus', 'Paul', 'Pavel', 'Pavla'], ['Matthias', 'Mathias', 'Matěj', 'Matěje'], ['Andreas', 'Andreas', 'Ondřej', 'Ondřeje'], ['Laurentius', 'Lorenz', 'Vavřinec', 'Vavřince']];
const ZENY = [['Anna', 'Anna', 'Anna', 'Anny'], ['Maria', 'Maria', 'Marie', 'Marie'], ['Catharina', 'Katharina', 'Kateřina', 'Kateřiny'], ['Barbara', 'Barbara', 'Barbora', 'Barbory'], ['Theresia', 'Theresia', 'Terezie', 'Terezie'], ['Rosalia', 'Rosalia', 'Rozálie', 'Rozálie'], ['Magdalena', 'Magdalena', 'Magdaléna', 'Magdalény'], ['Elisabetha', 'Elisabeth', 'Alžběta', 'Alžběty'], ['Ludmilla', 'Ludmila', 'Ludmila', 'Ludmily'], ['Dorothea', 'Dorothea', 'Dorota', 'Doroty']];
/* příjmení: psané jak v zápisu | česky 2. pád muže | rodné příjmení ženy ve 2. pádu */
const PRIJM = [['Kalina', 'Kaliny', 'Kalinové'], ['Vrba', 'Vrby', 'Vrbové'], ['Novotny', 'Novotného', 'Novotné', 'Novotný'], ['Dvorzak', 'Dvořáka', 'Dvořákové', 'Dvořák'], ['Holub', 'Holuba', 'Holubové'], ['Pokorny', 'Pokorného', 'Pokorné', 'Pokorný'], ['Hruschka', 'Hrušky', 'Hruškové', 'Hruška'], ['Tesar', 'Tesaře', 'Tesařové', 'Tesař'], ['Benda', 'Bendy', 'Bendové'], ['Kubat', 'Kubáta', 'Kubátové', 'Kubát']];
/* povolání: latinsky 2. pád | německy 1. pád | česky 2. pád | česky 1. pád */
const POVOL = [['rustici', 'Bauer', 'sedláka', 'sedlák'], ['molitoris', 'Müller', 'mlynáře', 'mlynář'], ['fabri', 'Schmied', 'kováře', 'kovář'], ['sartoris', 'Schneider', 'krejčího', 'krejčí'], ['sutoris', 'Schuster', 'ševce', 'švec'], ['textoris', 'Weber', 'tkalce', 'tkadlec'], ['inquilini', 'Inmann', 'podruha', 'podruh'], ['hortulani', 'Gärtner', 'zahradníka', 'zahradník']];
const MES = [['Januarii', 'Jänner', 'ledna'], ['Februarii', 'Februar', 'února'], ['Martii', 'März', 'března'], ['Aprilis', 'April', 'dubna'], ['Maii', 'Mai', 'května'], ['Junii', 'Juni', 'června'], ['Julii', 'Juli', 'července'], ['Augusti', 'August', 'srpna'], ['7bris', '7ber', 'září'], ['8bris', '8ber', 'října'], ['9bris', '9ber', 'listopadu'], ['Xbris', 'Xber', 'prosince']];
const NEMOC = [['phthisi', 'Lungensucht', 'na souchotiny', 'na tuberkulózu plic'], ['febri', 'Fieber', 'na horečku', 'na horečku'], ['variolis', 'Blattern', 'na neštovice', 'na neštovice'], ['hydrope', 'Wassersucht', 'na vodnatelnost', 'na vodnatelnost'], ['senio', 'Altersschwäche', 'sešlostí věkem', 'sešlostí věkem']];
const gen2 = nom => M.sklonuj(nom)[1][1];

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* seed, jazyk 'la'|'de'|'cs' → { jazyk, text, cs, druh, rok } ; osoby i vsi jsou smyšlené */
function zapis(seed, jazyk) {
  const r = mulberry(seed), v = p => p[Math.floor(r() * p.length)], c = (a, b) => a + Math.floor(r() * (b - a + 1));
  const druh = v(['N', 'N', 'O', 'Z']), rok = jazyk === 'la' ? c(1690, 1779) : jazyk === 'de' ? c(1785, 1849) : c(1850, 1899), mi = c(0, 11), d = c(1, 28), dum = c(1, 60);
  const syn = r() < 0.5, dite = v(syn ? MUZI : ZENY), otec = v(MUZI.filter(x => x !== dite)), matka = v(ZENY.filter(x => x !== dite)), p1 = v(PRIJM), p2 = v(PRIJM.filter(x => x !== p1)), pov = v(POVOL), cesky = p => p[3] || p[0];
  const datCs = `${d}. ${MES[mi][2]} ${rok}`, preklad = t => t;
  if (jazyk === 'la') {
    const den = `Die ${d}. ${MES[mi][0]} ${rok}`;
    if (druh === 'N') return { jazyk, druh, rok, text: `${den} ${syn ? 'baptizatus' : 'baptizata'} est ${dite[0]}, ${syn ? 'filius' : 'filia'} ${gen2(otec[0])} ${p1[0]}, ${pov[0]}, et ${gen2(matka[0])}, uxoris ejus.`, cs: preklad(`Dne ${datCs} ${syn ? 'byl pokřtěn' : 'byla pokřtěna'} ${dite[2]}, ${syn ? 'syn' : 'dcera'} ${otec[3]} ${p1[1]}, ${pov[2]}, a ${matka[3]}, jeho manželky.`) };
    if (druh === 'O') return { jazyk, druh, rok, text: `${den} copulati sunt ${otec[0]} ${p1[0]}, viduus, et ${matka[0]}, filia ${gen2(dite === otec || !syn ? 'Paulus' : dite[0])} ${p2[0]}, ${pov[0]}.`, cs: `Dne ${datCs} byli oddáni ${otec[2]} ${cesky(p1)}, vdovec, a ${matka[2]}, dcera ${dite === otec || !syn ? 'Pavla' : dite[3]} ${p2[1]}, ${pov[2]}.` };
    const n = v(NEMOC), vek = n[0] === 'senio' ? c(66, 88) : c(3, 59); return { jazyk, druh, rok, text: `${den} obiit ${matka[0]}, ${vek < 20 ? 'filia' : 'uxor'} ${gen2(otec[0])} ${p1[0]}, annorum ${vek}, ${n[0]}.`, cs: `Dne ${datCs} zemřela ${matka[2]}, ${vek < 20 ? 'dcera' : 'manželka'} ${otec[3]} ${p1[1]}, ve věku ${M.sklon(vek, 'roku', 'let', 'let')}, ${n[3]}.` };
  }
  if (jazyk === 'de') {
    const den = `Den ${d}ten ${MES[mi][1]} ${rok}`;
    if (druh === 'N') return { jazyk, druh, rok, text: `${den} getauft: ${dite[1]}. Vater: ${otec[1]} ${p1[0]}, ${pov[1]} Nr. ${dum}. Mutter: ${matka[1]}, geborne ${p2[0]}.`, cs: `Dne ${datCs} ${syn ? 'pokřtěn' : 'pokřtěna'} ${dite[2]}. Otec: ${otec[2]} ${cesky(p1)}, ${pov[3]} v č. ${dum}. Matka: ${matka[2]}, rozená ${zenske(p2)}.` };
    if (druh === 'O') return { jazyk, druh, rok, text: `${den} getraut: ${otec[1]} ${p1[0]}, ${pov[1]}, ledig, ${c(24, 38)} Jahre alt, mit ${matka[1]} ${p2[0]}, ledig.`, get cs() { return `Dne ${datCs} oddáni: ${otec[2]} ${cesky(p1)}, ${pov[3]}, svobodný, ${/(\d+) Jahre/.exec(this.text)[1]} let, a ${matka[2]} ${zenske(p2)}, svobodná.`; } };
    const n = v(NEMOC), vek = n[0] === 'senio' ? c(66, 88) : c(3, 59); return { jazyk, druh, rok, text: `${den} gestorben: ${otec[1]} ${p1[0]}, ${vek < 20 ? `Sohn des ${v(MUZI.filter(x => x !== otec && !/[sxz]$/.test(x[1])))[1]} ${p1[0]}` : pov[1]}, ${vek} Jahre alt, an ${n[1]}.`, get cs() { const s = /Sohn des (\S+)/.exec(this.text); return `Dne ${datCs} zemřel: ${otec[2]} ${cesky(p1)}, ${s ? `syn ${MUZI.find(x => x[1] === s[1])[3]} ${p1[1]}` : pov[3]}, stár ${M.sklon(vek, 'rok', 'roky', 'let')}, ${n[3]}.`; } };
  }
  const den = `Dne ${datCs}`;
  if (druh === 'N') return { jazyk: 'cs', druh, rok, text: `${den} ${syn ? 'narozen' : 'narozena'} ${dite[2]}, ${syn ? 'syn' : 'dcera'} ${otec[3]} ${p1[1]}, ${pov[2]} v č. ${dum}, a ${matka[3]}, rozené ${p2[2]}.`, cs: '' };
  if (druh === 'O') return { jazyk: 'cs', druh, rok, text: `${den} oddáni ${otec[2]} ${cesky(p1)}, svobodný ${pov[3]}, a ${matka[2]}, dcera ${v(MUZI.filter(x => x !== otec))[3]} ${p2[1]}.`, cs: '' };
  const n = v(NEMOC), vek = n[0] === 'senio' ? c(66, 88) : c(5, 59); return { jazyk: 'cs', druh, rok, text: `${den} zemřel ${otec[2]} ${cesky(p1)}, ${vek < 20 ? 'syn' : 'manžel'} ${matka[3]}, stár ${M.sklon(vek, 'rok', 'roky', 'let')}, ${n[2]}.`, cs: '' };
}
/* ženský tvar příjmení v 1. pádu z rodného ve 2. pádu: Kalinové → Kalinová, Novotné → Novotná */
const zenske = p => p[2].replace(/é$/, 'á');

/* ---------- úlohy ---------- */
const UROVNE = { slova: 'slova', casti: 'části zápisu', zapisy: 'celé zápisy' }, JAZYKY = { la: 'latina', de: 'němčina', cs: 'čeština' };
for (const o of [UROVNE, JAZYKY]) Object.setPrototypeOf(o, null);   // klíč „constructor“ z úložiště není úroveň
let slova_ = null;
/* slova k rozcvičce ze slovníčku: [{id, jazyk, text, cs}] */
function slova() {
  if (slova_) return slova_; const v = [], ma = new Set();
  for (const x of M.slovnik()) if (['povolani', 'smrt', 'rodina', 'jmeno', 'cas'].includes(x.druh) && x.ov !== false) for (const [j, s] of [['la', x.la], ['de', x.de]]) { const w = s.split(/,| \/ |\(/)[0].trim(); if (!/^[\p{L}]{4,14}$/u.test(w) || ma.has(j + w)) continue; ma.add(j + w); v.push({ id: `s:${j}:${w}`, jazyk: j, text: w, cs: x.cs }); }
  for (const x of MUZI.concat(ZENY)) if (x[2].length > 3) v.push({ id: 's:cs:' + x[2], jazyk: 'cs', text: x[2], cs: '' });
  for (const x of POVOL) v.push({ id: 's:cs:' + x[3], jazyk: 'cs', text: x[3], cs: '' }); for (const p of PRIJM) if (p[0].length > 3) v.push({ id: 's:cs:' + (p[3] || p[0]), jazyk: 'cs', text: p[3] || p[0], cs: 'příjmení' });
  return (slova_ = v);
}
const casti = () => V.flatMap(z => z.pole.map((p, i) => ({ id: `c:${z.id}:${i}`, jazyk: z.jazyk, text: p[2], cs: z.jazyk === 'cs' ? '' : p[3], pozn: p[1] || p[0] })).filter(x => x.text.replace(/[^\p{L}]/gu, '').length > 3 && x.text.length < 140));
const seznam = (uroven, jazyk) => (uroven === 'slova' ? slova() : casti()).filter(x => x.jazyk === jazyk);
/* další úloha; celé zápisy se skládají stále nové, slova a části se vracejí podle toho, jak šly */
function dalsi(uroven, jazyk, srs, ted, rng, posledni) {
  rng = rng || Math.random;
  if (uroven === 'zapisy') { const s = Math.floor(rng() * 4294967296), z = zapis(s, jazyk); return { id: '', jazyk, text: z.text, cs: z.cs, seed: s }; }
  return K.vyberDalsi(seznam(uroven, jazyk), srs, ted, rng, posledni);
}

/* ---------- vyhodnocení ---------- */
const slovaZ = t => (String(t || '').normalize('NFC').match(/[\p{L}\p{N}]+/gu) || []);
/* zarovná odpověď ke správnému textu → { slova: [{ spravne, napsane, stav }], dobre, celkem, procent }
   stav: presne | diakritika | skoro | spatne | chybi ; navíc napsaná slova mají spravne = '' a stav 'navic' */
function vyhodnot(odpoved, spravny) {
  const a = slovaZ(spravny), b = slovaZ(odpoved), CENA = { presne: 0, diakritika: 0.05, skoro: 0.45, spatne: 1.1 }, h = a.map(x => b.map(y => { const s = K.hodnot(y, x).stav; return s !== 'presne' && s !== 'diakritika' && rovnocenne(x, y) ? 'diakritika' : s === 'spatne' && podobna(x, y) ? 'skoro' : s; }));
  const C = Array.from({ length: a.length + 1 }, () => new Float64Array(b.length + 1));
  for (let i = 0; i <= a.length; i++) for (let j = 0; j <= b.length; j++) if (i || j) C[i][j] = Math.min(i ? C[i - 1][j] + 0.8 : Infinity, j ? C[i][j - 1] + 0.8 : Infinity, i && j ? C[i - 1][j - 1] + CENA[h[i - 1][j - 1]] : Infinity);
  const v = []; let i = a.length, j = b.length;
  while (i || j) { if (i && j && Math.abs(C[i][j] - C[i - 1][j - 1] - CENA[h[i - 1][j - 1]]) < 1e-9) { v.push({ spravne: a[i - 1], napsane: b[j - 1], stav: h[i - 1][j - 1] }); i--; j--; } else if (i && Math.abs(C[i][j] - C[i - 1][j] - 0.8) < 1e-9) { v.push({ spravne: a[i - 1], napsane: '', stav: 'chybi' }); i--; } else { v.push({ spravne: '', napsane: b[j - 1], stav: 'navic' }); j--; } }
  v.reverse(); const dobre = v.filter(x => x.stav === 'presne' || x.stav === 'diakritika').length;
  return { slova: v, dobre, celkem: a.length, procent: a.length ? Math.round(100 * dobre / a.length) : 0 };
}
/* rovnocenný přepis téhož: Januarii i Ianuarii, uxoris ejus i eius, Xbris i 10bris, Nr. i No., æ i ae, ß i ss */
const kanon = w => { const t = M.bezDia(w).replace(/ /g, ''), c = /^(vii|viii|ix|x|7|8|9|10)(b(?:ris|er|re|r))$/.exec(t); return c ? ({ vii: 7, viii: 8, ix: 9, x: 10 }[c[1]] || c[1]) + c[2] : /^(nr|no|nro)$/.test(t) ? 'nr' : t.replace(/j/g, 'i'); };
const rovnocenne = (x, y) => kanon(x) === kanon(y);
const podobna = (x, y) => { const a = K.normalizuj(x), b = K.normalizuj(y), n = Math.max(a.length, b.length); return n >= 4 && !/\d/.test(a) && K.levenshtein(a, b) / n <= 0.4; };
/* která písmena se pletou: [[správně, napsáno], …] ze slov, která skoro sedí */
function zameny(slova_1) {
  const v = [];
  for (const s of slova_1) if (s.stav === 'skoro') {
    const a = [...K.normalizuj(s.spravne)], b = [...K.normalizuj(s.napsane)], C = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_1, j) => (i ? (j ? 0 : i) : j)));
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) C[i][j] = Math.min(C[i - 1][j - 1] + (a[i - 1] !== b[j - 1]), C[i - 1][j] + 1, C[i][j - 1] + 1);
    for (let i = a.length, j = b.length; i && j;) { const n = a[i - 1] !== b[j - 1]; if (C[i][j] === C[i - 1][j - 1] + n) { if (n) v.push([a[i - 1], b[j - 1]]); i--; j--; } else if (C[i][j] === C[i - 1][j] + 1) i--; else j--; }
  }
  return v;
}
/* celkový výsledek úlohy pro opakování: vše správně / skoro / špatně */
const znamka = v => (v.procent === 100 ? 'presne' : v.procent >= 75 || v.slova.length === 1 && v.slova[0].stav === 'skoro' ? 'skoro' : 'spatne');

const PRAZDNY = () => ({ v: 1, srs: K.prazdnySrs(), zameny: {}, uloh: 0, slov: 0, dobre: 0 });
function normalizujPostup(p) {
  const n = PRAZDNY(); if (!p || typeof p !== 'object' || Array.isArray(p)) return n;
  const c = x => (typeof x === 'number' && isFinite(x) && x >= 0 ? Math.floor(x) : 0); n.uloh = c(p.uloh); n.slov = c(p.slov); n.dobre = Math.min(n.slov, c(p.dobre));
  if (p.zameny && typeof p.zameny === 'object') for (const [k, x] of Object.entries(p.zameny).slice(0, 400)) if (/^.>.$/u.test(k) && c(x)) n.zameny[k] = c(x);
  const karty = p.srs && p.srs.karty; if (karty && typeof karty === 'object') for (const [k, x] of Object.entries(karty).slice(0, 5000)) if (k !== '__proto__' && x && typeof x === 'object' && ['b', 'due', 'n', 'ok', 'chyb', 'posl'].every(z => typeof x[z] === 'number' && isFinite(x[z]))) n.srs.karty[k] = { b: Math.min(5, Math.max(0, x.b | 0)), due: x.due, n: x.n, ok: x.ok, chyb: x.chyb, posl: x.posl };
  return n;
}
/* započte vyhodnocenou úlohu; vrací nový postup */
function zapocti(postup, ukol, v, ted) {
  const p = normalizujPostup(JSON.parse(JSON.stringify(postup))); p.uloh++; p.slov += v.celkem; p.dobre += v.dobre;
  for (const [a, b] of zameny(v.slova)) { const k = `${a}>${b}`; p.zameny[k] = (p.zameny[k] || 0) + 1; }
  if (ukol.id) K.zaznam(p.srs, ukol.id, znamka(v), ted); return p;
}
const casteZameny = (p, n) => Object.entries(p.zameny).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n || 5).map(([k, x]) => ({ spravne: k[0], napsane: k[k.length - 1], pocet: x }));

const api = { UROVNE, JAZYKY, zapis, slova, casti, seznam, dalsi, vyhodnot, zameny, znamka, PRAZDNY, normalizujPostup, zapocti, casteZameny, mulberry, MUZI, ZENY, PRIJM, POVOL, MES };
if (uzel) module.exports = api; else koren.MATRIKY_TRENINK = api;
})(typeof window !== 'undefined' ? window : globalThis);
