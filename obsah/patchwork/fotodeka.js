/* Patchwork – deka z fotky (bez DOM). Vstup jsou body obrázku RGBA zmenšené na 8 × 8 bodů na jedno pole deky, nic se nikam neposílá ani neukládá.
   navrh(data, o) → projekt pro PATCH.over(); o = {sloupcu, radku, D (mm pole), barev, pulky, vyhlad: 0–2, latky: null | [látky projektu], jas, kontrast, seed}
   Barvy se porovnávají v prostoru Lab, kde vzdálenost zhruba odpovídá tomu, jak rozdíl vidí oko. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, J = uzel ? require('./jadro.js') : window.PATCH, S = 8;
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, gam = v => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
  const LIN = Array.from({ length: 256 }, (_, i) => lin(i)), f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116), fi = t => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  /** Lineární RGB (0–1) → Lab a zpět (bílá D65). */
  const lab = ([r, g, b]) => { const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047), y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b), z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const zLab = ([L, a, b]) => { const y = (L + 16) / 116, X = 0.95047 * fi(y + a / 500), Y = fi(y), Z = 1.08883 * fi(y - b / 200); return [3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, -0.969266 * X + 1.8760108 * Y + 0.041556 * Z, 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z]; };
  const hex = L => '#' + zLab(L).map(v => gam(v).toString(16).padStart(2, '0')).join(''), zHex = h => lab([1, 3, 5].map(i => LIN[parseInt(h.slice(i, i + 2), 16)]));
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const nah0 = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /** Průměrné barvy pole: {cely, ctvrt: [horní, pravá, dolní, levá čtvrtina podle úhlopříček]} v Lab. Průhledná místa se berou jako bílá. */
  function pole(data, sl, ra, o = {}) {
    const W = sl * S, P = [], KV = new Map(), jas = (o.jas || 0) / 100 * 0.5, ko = 1 + (o.kontrast || 0) / 100;
    for (let r = 0; r < ra; r++) for (let c = 0; c < sl; c++) {
      const T = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], px = [];
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = ((r * S + y) * W + c * S + x) * 4, a = data[i + 3] / 255, u = x + 0.5 - S / 2, v = y + 0.5 - S / 2, B = [0, 1, 2].map(k => LIN[Math.round(Math.min(255, Math.max(0, ((data[i + k] / 255 * a + 1 - a) - 0.5) * ko * 255 + 127.5 + jas * 255)))]);
        const do_ = Math.abs(u) === Math.abs(v) ? (v < 0 ? [0, u > 0 ? 1 : 3] : [2, u > 0 ? 1 : 3]) : Math.abs(v) > Math.abs(u) ? [v < 0 ? 0 : 2] : [u > 0 ? 1 : 3]; for (const k of do_) { const w = 1 / do_.length; T[k][3] += w; for (let j = 0; j < 3; j++) T[k][j] += B[j] * w; }
        const kl = B.map(q => Math.round(q * 255)).join(); let L = KV.get(kl); if (!L) KV.set(kl, L = lab(B)); px.push([L, do_]);
      }
      const n = Q => { const s = [0, 0, 0, 0]; for (const q of Q) for (let j = 0; j < 4; j++) s[j] += T[q][j]; return lab([s[0] / s[3], s[1] / s[3], s[2] / s[3]]); }; P.push({ cely: n([0, 1, 2, 3]), ctvrt: [0, 1, 2, 3].map(k => n([k])), px });
      P[P.length - 1].pul = [[0, 1], [1, 2], [2, 3], [3, 0]].map(n);   // poloviny: vpravo nahoře, vpravo dole, vlevo dole, vlevo nahoře
    }
    return P;
  }
  /** Shlukování barev (k-means++ v Lab, z osmi pokusů ten s nejmenší chybou): nejvýš k středů, žádné dva stejné.
      V = [{v: Lab, w: váha}]. Podobné barvy se napřed sečtou a váha se zmírní, aby malá výrazná plocha nezmizela ve velké. */
  function paleta(V, k, seed = 1) {
    const H = new Map(); for (const { v, w } of V) { const q = v.map(x => Math.round(x / 4)).join(), b = H.get(q) || [0, 0, 0, 0]; for (let j = 0; j < 3; j++) b[j] += v[j] * w; b[3] += w; H.set(q, b); }
    const cele = [...H.values()].filter(b => b[3] > 0.5), D0 = (cele.length ? cele : [...H.values()]).map(b => ({ v: [b[0] / b[3], b[1] / b[3], b[2] / b[3]], w: b[3] ** 0.6 })), nah = nah0(seed), vyber = d => { let s = 0; for (const x of d) s += x; if (s < 1e-6) return -1; let q = nah() * s, i = 0; while (i < d.length - 1 && (q -= d[i]) > 0) i++; return i; }; let nej = null;
    for (let po = 0; po < 8; po++) {
      let C = [D0[vyber(D0.map(d => d.w))].v.slice()]; const D = D0.map(d => d2(d.v, C[0])); while (C.length < k) { const i = vyber(D.map((d, j) => (d < 1e-9 ? 0 : d * D0[j].w))); if (i < 0) break; C.push(D0[i].v.slice()); D0.forEach((d, j) => { D[j] = Math.min(D[j], d2(d.v, C[C.length - 1])); }); }
      let ch = 0; for (let it = 0; it < 40; it++) { const M = C.map(() => [0, 0, 0, 0]); ch = 0; for (const { v, w } of D0) { let n = 0, m = Infinity; for (let i = 0; i < C.length; i++) { const d = d2(v, C[i]); if (d < m) { m = d; n = i; } } ch += m * w; for (let j = 0; j < 3; j++) M[n][j] += v[j] * w; M[n][3] += w; } let po2 = 0; C = C.map((c, i) => { const m = M[i]; if (!m[3]) return c; const q = [m[0] / m[3], m[1] / m[3], m[2] / m[3]]; po2 = Math.max(po2, d2(q, c)); return q; }); if (po2 < 1e-4) break; }
      if (!nej || ch < nej.ch - 1e-9) nej = { ch, C };
    }
    const uz = new Set(); return nej.C.filter(c => { const h = hex(c); if (uz.has(h)) return false; uz.add(h); return true; });
  }
  /** Vstup pro paletu: čtvrtiny polí. Čtvrtina, přes kterou vede hrana mezi barvami, má malou váhu, ať nevznikají mezibarvy. */
  const vzorky = P => P.flatMap(p => p.ctvrt.map((v, k) => { let s = 0, n = 0; for (const [L, d] of p.px) if (d.includes(k)) { s += d2(L, v); n++; } return { v, w: 1 / (1 + (s / n / 30) ** 2) }; }));
  /** Jméno barvy podle odstínu a světlosti, bez pořadového čísla. */
  function jmeno(h) {
    const [L, a, b] = zHex(h), c = Math.hypot(a, b), u = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; if (c < 9) return L > 92 ? 'Bílá' : L > 72 ? 'Světle šedá' : L > 42 ? 'Šedá' : L > 18 ? 'Tmavě šedá' : 'Černá'; if (L < 12) return 'Černá';
    // modrou a fialovou Lab dobře neoddělí (čistá modrá má úhel 306°), tam rozhodne odstín z RGB
    const [R, G, B] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), ma = Math.max(R, G, B), dv = ma - Math.min(R, G, B), H = !dv ? 0 : ma === B ? 240 + 60 * (R - G) / dv : ma === R ? 360 + 60 * (G - B) / dv : 120, fi = H < 252 ? 'modrá' : H < 298 ? 'fialová' : L > 55 ? 'růžová' : 'purpurová';
    const z = u < 18 || u >= 345 ? (L > 62 ? 'růžová' : 'vínová') : u < 45 ? (L > 68 ? 'lososová' : 'červená') : u < 75 ? (c < 38 || L < 50 ? 'hnědá' : 'oranžová') : u < 105 ? (L < 55 ? 'olivová' : c < 34 ? 'písková' : 'žlutá') : u < 165 ? 'zelená' : u < 225 ? 'tyrkysová' : u < 270 ? 'modrá' : fi;
    const s = L > 78 && !(z === 'žlutá' && c > 55) ? 'světle ' : L < 32 ? 'tmavě ' : '', t = s + z; return t[0].toUpperCase() + t.slice(1);
  }
  /** Přiřadí polím látky: [{a, b?, o?}] (indexy barev; b a o jen u půleného pole). */
  function prirad(P, C, sl, ra, o = {}) {
    const nej = v => { let n = 0, m = Infinity; C.forEach((c, i) => { const d = d2(v, c); if (d < m) { m = d; n = i; } }); return n; }, vzd = (v, i) => Math.sqrt(d2(v, C[i])), BL = new Map(), bod = L => { let n = BL.get(L); if (n === undefined) BL.set(L, n = nej(L)); return n; };
    // barva plochy: když jedna látka vyhraje aspoň na polovině bodů, platí ona (ostré hrany), jinak rozhodne průměr (jemné vzory)
    const plocha = (p, prum, K) => { const c = C.map(() => 0); let s = 0; for (const [L, d] of p.px) { let w = 0; for (const k of d) if (!K || K.includes(k)) w += 1 / d.length; if (w) { c[bod(L)] += w; s += w; } } let m = 0; c.forEach((x, i) => { if (x > c[m]) m = i; }); return c[m] >= s * 0.5 ? m : nej(prum); };
    const R = P.map(p => { const a = plocha(p, p.cely); if (!o.pulky) return { a }; const chyba = f2 => [0, 1, 2, 3].reduce((s, k) => s + vzd(p.ctvrt[k], f2(k)), 0) / 4, e1 = chyba(() => a); let v = { a, e: e1 };
      // půlka k = strany k, k + 1 a naproti k + 2, k + 3
      for (const k of [0, 1]) { const x = plocha(p, p.pul[k], [k, k + 1]), y = plocha(p, p.pul[k + 2], [k + 2, (k + 3) % 4]); if (x === y) continue; const e = chyba(q => (q === k || q === (k + 1) % 4 ? x : y)); if (e < v.e - 1e-9 && e < e1 * 0.72 && e1 - e > 4) v = { a: x, b: y, k, e }; } return v; });
    for (let t = 0; t < (o.vyhlad || 0); t++) {   // osamocené pole převezme barvu okolí, když tím obraz moc neutrpí
      const Z = R.map(q => Object.assign({}, q)); R.forEach((q, i) => { if (q.b != null) return; const r = Math.floor(i / sl), c = i % sl, N = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < ra && b < sl).map(([a, b]) => Z[a * sl + b]), ma = N.some(n => n.a === q.a || n.b === q.a); if (ma) return; const poc = {}; for (const n of N) if (n.b == null) poc[n.a] = (poc[n.a] || 0) + 1; const k = Object.keys(poc).sort((a, b) => poc[b] - poc[a] || a - b)[0]; if (k !== undefined && poc[k] >= 2 && vzd(P[i].cely, +k) < vzd(P[i].cely, q.a) + 9 * (o.vyhlad || 1)) q.a = +k; });
    }
    return R;
  }
  /** Otočení půleného čtverce, při kterém první role padne na polovinu k (strany k a k + 1). Vyjde z tvaru bloku, ne z pevné tabulky. */
  let OT = null; const otocPulky = () => { if (OT) return OT; const B = J.defBloku({ klic: 'pulka' }), n = B.n; OT = [0, 1, 2, 3].map(k => [0, 1, 2, 3].find(o => { const d = B.dily.find(x => x.r === 0), t = J.teziste(J.otocBody(d.b, n, o)), vp = t[0] > n / 2, nahore = t[1] < n / 2; return k === 0 ? vp && nahore : k === 1 ? vp && !nahore : k === 2 ? !vp && !nahore : !vp && nahore; })); return OT; };
  /** Celý návrh: {projekt, pouzito: barev, poli: {cele, pulene}, chyba: průměrná odchylka barvy}. */
  function navrh(data, o) {
    const sl = o.sloupcu, ra = o.radku, P = pole(data, sl, ra, o), V = J.vychozi(); let C, L;
    if (o.latky) { L = o.latky; C = L.map(l => zHex(l.barva)); } else { C = paleta(vzorky(P), o.barev, o.seed); C.sort((a, b) => b[0] - a[0]); }
    const R = prirad(P, C, sl, ra, o), uz = [...new Set(R.flatMap(q => (q.b == null ? [q.a] : [q.a, q.b])))].sort((a, b) => a - b), id = i => (o.latky ? L[i].id : 'f' + (i + 1)), poc = {};
    V.latky = o.latky ? L.map(l => JSON.parse(JSON.stringify(l))) : uz.map(i => { const h = hex(C[i]), j = jmeno(h); poc[j] = (poc[j] || 0) + 1; return { id: id(i), nazev: j, poradi: poc[j], barva: h, vzor: 'plna' }; }); if (!o.latky) for (const l of V.latky) { if (poc[l.nazev] < 2) delete l.poradi; }
    const pul = R.some(q => q.b != null), zmeny = {}; V.nazev = 'Deka z fotky'; V.D = o.D; V.bloky = [{ klic: 'plny', barvy: [[id(uz[0])]] }]; if (pul) V.bloky.push({ klic: 'pulka', barvy: [[id(uz[0])], [id(uz[uz.length - 1])]] });
    R.forEach((q, i) => { zmeny[Math.floor(i / sl) + ',' + i % sl] = q.b == null ? { l: [id(q.a)] } : { b: 1, o: otocPulky()[q.k], l: [id(q.a), id(q.b)] }; });
    const tma = V.latky.slice().sort((a, b) => zHex(a.barva)[0] - zHex(b.barva)[0])[0].id; V.rozl = Object.assign(V.rozl, { typ: 'rovne', sloupcu: sl, radku: ra, stridani: 'jeden', otoceni: 'zadne', latkaTroj: tma, zmeny }); V.prouzky = { zap: false, sirka: 50, latka: tma, rohy: '', vnejsi: false }; V.okraje = []; V.lem.latka = tma; V.zadni.latka = tma;
    let ch = 0; R.forEach((q, i) => { ch += [0, 1, 2, 3].reduce((s, k) => s + Math.sqrt(d2(P[i].ctvrt[k], C[q.b == null || k === q.k || k === (q.k + 1) % 4 ? q.a : q.b])), 0) / 4; });
    return { projekt: V, pouzito: uz.length, poli: { cele: R.filter(q => q.b == null).length, pulene: R.filter(q => q.b != null).length }, chyba: ch / R.length, pole: R };
  }
  /** Kolik řad vyjde k počtu sloupců, aby pole byla čtvercová; pomer = šířka / výška obrázku. */
  const radek = (sl, pomer) => Math.max(1, Math.min(40, Math.round(sl / pomer)));
  const API = { S, navrh, pole, paleta, prirad, jmeno, lab, zLab, hex, zHex, radek, otocPulky }; if (uzel) module.exports = API; else window.PATCH_FOTO = API;
})();
