/* letadla/jadro.js – papírová letadla nad jádrem origami (origami/jadro.js): modely, archy s ryskami, postup, poloha plošek ve 3D. Bez DOM, i v node.
   List má šířku 1 a výšku H = poměr formátu, y dolů; začíná se vnitřní (bílou) stranou nahoru. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const J = uzel ? require('../origami/jadro.js') : window.OrigamiJadro, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const V = o => Object.assign({ op: 'prehyb', druh: 'udoli' }, o), H = o => Object.assign({ op: 'prehyb', druh: 'hora' }, o), vice = (text, ...ops) => ({ op: 'vice', ops, text });
  const vod = y => [[0, y], [1, y]], svi = x => [[x, 0], [x, 1]], oh = st => J.ohraniceni(st.facety);
  const stredova = v => V({ cara: svi(0.5), strana: [1, 0.5], rozlozit: true, text: 'List položte na výšku. Přeložte ho podélně napůl a zase rozložte.' });
  const rohy = (y, v, text) => vice(text, V({ cara: [[0.5, y], [0, y + v]], strana: [0, y] }), V({ cara: [[0.5, y], [1, y + v]], strana: [1, y] }));
  const MODELY = {
    sipka: { nazev: 'Šipka', let: 'rychlá a daleko', popis: 'Úzké letadlo na sílu – hoďte ho rovně a svižně.', trup: 50, kroky: () => [
      stredova(), rohy(0, 0.5, 'Horní rohy přehněte ke středové rýze.'),
      rohy(0, 0.5 / Math.tan(Math.PI / 8), 'Šikmé hrany přehněte ke středové rýze ještě jednou.')] },
    kluzak: { nazev: 'Kluzák se zámkem', let: 'dlouhý klidný let', popis: 'Nejlepší poměr práce a výsledku. Špička zamkne přehyby, takže se letadlo nerozevírá.', trup: 32, kroky: () => [
      stredova(), rohy(0, 0.5, 'Horní rohy přehněte ke středové rýze.'),
      V({ cara: vod(0.52), strana: [0.5, 0], text: 'Celou špičku přehněte dolů těsně pod spodní hranou trojúhelníků.' }),
      vice('Nové rohy přehněte ke středu tak, aby pod nimi koukala špička.', V({ k: [[0, 0.52], [0.5, 0.92]] }), V({ k: [[1, 0.52], [0.5, 0.92]] })),
      V({ cara: vod(0.92), strana: [0.5, 1.3], vrstvy: 1, bod: [0.5, 1.0], text: 'Vyčnívající špičku ohněte nahoru přes oba rohy – to je zámek.' })] },
    sokol: { nazev: 'Sokol', let: 'rovně a stabilně', popis: 'Špičatý nos s těžkou hlavou, křídla do trojúhelníku.', trup: 34, kroky: () => [
      stredova(), rohy(0, 0.5, 'Horní rohy přehněte ke středové rýze.'),
      V({ cara: vod(0.5), strana: [0.5, 0], text: 'Trojúhelník přehněte celý dolů.' }), rohy(0.5, 0.5, 'Nové horní rohy přehněte znovu ke středové rýze.')] },
    kridlo: { nazev: 'Létající křídlo', let: 'pomalé plachtění', popis: 'Široké křídlo s těžkou náběžnou hranou. Pouštějte ho jemně, spíš z výšky.', trup: 16, kroky: () => [
      stredova(), V({ k: [[0.5, 0], [0.5, 0.5]], text: 'Horní okraj přehněte dolů asi do třetiny listu.' }),
      V({ cara: vod(0.375), strana: [0.5, 0.3], text: 'Pruh přehněte ještě jednou napůl.' }), V({ cara: vod(0.5), strana: [0.5, 0.45], text: 'A do třetice – vznikne pevná náběžná hrana.' })] },
    akrobat: { nazev: 'Akrobat', let: 'přemety a zatáčky', popis: 'Krátké a široké, dělá smyčky. Klopky vzadu ohněte nahoru.', trup: 26, kroky: () => [
      stredova(), V({ cara: vod(0.4), strana: [0.5, 0], text: 'Horní část přehněte dolů, asi 8 cm od okraje.' }), rohy(0.4, 0.5, 'Horní rohy přehněte ke středové rýze.'),
      V({ cara: vod(0.62), strana: [0.5, 0.45], text: 'Špičku přehněte dolů – letadlo dostane tupý těžký nos.' })] },
  };
  function model(p) {
    const m = MODELY[p.model] || MODELY.kluzak, F = P.FORMATY[p.format] || P.FORMATY.A4, hh = Math.max(...F) / Math.min(...F), t = (p.trup || m.trup) / 100;
    const kroky = m.kroky(); kroky.push(H({ cara: svi(0.5), strana: [0.1, hh - 0.1], text: 'Celé letadlo přeložte podél středové rýhy napůl dozadu, přehyby zůstanou venku.' }));
    kroky.push({ op: 'pootoc', uhel: -90, text: 'Otočte ho nosem doleva, hřbetem dolů.' });
    const c = st => vod(oh(st).y1 - oh(st).h * t);
    const zad = (st, dy) => { const b = oh(st); return [b.x1 - 0.02, dy(b)]; };
    kroky.push(V({ cara: c, strana: st => [0.5, oh(st).y0 - 1], vrstvy: 1, bod: st => zad(st, b => b.y1 - b.h * t - 0.02), text: 'Přední křídlo ohněte dolů rovnoběžně s hřbetem.', kridlo: 1 }));
    kroky.push(H({ cara: st => vod(oh(st).y0 + 0 + (st.cara || 0)), strana: [0.5, -5], vrstvy: -1, bod: [0, 0], text: 'Druhé křídlo ohněte stejně na druhou stranu.', kridlo: 2 }));
    return { m, hh, kroky, t };
  }
  /** Složí model: {kroky z jádra, konec, …}. Druhé křídlo i klopky se počítají z polohy prvního. */
  function sloz(p) {
    const { m, hh, kroky, t } = model(p), zadani = { id: p.model, listy: [{ w: 1, h: hh, rubNahoru: true }] };
    const pred = J.sestav(Object.assign({ kroky: kroky.slice(0, -2) }, zadani)), b = oh(pred.konec), y = b.y1 - b.h * t, kr = kroky.slice(0, -2);
    kr.push(Object.assign({}, kroky[kroky.length - 2], { cara: vod(y), strana: [0.5, y - 1], bod: [b.x1 - 0.015, y - 0.015] }), Object.assign({}, kroky[kroky.length - 1], { cara: vod(y), strana: [0.5, y - 1], bod: [b.x1 - 0.015, y - 0.015] }));
    const i1 = kr.length - 2; let ik = -1;
    if (p.klopky > 0) { const yk = y + (y - b.y0) - p.klopky / Math.min(...(P.FORMATY[p.format] || P.FORMATY.A4)); if (yk > y + 0.02) { ik = kr.length; kr.push(V({ cara: vod(yk), strana: [0.5, yk + 1], vrstvy: 1, bod: [b.x1 - 0.015, yk + 0.01], text: 'Kraj předního křídla ohněte nahoru – vznikne svislá ploutev.' }), H({ cara: vod(yk), strana: [0.5, yk + 1], vrstvy: -1, bod: [b.x1 - 0.015, yk + 0.01], text: 'Totéž na zadním křídle.' })); } }
    const s = J.sestav(Object.assign({ kroky: kr }, zadani)); return Object.assign(s, { m, hh, i1, ik, y });
  }
  /* ---------- 3D: každá konečná ploška sleduje při skládání svého předchůdce ---------- */
  const obs = (poly, q) => { let z = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], c = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); if (Math.abs(c) < 1e-9) continue; if (!z) z = Math.sign(c); else if (Math.sign(c) !== z) return false; } return true; };
  const naPlochu = (m, z) => ({ o: [m[4], m[5], z], a: [m[0], m[1], 0], b: [m[2], m[3], 0] });
  function kolem(T, o, n, th) {   // otočení kolem přímky (bod o, normála n v rovině stolu) o úhel th; + = zvednout k divákovi
    const c = Math.cos(th), s = Math.sin(th), f = (q, v) => { const d = (q[0] - (v ? 0 : o[0])) * n[0] + (q[1] - (v ? 0 : o[1])) * n[1], e = q[2]; return [q[0] + n[0] * (d * c - e * s - d), q[1] + n[1] * (d * c - e * s - d), d * s + e * c]; };
    return { o: f(T.o), a: f(T.a, 1), b: f(T.b, 1) };
  }
  /** Funkce polohy: t v 0–1 projde všechny kroky a na konci rozevře křídla do letu. Vrací kusy pro PAPIR_SCENA; M = mm na jednotku. */
  function kusy3d(s, M, vzepeti = 8, sklonKlopek = 80) {
    const VR = 0.0004, D = []; s.kroky.forEach((k, i) => (k.anim.typ === 'vice' ? k.anim.casti : [k]).forEach(c => D.push({ k: c, i })));
    const n = D.length, letu = 1.6, konec = s.konec.facety, y = s.y, predKr = s.kroky[s.i1].pred, kr = [s.kroky[s.i1], s.kroky[s.i1 + 1]].map(k => k.anim);
    return konec.map(f => {
      const st = f.p.reduce((a, q) => [a[0] + q[0] / f.p.length, a[1] + q[1] / f.p.length], [0, 0]), naj = A => A.find(x => obs(x.p, st));
      const cast = D.map(({ k }) => { const a = k.anim; if (a.typ === 'prehyb') { const i = a.kusy.findIndex(x => obs(x.p, st)); return { a, f: a.kusy[i], h: a.pohyb.has(i) }; } return { a, f: naj(k.pred.facety) }; });
      const f0 = naj(predKr.facety), w = kr.map(a => { const i = a.kusy.findIndex(x => obs(x.p, st)); return a.pohyb.has(i); }), kl = s.ik < 0 ? [false, false] : [0, 1].map(j => { const a = s.kroky[s.ik + j].anim, i = a.kusy.findIndex(x => obs(x.p, st)); return a.pohyb.has(i); }), zz = predKr.facety.map(x => x.z), zs = (Math.max(...zz) + Math.min(...zz)) / 2;
      const klid = t => { // rozevření křídel z polohy před ohnutím
        let T = naPlochu(f0.m, (f0.z - zs) * VR); const e = t * t * (3 - 2 * t), sm = w[0] ? 1 : w[1] ? -1 : 0; if (!sm) return T;
        const jsouKl = kl[0] || kl[1]; if (jsouKl) { const yk = s.kroky[s.ik].anim.cara.o[1], y0 = 2 * y - yk; T = kolem(T, [0, y0], [0, -1], sm * (-Math.PI + (Math.PI - sklonKlopek * Math.PI / 180) * e)); }
        return kolem(T, [0, y], [0, -1], sm * (Math.PI - (Math.PI / 2 + vzepeti * Math.PI / 180) * e));
      };
      const poloha = t => {
        const u = Math.min(0.99999, Math.max(0, t)) * (n + letu); let T;
        if (u >= n) T = klid(Math.min(1, (u - n) / (letu * 0.8)));
        else {
          const j = Math.floor(u), r = Math.min(1, (u - j) / 0.82), e = r * r * (3 - 2 * r), { a, f: g, h } = cast[j]; T = naPlochu(g.m, g.z * VR);
          if (a.typ === 'prehyb' && h) { const th = a.rozlozit ? Math.PI * 0.9 * Math.sin(Math.PI * e) : Math.PI * e; T = kolem(T, a.cara.o, a.cara.n, (a.druh === 'hora' ? -1 : 1) * th); } else if (a.typ === 'pootoc') { const q = a.uhel * e * Math.PI / 180, c = Math.cos(q), si = Math.sin(q), R = (v, z) => { const x = v[0] - (z ? 0 : a.st[0]), yy = v[1] - (z ? 0 : a.st[1]); return [c * x - si * yy + (z ? 0 : a.st[0]), si * x + c * yy + (z ? 0 : a.st[1]), v[2]]; }; T = { o: R(T.o), a: R(T.a, 1), b: R(T.b, 1) }; }
        }
        // stůl → prostor: x doprava, y (dolů po stole) k divákovi / dolů, výška
        const w3 = v => [v[0], -v[1], v[2]]; return [w3(T.o).map(x => x * M), w3(T.a), w3(T.b)];
      };
      return { O: [f.p.map(q => [q[0] * M, q[1] * M])], poloha };
    });
  }

  /* ---------- kresba kroků a archy ---------- */
  function obrazek(k, x, y, w, h, barva, hotovo) {   // krok jako prvky archu
    const polys = J.snimek({ pred: k.pred, anim: hotovo ? null : k.anim }, 0).slice().sort((a, b) => a.poradi - b.poradi), b = J.ohraniceni(k.pred.facety), m = Math.min(w / (b.w * 1.12), h / (b.h * 1.12)), f = (u, v) => [x + w / 2 + (u - b.st[0]) * m, y + h / 2 + (v - b.st[1]) * m], V0 = [];
    for (const q of polys) V0.push(P.tisk(P.lomena(q.b.map(c => f(c[0], c[1])), true), { vypln: q.horni ? '#ffffff' : barva, sila: 0.25, barva: '#333333' }));
    if (!hotovo) for (const c of k.anim.typ === 'vice' ? k.anim.casti.map(z => z.anim) : [k.anim]) {
      if (c.typ === 'pootoc') { V0.push(P.text(x + w - 2, y + 7, '↻', 7, { kotva: 'end', uziv: true, barva: '#c0392b' })); continue; } if (c.typ !== 'prehyb') continue;
      const u = c.cara.u, d = [...c.pohyb].flatMap(i => J.polohaFacety(c.kusy[i])).map(q => (q[0] - c.cara.o[0]) * u[0] + (q[1] - c.cara.o[1]) * u[1]), dn = [...c.pohyb].flatMap(i => J.polohaFacety(c.kusy[i])).filter(q => Math.abs((q[0] - c.cara.o[0]) * c.cara.n[0] + (q[1] - c.cara.o[1]) * c.cara.n[1]) < 1e-6).map(q => (q[0] - c.cara.o[0]) * u[0] + (q[1] - c.cara.o[1]) * u[1]), L = dn.length > 1 ? dn : d;
      const A = f(c.cara.o[0] + u[0] * Math.min(...L), c.cara.o[1] + u[1] * Math.min(...L)), B = f(c.cara.o[0] + u[0] * Math.max(...L), c.cara.o[1] + u[1] * Math.max(...L)); V0.push(P.tisk(P.usecka(...A, ...B), { sila: 0.45, barva: c.druh === 'hora' ? '#c0392b' : '#1f5fbf', carka: c.druh === 'hora' ? '3 1 0.6 1' : '2 1.2' }));
      let nej = null, md = 0; for (const i of c.pohyb) for (const q of J.polohaFacety(c.kusy[i])) { const e = (q[0] - c.cara.o[0]) * c.cara.n[0] + (q[1] - c.cara.o[1]) * c.cara.n[1]; if (e > md) { md = e; nej = q; } }
      if (nej) { const Q0 = f(...nej), Q1 = f(nej[0] - 1.8 * md * c.cara.n[0], nej[1] - 1.8 * md * c.cara.n[1]), dx = Q1[0] - Q0[0], dy = Q1[1] - Q0[1], l = Math.hypot(dx, dy) || 1, kx = (Q0[0] + Q1[0]) / 2 - dy * 0.28, ky = (Q0[1] + Q1[1]) / 2 + dx * 0.28, ux = (Q1[0] - kx), uy = (Q1[1] - ky), ul = Math.hypot(ux, uy) || 1, v = Math.min(2.4, l * 0.25), hx = ux / ul, hy = uy / ul;
        V0.push(P.tisk([['M', ...Q0], ['C', Q0[0] + (kx - Q0[0]) * 0.67, Q0[1] + (ky - Q0[1]) * 0.67, Q1[0] + (kx - Q1[0]) * 0.67, Q1[1] + (ky - Q1[1]) * 0.67, Q1[0], Q1[1]]], { sila: 0.4, barva: '#111111' }), P.tisk(P.lomena([Q1, [Q1[0] - hx * v - hy * v * 0.45, Q1[1] - hy * v + hx * v * 0.45], [Q1[0] - hx * v + hy * v * 0.45, Q1[1] - hy * v - hx * v * 0.45]], true), { vypln: '#111111', sila: 0 })); }
    }
    return V0;
  }
  function potisk(p, w, h) {   // vnější strana, prvky v mm listu (pohled na vnější stranu)
    const V0 = [], a = p.barva1, b = p.barva2; if (p.potisk === 'zadny') return V0;
    V0.push(P.tisk(P.obdelnik(0, 0, w, h), { vypln: a, sila: 0 }));
    if (p.potisk === 'pruhy') for (const s of [-1, 1]) for (const [x, q] of [[0.1, 0.05], [0.2, 0.025], [0.36, 0.06]]) V0.push(P.tisk(P.obdelnik(w * (0.5 + s * (x + q / 2)) - w * q / 2, 0, w * q, h), { vypln: b, sila: 0 }));
    if (p.potisk === 'plameny') for (let i = 0; i < 9; i++) { const x = w * (i + 0.5) / 9, v = h * (0.3 + 0.16 * ((i * 7) % 4) / 3); V0.push(P.tisk([['M', x - w / 17, h], ['C', x - w / 16, h - v * 0.6, x - w / 60, h - v * 0.5, x, h - v], ['C', x + w / 50, h - v * 0.5, x + w / 16, h - v * 0.6, x + w / 17, h], ['Z']], { vypln: b, sila: 0 })); }
    if (p.potisk === 'hvezdy') for (let i = 0; i < 40; i++) { const x = w * ((i * 0.618034) % 1), y = h * (i + 0.5) / 40, r = w * (0.018 + 0.014 * (i % 3)); V0.push(P.tisk(P.lomena(Array.from({ length: 10 }, (_, j) => { const u = -Math.PI / 2 + j * Math.PI / 5, q = j % 2 ? r * 0.42 : r; return [x + q * Math.cos(u), y + q * Math.sin(u)]; }), true), { vypln: b, sila: 0 })); }
    if (p.potisk === 'sachovnice') { const n = 8, d = w / n; for (let i = 0; i < n; i++) for (let j = 0; j * d < h; j++) if ((i + j) % 2) V0.push(P.tisk(P.obdelnik(i * d, j * d, d, Math.min(d, h - j * d)), { vypln: b, sila: 0 })); }
    return V0;
  }
  const PORADNA = [
    ['Klesá nosem dolů', 'Zadní okraj obou křídel ohněte o 1–2 mm nahoru, nebo hoďte pomaleji.'], ['Vzepne se, zastaví a spadne', 'Zadní okraj křídel srovnejte nebo ohněte nepatrně dolů. Pomůže i kancelářská sponka na nos.'],
    ['Zatáčí doleva', 'Zkontrolujte, jestli jsou křídla stejně velká. Na pravém křídle srovnejte zadní okraj, na levém ho ohněte nahoru méně.'], ['Zatáčí doprava', 'Totéž obráceně: na levém křídle okraj srovnejte, na pravém ho ohněte nahoru méně.'],
    ['Kolébá se', 'Zvedněte konce křídel, aby letadlo zepředu tvořilo mírné písmeno V nebo Y.'], ['Rozevírá se', 'Slepte trup kouskem pásky kousek za nosem, nebo přejeďte přehyby nehtem.']];
  const des = x => String(Math.round(x * 10) / 10).replace('.', ',');
  function sestav(p) {
    const s = sloz(p), F = P.FORMATY[p.format] || P.FORMATY.A4, w = Math.min(...F), h = Math.max(...F), archy = [], Hl = [], sk = P.arch(p.format, false, 'skládací linky (tato strana nahoru)');
    if (p.linky) {
      const zna = new Map(); let c = 0;
      s.kroky.forEach((k, i) => { for (const r of k.po.rysky) { const kl = [r.a, r.b].map(q => q.map(x => x.toFixed(3)).join()).sort().join('|'); if (!zna.has(kl)) zna.set(kl, i + 1); r.krok = zna.get(kl); } });
      const pol = {}; for (const r of s.konec.rysky) { const a = [r.a[0] * w, r.a[1] * w], b = [r.b[0] * w, r.b[1] * w]; sk.prvky.push((r.t === 'V' ? P.udoli : P.hora)(P.usecka(...a, ...b))); const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 14 && (pol[r.krok] || 0) < 2) { pol[r.krok] = (pol[r.krok] || 0) + 1; c++; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; sk.prvky.push(P.tisk(P.kruh(m[0], m[1], 2.6), { vypln: '#ffffff', sila: 0.15, barva: '#888888' }), P.text(m[0], m[1] + 1.2, String(r.krok), 3.4, { kotva: 'middle', uziv: true })); } }
      sk.prvky.push(P.text(6, h - 6, 'Modré čáry přehněte k sobě, červené od sebe. Čísla jsou kroky postupu.', 3)); archy.push(sk);
    }
    if (p.potisk !== 'zadny') { const a = P.arch(p.format, false, 'vnější strana (oboustranný tisk, otočit podél dlouhé hrany)'); a.prvky = potisk(p, w, h); archy.push(a); }
    if (p.postup) {
      const A = P.arch(p.format, false, 'postup'), m = w / 210, K = s.kroky.length + 1, sl = 3, rad = Math.ceil(K / sl), bw = (w - 16 * m) / sl, bh = Math.min(82 * m, (h - 62 * m) / rad);
      A.prvky.push(P.text(8 * m, 14 * m, s.m.nazev, 8 * m), P.text(8 * m, 20 * m, s.m.popis, 3.4 * m));
      s.kroky.forEach((k, i) => { const x = 8 * m + (i % sl) * bw, y = 24 * m + Math.floor(i / sl) * bh; A.prvky.push(...obrazek(k, x + 2, y, bw - 4, bh - 17 * m, p.potisk === 'zadny' ? '#cfe0f5' : p.barva1)); zalom(`${i + 1}. ${k.op.text}`, bw - 5 * m, 2.9 * m).forEach((t, j) => A.prvky.push(P.text(x + 2 * m, y + bh - 13 * m + j * 3.6 * m, t, 2.9 * m, { uziv: true }))); });
      const i = K - 1, x = 8 * m + (i % sl) * bw, y = 24 * m + Math.floor(i / sl) * bh; A.prvky.push(...obrazek({ pred: s.konec }, x + 2, y, bw - 4, bh - 17 * m, p.potisk === 'zadny' ? '#cfe0f5' : p.barva1, true), P.text(x + 2 * m, y + bh - 13 * m, 'Hotovo – křídla rozevřete do vodorovna.', 2.9 * m));
      PORADNA.slice(0, 5).forEach(([a, b], j) => A.prvky.push(P.text(8 * m, h - 31 * m + j * 5.4 * m, a, 2.8 * m, { barva: '#c0392b' }), P.text(52 * m, h - 31 * m + j * 5.4 * m, b, 2.6 * m)));
      archy.push(A);
    }
    const b = J.ohraniceni(s.konec.facety), roz = 2 * (s.y - J.ohraniceni(s.kroky[s.i1].pred.facety).y0) * w;
    if (!archy.length) Hl.push({ uroven: 'info', text: 'Zapněte skládací linky, potisk nebo postup – jinak není co tisknout.' });
    const L = p.lety.filter(l => l.m === p.model), nej = Math.max(0, ...L.map(l => l.d));
    return { archy, hlaseni: Hl, s, w, h, vysledky: [['Letí', s.m.let], ['Rozpětí', `${Math.round(roz)} mm`, `délka ${Math.round(b.w * w)} mm`], ['Kroků', String(s.kroky.length)], ['Nejdelší zapsaný let', nej ? des(nej) + ' m' : '–', L.length ? `z ${L.length} hodů` : 'zapište si ho vpravo']] };
  }
  function zalom(t, sir, vel) { const V0 = []; let r = ''; for (const s of t.split(' ')) { if (r && (r + ' ' + s).length * vel * 0.5 > sir) { V0.push(r); r = s; } else r = r ? r + ' ' + s : s; } V0.push(r); return V0; }
  function uprav(p) {
    p.lety = (Array.isArray(p.lety) ? p.lety : []).filter(l => l && MODELY[l.m] && Number.isFinite(l.d) && l.d > 0 && l.d < 200).slice(-200).map(l => ({ m: l.m, d: Math.round(l.d * 100) / 100, k: String(l.k || '').slice(0, 10) }));
    for (const [k, v] of [['barva1', '#d9e8fb'], ['barva2', '#2f6fc4']]) if (!/^#[0-9a-f]{6}$/i.test(p[k])) p[k] = v;
  }
  const VYCHOZI = { model: 'kluzak', format: 'A4', trup: 32, klopky: 0, vzepeti: 8, linky: true, postup: true, potisk: 'pruhy', barva1: '#d9e8fb', barva2: '#2f6fc4', lety: [] };
  const API = { MODELY, PORADNA, VYCHOZI, sloz, kusy3d, sestav, potisk, uprav, obrazek };
  if (uzel) module.exports = API; else window.LETADLA = API;
})();
