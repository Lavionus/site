/* ============================================================
   Reproboxy na míru – naměřené křivky (FRD, ZMA) a výhybka z nich (bez DOM, běží i v node).

   nacti(text, druh)       – textový soubor „kmitočet hodnota fáze“ → {b: [[f, dB nebo Ω, fáze ve stupních, spojitá]…], faze, pozn}
   minFaze(b)              – fáze dopočtená z velikosti (Bodeho vztah, platí pro soustavy s minimální fází)
   spoj(prvky, D, f)       – bas, výšky, součet a impedance celé výhybky do skutečných (naměřených) zátěží
   dolad(prvky, D, cil)    – hledá hodnoty součástek pro rovný součet a zvolenou strmost
   Křivky obou měničů musí být změřené ze stejného místa a stejným napětím.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, R = uzel ? require('./jadro.js') : window.REPRO, PI = Math.PI, K = R.K, BODU = 240;

  /* ---------- čtení souboru ---------- */
  function nacti(text, druh = 'frd') {
    const r = []; let faze = 0;
    // číslo v uvozovkách smí mít čárky v tisících; bez uvozovek je čárka oddělovačem tisíců jen na řádcích, kde by jinak bylo sloupců víc než jinde
    const radky = String(text || '').replace(/^\ufeff/, '').replace(/["'](\d{1,3}(?:,\d{3})+(?:\.\d+)?)["']/g, (_, x) => x.replace(/,/g, '')).replace(/["'\u200b]/g, '').replace(/[−–]/g, '-').split(/\r\n|\r|\n/).map((l) => l.trim()).filter((l) => l && /^[-+.\d]/.test(l));
    const sloupcu = (l) => l.split(',').length, nejmin = Math.min(...radky.map(sloupcu));
    for (let l of radky) {
      if (/[;\t]/.test(l) || /\d\s+[-+.\d]/.test(l)) l = l.replace(/(^|[;\s])(\d{1,3}),(?=\d{3}\.\d)/g, '$1$2'); else if (sloupcu(l) > nejmin) l = l.replace(/^(\d{1,3}),(?=\d{3}[.,])/, '$1');
      const carky = /^[-+]?\d*\.?\d+(e[-+]?\d+)?\s*,\s*[-+.\d]/i.test(l) && (/\./.test(l) || (l.match(/,/g) || []).length <= 2) && !/[;\t]/.test(l) && !/\d,\d+\s+[-+\d]/.test(l);
      const c = (carky ? l.split(/[,\s]+/) : l.replace(/(\d),(\d)/g, '$1.$2').split(/[;\s]+/)).filter(Boolean).map(Number);
      if (!(c[0] > 0) || !isFinite(c[1]) || c[0] > 1e5) continue; if (druh === 'zma' && !(c[1] > 0)) continue; const q = isFinite(c[2]); if (q) faze++; r.push([c[0], c[1], q ? c[2] : 0]);
    }
    if (r.length < 8) return { chyba: 'V souboru nejsou aspoň dva sloupce čísel (kmitočet a hodnota).' };
    r.sort((a, b) => a[0] - b[0]); for (let i = r.length - 1; i > 0; i--) if (r[i][0] === r[i - 1][0]) r.splice(i, 1);
    const kHz = r[0][0] < 1 && r[r.length - 1][0] <= 100; if (kHz) for (const q of r) q[0] *= 1000;                                  // kmitočet v kHz
    if (r[r.length - 1][0] < 100) return { chyba: 'Křivka končí pod 100 Hz, zkontrolujte jednotku kmitočtu.' }; if (r[r.length - 1][0] < Math.max(8, r[0][0]) * 4) return { chyba: 'Křivka je příliš krátká, potřebuje aspoň dvě oktávy.' };
    const max = Math.max(...r.map((q) => q[1])), min = Math.min(...r.map((q) => q[1])); if (druh === 'frd' && (max > 180 || max < -100 || max - min < 1e-6)) return { chyba: 'Hodnoty neodpovídají hladině v dB.' }; if (druh === 'zma' && max > 5000) return { chyba: 'Hodnoty neodpovídají impedanci v ohmech.' };
    faze = faze >= r.length * 0.9 && r.some((q) => Math.abs(q[2]) > 1e-6);
    if (faze) for (let i = 1; i < r.length; i++) { while (r[i][2] - r[i - 1][2] > 180) r[i][2] -= 360; while (r[i][2] - r[i - 1][2] < -180) r[i][2] += 360; }
    const b = zred(r); if (!faze) minFaze(druh === 'zma' ? b.map((q) => [q[0], R.db(q[1])]) : b).forEach((p, i) => { b[i][2] = p; });
    return { b: b.map((q) => [+q[0].toPrecision(5), +q[1].toFixed(3), +q[2].toFixed(2)]), faze, bodu: r.length };
  }
  /** Zředí křivku na nejvýš BODU bodů rovnoměrně v logaritmu (průměr v přihrádce, prázdná přihrádka se dopočítá). */
  function zred(r) {
    const f0 = Math.max(8, r[0][0]), f1 = Math.min(24000, r[r.length - 1][0]), n = Math.min(BODU, Math.max(24, r.length)), k = Math.log(f1 / f0) / (n - 1), o = []; let i = 0;
    for (let j = 0; j < n; j++) { const f = f0 * Math.exp(k * j), a = f * Math.exp(-k / 2), c = f * Math.exp(k / 2); while (i < r.length && r[i][0] < a) i++; let s = [0, 0], p = 0; for (let q = i; q < r.length && r[q][0] < c; q++) { s[0] += r[q][1]; s[1] += r[q][2]; p++; } o.push(p > 2 ? [f, s[0] / p, s[1] / p] : [f, inter(r, f, 1), inter(r, f, 2)]); }
    return o;
  }
  function inter(b, f, s) { let a = 0, c = b.length - 1; if (f <= b[0][0]) return b[0][s]; if (f >= b[c][0]) return b[c][s]; while (c - a > 1) { const m = (a + c) >> 1; if (b[m][0] > f) c = m; else a = m; } const t = Math.log(f / b[a][0]) / Math.log(b[c][0] / b[a][0]); return b[a][s] + (b[c][s] - b[a][s]) * t; }

  /* ---------- minimální fáze ---------- */
  // G(u) = ∫₀ᵘ ln coth(t/2) dt; G(∞) = π²/4
  const TAB = (() => { const h = 0.002, o = [0]; let s = 0; for (let i = 1; i <= 8000; i++) { const f = (t) => -Math.log(Math.tanh(t / 2)), a = (i - 1) * h, m = a + h / 2; s += i === 1 ? h * (1 - Math.log(h / 2)) : h / 6 * (f(a) + 4 * f(m) + f(a + h)); o.push(s); } return { h, o }; })();
  const G = (u) => { const a = Math.abs(u) / TAB.h, i = Math.floor(a), v = i >= 8000 ? PI * PI / 4 : TAB.o[i] + (TAB.o[i + 1] - TAB.o[i]) * (a - i); return u < 0 ? -v : v; };
  /** Fáze (°) z křivky [[f, dB]…]; za konci pokračuje sklon posledních částí křivky. */
  function minFaze(b) {
    const n = b.length, x = b.map((q) => Math.log(q[0])), m = b.map((q) => q[1] / (20 / Math.LN10)), sk = (i, j) => (m[j] - m[i]) / (x[j] - x[i]);
    let a = 1; while (a < n - 1 && x[a] - x[0] < 0.25) a++; let c = n - 2; while (c > 0 && x[n - 1] - x[c] < 0.25) c--; const s0 = Math.max(-4, Math.min(8, sk(0, a))), s1 = Math.max(-8, Math.min(4, sk(c, n - 1)));
    return x.map((x0) => { let s = s0 * (G(x[0] - x0) + PI * PI / 4) + s1 * (PI * PI / 4 - G(x[n - 1] - x0)); for (let i = 1; i < n; i++) s += sk(i - 1, i) * (G(x[i] - x0) - G(x[i - 1] - x0)); return s / PI * 180 / PI; });
  }

  /** Komplexní hodnota křivky na f; mimo rozsah klesá `sklon` dB/okt. (jen hladina). */
  function hodnota(k, f, druh) {
    const b = k.b, n = b.length, v = inter(b, f, 1), p = inter(b, f, 2) * PI / 180; let a = druh === 'zma' ? v : Math.pow(10, v / 20); if (druh !== 'zma') { if (f < b[0][0]) a *= Math.pow(f / b[0][0], 2); if (f > b[n - 1][0]) a *= Math.pow(b[n - 1][0] / f, 2); }
    return [a * Math.cos(p), a * Math.sin(p)];
  }

  /* ---------- výhybka do skutečných zátěží ---------- */
  /**
   * prvky = {dolni, horni, zobel, lpad, obratit}; D = {Zb(f), Zv(f), Fb(f), Fv(f)} komplexně, dz = o kolik mm je výškový měnič blíž k posluchači, c.
   * Vrací komplexně {b, h, s, z} – bas, výšky, součet (tlak vůči křivkám D) a vstupní impedanci.
   */
  function spoj(P, D, f) {
    const w = 2 * PI * f; let Zb = D.Zb(f); if (P.zobel) Zb = K.par(Zb, [P.zobel.r, -1 / (w * P.zobel.c)]);
    let Zv = D.Zv(f), h = [1, 0]; if (P.lpad) { const Q = K.par(Zv, [P.lpad.rp, 0]); Zv = K.plus(Q, [P.lpad.rs, 0]); h = K.del(Q, Zv); }
    const A = R.prenosClanku(P.dolni, f, Zb), B = R.prenosClanku(P.horni, f, Zv), b = K.krat(A.H, D.Fb(f)); let v = K.krat(K.krat(B.H, h), D.Fv(f)); if (P.obratit) v = [-v[0], -v[1]]; if (D.dz) { const u = w * D.dz / 1000 / (D.c || 343); v = K.krat(v, [Math.cos(u), Math.sin(u)]); }
    return { b, h: v, s: K.plus(b, v), z: K.par(A.Z, B.Z) };
  }
  /** Největší ztrátový výkon rezistorů (W) při trvalém tónu od f0 do f1 a napětí zesilovače U (V ef.): {zr, rs, rp}. */
  function ztraty(P, D, U, f0 = 20, f1 = 20000) {
    const o = {}, uz = (k, x) => { if (!(o[k] >= x)) o[k] = x; }, na2 = (z) => z[0] * z[0] + z[1] * z[1];
    for (const f of R.rada(f0, f1, 160)) {
      const w = 2 * PI * f;
      if (P.zobel) { const Zc = [P.zobel.r, -1 / (w * P.zobel.c)], u = K.krat([U, 0], R.prenosClanku(P.dolni, f, K.par(D.Zb(f), Zc)).H); uz('zr', na2(u) / na2(Zc) * P.zobel.r); }
      if (P.lpad) { const Q = K.par(D.Zv(f), [P.lpad.rp, 0]), Z = K.plus(Q, [P.lpad.rs, 0]), i2 = na2(K.krat([U, 0], R.prenosClanku(P.horni, f, Z).H)) / na2(Z); uz('rs', i2 * P.lpad.rs); uz('rp', i2 * na2(Q) / P.lpad.rp); }
    }
    return o;
  }
  /** Velikost cílové propusti typu výhybky (dolní / horní) v násobku. */
  function cilova(typ, cast, f, fx) { const p = R.TYPY_VYH[typ].p, n = p.length - 1, s = [0, f / fx]; let J = [0, 0]; for (const k of p) J = K.plus(K.krat(J, s), [k, 0]); return (cast === 'dolni' ? 1 : Math.pow(f / fx, n)) / K.abs(J); }

  const klice = (P) => [...P.dolni.map((_, i) => 'd' + i), ...P.horni.map((_, i) => 'h' + i), ...(P.zobel ? ['zr', 'zc'] : []), ...(P.lpad ? ['rs', 'rp'] : [])];
  function cti(P, k) { return k[0] === 'd' ? P.dolni[+k[1]].h : k[0] === 'h' ? P.horni[+k[1]].h : k === 'zr' ? P.zobel.r : k === 'zc' ? P.zobel.c : P.lpad[k]; }
  function pis(P, k, v) { if (k[0] === 'd') P.dolni[+k[1]].h = v; else if (k[0] === 'h') P.horni[+k[1]].h = v; else if (k === 'zr') P.zobel.r = v; else if (k === 'zc') P.zobel.c = v; else P.lpad[k] = v; }
  const jeC = (P, k) => k === 'zc' || (/^[dh]\d$/.test(k) && (k[0] === 'd' ? P.dolni : P.horni)[+k[1]].druh === 'C');
  const kopie = (P) => ({ dolni: P.dolni.map((q) => Object.assign({}, q)), horni: P.horni.map((q) => Object.assign({}, q)), zobel: P.zobel && Object.assign({}, P.zobel), lpad: P.lpad && Object.assign({}, P.lpad), obratit: !!P.obratit });

  /** Rozbor výsledku: nerovnost součtu v okolí dělicího kmitočtu, skutečné dělení, nejmenší impedance. */
  function rozbor(P, D, fx, f0, f1) {
    const F = R.rada(f0, f1, 160), q = F.map((f) => spoj(P, D, f)), S = q.map((x) => R.db(K.abs(x.s))), pr = S.reduce((a, b) => a + b, 0) / S.length; let zMin = Infinity, fz = 0, del = NaN;
    q.forEach((x, i) => { const z = K.abs(x.z); if (z < zMin) { zMin = z; fz = F[i]; } if (i && !isFinite(del) && K.abs(x.b) < K.abs(x.h) && K.abs(q[i - 1].b) >= K.abs(q[i - 1].h)) del = F[i]; });
    return { odch: Math.sqrt(S.reduce((a, b) => a + (b - pr) * (b - pr), 0) / S.length), rozpeti: Math.max(...S) - Math.min(...S), prumer: pr, zMin, fz, del };
  }

  /**
   * Doladění součástek. cil = {typ, fx, f0, f1 (pásmo), zMin (Ω), rady (kondenzátory na řadu E12), pevne: Set klíčů}.
   * Kritérium: rovný součet + sklon obou větví podle cílové propusti + impedance nad zMin. Vrací {P, pred, po, kroku}.
   */
  function dolad(P0, D, cil) {
    const F = R.rada(cil.f0, cil.f1, 48), pam = { Zb: F.map(D.Zb), Zv: F.map(D.Zv), Fb: F.map(D.Fb), Fv: F.map(D.Fv) }, prumer = (a, x0, x1) => { let s = 0, n = 0; F.forEach((f, i) => { if (f >= x0 && f <= x1) { s += R.db(K.abs(a[i])); n++; } }); return n ? s / n : -Infinity; };
    // výhybka umí jen ubírat: cílová hladina je nižší z obou měničů ve svých pásmech
    const L0 = Math.min(prumer(pam.Fb, cil.f0, cil.fx / 1.6), prumer(pam.Fv, cil.fx * 1.6, cil.f1)), tb = F.map((f) => L0 + R.db(cilova(cil.typ, 'dolni', f, cil.fx))), tv = F.map((f) => L0 + R.db(cilova(cil.typ, 'horni', f, cil.fx)));
    let kroku = 0; const cena = (P) => { let c = 0; kroku++; for (let i = 0; i < F.length; i++) { const DD = { Zb: () => pam.Zb[i], Zv: () => pam.Zv[i], Fb: () => pam.Fb[i], Fv: () => pam.Fv[i], dz: D.dz, c: D.c }, q = spoj(P, DD, F[i]), a = R.db(K.abs(q.s)) - L0, b = R.db(K.abs(q.b)) - tb[i], v = R.db(K.abs(q.h)) - tv[i], z = K.abs(q.z);
      c += 2 * a * a + (tb[i] > L0 - 24 ? 0.25 * b * b : b > 0 ? 0.1 * b * b : 0) + (tv[i] > L0 - 24 ? 0.25 * v * v : v > 0 ? 0.1 * v * v : 0); if (cil.zMin && z < cil.zMin) c += 300 * Math.pow(1 - z / cil.zMin, 2) * 10; } return c / F.length; };
    const MEZ = (P, k) => { const v = cti(P0, k), r = k === 'rp' ? 40 : 5; return [v / r, isFinite(v) ? v * r : 400]; };      // nejvýš pětkrát jinak než podle tabulky, aby součástky zůstaly rozumné
    const hledej = (P, ks, kolik) => { let c = cena(P), h = 0.25; while (h > 0.004 && kolik-- > 0) { let lep = false; for (const k of ks) for (const s of [1 + h, 1 / (1 + h)]) { const p = cti(P, k), m = MEZ(P, k), n = Math.max(m[0], Math.min(m[1], p * s)); if (n === p) continue; pis(P, k, n); const q = cena(P); if (q < c - 1e-9) { c = q; lep = true; break; } pis(P, k, p); } if (!lep) h *= 0.6; } return c; };
    let nej = null; for (const ob of [false, true]) { const P = kopie(P0); P.obratit = ob; const ks = klice(P).filter((k) => !(cil.pevne && cil.pevne.has(k))), c = hledej(P, ks, 60); if (!nej || c < nej.c) nej = { P, c, ks }; }
    hledej(nej.P, nej.ks, 200);
    if (cil.rady) { const cs = nej.ks.filter((k) => jeC(nej.P, k)); for (const k of cs) pis(nej.P, k, R.vyrabena(cti(nej.P, k))); hledej(nej.P, nej.ks.filter((k) => !cs.includes(k)), 200); }
    return { P: nej.P, pred: rozbor(P0, D, cil.fx, cil.f0, cil.f1), po: rozbor(nej.P, D, cil.fx, cil.f0, cil.f1), L0, kroku };
  }

  /** Vymyšlené ukázkové měření dvoupásma 17 cm + kalota 25 mm (2,83 V, 1 m) – jen na vyzkoušení. */
  function ukazka() {
    const F = R.rada(20, 20000, BODU), s = (f, f0) => [0, f / f0], bq = (f, f0, g, q) => R.pasmoEQ({ typ: 'vrchol', f: f0, g, q }, f), lp = (f, f0, q) => K.del([1, 0], K.plus(K.plus([1, 0], K.krat(s(f, f0), [1 / q, 0])), [-f * f / f0 / f0, 0])), hp = (f, f0, q) => K.krat(lp(f, f0, q), [-f * f / f0 / f0, 0]);
    const kr = (fce, d) => ({ b: F.map((f) => { const z = fce(f); return [+f.toPrecision(5), +(d === 'zma' ? K.abs(z) : R.db(K.abs(z)) + 87.5).toFixed(3), Math.atan2(z[1], z[0]) * 180 / PI]; }), faze: true, bodu: BODU }), sroven = (k) => { for (let i = 1; i < k.b.length; i++) { while (k.b[i][2] - k.b[i - 1][2] > 180) k.b[i][2] -= 360; while (k.b[i][2] - k.b[i - 1][2] < -180) k.b[i][2] += 360; } k.b.forEach((q) => { q[2] = +q[2].toFixed(2); }); return k; };
    const rez = (f, f0, r, q) => K.del([r, 0], [1, q * (f / f0 - f0 / f)]), cv = (f, l, n) => { const a = l * 2 * PI * 1000 * Math.pow(f / 1000, n); return [a * Math.cos(n * PI / 2), a * Math.sin(n * PI / 2)]; };
    const basF = (f) => [K.krat(hp(f, 45, 0.75), lp(f, 5200, 1.1)), bq(f, 1100, 1.5, 1.5), bq(f, 1900, -2, 2), bq(f, 4300, 4.5, 4), bq(f, 330, -1.2, 0.8)].reduce(K.krat), basZ = (f) => K.plus(K.plus([5.9, 0], rez(f, 62, 28, 2.6)), cv(f, 0.55e-3, 0.72));
    const vysF = (f) => [K.krat(hp(f, 950, 0.9), [Math.pow(10, 3.2 / 20), 0]), lp(f, 24000, 0.8), bq(f, 3000, -1.3, 1.2), bq(f, 9000, 1.4, 2)].reduce(K.krat), vysZ = (f) => K.plus(K.plus([5.4, 0], rez(f, 950, 7, 1.4)), cv(f, 0.03e-3, 0.8));
    return { basF: Object.assign(sroven(kr(basF)), { nazev: 'Ukázka: 17 cm bas' }), basZ: Object.assign(sroven(kr(basZ, 'zma')), { nazev: 'Ukázka: 17 cm bas' }), vysF: Object.assign(sroven(kr(vysF)), { nazev: 'Ukázka: kalota 25 mm' }), vysZ: Object.assign(sroven(kr(vysZ, 'zma')), { nazev: 'Ukázka: kalota 25 mm' }) };
  }

  const API = { nacti, minFaze, hodnota, spoj, ztraty, cilova, rozbor, dolad, klice, cti, pis, jeC, kopie, ukazka };
  if (uzel) module.exports = API; else window.REPRO_MERENI = API;
})();
