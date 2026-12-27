/* Kamenný pán – hotové kusy hradu (okruh hradeb, hospodářství). Používá je kampaň a bot. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, C = H.Cesty, B = H.Stavby, P = () => H.Prikazy;

  // vrcholy okruhu kolem tvrze: na každém paprsku co nejdál do r, ale jen na schůdném terénu
  function vrcholy(W, r, n, natoc) {
    const { T, D } = W, s = D.stred, v = [];
    for (let i = 0; i < n; i++) {
      const a = (natoc || 0) + i / n * 6.2832; let q = r;
      for (; q > 5; q -= 0.5) {
        let ok = true; for (let t = Math.max(3, q - 2.5); t <= q + 0.8 && ok; t += 0.7) { const c = C.bunka(s.x + Math.cos(a) * t, s.z + Math.sin(a) * t); if (!D.zaklad[c] || T.sklon[c] > 0.95 || T.povrch[c] === 3 || D.bud[c] && t > q - 0.8) ok = false; } if (ok) break;
      }
      v.push([Math.floor(s.x + Math.cos(a) * q) + 0.5, Math.floor(s.z + Math.sin(a) * q) + 0.5]);
    }
    return v;
  }
  function okruh(W, o) {                                   // {r, mat, vyska, tl, n, hotovo, stav, veze, schody} → {dily, brana, ok}
    const n = o.n || Math.max(6, Math.round(6.2832 * o.r / 7)); let nej = null;
    for (let k = 0; k < 10; k++) {
      const v = vrcholy(W, o.r - (k > 4 ? 1.5 : 0), n, k * 0.13); let chyb = 0; for (let i = 0; i < n; i++) if (B.planZdi(W, v[i], v[(i + 1) % n], o).chyba) chyb++;
      if (!nej || chyb < nej.chyb) nej = { v, chyb }; if (!chyb) break;
    }
    const v = nej.v, ids = []; let ok = true;
    for (let i = 0; i < n; i++) { const r = P().zed(W, v[i], v[(i + 1) % n], o); if (r.ok) ids.push(...r.ids); else ok = false; }
    // brána tam, kudy vede cesta od šíje; ostatní cesty se napojí
    const D = W.D, T = W.T; let br = null, nd = 1e9; const cesta = T.cesty[0] || [];
    for (const id of ids) { const s = W.S.stavby.find(q => q.id === id), L = C.delka(s); if (L < 2.6) continue; const [mx, mz] = C.stred(s); let d = 1e9; for (const c of cesta) d = Math.min(d, Math.hypot(c % N + 0.5 - mx, ((c / N) | 0) + 0.5 - mz)); if (B.planBrany(W, s).chyba) d += 50; if (d < nd) { nd = d; br = s; } }
    if (br) P().brana(W, br.id);
    const vsechny = W.S.stavby.filter(s => ids.includes(s.id));
    if (o.hotovo) for (const s of vsechny) H.Hra.dokonciHned(W, s, o.stav);
    const veze = []; if (o.veze) { const kr = Math.max(1, Math.round(n / (o.pocetVezi || 4))); for (let i = 0; i < n; i += kr) { const r = P().vez(W, v[i][0], v[i][1], o.veze); if (r.ok) { veze.push(r.ids[0]); if (o.hotovo) H.Hra.dokonciHned(W, W.S.stavby.find(s => s.id === r.ids[0]), o.stav); } } }
    C.prepocti(W);
    if (o.schody) { let i = 0; for (const s of vsechny) if (s.typ === 'zed' && i++ % 5 === 2) s.doplnky.schody = true; }
    if (o.cimburi) for (const s of vsechny) s.doplnky.cimburi = true;
    C.prepocti(W); W.verzeScena++; return { ids, brana: br && br.id, veze, ok, v };
  }
  // najde místo pro budovu co nejblíž bodu (podm = další podmínka na plán)
  function misto(W, typ, x, z, max, podm) {
    let nej = null, nd = 1e9; const [w] = B.otocena(typ, 0), kr = max > 20 ? 2 : 1;
    for (let j = -max; j <= max; j += kr) for (let i = -max; i <= max; i += kr) { const d = Math.hypot(i, j); if (d >= nd || d > max) continue; for (const rot of w === B.otocena(typ, 0)[1] ? [0] : [0, 1]) { const p = B.planBudovy(W, typ, x + i, z + j, rot); if (p.chyba || (podm && !podm(p))) continue; nd = d; nej = { x: x + i, z: z + j, rot, plan: p }; break; } }
    return nej;
  }
  const pruchod = (W, p) => { const D = W.D; for (let j = -1; j <= p.h; j++) for (let i = -1; i <= p.w; i++) if (i < 0 || j < 0 || i === p.w || j === p.h) { const c = (p.z0 + j) * N + p.x0 + i; if (D.bud[c] && (D.podleId.get(D.bud[c]) || {}).typ !== 'pole') return false; if (D.zed[c]) return false; } return true; };
  function postav(W, typ, o) {                             // {x, z, max, uvnitr, venku, hotovo, stav}
    o = o || {}; const s = W.D.stred, x = o.x === undefined ? s.x : o.x, z = o.z === undefined ? s.z : o.z; const pl = DATA.BUDOVY[typ].plocha; const jeHr = c => W.D.zed[c];
    const ohr = o.ohrada, u = p => { const c = C.bunka(p.x, p.z); if (!W.D.cena[c]) return false; if (W.D.oblast[c] !== W.D.oblast[C.nejblizsiVolna(W, s.x, s.z + 3)] && !(o.pres)) return false; if (o.uvnitr && W.D.nejUroven > 0 && W.D.uroven[c] < 1) return false; if (ohr && Math.hypot(p.x - s.x, p.z - s.z) + Math.max(p.w, p.h) / 2 > ohr) return false; if (o.venku && Math.hypot(p.x - s.x, p.z - s.z) < o.venku) return false; if (pl) return !p.b.some(jeHr); return pruchod(W, p); };
    const m = misto(W, typ, x, z, o.max || 14, u); if (!m) return null; const r = P().budova(W, typ, m.x, m.z, m.rot); if (!r.ok) return null; const st = W.S.stavby.find(q => q.id === r.ids[0]); if (o.hotovo) { H.Hra.dokonciHned(W, st, o.stav); C.prepocti(W); } return st;
  }
  function uZdroje(W, typ, o) {                            // pracoviště u nejbližší skály, rudy, lesa nebo vody
    const T = W.T, s = W.D.stred; const kandid = []; const co = DATA.BUDOVY[typ].potrebuje; o = o || {};
    if (co === 'skala' || co === 'ruda') { for (const m of T.mista) if (m.druh === (co === 'skala' ? 1 : 2)) kandid.push([m.x, m.z, Math.hypot(m.x - s.x, m.z - s.z)]); }
    else for (let a = 0; a < 32; a++) for (let d = 9; d < 40; d += 2) { const x = s.x + Math.cos(a * 0.196) * d, z = s.z + Math.sin(a * 0.196) * d; if (x < 8 || z < 8 || x > N - 8 || z > N - 8) continue; if (!W.D.cena[C.bunka(x, z)]) continue; const k = B.okoli(W, typ, x, z, 2, 2); if (k.n >= k.treba) kandid.push([x, z, d - Math.min(20, k.n * (co === 'les' ? 0.12 : 0.3))]); }
    kandid.sort((a, b) => a[2] - b[2]); for (const [x, z] of kandid.slice(0, 14)) { const r = postav(W, typ, { ...o, x, z, max: co === 'les' || co === 'voda' ? 4 : 7 }); if (r) return r; } return null;
  }
  H.Vzory = { okruh, postav, uZdroje, misto, vrcholy };
})(typeof window !== 'undefined' ? window : globalThis);
