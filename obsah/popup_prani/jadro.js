/* popup_prani/jadro.js – vyskakovací přání z jednoho listu: řezy a přehyby rovnoběžné s hřbetem. Bez DOM, i v node.
   Souřadnice listu: x podél hřbetu, y = 0 hřbet, y > 0 zadní strana, y < 0 přední (podlaha).
   Každá ploška leží buď svisle (typ u, hloubka k), nebo vodorovně (typ v, výška k); bod listu má vždy výška − hloubka = y,
   takže se přání při každém úhlu otevření složí samo a nic se nenatahuje. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const tr = s => (!uzel && typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR, F = uzel ? require('../vlocky/jadro.js') : window.VLOCKY, T = uzel ? require('../papir2d/pismo.js') : window.PAPIR_PISMO;
  const TVARY = { zadny: 'nic', krabice: 'kvádr', schody: 'schody', dum: 'dům', srdce: 'srdce', hvezda: 'hvězda', stromecek: 'stromeček', snehulak: 'sněhulák', andel: 'andílek', kocka: 'kočka', kytka: 'kytička', domek: 'chaloupka', dort: 'dort se svíčkami', napis: 'nápis' };
  const R = Q.obdelnik;
  /** Průsek oblasti vodorovnou přímkou: [[x1, x2], …]. */
  function prusek(O, y) { const x = []; for (const r of O) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y)) x.push(r[j][0] + (r[i][0] - r[j][0]) * (y - r[j][1]) / (r[i][1] - r[j][1])); x.sort((a, b) => a - b); const v = []; for (let i = 0; i + 1 < x.length; i += 2) v.push([x[i], x[i + 1]]); return v; }
  const spolecne = (A, B) => { const v = []; for (const a of A) for (const b of B) { const o = Math.max(a[0], b[0]), d = Math.min(a[1], b[1]); if (d - o > 0.15) v.push([o, d]); } return v; };

  /** Obrys (osa y = výška nad podlahou) doplní o rovnou patu a rovné vršky, kde se drží páskem u zadní stěny. */
  function osad(O, o) {
    const b = Q.obal(O), S = b[2] - b[0], vrch = x => { let m = -1; for (const r of O) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][0] > x) !== (r[j][0] > x)) m = Math.max(m, r[j][1] + (r[i][1] - r[j][1]) * (x - r[j][0]) / (r[i][0] - r[j][0])); return m; };
    const n = 80, pr = Array.from({ length: n }, (_, i) => b[0] + S * (i + 0.5) / n), h = pr.map(vrch), mx = Math.max(...h), W = Math.min(S, Math.max(o.pasek, S * 0.16)), col = [];
    const vys = pr.filter((_, i) => h[i] > mx - 0.35), c0 = (vys[0] + vys[vys.length - 1]) / 2;
    const zr = b[0] + b[2];   // dva souměrné vršky (srdce, uši)
    const levy = vys.filter(x => x < zr / 2 - W * 0.6), pravy = vys.filter(x => x > zr / 2 + W * 0.6);
    const st = a => (a[0] + a[a.length - 1]) / 2;
    if (levy.length && pravy.length && vrch(zr / 2) < mx - 1.5) col.push(st(levy), st(pravy)); else col.push(vys.length > n * 0.5 ? zr / 2 : c0);
    let V = O; const sl = [];
    for (const c of col) { const w = vys.length > n * 0.5 ? S : W, x1 = Math.max(b[0], c - w / 2), x2 = Math.min(b[2], c + w / 2); let d = mx; for (let i = 0; i <= 8; i++) d = Math.min(d, Math.max(0, vrch(x1 + 0.01 + (x2 - x1 - 0.02) * i / 8))); V = Q.sjednot(vne(V), [R(x1, Math.max(0, d - 1), x2 - x1, mx - Math.max(0, d - 1))]).concat([]); V = Q.rozdil(V, dirky(O)); sl.push([x1, x2, mx]); }
    const pata = prusek(V, 0.6).reduce((s, x) => s + x[1] - x[0], 0), chce = Math.min(S, Math.max(o.pasek * 1.2, S * 0.28));
    if (pata < chce) { const c = (() => { const u = prusek(V, 0.6); return u.length ? (u[0][0] + u[u.length - 1][1]) / 2 : zr / 2; })(); let y = 0.6; while (y < mx * 0.5 && prusek(V, y).reduce((s, x) => s + x[1] - x[0], 0) < chce) y += 0.5; V = Q.rozdil(Q.sjednot(vne(V), [R(c - chce / 2, 0, chce, y + 0.6)]), dirky(O)); }
    return { S: V, sl };
  }
  const vne = O => O.filter(r => Q.obsah(r) > 0), dirky = O => O.filter(r => Q.obsah(r) < 0);

  function obrysTvaru(v, o) {   // → [{S, sl}] ; x kolem 0, y nahoru
    const s = v.s, h = v.v;
    if (v.tvar === 'krabice') return [{ S: [R(-s / 2, 0, s, h)], sl: [[-s / 2, s / 2, h]] }];
    if (v.tvar === 'dum') {
      const st = h * 0.68, k = Math.max(o.pasek / 2, s * 0.12); let S = [[[-s / 2, 0], [s / 2, 0], [s / 2, st], [k, h], [-k, h], [-s / 2, st]]];
      const ok = []; const w = s * 0.2, vy = st * 0.3; for (const x of [-s * 0.32, s * 0.12]) ok.push(R(x, st * 0.52, w, vy)); if (s >= 26) S = Q.rozdil(S, ok.flatMap(r => { const b = Q.obal([r]), m = 0.6, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return [R(b[0], b[1], cx - m - b[0], cy - m - b[1]), R(cx + m, b[1], b[2] - cx - m, cy - m - b[1]), R(b[0], cy + m, cx - m - b[0], b[3] - cy - m), R(cx + m, cy + m, b[2] - cx - m, b[3] - cy - m)]; }));
      return [{ S, sl: [[-k, k, h]] }];
    }
    if (v.tvar === 'napis') {
      if (!o.font || !v.text.trim()) return [];
      const t = T.obrys(o.font, v.text.trim(), 100, 6), kx = Math.min(s / t.sirka, h / 100 * 1.6), ky = h / 100, V = []; let spod = 0;
      for (const z of t.znaky) {
        let O = Q.mapuj(z.O, (x, y) => [(x - t.sirka / 2) * kx, -y * ky]).map(r => r.reverse());   // osa y nahoru obrátí smysl
        O = Q.prunik(Q.odsad(O, 0.05), [R(-s, 0, 2 * s, 3 * h)]); const k = Q.kusy(O); if (!k.length) continue;
        if (k.length > 1) { const pl = k.map(q => Q.obal([q.obrys])).sort((a, b) => a[1] - b[1]); const sp = []; for (let i = 1; i < pl.length; i++) { const c = (pl[i][0] + pl[i][2]) / 2, w = Math.max(1.6, h * 0.09); sp.push(R(c - w / 2, pl[i - 1][3] - h * 0.12, w, pl[i][1] - pl[i - 1][3] + h * 0.2)); } O = Q.rozdil(Q.sjednot(vne(O), sp), dirky(O)); }
        const q = Q.kusy(O)[0], b = Q.obal([q.obrys]); if (b[3] - b[1] < h * 0.3) { spod++; continue; }
        V.push(osad([q.obrys, ...q.diry], { pasek: Math.min(o.pasek, (b[2] - b[0]) * 0.55) }));
      }
      return V;
    }
    if (v.tvar === 'dort') return [{ S: [R(-s / 2, 0, s, h)], sl: [[-s / 2, s / 2, h]] }];
    if (v.tvar === 'srdce') return [osad([Q.hladka([[0, 0], [s * 0.3, h * 0.33], [s * 0.5, h * 0.68], [s * 0.42, h * 0.93], [s * 0.25, h], [s * 0.08, h * 0.93], [0, h * 0.8], [-s * 0.08, h * 0.93], [-s * 0.25, h], [-s * 0.42, h * 0.93], [-s * 0.5, h * 0.68], [-s * 0.3, h * 0.33]], true, 8)], o)];
    if (v.tvar === 'hvezda') { const B = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1; return [r * Math.cos(a), r * Math.sin(a)]; }), b = Q.obal([B]); return [osad([B.map(([x, y]) => [(x - (b[0] + b[2]) / 2) / (b[2] - b[0]) * s, (y - b[1]) / (b[3] - b[1]) * h])], o)]; }
    const f = Q.kusy(Q.prunik(F.figurka(v.tvar, 62), [R(-31, -6, 62, 110)]))[0], O = [f.obrys, ...f.diry], b = Q.obal(O), m = Q.mapuj(O, (x, y) => [(x - (b[0] + b[2]) / 2) / (b[2] - b[0]) * s, (b[3] - y) / (b[3] - b[1]) * h]).map(r => r.reverse());
    return [osad(m, o)];
  }
  /** Prvky projektu → vrstvy {S, sl, h} v souřadnicích přání, odzadu dopředu. */
  function vrstvy(p, font) {
    const V = [], o = { pasek: p.pasek, font };
    ['v1', 'v2', 'v3', 'v4'].forEach((k, i) => {
      const v = p[k]; if (!v || v.tvar === 'zadny') return; const cx = p.sirka / 2 + v.x, mm = q => ({ prvek: i + 1, h: v.h, S: Q.mapuj(q.S, (x, y) => [x + cx, y]), sl: q.sl.map(c => [c[0] + cx, c[1] + cx, c[2]]) });
      if (v.tvar === 'schody') { const n = Math.max(2, Math.round(v.n)); for (let j = 0; j < n; j++) { const q = mm(obrysTvaru({ tvar: 'krabice', s: v.s, v: v.v * (n - j) / n }, o)[0]); q.h = v.h * (j + 1) / n; V.push(q); } return; }
      if (v.tvar === 'dort') {
        const n = 3; for (let j = 0; j < n; j++) { const q = mm(obrysTvaru({ tvar: 'krabice', s: v.s * (0.5 + 0.25 * j), v: v.v * (0.78 - 0.26 * j) }, o)[0]); q.h = v.h * (j + 1) / n; V.push(q); }
        const m = Math.max(1, Math.min(7, Math.round(v.n))), w = v.s * 0.46, sv = Math.min(4, w / m * 0.55); for (let j = 0; j < m; j++) { const x = cx + (j - (m - 1) / 2) * w / m; V.push({ prvek: i + 1, h: v.h * 0.16, por: v.h, S: [R(x - sv / 2, v.v * 0.78, sv, v.v * 0.22)], sl: [[x - sv / 2, x + sv / 2, v.v]] }); } return;
      }
      for (const q of obrysTvaru(v, o)) V.push(mm(q));
    });
    return V.map((q, i) => Object.assign(q, { i })).sort((a, b) => (a.por || a.h) - (b.por || b.h) || a.i - b.i);
  }
  /** Otevřené čáry minus oblast. */
  function odrezCary(C, O) {
    const CL = Q.CL, M = 1000, c = new CL.Clipper(), t = new CL.PolyTree(); if (!C.length) return [];
    c.AddPaths(C.map(r => r.map(b => ({ X: Math.round(b[0] * M), Y: Math.round(b[1] * M) }))), CL.PolyType.ptSubject, false); c.AddPaths(O.map(r => r.map(b => ({ X: Math.round(b[0] * M), Y: Math.round(b[1] * M) }))), CL.PolyType.ptClip, true);
    c.Execute(CL.ClipType.ctDifference, t, CL.PolyFillType.pftEvenOdd, CL.PolyFillType.pftNonZero); return CL.Clipper.OpenPathsFromPolyTree(t).map(r => r.map(b => [b.X / M, b.Y / M]));
  }

  function list(p, font) {
    const W = p.sirka, H = p.vyska, chyby = []; let otvory = 0;
    let D = [{ typ: 'u', k: 0, O: [R(0, 0, W, H)] }, { typ: 'v', k: 0, O: [R(0, -H, W, H)] }], C = [];
    for (const v of vrstvy(p, font)) {
      const N = [{ typ: 'u', k: v.h, O: Q.mapuj(v.S, (x, y) => [x, y - v.h]), prvek: v.prvek }];
      for (const [x1, x2, a] of v.sl) {
        // pásek končí na nejbližším prvku za ním; kde je jich pod páskem víc, má pásek různě dlouhé části
        const kr = [x1, x2], U = D.filter(d => d.typ === 'u' && d.k > 0 && d.k < v.h).map(d => ({ k: d.k, I: prusek(d.O, a - d.k + 0.05) }));
        for (const u of U) for (const c of u.I) for (const x of c) if (x > x1 + 0.3 && x < x2 - 0.3) kr.push(x);
        kr.sort((x, y) => x - y); const O = [];
        for (let i = 0; i + 1 < kr.length; i++) { if (kr[i + 1] - kr[i] < 0.02) continue; const st = (kr[i] + kr[i + 1]) / 2, b0 = Math.max(0, ...U.filter(u => u.I.some(c => c[0] < st && c[1] > st)).map(u => u.k)); O.push(R(kr[i], a - v.h, kr[i + 1] - kr[i], v.h - b0)); }
        N.push({ typ: 'v', k: a, O: O.length > 1 ? Q.sjednot(O) : O, prvek: v.prvek });
      }
      const cely = Q.sjednot(N.flatMap(d => vne(d.O)));
      otvory += dirky(N[0].O).reduce((a, r) => a - Q.obsah(r), 0);
      const b = Q.obal(cely); if (b[0] < 1.99 || b[2] > W - 1.99) chyby.push(['x', v.prvek]); if (Math.max(...v.sl.map(c => c[2])) > H - 2 || v.h > H - 2) chyby.push(['h', v.prvek]); if (Math.max(...v.sl.map(c => c[2])) + v.h > H) chyby.push(['z', v.prvek]);
      D = D.map(d => Object.assign(d, { O: Q.rozdil(d.O, cely) })).filter(d => d.O.length).concat(N);
      C = odrezCary(C, cely); for (const r of cely) C.push([...r, r[0]]); for (const r of dirky(N[0].O)) C.push([...r, r[0]]);
    }
    // přehyby: svislá a vodorovná ploška se stýkají právě na y = výška − hloubka
    const oh = [];
    for (const u of D) if (u.typ === 'u') for (const v of D) if (v.typ === 'v') { const y = v.k - u.k; for (const [s, q, z] of [['udoli', u, v], ['hora', v, u]]) for (const [a, b] of spolecne(prusek(q.O, y + 0.02), prusek(z.O, y - 0.02))) oh.push({ s, y, a, b, u, v }); }
    // souvislost: co nedrží přes přehyby u karty, vypadne
    const kus = D.flatMap(d => Q.kusy(d.O).map(k => ({ d, O: [k.obrys, ...k.diry], pl: k.plocha, sk: -1 })));
    const najdi = (d, x, y) => kus.find(k => k.d === d && Q.uvnitr(k.O, x, y)), sous = kus.map(() => new Set());
    for (const o of oh) { const x = (o.a + o.b) / 2, a = najdi(o.s === 'udoli' ? o.u : o.v, x, o.y + 0.02), b = najdi(o.s === 'udoli' ? o.v : o.u, x, o.y - 0.02); if (a && b) { sous[kus.indexOf(a)].add(kus.indexOf(b)); sous[kus.indexOf(b)].add(kus.indexOf(a)); } }
    const zac = kus.map((k, i) => i).filter(i => kus[i].d.k === 0 && !kus[i].d.prvek).sort((a, b) => kus[b].pl - kus[a].pl)[0], F0 = [zac]; kus[zac].sk = 0; while (F0.length) for (const j of sous[F0.pop()]) if (kus[j].sk < 0) { kus[j].sk = 0; F0.push(j); }
    const volne = kus.filter(k => k.sk < 0), drz = kus.filter(k => k.sk === 0);
    for (const k of volne) if (k.d.prvek && k.pl > 4) chyby.push(['v', k.d.prvek]);
    for (const u of D) if (u.prvek && u.typ === 'u' && u.O.length && !['hora', 'udoli'].every(s => oh.some(o => o.u === u && o.s === s))) chyby.push(['v', u.prvek]);
    const thin = 0.012, rezy = odrezCary(C, oh.map(o => R(o.a - thin, o.y - thin, o.b - o.a + 2 * thin, 2 * thin)));
    return { W, H, panely: drz.map(k => ({ typ: k.d.typ, k: k.d.k, O: k.O, prvek: k.d.prvek || 0 })), ohyby: oh, rezy: rezy.filter(r => r.length > 1), chyby, odpad: volne.reduce((s, k) => s + k.pl, otvory) };
  }
  /** Poloha plošky při úhlu otevření (rad): [počátek, obraz osy x, obraz osy y] pro souřadnice archu (y dolů, hřbet na ys). */
  function poloha(d, uhel, W, ys) {
    const u = [0, Math.sin(uhel), Math.cos(uhel)], v = [0, 0, 1], k = d.k;   // výška = y + k (u) · hloubka = k − y (v)
    if (d.typ === 'u') return [[-W / 2, u[1] * (ys + k) + v[1] * k, u[2] * (ys + k) + v[2] * k], [1, 0, 0], [0, -u[1], -u[2]]];
    return [[-W / 2, u[1] * k, u[2] * k + (k - ys)], [1, 0, 0], [0, 0, 1]];
  }
  function sestav(p, S) {
    const font = S && S.font, L = list(p, font), H = [], ZP = { x: ['sahá přes okraj přání', 'x'], h: ['je vyšší nebo hlubší než přání', 'v'], z: ['bude ze zavřeného přání koukat ven (výška + hloubka je víc než výška přání)', 'h'], v: ['nemá oporu nahoře i dole – zakrývá ho jiný prvek', 'x'] };
    const vid = new Set(); for (const [c, i] of L.chyby) { if (vid.has(c + i)) continue; vid.add(c + i); H.push({ uroven: 'varovani', text: `Prvek ${i} ${ZP[c][0]}.`, pole: [`v${i}.${ZP[c][1]}`] }); }
    if (['v1', 'v2', 'v3', 'v4'].some(k => p[k].tvar === 'napis') && !font) H.push({ uroven: 'info', text: 'Načítá se písmo pro nápis…' });
    if (!['v1', 'v2', 'v3', 'v4'].some(k => p[k].tvar !== 'zadny')) H.push({ uroven: 'info', text: 'Přání je zatím prázdné – vyberte tvar prvního prvku.', pole: ['v1.tvar'] });
    const archy = [], [fa, fb] = P.FORMATY[p.format] || P.FORMATY.A4, sir = p.sirka, vys = 2 * p.vyska, nas = sir > Math.min(fa, fb) - 4 && sir <= Math.max(fa, fb) - 4 && vys <= Math.min(fa, fb) - 4;
    const a = P.arch(p.format, nas, 'vnitřek přání – řezat a skládat'), x0 = (a.w - sir) / 2, ys = a.h / 2, f = O => Q.mapuj(O, (x, y) => [x + x0, ys - y]);
    if (sir > a.w - 2 || vys > a.h - 2) H.push({ uroven: 'varovani', text: `Rozložené přání ${Math.round(sir)} × ${Math.round(vys)} mm se nevejde na zvolený papír.`, pole: ['sirka', 'format'] });
    if (p.barvit) for (const d of L.panely) if (d.prvek || p.pozadi !== '#ffffff') a.prvky.push(P.tisk(P.oblast(f(d.O)), { vypln: d.prvek ? odstin(p[`v${d.prvek}`].barva, d.typ === 'v' ? 0.18 : 0) : p.pozadi, sila: 0 }));
    const T0 = p.text.split('\n').slice(0, 6); T0.forEach((t, i) => a.prvky.push(P.text(a.w / 2, ys + p.vyska - 8 - (T0.length - 1 - i) * p.velText * 1.35, t, p.velText, { kotva: 'middle', uziv: true, barva: p.barvaTextu })));
    a.prvky.push(P.rez(P.obdelnik(x0, ys - p.vyska, sir, vys)));
    for (const r of L.rezy) a.prvky.push(P.rez(P.lomena(f([r])[0])));
    for (const o of L.ohyby) a.prvky.push((o.s === 'hora' ? P.hora : P.udoli)(P.usecka(o.a + x0, ys - o.y, o.b + x0, ys - o.y)));
    archy.push(a);
    if (p.obalka) {
      const b = P.arch(p.format, nas, 'obal – přilepit zvenku'), m = p.presah, w = sir + 2 * m, h = vys + 2 * m;
      if (w > b.w || h > b.h) H.push({ uroven: 'varovani', text: 'Obal s přesahem se nevejde na papír – zmenšete přesah nebo přání.', pole: ['presah'] });
      if (p.barvit) b.prvky.push(P.tisk(P.obdelnik((b.w - w) / 2, (b.h - h) / 2, w, h), { vypln: p.barvaObalu, sila: 0 }));
      b.prvky.push(P.rez(P.obdelnik((b.w - w) / 2, (b.h - h) / 2, w, h)), P.udoli(P.usecka((b.w - w) / 2, b.h / 2, (b.w + w) / 2, b.h / 2)));
      if (p.nadpis) b.prvky.push(P.text(b.w / 2, b.h / 2 + h / 4 + p.velNadpis * 0.35, p.nadpis, p.velNadpis, { kotva: 'middle', uziv: true, barva: p.barvaTextu }));
      archy.push(b);
    }
    const nej = Math.max(0, ...L.panely.filter(d => d.prvek).map(d => d.k + (d.typ === 'u' ? 0 : 0)));
    return { archy, hlaseni: H, list: L, ys, x0, vysledky: [['Zavřené přání', `${Math.round(sir)} × ${Math.round(p.vyska)} mm`], ['Přehybů', String(L.ohyby.length), `${L.ohyby.filter(o => o.s === 'hora').length} od sebe, ${L.ohyby.filter(o => o.s === 'udoli').length} k sobě`], ['Vystoupí nejvýš', `${Math.round(nej)} mm`], ['Archů', String(archy.length)]] };
  }
  function odstin(h, k) { const n = parseInt(h.slice(1), 16), f = x => Math.round(k >= 0 ? x + (255 - x) * k : x * (1 + k)); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(x => f(x).toString(16).padStart(2, '0')).join(''); }
  const prv = o => Object.assign({ tvar: 'zadny', x: 0, s: 50, v: 45, h: 30, n: 4, text: 'AHOJ', barva: '#e8554e' }, o);
  const VYCHOZI = { sirka: 148, vyska: 105, v1: prv({ tvar: 'srdce', s: 70, v: 62, h: 34 }), v2: prv({ tvar: 'krabice', s: 24, v: 14, h: 52, x: -48, barva: '#f2b84b' }), v3: prv({ tvar: 'krabice', s: 24, v: 14, h: 52, x: 48, barva: '#f2b84b' }), v4: prv(), pasek: 8, format: 'A4', barvit: true, pozadi: '#ffffff', text: tr('S láskou'), velText: 8, barvaTextu: '#7a2f2b', obalka: true, presah: 3, barvaObalu: '#f6d5d0', nadpis: tr('Pro tebe'), velNadpis: 14, font: 'libsans' };
  const API = { TVARY, VYCHOZI, prv, list, poloha, sestav, odstin };
  if (uzel) module.exports = API; else window.POPUP = API;
})();
