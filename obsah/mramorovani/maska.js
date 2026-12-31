/* ============================================================
   mramorovani/maska.js – kde na papíře barva nechytí: nápis, tvar, vlastní obrys
   Obrysy jsou mnohoúhelníky v mm, bod se zkouší přesně (počet oběhů), takže okraj je ostrý
   v jakémkoli rozlišení a náhled, tisk i odkaz dají totéž. Písma jsou z webu (fonty/), ne ze systému.
   Prohlížeč i worker: self.MRAMOR_MASKA, node: module.exports.
   ============================================================ */
(function (koren, tvorba) {
  if (typeof module === 'object' && module.exports) module.exports = tvorba();
  else koren.MRAMOR_MASKA = tvorba();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = 2 * Math.PI;

  /* ---------- tvary v jednotkovém rámečku −0,5…0,5 ---------- */
  function tvar(m) {
    const w = m.sirka, h = m.vyska, kolem = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU, i));
    const skala = body => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of body) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return body.map(([x, y]) => [((x - a) / (b - a) - 0.5) * w, ((y - c) / (d - c) - 0.5) * h]); };
    switch (m.tvar) {
      case 'obdelnik': return [[[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]];
      case 'stitek': {                           // knižní štítek s vykrojenými rohy
        const r = Math.min(w, h) * 0.16, v = []; for (const [sx, sy, u] of [[1, -1, Math.PI], [1, 1, 1.5 * Math.PI], [-1, 1, 0], [-1, -1, 0.5 * Math.PI]]) for (let i = 0; i <= 24; i++) { const a = u - i / 24 * Math.PI / 2; v.push([sx * w / 2 + r * Math.cos(a), sy * h / 2 + r * Math.sin(a)]); } return [v]; }
      case 'oval': return [kolem(240, a => [w / 2 * Math.cos(a), h / 2 * Math.sin(a)])];
      case 'srdce': return [skala(kolem(240, a => [16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]))];
      case 'hvezda': return [skala(kolem(10, (a, i) => [Math.sin(a) * (i % 2 ? 0.45 : 1), -Math.cos(a) * (i % 2 ? 0.45 : 1)]))];
      case 'list': return [skala(kolem(240, a => { const y = -Math.cos(a), t = (y + 1) / 2; return [Math.sign(Math.sin(a)) * Math.sqrt(Math.max(0, t)) * (1 - t) ** 0.75, -y]; }))];
      case 'vlastni': return (m.body || []).map(r => r.map(([x, y]) => [x * w, y * h]));
    }
    return [];
  }

  /* ---------- písmo → obrysy v mm, střed textu v počátku ---------- */
  function kontury(prikazy, mm) {                // příkazy opentype (y dolů), odchylka oblouku do ~0,01 mm
    const V = []; let r = null, x = 0, y = 0; const dil = d => Math.max(2, Math.min(40, Math.ceil(Math.sqrt(d * mm / 0.08))));
    for (const c of prikazy) {
      if (c.type === 'M') { r = [[c.x, c.y]]; V.push(r); } else if (c.type === 'L') r.push([c.x, c.y]);
      else if (c.type === 'Q') { const n = dil(Math.hypot(x - 2 * c.x1 + c.x, y - 2 * c.y1 + c.y)); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; r.push([u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y]); } }
      else if (c.type === 'C') { const n = dil(1.5 * Math.max(Math.hypot(x - 2 * c.x1 + c.x2, y - 2 * c.y1 + c.y2), Math.hypot(c.x1 - 2 * c.x2 + c.x, c.y1 - 2 * c.y2 + c.y))); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; r.push([u * u * u * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x, u * u * u * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]); } }
      if (c.type !== 'Z') { x = c.x; y = c.y; }
    }
    return V.filter(q => q.length > 2);
  }
  function obrysTextu(font, m) {                 // velikost = výška verzálky v mm
    const b = font.charToGlyph('H').getBoundingBox(), vz = (b.y2 || font.ascender * 0.7) / font.unitsPerEm, vel = m.velikost / vz, ven = [], radky = m.text.split('\n'); let chybi = '';
    const y0 = m.velikost / 2 - (radky.length - 1) * m.velikost * m.radky / 2;
    radky.forEach((t, i) => {
      const G = Array.from(t).map(z => { const g = font.charToGlyph(z); if (!g.index && z.trim()) chybi += z; return g; }), K = []; let x = 0, x0 = 1e9, x1 = -1e9;
      G.forEach((g, j) => { for (const k of kontury(g.getPath(x, 0, vel).commands, 1)) { K.push(k); for (const q of k) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); } } x += g.advanceWidth / font.unitsPerEm * vel; if (G[j + 1]) x += font.getKerningValue(g, G[j + 1]) / font.unitsPerEm * vel; });
      for (const k of K) ven.push(k.map(q => [q[0] - (x0 + x1) / 2, q[1] + y0 + i * m.velikost * m.radky]));
    });
    return { obrys: ven, chybi };
  }

  /* ---------- přesná zkouška bodu: mřížka s počtem oběhů ve středech buněk a hranami v buňkách ---------- */
  function mrizka(smycky, bunka) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const H = [];
    for (const s of smycky) for (let i = 0; i < s.length; i++) { const p = s[i], q = s[(i + 1) % s.length]; a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); if (p[0] !== q[0] || p[1] !== q[1]) H.push(p[0], p[1], q[0], q[1]); }
    if (!H.length) return () => 0;
    const E = Float64Array.from(H), n = E.length / 4, B = Math.max(bunka || 1.2, Math.sqrt((b - a) * (d - c) / 90000)), x0 = a - B * 0.51, y0 = c - B * 0.513, sl = Math.ceil((b - x0) / B) + 1, ra = Math.ceil((d - y0) / B) + 1;
    const kos = Array.from({ length: sl * ra }, () => null), W = new Int16Array(sl * ra), pr = Array.from({ length: ra }, () => []);
    for (let e = 0; e < n; e++) {
      const ax = E[4 * e], ay = E[4 * e + 1], bx = E[4 * e + 2], by = E[4 * e + 3], i0 = Math.floor((Math.min(ax, bx) - x0) / B), i1 = Math.floor((Math.max(ax, bx) - x0) / B), j0 = Math.floor((Math.min(ay, by) - y0) / B), j1 = Math.floor((Math.max(ay, by) - y0) / B);
      for (let j = j0; j <= j1; j++) {
        let u0 = i0, u1 = i1; if (j1 > j0 && i1 > i0) { const f = y => ax + (bx - ax) * Math.min(1, Math.max(0, (y - ay) / (by - ay))), g = f(y0 + j * B), h = f(y0 + (j + 1) * B); u0 = Math.max(i0, Math.floor((Math.min(g, h) - x0) / B - 1e-6)); u1 = Math.min(i1, Math.floor((Math.max(g, h) - x0) / B + 1e-6)); }
        for (let i = u0; i <= u1; i++) (kos[j * sl + i] || (kos[j * sl + i] = [])).push(e);
        const cy = y0 + (j + 0.5) * B; if ((ay <= cy) !== (by <= cy)) pr[j].push([ax + (bx - ax) * (cy - ay) / (by - ay), by > ay ? 1 : -1]);
      }
    }
    for (let j = 0; j < ra; j++) { const q = pr[j].sort((u, v) => u[0] - v[0]); let w = 0, k = 0; for (let i = 0; i < sl; i++) { const cx = x0 + (i + 0.5) * B; while (k < q.length && q[k][0] <= cx) w += q[k++][1]; W[j * sl + i] = w; } }
    return (x, y) => {
      const i = Math.floor((x - x0) / B), j = Math.floor((y - y0) / B); if (i < 0 || j < 0 || i >= sl || j >= ra) return 0;
      const q = j * sl + i, k = kos[q]; let w = W[q]; if (!k) return w; const cx = x0 + (i + 0.5) * B, cy = y0 + (j + 0.5) * B, dx = x - cx, dy = y - cy;
      for (let z = 0; z < k.length; z++) {       // hrany, které přetne úsečka střed → bod
        const e = 4 * k[z], ax = E[e], ay = E[e + 1], bx = E[e + 2], by = E[e + 3], sa = dx * (ay - cy) - dy * (ax - cx) >= 0, sb = dx * (by - cy) - dy * (bx - cx) >= 0; if (sa === sb) continue;
        const ex = bx - ax, ey = by - ay; if ((ex * (cy - ay) - ey * (cx - ax) >= 0) === (ex * (y - ay) - ey * (x - ax) >= 0)) continue; w += sa ? -1 : 1;
      }
      return w;
    };
  }

  /* maska → funkce (x, y) → true, kde barva NEchytí. Nápis uvnitř tvaru se obrací (v bílém štítku je barevný). */
  function sestav(m, W, H, dlazdice) {
    const c = Math.cos(m.uhel * Math.PI / 180), s = Math.sin(m.uhel * Math.PI / 180), otoc = S => { const v = S.map(r => r.map(([x, y]) => [m.x + x * c - y * s, m.y + x * s + y * c])); if (!dlazdice) return v; const u = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const r of v) u.push(r.map(q => [q[0] + i * W, q[1] + j * H])); return u; };
    const A = mrizka(otoc(tvar(m))), B = mrizka(otoc(m.obrys || [])), ob = !!m.obrat;
    const f = (x, y) => { if (dlazdice) { x -= W * Math.floor(x / W); y -= H * Math.floor(y / H); } return ((A(x, y) !== 0) !== (B(x, y) !== 0)) !== ob; };
    if (m.obtah) { const r = sirkaPera(m), K = Array.from({ length: 16 }, (_, i) => [r * Math.cos(i / 16 * TAU), r * Math.sin(i / 16 * TAU)]); f.pero = (x, y) => { if (f(x, y)) return false; for (const k of K) if (f(x + k[0], y + k[1])) return true; return false; }; }
    return f;
  }
  /* okraj obtažený perem: čára (mm) podél hrany nápisu nebo tvaru po té straně, kde je barva. Holý papír se tím neubere,
     takže nápis je čitelný na světlém i tmavém vzoru */
  const sirkaPera = m => Math.min(1.6, Math.max(0.25, m.text && m.text.trim() ? m.velikost * 0.045 : Math.min(m.sirka, m.vyska) * 0.012));

  const DOST = 0.7;                               // pod touhle čitelností se nápis ve vzoru ztrácí (změřeno na všech receptech)
  /* čitelnost: u jaké části okraje masky se obě strany zřetelně liší světlostí (0…1). d = RGBA obrazu od rohu archu, mm na bod */
  function citelnost(d, w, h, mm, f) {
    const U = new Uint8Array(w * h), L = new Float32Array(w * h); let ma = 0; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (f((x + 0.5) * mm, (y + 0.5) * mm)) { U[i] = 1; ma++; } const Y = (0.2126 * (d[4 * i] / 255) ** 2.2 + 0.7152 * (d[4 * i + 1] / 255) ** 2.2 + 0.0722 * (d[4 * i + 2] / 255) ** 2.2); L[i] = 116 * Math.cbrt(Math.max(Y, 0.0089)) - 16; }
    let n = 0, dobre = 0; const zk = (a, b) => { n++; if (Math.abs(L[a] - L[b]) > 22) dobre++; };
    for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 2; x++) { const i = y * w + x; if (U[i] !== U[i + 1]) zk(i - 1, i + 2); if (U[i] !== U[i + w]) zk(i - w, i + 2 * w); }
    return n ? dobre / n : 1;
  }

  /* ---------- písma v prohlížeči ---------- */
  const PISMA = [['marcellus', 'antikva'], ['cinzel', 'římská ozdobná'], ['imfell', 'stará knižní'], ['playfairsc', 'silná knižní'], ['uncial', 'unciála'], ['pirata', 'gotická'], ['greatvibes', 'psací'], ['parisienne', 'psací s kudrlinkou'], ['pacifico', 'silné psací'], ['libsans', 'jednoduché'], ['anton', 'plakátové'], ['amatic', 'ruční']];
  const fonty = {}, cekani = {}, hotove = new Map();
  const masky = p => [p.maska].concat((p.kroky || []).filter(k => k.t === 'otisk').map(k => k.maska)).filter(Boolean);
  const chybi = p => masky(p).filter(m => m.text && m.text.trim() && !fonty[m.pismo]).map(m => m.pismo);
  const skript = u => new Promise((ok, zle) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); zle(new Error('skript ' + u)); }; document.head.append(s); });
  let knihovny = null;
  async function pismo(id) {
    if (fonty[id]) return fonty[id]; if (!PISMA.some(q => q[0] === id)) return (fonty[id] = await pismo(PISMA[0][0]));     // neznámé písmo z cizího souboru nahradí antikva
    return cekani[id] || (cekani[id] = (async () => { try { if (!knihovny) knihovny = (async () => { if (!self.opentype) await skript('lib/opentype.min.js'); if (typeof FONTY === 'undefined') await skript('fonty/fonty.js'); })().catch(e => { knihovny = null; throw e; }); await knihovny; const f = await FONTY.opentype(id); fonty[id] = f; return f; } finally { delete cekani[id]; } })());
  }
  const nacti = p => Promise.all([...new Set(chybi(p))].map(pismo));
  /* doplní do kopie projektu obrysy textu (neukládají se) */
  function dopln(p) { for (const m of masky(p)) { if (!m.text || !m.text.trim() || !fonty[m.pismo]) continue; const k = JSON.stringify([m.text, m.pismo, m.velikost, m.radky]); if (!hotove.has(k)) { if (hotove.size > 40) hotove.clear(); hotove.set(k, obrysTextu(fonty[m.pismo], m)); } m.obrys = hotove.get(k).obrys; } return p; }

  return { tvar, kontury, obrysTextu, mrizka, sestav, sirkaPera, citelnost, DOST, PISMA, masky, chybi, nacti, dopln, pismo, fonty };
});
