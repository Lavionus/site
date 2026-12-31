/* Patchwork – jádro bez DOM (jde require v node). Délky v mm, osa y dolů, úhly po směru hodin.
   Blok (viz bloky.js) má díly jako konvexní mnohoúhelníky na mřížce n × n, bloky s oblouky mají navíc přesný obrys o. Všechno ostatní se z nich počítá:
   strom(dily)      pořadí šití – rozpad na díly samými rovnými švy přes celý celek; co rovně nejde, je uzel 'vsad',
                    u dílů s oblouky 'oblouk' (šev po kružnici) a 'aplikace' (našití na celý podklad)
   sekce(dily)      části pro šití přes papír a pořadí dílů v nich
   rez(b, s)        jak se díl řeže z látky včetně přídavků
   sestav(pr)       celá deka jako seznam dílů s látkou
   nakup(pr)        řezný plán každé látky na skutečnou šířku, metráž, zadní díl, výplň
   kontrola(pr)     nálezy {uroven: 'chyba'|'varovani'|'info'|'ok', text} */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const KN = uzel ? require('./bloky.js') : window.PATCH_BLOKY, RZ = uzel ? require('./rezani.js') : window.PATCH_REZANI;
  const E = 1e-6, S2 = Math.SQRT2;

  /* ---------- geometrie ---------- */
  const plocha = b => { let s = 0; for (let i = 0; i < b.length; i++) { const p = b[i], q = b[(i + 1) % b.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
  const kladne = b => (plocha(b) < 0 ? b.slice().reverse() : b);
  const obal = P => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of P) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
  const teziste = b => { let s = 0, x = 0, y = 0; for (let i = 0; i < b.length; i++) { const p = b[i], q = b[(i + 1) % b.length], k = p[0] * q[1] - q[0] * p[1]; s += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k; } return [x / (3 * s), y / (3 * s)]; };
  const delka = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  /** Část konvexního mnohoúhelníku, kde nx·x + ny·y ≤ c. */
  function orez(b, nx, ny, c) {
    const R = [];
    for (let i = 0; i < b.length; i++) {
      const p = b[i], q = b[(i + 1) % b.length], dp = nx * p[0] + ny * p[1] - c, dq = nx * q[0] + ny * q[1] - c;
      if (dp <= E) R.push(p);
      if ((dp < -E && dq > E) || (dp > E && dq < -E)) { const t = dp / (dp - dq); R.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return R;
  }
  function prunik(a, b) { const B = kladne(b); let R = a; for (let i = 0; i < B.length && R.length > 2; i++) { const p = B[i], q = B[(i + 1) % B.length], l = delka(p, q); if (l < E) continue; const nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; R = orez(R, nx, ny, nx * p[0] + ny * p[1]); } return R.length > 2 ? Math.abs(plocha(R)) : 0; }
  function konvexni(b) { const B = kladne(b); for (let i = 0; i < B.length; i++) { const p = B[i], q = B[(i + 1) % B.length], r = B[(i + 2) % B.length]; if ((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) < -E) return false; } return true; }
  /** Vyhodí body ležící na hraně a zdvojené body. */
  function ocisti(b) {
    let R = b.filter((p, i) => delka(p, b[(i + 1) % b.length]) > 1e-5), zmena = true;
    while (zmena && R.length > 3) { zmena = false; for (let i = 0; i < R.length; i++) { const p = R[(i + R.length - 1) % R.length], q = R[i], r = R[(i + 1) % R.length]; if (Math.abs((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])) < 1e-6 * (1 + delka(p, r))) { R = R.filter((_, j) => j !== i); zmena = true; break; } } }
    return R;
  }
  const naMm = (b, k) => b.map(([x, y]) => [x * k, y * k]);
  const otocBody = (b, n, k) => { let R = b; for (let i = 0; i < ((k % 4) + 4) % 4; i++) R = R.map(([x, y]) => [n - y, x]); return R; };
  const otocO = (b, u) => { const c = Math.cos(u), s = Math.sin(u); return b.map(([x, y]) => [x * c - y * s, x * s + y * c]); };
  const kNule = b => { const o = obal(b); return b.map(([x, y]) => [x - o[0], y - o[1]]); };

  /* ---------- pokrytí ---------- */
  /** Pokrývají díly čtverec n × n beze zbytku a bez překryvu? */
  function pokryti(B) {
    if (B.dily.some(d => d.o)) return pokrytiObl(B);
    const D = B.dily.map(d => d.b), n = B.n; let sum = 0, pres = 0, ven = 0, vyd = 0;
    D.forEach((b, i) => { sum += Math.abs(plocha(b)); const o = obal(b); if (o[0] < -E || o[1] < -E || o[2] > n + E || o[3] > n + E) ven++; if (!konvexni(b)) vyd++; for (let j = 0; j < i; j++) { const q = obal(D[j]); if (q[2] > o[0] + E && q[0] < o[2] - E && q[3] > o[1] + E && q[1] < o[3] - E) pres += prunik(b, D[j]); } });
    const c = n * n; return { ok: Math.abs(sum - c) < 1e-6 * c && pres < 1e-6 * c && !ven && !vyd, chybi: c - sum, prekryv: pres, venku: ven, vydute: vyd };
  }

  /** Totéž pro díly s oblouky: součet kladně orientovaných ploch musí dát čtverec a každá hrana uvnitř musí mít opačnou hranu souseda.
      Když se hrany vyruší, pokrývá součet dílů každý bod stejněkrát, a protože plocha vyjde na čtverec, je to právě jednou. */
  function pokrytiObl(B) {
    const n = B.n, V = new Map(), H = new Map(), k = p => Math.round(p[0] * 1e6) + ',' + Math.round(p[1] * 1e6), bod = p => { const q = k(p); if (!V.has(q)) V.set(q, p); return q; }; let sum = 0, ven = 0, zap = 0;
    for (const d of B.dily) { const s = plocha(d.b); if (s < E) zap++; sum += s; for (const p of d.b) { bod(p); if (p[0] < -E || p[1] < -E || p[0] > n + E || p[1] > n + E) ven++; } }
    const P = [...V.values()], naKraji = (a, b) => [0, 1].some(i => [0, n].some(v => Math.abs(a[i] - v) < 1e-6 && Math.abs(b[i] - v) < 1e-6));
    for (const d of B.dily) for (let i = 0; i < d.b.length; i++) {
      const a = d.b[i], b = d.b[(i + 1) % d.b.length], l = delka(a, b); if (l < 1e-6) continue; const U = l < n / 12 ? [] : P.map(p => [((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l, Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l, p]).filter(q => q[1] < 1e-6 && q[0] > 1e-6 && q[0] < l - 1e-6).sort((x, y) => x[0] - y[0]).map(q => q[2]), R = [a, ...U, b];
      for (let j = 1; j < R.length; j++) { const p = k(R[j - 1]), q = k(R[j]); if (p === q) continue; const op = q + '|' + p; if (H.get(op)) H.set(op, H.get(op) - 1); else H.set(p + '|' + q, (H.get(p + '|' + q) || 0) + 1); }
    }
    let zbyva = 0; for (const [h, m] of H) if (m) { const [p, q] = h.split('|').map(x => V.get(x)); if (!naKraji(p, q)) zbyva += m * delka(p, q); }
    const c = n * n; return { ok: Math.abs(sum - c) < 1e-6 * c && !ven && !zap && zbyva < 1e-6, chybi: c - sum, prekryv: zbyva, venku: ven, vydute: 0 };
  }
  /** Přesný obrys dílu v mm, oblouky po jemných krocích; k = mm na dílek mřížky. Podklad je celý čtverec. */
  const obrysMm = (B, d, k, krok = 2) => (d.podklad ? naMm([[0, 0], [B.n, 0], [B.n, B.n], [0, B.n]], k) : d.o ? naMm(KN.zOblouku(d.o, krok), k) : naMm(d.b, k));
  /** Značky pro sešpendlení na obloucích: [{p: bod na švu, n: směr ven}] v mm. Obě strany švu mají značky v týchž místech. */
  function znacky(d, k) {
    if (!d.o || d.podklad) return []; const R = [], O = d.o, da = (A, u, v) => { const z = Math.sign(v), p = [A.c[0] + A.r * Math.cos(u), A.c[1] + A.r * Math.sin(u)]; R.push({ p: [p[0] * k, p[1] * k], n: [z * Math.cos(u), z * Math.sin(u)] }); };
    O.forEach((p, i) => { if (!p[2]) return; const q = O[(i + 1) % O.length], A = KN.oblouk(p, q, p[2]), dl = Math.abs(A.u) * A.r * k; for (const f of dl > 60 ? [0.25, 0.5, 0.75] : dl > 12 ? [0.5] : []) da(A, A.u0 + A.u * f, p[2]); const w = q[2] ? KN.oblouk(q, O[(i + 2) % O.length], q[2]) : null; if (w && Math.abs(w.r - A.r) < 1e-6 && delka(w.c, A.c) < 1e-6 && Math.sign(q[2]) === Math.sign(p[2])) da(A, A.u0 + A.u, p[2]); });
    return R;
  }

  /* ---------- pořadí šití ---------- */
  const cara = (p, q) => { const l = delka(p, q); let nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; if (nx < -E || (Math.abs(nx) < E && ny < 0)) { nx = -nx; ny = -ny; } return [nx, ny, nx * p[0] + ny * p[1]]; };
  /** Přímky, které jdou podél hran dílů a žádný díl neprotnou, seskupené podle směru: [{nx, ny, c: […]}]. */
  function delici(D, I) {
    const V = new Map();
    for (const i of I) { const b = D[i].o ? D[i].o : D[i].b; for (let k = 0; k < b.length; k++) { if (D[i].o && (b[k][2] || delka(b[k], b[(k + 1) % b.length]) < 1e-6)) continue; const c = cara(b[k], b[(k + 1) % b.length]); V.set(c.map(v => Math.round(v * 1e5)).join(), c); } }
    const G = new Map();
    for (const [nx, ny, c] of V.values()) {
      let pod = 0, nad = 0, ok = true;
      for (const i of I) { let a = Infinity, z = -Infinity; for (const p of D[i].b) { const d = nx * p[0] + ny * p[1] - c; if (d < a) a = d; if (d > z) z = d; } if (z < 1e-5) pod++; else if (a > -1e-5) nad++; else { ok = false; break; } }
      if (!ok || !pod || !nad) continue;
      const k = Math.round(nx * 1e4) + ',' + Math.round(ny * 1e4), g = G.get(k) || { nx, ny, c: [] }; if (!g.c.some(v => Math.abs(v - c) < 1e-5)) g.c.push(c); G.set(k, g);
    }
    for (const g of G.values()) g.c.sort((a, b) => a - b);
    return [...G.values()];
  }
  const strany = (D, I, g, C) => { const R = C.map(() => []).concat([[]]); for (const i of I) { const t = teziste(D[i].b), v = g.nx * t[0] + g.ny * t[1]; let k = 0; while (k < C.length && v > C[k]) k++; R[k].push(i); } return R; };
  const kod = v => (Math.round(v * 1000) + 0);
  /** Klíč celku nezávislý na poloze a otočení po 90° (tvar + role). */
  function klicCelku(D, I, role) {
    let nej = null;
    for (let k = 0; k < 4; k++) {
      const P = I.map(i => ({ r: role(i), b: otocBody(D[i].b, 0, k) })), o = obal(P.flatMap(p => p.b));
      const t = P.map(p => { const B = kladne(p.b).map(q => kod(q[0] - o[0]) + ':' + kod(q[1] - o[1])); let m = 0; for (let j = 1; j < B.length; j++) if (B[j] < B[m]) m = j; return p.r + '@' + B.slice(m).concat(B.slice(0, m)).join(' '); }).sort().join('|');
      if (nej === null || t < nej) nej = t;
    }
    return nej;
  }
  const VOD = g => Math.abs(g.nx) < E, SVI = g => Math.abs(g.ny) < E;
  /** Strom šití: {typ: 'dil', i} | {typ: 'spoj', deti, nx, ny, c} | {typ: 'vsad', I, body}. */
  function strom(D, I) {
    I = I || D.map((_, i) => i); if (I.length === 1) return { typ: 'dil', i: I[0], I };
    const obl = I.some(i => D[i].o); if (obl) { const u = stromObl(D, I); if (u) return u; }
    const G = delici(D, I); if (!G.length) return { typ: 'vsad', I, body: obl ? [] : bodyVsazeni(D, I) };
    const role = i => D[i].r; let vyb = null;
    // když jde celek rozpůlit na dvě stejné poloviny, je to nejsnazší cesta (čtyři stejné čtvrtiny)
    for (const g of G) { if (!VOD(g) && !SVI(g)) continue; const o = obal(I.flatMap(i => D[i].b)), m = (g.nx * (o[0] + o[2]) + g.ny * (o[1] + o[3])) / 2; if (!g.c.some(c => Math.abs(c - m) < 1e-5)) continue; const [a, b] = strany(D, I, g, [m]); if (klicCelku(D, a, role) === klicCelku(D, b, role)) { if (!vyb || VOD(g)) vyb = { g, C: [m] }; } }
    if (!vyb && obl) { let m = -1; for (const g of G) for (const c of g.c) { const [a, b] = strany(D, I, g, [c]), v = Math.min(a.length, b.length); if (v > m) { m = v; vyb = { g, C: [c] }; } } }   // klíny po polovinách
    if (!vyb) { const g = G.slice().sort((a, b) => b.c.length - a.c.length || VOD(b) - VOD(a) || SVI(b) - SVI(a))[0]; vyb = { g, C: g.c }; }
    return { typ: 'spoj', I, nx: vyb.g.nx, ny: vyb.g.ny, c: vyb.C, deti: strany(D, I, vyb.g, vyb.C).map(J => strom(D, J)) };
  }
  /** Celek s oblouky: našití na podklad, nebo šev po kružnici, která celek dělí na vnitřek a vnějšek. Přednost má rovný šev, když nějaký je. */
  function stromObl(D, I) {
    const pod = I.find(i => D[i].podklad); if (pod !== undefined) {
      const Z = I.filter(i => i !== pod), str = Z.filter(i => D[i].o.every(p => p[2]) && D[i].o.length > 2), ost = Z.filter(i => !str.includes(i)); return { typ: 'aplikace', I, podklad: pod, deti: [pod, ...(ost.length ? [ost] : []), ...str].map(x => (Array.isArray(x) ? strom(D, x) : { typ: 'dil', i: x, I: [x] })) };
    }
    if (delici(D, I).length) return null; const K = new Map();
    for (const i of I) if (D[i].o) D[i].o.forEach((p, j) => { if (p[2]) { const A = KN.oblouk(p, D[i].o[(j + 1) % D[i].o.length], p[2]); K.set([...A.c, A.r].map(v => Math.round(v * 1e5)).join(), A); } });
    for (const A of [...K.values()].sort((a, b) => b.r - a.r)) {
      const uv = [], ven = []; let ok = true;
      for (const i of I) { let a = Infinity, z = -Infinity; for (const p of D[i].b) { const d = delka(p, A.c) - A.r; if (d < a) a = d; if (d > z) z = d; } if (z < 1e-5) uv.push(i); else if (a > -1e-5) ven.push(i); else { // díl, jehož tětiva leží uvnitř kružnice, ale jehož oblouk je na ní
        ok = false; break; } }
      if (ok && uv.length && ven.length) return { typ: 'oblouk', I, c: A.c, r: A.r, deti: [strom(D, uv), strom(D, ven)] };
    }
    return null;
  }
  const maOblouk = u => u.typ === 'oblouk' || u.typ === 'aplikace' || (u.deti || []).some(maOblouk);
  /** Vnitřní body, kde se potkávají aspoň tři švy a žádný jimi neprochází rovně – tam šev končí. */
  function bodyVsazeni(D, I) {
    const o = obal(I.flatMap(i => D[i].b)), V = new Map();
    for (const i of I) for (const p of D[i].b) V.set(kod(p[0]) + ',' + kod(p[1]), p);
    const R = [];
    for (const p of V.values()) {
      if (p[0] < o[0] + E || p[1] < o[1] + E || p[0] > o[2] - E || p[1] > o[3] - E) continue;
      const U = []; let uvnitr = false;
      for (const i of I) { const b = D[i].b; for (let k = 0; k < b.length; k++) { const a = b[k], c = b[(k + 1) % b.length], l = delka(a, c), d1 = delka(a, p), d2 = delka(c, p); if (d1 < 1e-5) U.push(Math.atan2(c[1] - p[1], c[0] - p[0])); else if (d2 < 1e-5) U.push(Math.atan2(a[1] - p[1], a[0] - p[0])); else if (Math.abs(d1 + d2 - l) < 1e-7) uvnitr = true; } }
      if (uvnitr) continue;
      const J = U.filter((u, i) => U.findIndex(v => Math.abs(Math.sin((u - v) / 2)) < 1e-4) === i);
      if (J.length > 2 && !J.some(u => J.some(v => Math.abs(Math.cos((u - v) / 2)) < 1e-4))) R.push(p);
    }
    return R;
  }
  /** Kroky šití od nejmenších celků: [{klic, pocet, uzel, vsad, w, h}] (w, h v jednotkách mřížky). Stejný celek (i pootočený) se šije stejně. */
  function kroky(D) {
    const S = strom(D), M = new Map(), K = [], role = i => D[i].r;
    const jdi = u => {
      if (u.typ === 'dil') { u.klic = 'd' + klicCelku(D, [u.i], role); return; }
      u.klic = klicCelku(D, u.I, role); if (M.has(u.klic)) return;
      const k = { klic: u.klic, pocet: 0, uzel: u, vsad: u.typ === 'vsad' }, o = obal(u.I.flatMap(i => D[i].b)); u.w = k.w = o[2] - o[0]; u.h = k.h = o[3] - o[1]; M.set(u.klic, k);
      (u.deti || []).forEach(jdi); K.push(k);
    };
    jdi(S); if (K.length) K[K.length - 1].pocet = 1;
    for (let i = K.length - 1; i >= 0; i--) for (const d of K[i].uzel.deti || []) if (M.has(d.klic)) M.get(d.klic).pocet += K[i].pocet;
    return K;
  }
  /** Bod dílu nejdál od okraje a jeho vzdálenost {t, r}; funguje i pro vyduté tvary. */
  function vnitrniBod(b) {
    const o = obal(b), uv = p => { let r = false; for (let i = 0, j = b.length - 1; i < b.length; j = i++) { const a = b[i], c = b[j]; if ((a[1] > p[1]) !== (c[1] > p[1]) && p[0] < (c[0] - a[0]) * (p[1] - a[1]) / (c[1] - a[1]) + a[0]) r = !r; } return r; };
    const kOkraji = p => { let m = Infinity; for (let i = 0; i < b.length; i++) { const a = b[i], c = b[(i + 1) % b.length], dx = c[0] - a[0], dy = c[1] - a[1], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0; m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)); } return m; };
    let nej = { t: teziste(b), r: -1 }, x0 = o[0], y0 = o[1], w = o[2] - o[0], h = o[3] - o[1]; for (let k = 0; k < 3; k++) { for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) { const p = [x0 + w * i / 14, y0 + h * j / 14]; if (!uv(p)) continue; const r = kOkraji(p); if (r > nej.r + 1e-9) nej = { t: p, r }; } w /= 5; h /= 5; x0 = nej.t[0] - w / 2; y0 = nej.t[1] - h / 2; } if (nej.r < 0) nej.r = 0; return nej;
  }
  const maVsazeni = u => u.typ === 'vsad' || (u.deti || []).some(maVsazeni);

  /* ---------- šití přes papír ---------- */
  /** Odebírá díly, které jdou od zbytku oddělit rovným švem. {jadro: co zbylo, dalsi: [i…] v pořadí přišívání}. */
  function odber(D, I) {
    let Z = I.slice(); const R = [];
    while (Z.length > 1) {
      let nej = null;
      for (const i of Z) {
        const b = kladne(D[i].b), s = Math.abs(plocha(b)); if (nej && s >= nej.s - E) continue;
        for (let k = 0; k < b.length; k++) { const [nx, ny, c] = cara(b[k], b[(k + 1) % b.length]), t = teziste(b), z = Math.sign(nx * t[0] + ny * t[1] - c); if (Z.every(j => j === i || D[j].b.every(p => (nx * p[0] + ny * p[1] - c) * z < 1e-5))) { nej = { i, s }; break; } }
      }
      if (!nej) break;
      R.unshift(nej.i); Z = Z.filter(j => j !== nej.i);
    }
    return { jadro: Z, dalsi: R };
  }
  /** Rozdělí blok na co nejméně částí šitelných přes papír, v pořadí šití: [{poradi: [i…], jadro?: [i…]}], nebo null (vsazované švy).
      jadro = napřed sešitý celek, který se na papír položí jako první díl. meze = [šířka, výška] listu v jednotkách mřížky, pak se počítají listy. */
  function sekce(D, I, meze) {
    if (D.some(d => d.o)) return null;
    const listu = q => { if (!meze) return 1; const o = obal(q.poradi.concat(q.jadro || []).flatMap(i => D[i].b)), w = o[2] - o[0], h = o[3] - o[1], f = (a, b) => Math.ceil(a / meze[0] - 1e-9) * Math.ceil(b / meze[1] - 1e-9); return 0.35 + Math.min(f(w, h), f(h, w)); };
    const pam = new Map(), cena = v => v.reduce((a, q) => a + listu(q) + (q.jadro ? 0.5 : 0), 0);
    const res = J => {
      const k = J.join(); if (pam.has(k)) return pam.get(k);
      const o = odber(D, J); let v = o.jadro.length === 1 ? [{ poradi: o.jadro.concat(o.dalsi) }] : null;
      if (!v || (meze && J.length < 60 && listu(v[0]) > 1.4)) {
        for (const g of delici(D, J)) for (const c of (J.length > 24 ? [g.c[g.c.length >> 1]] : g.c)) { const [a, b] = strany(D, J, g, [c]), x = res(a); if (!x || (v && cena(x) + (meze ? 1.35 : 1) >= cena(v))) continue; const y = res(b); if (y && (!v || cena(x) + cena(y) < cena(v))) v = x.concat(y); }
        if (o.dalsi.length) { const x = res(o.jadro); if (x && (!v || cena(x) + 1.5 < cena(v))) v = x.concat([{ poradi: o.dalsi, jadro: o.jadro }]); }
      }
      pam.set(k, v); return v;
    };
    return res(I || D.map((_, i) => i));
  }

  /* ---------- řezání dílu ---------- */
  /** Obrys s přídavkem s na všech stranách; ostré špičky jsou seříznuté kolmo na osu, přídavek kolem hotového dílu ale zůstává celý. */
  function sPridavkem(b, s, bezSpicek) {
    const B = kladne(ocisti(b)), n = B.length, H = B.map((p, i) => { const q = B[(i + 1) % n], l = delka(p, q), nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; return [nx, ny, nx * p[0] + ny * p[1] + s]; });
    let R = B.map((_, i) => { const a = H[(i + n - 1) % n], c = H[i], d = a[0] * c[1] - a[1] * c[0]; return [(a[2] * c[1] - a[1] * c[2]) / d, (a[0] * c[2] - a[2] * c[0]) / d]; });
    if (bezSpicek) B.forEach((p, i) => {
      const a = B[(i + n - 1) % n], c = B[(i + 1) % n], u = [(p[0] - a[0]) / delka(a, p), (p[1] - a[1]) / delka(a, p)], v = [(p[0] - c[0]) / delka(c, p), (p[1] - c[1]) / delka(c, p)];
      let x = u[0] + v[0], y = u[1] + v[1]; const l = Math.hypot(x, y); if (l < 1.45 || u[1] * v[0] - u[0] * v[1] < 0) return; x /= l; y /= l;   // l = 2·cos(polovina úhlu) > 1,45 ⇔ úhel pod 87°
      R = orez(R, x, y, x * p[0] + y * p[1] + 1.25 * s);
    });
    return ocisti(R);
  }
  const rovne = (a, b, e = 1e-4) => Math.abs(a - b) < e;
  /** Jak díl nařezat. b = hotový tvar v mm, s = přídavek.
      {druh: 'obd', a, b} · {druh: 'hst', s} čtverec na 2 trojúhelníky · {druh: 'qst', s} čtverec na 4 · {druh: 'roh', a, b, odrez, ktere: [rohy 0–3 od levého horního po směru hodin, delší strana vodorovně]} obdélník se stejně seříznutými rohy · {druh: 'sab', b, nit} podle šablony */
  function rez(b0, s) {
    const b = kladne(ocisti(b0)), n = b.length, L = b.map((p, i) => delka(p, b[(i + 1) % n])), osa = i => { const p = b[i], q = b[(i + 1) % n]; return Math.abs(p[0] - q[0]) < 1e-4 || Math.abs(p[1] - q[1]) < 1e-4; };
    const kolmo = i => { const p = b[(i + n - 1) % n], q = b[i], r = b[(i + 1) % n]; return Math.abs((q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1])) < 1e-6 * L[i] * L[(i + n - 1) % n] + 1e-9; };
    if (n === 4 && [0, 1, 2, 3].every(kolmo)) { const [x, y] = [L[0], L[1]].sort((p, q) => q - p); return { druh: 'obd', a: x + 2 * s, b: y + 2 * s, key: 'o' + kod(x) + ',' + kod(y) }; }
    if (n === 3) { const k = [0, 1, 2].find(kolmo); if (k !== undefined && rovne(L[k], L[(k + 2) % 3], 1e-3)) { const od = L[k], pr = L[(k + 1) % 3]; return osa((k + 1) % 3) ? { druh: 'qst', s: pr + (2 + 2 * S2) * s, hotovo: pr, key: 'q' + kod(pr) } : { druh: 'hst', s: od + (2 + S2) * s, hotovo: od, key: 'h' + kod(od) }; } }
    if (n >= 5 && n <= 8) {
      const o = obal(b), W = o[2] - o[0], H = o[3] - o[1], R = [[o[0], o[1]], [o[2], o[1]], [o[2], o[3]], [o[0], o[3]]], rohy = []; let ok = true;
      for (let i = 0; i < n && ok; i++) { if (osa(i)) continue; const p = b[i], q = b[(i + 1) % n], dx = Math.abs(p[0] - q[0]), dy = Math.abs(p[1] - q[1]); const r = R.findIndex(c => (rovne(c[0], p[0]) && rovne(c[1], q[1])) || (rovne(c[0], q[0]) && rovne(c[1], p[1]))); if (r < 0 || !rovne(dx, dy) || dx > Math.min(W, H) / 2 + 1e-4) ok = false; else rohy.push({ i: r, l: dx }); }
      if (ok && rohy.length && rohy.every(q => rovne(q.l, rohy[0].l, 1e-3))) { let nej = null; for (let k = 0; k < 4; k++) { const t = (k % 2 ? [H, W] : [W, H]).map(kod).join() + ';' + rohy.map(q => ((q.i + k) % 4) + ':' + kod(q.l)).sort().join(); if (nej === null || t < nej) nej = t; } return { druh: 'roh', a: Math.max(W, H) + 2 * s, b: Math.min(W, H) + 2 * s, odrez: rohy[0].l + (2 - S2) * s, rohu: rohy.length, ktere: rohy.map(q => (q.i + (W < H - 1e-6 ? 1 : 0)) % 4), key: 'r' + nej }; }
    }
    const t = b.map((_, i) => { const r = []; for (let j = 0; j < n; j++) { const k = (i + j) % n, p = b[(k + n - 1) % n], q = b[k], w = b[(k + 1) % n]; r.push(kod(L[k]) + '^' + Math.round(Math.atan2((q[0] - p[0]) * (w[1] - q[1]) - (q[1] - p[1]) * (w[0] - q[0]), (q[0] - p[0]) * (w[0] - q[0]) + (q[1] - p[1]) * (w[1] - q[1])) * 1000)); } return r.join(' '); }).sort()[0];
    const u = smerNite(b); return { druh: 'sab', b: sPridavkem(b, s, true), hotovo: b, nit: u, uhly: podleNite(u), key: 's' + t };
  }

  /** Směr nitě na dílu jako úhel v rovině bloku. Stejný směr má šipka na šabloně i řezný plán, jinak by si odporovaly a látka by nemusela stačit.
      Přednost má nejdelší rovná hrana, která má naproti rovnoběžnou (pruh, kosočtverec), pak pravý roh a nakonec osa tvaru (klíny). b = obrys, případně s vyboulením hran. */
  function smerNite(b, jemny) {
    const n = b.length, H = []; for (let i = 0; i < n; i++) { const p = b[i], q = b[(i + 1) % n], l = delka(p, q); if (!p[2] && l > 1e-6) H.push({ i, l, u: Math.atan2(q[1] - p[1], q[0] - p[0]) }); }
    H.sort((x, y) => y.l - x.l || x.i - y.i); const uhel = (x, y) => Math.abs(Math.sin(x.u - y.u)), cisty = u => { let v = u; while (v < -1e-9) v += Math.PI; while (v >= Math.PI - 1e-9) v -= Math.PI; return v; };   // nezaokrouhlovat: hrana musí po natočení ležet přesně vodorovně
    if (H.length > 1 && H.slice(1).some(h => uhel(h, H[0]) < 1e-5)) return cisty(H[0].u); for (const h of H) if (H.some(g => (g.i === (h.i + 1) % n || h.i === (g.i + 1) % n) && uhel(g, h) > 1 - 1e-9)) return cisty(h.u);
    const P = kladne(jemny || b.map(p => [p[0], p[1]])), t = teziste(P); let xx = 0, yy = 0, xy = 0; for (let i = 0; i < P.length; i++) { const x1 = P[i][0] - t[0], y1 = P[i][1] - t[1], q = P[(i + 1) % P.length], x2 = q[0] - t[0], y2 = q[1] - t[1], k = x1 * y2 - x2 * y1; xx += k * (x1 * x1 + x1 * x2 + x2 * x2) / 12; yy += k * (y1 * y1 + y1 * y2 + y2 * y2) / 12; xy += k * (x1 * y2 + 2 * x1 * y1 + 2 * x2 * y2 + x2 * y1) / 24; }
    return Math.hypot(xx - yy, 2 * xy) < 1e-4 * (xx + yy) ? cisty(Math.PI / 2) : cisty(Math.atan2(2 * xy, xx - yy) / 2);
  }
  /** Natočení dílu na látce, při kterých jde jeho nit po délce nebo napříč látkou. */
  const podleNite = u => [-u, Math.PI / 2 - u];

  /** Řez dílu bloku i s oblouky; k = mm na dílek mřížky. */
  function rezDilu(B, d, k, s) {
    if (!d.o) return rez(naMm(d.b, k), s); if (d.podklad) return rez(obrysMm(B, d, k), s);
    const hot = obrysMm(B, d, k), n = d.o.length, P = d.o, t = P.map((_, i) => { const r = []; for (let j = 0; j < n; j++) { const a = P[(i + j + n - 1) % n], p = P[(i + j) % n], q = P[(i + j + 1) % n]; r.push(kod(delka(p, q) * k) + '^' + Math.round(p[2] * 1e4) + '^' + (n > 2 ? Math.round(Math.atan2((p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0]), (p[0] - a[0]) * (q[0] - p[0]) + (p[1] - a[1]) * (q[1] - p[1])) * 1000) : 0)); } return r.join(' '); }).sort()[0];
    return { druh: 'sab', b: sPridavkem(hot, s, true), hotovo: hot, oblouk: true, nit: smerNite(d.o, hot), uhly: podleNite(smerNite(d.o, hot)), key: 'b' + t };
  }

  /* ---------- rozložení na látku ---------- */
  const naVysce = (b, y) => { let a = Infinity, z = -Infinity; for (let i = 0; i < b.length; i++) { const p = b[i], q = b[(i + 1) % b.length]; if ((p[1] - y) * (q[1] - y) <= 1e-9) { if (Math.abs(p[1] - q[1]) < 1e-9) { a = Math.min(a, p[0], q[0]); z = Math.max(z, p[0], q[0]); } else { const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); a = Math.min(a, x); z = Math.max(z, x); } } } return [a, z]; };
  /** O kolik musí být B vpravo od A, aby se nepřekrývaly (oba stojí na y = 0). */
  function krok(A, B) { let d = -Infinity; for (const y of A.concat(B).map(p => p[1])) { const a = naVysce(A, y), b = naVysce(B, y); if (a[0] === Infinity || b[0] === Infinity) continue; d = Math.max(d, a[1] - b[0]); } return d; }
  /** Nejúspornější skládání stejných šablon do pruhu šířky W: {h, tvary: [A, B], x: poloha k-tého dílu, naPruh}. */
  function vPruhu(b, W, pocet, maxH, o = {}) {
    let nej = null; const n = o.uhly ? o.uhly.length : b.length;
    for (let i = 0; i < n; i++) {
      const p = b[i], q = b[(i + 1) % b.length], A = kNule(otocO(b, o.uhly ? o.uhly[i] : -Math.atan2(q[1] - p[1], q[0] - p[0]))), h = obal(A)[3]; if (maxH && h > maxH + E) continue;
      const B = kNule(A.map(([x, y]) => [-x, -y])); if (W === Infinity) { const s = obal(A)[2]; if (!nej || s * h < nej.cena - E) nej = { h, tvary: [A, B], sirka: s, cena: s * h }; continue; }
      for (const T of o.obrat === false ? [[A, A]] : [[A, A], [A, B]]) {
        const d1 = krok(T[0], T[1]), d2 = Math.max(krok(T[1], T[0]), krok(T[0], T[0]) - d1, krok(T[1], T[1]) - d1),   // vyduté díly se mohou potkat i ob jeden
          x = k => (k >> 1) * (d1 + d2) + (k % 2 ? d1 : 0), sir = k => { let m = 0; for (let j = Math.max(0, k - 2); j < k; j++) m = Math.max(m, x(j) + obal(T[j % 2])[2]); return m; };
        let k = 0; while (k < 100000 && sir(k + 1) <= W + E) k++; if (!k) continue;
        const cena = Math.ceil(pocet / k) * h; if (!nej || cena < nej.cena - E || (cena < nej.cena + E && sir(Math.min(k, pocet)) < nej.sirka - E)) nej = { h, tvary: T, x, sir, naPruh: k, cena, sirka: sir(Math.min(k, pocet)) };
      }
    }
    return nej;
  }
  /** Rozloží položky jedné látky. o = {w: využitelná šířka, list: výška kusu (čtvrtka) nebo 0 = metráž}.
      položky: {id, n, a, b, pevne?} obdélníky (a = delší), {id, n, sab: mnohoúhelník}, {id, h, celkem, spoj} nekonečný pruh, {id, panel: [w, h], n}.
      Výsledek {pruhy: [{list, x, y, w, h, kusy: [{id, x, y, w, h, b?}]}], vyska, listu, nevejde: [id], pasy: {id: počet}} */
  function rozlozLatku(polozky, o) {
    const W = o.w, listy = [], pruhy = [], nevejde = [], pasy = {};
    const novyList = () => { const k = { list: listy.length, x: 0, y: 0, w: W, h: o.list || Infinity, uz: 0 }; listy.push(k); return k; };
    const koutky = [];   // volné zbytky vedle vysokých pruhů
    let zive = [];       // pruhy, kam se ještě něco vejde; plné se z nich vyřazují, jinak by velká deka trvala neúnosně dlouho
    const novyPruh = (h, wMin) => {
      const Z = koutky.filter(k => k.w >= wMin - E && k.h - k.uz >= h - E).sort((a, b) => a.w * (a.h - a.uz) - b.w * (b.h - b.uz)); let k = Z[0];
      if (!k) { if (wMin > W + E || h > (o.list || Infinity) + E) return null; k = listy.find(l => l.h - l.uz >= h - E) || novyList(); }
      const p = { list: k.list, x: k.x, y: k.y + k.uz, w: k.w, h, plno: 0, kusy: [] }; k.uz += h; pruhy.push(p); zive.push(p); return p;
    };
    const dej = (p, k, w) => { p.kusy.push(Object.assign({ x: p.x + p.plno, y: p.y }, k)); p.plno += w; };
    const P = [];
    for (const q of polozky) {
      if (q.celkem) { P.push(Object.assign({ v: q.h }, q)); continue; }
      if (q.panel) { P.push(Object.assign({ v: q.panel[1] }, q)); continue; }
      if (q.sab) { const s = vPruhu(q.sab, W, q.n, o.list, q); if (!s) { nevejde.push(q.id); continue; } P.push(Object.assign({ v: s.h }, q, { s })); continue; }
      let w = q.a, h = q.b; if (q.wh) [w, h] = q.wh; else if (q.pevne) { w = q.b; h = q.a; } else if (w > W + E) { w = q.b; h = q.a; }
      if (w > W + E || (o.list && h > o.list + E)) { nevejde.push(q.id); continue; }
      P.push(Object.assign({ v: h, w }, q));
    }
    P.sort((a, b) => (b.panel ? 1 : 0) - (a.panel ? 1 : 0) || b.v - a.v || (b.w || 0) - (a.w || 0));
    const nejuz = Math.min(...P.map(q => (q.w == null ? Infinity : q.w)));
    for (const q of P) {
      if (q.celkem) { // pruhy přes celou šířku, sešité za sebou; každý spoj sebere q.spoj
        if (W - q.spoj < 20) { nevejde.push(q.id); continue; }   // spoje by sebraly celou délku pruhu
        let zb = q.celkem, k = 0; while (zb > E) { const p = novyPruh(q.h, W); if (!p) { nevejde.push(q.id); break; } const cisty = k ? W - q.spoj : W, u = Math.min(W, zb + (k ? q.spoj : 0)); dej(p, { id: q.id, w: u, h: q.h }, u); zb -= cisty; k++; } pasy[q.id] = k; continue;
      }
      if (q.panel) { for (let i = 0; i < q.n; i++) { const p = novyPruh(q.panel[1], q.panel[0]); if (!p) { nevejde.push(q.id); break; } dej(p, { id: q.id, w: q.panel[0], h: q.panel[1] }, q.panel[0]); } continue; }
      if (q.sab) {
        let zb = q.n; while (zb > 0) { const p = novyPruh(q.s.h, q.s.sir(1)); if (!p) { nevejde.push(q.id); break; } let k = 0; while (k < zb && q.s.sir(k + 1) <= p.w + E) k++; for (let j = 0; j < k; j++) p.kusy.push({ id: q.id, x: p.x + q.s.x(j), y: p.y, w: obal(q.s.tvary[j % 2])[2], h: q.s.h, b: q.s.tvary[j % 2].map(([x, y]) => [x + p.x + q.s.x(j), y + p.y]) }); p.plno = q.s.sir(k); p.zavreny = false; zb -= k; } continue;
      }
      for (let i = 0; i < q.n; i++) {
        let nej = null, mrtve = 0;
        for (const p of zive) if (p.konec || p.w - p.plno < nejuz - 1) mrtve++; else if ( p.h >= q.v - E && p.w - p.plno >= q.w - E && (!nej || p.h < nej.h - E || (p.h < nej.h + E && p.w - p.plno < nej.w - nej.plno))) nej = p;
        if (mrtve > 20) zive = zive.filter(p => !p.konec && p.w - p.plno >= nejuz - 1);
        if (nej && nej.h > q.v * 1.8 && nej.h - q.v > 60) { koutky.push({ list: nej.list, x: nej.x + nej.plno, y: nej.y, w: nej.w - nej.plno, h: nej.h, uz: 0 }); nej.konec = true; nej = novyPruh(q.v, q.w); }
        if (!nej) nej = novyPruh(q.v, q.w);
        if (!nej) { nevejde.push(q.id); break; }
        dej(nej, { id: q.id, w: q.w, h: q.v }, q.w);
      }
    }
    return { pruhy: pruhy.filter(p => p.kusy.length), vyska: listy.length ? (o.list ? listy.length * o.list : listy[0].uz) : 0, listu: listy.length, nevejde: [...new Set(nevejde)], pasy };
  }

  /* ---------- projekt ---------- */
  const hash = (...a) => { let h = 2166136261; for (const c of a.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const OTOCENI = { zadne: 'všechny stejně', sach90: 'střídavě o 90°', sach180: 'rovné brázdy (Straight Furrows)', ctverice: 'světlo a stín (Sunshine and Shadow)', cikcak: 'blesk (Streak of Lightning)', stodola: 'stavba stodoly (Barn Raising)', nahodne: 'náhodně' };
  const STRIDANI = { jeden: 'jen první blok', sach: 'šachovnice', radky: 'po řadách', sloupce: 'po sloupcích', postupne: 'jeden po druhém', nahodne: 'náhodně' };
  function vychozi() {
    return {
      v: 1, nazev: 'Moje deka', jednotky: 'cm', svy: 7.5, D: 300,
      latky: [{ id: 'l1', nazev: 'Režná', barva: '#f3ead8', vzor: 'plna' }, { id: 'l2', nazev: 'Modrá', barva: '#2f4f7f', vzor: 'plna' }, { id: 'l3', nazev: 'Cihlová', barva: '#b5452f', vzor: 'puntik' }],
      bloky: [{ klic: 'ohio', barvy: [['l1'], ['l2'], ['l3']] }],
      rozl: { typ: 'rovne', sloupcu: 4, radku: 5, stridani: 'jeden', otoceni: 'zadne', seed: 1, zmeny: {}, latkaTroj: 'l1' },
      prouzky: { zap: true, sirka: 50, latka: 'l1', rohy: 'l3', vnejsi: true },
      okraje: [{ sirka: 100, latka: 'l2', rohy: '' }],
      lem: { sirka: 65, latka: 'l3' }, zadni: { latka: 'l1', presah: 100 }, vcelku: false, rezerva: 10,
      sirkaLatky: 1100, krajky: 20, plan: 'usporny',
    };
  }
  const latka = (pr, id) => pr.latky.find(l => l.id === id) || pr.latky[0];
  const sirkaUziti = (pr, l) => (l.typ === 'ctvrtka' ? (l.sirka || 550) : Math.max(10, (l.sirka || pr.sirkaLatky) - 2 * pr.krajky));
  const defBloku = z => (z.def ? z.def : KN.najdi(z.klic));

  const PAM = new Map();   // rozbor bloku podle obsahu
  function rozbor(B) {
    const k = B.klic && KN.najdi(B.klic) === B ? B.klic : JSON.stringify([B.n, B.dily]); if (PAM.has(k)) return PAM.get(k);
    const s = strom(B.dily), v = { strom: s, kroky: kroky(B.dily), vsad: maVsazeni(s), oblouky: maOblouk(s), pokryti: pokryti(B) };
    if (PAM.size > 200) PAM.clear(); PAM.set(k, v); return v;
  }
  function otoceniBunky(ro, r, c, R, C, vnitrni) {
    const T = ro.otoceni;
    if (T === 'sach90') return vnitrni ? 1 : (r + c) % 2; if (T === 'sach180') return vnitrni ? 2 : ((r + c) % 2) * 2;
    if (T === 'ctverice') return [[0, 1], [3, 2]][r % 2][c % 2]; if (T === 'cikcak') return r % 2 ? 3 : 0;
    if (T === 'stodola') { const dole = r >= R / 2, vpravo = c >= C / 2, a = dole ? r - Math.ceil(R / 2) : Math.ceil(R / 2) - 1 - r, b = vpravo ? c - Math.ceil(C / 2) : Math.ceil(C / 2) - 1 - c; return [[0, 1], [3, 2]][+dole][+vpravo] + 2 * ((Math.abs(a) + Math.abs(b)) % 2); }
    if (T === 'nahodne') return Math.floor(hash(ro.seed, 'ot', vnitrni ? 'v' : '', r, c) * 4);
    return 0;
  }
  /** Medailon: velký střed a kolem něj kola z bloků nebo hladkých pásů. Poslední pás před kolem z bloků se rozšíří nebo zúží tak,
      aby strana vyšla na celý počet bloků. {bunky: [{id, b, o, D, x, y}], pasy: [{x, y, w, h, l, z}], w, h, kola: [{w, h, sirka?, chtel?, bloku?}]}. */
  function medailon(pr) {
    const ro = pr.rozl, D = pr.D, nb = pr.bloky.length, st = Math.min(ro.stredB || 0, nb - 1), m = (ro.stredM || 2) * D, V = [{ id: 's', b: st, o: 0, D: m, x: 0, y: 0, kolo: -1 }], pasy = [], info = []; let x = 0, y = 0, w = m, h = m;
    (ro.kola || []).forEach((k, i) => {
      if (k.typ === 'pas') {
        let s = k.sirka, dal = ro.kola.slice(i + 1), j = dal.findIndex(q => q.typ === 'bloky'); if (j >= 0 && !dal.slice(0, j).some(q => q.typ === 'pas')) { const n = v => (Math.max(1, v) * D - w) / 2, a = Math.floor((w + 2 * s) / D + 1e-9), K = [a, a + 1].map(n).filter(v => v >= 10 - E); s = K.reduce((p, q) => (Math.abs(q - k.sirka) < Math.abs(p - k.sirka) ? q : p), K[K.length - 1]); }
        const ob = (X, Y, a, b, l, zn) => pasy.push({ x: X, y: Y, w: a, h: b, l, z: zn, kolo: i }); ob(x - s, y, s, h, k.latka, 'okraj'); ob(x + w, y, s, h, k.latka, 'okraj');
        if (k.rohy) { ob(x, y - s, w, s, k.latka, 'okraj'); ob(x, y + h, w, s, k.latka, 'okraj'); for (const [a, b] of [[x - s, y - s], [x + w, y - s], [x - s, y + h], [x + w, y + h]]) ob(a, b, s, s, k.rohy, 'rohokraje'); } else { ob(x - s, y - s, w + 2 * s, s, k.latka, 'okraj'); ob(x - s, y + h, w + 2 * s, s, k.latka, 'okraj'); }
        x -= s; y -= s; w += 2 * s; h += 2 * s; info.push({ typ: 'pas', sirka: s, chtel: k.sirka, w, h }); return;
      }
      const c = Math.round(w / D), r = Math.round(h / D), jen = k.kde === 'svisle', b = Math.min(k.b || 0, nb - 1), rb = k.roh != null && k.roh >= 0 ? Math.min(k.roh, nb - 1) : b; let n = 0; const da = (X, Y, o, bl) => V.push({ id: `k${i},${n++}`, b: bl, o, D, x: X, y: Y, kolo: i });
      for (let q = 0; q < c; q++) da(x + q * D, y - D, 0, b); if (!jen) { da(x + w, y - D, 1, rb); for (let q = 0; q < r; q++) da(x + w, y + q * D, 1, b); da(x + w, y + h, 2, rb); } for (let q = c - 1; q >= 0; q--) da(x + q * D, y + h, 2, b); if (!jen) { da(x - D, y + h, 3, rb); for (let q = r - 1; q >= 0; q--) da(x - D, y + q * D, 3, b); da(x - D, y - D, 0, rb); }
      y -= D; h += 2 * D; if (!jen) { x -= D; w += 2 * D; } info.push({ typ: 'bloky', bloku: n, w, h });
    });
    for (const u of V) { u.x -= x; u.y -= y; } for (const p of pasy) { p.x -= x; p.y -= y; }
    return { bunky: V, pasy, w, h, kola: info };
  }
  /** Buňky mřížky s blokem, otočením a látkami: [{id, r, c, vnitrni, b, o, barvy, cx, cy}]. */
  function bunky(pr) {
    if (pr.rozl.typ === 'medailon') return medailon(pr).bunky.map((u, i) => {
      const zm = (pr.rozl.zmeny || {})[u.id] || {}, b = zm.b != null && zm.b < pr.bloky.length ? zm.b : u.b, o = zm.o != null ? zm.o : u.o + (pr.bloky[b].otoc || 0) + (pr.rozl.otoceni === 'nahodne' && i ? Math.floor(hash(pr.rozl.seed, 'ot', u.id) * 4) : 0), q = Object.assign(u, { r: 0, c: i, vnitrni: false, b, o: ((o % 4) + 4) % 4, cx: u.x + u.D / 2, cy: u.y + u.D / 2 });
      q.barvy = barvyBunky(pr, q, zm, () => []); return q;
    });
    const ro = pr.rozl, R = ro.radku, C = ro.sloupcu, nb = pr.bloky.length, V = [], spicka = ro.typ === 'spicka';
    const pridej = (r, c, vn) => {
      const id = (vn ? 'v' : '') + r + ',' + c, zm = (ro.zmeny || {})[id] || {}, S = ro.stridani;
      let b = S === 'sach' ? (spicka ? (vn ? 1 : 0) : (r + c) % Math.min(nb, 2)) : S === 'radky' ? (spicka ? 2 * r + (vn ? 1 : 0) : r) : S === 'sloupce' ? (spicka ? 2 * c + (vn ? 1 : 0) : c) : S === 'postupne' ? (spicka ? r * (2 * C - 1) + c + (vn ? C : 0) : r * C + c) : S === 'nahodne' ? Math.floor(hash(ro.seed, 'bl', id) * nb) : 0;
      b = (zm.b != null && zm.b < nb ? zm.b : b % nb); const o = ((zm.o != null ? zm.o : otoceniBunky(ro, r, c, vn ? R - 1 : R, vn ? C - 1 : C, vn) + (pr.bloky[b].otoc || 0)) % 4 + 4) % 4;
      V.push({ id, r, c, vnitrni: vn, b, o });
    };
    for (let r = 0; r < R; r++) { for (let c = 0; c < C; c++) pridej(r, c, false); if (spicka && r < R - 1) for (let c = 0; c < C - 1; c++) pridej(r, c, true); }
    const uz = new Map();
    for (const u of V) {
      u.barvy = barvyBunky(pr, u, (ro.zmeny || {})[u.id] || {}, () => [uz.get(u.vnitrni ? u.r + ',' + u.c : u.r + ',' + (u.c - 1)), uz.get(u.vnitrni ? u.r + ',' + (u.c + 1) : (u.r - 1) + ',' + u.c)]);
      uz.set(u.id, u);
    }
    return V;
  }
  /** Látky rolí v jedné buňce; ručně zvolené (zmeny.l) mají přednost, ve směsi se vyhýbá sousedům. */
  function barvyBunky(pr, u, zm, sousedi) {
      const z = pr.bloky[u.b], B = defBloku(z), ro = pr.rozl;
      return B.role.map((_, i) => { if (zm.l && zm.l[i] && pr.latky.some(l => l.id === zm.l[i])) return zm.l[i]; const m = (z.barvy[i] || []).filter(id => pr.latky.some(l => l.id === id)); if (!m.length) return pr.latky[0].id; if (m.length === 1) return m[0]; let k = Math.floor(hash(ro.seed, 'la', u.id, i) * m.length); const sous = sousedi().filter(x => x && x.b === u.b).map(x => x.barvy[i]); for (let t = 0; t < m.length && sous.includes(m[k]); t++) k = (k + 1) % m.length; return m[k]; });
  }
  /** Celá deka: {w, h, vw, vh (střed bez okrajů), D, bunky, dily: [{b, l, z: odkud, rez}], okraje}. */
  function sestav(pr) {
    const D = pr.D, s = pr.svy, ro = pr.rozl, R = ro.radku, C = ro.sloupcu, ps = pr.prouzky.zap ? pr.prouzky.sirka : 0, m = D + ps, dily = [], V = bunky(pr), spicka = ro.typ === 'spicka';
    const zR = new Map(), med = ro.typ === 'medailon' ? medailon(pr) : null, rezBloku = (i, Dv = D) => { const k = i + '|' + Dv; if (!zR.has(k)) { const B = defBloku(pr.bloky[i]); zR.set(k, B.dily.map(d => rezDilu(B, d, Dv / B.n, s))); } return zR.get(k); };
    const vn = ps && pr.prouzky.vnejsi ? ps : 0, M = m * S2, oo = ps / S2; let vw, vh;
    if (med) { vw = med.w; vh = med.h; } else if (spicka) { vw = C * M + 2 * oo; vh = R * M + 2 * oo; } else { vw = C * D + (C - 1) * ps + 2 * vn; vh = R * D + (R - 1) * ps + 2 * vn; }
    const otoc45 = (cx, cy) => ([x, y]) => [cx + (x - D / 2 - (y - D / 2)) / S2, cy + (x - D / 2 + y - D / 2) / S2];
    const uz = new Set(), prouzek = (f, x, y, w, h, l, z) => { const b = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(f), t = teziste(b), k = kod(t[0] / 10) + ',' + kod(t[1] / 10); if (uz.has(k)) return; uz.add(k); dily.push({ b, l, z, rez: rez([[0, 0], [w, 0], [w, h], [0, h]], s), mistni: [w, h] }); };
    for (const u of V) {
      let f; const Dv = u.D || D;
      if (med) f = ([a, b]) => [a + u.x, b + u.y]; else if (spicka) { u.cx = (u.vnitrni ? u.c + 1 : u.c + 0.5) * M + oo; u.cy = (u.vnitrni ? u.r + 1 : u.r + 0.5) * M + oo; f = otoc45(u.cx, u.cy); } else { const x = vn + u.c * m, y = vn + u.r * m; u.cx = x + D / 2; u.cy = y + D / 2; f = ([a, b]) => [a + x, b + y]; }
      const B = defBloku(pr.bloky[u.b]), Z = rezBloku(u.b, Dv);
      B.dily.forEach((d, i) => { const q = { b: naMm(otocBody(d.b, B.n, u.o), Dv / B.n).map(f), l: u.barvy[d.r], z: 'blok', u: u.id, i, rez: Z[i] }; if (d.podklad) q.obrys = [[0, 0], [Dv, 0], [Dv, Dv], [0, Dv]].map(f); dily.push(q); });
      if (ps && !med) {
        const lp = pr.prouzky.latka, lr = pr.prouzky.rohy || lp, v = pr.prouzky.vnejsi || spicka, a = v || u.c > 0, b = v || u.r > 0, c = v || u.c < C - 1, d = v || u.r < R - 1;
        if (b) prouzek(f, 0, -ps, D, ps, lp, 'prouzek'); if (d) prouzek(f, 0, D, D, ps, lp, 'prouzek'); if (a) prouzek(f, -ps, 0, ps, D, lp, 'prouzek'); if (c) prouzek(f, D, 0, ps, D, lp, 'prouzek');
        if (a && b) prouzek(f, -ps, -ps, ps, ps, lr, 'roh'); if (b && c) prouzek(f, D, -ps, ps, ps, lr, 'roh'); if (a && d) prouzek(f, -ps, D, ps, ps, lr, 'roh'); if (c && d) prouzek(f, D, D, ps, ps, lr, 'roh');
      }
    }
    if (spicka) {
      const lt = ro.latkaTroj || pr.latky[0].id, X = c => (c + 0.5) * M + oo, da = (b, z) => dily.push({ b, l: lt, z, rez: rez(b, s) });
      for (let c = 0; c < C - 1; c++) { da([[X(c), 0], [X(c + 1), 0], [X(c) + M / 2, M / 2]], 'krajni'); da([[X(c), vh], [X(c) + M / 2, vh - M / 2], [X(c + 1), vh]], 'krajni'); }
      for (let r = 0; r < R - 1; r++) { da([[0, X(r)], [M / 2, X(r) + M / 2], [0, X(r + 1)]], 'krajni'); da([[vw, X(r)], [vw, X(r + 1)], [vw - M / 2, X(r) + M / 2]], 'krajni'); }
      const q = X(0); da([[0, 0], [q, 0], [0, q]], 'rohovy'); da([[vw, 0], [vw, q], [vw - q, 0]], 'rohovy'); da([[vw, vh], [vw - q, vh], [vw, vh - q]], 'rohovy'); da([[0, vh], [0, vh - q], [q, vh]], 'rohovy');
    }
    if (med) for (const p of med.pasy) dily.push({ b: [[p.x, p.y], [p.x + p.w, p.y], [p.x + p.w, p.y + p.h], [p.x, p.y + p.h]], l: p.l, z: p.z, okraj: 'k' + p.kolo, rez: rez([[0, 0], [p.w, 0], [p.w, p.h], [0, p.h]], s) });
    let x = 0, y = 0, w = vw, h = vh; const okraje = [];
    pr.okraje.forEach((k, i) => {
      const t = k.sirka; if (!(t > 0)) return; const ob = (X, Y, a, b, l, z) => dily.push({ b: [[X, Y], [X + a, Y], [X + a, Y + b], [X, Y + b]], l, z, okraj: i, rez: rez([[0, 0], [a, 0], [a, b], [0, b]], s) });
      ob(x - t, y, t, h, k.latka, 'okraj'); ob(x + w, y, t, h, k.latka, 'okraj');   // napřed boky, pak nahoře a dole
      if (k.rohy) { ob(x, y - t, w, t, k.latka, 'okraj'); ob(x, y + h, w, t, k.latka, 'okraj'); for (const [a, b] of [[x - t, y - t], [x + w, y - t], [x - t, y + h], [x + w, y + h]]) ob(a, b, t, t, k.rohy, 'rohokraje'); okraje.push({ t, bok: h, vod: w, rohy: true, i }); } else { ob(x - t, y - t, w + 2 * t, t, k.latka, 'okraj'); ob(x - t, y + h, w + 2 * t, t, k.latka, 'okraj'); okraje.push({ t, bok: h, vod: w + 2 * t, rohy: false, i }); }
      x -= t; y -= t; w += 2 * t; h += 2 * t;
    });
    if (x) { for (const d of dily) { d.b = d.b.map(([a, b]) => [a - x, b - y]); if (d.obrys) d.obrys = d.obrys.map(([a, b]) => [a - x, b - y]); } for (const u of V) { u.cx -= x; u.cy -= y; } }
    return { w, h, vw, vh, vx: -x, vy: -y, D, modul: m, spicka, bunky: V, dily, okraje, med };
  }

  /* ---------- nákup a řezný plán ---------- */
  const KROK = { cm: 1, palce: 3.175 };
  const nahoru = (v, k) => Math.ceil(v / k - 1e-6) * k;
  /** Zadní díl z pruhů látky šířky W: {kusu, delka, svisle, sirka, vyska}. svisle = true nebo 'lezato' u látky se směrem vzoru. */
  function zadniDil(w, h, W, sv, svisle) { const n = a => Math.max(1, Math.ceil((a - 2 * sv) / Math.max(W - 2 * sv, UZKA - 2 * sv) - 1e-9)), A = { kusu: n(w), delka: h, svisle: true }, B = { kusu: n(h), delka: w, svisle: false }; return Object.assign(svisle === 'lezato' ? B : svisle || A.kusu * A.delka <= B.kusu * B.delka + E ? A : B, { sirka: w, vyska: h }); }
  const LEM_NAVIC = 250, SEV_ZADNI = 10, UZKA = 60;   // z užší látky se zadní díl nesešívá
  const SMER = { oba: 'obousměrný (proužky, kostka)', jeden: 'jednosměrný (nápisy, postavy)' }, SMERV = { deka: 'vzhůru v celé dece', deka90: 'naležato v celé dece', blok: 'otáčí se s blokem' };
  /** Díl z látky se směrem vzoru: tvar v poloze, v jaké leží na látce (délka látky svisle). {key, …položka} nebo null, když na směru nezáleží. */
  function smerovy(pr, l, d, Q) {
    if (!l.smer || d.z === 'lem') return null; const s = pr.svy, blok = l.smerV === 'blok', u = Q.mapa ? Q.mapa.get(d.u) : (Q.mapa = new Map(Q.bunky.map(b => [b.id, b]))).get(d.u); let S;
    if (d.z === 'blok' && u) { const B = defBloku(pr.bloky[u.b]); S = obrysMm(B, B.dily[d.i], (u.D || Q.D) / B.n); if (!blok) S = otocO(S, u.o * Math.PI / 2 + (Q.spicka ? Math.PI / 4 : 0)); } else S = blok && d.mistni ? [[0, 0], [d.mistni[0], 0], d.mistni, [0, d.mistni[1]]] : d.b;
    if (l.smerV === 'deka90') S = otocO(S, -Math.PI / 2); S = kNule(S); const o = obal(S), w = o[2], h = o[3], jed = l.smer === 'jeden', B = kladne(ocisti(S)), osy = B.every((p, i) => { const q = B[(i + 1) % B.length]; return Math.abs(p[0] - q[0]) < 1e-4 || Math.abs(p[1] - q[1]) < 1e-4; });
    if (B.length === 4 && osy) return { druh: 'obd', a: Math.max(w, h) + 2 * s, b: Math.min(w, h) + 2 * s, wh: [w + 2 * s, h + 2 * s], smer: true, key: `S${kod(w)},${kod(h)}` };
    if (B.length === 3) {
      const k = [0, 1, 2].find(i => { const p = B[(i + 2) % 3], q = B[i], r = B[(i + 1) % 3]; return Math.abs((p[0] - q[0]) * (r[0] - q[0]) + (p[1] - q[1]) * (r[1] - q[1])) < 1e-6 * w * h; }); if (k !== undefined) {
        const q = B[k], p = B[(k + 2) % 3], r = B[(k + 1) % 3], l1 = delka(p, q), l2 = delka(q, r); if (Math.abs(l1 - l2) < 1e-3) {
          const vl = q[0] < w / 2, na = q[1] < h / 2; if (Math.abs(p[0] - q[0]) < 1e-4 || Math.abs(p[1] - q[1]) < 1e-4) return { druh: 'hst', s: l1 + (2 + S2) * s, hotovo: l1, smer: true, strana: +!vl, sklon: vl === na ? '/' : '\\', key: `Sh${kod(l1)}${vl === na ? '/' : 'x'}` };
          if (Math.abs(p[0] - r[0]) < 1e-4 || Math.abs(p[1] - r[1]) < 1e-4) { const pr0 = delka(p, r), st = Math.abs(p[1] - r[1]) < 1e-4 ? (q[1] > h / 2 ? 0 : 2) : (q[0] < w / 2 ? 1 : 3); return { druh: 'qst', s: pr0 + (2 + 2 * S2) * s, hotovo: pr0, smer: true, strana: st, key: 'Sq' + kod(pr0) }; }
        }
      }
    }
    const znak = P => P.map(p => kod(p[0]) + ':' + kod(p[1])).sort().join(' '), a = znak(S), b = znak(S.map(([x, y]) => [w - x, h - y])), ob = !jed && b < a, T = ob ? kNule(S.map(([x, y]) => [w - x, h - y])) : S;
    return { druh: 'sab', b: kNule(sPridavkem(T, s, true)), hotovo: T, oblouk: S.length > 16, uhly: [0], obrat: !jed, smer: true, key: 'S' + (ob ? b : a) };
  }
  /** Kolik čtverců je potřeba na trojúhelníky, u směrových látek s ohledem na to, že půlky čtverce míří opačně. */
  const ctvercuNa = (p, jed) => { if (!p.smer) return Math.ceil(p.n / p.dava); const S = p.strany || {}, g = i => S[i] || 0; return p.druh === 'hst' ? (jed ? Math.max(g(0), g(1)) : Math.ceil((g(0) + g(1)) / 2)) : jed ? Math.max(g(0), g(1), g(2), g(3)) : Math.max(Math.ceil((g(0) + g(2)) / 2), Math.ceil((g(1) + g(3)) / 2)); };
  /** Položky k rozložení na látku (čtverce na trojúhelníky zaokrouhlené na dílek pravítka); počítá i plochu dílů. */
  function naRozlozeni(pr, l, J) {
    const kr = KROK[pr.jednotky] || 1; let plochaDilu = 0; J.forEach((p, i) => { p.id = i; });
    const pol = J.map(p => {
      const q = { id: p.id, n: p.n };
      if (p.druh === 'hst' || p.druh === 'qst') { p.ctverec = nahoru(p.s, kr); p.dava = p.druh === 'hst' ? 2 : 4; p.ctvercu = ctvercuNa(p, l.smer === 'jeden'); q.n = p.ctvercu; q.a = q.b = p.ctverec; plochaDilu += p.n * p.s * p.s / p.dava; } else if (p.druh === 'sab') { q.sab = p.b; if (p.uhly) q.uhly = p.uhly; if (p.obrat === false) q.obrat = false; if (p.smer) q.pevny = true; plochaDilu += p.n * Math.abs(plocha(p.b)); } else if (p.druh === 'pas' || p.druh === 'lem') { q.h = p.h; q.celkem = p.celkem; q.spoj = p.spoj; plochaDilu += p.h * p.celkem; } else if (p.druh === 'zadni') { q.panel = p.panel; plochaDilu += p.n * p.panel[0] * p.panel[1]; } else { q.a = p.a; q.b = p.b; q.pevne = p.pevne; if (p.wh) q.wh = p.wh; plochaDilu += p.n * p.a * p.b; }
      return q;
    });
    return { pol, plochaDilu };
  }
  function nakup(pr, Q) {
    Q = Q || sestav(pr); const s = pr.svy, sk = new Map();   // klíč látka|tvar → položka
    const dej = (l, key, nova) => { const k = l + '|' + key; let p = sk.get(k); if (!p) { p = nova(); p.l = l; p.key = key; p.n = 0; p.kde = {}; sk.set(k, p); } return p; };
    const dlouhe = new Map();
    for (const d of Q.dily) {
      const r = d.rez, l = latka(pr, d.l), W = sirkaUziti(pr, l), sm = l.smer ? smerovy(pr, l, d, Q) : null;
      if (d.z === 'okraj' && (!pr.vcelku || (sm && sm.wh[0] > W + E)) && !(sm && sm.wh[1] > sm.wh[0])) { const g = sm ? [d] : Q.dily.filter(e => e.z === 'okraj' && e.okraj === d.okraj); if (g.some(e => e.rez.a > W + E)) { const k = d.l + '|p' + kod(r.b); if (!dlouhe.has(k)) dlouhe.set(k, { l: d.l, druh: 'pas', h: r.b, celkem: 0, n: 0, spoj: 2 * s, delky: [], kde: {}, key: 'p' + kod(r.b) }); const q = dlouhe.get(k); q.celkem += r.a; q.n++; q.delky.push(r.a); q.kde.okraj = (q.kde.okraj || 0) + 1; continue; } }
      if (sm) { const p = dej(d.l, sm.key, () => Object.assign({}, sm, { rez: r, strany: {} })); p.n++; p.kde[d.z] = (p.kde[d.z] || 0) + 1; if (sm.strana != null) p.strany[sm.strana] = (p.strany[sm.strana] || 0) + 1; (p.klice = p.klice || new Set()).add(r.key); continue; }
      const p = dej(d.l, r.key + (d.z === 'okraj' && pr.vcelku ? 'v' : ''), () => Object.assign({}, r, { rez: r, vzor: d.b, pevne: d.z === 'okraj' && pr.vcelku })); p.n++; p.kde[d.z] = (p.kde[d.z] || 0) + 1;
    }
    const P = [...sk.values(), ...dlouhe.values()], obvod = 2 * (Q.w + Q.h);
    if (pr.lem.sirka > 0) P.push({ l: latka(pr, pr.lem.latka).id, druh: 'lem', h: pr.lem.sirka, celkem: obvod + LEM_NAVIC, n: 1, spoj: pr.lem.sirka, key: 'lem', kde: { lem: 1 } });
    let zadni = null;
    if (pr.zadni.latka) { const l = latka(pr, pr.zadni.latka), z = pr.zadni.presah; zadni = zadniDil(Q.w + 2 * z, Q.h + 2 * z, sirkaUziti(pr, l), SEV_ZADNI, l.smer && l.smerV === 'deka90' ? 'lezato' : !!l.smer); P.push({ l: l.id, druh: 'zadni', panel: [Math.max(UZKA, sirkaUziti(pr, l)), zadni.delka], n: zadni.kusu, key: 'zadni', kde: { zadni: zadni.kusu } }); }
    const latky = pr.latky.map(l => {
      const J = P.filter(p => p.l === l.id); if (!J.length) return null; const W = sirkaUziti(pr, l), list = l.typ === 'ctvrtka' ? (l.vyska || 500) : 0;
      const { pol, plochaDilu: plo } = naRozlozeni(pr, l, J); let plochaDilu = plo, zb = null;
      if (l.zbytky && l.zbytky.length) { zb = RZ.zeZbytku(pol, l.zbytky, vPruhu); for (const q of pol) { const m = zb.dano[q.id] || 0, p = J[q.id]; p.zeZbytku = m; if (m) { q.n -= m; plochaDilu -= m * (p.druh === 'sab' ? Math.abs(plocha(p.b)) : p.ctverec ? p.n * p.s * p.s / p.dava / p.ctvercu : p.a * p.b); } } }
      const POL = zb ? pol.filter(q => q.celkem || q.panel || q.n > 0) : pol; let plan = rozlozLatku(POL, { w: W, list }), puvodni = plan;
      if (pr.plan === 'usporny' && !plan.nevejde.length) { const u = RZ.usporne(POL, { w: W, list }, vPruhu), mer = p => (list ? p.listu : p.vyska); if (u && (mer(u) < mer(plan) - E)) plan = u; }
      J.forEach(p => { if (plan.pasy[p.id]) p.pasu = plan.pasy[p.id]; p.naPruh = Math.max(0, ...plan.pruhy.map(r => r.kusy.filter(k => k.id === p.id).length)); });
      const kus = list ? plan.listu : 0, rez = 1 + pr.rezerva / 100, dilek = pr.jednotky === 'palce' ? 114.3 : 100, metry = list ? 0 : nahoru(plan.vyska * rez, dilek), kusu = list ? Math.ceil(plan.listu) : 0, chybi = l.mam && !list ? Math.max(0, metry - l.mam) : 0, koupit = l.mam && !list ? nahoru(chybi, dilek) : metry;   // osmina yardu nebo 10 cm
      return { l, W, list, polozky: J, plan, zbytky: zb ? zb.listy : [], usetri: list ? puvodni.listu - plan.listu : puvodni.vyska - plan.vyska, plochaDilu, kus, metry, kusu, koupit, cena: (l.cena || 0) * (list ? kusu : koupit / 1000), chybi };
    }).filter(Boolean);
    return { Q, latky, zadni, obvod, lem: P.find(p => p.druh === 'lem') || null, vypln: { w: Q.w + 2 * pr.zadni.presah, h: Q.h + 2 * pr.zadni.presah }, cena: latky.reduce((a, l) => a + l.cena, 0), dilu: Q.dily.length };
  }

  /** Kolik prvních bloků deky jde nařezat jen ze zapsaných zbytků: {bloku, z, latky}. Vrací jen počet, který se na zbytky opravdu poskládal. */
  function blokyZeZbytku(pr, Q) {
    Q = Q || sestav(pr); const po = new Map(); for (const d of Q.dily) if (d.z === 'blok') { if (!po.has(d.u)) po.set(d.u, []); po.get(d.u).push(d); } const B = Q.bunky.map(u => po.get(u.id));
    const jde = k => {
      const M = new Map(); for (const D of B.slice(0, k)) for (const d of D) { const l = latka(pr, d.l), sm = l.smer ? smerovy(pr, l, d, Q) : null, r = sm || d.rez; if (!M.has(l.id)) M.set(l.id, new Map()); const G = M.get(l.id); if (!G.has(r.key)) G.set(r.key, Object.assign({}, r, { n: 0, strany: {}, kde: {} })); const p = G.get(r.key); p.n++; if (sm && sm.strana != null) p.strany[sm.strana] = (p.strany[sm.strana] || 0) + 1; }
      const R = []; for (const [id, G] of M) { const l = latka(pr, id); if (!l.zbytky || !l.zbytky.length) return null; const J = [...G.values()], { pol } = naRozlozeni(pr, l, J), v = RZ.zeZbytku(pol, l.zbytky, vPruhu); if (!v.vse) return null; R.push({ l, listy: v.listy, polozky: J }); } return R;
    };
    if (!pr.latky.some(l => l.zbytky && l.zbytky.length)) return { bloku: 0, z: B.length, latky: [] };
    let a = 0, V = [], b = 1; for (;;) { const r = b <= B.length ? jde(b) : null; if (!r) break; a = b; V = r; if (b === B.length) break; b = Math.min(B.length, b * 2); }
    if (a < B.length) { let c = Math.min(b, B.length + 1); while (c - a > 1) { const m = (a + c) >> 1, r = jde(m); if (r) { a = m; V = r; } else c = m; } } return { bloku: a, z: B.length, latky: V };
  }
  /** Zbytky zapsané textem „30 × 40, 2× 25 × 60“ (v jednotkách projektu) → [{w, h, n}] v mm, nebo null, když nejdou přečíst nebo jsou dvojznačné (30x40,25x60). */
  function ctiZbytky(t, j) {
    const k = j === 'palce' ? 25.4 : 10, R = []; for (const c of String(t).split(/[;\n]|,(?!\d)/).map(q => q.trim()).filter(Boolean)) { const m = c.match(/^(?:(\d+)\s*(?:x|×|\*|ks|pcs)\s+|(\d+)\s*(?:x|×|\*|ks|pcs)(?=\d+(?:\.\d+)?\s*[x×*]\s*\d))?(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)(?:\s*(?:cm|″|"|in))?$/i); if (!m) return null; const v = q => parseFloat(q.replace(',', '.')) * k, w = v(m[3]), h = v(m[4]), n = +(m[1] || m[2] || 1); if (!(w >= 10 && h >= 10 && w <= 5000 && h <= 20000 && n >= 1)) return null; R.push({ w, h, n: Math.min(n, 200) }); }
    return R.slice(0, 60);
  }
  const textZbytky = (Z, j) => { const k = j === 'palce' ? 25.4 : 10, f = v => String(Math.round(v / k * 100) / 100).replace('.', ','); return (Z || []).map(z => `${z.n > 1 ? z.n + '× ' : ''}${f(z.w)} × ${f(z.h)}`).join('; '); };

  /* ---------- velikosti a kontrola ---------- */
  const DILEK = { cm: 0.5, palce: 3.175 };
  /** Leží řezané rozměry bloku na dílcích pravítka? */
  const sedi = (v, j) => { const k = DILEK[j] || 0.5; return Math.abs(v / k - Math.round(v / k)) * k < 0.03; };
  const pouzite = (pr, Q) => [...new Set((Q ? Q.bunky : bunky(pr)).map(u => u.b))];
  /** Použité bloky i s velikostí (v medailonu je střed větší): [{i, D, pr: projekt s touto velikostí bloku}]. */
  const pouziteV = (pr, Q) => { const M = new Map(); for (const u of Q ? Q.bunky : bunky(pr)) { const D = u.D || pr.D, k = u.b + '|' + D; if (!M.has(k)) M.set(k, { i: u.b, D, n: 0, pr: D === pr.D ? pr : Object.assign({}, pr, { D }) }); M.get(k).n++; } return [...M.values()]; };
  /** Rozměry (mm), které se u bloku měří pravítkem: strany obdélníků a šířky odvěsen. */
  function miry(B, D) { const R = new Map(), da = v => R.set(Math.round(v * 1e6), v); for (const d of B.dily) { if (d.o) continue; const r = rez(naMm(d.b, D / B.n * 1000), 0); if (r.druh === 'obd' || r.druh === 'roh') { da(r.a / 1000); da(r.b / 1000); } } return [...R.values()]; }
  const vychazi = (pr, D, i) => miry(defBloku(pr.bloky[i]), D).every(v => sedi(v, pr.jednotky));
  /** Nejbližší velikosti bloku, u kterých všechny použité bloky vyjdou na dílky pravítka. */
  function velikosti(pr, kolem) {
    const k = pr.jednotky === 'palce' ? 12.7 : 5, R = [], B = pouziteV(pr).map(v => miry(defBloku(pr.bloky[v.i]), v.D / pr.D)); kolem = kolem || pr.D;
    for (let j = 0; j < 80 && R.length < 6; j++) for (const D of j ? [Math.round(kolem / k) * k - j * k, Math.round(kolem / k) * k + j * k] : [Math.round(kolem / k) * k]) if (D >= 50 && D <= 1000 && miryOk(B, D, pr.jednotky)) R.push(Math.round(D * 1e4) / 1e4);
    return R.slice(0, 6).sort((a, b) => a - b);
  }
  const miryOk = (B, D, j) => B.every(m => m.every(v => sedi(v * D, j)));
  const nekdyVyjde = (B, j, D0, V = [1]) => { const m = V.map(v => miry(B, v)), k = j === 'palce' ? 12.7 : 5; for (let i = Math.ceil(D0 * 0.65 / k); i * k <= D0 * 1.4; i++) if (miryOk(m, i * k, j)) return true; return false; };
  const barva3 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), jas = h => { const [r, g, b] = barva3(h).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const kontrast = (a, b) => { const x = jas(a), y = jas(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function kontrola(pr, N, f) {
    const R = [], da = (uroven, text, oprava) => R.push({ uroven, text, oprava }), Q = N.Q; f = f || (v => String(Math.round(v) / 10).replace('.', ',') + ' cm');
    const I = pouzite(pr, Q), PV = pouziteV(pr, Q), jm = i => { const z = pr.bloky[i]; return z.nazev || defBloku(z).nazev; };
    const oblouky = I.filter(i => maOblouk(rozbor(defBloku(pr.bloky[i])).strom));
    for (const i of I) {
      const B = defBloku(pr.bloky[i]), z = rozbor(B), n = jm(i), VD = PV.filter(v => v.i === i).map(v => v.D), Dm = Math.min(...VD);   // střed medailonu je větší než ostatní bloky
      if (!z.pokryti.ok) da('chyba', `Blok „${n}“: díly nepokrývají celý čtverec nebo se překrývají. Opravte ho v editoru.`);
      if (!VD.every(D => vychazi(pr, D, i))) if (!nekdyVyjde(B, pr.jednotky, pr.D, VD.map(D => D / pr.D))) da('info', `Blok „${n}“ má díly, které na dílky pravítka nevyjdou při žádné podobné velikosti. Řežte je podle šablony, nebo blok šijte přes papír.`); else da('varovani', `Blok „${n}“ vychází mezi dílky pravítka. Vyberte jinou velikost bloku, nebo ho šijte přes papír.`, 'velikost');
      if (z.vsad) da('info', `Blok „${n}“ má vsazovaný šev. Rovnými švy přes celý celek ho sešít nejde.`);
      const nejm = Math.min(...B.dily.map(d => { if (d.podklad) return Infinity; if (d.o) return 2 * vnitrniBod(d.b).r * Dm / B.n; const b = naMm(ocisti(d.b), Dm / B.n); return Math.min(...b.map((p, k) => { const q = b[(k + 1) % b.length], l = delka(p, q); return Math.max(...b.map(t => Math.abs((q[0] - p[0]) * (t[1] - p[1]) - (q[1] - p[1]) * (t[0] - p[0])) / l)); })); }));
      if (nejm < 2 * pr.svy) da('varovani', `Blok „${n}“ má díl široký jen ${f(nejm)}. To je méně než dva přídavky vedle sebe, zvětšete blok.`, 'vetsi');
      const u = Q.bunky.find(v => v.b === i), bl = new Set(B.dily.map(d => u.barvy[d.r]));
      if (bl.size > 1) { const c = [...bl].map(id => latka(pr, id).barva); let mx = 1; for (const a of c) for (const b of c) mx = Math.max(mx, kontrast(a, b)); if (mx < 1.35) da('info', `Látky v bloku „${n}“ jsou skoro stejně světlé, vzor nebude z dálky vidět.`); } else if (B.dily.length > 1) da('info', `Blok „${n}“ je celý z jedné látky, vzor nebude vidět.`);
    }
    for (const l of N.latky) {
      if (l.plan.nevejde.length) da('chyba', `Látka „${l.l.nazev}“ je na některé díly malá (${l.plan.nevejde.length} druhů). Vezměte širší látku, metráž, nebo menší blok.`);
      if (l.chybi > 0) da('varovani', `Látky „${l.l.nazev}“ máte málo, chybí ${f(l.chybi)} délky.`);
      if (l.plochaDilu > (l.list ? l.plan.vyska * l.W : l.plan.vyska * l.W) + 1 && !l.plan.nevejde.length) da('chyba', `Látka „${l.l.nazev}“: plán je menší než plocha dílů. Nahlaste to prosím autorovi.`);
    }
    const talire = oblouky.filter(i => rozbor(defBloku(pr.bloky[i])).strom.typ === 'aplikace'); for (const i of talire) da('info', `Blok „${jm(i)}“ se sešije z klínů a našije na čtverec podkladu. Klíny se řežou podle šablon ze záložky Šablony.`); for (const i of talire) oblouky.splice(oblouky.indexOf(i), 1);
    if (oblouky.length) da('info', oblouky.length > 1 ? 'Bloky s oblouky se řežou podle šablon. Vytiskněte je v záložce Šablony, značky na oblouku pak k sobě sešpendlete.' : `Blok „${jm(oblouky[0])}“ má oblouky. Řeže se podle šablon ze záložky Šablony, značky na oblouku pak k sobě sešpendlete.`);
    for (const l of N.latky) if (l.l.smer && l.l.smerV !== 'blok' && Q.spicka) da('info', `Látka „${l.l.nazev}“ má vzor vzhůru a bloky stojí na špičce. Její díly se řežou šikmo k niti, okraje se snadno vytáhnou.`);
    if (Q.med) Q.med.kola.forEach((k, i) => { if (k.typ === 'pas' && Math.abs(k.sirka - k.chtel) > 0.05) da('info', `Pás v kole ${i + 1} má místo ${f(k.chtel)} šířku ${f(k.sirka)}, aby na něj navázaly celé bloky.`); });
    if (pr.prouzky.zap && !Q.med && !sedi(pr.prouzky.sirka, pr.jednotky)) da('varovani', 'Šířka proužků vychází mezi dílky pravítka.');
    if (Q.w > 3200 || Q.h > 3200) da('info', 'Deka má přes 3,2 m. Na běžném domácím stroji se tak velká vrstva prošívá velmi těžko.');
    if (!R.some(r => r.uroven === 'chyba')) da('ok', `Díly pokrývají celou deku ${f(Q.w)} × ${f(Q.h)} beze zbytku a plán řezání se vejde na šířku látek.`);
    return R.sort((a, b) => 'chyba varovani info ok'.split(' ').indexOf(a.uroven) - 'chyba varovani info ok'.split(' ').indexOf(b.uroven));
  }
  /** Kolik bloků je potřeba na deku přibližně W × H. */
  function pocetNaRozmer(pr, W, H) {
    const ps = pr.prouzky.zap ? pr.prouzky.sirka : 0, ok = 2 * pr.okraje.reduce((a, k) => a + (k.sirka || 0), 0), m = pr.D + ps, f = X => { const v = X - ok; return pr.rozl.typ === 'spicka' ? Math.round((v - ps * S2) / (m * S2)) : Math.round((v - (pr.prouzky.vnejsi ? ps : -ps)) / m); };
    return { sloupcu: Math.max(1, Math.min(40, f(W))), radku: Math.max(1, Math.min(40, f(H))) };
  }

  /* ---------- editor bloku ---------- */
  /** Rozřízne díly podél úsečky p–q; díl se rozdělí jen tehdy, když ho úsečka protne celý. */
  function rozrizni(D, p, q) {
    const l = delka(p, q); if (l < 1e-6) return { dily: D, zmen: 0 };
    const nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l, c = nx * p[0] + ny * p[1], tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l, t0 = tx * p[0] + ty * p[1]; let zmen = 0;
    const R = D.flatMap(d => {
      const a = ocisti(orez(d.b, nx, ny, c)), b = ocisti(orez(d.b, -nx, -ny, -c)); if (a.length < 3 || b.length < 3 || Math.abs(plocha(a)) < 1e-6 || Math.abs(plocha(b)) < 1e-6) return [d];
      const T = a.filter(v => Math.abs(nx * v[0] + ny * v[1] - c) < 1e-6).map(v => tx * v[0] + ty * v[1] - t0); if (Math.min(...T) < -1e-6 || Math.max(...T) > l + 1e-6) return [d];
      zmen++; return [{ r: d.r, b: a }, { r: d.r, b }];
    });
    return { dily: R, zmen };
  }
  /** Spojí dva sousední díly, když je výsledek konvexní; jinak null. */
  function spoj(D, i, j) {
    const a = kladne(D[i].b), b = kladne(D[j].b), P = a.concat(b).slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]), kr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), pul = L => { const H = []; for (const p of L) { while (H.length > 1 && kr(H[H.length - 2], H[H.length - 1], p) <= 1e-9) H.pop(); H.push(p); } H.pop(); return H; };
    const O = ocisti(pul(P).concat(pul(P.reverse()))); if (Math.abs(Math.abs(plocha(O)) - Math.abs(plocha(a)) - Math.abs(plocha(b))) > 1e-6) return null;
    return D.filter((_, k) => k !== i && k !== j).concat([{ r: D[i].r, b: O }]);
  }
  const prazdny = n => ({ n, dily: Array.from({ length: n * n }, (_, i) => ({ r: 0, b: [[i % n, Math.floor(i / n)], [i % n + 1, Math.floor(i / n)], [i % n + 1, Math.floor(i / n) + 1], [i % n, Math.floor(i / n) + 1]] })) });

  /* ---------- uložená data ---------- */
  const cis = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d), txt = (v, d, n = 80) => (typeof v === 'string' ? v.slice(0, n) : d), zVyctu = (v, M, d) => (Object.prototype.hasOwnProperty.call(M, v) ? v : d);
  const VZORY = { plna: 'jednobarevná', puntik: 'puntík', drobny: 'drobný puntík', pruhy: 'proužek', karo: 'kostka', kvet: 'kvítka', vlnky: 'vlnky', batika: 'batika', foto: 'vlastní fotka' };
  function overDef(d) {
    if (!d || !(d.n >= 1 && d.n <= 24) || !Array.isArray(d.dily) || !d.dily.length || d.dily.length > 1200) return null;
    const role = (Array.isArray(d.role) ? d.role : []).slice(0, 12).map((r, i) => txt(r, 'látka ' + (i + 1), 40)), D = [];
    for (const k of d.dily) { if (k && k.o) { if (!Array.isArray(k.o) || k.o.length < 2 || k.o.length > 80 || !k.o.every((p, i) => Array.isArray(p) && p.length === 3 && p.every(v => typeof v === 'number' && isFinite(v)) && Math.abs(p[2]) <= 1.01 && (!p[2] || delka(p, k.o[(i + 1) % k.o.length]) > 1e-6))) return null; k.b = KN.zOblouku(k.o); } else if (!k || !Array.isArray(k.b) || k.b.length < 3 || k.b.length > 16 || !k.b.every(p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && isFinite(v)))) return null; const r = Math.round(cis(k.r, 0, 11, 0)); while (role.length <= r) role.push('látka ' + (role.length + 1)); D.push(Array.isArray(k.o) ? Object.assign({ r, b: KN.zOblouku(k.o), o: k.o.map(p => p.slice(0, 3)) }, k.podklad ? { podklad: true } : {}) : { r, b: k.b.map(p => p.slice()) }); }
    const B = { n: d.n, role, dily: D, nazev: txt(d.nazev, 'Vlastní blok'), vlastni: true }; return pokryti(B).ok ? B : null;
  }
  const NEJVIC_DILU = 160000;
  /** Srovná projekt ze souboru nebo úložiště; na nesmysl vyhodí chybu. */
  function over(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.bloky) || !Array.isArray(o.latky)) throw new Error('Soubor není projekt z této stránky.');
    const V = vychozi(), P = Object.assign({}, V), idl = new Set(), z = zVyctu; P.nazev = txt(o.nazev, V.nazev); P.jednotky = z(o.jednotky, KROK, 'cm'); P.svy = cis(o.svy, 3, 25, 7.5); P.D = cis(o.D, 40, 1200, 300);
    P.latky = o.latky.filter(l => l && typeof l === 'object').slice(0, 40).map((l, i) => { let id = txt(l && l.id, 'l' + (i + 1), 20); while (!id || idl.has(id)) id = 'x' + i + '_' + Math.floor(Math.random() * 1e6); idl.add(id); const r = { id, nazev: txt(l.nazev, 'Látka ' + (i + 1), 60), barva: /^#[0-9a-f]{6}$/i.test(l.barva) ? l.barva.toLowerCase() : '#cccccc', vzor: z(l.vzor, VZORY, 'plna') }; if (l.typ === 'ctvrtka') { r.typ = 'ctvrtka'; r.vyska = cis(l.vyska, 50, 5000, 500); } if (l.sirka) r.sirka = cis(l.sirka, 100, 4000, 1100); if (l.cena) r.cena = cis(l.cena, 0, 1e6, 0); if (l.mam) r.mam = cis(l.mam, 0, 1e6, 0); if (Object.prototype.hasOwnProperty.call(SMER, l.smer)) { r.smer = l.smer; r.smerV = z(l.smerV, SMERV, 'deka'); } if (Array.isArray(l.zbytky)) { const Z = l.zbytky.filter(q => q && typeof q === 'object').slice(0, 60).map(q => ({ w: cis(q.w, 10, 5000, 0), h: cis(q.h, 10, 20000, 0), n: Math.round(cis(q.n, 1, 200, 1)) })).filter(q => q.w && q.h); if (Z.length) r.zbytky = Z; } if (l.foto) { r.foto = txt(l.foto, '', 60); r.meritko = cis(l.meritko, 20, 3000, 200); } return r; });
    if (!P.latky.length) P.latky = V.latky; const L0 = P.latky[0].id, lid = v => (P.latky.some(l => l.id === v) ? v : L0);
    P.bloky = o.bloky.slice(0, 12).map(b => { const def = b && b.def ? overDef(b.def) : null, B = def || KN.najdi(b && b.klic); if (!B) return null; const r = { barvy: B.role.map((_, i) => { const m = (Array.isArray(b.barvy) && Array.isArray(b.barvy[i]) ? b.barvy[i] : []).filter(id => P.latky.some(l => l.id === id)); return m.length ? m.slice(0, 20) : [L0]; }) }; if (def) { r.def = def; r.klic = 'vlastni'; } else r.klic = B.klic; if (b.nazev) r.nazev = txt(b.nazev, ''); if (b.otoc) r.otoc = Math.round(cis(b.otoc, 0, 3, 0)); return r; }).filter(Boolean);
    if (!P.bloky.length) throw new Error('V souboru není žádný použitelný blok.');
    const r = o.rozl || {}; P.rozl = { typ: r.typ === 'spicka' || r.typ === 'medailon' ? r.typ : 'rovne', sloupcu: Math.round(cis(r.sloupcu, 1, 40, 4)), radku: Math.round(cis(r.radku, 1, 40, 5)), stridani: z(r.stridani, STRIDANI, 'jeden'), otoceni: z(r.otoceni, OTOCENI, 'zadne'), seed: Math.round(cis(r.seed, 0, 1e9, 1)), latkaTroj: lid(r.latkaTroj), zmeny: {} };
    if (r.stredM || Array.isArray(r.kola)) Object.assign(P.rozl, { stredM: Math.round(cis(r.stredM, 1, 6, 2)), stredB: Math.round(cis(r.stredB, 0, P.bloky.length - 1, 0)), kola: (Array.isArray(r.kola) ? r.kola : []).filter(k => k && typeof k === 'object').slice(0, 12).map(k => (k.typ === 'pas' ? { typ: 'pas', sirka: cis(k.sirka, 10, 500, 50), latka: lid(k.latka), rohy: k.rohy ? lid(k.rohy) : '' } : { typ: 'bloky', b: Math.round(cis(k.b, 0, P.bloky.length - 1, 0)), roh: Math.round(cis(k.roh, -1, P.bloky.length - 1, -1)), kde: k.kde === 'svisle' ? 'svisle' : 'vse' })) }); else if (P.rozl.typ === 'medailon') Object.assign(P.rozl, { stredM: 2, stredB: 0, kola: [] });
    /* Meze jsou volné, ale všechny najednou (stovky dílů v bloku krát tisíce bloků) by stránku na minuty zastavily. Tradiční bloky se do NEJVIC_DILU vejdou vždy. */
    const vBloku = Math.max(...P.bloky.map(b => defBloku(b).dily.length)), moc = () => (P.rozl.typ === 'medailon' ? medailon(P).bunky.length : P.rozl.sloupcu * P.rozl.radku + (P.rozl.typ === 'spicka' ? (P.rozl.sloupcu - 1) * (P.rozl.radku - 1) : 0)) * vBloku > NEJVIC_DILU;
    while (moc()) { if (P.rozl.typ === 'medailon') { if (!P.rozl.kola.length) break; P.rozl.kola.pop(); } else if (P.rozl.sloupcu >= P.rozl.radku) P.rozl.sloupcu--; else P.rozl.radku--; }
    for (const [k, v] of Object.entries(r.zmeny && typeof r.zmeny === 'object' ? r.zmeny : {}).slice(0, 4000)) if (/^(v?\d+,\d+|s|k\d+,\d+)$/.test(k) && v) { const q = {}; if (v.b != null) q.b = Math.round(cis(v.b, 0, P.bloky.length - 1, 0)); if (v.o != null) q.o = Math.round(cis(v.o, 0, 3, 0)); if (Array.isArray(v.l)) q.l = v.l.slice(0, 12).map(x => (P.latky.some(l => l.id === x) ? x : '')); P.rozl.zmeny[k] = q; }
    const p = o.prouzky || {}; P.prouzky = { zap: !!p.zap, sirka: cis(p.sirka, 5, 500, 50), latka: lid(p.latka), rohy: p.rohy ? lid(p.rohy) : '', vnejsi: !!p.vnejsi };
    P.okraje = (Array.isArray(o.okraje) ? o.okraje : []).slice(0, 6).map(k => ({ sirka: cis(k && k.sirka, 0, 1000, 80), latka: lid(k && k.latka), rohy: k && k.rohy ? lid(k.rohy) : '' }));
    const le = o.lem || {}, za = o.zadni || {}; P.lem = { sirka: cis(le.sirka, 0, 200, 65), latka: lid(le.latka) }; P.zadni = { latka: za.latka === '' ? '' : lid(za.latka), presah: cis(za.presah, 0, 500, 100) };
    P.vcelku = !!o.vcelku; P.rezerva = cis(o.rezerva, 0, 100, 10); P.sirkaLatky = cis(o.sirkaLatky, 200, 4000, 1100); P.krajky = cis(o.krajky, 0, 100, 20); P.v = 1; delete P.plan; if (o.plan === 'usporny') P.plan = 'usporny';
    if (o.prosiv && typeof o.prosiv === 'object') { const q = o.prosiv; P.prosiv = { vzor: txt(q.vzor, 'svy', 20), hustota: Math.round(cis(q.hustota, 1, 12, 3)), rozsah: q.rozsah === 'stred' ? 'stred' : 'cela', barva: /^#[0-9a-f]{6}$/i.test(q.barva) ? q.barva.toLowerCase() : '#ffffff', seed: Math.round(cis(q.seed, 0, 1e9, 1)), civka: cis(q.civka, 10, 10000, 200), mez: cis(q.mez, 0, 1000, 200) }; }
    const VAR = (Array.isArray(o.varianty) ? o.varianty : []).filter(q => q && typeof q === 'object' && q.barvy && typeof q.barvy === 'object').slice(0, 12).map((q, i) => ({ nazev: txt(q.nazev, 'Varianta ' + (i + 1), 60), barvy: Object.fromEntries(P.latky.map(l => [l.id, q.barvy[l.id]]).filter(([, b]) => /^#[0-9a-f]{6}$/i.test(b)).map(([k, b]) => [k, b.toLowerCase()])) })); if (VAR.length) P.varianty = VAR;
    if (typeof o.id === 'string' && /^[\w-]{1,40}$/.test(o.id)) P.id = o.id; P.hotovo = (Array.isArray(o.hotovo) ? o.hotovo : []).filter(x => typeof x === 'string' && x.length < 400).slice(0, 5000); return P;
  }
  /** Odebere z projektu látku a všude ji nahradí jinou; mění jen odkazy na látky, ne stejně pojmenované klíče. */
  function odebratLatku(pr, id, nova) {
    const P = JSON.parse(JSON.stringify(pr)), z = v => (v === id ? nova : v); P.latky = P.latky.filter(l => l.id !== id); P.bloky.forEach(b => { b.barvy = b.barvy.map(m => [...new Set(m.map(z))]); });
    const r = P.rozl; r.latkaTroj = z(r.latkaTroj); for (const q of Object.values(r.zmeny || {})) if (q.l) q.l = q.l.map(z); for (const k of r.kola || []) if (k.typ === 'pas') { k.latka = z(k.latka); k.rohy = z(k.rohy); }
    for (const o of [P.prouzky, P.lem, P.zadni, ...P.okraje]) { o.latka = z(o.latka); if (o.rohy) o.rohy = z(o.rohy); } (P.varianty || []).forEach(v => { delete v.barvy[id]; }); return P;
  }
  /** Délka v jednotkách projektu: cm na desetiny milimetru, palce na šestnáctiny (≈ když nevychází). */
  function delkaText(v, j, bezJednotky) {
    if (j !== 'palce') { const x = Math.round(v * 10) / 100; return String(x).replace('.', ',') + (bezJednotky ? '' : ' cm'); }
    const p = v / 25.4, k = Math.round(p * 16), c = Math.floor(k / 16); let a = k % 16, b = 16; while (a && a % 2 === 0) { a /= 2; b /= 2; }
    return (Math.abs(p * 16 - k) > 0.02 ? '≈ ' : '') + (c || !a ? c : '') + (a ? (c ? ' ' : '') + a + '/' + b : '') + (bezJednotky ? '' : '″');
  }

  /** Nové barvy pro látky bez fotky: světlé látky dostanou světlé barvy sady. {id: barva}. */
  function obarvi(latky, barvy) {
    const sv = (a, b) => kontrast('#000000', b) - kontrast('#000000', a), L = latky.filter(l => l.vzor !== 'foto').sort((a, b) => sv(a.barva, b.barva)), S = barvy.slice().sort(sv), n = L.length, R = {};
    const smes = (h, k) => '#' + barva3(h).map(v => Math.round(v * (1 - Math.abs(k)) + (k > 0 ? 255 : 0) * Math.abs(k)).toString(16).padStart(2, '0')).join('');
    L.forEach((l, i) => { R[l.id] = n > S.length ? (i < S.length ? S[i] : smes(S[i % S.length], i % 2 ? 0.18 : -0.18)) : S[n === 1 ? 0 : Math.round(i * (S.length - 1) / (n - 1))]; }); return R;
  }
  const API = { smerNite, podleNite, odebratLatku, obarvi, medailon, pouziteV, blokyZeZbytku, ctiZbytky, textZbytky, znacky, obrysMm, rezDilu, vnitrniBod, maOblouk, zOblouku: KN.zOblouku, SMER, SMERV, smerovy, plocha, kladne, obal, teziste, delka, orez, prunik, konvexni, ocisti, naMm, otocBody, pokryti, delici, strom, kroky, klicCelku, maVsazeni, odber, sekce, sPridavkem, rez, vPruhu, rozlozLatku, vychozi, latka, sirkaUziti, defBloku, rozbor, bunky, sestav, nakup, zadniDil, kontrola, velikosti, vychazi, miry, sedi, pocetNaRozmer, rozrizni, spoj, prazdny, over, overDef, delkaText, hash, pouzite, kontrast, OTOCENI, STRIDANI, VZORY, LEM_NAVIC, SEV_ZADNI, nahoru, KROK };
  if (uzel) module.exports = API; else window.PATCH = API;
})();
