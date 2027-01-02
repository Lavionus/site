/* ============================================================
   forecast-vitr.js – předpovědní mapa větru (záložka „Mapa větru“
   ve forecast.html).

   VITR_JADRO = výpočty bez DOM (testuje _test/forecast_vitr_test.js),
   FC_VITR    = mapa, animace proudění, časový pás.

   Data: Open-Meteo, síť bodů přes výřez mapy. Každý bod se do limitu
   API počítá jako samostatné volání (600 za minutu, 10 000 za den), proto:
     - síť je pevně ukotvená a kroky se půlí – při posunu a změně měřítka
       se dřív stažené body použijí znovu,
     - jedno volání smí mít až 10 veličin, takže se všechny výšky berou najednou
       (přepnutí vrstvy pak nic nestojí),
     - body se pamatují hodinu v IndexedDB,
     - RozpocetVolani hlídá počet za minutu; když nestačí, vezme se
       řidší síť a podrobná se dotáhne později.
   ============================================================ */
(function (globalni) {
  'use strict';

  // =========================================================
  // JÁDRO
  // =========================================================
  const HODINA = 3600e3;
  const KROKY = [8, 4, 2, 1, 0.5, 0.25];      // stupně zeměpisné šířky; délka × POMER_DELKY
  const POMER_DELKY = 1.5;                    // v ~50° s. š. jsou pak rozestupy v obou směrech podobné
  const MAX_LAT = 88;

  const STRANY = ['S', 'SSV', 'SV', 'VSV', 'V', 'VJV', 'JV', 'JJV', 'J', 'JJZ', 'JZ', 'ZJZ', 'Z', 'ZSZ', 'SZ', 'SSZ'];
  // dolní mez v m/s, česky podle ČHMÚ
  const BEAUFORT = [[0, 'bezvětří'], [0.3, 'vánek'], [1.6, 'větřík'], [3.4, 'slabý vítr'], [5.5, 'mírný vítr'],
    [8, 'čerstvý vítr'], [10.8, 'silný vítr'], [13.9, 'mírný vichr'], [17.2, 'čerstvý vichr'], [20.8, 'silný vichr'],
    [24.5, 'plný vichr'], [28.5, 'vichřice'], [32.7, 'orkán']];
  // Jas stupnice roste až po žlutou (15 m/s); odtud výstražné barvy karty „Vítr“ (windRiskLevel)
  const STUPNICE = [[0, [28, 48, 92]], [3, [28, 92, 138]], [6, [25, 140, 140]], [10, [76, 180, 96]], [15, [255, 215, 0]],
    [20, [255, 152, 0]], [25, [255, 87, 34]], [30, [170, 50, 190]], [45, [240, 170, 255]]];

  const normDelka = l => { const x = ((l + 180) % 360 + 360) % 360 - 180; return Math.round(x * 1000) / 1000; };
  const klicBodu = (lat, lon) => lat + ',' + normDelka(lon);

  /** Síť bodů s daným krokem, která s okrajem jednoho pole pokryje výřez { s, j, z, v } (sever, jih, západ, východ). */
  function mrizka(vyrez, krok) {
    const kx = krok * POMER_DELKY;
    const i0 = Math.max(Math.floor(vyrez.j / krok) - 1, Math.ceil(-MAX_LAT / krok));
    const i1 = Math.min(Math.ceil(vyrez.s / krok) + 1, Math.floor(MAX_LAT / krok));
    const k0 = Math.floor(vyrez.z / kx) - 1, k1 = Math.ceil(vyrez.v / kx) + 1;
    return { krok, kx, lat0: i0 * krok, lon0: k0 * kx, radku: Math.max(0, i1 - i0 + 1), sloupcu: k1 - k0 + 1 };
  }
  const pocetBodu = m => m.radku * m.sloupcu;
  function bodyMrizky(m) {
    const b = [];
    for (let r = 0; r < m.radku; r++) for (let s = 0; s < m.sloupcu; s++) b.push([m.lat0 + r * m.krok, normDelka(m.lon0 + s * m.kx)]);
    return b;
  }
  /** Nejjemnější síť, která má nejvýš max bodů (od kroku s indexem od). */
  function zvolMrizku(vyrez, max, od) {
    for (let i = KROKY.length - 1; i >= 0; i--) {
      if (od != null && i > od) continue;
      const m = mrizka(vyrez, KROKY[i]);
      if (pocetBodu(m) <= max || i === 0) return m;
    }
  }

  /** Meteorologický směr (odkud vane, °) a rychlost → složky k východu a k severu. */
  function slozky(rychlost, smer) {
    const a = smer * Math.PI / 180;
    return [-rychlost * Math.sin(a), -rychlost * Math.cos(a)];
  }
  const smerZ = (u, v) => (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360;
  const stranaCs = smer => STRANY[Math.round(smer / 22.5) % 16];
  function beaufort(ms) {
    let i = BEAUFORT.length - 1;
    while (i > 0 && ms < BEAUFORT[i][0]) i--;
    return { stupen: i, nazev: BEAUFORT[i][1] };
  }
  function barva(ms) {
    const s = STUPNICE;
    if (!(ms > 0)) return s[0][1];
    for (let i = 1; i < s.length; i++) {
      if (ms <= s[i][0]) {
        const t = (ms - s[i - 1][0]) / (s[i][0] - s[i - 1][0]);
        return s[i][1].map((c, k) => Math.round(s[i - 1][1][k] + (c - s[i - 1][1][k]) * t));
      }
    }
    return s[s.length - 1][1];
  }

  /** Jedno místo z odpovědi API → { t0, n, d } ; d = [u, v, rychlost, náraz] za každou hodinu. */
  function zOdpovedi(misto, vrstva) {
    const h = misto.hourly, sp = h[vrstva.rychlost], sm = h[vrstva.smer], na = vrstva.naraz ? h[vrstva.naraz] : null;
    const n = h.time.length, d = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const ok = sp[i] != null && sm[i] != null;
      const [u, v] = ok ? slozky(sp[i], sm[i]) : [NaN, NaN];
      d[i * 4] = u; d[i * 4 + 1] = v; d[i * 4 + 2] = ok ? sp[i] : NaN;
      d[i * 4 + 3] = na && na[i] != null ? na[i] : (ok ? sp[i] : NaN);
    }
    return { t0: h.time[0] * 1000, n, d };
  }
  /** Hodnoty řady v čase t (ms), mezi hodinami lineárně; mimo rozsah NaN. */
  function vCase(rada, t, ven, o) {
    const x = rada ? (t - rada.t0) / HODINA : -1;
    if (!(x >= 0 && x <= rada.n - 1)) { ven[o] = ven[o + 1] = ven[o + 2] = ven[o + 3] = NaN; return; }
    const i = Math.min(Math.floor(x), Math.max(0, rada.n - 2)), f = x - i, j = Math.min(i + 1, rada.n - 1);
    for (let k = 0; k < 4; k++) ven[o + k] = rada.d[i * 4 + k] * (1 - f) + rada.d[j * 4 + k] * f;
  }

  const catmull = (f, w) => {
    w[0] = ((-f + 2) * f - 1) * f / 2; w[1] = ((3 * f - 5) * f * f + 2) / 2;
    w[2] = ((-3 * f + 4) * f + 1) * f / 2; w[3] = (f - 1) * f * f / 2;
  };
  /** Pole hodnot [u, v, rychlost, náraz] pro pravoúhlou síť obrazovky: laty = šířka řádků, lony = délka sloupců.
   *  uzly = hodnoty v uzlech sítě m po řádcích. Hladká (Catmull-Rom) interpolace, mimo síť NaN. */
  function pole(m, uzly, laty, lony) {
    const W = lony.length, H = laty.length, ven = new Float32Array(W * H * 4).fill(NaN);
    const w = [0, 0, 0, 0], sl = m.sloupcu, radek = new Float32Array(sl * 4);
    const vahy = [], ix = [];
    for (let x = 0; x < W; x++) {
      const g = (lony[x] - m.lon0) / m.kx;
      if (!(g >= 0 && g <= sl - 1)) { ix.push(null); vahy.push(null); continue; }
      const i = Math.min(Math.floor(g), Math.max(0, sl - 2)); catmull(g - i, w);
      ix.push([Math.max(0, i - 1), i, Math.min(sl - 1, i + 1), Math.min(sl - 1, i + 2)]); vahy.push(w.slice());
    }
    for (let y = 0; y < H; y++) {
      const g = (laty[y] - m.lat0) / m.krok;
      if (!(g >= 0 && g <= m.radku - 1)) continue;
      const i = Math.min(Math.floor(g), Math.max(0, m.radku - 2)); catmull(g - i, w);
      const r = [Math.max(0, i - 1), i, Math.min(m.radku - 1, i + 1), Math.min(m.radku - 1, i + 2)];
      for (let k = 0; k < sl * 4; k++) {
        radek[k] = w[0] * uzly[r[0] * sl * 4 + k] + w[1] * uzly[r[1] * sl * 4 + k] + w[2] * uzly[r[2] * sl * 4 + k] + w[3] * uzly[r[3] * sl * 4 + k];
      }
      for (let x = 0; x < W; x++) {
        const q = ix[x]; if (!q) continue;
        const v = vahy[x], o = (y * W + x) * 4;
        for (let k = 0; k < 4; k++) ven[o + k] = v[0] * radek[q[0] * 4 + k] + v[1] * radek[q[1] * 4 + k] + v[2] * radek[q[2] * 4 + k] + v[3] * radek[q[3] * 4 + k];
        // hladká křivka umí mezi uzly podstřelit
        if (ven[o + 2] < 0) ven[o + 2] = 0;
        if (ven[o + 3] < ven[o + 2]) ven[o + 3] = ven[o + 2];
      }
    }
    return ven;
  }

  /** Počítadlo volání API v posuvném okně. */
  class RozpocetVolani {
    constructor(limit, okno) { this.limit = limit; this.okno = okno; this.z = []; this.stopDo = 0; }
    volno(ted) {
      if (ted < this.stopDo) return 0;
      this.z = this.z.filter(x => ted - x.t < this.okno);
      return this.limit - this.z.reduce((a, x) => a + x.n, 0);
    }
    utrat(n, ted) { this.z.push({ t: ted, n }); }
    /** Za kolik ms bude volno aspoň n volání. */
    zaJakDlouho(n, ted) {
      if (ted < this.stopDo) return this.stopDo - ted;
      let chybi = Math.min(n, this.limit) - this.volno(ted);
      for (const x of this.z) { if (chybi <= 0) break; chybi -= x.n; if (chybi <= 0) return x.t + this.okno - ted; }
      return 0;
    }
  }

  const JEDNOTKY = { 'm/s': [1, 1], 'km/h': [3.6, 0], 'kt': [1.943844, 0] };
  const cisloCs = (ms, jednotka) => { const [k, d] = JEDNOTKY[jednotka]; return (ms * k).toFixed(d).replace('.', ','); };

  const JADRO = { HODINA, KROKY, POMER_DELKY, STUPNICE, BEAUFORT, JEDNOTKY, normDelka, klicBodu, mrizka, pocetBodu, bodyMrizky, zvolMrizku,
    slozky, smerZ, beaufort, barva, zOdpovedi, vCase, pole, RozpocetVolani, cislo: cisloCs, strana: stranaCs };
  if (typeof module !== 'undefined' && module.exports) { module.exports = JADRO; return; }
  globalni.VITR_JADRO = JADRO;

  // =========================================================
  // STRÁNKA
  // =========================================================
  const VRSTVY = {
    vitr:   { nazev: 'Vítr u země', data: 'zem', hodnota: 2 },
    narazy: { nazev: 'Nárazy u země', data: 'zem', hodnota: 3 },
    v100:   { nazev: 'Vítr 100 m nad zemí', data: 'v100', hodnota: 2 },
    h850:   { nazev: 'Vítr v 1 500 m n. m.', data: 'h850', hodnota: 2 },
    h700:   { nazev: 'Vítr v 3 000 m n. m.', data: 'h700', hodnota: 2 }
  };
  const DATA = {
    zem:  { rychlost: 'wind_speed_10m', smer: 'wind_direction_10m', naraz: 'wind_gusts_10m' },
    v100: { rychlost: 'wind_speed_100m', smer: 'wind_direction_100m' },
    h850: { rychlost: 'wind_speed_850hPa', smer: 'wind_direction_850hPa' },
    h700: { rychlost: 'wind_speed_700hPa', smer: 'wind_direction_700hPa' }
  };
  // na přeložené stránce mezinárodní zkratky směrů a desetinná tečka
  const cesky = () => !globalni.I18N || /^cs/i.test(I18N.locale);
  const strana = smer => cesky() ? JADRO.strana(smer) : ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(smer / 22.5) % 16];
  const cislo = (ms, j) => cesky() ? JADRO.cislo(ms, j) : JADRO.cislo(ms, j).replace(',', '.');
  const HODIN = 72;
  const PLATNOST = HODINA;
  const MAX_BODU = 320;
  const DAVKA = 100;          // bodů v jednom požadavku (délka adresy, postupné dotahování)
  const BUNKA = 6;            // px obrazovky na políčko barevné plochy
  const KLIC = 'webapp_forecast_vitr';

  const $ = id => document.getElementById(id);
  const rozpocet = new RozpocetVolani(450, 60e3);   // rezerva do 600 pro zbytek stránky
  let sklad = null;            // Map(klíč → { cas, rady: { zem, v100, h850, h700 } })
  let volby = { vrstva: 'vitr', zobrazeni: '', jednotka: 'm/s' };
  let okoli = null, mapa = null, platnoPole = null, platnoProud = null, znacka = null;
  let sit = null;              // { m, body } – síť, ze které se právě kreslí
  let hodnoty = null, poleW = 0, poleH = 0;
  let cas = 0, zacatek = 0;    // vybraný čas a první hodina pásu (ms)
  let bod = null;              // sledované místo { lat, lon, nazev, zMapy }
  let hraje = false, casHrani = 0, generace = 0, timerDat = null, timerZnovu = null, stahujeSe = 0;
  let castice = [], posledniSnimek = 0, rafId = 0, videt = false;

  const malyPohyb = () => !!(globalni.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const aktivni = () => videt && !document.hidden && $('vitr-tab').classList.contains('active');
  function ulozVolby() { try { localStorage.setItem(KLIC, JSON.stringify(volby)); } catch (e) { /* plné úložiště */ } }
  function nactiVolby() {
    try { Object.assign(volby, JSON.parse(localStorage.getItem(KLIC)) || {}); } catch (e) { /* poškozený zápis */ }
    if (!VRSTVY[volby.vrstva]) volby.vrstva = 'vitr';
    if (!JEDNOTKY[volby.jednotka]) volby.jednotka = 'm/s';
    if (volby.zobrazeni !== 'proud' && volby.zobrazeni !== 'sipky') volby.zobrazeni = malyPohyb() ? 'sipky' : 'proud';
  }

  // --- paměť stažených bodů ---
  let dbSlib = null;
  function db() {
    return dbSlib || (dbSlib = new Promise((ok, chyba) => {
      const r = indexedDB.open('webapp_forecast_vitr_body', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('body');
      r.onsuccess = () => ok(r.result); r.onerror = () => chyba(r.error);
    }));
  }
  async function zPameti() {
    if (sklad) return sklad;
    let m = new Map();
    try {
      const d = await db();
      const z = await new Promise((ok, chyba) => { const r = d.transaction('body').objectStore('body').get('vse'); r.onsuccess = () => ok(r.result); r.onerror = () => chyba(r.error); });
      if (z instanceof Map) m = new Map([...z].filter(([, b]) => Date.now() - b.cas < PLATNOST));
    } catch (e) { /* bez IndexedDB se jen nic nepamatuje */ }
    return sklad || (sklad = m);
  }
  async function doPameti() {
    try {
      const body = [...sklad].filter(([, b]) => Date.now() - b.cas < PLATNOST).slice(-2000);
      (await db()).transaction('body', 'readwrite').objectStore('body').put(new Map(body), 'vse');
    } catch (e) { /* nic */ }
  }

  class ChybaLimitu extends Error {}
  async function stahni(body) {
    rozpocet.utrat(body.length, Date.now());
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + body.map(b => b[0]).join(',') + '&longitude=' + body.map(b => b[1]).join(',') +
      '&hourly=' + Object.values(DATA).flatMap(v => [v.rychlost, v.smer, v.naraz]).filter(Boolean).join(',') +
      '&wind_speed_unit=ms&timeformat=unixtime&timezone=GMT&forecast_hours=' + (HODIN + 2);
    const r = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined });
    if (r.status === 429) {
      const duvod = await r.text().catch(() => '');
      rozpocet.stopDo = Date.now() + (/minute/i.test(duvod) ? 61e3 : 15 * 60e3);
      rozpocet.duvod = duvod;
      throw new ChybaLimitu(duvod);
    }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), mista = Array.isArray(j) ? j : [j];
    const ted = Date.now(), m = await zPameti();
    mista.forEach((x, i) => m.set(klicBodu(body[i][0], body[i][1]), { cas: ted, rady: Object.fromEntries(Object.entries(DATA).map(([k, v]) => [k, zOdpovedi(x, v)])) }));
  }

  function stav(druh, text) {
    const el = $('vitr-status'); if (!el) return;
    el.className = 'status-indicator' + (druh ? ' ' + druh : '');
    $('vitr-status-text').textContent = text;
  }
  function vyrez() {
    const b = mapa.getBounds();
    return { s: b.getNorth(), j: b.getSouth(), z: b.getWest(), v: b.getEast() };
  }
  const cerstvy = z => z && Date.now() - z.cas < PLATNOST;

  /** Zajistí data pro výřez mapy: co chybí, stáhne; při nedostatku volání vezme řidší síť. */
  async function nactiData() {
    if (!mapa || !aktivni()) return;
    clearTimeout(timerZnovu);
    const g = ++generace, m = await zPameti();
    if (g !== generace) return;
    const v = vyrez(), nej = zvolMrizku(v, MAX_BODU);
    const chybiV = x => bodyMrizky(x).filter(b => !cerstvy(m.get(klicBodu(b[0], b[1]))));
    let volba = nej, chybi = chybiV(nej), volno = rozpocet.volno(Date.now());
    const chteno = chybi.length;
    for (let i = KROKY.indexOf(nej.krok) - 1; chybi.length > volno && i >= 0; i--) { volba = mrizka(v, KROKY[i]); chybi = chybiV(volba); }
    const znovu = text => {
      const za = Math.max(3000, rozpocet.zaJakDlouho(chteno, Date.now()) + 500);
      timerZnovu = setTimeout(nactiData, za);
      stav('loading', text);
    };
    if (chybi.length > volno) { znovu('Limit služby je vyčerpaný, data doplním za chvíli.'); return; }
    if (chybi.length) {
      stahujeSe++;
      stav('loading', 'Stahuji předpověď větru…');
      const davky = [];
      for (let i = 0; i < chybi.length; i += DAVKA) davky.push(chybi.slice(i, i + DAVKA));
      let chyba = null;
      const vysl = await Promise.allSettled(davky.map(stahni));
      vysl.forEach(x => { if (x.status === 'rejected' && !(chyba instanceof ChybaLimitu)) chyba = x.reason; });
      stahujeSe--;
      doPameti();
      if (g !== generace) return;
      if (chyba) {
        if (chyba instanceof ChybaLimitu) return nactiData();   // volno je teď 0: ukáže hrubší síť, má-li ji, a počká
        stav('error', navigator.onLine === false ? 'Jste bez internetu – vítr se nepodařilo stáhnout.' : 'Předpověď větru se nepodařilo stáhnout.');
        $('vitrZnovu').hidden = false;
        return;
      }
    }
    $('vitrZnovu').hidden = true;
    sit = { m: volba, body: bodyMrizky(volba).map(b => m.get(klicBodu(b[0], b[1]))) };
    prepocti();
    if (volba !== nej) znovu('Zobrazuji hrubší síť, podrobnější doplním za chvíli.');
    else {
      const nejstarsi = Math.min(...bodyMrizky(volba).map(b => m.get(klicBodu(b[0], b[1])).cas));
      stav('', 'Předpověď stažena v ' + new Date(nejstarsi).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }));
      $('vitrRozestup').textContent = 'Rozestup bodů asi ' + Math.round(volba.krok * 111) + ' km';
      timerZnovu = setTimeout(nactiData, Math.max(60e3, nejstarsi + PLATNOST - Date.now() + 1000));   // po hodině obnovit
    }
  }

  // --- kreslení ---
  function prichytPlatna() {
    const v = mapa.getSize(), nula = mapa.containerPointToLayerPoint([0, 0]), dpr = Math.min(globalni.devicePixelRatio || 1, 1.5);
    poleW = Math.ceil(v.x / BUNKA) + 1; poleH = Math.ceil(v.y / BUNKA) + 1;
    platnoPole.width = poleW; platnoPole.height = poleH;
    platnoPole.style.width = poleW * BUNKA + 'px'; platnoPole.style.height = poleH * BUNKA + 'px';
    platnoProud.width = Math.round(v.x * dpr); platnoProud.height = Math.round(v.y * dpr);
    platnoProud.style.width = v.x + 'px'; platnoProud.style.height = v.y + 'px';
    platnoProud._dpr = dpr;
    L.DomUtil.setPosition(platnoPole, nula); L.DomUtil.setPosition(platnoProud, nula);
    castice = [];
  }

  /** Spočítá pole větru pro výřez a vybraný čas a překreslí barvy. */
  function prepocti() {
    if (!mapa || !sit || !poleW) return;
    const uzly = new Float32Array(sit.body.length * 4), data = VRSTVY[volby.vrstva].data;
    sit.body.forEach((b, i) => vCase(b && b.rady[data], cas, uzly, i * 4));
    const laty = [], lony = [];
    for (let y = 0; y < poleH; y++) laty.push(mapa.containerPointToLatLng([0, (y + 0.5) * BUNKA]).lat);
    for (let x = 0; x < poleW; x++) lony.push(mapa.containerPointToLatLng([(x + 0.5) * BUNKA, 0]).lng);
    hodnoty = pole(sit.m, uzly, laty, lony);
    const ctx = platnoPole.getContext('2d'), obr = ctx.createImageData(poleW, poleH), k = VRSTVY[volby.vrstva].hodnota;
    for (let i = 0; i < poleW * poleH; i++) {
      const h = hodnoty[i * 4 + k];
      if (h !== h) continue;
      const b = barva(h);
      obr.data[i * 4] = b[0]; obr.data[i * 4 + 1] = b[1]; obr.data[i * 4 + 2] = b[2]; obr.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(obr, 0, 0);
    if (volby.zobrazeni === 'sipky') nakresliSipky(); else spustProud();
    popisBodu();
  }
  function hodnotaV(x, y) {
    const i = Math.floor(x / BUNKA), j = Math.floor(y / BUNKA);
    return hodnoty && i >= 0 && j >= 0 && i < poleW && j < poleH ? (j * poleW + i) * 4 : -1;
  }

  function nakresliSipky() {
    const ctx = platnoProud.getContext('2d'), d = platnoProud._dpr, W = platnoProud.width / d, H = platnoProud.height / d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const ROZ = W < 500 ? 54 : 64, k = VRSTVY[volby.vrstva].hodnota;
    for (let y = ROZ / 2; y < H; y += ROZ) for (let x = ROZ / 2; x < W; x += ROZ) {
      const o = hodnotaV(x, y); if (o < 0) continue;
      const u = hodnoty[o], v = hodnoty[o + 1], r = hodnoty[o + k];
      if (u !== u) continue;
      const a = Math.atan2(-v, u), del = 8 + Math.min(8, r * 0.5);
      ctx.save();
      ctx.translate(x, y - 6);
      if (r >= 0.5) {
        ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-del, 0); ctx.lineTo(del, 0); ctx.moveTo(del - 6, -4.5); ctx.lineTo(del, 0); ctx.lineTo(del - 6, 4.5);
      } else { ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); }
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      const t = JEDNOTKY[volby.jednotka][0] === 1 ? String(Math.round(r)) : cislo(r, volby.jednotka);
      ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 3; ctx.strokeText(t, x, y + 16);
      ctx.fillStyle = '#fff'; ctx.fillText(t, x, y + 16);
    }
  }

  function novaCastice(c, W, H) { c.x = Math.random() * W; c.y = Math.random() * H; c.vek = 0; c.zivot = 1.2 + Math.random() * 2.6; return c; }
  function spustProud() { if (!rafId && aktivni()) { posledniSnimek = 0; rafId = requestAnimationFrame(snimek); } }

  function snimek(t) {
    rafId = 0;
    if (!aktivni() || !mapa) return;
    if (!hraje && volby.zobrazeni !== 'proud') return;
    rafId = requestAnimationFrame(snimek);
    if (posledniSnimek && t - posledniSnimek < 22) return;      // ~40 snímků/s stačí i na 120Hz displeji
    const dt = posledniSnimek ? Math.min(0.06, (t - posledniSnimek) / 1000) : 0.025;
    posledniSnimek = t;
    if (hraje && t - casHrani > 90) {
      const krok = Math.min(0.5, (t - casHrani) / 1000 * 2.5) * HODINA;   // 2,5 hodiny předpovědi za sekundu
      casHrani = t;
      const dal = cas + krok;
      nastavCas(dal > zacatek + HODIN * HODINA ? zacatek : dal);
    }
    if (volby.zobrazeni === 'proud') proudeni(dt);
  }

  function proudeni(dt) {
    const ctx = platnoProud.getContext('2d'), d = platnoProud._dpr, W = platnoProud.width / d, H = platnoProud.height / d;
    if (!hodnoty || !W) return;
    const chci = Math.round(Math.min(1700, W * H / 420));
    while (castice.length < chci) { const c = novaCastice({}, W, H); c.vek = Math.random() * c.zivot; castice.push(c); }
    castice.length = chci;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = `rgba(0,0,0,${Math.pow(0.05, dt / 0.65).toFixed(3)})`;    // stopa za ~0,65 s vyhasne
    ctx.fillRect(0, 0, platnoProud.width, platnoProud.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    const cesty = [new Path2D(), new Path2D(), new Path2D()];
    for (const c of castice) {
      c.vek += dt;
      const o = c.vek > c.zivot ? -1 : hodnotaV(c.x, c.y);
      if (o < 0 || hodnoty[o] !== hodnoty[o] || c.x > W || c.y > H) { novaCastice(c, W, H); continue; }
      const r = hodnoty[o + 2], nx = c.x + hodnoty[o] * 9 * dt, ny = c.y - hodnoty[o + 1] * 9 * dt;
      const p = cesty[r < 3 ? 0 : r < 9 ? 1 : 2];
      p.moveTo(c.x, c.y); p.lineTo(nx, ny);
      c.x = nx; c.y = ny;
    }
    [0.4, 0.68, 0.95].forEach((a, i) => { ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.stroke(cesty[i]); });
  }

  // --- čas ---
  function nastavCas(t) {
    cas = Math.max(zacatek, Math.min(zacatek + HODIN * HODINA, t));
    prepocti(); popisCas(); nakresliPas();
  }
  function popisCas() {
    const zaokr = Math.round(cas / HODINA) * HODINA, rozdil = Math.round((zaokr - zacatek) / HODINA);
    const text = new Date(zaokr).toLocaleString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
    $('vitrCas').textContent = text;
    $('vitrZa').textContent = rozdil ? `za ${rozdil} h` : 'teď';
    const pas = $('vitrPas');
    pas.setAttribute('aria-valuenow', rozdil); pas.setAttribute('aria-valuetext', text);
    $('vitrTed').disabled = !rozdil && !hraje;
  }
  function prehravej(ano) {
    hraje = ano;
    $('vitrHraj').textContent = ano ? '⏸ Pozastavit' : '▶ Přehrát';
    $('vitrHraj').setAttribute('aria-pressed', String(ano));
    if (ano) {
      if (cas >= zacatek + HODIN * HODINA) nastavCas(zacatek);
      casHrani = performance.now(); spustProud();
    } else nastavCas(Math.round(cas / HODINA) * HODINA);
  }

  // --- sledované místo ---
  function radaBodu() {
    const z = bod && sklad && sklad.get(klicBodu(bod.lat, bod.lon));
    return z ? z.rady[VRSTVY[volby.vrstva].data] : null;
  }
  /** Místo má vlastní přesné stažení (jedno volání), nebere se dopočtem ze sítě. */
  async function nactiBod() {
    if (!bod || !mapa || !aktivni()) return;
    const muj = bod, m = await zPameti();
    if (!cerstvy(m.get(klicBodu(muj.lat, muj.lon))) && rozpocet.volno(Date.now()) > 0) {
      try { await stahni([[muj.lat, muj.lon]]); doPameti(); } catch (e) { /* zůstane odhad ze sítě */ }
    }
    if (muj === bod) { popisBodu(); nakresliPas(); }
  }
  function nastavBod(b) {
    bod = b && { ...b, lat: Math.round(b.lat * 1000) / 1000, lon: normDelka(b.lon) };
    if (znacka) { znacka.remove(); znacka = null; }
    const doma = okoli.misto();
    $('vitrZpet').hidden = !(bod && bod.zMapy && doma);
    if (bod && mapa) {
      znacka = L.marker([b.lat, b.lon], { icon: okoli.ikona, interactive: false, keyboard: false }).addTo(mapa);
      znacka.bindTooltip('', { permanent: true, direction: 'top', offset: [0, -10], className: 'vitr-stitek' });
    }
    popisBodu(); nakresliPas(); nactiBod();
  }
  function popisBodu() {
    const el = $('vitrMisto'); if (!el) return;
    if (!bod) { el.textContent = 'Klepněte do mapy a uvidíte vítr v tom místě.'; return; }
    const r = radaBodu(), h = [NaN, NaN, NaN, NaN], j = volby.jednotka;
    if (r) vCase(r, cas, h, 0);
    else if (znacka && hodnoty) {
      const p = mapa.latLngToContainerPoint(znacka.getLatLng()), o = hodnotaV(p.x, p.y);
      if (o >= 0) for (let k = 0; k < 4; k++) h[k] = hodnoty[o + k];
    }
    el.textContent = '';
    const b = document.createElement('b'); b.textContent = bod.nazev; if (!bod.zMapy) b.dataset.i18n = 'ne';
    el.append(b);
    if (h[2] !== h[2]) { el.append(' – čekám na data'); if (znacka) znacka.setTooltipContent('…'); return; }
    const sv = strana(smerZ(h[0], h[1])), klid = h[2] < 0.3, zem = VRSTVY[volby.vrstva].data === 'zem';
    const cast = (trida, t) => { const s = document.createElement('span'); s.className = trida; s.textContent = t; el.append(s); return s; };
    cast('vitr-udaj', `${cislo(h[2], j)} ${j}`);
    if (!klid) cast('vitr-udaj', (cesky() ? 'od ' : 'from ') + sv);
    if (zem) cast('vitr-udaj', `nárazy ${cislo(h[3], j)} ${j}`);
    cast('vitr-udaj', beaufort(h[2]).nazev);
    const ven = VRSTVY[volby.vrstva].hodnota === 3 ? h[3] : h[2];
    if (znacka) znacka.setTooltipContent(`${cislo(ven, j)} ${j}${klid ? '' : ' ' + sv}`);
    if (r) {
      const nej = k => {
        let max = -1, kdy = 0;
        for (let i = 0; i < r.n; i++) { const t = r.t0 + i * HODINA; if (t >= zacatek && t <= zacatek + HODIN * HODINA && r.d[i * 4 + k] > max) { max = r.d[i * 4 + k]; kdy = t; } }
        return `${cislo(max, j)} ${j} (${new Date(kdy).toLocaleString('cs-CZ', { weekday: 'short', hour: '2-digit', minute: '2-digit' })})`;
      };
      $('vitrMax').textContent = zem ? `Nejvíc za 3 dny: vítr ${nej(2)}, nárazy ${nej(3)}` : `Nejvíc za 3 dny: vítr ${nej(2)}`;
    } else $('vitrMax').textContent = '';
  }

  // --- časový pás: sloupce = vítr v místě po hodinách, čárka = nárazy ---
  const PAS = { l: 34, p: 8, h: 8, d: 30 };
  function nakresliPas() {
    const cv = $('vitrPas'); if (!cv || !cv.clientWidth) return;
    const d = globalni.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight, ctx = cv.getContext('2d');
    const w = Math.round(W * d), hh = Math.round(H * d);
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
    const st = getComputedStyle(document.documentElement), barvaT = n => st.getPropertyValue(n).trim();
    const text = barvaT('--text-muted') || '#999', linka = barvaT('--border') || '#444', akcent = barvaT('--accent') || '#6af', plny = barvaT('--text') || '#fff';
    const sirka = (W - PAS.l - PAS.p) / HODIN, dno = H - PAS.d, vyska = dno - PAS.h, X = t => PAS.l + (t - zacatek) / HODINA * sirka;
    const r = radaBodu(), zem = VRSTVY[volby.vrstva].data === 'zem';
    let max = 10;
    if (r) for (let i = 0; i < r.n; i++) if (r.d[i * 4 + 3] > max) max = r.d[i * 4 + 3];
    const [nas] = JEDNOTKY[volby.jednotka], kroky = [5, 10, 20, 25, 50, 100], mk = kroky.find(k => max * nas / k <= 2.6) || 100;
    ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.lineWidth = 1;
    ctx.textAlign = 'right';
    for (let v = 0; v <= max * nas; v += mk) {
      const y = Math.round(dno - v / nas / max * vyska) + 0.5;
      ctx.strokeStyle = linka; ctx.beginPath(); ctx.moveTo(PAS.l, y); ctx.lineTo(W - PAS.p, y); ctx.stroke();
      if (r) { ctx.fillStyle = text; ctx.fillText(String(v), PAS.l - 6, y); }
    }
    if (r) for (let i = 0; i < r.n; i++) {
      const t = r.t0 + i * HODINA; if (t < zacatek || t >= zacatek + HODIN * HODINA) continue;
      const v = r.d[i * 4 + 2], n = r.d[i * 4 + 3], x = X(t), sl = Math.max(1, sirka - Math.min(2, sirka * 0.3));
      if (v !== v) continue;
      ctx.fillStyle = `rgb(${barva(v).join(',')})`;
      const y = dno - v / max * vyska;
      ctx.fillRect(x, y, sl, dno - y);
      if (zem && n > v) { ctx.fillStyle = text; ctx.fillRect(x, dno - n / max * vyska - 1, sl, 2); }
    }
    // popisky: dny a hodiny
    for (let i = 0; i <= HODIN; i++) {
      const t = zacatek + i * HODINA, D = new Date(t), h = D.getHours(), x = X(t);
      if (h === 0) { ctx.strokeStyle = text; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, PAS.h); ctx.lineTo(Math.round(x) + 0.5, H); ctx.stroke(); }
      const po = W < 560 ? 12 : 6;
      if (h % po === 0 && x < W - 16 && x > PAS.l + 4) { ctx.fillStyle = text; ctx.textAlign = 'center'; if (h) ctx.fillText(String(h), x, dno + 9); }
      if (i === 0 || h === 0) {
        const zbyva = Math.min(24 - h, HODIN - i) * sirka;
        if (zbyva > 44) { ctx.textAlign = 'left'; ctx.fillStyle = text; ctx.fillText(D.toLocaleDateString('cs-CZ', zbyva > 110 ? { weekday: 'long', day: 'numeric', month: 'numeric' } : { weekday: 'short', day: 'numeric' }), x + 5, dno + 22); }
      }
    }
    // kurzor
    const x = X(cas);
    ctx.strokeStyle = plny; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, dno); ctx.stroke();
    ctx.fillStyle = akcent; ctx.strokeStyle = plny; ctx.beginPath(); ctx.arc(x, dno, 6, 0, 7); ctx.fill(); ctx.stroke();
  }

  function legenda() {
    const el = $('vitrLegenda'); if (!el) return;
    const MAX = 35, body = [0, 5, 10, 15, 20, 25, 30];
    const stupne = []; for (let i = 0; i <= 35; i++) stupne.push(`rgb(${barva(i).join(',')}) ${(i / MAX * 100).toFixed(1)}%`);
    el.querySelector('.vitr-skala').style.background = `linear-gradient(90deg, ${stupne.join(',')})`;
    el.querySelector('.vitr-cisla').innerHTML = body.map(b => `<span style="left:${(b / MAX * 100).toFixed(1)}%">${Math.round(b * JEDNOTKY[volby.jednotka][0])}</span>`).join('');
    el.querySelector('.vitr-jedn').textContent = volby.jednotka;
  }
  function promitniVolby() {
    $('vitrVrstva').value = volby.vrstva; $('vitrJednotka').value = volby.jednotka;
    document.querySelectorAll('#vitrZobrazeni button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.zobrazeni === volby.zobrazeni)));
  }

  // --- založení ---
  function zaloz() {
    const doma = okoli.misto();
    mapa = L.map('vitr-map', { minZoom: 4, maxZoom: 11, maxBounds: [[-80, -540], [84, 540]], maxBoundsViscosity: 1 });
    createGlBasePane(mapa);
    mapa.fitBounds([[48.5, 12], [51.5, 19]], { padding: [10, 10] });
    const blizko = Math.max(6, mapa.getZoom());      // na telefonu by se vešla celá střední Evropa
    mapa.setView(doma ? [doma.lat, doma.lon] : mapa.getCenter(), blizko);
    openFreeMapLayer('dark').addTo(mapa);
    okoli.hranice(mapa).addTo(mapa);
    mapa.attributionControl.addAttribution('<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0)');
    // barvy pod hranicemi (tilePane 200), proudnice nad nimi
    const platno = (jmeno, z) => {
      const p = mapa.createPane(jmeno); p.style.zIndex = z; p.style.pointerEvents = 'none';
      const c = L.DomUtil.create('canvas', 'vitr-platno leaflet-zoom-hide', p); c.setAttribute('aria-hidden', 'true'); return c;
    };
    platnoPole = platno('vitrPole', 180); platnoPole.classList.add('vitr-pole');
    mapa.getPane('vitrPole').style.mixBlendMode = 'screen';   // světlé názvy měst z podkladu zůstanou čitelné
    platnoProud = platno('vitrProud', 250);
    prichytPlatna();
    mapa.on('moveend resize', () => {
      prichytPlatna(); prepocti();
      clearTimeout(timerDat); timerDat = setTimeout(nactiData, 500);
    });
    mapa.on('click', e => nastavBod({ lat: e.latlng.lat, lon: e.latlng.lng, nazev: 'Místo v mapě', zMapy: true }));
    nastavBod(doma && { lat: doma.lat, lon: doma.lon, nazev: doma.name || doma.displayName || 'Vybrané místo' });
    setTimeout(() => mapa.invalidateSize(), 200);
  }

  function napojOvladani() {
    $('vitrVrstva').addEventListener('change', e => {
      volby.vrstva = e.target.value; ulozVolby();
      prepocti(); popisBodu(); nakresliPas();
    });
    $('vitrJednotka').addEventListener('change', e => { volby.jednotka = e.target.value; ulozVolby(); legenda(); prepocti(); popisBodu(); nakresliPas(); });
    $('vitrZobrazeni').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      volby.zobrazeni = b.dataset.zobrazeni; ulozVolby(); promitniVolby(); prichytPlatna(); prepocti();
      if (hraje) spustProud();
    });
    $('vitrHraj').addEventListener('click', () => prehravej(!hraje));
    $('vitrTed').addEventListener('click', () => { if (hraje) prehravej(false); nastavCas(zacatek); });
    $('vitrZnovu').addEventListener('click', () => { $('vitrZnovu').hidden = true; nactiData(); nactiBod(); });
    $('vitrZpet').addEventListener('click', () => mistoZmeneno());
    const pas = $('vitrPas');
    const zMysi = e => {
      const r = pas.getBoundingClientRect(), h = Math.round((e.clientX - r.left - PAS.l) / (r.width - PAS.l - PAS.p) * HODIN);
      nastavCas(zacatek + h * HODINA);
    };
    pas.addEventListener('pointerdown', e => { if (hraje) prehravej(false); pas.setPointerCapture(e.pointerId); zMysi(e); });
    pas.addEventListener('pointermove', e => { if (pas.hasPointerCapture(e.pointerId)) zMysi(e); });
    pas.addEventListener('keydown', e => {
      const o = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key];
      if (o == null && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      if (hraje) prehravej(false);
      nastavCas(e.key === 'Home' ? zacatek : e.key === 'End' ? zacatek + HODIN * HODINA : Math.round(cas / HODINA + o) * HODINA);
    });
    new ResizeObserver(nakresliPas).observe(pas);
    new MutationObserver(nakresliPas).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });
    new IntersectionObserver(z => { videt = z[z.length - 1].isIntersecting; if (videt) obnov(); }).observe($('vitr-tab'));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) obnov(); });
  }

  /** Po návratu na záložku: posunout začátek pásu na současnou hodinu, rozjet animaci a dotáhnout data. */
  function obnov() {
    if (!mapa || !aktivni()) return;
    const ted = Math.floor(Date.now() / HODINA) * HODINA;
    if (ted !== zacatek) { zacatek = ted; cas = Math.max(cas, ted); popisCas(); }
    mapa.invalidateSize();
    casHrani = performance.now();
    prepocti(); nakresliPas(); nactiData(); nactiBod();
  }

  /** Uživatel vybral jinou lokaci (nebo se vrací z bodu v mapě). */
  function mistoZmeneno() {
    if (!mapa) return;
    const d = okoli.misto(); if (!d) return;
    nastavBod({ lat: d.lat, lon: d.lon, nazev: d.name || d.displayName || 'Vybrané místo' });
    mapa.setView([d.lat, d.lon], mapa.getZoom());
  }

  // --- náhled v boxu nad grafy (vedle náhledu radaru): výřez a podklad dává forecast.html ---
  const MAX_BODU_NAHLED = 120;   // box se načítá při každém otevření stránky – ať nejí limit
  let nahledSeq = 0, nahledKlic = '', nahledHlidac = null, nahledZnovu = null;

  let nahledBezi = false, nahledDalsi = false;
  /** Vždy nejvýš jedno kreslení: při startu přijde víc podnětů naráz a každý by stahoval totéž znovu. */
  async function nahled() {
    if (nahledBezi) { nahledDalsi = true; nahledSeq++; return; }
    nahledBezi = true;
    try { await nakresliNahled(); } catch (e) { console.warn('Náhled větru:', e); }
    nahledBezi = false;
    if (nahledDalsi) { nahledDalsi = false; nahled(); }
  }
  async function nakresliNahled() {
    const cv = $('vitrNahled'), doma = okoli && okoli.misto();
    if (!cv) return;
    if (!mapa) nactiVolby();
    if (!nahledHlidac) {        // skrytá záložka nemá rozměr – dokreslit po zobrazení
      let casovac = 0;
      nahledHlidac = new ResizeObserver(() => { clearTimeout(casovac); casovac = setTimeout(() => { if (klicNahledu() !== nahledKlic) nahled(); }, 120); });
      nahledHlidac.observe(cv);
      new MutationObserver(() => nahled()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });
    }
    if (!doma || !cv.clientWidth) return;
    const seq = ++nahledSeq, W = cv.clientWidth, H = cv.clientHeight, klic = klicNahledu();
    const [oblast, m] = await Promise.all([okoli.oblast(doma), zPameti()]);
    if (seq !== nahledSeq) return;
    const p = okoli.projekce(oblast, W, H), [s, z] = p.zPlatna(0, 0), [j, v] = p.zPlatna(W, H), vy = { s, j, z, v };
    const chybiV = x => bodyMrizky(x).filter(b => !cerstvy(m.get(klicBodu(b[0], b[1]))));
    // co už stáhla velká mapa, je podrobnější a zadarmo
    let volba = zvolMrizku(vy, MAX_BODU);
    if (chybiV(volba).length) volba = zvolMrizku(vy, MAX_BODU_NAHLED);
    const misto = [Math.round(doma.lat * 1000) / 1000, normDelka(doma.lon)], chybi = chybiV(volba);
    if (!cerstvy(m.get(klicBodu(...misto)))) chybi.push(misto);
    const podkladSlib = okoli.podklad(p.z, p.dlazdice, p.wrap);
    if (chybi.length && rozpocet.volno(Date.now()) >= chybi.length) {
      const davky = [];
      for (let i = 0; i < chybi.length; i += DAVKA) davky.push(chybi.slice(i, i + DAVKA));
      await Promise.allSettled(davky.map(stahni));
      doPameti();
    }
    const podklad = await podkladSlib;
    if (seq !== nahledSeq || cv.clientWidth !== W || cv.clientHeight !== H) return;

    const d = globalni.devicePixelRatio || 1, c = cv.getContext('2d');
    cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    c.setTransform(d, 0, 0, d, 0, 0);
    p.dlazdice.forEach(([x, y], i) => { if (podklad[i]) c.drawImage(podklad[i], p.ox + x * p.T, p.oy + y * p.T, p.T + 0.5, p.T + 0.5); });
    c.globalAlpha = 0.5; c.fillStyle = getComputedStyle(document.body).backgroundColor; c.fillRect(0, 0, W, H); c.globalAlpha = 1;

    const ted = Math.floor(Date.now() / HODINA) * HODINA, body = bodyMrizky(volba).map(b => m.get(klicBodu(b[0], b[1])));
    const mam = body.every(Boolean);
    nahledKlic = mam ? klic : '';
    clearTimeout(nahledZnovu);         // další hodina; bez dat (limit, výpadek) za minutu
    nahledZnovu = setTimeout(nahled, mam ? ted + HODINA - Date.now() + 2000 : 65e3);
    const popisek = (text, x, y, zarovnani) => {
      c.font = '600 10px system-ui, sans-serif'; c.textAlign = zarovnani; c.textBaseline = 'bottom';
      c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(text, x, y);
      c.fillStyle = '#fff'; c.fillText(text, x, y);
    };
    if (mam) {
      const B = 4, sl = Math.ceil(W / B), ra = Math.ceil(H / B), uzly = new Float32Array(body.length * 4);
      body.forEach((b, i) => vCase(b.rady.zem, ted, uzly, i * 4));
      const h = pole(volba, uzly, Array.from({ length: ra }, (_, y) => p.zPlatna(0, (y + 0.5) * B)[0]), Array.from({ length: sl }, (_, x) => p.zPlatna((x + 0.5) * B, 0)[1]));
      const maly = document.createElement('canvas'); maly.width = sl; maly.height = ra;
      const mc = maly.getContext('2d'), obr = mc.createImageData(sl, ra);
      for (let i = 0; i < sl * ra; i++) { const r = h[i * 4 + 2]; if (r !== r) continue; const b = barva(r); obr.data.set([b[0], b[1], b[2], 255], i * 4); }
      mc.putImageData(obr, 0, 0);
      c.globalAlpha = 0.6; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(maly, 0, 0, sl * B, ra * B); c.globalAlpha = 1;
      const ROZ = 27; c.lineCap = c.lineJoin = 'round';
      const x0 = (W % ROZ + ROZ) / 2, y0 = ((H - 16) % ROZ + ROZ) / 2;      // dole místo pro popisky
      for (let y = y0; y < H - 20; y += ROZ) for (let x = x0; x < W - 8; x += ROZ) {
        const o = (Math.floor(y / B) * sl + Math.floor(x / B)) * 4, r = h[o + 2];
        if (r !== r) continue;
        const del = 4 + Math.min(6, r * 0.45);
        c.save(); c.translate(x, y); c.beginPath();
        if (r >= 0.5) { c.rotate(Math.atan2(-h[o + 1], h[o])); c.moveTo(-del, 0); c.lineTo(del, 0); c.moveTo(del - 4, -3); c.lineTo(del, 0); c.lineTo(del - 4, 3); }
        else c.arc(0, 0, 1.5, 0, 7);
        c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 3.2; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); c.restore();
      }
    }
    const [px, py] = p.naPlatno(doma.lat, doma.lon);
    c.beginPath(); c.arc(px, py, 4, 0, 7); c.fillStyle = '#ff5b4f'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.stroke();
    const karta = $('vitrMapaCard'), z0 = m.get(klicBodu(...misto)), q = [NaN, NaN, NaN, NaN], t = x => globalni.I18N ? I18N.t(x) : x;
    if (z0) vCase(z0.rady.zem, ted, q, 0);
    if (q[2] === q[2]) {
      const jed = volby.jednotka, text = `${cislo(q[2], jed)} ${jed}${q[2] < 0.3 ? '' : ' ' + strana(smerZ(q[0], q[1]))} · ${t('nárazy')} ${cislo(q[3], jed)} ${jed}`;
      c.font = '600 10px system-ui, sans-serif';
      const sirka = c.measureText(text).width + 12;
      c.fillStyle = 'rgba(10, 14, 20, .68)'; c.beginPath();
      if (c.roundRect) c.roundRect(3, H - 18, sirka, 15, 4); else c.rect(3, H - 18, sirka, 15);
      c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, 9, H - 10);
      karta.title = `${t('Mapa větru')}: ${text}`; karta.setAttribute('aria-label', karta.title);
    }
    popisek(mam ? new Date(ted).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) : t('data větru teď nejsou'), W - 16, H - 3, 'right');
  }
  function klicNahledu() {
    const cv = $('vitrNahled'), d = okoli && okoli.misto();
    return !cv || !cv.clientWidth || !d ? nahledKlic : [cv.clientWidth, cv.clientHeight, d.lat, d.lon, volby.jednotka, Math.floor(Date.now() / HODINA)].join('|');
  }

  let poslMisto = '';
  globalni.FC_VITR = {
    nahled,
    /** o = { misto(): lokace | null, ikona: L.Icon, hranice(mapa): vrstva, oblast, projekce, podklad = výřez náhledu } */
    priprav(o) { okoli = o; },
    otevri() {
      videt = true;
      const d = okoli.misto(), klic = d ? d.lat + ',' + d.lon : '';
      if (!mapa) {
        nactiVolby(); promitniVolby(); legenda();
        zacatek = cas = Math.floor(Date.now() / HODINA) * HODINA;
        zaloz(); napojOvladani(); popisCas(); nakresliPas(); nactiData();
      } else { mapa.invalidateSize(); if (klic !== poslMisto) mistoZmeneno(); obnov(); }
      poslMisto = klic;
    },
    lokace() {
      const d = okoli && okoli.misto(), klic = d ? d.lat + ',' + d.lon : '';
      if (!mapa || klic === poslMisto || !$('vitr-tab').classList.contains('active')) return;
      poslMisto = klic; mistoZmeneno();
    },
    /** pro testy */
    _stav: () => ({ mapa, sit, hodnoty, cas, zacatek, bod, hraje, volby, castic: castice.length, rozpocet, stahujeSe, hodnotaV, poleW, poleH,
      posun: () => castice.reduce((a, c) => a + c.x + c.y, 0) }),
    _nahledHotov: () => !!nahledKlic && nahledKlic === klicNahledu(),
    _cas: nastavCas
  };
})(typeof window !== 'undefined' ? window : globalThis);
