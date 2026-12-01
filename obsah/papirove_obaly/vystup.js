/* ============================================================
   papirove_obaly/vystup.js – výstupy bez DOM: scéna čar ve vrstvách, rozvrh archu
   (více kusů na arch / dělení na listy s přesahem), SVG (náhled i tisk s potiskem),
   SVG pro plotr/laser ve vrstvách, DXF R12, PDF 1:1 přes jsPDF (konstruktor zvenku,
   potisk jako rastr připravený v UI). Souřadnice v mm, osa y dolů.
   ============================================================ */
(function (koren) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const J = node ? require('./jadro.js') : koren.PAPOBAL;
  const DR = node ? require('./druhy.js') : koren.PAPOBAL_DRUHY;
  const F = (n) => (+(+n).toFixed(3));
  const fmt = J.fmt;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dosad = (s, p) => p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? p[k] : m)) : String(s);
  const T0 = (s, p) => dosad(s, p);

  const VRSTVY = {
    REZ: { nazev: 'Řez', barva: '#000000', plotr: '#ff0000', dxf: 1, carky: null, w: 0.3 },
    HORA: { nazev: 'Ohyb – hora', barva: '#c0392b', plotr: '#0000ff', dxf: 5, carky: [3, 1.2, 0.6, 1.2], w: 0.25 },
    UDOLI: { nazev: 'Ohyb – údolí', barva: '#2e6bc4', plotr: '#0000ff', dxf: 4, carky: [2, 1.4], w: 0.25 },
    PERF: { nazev: 'Perforace', barva: '#008a2e', plotr: '#00a000', dxf: 3, carky: [1, 1], w: 0.25 },
    LEPIDLO: { nazev: 'Lepení', barva: '#c27c00', plotr: '#c27c00', dxf: 30, carky: null, w: 0.15 },
    FOLIE: { nazev: 'Fólie okénka', barva: '#7a3db8', plotr: '#7a3db8', dxf: 6, carky: [1.5, 1], w: 0.15 },
    SPADAVKA: { nazev: 'Spadávka', barva: '#e0218a', plotr: '#e0218a', dxf: 210, carky: [1, 1], w: 0.12 },
    BEZPECNA: { nazev: 'Bezpečná zóna', barva: '#00a3c4', plotr: '#00a3c4', dxf: 140, carky: [1, 1], w: 0.12 },
    POPIS: { nazev: 'Popisky', barva: '#8a8a8a', plotr: '#808080', dxf: 8, carky: null, w: 0.1 }
  };

  /* ---------- pomocná geometrie ---------- */
  // odsazení uzavřené smyčky (kladné = ven), pokos s omezením (zkosení)
  function odsadSmycku(loop, d) {
    if (!d) return loop.slice();
    const n = loop.length, s = Math.sign(J.plochaPoly(loop)) || 1, out = [];
    const nrm = (a, b) => { const u = J.norm2([b[0] - a[0], b[1] - a[1]]); return s > 0 ? [u[1], -u[0]] : [-u[1], u[0]]; };
    for (let i = 0; i < n; i++) {
      const a = loop[(i - 1 + n) % n], b = loop[i], c = loop[(i + 1) % n];
      const n1 = nrm(a, b), n2 = nrm(b, c);
      const m = J.norm2([n1[0] + n2[0], n1[1] + n2[1]]), cosu = m[0] * n1[0] + m[1] * n1[1];
      if (cosu > 0.5) out.push([b[0] + m[0] * d / cosu, b[1] + m[1] * d / cosu]);
      else { out.push([b[0] + n1[0] * d, b[1] + n1[1] * d]); out.push([b[0] + n2[0] * d, b[1] + n2[1] * d]); }
    }
    return out;
  }
  function srafa(poly, r) {
    const out = [], proj = poly.map(p => p[0] + p[1]);
    const mn = Math.min(...proj), mx = Math.max(...proj);
    for (let c = Math.ceil(mn / r) * r; c < mx; c += r) {
      const xs = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], fa = a[0] + a[1] - c, fb = b[0] + b[1] - c;
        if ((fa < 0) !== (fb < 0)) { const u = fa / (fa - fb); xs.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]); }
      }
      xs.sort((p, q) => p[0] - q[0]);
      for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
    }
    return out;
  }
  // čárkovaná čára jako samostatné úseky (perforace pro plotr bez perforačního nože)
  function nacarkuj(body, rez, mez) {
    const out = [];
    for (let i = 0; i + 1 < body.length; i++) {
      const a = body[i], b = body[i + 1], L = J.dist(a, b); if (L < 1e-6) continue;
      for (let s = 0; s < L; s += rez + mez) { const e = Math.min(L, s + rez), u = s / L, v = e / L; out.push([[a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]]); }
    }
    return out;
  }

  /* ---------- scéna kusu (sada dílů) v souřadnicích kusu ---------- */
  // volby: { popisky, spadavka (mm, kreslí se jen s potiskem), bezpecna (mm), t (překlad) }
  function scena(model, volby) {
    volby = volby || {};
    const t = volby.t || T0, cary = [], texty = [];
    const potisk = !!volby.potisk;
    for (const z of model.dily) {
      const g = z.geo, d = z.dil;
      cary.push({ v: 'REZ', b: g.obrys, z: true });
      for (const h of g.diry) cary.push({ v: 'REZ', b: h, z: true });
      for (const r of g.rezy) cary.push({ v: 'REZ', b: r });
      for (const o of g.ohyby) cary.push({ v: o.typ === 'udoli' ? 'UDOLI' : 'HORA', b: [o.a, o.b] });
      for (const p of g.perf) cary.push({ v: 'PERF', b: p });
      for (const l of g.lepidlo) { cary.push({ v: 'LEPIDLO', b: l, z: true }); for (const u of srafa(l, 2.5)) cary.push({ v: 'LEPIDLO', b: u, srafa: true }); }
      for (const f of g.folie) cary.push({ v: 'FOLIE', b: f, z: true });
      if (potisk && volby.spadavka > 0) cary.push({ v: 'SPADAVKA', b: odsadSmycku(g.obrys, volby.spadavka), z: true });
      const skupiny = new Map();
      for (const p of d.panely) { if (!skupiny.has(p.skup)) skupiny.set(p.skup, []); skupiny.get(p.skup).push(p); }
      for (const [skup, pp] of skupiny) {
        const p0 = pp[0];
        if (potisk && volby.bezpecna > 0 && p0.potisk && ['stena', 'vicko', 'dno', 'ucho', 'stit', 'chlopen'].includes(p0.druh)) {
          if (pp.length === 1) { const v = J.odsadKonvexni(p0.poly, -volby.bezpecna); if (v && Math.abs(J.plochaPoly(v)) > 4) cary.push({ v: 'BEZPECNA', b: v, z: true }); }
          else { const bb = J.bbox(pp.flatMap(p => p.poly)), b = volby.bezpecna; if (bb.w > 2 * b + 2 && bb.h > 2 * b + 2) cary.push({ v: 'BEZPECNA', b: J.R(bb.minx + b, bb.miny + b, bb.w - 2 * b, bb.h - 2 * b), z: true }); }
        }
        if (volby.popisky && p0.nazev) {
          const ram = J.ramecSkupiny(d, skup, model.P.t);
          if (!ram || Math.min(ram.sirka, ram.vyska) < 9) continue;
          const vel = Math.max(2.2, Math.min(5, Math.min(ram.sirka, ram.vyska) * 0.11));
          const text = t(p0.nazev);
          if (text.length * vel * 0.55 > ram.sirka * 0.95 && text.length * vel * 0.55 > ram.vyska * 0.95) continue;
          const uhel = Math.atan2(ram.right[1], ram.right[0]) * 180 / Math.PI;
          // když je panel úzký a text se nevejde, otočit podél delší strany
          let u = uhel; if (text.length * vel * 0.55 > ram.sirka * 0.95) u += -90;
          texty.push({ x: ram.stred[0], y: ram.stred[1], text, vel, uhel: u, v: 'POPIS' });
        }
      }
    }
    const vse = cary.filter(c => c.v === 'REZ' || c.v === 'SPADAVKA').flatMap(c => c.b);
    return { cary, texty, box: J.bbox(vse.length ? vse : [[0, 0], [1, 1]]) };
  }

  /* ---------- rozvrh archu ---------- */
  // volby: { format, orientace ('p'|'l'|'auto'), okraj, sirka, vyska, mezera, kusu (0 = plný arch), prekryv, spadavka, potisk, otaceni }
  function rozvrh(model, volby) {
    volby = Object.assign({ format: 'A4', orientace: 'auto', okraj: 6, mezera: 3, kusu: 1, prekryv: 10, spadavka: 0, potisk: false, otaceni: true }, volby || {});
    const b = volby.potisk ? Math.max(0, volby.spadavka || 0) : 0;
    const mezera = Math.max(volby.mezera, 2 * b);
    const smycky = model.dily.map(z => z.geo.obrys);
    const box = J.bbox(smycky.flat());
    const orient = volby.orientace === 'auto' ? ['p', 'l'] : [volby.orientace];
    let nejlepsi = null;
    for (const o of orient) {
      const arch = J.rozmerArchu({ format: volby.format, orientace: o, okraj: Math.max(volby.okraj, b), sirka: volby.sirka, vyska: volby.vyska });
      const r = J.rozmisti(smycky, box, arch, { mezera, max: Infinity, otaceni: volby.otaceni });
      if (!nejlepsi || r.n > nejlepsi.r.n) nejlepsi = { arch, r, o };
    }
    const archOkraj = nejlepsi.arch;
    if (nejlepsi.r.n > 0) {
      const n = nejlepsi.r.n, celkem = volby.kusu > 0 ? volby.kusu : n, stran = Math.ceil(celkem / n);
      // pro požadovaný počet menší než plný arch znovu rozmístit (vycentrovat)
      const stranky = [];
      let zbyva = celkem;
      for (let i = 0; i < stran; i++) {
        const k = Math.min(n, zbyva); zbyva -= k;
        const r = k === n ? nejlepsi.r : J.rozmisti(smycky, box, archOkraj, { mezera, max: k, otaceni: volby.otaceni });
        stranky.push({ kusy: r.kusy.slice(0, k) });
      }
      return { rezim: 'arch', arch: archOkraj, box, naArch: n, celkem, stranky, vzor: nejlepsi.r.nazev, spadavka: b, mezera };
    }
    // nevejde se – dělení na listy (vybrat orientaci listu i kusu s nejmenším počtem listů)
    let best = null;
    for (const o of orient) for (const rot of [0, 90]) {
      const arch = J.rozmerArchu({ format: volby.format, orientace: o, okraj: Math.max(volby.okraj, 5), sirka: volby.sirka, vyska: volby.vyska });
      const [w, h] = J.rozmerOtoceny(box, rot);
      const bb = { w: w + 2 * b, h: h + 2 * b };
      const dl = J.rozdelNaListy(bb, arch, volby.prekryv);
      const nn = dl.nx * dl.ny;
      if (!best || nn < best.nn) best = { nn, arch, rot, dl, w, h };
    }
    const stranky = [];
    for (let iy = 0; iy < best.dl.ny; iy++) for (let ix = 0; ix < best.dl.nx; ix++) stranky.push({ dlazdice: { ix, iy, x0: ix * (best.dl.uw - best.dl.prekryv), y0: iy * (best.dl.uh - best.dl.prekryv) } });
    return { rezim: 'listy', arch: best.arch, box, naArch: 0, celkem: 1, rot: best.rot, nx: best.dl.nx, ny: best.dl.ny, uw: best.dl.uw, uh: best.dl.uh, prekryv: volby.prekryv, stranky, spadavka: b, mezera, kus: { x: b, y: b, rot: best.rot } };
  }
  // transformace kusu → strana (afinní matice [a,b,c,d,e,f] pro SVG/plátno)
  function maticeKusu(box, kus) {
    const tr = J.transformKusu(box, kus);
    const o = tr([0, 0]), ex = tr([1, 0]), ey = tr([0, 1]);
    return [ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]];
  }
  // kusy na stránce v souřadnicích strany (u listů posunuté o dlaždici)
  function kusyStrany(rz, str) {
    if (rz.rezim === 'arch') return str.kusy;
    const d = str.dlazdice, ok = rz.arch.okraj;
    return [{ x: rz.kus.x - d.x0 + ok, y: rz.kus.y - d.y0 + ok, rot: rz.kus.rot }];
  }

  /* ---------- SVG ---------- */
  const cesta = (b, z) => 'M' + b.map(p => F(p[0]) + ' ' + F(p[1])).join('L') + (z ? 'Z' : '');
  // obsah jednoho kusu (souřadnice kusu); potisk = ops z PAPOBAL_DRUHY.potiskOps, obrazky = { id: {data, w, h} }
  function svgKus(model, sc, ops, volby, idPrefix) {
    volby = volby || {};
    const vrstvy = volby.vrstvy || Object.keys(VRSTVY), out = [];
    const obr = volby.obrazky || {}; let nclip = 0;
    const pref = idPrefix || 'k';
    if (ops && ops.length) {
      out.push('<g class="potisk">');
      for (const op of ops) {
        if (op.typ === 'pozadi') {
          const d = cesta(op.obrys, true) + op.diry.map(h => cesta(h, true)).join('');
          out.push(`<path d="${d}" fill="${esc(op.barva)}" fill-rule="evenodd"${op.spadavka > 0 ? ` stroke="${esc(op.barva)}" stroke-width="${F(2 * op.spadavka)}" stroke-linejoin="round"` : ''}/>`);
          continue;
        }
        const id = pref + 'c' + (nclip++);
        out.push(`<clipPath id="${id}"><path d="${op.clip.map(c => cesta(c, true)).join('')}"/></clipPath>`);
        if (op.typ === 'barva') out.push(`<path d="${op.clip.map(c => cesta(c, true)).join('')}" fill="${esc(op.barva)}"/>`);
        else if (op.typ === 'obrazek') {
          const o = obr[op.obr]; if (!o || !o.data) continue;
          out.push(`<g clip-path="url(#${id})"><image href="${o.data}" x="${F(-op.w / 2)}" y="${F(-op.h / 2)}" width="${F(op.w)}" height="${F(op.h)}" preserveAspectRatio="none" transform="matrix(${op.m.map(F).join(' ')})"/></g>`);
        } else if (op.typ === 'text') {
          const radky = op.text.split('\n'), lh = op.vel * 1.2, y0 = -(radky.length - 1) * lh / 2;
          out.push(`<g clip-path="url(#${id})"><text transform="matrix(${op.m.map(F).join(' ')})" font-size="${F(op.vel)}" font-family="${esc(op.pismo)}"${op.tucne ? ' font-weight="bold"' : ''} fill="${esc(op.barva)}" text-anchor="middle" dominant-baseline="central">` +
            radky.map((r, i) => `<tspan x="0" y="${F(y0 + i * lh)}">${esc(r)}</tspan>`).join('') + '</text></g>');
        }
      }
      out.push('</g>');
    }
    for (const v of vrstvy) {
      if (v === 'POPIS') continue;
      const cs = sc.cary.filter(c => c.v === v); if (!cs.length) continue;
      const V = VRSTVY[v], barva = volby.plotr ? V.plotr : V.barva;
      const w = volby.plotr ? 0.1 : V.w;
      const dash = !volby.plotr && V.carky ? ` stroke-dasharray="${V.carky.join(' ')}"` : '';
      out.push(`<g class="v-${v}" fill="none" stroke="${barva}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash}>`);
      for (const c of cs) out.push(`<path d="${cesta(c.b, c.z)}"${c.srafa ? ' stroke-width="0.08"' : ''}/>`);
      out.push('</g>');
    }
    if (vrstvy.includes('POPIS')) for (const tx of sc.texty) out.push(`<text x="${F(tx.x)}" y="${F(tx.y)}" transform="rotate(${F(tx.uhel)} ${F(tx.x)} ${F(tx.y)})" font-size="${F(tx.vel)}" font-family="Liberation Sans, Arial, sans-serif" fill="${VRSTVY.POPIS.barva}" text-anchor="middle" dominant-baseline="central">${esc(tx.text)}</text>`);
    return out.join('');
  }
  // náhled jednoho kusu (bez archu)
  function svgNahled(model, sc, ops, volby) {
    const b = sc.box, m = 4;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${F(b.minx - m)} ${F(b.miny - m)} ${F(b.w + 2 * m)} ${F(b.h + 2 * m)}" width="${F(b.w + 2 * m)}mm" height="${F(b.h + 2 * m)}mm">` + svgKus(model, sc, ops, volby, 'n') + '</svg>';
  }
  // strana archu (souřadnice strany v mm)
  function svgStrana(model, sc, ops, rz, str, volby) {
    volby = volby || {};
    const A = rz.arch, out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 ${F(A.w)} ${F(A.h)}" width="${F(A.w)}mm" height="${F(A.h)}mm">`);
    out.push(`<rect width="${F(A.w)}" height="${F(A.h)}" fill="#fff"/>`);
    if (volby.okrajArchu) out.push(`<rect x="${F(A.okraj)}" y="${F(A.okraj)}" width="${F(A.w - 2 * A.okraj)}" height="${F(A.h - 2 * A.okraj)}" fill="none" stroke="#c8ced8" stroke-width="0.3" stroke-dasharray="2 2"/>`);
    const clip = rz.rezim === 'listy';
    if (clip) out.push(`<clipPath id="list"><rect x="${F(A.okraj)}" y="${F(A.okraj)}" width="${F(rz.uw)}" height="${F(rz.uh)}"/></clipPath><g clip-path="url(#list)">`);
    kusyStrany(rz, str).forEach((k, i) => {
      const m = maticeKusu(rz.box, k);
      out.push(`<g transform="matrix(${m.map(F).join(' ')})">` + svgKus(model, sc, ops, volby, 's' + i) + '</g>');
    });
    if (clip) out.push('</g>');
    out.push('</svg>');
    return out.join('');
  }
  // SVG pro plotr / laser: vrstvy řez, rýhování, perforace, potisk (podklad, ne k řezání)
  function svgPlotr(model, sc, rz, volby) {
    volby = volby || {};
    const str = rz.rezim === 'arch' ? rz.stranky[0] : null;
    const kusy = str ? str.kusy : [{ x: 0, y: 0, rot: 0 }];
    const W = str ? rz.arch.w : rz.box.w, H = str ? rz.arch.h : rz.box.h;
    const box = rz.box;
    const tr = (k) => J.transformKusu(box, k);
    const vrstva = (id, nazev, barva, obsah) => `<g id="${id}" inkscape:label="${nazev}" inkscape:groupmode="layer" fill="none" stroke="${barva}" stroke-width="0.1" stroke-linecap="round">${obsah}</g>`;
    const cary = (filtr, rozdelit) => kusy.map(k => { const f = tr(k); return sc.cary.filter(filtr).map(c => {
      if (rozdelit) return nacarkuj(c.b.map(f), 1, 1).map(u => `<path d="${cesta(u)}"/>`).join('');
      return `<path d="${cesta(c.b.map(f), c.z)}"/>`;
    }).join(''); }).join('');
    let s = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 ${F(W)} ${F(H)}" width="${F(W)}mm" height="${F(H)}mm">`;
    s += vrstva('rez', 'rez', '#ff0000', cary(c => c.v === 'REZ'));
    s += vrstva('ryhovani', 'ryhovani (ohyby)', '#0000ff', cary(c => c.v === 'HORA' || c.v === 'UDOLI'));
    s += vrstva('perforace', 'perforace', '#00a000', cary(c => c.v === 'PERF', !!volby.perfJakoRez));
    s += vrstva('potisk', 'potisk (nerezat)', '#808080', cary(c => ['SPADAVKA', 'BEZPECNA', 'LEPIDLO', 'FOLIE'].includes(c.v) && !c.srafa));
    return s + '</svg>';
  }

  /* ---------- DXF R12 ---------- */
  function prepisDxf(s) { return String(s).replace(/[^\x20-\x7e]/g, (c) => c === '×' ? 'x' : '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')); }
  function dxf(model, sc, rz, volby) {
    volby = volby || {};
    const str = rz.rezim === 'arch' ? rz.stranky[0] : null;
    const kusy = str ? str.kusy : [{ x: 0, y: 0, rot: 0 }];
    const H = str ? rz.arch.h : rz.box.h, W = str ? rz.arch.w : rz.box.w;
    const L = [], g = (k, v) => { L.push(String(k)); L.push(String(v)); }, n = (x) => (Math.round(x * 1e4) / 1e4).toString();
    const jmena = { REZ: 'REZ', HORA: 'OHYB_HORA', UDOLI: 'OHYB_UDOLI', PERF: 'PERFORACE', LEPIDLO: 'LEPIDLO', FOLIE: 'FOLIE', SPADAVKA: 'SPADAVKA', BEZPECNA: 'BEZPECNA', POPIS: 'POPIS' };
    const typCary = { HORA: 'DASHDOT', UDOLI: 'DASHED', PERF: 'DOT', FOLIE: 'DASHED', SPADAVKA: 'DOT', BEZPECNA: 'DOT' };
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 4); g(9, '$MEASUREMENT'); g(70, 1);
    g(9, '$EXTMIN'); g(10, 0); g(20, 0); g(9, '$EXTMAX'); g(10, n(W)); g(20, n(H)); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES');
    g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 4);
    const lt = (jm, popis, vz) => { g(0, 'LTYPE'); g(2, jm); g(70, 0); g(3, popis); g(72, 65); g(73, vz.length); g(40, n(vz.reduce((s, x) => s + Math.abs(x), 0))); for (const x of vz) g(49, n(x)); };
    lt('CONTINUOUS', 'Solid line', []); lt('DASHED', '__ __ __', [2, -1.4]); lt('DASHDOT', '__ . __ .', [3, -1.2, 0.6, -1.2]); lt('DOT', '. . . .', [1, -1]);
    g(0, 'ENDTAB');
    g(0, 'TABLE'); g(2, 'LAYER'); g(70, Object.keys(jmena).length);
    for (const v of Object.keys(jmena)) { g(0, 'LAYER'); g(2, jmena[v]); g(70, 0); g(62, VRSTVY[v].dxf); g(6, typCary[v] || 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES');
    for (const k of kusy) {
      const f = J.transformKusu(rz.box, k), P = (p) => { const q = f(p); return [q[0], H - q[1]]; };
      for (const c of sc.cary) {
        if (c.srafa && !volby.srafy) continue;
        const b = c.b.map(P), vr = jmena[c.v];
        if (b.length === 2 && !c.z) { g(0, 'LINE'); g(8, vr); g(10, n(b[0][0])); g(20, n(b[0][1])); g(30, 0); g(11, n(b[1][0])); g(21, n(b[1][1])); g(31, 0); continue; }
        g(0, 'POLYLINE'); g(8, vr); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, c.z ? 1 : 0);
        for (const p of b) { g(0, 'VERTEX'); g(8, vr); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); }
        g(0, 'SEQEND'); g(8, vr);
      }
      if (volby.texty !== false) for (const tx of sc.texty) {
        const p = P([tx.x, tx.y]), ang = -tx.uhel + (k.rot ? -k.rot : 0);
        g(0, 'TEXT'); g(8, 'POPIS'); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); g(40, n(tx.vel * 0.7)); g(1, prepisDxf(tx.text)); if (ang) g(50, n(ang));
        g(72, 1); g(73, 2); g(11, n(p[0])); g(21, n(p[1])); g(31, 0);
      }
    }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return L.join('\r\n') + '\r\n';
  }

  /* ---------- PDF ---------- */
  // volby: { pismo (TTF base64), rastry { [rot]: {data, x0, y0, w, h} } (potisk kusu v natočení), info (úvodní list), t, nazev }
  function pocetStran(rz, volby) { return rz.stranky.length + (volby && volby.info ? 1 : 0); }
  function pdf(JsPDF, model, sc, rz, volby) {
    volby = volby || {};
    const t = volby.t || T0, A = rz.arch;
    const doc = new JsPDF({ unit: 'mm', format: [Math.min(A.w, A.h), Math.max(A.w, A.h)], orientation: A.w > A.h ? 'landscape' : 'portrait', compress: true });
    let uni = false;
    if (volby.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', volby.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    const tx = (s) => uni ? String(s) : String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/×/g, 'x').replace(/[–—]/g, '-').replace(/·/g, '-').replace(/[„“”]/g, '"').replace(/≈/g, '~').replace(/²/g, '2').replace(/°/g, ' st.').replace(/[^\x20-\x7e]/g, '?');
    const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const nazev = volby.nazev || t(model.druh.nazev);
    doc.setProperties({ title: nazev + ' – ' + t('rozvin'), creator: 'Papírové obaly (lavionus.github.io/site)' });
    const nova = (prvni) => { if (!prvni) doc.addPage([Math.min(A.w, A.h), Math.max(A.w, A.h)], A.w > A.h ? 'landscape' : 'portrait'); };
    let prvni = true;
    const P = model.P;
    const rozmeryText = t('{druh}: vnitřní {d} × {s} × {v} mm, materiál {tl} mm / {g} g/m²', { druh: t(model.druh.nazev), d: fmt(P.D), s: fmt(P.S), v: fmt(P.V), tl: fmt(P.t, 2), g: P.g });
    if (volby.info) {
      nova(true); prvni = false;
      const m = A.okraj + 4; let y = m + 4;
      doc.setFontSize(15); doc.setTextColor(0); doc.text(tx(nazev), m, y); y += 8;
      doc.setFontSize(9.5);
      const radky = [rozmeryText,
        t('Rozvin {w} × {h} mm, plocha {pl} cm², hmotnost ≈ {hm} g, řez {r} m, ohyby {o} m', { w: fmt(model.sirka), h: fmt(model.vyska), pl: fmt(model.plochaMm2 / 100, 0), hm: fmt(model.hmotnostG, 1), r: fmt(model.delky.rez / 1000, 2), o: fmt((model.delky.hora + model.delky.udoli) / 1000, 2) }),
        rz.rezim === 'arch' ? t('Arch {f} {w} × {h} mm: {n} ks na arch, celkem {c} ks na {s} listech.', { f: volby.format || '', w: fmt(A.w), h: fmt(A.h), n: rz.naArch, c: rz.celkem, s: rz.stranky.length })
          : t('Rozvin se nevejde na arch – rozdělen na {nx} × {ny} = {n} listů s překryvem {p} mm. Listy slepte podle značek.', { nx: rz.nx, ny: rz.ny, n: rz.stranky.length, p: fmt(rz.prekryv) })];
      for (const r of radky) { const l = doc.splitTextToSize(tx(r), A.w - 2 * m); doc.text(l, m, y); y += 4.8 * l.length; }
      y += 3;
      for (const v of ['REZ', 'HORA', 'UDOLI', 'PERF', 'LEPIDLO', 'FOLIE', 'SPADAVKA', 'BEZPECNA']) {
        if (!sc.cary.some(c => c.v === v)) continue;
        const V = VRSTVY[v]; doc.setDrawColor(...hex(V.barva)); doc.setLineWidth(0.4); doc.setLineDashPattern(V.carky || [], 0);
        doc.line(m, y - 1.2, m + 16, y - 1.2); doc.setLineDashPattern([], 0); doc.setTextColor(0); doc.text(tx(t(V.nazev)), m + 20, y); y += 5;
      }
      y += 3;
      const postup = [t('Tiskněte ve skutečné velikosti (100 %, bez „přizpůsobit stránce“) – kontrolní čtverec musí mít 10 × 10 mm.'),
        t('Ohyby před vystřižením prorýhujte podle pravítka (tupý nůž, vypsaná propiska, kostka na papír).'),
        t('Hora = ohnout od sebe (hřbet ohybu k vám), údolí = ohnout k sobě.'),
        t('Lepte jen šrafované plochy, lepidlo nanášejte tence (disperzní lepidlo, oboustranná páska).')];
      for (const r of postup) { const l = doc.splitTextToSize(tx('• ' + r), A.w - 2 * m); doc.text(l, m, y); y += 4.8 * l.length; }
      // mapa listů
      if (rz.rezim === 'listy') {
        const mw = A.w - 2 * m, mh = A.h - y - m - 18, k = Math.min(mw / (rz.uw + (rz.nx - 1) * (rz.uw - rz.prekryv)), mh / (rz.uh + (rz.ny - 1) * (rz.uh - rz.prekryv)));
        doc.setDrawColor(0, 110, 200); doc.setLineWidth(0.2); doc.setFontSize(7);
        for (const s of rz.stranky) { const d = s.dlazdice; doc.rect(m + d.x0 * k, y + 4 + d.y0 * k, rz.uw * k, rz.uh * k); doc.setTextColor(0, 110, 200); doc.text((d.iy + 1) + '/' + (d.ix + 1), m + d.x0 * k + 1.5, y + 4 + d.y0 * k + 3.5); }
      }
      kontrolniCtverec(doc, A.w - A.okraj - 12, A.h - A.okraj - 12, tx);
    }
    const ramec = (s) => s;
    rz.stranky.forEach((str, si) => {
      nova(prvni); prvni = false;
      const kusy = kusyStrany(rz, str);
      const listy = rz.rezim === 'listy';
      if (listy) { doc.saveGraphicsState(); doc.rect(A.okraj, A.okraj, rz.uw, rz.uh, null); doc.clip(); doc.discardPath(); }
      // nejdřív potisk všech kusů (rastry se mohou překrývat s okolím zapadajících kusů), pak čáry
      for (const k of kusy) {
        const r = volby.rastry && volby.rastry[k.rot % 360];
        if (r) { const o = [k.x + r.x0, k.y + r.y0]; try { doc.addImage(r.data, r.format || 'JPEG', o[0], o[1], r.w, r.h, 'potisk' + (k.rot % 360), 'FAST'); } catch (e) { /* obrázek se nepovedl – pokračovat bez potisku */ } }
      }
      for (const k of kusy) {
        const tr = J.transformKusu(rz.box, k);
        for (const c of sc.cary) {
          const V = VRSTVY[c.v];
          if (c.v === 'POPIS') continue;
          doc.setDrawColor(...hex(V.barva)); doc.setLineWidth(c.srafa ? 0.08 : V.w); doc.setLineDashPattern(V.carky || [], 0);
          const b = c.b.map(tr); if (c.z) b.push(b[0]);
          if (b.length < 2) continue;
          const rel = []; for (let i = 1; i < b.length; i++) rel.push([b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]]);
          doc.lines(rel, b[0][0], b[0][1], [1, 1], 'S', false);
        }
        doc.setLineDashPattern([], 0);
        for (const tt of sc.texty) {
          const p = tr([tt.x, tt.y]);
          doc.setFontSize(tt.vel / 0.3528); doc.setTextColor(...hex(VRSTVY.POPIS.barva));
          doc.text(tx(tt.text), p[0], p[1], { angle: -(tt.uhel + k.rot), align: 'center', baseline: 'middle' });
        }
        // ořezové značky v rozích kusu (při spadávce)
        if (!listy && rz.spadavka > 0) {
          const [w, h] = J.rozmerOtoceny(rz.box, k.rot), z = Math.min(4, rz.mezera / 2 + 3);
          doc.setDrawColor(0); doc.setLineWidth(0.1);
          for (const [x, y, sx, sy] of [[k.x, k.y, -1, -1], [k.x + w, k.y, 1, -1], [k.x, k.y + h, -1, 1], [k.x + w, k.y + h, 1, 1]]) {
            doc.line(x + sx * (rz.spadavka + 1), y, x + sx * (rz.spadavka + 1 + z), y); doc.line(x, y + sy * (rz.spadavka + 1), x, y + sy * (rz.spadavka + 1 + z));
          }
        }
      }
      if (listy) {
        doc.restoreGraphicsState();
        const m = A.okraj, d = str.dlazdice;
        doc.setDrawColor(0); doc.setLineWidth(0.15);
        for (const [x, y] of [[m, m], [m + rz.uw, m], [m, m + rz.uh], [m + rz.uw, m + rz.uh]]) { doc.line(x - 4, y, x + 4, y); doc.line(x, y - 4, x, y + 4); doc.circle(x, y, 1.5, 'S'); }
        doc.setDrawColor(120); doc.setLineDashPattern([1, 1], 0);
        if (d.ix > 0) doc.line(m + rz.prekryv, m, m + rz.prekryv, m + rz.uh);
        if (d.iy > 0) doc.line(m, m + rz.prekryv, m + rz.uw, m + rz.prekryv);
        doc.setLineDashPattern([], 0);
      }
      // pata: popis, měřítko
      doc.setFontSize(6.5); doc.setTextColor(90);
      const pata = (listy ? t('list řádek {r}/{nr}, sloupec {s}/{ns} – překryv {p} mm vlevo a nahoře, zarovnat podle tečkované čáry', { r: str.dlazdice.iy + 1, nr: rz.ny, s: str.dlazdice.ix + 1, ns: rz.nx, p: fmt(rz.prekryv) }) : t('strana {i}/{n} · {k} ks', { i: si + 1, n: rz.stranky.length, k: kusy.length })) + ' · ' + rozmeryText + ' · ' + t('tisk 1:1');
      const yP = A.h - Math.max(2.5, A.okraj / 2 - 1);
      doc.text(tx(pata), A.okraj, yP, { maxWidth: A.w - 2 * A.okraj - 58 });
      if (A.okraj >= 5) {
        const sx = A.w - A.okraj - 50, sy = A.h - Math.max(2, A.okraj / 2);
        doc.setDrawColor(0); doc.setLineWidth(0.25);
        doc.line(sx, sy, sx + 50, sy); for (let i = 0; i <= 5; i++) doc.line(sx + i * 10, sy - (i % 5 ? 1 : 2), sx + i * 10, sy);
        doc.setFontSize(6); doc.setTextColor(0); doc.text('50 mm', sx - 1, sy - 0.6, { align: 'right' });
      }
    });
    void ramec;
    return doc;
  }
  function kontrolniCtverec(doc, x, y, tx) {
    doc.setDrawColor(0); doc.setLineWidth(0.2); doc.setLineDashPattern([], 0); doc.rect(x, y, 10, 10);
    doc.setFontSize(5); doc.setTextColor(60); doc.text(tx('10 mm'), x + 5, y + 5.6, { align: 'center' });
  }

  const API = { VRSTVY, scena, rozvrh, maticeKusu, kusyStrany, svgKus, svgNahled, svgStrana, svgPlotr, dxf, pdf, pocetStran, odsadSmycku, srafa, nacarkuj, prepisDxf, dosad };
  if (node) module.exports = API;
  else koren.PAPOBAL_VYSTUP = API;
})(typeof self !== 'undefined' ? self : this);
