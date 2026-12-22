/* ============================================================
   papir2d/vystup.js – archy papíru v mm s vrstvami a jejich výstup (bez DOM kromě tiskni()).

   arch  = {w, h, nazev, prvky: [prvek]}
   prvek = {v: vrstva, c: cesta, vypln?, barva?, sila?, carka?, tecky?}  čáry a plochy (tecky = kulaté konce čárek)
           {v: vrstva, t: 'text', x, y, text, vel, kotva?, uhel?, barva?, tucne?, uziv?, font?}   (uziv = text uživatele, nepřekládat)
           {v: vrstva, t: 'obr', x, y, w, h, data, uhel?, sx?, sy?}   obrázek (data URL), otočený o uhel° kolem bodu sx, sy
   cesta = [['M', x, y], ['L', x, y], ['C', x1, y1, x2, y2, x, y], ['Z']]
   vrstvy: rez (nůž), hora / udoli (přehyb od sebe / k sobě), tisk (co se jen vytiskne), pomoc (slabé vodicí čáry – v plotru vypnuté)
   Vzhled „tisk“ = různé čáry čitelné i černobíle, „plotr“ = plné čáry, vrstvy oddělené barvou a pojmenované.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const VRSTVY = ['tisk', 'pomoc', 'udoli', 'hora', 'rez'];
  const NAZVY = { rez: 'řez', hora: 'přehyb od sebe', udoli: 'přehyb k sobě', tisk: 'tisk', pomoc: 'pomocné čáry' };
  const STYL = {
    tisk: { rez: ['#000000', 0.3, ''], hora: ['#c0392b', 0.25, '4 1.2 0.8 1.2'], udoli: ['#1f5fbf', 0.25, '2.4 1.4'], tisk: ['#222222', 0.25, ''], pomoc: ['#b5b5b5', 0.15, ''] },
    plotr: { rez: ['#ff0000', 0.1, ''], hora: ['#0000ff', 0.1, ''], udoli: ['#00aa00', 0.1, ''], tisk: ['#000000', 0.2, ''], pomoc: ['#999999', 0.1, ''] },
  };
  const DXF = { rez: ['REZ', 1], hora: ['OHYB_HORA', 5], udoli: ['OHYB_UDOLI', 3], tisk: ['TISK', 7], pomoc: ['POMOCNE', 8] };
  const FORMATY = { A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148], Letter: [215.9, 279.4] };
  const n = x => String(Math.round(x * 1000) / 1000);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tr = s => (!uzel && typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef

  /* ---------- skládání cest ---------- */
  const lomena = (B, zavri) => B.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]).concat(zavri ? [['Z']] : []);
  const oblast = O => O.flatMap(r => lomena(r, true));
  const usecka = (x1, y1, x2, y2) => [['M', x1, y1], ['L', x2, y2]];
  const obdelnik = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  const K = 0.5522847498;
  const elipsa = (x, y, a, b) => [['M', x + a, y], ['C', x + a, y + b * K, x + a * K, y + b, x, y + b], ['C', x - a * K, y + b, x - a, y + b * K, x - a, y], ['C', x - a, y - b * K, x - a * K, y - b, x, y - b], ['C', x + a * K, y - b, x + a, y - b * K, x + a, y], ['Z']];
  const kruh = (x, y, r) => elipsa(x, y, r, r);
  const mapuj = (c, f) => c.map(s => { const v = [s[0]]; for (let i = 1; i < s.length; i += 2) v.push(...f(s[i], s[i + 1])); return v; });
  const posun = (c, dx, dy) => mapuj(c, (x, y) => [x + dx, y + dy]);
  const rez = (c, o) => Object.assign({ v: 'rez', c }, o), hora = c => ({ v: 'hora', c }), udoli = c => ({ v: 'udoli', c });
  const tisk = (c, o) => Object.assign({ v: 'tisk', c }, o), pomoc = (c, o) => Object.assign({ v: 'pomoc', c }, o);
  const text = (x, y, t, vel = 4, o) => Object.assign({ v: 'tisk', t: 'text', x, y, text: t, vel }, o);
  const obrazek = (x, y, w, h, data) => ({ v: 'tisk', t: 'obr', x, y, w, h, data });
  /** Posune a otočí (stupně, kolem počátku) hotové prvky. */
  function presun(prvky, dx, dy, uhel = 0) {
    const a = uhel * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), f = (x, y) => [x * co - y * si + dx, x * si + y * co + dy];
    return prvky.map(p => { if (p.c) return Object.assign({}, p, { c: mapuj(p.c, f) }); if (p.t === 'obr') { const X = p.uhel ? p.sx : p.x + p.w / 2, Y = p.uhel ? p.sy : p.y + p.h / 2, [sx, sy] = f(X, Y); return Object.assign({}, p, { x: p.x + sx - X, y: p.y + sy - Y, sx, sy, uhel: (p.uhel || 0) + uhel }); } const [x, y] = f(p.x, p.y); return Object.assign({}, p, { x, y }, p.t === 'text' ? { uhel: (p.uhel || 0) + uhel } : {}); });
  }
  /** Kontrolní měřítko 50 mm (na každý arch, kde záleží na velikosti). */
  const meritko = (x, y) => [tisk([['M', x, y - 1.5], ['L', x, y + 1.5], ['M', x, y], ['L', x + 50, y], ['M', x + 50, y - 1.5], ['L', x + 50, y + 1.5]], { sila: 0.2 }), text(x + 52, y + 1, 'kontrola: 50 mm (tisknout na 100 %)', 2.6, { barva: '#777777' })];
  const arch = (format, naSirku, nazev) => { const [a, b] = Array.isArray(format) ? format : FORMATY[format] || FORMATY.A4; return { w: naSirku ? Math.max(a, b) : Math.min(a, b), h: naSirku ? Math.min(a, b) : Math.max(a, b), nazev: nazev || '', prvky: [] }; };

  function lomeneBody(c, krok = 0.4) {   // cesta → lomené čáry [{b, z}]
    const V = []; let t = null, x = 0, y = 0;
    for (const s of c) {
      if (s[0] === 'M') { t = { b: [[s[1], s[2]]], z: false }; V.push(t); } else if (s[0] === 'L') t.b.push([s[1], s[2]]);
      else if (s[0] === 'C') { const d = Math.hypot(s[1] - x, s[2] - y) + Math.hypot(s[3] - s[1], s[4] - s[2]) + Math.hypot(s[5] - s[3], s[6] - s[4]), m = Math.max(3, Math.min(64, Math.ceil(d / krok / 3))); for (let i = 1; i <= m; i++) { const u = i / m, w = 1 - u; t.b.push([w * w * w * x + 3 * w * w * u * s[1] + 3 * w * u * u * s[3] + u * u * u * s[5], w * w * w * y + 3 * w * w * u * s[2] + 3 * w * u * u * s[4] + u * u * u * s[6]]); } } else if (s[0] === 'Z') { t.z = true; continue; }
      [x, y] = s.slice(-2);
    }
    return V.filter(q => q.b.length > 1);
  }

  /* ---------- SVG ---------- */
  function prvekSvg(p, S) {
    const s = S[p.v];
    if (p.t === 'obr') return `<image x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" preserveAspectRatio="none"${p.uhel ? ` transform="rotate(${n(p.uhel)} ${n(p.sx)} ${n(p.sy)})"` : ''} href="${esc(p.data)}"/>`;
    if (p.t === 'text') return `<text x="${n(p.x)}" y="${n(p.y)}" font-size="${n(p.vel)}" text-anchor="${p.kotva || 'start'}" fill="${p.barva || '#222222'}" stroke="none"${p.font ? ` font-family="${esc(p.font)}"` : ''}${p.tucne ? ' font-weight="700"' : ''}${p.uhel ? ` transform="rotate(${n(p.uhel)} ${n(p.x)} ${n(p.y)})"` : ''}>${esc(p.uziv ? p.text : tr(p.text))}</text>`;
    const d = p.c.map(q => q[0] + q.slice(1).map(n).join(' ')).join('');
    const carka = p.carka || s[2], bez = p.vypln && p.sila === 0;
    return `<path d="${d}" fill="${p.vypln || 'none'}"${p.vypln ? ' fill-rule="evenodd"' : ''}${p.kryti != null ? ` opacity="${p.kryti}"` : ''} stroke="${bez ? 'none' : p.barva || s[0]}" stroke-width="${n(p.sila != null ? p.sila : s[1])}"${carka ? ` stroke-dasharray="${carka}"` : ''} stroke-linejoin="round" stroke-linecap="${carka && !p.tecky ? 'butt' : 'round'}"/>`;
  }
  function vnitrekSvg(a, o = {}) {
    const S = STYL[o.vzhled === 'plotr' ? 'plotr' : 'tisk'], vyb = o.vrstvy || VRSTVY;
    return VRSTVY.filter(v => vyb.includes(v)).map(v => {
      const P = a.prvky.filter(p => p.v === v); if (!P.length) return '';
      return `<g id="${DXF[v][0]}" inkscape:groupmode="layer" inkscape:label="${DXF[v][0]}">${P.map(p => prvekSvg(p, S)).join('')}</g>`;
    }).join('');
  }
  const HLAVA = 'xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" font-family="Liberation Sans, Arial, sans-serif"';
  const svg = (a, o = {}) => `<svg ${HLAVA} width="${n(a.w)}mm" height="${n(a.h)}mm" viewBox="0 0 ${n(a.w)} ${n(a.h)}">${o.papir ? `<rect width="${n(a.w)}" height="${n(a.h)}" fill="${o.papir}"/>` : ''}${vnitrekSvg(a, o)}</svg>`;
  /** Všechny archy vedle sebe (náhled): {svg, w, h}. */
  function prehled(archy, o = {}) {
    const mez = 14, nad = 9, sl = Math.max(1, Math.min(archy.length, o.sloupcu || Math.ceil(Math.sqrt(archy.length * 1.6)))), W = Math.max(...archy.map(a => a.w)), H = Math.max(...archy.map(a => a.h)), r = Math.ceil(archy.length / sl);
    const w = sl * (W + mez) + mez, h = r * (H + mez + nad) + mez;
    return { w, h, svg: archy.map((a, i) => { const x = mez + (i % sl) * (W + mez), y = mez + nad + Math.floor(i / sl) * (H + mez + nad); return `<g transform="translate(${n(x)} ${n(y)})"><text class="nazev-archu" x="0" y="-3" font-size="6">${esc(i + 1 + '. ' + tr(a.nazev || 'arch'))}</text><rect class="papir" width="${n(a.w)}" height="${n(a.h)}" fill="#ffffff" stroke="#8888" stroke-width="0.4"/><svg width="${n(a.w)}" height="${n(a.h)}" viewBox="0 0 ${n(a.w)} ${n(a.h)}" overflow="hidden">${vnitrekSvg(a, o)}</svg></g>`; }).join('') };
  }

  /* ---------- DXF (R12, mm; archy vedle sebe) ---------- */
  function dxf(archy, o = {}) {
    const R = [], g = (k, h) => R.push(String(k), String(h)), vyb = (o.vrstvy || ['tisk', 'udoli', 'hora', 'rez']);
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, vyb.length);
    for (const v of vyb) { g(0, 'LAYER'); g(2, DXF[v][0]); g(70, 0); g(62, DXF[v][1]); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'ENTITIES');
    let X = 0;
    for (const a of archy) {
      for (const p of a.prvky) {
        if (!vyb.includes(p.v) || p.t === 'obr') continue;
        const L = DXF[p.v][0], f = (x, y) => [n(x + X), n(a.h - y)];
        if (p.t === 'text') { const [x, y] = f(p.x, p.y); g(0, 'TEXT'); g(8, L); g(10, x); g(20, y); g(30, 0); g(40, n(p.vel * 0.72)); g(1, (p.uziv ? p.text : tr(p.text)).replace(/[^\x20-\x7e]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'))); g(50, n(-(p.uhel || 0))); if (p.kotva && p.kotva !== 'start') { g(72, p.kotva === 'middle' ? 1 : 2); g(11, x); g(21, y); g(31, 0); } continue; }
        for (const q of lomeneBody(p.c)) { g(0, 'POLYLINE'); g(8, L); g(66, 1); g(70, q.z ? 1 : 0); g(10, 0); g(20, 0); g(30, 0); for (const b of q.b) { const [x, y] = f(b[0], b[1]); g(0, 'VERTEX'); g(8, L); g(10, x); g(20, y); g(30, 0); } g(0, 'SEQEND'); g(8, L); }
      }
      X += a.w + 20;
    }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return R.join('\r\n') + '\r\n';
  }

  /* ---------- PDF (jsPDF; pismo = base64 LiberationSans) ---------- */
  function pdf(jsPDF, archy, o = {}) {
    let doc = null; const S = STYL[o.vzhled === 'plotr' ? 'plotr' : 'tisk'], vyb = o.vrstvy || VRSTVY;
    for (const a of archy) {
      const f = [a.w, a.h], or = a.w > a.h ? 'l' : 'p';
      if (!doc) { doc = new jsPDF({ unit: 'mm', format: f, orientation: or, compress: true }); if (o.pismo) { doc.addFileToVFS('LiberationSans-Regular.ttf', o.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); } } else doc.addPage(f, or);
      for (const v of VRSTVY) {
        if (!vyb.includes(v)) continue;
        for (const p of a.prvky) {
          if (p.v !== v) continue;
          if (p.t === 'obr') { doc.addImage(p.data, /^data:image\/png/.test(p.data) ? 'PNG' : 'JPEG', ...(() => { if (!p.uhel) return [p.x, p.y, p.w, p.h]; const u = p.uhel * Math.PI / 180, dx = p.x - p.sx, dy = p.y + p.h - p.sy; return [p.sx + dx * Math.cos(u) - dy * Math.sin(u), p.sy + dx * Math.sin(u) + dy * Math.cos(u) - p.h, p.w, p.h, undefined, undefined, -p.uhel]; })()); continue; }
          if (p.t === 'text') { doc.setFontSize(p.vel * 72 / 25.4); doc.setTextColor(p.barva || '#222222'); let t = p.uziv ? p.text : tr(p.text); if (!o.pismo) t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (p.uhel) { const w = doc.getTextWidth(t), k = p.kotva === 'middle' ? 0.5 : p.kotva === 'end' ? 1 : 0, u = p.uhel * Math.PI / 180; doc.text(t, p.x - w * k * Math.cos(u), p.y - w * k * Math.sin(u), { angle: -p.uhel }); } else doc.text(t, p.x, p.y, { align: p.kotva === 'middle' ? 'center' : p.kotva === 'end' ? 'right' : 'left' }); continue; }
          const s = S[v], carka = p.carka || s[2], bez = p.vypln && p.sila === 0;
          doc.setLineWidth(p.sila != null ? p.sila || 0.01 : s[1]); doc.setDrawColor(p.barva || s[0]); doc.setLineDashPattern(carka ? carka.split(' ').map(Number) : [], 0); doc.setLineJoin('round'); doc.setLineCap(carka && !p.tecky ? 'butt' : 'round');
          if (p.kryti != null) { doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: p.kryti, 'stroke-opacity': p.kryti })); }
          doc.path(p.c.map(q => ({ op: { M: 'm', L: 'l', C: 'c', Z: 'h' }[q[0]], c: q.slice(1) })));
          if (p.vypln) { doc.setFillColor(p.vypln); if (bez) doc.fillEvenOdd(); else doc.fillStrokeEvenOdd(); } else doc.stroke();
          if (p.kryti != null) doc.restoreGraphicsState();
        }
      }
    }
    return doc;
  }

  /** Tisk přes skrytý rámec, stránky přesně v mm. */
  function tiskni(archy, nazev, o) {
    const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
    const a = archy[0];
    f.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(nazev)}</title><style>@page{size:${n(a.w)}mm ${n(a.h)}mm;margin:0}html,body{margin:0;padding:0;background:#fff}svg{display:block;page-break-after:always;break-after:page}svg:last-child{page-break-after:auto;break-after:auto}</style></head><body>${archy.map(x => svg(x, o)).join('')}</body></html>`;
    f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
    document.body.appendChild(f);
  }

  const API = { VRSTVY, NAZVY, STYL, FORMATY, arch, lomena, oblast, usecka, obdelnik, elipsa, kruh, mapuj, posun, presun, rez, hora, udoli, tisk, pomoc, text, obrazek, meritko, lomeneBody, svg, vnitrekSvg, prehled, dxf, pdf, tiskni };
  if (uzel) module.exports = API; else window.PAPIR = API;
})();
