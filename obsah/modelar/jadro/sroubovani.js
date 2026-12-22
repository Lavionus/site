/* Modelář 3D – sešroubování dvou dílů a zkušební výřez (bez DOM, jde v node).
   M.usekyPaprsku(sit, bod, smer)  → [[t0, t1], …] úseky materiálu na přímce
   M.planSroubu(ua, ub, volby)     → rozměry děr v obou dílech, délka šroubu z běžné řady, varování
   M.sesroubuj(dok, a, b, mista)   → dokument s dírami v obou dílech
   M.kusVyrezu(u, misto, volby)    → skupina „těleso ∩ kvádr“ kolem místa */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  /** Úseky materiálu sítě na přímce bod + t·smer (t v mm, i záporná), seřazené a slité. */
  M.usekyPaprsku = function (sit, bod, smer) {
    const l = Math.hypot(...smer), d = smer.map(x => x / l), p = sit.poz, idx = sit.idx, n = idx ? idx.length / 3 : p.length / 9;
    // drobné vychýlení do strany: přímka přesně hranou dvou trojúhelníků by se jinak počítala dvakrát nebo vůbec
    const k = Math.abs(d[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], s1 = [d[1] * k[2] - d[2] * k[1], d[2] * k[0] - d[0] * k[2], d[0] * k[1] - d[1] * k[0]], s2 = [d[1] * s1[2] - d[2] * s1[1], d[2] * s1[0] - d[0] * s1[2], d[0] * s1[1] - d[1] * s1[0]];
    const o = bod.map((x, i) => x + 1.7e-4 * s1[i] + 2.9e-4 * s2[i]), pr = [];
    for (let t = 0; t < n; t++) {
      const [a, b, c] = idx ? [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3] : [t * 9, t * 9 + 3, t * 9 + 6];
      const ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2], fx = p[c] - p[a], fy = p[c + 1] - p[a + 1], fz = p[c + 2] - p[a + 2];
      const hx = d[1] * fz - d[2] * fy, hy = d[2] * fx - d[0] * fz, hz = d[0] * fy - d[1] * fx, det = ex * hx + ey * hy + ez * hz;
      if (Math.abs(det) < 1e-12) continue;
      const sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2], u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < 0 || u + v > 1) continue;
      pr.push([(fx * qx + fy * qy + fz * qz) / det, det > 0 ? 1 : -1]);      // det > 0 = vstup do tělesa
    }
    pr.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const out = [];
    let h = 0, t0 = 0;
    for (const [t, z] of pr) {
      if (h === 0 && z > 0) t0 = t;
      h += z;
      if (h === 0 && z < 0) { const po = out[out.length - 1]; if (po && t0 - po[1] < 1e-3) po[1] = t; else if (t - t0 > 1e-3) out.push([t0, t]); }
      if (h < 0) h = 0;
    }
    return out;
  };

  M.DELKY_SROUBU = [4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80];
  const STENA = 1.2;

  /** Návrh šroubu: ua, ub = úseky prvního a druhého dílu na ose (t = 0 povrch u hlavy, roste do materiálu).
      v = {velikost, hlava 'zahloubena' | 'kuzelova' | 'prosta', konec 'matice' | 'vlozka' | 'samorez' | 'skrz', vule, delka (0 = navrhnout)}.
      Nesmysl = česká výjimka; méně vhodné věci v poli varovani. */
  M.planSroubu = function (ua, ub, v) {
    ua = ua.filter(u => u[1] > 0.05); ub = ub.filter(u => u[1] > 0.05);
    if (!ua.length || ua[0][0] > 0.5) throw new Error('v tomhle místě není materiál prvního dílu');
    if (!ub.length) throw new Error('za tímhle místem není druhý díl – přilož díly k sobě');
    const zavit = M.udajeZavitu({ velikost: v.velikost }), d = zavit.d, varovani = [], vule = Math.max(0.1, v.vule == null ? 0.2 : v.vule), c = x => M.mm(x, 1);
    // spára: konec prvního dílu před druhým (překrývají-li se díly, konec prvního dílu)
    const b = ub[0], predB = ua.filter(u => u[0] < b[0] + 0.05), konecA = predB.length ? predB[predB.length - 1][1] : ua[0][1];
    const spara = Math.max(konecA, b[0]), mezera = b[0] - konecA, konecB = b[1], TB = konecB - spara;
    if (b[0] < 0.3) throw new Error('oba díly se v tomhle místě překrývají – klikni na díl, který je nahoře');
    if (TB < 0.5) throw new Error('druhý díl je v tomhle místě skoro bez materiálu');
    if (mezera > 0.3) varovani.push(`mezi díly je mezera ${c(mezera)} mm`);
    if (mezera < -0.3) varovani.push(`díly se o ${c(-mezera)} mm překrývají`);

    const rh = M.rozmeryDiry({ velikost: v.velikost, druh: v.hlava, vule, delka: 1000 }), zapusteni = v.hlava === 'prosta' ? 0 : rh.hloubka, podHlavou = v.hlava === 'zahloubena' ? rh.hloubka : 0;
    if (v.hlava !== 'prosta' && konecA < zapusteni + 0.8) varovani.push(`první díl (${c(konecA)} mm) je na zapuštěnou hlavu tenký – potřebuje aspoň ${c(zapusteni + STENA)} mm`);
    const maxPotopeni = v.hlava === 'prosta' ? 0 : Math.max(0, konecA - zapusteni - Math.max(STENA, 0.6 * d));

    // kam má sahat konec šroubu [min, max] a jaká díra je v druhém dílu
    let mez, dira;
    if (v.konec === 'matice') {
      const m = M.rozmeryDiry({ velikost: v.velikost, druh: 'sestihran', vule, delka: 1000 }).hloubka;
      if (TB < m + 0.6) throw new Error(`druhý díl (${c(TB)} mm) je na kapsu pro matici tenký – potřebuje aspoň ${c(m + STENA)} mm, nebo zvol „Skrz“`);
      if (TB < m + STENA) varovani.push(`pod maticí zbude jen ${c(TB - m)} mm`);
      mez = [konecB - 0.2 - 0.15 * m, konecB + 0.3]; dira = { druh: 'sestihran', delka: TB, zvenku: true };
    } else if (v.konec === 'skrz') {
      mez = [konecB + zavit.m + 0.5, konecB + zavit.m + 5]; dira = { druh: 'prosta', delka: TB, zvenku: true };
    } else {
      const vl = v.konec === 'vlozka', L = vl ? (M.VLOZKY[v.velikost] || [0, 1.9 * d])[1] : 2.5 * d;
      let h = vl ? L + Math.min(4, Math.max(1.5, 0.8 * d)) : 3.5 * d;
      if (TB < L + 0.5) varovani.push(vl ? `druhý díl (${c(TB)} mm) je na vložku dlouhou ${c(L)} mm tenký` : `závit má v druhém dílu jen ${c(TB)} mm – drží hůř`);
      if (h > TB - 1) h = TB - 1 >= L ? TB - 1 : TB + 0.01;
      if (h > TB) varovani.push('díra projde druhým dílem skrz');
      mez = [spara + 0.6 * Math.min(L, TB), spara + Math.min(h, TB) - 0.4]; dira = { druh: vl ? 'vlozka' : 'samorez', delka: Math.min(h, TB), zvenku: false };
    }
    // délka z řady a potopení hlavy, aby konec vyšel do meze; co nejmenší potopení
    let naj = null;
    for (const L of v.delka > 0 ? [v.delka] : M.DELKY_SROUBU) {
      const konec0 = podHlavou + L, s = Math.min(maxPotopeni, Math.max(0, mez[0] - konec0)), konec = konec0 + s;
      const mimo = Math.max(0, mez[0] - konec, konec - mez[1]);
      // matice: raději kratší (nekouká ven), závit: raději delší záběr
      const cena = mimo * 1000 + s * 10 + (dira.zvenku ? L : -L) * 0.01;
      if (!naj || cena < naj.cena - 1e-9) naj = { L, s, konec, mimo, cena };
    }
    if (naj.mimo > 0.05) {
      if (naj.konec > mez[1]) varovani.push(dira.zvenku ? `šroub ${c(naj.L)} mm vyčnívá o ${c(naj.konec - konecB)} mm` : `šroub ${c(naj.L)} mm je na díru o ${c(naj.konec - mez[1])} mm dlouhý`);
      else varovani.push(`šroub ${c(naj.L)} mm je o ${c(mez[0] - naj.konec)} mm krátký`);
    }
    return { velikost: v.velikost, d, vule, hlava: v.hlava, konec: v.konec, delka: naj.L, potopeni: Math.round(naj.s * 100) / 100, konecA, spara, konecB, mezera, RHlavy: v.hlava === 'prosta' ? rh.r : rh.R, dira, varovani,
      Rkonce: M.rozmeryDiry({ velikost: v.velikost, druh: dira.druh, vule, delka: dira.delka }).R };
  };

  /** Díry jednoho šroubu: {a: [uzly prvního dílu], b: [uzly druhého]}; bod a normala = místo na povrchu u hlavy. */
  M.derySroubu = function (plan, bod, normala, cis = '') {
    const n = new THREE.Vector3(...normala).normalize(), kde = t => bod.map((x, i) => x - n.getComponent(i) * t), ven = n.toArray(), dovnitr = ven.map(x => -x), sp = { velikost: plan.velikost, vule: plan.vule };
    const a = [M.dilNaPlose('diraSroub', Object.assign({ druh: plan.hlava, delka: plan.konecA - plan.potopeni }, sp), { bod: kde(plan.konecA), normala: ven }, { role: 'dira', nazev: 'Díra pro šroub' + cis })];
    if (plan.potopeni > 0.01) a.push(M.dilNaPlose('kolik', { prumer: 2 * plan.RHlavy, delka: plan.potopeni + 1, konce: 'zadny', srazeni: 0 }, { bod: kde(plan.potopeni), normala: ven }, { role: 'dira', nazev: 'Přístup k hlavě' + cis }));
    const D = plan.dira, nazev = { sestihran: 'Díra s kapsou na matici', prosta: 'Díra pro šroub', vlozka: 'Díra pro vložku', samorez: 'Předvrt' }[D.druh] + cis;
    const b = [M.dilNaPlose('diraSroub', Object.assign({ druh: D.druh, delka: D.delka }, sp), D.zvenku ? { bod: kde(plan.spara), normala: dovnitr } : { bod: kde(plan.spara + D.delka), normala: ven }, { role: 'dira', nazev })];
    return { a, b };
  };
  /** Sešroubuje díly a, b (id) v místech [{plan, bod, normala}]. Vrací {dok, ids: [nové id a, nové id b]}. */
  M.sesroubuj = function (dok, a, b, mista) {
    const da = [], db = [];
    mista.forEach((m, i) => { const r = M.derySroubu(m.plan, m.bod, m.normala, mista.length > 1 ? ' ' + (i + 1) : ''); da.push(...r.a); db.push(...r.b); });
    const ra = M.sloucitDoTelesa(dok, a, da), rb = M.sloucitDoTelesa(ra.dok, b, db);
    return { dok: rb.dok, ids: [ra.id, rb.id] };
  };

  // ------------------------------------------------------------ zkušební výřez
  /** Kvádr výřezu: misto {bod, normala, uhel}, v = {a, b (v ploše), hloubka (pod povrch), nad (nad povrch)}. */
  M.kvadrVyrezu = function (misto, v) {
    const o = M.osyNaPlose(misto.normala, misto.uhel || 0), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(o.x, o.y, o.z));
    return M.novyUzel('kvadr', { rozmer: [v.a, v.b, v.hloubka + v.nad], rotace: M.rotaceZQuat(q), nazev: 'Výřez', poloha: misto.bod.map((x, i) => Math.round((x + o.z.getComponent(i) * (v.nad - v.hloubka) / 2) * 1e6) / 1e6) });
  };
  /** Skupina „těleso ∩ kvádr“ (samostatný uzel, dokument se nemění). */
  M.kusVyrezu = function (u, kvadr) {
    const kopie = M.normalizujUzel(Object.assign({}, M.noveIdHluboko(u), { role: 'teleso', skryto: false, zamceno: false }));
    const r = M.seskupUzly(M.pridejUzly(M.novyDokument(), [kopie, kvadr]), [kopie.id, kvadr.id], { operace: 'prunik', nazev: u.nazev });
    return M.najdiUzel(r.dok, r.id);
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
