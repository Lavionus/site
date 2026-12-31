/* ============================================================
   Hodinový stroj – živý náhled na plátně.
   Kreslí tytéž obrysy, které jdou do šablon a do měření; natočení bere z HSTROJ.stav().
   HSTROJ_NAHLED(platno) → {model(M), krok(sim), pohled, vrstvy, rozlozit, stav, …}
   Rozložení do hloubky je kosoúhlé promítání: díl v hloubce z se posune o z · (sx, sy).
   ============================================================ */
(function () {
  'use strict';
  const J = window.HSTROJ, G = J.G, V = window.HSTROJ_V, { TAU, ST } = G;
  const BARVY = { kolo: '#d8b27c', past: '#9c5f35', krok: '#cf9450', kotva: '#7d4325', rohatka: '#b0743c', zapadka: '#8a4a28', buben: '#c29a63', platina: '#e4cda0', kyvadlo: '#c79a5e', cifernik: '#f4ead0' };
  const KOV = '#c9ccd2', KOVT = '#6f757f', MOSAZ = '#d9b04c';

  window.HSTROJ_NAHLED = function (cv) {
    const ctx = cv.getContext('2d'), N = { M: null, sim: 0, rezim: 'stroj', vyber: null, roz: 0, v: { cif: true, prusvit: true, predni: false, zadni: true, ruc: true, pop: false, skrin: false }, skrin: null, zvednuto: 0, okno: { x: 0, y: 0, k: 2 }, posun: 0 };
    let W = 0, H = 0, dpr = 1, vz = {}, polozky = [];
    const cesta = (bs, diry = []) => { const p = new Path2D(); for (const b of bs) { b.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); } for (const [x, y, r] of diry) { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); p.closePath(); } return p; };
    /* letokruhy: jemný vzor, který se točí s dílem */
    function drevo(barva) {
      if (vz[barva]) return vz[barva]; const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = barva; x.fillRect(0, 0, 512, 512); let s = 7; const nah = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 90; i++) { const y = nah() * 512, a = 2 + nah() * 6; x.strokeStyle = nah() < 0.6 ? `rgba(70,35,10,${0.05 + nah() * 0.1})` : `rgba(255,240,210,${0.05 + nah() * 0.1})`; x.lineWidth = 0.6 + nah() * 2.6; for (const d of [-512, 0, 512]) { x.beginPath(); for (let u = 0; u <= 512; u += 32) x.lineTo(u, y + d + a * Math.sin(TAU * u / 512 + i)); x.stroke(); } }
      const p = ctx.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(0.36)); return vz[barva] = p;
    }
    const tmavsi = (h, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

    N.model = M => {
      N.M = M; polozky = []; const O = M.osy, p = M.p, Z = M.vrstvy, pr = (id, nazev, barva, bs, diry, z0, z1, x, y, uhel, o) => polozky.push(Object.assign({ id, nazev, barva, cesta: cesta(bs, diry), z0, z1, x, y, uhel, r: Math.max(...bs[0].map(q => Math.hypot(q[0], q[1]))) }, o));
      const vr = (z, t) => [z - t / 2, z + t / 2];
      for (const k of M.kola) pr(k.id, k.nazev, /^n/.test(k.id) ? BARVY.past : BARVY.kolo, [k.b, ...k.vyrezy], [[0, 0, k.otvor / 2], ...(k.dirky || [])], ...vr(k.zs, k.t), ...O[k.i], s => (k.id === 'zh' ? s.hodinova : s.hridele[k.i]) + k.faze, { ruc: ['nc', 'zm', 'nm', 'zh'].includes(k.id) });
      const c = M.krokKolo, K = M.krok; pr('kr', c.nazev, BARVY.krok, [c.b, ...c.vyrezy], [[0, 0, c.otvor / 2]], ...vr(c.zs, c.t), ...O[3], s => -(K.psiA + s.theta)); pr('ko', 'Kotva', BARVY.kotva, [K.kotva], [[0, 0, p.hridel / 2]], ...vr(Z.krok, Z.tp), ...O[4], s => -s.alfa);
      const R = M.rohatka, hu = M.pohon.huygens, nat = () => N.zvednuto * M.pohon.previs / (p.buben + p.snura / 2);   // nat = o kolik se při natahování otočil buben nebo natahovací kladka po směru hodin
      pr('ro', 'Rohatka', BARVY.rohatka, [R.b], [[0, 0, p.hridel / 2]], ...Z.poh.rohatka, ...O[0], s => (hu ? 0 : s.hridele[0] + M.kola[0].faze) - nat()); pr('za', 'Západka', BARVY.zapadka, [R.zapadka], [[...R.cep, 2]], ...Z.poh.rohatka, ...O[0], s => (hu ? 0 : s.hridele[0] + M.kola[0].faze));
      if (hu) { const kl = (id, n, z, u) => { pr(id, n, BARVY.buben, [G.kruh(M.pohon.rCelo, 72)], [[0, 0, p.hridel / 2], [p.buben * 0.6, 0, 2]], z[0], z[1], ...O[0], u); }; kl('nk', 'Natahovací kladka', Z.poh.natah, () => -nat()); kl('bu', 'Hnací kladka', Z.poh.hnaci, s => s.hridele[0]); }
      else { pr('bu', 'Buben', BARVY.buben, [G.kruh(p.buben, 72)], [[0, 0, p.hridel / 2]], ...Z.poh.buben, ...O[0], s => s.hridele[0] - nat()); pr('bu', 'Buben', BARVY.buben, [G.kruh(M.pohon.rCelo, 72)], [[0, 0, p.hridel / 2]], ...Z.poh.celo, ...O[0], s => s.hridele[0] - nat()); }
      for (const [id, n, P, z] of [['pz', 'Zadní platina', M.platiny.zadni, -p.tP], ['pp', 'Přední platina', M.platiny.predni, Z.H]]) pr(id, n, BARVY.platina, [P.b, ...P.vyrezy], P.diry.map(d => [d.x, d.y, d.d / 2]), z, z + p.tP, 0, 0, () => 0, { platina: id });
      const C = V.cifernik(M), ci = C.vnitrni ? [[0, 0, C.vnitrni]] : [[0, 0, p.hridel / 2 + 6]]; if (C.klic && !C.vnitrni) ci.push([C.klic.x, C.klic.y, C.klic.r]);
      N.cif = C; N.cifPlne = cesta(C.plne.length ? C.plne : [[[0, 0]]]); pr('ci', 'Číselník', BARVY.cifernik, [G.kruh(C.r, 180)], ci, Z.cif, Z.cif + Z.tCif, 0, 0, () => 0, { cif: true });
      const ru = N.ru = V.rucky(M), zc = Z.cif + Z.tCif; pr('ru', 'Hodinová ručka', '#3a2a20', [ru.hodinova.b], [[0, 0, ru.hodinova.otvor / 2]], zc + 4, zc + 6, 0, 0, () => N.uhelH(), { rucka: 1 }); pr('ru', 'Minutová ručka', '#3a2a20', [ru.minutova.b], [[0, 0, ru.minutova.otvor / 2]], zc + 8, zc + 10, 0, 0, () => N.uhelM(), { rucka: 1 }); if (M.sekundovka) pr('ru', 'Sekundová ručka', '#a33025', [ru.sekundova.b], [[0, 0, ru.sekundova.otvor / 2]], zc + 0.5, zc + 2, ...O[3], () => -TAU * N.casDne() / 60, { rucka: 1 });
      // hřídele rozdělené na úseky, aby se správně překrývaly s koly
      const rezy = [...new Set(polozky.flatMap(q => [q.z0, q.z1]))].sort((a, b) => a - b);
      const hrid = (i, z0, z1, d, barva) => { const v = [z0, ...rezy.filter(z => z > z0 + 0.01 && z < z1 - 0.01), z1]; for (let j = 0; j < v.length - 1; j++) polozky.push({ hridel: 1, z0: v[j], z1: v[j + 1], x: O[i][0], y: O[i][1], d, barva }); };
      hrid(0, -p.tP, hu ? Z.H + p.tP : Z.cif + Z.tCif, p.hridel, KOV); hrid(1, -p.tP, Z.konec, p.hridel, KOV); hrid(2, -p.tP, Z.H + p.tP, p.hridel, KOV); hrid(3, -p.tP, M.sekundovka ? Z.sekunda : Z.H + p.tP, p.hridel, KOV); hrid(4, -p.tP - 25, Z.H + p.tP, p.hridel, KOV); hrid(5, Z.H, Z.ruc2 + Z.tp / 2, p.hridel, KOV);
      const vs = [0, ...rezy.filter(z => z > 0 && z < Z.H), Z.H]; for (const s of M.platiny.sloupky) for (let j = 0; j < vs.length - 1; j++) polozky.push({ hridel: 1, sloupek: 1, z0: vs[j], z1: vs[j + 1], x: s[0], y: s[1], d: 12, barva: BARVY.past });
      for (const s of M.platiny.cifSloupky.concat(M.platiny.sekSloupky)) polozky.push({ hridel: 1, sloupek: 1, cs: 1, z0: Z.H + p.tP, z1: Z.cif, x: s[0], y: s[1], d: J.SLOUPEK_C, barva: BARVY.past }); if (M.platiny.konec) polozky.push({ hridel: 1, cep: 1, z0: -p.tP, z1: Z.poh.stred + 6, x: M.platiny.konec[0], y: M.platiny.konec[1], d: 6, barva: KOV });
      polozky.sort((a, b) => a.z0 + a.z1 - b.z0 - b.z1 || (a.hridel ? 1 : 0) - (b.hridel ? 1 : 0));
    };
    N.zaklad = 0;   // čas dne (s) při sim = 0
    N.stroj = () => J.stav(N.M, N.sim); N.casDne = () => N.zaklad + J.stav(N.M, N.sim).cas; N.uhelM = () => -TAU * (N.casDne() / 3600 % 1); N.uhelH = () => -TAU * (N.casDne() / 43200 % 1);

    N.velikost = () => { const r = cv.getBoundingClientRect(); dpr = Math.min(2.5, window.devicePixelRatio || 1) * (N.mer || 1); W = r.width; H = r.height; const w = Math.max(1, Math.round(W * dpr)), h = Math.max(1, Math.round(H * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
    /** Srovná výřez: 'stroj' = kola a platiny, 'cele' = i kyvadlo a závaží, 'krok' = krokové kolo a kotva. */
    N.srovnej = co => {
      const M = N.M; if (!M) return; const O = M.osy, p = M.p, ky = M.kyvadlo; let b;
      if (N.rezim === 'krok') b = [-Math.max(p.R, M.krok.dosah) - 6, O[3][1] - p.R * (W > H ? 0.35 : 1) - 4, Math.max(p.R, M.krok.dosah) + 6, O[4][1] + p.hridel / 2 + 18];
      else { b = M.platiny.bb.slice(); b = [b[0] - 18, b[1] - 24, b[2] + 18, b[3] + 24]; for (const [i, P] of [[0, M.P1], [1, M.P2], [2, M.P3]]) { const r = P.kolo.ra + 6; b = [Math.min(b[0], O[i][0] - r), Math.min(b[1], O[i][1] - r), Math.max(b[2], O[i][0] + r), Math.max(b[3], O[i][1] + r)]; } if (N.v.cif) { const r = p.cifernik / 2 + 6; b = [Math.min(b[0], -r), Math.min(b[1], -r), Math.max(b[2], r), Math.max(b[3], r)]; }
        if (co === 'cele') { b[1] = Math.min(b[1], M.zavesy.yDole - M.zavesy.h - 20, ky.chyba ? 0 : O[4][1] + 20 - ky.delkaTyce - 20); const K = N.skrin; if (K && N.v.skrin) b = [Math.min(b[0], K.x0 - K.tS - 10), Math.min(b[1], K.y1 + K.tS - K.vyska - 10), Math.max(b[2], K.x1 + K.tS + 10), Math.max(b[3], K.y1 + K.tS + 10)]; }
        const S = N.sklon(), za = -p.tP - 25, zb = M.vrstvy.konec; b = [b[0] + Math.min(S[0] * za, 0), b[1] + Math.min(0, S[1] * za), b[2] + S[0] * zb, b[3] + S[1] * zb]; }
      const lem = N.rezim === 'krok' ? 1.03 : 1.04; N.okno.k = Math.max(0.05, Math.min(W / (b[2] - b[0]), (H - (N.pata || 0)) / (b[3] - b[1])) / lem); N.okno.x = (b[0] + b[2]) / 2; N.okno.y = (b[1] + b[3]) / 2 - (N.pata || 0) / 2 / N.okno.k; N.sam = co || 'stroj';
    };
    N.sklon = () => [N.roz * 3.2, N.roz * 1.1];
    N.zoom = (q, px, py) => { const o = N.okno, x = px == null ? W / 2 : px, y = py == null ? H / 2 : py, X = o.x + (x - W / 2) / o.k, Y = o.y - (y - H / 2) / o.k; o.k = Math.max(0.05, Math.min(60, o.k * q)); o.x = X - (x - W / 2) / o.k; o.y = Y + (y - H / 2) / o.k; N.sam = ''; };
    N.tahni = (dx, dy) => { N.okno.x -= dx / N.okno.k; N.okno.y += dy / N.okno.k; N.sam = ''; };
    const viditelna = q => !(q.cs && !(N.v.cif && (N.v.predni || N.roz > 0.01))) && !(q.cif && !N.v.cif) && !(q.platina === 'pp' && !N.v.predni) && !(q.platina === 'pz' && !N.v.zadni) && !(q.ruc && !N.v.ruc) && !(q.rucka && !N.v.cif) && !(N.rezim === 'krok' && !['kr', 'ko'].includes(q.id) && !q.hridel) && !(N.rezim === 'krok' && q.hridel && (q.sloupek || q.cep || q.y < N.M.osy[3][1] - 0.01 || q.x !== 0));
    /** Díl pod kurzorem (nejblíž k divákovi). */
    N.trefa = (px, py) => { if (!N.M) return null; let cif = null; const o = N.okno, X = o.x + (px - W / 2) / o.k, Y = o.y - (py - H / 2) / o.k, S = N.sklon(), s = N.stroj(); for (let i = polozky.length - 1; i >= 0; i--) { const q = polozky[i]; if (q.hridel || !viditelna(q)) continue; const x = X - q.x - S[0] * q.z1, y = Y - q.y - S[1] * q.z1, a = -q.uhel(s), c = Math.cos(a), d = Math.sin(a); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const t = ctx.isPointInPath(q.cesta, x * c - y * d, x * d + y * c, 'evenodd'); ctx.restore(); if (t && q.cif && N.v.prusvit) cif = q; else if (t) return q; } return cif; };   // průsvitným číselníkem se vybírá skrz

    function kyvadlo(s, S) {
      const M = N.M, p = M.p, ky = M.kyvadlo, z = -p.tP - 18; if (ky.chyba) return; const [x, y] = M.osy[4]; ctx.save(); ctx.translate(x + S[0] * z, y + S[1] * z); ctx.rotate(-s.alfa);
      ctx.fillStyle = drevo(['ocel', 'invar', 'hlinik'].includes(p.tyc) ? KOV : p.tyc === 'mosaz' ? MOSAZ : p.tyc === 'uhlik' ? '#3c3f45' : BARVY.kyvadlo); ctx.strokeStyle = 'rgba(40,20,5,.55)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.rect(-p.tycS / 2, 20 - ky.delkaTyce, p.tycS, ky.delkaTyce); ctx.fill(); ctx.stroke();
      const r = p.cockaD / 2, g = ctx.createRadialGradient(-r * 0.35, -ky.x + r * 0.35, r * 0.05, 0, -ky.x, r); g.addColorStop(0, '#fff3c4'); g.addColorStop(0.35, '#e2bb58'); g.addColorStop(1, '#8c6420'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -ky.x, r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = MOSAZ; ctx.fillRect(-6, -ky.x - r - 7, 12, 6); ctx.restore();
    }
    /** O kolik mm závaží kleslo od posledního natažení (když dojde dolů, začne zase nahoře). */
    N.klesl = s => { const M = N.M, p = M.p, d = s.hridele[0] * (p.buben + p.snura / 2) / M.pohon.previs - N.zvednuto; return ((d % p.draha) + p.draha) % p.draha; };
    function zavazi(s, S) {
      const M = N.M, p = M.p, [bx, by] = M.osy[0], rl = p.buben + p.snura / 2, kl = N.klesl(s), hu = M.pohon.huygens, Q = Object.assign({}, M.zavesy, { z: M.zavesy.zHore + (M.zavesy.zDole - M.zavesy.zHore) * kl / p.draha });
      const cara = (x0, y0, x1, y1, z) => { const c = [x0 + bx + S[0] * z, y0 + S[1] * z, x1 + bx + S[0] * z, y1 + S[1] * z]; ctx.lineCap = 'round'; ctx.strokeStyle = '#6b5a3c'; ctx.lineWidth = p.snura + 0.8; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); ctx.stroke(); ctx.strokeStyle = '#e9dcbd'; ctx.lineWidth = p.snura; ctx.stroke(); };
      const teleso = (q, y) => { const x = q.x + bx + S[0] * Q.z, Y = y + S[1] * Q.z, g = ctx.createLinearGradient(x - q.r, 0, x + q.r, 0); g.addColorStop(0, '#5d636c'); g.addColorStop(0.3, '#d6dae0'); g.addColorStop(1, '#4a4f57'); ctx.fillStyle = g; ctx.fillRect(x - q.r, Y - q.h, 2 * q.r, q.h); ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 0.8; ctx.strokeRect(x - q.r, Y - q.h, 2 * q.r, q.h); };
      const kladka = (x, y, w) => { const X = x + bx + S[0] * Q.z, Y = y + S[1] * Q.z; ctx.fillStyle = drevo(BARVY.past); ctx.strokeStyle = 'rgba(40,20,5,.6)'; ctx.lineWidth = 0.8; ctx.beginPath(); if (w) ctx.rect(X - w / 2, Y - Q.rk, w, 2 * Q.rk); else ctx.arc(X, Y, Q.rk, 0, TAU); ctx.fill(); ctx.stroke(); };
      const y = Q.y - kl;
      if (hu) for (const [q, yy] of [[Q.protiz, Q.protiz.yDole + kl], [Q, y]]) { const c = yy + Q.rk + 6; for (const z of M.vrstvy.poh.lana.slice().reverse()) cara(q.x, by, q.x, c, z); kladka(q.x, c, 0.8 * M.pohon.sirK); cara(q.x, c - Q.rk, q.x, yy, Q.z); teleso(q, yy); }
      else if (M.pohon.previs === 2) { const c = y + Q.rk + 6; cara(-rl, by, -rl, c, Q.z); cara(Q.konec[0], Q.konec[1], -rl - 2 * Q.rk, c, Q.z); kladka(Q.x, c, 0); cara(Q.x, c, Q.x, y, Q.z); teleso(Q, y); }
      else { cara(-rl, by, -rl, y, Q.z); teleso(Q, y); }
    }
    /** Skříň: záda a vnitřní stěny za strojem, rám dveří jako průsvitný obrys před ním. */
    function skrin(S, vpredu) {
      const K = N.skrin; if (!K || !N.v.skrin) return; const z = vpredu ? K.z1 : K.z0, X = x => x + S[0] * z, Y = y => y + S[1] * z, t = K.tS, d = K.dvere, ob = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.rect(X(x0), Y(y0), x1 - x0, y1 - y0); }; ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(45,22,6,.8)';
      if (!vpredu) { ctx.fillStyle = drevo('#6e4a2c'); ob(K.x0 - t, K.y0 - t, K.x1 + t, K.y1 + t); ctx.fill(); ctx.stroke(); ctx.fillStyle = drevo('#a8794c'); ob(K.x0, K.y0, K.x1, K.y1); ctx.fill(); ctx.stroke(); if (K.sokl) { ctx.fillStyle = drevo('#6e4a2c'); ob(K.x0 - t, K.y0 - t - K.sokl, K.x1 + t, K.y0 - t); ctx.fill(); ctx.stroke(); } return; }
      ctx.fillStyle = 'rgba(110,74,44,.5)'; const a = [K.x0 - t, K.y0 - t, K.x1 + t, K.y1 + t], p = new Path2D(); p.rect(X(a[0]), Y(a[1]), a[2] - a[0], a[3] - a[1]); for (const s of K.skla) p.rect(X(a[0] + d.ram), Y(s.y0), d.svetlo, s.y1 - s.y0); ctx.fill(p, 'evenodd'); ctx.stroke(p);
    }
    function kreslCif() {
      const C = N.cif; ctx.fillStyle = '#2b2018'; ctx.strokeStyle = '#2b2018'; ctx.fill(N.cifPlne); ctx.lineCap = 'butt';
      for (const r of C.kruhy.slice(1)) { ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); } for (const [a, b, t] of C.carky) { ctx.lineWidth = t ? 1.8 : 0.7; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
      ctx.lineWidth = C.tah; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const b of C.cary) { ctx.beginPath(); b.forEach((x, i) => (i ? ctx.lineTo(...x) : ctx.moveTo(...x))); ctx.stroke(); }
      if (C.sek) { ctx.globalAlpha = N.v.prusvit ? 0.55 : 1; ctx.fillStyle = BARVY.cifernik; ctx.beginPath(); ctx.arc(0, C.sek.y, C.sek.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 0.6; ctx.stroke(); for (const [a, b] of C.sek.carky) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } }
    }
    N.kresli = () => {
      const M = N.M; if (!M || !W) return; const o = N.okno, S = N.rezim === 'krok' ? [0, 0] : N.sklon(), s = N.stroj(), k = o.k * dpr, stary = N.roz < 0.01 || N.rezim === 'krok';
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(k, 0, 0, -k, cv.width / 2 - o.x * k, cv.height / 2 + o.y * k); ctx.lineJoin = 'round';
      if (N.rezim !== 'krok') { skrin(S, false); kyvadlo(s, S); zavazi(s, S); }
      for (const q of polozky) {
        if (!viditelna(q)) continue;
        if (q.hridel) { const a = [q.x + S[0] * q.z0, q.y + S[1] * q.z0], b = [q.x + S[0] * q.z1, q.y + S[1] * q.z1]; ctx.lineCap = stary ? 'round' : 'butt'; ctx.strokeStyle = q.sloupek ? '#4d2a14' : KOVT; ctx.lineWidth = q.d + 0.8; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(b[0] + 0.001, b[1]); ctx.stroke(); ctx.strokeStyle = q.barva; ctx.lineWidth = q.d; ctx.stroke(); continue; }
        const u = q.uhel(s), vybran = N.vyber && N.vyber === q.id, tl = q.z1 - q.z0;
        ctx.save();
        if (stary) { ctx.save(); ctx.translate(q.x + 1.1, q.y - 1.4); ctx.rotate(u); ctx.fillStyle = 'rgba(15,8,2,.28)'; ctx.fill(q.cesta, 'evenodd'); ctx.restore(); ctx.translate(q.x, q.y); ctx.rotate(u); }
        else { const n = q.cif && N.v.prusvit ? 0 : Math.max(2, Math.min(10, Math.ceil(Math.hypot(...S) * tl * o.k / 1.6))); ctx.fillStyle = tmavsi(q.barva, 0.55); for (let i = 0; i < n; i++) { const z = q.z0 + tl * i / n; ctx.save(); ctx.translate(q.x + S[0] * z, q.y + S[1] * z); ctx.rotate(u); ctx.fill(q.cesta, 'evenodd'); ctx.restore(); } ctx.translate(q.x + S[0] * q.z1, q.y + S[1] * q.z1); ctx.rotate(u); }
        ctx.globalAlpha = q.cif && N.v.prusvit ? 0.55 : q.platina === 'pp' && stary ? 0.8 : 1; ctx.fillStyle = q.rucka ? q.barva : drevo(q.barva); ctx.fill(q.cesta, 'evenodd'); ctx.globalAlpha = 1;
        ctx.strokeStyle = vybran ? '#ff5a36' : q.rucka ? 'rgba(255,240,210,.55)' : 'rgba(45,22,6,.75)'; ctx.lineWidth = vybran ? 1.6 : Math.min(0.7, 1.4 / o.k); ctx.stroke(q.cesta); if (q.cif) kreslCif(); ctx.restore();
      }
      if (N.rezim !== 'krok') skrin(S, true);
      if (N.rezim === 'krok') detail(s); else if (N.v.pop) popisky(S);
    };
    const sirkaP = 13; function text(t, x, y, a = 'center', b) { const cs = getComputedStyle(cv); ctx.font = `${b ? 700 : 500} ${sirkaP}px ${cs.fontFamily}`; ctx.textAlign = a; ctx.textBaseline = 'middle'; const w = ctx.measureText(t).width, x0 = Math.max(9, Math.min(W - w - 9, a === 'left' ? x : a === 'right' ? x - w : x - w / 2)); ctx.textAlign = 'left'; ctx.fillStyle = cs.getPropertyValue('--bg-panel') || '#222'; ctx.globalAlpha = 0.86; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0 - 5, y - 10, w + 10, 20, 5) : ctx.rect(x0 - 5, y - 10, w + 10, 20); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = cs.getPropertyValue('--text') || '#eee'; ctx.fillText(t, x0, y + 0.5); }
    const naPx = (x, y) => [W / 2 + (x - N.okno.x) * N.okno.k, H / 2 - (y - N.okno.y) * N.okno.k];
    function popisky(S) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const vid = new Set(), obs = []; for (const q of polozky) { if (q.hridel || !viditelna(q) || q.cif || q.rucka || vid.has(q.id)) continue; vid.add(q.id); const u = { z1: -90, n1: 0, z2: 215, n2: 40, z3: 20, n3: 180, kr: 150, ko: 90, ro: 200, za: 60, bu: 180, pz: 0, pp: 0, nc: 0, zm: 180, nm: 100, zh: -60 }[q.id] * ST; let [x, y] = q.platina ? naPx(N.M.platiny.sloupky[q.platina === 'pz' ? 2 : 3][0] + S[0] * q.z1, N.M.platiny.sloupky[2][1] - 16 + S[1] * q.z1) : naPx(q.x + S[0] * q.z1 + q.r * 0.8 * Math.cos(u), q.y + S[1] * q.z1 + q.r * 0.8 * Math.sin(u)); for (let i = 0; i < 12 && obs.some(b => Math.abs(b[0] - x) < 110 && Math.abs(b[1] - y) < 22); i++) y += 22; obs.push([x, y]); text(q.nazev, x, y); } }
    function detail(s) {
      const M = N.M, K = M.krok, O = M.osy, bar = getComputedStyle(cv).getPropertyValue('--accent') || '#6aa6fd', P = O[4], E = O[3]; const bod = (q) => { const c = Math.cos(-s.alfa), d = Math.sin(-s.alfa); return [P[0] + q[0] * c - q[1] * d, P[1] + q[0] * d + q[1] * c]; };
      ctx.lineWidth = 1.2 / N.okno.k; ctx.setLineDash([4 / N.okno.k, 3 / N.okno.k]); ctx.strokeStyle = bar; ctx.globalAlpha = 0.7; for (const psi of [-K.gam, K.gam]) { ctx.beginPath(); ctx.moveTo(...P); ctx.lineTo(E[0] + K.R * Math.sin(psi), E[1] + K.R * Math.cos(psi)); ctx.stroke(); } ctx.beginPath(); ctx.arc(E[0], E[1], K.R, 0.12, Math.PI - 0.12); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      // činné plochy: klidová zeleně, silová červeně
      const cara = (a, b, c) => { ctx.strokeStyle = c; ctx.lineWidth = 3.4 / N.okno.k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...bod(a)); ctx.lineTo(...bod(b)); ctx.stroke(); }, obl = (V0, sm) => { const r = Math.hypot(...V0), u0 = Math.atan2(V0[0], -V0[1]), v = Array.from({ length: 9 }, (_, i) => { const u = u0 + sm * (K.A + K.a) * i / 8; return bod([r * Math.sin(u), -r * Math.cos(u)]); }); ctx.strokeStyle = '#2fae6b'; ctx.lineWidth = 3.4 / N.okno.k; ctx.beginPath(); v.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.stroke(); }; const B = K.body;
      if (K.druh === 'graham') { obl(B.V1, -1); obl(B.X1, 1); } cara(B.V0, B.V2, '#e2573b'); cara(B.X0, B.X2, '#e2573b');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const vst = naPx(...bod(B.V2)), vys = naPx(...bod(B.X2)); text('vstup', vst[0] - 62, vst[1] + 26, 'center'); text('výstup', vys[0] + 62, vys[1] + 26, 'center');
    }
    N.viditelna = viditelna; Object.defineProperty(N, 'polozky', { get: () => polozky }); return N;
  };
})();
