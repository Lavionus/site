/* ============================================================
   Vrána v pasti – herní jádro (bez DOM, testuje se v node).
   Pevný krok 1/60 s, souřadnice v pixelech, dlaždice 8 px.
   Svět = mřížka obrazovek 40 × 22 dlaždic (320 × 176 px);
   kamera vždy ukazuje celou obrazovku, ve které je hrdina.
   ============================================================ */
var VRANA = (typeof VRANA !== 'undefined') ? VRANA : (typeof global !== 'undefined' && global.VRANA) || {};
if (typeof global !== 'undefined') global.VRANA = VRANA;

(function (V) {
  'use strict';

  const T = 8, SL = 40, RA = 22;          // dlaždice, šířka a výška obrazovky v dlaždicích
  const DT = 1 / 60;
  const F = {
    gravitace: 800, maxPad: 320,
    chuze: 72, plazeni: 30, zrychleni: 900, brzda: 1400, vzduch: 300,
    skok: 230,                            // ≈ 33 px výšky (vyleze na 3 dlaždice, na 4 ne)
    kojot: 0.08,                          // tolerance skoku chvíli po opuštění hrany
    lezeni: 52,
  };
  const HRAC = { w: 8, h: 20, hPlaz: 10 };
  const SMRT = 1.1;                       // délka animace smrti (s)
  const ZIVOTY = 6;
  // režimy: přátelský = kontrolní bod v každé obrazovce, klasika = jen na začátku patra a méně životů
  const REZIMY = { pratelsky: { zivoty: 6 }, klasika: { zivoty: 3 } };
  const ZASOBY = { naboje: 6, dynamit: 6, max: 9 };
  const STRELA = { v: 260, pauza: 0.35, w: 4, h: 1 };
  const DYNAMIT = { roznetka: 2.0, smrt: 20, skala: 18, pauza: 0.4, w: 4, h: 6 };   // poloměry v px od nejbližšího bodu
  const HUL = { trvani: 0.28, uder: 0.07, dosah: 14 };
  // předměty: znak v mapě → co dává
  const PREDMETY = {
    a: { druh: 'naboje', pocet: 6 }, d: { druh: 'dynamit', pocet: 3 },
    $: { druh: 'mince', body: 100 }, '*': { druh: 'artefakt', body: 500 },
  };
  // háky pro další moduly (pasti, nepřátelé): funkce(st, …) → true = událost spotřebována
  const HAKY = { strela: [], vybuch: [], hul: [], krok: [], hluk: [] };

  // ---------- svět ----------
  function nactiSvet(def, volby) {
    volby = volby || {};
    let mx = 0, my = 0;
    for (const m of def.mistnosti) { mx = Math.max(mx, m.x); my = Math.max(my, m.y); }
    const sirka = (mx + 1) * SL, vyska = (my + 1) * RA;
    const dl = new Array(sirka * vyska).fill('#');      // kde místnost není, je skála
    const st = {
      T, SL, RA, sirka, vyska, dlazdice: dl, id: def.id, nazev: def.nazev,
      mistnosti: {}, start: null, cile: [],
      hrac: null, cas: 0, udalosti: [], konec: null,      // konec: null | 'cil' | 'prohra'
      rezim: REZIMY[volby.rezim] ? volby.rezim : 'pratelsky',
      zivoty: volby.zivoty || (REZIMY[volby.rezim] || REZIMY.pratelsky).zivoty, umrti: 0,
      mistnost: null, kontrola: null, cekaKontrola: false, navstivene: new Set(),
      zasoby: { naboje: volby.naboje ?? ZASOBY.naboje, dynamit: volby.dynamit ?? ZASOBY.dynamit },
      body: 0, predmety: [], strely: [], naloze: [], pasti: [], nepratele: [], plosiny: [], verze: 0,      // verze = počítadlo změn dlaždic (překreslení)
    };
    for (const m of def.mistnosti) {
      st.mistnosti[m.x + ',' + m.y] = { x: m.x, y: m.y, nazev: m.nazev, ozdoby: m.ozdoby || [], tma: !!m.tma };
      for (let y = 0; y < RA; y++) {
        const r = m.mapa[y];
        for (let x = 0; x < SL; x++) {
          let c = r[x];
          const gx = m.x * SL + x, gy = m.y * RA + y;
          if (c === 'P') { st.start = { x: gx * T + T / 2, y: (gy + 1) * T }; c = '.'; }
          else if (c === 'E') { st.cile.push({ x: gx * T, y: (gy - 1) * T, w: T, h: 2 * T }); c = '.'; }
          else if (c === 'Q' || c === 'H') { st.plosiny.push({ id: st.plosiny.length, osa: c === 'Q' ? 'v' : 'h', tx: gx, ty: gy, x: gx * T, y: gy * T, w: PLOSINA.w, h: PLOSINA.h }); c = '.'; }
          else if (V.PASTI_ZNAKY && V.PASTI_ZNAKY[c]) c = V.PASTI_ZNAKY[c](st, gx, gy);   // past nechá svou dlaždici
          else if (V.NEPRATELE_ZNAKY && V.NEPRATELE_ZNAKY[c]) c = V.NEPRATELE_ZNAKY[c](st, gx, gy);
          else if (PREDMETY[c]) { st.predmety.push(Object.assign({ id: st.predmety.length, znak: c, x: gx * T, y: gy * T, w: T, h: T, sebrano: false }, PREDMETY[c])); c = '.'; }
          dl[gy * sirka + gx] = c;
        }
      }
    }
    if (!st.start) throw new Error('Svět „' + def.nazev + '“ nemá start P');
    // pohyblivé plošiny: rozsah do zarážek k (ve stejném sloupci / řádku), jinak jen vlastní poloha
    for (const p of st.plosiny) {
      const zar = (dx, dy) => { let x = p.tx, y = p.ty; for (let i = 0; i < 60; i++) { x += dx; y += dy; const c = dlazdice(st, x, y); if (c === 'k') return p.osa === 'v' ? y : x; if (pevna(c)) break; } return p.osa === 'v' ? p.ty : p.tx; };
      if (p.osa === 'v') { p.min = zar(0, -1) * T; p.max = zar(0, 1) * T; p.v = PLOSINA.vSvisla; }
      else { p.min = zar(-1, 0) * T; p.max = (zar(1, 0) + 1) * T - p.w; p.v = PLOSINA.vVodorovna; }
      p.smer = 1; p.cekani = 0.3; p.dx = 0; p.dy = 0;
      p.mistnost = mistnostBodu(p.x + 1, p.y + 1);
    }
    st.zarazky = [];
    for (let i = 0; i < dl.length; i++) if (dl[i] === 'k') { st.zarazky.push({ tx: i % sirka, ty: Math.floor(i / sirka) }); dl[i] = '.'; }
    st.hrac = novyHrac(st.start.x, st.start.y);
    hlidejMistnost(st);
    ulozKontrolu(st);
    return st;
  }

  function novyHrac(x, yPata) {
    return {
      x: x - HRAC.w / 2, y: yPata - HRAC.h, w: HRAC.w, h: HRAC.h,
      vx: 0, vy: 0, smer: 1, naZemi: false, kojot: 0,
      leze: false, plazi: false, drziSkok: false,
      mrtvy: 0, pricina: null, krok: 0,
      drzi: {}, pauza: 0, hul: 0, hulUder: false, strelba: 0,
    };
  }

  // ---------- dlaždice ----------
  function dlazdice(st, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= st.sirka || ty >= st.vyska) return '#';
    return st.dlazdice[ty * st.sirka + tx];
  }
  // pevné dlaždice (skála, křehká skála, zavřená mříž; pasti.js přidá své) a dlaždice, které nesou jen shora
  const PEVNE = new Set(['#', 'X', 'G', '<', '>']);   // < > dopravníkový pás (pevný, posouvá stojícího)
  const PAS = 40;                                        // rychlost pásu px/s
  const PLOSINA = { w: 16, h: 4, vSvisla: 32, vVodorovna: 36, cekani: 0.6 };
  const NESE = new Set(['=']);
  const pevna = c => PEVNE.has(c);
  const zebrik = c => c === '|';
  // nese shora: prkno, nebo horní příčka žebříku
  const nese = (st, tx, ty) => { const c = dlazdice(st, tx, ty); return NESE.has(c) || (c === '|' && dlazdice(st, tx, ty - 1) !== '|'); };

  // poslední dlaždice, do které zasahuje úsečka končící v souřadnici k (necelé souřadnice!)
  const kon = k => Math.ceil(k / T) - 1;

  function volno(st, x, y, w, h) {
    const x0 = Math.floor(x / T), x1 = kon(x + w);
    const y0 = Math.floor(y / T), y1 = kon(y + h);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (pevna(dlazdice(st, tx, ty))) return false;
    return true;
  }

  // ---------- pohyb s kolizemi ----------
  function posunX(st, h, dx) {
    if (!dx) return false;
    h.x += dx;
    const y0 = Math.floor(h.y / T), y1 = kon(h.y + h.h);
    if (dx > 0) {
      const tx = kon(h.x + h.w);
      for (let ty = y0; ty <= y1; ty++) if (pevna(dlazdice(st, tx, ty))) { h.x = tx * T - h.w; h.vx = 0; return true; }
    } else {
      const tx = Math.floor(h.x / T);
      for (let ty = y0; ty <= y1; ty++) if (pevna(dlazdice(st, tx, ty))) { h.x = (tx + 1) * T; h.vx = 0; return true; }
    }
    return false;
  }

  // propadni = ignorovat prkna a příčky (slézání žebříku)
  function posunY(st, h, dy, propadni) {
    h.naZemi = false;
    if (h.naPlosine !== undefined) h.naPlosine = null;
    if (!dy) return false;
    const x0 = Math.floor(h.x / T), x1 = kon(h.x + h.w);
    const pataPred = h.y + h.h;
    h.y += dy;
    if (dy > 0 && !propadni && st.plosiny) for (const p of st.plosiny) {
      if (pataPred <= p.y + 0.01 && h.y + h.h >= p.y && h.x < p.x + p.w && h.x + h.w > p.x) {
        h.y = p.y - h.h; h.vy = 0; h.naZemi = true; h.naPlosine = p.id; return true;
      }
    }
    if (dy > 0) {
      const ty = kon(h.y + h.h);
      for (let tx = x0; tx <= x1; tx++) {
        const c = dlazdice(st, tx, ty);
        if (pevna(c) || (!propadni && nese(st, tx, ty) && pataPred <= ty * T)) {
          h.y = ty * T - h.h; h.vy = 0; h.naZemi = true; return true;
        }
      }
    } else {
      const ty = Math.floor(h.y / T);
      for (let tx = x0; tx <= x1; tx++) if (pevna(dlazdice(st, tx, ty))) { h.y = (ty + 1) * T; h.vy = 0; return true; }
    }
    return false;
  }

  // stojí na něčem? (bez pohybu)
  function podepreny(st, h) {
    if (st.plosiny) for (const p of st.plosiny) if (Math.abs(h.y + h.h - p.y) < 0.5 && h.x < p.x + p.w && h.x + h.w > p.x) return true;
    const ty = Math.floor((h.y + h.h) / T);
    if ((h.y + h.h) % T !== 0) return false;
    const x0 = Math.floor(h.x / T), x1 = kon(h.x + h.w);
    for (let tx = x0; tx <= x1; tx++) if (pevna(dlazdice(st, tx, ty)) || nese(st, tx, ty)) return true;
    return false;
  }

  // ---------- obrazovky a kontrolní body ----------
  function mistnostBodu(x, y) { return Math.floor(x / (SL * T)) + ',' + Math.floor(y / (RA * T)); }
  function mistnostHrace(st) { const h = st.hrac; return mistnostBodu(h.x + h.w / 2, h.y + h.h / 2); }

  function hlidejMistnost(st) {
    const k = mistnostHrace(st);
    if (k === st.mistnost) return;
    const prvni = st.mistnost === null;
    const patro = k.split(',')[1];
    st.mistnost = k;
    // klasika: nový kontrolní bod jen při vstupu do jiného patra (nebo na začátku)
    if (st.rezim !== 'klasika' || prvni || !st.kontrola || st.kontrola.mistnost.split(',')[1] !== patro) st.cekaKontrola = true;
    const nova = !st.navstivene.has(k);
    st.navstivene.add(k);
    if (!prvni) st.udalosti.push({ typ: 'mistnost', mistnost: k, nova });
  }

  // kontrolní bod = první místo v nové obrazovce, kde hrdina stojí (nebo visí na žebříku)
  function ulozKontrolu(st) {
    const h = st.hrac;
    st.kontrola = { x: h.x, y: h.y, h: h.h, smer: h.smer, leze: h.leze, plazi: h.plazi, mistnost: st.mistnost,
      // stav světa při vstupu do obrazovky: po smrti se vrátí (zásoby, body, rozbité zdi, sebrané věci)
      zasoby: Object.assign({}, st.zasoby), body: st.body, dlazdice: st.dlazdice.slice(), sebrano: st.predmety.map(p => p.sebrano), pasti: JSON.stringify(st.pasti), nepratele: JSON.stringify(st.nepratele), plosiny: JSON.stringify(st.plosiny) };
    st.cekaKontrola = false;
  }

  function obnov(st) {
    const k = st.kontrola, h = st.hrac;
    Object.assign(h, { x: k.x, y: k.y, h: k.h, smer: k.smer, leze: k.leze, plazi: k.plazi,
      vx: 0, vy: 0, mrtvy: 0, pricina: null, naZemi: false, kojot: 0, drziSkok: true, drzi: { strelba: true, dynamit: true, hul: true },
      pauza: 0, hul: 0, hulUder: false, strelba: 0 });
    st.mistnost = k.mistnost;
    st.zasoby = Object.assign({}, k.zasoby); st.body = k.body;
    st.dlazdice = k.dlazdice.slice();
    k.sebrano.forEach((b, i) => { st.predmety[i].sebrano = b; });
    st.pasti = JSON.parse(k.pasti);
    st.nepratele = JSON.parse(k.nepratele);
    st.plosiny = JSON.parse(k.plosiny); h.naPlosine = null;
    st.strely.length = 0; st.naloze.length = 0; st.verze++;
    st.udalosti.push({ typ: 'obnova' });
  }

  function zemri(st, pricina) {
    const h = st.hrac;
    if (h.mrtvy > 0 || st.konec) return;
    h.mrtvy = SMRT; h.pricina = pricina; h.vx = 0; h.vy = 0;
    st.umrti++;
    st.zivoty--;
    st.udalosti.push({ typ: 'smrt', pricina });
  }

  // ---------- krok simulace ----------
  // vstup: { vlevo, vpravo, nahoru, dolu, skok } – stav kláves v tomto snímku
  function krok(st, vstup) {
    vstup = vstup || {};
    st.cas += DT;
    if (st.konec) return;
    const h = st.hrac;

    if (h.mrtvy > 0) {
      h.mrtvy -= DT;
      if (h.mrtvy <= 0) {
        if (st.zivoty <= 0) { h.mrtvy = 0.0001; st.konec = 'prohra'; st.udalosti.push({ typ: 'prohra' }); }
        else obnov(st);
      }
      return;
    }

    pohybPlosin(st, h);
    const smer = (vstup.vpravo ? 1 : 0) - (vstup.vlevo ? 1 : 0);
    const tx = Math.floor((h.x + h.w / 2) / T);
    const nohyTy = kon(h.y + h.h);
    const uZebriku = zebrik(dlazdice(st, tx, nohyTy)) || zebrik(dlazdice(st, tx, Math.floor((h.y + h.h / 2) / T)));
    const nadZebrikem = podepreny(st, h) && zebrik(dlazdice(st, tx, nohyTy + 1));
    const skokVstup = vstup.skok || (vstup.nahoru && !uZebriku);
    const novySkok = skokVstup && !h.drziSkok;
    h.drziSkok = !!(vstup.skok || vstup.nahoru);

    // --- výzbroj: revolver, dynamit, hůl ---
    const nova = k => vstup[k] && !h.drzi[k];
    h.pauza = Math.max(0, h.pauza - DT); h.strelba = Math.max(0, h.strelba - DT);
    if (!h.leze && h.pauza <= 0 && h.hul <= 0) {
      if (nova('strelba')) vystrel(st, h);
      else if (nova('dynamit')) poloz(st, h);
      else if (nova('hul')) { h.hul = HUL.trvani; h.hulUder = false; st.udalosti.push({ typ: 'hul' }); }
    }
    h.drzi = { strelba: !!vstup.strelba, dynamit: !!vstup.dynamit, hul: !!vstup.hul };
    if (h.hul > 0) {
      h.hul -= DT;
      if (!h.hulUder && HUL.trvani - h.hul >= HUL.uder) { h.hulUder = true; stouchni(st, h); }
    }

    // --- nástup na žebřík ---
    // vleže nad žebříkem: šipka dolů = vstát a slézt (když je nad hlavou místo)
    if (!h.leze && h.plazi && vstup.dolu && nadZebrikem && volno(st, h.x, h.y + h.h - HRAC.h, h.w, HRAC.h)) {
      h.y += h.h - HRAC.h; h.h = HRAC.h; h.plazi = false;
    }
    if (!h.leze && !h.plazi) {
      if ((vstup.nahoru && uZebriku) || (vstup.dolu && nadZebrikem)) {
        h.leze = true; h.vx = 0; h.vy = 0;
        h.x = tx * T + (T - h.w) / 2;
      }
    }

    if (h.leze) {
      krokZebrik(st, h, vstup, smer, tx);
    } else {
      // --- plazení ---
      const naZemi = podepreny(st, h);
      if (naZemi && vstup.dolu && !h.plazi) {
        h.y += h.h - HRAC.hPlaz; h.h = HRAC.hPlaz; h.plazi = true;
      } else if (h.plazi && (!vstup.dolu || !naZemi)) {
        const nh = HRAC.h, ny = h.y + h.h - nh;
        if (volno(st, h.x, ny, h.w, nh)) { h.y = ny; h.h = nh; h.plazi = false; }
      }

      // --- vodorovně ---
      const max = h.plazi ? F.plazeni : F.chuze;
      const sm = h.hul > 0 && naZemi ? 0 : smer;          // při šťouchání stojí
      if (sm) h.smer = sm;
      const cil = sm * max;
      const zr = naZemi ? (smer ? F.zrychleni : F.brzda) : F.vzduch;
      if (h.vx < cil) h.vx = Math.min(cil, h.vx + zr * DT);
      else if (h.vx > cil) h.vx = Math.max(cil, h.vx - zr * DT);

      // --- skok ---
      if (naZemi) h.kojot = F.kojot; else h.kojot = Math.max(0, h.kojot - DT);
      if (novySkok && h.kojot > 0 && !h.plazi) {
        h.vy = -F.skok; h.kojot = 0;
        st.udalosti.push({ typ: 'skok' });
      }

      h.vy = Math.min(F.maxPad, h.vy + F.gravitace * DT);
      posunX(st, h, h.vx * DT);
      if (naZemi) { const pas = pasPod(st, h); if (pas) posunX(st, h, pas * PAS * DT); }
      const vyPred = h.vy;
      posunY(st, h, h.vy * DT, false);
      if (h.naZemi && vyPred > 200) st.udalosti.push({ typ: 'dopad' });
      if (h.naZemi && Math.abs(h.vx) > 1) h.krok += Math.abs(h.vx) * DT;
    }

    krokStrel(st);
    krokNaloze(st);
    for (const f of HAKY.krok) f(st);
    if (h.mrtvy > 0) return;
    seber(st, h);

    hlidejMistnost(st);
    if (st.cekaKontrola && (h.leze || podepreny(st, h))) ulozKontrolu(st);

    // --- nebezpečí a cíl ---
    if (naBodacich(st, h)) zemri(st, 'bodaky');
    if (vMracich(st, h)) zemri(st, 'pad');
    for (const c of st.cile) if (prekryv(h, c)) { st.konec = 'cil'; st.udalosti.push({ typ: 'cil' }); break; }
  }

  function krokZebrik(st, h, vstup, smer, tx) {
    h.vx = 0;
    // odstoupit stranou: jen když je pod nohama pevná zem / prkno nebo stranou (spadne)
    if (smer && !vstup.nahoru && !vstup.dolu) {
      h.leze = false; h.smer = smer;
      return;
    }
    const dy = (vstup.nahoru ? -1 : vstup.dolu ? 1 : 0) * F.lezeni * DT;
    if (dy < 0) {
      const ny = h.y + dy;
      if (!volno(st, h.x, ny, h.w, h.h)) return;               // hlava o strop
      h.y = ny;
      const pata = kon(h.y + h.h);
      if (!zebrik(dlazdice(st, tx, pata))) {                      // nohy nad horní příčkou → stoupne si
        h.y = (pata + 1) * T - h.h; h.leze = false; h.vy = 0; h.naZemi = true;
      }
      h.krok += -dy;
    } else if (dy > 0) {
      posunY(st, h, dy, true);
      h.krok += dy;
      if (h.naZemi) { h.leze = false; return; }
      const pata = kon(h.y + h.h), stred = Math.floor((h.y + h.h / 2) / T);
      if (!zebrik(dlazdice(st, tx, pata)) && !zebrik(dlazdice(st, tx, stred))) h.leze = false;   // sjel ze spodku žebříku
    }
  }

  // ---------- pohyblivé plošiny a pásy ----------
  function pohybPlosin(st, h) {
    for (const p of st.plosiny) {
      p.dx = 0; p.dy = 0;
      if (p.mistnost !== st.mistnost || p.min === p.max) continue;
      if (p.cekani > 0) { p.cekani -= DT; continue; }
      const k = p.osa === 'v' ? 'y' : 'x';
      let n = p[k] + p.smer * p.v * DT;
      if (n >= p.max) { n = p.max; p.smer = -1; p.cekani = PLOSINA.cekani; }
      else if (n <= p.min) { n = p.min; p.smer = 1; p.cekani = PLOSINA.cekani; }
      if (k === 'y') p.dy = n - p.y; else p.dx = n - p.x;
      p[k] = n;
      if (h.naPlosine !== p.id || h.mrtvy > 0) continue;
      if (p.dx) posunX(st, h, p.dx);
      if (p.dy > 0) h.y += p.dy;
      else if (p.dy < 0) { if (volno(st, h.x, h.y + p.dy, h.w, h.h)) h.y += p.dy; else h.naPlosine = null; }   // strop: sklouzne
    }
  }
  function pasPod(st, h) {
    if ((h.y + h.h) % T !== 0) return 0;
    const ty = (h.y + h.h) / T;
    for (let tx = Math.floor(h.x / T); tx <= kon(h.x + h.w); tx++) { const c = dlazdice(st, tx, ty); if (c === '<') return -1; if (c === '>') return 1; }
    return 0;
  }

  // ---------- výzbroj ----------
  function vystrel(st, h) {
    if (st.zasoby.naboje <= 0) { h.pauza = 0.3; st.udalosti.push({ typ: 'naprazdno', co: 'naboje' }); return; }
    st.zasoby.naboje--;
    const y = h.y + (h.plazi ? 4 : 9);
    const x = h.smer > 0 ? h.x + h.w : h.x - STRELA.w;
    st.strely.push({ x, y, w: STRELA.w, h: STRELA.h, vx: h.smer * STRELA.v, mistnost: st.mistnost });
    h.pauza = STRELA.pauza; h.strelba = 0.15;
    st.udalosti.push({ typ: 'vystrel', x: h.smer > 0 ? x + STRELA.w : x, y, smer: h.smer });
    for (const f of HAKY.hluk) f(st, x, y);
  }

  function krokStrel(st) {
    for (let i = st.strely.length - 1; i >= 0; i--) {
      const s = st.strely[i];
      s.x += s.vx * DT;
      let pryc = false;
      for (const f of HAKY.strela) if (f(st, s)) { pryc = true; break; }
      if (!pryc) {
        const tx = Math.floor((s.vx > 0 ? s.x + s.w : s.x) / T), ty = Math.floor(s.y / T);
        if (pevna(dlazdice(st, tx, ty))) { pryc = true; st.udalosti.push({ typ: 'zasah', x: s.vx > 0 ? tx * T : (tx + 1) * T, y: s.y, co: dlazdice(st, tx, ty) }); }
        else if (mistnostBodu(s.x + s.w / 2, s.y) !== s.mistnost) pryc = true;   // střela platí jen na své obrazovce
      }
      if (pryc) st.strely.splice(i, 1);
    }
  }

  function poloz(st, h) {
    if (st.zasoby.dynamit <= 0) { h.pauza = 0.3; st.udalosti.push({ typ: 'naprazdno', co: 'dynamit' }); return; }
    if (st.naloze.length) return;                         // najednou jen jedna nálož
    st.zasoby.dynamit--;
    st.naloze.push({ x: h.x + h.w / 2 - DYNAMIT.w / 2, y: h.y + h.h - DYNAMIT.h, w: DYNAMIT.w, h: DYNAMIT.h, vy: 0, t: DYNAMIT.roznetka });
    h.pauza = DYNAMIT.pauza;
    st.udalosti.push({ typ: 'zapal' });
  }

  function krokNaloze(st) {
    for (let i = st.naloze.length - 1; i >= 0; i--) {
      const n = st.naloze[i];
      n.vy = Math.min(F.maxPad, n.vy + F.gravitace * DT);
      posunY(st, n, n.vy * DT, false);
      n.t -= DT;
      if (n.t <= 0) { st.naloze.splice(i, 1); vybuch(st, n.x + n.w / 2, n.y + n.h / 2); }
    }
  }

  // vzdálenost bodu od obdélníku (0 uvnitř)
  function vzdal(r, x, y) {
    const dx = Math.max(r.x - x, 0, x - (r.x + r.w)), dy = Math.max(r.y - y, 0, y - (r.y + r.h));
    return Math.hypot(dx, dy);
  }

  function vybuch(st, x, y) {
    st.udalosti.push({ typ: 'vybuch', x, y });
    const r = Math.ceil(DYNAMIT.skala / T) + 1, cx = Math.floor(x / T), cy = Math.floor(y / T);
    let zmena = false;
    for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
      if (dlazdice(st, tx, ty) !== 'X') continue;
      if (vzdal({ x: tx * T, y: ty * T, w: T, h: T }, x, y) > DYNAMIT.skala) continue;
      st.dlazdice[ty * st.sirka + tx] = '.'; zmena = true;
      st.udalosti.push({ typ: 'sut', x: tx * T + T / 2, y: ty * T + T / 2 });
    }
    if (zmena) st.verze++;
    for (const f of HAKY.vybuch) f(st, x, y);
    for (const f of HAKY.hluk) f(st, x, y);
    if (vzdal(st.hrac, x, y) <= DYNAMIT.smrt) zemri(st, 'vybuch');
  }

  // šťouchnutí holí: oblast před hrdinou od pasu po kousek pod nohy
  function oblastHole(h) {
    const y = h.plazi ? h.y : h.y + 6;
    return { x: h.smer > 0 ? h.x + h.w : h.x - HUL.dosah, y, w: HUL.dosah, h: h.y + h.h + 2 - y };
  }

  function stouchni(st, h) {
    const o = oblastHole(h);
    for (const f of HAKY.hul) if (f(st, o)) return;
    const x0 = Math.floor(o.x / T), x1 = kon(o.x + o.w), y0 = Math.floor(o.y / T), y1 = kon(o.y + o.h);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = dlazdice(st, tx, ty);
      if (c === 'L' || c === 'l') { prepniPaku(st, tx, ty); return; }
    }
    st.udalosti.push({ typ: 'stouch', x: h.smer > 0 ? o.x + o.w : o.x, y: o.y + o.h - 3 });
  }

  // páka přepne všechny mříže ve své obrazovce (mříž se nezavře na hrdinovi)
  function prepniPaku(st, tx, ty) {
    const i = ty * st.sirka + tx;
    st.dlazdice[i] = st.dlazdice[i] === 'L' ? 'l' : 'L';
    const rx = Math.floor(tx / SL) * SL, ry = Math.floor(ty / RA) * RA;
    for (let y = ry; y < ry + RA; y++) for (let x = rx; x < rx + SL; x++) {
      const j = y * st.sirka + x, c = st.dlazdice[j];
      if (c === 'G') st.dlazdice[j] = 'g';
      else if (c === 'g' && !prekryv(st.hrac, { x: x * T, y: y * T, w: T, h: T })) st.dlazdice[j] = 'G';
    }
    st.verze++;
    st.udalosti.push({ typ: 'paka', x: tx * T + T / 2, y: ty * T + T / 2 });
  }

  function seber(st, h) {
    for (const p of st.predmety) {
      if (p.sebrano || !prekryv(h, p)) continue;
      p.sebrano = true;
      if (p.druh === 'naboje' || p.druh === 'dynamit') st.zasoby[p.druh] = Math.min(ZASOBY.max, st.zasoby[p.druh] + p.pocet);
      if (p.body) st.body += p.body;
      st.udalosti.push({ typ: 'sebrano', druh: p.druh, x: p.x + T / 2, y: p.y, body: p.body || 0 });
    }
  }

  // mraky pod vzducholodí (dlaždice ','): kdo do nich spadne, je pryč
  function vMracich(st, o) {
    const x0 = Math.floor(o.x / T), x1 = kon(o.x + o.w), y0 = Math.floor(o.y / T), y1 = kon(o.y + o.h);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (dlazdice(st, tx, ty) === ',') return true;
    return false;
  }
  function naBodacich(st, h) {
    const x0 = Math.floor(h.x / T), x1 = kon(h.x + h.w);
    const y0 = Math.floor(h.y / T), y1 = kon(h.y + h.h);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (dlazdice(st, tx, ty) !== '^') continue;
      // smrtelná je jen špička: dolních 5 px dlaždice a pata hrdiny v ní
      if (h.y + h.h > ty * T + 3 && h.x + h.w > tx * T + 1 && h.x < tx * T + T - 1) return true;
    }
    return false;
  }

  const prekryv = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  Object.assign(V, {
    T, SL, RA, DT, F, HRAC, ZIVOTY, REZIMY, PAS, PLOSINA, pasPod, vMracich, ZASOBY, STRELA, DYNAMIT, HUL, PREDMETY, HAKY,
    vybuch, oblastHole, pevna, kon, PEVNE, NESE, posunX, posunY, vzdal,
    // stojí hrdina (nebo cokoli s x/y/w/h) na dlaždici tx,ty?
    stojiNa: (h, tx, ty) => !h.leze && Math.abs(h.y + h.h - ty * T) < 0.01 && h.x < (tx + 1) * T && h.x + h.w > tx * T,
    nactiSvet, krok, dlazdice, nese, volno, podepreny, mistnostHrace, mistnostBodu, zemri, prekryv,
    znovuObrazovka: st => { if (!st.konec && st.hrac.mrtvy <= 0) obnov(st); },   // R: zpět na vstup (bez ztráty života)
  });
})(VRANA);
