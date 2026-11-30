/* Kardanový kloub – výkres A4 naležato (bez DOM, běží i v node).
   Nahoře vidlice A ve směru čepu a kolmo k čepu, kříž shora, profily otvorů obou nábojů; dole parametry, kusovník,
   kinematika, kontrolní úsečka 50 mm a razítko. Obrysy se počítají přímo z rozměrů (odvozene), ne ze sítě.
   vykres(p, meta) → {W, H, prvky}; svg(v) → text SVG (mm); pdf(jsPDF, v, {pismo, nazev}) – formát prvků jako kliky_hridel/vykres.js. */
(function () {
  'use strict';
  const K = typeof module !== 'undefined' ? require('./jadro.js') : window.KARDAN;
  const f = (x, d = 1) => K.fmt(x, d);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const W = 297, H = 210;
  const MERITKA = [5, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25, 0.2, 0.1];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const S = { vid: 0.45, ten: 0.25, osa: 0.18, kota: 0.18, skr: 0.25 };
  const obal = polys => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of polys) for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 }; };
  const oblouk = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const kruh = (r, cx = 0, cy = 0) => oblouk(cx, cy, r, 0, 2 * Math.PI, 48).slice(0, -1);

  /** Obrys otvoru náboje (prvek nahoru) nebo plného čepu. */
  function profilOtvoru(ot) {
    if (ot.typ === 'sestihran' || ot.typ === 'cepHex') { const R = ot.s / Math.sqrt(3); return Array.from({ length: 6 }, (_, i) => [R * Math.cos(i * Math.PI / 3), R * Math.sin(i * Math.PI / 3)]); }
    if (ot.typ === 'ctyrhran') { const a = ot.s * Math.SQRT1_2; return [[0, a], [-a, 0], [0, -a], [a, 0]]; }
    if (ot.typ === 'd') return kruh(ot.r).map(([x, y]) => [x, Math.min(y, ot.f)]);
    if (ot.typ === 'pero' && ot.pero) {
      const b2 = ot.pero.b / 2, a1 = Math.acos(Math.min(1, b2 / ot.r));
      return oblouk(0, 0, ot.r, a1, Math.PI - a1 - 2 * Math.PI, 48).concat([[-b2, ot.pero.x], [b2, ot.pero.x]]);
    }
    return kruh(ot.r);
  }

  function vykres(p, meta = {}) {
    const o = K.odvozene(p), P = [], hA = o.A, kov = p.ulozeni === 'kovove';
    const cara = (b, s = S.vid, z = false, d) => P.push({ t: 'l', b, s, z, d });
    const text = (x, y, txt, h = 2.6, a = 'l', b = false) => P.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, b });
    function kota(A, B, od, txt) {
      const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy);
      if (l < 0.3) return;
      const nx = dy / l, ny = -dx / l, A2 = [A[0] + nx * od, A[1] + ny * od], B2 = [B[0] + nx * od, B[1] + ny * od], sg = Math.sign(od) || 1;
      cara([A, [A2[0] + nx * sg * 1.2, A2[1] + ny * sg * 1.2]], S.kota);
      cara([B, [B2[0] + nx * sg * 1.2, B2[1] + ny * sg * 1.2]], S.kota);
      cara([A2, B2], S.kota);
      for (const [Q, s] of [[A2, 1], [B2, -1]]) { const ux = dx / l * s, uy = dy / l * s; cara([[Q[0] + ux * 2 + nx * 0.6, Q[1] + uy * 2 + ny * 0.6], Q, [Q[0] + ux * 2 - nx * 0.6, Q[1] + uy * 2 - ny * 0.6]], S.kota); }
      const mx = (A2[0] + B2[0]) / 2 + nx * 1.1 * sg, my = (A2[1] + B2[1]) / 2 + ny * 1.1 * sg;
      text(mx, my + (Math.abs(dx) >= Math.abs(dy) ? 0 : 0.9), txt, 2.3, 'c');
    }
    const osa = (A, B) => cara([A, B], S.osa, false, 'o');
    function pohled(polys, R, nadpis, ok = { x: 22, y: 20 }) {
      const b = obal(polys.length ? polys : [[[0, 0], [1, 1]]]);
      const m = MERITKA.find(k => b.w * k <= R.w - ok.x && b.h * k <= R.h - ok.y) || MERITKA[MERITKA.length - 1];
      const cx = R.x + R.w / 2 - (b.x0 + b.w / 2) * m, cy = R.y + R.h / 2 + (b.y0 + b.h / 2) * m + 2;
      const T = (x, y) => [cx + x * m, cy - y * m];
      text(R.x + R.w / 2, R.y + 3, `${nadpis} · ${nazevM(m)}`, 2.8, 'c', true);
      return { T, m, b, kresli: (q, s = S.vid, z = true, d) => cara(q.map(([x, y]) => T(x, y)), s, z, d) };
    }
    /* ---- obrys vidlice (bez ucha) – společný oběma pohledům: most, kužel, náboj ---- */
    const telo = r => {   // polovina obrysu |u| ≤ r(z) od mostu dolů
      const b = [[o.Ry, -o.H], [o.Ry, o.zTop]];
      if (hA.tr > 0) b.push([hA.Rh, o.zTop - hA.tr]);
      b.push([hA.Rh, hA.zKonec], [-hA.Rh, hA.zKonec]);
      if (hA.tr > 0) b.push([-hA.Rh, o.zTop - hA.tr]);
      b.push([-o.Ry, o.zTop], [-o.Ry, -o.H]);
      void r; return b;
    };
    /* ---- 1: vidlice ve směru čepu (rovina y–z) ---- */
    const ucho = [[-o.we, -o.H]].concat(oblouk(0, 0, o.we, Math.PI, 0, 24), [[o.we, -o.H]]);
    const V1 = pohled([telo(), ucho], { x: 10, y: 12, w: 70, h: 112 }, 'Vidlice A – ve směru čepu');
    {
      const { T, kresli } = V1;
      kresli(telo()); kresli(ucho, S.vid, false);
      kresli(kruh(o.rh), p.ulozeni === 'tisk' ? S.skr : S.vid, true, p.ulozeni === 'tisk' ? 'c' : undefined);
      if (!hA.ot.plny) { const r = Math.max(hA.ot.r, hA.ot.rMax * 0.98); for (const u of [-r, r]) kresli([[u, hA.zKonec], [u, o.zTop]], S.skr, false, 'c'); }
      osa(T(0, hA.zKonec - 3), T(0, o.we + 3)); osa(T(-o.we - 2, 0), T(o.we + 2, 0));
      kota(T(-o.Ry, o.zTop), T(-o.Ry, -o.H), 6, f(o.tb, 1));
      kota(T(o.Ry, -o.H), T(o.Ry, 0), -6, `H ${f(o.H, 1)}`);
      kota(T(o.Ry + 6, hA.zKonec), T(o.Ry + 6, o.we), -4, f(o.we - hA.zKonec, 1));
      kota(T(-hA.Rh, hA.zKonec), T(hA.Rh, hA.zKonec), 5, `Ø ${f(2 * hA.Rh, 1)}`);
      kota(T(-o.we, o.we), T(o.we, o.we), -4, f(2 * o.we, 1));
      kota(T(-o.Ry, -o.H - o.tb / 2), T(o.Ry, -o.H - o.tb / 2), 0, `Ø ${f(2 * o.Ry, 1)}`);
    }
    /* ---- 2: vidlice kolmo k čepu (rovina x–z) ---- */
    {
      const uP = [[o.xi, -o.H], [o.xi, o.we], [o.Ry, o.we], [o.Ry, -o.H]], uL = uP.map(([x, y]) => [-x, y]);
      const V2 = pohled([telo(), uP, uL], { x: 82, y: 12, w: 70, h: 112 }, 'Vidlice A – kolmo k čepu');
      const { T, kresli } = V2;
      kresli(telo()); kresli(uP, S.vid, false); kresli(uL, S.vid, false);
      const hl = p.ulozeni === 'tisk' ? o.xi + o.Lp + o.ga : o.Ry;
      for (const sg of [1, -1]) for (const z of [-o.rh, o.rh]) kresli([[sg * (o.xi), z], [sg * hl, z]], S.skr, false, 'c');
      if (!hA.ot.plny) { const r = hA.ot.r; for (const u of [-r, r]) kresli([[u, hA.zKonec], [u, o.zTop]], S.skr, false, 'c'); }
      if (hA.stavec) { const z = hA.zs, r = hA.stavec.rd; kresli([[-hA.Rh, z - r], [hA.Rh, z - r]], S.skr, false, 'c'); kresli([[-hA.Rh, z + r], [hA.Rh, z + r]], S.skr, false, 'c'); }
      osa(T(0, hA.zKonec - 3), T(0, o.we + 3)); osa(T(-o.Ry - 2, 0), T(o.Ry + 2, 0));
      kota(T(-o.xi, o.we), T(o.xi, o.we), -5, f(2 * o.xi, 1));
      kota(T(o.xi, o.we), T(o.Ry, o.we), -5, f(o.tu, 1));
      kota(T(-o.Ry, hA.zKonec), T(-o.Ry, o.zTop), 4, f(o.zTop - hA.zKonec, 1));
      kota(T(o.Ry, -o.rh), T(o.Ry, o.rh), -4, `Ø ${f(2 * o.rh, 2)}`);
    }
    /* ---- 3: kříž shora ---- */
    {
      const hc = o.hc, tel = [[-hc, -hc], [hc, -hc], [hc, hc], [-hc, hc]], cepy = [];
      if (!kov) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = hc, b = o.dosah, r = o.rp;
        cepy.push(ax ? [[ax * a, -r], [ax * b, -r], [ax * b, r], [ax * a, r]] : [[-r, ay * a], [-r, ay * b], [r, ay * b], [r, ay * a]]);
      }
      const V3 = pohled([tel].concat(cepy.length ? cepy : [[[-o.Ry, 0], [o.Ry, 0]]]), { x: 154, y: 12, w: 64, h: 62 }, p.druh === 'dvojity' ? 'Kříž (2 ks) – shora' : 'Kříž – shora', { x: 18, y: 18 });
      const { T, kresli } = V3;
      kresli(tel); for (const c of cepy) kresli(c, S.vid, false);
      if (kov) { for (const [u, r] of [[1, o.rKx], [0, o.rKy]]) for (const s of [-r, r]) kresli(u ? [[-hc, s], [hc, s]] : [[s, -hc], [s, hc]], S.skr, false, 'c'); }
      osa(T(-o.dosah - 2, 0), T(o.dosah + 2, 0)); osa(T(0, -o.dosah - 2), T(0, o.dosah + 2));
      if (!kov) {
        kota(T(-o.dosah, -o.dosah * 0.15 - o.rp), T(o.dosah, -o.dosah * 0.15 - o.rp), 0, f(2 * o.dosah, 2));
        kota(T(o.dosah, -o.rp), T(o.dosah, o.rp), -3, `Ø ${f(2 * o.rp, 2)}`);
      }
      kota(T(-hc, hc), T(hc, hc), -3, f(2 * hc, 2));
      text(154 + 32, 12 + 62 - 1, `tloušťka ${f(2 * o.hz, 1)} mm${kov ? ` · otvory Ø ${f(2 * o.rKx, 2)} / Ø ${f(2 * o.rKy, 2)}` : ''}`, 2.2, 'c');
    }
    /* ---- 4: profily nábojů ---- */
    {
      const R = { x: 222, y: 12, w: 66, h: 62 };
      text(R.x + R.w / 2, R.y + 3, 'Otvory nábojů', 2.8, 'c', true);
      const strany = p.stejne ? ['A'] : ['A', 'B'];
      strany.forEach((s, i) => {
        const h = o[s], ot = h.ot, pr = profilOtvoru(ot), vnejsi = ot.plny ? null : kruh(h.Rh);
        const box = { x: R.x + (strany.length === 2 ? i * R.w / 2 : R.w / 4), y: R.y + 6, w: R.w / 2, h: R.h - 12 };
        const rr = Math.max(h.Rh, ot.r) * 1.2, m = MERITKA.find(k => 2 * rr * k <= Math.min(box.w, box.h) - 4) || 0.5;
        const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
        const T = (x, y) => [cx + x * m, cy - y * m];
        if (vnejsi) cara(vnejsi.map(([x, y]) => T(x, y)), S.vid, true);
        cara(pr.map(([x, y]) => T(x, y)), S.vid, true);
        osa(T(-rr, 0), T(rr, 0)); osa(T(0, -rr), T(0, rr));
        const n = K.naboj(p, s);
        text(cx, box.y + box.h + 1.5, `${strany.length === 2 ? s + ': ' : ''}${K.NAZVY.otvor[n.otvor]} ${f(n.hridel, 2)}`, 2.1, 'c');
        text(cx, box.y + box.h + 4.4, ot.plny ? `délka ${f(n.delka, 1)} mm` : `náboj Ø ${f(2 * h.Rh, 1)} · ${nazevM(m)}`, 2.1, 'c');
      });
    }
    /* ---- tabulky ---- */
    const radky = meta.radky || [];
    let y = 134;
    text(12, y, 'Parametry', 3, 'l', true);
    radky.slice(0, 10).forEach(([a, b], i) => { const yy = y + 5 + i * 4.2; text(12, yy, a, 2.4); text(112, yy, b, 2.4, 'r', true); cara([[12, yy + 1.1], [112, yy + 1.1]], 0.1); });
    text(120, y, 'Kusovník', 3, 'l', true);
    (meta.kusovnik || []).slice(0, 10).forEach(([a, b], i) => { const yy = y + 5 + i * 4.2; text(120, yy, a, 2.2); text(214, yy, b, 2.2, 'r', true); });
    text(222, y, 'Kinematika', 3, 'l', true);
    (meta.kinematika || []).slice(0, 6).forEach(([a, b], i) => { const yy = y + 5 + i * 4.2; text(222, yy, a, 2.2); text(287, yy, b, 2.2, 'r', true); });
    const k0 = 222, ky = 172;
    cara([[k0, ky], [k0 + 50, ky]], 0.35); cara([[k0, ky - 1.5], [k0, ky + 1.5]], 0.35); cara([[k0 + 50, ky - 1.5], [k0 + 50, ky + 1.5]], 0.35);
    text(k0 + 25, ky - 1.6, 'kontrola tisku: 50 mm', 2.1, 'c');
    const ry0 = 184;
    cara([[172, ry0], [287, ry0], [287, 200], [172, 200]], 0.35, true);
    cara([[172, ry0 + 6], [287, ry0 + 6]], 0.2); cara([[244, ry0], [244, 200]], 0.2);
    text(174, ry0 + 4.3, meta.nazev || p.nazev || 'Kardanový kloub', 2.9, 'l', true);
    text(246, ry0 + 4.3, meta.datum || '', 2.5);
    text(174, ry0 + 10.3, (meta.popis || '').slice(0, 70), 2.0);
    text(174, ry0 + 14.3, (meta.popis || '').slice(70, 140), 2.0);
    text(246, ry0 + 10.3, 'rozměry v mm', 2.3);
    cara([[8, 8], [289, 8], [289, 202], [8, 202]], 0.35, true);
    return { W, H, prvky: P };
  }

  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8)} ${n3(s * 5)}"` : d === 'o' ? ` stroke-dasharray="${n3(s * 30)} ${n3(s * 8)} ${n3(s * 4)} ${n3(s * 8)}"` : '');
  function svg(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#fff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<${e.z ? 'polygon' : 'polyline'} points="${e.b.map(([x, y]) => n3(x) + ',' + n3(y)).join(' ')}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linejoin="round"${dash(e.d, Math.max(0.2, e.s))}/>`;
      else s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start'}"${e.b ? ' font-weight="bold"' : ''} fill="#000">${esc(e.txt)}</text>`;
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/[″]/g, '"').replace(/[·]/g, '-').replace(/[ω]/g, 'w').replace(/[β]/g, 'b').replace(/[φ]/g, 'f');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Kardanový kloub – výkres' });
    doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
    for (const e of v.prvky) {
      if (e.t === 'txt') {
        const tx = uni ? e.txt : bezDiakritiky(e.txt);
        doc.setFontSize(e.h / 0.3528);
        const w = doc.getTextWidth(tx);
        doc.text(tx, e.x - (e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0), e.y);
        continue;
      }
      doc.setLineWidth(e.s);
      const sd = Math.max(0.2, e.s);
      if (e.d === 'c') doc.setLineDashPattern([sd * 8, sd * 5], 0); else if (e.d === 'o') doc.setLineDashPattern([sd * 30, sd * 8, sd * 4, sd * 8], 0);
      const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]);
      doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z);
      if (e.d) doc.setLineDashPattern([], 0);
    }
    return doc;
  }

  const API = { vykres, svg, pdf, profilOtvoru };
  if (typeof module !== 'undefined') module.exports = API; else window.KARDAN_VYK = API;
})();
