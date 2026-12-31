/* Patchwork – knihovna tradičních bloků (bez DOM). Blok = díly na mřížce n × n, osa y dolů.
   {klic, nazev, en, jine?, cz, zdroj, skupina, n, role: [názvy látek], dily: [{r: číslo role, b: [[x, y]…]}], pozn?}
   cz: 'zavedeny' = český název používají aspoň dva české zdroje nebo česká kniha, 'jeden' = doložený jedním českým zdrojem, 'preklad' = jen náš překlad.
   Díl s obloukem má navíc o: [[x, y, vyboulení]…] = přesný obrys v kladném směru; vyboulení hrany do dalšího bodu = tan(úhel / 4), kladné ven, 0 = rovná hrana.
   Jeho b je z něj spočítaná lomená čára. podklad: true = celý čtverec látky, na který se ostatní díly našívají (b má výřez spojený s okrajem čárou nulové šířky).
   Tvary všech bloků porovnává _test/patchwork_test.js s publikovanými nákresy (wtcquilt.com, quilterscache.com). */
(function () {
  'use strict';
  const L = 'abcdefghijkl';
  /* ---------- stavebnice ---------- */
  const p = (r, ...q) => ({ r: L.indexOf(r), b: q.reduce((v, x, i) => (i % 2 ? v[v.length - 1].push(x) : v.push([x]), v), []) });
  const o = (r, x, y, w, h) => p(r, x, y, x + w, y, x + w, y + h, x, y + h);
  /** Čtverec půlený úhlopříčkou: '/' → a vlevo nahoře, b vpravo dole; '\\' → a vpravo nahoře, b vlevo dole. */
  const pul = (x, y, s, d, a, b) => (d === '/' ? [p(a, x, y, x + s, y, x, y + s), p(b, x + s, y, x + s, y + s, x, y + s)] : [p(a, x, y, x + s, y, x + s, y + s), p(b, x, y, x + s, y + s, x, y + s)]);
  const ctvrt = (x, y, s, t) => { const c = s / 2; return [p(t[0], x, y, x + s, y, x + c, y + c), p(t[1], x + s, y, x + s, y + s, x + c, y + c), p(t[2], x + s, y + s, x, y + s, x + c, y + c), p(t[3], x, y + s, x, y, x + c, y + c)]; };
  /** Letící husa: s = poloviční základna, smer = kam míří špička (s, v, j, z). */
  function husa(x, y, s, smer, h, n) {
    const T = [p(h, 0, s, s, 0, 2 * s, s), p(n, 0, 0, s, 0, 0, s), p(n, s, 0, 2 * s, 0, 2 * s, s)];
    const f = { s: ([a, b]) => [x + a, y + b], j: ([a, b]) => [x + 2 * s - a, y + s - b], v: ([a, b]) => [x + s - b, y + a], z: ([a, b]) => [x + b, y + 2 * s - a] }[smer];
    return T.map(d => ({ r: d.r, b: d.b.map(f) }));
  }
  const naSpicku = (x, y, s, stred, roh) => { const c = s / 2; return [p(stred, x + c, y, x + s, y + c, x + c, y + s, x, y + c), p(roh, x, y, x + c, y, x, y + c), p(roh, x + c, y, x + s, y, x + s, y + c), p(roh, x + s, y + c, x + s, y + s, x + c, y + s), p(roh, x, y + c, x + c, y + s, x, y + s)]; };
  /** Mřížka z textu: 'a' čtverec, 'a/b' a 'a\\b' půlený čtverec, '+abcd' čtvrcený (nahoře, vpravo, dole, vlevo), '.' nic. */
  const mriz = (radky, x0 = 0, y0 = 0) => radky.flatMap((ra, y) => ra.trim().split(/\s+/).flatMap((t, x) => (t === '.' ? [] : t[0] === '+' ? ctvrt(x0 + x, y0 + y, 1, t.slice(1)) : t.length === 3 ? pul(x0 + x, y0 + y, 1, t[1], t[0], t[2]) : [o(t, x0 + x, y0 + y, 1, 1)])));
  /** Otočení dílů o k × 90° po směru hodin ve čtverci n. */
  const otoc = (D, n, k) => { let R = D; for (let i = 0; i < ((k % 4) + 4) % 4; i++) R = R.map(d => ({ r: d.r, b: d.b.map(([x, y]) => [n - y, x]) })); return R; };
  const ctyrikrat = (D, n) => [0, 1, 2, 3].flatMap(k => otoc(D, n, k));
  const prebarvi = (D, m) => D.map(d => ({ r: L.indexOf(m[L[d.r]] || L[d.r]), b: d.b }));

  /* ---------- opakované části ---------- */
  // velký trojúhelník vpravo dole v rohu 2 × 2, nad ním dva malé světlé a v rohu půlený čtverec
  const kridlo = (vel, sv, roh) => [p(vel, 2, 0, 2, 2, 0, 2), p(sv, 1, 0, 2, 0, 1, 1), p(sv, 0, 1, 1, 1, 0, 2), ...(roh.length === 3 ? pul(0, 0, 1, roh[1], roh[0], roh[2]) : [o(roh, 0, 0, 1, 1)])];
  const srub = (stred, kola, barva) => {   // středový čtverec a proužky dokola: vpravo, dole, vlevo, nahoře
    let a = kola, b = kola + stred; const D = [o('a', a, a, stred, stred)];
    for (let k = 0; k < kola; k++) { D.push(o(barva(k, 0), b, a, 1, b - a), o(barva(k, 1), a, b, b - a + 1, 1), o(barva(k, 2), a - 1, a, 1, b - a + 1), o(barva(k, 3), a - 1, a - 1, b - a + 2, 1)); a--; b++; }
    return D;
  };
  /* ---------- oblouky ---------- */
  /** Oblouk hrany P → Q s vyboulením v: {c: střed, r, u0: počáteční úhel, u: vykroužený úhel se znaménkem}. */
  function oblouk(P, Q, v) {
    const dx = Q[0] - P[0], dy = Q[1] - P[1], c = Math.hypot(dx, dy), nx = dy / c, ny = -dx / c, h = v * c / 2, r = c * (1 + v * v) / (4 * Math.abs(v)), k = h - Math.sign(v) * r, C = [(P[0] + Q[0]) / 2 + nx * k, (P[1] + Q[1]) / 2 + ny * k];
    return { c: C, r, u0: Math.atan2(P[1] - C[1], P[0] - C[0]), u: 4 * Math.atan(v) };
  }
  /** Obrys s oblouky → lomená čára; krok ve stupních. Stejný oblouk z obou stran dá stejné body. */
  function zOblouku(ob, krok = 5) {
    const R = []; ob.forEach((p, i) => { R.push([p[0], p[1]]); if (!p[2]) return; const q = ob[(i + 1) % ob.length], A = oblouk(p, q, p[2]), m = Math.max(2, 2 * Math.ceil(Math.abs(A.u) / (krok * Math.PI / 180) / 2 - 1e-9)); for (let j = 1; j < m; j++) { const u = A.u0 + A.u * j / m; R.push([A.c[0] + A.r * Math.cos(u), A.c[1] + A.r * Math.sin(u)]); } });
    return R;
  }
  const kr = (r, ob, dal) => Object.assign({ r: L.indexOf(r), o: ob.map(q => [q[0], q[1], q[2] || 0]), b: zOblouku(ob) }, dal);
  const V90 = Math.SQRT2 - 1;   // vyboulení čtvrtkruhu
  /** Dílek Opilcovy cesty 4 × 4 v poli (x, y): čtvrtkruh o poloměru 3 v rohu k (0 vlevo nahoře, dál po směru hodin). */
  function dilek(x, y, k, kruhR, zbytek) {
    const ot = ob => { let R = ob; for (let i = 0; i < k; i++) R = R.map(([a, b, v]) => [4 - b, a, v]); return R.map(([a, b, v]) => [x + a, y + b, v]); };
    return [kr(kruhR, ot([[0, 0], [3, 0, V90], [0, 3]])), kr(zbytek, ot([[3, 0], [4, 0], [4, 4], [0, 4], [0, 3, -V90]]))];
  }
  /** Mřížka dílků: 'T1' = tmavý podklad se světlým čtvrtkruhem v rohu 1, 's1' = opačně. */
  const cesta = R => R.flatMap((ra, y) => ra.split(' ').flatMap((t, x) => dilek(4 * x, 4 * y, +t[1], t[0] === 'T' ? 'a' : 'b', t[0] === 'T' ? 'b' : 'a')));
  const naKruhu = (cx, cy, r, st, v) => [cx + r * Math.cos(st * Math.PI / 180), cy + r * Math.sin(st * Math.PI / 180), v || 0];
  /** Talíř ze 16 klínů na čtverci 20 × 20. konec: 'kruh' | 'spicka' | 'listek'. */
  function talir(konec) {
    const N = 16, st = 360 / N, v = Math.tan(st * Math.PI / 720), r = 2, R = { kruh: 8, spicka: 7.4, listek: 7.2 }[konec], b = (q, u, w) => naKruhu(10, 10, q, u, w), D = [], obvod = [];
    for (let i = 0; i < N; i++) {
      const a = i * st, c = a + st, ven = konec === 'spicka' ? [b(R, a), b(8.8, a + st / 2)] : [b(R, a, konec === 'kruh' ? v : 0.72)]; obvod.push(...ven);
      D.push(kr('bcde'[i % 4], [b(r, a), ...ven, b(R, c), b(r, c, -v)]));
    }
    // podklad: čtverec a pozpátku obvod talíře, spojené čárou nulové šířky
    const zp = [obvod[0], ...obvod.slice(1).reverse(), obvod[0]].map((q, i, P) => [q[0], q[1], i < P.length - 1 ? -(obvod[obvod.length - 1 - i][2]) : 0]);
    return [kr('a', [[20, 10], [20, 20], [0, 20], [0, 0], [20, 0], [20, 10], ...zp], { podklad: true }), ...D, kr('f', Array.from({ length: N }, (_, i) => b(r, i * st, v)))];
  }
  function vejir() {   // střed v pravém dolním rohu, 8 klínů, poloměry podle Quilter's Cache
    const N = 8, st = 90 / N, v = Math.tan(st * Math.PI / 720), r = 7, R = 18, b = (q, u, w) => naKruhu(20, 20, q, u, w), D = [];
    for (let i = 0; i < N; i++) { const a = 180 + i * st, c = a + st; D.push(kr('bcde'[i % 4], [b(r, a), b(R, a, v), b(R, c), b(r, c, -v)])); }
    const O = i => b(R, 270 - i * st, i < N ? -v : 0); return [kr('a', [[0, 0], [20, 0], ...Array.from({ length: N + 1 }, (_, i) => O(i)), [0, 20]]), ...D, kr('f', [[20, 20], ...Array.from({ length: N + 1 }, (_, i) => b(r, 180 + i * st, i < N ? v : 0))])];
  }
  /** Pomerančová slupka: ve čtvrtině 2 × 2 čočka po úhlopříčce mezi dvěma čtvrtkruhy. */
  const slupka = () => [0, 1, 2, 3].flatMap(k => { const ot = ob => { let R = ob; for (let i = 0; i < k; i++) R = R.map(([a, b, v]) => [4 - b, a, v]); return R; }; return [kr('b', ot([[0, 0, V90], [2, 2, V90]])), kr('a', ot([[0, 0], [2, 0], [2, 2, -V90]])), kr('a', ot([[0, 0, -V90], [2, 2], [0, 2]]))]; });

  const R2 = Math.SQRT1_2, LM = 1 - R2, OKT = 1 - R2;   // Le Moyneho hvězda: strana rohu 1 − √½; pravidelný osmiúhelník ve čtverci má tentýž roh

  const S = {
    kniha: 'obsah české knihy o patchworku (Albatros Media)', srub: 'bargello.cz, patchwork-star.cz', husy: 'kunhutky.cz, bellus-gallery.com', boure: 'patchwork-aja.cz, patchwork-na-nachodsku.eu',
    tlapa: 'ireceptar.cz, kunhutky.cz', vetrnik: 'ireceptar.cz, kunhutky.cz', trik: 'kunhutky.cz, kniha Albatros Media', ohio: 'patchworkovysvet.cz, kniha Albatros Media', bellus: 'bellus-gallery.com', retez: 'patchworkbrno.webnode.cz', kaleid: 'patchwork-na-nachodsku.eu',
    opilec: 'lizadecor.com, patchwork-quilting.cz; „Opilcova stezka“ patchwork-na-nachodsku.eu', talir: 'patchwork-na-nachodsku.eu, patchwork-star.cz', vejir: 'patchwork-na-nachodsku.eu',
  };
  const Z = (klic, nazev, en, skupina, n, role, dily, dalsi) => Object.assign({ klic, nazev, en, skupina, n, role, dily, cz: 'preklad', zdroj: '' }, dalsi);
  const ma = (cz, zdroj) => ({ cz, zdroj });

  const BLOKY = [
    /* --- čtyřkové --- */
    Z('ctyri', 'Čtyři záplaty', 'Four Patch', 'ctyrka', 2, ['tmavá', 'světlá'], mriz(['a b', 'b a']), ma('jeden', S.bellus)),
    Z('sachovnice', 'Šachovnice', 'Checkerboard', 'ctyrka', 4, ['tmavá', 'světlá'], mriz(['a b a b', 'b a b a', 'a b a b', 'b a b a']), ma('zavedeny', S.kniha)),
    Z('vetrnik', 'Větrník', 'Pinwheel', 'ctyrka', 2, ['pozadí', 'lopatky'], mriz(['a\\b b/a', 'a/b b\\a']), ma('zavedeny', S.vetrnik)),
    Z('nadobi', 'Rozbité nádobí', 'Broken Dishes', 'ctyrka', 4, ['tmavá', 'světlá'], mriz(['a/b b\\a a/b b\\a', 'a\\b b/a a\\b b/a', 'a/b b\\a a/b b\\a', 'a\\b b/a a\\b b/a'])),
    Z('hodiny', 'Přesýpací hodiny', 'Hourglass', 'ctyrka', 2, ['tmavá', 'světlá'], ctvrt(0, 0, 2, 'abab')),
    Z('husy', 'Letící husy', 'Flying Geese', 'ctyrka', 4, ['pozadí', 'husy', 'husy 2'], [0, 1, 2, 3].flatMap(i => [...husa(0, i, 1, 's', i % 2 ? 'c' : 'b', 'a'), ...husa(2, i, 1, 's', i % 2 ? 'b' : 'c', 'a')]), ma('zavedeny', S.husy)),
    Z('holandan', 'Holanďanův hlavolam', 'Dutchman’s Puzzle', 'ctyrka', 4, ['pozadí', 'vnější husy', 'vnitřní husy'], ctyrikrat([...husa(0, 0, 1, 's', 'b', 'a'), ...husa(0, 1, 1, 's', 'c', 'a')], 4)),
    Z('zubata', 'Zubatá hvězda', 'Sawtooth Star', 'ctyrka', 4, ['pozadí', 'cípy', 'střed'], [...ctyrikrat([o('a', 0, 0, 1, 1), ...husa(1, 0, 1, 'j', 'a', 'b')], 4), o('c', 1, 1, 2, 2)], { jine: 'Evening Star' }),
    Z('kovadlina', 'Kovadlina', 'Anvil', 'ctyrka', 4, ['pozadí', 'kovadlina'], [...pul(0, 0, 2, '/', 'a', 'b'), ...pul(2, 2, 2, '/', 'b', 'a'), ...mriz(['. . a/b a', '. . b b/a', 'a/b b . .', 'a b/a . .'])]),
    Z('krize', 'Kříže a ztráty', 'Crosses and Losses', 'ctyrka', 4, ['pozadí', 'tmavá'], [...kridlo('b', 'a', 'a/b'), ...otoc(kridlo('b', 'a', 'a/b'), 4, 2), ...mriz(['. . a a\\b', '. . b\\a a', 'a a\\b . .', 'b\\a a . .'])]),
    Z('panna', 'Hlavolam staré panny', 'Old Maid’s Puzzle', 'ctyrka', 4, ['pozadí', 'velké trojúhelníky', 'malé trojúhelníky'], [...otoc(kridlo('b', 'a', 'a/b'), 4, 1), ...otoc(kridlo('b', 'a', 'a/b'), 4, 3), ...mriz(['a/c a . .', 'a c/a . .', '. . a/c a', '. . a c/a'])]),
    Z('ptaci', 'Ptáci ve vzduchu', 'Birds in the Air', 'ctyrka', 4, ['světlá', 'tmavá'], [...kridlo('b', 'a', 'a/b'), ...otoc(prebarvi(kridlo('b', 'a', 'a/b'), { a: 'b', b: 'a' }), 4, 1), ...otoc(kridlo('b', 'a', 'a/b'), 4, 2), ...otoc(prebarvi(kridlo('b', 'a', 'a/b'), { a: 'b', b: 'a' }), 4, 3)]),
    Z('jestrabi', 'Kroužící jestřábi', 'Hovering Hawks', 'ctyrka', 4, ['pozadí', 'vnitřní', 'vnější'], mriz(['a a\\b a\\c a', 'b\\a a a\\b a\\c', 'c\\a b\\a a a\\b', 'a c\\a b\\a a'])),
    Z('clay', 'Clayova volba', 'Clay’s Choice', 'ctyrka', 4, ['pozadí', 'lopatky', 'rohy'], mriz(['c a\\b a c', 'a b\\a a/b b/a', 'a/b b/a a\\b a', 'c a b\\a c'])),
    Z('motylek', 'Motýlek', 'Bow Tie', 'ctyrka', 4, ['pozadí', 'motýlek'], [o('b', 0, 0, 2, 2), o('b', 2, 2, 2, 2), p('a', 2, 0, 4, 0, 4, 2, 3, 2, 2, 1), p('b', 2, 1, 3, 2, 2, 2), p('a', 0, 2, 1, 2, 2, 3, 2, 4, 0, 4), p('b', 1, 2, 2, 2, 2, 3)]),
    Z('boure', 'Bouře na moři', 'Storm at Sea', 'ctyrka', 8, ['pozadí', 'kosočtverce a malé čtverce', 'rohy středu', 'střed'], [
      ...ctyrikrat(naSpicku(0, 0, 2, 'b', 'a'), 8), ...naSpicku(2, 2, 4, 'd', 'c'),
      ...ctyrikrat([p('b', 4, 0, 6, 1, 4, 2, 2, 1), p('a', 2, 0, 4, 0, 2, 1), p('a', 4, 0, 6, 0, 6, 1), p('a', 6, 1, 6, 2, 4, 2), p('a', 2, 1, 4, 2, 2, 2)], 8)], ma('zavedeny', S.boure)),
    Z('oklahoma', 'Cesta do Oklahomy', 'Road to Oklahoma', 'ctyrka', 4, ['pozadí', 'cesta', 'doplněk'], mriz(['b a\\b a c', 'b\\a a b a', 'a c a a\\b', 'b a b\\a b'])),
    /* --- devítkové --- */
    Z('devet', 'Devět záplat', 'Nine Patch', 'devitka', 3, ['tmavá', 'světlá'], mriz(['a b a', 'b a b', 'a b a']), ma('jeden', S.bellus)),
    Z('dvojdevet', 'Dvojitých devět záplat', 'Double Nine Patch', 'devitka', 9, ['pozadí', 'čtverečky', 'mezi čtverečky'], [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(i => { const x = (i % 3) * 3, y = Math.floor(i / 3) * 3; return i % 2 ? [o('a', x, y, 3, 3)] : mriz(['b c b', 'c b c', 'b c b'], x, y); })),
    Z('kun', 'Houpací kůň', 'Shoofly', 'devitka', 3, ['pozadí', 'rohy', 'střed'], mriz(['a/b a a\\b', 'a c a', 'b\\a a b/a']), Object.assign({ pozn: 'Některé prameny kreslí rohové trojúhelníky barevně obráceně.' }, ma('zavedeny', S.kniha))),
    Z('maselnice', 'Máselnice', 'Churn Dash', 'devitka', 6, ['pozadí', 'tmavá', 'střed'], [...ctyrikrat([...pul(0, 0, 2, '/', 'a', 'b'), o('a', 2, 0, 2, 1), o('b', 2, 1, 2, 1)], 6), o('c', 2, 2, 2, 2)], Object.assign({ jine: 'Monkey Wrench, Hole in the Barn Door' }, ma('zavedeny', S.kniha))),
    Z('ohio', 'Hvězda z Ohia', 'Ohio Star', 'devitka', 3, ['pozadí', 'cípy', 'střed'], mriz(['a +abab a', '+baba c +baba', 'a +abab a']), Object.assign({ jine: 'Variable Star' }, ma('zavedeny', S.ohio))),
    Z('pratelstvi', 'Hvězda přátelství', 'Friendship Star', 'devitka', 3, ['pozadí', 'cípy', 'střed'], mriz(['a a\\b a', 'a/b c b/a', 'a b\\a a']), ma('zavedeny', S.kniha)),
    Z('trik', 'Karetní trik', 'Card Trick', 'devitka', 6, ['pozadí', 'karta 1', 'karta 2', 'karta 3', 'karta 4'], [
      ...pul(0, 0, 2, '/', 'a', 'b'), ...pul(4, 0, 2, '\\', 'a', 'c'), ...pul(0, 4, 2, '\\', 'e', 'a'), ...pul(4, 4, 2, '/', 'd', 'a'), ...ctvrt(2, 2, 2, 'cdeb'),
      p('a', 2, 0, 4, 0, 3, 1), p('b', 2, 0, 3, 1, 2, 2), p('c', 4, 0, 4, 2, 2, 2), p('c', 4, 2, 6, 2, 5, 3), p('a', 6, 2, 6, 4, 5, 3), p('d', 4, 2, 6, 4, 4, 4),
      p('d', 4, 4, 4, 6, 3, 5), p('a', 4, 6, 2, 6, 3, 5), p('e', 2, 4, 4, 4, 2, 6), p('e', 0, 4, 1, 3, 2, 4), p('a', 0, 2, 1, 3, 0, 4), p('b', 0, 2, 2, 2, 2, 4)], ma('zavedeny', S.trik)),
    Z('jakob', 'Jákobův žebřík', 'Jacob’s Ladder', 'devitka', 6, ['světlá', 'čtverečky', 'trojúhelníky'], [...[[0, 0], [4, 0], [2, 2], [0, 4], [4, 4]].flatMap(([x, y]) => mriz(['b a', 'a b'], x, y)), ...pul(2, 0, 2, '\\', 'c', 'a'), ...pul(0, 2, 2, '\\', 'a', 'c'), ...pul(4, 2, 2, '\\', 'c', 'a'), ...pul(2, 4, 2, '\\', 'a', 'c')]),
    Z('javor', 'Javorový list', 'Maple Leaf', 'devitka', 3, ['pozadí', 'list'], [...mriz(['a a\\b a\\b', 'b\\a b b', 'b\\a b .']), p('b', 2, 2, 2.25, 2, 3, 2.75, 3, 3, 2.75, 3, 2, 2.25), p('a', 2.25, 2, 3, 2, 3, 2.75), p('a', 2, 2.25, 2.75, 3, 2, 3)]),
    Z('recky', 'Řecký kříž', 'Greek Cross', 'devitka', 6, ['rohy a kříž', 'světlý pás', 'střed'], [...ctyrikrat([...pul(0, 0, 2, '/', 'a', 'b'), o('b', 2, 0, 2, 1), o('a', 2, 1, 2, 1)], 6), o('c', 2, 2, 2, 2)]),
    Z('kamen', 'Valící se kámen', 'Rolling Stone', 'devitka', 6, ['tmavá', 'světlá'], [...ctyrikrat([...naSpicku(0, 0, 2, 'b', 'a'), o('b', 2, 0, 2, 1), o('a', 2, 1, 2, 1)], 6), o('b', 2, 2, 2, 2)]),
    Z('zena', 'Svéhlavá žena', 'Contrary Wife', 'devitka', 3, ['čtverce', 'tmavá', 'světlá'], mriz(['a c/b a', 'c/b a b/c', 'a b/c a'])),
    Z('osmicipa', 'Osmicípá hvězda', 'Eight Pointed Star', 'devitka', 3, ['pozadí', 'cípy', 'střed'], [...ctyrikrat([o('a', 0, 0, 1, 1), p('a', 1, 0, 2, 0, 1.5, 1), p('b', 1, 0, 1.5, 1, 1, 1), p('b', 2, 0, 2, 1, 1.5, 1)], 3), o('c', 1, 1, 1, 1)], Object.assign({ pozn: 'Tvar podle Quilter’s Cache. Názvem Eight Pointed Star se označují i jiné osmicípé bloky.' }, ma('zavedeny', S.kniha))),
    Z('kralovna', 'Královna prérie', 'Prairie Queen', 'devitka', 6, ['pozadí', 'tmavá', 'střed'], [...ctyrikrat([...pul(0, 0, 2, '/', 'a', 'b'), ...mriz(['a b', 'b c'], 2, 0)], 6), o('c', 2, 2, 2, 2)]),
    Z('koulovacka', 'Sněhová koule', 'Snowball', 'devitka', 3, ['koule', 'rohy'], [p('a', 1, 0, 2, 0, 3, 1, 3, 2, 2, 3, 1, 3, 0, 2, 0, 1), ...ctyrikrat([p('b', 0, 0, 1, 0, 0, 1)], 3)], { pozn: 'S rohy na třetinu navazuje na Devět záplat.' }),
    /* --- pětkové --- */
    Z('sestra', 'Sestřina volba', 'Sister’s Choice', 'petka', 5, ['pozadí', 'hvězda a kříž'], mriz(['a a/b b a\\b a', 'a/b a b a a\\b', 'b b a b b', 'b\\a a b a b/a', 'a b\\a b b/a a'])),
    Z('babicka', 'Babiččina volba', 'Grandmother’s Choice', 'petka', 5, ['pozadí', 'tmavá'], [...ctyrikrat([...kridlo('b', 'a', 'b'), o('a', 2, 0, 1, 2)], 5), o('b', 2, 2, 1, 1)]),
    Z('podstavec', 'Podstavec na dort', 'Cake Stand', 'ctyrka', 4, ['pozadí', 'podstavec', 'dort'], [...mriz(['a a\\b a\\b .', 'b\\a . . .', 'b\\a . . b/a', '. . b/a a']), ...pul(1, 1, 2, '/', 'c', 'b'), o('a', 3, 0, 1, 2), o('a', 0, 3, 2, 1)]),
    Z('dcera', 'Farmářova dcera', 'Farmer’s Daughter', 'petka', 5, ['pozadí', 'cípy 1', 'cípy 2', 'střed'], mriz(['a a\\b a a/c a', 'c\\a b\\c d c/b b/a', 'a d a d a', 'a/b b/c d c\\b a\\c', 'a c/a a b\\a a'])),
    Z('ovoce', 'Košík s ovocem', 'Fruit Basket', 'petka', 5, ['pozadí', 'ovoce', 'košík'], mriz(['a a\\b a\\b a/c a', 'b\\a a/b a/c a/c a', 'b\\a a/c a/c a/c a', 'a/c a/c a/c a/c c/a', 'a a a c/a a'])),
    Z('koruna', 'Kříž a koruna', 'Cross and Crown', 'petka', 5, ['pozadí', 'koruna', 'střed'], [...ctyrikrat([o('a', 0, 0, 1, 1), p('b', 2, 0, 2, 2, 0, 2), p('a', 1, 0, 2, 0, 1.5, 0.5), p('b', 1, 0, 1.5, 0.5, 1, 1), p('b', 0, 1, 1, 1, 0.5, 1.5), p('a', 0, 1, 0.5, 1.5, 0, 2), o('a', 2, 0, 1, 2)], 5), o('c', 2, 2, 1, 1)]),
    Z('krabicka', 'Čertík v krabičce', 'Jack in the Box', 'petka', 5, ['trojúhelníky', 'kříž', 'střížky'], [...ctyrikrat([...mriz(['a/c a\\c', 'c\\a c\\a']), o('b', 2, 0, 1, 2)], 5), o('a', 2, 2, 1, 1)]),
    Z('retez2a', 'Dvojitý irský řetěz A', 'Double Irish Chain, block A', 'petka', 5, ['řetěz', 'okraj řetězu', 'pozadí'], mriz(['a b c b a', 'b a b a b', 'c b a b c', 'b a b a b', 'a b c b a']), Object.assign({ pozn: 'Patří k bloku B, střídají se jako šachovnice.' }, ma('jeden', S.retez))),
    Z('retez2b', 'Dvojitý irský řetěz B', 'Double Irish Chain, block B', 'petka', 5, ['pozadí', 'okraj řetězu'], [o('b', 0, 0, 1, 1), o('a', 1, 0, 3, 1), o('b', 4, 0, 1, 1), o('a', 0, 1, 5, 3), o('b', 0, 4, 1, 1), o('a', 1, 4, 3, 1), o('b', 4, 4, 1, 1)], Object.assign({ pozn: 'Patří k bloku A, střídají se jako šachovnice.' }, ma('jeden', S.retez))),
    /* --- sedmičkové --- */
    Z('tlapa', 'Medvědí tlapa', 'Bear’s Paw', 'sedmicka', 7, ['pozadí', 'tlapa', 'střed'], [...ctyrikrat([...mriz(['a a/b a/b', 'a/b . .', 'a/b . .']), o('b', 1, 1, 2, 2), o('a', 3, 0, 1, 3)], 7), o('c', 3, 3, 1, 1)], ma('zavedeny', S.tlapa)),
    Z('lincoln', 'Lincolnova tribuna', 'Lincoln’s Platform', 'sedmicka', 7, ['pozadí', 'tmavá'], [...ctyrikrat([...mriz(['b a b', 'a . .', 'b . .']), ...pul(1, 1, 2, '/', 'a', 'b'), o('a', 3, 0, 1, 3)], 7), o('b', 3, 3, 1, 1)]),
    Z('slepice', 'Slepice a kuřata', 'Hens and Chickens', 'sedmicka', 7, ['pozadí', 'tmavá'], [...ctyrikrat([...mriz(['a/b a/b a/b', 'a/b . .', 'a/b . .']), o('a', 1, 1, 2, 2), o('b', 3, 0, 1, 3)], 7), o('a', 3, 3, 1, 1)], { pozn: 'Varianta podle Quilter’s Cache (Hens and Chickens Variation).' }),
    Z('holubice', 'Holubice v okně', 'Dove in the Window', 'sedmicka', 7, ['světlá', 'tmavá', 'kříž', 'střed'], [...ctyrikrat([...mriz(['b a/b .', 'a/b . .', '. . .']), p('b', 3, 0, 3, 3, 0, 3), p('a', 2, 0, 3, 0, 2, 1), p('a', 1, 1, 2, 1, 1, 2), p('a', 0, 2, 1, 2, 0, 3), o('c', 3, 0, 1, 3)], 7), o('d', 3, 3, 1, 1)]),
    Z('retez3a', 'Trojitý irský řetěz A', 'Triple Irish Chain, block A', 'sedmicka', 7, ['řetěz', 'druhá řada', 'třetí řada', 'pozadí'], mriz(['a b c d c b a', 'b a b c b a b', 'c b a b a b c', 'd c b a b c d', 'c b a b a b c', 'b a b c b a b', 'a b c d c b a']), Object.assign({ pozn: 'Patří k bloku B, střídají se jako šachovnice.' }, ma('jeden', S.retez))),
    Z('retez3b', 'Trojitý irský řetěz B', 'Triple Irish Chain, block B', 'sedmicka', 7, ['pozadí', 'druhá řada', 'třetí řada'], [...[0, 6].flatMap(y => [o('b', 0, y, 1, 1), o('c', 1, y, 1, 1), o('a', 2, y, 3, 1), o('c', 5, y, 1, 1), o('b', 6, y, 1, 1)]), ...[1, 5].flatMap(y => [o('c', 0, y, 1, 1), o('a', 1, y, 5, 1), o('c', 6, y, 1, 1)]), o('a', 0, 2, 7, 3)], Object.assign({ pozn: 'Patří k bloku A, střídají se jako šachovnice.' }, ma('jeden', S.retez))),
    /* --- od středu --- */
    Z('srub', 'Srub', 'Log Cabin', 'stred', 8, ['střed', 'světlá 1', 'světlá 2', 'světlá 3', 'tmavá 1', 'tmavá 2', 'tmavá 3'], srub(2, 3, (k, i) => (i < 2 ? 'bcd' : 'efg')[k]), ma('zavedeny', S.srub)),
    Z('schody', 'Schody k soudu', 'Courthouse Steps', 'stred', 8, ['střed', 'světlá', 'tmavá'], [o('a', 3, 3, 2, 2), ...[2, 1, 0].flatMap(i => { const d = 8 - 2 * i; return [o('b', i + 1, i, d - 2, 1), o('b', i + 1, 7 - i, d - 2, 1), o('c', i, i, 1, d), o('c', 7 - i, i, 1, d)]; })]),
    Z('kominy', 'Komíny a základní kameny', 'Chimneys and Cornerstones', 'stred', 8, ['střed a rohy', 'světlá', 'tmavá'], [o('a', 3, 3, 2, 2), ...[2, 1, 0].flatMap(i => { const r = i === 1 ? 'c' : 'b', d = 6 - 2 * i; return [o(r, i + 1, i, d, 1), o(r, i + 1, 7 - i, d, 1), o(r, i, i + 1, 1, d), o(r, 7 - i, i + 1, 1, d), o('a', i, i, 1, 1), o('a', 7 - i, i, 1, 1), o('a', i, 7 - i, 1, 1), o('a', 7 - i, 7 - i, 1, 1)]; })]),
    Z('ekonomik', 'Čtverec ve čtverci', 'Economy', 'stred', 4, ['střed', 'světlá', 'tmavá'], [o('a', 1, 1, 2, 2), ...ctyrikrat([p('b', 1, 1, 2, 0, 3, 1), p('c', 0, 0, 2, 0, 0, 2)], 4)], { jine: 'Square in a Square' }),
    Z('hlemyzd', 'Hlemýždí stopa', 'Snail’s Trail', 'stred', 8, ['tmavá', 'světlá'], [o('a', 3, 3, 1, 1), o('b', 4, 3, 1, 1), o('a', 4, 4, 1, 1), o('b', 3, 4, 1, 1),
      ...[['a', 3, 3, 5, 3, 4, 2], ['b', 5, 3, 5, 5, 6, 4], ['a', 5, 5, 3, 5, 4, 6], ['b', 3, 5, 3, 3, 2, 4], ['a', 4, 2, 6, 4, 6, 2], ['b', 6, 4, 4, 6, 6, 6], ['a', 4, 6, 2, 4, 2, 6], ['b', 2, 4, 4, 2, 2, 2], ['a', 6, 2, 6, 6, 8, 4], ['b', 6, 6, 2, 6, 4, 8], ['a', 2, 6, 2, 2, 0, 4], ['b', 2, 2, 6, 2, 4, 0], ['a', 8, 4, 4, 8, 8, 8], ['b', 4, 8, 0, 4, 0, 8], ['a', 0, 4, 4, 0, 0, 0], ['b', 4, 0, 8, 4, 8, 0]].map(q => p(...q))], { jine: 'Monkey Wrench' }),
    /* --- pruhy a ostatní --- */
    Z('prazce', 'Železniční pražce', 'Rail Fence', 'ostatni', 6, ['pruh 1', 'pruh 2', 'pruh 3'], [...[0, 1, 2].map(i => o('abc'[i], 0, i, 3, 1)), ...[0, 1, 2].map(i => o('abc'[i], 3 + i, 0, 1, 3)), ...[0, 1, 2].map(i => o('abc'[i], i, 3, 1, 3)), ...[0, 1, 2].map(i => o('abc'[i], 3, 3 + i, 3, 1))], ma('zavedeny', S.kniha)),
    Z('rimsky', 'Římské pruhy', 'Roman Stripe', 'ostatni', 4, ['plocha', 'pruh 1', 'pruh 2', 'pruh 3', 'pruh 4'], [p('a', 0, 0, 4, 4, 0, 4), p('b', 0, 0, 1, 0, 4, 3, 4, 4), p('c', 1, 0, 2, 0, 4, 2, 4, 3), p('d', 2, 0, 3, 0, 4, 1, 4, 2), p('e', 3, 0, 4, 0, 4, 1)]),
    Z('jezero', 'Paní z jezera', 'Lady of the Lake', 'petka', 5, ['zuby světlé', 'zuby a tmavá půlka', 'světlá půlka'], [...mriz(['a/b a/b a/b a/b a/b', 'a/b . . . a/b', 'a/b . . . a/b', 'a/b . . . a/b', 'a/b a/b a/b a/b a/b']), ...pul(1, 1, 3, '/', 'c', 'b')]),
    Z('lemoyne', 'Le Moyneho hvězda', 'LeMoyne Star', 'ostatni', 1, ['pozadí', 'cípy 1', 'cípy 2'], [...ctyrikrat([p('b', 0.5, 0.5, 0.5, R2 - 0.5, R2, 0, R2, LM), p('c', 0.5, 0.5, LM, LM, LM, 0, 0.5, R2 - 0.5), o('a', 0, 0, LM, LM), p('a', LM, 0, R2, 0, 0.5, R2 - 0.5)], 1)], Object.assign({ pozn: 'Rohové čtverce a krajní trojúhelníky se vsazují.' }, ma('zavedeny', S.kniha))),
    Z('kaleidoskop', 'Kaleidoskop', 'Kaleidoscope', 'ostatni', 1, ['klíny 1', 'klíny 2', 'rohy'], ctyrikrat([p('c', 0, 0, OKT, 0, 0, OKT), p('a', OKT, 0, R2, 0, 0.5, 0.5), p('b', R2, 0, 1, OKT, 0.5, 0.5)], 1), ma('jeden', S.kaleid)),
    Z('civka', 'Cívka', 'Spool', 'ostatni', 4, ['pozadí', 'cívka', 'nit'], [p('b', 0, 0, 4, 0, 3, 1, 1, 1), p('b', 0, 4, 1, 3, 3, 3, 4, 4), p('a', 0, 0, 1, 1, 1, 3, 0, 4), p('a', 4, 0, 4, 4, 3, 3, 3, 1), o('c', 1, 1, 2, 2)], { pozn: 'Šikmé rohy se vsazují.' }),
    Z('okna', 'Podkrovní okna', 'Attic Windows', 'ostatni', 3, ['výhled', 'parapet', 'ostění'], [o('a', 0, 0, 2, 2), p('b', 0, 2, 2, 2, 3, 3, 0, 3), p('c', 2, 0, 3, 0, 3, 3, 2, 2)], { pozn: 'Šikmý roh pod oknem se vsazuje.' }),
    Z('skola', 'Školní budova', 'Schoolhouse', 'ostatni', 8, ['obloha', 'dům', 'střecha', 'okna a dveře', 'komín'], [
      o('a', 0, 0, 1.5, 0.5), o('e', 1.5, 0, 1.5, 0.5), o('a', 3, 0, 5, 0.5), p('a', 0, 0.5, 1.5, 0.5, 0, 3), p('b', 1.5, 0.5, 3, 3, 0, 3), p('c', 1.5, 0.5, 6.5, 0.5, 8, 3, 3, 3), p('a', 6.5, 0.5, 8, 0.5, 8, 3),
      o('b', 0, 3, 3, 1), o('b', 0, 4, 1, 4), o('d', 1, 4, 1, 4), o('b', 2, 4, 1, 4), o('b', 3, 3, 5, 1), o('b', 3, 4, 1, 3), o('d', 4, 4, 1, 3), o('b', 5, 4, 1, 3), o('d', 6, 4, 1, 3), o('b', 7, 4, 1, 3), o('b', 3, 7, 5, 1)], { jine: 'Little Red Schoolhouse' }),
    Z('plny', 'Plný blok', 'Plain block', 'ostatni', 1, ['látka'], [o('a', 0, 0, 1, 1)], { pozn: 'Celistvý čtverec, střídá se s jiným blokem. Není to tradiční název.' }),
    Z('pulka', 'Půlený čtverec', 'Half-Square Triangle', 'ostatni', 1, ['světlá', 'tmavá'], pul(0, 0, 1, '/', 'a', 'b'), { pozn: 'Základní dílek mnoha bloků. Samotný se skládá do obrazců otáčením.' }),
    /* --- s oblouky --- */
    Z('dilek', 'Dílek Opilcovy cesty', 'Drunkard’s Path unit', 'oblouk', 4, ['pozadí', 'čtvrtkruh'], dilek(0, 0, 0, 'b', 'a'), Object.assign({ pozn: 'Otáčením dílků vznikne mnoho různých vzorů. Poloměr je tři čtvrtiny strany, v jiných předlohách bývá i menší.' }, ma('zavedeny', S.opilec))),
    Z('opilec', 'Opilcova cesta', 'Drunkard’s Path', 'oblouk', 16, ['světlá', 'tmavá'], cesta(['T1 s3 s2 T2', 's1 T3 T0 s0', 's2 T2 T1 s3', 'T0 s0 s1 T3']), Object.assign({ jine: 'Solomon’s Puzzle, Rocky Road to Dublin', pozn: 'Rozložení podle Ruth Finleyové (1929). Poměr čtvrtkruhu ke čtverci se v předlohách liší.' }, ma('zavedeny', S.opilec))),
    Z('kolem', 'Kolem světa', 'Around the World', 'oblouk', 16, ['pozadí', 'čtvrtkruhy'], cesta(['s0 s3 s2 s1', 's1 s2 s3 s0', 's2 s1 s0 s3', 's3 s0 s1 s2']), { pozn: 'Podle Carrie Hallové (1935), ze stejných dílků jako Opilcova cesta.' }),
    Z('klady', 'Padající klády', 'Falling Timber', 'oblouk', 16, ['světlá', 'tmavá'], cesta(['T3 s3 s2 T2', 's1 T1 T0 s0', 's2 T2 T3 s3', 'T0 s0 s1 T1']), { pozn: 'Podle Carrie Hallové (1935), ze stejných dílků jako Opilcova cesta.' }),
    Z('divsveta', 'Div světa', 'Wonder of the World', 'oblouk', 16, ['světlá', 'tmavá'], cesta(['s2 s3 s2 s3', 's1 T3 T0 s0', 's2 T2 T1 s3', 's1 s0 s1 s0']), { pozn: 'Podle Carrie Hallové (1935). Stejné rozložení ve více barvách se jmenuje Fool’s Puzzle.' }),
    Z('slupka', 'Pomerančová slupka', 'Orange Peel', 'oblouk', 4, ['pozadí', 'slupky'], slupka(), { jine: 'Lafayette Orange Peel, Melon Patch', pozn: 'Vyšla v katalogu Ladies Art Company v roce 1897. Špičky slupek jsou ostré, často se proto našívají.' }),
    Z('talir', 'Drážďanský talíř', 'Dresden Plate', 'oblouk', 20, ['podklad', 'klíny 1', 'klíny 2', 'klíny 3', 'klíny 4', 'střed'], talir('kruh'), Object.assign({ pozn: 'Talíř ze 16 klínů se sešije zvlášť a našije na celý čtverec podkladu.' }, ma('zavedeny', S.talir))),
    Z('talirspic', 'Drážďanský talíř se špičkami', 'Dresden Plate, pointed', 'oblouk', 20, ['podklad', 'klíny 1', 'klíny 2', 'klíny 3', 'klíny 4', 'střed'], talir('spicka'), Object.assign({ pozn: 'Talíř ze 16 klínů se sešije zvlášť a našije na celý čtverec podkladu.' }, ma('zavedeny', S.talir))),
    Z('talirlist', 'Drážďanský talíř s lístky', 'Dresden Plate, rounded', 'oblouk', 20, ['podklad', 'klíny 1', 'klíny 2', 'klíny 3', 'klíny 4', 'střed'], talir('listek'), Object.assign({ pozn: 'Talíř ze 16 klínů se sešije zvlášť a našije na celý čtverec podkladu.' }, ma('zavedeny', S.talir))),
    Z('vejir', 'Babiččin vějíř', 'Grandmother’s Fan', 'oblouk', 20, ['pozadí', 'klíny 1', 'klíny 2', 'klíny 3', 'klíny 4', 'střed'], vejir(), Object.assign({ pozn: 'Počet klínů se v předlohách liší, bývá jich pět až osm.' }, ma('jeden', S.vejir))),
  ];
  const SKUPINY = { ctyrka: 'Čtyřkové', devitka: 'Devítkové', petka: 'Pětkové', sedmicka: 'Sedmičkové', stred: 'Od středu', oblouk: 'S oblouky', ostatni: 'Pruhy a ostatní' };
  const najdi = k => BLOKY.find(b => b.klic === k);
  const API = { BLOKY, SKUPINY, najdi, stavebnice: { p, o, pul, ctvrt, husa, naSpicku, mriz, otoc, ctyrikrat }, oblouk, zOblouku };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.PATCH_BLOKY = API;
})();
