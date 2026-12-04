/* ============================================================
   sochar/jadro/maska.js – operace s maskou (bez DOM, běží i v node).
   Maska 0..1 na vrchol: 1 = zamaskováno (štětce s tvarem se toho místa nedotknou).
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  function invertuj(sit) { const M = sit.maska; for (let i = 0; i < sit.nV; i++) M[i] = 1 - M[i]; }
  function vycisti(sit) { sit.maska.fill(0, 0, sit.nV); }
  function maNecoZamaskovane(sit) { const M = sit.maska; for (let i = 0; i < sit.nV; i++) if (M[i] > 0.01 && (!sit.vt || sit.vt[i].length)) return true; return false; }

  /** Rozmazání okraje masky (průměr s 1-okolím, Jacobi). */
  function rozmaz(sit, kroku = 2) {
    const M = sit.maska, nb = new Int32Array(4096), nova = new Float32Array(sit.nV);
    for (let k = 0; k < kroku; k++) {
      for (let i = 0; i < sit.nV; i++) {
        const n = sit.sousede(i, nb); let s = M[i];
        for (let q = 0; q < n; q++) s += M[nb[q]];
        nova[i] = s / (n + 1);
      }
      M.set(nova.subarray(0, sit.nV));
    }
  }
  /** Zostření okraje masky (větší kontrast kolem 0,5). */
  function zostri(sit) {
    const M = sit.maska;
    for (let i = 0; i < sit.nV; i++) { const x = Math.max(0, Math.min(1, (M[i] - 0.5) * 2 + 0.5)); M[i] = x * x * (3 - 2 * x); }
  }

  /**
   * Vytáhne zamaskované místo na samostatnou desku (skořepinu) s tloušťkou – brnění, oblečení, šupiny.
   * Deska se přidá do sítě jako další uzavřená část (vnitřní plocha leží na soše, vnější o tloušťku nad ní).
   * Vrátí {sit: nová síť, troj: počet trojúhelníků desky} nebo null, když není co vytáhnout.
   */
  function vytahni(sit, tloustka = 1.5, prah = 0.5) {
    const T = sit.tri, P = sit.poz, N = sit.nor, M = sit.maska;
    const plosky = [];
    for (let t = 0; t < sit.nT; t++) if (M[T[t * 3]] >= prah && M[T[t * 3 + 1]] >= prah && M[T[t * 3 + 2]] >= prah) plosky.push(t);
    if (!plosky.length) return null;
    const mapa = new Map(), vrch = [];
    for (const t of plosky) for (let q = 0; q < 3; q++) { const v = T[t * 3 + q]; if (!mapa.has(v)) { mapa.set(v, vrch.length); vrch.push(v); } }
    const n = vrch.length, n0 = sit.nV;
    // hrany: počet výskytů ve vybraných ploškách (1 = okraj desky)
    const hrany = new Map();
    for (const t of plosky) for (let q = 0; q < 3; q++) {
      const a = T[t * 3 + q], b = T[t * 3 + (q + 1) % 3], k = a < b ? a * n0 + b : b * n0 + a;
      const z = hrany.get(k); if (z) z.c++; else hrany.set(k, { a, b, c: 1 });
    }
    // okraj desky: sousedé po okrajové smyčce a vzdálenost od okraje v řadách vrcholů (zkosení)
    const okraj = new Map();
    for (const z of hrany.values()) if (z.c === 1) {
      if (!okraj.has(z.a)) okraj.set(z.a, []); if (!okraj.has(z.b)) okraj.set(z.b, []);
      okraj.get(z.a).push(z.b); okraj.get(z.b).push(z.a);
    }
    const rada = new Map(); let fronta = [...okraj.keys()]; fronta.forEach(v => rada.set(v, 0));
    const nb = new Int32Array(4096);
    for (let r = 1; r <= 3 && fronta.length; r++) {
      const dalsi = [];
      for (const v of fronta) { const c = sit.sousede(v, nb); for (let q = 0; q < c; q++) { const u = nb[q]; if (mapa.has(u) && !rada.has(u)) { rada.set(u, r); dalsi.push(u); } } }
      fronta = dalsi;
    }
    const ZKOS = [0.3, 0.6, 0.85, 1];
    const poz = new Float32Array((n0 + 2 * n) * 3), tri = Array.from(T.subarray(0, sit.nT * 3));
    poz.set(P.subarray(0, n0 * 3));
    for (let j = 0; j < n; j++) {
      const v = vrch[j], o = v * 3, r = rada.has(v) ? rada.get(v) : 3, h = tloustka * ZKOS[r];
      const vi = (n0 + j) * 3, vo = (n0 + n + j) * 3;
      poz[vi] = P[o]; poz[vi + 1] = P[o + 1]; poz[vi + 2] = P[o + 2];
      poz[vo] = P[o] + N[o] * h; poz[vo + 1] = P[o + 1] + N[o + 1] * h; poz[vo + 2] = P[o + 2] + N[o + 2] * h;
    }
    // vyhlazení schodovitého okraje: okrajové vrcholy obou vrstev k průměru sousedů po smyčce
    for (let it = 0; it < 4; it++) {
      const nove = [];
      for (const [v, sous] of okraj) {
        if (sous.length !== 2) continue;            // rozvětvený okraj nechat
        for (const vrstva of [n0, n0 + n]) {
          const o = (vrstva + mapa.get(v)) * 3, a = (vrstva + mapa.get(sous[0])) * 3, b = (vrstva + mapa.get(sous[1])) * 3;
          nove.push([o, [0, 1, 2].map(q => poz[o + q] * 0.5 + (poz[a + q] + poz[b + q]) * 0.25)]);
        }
      }
      for (const [o, p] of nove) { poz[o] = p[0]; poz[o + 1] = p[1]; poz[o + 2] = p[2]; }
    }
    const vn = v => n0 + mapa.get(v), ve = v => n0 + n + mapa.get(v);
    for (const t of plosky) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
      tri.push(ve(a), ve(b), ve(c));     // vnější plocha – stejná orientace jako socha
      tri.push(vn(a), vn(c), vn(b));     // vnitřní plocha – obrácená
    }
    // boční stěny podél okraje (hrana a→b v pořadí plošky)
    for (const t of plosky) for (let q = 0; q < 3; q++) {
      const a = T[t * 3 + q], b = T[t * 3 + (q + 1) % 3], k = a < b ? a * n0 + b : b * n0 + a;
      if (hrany.get(k).c !== 1) continue;
      tri.push(ve(b), ve(a), vn(a), ve(b), vn(a), vn(b));
    }
    const nova = SCH.Sit.zPoli(poz, new Uint32Array(tri));
    nova.barva.set(sit.barva.subarray(0, n0 * 3));
    for (let j = 0; j < n; j++) for (const posun of [n0, n0 + n]) {
      const v = vrch[j]; for (let q = 0; q < 3; q++) nova.barva[(posun + j) * 3 + q] = sit.barva[v * 3 + q];
    }
    return { sit: nova, troj: plosky.length * 2 + (tri.length / 3 - sit.nT - plosky.length * 2) };
  }

  /* ---------- barva ---------- */
  /** Vyplní barvou celé těleso, nebo jen zamaskované (jenMaska, plynule podle hodnoty masky). Vrátí dotčené vrcholy. */
  function vyplnBarvou(sit, rgb, jenMaska = false) {
    const B = sit.barva, M = sit.maska, dot = [];
    for (let i = 0; i < sit.nV; i++) {
      const w = jenMaska ? M[i] : 1; if (w <= 0) continue;
      for (let q = 0; q < 3; q++) B[i * 3 + q] = Math.round(B[i * 3 + q] + (rgb[q] - B[i * 3 + q]) * w);
      dot.push(i);
    }
    return dot;
  }
  /** Má těleso nějakou barvu (jinou než bílou)? */
  function maBarvu(sit) { const B = sit.barva; for (let i = 0; i < sit.nV * 3; i++) if (B[i] !== 255) return true; return false; }
  /** Barva v bodě zásahu trojúhelníku (barycentricky) → [r, g, b]. */
  function barvaVBode(sit, tri, bod) {
    const T = sit.tri, P = sit.poz, w = [0, 0, 0], q = [0, 0, 0];
    SCH.bodTrojuhelnik(bod, P, T[tri * 3] * 3, T[tri * 3 + 1] * 3, T[tri * 3 + 2] * 3, q, w);
    return [0, 1, 2].map(k => Math.round(sit.barva[T[tri * 3] * 3 + k] * w[0] + sit.barva[T[tri * 3 + 1] * 3 + k] * w[1] + sit.barva[T[tri * 3 + 2] * 3 + k] * w[2]));
  }

  SCH.barva = { vyplnBarvou, maBarvu, barvaVBode };
  SCH.maska = { invertuj, vycisti, rozmaz, zostri, vytahni, maNecoZamaskovane };
})();
