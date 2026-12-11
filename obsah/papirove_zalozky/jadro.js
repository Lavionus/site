/* ============================================================
   papirove_zalozky/jadro.js – geometrie vystřihovaných záložek. Bez DOM.

     Z.sestav(p, extra) → model jedné záložky v mm:
        {druh, sirka, vyska, obrys, diry[], cesty[] (= obrys + diry, výplň evenodd),
         otevrene[] (řezy bez úbytku: jazýček, třásně), kresba[] (jen kreslit / rýhovat),
         pomocne[] (ohyby, značky magnetů), podlozka[]? (druhá vrstva), varovani[], info}
        extra.napis = {w, h, diry[], kresba[]} – obrysy nápisu v mm kolem středu (počítá je
        stránka na plátně, jádro je jen usadí; bez DOM by písmo nešlo změřit)
     Z.arch(p, o, extra, sada) → rozložení na listy (o = {papir:{w,h}, okraj}); sada = [{p, extra}]
     Z.slouceno(arch)   → všechny listy v jednom výkresu (SVG, DXF, náhled)
     Z.stl(model, o, trianguluj) → binární STL (3D tisk)
     Z.vlastniPata(v, pata) → vlastní silueta s osou přepočítanou na novou patu
     Z.nahodny(p)     → náhodná kombinace (rozměry zůstanou)
     Z.vychozi()      → výchozí parametry
     Z.VZORY          – vzory těla (papirove_zalozky/vzory.js)
     Z.MOTIVY         – siluety nahoře (papirove_zalozky/motivy.js)
     Z.PREDVOLBY      – hotové kombinace

   Záložka = tělo (pásek) ∪ silueta nahoře − otvory vzoru. Vzor se počítá
   v „zóně“ (tělo zmenšené o rám) a průnikem se do ní ořízne, takže rám
   zůstává vždy celý. Z výsledku se bere jen největší souvislý kus –
   co by po vystřižení vypadlo, se rovnou počítá jako otvor.

   Mnohoúhelníky přes Clipper (obsah/lib/clipper.min.js). Jednotky mm,
   počátek vlevo nahoře, osa y dolů.
   ============================================================ */
(function (koren) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const CL = uzel ? require('../lib/clipper.min.js') : koren.ClipperLib;
  const KR = uzel ? require('../krajky/jadro.js') : koren.KRAJKY;
  const Z = { VZORY: {}, MOTIVY: {}, KR };
  const TAU = Math.PI * 2;
  const mezi = (x, a, b) => Math.max(a, Math.min(b, x));
  const cislo = (x, v) => { x = +x; return isFinite(x) ? x : v; };

  /* ---------- Clipper ---------- */
  const SC = 1000;
  const doC = p => p.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) }));
  const zC = p => p.map(q => [q.X / SC, q.Y / SC]);
  const plochaZn = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return -s / 2; };
  const kladne = p => (plochaZn(p) < 0 ? p.slice().reverse() : p);   // stejná orientace jako vnější obrysy z Clipperu
  const NZ = () => CL.PolyFillType.pftNonZero;
  function operace(typ, a, b, strom) {
    const c = new CL.Clipper();
    a = (a || []).filter(q => q.length > 2); b = (b || []).filter(q => q.length > 2);
    if (a.length) c.AddPaths(a.map(doC), CL.PolyType.ptSubject, true);
    if (b.length) c.AddPaths(b.map(doC), CL.PolyType.ptClip, true);
    if (strom) {
      const t = new CL.PolyTree(); c.Execute(typ, t, NZ(), NZ());
      return CL.JS.PolyTreeToExPolygons(t).map(e => ({ obrys: zC(e.outer), diry: (e.holes || []).map(zC) }));
    }
    const r = new CL.Paths(); c.Execute(typ, r, NZ(), NZ());
    return r.map(zC).filter(q => q.length > 2);
  }
  const sjednot = a => operace(CL.ClipType.ctUnion, a);
  const rozdil = (a, b) => operace(CL.ClipType.ctDifference, a, b);
  const prunik = (a, b) => operace(CL.ClipType.ctIntersection, a, b);
  function tahy(cary, w, uzavrene) {   // čáry → plochy o šířce w (kulaté konce a spoje)
    cary = cary.filter(c => c.length > 1);
    if (!cary.length || !(w > 0)) return [];
    const o = new CL.ClipperOffset(2, 0.03 * SC);
    o.AddPaths(cary.map(doC), CL.JoinType.jtRound, uzavrene ? CL.EndType.etClosedLine : CL.EndType.etOpenRound);
    const r = new CL.Paths(); o.Execute(r, w / 2 * SC);
    return r.map(zC).filter(q => q.length > 2);
  }
  function odsad(polys, d, ostre) {    // zvětšení (+) / zmenšení (−) uzavřených ploch
    polys = polys.filter(q => q.length > 2);
    if (!polys.length) return [];
    if (!d) return polys;
    const o = new CL.ClipperOffset(3, 0.03 * SC);
    o.AddPaths(polys.map(doC), ostre ? CL.JoinType.jtMiter : CL.JoinType.jtRound, CL.EndType.etClosedPolygon);
    const r = new CL.Paths(); o.Execute(r, d * SC);
    return r.map(zC).filter(q => q.length > 2);
  }
  function cisti(polys, tol) {         // vyhodí zbytečně husté a skoro kolineární body
    const r = CL.Clipper.CleanPolygons(polys.map(doC), (tol || 0.02) * SC);
    return r.map(zC).filter(q => q.length > 2);
  }

  /* ---------- základní tvary ---------- */
  const elipsa = (cx, cy, rx, ry, n, uhel) => {
    const o = [], c = Math.cos(uhel || 0), s = Math.sin(uhel || 0);
    n = n || 40;
    for (let i = 0; i < n; i++) { const a = TAU * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a); o.push([cx + x * c - y * s, cy + x * s + y * c]); }
    return kladne(o);
  };
  const kruh = (cx, cy, r, n) => elipsa(cx, cy, r, r, n || Math.max(16, Math.min(64, Math.round(r * 6))));
  const obdelnik = (x0, y0, x1, y1) => kladne([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  const oblouk = (cx, cy, r, a0, a1, n) => {   // body na kružnici od a0 do a1 včetně krajů
    const o = []; n = n || Math.max(4, Math.ceil(Math.abs(a1 - a0) / 0.14));
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return o;
  };
  function bezier(a, c, b, n) {   // kvadratická, bez počátečního bodu
    const o = [];
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
    return o;
  }
  /* Hladká křivka body [x, y] nebo [x, y, 1] (1 = ostrý roh). Catmull–Rom;
     u ostrého bodu vychází tečna rovně k sousedovi. uzavrena = obrys. */
  function hladka(body, uzavrena, n) {
    n = n || 8;
    const N = body.length, o = [], B = i => body[uzavrena ? ((i % N) + N) % N : mezi(i, 0, N - 1)];
    const useku = uzavrena ? N : N - 1;
    for (let i = 0; i < useku; i++) {
      const p1 = B(i), p2 = B(i + 1);
      let p0 = B(i - 1), p3 = B(i + 2);
      if (p1[2] || (!uzavrena && i === 0)) p0 = [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
      if (p2[2] || (!uzavrena && i === N - 2)) p3 = [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
      o.push([p1[0], p1[1]]);
      if (p1[2] && p2[2]) continue;   // dva ostré body = úsečka
      for (let k = 1; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        o.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
      }
    }
    if (!uzavrena) o.push([body[N - 1][0], body[N - 1][1]]);
    return o;
  }
  const zrcadli = pul => {   // pravá polovina od osy nahoře po osu dole → celý obrys (osa x = 0)
    const o = pul.map(b => [b[0], b[1]]);
    for (let i = pul.length - 1; i >= 0; i--) if (Math.abs(pul[i][0]) > 1e-9) o.push([-pul[i][0], pul[i][1]]);
    return kladne(o);
  };
  const meze = polys => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of polys) for (const b of p) { x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[0]); y0 = Math.min(y0, b[1]); y1 = Math.max(y1, b[1]); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  };
  const posun = (polys, dx, dy) => polys.map(p => p.map(b => [b[0] + dx, b[1] + dy]));
  const otoc = (p, uhel, cx, cy) => { const c = Math.cos(uhel), s = Math.sin(uhel); cx = cx || 0; cy = cy || 0; return p.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
  const obvod = (p, otevrena) => { let s = 0; for (let i = otevrena ? 1 : 0, j = otevrena ? 0 : p.length - 1; i < p.length; j = i++) s += Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]); return s; };
  function bodUvnitr(polys, x, y) {   // sudá–lichá, stačí pro plochy z Clipperu (vnější + díry)
    let u = false;
    for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i], b = p[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) u = !u;
    }
    return u;
  }
  Z.G = { TAU, mezi, kladne, plochaZn, sjednot, rozdil, prunik, tahy, odsad, cisti, elipsa, kruh, obdelnik, oblouk, bezier, hladka, zrcadli, meze, posun, otoc, obvod, bodUvnitr };

  /* ---------- nabídky ---------- */
  Z.DRUHY = { pasek: '🔖 Pásek', roh: '📐 Rohová', preklad: '🧲 Přes hranu' };
  Z.VRCHY = { rovny: 'rovný se zaoblením', obly: 'půlkruh', oblouk: 'lomený oblouk', visacka: 'visačka (zkosené rohy)' };
  Z.KONCE = { rovny: 'rovný se zaoblením', obly: 'půlkruh', spicka: 'špička', praporek: 'praporek', sikmy: 'šikmý řez',
    obloucky: 'obloučky', zoubky: 'zoubky', ocas: 'dračí ocas', trasne: 'třásně' };
  Z.OKRAJE = { rovny: 'rovný', oblouky: 'obloučky', spicky: 'špičky', vlnky: 'vlnky', pikoty: 'obloučky s pikoty' };
  Z.SMERY = { nahoru: 'podél pásku, čte se zdola', dolu: 'podél pásku, čte se shora', vodorovne: 'napříč' };
  Z.STYLY_NAPISU = { vyrez: 'vyříznutý (s můstky)', kresba: 'jen nakreslený / rytý' };
  Z.ROZMERY = { '40x150': '40 × 150 mm (úzká)', '45x150': '45 × 150 mm', '50x180': '50 × 180 mm (velká)', '51x152': '2 × 6″ (51 × 152 mm)', '51x178': '2 × 7″ (51 × 178 mm)', '35x120': '35 × 120 mm (dětská)', '25x170': '25 × 170 mm (proužek)' };

  /* Vlastní silueta (obkreslený obrázek): {p: [obrysy], d: [otvory], pata} – souřadnice x, y střídavě
     v tisícinách výšky, osa pásku x = 0 (stejný tvar jako siluety_data.js). Vrátí očištěnou kopii, nebo null. */
  Z.overVlastni = function (v) {
    if (!v || typeof v !== 'object' || !Array.isArray(v.p) || !v.p.length) return null;
    const krivka = c => Array.isArray(c) && c.length >= 6 && c.length <= 6000 && c.length % 2 === 0 && c.every(n => typeof n === 'number' && isFinite(n) && Math.abs(n) < 20000);
    const p = v.p.filter(krivka).slice(0, 4), d = (Array.isArray(v.d) ? v.d : []).filter(krivka).slice(0, 60);
    if (!p.length) return null;
    return { p: p.map(c => c.map(Math.round)), d: d.map(c => c.map(Math.round)), pata: mezi(cislo(v.pata, 0.93), 0.2, 1) };
  };
  /* posune osu pásku do středu rozsahu siluety na výšce nové paty */
  Z.vlastniPata = function (v, pata) {
    v = Z.overVlastni(v); if (!v) return null;
    pata = mezi(cislo(pata, v.pata), 0.2, 1);
    const yp = pata * 1000, pr = [];
    for (const c of v.p) for (let i = 0; i < c.length; i += 2) {
      const j = (i + 2) % c.length, ax = c[i], ay = c[i + 1], bx = c[j], by = c[j + 1];
      if ((ay > yp) !== (by > yp)) pr.push(ax + (bx - ax) * (yp - ay) / (by - ay));
    }
    const osa = pr.length ? Math.round((Math.min(...pr) + Math.max(...pr)) / 2) : 0;
    const P = c => c.map((n, i) => (i % 2 ? n : n - osa));
    return { p: v.p.map(P), d: v.d.map(P), pata };
  };

  Z.vychozi = () => {
    const p = {
      druh: 'pasek', seed: 1,
      sirka: 45, delka: 150, ram: 3, mustek: 1.6,
      vrch: 'rovny', rohy: 4, konec: 'ocas',
      okraj: 'rovny', okrajHloubka: 2.5, okrajRoztec: 8,
      hlava: { motiv: 'drak', velikost: 62, posun: 0, zrcadlit: false, natoceni: 0, zapusteni: 0, vlastni: null },
      napis: { ano: false, text: '', pismo: 'bebas', velikost: 9, smer: 'nahoru', pozice: 0.5, styl: 'vyrez' },
      podlozka: { ano: false, presah: -0.3 },
      tisk3d: { tloustka: 0.8 },
      vzor: 'mrizka', vzory: {},
      otvor: { ano: false, prumer: 5, kde: 'dole' },
      jazycek: { ano: false, sirka: 16, delka: 30 },
      roh: { strana: 70, hrana: 'oblouky', hloubka: 4, pocet: 5 },
      preklad: { delka: 70, magnet: 10, obe: false },
      arch: { kusu: 1, ruzne: true, mezera: 6 },
      barvy: ['#f4efe3', '#27405f', '#c0392b'],   // záložka, podklad náhledu, podložka
    };
    for (const k of Object.keys(Z.VZORY)) p.vzory[k] = Z.vychoziVzoru(k);
    Object.assign(p.vzory.mrizka || {}, { tvar: 'supiny', velikost: 9, plnost: 0.4 });
    return p;
  };
  Z.vychoziVzoru = k => { const o = {}; for (const q of (Z.VZORY[k] ? Z.VZORY[k].parametry : [])) o[q.k] = q.v; return o; };
  /* doplní chybějící a ořízne nesmyslné hodnoty (uložený stav ze starší verze, ruční zásah do JSON) */
  Z.dopln = function (x) {
    const v = Z.vychozi();
    if (!x || typeof x !== 'object') return v;
    for (const k of Object.keys(v)) {
      if (k === 'vzory') { for (const t of Object.keys(v.vzory)) if (x.vzory && x.vzory[t] && typeof x.vzory[t] === 'object') for (const q of Object.keys(v.vzory[t])) if (x.vzory[t][q] != null && typeof x.vzory[t][q] === typeof v.vzory[t][q]) v.vzory[t][q] = x.vzory[t][q]; }
      else if (Array.isArray(v[k])) { if (Array.isArray(x[k])) v[k] = v[k].map((d, i) => (typeof x[k][i] === typeof d && (k !== 'barvy' || /^#[0-9a-f]{6}$/i.test(x[k][i])) ? x[k][i] : d)); }
      else if (typeof v[k] === 'object') { if (x[k] && typeof x[k] === 'object') for (const q of Object.keys(v[k])) if (x[k][q] != null && typeof x[k][q] === typeof v[k][q]) v[k][q] = x[k][q]; }
      else if (x[k] != null && typeof x[k] === typeof v[k]) v[k] = x[k];
    }
    if (!Z.DRUHY[v.druh]) v.druh = 'pasek';
    if (!Z.VZORY[v.vzor]) v.vzor = 'zadny';
    if (!Z.MOTIVY[v.hlava.motiv]) v.hlava.motiv = 'zadny';
    if (!Z.KONCE[v.konec]) v.konec = 'rovny';
    if (!Z.VRCHY[v.vrch]) v.vrch = 'rovny';
    if (!Z.OKRAJE[v.okraj]) v.okraj = 'rovny';
    if (!Z.OKRAJE[v.roh.hrana]) v.roh.hrana = 'rovny';
    v.hlava.vlastni = Z.overVlastni(v.hlava.vlastni);
    v.napis.text = String(v.napis.text).slice(0, 60);
    if (!Z.SMERY[v.napis.smer]) v.napis.smer = 'nahoru';
    if (!Z.STYLY_NAPISU[v.napis.styl]) v.napis.styl = 'vyrez';
    return v;
  };

  /* ---------- tělo záložky: x ∈ [0, W], y ∈ [0, L] ---------- */
  function telo(p, L, o) {
    o = o || {};
    const W = mezi(cislo(p.sirka, 45), 10, 200);
    const d = p.okraj !== 'rovny' ? mezi(cislo(p.okrajHloubka, 2.5), 0, W * 0.2) : 0;
    const xa = d, xb = W - d, Wi = xb - xa, cx = W / 2;
    const r0 = mezi(cislo(p.rohy, 0), 0, Wi / 2);
    const vrch = o.vrch || p.vrch;
    const horni = [];
    let yA;
    if (vrch === 'obly') { horni.push(...oblouk(cx, Wi / 2, Wi / 2, Math.PI, TAU, 24)); yA = Wi / 2; }
    else if (vrch === 'oblouk') { const H = Wi * Math.sin(Math.PI / 3); horni.push(...oblouk(xb, H, Wi, Math.PI, 4 * Math.PI / 3, 14), ...oblouk(xa, H, Wi, 5 * Math.PI / 3, TAU, 14).slice(1)); yA = H; }
    else if (vrch === 'visacka') { const c = Wi * 0.3; horni.push([xa, c], [xa + c, 0], [xb - c, 0], [xb, c]); yA = c; }
    else if (vrch === 'ostry' || r0 < 0.05) { horni.push([xa, 0], [xb, 0]); yA = 0; }
    else { horni.push(...oblouk(xa + r0, r0, r0, Math.PI, 1.5 * Math.PI, 8), ...oblouk(xb - r0, r0, r0, 1.5 * Math.PI, TAU, 8)); yA = r0; }
    // u krátké široké záložky by se oblouk nebo špička protáhly přes celou délku (obrys by se překřížil) → stlačit
    const nejvys = L * 0.45;
    if (yA > nejvys) { const f = nejvys / yA; for (const b of horni) b[1] *= f; yA = nejvys; }

    const dolni = [], otevrene = [];
    let yBp, yBl, zonaDo = Infinity, yStred = L;   // konec pravého a levého boku; yStred = nejnižší plný papír na ose
    const K = p.konec;
    if (K === 'obly') { yBp = yBl = L - Wi / 2; dolni.push(...oblouk(cx, L - Wi / 2, Wi / 2, 0, Math.PI, 24)); }
    else if (K === 'spicka') { yBp = yBl = L - Wi * 0.6; dolni.push([xb, yBp], [cx, L], [xa, yBl]); }
    else if (K === 'praporek') { yBp = yBl = L; yStred = L - Wi * 0.45; dolni.push([xb, L], [cx, yStred], [xa, L]); }
    else if (K === 'sikmy') { yBp = L; yBl = L - Wi * 0.6; yStred = L - Wi * 0.3; dolni.push([xb, L], [xa, yBl]); }
    else if (K === 'obloucky') {
      const n = Wi > 30 ? 3 : 2, r = Wi / (2 * n); yBp = yBl = yStred = L - r;
      for (let i = 0; i < n; i++) dolni.push(...oblouk(xb - r - 2 * r * i, L - r, r, 0, Math.PI, 10).slice(i ? 1 : 0));
    } else if (K === 'zoubky') {
      const n = Wi > 30 ? 4 : 3, t = Wi / n, e = t * 0.8; yBp = yBl = yStred = L - e;
      for (let i = 0; i < n; i++) dolni.push([xb - t * i, yBp], [xb - t * (i + 0.5), L]);
      dolni.push([xa, yBl]);
    } else if (K === 'ocas') {
      const T = Math.min(L * 0.45, Wi * 2.4), S = Math.min(Wi * 0.5, T * 0.3), hwE = Math.max(1.6, Wi * 0.05), A = Wi * 0.16;
      yBp = yBl = L - T; zonaDo = yStred = L - T;
      const stred = t => cx + A * Math.sin(Math.PI * 1.5 * t) * t, hw = t => (Wi / 2 - hwE) * Math.pow(1 - t, 1.25) + hwE;
      const prava = [], leva = [], N = 26;
      for (let i = 0; i <= N; i++) { const t = i / N, y = yBp + t * (T - S), c = stred(t), h = hw(t); prava.push([c + h, y]); leva.push([c - h, y]); }
      const ce = stred(1), ye = L - S;
      const srdce = [[ce + hwE + (S * 0.45 - hwE) * 0.35, ye + S * 0.2], [ce + S * 0.45, ye + S * 0.3, 1], [ce + S * 0.27, ye + S * 0.68], [ce + S * 0.03, L, 1],
        [ce - S * 0.24, ye + S * 0.68], [ce - S * 0.45, ye + S * 0.3, 1], [ce - hwE - (S * 0.45 - hwE) * 0.35, ye + S * 0.2]];
      dolni.push(...prava, ...hladka([[ce + hwE, ye, 1], ...srdce, [ce - hwE, ye, 1]], false, 6).slice(1, -1), ...leva.reverse());
    } else {   // rovný (i třásně)
      const r = K === 'trasne' ? 0 : r0; yBp = yBl = L - r;
      if (r < 0.05) dolni.push([xb, L], [xa, L]);
      else dolni.push(...oblouk(xb - r, L - r, r, 0, Math.PI / 2, 8), ...oblouk(xa + r, L - r, r, Math.PI / 2, Math.PI, 8));
      if (K === 'trasne') {
        const F = Math.min(L * 0.22, 20), n = Math.max(3, Math.round(Wi / 2.6));
        zonaDo = yStred = L - F;
        for (let i = 1; i < n; i++) otevrene.push([[xa + Wi * i / n, L - F], [xa + Wi * i / n, L]]);
      }
    }
    {
      let minY = Math.min(yBp, yBl); for (const b of dolni) minY = Math.min(minY, b[1]);
      if (L - minY > nejvys) {
        const f = nejvys / (L - minY), S = y => L - (L - y) * f;
        for (const b of dolni) b[1] = S(b[1]);
        for (const c of otevrene) for (const b of c) b[1] = S(b[1]);
        yBp = S(yBp); yBl = S(yBl); yStred = S(yStred); if (isFinite(zonaDo)) zonaDo = S(zonaDo);
      }
    }
    // boky (volitelně s krajkovým profilem)
    const bok = (x, y0, y1, smer) => {
      if (!o.vroubky || d <= 0 || Math.abs(y1 - y0) < 2) return [];
      const h = (KR.OKRAJE[p.okraj] || KR.OKRAJE.rovny).h, delka = Math.abs(y1 - y0);
      const n = Math.max(1, Math.round(delka / mezi(cislo(p.okrajRoztec, 8), 2, 60))), body = [];
      for (let i = 1; i < n * 12; i++) { const f = i / (n * 12); body.push([x + smer * d * h((f * n) % 1), y0 + (y1 - y0) * f]); }
      return body;
    };
    const poly = kladne([...horni, ...bok(xb, yA, yBp, 1), ...dolni, ...bok(xa, yBl, yA, -1)]);
    return { poly, W, Wi, xa, xb, cx, yA, yB: Math.min(yBp, yBl), yStred, zonaDo, otevrene };
  }

  /* ---------- zóna vzoru a vzor ---------- */
  function zonaObjekt(polys) {
    const m = meze(polys);
    return Object.assign(m, { polys, uvnitr: (x, y) => bodUvnitr(polys, x, y) });
  }
  /* → {diry: plochy k vyříznutí (už oříznuté zónou), kresba: čáry} */
  function vzorDoZony(p, zona, rnd, varovani) {
    const typ = Z.VZORY[p.vzor] ? p.vzor : 'zadny', V = Z.VZORY[typ];
    if (typ === 'zadny' || !zona.length) return { diry: [], kresba: [] };
    const z = zonaObjekt(zona);
    if (!(z.w > 3 && z.h > 3)) { varovani.push('Na vzor nezbylo místo – zmenšete rám nebo zvětšete záložku.'); return { diry: [], kresba: [] }; }
    const q = Object.assign(Z.vychoziVzoru(typ), p.vzory && p.vzory[typ]);
    const mustek = mezi(cislo(p.mustek, 1.6), 0.4, 10);
    const v = V.vyrob(z, q, rnd, { mustek, ram: mezi(cislo(p.ram, 3), 0, 20), varovani }) || {};
    let diry = [];
    if (v.material) diry = rozdil(zona, v.material);
    else if (v.diry && v.diry.length) diry = prunik(v.diry, zona);
    if (v.zarezy && v.zarezy.length) diry = sjednot(diry.concat(prunik(tahy(v.zarezy, 0.5), zona)));
    return { diry, kresba: v.kresba || [] };
  }

  /* ---------- dokončení: jeden souvislý kus, úklid, měření ---------- */
  function dokonci(druh, plne, srazky, extra, p, varovani) {
    const mustek = mezi(cislo(p.mustek, 1.6), 0.4, 10);
    const kusy = operace(CL.ClipType.ctDifference, sjednot(plne), srazky.length ? sjednot(srazky) : [], true);
    if (!kusy.length) return { druh, sirka: 10, vyska: 10, obrys: [], diry: [], cesty: [], otevrene: [], kresba: [], pomocne: [], varovani: ['Ze záložky nic nezbylo – uberte vzor.'], info: { mustek, otvoru: 0, odpad: 0, plocha: 0, delkaRezu: 0, nejuzsi: Infinity } };
    kusy.sort((a, b) => Math.abs(plochaZn(b.obrys)) - Math.abs(plochaZn(a.obrys)));
    let hlavni = kusy[0];
    let odpad = 0, plochaOdpadu = 0;
    for (const k of kusy.slice(1)) { const a = Math.abs(plochaZn(k.obrys)); if (a > 0.5) { odpad++; plochaOdpadu += a; } }
    /* Úklid (zbytečně husté body pryč, drobné otvory zalít) a vlasové spoje: části držící jen proužkem tenčím
       než 0,3 mm by se utrhly. Zmenšení o 0,15 mm je rozdělí; když vznikne víc kusů, nechá se jen to, co drží
       s největším z nich (původní hrany zůstanou ostré). Počítá se až nad uklizenými křivkami – surový výstup
       Clipperu má desetitisíce bodů a zmenšování by trvalo vteřiny. */
    const plochaKusu = k => Math.abs(plochaZn(k.obrys)) - k.diry.reduce((a, d) => a + Math.abs(plochaZn(d)), 0);
    const uklid = k => ({ obrys: cisti([k.obrys])[0] || k.obrys, diry: cisti(k.diry.filter(d => Math.abs(plochaZn(d)) > 0.4)) });
    hlavni = uklid(hlavni);
    {
      const E = 0.15, cesty = [hlavni.obrys].concat(hlavni.diry);
      const zmensene = operace(CL.ClipType.ctUnion, odsad(cesty, -E), [], true).filter(k => plochaKusu(k) > 0.05);   // i drobky (špičky zoubků držící jen rohem)
      if (zmensene.length > 1) {
        zmensene.sort((a, b) => plochaKusu(b) - plochaKusu(a));
        const maska = odsad([zmensene[0].obrys].concat(zmensene[0].diry), E * 1.7);
        const zbyle = operace(CL.ClipType.ctIntersection, cesty, maska, true).sort((a, b) => plochaKusu(b) - plochaKusu(a));
        if (zbyle.length) {
          plochaOdpadu += Math.max(0, plochaKusu(hlavni) - plochaKusu(zbyle[0]));
          hlavni = uklid(zbyle[0]);
          for (const k of zmensene.slice(1)) if (plochaKusu(k) > 0.5) odpad++;
        }
      }
    }
    const obrys = hlavni.obrys, diry = hlavni.diry;
    const m = meze([obrys]), dx = 1 - m.x0, dy = 1 - m.y0;
    const P = polys => posun(polys, dx, dy);
    const model = {
      druh, sirka: m.w + 2, vyska: m.h + 2,
      obrys: P([obrys])[0], diry: P(diry),
      otevrene: P(extra.otevrene || []), kresba: P(extra.kresba || []),
      pomocne: (extra.pomocne || []).map(x => Object.assign({}, x, { cesty: P(x.cesty) })),
      varovani, info: { mustek, otvoru: diry.length, odpad },
    };
    model.cesty = [model.obrys].concat(model.diry);
    const plocha = Math.abs(plochaZn(model.obrys)) - model.diry.reduce((s, d) => s + Math.abs(plochaZn(d)), 0);
    model.info.plocha = plocha;
    model.info.delkaRezu = model.cesty.reduce((s, c) => s + obvod(c), 0) + model.otevrene.reduce((s, c) => s + obvod(c, true), 0);
    if (model.diry.length) {
      const b = KR.mustky(model, Math.max(3, mustek * 2));
      model.info.nejuzsi = b.min; model.info.kde = b;
      if (b.min < mustek * 0.7) varovani.push(`Nejužší můstek má ${b.min.toFixed(1)} mm – méně než zadaných ${mustek} mm. Papír se tam může utrhnout.`);
    } else model.info.nejuzsi = Infinity;
    if (plochaOdpadu > Math.max(40, plocha * 0.12)) varovani.push('Část vzoru nedrží se zbytkem záložky a po vystřižení vypadne – zvětšete rám nebo tloušťku čar.');
    return model;
  }

  /* ---------- pásek se siluetou ---------- */
  const zCisel = c => { const o = []; for (let i = 0; i < c.length; i += 2) o.push([c[i] / 1000, c[i + 1] / 1000]); return kladne(o); };
  function hlavaTvar(p, cx) {
    const h = p.hlava || {};
    let t;
    if (h.motiv === 'vlastni') { const v = Z.overVlastni(h.vlastni); if (!v) return null; t = { pata: v.pata, plne: v.p.map(zCisel), diry: v.d.map(zCisel) }; }
    else { const M = Z.MOTIVY[h.motiv]; if (!M || !M.tvar || h.motiv === 'zadny') return null; t = M.tvar(); }
    if (!t.plne.length) return null;
    const b = meze(t.plne), zr = h.zrcadlit ? -1 : 1, px = cislo(h.posun, 0), zap = mezi(cislo(h.zapusteni, 0), -50, 200);
    const u = mezi(cislo(h.natoceni, 0), -180, 180) * Math.PI / 180, c = Math.cos(u), sn = Math.sin(u);
    // velikost = výška nad páskem; široké siluety (netopýr) se měří šířkou, ať nepřerostou knihu
    // (u vlastního obrázku je velikost výška celé siluety – posuvník paty ji pak jen zapouští do pásku a nemění měřítko)
    const k = mezi(cislo(h.velikost, 55), 10, 400) / Math.max(h.motiv === 'vlastni' ? b.h : t.pata - b.y0, 0.62 * b.w, 1e-6);
    const T = polys => polys.map(q => {
      const r = q.map(([x, y]) => { const dy = y - t.pata, xr = x * c - dy * sn, yr = x * sn + dy * c; return [cx + px + zr * xr * k, yr * k + zap]; });   // otáčí se kolem středu paty
      return zr < 0 ? r.reverse() : r;
    });
    return { plne: T(t.plne), diry: T(t.diry || []), kresba: T(t.kresba || []) };
  }
  /* nápis: štítek (plný papír) uprostřed zóny + vyříznutá nebo kreslená písmena */
  function napisDoZony(p, extra, zona, varovani) {
    const n = p.napis, g = extra && extra.napis, nic = { zona, diry: [], kresba: [] };
    if (!n || !n.ano || !g || !(g.w > 0) || !(g.h > 0) || !zona.length) return nic;
    const m = meze(zona), kraj = Math.max(1.5, mezi(cislo(p.mustek, 1.6), 0.4, 10));
    if (g.w > m.w + 0.05 || g.h > m.h + 0.05) varovani.push('Nápis se do záložky nevejde celý – zmenšete písmo, zkraťte text nebo ho otočte podél pásku.');
    const cx = m.cx, cy = mezi(m.y0 + m.h * mezi(cislo(n.pozice, 0.5), 0, 1), m.y0 + Math.min(g.h, m.h) / 2, m.y1 - Math.min(g.h, m.h) / 2);
    const stitek = obdelnik(cx - g.w / 2 - kraj, cy - g.h / 2 - kraj, cx + g.w / 2 + kraj, cy + g.h / 2 + kraj);
    return { zona: rozdil(zona, [stitek]), diry: g.diry && g.diry.length ? prunik(posun(g.diry, cx, cy), zona) : [], kresba: posun(g.kresba || [], cx, cy) };
  }
  function pasek(p, rnd, extra) {
    const varovani = [], L = mezi(cislo(p.delka, 150), 30, 600), ram = mezi(cislo(p.ram, 3), 0, 20), mustek = mezi(cislo(p.mustek, 1.6), 0.4, 10);
    const hl = hlavaTvar(p, mezi(cislo(p.sirka, 45), 10, 200) / 2);
    const volby = hl ? { vrch: 'ostry' } : {};
    const T = telo(p, L, Object.assign({ vroubky: true }, volby)), J = telo(p, L, volby);
    const srazky = [], otevrene = T.otevrene.slice();
    let odY = 0;
    // jazýček přes stránku: řez ve tvaru U, kořen nahoře
    if (p.jazycek && p.jazycek.ano) {
      const jw = mezi(cislo(p.jazycek.sirka, 16), 6, T.Wi - 2 * Math.max(ram, 3)), jl = mezi(cislo(p.jazycek.delka, 30), 8, L * 0.6), r = jw / 2;
      const y0 = Math.max(ram, 3) + (T.yA > 0 ? T.yA * 0.5 : 0);
      if (jw >= 6) {
        otevrene.push([[T.cx - r, y0], [T.cx - r, y0 + jl - r], ...oblouk(T.cx, y0 + jl - r, r, Math.PI, 0, 14).slice(1), [T.cx + r, y0]]);
        odY = y0 + jl + Math.max(ram, mustek);
      } else varovani.push('Na jazýček je záložka moc úzká.');
    }
    let zona = ram > 0 ? odsad([J.poly], -ram) : [J.poly];
    const dolni = isFinite(T.zonaDo) ? T.zonaDo - ram * 0.5 : L + 10;
    zona = prunik(zona, [obdelnik(-10, odY, T.W + 10, dolni)]);
    if (p.otvor && p.otvor.ano) {
      const kr = Math.max(ram, 2.5), d = mezi(cislo(p.otvor.prumer, 5), 2, Math.max(2, T.Wi - 2 * kr)), kraj = kr + d / 2;
      let oy;
      if (p.otvor.kde === 'nahore') oy = Math.max(odY ? odY - Math.max(ram, mustek) + kraj : 0, T.yA * 0.6 + kraj);
      else {
        oy = T.yStred - kraj;
        if (p.konec === 'spicka') oy = Math.min(oy, L - 0.6 * (d + 1.6 * kr) - d / 2);   // ve špičce musí být kolem otvoru dost papíru
        if (p.konec === 'obly') oy -= d * 0.25;
      }
      srazky.push(kruh(T.cx, oy, d / 2, 32));
      zona = rozdil(zona, [kruh(T.cx, oy, d / 2 + Math.max(ram * 0.8, mustek), 32)]);
    }
    const np = napisDoZony(p, extra, zona, varovani);
    const v = vzorDoZony(p, np.zona, rnd, varovani);
    srazky.push(...v.diry, ...np.diry);
    if (hl) srazky.push(...hl.diry);
    return dokonci('pasek', [T.poly].concat(hl ? hl.plne : []), srazky, { otevrene, kresba: v.kresba.concat(np.kresba, hl ? hl.kresba : []) }, p, varovani);
  }

  /* ---------- rohová záložka: čtverec + dvě trojúhelníkové chlopně ---------- */
  function roh(p, rnd) {
    const varovani = [], q = p.roh || {}, a = mezi(cislo(q.strana, 70), 30, 200), ram = mezi(cislo(p.ram, 3), 0, 20);
    const dep = q.hrana !== 'rovny' ? mezi(cislo(q.hloubka, 4), 0, a * 0.15) : 0, c = dep * Math.SQRT2;
    const h = (KR.OKRAJE[q.hrana] || KR.OKRAJE.rovny).h, n = mezi(Math.round(cislo(q.pocet, 5)), 1, 40);
    const A = [2 * a - c, a], B = [a, 2 * a - c], prepona = [];
    for (let i = 0; i <= n * 14; i++) { const f = i / (n * 14), v = dep * h((f * n) % 1) / Math.SQRT2; prepona.push([A[0] + (B[0] - A[0]) * f + v, A[1] + (B[1] - A[1]) * f + v]); }
    const obrys = kladne([[0, a], [a, 0], [a, a], ...prepona, [a, 2 * a], [0, 2 * a]]);
    const zona = odsad([kladne([[a, a], A, B])], -Math.max(ram, 0.01));
    const v = vzorDoZony(p, zona, rnd, varovani);
    const pomocne = [{ cesty: [[[a, a], [a, 2 * a]], [[0, a], [a, a]]], barva: '#1f6fd1', w: 0.35, carky: [3, 2], otevrene: true }];
    const m = dokonci('roh', [obrys], v.diry, { kresba: v.kresba, pomocne }, p, varovani);
    m.info.strana = a;
    return m;
  }

  /* ---------- záložka přes hranu listu (s magnety) ---------- */
  function preklad(p, rnd, extra) {
    const varovani = [], q = p.preklad || {}, Lh = mezi(cislo(q.delka, 70), 25, 300), ram = mezi(cislo(p.ram, 3), 0, 20), mustek = mezi(cislo(p.mustek, 1.6), 0.4, 10);
    const T = telo(p, Lh, { vroubky: true, vrch: 'ostry' }), J = telo(p, Lh, { vrch: 'ostry' });
    const zrc = polys => polys.map(c => c.map(([x, y]) => [x, -y]).reverse());
    let zona = prunik(ram > 0 ? odsad([J.poly], -ram) : [J.poly], [obdelnik(-10, Math.max(ram, 2), T.W + 10, isFinite(T.zonaDo) ? T.zonaDo - ram * 0.5 : Lh + 10)]);
    const pomocne = [{ cesty: [[[-3, 0], [T.W + 3, 0]]], barva: '#1f6fd1', w: 0.35, carky: [3, 2], otevrene: true }];
    const mg = mezi(cislo(q.magnet, 10), 0, T.Wi - 2);
    if (mg >= 3) {
      const my = Math.min(T.yB, T.yStred) - mg / 2 - Math.max(ram, 2);
      zona = rozdil(zona, [kruh(T.cx, my, mg / 2 + Math.max(ram * 0.6, mustek), 32)]);
      const k = kruh(T.cx, my, mg / 2, 32);
      pomocne.push({ cesty: [k, zrc([k])[0]], barva: '#2e9b3a', w: 0.3, carky: [1.2, 1.2], magnet: true });
    }
    const np = napisDoZony(p, extra, zona, varovani);
    const v = vzorDoZony(p, np.zona, rnd, varovani);
    // nápis zůstává jen vpředu (vzadu by byl zrcadlově), vzor může být na obou polovinách
    const diry = (q.obe ? v.diry.concat(zrc(v.diry)) : v.diry).concat(np.diry);
    const kresba = (q.obe ? v.kresba.concat(v.kresba.map(c => c.map(([x, y]) => [x, -y]))) : v.kresba).concat(np.kresba);
    const otevrene = T.otevrene.concat(T.otevrene.map(c => c.map(([x, y]) => [x, -y])));
    const m = dokonci('preklad', [T.poly, zrc([T.poly])[0]], diry, { otevrene, kresba, pomocne }, p, varovani);
    m.info.slozena = Lh;
    return m;
  }

  Z.sestav = function (p, extra) {
    const rnd = KR.nahoda((Math.round(cislo(p.seed, 1)) * 2654435761) >>> 0);
    if (p.druh === 'roh') return roh(p, rnd);
    if (p.druh === 'preklad') return preklad(p, rnd, extra);
    const m = pasek(p, rnd, extra);
    // podložka: druhá vrstva z papíru jiné barvy, obrys bez otvorů (o chlup menší, ať nevykukuje)
    if (p.podlozka && p.podlozka.ano && m.obrys.length > 2) {
      const pod = odsad([m.obrys], mezi(cislo(p.podlozka.presah, -0.3), -3, 5));
      if (pod.length) m.podlozka = pod.sort((a, b) => Math.abs(plochaZn(b)) - Math.abs(plochaZn(a))).slice(0, 1);
    }
    return m;
  };

  /* ---------- rozložení kusů na listy (police zleva doprava, shora dolů) ---------- */
  Z.rozloz = function (kusy, o) {
    o = o || {};
    const papir = o.papir || { w: 210, h: 297 }, okraj = mezi(cislo(o.okraj, 10), 0, 40), g = mezi(cislo(o.mezera, 6), 0, 50);
    const zkus = (pw, ph) => {
      const W = pw - 2 * okraj, H = ph - 2 * okraj, listy = [], nevesly = [];
      let cur = [], x = 0, y = 0, radek = 0;
      kusy.forEach((k, i) => {
        if (k.sirka > W + 1e-6 || k.vyska > H + 1e-6) { nevesly.push(i); return; }
        if (x + k.sirka > W + 1e-6) { x = 0; y += radek + g; radek = 0; }
        if (y + k.vyska > H + 1e-6) { listy.push(cur); cur = []; x = 0; y = 0; radek = 0; }
        cur.push({ i, x, y }); x += k.sirka + g; radek = Math.max(radek, k.vyska);
      });
      if (cur.length) listy.push(cur);
      return { papir: { w: pw, h: ph }, pole: { w: W, h: H }, okraj, listy, nevesly };
    };
    const na = zkus(papir.w, papir.h), ps = zkus(papir.h, papir.w);
    return (ps.nevesly.length < na.nevesly.length || (ps.nevesly.length === na.nevesly.length && ps.listy.length < na.listy.length)) ? ps : na;
  };

  /* ---------- arch: kusy k tisku rozložené na listy ----------
     Bez sady: p.arch.kusu kopií aktuálního návrhu (každá může mít jinou variantu vzoru).
     Se sadou: každý návrh ze sady jednou. Podložky se kladou hned za svou záložku. */
  Z.NEJVIC_KUSU = 60;
  Z.arch = function (p, o, extra, sada) {
    o = o || {};
    const varovani = [], modely = [];
    if (sada && sada.length) for (const s of sada.slice(0, Z.NEJVIC_KUSU)) modely.push(Z.sestav(Z.dopln(s.p), s.extra));
    else {
      const kusu = mezi(Math.round(cislo(p.arch && p.arch.kusu, 1)), 1, 24);
      const prvni = Z.sestav(p, extra);
      modely.push(prvni);
      for (let i = 1; i < kusu; i++) modely.push(p.arch.ruzne ? Z.sestav(Object.assign({}, p, { seed: Math.round(cislo(p.seed, 1)) + i }), extra) : prvni);
    }
    const kusy = [];
    for (const m of modely) {
      kusy.push(m);
      if (m.podlozka) kusy.push({ sirka: m.sirka, vyska: m.vyska, cesty: [], otevrene: [], kresba: [], pomocne: [], podlozky: m.podlozka, jePodlozka: true });
    }
    const R = Z.rozloz(kusy, { papir: o.papir, okraj: o.okraj, mezera: p.arch && p.arch.mezera });
    const listy = R.listy.map(l => {
      const L = { cesty: [], otevrene: [], kresba: [], pomocne: [], podlozky: [], kusu: 0, sirka: 0, vyska: 0 };
      for (const { i, x, y } of l) {
        const m = kusy[i], P = polys => posun(polys, x, y);
        L.cesty.push(...P(m.cesty)); L.otevrene.push(...P(m.otevrene)); L.kresba.push(...P(m.kresba));
        for (const q of m.pomocne) L.pomocne.push(Object.assign({}, q, { cesty: P(q.cesty) }));
        if (m.jePodlozka) L.podlozky.push(...P(m.podlozky)); else L.kusu++;
        L.sirka = Math.max(L.sirka, x + m.sirka); L.vyska = Math.max(L.vyska, y + m.vyska);
      }
      return L;
    });
    const nevesly = R.nevesly.filter(i => !kusy[i].jePodlozka).length;
    if (nevesly) varovani.push(`Na list se nevejde ${nevesly} ks – zvolte větší papír nebo menší záložku.`);
    for (const m of modely) for (const t of m.varovani) if (!varovani.includes(t)) varovani.push(t);
    let nejuzsi = Infinity, otvoru = 0, rez = 0;
    for (const m of modely) { nejuzsi = Math.min(nejuzsi, m.info.nejuzsi); otvoru += m.info.otvoru; rez += m.info.delkaRezu + (m.podlozka ? m.podlozka.reduce((a, c) => a + obvod(c), 0) : 0); }
    return { druh: p.druh, papir: R.papir, pole: R.pole, okraj: R.okraj, listy, modely, kus: modely[0], kusu: listy.reduce((a, l) => a + l.kusu, 0), nevesly, varovani, info: { nejuzsi, otvoru, delkaRezu: rez } };
  };
  /* všechny listy v jednom výkresu vedle sebe (obsah listu přiražený k sobě s mezerou) */
  Z.slouceno = function (A, mezera) {
    const g = mezera == null ? 10 : mezera, S = { druh: A.druh, cesty: [], otevrene: [], kresba: [], pomocne: [], podlozky: [], sirka: 0, vyska: 0, info: A.info };
    let x = 0;
    for (const l of A.listy) {
      const P = polys => posun(polys, x, 0);
      S.cesty.push(...P(l.cesty)); S.otevrene.push(...P(l.otevrene)); S.kresba.push(...P(l.kresba)); S.podlozky.push(...P(l.podlozky));
      for (const q of l.pomocne) S.pomocne.push(Object.assign({}, q, { cesty: P(q.cesty) }));
      S.vyska = Math.max(S.vyska, l.vyska); x += l.sirka + g;
    }
    S.sirka = Math.max(1, x - g); S.vyska = Math.max(1, S.vyska);
    return S;
  };

  /* ---------- STL: záložka vytažená do tloušťky (3D tisk) ----------
     trianguluj(obrys, otvory) → [[i, j, k]] indexy do [obrys, ...otvory] za sebou (THREE.ShapeUtils.triangulateShape).
     Otevřené řezy (jazýček, třásně) se tisknou jako štěrbiny, kresba se vynechá. → {data: ArrayBuffer, trojuhelniku, objem} */
  Z.stl = function (m, o, trianguluj) {
    o = o || {};
    const t = mezi(cislo(o.tloustka, 0.8), 0.2, 10), sp = mezi(cislo(o.sterbina, 0.5), 0.2, 2);
    const kusy = operace(CL.ClipType.ctDifference, m.cesty, tahy(m.otevrene || [], sp), true);
    if (!kusy.length) return null;
    kusy.sort((a, b) => Math.abs(plochaZn(b.obrys)) - Math.abs(plochaZn(a.obrys)));
    const k = kusy[0], H = m.vyska;
    // osa y nahoru (jinak by byl model zrcadlově); obrys proti směru hodin, otvory po směru
    const yn = c => c.map(([x, y]) => [x, H - y]), ccw = c => (plochaXY(c) < 0 ? c.slice().reverse() : c), cw = c => (plochaXY(c) > 0 ? c.slice().reverse() : c);
    // body přesně v přímce vyhodit: triangulace je přeskakuje a stěny by pak na víko nenavazovaly (T-spoje)
    const primky = c => { let z = true; while (z && c.length > 3) { z = false; c = c.filter((b2, i) => { const a = c[(i + c.length - 1) % c.length], d = c[(i + 1) % c.length]; const ven = (b2[0] - a[0]) * (d[1] - b2[1]) - (b2[1] - a[1]) * (d[0] - b2[0]) === 0; if (ven) z = true; return !ven; }); } return c; };
    const obrys = primky(ccw(yn(cisti([k.obrys], 0.01)[0] || k.obrys))), otvory = cisti(k.diry, 0.01).map(c => primky(cw(yn(c)))).filter(c => c.length > 2);
    const body = obrys.concat(...otvory), troj = [];
    // trojúhelníky s nulovou výškou (tři body v přímce) pryč – díru po nich zacelí dělení T-spojů níže
    const plochy2 = x => { const A = body[x[0]], B = body[x[1]], C = body[x[2]]; return (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); };
    const nejdelsi = x => Math.max(Math.hypot(body[x[1]][0] - body[x[0]][0], body[x[1]][1] - body[x[0]][1]), Math.hypot(body[x[2]][0] - body[x[1]][0], body[x[2]][1] - body[x[1]][1]), Math.hypot(body[x[0]][0] - body[x[2]][0], body[x[0]][1] - body[x[2]][1]));
    const TOL = 1e-6;   // mm
    let tr = trianguluj(obrys, otvory).map(x => [x[0], x[1], x[2]]).filter(x => Math.abs(plochy2(x)) > TOL * nejdelsi(x));
    /* T-spoje: leží-li víc bodů obrysu v jedné přímce (základna hradu nad páskem), vede triangulace hranu přes
       prostřední z nich. Tvar sedí, ale síť není uzavřená hrana na hranu → takový trojúhelník rozdělit. */
    const N = body.length, kl = (a, b) => (a < b ? a * N + b : b * N + a), obvodove = new Set();
    let od = 0;
    for (const kr of [obrys].concat(otvory)) { for (let i = 0; i < kr.length; i++) obvodove.add(kl(od + i, od + (i + 1) % kr.length)); od += kr.length; }
    for (let kolo = 0; kolo < 6; kolo++) {
      const pocet = new Map();
      for (const x of tr) for (let e = 0; e < 3; e++) { const k2 = kl(x[e], x[(e + 1) % 3]); pocet.set(k2, (pocet.get(k2) || 0) + 1); }
      const nove = []; let zmena = false;
      for (const x of tr) {
        let deleno = false;
        for (let e = 0; e < 3 && !deleno; e++) {
          const ia = x[e], ib = x[(e + 1) % 3], ic = x[(e + 2) % 3], k2 = kl(ia, ib);
          if (pocet.get(k2) !== 1 || obvodove.has(k2)) continue;
          const A = body[ia], B = body[ib], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy, na = [];
          for (let q = 0; q < N; q++) {
            if (q === ia || q === ib) continue;
            const Q = body[q], cr = dx * (Q[1] - A[1]) - dy * (Q[0] - A[0]);
            if (Math.abs(cr) > TOL * Math.sqrt(l2)) continue;
            const tt = ((Q[0] - A[0]) * dx + (Q[1] - A[1]) * dy) / l2;
            if (tt > 1e-9 && tt < 1 - 1e-9) na.push([tt, q]);
          }
          if (!na.length) continue;
          na.sort((p1, p2) => p1[0] - p2[0]);
          const rada = [ia, ...na.map(z => z[1]), ib];
          for (let i = 0; i + 1 < rada.length; i++) nove.push([rada[i], rada[i + 1], ic]);
          deleno = zmena = true;
        }
        if (!deleno) nove.push(x);
      }
      tr = nove;
      if (!zmena) break;
    }
    for (const [a, b, c] of tr) {
      const A = body[a], B = body[b], C = body[c], s = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      const [P, Q, R] = s > 0 ? [A, B, C] : [A, C, B];
      troj.push([[P[0], P[1], t], [Q[0], Q[1], t], [R[0], R[1], t]], [[P[0], P[1], 0], [R[0], R[1], 0], [Q[0], Q[1], 0]]);
    }
    for (const kr of [obrys].concat(otvory)) for (let i = 0; i < kr.length; i++) {
      const a = kr[i], b = kr[(i + 1) % kr.length];
      troj.push([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], t]], [[a[0], a[1], 0], [b[0], b[1], t], [a[0], a[1], t]]);
    }
    const buf = new ArrayBuffer(84 + troj.length * 50), dv = new DataView(buf);
    const hl = 'Zalozka - papirove_zalozky (mm)';
    for (let i = 0; i < hl.length; i++) dv.setUint8(i, hl.charCodeAt(i));
    dv.setUint32(80, troj.length, true);
    let of = 84, objem = 0;
    for (const [a, b, c] of troj) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const d = Math.hypot(nx, ny, nz) || 1;
      objem += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      for (const v of [nx / d, ny / d, nz / d, ...a, ...b, ...c]) { dv.setFloat32(of, v, true); of += 4; }
      of += 2;
    }
    return { data: buf, trojuhelniku: troj.length, objem, tloustka: t };
  };
  const plochaXY = c => { let s = 0; for (let i = 0, j = c.length - 1; i < c.length; j = i++) s += c[j][0] * c[i][1] - c[i][0] * c[j][1]; return s / 2; };

  /* ---------- náhodná kombinace ---------- */
  Z.nahodny = function (p) {
    const n = JSON.parse(JSON.stringify(p));
    n.seed = (Math.round(cislo(p.seed, 1)) + 1) % 1000000 || 1;
    const rnd = KR.nahoda(n.seed * 7919 + 13), vyber = o => { const k = Array.isArray(o) ? o : Object.keys(o); return k[Math.floor(rnd() * k.length)]; };
    n.vzor = vyber(Object.keys(Z.VZORY).filter(k => k !== 'zadny'));
    const V = Z.VZORY[n.vzor], q = n.vzory[n.vzor] = Z.vychoziVzoru(n.vzor);
    for (const d of V.parametry) {
      if (d.pevny) continue;
      if (d.t === 'vyber') q[d.k] = vyber(d.m);
      else if (d.t === 'ano') q[d.k] = rnd() < (d.v ? 0.75 : 0.3);
      else { const a = d.nmin == null ? d.min : d.nmin, b = d.nmax == null ? d.max : d.nmax, kr = d.krok || 1; q[d.k] = Math.round((a + (b - a) * rnd()) / kr) * kr; q[d.k] = +q[d.k].toFixed(4); }
    }
    if (p.druh === 'pasek') {
      n.hlava.motiv = rnd() < 0.8 ? vyber(Object.keys(Z.MOTIVY).filter(k => k !== 'zadny' && Z.MOTIVY[k].tvar)) : 'zadny';
      n.hlava.natoceni = 0; n.hlava.zapusteni = 0; n.hlava.posun = 0;
      n.hlava.zrcadlit = rnd() < 0.5;
      n.konec = vyber(Z.KONCE); n.vrch = vyber(Z.VRCHY);
      n.okraj = rnd() < 0.3 ? vyber(Z.OKRAJE) : 'rovny';
    } else if (p.druh === 'roh') n.roh.hrana = vyber(Z.OKRAJE);
    else n.konec = vyber(Object.keys(Z.KONCE).filter(k => k !== 'ocas' && k !== 'sikmy'));
    return n;
  };

  if (uzel) { require('./vzory.js')(Z); require('./motivy.js')(Z); require('./predvolby.js')(Z); module.exports = Z; }
  else koren.PAPZAL = Z;
})(typeof window !== 'undefined' ? window : globalThis);
