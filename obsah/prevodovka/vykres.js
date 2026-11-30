/* Převodovka – výkres A4 na šířku (bez DOM, běží i v node).
   Vlevo nahoře pohled shora (rozmístění os, roztečné a hlavové kružnice, osové vzdálenosti, obrys skříně a díry šroubů),
   vlevo dole pohled zepředu (roviny kol, hřídele, výška skříně, přesahy hřídelí), vpravo tabulka stupňů a hřídelí,
   kusovník a popisové pole. vykres(p, R, {datum, kusovnik, vypocty}) → {W, H, prvky}; svg(v); pdf(jsPDF, v, {pismo, nazev}). */
(function () {
  'use strict';
  const K = typeof module !== 'undefined' ? require('./jadro.js') : window.PREVOD;
  const f = (x, d = 2) => K.fmt(x, d);
  const W = 297, H = 210, OKRAJ = 10;
  const MERITKA = [[2, '2:1'], [1, '1:1'], [0.5, '1:2'], [0.4, '1:2,5'], [0.25, '1:4'], [0.2, '1:5'], [0.1, '1:10']];
  const S = { vid: 0.5, tenka: 0.25, skr: 0.25, osa: 0.18, kota: 0.18 };
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  function vykres(p, R, opt = {}) {
    const prvky = [];
    const L = (b, typ = 'vid', z) => prvky.push({ t: 'l', b, s: S[typ] || typ, d: typ === 'skr' ? 'c' : typ === 'osa' ? 'o' : undefined, z });
    const Tx = (x, y, txt, h = 3, a = 'l', u = 0) => prvky.push({ t: 'txt', x, y, txt: t(txt), h, a, u });
    function kota(P1, P2, n, od, txt) {
      const d = [P2[0] - P1[0], P2[1] - P1[1]], l = Math.hypot(d[0], d[1]);
      if (l < 0.3) return;
      const u = [d[0] / l, d[1] / l], D1 = [P1[0] + n[0] * od, P1[1] + n[1] * od], D2 = [P2[0] + n[0] * od, P2[1] + n[1] * od];
      const sg = Math.sign(od) || 1;
      L([[P1[0] + n[0] * sg, P1[1] + n[1] * sg], [D1[0] + n[0] * 1.5 * sg, D1[1] + n[1] * 1.5 * sg]], 'kota');
      L([[P2[0] + n[0] * sg, P2[1] + n[1] * sg], [D2[0] + n[0] * 1.5 * sg, D2[1] + n[1] * 1.5 * sg]], 'kota');
      L([D1, D2], 'kota');
      const sip = (B, s) => L([[B[0] + s * (u[0] * 2.2 - u[1] * 0.7), B[1] + s * (u[1] * 2.2 + u[0] * 0.7)], B, [B[0] + s * (u[0] * 2.2 + u[1] * 0.7), B[1] + s * (u[1] * 2.2 - u[0] * 0.7)]], 'kota');
      sip(D1, 1); sip(D2, -1);
      let uhel = Math.atan2(-u[1], u[0]) * 180 / Math.PI;
      if (uhel > 90.5 || uhel <= -89.5) uhel += 180;
      if (uhel > 180) uhel -= 360;
      const ur = uhel * Math.PI / 180, nahoru = [-Math.sin(ur), -Math.cos(ur)];
      const kratka = l < 10, M = kratka ? [D2[0] + u[0] * 3, D2[1] + u[1] * 3] : [(D1[0] + D2[0]) / 2, (D1[1] + D2[1]) / 2];
      prvky.push({ t: 'txt', x: M[0] + nahoru[0] * 0.8, y: M[1] + nahoru[1] * 0.8, txt, h: 2.6, a: kratka ? 'l' : 'c', u: uhel });
    }
    const meritko = (w, h, W0, H0) => MERITKA.find(m => w * m[0] <= W0 && h * m[0] <= H0) || MERITKA[MERITKA.length - 1];
    const Sk = R.skrin, kruh = (T, cx, cy, r, typ) => { const b = []; for (let i = 0; i <= 72; i++) { const u = 2 * Math.PI * i / 72; b.push(T(cx + r * Math.cos(u), cy + r * Math.sin(u))); } L(b, typ); };
    const sirka = Sk.fx1 - Sk.fx0, hloubka = Sk.fy1 - Sk.fy0;

    /* ---------- 1) pohled shora ---------- */
    {
      const A = { x: 14, y: 20, w: 172, h: 98 };
      const [m, mt] = meritko(sirka + 30, hloubka + 26, A.w, A.h);
      const cx = A.x + A.w / 2, cy = A.y + A.h / 2, T = (x, y) => [cx + (x - (Sk.fx0 + Sk.fx1) / 2) * m, cy - (y - (Sk.fy0 + Sk.fy1) / 2) * m];
      Tx(A.x, A.y - 6, `Pohled shora – rozmístění os (${mt})`, 3.5);
      const obd = (x0, y0, x1, y1, typ) => L([T(x0, y0), T(x1, y0), T(x1, y1), T(x0, y1)], typ, true);
      obd(Sk.xo0, Sk.yo0, Sk.xo1, Sk.yo1, 'vid');
      obd(Sk.xi0, Sk.yi0, Sk.xi1, Sk.yi1, 'skr');
      if (Sk.montaz === 'patky') { obd(Sk.xo0 - Sk.lp, Sk.yo0, Sk.xo0, Sk.yo1, 'vid'); obd(Sk.xo1, Sk.yo0, Sk.xo1 + Sk.lp, Sk.yo1, 'vid'); }
      if (Sk.montaz === 'priruba') obd(Sk.xo0 - Sk.lf, Sk.yo0 - Sk.lf, Sk.xo1 + Sk.lf, Sk.yo1 + Sk.lf, 'tenka');
      for (const [x, y] of Sk.ucha) { kruh(T, x, y, R.o.rUcho, 'tenka'); kruh(T, x, y, K.ZAVITY[p.skrin.sroub].dira / 2, 'tenka'); }
      for (const d of R.dily) for (const k of d.kola) { kruh(T, d.xy[0], d.xy[1], k.r, 'osa'); kruh(T, d.xy[0], d.xy[1], k.ra, 'tenka'); }
      const osy = [];
      for (const d of R.dily) if (!osy.some(x => x.osa === d.osa)) osy.push(d);
      for (const d of osy) {
        const [x, y] = d.xy, r = 3 / m;
        L([T(x - r, y), T(x + r, y)], 'osa'); L([T(x, y - r), T(x, y + r)], 'osa');
        const jm = R.souosa && d.s === 0 ? 'vstup + výstup' : d.role === 'vstup' ? 'vstup' : d.role === 'vystup' ? 'výstup' : 'osa ' + d.s;
        const [X, Y] = T(x, y); Tx(X + 1.5, Y - 1.5, jm, 2.4);
      }
      R.st.forEach((s, k) => {
        const a = R.P[k], b = R.P[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
        kota(T(a[0], a[1]), T(b[0], b[1]), [-dy / l, -dx / l], 5 + 3 * (k % 2), `a${k + 1} = ${f(s.aw, 2)}`);
      });
      kota(T(Sk.fx0, Sk.fy0), T(Sk.fx1, Sk.fy0), [0, 1], 6, `${f(sirka, 1)}`);
      kota(T(Sk.fx1, Sk.fy0), T(Sk.fx1, Sk.fy1), [1, 0], 6, `${f(hloubka, 1)}`);
      Tx(A.x, A.y + A.h + 1, `roztečné kružnice čerchovaně, hlavové tence · vnitřek skříně čárkovaně · ${K.NAZVY.typ[R.v.typ]}`, 2.4);
    }

    /* ---------- 2) pohled zepředu ---------- */
    {
      const A = { x: 14, y: 132, w: 172, h: 56 };
      const zmin = Math.min(0, ...R.hridele.map(h => h.z0)), zmax = Math.max(Sk.V, ...R.hridele.map(h => h.z1));
      const [m, mt] = meritko(sirka + 30, zmax - zmin + 8, A.w, A.h);
      const cx = A.x + A.w / 2, cy = A.y + A.h / 2, T = (x, z) => [cx + (x - (Sk.fx0 + Sk.fx1) / 2) * m, cy + ((zmin + zmax) / 2 - z) * m];
      Tx(A.x, A.y - 6, `Pohled zepředu (${mt})`, 3.5);
      L([T(Sk.xo0, 0), T(Sk.xo1, 0), T(Sk.xo1, Sk.V), T(Sk.xo0, Sk.V)], 'vid', true);
      L([T(Sk.xo0, Sk.zL), T(Sk.xo1, Sk.zL)], 'tenka');
      if (Sk.montaz === 'patky') { L([T(Sk.xo0 - Sk.lp, 0), T(Sk.xo0 - Sk.lp, 4), T(Sk.xo0, 4)], 'vid'); L([T(Sk.xo1 + Sk.lp, 0), T(Sk.xo1 + Sk.lp, 4), T(Sk.xo1, 4)], 'vid'); L([T(Sk.xo0 - Sk.lp, 0), T(Sk.xo0, 0)], 'vid'); L([T(Sk.xo1, 0), T(Sk.xo1 + Sk.lp, 0)], 'vid'); }
      for (const d of R.dily) for (const k of d.kola) L([T(d.xy[0] - k.ra, k.z0), T(d.xy[0] + k.ra, k.z0), T(d.xy[0] + k.ra, k.z1), T(d.xy[0] - k.ra, k.z1)], 'skr', true);
      for (const h of R.hridele) {
        L([T(h.xy[0], h.z0 - 2), T(h.xy[0], h.z1 + 2)], 'osa');
        L([T(h.xy[0] - h.d / 2, h.z0), T(h.xy[0] - h.d / 2, h.z1)], h.vycniva ? 'tenka' : 'skr');
        L([T(h.xy[0] + h.d / 2, h.z0), T(h.xy[0] + h.d / 2, h.z1)], h.vycniva ? 'tenka' : 'skr');
        if (h.vycniva === 'nahore') kota(T(h.xy[0] + h.d / 2, Sk.V), T(h.xy[0] + h.d / 2, h.z1), [1, 0], 4, f(h.z1 - Sk.V, 1));
        if (h.vycniva === 'dole') kota(T(h.xy[0] + h.d / 2, h.z0), T(h.xy[0] + h.d / 2, 0), [1, 0], 4, f(-h.z0, 1));
      }
      kota(T(Sk.xo0, 0), T(Sk.xo0, Sk.V), [-1, 0], 6, f(Sk.V, 1));
      Tx(A.x, A.y + A.h + 1, `dělicí rovina víka ve výšce ${f(Sk.zL, 1)} mm · kola čárkovaně v rovinách stupňů`, 2.4);
    }

    /* ---------- tabulka, kusovník, popisové pole ---------- */
    const rx = 194, rw = W - OKRAJ - rx;
    let y = 18;
    Tx(rx, 14, 'Stupně', 3.5);
    const radek = (a, b, h = 2.4) => { Tx(rx + 1, y + 3.2, a, h); Tx(rx + rw - 1, y + 3.2, b, h, 'r'); y += 4.3; L([[rx, y - 0.5], [rx + rw, y - 0.5]], 'kota'); };
    L([[rx, y - 0.5], [rx + rw, y - 0.5]], 'tenka');
    radek('Převod celkem', `${K.textPrevodu(R.i, 3)} (${f(100 * R.chyba, 2)} %)`);
    R.st.forEach((s, k) => radek(`${k + 1}: z ${s.za}/${s.zb}, m ${f(s.m, 2)}, b ${f(s.b, 1)}`, `a ${f(s.aw, 2)} · x ${f(s.x1, 2)}/${f(s.x2, 2)}`));
    if (R.o.beta) radek('Šikmé zuby β', `${f(p.kola.beta, 1)}°`);
    radek('Úhel záběru α', `${f(p.kola.alfa, 1)}°`);
    const vy = opt.vypocty;
    R.hridele.forEach((h, k) => {
      const L0 = R.loziska.find(l => l.s === h.s);
      const jm = h.role === 'vstup' ? 'Vstup' : h.role === 'vystup' ? 'Výstup' : `Osa ${h.s}`;
      radek(`${jm}: Ø ${f(h.d, 1)} × ${f(h.delka, 1)}, ${L0 ? (L0.l.pouzdro ? 'pouzdro' : L0.l.o) : ''}`, vy ? `${f(vy.hridele[h.s].n, 1)} ot/min` : '');
      void k;
    });
    radek('Skříň D × Š × V', `${f(R.rozmery.D, 1)} × ${f(R.rozmery.S, 1)} × ${f(R.rozmery.V, 1)}`);
    y += 4;
    Tx(rx, y, 'Kusovník', 3.5); y += 4;
    L([[rx, y - 0.5], [rx + rw, y - 0.5]], 'tenka');
    const kus = opt.kusovnik || [];
    for (const [nazev, ks, pozn] of kus.slice(0, Math.max(0, Math.floor((H - OKRAJ - 24 - y) / 4.1)))) {
      Tx(rx + 1, y + 3.1, `${ks}× ${nazev}`.slice(0, 46), 2.3); if (pozn) Tx(rx + rw - 1, y + 3.1, String(pozn).slice(0, 18), 2.1, 'r');
      y += 4.1; L([[rx, y - 0.5], [rx + rw, y - 0.5]], 'kota');
    }
    L([[OKRAJ, OKRAJ], [W - OKRAJ, OKRAJ], [W - OKRAJ, H - OKRAJ], [OKRAJ, H - OKRAJ]], 'vid', true);
    const by = H - OKRAJ - 22;
    L([[rx, by], [W - OKRAJ, by], [W - OKRAJ, H - OKRAJ], [rx, H - OKRAJ]], 'vid', true);
    L([[rx, by + 10], [W - OKRAJ, by + 10]], 'tenka');
    Tx(rx + 2, by + 7, (p.nazev || 'Převodovka').slice(0, 34), 4);
    Tx(rx + 2, by + 15, `Rozměry v mm · ${opt.datum || ''}`, 2.6);
    Tx(rx + 2, by + 20, 'github_site – Převodovka na míru', 2.6);
    return { W, H, prvky };
  }

  /* ---------- výstupy (stejné jako snek/vykres.js) ---------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8)} ${n3(s * 5)}"` : d === 'o' ? ` stroke-dasharray="${n3(s * 30)} ${n3(s * 8)} ${n3(s * 4)} ${n3(s * 8)}"` : '');
  function svg(v, o = {}) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" ${o.sirkaPx ? 'width="100%"' : `width="${v.W}mm" height="${v.H}mm"`} viewBox="0 0 ${v.W} ${v.H}" font-family="Liberation Sans, Arial, Helvetica, sans-serif">`
      + `<rect width="${v.W}" height="${v.H}" fill="#ffffff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linecap="round" stroke-linejoin="round"${dash(e.d, Math.max(0.2, e.s))}/>`;
      else {
        const an = e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start', rot = e.u ? ` transform="rotate(${n3(-e.u)} ${n3(e.x)} ${n3(e.y)})"` : '';
        s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${an}" fill="#000"${rot}>${esc(e.txt)}</text>`;
      }
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/[αβ]/g, c => ({ α: 'alfa', β: 'beta' }[c]));
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Převodovka na míru – výkres' });
    doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
    for (const e of v.prvky) {
      if (e.t === 'txt') {
        const s = uni ? e.txt : bezDiakritiky(e.txt);
        doc.setFontSize(e.h / 0.3528);
        const w = doc.getTextWidth(s), kk = e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0, ur = (e.u || 0) * Math.PI / 180;
        doc.text(s, e.x - Math.cos(ur) * kk, e.y + Math.sin(ur) * kk, e.u ? { angle: e.u } : undefined);
        continue;
      }
      doc.setLineWidth(e.s);
      const sd = Math.max(0.2, e.s);
      if (e.d === 'c') doc.setLineDashPattern([sd * 8, sd * 5], 0); else if (e.d === 'o') doc.setLineDashPattern([sd * 30, sd * 8, sd * 4, sd * 8], 0);
      if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
      else { const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z); }
      if (e.d) doc.setLineDashPattern([], 0);
    }
    return doc;
  }

  const API = { vykres, svg, pdf };
  if (typeof module !== 'undefined') module.exports = API; else window.PREVOD_VYK = API;
})();
