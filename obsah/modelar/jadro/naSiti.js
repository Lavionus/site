/* Modelář 3D – úpravy počítané nad výslednou sítí skupiny (bez DOM, jde ve workeru i v node):
   úkos stěn (náklon svislých ploch – formy, snadné vyjmutí) a odlehčení vnitřku (plástev, mřížka, gyroid);
   třetí úprava, odlehčení tvaru zvenku, má vlastní soubor jadro/tvar.js.
   Uzel skupiny: sitUprava = { typ: 'ukos', uhel (°), stoji: 'spodek' | 'vrsek', plochy: [{stred, normala}] ([] = všechny svislé) }
                          | { typ: 'vypln', vzor: 'plastev' | 'mrizka' | 'gyroid', bunka, stena, plast (mm), otevrit: 'nic' | 'nahore' | 'dole' | 'oboje' }
                          | { typ: 'tvar', tuhost (%), okraj (mm), smer: 'vse' | 'tisk' | 'boky', plochy: [{stred, normala}] (stěny, které zůstanou),
                              zatizeni?: { drzi: [{stred, normala}], sily: [{stred, normala, smer, kg}] }, nahoru?: 'x+'… (osa dílu, která při tisku míří nahoru) }.
   Pořadí: operace dětí → sitUprava → přesná úprava (occt). Obě úpravy materiál jen ubírají, obálka se nezvětší.
   Úkos: nad každým trojúhelníkem stěny klín s hloubkou (z − z₀)·tg α, v koutech dorovnaný na pokos.
   Výplň: dutina = (těleso zmenšené o plášť) ∩ (prázdno vzoru); zmenšení ze vzdálenostního pole na mřížce. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const PI = Math.PI;
  const cislo = (v, d, a, b) => Math.round(M.omez(typeof v === 'number' && isFinite(v) ? v : d, a, b) * 1e6) / 1e6;

  M.VZORY_VYPLNE = { plastev: 'Plástev', mrizka: 'Mřížka', gyroid: 'Gyroid' };
  /** Nepovinné části odlehčení tvaru: zatizeni (jen úplné – něco drží a něco tlačí) a nahoru (kam míří tisk, když to není +z). */
  function zatizeniTvaru(s, bod) {
    const z = s.zatizeni, out = {}, misto = h => ({ stred: bod(h && h.stred), normala: bod(h && h.normala) }), uplne = h => h.stred && h.normala;
    if (z && Array.isArray(z.drzi) && Array.isArray(z.sily)) {
      const drzi = z.drzi.slice(0, 50).map(misto).filter(uplne);
      const sily = z.sily.slice(0, M.MAX_SIL).map(h => { const d = bod(h && h.smer), l = d ? Math.hypot(...d) : 0; return Object.assign(misto(h), { smer: l > 1e-6 ? d.map(x => Math.round(x / l * 1e6) / 1e6 + 0) : null, kg: cislo(h && h.kg, 1, 0.01, 10000) }); }).filter(h => uplne(h) && h.smer);
      if (drzi.length && sily.length) out.zatizeni = { drzi, sily };
    }
    // (u ubírání ze všech stran bez zatížení na směru tisku nezáleží)
    if (/^([xy][+-]|z-)$/.test(s.nahoru) && (out.zatizeni || s.smer === 'boky' || s.smer === 'tisk')) out.nahoru = s.nahoru;
    return out;
  }
  M.MAX_SIL = 6;
  M.SMERY_TVARU = { vse: 'ze všech stran', tisk: 'tisk bez podpěr', boky: 'jen z boků' };
  M.normalizujSitUpravu = function (s) {
    if (!s || typeof s !== 'object') return null;
    const bod = b => Array.isArray(b) && b.length === 3 && b.every(x => typeof x === 'number' && isFinite(x)) ? b.map(x => Math.round(x * 1e6) / 1e6) : null;
    const steny = () => (Array.isArray(s.plochy) ? s.plochy : []).slice(0, 2000).map(h => ({ stred: bod(h && h.stred), normala: bod(h && h.normala) })).filter(h => h.stred && h.normala);
    if (s.typ === 'ukos') return { typ: 'ukos', uhel: cislo(s.uhel, 3, 0.1, 60), stoji: s.stoji === 'vrsek' ? 'vrsek' : 'spodek', plochy: steny() };
    if (s.typ === 'tvar') return { typ: 'tvar', tuhost: cislo(s.tuhost, 80, 40, 98), okraj: cislo(s.okraj, 4, 0.8, 50), smer: ['boky', 'tisk'].includes(s.smer) ? s.smer : 'vse', plochy: steny(), ...zatizeniTvaru(s, bod) };
    if (s.typ === 'vypln') {
      const bunka = cislo(s.bunka, 8, 1, 200);
      return { typ: 'vypln', vzor: M.VZORY_VYPLNE[s.vzor] ? s.vzor : 'plastev', bunka, stena: cislo(s.stena, 1.2, 0.2, 0.9 * bunka), plast: cislo(s.plast, 1.6, 0, 100),
        otevrit: ['nahore', 'dole', 'oboje'].includes(s.otevrit) ? s.otevrit : 'nic' };
    }
    return null;
  };

  function sklad() {
    const v = [];
    const s = o => { v.push(o); return o; };
    s.konec = m => { for (const o of v) if (o !== m) { try { o.delete(); } catch (e) { /* už smazaný */ } } return m; };
    return s;
  }

  // ------------------------------------------------------------ rovinné plochy sítě
  /** Souvislé rovinné plochy: {plochy: [{troj: [f], n, stred, obsah, zMin, zMax}], ktera: Int32Array (trojúhelník → plocha), hrany: Map 'a_b' → f}.
      p = vrcholy s krokem k, t = trojúhelníky (svařená síť). */
  M.rovinnePlochySite = function (p, t, k = 3, tolUhel = 0.4) {
    const nt = t.length / 3, N = new Float64Array(nt * 3), O = new Float64Array(nt), nv = p.length / k;
    const hrany = new Map(), cosT = Math.cos(tolUhel * PI / 180);
    for (let f = 0; f < nt; f++) {
      const a = t[f * 3] * k, b = t[f * 3 + 1] * k, c = t[f * 3 + 2] * k;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
      O[f] = l / 2;
      if (l > 0) { N[f * 3] = x / l; N[f * 3 + 1] = y / l; N[f * 3 + 2] = z / l; }
      for (let i = 0; i < 3; i++) hrany.set(t[f * 3 + i] * nv + t[f * 3 + (i + 1) % 3], f);
    }
    const ktera = new Int32Array(nt).fill(-1), plochy = [], poradi = Array.from({ length: nt }, (_, i) => i).sort((a, b) => O[b] - O[a]);
    // od největších trojúhelníků: normála plochy je z velkého trojúhelníku, tenké střepy se k ní přidají
    for (const f0 of poradi) {
      if (ktera[f0] >= 0) continue;
      const id = plochy.length, q = [f0], troj = [], nx = N[f0 * 3], ny = N[f0 * 3 + 1], nz = N[f0 * 3 + 2], p0 = t[f0 * 3] * k;
      const d0 = nx * p[p0] + ny * p[p0 + 1] + nz * p[p0 + 2];
      ktera[f0] = id;
      let sx = 0, sy = 0, sz = 0, obsah = 0, zMin = Infinity, zMax = -Infinity;
      while (q.length) {
        const f = q.pop();
        troj.push(f); obsah += O[f];
        for (let i = 0; i < 3; i++) {
          const v = t[f * 3 + i], w = t[f * 3 + (i + 1) % 3], z = p[v * k + 2];
          sx += p[v * k] * O[f] / 3; sy += p[v * k + 1] * O[f] / 3; sz += z * O[f] / 3;
          if (z < zMin) zMin = z; if (z > zMax) zMax = z;
          const g = hrany.get(w * nv + v);
          if (g === undefined || ktera[g] >= 0) continue;
          const c = nx * N[g * 3] + ny * N[g * 3 + 1] + nz * N[g * 3 + 2];
          // střep bez spolehlivé normály patří k ploše, když v ní leží celý
          const lezi = [0, 1, 2].every(j => { const x = t[g * 3 + j] * k; return Math.abs(nx * p[x] + ny * p[x + 1] + nz * p[x + 2] - d0) < 2e-3; });
          if (lezi && (c > cosT || O[g] < 1e-4)) { ktera[g] = id; q.push(g); }
        }
      }
      plochy.push({ troj, n: [nx, ny, nz], obsah, stred: obsah > 0 ? [sx / obsah, sy / obsah, sz / obsah] : [p[p0], p[p0 + 1], p[p0 + 2]], zMin, zMax });
    }
    return { plochy, ktera, hrany, nv };
  };

  /** Vzdálenost bodu od trojúhelníku (čtverec). */
  function vzd2(px, py, pz, p, a, b, c) {
    const abx = p[b] - p[a], aby = p[b + 1] - p[a + 1], abz = p[b + 2] - p[a + 2], acx = p[c] - p[a], acy = p[c + 1] - p[a + 1], acz = p[c + 2] - p[a + 2];
    const apx = px - p[a], apy = py - p[a + 1], apz = pz - p[a + 2];
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    let x, y, z;
    if (d1 <= 0 && d2 <= 0) { x = apx; y = apy; z = apz; return x * x + y * y + z * z; }
    const bpx = px - p[b], bpy = py - p[b + 1], bpz = pz - p[b + 2], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); x = apx - v * abx; y = apy - v * aby; z = apz - v * abz; return x * x + y * y + z * z; }
    const cpx = px - p[c], cpy = py - p[c + 1], cpz = pz - p[c + 2], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); x = apx - w * acx; y = apy - w * acy; z = apz - w * acz; return x * x + y * y + z * z; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); x = bpx - w * (p[c] - p[b]); y = bpy - w * (p[c + 1] - p[b + 1]); z = bpz - w * (p[c + 2] - p[b + 2]); return x * x + y * y + z * z; }
    const s = 1 / (va + vb + vc), v = vb * s, w = vc * s;
    x = apx - v * abx - w * acx; y = apy - v * aby - w * acy; z = apz - v * abz - w * acz;
    return x * x + y * y + z * z;
  }

  // ------------------------------------------------------------ úkos
  const PRESAH_KLINU = 0.002, PRESAH_LICE = 0.002;
  const SVISLA = 0.02, SKORO_SVISLA = 0.5;               // |n_z| stěn braných samy / po kliknutí
  /** Plochy uzavřených dutin (skořepina bez otvoru, buňky odlehčení): úkos by na nich jen ztenčil stěnu. */
  function dutiny(p, t, k, R) {
    const kus = new Int32Array(R.plochy.length).fill(-1), objemy = [], out = new Set();
    for (let i = 0; i < kus.length; i++) {
      if (kus[i] >= 0) continue;
      const q = [i], id = objemy.length;
      let V = 0;
      kus[i] = id;
      while (q.length) for (const f of R.plochy[q.pop()].troj) {
        const a = t[f * 3] * k, b = t[f * 3 + 1] * k, c = t[f * 3 + 2] * k;
        V += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
        for (let j = 0; j < 3; j++) { const g = R.hrany.get(t[f * 3 + (j + 1) % 3] * R.nv + t[f * 3 + j]); if (g !== undefined && kus[R.ktera[g]] < 0) { kus[R.ktera[g]] = id; q.push(R.ktera[g]); } }
      }
      objemy.push(V);
    }
    kus.forEach((id, i) => { if (objemy[id] < 0) out.add(i); });
    return out;
  }
  /** Plochy úkosu: množina čísel ploch (vybrané i s plynule navazujícími – celý válec z jednoho kliknutí). Chybí-li vybraná → výjimka. */
  M.plochyUkosu = function (p, t, k, R, plochy, tolerantne = false) {
    const vyber = new Set(), pl = R.plochy;
    if (!plochy.length) { const uzavrena = dutiny(p, t, k, R); pl.forEach((q, i) => { if (!uzavrena.has(i) && Math.abs(q.n[2]) < SVISLA && q.obsah > 1e-4) vyber.add(i); }); return vyber; }
    for (const h of plochy) {
      let nej = -1, d0 = Infinity;
      pl.forEach((q, i) => {
        if (q.n[0] * h.normala[0] + q.n[1] * h.normala[1] + q.n[2] * h.normala[2] < 0.985 || q.obsah < 1e-4) return;
        let d = Infinity;
        for (const f of q.troj) d = Math.min(d, vzd2(h.stred[0], h.stred[1], h.stred[2], p, t[f * 3] * k, t[f * 3 + 1] * k, t[f * 3 + 2] * k));
        if (d < d0 - 1e-9) { d0 = d; nej = i; }
      });
      if (nej < 0) { if (tolerantne) continue; throw new Error('vybraná stěna se v tělese nenašla – otevři úkos a vyber stěny znovu'); }
      const fronta = [nej];
      vyber.add(nej);
      while (fronta.length) {
        const q = pl[fronta.pop()];
        for (const f of q.troj) for (let i = 0; i < 3; i++) {
          const g = R.hrany.get(t[f * 3 + (i + 1) % 3] * R.nv + t[f * 3 + i]);
          if (g === undefined) continue;
          const j = R.ktera[g], o = pl[j];
          if (vyber.has(j) || Math.abs(o.n[2]) > SKORO_SVISLA || o.obsah < 1e-6) continue;
          if (q.n[0] * o.n[0] + q.n[1] * o.n[1] + q.n[2] * o.n[2] > Math.cos(25 * PI / 180)) { vyber.add(j); fronta.push(j); }
        }
      }
    }
    return vyber;
  };

  function klinyUkosu(w, m, s, u) {
    // svařené vrcholy (hranice barev síť dělí): index původního vrcholu
    const { p, k, t } = svarena(m);
    const R = M.rovinnePlochySite(p, t, k), vyb = M.plochyUkosu(p, t, k, R, u.plochy), tg = Math.tan(u.uhel * PI / 180);
    if (!vyb.size) throw new Error('těleso nemá žádnou svislou stěnu, která by šla naklonit – šikmé stěny vyber kliknutím');
    // vodorovná normála každé plochy; plocha skoro vodorovná nemá kam
    const nh = new Map();
    for (const i of vyb) { const n = R.plochy[i].n, l = Math.hypot(n[0], n[1]); if (l > 0.3) nh.set(i, [n[0] / l, n[1] / l]); else vyb.delete(i); }
    // souvislé oblasti vybraných stěn: každá se naklání kolem svého spodku (vršku)
    const oblast = new Map(), z0 = [];
    for (const i of vyb) {
      if (oblast.has(i)) continue;
      const id = z0.length, q = [i];
      let mez = u.stoji === 'vrsek' ? -Infinity : Infinity;
      oblast.set(i, id);
      while (q.length) {
        const a = q.pop(), pl = R.plochy[a];
        mez = u.stoji === 'vrsek' ? Math.max(mez, pl.zMax) : Math.min(mez, pl.zMin);
        for (const f of pl.troj) for (let j = 0; j < 3; j++) {
          const g = R.hrany.get(t[f * 3 + (j + 1) % 3] * R.nv + t[f * 3 + j]), b = g === undefined ? -1 : R.ktera[g];
          if (b >= 0 && vyb.has(b) && !oblast.has(b)) { oblast.set(b, id); q.push(b); }
        }
      }
      z0.push(mez);
    }
    const kusy = [];
    const pridej = (body, kam) => {
      const h = s(w.Manifold.hull(body));
      if (h.volume() > 1e-9) kam.push(h);
    };
    const bod = v => [p[v * k], p[v * k + 1], p[v * k + 2]];
    // vrcholy v koutech (vyduté hrany): tam klín před stěnu nepřesahuje, zakousl by se do sousední
    const vKoute = new Set();
    for (const i of vyb) for (const f of R.plochy[i].troj) for (let j = 0; j < 3; j++) {
      const v1 = t[f * 3 + j], v2 = t[f * 3 + (j + 1) % 3], g = R.hrany.get(v2 * R.nv + v1), o = g === undefined ? i : R.ktera[g];
      if (o === i) continue;
      const a = R.plochy[i].n, m = R.plochy[o].n, A = bod(v1), B = bod(v2);
      if ([0, 1, 2].reduce((x, c) => x + (a[(c + 1) % 3] * m[(c + 2) % 3] - a[(c + 2) % 3] * m[(c + 1) % 3]) * (B[c] - A[c]), 0) < 0) { vKoute.add(v1); vKoute.add(v2); }
    }
    for (const i of vyb) {
      const [nx, ny] = nh.get(i), z = z0[oblast.get(i)], pl = R.plochy[i];
      const d = b => tg * Math.max(0, u.stoji === 'vrsek' ? z - b[2] : b[2] - z);
      const klin = [];
      const dovnitr = b => { const q = d(b); return [b[0] - nx * q, b[1] - ny * q, b[2]]; };
      for (const f of pl.troj) {
        const b = [0, 1, 2].map(j => bod(t[f * 3 + j]));
        // nepatrný přesah do vzduchu před stěnou: líc klínu přesně ve stěně by se u pootočeného tělesa zaokrouhlením
        // schoval pod povrch a na stěně by zbyla fólie nulové tloušťky
        const pred = (x, q) => [x[0] + nx * q, x[1] + ny * q, x[2]], T = [0, 1, 2].map(c => (b[0][c] + b[1][c] + b[2][c]) / 3);
        pridej(b.concat(b.map(dovnitr), b.map((x, j) => pred(x, vKoute.has(t[f * 3 + j]) ? 0 : Math.min(PRESAH_LICE, d(x)))), [pred(T, Math.min(PRESAH_LICE, d(T)))]), klin);
        // kout (vydutá hrana) s další nakláněnou stěnou: doplnit pokos, jinak by v něm zůstal hranolek
        for (let j = 0; j < 3; j++) {
          const v1 = t[f * 3 + j], v2 = t[f * 3 + (j + 1) % 3], g = R.hrany.get(v2 * R.nv + v1);
          if (g === undefined) continue;
          const o = R.ktera[g];
          if (!vyb.has(o)) {
            // šikmá nebo pootočená sousední stěna, ve které leží bok klínu (přepona žebra): po odečtení by na ní zaokrouhlením
            // zbyla fólie nulové tloušťky – klín přesáhne o kousek do vzduchu před ní
            const m = R.plochy[o].n, a = bod(v1), b = bod(v2);
            const vypukla = [0, 1, 2].reduce((x, c) => x + (pl.n[(c + 1) % 3] * m[(c + 2) % 3] - pl.n[(c + 2) % 3] * m[(c + 1) % 3]) * (b[c] - a[c]), 0) > 0;
            if (vypukla && Math.abs(m[0] * nx + m[1] * ny) < 1e-3 && Math.max(...m.map(Math.abs)) < 1 - 1e-9) {
              // (s těžištěm trojúhelníku: přídavek se s klínem překrývá, ne jen dotýká bokem)
              const q = [a, b, dovnitr(a), dovnitr(b)];
              pridej(q.concat(q.map(x => x.map((v, c) => v + PRESAH_KLINU * m[c])), [pred(T, Math.min(PRESAH_LICE, d(T))), dovnitr(T)]), klin);
            }
            continue;
          }
          if (o <= i) continue;
          const [ox, oy] = nh.get(o), c = nx * ox + ny * oy;
          if (c > 1 - 1e-9 || c < -0.98) continue;
          const e = [p[v2 * k] - p[v1 * k], p[v2 * k + 1] - p[v1 * k + 1], p[v2 * k + 2] - p[v1 * k + 2]], n1 = pl.n, n2 = R.plochy[o].n;
          // (n1 × n2) · hrana: kladné = vypuklá hrana (klíny se samy překryjí), záporné = kout
          const kriz = (n1[1] * n2[2] - n1[2] * n2[1]) * e[0] + (n1[2] * n2[0] - n1[0] * n2[2]) * e[1] + (n1[0] * n2[1] - n1[1] * n2[0]) * e[2];
          if (kriz >= 0) continue;
          pridej([bod(v1), bod(v2)].flatMap(b => { const q = d(b), r = q / (1 + c); return [b, [b[0] - nx * q, b[1] - ny * q, b[2]], [b[0] - ox * q, b[1] - oy * q, b[2]], [b[0] - (nx + ox) * r, b[1] - (ny + oy) * r, b[2]]]; }), kusy);
        }
      }
      // klín celé stěny jako jedno těleso: úhlopříčky trojúhelníků by jinak nechaly na hranách zbytečné vrcholy
      if (klin.length) kusy.push(klin.length === 1 ? klin[0] : s(s(w.Manifold.union(klin)).asOriginal()));
    }
    if (!kusy.length) return null;
    return s(w.Manifold.union(kusy));
  }

  // ------------------------------------------------------------ výplň
  /** Znaménková vzdálenost od povrchu na mřížce (uvnitř kladná, oříznutá na pas): f(x, y, z). bezZnamenka = jen velikost
      (povrch nemusí být uzavřený, mimo pas vrací pas). */
  function vzdalenostniPole(p, k, t, min, max, krok, pas, bezZnamenka = false) {
    const o = min.map(x => x - 2 * krok), n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / krok) + 5), nx = n[0], ny = n[1], nz = n[2];
    const D = new Float32Array(nx * ny * nz).fill(pas * pas), nt = t.length / 3;
    for (let f = 0; f < nt; f++) {
      const a = t[f * 3] * k, b = t[f * 3 + 1] * k, c = t[f * 3 + 2] * k, r0 = [], r1 = [];
      for (let i = 0; i < 3; i++) {
        r0.push(Math.max(0, Math.ceil((Math.min(p[a + i], p[b + i], p[c + i]) - pas - o[i]) / krok)));
        r1.push(Math.min(n[i] - 1, Math.floor((Math.max(p[a + i], p[b + i], p[c + i]) + pas - o[i]) / krok)));
      }
      // rovina trojúhelníku: uzly dál než pas přeskočit bez výpočtu
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      let mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx;
      const l = Math.hypot(mx, my, mz) || 1; mx /= l; my /= l; mz /= l;
      for (let kz = r0[2]; kz <= r1[2]; kz++) for (let j = r0[1]; j <= r1[1]; j++) {
        const y = o[1] + j * krok, z = o[2] + kz * krok, zaklad = (y - p[a + 1]) * my + (z - p[a + 2]) * mz;
        for (let i = r0[0]; i <= r1[0]; i++) {
          const x = o[0] + i * krok;
          if (Math.abs((x - p[a]) * mx + zaklad) > pas) continue;
          const q = (kz * ny + j) * nx + i, d = vzd2(x, y, z, p, a, b, c);
          if (d < D[q]) D[q] = d;
        }
      }
    }
    if (bezZnamenka) for (let q = 0; q < D.length; q++) D[q] = Math.sqrt(D[q]);
    // uvnitř / venku: sloupce podél Z, mírně vychýlené, ať neprochází hranami
    else {
    const prusec = Array.from({ length: nx * ny }, () => null), ex = krok * 1.3e-3, ey = krok * 1.9e-3;
    for (let f = 0; f < nt; f++) {
      const a = t[f * 3] * k, b = t[f * 3 + 1] * k, c = t[f * 3 + 2] * k;
      const det = (p[b + 1] - p[c + 1]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 1] - p[c + 1]);
      if (det === 0) continue;
      const i0 = Math.max(0, Math.floor((Math.min(p[a], p[b], p[c]) - o[0]) / krok) - 1), i1 = Math.min(nx - 1, Math.ceil((Math.max(p[a], p[b], p[c]) - o[0]) / krok) + 1);
      const j0 = Math.max(0, Math.floor((Math.min(p[a + 1], p[b + 1], p[c + 1]) - o[1]) / krok) - 1), j1 = Math.min(ny - 1, Math.ceil((Math.max(p[a + 1], p[b + 1], p[c + 1]) - o[1]) / krok) + 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = o[0] + i * krok + ex, y = o[1] + j * krok + ey;
        const l1 = ((p[b + 1] - p[c + 1]) * (x - p[c]) + (p[c] - p[b]) * (y - p[c + 1])) / det, l2 = ((p[c + 1] - p[a + 1]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 1])) / det;
        if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
        const q = j * nx + i;
        (prusec[q] || (prusec[q] = [])).push(l1 * p[a + 2] + l2 * p[b + 2] + (1 - l1 - l2) * p[c + 2]);
      }
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const h = prusec[j * nx + i];
      if (h) h.sort((a, b) => a - b);
      let q = 0, uvnitr = false;
      for (let kz = 0; kz < nz; kz++) {
        const z = o[2] + kz * krok;
        while (h && q < h.length && h[q] < z) { uvnitr = !uvnitr; q++; }
        const c = (kz * ny + j) * nx + i;
        D[c] = (uvnitr ? 1 : -1) * Math.sqrt(D[c]);
      }
    }
    }
    return (x, y, z) => {
      const a = (x - o[0]) / krok, b = (y - o[1]) / krok, c = (z - o[2]) / krok;
      if (a < 0 || b < 0 || c < 0 || a >= nx - 1 || b >= ny - 1 || c >= nz - 1) return bezZnamenka ? pas : -pas;
      const i = Math.floor(a), j = Math.floor(b), l = Math.floor(c), u = a - i, v = b - j, q = c - l, e = (l * ny + j) * nx + i, g = e + nx * ny;
      return (1 - q) * ((1 - v) * (D[e] * (1 - u) + D[e + 1] * u) + v * (D[e + nx] * (1 - u) + D[e + nx + 1] * u))
        + q * ((1 - v) * (D[g] * (1 - u) + D[g + 1] * u) + v * (D[g + nx] * (1 - u) + D[g + nx + 1] * u));
    };
  }

  M.vzdalenostniPole = vzdalenostniPole;
  M.vzdalenostTrojuhelniku2 = vzd2;

  const MAX_BUNEK = 1.6e6;
  /** Krok sítě gyroidu: stěna aspoň přes jednu buňku, vlna aspoň 9 bodů; null = pro takovou velikost příliš jemné. */
  M.krokGyroidu = function (u, rozmer) {
    const V = rozmer.reduce((a, x) => a * (x + 1), 1), chci = Math.min(u.bunka / 9, u.stena / 1.3), nej = Math.cbrt(V / MAX_BUNEK);
    return nej <= chci ? chci : nej <= Math.min(u.bunka / 6, u.stena) ? nej : null;
  };

  /** Bez oddělených tenounkých slupek (do ~10 µm), které zbydou tam, kde se plochy právě potkají. */
  function bezSlupek(w, m, s) {
    const casti = m.decompose();
    casti.forEach(s);
    const plne = casti.filter(c => c.volume() < 0 || c.volume() > 0.005 * c.surfaceArea());
    return plne.length === casti.length ? m : plne.length ? s(w.Manifold.compose(plne)) : s(m.subtract(m));
  }

  /** Plocha f = 0 v kvádru min–max. Knihovna Manifold 3.5.3 spadne (čte před začátkem pole a rozbije si paměť), když se její tabulka
      vrcholů naplní dřív, než se první vrchol posune na povrch – stačí rovná stěna na začátku mřížky v ose x. Před těleso se proto
      přidá malá kostka, na jejíž stěnách vrcholy vzniknou hned, a z výsledku se zase odřízne. */
  function plochaPole(w, s, f, min, max, krok) {
    const PRED = 9, a = min.map(x => x - krok), b = max.map(x => x + krok), stred = i => (min[i] + max[i]) / 2;
    a[0] -= PRED * krok;
    const sp = (b[0] - a[0]) / Math.max(1, Math.floor((b[0] - a[0]) / krok + 1) - 1);       // skutečná rozteč rovin v x
    const x1 = a[0] + 2 * sp - 0.1 * sp, x2 = a[0] + 5 * sp + 0.1 * sp, cx = (x1 + x2) / 2, px = (x2 - x1) / 2, cy = stred(1), cz = stred(2), pul = 1.6 * krok, za = x2 + 1.2 * sp;
    const kostka = q => Math.min(px - Math.abs(q[0] - cx), pul - Math.abs(q[1] - cy), pul - Math.abs(q[2] - cz));
    // (před tělesem se jeho pole neptáme: mimo své meze by nemuselo platit)
    const r = s(w.Manifold.levelSet(q => q[0] < za ? kostka(q) : f(q), { min: a, max: b }, krok));
    return s(r.trimByPlane([1, 0, 0], za));
  }
  M.plochaPole = plochaPole;
  function dutinaVyplne(w, m, s, u) {
    const { Manifold, CrossSection } = w, b = m.boundingBox(), roz = [0, 1, 2].map(i => b.max[i] - b.min[i]);
    if (2 * (u.plast + 0.2) >= Math.min(...roz.slice(0, 2)) || (u.otevrit === 'nic' && 2 * (u.plast + 0.2) >= roz[2])) throw new Error('plášť je na tohle těleso moc tlustý – uvnitř nic nezbude');
    // otevřená strana: těleso protažené o dva pláště přes ni, takže dutina povrch prorazí
    const nahoru = u.otevrit === 'nahore' || u.otevrit === 'oboje', dolu = u.otevrit === 'dole' || u.otevrit === 'oboje', o = 2 * u.plast + 1;
    let vnitrek = null;
    if (u.plast > 1e-6) {
      const kusy = [m];
      if (nahoru) for (let i = 1; i <= 2; i++) kusy.push(s(m.translate([0, 0, o * i / 2])));
      if (dolu) for (let i = 1; i <= 2; i++) kusy.push(s(m.translate([0, 0, -o * i / 2])));
      const telo = kusy.length > 1 ? s(Manifold.union(kusy)) : m, me = telo.getMesh(), bb = telo.boundingBox();
      const V = [0, 1, 2].reduce((a, i) => a * (bb.max[i] - bb.min[i]), 1), krok = Math.max(Math.min(0.5 * u.plast, Math.max(...roz) / 60), Math.cbrt(V / 1.2e6));
      const f = vzdalenostniPole(me.vertProperties, me.numProp, me.triVerts, bb.min, bb.max, krok, u.plast + 2.5 * krok);
      // krok bývá polovina pláště a mřížka začíná na povrchu tělesa: stěna dutiny by ležela přesně na uzlech, o znaménku by rozhodlo
      // zaokrouhlení a z tenké dutiny by zbyly stovky fólií (čištění se na nich zaseklo) – plášť je proto o setinky silnější
      const hladina = u.plast + 0.025 * krok;
      vnitrek = plochaPole(w, s, q => f(q[0], q[1], q[2]) - hladina, bb.min, bb.max, krok);
      if (vnitrek.isEmpty() || vnitrek.volume() < 1e-6) throw new Error('plášť je na tohle těleso moc tlustý – uvnitř nic nezbude');
    }
    const c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2), z0 = b.min[2] - 4 * u.plast - 3, z1 = b.max[2] + 4 * u.plast + 3;
    let prazdno;
    if (u.vzor === 'gyroid') {
      const krok = M.krokGyroidu(u, roz);
      if (!krok) throw new Error('gyroid s tak malou buňkou nebo tenkou stěnou je na tohle těleso moc jemný – zvětši buňku nebo stěnu, nebo zvol plástev');
      const g = 2 * PI / u.bunka, pul = u.stena / 2;
      prazdno = s(Manifold.levelSet(q => {
        const x = (q[0] - c[0]) * g, y = (q[1] - c[1]) * g, z = (q[2] - c[2]) * g, sx = Math.sin(x), cx = Math.cos(x), sy = Math.sin(y), cy = Math.cos(y), sz = Math.sin(z), cz = Math.cos(z);
        const h = sx * cy + sy * cz + sz * cx, a = cx * cy - sz * sx, d = cy * cz - sx * sy, e = cz * cx - sy * sz;
        // vzdálenost od plochy gyroidu ≈ |h| / |grad h| (stěna vychází všude stejně tlustá)
        return Math.abs(h) / (g * Math.max(0.35, Math.sqrt(a * a + d * d + e * e))) - pul;
      }, { min: b.min.map((x, i) => x - (i === 2 ? 2 * krok : krok)), max: b.max.map((x, i) => x + (i === 2 ? 2 * krok : krok)) }, krok));
    } else {
      // svislé kanálky: šestihrany s roztečí bunka (stěna = mezera mezi nimi), nebo čtverce; střed vzoru ve středu tělesa
      const obrysy = [], W = roz[0] / 2 + u.bunka, H = roz[1] / 2 + u.bunka, hex = u.vzor === 'plastev', r = (u.bunka - u.stena) / 2, R = r / Math.cos(PI / 6), dy = hex ? u.bunka * Math.sqrt(3) / 2 : u.bunka;
      if ((2 * W / u.bunka) * (2 * H / dy) > 40000) throw new Error('vzor by měl přes 40 000 buněk – zvětši je');
      for (let j = -Math.ceil(H / dy); j <= Math.ceil(H / dy); j++) for (let i = -Math.ceil(W / u.bunka) - 1; i <= Math.ceil(W / u.bunka) + 1; i++) {
        const x = c[0] + i * u.bunka + (hex && j % 2 ? u.bunka / 2 : 0), y = c[1] + j * dy;
        obrysy.push(hex ? Array.from({ length: 6 }, (_, q) => [x + R * Math.cos(PI / 6 + q * PI / 3), y + R * Math.sin(PI / 6 + q * PI / 3)]) : [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]);
      }
      // bez pláště a zavřené: kanálky by prošly skrz; plášť 0 znamená vzor až na povrch, tedy otevřené oboje
      prazdno = s(s(s(new CrossSection(obrysy)).extrude(z1 - z0)).translate([0, 0, z0]));
    }
    if (!vnitrek) return prazdno;
    const d = s(prazdno.intersect(vnitrek));
    return u.vzor === 'gyroid' ? d : bezSlupek(w, d, s);
  }

  /** Použije úpravu na Manifold m (zůstane volajícímu). Vrací {m: nový Manifold, ubrane: původní id ubrané části}. */
  /** Svařená síť manifoldu: {p, k, t}. */
  function svarena(m) {
    const mesh = m.getMesh();
    mesh.merge();
    const t = Uint32Array.from(mesh.triVerts);
    if (mesh.mergeFromVert && mesh.mergeFromVert.length) {
      const na = new Map();
      mesh.mergeFromVert.forEach((v, i) => na.set(v, mesh.mergeToVert[i]));
      const kam = v => { while (na.has(v)) v = na.get(v); return v; };
      for (let i = 0; i < t.length; i++) t[i] = kam(t[i]);
    }
    return { p: mesh.vertProperties, k: mesh.numProp, t };
  }
  /** Fólie nulové tloušťky (dvě plochy zády k sobě v téže rovině): {sv: svařená síť, plochy: Set, obsah}. */
  function najdiFolie(m) {
    const sv = svarena(m), { p, k, t } = sv, R = M.rovinnePlochySite(p, t, k), plochy = new Set(), nt = t.length / 3;
    // (jen materiál mezi plochami; úzká štěrbina má plochy v opačném pořadí)
    const lezi = (x, y) => { const d = [0, 1, 2].reduce((a, c) => a + x.n[c] * (y.stred[c] - x.stred[c]), 0); return d > -2e-3 && d < 1e-5; };
    for (let f = 0; f < nt; f++) for (let j = 0; j < 3; j++) {
      const g = R.hrany.get(t[f * 3 + (j + 1) % 3] * R.nv + t[f * 3 + j]);
      if (g === undefined || g < f) continue;
      const x = R.plochy[R.ktera[f]], y = R.plochy[R.ktera[g]];
      if (x === y || x.obsah < 1e-4 || y.obsah < 1e-4) continue;
      // lícová strana fólie může plynule přecházet ve skutečnou stěnu – brát menší z obou ploch
      if (x.n[0] * y.n[0] + x.n[1] * y.n[1] + x.n[2] * y.n[2] < -0.9999 && lezi(x, y)) plochy.add(x.obsah < y.obsah ? x : y);
    }
    let obsah = 0;
    for (const x of plochy) obsah += x.obsah;
    return { sv, plochy, obsah };
  }
  /** Odřízne fólie nulové tloušťky, které po odečtení klínů zbyly zaokrouhlením. Vrací m, nebo nový Manifold. */
  function bezFolii(w, m, s) {
    let F = najdiFolie(m), minule = Infinity;
    for (let krok = 0; krok < 6 && F.plochy.size; krok++) {
      // když střípků přibývá, další kolo už nepomůže a sjednocení stovek splývajících hranolků by trvalo minuty
      const stripku = [...F.plochy].reduce((a, x) => a + x.troj.length, 0);
      if (stripku > 200 && stripku > 1.5 * minule) break;
      minule = stripku;
      const { p, k, t } = F.sv;
      let lepsi = null;
      // napřed přesně v obrysu fólie; zůstane-li po obvodu její lem, tak o kousek přes okraj. Platí jen to, co fólií ubralo.
      for (const pres of [0, 2e-3]) {
        const kusy = [];
        for (const pl of F.plochy) for (const f of pl.troj) {
          const b = [0, 1, 2].map(j => [0, 1, 2].map(c => p[t[f * 3 + j] * k + c])), T = [0, 1, 2].map(c => (b[0][c] + b[1][c] + b[2][c]) / 3);
          const vic = b.map(x => { const d = x.map((v, c) => v - T[c]), l = Math.hypot(...d) || 1; return x.map((v, c) => v + pres * d[c] / l); });
          kusy.push(s(w.Manifold.hull([5e-4, -5e-4].flatMap(q => vic.map(x => x.map((v, c) => v + q * pl.n[c]))))));
        }
        const m2 = s(m.subtract(s(s(w.Manifold.union(kusy)).asOriginal()))), F2 = najdiFolie(m2);
        if (F2.obsah < F.obsah - 1e-9 && (!lepsi || F2.obsah < lepsi.F.obsah)) lepsi = { m: m2, F: F2 };
        if (lepsi && !lepsi.F.plochy.size) break;
      }
      if (!lepsi) break;
      s(m); m = lepsi.m; F = lepsi.F;
    }
    return m;
  }

  // ------------------------------------------------------------ skořepina a odsazení na síti (záloha přesného jádra)
  /** Rovnice rovin stěn kolem každého vrcholu svařené sítě: pole [čísla ploch] podle vrcholu (jen skutečné plochy). */
  function plochyVrcholu(p, t, k, R) {
    const v = Array.from({ length: p.length / k }, () => []);
    for (let f = 0; f < t.length / 3; f++) { const i = R.ktera[f]; if (R.plochy[i].obsah < 1e-9) continue; for (let j = 0; j < 3; j++) { const a = v[t[f * 3 + j]]; if (!a.includes(i)) a.push(i); } }
    return v;
  }
  /** Posun d s n_i · d = h pro všechny roviny kolem vrcholu (nejkratší, metodou nejmenších čtverců); null = nesedí. */
  function posunVrcholu(normaly, h) {
    if (!normaly.length) return [0, 0, 0];
    const A = [[1e-10, 0, 0, 0], [0, 1e-10, 0, 0], [0, 0, 1e-10, 0]];
    for (const n of normaly) for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += n[i] * n[j]; A[i][3] += n[i] * h; }
    for (let i = 0; i < 3; i++) {
      let q = i;
      for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[q][i])) q = r;
      [A[i], A[q]] = [A[q], A[i]];
      for (let r = 0; r < 3; r++) if (r !== i) { const c = A[r][i] / A[i][i]; for (let j = i; j < 4; j++) A[r][j] -= c * A[i][j]; }
    }
    const d = [0, 1, 2].map(i => A[i][3] / A[i][i]), mez = Math.max(0.005, 0.015 * Math.abs(h));
    if (!d.every(isFinite) || Math.hypot(...d) > 4 * Math.abs(h)) return null;
    return normaly.every(n => Math.abs(n[0] * d[0] + n[1] * d[1] + n[2] * d[2] - h) <= mez) ? d : null;
  }
  /** Stěny posunuté o h (kladné ven) se stejnou stavbou sítě – ostré rohy zůstanou ostré. null = tvar by se protnul
      nebo přetočil (tenká stěna, malé zaoblení uvnitř velkého odsazení) a musí se počítat jinak. */
  function posunSten(w, s, S, R, vp, h) {
    const { p, k, t } = S, nv = p.length / k, q = new Float32Array(nv * 3), nt = t.length / 3;
    if (nt * nt > 6e7) return null;
    for (let i = 0; i < nv; i++) {
      const d = posunVrcholu(vp[i].map(j => R.plochy[j].n), h);
      if (!d) return null;
      for (let c = 0; c < 3; c++) q[i * 3 + c] = p[i * k + c] + d[c];
    }
    const vzorky = [];
    for (let f = 0; f < nt; f++) {
      const [a, b, c] = [0, 1, 2].map(j => t[f * 3 + j]), A = [0, 1, 2].map(x => q[a * 3 + x]), B = [0, 1, 2].map(x => q[b * 3 + x]), C = [0, 1, 2].map(x => q[c * 3 + x]), n = R.plochy[R.ktera[f]].n;
      const m = [0, 1, 2].map(x => (B[(x + 1) % 3] - A[(x + 1) % 3]) * (C[(x + 2) % 3] - A[(x + 2) % 3]) - (B[(x + 2) % 3] - A[(x + 2) % 3]) * (C[(x + 1) % 3] - A[(x + 1) % 3]));
      const l = Math.hypot(...m);
      if (l > 1e-7 && m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0.5 * l) return null;
      vzorky.push(A, [0, 1, 2].map(x => (A[x] + B[x] + C[x]) / 3), [0, 1, 2].map(x => (A[x] + B[x]) / 2));
    }
    // každý bod nové stěny musí být od původního povrchu aspoň h daleko, jinak se stěny kříží
    const min2 = (Math.abs(h) - Math.max(0.006, 0.02 * Math.abs(h))) ** 2;
    for (const v of vzorky) for (let f = 0; f < nt; f++) {
      const a = t[f * 3] * k, n = R.plochy[R.ktera[f]].n;
      const d = (v[0] - p[a]) * n[0] + (v[1] - p[a + 1]) * n[1] + (v[2] - p[a + 2]) * n[2];
      if (d * d < min2 && vzd2(v[0], v[1], v[2], p, a, t[f * 3 + 1] * k, t[f * 3 + 2] * k) < min2) return null;
    }
    let m;
    try { m = s(new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: q, triVerts: t }))); } catch (e) { return null; }
    return m.volume() > 1e-9 ? m : null;
  }
  /** Totéž obecně: kolem každého trojúhelníku obal jeho posunutých poloh; ty se k tělesu přidají nebo odeberou. */
  function obalemSten(w, m, s, S, R, vp, h) {
    const { p, k, t } = S, nt = t.length / 3;
    if (nt > 600) return null;          // (víc by trvalo desítky sekund)
    const kusy = [], e = 0.002, zn = Math.sign(h);
    for (let f = 0; f < nt; f++) {
      const V = [0, 1, 2].map(j => [0, 1, 2].map(c => p[t[f * 3 + j] * k + c])), T = [0, 1, 2].map(c => (V[0][c] + V[1][c] + V[2][c]) / 3), n = R.plochy[R.ktera[f]].n, body = [];
      V.forEach((v, j) => {
        const l = Math.hypot(...[0, 1, 2].map(c => v[c] - T[c])) || 1;
        // (sousední kusy se uprostřed hloubky překrývají, na původním povrchu přesahují na druhou stranu)
        body.push(v.map((x, c) => x + h / 2 * n[c] + e * (x - T[c]) / l), v.map((x, c) => x - zn * e * n[c]));
        for (const i of vp[t[f * 3 + j]]) { const q = R.plochy[i].n; body.push(v.map((x, c) => x + h * q[c])); }
      });
      const o = s(w.Manifold.hull(body));
      if (!o.isEmpty()) kusy.push(o);
    }
    const vse = s(w.Manifold.union(kusy));
    return s(h > 0 ? w.Manifold.union([m, vse]) : m.subtract(vse));
  }
  /** Totéž ze vzdálenostního pole (složité sítě); hrany zkosené nejvýš o krok mřížky. */
  function polemSten(w, m, s, S, h) {
    const b = m.boundingBox(), o = Math.max(0, h), min = b.min.map(x => x - o), max = b.max.map(x => x + o), roz = max.map((x, i) => x - min[i]);
    const krok = Math.max(Math.min(0.5 * Math.abs(h), Math.max(...roz) / 100), Math.cbrt(roz[0] * roz[1] * roz[2] / 1.5e6)), f = vzdalenostniPole(S.p, S.k, S.t, min, max, krok, Math.abs(h) + 2.5 * krok);
    return plochaPole(w, s, q => f(q[0], q[1], q[2]) + h, min, max, krok);
  }
  function odsazene(w, m, s, h) {
    const S = svarena(m), R = M.rovinnePlochySite(S.p, S.t, S.k), vp = plochyVrcholu(S.p, S.t, S.k, R);
    const r = posunSten(w, s, S, R, vp, h) || obalemSten(w, m, s, S, R, vp, h) || polemSten(w, m, s, S, h);
    const z = s(r.simplify(5e-4));
    if (h > 0) return z;
    return bezSlupek(w, z, s);         // kde se posunuté stěny právě potkají (těleso tenké přesně dva posuny)
  }
  /** Zaoblení / sražení rovných hran mezi rovinnými ploškami na síti: podél každé hrany klín (u zaoblení s mnohoúhelníkovým
      obloukem), vypouklá hrana se odečte, vydutá přidá; v rohu, kde se potkají dvě upravované hrany, klíny seřízne rovina
      pokosu. hrany = [{konce, hodnota}] v mm (už s měřítkem). */
  const KROK_OBLOUKU = 7.5 * PI / 180;
  function hranyNaSiti(w, m, s, op, hrany) {
    const { p, k, t } = svarena(m), R = M.rovinnePlochySite(p, t, k, 0.05), V = i => new THREE.Vector3(p[i * k], p[i * k + 1], p[i * k + 2]), nv = p.length / k;
    const selhalo = new Error(op === 'srazeni' ? 'sražení hran se nepodařilo (zkus menší vzdálenost nebo méně hran)' : 'zaoblení hran se nepodařilo (zkus menší poloměr nebo méně hran)');
    const poz = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let x = 0; x < 3; x++) poz[i * 3 + x] = p[i * k + x];
    const uvnitr = M.indexBodVSiti({ poz, idx: t }), jeV = q => uvnitr([q.x, q.y, q.z]);
    // hrany sítě mezi dvěma různými ploškami
    const zlomy = [];
    for (const [kl, f] of R.hrany) { const a = Math.floor(kl / nv), b = kl - a * nv, g = R.hrany.get(b * nv + a); if (a < b && g !== undefined && R.ktera[f] !== R.ktera[g]) zlomy.push({ A: V(a), B: V(b), f, g }); }
    const normala = f => { const [a, b, c] = [V(t[f * 3]), V(t[f * 3 + 1]), V(t[f * 3 + 2])]; return b.sub(a).cross(c.sub(a)).normalize(); };
    const popis = hrany.map(h => {
      const A = new THREE.Vector3(...h.konce[0]), B = new THREE.Vector3(...h.konce[1]), L = A.distanceTo(B);
      if (L < 1e-6) throw selhalo;
      const smer = B.clone().sub(A).divideScalar(L), naUsecce = q => { const d = q.clone().sub(A), x = d.dot(smer); return x > -0.02 && x < L + 0.02 && d.addScaledVector(smer, -x).length() < 0.02; };
      let nej = null, delka = 0;
      for (const z of zlomy) if (naUsecce(z.A) && naUsecce(z.B)) { const l = z.A.distanceTo(z.B); delka += l; if (!nej || l > nej.l) nej = { l, z }; }
      if (!nej || delka < 0.9 * L) throw selhalo;
      const strana = f => {
        const n = normala(f), v = new THREE.Vector3().crossVectors(n, smer).normalize(), tr = [0, 1, 2].map(i => V(t[f * 3 + i])), S = tr[0].clone().add(tr[1]).add(tr[2]).divideScalar(3);
        if (v.dot(S.sub(A)) < 0) v.negate();
        return { n, v };
      };
      const [x, y] = [strana(nej.z.f), strana(nej.z.g)], theta = Math.acos(M.omez(x.v.dot(y.v), -1, 1)), vypukla = x.n.dot(y.v) < 0, r = h.hodnota;
      if (theta < 0.05 || theta > PI - 15 * PI / 180) throw selhalo;
      const d = op === 'srazeni' ? r : r / Math.tan(theta / 2);
      // (u vyduté hrany musí výplň taky končit na stěně: v ostrém zářezu u zakřivené stěny by jinak trčela ven z tělesa)
      for (const c of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const { n, v } of [x, y])
        if (!jeV(A.clone().lerp(B, c).addScaledVector(v, d * 0.999).addScaledVector(n, -Math.max(1e-3, d * 0.01))))
          throw new Error(`${op === 'srazeni' ? 'sražení' : 'poloměr'} ${M.mm(r, 2)} mm je větší, než je plocha u vybrané hrany široká (třeba stěna skořepiny) – zkus menší ${op === 'srazeni' ? 'vzdálenost' : 'poloměr'}`);
      return { A, B, L, smer, x, y, theta, vypukla, r, d };
    });
    const ubrat = [], pridat = [];
    let mez = 1e-3;
    popis.forEach((h, i) => {
      const { A, B, L, smer, x, y, theta, vypukla, r, d } = h, dosah = 4 * d + 2 * r + 1;
      const presah = (P, zn) => {
        if (!vypukla) return 0;
        const krok = Math.max(d / 3, 0.05), vz = [[0.02, 0.02], [0.9, 0.05], [0.05, 0.9], [0.33, 0.33], [0.6, 0.2], [0.2, 0.6]];
        for (let e = krok; e <= dosah; e += krok) {
          const Q = P.clone().addScaledVector(smer, zn * e), c = vz.filter(([a, b]) => jeV(Q.clone().addScaledVector(x.v, a * d).addScaledVector(y.v, b * d))).length;
          if (c === vz.length) return Math.max(0, e - krok);
          if (!c) return e + 0.05;
        }
        return dosah;
      };
      const konce = [[A, -1], [B, 1]].map(([P, zn]) => {
        const ven = smer.clone().multiplyScalar(zn);
        let nej = null;
        // navazující upravovaná hrana: přímky se potkají v rohu (nebo kousek za koncem)
        popis.forEach((o, j) => {
          if (j === i || o.vypukla !== vypukla) return;
          const w0 = P.clone().sub(o.A), b = ven.dot(o.smer), den = 1 - b * b;
          if (den < 1e-6) return;
          const s1 = (b * o.smer.dot(w0) - ven.dot(w0)) / den, s2 = (o.smer.dot(w0) - b * ven.dot(w0)) / den, Q = P.clone().addScaledVector(ven, s1);
          if (Q.distanceTo(o.A.clone().addScaledVector(o.smer, s2)) > 1e-3 || s1 < -1e-3 || s1 > dosah || (nej && s1 >= nej.s1)) return;
          if (Math.max(-s2, s2 - o.L) > dosah || (s2 > 1e-3 && s2 < o.L - 1e-3)) return;
          nej = { s1, Q, cizi: (s2 < o.L / 2 ? o.B : o.A).clone().sub(Q).normalize() };
        });
        if (!nej) return { e: presah(P, zn) };
        const n = ven.clone().negate().sub(nej.cizi);
        return n.length() < 1e-6 ? { e: presah(P, zn) } : { e: vypukla ? Math.max(presah(P, zn), nej.s1 + 2 * d + 0.05) : nej.s1 + 2 * d + 0.05, rez: { n: n.normalize(), Q: nej.Q } };
      });
      // průřez v osách (x.v, kolmo): klín s mírným přesahem ven (dovnitř u vyduté), ať řeže čistě
      const e2 = y.v.clone().addScaledVector(x.v, -y.v.dot(x.v)).normalize(), do2 = v => [v.dot(x.v), v.dot(e2)], z = (vypukla ? 1 : -1) * Math.min(0.02, 0.1 * d);
      const P1 = x.v.clone().multiplyScalar(d), P2 = y.v.clone().multiplyScalar(d), body = [P1.clone().addScaledVector(x.n, z), P1];
      if (op !== 'srazeni') {
        const C = x.v.clone().add(y.v).normalize().multiplyScalar(r / Math.sin(theta / 2)), a = P1.clone().sub(C), b = P2.clone().sub(C), uhel = PI - theta, N = Math.max(2, Math.ceil(uhel / KROK_OBLOUKU));
        for (let q = 1; q < N; q++) body.push(C.clone().addScaledVector(a, Math.sin(uhel * (1 - q / N)) / Math.sin(uhel)).addScaledVector(b, Math.sin(uhel * q / N) / Math.sin(uhel)));
      }
      body.push(P2, P2.clone().addScaledVector(y.n, z), x.n.clone().add(y.n).multiplyScalar(z / (1 + x.n.dot(y.n))));
      let obrys = body.map(do2);
      if (obrys.reduce((c, q, j) => { const o = obrys[(j + 1) % obrys.length]; return c + q[0] * o[1] - q[1] * o[0]; }, 0) < 0) obrys = obrys.reverse();
      const osa = new THREE.Vector3().crossVectors(x.v, e2), O = osa.dot(smer) > 0 ? A.clone().addScaledVector(smer, -konce[0].e) : B.clone().addScaledVector(smer, konce[1].e);
      let klin = s(s(s(new w.CrossSection([obrys], 'NonZero')).extrude(L + konce[0].e + konce[1].e)).transform([...x.v.toArray(), 0, ...e2.toArray(), 0, ...osa.toArray(), 0, ...O.toArray(), 1]));
      for (const c of konce) if (c.rez) klin = s(klin.trimByPlane(c.rez.n.toArray(), c.rez.n.dot(c.rez.Q)));
      (vypukla ? ubrat : pridat).push(klin);
      mez += 3 * klin.volume() + 2 * r * r * r;
    });
    let out = m;
    if (ubrat.length) out = s(out.subtract(ubrat.length > 1 ? s(w.Manifold.union(ubrat)) : ubrat[0]));
    if (pridat.length) out = s(w.Manifold.union([out, ...pridat]));
    const dV = out.volume() - m.volume(), kusu = x => { const c = x.decompose(); c.forEach(s); return c.length; };
    if (out.isEmpty() || Math.abs(dV) > mez || (!pridat.length && dV >= 0) || (!ubrat.length && dV <= 0)) throw selhalo;
    if (kusu(out) !== kusu(m)) {
      // v rohu tří hran může odpadnout drobek ze zaokrouhlení; skutečné rozpadnutí tělesa je chyba
      const c = out.decompose(), velke = c.filter(x => Math.abs(x.volume()) > 1e-6 * m.volume()); c.forEach(s);
      if (velke.length !== kusu(m)) throw selhalo;
      out = velke.length > 1 ? s(w.Manifold.compose(velke)) : velke[0];
    }
    // sražení přes celou šířku stěny může nechat fólii nulové tloušťky (dočištění jinak vrcholy o zlomek mikrometru posouvá,
    // proto jen když je co čistit)
    if (najdiFolie(out).plochy.size) {
      const sp = x => { const v = svarena(x), q = new Float32Array(v.p.length / v.k * 3); for (let i = 0; i < q.length; i++) q[i] = v.p[Math.floor(i / 3) * v.k + i % 3]; return M.samopruniky(M.svarSit(q, v.t, 1e-4), 1); };
      const c = bezFolii(w, out, s);
      if (c !== out && !sp(c)) out = c;       // tříska v pokosu se tváří jako fólie: její „dočištění“ by síť jen zkřížilo
    }
    // v pokosech zůstanou dvojice vrcholů setinu mikrometru od sebe a mezi nimi třísky: svařit (jen když síť zůstane těsná)
    for (const tol of [1e-4, 3e-5]) {
      const v = svarena(out), q = new Float32Array(v.p.length / v.k * 3); for (let i = 0; i < q.length; i++) q[i] = v.p[Math.floor(i / 3) * v.k + i % 3];
      const c = M.svarSit(q, v.t, tol);
      if (!M.zkontrolujSit(c).vodotesna) continue;
      const n = s(new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: Float32Array.from(c.poz), triVerts: Uint32Array.from(c.idx) })));
      if (n.status() === 'NoError' && Math.abs(n.volume() - out.volume()) < 1e-5 * out.volume()) return n;
    }
    return out;
  }
  /** Má smysl úpravu, na které přesné jádro skončilo chybou e, zkusit na síti? */
  M.lzeNaSiti = function (o, e) {
    const z = e && e.message || '';
    if (!o || /nenašla|tenčí než|dodána/.test(z)) return false;
    if (o.operace === 'skorepina' || o.operace === 'odsazeni') return true;
    // hrany: jen rovné, s jednou velikostí, a jen když si jádro neporadilo (ne když je poloměr větší než plocha)
    return (o.operace === 'zaobleni' || o.operace === 'srazeni') && /nepodařilo|příliš složit|nezvládlo/.test(z) && (o.hrany || []).length > 0 && o.hrany.every(h => h.konce && h.hodnota2 == null);
  };
  /** Skořepina nebo odsazení stěn na síti tělesa v přirozených souřadnicích (f = jeho měřítko; tloušťka je skutečná).
      Vrací {poz, idx, objem}. Používá se, jen když úpravu nezvládne přesné jádro. */
  M.upravaNaSiti = function (w, sit, o, f = [1, 1, 1]) {
    const s = sklad(), h = o.hodnota;
    try {
      const poz = new Float32Array(sit.poz.length);
      for (let i = 0; i < poz.length; i++) poz[i] = sit.poz[i] * f[i % 3];
      const sv = M.svarSit(poz, sit.idx, 1e-5);
      const m = s(new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: Float32Array.from(sv.poz), triVerts: Uint32Array.from(sv.idx) }))), V0 = m.volume();
      let out;
      if (o.operace === 'zaobleni' || o.operace === 'srazeni') {
        out = hranyNaSiti(w, m, s, o.operace, o.hrany.map(q => ({ hodnota: q.hodnota > 0 ? q.hodnota : h, konce: q.konce.map(b => b.map((x, i) => x * f[i])) })));
      } else if (o.operace === 'odsazeni') {
        out = odsazene(w, m, s, h);
        if (out.isEmpty() || out.volume() < 1e-6) throw new Error('zmenšení se nepodařilo – těleso je tenčí než dvojnásobek odsazení');
        if (h > 0 ? out.volume() <= V0 : out.volume() >= V0) throw new Error('odsazení se nepodařilo – zkus menší hodnotu');
      } else {
        const casti = m.decompose();
        casti.forEach(s);
        // oddělené kusy: vyhloubí se jen ty s vybranou plochou (dutina je při rozdělení samostatný „kus“ se záporným objemem)
        const kusy = casti.length > 1 && casti.every(c => c.volume() > 0) ? casti : [m], otevrit = o.plochy || [], vyb = kusy.map(() => []);
        const site = otevrit.length ? kusy.map(c => { const S = svarena(c); return { S, R: M.rovinnePlochySite(S.p, S.t, S.k) }; }) : [];
        for (const h0 of otevrit) {
          const n0 = h0.normala.map((x, i) => x / f[i]), l = Math.hypot(...n0) || 1, st = h0.stred.map((x, i) => x * f[i]);
          let nej = null, d0 = Infinity;
          site.forEach(({ S: { p, k, t }, R }, i) => R.plochy.forEach(q => {
            if ((q.n[0] * n0[0] + q.n[1] * n0[1] + q.n[2] * n0[2]) / l < 0.995 || q.obsah < 1e-4) return;
            let d = Infinity;
            for (const g of q.troj) d = Math.min(d, vzd2(st[0], st[1], st[2], p, t[g * 3] * k, t[g * 3 + 1] * k, t[g * 3 + 2] * k));
            if (d < d0 - 1e-9) { d0 = d; nej = { kde: i, n: q.n, d: q.n[0] * p[t[q.troj[0] * 3] * k] + q.n[1] * p[t[q.troj[0] * 3] * k + 1] + q.n[2] * p[t[q.troj[0] * 3] * k + 2] }; }
          }));
          if (!nej) throw new Error('vybraná plocha se v tělese nenašla');
          vyb[nej.kde].push(nej);
        }
        const hotove = kusy.map((c, i) => {
          if (otevrit.length && !vyb[i].length) return c;
          const dutina = odsazene(w, c, s, -h);
          if (dutina.isEmpty() || dutina.volume() < 1e-6) throw new Error('stěna je na tohle těleso moc tlustá – uvnitř nic nezbude');
          const pryc = [dutina];
          if (vyb[i].length) {
            const { p, k, t } = svarena(dutina), R = M.rovinnePlochySite(p, t, k), b = c.boundingBox(), L = Math.hypot(...b.max.map((x, j) => x - b.min[j]));
            for (const q of vyb[i]) {
              // strop dutiny pod otevřenou plochou se vytáhne ven – přesně v obrysu dutiny
              const n = q.n, u0 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], kr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
              let u = kr(u0, n); const lu = Math.hypot(...u); u = u.map(x => x / lu);
              const v = kr(n, u), obrysy = [];
              for (const pl of R.plochy) if (pl.n[0] * n[0] + pl.n[1] * n[1] + pl.n[2] * n[2] > 0.999) for (const g of pl.troj) {
                const B = [0, 1, 2].map(j => [0, 1, 2].map(x => p[t[g * 3 + j] * k + x]));
                if (B.some(x => Math.abs(x[0] * n[0] + x[1] * n[1] + x[2] * n[2] - (q.d - h)) > 0.02 + 0.02 * h)) continue;
                obrysy.push(B.map(x => [x[0] * u[0] + x[1] * u[1] + x[2] * u[2], x[0] * v[0] + x[1] * v[1] + x[2] * v[2]]));
              }
              const rez = obrysy.length ? s(new w.CrossSection(obrysy, 'NonZero')) : null;
              if (!rez || rez.area() < 1e-4) throw new Error('vybraná plocha je na otevření moc malá – zkus tenčí stěnu');
              const z = Math.max(0.01, Math.min(0.05, 0.05 * h));
              pryc.push(s(s(rez.extrude(h + z + Math.min(1, 0.02 * L))).transform([...u, 0, ...v, 0, ...n, 0, ...n.map(x => x * (q.d - h - z)), 1])));
            }
          }
          return s(c.subtract(pryc.length > 1 ? s(w.Manifold.union(pryc)) : dutina));
        });
        out = hotove.length > 1 ? s(w.Manifold.compose(hotove)) : hotove[0];
        if (out.isEmpty() || out.volume() < 1e-6 || out.volume() >= V0 * (1 - 1e-9)) throw new Error('skořepina se nepodařila (zkus tenčí stěnu)');
      }
      if (o.operace === 'skorepina' || o.operace === 'odsazeni') out = bezFolii(w, out, s);
      const mesh = out.getMesh(), np = mesh.numProp, q = new Float32Array(mesh.vertProperties.length / np * 3);
      for (let i = 0; i < q.length; i++) q[i] = mesh.vertProperties[Math.floor(i / 3) * np + i % 3] / f[i % 3];
      return { poz: q, idx: new Uint32Array(mesh.triVerts), objem: out.volume() / Math.abs(f[0] * f[1] * f[2]) };
    } finally { s.konec(null); }
  };

  /** Manifold m bez fólií nulové tloušťky (původní se uvolní, když je potřeba nový). */
  M.bezFolii = function (w, m) { const s = sklad(); let out = m; try { out = bezFolii(w, m, s); return out; } finally { s.konec(out); } };

  M.pouzijSitUpravu = function (w, m, u) {
    const s = sklad();
    let out = null;
    try {
      if (u.typ === 'tvar') {
        const r = M.odlehciTvar(w, m, s, u, svarena(m), M.prubehTvaru || null);
        out = r.m;
        return { m: out, ubrane: r.ubrane, odhad: r.odhad };
      }
      const pryc = u.typ === 'ukos' ? klinyUkosu(w, m, s, u) : dutinaVyplne(w, m, s, u);
      if (!pryc) { out = m.translate([0, 0, 0]); return { m: out, ubrane: -1 }; }
      const p = s(pryc.asOriginal());
      out = m.subtract(p);
      if (out.isEmpty() || out.volume() < 1e-6) { s(out); out = null; throw new Error(u.typ === 'ukos' ? 'úkos by těleso celé ubral – zmenši úhel' : 'z tělesa by nic nezbylo – zmenši buňku nebo přidej plášť'); }
      if (u.typ === 'ukos' || u.vzor !== 'gyroid') out = bezFolii(w, out, s);
      if (u.typ === 'ukos') {
        // třísky s nulovým objemem po seříznutí stěn (rozbily by další úpravu – odlehčení by nevzniklo)
        const c = out.decompose(), V = out.volume(), plne = c.filter(x => Math.abs(x.volume()) > 1e-9 * V); c.forEach(s);
        if (plne.length < c.length) { s(out); out = w.Manifold.compose(plne); }
      }
      if (u.typ === 'vypln') {
        // volné úlomky vzoru, které se ničeho nedotýkají (hlavně bez pláště), pryč
        const casti = out.decompose(), mez = 2 * u.bunka * u.stena * u.stena;
        if (casti.length > 1) {
          // (záporný objem = uzavřená dutina, ta k tělesu patří)
          const velke = casti.filter(c => c.volume() > mez || c.volume() < 0);
          if (velke.length && velke.length < casti.length) { s(out); out = velke.length === 1 ? velke[0].translate([0, 0, 0]) : w.Manifold.compose(velke); }
        }
        casti.forEach(s);
      }
      return { m: out, ubrane: p.originalID() };
    } finally { s.konec(out); }
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
