/* Nůžkové zvedáky – 2D boční pohled s kótami, výkres A4 a šablony 1:1 (bez DOM, běží i v node).
   bok(p, o, th)            → primitiva bočního pohledu v mm (x, z nahoru): {t:'l'|'c'|'txt', …, tr: třída}
   bokSvg(p, o, th, opt)    → SVG pro stránku (barvy přes třídy a proměnné CSS)
   vykres(p, meta)          → strana A4 naležato {W, H, prvky} ve formátu pantograf/sablona.js (kreslí PANTO_SAB.svgStrana / pdfStranky)
   sablony(p, format)       → strany šablony 1:1: úvod s kontrolním čtvercem 100 mm, ramena, stěny s drážkou, desky
                              (dlouhé díly v pruzích s překryvem 20 mm a lícovacími křížky). Prvky nesou meta pro test. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.NUZKY;
  const f = (x, d = 1) => K.fmt(x, d);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const RAD = Math.PI / 180;
  const oblouk = (cx, cy, r, a0, a1, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const kruh = (cx, cy, r, n = 28) => oblouk(cx, cy, r, 0, 2 * Math.PI, n).slice(0, n);
  const obd = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  /** Obrys ramene (pouzdro) z bodu a do b, šířka w. */
  function pouzdro(a, b, w) {
    const u = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return oblouk(b[0], b[1], w / 2, u - Math.PI / 2, u + Math.PI / 2, 12).concat(oblouk(a[0], a[1], w / 2, u + Math.PI / 2, u + 3 * Math.PI / 2, 12));
  }

  /* ---------------- boční pohled ---------------- */
  function bok(p, o, th, opt = {}) {
    const P = [], Kj = K.klouby(o, th), c = Kj.c;
    const cara = (b, tr, z = true, d) => P.push({ t: 'l', b, tr, z, d });
    const kr = (cx, cy, r, tr) => P.push({ t: 'c', cx, cy, r, tr });
    const text = (x, y, txt, h, tr, a = 'c') => P.push({ t: 'txt', x, y, txt: t(String(txt)), h, tr, a });
    if (o.desky) {
      const zp = o.zp0, h = Kj.h, sn = o.stena.nad, st = o.stena;
      cara(obd(o.dolni.X0, o.dolni.X1, 0, o.tD), 'deska');
      cara(obd(st.x0, st.x1, o.tD, zp + sn), 'stena');
      cara(obd(o.horni.X0, o.horni.X1, h - o.tD, h), 'deska');
      cara(obd(st.x0, st.x1, h - o.tD - o.a - sn, h - o.tD), 'stena');
      for (const zc of [zp, h - o.tD - o.a]) {
        cara(obd(o.drazka.x0, o.drazka.x1, zc - o.hDrazky / 2, zc + o.hDrazky / 2), 'drazka');
        cara(kruh(0, zc, o.dh / 2), 'drazka');
      }
      if (o.pohon) {
        cara(obd(o.xB - o.bt / 2, o.xB + o.bt / 2, o.tD, o.loziskoVrch), 'stena');
        const N = o.nosic, zr = zp + o.zr;
        cara(obd(c - N.cx / 2, c + N.cx / 2, zp - N.dol, zp + N.hor), 'nosic');
        if (o.pohon === 'sroub') {
          const r = o.tyc.d / 2, x1 = o.xTyc0 + o.delkaTyce;
          cara(obd(o.xTyc0, x1, zr - r, zr + r), 'tyc');
          const xk = o.xB + o.bt / 2 + (o.tyc.tisteny ? 0.5 : 1.6 + o.tyc.m + 0.5);
          cara(obd(xk, xk + o.hubH, zr - 0.6 * p.pohon.klika, zr + p.pohon.klika + 6), 'klika');
        } else {
          const xe = c + N.cx / 2 - 6, h2 = o.tah.h / 2;
          cara(obd(xe - 6, xe - 6 + o.delkaTahla, zr - h2, zr + h2), 'tyc');
        }
      }
      if (o.vedeni === 'kolecko') for (const zc of [zp, h - o.tD - o.a]) cara(kruh(c, zc, o.kolo.R), 'kolo');
      if (o.vedeni === 'kluzak') for (const zc of [zp, h - o.tD - o.a]) cara(obd(c - o.kluzak.l / 2, c + o.kluzak.l / 2, zc - o.kluzak.h / 2, zc + o.kluzak.h / 2), 'kolo');
    }
    // ramena: vrstva 1 (vzadu) čárkovaně, vrstva 0 plně
    for (const v of [1, 0]) for (const r of Kj.ramena) if (r.vrstva === v) cara(pouzdro(r.a, r.b, o.w), v ? 'rameno1' : 'rameno0', true, v ? 'c' : undefined);
    const body = [];
    for (let k = 0; k <= o.n; k++) body.push([0, Kj.z[k]], [c, Kj.z[k]]);
    for (const s of Kj.stredy) body.push(s);
    for (const [x, z] of body) kr(x, z, o.dh / 2, 'kloub');
    if (opt.koty !== false) {
      // kóty: výška / výsuv, posuv x, úhel θ, rozteč L
      const zTop = o.desky ? Kj.h : Kj.z[o.n], xk = obalP(P)[2] + 8;
      P.push({ t: 'kota', a: [xk, 0], b: [xk, zTop], text: `${o.druh === 'rameno' ? 'výsuv' : 'h'} = ${f(zTop, 1)}`, tr: 'kota' });
      const zk = (o.desky ? 0 : Kj.z[0]) - 9;
      P.push({ t: 'kota', a: [0, zk], b: [c, zk], text: `x = ${f(c, 1)}`, tr: 'kota' });
      const r0 = Math.min(o.L * 0.35, 30);
      cara(oblouk(0, Kj.z[0], r0, 0, th, 16), 'kota', false);
      text(r0 * Math.cos(th / 2) + 3, Kj.z[0] + r0 * Math.sin(th / 2) + 1, `θ = ${f(th / RAD, 1)}°`, 3.2, 'kota', 'l');
      const A = Kj.ramena[0], nrm = [-Math.sin(th), Math.cos(th)], d = o.w / 2 + 5;
      P.push({ t: 'kota', a: [A.a[0] + nrm[0] * d, A.a[1] + nrm[1] * d], b: [A.b[0] + nrm[0] * d, A.b[1] + nrm[1] * d], text: `L = ${f(o.L, 1)}`, tr: 'kota' });
    }
    return P;
  }
  /** Obálka primitiv. */
  function obalP(P) {
    const b = [Infinity, Infinity, -Infinity, -Infinity], roz = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
    for (const e of P) {
      if (e.t === 'l') e.b.forEach(q => roz(q[0], q[1]));
      else if (e.t === 'c') { roz(e.cx - e.r, e.cy - e.r); roz(e.cx + e.r, e.cy + e.r); }
      else if (e.t === 'kota') { roz(...e.a); roz(...e.b); }
      else roz(e.x, e.y);
    }
    return b;
  }
  const n2 = x => (Math.round(x * 100) / 100).toString();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** SVG bočního pohledu pro stránku (y nahoru → převráceno). Rameno se kreslí vodorovně (z → x). */
  function bokSvg(p, o, th, opt = {}) {
    let P = bok(p, o, th, opt);
    if (o.druh === 'rameno') P = P.map(e => otoc(e));
    const b = obalP(P), okr = 0.06 * Math.max(b[2] - b[0], b[3] - b[1]) + 6;
    const x0 = b[0] - okr, y0 = b[1] - okr, W = b[2] - b[0] + 2 * okr, H = b[3] - b[1] + 2 * okr;
    const fs = Math.max(3, 0.026 * Math.max(W, H));
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n2(x0)} ${n2(-y0 - H)} ${n2(W)} ${n2(H)}" role="img" aria-label="${esc(t('Boční pohled s kótami'))}">`;
    for (const e of P) {
      if (e.t === 'l') s += `<${e.z ? 'polygon' : 'polyline'} class="${e.tr}" points="${e.b.map(([x, y]) => n2(x) + ',' + n2(-y)).join(' ')}" vector-effect="non-scaling-stroke"${e.d ? ' stroke-dasharray="5 3"' : ''}/>`;
      else if (e.t === 'c') s += `<circle class="${e.tr}" cx="${n2(e.cx)}" cy="${n2(-e.cy)}" r="${n2(e.r)}" vector-effect="non-scaling-stroke"/>`;
      else if (e.t === 'txt') s += `<text class="${e.tr}" x="${n2(e.x)}" y="${n2(-e.y)}" font-size="${n2(fs)}" text-anchor="${e.a === 'l' ? 'start' : 'middle'}">${esc(e.txt)}</text>`;
      else if (e.t === 'kota') s += kotaSvg(e, fs);
    }
    return s + '</svg>';
  }
  function otoc(e) {   // (x, z) → (z, x)
    const sw = q => [q[1], q[0]];
    if (e.t === 'l') return Object.assign({}, e, { b: e.b.map(sw) });
    if (e.t === 'c') return Object.assign({}, e, { cx: e.cy, cy: e.cx });
    if (e.t === 'kota') return Object.assign({}, e, { a: sw(e.a), b: sw(e.b) });
    return Object.assign({}, e, { x: e.y, y: e.x });
  }
  function kotaSvg(e, fs) {
    const [ax, ay] = e.a, [bx, by] = e.b, l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l, s = fs * 0.7;
    const sip = (x, y, d) => `<polyline class="kota" points="${n2(x + d * (ux * s - uy * s * 0.35))},${n2(-(y + d * (uy * s + ux * s * 0.35)))} ${n2(x)},${n2(-y)} ${n2(x + d * (ux * s + uy * s * 0.35))},${n2(-(y + d * (uy * s - ux * s * 0.35)))}" vector-effect="non-scaling-stroke"/>`;
    const mx = (ax + bx) / 2 - uy * fs * 0.6, my = (ay + by) / 2 + ux * fs * 0.6;
    const ang = -Math.atan2(uy, ux) / RAD, rot = ang < -90 || ang > 90 ? ang + 180 : ang;
    return `<line class="kota" x1="${n2(ax)}" y1="${n2(-ay)}" x2="${n2(bx)}" y2="${n2(-by)}" vector-effect="non-scaling-stroke"/>` + sip(ax, ay, 1) + sip(bx, by, -1)
      + `<text class="kota-t" x="${n2(mx)}" y="${n2(-my)}" font-size="${n2(fs)}" text-anchor="middle" transform="rotate(${n2(rot)} ${n2(mx)} ${n2(-my)})">${esc(e.text)}</text>`;
  }

  /* ---------------- výkres A4 (formát PANTO_SAB) ---------------- */
  const W4 = 297, H4 = 210, MERITKA = [1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1, 0.075, 0.05];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  function kreslic(P) {
    return {
      cara: (b, s = 0.3, z = false, d, meta) => P.push({ t: 'l', b, s, z, d, meta }),
      kruh: (cx, cy, r, s = 0.2, plny = false, meta) => P.push({ t: 'c', cx, cy, r, s, f: plny, meta }),
      text: (x, y, txt, h = 2.6, a = 'l', b = false, rot = 0) => P.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, b, rot }),
    };
  }
  /** Kóta na stránce (souřadnice stránky v mm, y dolů). */
  function kotaStr(k, a, b, txt, posun = 0) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, nx = -uy * posun, ny = ux * posun;
    const A = [a[0] + nx, a[1] + ny], B = [b[0] + nx, b[1] + ny];
    if (posun) { k.cara([a, [A[0] + nx * 0.15, A[1] + ny * 0.15]], 0.15); k.cara([b, [B[0] + nx * 0.15, B[1] + ny * 0.15]], 0.15); }
    k.cara([A, B], 0.18);
    const s = 1.8, sip = (P, d) => k.cara([[P[0] + d * (ux * s - uy * s * 0.3), P[1] + d * (uy * s + ux * s * 0.3)], P, [P[0] + d * (ux * s + uy * s * 0.3), P[1] + d * (uy * s - ux * s * 0.3)]], 0.18);
    sip(A, 1); sip(B, -1);
    const ang = Math.atan2(-uy, ux) / RAD, rot = ang < -90 || ang > 90 ? ang + 180 : ang;
    k.text((A[0] + B[0]) / 2 + uy * 1.4, (A[1] + B[1]) / 2 - ux * 1.4 - (Math.abs(uy) > 0.9 ? 0 : 0), txt, 2.2, 'c', false, Math.abs(rot) < 1e-6 ? 0 : rot);
  }
  function vykres(p, meta = {}) {
    const o = K.odvozene(p), P = [], k = kreslic(P);
    k.cara([[8, 8], [289, 8], [289, 202], [8, 202]], 0.35, true);
    // 1) boční pohled v horní poloze se spodní polohou čárkovaně
    const pr0 = bok(p, o, o.thMax, { koty: false }), pr1 = bok(p, o, o.thMin, { koty: false });
    const roz = o.druh === 'rameno' ? q => [q[1], q[0]] : q => q;
    const vse = pr0.concat(pr1).map(e => (o.druh === 'rameno' ? otoc(e) : e)), bb = obalP(vse);
    const m = MERITKA.find(x => (bb[2] - bb[0]) * x + 16 <= 150 && (bb[3] - bb[1]) * x <= 150) || MERITKA[MERITKA.length - 1];
    const vys = (bb[3] - bb[1]) * m, ox = 20 - bb[0] * m, oy = 22 + (160 + vys) / 2 + bb[1] * m, T = q => { const r = roz(q); return [ox + r[0] * m, oy - r[1] * m]; };
    k.text(14, 15, `Boční pohled · ${nazevM(m)} · horní poloha plně, spodní čárkovaně`, 2.8, 'l', true);
    const kresli = (pr, slabe) => { for (const e of pr) { if (e.t === 'l') k.cara(e.b.map(T), slabe ? 0.15 : (e.tr === 'rameno0' || e.tr === 'rameno1' ? 0.35 : 0.25), e.z, slabe || e.d ? 'c' : undefined); else if (e.t === 'c') { const [cx, cy] = T([e.cx, e.cy]); k.kruh(cx, cy, e.r * m, slabe ? 0.12 : 0.2); } } };
    kresli(pr1, true); kresli(pr0, false);
    // kóty výšky
    const K0 = K.klouby(o, o.thMax), K1 = K.klouby(o, o.thMin), zTop0 = o.desky ? K0.h : K0.z[o.n], zTop1 = o.desky ? K1.h : K1.z[o.n];
    const bbW = obalP(pr0.concat(pr1)), xk = bbW[2] + 6 / m, z0k = o.desky ? 0 : K0.z[0];
    kotaStr(k, T([xk, z0k]), T([xk, zTop0]), `${f(zTop0 - z0k, 1)}`, 0); kotaStr(k, T([xk + 7 / m, z0k]), T([xk + 7 / m, zTop1]), `${f(zTop1 - z0k, 1)}`, 0);
    // 2) rameno 1:1 nebo v měřítku
    const mR = MERITKA.find(x => (o.L + o.w) * x <= 100) || 0.05;
    const rx = 182, ry = 40, TR = (x, y) => [rx + (x + o.w / 2) * mR, ry - y * mR];
    k.text(178, 15, `Rameno · ${nazevM(mR)} · ${o.pocetRamen} ks`, 2.8, 'l', true);
    k.cara(pouzdro([0, 0], [o.L, 0], o.w).map(([x, y]) => TR(x, y)), 0.35, true);
    k.cara([TR(-o.w / 2 - 2, 0), TR(o.L + o.w / 2 + 2, 0)], 0.15, false, 'o');
    for (const x of [0, o.L / 2, o.L]) { const [cx, cy] = TR(x, 0); k.kruh(cx, cy, o.dh / 2 * mR, 0.2); }
    kotaStr(k, TR(0, -o.w / 2), TR(o.L / 2, -o.w / 2), f(o.L / 2, 1), 4);
    kotaStr(k, TR(0, -o.w / 2), TR(o.L, -o.w / 2), f(o.L, 1), 9);
    kotaStr(k, TR(o.L, -o.w / 2), TR(o.L, o.w / 2), f(o.w, 1), -6);
    k.text(rx, ry + o.w / 2 * mR + 16, `3 × Ø ${f(o.dh, 2)} · tloušťka ${f(o.t, 1)} mm`, 2.2);
    // 3) stěna s drážkou
    let yS = ry + o.w / 2 * mR + 24;
    if (o.desky) {
      const st = o.stena, mS = MERITKA.find(x => (st.x1 - st.x0) * x <= 100) || 0.05, zp = o.zp0;
      const TS = (x, z) => [rx + (x - st.x0) * mS, yS + 22 - (z - o.tD) * mS];
      k.text(178, yS, `Stěna s otvorem a drážkou · ${nazevM(mS)} · ${o.steny.length} ks na desku`, 2.6, 'l', true);
      k.cara(obd(st.x0, st.x1, o.tD, zp + st.nad).map(([x, z]) => TS(x, z)), 0.3, true);
      k.cara(obd(o.drazka.x0, o.drazka.x1, zp - o.hDrazky / 2, zp + o.hDrazky / 2).map(([x, z]) => TS(x, z)), 0.25, true);
      const [hx, hy] = TS(0, zp); k.kruh(hx, hy, o.dh / 2 * mS, 0.2);
      kotaStr(k, TS(o.drazka.x0, zp - o.hDrazky / 2), TS(o.drazka.x1, zp - o.hDrazky / 2), `drážka ${f(o.drazka.delka, 1)}`, 4 + (zp - o.hDrazky / 2 - o.tD) * mS);
      kotaStr(k, TS(0, zp + st.nad), TS(o.drazka.x0, zp + st.nad), f(o.drazka.x0, 1), -3);
      k.text(rx, yS + 34, `výška drážky ${f(o.hDrazky, 2)} · osa ${f(o.a, 1)} nad deskou · posuv ${f(o.posuv, 1)} + prvek ${f(o.prvekDrazky, 1)}`, 2.0);
      yS += 42;
    }
    // 4) parametry a kusovník
    k.text(178, yS, 'Parametry', 2.8, 'l', true);
    const rad = (meta.radky || []).slice(0, 12);
    rad.forEach(([a, b], i) => { const yy = yS + 4.5 + i * 3.5; k.text(178, yy, a, 2.0); k.text(285, yy, b, 2.0, 'r', true); });
    let yk = yS + 6 + rad.length * 3.5;
    k.text(178, yk, 'Kusovník', 2.8, 'l', true);
    (meta.kusovnik || []).slice(0, Math.max(0, Math.floor((182 - yk) / 3.3))).forEach(([a, b], i) => { const yy = yk + 4.5 + i * 3.3; k.text(178, yy, String(a).slice(0, 62), 1.8); k.text(285, yy, b, 1.8, 'r', true); });
    const ry0 = 184;
    k.cara([[172, ry0], [287, ry0], [287, 200], [172, 200]], 0.35, true);
    k.cara([[172, ry0 + 6], [287, ry0 + 6]], 0.2); k.cara([[244, ry0], [244, 200]], 0.2);
    k.text(174, ry0 + 4.3, (meta.nazev || p.nazev || 'Nůžkový zvedák').slice(0, 34), 2.9, 'l', true);
    k.text(246, ry0 + 4.3, meta.datum || '', 2.5);
    k.text(174, ry0 + 10.3, (meta.popis || K.popis(p)).slice(0, 70), 2.0);
    k.text(174, ry0 + 14.3, (meta.popis || K.popis(p)).slice(70, 140), 2.0);
    k.text(246, ry0 + 10.3, 'rozměry v mm', 2.3);
    const ky = 196;
    k.cara([[18, ky], [68, ky]], 0.35, false, undefined, { meritko: 50 }); k.cara([[18, ky - 1.5], [18, ky + 1.5]], 0.35); k.cara([[68, ky - 1.5], [68, ky + 1.5]], 0.35);
    k.text(43, ky - 1.6, 'kontrola tisku: 50 mm', 2.1, 'c');
    return { W: W4, H: H4, prvky: P, meritko: m };
  }

  /* ---------------- šablony 1:1 ---------------- */
  const FORMAT = { A4: [297, 210], A3: [420, 297] }, OKRAJ = 10, PREKRYV = 20;
  /** Ploché díly k výrobě (souřadnice v mm, y nahoru): rameno, stěna, desky. */
  function dilyPloche(p, o) {
    o = o || K.odvozene(p);
    const out = [], vr = d => Math.round(d * 10) / 10;
    out.push({ id: 'rameno', nazev: 'Rameno', kusu: o.pocetRamen, tloustka: o.t, x0: -o.w / 2, x1: o.L + o.w / 2, y0: -o.w / 2, y1: o.w / 2,
      obrys: pouzdro([0, 0], [o.L, 0], o.w), otvory: [0, o.L / 2, o.L].map((x, i) => ({ x, y: 0, d: o.dh, vrtak: vr(o.dh), popis: ['konec', 'střed', 'konec'][i] })), drazky: [] });
    if (o.desky) {
      const st = o.stena, zp = o.a;   // stěna od horní plochy desky
      const nk = 2 * o.steny.length;
      out.push({ id: 'stena', nazev: 'Stěna (pásek / úhelník)', kusu: nk, tloustka: o.tw, x0: st.x0, x1: st.x1, y0: 0, y1: o.a + st.nad,
        obrys: obd(st.x0, st.x1, 0, o.a + st.nad), otvory: [{ x: 0, y: zp, d: o.dh, vrtak: vr(o.dh), popis: 'pevný' }],
        drazky: [{ x0: o.drazka.x0, x1: o.drazka.x1, y0: zp - o.hDrazky / 2, y1: zp + o.hDrazky / 2 }] });
      for (const [id, D, naz] of [['dolni', o.dolni, o.druh === 'rameno' ? 'Nástěnná deska' : 'Spodní deska'], ['horni', o.horni, o.druh === 'rameno' ? 'Koncová deska' : 'Horní deska (plošina)']]) {
        const ot = [[D.X0 + 6, -D.D / 2 + 6], [D.X0 + 6, D.D / 2 - 6], [D.X1 - 6, -D.D / 2 + 6], [D.X1 - 6, D.D / 2 - 6]].map(([x, y]) => ({ x, y, d: 4.5, vrtak: 4.5, popis: 'M4' }));
        const cary = o.steny.map(s => obd(o.stena.x0, o.stena.x1, Math.min(s.y0, s.y1), Math.max(s.y0, s.y1)));
        if (id === 'dolni' && o.pohon) cary.push(obd(o.xB - o.bt / 2, o.xB + o.bt / 2, -o.bw / 2, o.bw / 2));
        out.push({ id, nazev: naz, kusu: 1, tloustka: o.tD, x0: D.X0, x1: D.X1, y0: -D.D / 2, y1: D.D / 2, obrys: obd(D.X0, D.X1, -D.D / 2, D.D / 2), otvory: ot, drazky: [], cary });
      }
    }
    return out;
  }
  function orez(b, a, c) {
    const out = []; let akt = null;
    for (let i = 0; i < b.length; i++) {
      const P1 = b[i], P2 = b[(i + 1) % b.length];
      const [x1, y1] = P1, [x2, y2] = P2;
      if ((x1 < a && x2 < a) || (x1 > c && x2 > c)) { akt = null; continue; }
      const lerp = x => y1 + (y2 - y1) * (x - x1) / ((x2 - x1) || 1e-12);
      let s = [x1, y1], e = [x2, y2];
      if (x1 < a) s = [a, lerp(a)]; else if (x1 > c) s = [c, lerp(c)];
      if (x2 < a) e = [a, lerp(a)]; else if (x2 > c) e = [c, lerp(c)];
      if (!akt || s[0] !== x1) { akt = [s]; out.push(akt); }
      akt.push(e);
      if (e[0] !== x2) akt = null;
    }
    return out;
  }
  function sablony(p, format) {
    const o = K.odvozene(p), dily = dilyPloche(p, o), [W, H] = FORMAT[format || p.vyroba.format] || FORMAT.A4;
    const strany = [], nova = () => { const s = { W, H, prvky: [] }; strany.push(s); return s; };
    const s0 = nova(), k0 = kreslic(s0.prvky);
    k0.text(OKRAJ + 2, OKRAJ + 8, `${p.nazev || 'Nůžkový zvedák'} – šablona 1:1`, 5, 'l', true);
    k0.text(OKRAJ + 2, OKRAJ + 14, `${o.vyr ? o.mat.nazev : '3D tisk'} · ramena ${f(o.w, 0)} × ${f(o.t, 1)} mm, rozteč L = ${f(o.L, 1)} mm · ${o.n} ${o.n === 1 ? 'článek' : o.n < 5 ? 'články' : 'článků'}`, 2.8);
    const qx = OKRAJ + 5, qy = OKRAJ + 22;
    k0.cara([[qx, qy], [qx + 100, qy], [qx + 100, qy + 100], [qx, qy + 100]], 0.3, true, undefined, { ctverec: 100 });
    for (let i = 10; i < 100; i += 10) { k0.cara([[qx + i, qy], [qx + i, qy + (i % 50 ? 3 : 6)]], 0.15); k0.cara([[qx, qy + i], [qx + (i % 50 ? 3 : 6), qy + i]], 0.15); }
    k0.text(qx + 50, qy + 50, 'kontrolní čtverec 100 × 100 mm', 3, 'c', true);
    k0.text(qx + 50, qy + 56, 'změřte – tiskněte na 100 %, bez přizpůsobení stránce', 2.4, 'c');
    const radky = ['Postup:', '1. Změřte čtverec (odchylka nejvýš 0,5 mm).', '2. Šablonu nalepte na materiál, dlouhé pruhy', '   přiložte na čárkovanou čáru – křížky lícují.', '3. Středy otvorů označte důlčíkem.',
      '4. Vrtejte Ø 2–3 mm, pak vrtákem podle popisu.', '5. Drážku vyvrtejte na koncích a vyřízněte', '   (pilka, fréza), hrany srovnejte pilníkem.', '6. Ramena vyrobte všechna podle jedné šablony –', '   rozteč otvorů musí být u všech stejná.', '', 'Díly:']
      .concat(dily.map(d => `${d.nazev} – ${d.kusu} ks, ${f(d.x1 - d.x0, 0)} × ${f(d.y1 - d.y0, 0)} × ${f(d.tloustka, 1)} mm`));
    radky.forEach((r, i) => k0.text(qx + 112, qy + 3 + i * 4.6, r, 2.6, 'l', /:$/.test(r)));
    const U = W - 2 * OKRAJ - 4;
    let s = null, k = null, y = 0;
    for (const d of dily) {
      const Lp = d.x1 - d.x0, vys = d.y1 - d.y0, hS = vys + 22;
      const kusy = [];
      if (Lp <= U) kusy.push([d.x0, d.x1]);
      else { let a = d.x0; for (;;) { const b = Math.min(a + U, d.x1); kusy.push([a, b]); if (b >= d.x1 - 1e-9) break; a = b - PREKRYV; } }
      kusy.forEach(([a, b], i) => {
        if (!s || y + hS > H - OKRAJ - 12) { s = nova(); k = kreslic(s.prvky); y = OKRAJ + 8; }
        const mx = OKRAJ + 2, yc = y + 10 + d.y1, X = x => mx + (x - a), Y = yy => yc - yy;
        k.text(mx, y + 3, `${d.nazev} · ${d.kusu} ks · ${f(d.tloustka, 1)} mm${kusy.length > 1 ? ` · pruh ${i + 1}/${kusy.length}` : ''} · 1:1`, 2.8, 'l', true);
        for (const u of orez(d.obrys, a, b)) k.cara(u.map(([x, yy]) => [X(x), Y(yy)]), 0.35, false, undefined, { dil: d.id, obrys: true });
        for (const c of d.cary || []) for (const u of orez(c, a, b)) k.cara(u.map(([x, yy]) => [X(x), Y(yy)]), 0.15, false, 'c');
        for (const q of d.drazky) for (const u of orez(obd(q.x0, q.x1, q.y0, q.y1), a, b)) k.cara(u.map(([x, yy]) => [X(x), Y(yy)]), 0.25, false, undefined, { dil: d.id, drazka: q });
        for (const q of d.otvory) if (q.x >= a - 1e-9 && q.x <= b + 1e-9) {
          const Xc = X(q.x), Yc = Y(q.y), r = q.d / 2, c = r + 3;
          k.kruh(Xc, Yc, r, 0.2, false, { dil: d.id, x: q.x, y: q.y, d: q.d });
          k.cara([[Xc - c, Yc], [Xc + c, Yc]], 0.12); k.cara([[Xc, Yc - c], [Xc, Yc + c]], 0.12); k.kruh(Xc, Yc, 0.35, 0.1, true);
          k.text(Xc + 1, Yc - r - 1.2, `Ø ${f(q.vrtak, 1)}`, 2.0);
        }
        const spoj = (J, cislo, text) => {
          k.cara([[X(J), Y(d.y1) - 5], [X(J), Y(d.y0) + 5]], 0.3, false, 'c', { spoj: cislo, dil: d.id, J });
          for (const yy of [Y(d.y1) + 2, Y(d.y0) - 2]) { k.cara([[X(J) - 2, yy], [X(J) + 2, yy]], 0.2); k.kruh(X(J), yy, 1.2, 0.2, false, { lic: cislo, dil: d.id, J }); }
          k.text(X(J) + 1.5, Y(d.y1) - 6, text, 2.0);
        };
        if (i > 0) spoj(a + PREKRYV / 2, i, `ustřihnout zde, přiložit na pruh ${i}`);
        if (i < kusy.length - 1) spoj(b - PREKRYV / 2, i + 1, `sem přiložit pruh ${i + 2}`);
        y += hS;
      });
    }
    strany.forEach((st, i) => {
      const kk = kreslic(st.prvky);
      kk.text(W - OKRAJ, OKRAJ - 3, `Nůžkový zvedák – šablona 1:1 · strana ${i + 1}/${strany.length}`, 2.2, 'r');
      const ky = H - OKRAJ + 2;
      kk.cara([[OKRAJ, ky], [OKRAJ + 50, ky]], 0.3, false, undefined, { meritko: 50 }); kk.cara([[OKRAJ, ky - 1.5], [OKRAJ, ky + 1.5]], 0.3); kk.cara([[OKRAJ + 50, ky - 1.5], [OKRAJ + 50, ky + 1.5]], 0.3);
      kk.text(OKRAJ + 52, ky + 0.8, '50 mm', 2.2);
    });
    return strany;
  }

  const API = { bok, bokSvg, obalP, vykres, sablony, dilyPloche, pouzdro, FORMAT, PREKRYV };
  if (uzel) module.exports = API; else window.NUZKY_VYK = API;
})();
