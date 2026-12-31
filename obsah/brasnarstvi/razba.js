/* brasnarstvi/razba.js – monogram a zdobení okraje (bez DOM, jde i v node).
   BRASNA_RAZBA.pridej(r, font?) doplní r.razba = {dil, text: [oblasti znaků], linka: [prstence], razidla: [mnohoúhelníky], vel, sirka} a hlášení. Souřadnice dílu, pohled na líc.
   BRASNA_RAZBA.dily(r) → díly, na které jde razit, doporučený první */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY, PIS = uzel ? require('../papir2d/pismo.js') : window.PAPIR_PISMO, J = uzel ? require('./jadro.js') : window.BRASNA, cz = J.cz;
  const id = (r, k) => r.dily.find(d => d.id === k);
  /** Doporučené místo: díl, který je na hotovém výrobku vidět, a obdélník, ve kterém se zadává poloha v procentech. */
  function misto(r) {
    const k = r.druh, pas = d => { // pásek: nejdelší úsek mezi děrami, šitím a ohyby; kousek za poslední dírkou jen z nouze
      const X = [...d.diry.map(q => q[0]), ...d.kruhy.flatMap(q => [q[0] - q[2] / 2, q[0] + q[2] / 2]), ...d.ohyby.map(q => q[0])].sort((a, b) => a - b); let nej = null; for (let i = 1; i < X.length; i++) if (!nej || X[i] - X[i - 1] > nej[1] - nej[0] + 1e-6) nej = [X[i - 1], X[i]]; return nej && nej[1] - nej[0] > 12 ? [nej[0] + 3, d.obal[1], nej[1] - 3, d.obal[3]] : d.obal; };
    if (k === 'penezenka' || k === 'sesit') { const d = id(r, 'vnejsi'); return [d, [Math.max(...d.ohyby.map(o => o[0])), d.obal[1], d.obal[2], d.obal[3]]]; }
    if (k === 'zapisnik') { const d = id(r, 'obal'); return [d, [Math.max(...d.ohyby.map(o => o[0])), d.obal[1], d.obal[2], d.obal[3]]]; }
    if (k === 'karty') { const V = r.dily.filter(d => /^p\d/.test(d.id)); const d = V[V.length - 1] || id(r, 'predni'); return [d, d.obal]; }
    if (/^(telefon|bryle|taska)$/.test(k)) { const z = id(r, 'zadni') || id(r, 'telo'); if (r.p[k].klopa && z.ohyby.length > 1) { const yk = Math.min(...z.ohyby.map(o => o[1])); return [z, [z.obal[0], z.obal[1], z.obal[2], yk]]; } }
    if (k === 'opasek') { const d = id(r, 'pas'); return [d, pas(d)]; } if (/^(popruh|hodinky)$/.test(k)) { const d = id(r, 'delsi') || id(r, 'pas'); return [d, pas(d)]; } if (/^(obojek|voditko)$/.test(k)) { const d = id(r, 'pas'); return [d, pas(d)]; }
    if (k === 'klicenka') { const d = id(r, 'pasek'); if (d) return [d, [d.obal[0], d.ohyby[1][1], d.obal[2], d.obal[3]]]; }   // rameno za ohybem kolem kroužku
    // přeložené pouzdro na nůž: mezi ohybem a švem v horní polovině, kde je čepel nejširší
    const t = id(r, 'telo'); if (t && k === 'nuz') { const x0 = t.ohyby[1][0], B = r.sevy.find(v => v.id === 'obvod').cleny.flatMap(m => (m.dil === 'telo' ? m.b : [])).filter(b => b[0] > x0), y1 = Math.max(...B.map(b => b[1])), H = B.filter(b => b[1] <= y1 * 0.5); return [t, [x0, 0, Math.min(...(H.length ? H : B).map(b => b[0])), y1]]; }
    if (t) return [t, [t.obal[0], Math.max(...t.ohyby.map(o => o[1])), t.obal[2], t.obal[3]]];
    const d = id(r, 'predni') || (k === 'vlastni' && r.dily[r.dily.length - 1]) || id(r, 'lic') || r.dily[0]; return [d, d.obal];
  }
  const dily = r => { if (!r.dily.length) return []; const [d] = misto(r); return [d, ...r.dily.filter(x => x !== d && !x.ztencit && !/^klinek/.test(x.id))]; };
  const vzdal = (x, y, r) => { let m = Infinity; for (let k = 0, l = r.length - 1; k < r.length; l = k++) { const a = r[l], e = r[k], dx = e[0] - a[0], dy = e[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy)); } return m; };
  /** Úhel, při kterém text na hotovém výrobku stojí hlavou nahoru (0, 90, 180, 270°). */
  function svisle(d, x, y) { const u = 1, A = d.poza(x, y, d.t, u), X = d.poza(x + 0.1, y, d.t, u), Y = d.poza(x, y + 0.1, d.t, u); let nej = 0, m = -Infinity; for (const a of d.smer ? (d.obal[3] - d.obal[1] > d.obal[2] - d.obal[0] ? [90, 270] : [0, 180]) : [0, 90, 180, 270]) { const s = Math.sin(a * Math.PI / 180), c = Math.cos(a * Math.PI / 180), n = s * (X[1] - A[1]) - c * (Y[1] - A[1]); if (n > m + 1e-4) { m = n; nej = a; } } return nej; }
  /** Zakrývá některé z míst na líci jiný díl hotového výrobku? */
  function zakryto(r, d, mista) { const M = mista.filter(([x, y]) => Q.uvnitr(d.O, x, y)).map(([x, y]) => { const A = d.poza(x, y, d.t, 1); return { A, n: d.poza(x, y, d.t + 1, 1).map((v, i) => v - A[i]) }; }); for (const e of r.dily) { if (e === d || /^poutko/.test(e.id) && e.obal[3] - e.obal[1] < 30) continue; const b = e.obal, kx = Math.max(2, (b[2] - b[0]) / 60), ky = Math.max(2, (b[3] - b[1]) / 60); for (let i = b[0] + 1; i < b[2]; i += kx) for (let j = b[1] + 1; j < b[3]; j += ky) { const P = e.poza(i, j, e.t / 2, 1); for (const { A, n } of M) { const w = [P[0] - A[0], P[1] - A[1], P[2] - A[2]], z = w[0] * n[0] + w[1] * n[1] + w[2] * n[2]; if (z > 0.1 && z < 45 && Math.hypot(w[0] - z * n[0], w[1] - z * n[1], w[2] - z * n[2]) < Math.max(kx, ky) * 0.75 && Q.uvnitr(e.O, i, j)) return e; } } } return null; }
  /** Pásy dílu, které jsou na hotovém výrobku v těsném ohybu (poloměr pod 20 mm): [osa 0 = x | 1 = y, od, do]. */
  function ohnute(d) { const V = []; for (const osa of [0, 1]) { const o = d.ohyby.filter(q => Math.abs(q[osa] - q[osa + 2]) < 0.01).map(q => [q[osa], (q[1 - osa] + q[3 - osa]) / 2]).sort((a, b) => a[0] - b[0]), nor = (a, b) => { const X = osa ? [b, a] : [a, b], A = d.poza(X[0], X[1], 0, 1), B = d.poza(X[0], X[1], 1, 1); return B.map((v, i) => v - A[i]); };
    for (let i = 1; i < o.length; i++) { const a = o[i - 1], b = o[i], l = b[0] - a[0]; if (l < 0.01) continue; let u = 0; for (let k = 0; k < 6; k++) { const p = nor(a[0] + l * (k + 0.02) / 6, a[1]), q = nor(a[0] + l * (k + 0.98) / 6, a[1]); u += Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))); } if (u / l > 0.05) V.push([osa, a[0], b[0]]); } } return V; }
  function pridej(r, font) {
    const p = r.p.razba, H = r.hlaseni, q = r.p[r.druh]; if (!r.dily.length || !p || !p.text && p.bordura === 'zadna') return r;
    const [dop, obd] = misto(r), d = r.dily.find(x => x.id === p.dil) || dop, R = d === dop ? obd : d.obal, V = (r.razba = { dil: d.id, text: [], linka: [], razidla: [], vel: p.vel, sirka: 0, R }), diry = d.diry.concat(d.kruhy.map(k => [k[0], k[1], null, null, 'kruh', k[2] / 2])), hlas = (uroven, text, pole, oprava) => H.push({ uroven, text, pole, oprava });
    if (p.text && font) {
      const zak = ohnute(d), mista = [], pt = d.diry.filter(h => h[4] === 'druk' || h[4] === 'nyt').map(h => [h[0], h[1], h[4] === 'druk' ? 6.5 : 4.5]);   // hlavička druku a nýtu
      for (const h of d.kruhy) mista.push([h[0], h[1], h[2] / 2]); mista.push(...pt); for (const v of r.sevy) if (v.typ === 'nit') for (const m of v.cleny) if (m.dil === d.id) { // celá čára stehu, ne jen díry
        const B = v.uzavreny && m.b.length === v.n ? m.b.concat([m.b[0]]) : m.b; B.forEach((b, i) => { mista.push([b[0], b[1], 0]); const e = B[i + 1]; if (!e) return; const n = Math.ceil(Math.hypot(e[0] - b[0], e[1] - b[1])); for (let k = 1; k < n; k++) mista.push([b[0] + (e[0] - b[0]) * k / n, b[1] + (e[1] - b[1]) * k / n, 0]); }); }
      const sazba = (vel, x = p.x, y = p.y, uhel = p.uhel) => { const T = PIS.obrys(font, p.text, vel), b = Q.obal(T.znaky.flatMap(z => z.O)), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, cx = R[0] + (R[2] - R[0]) * x / 100, cy = R[1] + (R[3] - R[1]) * y / 100, uh = svisle(d, cx, cy) + uhel, a = uh * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), na = (u, v) => [cx + u * co - v * si, cy + u * si + v * co], w = b[2] - b[0], h = b[3] - b[1];
        return { O: T.znaky.map(z => z.O.map(o => o.map(q => na(q[0] - mx, q[1] - my)))), w, h, uh, body: [na(0, 0), na(-w / 2, 0), na(w / 2, 0), na(0, -h / 2), na(0, h / 2)], prazdny: !T.znaky.length }; };
      // volno od kraje, děr, stehů a otvorů; záporné = zasahuje
      const volno = (S, staci = -Infinity) => { let m = Infinity;   // staci: pod touhle hodnotou už na přesném čísle nezáleží
        const B = Q.obal(S.O.flat()), daleko = (x, y) => Math.hypot(Math.max(B[0] - x, 0, x - B[2]), Math.max(B[1] - y, 0, y - B[3])), kPismenu = (x, y) => { let v = Infinity; for (const z of S.O) { let w = Infinity; for (const o of z) w = Math.min(w, vzdal(x, y, o)); v = Math.min(v, Q.uvnitr(z, x, y) ? -w : w); } return v; };
        for (const z of S.O) for (const o of z) for (const [x, y] of o) { let v = vzdal(x, y, d.O[0]); if (!Q.uvnitr([d.O[0]], x, y)) v = -v; for (const e of d.O.slice(1)) v = Math.min(v, (Q.uvnitr([e], x, y) ? -1 : 1) * vzdal(x, y, e)); m = Math.min(m, v); if (m < staci) return m; }
        for (const o of d.O) for (const [x, y] of o) if (daleko(x, y) < m) m = Math.min(m, kPismenu(x, y)); if (m < staci) return m; for (const h of mista) if (daleko(h[0], h[1]) - h[2] < m) { m = Math.min(m, kPismenu(h[0], h[1]) - h[2]); if (m < staci) return m; } return m; };
      const pres = S => { const B = Q.obal(S.O.flat()); return zak.some(([o, a, b]) => B[o] < b && B[o + 2] > a) || d.ohyby.some(([x1, y1, x2, y2]) => (Math.abs(x1 - x2) < 0.01 ? B[0] < x1 && B[2] > x1 && B[1] < Math.max(y1, y2) && B[3] > Math.min(y1, y2) : B[1] < y1 && B[3] > y1 && B[0] < Math.max(x1, x2) && B[2] > Math.min(x1, x2))); };
      const S = sazba(p.vel); if (S.prazdny) hlas('chyba', 'Tohle písmo zadané znaky nemá.', ['razba.text']); else {
        V.text = S.O; V.sirka = S.w; V.vyska = S.h; V.uhel = S.uh; V.volno = volno(S); const zle = s => pres(s) || volno(s, 1.5) < 1.5;
        /** Největší výška do zadané, která se na místo vejde (aspoň 3 mm), jinak 0. */
        const vejde = (...kde) => { if (!zle(sazba(p.vel, ...kde))) return p.vel; let a = 0, b = p.vel; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (zle(sazba(m, ...kde))) b = m; else a = m; } const n = Math.floor(a * 10 + 1e-6) / 10; return n >= 3 && !zle(sazba(n, ...kde)) ? n : 0; };
        const z = zakryto(r, d, S.body);
        if (zle(S)) { const n = vejde(p.x, p.y, p.uhel), jinde = p.x !== 50 || p.y !== 50 || p.uhel, m = jinde ? vejde(50, 50, 0) : 0, doprostred = m > n * 1.5 && (z || !zakryto(r, d, sazba(m, 50, 50, 0).body)); hlas('varovani', pres(S) ? 'Monogram jde přes ohyb.' : 'Monogram zasahuje do švu, otvoru nebo kraje.', ['razba.vel', 'razba.x', 'razba.y'], doprostred ? { text: m < p.vel ? `Doprostřed, výška ${cz(m, 1)} mm` : 'Vrátit doprostřed', zmeny: Object.assign({ 'razba.x': 50, 'razba.y': 50, 'razba.uhel': 0 }, m < p.vel ? { 'razba.vel': m } : {}) } : n ? { text: `Zmenšit na ${cz(n, 1)} mm`, pole: 'razba.vel', hodnota: n } : undefined); }
        if (z) hlas('info', 'Na hotovém výrobku monogram zakryje jiný díl.', ['razba.dil', 'razba.y']);
      }
    }
    if (p.bordura !== 'zadna') {
      const od = q.kraj + p.odsun, M = Q.kusy(Q.odsad([d.O[0]], -od - (p.bordura === 'razidlo' ? p.razidlo / 2 : 0), true)); if (!M.length || M[0].plocha < 60) hlas('varovani', 'Díl je na zdobení okraje úzký.', ['razba.odsun', 'razba.razidlo', 'razba.dil'], { text: 'Bez zdobení okraje', pole: 'razba.bordura', hodnota: 'zadna' }); else for (const m of M) {
        const O = m.obrys.concat([m.obrys[0]]); if (p.bordura === 'linka') { V.linka.push(m.obrys); continue; }
        const f = J.podelCary(O), n = Math.max(1, Math.floor(f.L / (p.razidlo * 1.05))); for (let i = 0; i < n; i++) { const [x, y, a] = f(f.L * i / n), s = p.razidlo / 2; if (diry.some(h => Math.hypot(h[0] - x, h[1] - y) < s + (h[5] || 0) + 0.8)) continue; if (d.O.slice(1).some(e => vzdal(x, y, e) < s + 0.8 || Q.uvnitr([e], x, y))) continue; if (V.razidla.some(z => Math.hypot(z.x - x, z.y - y) < p.razidlo * 0.98)) continue; V.razidla.push({ x, y, a, s }); }
      }
      if (V.linka.length) { let m = Infinity; for (const L of V.linka) for (const h of diry) m = Math.min(m, vzdal(h[0], h[1], L) - (h[5] || 0)); if (m < 1) hlas('info', 'Linka jde přes díry. U nich ji vynechte.', ['razba.odsun']); }
      if (V.razidla.length) hlas('ok', `Razidlo ${cz(p.razidlo, 1)} mm přijde kolem okraje ${V.razidla.length}×.`);
    }
    return r;
  }
  /** Obrys otisku razidla: kosočtverec s výřezem, jen jako značka polohy a směru. */
  const razidlo = z => [[1, 0], [0, 0.72], [-1, 0], [0, -0.72]].map(([x, y]) => [z.x + z.s * (x * Math.cos(z.a) - y * Math.sin(z.a)), z.y + z.s * (x * Math.sin(z.a) + y * Math.cos(z.a))]);
  /** Všechny plochy, které se v 3D i na výkrese kreslí tmavě. */
  const plochy = r => (r.razba ? r.razba.text.concat(r.razba.razidla.map(z => [razidlo(z)])) : []);
  const API = { pridej, dily, misto, plochy, razidlo, vzdal: vzdal }; if (uzel) module.exports = API; else window.BRASNA_RAZBA = API;
})();
