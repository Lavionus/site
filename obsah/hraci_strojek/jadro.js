/* hraci_strojek/jadro.js – hrací strojek na děrný pásek (HRACI), bez DOM, i v node.
   Skladba = {n: název, a: autor, s: '15' | '30', t: dob za minutu, m: dob v taktu, p: předtaktí v dobách, k: konec v ticích, d: [[tick, midi], …]}
   Doba = 24 ticků = u běžných pásků 8 mm. Výšky tónů jsou podle potisku pásku; skutečné znění posouvá strojek.zneni (půltóny). */
(function () {
'use strict';
const TPD = 24;
const rada = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const STROJKY = {
  15: { nazev: '15 tónů', tony: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84], sirka: 41, roztec: 2, okraj: 6.5, dira: 2, doba: 8, zneni: 0 },
  30: { nazev: '30 tónů', tony: [48, 50, 55, 57, 59, 60, 62, 64, ...rada(65, 84), 86, 88], sirka: 70, roztec: 2, okraj: 6, dira: 2, doba: 8, zneni: 5 },
};
const MIN_MM = 8;   // blíž za sebou tentýž tón neuhraje: zub ještě kmitá a hvězdice se nestihne pootočit
const NAZVY = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const nazev = (m, oktava = true) => NAZVY[((m % 12) + 12) % 12] + (oktava ? Math.floor(m / 12) - 1 : '');
const kmitocet = m => 440 * Math.pow(2, (m - 69) / 12);
const strojek = s => STROJKY[s] || STROJKY[15];
const serad = d => { const v = new Set(), V = []; for (const [t, m] of d) { const k = t + '|' + m; if (t >= 0 && !v.has(k)) { v.add(k); V.push([t, m]); } } return V.sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
const minTick = (doba = 8, min = MIN_MM) => min / doba * TPD;

/* ---------- kontrola pásku ---------- */
/** Které dírky nezazní, protože je před nimi tentýž tón moc blízko (počítá se od posledního, který zazněl). d musí být seřazené. */
function nemaDirky(d, mez = TPD) { const p = {}, S = new Set(); d.forEach(([t, m], i) => { if (p[m] != null && t - p[m] < mez - 1e-6) S.add(i); else p[m] = t; }); return S; }
function kontrola(skl, doba = 8) {
  const st = strojek(skl.s), je = new Set(st.tony), mimo = [], v = {}; let akord = 0, kdeAkord = 0;
  skl.d.forEach(([t, m], i) => { if (!je.has(m)) mimo.push(i); v[t] = (v[t] || 0) + 1; if (v[t] > akord) { akord = v[t]; kdeAkord = t; } });
  return { mimo, tesne: [...nemaDirky(skl.d, minTick(doba))], akord, kdeAkord, delkaMm: konec(skl) / TPD * doba, sekund: konec(skl) / TPD * 60 / skl.t, direk: skl.d.length };
}
const konec = s => Math.max(s.k || 0, s.d.length ? s.d[s.d.length - 1][0] + TPD : 0, TPD * (s.m || 4));

/* ---------- přizpůsobení strojku ---------- */
/** Najde posun o půltóny, při kterém chybí co nejméně; melodie (nejvyšší tón) váží třikrát víc. Zbylé tóny zkusí o oktávy jinam. */
function dopasuj(d, s, o = {}) {
  const T = strojek(s).tony, je = new Set(T), lo = T[0], hi = T[T.length - 1], vrch = {}; for (const [t, m] of d) vrch[t] = Math.max(vrch[t] || 0, m);
  const V = {}; for (const [t, m] of d) { const k = m; (V[k] = V[k] || [0, 0])[m === vrch[t] ? 0 : 1]++; } const vys = Object.entries(V).map(([m, [a, b]]) => [+m, a, b]);
  const jinam = m => { for (const q of [12, -12, 24, -24, 36, -36, 48, -48]) if (je.has(m + q)) return m + q; return null; };
  let nej = null; const rozsah = o.posun != null ? [o.posun] : rada(-48, 48);
  for (const p of rozsah) { let c = Math.abs(p) * 1e-4 + (p % 12 ? 5e-4 : 0); for (const [m, a, b] of vys) { const q = m + p; if (je.has(q)) continue; const ven = jinam(q) == null; c += a * (ven ? 3 : 1.6) + b * (ven ? 1 : .35); } if (!nej || c < nej.c) nej = { c, p }; }
  const V2 = []; let chybi = 0, preneseno = 0;
  for (const [t, m] of d) { let q = m + nej.p; if (!je.has(q)) { q = jinam(q); if (q == null && o.soused) { const z = m + nej.p, y = z < lo ? z + 12 * Math.ceil((lo - z) / 12) : z > hi ? z - 12 * Math.ceil((z - hi) / 12) : z; q = T.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a); chybi++; } else if (q == null) { chybi++; continue; } else preneseno++; } V2.push([t, q]); }
  return { d: serad(V2), posun: nej.p, chybi, preneseno };
}
/** Posun o stupně strojku (řádky pásku). */
const posunRadky = (d, s, n) => { const T = strojek(s).tony; return serad(d.map(([t, m]) => [t, T[T.indexOf(m) + n]]).filter(x => x[1] != null)); };
const zrcadli = (d, s) => { const T = strojek(s).tony; return serad(d.filter(x => T.includes(x[1])).map(([t, m]) => [t, T[T.length - 1 - T.indexOf(m)]])); };
const pozpatku = d => { const k = d.length ? d[d.length - 1][0] : 0; return serad(d.map(([t, m]) => [k - t, m])); };
/** Vyhodí z nových dírek ty, které by překážely už hotovým (stejný tón moc blízko). */
function pridejBezKolizi(d, nove, mez = TPD) { const P = {}; for (const [t, m] of d) (P[m] = P[m] || []).push(t); const V = d.slice(); for (const [t, m] of nove) { const q = P[m] = P[m] || []; if (q.some(x => Math.abs(x - t) < mez - 1e-6)) continue; q.push(t); V.push([t, m]); } return serad(V); }

/* ---------- zápis not (podmnožina LilyPondu, relativní výšky) ---------- */
const STUPNE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, PISMENA = 'cdefgab';
/** ly('g4 g e2 <c e>4 r8 f~ f', {od: 72, krat: 1, tr: 0}) → {d: [[tick, midi, délka]], konec}; krat = kolik dob má čtvrťová nota. */
function ly(text, o = {}) {
  let ref = [PISMENA.indexOf('c'), Math.floor((o.od == null ? 60 : o.od) / 12) - 1], t = o.start || 0, del = 1, vaz = null; const D = [], krat = o.krat || 1, tr = o.tr || 0;
  const vyska = (s, zaklad) => { const m = /^([a-g])(isis|eses|is|es|s)?([',]*)$/.exec(s); if (!m) throw new Error('nota ' + s); const i = PISMENA.indexOf(m[1]); let ok = zaklad[1], r = i - zaklad[0]; if (r > 3) ok--; else if (r < -3) ok++; for (const c of m[3]) ok += c === "'" ? 1 : -1; const pos = { is: 1, isis: 2, es: -1, s: -1, eses: -2 }[m[2]] || 0; return { ref: [i, ok], midi: (ok + 1) * 12 + STUPNE[m[1]] + pos }; };
  for (const x of text.match(/<[^>]*>[\d.]*~?|[^\s<>]+/g) || []) {
    const m = /^(<[^>]*>|[a-grs][a-z]*[',]*)(\d+)?(\.*)(~?)$/.exec(x); if (!m) throw new Error('zápis ' + x);
    if (m[2]) { const z = 4 / +m[2]; del = m[3].length === 2 ? z * 1.75 : m[3] ? z * 1.5 : z; } const dt = Math.round(del * krat * TPD); let V = [];
    if (m[1][0] === '<') { let z = ref; m[1].slice(1, -1).trim().split(/\s+/).forEach((q, i) => { const v = vyska(q, z); z = v.ref; if (!i) ref = v.ref; V.push(v.midi); }); } else if (!/^[rs]$/.test(m[1])) { const v = vyska(m[1], ref); ref = v.ref; V = [v.midi]; }
    for (const q of V) { const p = vaz && vaz.find(y => y[1] === q + tr); if (p) p[2] += dt; else D.push([t, q + tr, dt]); }
    vaz = m[4] ? D.slice(-V.length) : null; t += dt;
  }
  return { d: D, konec: t };
}
const AKORDY = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6] };
function akord(z, tr = 0) { const m = /^([A-G])(#|b)?(m7|m|7|dim)?$/.exec(z); if (!m) throw new Error('akord ' + z); const k = STUPNE[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + tr; return AKORDY[m[3] || ''].map(x => (((k + x) % 12) + 12) % 12); }
/** Doprovod z akordů ("C G/C Am", mezera = takt, lomítko dělí takt) pod melodii. vzor: rozklad | valcik | basa; krok v dobách. */
function doprovod(mel, akordy, o) {
  const T = strojek(o.s).tony, takt = o.takt * TPD, krok = (o.krok || 1) * TPD, N = []; let t0 = o.start || 0;
  for (const bar of akordy.trim().split(/\s+/)) {
    const casti = bar.split('/'), del = takt / casti.length;
    casti.forEach((z, ic) => {
      if (z === '-') return; const pc = akord(z, o.tr || 0), od = t0 + ic * del;
      for (let i = 0; i * krok < del - 1e-6; i++) {
        const t = od + i * krok, hraje = mel.filter(x => x[0] < t + krok && x[0] + (x[2] || TPD) > t), strop = hraje.length ? Math.min(...hraje.map(x => x[1])) : 200;
        const K = T.filter(m => pc.includes(m % 12) && m < strop - 1).slice(0, 4); if (!K.length) continue;
        let kor = K.findIndex(m => m % 12 === pc[0]); if (kor < 0) kor = 0; const Z = K.slice(kor).concat(K.slice(0, kor)); let vyb;
        if (o.vzor === 'basa') vyb = i ? [] : Z.slice(0, 2); else if (o.vzor === 'valcik') vyb = i % 3 === 0 ? [Z[0]] : Z.slice(1, 3); else vyb = [Z[[0, 2, 1, 2][i % 4] % Z.length]];
        for (const m of vyb) if (m != null) N.push([t, m]);
      }
    });
    t0 += takt;
  }
  return N;
}
/** Hotová píseň z předpisu v melodie.js. */
function sloz(z) {
  const krat = z.krat || 1, o = { krat, tr: z.tr || 0 }; let d = [], kon = 0; const hlasy = z.hlasy.map(h => ly(h.ly, { ...o, od: h.od, start: (h.start || 0) * TPD })); for (const h of hlasy) { d = d.length ? pridejBezKolizi(d, h.d) : h.d.map(x => x); kon = Math.max(kon, h.konec); }
  const mel = hlasy[0].d; if (z.ak) d = pridejBezKolizi(serad(d), doprovod(mel, z.ak, { s: z.s, takt: z.m, start: (z.p || 0) * TPD, krok: z.krok, vzor: z.vzor, tr: z.tr || 0 }));
  d = serad(d); return { n: z.n, a: z.a, s: z.s, t: z.t, m: z.m, p: z.p || 0, k: kon, d };
}

/* ---------- vzkaz vyražený do pásku ---------- */
const PISMO = {
  A: '.##.|#..#|####|#..#|#..#', B: '###.|#..#|###.|#..#|###.', C: '.###|#...|#...|#...|.###', D: '###.|#..#|#..#|#..#|###.', E: '###|#..|##.|#..|###', F: '###|#..|##.|#..|#..', G: '.###|#...|#.##|#..#|.###', H: '#..#|#..#|####|#..#|#..#', I: '#|#|#|#|#', J: '..#|..#|..#|#.#|.#.', K: '#..#|#.#.|##..|#.#.|#..#', L: '#..|#..|#..|#..|###', M: '#...#|##.##|#.#.#|#...#|#...#', N: '#...#|##..#|#.#.#|#..##|#...#', O: '.##.|#..#|#..#|#..#|.##.', P: '###.|#..#|###.|#...|#...', Q: '.##..|#..#.|#..#.|#..#.|.##.#', R: '###.|#..#|###.|#.#.|#..#', S: '.###|#...|.##.|...#|###.', T: '#####|..#..|..#..|..#..|..#..', U: '#..#|#..#|#..#|#..#|.##.', V: '#...#|#...#|.#.#.|.#.#.|..#..', W: '#...#|#...#|#.#.#|##.##|#...#', X: '#...#|.#.#.|..#..|.#.#.|#...#', Y: '#...#|.#.#.|..#..|..#..|..#..', Z: '####|...#|.##.|#...|####',
  0: '.##.|#..#|#..#|#..#|.##.', 1: '.#|##|.#|.#|.#', 2: '###.|...#|.##.|#...|####', 3: '###.|...#|.##.|...#|###.', 4: '#..#|#..#|####|...#|...#', 5: '####|#...|###.|...#|###.', 6: '.##.|#...|###.|#..#|.##.', 7: '####|...#|..#.|.#..|.#..', 8: '.##.|#..#|.##.|#..#|.##.', 9: '.##.|#..#|.###|...#|.##.',
  '!': '#|#|#|.|#', '?': '##.|..#|.#.|...|.#.', '.': '.|.|.|.|#', ',': '..|..|..|.#|#.', '-': '...|...|###|...|...', '+': '...|.#.|###|.#.|...', ':': '.|#|.|#|.', '♥': '.#.#.|#####|#####|.###.|..#..', '&': '.#..|#.#.|.#..|#.#.|.#.#', "'": '#|#|.|.|.', '/': '..#|..#|.#.|#..|#..',
};
const ZNAMENKA = { '\u0301': 'carka', '\u030c': 'hacek', '\u030a': 'krouzek', '\u0308': 'prehlaska' };
/** Text → body {x sloupec, y řádek 0–6 shora}; dva horní řádky jsou pro háčky a čárky. */
function rastr(text) {
  const B = []; let x = 0, diak = false; const neznama = [];
  for (const g of text.toUpperCase().replace(/<3|❤️?/g, '♥').normalize('NFC')) {
    if (/\s/.test(g)) { x += 3; continue; } const [z, ...zn] = g.normalize('NFD'), P = PISMO[z]; if (!P) { neznama.push(g); continue; }
    const R = P.split('|'), w = R[0].length; R.forEach((r, y) => [...r].forEach((c, i) => c === '#' && B.push({ x: x + i, y: y + 2 })));
    const s = (w - 1) / 2; for (const q of zn) { const typ = ZNAMENKA[q]; if (!typ) continue; diak = true; const a = Math.floor(s), b = Math.ceil(s);
      if (typ === 'carka') B.push({ x: b, y: 1 }, { x: b + 1, y: 0 }); else if (typ === 'hacek') { const c = Math.max(1, a); B.push({ x: c - 1, y: 0 }, { x: c, y: 1 }, { x: c + 1, y: 0 }); } else if (typ === 'krouzek') B.push({ x: a, y: 0 }, { x: a, y: 1 }, { x: a + 1, y: 0 }, { x: a + 1, y: 1 }); else B.push({ x: 0, y: 1 }, { x: w - 1, y: 1 });
      for (const p of B) if (!p.h && p.y < 2 && p.x < x + (x ? 0 : 0)) p.x += x; }
    for (const p of B) p.h = 1; x += w + 1;
  }
  return { body: B, sirka: Math.max(0, x - 1), diak, neznama };
}
/** Písmena jako dírky: řádek písma = 2 tóny, sloupec = půl doby. Ve vodorovném tahu se oba tóny střídají, takže se stejný opakuje až po celé době a tah zazní celý. Naklonění rozloží svislé tahy do arpeggia. */
function vzkaz(text, o = {}) {
  const s = o.s || '15', T = strojek(s).tony, r = rastr(text), sklon = o.sklon == null ? 2 : o.sklon, start = o.start || 0, celkem = 14, dole = Math.max(0, s === '30' ? 10 : Math.floor((T.length - celkem) / 2)), D = [], horni = new Map();
  for (const p of r.body.slice().sort((a, b) => a.x - b.x)) { const k = p.x + '|' + p.y; if (horni.has(k)) continue; const vyssi = !horni.get(p.x - 1 + '|' + p.y), i = dole + (6 - p.y) * 2 + (vyssi ? 1 : 0); horni.set(k, vyssi); D.push([start + p.x * TPD / 2 + (6 - p.y) * sklon, T[i]]); }
  const d = serad(D); return { d, neznama: r.neznama, konec: d.length ? d[d.length - 1][0] + TPD : 0 };
}

/* ---------- MIDI ---------- */
function ctiMidi(buf) {
  const B = new Uint8Array(buf); let p = 0; const u8 = () => { if (p >= B.length) throw new Error('soubor je useknutý'); return B[p++]; }, u16 = () => u8() << 8 | u8(), u32 = () => (u16() * 65536) + u16(), str = n => { let s = ''; while (n--) s += String.fromCharCode(u8()); return s; }, vl = () => { let v = 0, c, n = 0; do { c = u8(); v = v * 128 + (c & 127); } while (c & 128 && ++n < 5); return v; };
  if (str(4) !== 'MThd') throw new Error('to není soubor MIDI'); const dh = u32(), typ = u16(), pocet = u16(), div = u16(); p = 8 + dh; if (div & 0x8000 || !div) throw new Error('časování SMPTE neumím'); void typ;
  const stopy = {}, tempa = []; let takt = null;
  for (let i = 0; i < pocet && p < B.length - 8; i++) {
    if (str(4) !== 'MTrk') { p += u32(); i--; continue; } const kon = Math.min(B.length, u32() + p); let t = 0, st = 0, jm = '';
    while (p < kon) {
      t += vl(); let c = B[p]; if (c & 128) { p++; if (c < 0xf0) st = c; } else c = st; if (!c) throw new Error('poškozená stopa');
      if (c === 0xff) { const m = u8(), n = vl(), z = p; if (m === 0x51) tempa.push([t, B[p] << 16 | B[p + 1] << 8 | B[p + 2]]); else if (m === 0x58 && !takt) takt = [B[p], 2 ** B[p + 1]]; else if (m === 3) { try { jm = new TextDecoder('utf-8', { fatal: true }).decode(B.subarray(p, p + n)); } catch { jm = new TextDecoder('windows-1250').decode(B.subarray(p, p + n)); } } p = z + n; if (m === 0x2f) break; }
      else if (c === 0xf0 || c === 0xf7) { const n = vl(); p += n; }
      else { const h = c >> 4, a = u8(), b = h === 12 || h === 13 ? 0 : u8(); if (h === 9 && b) { const k = i + '|' + (c & 15); (stopy[k] = stopy[k] || { stopa: i, kanal: (c & 15) + 1, noty: [] }).noty.push([t / div, a]); } }
    }
    for (const k in stopy) if (stopy[k].stopa === i) stopy[k].nazev = jm.replace(/\0/g, '').trim(); p = kon;
  }
  tempa.sort((a, b) => a[0] - b[0]); return { stopy: Object.values(stopy).filter(s => s.noty.length), tempo: tempa.length ? 6e7 / tempa[0][1] : 120, takt: takt ? takt[0] * 4 / takt[1] : 4 };
}
/** Vybrané stopy MIDI → skladba. krat = kolik dob pásku na čtvrťovou notu (0 = najít nejmenší, při kterém se tóny neperou). */
function zMidi(mid, vyber, o) {
  const noty = vyber.flatMap(i => mid.stopy[i].noty); if (!noty.length) return null; const od = Math.min(...noty.map(n => n[0])), zac = Math.floor(od / mid.takt + 1e-6) * mid.takt;
  const udelej = k => { const D = noty.map(([t, m]) => { const x = (t - zac) * k * TPD, a = Math.round(x / 6) * 6, b = Math.round(x / 8) * 8; return [Math.abs(x - a) <= Math.abs(x - b) + .3 ? a : b, m]; }); const r = dopasuj(serad(D), o.s, { soused: o.soused, posun: o.posun }); return { ...r, tesne: nemaDirky(r.d).size, k }; };
  let v; if (o.krat) v = udelej(o.krat); else for (const k of [1, 2, 3, 4]) { v = udelej(k); if (v.tesne <= v.d.length * .02) break; }
  const m = Math.max(1, Math.round(mid.takt * v.k)); return { skl: { n: o.nazev || '', a: '', s: o.s, t: Math.max(20, Math.min(600, Math.round(mid.tempo * v.k))), m, p: 0, k: 0, d: v.d }, posun: v.posun, chybi: v.chybi, preneseno: v.preneseno, tesne: v.tesne, krat: v.k };
}
function doMidi(skl) {
  const div = 480, st = strojek(skl.s), U = []; for (const [t, m] of skl.d) { const a = Math.round(t / TPD * div); U.push([a, 1, m + st.zneni], [a + div, 0, m + st.zneni]); } U.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const vl = n => { const V = [n & 127]; while ((n = Math.floor(n / 128))) V.unshift(n & 127 | 128); return V; }, s = x => [...new TextEncoder().encode(x)], u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], us = Math.round(6e7 / skl.t), jm = s(skl.n || '').slice(0, 120);
  const E = [0, 0xff, 3, jm.length, ...jm, 0, 0xff, 0x51, 3, us >> 16 & 255, us >> 8 & 255, us & 255, 0, 0xc0, 10]; let p = 0; for (const [t, z, m] of U) { E.push(...vl(t - p), z ? 0x90 : 0x80, m, z ? 96 : 0); p = t; } E.push(0, 0xff, 0x2f, 0);
  return new Uint8Array([...s('MThd'), 0, 0, 0, 6, 0, 0, 0, 1, div >> 8, div & 255, ...s('MTrk'), ...u32(E.length), ...E]);
}

/* ---------- odkaz a soubor ---------- */
const b64 = u => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const zB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** Skladba → krátký text do adresy: verze, strojek, tempo, takt, předtaktí, konec, název, pak dírky (rozdíl ticků, řádek). */
function zakoduj(skl) {
  const V = [1, +skl.s], vi = n => { n = Math.max(0, Math.round(n)); while (n > 127) { V.push(n & 127 | 128); n = Math.floor(n / 128); } V.push(n); }, T = strojek(skl.s).tony, n = new TextEncoder().encode((skl.n || '').slice(0, 80));
  vi(skl.t); vi(skl.m); vi((skl.p || 0) * TPD); vi(konec(skl)); vi(n.length); V.push(...n); let p = 0; const D = skl.d.filter(x => T.includes(x[1])); for (const [t, m] of D) { vi(t - p); V.push(T.indexOf(m)); p = t; } return b64(V);
}
function dekoduj(s) {
  const B = zB64(s); let p = 0; const u = () => { if (p >= B.length) throw new Error('neúplný odkaz'); return B[p++]; }, vi = () => { let v = 0, k = 1, c; do { c = u(); v += (c & 127) * k; k *= 128; } while (c & 128); return v; }; if (u() !== 1) throw new Error('neznámá verze odkazu');
  const st = String(u()); if (!STROJKY[st]) throw new Error('neznámý strojek'); const o = { a: '', s: st, t: vi(), m: vi(), p: vi() / TPD, k: vi() }, n = vi(); o.n = new TextDecoder().decode(B.slice(p, p + n)); p += n; const T = STROJKY[st].tony, D = []; let t = 0; while (p < B.length) { t += vi(); const i = u(); if (T[i] != null) D.push([t, T[i]]); } o.d = D; return uprav(o);
}
/** Cokoli zvenku (soubor, odkaz, úložiště) → platná skladba, jinak null. */
function uprav(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.d)) return null; const c = (x, a, b, v) => Number.isFinite(+x) ? Math.max(a, Math.min(b, +x)) : v, s = STROJKY[o.s] ? String(o.s) : '15', je = new Set(STROJKY[s].tony);
  return { n: String(o.n || '').slice(0, 80), a: String(o.a || '').slice(0, 80), s, t: Math.round(c(o.t, 20, 600, 120)), m: Math.round(c(o.m, 1, 16, 4)), p: c(o.p, 0, 16, 0), k: Math.round(c(o.k, 0, 2e5, 0)), d: serad(o.d.slice(0, 20000).filter(x => Array.isArray(x) && Number.isFinite(x[0]) && x[0] >= 0 && x[0] < 2e5 && je.has(x[1])).map(x => [Math.round(x[0]), x[1]])) };
}

const API = { TPD, STROJKY, MIN_MM, nazev, kmitocet, strojek, serad, minTick, nemaDirky, kontrola, konec, dopasuj, posunRadky, zrcadli, pozpatku, pridejBezKolizi, ly, akord, doprovod, sloz, PISMO, rastr, vzkaz, ctiMidi, zMidi, doMidi, zakoduj, dekoduj, uprav };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.HRACI = API;
})();
