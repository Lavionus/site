/* Dřevěné mlýnské převody – kusovník s hrubými rozměry, postup stavby a měřicí tabulka (bez DOM, běží i v node). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', K = uzel ? require('./jadro.js') : window.DPREV, f = K.fmt, PI = Math.PI;

  /** Přídavky na hrubý řez [délka, šířka, tloušťka] podle velikosti převodu. */
  const pridavky = P => (P >= 60 ? [20, 8, 5] : P >= 25 ? [10, 4, 3] : [5, 2, 1]);

  /** Kusovník: [{poz, id, nazev, ks, zasoba, drevo, cisty, hruby, objem (m³ hrubého řeziva), pozn}]. */
  function kusovnik(p, o) {
    const out = [], [dl, ds, dt] = pridavky(o.p), k = p.kolo, s = p.past, zas = n => Math.max(1, Math.ceil(n * 0.1));
    const hr = (l, w, t) => [Math.ceil(l + dl), Math.ceil(w + ds), Math.ceil(t + (w === t ? ds : dt))], obj = (h, n) => h[0] * h[1] * h[2] * n / 1e9, tx = r => r.map(x => f(x)).join(' × ');
    const D = d => K.DREVA[d].nazev;
    const pridej = (poz, id, nazev, ks, drevo, roz, x = {}) => { const h = x.hruby || hr(...roz); out.push(Object.assign({ poz, id, nazev, ks, zasoba: 0, drevo: drevo ? D(drevo) : '', rez: drevo && !x.hrubyText && !x.deska ? h : null, cisty: tx(roz), hruby: tx(h), objem: drevo ? obj(h, ks + (x.zasoba || 0)) : 0, pozn: '' }, x, x.hruby ? { hruby: tx(h) } : {}, x.hrubyText ? { hruby: x.hrubyText, objem: 0 } : {})); };
    const tyc = (d, l) => [Math.ceil(l + dl), Math.ceil(d + ds), Math.ceil(d + ds)];
    if (o.kulaty) pridej(1, 'palec', 'Kolík palečného kola', o.N2, p.palec.drevo, [o.delkaPalce, 2 * o.t0, 2 * o.t0], { zasoba: zas(o.N2), cisty: `Ø ${f(2 * o.t0)} × ${f(o.delkaPalce)}`, hruby: tyc(2 * o.t0, o.delkaPalce), pozn: 'léta podél kolíku' });
    else pridej(1, 'palec', 'Palec', o.N2, p.palec.drevo, [o.delkaPalce, o.b, 2 * o.t0], { zasoba: zas(o.N2), pozn: 'léta podél palce, štípané, bez suků' });
    if (o.presah) pridej(2, 'kolik_palce', 'Zajišťovací kolík palce', o.N2, 'akat', [o.ts + 2.6 * p.palec.kolik, p.palec.kolik, p.palec.kolik], { zasoba: zas(o.N2), cisty: `Ø ${f(p.palec.kolik)} × ${f(o.ts + 2.6 * p.palec.kolik, 0)}`, hruby: tyc(p.palec.kolik, o.ts + 2.6 * p.palec.kolik), pozn: 'mírně kuželový' });
    if (o.loukote) {
      const r = o.ram;
      o.louk.forEach((l, i) => pridej(3 + (i ? 'b' : o.louk.length > 1 ? 'a' : ''), 'loukot', `Loukoť na ${l.palcu} palců`, l.kusu, k.drevo, [l.tetiva, l.vyska, o.tv], { pozn: 'léta podél loukotě' }));
      pridej(4, 'kolik_vence', 'Kolík věnce', o.koliky2.length, 'akat', [k.B, k.kolikD, k.kolikD], { zasoba: 2, cisty: `Ø ${f(k.kolikD)} × ${f(k.B)}`, hruby: tyc(k.kolikD, k.B), pozn: 'skrz všechny vrstvy' });
      pridej(5, 'rameno', 'Rameno', r.kusu, k.drevo, [r.L, r.S, r.T], { pozn: r.typ === 'objimka' ? 'dvě dvojice, přeplátované' : 'dvě, uprostřed přeplátované' });
      if (r.typ === 'objimka') pridej(6, 'klin', 'Klín', 8, 'akat', [r.klinL, r.klinB, 0.68 * k.klin], { zasoba: 2, pozn: 'čtyři dvojice protiběžně' });
      else pridej(6, 'vlozka', 'Vložka dlabu', 2, 'akat', [0.48 * p.h2.d + 0.25 * o.p, r.S, r.T / 2], { pozn: 'nad druhým trámem v hřídeli' });
    } else pridej(3, 'kotouc', 'Kotouč kola', 1, k.drevo, [2 * o.Ro, 2 * o.Ro, k.B], { deska: true, cisty: `Ø ${f(2 * o.Ro)} × ${f(k.B)}`, pozn: p.kolo.drevo === 'preklizka' ? 'slepený z desek' : 'slepený, vrstvy léty napříč' });
    const tvarH = h => (h.tvar === 'kulaty' ? 'Ø ' : '') + f(h.d);
    const st = o.st, konce = (h, z) => (st ? st.cepy[h].filter(c => c.mat === 'drevo').reduce((L, c) => [Math.min(L[0], c.z0), Math.max(L[1], c.z1)], z.slice()) : z), dl0 = z => z[1] - z[0], h2L = dl0(konce('h2', o.h2z)), h1L = dl0(konce('h1', o.h1z));
    const hrid = (h, L) => (st ? { cisty: `${tvarH(h)} × ${f(L, 0)}` } : { cisty: `${tvarH(h)}, délka podle stavby`, hrubyText: `${Math.ceil(h.d + ds)} × ${Math.ceil(h.d + ds)}` });
    pridej(7, 'hridel2', 'Hřídel kola', 1, K.drevoHridele(p), [h2L, p.h2.d, p.h2.d], { ...hrid(p.h2, h2L), pozn: K.NAZVY.hridel[p.h2.tvar] });
    pridej(8, 'celo', o.koliky ? 'Kotouč malého kola' : 'Čelo cévníku', o.koliky ? 1 : 2, s.dreveCela, [2 * (o.Rc - o.obruc), 2 * (o.Rc - o.obruc), s.celo], { deska: true, cisty: `Ø ${f(2 * (o.Rc - o.obruc))} × ${f(s.celo)}`, pozn: 'bez suků u děr' });
    pridej(9, 'ceva', o.koliky ? 'Kolík malého kola' : 'Céva', o.N1, s.drevo, [o.delkaCevy, s.ceva, s.ceva], { zasoba: zas(o.N1), cisty: `Ø ${f(s.ceva)} × ${f(o.delkaCevy)}`, hruby: tyc(s.ceva, o.delkaCevy), pozn: o.cepD < s.ceva ? `konce osazené na Ø ${f(o.cepD)}` : 'léta podél' });
    if (o.obruc) out.push({ poz: 10, id: 'obruc', nazev: 'Obruč', ks: o.koliky ? 1 : 2, zasoba: 0, drevo: 'ocel', cisty: `${f(0.5 * s.celo)} × ${f(o.obruc)}, délka ${f(2 * PI * (o.Rc - o.obruc / 2), 0)}`, hruby: '–', objem: 0, pozn: 'natáhnout zahřátou' });
    pridej(11, 'hridel1', 'Hřídel pastorku', 1, K.drevoHridele(p), [h1L, p.h1.d, p.h1.d], { ...hrid(p.h1, h1L), pozn: K.NAZVY.hridel[p.h1.tvar] });
    if (st) stolice(p, o, pridej, out);
    return out;
  }
  /** Díly stolice: poz. 12 prahy, 13 sloupky, 14 příčníky, 15 vzpěry, 16 ložiska, 17 klika, 18 čepy. */
  function stolice(p, o, pridej, out) {
    const st = o.st, sk = { prah: 12, sloupek: 13, vzpera: 15, lozisko: 16, viko: 16 }, celk = T => T.cepy.reduce((L, c) => [Math.min(L[0], c[0]), Math.max(L[1], c[1])], [0, T.L]);
    const cis = T => sk[T.id] || 14, pocet = {}, uz = {}; st.tramy.forEach(T => { pocet[cis(T)] = (pocet[cis(T)] || 0) + 1; });
    for (const T of st.tramy.slice().sort((a, b) => cis(a) - cis(b))) {
      const c = cis(T), i = uz[c] = (uz[c] || 0) + 1, L = celk(T); T.poz = c + (pocet[c] > 1 ? String.fromCharCode(96 + i) : '');
      pridej(T.poz, 'st_' + T.id, T.nazev, T.mista.length, /lozisko|viko/.test(T.id) ? 'habr' : p.ulozeni.drevo, [L[1] - L[0], Math.max(T.b, T.h), Math.min(T.b, T.h)], { pozn: T.id === 'sloupek' ? (T.predni ? 'vpředu, délka i s čepy' : 'délka i s čepy') : T.id === 'vzpera' ? 'konce šikmo pod 45°' : T.id === 'lozisko' ? `žlábek R ${f(T.diry[0].r)}` : T.horni ? 'leží na sloupcích' : T.cepy.length ? 'délka i s čepy' : '' });
    }
    if (st.klika) { pridej('17a', 'st_klika', 'Rameno kliky', 1, p.ulozeni.drevo, [st.klika.Rk + st.klika.bw, st.klika.bw, st.klika.tl]); pridej('17b', 'st_klika', 'Držadlo kliky', 1, 'buk', [st.klika.tl + st.klika.drz, 2 * st.klika.rd, 2 * st.klika.rd], { cisty: `Ø ${f(2 * st.klika.rd)} × ${f(st.klika.tl + st.klika.drz)}` }); }
    const cep = ['h2', 'h1'].map(h => [h, st.cepy[h].filter(c => c.mat === 'kov')]).filter(x => x[1].length);
    cep.forEach(([h, C], i) => { const d = 2 * C[0].r, l = Math.max(...C.map(c => c.z1 - c.z0)); out.push({ poz: '18' + (cep.length > 1 ? 'ab'[i] : ''), id: 'st_cep', nazev: h === 'h2' ? 'Čep hřídele kola' : 'Čep hřídele pastorku', ks: C.length, zasoba: 0, drevo: 'ocel', cisty: `Ø ${f(d)} × ${f(l + zaraz(o, h, C[0].r), 0)}`, hruby: '–', objem: 0, rez: null, pozn: `z toho ${f(zaraz(o, h, C[0].r), 0)} mm v hřídeli` }); });
  }
  /** Jak hluboko se železný čep zaráží do hřídele. */
  const zaraz = (o, h, r) => Math.floor(Math.min(6 * r, 0.4 * (o[h + 'z'][1] - o[h + 'z'][0])));

  /** Nářezový plán: díly z hranolů a fošen poskládané na délku řeziva (od nejdelšího, mezera na řez).
      [{drevo, s, t, ks, delka, tyce: [{ks, delka, useky: [{poz, nazev, l, n}], zbytek}]}] */
  function narez(p, o, kus) {
    const S = p.vykres.rezivo, rez = o.p >= 60 ? 5 : 3, G = {};
    for (const x of kus) if (x.rez) { const [l, a, b] = x.rez, s = Math.max(a, b), t = Math.min(a, b), k = `${x.drevo}|${s}|${t}`; (G[k] = G[k] || { drevo: x.drevo, s, t, dily: [] }).dily.push({ poz: x.poz, nazev: x.nazev, l, n: x.ks + x.zasoba }); }
    return Object.values(G).sort((a, b) => a.drevo.localeCompare(b.drevo) || b.s * b.t - a.s * a.t).map(g => {
      const tyce = [];
      for (const d of g.dily.sort((a, b) => b.l - a.l)) for (let i = 0; i < d.n; i++) {
        let T = tyce.find(y => y.zbytek >= d.l); if (!T) { const delka = d.l <= S ? S : Math.ceil(d.l / 500) * 500; T = { delka, zbytek: delka, useky: [] }; tyce.push(T); }
        T.zbytek = Math.max(0, T.zbytek - d.l - rez); const u = T.useky[T.useky.length - 1]; if (u && u.poz === d.poz) u.n++; else T.useky.push({ poz: d.poz, nazev: d.nazev, l: d.l, n: 1 });
      }
      const m = new Map(); for (const T of tyce) { const j = JSON.stringify([T.delka, T.useky]); if (m.has(j)) m.get(j).ks++; else m.set(j, Object.assign({ ks: 1 }, T)); }
      const vse = [...m.values()]; return { drevo: g.drevo, s: g.s, t: g.t, ks: tyce.length, tyce: vse, metru: tyce.reduce((a, T) => a + T.delka, 0) / 1000, vyuziti: 1 - tyce.reduce((a, T) => a + T.zbytek, 0) / tyce.reduce((a, T) => a + T.delka, 0) };
    });
  }
  const rezivo = kus => { const m = {}; for (const x of kus) if (x.objem) m[x.drevo] = (m[x.drevo] || 0) + x.objem; return m; };

  /** Postup stavby: [{nadpis, kroky: [text]}]. */
  function postup(p, o) {
    const k = p.kolo, s = p.past, P = [], F = x => f(x), r = o.ram;
    const A = (nadpis, ...kroky) => P.push({ nadpis, kroky: kroky.filter(Boolean) });
    A('Dřevo a příprava',
      `Palce a cévy naštípejte z rovného dřeva (${K.DREVA[p.palec.drevo].nazev}), léta musí běžet po celé délce. Nechte vyschnout; vlhké se ve věnci uvolní.`,
      'Vytiskněte šablony 1 : 1 a změřte kontrolní úsečku 100 mm. Šablonu palce přeneste na plech nebo překližku.',
      'Nejdřív udělejte tři palce a dvě cévy na zkoušku. Rozteč zkontrolujte na prkně, než začnete dlabat věnec.');
    if (o.loukote) {
      A('Věnec z loukotí',
        `Nařežte loukotě podle šablony: ${o.louk.map(l => `${l.kusu} ks na ${l.palcu} palců`).join(', ')}. Spára leží vždy uprostřed mezi dvěma palci.`,
        `Na rovné podlaze narýsujte kružnice o poloměru ${F(o.Ro)}, ${F(o.R2)} a ${F(o.Ri)} mm a složte na nich vrstvy. Každá další je proti předchozí posunutá o půl loukotě.`,
        `Vrstvy stáhněte svěrkami a provrtejte pro kolíky Ø ${F(k.kolikD)} mm (${o.koliky2.length} ks). Kolíky narazte suché.`);
      if (r.typ === 'objimka') A('Kříž ramen',
        `Přeplátujte čtyři trámy do poloviny tloušťky (${F(r.T / 2)} mm). Uprostřed zůstane čtvercový otvor ${F(r.sedlo + 2 * k.klin)} mm.`,
        `Konce trámů ztenčete na ${F(r.zap)} mm a zapusťte do zadní vrstvy věnce, aby záda lícovala. Zakolíkujte.`,
        'Teprve na hotovém věnci s rameny dlabejte otvory pro palce. Některé procházejí i plátem ramene.');
      else A('Ramena skrz hřídel',
        `V hřídeli vydlabejte dva průchozí otvory do kříže: ${F(r.S)} × ${F(r.T)} mm a ${F(r.S)} × ${F(1.5 * r.T)} mm.`,
        `První trám protáhněte výřezem nahoru. Druhý prostrčte nad ním, spusťte do přeplátování a zajistěte vložkami ${F(r.T / 2)} mm.`,
        `Konce trámů ztenčete na ${F(r.zap)} mm, zapusťte do zadní vrstvy věnce a zakolíkujte.`,
        'Teprve na hotovém věnci s rameny dlabejte otvory pro palce.');
    } else A('Kotouč kola', `Slepte kotouč Ø ${F(2 * o.Ro)} × ${F(k.B)} mm. U masivu klaďte vrstvy léty napříč, aby se nekroutil.`, `Vyřízněte otvor pro hřídel a vyznačte roztečnou kružnici o poloměru ${F(o.R2)} mm.`);
    A('Rozdělení a dlaby',
      o.celni ? `Dělení rýsujte na čele věnce na kružnici o poloměru ${F(o.Ro)} mm: kružítko nastavte na ${f(2 * o.Ro * Math.sin(PI / o.N2), 2)} mm a obejděte celý obvod.` : `Kružítko nastavte na ${f(o.tetivaPalcu, 2)} mm a obejděte roztečnou kružnici. Po ${o.N2} krocích musíte skončit v prvním bodě.`,
      'Když nevychází, změňte rozevření o desetinu a zkuste to znovu. Chybu nikdy nenechávejte na poslední palec.',
      o.kulaty ? `Vyvrtejte ${o.N2} děr Ø ${F(o.ts)} mm${o.slepy ? `, hlubokých ${F(o.hloubka)} mm, kolmo na osu` : ''}. Použijte stojanovou vrtačku nebo vedení.` : `Vydlabejte ${o.N2} otvorů ${F(o.bs)} × ${F(o.ts)} mm${o.slepy ? `, hlubokých ${F(o.hloubka)} mm` : ' z obou stran do středu'}. Palec má jít dorazit palicí, ne prostrčit rukou.`);
    A('Palce',
      o.kulaty ? `Hlavu kolíku zaoblete podle šablony, vyčnívá ${F(o.s + o.ha)} mm.` : `Palec opracujte podle šablony: hlava ${F(o.s + o.ha)} mm, dřík ${F(o.bs)} × ${F(o.ts)} mm. Osazení musí dosednout na věnec po celé ploše.`,
      o.presah ? `Za věncem provrtejte dřík pro kolík Ø ${F(p.palec.kolik)} mm. Díra ať o 1–2 mm zasahuje pod líc věnce, kolík pak palec dotáhne.` : 'Palce zalepte a zkontrolujte výšku podle příložníku.',
      'Kolo otáčejte proti pevnému hrotu a palce, které vyčnívají, srovnejte. Rozdíl výšky nejvýš 1 % rozteče.');
    A(o.koliky ? 'Malé kolo' : 'Cévník',
      o.koliky ? `Vyvrtejte ${o.N1} děr Ø ${F(o.cepD)} mm na kružnici o poloměru ${F(o.R1)} mm (tětiva ${f(o.tetivaCev, 2)} mm) a zalepte kolíky.` : `Obě čela vrtejte najednou, sešroubovaná k sobě: ${o.N1} děr Ø ${F(o.cepD)} mm na kružnici o poloměru ${F(o.R1)} mm, tětiva ${f(o.tetivaCev, 2)} mm. Označte je, ať je nesložíte pootočená.`,
      o.obruc ? 'Na čela natáhněte zahřáté obruče, než začnete vrtat.' : '',
      o.koliky ? '' : `Mezi čely musí zůstat ${F(o.volna)} mm. Cévy nelepte: opotřebené se vyrážejí a mění, volně otočné se obrušují rovnoměrně.`,
      p.h1.tvar === 'kulaty' ? 'Na kulatém hřídeli zajistěte čela kolíkem napříč nebo perem.' : '');
    if (o.st) {
      const st = o.st, t = st.t, kul2 = p.h2.tvar === 'kulaty', kul1 = p.h1.tvar === 'kulaty';
      A('Stolice',
        `Do prahů vydlabejte otvory pro sloupky a sloupky osaďte. Osy sloupků jsou ${F(2 * st.w)} mm od sebe.`,
        'Střední příčníky a rozpěry vložte mezi sloupky ještě před sklopením druhého prahu. Čepy procházejí sloupkem a zajistí je klínek.',
        `Vzpěry přibijte nebo zakolíkujte na vnější stranu krajních sloupků. Úhlopříčky půdorysu i stojanů musí být stejné, rozdíl nejvýš ${F(Math.max(0.5, 0.02 * t))} mm.`,
        `Osa kola leží ${F(st.vOsy)} mm nad podlahou. Horní příčníky jen nasaďte na čepy sloupků, nelepte je: snímají se při vkládání hřídelů.`);
      A('Hřídele a ložiska',
        kul2 && (kul1 || !o.celni) ? 'Díry v příčnících vrtejte ve dvojici najednou, aby byly v ose. Před vložením je vytřete voskem.' : '',
        kul2 ? '' : `Konce hřídele stáhněte obručí, vyvrtejte v ose otvor a zarazte čep Ø ${F(2 * st.cepy.h2[0].r)} mm do hloubky ${zaraz(o, 'h2', st.cepy.h2[0].r)} mm. Čep nesmí házet.`,
        st.krky.h2.length ? `Za kolem osoustružte na hřídeli krk Ø ${F(2 * st.krky.h2[0].r)} mm, běží v prvním zadním ložisku.` : '',
        st.loziska.length ? `Špalek a víko ložiska sevřete k sobě a vyvrtejte najednou. Špalek připevněte k příčníku dvěma vruty nebo kolíky až po vyrovnání hřídele, tenkou podložkou se dorovná výška.` : '',
        o.celni ? '' : `Na dno díry v patním příčníku položte ocelovou destičku, svislý hřídel na ní stojí. Díra je hluboká ${F(st.zPat - st.cepy.h1[0].z0 - o.zc)} mm.`,
        st.klika ? `Kliku nasaďte na zadní konec hřídele a zajistěte kolíkem napříč. Rameno má ${F(st.klika.Rk)} mm mezi osami.` : '');
    }
    A('Usazení a záběh',
      o.loukote && r.typ === 'objimka' ? `Kolo nasaďte na hřídel a středěte čtyřmi dvojicemi klínů (mezera ${F(k.klin)} mm). Otáčejte jím proti pevnému hrotu; házet smí nejvýš o ${F(Math.max(0.5, 0.015 * o.p))} mm.` : 'Kolo nasaďte na hřídel a zkontrolujte házení proti pevnému hrotu.',
      o.celni ? `Vzdálenost os nastavte na ${F(o.a)} mm. Hřídele musí být rovnoběžné.` : `Osa pastorku leží ${F(o.s + o.R1)} mm před čelem věnce, střed cév ${F(o.zc)} mm nad osou kola.`,
      `Vůle mezi palcem a cévou má být ${f(p.prevod.vule, 1)} mm. Změřte ji na několika místech obvodu.`,
      'Styčné plochy namažte lojem nebo včelím voskem s grafitem. Po prvních hodinách chodu dotáhněte klíny a kolíky.',
      'Převod zakryjte. Palce a cévy vtáhnou prsty i oděv; při každém zásahu kolo zajistěte proti pootočení.');
    return P;
  }

  /** Klíčové rozměry pro kontrolu: [[popis, hodnota]]. */
  function hodnoty(p, o) {
    const dvoj = (a, b) => (a === b ? K.DREVA[a].nazev : `${K.DREVA[a].nazev} / ${K.DREVA[b].nazev}`);
    const q = p.prevod, S = o.sila;
    return [
      ['Převodový poměr', `${o.N2} : ${o.N1} = ${f(o.pomer, 2)}`], ['Rozteč na oblouku', `${f(o.p, 2)} mm`], ['Vůle v záběru', `${f(q.vule)} mm`], ['Ø roztečné kružnice kola', `${f(2 * o.R2)} mm`], [o.koliky ? 'Ø roztečné kružnice malého kola' : 'Ø roztečné kružnice cévníku', `${f(2 * o.R1)} mm`],
      o.celni ? ['Vzdálenost os', `${f(o.a)} mm`] : ['Osa pastorku od čela věnce', `${f(o.s + o.R1)} mm`], ['Tětiva mezi palci', `${f(o.tetivaPalcu, 2)} mm`], ['Tětiva mezi cévami', `${f(o.tetivaCev, 2)} mm`], ['Otáčky kola / pastorku', `${f(S.n2)} / ${f(S.n1)} za min`], ['Obvodová rychlost', `${f(S.v, 2)} m/s`],
      ['Výkon', q.kW ? `${f(q.kW, 2)} kW` : 'neuveden'], ['Síla na palec', q.kW ? `${f(S.F, 0)} N` : '–'], ['Převod unese asi', `${f(S.kWmax, S.kWmax < 1 ? 3 : 1)} kW`], ['Dřevo palců / cév', dvoj(p.palec.drevo, p.past.drevo)], ['Dřevo věnce / čel', dvoj(p.kolo.drevo, p.past.dreveCela)],
    ];
  }
  const API = { kusovnik, narez, zaraz, rezivo, postup, hodnoty, pridavky };
  if (uzel) module.exports = API; else window.DPREV_DOK = API;
})();
