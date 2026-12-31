/* ============================================================
   Erbovní dílna – vlastni.js (bez DOM)
   Vlastní figura ze souboru SVG. Soubor se nikdy nevkládá do stránky: čte se jako
   prostý text, vezmou se z něj jen tvary (path, rect, circle, ellipse, polygon, polyline,
   line, g, use) a jejich barvy a převedou se na čísla. Skripty, odkazy ven, obrázky,
   písma ani styly se nikam nedostanou.
     cti(text)                → { prvky: [{ c, eo, barva, cara }], barvy: [{ barva, podil }] }
     sestav(prvky, role, o)   → vrstvy [{ t, p, eo?, i? }] v rámci 200 × 200
     figura({ n, r, en, v })  → figura pro jadro.js (nebo null), id = otisk obsahu
   Role barvy: 'a' figura, 'b' doplňky, 'c' detaily (mají vlastní tinkturu), 'i' černá kresba, 'x' vynechat.
   ============================================================ */
(function (kam) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const V = kam.ERBY_TVARY || require('./tvary.js');
  const clip = () => kam.ClipperLib || (uzel ? require('../lib/clipper.min.js') : null);
  const MAX_TEXT = 26000, MAX_PRVKU = 600;
  const chyba = kod => { const e = new Error(kod); e.kod = kod; return e; };

  /* ================= SVG jako text → strom ================= */
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const ent = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (c, k) => k[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : +k.slice(1)) || 32) : ENT[k] || ' ');
  function strom(t) {
    // hlavička DOCTYPE stranou; nedokončená poznámka spolkne zbytek (jinak by se text procházel pořád dokola)
    const dt = t.search(/<!DOCTYPE/i); if (dt >= 0) { const r = /<!DOCTYPE[^>[]*(?:\[[\s\S]*?\]\s*)?>/iy; r.lastIndex = dt; if (r.test(t)) t = t.slice(r.lastIndex); }
    const re = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<(\/?)([A-Za-z_][\w:.-]*)([^<>"']*(?:(?:"[^"]*"|'[^']*')[^<>"']*)*)>/g;
    const kor = { z: '', a: {}, d: [] }, zas = [kor]; let m, pos = 0, n = 0;
    while ((m = re.exec(t))) {
      const v = zas[zas.length - 1]; if (v.z === 'style') v.text = (v.text || '') + t.slice(pos, m.index) + (m[1] || ''); pos = re.lastIndex;
      if (!m[3]) continue; const z = m[3].replace(/^.*:/, '');
      if (m[2]) { for (let i = zas.length - 1; i > 0; i--) if (zas[i].z === z) { zas.length = i; break; } continue; }
      if (++n > 20000) throw chyba('slozity');
      const a = {}; let q; const ra = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; while ((q = ra.exec(m[4]))) a[q[1].replace(/^xlink:/, '')] = ent(q[2] != null ? q[2] : q[3]);
      const e = { z, a, d: [] }; v.d.push(e); if (!/\/\s*$/.test(m[4])) { if (zas.length > 200) throw chyba('slozity'); zas.push(e); }
    }
    return kor;
  }

  /* ================= čísla, cesty, matice ================= */
  const CISLO = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g, cisla = s => (String(s || '').match(CISLO) || []).map(Number);
  const cis = (s, z) => { const v = parseFloat(s); return Number.isFinite(v) ? v : z; };
  const nas = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
  function matice(s) {
    let m = [1, 0, 0, 1, 0, 0]; const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g; let q;
    while ((q = re.exec(s || ''))) {
      const c = cisla(q[2]), r = (c[0] || 0) * Math.PI / 180;
      if (q[1] === 'matrix' && c.length === 6) m = nas(m, c); else if (q[1] === 'translate') m = nas(m, [1, 0, 0, 1, c[0] || 0, c[1] || 0]); else if (q[1] === 'scale' && c.length) m = nas(m, [c[0], 0, 0, c.length > 1 ? c[1] : c[0], 0, 0]);
      else if (q[1] === 'rotate') { const [, x, y] = [0, c[1] || 0, c[2] || 0]; m = nas(nas(nas(m, [1, 0, 0, 1, x, y]), [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -x, -y]); }
      else if (q[1] === 'skewX') m = nas(m, [1, 0, Math.tan(r), 1, 0, 0]); else if (q[1] === 'skewY') m = nas(m, [1, Math.tan(r), 0, 1, 0, 0]);
    }
    return m;
  }
  /** Eliptický oblouk → kubické křivky (podle přílohy B.2.4 normy SVG). */
  function oblouk(x1, y1, rx, ry, uhel, velky, smer, x2, y2) {
    rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry) return [['L', x2, y2]]; if (x1 === x2 && y1 === y2) return [];
    const f = uhel * Math.PI / 180, c = Math.cos(f), s = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = c * dx + s * dy, yp = -s * dx + c * dy;
    const l = xp * xp / (rx * rx) + yp * yp / (ry * ry); if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const j = rx * rx * yp * yp + ry * ry * xp * xp, k = (velky === smer ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - j) / j)), cxp = k * rx * yp / ry, cyp = -k * ry * xp / rx, cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
    const a1 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx); let d = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - a1; if (smer && d < 0) d += 2 * Math.PI; if (!smer && d > 0) d -= 2 * Math.PI;
    const n = Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-9) || 1, h = d / n, t = 4 / 3 * Math.tan(h / 4), v = [], b = (px, py) => [c * rx * px - s * ry * py + cx, s * rx * px + c * ry * py + cy];
    for (let i = 0; i < n; i++) { const p = a1 + i * h, q = p + h; v.push(['C', ...b(Math.cos(p) - t * Math.sin(p), Math.sin(p) + t * Math.cos(p)), ...b(Math.cos(q) + t * Math.sin(q), Math.sin(q) - t * Math.cos(q)), ...(i === n - 1 ? [x2, y2] : b(Math.cos(q), Math.sin(q)))]); }
    return v;
  }
  /** Atribut d → cesta z příkazů M L C Z. Při nesmyslu skončí u posledního dobrého příkazu (jako prohlížeč). */
  function draha(d) {
    const c = []; let i = 0, x = 0, y = 0, sx = 0, sy = 0, lx = 0, ly = 0, pre = '', p = ''; d = String(d || ''); const re = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
    const mezera = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
    const cislo = () => { mezera(); re.lastIndex = i; const m = re.exec(d); if (!m) throw 0; i = re.lastIndex; return +m[0]; }, vlajka = () => { mezera(); const z = d[i++]; if (z !== '0' && z !== '1') throw 0; return +z; };
    try {
      for (;;) {
        mezera(); if (i >= d.length) break;
        if (/[a-z]/i.test(d[i])) { p = d[i++]; if (!/[MLHVCSQTAZ]/i.test(p)) break; } else if (!p || /z/i.test(p)) break; else if (p === 'M') p = 'L'; else if (p === 'm') p = 'l';
        const R = p === p.toLowerCase(), U = p.toUpperCase(), b = () => { const q = cislo(), w = cislo(); return [q + (R ? x : 0), w + (R ? y : 0)]; };
        if (!c.length && U !== 'M') break;
        if (U === 'Z') { c.push(['Z']); x = sx; y = sy; pre = 'Z'; continue; }
        if (pre === 'Z' && U !== 'M') c.push(['M', x, y]);
        if (U === 'M') { [x, y] = b(); sx = x; sy = y; c.push(['M', x, y]); } else if (U === 'L') { [x, y] = b(); c.push(['L', x, y]); }
        else if (U === 'H') { x = cislo() + (R ? x : 0); c.push(['L', x, y]); } else if (U === 'V') { y = cislo() + (R ? y : 0); c.push(['L', x, y]); }
        else if (U === 'C') { const a = b(), q = b(), e = b(); c.push(['C', ...a, ...q, ...e]); [lx, ly] = q; [x, y] = e; }
        else if (U === 'S') { const a = pre === 'C' || pre === 'S' ? [2 * x - lx, 2 * y - ly] : [x, y], q = b(), e = b(); c.push(['C', ...a, ...q, ...e]); [lx, ly] = q; [x, y] = e; }
        else if (U === 'A') { const rx = cislo(), ry = cislo(), u = cislo(), f = vlajka(), s = vlajka(), e = b(); c.push(...oblouk(x, y, rx, ry, u, f, s, ...e)); [x, y] = e; }
        else { const q = U === 'Q' ? b() : pre === 'Q' || pre === 'T' ? [2 * x - lx, 2 * y - ly] : [x, y], e = b(); c.push(['C', x + (q[0] - x) * 2 / 3, y + (q[1] - y) * 2 / 3, e[0] + (q[0] - e[0]) * 2 / 3, e[1] + (q[1] - e[1]) * 2 / 3, ...e]); [lx, ly] = q; [x, y] = e; }
        pre = U;
      }
    } catch (z) { if (z !== 0) throw z; }
    return c;
  }
  function tvar(e) {
    const a = e.a, n = (k, z) => cis(a[k], z || 0);
    switch (e.z) {
      case 'path': return draha(a.d);
      case 'rect': { const x = n('x'), y = n('y'), w = n('width'), h = n('height'); let rx = cis(a.rx, NaN), ry = cis(a.ry, NaN); if (!(w > 0 && h > 0)) return []; if (Number.isNaN(rx)) rx = Number.isNaN(ry) ? 0 : ry; if (Number.isNaN(ry)) ry = rx; rx = Math.min(Math.max(0, rx), w / 2); ry = Math.min(Math.max(0, ry), h / 2); return rx && ry ? draha(`M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`) : V.M([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); }
      case 'circle': return n('r') > 0 ? V.K(n('cx'), n('cy'), n('r')) : [];
      case 'ellipse': return n('rx') > 0 && n('ry') > 0 ? V.K(n('cx'), n('cy'), n('rx'), n('ry')) : [];
      case 'line': return V.L([[n('x1'), n('y1')], [n('x2'), n('y2')]]);
      case 'polygon': case 'polyline': { const c = cisla(a.points), b = []; for (let i = 0; i + 1 < c.length; i += 2) b.push([c[i], c[i + 1]]); return b.length < 2 ? [] : e.z === 'polygon' ? V.M(b) : V.L(b); }
    }
    return [];
  }

  /* ================= barvy a styly ================= */
  const JMENA = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', gold: '#ffd700', silver: '#c0c0c0', gray: '#808080', grey: '#808080', purple: '#800080', orange: '#ffa500', brown: '#a52a2a', navy: '#000080', maroon: '#800000', lime: '#00ff00', darkred: '#8b0000', darkgreen: '#006400', darkblue: '#00008b', currentcolor: '#000000' };
  function barva(s) {
    s = String(s || '').trim().toLowerCase(); if (!s || s === 'none' || s === 'transparent') return null; if (Object.prototype.hasOwnProperty.call(JMENA, s)) return JMENA[s];
    let m = /^#([\da-f]{3,4})$/.exec(s); if (m) return '#' + [...m[1].slice(0, 3)].map(z => z + z).join(''); m = /^#([\da-f]{6})/.exec(s); if (m) return '#' + m[1];
    m = /^rgba?\(([^)]*)\)$/.exec(s); if (m) { const c = m[1].split(/[\s,/]+/).filter(Boolean); if (c.length > 3 && parseFloat(c[3]) === 0) return null; return '#' + c.slice(0, 3).map(q => Math.max(0, Math.min(255, Math.round(parseFloat(q) * (q.endsWith('%') ? 2.55 : 1)) || 0)).toString(16).padStart(2, '0')).join(''); }
    return '#808080';                                     // přechod, vzorek nebo neznámý zápis
  }
  const vlastnosti = s => { const v = {}; for (const q of String(s || '').split(';')) { const i = q.indexOf(':'); if (i > 0) v[q.slice(0, i).trim().toLowerCase()] = q.slice(i + 1).replace(/!important/i, '').trim(); } return v; };
  const TVARY = ['path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline'], KRESLI = ['svg', 'g', 'a', 'switch', 'use', ...TVARY], ZDED = ['fill', 'stroke', 'stroke-width', 'fill-rule', 'visibility'];
  function cti(text) {
    text = String(text || ''); if (text.length > 3e6) throw chyba('velky'); if (!/<(\w+:)?svg[\s>]/i.test(text)) throw chyba('neni');
    const kor = strom(text), id = Object.create(null), pravidla = [], prvky = []; let kroku = 0;
    (function sber(e) { if (e.a.id) id[e.a.id] = e; if (e.z === 'style') for (const m of String(e.text || '').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const v of m[1].split(',')) pravidla.push([v.trim().split(/[\s>+~]+/).pop(), vlastnosti(m[2])]); e.d.forEach(sber); })(kor);
    const plati = (v, e) => { if (v === e.z || v[0] === '#' && v.slice(1) === e.a.id) return true; if (!e.a.class || !/^\w*(\.[\w-]+)+$/.test(v)) return false; const [z, ...t] = v.split('.'), mam = e.a.class.split(/\s+/); return (!z || z === e.z) && t.every(q => mam.includes(q)); };
    (function jdi(e, m, st, hl, use) {
      if (!e.z) { e.d.forEach(d => jdi(d, m, st, hl, use)); return; } if (!KRESLI.includes(e.z) && !(use && e.z === 'symbol')) return; if (++kroku > 40000 || hl > 60) throw chyba('slozity');
      const s = {}; for (const k of [...ZDED, 'display', 'opacity', 'fill-opacity']) if (e.a[k] != null) s[k] = e.a[k]; for (const [v, p] of pravidla) if (plati(v, e)) Object.assign(s, p); Object.assign(s, vlastnosti(e.a.style));
      if (s.display === 'none' || cis(s.opacity, 1) < 0.05) return; const z = Object.assign({}, st); for (const k of ZDED) if (s[k] != null && s[k] !== 'inherit') z[k] = s[k]; const po = cisla(e.a['transform-origin'] || s['transform-origin']), [ox, oy] = po.length > 1 ? po : [0, 0], mm = nas(nas(nas(m, [1, 0, 0, 1, ox, oy]), matice(s.transform || e.a.transform)), [1, 0, 0, 1, -ox, -oy]);
      if (e.z === 'use') { const c = id[String(e.a.href || '').replace(/^#/, '')]; if (c && String(e.a.href)[0] === '#') jdi(c, nas(mm, [1, 0, 0, 1, cis(e.a.x, 0), cis(e.a.y, 0)]), z, hl + 12, true); return; }
      if (TVARY.includes(e.z)) {
        if (z.visibility === 'hidden') return; const c = V.promen(tvar(e), mm); if (c.length < 2 || !c.every(p => p.slice(1).every(q => Number.isFinite(q) && Math.abs(q) < 1e7))) return;
        const vy = cis(s['fill-opacity'], 1) < 0.05 || e.z === 'line' ? null : barva(z.fill == null ? 'black' : z.fill), w = cis(z['stroke-width'], 1) * Math.sqrt(Math.abs(mm[0] * mm[3] - mm[1] * mm[2])), ca = w > 0 ? barva(z.stroke) : null;
        if (vy) prvky.push({ c, eo: z['fill-rule'] === 'evenodd', barva: vy }); else if (ca) prvky.push({ c, eo: false, barva: ca, cara: w });
        if (prvky.length > MAX_PRVKU) throw chyba('slozity'); return;
      }
      e.d.forEach(d => jdi(d, mm, z, hl + 1, false));
    })(kor, [1, 0, 0, 1, 0, 0], {}, 0, false);
    if (!prvky.length) throw chyba('prazdny');
    // podklad přes celý obrázek (bílý obdélník z kreslicího programu) nabídnout k vynechání
    const cely = V.obal(prvky.map(p => p.c)), pl = {}; for (const p of prvky) { const s = plochaP(p); pl[p.barva] = (pl[p.barva] || 0) + s; } const cel = Object.values(pl).reduce((a, x) => a + x, 0) || 1, prv = prvky[0], po = V.obal([prv.c]);
    const podklad = prvky.length > 1 && !prv.cara && prv.c.length <= 9 && po.w >= cely.w * 0.98 && po.h >= cely.h * 0.98 && plochaP(prv) > cely.w * cely.h * 0.97; if (podklad) prv.podklad = true;
    return { prvky, podklad, barvy: Object.entries(pl).map(([b, s]) => ({ barva: b, podil: s / cel })).sort((a, b) => b.podil - a.podil) };
  }
  function plochaP(p) { if (p.cara) return V.lomena(p.c, 3).reduce((s, l) => s + l.b.reduce((a, q, i) => a + (i ? Math.hypot(q[0] - l.b[i - 1][0], q[1] - l.b[i - 1][1]) : 0), 0), 0) * p.cara; return Math.abs(V.lomena(p.c, 4).reduce((s, l) => s + l.b.reduce((a, q, i) => { const n = l.b[(i + 1) % l.b.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) / 2, 0)); }
  const jas = b => { const n = parseInt(b.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255)) / 255; };
  /** Návrh rolí: největší barva je figura, tmavé menší plochy kresba, další dvě barvy doplňky a detaily. */
  function navrh(v) {
    const b = v.barvy.map(q => q.barva), r = {}; const vic = v.barvy.length > 1; let volne = ['a', 'b', 'c'];
    for (const q of v.barvy) r[q.barva] = vic && jas(q.barva) < 0.22 && q.podil < 0.45 && b.some(x => jas(x) >= 0.22) ? 'i' : volne.shift() || 'x'; if (!Object.values(r).includes('a')) r[b[0]] = 'a'; return r;
  }

  /* ================= vrstvy figury ================= */
  function sestav(prvky, role, o) {
    o = o || {}; const v = [], vz = prvky.filter(p => !(p.podklad && !o.sPodkladem) && 'abci'.includes(role[p.barva] || 'x')); if (!vz.some(p => role[p.barva] !== 'i')) throw chyba('prazdny');
    const cesty = p => p.cara ? V.tah(p.c, p.cara, true) : [zavri(p.c)], pl = vz.map(p => ({ t: role[p.barva], eo: p.eo, p: cesty(p) })), b = V.obal(pl.flatMap(q => q.p)); if (!(b.w > 0 && b.h > 0)) throw chyba('prazdny');
    const k = 200 / Math.max(b.w, b.h), z = o.zrc ? -1 : 1, m = [k * z, 0, 0, k, 100 - z * (b.x0 + b.x1) / 2 * k, 100 - (b.y0 + b.y1) / 2 * k];
    for (const q of pl) { const p = q.p.map(c => V.promen(c, m)).filter(c => { const s = V.obal([c]); return Math.max(s.w, s.h) > 0.7; }); if (!p.length) continue; if (q.t === 'i' && v.length) { (v[v.length - 1].i = v[v.length - 1].i || []).push(...p); continue; } if (q.t === 'i') { v.push({ t: 'a', p }); continue; } v.push({ t: q.t, p, eo: q.eo ? 1 : 0 }); }
    if (!v.length) throw chyba('prazdny');
    let text = zapis(v); for (let d = 0.25; delka(text) > MAX_TEXT && d < 3; d *= 1.5) text = zapis(v.map(q => ({ t: q.t, eo: q.eo, p: q.p.map(c => zjednodus(c, d)).filter(c => c.length), i: q.i && q.i.map(c => zjednodus(c, d)).filter(c => c.length) })).filter(q => q.p.length));
    if (delka(text) > MAX_TEXT) throw chyba('slozity'); return text;
  }
  const zavri = c => { const v = []; c.forEach((p, i) => { if (p[0] === 'M' && i && v[v.length - 1][0] !== 'Z') v.push(['Z']); v.push(p); }); if (v[v.length - 1][0] !== 'Z') v.push(['Z']); return v; };
  const z1 = n => Math.round(n * 10) / 10, kratce = c => c.map(p => p[0] + p.slice(1).map(z1).join(' ')).join('');
  const zapis = v => v.map(q => { const r = { t: q.t, p: q.p.map(kratce).join('') }; if (q.eo) r.eo = 1; if (q.i && q.i.length) r.i = q.i.map(kratce).join(''); return r; }), delka = v => v.reduce((s, q) => s + q.p.length + (q.i ? q.i.length : 0), 0);
  function zjednodus(c, d) { const CL = clip(), v = []; for (const l of V.lomena(c, 5)) { const p = CL.Clipper.CleanPolygon(l.b.map(q => ({ X: Math.round(q[0] * 100), Y: Math.round(q[1] * 100) })), d * 100); if (p.length > 2) v.push(...V.M(p.map(q => [q.X / 100, q.Y / 100]))); } return v; }

  /* ================= definice → figura ================= */
  const slovo = s => typeof s === 'string' ? s.replace(/[^\p{L}\p{M} -]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  const otisk = s => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b, 33) ^ s.charCodeAt(i); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  function figura(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.v) || !Array.isArray(d.n)) return null;
    const n = Array.from({ length: 5 }, (_, i) => slovo(d.n[i])); if (!n[0]) return null; for (let i = 1; i < 5; i++) if (!n[i]) n[i] = n[0];
    const en = [slovo((d.en || [])[0]) || 'charge']; en.push(slovo((d.en || [])[1]) || en[0] + 's'); const v = []; let del = 0;
    for (const q of d.v.slice(0, MAX_PRVKU)) {
      if (!q || !['a', 'b', 'c'].includes(q.t) || typeof q.p !== 'string') continue; if ((del += q.p.length + String(q.i || '').length) > MAX_TEXT * 1.1) return null;
      const c = x => { const w = draha(x); return w.length > 1 && w.every(p => p.slice(1).every(k => Math.abs(k) < 2000)) ? w : null; }, p = c(q.p); if (!p) continue; const r = { t: q.t, p: kratce(p) }; if (q.eo) r.eo = 1; const i = typeof q.i === 'string' && q.i ? c(q.i) : null; if (i) r.i = kratce(i); v.push(r);
    }
    if (!v.length) return null; const o = V.obal(v.map(q => draha(q.p))); if (!(o.w > 1 && o.h > 1) || o.w / o.h > 12 || o.h / o.w > 12) return null;
    const def = { n, r: ['mz', 'mn', 'f', 'n'].includes(d.r) ? d.r : 'mn', en, v }, casti = {}; if (v.some(q => q.t === 'b')) casti.b = { co: 'doplňky' }; if (v.some(q => q.t === 'c')) casti.c = { co: 'detaily' };
    const vr = v.map(q => { const w = { t: q.t, p: [draha(q.p)] }; if (q.eo) w.eo = 1; if (q.i) w.i = [draha(q.i)]; return w; });
    return { id: 'v_' + otisk(JSON.stringify(def)), sk: 'vlastni', r: def.r, n, en, casti, kresba: () => vr, def };
  }

  const X = { cti, navrh, sestav, figura, slovo, draha, oblouk, matice, barva, MAX_TEXT };
  if (uzel) module.exports = X;
  kam.ERBY_VLASTNI = X;
})(typeof globalThis !== 'undefined' ? globalThis : this);
