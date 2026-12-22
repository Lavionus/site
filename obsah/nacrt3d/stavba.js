/* Z náčrtu do 3D – stavba tělesa z vyřešené kresby přes manifold-3d (bez DOM, jde v node).
   N.postavTeleso(w, vykres, vyklad) → {poz, idx, objem, obalka: [x0, y0, z0, x1, y1, z1], hlaseni} nebo {chyba, hlaseni}
     w = inicializovaný manifold (po setup()), vyklad = výsledek N.zpracuj (vysledek.tvary = skutečné mm, souřadnice listu).
   Souřadnice tělesa (jako Modelář): mm, X doprava, Y dozadu, Z nahoru; díl leží na Z = 0, levý přední roh v X = 0, Y = 0.
   Plochý díl: pohled shora vytažený o tloušťku. Rotační: půlprofil otočený kolem osy (x listu − osa = poloměr).
   Tři pohledy: každý pohled vytažený skrz celý díl, průnik (díry = otvory v pohledu skrz celý díl,
   slepé díry a kapsy podle skrytých čar v sousedním pohledu – N.slepeDiry).
   Evropské promítání: v půdorysu i bokorysu přibývá směrem od nárysu „k předku“ (Y klesá). */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { abs, max, min, ceil, atan, sin, PI, hypot } = Math;
  const KROK = 0.4;                                 // mm – nejdelší úsek oblouku v síti

  /** Mnohoúhelník tvaru v souřadnicích listu (jemné oblouky a kružnice). */
  function polygon(t) {
    if (t.typ === 'kruh') {
      const n = max(24, min(192, ceil(2 * PI * t.rx / KROK)));
      return Array.from({ length: n }, (_, i) => [t.x + t.rx * Math.cos(2 * PI * i / n), t.y + t.rx * Math.sin(2 * PI * i / n)]);
    }
    const out = [], B = t.body, n = B.length;
    for (let k = 0; k < n; k++) {
      const a = B[k], c = B[(k + 1) % n];
      if (!a.b) { out.push([a.x, a.y]); continue; }
      const th = 4 * abs(atan(a.b)), tet = hypot(c.x - a.x, c.y - a.y), r = tet / (2 * sin(th / 2) || 1);
      const seg = max(3, min(128, ceil(th * r / KROK)));
      out.push(...N.bodyOblouku(a, c, a.b, seg).slice(0, -1));
    }
    return out;
  }
  N.polygonTvaru = polygon;

  const tvaryPohledu = (v, id) => v.vysledek.tvary.filter(t => t.pohled === id && !t.pomocny);
  const oblastiPohledu = (v, id) => {
    const otvor = new Map((v.pohledy[id] ? v.pohledy[id].oblasti : []).map(o => [o.tvar, o.otvor]));
    return tvaryPohledu(v, id).map(t => ({ t, otvor: !!otvor.get(t.id), body: polygon(t) }));
  };
  const rozsah = (obl, i) => {
    let a = Infinity, b = -Infinity;
    for (const o of obl) if (!o.otvor) for (const p of o.body) { if (p[i] < a) a = p[i]; if (p[i] > b) b = p[i]; }
    return [a, b];
  };

  /** Rozbor tří pohledů: rozměry tělesa a převod každého pohledu z listu do os dílu.
      {W, D, H, pohledy: {id: {obl, mapa(p) → [u, v], zpet([u, v]) → p, osy: ['x', 'z']}}, chyba?, hlaseni} */
  N.rozborPohledu = function (v) {
    const N_ = oblastiPohledu(v, 'narys'), P = oblastiPohledu(v, 'pudorys'), B = oblastiPohledu(v, 'bokorys'), hlaseni = [];
    const ma = o => o.some(x => !x.otvor);
    if ([N_, P, B].filter(ma).length < 2) return { chyba: 'Pro tři pohledy nakreslete aspoň dva pohledy (třeba nárys a půdorys).', hlaseni };
    // společné osy: X z nárysu/půdorysu, výška (Z) z nárysu/bokorysu, hloubka z půdorysu (jinak z bokorysu)
    const sx = [...N_, ...P].filter(o => !o.otvor), sz = [...N_, ...B].filter(o => !o.otvor);
    if (!sx.length) return { chyba: 'Chybí pohled se šířkou dílu (nárys nebo půdorys).', hlaseni };
    if (!sz.length) return { chyba: 'Chybí pohled s výškou dílu (nárys nebo bokorys).', hlaseni };
    const [x0, x1] = rozsah(sx, 0), [zNahore, zDole] = rozsah(sz, 1);
    const [py0, py1] = ma(P) ? rozsah(P, 1) : [0, 0], [bx0, bx1] = ma(B) ? rozsah(B, 0) : [0, 0];
    const Dp = py1 - py0, Db = bx1 - bx0, D = ma(P) ? Dp : Db;
    let kb = 1;
    if (ma(P) && ma(B) && abs(Dp - Db) > 0.05) {
      kb = Dp / Db;
      hlaseni.push({ druh: 'varovani', text: `Hloubka v půdorysu (${fmt(Dp)} mm) a v bokorysu (${fmt(Db)} mm) nesouhlasí – použita z půdorysu, bokorys je přepočtený.` });
    }
    const pohledy = {};
    if (ma(N_)) pohledy.narys = { obl: N_, osy: ['x', 'z'], mapa: p => [p[0] - x0, zDole - p[1]], zpet: q => [q[0] + x0, zDole - q[1]] };
    if (ma(P)) pohledy.pudorys = { obl: P, osy: ['x', 'y'], mapa: p => [p[0] - x0, D - (p[1] - py0)], zpet: q => [q[0] + x0, py0 + D - q[1]] };
    if (ma(B)) pohledy.bokorys = { obl: B, osy: ['y', 'z'], mapa: p => [D - (p[0] - bx0) * kb, zDole - p[1]], zpet: q => [bx0 + (D - q[0]) / kb, zDole - q[1]] };
    return { W: x1 - x0, D, H: zDole - zNahore, kb, pohledy, hlaseni };
  };

  /** Slepé díry a kapsy: [{pohled, t, body (v osách dílu), osa: 'x'|'y'|'z', od, do}]. Tři pohledy: hloubka ze skrytých čar
      sousedního pohledu; plochý díl: hloubka zadaná u tvaru (plná čára = shora, čárkovaná = zdola). */
  N.slepeDiry = function (v, typ, R, T) {
    const out = [], hlaseni = [];
    if (typ === 'plochy') {
      const obl = R.obl, jm = t => t.typ === 'kruh' ? 'díra ⌀' + fmt(2 * t.rx) : 'kapsa';
      for (const o of obl) if (o.otvor && o.t.hloubka && o.t.hloubka < T - 1e-6) out.push({ pohled: 'pudorys', t: o.t, body: o.body.map(R.mapa), osa: 'z', od: T - o.t.hloubka, do: T + 1 });
      for (const t of v.vysledek.tvary) {
        if (!t.skryta || t.otevrena || t.pohled !== 'pudorys') continue;
        if (!t.hloubka) { hlaseni.push({ druh: 'info', text: `Čárkovaná ${jm(t)} nemá hloubku – vyberte ji a zadejte hloubku (kapsa zespodu).` }); continue; }
        out.push({ pohled: 'pudorys', t, body: polygon(t).map(R.mapa), osa: 'z', od: -1, do: min(t.hloubka, T + 1) });
      }
      return { diry: out, hlaseni };
    }
    const mez = { x: R.W, y: R.D, z: R.H };
    // skryté rovné úseky v osách dílu
    const useky = {};
    for (const [id, P] of Object.entries(R.pohledy)) useky[id] = v.vysledek.tvary.filter(t => t.skryta && t.pohled === id && t.typ === 'cesta').flatMap(t => {
      const b = t.body.map(q => P.mapa([q.x, q.y])), u = [];
      for (let i = 0; i + 1 < b.length + (t.otevrena ? 0 : 1); i++) if (!t.body[i].b) u.push([b[i], b[(i + 1) % b.length]]);
      return u;
    });
    for (const [id, P] of Object.entries(R.pohledy)) {
      const osa = ['x', 'y', 'z'].find(o => !P.osy.includes(o));
      const tv = P.obl.filter(o => o.otvor).map(o => ({ t: o.t, body: o.body.map(P.mapa) }))
        .concat(v.vysledek.tvary.filter(t => t.skryta && !t.otevrena && t.pohled === id).map(t => ({ t, body: polygon(t).map(P.mapa), jenSkryta: true })));
      for (const o of tv) {
        let nej = null;
        for (const [jd, Q] of Object.entries(R.pohledy)) {
          if (jd === id) continue;
          const spol = P.osy.find(a => Q.osy.includes(a)), ip = P.osy.indexOf(spol), is = Q.osy.indexOf(spol), io = 1 - is;
          const s0 = min(...o.body.map(p => p[ip])), s1 = max(...o.body.map(p => p[ip])), tol = max(0.6, 0.12 * (s1 - s0));
          let od = Infinity, do_ = -Infinity, stran = new Set();
          for (const [a, b] of useky[jd]) {
            if (abs(a[is] - b[is]) > 0.3 || abs(a[io] - b[io]) < 0.3) continue;
            const k = abs(a[is] - s0) < tol ? 0 : abs(a[is] - s1) < tol ? 1 : -1; if (k < 0) continue;
            stran.add(k); od = min(od, a[io], b[io]); do_ = max(do_, a[io], b[io]);
          }
          if (!stran.size) continue;
          // dno: skrytý úsek napříč na konci díry
          const dno = n => useky[jd].some(([a, b]) => abs(a[io] - n) < 0.6 && abs(b[io] - n) < 0.6 && min(a[is], b[is]) < s0 + tol && max(a[is], b[is]) > s1 - tol);
          if (!nej || stran.size > nej.stran) nej = { stran: stran.size, od, do: do_, dnoOd: dno(od), dnoDo: dno(do_) };
        }
        const M_ = mez[osa];
        if (!nej) { if (o.jenSkryta) hlaseni.push({ druh: 'info', text: 'Čárkovaný tvar nemá v sousedním pohledu skryté čáry, které by určily hloubku – nepočítá se.' }); continue; }
        if (nej.od < 0.3 && nej.do > M_ - 0.3 && !o.jenSkryta) continue;        // skrz celý díl
        // otevřený konec o chlup přetáhnout, ať nezůstane slupka; na kraji dílu víc
        const od = nej.od < 0.3 ? -1 : nej.od - (nej.dnoOd ? 0 : 0.01), do_ = nej.do > M_ - 0.3 ? M_ + 1 : nej.do + (nej.dnoDo ? 0 : 0.01);
        out.push({ pohled: id, t: o.t, body: o.body, osa, od, do: do_ });
      }
    }
    return { diry: out, hlaseni };
  };

  N.postavTeleso = function (w, vykres, v) {
    const { Manifold: M, CrossSection: CS } = w;
    const hlaseni = [], smaz = [];
    const k = x => { smaz.push(x); return x; };
    const prurez = (obl, mapa) => k(new CS(obl.map(o => o.body.map(mapa)), 'EvenOdd'));
    try {
      if (!v || !v.vysledek) return { chyba: 'Kresba ještě není vyložená.', hlaseni };
      if (!v.vysledek.ok) hlaseni.push({ druh: 'varovani', text: 'Kóty si odporují – těleso je postavené z nejbližšího řešení.' });
      let tel;
      const hranol = d => {         // slepá díra / kapsa jako hranol ve směru osy dílu
        const h = k(k(new CS([d.body], 'EvenOdd')).extrude(d.do - d.od));
        if (d.osa === 'z') return k(h.translate([0, 0, d.od]));
        if (d.osa === 'y') return k(k(h.rotate([90, 0, 0])).translate([0, d.do, 0]));       // (x, z) → vytažení proti Y
        return k(k(h.rotate([90, 0, 90])).translate([d.od, 0, 0]));                        // (y, z) → vytažení podél X
      };
      const odecti = diry => { if (diry.length) tel = k(tel.subtract(diry.length > 1 ? k(M.union(diry.map(hranol))) : hranol(diry[0]))); };
      if (vykres.typ === 'plochy') {
        const obl = oblastiPohledu(v, 'pudorys');
        if (!obl.some(o => !o.otvor)) return { chyba: 'Nakreslete uzavřený obrys dílu.', hlaseni };
        const [x0] = rozsah(obl, 0), [, y1] = rozsah(obl, 1), mapa = p => [p[0] - x0, y1 - p[1]];
        let T = vykres.tloustka;
        if (!(T > 0)) { T = 5; hlaseni.push({ druh: 'info', text: 'Tloušťka není zadaná (pole „tl.“ v liště) – použito 5 mm.' }); }
        const S = N.slepeDiry(v, 'plochy', { obl, mapa }, T), slepe = new Set(S.diry.map(d => d.t));
        hlaseni.push(...S.hlaseni);
        tel = k(prurez(obl.filter(o => !slepe.has(o.t)), mapa).extrude(T));
        odecti(S.diry);
      } else if (vykres.typ === 'rotacni') {
        const obl = oblastiPohledu(v, 'profil');
        if (!obl.some(o => !o.otvor)) return { chyba: 'Nakreslete uzavřený půlprofil vpravo od osy.', hlaseni };
        const osa = v.vysledek.tvary.find(t => t.id === 'osa'), ox = osa ? osa.body[0].x : N.rozvrh('rotacni', vykres.format).osa.x1;
        const [, y1] = rozsah(obl, 1);
        let cs = prurez(obl, p => [p[0] - ox, y1 - p[1]]);
        // co přesahuje přes osu, se při rotaci zahodí (výklad to hlásí jako chybu)
        cs = k(cs.intersect(k(CS.square([1e4, 1e4]))));
        const r = rozsah(obl, 0)[1] - ox;
        tel = k(cs.revolve(max(48, min(256, ceil(2 * PI * r / 1.2))), 360));
      } else {
        const R = N.rozborPohledu(v);
        hlaseni.push(...R.hlaseni);
        if (R.chyba) return { chyba: R.chyba, hlaseni };
        const S = N.slepeDiry(v, 'pohledy', R), slepe = new Set(S.diry.map(d => d.t)), { W, D, H } = R;
        hlaseni.push(...S.hlaseni);
        const cs = id => prurez(R.pohledy[id].obl.filter(o => !slepe.has(o.t)), R.pohledy[id].mapa), casti = [];
        if (R.pohledy.narys) casti.push(k(k(k(cs('narys').extrude(D + 2)).rotate([90, 0, 0])).translate([0, D + 1, 0])));   // (X, Z) přes hloubku
        if (R.pohledy.pudorys) casti.push(k(k(cs('pudorys').extrude(H + 2)).translate([0, 0, -1])));                        // (X, Y) přes výšku
        if (R.pohledy.bokorys) casti.push(k(k(k(cs('bokorys').extrude(W + 2)).rotate([90, 0, 90])).translate([-1, 0, 0]))); // (Y, Z) přes šířku
        tel = k(M.intersection(casti));
        // průmět průniku musí vyplnit každý nakreslený pohled, jinak si pohledy odporují
        const nazvy = { narys: 'Nárys', pudorys: 'Půdorys', bokorys: 'Bokorys' }, otoc = { narys: [-90, 0, 0], pudorys: null, bokorys: null };
        if (tel.volume() > 1e-9) for (const id of Object.keys(R.pohledy)) {
          let t = tel; if (id === 'narys') t = k(tel.rotate(otoc.narys)); else if (id === 'bokorys') t = k(k(tel.rotate([0, 0, -90])).rotate([-90, 0, 0]));
          const chybi = cs(id).area() - k(t.project()).area();
          if (chybi > max(0.5, 0.004 * cs(id).area())) hlaseni.push({ druh: 'varovani', text: `${nazvy[id]}: ${fmt(+chybi.toFixed(0) || 1)} mm² nakresleného tvaru v modelu chybí – ostatní pohledy s ním nesouhlasí.` });
        }
        odecti(S.diry);
      }
      if (!(tel.volume() > 1e-9)) return { chyba: 'Z kresby nevzniklo žádné těleso (pohledy se možná neprotínají).', hlaseni };
      // na desku: Z od nuly, levý přední roh v počátku
      const bb = tel.boundingBox();
      tel = k(tel.translate([-bb.min[0], -bb.min[1], -bb.min[2]]));
      const mesh = tel.getMesh(), np = mesh.numProp, vp = mesh.vertProperties;
      const poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      const idx = new Uint32Array(mesh.triVerts);
      const b2 = tel.boundingBox();
      const slozek = tel.decompose().map(k).length;   // kusy z decompose jsou nové objekty WASM – uvolnit
      if (slozek > 1) hlaseni.push({ druh: 'varovani', text: `Těleso se rozpadá na ${slozek} samostatné kusy.` });
      return { poz, idx, objem: tel.volume(), obalka: [...b2.min, ...b2.max], slozek, posun: [...bb.min], hlaseni };       // posun = o kolik se díl posadil na desku (průmět zpět na list)
    } catch (e) {
      return { chyba: 'Stavba tělesa selhala: ' + (e && e.message || e), hlaseni };
    } finally {
      for (const x of smaz) try { x.delete(); } catch (e) { /* už uvolněné */ }
    }
  };
  const fmt = x => String(+(+x).toFixed(2)).replace('.', ',');

  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
