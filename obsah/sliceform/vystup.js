/* ============================================================
   sliceform/vystup.js – výstupy řezného plánu bez DOM:
   SVG desky (náhled se třídami dílů i soubor pro laser/plotr ve vrstvách
   REZ a TISK, 1:1 v mm), DXF R12 (vrstvy REZ, TISK, POMOCNE),
   PDF přes jsPDF – deska na stranu 1:1 nebo rozdělená na listy A4/A3
   s přesahem a značkami, volitelně s návodem a kusovníkem.
   Souřadnice desky v mm, osa y dolů. V prohlížeči window.SLF_VYSTUP.
   ============================================================ */
(function (koren, tovarna) {
  const uzel = typeof module !== 'undefined' && module.exports;
  const G = uzel ? require('./geometrie.js') : koren.SLF_GEO;
  const R = uzel ? require('./rozmisteni.js') : koren.SLF_ROZ;
  const S = uzel ? require('./jadro.js') : koren.SLF;
  const API = tovarna(G, R, S);
  if (uzel) module.exports = API;
  else koren.SLF_VYSTUP = API;
})(typeof self !== 'undefined' ? self : this, function (G, R, S) {
  'use strict';
  const F = x => String(+(+x).toFixed(3));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const BARVY_SAD = { A: '#4f86d9', B: '#e08a2c', S: '#e08a2c', R: '#4f86d9', P: '#3fa36b', N: '#3fa36b', V: '#8e6bd1' };

  /** Geometrie jedné desky v souřadnicích desky: díly s řeznými smyčkami a gravírem. */
  function prvkyDesky(v, di) {
    const deska = v.rozmisteni.desky[di], podle = new Map(v.dily.map(d => [d.id, d]));
    return deska.dily.map(u => {
      const d = podle.get(u.id), tr = q => R.transformuj(u, [q[0], -q[1]]);
      const rez = G.smyckySady(d.rez).map(sm => sm.map(tr));
      const gravir = d.gravir.map(c => c.map(tr));
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const sm of rez) for (const q of sm) { bb[0] = Math.min(bb[0], q[0]); bb[1] = Math.min(bb[1], q[1]); bb[2] = Math.max(bb[2], q[0]); bb[3] = Math.max(bb[3], q[1]); }
      return { id: d.id, sada: d.sada, rez, gravir, bb };
    });
  }
  const cestaSm = sm => 'M' + sm.map(q => F(q[0]) + ' ' + F(q[1])).join('L') + 'Z';
  const cestaCara = c => 'M' + c.map(q => F(q[0]) + ' ' + F(q[1])).join('L');

  /**
   * SVG jedné desky. volby.vrstvy = soubor pro laser/plotr (společné vrstvy: REZ červeně, TISK = gravír černě, POMOCNE = deska);
   * jinak náhled: bílá deska, díly vyplněné barvou sady, skupiny <g class="dil" data-id>.
   */
  function svgDesky(v, di, volby = {}) {
    const W = v.arch.w, H = v.arch.h, prv = prvkyDesky(v, di);
    const s = [];
    s.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 ${F(W)} ${F(H)}" width="${F(W)}mm" height="${F(H)}mm" data-deska="${di}">`);
    if (volby.vrstvy) {
      const sir = volby.sirkaCary || 0.1;
      s.push(`<title>${esc((v.p.nazev || 'sliceform') + ' – deska ' + (di + 1) + '/' + v.rozmisteni.desky.length)}</title>`);
      s.push(`<g id="POMOCNE" inkscape:groupmode="layer" inkscape:label="POMOCNE" style="display:${volby.deska ? 'inline' : 'none'}"><rect x="0" y="0" width="${F(W)}" height="${F(H)}" fill="none" stroke="#999999" stroke-width="${sir}"/></g>`);
      s.push(`<g id="TISK" inkscape:groupmode="layer" inkscape:label="TISK" fill="none" stroke="#000000" stroke-width="${sir}" stroke-linecap="round" stroke-linejoin="round">`);
      for (const d of prv) if (d.gravir.length) s.push(`<path data-id="${esc(d.id)}" d="${d.gravir.map(cestaCara).join('')}"/>`);
      s.push('</g>');
      s.push(`<g id="REZ" inkscape:groupmode="layer" inkscape:label="REZ" fill="none" stroke="#ff0000" stroke-width="${sir}">`);
      for (const d of prv) s.push(`<path data-id="${esc(d.id)}" d="${d.rez.map(cestaSm).join('')}"/>`);
      s.push('</g></svg>');
      return s.join('\n');
    }
    s.push(`<rect class="podklad" x="0" y="0" width="${F(W)}" height="${F(H)}" fill="#fbfaf6"/>`);
    const o = v.p.plan.okraj;
    if (o > 0) s.push(`<rect class="okraj" x="${F(o)}" y="${F(o)}" width="${F(W - 2 * o)}" height="${F(H - 2 * o)}" fill="none" stroke="#c9ced6" stroke-width="0.35" stroke-dasharray="3 2"/>`);
    for (const d of prv) {
      const b = BARVY_SAD[d.sada] || '#888888';
      s.push(`<g class="dil" data-id="${esc(d.id)}"><path class="plocha" d="${d.rez.map(cestaSm).join('')}" fill="${b}" fill-opacity="0.16" fill-rule="evenodd" stroke="#1d2430" stroke-width="0.35"/>`);
      if (d.gravir.length) s.push(`<path class="gravir" d="${d.gravir.map(cestaCara).join('')}" fill="none" stroke="#2456b8" stroke-width="0.3" stroke-linecap="round" stroke-linejoin="round"/>`);
      s.push('</g>');
    }
    s.push('</svg>');
    return s.join('');
  }

  /** DXF R12: desky vedle sebe (mezera 20 mm), vrstvy REZ (červená), TISK (gravír), POMOCNE (deska). Osa y nahoru. */
  function dxf(v) {
    const L = [], kod = (c, x) => { L.push(String(c)); L.push(String(x)); };
    const W = v.arch.w, H = v.arch.h;
    kod(0, 'SECTION'); kod(2, 'HEADER'); kod(9, '$INSUNITS'); kod(70, 4); kod(9, '$MEASUREMENT'); kod(70, 1); kod(0, 'ENDSEC');
    kod(0, 'SECTION'); kod(2, 'TABLES'); kod(0, 'TABLE'); kod(2, 'LAYER'); kod(70, 3);
    for (const [n, c] of [['REZ', 1], ['TISK', 7], ['POMOCNE', 8]]) { kod(0, 'LAYER'); kod(2, n); kod(70, 0); kod(62, c); kod(6, 'CONTINUOUS'); }
    kod(0, 'ENDTAB'); kod(0, 'ENDSEC');
    kod(0, 'SECTION'); kod(2, 'ENTITIES');
    const usecka = (vr, a, b, dx) => { kod(0, 'LINE'); kod(8, vr); kod(10, F(a[0] + dx)); kod(20, F(H - a[1])); kod(30, 0); kod(11, F(b[0] + dx)); kod(21, F(H - b[1])); kod(31, 0); };
    v.rozmisteni.desky.forEach((_, di) => {
      const dx = di * (W + 20);
      const r = [[0, 0], [W, 0], [W, H], [0, H]];
      for (let k = 0; k < 4; k++) usecka('POMOCNE', r[k], r[(k + 1) % 4], dx);
      for (const d of prvkyDesky(v, di)) {
        for (const sm of d.rez) for (let k = 0; k < sm.length; k++) usecka('REZ', sm[k], sm[(k + 1) % sm.length], dx);
        for (const c of d.gravir) for (let k = 1; k < c.length; k++) usecka('TISK', c[k - 1], c[k], dx);
      }
    });
    kod(0, 'ENDSEC'); kod(0, 'EOF');
    return L.join('\n') + '\n';
  }

  /* ---------- PDF ---------- */
  const LISTY = { A4: [210, 297], A3: [297, 420] };
  /**
   * volby: {strana: 'deska' | 'A4' | 'A3', navod: bool, pismo: base64 TTF (Liberation Sans) | null, prekryv: 10}
   * deska = strana PDF má rozměr desky (tisk 1:1 na velký formát, podklad pro laser);
   * A4/A3 = deska rozdělená na listy s přesahem, číslem listu a kontrolním čtvercem 10 mm.
   */
  function pdf(jsPDF, v, volby = {}) {
    const W = v.arch.w, H = v.arch.h, strana = volby.strana || 'deska';
    const doc = new jsPDF({ unit: 'mm', format: strana === 'deska' ? [Math.min(W, H), Math.max(W, H)] : LISTY[strana], orientation: strana === 'deska' && W > H ? 'l' : 'p', compress: true });
    let uni = false;
    if (volby.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', volby.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    const txt = s => (uni ? String(s) : String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[–—]/g, '-').replace(/[„“”]/g, '"').replace(/[×]/g, 'x').replace(/[↑]/g, '^').replace(/[·•]/g, '-').replace(/[−]/g, '-').replace(/[²]/g, '2').replace(/[°]/g, ' st.'));
    doc.setProperties({ title: (v.p.nazev || 'Sliceform') + ' – řezný plán', creator: 'Sliceform generátor (lavionus.github.io/site)' });
    let prvni = true;
    const nova = (f, orient) => { if (!prvni) doc.addPage(f, orient); prvni = false; };
    const polyline = (pts, zavrit) => {
      if (pts.length < 2) return;
      const rel = []; for (let k = 1; k < pts.length; k++) rel.push([pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]]);
      if (zavrit) rel.push([pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]]);
      doc.lines(rel, pts[0][0], pts[0][1], [1, 1], 'S', false);
    };
    const kresliDesku = (di, dx, dy) => {
      const tr = q => [q[0] + dx, q[1] + dy];
      for (const d of prvkyDesky(v, di)) {
        doc.setDrawColor(30, 90, 190); doc.setLineWidth(0.15);
        for (const c of d.gravir) polyline(c.map(tr), false);
        doc.setDrawColor(0, 0, 0); doc.setLineWidth(v.o.rucne ? 0.3 : 0.15);
        for (const sm of d.rez) polyline(sm.map(tr), true);
      }
    };
    const ctverec = (x, y) => {
      doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.2); doc.rect(x, y, 10, 10);
      doc.setFontSize(6); doc.setTextColor(80, 80, 80); doc.text('10 mm', x - 1.5, y + 6, { align: 'right' });
    };
    const zahlavi = (t, x, y) => { doc.setFontSize(8); doc.setTextColor(90, 90, 90); doc.text(txt(t), x, y); };
    if (volby.navod) {
      const [pw, ph] = strana === 'deska' ? [W > H ? Math.max(W, H) : Math.min(W, H), W > H ? Math.min(W, H) : Math.max(W, H)] : LISTY[strana];
      nova(strana === 'deska' ? [Math.min(W, H), Math.max(W, H)] : LISTY[strana], strana === 'deska' && W > H ? 'l' : 'p');
      const m = 14, sir = Math.min(pw - 2 * m, 180);
      let y = m + 4;
      const radek = (t, vel, barva, odsaz = 0) => {
        doc.setFontSize(vel); doc.setTextColor(...barva);
        const r = doc.splitTextToSize(txt(t), sir - odsaz);
        for (const x of r) {
          if (y > ph - m) { doc.addPage(strana === 'deska' ? [Math.min(W, H), Math.max(W, H)] : LISTY[strana], strana === 'deska' && W > H ? 'l' : 'p'); y = m + 4; }
          doc.text(x, m + odsaz, y); y += vel * 0.42;
        }
        y += vel * 0.12;
      };
      const s = v.stat;
      radek(`${v.p.nazev || 'Sliceform'} – řezný plán a návod`, 15, [20, 20, 20]);
      radek(`${S.DRUHY[v.p.druh].nazev} · ${S.MATERIALY[v.p.mat.druh].nazev}, ${S.fmt(v.o.t, 2)} mm · drážka ${S.fmt(v.o.w, 2)} mm (v souboru ${S.fmt(v.o.wk, 2)} mm) · ${s.dilu} dílů na ${s.desek} deskách ${v.arch.nazev} mm`, 9, [70, 70, 70]);
      radek(`Rozměry sestavy ${S.fmt(s.rozmery[0], 0)} × ${S.fmt(s.rozmery[1], 0)} × ${S.fmt(s.rozmery[2], 0)} mm · délka řezu ${S.fmt(s.rez / 1000, 2)} m · hmotnost asi ${S.fmt(s.hmotnost, 0)} g`, 9, [70, 70, 70]);
      radek('Tiskněte ve skutečné velikosti (100 %, bez „přizpůsobit stránce“) – kontrolní čtverec musí mít 10 mm.', 9, [150, 60, 20]);
      for (const sk of v.navod) {
        y += 2; radek(sk.nadpis, 12, [20, 20, 20]);
        sk.kroky.forEach((k, i) => radek(`${i + 1}. ${k}`, 9.5, [40, 40, 40], 2));
      }
      y += 2; radek('Kusovník', 12, [20, 20, 20]);
      const kus = S.kusovnik(v);
      const po = {};
      for (const r of kus.radky) (po[r.sada] = po[r.sada] || []).push(`${r.id} (${S.fmt(r.w, 0)}×${S.fmt(r.h, 0)}, d${r.deska || '?'})`);
      for (const [sada, sez] of Object.entries(po)) radek(`${sada}: ${sez.join(', ')}`, 8.5, [50, 50, 50], 2);
      for (const n of kus.navic) radek(`${n.nazev}: ${n.ks} ks × ${n.rozmer}`, 8.5, [50, 50, 50], 2);
    }
    v.rozmisteni.desky.forEach((_, di) => {
      if (strana === 'deska') {
        nova([Math.min(W, H), Math.max(W, H)], W > H ? 'l' : 'p');
        kresliDesku(di, 0, 0);
        zahlavi(`deska ${di + 1}/${v.rozmisteni.desky.length} · ${v.arch.nazev} mm · ${v.p.nazev || 'sliceform'}`, 2, Math.min(H - 1.5, Math.max(3, v.p.plan.okraj - 1.5)));
        return;
      }
      const [lw, lh] = LISTY[strana], m = 8, pr = volby.prekryv ?? 10;
      const uw = lw - 2 * m, uh = lh - 2 * m - 6 - 13;
      const nx = Math.max(1, Math.ceil((W - pr) / (uw - pr) - 1e-9)), ny = Math.max(1, Math.ceil((H - pr) / (uh - pr) - 1e-9));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        nova(LISTY[strana], 'p');
        const ox = i * (uw - pr), oy = j * (uh - pr);
        doc.saveGraphicsState();
        doc.rect(m, m + 6, uw, uh, null); doc.clip(); doc.discardPath();
        kresliDesku(di, m - ox, m + 6 - oy);
        doc.restoreGraphicsState();
        doc.setDrawColor(160, 160, 160); doc.setLineWidth(0.15); doc.setLineDashPattern([2, 1.5], 0);
        doc.rect(m, m + 6, uw, uh);
        if (i > 0) doc.line(m + pr, m + 6, m + pr, m + 6 + uh);
        if (j > 0) doc.line(m, m + 6 + pr, m + uw, m + 6 + pr);
        doc.setLineDashPattern([], 0);
        zahlavi(`deska ${di + 1}/${v.rozmisteni.desky.length} · list ${j * nx + i + 1}/${nx * ny} (řada ${j + 1}, sloupec ${i + 1}) · přesah ${pr} mm (čárkovaně) – slepit na sebe`, m, m + 3);
        ctverec(lw - m - 10, m + 6 + uh + 1.5);
      }
    });
    return doc;
  }

  return { prvkyDesky, svgDesky, dxf, pdf, BARVY_SAD };
});
