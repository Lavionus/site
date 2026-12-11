/* ============================================================
   Hadí komando (dříve Křečci v palbě) – jádro hry (bez DOM, běží i v node).

   Terén = maska Uint8Array (1 = pevná zem), souřadnice v px světa,
   osa y dolů. Křeček má „nohy“ v bodě (x, y) a tělo nad nimi
   (obdélník ±TELO_W × TELO_H). Simulace běží s pevným krokem DT.

   Vstup se předává přes st.vstup (UI nebo AI ho nastavuje před
   každým krokem); hrany (skok, klik…) jádro po zpracování smaže.
   Co má UI nakreslit (výřezy terénu, částice, texty), jádro hlásí
   v poli st.udalosti – UI si je každý snímek vybere.
   ============================================================ */
(function (global) {
  'use strict';

  const DT = 1 / 60;
  const G = 520;              // gravitace px/s²
  const TELO_W = 6, TELO_H = 26;
  // had: nohy (spodek) v (x, y), střed těla STRED_Y nad nimi, ruce se zbraní HLAVEN_Y,
  // zásahová silueta sahá do VYSKA_ZASAHU (hlava je horní část)
  const STRED_Y = 14, HLAVEN_Y = 18, VYSKA_ZASAHU = 36, SIRKA_ZASAHU = 10;
  const CHUZE = 48;           // px/s
  const PAD_BEZ_ZRANENI = 380;
  const VITR_SILA = 170;      // px/s² při větru 1
  const STRELA_MAX = 880;     // px/s při plné síle
  const USTUP = 3;            // s na útěk po výstřelu
  const MAX_BEDEN = 6;

  // ---------- zbraně ----------
  // druh: strela (nabíjí se), hod (granát, odrazy, časovač), primo (hitscan),
  //       blizko (úder), poloz (u nohou), cil (klikem), nastroj
  const ZBRANE = [
    { id: 'mrkev',   nazev: 'Bazuka',            ikona: 0,  strelaIkona: 1, druh: 'strela', vitr: 1, r: 38, dmg: 48, pocet: -1, popis: 'Raketa, kterou unáší vítr. Klasika každé řeže' },
    { id: 'orisek',  nazev: 'Granát',            ikona: 2,  druh: 'hod',    vitr: 0,   r: 40, dmg: 46, pocet: -1, odraz: 0.45, casovac: true, popis: 'Odrazí se a rozmetá okolí (časovač 1–5)' },
    { id: 'siska',   nazev: 'Kazetový granát',   ikona: 3,  druh: 'hod',    vitr: 0,   r: 30, dmg: 30, pocet: 3,  odraz: 0.4, casovac: true, fragmenty: { n: 5, r: 22, dmg: 20 }, popis: 'Rozprskne se na 5 malých nadílek' },
    { id: 'meloun',  nazev: 'Těžká puma',        ikona: 4,  druh: 'hod',    vitr: 0,   r: 62, dmg: 70, pocet: 1,  odraz: 0.25, casovac: true, fragmenty: { n: 6, r: 26, dmg: 26 }, popis: 'Obří výbuch a hořící trosky. Na jemnosti se nehraje' },
    { id: 'pistole', nazev: 'Pistole',           ikona: 5,  druh: 'primo',  r: 8,  dmg: 18, prima: 8, odhoz: 90, pocet: -1, strel: 3, popis: 'Tři rány. Na drzé hady s krátkou pamětí' },
    { id: 'samopal', nazev: 'Samopal',           ikona: 6,  druh: 'davka',  r: 5,  dmg: 6,  prima: 3, odhoz: 45, pocet: 3, strel: 10, interval: 0.07, rozptyl: 0.07, popis: 'Dávka deseti kulí. Při střelbě můžeš mířit' },
    { id: 'hrach',   nazev: 'Brokovnice',        ikona: 7,  druh: 'primo',  r: 16, dmg: 26, prima: 30, odhoz: 320, dosah: 260, pocet: -1, strel: 2, popis: 'Dvě rány broky. Zblízka roztrhá, z dálky jen lechtá' },
    { id: 'panev',   nazev: 'Pánev',             ikona: 8,  druh: 'blizko', dmg: 45, odhoz: 650, pocet: -1, popis: 'Litinová pánev. Rána zblízka, po které soupeř letí přes půl mapy' },
    { id: 'petarda', nazev: 'Dynamit',           ikona: 9,  druh: 'poloz',  r: 70, dmg: 72, pocet: 2,  popis: 'Polož a plaz se pryč. Za 5 s bude guláš' },
    { id: 'past',    nazev: 'Mina',              ikona: 10, druh: 'poloz',  r: 40, dmg: 45, pocet: 2,  popis: 'Bouchne, když se k ní někdo připlazí' },
    { id: 'cap',     nazev: 'Nálet',             ikona: 11, druh: 'cil',    r: 28, dmg: 26, pocet: 1,  popis: 'Bombardér shodí na cíl pět pum (klikni na mapu)' },
    { id: 'vcela',   nazev: 'Naváděná raketa',   ikona: 12, strelaIkona: 12, druh: 'strela', vitr: 0.3, r: 38, dmg: 46, pocet: 1, navadena: true, popis: 'Namiř na nepřítele a klikni – raketa si ho sama najde (klávesnice: klik na cíl, pak mezerník)' },
    { id: 'vrtak',   nazev: 'Sbíječka',          ikona: 13, druh: 'nastroj', pocet: 2, popis: 'Prorazí se dolů, tah tím nekončí' },
    { id: 'prkno',   nazev: 'Ocelový nosník',    ikona: 14, druh: 'cil',    pocet: 3,  popis: 'Polož nosník (kolečko/↑↓ otáčí), tah nekončí' },
    { id: 'teleport',nazev: 'Teleport',          ikona: 15, druh: 'cil',    pocet: 2,  popis: 'Přenese hada na kliknuté místo' },
    { id: 'vrtule',  nazev: 'Raketový batoh',    ikona: 16, druh: 'nastroj', pocet: 2, popis: 'Let ←→ a ↑ (myší drž tlačítko), palivo na 4 s' },
    { id: 'lano',    nazev: 'Lano s hákem',      ikona: 17, druh: 'nastroj', pocet: 5, popis: 'Hák míří jako zbraň; ↑↓ délka, ←→ houpání, mezerník pustí' },
    { id: 'vlajka',  nazev: 'Vzdát se',          ikona: 18, druh: 'nastroj', pocet: -1, popis: 'Tým se vzdá' },
    { id: 'preskok', nazev: 'Přeskočit tah',     ikona: 19, druh: 'nastroj', pocet: -1, popis: 'Konec tahu bez akce' },
  ];
  const ZBRAN = {};
  ZBRANE.forEach(z => { ZBRAN[z.id] = z; });
  const NABIJENA = z => z.druh === 'strela' || z.druh === 'hod';

  const BARVY_TYMU = ['#e0453a', '#3a7be0', '#3fae4a', '#c9a21a'];
  // ---------- jména: hodnost + druh, aliterace, přezdívky ----------
  const JMENA_HODNOSTI = ['Vojín', 'Svobodník', 'Desátník', 'Četař', 'Rotný', 'Seržant', 'Poručík', 'Kapitán', 'Major', 'Plukovník', 'Generál'];
  const JMENA_DRUHY = ['Kobra', 'Mamba', 'Zmije', 'Krajta', 'Chřestýš', 'Taipan', 'Bojga', 'Anakonda', 'Užovka', 'Hroznýš', 'Aspik', 'Krait'];
  const JMENA_KRESTNI = { K: ['Karel', 'Kamil', 'Kuba'], M: ['Milan', 'Mirek', 'Mates'], Z: ['Zdeněk', 'Zbyněk', 'Zoltán'], T: ['Tonda', 'Tibor', 'Tadeáš'],
    B: ['Bohouš', 'Boris', 'Béďa'], A: ['Arnošt', 'Áda', 'Albert'], U: ['Urban'], H: ['Hugo', 'Hynek', 'Honza'], C: ['Chuck', 'Cyril'] };
  const JMENA_PREZDIVKY = ['Velkej Ed', 'Jedovatej Joe', 'Šílenej Šimon', 'Tichej Tonda', 'Krvavej Kája', 'Železnej Jarda', 'Ocelovej Olda',
    'Smrtící Standa', 'Divokej Bill', 'Zlej Zbyněk', 'Hnusnej Hugo', 'Rychlej Rudla', 'Brutální Bohouš', 'Slizkej Slávek', 'Doktor Smrt', 'Strejda Šrapnel'];
  const JMENA_SAMA = ['Tesák', 'Jed', 'Šupina', 'Brutus', 'Bivoj', 'Steroid', 'Biceps', 'Svalovec', 'Ocelák', 'Turbo', 'Drtič', 'Rambousek',
    'Kladivo', 'Buldozer', 'Kamion', 'Pancéř', 'Šrapnel', 'Sekáč', 'Hrobník', 'Kosa', 'Granát', 'Bazuka', 'Dynamit', 'Kulomet'];
  // rádoby drsné: hodnost + něco hodně nedrsného, a pár přezdívek, které se snaží až moc
  const JMENA_NEDRSNE = ['Klobása', 'Gauč', 'Mazlíček', 'Pupík', 'Polštář', 'Rohlík', 'Sušenka', 'Dudlík', 'Svačina', 'Knedlík',
    'Bábovka', 'Řízek', 'Papučka', 'Kakao', 'Pyžamo', 'Plyšák', 'Puding', 'Tlapička', 'Bonbon', 'Peřina'];
  const JMENA_SNAZIVA = ['Nesmrtelnej Norbert', 'Neprůstřelnej Pepa', 'Kulturista Karel', 'Pan Biceps', 'Mistr Kobra', 'Steroidní Stáňa',
    'Bouchač Bořek', 'Tvrďák Tonda', 'Drsňák Dušan', 'Terminátor Tonda', 'Rambo z Kladna', 'Mlátička Milan', 'Zabiják Zdenda',
    'Hrozivej Hugo', 'Šupinatej Šimon', 'Velkej šéf Bohouš', 'Kanonýr Kamil', 'Biceps Bohumil', 'Granátník Gustav', 'Pancéřovej Pavel',
    'Bombarďák Bob', 'Rachejtle Robert', 'Svalnatej Sváťa', 'Ocelovej Otík', 'Strašák Stanislav', 'Krutej Kuba', 'Nebezpečnej Nikolaj',
    'Neohroženej Oldřich', 'Chlap jak hora', 'Doktor Doupě'];
  const JMENA = JMENA_SAMA;   // zpětná kompatibilita
  function noveJmeno(rng, pouzita) {
    const vyber = a => a[Math.floor(rng() * a.length)];
    for (let i = 0; i < 40; i++) {
      const r = rng();
      let j;
      if (r < 0.2) j = vyber(JMENA_HODNOSTI) + ' ' + (rng() < 0.5 ? vyber(JMENA_DRUHY) : vyber(JMENA_SAMA));
      else if (r < 0.42) j = vyber(JMENA_HODNOSTI) + ' ' + vyber(JMENA_NEDRSNE);
      else if (r < 0.57) { const d = vyber(JMENA_DRUHY); const kr = JMENA_KRESTNI[d[0] === 'C' ? 'C' : d[0]] || ['Pepa']; j = d + ' ' + vyber(kr); }
      else if (r < 0.82) j = vyber(rng() < 0.65 ? JMENA_SNAZIVA : JMENA_PREZDIVKY);
      else j = vyber(JMENA_SAMA);
      if (j.length <= 18 && !pouzita.has(j)) { pouzita.add(j); return j; }
    }
    const j = vyber(JMENA_SAMA) + ' ' + (pouzita.size + 1); pouzita.add(j); return j;
  }

  // ---------- náhoda ----------
  function rngNovy(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  function rngStavu(st) {
    return function () {
      let s = st.rngStav;
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      st.rngStav = s;
      return s / 4294967296;
    };
  }

  // ---------- terén ----------
  function pevny(st, x, y) {
    x = x | 0; y = y | 0;
    if (x < 0 || x >= st.W || y < 0 || y >= st.H) return false;
    return st.maska[y * st.W + x] === 1;
  }

  function volnoTelo(st, x, y) {
    for (let dy = 1; dy <= TELO_H; dy += 3) {
      const yy = y - dy;
      if (pevny(st, x - TELO_W + 1, yy) || pevny(st, x, yy) || pevny(st, x + TELO_W - 1, yy)) return false;
    }
    if (pevny(st, x, y - TELO_H)) return false;
    return true;
  }

  function naZemi(st, x, y) {
    for (let dx = -(TELO_W - 1); dx <= TELO_W - 1; dx++) if (pevny(st, x + dx, y)) return true;
    return false;
  }

  // podepřený = stojí na zemi, nebo je zaklíněný (o pixel níž se tělo nevejde)
  function podepren(st, x, y) { return naZemi(st, x, y) || !volnoTelo(st, x, y + 1); }

  function vyrizni(st, cx, cy, r, oznam) {
    const W = st.W, H = st.H, m = st.maska;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    const r2 = r * r;
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy, rad = y * W;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) m[rad + x] = 0;
      }
    }
    if (oznam !== false) st.udalosti.push({ typ: 'vyrez', x: cx, y: cy, r });
  }

  // normála (směr ven ze země) v okolí bodu
  function normala(st, cx, cy, r) {
    let sx = 0, sy = 0;
    r = r || 6;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      if (pevny(st, cx + dx, cy + dy)) { sx -= dx; sy -= dy; }
    }
    const d = Math.hypot(sx, sy);
    if (d < 1e-6) return { x: 0, y: -1 };
    return { x: sx / d, y: sy / d };
  }

  // Náhodná krajina (pro mapu „Náhodná“ a pro testy)
  function generujTeren(W, H, seed, voda) {
    const rng = rngNovy(seed || 7);
    const m = new Uint8Array(W * H);
    const okraj = 160;
    const vlny = [];
    for (let i = 0; i < 6; i++) vlny.push({ f: (i + 1) * (0.6 + rng()) * Math.PI * 2 / W, a: (90 / (i + 1)) * (0.6 + rng()), p: rng() * 7 });
    const zaklad = H * (0.5 + rng() * 0.1);
    const mezera = rng() < 0.6 ? { x: W * (0.3 + rng() * 0.4), w: 70 + rng() * 80 } : null;
    for (let x = okraj; x < W - okraj; x++) {
      let h = zaklad;
      for (const v of vlny) h += Math.sin(x * v.f + v.p) * v.a;
      const kraj = Math.min(x - okraj, W - okraj - x);
      if (kraj < 120) h += (120 - kraj) * 1.4;
      if (mezera && Math.abs(x - mezera.x) < mezera.w / 2) continue;
      h = Math.max(H * 0.25, h);
      for (let y = Math.floor(h); y < H; y++) m[y * W + x] = 1;
    }
    // jeskyně a plovoucí ostrůvky
    const st = { W, H, maska: m, udalosti: [] };
    for (let i = 0; i < 4; i++) vyrizni(st, okraj + 200 + rng() * (W - 2 * okraj - 400), H * (0.6 + rng() * 0.2), 30 + rng() * 40, false);
    for (let i = 0; i < 3; i++) {
      const cx = okraj + 150 + rng() * (W - 2 * okraj - 300), cy = H * (0.22 + rng() * 0.15);
      const rx = 50 + rng() * 60, ry = 14 + rng() * 10;
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const t = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 * (y > cy ? 0.6 : 1.6);
        if (t <= 1 && x >= 0 && x < W && y >= 0) m[y * W + x] = 1;
      }
    }
    return m;
  }

  // ---------- nový stav ----------
  // nast: { W, H, maska, voda, tymy:[{nazev, barva, ai, pocet}], hp, casTahu, nahlaSmrt, bedny, seed, zbraneVse }
  function novaHra(nast) {
    const st = {
      W: nast.W, H: nast.H, maska: nast.maska,
      voda: nast.voda != null ? nast.voda : nast.H - 40,
      rngStav: ((nast.seed || Date.now()) >>> 0) || 1,
      cas: 0, tik: 0, kolo: 0, tahu: 0,
      vitr: 0, tymy: [], krecci: [], strely: [], predmety: [], udalosti: [],
      nastaveni: Object.assign({ hp: 100, casTahu: 45, nahlaSmrt: 24, bedny: true, zbraneVse: false }, nast),
      faze: 'priprava', fazeCas: 0.7, tahCas: 0, aktivni: -1, tymNaTahu: -1,
      zbran: 'mrkev', sila: 0, nabiji: false, casovac: 3, strelZbyva: 0, cil: null, prknoUhel: 0,
      vstup: {}, vitez: null, dalsiId: 1, poStrele: false, prkna: [], zbranTahu: null,
    };
    st.rng = rngStavu(st);
    const n = st.nastaveni;
    const pouzitaJmena = new Set();
    n.tymy.forEach((t, i) => {
      const tym = { id: i, nazev: t.nazev || ('Tým ' + (i + 1)), barva: t.barva || BARVY_TYMU[i % 4], ai: t.ai || 0,
        krecci: [], zbrane: {}, poradi: 0, vzdal: false };
      ZBRANE.forEach(z => { tym.zbrane[z.id] = n.zbraneVse ? -1 : z.pocet; });
      for (let k = 0; k < (t.pocet || 4); k++) {
        const kr = { id: st.krecci.length, tym: i, jmeno: (t.jmena && t.jmena[k]) || noveJmeno(st.rng, pouzitaJmena),
          x: 0, y: 0, vx: 0, vy: 0, hp: n.hp, zobrHp: n.hp, zivy: true, naZemi: false, smer: 1, uhel: 0.3,
          stav: 'stoji', akum: 0, palivo: 0, vrtCas: 0, zraneni: 0, animCas: st.rng() * 10 };
        tym.krecci.push(kr.id);
        st.krecci.push(kr);
      }
      st.tymy.push(tym);
    });
    rozmistiKrecky(st);
    rozmistiLahve(st, n.lahve || 0);
    st.vitr = noveVitr(st);
    st.stat = { tymy: st.tymy.map(() => ({ skoda: 0, vlastni: 0, zabiti: 0, ztraty: 0 })),
      krecci: st.krecci.map(() => ({ skoda: 0, zabiti: 0 })), nejRana: null, tahSkoda: 0 };
    return st;
  }

  function rozmistiLahve(st, pocet) {
    if (!pocet) return;
    const mista = mistaProStart(st, 9).filter(m => m.y < st.voda - 60 &&
      st.krecci.every(k => Math.hypot(k.x - m.x, k.y - m.y) > 70));
    for (let i = 0; i < pocet && mista.length; i++) {
      const j = Math.floor(st.rng() * mista.length);
      const m = mista[j];
      st.predmety.push({ typ: 'lahev', x: m.x, y: m.y, vy: 0, naZemi: true, t: 0 });
      for (let q = mista.length - 1; q >= 0; q--) if (Math.hypot(mista[q].x - m.x, mista[q].y - m.y) < 160) mista.splice(q, 1);
    }
  }

  // obnova po načtení z JSON (uložená hra)
  function obnov(st, maska) {
    st.maska = maska; st.rng = rngStavu(st);
    st.udalosti = []; st.vstup = {}; st._odlozene = []; st._ai = null;
    return st;
  }
  function serializuj(st) {
    const VYNECH = { maska: 1, rng: 1, udalosti: 1, vstup: 1, _ai: 1, _odlozene: 1 };
    return JSON.stringify(st, (k, v) => (VYNECH[k] ? undefined : v));
  }

  function noveVitr(st) {
    const v = (st.rng() * 2 - 1);
    return Math.round(v * Math.abs(v) * 100) / 100;
  }

  // vhodná místa na povrchu
  function mistaNaPovrchu(st, krok) {
    const mista = [];
    for (let x = 30; x < st.W - 30; x += krok || 6) {
      for (let y = 20; y < st.voda - 30; y++) {
        if (pevny(st, x, y) && !pevny(st, x, y - 1) && volnoTelo(st, x, y) && naZemi(st, x, y)) mista.push({ x, y });
      }
    }
    return mista;
  }

  // Vhodné místo pro start / bednu / teleport: pod nohama silná zem (ne tenké zábradlí, trubka
  // nebo příčka nosníku) a nad hlavou volno (ne díra uvnitř příhradové konstrukce).
  function pevneMisto(st, x, y) {
    let dobrych = 0;
    for (let dx = -5; dx <= 5; dx += 2) {
      let y0 = null;
      for (let dy = -4; dy <= 5; dy++) if (pevny(st, x + dx, y + dy)) { y0 = y + dy; break; }
      if (y0 === null) continue;
      let plno = 0;
      for (let dy = 0; dy < 16; dy++) if (pevny(st, x + dx, y0 + dy)) plno++;
      if (plno >= 14) dobrych++;
    }
    if (dobrych < 5) return false;
    for (let dy = 2; dy <= 50; dy += 2) for (let dx = -8; dx <= 8; dx += 4) if (pevny(st, x + dx, y - dy)) return false;
    return true;
  }
  function mistaProStart(st, krok) { return mistaNaPovrchu(st, krok).filter(m => pevneMisto(st, m.x, m.y)); }

  function rozmistiKrecky(st) {
    let mista = mistaProStart(st, 6).filter(m => m.y < st.voda - 50);
    if (mista.length < 20) mista = mistaNaPovrchu(st, 6).filter(m => m.y < st.voda - 50);   // pojistka pro divné mapy
    const poradi = [];
    // střídat týmy, ať jsou promíchaní
    const max = Math.max(...st.tymy.map(t => t.krecci.length));
    for (let i = 0; i < max; i++) st.tymy.forEach(t => { if (t.krecci[i] != null) poradi.push(t.krecci[i]); });
    const obsazeno = [];
    for (const id of poradi) {
      const k = st.krecci[id];
      let nejlepsi = null;
      for (let pokus = 0; pokus < 60; pokus++) {
        const m = mista[Math.floor(st.rng() * mista.length)];
        if (!m) break;
        const min = obsazeno.reduce((a, o) => Math.min(a, Math.hypot(o.x - m.x, o.y - m.y)), 1e9);
        if (!nejlepsi || min > nejlepsi.min) nejlepsi = { m, min };
        if (min > 120) break;
      }
      const m = nejlepsi ? nejlepsi.m : { x: st.W / 2, y: 50 };
      k.x = m.x; k.y = m.y; k.naZemi = true;
      k.smer = m.x < st.W / 2 ? 1 : -1;
      obsazeno.push(m);
    }
  }

  // ---------- pomocné ----------
  function aktivniKrecek(st) { return st.aktivni >= 0 ? st.krecci[st.aktivni] : null; }
  function zivi(st) { return st.krecci.filter(k => k.zivy); }
  function tymZivy(st, t) { return !t.vzdal && t.krecci.some(id => st.krecci[id].zivy && st.krecci[id].hp > 0); }
  function stredKrecka(k) { return { x: k.x, y: k.y - STRED_Y }; }
  // zóna zásahu bodem (x, y): 'hlava' | 'telo' | 'ocas' | null
  function zasahTela(k, x, y) {
    if (Math.abs(x - k.x) > SIRKA_ZASAHU) return null;
    const v = k.y - y;
    if (v < -2 || v > VYSKA_ZASAHU) return null;
    return v > 25 ? 'hlava' : v < 7 ? 'ocas' : 'telo';
  }
  // vzdálenost bodu od těla (svislá úsečka od ocasu k hlavě) – výbuch u hlavy bolí stejně jako u středu
  function vzdalenostTela(k, x, y) {
    const yy = Math.max(k.y - VYSKA_ZASAHU + 4, Math.min(k.y - 3, y));
    return Math.hypot(k.x - x, yy - y);
  }
  function hlaven(k, st) {
    const dx = k.smer * Math.cos(k.uhel), dy = -Math.sin(k.uhel);
    let x = k.x + dx * 10, y = k.y - HLAVEN_Y + dy * 10;
    if (st && pevny(st, x, y)) { x = k.x; y = k.y - HLAVEN_Y; }   // ústí ve stěně → ze středu těla
    return { x, y, dx, dy };
  }

  function udalost(st, u) { st.udalosti.push(u); }

  // ---------- výbuch ----------
  function vybuch(st, x, y, r, dmg, opts) {
    opts = opts || {};
    vyrizni(st, x, y, r, false);
    udalost(st, { typ: 'vybuch', x, y, r });
    const R = r + 14;
    for (const k of st.krecci) {
      if (!k.zivy) continue;
      const c = stredKrecka(k);
      const d = vzdalenostTela(k, x, y);
      if (d >= R) continue;
      const o = odhoz(c, d, R, x, y, dmg);
      zran(st, k, o.z);
      k.vx += o.vx; k.vy += o.vy;
      k.naZemi = false; if (k.stav !== 'lano') k.stav = 'leti';
    }
    for (const o of st.predmety) {
      if (o.pryc) continue;
      const d = Math.hypot(o.x - x, o.y - 6 - y);
      if (d < r + 10) {
        if (o.typ === 'bedna') { o.pryc = true; st._odlozene.push({ x: o.x, y: o.y - 6, r: 30, dmg: 24 }); }
        else if (o.typ === 'lahev') { o.pryc = true; st._odlozene.push({ x: o.x, y: o.y - 8, r: 48, dmg: 40, lahev: true }); }
        else if (o.typ === 'past' && !o.spusteno) { o.spusteno = 0.15; }
        else if (o.typ === 'hrob') { o.vy = -150; o.naZemi = false; }
      }
    }
  }

  // škoda a rychlost odhozu křečka se středem c ve vzdálenosti d od výbuchu
  function odhoz(c, d, R, x, y, dmg) {
    const f = 1 - d / R;
    const z = Math.max(1, Math.round(dmg * Math.min(1, f * 1.25)));
    let nx = c.x - x, ny = c.y - y;
    const dl = Math.hypot(nx, ny) || 1;
    nx /= dl; ny = ny / dl - 0.55;
    const dl2 = Math.hypot(nx, ny);
    const imp = 330 * (dmg / 45) * (0.35 + 0.65 * f);
    return { z, vx: nx / dl2 * imp, vy: ny / dl2 * imp };
  }

  // hrubá simulace letu odhozeného křečka (pro AI): skončí ve vodě / za okrajem?
  function simulujOdhoz(st, x, y, vx, vy) {
    for (let i = 0; i < 240; i++) {
      vy = Math.min(vy + G * DT, 900);
      const kroku = Math.max(1, Math.ceil(Math.max(Math.abs(vx), Math.abs(vy)) * DT / 2));
      for (let j = 0; j < kroku; j++) {
        const nx = x + vx * DT / kroku, ny = y + vy * DT / kroku;
        if (!volnoTelo(st, nx, ny)) {
          if (vy > 0) return { voda: false, x, y, v: vy };
          vx *= -0.3; vy = 0; break;
        }
        x = nx; y = ny;
        if (y - 8 > st.voda || x < -300 || x > st.W + 300) return { voda: true, x, y };
      }
    }
    return { voda: false, x, y, v: 0 };
  }

  function zran(st, k, z) {
    if (!k.zivy || z <= 0) return;
    const ucinna = Math.min(z, Math.max(0, k.hp));
    const ut = st.aktivni >= 0 && (st.faze === 'tah' || st.faze === 'ustup' || st.faze === 'cekani') ? st.krecci[st.aktivni] : null;
    if (ut && st.stat) {
      if (ut.tym === k.tym) { st.stat.tymy[ut.tym].vlastni += ucinna; st.stat.tahVlastni += ucinna; }
      else { st.stat.tymy[ut.tym].skoda += ucinna; st.stat.krecci[ut.id].skoda += ucinna; st.stat.tahSkoda += ucinna; k.utocnik = ut.id; k.utocnikTah = st.tahu; }
    }
    k.hp -= z;
    k.zraneni += z;
    udalost(st, { typ: 'zraneni', id: k.id, z });
    if (k.id === st.aktivni && (st.faze === 'tah' || st.faze === 'ustup')) {
      st.faze = 'cekani'; st.fazeCas = 0;
      st.nabiji = false;
    }
  }

  // ---------- střely ----------
  function novaStrela(st, zb, x, y, vx, vy, extra) {
    const s = Object.assign({ id: st.dalsiId++, zb: zb.id, x, y, vx, vy, t: 0, vitr: zb.vitr || 0,
      r: zb.r, dmg: zb.dmg, odraz: zb.odraz || 0, timer: zb.casovac ? st.casovac : 0,
      fragmenty: zb.fragmenty || null, vlastnik: st.aktivni, uhel: Math.atan2(vy, vx), navadena: !!zb.navadena }, extra || {});
    st.strely.push(s);
    return s;
  }

  // posune střelu o dt; vrací null (letí dál) nebo {x,y} místo výbuchu, 'pryc' = zmizela
  function krokStrely(st, s, dt, sim) {
    s.t += dt;
    if (s.navadena && s.cil && (s.cesta ? s.t > 0.05 : s.t > 0.35)) {
      const dist = Math.hypot(s.cil.x - s.x, s.cil.y - s.y);
      let tx, ty;
      if (s.cesta) {
        // sledovat body cesty; další bod, jakmile je předchozí blízko nebo už je vidět ten další
        s.wi = s.wi || 1;
        if (!s.prek) s.prek = prekazkyRakety(st, s.x, s.y, s.cil.x, s.cil.y);
        while (s.wi < s.cesta.length - 1 && (Math.hypot(s.cesta[s.wi].x - s.x, s.cesta[s.wi].y - s.y) < 18 || volnaPrimka(st, s, s.cesta[s.wi + 1], s.prek))) s.wi++;
        tx = s.cesta[s.wi].x; ty = s.cesta[s.wi].y;
      } else {
        // bez cesty: oblouk shora nad nejvyšším terénem mezi
        const dx = s.cil.x - s.x;
        const nad = Math.abs(dx) > 120 ? Math.min(320, (Math.abs(dx) - 120) * 0.7) : 0;
        tx = s.cil.x; ty = s.cil.y - nad;
        if (s.vrchol != null && Math.abs(dx) > 90) ty = Math.min(ty, s.vrchol - 70);
      }
      let sp = s.cesta ? 380 : Math.max(480, Math.hypot(s.vx, s.vy));
      if (dist < 260) sp = Math.max(220, Math.min(sp, dist * 2.4));
      const want = Math.atan2(ty - s.y, tx - s.x);
      let a = Math.atan2(s.vy, s.vx);
      let d = want - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const rychlostOtoceni = s.cesta ? 20 : dist < 260 ? 8 : 5.5;
      a += Math.max(-rychlostOtoceni * dt, Math.min(rychlostOtoceni * dt, d));
      s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
    } else {
      s.vy += G * dt * (s.tize || 1);
      s.vx += st.vitr * VITR_SILA * s.vitr * dt;
    }
    // střela uvnitř skály (nemá se kudy dostat ven) vybuchne – jinak by se odrazy „protunelovala“
    if (pevny(st, s.x, s.y)) return { x: s.x, y: s.y };
    const kroku = Math.max(1, Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy)) * dt / (sim ? 2 : 1)));
    const sdt = dt / kroku;
    for (let i = 0; i < kroku; i++) {
      const nx = s.x + s.vx * sdt, ny = s.y + s.vy * sdt;
      if (pevny(st, nx, ny)) {
        if (s.odraz > 0) {
          const n = normala(st, nx, ny, 6);
          const dot = s.vx * n.x + s.vy * n.y;
          if (dot < 0) { s.vx = (s.vx - 2 * dot * n.x) * s.odraz; s.vy = (s.vy - 2 * dot * n.y) * s.odraz; }
          // stěna nebo strop (ne podlaha): odlepit o kousek, ať granát sklouzne dolů a nevisí ve vzduchu
          if (n.y > -0.6) {
            for (let j = 0; j < 3; j++) { const px = s.x + n.x * 1.2, py = s.y + n.y * 1.2; if (pevny(st, px, py)) break; s.x = px; s.y = py; }
            if (s.vy < 30) s.vy = Math.max(s.vy, 30);
          }
          if (!sim && Math.abs(dot) > 80) udalost(st, { typ: 'odraz', x: s.x, y: s.y });
          // vytlačit ven
          for (let j = 0; j < 6 && pevny(st, s.x, s.y); j++) { s.x += n.x; s.y += n.y; }
          if (Math.hypot(s.vx, s.vy) < 20) { s.vx *= 0.5; s.vy *= 0.5; }
          break;
        }
        return { x: nx, y: ny };
      }
      s.x = nx; s.y = ny;
      // zásah křečka (jen střely, které vybuchují nárazem)
      if (s.odraz === 0) {
        for (const o of st.predmety) {
          if (o.typ === 'lahev' && !o.pryc && Math.abs(o.x - s.x) < 6 && Math.abs(o.y - 8 - s.y) < 9) return { x: s.x, y: s.y };
        }
        for (const k of st.krecci) {
          if (!k.zivy) continue;
          if (k.id === s.vlastnik && s.t < 0.25) continue;
          const zona = zasahTela(k, s.x, s.y);
          if (zona) return { x: s.x, y: s.y, zasah: k.id, zona };
        }
      }
      if (s.y > st.voda) return 'pryc';
      if (s.x < -500 || s.x > st.W + 500) return 'pryc';
    }
    if (s.timer > 0 && s.t >= s.timer) return { x: s.x, y: s.y };
    if (s.navadena && s.t > 7) return { x: s.x, y: s.y };
    // bezdotykový zapalovač naváděné rakety
    if (s.navadena && s.cil && s.t > 0.35 && Math.hypot(s.cil.x - s.x, s.cil.y - s.y) < 14) return { x: s.x, y: s.y };
    if (s.x < -500 || s.x > st.W + 500 || s.y > st.voda) return 'pryc';
    s.uhel = s.odraz > 0 ? s.uhel + s.vx * dt * 0.05 : Math.atan2(s.vy, s.vx);
    return null;
  }

  // ---------- naváděná raketa: hledání cesty volným prostorem (A* na mřížce 16 px) ----------
  const BUNKA = 16, NAD_MAPOU = 10;   // nad horním okrajem mapy je ještě 10 řádků volného nebe
  // překážky pro raketu: ostatní hadi a sudy (ne střelec u startu a ne cíl)
  function prekazkyRakety(st, x0, y0, x1, y1) {
    const p = [];
    for (const k of st.krecci || []) {
      if (!k.zivy) continue;
      const c = { x: k.x, y: k.y - STRED_Y };
      if (Math.hypot(c.x - x0, c.y - y0) < 34 || Math.hypot(c.x - x1, c.y - y1) < 26) continue;
      p.push(c);
    }
    for (const o of st.predmety || []) if (o.typ === 'lahev' && !o.pryc) p.push({ x: o.x, y: o.y - 8 });
    return p;
  }
  function najdiCestu(st, x0, y0, x1, y1, okraj) {
    if (okraj == null) return najdiCestu(st, x0, y0, x1, y1, 4) || najdiCestu(st, x0, y0, x1, y1, 0);
    const prek = prekazkyRakety(st, x0, y0, x1, y1);
    const gw = Math.ceil(st.W / BUNKA), gh = Math.ceil(st.H / BUNKA) + NAD_MAPOU;
    const vb = new Int8Array(gw * gh).fill(-1);
    const volna = (cx, cy) => {
      if (cx < 0 || cx >= gw || cy < 0 || cy >= gh) return false;
      const i = cy * gw + cx;
      if (vb[i] < 0) {
        let ok = 1;
        const bx = cx * BUNKA, by = (cy - NAD_MAPOU) * BUNKA;
        if (by + BUNKA > st.voda) ok = 0;
        for (const q of prek) if (Math.abs(q.x - bx - BUNKA / 2) < 26 && Math.abs(q.y - by - BUNKA / 2) < 30) { ok = 0; break; }
        // buňka i s okrajem 4 px musí být volná – trasa pak drží odstup od terénu
        for (let yy = 1 - okraj; ok && yy <= BUNKA - 1 + okraj; yy += 5) for (let xx = 1 - okraj; xx <= BUNKA - 1 + okraj; xx += 5) if (pevny(st, bx + xx, by + yy)) { ok = 0; break; }
        vb[i] = ok;
      }
      return vb[i] === 1;
    };
    const bunka = (x, y) => [Math.floor(x / BUNKA), Math.floor(y / BUNKA) + NAD_MAPOU];
    let [sx0, sy0] = bunka(x0, y0);
    const [cx1, cy1] = bunka(x1, y1);
    if (!volna(sx0, sy0)) {   // start ve zdi → nejbližší volná buňka
      let nasel = false;
      for (let r = 1; r <= 2 && !nasel; r++) for (let dy = -r; dy <= r && !nasel; dy++) for (let dx = -r; dx <= r; dx++) if (volna(sx0 + dx, sy0 + dy)) { sx0 += dx; sy0 += dy; nasel = true; break; }
      if (!nasel) return null;
    }
    const cil = cy1 * gw + cx1, start = sy0 * gw + sx0;
    const g = new Float32Array(gw * gh).fill(Infinity), odkud = new Int32Array(gw * gh).fill(-1);
    const otevrene = [start]; g[start] = 0;
    const h = i => Math.hypot(i % gw - cx1, Math.floor(i / gw) - cy1);
    let kroku = 0;
    while (otevrene.length && kroku++ < 30000) {
      let bi = 0, bf = Infinity;
      for (let j = 0; j < otevrene.length; j++) { const f = g[otevrene[j]] + h(otevrene[j]); if (f < bf) { bf = f; bi = j; } }
      const i = otevrene[bi]; otevrene[bi] = otevrene[otevrene.length - 1]; otevrene.pop();
      if (i === cil || h(i) < 1.5) {
        const body = [];
        for (let q = i; q >= 0; q = odkud[q]) body.push({ x: (q % gw) * BUNKA + BUNKA / 2, y: (Math.floor(q / gw) - NAD_MAPOU) * BUNKA + BUNKA / 2 });
        body.reverse(); body.push({ x: x1, y: y1 });
        return vyhladCestu(st, body, prek);
      }
      const ix = i % gw, iy = Math.floor(i / gw);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = ix + dx, ny = iy + dy;
        if (!volna(nx, ny) && !(nx === cx1 && ny === cy1)) continue;
        if (dx && dy && (!volna(ix + dx, iy) || !volna(ix, iy + dy))) continue;
        const ni = ny * gw + nx, ng = g[i] + (dx && dy ? 1.414 : 1);
        if (ng < g[ni]) { if (g[ni] === Infinity) otevrene.push(ni); g[ni] = ng; odkud[ni] = i; }
      }
    }
    return null;
  }
  // zkrátit cestu: vynechat body, mezi kterými je volná přímka (s odstupem od terénu)
  function volnaPrimka(st, a, b, prek) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    for (let t = 0; t <= d; t += 4) {
      const x = a.x + (b.x - a.x) * t / d, y = a.y + (b.y - a.y) * t / d;
      if (pevny(st, x, y) || pevny(st, x + 6, y) || pevny(st, x - 6, y) || pevny(st, x, y + 6) || pevny(st, x, y - 6)) return false;
      if (prek) for (const q of prek) if (Math.abs(q.x - x) < 16 && Math.abs(q.y - y) < 22) return false;
    }
    return true;
  }
  function vyhladCestu(st, body, prek) {
    const out = [body[0]];
    let i = 0;
    while (i < body.length - 1) {
      let j = body.length - 1;
      while (j > i + 1 && !volnaPrimka(st, body[i], body[j], prek)) j--;
      out.push(body[j]); i = j;
    }
    return out;
  }

  // nejvyšší bod terénu (nejmenší y povrchu) mezi x0 a x1 – pro let naváděné rakety obloukem
  function vrcholMezi(st, x0, x1) {
    let min = st.H;
    const a = Math.max(0, Math.min(x0, x1) | 0), b = Math.min(st.W - 1, Math.max(x0, x1) | 0);
    for (let x = a; x <= b; x += 6) {
      for (let y = 0; y < min; y += 2) if (st.maska[y * st.W + x]) { min = y; break; }
    }
    return min;
  }

  function krokStrel(st, dt) {
    for (const s of st.strely) {
      if (s.pryc) continue;
      if (s.typ === 'cap') { krokCapa(st, s, dt); continue; }
      const v = krokStrely(st, s, dt, false);
      if (v === 'pryc') {
        s.pryc = true;
        if (s.y > st.voda - 5) udalost(st, { typ: 'splouchnuti', x: s.x, y: st.voda });
      } else if (v) {
        s.pryc = true;
        if (v.zasah != null && v.zona) {
          const kz = st.krecci[v.zasah];
          udalost(st, { typ: 'zona', id: v.zasah, zona: v.zona, zb: s.zb });
          if (v.zona === 'hlava') zran(st, kz, 10);
        }
        vybuch(st, v.x, v.y, s.r, s.dmg);
        if (s.fragmenty) {
          const f = s.fragmenty;
          for (let i = 0; i < f.n; i++) {
            const a = -Math.PI / 2 + (i - (f.n - 1) / 2) * 0.45 + (st.rng() - 0.5) * 0.3;
            const sp = 220 + st.rng() * 140;
            novaStrela(st, { id: s.zb + '_frag', r: f.r, dmg: f.dmg }, v.x, v.y - 4, Math.cos(a) * sp, Math.sin(a) * sp, { vlastnik: -1, odraz: 0, timer: 0, fragmenty: null, frag: true });
          }
        }
      }
    }
    st.strely = st.strely.filter(s => !s.pryc);
  }

  function krokCapa(st, s, dt) {
    s.t += dt;
    s.x += s.vx * dt;
    if (s.vajec > 0 && Math.abs(s.x - s.cilX) < 70 && s.x * Math.sign(s.vx) >= s.dalsiVejce * Math.sign(s.vx)) {
      novaStrela(st, ZBRAN.cap, s.x, s.y + 20, s.vx * 0.25, 40, { vlastnik: -1, odraz: 0, timer: 0, vejce: true });
      s.vajec--; s.dalsiVejce += Math.sign(s.vx) * 30;
    }
    if (s.vajec <= 0 && (s.x < -300 || s.x > st.W + 300)) s.pryc = true;
  }

  // ---------- křečci ----------
  function krokKrecka(st, k, dt) {
    if (!k.zivy) return;
    k.animCas += dt;
    if (k.stav === 'vrta') {
      k.vrtCas -= dt;
      k.y += 34 * dt;
      vyrizni(st, k.x, k.y - 7, 11);
      if (st.tik % 4 === 0) udalost(st, { typ: 'drobky', x: k.x, y: k.y });
      if (k.vrtCas <= 0 || k.y > st.voda) { k.stav = 'stoji'; k.naZemi = false; }
      zkontrolujVodu(st, k);
      return;
    }
    if (k.stav === 'vrtule') { krokVrtule(st, k, dt); return; }
    if (k.stav === 'lano') { krokLana(st, k, dt); return; }
    if (k.naZemi) {
      if (!podepren(st, k.x, k.y)) {
        // zem zmizela pod nohama – zkusit sklouznout o pár px
        let ok = false;
        for (let d = 1; d <= 4; d++) if (naZemi(st, k.x, k.y + d) && volnoTelo(st, k.x, k.y + d)) { k.y += d; ok = true; break; }
        if (!ok) { k.naZemi = false; k.stav = 'leti'; k.vx = 0; k.vy = 0; }
      } else if (!volnoTelo(st, k.x, k.y)) {
        // zasypaný (prkno) – vytlačit nahoru
        for (let d = 1; d < 30; d++) if (volnoTelo(st, k.x, k.y - d)) { k.y -= d; break; }
      }
    }
    if (!k.naZemi) letKrecka(st, k, dt, false);
    zkontrolujVodu(st, k);
  }

  function zapocitejSmrt(st, k) {
    if (!st.stat) return;
    st.stat.tymy[k.tym].ztraty++;
    if (k.utocnik != null && k.utocnikTah === st.tahu) {
      const u = st.krecci[k.utocnik];
      st.stat.tymy[u.tym].zabiti++; st.stat.krecci[u.id].zabiti++; st.stat.tahZabiti++;
    }
  }

  function zkontrolujVodu(st, k) {
    if (k.zivy && (k.y - 8 > st.voda || k.x < -300 || k.x > st.W + 300)) {
      k.zivy = false; k.hp = 0; k.utonul = true; k.stav = 'mrtvy'; k.lano = null;
      zapocitejSmrt(st, k);
      udalost(st, { typ: 'utonul', id: k.id, x: k.x, y: st.voda });
      if (k.id === st.aktivni && (st.faze === 'tah' || st.faze === 'ustup')) { st.faze = 'cekani'; st.fazeCas = 0; }
    }
  }

  function letKrecka(st, k, dt, vrtule) {
    if (!vrtule) k.vy += G * dt;
    k.vy = Math.min(k.vy, 900);
    const kroku = Math.max(1, Math.ceil(Math.max(Math.abs(k.vx), Math.abs(k.vy)) * dt));
    const sdt = dt / kroku;
    for (let i = 0; i < kroku; i++) {
      const nx = k.x + k.vx * sdt, ny = k.y + k.vy * sdt;
      if (volnoTelo(st, nx, ny)) { k.x = nx; k.y = ny; continue; }
      // náraz jen jednou osou → klouzat po stěně / pod stropem
      // při stoupání (skok ke schodu) vodorovnou rychlost nechat – nad hranou poletí dál
      if (k.vx !== 0 && volnoTelo(st, k.x, ny) && (k.vy > 0 ? !podepren(st, k.x, Math.floor(ny)) : true)) { k.y = ny; if (k.vy >= 0) k.vx *= -0.25; continue; }
      if (k.vy < 0 && volnoTelo(st, nx, k.y)) { k.x = nx; k.vy *= -0.2; continue; }
      // náraz – přistání: nejnižší volná poloha těla přímo na zemi
      if (k.vy >= 0) {
        let yy = Math.floor(ny), pristani = null;
        for (; yy >= Math.floor(k.y) - 7; yy--) {
          if (volnoTelo(st, k.x, yy)) { if (podepren(st, k.x, yy)) pristani = yy; break; }
        }
        if (pristani !== null) {
          k.y = pristani;
          const v = k.vy;
          if (!vrtule && !k.bezPadu && v > PAD_BEZ_ZRANENI) { const z = Math.round((v - PAD_BEZ_ZRANENI) / 9); zran(st, k, z); udalost(st, { typ: 'pad', id: k.id, z }); }
          if (!vrtule) k.bezPadu = false;
          if (Math.abs(k.vx) > 140 && !vrtule) { k.vx *= 0.35; k.vy = -Math.min(120, v * 0.15); k.y -= 1; return; }
          k.vx = 0; k.vy = 0; k.naZemi = true; if (!vrtule) k.stav = 'stoji';
          udalost(st, { typ: 'dopad', x: k.x, y: k.y, v });
          return;
        }
      }
      const n = normala(st, nx, ny - STRED_Y, 12);
      const dot = k.vx * n.x + k.vy * n.y;
      if (dot < 0) { k.vx = (k.vx - 2 * dot * n.x) * 0.35; k.vy = (k.vy - 2 * dot * n.y) * 0.35; }
      // jestli jsme uvízli, vytlačit
      if (!volnoTelo(st, k.x, k.y)) {
        for (let d = 1; d < 25; d++) {
          if (volnoTelo(st, k.x + n.x * d, k.y + n.y * d)) { k.x += n.x * d; k.y += n.y * d; break; }
        }
      }
      if (Math.hypot(k.vx, k.vy) < 25) {
        // zaklíněný v úzkém místě – usadit na nejbližší volné poloze se zemí
        const y0 = Math.floor(k.y);
        for (let d = 0; d <= 6; d++) for (const yy of [y0 + d, y0 - d]) {
          if (volnoTelo(st, k.x, yy) && podepren(st, k.x, yy)) { k.y = yy; k.vx = 0; k.vy = 0; k.naZemi = true; if (!vrtule) k.stav = 'stoji'; return; }
        }
      }
      break;
    }
  }

  function chuze(st, k, smer, dt) {
    k.smer = smer;
    k.akum += CHUZE * dt;
    let krok = false;
    while (k.akum >= 1) {
      k.akum -= 1;
      const nx = k.x + smer;
      let ny = null;
      for (let d = 0; d <= 7; d++) if (volnoTelo(st, nx, k.y - d)) { ny = k.y - d; break; }
      if (ny === null) { k.akum = 0; break; }
      // dosednout
      let pad = 0;
      while (pad < 7 && !podepren(st, nx, ny)) { ny++; pad++; }
      if (!podepren(st, nx, ny)) { k.x = nx; k.y = ny - 7; k.naZemi = false; k.stav = 'leti'; k.vx = smer * 35; k.vy = 0; break; }
      if (!volnoTelo(st, nx, ny)) { k.akum = 0; break; }
      k.x = nx; k.y = ny; krok = true;
    }
    if (krok) k.stav = 'jde';
  }

  function krokVrtule(st, k, dt) {
    const v = st.vstup;
    const tah = k.id === st.aktivni && (st.faze === 'tah' || st.faze === 'ustup');
    let ax = 0, ay = 0;
    if (tah && k.palivo > 0) {
      if (v.vlevo) { ax = -380; k.smer = -1; }
      if (v.vpravo) { ax = 380; k.smer = 1; }
      if (v.nahoru || v.strilet) ay = -1000;
      if (ax || ay) k.palivo -= dt;
    }
    k.vx += ax * dt; k.vy += (ay + G) * dt;
    k.vx *= Math.pow(0.4, dt);
    k.vx = Math.max(-240, Math.min(240, k.vx)); k.vy = Math.max(-260, Math.min(400, k.vy));
    if (k.naZemi && ay < 0) { k.naZemi = false; k.y -= 1; }
    if (!k.naZemi) letKrecka(st, k, dt, true);
    zkontrolujVodu(st, k);
    if (k.palivo <= 0 || !tah) {
      k.stav = k.naZemi ? 'stoji' : 'leti'; k.palivo = 0;
    }
  }

  // ---------- lano s hákem ----------
  const LANO_MAX = 360;
  function vystrelLano(st, k) {
    const h = hlaven(k);
    let x = h.x, y = h.y;
    for (let d = 0; d < LANO_MAX; d += 2) {
      x += h.dx * 2; y += h.dy * 2;
      if (pevny(st, x, y)) {
        const c = stredKrecka(k);
        k.lano = { x, y, L: Math.max(24, Math.hypot(x - c.x, y - c.y)) };
        k.stav = 'lano'; k.naZemi = false; k._drzLano = true; k.y -= 1;
        udalost(st, { typ: 'lano', x, y });
        return true;
      }
      if (y < -300 || x < -100 || x > st.W + 100) break;
    }
    udalost(st, { typ: 'nelze', text: 'Hák nic nezachytil' });
    return false;
  }

  function pustLano(st, k) {
    k.lano = null; k.stav = k.naZemi ? 'stoji' : 'leti'; k.bezPadu = !k.naZemi;
    udalost(st, { typ: 'lanoPusteno', id: k.id });
  }

  function krokLana(st, k, dt) {
    const v = st.vstup, a = k.lano;
    const tah = k.id === st.aktivni && (st.faze === 'tah' || st.faze === 'ustup');
    let drzi = false;
    for (let dy = -2; dy <= 2 && !drzi; dy++) for (let dx = -2; dx <= 2; dx++) if (pevny(st, a.x + dx, a.y + dy)) { drzi = true; break; }
    if (!tah || !drzi) { pustLano(st, k); if (!k.naZemi) letKrecka(st, k, dt, false); return; }
    if (v.strilet && !k._drzLano) { pustLano(st, k); k._drzLano = true; st._drzel = true; return; }
    k._drzLano = !!v.strilet;
    if (v.nahoru) a.L = Math.max(18, a.L - 120 * dt);
    if (v.dolu) a.L = Math.min(LANO_MAX + 60, a.L + 120 * dt);
    const c0 = stredKrecka(k);
    const dist0 = Math.hypot(c0.x - a.x, c0.y - a.y);
    if (k.naZemi) {
      if (v.vlevo && !v.vpravo) chuze(st, k, -1, dt); else if (v.vpravo && !v.vlevo) chuze(st, k, 1, dt);
      if (dist0 > a.L + 1 || v.nahoru) { k.naZemi = false; k.y -= 1; }
      else return;
    }
    if (v.vlevo) { k.vx -= 330 * dt; k.smer = -1; }
    if (v.vpravo) { k.vx += 330 * dt; k.smer = 1; }
    k.vy += G * dt;
    k.vx *= Math.pow(0.85, dt); k.vy *= Math.pow(0.85, dt);
    letKrecka(st, k, dt, true);
    if (k.stav !== 'lano' || !k.lano) return;
    // vazba lana: střed těla nejdál L od háku
    const c = stredKrecka(k);
    const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
    if (d > a.L) {
      const nx = dx / d, ny = dy / d;
      const tx = a.x + nx * a.L, ty = a.y + ny * a.L + STRED_Y;
      if (volnoTelo(st, tx, ty)) { k.x = tx; k.y = ty; }
      else {
        // zkusit aspoň část cesty
        for (let f = 0.75; f > 0; f -= 0.25) {
          const px = k.x + (tx - k.x) * f, py = k.y + (ty - k.y) * f;
          if (volnoTelo(st, px, py)) { k.x = px; k.y = py; break; }
        }
      }
      const vr = k.vx * nx + k.vy * ny;
      if (vr > 0) { k.vx -= vr * nx; k.vy -= vr * ny; }
      if (k.naZemi && Math.hypot(stredKrecka(k).x - a.x, stredKrecka(k).y - a.y) > a.L + 2) k.naZemi = false;
    }
    zkontrolujVodu(st, k);
  }

  // ---------- předměty (bedny, pasti, hroby) ----------
  function krokPredmetu(st, dt) {
    for (const o of st.predmety) {
      if (o.pryc) continue;
      if (!o.naZemi) {
        o.vy = Math.min(o.vy + G * dt, o.padak ? 300 : 700);
        const kroku = Math.max(1, Math.ceil(Math.abs(o.vy) * dt));
        for (let i = 0; i < kroku; i++) {
          const ny = o.y + o.vy * dt / kroku;
          if (o.vy > 0 && naZemi(st, o.x, Math.ceil(ny))) { o.y = Math.ceil(ny); o.naZemi = true; o.vy = 0; o.padak = false; break; }
          o.y = ny;
        }
        if (o.y > st.voda) { o.pryc = true; udalost(st, { typ: 'splouchnuti', x: o.x, y: st.voda }); continue; }
      } else if (!naZemi(st, o.x, o.y)) { o.naZemi = false; }
      if (o.typ === 'bedna') {
        for (const k of st.krecci) {
          if (!k.zivy) continue;
          if (Math.abs(k.x - o.x) < 14 && Math.abs(k.y - 8 - (o.y - 8)) < 20) { seberBednu(st, k, o); break; }
        }
      } else if (o.typ === 'past') {
        o.t += dt;
        if (o.spusteno == null && o.t > 2) {
          for (const k of st.krecci) {
            if (k.zivy && Math.hypot(k.x - o.x, k.y - o.y) < 24) { o.spusteno = 0.9; udalost(st, { typ: 'past', x: o.x, y: o.y }); break; }
          }
        }
        if (o.spusteno != null) {
          o.spusteno -= dt;
          if (o.spusteno <= 0) { o.pryc = true; vybuch(st, o.x, o.y - 4, ZBRAN.past.r, ZBRAN.past.dmg); }
        }
      } else if (o.typ === 'petarda') {
        o.t += dt;
        if (o.t >= 5) { o.pryc = true; vybuch(st, o.x, o.y - 4, ZBRAN.petarda.r, ZBRAN.petarda.dmg); }
      }
    }
    st.predmety = st.predmety.filter(o => !o.pryc);
  }

  function seberBednu(st, k, o) {
    o.pryc = true;
    const tym = st.tymy[k.tym];
    let text, zbran = null;
    if (o.druh === 'zdravi') { k.hp += 25; k.zobrHp += 25; text = '+25 HP'; }
    else {
      const nab = o.druh === 'zbran' ? ['siska', 'meloun', 'petarda', 'past', 'cap', 'vcela'] : ['vrtule', 'teleport', 'prkno', 'vrtak'];
      const id = nab[Math.floor(st.rng() * nab.length)];
      if (tym.zbrane[id] >= 0) tym.zbrane[id]++;
      text = '+1 ' + ZBRAN[id].nazev; zbran = id;
    }
    udalost(st, { typ: 'bedna', x: o.x, y: o.y, text, zbran, id: k.id });
  }

  function shodBednu(st) {
    if (!st.nastaveni.bedny) return;
    if (st.predmety.filter(o => o.typ === 'bedna').length >= MAX_BEDEN) return;
    if (st.rng() > 0.4) return;
    const mista = mistaProStart(st, 23).filter(m => m.y < st.voda - 40);
    if (!mista.length) return;
    const m = mista[Math.floor(st.rng() * mista.length)];
    const r = st.rng();
    const druh = r < 0.4 ? 'zdravi' : r < 0.78 ? 'zbran' : 'nastroj';
    st.predmety.push({ typ: 'bedna', druh, x: m.x, y: Math.max(-40, m.y - 260), vy: 0, naZemi: false, padak: true, t: 0 });
    udalost(st, { typ: 'bednaPada', x: m.x });
  }

  // ---------- tahy ----------
  function zacniTah(st) {
    const n = st.tymy.length;
    for (let i = 1; i <= n; i++) {
      const ti = (st.tymNaTahu + i + n) % n;
      const t = st.tymy[ti];
      if (!tymZivy(st, t)) continue;
      // další živý křeček týmu
      for (let j = 0; j < t.krecci.length; j++) {
        const id = t.krecci[(t.poradi + j) % t.krecci.length];
        if (st.krecci[id].zivy) {
          t.poradi = (t.poradi + j + 1) % t.krecci.length;
          st.tymNaTahu = ti; st.aktivni = id;
          break;
        }
      }
      break;
    }
    const k = aktivniKrecek(st);
    st.faze = 'tah'; st.tahCas = st.nastaveni.casTahu; st.fazeCas = 0;
    st.sila = 0; st.nabiji = false; st.cil = null; st.strelZbyva = 0; st.poStrele = false; st.davka = null;
    st.tahu++; st.zbranTahu = null;
    if (st.stat) { st.stat.tahSkoda = 0; st.stat.tahVlastni = 0; st.stat.tahZabiti = 0; }
    if (st.tymNaTahu === prvniZivyTym(st)) st.kolo++;
    const tymT = st.tymy[st.tymNaTahu];
    st.zbran = tymT.posledni && tymT.zbrane[tymT.posledni] !== 0 ? tymT.posledni : 'mrkev';
    if (k) { k.stav = 'stoji'; }
    udalost(st, { typ: 'tah', id: st.aktivni, tym: st.tymNaTahu });
  }

  function prvniZivyTym(st) { return st.tymy.findIndex(t => tymZivy(st, t)); }

  function koncisTah(st) {
    // vyhodnocení po tahu: smrti, vítěz, bedny, voda, vítr
    for (const k of st.krecci) {
      if (k.zivy && k.hp <= 0) {
        k.zivy = false; k.hp = 0; k.stav = 'mrtvy';
        zapocitejSmrt(st, k);
        udalost(st, { typ: 'smrt', id: k.id, x: k.x, y: k.y });
        st.predmety.push({ typ: 'hrob', x: k.x, y: k.y, vy: 0, naZemi: false, t: 0, tym: k.tym });
        vybuch(st, k.x, k.y - 8, 22, 14);
      }
    }
    for (const k of st.krecci) { k.zobrHp = Math.max(0, k.hp); k.zraneni = 0; }
    if (st.stat) udalost(st, { typ: 'konecTahu', id: st.aktivni, skoda: st.stat.tahSkoda, vlastni: st.stat.tahVlastni || 0,
      zabiti: st.stat.tahZabiti || 0, zbran: st.zbranTahu, casVyprsel: st.tahCas <= 0 });
    if (st.stat && st.stat.tahSkoda > 0 && (!st.stat.nejRana || st.stat.tahSkoda > st.stat.nejRana.skoda)) {
      const a = st.krecci[st.aktivni];
      st.stat.nejRana = { skoda: st.stat.tahSkoda, krecek: a.id, tym: a.tym, zbran: st.zbranTahu, tah: st.tahu };
    }
    const zbyva = st.tymy.filter(t => tymZivy(st, t));
    if (zbyva.length <= 1) {
      st.faze = 'konec';
      st.vitez = zbyva.length ? zbyva[0].id : -1;
      udalost(st, { typ: 'konec', vitez: st.vitez });
      return;
    }
    st.vitr = noveVitr(st);
    if (st.nastaveni.nahlaSmrt > 0 && st.tahu >= st.nastaveni.nahlaSmrt) {
      st.voda = Math.max(st.H * 0.3, st.voda - 14);
      udalost(st, { typ: 'vodaStoupa', voda: st.voda });
    }
    shodBednu(st);
    st.faze = 'mezitah'; st.fazeCas = 0;
  }

  function vseKlidne(st) {
    if (st.strely.length || st.davka) return false;
    if (st._odlozene.length) return false;
    for (const k of st.krecci) if (k.zivy && (!k.naZemi || k.stav === 'vrta' || k.stav === 'vrtule' || k.stav === 'lano')) return false;
    for (const o of st.predmety) {
      if (!o.naZemi) return false;
      if (o.typ === 'petarda' || (o.typ === 'past' && o.spusteno != null)) return false;
    }
    return true;
  }

  // ---------- akce hráče ----------
  function muzeStrilet(st) {
    return st.faze === 'tah' && !st.poStrele || (st.faze === 'tah' && st.strelZbyva > 0);
  }

  function zvolZbran(st, id) {
    const t = st.tymy[st.tymNaTahu];
    if (!t || !ZBRAN[id] || t.zbrane[id] === 0) return false;
    if (st.faze !== 'tah' || st.strelZbyva > 0 || st.nabiji) return false;
    st.zbran = id; st.cil = null;
    if (id !== 'preskok' && id !== 'vlajka') t.posledni = id;
    return true;
  }

  function spotrebuj(st, id) {
    const t = st.tymy[st.tymNaTahu];
    if (t.zbrane[id] > 0) t.zbrane[id]--;
  }

  function poVystrelu(st, ukoncit) {
    st.poStrele = true;
    if (ukoncit === 'hned') { st.faze = 'cekani'; st.fazeCas = 0; return; }
    if (ukoncit) { st.faze = 'ustup'; st.fazeCas = 0; st.ustupCas = USTUP; st._ustupPohyb = false; }
  }

  function vystrel(st) {
    const k = aktivniKrecek(st); if (!k) return;
    const zb = ZBRAN[st.zbran];
    const h = hlaven(k, st);
    if ((zb.id === 'cap' || zb.id === 'prkno') && !st.cil) return;
    udalost(st, { typ: 'vystrel', zb: zb.id, x: h.x, y: h.y });
    if (zb.druh !== 'nastroj' && zb.id !== 'prkno' && zb.id !== 'teleport') st.zbranTahu = zb.id;
    if (zb.druh === 'strela' || zb.druh === 'hod') {
      const sp = STRELA_MAX * (0.12 + 0.88 * st.sila);
      const extra = {};
      if (zb.navadena) {
        extra.cil = st.cil;
        if (st.cil) {
          extra.vrchol = vrcholMezi(st, k.x, st.cil.x);
          // zkusit víc ústí (aktuální míření, směr k cíli, nahoru, šikmo) – raketa vyletí tím, odkud vede cesta
          const kSmer = st.cil.x >= k.x ? 1 : -1;
          const zkusit = [[k.smer, k.uhel], [kSmer, Math.atan2(-(st.cil.y - (k.y - HLAVEN_Y)), Math.abs(st.cil.x - k.x))], [kSmer, Math.PI / 2], [kSmer, 0.8], [-kSmer, 0.8], [kSmer, 0]];
          let cesta = null, hh = h;
          for (const [sm, u] of zkusit) {
            const dx = sm * Math.cos(u), dy = -Math.sin(u);
            const p0 = { x: k.x + dx * 12, y: k.y - HLAVEN_Y + dy * 12 };
            if (pevny(st, p0.x, p0.y)) continue;
            cesta = najdiCestu(st, p0.x, p0.y, st.cil.x, st.cil.y);
            if (cesta && cesta.length > 1) { hh = p0; break; }
          }
          if (cesta && cesta.length > 1) {
            extra.cesta = cesta;
            const sp0 = STRELA_MAX * 0.6, a0 = Math.atan2(cesta[1].y - hh.y, cesta[1].x - hh.x);
            novaStrela(st, zb, hh.x, hh.y, Math.cos(a0) * sp0, Math.sin(a0) * sp0, extra);
            spotrebuj(st, zb.id); st.sila = 0; st.nabiji = false; st.cil = null;
            poVystrelu(st, true);
            return;
          }
          udalost(st, { typ: 'nelze', text: 'Cíl je schovaný – raketa poletí naslepo' });
        }
      }
      if (zb.id === 'meloun') extra.tize = 1.15;
      novaStrela(st, zb, h.x, h.y, h.dx * sp, h.dy * sp, extra);
      spotrebuj(st, zb.id);
      st.sila = 0; st.nabiji = false; st.cil = null;
      poVystrelu(st, true);
    } else if (zb.druh === 'primo') {
      if (st.strelZbyva <= 0) { st.strelZbyva = zb.strel; spotrebuj(st, zb.id); }
      paprsek(st, k, zb);
      st.strelZbyva--;
      st.poStrele = true;
      if (st.strelZbyva <= 0) poVystrelu(st, true);
    } else if (zb.druh === 'davka') {
      st.davka = { zbyva: zb.strel, t: 0 };
      spotrebuj(st, zb.id);
      st.poStrele = true;
    } else if (zb.druh === 'blizko') {
      for (const o of st.krecci) {
        if (!o.zivy || o.id === k.id) continue;
        const dx = o.x - k.x, dy = (o.y - 9) - (k.y - 9);
        if (Math.sign(dx) !== k.smer && Math.abs(dx) > 3) continue;
        if (Math.abs(dx) < 24 && Math.abs(dy) < 20) {
          zran(st, o, zb.dmg);
          const a = Math.max(0.35, k.uhel), sila = zb.odhoz || 520;
          o.vx = k.smer * Math.cos(a) * sila; o.vy = -Math.sin(a) * sila;
          o.naZemi = false; o.stav = 'leti';
          udalost(st, { typ: 'uder', x: o.x, y: o.y - 9 });
        }
      }
      spotrebuj(st, zb.id);
      poVystrelu(st, true);
    } else if (zb.druh === 'poloz') {
      st.predmety.push({ typ: zb.id, x: k.x + k.smer * 6, y: k.y, vy: 0, naZemi: false, t: 0 });
      spotrebuj(st, zb.id);
      poVystrelu(st, true);
    } else if (zb.id === 'cap') {
      if (!st.cil) return;
      const zleva = st.cil.x > st.W / 2 ? 1 : -1; // letí odkud je víc místa
      const start = zleva > 0 ? -250 : st.W + 250;
      st.strely.push({ id: st.dalsiId++, typ: 'cap', zb: 'cap', x: start, y: Math.max(-60, Math.min(st.cil.y - 260, 120)), vx: zleva * 420, vy: 0,
        t: 0, vajec: 5, cilX: st.cil.x, cilY: st.cil.y, dalsiVejce: st.cil.x - zleva * 60, uhel: 0 });
      spotrebuj(st, zb.id); st.cil = null;
      poVystrelu(st, true);
    } else if (zb.id === 'teleport') {
      if (!st.cil || !volnoTelo(st, st.cil.x, st.cil.y) || st.cil.y > st.voda - 20 || st.cil.x < 0 || st.cil.x > st.W) {
        udalost(st, { typ: 'nelze', text: 'Sem se přenést nejde' }); st.cil = null; return;
      }
      udalost(st, { typ: 'teleport', x: k.x, y: k.y, x2: st.cil.x, y2: st.cil.y });
      k.x = st.cil.x; k.y = st.cil.y; k.vx = 0; k.vy = 0; k.naZemi = false; k.stav = 'leti';
      spotrebuj(st, zb.id); st.cil = null;
      poVystrelu(st, true);
    } else if (zb.id === 'prkno') {
      if (!st.cil) return;
      if (!polozPrkno(st, st.cil.x, st.cil.y, st.prknoUhel, k)) { udalost(st, { typ: 'nelze', text: 'Nosník sem nejde (daleko nebo na hadovi)' }); st.cil = null; return; }
      spotrebuj(st, zb.id); st.cil = null;
      st.zbran = 'mrkev';
    } else if (zb.id === 'vrtak') {
      k.stav = 'vrta'; k.vrtCas = 2.6; k.naZemi = false;
      spotrebuj(st, zb.id); st.zbran = 'mrkev';
    } else if (zb.id === 'lano') {
      if (vystrelLano(st, k)) spotrebuj(st, zb.id);
    } else if (zb.id === 'vrtule') {
      k.stav = 'vrtule'; k.palivo = 4; k.naZemi = false; k.vy = -80;
      spotrebuj(st, zb.id); st.zbran = 'mrkev';
    } else if (zb.id === 'vlajka') {
      const t = st.tymy[st.tymNaTahu];
      t.vzdal = true;
      t.krecci.forEach(id => { const kk = st.krecci[id]; if (kk.zivy) kk.hp = 0; });
      udalost(st, { typ: 'vzdal', tym: t.id });
      poVystrelu(st, 'hned');
    } else if (zb.id === 'preskok') {
      poVystrelu(st, 'hned');
    }
  }

  const PRKNO_D = 72, PRKNO_S = 7;
  function bodyPrkna(x, y, uhel) {
    const c = Math.cos(uhel), s = Math.sin(uhel);
    const body = [];
    for (let u = -PRKNO_D / 2; u <= PRKNO_D / 2; u += 0.5) for (let v = -PRKNO_S / 2; v <= PRKNO_S / 2; v += 0.5) body.push([x + u * c - v * s, y + u * s + v * c]);
    return body;
  }
  function polozPrkno(st, x, y, uhel, k) {
    if (Math.hypot(x - k.x, y - (k.y - STRED_Y)) > 190) return false;
    for (const o of st.krecci) {
      if (!o.zivy) continue;
      // vzdálenost středu křečka od úsečky prkna
      const c = Math.cos(uhel), s = Math.sin(uhel);
      const dx = o.x - x, dy = o.y - STRED_Y - y;
      const u = Math.max(-PRKNO_D / 2, Math.min(PRKNO_D / 2, dx * c + dy * s));
      if (Math.hypot(dx - u * c, dy - u * s) < 20) return false;
    }
    for (const [px, py] of bodyPrkna(x, y, uhel)) {
      const xx = Math.round(px), yy = Math.round(py);
      if (xx >= 0 && xx < st.W && yy >= 0 && yy < st.H) st.maska[yy * st.W + xx] = 1;
    }
    if (st.prkna) st.prkna.push({ x, y, uhel });
    udalost(st, { typ: 'prkno', x, y, uhel, d: PRKNO_D, s: PRKNO_S });
    return true;
  }

  function paprsek(st, k, zb, odchylka) {
    const h = hlaven(k, st);
    if (odchylka) { const c = Math.cos(odchylka), s2 = Math.sin(odchylka); const dx = h.dx * c - h.dy * s2, dy = h.dx * s2 + h.dy * c; h.dx = dx; h.dy = dy; }
    let x = h.x, y = h.y;
    const prima0 = zb.prima != null ? zb.prima : 6, odh0 = zb.odhoz || 140;
    let prima = prima0, odh = odh0, dmgV = zb.dmg - prima0, rV = zb.r;
    for (let i = 0; i < 1400; i += 2) {
      x += h.dx * 2; y += h.dy * 2;
      let zasah = null;
      let zona = null;
      for (const o of st.krecci) {
        if (!o.zivy || o.id === k.id) continue;
        zona = zasahTela(o, x, y);
        if (zona) { zasah = o; break; }
      }
      if (zasah) {
        if (zb.dosah) {   // brokovnice: zblízka zničující, s dálkou slábne
          const f = Math.max(0.12, 1 - Math.hypot(x - h.x, y - h.y) / zb.dosah);
          prima = Math.round(prima0 * f); odh = odh0 * f; dmgV = Math.round((zb.dmg - prima0 * 0.5) * f); rV = Math.max(6, zb.r * (0.5 + f / 2));
        }
        udalost(st, { typ: 'zona', id: zasah.id, zona, zb: zb.id });
        zran(st, zasah, Math.round(prima * (zona === 'hlava' ? 2 : zona === 'ocas' ? 0.6 : 1)));
        zasah.vx += h.dx * odh; zasah.vy += h.dy * odh - odh * 0.4; zasah.naZemi = false; if (zasah.stav !== 'lano') zasah.stav = 'leti';
        vybuch(st, x, y, rV, Math.max(1, dmgV));
        udalost(st, { typ: 'paprsek', x1: h.x, y1: h.y, x2: x, y2: y, zb: zb.id, zasah: true });
        return;
      }
      if (pevny(st, x, y) || st.predmety.some(o => o.typ === 'lahev' && Math.abs(o.x - x) < 5 && Math.abs(o.y - 8 - y) < 9)) {
        const f = zb.dosah ? Math.max(0.12, 1 - Math.hypot(x - h.x, y - h.y) / zb.dosah) : 1;
        vybuch(st, x, y, zb.dosah ? Math.max(6, zb.r * (0.5 + f / 2)) : zb.r, Math.max(1, Math.round(zb.dmg * f)));
        udalost(st, { typ: 'paprsek', x1: h.x, y1: h.y, x2: x, y2: y, zb: zb.id });
        return;
      }
      if (y > st.voda || x < -100 || x > st.W + 100 || y < -400) break;
    }
    udalost(st, { typ: 'paprsek', x1: h.x, y1: h.y, x2: x, y2: y, zb: zb.id });
  }

  // ---------- hlavní krok ----------
  function krok(st, dt) {
    dt = dt || DT;
    st.cas += dt; st.tik++;
    st._odlozene = st._odlozene || [];
    const v = st.vstup;
    const k = aktivniKrecek(st);

    if (st.faze === 'priprava') {
      st.fazeCas -= dt;
      for (const kk of st.krecci) krokKrecka(st, kk, dt);
      if (st.fazeCas <= 0) zacniTah(st);
    } else if (st.faze === 'tah' || st.faze === 'ustup') {
      if (st.faze === 'tah') { st.tahCas -= dt; if (st.tahCas <= 0) { st.nabiji = false; st.faze = 'cekani'; st.fazeCas = 0; } }
      else {
        st.ustupCas -= dt; st.fazeCas += dt;
        if (v.vlevo || v.vpravo || v.skok || v.zpet || v.nahoru || (k && k.stav !== 'stoji')) st._ustupPohyb = true;
        // kdo po výstřelu neutíká, nemusí čekat celé 3 s
        if (st.ustupCas <= 0 || (!st._ustupPohyb && st.fazeCas > 0.8 && vseKlidne(st))) { st.faze = 'cekani'; st.fazeCas = 0; }
      }
      if (k && k.zivy && (st.faze === 'tah' || st.faze === 'ustup')) ovladani(st, k, v, dt);
      if (st.davka) {
        if (st.faze !== 'tah' || !k || !k.zivy) st.davka = null;
        else if ((st.davka.t -= dt) <= 0) {
          const zb = ZBRAN.samopal;
          paprsek(st, k, zb, (st.rng() * 2 - 1) * zb.rozptyl);
          st.davka.t = zb.interval;
          if (--st.davka.zbyva <= 0) { st.davka = null; if (st.faze === 'tah') poVystrelu(st, true); }
        }
      }
    } else if (st.faze === 'cekani') {
      st.fazeCas += dt;
      if (st.fazeCas > 0.3 && vseKlidne(st)) koncisTah(st);
      if (st.fazeCas > 25) { st.strely = []; st._odlozene = []; }
      if (st.fazeCas > 40) koncisTah(st);
    } else if (st.faze === 'mezitah') {
      st.fazeCas += dt;
      if (st.fazeCas > 0.35 && vseKlidne(st)) zacniTah(st);
      else if (st.fazeCas > 12) zacniTah(st);
    }

    if (st.faze !== 'priprava') {
      krokStrel(st, dt);
      for (const kk of st.krecci) krokKrecka(st, kk, dt);
      krokPredmetu(st, dt);
      const odl = st._odlozene; st._odlozene = [];
      for (const o of odl) { if (o.lahev) udalost(st, { typ: 'lahev', x: o.x, y: o.y }); vybuch(st, o.x, o.y, o.r, o.dmg); }
    }
    // hrany vstupu
    v.skok = v.zpet = v.klik = v.otoc = false;
  }

  function ovladani(st, k, v, dt) {
    if (k.stav === 'vrtule' || k.stav === 'vrta' || k.stav === 'lano') return;   // ovládají se v krokVrtule / krokLana
    const zb = ZBRAN[st.zbran];
    if (v.otoc) k.smer = v.otoc;
    if (k.naZemi && !st.nabiji) {
      if (v.vlevo && !v.vpravo) chuze(st, k, -1, dt);
      else if (v.vpravo && !v.vlevo) chuze(st, k, 1, dt);
      else if (k.stav === 'jde') k.stav = 'stoji';
      if (v.skok) { k.vx = k.smer * 150; k.vy = -250; k.naZemi = false; k.stav = 'leti'; k.y -= 1; udalost(st, { typ: 'skok', id: k.id }); }
      else if (v.zpet) { k.vx = -k.smer * 55; k.vy = -390; k.naZemi = false; k.stav = 'leti'; k.y -= 1; udalost(st, { typ: 'skok', id: k.id }); }
    }
    if (st.faze !== 'tah') return;
    // míření
    if (st.zbran === 'prkno') {
      if (v.nahoru) st.prknoUhel -= 1.4 * dt;
      if (v.dolu) st.prknoUhel += 1.4 * dt;
    } else {
      if (v.nahoru) k.uhel = Math.min(Math.PI / 2, k.uhel + 1.5 * dt);
      if (v.dolu) k.uhel = Math.max(-Math.PI / 2, k.uhel - 1.5 * dt);
    }
    if (v.klik && v.cil && (zb.druh === 'cil' || zb.navadena)) st.cil = { x: v.cil.x, y: v.cil.y };
    const muze = !st.poStrele || st.strelZbyva > 0;
    if (muze) {
      if (NABIJENA(zb)) {
        if (zb.navadena && !st.cil) { if (v.strilet && !st._hlasil) { udalost(st, { typ: 'nelze', text: 'Nejdřív klikni na cíl' }); st._hlasil = true; } if (!v.strilet) st._hlasil = false; }
        else if (v.strilet) {
          st.nabiji = true;
          st.sila = Math.min(1, st.sila + dt / 1.1);
          if (st.sila >= 1) vystrel(st);
        } else if (st.nabiji) vystrel(st);
      } else if (v.strilet && !st._drzel) {
        if (zb.druh === 'cil' && !st.cil && v.cil) st.cil = { x: v.cil.x, y: v.cil.y };
        if (zb.druh === 'cil' && !st.cil) udalost(st, { typ: 'nelze', text: 'Klikni na místo v mapě' });
        else vystrel(st);
      }
      // u nástrojů klik rovnou provede akci
      if (v.klik && zb.druh === 'cil' && st.cil) vystrel(st);
    }
    st._drzel = !!v.strilet;
  }

  const K = {
    DT, G, TELO_W, TELO_H, STRED_Y, HLAVEN_Y, VYSKA_ZASAHU, zasahTela, vzdalenostTela, STRELA_MAX, VITR_SILA, ZBRANE, ZBRAN, BARVY_TYMU, NABIJENA,
    rngNovy, noveJmeno, pevny, volnoTelo, naZemi, podepren, vyrizni, normala, generujTeren, novaHra, krok,
    zvolZbran, aktivniKrecek, zivi, tymZivy, hlaven, stredKrecka, krokStrely, mistaNaPovrchu,
    vybuch, PRKNO_D, PRKNO_S, pevneMisto, mistaProStart, vrcholMezi, najdiCestu, polozPrkno, vseKlidne, muzeStrilet, chuze,
    obnov, serializuj, odhoz, simulujOdhoz, LANO_MAX,
  };
  global.KRECCI = K;
})(typeof window !== 'undefined' ? window : globalThis);
