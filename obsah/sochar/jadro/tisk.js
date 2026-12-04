/* ============================================================
   sochar/jadro/tisk.js – příprava sochy k 3D tisku (bez DOM, běží i v node a ve workeru).
   Tisk má osu Z nahoru; v dílně je to osa Y (podložka = nejnižší Y).
   - srovnejDno: vrcholy pod rovinou se promítnou do roviny → stabilní rovné dno
   - duta: dutá socha se stěnou t a odtokovým otvorem z každé dutiny (voxelově, vzdálenost uvnitř vzdálenostní transformací)
   - previsy: třídy vrcholů 0 ok, 1 hraniční, 2 převis (potřebuje podpěry), 3 leží na podložce
   - hmotnost: plná a dutá socha pro běžné materiály
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  /**
   * Rovné dno: vše pod výškou vyska (mm od nejnižšího bodu) se srovná do roviny. Vrátí dotčené vrcholy;
   * dot.prelozene = počet trojúhelníků v rovině dna otočených nahoru (tenká část pod rovinou se zploštila na nulovou
   * tloušťku – horní plocha leží na spodní → doporučit Opravit síť / menší výšku).
   */
  function srovnejDno(sit, vyska) {
    const P = sit.poz, o = sit.obal(), y0 = o.min[1] + vyska, dot = [];
    for (let i = 0; i < sit.nV; i++) if (sit.vt[i].length && P[i * 3 + 1] < y0) { P[i * 3 + 1] = y0; dot.push(i); }
    const T = sit.tri, n = [0, 0, 0], tol = 1e-6 * Math.max(1, Math.abs(y0)); let prelozene = 0;
    for (let t = 0; t < sit.nT; t++) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === b) continue;
      if (Math.abs(P[a * 3 + 1] - y0) > tol || Math.abs(P[b * 3 + 1] - y0) > tol || Math.abs(P[c * 3 + 1] - y0) > tol) continue;
      sit.normalaT(t, n); if (n[1] > 0) prelozene++;
    }
    dot.prelozene = prelozene;
    return dot;
  }

  /** Plocha dna (mm²): trojúhelníky ležící v rovině nejnižšího bodu (± tol). */
  function plochaDna(sit, tol = 0.05) {
    const P = sit.poz, T = sit.tri, y0 = sit.obal().min[1], n = [0, 0, 0]; let s = 0;
    for (let t = 0; t < sit.nT; t++) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === b) continue;
      if (P[a * 3 + 1] - y0 > tol || P[b * 3 + 1] - y0 > tol || P[c * 3 + 1] - y0 > tol) continue;
      sit.normalaT(t, n); s += Math.hypot(n[0], n[1], n[2]) / 2;
    }
    return s;
  }

  /**
   * Dutá socha: stěna tloušťky t (mm), odtokový otvor průměru d (0 = bez) uprostřed dna, krok mřížky h.
   * Vrátí novou uzavřenou síť (vnější plocha + vnitřní plocha dutiny s obrácenými normálami).
   */
  function duta(sit, t, d, h, prubeh) {
    let n = dutaKrok(sit, t, d, Math.min(h, t / 3), prubeh, null);
    // nemanifoldní místo (stěna se sama dotkne) → jednou znovu s posunutou a jemnější mřížkou
    if (n.nT && !n.kontrola().uzavrena) { const n2 = dutaKrok(sit, t, d, Math.min(h, t / 3) * 0.85, prubeh, [0.31, 0.17, 0.23]); if (n2.nT && n2.kontrola().uzavrena) n = n2; }
    return n;
  }
  function dutaKrok(sit, t, d, h, prubeh, posun) {
    const RM = SCH.remesh, m = RM.mrizkaZeSite(sit, h, x => prubeh && prubeh(x * 0.5), posun);
    const { hod, nx, ny, nz, pocatek: o } = m, N = nx * ny * nz, sy = nx, sz = nx * ny;
    // vzdálenost uvnitř: v pásu přesná, dál chamferová vzdálenostní transformace (26 sousedů, 2 průchody)
    const pas = 1.6 * h, D = new Float32Array(N);
    for (let i = 0; i < N; i++) D[i] = hod[i] < 0 ? (-hod[i] < pas * 0.999 ? -hod[i] : Infinity) : 0;
    const off = [], w = [];
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy && !dz) continue;
      const k = dx + dy * sy + dz * sz; if (k < 0) { off.push(k); w.push(h * Math.hypot(dx, dy, dz)); }
    }
    for (let i = 0; i < N; i++) { if (D[i] === 0) continue; let v = D[i]; for (let q = 0; q < off.length; q++) { const j = i + off[q]; if (j >= 0) { const c = D[j] + w[q]; if (c < v) v = c; } } D[i] = v; }
    for (let i = N - 1; i >= 0; i--) { if (D[i] === 0) continue; let v = D[i]; for (let q = 0; q < off.length; q++) { const j = i - off[q]; if (j < N) { const c = D[j] + w[q]; if (c < v) v = c; } } D[i] = v; }
    if (prubeh) prubeh(0.6);
    // stěna: s < 0 a s > −t
    const r = d / 2, vys = new Float32Array(N);
    for (let id = 0; id < N; id++) { const s = hod[id] < 0 ? -D[id] : hod[id], v = Math.max(s, -s - t); vys[id] = v === 0 ? 1e-9 : v; }
    // dutiny = oblasti mimo materiál nespojené s okolím (flood fill zvenku); každá dostane vlastní odtokový otvor
    // svisle dolů z jejího nejnižšího místa až ven (dřív jeden otvor uprostřed obalu – mezi nohama postavy nic neprovrtal)
    const stav = new Uint8Array(N), fronta = new Int32Array(N);       // 1 = venku, 2+ = dutina
    let hl = 0, ko = 0;
    const pridej = id => { if (!stav[id] && vys[id] > 0) { stav[id] = 1; fronta[ko++] = id; } };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
      if (!i || !j || !k || i === nx - 1 || j === ny - 1 || k === nz - 1) pridej(i + j * sy + k * sz);
    const sousedni = (id, f) => { const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / sz);
      if (i > 0) f(id - 1); if (i < nx - 1) f(id + 1); if (j > 0) f(id - sy); if (j < ny - 1) f(id + sy); if (k > 0) f(id - sz); if (k < nz - 1) f(id + sz); };
    while (hl < ko) sousedni(fronta[hl++], pridej);
    const dutiny = [];
    for (let id = 0; id < N; id++) {
      if (stav[id] || !(vys[id] > 0)) continue;
      const c = dutiny.length + 2; let nej = id; hl = ko = 0; stav[id] = c; fronta[ko++] = id;
      while (hl < ko) { const x = fronta[hl++]; if (Math.floor(x / nx) % ny < Math.floor(nej / nx) % ny) nej = x; sousedni(x, q => { if (!stav[q] && vys[q] > 0) { stav[q] = c; fronta[ko++] = q; } }); }
      // z nejnižší vrstvy dutiny voxel nejblíž jejímu středu (otvor uprostřed dna dutiny)
      const jMin = Math.floor(nej / nx) % ny; let si = 0, sk = 0, sn = 0;
      for (let q = 0; q < ko; q++) { const x = fronta[q]; if (Math.floor(x / nx) % ny === jMin) { si += x % nx; sk += Math.floor(x / sz); sn++; } }
      si /= sn; sk /= sn; let nd = Infinity;
      for (let q = 0; q < ko; q++) { const x = fronta[q]; if (Math.floor(x / nx) % ny !== jMin) continue; const dd = (x % nx - si) ** 2 + (Math.floor(x / sz) - sk) ** 2; if (dd < nd) { nd = dd; nej = x; } }
      dutiny.push({ nej, voxelu: ko });
    }
    let otvoru = 0;
    if (r > 0) for (const du of dutiny) {
      if (du.voxelu < 2) continue;
      const i0 = du.nej % nx, j0 = Math.floor(du.nej / nx) % ny, k0 = Math.floor(du.nej / sz);
      let jv = j0; while (jv > 0 && stav[i0 + jv * sy + k0 * sz] !== 1) jv--;      // dolů až do vnějšího prostoru
      if (stav[i0 + jv * sy + k0 * sz] !== 1) continue;
      // poloměr podle šířky materiálu pod dnem dutiny (úzké chodidlo: plný otvor by odřízl špičku)
      const jm = Math.max(0, j0 - 1), sirka = (di, dk) => { let q = 0, i = i0, k = k0; while (i >= 0 && i < nx && k >= 0 && k < nz && stav[i + jm * sy + k * sz] !== 1) { i += di; k += dk; q++; } return q; };
      const rr = Math.min(r, Math.min(sirka(1, 0), sirka(-1, 0), sirka(0, 1), sirka(0, -1)) * h * 0.45);
      if (rr < h * 0.6) continue;
      const cx = o[0] + i0 * h, cz = o[2] + k0 * h, yHore = o[1] + j0 * h + h * 0.5, yDole = o[1] + (jv - 1) * h, ri = Math.ceil(rr / h) + 1;
      for (let k = Math.max(0, k0 - ri); k <= Math.min(nz - 1, k0 + ri); k++) for (let j = Math.max(0, jv - 1); j <= Math.min(ny - 1, j0 + 1); j++) for (let i = Math.max(0, i0 - ri); i <= Math.min(nx - 1, i0 + ri); i++) {
        const id = i + j * sy + k * sz, x = o[0] + i * h, y = o[1] + j * h, z = o[2] + k * h;
        const otv = Math.max(Math.hypot(x - cx, z - cz) - rr, y - yHore, yDole - y), v = Math.max(vys[id], -otv);
        vys[id] = v === 0 ? 1e-9 : v;
      }
      otvoru++;
    }
    const m2 = Object.assign({}, m, { hod: vys });
    // mřížka je jen jedna (posun by znamenal přepočet vzdáleností) → nemanifoldní místa rovnou rozdělit
    let nova = RM.sitZMrizky(m2);
    if (nova.nT && nova.kontrola().nemanifold) nova = RM.opravNemanifold(nova);
    if (prubeh) prubeh(0.85);
    const bvh = new SCH.Bvh(sit);
    RM.prenesAtributy(nova, sit, bvh, false, h * 2);
    nova.normaly();
    RM.vyrovnej(nova, bvh, 2, h * 1.2);
    SCH.topologie.opravDegenerovane(nova, null);
    SCH.topologie.kompaktuj(nova, []);
    nova.normaly();
    nova.dutiny = dutiny.filter(x => x.voxelu >= 2).length; nova.otvoru = otvoru;
    if (prubeh) prubeh(1);
    return nova;
  }

  /** Převisy: třída na vrchol. uhel = největší sklon bez podpěr od svislice (°). */
  function previsy(sit, uhel = 45) {
    const N = sit.nor, P = sit.poz, y0 = sit.obal().min[1], tr = new Uint8Array(sit.nV);
    const mez = -Math.cos((90 - uhel) * Math.PI / 180), hranice = mez * 0.7;
    let plochaPrevisu = 0, plocha = 0; const n = [0, 0, 0], T = sit.tri;
    for (let i = 0; i < sit.nV; i++) {
      if (P[i * 3 + 1] - y0 < 0.3) tr[i] = 3;
      else if (N[i * 3 + 1] < mez) tr[i] = 2;
      else if (N[i * 3 + 1] < hranice) tr[i] = 1;
    }
    for (let t = 0; t < sit.nT; t++) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === b) continue;
      sit.normalaT(t, n); const A = Math.hypot(n[0], n[1], n[2]) / 2; plocha += A;
      if (tr[a] === 2 && tr[b] === 2 && tr[c] === 2) plochaPrevisu += A;
    }
    return { tridy: tr, podil: plocha ? plochaPrevisu / plocha : 0, plochaPrevisu };
  }

  const MATERIALY = { pla: ['PLA', 1.24], petg: ['PETG', 1.27], abs: ['ABS', 1.04], asa: ['ASA', 1.07], tpu: ['TPU', 1.21], pryskyrice: ['Pryskyřice (SLA)', 1.15], sadra: ['Sádra', 1.6], bronz: ['Bronz (odlitek)', 8.8] };
  /** Plocha povrchu (mm²). */
  function plocha(sit) { const T = sit.tri, n = [0, 0, 0]; let s = 0; for (let t = 0; t < sit.nT; t++) { if (T[t * 3] === T[t * 3 + 1]) continue; sit.normalaT(t, n); s += Math.hypot(n[0], n[1], n[2]) / 2; } return s; }
  /** Hmotnost v g: plná socha a odhad duté se stěnou t (mm). */
  function hmotnost(sit, material = 'pla', t = 2) {
    const ro = (MATERIALY[material] || MATERIALY.pla)[1], V = Math.max(0, sit.objem()), A = plocha(sit);
    const Vd = Math.min(V, A * t * 0.95);
    return { plna: V / 1000 * ro, duta: Vd / 1000 * ro, objem: V, plocha: A };
  }

  SCH.tisk = { srovnejDno, plochaDna, duta, previsy, hmotnost, plocha, MATERIALY };
})();
