/* brasnarstvi/listy.js – výkresy z výsledku BRASNA.sestav: šablony 1 : 1 na archy (papir2d), přehled dílů a rozložení na kůži. Bez DOM.
   BRASNA_LISTY.archy(r) → archy; .dily(r) → {w, h, svg}; .kuze(r) → {w, h, svg, sady}; .prvky(r, díl) → prvky PAPIR v souřadnicích dílu */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, req = (a, b) => (uzel ? require(a) : window[b]);
  const Q = req('../papir2d/plochy.js', 'PLOCHY'), P = req('../papir2d/vystup.js', 'PAPIR'), A = req('../papir2d/archy.js', 'ARCHY'), J = req('./jadro.js', 'BRASNA'), cz = J.cz, SK = req('./skladani.js', 'BRASNA_SKLADANI'), RZ = req('./razba.js', 'BRASNA_RAZBA');
  const tr = s => (!uzel && typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const OKR = 7, HLAVA = 12, PREKRYV = 12;
  const rozdil = (a, b) => a.map((x, i) => x - b[i]), sk = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], jed = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, kriz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  /** Směr šikmého řezu každé díry v rovině dílu: v prostoru je u všech vrstev švu stejný, i když se díl děruje z druhé strany. */
  function sikmo(r) {
    if (r.sikmo) return r.sikmo; const V = new Map(), I = Object.fromEntries(r.dily.map(d => [d.id, d]));
    const osy = (d, b) => { const e = 0.05, o = d.poza(b[0], b[1], d.t / 2, 1); return { o, x: jed(rozdil(d.poza(b[0] + e, b[1], d.t / 2, 1), o)), y: jed(rozdil(d.poza(b[0], b[1] + e, d.t / 2, 1), o)), n: jed(rozdil(d.poza(b[0], b[1], d.t, 1), d.poza(b[0], b[1], 0, 1))) }; };
    for (const v of r.sevy) {
      const S = Array(v.n); for (const m of v.cleny) m.b.forEach((b, i) => { const k = m.od + i; if (!S[k]) S[k] = osy(I[m.dil], b); });
      const smery = S.map((q, i) => { const j = i + 1 < v.n ? i + 1 : v.uzavreny ? 0 : i, k = i > 0 ? i - 1 : v.uzavreny ? v.n - 1 : 0, T = jed(rozdil(S[j].o, S[k].o)), N = kriz(q.n, T); return T.map((x, a) => x * Math.SQRT1_2 + N[a] * Math.SQRT1_2); });
      v.cleny.forEach((m, j) => m.b.forEach((b, i) => { const o = osy(I[m.dil], b), D = smery[m.od + i]; V.set(v.id + '|' + j + '|' + i, jed([sk(D, o.x), sk(D, o.y), 0]).slice(0, 2)); }));
    }
    return (r.sikmo = V);
  }
  /** Bod uvnitř dílu nejdál od obrysu a děr – kam se vejde popisek. */
  function volno(d) {
    if (d.volno) return d.volno; const O = d.O, b = d.obal, B = d.diry; let nej = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0], skore = -1e9; const nx = b[2] - b[0] > 3 * (b[3] - b[1]) ? 40 : 15, ny = b[3] - b[1] > 3 * (b[2] - b[0]) ? 40 : 15;
    for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) { const x = b[0] + (b[2] - b[0]) * i / nx, y = b[1] + (b[3] - b[1]) * j / ny; if (!Q.uvnitr(O, x, y)) continue; let m = Infinity; for (const r of O) for (let k = 0, l = r.length - 1; k < r.length; l = k++) { const a = r[l], e = r[k], dx = e[0] - a[0], dy = e[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy)); } for (const h of B) m = Math.min(m, Math.hypot(h[0] - x, h[1] - y)); const c = Math.min(m, 14) - Math.hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2) * 0.03; if (c > skore) { skore = c; nej = [x, y, m]; } }
    return (d.volno = nej);
  }
  /** Název šablony: když platí pro víc různě pojmenovaných dílů, uvede všechny (T-kapsy jen jednou). */
  const nazev = (r, d) => { const V = [...new Set([d, ...r.dily.filter(x => x.stejny === d.id)].map(x => x.nazev))]; return V.length > 1 && V.every(x => /^T-kapsa/.test(x)) ? tr('T-kapsa') : V.map(tr).join(' + '); };
  const kusu = (r, d) => 1 + r.dily.filter(x => x.stejny === d.id).length;
  /** Monogram a zdobení: vrstva tisk = laser ráží, plotr kreslí, na papíře je vidět poloha. */
  const razbaPrvky = z => [...z.text.map(O => P.tisk(P.oblast(O), { sila: 0.18, vypln: '#e4e4e4', barva: '#444444' })), ...z.linka.map(O => P.tisk(P.lomena(O, true), { sila: 0.3, barva: '#444444' })), ...(z.razidla.length ? [P.tisk(z.razidla.flatMap(q => P.lomena(RZ.razidlo(q), true)), { sila: 0.18, barva: '#444444' })] : [])];
  function prvky(r, d, o = {}) {
    const p = r.p, V = [], obrys = d.O.map(k => P.lomena(k, true)), kr = d.kruhy.length;
    // otvory před obrysem, aby laser řezal zevnitř ven
    const vnitrni = obrys.slice(1, obrys.length - kr).concat(d.kruhy.map(k => P.kruh(k[0], k[1], k[2] / 2))); for (const k of vnitrni) V.push(P.rez(k));
    for (const [x1, y1, x2, y2] of d.ohyby) V.push({ v: d.ohyb || 'hora', c: P.usecka(x1, y1, x2, y2) });
    for (const [a, b] of d.ztencit || []) for (const x of [a, b]) if (x > 0.1 && x < d.obal[2] - 0.1) V.push(P.pomoc(P.usecka(x, d.obal[1], x, d.obal[3]), { carka: '1 1', barva: '#888888' }));
    const sm = p.dirky === 'sikme' ? sikmo(r) : null, q = r.p[r.druh], l = Math.min(1.3, q.roztec * 0.3);
    for (const v of r.sevy) for (const [j, m] of v.cleny.entries()) if (m.dil === d.id) {
      if (v.typ !== 'nit') continue; const c = []; m.b.forEach((b, i) => {
        if (p.dirky === 'kruh') c.push(...P.kruh(b[0], b[1], 0.5)); else if (p.dirky === 'sikme') { const s = sm.get(v.id + '|' + j + '|' + i); c.push(...P.usecka(b[0] - s[0] * l, b[1] - s[1] * l, b[0] + s[0] * l, b[1] + s[1] * l)); } else c.push(...P.usecka(b[0] - 0.9, b[1], b[0] + 0.9, b[1]), ...P.usecka(b[0], b[1] - 0.9, b[0], b[1] + 0.9)); });
      if (c.length) V.push(p.dirky === 'kriz' ? P.tisk(c, { sila: 0.15 }) : P.rez(c, { sila: 0.2 }));
    }
    if (r.razba && r.razba.dil === d.id) V.push(...razbaPrvky(r.razba)); V.push(P.rez(obrys[0]));
    if (p.popisky && !o.bezPopisku) {
      const [x, y, m] = volno(d), n = kusu(r, d), radky = [`${d.cislo}. ${nazev(r, d)}`, `${tr(J.pocet(n, 'kus', 'kusy', 'kusů'))} · ${tr(`kůže ${cz(d.t, 1)} mm`)}`], vel = Math.min(4.5, m * 0.62), svisle = d.obal[3] - d.obal[1] > 2.5 * (d.obal[2] - d.obal[0]), del = Math.max(...radky.map(s => s.length)) * 0.52, mist = svisle ? d.obal[3] - d.obal[1] : d.obal[2] - d.obal[0], u = svisle ? -90 : 0;
      const vv = Math.min(vel, mist * 0.8 / del); if (vv < 1.7 || !Q.uvnitr(d.O, svisle ? x : x - del * vv * 0.45, svisle ? y - del * vv * 0.45 : y) || !Q.uvnitr(d.O, svisle ? x : x + del * vv * 0.45, svisle ? y + del * vv * 0.45 : y)) V.push(P.text(x, y + Math.min(3.4, m) * 0.36, String(d.cislo), Math.min(3.4, Math.max(1.8, m)), { kotva: 'middle', tucne: true }));
      else radky.forEach((s, i) => { const dy = (i - 0.15) * vv * 1.25; V.push(P.text(svisle ? x + dy : x, svisle ? y : y + dy, s, i ? vv * 0.78 : vv, { kotva: 'middle', uhel: u, tucne: !i, uziv: true, barva: i ? '#555555' : '#222222' })); });
    }
    return V;
  }
  /** Úsečky oříznuté obdélníkem [x0, y0, x1, y1] (Liang–Barsky). */
  function orez(c, [x0, y0, x1, y1]) {
    const C = []; for (const L of P.lomeneBody(c)) { const B = L.z ? L.b.concat([L.b[0]]) : L.b; for (let i = 0; i < B.length - 1; i++) { const a = B[i], b = B[i + 1], dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1, ok = true; for (const [q, w] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) { if (Math.abs(q) < 1e-12) { if (w < 0) ok = false; } else if (q < 0) t0 = Math.max(t0, w / q); else t1 = Math.min(t1, w / q); } if (!ok || t0 >= t1) continue; const u = [a[0] + dx * t0, a[1] + dy * t0], v = [a[0] + dx * t1, a[1] + dy * t1], k = C[C.length - 1]; if (k && Math.hypot(k[1] - u[0], k[2] - u[1]) < 1e-6) C.push(['L', v[0], v[1]]); else C.push(['M', u[0], u[1]], ['L', v[0], v[1]]); } } return C;
  }
  const stred = c => { const B = Q.obal(P.lomeneBody(c).map(x => x.b)); return [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2]; };
  /** Díl jako kousky, které se vejdou na list: [{w, h, prvky}] (jeden, když se vejde celý). */
  function kousky(r, d, sir, vys) {
    const b = d.obal, W = b[2] - b[0], H = b[3] - b[1], V = prvky(r, d), pos = X => P.presun(X, -b[0], -b[1]);
    if (W <= sir && H <= vys || W <= vys && H <= sir) return [{ w: W, h: H, prvky: pos(V), d }];
    const deli = (L, m) => (L <= m ? 1 : Math.ceil((L - PREKRYV) / (m - PREKRYV))), a1 = deli(W, sir) * deli(H, vys), a2 = deli(W, vys) * deli(H, sir), [mx, my] = a2 < a1 ? [vys, sir] : [sir, vys], nx = deli(W, mx), ny = deli(H, my), kx = nx > 1 ? Math.min(mx, (W + PREKRYV * (nx - 1)) / nx) : W, ky = ny > 1 ? Math.min(my, (H + PREKRYV * (ny - 1)) / ny) : H, K = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = b[0] + i * (kx - PREKRYV), y0 = b[1] + j * (ky - PREKRYV), R = [x0, y0, x0 + kx, y0 + ky], X = [], uvn = (x, y) => x > R[0] - 1e-6 && x < R[2] + 1e-6 && y > R[1] - 1e-6 && y < R[3] + 1e-6;
      for (const q of V) {
        if (q.t === 'text') continue;   // popisek má každý kousek vlastní
        // díry jsou v jedné cestě: rozdělit na jednotlivé, aby na spoji nezůstala půlka kolečka
        const C = []; let t = null; for (const s of q.c) { if (s[0] === 'M') { t = [s]; C.push(t); } else t.push(s); }
        const male = q.sila === 0.2 || q.sila === 0.15, c = male ? C.filter(k => uvn(...stred(k))).flat() : C.flatMap(k => orez(k, R)); if (c.length) X.push(Object.assign({}, q, { c }));
      }
      if (!X.some(q => q.v === 'rez' || q.sila)) continue; const cis = K.length + 1, znacka = (x1, y1, x2, y2) => { X.push(P.tisk(orez(P.usecka(x1, y1, x2, y2), R), { carka: '2 1.5', sila: 0.15, barva: '#777777' })); for (const f of [0.2, 0.8]) { const x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f; X.push(P.tisk([...P.usecka(x - 2.5, y, x + 2.5, y), ...P.usecka(x, y - 2.5, x, y + 2.5)], { sila: 0.2 })); } };
      if (i) znacka(x0 + PREKRYV / 2, R[1], x0 + PREKRYV / 2, R[3]); if (i < nx - 1) znacka(R[2] - PREKRYV / 2, R[1], R[2] - PREKRYV / 2, R[3]); if (j) znacka(R[0], y0 + PREKRYV / 2, R[2], y0 + PREKRYV / 2); if (j < ny - 1) znacka(R[0], R[3] - PREKRYV / 2, R[2], R[3] - PREKRYV / 2);
      K.push({ w: kx, h: ky, x0, y0, prvky: X, d, cis, cast: true });
    }
    // popisek do volného místa mezi obrysem a dírami
    for (const k of K) { const R = [k.x0, k.y0, k.x0 + k.w, k.y0 + k.h]; let nej = null; for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const x = R[0] + PREKRYV + (k.w - 2 * PREKRYV) * i / 16, y = k.h > 40 ? R[1] + PREKRYV + (k.h - 2 * PREKRYV) * j / 16 : R[1] + k.h * j / 16; if (!Q.uvnitr(d.O, x, y)) continue; let m = Infinity; for (const h of d.diry) m = Math.min(m, Math.hypot(h[0] - x, (h[1] - y) * 1.6)); for (const q of d.O) for (const h of q) m = Math.min(m, Math.hypot(h[0] - x, h[1] - y)); m = Math.min(m, 14) - Math.hypot(x - (R[0] + R[2]) / 2, y - (R[1] + R[3]) / 2) * 0.01; if (!nej || m > nej[2]) nej = [x, y, m]; }
      if (nej && r.p.popisky) k.prvky.push(P.text(nej[0], nej[1] + 1.2, `${d.cislo}. ${nazev(r, d)} – ${tr(`část ${k.cis} z ${K.length}`)}`, k.w < 90 ? 2.6 : 3.4, { kotva: 'middle', uziv: true, tucne: true })); k.prvky = P.presun(k.prvky, -k.x0, -k.y0); }
    return K;
  }
  const ctverec = a => ({ w: a, h: a, prvky: [P.tisk(P.obdelnik(0, 0, a, a), { sila: 0.2 }), P.text(a / 2, a / 2 - 1, 'Kontrolní čtverec', a / 14, { kotva: 'middle' }), P.text(a / 2, a / 2 + a / 14, `${a} × ${a} mm`, a / 14, { kotva: 'middle' })] });
  function archy(r) {
    const f = r.p.format, vz = P.arch(f, false), w = vz.w - 2 * OKR, h = vz.h - HLAVA - 2 * OKR, D = [], rozloz = K => A.rozloz(K.map(k => ({ w: k.w, h: k.h })), { w: vz.w, h: vz.h - HLAVA, okraj: OKR, mezera: 4 });
    for (const d of r.dily) if (!d.stejny) D.push(...kousky(r, d, w, h));
    // kontrolní čtverec 50 mm; když by kvůli němu přibyl list, menší
    const bez = rozloz(D).archy.length; let K, R; for (const a of [50, 40, 30, 25]) { K = [ctverec(a)].concat(D); R = rozloz(K); if (R.archy.length <= bez) break; } if (R.archy.length > bez) { K = [ctverec(50)].concat(D); R = rozloz(K); }
    const n = R.archy.length;
    const V = R.archy.map((L, i) => { const a = P.arch(f, false, tr(J.DRUHY[r.druh]) + ' – ' + tr(`list ${i + 1} z ${n}`)); a.prvky.push(P.text(OKR, OKR + 4, a.nazev, 3.6, { tucne: true, uziv: true }), ...P.meritko(a.w - OKR - 103, OKR + 3)); for (const u of L) { const k = K[u.i]; a.prvky.push(...(u.otoc ? P.presun(k.prvky, u.x + k.h, u.y + HLAVA, 90) : P.presun(k.prvky, u.x, u.y + HLAVA))); } return a; });
    V.nevejde = R.nevejde.map(i => K[i]); V.kousky = K; V.rozlozeni = R; return V;
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cesta = O => O.map(r => 'M' + r.map(b => cz3(b[0]) + ' ' + cz3(b[1])).join('L') + 'Z').join(''), cz3 = x => String(Math.round(x * 100) / 100);
  const text = (x, y, t, v, o = '') => `<text x="${cz3(x)}" y="${cz3(y)}" font-size="${cz3(v)}" fill="var(--text)" ${o}>${esc(t)}</text>`;
  function dirySvg(d, v) { return d.diry.filter(b => b[4] === 'nit').map(b => `<circle cx="${cz3(b[0])}" cy="${cz3(b[1])}" r="${v}"/>`).join(''); }
  const razbaSvg = (r, d, sila) => { const z = r.razba; if (!z || z.dil !== d.id) return ''; return `<g fill="#1a0f08" fill-opacity=".72" fill-rule="evenodd">${RZ.plochy(r).map(O => `<path d="${cesta(O)}"/>`).join('')}</g>${z.linka.map(O => `<path d="${cesta([O])}" fill="none" stroke="#1a0f08" stroke-opacity=".7" stroke-width="${cz3(Math.max(0.5, sila))}"/>`).join('')}`; };
  /** Přehled všech dílů s rozměry, stejné díly jednou s počtem kusů. */
  function dily(r) {
    const D = r.dily.filter(d => !d.stejny).sort((a, b) => (b.obal[3] - b.obal[1]) - (a.obal[3] - a.obal[1])), max = Math.max(...D.map(d => Math.max(d.obal[2] - d.obal[0], d.obal[3] - d.obal[1]))), v = max / 34, mez = v * 2.6;
    // dlouhé pásy naležato pod sebe, zbytek do řad
    const K = D.map(d => { const w = d.obal[2] - d.obal[0], h = d.obal[3] - d.obal[1]; return h > 3 * w && h > max * 0.5 ? { d, w: h, h: w, ot: true } : { d, w, h }; }).sort((a, b) => b.h - a.h), sirka = Math.max(max * 1.25, Math.sqrt(K.reduce((s, k) => s + (k.w + mez) * (k.h + 3 * v), 0) * 1.7)); let x = mez, y = mez + 2.4 * v, vys = 0, W = 0; const S = [];
    for (const k of K) {
      const sir = Math.max(k.w, v * 11, (nazev(r, k.d).length + 7) * 0.55 * v); if (x > mez && x + sir > sirka) { x = mez; y += vys + 4.6 * v; vys = 0; } const d = k.d, n = kusu(r, d), b = d.obal, tf = k.ot ? `translate(${cz3(x + k.w)} ${cz3(y)}) rotate(90) translate(${cz3(-b[0])} ${cz3(-b[1])})` : `translate(${cz3(x - b[0])} ${cz3(y - b[1])})`;
      S.push(text(x, y - 0.75 * v, `${d.cislo}. ${nazev(r, d)}${n > 1 ? ' · ' + n + '×' : ''}`, v * 0.95, 'font-weight="700"') + `<g transform="${tf}"><path d="${cesta(d.O)}" fill="${d.mat === 'A' ? r.p.barva : r.p.barvaVnitrni}" fill-rule="evenodd" stroke="var(--text)" stroke-width="${cz3(max / 700)}"/>` + `<g stroke="#fff" stroke-opacity=".7" stroke-width="${cz3(max / 700)}" stroke-dasharray="${cz3(max / 90)} ${cz3(max / 160)}">${d.ohyby.map(o => `<path d="M${o.slice(0, 2).map(cz3).join(' ')}L${o.slice(2).map(cz3).join(' ')}"/>`).join('')}</g><g fill="${r.p.barvaNiti}">${dirySvg(d, cz3(Math.max(0.6, max / 420)))}</g>${razbaSvg(r, d, max / 500)}</g>` + text(x, y + k.h + 1.05 * v, `${cz(b[2] - b[0], 1)} × ${cz(b[3] - b[1], 1)} mm · ${cz(d.t, 1)} mm`, v * 0.78, 'fill-opacity=".75"'));
      x += sir + mez; W = Math.max(W, x); vys = Math.max(vys, k.h);
    }
    return { w: W, h: y + vys + 2.4 * v, svg: S.join('') };
  }
  const ram4 = b => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
  /** Rozložení na kusy kůže, každá tloušťka zvlášť. Bez vad podle obdélníkových obalů; s vadami nebo natěsno podle skutečného tvaru. */
  function kuze(r) {
    if (r.kuze) return r.kuze; const p = r.p, KW = p[r.druh].kuzeS, KH = p[r.druh].kuzeV, sady = [], S = [], ramy = []; let y = 0; const v = Math.max(KW, KH) / 34;
    for (const mat of ['A', 'B']) {
      const D = r.dily.filter(d => d.mat === mat); if (!D.length) continue; const vady = (p.vady || []).map((q, i) => Object.assign({ i }, q)).filter(q => q.m === mat), podleTvaru = p.tesne || vady.length > 0, sada = { mat, t: D[0].t, plocha: D.reduce((a, d) => a + d.plocha, 0), podleTvaru }; sady.push(sada);
      const T = D.map(d => { const w = d.obal[2] - d.obal[0], h = d.obal[3] - d.obal[1]; return { d, ot: d.smer && h > w, w: d.smer ? Math.max(w, h) : w, h: d.smer ? Math.min(w, h) : h }; }), R0 = podleTvaru ? null : A.rozloz(T.map(t => ({ w: t.w, h: t.h })), { w: KW, h: KH, okraj: 4, mezera: 4, otacet: p.otacet });
      // pásek nesmí ležet napříč (kůže se do šířky vytahuje); rozložení podle obalů to hlídat neumí, proto se v tom případě skládá znovu
      const napric = R0 && R0.archy.some(L => L.some(u => u.otoc && T[u.i].d.smer && Math.abs(T[u.i].w - T[u.i].h) > 0.5)); if (podleTvaru || napric) {
        const R = SK.sloz(D.map(d => ({ O: podleTvaru ? d.O[0] : ram4(d.obal), smer: d.smer })), { w: KW, h: KH, okraj: 4, mezera: 4, otacet: p.otacet, vady: k => vady.filter(q => q.k === k).map(q => q.b) }); sada.nevejde = R.nevejde.map(i => D[i]); sada.listy = R.listy.map(L => L.map(u => ({ d: D[u.i], x: u.x, y: u.y, w: u.w, h: u.h, uhel: u.uhel })));
      } else {
        const R = R0; sada.nevejde = R.nevejde.map(i => T[i].d); sada.listy = R.archy.map(L => L.map(u => ({ d: T[u.i].d, x: u.x, y: u.y, w: u.otoc ? T[u.i].h : T[u.i].w, h: u.otoc ? T[u.i].w : T[u.i].h, uhel: !!T[u.i].ot !== !!u.otoc ? 90 : 0 })));
      }
      sada.kusu = sada.listy.length; sada.vyuziti = sada.kusu ? D.filter(d => !sada.nevejde.includes(d)).reduce((a, d) => a + d.plocha, 0) / (sada.kusu * KW * KH) : 0;
      // zabraný obdélník: od rohu kusu po nejvzdálenější díl, s okrajem; zbytek kusu zůstane na příště
      sada.zabrano = sada.listy.reduce((a, L) => a + (L.length ? Math.min(...[[KW, Math.min(KH, Math.max(...L.map(u => u.y + u.h)) + 4)], [Math.min(KW, Math.max(...L.map(u => u.x + u.w)) + 4), KH], [Math.min(KW, Math.max(...L.map(u => u.x + u.w)) + 4), Math.min(KH, Math.max(...L.map(u => u.y + u.h)) + 4)]].map(q => q[0] * q[1])) : 0), 0);
      for (let i = 0; i < Math.max(podleTvaru ? 1 : 0, sada.kusu); i++) {
        const L = sada.listy[i] || [], Vk = vady.filter(q => q.k === i); y += 2 * v; ramy.push({ mat, k: i, y }); S.push(text(0, y - 0.6 * v, `${tr(mat === 'A' ? 'Vnější kůže' : 'Vnitřní kůže')} ${cz(sada.t, 1)} mm${sada.kusu > 1 ? ' – ' + tr(`kus ${i + 1} z ${sada.kusu}`) : ''}, ${tr(`využito ${Math.round(sada.vyuziti * 100)} %`)}`, v, 'font-weight="700"') + `<rect x="0" y="${cz3(y)}" width="${KW}" height="${KH}" rx="${cz3(v * 0.4)}" fill="${mat === 'A' ? p.barva : p.barvaVnitrni}" fill-opacity=".35" stroke="var(--text)" stroke-width="${cz3(v / 14)}"/>`);
        for (const u of L) {
          const d = u.d, b = d.obal, [ox, oy] = SK.naKuzi(u, b, [0, 0]); S.push(`<g transform="translate(${cz3(ox)} ${cz3(y + oy)})${u.uhel ? ` rotate(${u.uhel})` : ''}"><path d="${cesta(d.O)}" fill="${mat === 'A' ? p.barva : p.barvaVnitrni}" fill-rule="evenodd" stroke="var(--text)" stroke-width="${cz3(v / 18)}"/>${razbaSvg(r, d, v / 14)}</g>`);
          const c = volno(d), [bx, by] = SK.naKuzi(u, b, c), vv = Math.min(1.2 * v, Math.max(4, c[2] * 1.2)); S.push(`<text x="${cz3(bx)}" y="${cz3(y + by + vv * 0.36)}" font-size="${cz3(vv)}" text-anchor="middle" fill="#fff" stroke="#0008" stroke-width="${cz3(vv / 9)}" paint-order="stroke" font-weight="700">${d.cislo}</text>`);
        }
        for (const q of Vk) S.push(`<path data-vada="${q.i}" d="${cesta([q.b.map(b => [Math.max(0, Math.min(KW, b[0])), y + Math.max(0, Math.min(KH, b[1]))])])}" fill="#d9362b" fill-opacity=".45" stroke="#d9362b" stroke-width="${cz3(v / 9)}" stroke-dasharray="${cz3(v / 3)} ${cz3(v / 5)}"/>`);
        y += KH + v;
      }
      if (sada.nevejde.length) { y += 2 * v; S.push(`<text x="0" y="${cz3(y - 0.6 * v)}" font-size="${cz3(v)}" fill="var(--danger)" font-weight="700">${esc(tr('Na kus kůže se nevejde') + ': ' + [...new Set(sada.nevejde.map(d => tr(d.nazev)))].join(', '))}</text>`); }
    }
    return (r.kuze = { w: KW, h: Math.max(y, 50), svg: S.join(''), sady, ramy, KW, KH });
  }
  /** Hlášení o dílu, který je větší než kus kůže; větší kus nabídne, jen když ho jde zadat. */
  function nevejde(r) {
    const ch = kuze(r).sady.flatMap(s => s.nevejde); if (!ch.length) return []; const p = r.p, k = r.druh, q = p[k], roz = d => { const w = d.obal[2] - d.obal[0], h = d.obal[3] - d.obal[1]; return d.smer || p.otacet ? [Math.max(w, h), Math.min(w, h)] : [w, h]; };
    const d = ch.reduce((a, b) => (Math.max(...roz(b)) > Math.max(...roz(a)) ? b : a)), kus = [['kuzeS', 0], ['kuzeV', 1]].map(([f, i]) => Math.max(q[f], Math.ceil((Math.max(...ch.map(x => roz(x)[i])) + 10) / 50) * 50)), jde = kus[0] <= J.MEZE[k + '.kuzeS'][1] && kus[1] <= J.MEZE[k + '.kuzeV'][1];
    return [{ uroven: 'varovani', text: `${d.nazev} se na kus kůže ${cz(q.kuzeS)} × ${cz(q.kuzeV)} mm nevejde.`, pole: [k + '.kuzeS'], oprava: jde ? { text: `Počítat s kusem ${cz(kus[0])} × ${cz(kus[1])} mm`, zmeny: { [k + '.kuzeS']: kus[0], [k + '.kuzeV']: kus[1] } } : undefined }];
  }
  const API = { nevejde, razbaSvg, cesta, esc, prvky, archy, dily, kuze, kousky, sikmo, kusu, nazev };
  if (uzel) module.exports = API; else window.BRASNA_LISTY = API;
})();
