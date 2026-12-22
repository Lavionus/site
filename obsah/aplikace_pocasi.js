/* ============================================================
   aplikace_pocasi.js – počasí na domovské stránce (aplikace.html)

   Jen na širokém displeji (vedle „👋 Vítejte“ je tam volné místo):
   - graf předpovědi od teď na 72 hodin (teplota, srážky, noci, dny),
     po najetí myší hodnota v dané hodině;
   - radar: posledních ~80 minut srážek (RainViewer) nad mapou okolí.
   Klik na graf otevře Předpověď (obsah/forecast.html), klik na radar
   její záložku Radar (?tab=radar).

   Místo = uložená lokace Předpovědi (savedLocation), jinak naposledy
   hledané (recentLocations[0]), jinak odhad podle časového pásma
   prohlížeče (aplikace_pasma.json z tzdb – nic se neposílá ven, žádný
   dotaz), jinak Praha. Místo, které Předpověď sama nenačte (není
   uložené), se jí předá v odkazu (lat, lon, name). Tlačítko 📍 Moje
   poloha zjistí polohu z prohlížeče (po kliknutí, s povolením) a uloží
   ji jako místo Předpovědi (savedLocation ve stejném tvaru jako ona).

   Pokrytí radarem: vrstva pokrytí RainViewer (neprůhledná = bez radaru)
   ztmaví na mapě oblasti bez radaru; nepokrývá-li radar samotné místo,
   karta to napíše a snímky srážek se nestahují.

   Výstraha ČHMÚ: proužek nad kartami, jen když pro místo v ČR nějaká
   platí nebo do 48 hodin začne. Výběr výstrah a hledání ORP je stejné
   jako ve forecast.html (chmiAlertsForOrp, chmiFindOrp) – při změně
   upravit obojí. Hranice ORP (218 kB) se stáhnou jednou pro místo,
   výstrahy nejvýš jednou za 30 minut (webapp_uvod_vystrahy).

   Data: Open-Meteo (cache 30 min v webapp_uvod_pocasi), RainViewer
   (seznam snímků po 10 min; dlaždice 512 px o úroveň níž = 4× méně
   požadavků). Na úzkém displeji se nic nestahuje.
   ============================================================ */
(function () {
  'use strict';
  const box = document.getElementById('uvodPocasi');
  if (!box) return;

  const SIROKE = matchMedia('(min-width: 1200px)');
  const KLIC = 'webapp_uvod_pocasi';
  const TTL_PREDPOVED = 30 * 60 * 1000;
  const TTL_RADAR = 10 * 60 * 1000;
  const HODIN = 72;
  const SNIMKU = 8;                                  // snímky radaru po 10 min
  const CZ_BOX = [12.05, 48.53, 18.9, 51.08];        // lon0, lat0, lon1, lat1 (jako forecast.html)
  const PRAHA = { lat: 50.0755, lon: 14.4378, nazev: 'Praha', ulozene: false, odhad: true };
  // česká jména měst z názvů časových pásem (ostatní zůstávají jak je má tzdb)
  const MESTA_CS = {
    Prague: 'Praha', Vienna: 'Vídeň', Warsaw: 'Varšava', Berlin: 'Berlín', Budapest: 'Budapešť', Rome: 'Řím',
    Paris: 'Paříž', London: 'Londýn', Moscow: 'Moskva', Kyiv: 'Kyjev', Brussels: 'Brusel', Copenhagen: 'Kodaň',
    Athens: 'Atény', Lisbon: 'Lisabon', Zurich: 'Curych', Belgrade: 'Bělehrad', Bucharest: 'Bukurešť',
    Vilnius: 'Vilnius', Riga: 'Riga', Tallinn: 'Tallinn', Helsinki: 'Helsinky', Stockholm: 'Stockholm',
    Oslo: 'Oslo', Dublin: 'Dublin', Amsterdam: 'Amsterdam', Luxembourg: 'Lucemburk', Monaco: 'Monako',
    Vatican: 'Vatikán', Malta: 'Malta', Sofia: 'Sofie', Istanbul: 'Istanbul', Minsk: 'Minsk', Chisinau: 'Kišiněv',
    Zagreb: 'Záhřeb', Ljubljana: 'Lublaň', Sarajevo: 'Sarajevo', Skopje: 'Skopje', Tirane: 'Tirana',
    Podgorica: 'Podgorica', Madrid: 'Madrid', Gibraltar: 'Gibraltar', Andorra: 'Andorra', Reykjavik: 'Reykjavík',
    'New York': 'New York', Jerusalem: 'Jeruzalém', Tokyo: 'Tokio', Shanghai: 'Šanghaj', Kolkata: 'Kalkata',
    Singapore: 'Singapur', Cairo: 'Káhira', Mexico: 'Mexiko', 'Sao Paulo': 'São Paulo',
  };
  const vRozcestniku = window.parent !== window;

  const grafCv = document.getElementById('pcGrafPlatno');
  const radarCv = document.getElementById('pcRadarPlatno');
  const grafA = document.getElementById('pcGraf');
  const radarA = document.getElementById('pcRadar');
  const mistoEl = document.getElementById('pcMisto');
  const odhadEl = document.getElementById('pcOdhad');
  const polohaBtn = document.getElementById('pcPoloha');
  const polohaStav = document.getElementById('pcPolohaStav');
  const tedEl = document.getElementById('pcTed');
  const grafStav = document.getElementById('pcGrafStav');
  const radarStav = document.getElementById('pcRadarStav');

  const jazyk = () => (window.I18N && I18N.jazyk) || 'cs';
  const barva = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const cti = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const cislo = (v, des = 0) => v.toLocaleString(jazyk(), { minimumFractionDigits: des, maximumFractionDigits: des });

  /* ---------- místo a odkazy ---------- */
  let misto = null;
  let pasma = null;   // Promise<{pásmo: [šířka, délka, město]}>
  async function odhadPodlePasma() {
    let zona = '';
    try { zona = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    if (!zona) return null;
    if (!pasma) pasma = fetch('aplikace_pasma.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
    const z = (await pasma)[zona];
    if (!z) return null;
    const nazev = jazyk() === 'cs' ? (MESTA_CS[z[2]] || z[2]) : z[2];
    return { lat: z[0], lon: z[1], nazev, ulozene: false, odhad: true };
  }
  async function zjistiMisto() {
    const ok = l => l && Number.isFinite(+l.lat) && Number.isFinite(+l.lon);
    const jmeno = l => l.name || String(l.displayName || '').split(',')[0] || `${(+l.lat).toFixed(2)}, ${(+l.lon).toFixed(2)}`;
    const s = cti('savedLocation');
    if (ok(s)) return { lat: +s.lat, lon: +s.lon, nazev: jmeno(s), ulozene: true };
    const r = cti('recentLocations');
    if (Array.isArray(r) && ok(r[0])) return { lat: +r[0].lat, lon: +r[0].lon, nazev: jmeno(r[0]), ulozene: false };
    return (await odhadPodlePasma()) || { ...PRAHA };
  }

  /* 📍 Moje poloha: z prohlížeče (jen po kliknutí), uloží se jako místo Předpovědi */
  let polohaCas = 0;
  function hlasPolohy(text) {
    polohaStav.textContent = text;
    clearTimeout(polohaCas);
    if (text) polohaCas = setTimeout(() => { polohaStav.textContent = ''; }, 6000);
  }
  polohaBtn.addEventListener('click', () => {
    if (!navigator.geolocation) { hlasPolohy('Prohlížeč polohu nezjistí'); return; }
    polohaBtn.disabled = true;
    hlasPolohy('Zjišťuji polohu…');
    navigator.geolocation.getCurrentPosition(pos => {
      polohaBtn.disabled = false;
      const lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
      // stejný tvar jako „📍 moje poloha“ + Uložit v Předpovědi
      const misto = { lat, lon, displayName: `Moje poloha (${lat.toFixed(3)}, ${lon.toFixed(3)})`, name: 'Moje poloha' };
      try { localStorage.setItem('savedLocation', JSON.stringify(misto)); } catch (e) {}
      hlasPolohy('');
      obnov();
    }, err => {
      polohaBtn.disabled = false;
      hlasPolohy(err.code === err.PERMISSION_DENIED ? 'Přístup k poloze je zamítnutý' : 'Polohu se nepodařilo zjistit');
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });
  function cil(radar) {
    const p = new URLSearchParams({ tab: radar ? 'radar' : 'forecast' });
    if (misto && !misto.ulozene) {
      p.set('lat', misto.lat.toFixed(4));
      p.set('lon', misto.lon.toFixed(4));
      p.set('name', misto.nazev);
    }
    return 'obsah/forecast.html?' + p;
  }
  [[grafA, false], [radarA, true], [document.getElementById('pcVystraha'), false]].forEach(([a, radar]) => {
    a.addEventListener('click', e => {
      const kam = cil(radar);
      if (vRozcestniku) { e.preventDefault(); window.parent.postMessage({ otevri: kam }, '*'); }
      else a.href = '../index.html#' + kam;
    });
  });

  /* ---------- předpověď (Open-Meteo) ---------- */
  let predpoved = null;
  async function nactiPredpoved(m) {
    const c = cti(KLIC);
    if (c && c.data && Date.now() - c.t < TTL_PREDPOVED && Math.abs(c.lat - m.lat) < 1e-3 && Math.abs(c.lon - m.lon) < 1e-3) return c.data;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${m.lat}&longitude=${m.lon}`
      + '&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,precipitation,weather_code'
      + '&daily=sunrise,sunset&timezone=auto&timeformat=unixtime&forecast_days=5';
    const r = await fetch(url);
    if (!r.ok) throw new Error('Open-Meteo ' + r.status);
    const data = await r.json();
    try { localStorage.setItem(KLIC, JSON.stringify({ t: Date.now(), lat: m.lat, lon: m.lon, data })); } catch (e) {}
    return data;
  }

  // WMO kód počasí → symbol (den/noc)
  function symbolPocasi(kod, den) {
    if (kod === 0) return den ? '☀️' : '🌙';
    if (kod <= 2) return den ? '🌤️' : '☁️';
    if (kod === 3) return '☁️';
    if (kod === 45 || kod === 48) return '🌫️';
    if (kod >= 95) return '⛈️';
    if ((kod >= 71 && kod <= 77) || kod === 85 || kod === 86) return '🌨️';
    if (kod >= 80) return '🌦️';
    if (kod >= 51) return '🌧️';
    return '🌡️';
  }

  function plocha(cv) {
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return null;
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    return { c, W, H };
  }

  let hover = -1;   // index hodiny pod myší
  function kresliGraf() {
    if (!predpoved) return;
    const p = plocha(grafCv);
    if (!p) return;
    const { c, W, H } = p;
    const h = predpoved.hourly;
    const ted = Date.now() / 1000;
    const i0 = Math.max(0, h.time.findIndex(t => t + 3600 > ted));
    const idx = [];
    for (let i = i0; i < h.time.length && idx.length <= HODIN; i++) idx.push(i);
    if (idx.length < 2) return;
    const cas = idx.map(i => h.time[i]);
    const T = idx.map(i => h.temperature_2m[i]);
    const P = idx.map(i => h.precipitation[i] || 0);
    const n = idx.length;

    const text = barva('--text') || '#ddd', slaby = barva('--text-faint') || '#999';
    const tepl = barva('--warn') || '#e0a63f', srazky = barva('--accent') || '#4a9eff';
    const L = 30, R = 6, TOP = 14, B = 16;
    const gw = W - L - R, gh = H - TOP - B;
    const xc = t => L + (t - cas[0]) / (cas[n - 1] - cas[0]) * gw;
    const xk = k => xc(cas[k]);
    let tmin = Math.min(...T), tmax = Math.max(...T);
    const krok = [1, 2, 5, 10, 20].find(s => (tmax - tmin) / s <= 4) || 20;
    tmin = Math.floor(tmin / krok) * krok; tmax = Math.ceil(tmax / krok) * krok;
    if (tmax === tmin) tmax += krok;
    const yT = t => TOP + (tmax - t) / (tmax - tmin) * gh * 0.72;   // teplota v horních ~3/4
    const pmax = Math.max(2, ...P);
    const yDno = TOP + gh;

    // noci (západ → východ slunce) ztmavené – v obou tématech tmavší než den
    const d = predpoved.daily || {};
    const vych = d.sunrise || [], zap = d.sunset || [];
    const noci = [[-Infinity, vych[0]]];
    for (let i = 0; i < zap.length; i++) noci.push([zap[i], vych[i + 1] ?? Infinity]);
    c.fillStyle = '#000'; c.globalAlpha = document.documentElement.dataset.theme === 'light' ? 0.06 : 0.28;
    noci.forEach(([a, b]) => {
      if (a == null || b == null) return;
      const x0 = Math.max(L, xc(a)), x1 = Math.min(L + gw, xc(b));
      if (x1 > x0) c.fillRect(x0, TOP, x1 - x0, gh);
    });
    c.globalAlpha = 1;

    // osa teplot
    c.font = '10px system-ui, sans-serif';
    c.textBaseline = 'middle'; c.textAlign = 'right';
    c.strokeStyle = slaby; c.lineWidth = 1;
    for (let t = tmin; t <= tmax; t += krok) {
      const y = Math.round(yT(t)) + 0.5;
      c.globalAlpha = t === 0 ? 0.6 : 0.18;
      c.setLineDash(t === 0 ? [3, 3] : []);
      c.beginPath(); c.moveTo(L, y); c.lineTo(L + gw, y); c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = slaby; c.fillText(cislo(t) + '°', L - 4, y);
    }
    c.setLineDash([]);

    // dny: půlnoci + název dne uprostřed úseku
    const pulnoci = [];
    for (let k = 1; k < n; k++) if (new Date(cas[k] * 1000).getHours() === 0) pulnoci.push(cas[k]);
    c.globalAlpha = 0.35;
    pulnoci.forEach(t => { const x = Math.round(xc(t)) + 0.5; c.beginPath(); c.moveTo(x, TOP); c.lineTo(x, yDno); c.stroke(); });
    c.globalAlpha = 1;
    const hranice = [cas[0], ...pulnoci, cas[n - 1]];
    c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillStyle = slaby;
    for (let i = 0; i < hranice.length - 1; i++) {
      const x0 = xc(hranice[i]), x1 = xc(hranice[i + 1]);
      if (x1 - x0 < 34) continue;
      const den = new Date((hranice[i] + 60) * 1000);
      const popis = i === 0 && pulnoci.length && hranice[1] - cas[0] < 20 * 3600
        ? den.toLocaleDateString(jazyk(), { weekday: 'short' })
        : den.toLocaleDateString(jazyk(), { weekday: 'short', day: 'numeric', month: 'numeric' });
      c.fillText(popis, (x0 + x1) / 2, H - 1);
    }

    // srážky (sloupce u dna)
    const sl = Math.max(1, gw / n * 0.75);
    c.fillStyle = srazky; c.globalAlpha = 0.65;
    P.forEach((v, k) => {
      if (v < 0.05) return;
      const v1 = Math.max(2, v / pmax * gh * 0.4);
      c.fillRect(xk(k) - sl / 2, yDno - v1, sl, v1);
    });
    c.globalAlpha = 1;

    // teplota: plocha + čára
    c.beginPath();
    T.forEach((t, k) => (k ? c.lineTo(xk(k), yT(t)) : c.moveTo(xk(k), yT(t))));
    c.lineTo(xk(n - 1), yDno); c.lineTo(xk(0), yDno); c.closePath();
    const g = c.createLinearGradient(0, TOP, 0, yDno);
    g.addColorStop(0, tepl); g.addColorStop(1, 'transparent');
    c.fillStyle = g; c.globalAlpha = 0.18; c.fill(); c.globalAlpha = 1;
    c.beginPath();
    T.forEach((t, k) => (k ? c.lineTo(xk(k), yT(t)) : c.moveTo(xk(k), yT(t))));
    c.strokeStyle = tepl; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();

    // maximum a minimum
    const kMax = T.indexOf(Math.max(...T)), kMin = T.indexOf(Math.min(...T));
    c.font = '600 10px system-ui, sans-serif'; c.fillStyle = text; c.textAlign = 'center';
    const zarovnej = x => Math.min(L + gw - 12, Math.max(L + 12, x));
    c.textBaseline = 'bottom'; c.fillText(cislo(T[kMax]) + '°', zarovnej(xk(kMax)), yT(T[kMax]) - 3);
    if (kMin !== kMax) { c.textBaseline = 'top'; c.fillText(cislo(T[kMin]) + '°', zarovnej(xk(kMin)), yT(T[kMin]) + 3); }

    // hodnota pod myší
    if (hover >= 0 && hover < n) {
      const x = xk(hover);
      c.strokeStyle = text; c.globalAlpha = 0.5; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, TOP); c.lineTo(x, yDno); c.stroke(); c.globalAlpha = 1;
      c.beginPath(); c.arc(x, yT(T[hover]), 3.5, 0, 2 * Math.PI); c.fillStyle = tepl; c.fill();
      const dt = new Date(cas[hover] * 1000);
      const popis = dt.toLocaleDateString(jazyk(), { weekday: 'short' }) + ' '
        + dt.toLocaleTimeString(jazyk(), { hour: '2-digit', minute: '2-digit' })
        + ' · ' + cislo(T[hover], 1) + ' °C' + (P[hover] >= 0.05 ? ' · ' + cislo(P[hover], 1) + ' mm' : '');
      c.font = '600 10px system-ui, sans-serif';
      const sirka = c.measureText(popis).width + 10;
      const bx = Math.min(L + gw - sirka, Math.max(L, x - sirka / 2));
      c.fillStyle = barva('--bg-elevated') || '#2d2d2d'; c.globalAlpha = 0.92;
      c.fillRect(bx, 0, sirka, 13); c.globalAlpha = 1;
      c.fillStyle = text; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(popis, bx + 5, 7);
    }
  }
  grafCv.addEventListener('mousemove', e => {
    if (!predpoved) return;
    const r = grafCv.getBoundingClientRect();
    const L = 30, R = 6, gw = r.width - L - R;
    const k = Math.round((e.clientX - r.left - L) / gw * HODIN);
    const nove = Math.max(0, Math.min(HODIN, k));
    if (nove !== hover) { hover = nove; kresliGraf(); }
  });
  grafCv.addEventListener('mouseleave', () => { hover = -1; kresliGraf(); });

  function vyplnHlavicku() {
    mistoEl.textContent = '📍 ' + misto.nazev;
    odhadEl.hidden = !misto.odhad;
    const cur = predpoved && predpoved.current;
    tedEl.textContent = cur ? `${symbolPocasi(cur.weather_code, cur.is_day !== 0)} ${cislo(cur.temperature_2m)} °C` : '';
  }

  /* ---------- radar (RainViewer) ---------- */
  let radarIndex = null;               // { t, host, past: [{time, path}] }
  const obrazky = new Map();           // url → Promise<Image|null>
  function obrazek(url) {
    if (!obrazky.has(url)) {
      obrazky.set(url, new Promise(ok => {
        const img = new Image();
        img.onload = () => ok(img); img.onerror = () => ok(null);
        img.src = url;
      }));
    }
    return obrazky.get(url);
  }
  // dlaždice pokrytí se čtou po pixelech → s CORS (RainViewer ho povoluje)
  function obrazekCors(url) {
    const klic = 'cors:' + url;
    if (!obrazky.has(klic)) {
      obrazky.set(klic, new Promise(ok => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => ok(img); img.onerror = () => ok(null);
        img.src = url;
      }));
    }
    return obrazky.get(klic);
  }
  const urlPokryti = (g, x, y) => `${radarIndex.host}/v2/coverage/0/512/${g.z - 1}/${wrap(x, g.n / 2)}/${y}/0/0_0.png`;
  // pokrývá radar místo? (neprůhledný pixel vrstvy pokrytí = bez radaru; nejde-li zjistit, bere se, že ano)
  async function pokrytoMisto() {
    const g = geo, zz = g.n / 2;
    const [lx, ly] = svetPx(misto.lat, misto.lon);
    const X = lx / 256 * 512 * zz, Y = ly / 256 * 512 * zz;
    const img = await obrazekCors(urlPokryti(g, Math.floor(X / 512), Math.floor(Y / 512)));
    if (!img) return true;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const k = c.getContext('2d');
      k.drawImage(img, -Math.floor(X % 512), -Math.floor(Y % 512));
      return k.getImageData(0, 0, 1, 1).data[3] < 128;
    } catch (e) { return true; }
  }
  const svetPx = (lat, lon) => {       // Web Mercator při z0 (0–256)
    const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180);
    return [(lon + 180) / 360 * 256, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256];
  };
  async function nactiRadarIndex() {
    if (radarIndex && Date.now() - radarIndex.t < TTL_RADAR) return;
    const r = await fetch('https://api.rainviewer.com/public/weather-maps.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('RainViewer ' + r.status);
    const d = await r.json();
    radarIndex = { t: Date.now(), host: d.host || 'https://tilecache.rainviewer.com', past: ((d.radar && d.radar.past) || []).slice(-SNIMKU) };
  }

  let geo = null;        // výřez mapy pro aktuální rozměr a místo
  let podklad = null;    // podkladová mapa vykreslená do plátna (ztlumená barvou stránky)
  let snimky = [];       // [{ time, img: [Image|null] }] – jen hotové snímky
  let snimekI = 0, radarSeq = 0;

  function spoctiGeo(W, H) {
    const m = misto;
    const vCR = m.lon >= CZ_BOX[0] && m.lon <= CZ_BOX[2] && m.lat >= CZ_BOX[1] && m.lat <= CZ_BOX[3];
    const o = vCR ? CZ_BOX : [m.lon - 4, m.lat - 2.5, m.lon + 4, m.lat + 2.5];
    const [ax, ay] = svetPx(o[3], o[0]), [bx, by] = svetPx(o[1], o[2]);
    // „contain“: celá oblast (ČR) se vejde, zbytek plochy doplní okolní dlaždice
    const z = Math.max(3, Math.min(7, Math.ceil(Math.log2(Math.min(W / (bx - ax), H / (by - ay)) * 1.04))));
    const n = 2 ** z;
    const k = Math.min(W / ((bx - ax) * n), H / ((by - ay) * n)) / 1.04;
    const ox = W / 2 - (ax + bx) / 2 * n * k, oy = H / 2 - (ay + by) / 2 * n * k;
    const dlazdice = nz => {
      const T = 256 * k * (n / nz), sez = [];   // velikost dlaždice na plátně
      for (let tx = Math.floor(-ox / T); tx <= Math.floor((W - ox) / T); tx++)
        for (let ty = Math.max(0, Math.floor(-oy / T)); ty <= Math.min(nz - 1, Math.floor((H - oy) / T)); ty++) sez.push([tx, ty, T]);
      return sez;
    };
    const [lx, ly] = svetPx(m.lat, m.lon);
    return {
      W, H, z, n, ox, oy, klic: `${W}x${H}:${m.lat},${m.lon}`,
      zaklad: dlazdice(n),                 // podklad 256 px na z
      radar: dlazdice(n / 2),              // radar 512 px na z−1 (stejné měřítko, 4× méně dlaždic)
      bod: [ox + lx * n * k, oy + ly * n * k],
    };
  }
  const wrap = (x, n) => ((x % n) + n) % n;

  async function pripravPodklad() {
    const g = geo, sub = 'abc';
    const img = await Promise.all(g.zaklad.map(([x, y]) =>
      obrazek(`https://${sub[wrap(x + y, g.n) % 3]}.tile.opentopomap.org/${g.z}/${wrap(x, g.n)}/${y}.png`)));
    if (g !== geo) return;
    const dpr = window.devicePixelRatio || 1;
    const cv = document.createElement('canvas');
    cv.width = Math.round(g.W * dpr); cv.height = Math.round(g.H * dpr);
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.zaklad.forEach(([x, y, T], i) => { if (img[i]) c.drawImage(img[i], g.ox + x * T, g.oy + y * T, T + 0.5, T + 0.5); });
    c.globalAlpha = 0.5; c.fillStyle = getComputedStyle(document.body).backgroundColor; c.fillRect(0, 0, g.W, g.H);
    // oblasti bez radaru ztmavit (vrstva pokrytí: černá = nepokryto)
    const pokryti = await Promise.all(g.radar.map(([x, y]) => obrazekCors(urlPokryti(g, x, y))));
    if (g !== geo) return;
    c.globalAlpha = 0.45;
    g.radar.forEach(([x, y, T], i) => { if (pokryti[i]) c.drawImage(pokryti[i], g.ox + x * T, g.oy + y * T, T + 0.5, T + 0.5); });
    c.globalAlpha = 1;
    podklad = cv;
  }

  async function nactiSnimky() {
    const seq = ++radarSeq, g = geo, ri = radarIndex;
    const url = (s, x, y) => `${ri.host}${s.path}/512/${g.z - 1}/${wrap(x, g.n / 2)}/${y}/2/1_1.png`;
    // od nejnovějšího – hned je co ukázat, starší se doplní do animace
    for (const s of [...ri.past].reverse()) {
      if (snimky.some(x => x.time === s.time)) continue;
      const img = await Promise.all(g.radar.map(([x, y]) => obrazek(url(s, x, y))));
      if (seq !== radarSeq) return;
      snimky.push({ time: s.time, img });
      snimky.sort((a, b) => a.time - b.time);
      if (snimky.length === 1) { snimekI = 0; kresliRadar(); }
    }
    // staré dlaždice z paměti pryč
    const platne = new Set(ri.past.map(s => s.path));
    for (const u of obrazky.keys()) if (u.includes('/v2/radar/') && ![...platne].some(p => u.includes(p))) obrazky.delete(u);
  }

  function kresliRadar() {
    const p = plocha(radarCv);
    if (!p || !geo || !podklad) return;
    const { c, W, H } = p, g = geo;
    c.drawImage(podklad, 0, 0, W, H);
    const s = snimky[snimekI];
    if (s) g.radar.forEach(([x, y, T], i) => { if (s.img[i]) c.drawImage(s.img[i], g.ox + x * T, g.oy + y * T, T + 0.5, T + 0.5); });
    const [px, py] = g.bod;
    c.beginPath(); c.arc(px, py, 4, 0, 2 * Math.PI);
    c.fillStyle = '#ff5b4f'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.stroke();
    if (s) {
      const cas = new Date(s.time * 1000).toLocaleTimeString(jazyk(), { hour: '2-digit', minute: '2-digit' });
      c.font = '600 11px system-ui, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'bottom';
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(cas, W - 6, H - 4);
      c.fillStyle = '#fff'; c.fillText(cas, W - 6, H - 4);
      // ukazatel průběhu animace: tečky dole vlevo, poslední = nejnovější snímek
      snimky.forEach((_, i) => {
        c.beginPath(); c.arc(8 + i * 7, H - 8, i === snimekI ? 2.6 : 1.8, 0, 2 * Math.PI);
        c.fillStyle = i === snimekI ? '#fff' : 'rgba(255,255,255,.5)'; c.fill();
      });
    }
  }

  // animace: snímky po 600 ms, na nejnovějším chvíli počká
  let tik = 0;
  setInterval(() => {
    if (document.hidden || box.hidden || snimky.length < 2) return;
    tik++;
    if (snimekI === snimky.length - 1 && tik % 4) return;
    snimekI = (snimekI + 1) % snimky.length;
    kresliRadar();
  }, 600);

  async function obnovRadar(znovu) {
    const W = radarCv.clientWidth, H = radarCv.clientHeight;
    if (!W || !H) return;
    try {
      await nactiRadarIndex();
      const g = spoctiGeo(W, H);
      if (!geo || g.klic !== geo.klic || znovu) {
        geo = g; podklad = null; snimky = [];
        await pripravPodklad();
        kresliRadar();
      }
      // nové snímky: vyhodit ty, které už v seznamu nejsou
      const casy = new Set(radarIndex.past.map(s => s.time));
      snimky = snimky.filter(s => casy.has(s.time));
      snimekI = Math.min(snimekI, Math.max(0, snimky.length - 1));
      if (!(await pokrytoMisto())) {
        // mimo dosah radarů: mapa s vyznačeným pokrytím, bez stahování snímků
        snimky = []; radarSeq++;
        kresliRadar();
        radarStav.textContent = 'Radar pro toto místo není k dispozici';
        radarStav.hidden = false;
        return;
      }
      radarStav.hidden = true;
      await nactiSnimky();
    } catch (e) {
      radarStav.textContent = 'Radar se nepodařilo načíst';
      radarStav.hidden = false;
    }
  }

  /* ---------- výstrahy ČHMÚ ---------- */
  const CHMI = 'https://vystrahy-cr.chmi.cz/';
  const KLIC_VYSTRAHY = 'webapp_uvod_vystrahy';     // { lat, lon, orp: {…}|null, t, seznam }
  const vystrahaEl = document.getElementById('pcVystraha');
  const RAD = { Extreme: 3, Severe: 2, Moderate: 1 };

  function najdiOrp(json, lat, lon) {
    const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
    let nej = null, nejD = 3;   // zjednodušené hranice mají mezery → nejbližší ORP do 3 km
    for (const [code, v] of Object.entries(json.orp)) {
      const o = { code, name: v[0], region: v[1], o3: v[2], pm10: v[3], so2: v[4] };
      let uvnitr = false;
      for (const enc of v[5]) {
        const r = [];
        for (let i = 0, la = 0, lo = 0; i < enc.length; i += 2) { la += enc[i]; lo += enc[i + 1]; r.push([la / json.q, lo / json.q]); }
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const [yi, xi] = r[i], [yj, xj] = r[j];
          if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) uvnitr = !uvnitr;
          const ax = (xj - lon) * kx, ay = (yj - lat) * ky, dx = (xi - xj) * kx, dy = (yi - yj) * ky, L2 = dx * dx + dy * dy;
          const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
          const d = Math.hypot(ax + t * dx, ay + t * dy);
          if (d < nejD) { nejD = d; nej = o; }
        }
      }
      if (uvnitr) return o;
    }
    return nej;
  }
  function vyberVystrahy(data, orp, ted) {
    const orpId = 'cz.chmi.orp:' + orp.code;
    const nad = new Set([['region', orp.region], ['o3', orp.o3], ['pm10', orp.pm10], ['so2-no2', orp.so2]].filter(x => x[1]).map(x => `cz.chmi.${x[0]}:${x[1]}`));
    const plati = a => {
      if (a.id === orpId) return true;
      if (!nad.has(a.id)) return false;
      const casti = a.subareas || [];
      return a.whole_area || !casti.length || casti.some(s => (s.id || s) === orpId);
    };
    const vysl = new Map();
    for (const g of (data && data.phenomenon_groups) || []) for (const ag of g.area_groups || []) {
      if (!(ag.areas || []).some(plati)) continue;
      for (const a of ag.single_alerts || []) {
        if (!a.phenomenon || a.is_cancellation) continue;
        const od = a.t_from ? Date.parse(a.t_from) : null, konec = a.t_to ? Date.parse(a.t_to) : null;
        if ((konec && konec <= ted) || (od && od - ted > 48 * 3600000)) continue;
        vysl.set(`${a.phenomenon}|${od}|${konec}`, { jev: a.phenomenon, stupen: a.severity, od, konec, nadpis: (a.headline && a.headline.cz) || '' });
      }
    }
    return [...vysl.values()];
  }
  async function json(url, volby) {
    const r = await fetch(url, volby);
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return r.json();
  }
  // názvy jevů: stejná cache jako Předpověď (chmiTexts, 7 dní)
  async function nazvyJevu() {
    const c = cti('chmiTexts');
    if (c && c.data && Date.now() - c.t < 7 * 24 * 3600000) return c.data;
    const cz = (await json(CHMI + 'config/texts.json')).cz || {}, data = {};
    Object.keys(cz).forEach(k => { if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(k)) data[k] = cz[k]; });
    try { localStorage.setItem('chmiTexts', JSON.stringify({ t: Date.now(), data })); } catch (e) {}
    return data;
  }
  const casVystrahy = ms => {
    const d = new Date(ms), hm = d.toLocaleTimeString(jazyk(), { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? hm : d.toLocaleDateString(jazyk(), { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' ' + hm;
  };
  async function obnovVystrahy(m) {
    if (m.lon < CZ_BOX[0] || m.lon > CZ_BOX[2] || m.lat < CZ_BOX[1] || m.lat > CZ_BOX[3]) { vystrahaEl.hidden = true; return; }
    try {
      let c = cti(KLIC_VYSTRAHY), zmena = false;
      if (!c || c.lat !== m.lat || c.lon !== m.lon) {
        vystrahaEl.hidden = true;   // výstraha předchozího místa nesmí zůstat viset
        c = { lat: m.lat, lon: m.lon, orp: najdiOrp(await json('forecast-orp.json'), m.lat, m.lon), t: 0, seznam: [] };
        zmena = true;
      }
      if (c.orp && Date.now() - c.t > TTL_PREDPOVED) {
        const seznam = vyberVystrahy(await json(CHMI + 'data2/alerts.json', { cache: 'no-store' }), c.orp, Date.now());
        const nazvy = seznam.length ? await nazvyJevu().catch(() => ({})) : {};
        c.seznam = seznam.map(v => ({ ...v, nazev: nazvy[v.jev] || v.nadpis || v.jev }));
        c.t = Date.now(); zmena = true;
      }
      if (zmena) try { localStorage.setItem(KLIC_VYSTRAHY, JSON.stringify(c)); } catch (e) {}
      if (misto !== m) return;
      const ted = Date.now();
      const platne = c.seznam.filter(v => !v.konec || v.konec > ted).sort((a, b) => (RAD[b.stupen] || 0) - (RAD[a.stupen] || 0) || (a.od || 0) - (b.od || 0));
      vystrahaEl.hidden = !platne.length;
      if (!platne.length) return;
      const v = platne[0], b = document.createElement('b'), kdy = document.createElement('span');
      b.textContent = v.nazev; b.dataset.i18n = 'ne';
      kdy.textContent = v.od && v.od > ted ? `od ${casVystrahy(v.od)}` : v.konec ? `platí do ${casVystrahy(v.konec)}` : 'platí do odvolání';
      vystrahaEl.className = 'pc-vystraha' + (v.stupen === 'Extreme' ? ' cervena' : v.stupen === 'Severe' ? ' oranzova' : '');
      vystrahaEl.replaceChildren('⚠️ ', b, ' · ', kdy, ...(platne.length > 1 ? [` (+${platne.length - 1})`] : []));
    } catch (e) { vystrahaEl.hidden = true; }   // bez spojení raději nic než stará výstraha
  }

  /* ---------- běh ---------- */
  async function obnov() {
    if (!SIROKE.matches || (window.USPORADANI && USPORADANI.skryta(USPORADANI.POCASI))) { box.hidden = true; return; }
    box.hidden = false;
    const m = await zjistiMisto();
    const jine = !misto || m.lat !== misto.lat || m.lon !== misto.lon || m.nazev !== misto.nazev;
    misto = m;
    vyplnHlavicku();
    obnovVystrahy(m);
    try {
      predpoved = await nactiPredpoved(m);
      grafStav.hidden = true;
      vyplnHlavicku();
      kresliGraf();
    } catch (e) {
      if (!predpoved || jine) { predpoved = null; grafStav.hidden = false; plocha(grafCv); }
    }
    obnovRadar(jine);
  }

  SIROKE.addEventListener('change', obnov);
  document.addEventListener('uvod-usporadani', () => {   // počasí skryté / vrácené v „Upravit úvod“
    if (USPORADANI.skryta(USPORADANI.POCASI) !== box.hidden) obnov();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) obnov(); });
  setInterval(() => { if (!document.hidden) obnov(); }, 5 * 60 * 1000);
  window.addEventListener('storage', e => { if (e.key === 'savedLocation' || e.key === 'recentLocations') obnov(); });
  // změna rozměru: graf hned, radar s novým výřezem
  let rozmer = '';
  new ResizeObserver(() => {
    if (box.hidden) return;
    kresliGraf();
    const r = `${radarCv.clientWidth}x${radarCv.clientHeight}`;
    if (r !== rozmer) { rozmer = r; if (misto) obnovRadar(false); }
  }).observe(box);
  // téma: jiné barvy grafu, podklad radaru ztlumený do nové barvy stránky
  new MutationObserver(() => {
    kresliGraf();
    if (geo) pripravPodklad().then(kresliRadar);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });

  obnov();
})();
