/* ============================================================
   brasnarstvi/jadro.js – střihy z kůže (bez DOM, jde i v node).
   BRASNA.sestav(p) → {p, druh, dily, sevy, naplne, doplnky, hlaseni, vysledky, nit, postup}
     díl   = {id, nazev, t, mat: 'A' vnější | 'B' vnitřní, O: [obrys, otvory…], ohyby: [[x1,y1,x2,y2]], kruhy: [[x,y,d]], sirsi: …,
              rx, ry: dělení sítě pro 3D, vrstva: pořadí směrem ven, poza(x, y, h, u) → [X, Y, Z], stejny?: id}
             souřadnice dílu v mm, y dolů, pohled na LÍC; h = 0 rub … t líc; u = 0 otevřeno … 1 složeno
     šev   = {id, nazev, n, uzavreny, typ: 'nit'|'nyt'|'druk', cleny: [{dil, od, b: [[x, y]…]}]}
             díra číslo od + i všech členů leží po složení na jedné ose; od = kde na švu díl začíná
     náplň = {id, nazev, nosic: díl, O, h: [od, do], T}  – karta, bankovky, nůž…; v souřadnicích nosného dílu
   Tloušťka kůže: ohyb se počítá po střední vlákně (poloměr uvnitř + polovina tloušťky).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY;
  const PI = Math.PI, TL_KARTY = 0.84, TL_BANKOVKY = 0.12;   // karta ISO/IEC 7810 ID-1: 0,76 ± 0,08 mm
  const cz = (x, d = 0) => (Math.round(x * 10 ** d) / 10 ** d).toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', ',');
  const mez = (x, a, b) => Math.max(a, Math.min(b, x)), sm = x => { x = mez(x, 0, 1); return x * x * (3 - 2 * x); }, r3 = x => Math.round(x * 1000) / 1000;
  /** Počet se slovem ve správném tvaru: pocet(3, 'karta', 'karty', 'karet') → „3 karty“ */
  const pocet = (n, a, b, c) => `${n} ${n === 1 ? a : n > 1 && n < 5 ? b : c}`;
  const vzd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /* ---------- parametry ---------- */
  const SIT = (t, ti, roztec, kraj, kuzeS, kuzeV) => ({ t, ti, roztec, kraj, vidlicky: true, kuzeS, kuzeV });
  const VYCHOZI = {
    druh: 'penezenka', barva: '#9a5b2e', barvaVnitrni: '#c58a4f', barvaNiti: '#f1e4c8', dirky: 'kruh', format: 'A4', popisky: true, otacet: true, napln: true, tesne: false, vady: [],
    razba: { text: '', pismo: 'marcellus', vel: 10, dil: '', x: 50, y: 50, uhel: 0, bordura: 'zadna', odsun: 3, razidlo: 6 },
    cena: { zpusob: 'rozlozeni', odpad: 0, kuzeA: 0, kuzeB: 0, kusA: 0, kusB: 0, nit: 0, kovani: 0, ostatni: 0, hodin: 0, sazba: 0, prirazka: 0, kusu: 1, mena: 'Kč' },
    karty: Object.assign({ n: 2, kc: 1, stred: 2, kw: 85.6, kh: 54, krok: 12, vyc: 12, vule: 1.5, rohy: 6, vykroj: true }, SIT(1.2, 0.8, 3, 3, 300, 200)),
    penezenka: Object.assign({ nL: 3, nP: 3, kc: 1, bankovka: 'czk5000', bw: 170, bh: 74, kusu: 8, krok: 12, vyc: 12, vule: 1.5, snizeni: 2, rohy: 3 }, SIT(1.4, 0.8, 3.85, 3.5, 400, 300)),
    opasek: Object.assign({ obvod: 950, sirka: 35, direk: 5, rozestup: 25, spicka: 100, konec: 'spicka', prehyb: 75, tyc: 4, trn: 5, spoj: 'steh', poutek: 2, dirka: 4.5, sirkaPoutka: 12 }, SIT(3.5, 2, 5, 4, 1300, 100)),
    nuz: Object.assign({ delka: 110, sirka: 26, tl: 3, spicka: 'drop', rs: 30, rt: 20, zanoreni: 35, kon: 'prelozene', klinek: true, vule: 1, zada: 0, poutko: true, opasek: 40, tlOpasku: 4, sirkaPoutka: 28 }, SIT(3, 2, 4, 5, 300, 200)),
    naradi: Object.assign({ tvar: 'kleste', delka: 180, sirka: 52, tl: 11, zanoreni: 120, klinek: false, vule: 1.5, zada: 60, poutko: true, opasek: 40, tlOpasku: 4, sirkaPoutka: 32, body: [[0.5, 1], [0.32, 0.86], [0.2, 0.62], [0, 0.5], [0.05, 0.1], [0.25, 0], [0.75, 0], [0.95, 0.1], [1, 0.5], [0.8, 0.62], [0.68, 0.86]] }, SIT(3, 2, 5, 5, 300, 200)),
    sesit: Object.assign({ format: 'A5', w: 148, h: 210, tl: 12, deska: 1, kapsa: 65, vule: 2, rohy: 8, pero: true, tuzka: 10, sirkaPoutka: 26 }, SIT(1.6, 1, 4, 4, 400, 300)),
    klicenka: Object.assign({ typ: 'smycka', sirka: 20, delka: 75, konec: 'kulaty', krouzek: 32, drat: 2.5, tvar: 'kapka', vel: 55, pasek: 18 }, SIT(2.4, 2.4, 4, 4, 200, 150)),
    taska: Object.assign({ w: 340, h: 300, d: 100, roh: 45, deleny: true, zaves: 'ucha', uchoS: 25, uchoD: 560, popruh: 1100, klopa: false, klopaD: 170, krouzek: 5 }, SIT(2, 1.2, 5, 5, 1200, 700)),
  };
  const spolecne = { t: [0.6, 6], ti: [0.4, 4], roztec: [2.5, 8], kraj: [2, 8], kuzeS: [100, 3000], kuzeV: [50, 1500] };
  const mz = (k, o) => Object.fromEntries(Object.entries(Object.assign({}, spolecne, o)).map(([a, b]) => [k + '.' + a, b]));
  const MEZE = Object.assign({ 'razba.vel': [3, 80], 'razba.x': [0, 100], 'razba.y': [0, 100], 'razba.uhel': [-180, 180], 'razba.odsun': [1.5, 30], 'razba.razidlo': [2, 25], 'cena.odpad': [0, 300], 'cena.kusu': [1, 1000, true], 'cena.prirazka': [0, 1000] },
    Object.fromEntries(['kuzeA', 'kuzeB', 'kusA', 'kusB', 'nit', 'kovani', 'ostatni', 'hodin', 'sazba'].map(k => ['cena.' + k, [0, 1e6]])),
    mz('karty', { t: [0.6, 3], ti: [0.4, 2], roztec: [2.5, 6], kraj: [2, 6], n: [0, 3, true], kc: [1, 3, true], stred: [0, 8, true], kw: [40, 130], kh: [35, 130], krok: [8, 25], vyc: [6, 25], vule: [0.5, 6], rohy: [0, 20] }),
    mz('penezenka', { t: [0.6, 3], ti: [0.4, 2], roztec: [2.5, 6], kraj: [2, 6], nL: [0, 4, true], nP: [0, 4, true], kc: [1, 2, true], bw: [100, 200], bh: [50, 110], kusu: [1, 40, true], krok: [8, 25], vyc: [6, 25], vule: [0.5, 6], snizeni: [0, 8], rohy: [0, 8] }),
    mz('opasek', { t: [1.5, 6], ti: [1, 3], obvod: [350, 1700], sirka: [12, 60], direk: [3, 11, true], rozestup: [15, 40], spicka: [40, 250], prehyb: [45, 130], tyc: [2, 8], trn: [3, 10], poutek: [0, 2, true], dirka: [2, 8], sirkaPoutka: [8, 25] }),
    mz('nuz', { t: [1.5, 5], ti: [1, 4], roztec: [3, 6], delka: [30, 400], sirka: [8, 90], tl: [0.8, 9], rs: [8, 70], rt: [3, 45], zanoreni: [0, 90], vule: [0.3, 6], zada: [0, 150], opasek: [15, 80], tlOpasku: [2, 10], sirkaPoutka: [16, 60], kraj: [3, 10] }),
    mz('naradi', { t: [1.5, 5], ti: [1, 4], roztec: [3, 6], delka: [40, 450], sirka: [8, 220], tl: [1, 45], zanoreni: [25, 420], vule: [0.3, 8], zada: [0, 150], opasek: [15, 80], tlOpasku: [2, 10], sirkaPoutka: [16, 60], kraj: [3, 10] }),
    mz('sesit', { t: [0.8, 3.5], ti: [0.4, 2.5], roztec: [2.5, 6], kraj: [2.5, 6], w: [60, 330], h: [80, 440], tl: [2, 60], deska: [0.2, 4], kapsa: [30, 90], vule: [1, 8], rohy: [0, 30], tuzka: [6, 18], sirkaPoutka: [15, 60] }),
    mz('klicenka', { t: [1, 4], sirka: [12, 45], delka: [35, 160], krouzek: [15, 60], drat: [1.5, 6], vel: [35, 110], pasek: [10, 40], kraj: [2.5, 6] }),
    mz('taska', { t: [1, 4], roztec: [3, 8], kraj: [3, 10], w: [120, 600], h: [100, 550], d: [25, 250], roh: [30, 150], uchoS: [15, 50], uchoD: [250, 900], popruh: [500, 1600], klopaD: [60, 500], krouzek: [3, 8] }));
  const DRUHY = { penezenka: 'Peněženka', karty: 'Pouzdro na karty', opasek: 'Opasek', nuz: 'Pouzdro na nůž', naradi: 'Pouzdro na nářadí', sesit: 'Obal na sešit', klicenka: 'Klíčenka', taska: 'Taška' };
  const BANKOVKY = { czk5000: [170, 74], czk2000: [164, 74], czk1000: [158, 74], czk500: [152, 69], vlastni: null };   // ČNB, tolerance ± 1,5 mm
  const SESITY = { A4: [210, 297], B5: [176, 250], A5: [148, 210], A6: [105, 148], vlastni: null };
  /* obrysy nářadí v jednotkovém rámu (x 0–1, y 0 nahoře = rukojeť, 1 dole = co jde do pouzdra první) */
  const NARADI = {
    kleste: ['Kleště', [[0.5, 1], [0.41, 0.99], [0.34, 0.93], [0.28, 0.82], [0.2, 0.72], [0.17, 0.64], [0.2, 0.56], [0.08, 0.42], [0, 0.22], [0.02, 0.05], [0.12, 0], [0.25, 0.05], [0.36, 0.3], [0.5, 0.48], [0.64, 0.3], [0.75, 0.05], [0.88, 0], [0.98, 0.05], [1, 0.22], [0.92, 0.42], [0.8, 0.56], [0.83, 0.64], [0.8, 0.72], [0.72, 0.82], [0.66, 0.93], [0.59, 0.99]]],
    nuzky: ['Nůžky', [[0.5, 1], [0.44, 0.97], [0.36, 0.7], [0.34, 0.5], [0.2, 0.36], [0.03, 0.24], [0, 0.12], [0.08, 0.02], [0.26, 0], [0.4, 0.08], [0.45, 0.24], [0.5, 0.34], [0.55, 0.24], [0.6, 0.08], [0.74, 0], [0.92, 0.02], [1, 0.12], [0.97, 0.24], [0.8, 0.36], [0.66, 0.5], [0.64, 0.7], [0.56, 0.97]]],
    sroubovak: ['Šroubovák', [[0.4, 1], [0.38, 0.98], [0.38, 0.46], [0.2, 0.42], [0.02, 0.36], [0, 0.08], [0.12, 0], [0.88, 0], [1, 0.08], [0.98, 0.36], [0.8, 0.42], [0.62, 0.46], [0.62, 0.98], [0.6, 1]]],
    metr: ['Svinovací metr', [[0.08, 1], [0, 0.93], [0, 0.2], [0.1, 0.05], [0.3, 0], [0.75, 0], [0.92, 0.08], [1, 0.25], [1, 0.93], [0.92, 1]]],
    hranol: ['Telefon, multitool, krabička', [[0.08, 1], [0, 0.96], [0, 0.04], [0.08, 0], [0.92, 0], [1, 0.04], [1, 0.96], [0.92, 1]]],
    valec: ['Svítilna, tužky, válec', [[0.06, 1], [0, 0.97], [0, 0], [1, 0], [1, 0.97], [0.94, 1]]],
    vlastni: ['Vlastní obrys', null],
  };
  const PISMA = { marcellus: 'Marcellus – antikva', cinzel: 'Cinzel – ozdobná antikva', bebas: 'Bebas Neue – úzké', alfaslab: 'Alfa Slab – tučné', courgette: 'Courgette – psací', greatvibes: 'Great Vibes – kaligrafie' };
  const VYCTY = { druh: Object.keys(DRUHY), 'razba.pismo': Object.keys(PISMA), 'razba.bordura': ['zadna', 'linka', 'razidlo'], 'cena.zpusob': ['rozlozeni', 'dily', 'kus'], dirky: ['kruh', 'sikme', 'kriz'], format: ['A4', 'A3', 'Letter'], 'penezenka.bankovka': Object.keys(BANKOVKY), 'sesit.format': Object.keys(SESITY), 'opasek.konec': ['spicka', 'kulaty', 'rovny'], 'opasek.spoj': ['steh', 'nyty'], 'nuz.spicka': ['drop', 'rovna', 'dyka'], 'nuz.kon': ['prelozene', 'dvoudilne'], 'naradi.tvar': Object.keys(NARADI), 'klicenka.typ': ['smycka', 'privesek'], 'klicenka.konec': ['kulaty', 'spicka', 'rovny'], 'klicenka.tvar': ['kapka', 'kruh', 'stit', 'obdelnik'], 'taska.zaves': ['ucha', 'popruh', 'oboje', 'nic'] };
  const UPRAVY = [];
  function uprav(p) {
    const b = BANKOVKY[p.penezenka.bankovka], f = SESITY[p.sesit.format];
    if (b) [p.penezenka.bw, p.penezenka.bh] = b;
    if (f) [p.sesit.w, p.sesit.h] = f;
    // barvy jdou rovnou do kreseb: z cizího souboru nebo odkazu smí přijít jen zápis #rrggbb
    for (const k of ['barva', 'barvaVnitrni', 'barvaNiti']) if (!/^#[0-9a-f]{6}$/i.test(p[k])) p[k] = VYCHOZI[k];
    let B = p.naradi.body; const v = VYCHOZI.naradi.body;
    if (!Array.isArray(B)) B = v; B = B.filter(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).map(q => [r3(mez(q[0], 0, 1)), r3(mez(q[1], 0, 1))]).slice(0, 40);
    p.naradi.body = B.length >= 3 && Math.abs(Q.obsah(B)) > 0.03 ? B : v.map(q => q.slice());
    p.naradi.zanoreni = Math.min(p.naradi.zanoreni, p.naradi.delka);
    p.razba.text = String(p.razba.text || '').replace(/\s+/g, ' ').slice(0, 24); p.razba.dil = String(p.razba.dil || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 20); p.cena.mena = String(p.cena.mena || 'Kč').replace(/[<>&"]/g, '').slice(0, 6) || 'Kč';
    // vada = {m: 'A' | 'B' kůže, k: kolikátý kus, b: [[x, y]…]} v mm od levého horního rohu kusu
    p.vady = (Array.isArray(p.vady) ? p.vady : []).filter(v => v && Array.isArray(v.b)).slice(0, 60).map(v => ({ m: v.m === 'B' ? 'B' : 'A', k: mez(Math.round(Number(v.k) || 0), 0, 20), b: v.b.filter(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).slice(0, 80).map(q => [Math.round(mez(q[0], -50, 3050) * 10) / 10, Math.round(mez(q[1], -50, 1550) * 10) / 10]) })).filter(v => v.b.length > 2 && Math.abs(Q.obsah(v.b)) > 1);
    for (const f of UPRAVY) f(p);
  }

  /* ---------- křivky a ohyby ---------- */
  /** Lomená → funkce vzdálenost po čáře → bod; s délkou .L */
  function podelCary(B) {
    const S = [0]; for (let i = 1; i < B.length; i++) S.push(S[i - 1] + vzd(B[i], B[i - 1]));
    const f = d => { let a = 0, b = B.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= d) a = m; else b = m; } const k = (d - S[a]) / (S[b] - S[a] || 1); return [B[a][0] + (B[b][0] - B[a][0]) * k, B[a][1] + (B[b][1] - B[a][1]) * k, Math.atan2(B[b][1] - B[a][1], B[b][0] - B[a][0])]; };
    f.L = S[S.length - 1]; f.S = S; return f;
  }
  const delka = B => podelCary(B).L;
  /** Křivka z úseků [délka, úhel]; kotva: v místě s leží bod P a tečna má úhel a. C(s) → [x, z, φ]; mimo konce pokračuje rovně. */
  function krivka(U, kotva) {
    const Z = []; let x = 0, z = 0, f = 0, s = 0;
    const dal = (q, d) => { const k = q.L > 1e-12 ? q.a / q.L : 0; return Math.abs(k) < 1e-9 ? [q.x + Math.cos(q.f) * d, q.z + Math.sin(q.f) * d, q.f] : [q.x + (Math.sin(q.f + k * d) - Math.sin(q.f)) / k, q.z - (Math.cos(q.f + k * d) - Math.cos(q.f)) / k, q.f + k * d]; };
    for (const [L, a] of U) { const q = { s, L, a: a || 0, x, z, f }; Z.push(q); [x, z, f] = dal(q, L); s += L; }
    Z.push({ s, L: 1e6, a: 0, x, z, f });
    const syr = d => { if (d < 0) { const q = Z[0]; return [q.x + Math.cos(q.f) * d, q.z + Math.sin(q.f) * d, q.f]; } let i = Z.length - 1; while (i > 0 && Z[i].s > d) i--; return dal(Z[i], d - Z[i].s); };
    if (!kotva) { const C0 = d => syr(d); C0.L = s; return C0; }
    const o = syr(kotva.s), da = kotva.a - o[2], c = Math.cos(da), w = Math.sin(da), C = d => { const q = syr(d), X = q[0] - o[0], Y = q[1] - o[1]; return [kotva.P[0] + X * c - Y * w, kotva.P[1] + X * w + Y * c, q[2] + da]; };
    C.L = s; return C;
  }
  /** Místa dělení sítě v obloucích. */
  function delit(U, od = 0) { const V = []; let s = od; for (const [L, a] of U) { if (a) { const n = Math.max(2, Math.ceil(Math.abs(a) / 0.16)); for (let i = 0; i <= n; i++) V.push(s + L * i / n); } s += L; } return V; }
  /** bod na křivce posunutý o v ve směru levé normály */
  const vedle = (q, v) => [q[0] - Math.sin(q[2]) * v, q[1] + Math.cos(q[2]) * v];
  const pamet = f => { let k = null, v; return x => { if (k !== x) { k = x; v = f(x); } return v; }; };
  /** Smyčka kůže kolem tyčky: ramena se za ní zase sbíhají na rozteč středů sep. Úhly jsou při cestě ven kladné = pryč od osy. */
  function oko(d, t, sep) {
    let r0 = d / 2 + t / 2 + 0.2; const r1 = t / 2 + 1; if (sep / 2 > r0) r0 = sep / 2;
    const b = Math.acos(Math.min(1, (sep / 2 + r1) / (r0 + r1))), L = 2 * r1 * b + r0 * (PI + 2 * b);
    return { L, stred: (r0 + r1) * Math.sin(b), dosah: (r0 + r1) * Math.sin(b) + r0 + t / 2, useky: z => [[r1 * b, z * b], [r0 * (PI + 2 * b), -z * (PI + 2 * b)], [r1 * b, z * b]] };
  }

  /* ---------- obrysy a švy ---------- */
  const oblouk = (x, y, r, a, b, n) => { n = n || Math.max(2, Math.ceil(Math.abs(b - a) / 0.035)); return Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos(a + (b - a) * i / n), y + r * Math.sin(a + (b - a) * i / n)]); };
  /** Obdélník x, y, w, h se zaoblením rohů [levý horní, pravý horní, pravý dolní, levý dolní]. */
  function ram(x, y, w, h, r) {
    const R = (Array.isArray(r) ? r : [r, r, r, r]).map(q => Math.min(q || 0, w / 2, h / 2)), X = x + w, Y = y + h, roh = (k, cx, cy, a) => (R[k] > 0.05 ? oblouk(cx, cy, R[k], a, a + PI / 2) : null);
    return [...(roh(0, x + R[0], y + R[0], PI) || [[x, y]]), ...(roh(1, X - R[1], y + R[1], -PI / 2) || [[X, y]]), ...(roh(2, X - R[2], Y - R[2], 0) || [[X, Y]]), ...(roh(3, x + R[3], Y - R[3], PI / 2) || [[x, Y]])];
  }
  /** Kde se čára láme (zatáčka aspoň 45° na délce jednoho stehu) → vzdálenosti rohů. */
  function rohy(B, p, zavrena) {
    const f = podelCary(B), n = B.length, V = [];
    for (let i = zavrena ? 0 : 1; i < n - 1; i++) { const a = B[i ? i - 1 : n - 2], b = B[i], c = B[i + 1]; let d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); d -= 2 * PI * Math.round(d / (2 * PI)); if (Math.abs(d) > 1e-6) V.push([f.S[i], d]); }
    const R = [], ok = 0.9 * p; let Z = V;
    // ostré rohy mají díru každý svou, i když jsou k sobě blíž než jeden krok (úzký pásek)
    { const w = q => f(zavrena ? ((q % f.L) + f.L) % f.L : mez(q, 0, f.L)), sm2 = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), od = (a, b) => { const d = Math.abs(a - b); return zavrena ? Math.min(d, f.L - d) : d; };
      const O = V.filter(q => { if (Math.abs(q[1]) < 1.35) return false; const M = w(q[0]), z = sm2(M, w(q[0] + 0.3 * p)) - sm2(w(q[0] - 0.3 * p), M); return Math.abs(z - 2 * PI * Math.round(z / (2 * PI))) > 1.2; });
      for (const q of O) if (R.every(r => od(r, q[0]) > 0.55 * p)) R.push(q[0]);
      Z = V.filter(q => R.every(r => od(r, q[0]) > 1.2 * p)); }
    for (;;) {
      let nej = null; const O = []; for (let i = 0; i < Z.length; i++) { let s = 0, m = 0; for (let j = i; j < Z.length && Z[j][0] - Z[i][0] <= ok; j++) { s += Z[j][1]; m += Z[j][1] * Z[j][0]; } O.push({ s, m: m / (s || 1) }); if (!nej || Math.abs(s) > Math.abs(nej.s) + 1e-9) nej = O[i]; }
      // oblouk má stejnou zatáčku na víc místech: díra patří doprostřed
      if (nej) { let k = O.indexOf(nej), m = nej.m; while (k + 1 < O.length && Math.abs(O[k + 1].s) > Math.abs(nej.s) * 0.9 && O[k + 1].m - m < 0.6 * p && O[k + 1].m - nej.m < 3 * p) m = O[++k].m; nej = { s: nej.s, m: (nej.m + m) / 2 };
        // zaoblený roh: přesný střed zatáčky, ať vyjde zleva i zprava stejně
        if (!Z.some(q => Math.abs(q[1]) > 0.6 && Math.abs(q[0] - nej.m) < 1.2 * p)) for (let i = 0; i < 4; i++) { let a = 0, b = 0; for (const q of Z) if (Math.abs(q[0] - nej.m) < 1.2 * p && q[1] * nej.s > 0) { a += q[1]; b += q[1] * q[0]; } if (a) nej.m = b / a; } }
      if (!nej || Math.abs(nej.s) < PI / 4) break;
      // zub v čáře (tam a hned zpět) není roh: rozhoduje směr kousek před a kousek za
      const w = q => f(zavrena ? ((q % f.L) + f.L) % f.L : mez(q, 0, f.L)), A = w(nej.m - 0.6 * p), M = w(nej.m), E = w(nej.m + 0.6 * p); let zat = Math.atan2(E[1] - M[1], E[0] - M[0]) - Math.atan2(M[1] - A[1], M[0] - A[0]); zat = Math.abs(zat - 2 * PI * Math.round(zat / (2 * PI)));
      if (zat > 0.5) if (Math.abs(nej.s) > 1.35 || [...R, ...(zavrena ? [] : [0, f.L])].every(q => Math.abs(q - nej.m) > 3 * p)) R.push(nej.m); const zb = Z.length; Z = Z.filter(q => Math.abs(q[0] - nej.m) > 1.2 * p && (!zavrena || f.L - Math.abs(q[0] - nej.m) > 1.2 * p)); if (Z.length === zb) break;
    }
    return R.sort((a, b) => a - b);
  }
  /** Díry po čáře B: v každém rohu a na koncích díra, mezi nimi stejné kroky nejblíž rozteči p. */
  function rozdel(B, p, o = {}) {
    const f = podelCary(B), zav = o.zavrena; let R = o.rohy || rohy(B, p, zav); const D = [];
    if (zav) { if (!R.length) R = [o.start || 0]; const V = R.map(q => ((q % f.L) + f.L) % f.L).sort((a, b) => a - b); R = V.concat(V[0] + f.L); } else R = [0, ...R.filter(q => q > 0.6 * p && q < f.L - 0.6 * p), f.L];
    let mn = Infinity, mx = 0;
    for (let i = 0; i < R.length - 1; i++) { const L = R[i + 1] - R[i], n = Math.max(1, Math.round(L / p - 1e-6)); mn = Math.min(mn, L / n); mx = Math.max(mx, L / n); for (let k = 0; k < n; k++) { const s = (R[i] + L * k / n) % f.L; D.push([...f(s).slice(0, 2), R[i] + L * k / n]); } }
    if (!zav) D.push([...B[B.length - 1], f.L]);
    return { b: D.map(q => [q[0], q[1]]), s: D.map(q => q[2]), roztec: [mn, mx], L: f.L };
  }
  const zavri = r => r.concat([r[0]]);
  /** Nejdelší souvislá část prstence, kde uvnitr(bod) > 0 (hranice se dopočítá). */
  function vyrez(r, g) {
    const n = r.length, G = r.map(g), V = []; if (G.every(x => x > 0)) return zavri(r);
    let z = G.findIndex((x, i) => x <= 0 && G[(i + 1) % n] > 0); if (z < 0) return []; let t = null;
    const mezi = (a, b) => { let k = 0, l = 1; const v = x => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x], ga = g(a) > 0; for (let i = 0; i < 40; i++) { const m = (k + l) / 2; if (g(v(m)) > 0 === ga) k = m; else l = m; } return v((k + l) / 2); };
    for (let q = 0; q < n; q++, z++) { const i = z % n, j = (z + 1) % n; if (G[i] <= 0 && G[j] > 0) { t = [mezi(r[i], r[j])]; V.push(t); } if (G[j] > 0) t.push(r[j]); else if (G[i] > 0) { t.push(mezi(r[i], r[j])); t = null; } }
    return V.sort((a, b) => delka(b) - delka(a))[0].filter((b, i, a) => !i || vzd(b, a[i - 1]) > 1e-6);
  }
  const kladne = r => (Q.obsah(r) < 0 ? r.slice().reverse() : r), nejvetsi = O => Q.kusy(O.length > 1 ? Q.sjednot(O) : O)[0].obrys;

  /* ---------- stavba ---------- */
  function dilna(p, druh) {
    const q = p[druh], c = { q, p: q.roztec, s: q.kraj, t: q.t, ti: q.ti }, D = [], S = [], N = [], X = [], H = [];
    c.nahoru = L => (q.vidlicky ? Math.ceil(L / c.p - 1e-6) * c.p : L);
    c.dil = o => { const d = Object.assign({ mat: 'A', t: c.t, ohyby: [], kruhy: [], rx: [], ry: [], vrstva: 0 }, o); D.push(d); return d; };
    /** členy švu: díry (body b švu), které díl překrývá, v jeho souřadnicích; přerušené úseky zvlášť */
    c.sev = (id, nazev, b, o = {}) => { const v = Object.assign({ id, nazev, n: b.length, b, typ: 'nit', uzavreny: false, cleny: [] }, o); S.push(v); return v; };
    c.clen = (v, dil, mapa, ma) => { let t = null; v.b.forEach((b, i) => { if (ma && !ma(b, i)) { t = null; return; } if (!t) { t = { dil: dil.id, od: i, b: [] }; v.cleny.push(t); } t.b.push(mapa ? mapa(b) : b.slice()); }); };
    c.napln = o => N.push(o); c.doplnek = o => X.push(o); c.hlas = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? pole.map(x => (x.includes('.') || x in p ? x : druh + '.' + x)) : [], oprava });
    c.rovne = (ox, oy, z, lic) => (x, y, h) => [ox + lic * x, -(oy + y), z + lic * h];
    return { c, D, S, N, X, H };
  }

  /* ---- kapsy na karty: svislý rastr společný všem dílům ---- */
  /** o: {n, kh, T, vyc, krok, nad, minYb, L: y0 → délka celé čáry a počet?} Hrany kapes vždy uprostřed mezi dvěma dírami. */
  function rastr(c, o) {
    const s = c.s, e = o.e || 0, hl = o.kh + o.T / 2 + e - o.vyc, n = o.n; let V0 = Math.max(o.minYb - s, n ? o.nad + o.vyc + (n - 1) * o.krok + hl - s : 20);
    for (let i = 0; i < 400; i++) {
      const { V, pv } = o.kroky(V0), yb = s + V, mk = Math.max(Math.ceil((2 * s + 2) / pv - 1e-9), Math.round(o.krok / pv)), k = Math.round((yb - hl - s) / pv - 0.5), kr = mk * pv, k1 = k - (n - 1) * mk;
      if (!n) return { pv, yb, krok: kr, vrch: [], radky: [] };
      const horni = yb - e - (n - 1) * kr - o.T / 2 - o.kh;
      if (horni >= o.nad - 1e-6 && k1 >= 1) return { pv, yb, krok: kr, vrch: Array.from({ length: n }, (_, j) => s + (k1 + j * mk + 0.5) * pv), radky: Array.from({ length: n }, (_, j) => yb - e - (n - 1 - j) * kr), horni };
      V0 = V + Math.max(0.3, Math.min(c.p, o.nad - horni));
    }
    throw new Error('Kapsy se do výšky nevejdou.');
  }
  /** Přidá n kapes na podklad (díl zaklad) do obdélníku x0 … x0 + W; pos(x, y, vyska, h, u) = bod nad rubem podkladu. */
  function kapsy(c, o) {
    const { R, W, x0, n, zaklad, sevy, pre, popis, rb, T, kw, kh } = o, s = c.s, ti = c.ti, ins = s + Math.max(2.5, s * 0.7), K = [];
    const pr = Math.min(3, R.krok - 2 * s), lift = (j, x, y) => { let v = 0, a = Math.min(x, W - x); const ku = o.kul || 0, sy = y - (R.yb - ku); if (ku && sy > 0 && a < s + ku) a = s + ku - Math.hypot(s + ku - a, sy); for (let i = 0; i < j; i++) v += sm((a - s - 0.4) / 2) * sm((R.radky[i] + s + pr - y) / pr); return v * ti; };
    for (let j = 0; j < n; j++) {
      const top = R.vrch[j], posl = j === n - 1, dno = R.radky[j] + s - top, ram_ = R.krok;
      const O = posl ? ram(0, 0, W, R.yb + s - top, [0, 0, rb[1], rb[0]]) : [[0, 0], [W, 0], [W, ram_], [W - ins, ram_], [W - ins, dno], [ins, dno], [ins, ram_], [0, ram_]];
      const ry = []; for (let i = 0; i < j; i++) { const a = R.radky[i] + s + pr - top, b = pr; for (let k = 0; k <= 4; k++) ry.push(a - b * k / 4); }
      const rx = j ? [0, 1, 2, 3, 4].flatMap(k => [s + 0.4 + 2 * k / 4, W - s - 0.4 - 2 * k / 4]) : [];
      const d = c.dil({ id: pre + (j + 1), nazev: posl ? 'Přední kapsa' : 'T-kapsa ' + (j + 1), kde: popis, mat: 'B', t: ti, O: [O], rx, ry, vrstva: j + 2, poza: (x, y, h, u) => o.pos(x0 + x, top + y, lift(j, x, top + y) + h, u) }); K.push(d);
      for (const v of sevy) c.clen(v, d, b => [b[0] - x0, b[1] - top], b => b[0] > x0 - 0.01 && b[0] < x0 + W + 0.01 && b[1] > top && (posl || b[1] < top + ram_));
      if (!posl) {
        const a = [x0 + ins + s, R.radky[j]], e = [x0 + W - ins - s, R.radky[j]], v = c.sev(pre + 'dno' + (j + 1), `Dno T-kapsy ${j + 1}`, rozdel([a, e], c.p).b, { kde: popis });
        c.clen(v, zaklad); c.clen(v, d, b => [b[0] - x0, b[1] - top]);
      }
      const kx = x0 + (W - kw) / 2, ky = R.radky[j] - T / 2 - kh;
      c.napln({ id: pre + 'karta' + (j + 1), nazev: 'Karta', nosic: d.id, O: ram(kx - x0, ky - top, kw, kh, 3.18), h: [0.05, 0.7 * ti], T, sloupec: n * T + (n - 1) * ti, barva: ['#3b6ea5', '#b0413e', '#3f8f6b', '#c9a13b'][(j + (o.posunBarev || 0)) % 4] });
    }
    return K;
  }
  /** Čára U: dolů po levé straně, po dně a nahoru; r = zaoblení čáry stehu (0 = ostrý roh s dírou). */
  function uCara(x0, y0, x1, y1, r) {
    if (r < 0.05) return [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
    return [[x0, y0], ...oblouk(x0 + r, y1 - r, r, PI, PI / 2), ...oblouk(x1 - r, y1 - r, r, PI / 2, 0), [x1, y0]];
  }

  function karty(p) {
    const Z = dilna(p, 'karty'), { c } = Z, { q, s } = c, n = q.n, T = q.kc * TL_KARTY, Ts = q.stred * TL_KARTY, kul = q.rohy > 1.2 * s ? q.rohy - s : 0, R0 = kul ? q.rohy : Math.min(q.rohy, s);
    const Ws = c.nahoru(q.kw + Math.max(n ? n * T + (n - 1) * c.ti : 0, Ts) + q.vule), W = Ws + 2 * s;
    // v zaobleném dně karta nedosáhne až ke stehu, rohy se jí opřou o oblouk: o kolik zůstane výš
    const e = (() => { let v = 0; const rc = Math.abs(q.kw - 85.6) < 0.5 && Math.abs(q.kh - 54) < 0.5 ? 2.88 : 0; if (kul) for (const tl of [n ? n * T + (n - 1) * c.ti : 0, Ts]) { const K = kul - tl / 2 - rc, g = K - (Ws - tl - q.kw) / 2 + 0.1; if (K > 0 && g > 0) v = Math.max(v, K - Math.sqrt(Math.max(0, K * K - g * g))); } return v; })();
    const R = rastr(c, { n, kh: q.kh, T, e, vyc: q.vyc, krok: q.krok, nad: 2, minYb: q.kh + Ts / 2 + e + (q.stred || !n ? 2 : 0), kroky: V0 => {
      if (!kul) { const nv = q.vidlicky ? Math.ceil(V0 / c.p - 1e-6) : Math.max(1, Math.round(V0 / c.p)), V = q.vidlicky ? nv * c.p : V0; return { V, pv: V / nv }; }
      const L = delka(uCara(s, s, s + Ws, s + V0, kul)); return { V: V0, pv: L / Math.round(L / c.p) };
    } }), H = R.yb + s;
    if (!n && !q.stred) c.hlas('chyba', 'Pouzdro nemá žádnou kapsu. Přidejte kapsy nebo karty doprostřed.', ['n', 'stred']);
    const v = c.sev('obvod', 'Obvod', rozdel(uCara(s, s, s + Ws, R.yb, kul), c.p, kul ? { rohy: [] } : {}).b), vyk = Math.min(9, q.vyc * 0.8, R.vrch.length ? R.vrch[0] - 2 : 20), rv = Math.min(11, W / 5);
    // výkroj na palec: oblouk výšky vyk, půlka tětivy a
    const a = Math.min(rv, W / 4), rr = (a * a + vyk * vyk) / (2 * vyk), al = Math.asin(Math.min(1, a / rr)), obr = ram(0, 0, W, H, [0, 0, R0, R0]);
    if (q.vykroj && vyk > 2) obr.splice(1, 0, ...oblouk(W / 2, vyk - rr, rr, PI / 2 + al, PI / 2 - al, 24));
    for (const [id, nazev, lic] of [['predni', 'Přední díl', 1], ['zadni', 'Zadní díl', -1]]) {
      const pos = (x, y, h) => [lic * (x - W / 2), H / 2 - y, lic * h], d = c.dil({ id, nazev, O: [obr], vrstva: 1, poza: pos }); c.clen(v, d, lic > 0 ? null : b => [W - b[0], b[1]]);
      // švy zadní strany v jejích vlastních souřadnicích
      const vv = lic > 0 ? v : { b: v.b.map(b => [W - b[0], b[1]]), cleny: v.cleny };
      kapsy(c, { R, W, x0: 0, n, zaklad: d, sevy: [vv], pre: lic > 0 ? 'p' : 'z', popis: lic > 0 ? 'vpředu' : 'vzadu', kul, rb: [R0, R0], T, kw: q.kw, kh: q.kh, posunBarev: lic > 0 ? 0 : 2, pos: (x, y, h) => pos(x, y, c.t + h) });
    }
    if (q.stred) c.napln({ id: 'stred', nazev: 'Karty uprostřed', nosic: 'predni', O: ram((W - q.kw) / 2, R.yb - e - Ts / 2 - q.kh, q.kw, q.kh, 3.18), h: [-Math.min(0.6, Ts / 2), 0], T: Ts, sloupec: Ts, barva: '#8a8f98' });
    if (n || q.stred) c.hlas('ok', `Karta se vejde: mezi švy je ${cz(Ws, 1)} mm, s tloušťkou všech karet potřebuje ${cz(q.kw + Math.max(n ? n * T + (n - 1) * c.ti : 0, Ts), 1)} mm.`);
    c.pojme = n * 2 * q.kc + q.stred; return hotovo(Z, p, 'karty', [['Hotové pouzdro', `${cz(W)} × ${cz(H)} mm`, 'pro ' + pocet(c.pojme, 'kartu', 'karty', 'karet')]]);
  }

  function penezenka(p) {
    const Z = dilna(p, 'penezenka'), { c } = Z, { q, s, t, ti } = c, T = q.kc * TL_KARTY, nmax = Math.max(q.nL, q.nP), st = n => n * (ti + T), Tk = n => (n ? n * T + (n - 1) * ti : 0), bt = q.kusu * TL_BANKOVKY;
    const r = Math.max(0.5, (st(q.nL) + st(q.nP)) / 2), fi = PI * (r + ti / 2), fo = PI * (r + ti + bt + t / 2);
    let Ws = c.nahoru(85.6 + Tk(nmax) + q.vule); const chce = q.bw + bt + q.vule; if (2 * Ws + 2 * s + fi < chce) Ws = c.nahoru((chce - fi - 2 * s) / 2);
    const W = Ws + 2 * s, Li = 2 * W + fi, Lo = 2 * W + fo, sn = q.snizeni, Rr = Math.min(q.rohy, s);
    const R = rastr(c, { n: nmax, kh: 54, T, vyc: q.vyc, krok: q.krok, nad: 2, minYb: q.bh + bt / 2 + 2 - sn, kroky: V0 => { const nv = q.vidlicky ? Math.ceil(V0 / c.p - 1e-6) : Math.max(1, Math.round(V0 / c.p)), V = q.vidlicky ? nv * c.p : V0; return { V, pv: V / nv }; } }), H = R.yb + s, Ho = H + sn;
    // vnitřní díl se ohýbá kolem kapes, vnější leží na něm a v ohybu má navíc místo na bankovky – v otevřené peněžence se tam vyboulí
    const uhel = u => 0.12 + (PI - 0.12) * u, Ci = pamet(u => krivka([[W, 0], [fi, uhel(u)], [W, 0]], { s: Li / 2, P: [0, 0], a: 0 }));
    const Co = pamet(u => {
      const C = Ci(u), d = (ti + t) / 2, A = vedle(C(W), -d), B = vedle(C(W + fi), -d), cil = vzd(A, B), th = uhel(u), U = a => [[fo / 4, th / 4 - a], [fo / 2, th / 2 + 2 * a], [fo / 4, th / 4 - a]], tet = a => vzd(krivka(U(a))(0), krivka(U(a))(fo));
      let a = 0, b = 2.95; if (tet(0) > cil) { for (let i = 0; i < 46; i++) { const m = (a + b) / 2; if (tet(m) > cil) a = m; else b = m; } } else b = 0;
      const seg = [[W, 0], ...U(b), [W, 0]], K = krivka(seg, { s: Lo / 2, P: [0, 0], a: 0 }), dz = A[1] - K(W)[1]; return x => { const v = K(x); return [v[0], v[1] + dz, v[2]]; };
    });
    const posI = (x, y, h, u) => { const [X, Zz] = vedle(Ci(u)(x), h - ti / 2); return [X, H / 2 - y, Zz]; }, rez = (L, f) => [0, ...Array.from({ length: 21 }, (_, i) => W + f * i / 20), L];
    const vne = c.dil({ id: 'vnejsi', nazev: 'Vnější díl', O: [ram(0, 0, Lo, Ho, [0, 0, Rr, Rr])], rx: rez(Lo, fo), ohyby: [[W, 0, W, Ho], [W + fo, 0, W + fo, Ho]], vrstva: 1, poza: (x, y, h, u) => { const [X, Zz] = vedle(Co(u)(Lo - x), t / 2 - h); return [X, H / 2 + sn - y, Zz]; } });
    const vni = c.dil({ id: 'vnitrni', nazev: 'Vnitřní díl', mat: 'B', ohyb: 'udoli', t: ti, O: [ram(0, 0, Li, H, [0, 0, Rr, Rr])], rx: rez(Li, fi), ohyby: [[W, 0, W, H], [W + fi, 0, W + fi, H]], vrstva: 1, poza: posI });
    const cara = rozdel([[s, s], [s, R.yb], [W - s, R.yb]], c.p).b;
    for (const [k, nazev, n, zr] of [['L', 'levá polovina', q.nL, 0], ['P', 'pravá polovina', q.nP, 1]]) {
      const m = b => (zr ? [Li - b[0], b[1]] : b.slice()), v = c.sev('kraj' + k, 'Obvod', cara.map(m), { kde: nazev }); c.clen(v, vne, b => [zr ? Li - b[0] : Lo - b[0], b[1] + sn]); c.clen(v, vni);
      const sevy = [v]; if (n) { const ys = cara.filter(b => Math.abs(b[0] - s) < 1e-6 && b[1] > R.vrch[nmax - n] && b[1] < R.yb - 0.01).map(b => m([W - s, b[1]])).reverse(); const w = c.sev('hrb' + k, 'Kapsy u hřbetu', ys, { kde: nazev }); c.clen(w, vni); sevy.push(w); }
      const RR = Object.assign({}, R, { vrch: R.vrch.slice(nmax - n), radky: R.radky.slice(nmax - n) });
      kapsy(c, { R: RR, W, x0: zr ? W + fi : 0, n, zaklad: vni, sevy, pre: k, popis: nazev, rb: zr ? [0, Rr] : [Rr, 0], T, kw: 85.6, kh: 54, posunBarev: zr * 2, pos: (x, y, h, u) => posI(x, y, ti + h, u) });
    }
    c.napln({ id: 'bankovky', nazev: 'Bankovky', nosic: 'vnitrni', O: [[(Li - q.bw) / 2, R.yb - bt / 2 - q.bh], [(Li + q.bw) / 2, R.yb - bt / 2 - q.bh], [(Li + q.bw) / 2, R.yb - bt / 2], [(Li - q.bw) / 2, R.yb - bt / 2]], h: [-Math.min(bt, 0.35), -0.02], T: bt, sloupec: bt, barva: '#7fae7a' });
    c.hlas('ok', `Bankovky ${cz(q.bw)} × ${cz(q.bh)} mm se vejdou: mezi švy je ${cz(2 * Ws + 2 * s + fi)} mm, na výšku ${cz(R.yb + sn)} mm.`); if (nmax) c.hlas('ok', `Karta se vejde: mezi švy je ${cz(Ws, 1)} mm, s tloušťkou všech karet potřebuje ${cz(85.6 + Tk(nmax), 1)} mm.`);
    if (r + ti > 9) c.hlas('info', `S kartami bude peněženka tlustá přes ${cz(Math.floor(2 * (r + ti + t)))} mm.`, ['nL', 'nP']);
    return hotovo(Z, p, 'penezenka', [['Zavřená peněženka', `${cz(W + r + ti + bt + t)} × ${cz(Ho)} mm`, `tlustá asi ${cz(2 * (r + ti + t) + bt, 0)} mm s kartami`], ['Vnější díl je delší o', `${cz(Lo - Li, 1)} mm`, 'obíhá ohyb po vnější straně']]);
  }

  /* ---- pásek přeložený přes tyčku: klíčenka, opasek, poutko s kroužkem ---- */
  /** Konec pásku šířky w na délce F: body [x, v] od levého kraje k pravému. */
  function konec(w, F, tvar) {
    if (tvar === 'kulaty') return oblouk(w / 2, F - w / 2, w / 2, PI, 0).map(b => b);
    if (tvar === 'spicka') { const k = Math.min(w * 0.55, F * 0.4), z = [[0, F - k], [w * 0.16, F - k * 0.35], [w / 2, F], [w * 0.84, F - k * 0.35], [w, F - k]]; return z; }
    return ram(0, 0, w, F, [0, 0, Math.min(3, w / 5), Math.min(3, w / 5)]).filter(b => b[1] > F / 2).reverse();
  }
  /** Obvod stehu konce pásku od v0 do F (uzavřená čára) */
  function sevKonce(w, F, v0, s, tvar, p) {
    const O = [[0, v0 - s], ...konec(w, F, tvar), [w, v0 - s]], V = Q.kusy(Q.odsad([kladne(O)], -s, false))[0]; if (!V) return null;
    const r = V.obrys.slice(), i = r.reduce((m, b, k) => (b[0] + b[1] < r[m][0] + r[m][1] ? k : m), 0); return rozdel(zavri(r.slice(i).concat(r.slice(0, i))), p, { zavrena: true });
  }

  /** Oprava, která kraj poutka opravdu dostane mezi díry: menší rozteč, steh blíž ke kraji, nebo větší přívěsek */
  const krajPoutka = p => [['Rozteč 3 mm', 'roztec', 3], ['Steh 3 mm od kraje', 'kraj', 3], ...[10, 20, 30].map(x => Math.ceil((p.klicenka.vel + x) / 5) * 5).map(v => [`Velikost ${v} mm`, 'vel', v])].filter(([, pole, h]) => !klicenka(Object.assign({}, p, { zkouska: true, klicenka: Object.assign({}, p.klicenka, { [pole]: h }) })).hlaseni.some(h => h.uroven === 'chyba')).map(([text, pole, hodnota]) => ({ text, pole: 'klicenka.' + pole, hodnota }))[0];
  function klicenka(p) {
    const Z = dilna(p, 'klicenka'), { c } = Z, { q, s, t } = c;
    if (q.typ === 'smycka') {
      const w = q.sirka, o = oko(q.drat, t, t), F = Math.max(30, q.delka - o.dosah), v0 = s + 1;
      const v = sevKonce(w, F, v0, s, q.konec, c.p), Lc = 2 * F + o.L, U = [[F, 0], ...o.useky(1), [F, 0]], C = krivka(U, { s: F, P: [0, -t / 2], a: PI });
      if (!v || w - 2 * s < 0.6 * c.p) { c.hlas('chyba', `Pásek široký ${cz(w)} mm je na dvě řady stehů ${cz(s, 1)} mm od kraje úzký.`, ['sirka'], { text: 'Rozšířit', pole: 'klicenka.sirka', hodnota: Math.ceil(2 * s + 2 * c.p) }); return hotovo(Z, p, 'klicenka', []); }
      const k = konec(w, F, q.konec), O = k.map(b => [b[0], F - b[1]]).concat(k.map(b => [b[0], F + o.L + b[1]]).reverse()), d = c.dil({ id: 'pasek', nazev: 'Pásek klíčenky', O: [O], ry: delit(U), ohyby: [[0, F, w, F], [0, F + o.L, w, F + o.L]], vrstva: 0, poza: (x, y, h) => { const [a, b] = vedle(C(y), h - t / 2); return [x - w / 2, F / 2 - a, b]; } });
      const sv = c.sev('obvod', 'Obvod pásku', v.b, { uzavreny: true }); c.clen(sv, d, b => [b[0], F + o.L + b[1]]); c.clen(sv, d, b => [b[0], F - b[1]]);
      c.doplnek({ typ: 'krouzek', P: [0, F / 2 + o.stred + q.krouzek / 2 - 0.1, 0], R: q.krouzek / 2, d: q.drat, osa: 'z' });
      const vni = q.krouzek - q.drat; if (w > vni * 0.8) c.hlas('varovani', `Do kroužku s vnitřním průměrem ${cz(vni, 1)} mm se pásek široký ${cz(w)} mm neohne rovně.`, ['krouzek'], { text: 'Větší kroužek', pole: 'klicenka.krouzek', hodnota: Math.ceil(w / 0.75 + q.drat) });
      return hotovo(Z, p, 'klicenka', [['Hotová klíčenka', `${cz(w)} × ${cz(F + o.dosah)} mm`, 'bez kroužku'], ['Délka pásku', `${cz(Lc, 1)} mm`, 'rozvinutá']]);
    }
    /* přívěsek: dva stejné tvary, mezi nimi poutko s kroužkem */
    const V = q.vel; let O;
    if (q.tvar === 'kruh') O = oblouk(V / 2, V / 2, V / 2, 0, 2 * PI).slice(0, -1);
    else if (q.tvar === 'kapka') { const r = V * 0.36, a = Math.acos(r / (V - r)); O = oblouk(r, r, r, PI / 2 + a, PI / 2 - a + 2 * PI).concat([[r, V]]); } else if (q.tvar === 'stit') { const w = V * 0.82, rr = V * 0.95; O = [[0, 0], [w, 0], [w, V * 0.45]]; const a = Math.acos((rr - w / 2) / rr), y = V * 0.45; const sk = (V - y) / (rr * Math.sin(a)); O = [[0, 0], [w, 0], ...oblouk(w - rr, 0, rr, 0, a, 24).map(b => [b[0], y + b[1] * sk]), ...oblouk(rr, 0, rr, PI - a, PI, 24).map(b => [b[0], y + b[1] * sk]).slice(1)]; O = nejvetsi(Q.odsad(Q.odsad([kladne(O)], -2.5, true), 2.5, true)); } else O = ram(0, 0, V * 0.62, V, 6);
    { const b = Q.obal([O]); O = O.map(x => [x[0] - b[0], x[1] - b[1]]); } const b0 = Q.obal([O]), w = b0[2], cx = w / 2;
    // čára začíná uprostřed nejdelší rovinky, aby počátek nerozdělil zaoblený roh
    const cara = (() => { const r = nejvetsi(Q.odsad([kladne(O)], -s, true)), n = r.length; let k = 0, m = 0; for (let i = 0; i < n; i++) { const d = vzd(r[i], r[(i + 1) % n]); if (d > m) { m = d; k = i; } } const a = r[k], b = r[(k + 1) % n], S0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [S0, ...r.slice(k + 1), ...r.slice(0, k + 1), S0]; })(), f = podelCary(cara); let dole = 0, my = -1; // začátek přesně dole na ose, ať jsou díry souměrné
    cara.forEach((b, i) => { const a = cara[i - 1]; if (!a || (a[0] - cx) * (b[0] - cx) > 0 || a[0] === b[0]) return; const k = (cx - a[0]) / (b[0] - a[0]), y = a[1] + (b[1] - a[1]) * k; if (y > my) { my = y; dole = f.S[i - 1] + (f.S[i] - f.S[i - 1]) * k; } });
    const v = rozdel(cara, c.p, { zavrena: true, start: dole }), i0 = v.b.reduce((m, b, i) => (b[1] - Math.abs(b[0] - cx) * 0.01 > v.b[m][1] - Math.abs(v.b[m][0] - cx) * 0.01 ? i : m), 0), B = v.b.slice(i0).concat(v.b.slice(0, i0)), sv = c.sev('obvod', 'Obvod přívěsku', B, { uzavreny: true });
    const Xh = [...new Set(B.filter(b => b[1] < b0[3] * 0.45).map(b => Math.round(Math.abs(b[0] - cx) * 1000) / 1000))].sort((x, y) => x - y), min = Xh[0] < 0.01 ? 1 : 0;
    // kraj poutka vychází doprostřed mezi dvě díry, ať pod poutkem nezůstane díra, která jím neprochází
    let nej = null; for (let i = min; i < Xh.length - 1; i++) { const h = Xh[i] + Xh[i + 1], U2 = B.filter(b => b[1] < b0[3] * 0.45 && Math.abs(b[0] - cx) < h / 2), y2 = Math.max(...U2.map(b => b[1])) + s + 2; if (Xh[i + 1] - Xh[i] > 0.84 * c.p && !B.some(b => !U2.includes(b) && Math.abs(b[0] - cx) < h / 2 + 0.4 * c.p && b[1] < y2 + 1) && (!nej || Math.abs(h - q.pasek) < Math.abs(nej - q.pasek))) nej = h; }
    const tw = nej || q.pasek, vni = x => B.filter(b => b[1] < b0[3] * 0.45 && Math.abs(b[0] - cx) < x / 2);
    const T = vni(tw), dno = Math.max(...T.map(b => b[1])) + s + 2, o = oko(q.drat, t, t), nad = 1.5, F = dno + nad, U = [[F, 0], ...o.useky(1), [F, 0]], C = krivka(U, { s: F, P: [-nad, -t / 2], a: PI }), py = tw / 2;
    if (!nej) c.hlas('chyba', 'Kraj poutka nevychází mezi díry. Zvolte menší rozteč nebo jiný tvar.', ['roztec'], p.zkouska ? null : krajPoutka(p));
    else if (Math.abs(tw - q.pasek) > 1) c.hlas('info', `Poutko je široké ${cz(tw, 1)} mm, aby jeho kraje vyšly mezi díry.`, ['pasek']);
    const zved = (x, y) => t * sm((tw / 2 + 0.4 * c.p - Math.abs(x - cx)) / (0.4 * c.p)) * sm((dno + 6 - y) / 6), rx = [0, 1, 2, 3].flatMap(k => [cx - tw / 2 - 0.133 * c.p * k, cx + tw / 2 + 0.133 * c.p * k]), ry = [0, 1, 2, 3, 4].map(k => dno + 1.5 * k);
    for (const [id, nazev, l] of [['lic', 'Přední díl', 1], ['zada', 'Zadní díl', -1]]) { const d = c.dil({ id, nazev, O: [l > 0 ? O : O.map(b => [w - b[0], b[1]]).reverse()], rx, ry, vrstva: 1, poza: (x, y, h) => [l * (x - cx), V / 2 - y, l * (zved(x, y) + h)] }); c.clen(sv, d, l > 0 ? null : b => [w - b[0], b[1]]); }
    const tab = c.dil({ id: 'poutko', nazev: 'Poutko', O: [ram(0, 0, tw, 2 * F + o.L, 1.5)], ry: delit(U), ohyby: [[0, F, tw, F], [0, F + o.L, tw, F + o.L]], poza: (x, y, h) => { const [a, b] = vedle(C(y), h - t / 2); return [x - py, V / 2 - a, b]; } });
    c.clen(sv, tab, b => [b[0] - cx + py, F + o.L + nad + b[1]], b => T.includes(b)); c.clen(sv, tab, b => [b[0] - cx + py, F - nad - b[1]], b => T.includes(b));
    c.doplnek({ typ: 'krouzek', P: [0, V / 2 + nad + o.stred + q.krouzek / 2 - 0.1, 0], R: q.krouzek / 2, d: q.drat, osa: 'z' });
    return hotovo(Z, p, 'klicenka', [['Hotový přívěsek', `${cz(w)} × ${cz(V + nad + o.dosah)} mm`, 'bez kroužku']]);
  }

  /** Pevné poutko (prstenec) kolem průřezu w × v; konce se po délce presah ztenčí na polovinu a sešijí přes sebe. Stejnou kružnici běží oba konce. */
  function prstenec(w, v, t, presah) {
    const r = t / 2 + 0.5, a = PI / 2 * r, W = w - 1, V = Math.max(0.2, v - 1), U = [[W / 2 + presah / 2, 0], [a, PI / 2], [V, 0], [a, PI / 2], [W, 0], [a, PI / 2], [V, 0], [a, PI / 2], [W / 2 - presah / 2, 0]], P = 2 * (W + V) + 4 * a;
    return { P, L: P + presah, U, C: krivka(U, { s: presah / 2, P: [0, 0], a: 0 }), r };
  }

  function opasek(p) {
    const Z = dilna(p, 'opasek'), { c } = Z, { q, s, t, ti } = c, w = q.sirka, o = oko(q.tyc, t, t), np = q.poutek, sp = q.sirkaPoutka;
    // od přezky: volné místo (přezka, pevné poutko), pak sešitý přehyb
    const v0 = Math.max(q.trn * 2 + 3, np ? sp + 6 : 0) + 3, minF = v0 + 2 * c.p + 2 * s + 3; let F = Math.max(q.prehyb, minF); if (F > q.prehyb + 0.01) c.hlas('info', `Přehyb je dlouhý ${cz(F)} mm, kratší by se vedle poutka a trnu nesešil.`, ['prehyb']);
    const fc = F + o.L / 2, stred = fc + q.obvod + PI * t, n = q.direk, posl = stred + (n - 1) / 2 * q.rozestup, L = posl + q.spicka;
    const D = Array.from({ length: n }, (_, i) => [stred + (i - (n - 1) / 2) * q.rozestup, w / 2, q.dirka]);
    const k = konec(w, L, q.konec), r = Math.min(3, w / 5);
    const obr = Q.sjednot([ram(0, 0, L - w, w, [r, 0, 0, r])], [kladne([[L - w * 1.2, 0], ...k.map(b => [b[1], b[0]]), [L - w * 1.2, w]])])[0];
    const st = q.trn, dl = Math.max(o.L + 2 * st + 4, 22), slot = ram(fc - dl / 2, (w - st) / 2, dl, st, st / 2);
    const rovna = F + 6, zb = L - F - o.L - rovna, U = [[F, 0], ...o.useky(1), [rovna, 0], [zb, -2 * PI * 0.88]], C = krivka(U, { s: F + o.L, P: [0, t / 2], a: 0 });
    if (w < q.trn + 8) c.hlas('chyba', 'Pásek je na trn přezky úzký, kolem otvoru by zbylo málo kůže.', ['sirka']);
    const d = c.dil({ id: 'pas', nazev: 'Opasek', O: [kladne(obr), slot], kruhy: D, dira: 'opasek', rx: delit(U).concat(Array.from({ length: 70 }, (_, i) => F + o.L + rovna + zb * i / 69)), ohyby: [[F, 0, F, w], [F + o.L, 0, F + o.L, w]], smer: true, poza: (x, y, h) => { const [a, b] = vedle(C(x), h - t / 2); return [a, w / 2 - y, b]; } });
    if (q.spoj === 'steh') {
      const vr = q.vidlicky ? Math.floor((w - 2 * s) / c.p + 1e-6) * c.p : w - 2 * s; let y0 = (w - vr) / 2; if (vr < c.p * 0.9) { y0 = s; }
      const y1 = w - y0, x1 = F - s, x0 = q.vidlicky ? x1 - Math.floor((x1 - v0) / c.p + 1e-6) * c.p : v0, b = rozdel([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], c.p, { zavrena: true }), v = c.sev('prehyb', 'Přehyb u přezky', b.b, { uzavreny: true });
      if (y1 - y0 < 0.6 * c.p) c.hlas('chyba', 'Na dvě řady stehů je pásek úzký. Zvolte nýty nebo šroubky.', ['sirka'], { text: 'Použít nýty', pole: 'opasek.spoj', hodnota: 'nyty' });
      c.clen(v, d, a => [F + o.L + a[0], a[1]]); c.clen(v, d, a => [F - a[0], a[1]]);
    } else {
      const v = c.sev('prehyb', 'Nýty nebo šroubky u přezky', w >= 28 ? [[v0 + 4, w * 0.27], [v0 + 4, w * 0.73], [F - 7, w * 0.27], [F - 7, w * 0.73]] : [[v0 + 4, w / 2], [F - 7, w / 2]], { typ: 'nyt' });
      c.clen(v, d, a => [F + o.L + a[0], a[1]]); c.clen(v, d, a => [F - a[0], a[1]]); for (const m of v.cleny) for (const b of m.b) d.kruhy.push([b[0], b[1], 4.2]);
    }
    if (np) {
      const pr = Math.max(12, 2 * s + 2), P = prstenec(w + 1.5, 2 * t + 1, ti, pr), z0 = -ti / 2;   // prstenec obepíná opasek a jeho druhý konec
      for (let i = 0; i < np; i++) {
        const xs = F + o.L, x = i ? xs + F + 5 : xs + v0 - sp - 4, hb = Math.max(1, Math.min(sp - 2 * Math.min(s, sp / 3), Math.floor((sp - 2 * Math.min(s, sp / 3)) / c.p + 1e-6) * c.p || sp - 2 * Math.min(s, sp / 3))), dv = [[pr / 2, (sp - hb) / 2], [pr / 2, (sp + hb) / 2]];
        const e = c.dil({ id: 'poutko' + (i + 1), nazev: 'Poutko opasku', kde: i ? 'posuvné' : 'pevné', mat: 'B', t: ti, O: [ram(0, 0, P.L, sp, 0.5)], rx: delit(P.U), ztencit: [[0, pr], [P.L - pr, P.L]], vrstva: 0, poza: (a, y, h) => { const q1 = vedle(P.C(a), ti / 2 - h), X = x - F - o.L + sp - y; return [X, q1[0], z0 + q1[1]]; } });
        const v = c.sev('poutko' + (i + 1), 'Konce poutka přes sebe', dv, { ztenceno: true }); c.clen(v, e); c.clen(v, e, a => [a[0] + P.P, a[1]]);
      }
    }
    c.doplnek({ typ: 'prezka', w, d: q.tyc, x: -o.stred, L: w * 1.05, trn: q.trn });
    if (q.spicka < 60) c.hlas('info', 'Špička kratší než 60 mm nemusí dosáhnout do druhého poutka.', ['spicka']);
    return hotovo(Z, p, 'opasek', [['Pás kůže', `${cz(L)} × ${cz(w)} mm`, `z toho přehyb ${cz(F)} mm`], ['Sedí na obvod', `${cz(q.obvod - (n - 1) / 2 * q.rozestup)}–${cz(q.obvod + (n - 1) / 2 * q.rozestup)} mm`, 'na střední dírku ' + cz(q.obvod) + ' mm']]);
  }

  /* ---- pouzdra podle obrysu ---- */
  /** Prostor, kterým nástroj projede, když se vytahuje nahoru: v každé výšce nejširší místo ode dna. vlevo = rozšířit až k x. */
  function draha(O, vlevo) {
    const b = Q.obal([O]), dy = 0.25, L = [], P = []; let a = Infinity, e = -Infinity;
    for (let y = b[3] - 0.01; y > b[1]; y -= dy) { for (let i = 0, j = O.length - 1; i < O.length; j = i++) if ((O[i][1] > y) !== (O[j][1] > y)) { const x = O[j][0] + (O[i][0] - O[j][0]) * (y - O[j][1]) / (O[i][1] - O[j][1]); a = Math.min(a, x); e = Math.max(e, x); } if (a <= e) { L.push([vlevo == null ? a : vlevo, y]); P.push([e, y]); } }
    const Y = Math.min(b[1], -90); L.push([L[L.length - 1][0], Y]); P.push([P[P.length - 1][0], Y]); return Q.zjednodus(kladne(L.concat(P.slice().reverse())), 0.02);
  }
  function obsahNoze(q) {
    const w = q.sirka, z = q.zanoreni, L = z + q.delka, d = q.delka; let B;
    if (q.spicka === 'dyka') B = [[0, z], ...Q.hladka([[0, L - 0.55 * d], [w * 0.1, L - 0.3 * d], [w * 0.5, L]], false, 8), ...Q.hladka([[w * 0.5, L], [w * 0.9, L - 0.3 * d], [w, L - 0.55 * d]], false, 8).slice(1), [w, z]];
    else { const x = q.spicka === 'drop' ? 0.35 : 0, k = Math.min(d * 0.55, w * 1.9), Z2 = x ? Q.hladka([[0, L - k], [w * 0.1, L - k * 0.42], [w * x, L]], false, 8) : [[0, L]]; B = [[0, z], ...Z2, ...Q.hladka([[w * x, L], [w * (x + 0.38 * (1 - x) + 0.22), L - k * 0.22], [w * 0.97, L - k * 0.62], [w, L - k]], false, 8).slice(1), [w, z]]; }
    const N = [{ id: 'cepel', nazev: 'Čepel', O: B, T: q.tl, barva: '#c9d0d8' }]; if (q.zanoreni > 0) N.push({ id: 'rukojet', nazev: 'Rukojeť', O: ram((w - q.rs) / 2, -95, q.rs, 95 + z, [5, 5, 2, 2]), T: q.rt, barva: '#6b4a2f' }); return N;
  }
  function obsahNaradi(q) {
    const B = q.tvar === 'vlastni' ? q.body : NARADI[q.tvar][1], y0 = q.zanoreni - q.delka, H = /vlastni|kleste|nuzky/.test(q.tvar) ? Q.hladka(B, true, 6) : B, h = q.tvar === 'vlastni' ? [0, 0, 1, 1] : Q.obal([H]);
    return [{ id: 'nastroj', nazev: q.tvar === 'vlastni' ? 'Nástroj' : NARADI[q.tvar][0], O: H.map(c => [(c[0] - h[0]) / (h[2] - h[0]) * q.sirka, y0 + (c[1] - h[1]) / (h[3] - h[1]) * q.delka]), T: q.tl, barva: '#8d99a6' }];
  }
  function pouzdro(p, druh) {
    const Z = dilna(p, druh), { c } = Z, { q, s, t } = c, pre = druh === 'nuz' && q.kon === 'prelozene', N = druh === 'nuz' ? obsahNoze(q) : obsahNaradi(q);
    const Tmin = druh === 'nuz' ? q.tl : Math.min(q.tl, 6), nk = q.klinek ? Math.max(1, Math.ceil(Tmin / t - 0.15)) : 0, v = nk * t; let m = nk ? 2.5 : 0;   // klínek = proužky vložené do švu
    let V = Q.sjednot(...N.map(o => Q.odsad([draha(o.O)], Math.max(0, o.T - v) / 2 + q.vule / 2, true))), xl = Q.obal(V)[0];
    if (pre) V = Q.sjednot(V, [draha(nejvetsi(V), xl)]);
    V = Q.odsad(Q.odsad(V, 20, true), -20, true);   // vyhladí vnitřní kouty, prostoru jen přibude
    const cista = nejvetsi(V).map(b => [b[0] - xl, b[1]]); N.forEach(o => { o.O = o.O.map(b => [b[0] - xl, b[1]]); });
    const dosah = Math.max(...cista.map(b => b[1]));
    if (dosah < s + c.p) { c.kontury = { kraj: cista, nastroj: N[0].O, posun: 0, xl };   /* obrys zůstane vidět, aby šel opravit tažením */ const z = Math.ceil(q.zanoreni + s + 3 * c.p - dosah); c.hlas('chyba', 'Nástroj do pouzdra skoro nesahá. Zasuňte ho hlouběji, nebo posuňte body obrysu.', ['zanoreni'], z <= MEZE[druh + '.zanoreni'][1] ? { text: 'Zasunout hlouběji', pole: druh + '.zanoreni', hodnota: z } : undefined); return hotovo(Z, p, druh, []); }
    const xk = Math.max(s, c.p / 2); let Lsev, vR;
    // mezi dírami běží steh rovně a v oblouku by si ukousl z prostoru pro nástroj – čára se o ten kousek odsune ven
    for (let k = 0; k < 4; k++) {
      Lsev = Q.zjednodus(nejvetsi(Q.odsad([kladne(cista)], Math.max(m, 0.001), true)), 0.02);
      const cara0 = vyrez(Lsev, b => Math.min(b[1] - s, pre ? b[0] - xk : 1)), cara = cara0[0][0] > cara0[cara0.length - 1][0] || pre && cara0[0][1] < cara0[cara0.length - 1][1] ? cara0 : cara0.slice().reverse();
      vR = rozdel(cara, c.p); const B = vR.b, n = B.length, K = B.concat([[B[n - 1][0], -1], [B[0][0], -1]]), od = Math[pre ? 'min' : 'max'](B[0][1], B[n - 1][1]); let ukus = 0;
      for (const [x, y] of cista) { if (y < od || pre && x < xk || Q.uvnitr([K], x, y)) continue; let d = Infinity; for (let i = 1; i < n; i++) { const e = B[i - 1], g = B[i], dx = g[0] - e[0], dy = g[1] - e[1], u = mez(((x - e[0]) * dx + (y - e[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); d = Math.min(d, Math.hypot(x - e[0] - u * dx, y - e[1] - u * dy)); } ukus = Math.max(ukus, d); }
      if (ukus <= q.vule / 2 + 0.02) break; m += ukus - q.vule / 2;
    }
    const Lkraj = nejvetsi(Q.odsad([kladne(cista)], m + s, true)), sv = c.sev('obvod', 'Obvod pouzdra', vR.b), kraj = Q.prunik([kladne(Lkraj)], [Q.obdelnik(pre ? 0 : -500, 0, 2000, 2000)]), obr = nejvetsi(kraj), ob = Q.obal([obr]), Wk = ob[2] - (pre ? 0 : ob[0]), x0 = pre ? 0 : ob[0];
    const usti = (() => { const a = obr.filter(b => b[1] < 0.02).map(b => b[0]); return [Math.min(...a), Math.max(...a)]; })();
    /* poutko na opasek: najdi, kde se na záda vejde (případně záda prodluž nad ústí) */
    let zada = q.zada, P = null; const ti = c.ti, chceP = q.poutko;
    if (chceP) {
      const ro = ti / 2 + 1, zdv = q.tlOpasku + 0.5; let fi = 75 * PI / 180, e = 0; if (2 * ro * (1 - Math.cos(fi)) > zdv) fi = Math.acos(1 - zdv / (2 * ro)); else e = (zdv - 2 * ro * (1 - Math.cos(fi))) / Math.sin(fi);
      const beh = 2 * ro * Math.sin(fi) + e * Math.cos(fi), ze = 3 * c.p, zo = ze + 2 * s, hb = q.opasek + 2, vyska = 2 * zo + 2 * beh + hb, lic = nejvetsi(Q.odsad([kladne(cista)], -0.5, true));
      const okno = y => { const X = []; for (let i = 0, j = lic.length - 1; i < lic.length; j = i++) if ((lic[i][1] > y) !== (lic[j][1] > y)) X.push(lic[j][0] + (lic[i][0] - lic[j][0]) * (y - lic[j][1]) / (lic[i][1] - lic[j][1])); return X.length ? [Math.max(Math.min(...X), pre ? 3 : -1e9), Math.max(...X)] : null; };
      for (; zada <= 260 && !P; zada += 5) {
        const y0 = -zada + 4, y1 = y0 + vyska; let a = usti[0] + 3 + (pre ? 3 : 0), b = usti[1] - 3;
        for (let y = Math.max(0.5, y0); y <= y1; y += 2) { const k = okno(y); if (!k) { a = 1; b = 0; break; } a = Math.max(a, k[0]); b = Math.min(b, k[1]); }
        const sir = Math.min(q.sirkaPoutka, b - a); if (sir >= Math.min(q.sirkaPoutka, Math.max(16, 2 * s + c.p))) { P = { w: sir, x: (a + b - sir) / 2, y: y0, vyska, zo, ze, useky: [[zo, 0], [ro * fi, fi], [e, 0], [ro * fi, -fi], [hb, 0], [ro * fi, -fi], [e, 0], [ro * fi, fi], [zo, 0]] }; break; }
      }
      if (!P) c.hlas('chyba', 'Poutko se na záda pouzdra nevejde. Zúžte je nebo prodlužte záda.', ['sirkaPoutka']);
      else if (zada > q.zada + 0.5) c.hlas('info', `Záda přesahují ústí o ${cz(zada)} mm, aby se na ně vešlo poutko na opasek.`, ['zada']);
    }
    if (!P) zada = q.zada;
    const zadni = zada > 0.5 ? nejvetsi(Q.sjednot([kladne(obr)], [ram(usti[0], -zada, usti[1] - usti[0], zada + 0.02, [pre ? 0 : 6, 6, 0, 0])])) : obr;
    // vyboulení stěn podle tloušťky obsahu – jen pro obrázek, u stehu je nulové
    const boule = (() => { const V2 = N.map(o => ({ K: nejvetsi(Q.odsad([draha(o.O)], Math.max(0, o.T - v) / 2 + 0.2, true)), B: Math.max(0, o.T - v) / 2, c: Math.max(1, Math.max(0, o.T - v) / 2) })), M = new Map(); return (x, y) => { if (c.ploche) return 0; const kl = Math.round(x * 50) * 1e6 + Math.round(y * 50); let h = M.get(kl); if (h != null) return h; h = 0; for (const o of V2) { if (!o.B || !Q.uvnitr([o.K], x, y)) continue; let d = Infinity; for (let i = 0, j = o.K.length - 1; i < o.K.length; j = i++) { const a = o.K[j], b = o.K[i], dx = b[0] - a[0], dy = b[1] - a[1], u2 = mez(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); d = Math.min(d, Math.hypot(x - a[0] - u2 * dx, y - a[1] - u2 * dy)); } h = Math.max(h, o.B * Math.min(1, d / o.c)); } M.set(kl, h); return h; }; })();
    const kroky = (a, b, d) => { const n = Math.max(2, Math.ceil((b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); }, gx = kroky(0, Wk, 5), gy = kroky(-zada, ob[3], 7);
    const g = v / 2, Hc = ob[3]; let zadPos, zadX, zadId;
    if (pre) {
      const A = PI * (g + t / 2), U = u => [[Wk, 0], [A, -PI * u], [Wk, 0]], C = pamet(u => krivka(U(u), { s: Wk + A, P: [0, g + t / 2], a: 0 })), obal = Q.sjednot([kladne(obr.map(b => [Wk + A + b[0], b[1]]))], [kladne(zadni.map(b => [Wk - b[0], b[1]]))], [Q.obdelnik(Wk - 0.01, 0, A + 0.02, Math.max(...obr.filter(b => b[0] < 0.02).map(b => b[1])))]);
      const pos = (x, y, h, u) => { const [X, zz] = vedle(C(u)(x), h - t / 2 + boule(x > Wk + A ? x - Wk - A : Wk - x, y)); return [X - Wk / 2, Hc / 2 - y, zz]; }, d = c.dil({ id: 'telo', nazev: 'Tělo pouzdra', O: [nejvetsi(obal)], rx: delit(U(1)).concat(gx, gx.map(x => x + Wk + A)), ry: gy, ohyby: [[Wk, 0, Wk, Hc], [Wk + A, 0, Wk + A, Hc]], poza: pos });
      const dole = Math.max(...obr.filter(b => b[0] < 0.02).map(b => b[1])); d.ohyby = [[Wk, 0, Wk, dole], [Wk + A, 0, Wk + A, dole]];
      c.clen(sv, d, b => [Wk + A + b[0], b[1]]); zadX = x => Wk - x; zadPos = pos; zadId = d; c.predX = x => Wk + A + x; c.clenZad = () => c.clen(sv, d, b => [Wk - b[0], b[1]]);
    } else {
      const f = c.dil({ id: 'predni', nazev: 'Přední díl', O: [obr.map(b => [b[0] - x0, b[1]])], vrstva: 1, rx: gx, ry: gy, poza: (x, y, h) => [x - Wk / 2, Hc / 2 - y, g + h + boule(x + x0, y)] }), pz = (x, y, h) => [Wk / 2 - x, Hc / 2 - y, -g - h - boule(Wk - x + x0, y)], d = c.dil({ id: 'zadni', nazev: 'Zadní díl', O: [zadni.map(b => [Wk - (b[0] - x0), b[1]]).reverse()], vrstva: 1, rx: gx, ry: gy, poza: pz });
      c.clen(sv, f, b => [b[0] - x0, b[1]]); zadX = x => Wk - (x - x0); zadPos = pz; zadId = d; c.predX = x => x - x0; c.clenZad = () => c.clen(sv, d, b => [Wk - (b[0] - x0), b[1]]);
    }
    if (nk) {
      const vnitr = Q.rozdil(kraj, [kladne(cista)]), K = nejvetsi(vnitr);   // u přeloženého sahá až k ohybu, hrot nesmí mít kudy vyjet
      for (let i = 0; i < nk; i++) { const d = c.dil({ id: 'klinek' + (i + 1), nazev: 'Klínek do švu', O: [K.map(b => [b[0] - x0, b[1]])], vrstva: 0, poza: (x, y, h) => [x - Wk / 2, Hc / 2 - y, -g + i * t + h] }); c.clen(sv, d, b => [b[0] - x0, b[1]]); }
    }
    c.clenZad();
    if (P) {
      const pw = P.w, U = P.useky, C = krivka(U, { s: 0, P: [0, ti / 2], a: 0 }), xz = zadX(P.x) - pw, vs = q.vidlicky ? Math.max(c.p, Math.floor((pw - 2 * s) / c.p + 1e-6) * c.p) : pw - 2 * s, xa = (pw - vs) / 2, Lp = C.L;
      const d = c.dil({ id: 'poutko', nazev: 'Poutko na opasek', mat: 'B', t: ti, O: [ram(0, 0, pw, Lp, 2)], ry: delit(U), vrstva: 3, poza: (x, y, h, u) => { const [a, b] = vedle(C(y), h - ti / 2); return zadPos(xz + x, P.y + a, t + b, u); } });
      for (const [id, nazev, yo, ya] of [['nahore', 'Poutko nahoře', 0, 0], ['dole', 'Poutko dole', C(Lp)[0] - P.zo, Lp - P.zo]]) {
        const b = rozdel([[xa, s], [xa + vs, s], [xa + vs, s + P.ze], [xa, s + P.ze], [xa, s]], c.p, { zavrena: true }).b, w = c.sev(id, nazev, b, { uzavreny: true }); c.clen(w, d, a => [a[0], ya + a[1]]); c.clen(w, zadId, a => [xz + a[0], P.y + yo + a[1]]);
      }
    }
    for (const o of N) c.napln({ id: o.id, nazev: o.nazev, nosic: pre ? 'telo' : 'predni', O: o.O.map(b => [c.predX(b[0]), b[1]]), h: [-g - o.T / 2, -g + o.T / 2], T: o.T, obrys: true, rovna: (x, y, h) => [x - c.predX(0) - Wk / 2 - (pre ? 0 : x0), Hc / 2 - y, g + h], barva: o.barva });
    c.kontury = { cista, seva: Lsev, kraj: obr, posun: x0, xl, v };
    if (druh === 'nuz' && !nk) c.hlas('varovani', 'Bez klínku ostří dřív nebo později prořízne nit.', ['klinek'], { text: 'Přidat klínek', pole: 'nuz.klinek', hodnota: true });
    if (pre && q.spicka === 'dyka') c.hlas('varovani', 'Dýka má ostří na obou stranách, v přeloženém pouzdře bude řezat do ohybu.', ['spicka', 'kon'], { text: 'Použít dva díly', pole: 'nuz.kon', hodnota: 'dvoudilne' });
    if (druh === 'naradi' && q.zanoreni < q.delka * 0.4) c.hlas('varovani', `V pouzdře je jen ${cz(q.zanoreni)} z ${cz(q.delka)} mm nástroje, může vypadnout.`, ['zanoreni']);
    return hotovo(Z, p, druh, [['Hotové pouzdro', `${cz(Wk + (pre ? g + t : 0))} × ${cz(Hc + zada)} mm`, nk ? `klínek ${nk} × ${cz(t, 1)} mm` : 'bez klínku']]);
  }

  /* ---- obal na sešit ---- */
  function sesit(p) {
    const Z = dilna(p, 'sesit'), { c } = Z, { q, s, t, ti } = c, r = 0.5, A = PI / 2 * (r + t / 2), Hs = c.nahoru(q.h + q.deska + q.vule), H = Hs + 2 * s, leg = q.w + q.vule + s, ts = Math.max(0.5, q.tl + 2 * ti + 0.5 - 2 * r), W = 2 * leg + 2 * A + ts;
    // ostrý roh sešitu se do oblouku stehu musí vejít: největší poloměr, který ho při dané vůli mine
    const gy = (Hs - q.h) / 2, Kmax = q.vule + gy + Math.sqrt(2 * q.vule * gy) - 0.3, rz = Math.min(q.rohy, Kmax + s), kul = rz > 1.2 * s ? rz - s : 0, R0 = kul ? rz : Math.min(q.rohy, s); if (q.rohy > 1.2 * s && rz < q.rohy - 0.05) c.hlas('info', `Rohy mají poloměr ${cz(R0, 1)} mm, do kulatějších by se roh sešitu nevešel.`, ['rohy', 'vule']);
    const xe = s + Math.max(kul + c.p, c.nahoru(Math.min(q.w * q.kapsa / 100, q.w - 25) - s)), kl = xe + s;
    const U = u => [[leg, 0], [A, PI / 2 * u], [ts, 0], [A, PI / 2 * u], [leg, 0]], C = pamet(u => krivka(U(u), { s: W / 2, P: [0, 0], a: 0 })), rezy = delit(U(1));
    const vne = c.dil({ id: 'vnejsi', nazev: 'Vnější díl', O: [ram(0, 0, W, H, R0)], rx: rezy, ohyby: [leg, leg + A, leg + A + ts, leg + 2 * A + ts].map(x => [x, 0, x, H]), vrstva: 1, poza: (x, y, h, u) => { const [X, zz] = vedle(C(u)(W - x), t / 2 - h); return [X, H / 2 - y, zz]; } });
    const cara = kul ? [[xe, s], ...oblouk(s + kul, s + kul, kul, -PI / 2, -PI), ...oblouk(s + kul, H - s - kul, kul, PI, PI / 2), [xe, H - s]] : [[xe, s], [s, s], [s, H - s], [xe, H - s]], b0 = rozdel(cara, c.p, kul ? { rohy: [] } : {}).b;
    /* poutko na tužku ve švu pravé kapsy; kraje poutka uprostřed mezi dírami */
    let P = null; if (q.pero) { const na = b0.filter(b => Math.abs(b[0] - s) < 0.01 && b[1] > s + kul + 1 && b[1] < H - s - kul - 1), pv = na[1][1] - na[0][1], k = Math.max(2, Math.min(na.length, Math.round(q.sirkaPoutka / pv))), i = Math.floor((na.length - k) / 2), T = na.slice(i, i + k); P = { y0: T[0][1] - pv / 2, w: k * pv, T, pv }; }
    for (const [id, nazev, zr] of [['kapsaL', 'Kapsa vlevo', 0], ['kapsaP', 'Kapsa vpravo', 1]]) {
      const O = ram(0, 0, kl, H, zr ? [0, R0, R0, 0] : [R0, 0, 0, R0]), xp = zr ? W - kl : 0, pz = zr && P ? P : null, zv = pz ? (x, y) => 2 * ti * sm(1 + (pz.w / 2 - Math.abs(y - pz.y0 - pz.w / 2)) / (0.45 * pz.pv)) * sm((s + 9 - (kl - x)) / 5 + 0.8) : () => 0;
      const d = c.dil({ id, nazev, mat: 'B', t: ti, O: [O], rx: pz ? [0, 1, 2, 3, 4].map(k => kl - s - 4 - 1.3 * k) : [], ry: pz ? [0, 1, 2, 3].flatMap(k => [pz.y0 - 0.15 * pz.pv * k, pz.y0 + pz.w + 0.15 * pz.pv * k]) : [], vrstva: 1, poza: (x, y, h, u) => { const [X, zz] = vedle(C(u)(xp + x), t / 2 + zv(x, y) + h); return [X, H / 2 - y, zz]; } });
      const v = c.sev('kapsa' + (zr ? 'P' : 'L') + 'S', nazev, zr ? b0.map(b => [W - b[0], b[1]]) : b0); c.clen(v, vne, b => [W - b[0], b[1]]);
      if (pz) {
        const o = oko(q.tuzka + 0.6, ti, ti), g1 = s + 4, g2 = s + 0.5, G = g1 + g2, UU = [[G, 0], ...o.useky(-1), [G, 0]], K = krivka(UU, { s: 0, P: [-g1, ti / 2], a: 0 }), Lp = 2 * G + o.L, ye = pz.y0 + pz.w;
        const e = c.dil({ id: 'poutkoPero', nazev: 'Poutko na tužku', mat: 'B', t: ti, O: [ram(0, 0, Lp, pz.w, 1)], rx: delit(UU), ohyby: [[G, 0, G, pz.w], [G + o.L, 0, G + o.L, pz.w]], vrstva: 0, poza: (x, y, h, u) => { const [a, b] = vedle(K(x), ti / 2 - h), f = C(u)(W), Q1 = vedle([f[0] + Math.cos(f[2]) * (a - s), f[1] + Math.sin(f[2]) * (a - s), f[2]], t / 2 + b); return [Q1[0], H / 2 - ye + y, Q1[1]]; } });
        const je = b => pz.T.some(x => Math.abs(x[1] - b[1]) < 0.01) && Math.abs(W - b[0] - s) < 0.01; c.clen(v, e, b => [g1, ye - b[1]], je); c.clen(v, e, b => [Lp - g1, ye - b[1]], je);
        c.napln({ id: 'tuzka', nazev: 'Tužka', valec: { d: q.tuzka, L: 140, poza: u => { const f = C(u)(W), a = g2 + o.stred, Q1 = vedle([f[0] + Math.cos(f[2]) * a, f[1] + Math.sin(f[2]) * a, f[2]], t / 2 + ti); return [Q1[0], H / 2 - pz.y0 - pz.w / 2, Q1[1]]; } }, barva: '#d9a441' });
      }
      c.clen(v, d, b => [b[0] - xp, b[1]]);
    }
    const y0 = (H - q.h) / 2, pulka = (q.tl) / 2; for (const zr of [0, 1]) c.napln({ id: 'sesit' + (zr ? 'P' : 'L'), nazev: 'Sešit', nosic: 'vnejsi', O: ram(zr ? W - leg - 0.5 : leg - q.w + 0.5, y0, q.w, q.h, 0), h: [-ti - pulka, -ti], T: q.deska, desky: true, barva: '#f3efe2' });
    if (P && 2 * ti > q.tl + 0.5) c.hlas('info', 'Poutko na tužku je tlustší než sešit, obal se u kraje úplně nedovře.', ['pero', 'ti']);
    c.hlas('ok', `Sešit se vejde: na výšku je mezi švy ${cz(Hs, 1)} mm, na délku kolem hřbetu ${cz(W - 2 * s, 1)} mm.`);
    c.mistoSesitu = { delka: W - 2 * s, vyska: Hs };
    return hotovo(Z, p, 'sesit', [['Zavřený obal', `${cz(leg + r + t)} × ${cz(H)} mm`, `na sešit ${cz(q.w)} × ${cz(q.h)} × ${cz(q.tl)} mm`], ['Hřbet', `${cz(ts + 2 * A, 1)} mm`, 'i s oběma ohyby']]);
  }

  /* ---- taška ---- */
  function taska(p) {
    const Z = dilna(p, 'taska'), { c } = Z, { q, s, t } = c, ro = 1 + t / 2, e = s + 1, dov = e + ro + t / 2, Rm = Math.floor(Math.min((q.w + 2 * dov) / 2 - 3, q.h + dov - s - 2 * c.p)), R = Math.min(Rm, Math.max(q.roh, dov + 14));
    if (R > q.roh + 0.01) c.hlas('info', `Rohy mají poloměr ${cz(R)} mm, menším by se bok neohnul.`, ['roh']); else if (R < q.roh - 0.01) c.hlas('info', `Rohy mají poloměr ${cz(R)} mm, větší se do tašky nevejdou.`, ['roh']);
    let Hs = q.h + dov - s; let Ws = q.w + 2 * dov; if (q.vidlicky) { const L = 2 * (Hs - R) + Ws - 2 * R + PI * R; Ws += c.nahoru(L) - L; }
    const W = Ws + 2 * s, H = Hs + 2 * s, cara = [[s, s], ...oblouk(s + R, s + Hs - R, R, PI, PI / 2, 60), ...oblouk(s + Ws - R, s + Hs - R, R, PI / 2, 0, 60), [s + Ws, s]], f = podelCary(cara), rz = rozdel(cara, c.p, { rohy: [] }), n = rz.b.length, pk = rz.L / (n - 1);
    const obrys = [[0, 0], [W, 0], [W, s + Hs - R], ...oblouk(s + Ws - R, s + Hs - R, R + s, 0, PI / 2, 40), ...oblouk(s + R, s + Hs - R, R + s, PI / 2, PI, 40)], zp = q.d / 2;
    const predni = c.dil({ id: 'predni', nazev: 'Přední díl', O: [obrys], vrstva: 1, poza: (x, y, h) => [x - W / 2, H / 2 - y, zp + h] });
    /* zadní díl, případně i s klopou v jednom kuse */
    let zadni; const kl = q.klopa, ro2 = 2 + t / 2, rov = q.d + 2 * t + 1 - 2 * ro2, A2 = PI / 2 * ro2, vyk = kl ? q.klopaD + 2 * A2 + Math.max(0, rov) : 0;
    if (kl) {
      const UU = u => [[q.klopaD, 0], [A2, -PI / 2 * u], [Math.max(0, rov), 0], [A2, -PI / 2 * u], [H, 0]], C = pamet(u => krivka(UU(u), { s: vyk, P: [0, 0], a: 0 }));
      // rovina (a = dolů, b): záda mají líc −Z; y dílu 0 = konec klopy
      const O = [...ram(0, 0, W, vyk + 20, [18, 18, 0, 0]).filter(b => b[1] < vyk), ...obrys.slice(2).map(b => [b[0], b[1] + vyk])];
      zadni = c.dil({ id: 'zadni', nazev: 'Zadní díl s klopou', O: [nejvetsi([kladne(O)])], ry: delit(UU(1)), ohyby: [vyk, vyk - A2, vyk - A2 - Math.max(0, rov), q.klopaD].map(y => [0, y, W, y]), vrstva: 1, poza: (x, y, h, u) => { const [a, b] = vedle(C(u)(y), h - t / 2); return [W / 2 - x, H / 2 - a, -zp - t / 2 - b]; } });
      const v = c.sev('uzaver', 'Druk nebo zámek klopy', [[W / 2, 0]], { typ: 'druk' }), yk = 22, dole = zadni.poza(W / 2, yk, 0, 1), yp = H / 2 - dole[1];
      if (yp > H - 20) c.hlas('chyba', 'Klopa je delší než taška.', ['klopaD'], { text: 'Zkrátit klopu', pole: 'taska.klopaD', hodnota: Math.round(H * 0.6) }); else { v.cleny.push({ dil: 'zadni', od: 0, b: [[W / 2, yk]] }, { dil: 'predni', od: 0, b: [[W / 2, yp]] }); zadni.kruhy.push([W / 2, yk, 4]); predni.kruhy.push([W / 2, yp, 4]); }
      if (!v.cleny.length) Z.S.pop();
    } else zadni = c.dil({ id: 'zadni', nazev: 'Zadní díl', O: [obrys], vrstva: 1, poza: (x, y, h) => [W / 2 - x, H / 2 - y, -zp - h] });
    /* bok a dno: pás s ohnutými okraji ven; délka po čáře stehu, takže díry sednou jedna na jednu */
    const telo = q.d - t - 2 * ro, A = PI / 2 * ro, oh = s + e, Wg = 2 * oh + 2 * A + telo, Lg = rz.L + 2 * s;
    // průřez v rovině (Z, q ven): na okraji jde pás dovnitř tašky (q klesá), líc míří od panelu
    const G2 = krivka([[oh, 0], [A, -PI / 2], [telo, 0], [A, -PI / 2], [oh, 0]], { s, P: [zp - t / 2, 0], a: -PI / 2 });
    const pozaBoku = (l, w, h) => { const [zz, qq] = vedle(G2(w), t / 2 - h), a = mez(l - s, 0, rz.L), b = f(a), pres = l - s - a, dx = Math.cos(b[2]), dy = Math.sin(b[2]); return [b[0] + dx * pres - dy * qq - W / 2, H / 2 - (b[1] + dy * pres + dx * qq), zz]; };
    const sp = c.sev('obvodP', 'Přední díl a bok', rz.b), sz = c.sev('obvodZ', 'Zadní díl a bok', rz.b); c.clen(sp, predni); c.clen(sz, zadni, b => [W - b[0], b[1] + vyk]);
    const rohyL = [], a1 = Hs - R + s, a2 = a1 + PI / 2 * R, a3 = Lg - a2, a4 = Lg - a1; for (let i = 0; i <= 14; i++) rohyL.push(a1 + (a2 - a1) * i / 14, a3 + (a4 - a3) * i / 14);
    const rw = delit([[oh, 0], [A, 1.5], [telo, 0], [A, 1.5], [oh, 0]]), pasy = [];
    if (q.deleny) {
      const nl = Math.max(4, Math.ceil((4 * s + c.p) / pk)), i1 = Math.floor((n - 1 - nl) / 2), i2 = i1 + nl, l1 = s + (i1 - 0.5) * pk, l2 = s + (i2 + 0.5) * pk, La = l2;
      const spol = { O: [Q.obdelnik(0, 0, La, Wg)], ry: rw, ohyb: 'udoli', ohyby: [oh, oh + A, oh + A + telo, Wg - oh].map(y => [0, y, La, y]) };
      const a = c.dil(Object.assign({ id: 'bok1', nazev: 'Bok s polovinou dna', kde: 'levý' }, spol, { rx: rohyL.filter(x => x < La), ztencit: [[l1, l2]], poza: (x, y, h) => pozaBoku(x, y, h) }));
      const b = c.dil(Object.assign({ id: 'bok2', nazev: 'Bok s polovinou dna', kde: 'pravý' }, spol, { rx: rohyL.map(x => Lg - x).filter(x => x < La), ztencit: [[l1, l2]], poza: (x, y, h) => pozaBoku(Lg - x, Wg - y, h) }));
      pasy.push([a, l => l < La, l => l, y => y], [b, l => Lg - l < La, l => Lg - l, y => Wg - y]);
      // příčné řady ve spoji: kde se pásy překrývají
      const p1 = Lg - La, p2 = La, sirka = telo - 2, y0 = oh + A + 1; for (const [i, l] of [[1, p1 + s], [2, p2 - s]]) { const bb = rozdel([[l, y0 + s * 0.5], [l, y0 + sirka - s * 0.5]], c.p).b, v = c.sev('spoj' + i, 'Spoj dna', bb, { ztenceno: true }); c.clen(v, a); c.clen(v, b, x => [Lg - x[0], Wg - x[1]]); }
    } else { const a = c.dil({ id: 'bok', nazev: 'Boky a dno', O: [Q.obdelnik(0, 0, Lg, Wg)], rx: rohyL, ry: rw, smer: true, ohyb: 'udoli', ohyby: [oh, oh + A, oh + A + telo, Wg - oh].map(y => [0, y, Lg, y]), poza: pozaBoku }); pasy.push([a, () => true, l => l, y => y]); }
    pasy.forEach(([d, ma, fx, fy]) => { for (const [v, y] of [[sp, s], [sz, Wg - s]]) { const m = v.b.map((b, i) => s + rz.s[i]); let t0 = null; m.forEach((l, i) => { if (!ma(l)) { t0 = null; return; } if (!t0) { t0 = { dil: d.id, od: i, b: [] }; v.cleny.push(t0); } t0.b.push([fx(l), fy(y)]); }); } });
    if (telo < 6) c.hlas('chyba', 'Bok je užší než ohnuté okraje.', ['d'], { text: 'Rozšířit bok', pole: 'taska.d', hodnota: Math.ceil(t + 2 * ro + 20) });
    /* ucha */
    const ucha = (q.zaves === 'ucha' || q.zaves === 'oboje') && !kl, popr = q.zaves === 'popruh' || q.zaves === 'oboje' || kl && q.zaves !== 'nic';
    if (kl && (q.zaves === 'ucha' || q.zaves === 'oboje')) c.hlas('info', 'S klopou má taška popruh místo uch.', ['zaves']);
    if (ucha) {
      const w = q.uchoS, ze = Math.ceil(Math.max(4 * c.p, 25) / c.p) * c.p, zo = ze + 2 * s, vs = q.vidlicky ? Math.max(c.p, Math.floor((w - 2 * s) / c.p + 1e-6) * c.p) : w - 2 * s, rozt = Math.min(W * 0.42, W - 2 * (s + R * 0.2) - w - 4 * s), L = q.uchoD, dist = rozt, y0 = 14, cr = (L - 2 * (zo + y0)), xa = (w - vs) / 2;
      // obloukový tvar jen pro obrázek: ucho běží svisle nahoru, obloukem a dolů
      const rad = dist / 2, rovne = Math.max(0, (cr - PI * rad) / 2 + y0), Lsk = 2 * zo + 2 * rovne + PI * rad, kd = L / Lsk;
      if (cr < PI * rad) c.hlas('varovani', 'Ucha jsou krátká, sotva se klenou nad okraj tašky.', ['uchoD'], { text: 'Prodloužit', pole: 'taska.uchoD', hodnota: Math.ceil((PI * rad + 2 * (zo + y0) + 120) / 10) * 10 });
      for (const [id, l, dilP, dy] of [['uchoP', 1, predni, 0], ['uchoZ', -1, zadni, vyk]]) {
        const d = c.dil({ id, nazev: 'Ucho', kde: l > 0 ? 'vpředu' : 'vzadu', O: [ram(0, 0, w, L, 3)], smer: true, vrstva: 3, ry: [zo, ...Array.from({ length: 41 }, (_, i) => zo + (L - 2 * zo) * i / 40)], poza: (xl, y, h) => { const x = w - xl;
          let a, b; const zb = Math.min(y, L - y), st = y < L / 2 ? -1 : 1, od = -st * (x - w / 2); if (zb <= zo + rovne * kd) { a = st * rad + od; b = zo + y0 - zb; } else { const m = (y - L / 2) / (L / 2 - zo - rovne * kd) * PI / 2, rr = rad - (x - w / 2); a = Math.sin(m) * rr; b = y0 - rovne * kd - Math.cos(m) * rr; }
          return [l * a, H / 2 - b, l * (zp + t + h)]; } });
        // konec 1 leží vlevo hlavou dolů, konec 2 vpravo; díry obdélníku souměrné
        for (const [k, st] of [['1', -1], ['2', 1]]) { const bb = rozdel([[xa, s], [xa + vs, s], [xa + vs, s + ze], [xa, s + ze], [xa, s]], c.p, { zavrena: true }).b, v = c.sev(id + k, l > 0 ? 'Ucho vpředu' : 'Ucho vzadu', bb, { uzavreny: true }); c.clen(v, d, a => [a[0], st < 0 ? a[1] : L - a[1]]); c.clen(v, dilP, a => { const P0 = d.poza(a[0], st < 0 ? a[1] : L - a[1], 0); return [W / 2 + l * P0[0], H / 2 - P0[1] + dy]; }); }
      }
    }
    if (popr) {
      const w = Math.min(q.uchoS, Math.floor(telo - 4)), vk = Math.max(3, Math.ceil((30 - 2 * s - 6) / c.p)) * c.p, F = vk + 2 * s + 4, sep = 2 * t, o = oko(q.krouzek, t, sep), Lt = 2 * F + o.L, vs = q.vidlicky ? Math.max(c.p, Math.floor((w - 2 * s) / c.p + 1e-6) * c.p) : w - 2 * s, xa = (w - vs) / 2, vy = 4;
      if (w < 2 * s + 0.6 * c.p) c.hlas('chyba', 'Bok je na poutko popruhu úzký.', ['d']);
      const U = [[F, 0], ...o.useky(1), [F, 0]], Cp = krivka(U, { s: F, P: [-vy, -sep / 2], a: PI }), qs = -(e + ro) /* střed boku */;
      const vnejsiX = W / 2 - (s - qs);   // vzdálenost středu tloušťky boku od osy tašky
      const kr = [];
      for (const [id, k, st, pas] of [['okoL', 'vlevo', -1, 0], ['okoP', 'vpravo', 1, pasy.length - 1]]) {
        const d = c.dil({ id, nazev: 'Poutko na kroužek', kde: k, O: [ram(0, 0, w, Lt, 2)], ry: delit(U), ohyby: [[0, F, w, F], [0, F + o.L, w, F + o.L]], vrstva: 0, poza: (x, y, h) => { const [a, b] = vedle(Cp(y), h - t / 2); return [st * (vnejsiX + b), H / 2 - a, -st * (x - w / 2)]; } });
        const bb = rozdel([[xa, vy + s], [xa + vs, vy + s], [xa + vs, F - s], [xa, F - s], [xa, vy + s]].map(b => [b[0], b[1]]), c.p, { zavrena: true }).b, v = c.sev(id, 'Poutko kroužku', bb, { uzavreny: true, kde: k }); // v = vzdálenost od začátku smyčky
        c.clen(v, d, a => [a[0], F + o.L + a[1]]); c.clen(v, d, a => [a[0], F - a[1]]);
        const [pd, , fx, fy] = pasy[pas], l = a => (st < 0 ? a[1] - vy : Lg - (a[1] - vy)), wy = a => Wg / 2 + st * (a[0] - w / 2); c.clen(v, pd, a => [fx(l(a)), fy(wy(a))]);
        kr.push([st * vnejsiX, H / 2 + vy + o.stred]); c.doplnek({ typ: 'obdelnik', P: [st * vnejsiX, H / 2 + vy + o.stred, 0], w: w + 4, v: 14, d: q.krouzek, osa: 'z' });
      }
      const wp = w, vk2 = Math.max(3, Math.ceil((26 - 2 * s) / c.p)) * c.p, Fp = vk2 + 2 * s + 4, op = oko(q.krouzek, t, t), Lp = q.popruh + 2 * Fp, sir = 2 * vnejsiX, cp = q.popruh - 2 * op.L; // oblouk nad taškou
      let a = 0.2, b = 2 * PI - 0.3; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (2 * ((cp - 2 * Fp) / (2 * m)) * Math.sin(m) + 2 * Fp * Math.cos(m) > sir) a = m; else b = m; } const m = Math.min(a, PI - 0.05), UP = [[Fp, 0], ...op.useky(1), [Fp, 0], [cp - 2 * Fp, -2 * m], [Fp, 0], ...op.useky(1), [Fp, 0]];
      const K = krivka(UP, { s: Fp + op.L + cp / 2, P: [0, 0], a: 0 }), dz = kr[0][1] + 14 + op.stred - K(Fp + op.L)[1];
      const d = c.dil({ id: 'popruh', nazev: 'Popruh', O: [ram(0, 0, Lp, wp, 2)], rx: delit(UP).concat(Array.from({ length: 50 }, (_, i) => Fp + op.L + cp * i / 49)), smer: true, vrstva: 0, ohyby: [Fp, Fp + op.L, Lp - Fp - op.L, Lp - Fp].map(x => [x, 0, x, wp]), poza: (x, y, h) => { const [X, Y] = vedle(K(x), h - t / 2); return [X, Y + dz, y - wp / 2]; } });
      const ob = rozdel([[s, xa], [s + vk2, xa], [s + vk2, xa + vs], [s, xa + vs], [s, xa]], c.p, { zavrena: true }).b;
      for (const [id, k, g] of [['popruhL', 'vlevo', x => x], ['popruhP', 'vpravo', x => Lp - x]]) { const v = c.sev(id, 'Konec popruhu', ob, { uzavreny: true, kde: k }); c.clen(v, d, a => [g(a[0]), a[1]]); c.clen(v, d, a => [g(2 * Fp + op.L - a[0]), a[1]]); }
    }
    c.bok = { Wg, Lg, telo, dov, R };
    return hotovo(Z, p, 'taska', [['Hotová taška uvnitř', `${cz(W - 2 * s - 2 * dov)} × ${cz(H - s - dov)} × ${cz(q.d)} mm`, `objem asi ${cz((W - 2 * s - 2 * dov) * (H - s - dov) * q.d / 1e6, 1)} l`], ['Pás na boky a dno', `${cz(Lg)} × ${cz(Wg)} mm`, q.deleny ? 'ze dvou stejných kusů' : 'z jednoho kusu']]);
  }

  /* ---------- dokončení: otvory, stejné díly, nit, kontroly ---------- */
  function hotovo(Z, p, druh, vysledky) {
    const { c, D, S, N, X, H } = Z, q = p[druh], I = Object.fromEntries(D.map(d => [d.id, d]));
    for (const d of D) { d.O = d.O.map((r, i) => (i ? kladne(r).slice().reverse() : kladne(r))); for (const k of d.kruhy) d.O.push(Q.kruh(k[0], k[1], k[2] / 2, 24).reverse()); d.obal = Q.obal([d.O[0]]); d.diry = []; }
    for (const v of S) v.cleny.forEach(m => m.b.forEach((b, i) => I[m.dil].diry.push([b[0], b[1], v.id, m.od + i, v.typ])));
    // shodné díly (i otočené o 180°) stačí jednou na šabloně
    const otisk = (d, ot) => { const f = b => (ot ? [d.obal[0] + d.obal[2] - b[0], d.obal[1] + d.obal[3] - b[1]] : b), z = b => { const e = f(b); return Math.round((e[0] - d.obal[0]) * 5) + ',' + Math.round((e[1] - d.obal[1]) * 5); }; return [d.mat, d.t, d.O.flat().map(z).sort().join(' '), d.diry.map(z).sort().join(' ')].join('|'); };
    D.forEach((d, i) => { d.cislo = i + 1; for (let j = 0; j < i; j++) if (!D[j].stejny && (otisk(d) === otisk(D[j]) || otisk(d, true) === otisk(D[j]))) { d.stejny = D[j].id; break; } });
    let c1 = 0; for (const d of D) if (!d.stejny) d.cislo = ++c1; for (const d of D) if (d.stejny) d.cislo = I[d.stejny].cislo;
    // díry a kraj
    let mnK = Infinity, kdeK = '', mnD = Infinity;
    for (const d of D) { const v = d.diry; v.forEach((b, i) => { for (const r of d.O) for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const a = r[j], e = r[k], dx = e[0] - a[0], dy = e[1] - a[1], L2 = dx * dx + dy * dy || 1e-9, u = mez(((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / L2, 0, 1), w = Math.hypot(b[0] - a[0] - u * dx, b[1] - a[1] - u * dy); if (b[4] === 'nit' && w < mnK) { mnK = w; kdeK = d.nazev; } } for (let k = 0; k < i; k++) mnD = Math.min(mnD, vzd(b, v[k])); }); }
    const mezK = Math.min(q.kraj, q.roztec / 2, 3.2) * 0.8; if (mnK < mezK) H.push({ uroven: 'varovani', text: `${kdeK}: díra je jen ${cz(mnK, 1)} mm od kraje, kůže se může vytrhnout.`, pole: [druh + '.kraj'], oprava: H.some(h => h.uroven === 'chyba') ? undefined : { text: 'Větší odsazení', pole: druh + '.kraj', hodnota: r3(q.kraj + 1) } });
    if (q.kraj < 1.2 * q.t && q.kraj < 3) H.push({ uroven: 'varovani', text: 'Steh je blízko kraje. U téhle kůže nechte aspoň 3 mm.', pole: [druh + '.kraj'], oprava: { text: 'Nastavit 3 mm', pole: druh + '.kraj', hodnota: 3 } });
    // lícování: jak daleko od společné osy jsou díry po složení
    let odch = 0; for (const v of S) { if (v.typ === 'druk') continue; const Pr = []; for (const m of v.cleny) m.b.forEach((b, i) => { const d = I[m.dil], k = m.od + i, A = d.poza(b[0], b[1], 0, 1); if (!Pr[k]) { const B = d.poza(b[0], b[1], d.t, 1); Pr[k] = [A, B.map((x, j) => (x - A[j]) / d.t)]; return; } const w = A.map((x, j) => x - Pr[k][0][j]), n = Pr[k][1], a = w[0] * n[0] + w[1] * n[1] + w[2] * n[2]; odch = Math.max(odch, Math.hypot(w[0] - a * n[0], w[1] - a * n[1], w[2] - a * n[2])); }); }
    if (odch > 0.3) H.push({ uroven: 'chyba', text: `Díry na sebe nesedí, odchylka je ${cz(odch, 1)} mm.`, pole: [] }); else if (S.length) H.push({ uroven: 'ok', text: `Díry spojovaných dílů sedí na sebe, odchylka po složení je nejvýš ${cz(Math.max(0.01, odch), 2)} mm.`, pole: [] });
    // nit: na každý steh dvě nitě, každou dírou projdou dvě
    let mn = Infinity, mx = 0, celkem = 0, der = 0, vrstvyMax = 0;
    for (const v of S) {
      if (v.typ !== 'nit') continue; const T = Array(v.n).fill(0); v.cleny.forEach(m => m.b.forEach((_, i) => { T[m.od + i] += I[m.dil].t * (v.ztenceno ? 0.5 : 1); })); let L = 0; const K = v.n - (v.uzavreny ? 0 : 1);
      const B = v.b; for (let i = 0; i < K; i++) { const a = vzd(B[i], B[(i + 1) % v.n]); L += a; if (v.n > 2) { mn = Math.min(mn, a); mx = Math.max(mx, a); } }
      v.delka = L; v.stehu = K; v.tl = Math.max(...T); v.nitVKuzi = 2 * L + 2 * T.reduce((a, b) => a + b, 0); v.zpet = Math.min(3, K); v.nit = Math.ceil((1.1 * (v.nitVKuzi + 4 * v.zpet * (L / K + v.tl)) + 300) / 10) * 10; celkem += v.nit; der += v.n; vrstvyMax = Math.max(vrstvyMax, v.tl);
    }
    if (vrstvyMax > 9) H.push({ uroven: 'varovani', text: `Ve švu je ${cz(vrstvyMax, 1)} mm kůže. Vidličky tak hluboko nemusí dosáhnout, díry prorážejte do každého dílu zvlášť a dotáhněte šídlem.`, pole: [druh + '.t'] });
    if (mx) { const od = Math.max(Math.abs(mn - q.roztec), Math.abs(mx - q.roztec)); if (od > 0.02 * q.roztec) H.push({ uroven: od > 0.12 * q.roztec ? 'varovani' : 'info', text: `Aby vyšly rohy, je rozteč děr ${cz(mn, 2)}–${cz(mx, 2)} mm místo ${cz(q.roztec, 2)} mm. Propichujte podle šablony šídlem nebo dvouzubou vidličkou.`, pole: [druh + '.roztec'] }); }
    // rada, která by hodnotu dostala mimo povolené meze, nemá smysl
    for (const h of H) { const o = h.oprava, m = o && o.pole && MEZE[o.pole]; if (m && (o.hodnota > m[1] || o.hodnota < m[0])) delete h.oprava; }
    const plocha = { A: 0, B: 0 }; for (const d of D) { d.plocha = d.O.reduce((a, r) => a + Q.obsah(r), 0); plocha[d.mat] += d.plocha; }
    const dlouhe = S.filter(v => v.nit > 3000); if (dlouhe.length) H.push({ uroven: 'info', text: `${dlouhe[0].nazev}: nit dlouhá ${cz(dlouhe[0].nit / 1000, 1)} m se špatně protahuje. Rozdělte ji na dva kusy a navažte třemi stehy zpět.`, pole: [] });
    const r = { p, druh, dily: D, sevy: S, naplne: N, doplnky: X, hlaseni: H, plocha, nit: celkem, der, otevira: druh === 'penezenka' || druh === 'sesit' || D.some(d => d.id === 'telo') || D.some(d => d.id === 'zadni' && /klopou/.test(d.nazev)) || !!c.otevira, odchylka: odch, kraj: mnK, mezera: mnD, roztec: mx ? [mn, mx] : null, c };
    r.vysledky = vysledky.concat([['Kůže', `${cz((plocha.A + plocha.B) / 1e4, 1)} dm²`, plocha.B ? `vnější ${cz(plocha.A / 1e4, 1)}, vnitřní ${cz(plocha.B / 1e4, 1)} dm²` : `tloušťka ${cz(q.t, 1)} mm`]], der || r.dily.length === 0 || !['zapisnik', 'pytlik', 'vlastni'].includes(p.druh) ? [['Nit', `${cz(celkem / 1000, 1)} m`, `${pocet(der, 'díra', 'díry', 'děr')}, ${pocet(S.filter(v => v.typ === 'nit').length, 'šev', 'švy', 'švů')}`]] : []);
    r.kroky = postup(r); r.postup = r.kroky.map(k => k.text); return r;
  }

  /* ---------- postup ----------
     Krok = {text, obr: 'archy' | 'kuze' | 'diry' (kresba z výkresů), nove: které díly přibudou, sevy: které švy se v něm šijí, jen: ukázat jen nove, u: rozevření, napln: s obsahem, kov: s kováním}.
     Bez obr a nove/sevy je krok jen text s posledním obrázkem. */
  const POSTUPY = {}, vse = /./;
  function postup(r) {
    const q = r.p[r.druh], k = r.druh, V = [], ma = id => r.dily.some(d => d.id.startsWith(id)), K = (text, o) => text && V.push(Object.assign({ text }, o));
    K('Vytiskněte šablony na 100 % a pravítkem přeměřte kontrolní čtverec.', { obr: 'archy' }); K('Šablony vystřihněte, přilepte na tvrdší papír a obkreslete na líc kůže. Vyřízněte je ostrým nožem podle kovového pravítka.', { obr: 'kuze' });
    if (r.der) K('Skrz šablonu naznačte šídlem všechny díry a pak je prorazte vidličkou kolmo k podložce. Rohové díry udělejte jako první.', { obr: 'diry' });
    if (r.p.razba && (r.p.razba.text || r.p.razba.bordura !== 'zadna')) K('Monogram a zdobení vyražte teď, dokud je kůže rovná. Kůži činěnou tříslem předtím navlhčete a razidlo zkuste na odřezku.', { obr: 'razba' });
    if (k === 'karty' || k === 'penezenka') {
      const zaklad = k === 'karty' ? /^(predni|zadni)$/ : /^vnitrni$/, T = /^T-kapsa/, posl = d => /^Přední kapsa/.test(d.nazev);
      if (r.dily.some(d => T.test(d.nazev))) K('Přišijte T-kapsy odshora: nejdřív dno T-kapsy 1, přes ni T-kapsu 2 a tak dál. Ramena jen přilepte tenkým proužkem lepidla.', { nove: d => zaklad.test(d.id) || T.test(d.nazev), sevy: /dno/, jen: k === 'karty' ? /^(predni|p\d)/ : null, u: 0 });
      if (ma('p') || ma('L') || ma('P')) K('Přední kapsu přilepte po stranách a dole přes ramena T-kapes.', { nove: d => zaklad.test(d.id) || posl(d), jen: k === 'karty' ? /^(predni|p\d)/ : null, u: 0 });
      if (k === 'karty') K('Přední a zadní díl slepte rubem k sobě po stranách a dole a sešijte obvod.', { nove: vse, sevy: /obvod/ }); else { K('Na vnitřním díle sešijte kapsy u hřbetu. Tenhle šev vnějším dílem neprochází.', { nove: zaklad, sevy: /^hrb/, u: 0 }); K('Vnější a vnitřní díl slepte rubem k sobě jen po stranách a dole, každou polovinu zvlášť. Vnější díl je delší, v ohybu se vyboulí. Je to správně.', { nove: /^vnejsi$/, u: 0.45 }); K('Sešijte levou a pravou polovinu. Mezi nimi v ohybu šev není, tam se peněženka ohýbá.', { sevy: /^kraj/, u: 0.45 }); }
    }
    if (k === 'klicenka') { K(q.typ === 'smycka' ? 'Pásek navlhčete, ohněte přes kroužek a zajistěte svorkou.' : 'Konce i boční kraje poutka ztenčete do klínu, ohněte ho přes kroužek a vlepte mezi oba díly.', { nove: /pasek|poutko/, kov: true }); K('Slepte rubem k sobě, dejte zaschnout a sešijte dokola.', { nove: vse, sevy: vse, kov: true }); }
    if (k === 'opasek') { K('Prorazte otvor na trn a dírky na zapínání. Hrany otvoru zabruste.', { nove: /^pas$/ }); if (ma('poutko')) K('Konce poutek ztenčete na polovinu, slepte přes sebe a sešijte dvěma stehy tam a zpět.', { nove: /^poutko/, sevy: /^poutko/, jen: /^poutko/ }); K('Navlékněte přezku, pevné poutko nasuňte mezi přezku a šev a pásek přeložte.', { nove: vse, kov: true }); K(q.spoj === 'steh' ? 'Přehyb slepte a sešijte dokola.' : 'Přehyb spojte nýty nebo šroubky.', { sevy: /^prehyb/, kov: true }); }
    if (k === 'nuz' || k === 'naradi') {
      const pr = q.kon === 'prelozene' && k === 'nuz'; if (ma('poutko')) K('Na záda nejdřív přišijte poutko na opasek. Po sešití pouzdra se dovnitř jehlou nedostanete. Stehy uvnitř zaklepejte do kůže, ať se o ně nástroj neodírá.', { nove: pr ? /^(telo|poutko)$/ : /^(zadni|poutko)$/, sevy: /^(nahore|dole)$/, u: 0, zezadu: true }); if (ma('klinek')) { if (pr) K('Klínek dole dorazte až k ohybu. Hrotu tam nesmí zůstat mezera.', { nove: /^klinek/ }); K('Klínek přilepte na jednu stranu, po zaschnutí slepte celé pouzdro. Okraje společně zabruste.', { nove: vse, u: 1 }); }
      K('Obvod sešijte od ústí dolů. První i poslední steh zdvojte přes hranu.', { nove: vse, sevy: vse }); K('Kůži činěnou tříslem namočte, vložte nástroj zabalený v potravinové fólii, vytvarujte ji prsty a nechte den schnout.', { napln: true }); if (k === 'nuz') K('Vyzkoušejte tah i zasunutí. Nůž nesmí sám vypadnout ani dnem vzhůru.', { napln: true });
    }
    if (k === 'sesit') { K('Hrany kapes, které zůstanou uvnitř volné, uhlaďte předem.', { nove: /^kapsa/, u: 0 }); if (ma('poutkoPero')) K('Poutko na tužku přeložte, jeho kraje ve švu ztenčete a vlepte je vpravo mezi vnější díl a kapsu.', { nove: /^(vnejsi|poutkoPero)$/, u: 0 }); K('Kapsy přilepte rubem na rub po třech stranách a sešijte.', { nove: vse, sevy: vse, u: 0 }); K('Hřbet navlhčete a ohněte kolem sešitu. Sešit zasouvejte do obalu otevřený.', { u: 0.6 }); }
    if (k === 'taska') {
      const panel = /^(predni|zadni)$/; if (ma('ucho')) K('Ucha přišijte na přední a zadní díl dřív, než tašku sestavíte.', { nove: /^(predni|zadni|ucho.)$/, sevy: /^ucho/, jen: /^(predni|uchoP)$/ }); if (ma('oko')) K('Poutka s kroužky přišijte nahoru na boky.', { nove: /^(bok\d?|oko.)$/, sevy: /^oko/, kov: true }); if (ma('bok2')) K('Konce obou pásů ve spoji ztenčete na polovinu, slepte je přes sebe a sešijte dvě příčné řady.', { nove: /^bok/, sevy: /^spoj/ });
      if (r.sevy.some(v => v.typ === 'druk')) K('Na klopu i přední díl osaďte druk nebo zámek ještě před sešitím. Do hotové tašky se s nářadím špatně dostává.', { nove: panel, jen: panel, kov: true, u: 0 });
      K('Okraje bočního pásu navlhčete a ohněte lícem dovnitř v pravém úhlu podle čárkované čáry.', { nove: /^bok/ }); K('Pás připněte k přednímu dílu od středu dna k oběma koncům. Díry sedí jedna na jednu. V rozích se bok mírně nařasí, kůži tam navlhčete.', { nove: d => d.id === 'predni' || /^bok/.test(d.id) }); K('Sešijte přední díl s bokem a potom stejně zadní.', { nove: d => panel.test(d.id), sevy: /^obvod/, u: 1 }); if (ma('popruh')) K('Popruh provlékněte kroužky, konce přeložte a sešijte.', { nove: /^popruh/, sevy: /^popruh/, kov: true });
    }
    if (POSTUPY[k]) POSTUPY[k](r, K, ma, q);
    K('Hrany srovnejte brusným papírem, zkoste a vyleštěte.', { nove: vse, sevy: vse, kov: true, konec: true }); return V;
  }

  /** Co je v kterém kroku vidět: {obr} = kresba z výkresů, jinak {dily: [id], nove: [id], sevy: [id], novesevy, u, napln, kov, zezadu}. */
  function stavyKroku(r) {
    const D = new Set(), V = new Set(); let u = 1, kov = false;
    return r.kroky.map(k => {
      if (k.obr) return { obr: k.obr }; const sedi = (f, d) => !!f && (typeof f === 'function' ? !!f(d) : f.test(d.id)), nove = [], novesevy = [];
      for (const d of r.dily) if (sedi(k.nove, d) && !D.has(d.id)) { D.add(d.id); nove.push(d.id); }
      if (k.sevy) for (const v of r.sevy) if (v.typ === 'nit' && k.sevy.test(v.id) && !V.has(v.id)) { V.add(v.id); if (!k.konec) novesevy.push(v.id); for (const m of v.cleny) if (!D.has(m.dil)) { D.add(m.dil); nove.push(m.dil); } }
      if (k.u != null) u = k.u; if (k.kov) kov = true; let dily = r.dily.map(d => d.id).filter(i => D.has(i)); if (k.jen) { const j = dily.filter(i => k.jen.test(i)); if (j.length) dily = j; } if (!dily.length) dily = r.dily.map(d => d.id);
      return { dily, nove, sevy: r.sevy.filter(v => V.has(v.id) && v.cleny.some(m => dily.includes(m.dil))).map(v => v.id), novesevy, u: k.konec ? 1 : u, napln: !!k.napln, kov, zezadu: !!k.zezadu };
    });
  }

  const STAVBA = { karty, penezenka, opasek, nuz: p => pouzdro(p, 'nuz'), naradi: p => pouzdro(p, 'naradi'), sesit, klicenka, taska };
  const druhHl = h => h.text.replace(/[\d,]+/g, '#');
  /** Nechá jen rady, které hlášení opravdu odstraní a nic jiného nepokazí. h.moznosti = () => další rady, když ta hlavní neprojde. */
  function overRady(r) {
    const maCh = r.hlaseni.some(h => h.uroven === 'chyba'), zavazne = H => H.filter(h => h.uroven === 'chyba' || !maCh && h.uroven === 'varovani').map(druhHl), pred = new Set(zavazne(r.hlaseni));
    const pomaha = (h, o) => { const Z = o.zmeny || { [o.pole]: o.hodnota }, q = JSON.parse(JSON.stringify(r.p)); q.zkouska = true; for (const [k, x] of Object.entries(Z)) { const m = MEZE[k], [a, b] = k.split('.'); if (m && !(x >= m[0] && x <= m[1])) return false; if (b) q[a][b] = x; else q[a] = x; } uprav(q); const H = STAVBA[q.druh](q).hlaseni; return !H.some(x => x.uroven === h.uroven && druhHl(x) === druhHl(h)) && zavazne(H).every(t => pred.has(t)); };
    for (const h of r.hlaseni) { if (h.oprava && !pomaha(h, h.oprava)) h.oprava = undefined; if (!h.oprava && h.moznosti) h.oprava = h.moznosti().find(o => pomaha(h, o)); delete h.moznosti; }
    return r;
  }
  const sestav = p => { const r = STAVBA[p.druh](p); return p.zkouska ? r : overRady(r); };
  /** Další výrobek (vyrobky.js): v = {nazev, vychozi, sit: [t, ti, roztec, kraj, kuzeS, kuzeV], meze, vycty, stavba, postup, uprav} */
  function pridej(druh, v) { DRUHY[druh] = v.nazev; VYCTY.druh.push(druh); VYCHOZI[druh] = Object.assign({}, v.vychozi, SIT(...v.sit)); Object.assign(MEZE, mz(druh, v.meze)); for (const [k, x] of Object.entries(v.vycty || {})) VYCTY[druh + '.' + k] = x; STAVBA[druh] = v.stavba; if (v.postup) POSTUPY[druh] = v.postup; if (v.uprav) UPRAVY.push(v.uprav); }
  const API = { stavyKroku, VYCHOZI, MEZE, VYCTY, DRUHY, NARADI, BANKOVKY, SESITY, uprav, sestav, krivka, rozdel, rohy, oko, podelCary, cz, pocet, TL_KARTY, TL_BANKOVKY, PISMA, pridej,
    dil: { dilna, hotovo, vedle, delit, pamet, ram, oblouk, konec, prstenec, uCara, vyrez, zavri, kladne, nejvetsi, mez, sm, r3, vzd } };
  if (uzel) { module.exports = API; require('./vyrobky.js'); } else window.BRASNA = API;
})();
