/* mechanicke_hracky/listy.js – šablony 1 : 1 (archy papir2d), výkres sestavy, graf pohybu a STL. Bez DOM.
   HRACKY_LISTY.archy(r) → archy podle tloušťky materiálu; .vykres(r) → {w, h, svg}; .graf(r, θ) → {w, h, svg, body}; .stl(r, manifold) → [{nazev, data}] */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, req = (a, b) => (uzel ? require(a) : window[b]);
  const Q = req('../papir2d/plochy.js', 'PLOCHY'), P = req('../papir2d/vystup.js', 'PAPIR'), A = req('../papir2d/archy.js', 'ARCHY'), J = req('./jadro.js', 'MECHHRA');
  const cz = J.cz, TAU = 2 * Math.PI, FORMAT = { A4: 'A4', A3: 'A3', L400: [400, 300], L600: [600, 400] };
  const tr = s => (!uzel && typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const MAT = { ram: 'krabička', vacka: 'mechanismus', figura: 'figurky a kulisa' }, HLAVA = 13, OKR = 7;
  const kladne = r => (Q.obsah(r) < 0 ? r.slice().reverse() : r), zaporne = r => kladne(r).slice().reverse();

  /** Desky k vyříznutí, stejné díly jednou s počtem kusů; O v papírových souřadnicích (y dolů, pohled na stranu ke klice / k divákovi). */
  function desky(r) {
    const k = r.p.rezka / 2;
    return r.dily.filter(d => !d.stejny && !d.soucast && d.mat !== 'tyc' && d.mat !== 'drat').map((d, i) => {
      let O = d.O; if (k > 0) O = Q.odsad([kladne(O[0]), ...O.slice(1).map(zaporne)], k, false).sort((a, b) => Math.abs(Q.obsah(b)) - Math.abs(Q.obsah(a)));
      const b = Q.obal(O); return { d, cislo: i + 1, O: O.map(q => q.map(([x, y]) => [x - b[0], b[3] - y])), w: b[2] - b[0], h: b[3] - b[1], ox: -b[0], oy: b[3], pata: d.pata, sirka: d.sirka };
    });
  }
  function popisy(q, p) {
    if (!p.popisky) return [];
    const V = [], d = q.d, id = d.id, stred = [q.ox, q.oy], male = Math.min(q.w, q.h) < 26;
    if (/^(vacka|exc|kolo|cel\d)/.test(id)) {
      // ryska = svislice při klice nahoře; při kulaté hřídeli podle ní srovnejte všechny vačky
      V.push(P.tisk(P.usecka(stred[0], stred[1] - p.hridel / 2 - 0.6, stred[0], stred[1] - p.hridel / 2 - 3.4), { sila: 0.35 }));
      const b = nejplnejsi(q.O); V.push(P.text(b[0], b[1] + 1, String(q.cislo), 3, { kotva: 'middle' }));
    } else if (d.diry) { const b = nejplnejsi(q.O); V.push(P.text(b[0], b[1] + 1, String(q.cislo), 2.6, { kotva: 'middle' })); } else if (/^klika/.test(id)) V.push(P.text(stred[0], stred[1] - p.hridel * 0.72 - 2.5, String(q.cislo), 3, { kotva: 'middle' }));
    else if (/^(krouzek|krouzH|talirek|vodit)/.test(id)) V.push(P.text(q.w / 2, q.h - 1.2, String(q.cislo), 2.4, { kotva: 'middle' }));
    else if (id === 'dno') V.push(P.text(q.w / 2, q.h / 2 + 1.5, `${q.cislo} ${tr(d.nazev)}`, male ? 3 : 5, { kotva: 'middle' }));
    else if (id === 'viko') V.push(P.text(q.w - 4, q.h - 3, `${q.cislo} ${tr(d.nazev)}`, 3.2, { kotva: 'end' }));
    else if (id === 'bocL') V.push(P.text(q.w / 2, q.h - p.tk - 5, `${q.cislo} ${tr(d.nazev)}`, 4, { kotva: 'middle' }));
    else if (id === 'kulisa') V.push(P.text(q.w / 2, q.h - p.tk - 2.5, String(q.cislo), 3, { kotva: 'middle' }));
    else if (/^tahlo/.test(id)) { const L = q.oy - q.pata; V.push(P.tisk(P.usecka(q.ox - q.sirka / 2 + 0.5, L, q.ox + q.sirka / 2 - 0.5, L), { sila: 0.35 }), P.text(q.ox, L + 6, String(q.cislo), 4, { kotva: 'middle' })); }   // ryska = spodek figurky
    else { const b = nejplnejsi(q.O); V.push(P.text(b[0], b[1] + 1.4, String(q.cislo), 4, { kotva: 'middle' })); }
    return V;
  }
  /* bod nejdál od obrysu – kam se vejde číslo */
  function nejplnejsi(O) { const b = Q.obal(O); let nej = [b[0], b[1]], m = -1; for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) { const x = b[0] + (b[2] - b[0]) * i / 14, y = b[1] + (b[3] - b[1]) * j / 14; if (!Q.uvnitr(O, x, y)) continue; let d = Infinity; for (const r of O) for (const q of r) d = Math.min(d, Math.hypot(q[0] - x, q[1] - y)); if (d > m) { m = d; nej = [x, y]; } } return nej; }

  function novy(p, nazev, pod) {
    const f = FORMAT[p.format] || 'A4', a = P.arch(f, true, nazev); a.prvky.push(P.text(OKR, OKR + 4, nazev, 4, { tucne: true })); if (pod) a.prvky.push(P.text(OKR, OKR + 8.6, pod, 2.8, { barva: '#666666' }));
    a.prvky.push(...P.meritko(a.w - OKR - 108, OKR + 4)); return a;
  }
  /** úsečky obrysu oříznuté obdélníkem (Liang–Barsky) */
  function orez(O, x0, y0, x1, y1) {
    const C = []; for (const r of O) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1, ok = true; for (const [pp, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) { if (Math.abs(pp) < 1e-12) { if (q < 0) ok = false; } else { const t = q / pp; if (pp < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } } if (!ok || t0 >= t1) continue; const u = [a[0] + dx * t0, a[1] + dy * t0], v = [a[0] + dx * t1, a[1] + dy * t1], k = C[C.length - 1]; if (k && k[0] === 'L' && Math.hypot(k[1] - u[0], k[2] - u[1]) < 1e-6) C.push(['L', v[0], v[1]]); else C.push(['M', u[0], u[1]], ['L', v[0], v[1]]); } return C;
  }
  function archy(r) {
    const p = r.p, V = [], D = desky(r), skup = new Map();
    for (const q of D) { const k = q.d.t; if (!skup.has(k)) skup.set(k, []); skup.get(k).push(q); }
    for (const [t, L] of [...skup].sort((a, b) => b[0] - a[0])) {
      const n0 = tr(`Deska ${cz(t, 1)} mm`), co = [...new Set(L.map(q => tr(MAT[q.d.mat])))].join(', '), vz = novy(p, ''), ks = L.flatMap(q => Array.from({ length: q.d.kusu }, () => q));
      const R = A.rozloz(ks.map(q => ({ w: q.w, h: q.h })), { w: vz.w, h: vz.h - HLAVA, okraj: OKR, mezera: 4 }); let c = 0;
      for (const x of R.archy) {
        const a = novy(p, `${n0} – ${tr('list')} ${++c}`, co);
        for (const u of x) { const q = ks[u.i], pr = [P.rez(P.oblast(q.O)), ...popisy(q, p)]; a.prvky.push(...(u.otoc ? P.presun(pr, u.x + q.h, u.y + HLAVA, 90) : P.presun(pr, u.x, u.y + HLAVA))); }
        V.push(a);
      }
      for (const i of [...new Set(R.nevejde.map(i => ks[i]))]) {   // díl větší než list: víc listů s překryvem 10 mm
        const sir = vz.w - 2 * OKR, vys = vz.h - HLAVA - 2 * OKR, nx = Math.max(1, Math.ceil((i.w - 10) / (sir - 10))), ny = Math.max(1, Math.ceil((i.h - 10) / (vys - 10)));
        for (let yy = 0; yy < ny; yy++) for (let xx = 0; xx < nx; xx++) {
          const x0 = xx * (sir - 10), y0 = yy * (vys - 10), a = novy(p, `${n0} – ${tr(i.d.nazev)} ${i.d.kusu > 1 ? `(${i.d.kusu}×) ` : ''}${tr(`část ${yy * nx + xx + 1} z ${nx * ny}`)}`, tr('díl přes víc listů: slepte podle křížků, překryv 10 mm'));
          const kr = []; for (const X of [5, sir - 5]) for (const Y of [5, vys - 5]) kr.push(['M', X - 3, Y], ['L', X + 3, Y], ['M', X, Y - 3], ['L', X, Y + 3]);
          a.prvky.push(...P.presun([P.rez(orez(i.O, x0, y0, x0 + sir, y0 + vys).map(s => [s[0], s[1] - x0, s[2] - y0])), P.pomoc(kr), ...popisy(i, p).map(e => P.presun([e], -x0, -y0)[0]).filter(e => (e.t ? e.x > 0 && e.x < sir && e.y > 0 && e.y < vys : false))], OKR, OKR + HLAVA)); V.push(a);
        }
      }
    }
    V.push(...tycky(r)); return V;
  }
  function tycky(r) {
    const p = r.p, V = []; let a, y = Infinity;
    for (const t of r.tyce) {
      if (!a || y + t.d + 8 > a.h - 6) { a = novy(p, tr('Tyčky a hřídel') + (V.length ? ' ' + (V.length + 1) : ''), tr('nařezat na délku; zářez pro figurku vyříznout pilkou středem tyčky')); V.push(a); y = OKR + HLAVA + 8; }
      const S = a.w - 2 * OKR - 12;
      const zkr = t.L > S, L = zkr ? S : t.L, x = OKR + 4, d = t.d, C = zkr ? [['M', x + L * 0.5 - 2, y], ['L', x, y], ['L', x, y + d], ['L', x + L * 0.5 - 2, y + d], ['M', x + L * 0.5 + 2, y], ['L', x + L, y], ['L', x + L, y + d], ['L', x + L * 0.5 + 2, y + d], ['M', x + L * 0.5 - 4, y + d + 1], ['L', x + L * 0.5, y - 1], ['M', x + L * 0.5, y + d + 1], ['L', x + L * 0.5 + 4, y - 1]] : P.obdelnik(x, y, L, d);
      a.prvky.push(P.tisk(C, { sila: 0.3 }), P.text(x, y - 1.6, `${t.kusu > 1 ? t.kusu + '× ' : ''}${tr(t.nazev)} – ${t.prurez === 'kruh' ? 'Ø ' + cz(d, 1) : cz(d, 1) + ' × ' + cz(d, 1)} × ${cz(t.L, 1)} mm${zkr ? tr(' (nakresleno zkráceně)') : ''}`, 3.2));
      if (t.zarez) a.prvky.push(P.tisk(P.obdelnik(x + L - t.zarez, y + d / 2 - (p.tf + p.lepeni) / 2, t.zarez, p.tf + p.lepeni), { sila: 0.2 })); if (t.cep) a.prvky.push(P.tisk([['M', x + L - t.cep, y - 1], ['L', x + L - t.cep, y + d + 1]], { sila: 0.2, carka: '1 1' }));
      if (t.pozn) a.prvky.push(P.text(x, y + d + 3.8, tr(t.pozn), 2.6, { barva: '#666666' })); y += d + 13;
      if (t.nazev === 'Hřídel' && !zkr) {   // kam na hřídeli přijde který díl: rysky levých krajů s čísly
        const C1 = Object.fromEntries(desky(r).map(q => [q.d.id, q.cislo])); let px = -9; for (const h of r.naHrideli) { a.prvky.push(P.tisk(P.usecka(x + h.od, y - 13 - d, x + h.od, y - 13), { sila: 0.2 })); if (!/^cel/.test(h.id) && h.od - px > 4) { a.prvky.push(P.text(x + h.od + 0.6, y - 13 - d / 2 + 1, String(C1[h.vzor]), 2.4)); px = h.od; } }
      }
    }
    return V;
  }

  /* ---------- výkres sestavy: pohled od diváka a od kliky ---------- */
  function vykres(r) {
    const R = r.ram, p = r.p, pohled = (ix, zn, hl, zh) => {
      const V = []; for (const d of r.dily) {
        const o = d.pohyb(0), n = o[3], B = d.O[0].flatMap(q => [0, d.t].map(t => [0, 1, 2].map(i => o[0][i] + o[1][i] * q[0] + o[2][i] * q[1] + n[i] * t)));
        const bod = q => [zn * q[ix], -q[2]], hls = zh * Math.max(...B.map(q => zh * q[hl])) ; let O;
        if (Math.abs(n[hl]) > 0.99) O = d.O.map(k => k.map(q => bod([0, 1, 2].map(i => o[0][i] + o[1][i] * q[0] + o[2][i] * q[1])))); else { const X = B.map(q => zn * q[ix]), Z = B.map(q => -q[2]), a = Math.min(...X), b = Math.min(...Z); O = [Q.obdelnik(a, b, Math.max(...X) - a, Math.max(...Z) - b)]; }
        V.push({ O, h: zh * hls, barva: d.barva, id: d.id });
      } return V.sort((a, b) => a.h - b.h);
    };
    const cel = pohled(0, 1, 1, -1).filter(d => d.id !== 'x'), bok = pohled(1, 1, 0, 1), b1 = Q.obal(cel.flatMap(d => d.O)), b2 = Q.obal(bok.flatMap(d => d.O)), m = 26, h = Math.max(b1[3], b2[3]) - Math.min(b1[1], b2[1]), w = b1[2] - b1[0] + b2[2] - b2[0] + 3 * m, yo = m - Math.min(b1[1], b2[1]);
    const f = x => Math.round(x * 100) / 100, kr = (D, dx, pruh) => D.map(d => `<path d="${d.O.map(q => 'M' + q.map(b => f(b[0] + dx) + ' ' + f(b[1] + yo)).join('L') + 'Z').join('')}" fill="${d.barva}" fill-opacity="${pruh.test(d.id) ? 0.12 : 0.9}" fill-rule="evenodd" stroke="#3a3f47" stroke-width="0.35"/>`).join('');
    const kv = (x1, x2, y, t) => `<path d="M${f(x1)} ${f(y)}H${f(x2)}M${f(x1)} ${f(y - 2)}v4M${f(x2)} ${f(y - 2)}v4" fill="none" stroke="#1f5fbf" stroke-width="0.3"/><text x="${f((x1 + x2) / 2)}" y="${f(y + 5.5)}" font-size="4.6" text-anchor="middle" fill="#1f5fbf">${t}</text>`, ks = (y1, y2, x, t) => `<path d="M${f(x)} ${f(y1)}V${f(y2)}M${f(x - 2)} ${f(y1)}h4M${f(x - 2)} ${f(y2)}h4" fill="none" stroke="#1f5fbf" stroke-width="0.3"/><text transform="translate(${f(x - 2)} ${f((y1 + y2) / 2)}) rotate(-90)" font-size="4.6" text-anchor="middle" fill="#1f5fbf">${t}</text>`;
    const d1 = m - b1[0], d2 = m * 2 + b1[2] - b1[0] - b2[0], dno = yo + p.tk;
    return { w, h: h + 2 * m, svg: `<rect width="${f(w)}" height="${f(h + 2 * m)}" fill="#fbfaf6"/>${kr(cel, d1, /^kulisa$/)}${kr(bok, d2, /^(bocP|klika|rukojet)$/)}` + kv(d1 - p.tk - R.presah, d1 + R.W + p.tk + R.presah, dno + 9, cz(R.Wv, 1)) + kv(d2 - R.D / 2, d2 + R.D / 2, dno + 9, cz(R.D, 1)) + ks(yo - R.zN, dno, d1 - p.tk - R.presah - 6, cz(R.zN + p.tk, 1)) + ks(yo - R.zS, yo, d2 - R.D / 2 - 9, cz(R.zS, 1)) + `<text x="${f(d1 + R.W / 2)}" y="8" font-size="5.5" text-anchor="middle" fill="#333">${tr('Od diváka')}</text><text x="${f(d2)}" y="8" font-size="5.5" text-anchor="middle" fill="#333">${tr('Od kliky')}</text>` };
  }

  /* ---------- graf pohybu přes otáčku: časová osa celé hračky ----------
     data-st + data-k = bod vlastního průběhu, data-kresli = plocha na kreslení, data-faze = křivka, kterou jde posouvat, data-akce = tlačítko, data-klika = osa kliky */
  const GR = { x0: 58, w: 720, h: 92, mez: 34, y0: 22 };
  function graf(r, θ, zive) {
    const S = r.stanice, W = GR.x0 + GR.w + 20, H = GR.y0 + S.length * (GR.h + GR.mez) + (zive ? 34 : 6), osaY = GR.y0 + S.length * (GR.h + GR.mez) - GR.mez; let s = `<rect width="${W}" height="${H}" fill="#fbfaf6"/>`; const body = [];
    const tl = (x, y, akce, i, text, kotva) => (zive ? `<text data-akce="${akce}" data-i="${i}" role="button" tabindex="0" x="${x}" y="${y}" font-size="13" text-anchor="${kotva}" fill="#1f5fbf" style="cursor:pointer;user-select:none">${tr(text)}</text>` : '');
    S.forEach((q, i) => {
      const y = GR.y0 + i * (GR.h + GR.mez), toci = q.pohyb === 'otaceni', n0 = toci ? q.natoc(0) : 0, V = Array.from({ length: 361 }, (_, k) => (toci ? (n0 - q.natoc(k * Math.PI / 180)) * 180 / Math.PI : q.graf(k * Math.PI / 180))), a = Math.min(...V), b = Math.max(...V, a + 1e-6), Y = v => y + GR.h - (v - a) / (b - a) * GR.h, X = k => GR.x0 + GR.w * k / 360, vl = q.s.zakon === 'vlastni' && q.vaz, posuv = zive && (!toci || q.kol);
      s += `<rect x="${GR.x0}" y="${y}" width="${GR.w}" height="${GR.h}" fill="#fff" stroke="#c9c4b8" stroke-width="1"${zive && vl ? ` data-kresli="${i}" style="cursor:crosshair"` : ''}/>`; for (let k = 90; k < 360; k += 90) s += `<path d="M${X(k)} ${y}v${GR.h}" stroke="#e4e0d6" stroke-width="1" pointer-events="none"/>`;
      const cesta = V.map((v, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
      if (posuv && !vl) s += `<path d="${cesta}" fill="none" stroke="transparent" stroke-width="26" pointer-events="stroke" data-faze="${i}" role="slider" tabindex="0" aria-label="${tr('Zpoždění')} – ${tr(q.nazev)}" aria-valuemin="0" aria-valuemax="360" aria-valuenow="${Math.round(q.s.faze)}" style="cursor:ew-resize"/>`;
      s += `<path d="${cesta}" fill="none" stroke="#3a3f47" stroke-opacity="0.55" stroke-width="4.4" stroke-linejoin="round" pointer-events="none"/><path d="${cesta}" fill="none" stroke="${q.s.barva}" stroke-width="3" stroke-linejoin="round" pointer-events="none"/>`;
      if (vl) { const n = q.s.body.length, lo = Math.min(...q.s.body), hi = Math.max(...q.s.body, lo + 1); q.s.body.forEach((v, k) => { const u = ((k * 360 / n + q.s.faze) % 360 + 360) % 360, bx = X(u), by = y + GR.h * (1 - v / 100); body.push({ st: i, k, x: bx, y: by, y0: y, h: GR.h }); s += `<circle ${zive ? `data-st="${i}" data-k="${k}" role="slider" tabindex="${k ? -1 : 0}" aria-label="${tr('Vlastní průběh')} ${Math.round(k * 360 / n)}°" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}" ` : ''}cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${n > 12 ? 4 : 7}" fill="#fff" stroke="#1f5fbf" stroke-width="2" style="cursor:ns-resize"/>`; }); }
      s += `<text x="${GR.x0}" y="${y - 6}" font-size="13" fill="#333">${tr(q.nazev)}${GR.w < 500 ? '' : ` – ${tr(J.POHYBY[q.pohyb].nazev).toLowerCase()}`}</text>`;
      if (q.vaz) s += vl ? tl(GR.x0 + GR.w, y - 6, 'uhlad', i, '〰️ uhladit', 'end') : tl(GR.x0 + GR.w, y - 6, 'vlastni', i, '✏️ nakreslit vlastní', 'end');
      s += `<text x="${GR.x0 - 6}" y="${y + 11}" font-size="11" text-anchor="end" fill="#777">${cz(b, 1)} ${q.grafJedn}</text><text x="${GR.x0 - 6}" y="${y + GR.h}" font-size="11" text-anchor="end" fill="#777">${cz(a, 1)} ${q.grafJedn}</text>`;
    });
    for (let k = 0; k <= 360; k += 90) s += `<text x="${GR.x0 + GR.w * k / 360}" y="${osaY + 16}" font-size="11" text-anchor="middle" fill="#777">${k}°</text>`;
    if (zive) { s += `<rect data-klika="1" role="slider" tabindex="0" aria-label="${tr('klika')}" aria-valuemin="0" aria-valuemax="360" aria-valuenow="${Math.round((((θ / TAU) % 1) + 1) % 1 * 360)}" x="${GR.x0}" y="${osaY + 2}" width="${GR.w}" height="20" fill="transparent" style="cursor:ew-resize"/>`; if (S.length > 1) s += tl(GR.x0, osaY + 44, 'vlna', 0, '🌊 rozložit do vlny', 'start') + tl(GR.x0 + 190, osaY + 44, 'naraz', 0, '⏱ všechny naráz', 'start'); }
    return { w: W, h: H, svg: s + `<path id="grafTed" d="M0 ${GR.y0}V${osaY + 4}M-6 ${osaY + 4}h12l-6 9z" fill="#c0392b" stroke="#c0392b" stroke-width="1.5" transform="translate(${grafX(θ)} 0)" pointer-events="none"/>`, body };
  }
  const grafX = θ => (GR.x0 + GR.w * ((((θ / TAU) % 1) + 1) % 1)).toFixed(1);

  /* ---------- postup stavby ----------
     Krok = {text, nove: regulární výraz id dílů, které přibydou, jen: ukázat jen je}. Bez „nove“ je krok bez obrázku. */
  function postup(r) {
    const p = r.p, S = r.stanice, ma = f => S.some(f), kol = ma(q => q.kol), svis = ma(q => q.pohyb !== 'houpani'), hou = ma(q => q.pohyb === 'houpani'), kri = ma(q => q.pohyb === 'kridla');
    const K = [
      { text: 'Vytiskněte šablony na 100 % a pravítkem přeměřte kontrolní úsečku 50 mm. Nalepte je na desky a díly vyřízněte.' },
      { text: 'Do obou bočnic nasaďte hřídel nanečisto. Musí se v nich volně protáčet.', nove: /^(boc[LP]|hridel)$/ },
      svis && { text: 'Vodítka slepte na sebe a přilepte zespodu na víko. Při lepení do nich prostrčte tyčku, ať otvory lícují.', nove: /^(viko|vodit)/, jen: true },
      kol && { text: 'Kolíky vlepte do kol: do svislého kola na jednu stranu, do vodorovného dolů. Musí stát kolmo, jinak o sebe zavadí.', nove: /^(kolo\d|kolA|kolB|talirek\d)/, jenKol: true, jen: true },
      { text: p.hridelTvar === 'ctverec' ? 'Na hřídel navlékejte zleva: kroužek, vačky v pořadí podle čísel, kroužek. Potištěná strana míří ke klice. Natočení určuje čtvercový otvor.' : 'Na hřídel navlékejte zleva: kroužek, vačky v pořadí podle čísel, kroužek. Potištěná strana míří ke klice. Rysky na všech vačkách srovnejte do jedné přímky.', nove: /^(krouzek|vacka|kolo\d|kolA|exc|cel\d)/ },
      hou && { text: 'Táhlo nasaďte na výstředník dřív než druhé čelo. Čela přilepte jen k výstředníku, táhlo se musí volně otáčet.', nove: /^(tahlo)/ },
      { text: 'Slepte dno s bočnicemi i s hřídelí mezi nimi. Vačky zatím nelepte.', nove: /^dno$/ },
      svis && { text: 'Tyčky prostrčte víkem shora a zespodu na ně nalepte talířky. Teprve potom víko přilepte.', nove: /^(viko|vodit|tyc|talirek|kolB)/ },
      hou && (svis ? { text: 'Při nasazování víka provlečte táhla jeho štěrbinami.' } : { text: 'Táhlo provlečte štěrbinou ve víku a víko přilepte.', nove: /^viko$/ }),
      kol && { text: 'Na tyčku nad víkem nalepte závěsný kroužek tak, aby na něm tyčka visela a kolíky se potkaly podle výkresu. Víko pod kroužkem potřete svíčkou.', nove: /^krouzH/ },
      { text: 'Vačky posuňte na míry z tabulky Díly na hřídeli a zajistěte kapkou lepidla. Mezi kroužky a bočnicemi nechte asi milimetr vůle.' },
      ma(q => q.pohyb === 'oboji' || (q.pohyb === 'otaceni' && !q.kol)) && { text: 'Na hranu kola pod otáčivou figurkou nalepte proužek jemného brusného papíru nebo gumy.' },
      hou && { text: 'Houpání: figurku přilepte z boku na táhlo, její spodek patří na rysku.', nove: /^fig/, f: q => q.pohyb === 'houpani' },
      ma(q => q.pohyb === 'kolebka') && { text: 'Kolébání: sloupek vlepte do víka, vahadlo zasuňte do zářezů a prostrčte čepy Ø 3 mm.', nove: /^(sloup|vahadlo|cep)/, f: q => q.pohyb === 'kolebka' },
      kri && { text: S.some(q => q.pohyb === 'kridla' && q.nadCep < J.ZAREZ) ? 'Tělo figurky zalepte do zářezu tyčky ještě před křídly, čep křídel prochází i jeho jazýčkem.' : 'Tělo figurky zalepte do zářezu tyčky.', nove: /^fig/, f: q => q.pohyb === 'kridla' },
      ...S.filter(q => q.zavazi).map(q => ({ text: `Zezadu doprostřed těla figurky ${q.i + 1} přilepte závaží ${q.zavazi} g, ať nevadí křídlům.` })),
      kri && { text: 'Křídla: oba sloupky vlepte do víka. Jedno křídlo patří před tyčku, druhé za ni. Prostrčte čepy Ø 3 mm a jejich konce zajistěte kapkou lepidla, křídla se musí volně kývat.', nove: /^(sloup|kridlo|cep)/, f: q => q.pohyb === 'kridla' },
      ma(q => q.R) && { text: 'Figurky zasuňte jazýčkem do talíře a talíř nalepte na tyčku.', nove: /^(talir\d|fig)/, f: q => q.R > 0 },
      ma(q => /^(zdvih|otaceni|oboji)$/.test(q.pohyb) && !q.R) && { text: 'Figurky namalujte a zalepte do zářezů.', nove: /^fig/, f: q => !q.R && !/^(kridla|houpani)$/.test(q.pohyb) },
      p.kulisa !== 'zadna' && { text: 'Kulisu zasuňte do zářezů ve víku a přilepte.', nove: /^kulisa$/ },
      { text: svis ? 'Nakonec přilepte kliku s rukojetí a potřete tyčky svíčkou.' : 'Nakonec přilepte kliku s rukojetí.', nove: /^(klika|rukojet)$/ },
    ].filter(Boolean);
    const mam = new Set();
    return K.map(k => {
      const sedi = d => k.nove && k.nove.test(d.id) && (!k.f || !d.sk || k.f(S[d.sk - 1])) && (!k.jenKol || S[d.sk - 1].kol), nove = r.dily.filter(sedi).map(d => d.id); if (!nove.length) return { text: k.text, nove: [], vidno: k.nove ? [] : null };
      if (k.jen) return { text: k.text, nove: [], vidno: nove, jen: true }; const n2 = nove.filter(x => !mam.has(x)); n2.forEach(x => mam.add(x)); return { text: k.text, nove: n2, vidno: [...mam] };
    });
  }

  /* ---------- STL: deskové díly naplocho na podložku 210 × 210 mm ---------- */
  /** hranol přes manifold (w = nahraný modul): těsná síť i u zarovnaných otvorů */
  function hranol(O, t, w, T) {
    const c = new w.CrossSection(O.map(r => r.map(q => [q[0], q[1]])), 'EvenOdd'), m = c.extrude(t), s = m.getMesh(), n = s.numProp, v = s.vertProperties, b = i => [v[i * n], v[i * n + 1], v[i * n + 2]];
    for (let i = 0; i < s.triVerts.length; i += 3) T.push([b(s.triVerts[i]), b(s.triVerts[i + 1]), b(s.triVerts[i + 2])]); c.delete(); m.delete();
  }
  function stl(r, w, strana = 210) {
    const D = desky(r), ks = D.flatMap(q => Array.from({ length: q.d.kusu }, () => q)), R = A.rozloz(ks.map(q => ({ w: q.w, h: q.h })), { w: strana, h: strana, okraj: 4, mezera: 4 });
    const V = R.archy.map((x, i) => { const T = []; for (const u of x) { const q = ks[u.i]; hranol(q.O.map(k => k.map(([a, b]) => { const c = u.otoc ? [q.h - b, a] : [a, b]; return [c[0] + u.x, strana - c[1] - u.y]; })), q.d.t, w, T); } return { nazev: `podlozka_${i + 1}`, T, data: binar(T) }; });
    return { soubory: V, nevejde: [...new Set(R.nevejde.map(i => ks[i].d.nazev))] };
  }
  function binar(T) { const b = new ArrayBuffer(84 + 50 * T.length), d = new DataView(b); d.setUint32(80, T.length, true); T.forEach((t, i) => { let o = 84 + 50 * i; const [A1, B, C] = t, u = B.map((x, k) => x - A1[k]), v = C.map((x, k) => x - A1[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const x of [...n.map(x => x / l), ...A1, ...B, ...C]) { d.setFloat32(o, x, true); o += 4; } }); return b; }

  const API = { archy, popisy, vykres, postup, graf, grafX, GR, stl, desky, FORMAT };
  if (uzel) module.exports = API; else window.HRACKY_LISTY = API;
})();
