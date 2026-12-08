/* ============================================================
   organicke_lampy/stavba.js – stavba těles přes manifold-3d (bez DOM, běží i v node).
   Tělo = sjednocení tažených cest + čepy pat do podstavy; podstava duté těleso tištěné vzhůru nohama
   (strop na podložce) s hrdly pro čepy, přepážkou závaží, sloupky šroubů, otvory pro USB-C, vypínač a stmívač;
   víčko zespodu s kapsami nožiček. Dělení těla na tiskové díly: vcelku / půlky v rovině tvaru / úseky podél trasy
   (kužel ≤ max. úhel, díl stojí na řezu) / vodorovné řezy, když je tělo vyšší než tiskárna.
   postav(w, p, volby) → {sestava, dily, svetla, svetlaBody, o, cas, kalibrace}
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const G3D = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const K = uzel ? require('./jadro.js') : window.ORL;
  const STB = uzel ? require('./stabilizace.js') : window.ORL_STAB;
  const { sub, add, mul, dot, cross, len, norm, kolmo, smooth, mezi } = K.vec;
  const fmt = K.fmt;

  /* ---------------- pomocné sítě ---------------- */
  const naManifold = (w, s) => new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: Float32Array.from(s.poz), triVerts: Uint32Array.from(s.idx) }));
  /** Hrany nulové délky pryč: manifold počítá ve dvojité přesnosti, po převodu na Float32 mohou dva sousední vrcholy
      (spojené hranou) padnout na stejné místo → trojúhelníky s nulovou plochou. Taková hrana se sbalí (oba vrcholy se slijí,
      její dva trojúhelníky zmizí a jejich sousedé se spojí). Sbalit jde jen hranu, jejíž konce mají společné právě dva
      sousedy (protější vrcholy jejích dvou trojúhelníků) – jinak by vznikla nevarietní hrana; a v jednom průchodu jen hrany,
      jejichž okolí se nepřekrývají. Nepoužité vrcholy se vypustí. */
  function slijNuloveHrany(poz, idx, troj) {
    const stejne = (a, b) => poz[3 * a] === poz[3 * b] && poz[3 * a + 1] === poz[3 * b + 1] && poz[3 * a + 2] === poz[3 * b + 2];
    for (let kolo = 0; kolo < 6; kolo++) {
      const pary = [];
      for (let t = 0; t < idx.length; t += 3) for (let j = 0; j < 3; j++) { const a = idx[t + j], b = idx[t + (j + 1) % 3]; if (a < b && stejne(a, b)) pary.push([a, b]); }
      if (!pary.length) break;
      // sousedé jen těch vrcholů, kterých se páry týkají
      const sous = new Map();
      for (const [a, b] of pary) { if (!sous.has(a)) sous.set(a, new Set()); if (!sous.has(b)) sous.set(b, new Set()); }
      for (let t = 0; t < idx.length; t += 3) for (let j = 0; j < 3; j++) { const s = sous.get(idx[t + j]); if (s) { s.add(idx[t + (j + 1) % 3]); s.add(idx[t + (j + 2) % 3]); } }
      const zabrane = new Set(), nahrada = new Map();
      for (const [a, b] of pary) {
        const na = sous.get(a), nb = sous.get(b);
        if (zabrane.has(a) || zabrane.has(b) || [...na].some(v => zabrane.has(v)) || [...nb].some(v => zabrane.has(v))) continue;
        let spolecnych = 0; for (const v of na) if (nb.has(v)) spolecnych++;
        if (spolecnych !== 2) continue;
        nahrada.set(b, a); zabrane.add(a); zabrane.add(b);
      }
      if (!nahrada.size) break;
      const I = [], T = [];
      for (let t = 0; t < idx.length; t += 3) {
        const a = nahrada.get(idx[t]) ?? idx[t], b = nahrada.get(idx[t + 1]) ?? idx[t + 1], c = nahrada.get(idx[t + 2]) ?? idx[t + 2];
        if (a === b || b === c || a === c) continue;
        I.push(a, b, c); if (troj) T.push(troj[t / 3]);
      }
      idx = Uint32Array.from(I); if (troj) troj = Uint8Array.from(T);
    }
    // vypustit nepoužité vrcholy
    const nove = new Int32Array(poz.length / 3).fill(-1); let n = 0;
    for (let i = 0; i < idx.length; i++) if (nove[idx[i]] < 0) nove[idx[i]] = n++;
    if (n === poz.length / 3) return { poz, idx, troj };
    const P = new Float32Array(3 * n);
    for (let v = 0; v < nove.length; v++) if (nove[v] >= 0) { P[3 * nove[v]] = poz[3 * v]; P[3 * nove[v] + 1] = poz[3 * v + 1]; P[3 * nove[v] + 2] = poz[3 * v + 2]; }
    const I2 = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) I2[i] = nove[idx[i]];
    return { poz: P, idx: I2, troj };
  }
  /** Manifold → síť {poz, idx, objem, teles}. */
  function sit(m0, idOznacit) {
    const m = m0.simplify(1e-4);   // slije téměř nulové hrany po booleanech (méně degenerovaných trojúhelníků)
    const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties;
    // trojúhelníky z původního tělesa idOznacit (kostra stabilizace) → příznak 1 (náhled je obarví jinak)
    let troj = null;
    if (idOznacit != null) {
      troj = new Uint8Array(mesh.triVerts.length / 3);
      for (let r = 0; r < mesh.runOriginalID.length; r++) if (mesh.runOriginalID[r] === idOznacit) troj.fill(1, mesh.runIndex[r] / 3, mesh.runIndex[r + 1] / 3);
    }
    const poz = new Float32Array(vp.length / np * 3);
    for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
    const kusy = m.decompose();
    const teles = kusy.filter(x => x.volume() > 1e-2).length;
    kusy.forEach(x => x.delete && x.delete());
    const cista = slijNuloveHrany(poz, new Uint32Array(mesh.triVerts), troj);
    const out = { poz: cista.poz, idx: cista.idx, objem: m.volume(), plocha: m.surfaceArea(), teles };
    if (troj) out.troj = cista.troj;
    if (m !== m0) m.delete();
    return out;
  }
  /** Tištěný kolík (ne z filamentu, ne jen lepidlo)? */
  const tistenyKolik = tisk => tisk.spoj === 'kolik' || tisk.spoj === 'ctverec';
  /** Kolík nebo díra pro něj: kruh o poloměru r, u čtvercového kolíku čtverec stejné plochy (půlstrana r·√π/2 ≈ 0,886 r) –
      čtverec jde zasunout jen ve čtyřech polohách, díly se proti sobě nepootočí. pridavek = na stranu (vůle / 2, nebo −0,02). */
  const kolikSit = (tisk, P, T, r, l, pridavek) => (tisk.spoj === 'ctverec' ? valecSit(P, T, r * 0.8862 + pridavek, l, 4) : valecSit(P, T, r + pridavek, l));
  /** Válec (nebo hranol s n stěnami) z bodu P ve směru T délky l, poloměr r – vlastní síť (pro kolíky a díry v libovolném směru). */
  function valecSit(P, T, r, l, n = 24) {
    const U = norm(Math.abs(T[2]) < 0.9 ? kolmo([0, 0, 1], T) : kolmo([1, 0, 0], T)), V = cross(U, T);
    const ro = r / Math.cos(Math.PI / n), B = Array.from({ length: n }, (_, i) => [ro * Math.cos(2 * Math.PI * i / n), ro * Math.sin(2 * Math.PI * i / n)]);
    const kruh = Q => B.map(q => add(Q, add(mul(V, q[0]), mul(U, q[1]))));
    return K.sitZPrstencu({ kruhy: [kruh(P), kruh(add(P, mul(T, l)))], prof0: B, profN: B, hrot: null });
  }
  /** Otočení sítě do soustavy (V, U, T) s počátkem O: x = V, y = U, z = T. */
  function doSoustavy(poz, O, V, U, T) {
    const out = new Float32Array(poz.length);
    for (let i = 0; i < poz.length; i += 3) {
      const q = [poz[i] - O[0], poz[i + 1] - O[1], poz[i + 2] - O[2]];
      out[i] = dot(q, V); out[i + 1] = dot(q, U); out[i + 2] = dot(q, T);
    }
    return out;
  }
  /** Těžiště a objem uzavřené sítě (součet čtyřstěnů). */
  function teziste(poz, idx) {
    let V = 0, cx = 0, cy = 0, cz = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const a = 3 * idx[t], b = 3 * idx[t + 1], c = 3 * idx[t + 2];
      const v = (poz[a] * (poz[b + 1] * poz[c + 2] - poz[b + 2] * poz[c + 1]) - poz[a + 1] * (poz[b] * poz[c + 2] - poz[b + 2] * poz[c]) + poz[a + 2] * (poz[b] * poz[c + 1] - poz[b + 1] * poz[c])) / 6;
      V += v; cx += v * (poz[a] + poz[b] + poz[c]) / 4; cy += v * (poz[a + 1] + poz[b + 1] + poz[c + 1]) / 4; cz += v * (poz[a + 2] + poz[b + 2] + poz[c + 2]) / 4;
    }
    return { V, C: V ? [cx / V, cy / V, cz / V] : [0, 0, 0] };
  }

  /* ---------------- obrys podstavy ---------------- */
  /** Obrys podstavy [[x, y]…] proti směru hodinových ručiček (hvězdicový ke středu). Tvary s ostrými rohy / složitým obrysem
      se nejdřív postaví jako mnohoúhelník a pak převzorkují paprsky ze středu (stejný počet bodů pro vrstvenou síť). */
  const MEZE_ROZPETI = 80, MEZE_V = { vyska: 4 };
  const PLAST_KMENE = 2.5;   // kůra kořenové paty kolem podstavy (svislý plášť se svislými rýhami)
  /** Zaoblení horní hrany podstavy; u kořenů stromu žádné – kořenová pata navazuje až k horní ploše kmene. */
  const hranaP = p => (p.podstava.tvar === 'korenovy' ? 0 : p.podstava.hrana);
  const PUVODNI_PODSTAVY = ['kruh', 'elipsa', 'oblazek', 'koreny'];
  function obrysPodstavy(p, n = 160) {
    const ps = p.podstava, R = ps.prumer / 2, va = p.tvar.variace, hr = K.rng(p.tvar.seed * 41 + 3);
    const fazy = [hr(), hr(), hr(), hr()].map(x => 2 * Math.PI * x);
    const ampL = Array.from({ length: ps.laloku }, () => 0.75 + 0.5 * hr());
    const el = (a, b, th) => a * b / Math.hypot(b * Math.cos(th), a * Math.sin(th));
    const zPolygonu = P => Array.from({ length: n }, (_, i) => { const th = 2 * Math.PI * i / n, q = polomerObrysu(P, th); return [q * Math.cos(th), q * Math.sin(th)]; });
    const hk = K.rng((ps.seed || 1) * 97 + 11);
    if (ps.tvar === 'kamen') {
      // plát kamene: nepravidelný mnohoúhelník s rovnými lomy
      const m = 8, P = [];
      for (let i = 0; i < m; i++) { const a = 2 * Math.PI * (i + 0.3 * (hk() - 0.5)) / m, rr = 0.88 + 0.12 * hk(); P.push([rr * R * Math.cos(a), rr * R * ps.pomer * Math.sin(a)]); }
      // rohy lomu lehce otupit (vyhlazení poloměru přes sousedy) – žádné zdegenerované trojúhelníky u ostrých rohů
      const Z = zPolygonu(P), rz = Z.map(q => Math.hypot(q[0], q[1]));
      return Z.map((q, i) => { const r2 = 0.25 * rz[(i + n - 1) % n] + 0.5 * rz[i] + 0.25 * rz[(i + 1) % n]; return [q[0] * r2 / rz[i], q[1] * r2 / rz[i]]; });
    }
    if (ps.tvar === 'list') {
      // list: špička vpředu (+x), širší vzadu, krátký řapík
      const P = [];
      for (let i = 0; i < 200; i++) { const t = 2 * Math.PI * i / 200; P.push([R * Math.cos(t) * (Math.cos(t) > 0 ? 1 : 0.92), R * ps.pomer * Math.sin(t) * (1 - 0.38 * Math.cos(t)) * (1 - 0.25 * Math.pow(Math.max(0, Math.cos(t)), 6))]); }
      return zPolygonu(P);
    }
    if (ps.tvar === 'hexagon') {
      const P = Array.from({ length: 6 }, (_, i) => [R * Math.cos(Math.PI / 6 + i * Math.PI / 3), R * Math.sin(Math.PI / 6 + i * Math.PI / 3)]);
      return zPolygonu(P);
    }
    let kr = null;
    if (ps.tvar === 'oblazky') {
      // shluk oblázků: obal kruhů kolem středu (paprsek ze středu – nejvzdálenější průsečík)
      kr = [[0, 0, R * 0.62]];
      for (let i = 0; i < 5; i++) { const a = 2 * Math.PI * (i + 0.3 * hk()) / 5, d = R * (0.4 + 0.08 * hk()); kr.push([d * Math.cos(a), d * Math.sin(a) * ps.pomer, R * (0.42 + 0.12 * hk())]); }
    }
    const r = th => {
      if (ps.tvar === 'kruh') return R;
      if (kr) { const c = Math.cos(th), s2 = Math.sin(th); let m = 0; for (const [x, y, rr] of kr) { const b = x * c + y * s2, d2 = b * b - (x * x + y * y - rr * rr); if (d2 >= 0) m = Math.max(m, b + Math.sqrt(d2)); } return m; }
      if (ps.tvar === 'elipsa') return el(R, R * ps.pomer, th);
      if (ps.tvar === 'oblazek') return el(R, R * ps.pomer, th) * (1 + 0.045 * Math.sin(2 * th + fazy[0]) + 0.03 * Math.sin(3 * th + fazy[1]) + 0.02 * Math.sin(5 * th + fazy[2]));
      if (ps.tvar === 'polstar') return el(R, R * ps.pomer, th) * (1 + 0.06 * Math.sin(3 * th + fazy[0]) + 0.035 * Math.sin(5 * th + fazy[1]) + 0.02 * Math.sin(8 * th + fazy[2]));
      if (ps.tvar === 'parez') return R * (1 + 0.012 * Math.sin(41 * th + fazy[0]) + 0.008 * Math.sin(67 * th + fazy[1]) + 0.04 * Math.sin(2 * th + fazy[2]) + 0.025 * Math.sin(3 * th + fazy[3]));
      if (ps.tvar === 'lastura') { const v = 0.5 + 0.5 * Math.cos(th); return R * (0.8 + 0.2 * Math.pow(v, 0.55)) * (1 - 0.035 * Math.pow(Math.abs(Math.cos(4.5 * th)), 0.6) * v); }
      if (ps.tvar === 'terasy') return el(R, R * ps.pomer, th) * (1 + 0.05 * Math.sin(2 * th + fazy[0]) + 0.035 * Math.sin(3 * th + fazy[1]));
      if (ps.tvar === 'korenovy') return R * (1 + 0.03 * Math.sin(3 * th + fazy[0]) + 0.02 * Math.sin(5 * th + fazy[1]));
      // kořeny (laloky): hladké laloky (kosinus), mezi nimi mělké prohlubně
      const Lb = ps.laloku, x = Lb * th / (2 * Math.PI), i = Math.floor(x) % Lb, f = x - Math.floor(x);
      const a1 = ampL[i], a2 = ampL[(i + 1) % Lb], amp = a1 + (a2 - a1) * smooth(0.3, 0.7, f);
      return R * (0.82 + 0.18 * amp * (0.5 - 0.5 * Math.cos(2 * Math.PI * f)));
    };
    void va;
    return Array.from({ length: n }, (_, i) => { const th = 2 * Math.PI * i / n, q = r(th); return [q * Math.cos(th), q * Math.sin(th)]; });
  }
  /** Odsazení obrysu dovnitř o d po normálách (stejný počet bodů – pro vrstvenou síť). */
  function odsad(B, d) {
    const n = B.length;
    return B.map((q, i) => {
      const a = B[(i + n - 1) % n], b = B[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      return [q[0] - ty / l * d, q[1] + tx / l * d];
    });
  }
  /** Poloměr obrysu ve směru úhlu th (průsečík paprsku s obrysem). */
  function polomerObrysu(B, th) {
    const d = [Math.cos(th), Math.sin(th)];
    let best = 0;
    for (let i = 0; i < B.length; i++) {
      const a = B[i], b = B[(i + 1) % B.length], e = [b[0] - a[0], b[1] - a[1]];
      const den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-12) continue;
      const t = (a[0] * e[1] - a[1] * e[0]) / den, u = (a[0] * d[1] - a[1] * d[0]) / den;
      if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.max(best, t);   // tolerance: paprsek přesně vrcholem
    }
    return best;
  }
  /** Vrstvené těleso z obrysů [{z, B}] (stejný počet bodů, hvězdicové ke středu – dna vějířem). */
  function vrstvy(w, L) {
    const n = L[0].B.length, m = L.length, poz = [], idx = [];
    for (const v of L) for (const q of v.B) poz.push(q[0], q[1], v.z);
    const c0 = n * m; poz.push(0, 0, L[0].z, 0, 0, L[m - 1].z);
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = (i + 1) * n + (j + 1) % n, d = (i + 1) * n + j;
      idx.push(a, b, c, a, c, d);
    }
    const o = (m - 1) * n;
    for (let j = 0; j < n; j++) { idx.push(c0, (j + 1) % n, j); idx.push(c0 + 1, o + j, o + (j + 1) % n); }
    return naManifold(w, { poz, idx });
  }
  /** Odsazení horní hrany podstavy v dané výšce: oblouk tečně ke stěně do 45°, pak sražení 45° (tisk vzhůru nohama bez podpor);
      hexagon a kámen jen sražení 45°, terasy = svislé stupně střídané se sražením 45° (vrstevnice). */
  function hranaOdsazeni(p, z) {
    const ps = p.podstava, e = Math.min(hranaP(p), ps.vyska - p.viko.tloustka - 2);
    if (e <= 0.2) return 0;
    const z0 = ps.vyska - e, u = z - z0;
    if (u <= 0) return 0;
    if (ps.tvar === 'hexagon' || ps.tvar === 'kamen') return u;
    if (ps.tvar === 'terasy') { const n = 3, k = e / n, i = Math.min(n - 1, Math.floor(u / k)), v = u - i * k; return i * k / 2 + Math.max(0, v - k / 2); }
    const rho = e * 0.85, zA = rho * Math.SQRT1_2;
    if (u <= zA) return rho - Math.sqrt(Math.max(0, rho * rho - u * u));
    return rho * (1 - Math.SQRT1_2) + (u - zA);
  }
  /** Rytina na horní ploše podstavy podle tvaru (letokruhy pařezu, žilky listu, žebra lastury, vrstevnice, spáry oblázků, puklina kamene):
      lomené čáry [[x, y]…] – vyřežou se jako drážky 0,7 × 0,5 mm (tisk: plocha leží na podložce). */
  function vzorHorni(p, B) {
    const ps = p.podstava, R = ps.prumer / 2, hk = K.rng((ps.seed || 1) * 13 + 7), cary = [];
    const uvnitr = (x, y, m) => Math.hypot(x, y) < polomerObrysu(B, Math.atan2(y, x)) - m;
    const orez = car => { const out = []; let cur = []; for (const q of car) { if (uvnitr(q[0], q[1], hranaP(p) + 2)) cur.push(q); else { if (cur.length > 2) out.push(cur); cur = []; } } if (cur.length > 2) out.push(cur); return out; };
    if (ps.tvar === 'parez' || ps.tvar === 'korenovy') {   // letokruhy – u kořenů stromu je horní plocha řez kmenem
      for (let i = 1; i <= 9; i++) { const rr = R * (0.1 + 0.095 * i) * (0.96 + 0.08 * hk()), f = 2 * Math.PI * hk(); cary.push(...orez(Array.from({ length: 121 }, (_, j) => { const a = 2 * Math.PI * j / 120, q = rr * (1 + 0.04 * Math.sin(3 * a + f) + 0.02 * Math.sin(7 * a + f * 2)); return [q * Math.cos(a), q * Math.sin(a)]; }))); }
      cary.push(...orez(Array.from({ length: 30 }, (_, j) => [R * 0.15 + R * 0.7 * j / 29, R * 0.05 * Math.sin(j / 3)])));   // trhlina
    } else if (ps.tvar === 'list') {
      cary.push(...orez(Array.from({ length: 60 }, (_, j) => [-R + 2 * R * j / 59, 0])));
      for (let i = 1; i <= 6; i++) { const x0 = -R * 0.8 + R * 1.5 * i / 7; for (const s of [1, -1]) cary.push(...orez(Array.from({ length: 20 }, (_, j) => { const t = j / 19; return [x0 + R * 0.35 * t, s * R * ps.pomer * 0.85 * t * (1 - 0.3 * t)]; }))); }
    } else if (ps.tvar === 'lastura') {
      const H = [-R * 0.5, 0];
      for (let i = -4; i <= 4; i++) { const a = i * 0.32; cary.push(...orez(Array.from({ length: 40 }, (_, j) => [H[0] + R * 1.5 * j / 39 * Math.cos(a), H[1] + R * 1.5 * j / 39 * Math.sin(a)]))); }
    } else if (ps.tvar === 'terasy') {
      for (let i = 1; i <= 6; i++) { const k = 0.25 + 0.11 * i, f = 2 * Math.PI * hk(); cary.push(...orez(Array.from({ length: 121 }, (_, j) => { const a = 2 * Math.PI * j / 120, q = polomerObrysu(B, a) * k * (1 + 0.06 * Math.sin(2 * a + f) + 0.04 * Math.sin(5 * a + i)); return [q * Math.cos(a), q * Math.sin(a)]; }))); }
    } else if (ps.tvar === 'oblazky') {
      for (let i = 0; i < 6; i++) { const a = 2 * Math.PI * (i + 0.5) / 6; cary.push(...orez(Array.from({ length: 30 }, (_, j) => { const t = 0.25 + 0.75 * j / 29; return [Math.cos(a) * R * t + 3 * Math.sin(j / 4), Math.sin(a) * R * t]; }))); }
    } else if (ps.tvar === 'kamen') {
      let q = [-R * 0.6, -R * 0.2 * hk()]; const car = [q];
      for (let j = 0; j < 14; j++) { q = [q[0] + R * 0.09, q[1] + R * 0.08 * (hk() - 0.5)]; car.push(q); }
      cary.push(...orez(car));
    }
    return cary;
  }

  /* ---------------- kořenový systém (podstava „kořeny stromu“, nebari) ---------------- */
  /** Kořeny u paty stromu jako u bonsaje (nebari): z rozšířené paty kmene (podstava s elektronikou je kmen) vybíhají silné
      kořenové náběhy, plazí se po stole, jsou zploštělé (širší než vyšší), rychle se zužují a mizí pod „zemí“; boční kořeny
      odbočují pod ostrým úhlem a jsou výrazně tenčí (tloušťky podle Murrayova zákona r³ = r₁³ + r₂³), některé se kříží a srůstají.
      Vrací graf kořenů: polyline bodů {q, a (polovina šířky), b (výška)} – geometrii z něj dělá výšková mapa (vyskaKorenu). */
  function korenovySystem(p, L) {
    const ps = p.podstava, k = { pocet: ps.korPocet, vetveni: ps.korVetveni, rozpeti: ps.korRozpeti, tloustka: ps.korTloustka, zvlneni: ps.korZvlneni, ponor: ps.korPonor };
    const seed = ps.seed || 1, hr = K.rng(seed * 7919 + 13), N1 = K.sum(seed * 31 + 5, 60);
    const H0 = ps.vyska;   // kořenová pata sahá až k horní ploše kmene (hrana podstavy je ostrá, napojení je hladké)   // výška kořenové paty u kmene (tam začíná zaoblení hrany podstavy)
    const Rmax = Math.max(...L.B.map(q => Math.hypot(q[0], q[1]))), Rroz = Math.max(Rmax + 25, k.rozpeti / 2);
    const usek = 2;
    // úhly, kam kořen nesmí (USB-C, otvory v boku) – kořen se odsune stranou
    const zakaz = [];
    if (L.usb) zakaz.push({ a: L.usb.a, s: L.usb.w + 8 });
    if (L.bok) zakaz.push({ a: L.bok.a, s: L.bok.w + 8 });
    for (const q of L.otvory || []) if (q.misto === 'bok') zakaz.push({ a: q.a, s: Math.max(q.o.sirka || 10, q.o.vyska || 10) + 8 });
    const volny = (a, sirka) => { for (let it = 0; it < 12; it++) { let posun = 0; for (const z of zakaz) { const d = Math.atan2(Math.sin(a - z.a), Math.cos(a - z.a)), lim = (z.s / 2 + sirka) / (Rmax + 5); if (Math.abs(d) < lim) posun = (d >= 0 ? 1 : -1) * (lim - Math.abs(d) + 0.02); } if (!posun) break; a += posun; } return a; };
    const vetve = [], koreny = [], udalosti = [], dosed = [];
    for (let i = 0; i < k.pocet; i++) {
      const tl = 0.65 + 0.6 * hr(), r0 = k.tloustka / 2 * tl;   // různé tloušťky a délky
      const a = volny(2 * Math.PI * (i + 0.4 * (hr() - 0.5)) / k.pocet, r0 * 3.5), R0 = polomerObrysu(L.B, a);
      vetve.push({ P: [Math.cos(a) * (R0 - 2), Math.sin(a) * (R0 - 2)], smer: a + 0.45 * (hr() - 0.5), r: r0, L: (Rroz - R0) * (0.75 + 0.35 * tl * (0.7 + 0.4 * hr())), uroven: 0, nabeh: true });
    }
    let pocitadlo = 0;
    while (vetve.length && pocitadlo < 300) {
      const v = vetve.shift(); pocitadlo++;
      const n = Math.max(4, Math.ceil(v.L / usek)), body = [];
      let q = v.P.slice(), h = v.smer, r = v.r;
      const ofs = hr() * 40;
      const zanor = k.ponor && v.uroven === 0 && v.L > 45 && hr() < 0.5 ? [0.45 + 0.25 * hr(), 0] : null;
      if (zanor) zanor[1] = Math.min(0.92, zanor[0] + (10 + 8 * hr()) / v.L);
      // boční kořeny: odbočují postupně po délce, pod ostrým úhlem, výrazně tenčí
      const odbocky = [];
      if (v.uroven < k.vetveni && v.r >= 1.6 && v.L > 30) { const m = v.uroven ? 1 : 1 + (hr() < 0.6 ? 1 : 0); for (let j = 0; j < m; j++) odbocky.push(0.15 + 0.35 * (j + hr()) / m); }   // ne u konce – žádné rozvidlení do V
      for (let i = 0; i <= n; i++) {
        const t = i / n, s = v.L * t;
        const rr = r * (1 - 0.65 * Math.pow(t, 1.1));   // zúžení ke konci (pak zmizí pod „zemí“)
        // šířka a výška: zploštělý průřez (a ≈ 1,6 r, b ≈ 0,75 r), u kmene kořenový náběh až do výšky paty
        const fl = v.nabeh ? Math.exp(-s / 16) : 0, konec = smooth(0, 1, (1 - t) * v.L / 14);
        let a2 = rr * 1.2 * (1 + 0.7 * fl), b2 = (rr * 0.7 + (H0 - rr * 0.7) * Math.pow(fl, 1.5)) * (0.25 + 0.75 * konec);
        a2 *= 0.6 + 0.4 * konec;
        if (zanor) { const nor = smooth(0, 1, Math.min((t - zanor[0]) * v.L / 6, (zanor[1] - t) * v.L / 6) + 0.5); b2 *= 1 - 0.75 * nor; a2 *= 1 - 0.3 * nor; }
        if (konec < 0.02) b2 = 0;
        body.push({ q: q.slice(), h, s, t, r: rr, a: a2, b: b2, fl: Math.min(1, fl * 1.5) });
        if (b2 > 1.2) dosed.push(q.slice());
        for (const ob of odbocky) if (Math.abs(t - ob) < 0.5 / n) {
          const rc = rr * (0.55 + 0.15 * hr()), strana = hr() < 0.5 ? 1 : -1, rpo = Math.cbrt(rr ** 3 - rc ** 3);
          vetve.push({ P: q.slice(), smer: h + strana * (0.35 + 0.3 * hr()), r: rc, L: Math.max(18, v.L * (1 - t) * (0.45 + 0.3 * hr())), uroven: v.uroven + 1, nabeh: false });
          udalosti.push({ r: rr, r1: rpo, r2: rc });
          r = rpo / (1 - 0.65 * Math.pow(t, 1.1));
          h -= strana * 0.08;
        }
        // vlnění (dvě měřítka šumu), poloměr otáčení ≥ 3 × šířka; kořen se nevrací pod kmen
        const dh = 1.6 * k.zvlneni * (N1(ofs + s / 35) - N1(ofs + (s - usek) / 35)) + 0.4 * k.zvlneni * (N1(ofs + 9 + s / 9) - N1(ofs + 9 + (s - usek) / 9)), lim = usek / (3 * Math.max(1.2, rr));
        h += Math.max(-lim, Math.min(lim, dh));
        const aq = Math.atan2(q[1], q[0]), dq = Math.hypot(q[0], q[1]) - polomerObrysu(L.B, aq);
        if (dq < 14 && i > 2) { const dout = Math.atan2(Math.sin(aq - h), Math.cos(aq - h)); h += Math.sign(dout) * Math.min(Math.abs(dout), 0.2 * (1 - dq / 14)); }
        q = [q[0] + Math.cos(h) * usek, q[1] + Math.sin(h) * usek];
      }
      koreny.push({ body, uroven: v.uroven });
    }
    return { koreny, dosed, cary: koreny.map(kk => kk.body.map(x => x.q)), H0, udalosti, zakaz, vetvi: pocitadlo };
  }
  /** Výšková mapa kořenové paty nad stolem: kořenové náběhy (profil s hřbetem a konkávními boky do stolu), kořenová pata kmene,
      měkké sjednocení (srůstání), boulovitý povrch a rýhy kůry podél kořenů. Funkce výšky je v každém bodě jediná → těleso
      {0 ≤ z ≤ h(x, y)} nemá žádný převis (tiskne se dnem na podložce). */
  function vyskaKorenu(p, L, KS, krok = 1) {
    const seed = p.podstava.seed || 1, kb = 1.4, prah = 0.35;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const kk of KS.koreny) for (const b of kk.body) { x0 = Math.min(x0, b.q[0] - b.a); y0 = Math.min(y0, b.q[1] - b.a); x1 = Math.max(x1, b.q[0] + b.a); y1 = Math.max(y1, b.q[1] + b.a); }
    for (const q of L.B) { x0 = Math.min(x0, q[0] - 25); y0 = Math.min(y0, q[1] - 25); x1 = Math.max(x1, q[0] + 25); y1 = Math.max(y1, q[1] + 25); }
    x0 = Math.floor(x0) - 2; y0 = Math.floor(y0) - 2;
    const nx = Math.ceil((x1 + 2 - x0) / krok) + 1, ny = Math.ceil((y1 + 2 - y0) / krok) + 1;
    const S = new Float64Array(nx * ny), loc = new Float32Array(nx * ny), oznac = new Int32Array(nx * ny).fill(-1);
    // průřez kořene: daleko od kmene oblý „kmínek“ se strmými boky (leží na stole), u kmene trojúhelníkový náběh s hřbetem
    const prof = (u, fl) => (u >= 1 ? 0 : (1 - fl) * Math.pow(1 - Math.pow(u, 2.2), 0.6) + fl * Math.pow(1 - u, 1.15) * (1 + 0.6 * u));
    KS.koreny.forEach((kk, ik) => {
      const B = kk.body, dotcene = [];
      for (let i = 1; i < B.length; i++) {
        const A = B[i - 1], C = B[i];
        if (A.b <= 0 && C.b <= 0) continue;
        const am = Math.max(A.a, C.a);
        const ix0 = Math.max(0, Math.floor((Math.min(A.q[0], C.q[0]) - am - x0) / krok)), ix1 = Math.min(nx - 1, Math.ceil((Math.max(A.q[0], C.q[0]) + am - x0) / krok));
        const iy0 = Math.max(0, Math.floor((Math.min(A.q[1], C.q[1]) - am - y0) / krok)), iy1 = Math.min(ny - 1, Math.ceil((Math.max(A.q[1], C.q[1]) + am - y0) / krok));
        const ex = C.q[0] - A.q[0], ey = C.q[1] - A.q[1], l2 = ex * ex + ey * ey || 1e-9, ll = Math.sqrt(l2), flA = A.fl || 0, flC = C.fl || 0;
        for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
          const x = x0 + ix * krok, y = y0 + iy * krok, f = Math.max(0, Math.min(1, ((x - A.q[0]) * ex + (y - A.q[1]) * ey) / l2));
          const px = A.q[0] + ex * f, py = A.q[1] + ey * f, d = Math.hypot(x - px, y - py), a = A.a + (C.a - A.a) * f, b = A.b + (C.b - A.b) * f;
          if (d >= a || b <= 0) continue;
          const u = d / a, bok = ((x - A.q[0]) * -ey + (y - A.q[1]) * ex) / ll;   // znaménková vzdálenost napříč
          const kura = 1 - 0.07 * (0.5 + 0.5 * Math.cos(2 * Math.PI * bok / Math.max(1.6, a * 0.42))) * (1 - u * u);   // rýhy kůry podél kořene
          const hh = b * prof(u, flA + (flC - flA) * f) * kura, j = iy * nx + ix;
          if (oznac[j] !== ik) { oznac[j] = ik; loc[j] = 0; dotcene.push(j); }
          if (hh > loc[j]) loc[j] = hh;
        }
      }
      for (const j of dotcene) if (loc[j] > 0) S[j] += Math.expm1(loc[j] / kb);
    });
    // kořenová pata kmene: rychle klesá do údolí mezi kořeny; u USB-C a otvorů v boku chybí (zástrčka projde)
    const brana = th => { let g = 1; for (const z of KS.zakaz) { const d = Math.abs(Math.atan2(Math.sin(th - z.a), Math.cos(th - z.a))) * (polomerObrysu(L.B, z.a) + 4), w = z.s / 2; g = Math.min(g, smooth(w, w + 6, d)); } return g; };
    const N2 = K.rng(seed * 101 + 7), fz = Array.from({ length: 8 }, () => 2 * Math.PI * N2());
    // blízkost hlavních kořenů (úhel u paty): tam se kmen rozšiřuje pozvolna (náběh), mezi kořeny spadne strmě do údolí
    const starty = KS.koreny.filter(kk => kk.uroven === 0).map(kk => ({ a: Math.atan2(kk.body[0].q[1], kk.body[0].q[0]), w: kk.body[0].a }));
    const blizkoKorene = th => { let g = 0; for (const st of starty) { const d = Math.atan2(Math.sin(th - st.a), Math.cos(th - st.a)) * (polomerObrysu(L.B, st.a) + 3); g = Math.max(g, Math.exp(-((d / (st.w * 0.9)) ** 2))); } return g; };
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const x = x0 + ix * krok, y = y0 + iy * krok, th = Math.atan2(y, x), d = Math.hypot(x, y) - polomerObrysu(L.B, th);
      // pata kmene: od kůry kmene (plášť 2,5 mm) konkávně do stolu – u kořenů pozvolna (náběh), mezi nimi strmě do údolí
      const g = blizkoKorene(th), dd = d - PLAST_KMENE;
      const pata = (KS.H0 + prah) * (dd <= 0 ? 1 : Math.exp(-dd / (2.5 + 8 * g * g + 0.6 * Math.sin(5 * th + fz[0]))) * (0.88 + 0.12 * Math.sin(7 * th + fz[5]))) * brana(th);
      const j = iy * nx + ix;
      if (pata > 0.05) S[j] += Math.expm1(pata / kb);
    }
    const h = new Float32Array(nx * ny);
    for (let j = 0; j < nx * ny; j++) {
      if (!(S[j] > 0)) continue;
      const x = x0 + (j % nx) * krok, y = y0 + Math.floor(j / nx) * krok;
      const syrove = kb * Math.log1p(S[j]);
      let v = syrove - 0.4 * (1 - smooth(2, 4, syrove));   // slabé příspěvky (okraje měkkého sjednocení) pod práh – žádné tenké „kaluže“
      if (v <= 0) continue;
      // boulovitý povrch (hladký 2D šum ze sinusovek), na hřbetech víc než u stolu
      const bul = 0.045 * (Math.sin(x * 0.21 + fz[1]) * Math.sin(y * 0.19 + fz[2]) + 0.6 * Math.sin(x * 0.47 + y * 0.31 + fz[3]) + 0.4 * Math.sin(-x * 0.37 + y * 0.53 + fz[4]));
      const dk = Math.hypot(x, y) - polomerObrysu(L.B, Math.atan2(y, x));
      v *= 1 + bul * Math.min(1, v / 3) * smooth(1.5, 6, dk);
      h[j] = Math.min(KS.H0 + prah, v);   // nad horní plochu kmene nic nevyčnívá (rovný, čistý okraj; síť se pak sníží o práh)
    }
    return { h, nx, ny, x0, y0, krok, prah };
  }
  /** Uzavřená síť „terénu“ nad obdélníkem mapy: horní plocha z = h − prah (mimo kořeny pod stolem), svislé boky, dno na z = −2;
      rovina stolu z = 0 ji pak ořízne – obrys kořenů vznikne na šikmé ploše bez svislého lemu. */
  function sitVyskoveMapy(M) {
    const { h, nx, ny, x0, y0, krok, prah } = M, poz = [], idx = [];
    for (let j = 0; j < nx * ny; j++) poz.push(x0 + (j % nx) * krok, y0 + Math.floor(j / nx) * krok, h[j] > 0 ? h[j] - prah : -prah - 0.3);
    for (let iy = 0; iy < ny - 1; iy++) for (let ix = 0; ix < nx - 1; ix++) {
      const a = iy * nx + ix, b = a + 1, c = a + nx + 1, d = a + nx;
      if (Math.abs(poz[3 * a + 2] - poz[3 * c + 2]) < Math.abs(poz[3 * b + 2] - poz[3 * d + 2])) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d);
    }
    // obvod (proti směru hodin při pohledu shora) a dno
    const obvod = [];
    for (let ix = 0; ix < nx - 1; ix++) obvod.push(ix);
    for (let iy = 0; iy < ny - 1; iy++) obvod.push(iy * nx + nx - 1);
    for (let ix = nx - 1; ix > 0; ix--) obvod.push((ny - 1) * nx + ix);
    for (let iy = ny - 1; iy > 0; iy--) obvod.push(iy * nx);
    const o = poz.length / 3;
    for (const j of obvod) poz.push(poz[3 * j], poz[3 * j + 1], -2);
    const m = obvod.length;
    for (let i = 0; i < m; i++) { const a = obvod[i], b = obvod[(i + 1) % m], a0 = o + i, b0 = o + (i + 1) % m; idx.push(a, a0, b0, a, b0, b); }
    const st = poz.length / 3; poz.push(x0 + (nx - 1) * krok / 2, y0 + (ny - 1) * krok / 2, -2);
    for (let i = 0; i < m; i++) idx.push(st, o + (i + 1) % m, o + i);
    return { poz, idx };
  }

  /* ---------------- difuzor (krytka drážky) ---------------- */
  /** Průřez krytky drážky [[x, h]…] (h = výška nad podložkou, deska líc dolů): deska v otvoru drážky zarovnaná s okrajem,
      dvě nožky podél stěn; u drážky se zámkem zobáčky pod přesahem (zaklapnutí), jinak nožky s mírným přesahem (na tlak).
      Tiskne se rovně naplocho z průsvitného PETG a do drážky se vtlačí – ohýbá se stejně jako pásek naplocho. */
  function profilDifuzoru(p, dr, vule = p.difuzor.vule) {
    const t = p.difuzor.tloustka, wo = dr.otvor / 2 - vule, noha = 0.9;
    const dno = dr.zap - 0.25;   // nožky nesmí sáhnout na zdroj
    let P;
    if (dr.zamek) {
      const h1 = dr.lipT, h2 = dr.lipT + dr.lipE, wi = dr.otvor / 2 + dr.lipE - vule, hz = Math.min(dno, h2 + 0.6);
      P = [[wo, 0], [wo, h1], [wi, h2], [wi, Math.min(hz, h2 + 0.3)], [wo - noha, hz], [wo - noha, t]];
    } else {
      const hz = Math.min(dno, t + 1.6);
      P = [[wo, 0], [wo, hz - 0.5], [wo + 0.12, hz - 0.25], [wo - noha, hz], [wo - noha, t]];
    }
    // celý obrys proti směru hodin: pravá půlka zdola nahoru, levá zrcadlem
    const L = P.slice().reverse().map(q => [-q[0], q[1]]);
    return P.concat(L);
  }
  /** Pásky difuzoru: rovné výtlačky profilu, délka = úsek světla (dělí se podle podložky). */
  function paskyDifuzoru(w, p, sitC, dr, k, vule) {
    const CS = w.CrossSection, prof = profilDifuzoru(p, dr, vule), cs = k(new CS([prof], 'Positive'));
    const maxL = Math.max(60, Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY) - 10), out = [];
    sitC.cesty.forEach(c => {
      if (!c.svetlo) return;
      for (const car of K.caryCesty(c, p, dr, 2)) {
        if (car.L < 5) continue;
        const kusu = Math.ceil(car.L / maxL);
        for (let i = 0; i < kusu; i++) {
          const L = car.L / kusu;
          out.push({ m: k(k(cs.extrude(L)).rotate([90, 0, 0])), L, jmeno: c.jmeno + (car.strana ? ` ${car.strana}` : '') + (kusu > 1 ? ` (${i + 1}/${kusu})` : '') });
        }
      }
    });
    return out;
  }

  /* ---------------- průchody zdroje u paty a kanál v podstavě (zdroj v jednom kuse) ---------------- */
  /** Parametry průchodu podle zdroje: štěrbina ws (napříč, podél V drážky) × ts (ve směru U), ohyb za průchodem Rb, délka zkroucení Lt,
      šířka kanálu g (zdroj nastojato), zda jde řetězit do jednoho kusu a proč ne. */
  function parametryPruchodu(p) {
    const z = p.zdroj, v = z.vule;
    // výška štěrbiny: 0 = podle výšky zdroje; vlastní hodnota pro pásky s klenutým krytem, které mají mělčí drážku (nižší „Výška“), ale v patě musí projít celé
    const ts = (h) => z.vyskaSterbiny > 0 ? z.vyskaSterbiny : h;
    if (z.druh === 'pasek') return { ws: z.sirka + 2 * v, ts: ts(z.vyska + v + 0.3), Rb: Math.max(z.rmin, 4), Lt: Math.max(3 * z.sirka, 12), g: z.vyska + 2 * 0.4, Rk: z.rmin, retez: true };
    if (z.druh === 'retez') return { ws: z.kulicka + 0.6, ts: z.kulicka + 0.6, Rb: 3, Lt: 0, g: z.kulicka + 0.8, Rk: 3, retez: true };
    if (z.druh === 'neon') return { ws: z.sirka + 2 * v, ts: ts(z.vyska + v + 0.3), Rb: z.ohyb === 'bok' ? z.rminJiny : z.rmin, Lt: 0, g: z.sirka + 0.8, Rk: z.rmin, retez: false,
      duvod: `Neon Flex: v podstavě by se musel ohnout přes svítící plochu na R ≥ ${fmt(z.ohyb === 'bok' ? z.rminJiny : z.rmin, 0)} mm – je jen průchod štěrbinou, kanál ne` };
    return { ws: z.prumer + 2 * v, ts: z.prumer + 2 * v, Rb: z.rmin, Lt: 0, g: z.prumer + 1, Rk: z.rmin, retez: false,
      duvod: 'LED vlákna mají pevnou délku s pájecími konci – do jednoho kusu nejdou; průchod je štěrbina pro vlákno, vodiče vedou dutinou' };
  }
  /** Úseky světla s konci u podstavy: {cesta, beh, vstup: {pata, sg}, vystup | null}; jedenKus = všechny úseky mají oba konce u paty. */
  function useyUPaty(p, sitC, dr, paty) {
    const out = [], mimo = [];
    const pata = (ci, konec) => paty.findIndex(q => q.cesta === ci && q.konec === konec);
    sitC.cesty.forEach((c, ci) => {
      if (!c.svetlo) return;
      const zac = c.nohaZ ? pata(ci, false) : -1, kon = c.nohaK ? pata(ci, true) : -1;
      if (zac < 0) { mimo.push(c.jmeno); return; }
      if (c.obe && c.otocka) out.push({ cesta: ci, jmeno: c.jmeno, vstup: { pata: zac, sg: 1 }, vystup: { pata: zac, sg: -1 } });
      else if (c.obe && kon >= 0) for (const sg of [1, -1]) out.push({ cesta: ci, jmeno: `${c.jmeno} ${sg > 0 ? 'A' : 'B'}`, vstup: { pata: zac, sg }, vystup: { pata: kon, sg } });
      else if (kon >= 0) out.push({ cesta: ci, jmeno: c.jmeno, vstup: { pata: zac, sg: 1 }, vystup: { pata: kon, sg: 1 } });
      else out.push({ cesta: ci, jmeno: c.jmeno, vstup: { pata: zac, sg: 1 }, vystup: null });
    });
    return { useky: out, mimo };
  }
  /** Kanál pro zdroj v jednom kuse: pořadí úseků (nejkratší obejití od napájení a zpět), hermitovské oblouky mezi pahýly průchodů. */
  /** Kanál zdroje v jednom kuse: nejdřív pahýly průchodů na stranu dál od ostatních pat (dosavadní pravidlo); když se kanály
      kříží, zkusí pahýly ven od středu podstavy (u mnoha pat na malém kruhu by vnitřní pahýly vedly všechny kanály středem). */
  function kanal(p, sitC, dr, paty, B, Pw, dirPw) {
    const a = kanalPravidlem(p, sitC, dr, paty, B, Pw, dirPw, 'mezera');
    if (!a.jedenKus || !a.krizeni) return a;
    const b = kanalPravidlem(p, sitC, dr, paty, B, Pw, dirPw, 'ven');
    return b.jedenKus && (b.krizeni < a.krizeni || (b.krizeni === a.krizeni && b.delkaKanalu < a.delkaKanalu)) ? b : a;
  }
  function kanalPravidlem(p, sitC, dr, paty, B, Pw, dirPw, pravidlo) {
    const pp = parametryPruchodu(p), ps = p.podstava;
    const { useky, mimo } = useyUPaty(p, sitC, dr, paty);
    const prochody = [];   // průchody (štěrbiny) u všech drážek, které končí u paty
    for (const [i, pa] of paty.entries()) {
      if (!sitC.cesty[pa.cesta].svetlo) continue;
      const yS = K.rozborPrurezu(p, dr, pa.r, pa.obe).ySvetla;
      for (const sg of pa.obe ? [1, -1] : [1]) {
        const e = [pa.U[0] * sg, pa.U[1] * sg], c = [pa.P[0] + e[0] * yS, pa.P[1] + e[1] * yS];
        prochody.push({ pata: i, sg, c, e, V: [-e[1], e[0]], ws: pp.ws, ts: pp.ts });
      }
    }
    const najdiPr = q => prochody.find(x => x.pata === q.pata && x.sg === q.sg);
    const Lp = pp.Rb + pp.Lt + 2;
    // směr pahýlu: zdroj se pod hrdlem ohne naplocho na jednu, nebo druhou stranu – volí se strana dál od ostatních pat
    for (const pr of prochody) {
      const mezera = d => Math.min(...paty.map(pa => Math.hypot(pr.c[0] + d[0] * Lp - pa.P[0], pr.c[1] + d[1] * Lp - pa.P[1]) - pa.rp - 2.4));
      const ven = (pr.e[0] * pr.c[0] + pr.e[1] * pr.c[1]) >= 0 ? pr.e.slice() : [-pr.e[0], -pr.e[1]], dovnitr = [-ven[0], -ven[1]];
      const steny = d => { const x = pr.c[0] + d[0] * Lp, y = pr.c[1] + d[1] * Lp; return polomerObrysu(B, Math.atan2(y, x)) - ps.stena - Math.hypot(x, y); };
      if (pravidlo === 'ven' && steny(ven) > pp.g / 2 + 2 && mezera(ven) > pp.g / 2 + 1) pr.d = ven;
      else if (pravidlo === 'ven') pr.d = mezera(dovnitr) > mezera(ven) + 1 ? dovnitr : ven;
      else if (mezera([-pr.e[0], -pr.e[1]]) > mezera(pr.e) + 1) pr.d = [-pr.e[0], -pr.e[1]]; else pr.d = pr.e.slice();
    }
    const pahyl = pr => [pr.c[0] + pr.d[0] * Lp, pr.c[1] + pr.d[1] * Lp];
    const out = { pp, prochody, useky, mimo, jedenKus: false, segmenty: [], poradi: [], Lp, duvod: pp.duvod || '', pravidlo };
    const dvoj = useky.filter(u => u.vystup), jedno = useky.filter(u => !u.vystup);
    if (!pp.retez) return out;
    if (!useky.length) { out.duvod = 'Žádný úsek světla nezačíná u paty.'; return out; }
    if (mimo.length) { out.duvod = `Úseky ${mimo.join(', ')} nezačínají u podstavy (rozvětvení) – do jednoho kusu nejdou.`; return out; }
    if (jedno.length && useky.length > 1) { out.duvod = 'S jednou drážkou končí zdroj na špičce jazyka a do dalšího jazyka se nedostane – v jednom kuse jen s vedením tam a zpět.'; out.potrebaTamZpet = true; return out; }
    // pořadí a orientace: hrubou silou do 7 úseků, jinak hladově
    const n = dvoj.length, koncovy = jedno[0] || null;
    const body = u => [pahyl(najdiPr(u.vstup)), pahyl(najdiPr(u.vystup))];
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    // kandidáti pořadí podle přímé vzdálenosti (nejlepších 40), pak první, jehož kanály se nekříží
    const kand = [], vzdy = [];
    const zkus = (poradi, ori) => {
      let x = Pw, d = 0;
      for (let i = 0; i < poradi.length; i++) { const [a, b] = body(dvoj[poradi[i]]), [vs, vy] = ori[i] ? [b, a] : [a, b]; d += dist(x, vs); x = vy; }
      d += koncovy ? dist(x, pahyl(najdiPr(koncovy.vstup))) : dist(x, Pw);
      if (kand.length < 40 || d < kand[kand.length - 1].d) {
        kand.push({ d, poradi: poradi.slice(), ori: ori.slice() }); kand.sort((u, v) => u.d - v.d); if (kand.length > 40) kand.pop();
      }
    };
    if (n <= 7) {
      const perm = (a, k) => { if (k === a.length) { for (let m = 0; m < 1 << n; m++) zkus(a, a.map((_, i) => (m >> i) & 1)); return; } for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; perm(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; } };
      perm([...Array(n).keys()], 0);
    } else {
      // nad 7 úseků: hladové pořadí z každého začátku a orientace, pak 2-opt (obrácení úseku pořadí = obrácení orientací v něm)
      // a přepínání orientace jednotlivých úseků, dokud se trasa zkracuje; nejlepší kandidáti jdou do kontroly křížení
      const delka = (por, ori) => {
        let x = Pw, d = 0;
        for (let i = 0; i < por.length; i++) { const [a, b] = body(dvoj[por[i]]), [vs, vy] = ori[i] ? [b, a] : [a, b]; d += dist(x, vs); x = vy; }
        return d + (koncovy ? dist(x, pahyl(najdiPr(koncovy.vstup))) : dist(x, Pw));
      };
      const opt2 = (por, ori) => {
        let d = delka(por, ori), lepsi = true, kol = 0;
        while (lepsi && kol++ < 60) {
          lepsi = false;
          for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
            const p2 = por.slice(0, i).concat(por.slice(i, j + 1).reverse(), por.slice(j + 1));
            const o2 = ori.slice(0, i).concat(ori.slice(i, j + 1).reverse().map(x => 1 - x), ori.slice(j + 1));
            const d2 = delka(p2, o2);
            if (d2 < d - 1e-9) { por = p2; ori = o2; d = d2; lepsi = true; }
          }
          for (let i = 0; i < n; i++) { const o2 = ori.slice(); o2[i] = 1 - o2[i]; const d2 = delka(por, o2); if (d2 < d - 1e-9) { ori = o2; d = d2; lepsi = true; } }
        }
        return [por, ori];
      };
      // původní hladové pořadí od napájení se vyzkouší vždy (výsledek nemůže být horší než dřív)
      {
        const zbyva = new Set(dvoj.keys()), por = [], ori = []; let x = Pw;
        while (zbyva.size) { let b = null; for (const i of zbyva) for (const o of [0, 1]) { const [a, c] = body(dvoj[i]), s2 = o ? c : a, d = dist(x, s2); if (!b || d < b.d) b = { i, o, d, e: o ? a : c }; } por.push(b.i); ori.push(b.o); zbyva.delete(b.i); x = b.e; }
        vzdy.push({ d: delka(por, ori), poradi: por, ori });
        const [p2, o2] = opt2(por, ori); vzdy.push({ d: delka(p2, o2), poradi: p2, ori: o2 });
      }
      for (let s0 = 0; s0 < n; s0++) for (const o0 of [0, 1]) {
        const zbyva = new Set(dvoj.keys()), por = [s0], ori = [o0]; zbyva.delete(s0);
        let x = body(dvoj[s0])[o0 ? 0 : 1];
        while (zbyva.size) { let b = null; for (const i of zbyva) for (const o of [0, 1]) { const [a, c] = body(dvoj[i]), s2 = o ? c : a, d = dist(x, s2); if (!b || d < b.d) b = { i, o, d, e: o ? a : c }; } por.push(b.i); ori.push(b.o); zbyva.delete(b.i); x = b.e; }
        zkus(por, ori);
        const [p2, o2] = opt2(por, ori);
        zkus(p2, o2);
      }
      // pořadí po obvodu (sousední paty za sebou) ve všech orientacích – kanály pak nevedou středem
      const uhly = dvoj.map((u, i) => { const [a, b] = body(u); return { i, a: Math.atan2(a[1] + b[1], a[0] + b[0]) }; }).sort((x, y) => x.a - y.a).map(x => x.i);
      for (let s0 = 0; s0 < n; s0++) for (const smer of [1, -1]) {
        const por = Array.from({ length: n }, (_, k2) => uhly[((s0 + smer * k2) % n + n) % n]);
        for (let m = 0; m < 1 << n; m++) zkus(por, por.map((_, i) => (m >> i) & 1));
      }
    }
    // oblouky o poloměru Rk (Dubinsova cesta oblouk–přímka–oblouk): zdroj nastojato se v kanálu ohne naplocho nejvýš na Rk
    const Rk = Math.max(pp.Rk * 1.2, 6);
    out.Rk = Rk;
    // objíždění hrdel pat: když cesta vede těsně kolem paty, vloží se průjezdní bod na kružnici kolem ní
    const vule = pa => pa.rp + 2.4 + p.tisk.vuleSpoje + pp.g / 2 + 1.5;
    const cesta = (A, a0, Bp, a1, hloubka = 0) => {
      const b = dubins(A, a0, Bp, a1, Rk);
      if (hloubka > 3) return b;
      const delkaB = bb => bb.reduce((s2, q, i) => s2 + (i ? Math.hypot(q[0] - bb[i - 1][0], q[1] - bb[i - 1][1]) : 0), 0);
      for (const pa of paty) {
        const r = vule(pa);
        const blizko = b.findIndex((q, i) => i > 2 && i < b.length - 3 && Math.hypot(q[0] - pa.P[0], q[1] - pa.P[1]) < r);
        if (blizko < 0) continue;
        const q = b[blizko], dx = q[0] - pa.P[0], dy = q[1] - pa.P[1], l = Math.hypot(dx, dy) || 1;
        const W = [pa.P[0] + dx / l * (r + Rk * 0.5), pa.P[1] + dy / l * (r + Rk * 0.5)];
        const tW = Math.atan2(Bp[1] - A[1], Bp[0] - A[0]);
        const sm = [Math.cos(tW), Math.sin(tW)], kolm = [-dy / l, dx / l], aW = Math.atan2(kolm[1] * Math.sign(kolm[0] * sm[0] + kolm[1] * sm[1] || 1), kolm[0] * Math.sign(kolm[0] * sm[0] + kolm[1] * sm[1] || 1));
        const obj = cesta(A, a0, W, aW, hloubka + 1).concat(cesta(W, aW, Bp, a1, hloubka + 1).slice(1));
        return delkaB(obj) < 2.5 * delkaB(b) + 40 ? obj : b;   // objížďka jen rozumně dlouhá – jinak zůstane a Kontrola upozorní
      }
      return b;
    };
    // konce zdroje u napájení vedle sebe (dva souběžné kanály), aby se kanál tam a zpět nepřekrýval
    const kolmo = [-dirPw[1], dirPw[0]], odstup = pp.g / 2 + 1.2 + 1.5;
    const Pw1 = [Pw[0] + kolmo[0] * odstup, Pw[1] + kolmo[1] * odstup], Pw2 = [Pw[0] - kolmo[0] * odstup, Pw[1] - kolmo[1] * odstup];
    out.Pw1 = Pw1; out.Pw2 = Pw2;
    const sestav = c => {
      const poradi = c.poradi.map((i, k) => { const u = dvoj[i]; return c.ori[k] ? { u, vstup: u.vystup, vystup: u.vstup, obraceny: true } : { u, vstup: u.vstup, vystup: u.vystup, obraceny: false }; });
      if (koncovy) poradi.push({ u: koncovy, vstup: koncovy.vstup, vystup: null });
      const segm = [];
      const seg = (A, dA, Bp, dB, od, kam) => {
        const body2 = cesta(A, Math.atan2(dA[1], dA[0]), Bp, Math.atan2(dB[1], dB[0]));
        let L = 0; for (let i = 1; i < body2.length; i++) L += dist(body2[i], body2[i - 1]);
        segm.push({ body: body2, L, od, kam });
      };
      let x = Pw1, dx = dirPw, odkud = 'napájení';
      for (const q of poradi) {
        const pv = najdiPr(q.vstup), sv = pahyl(pv);
        seg(x, dx, sv, [-pv.d[0], -pv.d[1]], odkud, q.u.jmeno);
        if (!q.vystup) { x = null; break; }
        const py = najdiPr(q.vystup);
        x = pahyl(py); dx = py.d; odkud = q.u.jmeno;
      }
      if (x) seg(x, dx, Pw2, [-dirPw[0], -dirPw[1]], odkud, 'napájení');
      // křížení kanálů: body různých úseků blíž než šířka kanálu se stěnami
      let krizi = 0;
      const lim = pp.g + 0.4;   // vnitřky kanálů se nesmí překrýt (zdroje by se křížily); stěny se odečtou od všech vnitřků
      for (let i = 0; i < segm.length; i++) for (let j = i + 1; j < segm.length; j++)
        for (const a of segm[i].body) for (const b of segm[j].body) if (dist(a, b) < lim) { krizi++; break; }
      return { poradi, segm, krizi, delka: segm.reduce((s2, q) => s2 + q.L, 0) };
    };
    let volba = null;
    for (const c of kand.concat(vzdy)) { const r = sestav(c); if (!volba || r.krizi < volba.krizi || (r.krizi === volba.krizi && r.delka < volba.delka - 1e-6 && r.krizi > 0)) volba = r; if (!r.krizi) { volba = r; break; } }
    const poradi = volba.poradi;
    out.segmenty = volba.segm;
    out.krizeni = volba.krizi;
    out.poradi = poradi.map(q => ({ jmeno: q.u.jmeno, cesta: q.u.cesta, obraceny: !!q.obraceny, vstup: q.vstup, vystup: q.vystup }));
    out.jedenKus = true;
    // nejmenší poloměr ohybu kanálu (zdroj nastojato – ohyb naplocho kolem svislé osy)
    let kmax = 0;
    for (const s of out.segmenty) for (let i = 1; i < s.body.length - 1; i++) {
      const a = s.body[i - 1], b = s.body[i], c = s.body[i + 1];
      const A = dist(a, b), Bd = dist(b, c), C = dist(a, c), cr = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      if (A * Bd * C > 1e-9) kmax = Math.max(kmax, 2 * cr / (A * Bd * C));
    }
    out.Rmin = Math.min(kmax ? 1 / kmax : Infinity, Rk);
    out.delkaKanalu = out.segmenty.reduce((s, q) => s + q.L, 0);
    // počet průchodů u pat (délku zdroje v podstavě počítá elektrika: trasa + průchody × (hloubka hrdla + pahýl) + rezervy)
    out.pruchodu = poradi.reduce((s, q) => s + (q.vystup ? 2 : 1), 0);
    return out;
  }
  /** Dubinsova cesta (oblouk – přímka – oblouk, poloměr R) z bodu A se směrem a0 do B se směrem a1; vrací body po ~1,5 mm. */
  function dubins(A, a0, Bp, a1, R) {
    const TAU = 2 * Math.PI, md = x => ((x % TAU) + TAU) % TAU;
    const stred = (P, a, k) => [P[0] - k * R * Math.sin(a), P[1] + k * R * Math.cos(a)];   // k = +1 vlevo, −1 vpravo
    let nej = null;
    for (const k0 of [1, -1]) for (const k1 of [1, -1]) {
      const c0 = stred(A, a0, k0), c1 = stred(Bp, a1, k1), dx = c1[0] - c0[0], dy = c1[1] - c0[1], D = Math.hypot(dx, dy);
      const sn = R * (k1 - k0) / (D || 1e-9);
      if (Math.abs(sn) > 1) continue;
      const fi = Math.atan2(dy, dx) - Math.asin(sn), Lr = D * Math.cos(Math.atan2(dy, dx) - fi);
      if (Lr < -1e-9) continue;
      const d0 = k0 > 0 ? md(fi - a0) : md(a0 - fi), d1 = k1 > 0 ? md(a1 - fi) : md(fi - a1), L = R * (d0 + d1) + Lr;
      if (!nej || L < nej.L) nej = { L, k0, k1, c0, c1, fi, d0, d1, Lr };
    }
    if (!nej) return [A, Bp];
    const out = [], bodNa = (c, k, h) => [c[0] + k * R * Math.sin(h), c[1] - k * R * Math.cos(h)];
    const n0 = Math.max(1, Math.ceil(R * nej.d0 / 1.5)), n1 = Math.max(1, Math.ceil(R * nej.d1 / 1.5)), nl = Math.max(1, Math.ceil(nej.Lr / 1.5));
    for (let i = 0; i <= n0; i++) out.push(bodNa(nej.c0, nej.k0, a0 + nej.k0 * nej.d0 * i / n0));
    const P0 = out[out.length - 1], P1 = bodNa(nej.c1, nej.k1, nej.fi);
    for (let i = 1; i < nl; i++) out.push([P0[0] + (P1[0] - P0[0]) * i / nl, P0[1] + (P1[1] - P0[1]) * i / nl]);
    for (let i = 0; i <= n1; i++) out.push(bodNa(nej.c1, nej.k1, nej.fi + nej.k1 * nej.d1 * i / n1));
    return out;
  }
  /* ---------------- větrání podstavy ---------------- */
  const plochaPolygonu = P => Math.abs(P.reduce((s2, a, i) => { const b = P[(i + 1) % P.length]; return s2 + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  /** Obrysy jednoho větracího otvoru (x napříč, y podél – ve stěně svisle, v ploše radiálně), střed v počátku; i = pořadí (listy střídají sklon).
      Mřížka = políčko šestiúhelníků (šířka buňky = sirka, můstek = mustek). Vrací {polys, w, h} – w × h = obalový rozměr. */
  function obrysVetrani(v, i = 0) {
    const w = v.sirka, h = Math.max(v.vyska, w), kruh = (cx, cy, r, n, a0 = 0) => Array.from({ length: n }, (_, k) => [cx + r * Math.cos(a0 + 2 * Math.PI * k / n), cy + r * Math.sin(a0 + 2 * Math.PI * k / n)]);
    if (v.tvar === 'kapky') return { polys: [[[0, -h / 2], [w / 2, 0], [0, h / 2], [-w / 2, 0]]], w, h };   // kosočtverec – stěny 45° a víc, tisk bez podpor
    if (v.tvar === 'mrizka') {
      // šestiúhelníky (vrcholem nahoru – šikmé stěny 30° od svislice) v políčku šířky 0,6 h × h
      const r = w / Math.sqrt(3), dx = w + v.mustek, dy = 1.5 * r + v.mustek * Math.sqrt(3) / 2, W2 = Math.max(w, 0.6 * h), polys = [];
      for (let ry = -h / 2 + r; ry <= h / 2 - r + 1e-6; ry += dy) {
        const radek = Math.round((ry + h / 2 - r) / dy), posun = radek % 2 ? dx / 2 : 0;
        for (let rx = -W2 / 2 + w / 2 + posun; rx <= W2 / 2 - w / 2 + 1e-6; rx += dx) polys.push(kruh(rx, ry, r, 6, Math.PI / 2));
      }
      return { polys: polys.length ? polys : [kruh(0, 0, r, 6, Math.PI / 2)], w: W2, h };
    }
    if (v.tvar === 'listy') {
      // list (čočka) se sklonem ±25° střídavě – žilnatý vzor jako u podstav „list“
      const n = 16, sk = (i % 2 ? 1 : -1) * 25 * Math.PI / 180, c = Math.cos(sk), s2 = Math.sin(sk), P = [];
      for (let k = 0; k < 2 * n; k++) { const t = k < n ? k / n : (k - n) / n, y = -h / 2 + h * t, x = (k < n ? 1 : -1) * w / 2 * Math.sin(Math.PI * t); P.push(k < n ? [x, y] : [x, -y]); }
      return { polys: [P.map(([x, y]) => [x * c - y * s2, x * s2 + y * c])], w: w + h * Math.abs(s2), h: h * c + w * Math.abs(s2) };
    }
    const r = w / 2, P = [];   // štěrbina se zaoblenými konci
    for (let k = 0; k <= 10; k++) { const a = Math.PI * k / 10; P.push([r * Math.cos(a), h / 2 - r + r * Math.sin(a)]); }
    for (let k = 0; k <= 10; k++) { const a = Math.PI + Math.PI * k / 10; P.push([r * Math.cos(a), -h / 2 + r + r * Math.sin(a)]); }
    return { polys: [P], w, h };
  }
  /** Rozvržení větrání: odvod (horní plocha kolem pat / horní část boku) a přívod (víčko / spodek boku), vyhýbání se součástkám,
      plocha otvorů a výška komína. Problémy (komora, kořeny…) jdou do Kontroly. */
  function rozvrzeniVetrani(p, L) {
    let v = p.vetrani;
    const ps = p.podstava, st = ps.stena, { B, Hb, tl, strop, podil } = L, zStrop = Hb - strop, out = { odvod: [], privod: [], problemy: [], vystupky: [] };
    // dvě řady v boku: výška otvoru se přizpůsobí, aby se řady nad sebe vešly („Výška“ je pak horní mez); s komorou závaží
    // má chodbička špičku dolů a plášť střechu 45° nahoru – ty se do výšky započítají (meze z obrysu otvoru)
    const pr0 = !!podil, zk = p.viko.upevneni === 'zaklap' && !L.liteDno, ef0 = K.vetraniEf(v);
    const zTopLim = Math.min(zStrop, Hb - Math.min(hranaP(p), Hb - tl - 2)) - (pr0 ? 0.6 : 1.2), zBotLim = (L.liteDno ? 0.6 : tl + (pr0 ? 0.6 : 1.2)) + (zk ? 4 : 0);
    const meze = h => {
      const o2 = obrysVetrani(Object.assign({}, v, { vyska: h })), body = o2.polys.flat();
      const dolu = pr0 ? Math.max(0, -Math.min(...body.map(q => q[1] - Math.abs(q[0]))) - o2.h / 2) + 1.2 : 0;          // pod otvorem: špička + plášť
      const nahoru = pr0 ? Math.max(...body.map(q => q[1] + Math.abs(q[0]))) + 1.2 * Math.SQRT2 - o2.h / 2 : 0;          // nad otvorem: střecha pláště
      const zcT = zTopLim - nahoru - o2.h / 2, zcB = zBotLim + dolu + o2.h / 2;
      return { zcT, zcB, ok: (zcT - o2.h / 2) - (zcB + o2.h / 2) >= nahoru + dolu + v.mustek - 1e-9 };
    };
    out.obeBok = ef0.odvod === 'bok' && ef0.privod === 'bok' && ps.tvar !== 'korenovy';
    if (out.obeBok) {
      let h = v.vyska, m = meze(h);
      while (!m.ok && h > 2) { h = Math.max(2, h - 0.5); m = meze(h); }
      out.hMax = m.ok ? h : 0;
      if (m.ok && h < v.vyska - 1e-9) { out.zmensena = v.vyska; v = Object.assign({}, v, { vyska: h }); }
      Object.assign(out, { zcT: m.zcT, zcB: m.zcB });
    } else { const m = meze(v.vyska); Object.assign(out, { zcT: m.zcT, zcB: m.zcB, hMax: Infinity }); }
    out.vyskaEf = v.vyska;
    const ob = obrysVetrani(v), A1 = ob.polys.reduce((a, P) => a + plochaPolygonu(P), 0), Rmin = Math.min(...B.map(q => Math.hypot(q[0], q[1])));
    Object.assign(out, { tvar: v.tvar, lamely: v.lamely, sitka: v.sitka, w: ob.w, h: ob.h, A1 });
    // úhly otvorů; posun o půl kroku obrysu (1,125°), ať střed otvoru neleží přesně na vrcholu obrysu (tenké trojúhelníky po booleanu)
    // rozsah po obvodu (přes 0° = do + 360), rozestup otvorů: celý kruh rozsah / n, oblouk rozsah / (n − 1) – konce v mezích
    const rozsahD = (() => { let d = v.do; if (d <= v.od) d += 360; return Math.min(360, d - v.od); })(), celyKruh = rozsahD >= 359.9;
    const krokD = n => (celyKruh ? 360 / Math.max(1, n) : n > 1 ? rozsahD / (n - 1) : 0);
    const uhly = n => Array.from({ length: n }, (_, i) => (v.od + 1.125 + (celyKruh ? i * krokD(n) : n > 1 ? i * krokD(n) : rozsahD / 2)) * Math.PI / 180);
    /** Kolik otvorů se vejde na kruh o poloměru r se zadaným rozestupem středů (jinak by stejné úhly dávaly otvory přes sebe
        a zbytečně by se vynechávaly – víc zadaných otvorů pak dalo méně skutečných). */
    const naKruh = (r, roz) => { if (!(r > 0)) return 0; const dA = 2 * Math.asin(Math.min(1, roz / (2 * r))) * 180 / Math.PI; return celyKruh ? Math.floor(360 / dA + 1e-9) : Math.floor(rozsahD / dA + 1e-9) + 1; };
    const dalAng = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    // co ve stěně leží: USB-C, boční vypínač, zářez, vlastní otvory v boku (úhel, výška, šířka)
    const veStene = [];
    if (L.usb) veStene.push({ a: L.usb.a, zc: L.usb.zc, w: Math.max(L.usb.w, L.usb.pcbW), h: L.usb.h + 4 });
    if (L.bok) veStene.push({ a: L.bok.a, zc: L.bok.zc, w: L.bok.w, h: L.bok.h });
    if (L.zarez) veStene.push({ a: L.zarez.a, zc: L.zarez.h / 2, w: L.zarez.w, h: L.zarez.h });
    for (const q of L.otvory) if (q.misto === 'bok') veStene.push({ a: q.a, zc: q.zc, w: q.w, h: q.h });
    // body na ploše (strop / víčko): paty, součástky, vlastní otvory nahoře, sloupky šroubů, nožičky, průchody
    const naPlose = [];
    for (const q of L.paty) naPlose.push({ x: q.P[0], y: q.P[1], r: q.rp + 2.4 + p.tisk.vuleSpoje + 1.2 });
    for (const q of L.prvky) if (!q.nevejde) naPlose.push({ x: q.x, y: q.y, r: q.tvar === 'kruh' ? q.okoli : Math.hypot(q.sx, q.sy) / 2 + q.okoli });
    for (const q of L.otvory) if (q.misto === 'vrch' && !q.nevejde) naPlose.push({ x: q.x, y: q.y, r: q.rr });
    if (L.kanal) for (const pr of L.kanal.prochody) naPlose.push({ x: pr.c[0], y: pr.c[1], r: Math.hypot(pr.ws, pr.ts) / 2 + 2 });
    const sloupky = L.srouby.map(q => ({ x: q.x, y: q.y, r: 3.6 }));
    if (L.zarez && L.zarez.sloupek) sloupky.push({ x: L.zarez.sloupek.x, y: L.zarez.sloupek.y, r: L.zarez.sloupek.r + 0.6 });   // sloupek na obtočení kabelu
    const usbDeska = L.usb ? [{ x: Math.cos(L.usb.a) * (L.usb.R - st - L.usb.pcbD / 2), y: Math.sin(L.usb.a) * (L.usb.R - st - L.usb.pcbD / 2), r: Math.hypot(L.usb.pcbW, L.usb.pcbD) / 2 + 2 }] : [];
    const rOtv = Math.hypot(ob.w, ob.h) / 2;
    const volnoNaPlose = (x, y, extra) => naPlose.concat(sloupky, usbDeska, extra || []).every(q => Math.hypot(q.x - x, q.y - y) >= q.r + rOtv + v.mustek);
    const vnitrekR = a => (podil ? polomerObrysu(B, a) * podil - 0.8 : polomerObrysu(B, a) - st) - rOtv - v.mustek;   // otvor v ploše musí být uvnitř přepážky (ne do komory)
    const ef = K.vetraniEf(v), koreny = ps.tvar === 'korenovy';
    // --- řady v boku: s komorou závaží vedou průduchy (uzavřené chodbičky se stěnou 1,2 mm) skrz komoru až do vnitřku přepážky
    const pruduchy = !!podil, d = pruduchy ? 1.2 : 0;
    out.pruduchy = pruduchy;
    const radaBok = (zc, uhlyR, cil) => {
      for (const a of uhlyR) {
        const R = polomerObrysu(B, a), rIn = pruduchy ? R * podil - 0.8 : R - st;
        if (veStene.some(q => dalAng(q.a, a) * R < (q.w + ob.w) / 2 + v.mustek + 1 && Math.abs(q.zc - zc) < (q.h + ob.h) / 2 + v.mustek + d)) continue;
        if (L.chodby.some(ch => dalAng(ch.a, a) * R < ch.s / 2 + ob.w / 2 + 1 + d)) continue;
        // sloupky šroubů: vzdálenost od úsečky otvoru / průduchu (radiálně od vnitřku k obvodu)
        const c = [Math.cos(a), Math.sin(a)];
        if (L.srouby.some(q => { const t = Math.max(rIn - 3.6, Math.min(R, q.x * c[0] + q.y * c[1])); return Math.hypot(q.x - c[0] * t, q.y - c[1] * t) < 3.6 + ob.w / 2 + d + v.mustek; })) continue;
        cil.push({ misto: 'bok', a, R, zc, rIn, x: c[0] * R, y: c[1] * R });
      }
    };
    // přesazení dolní řady o půl rozestupu; u oblouku se otvor za koncem rozsahu vynechá
    const presad = pole => pole.map(a => a + krokD(pole.length) / 2 * Math.PI / 180).filter(a => celyKruh || (a * 180 / Math.PI - v.od - 1.125) <= rozsahD + 1e-6);
    out.nMax = 40;
    // --- odvod nahoře
    if (ef.odvod === 'vrch') {
      const r0 = L.dosahPat + 2 + rOtv + v.mustek + 1.5;
      let r = r0;
      const nVrch = Math.max(1, naKruh(r0, 2 * rOtv + v.mustek + 0.01));
      out.nMax = Math.min(out.nMax, nVrch);
      for (const a of uhly(Math.min(v.pocet, nVrch))) {
        const rr = Math.min(r, vnitrekR(a));
        if (rr < r0 - 0.01) { out.problemy.push('malo_mista'); continue; }
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        if (!volnoNaPlose(x, y) || out.odvod.some(q => Math.hypot(q.x - x, q.y - y) < 2 * rOtv + v.mustek)) continue;
        out.odvod.push({ misto: 'vrch', x, y, a, r: rr, z: Hb });
      }
    } else if (!koreny) radaBok(out.zcT, uhly(v.pocet), out.odvod);
    else out.problemy.push('koreny_bok');   // kůra kořenové paty obepíná bok podstavy až nahoru – otvory v boku by zakryla
    // --- přívod dole
    if (ef.privod === 'viko' && !koreny) {
      let rMinV = Infinity; for (let i = 0; i < 72; i++) rMinV = Math.min(rMinV, vnitrekR(i * Math.PI / 36) - 1);
      const nViko = Math.max(1, naKruh(Math.max(rMinV, L.dosahPat * 0.5), 2 * rOtv + v.mustek + 0.01));
      out.nMax = Math.min(out.nMax, nViko);
      for (const a of uhly(Math.min(v.pocet, nViko))) {
        const rr = vnitrekR(a) - 1;
        if (rr < L.dosahPat * 0.5) { out.problemy.push('malo_mista'); continue; }
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        const noz = L.noz.map(q => ({ x: q.x, y: q.y, r: p.viko.nozickyD / 2 + 1 }));
        if (!volnoNaPlose(x, y, noz) || out.privod.some(q => Math.hypot(q.x - x, q.y - y) < 2 * rOtv + v.mustek)) continue;
        if (L.zarez && dalAng(L.zarez.a, a) * rr < L.zarez.w / 2 + rOtv + 4) continue;
        out.privod.push({ misto: 'viko', x, y, a, r: rr });
      }
      // vzduch musí pod víčko: nožičky aspoň „mezera“ vysoké (bez nožiček Kontrola nabídne samolepicí)
    } else if (ef.privod === 'bok' && !koreny) {
      // dolní řada; u rozložení „bok“ volitelně přesazená o půl kroku – vzduch jde šikmo přes elektroniku
      radaBok(out.zcB, v.rozlozeni === 'bok' && v.presazeni ? presad(uhly(v.pocet)) : uhly(v.pocet), out.privod);
    }
    // obě řady v boku: musí se nad sebe vejít (komín = rozestup řad)
    if (out.obeBok && !out.hMax) { out.problemy.push('nizka'); out.odvod = []; out.privod = []; }
    if (ef.odvod === 'bok' && !out.odvod.length && !out.problemy.includes('nizka') && !koreny) out.problemy.push('malo_mista');
    if (koreny && ef.privod !== 'zadny') out.problemy.push('koreny');
    // plocha a komín: síťka (jen v horní ploše a ve víčku – v boku se nestaví) zakryje asi polovinu otvoru
    const kS = q => (v.sitka && (q.misto === 'vrch' || q.misto === 'viko') ? 0.5 : 1);
    out.Aodvod = out.odvod.reduce((a, q) => a + A1 * kS(q), 0); out.Aprivod = out.privod.reduce((a, q) => a + A1 * kS(q), 0);
    out.sitka = v.sitka && out.odvod.concat(out.privod).some(q => q.misto === 'vrch' || q.misto === 'viko');
    out.lamelyUcinne = out.odvod.some(q => q.misto === 'vrch' || (q.misto === 'bok' && !pruduchy));
    const zOd = out.odvod.length ? (out.odvod[0].misto === 'vrch' ? Hb : out.odvod[0].zc) : Hb, zPr = out.privod.length ? (out.privod[0].misto === 'viko' ? 0 : out.privod[0].zc) : zOd - ob.h;   // komín = rozestup řad
    out.H = Math.max(ob.h, zOd - zPr);
    return out;
  }
  /** Obrys vlastního otvoru (x vodorovně, y svisle / radiálně), střed v počátku. kapka = kruhový otvor ve stěně se špičkou dolů (tisk vzhůru nohama). */
  function obrysOtvoru(o, kapka) {
    const w = o.sirka, h = o.tvar === 'kruh' ? o.sirka : o.vyska, n = 48;
    if (o.tvar === 'kruh') return kapka ? G3D.obrysDiry(w / 2, n, true).map(q => [q[0], -q[1]]).reverse() : G3D.obrysDiry(w / 2, n, false);
    if (o.tvar === 'obd') return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    if (o.tvar === 'obdz' || o.tvar === 'oval') {
      const r = o.tvar === 'oval' ? Math.min(w, h) / 2 - 1e-6 : Math.min(o.zaobleni, Math.min(w, h) / 2 - 1e-6), B = [];
      const rohy = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180], [w / 2 - r, -h / 2 + r, 270]];
      if (r < 0.05) return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
      for (const [cx, cy, a0] of rohy) for (let i = 0; i <= 8; i++) { const a = (a0 + 90 * i / 8) * Math.PI / 180; B.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      return B;
    }
    // D-profil: kruh Ø šířka seříznutý rovně nahoře ve výšce (výška − šířka/2) od středu
    const R = w / 2, f = Math.min(R, h - R), B = [];
    const af = Math.asin(Math.max(-1, Math.min(1, f / R)));
    const a0 = Math.PI - af, a1 = 2 * Math.PI + af;   // od levého konce plochy dolů kolem k pravému
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; B.push([R * Math.cos(a), R * Math.sin(a)]); }
    return B;
  }
  /** Rozložení vlastních otvorů: bok (úhel, výška) / vrch (poloha) a jejich kolize. */
  function rozvrzeniOtvoru(p, B, Hb, tl, strop, najdi, prekazky, prvkyBoku) {
    const ps = p.podstava, out = [];
    p.elektro.otvory.forEach((o, i) => {
      const a = o.uhel * Math.PI / 180, w = o.sirka, h = o.tvar === 'kruh' ? o.sirka : o.vyska;
      if (o.misto === 'bok') {
        const R = polomerObrysu(B, a), zMax = Hb - strop - Math.min(hranaP(p), Hb - tl - 2) * 0.5, zc = o.z > 0 ? o.z : (tl + 1 + zMax) / 2;
        out.push({ i, o, misto: 'bok', a, R, zc, w, h, mimo: zc - h / 2 < tl + 0.8 || zc + h / 2 > zMax, kolize: [] });
      } else {
        let xy = null;
        const rr = Math.max(w, h, o.maticeD) / 2 + 2;
        if (o.vzdalenost > 0) xy = [Math.cos(a) * o.vzdalenost, Math.sin(a) * o.vzdalenost];
        else xy = najdi(rr, [Math.cos(a), Math.sin(a)], false);
        const q = { i, o, misto: 'vrch', a, w, h, rr, x: xy ? xy[0] : 0, y: xy ? xy[1] : 0, nevejde: !xy, kolize: [] };
        if (xy) {
          const R = polomerObrysu(B, Math.atan2(xy[1], xy[0]));
          if (Math.hypot(xy[0], xy[1]) + rr > R - ps.stena - 1) q.mimo = true;
          for (const pr of prekazky) if (Math.hypot(pr.x - xy[0], pr.y - xy[1]) < pr.r + rr - 2) { q.kolize.push(pr.co || 'pata'); break; }
          prekazky.push({ x: xy[0], y: xy[1], r: rr, co: `otvor ${i + 1}` });
        }
        out.push(q);
      }
    });
    // kolize otvorů ve stěně (úhel × výška) s USB, kolébkou a mezi sebou
    const bok = out.filter(q => q.misto === 'bok').concat(prvkyBoku);
    for (let i = 0; i < bok.length; i++) for (let j = i + 1; j < bok.length; j++) {
      const A = bok[i], Bq = bok[j], da = Math.abs(Math.atan2(Math.sin(A.a - Bq.a), Math.cos(A.a - Bq.a))) * Math.min(A.R, Bq.R);
      if (da < (A.w + Bq.w) / 2 + 2 && Math.abs(A.zc - Bq.zc) < (A.h + Bq.h) / 2 + 1.5) { (A.kolize || []).push(Bq.co || `otvor ${Bq.i + 1}`); if (Bq.kolize) Bq.kolize.push(A.co || `otvor ${A.i + 1}`); }
    }
    return out;
  }

  /* ---------------- rozvržení podstavy ---------------- */
  /** Odvozené rozměry podstavy, pat, elektroniky a závaží (bez manifoldu, jen 2D). */
  function rozvrzeni(p, sitC, dr) {
    const ps = p.podstava, el = p.elektro, Hb = ps.vyska, B = obrysPodstavy(p);
    const tl = p.viko.tloustka, strop = ps.strop;
    const uhel = el.uhel * Math.PI / 180, zpet = [Math.cos(uhel), Math.sin(uhel)], vpred = [-zpet[0], -zpet[1]];
    // paty: D-čep (plochou k drážce) + otvor pro vodiče
    const paty = sitC.paty.map(pa => {
      const r = pa.r, rp = Math.max(2.6, r - 1.1);
      const Uh = norm([pa.U[0], pa.U[1], 0]);
      const rp0 = K.rozborPrurezu(p, sitC.cesty[pa.cesta].svetlo ? dr : null, r, !!sitC.cesty[pa.cesta].obe);
      let f = mezi(dr.typ === 'zebra' ? 0.6 * rp : rp0.yb - 0.2, 0.3 * rp, 0.75 * rp);
      // plocha čepu nesmí přečnívat přes dno drážky (hluboká drážka v tenké patě) – jinak čep zahradí zdroji cestu do štěrbiny / k otvoru
      if (sitC.cesty[pa.cesta].svetlo && dr.typ !== 'zebra') {
        f = Math.min(f, rp0.yb - 0.2);
        if (p.elektro.pruchod === 'pasek') { const pp = parametryPruchodu(p), yS = K.rozborPrurezu(p, dr, r, !!sitC.cesty[pa.cesta].obe).ySvetla; f = Math.min(f, yS - pp.ts / 2 - 0.1); }
      }
      const rk = mezi(p.elektro.kabelD / 2, 0.8, 4);
      // tam a zpět: drážky na obou stranách → dvě plochy čepu a dva otvory pro vodiče (konec i začátek pásku)
      const obe = !!sitC.cesty[pa.cesta].obe, od = f + rk * 0.85;
      return { cesta: pa.cesta, konec: pa.konec, P: pa.P, U: Uh, r, rp, f, rk, obe, kabel: [pa.P[0] + Uh[0] * od, pa.P[1] + Uh[1] * od], kabel2: obe ? [pa.P[0] - Uh[0] * od, pa.P[1] - Uh[1] * od] : null };
    });
    const dosahPat = Math.max(0, ...paty.map(q => Math.hypot(q.P[0], q.P[1]) + q.r + 2.6 + p.tisk.vuleSpoje));
    // zdroj v jednom kuse: štěrbiny u pat a kanál v dutině podstavy (napájení u USB-C)
    const Rz0 = polomerObrysu(B, uhel);
    // konce zdroje (napájení) blízko pat směrem ke konektoru – od nich vedou k USB-C jen vodiče chodbou, kanál zůstane uvnitř komory závaží
    const zarezNap = el.napajeni === 'zarez';
    const rPw = Math.min(el.usb ? Rz0 - ps.stena - el.pcbD - 6 : zarezNap ? Rz0 - ps.stena - 10 : Rz0 * 0.45, dosahPat + 22);
    const Pw = [zpet[0] * rPw, zpet[1] * rPw];
    const kan = el.pruchod === 'pasek' ? kanal(p, sitC, dr, paty, B, Pw, vpred) : null;
    // součástky v elektronické části (kruhy / obdélníky v rovině xy) – hledání volného místa co nejblíž středu
    const vyp = K.VYPINACE[el.vypinac], stm = K.STMIVACE[el.stmivac], prvky = [];
    const Rv = polomerObrysu(B, Math.atan2(vpred[1], vpred[0])), Rz = polomerObrysu(B, uhel);
    const prekazky = paty.map(q => ({ x: q.P[0], y: q.P[1], r: q.rp + 2.4 + p.tisk.vuleSpoje + 1, co: 'pata' }));
    if (kan) {
      for (const pr of kan.prochody) prekazky.push({ x: pr.c[0], y: pr.c[1], r: Math.hypot(pr.ws, pr.ts) / 2 + 2.4, co: 'průchod' });
      for (const sg of kan.segmenty) for (let i = 0; i < sg.body.length; i += 2) prekazky.push({ x: sg.body[i][0], y: sg.body[i][1], r: kan.pp.g / 2 + 2.2, co: 'kanál' });
      for (const pr of kan.prochody) for (let t = 0; t <= kan.Lp; t += 3) prekazky.push({ x: pr.c[0] + pr.d[0] * t, y: pr.c[1] + pr.d[1] * t, r: kan.pp.g / 2 + 2.2, co: 'kanál' });
    } else prekazky.push(...paty.map(q => ({ x: q.kabel[0], y: q.kabel[1], r: q.rk + 2.4, co: 'pata' })), ...paty.filter(q => q.kabel2).map(q => ({ x: q.kabel2[0], y: q.kabel2[1], r: q.rk + 2.4, co: 'pata' })));
    // tělo lampy nízko nad podstavou zakrývá ovládání shora
    const nadPodstavou = [];
    for (const c of sitC.cesty) for (let i = 0; i < c.P.length; i += 3) if (c.P[i][2] < Hb + 35) nadPodstavou.push({ x: c.P[i][0], y: c.P[i][1], r: K.polomer(c, c.S[i]) + 5 });
    // zářez na kabel: kabel vchází stěnou ve směru „zpět“ – kolem vstupu (a sloupku na obtočení) nic jiného
    let zarez = null;
    if (zarezNap) {
      const zr = K.zarezRozmery(p);
      zarez = { a: uhel, R: Rz, w: zr.w, h: zr.h, d: zr.d, uzky: zr.uzky, zc: zr.h / 2, tah: el.zarezTah, hrana: el.zarezHrana };
      prekazky.push({ x: zpet[0] * (Rz - ps.stena - 5), y: zpet[1] * (Rz - ps.stena - 5), r: zr.w / 2 + 4, co: 'zářez na kabel' });
    }
    if (el.usb) prekazky.push({ x: zpet[0] * (Rz - ps.stena - el.pcbD / 2), y: zpet[1] * (Rz - ps.stena - el.pcbD / 2), r: Math.hypot(el.pcbW, el.pcbD) / 2 + 3 });
    const najdi = (rr, smer, shora) => {
      const a0 = Math.atan2(smer[1], smer[0]);
      for (let rho = 0; rho < 400; rho += 2) {
        for (const da of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, 3.14]) {
          const a = a0 + da, x = Math.cos(a) * rho, y = Math.sin(a) * rho;
          if (rho + rr > polomerObrysu(B, a) - ps.stena - 3) continue;
          if (prekazky.some(q => Math.hypot(q.x - x, q.y - y) < q.r + rr)) continue;
          if (shora && nadPodstavou.some(q => Math.hypot(q.x - x, q.y - y) < q.r + rr)) continue;
          return [x, y];
        }
      }
      return null;
    };
    if (vyp.misto === 'vrch') {
      const d = el.vypinac === 'vlastni_vrch' ? el.vypD : vyp.d, m = najdi(d / 2 + 3, vpred, true);
      if (m) { prvky.push({ druh: 'vypinac', tvar: 'kruh', x: m[0], y: m[1], r: d / 2 + 0.25, okoli: d / 2 + 3 }); prekazky.push({ x: m[0], y: m[1], r: d / 2 + 4 }); }
      else prvky.push({ druh: 'vypinac', nevejde: true });
    }
    if (el.stmivac === 'pot') {
      const m = najdi(10, [Math.cos(Math.atan2(vpred[1], vpred[0]) + 0.9), Math.sin(Math.atan2(vpred[1], vpred[0]) + 0.9)], true);
      if (m) { const a = Math.atan2(m[1], m[0]); prvky.push({ druh: 'pot', tvar: 'kruh', x: m[0], y: m[1], r: stm.d / 2, okoli: 10, kolik: { od: stm.kolikOd, r: stm.kolik / 2, a } }); prekazky.push({ x: m[0], y: m[1], r: 11 }); }
      else prvky.push({ druh: 'pot', nevejde: true });
    }
    if (el.stmivac === 'modul' || (stm && stm.modul)) {
      const mw = el.stmivac === 'modul' ? el.modW : stm.w, md = el.stmivac === 'modul' ? el.modD : stm.d, mh = el.stmivac === 'modul' ? el.modH : stm.h;
      const rr = Math.hypot(mw, md) / 2 + 2.4, m = najdi(rr, [Math.cos(uhel + 0.9), Math.sin(uhel + 0.9)], false);
      if (m) { prvky.push({ druh: 'modul', tvar: 'obd', x: m[0], y: m[1], a: Math.atan2(m[1], m[0]), sx: mw + 0.8, sy: md + 0.8, h: mh, okoli: 2.4, dotyk: !!(stm && stm.dotyk) }); prekazky.push({ x: m[0], y: m[1], r: rr }); }
      else prvky.push({ druh: 'modul', nevejde: true });
    }
    // USB-C: otvor ve stěně ve směru „zpět“, deska dovnitř
    let usb = null;
    if (el.usb) {
      const zPcb = tl + 3, zc = zPcb + el.pcbT + 1.65;
      usb = { a: uhel, R: Rz, zPcb, zc, w: el.usbW, h: el.usbH, pcbW: el.pcbW, pcbD: el.pcbD, pcbT: el.pcbT };
    }
    let bok = null;
    if (vyp.misto === 'bok') {
      const w = el.vypinac === 'vlastni_bok' ? el.vypW : vyp.w, h = el.vypinac === 'vlastni_bok' ? el.vypH : vyp.h;
      bok = { a: Math.atan2(vpred[1], vpred[0]), R: Rv, w, h, zc: Math.max(tl + h / 2 + 2, (tl + Hb - strop) / 2 - 1) };
    }
    // vlastní otvory na ovládání
    const prvkyBoku = [];
    if (usb) prvkyBoku.push({ a: usb.a, R: usb.R, zc: usb.zc, w: usb.w, h: usb.h, co: 'USB-C' });
    if (bok) prvkyBoku.push({ a: bok.a, R: bok.R, zc: bok.zc, w: bok.w, h: bok.h, co: 'vypínač' });
    if (zarez) prvkyBoku.push({ a: zarez.a, R: zarez.R, zc: zarez.zc, w: zarez.w, h: zarez.h, co: 'zářez na kabel' });
    const otvory = rozvrzeniOtvoru(p, B, Hb, tl, strop, najdi, prekazky, prvkyBoku);
    // přepážka závaží: obrys podstavy zmenšený na „podil“, aspoň kolem pat, součástek, kanálu a otvorů nahoře
    let podil = 0;
    if (p.zavazi.pouzit) {
      const Rmin = Math.min(...B.map(q => Math.hypot(q[0], q[1])));
      const kanBody = kan ? kan.segmenty.flatMap(sg => sg.body).concat(kan.prochody.map(pr => [pr.c[0] + pr.d[0] * kan.Lp, pr.c[1] + pr.d[1] * kan.Lp])) : [];
      const potreba = Math.max(dosahPat + 3, ...prvky.filter(q => !q.nevejde).map(q => Math.hypot(q.x, q.y) + (q.tvar === 'kruh' ? q.okoli : Math.hypot(q.sx, q.sy) / 2 + q.okoli)),
        ...kanBody.map(b => Math.hypot(b[0], b[1]) + kan.pp.g / 2 + 1.2 + 2), ...otvory.filter(q => q.misto === 'vrch' && !q.nevejde).map(q => Math.hypot(q.x, q.y) + q.rr + 1));
      podil = Math.max(p.zavazi.podil, (potreba + 1.6) / Rmin);
      if (!PUVODNI_PODSTAVY.includes(ps.tvar)) {
        // nové (nesouměrné) tvary: podíl po směrech – bod ve vzdálenosti d pod úhlem θ je uvnitř, když d ≤ podíl · R(θ)
        const body = [];
        const kruhB = (x, y, r) => { for (let i = 0; i < 12; i++) body.push([x + r * Math.cos(Math.PI * i / 6), y + r * Math.sin(Math.PI * i / 6)]); };
        for (const q of paty) kruhB(q.P[0], q.P[1], q.r + 2.6 + p.tisk.vuleSpoje + 3);
        for (const q of prvky) if (!q.nevejde) kruhB(q.x, q.y, q.tvar === 'kruh' ? q.okoli : Math.hypot(q.sx, q.sy) / 2 + q.okoli);
        for (const b of kanBody) kruhB(b[0], b[1], kan.pp.g / 2 + 3.2);
        for (const q of otvory) if (q.misto === 'vrch' && !q.nevejde) kruhB(q.x, q.y, q.rr + 1);
        podil = Math.max(p.zavazi.podil, ...body.map(b => (Math.hypot(b[0], b[1]) + 1.6) / Math.max(1, polomerObrysu(B, Math.atan2(b[1], b[0])))));
        const pas = Math.min(...B.map(q => Math.hypot(q[0], q[1]) * (1 - podil)));
        if (pas < ps.stena + 8 + 1.6) podil = 0;
      } else if (Rmin * podil > Rmin - ps.stena - 8 - 1.6) podil = 0;   // na závaží nezbylo místo (pás užší než 8 mm)
    }
    // místa ve stěně se součástkami (USB-C, boční vypínač, vlastní otvory do boku): chodby přes prostor závaží
    // a mezery v lemu zaklapávacího víčka (lem by jinak narazil na desku USB-C, tělo vypínače i stěny chodeb)
    const mezery = [];
    if (usb) mezery.push({ a: usb.a, s: Math.max(usb.pcbW, usb.w) + 6 });
    if (zarez) mezery.push({ a: zarez.a, s: zarez.w + 8 });
    if (bok) mezery.push({ a: bok.a, s: bok.w + 8 });
    for (const q of otvory) if (q.misto === 'bok') mezery.push({ a: q.a, s: Math.max(q.w, q.o.maticeD) + 8 });
    const chodby = podil ? mezery : [];
    // šrouby víčka: na středu pásu závaží (nebo u stěny), mimo chodby
    // litá výplň bez víčka (výplň je dno): žádné šrouby ani nožičky v plném víčku – malé víčko jen přes elektroniku
    const liteDno = !!(podil && p.zavazi.pouzit && K.PLNIVA[p.zavazi.plnivo].lite && p.zavazi.lit === 'dno');
    const sroubu = p.viko.upevneni === 'srouby' && !liteDno ? p.viko.sroubu : 0, srouby = [];
    for (let i = 0; i < sroubu; i++) {
      let a = uhel + Math.PI / sroubu + 2 * Math.PI * i / sroubu;
      for (const ch of mezery) { const d = Math.atan2(Math.sin(a - ch.a), Math.cos(a - ch.a)); const Rr = polomerObrysu(B, a); if (Math.abs(d) * Rr < ch.s / 2 + 6) a = ch.a + Math.sign(d || 1) * (ch.s / 2 + 7) / Rr; }
      const Ra = polomerObrysu(B, a), rr = podil ? (Ra - ps.stena + Ra * podil + 1.2) / 2 : Ra - ps.stena - 4.6;
      srouby.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, a });
    }
    // nožičky: na obvodu víčka
    const noz = [];
    if (p.viko.nozicky !== 'zadne' && !liteDno && ps.tvar !== 'korenovy') {   // u kořenů stojí podstava na stole spolu s kořeny – nožičky by ji zvedly
      for (let i = 0; i < p.viko.nozicku; i++) {
        const a = uhel + Math.PI / p.viko.nozicku + 2 * Math.PI * i / p.viko.nozicku + 0.35, Ra = polomerObrysu(B, a);
        const rr = Ra - ps.stena - p.viko.nozickyD / 2 - 2;
        noz.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, a });
      }
    }
    // zaklapnutí víčka: 4 výstupky, mimo mezery lemu
    const zaklapy = [];
    if (p.viko.upevneni === 'zaklap') for (let i = 0; i < 4; i++) {
      let a = uhel + Math.PI / 4 + i * Math.PI / 2;
      for (const ch of mezery) { const d = Math.atan2(Math.sin(a - ch.a), Math.cos(a - ch.a)), Rr = polomerObrysu(B, a); if (Math.abs(d) * Rr < ch.s / 2 + 6) a = ch.a + Math.sign(d || 1) * (ch.s / 2 + 7) / Rr; }
      zaklapy.push(a);
    }
    // odlehčení tahu sloupkem: sloupek uvnitř (za přepážkou závaží), kabel se kolem něj jednou obtočí
    const Lc = { B, Hb, tl, strop, podil, paty, dosahPat, prvky, usb, zarez, bok, otvory, srouby, noz, chodby, liteDno, kanal: kan, zpet };
    // sloupek nesmí do kapsy modulu, k hrdlu paty, potenciometru ani ke sloupku šroubu – zkusí se místa kolem směru přívodu
    if (zarez && zarez.tah === 'sloupek') {
      const volno = (x, y) => prvky.every(q => q.nevejde || Math.hypot(q.x - x, q.y - y) >= (q.tvar === 'kruh' ? q.okoli + 1 : Math.hypot(q.sx, q.sy) / 2 + 1.6 + 1) + 2.5)
        && paty.every(q => Math.hypot(q.P[0] - x, q.P[1] - y) >= q.rp + 2.4 + p.tisk.vuleSpoje + 1 + 2.5)
        && srouby.every(q => Math.hypot(q.x - x, q.y - y) >= 3.6 + 2.5 + 0.6)
        && otvory.every(q => q.misto !== 'vrch' || q.nevejde || Math.hypot(q.x - x, q.y - y) >= q.rr + 2.5)
        && (!kan || kan.prochody.every(pr => Math.hypot(pr.c[0] - x, pr.c[1] - y) >= Math.hypot(pr.ws, pr.ts) / 2 + 2.4 + 2.5));
      let s0 = null;
      for (const dr2 of [0, -4, -8, -12, -16]) { for (const da of [0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36, 0.5, -0.5, 0.65, -0.65]) {
        const a = uhel + da, Ra = polomerObrysu(B, a), rS = (podil ? Ra * podil - 1.6 : Ra - ps.stena) - 7 + dr2;
        if (rS < 4) continue;
        const x = Math.cos(a) * rS, y = Math.sin(a) * rS;
        if (volno(x, y)) { s0 = { x, y, r: 2.5 }; break; }
      } if (s0) break; }
      if (!s0) { const rS = (podil ? Rz * podil - 1.6 : Rz - ps.stena) - 7; s0 = { x: zpet[0] * rS, y: zpet[1] * rS, r: 2.5, kolize: true }; }
      zarez.sloupek = s0;
    }
    const vetrani = p.vetrani && p.vetrani.pouzit ? rozvrzeniVetrani(p, Lc) : null;
    return { B, Hb, tl, strop, paty, dosahPat, prvky, usb, zarez, bok, podil, chodby, mezery, zaklapy, srouby, noz, zpet, vpred, kanal: kan, otvory, Pw, liteDno, vetrani };
  }

  /* ---------------- stavba ---------------- */
  function postav(w, p, volby = {}) {
    const t0 = Date.now();
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const sitC = K.cesty(p), dr = K.dokonciCesty(sitC, p), o = { sit: sitC, dr };
    const ps = p.podstava, tisk = p.tisk, vs = tisk.vuleSpoje;
    const L = rozvrzeni(p, sitC, dr);
    o.rozvrzeni = L;
    // nové tvary s rovnými úseky: odstranit kolineární body (jinak nulové trojúhelníky na plochách stěn komory)
    const zjednodus = !PUVODNI_PODSTAVY.includes(ps.tvar);
    const poly = B => { const c = k(new CS(Array.isArray(B[0][0]) ? B : [B], 'NonZero')); return zjednodus ? k(c.simplify(1e-3)) : c; };
    const kruh = (r, x = 0, y = 0, n) => { const m = n || Math.max(16, Math.min(64, Math.round(r * 5))); return poly(Array.from({ length: m }, (_, i) => [x + r / Math.cos(Math.PI / m) * Math.cos(2 * Math.PI * i / m), y + r / Math.cos(Math.PI / m) * Math.sin(2 * Math.PI * i / m)])); };
    const obdelnik = (cx, cy, sx, sy, a = 0) => { const c = Math.cos(a), s = Math.sin(a); return poly([[-sx / 2, -sy / 2], [sx / 2, -sy / 2], [sx / 2, sy / 2], [-sx / 2, sy / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c])); };
    const vytahni = (cs, z0, z1) => k(k(cs.extrude(z1 - z0)).translate([0, 0, z0]));
    const sjed = a => (a.length === 0 ? null : a.length === 1 ? a[0] : k(M.union(a)));
    /** Těleso se sražením 45° dolů: {z ∈ [z1 − c, zHore], uvnitř X, vzdálenost od obrysu X ≥ z1 − z}. V hloubce t pod z1 je
        tedy X zmenšené o t – každá vrstva leží na té pod ní nejvýš o 45° (tisk shora dolů i zdola nahoru bez převisu).
        Vytažení X minus klíny podél hran obrysu a kužely ve vydutých rozích. */
    const srazeneTeleso = (X, c, z1, zHore) => {
      const e = 0.05, uber = [];
      for (const pl of X.toPolygons()) {
        const n = pl.length;
        for (let i = 0; i < n; i++) {
          const a = pl[i], b = pl[(i + 1) % n], q = pl[(i + n - 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
          if (l < 1e-6) continue;
          // klín: v rovině (vzdálenost dovnitř od hrany, z) trojúhelník pod přímkou s + z = z1, vytažený podél hrany (vnitřek je vlevo)
          const tr = k(new CS([[[-e, z1 + e], [-e, z1 - c - e], [c + e, z1 - c - e]]], 'Positive'));
          uber.push(k(k(tr.extrude(l)).transform([-dy / l, dx / l, 0, 0, 0, 0, 1, 0, dx / l, dy / l, 0, 0, a[0], a[1], 0, 1])));
          // vydutý roh (zatáčka doprava): mezi klíny sousedních hran chybí kužel
          if ((a[0] - q[0]) * dy - (a[1] - q[1]) * dx < -1e-9) uber.push(k(k(M.cylinder(c + 2 * e, c + 2 * e, 0, 20)).translate([a[0], a[1], z1 - c - e])));
        }
      }
      const blok = vytahni(X, z1 - c, zHore);
      return uber.length ? k(blok.subtract(k(M.union(uber)))) : blok;
    };
    try {
      const prubeh = (text, podil) => { if (volby.prubeh) volby.prubeh(text, podil); };
      /* ---------- tělo ---------- */
      prubeh('tělo', 0.05);
      const cestyM = sitC.cesty.map(c => k(naManifold(w, K.sitCesty(c, p, dr))));
      cestyM.forEach((m, i) => { if (m.status() !== 'NoError') throw new Error(`${sitC.cesty[i].jmeno}: síť cesty není uzavřená (${m.status()})`); });
      // čepy pat (D-profil plochou k drážce), délka = zakotvení
      const Lc = ps.zakotveni - 0.6;
      const dProfil = (pa, rozsir) => {
        const r = pa.rp + rozsir, f = pa.f + rozsir, U = pa.U, V = [-U[1], U[0]];
        const B = [];
        const n = 40;
        for (let i = 0; i < n; i++) {
          const a = 2 * Math.PI * i / n, x = r * Math.cos(a), y = Math.max(pa.obe ? -f : -Infinity, Math.min(r * Math.sin(a), f));
          B.push([pa.P[0] + V[0] * x + U[0] * y, pa.P[1] + V[1] * x + U[1] * y]);
        }
        return poly(B);
      };
      /** Vyplní díry v rovinném tvaru (sjednocené čepy sousedních pat by jinak obklopily ostrůvek). */
      const vypln = cs => { const P = cs.toPolygons().filter(pl => { let A = 0; for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; A += a[0] * b[1] - b[0] * a[1]; } return A > 0; }); return poly(P.length === 1 ? P[0] : P); };
      const sjedCS = a => a.reduce((x, y) => (x ? k(x.add(y)) : y), null);
      const capyCS = vypln(sjedCS(L.paty.map(pa => dProfil(pa, 0))));
      const capy = [vytahni(capyCS, L.Hb - Lc, L.Hb + 0.6)];
      let telo = sjed(cestyM.concat(capy));
      // náběh paty: průřez jazyka je větší než čep (osazení 1,1 mm kolem, u plochy D až několik mm) – nastojato na čepu by se
      // osazení tisklo vodorovně do vzduchu. Pod úrovní podstavy se proto průřez jazyka zmenšuje pod 45° až na čep;
      // hrdlo v podstavě dostane stejné zahloubení (o.nabeh). Hloubka = kde ze zmenšeného průřezu zbude jen čep.
      o.nabeh = null;
      if (tisk.nabehPaty) {
        let X = k(k(telo.slice(L.Hb + 0.05)).intersect(sjedCS(L.paty.map(pa => kruh(pa.r + 3, pa.P[0], pa.P[1], 32)))));
        // náběh nesmí zahradit cestu zdroji ani vodičům: štěrbiny průchodů (okraje drážky je shora překrývají) a otvory vodičů se vynechají
        const pruchody = [];
        L.paty.forEach((pa, ip) => {
          if (L.kanal) for (const pr of L.kanal.prochody.filter(x => x.pata === ip)) pruchody.push(obdelnik(pr.c[0], pr.c[1], pr.ws + 0.4, pr.ts + 0.4, Math.atan2(pr.V[1], pr.V[0])));
          else { pruchody.push(kruh(pa.rk + 0.2, pa.kabel[0], pa.kabel[1], 20)); if (pa.kabel2) pruchody.push(kruh(pa.rk + 0.2, pa.kabel2[0], pa.kabel2[1], 20)); }
        });
        const Xcely = k(X.simplify(0.02));
        X = pruchody.length ? k(k(Xcely.subtract(sjedCS(pruchody))).simplify(0.02)) : Xcely;
        if (!X.isEmpty()) {
          const cepy0 = k(capyCS.offset(0.05, 'Round')), strop = Math.max(0.8, Lc - 3);
          let c = 0.4, zbyde = 0;
          for (; ; c += 0.4) { zbyde = k(k(X.offset(-c, 'Round')).subtract(cepy0)).area(); if (zbyde < 0.05 || c + 0.4 > strop + 1e-9) break; }
          // sražení se s povrchem jazyka musí protnout napříč, ne ležet v jeho ploše (jinak sloučení nechá nulové třísky):
          // kužel je o 0,03 mm širší než průřez a končí 0,06 mm nad podstavou – u paty zbude lem 0,09 mm, pod rozlišením tisku
          const LEM = 0.06, PRES = 0.03;
          telo = k(telo.add(srazeneTeleso(k(X.offset(LEM + PRES, 'Round')), c + LEM, L.Hb + LEM, L.Hb + LEM)));
          o.nabeh = { X: Xcely, hloubka: c, zbyde };
        }
      }
      // označení: číslo paty ražené do spodní plochy čepu (čte se zespodu, šipka / horní strana čísla míří k ploše D = k drážce),
      // nevejde-li se, tečky (počet = číslo), jinak nic; čep se nezeslabí (0,4 mm) a zůstane uvnitř D-profilu odsazeného o 0,8 mm
      const OZ = p.oznaceni || { styl: 'vypnute' }, oznacit = OZ.styl !== 'vypnute';
      o.oznaceni = { styl: OZ.styl, nahore: !!(oznacit && OZ.nahore), paty: L.paty.map((pa, i) => ({ cislo: i + 1, cep: null, hrdlo: null, nahore: null })), spoje: [] };
      if (oznacit) {
        const zb = L.Hb - Lc, razy = [];
        L.paty.forEach((pa, i) => {
          const V = [-pa.U[1], pa.U[0]], vnitrek = k(dProfil(pa, 0).offset(-0.8, 'Round')), zaz = o.oznaceni.paty[i];
          for (const druh of ['cislo+sipka', 'cislo', 'tecky']) {
            const ob = obrysZnacky(String(i + 1), druh), jde = [];
            for (let sU = -pa.rp; sU <= pa.rp; sU += 0.2) {
              const c = [pa.P[0] + pa.U[0] * sU, pa.P[1] + pa.U[1] * sU];
              const cs = poly(umistiZnacku(ob, c, V, pa.U));
              if (k(cs.subtract(vnitrek)).area() < 1e-4) jde.push(sU);
            }
            if (!jde.length) continue;
            const sU = jde[Math.floor(jde.length / 2)], c = [pa.P[0] + pa.U[0] * sU, pa.P[1] + pa.U[1] * sU];
            razy.push(vytahni(poly(umistiZnacku(ob, c, V, pa.U)), zb - 1, zb + ZN.hl));
            zaz.cep = druh; zaz.cepBod = c;
            break;
          }
        });
        if (razy.length) { const r = sjed(razy); telo = k(telo.subtract(r)); capy[0] = k(capy[0].subtract(r)); }
      }
      /* ---------- podstava ---------- */
      prubeh('podstava', 0.3);
      const Hb = L.Hb, tl = L.tl, strop = L.strop, st = ps.stena;
      const vrstvyVnejsi = [];
      vrstvyVnejsi.push({ z: 0, B: odsad(L.B, 0.8) }, { z: 0.8, B: L.B });
      const eH = Math.min(hranaP(p), Hb - tl - 2), z0h = Hb - eH;
      if (z0h > 0.8 + 0.01) vrstvyVnejsi.push({ z: z0h, B: L.B });
      for (let i = 1; i <= 10; i++) { const z = z0h + eH * i / 10; vrstvyVnejsi.push({ z, B: odsad(L.B, hranaOdsazeni(p, z)) }); }
      let podstava = k(vrstvy(w, vrstvyVnejsi.filter((v, i, a) => i === 0 || v.z > a[i - 1].z + 1e-6)));
      // dutina: polička pro víčko (stěna 1,2) + hlavní dutina, u horní hrany se zužuje se zaoblením
      const zStrop = Hb - strop;
      const vrDut = [{ z: tl - 0.01, B: odsad(L.B, st) }];
      const zEdge = Math.max(tl + 0.5, Math.min(zStrop, z0h));
      if (zEdge > tl) vrDut.push({ z: zEdge, B: odsad(L.B, st) });
      for (let i = 1; i <= 6; i++) { const z = zEdge + (zStrop - zEdge) * i / 6; if (z > vrDut[vrDut.length - 1].z + 1e-3) vrDut.push({ z, B: odsad(L.B, st + hranaOdsazeni(p, z)) }); }
      const dutina = sjed([k(vrstvy(w, vrDut)), k(vrstvy(w, [{ z: -1, B: odsad(L.B, 1.2) }, { z: tl, B: odsad(L.B, 1.2) }]))]);
      podstava = k(podstava.subtract(dutina));
      const plnyObrys = poly(odsad(L.B, st)), stredDutiny = plnyObrys;
      // přepážka závaží + chodby
      const vnitrni = [];
      let oblastZavazi = null, plochaZavazi = 0, tezisteZavazi = [0, 0], objemZubu = 0;
      const lite = !!(p.zavazi.pouzit && K.PLNIVA[p.zavazi.plnivo].lite);
      if (L.podil) {
        const Bp = L.B.map(q => [q[0] * L.podil, q[1] * L.podil]);
        const pas = k(k(poly(Bp).offset(0.8, 'Round')).subtract(k(poly(Bp).offset(-0.8, 'Round'))));
        let chodbyCS = null, stenyChodeb = [];
        for (const ch of L.chodby) {
          const Rr = polomerObrysu(L.B, ch.a) + 5, c = [Math.cos(ch.a), Math.sin(ch.a)];
          const obd = obdelnik(c[0] * Rr / 2, c[1] * Rr / 2, Rr, ch.s, ch.a);
          chodbyCS = chodbyCS ? k(chodbyCS.add(obd)) : obd;
          const n = [-c[1], c[0]];
          for (const sg of [1, -1]) stenyChodeb.push(obdelnik(c[0] * Rr / 2 + n[0] * sg * (ch.s / 2 + 0.8), c[1] * Rr / 2 + n[1] * sg * (ch.s / 2 + 0.8), Rr, 1.6, ch.a));
        }
        let steny = pas;
        if (chodbyCS) steny = k(steny.subtract(chodbyCS));
        for (const s of stenyChodeb) steny = k(steny.add(k(k(s.subtract(k(poly(Bp).offset(-0.2)))).intersect(stredDutiny))));
        vnitrni.push(vytahni(steny, L.liteDno ? 0 : tl, zStrop + 0.4));
        oblastZavazi = k(k(stredDutiny.subtract(k(poly(Bp).offset(0.8)))));
        if (chodbyCS) oblastZavazi = k(oblastZavazi.subtract(k(chodbyCS.offset(1.6))));
        plochaZavazi = oblastZavazi.area();
        // litá výplň: ozuby po obvodu vnější stěny komory – vodorovná spodní plocha (výplň nevypadne), horní plocha skosená 50°
        // (tisk vzhůru nohama: spodní plocha míří vzhůru, šikmá dolů pod 40° od svislice → bez podpor)
        if (lite && p.zavazi.ozuby) {
          const z0 = L.liteDno ? 0 : tl, hh = zStrop - z0, vZubu = 1.8, hlZubu = 1.5;
          const komora = k(oblastZavazi.offset(0.6, 'Round'));
          for (const f of [0.3, 0.65]) {
            const zt = z0 + hh * f;
            const plny = k(vrstvy(w, [{ z: zt, B: odsad(L.B, st - 0.4) }, { z: zt + vZubu, B: odsad(L.B, st - 0.4) }]));
            const sikma = k(vrstvy(w, [{ z: zt - 0.01, B: odsad(L.B, st + hlZubu) }, { z: zt + vZubu, B: odsad(L.B, st) }, { z: zt + vZubu + 0.01, B: odsad(L.B, st) }]));
            const zub = k(k(plny.subtract(sikma)).intersect(vytahni(komora, zt - 1, zt + vZubu + 1)));
            vnitrni.push(zub);
            objemZubu += k(zub.intersect(vytahni(oblastZavazi, zt - 1, zt + vZubu + 1))).volume();
          }
        }
        o.oblastZavaziBody = oblastZavazi.toPolygons();
        // těžiště plochy závaží
        let ax = 0, ay = 0, A = 0;
        for (const pl of oblastZavazi.toPolygons()) for (let i = 0; i < pl.length; i++) {
          const a = pl[i], b = pl[(i + 1) % pl.length], cr = a[0] * b[1] - b[0] * a[1];
          A += cr; ax += (a[0] + b[0]) * cr; ay += (a[1] + b[1]) * cr;
        }
        if (Math.abs(A) > 1e-6) tezisteZavazi = [ax / (3 * A), ay / (3 * A)];
      }
      // hrdla pat (náboj pod stropem) + otvory čepů a vodičů
      const hrdla = [], otvory = [], zH0 = Hb - K.hloubkaHrdla(p);   // dno hrdel (silný strop → hrdlo aspoň 1,5 mm pod stropem)
      {
        const strb = (pr, o2) => obdelnik(pr.c[0], pr.c[1], pr.ws + 2 * o2, pr.ts + 2 * o2, Math.atan2(pr.V[1], pr.V[0]));
        const tvar = vypln(sjedCS(L.paty.map((pa, ip) => {
          let t = k(dProfil(pa, vs));
          if (L.kanal) { for (const pr of L.kanal.prochody.filter(x => x.pata === ip)) t = k(t.add(strb(pr, 0))); }
          else { t = k(t.add(kruh(pa.rk, pa.kabel[0], pa.kabel[1], 20))); if (pa.kabel2) t = k(t.add(kruh(pa.rk, pa.kabel2[0], pa.kabel2[1], 20))); }
          return t;
        })));
        hrdla.push(vytahni(k(tvar.offset(2.4, 'Round')), zH0, zStrop + 0.4));
        otvory.push(vytahni(tvar, zH0 - 1, Hb + 1));
        // zahloubení pro náběh pat (průřez jazyka + vůle spoje, sražený pod 45°; o vůli hlubší než náběh)
        if (o.nabeh) otvory.push(srazeneTeleso(k(o.nabeh.X.offset(vs, 'Round')), o.nabeh.hloubka + vs + 0.2, Hb, Hb + 1));
        if (L.kanal) for (const pr of L.kanal.prochody) {
          // zaoblená (stupňovitě sražená) hrana vstupu nahoře a výstupu dole na straně ohybu
          for (const [o2, z0, z1] of [[0.9, Hb - 0.3, Hb + 1], [0.6, Hb - 0.6, Hb + 1], [0.3, Hb - 0.9, Hb + 1], [1.5, zH0 - 1, zH0 + 0.5], [0.75, zH0 - 1, zH0 + 1.25]]) otvory.push(vytahni(strb(pr, o2), z0, z1));
        }
      }
      // sloupky šroubů víčka
      for (const s of L.srouby) {
        hrdla.push(vytahni(kruh(3.6, s.x, s.y), tl, zStrop + 0.4));
        otvory.push(vytahni(kruh(p.viko.pilot / 2, s.x, s.y, 20), tl - 1, tl + Math.min(12, zStrop - tl - 1)));
      }
      // součástky
      for (const q of L.prvky) {
        if (q.nevejde) continue;
        if (q.druh === 'vypinac' || q.druh === 'pot') {
          hrdla.push(vytahni(kruh(q.r + 2, q.x, q.y), zStrop - 2, zStrop + 0.4));
          otvory.push(vytahni(kruh(q.r, q.x, q.y, 40), zStrop - 3, Hb + 1));
          if (q.kolik) otvory.push(vytahni(kruh(q.kolik.r, q.x + Math.cos(q.kolik.a + Math.PI / 2) * q.kolik.od, q.y + Math.sin(q.kolik.a + Math.PI / 2) * q.kolik.od, 16), zStrop - 1, zStrop + 1.2));
        } else if (q.druh === 'modul') {
          const ram = k(obdelnik(q.x, q.y, q.sx + 3.2, q.sy + 3.2, q.a).subtract(obdelnik(q.x, q.y, q.sx, q.sy, q.a)));
          hrdla.push(vytahni(ram, Math.max(tl + 0.5, zStrop - (q.h || p.elektro.modH) - 1), zStrop + 0.4));
          if (q.dotyk) {
            // dotyková ploška: strop nad snímačem zeslabený na 1,2 mm, nahoře mělký kroužek jako značka „sem sáhni“
            otvory.push(vytahni(obdelnik(q.x, q.y, q.sx, q.sy, q.a), zStrop - 1, Hb - 1.2));
            otvory.push(vytahni(k(kruh(7, q.x, q.y, 48).subtract(kruh(6.2, q.x, q.y, 48))), Hb - 0.4, Hb + 1));
          }
        }
      }
      // zdroj v jednom kuse vede volně dutinou od štěrbiny ke štěrbině (dřív ho vedly dvě stěny visící ze stropu – v dutině
      // dělaly nepřehledné smyčky kolem hrdel); doporučená trasa L.kanal zůstává pro délku zdroje, výkres a návod
      // vlastní otvory: bok (radiálně stěnou), vrch (stropem); zeslabení stěny pro panelovou montáž a osazení matice zevnitř
      const radialne = (cs, r0, r1, th, z) => k(k(k(k(cs.extrude(r1 - r0)).translate([0, 0, r0])).rotate([90, 0, th * 180 / Math.PI + 90])).translate([0, 0, z]));
      for (const q of L.otvory) {
        const ob = obrysOtvoru(q.o, q.misto === 'bok' && q.o.tvar === 'kruh' && p.diry !== 'kruh'), cs = poly(ob), o2 = q.o;
        if (q.misto === 'bok') {
          const vn = q.R - st, stena = o2.stena > 0 && o2.stena < st ? o2.stena : st;
          otvory.push(radialne(cs, vn - 2, q.R + 2, q.a, q.zc));
          if (stena < st) otvory.push(radialne(k(cs.offset(3, 'Round')), vn - 2, q.R - stena, q.a, q.zc));
          if (o2.maticeD > 0 && o2.maticeT > 0) otvory.push(radialne(kruh(o2.maticeD / 2), vn - 2, q.R - stena + o2.maticeT, q.a, q.zc));
        } else if (!q.nevejde) {
          const posun = c2 => k(k(c2.rotate(q.a * 180 / Math.PI)).translate([q.x, q.y]));
          const stena = o2.stena > 0 && o2.stena < strop ? o2.stena : strop;
          otvory.push(vytahni(posun(cs), zStrop - 4, Hb + 1));
          if (stena < strop) otvory.push(vytahni(posun(k(cs.offset(3, 'Round'))), zStrop - 4, Hb - stena));
          if (o2.maticeD > 0 && o2.maticeT > 0) otvory.push(vytahni(posun(kruh(o2.maticeD / 2)), zStrop - 4, Hb - stena + o2.maticeT));
        }
      }
      if (L.usb) {
        const u = L.usb, c = [Math.cos(u.a), Math.sin(u.a)], n = [-c[1], c[0]];
        // otvor pro konektor (přes stěnu), zarážky desky shora
        const ot = vytahni(obdelnik(c[0] * (u.R - st / 2), c[1] * (u.R - st / 2), st * 3 + 2, u.w, u.a), u.zc - u.h / 2, u.zc + u.h / 2);
        otvory.push(ot);
        for (const sg of [1, -1]) {
          const d = u.R - st - u.pcbD + 2.5, x = c[0] * d + n[0] * sg * (u.pcbW / 2 - 1.5), y = c[1] * d + n[1] * sg * (u.pcbW / 2 - 1.5);
          hrdla.push(vytahni(obdelnik(x, y, 3, 3, u.a), u.zPcb + u.pcbT, zStrop + 0.4));
        }
      }
      if (L.zarez) {
        // zářez na kabel: otevřená drážka od spodní hrany, nahoře půlkruh; volitelně zúžení uprostřed stěny (kabel se zacvakne)
        // a sražené hrany. Tisk vzhůru nohama: zářez je otevřený nahoru, bez převisu.
        const z = L.zarez, cz = Math.max(z.w / 2, z.h - z.w / 2);   // všechny oblouky soustředné (jinak se vrcholy dotknou → degenerované trojúhelníky)
        const profil = sirka => { const r = sirka / 2, B2 = [[r, -2]]; for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; B2.push([r * Math.cos(a), cz + r * Math.sin(a)]); } B2.push([-r, -2]); return poly(B2); };
        const R = z.R, tz = (st - 1.2) / 2;
        if (z.uzky && z.uzky < z.w - 0.05) {
          otvory.push(radialne(profil(z.w), R - st - 2, R - st + tz, z.a, 0), radialne(profil(z.w), R - tz, R + 2, z.a, 0), radialne(profil(z.uzky), R - st - 2, R + 2, z.a, 0));
        } else otvory.push(radialne(profil(z.w), R - st - 2, R + 2, z.a, 0));
        // sražení 0,45 mm (ne 0,6 – rovina by splynula s hranou zúžení a booleany by nechaly degenerované trojúhelníky)
        if (z.hrana) otvory.push(radialne(profil(z.w + 0.9), R - 0.45, R + 2, z.a, 0), radialne(profil(z.w + 0.9), R - st - 2, R - st + 0.45, z.a, 0));
        if (z.sloupek) hrdla.push(vytahni(kruh(z.sloupek.r, z.sloupek.x, z.sloupek.y, 24), tl + 0.6, zStrop + 0.4));
      }
      // větrání: odvod v horní ploše (šikmé lamely ke středu – zvenku není vidět dovnitř) nebo v horní části boku (lamely stoupají
      // dovnitř), přívod ve spodku boku; síťka = tenké pruty v první vrstvě (strop leží na podložce)
      o.vetrani = null;
      const ventOtvory = [];   // průduchy skrz komoru – nejsou výplní
      const ventVrch = [], ventVrch2D = [], ventSit2D = [];   // otvory v horní ploše (síťka jen do nich) a jejich stopa nahoře (rytina se jim vyhne)
      if (L.vetrani) {
        const V = L.vetrani;
        o.vetrani = { odvod: V.odvod.length, privod: V.privod.length, Aodvod: V.Aodvod, Aprivod: V.Aprivod };
        V.odvod.concat(V.privod).forEach((q, i) => {
          const ob = obrysVetrani(Object.assign({}, p.vetrani, { vyska: V.vyskaEf }), i);
          for (const P of ob.polys) {
            const cs = poly(P);
            if (q.misto === 'vrch') {
              let m = k(cs.extrude(strop + 2));
              if (V.lamely) m = k(m.warp(v3 => { v3[1] -= Math.max(0, v3[2] - 1) * 0.8; }));   // horní konec blíž ke středu
              const ot = k(k(k(m.rotate([0, 0, q.a * 180 / Math.PI - 90])).translate([q.x, q.y, zStrop - 1])));
              otvory.push(ot); ventVrch.push(ot);
              const posunH = V.lamely ? strop * 0.8 : 0;   // stopa otvoru v horní ploše (u lamel posunutá ke středu)
              const stopa = o2 => k(k(k(cs.offset(o2, 'Round')).rotate(q.a * 180 / Math.PI - 90)).translate([q.x - Math.cos(q.a) * posunH, q.y - Math.sin(q.a) * posunH]));
              ventVrch2D.push(stopa(1.5)); ventSit2D.push(stopa(1));
            } else if (q.misto === 'bok') {
              const doBoku = m2 => k(k(m2.rotate([90, 0, q.a * 180 / Math.PI + 90])).translate([0, 0, q.zc]));
              if (V.pruduchy) {
                // průduch skrz komoru závaží: ve stěně otvor zvoleného tvaru, za ní chodbička kapkového průřezu (špička dolů =
                // ve vzhůru nohama tištěné podstavě nahoru) v plášti 1,2 mm se střechou 45° – výplň ho obteče, tiskne se bez podpor;
                // dlouhý úzký průduch je sám clonou proti světlu (rovný, bez lamel)
                const rP = q.rIn + 0.8;   // střed pásu přepážky
                // špička / střecha přesně na 45° (nejnižší y − |x| a nejvyšší y + |x| obrysu) – stejně jako meze v rozvržení
                const hrot = y => poly([[0, y], [-0.01, y + 0.01], [0.01, y + 0.01]]), bodyCS = c2 => c2.toPolygons().flat();
                const pruchod = k(k(cs.add(hrot(Math.min(...bodyCS(cs).map(b2 => b2[1] - Math.abs(b2[0])))))).hull());
                const pl = k(pruchod.offset(1.2, 'Round'));
                const yStr = Math.max(...bodyCS(pl).map(b2 => b2[1] + Math.abs(b2[0])));
                const plast = k(k(pl.add(poly([[0, yStr], [0.01, yStr - 0.01], [-0.01, yStr - 0.01]]))).hull());
                vnitrni.push(doBoku(k(k(plast.extrude(q.R - st + 0.4 - (rP - 0.8))).translate([0, 0, rP - 0.8]))));
                const ot = doBoku(k(k(cs.extrude(st + 4)).translate([0, 0, q.R - st - 2])));
                const ch = doBoku(k(k(pruchod.extrude(q.R - st + 0.3 - (rP - 2.5))).translate([0, 0, rP - 2.5])));
                otvory.push(ot, ch); ventOtvory.push(ot, ch);
              } else {
                let m = k(k(cs.extrude(st + 4)).translate([0, 0, q.R - st - 2]));
                if (V.lamely) m = k(m.warp(v3 => { v3[1] += (q.R - v3[2]) * 1.0; }));   // 45° – tisk vzhůru nohama bez podpor
                otvory.push(doBoku(m));
              }
            }
          }
        });
      }
      if (L.bok) {
        const b = L.bok, c = [Math.cos(b.a), Math.sin(b.a)];
        otvory.push(vytahni(obdelnik(c[0] * (b.R - st / 2), c[1] * (b.R - st / 2), st * 3 + 2, b.w, b.a), b.zc - b.h / 2, b.zc + b.h / 2));
      }
      if (vnitrni.length || hrdla.length) podstava = k(podstava.add(k(k(sjed(vnitrni.concat(hrdla))).intersect(vytahni(plnyObrys.offset(0.6), 0, Hb)))));
      podstava = k(podstava.subtract(sjed(otvory)));
      // síťka: pruty 0,6 mm po 1,6 mm (dvě kolmé řady) jen uvnitř větracích otvorů (ne v jiných prázdných místech – drobné
      // odtržené kousky by podstavu „rozpadly“); u šikmých lamel je otvor nahoře posunutý ke středu o strop · 0,8 → větší kruh
      const sitkaPruty = (body, z0, z1, posun) => {
        const tyc = [];
        for (const q of body) {
          const ob = obrysVetrani(Object.assign({}, p.vetrani, { vyska: L.vetrani.vyskaEf }), 0), R2 = Math.hypot(ob.w, ob.h) / 2 + 1 + (posun || 0);
          for (let d = -R2; d <= R2; d += 1.6) { tyc.push(obdelnik(q.x + Math.cos(q.a) * d, q.y + Math.sin(q.a) * d, 0.6, 2 * R2, q.a)); tyc.push(obdelnik(q.x - Math.sin(q.a) * d, q.y + Math.cos(q.a) * d, 0.6, 2 * R2, q.a + Math.PI / 2)); }
        }
        return tyc.length ? vytahni(k(CS.union(tyc)), z0, z1) : null;
      };
      if (L.vetrani && L.vetrani.sitka) {
        const vr = L.vetrani.odvod.filter(q => q.misto === 'vrch');
        if (vr.length && ventVrch.length) { const pr = sitkaPruty(vr, Hb - 0.6, Hb, L.vetrani.lamely ? strop * 0.8 : 0); if (pr) podstava = k(podstava.add(k(pr.intersect(vytahni(sjedCS(ventSit2D), Hb - 0.6, Hb))))); }   // pruty zasahují 1 mm do stěny otvoru – spojení plochou, ne hranou
        // drobné odštěpky prutů (dotyk jen hranou na šikmé stěně otvoru) pryč – podstava musí být jeden celek
        const ks = podstava.decompose().map(k);
        if (ks.length > 1) podstava = k(M.union(ks.filter(x => x.volume() > 0.5)));
      }
      // označení hrdel: číslo se šipkou ve stropu dutiny vedle hrdla (vidět zespodu při skládání, čte se stejně jako číslo na čepu),
      // ražené 0,4 mm do stropu nebo vystouplé 0,4 mm; místo jen tam, kde je strop plný a pod ním volná dutina (ne v komoře závaží –
      // výplň by ho zakryla, ne na hrdlech, sloupcích ani štěrbinách). Volitelně i ražené v horní ploše vedle paty (čte se shora).
      const vyjimkyZnacek = [];
      if (oznacit) {
        const hl = ZN.hl, sl = z => k(podstava.slice(z));
        const pod = k(k(sl(zStrop - 0.15)).add(k(sl(zStrop - 0.9))));
        const strop2 = k(k(sl(zStrop + 0.15)).intersect(k(sl(zStrop + hl + 0.45))));
        const zakryte = p.zavazi.pouzit && oblastZavazi ? k(oblastZavazi.offset(1, 'Round')) : null;
        const horni = o.oznaceni.nahore ? k(k(sl(Hb - 0.15)).intersect(k(sl(Hb - hl - 0.6)))) : null;
        const zTela = o.oznaceni.nahore ? k(k(telo.slice(Hb + 0.3)).offset(1.2, 'Round')) : null;
        const obsazeno = [], razy = [], pridat = [];
        const hledej = (pa, i, ob, R, N, povolene, zakazane) => {
          const r0 = pa.rp + vs + 2.4, a0 = Math.hypot(pa.P[0], pa.P[1]) > 1 ? Math.atan2(pa.P[1], pa.P[0]) : Math.atan2(-pa.U[1], -pa.U[0]);
          const uhly = Array.from({ length: 24 }, (_, j) => a0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * Math.PI / 12);
          const pul = Math.hypot(ob.w, ob.h) / 2;
          for (let d = r0 + 1 + pul * 0.6; d <= r0 + 26 + pul; d += 1.5) for (const a of uhly) {
            const c = [pa.P[0] + Math.cos(a) * d, pa.P[1] + Math.sin(a) * d];
            const cs = poly(umistiZnacku(ob, c, R, N)), ok = k(cs.offset(0.8, 'Round'));
            if (k(ok.subtract(povolene)).area() > 1e-3) continue;
            if (zakazane.some(z2 => z2 && k(ok.intersect(z2)).area() > 1e-3)) continue;
            if (obsazeno.some(z2 => k(ok.intersect(z2)).area() > 1e-3)) continue;
            return { cs, c };
          }
          return null;
        };
        L.paty.forEach((pa, i) => {
          const V = [-pa.U[1], pa.U[0]], zaz = o.oznaceni.paty[i];
          for (const druh of ['cislo+sipka', 'cislo', 'tecky']) {
            const ob = obrysZnacky(String(i + 1), druh), m2 = hledej(pa, i, ob, V, pa.U, strop2, [pod, zakryte]);
            if (!m2) continue;
            obsazeno.push(k(m2.cs.offset(1.5, 'Round')));
            if (OZ.styl === 'vystouple') pridat.push(vytahni(m2.cs, zStrop - hl, zStrop + 0.05));
            else razy.push(vytahni(m2.cs, zStrop - 1, zStrop + hl));
            zaz.hrdlo = druh; zaz.hrdloBod = m2.c;
            break;
          }
          if (horni) {
            // shora se čte normálně: vpravo = −V
            const ob = obrysZnacky(String(i + 1), 'cislo+sipka'), m2 = hledej(pa, i, ob, [-V[0], -V[1]], pa.U, horni, [zTela]);
            if (m2) { obsazeno.push(k(m2.cs.offset(1.5, 'Round'))); razy.push(vytahni(m2.cs, Hb - hl, Hb + 1)); vyjimkyZnacek.push(k(m2.cs.offset(1.5, 'Round'))); zaz.nahore = 'cislo+sipka'; zaz.nahoreBod = m2.c; }
          }
        });
        if (pridat.length) podstava = k(podstava.add(sjed(pridat)));
        if (razy.length) podstava = k(podstava.subtract(sjed(razy)));
      }
      // rytina horní plochy podle tvaru (letokruhy, žilky, žebra…) – drážky 0,7 × 0,5 mm mimo hrdla pat a součástky
      o.rytina = 0;
      if (ps.rytina) {
        const cary = vzorHorni(p, L.B);
        if (cary.length) {
          const pasky = [];
          for (const car of cary) for (let i = 1; i < car.length; i++) {
            const a = car[i - 1], b = car[i], dl = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (dl < 1e-3) continue;
            pasky.push(obdelnik((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dl + 0.7, 0.7, Math.atan2(b[1] - a[1], b[0] - a[0])));
          }
          let ryt = k(CS.union(pasky));
          let vyjimky = k(capyCS.offset(6, 'Round'));
          for (const q of L.prvky) if (!q.nevejde && (q.druh === 'vypinac' || q.druh === 'pot')) vyjimky = k(vyjimky.add(kruh(q.r + 4, q.x, q.y)));
          for (const q of L.otvory) if (q.misto !== 'bok' && !q.nevejde) vyjimky = k(vyjimky.add(kruh(Math.max(q.o.sirka || 8, q.o.vyska || 8) / 2 + 4, q.x, q.y)));
          for (const v2 of ventVrch2D) vyjimky = k(vyjimky.add(v2));
          for (const v2 of vyjimkyZnacek) vyjimky = k(vyjimky.add(v2));   // ražená čísla nahoře rytina nepřetne   // rytina nepřetne okraje větracích otvorů (ani pruty síťky)
          ryt = k(k(ryt.intersect(poly(odsad(L.B, Math.max(hranaP(p), 1) + 2)))).subtract(vyjimky));
          o.rytina = ryt.area();
          if (o.rytina > 1) podstava = k(podstava.subtract(vytahni(ryt, Hb - 0.5, Hb + 1)));
        }
      }
      /* ---------- víčko ---------- */
      prubeh('víčko', 0.55);
      const vb = p.viko.vule;
      let obrysVika = poly(odsad(L.B, 1.2 + vb));
      if (L.liteDno) {
        // víčko jen přes elektroniku (vnitřek přepážky a chodby), výplň komory je dnem
        const Bp = L.B.map(q => [q[0] * L.podil, q[1] * L.podil]);
        let vn = k(poly(Bp).offset(-0.8 - vb, 'Round'));
        for (const ch of L.chodby) { const Rr = polomerObrysu(L.B, ch.a) + 5, c = [Math.cos(ch.a), Math.sin(ch.a)]; vn = k(vn.add(obdelnik(c[0] * Rr / 2, c[1] * Rr / 2, Rr, ch.s - 2 * vb, ch.a))); }
        obrysVika = k(vn.intersect(obrysVika));
      }
      // zářez na kabel víčko nevyřezává: kabel vede stěnou nad víčkem (výška zářezu ≥ víčko + kabel, hlídá Kontrola)
      let viko = vytahni(obrysVika, 0, tl);
      const vikoOt = [], vikoPl = [];
      if (L.liteDno) { /* malé víčko: nalisovat a zalepit */ }
      else if (p.viko.upevneni === 'srouby') for (const s of L.srouby) vikoOt.push(vytahni(kruh(p.viko.dira / 2, s.x, s.y, 20), -1, tl + 1));
      else {
        // zaklapnutí: lemovka po obvodu s výstupky, do stěny podstavy důlky
        let lem = k(k(poly(odsad(L.B, st + vb))).subtract(k(poly(odsad(L.B, st + vb + 1.6)))));
        // mezery v lemu u součástek ve stěně a u stěn chodeb (šířka chodby + stěny 2 × 1,6 + vůle)
        for (const ch of L.mezery) { const Rr = polomerObrysu(L.B, ch.a) + 5, c = [Math.cos(ch.a), Math.sin(ch.a)]; lem = k(lem.subtract(obdelnik(c[0] * Rr / 2, c[1] * Rr / 2, Rr, ch.s + 4.2, ch.a))); }
        vikoPl.push(vytahni(lem, tl - 0.01, tl + 4));
        const Rr = 0.7;
        for (const a of L.zaklapy) {
          const R0 = polomerObrysu(L.B, a) - st - vb;
          const bod = [Math.cos(a) * R0, Math.sin(a) * R0, tl + 2.4];
          vikoPl.push(k(k(M.sphere(Rr, 16)).translate(bod)));
          podstava = k(podstava.subtract(k(k(M.sphere(Rr + 0.15, 16)).translate([Math.cos(a) * (R0 + 0.1), Math.sin(a) * (R0 + 0.1), tl + 2.4]))));
        }
      }
      for (const q of L.noz) {
        if (p.viko.nozicky === 'kapsy') vikoOt.push(vytahni(kruh(p.viko.nozickyD / 2 + 0.3, q.x, q.y, 32), -1, Math.min(1, tl - 0.8)));
        else vikoOt.push(vytahni(kruh(p.viko.nozickyD / 2, q.x, q.y, 24), -1, tl + 1));
      }
      if (L.usb) {
        const u = L.usb, c = [Math.cos(u.a), Math.sin(u.a)], d = u.R - st - u.pcbD / 2 - 1;
        vikoPl.push(vytahni(obdelnik(c[0] * d, c[1] * d, 6, 4, u.a), tl - 0.01, u.zPcb - 0.2));
      }
      // plnicí a odvzdušňovací otvor ve víčku nad komorou (lití do zavřené podstavy vzhůru nohama)
      o.plneni = null;
      if (lite && !L.liteDno && p.zavazi.lit === 'vicko' && oblastZavazi) {
        const pl = o.oblastZavaziBody, uvnitr = (x, y) => { let c = false; for (const q of pl) for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
        const kand = [];
        for (let i = 0; i < 72; i++) {
          const a = 2 * Math.PI * i / 72, R = polomerObrysu(L.B, a), rr = (R - st + R * L.podil + 0.8) / 2, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          const okraj = Math.min(...[0, 1, 2, 3].map(j => { const b = 2 * Math.PI * j / 4; return uvnitr(x + Math.cos(b) * 7, y + Math.sin(b) * 7) ? 99 : 0; }));
          if (uvnitr(x, y) && okraj > 0 && L.srouby.every(q => Math.hypot(q.x - x, q.y - y) > 10) && L.noz.every(q => Math.hypot(q.x - x, q.y - y) > p.viko.nozickyD / 2 + 8)) kand.push({ a, x, y });
        }
        if (kand.length) {
          const a = kand[0], b = kand.reduce((m, q) => (Math.abs(Math.atan2(Math.sin(q.a - a.a), Math.cos(q.a - a.a))) > Math.abs(Math.atan2(Math.sin(m.a - a.a), Math.cos(m.a - a.a))) ? q : m), kand[0]);
          vikoOt.push(vytahni(kruh(6, a.x, a.y, 32), -1, tl + 1), vytahni(kruh(2, b.x, b.y, 16), -1, tl + 1));
          o.plneni = { plnici: [a.x, a.y], odvzdusneni: [b.x, b.y] };
        }
      }
      const ventViko = [];
      if (L.vetrani) for (const [i, q] of L.vetrani.privod.entries()) if (q.misto === 'viko') {
        for (const P of obrysVetrani(Object.assign({}, p.vetrani, { vyska: L.vetrani.vyskaEf }), i).polys) { vikoOt.push(k(k(k(poly(P).extrude(tl + 2)).rotate([0, 0, q.a * 180 / Math.PI - 90])).translate([q.x, q.y, -1]))); ventViko.push(k(k(k(poly(P).offset(1, 'Round')).rotate(q.a * 180 / Math.PI - 90)).translate([q.x, q.y]))); }
      }
      if (vikoPl.length) viko = k(viko.add(sjed(vikoPl)));
      if (vikoOt.length) viko = k(viko.subtract(sjed(vikoOt)));
      if (L.vetrani && L.vetrani.sitka) {
        const vv = L.vetrani.privod.filter(q => q.misto === 'viko');
        if (vv.length && ventViko.length) { const pr = sitkaPruty(vv, 0, 0.6); if (pr) viko = k(viko.add(k(pr.intersect(vytahni(k(sjedCS(ventViko).intersect(obrysVika)), 0, 0.6))))); }
        const ks = viko.decompose().map(k);
        if (ks.length > 1) viko = k(M.union(ks.filter(x => x.volume() > 0.5)));
      }
      prubeh('kořeny', 0.6);
      /* ---------- kořeny stromu: samostatný díl (objímka kolem podstavy + kořeny po stole) ---------- */
      let korM = null;
      o.koreny = null;
      if (ps.tvar === 'korenovy') {
        // kořenová pata = výšková mapa (terén nad stolem) oříznutá obrysem, kde je vyšší než práh; uprostřed otvor pro kmen (podstavu)
        const KS = korenovySystem(p, L), pB = poly(L.B), VM = vyskaKorenu(p, L, KS, volby.krokKorenu || 0.8);
        const teren = k(naManifold(w, sitVyskoveMapy(VM)));
        if (teren.status() !== 'NoError') throw new Error('kořeny: síť terénu není uzavřená (' + teren.status() + ')');
        korM = k(teren.trimByPlane([0, 0, 1], 0));
        // kůra kmene: svislý plášť kolem podstavy se svislými rýhami (hladký – ne zubatý jako strmá výšková mapa)
        const hk2 = K.rng((ps.seed || 1) * 5 + 2), fazeK = Array.from({ length: 3 }, () => 2 * Math.PI * hk2());
        const kura = L.B.map(q => { const r0 = Math.hypot(q[0], q[1]), th = Math.atan2(q[1], q[0]), gk = 0.5 + 0.5 * Math.sin(41 * th + 2 * Math.sin(5 * th + fazeK[0])) * Math.sin(23 * th + fazeK[1]); const dd = PLAST_KMENE - 0.75 * gk; return [q[0] * (r0 + dd) / r0, q[1] * (r0 + dd) / r0]; });
        korM = k(korM.add(vytahni(k(poly(kura).subtract(k(pB.offset(0.1, 'Round')))), 0, KS.H0)));
        const vyrezy = [k(vytahni(k(pB.offset(0.25, 'Round')), -1, Hb + 20))];
        const vyrez = (a, sirka) => { const c = [Math.cos(a), Math.sin(a)], R0 = polomerObrysu(L.B, a); vyrezy.push(vytahni(obdelnik(c[0] * (R0 + 12), c[1] * (R0 + 12), 26, sirka, a), -1, Hb + 20)); };
        if (L.usb) vyrez(L.usb.a, L.usb.w + 6);
        if (L.zarez) vyrez(L.zarez.a, L.zarez.w + 4);
        if (L.bok) vyrez(L.bok.a, L.bok.w + 4);
        for (const q of L.otvory) if (q.misto === 'bok') vyrez(q.a, Math.max(q.o.sirka || 10, q.o.vyska || 10) + 4);
        korM = k(korM.subtract(sjed(vyrezy)));
        // drobné ostrůvky (konce kořenů pod prahem) pryč – díl je jeden celek
        korM = k(korM.simplify(0.01));   // tenké trojúhelníky po řezu obrysem pryč (až potom rozklad – zjednodušení může přetrhnout tenký krček)
        const kusy = korM.decompose().map(k).sort((x, y) => y.volume() - x.volume());
        if (kusy.length > 1) korM = kusy[0];
        o.koreny = { Hs: KS.H0, dosed: KS.dosed, cary: KS.cary, udalosti: KS.udalosti, vetvi: KS.vetvi, kusu: KS.koreny.length, vadnych: 0, odstraneno: kusy.length - 1, zakaz: KS.zakaz, mapa: { nx: VM.nx, ny: VM.ny, krok: VM.krok } };
      }

      /* ---------- tisk: dělení těla ---------- */
      prubeh('dělení na díly', 0.7);
      const del = rozdelTelo(w, p, sitC, dr, telo, capy, L, k);
      o.deleni = del.info;
      /* ---------- základna pro tisk nastojato: plotna v první vrstvě spojená s patami ----------
         jen díl, který stojí na čepech všech pat: tělo vcelku, nebo spodní díl vodorovného dělení (ostatní díly stojí na řezu / leží) */
      prubeh('základna', 0.75);
      let stab = null;
      const zbT = Hb - (ps.zakotveni - 0.6);
      // tělo vcelku (i z několika samostatných kusů – plotna je spojí) → jeden díl; vodorovně dělené → spodní díl se všemi patami
      const vcelku = del.info.strategie === 'cely' && del.dily.every(d => !d.poradi);
      const iSpodni = vcelku ? 0 : del.info.strategie === 'cely' ? del.dily.findIndex(d => d.poradi === 1 && d.paty && d.paty.length === L.paty.length && Math.abs(G3D.obal(d.tisk.poz)[2] - zbT) < 0.05) : -1;
      if (iSpodni < 0) o.stabilizace = { zadano: tisk.stabilizace, druh: 'zadna', metriky: STB.stihlost(p, sitC, L), mimo: true, stihle: [], poznamky: [] };
      else {
        const r = STB.stabilizuj(w, p, sitC, dr, L, telo, capyCS, k);
        o.stabilizace = r.info;
        if (r.pouzita) {
          const d0 = del.dily[iSpodni];
          const m0 = vcelku ? telo : k(naManifold(w, d0.tisk)), sv = k(m0.add(r.S)), s2 = sit(sv, r.S.originalID());
          const paty = vcelku ? L.paty.map((pa, i) => i) : d0.paty;
          o.stabilizace.objemKostry = sv.volume() - m0.volume();
          o.stabilizace.teles = s2.teles;
          stab = { i: iSpodni, vcelku, s: s2, paty, stitky: vcelku ? del.dily.flatMap(d => d.stitkyTisk || []) : d0.stitkyTisk || [], nazev: vcelku ? `Tělo se základnou (${cislaPat(paty)})` : d0.nazev };
        }
      }

      /* ---------- výstup ---------- */
      prubeh('sítě a souhrn', 0.9);
      const barva = K.BARVY[tisk.barva].hex;
      const tmavsi = posunBarvu(barva, -0.13), svetlejsi = posunBarvu(barva, 0.12);
      const sTelo = sit(telo), sPod = sit(podstava), sVik = sit(viko);
      o.telo = { objem: sTelo.objem, plocha: sTelo.plocha, teziste: teziste(sTelo.poz, sTelo.idx).C, teles: sTelo.teles };
      o.podstava = { objem: sPod.objem, plocha: sPod.plocha, teziste: teziste(sPod.poz, sPod.idx).C };
      o.viko = { objem: sVik.objem, plocha: sVik.plocha, teziste: teziste(sVik.poz, sVik.idx).C };
      const z0Z = L.liteDno ? 0 : tl, hZ = Math.max(0, zStrop - z0Z);
      // objem a těžiště výplně přesně: hranol komory minus všechno, co v ní z podstavy zůstalo (ozuby, sloupky šroubů,
      // zúžení dutiny pod zaoblenou hranou) – plocha × výška by výplň nadsadila o ~3 %
      let objemZ = Math.max(0, plochaZavazi * hZ - objemZubu), tezZ = [tezisteZavazi[0], tezisteZavazi[1], z0Z + hZ / 2];
      if (oblastZavazi && hZ > 0.5) {
        let vypl = k(vytahni(oblastZavazi, z0Z, zStrop).subtract(podstava));
        if (ventOtvory.length) vypl = k(vypl.subtract(sjed(ventOtvory)));   // vnitřek průduchů není výplň
        const sv = sit(vypl);
        if (sv.objem > 0) { objemZ = sv.objem; tezZ = teziste(sv.poz, sv.idx).C; }
      }
      o.zavazi = { plocha: plochaZavazi, vyska: hZ, objem: objemZ, teziste: tezZ, lite, dno: L.liteDno, zuby: objemZubu };
      const sestava = [
        Object.assign({ nazev: 'Podstava', jmeno: 'podstava', barva: tmavsi }, sPod),
        Object.assign({ nazev: 'Víčko', jmeno: 'viko', barva: svetlejsi }, sVik),
      ];
      let sKor = null;
      if (korM) {
        sKor = sit(korM);
        const b = G3D.obal(sKor.poz);
        Object.assign(o.koreny, { objem: sKor.objem, plocha: sKor.plocha, teziste: teziste(sKor.poz, sKor.idx).C, teles: sKor.teles, obal: b, zMin: b[2], status: korM.status() });
        sestava.push(Object.assign({ nazev: 'Kořeny', jmeno: 'koreny', barva: posunBarvu(barva, -0.32) }, sKor));
      }
      const sestavaDily = del.dily.map((d, i) => ({ nazev: d.nazev, jmeno: d.jmeno, poz: d.sest.poz, idx: d.sest.idx, barva: del.dily.length > 1 ? (i % 2 ? posunBarvu(barva, -0.28) : posunBarvu(barva, 0.04)) : barva }));
      const dily = [];
      const dilyTela = del.dily.map(d => ({ nazev: d.nazev, jmeno: d.jmeno, poz: d.tisk.poz, idx: d.tisk.idx, objem: d.tisk.objem, plocha: d.tisk.plocha, teles: d.tisk.teles, barva, otocit: false, druh: 'telo', paty: d.paty, jazyky: d.jazyky, stitky: d.stitkyTisk }));
      // díl se základnou nahradí svůj čistý díl (plotna obarvená zvlášť); čisté díly zůstanou pro export „tělo bez základny“
      const dilSeZakladnou = stab && { nazev: stab.nazev, jmeno: stab.vcelku ? 'telo_stabilizace' : dilyTela[stab.i].jmeno, poz: stab.s.poz, idx: stab.s.idx, objem: stab.s.objem, plocha: stab.s.plocha, teles: stab.s.teles, barva, otocit: false, druh: 'telo', paty: stab.paty, jazyky: stab.vcelku ? L.paty.map((pa, i) => i) : dilyTela[stab.i].jazyky, stitky: stab.stitky, troj: stab.s.troj, kostra: o.stabilizace.objemKostry, stabilizace: o.stabilizace.druh };
      if (stab && stab.vcelku) dily.push(dilSeZakladnou);
      else dily.push(...dilyTela.map((d, i) => (stab && i === stab.i ? dilSeZakladnou : d)));
      for (const d of del.navic) dily.push(Object.assign({ barva: svetlejsi, otocit: false, druh: 'kolik' }, d));
      const stitkyHrdel = L.paty.map((pa, i) => ({ P: [pa.P[0], pa.P[1], Hb], txt: String(i + 1), druh: 'hrdlo' }));
      dily.push(Object.assign({ nazev: 'Podstava', jmeno: 'podstava', barva: tmavsi, otocit: true, druh: 'podstava', stitky: stitkyHrdel }, sPod));
      dily.push(Object.assign({ nazev: 'Víčko', jmeno: 'viko', barva: svetlejsi, otocit: false, druh: 'viko' }, sVik));
      if (sKor) dily.push(Object.assign({ nazev: 'Kořeny', jmeno: 'koreny', barva: posunBarvu(barva, -0.32), otocit: false, druh: 'koreny' }, sKor));
      // difuzor: krytky drážek z průsvitného PETG (rovné pásky, tisk naplocho)
      o.difuzor = null;
      if (dr.difuzor && dr.typ === 'U') {
        const pasky = paskyDifuzoru(w, p, sitC, dr, k);
        o.difuzor = { kusu: pasky.length, delka: pasky.reduce((a, q) => a + q.L, 0), profil: profilDifuzoru(p, dr) };
        pasky.forEach((q, i) => dily.push(Object.assign({ nazev: `Difuzor – ${q.jmeno}`, jmeno: `difuzor_${i + 1}`, barva: '#DCE9F2', otocit: false, druh: 'difuzor', delka: q.L }, sit(q.m))));
      }
      // světlo pro náhled
      const sv = svetla(p, sitC, dr);
      // štítky náhledu v sestavě: číslo u každého jazyka kousek nad podstavou (vně trasy), v dílech navíc písmena spojů
      const stitkyJazyku = L.paty.map((pa, i) => {
        const c = sitC.cesty[pa.cesta], idx = c.P.map((_, j) => j), poradi = pa.konec ? idx.reverse() : idx;
        const j = poradi.find(jj => c.P[jj][2] >= Hb + 14) ?? poradi[poradi.length - 1], Q = c.P[j];
        let ven = [Q[0], Q[1]], lv = Math.hypot(ven[0], ven[1]);
        if (lv < 2) { ven = [-pa.U[0], -pa.U[1]]; lv = 1; }
        const r = K.polomer(c, c.S[j]) + 3;
        return { P: [Q[0] + ven[0] / lv * r, Q[1] + ven[1] / lv * r, Q[2]], txt: String(i + 1), druh: 'jazyk' };
      });
      const stitky = { sestava: stitkyJazyku, dily: stitkyJazyku.concat(...del.dily.map(d => d.stitkySest.filter(q => q.druh === 'spoj'))) };
      const vysl = { sestava: [Object.assign({ nazev: 'Tělo', jmeno: 'telo', barva }, sTelo)].concat(sestava), sestavaDily: sestavaDily.concat(sestava), dily, svetla: sv, o, cas: Date.now() - t0, kalibrace: [], stitky, dilyBezStabilizace: stab ? dilyTela : null };
      if (volby.kalibrace) vysl.kalibrace = kalibrace(w, p, k, { telo, podstava, L, sit: sitC });
      return vysl;
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už smazáno */ } }
    }
  }
  /** Jen kalibrační vzorek (bez stavby celé lampy) – pro režim Kalibrace a export vzorku. */
  function jenKalibrace(w, p, model) {
    const smaz = [], k = x => { smaz.push(x); return x; };
    try {
      // pata, hrdlo a hlava otočky se vyříznou z hotového modelu (sítě sestavy), ostatní vzorky stačí z parametrů
      const m = model && model.sestava ? { telo: k(naManifold(w, model.sestava[0])), podstava: k(naManifold(w, model.sestava[1])), L: model.o.rozvrzeni, sit: model.o.sit } : null;
      return kalibrace(w, p, k, m);
    } finally { for (const x of smaz) { try { x.delete(); } catch (e) { /* už smazáno */ } } }
  }
  function posunBarvu(hex, d) {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => mezi(d > 0 ? x + (1 - x) * d : x * (1 + d), 0, 1));
    return '#' + c.map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }

  /* ---------------- dělení těla na tiskové díly ---------------- */
  /** Podíl plochy převisů (třída 2) sítě v dané poloze. */
  function previsy(poz, idx, uhel) {
    const T = G3D.tridyPrevisu(poz, idx, uhel);
    let A = 0, Ap = 0, zmin = Infinity;
    for (let i = 2; i < poz.length; i += 3) zmin = Math.min(zmin, poz[i]);
    for (let t = 0; t < T.length; t++) {
      const a = 3 * idx[3 * t], b = 3 * idx[3 * t + 1], c = 3 * idx[3 * t + 2];
      const ux = poz[b] - poz[a], uy = poz[b + 1] - poz[a + 1], uz = poz[b + 2] - poz[a + 2], vx = poz[c] - poz[a], vy = poz[c + 1] - poz[a + 1], vz = poz[c + 2] - poz[a + 2];
      const s = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      A += s;
      // strop ražené značky v ploše na podložce (vodorovně ve výšce ražení 0,4 mm): krátký most přes tah 0,8 mm – nepočítá se
      const hz = poz[a + 2] - zmin;
      if (hz > 0.3 && hz < 0.45 && Math.abs(poz[b + 2] - poz[a + 2]) < 1e-3 && Math.abs(poz[c + 2] - poz[a + 2]) < 1e-3) continue;
      if (T[t] === 2 || T[t] === 1) Ap += s;
    }
    return { plocha: Ap, podil: A ? Ap / A : 0 };
  }
  /** Rovina nejlépe proložená body cest (PCA): {n, d, odchylka}. */
  function rovinaTvaru(sitC) {
    const B = sitC.cesty.flatMap(c => c.P);
    const C = [0, 1, 2].map(i => B.reduce((s, q) => s + q[i], 0) / B.length);
    const Mx = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const q of B) { const d = sub(q, C); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) Mx[i][j] += d[i] * d[j]; }
    // nejmenší vlastní vektor: mocninná metoda na (tr·I − M)
    const tr = Mx[0][0] + Mx[1][1] + Mx[2][2];
    let v = [0.31, 0.77, 0.2];
    for (let it = 0; it < 200; it++) { const nv = [0, 1, 2].map(i => tr * v[i] - (Mx[i][0] * v[0] + Mx[i][1] * v[1] + Mx[i][2] * v[2])); v = norm(nv); }
    const d = dot(v, C);
    let odch = 0; for (const q of B) odch = Math.max(odch, Math.abs(dot(q, v) - d));
    return { n: v, d, C, odchylka: odch };
  }

  function rozdelTelo(w, p, sitC, dr, telo, capy, L, k) {
    const tisk = p.tisk, uhel = tisk.uhel, info = { strategie: 'cely', zadano: tisk.deleni, poznamky: [], dilu: 1 };
    const sTelo = sit(telo);
    const prevCely = previsy(sTelo.poz, sTelo.idx, uhel);
    info.previsVcelku = prevCely;
    const hlavni = sitC.cesty.filter(c => c.druh === 'hlavni');
    const rMin = Math.min(...sitC.cesty.filter(c => c.druh === 'hlavni').map(c => Math.min(c.r0, c.r1)));
    const rov = rovinaTvaru({ cesty: hlavni });
    const rovinny = rov.odchylka <= 0.3 * rMin && Math.abs(rov.n[2]) < 0.35;
    const jedenHlavni = hlavni.length === 1;
    const prijatelne = prevCely.plocha <= Math.max(150, 0.025 * sTelo.plocha);
    let s = tisk.deleni;
    if (s === 'auto') s = prijatelne ? 'cely' : rovinny ? 'rovina' : jedenHlavni ? 'useky' : 'cely';
    if (s === 'rovina' && !rovinny) { info.poznamky.push('Tvar není rovinný – půlky v rovině nejdou, tiskne se vcelku.'); s = 'cely'; }
    if (s === 'useky' && !jedenHlavni) { info.poznamky.push('Úseky podél trasy jdou jen u tvaru s jednou hlavní trasou – tiskne se vcelku.'); s = 'cely'; }
    let vysl = null;
    if (s === 'useky') {
      vysl = useky(w, p, sitC, dr, capy, L, k);
      if (vysl.dily.length < 2) { s = 'cely'; vysl = null; }
      else if (vysl.dily.length > tisk.maxDilu) {
        info.poznamky.push(`Úseků by bylo ${vysl.dily.length} (max. ${tisk.maxDilu}) – tiskne se vcelku s podporami.`);
        s = 'cely'; vysl = null;
      }
    }
    if (s === 'rovina') vysl = pulky(w, p, sitC, dr, telo, rov, k);
    if (s === 'cely') vysl = vcelku(w, p, sitC, dr, telo, k);
    info.strategie = s; info.dilu = vysl.dily.length;
    if (vysl.poznamky) info.poznamky.push(...vysl.poznamky);
    info.spoje = vysl.spoje || [];
    // které paty jsou v kterém dílu (bod uvnitř čepu) → jméno dílu s číslem paty, štítky náhledu (čep zespodu, spoje)
    const zb = p.podstava.vyska - (p.podstava.zakotveni - 0.6);
    // kterému jazyku díl patří: trasa paty (i s odbočkami) dílem prochází. Číslo jazyka = číslo paty = číslo ražené na čepu
    // a u hrdla v podstavě – stejné číslo nese název dílu i soubor STL (přání uživatele 8. 12.), i u dílů bez čepu.
    const vic = vysl.dily.length > 1;
    const stromyPat = L.paty.map(pa => { const st2 = [pa.cesta]; for (let zm = true; zm;) { zm = false; sitC.cesty.forEach((c2, j) => { if (!st2.includes(j) && c2.rodic && st2.includes(c2.rodic.cesta)) { st2.push(j); zm = true; } }); } return st2; });
    const vzorkyCest = !vic ? [] : sitC.cesty.map(c => { const out = []; let sPosl = -Infinity; for (let i = 0; i < c.P.length; i++) { if (c.S[i] - sPosl < 10 && i < c.P.length - 1) continue; sPosl = c.S[i]; const r = K.polomer(c, c.S[i]); out.push([c.P[i], add(c.P[i], mul(c.U[i], -0.45 * r)), add(c.P[i], mul(c.V[i], 0.45 * r))]); } return out; });
    for (const d of vysl.dily) {
      d.paty = L.paty.map((pa, i) => i).filter(i => {
        const pa = L.paty[i], V = [-pa.U[1], pa.U[0]], q = 0.37 * pa.rp, z = zb + 1.53;
        return [[0, 0], [q, 0], [-q, 0], [0, -q]].some(([a, b]) => bodVSiti(d.sest, [pa.P[0] + V[0] * a + pa.U[0] * b + 0.0137, pa.P[1] + V[1] * a + pa.U[1] * b + 0.0071, z]));
      });
      d.jazyky = L.paty.map((pa, i) => i); d.stitekJazyka = [];
      if (vic) {
        const b = G3D.obal(d.sest.poz);
        d.jazyky = d.jazyky.filter(i => {
          if (d.paty.includes(i)) return true;
          for (const j of stromyPat[i]) for (const trojice of vzorkyCest[j]) for (const Q of trojice) {
            if (Q[0] < b[0] || Q[0] > b[3] || Q[1] < b[1] || Q[1] > b[4] || Q[2] < b[2] || Q[2] > b[5]) continue;
            if (bodVSiti(d.sest, [Q[0] + 0.0137, Q[1] + 0.0071, Q[2] + 0.0053])) { d.stitekJazyka.push({ P: trojice[0], txt: String(i + 1), druh: 'jazyk' }); return true; }
          }
          return false;
        });
      }
      if (vic && !d.paty.length && d.jazyky.length) {
        // díl bez čepu: jméno podle jazyka, ke kterému patří („Tělo (jazyk 3) – díl 2 (zdola)“ místo „díl 2c“)
        const cj = cislaJazyku(d.jazyky);
        if (s === 'useky') d.nazev = `Tělo (${cj}) – úsek ${d.poradi}`;
        else if (s !== 'rovina' && d.poradi) d.nazev = `Tělo (${cj}) – díl ${d.poradi} (zdola)`;
        else if (s !== 'rovina' && d.kus) d.nazev = `Tělo (${cj}) – kus ${d.kus}`;
      }
      // půlky v rovině z několika kusů (smyčky kapky): místo „půlka A1“ jazyky, ke kterým kus patří
      if (vic && s === 'rovina' && d.kus && d.jazyky.length) { d.nazev = `Tělo (${cislaJazyku(d.jazyky)}) – půlka ${d.pul}`; if (d.jazyky.length > 1) d.jmeno = `jazyky${d.jazyky.map(i => i + 1).join('-')}_pulka${d.pul}`; }
      if (d.paty.length && vysl.dily.length > 1 && s !== 'rovina') {
        const cp = cislaPat(d.paty);
        // „Tělo (pata 2) – kus 2“: číslo paty hned za slovem Tělo (vzory překladu „Tělo – kus {j}“ by jinak spolkly i patu)
        if (s === 'useky') d.nazev = `Tělo (${cp}) – úsek ${d.poradi}`;
        else if (d.poradi) d.nazev = d.pis ? `Tělo (${cp}) – díl ${d.poradi}${d.pis} (zdola)` : `Tělo (${cp}) – díl ${d.poradi} (zdola)`;
        else if (d.kus) d.nazev = `Tělo (${cp}) – kus ${d.kus}`;
      }
      if (vic && d.jazyky.length === 1) {
        // soubor STL nese číslo jazyka: jazyk3_dil2.stl, jazyk2_usek1.stl …
        const kj = d.jazyky[0] + 1;
        d.jmeno = `jazyk${kj}_` + (s === 'useky' ? `usek${d.poradi}` : s === 'rovina' ? `pulka${d.pul}${d.kus || ''}` : d.poradi ? `dil${d.poradi}` : `kus${d.kus || 1}`);
      }
      const st = d.paty.map(i => ({ P: [L.paty[i].P[0], L.paty[i].P[1], zb], txt: String(i + 1), druh: 'pata' })).concat((d.znacky || []).map(q => ({ P: q.P, txt: q.txt, druh: 'spoj' })), d.paty.length ? [] : d.stitekJazyka);
      d.stitkySest = st;
      d.stitkyTisk = st.length && d.prevod ? d.prevod(st.map(q => q.P)).map((P2, j) => Object.assign({}, st[j], { P: P2 })) : st;
      delete d.prevod;
    }
    // stejné jméno dvakrát (dva kusy téhož jazyka v jednom patře, obě půlky smyčky…) → rozlišit písmenem
    for (const klic of ['nazev', 'jmeno']) {
      const pocet = new Map(); for (const d of vysl.dily) pocet.set(d[klic], (pocet.get(d[klic]) || 0) + 1);
      const por = new Map();
      for (const d of vysl.dily) if (pocet.get(d[klic]) > 1) { const n2 = por.get(d[klic]) || 0; por.set(d[klic], n2 + 1); const pis2 = 'abcdefghijklmnopqrstuvwxyz'[n2 % 26]; d[klic] = klic === 'jmeno' ? `${d[klic]}${pis2}` : / \(zdola\)$/.test(d[klic]) ? d[klic].replace(/ \(zdola\)$/, `${pis2} (zdola)`) : `${d[klic]} ${pis2}`; }
    }
    if (s === 'cely' && !prijatelne) info.podpory = true;
    info.rovina = rovinny ? rov : null;
    return { dily: vysl.dily, navic: vysl.navic || [], info };
  }

  /** Vcelku nastojato; vyšší než tiskárna → vodorovné řezy s kolíky. */
  function vcelku(w, p, sitC, dr, telo, k) {
    const tisk = p.tisk, s0 = sit(telo), b = G3D.obal(s0.poz), vyska = b[5] - b[2];
    const n = Math.ceil(vyska / Math.max(30, tisk.podlozkaZ - 4));
    if (n <= 1) {
      const casti = telo.decompose().map(k).filter(x => x.volume() > 1);
      if (casti.length < 2) return { dily: [{ nazev: 'Tělo lampy', jmeno: 'telo', sest: s0, tisk: s0 }] };
      return { dily: casti.map((x, j) => { const s = sit(x); return { nazev: `Tělo – kus ${j + 1}`, jmeno: `telo_${j + 1}`, sest: s, tisk: s, kus: j + 1 }; }) };
    }
    const hladiny = Array.from({ length: n - 1 }, (_, i) => b[2] + vyska * (i + 1) / n);
    const kusy = [];
    let zbytek = telo;
    for (const z of hladiny) {
      const [hore, dole] = zbytek.splitByPlane([0, 0, 1], z).map(k);
      kusy.push(dole); zbytek = hore;
    }
    kusy.push(zbytek);
    // kolíky v řezech: na každé cestě, která rovinou prochází, kousek od osy na straně proti drážce
    const navic = [], dily = [];
    const spoje = hladiny.map(z => {
      const body = [], prurezy = [];
      for (const c of sitC.cesty) for (let i = 0; i < c.P.length - 1; i++) {
        if ((c.P[i][2] - z) * (c.P[i + 1][2] - z) > 0) continue;
        const f = (z - c.P[i][2]) / ((c.P[i + 1][2] - c.P[i][2]) || 1), P = add(c.P[i], mul(sub(c.P[i + 1], c.P[i]), f));
        const r = K.polomer(c, c.S[i]), Uh = [c.U[i][0], c.U[i][1], 0], lu = len(Uh);
        const posun = lu > 0.2 ? mul(Uh, -0.3 * r / lu) : [0, 0, 0];
        prurezy.push({ C: P, up: lu > 0.2 ? mul(Uh, 1 / lu) : [0, 1, 0], r });
        if (Math.abs(c.T[i][2]) < 0.5) continue;   // šikmý průřez – kolík by vyšel ze stěny
        body.push({ P: add(P, posun), r: Math.min(tisk.kolikD / 2, 0.3 * r) });
      }
      return { z, body, prurezy };
    });
    // označení spojů: na obou plochách řezu stejné písmeno – A ↔ A
    const oznacit = p.oznaceni && p.oznaceni.styl !== 'vypnute', spojeInfo = [];
    // každá dvojice ploch má své písmeno (A, b, C…); víc dvojic než písmen → písmeno + číslo
    const nDvojic = spoje.reduce((a, sp) => a + sp.prurezy.length, 0);
    let poradiSpoje = 0;
    if (oznacit) spoje.forEach((sp, i) => sp.prurezy.forEach(q => { const j = poradiSpoje++; q.text = PISMENA_SPOJU[j % PISMENA_SPOJU.length] + (nDvojic > PISMENA_SPOJU.length ? String(Math.floor(j / PISMENA_SPOJU.length) + 1) : ''); spojeInfo.push({ text: q.text, rez: i, dily: [i + 1, i + 2], ok: [false, false], C: q.C }); }));
    const najdiSpoj = (i, j) => spojeInfo.find(x => x.rez === i && x.text === spoje[i].prurezy[j].text);
    const sKoliky = [];
    for (let i = 0; i < kusy.length; i++) {
      let m = kusy[i];
      const pod = spoje[i - 1], nad = spoje[i];
      const prid = [], ub = [];
      if (nad) for (const q of nad.body) {
        const l = Math.min(6, 2.5 * q.r + 2);
        if (tistenyKolik(tisk)) prid.push(k(naManifold(w, kolikSit(tisk, [q.P[0], q.P[1], nad.z - 0.4], [0, 0, 1], q.r, l + 0.4, -0.02))));
        else if (tisk.spoj === 'filament') ub.push(k(naManifold(w, valecSit([q.P[0], q.P[1], nad.z - l], [0, 0, 1], 0.875 + tisk.vuleSpoje / 2, l + 1))));
      }
      if (pod) for (const q of pod.body) {
        const l = Math.min(6, 2.5 * q.r + 2);
        if (tistenyKolik(tisk)) ub.push(k(naManifold(w, kolikSit(tisk, [q.P[0], q.P[1], pod.z - 1], [0, 0, 1], q.r, l + 1.4, tisk.vuleSpoje / 2))));
        else if (tisk.spoj === 'filament') ub.push(k(naManifold(w, valecSit([q.P[0], q.P[1], pod.z - 1], [0, 0, 1], 0.875 + tisk.vuleSpoje / 2, l + 1))));
      }
      if (prid.length) m = k(m.add(k(M(w).union(prid))));
      if (ub.length) m = k(m.subtract(k(M(w).union(ub))));
      sKoliky.push(m);
    }
    // značky spojů jen na dvojice, kde se písmeno vejde na obě plochy (jinak by jedna plocha zůstala bez páru)
    const plochy = [];   // {i (díl), sp (spojeInfo), P, n, up, text, r}
    if (oznacit) spoje.forEach((sp, i) => sp.prurezy.forEach((q, j) => {
      const inf = najdiSpoj(i, j);
      plochy.push({ i, inf, strana: 0, P: [q.C[0], q.C[1], sp.z], n: [0, 0, 1], up: q.up, text: q.text, r: q.r + 1 }, { i: i + 1, inf, strana: 1, P: [q.C[0], q.C[1], sp.z], n: [0, 0, -1], up: q.up, text: q.text, r: q.r + 1 });
    }));
    for (const f2 of plochy) f2.vejde = vyrazNaRez(w, k, sKoliky[f2.i], f2.P, f2.n, f2.up, f2.text, f2.r).ok;
    for (let i = 0; i < kusy.length; i++) {
      let m = sKoliky[i];
      const znacky = [];
      for (const f2 of plochy) {
        if (f2.i !== i || !plochy.filter(g => g.inf === f2.inf).every(g => g.vejde)) continue;
        const r = vyrazNaRez(w, k, m, f2.P, f2.n, f2.up, f2.text, f2.r);
        m = r.m;
        if (r.ok) { f2.inf.ok[f2.strana] = true; znacky.push({ P: r.C, Pin: r.Cin, txt: f2.text, druh: 'spoj' }); }
      }
      const casti = m.decompose().map(k).filter(x => x.volume() > 1);
      casti.forEach((x, j) => {
        const s = sit(x), pis = casti.length > 1 ? 'abcdefghijklmnopqrstuvwxyz'[j] || String(j + 1) : '';
        const zn = casti.length > 1 ? znacky.filter(q => bodVSiti(s, q.Pin)) : znacky;
        dily.push({ nazev: `Tělo – díl ${i + 1}${pis} (zdola)`, jmeno: `telo_${i + 1}${pis}`, sest: s, tisk: s, znacky: zn, poradi: i + 1, pis });
      });
    }
    return { dily, navic, spoje: spojeInfo, poznamky: [`Tělo je vyšší než tiskárna (${fmt(vyska, 0)} mm) – rozděleno vodorovně na ${kusy.length} díly.`] };
  }
  const M = w => w.Manifold;

  /** Půlky v rovině tvaru: obě ležící řezem na podložce, díry pro kolíky z filamentu nebo tištěné kolíky zvlášť. */
  function pulky(w, p, sitC, dr, telo, rov, k) {
    const tisk = p.tisk, n = rov.n, d = rov.d;
    const A = k(telo.trimByPlane(n, d)), B = k(telo.trimByPlane(mul(n, -1), -d));
    // místa kolíků: po cestách po ~55 mm (ne v patách a ne u konců)
    const mista = [];
    for (const c of sitC.cesty) {
      if (c.druh !== 'hlavni') continue;
      const krok = 55, n0 = Math.max(1, Math.floor((c.L - 30) / krok));
      for (let i = 0; i < n0; i++) {
        const s = 15 + (c.L - 30) * (i + 0.5) / n0, f = K.vDelce(c, s), r = K.polomer(c, s);
        if (f.P[2] < p.podstava.vyska + 8) continue;
        const P = sub(f.P, mul(n, dot(f.P, n) - d));
        const nahoru = dot(f.U, n);   // drážka míří k +n / −n / leží v rovině
        const rp = K.rozborPrurezu(p, c.svetlo ? dr : null, r);
        // posun kolíku od drážky v rovině řezu
        const Uv = kolmo(f.U, n), lu = len(Uv);
        const Pk = lu > 0.3 ? add(P, mul(Uv, -0.3 * r / lu)) : P;
        const rk = tisk.spoj === 'filament' ? 0.875 : Math.min(tisk.kolikD / 2, 0.3 * r);
        const hl = [Math.min(6, 0.7 * r), Math.min(6, 0.7 * r)];
        if (Math.abs(nahoru) > 0.4) hl[nahoru > 0 ? 0 : 1] = Math.max(1.2, Math.min(hl[0], rp.yb - 0.8));
        mista.push({ P: Pk, rk, hl });
      }
    }
    const vrt = (m, smer, i) => {
      const ub = mista.map(q => k(naManifold(w, kolikSit(tisk, sub(q.P, mul(smer, 0.5)), smer, q.rk, q.hl[i] + 0.5, tisk.vuleSpoje / 2))));
      return ub.length ? k(m.subtract(k(w.Manifold.union(ub)))) : m;
    };
    const Ad = vrt(A, n, 0), Bd = vrt(B, mul(n, -1), 1);
    // tisková poloha: řez dolů (normála řezu → −z)
    const prevodPulky = nn => {
      const U = norm(Math.abs(nn[2]) < 0.9 ? kolmo([0, 0, 1], nn) : kolmo([1, 0, 0], nn)), V = cross(U, nn);
      return body => { const a = doSoustavy(Float32Array.from(body.flat()), [0, 0, 0], V, U, nn); return body.map((_, j) => [a[3 * j], a[3 * j + 1], a[3 * j + 2]]); };
    };
    const doPolohy = (m, nn) => {
      const s = sit(m);   // řezová plocha má vnější normálu −nn → otočit −nn na −z, tj. nn na +z
      const U = norm(Math.abs(nn[2]) < 0.9 ? kolmo([0, 0, 1], nn) : kolmo([1, 0, 0], nn)), V = cross(U, nn);
      return Object.assign({}, s, { poz: doSoustavy(s.poz, [0, 0, 0], V, U, nn) });
    };
    // půlka z oddělených kusů (např. vnořené smyčky kapky drží pohromadě až podstava) → každý kus zvlášť
    const dily = [];
    for (const [m, nn, pis] of [[Ad, n, 'A'], [Bd, mul(n, -1), 'B']]) {
      const casti = m.decompose().map(k).filter(x => x.volume() > 1);
      if (casti.length < 2) dily.push({ nazev: `Tělo – půlka ${pis}`, jmeno: `telo_${pis}`, sest: sit(m), tisk: doPolohy(m, nn), prevod: prevodPulky(nn), pul: pis });
      else casti.forEach((x, j) => dily.push({ nazev: `Tělo – půlka ${pis}${j + 1}`, jmeno: `telo_${pis}${j + 1}`, sest: sit(x), tisk: doPolohy(x, nn), prevod: prevodPulky(nn), pul: pis, kus: j + 1 }));
    }
    const navic = [];
    if (mista.length && tistenyKolik(tisk)) {
      const kol = mista.map((q, i) => {
        const l = q.hl[0] + q.hl[1] - 0.6, x = (i % 8) * (2 * q.rk + 4), y = Math.floor(i / 8) * (2 * q.rk + 4);
        return k(naManifold(w, kolikSit(tisk, [x, y, 0], [0, 0, 1], q.rk, l, -0.02)));
      });
      const s = sit(k(w.Manifold.union(kol)));
      navic.push(Object.assign({ nazev: `Kolíky (${mista.length} ks)`, jmeno: 'koliky' }, s));
    }
    return { dily, navic, mista, poznamky: [`Tělo leží v rovině (odchylka ${fmt(rov.odchylka, 1)} mm) – tiskne se jako dvě půlky řezem na podložce, ${mista.length} ${tisk.spoj === 'filament' ? 'kolíků z filamentu 1,75' : tisk.spoj === 'ctverec' ? 'tištěných čtvercových kolíků' : tisk.spoj === 'kolik' ? 'tištěných kolíků' : 'míst pro lepení'}.`] };
  }

  /** Úseky podél hlavní trasy: tečna v dílu se odchýlí od tečny na řezu nejvýš o max. úhel; díl stojí na řezu. */
  function useky(w, p, sitC, dr, capy, L, k) {
    const tisk = p.tisk, ci = sitC.cesty.findIndex(c => c.druh === 'hlavni'), c = sitC.cesty[ci];
    const n = c.P.length, lim = Math.cos(tisk.maxUhelDilu * Math.PI / 180), minDelka = Math.max(3 * c.r0, 18);
    // zakázaná místa řezu: u odboček, u kopule a u pat
    const zakaz = s => {
      if (s < 12 || s > c.L - Math.max(c.Ld + 6, 12)) return true;
      for (const v of sitC.cesty) if (v !== c && v.rodic && v.rodic.cesta === ci && Math.abs(v.rodic.s - s) < c.r0 * 2 + 10) return true;
      return false;
    };
    const rezy = [];
    let a = 0;
    while (a < n - 1) {
      let b = a + 1;
      while (b < n - 1 && dot(c.T[b + 1], c.T[a]) >= lim) b++;
      if (b >= n - 1) break;
      // řez nejvýš v b; posunout dozadu mimo zakázaná místa a nekrátit pod min. délku
      let r = b;
      while (r > a + 1 && (zakaz(c.S[r]) || c.S[r] - c.S[a] < minDelka)) r--;
      if (r <= a + 1 || c.S[r] - c.S[a] < minDelka * 0.6) { r = b; while (r < n - 2 && zakaz(c.S[r])) r++; }
      if (r >= n - 2 || c.L - c.S[r] < minDelka * 0.5) break;
      rezy.push(r); a = r;
      if (rezy.length > 60) break;
    }
    const hranice = [0].concat(rezy, [n - 1]);
    const dily = [], navic = [];
    const oznacit = p.oznaceni && p.oznaceni.styl !== 'vypnute';
    const spojeInfo = oznacit ? rezy.map((r, i) => ({ text: PISMENA_SPOJU[i % PISMENA_SPOJU.length] + (rezy.length > PISMENA_SPOJU.length ? String(Math.floor(i / PISMENA_SPOJU.length) + 1) : ''), rez: i, dily: [i + 1, i + 2], ok: [false, false], C: c.P[r] })) : [];
    const useM = [];
    const kolikR = tisk.spoj === 'filament' ? 0.875 : tisk.kolikD / 2;
    for (let i = 0; i < hranice.length - 1; i++) {
      const i0 = hranice[i], i1 = hranice[i + 1];
      let m = k(naManifold(w, K.sitCesty(c, p, dr, i0, i1)));
      const pridat = [], ubrat = [];
      // odbočky patřící do úseku
      sitC.cesty.forEach((v, vi) => {
        if (v === c || !v.rodic || v.rodic.cesta !== ci) return;
        if (v.rodic.s >= c.S[i0] && v.rodic.s < c.S[i1]) pridat.push(k(naManifold(w, K.sitCesty(v, p, dr))));
      });
      // čepy pat v úseku
      // čepy pat (sjednocené): oříznout na okolí paty úseku
      L.paty.forEach(pa => {
        if (pa.cesta !== ci || !((!pa.konec && i0 === 0) || (pa.konec && i1 === n - 1))) return;
        const okoli = k(k(k(w.Manifold.cylinder(p.podstava.zakotveni + 2, pa.rp + 0.5, pa.rp + 0.5, 40)).translate([pa.P[0], pa.P[1], p.podstava.vyska - p.podstava.zakotveni - 1])));
        pridat.push(k(capy[0].intersect(okoli)));
      });
      // spoje na řezech: kolíky na konci úseku (ve směru tečny), díry na začátku dalšího
      const kolikyNa = idx => {
        const f = { P: c.P[idx], T: c.T[idx], U: c.U[idx], V: c.V[idx] }, r = K.polomer(c, c.S[idx]);
        const rk = Math.min(kolikR, 0.22 * r), body = [];
        const y = -0.38 * r, x = 0.3 * r;
        const dvojice = r > 6.5 && kolikR <= 0.2 * r;
        for (const xx of dvojice ? [-x, x] : [0]) body.push({ P: add(f.P, add(mul(f.V, xx), mul(f.U, dvojice ? y : -0.42 * r))), T: f.T, rk });
        return body;
      };
      const delkaKol = idx => Math.min(6, (c.S[Math.min(n - 1, idx + 1)] - c.S[idx]) * 0 + 6, K.polomer(c, c.S[idx]) * 1.2);
      if (i1 < n - 1 && tisk.spoj !== 'lepidlo') for (const q of kolikyNa(i1)) {
        const l = delkaKol(i1);
        if (tistenyKolik(tisk)) pridat.push(k(naManifold(w, kolikSit(tisk, sub(q.P, mul(q.T, 0.4)), q.T, q.rk, l + 0.4, -0.02))));
        else ubrat.push(k(naManifold(w, valecSit(sub(q.P, mul(q.T, l)), q.T, q.rk + tisk.vuleSpoje / 2, l + 1))));
      }
      if (i0 > 0 && tisk.spoj !== 'lepidlo') for (const q of kolikyNa(i0)) {
        const l = delkaKol(i0);
        ubrat.push(k(naManifold(w, kolikSit(tisk, sub(q.P, mul(q.T, 1)), q.T, q.rk, l + 1.4, tisk.vuleSpoje / 2))));
      }
      if (pridat.length) m = k(m.add(k(w.Manifold.union(pridat))));
      if (ubrat.length) m = k(m.subtract(k(w.Manifold.union(ubrat))));
      useM.push({ m, i0, i1 });
    }
    // označení spojů: stejné písmeno na konci úseku i a na začátku úseku i + 1 (A ↔ A) – jen když se vejde na obě plochy
    const plochy = [];
    if (oznacit) spojeInfo.forEach((inf, j) => {
      const idx = hranice[j + 1], txt = inf.text, r = K.polomer(c, c.S[idx]) + 1;
      plochy.push({ i: j, inf, strana: 0, P: c.P[idx], n: c.T[idx], up: c.U[idx], text: txt, r }, { i: j + 1, inf, strana: 1, P: c.P[idx], n: mul(c.T[idx], -1), up: c.U[idx], text: txt, r });
    });
    for (const f2 of plochy) f2.vejde = vyrazNaRez(w, k, useM[f2.i].m, f2.P, f2.n, f2.up, f2.text, f2.r).ok;
    for (let i = 0; i < useM.length; i++) {
      let { m } = useM[i];
      const { i0, i1 } = useM[i];
      const znacky = [];
      for (const f2 of plochy) {
        if (f2.i !== i || !plochy.filter(g => g.inf === f2.inf).every(g => g.vejde)) continue;
        const r = vyrazNaRez(w, k, m, f2.P, f2.n, f2.up, f2.text, f2.r);
        m = r.m;
        if (r.ok) { f2.inf.ok[f2.strana] = true; znacky.push({ P: r.C, Pin: r.Cin, txt: f2.text, druh: 'spoj' }); }
      }
      const s = sit(m);
      // tisková poloha: tečna na začátku úseku nahoru (řez na podložce); první úsek s patou stojí na čepu
      const f = { P: c.P[i0], T: c.T[i0], U: c.U[i0], V: c.V[i0] };
      const prevod = body => { const a = doSoustavy(Float32Array.from(body.flat()), f.P, f.V, f.U, f.T); return body.map((_, j) => [a[3 * j], a[3 * j + 1], a[3 * j + 2]]); };
      const st = Object.assign({}, s, { poz: doSoustavy(s.poz, f.P, f.V, f.U, f.T) });
      dily.push({ nazev: `Tělo – úsek ${i + 1}`, jmeno: `usek_${i + 1}`, sest: s, tisk: st, s0: c.S[i0], s1: c.S[i1], znacky, prevod, poradi: i + 1 });
    }
    return { dily, navic, spoje: spojeInfo, poznamky: [`Trasa rozdělena na ${dily.length} úseků (odchylka tečny v dílu ≤ ${fmt(tisk.maxUhelDilu, 0)}°), každý stojí na svém řezu.`] };
  }

  /* ---------------- kalibrační vzorky ---------------- */
  /** Sedmisegmentové číslice / písmena vyražené nad plochou (výška v, znak 3 × 5 mm, čára 0,7 mm) – čísla řad kalibrace. */
  const SEGMENTY = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', P: 'abefg',
    A: 'abcefg', b: 'cdefg', C: 'adef', d: 'bcdeg', E: 'adefg', F: 'aefg', H: 'bcefg', J: 'bcde', L: 'def', n: 'ceg', o: 'cdeg', r: 'eg', t: 'defg', U: 'bcdef', y: 'bcdfg' };
  /* ---------------- označení pat, hrdel a spojů ---------------- */
  // písmena spojů (řezů) v sedmisegmentovce – bez záměny s číslicemi (žádné O/I/S/Z/G/B)
  const PISMENA_SPOJU = 'AbCdEFHJLnoPrtUy';
  const ZN = { vys: 5, sir: 3, t: 0.8, mez: 1.2, sipH: 2.2, sipW: 3.6, sipMez: 0.9, tecka: 1.6, rozt: 2.6, hl: 0.4 };
  /** Obrys značky v rovině čtení (x doprava, y nahoru), střed v počátku: druh 'cislo+sipka' | 'cislo' | 'tecky'.
      Číslice sedmisegmentové 5 × 3 mm, tah 0,8 mm; šipka nad číslem ukazuje „vpřed“ (k drážce); tečky = počet (záloha pro malý čep).
      → {polys: [[[x, y]…]…] (proti směru hodinových ručiček), w, h} */
  function obrysZnacky(text, druh) {
    const P = [];
    const obd = (x, y, w, h) => P.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    let w = 0, h = 0;
    if (druh === 'tecky') {
      const n = Math.max(1, Number(text) || 1), vRade = 5, rad = Math.ceil(n / vRade), r = ZN.tecka / 2;
      w = (Math.min(n, vRade) - 1) * ZN.rozt + ZN.tecka; h = (rad - 1) * ZN.rozt + ZN.tecka;
      for (let i = 0; i < n; i++) {
        const ri = Math.floor(i / vRade), vr = Math.min(vRade, n - ri * vRade), x = -(vr - 1) * ZN.rozt / 2 + (i % vRade) * ZN.rozt, y = h / 2 - r - ri * ZN.rozt;
        P.push(Array.from({ length: 12 }, (_, j) => [x + r * Math.cos(Math.PI * j / 6), y + r * Math.sin(Math.PI * j / 6)]));
      }
      return { polys: P, w, h };
    }
    const zn = [...String(text)], t = ZN.t, sir = ZN.sir, vys = ZN.vys, h2 = vys / 2;
    w = zn.length * sir + (zn.length - 1) * ZN.mez;
    const sip = druh === 'cislo+sipka';
    h = vys + (sip ? ZN.sipMez + ZN.sipH : 0);
    const x0 = -w / 2, y0 = -h / 2;
    zn.forEach((ch, i) => {
      const x = x0 + i * (sir + ZN.mez), y = y0;
      const S2 = { a: [x, y + vys - t, sir, t], b: [x + sir - t, y + h2, t, h2], c: [x + sir - t, y, t, h2], d: [x, y, sir, t], e: [x, y, t, h2], f: [x, y + h2, t, h2], g: [x, y + h2 - t / 2, sir, t] };
      for (const sg of SEGMENTY[ch] || '') obd(...S2[sg]);
    });
    if (sip) { const yb = y0 + vys + ZN.sipMez; P.push([[-ZN.sipW / 2, yb], [ZN.sipW / 2, yb], [0, yb + ZN.sipH]]); }
    return { polys: P, w, h };
  }
  /** Polygony značky do světa: střed c, směr čtení vpravo R a nahoru N (zrcadlení při pohledu zespodu otočí pořadí bodů). */
  function umistiZnacku(ob, c, R, N) {
    const det = R[0] * N[1] - R[1] * N[0];
    return ob.polys.map(pl => { const q = pl.map(([x, y]) => [c[0] + R[0] * x + N[0] * y, c[1] + R[1] * x + N[1] * y]); return det < 0 ? q.reverse() : q; });
  }
  /** Vyrazí značku do rovinné plochy dílu m (řez): plocha v bodě P s vnější normálou n, „nahoru“ pro čtení = up (v rovině).
      Volné místo hledá v řezu dílu blízko P (do vzdálenosti rMax): plné pod plochou do hloubky ražení, nad plochou nic (kolíky).
      → {m, ok, text, C} (C = střed značky ve světě) */
  function vyrazNaRez(w, k, m, P, n, up, text, rMax) {
    const N = norm(kolmo(up, n)), R = cross(N, n), hl = ZN.hl;
    // svět → místní (R, N, n), počátek P: sloupce matice 4 × 4
    const A = [R[0], N[0], n[0], 0, R[1], N[1], n[1], 0, R[2], N[2], n[2], 0, -dot(R, P), -dot(N, P), -dot(n, P), 1];
    const Ai = [R[0], R[1], R[2], 0, N[0], N[1], N[2], 0, n[0], n[1], n[2], 0, P[0], P[1], P[2], 1];
    const ml = k(m.transform(A));
    const okoli = k(k(w.CrossSection.circle(rMax, 48)));
    const plne = k(k(k(ml.slice(-0.15)).intersect(k(ml.slice(-(hl + 0.45))))).intersect(okoli));
    const nad = k(k(ml.slice(0.2)).offset(0.6, 'Round'));
    const volne = k(plne.subtract(nad));
    if (volne.area() < 10) return { m, ok: false, text };
    // značka natočená po 30° (v úzkém průřezu se vejde napříč), nejdřív svisle; středy jen uvnitř oblasti zúžené o půl
    // menšího rozměru značky (rychlé vyřazení – prázdná → značka se nevejde nikam)
    const ob = obrysZnacky(text, 'cislo');
    const jadro = k(volne.offset(-(Math.min(ob.w, ob.h) / 2 + 0.5), 'Round'));
    if (jadro.area() < 1e-4) return { m, ok: false, text };
    const pj = jadro.toPolygons(), uvnitr = (x, y) => { let c2 = false; for (const q of pj) for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c2 = !c2; return c2; };
    for (const rot of [0, 90, -90, 30, -30, 60, -60, 120, -120, 150, -150, 180]) {
      const ar = rot * Math.PI / 180, Rr = [Math.cos(ar), Math.sin(ar)], Nr = [-Math.sin(ar), Math.cos(ar)];
      for (let d = 0; d <= rMax; d += 0.6) {
        const nUhlu = d === 0 ? 1 : Math.max(6, Math.round(2 * Math.PI * d / 1.0));
        for (let j = 0; j < nUhlu; j++) {
          const a = 2 * Math.PI * j / nUhlu, c = [d * Math.cos(a), d * Math.sin(a)];
          if (!uvnitr(c[0], c[1])) continue;
          const cs = k(new w.CrossSection(umistiZnacku(ob, c, Rr, Nr), 'Positive'));
          if (k(k(cs.offset(0.5, 'Round')).subtract(volne)).area() > 1e-3) continue;
          const raz = k(k(k(cs.extrude(hl + 1)).translate([0, 0, -hl])).transform(Ai));
          const Cw = add(P, add(mul(R, c[0]), mul(N, c[1])));
          return { m: k(m.subtract(raz)), ok: true, text, C: Cw, Cin: add(Cw, mul(n, -(hl + 0.7))) };
        }
      }
    }
    return { m, ok: false, text };
  }
  /** Bod uvnitř uzavřené sítě (paprsek ve směru +x, počet průsečíků). */
  function bodVSiti(s, Q) {
    const P = s.poz, I = s.idx;
    let n = 0;
    for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      const ay = P[a + 1] - Q[1], az = P[a + 2] - Q[2], by = P[b + 1] - Q[1], bz = P[b + 2] - Q[2], cy = P[c + 1] - Q[1], cz = P[c + 2] - Q[2];
      if ((ay > 0 && by > 0 && cy > 0) || (ay < 0 && by < 0 && cy < 0) || (az > 0 && bz > 0 && cz > 0) || (az < 0 && bz < 0 && cz < 0)) continue;
      // barycentrické souřadnice v rovině yz
      const d = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((-ay) * (cz - az) - (cy - ay) * (-az)) / d, v = ((by - ay) * (-az) - (-ay) * (bz - az)) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const x = P[a] + u * (P[b] - P[a]) + v * (P[c] - P[a]);
      if (x > Q[0]) n++;
    }
    return n % 2 === 1;
  }
  /** „jazyk 2“ / „jazyky 1, 3“ / „jazyky 1–4“ – čísla jazyků jsou čísla jejich pat (ražená na čepech a u hrdel). */
  function cislaJazyku(seznam) {
    const c = seznam.map(i => i + 1).sort((a, b) => a - b);
    if (c.length === 1) return `jazyk ${c[0]}`;
    const souvisle = c.length >= 3 && c.every((x, i) => i === 0 || x === c[i - 1] + 1);
    return `jazyky ${souvisle ? `${c[0]}–${c[c.length - 1]}` : c.join(', ')}`;
  }
  /** „pata 2“ / „paty 1, 3“ / „paty 1–4“ (souvislá řada aspoň tří). */
  function cislaPat(seznam) {
    const c = seznam.map(i => i + 1).sort((a, b) => a - b);
    if (c.length === 1) return `pata ${c[0]}`;
    const souvisle = c.length >= 3 && c.every((x, i) => i === 0 || x === c[i - 1] + 1);
    return `paty ${souvisle ? `${c[0]}–${c[c.length - 1]}` : c.join(', ')}`;
  }
  function znaky(w, k, text, x0, y0, z0, v = 0.6, sir = 3, vys = 5, t = 0.7) {
    const kv = [];
    [...String(text)].forEach((ch, i) => {
      const x = x0 + i * (sir + 1.2), h2 = vys / 2;
      const S2 = { a: [x, y0 + vys - t, sir, t], b: [x + sir - t, y0 + h2, t, h2], c: [x + sir - t, y0, t, h2], d: [x, y0, sir, t], e: [x, y0, t, h2], f: [x, y0 + h2, t, h2], g: [x, y0 + h2 - t / 2, sir, t] };
      for (const sg of SEGMENTY[ch] || '') { const [sx, sy, sw, sh] = S2[sg]; kv.push(k(k(w.Manifold.cube([sw, sh, v + 0.2])).translate([sx, sy, z0 - 0.2]))); }
    });
    return kv.length ? k(w.Manifold.union(kv)) : null;
  }
  /** Tenkostěnný profil drážky (průřez lampy jen v okolí drážky, stěna t): polygon [[x, y]…], drážka míří k +y. */
  function profilDrazky(w, k, q, r, t = 1.6) {
    const dr = K.drazka(q), nO = 48, B = K.prurez(q, dr, r, nO);
    const G = B.slice(nO + 1);   // vnitřek drážky (od horní hrany přes dno zpět), uzavřený u horní hrany
    if (G.length < 3) return B;
    const CS = w.CrossSection, cel = k(new CS([B], 'Positive')), dr2 = k(new CS([G], 'NonZero')), sl = k(cel.intersect(k(dr2.offset(t, 'Round'))));
    const pl = sl.toPolygons().map(P => ({ P, A: Math.abs(P.reduce((s2, a, i) => { const b2 = P[(i + 1) % P.length]; return s2 + a[0] * b2[1] - b2[0] * a[1]; }, 0)) }));
    pl.sort((x, y) => y.A - x.A);
    let P = pl[0].P;
    if (P.reduce((s2, a, i) => { const b2 = P[(i + 1) % P.length]; return s2 + a[0] * b2[1] - b2[0] * a[1]; }, 0) < 0) P = P.slice().reverse();
    return P;
  }
  /** Kalibrační sada (vybrané vzorky p.kalibrace.vzorky): tenkostěnné profily drážky na liště s raženými čísly (vůle, přesah),
      oblouk drážky na nejmenším poloměru zdroje, pata + hrdlo a hlava otočky vyříznuté z modelu lampy (m = {telo, podstava, L, sit},
      manifoldy), destička s dírami pro kolík, krytky difuzoru, destička zářezů na kabel, destičky vlastních otvorů. */
  function kalibrace(w, p, k, m) {
    const tisk = p.tisk, r = p.prurez.prumer / 2, vz = p.kalibrace.vzorky, rady = K.radyKalibrace(p), out = [];
    const rada = id => rady.find(x => x.id === id);
    const meta = (o, nazev, jmeno, extra) => Object.assign({ nazev, jmeno, barva: '#5B8DD6', otocit: false }, extra || {}, sit(o));
    const CS = w.CrossSection;
    // --- lišty profilů drážky (vůle, přesah): profily 25 mm nastojato (jako tělo lampy), drážkou dopředu (−y), čísla za nimi
    const lista = (rd, upravit, pismeno) => {
      const prof = rd.hodnoty.map(h => { const q = K.kopie(p); upravit(q, h); q.prurez.zuzeni = 1; return profilDrazky(w, k, q, r, 1.2).map(b => [b[0], -b[1]]).reverse(); });
      const sirky = prof.map(P => Math.max(...P.map(b => b[0])) - Math.min(...P.map(b => b[0])));
      const roztec = Math.max(...sirky) + 4, yMin = Math.min(...prof.flat().map(b => b[1])), yMax = Math.max(...prof.flat().map(b => b[1]));
      const n = prof.length, x0 = -(n - 1) * roztec / 2, hloubka = yMax - yMin + 8, vysP = 25;
      // lišta 0,8 mm jen pod profily a čísly
      let d = k(k(w.Manifold.cube([n * roztec + (pismeno ? 6 : 0), hloubka, 0.8])).translate([x0 - roztec / 2 - (pismeno ? 6 : 0), yMin - 0.5, 0]));
      const kusy = [d];
      prof.forEach((P, i) => {
        kusy.push(k(k(k(new CS([P], 'Positive')).extrude(vysP + 0.4)).translate([x0 + i * roztec, 0, 0.4])));
        const zn = znaky(w, k, String(i + 1), x0 + i * roztec - 1.5, yMax + 1.2, 0.8);
        if (zn) kusy.push(zn);
      });
      if (pismeno) { const zn = znaky(w, k, pismeno, x0 - roztec / 2 - 4.6, yMax + 1.2, 0.8); if (zn) kusy.push(zn); }
      return k(w.Manifold.union(kusy));
    };
    const rv = rada('vule'), rp = rada('presah');
    if (rv) out.push(meta(lista(rv, (q, h) => { q.zdroj.vule = h; }), 'Kalibrace – lišta vůle drážky (1–5)', 'kalibrace_vule', { rada: 'vule' }));
    if (rp) out.push(meta(lista(rp, (q, h) => { q.zdroj.presah = h; }, 'P'), 'Kalibrace – lišta přesahu okrajů (P 1–5)', 'kalibrace_presah', { rada: 'presah' }));
    // --- oblouk drážky: zdroj se v něm ohne na svůj nejmenší poloměr (pásek naplocho; Neon Flex s bočním ohybem do boku)
    const z = p.zdroj;
    if (vz.ohyb && z.druh !== 'retez') {
      const q = K.kopie(p); q.prurez.zuzeni = 1;
      const drq = K.drazka(q), P = profilDrazky(w, k, q, r), yS = K.rozborPrurezu(q, drq, r).ySvetla;
      const bok = z.druh === 'neon' && z.ohyb === 'bok', Rs = bok ? z.rmin : z.druh === 'filament' ? z.rmin : z.rmin;
      // radiálně: u ohybu naplocho míří drážka ven (U radiálně) – zdroj leží na poloměru Rc + yS; do boku je radiální V
      const rMin = bok ? Math.min(...P.map(b => b[0])) : Math.min(...P.map(b => b[1]));
      const Rc = Math.max(bok ? Rs : Rs - yS, -rMin + 3), uhel = 150 * Math.PI / 180, n = Math.max(24, Math.ceil(Rc * uhel / 1.5));
      const zMin = bok ? Math.min(...P.map(b => b[1])) : Math.min(...P.map(b => b[0]));
      const kruhy = [];
      for (let i = 0; i <= n; i++) {
        const f = uhel * i / n, U = [Math.cos(f), Math.sin(f), 0], C = mul(U, Rc);
        kruhy.push(P.map(b => (bok ? add(C, [U[0] * b[0], U[1] * b[0], b[1] - zMin + 1]) : add(C, [U[0] * b[1], U[1] * b[1], b[0] - zMin + 1]))));
      }
      let mo = k(naManifold(w, K.sitZPrstencu({ kruhy, prof0: P, profN: P, hrot: null })));
      if (mo.status() !== 'NoError' || mo.volume() < 0) mo = k(naManifold(w, K.sitZPrstencu({ kruhy: kruhy.map(kr => kr.slice().reverse()), prof0: P.slice().reverse(), profN: P.slice().reverse(), hrot: null })));
      // podložka pod obloukem (deska 1,2 mm) – profil leží na boku, deska drží přilnavost
      const rIn = Rc + Math.min(...P.map(b => (bok ? b[0] : b[1]))) - 1, rOut = Rc + Math.max(...P.map(b => (bok ? b[0] : b[1]))) + 1;
      const kr2 = []; for (let i = 0; i <= n; i++) { const f = uhel * i / n; kr2.push([rOut * Math.cos(f), rOut * Math.sin(f)]); }
      for (let i = n; i >= 0; i--) { const f = uhel * i / n; kr2.push([rIn * Math.cos(f), rIn * Math.sin(f)]); }
      const deska = k(k(new CS([kr2], 'Positive')).extrude(1.2));
      const RsSkut = bok ? Rc : Rc + yS;
      out.push(meta(k(mo.add(deska)), `Kalibrace – oblouk drážky (zdroj R ${fmt(RsSkut, 1)} mm)`, 'kalibrace_oblouk', { rOhybu: RsSkut, rMinZdroje: Rs }));
    }
    // --- pata a hrdlo (z modelu lampy): spodek jazyka s čepem a hrdlo podstavy se štěrbinou / otvorem – zdroj jde protáhnout průběžně
    if (vz.pata && m && m.telo && m.podstava && m.L) {
      const L = m.L, pa = L.paty.find(q => m.sit && m.sit.cesty[q.cesta] && m.sit.cesty[q.cesta].svetlo) || L.paty[0];
      if (pa) {
        // výřez válcem kolem paty (ne kvádrem – rohy by zachytily kousky sousedních jazyků a hrdel)
        const Hb = L.Hb, a = pa.rp + 2.4 + tisk.vuleSpoje + 1.5, box = (z0, z1, rozs) => k(k(w.Manifold.cylinder(z1 - z0, rozs, rozs, 64)).translate([pa.P[0], pa.P[1], z0]));
        const vyber = (mm, bod) => { const ks = mm.decompose().map(k); let nej = null, d0 = Infinity; for (const x of ks) { const b = x.boundingBox(); const d = Math.hypot(Math.max(b.min[0] - bod[0], 0, bod[0] - b.max[0]), Math.max(b.min[1] - bod[1], 0, bod[1] - b.max[1])); if (x.volume() > 1 && (d < d0 || (d === d0 && x.volume() > nej.volume()))) { nej = x; d0 = d; } } return nej; };
        // noha: čep + 10 mm jazyka nad podstavou (začátek drážky); hrdlo: náboj s tenkým okrajem stropu
        const noha = vyber(k(m.telo.intersect(box(Hb - p.podstava.zakotveni - 2, Hb + 10, pa.r + 1.2))), pa.P);
        const hrdlo = vyber(k(m.podstava.intersect(box(Hb - K.hloubkaHrdla(p) - 1.5, Hb + 0.01, a))), pa.P);
        if (noha) out.push(meta(noha, 'Kalibrace – pata jazyka s čepem', 'kalibrace_pata', { druhVzorku: 'pata' }));
        if (hrdlo) out.push(meta(hrdlo, p.elektro.pruchod === 'pasek' ? 'Kalibrace – hrdlo se štěrbinou' : 'Kalibrace – hrdlo', 'kalibrace_hrdlo', { otocit: true, druhVzorku: 'hrdlo' }));
      }
    }
    // --- hlava otočky (tam a zpět): špička jazyka vyříznutá z modelu, tiskne se nastojato na řezu
    if (vz.otocka && m && m.telo && m.sit) {
      const c = m.sit.cesty.filter(x => x.otocka).sort((a, b) => b.P[b.P.length - 1][2] - a.P[a.P.length - 1][2])[0];   // nejvyšší špička
      if (c) {
        const E = c.P[c.P.length - 1], rh = (c.rHead || K.polomer(c, c.L)) + 4, z0 = E[2] - Math.max(16, 2 * (rh - 4) + 8);   // hlava + kus drážek pod ní
        const ks = k(m.telo.intersect(k(k(w.Manifold.cube([2 * rh, 2 * rh, E[2] + rh + 5 - z0])).translate([E[0] - rh, E[1] - rh, z0])))).decompose().map(k);
        const hl = ks.filter(x => x.volume() > 1).sort((x, y) => { const bx = x.boundingBox(), by = y.boundingBox(); return by.max[2] - bx.max[2]; })[0];
        if (hl) out.push(meta(hl, 'Kalibrace – hlava otočky', 'kalibrace_otocka', { rHead: c.rHead }));
      }
    }
    // --- kolík: destička 6 mm s pěti dírami (vůle spoje −2…+2 kroky) a čísly, zkušební kolík zvlášť
    const rk0 = rada('kolik');
    if (rk0) {
      // trubičky se stěnou 1,2 mm, 5 mm vysoké, na liště 0,8 mm s čísly (místo plného bloku)
      const rk = tisk.spoj === 'filament' ? 0.875 : Math.min(tisk.kolikD / 2, 0.3 * r), roz = 2 * rk + 4.6, n = rk0.hodnoty.length, x0 = -(n - 1) * roz / 2;
      const plne = [k(k(w.Manifold.cube([n * roz, 2 * rk + 9, 0.8])).translate([x0 - roz / 2, -rk - 1.6, 0]))], ub = [];
      rk0.hodnoty.forEach((v, i) => {
        const ri = rk + v / 2;
        plne.push(k(naManifold(w, valecSit([x0 + i * roz, 0, 0.4], [0, 0, 1], ri + 1.2, 4.6))));
        ub.push(k(naManifold(w, kolikSit(tisk, [x0 + i * roz, 0, -1], [0, 0, 1], rk, 8, v / 2))));
        const c2 = znaky(w, k, String(i + 1), x0 + i * roz - 1.5, rk + 2, 0.8, 0.6, 3, 4.5); if (c2) plne.push(c2);
      });
      const d = k(k(w.Manifold.union(plne)).subtract(k(w.Manifold.union(ub))));
      out.push(meta(d, 'Kalibrace – destička pro kolík (1–5)', 'kalibrace_kolik_desticka', { rada: 'kolik' }));
      if (tistenyKolik(tisk)) {
        const kol = k(k(naManifold(w, valecSit([0, 0, 0], [0, 0, 1], rk + 3, 2))).add(k(naManifold(w, kolikSit(tisk, [0, 0, 1.6], [0, 0, 1], rk, 6.4, -0.02)))));
        out.push(meta(kol, 'Zkušební kolík', 'kalibrace_kolik'));
      }
    }
    // destičky s vlastními otvory: stěna stejné tloušťky, otvor stejného tvaru, zeslabení a osazení matice (tisk nastojato jako stěna podstavy)
    const destOtvoru = p.elektro.otvory.map((o, i) => {
      const st = o.misto === 'bok' ? p.podstava.stena : p.podstava.strop, stena = o.stena > 0 && o.stena < st ? o.stena : st;
      const ob = obrysOtvoru(o, o.misto === 'bok' && o.tvar === 'kruh' && p.diry !== 'kruh'), wD = Math.max(o.sirka, o.maticeD) + 12, hD = Math.max(o.tvar === 'kruh' ? o.sirka : o.vyska, o.maticeD) + 12;
      const CSx = w.CrossSection, kraj = cs => k(k(k(cs.extrude(st + 2)).rotate([-90, 0, 0])).translate([0, -1, hD / 2 + 1.6]));
      let d = k(k(w.Manifold.cube([wD, st, hD])).translate([-wD / 2, 0, 1.6]));
      d = k(d.add(k(k(w.Manifold.cube([wD, 12, 1.6])).translate([-wD / 2, -6 + st / 2, 0]))));
      const ub = [kraj(k(new CSx([ob], 'NonZero')))];
      if (stena < st) ub.push(k(k(k(k(new CSx([ob], 'NonZero')).offset(3, 'Round')).extrude(st)).rotate([-90, 0, 0])).translate([0, stena, hD / 2 + 1.6]));
      if (o.maticeD > 0 && o.maticeT > 0) { const n = 40, kr = Array.from({ length: n }, (_, j) => [o.maticeD / 2 * Math.cos(2 * Math.PI * j / n), o.maticeD / 2 * Math.sin(2 * Math.PI * j / n)]); ub.push(k(k(k(k(new CSx([kr], 'NonZero')).extrude(st)).rotate([-90, 0, 0])).translate([0, stena - o.maticeT, hD / 2 + 1.6]))); }
      d = k(d.subtract(k(w.Manifold.union(ub))));
      return Object.assign({ nazev: `Kalibrace otvoru ${i + 1}`, jmeno: `kalibrace_otvor_${i + 1}`, barva: '#5B8DD6', otocit: false, otvor: i, stena }, sit(d));
    });
    // difuzor: tři krátké krytky s vůlí −krok / 0 / +krok do prostředního sloupku (zářezy na konci = 1, 2, 3)
    const drK = K.drazka(p), rdf = rada('difuzor'), kr = tisk.krokKalibrace;
    if (rdf && drK.difuzor && drK.typ === 'U') {
      const CSx = w.CrossSection;
      [-1, 0, 1].forEach((d, i) => {
        const v = p.difuzor.vule + d * kr;
        let m = k(k(k(new CSx([profilDifuzoru(p, drK, v)], 'Positive')).extrude(20)).rotate([90, 0, 0]));
        const zar = [];
        for (let z = 0; z <= i; z++) zar.push(k(k(w.Manifold.cube([0.6, 1.2, 4])).translate([-1.5 + z * 1.2, -1, -1])));
        m = k(m.subtract(k(w.Manifold.union(zar))));
        out.push(Object.assign({ nazev: `Kalibrace difuzoru (vůle ${fmt(v, 2)} mm)`, jmeno: `kalibrace_difuzor_${i + 1}`, barva: '#DCE9F2', otocit: false, vule: v }, sit(m)));
      });
    }
    // zářez na kabel: destička tloušťky stěny se třemi zářezy (−0,3 / 0 / +0,3 mm, zářezy na hraně = 1, 2, 3), tisk naplocho
    if (rada('zarez')) {
      const zr = K.zarezRozmery(p), st = p.podstava.stena, roz = zr.w + 9, hD = zr.h + 5;
      let d = k(k(w.Manifold.cube([3 * roz, hD, st])).translate([-1.5 * roz, 0, 0]));
      const ub = [];
      for (let i = 0; i < 3; i++) {
        const sir = zr.w + (i - 1) * 0.3, r = sir / 2, x = (i - 1) * roz, B2 = [[x + r, -1]];
        for (let j = 0; j <= 16; j++) { const a = Math.PI * j / 16; B2.push([x + r * Math.cos(a), Math.max(r, zr.h - r) + r * Math.sin(a)]); }
        B2.push([x - r, -1]);
        ub.push(k(k(new w.CrossSection([B2], 'NonZero')).extrude(st + 2)).translate([0, 0, -1]));
        for (let z2 = 0; z2 <= i; z2++) ub.push(k(k(w.Manifold.cube([0.8, 1.6, st + 2])).translate([x - i * 0.8 + z2 * 1.6 - 0.4, hD - 1.2, -1])));
      }
      d = k(d.subtract(k(w.Manifold.union(ub))));
      out.push(Object.assign({ nazev: 'Kalibrace zářezu na kabel', jmeno: 'kalibrace_zarez', barva: '#5B8DD6', otocit: false, sirky: [-0.3, 0, 0.3].map(x => zr.w + x) }, sit(d)));
    }
    return vz.otvory ? out.concat(destOtvoru) : out;
  }

  /* ---------------- světlo pro náhled ---------------- */
  /** Síťě svítícího pásku / vlákna / drátku s perličkami a měkké záře kolem; body pro bodová světla. */
  function svetla(p, sitC, dr) {
    const z = p.zdroj, pas = { poz: [], idx: [] }, halo = { poz: [], idx: [] }, body = [];
    const pridej = (cil, s) => { const o = cil.poz.length / 3; for (const x of s.poz) cil.poz.push(x); for (const i of s.idx) cil.idx.push(i + o); };
    const tahni = (car, prof, kde) => {
      if (car.length < 2) return null;
      const kruhy = car.map(q => prof.map(b => add(q.P, add(mul(q.V, b[0]), mul(q.U, b[1] + (kde || 0))))));
      return K.sitZPrstencu({ kruhy, prof0: prof, profN: prof, hrot: null });
    };
    const elip = (rx, ry, n = 10, y0 = 0) => Array.from({ length: n }, (_, i) => [rx * Math.cos(2 * Math.PI * i / n), y0 + ry * Math.sin(2 * Math.PI * i / n)]);
    const obd = (sx, sy) => [[-sx / 2, -sy / 2], [sx / 2, -sy / 2], [sx / 2, sy / 2], [-sx / 2, sy / 2]];
    let delka = 0;
    for (const c of sitC.cesty) for (const car of K.caryCesty(c, p, dr, 2.5)) {
      delka += car.L;
      const B = car.body;
      if (z.druh === 'pasek' || z.druh === 'neon') {
        const s = tahni(B, obd(dr.sirkaZdroje - 0.1, dr.vyskaZdroje));
        if (s) pridej(pas, s);
        const sh = tahni(B, elip(dr.sirka * 0.95 + 1.5, dr.sirka * 0.6 + 1, 12, dr.vyskaZdroje / 2 + 0.6));
        if (sh) pridej(halo, sh);
      } else if (z.druh === 'filament') {
        // kusy vláken s mezerami (pájecí konce nesvítí)
        let i = 0;
        const kus = z.delka, mez = z.konce;
        while (i < B.length - 1) {
          let j = i, l = 0;
          while (j < B.length - 1 && l < kus - 2 * mez) { l += len(sub(B[j + 1].P, B[j].P)); j++; }
          if (l > 8) {
            const s = tahni(B.slice(i, j + 1), elip(z.prumer / 2, z.prumer / 2, 8));
            if (s) pridej(pas, s);
            const sh = tahni(B.slice(i, j + 1), elip(z.prumer * 1.3 + 1.2, z.prumer * 1.3 + 1.2, 10, 0.4));
            if (sh) pridej(halo, sh);
          }
          // přeskočit nesvítící konce
          let m = 0; while (j < B.length - 1 && m < 2 * mez + 1) { m += len(sub(B[j + 1].P, B[j].P)); j++; }
          i = j;
        }
      } else {
        // drátek + perličky LED
        const s = tahni(B, elip(Math.max(0.25, z.drat / 2), Math.max(0.25, z.drat / 2), 6));
        if (s) pridej(pas, s);
        let l = 0, dalsi = z.roztec / 2;
        for (let i = 1; i < B.length; i++) {
          l += len(sub(B[i].P, B[i - 1].P));
          if (l >= dalsi) {
            dalsi += z.roztec;
            const q = B[i], r = z.kulicka / 2;
            const kr = [];
            for (let a = 0; a <= 4; a++) { const ph = -Math.PI / 2 + Math.PI * a / 4; kr.push(elip(r * Math.cos(ph) + 0.01, r * Math.cos(ph) + 0.01, 8).map(b => add(add(q.P, mul(q.T, r * Math.sin(ph))), add(mul(q.V, b[0]), mul(q.U, b[1]))))); }
            pridej(pas, K.sitZPrstencu({ kruhy: kr, prof0: elip(0.01, 0.01, 8), profN: elip(0.01, 0.01, 8), hrot: null }));
            const kh = [];
            for (let a = 0; a <= 4; a++) { const ph = -Math.PI / 2 + Math.PI * a / 4, rr = 2.2 * r + 1.5; kh.push(elip(rr * Math.cos(ph) + 0.01, rr * Math.cos(ph) + 0.01, 10).map(b => add(add(q.P, mul(q.T, rr * Math.sin(ph))), add(mul(q.V, b[0]), mul(q.U, b[1]))))); }
            pridej(halo, K.sitZPrstencu({ kruhy: kh, prof0: elip(0.01, 0.01, 10), profN: elip(0.01, 0.01, 10), hrot: null }));
          }
        }
      }
      // body pro bodová světla po ~90 mm
      const nb = Math.max(1, Math.round(car.L / 90));
      for (let i = 0; i < nb; i++) { const q = B[Math.min(B.length - 1, Math.round((i + 0.5) / nb * (B.length - 1)))]; body.push({ P: add(q.P, mul(q.U, 6)), U: q.U }); }
    }
    const f32 = a => new Float32Array(a), u32 = a => new Uint32Array(a);
    return { pas: { poz: f32(pas.poz), idx: u32(pas.idx) }, halo: { poz: f32(halo.poz), idx: u32(halo.idx) }, body: body.slice(0, 8), delka, barva: K.barvaSvetla(p) };
  }


  /* ---------------- kontroly hotového modelu ---------------- */
  /** Kontroly po stavbě: těsnost sítí, převisy v tiskové poloze, velikost dílů vůči tiskárně, součástky v podstavě, dělení. */
  function kontrolyModelu(p, model, KR) {
    const H = [], hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole, oprava });
    const o = model.o, L = o.rozvrzeni, tisk = p.tisk;
    // označení pat, hrdel a spojů: co se nevešlo (malý čep → tečky nebo nic, hrdlo bez volného stropu, tenký řez)
    const oz = o.oznaceni;
    if (oz && oz.styl !== 'vypnute') {
      const cisla = a => a.map(x => x.cislo).join(', ');
      const tecky = oz.paty.filter(x => x.cep === 'tecky'), bez = oz.paty.filter(x => !x.cep);
      if (tecky.length) hl('info', tecky.length === 1 ? `Na čep paty ${cisla(tecky)} se číslo nevešlo – je na něm vyražené tečkami (počet teček = číslo paty).` : `Na čepy pat ${cisla(tecky)} se číslo nevešlo – jsou na nich vyražené tečky (počet teček = číslo paty).`, 'oznaceni.styl');
      if (bez.length) hl('info', bez.length === 1 ? `Na čep paty ${cisla(bez)} se nevešlo ani tečkové označení – pata je bez značky, pozná se podle výkresu (plocha D k drážce).` : `Na čepy pat ${cisla(bez)} se nevešlo ani tečkové označení – paty jsou bez značky, poznají se podle výkresu (plocha D k drážce).`, 'oznaceni.styl');
      const bezH = oz.paty.filter(x => !x.hrdlo), teckyH = oz.paty.filter(x => x.hrdlo === 'tecky');
      if (bezH.length) hl('info', bezH.length === 1 ? `U hrdla ${cisla(bezH)} není ve stropu dutiny volné místo pro číslo (komora závaží, součástky, štěrbina) – hrdlo je bez značky.` : `U hrdel ${cisla(bezH)} není ve stropu dutiny volné místo pro číslo (komora závaží, součástky, štěrbina) – hrdla jsou bez značky.`, 'oznaceni.styl');
      if (teckyH.length) hl('info', teckyH.length === 1 ? `U hrdla ${cisla(teckyH)} je místo čísla jen tečkové označení (málo místa ve stropu).` : `U hrdel ${cisla(teckyH)} je místo čísla jen tečkové označení (málo místa ve stropu).`, 'oznaceni.styl');
      if (oz.nahore) { const bezN = oz.paty.filter(x => !x.nahore); if (bezN.length) hl('info', `Číslo v horní ploše se nevešlo u pat ${cisla(bezN)} (tělo, rytina nebo hrana podstavy) – jen ve stropu dutiny.`, 'oznaceni.nahore'); }
      const sp = (o.deleni && o.deleni.spoje) || [], nesp = sp.filter(x => !(x.ok[0] && x.ok[1]));
      if (nesp.length) hl('info', `Písmena spojů se nevešla na ${nesp.length} z ${sp.length} řezů (tenký průřez nebo kolík) – tyto díly spárujte podle náhledu se zapnutými čísly (štítky).`, 'oznaceni.styl');
    }
    // tisk nastojato: štíhlost jazyků a základna (plotna)
    const sb = o.stabilizace;
    if (sb && sb.metriky) {
      const stihle = sb.metriky.filter(STB.potrebuje), nej = stihle.length ? stihle.reduce((a, b) => (b.pomer > a.pomer ? b : a)) : null;
      const cisla = stihle.map(m => m.pata + 1).join(', ');
      if (nej && !sb.mimo && !(o.deleni && o.deleni.dilu > 1)) {   // rozdělené tělo: díly jsou krátké, štíhlost celku neplatí
        const text = stihle.length === 1 ? `Jazyk ${cisla} je při tisku nastojato štíhlý: výška ${fmt(nej.vyska, 0)} mm na čepu ${fmt(nej.zakladna, 1)} mm (${fmt(nej.pomer, 1)} : 1, mez ${STB.MEZ_STIHLOSTI} : 1, vyložení ${fmt(nej.vylozeni, 0)} mm) – nahoře se může rozkmitat.`
          : `Jazyky ${cisla} jsou při tisku nastojato štíhlé: nejvíc ${fmt(nej.vyska, 0)} mm na čepu ${fmt(nej.zakladna, 1)} mm (${fmt(nej.pomer, 1)} : 1, mez ${STB.MEZ_STIHLOSTI} : 1, vyložení ${fmt(nej.vylozeni, 0)} mm) – nahoře se mohou rozkmitat.`;
        if (sb.druh === 'zadna') hl('varovani', text, 'tisk.stabilizace', { text: 'Přidat základnu', pole: 'tisk.stabilizace', hodnota: 'plotna' });
        else hl('info', text, 'tisk.stabilizace');
      }
      if (sb.mimo && tisk.stabilizace !== 'zadna') hl('info', 'Základna (plotna) je jen pro díl, který stojí na čepech všech pat (tělo vcelku nebo spodní díl vodorovného dělení) – tyto díly stojí na řezu nebo leží.', 'tisk.stabilizace');
      if (sb.plotna) {
        const mat = K.MATERIALY[tisk.material], g = sb.objemKostry / 1000 * mat.hustota;
        hl('info', `Základna: plotna ${fmt(sb.plotna.sx, 0)} × ${fmt(sb.plotna.sy, 0)} mm, tloušťka ${fmt(sb.plotna.tl, 2)} mm, spojená s patami jazyků (${fmt(g, 1)} g) – po tisku odloupnout a hranu čepů začistit.`, 'tisk.plotnaPresah');
        if (sb.plotna.tl > 2 * tisk.vrstva + 1e-9) hl('info', `Plotna ${fmt(sb.plotna.tl, 2)} mm je vyšší než dvě vrstvy tisku (${fmt(tisk.vrstva, 2)} mm) – od čepů půjde hůř odloupnout.`, 'tisk.plotnaTl', { text: `Tloušťka ${fmt(tisk.vrstva, 2)} mm`, pole: 'tisk.plotnaTl', hodnota: tisk.vrstva });
      }
      for (const t2 of sb.poznamky || []) hl('info', t2, 'tisk.stabilizace');
    }
    for (const d of model.dily) {
      if (KR) { const k = KR.kontrolaSite(d.poz, d.idx); if (!k.uzavrena) hl('chyba', `${d.nazev}: síť není uzavřená.`); }
      if (d.druh === 'podstava' && d.teles > 1) hl('chyba', `Podstava se rozpadla na ${d.teles} kusy – zkontrolujte rozměry součástek.`, 'podstava.prumer');
    }
    // velikost dílů v tiskové poloze
    for (const d of model.dily) {
      let poz = d.poz;
      if (d.otocit) { poz = new Float32Array(d.poz); for (let i = 0; i < poz.length; i += 3) { poz[i + 1] = -poz[i + 1]; poz[i + 2] = -poz[i + 2]; } }
      const b = G3D.obal(poz), sx = b[3] - b[0], sy = b[4] - b[1], sz = b[5] - b[2];
      const vejde = (sx <= tisk.podlozkaX && sy <= tisk.podlozkaY) || (sy <= tisk.podlozkaX && sx <= tisk.podlozkaY);
      if (!vejde || sz > tisk.podlozkaZ) {
        if (d.druh === 'koreny') { const r2 = Math.floor(Math.min(tisk.podlozkaX, tisk.podlozkaY) * 0.9 / 10) * 10; hl('varovani', `Kořeny (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) se nevejdou na podložku ${fmt(tisk.podlozkaX, 0)} × ${fmt(tisk.podlozkaY, 0)} mm – zmenšete rozpětí.`, 'podstava.korRozpeti', r2 >= MEZE_ROZPETI ? { text: `Rozpětí ${r2} mm`, pole: 'podstava.korRozpeti', hodnota: r2 } : undefined); }
        else if (d.stabilizace) hl('varovani', `Tělo se základnou (${fmt(sx, 0)} × ${fmt(sy, 0)} × ${fmt(sz, 0)} mm) se nevejde na tiskárnu ${fmt(tisk.podlozkaX, 0)} × ${fmt(tisk.podlozkaY, 0)} × ${fmt(tisk.podlozkaZ, 0)} mm – zmenšete přesah plotny nebo tělo rozdělte na díly.`, 'tisk.podlozkaZ',
          { text: 'Bez základny', zmeny: { 'tisk.stabilizace': 'zadna' } });
        else hl('varovani', `${d.nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} × ${fmt(sz, 0)} mm) se nevejde na tiskárnu ${fmt(tisk.podlozkaX, 0)} × ${fmt(tisk.podlozkaY, 0)} × ${fmt(tisk.podlozkaZ, 0)} mm.`, 'tisk.podlozkaZ');
      }
      if (d.druh === 'koreny') {
        const pv = previsy(poz, d.idx, tisk.uhel);
        d.previs = pv.plocha;
        if (pv.plocha > 60) hl('varovani', `Kořeny mají v tiskové poloze převisy ${fmt(pv.plocha, 0)} mm² – zmenšete zvlnění nebo tloušťku.`, 'podstava.korZvlneni');
        if (d.teles > 1) hl('chyba', `Kořeny se rozpadly na ${d.teles} kusy.`, 'podstava.korPocet');
      }
      if (d.druh === 'telo') {
        const pv = previsy(poz, d.idx, tisk.uhel);
        d.previs = pv.plocha;
      }
    }
    if (o.difuzor) hl('info', `Difuzor: ${o.difuzor.kusu} ${o.difuzor.kusu === 1 ? 'pásek' : o.difuzor.kusu < 5 ? 'pásky' : 'pásků'}, celkem ${fmt(o.difuzor.delka, 0)} mm z průsvitného PETG; tiskne se naplocho lícem dolů a vtlačí se do drážky. Vůli ověřte kalibračními krytkami (1–3 zářezy).`, 'difuzor.vule');
    else if (p.difuzor && p.difuzor.pouzit && (p.zdroj.druh === 'retez' || (p.zdroj.druh === 'filament' && p.zdroj.tunel))) hl('info', 'Difuzor jde jen do otevřené drážky (pásek, neon, vlákno bez tunelu).', 'difuzor.pouzit');
    if (p.prurez.tvar === 'duty' && !o.difuzor) hl('varovani', 'Dutý průřez počítá s difuzorem – se zvoleným zdrojem světla ho nejde použít.', 'prurez.tvar');
    const del = o.deleni;
    for (const t of del.poznamky) hl('info', t, 'tisk.deleni');
    if (del.podpory) hl('varovani', `Tělo má v tiskové poloze převisy ${fmt(del.previsVcelku.plocha, 0)} mm² a bez podpor ho rozdělit nejde – tiskněte se stromovými podporami${p.tvar.druh === 'uzel' || p.tvar.druh === 'lissajous' ? ' (u uzlu a Lissajousovy smyčky obvyklé)' : ', nebo zmírněte tvar (menší šířka / otáčky)'}.`, 'tisk.deleni');
    else {
      const telo = model.dily.filter(d => d.druh === 'telo'), pr = telo.reduce((s2, d) => s2 + (d.previs || 0), 0);
      if (pr > 150) hl('info', `Zbylé převisy těla ${fmt(pr, 0)} mm² jsou drobné (spodky oblouků) – tisknou se bez podpor, případně s malými podporami.`);
    }
    for (const q of L.prvky) if (q.nevejde) hl('chyba', `${q.druh === 'vypinac' ? 'Vypínač' : q.druh === 'pot' ? 'Potenciometr' : 'Modul stmívače'} se do podstavy nevejde (paty a tělo zabírají místo) – zvětšete podstavu.`, 'podstava.prumer',
      { text: `Podstava Ø ${fmt(p.podstava.prumer + 20, 0)}`, pole: 'podstava.prumer', hodnota: p.podstava.prumer + 20 });
    if (L.usb && L.usb.zc + L.usb.h / 2 > p.podstava.vyska - p.podstava.strop - 0.6) hl('chyba', 'Otvor konektoru je vyšší než dutina podstavy – zvyšte podstavu.', 'podstava.vyska', { text: `Výška ${fmt(Math.ceil(L.usb.zc + L.usb.h / 2 + p.podstava.strop + 2), 0)} mm`, pole: 'podstava.vyska', hodnota: Math.ceil(L.usb.zc + L.usb.h / 2 + p.podstava.strop + 2) });
    if (L.bok && L.bok.zc + L.bok.h / 2 > p.podstava.vyska - p.podstava.strop - Math.min(hranaP(p), 6)) hl('chyba', 'Kolébkový vypínač je vyšší než stěna podstavy – zvyšte podstavu.', 'podstava.vyska');
    if (L.usb && L.bok && Math.abs(Math.atan2(Math.sin(L.usb.a - L.bok.a), Math.cos(L.usb.a - L.bok.a))) * L.usb.R < (L.usb.w + L.bok.w) / 2 + 4) hl('chyba', 'Konektor a boční vypínač se ve stěně překrývají.', 'elektro.uhel');
    // zářez na kabel: výška proti dutině a víčku, kolize s vypínačem, patami (štěrbinami) a sloupky šroubů
    if (L.zarez) {
      const z = L.zarez, c = [Math.cos(z.a), Math.sin(z.a)], st = p.podstava.stena, zMax = p.podstava.vyska - p.podstava.strop - 1;
      if (z.h > zMax) hl('chyba', `Zářez na kabel (${fmt(z.h, 1)} mm) je vyšší než dutina podstavy (${fmt(zMax, 1)} mm).`, 'elektro.zarezV', { text: `Výška zářezu ${fmt(Math.floor(zMax), 0)} mm`, pole: 'elektro.zarezV', hodnota: Math.floor(zMax) });
      else if (z.h < p.viko.tloustka + z.d) hl('varovani', `Zářez ${fmt(z.h, 1)} mm je nízký – kabel Ø ${fmt(z.d, 1)} mm se za stěnou nezvedne nad víčko (${fmt(p.viko.tloustka, 1)} mm).`, 'elektro.zarezV', { text: 'Výška automaticky', pole: 'elektro.zarezV', hodnota: 0 });
      // úsečka vstupu kabelu: od vnější stěny 12 mm dovnitř
      const odUsecky = (x, y) => { const t = Math.max(z.R - st - 12, Math.min(z.R, x * c[0] + y * c[1])); return Math.hypot(x - c[0] * t, y - c[1] * t); };
      if (L.srouby.some(q => odUsecky(q.x, q.y) < z.w / 2 + 3.6 + 0.4)) hl('chyba', 'Zářez na kabel se kříží se sloupkem šroubu víčka – změňte směr přívodu.', 'elektro.uhel');
      const pa = L.paty.find(q => odUsecky(q.P[0], q.P[1]) < z.w / 2 + q.rp + 2.4 + 1);
      if (pa) hl('varovani', 'Zářez na kabel vede těsně kolem hrdla paty (štěrbiny) – kabel tam nepůjde vložit. Změňte směr přívodu nebo zvětšete podstavu.', 'elektro.uhel');
      if (L.bok && Math.abs(Math.atan2(Math.sin(z.a - L.bok.a), Math.cos(z.a - L.bok.a))) * z.R < (z.w + L.bok.w) / 2 + 4) hl('chyba', 'Zářez na kabel a boční vypínač se ve stěně překrývají.', 'elektro.uhel');
      if (z.sloupek && z.sloupek.kolize) hl('varovani', 'Sloupek na obtočení kabelu se nevešel vedle součástek (kapsa modulu, potenciometr, hrdlo paty) – zvolte zúžení zářezu, nebo změňte směr přívodu.', 'elektro.zarezTah', { text: 'Zúžení – kabel se zacvakne', pole: 'elektro.zarezTah', hodnota: 'zub' });
      if (z.uzky) hl('info', `Zářez na kabel Ø ${fmt(z.d, 1)} mm: šířka ${fmt(z.w, 1)} mm, uprostřed stěny zúžení ${fmt(z.uzky, 1)} mm – kabel se zespodu zacvakne (odlehčení tahu). Šířku ověřte kalibračním vzorkem.`, 'elektro.zarezD');
    }
    // větrání: otvory nesmí ústit do komory závaží / výplně, přívod potřebuje mezeru pod podstavou, můstek tisknutelný
    if (L.vetrani) {
      const V = L.vetrani, vt = p.vetrani;
      const efV = K.vetraniEf(vt);
      if (V.zmensena) hl('info', `Dvě řady v boku: výška otvorů zmenšena z ${fmt(V.zmensena, 1)} na ${fmt(V.vyskaEf, 1)} mm, aby se řady nad sebe vešly (komín ${fmt(V.H, 0)} mm).`, 'vetrani.vyska');
      if (V.problemy.includes('nizka')) {
        const hNova = Math.max(MEZE_V.vyska, V.hMax);
        hl('chyba', V.hMax >= MEZE_V.vyska ? `Dvě řady větracích otvorů ${fmt(vt.vyska, 1)} mm se do boku nad sebe nevejdou (místo na ${fmt(V.hMax, 1)} mm na řadu${V.pruduchy ? ' i s pláštěm průduchů' : ''}).`
          : 'Podstava je na dvě řady větracích otvorů v boku nízká – zvyšte ji, nebo zvolte rozložení horní plocha + víčko.', 'vetrani.vyska',
          V.hMax >= MEZE_V.vyska ? { text: `Výška otvoru ${fmt(hNova, 1)} mm`, pole: 'vetrani.vyska', hodnota: hNova } : { text: 'Horní plocha + víčko', pole: 'vetrani.rozlozeni', hodnota: 'plocha' });
      }
      if (V.pruduchy && (efV.odvod === 'bok' || efV.privod === 'bok') && (V.odvod.some(q => q.misto === 'bok') || V.privod.some(q => q.misto === 'bok')))
        hl('info', K.PLNIVA[p.zavazi.plnivo].lite ? 'Otvory v boku vedou průduchy skrz komoru závaží (uzavřené chodbičky se stěnou 1,2 mm až za přepážku) – výplň je obteče; před litím otvory zvenku přelepte páskou.'
          : 'Otvory v boku vedou průduchy skrz komoru závaží (uzavřené chodbičky se stěnou 1,2 mm až za přepážku) – výplň je obteče.', 'vetrani.rozlozeni');
      if (V.problemy.includes('koreny_bok')) hl('varovani', 'Kořenová pata obepíná bok podstavy až k horní ploše – odvod bokem by zakryla. Veďte odvod horní plochou kolem pat.', vt.rozlozeni === 'vlastni' ? 'vetrani.odvod' : 'vetrani.rozlozeni',
        vt.rozlozeni === 'vlastni' ? { text: 'Odvod horní plochou', pole: 'vetrani.odvod', hodnota: 'vrch' } : { text: 'Horní plocha + víčko', pole: 'vetrani.rozlozeni', hodnota: 'plocha' });
      if (V.problemy.includes('koreny')) hl('info', 'Kořenová pata obepíná podstavu zespodu i z boku – přívod nejde, vzduch se vyměňuje jen odvodem nahoře oběma směry (slabší, viz Elektrika).', 'vetrani.privod');
      if (vt.pocet > V.nMax && !V.problemy.includes('nizka')) hl('info', `Na kruh kolem pat (v horní ploše / ve víčku) se vejde nejvýš ${V.nMax} otvorů této velikosti – víc se nevytvoří.`, 'vetrani.pocet', { text: `Otvorů ${V.nMax}`, pole: 'vetrani.pocet', hodnota: V.nMax });
      if (efV.privod !== 'zadny' && p.podstava.tvar !== 'korenovy' && !V.privod.length && V.odvod.length && !V.problemy.includes('nizka')) hl('varovani', 'Přívod vzduchu se nevešel (žádný otvor dole) – komín netáhne, vzduch se vyměňuje jen odvodem. Zmenšete otvory nebo zvolte jiné rozložení.', 'vetrani.rozlozeni');
      if ((!V.odvod.length || V.problemy.includes('malo_mista')) && !V.problemy.includes('nizka') && !V.problemy.includes('koreny_bok')) {
        const nv = Math.max(MEZE_V.vyska, Math.round(vt.vyska * 0.6));
        hl(V.odvod.length ? 'info' : 'varovani', V.odvod.length ? `Část větracích otvorů se mezi součástky nevešla – vytvořeno ${V.odvod.length} odvodů a ${V.privod.length} přívodů.` : 'Větrací otvory se mezi paty a součástky nevešly – zmenšete je nebo zvětšete podstavu.', 'vetrani.vyska',
          nv < vt.vyska ? { text: `Výška otvoru ${nv} mm`, pole: 'vetrani.vyska', hodnota: nv } : undefined);
      }
      if (efV.privod === 'viko' && p.podstava.tvar !== 'korenovy') {
        if (p.viko.nozicky === 'zadne' && !L.liteDno) hl('varovani', `Přívod víčkem potřebuje mezeru pod podstavou (${fmt(vt.mezera, 0)} mm) – bez nožiček leží víčko na stole a vzduch neproudí.`, 'viko.nozicky', { text: 'Samolepicí nožičky', pole: 'viko.nozicky', hodnota: 'kapsy' });
        else hl('info', `Nožičky musí podstavu zvednout aspoň o ${fmt(vt.mezera, 0)} mm – vzduch proudí pod víčkem k otvorům.`, 'vetrani.mezera');
      }
      if (vt.mustek < 1.2) hl('varovani', `Můstek ${fmt(vt.mustek, 1)} mm mezi větracími otvory je na tisk tenký (aspoň 1,2 mm = 3 dráhy).`, 'vetrani.mustek', { text: 'Můstek 1,6 mm (tisknutelný)', pole: 'vetrani.mustek', hodnota: 1.6 });
      if (K.PLNIVA[p.zavazi.plnivo].lite && p.zavazi.pouzit && L.podil) hl('info', 'Větrací otvory vedou do vnitřku přepážky, ne do výplně – při lití je přelepte páskou, ať se výplň nerozlije přes přepážku.', 'vetrani.pouzit');
      // lamely mají smysl jen u otvorů v horní ploše a v boku bez komory (průduch skrz komoru je sám dlouhou clonou)
      if (V.lamelyUcinne && vt.lamely) hl('info', 'Šikmé lamely: větrací otvory míří ke středu lampy (v boku stoupají dovnitř) – zvenku není vidět dovnitř a světlo z podstavy nesvítí do očí.', 'vetrani.lamely');
      else if (V.lamelyUcinne) hl('info', 'Rovné větrací otvory propustí světlo z dutiny – zapněte šikmé lamely, nebo pásek v podstavě přelepte černou izolepou.', 'vetrani.lamely', { text: 'Šikmé lamely', pole: 'vetrani.lamely', hodnota: true });
    }
    // komora se nevešla: hlásí Stabilita („Na závaží nezbylo místo“), u zdroje v jednom kuse varování níže – jedno hlášení stačí
    // litá výplň (beton, malta, sádra, pryskyřice): utěsnění, tlak na stěnu, ohřev při tuhnutí
    const pl = K.PLNIVA[p.zavazi.plnivo];
    if (p.zavazi.pouzit && pl.lite && o.zavazi.objem > 0) {
      hl('info', `Před litím utěsněte v komoře závaží pilotní otvory šroubů a spáry (páska, plastelína); chodby k USB-C (zářezu) a vypínači a vnitřek se zdrojem odděluje přepážka – zůstanou suché.`, 'zavazi.lit');
      const tv = K.tlakVyplne(p, o.zavazi.vyska), tlak = tv.tlak, napeti = tv.napeti;
      if (napeti > 4) {
        // stěna, při které napětí klesne pod 4 MPa (σ ~ 1/t²), zaokrouhleno nahoru na 0,2 mm
        const t2 = Math.min(K.MEZE['podstava.stena'][1], Math.ceil(p.podstava.stena * Math.sqrt(napeti / 3.6) * 5) / 5);
        hl('varovani', `Čerstvá výplň tlačí na stěnu ${fmt(tlak / 1000, 2)} kPa – napětí ve stěně ${fmt(napeti, 1)} MPa je na tištěnou stěnu moc. Zesilte stěnu.`, 'podstava.stena', { text: `Stěna ${fmt(t2, 1)} mm`, pole: 'podstava.stena', hodnota: t2 });
      }
      const kg = o.zavazi.objem / 1e6 * pl.hustota;   // cm³ → l, g/cm³ = kg/l
      if (tisk.material === 'PLA' && pl.teploKg && kg > pl.teploKg) hl('varovani', `${pl.nazev} při tuhnutí hřeje a objem je velký (${fmt(kg, 2)} kg) – PLA může změknout. Tiskněte z PETG nebo lijte po vrstvách.`, 'tisk.material', { text: 'Materiál PETG', pole: 'tisk.material', hodnota: 'PETG' });
      // zaklapávací lem víčka (4 mm nad víčkem po obvodu) by narazil do vytvrzené výplně, která sahá až k víčku
      if (p.viko.upevneni === 'zaklap' && !L.liteDno) hl('chyba', p.zavazi.lit === 'vicko' ? 'Zaklapávací lem víčka vede po obvodu komory – při lití víčkem by se zalil do výplně a víčko by nešlo sundat. Víčko přišroubujte.'
        : 'Zaklapávací lem víčka vede po obvodu komory a narazil by do vytvrzené výplně, která sahá až k víčku. Víčko přišroubujte.', 'viko.upevneni', { text: 'Víčko na šrouby', pole: 'viko.upevneni', hodnota: 'srouby' });
      if (!p.zavazi.ozuby) hl('varovani', 'Litá výplň bez ozubů se může z komory vysunout – zapněte ozuby.', 'zavazi.ozuby', { text: 'Ozuby', pole: 'zavazi.ozuby', hodnota: true });
      if (p.zavazi.lit === 'vicko' && !o.plneni) hl('chyba', 'Plnicí otvor se do víčka nad komoru nevešel (komora je úzká) – lijte do otevřené podstavy.', 'zavazi.lit', { text: 'Lít do otevřené podstavy', pole: 'zavazi.lit', hodnota: 'otevrena' });
      if (L.liteDno && p.viko.nozicky !== 'zadne') hl('info', 'Výplň je dnem – nožičky nalepte přímo na vytvrzenou výplň.', 'viko.nozicky');
    }
    // průchody a kanál pro zdroj v jednom kuse
    const kan = L.kanal, ps = p.podstava;
    if (kan) {
      const pp = kan.pp;
      if (!pp.retez || !kan.jedenKus) hl(kan.potrebaTamZpet ? 'varovani' : 'info', `Zdroj v jednom kuse nejde: ${kan.duvod} U pat jsou jen štěrbiny pro zdroj.`, 'elektro.pruchod',
        kan.potrebaTamZpet ? { text: 'Vedení tam a zpět', pole: 'zdroj.vedeni', hodnota: 'tamzpet' } : undefined);
      // výška: hrdlo + ohyb naplocho za průchodem + zdroj ležící na víčku
      const potrebaH = K.hloubkaHrdla(p) + pp.Rb + pp.ts + 2 + p.viko.tloustka + 1;
      if (pp.retez && kan.jedenKus && potrebaH > ps.vyska) hl('chyba', `Podstava je na zdroj v jednom kuse nízká: zdroj za průchodem potřebuje pod hrdlem ohyb R ${fmt(pp.Rb, 0)} mm – výška aspoň ${fmt(Math.ceil(potrebaH), 0)} mm.`, 'podstava.vyska',
        { text: `Výška ${fmt(Math.ceil(potrebaH), 0)} mm`, pole: 'podstava.vyska', hodnota: Math.ceil(potrebaH) });
      if (kan.jedenKus) {
        // litá výplň / závaží: zdroj vede volnou částí uvnitř přepážky, výplň dostane jen prstenec u obvodu
        if (p.zavazi.pouzit && !L.podil) hl('varovani', 'Komora závaží se vedle trasy zdroje nevejde (zdroj musí vést volnou částí uvnitř přepážky) – zvětšete podstavu, nebo závaží vypněte.', 'podstava.prumer',
          { text: `Podstava Ø ${fmt(Math.ceil((ps.prumer + 40) / 5) * 5, 0)}`, pole: 'podstava.prumer', hodnota: Math.ceil((ps.prumer + 40) / 5) * 5 });
        hl('info', `Zdroj v jednom kuse: ${kan.poradi.map(q => q.jmeno).join(' → ')}; v podstavě vede volně dutinou od štěrbiny ke štěrbině (doporučená trasa ${fmt(kan.delkaKanalu, 0)} mm je na výkresu), přístupný zespodu po sundání víčka.`);
      }
    }
    // vlastní otvory
    for (const q of L.otvory || []) {
      const n = `Otvor ${q.i + 1}`, o2 = q.o, st = q.misto === 'bok' ? ps.stena : ps.strop;
      if (q.nevejde) hl('chyba', `${n} (horní plocha) se nevejde vedle pat a součástek – zadejte polohu ručně nebo zvětšete podstavu.`, `elektro.otvory.${q.i}.vzdalenost`);
      if (q.mimo) hl('chyba', q.misto === 'bok' ? `${n} je mimo stěnu podstavy (výška ${fmt(q.zc, 1)} ± ${fmt(q.h / 2, 1)} mm).` : `${n} přesahuje okraj podstavy.`, q.misto === 'bok' ? `elektro.otvory.${q.i}.z` : `elektro.otvory.${q.i}.vzdalenost`,
        q.misto === 'bok' ? { text: 'Výška automaticky', pole: `elektro.otvory.${q.i}.z`, hodnota: 0 } : { text: 'Poloha automaticky', pole: `elektro.otvory.${q.i}.vzdalenost`, hodnota: 0 });
      if (q.kolize && q.kolize.length) hl('chyba', `${n} se kříží s: ${[...new Set(q.kolize)].join(', ')}.`, `elektro.otvory.${q.i}.uhel`,
        q.misto === 'bok' ? { text: 'Otočit o 40°', pole: `elektro.otvory.${q.i}.uhel`, hodnota: Math.round(((o2.uhel + 40 + 180) % 360) - 180) } : { text: 'Poloha automaticky', pole: `elektro.otvory.${q.i}.vzdalenost`, hodnota: 0 });
      if (o2.stena >= st && o2.stena > 0) hl('info', `${n}: zadaná stěna ${fmt(o2.stena, 1)} mm není tenčí než ${fmt(st, 1)} mm – zeslabení se nepoužije.`, `elektro.otvory.${q.i}.stena`);
      const stena = o2.stena > 0 && o2.stena < st ? o2.stena : st;
      if (o2.maticeT > 0 && stena - o2.maticeT < 0.8) hl('chyba', `${n}: osazení matice ${fmt(o2.maticeT, 1)} mm by stěnu ${fmt(stena, 1)} mm provrtalo (zbylo by < 0,8 mm).`, `elektro.otvory.${q.i}.maticeT`,
        { text: `Osazení ${fmt(Math.max(0, stena - 0.8), 1)} mm`, pole: `elektro.otvory.${q.i}.maticeT`, hodnota: Math.max(0, Math.floor((stena - 0.8) * 10) / 10) });
      if (o2.maticeD > 0 && o2.maticeD < Math.max(q.w, q.h)) hl('varovani', `${n}: osazení matice Ø ${fmt(o2.maticeD, 1)} je menší než otvor.`, `elektro.otvory.${q.i}.maticeD`);
      if (q.misto === 'bok' && o2.tvar !== 'kruh' && Math.min(q.w, q.h) > 8) hl('info', `${n}: rovný strop otvoru ${fmt(q.w, 1)} mm se při tisku vzhůru nohama přemostí (most).`);
      if (q.misto === 'bok' && o2.tvar === 'kruh' && p.diry === 'kruh' && q.w > 6) hl('info', `${n}: kruhový otvor ve stěně má při tisku převislý oblouk – kapka (👁 Zobrazení) se tiskne bez podpor.`, 'diry');
    }
    return H;
  }

  const API = { obrysZnacky, bodVSiti, cislaPat, obrysVetrani, rozvrzeniVetrani, postav, jenKalibrace, kontrolyModelu, profilDifuzoru, paskyDifuzoru, korenovySystem, vyskaKorenu, sitVyskoveMapy, vzorHorni, kanal, dubins, obrysOtvoru, parametryPruchodu, rozvrzeniOtvoru, obrysPodstavy, odsad, polomerObrysu, rozvrzeni, hranaOdsazeni, teziste, previsy, rovinaTvaru, svetla, valecSit, doSoustavy, posunBarvu };
  if (uzel) module.exports = API; else window.ORL_STAVBA = API;
})();
