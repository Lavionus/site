/* Simulátor atomového výbuchu – radioaktivní spad ve větru a dešti (bez DOM, čte ho i node).
   Čas v hodinách od výbuchu, výšky a vzdálenosti v km, vítr v km/h, déšť v mm/h, příkon v Gy/h, dávka v Gy.

   Jak se počítá: ustálený mrak se rozdělí na dávky prachu (výška × velikost zrna). Každou unáší vítr v její výšce,
   padá rychlostí podle velikosti zrna a cestou se rozptyluje. Kde pod mrakem prší, déšť část prachu vymyje.
   Každé dopadlé množství je „otisk“ – kulatá Gaussova skvrna. Aktivita se udává příkonem v 1. hodině, dál klesá t^−1,2.
   Rozdělení zrn, množství a rozptyl jsou srovnané s obrysy Glasstone & Dolan (tab. 9.93) pro stálý vítr – viz test.
   Vymývání deštěm: Λ = 0,3·R^0,8 za hodinu (řádově běžné hodnoty pro jemný prach); skutečnost kolísá i desetkrát. */
const SPAD = (() => {
  const A = typeof ATOM !== 'undefined' ? ATOM : require('./jadro.js');
  const MAX_H = 72, KM = 111.2, RAD = Math.PI / 180;
  /* pádová rychlost zrna: [průměr µm, km/h] */
  const PAD = [[2, 0.0013], [10, 0.03], [20, 0.11], [50, 0.68], [100, 2], [200, 5.4], [500, 14], [1000, 25], [2000, 40]];
  function padani(um) {
    let i = 1; while (i < PAD.length - 1 && um > PAD[i][0]) i++;
    const [a, b] = PAD[i - 1], [c, d] = PAD[i];
    return Math.exp(Math.log(b) + Math.log(um / a) * Math.log(d / b) / Math.log(c / a));
  }
  const P = { median: 225, sigma: 1.8, K: 58, difuze: 0.54, tah: 0.05, n: 600 };
  /* kvantil normálního rozdělení (racionální aproximace, Abramowitz & Stegun 26.2.23) */
  function kvantil(p) {
    const s = p < .5 ? -1 : 1, t = Math.sqrt(-2 * Math.log(p < .5 ? p : 1 - p));
    return s * (t - (2.515517 + .802853 * t + .010328 * t * t) / (1 + 1.432788 * t + .189269 * t * t + .001308 * t * t * t));
  }
  const vrchDeste = R => Math.min(12, 5 + 1.5 * Math.log(1 + R));
  const vymyvani = R => R > 0.02 ? 0.3 * R ** 0.8 : 0;

  /* pocasi: { vitr(lat, lon, z, h) → [na východ, na sever], dest(lat, lon, h) → mm/h } */
  function simuluj(W, typ, nula, pocasi) {
    const h = A.hrib(W), zem = typ === 'zem', celkem = P.K * W * A.podilStepeni(W), otisky = [], drahy = [];
    let suchy = 0, mokry = 0;
    for (let i = 0; i < P.n; i++) {
      const u = (i + .5) / P.n, w = (i * 0.6180339887 + .5) % 1, noha = i % 3 === 0;            // třetina dávek (ale jen desetina aktivity) je v noze hřibu
      const um = zem ? P.median * Math.exp(P.sigma * kvantil(u)) : 1;                             // ve vzduchu vznikne jen jemný aerosol
      const vp = zem ? padani(Math.max(2, Math.min(2000, um))) : 0.0005, m0 = celkem / P.n * (noha ? .3 : 1.35);
      let z = noha ? h.spodek * w : h.spodek + (h.vrch - h.spodek) * w, t = .1, m = m0, lat = nula.lat, lon = nula.lon, L = 0;
      const r0 = h.r * (noha ? .2 : .5), body = [[t, lat, lon, z, m, r0]];
      const tah = noha ? 3 * P.tah : P.tah;                                                        // u země je vzduch neklidnější a prach se rozptýlí víc
      const sig = () => Math.sqrt(r0 * r0 + (P.difuze * t) ** 2 + (tah * L) ** 2);
      while (t < MAX_H && z > 0 && m > m0 * .002) {
        const dopad = z / vp; let dt = Math.min(MAX_H - t, dopad, Math.max(.05, Math.min(.5, dopad / 6)));
        const R = pocasi.dest(lat, lon, t + dt / 2);
        /* v dešti kratší krok, ať otisky navazují a nevzniknou samostatné skvrny */
        if (R > 0) dt = Math.min(dt, Math.max(.08, 1.6 * sig() / Math.max(1, Math.hypot(...pocasi.vitr(lat, lon, z, t)))));
        const [vx, vy] = pocasi.vitr(lat, lon, Math.max(0, z - vp * dt / 2), t + dt / 2);
        lat = Math.max(-85, Math.min(85, lat + vy * dt / KM)); lon += vx * dt / (KM * Math.cos(lat * RAD)); L += Math.hypot(vx, vy) * dt;
        t += dt; z -= vp * dt; if (z < 1e-9) z = 0;
        if (R > 0 && z < vrchDeste(R)) { const k = m * (1 - Math.exp(-vymyvani(R) * dt)); if (k > 0) { otisky.push({ lat, lon, s: sig(), t, a: k, mokry: true }); m -= k; mokry += k; } }
        if (z === 0) { otisky.push({ lat, lon, s: sig(), t, a: m, mokry: false }); suchy += m; m = 0; }
        body.push([t, lat, lon, z, m, sig()]);
      }
      drahy.push(body);
    }
    return { W, typ, nula, celkem, suchy, mokry, otisky, drahy };
  }

  /* kolik z otisku už leží na zemi v čase t (dopad je rozložený v čase, ne naráz) */
  const podil = (o, t) => Math.max(0, Math.min(1, (t - o.t) / Math.max(.1, .3 * o.t) + .5));
  /* váha otisku podle veličiny: 'ref' = příkon přepočtený na 1. hodinu, 'prikon' = příkon teď, 'davka' = dávka venku od výbuchu */
  function vaha(o, vel, t) {
    if (vel === 'ref') return o.a;
    const p = podil(o, t); if (!p) return 0;
    return o.a * p * (vel === 'prikon' ? A.prikonCas(1, Math.max(.2, t)) : A.davkaSpad(1, Math.max(.1, o.t), t));
  }
  const dLon = x => ((x + 540) % 360 + 360) % 360 - 180;
  /* hodnota v bodě */
  function vBode(sim, b, vel, t) {
    let s = 0;
    for (const o of sim.otisky) {
      const y = (b.lat - o.lat) * KM, x = dLon(b.lon - o.lon) * KM * Math.cos((b.lat + o.lat) / 2 * RAD), q = (x * x + y * y) / (2 * o.s * o.s);
      if (q < 12) { const v = vaha(o, vel, t); if (v) s += v * Math.exp(-q) / (2 * Math.PI * o.s * o.s); }
    }
    return s;
  }
  /* sečte skvrny do mřížky w×h; naMriz(lat, lon) → [x, y, buněk na km], hodnoty = [{lat, lon, s, v}] */
  function rastr(w, h, skvrny, naMriz) {
    const G = new Float32Array(w * h), ex = new Float32Array(w);
    for (const o of skvrny) {
      if (!(o.v > 0)) continue;
      const [cx, cy, mer] = naMriz(o.lat, o.lon), s = Math.max(.6, o.s * mer), d = 4.5 * s;
      const x0 = Math.max(0, Math.ceil(cx - d)), x1 = Math.min(w - 1, Math.floor(cx + d)), y0 = Math.max(0, Math.ceil(cy - d)), y1 = Math.min(h - 1, Math.floor(cy + d));
      if (x0 > x1 || y0 > y1) continue;
      const k = 1 / (2 * s * s), A0 = o.v * mer * mer / (2 * Math.PI * s * s);
      for (let x = x0; x <= x1; x++) ex[x] = Math.exp(-(x - cx) * (x - cx) * k);
      for (let y = y0; y <= y1; y++) { const e = A0 * Math.exp(-(y - cy) * (y - cy) * k); for (let x = x0, i = y * w + x0; x <= x1; x++, i++) G[i] += e * ex[x]; }
    }
    return G;
  }
  /* totéž rychle: rozmazaná (velká) skvrna se sečte v hrubší mřížce a ta se nakonec lineárně zjemní; odchylka do 5 % (hlídá test) */
  function rastrRychly(w, h, skvrny, naMriz) {
    const kose = [[], [], [], [], [], []];
    for (const o of skvrny) {
      if (!(o.v > 0)) continue;
      const m = naMriz(o.lat, o.lon), s = o.s * m[2], d = 4.5 * Math.max(.6, s);
      if (m[0] < -d || m[1] < -d || m[0] > w + d || m[1] > h + d) continue;
      let i = 0; while (i < 5 && s >= 4 << i) i++;
      kose[i].push({ lat: m, lon: 0, s: o.s, v: o.v });
    }
    let G = rastr(w, h, kose[0], m => m);
    for (let i = 1; i < 6; i++) {
      if (!kose[i].length) continue;
      const k = 1 << i, W = Math.ceil(w / k) + 1, H = Math.ceil(h / k) + 1, C = rastr(W, H, kose[i], m => [m[0] / k, m[1] / k, m[2] / k]);
      for (let y = 0, n = 0; y < h; y++) {
        const j = y >> i, f = (y - j * k) / k, a = j * W, b = a + W;
        for (let x = 0; x < w; n++) {
          const c = x >> i, l = C[a + c] * (1 - f) + C[b + c] * f, p = C[a + c + 1] * (1 - f) + C[b + c + 1] * f, kon = Math.min(w, (c + 1) * k), dl = (p - l) / k;
          if (l === 0 && p === 0) { n += kon - x - 1; x = kon; continue; }
          for (let q = l + dl * (x - c * k), z = n; x < kon; x++, z++, q += dl) { G[z] += q; n = z; }
        }
      }
    }
    return G;
  }
  const skvrny = (sim, vel, t) => sim.otisky.map(o => ({ lat: o.lat, lon: o.lon, s: o.s, v: vaha(o, vel, t) }));
  /* co je ještě ve vzduchu v čase t: poloha a zbylé množství každé dávky */
  function veVzduchu(sim, t) {
    const v = [];
    for (const b of sim.drahy) {
      const kon = b[b.length - 1][0]; if (t >= kon && kon < MAX_H - 1e-6) continue;                // už celá dopadla
      let i = 1; while (i < b.length - 1 && b[i][0] < t) i++;
      const p = b[i - 1], q = b[i] || p, f = q === p ? 0 : Math.max(0, Math.min(1, (t - p[0]) / (q[0] - p[0]))), m = k => p[k] + (q[k] - p[k]) * f;
      const mn = q[4] === 0 ? p[4] : m(4); if (mn > 0) v.push({ lat: m(1), lon: m(2), z: m(3), v: mn, s: m(5) });
    }
    return v;
  }
  /* hustota mraku (na km²) v místě jedné jeho dávky */
  const hustota = (m, b) => m.reduce((s, o) => { const y = (b.lat - o.lat) * KM, x = (b.lon - o.lon) * KM * Math.cos(b.lat * RAD), q = (x * x + y * y) / (2 * o.s * o.s); return q < 12 ? s + o.v * Math.exp(-q) / (2 * Math.PI * o.s * o.s) : s; }, 0);
  const bilance = (sim, t) => { let s = 0, m = 0; for (const o of sim.otisky) { const k = o.a * podil(o, t); if (o.mokry) m += k; else s += k; } return { suchy: s / sim.celkem, mokry: m / sim.celkem, vzduch: Math.max(0, 1 - (s + m) / sim.celkem) }; };

  /* dosah (nejvzdálenější bod) a plocha pro každý práh; vnořené mřížky kolem nuly, ať je vidět i malá silná skvrna */
  function rozsah(...a) { const g = rozsahKroky(...a); let k; do k = g.next(); while (!k.done); return k.value; }
  /* po krocích (jedna mřížka = jeden krok), aby přehrávání neškubalo */
  function* rozsahKroky(sim, vel, t, prahy, N = 121) {
    /* souřadnice X, Y = Mercator v km na rovnoběžce výbuchu; skutečná délka = × cos(šířky)/c */
    const c = Math.cos(sim.nula.lat * RAD), R = KM / RAD * c, merc = lat => R * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)), Y0 = merc(sim.nula.lat);
    const naX = lon => (lon - sim.nula.lon) * RAD * R, naY = lat => merc(lat) - Y0, zLat = Y => (2 * Math.atan(Math.exp((Y + Y0) / R)) - Math.PI / 2) / RAD, zLon = X => sim.nula.lon + X / (RAD * R);
    const sk = skvrny(sim, vel, t).filter(o => o.v > 0), min = Math.min(...prahy);
    const vysl = prahy.map(g => ({ g, dosah: 0, plocha: 0, box: null })); if (!sk.length) return vysl;
    let L = 1;
    for (const o of sk) if (sk.length * o.v / (2 * Math.PI * o.s * o.s) > min) { const k = c / Math.cos(o.lat * RAD); L = Math.max(L, Math.abs(naY(o.lat)) + 4 * o.s * k, Math.abs(naX(o.lon)) + 4 * o.s * k); }
    const hotovo = prahy.map(() => false);
    for (let k = 0; k < 5; k++, L /= 3) {
      const b = 2 * L / (N - 1), G = rastrRychly(N, N, sk, (lat, lon) => [(naX(lon) + L) / b, (L - naY(lat)) / b, c / Math.cos(lat * RAD) / b]);
      const lat = Array.from({ length: N }, (_, y) => zLat(L - y * b)), cos = lat.map(x => Math.cos(x * RAD));
      prahy.forEach((g, i) => {
        if (hotovo[i]) return;
        let n = 0, d = 0, S = 0, kraj = false, x0 = N, x1 = 0, y0 = N, y1 = 0;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (G[y * N + x] >= g) {
          const dy = (lat[y] - sim.nula.lat) * RAD / 2, dx = (x * b - L) / R / 2;
          n++; S += (b * cos[y] / c) ** 2; d = Math.max(d, Math.sin(dy) ** 2 + c * cos[y] * Math.sin(dx) ** 2); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          if (!x || !y || x === N - 1 || y === N - 1) kraj = true;
        }
        if (kraj && k) { hotovo[i] = true; return; }                                             // přesahuje jemnější mřížku → platí hrubší
        if (n || !k) vysl[i] = { g, dosah: 2 * KM / RAD * Math.asin(Math.min(1, Math.sqrt(d))), plocha: S, box: n ? [lat[y1], zLon(x0 * b - L), lat[y0], zLon(x1 * b - L)] : null };
      });
      if (hotovo.every(Boolean)) break;
      yield;
    }
    return vysl;
  }

  /* co čeká člověka v bodě b: kdy začne padat, nejvyšší příkon, dávky do konce výpočtu, kdy venku klesne pod 10 mGy/h; cas = hodnoty v tu chvíli */
  const pametMist = new WeakMap();                                                                 // průběh v místě se při posunu času nemění
  function misto(sim, b, cas) {
    const klic = b.lat + ',' + b.lon; let p = pametMist.get(sim);
    if (!p || p.klic !== klic) { p = { klic, ...prubeh(sim, b) }; pametMist.set(sim, p); }
    return p.m && { ...p.m, ted: cas === undefined ? null : { prikon: p.sum('prikon', cas), davka: p.sum('davka', cas) } };
  }
  function prubeh(sim, b) {
    const tady = []; let R1 = 0, mokre = 0;
    for (const o of sim.otisky) {
      const a = vBode({ otisky: [o] }, b, 'ref'); if (!a) continue;
      tady.push({ t: o.t, a }); R1 += a; if (o.mokry) mokre += a;
    }
    if (R1 < 1e-4) return { m: null };
    const sum = (vel, t) => tady.reduce((s, o) => s + vaha(o, vel, t), 0);
    let od = MAX_H, spadlo = false, max = 0, maxT = 0, klid = null;
    for (let i = 0; i <= 240; i++) {
      const t = .1 + (MAX_H - .1) * (i / 240) ** 2, p = sum('prikon', t);
      if (!spadlo && tady.reduce((s, o) => s + o.a * podil(o, t), 0) > .03 * R1) { od = t; spadlo = true; }
      if (p > max) { max = p; maxT = t; }
      if (p >= .01) klid = null; else if (max >= .01 && klid === null) klid = t;
    }
    if (max >= .01 && klid === null) klid = (R1 / .01) ** (1 / 1.2);                               // až po konci výpočtu → z t^−1,2
    const venku = sum('davka', MAX_H);
    return { sum, m: { R1, od, max, maxT, klid, venku, dum: venku / 3, sklep: venku / 40, dest: mokre / R1 } };
  }

  /* ---------- počasí ---------- */
  /* dohled v dešti (km) – hrubý odhad z intenzity */
  const dohledDeste = R => R > .05 ? Math.min(A.JASNO, 11 / Math.sqrt(R)) : A.JASNO;
  /* smer = odkud vane (°); dest = { mm, od, trva } */
  function rucni(rychlost, smer, dest) {
    const v = [-rychlost * Math.sin(smer * RAD), -rychlost * Math.cos(smer * RAD)];
    const d = (lat, lon, h) => dest && dest.mm > 0 && h >= dest.od && h < dest.od + dest.trva ? dest.mm : 0;
    return { zname: () => true, vitr: () => v, dest: d, dohled: (lat, lon, h) => dohledDeste(d(lat, lon, h)) };
  }
  const HLADINY = [[925, .76], [850, 1.46], [700, 3.0], [500, 5.6], [300, 9.2], [200, 11.8], [100, 16.2], [50, 20.6]];
  /* dvě vnořené mřížky 5×5 (stupně šířky od výbuchu): hustá pro okolí, řídká pro mrak, který doletí tisíce km */
  const OD_LAT = [[-3, -1.3, 0, 1.3, 3], [-26, -10, 0, 10, 26]];
  function mrizka(nula) {
    const c = Math.max(.2, Math.cos(nula.lat * RAD));
    return OD_LAT.map(O => ({ lat: O.map(x => Math.max(-85, Math.min(85, nula.lat + x))), lon: O.map(x => nula.lon + Math.max(-179, Math.min(179, x / c))) }));
  }
  /* kdy = Date výbuchu; vrací adresu a popis mřížky */
  function dotaz(nula, kdy) {
    const m = mrizka(nula), la = [], lo = [], iso = d => d.toISOString().slice(0, 13) + ':00', od = new Date(Math.floor(kdy / 36e5) * 36e5);
    for (const g of m) for (const a of g.lat) for (const b of g.lon) { la.push(a.toFixed(2)); lo.push(dLon(b).toFixed(2)); }
    const pole = ['precipitation', 'visibility', 'wind_speed_10m', 'wind_direction_10m', ...HLADINY.flatMap(([p]) => [`wind_speed_${p}hPa`, `wind_direction_${p}hPa`])];
    return { m, od, url: `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=${pole}&start_hour=${iso(od)}&end_hour=${iso(new Date(+od + (MAX_H + 1) * 36e5))}&timezone=GMT&wind_speed_unit=kmh` };
  }
  /* odpověď Open-Meteo → počasí v prostoru a čase (lineární interpolace) */
  function zOpenMeteo(odp, q, kdy) {
    if (!Array.isArray(odp) || odp.length !== q.m.reduce((n, g) => n + g.lat.length * g.lon.length, 0)) throw new Error('neúplná odpověď');
    const posun = (kdy - q.od) / 36e5, zs = [0.01, ...HLADINY.map(x => x[1])];
    const body = odp.map(o => {
      const H = o.hourly, n = H.time.length;
      const vr = ['10m', ...HLADINY.map(x => x[0] + 'hPa')].map(k => {
        const s = H['wind_speed_' + k], d = H['wind_direction_' + k]; if (!s || !d) return null;
        const u = new Float32Array(n), v = new Float32Array(n); let platne = 0;
        for (let i = 0; i < n; i++) { if (s[i] == null || d[i] == null) { u[i] = i ? u[i - 1] : 0; v[i] = i ? v[i - 1] : 0; continue; } platne++; u[i] = -s[i] * Math.sin(d[i] * RAD); v[i] = -s[i] * Math.cos(d[i] * RAD); }
        return platne ? { u, v } : null;
      });
      for (let i = 1; i < vr.length; i++) if (!vr[i]) vr[i] = vr[i - 1];
      for (let i = vr.length - 2; i >= 0; i--) if (!vr[i]) vr[i] = vr[i + 1];
      if (!vr[0]) throw new Error('chybí vítr');
      return { n, vr, r: Float32Array.from(H.precipitation || [], x => x || 0), d: H.visibility || [] };
    });
    const [blizko, daleko] = q.m, stred = blizko.lon[2], nB = blizko.lat.length * blizko.lon.length;
    const uvnitr = (g, lat, lon) => lat > g.lat[0] - 1e-6 && lat < g.lat[4] + 1e-6 && lon > g.lon[0] - 1e-6 && lon < g.lon[4] + 1e-6, unwrap = lon => stred + dLon(lon - stred);
    const kde = (O, x) => { let i = 1; while (i < O.length - 1 && x > O[i]) i++; const s = O[i] - O[i - 1]; return [i - 1, s ? Math.max(0, Math.min(1, (x - O[i - 1]) / s)) : 0]; };
    const cas = (P, h) => { const x = Math.max(0, Math.min(P.length - 1, h)), i = Math.min(P.length - 2, Math.floor(x)), f = x - i; return P[i] * (1 - f) + P[i + 1] * f; };
    const rohy = (lat, lon0) => { const lon = unwrap(lon0), bl = uvnitr(blizko, lat, lon), g = bl ? blizko : daleko, z = bl ? 0 : nB, nLon = g.lon.length, [i0, a] = kde(g.lat, lat), [j, b] = kde(g.lon, lon), i = i0 + z / nLon; return [[i * nLon + j, (1 - a) * (1 - b)], [i * nLon + j + 1, (1 - a) * b], [(i + 1) * nLon + j, a * (1 - b)], [(i + 1) * nLon + j + 1, a * b]]; };
    const poc = {
      zname: (lat, lon) => uvnitr(daleko, lat, unwrap(lon)),                                       // máme tu vůbec data?
      /* dohled z nejbližšího bodu; model ho všude nemá → odhad z deště */
      dohled(lat, lon, h) { const [i] = rohy(lat, lon).sort((a, b) => b[1] - a[1])[0], x = body[i].d[Math.round(h + posun)]; return typeof x === 'number' ? Math.max(.3, Math.min(40, x / 1000)) : dohledDeste(poc.dest(lat, lon, h)); },
      vitr(lat, lon, z, h) { const [k, f] = kde(zs, z); let x = 0, y = 0; for (const [i, w] of rohy(lat, lon)) { if (!w) continue; const p = body[i].vr[k], r = body[i].vr[k + 1]; x += w * (cas(p.u, h + posun) * (1 - f) + cas(r.u, h + posun) * f); y += w * (cas(p.v, h + posun) * (1 - f) + cas(r.v, h + posun) * f); } return [x, y]; },
      /* srážky jsou úhrn za předchozí hodinu */
      dest(lat, lon, h) { let s = 0; for (const [i, w] of rohy(lat, lon)) { const R = body[i].r; if (w && R.length) s += w * R[Math.max(0, Math.min(R.length - 1, Math.floor(h + posun) + 1))]; } return s < .05 ? 0 : s; },
    };
    return poc;
  }
  return { MAX_H, P, simuluj, vaha, vBode, rastr, rastrRychly, skvrny, veVzduchu, hustota, dohledDeste, bilance, rozsah, rozsahKroky, misto, rucni, mrizka, dotaz, zOpenMeteo, vrchDeste, vymyvani, padani };
})();
if (typeof module !== 'undefined') module.exports = SPAD;
