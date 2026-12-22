/* ============================================================
   papercraft/vystup.js – výstupy střihu bez DOM: SVG stránky (náhled
   i tisk), SVG pro plotr/laser (společné vrstvy REZ / OHYB_HORA / OHYB_UDOLI / TISK),
   DXF (R12, vrstvy), PDF přes jsPDF (vektorově, volitelně s návodem).
   Potřebuje papercraft/jadro.js (window.PAPERCRAFT / require).
   ============================================================ */
(function (koren, tovarna) {
  const J = (typeof module !== 'undefined' && module.exports) ? require('./jadro.js') : koren.PAPERCRAFT;
  const API = tovarna(J);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else koren.PAPERCRAFT_VYSTUP = API;
})(typeof self !== 'undefined' ? self : this, function (J) {
  'use strict';
  // natočení popisku na stránce: vodorovně, u čísla na chlopni podél hrany (nikdy vzhůru nohama)
  const uhelPopisku = (lb, u) => { if (lb.osa == null) return 0; let a = ((lb.osa + u) % 180 + 180) % 180; return a > 90 ? a - 180 : a; };
  const nazevDilu = (vysl, i, t) => vysl.opt.poradi && vysl.islands.length > 1 ? t('díl {n} · krok {k}', { n: i + 1, k: vysl.islands[i].krok }) : t('díl {n}', { n: i + 1 });
  // společné vrstvy papírových stránek (stejné jako papir2d/vystup.js)
  const VRSTVA = { rez: ['REZ', 1, '#ff0000'], hora: ['OHYB_HORA', 5, '#0000ff'], udoli: ['OHYB_UDOLI', 3, '#00aa00'], tisk: ['TISK', 7, '#000000'], pomocne: ['POMOCNE', 8, '#888888'] };
  const F2 = n => (+(+n).toFixed(3));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // náhrada překladu mimo prohlížeč: jen dosazení {parametrů}
  const dosad = (s, p) => p ? s.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? p[k] : m)) : s;
  const T0 = (s, p) => dosad(s, p);

  const BARVA = { hora: '#c0392b', udoli: '#2e6bc4', rez: '#000000', chlopen: '#f4f4f4', popis: '#777777' };
  const CARKY = { hora: [3, 1.2, 0.4, 1.2], udoli: [2, 1.4] };
  const rgbHex = c => '#' + c.map(x => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('');
  const hslHex = (h, s, l) => {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return rgbHex([f(0), f(8), f(4)]);
  };
  const barvaDilu = i => hslHex(J.islHue(i), 60, 45);
  // výplň stěny podle volby (null = bez výplně)
  function vyplnSteny(vysl, isl, f) {
    const v = vysl.opt.vypln;
    if (v === 'dily') return hslHex(J.islHue(isl), 55, 90);
    if (v === 'model' && vysl.barvy && vysl.barvy[f]) return rgbHex(vysl.barvy[f]);
    return null;
  }
  // úsečky ohybu podle stylu (plné / jen krátké značky na koncích / žádné)
  function useckyOhybu(a, b, styl) {
    if (styl === 'zadne') return [];
    if (styl !== 'kratke') return [[a, b]];
    const L = J.dist2(a, b), d = Math.min(3, L * 0.25);
    if (L < 1e-6) return [];
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    return [[a, [a[0] + ux * d, a[1] + uy * d]], [[b[0] - ux * d, b[1] - uy * d], b]];
  }

  /* ---------- obecné prvky stránky (souřadnice stránky v mm) ---------- */
  // [{t:'plocha',pts,barva} {t:'chlopen',pts} {t:'rez',a,b} {t:'ohyb',a,b,druh} {t:'text',x,y,text,h,barva,zarov,stred}]
  function prvkyStrany(vysl, page, idx, total, t) {
    t = t || T0;
    const o = vysl.opt, out = [];
    for (const pl of page.placed) {
      const tr = J.transformace(pl), d = pl.isl.draw, i = pl.isl.idx;
      for (const p of d.plochy) { const b = vyplnSteny(vysl, i, p.f); if (b) out.push({ t: 'plocha', pts: p.pts.map(tr), barva: b }); }
      for (const tb of d.tabs) out.push({ t: 'chlopen', pts: tb.poly.map(tr) });
      for (const c of d.cuts) out.push({ t: 'rez', a: tr(c.a), b: tr(c.b) });
      for (const f of d.folds) for (const [a, b] of useckyOhybu(f.a, f.b, o.ohybCary)) out.push({ t: 'ohyb', a: tr(a), b: tr(b), druh: f.type });
      for (const lb of d.labels) { const p = tr([lb.x, lb.y]); out.push({ t: 'text', x: p[0], y: p[1], text: lb.text, h: lb.fs, barva: BARVA.popis, zarov: 'c', stred: true, join: lb.join, uhel: uhelPopisku(lb, pl.u) }); }
      for (const ub of d.uhly) { const p = tr([ub.x, ub.y]); out.push({ t: 'text', x: p[0], y: p[1], text: ub.text, h: ub.fs, barva: BARVA[ub.typ], zarov: 'c', stred: true }); }
      const pd = J.popisekDilu(pl);
      out.push({ t: 'text', x: pd.x, y: pd.y, text: nazevDilu(vysl, i, t), h: 3, barva: barvaDilu(i), zarov: 'l', dil: i });
    }
    const P = vysl.opt.papir;
    out.push({ t: 'text', x: P.w / 2, y: P.h - Math.min(4, P.okraj / 2 + 1), text: t('{name} · {sizeMM} mm · strana {idx}/{total}', { name: vysl.name || 'model', sizeMM: vysl.sizeMM, idx: idx + 1, total }), h: 3, barva: '#999999', zarov: 'c' });
    return out;
  }

  /* ---------- SVG stránky (náhled v aplikaci i stažení) ---------- */
  // interaktivni: skupiny dílů s data-* pro klikání a přetahování
  function svgStrany(vysl, page, idx, total, volby) {
    volby = volby || {};
    const t = volby.t || T0, o = vysl.opt, P = o.papir, ia = !!volby.interaktivni;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${F2(P.w)} ${F2(P.h)}" width="${F2(P.w)}mm" height="${F2(P.h)}mm" data-strana="${idx}">`;
    s += `<rect x="0" y="0" width="${F2(P.w)}" height="${F2(P.h)}" fill="#fff"/>`;
    if (ia) s += `<rect class="okraj-strany" x="${F2(P.okraj)}" y="${F2(P.okraj)}" width="${F2(P.availW)}" height="${F2(P.availH)}" fill="none" stroke="#d6dbe3" stroke-width="0.3" stroke-dasharray="2 2"/>`;
    const pts = p => p.map(q => F2(q[0]) + ' ' + F2(q[1])).join('L');
    for (const pl of page.placed) {
      const d = pl.isl.draw, i = pl.isl.idx, u = F2(pl.u);
      const pd = J.popisekDilu(pl);
      s += `<g class="dil" data-isl="${i}" transform="translate(${F2(pl.tx)},${F2(pl.ty)})">`;
      s += `<g transform="rotate(${u})">`;
      // plochy: jedna cesta na barvu (u velkých modelů šetří DOM); bez výplně slouží jako plocha pro klik
      const podleBarvy = new Map();
      for (const p of d.plochy) {
        const b = vyplnSteny(vysl, i, p.f) || '';
        if (!podleBarvy.has(b)) podleBarvy.set(b, []);
        podleBarvy.get(b).push('M' + pts(p.pts) + 'Z');
      }
      for (const [b, ds] of podleBarvy)
        s += b ? `<path class="plocha" d="${ds.join('')}" fill="${b}" stroke="${b}" stroke-width="0.12" stroke-linejoin="round"/>`
          : (ia ? `<path class="plocha" d="${ds.join('')}" fill="#fff" fill-opacity="0"/>` : '');
      for (const tb of d.tabs)
        s += `<path class="chlopen${tb.kolize ? ' kolize' : ''}" d="M${pts(tb.poly)}" fill="${BARVA.chlopen}" stroke="#000" stroke-width="0.25" stroke-linejoin="round"${ia ? ` data-e="${tb.e}"` : ''}/>`;
      for (const c of d.cuts)
        s += `<line x1="${F2(c.a[0])}" y1="${F2(c.a[1])}" x2="${F2(c.b[0])}" y2="${F2(c.b[1])}" stroke="#000" stroke-width="0.25" stroke-linecap="round"${ia ? ` data-e="${c.e}"` : ''}/>`;
      for (const f of d.folds) {
        const st = `stroke="${BARVA[f.type]}" stroke-dasharray="${CARKY[f.type].join(' ')}"`;
        for (const [a, b] of useckyOhybu(f.a, f.b, o.ohybCary))
          s += `<line x1="${F2(a[0])}" y1="${F2(a[1])}" x2="${F2(b[0])}" y2="${F2(b[1])}" ${st} stroke-width="0.22"/>`;
        if (ia) s += `<line class="hit" x1="${F2(f.a[0])}" y1="${F2(f.a[1])}" x2="${F2(f.b[0])}" y2="${F2(f.b[1])}" stroke="transparent" stroke-width="1.6" data-e="${f.e}"/>`;
      }
      if (ia) for (const c of d.cuts) s += `<line class="hit" x1="${F2(c.a[0])}" y1="${F2(c.a[1])}" x2="${F2(c.b[0])}" y2="${F2(c.b[1])}" stroke="transparent" stroke-width="1.6" data-e="${c.e}"/>`;
      for (const ub of d.uhly)
        s += `<text x="${F2(ub.x)}" y="${F2(ub.y)}" transform="rotate(${-u} ${F2(ub.x)} ${F2(ub.y)})" font-size="${F2(ub.fs)}" text-anchor="middle" dominant-baseline="middle" fill="${BARVA[ub.typ]}" font-family="sans-serif">${esc(ub.text)}</text>`;
      for (const lb of d.labels) {
        s += `<text x="${F2(lb.x)}" y="${F2(lb.y)}" transform="rotate(${F2(uhelPopisku(lb, pl.u) - pl.u)} ${F2(lb.x)} ${F2(lb.y)})" font-size="${F2(lb.fs || 2.4)}" text-anchor="middle" dominant-baseline="middle" fill="${BARVA.popis}" font-family="sans-serif" data-join="${lb.join}">${esc(lb.text)}</text>`;
        if (ia) s += `<circle cx="${F2(lb.x)}" cy="${F2(lb.y)}" r="2.6" fill="transparent" pointer-events="all" class="jhit" data-join="${lb.join}"/>`;
      }
      s += '</g>';
      s += `<text class="nazev-dilu" x="${F2(pd.x - pl.tx)}" y="${F2(pd.y - pl.ty)}" font-size="3" fill="${barvaDilu(i)}" font-family="sans-serif">${esc(nazevDilu(vysl, i, t))}</text>`;
      s += '</g>';
    }
    s += `<text x="${F2(P.w / 2)}" y="${F2(P.h - Math.min(4, P.okraj / 2 + 1))}" font-size="3" text-anchor="middle" fill="#999" font-family="sans-serif">${esc(t('{name} · {sizeMM} mm · strana {idx}/{total}', { name: vysl.name || 'model', sizeMM: vysl.sizeMM, idx: idx + 1, total }))}</text>`;
    return s + '</svg>';
  }

  /* ---------- řezné dráhy: navázání úseček do souvislých křivek ---------- */
  function retez(segmenty) {
    const klic = p => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100);
    const uzly = new Map();
    segmenty.forEach((s, i) => { for (const k of [klic(s[0]), klic(s[s.length - 1])]) { if (!uzly.has(k)) uzly.set(k, []); uzly.get(k).push(i); } });
    const hotovo = new Uint8Array(segmenty.length), out = [];
    const dalsi = (k) => { for (const i of uzly.get(k) || []) if (!hotovo[i]) return i; return -1; };
    for (let s = 0; s < segmenty.length; s++) {
      if (hotovo[s]) continue;
      hotovo[s] = 1;
      let cesta = segmenty[s].slice();
      for (const smer of [1, -1]) {
        if (smer < 0) cesta.reverse();
        for (; ;) {
          const k = klic(cesta[cesta.length - 1]), i = dalsi(k);
          if (i < 0) break;
          hotovo[i] = 1;
          const sg = segmenty[i];
          const pok = klic(sg[0]) === k ? sg.slice(1) : sg.slice(0, -1).reverse();
          cesta = cesta.concat(pok);
        }
      }
      out.push(cesta);
    }
    return out;
  }
  // geometrie pro řezací plotr / laser: řez, rýhování (hora a údolí zvlášť, plnou čarou), popisky
  function vrstvy(vysl, page, t) {
    const pr = prvkyStrany(vysl, page, 0, 1, t);
    const rez = [], ryha = [], text = [];
    for (const p of pr) {
      if (p.t === 'rez') rez.push([p.a, p.b]);
      else if (p.t === 'chlopen') rez.push(p.pts);
      else if (p.t === 'text' && p.dil == null && p.join == null && !p.stred) continue;
      else if (p.t === 'text') text.push(p);
    }
    for (const pl of page.placed) {
      const tr = J.transformace(pl);
      for (const f of pl.isl.draw.folds) ryha.push({ a: tr(f.a), b: tr(f.b), druh: f.type });
    }
    return { rez: retez(rez), ryha, text };
  }
  function svgPlotr(vysl, page, idx, t) {
    const P = vysl.opt.papir, v = vrstvy(vysl, page, t);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 ${F2(P.w)} ${F2(P.h)}" width="${F2(P.w)}mm" height="${F2(P.h)}mm">`;
    const g = (v, dal, obsah) => `<g id="${VRSTVA[v][0]}" inkscape:groupmode="layer" inkscape:label="${VRSTVA[v][0]}" ${dal}>${obsah}</g>`;
    const cary = v => `fill="none" stroke="${VRSTVA[v][2]}" stroke-width="0.1"`;
    const ohyby = d => v.ryha.filter(r => r.druh === d).map(r => `<line x1="${F2(r.a[0])}" y1="${F2(r.a[1])}" x2="${F2(r.b[0])}" y2="${F2(r.b[1])}"/>`).join('');
    // pořadí vrstev = pořadí práce: nejdřív popisky, pak rýhování, nakonec řez
    s += g('tisk', `fill="${VRSTVA.tisk[2]}" font-family="sans-serif"`, v.text.map(p => `<text x="${F2(p.x)}" y="${F2(p.y)}"${p.uhel ? ` transform="rotate(${F2(p.uhel)} ${F2(p.x)} ${F2(p.y)})"` : ''} font-size="${F2(p.h)}" text-anchor="${p.zarov === 'c' ? 'middle' : 'start'}"${p.stred ? ' dominant-baseline="middle"' : ''}>${esc(p.text)}</text>`).join(''));
    s += g('udoli', cary('udoli'), ohyby('udoli')) + g('hora', cary('hora'), ohyby('hora'));
    s += g('rez', cary('rez'), v.rez.map(c => `<path d="M${c.map(p => F2(p[0]) + ' ' + F2(p[1])).join('L')}"/>`).join(''));
    return s + '</svg>';
  }

  /* ---------- DXF (R12): všechny stránky vedle sebe ---------- */
  function dxf(vysl, pages, t) {
    const P = vysl.opt.papir, L = [];
    const kod = (c, v) => { L.push(String(c)); L.push(String(v)); };
    const vrstvyDef = Object.values(VRSTVA);
    kod(0, 'SECTION'); kod(2, 'HEADER'); kod(9, '$INSUNITS'); kod(70, 4); kod(0, 'ENDSEC');
    kod(0, 'SECTION'); kod(2, 'TABLES'); kod(0, 'TABLE'); kod(2, 'LAYER'); kod(70, vrstvyDef.length);
    for (const [n, c] of vrstvyDef) { kod(0, 'LAYER'); kod(2, n); kod(70, 0); kod(62, c); kod(6, 'CONTINUOUS'); }
    kod(0, 'ENDTAB'); kod(0, 'ENDSEC');
    kod(0, 'SECTION'); kod(2, 'ENTITIES');
    const usecka = (vr, a, b, dx) => { kod(0, 'LINE'); kod(8, vr); kod(10, F2(a[0] + dx)); kod(20, F2(P.h - a[1])); kod(30, 0); kod(11, F2(b[0] + dx)); kod(21, F2(P.h - b[1])); kod(31, 0); };
    pages.forEach((page, i) => {
      const dx = i * (P.w + 20);
      const r = [[0, 0], [P.w, 0], [P.w, P.h], [0, P.h]];
      for (let k = 0; k < 4; k++) usecka('POMOCNE', r[k], r[(k + 1) % 4], dx);
      const v = vrstvy(vysl, page, t);
      for (const c of v.rez) for (let k = 0; k + 1 < c.length; k++) usecka('REZ', c[k], c[k + 1], dx);
      for (const f of v.ryha) usecka(f.druh === 'hora' ? 'OHYB_HORA' : 'OHYB_UDOLI', f.a, f.b, dx);
      for (const p of v.text) {
        const txt = String(p.text).replace('→', '>');
        kod(0, 'TEXT'); kod(8, 'TISK'); kod(10, F2(p.x + dx)); kod(20, F2(P.h - p.y)); kod(30, 0); kod(40, F2(p.h * 0.75)); kod(1, txt); if (p.uhel) kod(50, F2(-p.uhel));
        if (p.zarov === 'c') { kod(72, 1); if (p.stred) kod(73, 2); kod(11, F2(p.x + dx)); kod(21, F2(P.h - p.y)); kod(31, 0); }
      }
    });
    kod(0, 'ENDSEC'); kod(0, 'EOF');
    return L.join('\n') + '\n';
  }

  /* ---------- návod (text pro PDF) ---------- */
  function radkyNavodu(vysl, pages, t, volby) {
    t = t || T0; volby = volby || {};
    const o = vysl.opt, kde = {};
    pages.forEach((p, pi) => p.placed.forEach(pl => { kde[pl.isl.idx] = pi + (volby.posunStran || 0); }));
    const str = i => kde[i] != null ? t(' (str. {n})', { n: kde[i] + 1 }) : '';
    const R = [];
    R.push({ typ: 'h1', text: t('Návod na slepení – {name}', { name: vysl.name || 'model' }) });
    R.push({ typ: 'p', text: t('Velikost {mm} mm · {d} dílů · {s} spojů · {n} listů {f}', { mm: vysl.sizeMM, d: vysl.stats.islands, s: vysl.stats.cutEdges, n: pages.length, f: o.papir.format }) });
    if (volby.gramaz) {
      const d = J.doporuceniPapiru(volby.gramaz, vysl.sizeMM);
      R.push({ typ: 'p', text: t('Papír {g} g/m² (asi {t} mm): {h}. Doporučeno {a}–{b} g/m².', { g: volby.gramaz, t: (volby.desetinne || (x => String(x).replace('.', ',')))(d.tloustka), h: t(d.hodnoceni), a: d.doporuceno[0], b: d.doporuceno[1] }) });
    }
    R.push({ typ: 'legenda' });
    R.push({ typ: 'li', text: t('Tiskni ve 100% měřítku (bez „přizpůsobit stránce“), kontrolní čtverec 10 mm musí mít 10 mm.') });
    R.push({ typ: 'li', text: t('Ohybové čáry před vystřižením prorýhuj podle pravítka (tupý nůž, vypsaná propiska).') });
    R.push({ typ: 'li', text: t('Stejná čísla patří k sobě; „12→3“ znamená, že spoj 12 se lepí na díl 3.') });
    R.push({ typ: 'h2', text: t('Postup lepení') });
    const kroky = vysl.kroky;
    kroky.forEach((st, k) => {
      const vn = st.intra.length ? t('; vnitřní spoje {s}', { s: st.intra.join(', ') }) : '';
      R.push({
        typ: 'krok', n: k + 1, text: st.attach === null
          ? t('Díl {d}{str}: vystřihni, prorýhuj a ohni{vn}.', { d: st.isl + 1, str: str(st.isl), vn })
          : t('Díl {d}{str}: přilep k dílu {a} spoji {s}{vn}.', { d: st.isl + 1, str: str(st.isl), a: st.attach + 1, s: st.nums.join(', '), vn }),
      });
    });
    return R;
  }

  /* ---------- PDF (jsPDF) ---------- */
  // volby: { navod: bool, pismo: base64 TTF (Liberation Sans) | null, t, gramaz, kontrolniCtverec }
  function pdf(jsPDF, vysl, pages, volby) {
    volby = volby || {};
    const t = volby.t || T0, P = vysl.opt.papir;
    const doc = new jsPDF({ unit: 'mm', format: [Math.min(P.w, P.h), Math.max(P.w, P.h)], orientation: P.w > P.h ? 'l' : 'p', compress: true });
    let uni = false;
    if (volby.pismo) {
      try { doc.addFileToVFS('LiberationSans-Regular.ttf', volby.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); }
    }
    const txt = s => uni ? String(s) : String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/→/g, '>').replace(/[–—]/g, '-').replace(/·/g, '-').replace(/[„“”]/g, '"').replace(/°/g, ' st.');
    doc.setProperties({ title: (vysl.name || 'model') + ' – papercraft', creator: 'Papírové modely (lavionus.github.io/site)' });
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const polygon = (pts, styl) => {
      const rel = []; for (let k = 1; k < pts.length; k++) rel.push([pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]]);
      doc.lines(rel, pts[0][0], pts[0][1], [1, 1], styl, styl !== 'S');
    };
    const textPdf = (s, x, y, h, barva, zarov, stred, uhel) => {
      doc.setFontSize(h / 0.3528); doc.setTextColor(...hex(barva));
      if (uhel) {   // otočený text: jsPDF neumí zarovnat na střed i podél osy, počátek dopočítat
        const r = uhel * Math.PI / 180, w = doc.getTextWidth(txt(s)) / 2, v = h * 0.35;
        doc.text(txt(s), x - Math.cos(r) * w - Math.sin(r) * v, y - Math.sin(r) * w + Math.cos(r) * v, { angle: -uhel });
        return;
      }
      doc.text(txt(s), x, y, { align: zarov === 'c' ? 'center' : 'left', baseline: stred ? 'middle' : 'alphabetic' });
    };
    let prvni = true;
    const novaStrana = () => { if (!prvni) doc.addPage([Math.min(P.w, P.h), Math.max(P.w, P.h)], P.w > P.h ? 'l' : 'p'); prvni = false; };
    let stranNavodu = 0;
    if (volby.navod) {
      const M = Math.max(12, P.okraj), sirka = P.w - 2 * M;
      // rozvržení návodu na strany (bez kreslení) – počet stran ovlivní čísla stran u dílů
      const rozvrh = R => {
        const ops = []; let y = M, s = 0;
        const misto = h => { if (y + h > P.h - M) { s++; y = M; } };
        for (const r of R) {
          if (r.typ === 'legenda') { misto(14); ops.push({ s, y, r }); y += 11; continue; }
          const h = r.typ === 'h1' ? 6 : r.typ === 'h2' ? 4.6 : 3.6;
          doc.setFontSize(h / 0.3528);
          const odsaz = r.typ === 'krok' || r.typ === 'li' ? 7 : 0;
          const radky = doc.splitTextToSize(txt(r.text), sirka - odsaz);
          const vyska = radky.length * h * 1.35 + (r.typ === 'h2' ? 3 : 1.5);
          misto(vyska + (r.typ === 'h1' ? 2 : 0));
          if (r.typ === 'h2') y += 2;
          ops.push({ s, y, r, h, odsaz, radky });
          y += vyska + (r.typ === 'h1' ? 2 : 0);
        }
        return { ops, stran: s + 1 };
      };
      let roz = rozvrh(radkyNavodu(vysl, pages, t, { gramaz: volby.gramaz, desetinne: volby.desetinne, posunStran: 1 }));
      for (let k = 0; k < 3; k++) {
        const dalsi = rozvrh(radkyNavodu(vysl, pages, t, { gramaz: volby.gramaz, desetinne: volby.desetinne, posunStran: roz.stran }));
        const stejne = dalsi.stran === roz.stran; roz = dalsi;
        if (stejne) break;
      }
      stranNavodu = roz.stran;
      let akt = -1;
      for (const op of roz.ops) {
        while (akt < op.s) { novaStrana(); akt++; }
        const { r, y } = op;
        if (r.typ === 'legenda') {
          doc.setLineWidth(0.3);
          const leg = [['rez', t('střih')], ['hora', t('hora (ohyb od potisku)')], ['udoli', t('údolí (ohyb k potisku)')]];
          let x = M;
          for (const [k, n] of leg) {
            doc.setDrawColor(...hex(BARVA[k])); doc.setLineDashPattern(CARKY[k] || [], 0);
            doc.line(x, y + 2, x + 12, y + 2); doc.setLineDashPattern([], 0);
            textPdf(n, x + 14, y + 2, 3.2, '#222222', 'l', true);
            x += 16 + doc.getTextWidth(txt(n));
          }
          // kontrolní čtverec 10 mm
          doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.2); doc.rect(P.w - M - 10, y - 3, 10, 10);
          textPdf('10 mm', P.w - M - 5, y + 2, 2.4, '#555555', 'c', true);
          continue;
        }
        const pref = r.typ === 'krok' ? r.n + '.' : r.typ === 'li' ? '•' : '';
        if (pref) textPdf(pref, M, y + op.h, op.h, '#222222', 'l');
        doc.setFontSize(op.h / 0.3528);
        const sv = r.typ === 'p' ? 80 : 20; doc.setTextColor(sv, sv, sv);
        doc.text(op.radky, M + op.odsaz, y + op.h, { baseline: 'alphabetic', lineHeightFactor: 1.35 });
      }
    }
    pages.forEach((page, i) => {
      novaStrana();
      for (const p of prvkyStrany(vysl, page, i, pages.length, t)) {
        if (p.t === 'plocha') { doc.setFillColor(...hex(p.barva)); doc.setDrawColor(...hex(p.barva)); doc.setLineWidth(0.1); polygon(p.pts, 'FD'); }
        else if (p.t === 'chlopen') {
          doc.setFillColor(244, 244, 244); doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.25); doc.setLineDashPattern([], 0);
          polygon(p.pts.concat([p.pts[0]]), 'F'); polygon(p.pts, 'S');
        } else if (p.t === 'rez') { doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.25); doc.setLineDashPattern([], 0); doc.line(p.a[0], p.a[1], p.b[0], p.b[1]); }
        else if (p.t === 'ohyb') { doc.setDrawColor(...hex(BARVA[p.druh])); doc.setLineWidth(0.22); doc.setLineDashPattern(CARKY[p.druh], 0); doc.line(p.a[0], p.a[1], p.b[0], p.b[1]); doc.setLineDashPattern([], 0); }
        else if (p.t === 'text') textPdf(p.text, p.x, p.y, p.h, p.barva, p.zarov, p.stred, p.uhel);
      }
    });
    doc.__stranNavodu = volby.navod ? stranNavodu : 0;
    return doc;
  }

  return { prvkyStrany, svgStrany, svgPlotr, vrstvy, retez, dxf, pdf, radkyNavodu, useckyOhybu, barvaDilu, BARVA, CARKY, dosad };
});
