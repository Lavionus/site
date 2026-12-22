/* Z náčrtu do 3D – vlastní rozpoznávač ručně psaných čísel (bez DOM, jde v node). Žádná AI ani služba.
   Znak = mrak bodů ($P): tahy se převzorkují na 32 bodů, vystředí a zmenší na jednotkovou velikost (poměr stran
   zůstane) a porovnají se vzory. Vzory: vestavěné tvary + vzory naučené z potvrzených čísel (vlastní rukopis).
   N.prectiCislo(tahy, {naucene, svisle}) → {text, jistota (0–1), znaky: [{znak, tahy, d}], otoceno} nebo null.
   N.naucCislo(precteno, spravne, naucene) přidá vzory, když sedí počet znaků. Číslo jen návrh – vždy potvrzuje člověk. */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { min, max, hypot, abs, cos, sin, PI, round, sqrt } = Math;
  const BODU = 32;
  const obl = (cx, cy, rx, ry, od, do_, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const u = (od + (do_ - od) * i / n) * PI / 180; return [cx + rx * cos(u), cy + ry * sin(u)]; });
  // vestavěné vzory (y dolů, výška 1)
  const VZORY = {
    0: [[obl(.3, .5, .3, .5, -90, 270)], [obl(.4, .5, .4, .5, -90, 270)], [obl(.22, .5, .22, .5, -90, 270)]],
    1: [[[[0, 0], [0, 1]]], [[[0, .28], [.25, 0], [.25, 1]]], [[[0, .4], [.4, 0], [.4, 1]]], [[[.2, 0], [0, 1]]], [[[0, .2], [.2, 0], [.2, 1]], [[0, 1], [.42, 1]]]],
    2: [[[...obl(.28, .28, .28, .28, 190, 385), [0, 1], [.6, 1]]], [[...obl(.3, .25, .27, .25, 200, 400), [.1, .85], [0, 1], [.62, .97]]], [[...obl(.25, .3, .25, .3, 215, 370), ...obl(.12, .85, .12, .13, -40, -270), [.35, .95], [.62, .9]]]],
    3: [[[...obl(.25, .24, .26, .24, 200, 440), ...obl(.24, .73, .3, .27, -80, 150)]], [[[0, 0], [.52, 0], [.22, .38], ...obl(.24, .69, .3, .31, -70, 140)]]],
    4: [[[[.38, 0], [0, .66], [.62, .66]], [[.45, .4], [.45, 1]]], [[[.05, 0], [.02, .5], [.55, .5]], [[.5, 0], [.5, 1]]], [[[.42, 1], [.42, 0], [0, .7], [.62, .7]]], [[[.2, 0], [0, .6], [.6, .6]], [[.4, .35], [.33, 1]]]],
    5: [[[[.52, 0], [.08, 0], [.05, .43], ...obl(.24, .69, .3, .31, -115, 140)]], [[[.1, .05], [.06, .42], ...obl(.25, .7, .28, .3, -110, 145)], [[.1, .03], [.55, 0]]]],
    6: [[[[.45, 0], [.2, .22], [.04, .5], ...obl(.28, .72, .27, .28, 180, -190)]], [[[.3, 0], [.05, .45], ...obl(.27, .75, .25, .25, 190, -180)]], [[...obl(.35, .4, .35, .4, -60, -180), ...obl(.27, .7, .27, .3, 180, -180)]]],
    7: [[[[0, 0], [.55, 0], [.18, 1]]], [[[0, .03], [.55, 0], [.2, 1]], [[.12, .5], [.52, .5]]], [[[0, .15], [.02, 0], [.55, 0], [.3, .5], [.25, 1]]]],
    8: [[[...obl(.28, .25, .22, .25, 90, -270), ...obl(.28, .75, .28, .25, -90, 270)]], [[...obl(.25, .22, .2, .22, 60, -240), ...obl(.28, .72, .28, .28, -110, 250)]]],
    9: [[[...obl(.27, .28, .27, .28, 0, -360), [.52, .6], [.42, 1]]], [[...obl(.25, .27, .25, .27, -20, -350), [.5, .5], ...obl(.22, .72, .28, .28, 0, 130)]], [[...obl(.27, .27, .27, .27, 0, -360), [.54, 1]]]],
    '⌀': [[obl(.4, .5, .36, .36, 0, 360), [[0, 1], [.8, 0]]], [obl(.4, .5, .3, .36, 0, 360), [[.12, 1.05], [.68, -.05]]]],
    R: [[[[0, 1], [0, 0], ...obl(.2, .25, .28, .25, -90, 90), [.05, .5], [.5, 1]]], [[[0, 0], [0, 1]], [[0, 0], ...obl(.2, .25, .28, .25, -90, 90), [0, .5]], [[.1, .5], [.52, 1]]]],
  };
  const delka = t => { let d = 0; for (let i = 1; i < t.length; i++) d += hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]); return d; };
  const ramec = tahy => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const t of tahy) for (const p of t) { a = min(a, p[0]); b = min(b, p[1]); c = max(c, p[0]); d = max(d, p[1]); } return [a, b, c, d]; };

  /** Tahy znaku → mrak 32 bodů v jednotkové velikosti (těžiště v počátku). */
  function mrak(tahy) {
    const L = tahy.reduce((s, t) => s + delka(t), 0); if (!(L > 0)) return null;
    const kr = L / BODU, out = []; let zb = kr / 2;
    for (const t of tahy) for (let i = 1; i < t.length; i++) {
      const a = t[i - 1], b = t[i], d = hypot(b[0] - a[0], b[1] - a[1]); let s = zb;
      while (s <= d && out.length < BODU) { out.push([a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d]); s += kr; }
      zb = s - d;
    }
    while (out.length < BODU) { const t = tahy[tahy.length - 1]; out.push(t[t.length - 1].slice(0, 2)); }
    const r = ramec(tahy), v = max(r[2] - r[0], r[3] - r[1]) || 1; let x = 0, y = 0;
    for (const p of out) { x += p[0]; y += p[1]; } x /= BODU; y /= BODU;
    return out.map(p => [(p[0] - x) / v, (p[1] - y) / v]);
  }
  /** Vzdálenost mraků: oboustranně průměr vzdáleností k nejbližšímu bodu + párování s vyčerpáním. */
  function vzdal(A, B) {
    let s = 0;
    for (const [P, Q] of [[A, B], [B, A]]) {
      const vz = new Uint8Array(BODU);
      for (const p of P) { let n = 9, k = 0, m = 9; for (let j = 0; j < BODU; j++) { const d = hypot(p[0] - Q[j][0], p[1] - Q[j][1]); if (d < m) m = d; if (!vz[j] && d < n) { n = d; k = j; } } vz[k] = 1; s += m * 0.7 + n * 0.3; }
    }
    return s / (2 * BODU);
  }
  /** Mírné zkosení vzoru (sklon rukopisu). */
  const zkos = (m, k) => m.map(p => [p[0] - k * p[1], p[1]]);
  let vest = null;
  const vestavene = () => vest || (vest = Object.entries(VZORY).flatMap(([znak, v]) => v.flatMap(t => { const m = mrak(t); return [0, 0.18, -0.14].map(k => ({ znak, m: zkos(m, k) })); })));

  N.prectiZnak = function (tahy, naucene, jenCislice) {
    const m = mrak(tahy); if (!m) return null;
    const nej = {};
    for (const v of vestavene()) { const d = vzdal(m, v.m); if (!(d >= (nej[v.znak] ?? 9))) nej[v.znak] = d; }
    for (const [znak, vz] of Object.entries(naucene || {})) for (const b of vz) { const d = vzdal(m, b.map(p => [p[0] / 100, p[1] / 100])) * 0.92; if (!(d >= (nej[znak] ?? 9))) nej[znak] = d; }
    const s = Object.entries(nej).filter(([z]) => !jenCislice || /\d/.test(z)).sort((a, b) => a[1] - b[1]);
    return { znak: s[0][0], d: s[0][1], druhy: s[1][0], rozdil: s[1][1] - s[0][1], mrak: m };
  };

  /** Rozdělí tahy nápisu na znaky zleva doprava (spojí tahy, které se překrývají ve vodorovném směru nebo dotýkají). */
  function znaky(tahy) {
    const S = tahy.map(t => ({ tahy: [t], r: ramec([t]) }));
    // tahy se kříží, nebo konec jednoho leží na druhém (do 0,3 mm)
    const odUseku = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]); };
    const str = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const spojene = (a, b) => {
      for (let i = 1; i < a.length; i++) for (let k = 1; k < b.length; k++) if (str(a[i - 1], a[i], b[k - 1]) * str(a[i - 1], a[i], b[k]) < 0 && str(b[k - 1], b[k], a[i - 1]) * str(b[k - 1], b[k], a[i]) < 0) return true;
      const u = (x, y) => [x[0], x[x.length - 1]].some(p => { for (let k = 1; k < y.length; k++) if (odUseku(p, y[k - 1], y[k]) < 0.3) return true; return false; });
      return u(a, b) || u(b, a);
    };
    const dotyk = (A, B) => A.r[0] - 0.3 < B.r[2] && B.r[0] - 0.3 < A.r[2] && A.tahy.some(a => B.tahy.some(b => spojene(a, b)));
    for (let zm = true; zm;) {
      zm = false;
      for (let a = 0; a < S.length && !zm; a++) for (let b = a + 1; b < S.length; b++) {
        const A = S[a].r, B = S[b].r, pr = min(A[2], B[2]) - max(A[0], B[0]), w = min(A[2] - A[0], B[2] - B[0]);
        if (!(pr > max(0.15, 0.45 * w)) && !dotyk(S[a], S[b])) continue;
        S[a] = { tahy: S[a].tahy.concat(S[b].tahy), r: [min(A[0], B[0]), min(A[1], B[1]), max(A[2], B[2]), max(A[3], B[3])] }; S.splice(b, 1); zm = true; break;
      }
    }
    return S.sort((a, b) => a.r[0] - b.r[0]);
  }
  function precti(tahy, naucene) {
    const R = ramec(tahy), vyska = R[3] - R[1], out = []; let soucet = 0, n = 0;
    if (!(vyska > 0.8)) return null;
    const S = znaky(tahy);
    for (const z of S) {
      const h = z.r[3] - z.r[1], w = z.r[2] - z.r[0];
      if (max(h, w) < 0.38 * vyska) { if (out.length && z.r[3] > R[3] - 0.35 * vyska) out.push({ znak: ',', tahy: z.tahy, d: 0 }); continue; }
      if (w > 2.5 * h) return null;
      const p = N.prectiZnak(z.tahy, naucene, out.length > 0 || S.length < 2); if (!p) continue;
      out.push({ znak: p.znak, tahy: z.tahy, d: p.d, mrak: p.mrak });
      soucet += max(0, min(1, (0.11 - p.d) / 0.07)) * min(1, 0.4 + p.rozdil / 0.025); n++;
    }
    if (!n) return null;
    while (out.length && out[out.length - 1].znak === ',') out.pop();
    let text = out.map(z => z.znak).join('');
    const platne = /^[⌀R]?\d{1,4}(,\d{1,2})?$/.test(text);
    return { text, jistota: soucet / n * (platne ? 1 : 0.35), znaky: out, platne };
  }
  N.prectiCislo = function (tahy, o = {}) {
    tahy = (tahy || []).filter(t => t.length > 1); if (!tahy.length || tahy.length > 60) return null;
    let nej = precti(tahy, o.naucene);
    // svislá kóta: číslo se čte zprava (otočené o 90° proti směru hodin)
    if (o.svisle) { const b = precti(tahy.map(t => t.map(p => [-p[1], p[0]])), o.naucene); if (b && (!nej || b.jistota > nej.jistota)) nej = Object.assign(b, { otoceno: true }); }
    return nej;
  };
  /** Hodnota z textu („⌀12,5“ → {hodnota: 12.5, znacka: '⌀'}). */
  N.hodnotaCisla = t => { const m = /^\s*([⌀ØøR]?)\s*(\d+(?:[.,]\d+)?)\s*$/i.exec(String(t)); return m ? { hodnota: parseFloat(m[2].replace(',', '.')), znacka: m[1].toUpperCase().replace('Ø', '⌀') } : null; };
  const NA_ZNAK = 12;
  /** Přidá vzory z potvrzeného čísla; vrací počet nových vzorů. naucene = {znak: [mrak × 100]} */
  N.naucCislo = function (precteno, spravne, naucene) {
    if (!precteno) return 0;
    const z = precteno.znaky.filter(q => q.znak !== ','), s = [...String(spravne).replace(/[.,\s]/g, '').replace(/[Øø]/g, '⌀')];
    const zs = z.length === s.length + 1 && /[⌀R]/.test(z[0].znak) ? z.slice(1) : z;
    if (zs.length !== s.length) return 0;
    let n = 0;
    zs.forEach((q, i) => { if (!q.mrak || !/[\d⌀R]/.test(s[i])) return; const l = naucene[s[i]] = naucene[s[i]] || []; l.push(q.mrak.map(p => [round(p[0] * 100), round(p[1] * 100)])); if (l.length > NA_ZNAK) l.shift(); n++; });
    return n;
  };
  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
