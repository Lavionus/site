/* ============================================================
   Dřevěné mlýnské převody – stolice: rám s ložisky, čepy hřídelů a klika (jen čísla, bez DOM, běží i v node).
   rozvrh(p, o, D) → o.st; D(x) zaokrouhlí na dílenský rozměr. Volá ho jádro (odvozene), z výsledku kreslí stavba.js i listy.js.

   Soustava rámu = místní soustava kola bez otáčení: a vodorovně, b nahoru, ζ podél osy kola k pastorku; osa kola je v b = 0.
   Rám tvoří dva až tři stojany (dvojice sloupků v rovině kolmé na osu kola) na dvou podélných prazích.

   Trám = {id, nazev, L, b, h, cepy: [kvádr], rezy: [kvádr], diry: [{osa, c, r, od, do}], mista: [{m, posun}], pozn}
   v místních osách x = délka (0 = osazení), y = šířka b, z = výška h; kvádr = [x0, x1, y0, y1, z0, z1].
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', PI = Math.PI, S2 = Math.SQRT1_2;
  const mat = (x, y, z, o) => [...x, 0, ...y, 0, ...z, 0, ...o, 1];

  /** Poloměr čepu hřídele: železný čep u hranatého, u kulatého celý hřídel. */
  const rCepu = (h, k = 0.13) => (h.tvar === 'kulaty' ? h.d / 2 : k * h.d);
  /** Ložisko vodorovného hřídele: kulatý běží v díře příčníku, čep v půleném špalku na příčníku. */
  function lozisko(r, kul, t, D) {
    if (kul) { const hb = D(Math.max(1.2 * t, 2 * r + 0.8 * t)); return { r, dira: true, hb, osaNadSpodkem: hb / 2, nad: hb / 2, sirka: 2 * r + 0.6 * t }; }
    const hb = D(1.2 * t), hs = D(r + 0.5 * t), hv = D(r + 0.35 * t);
    return { r, dira: false, hb, hs, hv, osaNadSpodkem: hb + hs, nad: hv, sirka: D(2 * r + 1.4 * t) };
  }
  /** Vejde se mezi hřídel kola a cévník přední ložisko i patní příčník? */
  function predni(p, o, D) {
    const t = p.ulozeni.tram, l = lozisko(rCepu(p.h2), p.h2.tvar === 'kulaty', t, D);
    return o.dolePast - (l.nad + D(1.2 * t) + 2 * o.vz + 0.1 * o.p) > 0;
  }
  /** Největší trám, který projde mezi špičkami palců a osou svislého pastorku. */
  const maxTram = o => (o.celni ? Infinity : 2 * (o.R1 - o.ha - o.vz));

  function rozvrh(p, o, D) {
    const u = p.ulozeni, P = o.p, t = u.tram, g = o.vz, vl = Math.max(0.2, 0.01 * P), cel = o.celni, k = p.kolo, kul1 = p.h1.tvar === 'kulaty', kul2 = p.h2.tvar === 'kulaty';
    // čepy trámů v dílenských rozměrech: cT tloušťka, mz = osazení po stranách, cS délka čepu v prahu; svislé i podélné rozteče na krok
    const krok = D(0), nah = x => Math.ceil(x / krok - 1e-6) * krok, dol = x => Math.floor(x / krok + 1e-6) * krok, cT = D(t / 3), mz = D(0.15 * t), oz = h => D(0.2 * h), hp = D(1.2 * t), cS = D(0.6 * t), tramy = [], loziska = [], cepy = { h1: [], h2: [] }, krky = { h1: [], h2: [] };
    const l2 = lozisko(rCepu(p.h2), kul2, t, D), Rven = Math.max(o.Ro, cel ? o.R2 + o.ha : o.R2 + o.b / 2), zp = -nah(Rven + Math.max(4 * o.vz, 0.25 * P));   // zp = horní hrana prahů
    const zadek = -k.B - Math.max(o.presah && !cel ? o.presah : 0, o.loukote && o.ram.typ === 'objimka' ? 0.4 * P : 0), stojany = [];
    let zPat = 0, zHor = 0, rP = 0, l1 = null, lk = null;

    /* ---------- polohy stojanů a hřídelů ---------- */
    if (cel) {
      const pul = Math.max(o.volna / 2 + p.past.celo + o.presahCevy, k.B / 2 + (o.loukote && o.ram.typ === 'objimka' ? 0.4 * P : 0)), c = -k.B / 2, zf = c + pul + 0.4 * P + t / 2, zr = zf - nah(zf - (Math.min(c - pul, zadek) - 0.4 * P - u.vzadu - t / 2));
      l1 = lozisko(rCepu(p.h1, 0.15), kul1, t, D);
      for (const [z, s] of [[zf, 1], [zr, -1]]) stojany.push({ z, s, lz: [{ y: 0, l: l2, h: 'h2' }, { y: o.a, l: l1, h: 'h1', horni: true }] });
    } else {
      const zf = o.s + o.R1, zr = zf - nah(zf - (zadek - 0.4 * P - u.vzadu - t / 2)), dno = o.h2predni ? l2.nad + g : -Infinity;
      const kus = Math.min(0.4 * P, o.dolePast - dno - hp - g);                  // kolik hřídele pastorku kouká pod cévníkem
      rP = kul1 ? Math.min(p.h1.d / 2, D(0.55 * t) / 2) : Math.min(0.16 * p.h1.d, 0.28 * t);
      zPat = o.dolePast - Math.max(0, kus) - g; if (dol(zPat) - hp >= dno) zPat = dol(zPat); zHor = nah(o.zNahore + p.past.celo + o.presahCevy + 0.4 * P + u.nahore + g);
      const dD = zPat + g, dH = zHor - g;
      o.h1z = [dD - o.zc, dH - o.zc];
      const hl = D(0.5 * hp), mt = kul1 ? 'drevo' : 'kov';
      cepy.h1.push({ z0: zPat - hl - o.zc, z1: dD - o.zc, r: rP, mat: mt }, { z0: dH - o.zc, z1: zHor + hp + 0.5 * P - o.zc, r: rP, mat: mt });
      stojany.push({ z: zf, s: 1, lz: o.h2predni ? [{ y: 0, l: l2, h: 'h2' }] : [], svisle: [{ y: zPat, dole: true, hl }, { y: zHor, horni: true }] });
      stojany.push({ z: zr, s: -1, lz: [{ y: 0, l: l2, h: 'h2', horni: true }] });
      if (!o.h2predni) {   // kolo letmo: dvě ložiska za kolem, v prvním běží krk hřídele
        lk = kul2 ? l2 : lozisko(0.42 * p.h2.d, false, t, D); stojany[1].lz[0].l = lk; stojany[1].s = 0;
        stojany.push({ z: zr - nah(Math.max(4 * P, 0.9 * o.R2) + t), s: -1, lz: [{ y: 0, l: l2, h: 'h2', horni: true }] });
      }
    }
    /* ---------- rozpětí ---------- */
    const bwK = D(p.h2.d + Math.max(8, 0.5 * t)), RkK = u.klika && kul2 && o.R2 < 400 ? Math.max(0.5 * o.R2, 1.1 * bwK) : 0;   // klika musí projít mezi vzpěrami
    const vnitrek = Math.max(RkK ? RkK + bwK / 2 + g : 0, cel ? 0 : o.Rc + g, l2.sirka / 2 + g, l1 ? l1.sirka / 2 + g : 0, lk ? lk.sirka / 2 + g : 0, 0.55 * o.R2 - t / 2), w = nah(vnitrek + t / 2);

    /* ---------- konce hřídelů, čepy a krky ---------- */
    const zF = stojany[0].z, zR = stojany[stojany.length - 1].z, presK = 0.4 * t; let klika = null;
    if (kul2) {
      const tl = D(0.6 * t), bw = bwK, Rk = Math.min(Math.max(0.5 * o.R2, RkK), w - t / 2 - bw / 2 - g);
      if (u.klika && Rk > 0.8 * bw && Rk + bw / 2 < -zp) klika = { tl, bw, Rk: dol(Rk), rd: Math.min(14, Math.max(3, 0.22 * t)), drz: Math.max(35, D(2 * t)), z: zR - t / 2 - g };
      o.h2z = [klika ? klika.z - tl : zR - t / 2 - presK, o.h2predni ? zF + t / 2 + presK : 0];
    } else {
      o.h2z = [zR + t / 2 + g, o.h2predni ? zF - t / 2 - g : 0];
      cepy.h2.push({ z0: zR - t / 2 - 0.1 * t, z1: o.h2z[0], r: l2.r, mat: 'kov' }); if (o.h2predni) cepy.h2.push({ z0: o.h2z[1], z1: zF + t / 2 + 0.1 * t, r: l2.r, mat: 'kov' });
      if (lk) krky.h2.push({ z0: stojany[1].z - t / 2 - g, z1: stojany[1].z + t / 2 + g, r: lk.r });
    }
    if (cel) {
      const c = -k.B / 2, z0 = zR + t / 2, z1 = zF - t / 2;
      if (kul1) o.h1z = [zR - t / 2 - presK - c, zF + t / 2 + presK - c];
      else { o.h1z = [z0 + g - c, z1 - g - c]; cepy.h1.push({ z0: zR - 0.6 * t - c, z1: o.h1z[0], r: l1.r, mat: 'kov' }, { z0: o.h1z[1], z1: zF + 0.6 * t - c, r: l1.r, mat: 'kov' }); }
    }

    /* ---------- trámy ---------- */
    const klic = {}, dej = (T, m, posun) => { const j = JSON.stringify([T.rod, T.L, T.b, T.h, T.cepy, T.rezy, T.diry], (_, x) => (typeof x === 'number' ? Math.round(x * 1e3) / 1e3 : x)); let q = klic[j]; if (!q) { q = klic[j] = Object.assign({ cepy: [], rezy: [], diry: [], mista: [], pozn: [] }, T); tramy.push(q); } q.mista.push({ m, posun }); };
    const pri = (s, id, rod, nazev, dole, hb, dira, horni, pozn) => {   // příčník stojanu s; střední je začepovaný do sloupků, horní na nich leží
      const f = D(0.5 * t), L = horni ? 2 * w + t + 2 * f : 2 * w - t, T = { id, rod, nazev, L, b: t, h: hb, cepy: [], rezy: [], diry: dira ? [Object.assign({}, dira, { c: [L / 2, dira.osa === 'y' ? hb / 2 : t / 2] })] : [], horni, pozn: pozn || [] };
      if (horni) { T.hlCepu = D(0.55 * hb); T.rezy = [f, L - f - t].map(x => [x + (t - cT) / 2, x + (t + cT) / 2, mz, t - mz, 0, T.hlCepu + krok]); }
      else T.cepy = [[-t, 0, (t - cT) / 2, (t + cT) / 2, oz(hb), hb - oz(hb)], [L, L + t, (t - cT) / 2, (t + cT) / 2, oz(hb), hb - oz(hb)]];
      dej(T, mat([1, 0, 0], [0, 0, -1], [0, 1, 0], [-L / 2, dole, s.z + t / 2]), [0, horni ? 1 : 0, s.s || -0.4]);
      if (!horni) s.dlaby.push([dole + oz(hb) - zp, dole + hb - oz(hb) - zp]); else { s.vrch = dole; s.hl = T.hlCepu; }
      s.pric.push({ dole, hb, horni, id });
    };
    for (const s of stojany) {
      s.dlaby = []; s.pric = [];
      for (const q of s.lz) {
        const l = q.l, dole = q.y - l.osaNadSpodkem, jm = cel ? (q.horni ? ['pricnikH', 'Horní příčník'] : ['pricnikD', 'Dolní příčník']) : s.s === 1 ? ['pricnikD', 'Ložiskový příčník vpředu'] : ['pricnikZ', 'Ložiskový příčník vzadu'];
        pri(s, jm[0], jm[0], jm[1], dole, l.hb, l.dira ? { osa: 'y', r: l.r + vl, od: 0, do: t } : null, q.horni);
        if (!l.dira) loziska.push({ l, x: 0, y: q.y, z: s.z, s: s.s, krk: l === lk });
      }
      for (const q of s.svisle || []) pri(s, q.dole ? 'pricnikP' : 'pricnikH', q.dole ? 'pricnikP' : 'pricnikH', q.dole ? 'Patní příčník' : 'Horní příčník', q.dole ? q.y - hp : q.y, hp, { osa: 'z', r: rP + vl, od: q.dole ? hp - q.hl : 0, do: hp }, q.horni);
      const nej = Math.min(...s.pric.map(x => x.dole));
      if (s.dlaby.length < 2 && nej - (zp + 0.5 * t + t) > 0.4 * t) pri(s, 'pricka', 'pricka', 'Rozpěra', zp + D(0.5 * t), D(t), null, false);
      s.H = s.vrch - zp;
    }
    const e = D(Math.min(0.42 * Math.min(...stojany.map(s => s.H)), 0.5 * o.R2, 5 * t)), zMin = zR - t / 2 - e - D(0.4 * t), zMax = zF + t / 2 + e + D(0.4 * t), Lp = zMax - zMin;
    for (const s of stojany) for (const q of [-1, 1]) dej({ id: 'sloupek', rod: 'sloupek', nazev: 'Sloupek', L: s.H, b: t, h: t, cepy: [[-cS, 0, mz, t - mz, (t - cT) / 2, (t + cT) / 2], [s.H, s.H + s.hl, mz, t - mz, (t - cT) / 2, (t + cT) / 2]],
      rezy: s.dlaby.map(([a, b]) => [a, b, (t - cT) / 2, (t + cT) / 2, 0, t]).sort((a, b) => a[0] - b[0]), predni: s.s === 1 }, mat([0, 1, 0], [0, 0, 1], [1, 0, 0], [q * w - t / 2, zp, s.z - t / 2]), [q * 0.5, 0, s.s || -0.4]);
    for (const q of [-1, 1]) dej({ id: 'prah', rod: 'prah', nazev: 'Práh', L: Lp, b: t, h: t, rezy: stojany.map(s => s.z - zMin).sort((a, b) => a - b).map(x => [x - t / 2 + mz, x + t / 2 - mz, (t - cT) / 2, (t + cT) / 2, t - cS - Math.min(krok, 0.1 * t), t]) }, mat([0, 0, 1], [1, 0, 0], [0, 1, 0], [q * w - t / 2, zp - t, zMin]), [q * 0.5, -0.8, 0]);
    // vzpěry pod 45° na vnější straně krajních stojanů
    const bv = D(0.7 * t), tv = D(0.6 * t), Lv = e * Math.SQRT2, vz = { id: 'vzpera', rod: 'vzpera', nazev: 'Vzpěra', L: Lv, b: bv, h: tv, obrys: [[0, 0], [Lv, 0], [Lv - bv, bv], [bv, bv]] };
    for (const q of [-1, 1]) {
      dej(vz, mat([0, S2, -S2], [0, -S2, -S2], [-1, 0, 0], [q * w + tv / 2, zp, zF + t / 2 + e]), [q * 0.5, 0, 1.8]);
      dej(vz, mat([0, S2, S2], [0, -S2, S2], [1, 0, 0], [q * w - tv / 2, zp, zR - t / 2 - e]), [q * 0.5, 0, -1.8]);
    }
    // půlená ložiska
    for (const q of loziska) {
      const { hs, hv, sirka: lw, r } = q.l, os = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
      dej({ id: 'lozisko', rod: 'lozisko', nazev: 'Spodek ložiska', L: lw, b: t, h: hs, diry: [{ osa: 'y', r: r + vl, od: 0, do: t, c: [lw / 2, hs] }], krk: q.krk }, mat(...os, [-lw / 2, q.y - hs, q.z + t / 2]), [0, 0.45, q.s || -0.4]);
      dej({ id: 'viko', rod: 'viko', nazev: 'Víko ložiska', L: lw, b: t, h: hv, diry: [{ osa: 'y', r: r + vl, od: 0, do: t, c: [lw / 2, 0] }], krk: q.krk }, mat(...os, [-lw / 2, q.y, q.z + t / 2]), [0, 0.9, q.s || -0.4]);
    }
    const vrch = Math.max(...stojany.map(s => s.vrch + Math.max(...s.pric.filter(x => x.horni).map(x => x.hb))), ...loziska.map(q => q.y + q.l.hv));
    return { t, w, e, g, cT, mz, vl, zp, zem: zp - t, zMin, zMax, stojany, tramy, loziska, cepy, krky, klika, rP, zPat, zHor, hp, vrch, delka: Lp, sirka: 2 * w + 2 * t, vyska: vrch - zp + t, vOsy: -(zp - t), vOsy1: cel ? o.a - zp + t : 0 };
  }

  const API = { rozvrh, predni, maxTram, rCepu, lozisko, PI };
  if (uzel) module.exports = API; else window.DPREV_STOL = API;
})();
