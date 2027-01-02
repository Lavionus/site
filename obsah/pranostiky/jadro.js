/* Pranostiky – jádro bez DOM (i pro node): kalendář, hledání, kvíz, ověření na denních měřeních ČHMÚ.
   Test: node _test/pranostiky_test.js */
(function (koren) {
  'use strict';
  const DEN = 864e5;
  const cislo = (r, m, d) => Math.round(Date.UTC(r, m - 1, d) / DEN);         // pořadové číslo dne
  const datum = n => { const d = new Date(n * DEN); return { r: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
  const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  const MESICE2 = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];

  /* Velikonoční neděle (Meeus, gregoriánský kalendář) → číslo dne */
  function velikonoce(r) {
    const a = r % 19, b = Math.floor(r / 100), c = r % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
    return cislo(r, Math.floor(x / 31), x % 31 + 1);
  }
  /* klíč dne („6-8“, „E-2“) → číslo dne v daném roce */
  const denKlice = (k, r) => (k[0] === 'E' ? velikonoce(r) + Number(k.slice(1)) : cislo(r, ...k.split('-').map(Number)));

  const bez = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function hledej(P, f, dny) {
    const slova = bez(f.text || '').split(/\s+/).filter(Boolean);
    return P.filter(p => (!f.mesic || p.m === f.mesic) && (!f.tema || (p.e || []).includes(f.tema)) && (!f.jen || f.jen.has(p.id)) &&
      (!slova.length || (h => slova.every(s => h.includes(s)))(bez(p.t + ' ' + (p.d ? dny[p.d] || '' : '')))));
  }
  /* pranostiky k datu + nejbližší další dny s pranostikou */
  function kDatu(P, n) {
    const r = datum(n).r;
    return P.filter(p => p.d && denKlice(p.d, r) === n);
  }
  function dalsiDny(P, n, kolik) {
    const klice = [...new Set(P.filter(p => p.d).map(p => p.d))], r = datum(n).r, v = [];
    for (const k of klice) for (const rr of [r, r + 1]) { const x = denKlice(k, rr); if (x > n) { v.push({ k, n: x }); break; } }
    return v.sort((a, b) => a.n - b.n).slice(0, kolik);
  }

  /* ---------- kvíz: dokončete pranostiku ---------- */
  /* rozdělí text na začátek a dokončení; null = nejde rozdělit jednoznačně */
  function rozdel(t) {
    const s = t.replace(/[.]$/, '');
    for (const o of [' – ', ', ']) {
      const c = s.split(o);
      if (c.length === 2 && c.every(x => x.split(' ').length >= 2 && x.length <= 60)) return [c[0] + (o === ', ' ? ',' : ' –'), c[1]];
      if (c.length > 2 && o === ' – ') return null;
    }
    return null;
  }
  function kviz(P, kolik, znameJen, nahoda = Math.random) {
    const michej = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(nahoda() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const vse = P.map(p => ({ p, c: p.r || rozdel(p.t) })).filter(x => x.c), zdroj = znameJen ? vse.filter(x => x.p.k) : vse;
    return michej(zdroj).slice(0, kolik).map(x => {
      const delka = x.c[1].length, jine = [], videt = new Set([bez(x.c[1])]), zac = bez(x.c[0]);
      // podobně dlouhá dokončení; ne z pranostik se stejným začátkem (ta by mohla být také správně)
      for (const y of michej(vse).sort((a, b) => (Math.abs(a.c[1].length - delka) > 12) - (Math.abs(b.c[1].length - delka) > 12))) {
        if (jine.length === 3) break;
        const k = bez(y.c[1]);
        if (videt.has(k) || bez(y.c[0]).slice(0, 9) === zac.slice(0, 9) || (y.p.d && y.p.d === x.p.d)) continue;
        videt.add(k); jine.push(y.c[1]);
      }
      return { id: x.p.id, zacatek: x.c[0], spravne: x.c[1], volby: michej([x.c[1], ...jine]) };
    });
  }

  /* ---------- měření ---------- */
  const atobN = s => (typeof atob === 'function' ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : Uint8Array.from(Buffer.from(s, 'base64')));
  function rozbal(z) {
    const nula = cislo(z.od, 1, 1), M = { od: z.od, do: z.do };
    for (const [p, [zac, b64]] of Object.entries(z.prvky)) {
      const b = atobN(b64), i16 = p === 'T' || p === 'TMI' || p === 'SRA', a = i16 ? new Int16Array(b.buffer, b.byteOffset, b.length >> 1) : b, chybi = i16 ? -32768 : 255, k = p === 'SCE' ? 1 : 10;
      M[p] = n => { const i = n - nula - zac; return i < 0 || i >= a.length || a[i] === chybi ? null : a[i] / k; };
    }
    return M;
  }
  /* hodnoty prvku ve dnech od–do včetně; když víc než 5 % chybí, vrátí null */
  function rada(fce, od, doo) {
    const v = []; for (let n = od; n <= doo; n++) { const x = fce(n); if (x != null) v.push(x); }
    return v.length >= (doo - od + 1) * 0.95 && v.length ? v : null;
  }
  const prumer = v => v && v.reduce((a, b) => a + b, 0) / v.length;
  const soucet = v => v && v.reduce((a, b) => a + b, 0);
  const pocet = (v, f) => v && v.filter(f).length;
  const median = v => { const s = [...v].sort((a, b) => a - b), i = s.length >> 1; return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : null; };

  const MOKRO = 1;                                       // „prší“ = den s úhrnem aspoň 1 mm
  const ano = x => (x == null ? null : x);
  const dny = (M, p) => (r, od, doo) => rada(M[p], cislo(r, ...od), cislo(r, ...doo));
  const posledni = (r, m) => new Date(Date.UTC(r, m, 0)).getUTCDate();
  const mes = (M, p, r, m) => rada(M[p], cislo(r, m, 1), cislo(r, m, posledni(r, m)));

  /* Předpovědi. A = podmínka (true/false/null) nebo číslo porovnávané s obvyklou hodnotou (smerA: +1 víc, -1 míň),
     B = výsledek jako číslo; platí, když je na straně `smer` od obvyklé hodnoty (medián okolních 31 let – odstraní oteplování), nebo proti pevné `mezi`. */
  const prsi = (M, r, m, d) => { const x = M.SRA(cislo(r, m, d)); return x == null ? null : x >= MOKRO; };
  const mrzne = (M, r, m, d) => { const x = M.TMI(cislo(r, m, d)); return x == null ? null : x < 0; };
  const mokrych = (M, r, m, d, kolik) => ano(pocet(rada(M.SRA, cislo(r, m, d) + 1, cislo(r, m, d) + kolik), x => x >= MOKRO));
  const TESTY = [
    { id: 'medard', typ: 'P', text: 'Medardova krápě – čtyřicet', den: '6-8', A: 'na Medarda pršelo', neA: 'na Medarda nepršelo', B: 'víc deštivých dní než obvykle v následujících 40 dnech', jed: 'deštivých dní', fA: (M, r) => prsi(M, r, 6, 8), fB: (M, r) => mokrych(M, r, 6, 8, 40), smer: 1 },
    { id: 'petr', typ: 'P', text: 'O Petru-li prší', den: '6-29', A: 'na Petra a Pavla pršelo', neA: 'na Petra a Pavla nepršelo', B: 'víc deštivých dní než obvykle v následujících 30 dnech', jed: 'deštivých dní', fA: (M, r) => prsi(M, r, 6, 29), fB: (M, r) => mokrych(M, r, 6, 29, 30), smer: 1 },
    { id: 'navstiveni', typ: 'P', text: 'Prší-li na Marie navštívení', den: '7-2', A: '2. července pršelo', neA: '2. července nepršelo', B: 'víc deštivých dní než obvykle v následujících 40 dnech', jed: 'deštivých dní', fA: (M, r) => prsi(M, r, 7, 2), fB: (M, r) => mokrych(M, r, 7, 2, 40), smer: 1 },
    { id: 'bratri', typ: 'P', text: 'Prší-li na sedm bratří, prší', den: '7-10', A: '10. července pršelo', neA: '10. července nepršelo', B: 'víc deštivých dní než obvykle v následujících 49 dnech', jed: 'deštivých dní', fA: (M, r) => prsi(M, r, 7, 10), fB: (M, r) => mokrych(M, r, 7, 10, 49), smer: 1 },
    { id: 'april', typ: 'P', text: 'Prší-li na 1. dubna', den: '4-1', A: '1. dubna pršelo', neA: '1. dubna nepršelo', B: 'květen s víc deštivými dny než obvykle', jed: 'deštivých dní', fA: (M, r) => prsi(M, r, 4, 1), fB: (M, r) => ano(pocet(mes(M, 'SRA', r, 5), x => x >= MOKRO)), smer: 1 },
    { id: 'mucednici', typ: 'P', text: 'Mrzne-li na den Čtyřiceti mučedníků, přijde', den: '3-10', A: '10. března mrzlo', neA: '10. března nemrzlo', B: 'víc mrazivých nocí než obvykle v následujících 40 dnech', jed: 'mrazivých nocí', fA: (M, r) => mrzne(M, r, 3, 10), fB: (M, r) => ano(pocet(rada(M.TMI, cislo(r, 3, 11), cislo(r, 3, 10) + 40), x => x < 0)), smer: 1 },
    { id: 'hromnice', typ: 'P', text: 'Hromnice-li jasné', den: '2-2', A: 'na Hromnice svítilo slunce aspoň polovinu dne', neA: 'na Hromnice bylo převážně zataženo', B: 'zbytek zimy (do 15. března) chladnější než obvykle', jed: '°C', fA: (M, r) => { const x = M.SSV(cislo(r, 2, 2)); return x == null ? null : x >= 4.6; }, fB: (M, r) => ano(prumer(dny(M, 'T')(r, [2, 3], [3, 15]))), smer: -1 },
    { id: 'matous', typ: 'P', text: 'Pohoda o svatém Matouši', den: '9-21', A: 'na Matouše nepršelo', neA: 'na Matouše pršelo', B: 'míň deštivých dní než obvykle v následujících 28 dnech', jed: 'deštivých dní', fA: (M, r) => { const x = prsi(M, r, 9, 21); return x == null ? null : !x; }, fB: (M, r) => mokrych(M, r, 9, 21, 28), smer: -1 },
    { id: 'narozeni', typ: 'P', text: 'Neprší-li o Marie narození', den: '9-8', A: '8. září nepršelo', neA: '8. září pršelo', B: 'podzim (do konce listopadu) s míň srážkami než obvykle', jed: 'mm', fA: (M, r) => { const x = prsi(M, r, 9, 8); return x == null ? null : !x; }, fB: (M, r) => ano(soucet(dny(M, 'SRA')(r, [9, 9], [11, 30]))), smer: -1 },
    { id: 'katerina', typ: 'P', text: 'Kateřina na ledě', den: '11-25', A: 'na Kateřinu bylo celodenně pod nulou', neA: 'na Kateřinu bylo nad nulou', B: 'Vánoce (24.–26. 12.) s průměrem nad nulou', jed: '°C', fA: (M, r) => { const x = M.T(cislo(r, 11, 25)); return x == null ? null : x < 0; }, fB: (M, r) => ano(prumer(dny(M, 'T')(r, [12, 24], [12, 26]))), smer: 1, mez: 0 },
    { id: 'barbora', typ: 'P', text: 'Jaké je počasí na sv. Barboru', den: '12-4', A: 'na Barboru bylo chladněji než obvykle', neA: 'na Barboru bylo tepleji než obvykle', B: 'chladnější zbytek adventu (do 24. 12.) než obvykle', jed: '°C', fA: (M, r) => ano(M.T(cislo(r, 12, 4))), smerA: -1, fB: (M, r) => ano(prumer(dny(M, 'T')(r, [12, 5], [12, 24]))), smer: -1 },
    { id: 'vanoce', typ: 'P', text: 'Zelené Vánoce, bílé Velikonoce.', den: '12-25', A: 'na Vánoce neležel sníh', neA: 'na Vánoce ležel sníh', B: 'sníh o Velikonocích (Velký pátek až pondělí)', jed: 'cm sněhu', fA: (M, r) => { const v = dny(M, 'SCE')(r, [12, 24], [12, 26]); return v ? Math.max(...v) < 1 : null; }, fB: (M, r) => { const e = velikonoce(r + 1), v = rada(M.SCE, e - 2, e + 1); return v ? Math.max(...v) : null; }, smer: 1, mez: 0.5 },
    { id: 'kveten', typ: 'P', text: 'Na mokrý květen', den: null, A: 'květen byl mokřejší než obvykle', neA: 'květen byl sušší než obvykle', B: 'sušší červen než obvykle', jed: 'mm', fA: (M, r) => ano(soucet(mes(M, 'SRA', r, 5))), smerA: 1, fB: (M, r) => ano(soucet(mes(M, 'SRA', r, 6))), smer: -1 },
    { id: 'leden', typ: 'P', text: 'Jaký leden, takový červenec', den: null, A: 'leden byl teplejší než obvykle', neA: 'leden byl chladnější než obvykle', B: 'teplejší červenec než obvykle', jed: '°C', fA: (M, r) => ano(prumer(mes(M, 'T', r, 1))), smerA: 1, fB: (M, r) => ano(prumer(mes(M, 'T', r, 7))), smer: 1 },
    { id: 'rijen', typ: 'P', text: 'Teplý říjen, studený únor', den: null, A: 'říjen byl teplejší než obvykle', neA: 'říjen byl chladnější než obvykle', B: 'chladnější únor než obvykle', jed: '°C', fA: (M, r) => ano(prumer(mes(M, 'T', r, 10))), smerA: 1, fB: (M, r) => ano(prumer(mes(M, 'T', r + 1, 2))), smer: -1 },
    { id: 'zari', typ: 'P', text: 'Teplé září – říjen se mračí', den: null, A: 'září bylo teplejší než obvykle', neA: 'září bylo chladnější než obvykle', B: 'říjen s méně slunečním svitem než obvykle', jed: 'hodin slunce', fA: (M, r) => ano(prumer(mes(M, 'T', r, 9))), smerA: 1, fB: (M, r) => ano(soucet(mes(M, 'SSV', r, 10))), smer: -1 },
    { id: 'listopad', typ: 'P', text: 'Studený listopad – zelený leden', den: null, A: 'listopad byl chladnější než obvykle', neA: 'listopad byl teplejší než obvykle', B: 'teplejší leden než obvykle', jed: '°C', fA: (M, r) => ano(prumer(mes(M, 'T', r, 11))), smerA: -1, fB: (M, r) => ano(prumer(mes(M, 'T', r + 1, 1))), smer: 1 },
    { id: 'prosinec', typ: 'P', text: 'Studený prosinec – brzké jaro', den: null, A: 'prosinec byl chladnější než obvykle', neA: 'prosinec byl teplejší než obvykle', B: 'teplejší březen než obvykle', jed: '°C', fA: (M, r) => ano(prumer(mes(M, 'T', r, 12))), smerA: -1, fB: (M, r) => ano(prumer(mes(M, 'T', r + 1, 3))), smer: 1 },
    { id: 'cervenec', typ: 'P', text: 'Když červenec pěkně hřeje', den: null, A: 'červenec byl teplejší než obvykle', neA: 'červenec byl chladnější než obvykle', B: 'chladnější Vánoce (24.–26. 12.) než obvykle', jed: '°C', fA: (M, r) => ano(prumer(mes(M, 'T', r, 7))), smerA: 1, fB: (M, r) => ano(prumer(dny(M, 'T')(r, [12, 24], [12, 26]))), smer: -1 },
    /* Zvláštnosti kalendáře: je v ty dny počasí jiné než v okolních dnech? Strany jsou souměrné, takže se běh teploty během roku vyruší. */
    { id: 'zmrzli', typ: 'O', text: 'Pankrác, Servác, Bonifác – ledoví', den: '5-12', co: '12.–14. května chladněji než v okolních dnech', jed: '°C', okno: [[5, 12], [5, 14]], strany: [[[5, 3], [5, 11]], [[5, 15], [5, 23]]], prvek: 'T', smer: -1 },
    { id: 'anna', typ: 'O', text: 'Svatá Anna, chladno z rána', den: '7-26', co: 'rána 24.–28. července chladnější než v okolních dnech', jed: '°C', okno: [[7, 24], [7, 28]], strany: [[[7, 14], [7, 23]], [[7, 29], [8, 7]]], prvek: 'TMI', smer: -1 },
    { id: 'vaclav', typ: 'O', text: 'Na svatého Václava, pěkný čas', den: '9-28', co: '26.–30. září víc slunce než v okolních dnech', jed: 'hodin slunce denně', okno: [[9, 26], [9, 30]], strany: [[[9, 16], [9, 25]], [[10, 1], [10, 10]]], prvek: 'SSV', smer: 1 },
    { id: 'obleva', typ: 'O', text: 'Na Adama a Evu čekejte', den: '12-24', co: '24.–26. prosince tepleji než v okolních dnech', jed: '°C', okno: [[12, 24], [12, 26]], strany: [[[12, 14], [12, 23]], [[12, 27], [13, 5]]], prvek: 'T', smer: 1 },
    /* Jak často se to stane */
    { id: 'servac', typ: 'C', text: 'Před Servácem není léta', den: '5-13', co: 'po 13. květnu už do léta nemrzlo', f: (M, r) => { const v = dny(M, 'TMI')(r, [5, 14], [6, 30]); return v ? Math.min(...v) >= 0 : null; } },
    { id: 'martin', typ: 'C', text: 'Přijede-li Martin na bílém', den: '11-11', co: 'na Martina (ráno 11. nebo 12. 11.) ležel sníh', f: (M, r) => { const v = dny(M, 'SCE')(r, [11, 11], [11, 12]); return v ? Math.max(...v) >= 1 : null; } },
    { id: 'mikulas', typ: 'C', text: 'O sv. Mikuláši snížek', den: '12-6', co: 'na Mikuláše (ráno 6. nebo 7. 12.) ležel sníh', f: (M, r) => { const v = dny(M, 'SCE')(r, [12, 6], [12, 7]); return v ? Math.max(...v) >= 1 : null; } },
    { id: 'tereza', typ: 'C', text: 'Po svaté Tereze mráz', den: '10-15', co: 've druhé půlce října (16.–31. 10.) aspoň jednou mrzlo', f: (M, r) => { const v = dny(M, 'TMI')(r, [10, 16], [10, 31]); return v ? Math.min(...v) < 0 : null; } },
  ];

  /* Fisherův přesný test 2×2, oboustranný: pravděpodobnost, že takový nebo větší rozdíl udělá náhoda */
  const lf = [0]; const logF = n => { for (let i = lf.length; i <= n; i++) lf[i] = lf[i - 1] + Math.log(i); return lf[n]; };
  function fisher(a, b, c, d) {
    const r1 = a + b, r2 = c + d, s1 = a + c, n = r1 + r2;
    const p = x => Math.exp(logF(r1) + logF(r2) + logF(s1) + logF(n - s1) - logF(n) - logF(x) - logF(r1 - x) - logF(s1 - x) - logF(r2 - s1 + x));
    const p0 = p(a); let s = 0;
    for (let x = Math.max(0, s1 - r2); x <= Math.min(r1, s1); x++) { const q = p(x); if (q <= p0 * (1 + 1e-9)) s += q; }
    return Math.min(1, s);
  }
  /* znaménkový test: k úspěchů z n při pravděpodobnosti 1/2, oboustranně */
  function znamenka(k, n) {
    const m = Math.max(k, n - k); let s = 0;
    for (let x = m; x <= n; x++) s += Math.exp(logF(n) - logF(x) - logF(n - x) - n * Math.LN2);
    return Math.min(1, 2 * s);
  }
  /* obvyklá hodnota pro rok r = medián okolních 31 let (na krajích řady okno přiléhá k okraji) */
  function obvykle(rady) {
    const roky = rady.map(x => x.r), prvni = roky[0], posl = roky[roky.length - 1];
    return r => { const od = Math.max(prvni, Math.min(r - 15, posl - 30)); return median(rady.filter(x => x.r >= od && x.r <= od + 30).map(x => x.h)); };
  }
  const MIN_PRIPADU = 8;

  function over(test, M) {
    const roky = []; for (let r = M.od; r <= M.do; r++) roky.push(r);
    if (test.typ === 'C') {
      const v = roky.map(r => ({ r, splneno: test.f(M, r) })).filter(x => x.splneno != null), k = v.filter(x => x.splneno).length, podil = k / v.length;
      const nove = v.slice(-30);
      return { typ: 'C', roky: v, n: v.length, k, podil, podil30: nove.filter(x => x.splneno).length / nove.length, verdikt: !v.length ? 'malo' : podil >= 0.5 ? 'vetsinou' : podil >= 0.2 ? 'obcas' : 'malokdy' };
    }
    if (test.typ === 'O') {
      const f = dny(M, test.prvek), v = [];
      for (const r of roky) {
        const a = prumer(f(r, ...test.okno)), b = test.strany.map(s => prumer(f(r, ...s)));
        if (a == null || b.some(x => x == null)) continue;
        const h = a - (b[0] + b[1]) / 2; v.push({ r, h, splneno: h * test.smer > 0 });
      }
      const k = v.filter(x => x.splneno).length, p = v.length ? znamenka(k, v.length) : 1;
      return { typ: 'O', roky: v, n: v.length, k, podil: k / v.length, rozdil: prumer(v.map(x => x.h)), p, verdikt: v.length < 2 * MIN_PRIPADU ? 'malo' : p >= 0.05 ? 'nahoda' : k * 2 > v.length ? 'ano' : 'naopak' };
    }
    let v = roky.map(r => ({ r, a: test.fA(M, r), h: test.fB(M, r) })).filter(x => x.a != null && x.h != null);
    if (!v.length) return { typ: 'P', roky: [], n: 0, verdikt: 'malo' };
    if (test.smerA) { const ob = obvykle(v.map(x => ({ r: x.r, h: x.a }))); v = v.map(x => ({ ...x, a: (x.a - ob(x.r)) * test.smerA > 0 })); }
    const ob = test.mez != null ? () => test.mez : obvykle(v);
    v = v.map(x => ({ ...x, obvykle: ob(x.r) })); v.forEach(x => { x.splneno = (x.h - x.obvykle) * test.smer > 0; });
    const A = v.filter(x => x.a), N = v.filter(x => !x.a), ka = A.filter(x => x.splneno).length, kn = N.filter(x => x.splneno).length;
    const p = fisher(ka, A.length - ka, kn, N.length - kn), pa = ka / A.length, pn = kn / N.length;
    return { typ: 'P', roky: v, n: v.length, nA: A.length, nN: N.length, ka, kn, pa, pn, prumA: A.length ? prumer(A.map(x => x.h)) : null, prumN: N.length ? prumer(N.map(x => x.h)) : null, p,
      verdikt: Math.min(A.length, N.length) < MIN_PRIPADU ? 'malo' : p >= 0.05 ? 'nahoda' : pa > pn ? 'ano' : 'naopak' };
  }

  function ocisti(d, P) {
    const o = d && typeof d === 'object' ? d : {}, id = new Set(P.map(p => p.id));
    return { oblibene: Array.isArray(o.oblibene) ? [...new Set(o.oblibene)].filter(x => id.has(x)) : [], stanice: typeof o.stanice === 'string' ? o.stanice : 'klementinum', rekord: o.rekord > 0 && o.rekord <= 10 ? Math.floor(o.rekord) : 0, zname: o.zname !== false };
  }

  const API = { cislo, datum, MESICE, MESICE2, velikonoce, denKlice, bez, hledej, kDatu, dalsiDny, rozdel, kviz, rozbal, TESTY, over, fisher, znamenka, median, obvykle, ocisti };
  if (typeof module !== 'undefined') module.exports = API; else koren.PRANO_JADRO = API;
})(typeof window !== 'undefined' ? window : globalThis);
