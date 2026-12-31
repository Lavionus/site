/* ============================================================
   Erbovní dílna – kresba.js (bez DOM)
   Scéna z jadro.js → text SVG ve čtyřech stylech:
     plochy  barevný s černou obrysovou čárou
     rytina  černobílý, tinktury šrafováním podle Petra Sancty
     pecet   otisk ve vosku (reliéf filtrem) s opisem po obvodu
     prapor  náplň štítu přes celý list praporu na žerdi (volby.prapor = tvar listu)
   Aliance (erb.druhy) se kreslí jako dva štíty vedle sebe: bez přileb k sobě
   přikloněné, s přilbami rovně a pravá přilba hledí ke druhé.
   Dva pomocné výstupy: razitko() = jen plné černé plochy v mm pro Razítka,
   podkladPeceti() = čtvercový černobílý podklad pro pečeť v Pergamenu.
   Písmo hesla a opisu se předává jako objekt opentype.js (volby.pismo);
   když ještě není načtené, text se vynechá a stránka kreslí znovu.
   ============================================================ */
(function (kam) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const V = kam.ERBY_TVARY || require('./tvary.js'), OZ = kam.ERBY_OZDOBY || require('./ozdoby.js'), J = kam.ERBY || require('./jadro.js');
  const FIG = J.FIG, z1 = n => Math.round(n * 10) / 10;
  const dd = c => c.map(p => p[0] + p.slice(1).map(z1).join(' ')).join('');
  const esc = s => String(s).replace(/[&<>"]/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[z]);

  const PALETY = {
    syte: { nazev: 'Syté', zlata: '#f4c22b', stribrna: '#f4f5f6', cervena: '#cc1f2d', modra: '#1f56a8', zelena: '#1f8a45', cerna: '#1d1d20', purpurova: '#7b2d79', cara: '#141416', o: '#b7c0c9', lic: '#f7edd4', rub: '#d9c496' },
    tlumene: { nazev: 'Tlumené', zlata: '#d9a83c', stribrna: '#efe9dc', cervena: '#a4342c', modra: '#33567f', zelena: '#4b7146', cerna: '#2b2723', purpurova: '#6e4464', cara: '#2a211a', o: '#a9a69c', lic: '#efe2c1', rub: '#c7ad7c' },
  };
  const VOSKY = { cerveny: { nazev: 'Červený', b: '#a51d22' }, zeleny: { nazev: 'Zelený', b: '#2c5a36' }, cerny: { nazev: 'Černý', b: '#3a3532' }, prirodni: { nazev: 'Přírodní', b: '#c08a3e' } };
  const STYLY = { plochy: { nazev: 'Plochý' }, rytina: { nazev: 'Rytina' }, pecet: { nazev: 'Pečeť' }, prapor: { nazev: 'Prapor' } };
  /* list praporu: žerď je vlevo pro diváka, tam hledí figury; korouhev visí na příčném ráhnu */
  const obd = (w, h) => [[[0, 0], [w, 0], [w, h], [0, h]]];
  const PRAPORY = { prapor: { nazev: 'List 3 : 2', r: obd(600, 400) }, praporec: { nazev: 'Čtvercový praporec', r: obd(400, 400) }, korouhev: { nazev: 'Svislá korouhev', r: [[[0, 0], [400, 0], [400, 700], [333, 610], [267, 700], [200, 610], [133, 700], [67, 610], [0, 700]]], nap: 600 } };

  /* ---------- vzorky ---------- */
  const OCASEK = 'M10 2C11.6 4 12 5.4 11.4 7.2C12.4 6.2 13.8 6 14.8 6.8C13.6 7.4 12.8 8.4 12.4 9.6C13 13 14.4 16.4 17 19.6C14.8 19.4 13.6 19 12.8 18.2C12.4 19.8 11.4 21.4 10 23C8.6 21.4 7.6 19.8 7.2 18.2C6.4 19 5.2 19.4 3 19.6C5.6 16.4 7 13 7.6 9.6C7.2 8.4 6.4 7.4 5.2 6.8C6.2 6 7.6 6.2 8.6 7.2C8 5.4 8.4 4 10 2Z';
  const ZVONEK = (x, y) => `M${x} ${y + 24}C${x + 5} ${y + 21} ${x + 7} ${y + 17} ${x + 7} ${y + 11}C${x + 7} ${y + 5} ${x + 10} ${y + 2} ${x + 15} ${y}C${x + 20} ${y + 2} ${x + 23} ${y + 5} ${x + 23} ${y + 11}C${x + 23} ${y + 17} ${x + 25} ${y + 21} ${x + 30} ${y + 24}Z`;
  function vzorky(id, pal, rytina) {
    const c = rytina ? '#111' : pal.cara, vz = (n, w, h, t, tr) => `<pattern id="${id}${n}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${tr ? ` patternTransform="${tr}"` : ''}>${t}</pattern>`, bila = '#fff';
    const sh = 3.8, car = (n, tr) => vz(n, sh, sh, `<rect width="${sh}" height="${sh}" fill="${bila}"/><path d="M0 ${sh / 2}H${sh}" stroke="#111" stroke-width=".85"/>`, tr);
    let v = vz('hermelin', 40, 56, `<rect width="40" height="56" fill="${rytina ? bila : pal.stribrna}"/><path d="${OCASEK}" fill="${rytina ? '#111' : pal.cerna}"/><path d="${OCASEK}" fill="${rytina ? '#111' : pal.cerna}" transform="translate(20 28)"/>`, 'scale(1.2)');
    const zv = [ZVONEK(0, 0), ZVONEK(-15, 24), ZVONEK(15, 24)];
    v += vz('popelcina', 30, 48, `<rect width="30" height="48" fill="${rytina ? bila : pal.stribrna}"/><path d="${zv.join('')}" fill="${rytina ? `url(#${id}modra)` : pal.modra}" stroke="${c}" stroke-width=".7"/>`, 'scale(1.45)');
    if (rytina) v += car('modra', '') + car('cervena', 'rotate(90)') + car('zelena', 'rotate(45)') + car('purpurova', 'rotate(-45)') + vz('cerna', 2.9, 2.9, `<rect width="2.9" height="2.9" fill="${bila}"/><path d="M0 1.45H2.9M1.45 0V2.9" stroke="#111" stroke-width="1"/>`) + vz('zlata', 7, 7, `<rect width="7" height="7" fill="${bila}"/><circle cx="1.75" cy="1.75" r=".8" fill="#111"/><circle cx="5.25" cy="5.25" r=".8" fill="#111"/>`);
    return v;
  }

  /* ---------- text po křivce (písmo opentype.js) ---------- */
  function glyfy(pismo, text, vel) { const v = []; let x = 0; for (const g of pismo.stringToGlyphs(text)) { const w = g.advanceWidth / pismo.unitsPerEm * vel; v.push({ g, x, w }); x += w; } return { v, w: x }; }
  const cestaGlyfu = (g, vel) => { const c = []; let x = 0, y = 0; for (const p of g.getPath(0, 0, vel).commands) { if (p.type === 'Q') { c.push(['C', x + (p.x1 - x) * 2 / 3, y + (p.y1 - y) * 2 / 3, p.x + (p.x1 - p.x) * 2 / 3, p.y + (p.y1 - p.y) * 2 / 3, p.x, p.y]); } else if (p.type === 'C') c.push(['C', p.x1, p.y1, p.x2, p.y2, p.x, p.y]); else if (p.type === 'Z') { c.push(['Z']); continue; } else c.push([p.type, p.x, p.y]); x = p.x; y = p.y; } return c; };
  /** Heslo na stuhu: osa(t) dává střed pásu; vrací cesty. */
  function naStuhu(pismo, text, osa, sirka, vyska) {
    let vel = vyska; let g = glyfy(pismo, text, vel); const max = sirka * 0.92; if (g.w > max) { vel *= max / g.w; g = glyfy(pismo, text, vel); }
    const N = 80, b = Array.from({ length: N + 1 }, (_, i) => osa(i / N)), d = [0]; for (let i = 1; i <= N; i++) d.push(d[i - 1] + Math.hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]));
    const na = s => { let i = 1; while (i < N && d[i] < s) i++; const t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); return { x: b[i - 1][0] + (b[i][0] - b[i - 1][0]) * t, y: b[i - 1][1] + (b[i][1] - b[i - 1][1]) * t, u: Math.atan2(b[i][1] - b[i - 1][1], b[i][0] - b[i - 1][0]) / V.RAD }; };
    const zac = (d[N] - g.w) / 2; return g.v.map(q => { const p = na(zac + q.x + q.w / 2), r = V.RAD * p.u; const c = cestaGlyfu(q.g, vel), k = vel * 0.33; return V.promen(c, V.matice({ x: p.x - Math.cos(r) * q.w / 2 - Math.sin(r) * k, y: p.y - Math.sin(r) * q.w / 2 + Math.cos(r) * k, uhel: p.u })); }).filter(c => c.length);
  }
  /** Opis po kruhu: začíná a končí u horního křížku. */
  function naKruh(pismo, text, r, vel) {
    let g = glyfy(pismo, text, vel); const obvod = 2 * Math.PI * r * 0.93; let mez = 0; if (g.w > obvod) { vel *= obvod / g.w; g = glyfy(pismo, text, vel); } else mez = Math.min(vel * 0.5, (obvod - g.w) / Math.max(1, g.v.length));
    const cel = g.w + mez * (g.v.length - 1); let s = -cel / 2;
    // krátký opis stojí dole čitelně nahoru? – zůstává nahoře, soustředěný kolem vrcholu; dlouhý obíhá celý
    return g.v.map(q => { const u = (s + q.w / 2) / r / V.RAD; s += q.w + mez; const a = u * V.RAD; return V.promen(cestaGlyfu(q.g, vel), V.matice({ x: Math.sin(a) * r - Math.cos(a) * q.w / 2, y: -Math.cos(a) * r - Math.sin(a) * q.w / 2, uhel: u })); }).filter(c => c.length);
  }

  /* ---------- figury a ozdoby jako SVG ---------- */
  let CIT = 0;
  function ctx(e, volby) { const pal = PALETY[volby.paleta] || PALETY.syte, ryt = volby.styl === 'rytina', id = volby.id || 'e' + (++CIT) + '-'; const barva = t => ryt ? (t === 'stribrna' || t === 'o' || t === 'lic' || t === 'rub' ? '#fff' : t === 'i' ? '#111' : `url(#${id}${t})`) : t === 'hermelin' || t === 'popelcina' ? `url(#${id}${t})` : t === 'i' ? pal.cara : pal[t] || '#888'; return { pal, ryt, id, barva, cara: ryt ? '#111' : pal.cara, defs: [], n: 0 }; }
  /** Vrstvy (figura, přilba…) po matici m; tin: a/b/c → tinktura. w = síla čáry. */
  function vrstvy(K, vr, m, tin, w) {
    let s = '';
    for (const q of vr) {
      const p = q.p.map(c => dd(V.promen(c, m))), t = tin[q.t] || q.t, f = K.barva(t), cerna = !K.ryt && t === 'cerna', cc = cerna ? '#8d8d95' : K.cara;
      if (!q.bez) s += `<path d="${p.join('')}" fill="none" stroke="${K.cara}" stroke-width="${z1(w * 2 * 10) / 10}" stroke-linejoin="round"/>`;
      if (q.eo) s += `<path d="${p.join('')}" fill="${f}" fill-rule="evenodd"/>`; else s += `<path d="${p.join('')}" fill="${f}"/>`;
      const c = (q.c || []).flatMap(x => V.tah(V.promen(x, m), w * 1.35)).map(dd).join('') + (q.i || []).map(x => dd(V.promen(x, m))).join('');
      if (c) s += `<path d="${c}" fill="${cc}"/>`;
    }
    return s;
  }
  const orez = (K, d, eo) => { const i = K.id + 'o' + (++K.n); K.defs.push(`<clipPath id="${i}"><path d="${d}"${eo ? ' clip-rule="evenodd"' : ''}/></clipPath>`); return i; };
  function figura(K, f, w) {
    const vr = FIG[f.id].kresba(); let s = vrstvy(K, vr, f.m, f.tin, w);
    if (f.rost != null) {                       // rostoucí figura: spodek uříznutý čarou
      const b = (x, y) => V.naBod(f.m, x, y), p = [b(-900, -900), b(900, -900), b(900, f.rost), b(-900, f.rost)], i = orez(K, V.text(V.M(p))), tv = orez(K, vr.flatMap(q => q.p).map(c => dd(V.promen(c, f.m))).join(''));
      s = `<g clip-path="url(#${i})">${s}</g><path clip-path="url(#${tv})" d="${V.text(V.L([p[3], p[2]]))}" fill="none" stroke="${K.cara}" stroke-width="${z1(w * 2)}"/>`;
    }
    if (f.r) s = `<g clip-path="url(#${orez(K, J.cesta(f.r), true)})">${s}</g>`;
    return s;
  }
  const sila = f => Math.max(0.55, Math.min(2.1, f.vel / 150));

  /** Štít s obsahem (bez přilby). */
  function stit(K, e, kliky, pre, oblast) {
    const s = J.scena(e, oblast); let v = '', posl = null;
    const kde = k => kliky ? ` data-kde="${(pre || '') + k}"` : '';
    for (const o of s.ops) {
      if (o.o === 'p') { if (posl) { v += '</g>'; posl = null; } if (o.r.length) v += `<path${kde(o.kde)} d="${J.cesta(o.r)}" fill="${K.barva(o.t)}" fill-rule="evenodd" stroke="${K.cara}" stroke-width="${o.silny ? 5 : 1.8}" stroke-linejoin="round"/>`; }
      else { if (posl !== o.kde) { if (posl) v += '</g>'; v += `<g${kde(o.kde)}>`; posl = o.kde; } v += figura(K, o, o.drobne ? 0.6 : sila(o)); }
    }
    if (posl) v += '</g>';
    return { v: `${v}<path d="${oblast ? J.cesta(oblast) : OZ.STITY[e.stit].d}" fill="none" stroke="${K.cara}" stroke-width="5" stroke-linejoin="round" pointer-events="none"/>`, s };
  }
  /** Horní hrana štítu uprostřed (kam dosedá přilba) a jeho spodek. */
  function vrchol(id) { const S = J.stitOblast(id), o = J.obal(S); let y = o.y0; while (y < o.y1 && !J.uvnitr(S, 200.5, y + 0.5)) y += 1; return { y, dole: o.y1 }; }

  /** Jeden erb: přikryvadla (pod), štít, přilba s klenotem (nahore) a obdélník b. pre = 'druhy.' u druhého štítu, zdvih = o kolik výš stojí přilba nad korunou, kStredu = přilba a figura v klenotu hledí na druhou stranu. */
  function jeden(K, e, volby, pre, zdvih, kStredu) {
    const st = stit(K, e, volby.kliky, pre), vr = vrchol(e.stit), kde = k => volby.kliky ? ` data-kde="${(pre || '') + k}"` : '';
    let pod = '', nahore = '', b = { x0: -14, y0: -14, x1: 414, y1: vr.dole + 14 };
    if (e.prilba !== 'zadna' && !volby.jenStit) {
      const P = OZ.PRILBY[e.prilba], k = 1.05, y = vr.y + 6 - (zdvih || 0), t = P.temeno * k + 10, m = (dy, q) => [q || 1, 0, 0, q || 1, 200, y + dy], tin = { a: e.pokryv.a, b: e.pokryv.b }, mp = m(4, k); if (kStredu) mp[0] = -k;
      pod = `<g${kde('pokryv')}>${vrstvy(K, OZ.prikryvadla(), m(t, 1.05), tin, 2)}</g>`;
      nahore += `<g${kde('prilba')}>${vrstvy(K, P.vrstvy(), mp, tin, 2)}</g>`;
      let vys = t - (e.v === 1 ? 24 : 104);              // bez klenotu jsou nejvýš cípy přikryvadel (114 nad temenem); erby uložené dřív mají výřez beze změny
      if (e.klenot) {
        const D = OZ.DOPLNKY[e.klenot.doplnek], g = e.klenot.fig; let kr = '';
        if (e.klenot.doplnek !== 'zadny') { kr += vrstvy(K, D.vrstvy(), m(t - 12), { a: e.klenot.da, b: e.klenot.db }, 2); vys = t - (e.klenot.doplnek === 'kridla' ? 214 : 212); }
        if (g) { const uh = { '': 0, kosmo: -45, sikmo: 45, lezici: -90, dolu: 180 }[g.pol], tv = J.tvarFigury(g.id, kStredu ? 1 - g.zrc : g.zrc, uh, g.rost), vel = Math.min(176 / tv.v, 168 / tv.w) * (g.vel || 1), yy = y + t - (e.ozdoba === 'korunka' ? 16 : 10) - tv.v * vel / 2; const f = { id: g.id, m: J.maticeFigury(tv, 200, yy, vel), tin: J.tinkturyFigury(g), vel }; if (g.rost) f.rost = tv.rost; kr += figura(K, f, sila(f)); vys = Math.min(vys, yy - y - tv.v * vel / 2); }
        nahore += `<g${kde('klenot')}>${kr}</g>`;
      }
      if (e.ozdoba) nahore += `<g${kde('ozdoba')}>${vrstvy(K, e.ozdoba === 'korunka' ? OZ.korunka() : OZ.tocenice(), m(t), tin, 1.8)}</g>`;
      b = { x0: 200 - 318, x1: 200 + 318, y0: y + vys - 16, y1: Math.max(b.y1, y + t + 375) };
    }
    return { pod, st, nahore, b, vr };
  }

  /* ---------- dva štíty vedle sebe ---------- */
  const NAKLON = 10;
  const naMn = (r, m) => r.map(p => p.map(q => V.naBod(m, q[0], q[1])));
  /** Matice obou štítů; střed dvojice je x = 200, horní okraj y = 0. rovne = stojí svisle a dál od sebe (s přilbami). */
  function dvojice(a, b, rovne) {
    return [a, b].map((e, i) => { if (rovne) return [1, 0, 0, 1, i ? 290 : -290, 0]; const m = V.matice({ uhel: i ? -NAKLON : NAKLON }), o = J.obal(naMn(J.stitOblast(e.stit), m)); m[4] = i ? 208 - o.x0 : 192 - o.x1; m[5] = -o.y0; return m; });
  }
  const skupinaM = (m, t) => t ? `<g transform="matrix(${m.map(x => Math.round(x * 1e4) / 1e4).join(' ')})">${t}</g>` : '';

  /* ---------- odznak, koruna, štítonoši ---------- */
  /** Samotná figura f = {id, t, b, c} o velikosti vel se středem v [x, y]. */
  function vec(K, f, x, y, vel, zrc, uhel) { const tv = J.tvarFigury(f.id, zrc || 0, uhel || 0, 0), g = { id: f.id, m: J.maticeFigury(tv, x, y, vel), tin: J.tinkturyFigury(f), vel }; return figura(K, g, Math.max(1.1, sila(g))); }
  /** Konvexní obal štítu odsazený ven, od spodku dokola – po něm vede řetěz. */
  function okolo(S, d) {
    const b = J.zmensi(S, -d).flat().sort((p, q) => p[0] - q[0] || p[1] - q[1]), kr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), pul = l => { const v = []; for (const p of l) { while (v.length > 1 && kr(v[v.length - 2], v[v.length - 1], p) <= 0) v.pop(); v.push(p); } v.pop(); return v; };
    const h = [...pul(b), ...pul(b.slice().reverse())]; let i = 0; h.forEach((p, j) => { const q = h[(j + 1) % h.length]; if ((p[0] - 200) * (q[0] - 200) <= 0 && p[1] > 200) i = j; });
    const p = h[i], q = h[(i + 1) % h.length], u = q[0] === p[0] ? 0 : (200 - p[0]) / (q[0] - p[0]), z = [200, p[1] + (q[1] - p[1]) * u]; return [z, ...h.slice(i + 1), ...h.slice(0, i + 1), z];
  }
  /** Řádový odznak → {za: pod štítem, dole: spodek přívěsku, b: přesah}. */
  function odznak(K, o, S, dole, kde) {
    const v = { za: '', dole, presah: 0 };
    if (o.typ === 'kriz') { v.za = vec(K, o.fig, 200, dole / 2, 640); v.presah = 125; }
    else if (o.typ === 'zkrizene') { v.za = vec(K, o.fig, 200, dole / 2, 650, 0, -45) + vec(K, o.fig, 200, dole / 2, 650, 1, 45); v.presah = 130; }
    else if (o.typ === 'retez') { const c = okolo(S, 24), y = c[0][1] + 6; v.za = vrstvy(K, OZ.retez(c).map(q => Object.assign(q, { t: o.t })), [1, 0, 0, 1, 0, 0], {}, 1.1) + vec(K, o.fig, 200, y + 50, 92); v.dole = y + 98; v.presah = 38; }
    else { const h = 150, y = dole - 88; v.za = vrstvy(K, OZ.zaves(86, h), [1, 0, 0, 1, 200, y], { a: o.t }, 1.6) + vec(K, o.fig, 200, y + h + 60, 100); v.dole = y + h + 112; }
    v.za = `<g${kde('odznak')}>${v.za}</g>`; return v;
  }
  const KOR = 1.32;                                    // zvětšení koruny na štítě
  const koruna = (K, t, y, kde) => `<g${kde('koruna')}>${vrstvy(K, OZ.KORUNY[t].vrstvy(), [KOR, 0, 0, KOR, 200, y], {}, 1.8)}</g>`;
  /** Štítonoši po stranách [x0, x1]; stojí na y, hledí ke štítu. */
  function stitonosi(K, s, x0, x1, y, vyska, kde) {
    let v = '', a = x0, b = x1;
    for (const k of ['p', 'l']) if (s[k]) { const tv = J.tvarFigury(s[k].id, k === 'p' ? 1 : 0, 0, 0), vel = Math.min(vyska / tv.v, vyska * 0.95 / tv.w), w = tv.w * vel, x = k === 'p' ? x0 + 16 - w / 2 : x1 - 16 + w / 2; v += `<g${kde('stitonosi.' + k)}>${vec(K, s[k], x, y - tv.v * vel / 2, vel, k === 'p' ? 1 : 0)}</g>`; if (k === 'p') a = x - w / 2; else b = x + w / 2; }
    let puda = '', dole = y + 8; if (s.puda) { const w = Math.max(200 - a, b - 200) + 14; puda = `<g${kde('stitonosi.puda')}>${vrstvy(K, OZ.puda(s.puda.typ, w), [1, 0, 0, 1, 200, y - 8], { a: s.puda.t }, 1.8)}</g>`; dole = y + 50; a = Math.min(a, 200 - w); b = Math.max(b, 200 + w); }
    return { v, puda, x0: a - 12, x1: b + 12, dole };
  }

  /** Celý erb → text SVG. volby: styl, paleta, vosk, prapor, pismo, kliky, pozadi, sirka (px), jenStit, id */
  function svg(e, volby) {
    volby = Object.assign({ styl: 'plochy' }, volby || {}); e = J.normalizuj(e);
    if (volby.styl === 'pecet') return pecet(e, volby);
    if (volby.styl === 'prapor') return prapor(e, volby);
    const K = ctx(e, volby), kde = k => volby.kliky ? ` data-kde="${k}"` : '', cely = !volby.jenStit, D = e.druhy, kor = cely && e.koruna, zdvih = kor ? (OZ.KORUNY[kor.typ].vyska - 20) * KOR * 0.72 : 0;
    let telo, b, dno, x0 = 0, x1 = 400, S;
    if (D) {
      const d = Object.assign({}, D, { vlastni: e.vlastni, v: e.v }), rovne = cely && (e.prilba !== 'zadna' || D.prilba !== 'zadna'), m = dvojice(e, d, rovne), q = [jeden(K, e, volby, '', 0, rovne), jeden(K, J.normalizuj(d), volby, 'druhy.', 0, 0)];
      telo = { pod: q.map((x, i) => skupinaM(m[i], x.pod)).join(''), st: q.map((x, i) => skupinaM(m[i], x.st.v)).join(''), nahore: q.map((x, i) => skupinaM(m[i], x.nahore)).join('') };
      const o = J.obal([e, d].flatMap((x, i) => naMn(J.stitOblast(x.stit), m[i]))); x0 = o.x0; x1 = o.x1; dno = o.y1; b = { x0: o.x0 - 14, x1: o.x1 + 14, y0: -14, y1: dno + 14 };
      if (rovne) q.forEach((x, i) => { b.x0 = Math.min(b.x0, x.b.x0 + m[i][4]); b.x1 = Math.max(b.x1, x.b.x1 + m[i][4]); b.y0 = Math.min(b.y0, x.b.y0); b.y1 = Math.max(b.y1, x.b.y1); });
    } else { const q = jeden(K, e, volby, '', zdvih); telo = { pod: q.pod, st: q.st.v, nahore: q.nahore }; b = q.b; dno = q.vr.dole; S = J.stitOblast(e.stit); }
    let dole = '', za = '', nosi = '', spod = dno;           // spod = nejnižší místo, pod které přijde heslo
    if (cely && e.odznak) { const o = odznak(K, e.odznak, S, dno, kde); za = o.za; spod = o.dole; b.x0 = Math.min(b.x0, -o.presah - 6); b.x1 = Math.max(b.x1, 406 + o.presah); if (o.presah) b.y0 = Math.min(b.y0, dno / 2 - 340); b.y1 = Math.max(b.y1, spod + 8, o.presah > 100 ? dno / 2 + 340 : 0); }
    if (kor) { const y = D ? -6 : vrchol(e.stit).y - 2; telo.nahore += koruna(K, kor.typ, y, kde); b.y0 = Math.min(b.y0, y - OZ.KORUNY[kor.typ].vyska * KOR - 12); }
    if (cely && e.stitonosi) { const n = stitonosi(K, e.stitonosi, x0, x1, spod + 10, 440 + (spod - dno) * 0.7, kde); nosi = n.v; za = n.puda + za; spod = n.dole; b.x0 = Math.min(b.x0, n.x0); b.x1 = Math.max(b.x1, n.x1); b.y1 = Math.max(b.y1, spod + 8); }
    if (e.heslo && cely) {
      const s = OZ.stuha(360), y = spod + 62; dole = `<g${kde('heslo')}>${vrstvy(K, s.vrstvy, [1, 0, 0, 1, 200, y], {}, 2)}${volby.pismo ? `<path d="${naStuhu(volby.pismo, e.heslo, s.osa, 360, 37).map(c => dd(V.promen(c, [1, 0, 0, 1, 200, y]))).join('')}" fill="${K.cara}"/>` : ''}</g>`;
      b.x0 = Math.min(b.x0, 200 - 180 - 96); b.x1 = Math.max(b.x1, 200 + 180 + 96); b.y1 = y + 52;
    }
    return list(K, b, telo.pod + za + telo.st + nosi + telo.nahore + dole, volby);
  }
  function list(K, b, telo, volby) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0, defs = vzorky(K.id, K.pal, K.ryt) + K.defs.join('');
    return hlava(b.x0, b.y0, w, h, volby) + `<defs>${defs}</defs>${volby.pozadi ? `<rect x="${b.x0}" y="${b.y0}" width="${w}" height="${h}" fill="${volby.pozadi}"/>` : ''}${telo}</svg>`;
  }

  /* ================= prapor ================= */
  /** Náplň štítu přes celý list; dva spojené erby se na praporu polcí. */
  function prapor(e, volby) {
    const T = PRAPORY[volby.prapor] || PRAPORY.prapor, K = ctx(e, volby), dva = !!e.druhy; if (dva) { const b = Object.assign({}, e.druhy, { vlastni: e.vlastni }); e = J.spoj(e, b, 'polcene'); }
    const st = stit(K, Object.assign({}, e, { v: 2, stit: T.nap ? e.stit : 'ctvercovy' }), volby.kliky && !dva, '', T.r), o = J.obal(T.r), vis = !!T.nap, drevo = [{ t: 'rub', p: vis ? [V.T([[-34, -20, 13], [o.x1 + 34, -20, 13]], { rovne: 1 })] : [V.T([[-15, -44, 17], [-15, o.y1 + 210, 17]], { rovne: 1 })] }, { t: 'zlata', p: vis ? [V.K(-40, -20, 14), V.K(o.x1 + 40, -20, 14), V.K(200, -128, 9)] : [V.K(-15, -50, 13), V.S([[-24, -58, 1], [-34, -82], [-15, -122, 1], [4, -82], [-6, -58, 1]])] }];
    const snura = vis ? vrstvy(K, [{ t: 'rub', p: [V.T([[-30, -26, 4], [200, -124, 4], [430, -26, 4]], { rovne: 1 })] }], [1, 0, 0, 1, 0, 0], {}, 1.2) : '', oka = []; if (vis) for (let x = 25; x < 400; x += 50) oka.push(V.T([[x, -28, 15], [x, 3, 15]], { rovne: 1 }));
    const b = vis ? { x0: -64, y0: -148, x1: 464, y1: o.y1 + 14 } : { x0: -44, y0: -134, x1: o.x1 + 14, y1: o.y1 + 222 };
    return list(K, b, snura + vrstvy(K, drevo, [1, 0, 0, 1, 0, 0], {}, 1.8) + st.v + (oka.length ? vrstvy(K, [{ t: 'rub', p: oka }], [1, 0, 0, 1, 0, 0], {}, 1.4) : ''), volby);
  }
  function hlava(x, y, w, h, volby) { const s = volby.sirka; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${z1(x)} ${z1(y)} ${z1(w)} ${z1(h)}"${volby.mm ? ` width="${volby.mm}mm" height="${z1(volby.mm * h / w)}mm"` : s ? ` width="${s}" height="${Math.round(s * h / w)}"` : ''}>`; }
  /** Poměr stran výkresu {w, h}. */
  const rozmer = t => { const m = /viewBox="([-\d. ]+)"/.exec(t)[1].split(' ').map(Number); return { w: m[2], h: m[3] }; };

  /* ================= pečeť ================= */
  /** Skládá výškové vrstvy štítu: figury a heroldské figury vystupují, detaily jsou zaryté. */
  function plastika(e) {
    if (e.druhy) { const d = J.normalizuj(Object.assign({}, e.druhy, { vlastni: e.vlastni, v: e.v })), a = Object.assign({}, e); delete a.druhy; const m = dvojice(a, d), v = { pole: [], plochy: [], figury: [], linie: [], cx: 200 }; [a, d].forEach((x, i) => { const p = plastika(x), n = r => naMn(r, m[i]); v.pole.push(...n(p.pole)); v.plochy.push(...p.plochy.map(n)); if (p.linie.length > 1) v.linie.push(...p.linie.map(n)); v.figury.push(...p.figury.map(f => ({ tvar: n(f.tvar), det: n(f.det) }))); }); return v; }
    const s = J.scena(e), v = { pole: s.stit, plochy: [], figury: [], linie: [] };
    const zaklad = {}; for (const o of s.ops) if (o.o === 'p') { if (/\.vyp$/.test(o.kde)) { if (zaklad[o.kde]) v.plochy.push(o.r); else { zaklad[o.kde] = 1; v.linie.push(o.r); if (o.silny) v.plochy.push(o.r); } } else v.plochy.push(o.r); } else v.figury.push(J.silueta(o, Math.max(1.6, sila(o) * 1.9)));
    return v;
  }
  function pecet(e, volby) {
    const R = 300, id = volby.id || 'p' + (++CIT) + '-', vosk = (VOSKY[volby.vosk] || VOSKY.cerveny).b, p = plastika(e), maText = !!(volby.pismo && (e.nazev || '').trim()), so = J.obal(p.pole), dosah = Math.max(...p.pole.flat().map(q => Math.hypot(q[0] - 200, q[1] - (so.y0 + so.y1) / 2))), k = (maText ? 218 : 276) / dosah, m = () => `translate(${-200 * k} ${-(so.y0 + so.y1) / 2 * k}) scale(${k})`;
    // nepravidelný okraj kapky vosku – pevné semínko, ať je pečeť pokaždé stejná
    const r = J.nahoda('vosk' + (e.nazev || '')), hr = []; for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * Math.PI, q = R + 36 + r() * 22; hr.push([Math.cos(a) * q, Math.sin(a) * q]); }
    const kr = q => V.text(V.K(0, 0, q)), a = (d, o, x) => `<path d="${d}" fill="#000" fill-opacity="${o}" fill-rule="evenodd"${x || ''}/>`;
    const opis = (e.nazev || '').trim().toUpperCase(), text = volby.pismo && opis ? naKruh(volby.pismo, '+ ' + opis + (opis.length > 24 ? ' ' : ' +'), 251, 47) : [];
    let v = a(V.text(V.S(hr)) + kr(R + 8), 0.75) + a(kr(R + 8), 0.2) + a(kr(R) + kr(R - 7), 0.45) + (maText ? a(kr(236) + kr(231), 0.45) : '');
    if (text.length) v += a(text.map(dd).join(''), 0.62);
    let s = a(J.cesta(p.pole), 0.22); s += p.plochy.map(q => a(J.cesta(q), 0.3)).join('') + p.linie.filter(() => p.linie.length > 1).map(q => a(J.cesta(J.rozdil(q, J.zmensi(q, 2))), 0.4)).join('') + a(J.cesta(J.rozdil(J.zmensi(p.pole, -7), J.zmensi(p.pole, -1))), 0.6);
    s += p.figury.map(f => a(J.cesta(J.rozdil(f.tvar, f.det)), 0.75)).join('');
    const f = `<filter id="${id}v" x="-370" y="-370" width="740" height="740" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.3" result="h1"/><feGaussianBlur in="SourceAlpha" stdDeviation="6.5" result="h2"/><feComposite in="h1" in2="h2" operator="arithmetic" k2=".42" k3=".58" result="h"/><feDiffuseLighting in="h" surfaceScale="17" diffuseConstant="1.02" lighting-color="${vosk}" result="d"><feDistantLight azimuth="235" elevation="58"/></feDiffuseLighting><feSpecularLighting in="h" surfaceScale="11" specularConstant=".5" specularExponent="16" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="46"/></feSpecularLighting><feComposite in="d" in2="l" operator="arithmetic" k2="1" k3=".55" result="b"/></filter>`;
    const okraj = V.text(V.S(hr));
    return hlava(-370, -370, 740, 740, volby) + `<defs>${f}<clipPath id="${id}c"><path d="${okraj}"/></clipPath></defs>${volby.pozadi ? `<rect x="-370" y="-370" width="740" height="740" fill="${volby.pozadi}"/>` : ''}<g clip-path="url(#${id}c)"><g filter="url(#${id}v)">${v}<g transform="${m()}">${s}</g></g></g></svg>`;
  }

  /* ================= razítko: jen plné černé plochy ================= */
  function srafy(t, r) {
    const o = J.obal(r), m = [], w = 1.7, sh = 8.5, E = Math.hypot(o.w, o.h) / 2 + 10; if (t === 'stribrna') return [];
    if (t === 'zlata') { for (let j = 0, y = Math.floor(o.y0 / 11) * 11; y < o.y1; y += 11, j++) for (let x = Math.floor(o.x0 / 11) * 11 + (j & 1 ? 5.5 : 0); x < o.x1; x += 11) m.push(V.lomena(V.K(x, y, 1.7), 2)[0].b.slice(0, -1)); }
    else if (t === 'hermelin') { const l = V.lomena(V.D(OCASEK), 5)[0].b; for (let j = 0, y = Math.floor(o.y0 / 36) * 36; y < o.y1; y += 36, j++) for (let x = Math.floor(o.x0 / 50) * 50 + (j & 1 ? 25 : 0); x < o.x1; x += 50) m.push(l.map(q => [q[0] * 1.3 + x, q[1] * 1.3 + y])); }
    else if (t === 'popelcina') { const l = V.lomena(V.D(ZVONEK(0, 0)), 5)[0].b; for (let j = 0, y = Math.floor(o.y0 / 38) * 38; y < o.y1; y += 38, j++) for (let x = Math.floor(o.x0 / 48) * 48 - (j & 1 ? 24 : 0); x < o.x1; x += 48) m.push(l.map(q => [q[0] * 1.5 + x + 1.5, q[1] * 1.5 + y + 1])); }
    else for (const u of { modra: [0], cervena: [90], zelena: [45], purpurova: [-45], cerna: [0, 90] }[t] || []) { const c = Math.cos(u * V.RAD), s = Math.sin(u * V.RAD), kr = t === 'cerna' ? 6.5 : sh, posun = (o.cx * -s + o.cy * c) % kr; for (let q = -Math.ceil(E / kr) * kr; q <= E; q += kr) { const x = o.cx - s * (q - posun), y = o.cy + c * (q - posun); m.push([[x - c * E + s * w / 2, y - s * E - c * w / 2], [x + c * E + s * w / 2, y + s * E - c * w / 2], [x + c * E - s * w / 2, y + s * E + c * w / 2], [x - c * E - s * w / 2, y - s * E + c * w / 2]]); } }
    return m.map(p => p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) < 0 ? p.slice().reverse() : p).reduce((a, p) => a.concat([p]), []);
  }
  /** Černé plochy (mnohoúhelníky) štítu pro razítko: kovové figury obrysem, barevné plně, podklad volitelně šrafovaný. */
  function razitkoPlochy(e, sraf) {
    e = J.normalizuj(e); if (e.druhy) { const d = Object.assign({}, e.druhy, { vlastni: e.vlastni, v: e.v }), a = Object.assign({}, e); delete a.druhy; const m = dvojice(a, d); return J.sjednot(naMn(razitkoPlochy(a, sraf), m[0]), naMn(razitkoPlochy(d, sraf), m[1])); }
    const s = J.scena(e), L = 3; let v = [];
    const kov = t => t === 'zlata' || t === 'stribrna' || t === 'hermelin';
    for (const o of s.ops) {
      if (o.o === 'p') { if (!o.r.length) continue; v = J.rozdil(v, o.r); if (sraf) { const h = srafy(o.t, o.r); if (h.length) v = J.sjednot(v, J.prunik(h, o.r)); } v = J.sjednot(v, J.rozdil(o.r, J.zmensi(o.r, L * 0.7))); if (!sraf && !/\.vyp$/.test(o.kde) && !kov(o.t)) v = J.sjednot(v, o.r); }
      else { const f = J.silueta(o, 3), t = o.tin.a, ven = J.zmensi(f.tvar, -2.6); if (kov(t)) { v = J.rozdil(v, ven); v = J.sjednot(v, J.sjednot(J.rozdil(J.zmensi(f.tvar, -1.6), J.zmensi(f.tvar, 1.6)), f.det)); } else { v = J.rozdil(v, ven); v = J.sjednot(v, J.rozdil(f.tvar, f.det)); } }
    }
    return J.sjednot(v, J.rozdil(J.zmensi(s.stit, -4), J.zmensi(s.stit, 1.5)));
  }
  function razitko(e, volby) {
    volby = volby || {}; const v = razitkoPlochy(e, volby.sraf).filter(p => Math.abs(J.plocha([p])) > 1.2), o = J.obal(v), k = (volby.mm || 30) / o.w, r = v.map(p => p.map(q => [(q[0] - o.x0) * k, (q[1] - o.y0) * k])), z = n => Math.round(n * 100) / 100;
    const d = r.map(p => p.map((q, i) => (i ? 'L' : 'M') + z(q[0]) + ' ' + z(q[1])).join('') + 'Z').join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${z(o.w * k)}mm" height="${z(o.h * k)}mm" viewBox="0 0 ${z(o.w * k)} ${z(o.h * k)}"><path d="${d}" fill="#000" fill-rule="evenodd"/></svg>`;
  }
  /** Čtvercový černobílý podklad pro pečeť v Pergamenu (tmavé vystupuje). */
  function podkladPeceti(e, volby) {
    const v = razitkoPlochy(e, false), o = J.obal(v), s = Math.max(o.w, o.h) * 1.2; volby = Object.assign({ sirka: 600 }, volby || {});
    return hlava(o.cx - s / 2, o.cy - s / 2, s, s, volby) + `<rect x="${z1(o.cx - s / 2)}" y="${z1(o.cy - s / 2)}" width="${z1(s)}" height="${z1(s)}" fill="#fff"/><path d="${J.cesta(v)}" fill="#000" fill-rule="evenodd"/></svg>`;
  }
  /** Miniatura samotné figury (na výběr). */
  function miniatura(idf, volby) {
    volby = Object.assign({ styl: 'plochy' }, volby || {}); const K = ctx(null, volby), tv = J.tvarFigury(idf, 0, 0, 0), f = FIG[idf], g = Object.assign({ id: idf, t: 'zlata', b: null, c: null }, volby.tin || {}), t = J.tinkturyFigury(g);
    for (const k of ['b', 'c']) if (f.casti[k] && !f.casti[k].vych && !g[k]) t[k] = k === 'b' ? 'cervena' : 'stribrna';
    const w = 100, tt = figura(K, { id: idf, m: J.maticeFigury(tv, 50, 50, 88), tin: t, vel: 88 }, 0.75);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}">${tt}</svg>`;
  }

  const X = { PALETY, VOSKY, STYLY, PRAPORY, svg, rozmer, razitko, razitkoPlochy, podkladPeceti, miniatura, naStuhu, naKruh, vrchol, vzorky, esc };
  if (uzel) module.exports = X;
  kam.ERBY_KRESBA = X;
})(typeof globalThis !== 'undefined' ? globalThis : this);
