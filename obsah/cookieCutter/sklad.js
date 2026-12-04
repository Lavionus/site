/* ============================================================
   cookieCutter/sklad.js – režim „Skládané tvary“ (bez DOM, běží i v node; test _test/cookieCutter_test.js).
   Sada vykrajovátek, z jejichž výřezů se složí květ, stromeček nebo zasouvací 3D tvar, a návod ke složení.

   Druhy (p.sklad.druh):
     kvet      – vrstvený květ: N vrstev okvětí (zmenšují se, každá pootočená o půl lístku), střed, lístky listů
     listky    – květ z jednotlivých lístků (růže, sedmikráska, tulipán, pivoňka) + forma na schnutí lístků
     hvezda    – stromeček / 3D hvězda z hvězd na sebe (velikosti a počet kusů podle výšky)
     zasouvaci – 2–3 díly se zářezy, zasunou se do sebe (stromeček, hvězda, sobík)
     kalibrace – hřeben se zářezy pro tloušťky těsta (např. 3–8 mm)

   CC_SKLAD.vypocet(wasm, p) → {dily, sestava, kroky, animKroky, vnoreni, zarez, H, chyba, vyska, …}
       wasm = manifold-3d (CrossSection na obrysy a zářezy, Manifold na formu, razítka a sestavu z těsta)
       dily[]: {cislo, id, nazev, druhDilu ('vykrajovatko'|'razitko'|'forma'), kusu (na 1 sestavu), celkem, obrys (výřez v mm),
                poz, idx (síť v tiskové poloze, Z nahoru, stojí na Z = 0), objem, troj, barva, cc (výsledek CC.zObrysu u vykrajovátek)}
       sestava[]: {poz, idx, barva, krok, nazev} – kusy těsta po upečení v poloze složení
   CC_SKLAD.PREDVOLBY, DRUHY, popis(p), zarezSirka(s, uhel), navodStranky(vys, p, t) → strany pro PANTO_SAB.pdfStranky

   Výřez (kus těsta) je to, co člověk navrhuje: vnitřní líc břitu. Vnější obrys vykrajovátka = výřez odsazený
   ven o tloušťku stěny (s ostřím zevnitř o tloušťku ostří); stěnu, límec a ostří staví stejné CC.zObrysu
   jako u jednoho vykrajovátka – profil stěny stránky zůstává.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const CC = uzel ? require('./jadro.js') : window.CC;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const TAU = Math.PI * 2;
  const f = (x, d = 1) => G.fmt(x, d);
  // složené popisy (jméno uvnitř věty) se překládají po částech – celek by se na vzor slovníku nechytil
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  const DRUHY = {
    kvet: { znak: '🌸', nazev: 'Vrstvený květ' },
    listky: { znak: '🌹', nazev: 'Květ z lístků' },
    hvezda: { znak: '🎄', nazev: 'Hvězdy na sebe' },
    zasouvaci: { znak: '🧩', nazev: 'Zasouvací 3D tvar' },
    kalibrace: { znak: '📏', nazev: 'Kalibrace zářezů' },
  };
  const LISTKY = {
    ruze: { nazev: 'Růže', velikosti: 3, pocet: 15 },
    sedmikraska: { nazev: 'Sedmikráska', velikosti: 1, pocet: 16 },
    tulipan: { nazev: 'Tulipán', velikosti: 2, pocet: 6 },
    pivonka: { nazev: 'Pivoňka', velikosti: 3, pocet: 18 },
  };
  const MOTIVY = { stromek: 'Stromeček', hvezda: 'Hvězda', sobik: 'Sobík' };

  /* Barvy vykrajovátek: modré, tyrkysové, fialové, zelené – nikdy žlutá ani červená (to jsou barvy převisů v náhledu). */
  const BARVY = ['#6aa6fd', '#3fb8a0', '#9b87f5', '#4fb0dc', '#6cc07a', '#7f8ff0', '#35a3b5', '#b08ef0', '#5d9be0', '#4cbf96', '#8a7de8', '#57c0c8'];
  const BARVA_RAZITKA = '#8e9ab8', BARVA_FORMY = '#a98be6';
  // těsto po upečení v náhledu sestavy (převisy se tam nekreslí)
  const TESTO = { svetle: '#ecd3a6', pernik: '#b98250', listy: '#79b874', stred: '#f6ecd8' };
  const RUZOVE = ['#f5b9d4', '#ec9fc4', '#e086b6', '#d273a8', '#c4639b', '#b6568f'];
  const ZELENE = ['#7cc489', '#6db57b', '#5fa66d', '#539960', '#478c55', '#3d7f4a', '#357342', '#2e673b', '#285c35', '#22512f', '#1e472a', '#1a3e25'];

  const PREDVOLBY = [
    { id: 'kvet5', nazev: '🌸 Vrstvený květ – 5 lístků', popis: '3 vrstvy + střed + listy',
      s: { druh: 'kvet', kvetListku: 5, kvetVrstev: 3, kvetPrumer: 70, kvetKrok: 30, kvetTvar: 'kulate', kvetHloubka: 40, kvetStred: 'kolecko', kvetListy: true, kvetListu: 3, testo: 'linecke', tloustka: 4, sad: 6 } },
    { id: 'ruze', nazev: '🌹 Růže z lístků', popis: '3 velikosti, 15 lístků, forma',
      s: { druh: 'listky', listekDruh: 'ruze', listekVelikosti: 3, listkuNaKvet: 15, listekDelka: 40, forma: true, formaJamek: 4, formaHloubka: 7, testo: 'linecke', tloustka: 3, sad: 4 } },
    { id: 'stromek', nazev: '🎄 Stromeček z hvězd', popis: '9 velikostí 110–30 mm, výška 70 mm',
      s: { druh: 'hvezda', hvezdaCipu: 5, hvezdaHloubka: 42, hvezdaZaobleni: 1.5, hvezdaVelikosti: 9, hvezdaMax: 110, hvezdaMin: 30, stromVyska: 70, spicka: true, testo: 'linecke', tloustka: 5, sad: 2 } },
    { id: 'zasStromek', nazev: '🎄 Zasouvací stromeček', popis: '2 díly křížem, 90 mm',
      s: { druh: 'zasouvaci', zasMotiv: 'stromek', zasDilu: 2, zasVyska: 90, testo: 'stavebni', tloustka: 5, vule: 0.4, sad: 4 } },
    { id: 'zasHvezda', nazev: '⭐ Zasouvací hvězda', popis: '2 díly křížem, 80 mm',
      s: { druh: 'zasouvaci', zasMotiv: 'hvezda', zasDilu: 2, zasVyska: 80, testo: 'stavebni', tloustka: 5, vule: 0.4, sad: 4 } },
    { id: 'sobik', nazev: '🦌 Sobík (zasouvací)', popis: 'tělo + 2× nohy',
      s: { druh: 'zasouvaci', zasMotiv: 'sobik', zasVyska: 100, testo: 'stavebni', tloustka: 5, vule: 0.4, sad: 2 } },
    { id: 'kalibrace', nazev: '📏 Kalibrace zářezů 3–8 mm', popis: 'hřeben, 6 zářezů',
      s: { druh: 'kalibrace', kalibOd: 3, kalibDo: 8, kalibKrok: 1, testo: 'stavebni', vule: 0.4 } },
  ];

  /** Šířka zářezu pro plát tloušťky t (po upečení), který ho kříží pod úhlem uhel (90° = kříž): t/sin θ + t/|tan θ| + vůle. */
  function zarezSirka(tPeceny, uhel, vule) {
    const a = uhel * Math.PI / 180;
    return tPeceny / Math.sin(a) + tPeceny * Math.abs(Math.cos(a) / Math.sin(a)) + vule;
  }
  /** Odvozené hodnoty těsta: tloušťka po upečení, posun okraje. */
  function testo(s) {
    return { t: s.tloustka, tb: s.tloustka * (1 + s.nakynuti / 100), e: s.rozteceni, vule: s.vule };
  }

  function popis(q) {
    const s = q.sklad || {}, d = DRUHY[s.druh] || DRUHY.kvet;
    const dopl = s.druh === 'kvet' ? `${s.kvetListku} lístků, ${s.kvetVrstev} vrstvy, Ø ${Math.round(s.kvetPrumer)} mm`
      : s.druh === 'listky' ? `${(LISTKY[s.listekDruh] || LISTKY.ruze).nazev}, ${s.listkuNaKvet} lístků`
      : s.druh === 'hvezda' ? `${s.hvezdaVelikosti} velikostí, ${Math.round(s.hvezdaMax)}–${Math.round(s.hvezdaMin)} mm`
      : s.druh === 'zasouvaci' ? `${t(MOTIVY[s.zasMotiv] || '')} ${Math.round(s.zasVyska)} mm`
      : `${f(s.kalibOd)}–${f(s.kalibDo)} mm`;
    return `${d.znak} ${t(d.nazev)} – ${t(dopl)}`;
  }

  /* ==================================================================
     Výpočet sady
     ================================================================== */
  function vypocet(w, p) {
    const s = p.sklad, T = testo(s);
    const { CrossSection: CS, Manifold: M } = w;
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const H = [];
    const hl = (uroven, text, pole) => { if (!H.some(h => h.text === text)) H.push({ uroven, text, pole: pole || [] }); };
    try {
      /* ---------- 2D stavebnice ---------- */
      const poly = b => {
        let a = 0; for (let i = 0; i < b.length; i++) { const [x1, y1] = b[i], [x2, y2] = b[(i + 1) % b.length]; a += x1 * y2 - x2 * y1; }
        return k(new CS([a < 0 ? b.slice().reverse() : b]));
      };
      const kruh = (r, cx = 0, cy = 0, n) => k(k(CS.circle(r, n || Math.max(32, Math.min(160, Math.ceil(TAU * r / 0.5))))).translate([cx, cy]));
      const obd = (x0, x1, y0, y1) => k(k(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
      const sjed = a => k(CS.union(a.filter(Boolean)));
      const tah = (body, r) => sjed(body.slice(1).map((q, i) => k(CS.hull([kruh(r, body[i][0], body[i][1], 20), kruh(r, q[0], q[1], 20)]))));
      const elipsa = (cx, cy, rx, ry, uhel = 0) => {
        const b = []; for (let i = 0; i < 96; i++) { const a = i / 96 * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a), c = Math.cos(uhel * Math.PI / 180), sn = Math.sin(uhel * Math.PI / 180); b.push([cx + x * c - y * sn, cy + x * sn + y * c]); }
        return poly(b);
      };
      /** Zaoblí vypouklé rohy poloměrem rv (otevření) a vhloubené rd (uzavření). */
      const zaobli = (cs, rv, rd) => {
        let c = cs;
        if (rv > 0.01) c = k(k(c.offset(-rv, 'Round', 2, 48)).offset(rv, 'Round', 2, 48));
        if (rd > 0.01) c = k(k(c.offset(rd, 'Round', 2, 48)).offset(-rd, 'Round', 2, 48));
        return c;
      };
      /** CrossSection → největší obrys [{x, y}] proti směru hodinových ručiček + počet kusů. */
      const naObrys = cs => {
        const P = cs.toPolygons().map(b => b.map(q => ({ x: q[0], y: q[1] })));
        let nej = null, nejA = 0, kusu = 0;
        for (const b of P) { const a = CC.plocha(b); if (a > 1) kusu++; if (Math.abs(a) > nejA) { nejA = Math.abs(a); nej = b; } }
        return { body: nej ? CC.sjednotSmer(nej) : null, kusu };
      };
      const otocCS = (cs, st) => k(cs.rotate(st));

      /* ---------- vykrajovátko z výřezu ---------- */
      const kv = CC.upravKonstrukci(p, hl);
      const odsazeni = kv.wallThickness;   // mezi stěnami v zářezu zbude zářez − 2 × stěna
      const dily = [];
      let barvaI = 0;
      /* Vykrajovátko z výřezu – stejný profil stěny jako jedno vykrajovátko (límec dole, plná stěna, ostří zúžené nahoře,
         volitelně plynulý náběh límce), jen postavené z prstenců CrossSection a sjednocené manifoldem. Obrysy se odsazují
         robustně (clipper), takže úzké zářezy (dvojitá stěna, límec mezi nimi srůstá) i ostré tvary dají čistou síť.
         Ostří je zúžené po krocích ≤ 0,4 mm (schody míří nahoru – tisk bez podpor). Obrysy se zjednoduší o ≤ 0,02 mm
         (rychlost a počet trojúhelníků). Síť je jako u jednoho vykrajovátka zrcadlená v Y: v tiskové poloze ostřím nahoru,
         po obrácení ostřím dolů řeže výřez tak, jak je nakreslený. Díry ve výřezu se zaplní (vykrajovátko je jeden obrys). */
      const SEG = 24, EPS = 0.02;
      const odsad = (cs, d) => (Math.abs(d) < 1e-6 ? cs : k(k(cs.offset(d, 'Round', 2, SEG)).simplify(EPS)));
      const bezDer = cs => k(new CS(cs.toPolygons().filter(b => { let a = 0; for (let i = 0; i < b.length; i++) { const [x1, y1] = b[i], [x2, y2] = b[(i + 1) % b.length]; a += x1 * y2 - x2 * y1; } return a > 0; })));
      function vykrajovatko(id, nazev, csVyrez0, kusu, navic = {}) {
        const csPresny = bezDer(csVyrez0), csVyrez = k(csPresny.simplify(EPS));
        const v = naObrys(csPresny);
        if (!v.body) throw new Error(`${nazev}: výřez je prázdný.`);
        if (v.kusu > 1) hl('chyba', `${nazev}: výřez se rozpadá na ${v.kusu} kusy – zvětšete tvar nebo zúžte zářez.`, []);
        const sw = kv.wallThickness, sb = Math.min(kv.bladeThickness, sw), Hv = kv.height;
        const limecV = kv.collarOn ? kv.collarHeight : 0;
        const ostriV = Math.min(kv.bladeHeight, Hv - limecV - 0.2), zlom = Hv - ostriV;
        const Z = odsad(csVyrez, kv.bladeInside ? sb : sw);                 // vnější líc
        const Vin = kv.bladeInside ? odsad(csVyrez, sb - sw) : csVyrez;      // vnitřní líc u límce
        if (kv.bladeInside && naObrys(Vin).kusu > 1) hl('varovani', `${nazev}: s ostřím zevnitř se vnitřní líc v úzkém místě rozdělil – ztenčete stěnu.`, ['wallThickness']);
        const prsten = (vnejsi, vnitrni, z0, z1) => k(k(k(vnejsi.subtract(vnitrni)).extrude(z1 - z0)).translate([0, 0, z0]));
        const casti = [prsten(Z, Vin, 0, zlom)];
        const kroku = Math.max(3, Math.ceil(ostriV / 0.4)), dw = sw - sb;
        for (let i = 0; i < kroku; i++) {
          const z0 = zlom + i * ostriV / kroku, z1 = zlom + (i + 1) * ostriV / kroku, d = dw * (i + 1) / kroku;
          casti.push(kv.bladeInside ? prsten(Z, odsad(Vin, d), z0, z1) : prsten(odsad(Z, -d), Vin, z0, z1));
        }
        let L = null;
        if (kv.collarOn) {
          L = odsad(Z, kv.collarWidth);
          casti.push(prsten(L, Z, 0, limecV));
          const r = kv.collarFillet ? Math.min(kv.collarFilletRadius, kv.collarWidth, zlom - limecV - 0.2) : 0;
          if (r > 0.05) {
            const K = 4;
            for (let i = 0; i < K; i++) {
              const f0 = i / K * Math.PI / 2, f1 = (i + 1) / K * Math.PI / 2, sVen = r * (1 - Math.sin(f1));
              if (sVen > 0.01) casti.push(prsten(odsad(Z, sVen), Z, limecV + r * (1 - Math.cos(f0)), limecV + r * (1 - Math.cos(f1))));
            }
          }
        }
        const m = k(k(k(M.union(casti)).mirror([0, 1, 0])).simplify(1e-4));
        if (m.status() !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${m.status()}`);
        const sit = siti(m), rz = CC.rozsah(v.body);
        const o = { zaklad: naObrys(Z).body, vnitrni: naObrys(Vin).body, limec: L ? naObrys(L).body : null, nabeh: null };
        const d = Object.assign({ cislo: dily.length + 1, id, nazev, druhDilu: 'vykrajovatko', kusu, celkem: kusu * s.sad, obrys: v.body, plochaVyrezu: CC.plocha(v.body),
          rozmer: { s: rz.sirka, v: rz.vyska }, poz: sit.poz, idx: sit.idx, objem: m.volume(), troj: sit.idx.length / 3, barva: BARVY[barvaI++ % BARVY.length],
          teles: m.decompose().map(k).length, cc: { o, v: kv, rozsah: CC.rozsah(o.limec || o.zaklad) } }, navic);
        dily.push(d);
        return d;
      }
      // tiskové poznámky jako u jednoho vykrajovátka
      if (kv.wallThickness < 0.8) hl('varovani', 'Stěna pod 0,8 mm — v tiskovém programu nastavte jednu obvodovou stěnu, jinak ji nevytiskne.', ['wallThickness']);
      if (kv.bladeThickness < 0.4) hl('varovani', 'Ostří pod 0,4 mm tryska 0,4 mm nevytáhne souvisle.', ['bladeThickness']);
      if (kv.height < 10) hl('varovani', 'Výška pod 10 mm se špatně drží v prstech.', ['height']);
      if (s.druh !== 'kalibrace' && kv.height < T.tb + 4) hl('varovani', `Výška břitu ${f(kv.height)} mm je na plát ${f(T.tb, 1)} mm malá – vykrajovátko projde těstem jen o kousek.`, ['height']);
      /** Těleso z manifoldu → díl k tisku. */
      function dilZManifoldu(m0, id, nazev, druhDilu, barva, navic = {}) {
        const m = k(m0.simplify(1e-4));
        if (m.status() !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${m.status()}`);
        const sit = siti(m);
        const b = m.boundingBox();
        const d = Object.assign({ cislo: dily.length + 1, id, nazev, druhDilu, kusu: 1, celkem: 1, rozmer: { s: b.max[0] - b.min[0], v: b.max[1] - b.min[1], h: b.max[2] - b.min[2] },
          poz: sit.poz, idx: sit.idx, objem: m.volume(), troj: sit.idx.length / 3, barva, teles: m.decompose().map(k).length }, navic);
        dily.push(d);
        return d;
      }
      function siti(m) {
        const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties;
        const poz = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
        return { poz, idx: new Uint32Array(mesh.triVerts) };
      }

      /* ---------- sestava z upečeného těsta ---------- */
      const sestava = [], animKroky = [];
      // posun okraje při pečení; ostré rohy (Miter) – zaoblené dno zářezu by v sestavě narazilo do druhého dílu
      const pecene = cs => (Math.abs(T.e) > 0.01 ? k(cs.offset(T.e, 'Miter', 2)) : cs);
      /** Kus těsta: výřez po upečení vytažený na tloušťku po upečení; poloha transformací Manifoldu. */
      function kusTesta(cs, transform, barva, krok, nazev) {
        let m = k(k(pecene(cs).extrude(T.tb)));
        m = transform(m);
        const sit = siti(m);
        sestava.push({ poz: sit.poz, idx: sit.idx, barva, krok, nazev, m });
      }
      const ploche = (rot, z) => m => k(k(m.rotate([0, 0, rot])).translate([0, 0, z]));
      /** Svislý díl: profil v rovině XZ (osa x = a jde do počátku), tloušťka souměrně, otočený o uhel kolem Z, posunutý. */
      const svisle = (a, uhel, dx = 0, dy = 0, z0 = 0) => m => k(k(k(k(m.translate([-a, 0, -T.tb / 2])).rotate([90, 0, 0])).rotate([0, 0, uhel])).translate([dx, dy, z0]));

      /* ---------- tvary výřezů ---------- */
      /** Květ: n lístků, vnější poloměr R, údolí v (1 − hloubka)·R; první lístek nahoru (+y). */
      function kvetCS(R, n, tvar, hloubka) {
        const Rv = R * (1 - hloubka / 100), uh = Math.PI / n;
        if (tvar === 'spicate') {
          const b = [];
          for (let i = 0; i < 720; i++) {
            const th = i / 720 * TAU, x = ((th * n / TAU) % 1 + 1) % 1, tri = 2 * Math.min(x, 1 - x);
            const r = Rv + (R - Rv) * Math.pow(1 - tri, 1.6);
            b.push([-r * Math.sin(th), r * Math.cos(th)]);
          }
          return naPrumer(zaobli(poly(b), Math.min(1, R * 0.03), 0), R);
        }
        // kulaté lístky: kruhy na roztečné kružnici, jejich průsečíky leží v údolích na poloměru Rv
        const c = (R * R - Rv * Rv) / (2 * (R - Rv * Math.cos(uh))), rp = R - c;
        const casti = [kruh(Rv * 0.999)];
        for (let i = 0; i < n; i++) { const a = Math.PI / 2 + i * TAU / n; casti.push(kruh(rp, c * Math.cos(a), c * Math.sin(a))); }
        let cs = sjed(casti);
        if (tvar === 'srdcite') {
          const vyr = [];
          for (let i = 0; i < n; i++) { const a = Math.PI / 2 + i * TAU / n, d = R + rp * 0.12; vyr.push(kruh(rp * 0.3, d * Math.cos(a), d * Math.sin(a))); }
          cs = k(cs.subtract(sjed(vyr)));
          return naPrumer(zaobli(cs, 0.6, Math.min(1, R * 0.02)), R);
        }
        return naPrumer(zaobli(cs, 0, Math.min(0.8, R * 0.02)), R);
      }
      /** Hvězda s n cípy (cíp nahoru), vnitřní poloměr (1 − hloubka)·R, cípy zaoblené. */
      function hvezdaCS(R, n, hloubka, zaobleni) {
        const b = [], ri = R * (1 - hloubka / 100);
        for (let i = 0; i < 2 * n; i++) { const a = Math.PI / 2 + i * Math.PI / n, r = i % 2 ? ri : R; b.push([r * Math.cos(a), r * Math.sin(a)]); }
        return naPrumer(zaobli(poly(b), Math.min(zaobleni, R * 0.15), Math.min(zaobleni * 0.6, R * 0.1)), R);
      }
      /** Zaoblení cípů tvar zmenší – dorovná se, aby Ø (opsaná kružnice) odpovídal zadání. */
      function naPrumer(cs, R) {
        let rmax = 0; for (const b of cs.toPolygons()) for (const q of b) rmax = Math.max(rmax, Math.hypot(q[0], q[1]));
        return rmax > 0 && Math.abs(rmax - R) > 1e-4 ? k(cs.scale([R / rmax, R / rmax])) : cs;
      }
      /** Lístek (okvětní nebo list): základna na y = 0, špička na y = L; w(t) = poloviční šířka / L. */
      const PROFILY = {
        ruze: t => 0.46 * (0.28 + 0.72 * Math.sin(Math.min(t / 0.62, 1) * Math.PI / 2)) * (t < 0.62 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2))),
        pivonka: t => 0.475 * (0.26 + 0.74 * Math.sin(Math.min(t / 0.58, 1) * Math.PI / 2)) * (t < 0.58 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.58) / 0.42) ** 2))) * (t > 0.4 ? 1 + 0.055 * Math.sin((t - 0.4) * Math.PI * 9) : 1),
        sedmikraska: t => 0.12 * (0.55 + 0.45 * Math.sin(Math.min(t / 0.3, 1) * Math.PI / 2)) * (t < 0.85 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.85) / 0.15) ** 2))),
        tulipan: t => 0.31 * (0.35 + 0.65 * Math.sin(Math.min(t / 0.45, 1) * Math.PI / 2)) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.45) / 0.55), 1.6)), 0.7),
        list: t => 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + t * 0.96)), 0.75),
      };
      function listekCS(druh, L) {
        const w = PROFILY[druh], N = 90, P = [], Lv = [];
        for (let i = 0; i <= N; i++) { const t = i / N; P.push([Math.max(0, w(t)) * L, t * L]); }
        for (let i = N - 1; i >= 0; i--) Lv.push([-P[i][0], P[i][1]]);
        const b = P.concat(Lv).filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 1e-6);
        return zaobli(poly(b), Math.min(0.8, L * 0.02), 0);
      }
      /** Žilky lístku jako tahy (lokální souřadnice lístku). */
      function zilkyTahy(druh, L) {
        const w = PROFILY[druh], tahy = [[[0, 0.07 * L], [0, 0.84 * L]]];
        for (const t of [0.26, 0.44, 0.62]) for (const z of [-1, 1]) {
          const t2 = t + 0.16, x2 = z * 0.72 * w(t2) * L;
          tahy.push([[0, t * L], [x2 * 0.5, (t + 0.1) * L], [x2, t2 * L]]);
        }
        return tahy;
      }
      /** Razítko / vyhazovač: destička ve tvaru výřezu (o 0,5 mm menší, projde vykrajovátkem) s vystouplými žilkami. */
      function razitko(id, nazev, csVyrez, druh, L, kusu) {
        const desticka = k(csVyrez.offset(-0.5, 'Round', 2, 32));
        const okraj = k(csVyrez.offset(-1.4, 'Round', 2, 32));
        const zil = k(sjed(zilkyTahy(druh, L).map(b => tah(b, 0.45))).intersect(okraj));
        const m = k(M.union([k(desticka.extrude(2)), k(k(zil.extrude(0.9)).translate([0, 0, 2]))]));
        return dilZManifoldu(m, id, nazev, 'razitko', BARVA_RAZITKA, { kusu: 1, celkem: 1, pro: druh });
      }

      const druh = s.druh;
      let vnoreniRetez = [], zarez = null, vyska = 0;
      const kroky = [];
      const krokRozvalet = `Těsto rozválejte na ${f(T.t)} mm – nejlépe mezi dvěma lištami ${f(T.t)} mm, ať jsou všechny kusy stejně silné.`;
      const krokVykrojit = () => dily.filter(d => d.druhDilu === 'vykrajovatko').map(d => { const jm = t(d.nazev), sx = f(d.rozmer.s, 0), sy = f(d.rozmer.v, 0); return `Vykrajovátkem č. ${d.cislo} (${jm}, ${sx} × ${sy} mm) vykrojte ${d.celkem} ks.`; });
      const LEPIDLO = 'Kusy lepte královskou polevou (bílek + moučkový cukr) nebo rozpuštěnou čokoládou až po upečení a vychladnutí; vaječný bílek lepí jen syrové těsto (slepené kusy se pak pečou spolu).';

      if (druh === 'kvet') {
        /* ---------- 1. vrstvený květ ---------- */
        const n = s.kvetListku, N = s.kvetVrstev, k1 = 1 - s.kvetKrok / 100;
        const vrstvy = [];
        for (let i = 0; i < N; i++) {
          const D = s.kvetPrumer * Math.pow(k1, i);
          const cs = kvetCS(D / 2, n, s.kvetTvar, s.kvetHloubka);
          vrstvy.push({ cs, d: vykrajovatko('vrstva' + (i + 1), `Okvětí – vrstva ${i + 1} (Ø ${f(D, 0)} mm)`, cs, 1, { vrstva: i, prumer: D }) });
        }
        const Dp = s.kvetPrumer * Math.pow(k1, N - 1);
        let stred = null;
        if (s.kvetStred !== 'zadny') {
          // střed se musí vejít do nejmenší vrstvy i s límcem (sada se ukládá do sebe)
          const rMin = Math.min(...vrstvy[N - 1].d.cc.o.vnitrni.map(q => Math.hypot(q.x, q.y)));
          const volno = rMin - odsazeni - (kv.collarOn ? kv.collarWidth : 0) - 0.6;
          const Ds = Math.max(8, Math.min(s.kvetStred === 'tycinky' ? Dp * 0.62 : Dp * 0.52, 2 * volno / (s.kvetStred === 'tycinky' ? 1 : 1.02)));
          const cs = s.kvetStred === 'tycinky' ? kvetCS(Ds / 2, 12, 'kulate', 24) : kruh(Ds / 2);
          stred = { cs, d: vykrajovatko('stred', s.kvetStred === 'tycinky' ? `Střed – tyčinky Ø ${f(Ds, 0)} mm` : `Střed – kolečko Ø ${f(Ds, 0)} mm`, cs, 1, { prumer: Ds }) };
        }
        vnoreniRetez = vrstvy.map(x => x.d).concat(stred ? [stred.d] : []);
        let list = null;
        const Ll = s.kvetPrumer * 0.55;
        if (s.kvetListy) {
          const cs = listekCS('list', Ll);
          list = { cs, d: vykrajovatko('list', `Lístek listu – ${f(Ll, 0)} mm`, cs, s.kvetListu, { delka: Ll }) };
          if (s.zilky) razitko('razitko_list', 'Razítko žilek listu', cs, 'list', Ll);
        }
        // sestava: listy dole, vrstvy pootočené o půl lístku, střed navrch
        let z = 0, krok = 0;
        if (list) {
          for (let j = 0; j < s.kvetListu; j++) {
            const a = 180 / n + j * 360 / s.kvetListu;
            kusTesta(list.cs, m => k(k(k(m.translate([0, s.kvetPrumer * 0.12, 0])).rotate([0, 0, a])).translate([0, 0, 0])), ZELENE[j % 3], krok, 'List');
          }
          animKroky.push(`Na talíř položte ${s.kvetListu} lístky listu do hvězdy, doprostřed kapku polevy.`);
          z += T.tb; krok++;
        }
        vrstvy.forEach((x, i) => {
          const rot = i * 180 / n;
          x.d.rotace = rot; x.d.z = z;
          kusTesta(x.cs, ploche(rot, z), RUZOVE[i % RUZOVE.length], krok, x.d.nazev);
          animKroky.push(i === 0 ? (list ? 'Vrstva 1 (největší) na střed přes listy.' : 'Vrstva 1 (největší) na střed.')
            : `Kapka polevy, vrstva ${i + 1} pootočená o půl lístku (${f(rot % (360 / n), 1)}° proti vrstvě 1 – lístek na mezeru).`);
          z += T.tb; krok++;
        });
        if (stred) { kusTesta(stred.cs, ploche(0, z), TESTO.stred, krok, 'Střed'); animKroky.push('Navrch přilepte střed.'); z += T.tb; }
        vyska = z;
        kroky.push(krokRozvalet, ...krokVykrojit(),
          'Pečte kusy stejné velikosti spolu (malé se pečou rychleji). Nechte vychladnout na rovné podložce – prohnuté vrstvy na sebe nedosednou.',
          ...(s.zilky && list ? ['Hned po vykrojení vtiskněte do lístků listu razítko žilek (žilkami k těstu) a lístek jím vytlačte z vykrajovátka.'] : []),
          ...animKroky.map((t, i) => `Skládání ${i + 1}: ${t}`), LEPIDLO);
      } else if (druh === 'listky') {
        /* ---------- 2. květ z jednotlivých lístků ---------- */
        const L = s.listekDelka, nv = s.listekVelikosti, kd = s.listekDruh;
        const FAKTORY = { 1: [1], 2: [0.76, 1], 3: [0.62, 0.8, 1] }[nv];
        const VAHY = { 1: [1], 2: [1, 1], 3: [3, 5, 7] }[nv];
        const sv = VAHY.reduce((a, b) => a + b, 0);
        const pocty = VAHY.map(x => Math.max(1, Math.round(s.listkuNaKvet * x / sv)));
        pocty[pocty.length - 1] = Math.max(1, s.listkuNaKvet - pocty.slice(0, -1).reduce((a, b) => a + b, 0));
        const velikosti = FAKTORY.map((fk, i) => {
          const Li = L * fk, cs = listekCS(kd, Li);
          const jm = nv === 1 ? 'Lístek' : ['Malý lístek', 'Střední lístek', 'Velký lístek'][i + 3 - nv];
          return { cs, L: Li, pocet: pocty[i], d: vykrajovatko('listek' + (i + 1), `${t(jm)} – ${f(Li, 0)} mm`, cs, pocty[i], { delka: Li }) };
        });
        let stred = null;
        if (kd === 'sedmikraska') {
          const Ds = L * 0.62, cs = kruh(Ds / 2);
          stred = { cs, d: vykrajovatko('stred', `Střed – kolečko Ø ${f(Ds, 0)} mm`, cs, 1, { prumer: Ds }) };
        }
        vnoreniRetez = velikosti.slice().reverse().map(x => x.d);
        if (s.zilky) for (const x of velikosti) razitko('razitko' + x.d.cislo, `Razítko žilek – ${x.d.nazev.toLowerCase()}`, x.cs, kd, x.L);
        if (s.forma) {
          // forma na schnutí: deska s kulovými jamkami (tvar prohnutí lístku); tiskne se dnem dolů bez podpor
          const Dj = L * 1.15, hj = Math.min(s.formaHloubka, Dj * 0.45), Rs = (Dj * Dj / 4 + hj * hj) / (2 * hj), dno = 1.8, Tl = hj + dno;
          const sl = Math.min(3, s.formaJamek), ra = Math.ceil(s.formaJamek / sl), mez = 4;
          const W = sl * Dj + (sl + 1) * mez, Hh = ra * Dj + (ra + 1) * mez;
          const rr = Math.min(6, W / 4, Hh / 4);
          const deska = k(k(k(k(obd(rr, W - rr, rr, Hh - rr)).offset(rr, 'Round', 2, 48)).extrude(Tl)).translate([-W / 2, -Hh / 2, 0]));
          const jamky = [];
          for (let j = 0; j < s.formaJamek; j++) {
            const c = j % sl, r = Math.floor(j / sl);
            jamky.push(k(k(M.sphere(Rs, 96)).translate([-W / 2 + mez + Dj / 2 + c * (Dj + mez), -Hh / 2 + mez + Dj / 2 + r * (Dj + mez), Tl - hj + Rs])));
          }
          const m = k(deska.subtract(k(M.union(jamky))));
          dilZManifoldu(m, 'forma', `Forma na schnutí – ${s.formaJamek} jamky`, 'forma', BARVA_FORMY, { jamka: { prumer: Dj, hloubka: hj, polomer: Rs } });
        }
        // sestava: lístky po spirále (zlatý úhel), malé uvnitř, velké venku, čím dál víc rozevřené
        const vse = [];
        velikosti.forEach((x, i) => { for (let j = 0; j < x.pocet; j++) vse.push(x); });
        let krok = 0;
        const zaklad = 0;
        vse.forEach((x, j) => {
          const q = vse.length > 1 ? j / (vse.length - 1) : 1;
          let naklon, uhel, r;
          if (kd === 'sedmikraska') { naklon = 84; uhel = j * 360 / vse.length; r = L * 0.18; }
          else if (kd === 'tulipan') { naklon = j < 3 ? 10 : 24; uhel = (j % 3) * 120 + (j < 3 ? 0 : 60); r = j < 3 ? L * 0.05 : L * 0.12; }
          else { naklon = 6 + q * (kd === 'pivonka' ? 70 : 62); uhel = j * 137.5; r = L * (0.02 + q * 0.16); }
          kusTesta(x.cs, m => k(k(k(k(k(m.translate([0, 0, -T.tb / 2])).rotate([90, 0, 0])).rotate([-naklon, 0, 0])).translate([0, r, zaklad + T.tb / 2])).rotate([0, 0, uhel])), RUZOVE[Math.min(RUZOVE.length - 1, Math.floor(q * RUZOVE.length))], krok, x.d.nazev);
          const posl = j === vse.length - 1 || vse[j + 1] !== x;
          if (posl) { const jm = t(x.d.nazev); animKroky.push(kd === 'ruze' || kd === 'pivonka' ? `${jm}: ${x.pocet} ks po spirále, každý překrývá předchozí do poloviny.` : `${jm}: ${x.pocet} ks dokola.`); krok++; }
        });
        if (stred) { kusTesta(stred.cs, ploche(0, T.tb * 0.8), TESTO.stred, krok, 'Střed'); animKroky.push('Navrch střed – kolečko.'); }
        vyska = L;
        kroky.push(krokRozvalet, ...krokVykrojit(),
          ...(s.zilky ? ['Hned po vykrojení vtiskněte razítko žilek (žilkami k těstu) a lístek jím vytlačte z vykrajovátka.'] : []),
          ...(s.forma ? ['Lístky z hmoty (fondán, marcipán, modelovací čokoláda) prohněte ve formě a nechte zaschnout. Lístky z těsta tvarujte na zmačkaném alobalu – forma z PLA/PETG do trouby nepatří.'] : []),
          ...(kd === 'ruze' || kd === 'pivonka' ? ['Nejmenší lístek srolujte do poupěte, další lístky kolem něj přikládejte po spirále, vždy přes polovinu předchozího.'] : []),
          ...animKroky.map((t, i) => `Skládání ${i + 1}: ${t}`), LEPIDLO);
      } else if (druh === 'hvezda') {
        /* ---------- 3. hvězdy na sebe (stromeček) ---------- */
        const n = s.hvezdaCipu, Nv = s.hvezdaVelikosti;
        if (s.hvezdaMin >= s.hvezdaMax - 1) throw Object.assign(new Error('Nejmenší hvězda musí být menší než největší.'), { pole: ['sklad.hvezdaMin'] });
        const vel = [];
        for (let j = 0; j < Nv; j++) {
          const D = s.hvezdaMax - j * (s.hvezdaMax - s.hvezdaMin) / Math.max(1, Nv - 1);
          const cs = hvezdaCS(D / 2, n, s.hvezdaHloubka, s.hvezdaZaobleni);
          vel.push({ cs, D, pocet: 0, d: vykrajovatko('hvezda' + (j + 1), `Hvězda ${j + 1} – Ø ${f(D, 0)} mm`, cs, 0, { prumer: D }) });
        }
        const L = Math.max(Nv, Math.round(s.stromVyska / T.tb));
        if (L > Nv && Math.round(s.stromVyska / T.tb) > Nv) hl('info', `Na výšku ${f(s.stromVyska, 0)} mm je potřeba ${L} vrstev – některé velikosti se použijí víckrát.`, ['sklad.stromVyska']);
        if (Math.round(s.stromVyska / T.tb) < Nv) hl('info', `${Nv} velikostí po ${f(T.tb, 1)} mm dá výšku ${f(Nv * T.tb, 0)} mm – víc než zadaných ${f(s.stromVyska, 0)} mm.`, ['sklad.stromVyska']);
        let z = 0;
        const vrstvy = [];
        for (let m = 0; m < L; m++) {
          const j = Math.min(Nv - 1, Math.floor(m * Nv / L)), rot = (m * 180 / n) % 360;
          vel[j].pocet++;
          vrstvy.push({ j, rot, z });
          kusTesta(vel[j].cs, ploche(rot, z), ZELENE[Math.min(ZELENE.length - 1, Math.floor(j * ZELENE.length / Nv))], m, vel[j].d.nazev);
          animKroky.push(`${vel[j].d.nazev}, pootočená o půl cípu (${f(180 / n, 1)}°) proti předchozí.`);
          z += T.tb;
        }
        if (s.spicka) {
          const R = vel[Nv - 1].D / 2;
          vel[Nv - 1].pocet++;
          const dno = n % 2 ? R * Math.cos(Math.PI / n) : R;   // lichý počet cípů: nejníž jsou dva cípy, sudý: jeden
          kusTesta(vel[Nv - 1].cs, svisle(0, 0, 0, 0, z + dno - T.tb * 0.5), '#f4f1ea', L, 'Špička');
          animKroky.push('Na vrchol zapíchněte do polevy nejmenší hvězdu nastojato.');
          vyska = z + dno + R - T.tb * 0.5;
        } else vyska = z;
        for (const x of vel) { x.d.kusu = x.pocet; x.d.celkem = x.pocet * s.sad; }
        vnoreniRetez = vel.map(x => x.d);
        zarez = null;
        kroky.push(krokRozvalet, ...krokVykrojit(),
          'Pečte hvězdy podobné velikosti spolu, nejmenší vyndejte dřív. Nechte vychladnout naplocho.',
          `Skládejte od největší: na každou kapku polevy, další hvězdu pootočte o půl cípu (${f(180 / n, 1)}°), aby cípy šly do mezer. Celkem ${L} vrstev, výška ≈ ${f(vyska, 0)} mm.`,
          ...(s.spicka ? ['Na vrchol zapíchněte nejmenší hvězdu nastojato do kopečku polevy.'] : []),
          'Hotový stromeček poprašte moučkovým cukrem („sníh“).', LEPIDLO);
        const tbs = f(T.tb, 1), vys0 = f(L * T.tb, 0);
        H.push({ uroven: 'info', text: s.spicka ? `Stromeček: ${L} vrstev × ${tbs} mm (po upečení) = ${vys0} mm + špička.` : `Stromeček: ${L} vrstev × ${tbs} mm (po upečení) = ${vys0} mm.`, pole: ['sklad.stromVyska'] });
      } else if (druh === 'zasouvaci' || druh === 'kalibrace') {
        /* ---------- 4. zasouvací 3D tvar / 5. kalibrační hřeben ---------- */
        const e = T.e;
        if (druh === 'zasouvaci') {
          const Hc = s.zasVyska;
          let profilA, profilB = null, osyA, osaB, dilu, uhel;
          if (s.zasMotiv === 'sobik') {
            const q = Hc / 100;
            const P = (x, y) => [x * q, y * q];
            const telo = sjed([
              elipsa(0, 50 * q, 32 * q, 13 * q),
              tah([P(24, 56), P(33, 72), P(37, 77)], 6 * q),
              elipsa(41 * q, 78 * q, 9.5 * q, 6.2 * q, -22),
              elipsa(35 * q, 84 * q, 2.6 * q, 4.2 * q, 30),
              tah([P(37, 82), P(33, 92), P(25, 98)], 1.6 * q), tah([P(33.5, 91), P(39, 99)], 1.5 * q), tah([P(28.5, 95.5), P(26, 100)], 1.4 * q),
              tah([P(40, 83), P(41, 91), P(47, 97)], 1.5 * q), tah([P(41, 90), P(37, 96)], 1.3 * q),
              elipsa(-32 * q, 58 * q, 5 * q, 2.6 * q, 35),
            ]);
            profilA = zaobli(telo, 0.5, 1.2);
            const nohy = poly([P(-15, 0), P(-8, 0), P(-3.5, 30), P(3.5, 30), P(8, 0), P(15, 0), P(10.5, 38), P(12, 50), P(9, 57), P(-9, 57), P(-12, 50), P(-10.5, 38)]);
            profilB = zaobli(nohy, 1.2, 1.5);
            osyA = [20 * q, -20 * q]; osaB = 0; dilu = 3; uhel = 90;
          } else {
            const b = [];
            if (s.zasMotiv === 'stromek') {
              const R = [[0.40, 0], [0.22, 0.34], [0.31, 0.34], [0.14, 0.65], [0.22, 0.65], [0, 1]];
              for (const [x, y] of R) b.push([x * Hc, y * Hc]);
              for (let i = R.length - 2; i >= 0; i--) b.push([-R[i][0] * Hc, R[i][1] * Hc]);
              profilA = zaobli(poly(b), 1.2, 1.5);
            } else {
              const R = Hc / (1 + Math.cos(Math.PI / 5));
              const c = hvezdaCS(R, 5, 55, 1.6);
              profilA = k(c.translate([0, -c.bounds().min[1]]));   // zaoblené spodní cípy na y = 0 (stojí na stole)
            }
            osyA = [0]; osaB = 0; dilu = s.zasDilu; uhel = dilu === 3 ? 60 : 90;
          }
          const sirka = zarezSirka(T.tb, uhel, T.vule) + 2 * e;
          const interval = (cs, a) => { const x = k(cs.intersect(obd(a - 0.01, a + 0.01, -1e3, 1e3))); const b = x.bounds(); return [b.min[1], b.max[1]]; };
          const pas = (x, y0, y1) => obd(x - sirka / 2, x + sirka / 2, y0, y1);
          const zarezy = [];
          if (s.zasMotiv === 'sobik') {
            // tělo: zářezy zespodu u předních a zadních nohou; nohy: zářez shora
            const iB = interval(profilB, osaB);
            let csA = profilA, csB = profilB, zmB = null;
            for (const a of osyA) {
              const iA = interval(profilA, a), lo = Math.max(iA[0], iB[0]), hi = Math.min(iA[1], iB[1]), zm = (lo + hi) / 2;
              csA = k(csA.subtract(pas(a, -1e3, zm + e)));
              zarezy.push({ dil: 'telo', x: a, odkud: 'zdola', mez: zm + e, sirka, preryv: [lo, hi], hloubka: zm + e - lo });
              zmB = zm;
            }
            const iA0 = interval(profilA, osyA[0]), lo = Math.max(iA0[0], iB[0]), hi = Math.min(iA0[1], iB[1]);
            csB = k(csB.subtract(pas(osaB, zmB - e, 1e3)));
            zarezy.push({ dil: 'nohy', x: osaB, odkud: 'shora', mez: zmB - e, sirka, preryv: [lo, hi], hloubka: hi - (zmB - e) });
            const dA = vykrajovatko('telo', `Tělo sobíka – ${f(Hc, 0)} mm`, csA, 1, { zarezy: zarezy.filter(z => z.dil === 'telo') });
            const dB = vykrajovatko('nohy', 'Nohy (přední i zadní)', csB, 2, { zarezy: zarezy.filter(z => z.dil === 'nohy') });
            // sestava: nohy stojí napříč, tělo se nasune shora
            for (const [i, a] of osyA.entries()) kusTesta(csB, svisle(osaB, 90, a, 0, 0), TESTO.pernik, i, 'Nohy');
            kusTesta(csA, svisle(0, 0, 0, 0, 0), '#c48d5a', 2, 'Tělo');
            animKroky.push('Postavte přední nohy (zářezem nahoru).', 'Postavte zadní nohy rovnoběžně s předními.', 'Tělo nasuňte shora zářezy na obě nohy.');
            vyska = profilA.bounds().max[1];
            zarez = { sirka, uhel, hloubky: zarezy.map(z => z.hloubka), zarezy, dily: [dA.cislo, dB.cislo] };
          } else {
            const iA = interval(profilA, 0), L = iA[1] - iA[0];
            const jm = ['A', 'B', 'C'];
            const csD = [];
            if (dilu === 2) {
              const zm = iA[0] + L / 2;
              csD.push(k(profilA.subtract(pas(0, zm - e, 1e3))));
              csD.push(k(profilA.subtract(pas(0, -1e3, zm + e))));
              zarezy.push({ dil: 'A', x: 0, odkud: 'shora', mez: zm - e, sirka, preryv: iA, hloubka: iA[1] - (zm - e) });
              zarezy.push({ dil: 'B', x: 0, odkud: 'zdola', mez: zm + e, sirka, preryv: iA, hloubka: zm + e - iA[0] });
            } else {
              const z1 = iA[0] + L / 3, z2 = iA[0] + 2 * L / 3;
              csD.push(k(profilA.subtract(pas(0, z1 - e, 1e3))));
              csD.push(k(k(profilA.subtract(pas(0, z2 - e, 1e3))).subtract(pas(0, -1e3, z1 + e))));
              csD.push(k(profilA.subtract(pas(0, -1e3, z2 + e))));
              zarezy.push({ dil: 'A', x: 0, odkud: 'shora', mez: z1 - e, sirka, preryv: iA, hloubka: iA[1] - (z1 - e) });
              zarezy.push({ dil: 'B', x: 0, odkud: 'shora', mez: z2 - e, sirka, preryv: iA, hloubka: iA[1] - (z2 - e) });
              zarezy.push({ dil: 'B', x: 0, odkud: 'zdola', mez: z1 + e, sirka, preryv: iA, hloubka: z1 + e - iA[0] });
              zarezy.push({ dil: 'C', x: 0, odkud: 'zdola', mez: z2 + e, sirka, preryv: iA, hloubka: z2 + e - iA[0] });
            }
            const popisy = dilu === 2 ? ['zářez shora', 'zářez zespodu'] : ['zářez shora (1/3)', 'zářezy shora i zespodu', 'zářez zespodu (2/3)'];
            csD.forEach((cs, i) => vykrajovatko('dil' + jm[i], `Díl ${jm[i]} – ${popisy[i]}`, cs, 1, { zarezy: zarezy.filter(z => z.dil === jm[i]) }));
            const barvy = s.zasMotiv === 'stromek' ? ['#5fa66d', '#4f9660', '#6db57b'] : ['#e8c66a', '#dcb75a', '#f0d27a'];
            // hvězda z těsta je v náhledu světle zlatavá – sestava převisy neukazuje
            csD.forEach((cs, i) => kusTesta(cs, svisle(0, i * (dilu === 2 ? 90 : 60)), s.zasMotiv === 'stromek' ? barvy[i] : TESTO.svetle, i, 'Díl ' + jm[i]));
            animKroky.push(...(dilu === 2 ? ['Díl A postavte zářezem nahoru.', 'Díl B (zářezem dolů) nasuňte shora napříč – pod pravým úhlem.']
              : ['Díl A postavte zářezem nahoru.', 'Díl B nasuňte shora pootočený o 60°.', 'Díl C nasuňte shora pootočený o dalších 60°.']));
            vyska = iA[1];
            zarez = { sirka, uhel, hloubky: zarezy.map(z => z.hloubka), zarezy, preryv: L };
          }
          // stěny vykrajovátka v zářezu: mezi nimi musí zůstat mezera, jinak se slijí
          const mezera = sirka - 2 * odsazeni;
          if (mezera < 0.6) hl('chyba', `Zářez ${f(sirka, 2)} mm je na stěnu ${f(odsazeni, 2)} mm úzký – mezi stěnami v zářezu zbude ${f(mezera, 2)} mm (min. 0,6). Ztenčete stěnu nebo zvětšete tloušťku těsta.`, ['wallThickness']);
          kroky.push(krokRozvalet, 'Na tloušťce tady záleží nejvíc – podle ní je šířka zářezů.', ...krokVykrojit(),
            'Zbytek těsta ze zářezů vyberte špejlí, ještě než kusy přenesete na plech.',
            'Pečte naplocho; ještě teplé kusy můžete srovnat na prkénku, aby se nekroutily.',
            `Po vychladnutí zkuste zasunout „nasucho“. Drhne-li zářez, zbruste ho jemným struhadlem; je-li volný, přilepte spoj polevou. Zářez má ${f(sirka, 2)} mm pro plát ${f(T.tb, 1)} mm.`,
            ...animKroky.map((t, i) => `Skládání ${i + 1}: ${t}`), 'Spoje a postavení na talíři zajistěte kapkou královské polevy.');
        } else {
          // kalibrační hřeben: zářezy pro tloušťky kalibOd…kalibDo
          const tl = [];
          for (let t = s.kalibOd; t <= s.kalibDo + 1e-9 && tl.length < 12; t += s.kalibKrok) tl.push(Math.round(t * 100) / 100);
          if (tl.length < 2) throw Object.assign(new Error('Kalibrace potřebuje aspoň dvě tloušťky – zvětšete rozsah.'), { pole: ['sklad.kalibDo'] });
          const sir = tl.map(t => zarezSirka(t * (1 + s.nakynuti / 100), 90, T.vule) + 2 * e);
          const mez = 8, Hk = 30, zm = Hk / 2;
          const W = mez + sir.reduce((a, b) => a + b + mez, 0);
          let cs = obd(-W / 2, W / 2, 0, Hk);
          let x = -W / 2 + mez;
          const zarezy = [];
          sir.forEach((sw, i) => {
            cs = k(cs.subtract(obd(x, x + sw, zm - e, 1e3)));
            zarezy.push({ dil: 'hreben', x: x + sw / 2, odkud: 'shora', mez: zm - e, sirka: sw, tloustka: tl[i], preryv: [0, Hk], hloubka: Hk - (zm - e) });
            x += sw + mez;
          });
          cs = k(cs.subtract(poly([[-W / 2 - 1, -1], [-W / 2 + 5, -1], [-W / 2 - 1, 5]])));   // zkosený roh = strana nejtenčího zářezu
          const csZ = zaobli(cs, 0.8, 0);
          vykrajovatko('hreben', `Kalibrační hřeben ${f(tl[0])}–${f(tl[tl.length - 1])} mm`, csZ, 2, { zarezy });
          // sestava: dva hřebeny křížem v zářezu, který odpovídá zadané tloušťce
          let iz = tl.findIndex(t => t >= s.tloustka - 1e-9); if (iz < 0) iz = tl.length - 1;
          const xz = zarezy[iz].x;
          kusTesta(csZ, svisle(xz, 0), TESTO.svetle, 0, 'Hřeben 1');
          kusTesta(csZ, m => k(k(svisle(xz, 90)(m)).mirror([0, 0, 1])).translate([0, 0, Hk]), '#d8b98a', 1, 'Hřeben 2');
          animKroky.push('Hřeben 1 postavte zářezy nahoru.', `Hřeben 2 obráceně nasuňte do zářezu ${f(tl[iz])} mm.`);
          vyska = Hk;
          zarez = { sirka: sir[iz], uhel: 90, hloubky: zarezy.map(z => z.hloubka), zarezy, kalibrace: tl.map((t, i) => ({ t, sirka: sir[i] })) };
          kroky.push(`Těsto rozválejte na tloušťku, kterou chcete používat, a vykrojte 2 hřebeny (zkosený roh = nejtenčí zářez ${f(tl[0])} mm).`,
            'Upečte, nechte vychladnout.',
            'Druhý hřeben otočte a zkoušejte ho zasunout křížem do zářezů prvního, od nejtenčího. Zářez, který drží bez tlačení a neviklá se, platí.',
            'Jeho tloušťku zadejte v poli „Tloušťka plátu“ – zasouvací tvary pak dostanou stejný zářez.',
            ...zarezy.map((z, i) => `Zářez ${i + 1}: pro plát ${f(z.tloustka)} mm → šířka ${f(z.sirka, 2)} mm.`));
        }
      }

      /* ---------- vnoření sady ---------- */
      const pary = [];
      const retez = vnoreniRetez.slice().sort((a, b) => b.plochaVyrezu - a.plochaVyrezu);
      for (let i = 0; i + 1 < retez.length; i++) {
        const V = retez[i].cc.o, m = retez[i + 1].cc.o;
        // menší se do většího vloží na střed (lístky mají základnu na y = 0, květy a hvězdy střed v počátku)
        const rV = CC.rozsah(V.vnitrni), rM = CC.rozsah(m.limec || m.zaklad);
        const naStred = druh === 'listky';   // květy a hvězdy mají střed v počátku, lístky se srovnají na střed obálky
        const dx = naStred ? (rV.x0 + rV.x1 - rM.x0 - rM.x1) / 2 : 0, dy = naStred ? (rV.y0 + rV.y1 - rM.y0 - rM.y1) / 2 : 0;
        const pos = c => c.map(q => ({ x: q.x + dx, y: q.y + dy }));
        const vnejsi = [m.limec, m.zaklad, m.nabeh && m.nabeh.vrstvy[0] && m.nabeh.vrstvy[0].c].filter(Boolean).map(pos);
        let rez = Infinity;
        for (const c of vnejsi) for (const q of c) {
          const d = CC.vzdalenostOdObrysu(q.x, q.y, V.vnitrni);
          rez = Math.min(rez, CC.bodUvnitr(q, V.vnitrni) ? d : -d);
        }
        for (const q of V.vnitrni) if (CC.bodUvnitr(q, vnejsi[0])) rez = Math.min(rez, -CC.vzdalenostOdObrysu(q.x, q.y, vnejsi[0]));
        pary.push({ vetsi: retez[i].cislo, mensi: retez[i + 1].cislo, rezerva: rez, posun: [dx, dy] });
      }
      const vnoreni = retez.length > 1 ? { retez: retez.map(d => d.cislo), pary, ok: pary.every(x => x.rezerva >= 0.2), min: Math.min(...pary.map(x => x.rezerva)) } : null;
      if (vnoreni && !vnoreni.ok) {
        const spatne = pary.filter(x => x.rezerva < 0.2).map(x => `${x.mensi} do ${x.vetsi} (${f(x.rezerva, 1)} mm)`).join(', ');
        const pole = druh === 'kvet' ? ['sklad.kvetKrok'] : druh === 'hvezda' ? ['sklad.hvezdaVelikosti'] : ['sklad.listekVelikosti'];
        hl('varovani', `Sada se celá do sebe neuloží – nevejde se ${spatne}. ${druh === 'kvet' ? 'Zvětšete zmenšení vrstev.' : druh === 'hvezda' ? 'Ubere­te velikostí nebo zvětšete rozpětí / zaoblení cípů.' : 'Uberte velikostí.'}`, pole);
      } else if (vnoreni) hl('ok', `Sada se vnoří do sebe – nejmenší vůle ${f(vnoreni.min, 1)} mm.`, []);

      /* ---------- tiskové a bezpečnostní poznámky ---------- */
      const nejvetsi = Math.max(...dily.map(d => Math.max(d.rozmer.s, d.rozmer.v)));
      if (nejvetsi > 200) hl('varovani', `Největší díl má ${f(nejvetsi, 0)} mm – ověřte, že se vejde na podložku.`, druh === 'kvet' ? ['sklad.kvetPrumer'] : druh === 'hvezda' ? ['sklad.hvezdaMax'] : druh === 'zasouvaci' ? ['sklad.zasVyska'] : []);
      if (T.t < 3 && druh === 'zasouvaci') hl('varovani', 'Plát pod 3 mm je na zasouvací tvar křehký – stojící díly se lámou.', ['sklad.tloustka']);
      if (s.testo !== 'vlastni') hl('info', 'Nakynutí a roztečení jsou orientační (typické – ověřit 12/2026). Pro zasouvací tvary vytiskněte nejdřív kalibrační hřeben.', ['sklad.nakynuti']);

      const objem = dily.reduce((a, d) => a + d.objem, 0);
      return { druh, dily, sestava, kroky, animKroky, vnoreni, zarez, vyska, H, objem, T, troj: dily.reduce((a, d) => a + d.troj, 0) };
    } catch (err) {
      return { druh: s.druh, dily: [], sestava: [], kroky: [], animKroky: [], H, chyba: err && err.message || String(err), polePlochy: err && err.pole };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /* ==================================================================
     Návod k tisku (A4 na výšku): kusovník, postup, šablony výřezů 1:1.
     Prvky pro PANTO_SAB.pdfStranky / svgStrana: {t:'l', b:[[x,y]…], s, z, d} · {t:'c', cx, cy, r, s, f} · {t:'txt', x, y, h, txt, a, b}
     ================================================================== */
  function zalom(text, znaku) {
    const slova = String(text).split(/\s+/), r = [];
    let ted = '';
    for (const w of slova) { if ((ted + ' ' + w).trim().length > znaku && ted) { r.push(ted); ted = w; } else ted = (ted + ' ' + w).trim(); }
    if (ted) r.push(ted);
    return r;
  }
  function navodStranky(vys, p, t = x => x) {
    const W = 210, Hs = 297, M0 = 14, strany = [];
    let P = [], y = 0;
    const nova = () => { P = []; strany.push({ W, H: Hs, prvky: P }); y = M0 + 4; };
    const txt = (x, yy, h, s, a, b) => P.push({ t: 'txt', x, y: yy, h, txt: s, a: a || 'l', b: !!b });
    const cara = (b, s, z, d) => P.push({ t: 'l', b, s: s || 0.25, z: !!z, d });
    const odstavec = (s, h = 3.2, odsaz = 0) => {
      for (const r of zalom(s, Math.floor((W - 2 * M0 - odsaz) / (h * 0.52)))) { if (y > Hs - M0 - 6) nova(); txt(M0 + odsaz, y, h, r); y += h * 1.45; }
    };
    nova();
    const s = p.sklad, d = DRUHY[s.druh];
    txt(M0, y, 6, t(d.nazev) + (p.nazev ? ' – ' + p.nazev : ''), 'l', true); y += 9;
    odstavec(`${t('Těsto')}: ${f(vys.T.t)} mm (${t('po upečení')} ≈ ${f(vys.T.tb, 1)} mm), ${t('sad')}: ${s.sad}. ${t('Rozměry výřezů jsou vnitřní líc břitu.')}`, 3);
    y += 2;
    txt(M0, y, 4, t('Kusovník'), 'l', true); y += 6;
    const sl = [M0, M0 + 10, M0 + 110, M0 + 150, M0 + 170];
    txt(sl[0], y, 2.8, '#', 'l', true); txt(sl[1], y, 2.8, t('Díl'), 'l', true); txt(sl[2], y, 2.8, t('Rozměr (mm)'), 'l', true); txt(sl[3], y, 2.8, t('na sadu'), 'l', true); txt(sl[4], y, 2.8, t('celkem'), 'l', true);
    y += 1.5; cara([[M0, y], [W - M0, y]], 0.3); y += 4;
    for (const x of vys.dily) {
      if (y > Hs - M0 - 6) nova();
      txt(sl[0], y, 2.8, String(x.cislo)); txt(sl[1], y, 2.8, t(x.nazev).slice(0, 58));
      txt(sl[2], y, 2.8, `${f(x.rozmer.s, 0)} × ${f(x.rozmer.v, 0)}${x.rozmer.h ? ' × ' + f(x.rozmer.h, 0) : ''}`);
      txt(sl[3], y, 2.8, x.druhDilu === 'vykrajovatko' ? String(x.kusu) : '–'); txt(sl[4], y, 2.8, x.druhDilu === 'vykrajovatko' ? String(x.celkem) : '1');
      y += 4.6;
    }
    y += 3;
    txt(M0, y, 4, t('Postup'), 'l', true); y += 6;
    vys.kroky.forEach((k, i) => { odstavec(`${i + 1}. ${t(k)}`, 3, 0); y += 0.8; });   // přeložit celou větu před zalomením
    y += 2;
    odstavec(t('Bezpečnost: vykrajovátka z PLA/PETG jsou na krátký kontakt s těstem. Tiskněte z materiálu určeného pro styk s potravinami, myjte ve vlažné vodě (ne v myčce), poškrábaná vyměňte – v rýhách se drží bakterie.'), 2.6);
    // šablony výřezů 1:1 (každá s číslem a rozměrem), kontrolní čtverec 50 mm
    const vyrezy = vys.dily.filter(x => x.druhDilu === 'vykrajovatko');
    nova();
    txt(M0, y, 4.5, t('Šablony výřezů 1:1'), 'l', true);
    txt(W - M0, y, 2.6, t('kontrolní čtverec 50 mm – změřte po tisku'), 'r');
    cara([[W - M0 - 50, y + 3], [W - M0, y + 3], [W - M0, y + 53], [W - M0 - 50, y + 53]], 0.3, true);
    y += 6;
    let x0 = M0, radek = 0, yr = y + 52;
    for (const v of vyrezy) {
      const r = CC.rozsah(v.obrys), sw = r.sirka + 6, sh = r.vyska + 10;
      if (x0 + sw > W - M0 && x0 > M0) { x0 = M0; yr += radek + 4; radek = 0; }
      if (yr + sh > Hs - M0) { nova(); x0 = M0; yr = y; radek = 0; }
      const ox = x0 + 3 - r.x0, oy = yr + 7 + r.y1;
      cara(v.obrys.map(q => [ox + q.x, oy - q.y]), 0.3, true);
      txt(x0 + 3, yr + 4, 2.6, `${v.cislo}. ${t(v.nazev)}`.slice(0, Math.max(12, Math.floor(sw / 1.4))), 'l', true);
      x0 += sw + 4; radek = Math.max(radek, sh);
    }
    return strany;
  }

  const API = { DRUHY, LISTKY, MOTIVY, PREDVOLBY, BARVY, vypocet, popis, zarezSirka, testo, navodStranky, zalom };
  if (uzel) module.exports = API; else window.CC_SKLAD = API;
})();
