/* ============================================================
   historicalWeather/jadro.js – výpočty statistiky počasí (bez DOM, testuje se v node:
   _test/historicalWeather_test.js).

   Řada = { od: den, n: počet dní, T, TX, TN, R, S, SNIH, NAPADLO, G, H, F, OBL : Float32Array|null }
     den  = celé číslo, dny od 1. 1. 1970; NaN = hodnota chybí
     T průměr, TX max, TN min (°C) · R srážky (mm) · S slunce (h) · SNIH výška pokrývky (cm) ·
     NAPADLO nový sníh (cm) · G náraz (km/h) · H vlhkost (%) · F průměrný vítr (km/h) · OBL oblačnost (%)
   ============================================================ */
(function (koren) {
'use strict';

const VELICINY = ['T', 'TX', 'TN', 'R', 'S', 'SNIH', 'NAPADLO', 'G', 'H', 'F', 'OBL'];

/* ---------- kalendář ---------- */
const denZ = (r, m, d) => Math.round(Date.UTC(r, m - 1, d) / 864e5) + 0;
function rozloz(den) { const x = new Date(den * 864e5); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; }
const isoZ = den => new Date(den * 864e5).toISOString().slice(0, 10);
const zIso = s => denZ(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10));
const prestupny = r => (r % 4 === 0 && r % 100 !== 0) || r % 400 === 0;
const dniVMesici = (r, m) => [31, prestupny(r) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
const ZACATKY = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
/* pořadí dne v „přestupném“ roce 0–365, aby 1. březen měl vždy stejné číslo */
const poradi = (m, d) => ZACATKY[m - 1] + d - 1;
function zPoradi(p) { let m = 11; while (ZACATKY[m] > p) m--; return [m + 1, p - ZACATKY[m] + 1]; }

/* ---------- základní statistika ---------- */
const platne = a => { const v = []; for (const x of a) if (x !== null && x !== undefined && x === x) v.push(x); return v; };
function prumer(a) { const v = platne(a); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN; }
function smodch(a) { const v = platne(a); if (v.length < 2) return NaN; const p = prumer(v); return Math.sqrt(v.reduce((s, x) => s + (x - p) * (x - p), 0) / (v.length - 1)); }
/* kvantil ze seřazeného pole, lineární interpolace (typ 7 – stejně jako Excel PERCENTIL.INC a numpy) */
function kvantilS(s, q) {
  if (!s.length) return NaN;
  const i = q * (s.length - 1), a = Math.floor(i), b = Math.ceil(i);
  return s[a] + (s[b] - s[a]) * (i - a);
}
const serad = a => platne(a).sort((x, y) => x - y);
const kvantil = (a, q) => kvantilS(serad(a), q);
/* kolik procent hodnot je menších (shodné hodnoty napůl) */
function percentil(a, x) { const v = platne(a); if (!v.length || x !== x) return NaN; let m = 0, r = 0; for (const y of v) { if (y < x) m++; else if (y === x) r++; } return 100 * (m + r / 2) / v.length; }
/* pořadí od největší (1 = největší), shodné hodnoty sdílejí lepší místo */
function poradiShora(a, x) { let p = 1; for (const y of platne(a)) if (y > x) p++; return p; }

/* distribuční funkce normálního rozdělení (Abramowitz–Stegun 7.1.26, chyba < 1,5e−7) a inverze (Acklam) */
function fi(z) {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + e) / 2 : (1 - e) / 2;
}
function fiInv(p) {
  if (!(p > 0 && p < 1)) return p <= 0 ? -Infinity : Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239],
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - 0.02425) return -fiInv(1 - p);
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ---------- trend: Mann–Kendall s Hamedovou–Raovou opravou na autokorelaci, Senova směrnice s 95% intervalem ----------
   x = roky (můžou mít mezery), y = hodnoty; směrnice je na jednotku x */
function trend(x, y) {
  const X = [], Y = [];
  for (let i = 0; i < x.length; i++) if (y[i] === y[i] && y[i] !== null && y[i] !== undefined) { X.push(x[i]); Y.push(y[i]); }
  const n = X.length;
  if (n < 10) return null;
  let s = 0; const sm = [];
  for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { s += Math.sign(Y[j] - Y[i]); sm.push((Y[j] - Y[i]) / (X[j] - X[i])); }
  sm.sort((a, b) => a - b);
  const sen = kvantilS(sm, 0.5);
  const shody = {}; for (const v of Y) shody[v] = (shody[v] || 0) + 1;
  let varS = n * (n - 1) * (2 * n + 5);
  for (const k in shody) { const t = shody[k]; varS -= t * (t - 1) * (2 * t + 5); }
  varS /= 18;
  /* autokorelace pořadí řady zbavené trendu, jen významné posuny (Hamed a Rao 1998) */
  const zb = Y.map((v, i) => v - sen * X[i]);
  const r = zb.map(v => { let m = 0, e = 0; for (const w of zb) { if (w < v) m++; else if (w === v) e++; } return m + (e + 1) / 2; });
  const pr = prumer(r); let c0 = 0; for (const v of r) c0 += (v - pr) * (v - pr);
  let sou = 0;
  if (c0 > 0) for (let k = 1; k < n - 2; k++) {
    let c = 0; for (let i = 0; i < n - k; i++) c += (r[i] - pr) * (r[i + k] - pr);
    const rho = c / c0;
    if (Math.abs(rho) > 1.959964 / Math.sqrt(n)) sou += (n - k) * (n - k - 1) * (n - k - 2) * rho;
  }
  /* opravu používáme jen směrem k opatrnosti – kladná autokorelace rozptyl zvětšuje, zmenšit ho nenecháme */
  const oprava = Math.max(1, 1 + 2 / (n * (n - 1) * (n - 2)) * sou);
  const sd = Math.sqrt(varS * oprava);
  const z = sd === 0 ? 0 : s > 0 ? (s - 1) / sd : s < 0 ? (s + 1) / sd : 0;
  const p = Math.min(1, 2 * (1 - fi(Math.abs(z))));
  const N = sm.length, c = 1.959964 * sd;
  const naMiste = i => sm[Math.max(0, Math.min(N - 1, Math.round(i)))];
  const posun = kvantilS(serad(Y.map((v, i) => v - sen * X[i])), 0.5);
  return { n, sen, dolni: naMiste((N - c) / 2 - 1), horni: naMiste((N + c) / 2), posun, z, p, tau: s / (n * (n - 1) / 2), oprava, od: X[0], do: X[n - 1] };
}

/* klouzavý průměr přes okno let (střed), potřebuje aspoň 80 % hodnot okna */
function klouzavy(y, okno) {
  const pul = Math.floor(okno / 2);
  return y.map((_, i) => {
    if (i - pul < 0 || i - pul + okno > y.length) return NaN;
    const v = platne(y.slice(i - pul, i - pul + okno));
    return v.length >= okno * 0.8 ? prumer(v) : NaN;
  });
}

/* ---------- řada ---------- */
function novaRada(od, n) { const r = { od, n }; for (const v of VELICINY) r[v] = null; return r; }
function pole(n) { return new Float32Array(n).fill(NaN); }

/* rozbalený soubor stanice (viz tools/pocasi_stanice.py) → řada */
function zeStanice(bajty, popis) {
  const prevod = { T: ['T', .1], TMA: ['TX', .1], TMI: ['TN', .1], SRA: ['R', .1], SSV: ['S', .1], SCE: ['SNIH', .1], Fmax: ['G', .36] };
  let od = Infinity, konec = -Infinity;
  for (const k in popis.prvky) { od = Math.min(od, popis.prvky[k][0]); konec = Math.max(konec, popis.prvky[k][0] + popis.prvky[k][1]); }
  const r = novaRada(od, konec - od);
  let p = 0;
  for (const k in popis.prvky) {
    const [zac, n] = popis.prvky[k], [cil, nas] = prevod[k], a = pole(r.n);
    for (let i = 0; i < n; i++) {
      let v = bajty[p + i] | (bajty[p + n + i] << 8); if (v > 32767) v -= 65536;
      /* kvůli Float32 zaokrouhlit, aby 25,0 bylo 25 a ne 24,999 */
      if (v !== -32768) a[zac - od + i] = k === 'Fmax' ? v * nas : v / 10;
    }
    p += 2 * n; r[cil] = a;
  }
  return r;
}

/* odpověď archive-api Open-Meteo (daily) → řada */
function zOpenMeteo(j) {
  /* hodnoty se zařazují podle data, ne podle pořadí: kdyby server den vynechal, vznikne díra a nic se neposune */
  const d = j.daily, dny = d.time.map(zIso), od = dny[0], n = dny[dny.length - 1] - od + 1, r = novaRada(od, n);
  const P = { temperature_2m_mean: ['T', 1], temperature_2m_max: ['TX', 1], temperature_2m_min: ['TN', 1], precipitation_sum: ['R', 1], sunshine_duration: ['S', 1 / 3600],
    snowfall_sum: ['NAPADLO', 1], cloud_cover_mean: ['OBL', 1], relative_humidity_2m_mean: ['H', 1], wind_speed_10m_mean: ['F', 1], wind_gusts_10m_max: ['G', 1] };
  for (const k in P) if (d[k]) { const a = pole(n); let neco = false; for (let i = 0; i < dny.length; i++) if (d[k][i] !== null && d[k][i] !== undefined) { a[dny[i] - od] = d[k][i] * P[k][1]; neco = true; } if (neco) r[P[k][0]] = a; }
  return orizni(r);
}
/* odřízne konec, kde ještě není teplota (ERA5 má zpoždění asi 5 dní) */
function orizni(r) {
  let n = r.n; const t = r.T || r.TX || r.R;
  if (!t) return r;
  while (n > 0 && t[n - 1] !== t[n - 1]) n--;
  if (n === r.n) return r;
  const o = novaRada(r.od, n); for (const v of VELICINY) if (r[v]) o[v] = r[v].slice(0, n); return o;
}
/* spojí dvě řady; kde se překrývají, platí novější (b) */
function spoj(a, b) {
  const od = Math.min(a.od, b.od), konec = Math.max(a.od + a.n, b.od + b.n), r = novaRada(od, konec - od);
  for (const v of VELICINY) {
    if (!a[v] && !b[v]) continue;
    const p = pole(r.n);
    if (a[v]) p.set(a[v], a.od - od);
    if (b[v]) for (let i = 0; i < b.n; i++) if (b[v][i] === b[v][i]) p[b.od - od + i] = b[v][i];
    r[v] = p;
  }
  return r;
}
/* ---------- úplnost a díry ----------
   Díra = dny bez hodnoty mezi prvním a posledním dnem, kdy se veličina měří. Co je před začátkem a po konci, díra není. */
function uplnost(r) {
  const o = [];
  for (const v of VELICINY) {
    const a = r[v]; if (!a) continue;
    let z = 0, k = r.n - 1; while (z < r.n && a[z] !== a[z]) z++; if (z === r.n) continue; while (a[k] !== a[k]) k--;
    const q = { v, od: r.od + z, do: r.od + k, dni: k - z + 1, chybi: 0, nej: 0, diry: [], roky: {} };
    for (let i = z; i <= k; i++) if (a[i] !== a[i]) { const b = i; while (a[i] !== a[i]) { const y = rozloz(r.od + i)[0]; q.roky[y] = (q.roky[y] || 0) + 1; i++; } q.diry.push([r.od + b, i - b]); q.chybi += i - b; q.nej = Math.max(q.nej, i - b); }
    o.push(q);
  }
  return o;
}
/* stejná díra u víc veličin → jeden řádek: [{ od, n, v: [veličiny] }] podle data */
function seznamDer(u) {
  const m = new Map();
  for (const q of u) for (const [od, n] of q.diry) { const k = od + '|' + n; if (!m.has(k)) m.set(k, { od, n, v: [] }); m.get(k).v.push(q.v); }
  return [...m.values()].sort((a, b) => a.od - b.od || a.n - b.n);
}
/* počet různých dnů, kdy chybí aspoň jedna veličina */
function dnySDirou(u) { const s = new Set(); for (const q of u) for (const [od, n] of q.diry) for (let i = 0; i < n; i++) s.add(od + i); return s.size; }
/* co v rozsahu dnů a–b chybí (mimo řadu i uvnitř) aspoň u jedné z veličin; úseky blíž než „slouc“ dní se spojí → [[od, do]] */
function chybejici(r, a, b, klice, slouc) {
  const o = [];
  for (let d = a; d <= b; d++) {
    const i = r ? d - r.od : -1; let ok = r && i >= 0 && i < r.n; if (ok) for (const v of klice) if (!r[v] || r[v][i] !== r[v][i]) { ok = false; break; }
    if (ok) continue;
    const p = o[o.length - 1]; if (p && d - p[1] <= (slouc || 0) + 1) p[1] = d; else o.push([d, d]);
  }
  return o;
}

/* ---------- doplnění stanice z modelu ----------
   Kde stanice nemá měření, vezme se ERA5 a přepočte se na místo: teploty o průměrný rozdíl stanice − model v témže kalendářním měsíci,
   srážky a nárazy poměrem. Rozdíl se bere ze dnů kolem díry, kde je obojí. Přesnost ověřuje _test/historicalWeather_test.js. */
const DOPLNIT = ['T', 'TX', 'TN', 'R', 'G'], OKOLI = 365;
/* díry veličin od roku 1940 do dne „konec“, i za koncem měření → { v: [[od, do]] } */
function diryKDoplneni(r, klice, konec) {
  const z40 = denZ(1940, 1, 1), o = {};
  for (const q of uplnost(r)) if (klice.includes(q.v)) { const a = Math.max(q.od, z40); if (a <= konec) { const l = chybejici(r, a, konec, [q.v]); if (l.length) o[q.v] = l; } }
  return o;
}
/* co z modelu stáhnout: díry a rok na obě strany kvůli přepočtu; co už v modelu „m“ je, se nestahuje znovu */
function usekyModelu(r, m, klice, konec) {
  const d = diryKDoplneni(r, klice, konec), z40 = denZ(1940, 1, 1), l = [].concat(...Object.values(d)).map(([a, b]) => [Math.max(z40, a - OKOLI), Math.min(konec, b + OKOLI)]).sort((a, b) => a[0] - b[0]), o = [];
  for (const q of l) { const p = o[o.length - 1]; if (p && q[0] <= p[1] + OKOLI) p[1] = Math.max(p[1], q[1]); else o.push(q); }
  return [].concat(...o.map(([a, b]) => chybejici(m, a, b, klice, 30)));
}
function doplnek(r, m, klice, konec) {
  const d = diryKDoplneni(r, klice, konec), v = novaRada(r.od, Math.max(r.n, konec - r.od + 1)), pocet = {}, zbyva = {};
  for (const k in d) {
    const podil = k === 'R' || k === 'G', o = pole(v.n); pocet[k] = zbyva[k] = 0;
    for (const [a, b] of d[k]) {
      /* okolí rok, když tam je společných dnů málo, tak tři a pět let */
      let s = null; for (const ok of [1, 3, 5]) { s = Array.from({ length: 13 }, () => [0, 0, 0]);
        for (const [x0, x1] of [[a - ok * OKOLI, a - 1], [b + 1, b + ok * OKOLI]]) for (let q = x0; q <= x1; q++) { const A = hodnota(r, k, q), B = hodnota(m, k, q); if (A !== A || B !== B) continue; for (const i of [0, rozloz(q)[1]]) { s[i][0] += A; s[i][1] += B; s[i][2]++; } }
        if (s[0][2] >= 300) break; }
      for (let q = a; q <= b; q++) {
        const B = hodnota(m, k, q); if (B !== B || s[0][2] < 300) { zbyva[k]++; continue; }
        const g = s[rozloz(q)[1]], c = k === 'R' || g[2] < 25 ? s[0] : g;
        o[q - v.od] = Math.round(10 * (podil ? (c[1] > 0 ? B * c[0] / c[1] : B) : B + (c[0] - c[1]) / c[2])) / 10; pocet[k]++;
      }
    }
    if (pocet[k]) v[k] = o;
  }
  return { rada: v, pocet, zbyva };
}
/* měření + doplněk; měření má vždy přednost. r.dopl[v][i] = 1 tam, kde hodnota není změřená */
function sDoplnkem(r, d) {
  let n = r.n; for (const k of DOPLNIT) if (d[k]) for (let i = d.n - 1; d.od + i >= r.od + n; i--) if (d[k][i] === d[k][i]) { n = d.od + i - r.od + 1; break; }
  const o = Object.assign({}, r, { n, dopl: {} });
  for (const v of VELICINY) if (r[v]) { o[v] = pole(n); o[v].set(r[v]); }
  for (const k of DOPLNIT) if (d[k] && o[k]) { const z = new Uint8Array(n); let c = 0; for (let i = 0; i < d.n; i++) { const q = d.od + i - r.od, x = d[k][i]; if (q >= 0 && q < n && x === x && o[k][q] !== o[k][q]) { o[k][q] = x; z[q] = 1; c++; } } if (c) o.dopl[k] = z; }
  /* přepočet každé veličiny zvlášť nesmí dát minimum nad maximem */
  if (o.T && o.TX && o.TN) for (let i = 0; i < n; i++) { const a = o.dopl.TX && o.dopl.TX[i], b = o.dopl.TN && o.dopl.TN[i], c = o.dopl.T && o.dopl.T[i]; if (!(a || b || c)) continue;
    if (a && o.TX[i] < o.T[i]) o.TX[i] = o.T[i]; if (b && o.TN[i] > o.T[i]) o.TN[i] = o.T[i]; if (a && o.TX[i] < o.TN[i]) o.TX[i] = o.TN[i]; if (b && o.TN[i] > o.TX[i]) o.TN[i] = o.TX[i]; if (c) o.T[i] = Math.min(Math.max(o.T[i], o.TN[i] === o.TN[i] ? o.TN[i] : -99), o.TX[i] === o.TX[i] ? o.TX[i] : 99); }
  return o;
}

/* ---------- uložení do JSON a zpět ---------- */
const FORMAT = 'statistika-pocasi', VERZE = 1;
const POPISY = { T: ['průměrná teplota', '°C', -95, 65], TX: ['maximální teplota', '°C', -95, 65], TN: ['minimální teplota', '°C', -95, 65], R: ['srážky', 'mm', 0, 2500], S: ['sluneční svit', 'h', 0, 24.1],
  SNIH: ['sníh na zemi', 'cm', 0, 2000], NAPADLO: ['nový sníh', 'cm', 0, 500], G: ['nejsilnější náraz větru', 'km/h', 0, 500], H: ['vlhkost vzduchu', '%', 0, 101], F: ['průměrný vítr', 'km/h', 0, 400], OBL: ['oblačnost', '%', 0, 101] };
/* misto = { typ, nazev, lat, lon, vyska, … }, stazeno = den; doplnek = { rada, kdy } zvlášť od měření, jen doplněné dny */
function doJson(r, misto, zdroj, stazeno, doplnek) {
  const v = {}; for (const k of VELICINY) if (r[k]) v[k] = { popis: POPISY[k][0], jednotka: POPISY[k][1], hodnoty: Array.from(r[k], x => x === x ? Math.round(x * 100) / 100 + 0 : null) };
  return { misto, zdroj, stazeno: isoZ(stazeno), od: isoZ(r.od), do: isoZ(r.od + r.n - 1), dni: r.n, dniSDirou: dnySDirou(uplnost(r)), veliciny: v, doplnenoZModelu: doplnek ? { stazeno: isoZ(doplnek.kdy), hodnoty: Object.fromEntries(DOPLNIT.filter(k => doplnek.rada[k]).map(k => [k, Array.from(doplnek.rada[k], (x, i) => [isoZ(doplnek.rada.od + i), Math.round(x * 10) / 10]).filter(q => q[1] === q[1])])) } : undefined };
}
const baleni = (mista, kdy) => ({ format: FORMAT, verze: VERZE, ulozeno: kdy, mista });
const jeIso = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && isoZ(zIso(s)) === s;
const jeC = x => typeof x === 'number' && isFinite(x);
/* text souboru → [{ misto, zdroj, stazeno, rada }]; nesrovnalost = Error s vysvětlením, nic se neopravuje potichu */
function zJson(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error('Soubor není platný JSON, nejspíš je poškozený nebo neúplný.'); }
  if (j && Array.isArray(j.years) && j.location) throw new Error('Tohle je soubor ze staré verze stránky. Je v něm jen jeden souhrnný řádek za každý rok, bez denních hodnot, takže z něj statistiky spočítat nejdou. Stáhněte místo znovu a uložte nový soubor.');
  if (!j || j.format !== FORMAT || !Array.isArray(j.mista) || !j.mista.length) throw new Error('Tohle není soubor uložený touto stránkou.');
  if (j.verze > VERZE) throw new Error('Soubor uložila novější verze stránky. Obnovte stránku a zkuste to znovu.');
  return j.mista.map(q => {
    const m = q.misto || {}, jm = String(m.nazev || '').slice(0, 120);
    if (!jm || !jeC(m.lat) || !jeC(m.lon) || Math.abs(m.lat) > 90 || Math.abs(m.lon) > 180) throw new Error('V souboru chybí název nebo souřadnice místa.');
    if (!jeIso(q.od) || !jeIso(q.do) || !Number.isInteger(q.dni) || q.dni < 1 || zIso(q.do) - zIso(q.od) + 1 !== q.dni) throw new Error(`${jm}: nesedí začátek, konec a počet dnů.`);
    const r = novaRada(zIso(q.od), q.dni); let neco = false;
    for (const k of VELICINY) {
      const w = q.veliciny && q.veliciny[k]; if (!w) continue; const h = w.hodnoty, [nz, , lo, hi] = POPISY[k];
      if (!Array.isArray(h) || h.length !== q.dni) throw new Error(`${jm}: ${nz} má ${Array.isArray(h) ? h.length : 0} hodnot místo ${q.dni}. Soubor je neúplný.`);
      r[k] = pole(q.dni);
      for (let i = 0; i < q.dni; i++) { const x = h[i]; if (x === null) continue; if (!jeC(x) || x < lo || x > hi) throw new Error(`${jm}: ${nz} má ${isoZ(r.od + i)} nesmyslnou hodnotu.`); r[k][i] = x; neco = true; }
    }
    if (!neco) throw new Error(`${jm}: v souboru nejsou žádné hodnoty.`);
    const o = { typ: m.typ === 'stanice' ? 'stanice' : 'model', nazev: jm, lat: m.lat, lon: m.lon }; if (jeC(m.vyska)) o.vyska = m.vyska;
    if (o.typ === 'stanice') { o.id = String(m.id || jm).slice(0, 40); o.presuny = (Array.isArray(m.presuny) ? m.presuny : []).filter(p => Array.isArray(p) && jeIso(p[0]) && jeC(p[1]) && jeC(p[2])).map(p => p.slice(0, 3)); if (jeC(m.operativniOd)) o.operativniOd = m.operativniOd; }
    let dop = null; const z = o.typ === 'stanice' && q.doplnenoZModelu;
    if (z && z.hodnoty) {
      const vs = [].concat(...DOPLNIT.map(k => z.hodnoty[k] || [])); if (!vs.every(p => Array.isArray(p) && jeIso(p[0]) && p[0] >= '1940-01-01' && p[0] <= '2200-01-01' && jeC(p[1])) || !jeIso(z.stazeno)) throw new Error(`${jm}: doplněk z modelu je poškozený.`);
      if (vs.length) { const dd = vs.map(p => zIso(p[0])), a = dd.reduce((x, y) => Math.min(x, y)), b = dd.reduce((x, y) => Math.max(x, y)), w = novaRada(a, b - a + 1); for (const k of DOPLNIT) if ((z.hodnoty[k] || []).length) { w[k] = pole(w.n); for (const [d, x] of z.hodnoty[k]) { if (x < POPISY[k][2] || x > POPISY[k][3]) throw new Error(`${jm}: ${POPISY[k][0]} má ${d} nesmyslnou hodnotu.`); w[k][zIso(d) - a] = x; } } dop = { rada: w, kdy: zIso(z.stazeno) }; }
    }
    return { misto: o, doplnek: dop, zdroj: String(q.zdroj || ''), stazeno: jeIso(q.stazeno) ? zIso(q.stazeno) : r.od + r.n - 1, rada: r };
  });
}
const hodnota = (r, v, den) => { const i = den - r.od; return r[v] && i >= 0 && i < r.n ? r[v][i] : NaN; };

/* ---------- měsíce ----------
   Pravidla úplnosti podle WMO-No. 1203: průměr z měsíce neplatí, když chybí 11 a víc dní nebo 5 a víc dní po sobě;
   úhrn (srážky, slunce) a počty dní neplatí, když chybí jediný den. U počtů dní a slunce připouštíme 1 chybějící den. */
const SOUCTY = { R: 0, S: 1, NAPADLO: 0 };
function usek(r, v, od, n) {
  const a = r[v]; let s = 0, k = 0, chybi = 0, max = -Infinity, min = Infinity, dira = 0, dMax = 0, dnMax = -1, dnMin = -1;
  for (let d = od; d < od + n; d++) {
    const i = d - r.od, x = a && i >= 0 && i < r.n ? a[i] : NaN;
    if (x === x) { s += x; k++; dira = 0; if (x > max) { max = x; dnMax = d; } if (x < min) { min = x; dnMin = d; } }
    else { chybi++; dira++; if (dira > dMax) dMax = dira; }
  }
  return { soucet: s, k, chybi, dMax, max: k ? max : NaN, min: k ? min : NaN, dnMax, dnMin, prumer: k ? s / k : NaN };
}
const DNY = {
  letni: { v: 'TX', f: x => x >= 25 }, tropicky: { v: 'TX', f: x => x >= 30 }, tropNoc: { v: 'TN', f: x => x >= 20 },
  mrazovy: { v: 'TN', f: x => x < 0 }, ledovy: { v: 'TX', f: x => x < 0 }, arkticky: { v: 'TX', f: x => x <= -10 },
  srazkovy: { v: 'R', f: x => x >= 1 }, srazky10: { v: 'R', f: x => x >= 10 }, srazky20: { v: 'R', f: x => x >= 20 },
  snehovy: { v: 'SNIH', f: x => x >= 1 }, snezeni: { v: 'NAPADLO', f: x => x >= 1 }, vetrny: { v: 'G', f: x => x >= 61.2 }
};
/* Float32: 0,1násobky nejsou přesné (30,0 ano, 61,2 ne) – práh s rezervou */
DNY.vetrny.f = x => x >= 61.19;

/* tabulka měsíců: m.T[i] …, index = (rok − rok0) · 12 + měsíc − 1 */
function mesice(r) {
  const [r0] = rozloz(r.od), [r1] = rozloz(r.od + r.n - 1), N = (r1 - r0 + 1) * 12;
  const m = { rok0: r0, rok1: r1, N };
  for (const v of VELICINY) if (r[v]) m[v] = pole(N);
  for (const d in DNY) if (r[DNY[d].v]) m[d] = pole(N);
  for (let i = 0; i < N; i++) {
    const rok = r0 + Math.floor(i / 12), me = i % 12 + 1, od = denZ(rok, me, 1), n = dniVMesici(rok, me);
    for (const v of VELICINY) {
      if (!r[v]) continue;
      const u = usek(r, v, od, n);
      if (v in SOUCTY) { if (u.chybi <= SOUCTY[v]) m[v][i] = u.soucet * n / u.k; }
      else if (u.chybi <= 10 && u.dMax < 5) m[v][i] = u.prumer;
    }
    for (const d in DNY) {
      const { v, f } = DNY[d]; if (!r[v]) continue;
      let k = 0, chybi = 0;
      for (let x = od; x < od + n; x++) { const h = hodnota(r, v, x); if (h === h) { if (f(h)) k++; } else chybi++; }
      if (chybi <= 1) m[d][i] = k;
    }
  }
  return m;
}
const jeSoucet = k => k in SOUCTY || k in DNY;

/* hodnota za období složené z měsíců; obdobi = seznam měsíců 1–12, prosinec v zimě patří k následujícímu roku */
const OBDOBI = { rok: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jaro: [3, 4, 5], leto: [6, 7, 8], podzim: [9, 10, 11], zima: [-12, 1, 2], vegetace: [4, 5, 6, 7, 8, 9] };
for (let i = 1; i <= 12; i++) OBDOBI['m' + i] = [i];
function zaObdobi(m, klic, rok, obdobi) {
  if (!m[klic]) return NaN;
  let s = 0, n = 0; const souc = jeSoucet(klic);
  for (const me of OBDOBI[obdobi]) {
    const i = (rok - m.rok0 - (me < 0 ? 1 : 0)) * 12 + Math.abs(me) - 1, v = i >= 0 && i < m.N ? m[klic][i] : NaN;
    if (v !== v) return NaN;
    if (souc) s += v; else { const d = dniVMesici(rok - (me < 0 ? 1 : 0), Math.abs(me)); s += v * d; n += d; }
  }
  return souc ? s : s / n;
}
function radaObdobi(m, klic, obdobi) {
  const roky = [], y = [];
  for (let r = m.rok0; r <= m.rok1; r++) { roky.push(r); y.push(zaObdobi(m, klic, r, obdobi)); }
  return { roky, y };
}

/* hodnota za kus roku mezi dny p1–p2 (pořadí dne 0–365) – pro rozpracovaný měsíc a rok, aby se srovnávalo stejné s tímtéž.
   Průměr snese 5 % chybějících dní, úhrny a počty dní žádný. */
function zaOkno(r, klic, rok, p1, p2) {
  const d = DNY[klic], v = d ? d.v : klic; if (!r[v]) return NaN;
  let s = 0, n = 0, chybi = 0;
  for (let p = p1; p <= p2; p++) { if (p === 59 && !prestupny(rok)) continue; const [me, de] = zPoradi(p), x = hodnota(r, v, denZ(rok, me, de)); if (x !== x) { chybi++; continue; } n++; s += d ? (d.f(x) ? 1 : 0) : x; }
  const souc = d || klic in SOUCTY;
  if (!n || (souc ? chybi > 0 : chybi > .05 * (n + chybi))) return NaN;
  return souc ? s : s / n;
}

/* Mannův–Whitneyho test rozdílu dvou období (normální přiblížení, oprava na shody) → p */
function mannWhitney(a, b) {
  const A = platne(a), B = platne(b), n = A.length, m = B.length; if (n < 8 || m < 8) return NaN;
  const v = [...A.map(x => [x, 0]), ...B.map(x => [x, 1])].sort((x, y) => x[0] - y[0]); let R = 0, sh = 0;
  for (let i = 0; i < v.length;) { let j = i; while (j < v.length && v[j][0] === v[i][0]) j++; const t = j - i, po = (i + j + 1) / 2; for (let k = i; k < j; k++) if (!v[k][1]) R += po; sh += t * t * t - t; i = j; }
  const N = n + m, U = R - n * (n + 1) / 2, sd = Math.sqrt(n * m / 12 * (N + 1 - sh / (N * (N - 1)))); if (!sd) return 1;
  const z = (Math.abs(U - n * m / 2) - .5) / sd; return Math.min(1, 2 * (1 - fi(Math.max(0, z))));
}

/* ---------- normály ----------
   Normál = průměr měsíčních hodnot za období; platí, když je aspoň 80 % let (WMO-No. 1203). */
function normal(m, klic, obdobi, od, doo) {
  const v = []; for (let r = od; r <= doo; r++) v.push(zaObdobi(m, klic, r, obdobi));
  const p = platne(v);
  if (p.length < 0.8 * (doo - od + 1)) return { prumer: NaN, let: p.length, sd: NaN, hodnoty: p };
  return { prumer: prumer(p), let: p.length, sd: smodch(p), hodnoty: p };
}

/* denní normál: pro každý den roku hodnoty z okna ±okno dní ve všech letech období → průměr a percentily, extrémy jen z daného dne */
function denniNormal(r, v, od, doo, okno) {
  if (!r[v]) return null;
  okno = okno === undefined ? 7 : okno;
  const dny = Array.from({ length: 366 }, () => []);
  for (let d = Math.max(r.od, denZ(od, 1, 1)); d <= Math.min(r.od + r.n - 1, denZ(doo, 12, 31)); d++) {
    const x = r[v][d - r.od]; if (x !== x) continue;
    const [, me, de] = rozloz(d); dny[poradi(me, de)].push(x);
  }
  const o = { prumer: pole(366), p10: pole(366), p90: pole(366), p50: pole(366) };
  for (let i = 0; i < 366; i++) {
    const s = []; for (let k = -okno; k <= okno; k++) for (const x of dny[(i + k + 366) % 366]) s.push(x);
    if (s.length < 0.8 * (2 * okno + 1) * (doo - od + 1) * 0.99) continue;
    s.sort((a, b) => a - b);
    o.prumer[i] = prumer(s); o.p10[i] = kvantilS(s, .1); o.p50[i] = kvantilS(s, .5); o.p90[i] = kvantilS(s, .9);
  }
  return o;
}
/* denní rekordy za celou řadu: pro každý den roku max/min a rok, kdy to bylo; rok „mimo“ se vynechá */
function denniRekordy(r, v, mimo) {
  const o = { max: pole(366), min: pole(366), rokMax: new Int16Array(366), rokMin: new Int16Array(366) };
  if (!r[v]) return null;
  for (let i = 0; i < r.n; i++) {
    const x = r[v][i]; if (x !== x) continue;
    const [rok, me, de] = rozloz(r.od + i); if (rok === mimo) continue;
    const p = poradi(me, de);
    if (!(x <= o.max[p])) { o.max[p] = x; o.rokMax[p] = rok; }
    if (!(x >= o.min[p])) { o.min[p] = x; o.rokMin[p] = rok; }
  }
  return o;
}
/* hodnoty v okolí dne (±okno) ve všech letech – pro „jak neobvyklé“ */
function okoliDne(r, v, me, de, okno, od, doo) {
  const o = []; if (!r[v]) return o;
  const [r0] = rozloz(r.od), [r1] = rozloz(r.od + r.n - 1);
  for (let rok = Math.max(r0, od || r0); rok <= Math.min(r1, doo || r1); rok++) {
    const s = denZ(rok, me, Math.min(de, dniVMesici(rok, me)));
    for (let k = -okno; k <= okno; k++) { const x = hodnota(r, v, s + k); if (x === x) o.push(x); }
  }
  return o;
}

/* ---------- souvislá období ---------- */
/* nejdelší (a všechny) běhy dní splňujících podmínku; chybějící den běh ukončí */
function behy(r, v, f, od, doo) {
  const o = []; if (!r[v]) return o;
  let z = null; const a = Math.max(od === undefined ? r.od : od, r.od), b = Math.min(doo === undefined ? r.od + r.n - 1 : doo, r.od + r.n - 1);
  for (let d = a; d <= b + 1; d++) {
    const x = d <= b ? r[v][d - r.od] : NaN, je = x === x && f(x);
    if (je && z === null) z = d;
    if (!je && z !== null) { o.push({ od: z, n: d - z }); z = null; }
  }
  return o;
}
const sucho = (r, od, doo) => behy(r, 'R', x => x < 1, od, doo);
const mokro = (r, od, doo) => behy(r, 'R', x => x >= 1, od, doo);

/* horké vlny podle Kyselého a Hutha (používá i ČHMÚ): nejdelší souvislé období, kde
   (1) maximum je aspoň 30 °C nejméně ve 3 dnech, (2) průměr maxim za období je aspoň 30 °C, (3) žádné maximum neklesne pod 25 °C */
function horkeVlny(r, od, doo) {
  const o = [];
  for (const b of behy(r, 'TX', x => x >= 25, od, doo)) hledej(b.od, b.od + b.n);
  function hledej(a, k) {
    if (k - a < 3) return;
    for (let n = k - a; n >= 3; n--) for (let z = a; z + n <= k; z++) {
      let s = 0, t = 0, mx = -99; for (let d = z; d < z + n; d++) { const x = hodnota(r, 'TX', d); s += x; if (x >= 30) t++; if (x > mx) mx = x; }
      if (t >= 3 && s / n >= 30 - 1e-4) { hledej(a, z); o.push({ od: z, n, max: mx, prumer: s / n }); hledej(z + n, k); return; }
    }
  }
  return o.sort((a, b) => a.od - b.od);
}

/* ---------- vegetace a mrazy ----------
   Na jižní polokouli běží „rok“ od 1. července předchozího roku, aby léto zůstalo celé. */
function hranice(rok, jih) { return jih ? { od: denZ(rok - 1, 7, 1), pul: denZ(rok, 1, 1), do: denZ(rok, 6, 30) } : { od: denZ(rok, 1, 1), pul: denZ(rok, 7, 1), do: denZ(rok, 12, 31) }; }
/* vegetační období = index GSL (ETCCDI): od prvního úseku aspoň 6 dní s průměrem nad 5 °C do prvního úseku 6 dní pod 5 °C v druhé půlce roku */
function vegetace(r, rok, jih, prah) {
  prah = prah === undefined ? 5 : prah;
  const h = hranice(rok, jih);
  if (h.od < r.od || h.do > r.od + r.n - 1 || !r.T) return null;
  const u = usek(r, 'T', h.od, h.do - h.od + 1);
  if (u.chybi > 10 || u.dMax >= 5) return null;
  let zac = null, kon = null, b = 0, s = 0;
  for (let d = h.od; d <= h.do; d++) { const x = hodnota(r, 'T', d); if (x > prah) s += x - prah; }
  for (let d = h.od; d <= h.do && zac === null; d++) { b = hodnota(r, 'T', d) > prah ? b + 1 : 0; if (b === 6) zac = d - 5; }
  if (zac === null) return { zacatek: null, konec: null, delka: 0, suma: s };
  b = 0;
  for (let d = Math.max(h.pul, zac); d <= h.do && kon === null; d++) { b = hodnota(r, 'T', d) < prah ? b + 1 : 0; if (b === 6) kon = d - 5; }
  const konec = (kon === null ? h.do + 1 : kon) - 1;
  return { zacatek: zac, konec, delka: konec - zac + 1, suma: s, doKonceRoku: kon === null };
}
/* poslední jarní a první podzimní mráz (minimum ve 2 m pod 0 °C), bezmrazové období mezi nimi */
function mrazy(r, rok, jih) {
  const h = hranice(rok, jih);
  if (h.od < r.od || h.do > r.od + r.n - 1 || !r.TN) return null;
  const u = usek(r, 'TN', h.od, h.do - h.od + 1);
  if (u.chybi > 10 || u.dMax >= 5) return null;
  let jarni = null, podzimni = null; const stred = h.pul + 14;
  for (let d = h.od; d < stred; d++) if (hodnota(r, 'TN', d) < 0) jarni = d;
  for (let d = h.do; d >= stred; d--) if (hodnota(r, 'TN', d) < 0) podzimni = d;
  return { jarni, podzimni, delka: (podzimni === null ? h.do + 1 : podzimni) - (jarni === null ? h.od - 1 : jarni) - 1 };
}
/* nejvyšší úhrn za n dní po sobě; den = poslední den okna */
function maxUhrn(r, n, od, doo) {
  let nej = { mm: NaN, den: null }, s = 0, k = 0; if (!r.R) return nej;
  for (let d = od; d <= doo; d++) {
    const x = hodnota(r, 'R', d); if (x !== x) { s = 0; k = 0; continue; }
    s += x; k++; if (k > n) { s -= hodnota(r, 'R', d - n); k = n; }
    if (k === n && !(s <= nej.mm)) nej = { mm: s, den: d };
  }
  return nej;
}

/* ---------- SPI ----------
   Standardizovaný srážkový index (McKee 1993): úhrn za n měsíců, gama rozdělení pro každý kalendářní měsíc
   zvlášť (odhad podle Thoma), pravděpodobnost nuly zvlášť, převod na normální rozdělení; oříznuto na ±3. */
function gamaP(a, x) { // regularizovaná neúplná gama funkce P(a, x)
  if (x <= 0) return 0;
  const lg = lnGama(a);
  if (x < a + 1) { let s = 1 / a, t = s, n = a; for (let i = 0; i < 500; i++) { n++; t *= x / n; s += t; if (Math.abs(t) < Math.abs(s) * 1e-12) break; } return s * Math.exp(-x + a * Math.log(x) - lg); }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const q = d * c; h *= q; if (Math.abs(q - 1) < 1e-12) break; }
  return 1 - Math.exp(-x + a * Math.log(x) - lg) * h;
}
function lnGama(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
  let y = x, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log(2.5066282746310005 * s / x);
}
function spi(m, mesicu, od, doo) {
  if (!m.R) return null;
  const S = pole(m.N);
  for (let i = mesicu - 1; i < m.N; i++) { let s = 0; for (let k = 0; k < mesicu; k++) s += m.R[i - k]; S[i] = s; }
  const o = pole(m.N);
  for (let me = 0; me < 12; me++) {
    const v = []; for (let r = od; r <= doo; r++) { const i = (r - m.rok0) * 12 + me; if (i >= 0 && i < m.N && S[i] === S[i]) v.push(S[i]); }
    if (v.length < 0.8 * (doo - od + 1) || v.length < 20) continue;
    const kl = v.filter(x => x > 0), q = 1 - kl.length / v.length; if (kl.length < 10) continue;
    const pr = prumer(kl), A = Math.log(pr) - prumer(kl.map(Math.log)); if (!(A > 0)) continue;
    const al = (1 + Math.sqrt(1 + 4 * A / 3)) / (4 * A), be = pr / al;
    for (let i = me; i < m.N; i += 12) if (S[i] === S[i]) o[i] = Math.max(-3, Math.min(3, fiInv(q + (1 - q) * gamaP(al, S[i] / be))));
  }
  return o;
}
function spiSlovy(x) {
  if (x !== x) return '';
  return x >= 2 ? 'mimořádně vlhko' : x >= 1.5 ? 'velmi vlhko' : x >= 1 ? 'mírně vlhko' : x > -1 ? 'normální' : x > -1.5 ? 'mírné sucho' : x > -2 ? 'silné sucho' : 'mimořádné sucho';
}

/* ---------- podnebí ---------- */
/* Köppenova–Geigerova třída z měsíčních normálů (Peel a kol. 2007, hranice C/D = 0 °C) */
function koppen(T, R, jih) {
  if (T.some(x => x !== x) || R.some(x => x !== x)) return null;
  const leto = jih ? [9, 10, 11, 0, 1, 2] : [3, 4, 5, 6, 7, 8], zima = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter(i => !leto.includes(i));
  const rocni = prumer(T), P = R.reduce((a, b) => a + b, 0), tM = Math.max(...T), tm = Math.min(...T);
  const pl = leto.reduce((s, i) => s + R[i], 0), pz = P - pl, nad10 = T.filter(x => x >= 10).length;
  const prah = pz >= .7 * P ? 2 * rocni : pl >= .7 * P ? 2 * rocni + 28 : 2 * rocni + 14;
  if (tM < 10) return tM >= 0 ? 'ET' : 'EF';
  if (P < 10 * prah) return 'B' + (P < 5 * prah ? 'W' : 'S') + (rocni >= 18 ? 'h' : 'k');
  if (tm >= 18) { const su = Math.min(...R); return su >= 60 ? 'Af' : su >= 100 - P / 25 ? 'Am' : 'Aw'; }
  const ls = Math.min(...leto.map(i => R[i])), lv = Math.max(...leto.map(i => R[i])), zs = Math.min(...zima.map(i => R[i])), zv = Math.max(...zima.map(i => R[i]));
  const s = ls < 40 && ls < zv / 3, w = zs < lv / 10;
  const d2 = s && w ? (pl > pz ? 'w' : 's') : s ? 's' : w ? 'w' : 'f';
  const d3 = tM >= 22 ? 'a' : nad10 >= 4 ? 'b' : tm < -38 ? 'd' : 'c';
  return (tm > 0 ? 'C' : 'D') + d2 + d3;
}
const KOPPEN = {
  Af: 'tropický deštný prales', Am: 'tropické monzunové', Aw: 'tropická savana', BWh: 'horká poušť', BWk: 'studená poušť', BSh: 'horká step', BSk: 'studená step',
  Csa: 'středomořské s horkým létem', Csb: 'středomořské s teplým létem', Csc: 'středomořské s chladným létem', Cwa: 'vlhké subtropické se suchou zimou', Cwb: 'subtropické horské se suchou zimou', Cwc: 'chladné horské se suchou zimou',
  Cfa: 'vlhké subtropické', Cfb: 'oceánské s teplým létem', Cfc: 'oceánské s chladným létem',
  Dsa: 'vlhké kontinentální se suchým horkým létem', Dsb: 'vlhké kontinentální se suchým teplým létem', Dsc: 'subarktické se suchým létem', Dsd: 'subarktické s krutou zimou a suchým létem',
  Dwa: 'vlhké kontinentální s horkým létem a suchou zimou', Dwb: 'vlhké kontinentální s teplým létem a suchou zimou', Dwc: 'subarktické se suchou zimou', Dwd: 'subarktické s krutou suchou zimou',
  Dfa: 'vlhké kontinentální s horkým létem', Dfb: 'vlhké kontinentální s teplým létem', Dfc: 'subarktické', Dfd: 'subarktické s krutou zimou', ET: 'tundra', EF: 'trvalý mráz'
};
/* Gorczyńského index kontinentality: A = rozdíl nejteplejšího a nejchladnějšího MĚSÍČNÍHO průměru; pod 20° šířky nedává smysl */
function kontinentalita(T, sirka) { if (Math.abs(sirka) < 20) return NaN; return 1.7 * (Math.max(...T) - Math.min(...T)) / Math.sin(Math.abs(sirka) * Math.PI / 180) - 20.4; }
const deMartonne = (rocniT, rocniR) => rocniT > -10 ? rocniR / (rocniT + 10) : NaN;

/* vzdálenost v km */
function vzdalenost(a, b) { const k = Math.PI / 180, s = Math.sin((b.lat - a.lat) * k / 2), t = Math.sin((b.lon - a.lon) * k / 2); return 12742 * Math.asin(Math.sqrt(s * s + Math.cos(a.lat * k) * Math.cos(b.lat * k) * t * t)); }

/* ---------- souhrn roku ---------- */
function rokSouhrn(r, m, rok, jih) {
  const od = denZ(rok, 1, 1), doo = denZ(rok, 12, 31), o = { rok };
  for (const k of [...VELICINY, ...Object.keys(DNY)]) if (m[k]) o[k] = zaObdobi(m, k, rok, 'rok');
  const n = doo - od + 1, tx = usek(r, 'TX', od, n), tn = usek(r, 'TN', od, n), g = usek(r, 'G', od, n), sn = usek(r, 'SNIH', od, n), rr = usek(r, 'R', od, n);
  Object.assign(o, { max: tx.max, denMax: tx.dnMax, min: tn.min, denMin: tn.dnMin, naraz: g.max, denNaraz: g.dnMax, snihMax: sn.max, denSnih: sn.dnMax, r1: rr.max, denR1: rr.dnMax });
  return o;
}

koren.POCASI_STAT = { VELICINY, DNY, OBDOBI, KOPPEN, denZ, rozloz, isoZ, zIso, prestupny, dniVMesici, poradi, zPoradi, platne, prumer, smodch, kvantil, serad, kvantilS, percentil, poradiShora,
  fi, fiInv, gamaP, trend, klouzavy, novaRada, pole, zeStanice, zOpenMeteo, orizni, spoj, uplnost, seznamDer, dnySDirou, chybejici, DOPLNIT, diryKDoplneni, usekyModelu, doplnek, sDoplnkem, doJson, baleni, zJson, hodnota, usek, mesice, jeSoucet, zaObdobi, radaObdobi, zaOkno, mannWhitney, normal, denniNormal, denniRekordy, okoliDne,
  behy, sucho, mokro, horkeVlny, vegetace, mrazy, maxUhrn, spi, spiSlovy, koppen, kontinentalita, deMartonne, vzdalenost, rokSouhrn };
if (typeof module !== 'undefined') module.exports = koren.POCASI_STAT;
})(typeof window !== 'undefined' ? window : globalThis);
