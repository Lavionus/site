/* ============================================================
   Hodinový stroj – nářezový plán na desky (bez DOM, běží i v node).
   Díly se skládají podle skutečných obrysů, ne podle opsaných obdélníků: malé díly se vejdou i mezi ramena velkých.
   Mřížka po `B` mm: políčko dílu je obsazené, když se ho materiál dotýká, a kolem dílu se přidá okraj na nástroj. Mezi díly tak zbude vždy aspoň zadaná mezera.
   plan(M, tvary, o) → [{klic, nazev, tl, w, h, desky: [{dily: [{id, x, y, rot, tvar}], vyuziti}], nevejde: []}]
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', J = uzel ? require('./jadro.js') : window.HSTROJ, G = J.G, { TAU } = G, f = J.f, BB = 2;
  const VYCHOZI = { preW: 600, preH: 600, tvrW: 500, tvrH: 120, mezera: 5 };
  /** Do které desky díl patří: [klíč, název, tloušťka]. */
  function skupina(M, id) {
    const p = M.p, tp = M.vrstvy.tp; if (['z1', 'z2', 'z3', 'zm', 'zh', 'kr', 'ro'].includes(id)) return ['kola', 'Březová překližka', p.tK, 'pre']; if (id === 'pz' || id === 'pp') return ['platiny', 'Překližka na platiny', p.tP, 'pre'];
    if (id === 'ci' || id === 'cs') return ['cif', 'Překližka na číselník', M.vrstvy.tCif, 'pre']; if (/^n/.test(id) || id === 'ko') return ['past', 'Tvrdé dřevo na pastorky a kotvu', tp, 'tvr']; if (id === 'za') return ['za', 'Tvrdé dřevo na západku', M.pohon.tR, 'tvr']; return ['ru', 'Tvrdé dřevo na ručky', 2, 'tvr'];
  }
  const cary = t => t.prvky.filter(q => !q.txt && (!q.s || q.s === 'obrys') && (q.k || q.z)).map(q => (q.k ? G.kruh(q.k[2], 4 * Math.max(6, Math.min(40, Math.ceil(q.k[2] / 2))), q.k[0], q.k[1]) : q.b));
  /** Políčka dílu při natočení o rot čtvrtotáček: {w, h, plna: [[i, j]], x0, y0}. */
  function maska(bs, rot) {
    const c = [1, 0, -1, 0][rot], s = [0, 1, 0, -1][rot], R = bs.map(b => b.map(([x, y]) => [x * c - y * s, x * s + y * c])); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of R[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const w = Math.floor((x1 - x0) / BB) + 1, h = Math.floor((y1 - y0) / BB) + 1, m = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) { const y = y0 + (j + 0.5) * BB, X = []; for (const b of R) for (let i = 0, k = b.length - 1; i < b.length; k = i++) { const p = b[k], q = b[i]; if ((p[1] > y) !== (q[1] > y)) X.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])); } X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) for (let k = Math.max(0, Math.ceil((X[i] - x0) / BB - 0.5)); k < w && x0 + (k + 0.5) * BB <= X[i + 1]; k++) m[j * w + k] = 1; }
    for (const b of R) for (let i = 0; i < b.length; i++) { const p = b[i], q = b[(i + 1) % b.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (BB / 5))); for (let k = 0; k < n; k++) m[Math.min(h - 1, Math.floor((p[1] + (q[1] - p[1]) * k / n - y0) / BB)) * w + Math.min(w - 1, Math.floor((p[0] + (q[0] - p[0]) * k / n - x0) / BB))] = 1; }
    const plna = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (m[j * w + i]) plna.push([i, j]); return { w, h, plna, x0, y0, m };
  }
  function skladej(kusy, W, H, mezera) {
    const nx = Math.floor(W / BB), ny = Math.floor(H / BB), okr = Math.ceil(mezera / BB), rd = mezera / BB + 1.42, ri = Math.ceil(rd), kolem = [], desky = [], nevejde = []; for (let j = -ri; j <= ri; j++) for (let i = -ri; i <= ri; i++) if (i * i + j * j <= rd * rd) kolem.push([i, j]);
    const poradi = kusy.slice().sort((a, b) => b.S - a.S);
    for (const k of poradi) {
      const M4 = k.rotace.map(r => { const q = maska(k.bs, r); q.rot = r; const o = q.plna.filter(([i, j]) => !i || !j || i === q.w - 1 || j === q.h - 1 || !(q.m[j * q.w + i - 1] && q.m[j * q.w + i + 1] && q.m[(j - 1) * q.w + i] && q.m[(j + 1) * q.w + i])); q.zk = o.concat(q.plna.filter((_, i) => i % 7 === 0)).map((c, i) => [c, (i * 7919) % 1009]).sort((a, b) => a[1] - b[1]).map(c => c[0]); return q; });
      const misto = D => { let nej = null; for (const q of M4) { for (let j = okr; j + q.h <= ny - okr && (!nej || j + q.h < nej.hod); j++) { let nas = false; for (let i = okr; i + q.w <= nx - okr; i++) { let ok = true; for (const [a, b] of q.zk) if (D[(j + b) * nx + i + a]) { ok = false; break; } if (ok) { nej = { q, i, j, hod: j + q.h }; nas = true; break; } } if (nas) break; } } return nej; };
      let dal = null, D = null; for (const d of desky) if ((dal = misto(d.D))) { D = d; break; } if (!dal) { D = { D: new Uint8Array(nx * ny), dily: [], S: 0 }; dal = misto(D.D); if (!dal) { nevejde.push(k); continue; } desky.push(D); }
      const { q, i, j } = dal; for (const [a, b] of q.plna) for (const [c, d] of kolem) { const X = i + a + c, Y = j + b + d; if (X >= 0 && Y >= 0 && X < nx && Y < ny) D.D[Y * nx + X] = 1; } D.S += k.S; D.pw = Math.max(D.pw || 0, (i + q.w) * BB + mezera); D.ph = Math.max(D.ph || 0, (j + q.h) * BB + mezera); D.dily.push({ id: k.id, nazev: k.nazev, tvar: k.tvar, rot: q.rot, x: i * BB - q.x0, y: j * BB - q.y0 });
    }
    return { desky: desky.map(d => ({ dily: d.dily, vyuziti: d.S / (W * H), zabrano: [Math.min(W, Math.ceil(d.pw)), Math.min(H, Math.ceil(d.ph))] })), nevejde: nevejde.map(k => ({ id: k.id, nazev: k.nazev })) };
  }
  /** Kotva, západka a ručky z tvrdého dřeva musí ležet podélně s lety (běží po delší straně desky), jinak se v úzkém místě ulomí. */
  const podelLet = (id, b, o) => { if (!/^(ko|za|r_)/.test(id)) return [0, 1]; const x = b.map(q => q[0]), y = b.map(q => q[1]), lezi = Math.max(...x) - Math.min(...x) >= Math.max(...y) - Math.min(...y); return [lezi === (o.tvrW >= o.tvrH) ? 0 : 1]; };
  function plan(M, tvary, o) {
    o = Object.assign({}, VYCHOZI, o); const sk = new Map(); for (const t of tvary) { const [k, nazev, tl, dr] = skupina(M, t.id); if (!sk.has(k)) sk.set(k, { klic: k, nazev, tl, druh: dr, kusy: [] }); const bs = cary(t); sk.get(k).kusy.push({ id: t.id, nazev: t.nazev, tvar: t, bs, S: Math.abs(G.plocha(bs[0])) - bs.slice(1).reduce((a, b) => a + Math.abs(G.plocha(b)), 0), rotace: podelLet(t.id, bs[0], o) }); }
    return [...sk.values()].map(g => { const w = o[g.druh + 'W'], h = o[g.druh + 'H'], r = skladej(g.kusy, w, h, o.mezera); return { klic: g.klic, nazev: g.nazev, tl: g.tl, w, h, desky: r.desky, nevejde: r.nevejde }; });
  }
  /** Díl umístěný na desce: prvky posunuté a otočené (y nahoru, levý dolní roh desky = 0; 0). */
  function naDesce(d, vse) { const c = [1, 0, -1, 0][d.rot], s = [0, 1, 0, -1][d.rot], u = ([x, y]) => [x * c - y * s + d.x, x * s + y * c + d.y]; return d.tvar.prvky.filter(q => !q.txt && (vse || !['osa', 'pomocna'].includes(q.s))).map(q => (q.k ? { k: [...u(q.k), q.k[2]], s: q.s } : { b: q.b.map(u), z: q.z, s: q.s })); }
  /** Celá deska jako jeden tvar (DXF, SVG): obrys desky je pomocná čára. */
  const deskaTvar = (g, i) => ({ id: g.klic + (i + 1), nazev: `${g.nazev} ${f(g.tl)} mm – deska ${i + 1}`, prvky: [{ b: [[0, 0], [g.w, 0], [g.w, g.h], [0, g.h]], z: true, s: 'pomocna' }].concat(...g.desky[i].dily.map(d => naDesce(d))) });
  const API = { VYCHOZI, skupina, plan, naDesce, deskaTvar, cary, TAU }; if (uzel) module.exports = API; else window.HSTROJ_N = API;
})();
