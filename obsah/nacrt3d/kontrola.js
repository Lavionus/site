/* Z náčrtu do 3D – kontrola kresby (bez DOM, jde v node).
   N.kontrolaKot(vykres, vyklad) → {chybi: [{pohled, popis, kota: {a, b, hodnota}}], nadbytecne: [id kót], ma, celkem}
     Každá poloha (svislice, vodorovnice) je uzel, hrany kreslené rovně a mezipohledové vazby uzly spojí v jeden, kóta spojí dva uzly.
     Co zůstane nespojené, bere se jen z kresby = chybí kóta; kóta mezi už spojenými uzly je navíc.
     kota = místo na kresbě a skutečný rozměr, takže jde rovnou vložit (umistit ji odsadí od obrysu).
   N.prumetNaList(M, vykres, vyklad, teleso) → [{pohled, viditelne, skryte}] – hrany hotového modelu promítnuté zpět
     do kresby (úsečky [x1, y1, x2, y2] v mm listu); M = MDL s jadro/vykres.js, teleso = výsledek postavTeleso. */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { abs, min, max, hypot } = Math;
  const fmt = x => String(+(+x).toFixed(2)).replace('.', ',');

  function lesy() {
    const rod = new Map();
    const najdi = k => { if (!rod.has(k)) rod.set(k, k); while (rod.get(k) !== k) { rod.set(k, rod.get(rod.get(k))); k = rod.get(k); } return k; };
    return { najdi, spoj(a, b) { a = najdi(a); b = najdi(b); if (a === b) return false; rod.set(a, b); return true; } };
  }

  N.kontrolaKot = function (vykres, v) {
    const prazdne = { chybi: [], nadbytecne: [], ma: 0, celkem: 0 };
    if (!v || !v.vysledek || !v.vysledek.ok) return prazdne;
    const kresba = new Map(v.tvary.map(t => [t.id, t])), skut = new Map(v.vysledek.tvary.map(t => [t.id, t]));
    const tvary = v.tvary.filter(t => !t.pomocny); if (!tvary.length) return prazdne;
    const pryc = new Set(v.uvolnene || []), osa = kresba.get('osa');
    // body: {klic, pohled, k: [x, y] na kresbě, s: [x, y] skutečné}
    const body = [], bod = (t, b) => { const q = t.typ === 'kruh' ? t : t.body[b]; return [q.x, q.y]; };
    for (const t of tvary) for (const b of t.typ === 'kruh' ? ['s'] : t.body.keys()) body.push({ klic: t.id + ':' + b, pohled: t.pohled, k: bod(t, b), s: bod(skut.get(t.id), b), kruh: t.typ === 'kruh' });
    const tridy = [lesy(), lesy()], K = r => r.t + ':' + (r.b != null ? r.b : r.u);
    const konce = z => { if (z.b) return [K(z.a), K(z.b)]; const t = kresba.get(z.a.t); return z.a.u != null && t && t.body ? [z.a.t + ':' + z.a.u, z.a.t + ':' + (z.a.u + 1) % t.body.length] : null; };
    for (const z of v.vazby) {
      if (pryc.has(z.id) || (z.typ !== 'svisle' && z.typ !== 'vodorovne')) continue;
      const c = konce(z); if (c) tridy[z.typ === 'svisle' ? 0 : 1].spoj(c[0], c[1]);
    }
    // osy dílu: u tří pohledů je X, Z společné přes vazby, hloubka (y půdorysu ↔ x bokorysu) podle polohy v dílu
    const osaDilu = (pohled, i) => vykres.typ !== 'pohledy' ? 'xy'[i] : { narys: 'xz', pudorys: 'xh', bokorys: 'hz' }[pohled][i];
    const R = vykres.typ === 'pohledy' ? N.rozborPohledu(v) : null; if (R && R.chyba) return prazdne;
    const uzly = { x: new Map(), y: new Map(), z: new Map(), h: new Map() }, spoje = lesy(), id = (p, i) => i + tridy[i].najdi(p.klic);
    for (const p of body) for (const i of [0, 1]) {
      const o = osaDilu(p.pohled, i), k = id(p, i), m = uzly[o]; if (!m.has(k)) m.set(k, []);
      m.get(k).push({ p, i, hodnota: R ? R.pohledy[p.pohled].mapa(p.s)[i] : p.s[i] });
    }
    if (osa) { const m = uzly.x, k = '0' + tridy[0].najdi('osa:0'); if (!m.has(k)) m.set(k, []); m.osa = k; }
    // stejná poloha ve dvou pohledech = jeden rozměr (stačí ho zakótovat jednou)
    if (R) for (const m of [uzly.h, uzly.x, uzly.z]) { const l = [...m]; for (let a = 0; a < l.length; a++) for (let b = 0; b < a; b++) if (l[a][1].some(q => l[b][1].some(r => q.p.pohled !== r.p.pohled && abs(q.hodnota - r.hodnota) < 0.1))) spoje.spoj(l[a][0], l[b][0]); }
    // kóty spojují
    const nadbytecne = [], prumery = new Set();
    for (const z of v.vazby) {
      if (z.typ === 'prumer') { if (prumery.has(z.a.t)) { if (z.kota) nadbytecne.push(z.kota); } prumery.add(z.a.t); continue; }
      if (!z.kota || !z.b) continue;
      const a = K(z.a), b = K(z.b), sp = i => spoje.spoj(i + tridy[i].najdi(a), i + tridy[i].najdi(b));
      const ta = kresba.get(z.a.t), tb = kresba.get(z.b.t); if (ta.skryta || tb.skryta) continue;      // hloubka slepé díry
      const nova = z.typ === 'vzdalX' ? sp(0) : z.typ === 'vzdalY' ? sp(1) : sp(0) || sp(1);
      if (!nova) nadbytecne.push(z.kota);
    }
    // co zůstalo oddělené: nejdřív celkový rozměr, pak vzdálenosti od základny (levý / dolní okraj, u rotace osa)
    const chybi = []; let celkem = 0, ma = 0;
    const NAZEV = { x: vykres.typ === 'rotacni' ? 'průměr' : 'vodorovně', y: vykres.typ === 'rotacni' ? 'délka' : 'svisle', z: 'výška', h: 'hloubka' };
    for (const [o, m] of Object.entries(uzly)) {
      const l = [...m].filter(([k, q]) => q.length || k === m.osa).map(([k, q]) => ({ k, q, h: q.length ? q[0].hodnota : skut.get('osa').body[0].x })).sort((a, b) => a.h - b.h);
      if (l.length < 2) continue;
      const puvodne = new Set(l.map(x => spoje.najdi(x.k)));          // skupin před doplněním
      const zakl = m.osa ? l.find(x => x.k === m.osa) : o === 'y' ? l[l.length - 1] : l[0], opacny = zakl === l[0] ? l[l.length - 1] : l[0];
      const spojTridy = lesy(); let trid = l.length; for (const a of l) for (const b of l) if (a !== b && abs(a.h - b.h) < 0.1 && spoje.najdi(a.k) === spoje.najdi(b.k) && spojTridy.spoj(a.k, b.k)) trid--;
      celkem += trid - 1; ma += trid - puvodne.size;
      const poradi = [opacny, ...l.filter(x => x !== zakl && x !== opacny)];
      for (const x of poradi) {
        if (spoje.najdi(x.k) === spoje.najdi(zakl.k) || !x.q.length) continue;
        let nej = null;
        // dvojice bodů ve stejném pohledu; základna, a když v něm chybí, kterýkoli už určený uzel
        for (const y of [zakl, ...l]) {
          if (y !== zakl && spoje.najdi(y.k) !== spoje.najdi(zakl.k)) continue;
          for (const q of x.q) for (const r of y.k === m.osa ? [null] : y.q) {
            if (r && r.p.pohled !== q.p.pohled) continue;
            const d = r ? abs(q.p.k[1 - q.i] - r.p.k[1 - q.i]) + (q.p.kruh ? 0 : 0.01) : 0;
            if (!nej || d < nej.d) nej = { d, q, r, y };
          }
          if (nej) break;
        }
        if (!nej) { spoje.spoj(x.k, zakl.k); continue; }
        const { q, r } = nej, i = q.i, osove = !r;
        const A = osove ? [osa.body[0].x, q.p.k[1]] : r.p.k.slice(), B = q.p.k.slice();
        const delka = osove ? 2 * abs(q.p.s[0] - skut.get('osa').body[0].x) : abs(q.hodnota - r.hodnota);
        if (delka < 0.05 || abs(A[i] - B[i]) < 0.5) {                  // tatáž poloha bez vazby (náhodou zarovnané) – kóta nejde nakreslit
          spoje.spoj(x.k, zakl.k); continue;
        }
        // kóta musí být rovnoběžná s osou – druhá souřadnice společná
        B[1 - i] = A[1 - i];
        chybi.push({ pohled: q.p.pohled, popis: `${NAZEV[o]} ${osove ? '⌀' : ''}${fmt(delka)} mm`, osove, s: [osove ? [skut.get('osa').body[0].x, q.p.s[1]] : r.p.s, q.p.s], osa: i, kota: { a: A, b: B, hodnota: Math.round(delka * 100) / 100 } });
        spoje.spoj(x.k, zakl.k);
      }
    }
    for (const t of tvary) if (t.typ === 'kruh') {
      celkem++; if (prumery.has(t.id)) { ma++; continue; }
      const d = 2 * skut.get(t.id).rx; chybi.push({ pohled: t.pohled, popis: `průměr ⌀${fmt(d)} mm`, kota: { a: [t.x - t.rx, t.y], b: [t.x + t.rx, t.y], hodnota: Math.round(d * 100) / 100 } });
    }
    return { chybi, nadbytecne: [...new Set(nadbytecne)], ma: min(ma, celkem), celkem };
  };

  N.prumetNaList = function (M, vykres, v, t) {
    if (!t || t.chyba) return [];
    const p0 = t.posun || [0, 0, 0], sit = M.sitProVykres([{ poz: t.poz, idx: t.idx }]), out = [];
    const obl = id => v.vysledek.tvary.filter(q => q.pohled === id && !q.pomocny).flatMap(q => N.polygonTvaru(q));
    const pridej = (pohled, P, zpet, orez) => {
      const h = M.hranyPohledu(sit, M.POHLEDY[P]);
      const rez = u => { if (!orez) return u; let [a, b, c, d] = u; if (a < orez && c < orez) return null; if (a < orez) { b += (d - b) * (orez - a) / (c - a); a = orez; } if (c < orez) { d = b + (d - b) * (orez - a) / (c - a); c = orez; } return [a, b, c, d]; };
      const f = l => l.map(rez).filter(Boolean).map(([a, b, c, d]) => [...v.naKresbu(pohled, zpet(a, b)), ...v.naKresbu(pohled, zpet(c, d))]);
      out.push({ pohled, viditelne: f(h.viditelne), skryte: f(h.skryte) });
    };
    if (vykres.typ === 'plochy') {
      const l = obl('pudorys'), x0 = l.reduce((a, p) => min(a, p[0]), Infinity), y1 = l.reduce((a, p) => max(a, p[1]), -Infinity);
      pridej('pudorys', 'pudorys', (a, b) => [a + p0[0] + x0, y1 - b - p0[1]]);
    } else if (vykres.typ === 'rotacni') {
      const y1 = obl('profil').reduce((a, p) => max(a, p[1]), -Infinity), ox = v.vysledek.tvary.find(q => q.id === 'osa').body[0].x;
      pridej('profil', 'narys', (a, b) => [ox + a + p0[0], y1 - b - p0[2]], -p0[0]);
    } else {
      const R = N.rozborPohledu(v); if (R.chyba) return [];
      for (const [id, P] of Object.entries(R.pohledy)) pridej(id, id, id === 'narys' ? (a, b) => P.zpet([a + p0[0], b + p0[2]]) : id === 'pudorys' ? (a, b) => P.zpet([a + p0[0], b + p0[1]]) : (a, b) => P.zpet([p0[1] - a, b + p0[2]]));
    }
    return out;
  };

  /** Největší vzdálenost obrysu kresby (vyřešeného) od hran promítnutého modelu v mm – kde model kresbu nesplnil. */
  N.odchylkaPrumetu = function (v, prumet) {
    const out = [];
    for (const P of prumet) {
      const us = P.viditelne.concat(P.skryte); let nej = 0, misto = null;
      for (const t of v.vysledek.zobrazit) if (t.pohled === P.pohled && !t.pomocny) for (const [x, y] of N.polygonTvaru(t)) {
        let d = Infinity; for (const [a, b, c, e] of us) { const dx = c - a, dy = e - b, k = max(0, min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1))); d = min(d, hypot(a + k * dx - x, b + k * dy - y)); }
        if (d > nej && d < Infinity) { nej = d; misto = [x, y]; }
      }
      out.push({ pohled: P.pohled, odchylka: nej, misto });
    }
    return out;
  };
  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
