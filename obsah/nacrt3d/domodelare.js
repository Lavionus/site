/* Z náčrtu do 3D – převod na projekt Modeláře (.modelar): skici s vazbami a kótami, ne mrtvá síť (bez DOM, jde v node).
   N.projektModelare(vykres, vyklad, nazev) → {json (text souboru), hlaseni} nebo {chyba}.
   Plochý díl = vytažená skica (kapsy = díry), rotační = skica otočená kolem osy, tři pohledy = skupina „průnik“
   tří vytažených skic, slepé díry jako další skici s rolí díra. Souřadnice skici: v nahoru (list má y dolů). */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { min, max, abs } = Math;
  const r6 = x => Math.round(x * 1e6) / 1e6;
  const S_HODNOTOU = new Set(['delka', 'vzdalX', 'vzdalY', 'prumer']), TYPY = new Set(['vodorovne', 'svisle', 'pevny', ...S_HODNOTOU]);

  /** Tvary jednoho pohledu → tvary skici. mapa: bod listu → (u, v). */
  function tvarySkici(obl, mapa) {
    const o = mapa([0, 0]), ex = mapa([1, 0]), ey = mapa([0, 1]);
    const det = (ex[0] - o[0]) * (ey[1] - o[1]) - (ex[1] - o[1]) * (ey[0] - o[0]), zn = det > 0 ? -1 : 1;   // vyboulení: náčrt má kladné po směru úhlu dolů, skica nahoru
    const tvary = obl.map(({ t, otvor }) => {
      if (t.typ === 'kruh') { const [x, y] = mapa([t.x, t.y]); return { id: t.id, typ: 'kruh', otvor, x: r6(x), y: r6(y), rx: r6(t.rx), ry: r6(t.rx) }; }
      return { id: t.id, typ: 'cesta', otvor, body: t.body.map(b => { const [x, y] = mapa([b.x, b.y]); return { x: r6(x), y: r6(y), b: r6(zn * (b.b || 0)) }; }) };
    });
    return { tvary, sx: Math.sign(ex[0] - o[0]), sy: Math.sign(ey[1] - o[1]) };
  }
  /** Vazby výkladu, které platí uvnitř skici. */
  function vazbySkici(v, S) {
    const ids = new Map(S.tvary.map(t => [t.id, t])), pryc = new Set(v.uvolnene || []), out = [];
    for (const z of v.vazby) {
      if (!TYPY.has(z.typ) || pryc.has(z.id) || !ids.has(z.a.t) || (z.b && !ids.has(z.b.t))) continue;
      const n = { id: 'n' + out.length, typ: z.typ, a: Object.assign({}, z.a) };
      if (z.b) n.b = Object.assign({}, z.b);
      if (S_HODNOTOU.has(z.typ)) n.hodnota = r6(z.hodnota);
      if (z.typ === 'vzdalX') n.smer = (z.smer || 1) * S.sx;
      if (z.typ === 'vzdalY') n.smer = (z.smer || 1) * S.sy;
      if (z.typ === 'pevny') { const b = ids.get(z.a.t).body[z.a.b]; n.hodnota = [b.x, b.y]; }
      out.push(n);
    }
    return out;
  }
  const BARVA = '#3a8fd8';
  let cit = 0;
  /** Uzel skici: obálka v osách skici (u, v, výška) a umístění podle osy vytažení. */
  function uzelSkici(nazev, tvary, vazby, body, osa, od, do_, role) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const p of body) { a = min(a, p[0]); c = max(c, p[0]); b = min(b, p[1]); d = max(d, p[1]); }
    const u = (a + c) / 2, v = (b + d) / 2, n = (od + do_) / 2;
    const [poloha, rotace] = osa === 'z' ? [[u, v, n], [0, 0, 0]] : osa === 'y' ? [[u, n, v], [90, 0, 0]] : [[n, u, v], [90, 90, 0]];
    return { druh: 'skica', id: 's' + (++cit).toString(36) + Math.random().toString(36).slice(2, 7), nazev, role, barva: role === 'dira' ? '#9aa3ab' : BARVA,
      param: { tvary, vazby, rezim: 'vytazeni', vyska: r6(do_ - od), segmentu: 192 }, poloha: poloha.map(r6), rotace };
  }
  function skupina(nazev, deti, operace, ob) {
    const c = [0, 1, 2].map(i => (ob[0][i] + ob[1][i]) / 2), z = [0, 1, 2].map(i => r6(ob[1][i] - ob[0][i]));
    return { druh: 'skupina', id: 'g' + (++cit).toString(36) + Math.random().toString(36).slice(2, 7), nazev, role: 'teleso', barva: BARVA, operace, barevne: false,
      deti: deti.map(d => Object.assign({}, d, { poloha: d.poloha.map((x, i) => r6(x - c[i])) })), zaklad: z, rozmer: z.slice(), poloha: c.map(r6), rotace: [0, 0, 0] };
  }
  const uvnitr = (l, [x, y]) => { let v = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [xi, yi] = l[i], [xj, yj] = l[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) v = !v; } return v; };
  const ostrov = (o, obl) => !o.otvor && obl.some(q => q !== o && !q.otvor && uvnitr(q.body, o.body[0]));

  N.projektModelare = function (vykres, v, nazev = 'Díl z náčrtu') {
    if (!v || !v.vysledek) return { chyba: 'Kresba ještě není vyložená.' };
    const hlaseni = [], vse = id => {
      const otvor = new Map((v.pohledy[id] ? v.pohledy[id].oblasti : []).map(o => [o.tvar, o.otvor]));
      return v.vysledek.tvary.filter(t => t.pohled === id && !t.pomocny).map(t => ({ t, otvor: !!otvor.get(t.id), body: N.polygonTvaru(t) }));
    };
    const roz = (obl, i) => { const l = obl.filter(o => !o.otvor).flatMap(o => o.body.map(p => p[i])); return [l.reduce((a, b) => min(a, b), Infinity), l.reduce((a, b) => max(a, b), -Infinity)]; };
    const dira = (d, i) => {
      const P = d.mapa, S = tvarySkici([{ t: d.t, otvor: false }], P);
      return uzelSkici((d.t.typ === 'kruh' ? 'Díra ' : 'Kapsa ') + (i + 1), S.tvary, vazbySkici(v, S).filter(z => z.typ !== 'pevny'), d.body, d.osa, d.od, d.do, 'dira');
    };
    let uzly;
    if (vykres.typ === 'plochy') {
      const obl = vse('pudorys'); if (!obl.some(o => !o.otvor)) return { chyba: 'Nakreslete uzavřený obrys dílu.' };
      const x0 = roz(obl, 0)[0], y1 = roz(obl, 1)[1], mapa = p => [p[0] - x0, y1 - p[1]], T = vykres.tloustka > 0 ? vykres.tloustka : 5;
      const D = N.slepeDiry(v, 'plochy', { obl, mapa }, T).diry, slepe = new Set(D.map(d => d.t)), zb = obl.filter(o => !slepe.has(o.t));
      const ostr = zb.filter(o => ostrov(o, zb)), zakl = zb.filter(o => !ostr.includes(o));
      const S = tvarySkici(zakl, mapa), W = roz(obl, 0)[1] - x0, H = y1 - roz(obl, 1)[0];
      uzly = [uzelSkici('Obrys', S.tvary, vazbySkici(v, S), zakl.filter(o => !o.otvor).flatMap(o => o.body.map(mapa)), 'z', 0, T, 'teleso')];
      for (const o of ostr) { const s = tvarySkici([o], mapa); uzly.push(uzelSkici('Ostrůvek', s.tvary, vazbySkici(v, s), o.body.map(mapa), 'z', 0, T, 'teleso')); }
      D.forEach((d, i) => uzly.push(dira(Object.assign({ mapa }, d), i)));
      if (uzly.length > 1) uzly = [skupina(nazev, uzly, 'sjednoceni', [[0, 0, 0], [W, H, T]])]; else uzly[0].nazev = nazev;
    } else if (vykres.typ === 'rotacni') {
      const obl = vse('profil'); if (!obl.some(o => !o.otvor)) return { chyba: 'Nakreslete uzavřený půlprofil vpravo od osy.' };
      if (obl.some(o => ostrov(o, obl))) return { chyba: 'Profil s ostrůvkem uvnitř dutiny jde předat jen jako síť (3MF).' };
      const osa = v.vysledek.tvary.find(t => t.id === 'osa'), ox = osa.body[0].x, y1 = roz(obl, 1)[1], mapa = p => [p[0] - ox, y1 - p[1]];
      if (roz(obl, 0)[0] < ox - 0.01) return { chyba: 'Profil přechází přes osu – nejdřív ho opravte.' };
      const S = tvarySkici(obl, mapa), vaz = vazbySkici(v, S);
      // ⌀ od osy: skica osu jako tvar nemá → měří se od bodu profilu, který na ose leží
      let naOse = null; for (const t of S.tvary) if (t.typ === 'cesta') t.body.forEach((b, i) => { if (!naOse && abs(b.x) < 1e-6) naOse = { t: t.id, b: i, x: 0, y: b.y }; });
      if (naOse) {
        for (let i = vaz.length - 1; i >= 0; i--) if (vaz[i].typ === 'pevny') vaz.splice(i, 1);
        vaz.push({ id: 'nOsa', typ: 'pevny', a: { t: naOse.t, b: naOse.b }, hodnota: [0, naOse.y] });
        const ids = new Set(S.tvary.map(t => t.id));
        for (const z of v.vazby) if (z.typ === 'vzdalX' && z.a.t === 'osa' && ids.has(z.b.t)) vaz.push({ id: 'no' + vaz.length, typ: 'vzdalX', a: { t: naOse.t, b: naOse.b }, b: Object.assign({}, z.b), hodnota: r6(z.hodnota), smer: 1 });
      } else if (v.vazby.some(z => z.typ === 'vzdalX' && z.a.t === 'osa')) hlaseni.push('Kóty průměru se do skici nepřenesly (profil neleží na ose), rozměry sedí.');
      const h = y1 - roz(obl, 1)[0];
      uzly = [{ druh: 'skica', id: 's' + (++cit).toString(36) + 'rot', nazev, role: 'teleso', barva: BARVA, param: { tvary: S.tvary, vazby: vaz, rezim: 'rotace', uhel: 360, segmentu: 192 }, poloha: [0, 0, r6(h / 2)], rotace: [0, 0, 0] }];
    } else {
      const R = N.rozborPohledu(v); if (R.chyba) return { chyba: R.chyba };
      if (Object.values(R.pohledy).some(P => P.obl.some(o => ostrov(o, P.obl)))) return { chyba: 'Pohled s ostrůvkem uvnitř otvoru jde předat jen jako síť (3MF).' };
      const D = N.slepeDiry(v, 'pohledy', R).diry, slepe = new Set(D.map(d => d.t));
      const nazvy = { narys: ['Nárys', 'y', R.D], pudorys: ['Půdorys', 'z', R.H], bokorys: ['Bokorys', 'x', R.W] };
      const deti = Object.entries(R.pohledy).map(([id, P]) => {
        const obl = P.obl.filter(o => !slepe.has(o.t)), S = tvarySkici(obl, P.mapa); let vaz = vazbySkici(v, S);
        if (id === 'bokorys' && abs(R.kb - 1) > 1e-6) vaz = vaz.filter(z => z.typ !== 'vzdalX' && z.typ !== 'delka');
        return uzelSkici(nazvy[id][0], S.tvary, vaz, obl.filter(o => !o.otvor).flatMap(o => o.body.map(P.mapa)), nazvy[id][1], 0, nazvy[id][2], 'teleso');
      });
      const ob = [[0, 0, 0], [R.W, R.D, R.H]], pr = skupina(D.length ? 'Průnik pohledů' : nazev, deti, 'prunik', ob);
      uzly = D.length ? [skupina(nazev, [pr, ...D.map((d, i) => dira(Object.assign({ mapa: R.pohledy[d.pohled].mapa }, d), i))], 'sjednoceni', ob)] : [pr];
    }
    return { json: JSON.stringify({ format: 'modelar', verze: 3, nazev, ulozeno: new Date().toISOString(), aplikace: 'Z náčrtu do 3D', dok: { verze: 1, uzly }, deska: null, kamera: null, zdroje: {} }), hlaseni };
  };
  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
