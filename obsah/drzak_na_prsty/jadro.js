/* Držák telefonu na prsty – jádro bez DOM (běží i v node): schéma projektu, předvolby, 2D profil držáku (kroužky na prsty,
   pas, rovný/oblý hřbet, krk, patka s háčkem a zobáčkem), poloha telefonu v úhlu α (opěrná přímka těla), malé otvory,
   kontroly s opravami, fyzika (stojánek na stole, síly v ruce), kalibrační řady, kusovník, rozvrh nápisu.
   Stavba 3D přes manifold je ve stavba.js (DRZP.postav).

   Souřadnice profilu (rovina XY, „držená“ poloha jako na obrázku): hřbet = přímka x = 0 (tělo v x ≥ 0), vnější roh
   hřbet–patka (před zaoblením) = počátek O, spodek patky míří ve směru df = (sin γ, cos γ), normála spodku nf = (−cos γ, sin γ).
   Kroužky 1…n (1 = u volného konce nahoře). Telefon: záda svírají s hřbetem úhel α a naklánějí se ke sloupku,
   směr zad u = (−sin α, cos α), normála od těla k telefonu n = (cos α, sin α). Opěrná přímka = max n·X přes sloupek.
   Celý díl = profil vytažený o tloušťku desky T, tiskne se naplocho → všechny otvory svislé, žádné převisy. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  const fmt = G.fmt, kopie = G.kopie;
  const AKTUALIZACE = '12/2026';
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

  /* ---------------- materiály, barvy, názvy ---------------- */
  /** hustota g/cm³, pevnost v ohybu tištěného dílu (MPa, odhad), E modul (MPa) */
  const MATERIALY = {
    petg: { nazev: 'PETG', hustota: 1.27, pevnost: 45, E: 2000 },
    pla: { nazev: 'PLA', hustota: 1.24, pevnost: 50, E: 3300 },
    abs: { nazev: 'ABS / ASA', hustota: 1.05, pevnost: 38, E: 2100 },
    tpu: { nazev: 'TPU 95A', hustota: 1.21, pevnost: 25, E: 60 },
  };
  /** Barvy dílu v náhledu a 3MF – žádná žlutá, oranžová ani červená (ty patří legendě převisů). */
  const BARVY = {
    modra: { nazev: 'modrá', hex: '#4F86D9' },
    zelena: { nazev: 'zelená', hex: '#2EAD5B' },
    fialova: { nazev: 'fialová', hex: '#9C6ADE' },
    tyrkys: { nazev: 'tyrkysová', hex: '#22A6B3' },
    seda: { nazev: 'šedá', hex: '#9AA3AE' },
    bila: { nazev: 'bílá', hex: '#E8EBEF' },
    cerna: { nazev: 'černá', hex: '#3B4048' },
  };
  /** Rychlá volba tloušťky telefonu (typické – ověřit posuvkou). */
  const TLOUSTKY = [
    { id: 'bez', nazev: 'bez obalu', t: 8 },
    { id: 'tenky', nazev: 'tenký obal', t: 10 },
    { id: 'bezny', nazev: 'běžný obal', t: 11.5 },
    { id: 'odolny', nazev: 'odolný obal', t: 15 },
  ];
  const NAZVY = {
    hrbet: { rovny: 'rovný hřbet', obly: 'oblý hřbet' },
    zarovnani: { hrbet: 'k hřbetu', osa: 'na jedné ose' },
    rezim: { uhel: 'zadaný úhel', delka: 'zadaná délka patky' },
    sedlo: { sikme: 'dno kolmo k telefonu', rovne: 'vodorovné dno' },
    hrany: { zaobleni: 'zaoblené', srazeni: 'sražené', ostra: 'ostré' },
    dole: { stejna: 'stejně jako nahoře', srazeni: 'sražení 0,4 mm', ostra: 'ostrá' },
    kde: { patka: 'na patce', krk: 'na krku' },
    male: { horni: 'u volného konce', mezi: 'mezi kroužky', pata: 'v patě', patka: 'na patce', vlastni: 'vlastní' },
    poloha: { vyska: 'na výšku', sirka: 'na šířku' },
    spoje: { patka: 'patka a pata', vse: 'všechny malé otvory' },
  };

  /* ---------------- schéma projektu ---------------- */
  const VYCHOZI = {
    verze: 1, nazev: 'Držák telefonu na prsty',
    uhel: 18,
    prsty: { pocet: 2, prumer: 22, prumery: '', lem: 4, mustek: 8, pas: 6, zarovnani: 'hrbet' },
    hrbet: { tvar: 'rovny' },
    pata: { rezim: 'uhel', delka: 60, uhel: 90, vyska: 10, odstup: 5, krk: 0, koutKrku: 5, zaobleni: 6, sirka: 0 },
    hak: { sedlo: 'sikme', lemRovnobezny: true, vyska: 9, tloustka: 4, zaobleni: 1.2, zub: 0, kout: 0.5, zaobleniDole: 3, mezera: 0 },
    telefon: { tloustka: 11, vule: 0.8, delka: 150, sirka: 75, hmotnost: 200, poloha: 'vyska', naStole: false },
    male: { prumer: 5, stena: 2.5, mustek: 3, uhelHorni: 30, horni: true, horniD: 0, mezi: true, meziD: 0, pata: true, pataD: 0, patka: true, patkaPocet: 2, patkaD: 0, vlastni: '' },
    soustava: { kusu: 1, rozestup: 60, spejle: 3, spoje: 'patka', pojistky: false, sevreni: 0.2 },
    operka: { zapnuto: false, vyska: 12, sirka: 0, zaobleni: 2, mezera: 0 },
    odlehceni: { zapnuto: false, stena: 3, max: 16 },
    deska: { tloustka: 8 },
    hrany: { druh: 'zaobleni', r: 0.8, dole: 'stejna' },
    napis: { text: '', delka: false, kde: 'patka', hloubka: 0.6 },
    kalibrace: { odD: 18, doD: 28, krokD: 1, spojit: true, odT: 9, doT: 13, krokT: 0.5 },
    vzhled: { barva: 'modra' },
    tisk: { material: 'petg', vypln: 30, steny: 3, uhel: 45, kusu: 1, vrstva: 0.2, podlozka: 220 },
  };
  const MEZE = {
    uhel: [5, 45],
    'prsty.pocet': [1, 3, true], 'prsty.prumer': [12, 35], 'prsty.lem': [2, 10], 'prsty.mustek': [2, 25], 'prsty.pas': [0, 20],
    'pata.delka': [20, 200], 'pata.uhel': [70, 120], 'pata.vyska': [3, 25], 'pata.odstup': [0, 40], 'pata.krk': [0, 80],
    'pata.koutKrku': [0, 20], 'pata.zaobleni': [0, 40], 'pata.sirka': [0, 40],
    'hak.vyska': [2, 40], 'hak.tloustka': [1.5, 15], 'hak.zaobleni': [0, 5], 'hak.zub': [0, 5], 'hak.kout': [0, 3], 'hak.zaobleniDole': [0, 20], 'hak.mezera': [0, 30],
    'telefon.tloustka': [5, 25], 'telefon.vule': [0, 3], 'telefon.delka': [60, 400], 'telefon.sirka': [30, 400], 'telefon.hmotnost': [50, 1500],
    'male.prumer': [2, 12], 'male.stena': [1, 8], 'male.mustek': [1, 10], 'male.uhelHorni': [-60, 90],
    'male.horniD': [0, 12], 'male.meziD': [0, 12], 'male.pataD': [0, 12], 'male.patkaPocet': [1, 6, true], 'male.patkaD': [0, 12],
    'operka.vyska': [2, 60], 'operka.sirka': [0, 120], 'operka.zaobleni': [0, 10], 'operka.mezera': [0, 3],
    'soustava.kusu': [1, 6, true], 'soustava.rozestup': [10, 400], 'soustava.spejle': [1.5, 10], 'soustava.sevreni': [0, 0.8],
    'odlehceni.stena': [2, 10], 'odlehceni.max': [6, 40],
    'deska.tloustka': [4, 20], 'hrany.r': [0, 5], 'napis.hloubka': [0.2, 2],
    'kalibrace.odD': [10, 40], 'kalibrace.doD': [10, 40], 'kalibrace.krokD': [0.25, 5], 'kalibrace.odT': [5, 25], 'kalibrace.doT': [5, 25], 'kalibrace.krokT': [0.25, 3],
    'tisk.vypln': [5, 100], 'tisk.steny': [1, 8, true], 'tisk.uhel': [30, 70], 'tisk.kusu': [1, 20, true], 'tisk.vrstva': [0.05, 0.4], 'tisk.podlozka': [80, 500],
  };
  const VYCTY = {
    'prsty.zarovnani': ['hrbet', 'osa'], 'hrbet.tvar': ['rovny', 'obly'], 'pata.rezim': ['uhel', 'delka'], 'hak.sedlo': ['sikme', 'rovne'],
    'hrany.druh': ['zaobleni', 'srazeni', 'ostra'], 'hrany.dole': ['stejna', 'srazeni', 'ostra'], 'napis.kde': ['patka', 'krk'], 'soustava.spoje': ['patka', 'vse'], 'telefon.poloha': ['vyska', 'sirka'],
    'vzhled.barva': Object.keys(BARVY), 'tisk.material': Object.keys(MATERIALY),
  };
  const normalizuj = q => G.normalizuj(q, { VYCHOZI, MEZE, VYCTY });

  /* ---------------- předvolby ---------------- */
  const PREDVOLBY = [
    { id: 'nacrt', nazev: 'Podle náčrtu', popis: '2 × Ø 22, rovný hřbet, malé otvory i na patce, α 18°', p: {} },
    { id: 'klasicky_l', nazev: 'Klasický tvar L', popis: 'oblý hřbet, patka 100°, α 25°, bez malých otvorů', p: {
      uhel: 25, prsty: { mustek: 4, pas: 5 }, hrbet: { tvar: 'obly' }, pata: { uhel: 100, zaobleni: 18, koutKrku: 8, vyska: 7 },
      hak: { zub: 0, vyska: 7, zaobleniDole: 6 }, male: { horni: false, mezi: false, pata: false, patka: false }, hrany: { r: 1.5 } } },
    { id: 'jeden_prst', nazev: 'Jeden prst', popis: '1 × Ø 24 a očko na šňůrku', p: {
      prsty: { pocet: 1, prumer: 24 }, male: { mezi: false, pata: false, patka: false, horni: true, uhelHorni: 0 } } },
    { id: 'tri_prsty', nazev: 'Tři prsty', popis: '3 × Ø 21, pevný úchop', p: {
      prsty: { pocet: 3, prumer: 21, mustek: 5 }, male: { mezi: false } } },
    { id: 'velka_ruka', nazev: 'Velká ruka', popis: 'Ø 26, deska 10 mm', p: {
      prsty: { prumer: 26, lem: 4.5 }, deska: { tloustka: 10 } } },
    { id: 'detska_ruka', nazev: 'Dětská ruka', popis: 'Ø 17, deska 6 mm, telefon 9 mm', p: {
      prsty: { prumer: 17, lem: 3.5, mustek: 6 }, deska: { tloustka: 6 }, telefon: { tloustka: 9, hmotnost: 170 },
      male: { prumer: 4, stena: 2.2 }, pata: { vyska: 8.5 } } },
    { id: 'odolny_obal', nazev: 'Odolný obal', popis: 'telefon 15 mm, vyšší lem', p: {
      telefon: { tloustka: 15, hmotnost: 260 }, hak: { vyska: 12, tloustka: 4.5 } } },
    { id: 'stojanek', nazev: 'Stojánek na stůl', popis: 'α 22°, rozšířená a delší patka, opěrka pod telefonem', p: {
      uhel: 22, pata: { sirka: 16, vyska: 10, krk: 34 }, hak: { tloustka: 5 }, operka: { zapnuto: true, vyska: 12 } } },
    { id: 'soustava_tablet', nazev: 'Soustava pro tablet', popis: '3 držáky spojené špejlemi Ø 3, tablet na šířku, opěrka', p: {
      uhel: 22, telefon: { tloustka: 10, delka: 250, sirka: 170, hmotnost: 500, poloha: 'sirka' }, hak: { tloustka: 5, vyska: 10 },
      male: { patkaD: 3.4, pataD: 3.4, patkaPocet: 2 }, soustava: { kusu: 3, rozestup: 90, spejle: 3 }, tisk: { kusu: 3 },
      operka: { zapnuto: true, vyska: 14 } } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = kopie(VYCHOZI);
    G.slij(q, kopie(v.p));
    const nm = v.nazev[0].toLowerCase() + v.nazev.slice(1);
    q.nazev = v.id === 'nacrt' ? VYCHOZI.nazev : `Držák – ${nm}`;
    return normalizuj(q).p;
  }

  /* ---------------- 2D nástroje ---------------- */
  const pridej = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1]];
  const odeber = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const sk = (a, b) => a[0] * b[0] + a[1] * b[1];
  const delka = a => Math.hypot(a[0], a[1]);
  const jedn = a => { const l = delka(a) || 1; return [a[0] / l, a[1] / l]; };
  const segmentu = r => Math.max(48, Math.min(256, Math.ceil(2 * Math.PI * r / 0.5 / 8) * 8));
  /** Kruh jako mnohoúhelník CCW (opsany = vrcholy na r/cos(π/n) – nejužší místo díry ≥ r). */
  function kruh(cx, cy, r, opsany = false, n) {
    n = n || segmentu(r);
    const ro = opsany ? r / Math.cos(Math.PI / n) : r, b = [];
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; b.push([cx + ro * Math.cos(a), cy + ro * Math.sin(a)]); }
    return b;
  }
  function plocha(pl) {
    let s = 0;
    for (let i = 0, n = pl.length; i < n; i++) { const a = pl[i], b = pl[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
    return s / 2;
  }
  function uvnitr(pt, pl) {
    let c = false;
    for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) {
      const a = pl[i], b = pl[j];
      if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function vzdUsecka(p, a, b) {
    const ab = odeber(b, a), t = Math.max(0, Math.min(1, sk(odeber(p, a), ab) / (sk(ab, ab) || 1)));
    return delka(odeber(p, pridej(a, ab, t)));
  }
  function vzdObrys(p, pl) {
    let d = Infinity;
    for (let i = 0, n = pl.length; i < n; i++) d = Math.min(d, vzdUsecka(p, pl[i], pl[(i + 1) % n]));
    return d;
  }
  /** Ořízne mnohoúhelník polorovinou {X: sk(nn, X) ≤ c} (Sutherland–Hodgman). */
  function orizni(pl, nn, c) {
    const out = [];
    for (let i = 0, n = pl.length; i < n; i++) {
      const a = pl[i], b = pl[(i + 1) % n], da = sk(nn, a) - c, db = sk(nn, b) - c;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    }
    return out;
  }
  /** Plocha průniku libovolného mnohoúhelníku s konvexním (CCW). */
  function plochaPruniku(pl, konv) {
    let q = pl;
    for (let i = 0, n = konv.length; i < n && q.length; i++) {
      const a = konv[i], b = konv[(i + 1) % n], e = odeber(b, a), nn = [e[1], -e[0]];   // vnější normála CCW
      q = orizni(q, nn, sk(nn, a));
    }
    return q.length > 2 ? Math.abs(plocha(q)) : 0;
  }
  /** Zaoblí vrcholy mnohoúhelníku (CCW) poloměry r[i] (vypuklé i vyduté). → {body, zdroj (index vrcholu), skutecne (poloměry)} */
  function zaobli(body, polomery) {
    const n = body.length, out = [], zdroj = [], skut = [];
    // požadované odsazení tečných bodů d = r / tan(θ/2); na hraně, kam se oba nevejdou, se zkrátí úměrně
    const uhly = [], dChci = [];
    for (let i = 0; i < n; i++) {
      const V = body[i], ea = jedn(odeber(body[(i + n - 1) % n], V)), eb = jedn(odeber(body[(i + 1) % n], V));
      const th = Math.acos(Math.max(-1, Math.min(1, sk(ea, eb))));
      uhly.push(th);
      dChci.push((polomery[i] || 0) > 1e-6 && th > 1e-3 && th < Math.PI - 1e-3 ? polomery[i] / Math.tan(th / 2) : 0);
    }
    const dMax = dChci.map(() => Infinity);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, L = delka(odeber(body[j], body[i])) - 2e-4, s0 = dChci[i] + dChci[j];
      if (s0 > L && s0 > 0) { const k = Math.max(0, L) / s0; dMax[i] = Math.min(dMax[i], dChci[i] * k); dMax[j] = Math.min(dMax[j], dChci[j] * k); }
    }
    for (let i = 0; i < n; i++) {
      const V = body[i], A = body[(i + n - 1) % n], B = body[(i + 1) % n], r = polomery[i] || 0;
      const ea = odeber(A, V), eb = odeber(B, V), la = delka(ea), lb = delka(eb);
      if (r <= 1e-6 || la < 1e-9 || lb < 1e-9 || !dChci[i]) { out.push(V); zdroj.push(i); skut.push(0); continue; }
      const u1 = [ea[0] / la, ea[1] / la], u2 = [eb[0] / lb, eb[1] / lb];
      const th = uhly[i];
      let d = dChci[i], rr = r;
      if (d > dMax[i]) { d = dMax[i]; rr = d * Math.tan(th / 2); }
      if (rr < 0.02) { out.push(V); zdroj.push(i); skut.push(0); continue; }
      const T1 = pridej(V, u1, d), T2 = pridej(V, u2, d), bis = jedn(pridej(u1, u2));
      const C = pridej(V, bis, rr / Math.sin(th / 2));
      const a1 = Math.atan2(T1[1] - C[1], T1[0] - C[0]);
      let da = Math.atan2(T2[1] - C[1], T2[0] - C[0]) - a1;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da <= -Math.PI) da += 2 * Math.PI;
      const m = Math.max(2, Math.min(96, Math.ceil(Math.abs(da) * rr / 0.25)));
      for (let k = 0; k <= m; k++) { const a = a1 + da * k / m; out.push([C[0] + rr * Math.cos(a), C[1] + rr * Math.sin(a)]); zdroj.push(i); }
      skut.push(rr);
    }
    // sloučit téměř shodné sousední body
    const B = [], Z = [];
    for (let i = 0; i < out.length; i++) {
      const pr = B[B.length - 1];
      if (pr && delka(odeber(out[i], pr)) < 1e-6) continue;
      B.push(out[i]); Z.push(zdroj[i]);
    }
    if (B.length > 2 && delka(odeber(B[0], B[B.length - 1])) < 1e-6) { B.pop(); Z.pop(); }
    return { body: B, zdroj: Z, skutecne: skut };
  }
  /** Tečné body z bodu K ke kružnici (C, R): [bod s větším x, bod s menším x] (null, je-li K uvnitř). */
  function tecny(K, C, R) {
    const v = odeber(K, C), d = delka(v);
    if (d <= R + 1e-9) return null;
    const f = Math.atan2(v[1], v[0]), b = Math.acos(R / d);
    const a = [C[0] + R * Math.cos(f + b), C[1] + R * Math.sin(f + b)], c = [C[0] + R * Math.cos(f - b), C[1] + R * Math.sin(f - b)];
    return a[0] >= c[0] ? [a, c] : [c, a];
  }
  /** Samoprotínání mnohoúhelníku (nesousední hrany). */
  function protinaSe(pl) {
    const n = pl.length;
    const krizi = (a, b, c, d) => {
      const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
      return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
    };
    // mřížka pro rychlost
    const B = pl.map((a, i) => { const b = pl[(i + 1) % n]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; });
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (B[i][0] > B[j][2] || B[j][0] > B[i][2] || B[i][1] > B[j][3] || B[j][1] > B[i][3]) continue;
      if (krizi(pl[i], pl[(i + 1) % n], pl[j], pl[(j + 1) % n])) return true;
    }
    return false;
  }

  /* ---------------- čtení textových polí ---------------- */
  const cislo = s => { const x = Number(String(s).trim().replace(',', '.')); return Number.isFinite(x) ? x : NaN; };
  /** Průměry kroužků: „22; 24“ (prázdné = všechny stejné). */
  function prumery(p) {
    const n = p.prsty.pocet, D = p.prsty.prumer, txt = String(p.prsty.prumery || '').split(/[;/\s]+/).filter(Boolean).map(cislo);
    const [mn, mx] = MEZE['prsty.prumer'];
    return Array.from({ length: n }, (_, i) => (Number.isFinite(txt[i]) && txt[i] >= mn && txt[i] <= mx ? txt[i] : D));
  }
  /** Vlastní otvory: „x; y; Ø“ oddělené „/“ nebo novým řádkem. → [{x, y, d}], chybné položky do .chyby */
  function vlastniOtvory(p) {
    const out = [], chyby = [];
    for (const kus of String(p.male.vlastni || '').split(/[/\n|]+/).map(s => s.trim()).filter(Boolean)) {
      const c = kus.split(/[;\s]+/).filter(Boolean).map(cislo);
      if (c.length < 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) { chyby.push(kus); continue; }
      const d = Number.isFinite(c[2]) ? c[2] : p.male.prumer;
      if (d < 1 || d > 30) { chyby.push(kus); continue; }
      out.push({ x: c[0], y: c[1], d });
    }
    return Object.assign(out, { chyby });
  }

  /* ---------------- geometrie profilu ---------------- */
  const KONVEX_PRIDAVEK = 0.3;   // vypuklé zaoblení obrysu musí být o tolik větší než zaoblení hran (jinak by hrany nešly)
  /** Efektivní zaoblení hran desky: ≤ T/2 − 0,4 a ≤ nejtenčí stěna/2 − 0,4 (stěny podle zadání). */
  /** Rozměr telefonu podle polohy: [nahoru podél opěry, do strany]. */
  const rozmerTelefonu = p => (p.telefon.poloha === 'sirka' ? [p.telefon.sirka, p.telefon.delka] : [p.telefon.delka, p.telefon.sirka]);
  function zaobleniHran(p) {
    if (p.hrany.druh === 'ostra' || p.hrany.r <= 0.05) return { r: 0, omezeno: false, stena: Infinity };
    const steny = [['lem kroužku', p.prsty.lem], ['můstek mezi kroužky', p.prsty.pocet > 1 ? p.prsty.mustek : Infinity], ['lem háčku', p.hak.tloustka], ['patka', p.pata.vyska]];
    if (p.male.horni || p.male.mezi || p.male.pata || p.male.patka || String(p.male.vlastni).trim()) steny.push(['stěna malých otvorů', p.male.stena], ['můstek u malých otvorů', p.male.mustek]);
    if (p.odlehceni.zapnuto) steny.push(['stěna u odlehčení', p.odlehceni.stena]);
    let nej = steny[0];
    for (const s of steny) if (s[1] < nej[1]) nej = s;
    const r = Math.max(0, Math.min(p.hrany.r, nej[1] / 2 - 0.4, p.deska.tloustka / 2 - 0.4));
    return { r, omezeno: r < p.hrany.r - 1e-6, stena: nej[1], coStena: nej[0], deska: p.deska.tloustka / 2 - 0.4 < nej[1] / 2 - 0.4 };
  }

  /**
   * Geometrie profilu pro úhel α (stupně; jinak p.uhel). volby.lehka = bez opěrky, malých otvorů a vzorků obrysu (pro hledání α).
   * → {kruhy, ousko, obrys (zaoblený hlavní mnohoúhelník), diry (prsty), male (otvory), vynechane, telefon {n,u,s,S,P,...},
   *    delkaPatky, rHran, ...}
   */
  function geometrie(p, volby = {}) {
    const g = { p };
    const al = rad(volby.alfa !== undefined ? volby.alfa : p.uhel);
    const gam = rad(p.pata.uhel), df = [Math.sin(gam), Math.cos(gam)], nf = [-Math.cos(gam), Math.sin(gam)];
    const hf = p.pata.vyska, n = p.prsty.pocet, D = prumery(p), w = p.prsty.lem, m = p.prsty.mustek;
    const R = D.map(d => d / 2 + w), Rmax = Math.max(...R);
    const cx = R.map(r => (p.prsty.zarovnani === 'hrbet' ? r : Rmax));
    const cy = new Array(n);
    cy[n - 1] = (hf + p.pata.odstup + R[n - 1] + Math.cos(gam) * cx[n - 1]) / Math.sin(gam);
    for (let i = n - 2; i >= 0; i--) {
      const dist = D[i] / 2 + m + D[i + 1] / 2, dx = cx[i] - cx[i + 1];
      cy[i] = cy[i + 1] + Math.sqrt(Math.max(0, dist * dist - dx * dx));
    }
    Object.assign(g, { alfa: deg(al), gam, df, nf, hf, D, R, cx, cy, n, T: p.deska.tloustka });
    const zh = zaobleniHran(p);
    g.rHran = zh.r; g.hranyInfo = zh;
    const konv = r => Math.max(r, zh.r > 0 ? zh.r + KONVEX_PRIDAVEK : 0);
    // kroužky a ouško horního malého otvoru
    g.kruhy = R.map((r, i) => ({ c: [cx[i], cy[i]], r, body: kruh(cx[i], cy[i], r) }));
    g.diry = D.map((d, i) => ({ c: [cx[i], cy[i]], r: d / 2, body: kruh(cx[i], cy[i], d / 2, true, Math.max(96, segmentu(d / 2))) }));
    const rs0 = p.male.prumer / 2, ws = p.male.stena, ms = p.male.mustek;
    g.ousko = null;
    if (p.male.horni) {
      const rs = (p.male.horniD || p.male.prumer) / 2, a = rad(p.male.uhelHorni), dist = D[0] / 2 + ms + rs;
      const H = [cx[0] - Math.sin(a) * dist, cy[0] + Math.cos(a) * dist];
      g.ousko = { c: H, r: rs + ws, rs, body: kruh(H[0], H[1], rs + ws) };
    }
    // krk: bod K na horní ploše patky, tečna ze spodního kroužku
    const Bt = [0, hf / Math.sin(gam)];
    const krk = p.pata.krk > 0 ? Math.max(p.pata.krk, cx[n - 1]) : cx[n - 1] + R[n - 1];   // užší krk než po střed kroužku by visel na lemu
    const K = pridej(Bt, df, krk / Math.sin(gam));
    const Cn = [cx[n - 1], cy[n - 1]], tk = tecny(K, Cn, R[n - 1]);
    const O = [0, 0];
    g.K = K; g.krk = krk;
    // telefon a opěrná přímka (sloupek = kroužky, ouško, krk)
    const nv = [Math.cos(al), Math.sin(al)], uv = [-Math.sin(al), Math.cos(al)];
    const t = p.telefon.tloustka, v = p.telefon.vule;
    // hlavní mnohoúhelník – nejdřív zadní část (sloupek), aby šla spočítat opěrná přímka i se zaoblením koutu krku
    const zadni = [];   // [bod, poloměr, sloupek?]
    zadni.push([K, p.pata.koutKrku]);
    if (tk) zadni.push([tk[0], 0]);
    zadni.push([Cn, 0]);
    if (p.hrbet.tvar === 'rovny') {
      for (let i = n - 2; i >= 0; i--) zadni.push([[cx[i], cy[i]], 0]);
      zadni.push([[0, cy[0]], 0]);
    } else {
      const tb = tecny(O, Cn, R[n - 1]);
      zadni.push([tb ? tb[1] : [0, cy[n - 1]], 0]);
    }
    // opěrná přímka: max n·X přes kroužky, ouško a zadní část (s koutem krku zaobleným jako ve výsledku)
    const sloupekBody = [];
    for (const k of g.kruhy) sloupekBody.push(...k.body);
    if (g.ousko) sloupekBody.push(...g.ousko.body);
    {
      // kout krku: zaoblení spočítané na trojici (bod na patce, K, tečna)
      const za = zaobli([pridej(K, df, 200), K, zadni[1][0]], [0, p.pata.koutKrku, 0]);
      sloupekBody.push(...za.body.slice(1, -1), K);
      if (tk) sloupekBody.push(tk[0]);
    }
    let s = -Infinity, S = null;
    for (const q of sloupekBody) { const x = sk(nv, q); if (x > s) { s = x; S = q; } }
    s += p.hak.mezera;   // drážka odsunutá od kroužku – mezi zády telefonu a okem na prst zůstane místo
    // P = opěrná přímka × horní plocha patky
    const det = nv[0] * nf[1] - nv[1] * nf[0];
    const P = [(s * nf[1] - nv[1] * hf) / det, (nv[0] * hf - nf[0] * s) / det];
    // kanál a lem
    const sikme = p.hak.sedlo === 'sikme';
    const fn = sikme ? uv : nf;                      // normála dna kanálu (nahoru)
    const ld = p.hak.lemRovnobezny ? uv : nf;        // směr lemu
    const kolmo = [ld[1], -ld[0]];                   // ven od telefonu (kolmo k lemu)
    const F0 = pridej(P, nv, t);                     // přední spodní roh telefonu
    let Q1;
    if (sikme) Q1 = pridej(P, nv, t + v);
    else if (p.hak.lemRovnobezny) {                  // průsečík přímky n·X = s + t + v s horní plochou patky
      const c = s + t + v; Q1 = [(c * nf[1] - nv[1] * hf) / det, (nv[0] * hf - nf[0] * c) / det];
    } else Q1 = pridej(P, df, sk(odeber(F0, P), df) + v);
    const hl = p.hak.vyska, sklonLemu = sk(ld, fn);
    const Llem = hl / Math.max(0.2, sklonLemu);
    const Q2 = pridej(Q1, ld, Llem), b = p.hak.tloustka;
    const Q2o = pridej(Q2, kolmo, b);
    const tau = sk(nf, Q2o) / sk(nf, ld);
    const Eb = pridej(Q2o, ld, -tau);
    // zobáček: oblé čelo poloměru rb, přesah přes čelo telefonu = zub (měřeno kolmo k zádům telefonu)
    const ai = [-kolmo[0], -kolmo[1]];
    const rb = konv(p.hak.zaobleni);
    let zub = null;
    if (p.hak.zub > 0.05) {
      const cosTel = Math.abs(sk(nv, ai)) || 1;
      const aCil = (sk(nv, Q2) - (s + t) + p.hak.zub) / cosTel;   // vzdálenost od lemu ke špičce podél ai
      let eh = aCil + rb * Math.SQRT2;
      const maxEh = Llem - Math.max(0.6, p.hak.kout + 0.6);
      zub = { aCil, eh, zkraceny: false };
      if (eh > maxEh) { zub.zkraceny = true; eh = Math.max(0.5, maxEh); zub.eh = eh; }
      zub.Bk = pridej(Q2, ai, eh);
      zub.Bz = pridej(Q2, ld, -eh);
    }
    // hlavní mnohoúhelník CCW: O, Eb, Q2o, [zobáček | Q2], Q1, P, K, T, Cn, …
    const sestavZakl = () => {
      const z = [[O, konv(p.pata.zaobleni), 'O'], [Eb, konv(p.hak.zaobleniDole), 'Eb'], [Q2o, konv(p.hak.zaobleni), 'Q2o']];
      if (zub) z.push([zub.Bk, rb, 'Bk'], [zub.Bz, 0.5, 'Bz']);
      else z.push([Q2, konv(p.hak.zaobleni), 'Q2']);
      z.push([Q1, p.hak.kout, 'Q1'], [P, 0, 'P']);
      for (const [q, r] of zadni) z.push([q, r, 'z']);
      return z;
    };
    // skutečný přesah zobáčku přes čelo telefonu (z obrysu): body před zády telefonu, v jeho délce
    const presahObrysu = body => {
      let x = 0;
      for (const q of body) {
        const a = sk(odeber(q, P), nv), bq = sk(odeber(q, P), uv);
        if (a > 0.05 && a < t && bq > 0.05 && bq < rozmerTelefonu(p)[0]) x = Math.max(x, t - a);
      }
      return x;
    };
    let zakl = sestavZakl(), zo = zaobli(zakl.map(x => x[0]), zakl.map(x => x[1]));
    // zaoblená špička u lemu, který není rovnoběžný s telefonem, přesah nesedí přesně – doladit délku zobáčku (sečnou)
    if (zub && !zub.zkraceny) {
      const cosTel = Math.abs(sk(nv, ai)) || 1;
      for (let it = 0; it < 4; it++) {
        const je = presahObrysu(zo.body);
        if (je < 0.02) break;                              // lem končí pod rohem telefonu – prodlužování zobáčku nepomůže
        const chyba = p.hak.zub - je;
        if (Math.abs(chyba) < 0.01) break;
        const eh2 = Math.min(Llem - Math.max(0.6, p.hak.kout + 0.6), Math.max(0.5, zub.eh + chyba / cosTel));
        if (Math.abs(eh2 - zub.eh) < 1e-6) break;
        zub.eh = eh2; zub.Bk = pridej(Q2, ai, eh2); zub.Bz = pridej(Q2, ld, -eh2);
        zakl = sestavZakl(); zo = zaobli(zakl.map(x => x[0]), zakl.map(x => x[1]));
      }
    }
    const indexSloupku = zakl.length - zadni.length;
    g.obrys = zo.body; g.obrysZdroj = zo.zdroj; g.zaobleni = zakl.map((x, i) => ({ co: x[2], chteno: x[1], je: zo.skutecne[i] }));
    g.indexSloupku = indexSloupku;
    // varianta bez zobáčku (průnik s telefonem mimo zobáček)
    if (zub) {
      const z2 = zakl.filter(x => x[2] !== 'Bk' && x[2] !== 'Bz');
      z2.splice(3, 0, [Q2, konv(p.hak.zaobleni), 'Q2']);
      g.obrysBezZubu = zaobli(z2.map(x => x[0]), z2.map(x => x[1])).body;
    } else g.obrysBezZubu = g.obrys;
    const Pf = pridej(P, uv, 0);
    const [Lt, Wt] = rozmerTelefonu(p);
    g.telefon = { nv, uv, s, S, P: Pf, F0, t, v, L: Lt, W: Wt,
      obdelnik: [Pf, pridej(Pf, nv, t), pridej(pridej(Pf, nv, t), uv, Lt), pridej(Pf, uv, Lt)] };
    g.hak = { Q1, Q2, Q2o, Eb, ld, kolmo, fn, Llem, sikme, sklon: sikme ? 0 : deg(Math.asin(Math.max(-1, Math.min(1, -Math.cos(al + gam))))), zub };
    const presah = presahObrysu(g.obrys);
    g.hak.presah = presah;
    // opěrka: blok na horní ploše patky mezi krkem a kanálem; čelo leží v rovině zad telefonu (o mezeru za ní),
    // takže se o ni telefon opře i dole – v ruce, na stole i jako klínek. Výška kolmo k patce, šířka podél patky od čela.
    g.operka = null;
    if (p.operka.zapnuto && !volby.lehka) {   // při hledání α se tvar opěrky neuplatní a jeho výpočet je drahý
      const c = s - p.operka.mezera, h = p.operka.vyska;
      const naPr = (cc, hh) => [(cc * nf[1] - nv[1] * hh) / det, (nv[0] * hh - nf[0] * cc) / det];
      const Ft = naPr(c, hf), F0 = naPr(c, hf - 0.6), D = naPr(c, hf + h);
      const sF = sk(Ft, df), sK = sk(K, df);
      const auto = !(p.operka.sirka > 0);
      let sB = auto ? Math.min(sK - 1, sF - 2) : sF - p.operka.sirka;
      // bok kolmý k patce se při patě ≠ 90° naklání – za rovinu hřbetu (x = 0) nesmí ani dole, ani nahoře
      const sMin = Math.max(0.5, (0.5 - nf[0] * hf) / df[0], (0.5 - nf[0] * (hf + h)) / df[0]);
      const zaHrbetem = sB < sMin;
      sB = Math.max(sMin, sB);
      // levý bok: kde přední hrana krku ustupuje dozadu, vedl by svislý bok mimo krk a mezi nimi by zůstal ostrý zářez
      // (hrany se v něm převrátí) → nad místem, kde bok krk opouští, jde bok po přední hraně krku, 1 mm uvnitř materiálu
      const bod = (ss, hh) => pridej(pridej([0, 0], df, ss), nf, hh);
      const vMat = q => uvnitr(q, g.obrys) || g.kruhy.some(k => delka(odeber(q, k.c)) < k.r);
      const celo = hh => { for (let ss = sk(naPr(c, hh), df) - 0.3; ss > -2; ss -= 0.1) if (vMat(bod(ss, hh))) return ss; return -Infinity; };
      const B0 = bod(sB, hf - 0.6);
      let leva = [bod(sB, hf + h)], volnyRoh = !auto;
      if (celo(hf + 0.05) - 1 >= sB - 1e-9) {           // pata opěrky leží v krku
        const fT = celo(hf + h) - 1;
        if (Number.isFinite(fT) && fT < sB) {
          let lo = hf + 0.05, hi = hf + h;                  // výška, kde bok opouští krk
          for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (celo(mid) - 1 >= sB) lo = mid; else hi = mid; }
          leva = [bod(fT, hf + h), bod(sB, lo)];
          volnyRoh = false;
        }
      }
      const C = leva[0];
      const hornaSirka = sk(odeber(D, C), df);
      const ro = konv(p.operka.zaobleni);
      const z = hornaSirka > 0.5 ? zaobli([B0, F0, D, ...leva], [0, 0, ro, volnyRoh ? ro : 0, ...leva.slice(1).map(() => 0)]) : null;
      g.operka = { body: z ? z.body : null, sirka: sF - sB, hornaSirka, vyska: h, auto, zaHrbetem, sB, sF,
        mezeraKeKrku: auto ? 0 : sB - sK, Dz: D, Cz: C };
    }
    // délka patky (od hřbetu podél spodku) a výška sloupku
    let dl = -Infinity;
    for (const q of g.obrys) dl = Math.max(dl, sk(q, df));
    g.delkaPatky = dl;
    let ymax = -Infinity;
    for (const k of g.kruhy) ymax = Math.max(ymax, sk(k.c, nf) + k.r);
    if (g.ousko) ymax = Math.max(ymax, sk(g.ousko.c, nf) + g.ousko.r);
    g.vyskaSloupku = ymax;
    // kterou částí se telefon opírá
    {
      let co = 'krk';
      for (let i = 0; i < n; i++) if (g.kruhy[i].body.some(q => q === S)) co = 'kroužek ' + (i + 1);
      if (g.ousko && g.ousko.body.some(q => q === S)) co = 'ouško';
      g.telefon.oporou = co;
    }
    if (volby.lehka) return g;

    /* ---- malé otvory ---- */
    g.male = []; g.vynechane = [];
    const primitiva = () => {
      if (g._prim) return g._prim;
      const disky = g.kruhy.map(k => ({ c: k.c, r: k.r, body: k.body }));
      if (g.ousko) disky.push({ c: g.ousko.c, r: g.ousko.r, body: g.ousko.body });
      const vzorky = [];
      const vnitrDisku = (q, j) => disky.some((dd, k) => k !== j && delka(odeber(q, dd.c)) < dd.r - 1e-4);
      const vnitrObrysu = q => uvnitr(q, g.obrys) && vzdObrys(q, g.obrys) > 1e-4;
      const op = g.operka && g.operka.body;
      const vnitrOperky = q => !!op && uvnitr(q, op) && vzdObrys(q, op) > 1e-4;
      disky.forEach((dd, j) => { for (const q of dd.body) if (!vnitrDisku(q, j) && !vnitrObrysu(q) && !vnitrOperky(q)) vzorky.push(q); });
      for (const ob of op ? [g.obrys, op] : [g.obrys]) for (let i = 0; i < ob.length; i++) {
        const a = ob[i], bb = ob[(i + 1) % ob.length], L = delka(odeber(bb, a)), k = Math.max(1, Math.ceil(L / 0.3));
        for (let j = 0; j < k; j++) { const q = pridej(a, odeber(bb, a), j / k); if (!vnitrDisku(q, -1) && !(ob === op ? vnitrObrysu(q) : vnitrOperky(q))) vzorky.push(q); }
      }
      g._prim = { disky, vzorky };
      return g._prim;
    };
    g.vMaterialu = q => uvnitr(q, g.obrys) || g.kruhy.some(k => delka(odeber(q, k.c)) < k.r) || (g.ousko && delka(odeber(q, g.ousko.c)) < g.ousko.r) || !!(g.operka && g.operka.body && uvnitr(q, g.operka.body));
    /** Vzdálenost bodu k vnějšímu obrysu (bez výplně pasu – konzervativně). */
    g.kObrysu = q => { let d = Infinity; for (const z of primitiva().vzorky) { const e = (z[0] - q[0]) ** 2 + (z[1] - q[1]) ** 2; if (e < d) d = e; } return Math.sqrt(d); };
    /** Rezerva otvoru (c, r) k obrysu (≥ ws), k dírám pro prsty (≥ ms) a k už umístěným malým otvorům (≥ ws). */
    const rezerva = (c, r, bezObrysu, bezMalych) => {
      let x = Infinity;
      if (!bezObrysu) x = Math.min(x, (g.vMaterialu(c) ? 1 : -1) * g.kObrysu(c) - r - ws);
      for (const d of g.diry) x = Math.min(x, delka(odeber(c, d.c)) - d.r - r - ms);
      if (!bezMalych) for (const o of g.male) x = Math.min(x, delka(odeber(c, o.c)) - o.r - r - ws);
      return x;
    };
    g.rezerva = rezerva;
    const pridejMaly = (druh, c, r, jak) => g.male.push({ druh, c, r, body: kruh(c[0], c[1], r, true), jak });
    if (g.ousko) {
      const o = g.ousko;
      const rz = rezerva(o.c, o.rs, true);
      if (rz < -1e-6) g.vynechane.push({ druh: 'horni', duvod: 'mustek', rezerva: rz });
      else pridejMaly('horni', o.c, o.rs);
      g.ouskoZaHrbetem = p.hrbet.tvar === 'rovny' && o.c[0] - o.r < -0.05;
    }
    if (p.male.mezi && n > 1) {
      const r = (p.male.meziD || p.male.prumer) / 2;
      for (let i = 0; i < n - 1; i++) {
        // vepsaná kružnice: maximum nejmenší rezervy (hrubá mřížka, pak zjemnění)
        const x0 = 0, x1 = Math.min(cx[i], cx[i + 1]), y0 = cy[i + 1], y1 = cy[i];
        let nej = null;
        for (let a = 0; a <= 12; a++) for (let bq = 0; bq <= 12; bq++) {
          const c = [x0 + (x1 - x0) * a / 12, y0 + (y1 - y0) * bq / 12], z = rezerva(c, r);
          if (!nej || z > nej.z) nej = { c, z };
        }
        let krok = Math.max(x1 - x0, y1 - y0) / 12;
        while (krok > 0.01) {
          let lepsi = false;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const c = [nej.c[0] + dx * krok, nej.c[1] + dy * krok], z = rezerva(c, r);
            if (z > nej.z + 1e-9) { nej = { c, z }; lepsi = true; }
          }
          if (!lepsi) krok /= 2;
        }
        if (nej.z >= -1e-6) pridejMaly('mezi', nej.c, r, i);
        else g.vynechane.push({ druh: 'mezi', i, rezerva: nej.z });
      }
    }
    if (p.male.pata) {
      const r = (p.male.pataD || p.male.prumer) / 2, c0 = ws + r;
      // nejblíž rohu: c0 od hřbetu i spodku; se zaoblením rohu poloměru rp → na ose úhlu ve vzdálenosti rp − c0 od středu zaoblení
      const uhelRohu = Math.acos(Math.max(-1, Math.min(1, sk([0, 1], df))));   // vnitřní úhel rohu = γ
      const osa = jedn(pridej([0, 1], df));                                    // osa úhlu dovnitř
      let c = pridej(O, osa, c0 / Math.sin(uhelRohu / 2));
      const rp = g.zaobleni.find(z => z.co === 'O').je;
      if (rp > c0) c = pridej(pridej(O, osa, rp / Math.sin(uhelRohu / 2)), osa, -(rp - c0));
      const z = rezerva(c, r);
      if (z >= -1e-6) pridejMaly('pata', c, r);
      else g.vynechane.push({ druh: 'pata', rezerva: z });
    }
    if (p.male.patka) {
      // řada otvorů na ose patky (v půlce její výšky) – na špejle, kterými se spojí víc držáků do soustavy.
      // Rozestup rovnoměrně od otvoru v patě (není-li, od začátku platného úseku) po poslední místo u konce háčku.
      const r = (p.male.patkaD || p.male.prumer) / 2, pocet = p.male.patkaPocet, krok = 0.25;
      const X = s => pridej(pridej(O, df, s), nf, hf / 2);
      let s0 = null, s1 = null, nej = -Infinity;
      for (let s = 0; s <= g.delkaPatky + 1e-9; s += krok) {
        const z = rezerva(X(s), r, false, true);
        nej = Math.max(nej, z);
        if (z >= -1e-6) { if (s0 === null) s0 = s; s1 = s; }
      }
      g.patkaOsa = { s0, s1, vyska: hf / 2 };
      if (s0 === null) g.vynechane.push({ druh: 'patka', vse: true, pocet, rezerva: nej });
      else {
        const pata = g.male.find(o => o.druh === 'pata');
        const sh = pata ? Math.max(s0, sk(pata.c, df)) : null;
        const cile = Array.from({ length: pocet }, (_, i) => (sh !== null ? sh + (s1 - sh) * (i + 1) / pocet
          : pocet === 1 ? (s0 + s1) / 2 : s0 + (s1 - s0) * i / (pocet - 1)));
        cile.forEach((cil, i) => {
          cil = Math.max(s0, Math.min(s1, cil));
          // nejbližší místo na ose, kde je kolem otvoru dost materiálu (i k ostatním malým otvorům)
          let s = null;
          for (let k = 0; k * krok <= s1 - s0 + krok; k++) {
            for (const zn of k ? [-1, 1] : [1]) {
              const q = cil + zn * k * krok;
              if (q < s0 - 1e-9 || q > s1 + 1e-9) continue;
              if (rezerva(X(q), r) >= -1e-6) { s = q; break; }
            }
            if (s !== null) break;
          }
          if (s !== null) pridejMaly('patka', X(s), r, i + 1);
          else g.vynechane.push({ druh: 'patka', i: i + 1, pocet, rezerva: rezerva(X(cil), r) });
        });
      }
    }
    g.vlastni = [];
    const vl = vlastniOtvory(p);
    g.chybneVlastni = vl.chyby;
    for (const o of vl) {
      const c = pridej(pridej(O, df, o.x), nf, o.y), r = o.d / 2;
      const z = rezerva(c, r);
      g.vlastni.push({ c, r, z, x: o.x, y: o.y, d: o.d });
      pridejMaly('vlastni', c, r);
    }
    odlehci(p, g);
    return g;
  }

  /* ---------------- odlehčovací otvory ---------------- */
  /** Kolik materiálu (mm³) ušetří kruhový otvor r: ubude výplň i horní a spodní vrstvy, ale přibudou stěny kolem otvoru (stejný model jako odhadSlicer). */
  function usporaOtvoru(p, r) {
    const T = p.deska.tloustka, s = Math.min(T / 2, p.tisk.steny * 0.45), v = p.tisk.vypln / 100;
    return Math.PI * r * r * (2 * s + (T - 2 * s) * v) - 2 * Math.PI * r * s * T * (1 - v);
  }
  /** Největší kruhy do plného materiálu patky, krku a opěrky (hladově, od největšího). Pod telefonem a v háčku zůstane patka plná,
      kolem prstů celý lem. Otvor, který by nic neušetřil nebo příliš oslabil průřez, se vynechá. → g.odlehceni, g.odlehceniSila */
  function odlehci(p, g) {
    g.odlehceni = []; g.odlehceniSila = 0;
    if (!p.odlehceni.zapnuto) return;
    const ws = p.odlehceni.stena, rMax = p.odlehceni.max / 2, df = g.df, nf = g.nf;
    let r0 = 2.5; while (r0 < 25 && usporaOtvoru(p, r0) < 0.2 * Math.PI * r0 * r0 * p.deska.tloustka * p.tisk.vypln / 100) r0 += 0.1;   // vyplatí se až od r0
    if (r0 > rMax) return;
    const dn = g.diry[g.n - 1], sMax = sk(g.telefon.P, df), hMax = sk(dn.c, nf);
    const nap = rozvrhNapisu(p, g), tahy = nap && !nap.nevejde ? nap.tahy : [];
    // největší r se středem c; bez vzdálenosti k obrysu (ta je drahá – počítá se zvlášť)
    const bezObrysu = c => {
      let r = Math.min(rMax, sMax - sk(c, df), hMax - sk(c, nf));
      for (const d of g.diry) r = Math.min(r, delka(odeber(c, d.c)) - d.r - Math.max(ws, p.prsty.lem));
      for (const o of g.male.concat(g.odlehceni)) r = Math.min(r, delka(odeber(c, o.c)) - o.r - Math.max(ws, o.druh === 'odlehceni' ? 0 : p.male.stena));
      for (const t of tahy) for (let i = 0; i < t.body.length; i++) r = Math.min(r, vzdUsecka(c, t.body[i], t.body[Math.min(i + 1, t.body.length - 1)]) - t.r - Math.max(1.2, g.rHran + 0.6));
      return r;
    };
    const mrizka = [], krok = 1;
    for (let s = 0; s <= sMax; s += krok) for (let h = 0; h <= hMax; h += krok) {
      const c = pridej(pridej([0, 0], df, s), nf, h);
      if (bezObrysu(c) < r0 - krok || !g.vMaterialu(c)) continue;
      const z = g.kObrysu(c) - ws;
      if (z >= r0 - krok) mrizka.push({ c, z });
    }
    const polomer = c => (g.vMaterialu(c) ? Math.min(g.kObrysu(c) - ws, bezObrysu(c)) : -1);
    const bez = Object.fromEntries(pevnost(p, g).map(x => [x.nazev, x.kRaz]));
    const zakazane = [];
    for (let i = 0; i < 24; i++) {
      let nej = null;
      for (const m of mrizka) {
        if (zakazane.some(z => delka(odeber(z.c, m.c)) < z.r)) continue;
        const r = Math.min(m.z, bezObrysu(m.c));
        if (!nej || r > nej.r + 1e-9) nej = { c: m.c, r };
      }
      if (!nej || nej.r < r0 - krok) break;
      for (let k = krok / 2; k > 0.02;) {
        let lepsi = false;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
          const c = [nej.c[0] + a * k, nej.c[1] + b * k], r = polomer(c);
          if (r > nej.r + 1e-6) { nej = { c, r }; lepsi = true; }
        }
        if (!lepsi) k /= 2;
      }
      const r = Math.floor(nej.r * 10) / 10;
      if (r < r0) { zakazane.push({ c: nej.c, r: krok }); continue; }
      // pevnost: průřez s otvorem musí mít i při rázu bezpečnost ≥ 2 (nebo se oslabit nejvýš o 1 %)
      let hotovo = false;
      for (let q = r; q >= r0; q -= 0.5) {
        const o = { druh: 'odlehceni', c: nej.c, r: q, body: kruh(nej.c[0], nej.c[1], q, true) };
        g.odlehceni.push(o);
        if (pevnost(p, g).every(x => x.kRaz >= 2 || x.kRaz >= bez[x.nazev] * 0.99)) { hotovo = true; break; }
        g.odlehceni.pop();
      }
      if (!hotovo) { g.odlehceniSila++; zakazane.push({ c: nej.c, r: r }); }
    }
  }

  /* ---------------- režim „délka patky“: α bisekcí ---------------- */
  function alfaProDelku(p) {
    const L = p.pata.delka, [a0, a1] = MEZE.uhel;
    const f = a => geometrie(p, { alfa: a, lehka: true }).delkaPatky;
    const f0 = f(a0), f1 = f(a1);
    if (L < f0 - 0.05) return { alfa: a0, lze: false, min: f0, max: f1 };
    if (L > f1 + 0.05) return { alfa: a1, lze: false, min: f0, max: f1 };
    let lo = a0, hi = a1;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (f(mid) < L) lo = mid; else hi = mid; }
    return { alfa: (lo + hi) / 2, lze: true, min: f0, max: f1 };
  }
  /** Odvozené: geometrie se správným α (podle režimu) a pár hodnot pro výsledky. Výsledek se cachuje podle projektu. */
  const _cache = new Map();
  function odvozene(p) {
    const klic = JSON.stringify(p);
    if (_cache.has(klic)) return _cache.get(klic);
    let rez = null, alfa = p.uhel;
    if (p.pata.rezim === 'delka') { rez = alfaProDelku(p); alfa = rez.alfa; }
    const g = geometrie(p, { alfa });
    g.rezimDelka = rez;
    // posun do kladných souřadnic (min x, y = 0) – pro tisk a výkres
    let mx = Infinity, my = Infinity;
    const vse = [...g.obrys, ...g.kruhy.flatMap(k => k.body), ...(g.ousko ? g.ousko.body : []), ...(g.operka && g.operka.body ? g.operka.body : [])];
    for (const q of vse) { mx = Math.min(mx, q[0]); my = Math.min(my, q[1]); }
    g.posun = [-mx, -my];
    let Mx = -Infinity, My = -Infinity;
    for (const q of vse) { Mx = Math.max(Mx, q[0]); My = Math.max(My, q[1]); }
    g.rozmer = [Mx - mx, My - my];
    if (_cache.size > 5) _cache.delete(_cache.keys().next().value);
    _cache.set(klic, g);
    return g;
  }

  /* ---------------- nápis ---------------- */
  function cisty(s, max = 20) {
    const P2 = PISMO();
    const t = P2.bezDiakritiky(String(s || '')).toUpperCase().trim().slice(0, max);
    const nep = [...new Set([...t].filter(c => !P2.ZNAKY[c] && c !== ' '))].join('');
    return { s: [...t].filter(c => P2.ZNAKY[c] || c === ' ').join('').replace(/\s+/g, ' ').trim(), nepodporovane: nep };
  }
  const tahPisma = h => Math.max(0.4, h * 0.09);
  /** Rozvrh nápisu do horní plochy (v souřadnicích profilu): {tahy: [{body, r}], h, misto: {…}} | null. */
  /** Text nápisu; volitelně s nejmenší délkou telefonu pro použití naležato („MIN 148“), která se mění s tvarem. */
  function textNapisu(p, g) {
    if (!p.napis.delka) return cisty(p.napis.text);
    const lz = nalezato(p, g, true), c = cisty(p.napis.text, lz.lze ? 12 : 20);
    c.zkraceny = lz.lze && String(p.napis.text).trim().length > 12;
    if (lz.lze) c.s = (c.s + ` MIN ${Math.ceil(lz.minDelka)}`).trim();
    return c;
  }
  function rozvrhNapisu(p, g) {
    const c = textNapisu(p, g);
    if (!c.s) return null;
    const okraj = g.rHran + 0.9, df = g.df, nf = g.nf;
    let x0, x1, y0, y1;
    if (p.napis.kde === 'krk') {
      x0 = okraj + 0.5;
      x1 = sk(g.K, df) - Math.max(1.2, p.pata.koutKrku * 0.3);
      y0 = okraj;
      const dn = g.diry[g.n - 1];
      y1 = sk(dn.c, nf) - dn.r - Math.max(1.2, p.prsty.lem * 0.4, g.rHran + 0.6);
    } else {
      // rozšířená patka má horní plochu výš až od krku; jinak je volná celá patka
      x0 = p.pata.sirka > p.deska.tloustka + 0.5 ? sk(g.K, df) + p.pata.koutKrku + 1 : okraj + Math.max(0.5, p.pata.zaobleni * 0.3);
      x1 = sk(g.telefon.P, df) - 1;
      y0 = okraj; y1 = p.pata.vyska - okraj;
    }
    // nejširší úsek mezi malými otvory (i s jejich zaoblenou hranou)
    {
      const m = Math.max(1.2, g.rHran + 0.6);
      const zab = g.male.filter(o => { const v = sk(o.c, nf); return v + o.r + m > y0 && v - o.r - m < y1; })
        .map(o => [sk(o.c, df) - o.r - m, sk(o.c, df) + o.r + m]).sort((a, b) => a[0] - b[0]);
      let od = x0, nej = [x0, x0];
      for (const [a, b] of zab.concat([[x1, x1]])) { const k = Math.min(a, x1); if (k - od > nej[1] - nej[0]) nej = [od, k]; od = Math.max(od, b); }
      [x0, x1] = nej;
    }
    const W = x1 - x0, H = y1 - y0;
    const misto = { x0, x1, y0, y1, W, H };
    if (W < 4 || H < 1.5) return { tahy: [], h: 0, misto, nevejde: true, text: c.s, nep: c.nepodporovane };
    const t1 = PISMO().text(c.s, 1);
    let h = Math.min(H / (1 + 2 * 0.09 + 0.25), (W - 0.5) / (t1.sirka + 0.2), 8);
    const nevejde = h < 2.5;
    const t = PISMO().text(c.s, h), r = tahPisma(h);
    const ox = x0 + (W - t.sirka) / 2, oy = y0 + (H - h) / 2;
    const tahy = t.cary.map(l => ({ body: l.map(([a, b]) => pridej(pridej([0, 0], df, ox + a), nf, oy + b)), r }));
    return { tahy, h, misto, nevejde, text: c.s, nep: c.nepodporovane };
  }

  /* ---------------- plocha a těžiště profilu (rastr) ---------------- */
  function plochaProfilu(g, krok = 0.5) {
    let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
    const vse = [...g.obrys, ...g.kruhy.flatMap(k => k.body), ...(g.ousko ? g.ousko.body : []), ...(g.operka && g.operka.body ? g.operka.body : [])];
    for (const q of vse) { mx = Math.min(mx, q[0]); my = Math.min(my, q[1]); Mx = Math.max(Mx, q[0]); My = Math.max(My, q[1]); }
    let A = 0, sx = 0, sy = 0;
    const diry = g.diry.concat(g.male || [], g.odlehceni || []);
    for (let x = mx + krok / 2; x < Mx; x += krok) for (let y = my + krok / 2; y < My; y += krok) {
      const q = [x, y];
      if (!g.vMaterialu ? !(uvnitr(q, g.obrys) || g.kruhy.some(k => delka(odeber(q, k.c)) < k.r)) : !g.vMaterialu(q)) continue;
      if (diry.some(d => delka(odeber(q, d.c)) < d.r)) continue;
      A += krok * krok; sx += x * krok * krok; sy += y * krok * krok;
    }
    return { A, c: A ? [sx / A, sy / A] : [0, 0] };
  }

  /* ---------------- pevnost průřezů ---------------- */
  /** Průřezový modul obdélníku šířky b přes [0, h], z něhož jsou vyříznuté úseky cuts. */
  function modulPrurezu(b, h, cuts) {
    let us = [[0, h]];
    for (const [a, c] of cuts) us = us.flatMap(([x, y]) => [[x, Math.min(y, a)], [Math.max(x, c), y]].filter(q => q[1] - q[0] > 1e-6));
    if (!us.length) return 1e-6;
    let A = 0, S = 0;
    for (const [x, y] of us) { A += y - x; S += (y * y - x * x) / 2; }
    const t = S / A;
    let I = 0, e = 0;
    for (const [x, y] of us) { I += (y - x) ** 3 / 12 + (y - x) * ((x + y) / 2 - t) ** 2; e = Math.max(e, Math.abs(x - t), Math.abs(y - t)); }
    return b * I / e;
  }
  /** Napětí v krku, patce, lemu háčku a kroužku (MPa) a bezpečnosti; započítává otvory na patce a odlehčení. */
  function pevnost(p, g) {
    const mat = MATERIALY[p.tisk.material], tel = g.telefon, df = g.df, nf = g.nf, T = p.deska.tloustka, W = Math.max(T, p.pata.sirka || 0);
    const g0 = 9.81e-3 * p.telefon.hmotnost / p.soustava.kusu;   // N
    const Gt = pridej(pridej(tel.P, tel.nv, tel.t / 2), tel.uv, tel.L / 2);
    const Cm = g.kruhy.reduce((a, k) => pridej(a, k.c, 1 / g.kruhy.length), [0, 0]), rameno = Math.abs(sk(odeber(Gt, Cm), tel.nv));
    const dov = mat.pevnost * 0.8, polozky = [];
    const pol = (nazev, sigma, pozn) => polozky.push({ nazev, sigma, k: sigma > 1e-9 ? dov / sigma : Infinity, kRaz: sigma > 1e-9 ? dov / (2 * sigma) : Infinity, pozn });
    const odl = g.odlehceni || [];
    /** Nejhorší průřez: M / W(řez) + místní ohyb pásků kolem otvoru od posouvající síly (rám). */
    const nejhorsi = (M, V, b, h, otvory, rezy) => {
      let s = M / modulPrurezu(b, h, []);
      for (const x of rezy) {
        const cuts = [];
        for (const o of otvory) { const d = Math.abs(o.a - x); if (d < o.r) { const q = Math.sqrt(o.r * o.r - d * d); if (o.v + q > 0 && o.v - q < h) cuts.push([o.v - q, o.v + q]); } }
        if (!cuts.length) continue;
        let mist = 0;
        for (const [u, v] of cuts) for (const pas of [u, h - v]) if (pas > 0.3) mist = Math.max(mist, 1.5 * V * (v - u) / (b * pas * pas));
        s = Math.max(s, M / modulPrurezu(b, h, cuts) + (odl.length ? mist : 0));
      }
      return s;
    };
    // krk: průřez na úrovni horní plochy patky, šířka = vzdálenost K od hřbetu
    const hk = Math.max(1, g.krk), hp = p.pata.vyska, Xk = pridej(pridej([0, 0], df, hk / 2), nf, hp);
    const Mk = g0 * Math.abs(sk(odeber(Gt, Xk), tel.nv));
    const vKrku = odl.map(o => ({ a: sk(o.c, nf), v: sk(o.c, df), r: o.r }));
    pol('Krk nad patkou – ohyb', nejhorsi(Mk, g0, T, hk, vKrku, vKrku.filter(o => o.a + o.r > hp).map(o => Math.max(hp, o.a))), `průřez ${fmt(hk, 1)} × ${fmt(T, 1)} mm`);
    // patka: telefon stojí na dně kanálu, patka vetknutá u krku
    const sK = sk(g.K, df), aP = Math.max(0.5, sk(tel.P, df) - sK + tel.t / 2);
    const vPatce = (g.male || []).filter(o => o.druh === 'patka').concat(odl.filter(o => sk(o.c, df) + o.r > sK)).map(o => ({ a: sk(o.c, df), v: sk(o.c, nf), r: o.r }));
    pol('Patka – ohyb', nejhorsi(g0 * aP, g0, W, hp, vPatce, vPatce.map(o => o.a)), `rameno ${fmt(aP, 1)} mm, průřez ${fmt(p.pata.vyska, 1)} × ${fmt(W, 1)} mm`);
    // lem háčku: telefon vypadává dopředu – celá tíha na vršek lemu
    const b = p.hak.tloustka;
    pol('Kořen lemu háčku – ohyb', 6 * g0 * g.hak.Llem / (W * b * b), `lem ${fmt(b, 1)} × ${fmt(W, 1)} mm, výška ${fmt(g.hak.Llem, 1)} mm – telefon displejem dolů`);
    // kroužek: prst táhne za lem (tenký prstenec s bodovými silami, ohyb ≈ 0,318·F·r)
    const w = p.prsty.lem, rm = g.D[0] / 2 + w / 2, Fk = g0 * Math.max(1, rameno / Math.max(10, g.D[0] + p.prsty.mustek));
    pol('Lem kroužku – ohyb', 6 * 0.318 * Fk * rm / (T * w * w), `lem ${fmt(w, 1)} × ${fmt(T, 1)} mm, síla prstu ${fmt(Fk, 1)} N`);
    return polozky;
  }

  /* ---------------- fyzika ---------------- */
  const _fyzika = new WeakMap();   // na jeden stav se ptá kontrola, nalezato i výpis – počítat jednou
  function fyzika(p, g) {
    g = g || odvozene(p);
    const klic = JSON.stringify(p), m = _fyzika.get(g);
    if (m && m.klic === klic) return m.f;
    const f = spoctiFyziku(p, g);
    _fyzika.set(g, { klic, f });
    return f;
  }
  function spoctiFyziku(p, g) {
    const mat = MATERIALY[p.tisk.material], tel = g.telefon, df = g.df, nf = g.nf, T = p.deska.tloustka;
    const pr = plochaProfilu(g, 0.8);
    const W = Math.max(T, p.pata.sirka || 0);
    const V = pr.A * T;   // rozšíření patky přidá málo – pro těžiště zanedbané
    const plnost = Math.min(1, 0.35 + 0.65 * p.tisk.vypln / 100);
    const kusu = p.soustava.kusu, mD = V / 1000 * mat.hustota * plnost, mT = p.telefon.hmotnost / kusu;   // v soustavě nese každý držák svůj díl
    const Gt = pridej(pridej(tel.P, tel.nv, tel.t / 2), tel.uv, tel.L / 2);
    const Gc = [(pr.c[0] * mD + Gt[0] * mT) / (mD + mT), (pr.c[1] * mD + Gt[1] * mT) / (mD + mT)];
    // stojánek na stole: opora = spodek patky (body obrysu na spodní přímce)
    let lmin = Infinity, lmax = -Infinity;
    for (const q of g.obrys) if (Math.abs(sk(q, nf)) < 0.02) { const l = sk(q, df); lmin = Math.min(lmin, l); lmax = Math.max(lmax, l); }
    const lG = sk(Gc, df), hG = sk(Gc, nf);
    const vzad = lG - lmin, vpred = lmax - lG;
    const stoji = vzad > 0 && vpred > 0;
    const so = soustava(p, g), sirkaOpory = so && so.otvory.length ? so.rozpeti : W;   // do strany
    const nakloneni = deg(Math.acos(Math.max(-1, Math.min(1, sk(tel.uv, nf)))));   // od svislice (dozadu)
    const r = {
      hmotnostDrzaku: mD, hmotnostTelefonu: p.telefon.hmotnost, naDrzak: mT, kusu, objem: V, W,
      stul: { lmin, lmax, lG, hG, vzad, vpred, stoji, nakloneni, odStolu: 90 - nakloneni,
        sirkaOpory, bok: deg(Math.atan2(sirkaOpory / 2, hG)),
        naklonStoluVzad: stoji ? deg(Math.atan2(vzad, hG)) : 0, naklonStoluVpred: stoji ? deg(Math.atan2(vpred, hG)) : 0 },
      tezisteTelefonu: Gt, tezisteDrzaku: pr.c, teziste: Gc,
    };
    // v ruce: telefon svisle (záda svisle), prsty v kroužcích
    const g0 = 9.81e-3 * mT;   // N (hmotnost v g)
    const Cm = g.kruhy.reduce((a, k) => pridej(a, k.c, 1 / g.kruhy.length), [0, 0]);
    const rameno = Math.abs(sk(odeber(Gt, Cm), tel.nv));
    r.ruka = { sila: g0, rameno, moment: g0 * rameno };
    const polozky = pevnost(p, g), dov = mat.pevnost * 0.8, b = p.hak.tloustka;
    r.polozky = polozky;
    r.dovolene = dov;
    r.nejslabsi = polozky.reduce((a, x) => (!a || x.k < a.k ? x : a), null);
    // průhyb lemu pod tíhou (konzola) – u TPU velký
    const I = W * b ** 3 / 12;
    r.pruhybLemu = g0 * g.hak.Llem ** 3 / (3 * mat.E * I);
    return r;
  }

  /** O co se telefon opře: {PS = kam sahá kroužek (mm od dna), operka = kam sahá opěrka, dost, naOperce}. */
  function oporaTelefonu(p, g) {
    const tel = g.telefon, PS = sk(odeber(tel.S, tel.P), tel.uv), op = g.operka;
    const operka = op && op.body && p.operka.mezera <= 0.5 ? sk(odeber(op.Dz, tel.P), tel.uv) - p.operka.zaobleni : 0;
    const dosahne = tel.L >= PS + 10, naOperce = !dosahne && operka >= tel.L / 2 + 2;   // těžiště telefonu musí ležet před opěrkou
    const mz = mezeraUOka(p, g), drzi = naOperce || mz.zbyva > 0;
    return { PS, operka, dost: dosahne || naOperce, naOperce, oCo: drzi ? 'operka' : dosahne ? 'krouzek' : 'nic' };
  }
  /** Mezera mezi zády telefonu a kroužkem: zadaná a co z ní zbyde, když se telefon zakloní. Bez opěrky se opře až o kroužek (zbyde 0).
      S opěrkou se překlopí přes její horní hranu, jen dokud se spodek nezastaví o lem (vůle kanálu). dosah = jiný dosah opěrky (mm od dna). */
  function mezeraUOka(p, g, dosah) {
    const tel = g.telefon, m = p.hak.mezera, PS = Math.max(1, sk(odeber(tel.S, tel.P), tel.uv)), op = g.operka, mo = p.operka.mezera;
    const a = dosah !== undefined ? dosah : op && op.body ? sk(odeber(op.Dz, tel.P), tel.uv) - p.operka.zaobleni : 0;
    const zbyva = m <= 0 ? 0 : a >= PS ? m - mo : a > 1 ? Math.max(0, m - mo - (mo + tel.v) * (PS - a) / a) : 0;
    return { m, zbyva, zaklon: deg(Math.atan2(m - zbyva, PS)), dosah: a };
  }
  /** Porovnání stojánku pro telefon na výšku a na šířku: [{poloha, L, W, opora, stul}]. */
  function polohy(p) {
    return VYCTY['telefon.poloha'].map(poloha => {
      const q = kopie(p); q.telefon.poloha = poloha;
      const g = odvozene(q);
      return { poloha, L: g.telefon.L, W: g.telefon.W, opora: oporaTelefonu(q, g), stul: fyzika(q, g).stul, lezi: nalezato(q, g, true) };
    });
  }

  /* ---------------- naležato na stole ---------------- */
  /** Držák leží hřbetem ke stolu, telefon má horní hranu v háčku a spodní hranu na stole. Nekolíbá se, jen když telefon na stůl dosáhne –
      pak sestava stojí na patě a na hraně telefonu. Kratší telefon visí, převažuje se přes oblouk kroužku a sjíždí z háčku.
      → {minDelka, lze (minDelka do 400 mm), L, ok, chybi, visi (mm nad stolem), displej (° od stolu), tuk (N u horní hrany, než se zvedne), a, e, n (bod a osy stolu)} */
  function nalezato(p, g, lehce) {
    g = g || odvozene(p);
    const tel = g.telefon, body = [...g.obrys, ...g.kruhy.flatMap(k => k.body), ...(g.ousko ? g.ousko.body : []), ...(g.operka && g.operka.body ? g.operka.body : [])];
    // na čem leží samotný držák: nejdelší hrana konvexního obalu na straně hřbetu
    const s = body.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), pul = pts => {
      const h = [];
      for (const q of pts) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(q); }
      return h;
    };
    const obal = pul(s).slice(0, -1).concat(pul(s.slice().reverse()).slice(0, -1));   // proti směru hodin
    let a = null, e = null, naj = 0;
    for (let i = 0; i < obal.length; i++) {
      const A = obal[i], B = obal[(i + 1) % obal.length], d = odeber(A, B), l = delka(d);   // A = u kroužku, B = u paty
      if (d[1] > 0.6 * l && l > naj) { naj = l; a = B; e = jedn(d); }
    }
    let n = [e[1], -e[0]];
    const klesa = -sk(tel.uv, n), minDelka = klesa > 1e-6 ? sk(odeber(tel.P, a), n) / klesa : Infinity;
    const L = tel.L, E = pridej(tel.P, tel.uv, L), ok = L >= minDelka - 1e-6, r = { minDelka, lze: minDelka <= MEZE['telefon.delka'][1], L, ok, chybi: Math.max(0, minDelka - L), visi: ok ? 0 : sk(odeber(E, a), n) };
    if (lehce === true) return r;
    if (ok) {   // delší telefon držák o kousek natočí kolem paty: tečna z hrany telefonu k patě
      let fi = Infinity, bod = a;
      for (const q of body) { const d = odeber(q, E), x = Math.atan2(sk(d, n), -sk(d, e)); if (x < fi - 1e-12) { fi = x; bod = q; } }
      a = bod; e = jedn(odeber(E, a)); n = [e[1], -e[0]];
    }
    if (lehce === 'osy') return Object.assign(r, { a, e, n });   // bez fyziky: volá ji soustava(), na kterou se fyzika sama ptá
    const fy = fyzika(p, g), Gc = fy.teziste, roh = pridej(tel.F0, tel.uv, 0), yG = sk(odeber(Gc, a), e), yR = sk(odeber(roh, a), e);
    const tiha = 9.81e-3 * (fy.hmotnostDrzaku * fy.kusu + fy.hmotnostTelefonu);   // celá sestava i se všemi držáky
    return Object.assign(r, { a, e, n, displej: deg(Math.asin(Math.max(-1, Math.min(1, -sk(tel.uv, n))))), rozvor: ok ? sk(odeber(E, a), e) : naj, tuk: yR < -0.5 ? tiha * yG / -yR : Infinity });
  }
  /** α nejblíž od (nejdřív směrem nahoru), se kterým telefon délky L naležato dosáhne na stůl; null = nejde.
      Dolů má smysl hledat u velkých α – od asi 35° začne potřebná délka zase růst. */
  function alfaNalezato(p, L, od) {
    const min = a => nalezato(p, geometrie(p, { alfa: a, lehka: true }), true).minDelka;
    for (let a = Math.max(MEZE.uhel[0], Math.ceil((od || 0) * 2) / 2); a <= MEZE.uhel[1]; a += 0.5) if (min(a) <= L) return a;
    for (let a = Math.min(MEZE.uhel[1], Math.floor((od || 0) * 2) / 2); a >= MEZE.uhel[0]; a -= 0.5) if (min(a) <= L) return a;
    return null;
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p) {
    const H = [], g = odvozene(p), f = (x, d = 1) => fmt(x, d), tel = g.telefon, hk = g.hak;
    const add = (uroven, text, pole, oprava, navrhy) => H.push({ uroven, text, pole: pole || [], oprava, navrhy });
    // režim délka
    if (g.rezimDelka && !g.rezimDelka.lze) {
      const rz = g.rezimDelka, nova = p.pata.delka < rz.min ? Math.ceil(rz.min * 2) / 2 : Math.floor(rz.max * 2) / 2;
      add('chyba', `Délka patky ${f(p.pata.delka)} mm nejde – úhel by vyšel mimo 5–45° (délka jde ${f(rz.min)}–${f(rz.max)} mm).`, ['pata.delka'],
        { text: `délka patky ${f(nova)} mm`, pole: 'pata.delka', hodnota: nova });
    }
    // samoprotínání
    if (protinaSe(g.obrys)) add('chyba', 'Obrys patky a háčku se sám protíná – zmenšete zaoblení nebo změňte úhel patky.', ['pata.uhel', 'hak.zaobleniDole', 'pata.zaobleni'],
      { text: 'patka 90°', pole: 'pata.uhel', hodnota: 90 });
    // telefon × tělo
    const prunik = plochaPruniku(g.obrysBezZubu, tel.obdelnik);
    let prunikKruhu = 0;
    for (const k of g.kruhy.concat(g.ousko ? [g.ousko] : [])) for (const q of k.body) {
      const a = sk(odeber(q, tel.P), tel.nv), b = sk(odeber(q, tel.P), tel.uv);
      if (a > 0.05 && a < tel.t && b > 0 && b < tel.L) prunikKruhu++;
    }
    if (prunik > 0.05 || prunikKruhu) {
      const navrhy = [];
      if (!hk.sikme) navrhy.push({ text: 'dno kolmo k telefonu', zmeny: { 'hak.sedlo': 'sikme' } });
      if (p.hak.kout > p.telefon.vule * 0.8) navrhy.push({ text: `kout háčku ${f(Math.floor(p.telefon.vule * 0.8 * 10) / 10)} mm`, zmeny: { 'hak.kout': Math.floor(p.telefon.vule * 0.8 * 10) / 10 } });
      navrhy.push({ text: 'patka 90°', zmeny: { 'pata.uhel': 90 } });
      add('chyba', `Telefon by se zařízl do držáku (průnik ${f(prunik, 2)} mm²) – nevejde se do háčku.`, ['hak.sedlo', 'pata.uhel', 'hak.kout'], navrhy[0], navrhy);
    }
    if (p.hak.kout > p.telefon.vule + 1e-9) add('varovani', `Zaoblení koutu háčku ${f(p.hak.kout, 2)} mm je větší než vůle ${f(p.telefon.vule, 2)} mm – roh telefonu dosedne na zaoblení.`, ['hak.kout', 'telefon.vule'],
      { text: `kout ${f(Math.floor(p.telefon.vule * 0.8 * 10) / 10, 2)} mm`, pole: 'hak.kout', hodnota: Math.floor(p.telefon.vule * 0.8 * 10) / 10 });
    // opora telefonu
    const PS = sk(odeber(tel.S, tel.P), tel.uv);
    if (p.pata.krk > 0 && p.pata.krk < g.krk - 0.05) add('info', `Šířka krku je zvětšená na ${f(g.krk)} mm – nejméně po střed spodního kroužku.`, ['pata.krk']);
    const mz = mezeraUOka(p, g);
    if (tel.oporou === 'krk' && !(mz.zbyva > 0)) add('varovani', 'Telefon se opírá o krk, ne o kroužek – zmenšete šířku krku nebo úhel α.', ['pata.krk', 'uhel'],
      p.pata.krk > 0 ? { text: 'krk automaticky', pole: 'pata.krk', hodnota: 0 } : undefined,
      [{ text: `šířka krku ${f(Math.ceil(g.cx[g.n - 1] * 2) / 2)} mm`, pole: 'pata.krk', hodnota: Math.ceil(g.cx[g.n - 1] * 2) / 2 }].concat(p.pata.krk > 0 ? [{ text: 'krk automaticky', pole: 'pata.krk', hodnota: 0 }] : []));
    if (mz.m > 0 && mz.zbyva < Math.min(0.5, mz.m / 2)) {
      let h = 0;   // nejnižší opěrka, se kterou zbyde aspoň půlka mezery
      for (let x = 4; x <= MEZE['operka.vyska'][1] && !h; x++) if (mezeraUOka(Object.assign({}, p, { operka: Object.assign({}, p.operka, { mezera: 0 }) }), g, x / sk(tel.uv, g.nf) - p.operka.zaobleni).zbyva >= mz.m / 2) h = x;
      const navrhy = h ? [{ text: `opěrka výšky ${f(Math.max(h, p.operka.vyska), 0)} mm`, zmeny: { 'operka.zapnuto': true, 'operka.vyska': Math.max(h, p.operka.vyska), 'operka.mezera': 0 } }] : [];
      add('varovani', `Mezera ${f(mz.m)} mm u kroužku nevydrží – telefon se zakloní o ${f(mz.zaklon)}° a opře se o kroužek. Drží ji až opěrka pod telefonem.`, ['operka.vyska', 'hak.mezera'], undefined, navrhy);
    }
    const opora = oporaTelefonu(p, g), naSirku = p.telefon.poloha === 'sirka';
    if (!opora.dost) {
      const navrhy = [], h = Math.ceil((tel.L / 2 + 3 + p.operka.zaobleni) * sk(tel.uv, g.nf));
      if (h <= MEZE['operka.vyska'][1]) navrhy.push({ text: `opěrka výšky ${f(h, 0)} mm`, zmeny: { 'operka.zapnuto': true, 'operka.vyska': Math.max(h, 2), 'operka.mezera': 0 } });
      const a2 = Math.min(45, Math.ceil(g.alfa + 5));
      navrhy.push({ text: `α ${f(a2, 0)}°`, zmeny: { uhel: a2 } });
      add('chyba', `Telefon (${f(tel.L, 0)} mm) je kratší, než kam sahá opora (${f(PS, 0)} mm od dna + 10 mm).`, [naSirku ? 'telefon.sirka' : 'telefon.delka', 'uhel'], undefined, navrhy);
    } else if (opora.naOperce) add('info', `Telefon (${f(tel.L, 0)} mm) nedosáhne na kroužek – drží ho opěrka, která sahá ${f(opora.operka, 0)} mm od dna.`, ['operka.vyska']);
    // naležato na stole: telefon musí spodní hranou dosáhnout na stůl
    if (p.telefon.naStole) {
      const lz = nalezato(p, g);
      if (!lz.ok) {
        const a2 = alfaNalezato(p, tel.L - 1, g.alfa), navrhy = [];
        if (a2 !== null) navrhy.push({ text: `α ${f(a2)}°`, zmeny: p.pata.rezim === 'delka' ? { 'pata.delka': Math.ceil(geometrie(p, { alfa: a2, lehka: true }).delkaPatky * 10) / 10 } : { uhel: a2 } });
        add('varovani', lz.lze ? `Naležato na stole se držák kolíbá přes kroužek – telefon ${f(tel.L, 0)} mm nedosáhne na stůl, potřeba je aspoň ${f(Math.ceil(lz.minDelka), 0)} mm.` : 'Naležato na stole se držák kolíbá – v tomhle tvaru na stůl nedosáhne žádný telefon.',
          [p.pata.rezim === 'delka' ? 'pata.delka' : 'uhel', 'male.uhelHorni', 'prsty.lem', 'pata.odstup', 'prsty.mustek'], undefined, navrhy);
        H[H.length - 1].klic = 'nalezato';   // dvě znění téhož nálezu – oprava nesmí jen změnit text
      } else if (lz.tuk < 2) add('info', `Naležato na stole se telefon při ťuknutí u horní hrany zvedne (už při ${f(lz.tuk)} N) – pomůže úhel patky 90° nebo menší zaoblení paty.`, ['pata.uhel', 'pata.zaobleni']);
    }
    // výška lemu
    const potreba = tel.t * Math.sin(rad(Math.max(0, hk.sklon))) + 2;
    if (p.hak.vyska < potreba - 1e-9) add('varovani', `Lem háčku ${f(p.hak.vyska)} mm je nízký – telefon by vyklouzl (potřeba aspoň ${f(potreba)} mm).`, ['hak.vyska'],
      { text: `lem ${f(Math.ceil(potreba * 2) / 2)} mm`, pole: 'hak.vyska', hodnota: Math.ceil(potreba * 2) / 2 });
    if (hk.zub) {
      if (hk.zub.zkraceny) add('varovani', `Zobáček se na lem výšky ${f(p.hak.vyska)} mm celý nevejde – je menší, než je zadáno.`, ['hak.vyska', 'hak.zub'],
        { text: `lem ${f(Math.ceil((hk.zub.aCil + 2.5 + p.hak.kout) * 2) / 2 + 1)} mm`, pole: 'hak.vyska', hodnota: Math.min(40, Math.ceil((hk.zub.aCil + 2.5 + p.hak.kout) * 2) / 2 + 1) });
      if (hk.presah < 0.1) add('varovani', 'Zobáček telefon nezachytí – lem končí níž než čelo telefonu.', ['hak.vyska', 'hak.zub', 'hak.sedlo'],
        { text: `lem ${f(Math.min(40, Math.ceil(potreba + 2.5)))} mm`, pole: 'hak.vyska', hodnota: Math.min(40, Math.ceil(potreba + 2.5)) });
      else add('info', `Zobáček přesahuje přes čelo telefonu o ${f(hk.presah)} mm – telefon do háčku zasuňte z boku (kanál je po stranách otevřený), nebo ho zacvakněte (měkký obal).`, ['hak.zub']);
    }
    // opěrka
    if (g.operka) {
      const op = g.operka;
      if (!op.body) add('chyba', `Opěrka je na výšku ${f(op.vyska)} mm moc úzká – nahoře by nezbyl žádný materiál.`, ['operka.sirka', 'operka.vyska'],
        { text: 'opěrka až ke krku', pole: 'operka.sirka', hodnota: 0 }, [{ text: 'opěrka až ke krku', zmeny: { 'operka.sirka': 0 } },
          { text: `výška opěrky ${f(Math.max(2, Math.floor(op.vyska / 2)))} mm`, zmeny: { 'operka.vyska': Math.max(2, Math.floor(op.vyska / 2)) } }]);
      else if (op.hornaSirka < 2) add('varovani', `Opěrka je nahoře jen ${f(op.hornaSirka)} mm široká – snadno se ulomí.`, ['operka.sirka', 'operka.vyska'],
        { text: 'opěrka až ke krku', pole: 'operka.sirka', hodnota: 0 });
      if (!op.auto && op.mezeraKeKrku > 0.05 && op.mezeraKeKrku < 3) add('varovani', `Mezi opěrkou a krkem zbyde štěrbina ${f(op.mezeraKeKrku)} mm – špatně se tiskne i čistí.`, ['operka.sirka'],
        { text: 'opěrka až ke krku', pole: 'operka.sirka', hodnota: 0 });
      if (op.zaHrbetem) add('info', 'Opěrka sahá až k hřbetu – je zkrácená.', ['operka.sirka']);
    }
    // stěny
    const steny = [['Lem kroužku', p.prsty.lem, 'prsty.lem'], ['Lem háčku', p.hak.tloustka, 'hak.tloustka'], ['Patka', p.pata.vyska, 'pata.vyska']];
    if (g.n > 1) steny.push(['Můstek mezi kroužky', p.prsty.mustek, 'prsty.mustek']);
    for (const [co, x, pole] of steny) {
      if (x < 1.2) add('chyba', `${co} ${f(x)} mm je moc tenký – praskne.`, [pole], { text: `2 mm – ${co.toLowerCase()}`, pole, hodnota: 2 });
      else if (x < 2) add('varovani', `${co} ${f(x)} mm je tenký – doporučeno aspoň 2 mm.`, [pole], { text: `2 mm – ${co.toLowerCase()}`, pole, hodnota: 2 });
    }
    if (p.hrbet.tvar === 'obly' && g.n > 1) {
      for (let i = 0; i < g.n - 1; i++) {
        const d = delka(odeber(g.kruhy[i].c, g.kruhy[i + 1].c)), mez = g.R[i] + g.R[i + 1] + 2 * p.prsty.pas - 0.3;
        if (d >= mez) { add('chyba', `Kroužky ${i + 1} a ${i + 2} se při oblém hřbetu nedotýkají – díl by se rozpadl.`, ['hrbet.tvar', 'prsty.pas', 'prsty.mustek'], { text: 'rovný hřbet', pole: 'hrbet.tvar', hodnota: 'rovny' }); break; }
      }
    }
    // malé otvory
    for (const o of g.vynechane) {
      const kde = o.druh === 'mezi' ? `mezi kroužky ${o.i + 1} a ${o.i + 2}` : o.druh === 'pata' ? 'v patě'
        : o.druh === 'patka' ? (o.vse ? 'na patce' : `na patce č. ${o.i}`) : 'u volného konce';
      const navrhy = [];
      if (o.druh === 'mezi' && p.hrbet.tvar === 'obly') navrhy.push({ text: 'rovný hřbet', zmeny: { 'hrbet.tvar': 'rovny' } });
      const pole = o.druh === 'mezi' ? 'male.meziD' : o.druh === 'pata' ? 'male.pataD' : o.druh === 'patka' ? 'male.patkaD' : 'male.horniD';
      if (o.druh === 'patka') {
        const d0 = p.male.patkaD || p.male.prumer, hv = Math.ceil((d0 + 2 * p.male.stena) * 2) / 2 + 0.5;
        if (o.vse && hv > p.pata.vyska) navrhy.push({ text: `výška patky ${f(hv)} mm`, zmeny: { 'pata.vyska': Math.min(25, hv) } });
        if (!o.vse && o.pocet > 1) navrhy.push({ text: `počet otvorů na patce ${o.pocet - 1}`, zmeny: { 'male.patkaPocet': o.pocet - 1 } });
      }
      const d0 = (p.male[o.druh + 'D'] || p.male.prumer), dn = Math.max(2, Math.floor((d0 + 2 * o.rezerva) * 2) / 2);
      if (dn < d0 - 0.01) navrhy.push({ text: `otvor Ø ${f(dn)} mm`, zmeny: { [pole]: dn } });
      if (o.druh === 'mezi') navrhy.push({ text: `můstek mezi kroužky ${f(Math.ceil(p.prsty.mustek - 2 * o.rezerva + 1))} mm`, zmeny: { 'prsty.mustek': Math.min(25, Math.ceil(p.prsty.mustek - 2 * o.rezerva + 1)) } });
      if (o.druh === 'pata') navrhy.push({ text: `odstup kroužku ${f(Math.ceil(p.pata.odstup - o.rezerva + 1))} mm`, zmeny: { 'pata.odstup': Math.min(40, Math.ceil(p.pata.odstup - o.rezerva + 1)) } });
      navrhy.push({ text: 'bez tohoto otvoru', zmeny: { [`male.${o.druh}`]: false } });
      add('varovani', `Malý otvor ${kde} se nevejde (chybí ${f(-o.rezerva, 1)} mm) – vynechá se.`, [`male.${o.druh}`, pole, 'male.stena', 'male.mustek'], navrhy[0], navrhy);
    }
    if (g.ouskoZaHrbetem) add('varovani', 'Ouško horního otvoru vystupuje za rovný hřbet.', ['male.uhelHorni'], { text: 'otvor 15° od osy', pole: 'male.uhelHorni', hodnota: 15 });
    for (const o of g.vlastni || []) {
      if (o.z < -p.male.stena + 0.4) add('chyba', `Vlastní otvor (${f(o.x)}; ${f(o.y)}) protrhne obrys nebo jiný otvor.`, ['male.vlastni']);
      else if (o.z < -1e-6) add('varovani', `Vlastní otvor (${f(o.x)}; ${f(o.y)}) má tenkou stěnu (chybí ${f(-o.z, 1)} mm).`, ['male.vlastni']);
    }
    if (g.chybneVlastni && g.chybneVlastni.length) add('info', `Vlastní otvory: nesrozumitelné „${g.chybneVlastni.join(' / ')}“ – zápis je x; y; Ø oddělené lomítkem.`, ['male.vlastni']);
    // zaoblení
    const zh = g.hranyInfo;
    if (zh.omezeno) add('info', zh.deska && zh.r < p.hrany.r ? `Zaoblení hran ${f(p.hrany.r)} mm je omezeno na ${f(zh.r, 2)} mm kvůli tloušťce desky.` : `Zaoblení hran ${f(p.hrany.r)} mm je omezeno na ${f(zh.r, 2)} mm – ${zh.coStena} má jen ${f(zh.stena)} mm.`, ['hrany.r']);
    for (const z of g.zaobleni) if (z.chteno > 0.05 && z.je < z.chteno - 0.05 && ['O', 'Eb'].includes(z.co)) {
      const pole = z.co === 'O' ? 'pata.zaobleni' : 'hak.zaobleniDole';
      add('info', z.co === 'O' ? `Zaoblení paty ${f(z.chteno)} mm se nevejde – je ${f(z.je)} mm.` : `Zaoblení konce patky ${f(z.chteno)} mm se nevejde – je ${f(z.je)} mm.`, [pole]);
    }
    // nápis
    const nap = rozvrhNapisu(p, g);
    if (nap && nap.nevejde) add('varovani', `Nápis „${nap.text}“ se ${p.napis.kde === 'krk' ? 'na krk' : 'na patku'} nevejde (místo ${f(nap.misto.W)} × ${f(nap.misto.H)} mm).`, ['napis.text', 'napis.kde'],
      { text: p.napis.kde === 'krk' ? 'nápis na patce' : 'nápis na krku', pole: 'napis.kde', hodnota: p.napis.kde === 'krk' ? 'patka' : 'krk' });
    if (nap && nap.nep) add('info', `Znaky ${nap.nep} písmo nemá – vynechají se (velká písmena bez diakritiky, číslice, , . : -).`, ['napis.text']);
    if (nap && p.napis.hloubka > p.deska.tloustka / 3) add('varovani', `Hloubka nápisu ${f(p.napis.hloubka)} mm je víc než třetina desky.`, ['napis.hloubka'], { text: 'hloubka 0,6 mm', pole: 'napis.hloubka', hodnota: 0.6 });
    if (p.napis.delka) {
      if (!nalezato(p, g, true).lze) add('info', 'Nejmenší délku telefonu nejde vyrýt – v tomhle tvaru naležato na stůl nedosáhne žádný telefon.', ['napis.delka']);
      else if (textNapisu(p, g).zkraceny) add('info', 'Text nápisu je zkrácený na 12 znaků, aby se za něj vešla nejmenší délka telefonu.', ['napis.text']);
    }
    // soustava spojená špejlemi
    const so = soustava(p, g);
    if (so) {
      if (!so.otvory.length) add('chyba', 'Soustava nemá otvory na špejle – zapněte otvory na patce.', ['male.patka', 'soustava.spoje'],
        { text: 'otvory na patce', pole: 'male.patka', hodnota: true });
      const dmin = Math.min(...so.otvory.map(o => 2 * o.r)), dmax = Math.max(...so.otvory.map(o => 2 * o.r));
      const dd = Math.ceil((p.soustava.spejle + 0.4) * 10) / 10;
      const sjednot = { 'male.patkaD': dd, 'male.pataD': dd };
      if (p.soustava.spoje === 'vse') Object.assign(sjednot, { 'male.horniD': dd, 'male.meziD': dd });
      if (so.otvory.length && dmin < p.soustava.spejle + 0.15) add('chyba', `Špejle Ø ${f(p.soustava.spejle)} mm neprojde otvorem Ø ${f(dmin)} mm.`, ['soustava.spejle', 'male.patkaD', 'male.pataD'],
        { text: `otvory Ø ${f(dd)} mm`, zmeny: sjednot }, [{ text: `otvory Ø ${f(dd)} mm`, zmeny: sjednot }]);
      else if (so.otvory.length && dmax > p.soustava.spejle + 1.2) add('varovani', `Otvory Ø ${f(dmax)} mm jsou na špejli Ø ${f(p.soustava.spejle)} mm volné – soustava se bude viklat.`, ['soustava.spejle', 'male.patkaD', 'male.pataD'],
        { text: `otvory Ø ${f(dd)} mm`, zmeny: sjednot }, [{ text: `otvory Ø ${f(dd)} mm`, zmeny: sjednot }]);
      if (tel.W < so.rozpeti + 10) {
        const roz = Math.max(10, Math.floor((tel.W - 10 - p.deska.tloustka) / (p.soustava.kusu - 1)));
        add('chyba', `Zařízení široké ${f(tel.W, 0)} mm nepřesahuje krajní držáky (rozpětí ${f(so.rozpeti, 0)} mm).`, ['soustava.rozestup', naSirku ? 'telefon.delka' : 'telefon.sirka'],
          { text: `rozestup ${f(roz, 0)} mm`, pole: 'soustava.rozestup', hodnota: roz });
      }
      if (p.soustava.rozestup < Math.max(p.deska.tloustka, p.pata.sirka || 0) + 2) add('chyba', `Rozestup ${f(p.soustava.rozestup)} mm je menší než tloušťka držáku – držáky by se překrývaly.`, ['soustava.rozestup'],
        { text: `rozestup ${f(Math.ceil(Math.max(p.deska.tloustka, p.pata.sirka || 0) + 10), 0)} mm`, pole: 'soustava.rozestup', hodnota: Math.ceil(Math.max(p.deska.tloustka, p.pata.sirka || 0) + 10) });
      if (p.tisk.kusu < p.soustava.kusu) add('info', `Počet držáků v soustavě je ${p.soustava.kusu}, tisknete ale jen ${p.tisk.kusu} ks – upravte počet kusů v Tisku.`, ['tisk.kusu']);
      if (so.pojistky) {
        const pj = so.pojistky, mist = p.soustava.rozestup - so.W, roz = Math.ceil(so.W + 2 * pj.h + 2);
        if (mist < 2 * pj.h + 1) add('varovani', `Mezi držáky je ${f(mist)} mm – dva pojistné kroužky po ${f(pj.h)} mm se tam nevejdou.`, ['soustava.rozestup'], { text: `rozestup ${f(roz, 0)} mm`, pole: 'soustava.rozestup', hodnota: roz });
        if (pj.koliduje.length) add('varovani', `Pojistný kroužek Ø ${f(2 * pj.R)} mm se nevejde kolem otvorů na špejle: ${pj.koliduje.length} – zavadil by o telefon, stůl nebo vedlejší kroužek.`, ['male.stena', 'pata.vyska', 'male.patkaPocet', 'soustava.spejle'],
          undefined, [{ text: 'bez pojistných kroužků', zmeny: { 'soustava.pojistky': false } }]);
      }
      if (so.otvory.length === 1) add('varovani', 'Soustavu drží jediná špejle – držáky se na ní budou otáčet.', ['male.patka', 'male.patkaPocet', 'male.pata']);
    }
    // tiskárna
    const roz = Math.max(g.rozmer[0], g.rozmer[1]);
    if (roz > p.tisk.podlozka) add('chyba', `Díl (${f(g.rozmer[0], 0)} × ${f(g.rozmer[1], 0)} mm) se nevejde na podložku ${f(p.tisk.podlozka, 0)} mm.`, ['tisk.podlozka']);
    // fyzika
    const fy = fyzika(p, g);
    if (!fy.stul.stoji) add('info', 'Jako stojánek na stole se telefon převrhne – těžiště je mimo patku (v ruce to nevadí). Prodlužte patku nebo zmenšete úhel.', ['uhel', 'pata.krk']);
    if (naSirku && p.soustava.kusu < 2) add('info', `Telefon na šířku (${f(tel.W, 0)} mm) na jednom držáku se na stole převáží do strany už při náklonu ${f(fy.stul.bok)}° – stabilní je soustava 2 držáků nebo rozšířená patka.`, ['soustava.kusu', 'pata.sirka']);
    if (p.odlehceni.zapnuto && !g.odlehceni.length) add('info', g.odlehceniSila ? 'Odlehčení: každý otvor by díl příliš oslabil – zůstává plný.' : 'Odlehčení: nikam se nevejde otvor, který by ušetřil víc, než kolik přidají stěny kolem něj – díl zůstává plný.', ['odlehceni.stena', 'odlehceni.max']);
    if (fy.nejslabsi && fy.nejslabsi.kRaz < 1) add('varovani', `${fy.nejslabsi.nazev}: při rázu (2× tíha) vychází bezpečnost ${f(fy.nejslabsi.kRaz)} – zesilte.`, ['deska.tloustka'], { text: `deska ${f(Math.min(20, p.deska.tloustka + 2))} mm`, pole: 'deska.tloustka', hodnota: Math.min(20, p.deska.tloustka + 2) });
    if (p.tisk.material === 'tpu') add('info', `Z TPU je držák pružný – lem háčku se prohne o ${f(fy.pruhybLemu, 1)} mm. Na držák je lepší PETG nebo PLA.`, ['tisk.material']);
    if (p.pata.sirka > 0 && p.pata.sirka < p.deska.tloustka + 0.5) add('info', `Rozšíření patky ${f(p.pata.sirka)} mm není víc než deska ${f(p.deska.tloustka)} mm – nic se nerozšíří.`, ['pata.sirka']);
    return H;
  }

  /* ---------------- kalibrace ---------------- */
  const zaokr = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
  function rada(od, doo, krok) {
    const a = Math.min(od, doo), b = Math.max(od, doo), out = [];
    for (let x = a; x <= b + 1e-9 && out.length < 30; x += krok) out.push(zaokr(x));
    return out;
  }
  function kalibrace(p) {
    const k = p.kalibrace, r = [
      { id: 'prsty', nazev: 'Sada kroužků na prsty', hodnoty: rada(k.odD, k.doD, k.krokD), jednotka: 'mm průměr', pole: 'prsty.prumer',
        navod: 'Navlékněte kroužky na prst (přes druhý článek) a vyberte ten, který jde lehce nasadit a nepadá – číslo na kroužku je jeho průměr.' },
      { id: 'telefon', nazev: 'Měrka tloušťky telefonu', hodnoty: rada(k.odT, k.doT, k.krokT), jednotka: 'mm tloušťka', pole: 'telefon.tloustka',
        navod: `Zasuňte spodní hranu telefonu (s obalem) do háčků a vyberte nejužší, do kterého jde bez tlačení. Kanál má vůli ${fmt(p.telefon.vule, 2)} mm navíc – Použít nastaví tloušťku telefonu.` },
    ];
    // kroužky rozliší výška (číslo by se na ně nevešlo)
    if (p.soustava.kusu > 1 && p.soustava.pojistky) r.push({ id: 'spejle', nazev: 'Pojistné kroužky na špejli', hodnoty: [0, 0.15, 0.3, 0.45], jednotka: 'mm sevření', pole: 'soustava.sevreni',
      navod: `Nasaďte kroužky na špejli Ø ${fmt(p.soustava.spejle, 1)} mm a vyberte ten, který drží a jde ještě sundat. Nejnižší (4 mm) je č. 1, každý další je o 1 mm vyšší.` });
    return r;
  }

  /* ---------------- kusovník, odhady, popis ---------------- */
  function kusovnik(p, model) {
    const r = [], pj = model && model.pojistka;
    if (model) for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks: p.tisk.kusu, d, pozn: d.pozn || '' });
    if (pj) r.push({ druh: 'tisk', nazev: pj.nazev, ks: pj.ks, d: pj, pozn: pj.pozn });
    if (model && model.kalibrace) for (const d of model.kalibrace) r.push({ druh: 'kal', nazev: d.nazev, ks: 1, d, pozn: d.pozn || '' });
    const so = soustava(p, model ? model.o : odvozene(p));
    if (so && so.otvory.length) r.push({ druh: 'nakup', nazev: 'Dřevěné špejle (na grilování)', ks: so.otvory.length,
      rozmer: `Ø ${fmt(p.soustava.spejle, 1)} × ${fmt(so.delkaSpejle, 0)}`, pozn: `zkrátit na ${fmt(so.delkaSpejle, 0)} mm, přesah 8 mm na každé straně` });
    return r;
  }
  /** Soustava víc držáků na společných špejlích (kusu > 1): otvory, kterými špejle vedou, rozpětí, délka špejle. */
  function soustava(p, g) {
    const k = p.soustava.kusu;
    if (k < 2) return null;
    const druhy = p.soustava.spoje === 'vse' ? null : ['patka', 'pata'];
    const otvory = (g.male || []).filter(o => !druhy || druhy.includes(o.druh));
    const W = Math.max(p.deska.tloustka, p.pata.sirka > p.deska.tloustka + 0.5 ? p.pata.sirka : 0);
    const rozpeti = (k - 1) * p.soustava.rozestup + W;
    return { kusu: k, otvory, rozpeti, W, delkaSpejle: rozpeti + 16, pojistky: p.soustava.pojistky && otvory.length ? pojistky(p, g, otvory) : null };
  }
  /** Šířka rozříznutí: po sevření se konce nesmějí dotknout. */
  const sterbina = sevreni => Math.max(0.8, sevreni * Math.PI + 0.4);
  /** Rozříznuté pojistné kroužky na špejle, z obou stran každého držáku: {ks, r, R, h, vUlozeni [{o, z0 (od líce držáku)}], koliduje [otvory]}. */
  function pojistky(p, g, otvory) {
    const r = (p.soustava.spejle - p.soustava.sevreni) / 2, R = Math.max(p.soustava.spejle / 2 + 1.8, ...otvory.map(o => o.r + g.rHran + 0.6)), h = 5, tel = g.telefon.obdelnik;
    // kroužek je širší než otvor i s jeho zaoblenou hranou a leží na líci držáku: nesmí pod spodek patky, při použití naležato ani za hřbet (stůl), do telefonu ani do vedlejšího kroužku
    const lz = p.telefon.naStole ? nalezato(p, g, 'osy') : null;
    const koliduje = otvory.filter((o, i) => sk(o.c, g.nf) < R || (lz && sk(odeber(o.c, lz.a), lz.n) < R) || uvnitr(o.c, tel) || vzdObrys(o.c, tel) < R
      || otvory.some((q, j) => j !== i && delka(odeber(q.c, o.c)) < 2 * R + 0.2));
    return { ks: 2 * p.soustava.kusu * otvory.length, r, R, h, sterbina: sterbina(p.soustava.sevreni), koliduje };
  }
  /** Odlehčení: počet, průměry a úspora na jeden držák (g). */
  function odlehceni(p, g) {
    const o = g.odlehceni || [], d = o.map(x => 2 * x.r).sort((a, b) => a - b);
    return { pocet: o.length, od: d[0] || 0, do: d[d.length - 1] || 0, uspora: o.reduce((s, x) => s + usporaOtvoru(p, x.r), 0) / 1000 * MATERIALY[p.tisk.material].hustota, sila: g.odlehceniSila };
  }

  /* ---------------- tažení v nákresu ---------------- */
  /** Doplňkové úchyty. misto(p, g) → {q: bod, e: směr, kterým se táhne} | null; primo(p, g, X) → hodnota pole z bodu X,
      jinak se hodnota hledá půlením intervalu (bod se se změnou pole posouvá ve směru e). Stačí lehká geometrie. */
  const smerUhlu = st => [Math.cos(rad(st)), Math.sin(rad(st))];
  const osaPaty = g => { const osa = jedn(pridej([0, 1], g.df)), x = Math.acos(Math.max(-1, Math.min(1, g.df[1]))); return { osa, k: 1 / Math.sin(x / 2) - 1 }; };
  const DALSI_UCHYTY = [
    { id: 'prumer', pole: 'prsty.prumer', nazev: 'Průměr otvoru', krok: 0.5, cti: p => prumery(p)[p.prsty.pocet - 1],
      nastav: (q, v) => {
        if (!String(q.prsty.prumery || '').trim()) { q.prsty.prumer = v; return; }
        const D = prumery(q); D[D.length - 1] = v; q.prsty.prumery = D.map(x => fmt(x, 2)).join('; ');   // průměry zadané zvlášť: mění se spodní kroužek
      },
      misto: (p, g) => { const e = smerUhlu(40), k = g.kruhy[g.n - 1]; return { q: pridej(k.c, e, g.D[g.n - 1] / 2), e }; } },
    { id: 'lemPrstu', pole: 'prsty.lem', nazev: 'Lem kroužku', krok: 0.5, misto: (p, g) => { const e = smerUhlu(-8), k = g.kruhy[g.n - 1]; return { q: pridej(k.c, e, k.r), e }; } },
    { id: 'mustek', pole: 'prsty.mustek', nazev: 'Můstek mezi kroužky', krok: 0.5, misto: (p, g) => (g.n < 2 ? null : { q: pridej(g.kruhy[g.n - 2].c, [0, -1], g.D[g.n - 2] / 2), e: [0, 1] }) },
    { id: 'odstup', pole: 'pata.odstup', nazev: 'Odstup kroužku od patky', krok: 0.5, misto: (p, g) => ({ q: pridej(g.kruhy[g.n - 1].c, smerUhlu(-120), g.D[g.n - 1] / 2), e: [0, 1] }) },
    { id: 'patkaV', pole: 'pata.vyska', nazev: 'Výška patky', krok: 0.5, primo: (p, g, X) => sk(X, g.nf),
      misto: (p, g) => ({ q: pridej(pridej([0, 0], g.df, 0.55 * sk(g.K, g.df) + 0.45 * sk(g.telefon.P, g.df)), g.nf, p.pata.vyska), e: g.nf }) },
    { id: 'krk', pole: 'pata.krk', nazev: 'Šířka krku', krok: 0.5, cti: (p, g) => g.krk, auto: p => !(p.pata.krk > 0), primo: (p, g, X) => sk(odeber(X, pridej([0, 0], g.nf, p.pata.vyska)), g.df) * Math.sin(rad(p.pata.uhel)),
      misto: (p, g) => ({ q: g.K, e: g.df }) },
    { id: 'gama', pole: 'pata.uhel', nazev: 'Úhel patky γ', jedn: '°', krok: 1, jemny: 0.5, primo: (p, g, X) => deg(Math.atan2(Math.max(1, X[0]), X[1])),
      misto: (p, g) => ({ q: pridej([0, 0], g.df, 0.72 * g.delkaPatky), e: [-g.nf[0], -g.nf[1]] }) },
    { id: 'zaobPaty', pole: 'pata.zaobleni', nazev: 'Zaoblení paty', krok: 1, primo: (p, g, X) => { const o = osaPaty(g); return sk(X, o.osa) / o.k; },
      misto: (p, g) => { const o = osaPaty(g), z = g.zaobleni.find(x => x.co === 'O'); return { q: pridej([0, 0], o.osa, z.je * o.k), e: o.osa }; } },
    { id: 'lemT', pole: 'hak.tloustka', nazev: 'Tloušťka lemu', krok: 0.5, primo: (p, g, X) => sk(odeber(X, g.hak.Q1), g.hak.kolmo),
      misto: (p, g) => ({ q: pridej(pridej(g.hak.Q1, g.hak.ld, g.hak.Llem * 0.4), g.hak.kolmo, p.hak.tloustka), e: g.hak.kolmo }) },
    { id: 'telT', pole: 'telefon.tloustka', nazev: 'Tloušťka telefonu', krok: 0.5, primo: (p, g, X) => sk(odeber(X, g.telefon.P), g.telefon.nv),
      misto: (p, g) => ({ q: pridej(pridej(g.telefon.P, g.telefon.nv, p.telefon.tloustka), g.telefon.uv, Math.min(g.telefon.L * 0.6, g.hak.Llem + 22)), e: g.telefon.nv }) },
    { id: 'ocko', pole: 'male.uhelHorni', nazev: 'Poloha horního otvoru', jedn: '°', krok: 5, jemny: 1, primo: (p, g, X) => { const d = odeber(X, g.kruhy[0].c); return deg(Math.atan2(-d[0], d[1])); },
      misto: (p, g) => (g.ousko ? { q: g.ousko.c, e: jedn([-(g.ousko.c[1] - g.kruhy[0].c[1]), g.ousko.c[0] - g.kruhy[0].c[0]]) } : null) },
  ];
  /** Body, za které jde v bočním pohledu táhnout: [{id, q, hodnota, jedn, nazev, dalsi (doplňkový bod), e}]. */
  function uchyty(p, g) {
    const tel = g.telefon, hk = g.hak, df = g.df, nf = g.nf, u = [];
    // telefon se otáčí kolem opory (kroužku) – úchyt musí být dost nad ní, jinak by tažení nemělo páku
    const PS = sk(odeber(tel.S, tel.P), tel.uv);
    u.push({ id: 'uhel', q: pridej(tel.P, tel.uv, Math.max(20, Math.min(PS + 55, tel.L))), hodnota: g.alfa, jedn: '°', nazev: 'Úhel α', krok: 0.5 });
    u.push({ id: 'mezera', q: pridej(tel.P, tel.uv, Math.max(12, Math.min(PS, tel.L - 6))), hodnota: p.hak.mezera, jedn: 'mm', nazev: 'Mezera u kroužku', krok: 0.5 });
    u.push({ id: 'delka', q: pridej(pridej([0, 0], df, g.delkaPatky), nf, Math.min(p.pata.vyska / 2, 4)), hodnota: g.delkaPatky, jedn: 'mm', nazev: 'Délka patky', krok: 0.5 });
    u.push({ id: 'lem', q: pridej(hk.Q1, hk.ld, hk.Llem), hodnota: p.hak.vyska, jedn: 'mm', nazev: 'Výška lemu', krok: 0.5 });
    if (g.operka && g.operka.body) {
      const op = g.operka;
      u.push({ id: 'operkaV', q: pridej(op.Cz, odeber(op.Dz, op.Cz), 0.6), hodnota: p.operka.vyska, jedn: 'mm', nazev: 'Výška opěrky', krok: 0.5 });
      u.push({ id: 'operkaS', q: pridej(pridej([0, 0], df, op.sB), nf, p.pata.vyska + p.operka.vyska / 2), hodnota: op.sirka, jedn: 'mm', nazev: 'Šířka opěrky', krok: 0.5, auto: op.auto });
    }
    for (const d of DALSI_UCHYTY) {
      const m = d.misto(p, g);
      if (m) u.push({ id: d.id, q: m.q, e: m.e, hodnota: d.cti ? d.cti(p, g) : G.vezmi(p, d.pole), jedn: d.jedn || 'mm', nazev: d.nazev, krok: d.krok, auto: !!(d.auto && d.auto(p)), dalsi: true });
    }
    return u;
  }
  /** Hodnota doplňkového úchytu do projektu q (v mezích pole). */
  function nastavDalsi(q, d, v) {
    const [mn, mx] = MEZE[d.pole], w = Math.max(mn, Math.min(mx, Math.round(v * 100) / 100));
    if (d.nastav) d.nastav(q, w); else G.poloz(q, d.pole, w);
  }
  /** Projekt po přetažení úchytu id do bodu X (souřadnice profilu); jemne = krok 0,1. V režimu „délka“ se místo α mění délka patky. */
  function pretahni(p, id, X, jemne) {
    const q = kopie(p), g = odvozene(p), z = (x, k) => Math.round(Math.round(x / k) * k * 100) / 100, k = jemne ? 0.1 : 0.5;
    const mez = (x, c) => Math.max(MEZE[c][0], Math.min(MEZE[c][1], x));
    const uhelNeboDelka = alfa => {
      if (p.pata.rezim === 'delka') q.pata.delka = mez(z(geometrie(p, { alfa, lehka: true }).delkaPatky, k), 'pata.delka');
      else q.uhel = mez(z(alfa, k), 'uhel');
    };
    const dalsi = DALSI_UCHYTY.find(x => x.id === id);
    if (dalsi) {
      const d = dalsi, kd = jemne ? (d.jemny || 0.1) : d.krok >= 1 ? d.krok : 0.5;
      let v;
      if (d.primo) v = d.primo(p, g, X);
      else {
        const m0 = d.misto(p, g);
        if (!m0) return p;
        const cil = sk(m0.e, X), kde = x => { const r = kopie(p); nastavDalsi(r, d, x); return sk(m0.e, d.misto(r, geometrie(r, { alfa: g.alfa, lehka: true })).q); };
        let [lo, hi] = MEZE[d.pole];
        if (kde(lo) >= cil) hi = lo; else if (kde(hi) <= cil) lo = hi;
        else for (let i = 0; i < 12; i++) { const s = (lo + hi) / 2; if (kde(s) < cil) lo = s; else hi = s; }
        v = (lo + hi) / 2;
      }
      nastavDalsi(q, d, d.id === 'krk' ? Math.max(1, z(v, kd)) : z(v, kd));
    } else if (id === 'uhel') {
      // přímka zad telefonu se dál dotýká kroužku a má procházet bodem X
      const f = a => { const t = geometrie(p, { alfa: a, lehka: true }).telefon; return sk(t.nv, X) - t.s; };
      let [lo, hi] = MEZE.uhel;
      if (f(lo) >= 0) hi = lo; else if (f(hi) <= 0) lo = hi;
      else for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; }
      uhelNeboDelka((lo + hi) / 2);
    } else if (id === 'delka') {
      const L = z(sk(X, g.df), k);
      if (p.pata.rezim === 'delka') {
        const m = g.rezimDelka;
        q.pata.delka = mez(Math.max(Math.ceil(m.min * 10) / 10, Math.min(Math.floor(m.max * 10) / 10, L)), 'pata.delka');
      } else { const c = kopie(p); c.pata.delka = L; q.uhel = mez(z(alfaProDelku(c).alfa, 0.1), 'uhel'); }
    } else if (id === 'mezera') q.hak.mezera = mez(z(sk(X, g.telefon.nv) - (g.telefon.s - p.hak.mezera), k), 'hak.mezera');
    else if (id === 'lem') q.hak.vyska = mez(z(sk(odeber(X, g.hak.Q1), g.hak.ld), k), 'hak.vyska');
    else if (id === 'operkaV') q.operka.vyska = mez(z(sk(X, g.nf) - p.pata.vyska, k), 'operka.vyska');
    else if (id === 'operkaS' && g.operka) {
      const s = sk(X, g.df);
      q.operka.sirka = s <= sk(g.K, g.df) + 1 ? 0 : mez(Math.max(4, z(g.operka.sF - s, k)), 'operka.sirka');   // u krku = „až ke krku“
    }
    return normalizuj(q).p;
  }
  /** Krok šipkou: úchyt o ±krok jeho hodnoty. */
  function krokni(p, id, smer, jemne) {
    const g = odvozene(p), u = uchyty(p, g).find(x => x.id === id), d = smer * (jemne ? 0.1 : u && u.krok || 0.5), q = kopie(p);
    if (!u) return p;
    const zz = x => Math.round(x * 100) / 100, dalsi = DALSI_UCHYTY.find(x => x.id === id);
    if (dalsi) nastavDalsi(q, dalsi, u.hodnota + smer * (jemne ? dalsi.jemny || 0.1 : dalsi.krok));
    else if (id === 'uhel' && p.pata.rezim !== 'delka') q.uhel = zz(p.uhel + d);
    else if (id === 'uhel' || id === 'delka') {
      if (p.pata.rezim === 'delka') q.pata.delka = zz(Math.max(g.rezimDelka.min, Math.min(g.rezimDelka.max, p.pata.delka + d)));
      else q.uhel = zz(p.uhel + smer * (jemne ? 0.1 : 0.5));
    } else if (id === 'mezera') q.hak.mezera = zz(p.hak.mezera + d);
    else if (id === 'lem') q.hak.vyska = zz(p.hak.vyska + d);
    else if (id === 'operkaV') q.operka.vyska = zz(p.operka.vyska + d);
    else if (id === 'operkaS') q.operka.sirka = zz(Math.max(4, g.operka.sirka + d));
    return normalizuj(q).p;
  }
  function odhadSlicer(dily, p) {
    const mat = MATERIALY[p.tisk.material], ks = p.tisk.kusu, vypln = p.tisk.vypln / 100, steny = p.tisk.steny, stopa = 0.45;
    let V = 0;
    for (const d of dily) { const s = Math.min(d.objem, (d.plocha || 0) * steny * stopa); V += s + (d.objem - s) * vypln; }
    V *= ks;
    return Object.assign(G.odhadTisku(V, mat.hustota, { dilu: dily.length * ks }), { V });
  }
  function popis(p) {
    const g = odvozene(p);
    return `${p.prsty.pocet} × Ø ${prumery(p).map(d => fmt(d, 1)).join('/')} · α ${fmt(g.alfa, 1)}° · telefon ${fmt(p.telefon.tloustka, 1)} mm`;
  }

  const TYP = 'drzak_na_prsty';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Držák telefonu na prsty');

  const API = {
    AKTUALIZACE, MATERIALY, BARVY, TLOUSTKY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, prumery, vlastniOtvory, geometrie, alfaProDelku, odvozene, zaobleniHran,
    cisty, tahPisma, rozvrhNapisu, plochaProfilu, pevnost, modulPrurezu, fyzika, oporaTelefonu, mezeraUOka, nalezato, alfaNalezato, polohy, rozmerTelefonu, usporaOtvoru, odlehceni, sterbina, uchyty, pretahni, krokni, kontroly, kalibrace, kusovnik, soustava, odhadSlicer, popis,
    ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, rad, deg,
    nastroje2D: { kruh, plocha, uvnitr, vzdObrys, vzdUsecka, orizni, plochaPruniku, zaobli, tecny, protinaSe, sk, pridej, odeber, delka, jedn },
  };
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.DRZP_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.DRZP = API;
})();
