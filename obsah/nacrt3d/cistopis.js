/* Z náčrtu do 3D – čistý technický výkres z vyřešené geometrie (bez DOM, jde v node).
   N.cistyVykres(M, vykres, vyklad, teleso, volby) → výkres Modeláře (primitiva; M.vykresSvg / M.vykresDxf) s kótami z náčrtu.
   Nárys, půdorys, bokorys, izometrie a razítko kreslí modelar/jadro/vykres.js, tady se přidají kóty: všechny přiřazené
   z kresby (bez nadbytečných) a rozměry, které v ní chybějí. volby: {papir, nazev, autor, datum, material, hustota}. */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { abs, min, max } = Math;

  /** Kóty v osách pohledů výkresu: [{pohled, i: 0 vodorovná | 1 svislá, a, b (mm v ose), strana: −1|1, hodnota, pred}] a šikmé {pohled, p, q, hodnota}. */
  function seznamKot(vykres, v, teleso) {
    const out = [], p0 = teleso.posun || [0, 0, 0], o = teleso.obalka, sk = new Map(v.vysledek.tvary.map(t => [t.id, t]));
    const obl = id => v.vysledek.tvary.filter(q => q.pohled === id && !q.pomocny).flatMap(q => N.polygonTvaru(q));
    const mez = (l, i, f) => l.reduce((a, p) => f(a, p[i]), f === min ? Infinity : -Infinity);
    let kam;                                                     // (pohled listu, bod listu) → [pohled výkresu, u, v]
    if (vykres.typ === 'plochy') { const l = obl('pudorys'), x0 = mez(l, 0, min), y1 = mez(l, 1, max); kam = (_, p) => ['pudorys', p[0] - x0, y1 - p[1]]; }
    else if (vykres.typ === 'rotacni') { const y1 = mez(obl('profil'), 1, max), ox = sk.get('osa').body[0].x; kam = (_, p) => ['narys', p[0] - ox - p0[0], y1 - p[1] - p0[2]]; }
    else {
      const R = N.rozborPohledu(v);
      kam = (id, p) => { const [a, b] = R.pohledy[id].mapa(p); return id === 'narys' ? [id, a - p0[0], b - p0[2]] : id === 'pudorys' ? [id, a - p0[0], b - p0[1]] : [id, p0[1] - a, b - p0[2]]; };
    }
    const bod = r => { const t = sk.get(r.t); return t.typ === 'kruh' ? [t.x, t.y] : [t.body[r.b].x, t.body[r.b].y]; };
    const stredy = {}; for (const id of Object.keys(v.pohledy)) { const l = v.tvary.filter(t => t.pohled === id && !t.pomocny).flatMap(t => N.polygonTvaru(t)); stredy[id] = [(mez(l, 0, min) + mez(l, 0, max)) / 2, (mez(l, 1, min) + mez(l, 1, max)) / 2]; }
    const K = N.kontrolaKot(vykres, v), navic = new Set(K.nadbytecne);
    /** osa i listu, dva skutečné body, místo kóty na kresbě kvůli straně */
    const pridej = (pohled, i, A, B, hodnota, osove, misto) => {
      const [pv, ua, va] = kam(pohled, A), [, ub, vb] = kam(pohled, B), sc = stredy[pohled];
      const strana = (i ? misto[0] < sc[0] : misto[1] > sc[1]) ? -1 : 1;      // svislá: −1 vlevo, vodorovná: −1 dole
      if (osove) { const r = abs(ub + p0[0]), st = -p0[0]; out.push({ pohled: pv, i: 0, a: st - r, b: st + r, strana, hodnota, pred: 'Ø' }); }
      else out.push({ pohled: pv, i, a: i ? min(va, vb) : min(ua, ub), b: i ? max(va, vb) : max(ua, ub), strana: vykres.typ === 'rotacni' ? 1 : strana, hodnota, pred: '' });
    };
    for (const kk of v.koty) {
      if (kk.stav !== 'ok' || navic.has(kk.id)) continue;
      const z = v.vazby.find(q => q.id === kk.vazba); if (!z || z.typ === 'prumer') continue;       // průměry děr popisuje výkres sám
      const k = vykres.prvky.find(q => q.id === kk.id), misto = [(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2];
      if (z.typ === 'delka') { const [pv, ...p] = kam(kk.pohled, bod(z.a)), [, ...q] = kam(kk.pohled, bod(z.b)); out.push({ pohled: pv, p, q, hodnota: z.hodnota }); continue; }
      const osove = z.a.t === 'osa';
      pridej(kk.pohled, z.typ === 'vzdalX' ? 0 : 1, bod(z.a), bod(z.b), osove ? 2 * z.hodnota : z.hodnota, osove, misto);
    }
    for (const c of K.chybi) if (c.s) pridej(c.pohled, c.osa, c.s[0], c.s[1], c.kota.hodnota, c.osove, c.osa ? [-1e4, 0] : [0, -1e4]);
    if (vykres.typ === 'plochy') {
      const T = o[5] - o[2]; out.push({ pohled: 'narys', i: 1, a: 0, b: T, strana: -1, hodnota: T, pred: '' });
      const l = obl('pudorys'), x0 = mez(l, 0, min), y1 = mez(l, 1, max), hl = new Set();
      for (const d of N.slepeDiry(v, 'plochy', { obl: v.pohledy.pudorys.oblasti.map(q => ({ t: sk.get(q.tvar), otvor: q.otvor, body: N.polygonTvaru(sk.get(q.tvar)) })), mapa: p => [p[0] - x0, y1 - p[1]] }, T).diry) {
        const a = max(0, d.od), b = min(T, d.do), kl = a.toFixed(2) + '|' + b.toFixed(2); if (b - a > T - 1e-6 || hl.has(kl)) continue; hl.add(kl);
        out.push({ pohled: 'narys', i: 1, a, b, strana: 1, hodnota: Math.round((b - a) * 1e3) / 1e3, pred: '' });
      }
    }
    return out;
  }

  N.cistyVykres = function (M, vykres, v, teleso, volby = {}) {
    const koty = seznamKot(vykres, v, teleso), rady = new Map();
    // řazení za sebe: kratší kóty blíž k obrysu, nepřekrývající se na stejné čáře
    for (const k of koty.filter(q => q.i != null).sort((a, b) => a.b - a.a - (b.b - b.a))) {
      const kl = k.pohled + k.i + k.strana, r = rady.get(kl) || []; rady.set(kl, r);
      let n = r.findIndex(l => l.every(q => q.b < k.a + 1e-6 || q.a > k.b - 1e-6)); if (n < 0) { n = r.length; r.push([]); } r[n].push(k); k.rada = n;
    }
    const nej = max(0, ...[...rady.values()].map(r => r.length));
    const V = M.vykres([{ poz: teleso.poz, idx: teleso.idx }], Object.assign({ papir: 'A4' }, volby, { kotyCelkove: false, kotyDer: vykres.typ !== 'rotacni', mezera: 22 + 7 * max(0, nej - 1) }));
    for (const k of koty) {
      const P = V.umisteni[k.pohled], X = u => P.x + (u - P.umin) * V.K, Y = w => P.y + (P.vmax - w) * V.K, ods = 8 + 7 * (k.rada || 0);
      if (k.p) {                                                 // šikmá: na stranu od středu pohledu
        let [a, b] = [k.p, k.q]; const sx = (P.umin + P.umax) / 2, sy = (P.vmin + P.vmax) / 2, l = (b[0] - a[0]) * (sy - a[1]) - (b[1] - a[1]) * (sx - a[0]);
        if (l > 0) [a, b] = [b, a];
        V.primitiva.push(...M.kota(X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), k.hodnota, 8));
      } else if (k.i === 0) {
        const y = k.strana > 0 ? Y(P.vmax) : Y(P.vmin);
        V.primitiva.push(...(k.strana > 0 ? M.kota(X(k.a), y, X(k.b), y, k.hodnota, ods, 3.5, k.pred) : M.kota(X(k.b), y, X(k.a), y, k.hodnota, ods + 5, 3.5, k.pred)));   // dole pod názvem pohledu
      } else {
        const x = k.strana < 0 ? X(P.umin) : X(P.umax);
        const pr = k.strana < 0 ? M.kota(x, Y(k.a), x, Y(k.b), k.hodnota, ods, 3.5, k.pred) : M.kota(x, Y(k.b), x, Y(k.a), k.hodnota, ods, 3.5, k.pred);
        if (k.strana > 0) for (const t of pr) if (t.typ === 'text') { t.otoceni = -90; t.x -= 1.8; }        // i vpravo se číslo čte zprava
        V.primitiva.push(...pr);
      }
    }
    V.kot = koty.length;
    return V;
  };
  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
