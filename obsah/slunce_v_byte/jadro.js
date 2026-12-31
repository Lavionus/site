/* Slunce v bytě – výpočet bez DOM (stránka i node). Metry, stupně, azimut od severu po směru hodin.
   Místnost: x podél hlavní stěny, y dovnitř, z nahoru; hlavní stěna má y = 0 a okno v ní míří na azimut `az`.
   U jižního okna je tedy x na východ a y na sever. */
(function (koren) {
  'use strict';
  const RAD = Math.PI / 180, { sin, cos, tan, asin, acos, atan2, min, max, abs, floor, round, hypot } = Math;
  const mod = (a, n) => ((a % n) + n) % n, mez = (x, a, b) => min(b, max(a, x));

  // ---------------------------------------------------------------- slunce (Meeus/NOAA, chyba do setin stupně)
  function slunce(ms, lat, lon) {
    const jd = ms / 864e5 + 2440587.5, T = (jd - 2451545) / 36525, L0 = mod(280.46646 + T * (36000.76983 + T * .0003032), 360), M = 357.52911 + T * (35999.05029 - .0001537 * T), e = .016708634 - T * (.000042037 + .0000001267 * T);
    const C = sin(M * RAD) * (1.914602 - T * (.004817 + .000014 * T)) + sin(2 * M * RAD) * (.019993 - .000101 * T) + sin(3 * M * RAD) * .000289, om = 125.04 - 1934.136 * T, lam = L0 + C - .00569 - .00478 * sin(om * RAD);
    const eps = 23 + (26 + (21.448 - T * (46.815 + T * (.00059 - T * .001813))) / 60) / 60 + .00256 * cos(om * RAD), dek = asin(sin(eps * RAD) * sin(lam * RAD)), y = tan(eps / 2 * RAD) ** 2;
    const rovn = 4 / RAD * (y * sin(2 * L0 * RAD) - 2 * e * sin(M * RAD) + 4 * e * y * sin(M * RAD) * cos(2 * L0 * RAD) - .5 * y * y * sin(4 * L0 * RAD) - 1.25 * e * e * sin(2 * M * RAD));
    const psc = mod(ms / 6e4 + rovn + 4 * lon, 1440), H = (psc / 4 - 180) * RAD, f = lat * RAD, sv = mez(sin(f) * sin(dek) + cos(f) * cos(dek) * cos(H), -1, 1); let v = asin(sv) / RAD;
    const a = mod(atan2(sin(H), cos(H) * sin(f) - tan(dek) * cos(f)) / RAD + 180, 360);
    if (v > -1) v += 1.02 / 60 / tan((v + 10.3 / (v + 5.11)) * RAD);   // lom světla u obzoru
    return { v, a, psc, dek: dek / RAD };
  }

  // ---------------------------------------------------------------- občanský čas
  const formaty = new Map();
  function posun(ms, pasmo) {
    let f = formaty.get(pasmo); if (f === undefined) { try { f = new Intl.DateTimeFormat('en-US', { timeZone: pasmo, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); } catch (x) { f = null; } formaty.set(pasmo, f); }
    if (!f) return 60; const o = {}; for (const p of f.formatToParts(ms)) o[p.type] = +p.value; return round((Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) - floor(ms / 6e4) * 6e4) / 6e4);
  }
  /* okamžik pro den a minutu na hodinách; den = 'RRRR-MM-DD' */
  function okamzik(den, minuta, pasmo) { const [r, m, d] = den.split('-').map(Number), z = Date.UTC(r, m - 1, d) + minuta * 6e4; let p = posun(z - posun(z, pasmo) * 6e4, pasmo); return z - p * 6e4; }
  /* totéž pro celý den: posun se v něm mění nejvýš jednou, stačí ho zjistit ráno a večer */
  function denCasu(den, pasmo) { const [r, m, d] = den.split('-').map(Number), z = Date.UTC(r, m - 1, d), a = posun(z - posun(z, pasmo) * 6e4, pasmo), b = posun(z + 1439 * 6e4 - a * 6e4, pasmo); return a === b ? q => z + (q - a) * 6e4 : q => okamzik(den, q, pasmo); }
  const dny = rok => { const o = []; for (let t = Date.UTC(rok, 0, 1); new Date(t).getUTCFullYear() === rok; t += 864e5) o.push(new Date(t).toISOString().slice(0, 10)); return o; };
  const poradi = den => { const [r, m, d] = den.split('-').map(Number); return round((Date.UTC(r, m - 1, d) - Date.UTC(r, 0, 1)) / 864e5); };

  // ---------------------------------------------------------------- místnost
  const STENY = [{ u: [1, 0], n: [0, 1] }, { u: [0, 1], n: [-1, 0] }, { u: [1, 0], n: [0, -1] }, { u: [0, 1], n: [1, 0] }];
  const delkaSteny = (m, st) => st % 2 ? m.h : m.s, pocatek = (m, st) => st === 1 ? [m.s, 0] : st === 2 ? [0, m.h] : [0, 0];
  const osy = az => ({ x: [-cos(az * RAD), sin(az * RAD)], y: [-sin(az * RAD), -cos(az * RAD)] });   // [východ, sever]
  /* směr ke slunci v osách místnosti */
  function smer(az, s) { const o = osy(az), c = cos(s.v * RAD), E = sin(s.a * RAD) * c, N = cos(s.a * RAD) * c; return [E * o.x[0] + N * o.x[1], E * o.y[0] + N * o.y[1], sin(s.v * RAD)]; }
  /* bod mapy (metry na východ a na sever od paty okna) → osy místnosti a zpět */
  const naMistnost = (d, E, N) => { const o = osy(d.az); return [d.mistnost.s / 2 + E * o.x[0] + N * o.x[1], -d.mistnost.zed + E * o.y[0] + N * o.y[1]]; };
  const naMapu = (d, x, y) => { const o = osy(d.az), a = x - d.mistnost.s / 2, b = y + d.mistnost.zed; return [a * o.x[0] + b * o.y[0], a * o.x[1] + b * o.y[1]]; };

  /* vše, co venku stíní: hrany v osách místnosti, výška nad podlahou místnosti */
  function priprav(d) {
    const m = d.mistnost, tel = [];
    const pridej = (rohy, vyska, o) => { const h = []; for (const r of rohy) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (hypot(a[0] - b[0], a[1] - b[1]) > .01) h.push(a[0], a[1], b[0], b[1]); } tel.push(Object.assign({ h: Float64Array.from(h), v: vyska - m.patro, rohy }, o)); };
    d.domy.forEach((q, i) => pridej([q.p, ...(q.diry || [])].map(r => r.map(b => naMistnost(d, b[0], b[1]))), q.v, { druh: 'dum', i, vlastni: !!q.vlastni }));
    d.prekazky.forEach((q, i) => {
      const y = -m.zed - q.vzd, x = m.s / 2 + q.posun, hl = q.t === 'strom' ? q.sir : 12;
      if (q.t === 'strom') pridej([Array.from({ length: 12 }, (_, k) => [x + q.sir / 2 * cos(k * 30 * RAD), y + q.sir / 2 * sin(k * 30 * RAD)])], q.v, { druh: 'strom', i, listnaty: q.listnaty });
      else pridej([[[x - q.sir / 2, y - hl], [x + q.sir / 2, y - hl], [x + q.sir / 2, y], [x - q.sir / 2, y]]], q.v, { druh: 'rucni', i });
    });
    return { d, tel, okna: d.okna.map(o => Object.assign({ delka: delkaSteny(m, o.st) }, o)) };
  }
  /* list je na stromě zhruba od května do října */
  const olisten = p => p >= 115 && p <= 304;
  /* tangens výšky, nad kterou je z bodu ve směru (hx, hy) volná obloha */
  function obzor(P, q, hx, hy, listi) {
    let t = -1; for (const o of P.tel) {
      if (o.listnaty && !listi || o.v <= q[2]) continue; const h = o.h; let bl = 1e9, n = 0;
      for (let i = 0; i < h.length; i += 4) { const ax = h[i] - q[0], ay = h[i + 1] - q[1], bx = h[i + 2] - q[0], by = h[i + 3] - q[1], ca = hx * ay - hy * ax, cb = hx * by - hy * bx; if (ca > 0 === cb > 0) continue; const k = ca / (ca - cb), l = (ax + (bx - ax) * k) * hx + (ay + (by - ay) * k) * hy; if (l > 0) { n++; if (l < bl) bl = l; } }
      if (n % 2) { if (o.druh === 'strom') return 1e9; } else if (n) t = max(t, (o.v - q[2]) / bl);   // lichý počet = bod leží uvnitř: vlastní dům nestíní, koruna stromu ano
    }
    return t;
  }
  /* projde paprsek z vnějšího líce okna (podél stěny a, výška z) kolem markýzy a boků lodžie? c = složka kolmo ven */
  function kolemOkna(o, a, z, sa, sz, c) {
    if (!(o.pres > 0)) return true; const H = o.p + o.v + o.nad, k1 = o.x - o.s / 2 - .3, k2 = o.x + o.s / 2 + .3;
    if (sz > 0 && H > z) { const t = (H - z) / sz, w = a + sa * t; if (t * c < o.pres && w > k1 && w < k2) return false; }
    if (o.boky && abs(sa) > 1e-9) { const t = ((sa > 0 ? k2 : k1) - a) / sa; if (t >= 0 && t * c < o.pres && z + sz * t < H) return false; } return true;
  }
  const naStenu = (m, st, a, ven) => { const w = STENY[st], o = pocatek(m, st); return [o[0] + w.u[0] * a - w.n[0] * ven, o[1] + w.u[1] * a - w.n[1] * ven]; };
  /* oknem číslo i paprsek z bodu p ven: bod na vnějším líci, nebo null */
  function oknem(P, o, p, s) {
    const m = P.d.mistnost, w = STENY[o.st], c = -(s[0] * w.n[0] + s[1] * w.n[1]); if (c < 1e-6) return null; const pc = pocatek(m, o.st), rx = p[0] - pc[0], ry = p[1] - pc[1], vz = rx * w.n[0] + ry * w.n[1], a0 = rx * w.u[0] + ry * w.u[1], sa = s[0] * w.u[0] + s[1] * w.u[1];
    for (const l of [vz, vz + m.zed]) { const t = l / c, a = a0 + sa * t, z = p[2] + s[2] * t; if (abs(a - o.x) > o.s / 2 || z < o.p || z > o.p + o.v) return null; if (l !== vz || !m.zed) { if (!kolemOkna(o, a, z, sa, s[2], c)) return null; const q = naStenu(m, o.st, a, m.zed + .06); return [q[0], q[1], z]; } }
    return null;
  }
  /* svítí v daném směru slunce na bod p v místnosti? */
  function osvit(P, s, p, listi) { if (s[2] <= 0) return false; const r = hypot(s[0], s[1]); for (const o of P.okna) { const q = oknem(P, o, p, s); if (q && s[2] / r > obzor(P, q, s[0] / r, s[1] / r, listi)) return true; } return false; }

  // ---------------------------------------------------------------- okno jako celek
  const N = 6, BIN = 720;
  /* obzor z mřížky bodů okna, aby se rok nemusel počítat hranu po hraně */
  function profily(P) {
    if (P.prof) return P.prof; const m = P.d.mistnost, strom = P.tel.some(o => o.listnaty); return P.prof = P.okna.map(o => {
      const w = STENY[o.st], b = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = o.x + ((i + .5) / N - .5) * o.s, z = o.p + (j + .5) / N * o.v, q = naStenu(m, o.st, a, m.zed + .06); b.push({ a, z, q: [q[0], q[1], z], t: [new Float32Array(BIN), strom ? new Float32Array(BIN) : null] }); }
      for (let k = 0; k < BIN; k++) { const u = (k + .5) / BIN * 2 * Math.PI, hx = cos(u), hy = sin(u); if (hx * w.n[0] + hy * w.n[1] >= .01) continue; for (const x of b) { x.t[0][k] = obzor(P, x.q, hx, hy, true); if (strom) x.t[1][k] = obzor(P, x.q, hx, hy, false); } }
      return b;
    });
  }
  /* podíl plochy okna, kterým jde slunce až dovnitř, a hloubka, kam dosáhne na podlahu */
  function oknoVeSlunci(P, i, s, listi) {
    const o = P.okna[i], w = STENY[o.st], c = -(s[0] * w.n[0] + s[1] * w.n[1]); if (c < .01 || s[2] <= .002) return { f: 0, c: 0, dosah: 0 };
    const b = profily(P)[i], sa = s[0] * w.u[0] + s[1] * w.u[1], r = hypot(s[0], s[1]), t = s[2] / r, k = floor(mod(atan2(s[1], s[0]) / (2 * Math.PI), 1) * BIN) % BIN, dz = P.d.mistnost.zed / c, hl = o.st % 2 ? P.d.mistnost.s : P.d.mistnost.h; let n = 0, dosah = 0;
    for (const x of b) { if (abs(x.a - sa * dz - o.x) > o.s / 2 || x.z - s[2] * dz < o.p) continue; if (t <= (listi || !x.t[1] ? x.t[0] : x.t[1])[k]) continue; if (!kolemOkna(o, x.a, x.z, sa, s[2], c)) continue; n++; dosah = max(dosah, (x.z - s[2] * dz) * c / s[2]); }
    return { f: n / b.length, c, dosah: min(hl, dosah) };
  }
  /* přímé záření za jasna kolmo na paprsek, W/m² (Meinel, vzduchová hmota Kasten–Young) – odhad */
  const zareni = v => v <= 0 ? 0 : 1353 * .7 ** ((1 / (sin(v * RAD) + .50572 * (v + 6.07995) ** -1.6364)) ** .678), SKLO = .6;
  /* níž než 2° nad obzorem slunce skoro vždy něco zakryje (stromy, zástavba dál, opar) */
  const NIZKO = 2;
  function chvile(P, s, listi) { const e = smer(P.d.az, s); let vykon = 0, f = 0, dosah = 0; if (s.v >= NIZKO) P.okna.forEach((o, i) => { const r = oknoVeSlunci(P, i, e, listi); vykon += r.f * r.c * o.s * o.v; f = max(f, r.f); dosah = max(dosah, r.dosah); }); return { f, dosah, vykon: vykon * zareni(s.v) * SKLO }; }
  const PRAH = .02;

  /* den po `krok` minutách: úseky, kdy slunce svítí dovnitř, energie a největší dosah */
  function den(P, datum, krok = 2) {
    const d = P.d, c = denCasu(datum, d.pasmo), listi = olisten(poradi(datum)), us = []; let e = 0, dosah = 0, minut = 0, ted = null, kdy = 0;
    for (let q = 0; q < 1440; q += krok) { const s = slunce(c(q), d.lat, d.lon), r = s.v > 0 ? chvile(P, s, listi) : { f: 0, vykon: 0, dosah: 0 }; if (r.f > PRAH) { minut += krok; e += r.vykon * krok / 6e4; if (r.dosah > dosah) { dosah = r.dosah; kdy = q; } if (!ted) us.push(ted = [q, q + krok]); else ted[1] = q + krok; } else ted = null; }
    return { useky: us, minut, kwh: e, dosah, kdy };
  }
  /* rok po deseti minutách: výkon ve wattech, −1 = slunce pod obzorem */
  const KROK = 10;
  function rok(P, r) {
    const d = P.d, D = dny(r), n = 1440 / KROK, a = new Float32Array(D.length * n), minut = new Float32Array(D.length), kwh = new Float32Array(D.length), dosah = new Float32Array(D.length), v = new Float32Array(D.length * n), az = new Float32Array(D.length * n);
    D.forEach((x, i) => { const c = denCasu(x, d.pasmo), l = olisten(i); for (let k = 0; k < n; k++) { const s = slunce(c(k * KROK + KROK / 2), d.lat, d.lon), j = i * n + k; v[j] = s.v; az[j] = s.a; if (s.v <= 0) { a[j] = -1; continue; } const q = chvile(P, s, l); if (q.f > PRAH) { a[j] = max(.5, q.vykon); minut[i] += KROK; kwh[i] += q.vykon * KROK / 6e4; dosah[i] = max(dosah[i], q.dosah); } } });
    return { rok: r, dny: D, n, a, v, az, minut, kwh, dosah };
  }
  /* souvislá období roku (i přes Silvestra), ve kterých platí podmínka; [první, poslední] pořadí dne */
  function obdobi(n, plati) { const o = []; for (let i = 0; i < n; i++) if (plati(i)) { if (o.length && o[o.length - 1][1] === i - 1) o[o.length - 1][1] = i; else o.push([i, i]); } if (o.length > 1 && o[0][0] === 0 && o[o.length - 1][1] === n - 1) { o[0][0] = o.pop()[0]; } return o; }

  /* minuty slunce na podlaze (nebo ve výšce z) po políčkách; dny = seznam dat, výsledek je průměr na den */
  function podlaha(P, data, nx, ny, krok = 6, z = .02) {
    const m = P.d.mistnost, a = new Float32Array(nx * ny); for (const x of data) { const c = denCasu(x, P.d.pasmo), l = olisten(poradi(x)); for (let q = krok / 2; q < 1440; q += krok) { const s = slunce(c(q), P.d.lat, P.d.lon); if (s.v <= 0 || chvile(P, s, l).f <= 0) continue; const e = smer(P.d.az, s); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (osvit(P, e, [(i + .5) / nx * m.s, (j + .5) / ny * m.h, z], l)) a[j * nx + i] += krok / data.length; } } return a;
  }

  // ---------------------------------------------------------------- věci
  /* z = výška místa, které nás zajímá; [š, h] půdorys; celo = směr, kterým se věc dívá (natočení 0 = k oknu, −y) */
  const VECI = {
    postel: { ikona: '🛏️', nazev: 'Postel', s: 1.6, h: 2.05, z: .55, bod: [0, .75], co: 'na polštář' },
    stul: { ikona: '🖥️', nazev: 'Stůl s monitorem', s: 1.4, h: .7, z: 1.05, bod: [0, -.05], celo: 1, co: 'na monitor' },
    televize: { ikona: '📺', nazev: 'Televize', s: 1.4, h: .4, z: .95, bod: [0, -.1], celo: 1, co: 'na obrazovku' },
    pohovka: { ikona: '🛋️', nazev: 'Pohovka', s: 2.1, h: .9, z: 1.05, bod: [0, .1], co: 'do obličeje' },
    jidelni: { ikona: '🍽️', nazev: 'Jídelní stůl', s: 1.4, h: .85, z: .76, bod: [0, 0], co: 'na stůl' },
    kytka: { ikona: '🪴', nazev: 'Kytka', s: .45, h: .45, z: .6, bod: [0, 0], co: 'na listy' },
    obraz: { ikona: '🖼️', nazev: 'Obraz', s: .9, h: .06, z: 1.55, bod: [0, -.05], celo: 1, co: 'na obraz' },
  };
  /* sledovaný bod věci v místnosti a směr, kterým se dívá */
  function bodVeci(q) { const t = VECI[q.t], c = cos(q.o * RAD), s = sin(q.o * RAD), [x, y] = t.bod; return { p: [q.x + x * c - y * s, q.y + x * s + y * c, t.z], celo: t.celo ? [s, -c] : null }; }
  const naVec = (P, b, e, l) => (!b.celo || e[0] * b.celo[0] + e[1] * b.celo[1] > .03) && osvit(P, e, b.p, l);
  function vecDen(P, q, datum, krok = 2) { const b = bodVeci(q), c = denCasu(datum, P.d.pasmo), l = olisten(poradi(datum)), us = []; let ted = null, minut = 0; for (let t = 0; t < 1440; t += krok) { const s = slunce(c(t), P.d.lat, P.d.lon); if (s.v >= NIZKO && naVec(P, b, smer(P.d.az, s), l)) { minut += krok; if (!ted) us.push(ted = [t, t + krok]); else ted[1] = t + krok; } else ted = null; } return { useky: us, minut }; }
  /* rok věci: minuty po dnech; R = výsledek rok() (kde nesvítí oknem, nemá smysl hledat) */
  function vecRok(P, q, R) { const b = bodVeci(q), o = new Float32Array(R.dny.length); for (let i = 0; i < o.length; i++) { const l = olisten(i); for (let k = 0; k < R.n; k++) { const j = i * R.n + k; if (R.a[j] > 0 && naVec(P, b, smer(P.d.az, { v: R.v[j], a: R.az[j] }), l)) o[i] += KROK; } } return o; }

  // ---------------------------------------------------------------- proslunění podle ČSN EN 17037+A1
  /* nejmenší výška slunce podle zeměpisné šířky, tabulka D.1 (výběr) */
  const VYSKY = [[34.9, 23], [37.9, 20], [40.45, 19], [41.8, 18], [42.7, 17], [44.5, 16], [46.25, 15], [48.2, 14], [50.1, 13], [51.5, 12], [52.5, 11], [55.6, 10], [59.25, 8], [64.1, 6]];
  const nejmensiVyska = lat => VYSKY.reduce((a, b) => abs(b[0] - abs(lat)) < abs(a[0] - abs(lat)) ? b : a)[1];
  /* bod uprostřed okna, 30 cm nad parapetem a aspoň 1,2 m nad podlahou, na vnitřním líci */
  function prosluneni(P, datum, vmin) {
    const c = denCasu(datum, P.d.pasmo), m = P.d.mistnost, l = olisten(poradi(datum)); let n = 0; const body = P.okna.map(o => { const w = STENY[o.st], q = naStenu(m, o.st, o.x, 0); return { o, p: [q[0] + w.n[0] * 1e-6, q[1] + w.n[1] * 1e-6, max(o.p + .3, 1.2)] }; }).filter(b => b.p[2] < b.o.p + b.o.v);
    for (let q = 0; q < 1440; q++) { const s = slunce(c(q), P.d.lat, P.d.lon); if (s.v < vmin) continue; const e = smer(P.d.az, s), r = hypot(e[0], e[1]); if (body.some(b => { const v = oknem(P, b.o, b.p, e); return v && e[2] / r > obzor(P, v, e[0] / r, e[1] / r, l); })) n++; }
    return n;
  }
  const uroven = minut => minut >= 240 ? 3 : minut >= 180 ? 2 : minut >= 90 ? 1 : 0;

  // ---------------------------------------------------------------- domy z mapy
  const naMetry = (lat0, lon0, lat, lon) => [(lon - lon0) * 111320 * cos(lat0 * RAD), (lat - lat0) * 111195];
  const cislo = x => { const n = parseFloat(String(x == null ? '' : x).replace(',', '.')); return isFinite(n) && n > 0 && n < 400 ? n : 0; };
  /* výška z popisků OpenStreetMap; odhad = nikdo ji tam nezapsal */
  function vyskaDomu(t) { const v = cislo(t.height) || cislo(t['building:height']); if (v) return { v, odhad: 0 }; const p = cislo(t['building:levels']), s = cislo(t['roof:levels']), ploch = t['roof:shape'] === 'flat'; if (p) return { v: round((p * 3.1 + (cislo(t['roof:height']) || s * 2.8 || (ploch ? .5 : 2.5))) * 2) / 2, odhad: 1 }; return { v: /garage|shed|hut|roof|carport|kiosk|service/.test(t.building) ? 3 : 8, odhad: 2 }; }
  const obsahKruhu = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  function zOSM(prvky, lat0, lon0) {
    const o = [], kruh = g => { const r = g.filter(Boolean).map(b => naMetry(lat0, lon0, b.lat, b.lon)); if (r.length > 1 && hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < .05) r.pop(); return r; };
    for (const e of prvky || []) {
      const t = e.tags || {}; if (!t.building || t.building === 'no' || t.location === 'underground') continue; const v = vyskaDomu(t);
      if (e.type === 'way' && e.geometry) { const p = kruh(e.geometry); if (p.length > 2) o.push({ p, v: v.v, odhad: v.odhad }); }
      else if (e.type === 'relation' && e.members) { const spoj = role => { const kusy = e.members.filter(q => q.type === 'way' && q.geometry && (q.role || 'outer') === role).map(q => q.geometry.filter(Boolean).map(b => naMetry(lat0, lon0, b.lat, b.lon))), out = []; const tyz = (a, b) => hypot(a[0] - b[0], a[1] - b[1]) < .05; while (kusy.length) { let k = kusy.shift(), zm = true; while (zm && !tyz(k[0], k[k.length - 1])) { zm = false; for (let i = 0; i < kusy.length; i++) { const q = kusy[i], kon = k[k.length - 1]; if (tyz(q[0], kon) || tyz(q[q.length - 1], kon)) { k = k.concat((tyz(q[0], kon) ? q : q.slice().reverse()).slice(1)); kusy.splice(i, 1); zm = true; break; } } } if (k.length > 3 && tyz(k[0], k[k.length - 1])) { k.pop(); out.push(k); } } return out; }; const diry = spoj('inner'); for (const p of spoj('outer')) o.push({ p, diry: diry.filter(q => uvnitr(p, q[0])), v: v.v, odhad: v.odhad }); }
    }
    return o;
  }
  function uvnitr(p, b) { let u = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > b[1] !== p[j][1] > b[1] && b[0] < (p[j][0] - p[i][0]) * (b[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) u = !u; return u; }
  /* stěna domu nejblíž kliknutí: pata okna a azimut, kam se stěna dívá */
  function fasada(domy, b) {
    let n = null; domy.forEach((q, i) => [q.p, ...(q.diry || [])].forEach((r, k) => { const znam = (obsahKruhu(r) > 0 ? 1 : -1) * (k ? -1 : 1); r.forEach((a, j) => { const c = r[(j + 1) % r.length], dx = c[0] - a[0], dy = c[1] - a[1], l = hypot(dx, dy); if (l < .5) return; const t = mez(((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / l / l, 0, 1), p = [a[0] + dx * t, a[1] + dy * t], v = hypot(p[0] - b[0], p[1] - b[1]); if (!n || v < n.v - 1e-9) n = { v, i, bod: p, delka: l, az: mod(atan2(dy * znam, -dx * znam) / RAD, 360) }; }); }));
    return n;
  }
  /* které domy z okna nejvíc cloní obloze, kudy chodí slunce; [pořadí v tel, úhel, azimut] */
  function kdoStini(P) {
    const o = P.okna[0]; if (!o) return []; const q2 = naStenu(P.d.mistnost, o.st, o.x, P.d.mistnost.zed + .06), q = [q2[0], q2[1], o.p + o.v / 2], os = osy(P.d.az), r = P.tel.map((t, i) => { let nej = 0, kde = 0; const J = { tel: [t] }; for (let a = 0; a < 360; a += 2) { if (abs(P.d.lat) > 25 && (P.d.lat > 0 ? a < 45 || a > 315 : a > 135 && a < 225)) continue; const E = sin(a * RAD), Nn = cos(a * RAD), hx = E * os.x[0] + Nn * os.x[1], hy = E * os.y[0] + Nn * os.y[1], w = STENY[o.st]; if (hx * w.n[0] + hy * w.n[1] > -.05) continue; const u = obzor(J, q, hx, hy, true); if (u > nej) { nej = u; kde = a; } } return [i, Math.atan(nej) / RAD, kde]; });
    return r.filter(x => x[1] > 2).sort((a, b) => b[1] - a[1]);
  }

  // ---------------------------------------------------------------- uložený stav
  const VYCHOZI = () => ({ misto: 'Praha', lat: 50.08, lon: 14.43, pasmo: 'Europe/Prague', az: 200, mistnost: { s: 3.8, h: 4.8, v: 2.7, zed: .4, patro: 6.5 }, okna: [{ st: 0, x: 1.9, s: 1.8, v: 1.5, p: .85, pres: 0, nad: .2, boky: false }], domy: [], prekazky: [{ t: 'dum', vzd: 16, sir: 64, posun: 14, v: 17 }], veci: [{ t: 'postel', x: 2.72, y: 2.75, o: 270 }, { t: 'stul', x: .95, y: 4.4, o: 0 }, { t: 'kytka', x: 3.4, y: .55, o: 0 }], den: '', min: 720 });
  const ma = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function ocisti(x) {
    const z = VYCHOZI(), n = (v, d, a, b) => (v = typeof v === 'number' || typeof v === 'string' && v !== '' ? +v : NaN, isFinite(v) ? mez(v, a, b) : d), o = x && typeof x === 'object' ? x : {}, M = o.mistnost && typeof o.mistnost === 'object' ? o.mistnost : {}, pole = q => Array.isArray(q) ? q.filter(y => y && typeof y === 'object') : [];
    const m = { s: n(M.s, z.mistnost.s, 1, 30), h: n(M.h, z.mistnost.h, 1, 30), v: n(M.v, z.mistnost.v, 1.8, 10), zed: n(M.zed, z.mistnost.zed, 0, 1.5), patro: n(M.patro, z.mistnost.patro, -4, 300) };
    const okna = (Array.isArray(o.okna) ? pole(o.okna) : z.okna).slice(0, 6).map(q => { const st = round(n(q.st, 0, 0, 3)), l = delkaSteny(m, st), s = n(q.s, 1.5, .2, l), v = n(q.v, 1.5, .2, m.v), p = n(q.p, .9, 0, m.v - v); return { st, x: n(q.x, l / 2, s / 2, l - s / 2), s, v, p, pres: n(q.pres, 0, 0, 6), nad: n(q.nad, .2, 0, 3), boky: !!q.boky }; });
    const bod = b => Array.isArray(b) && isFinite(b[0]) && isFinite(b[1]) && b[0] !== null && b[1] !== null ? [mez(+b[0], -900, 900), mez(+b[1], -900, 900)] : null, kruh = r => { const q = Array.isArray(r) ? r.slice(0, 400).map(bod) : []; return q.length > 2 && q.every(Boolean) ? q : null; };
    const domy = pole(o.domy).slice(0, 400).map(q => { const p = kruh(q.p); if (!p) return null; const r = { p, v: n(q.v, 8, 0, 400), odhad: round(n(q.odhad, 0, 0, 2)) }; const dr = (Array.isArray(q.diry) ? q.diry : []).slice(0, 20).map(kruh).filter(Boolean); if (dr.length) r.diry = dr; if (q.vlastni) r.vlastni = true; return r; }).filter(Boolean);
    const prekazky = (Array.isArray(o.prekazky) ? pole(o.prekazky) : z.prekazky).slice(0, 8).map(q => q.t === 'strom' ? { t: 'strom', vzd: n(q.vzd, 10, .5, 500), sir: n(q.sir, 6, .5, 60), posun: n(q.posun, 0, -300, 300), v: n(q.v, 10, 1, 60), listnaty: q.listnaty !== false } : { t: 'dum', vzd: n(q.vzd, 15, .5, 500), sir: n(q.sir, 20, .5, 500), posun: n(q.posun, 0, -300, 300), v: n(q.v, 12, .5, 400) });
    const veci = (Array.isArray(o.veci) ? pole(o.veci) : z.veci).filter(q => typeof q.t === 'string' && ma(VECI, q.t)).slice(0, 12).map(q => ({ t: q.t, x: n(q.x, m.s / 2, 0, m.s), y: n(q.y, m.h / 2, 0, m.h), o: mod(n(q.o, 0, -720, 720), 360) }));
    let pasmo = z.pasmo; if (typeof o.pasmo === 'string') { try { new Intl.DateTimeFormat('en', { timeZone: o.pasmo }); pasmo = o.pasmo; } catch (e) { /* neznámé pásmo */ } }
    const D = typeof o.den === 'string' && /^\d{4}-\d\d-\d\d$/.test(o.den) && !isNaN(Date.parse(o.den)) && +o.den.slice(0, 4) >= 1950 && +o.den.slice(0, 4) <= 2100 ? o.den : '';
    return { misto: typeof o.misto === 'string' ? o.misto.slice(0, 80) : z.misto, lat: n(o.lat, z.lat, -66, 66), lon: n(o.lon, z.lon, -180, 180), pasmo, az: mod(n(o.az, z.az, -720, 720), 360), mistnost: m, okna, domy, prekazky, veci, den: D, min: round(n(o.min, z.min, 0, 1439)) };
  }
  /* odkaz nenese přesnou adresu: poloha na setiny stupně, z domů jen ty, které opravdu stíní */
  const b64 = t => (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(t))) : Buffer.from(t, 'utf8').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), zb64 = t => { t = t.replace(/-/g, '+').replace(/_/g, '/'); return typeof atob === 'function' ? decodeURIComponent(escape(atob(t))) : Buffer.from(t, 'base64').toString('utf8'); };
  function naOdkaz(d) { const r = JSON.parse(JSON.stringify(d)), P = priprav(d), kdo = new Set(kdoStini(P).filter(q => P.tel[q[0]].druh === 'dum').slice(0, 14).map(q => P.tel[q[0]].i)), z = b => b.map(q => [round(q[0] * 10) / 10, round(q[1] * 10) / 10]); r.lat = round(r.lat * 100) / 100; r.lon = round(r.lon * 100) / 100; r.misto = ''; r.domy = d.domy.filter((_, i) => kdo.has(i)).map(q => Object.assign({ p: z(q.p), v: q.v }, q.diry && q.diry.length ? { diry: q.diry.map(z) } : {}, q.vlastni ? { vlastni: true } : {})); return b64(JSON.stringify(r)); }
  function zOdkazu(t) { try { const o = JSON.parse(zb64(t)); return o && typeof o === 'object' && o.mistnost && Array.isArray(o.okna) ? ocisti(o) : null; } catch (e) { return null; } }

  const STRANY = ['sever', 'severovýchod', 'východ', 'jihovýchod', 'jih', 'jihozápad', 'západ', 'severozápad'], svetova = az => STRANY[round(mod(az, 360) / 45) % 8];
  const API = { NIZKO, svetova, slunce, posun, okamzik, denCasu, dny, poradi, STENY, delkaSteny, naStenu, osy, smer, naMistnost, naMapu, priprav, olisten, obzor, oknem, osvit, oknoVeSlunci, chvile, zareni, den, rok, KROK, obdobi, podlaha, VECI, bodVeci, vecDen, vecRok, nejmensiVyska, prosluneni, uroven, naMetry, vyskaDomu, zOSM, uvnitr, fasada, kdoStini, VYCHOZI, ocisti, naOdkaz, zOdkazu, mod };
  if (typeof module === 'object' && module.exports) module.exports = API; else koren.SVIT = API;
})(typeof self !== 'undefined' ? self : this);
