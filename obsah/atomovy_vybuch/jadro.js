/* Simulátor atomového výbuchu – výpočty (bez DOM, čte ho i node).
   Mocnost W v kilotunách TNT, vzdálenosti v km, čas v s, tlak v kPa, tepelná dávka v cal/cm², ozáření v Gy.

   Odkud jsou čísla:
   - tlaková vlna: poloměry pro 1 Mt z „The Effects of Nuclear War“ (OTA, 1979), škálování W^(1/3)
   - teplo: tok ze zákona obrácených čtverců, podíl tepelné energie 35 % (vzduch) / 18 % (země),
     propustnost ovzduší 1/(1+D/13) a prahy popálenin rostoucí s mocností (Glasstone & Dolan, kap. 7)
   - pronikavé záření: 5 Gy ve šikmé vzdálenosti 1,15 km pro 15 kt, desetinásobný pokles na 0,5 km (srovnáno s DS02 pro Hirošimu)
   - spad: idealizované obrysy dávkového příkonu v 1. hodině, Glasstone & Dolan tab. 9.93, pokles t^−1,2; pohyb ve větru a dešti počítá spad.js
   Všechno jsou odhady pro rovný terén a jasné počasí; skutečnost se může lišit i o desítky procent. */
const ATOM = (() => {
  const PSI = 6.894757, MILE = 1.609344;
  const W_MIN = 0.01, W_MAX = 100000;
  const c3 = W => Math.cbrt(W);

  /* log-log interpolace v tabulce [[x, y], …] seřazené podle x; mimo rozsah pokračuje krajní sklon */
  function tab(T, x) {
    let i = 1; while (i < T.length - 1 && x > T[i][0]) i++;
    const [x0, y0] = T[i - 1], [x1, y1] = T[i];
    return Math.exp(Math.log(y0) + Math.log(x / x0) * Math.log(y1 / y0) / Math.log(x1 / x0));
  }
  const obrat = T => T.map(([a, b]) => [b, a]).sort((a, b) => a[0] - b[0]);

  /* ---------- tlaková vlna: [přetlak psi, vzdálenost od nuly v km pro 1 kt] ---------- */
  const TLAK = {
    vzduch: [[0.25, 5.4], [0.5, 3.2], [1, 1.87], [2, 1.19], [5, 0.70], [10, 0.48], [20, 0.13]],
    zem: [[0.25, 3.35], [0.5, 2.0], [1, 1.19], [2, 0.75], [5, 0.43], [12, 0.27], [20, 0.215], [200, 0.083]],
  };
  const TLAK_R = { vzduch: obrat(TLAK.vzduch), zem: obrat(TLAK.zem) };
  const polomerTlaku = (W, typ, kPa) => tab(TLAK[typ], kPa / PSI) * c3(W);
  /* pod výbuchem ve vzduchu je tlak omezený (výška výbuchu), u země shora neomezený → strop 200 psi */
  function tlak(W, typ, r) {
    const max = typ === 'vzduch' ? 25 : 200;
    if (r <= 0) return max * PSI;
    return Math.min(max, tab(TLAK_R[typ], r / c3(W))) * PSI;
  }

  /* výška výbuchu ve vzduchu volená tak, aby 35 kPa (5 psi) sahalo co nejdál */
  const vyska = (W, typ) => typ === 'vzduch' ? 0.24 * c3(W) : 0;
  const sikma = (r, h) => Math.hypot(r, h);
  const vodorovna = (D, h) => D > h ? Math.sqrt(D * D - h * h) : 0;

  /* ---------- teplo ---------- */
  /* V = meteorologický dohled v km (18 = jasno); mlha a déšť teplo pohlcují a rozptylují */
  const JASNO = 18;
  function teplo(W, typ, r, V = JASNO) {
    const D = Math.max(0.01, sikma(r, vyska(W, typ)));
    return 7.96 * W * (typ === 'vzduch' ? 0.35 : 0.18) / (D * D) / (1 + D / 13 * JASNO / V);
  }
  const PRAH = { 1: W => 2 * W ** 0.06, 2: W => 3.6 * W ** 0.066, 3: W => 6 * W ** 0.06 };
  const prah = (st, W) => PRAH[st](Math.max(1, W));
  const popaleni = (W, typ, r, V) => { const q = teplo(W, typ, r, V); return [3, 2, 1].find(s => q >= prah(s, W)) || 0; };
  /* klesající funkce f(r) → r, kde f(r) = cil (0 = nedosáhne se ani v nule) */
  function najdi(f, cil, max) {
    if (f(0) < cil) return 0;
    let a = 0, b = max; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (f(m) >= cil) a = m; else b = m; }
    return a;
  }
  const polomerTepla = (W, typ, st, V) => najdi(r => teplo(W, typ, r, V), prah(st, W), 1000);

  /* ---------- pronikavé záření (první minuta) ---------- */
  const zareni = (W, typ, r) => 5 * 10 ** ((1.15 * (W / 15) ** 0.19 - sikma(r, vyska(W, typ))) / 0.5);
  const polomerZareni = (W, typ, Gy) => vodorovna(Math.max(0, 1.15 * (W / 15) ** 0.19 - 0.5 * Math.log10(Gy / 5)), vyska(W, typ));

  /* ---------- ohnivá koule, kráter, hřib ---------- */
  const ohnivaKoule = (W, typ) => (typ === 'vzduch' ? 0.055 : 0.071) * W ** 0.4;
  const krater = (W, typ) => typ === 'zem' ? { r: 0.0183 * W ** 0.3, h: 0.0091 * W ** 0.3 } : null;
  const VRCH = [[0.01, 1.5], [0.1, 3], [1, 6], [20, 11], [100, 15], [1000, 21.5], [15000, 38], [50000, 62], [100000, 68]];
  const SIRE = [[0.01, 0.2], [0.1, 0.5], [1, 1], [20, 2.6], [100, 5], [1000, 14], [15000, 42], [50000, 48], [100000, 55]];
  const hrib = W => { const v = tab(VRCH, W); return { vrch: v, spodek: v * 0.62, r: tab(SIRE, W) }; };
  /* hřib v čase: ustálí se zhruba za 10 minut, nejrychleji stoupá v prvních desítkách sekund */
  function hribCas(W, typ, t) {
    const h = hrib(W), v0 = vyska(W, typ), r0 = ohnivaKoule(W, typ);
    const st = 1 - Math.exp(-t / 130), sr = 1 - Math.exp(-t / 210), n = 1 - Math.exp(-600 / 130), m = 1 - Math.exp(-600 / 210);
    const k = Math.min(1, st / n), q = Math.min(1, sr / m);
    const rust = Math.min(1, t <= 0 ? 0 : (t / (0.25 * W ** 0.25 + 0.05)) ** 0.4);
    const vrch = v0 + r0 * rust + (h.vrch - v0 - r0) * k;
    const r = r0 * rust + (Math.max(h.r, r0) - r0) * q;
    const vyskaHlavy = 2 * r0 * rust + (h.vrch - h.spodek - 2 * r0) * k;
    return { vrch, spodek: Math.max(typ === 'zem' ? -r0 : 0, vrch - Math.max(0.01, vyskaHlavy)), r, zar: Math.exp(-t / (1.2 * W ** 0.42 + 0.4)) };
  }

  /* ---------- příchod tlakové vlny: rychlost čela z přetlaku (Rankine–Hugoniot) ---------- */
  let pamet = { klic: '', T: null };
  function drahaVlny(W, typ) {
    const klic = W + typ; if (pamet.klic === klic) return pamet.T;
    const h = vyska(W, typ), T = [[0, 0]], max = 12 * c3(W), n = 1500;
    let t = 0, D = 0;
    for (let i = 1; i <= n; i++) {
      const D2 = max * (i / n) ** 2, s = (D + D2) / 2;
      /* volná vlna je slabší než u země – přetlak podle křivky výbuchu na zemi */
      const p = Math.min(5000, tab(TLAK_R.zem, s / c3(W))), M = Math.sqrt(1 + 6 / 7 * p / 14.7);
      t += (D2 - D) / (0.34 * M); D = D2; T.push([D, t]);
    }
    pamet = { klic, T: { h, T } }; return pamet.T;
  }
  function mezi(T, x, a, b) {
    if (x <= T[0][a]) return T[0][b];
    let lo = 0, hi = T.length - 1; if (x >= T[hi][a]) return T[hi][b] + (x - T[hi][a]) * (b === 1 ? 1 / 0.34 : 0.34);
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m][a] <= x) lo = m; else hi = m; }
    return T[lo][b] + (T[hi][b] - T[lo][b]) * (x - T[lo][a]) / (T[hi][a] - T[lo][a]);
  }
  const prichod = (W, typ, r) => { const d = drahaVlny(W, typ); return mezi(d.T, sikma(r, d.h), 0, 1); };
  const delkaVlny = (W, typ, t) => mezi(drahaVlny(W, typ).T, t, 1, 0);            // šikmý dosah čela v čase t
  const vlnaNaZemi = (W, typ, t) => vodorovna(delkaVlny(W, typ, t), vyska(W, typ));

  /* ---------- radioaktivní spad: tabulkové obrysy pro stálý vítr – měřítko, podle kterého je srovnaný spad.js ---------- */
  // [příkon v 1. hodině R/h, dosah: a·W^0,45 mil, největší šířka: b·W^c mil]
  const SPAD = [[1, 40, 3.3, 0.48], [3, 30, 2.2, 0.50], [10, 24, 1.4, 0.53], [30, 16, 0.76, 0.56], [100, 8.9, 0.38, 0.60], [300, 4.5, 0.13, 0.66], [1000, 1.8, 0.036, 0.76], [3000, 0.95, 0.0076, 0.86]];
  const podilStepeni = W => W > 100 ? 0.5 : 1;
  /* obrys, kde je hodinu po výbuchu příkon Gyh (Gy/h; 1 Gy ≈ 100 R); vitr v km/h */
  function spad(W, Gyh, vitr) {
    const R = Math.max(1, Math.min(6000, Gyh * 100 / podilStepeni(W))), mph = vitr / MILE;
    const F = mph >= 15 ? 1 + (mph - 15) / 60 : 1 + (mph - 15) / 30;
    const d = tab(SPAD.map(s => [s[0], s[1] * W ** 0.45]), R), s = tab(SPAD.map(z => [z[0], z[2] * W ** z[3]]), R);
    const dosah = d * F * MILE;
    return { dosah, sirka: s * MILE, zpet: Math.min(0.04 * dosah, 0.3 * hrib(W).r) };   // zpet = kousek proti větru (okraj hřibu)
  }
  /* poloviční šířka obrysu ve vzdálenosti x po větru (protáhlá kapka, nejširší asi ve třetině až polovině) */
  function pulSirka(o, x) {
    const v = (x + o.zpet) / (o.dosah + o.zpet); if (v <= 0 || v >= 1) return 0;
    return o.sirka / 2 * Math.sqrt(Math.max(0, 1 - (2 * v ** 0.8 - 1) ** 2));
  }
  const prikonCas = (R1, h) => R1 * h ** -1.2;
  const davkaSpad = (R1, od, doh) => doh <= od ? 0 : 5 * R1 * (od ** -0.2 - doh ** -0.2);

  /* ---------- souhrn účinků v místě; V = dohled, rT = vzdálenost od větrem posunutého středu tlakové vlny ---------- */
  function misto(W, typ, r, V, rT = r) {
    const kPa = tlak(W, typ, rT), Gy = Math.min(1e4, zareni(W, typ, r));
    const v = { r, kPa, psi: kPa / PSI, cal: teplo(W, typ, r, V), popaleni: popaleni(W, typ, r, V), Gy, prichod: prichod(W, typ, rT), vKouli: r <= ohnivaKoule(W, typ) && typ === 'zem' };
    v.trida = v.vKouli ? 5 : kPa >= 138 ? 4 : kPa >= 34.4 ? 3 : kPa >= 13.7 ? 2 : kPa >= 6.85 ? 1 : 0;
    return v;
  }

  const ZBRANE = [
    { id: 'davy', nazev: 'Davy Crockett', kde: 'nejmenší zavedená hlavice, USA', rok: 1961, W: 0.02, typ: 'zem' },
    { id: 'hirosima', nazev: 'Little Boy – Hirošima', kde: 'svržena 6. srpna 1945', rok: 1945, W: 15, typ: 'vzduch', lat: 34.39468, lon: 132.45462, z: 13 },
    { id: 'trinity', nazev: 'Trinity – první test', kde: 'Nové Mexiko, USA', rok: 1945, W: 21, typ: 'zem', lat: 33.6773, lon: -106.4754, z: 12 },
    { id: 'nagasaki', nazev: 'Fat Man – Nagasaki', kde: 'svržena 9. srpna 1945', rok: 1945, W: 21, typ: 'vzduch', lat: 32.77372, lon: 129.86325, z: 13 },
    { id: 'w76', nazev: 'W76', kde: 'hlavice ponorkových raket, USA', rok: 1978, W: 100, typ: 'vzduch' },
    { id: 'w88', nazev: 'W88', kde: 'hlavice ponorkových raket, USA', rok: 1988, W: 475, typ: 'vzduch' },
    { id: 'rs28', nazev: 'Hlavice asi 800 kt', kde: 'mezikontinentální rakety, Rusko', rok: 1988, W: 800, typ: 'vzduch' },
    { id: 'b83', nazev: 'B83', kde: 'největší puma ve výzbroji USA', rok: 1983, W: 1200, typ: 'vzduch' },
    { id: 'bravo', nazev: 'Castle Bravo', kde: 'test na atolu Bikini, USA', rok: 1954, W: 15000, typ: 'zem', lat: 11.6975, lon: 165.2722, z: 8 },
    { id: 'car', nazev: 'Car-bomba', kde: 'největší výbuch v dějinách, Nová země, SSSR', rok: 1961, W: 50000, typ: 'vzduch', lat: 73.807, lon: 54.981, z: 7 },
  ];

  /* posuvník mocnosti 0–1000 ↔ kt logaritmicky, zaokrouhleno na 2 platné číslice */
  const zPosuvniku = p => +(W_MIN * (W_MAX / W_MIN) ** (p / 1000)).toPrecision(2);
  const naPosuvnik = W => Math.round(1000 * Math.log(W / W_MIN) / Math.log(W_MAX / W_MIN));
  const omez = W => Math.min(W_MAX, Math.max(W_MIN, +W || 15));
  /* časová osa 0–1000 → 0–600 s (na začátku podrobně) */
  const casZ = p => 600 * (p / 1000) ** 3, casNa = t => 1000 * Math.cbrt(Math.min(600, t) / 600);

  function ocisti(d) {
    d = d && typeof d === 'object' ? d : {};
    const cis = (x, a, b, v) => (typeof x === 'number' && isFinite(x) ? Math.min(b, Math.max(a, x)) : v);
    const bod = b => (b && isFinite(b.lat) && isFinite(b.lon) && Math.abs(b.lat) <= 85 && b.lat !== null && b.lon !== null ? { lat: +b.lat, lon: +b.lon } : null);
    return { W: omez(d.W), typ: d.typ === 'zem' ? 'zem' : 'vzduch', nula: bod(d.nula) || { lat: 34.39468, lon: 132.45462 }, bod: bod(d.bod), vitr: cis(d.vitr, 5, 100, 25), smer: cis(d.smer, 0, 359, 270),
      dest: { mm: cis(d.dest && d.dest.mm, 0, 50, 0), od: cis(d.dest && d.dest.od, 0, 48, 0), trva: cis(d.dest && d.dest.trva, 1, 72, 6) },
      poc: d.poc === 'skutecne' ? 'skutecne' : 'rucni', kdy: typeof d.kdy === 'string' && isFinite(Date.parse(d.kdy)) ? new Date(d.kdy).toISOString() : null, velicina: d.velicina === 'davka' ? 'davka' : 'prikon', pocMapa: d.pocMapa !== false,
      kruhy: Array.isArray(d.kruhy) ? d.kruhy.filter(k => KRUHY.some(z => z.id === k)) : KRUHY.filter(k => k.vych).map(k => k.id) };
  }
  const KRUHY = [
    { id: 'koule', vych: 1, barva: '#ffd21f', nazev: 'Ohnivá koule', popis: 'Vše uvnitř se vypaří.', r: ohnivaKoule },
    { id: 'p20', tlak: 1, vych: 1, barva: '#e0301e', nazev: 'Úplné zničení (140 kPa)', popis: 'Těžce poškozené nebo zničené jsou i železobetonové budovy. Umírá téměř každý.', r: (W, t) => polomerTlaku(W, t, 20 * PSI) },
    { id: 'zar', vych: 1, barva: '#39c46a', nazev: 'Smrtelné ozáření (5 Gy)', popis: 'Bez léčby zemře do několika týdnů asi polovina i více ozářených.', r: (W, t) => polomerZareni(W, t, 5) },
    { id: 'p5', tlak: 1, vych: 1, barva: '#f07f13', nazev: 'Zřícení domů (35 kPa)', popis: 'Většina obytných domů se zřítí, zranění má skoro každý, vznikají požáry.', r: (W, t) => polomerTlaku(W, t, 5 * PSI) },
    { id: 't3', vych: 1, barva: '#d94fd0', nazev: 'Popáleniny 3. stupně', popis: 'Nechráněná kůže se spálí v celé tloušťce, vzněcují se hořlavé látky.', r: (W, t, V) => polomerTepla(W, t, 3, V) },
    { id: 'p2', tlak: 1, vych: 0, barva: '#b98a3c', nazev: 'Vážné poškození domů (14 kPa)', popis: 'Vyražené dveře a příčky, odnesené střechy, nebezpečné létající trosky.', r: (W, t) => polomerTlaku(W, t, 2 * PSI) },
    { id: 't1', vych: 0, barva: '#f29be6', nazev: 'Popáleniny 1. stupně', popis: 'Zarudlá bolestivá kůže jako po silném spálení sluncem.', r: (W, t, V) => polomerTepla(W, t, 1, V) },
    { id: 'p1', tlak: 1, vych: 1, barva: '#5aa9e6', nazev: 'Rozbitá okna (7 kPa)', popis: 'Okna se roztříští; střepy zraní lidi, kteří se šli podívat na záblesk.', r: (W, t) => polomerTlaku(W, t, PSI) },
  ];

  return { PSI, JASNO, W_MIN, W_MAX, ZBRANE, KRUHY, tlak, polomerTlaku, vyska, teplo, prah, popaleni, polomerTepla, zareni, polomerZareni, ohnivaKoule, krater, hrib, hribCas, prichod, delkaVlny, vlnaNaZemi, podilStepeni, spad, pulSirka, prikonCas, davkaSpad, misto, zPosuvniku, naPosuvnik, omez, casZ, casNa, ocisti };
})();
if (typeof module !== 'undefined') module.exports = ATOM;
