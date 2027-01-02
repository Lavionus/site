/* historicalWeather/ui.js – ovládání a pohledy statistiky počasí (výpočty v jadro.js, grafy v grafy.js) */
(() => {
'use strict';
const P = window.POCASI_STAT, G = window.GRAFY, CHMU = window.STANICE_CHMU;
const $ = id => document.getElementById(id);
const KLIC = 'webapp_statistika_pocasi';
if (window.self === window.top) document.body.classList.add('samostatne');

const MES = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const MES2 = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const MESZ = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];

/* veličiny: n název, j jednotka, d desetin, hi/lo = přídavné jméno k pořadí, souc = srovnávat v procentech */
const V = {
  T: { n: 'Průměrná teplota', j: '°C', d: 1, hi: 'nejteplejší', lo: 'nejchladnější', teplo: 1 },
  TX: { n: 'Denní maxima (průměr)', j: '°C', d: 1, hi: 'nejvyšší', lo: 'nejnižší', teplo: 1 },
  TN: { n: 'Denní minima (průměr)', j: '°C', d: 1, hi: 'nejvyšší', lo: 'nejnižší', teplo: 1 },
  R: { n: 'Srážky', j: 'mm', d: 0, hi: 'nejdeštivější', lo: 'nejsušší', proc: 1 },
  S: { n: 'Sluneční svit', j: 'h', d: 0, hi: 'nejslunečnější', lo: 'nejméně slunečný', proc: 1 },
  letni: { n: 'Letní dny', p: 'maximum aspoň 25 °C', dny: 1 }, tropicky: { n: 'Tropické dny', p: 'maximum aspoň 30 °C', dny: 1 },
  tropNoc: { n: 'Tropické noci', p: 'minimum aspoň 20 °C', dny: 1 }, mrazovy: { n: 'Mrazové dny', p: 'minimum pod 0 °C', dny: 1 },
  ledovy: { n: 'Ledové dny', p: 'maximum pod 0 °C', dny: 1 }, srazkovy: { n: 'Dny se srážkami', p: 'aspoň 1 mm', dny: 1 },
  srazky10: { n: 'Dny s vydatným deštěm', p: 'aspoň 10 mm', dny: 1 }, snehovy: { n: 'Dny se sněhem na zemi', p: 'aspoň 1 cm v 7 h', dny: 1 },
  snezeni: { n: 'Dny se sněžením', p: 'aspoň 1 cm nového sněhu podle modelu', dny: 1 }, vetrny: { n: 'Dny se silným větrem', p: 'náraz aspoň 61 km/h', dny: 1 },
  H: { n: 'Vlhkost vzduchu', j: '%', d: 0, hi: 'nejvlhčí', lo: 'nejsušší' }, OBL: { n: 'Oblačnost', j: '%', d: 0, hi: 'nejzataženější', lo: 'nejjasnější' },
  F: { n: 'Rychlost větru', j: 'km/h', d: 1, hi: 'největrnější', lo: 'nejklidnější' }, G: { n: 'Nárazy větru (denní maxima)', j: 'km/h', d: 0, hi: 'největrnější', lo: 'nejklidnější' }
};
for (const k in V) if (V[k].dny) Object.assign(V[k], { j: 'dní', d: 0, hi: 'nejvyšší počet', lo: 'nejnižší počet' });
const OBD = { rok: 'celý rok', zima: 'zima (XII–II)', jaro: 'jaro (III–V)', leto: 'léto (VI–VIII)', podzim: 'podzim (IX–XI)', vegetace: 'duben–září' };
MES.forEach((m, i) => { OBD['m' + (i + 1)] = m; });

/* ---------- stav ---------- */
const stav = Object.assign({ misto: null, pohled: 'prehled', normal: [1991, 2020], rok: null, mesic: null, den: null, trend: { v: 'T', o: 'rok', od: 1961 }, a: [1961, 1990], b: null, mrizka: 'T', rekOd: 0, mista: [] },
  (() => { try { return JSON.parse(localStorage.getItem(KLIC)) || {}; } catch (e) { return {}; } })());
const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(stav)); } catch (e) {} };
let R = null, M = null, M0 = null, SPI = {}, posledni = 0, pam = {};   // řada, měsíce, popis místa, SPI, poslední den, mezipaměť výpočtů
const mem = (k, f) => (k in pam ? pam[k] : (pam[k] = f()));

/* ---------- formátování ---------- */
const ma = v => typeof v === 'number' && v === v && isFinite(v);
const f = (v, d) => (ma(v) ? G.cislo(Math.round(v * 10 ** d) / 10 ** d + 0, d) : '–');
const fz = (v, d) => { if (!ma(v)) return '–'; const x = Math.round(v * 10 ** d) / 10 ** d; return x === 0 ? G.cislo(0, d) : (x > 0 ? '+' : '') + G.cislo(x, d); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mn = (n, a, b, c) => `${G.cislo(n, 0)} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
const dnuT = n => mn(n, 'den', 'dny', 'dní');
/* česky 1. 9. 1976, v jiném jazyce webu podle jeho zvyklostí */
const cizi = (r, m, d, v) => window.I18N && I18N.jazyk !== 'cs' ? I18N.datum(new Date(Date.UTC(r, m - 1, d)), Object.assign({ timeZone: 'UTC', day: 'numeric', month: 'short' }, v)) : '';
const datum = d => { const [r, m, x] = P.rozloz(d); return cizi(r, m, x, { year: 'numeric' }) || `${x}. ${m}. ${r}`; };
const datumD = d => { const [r, m, x] = P.rozloz(d); return cizi(r, m, x, { year: 'numeric', month: 'long' }) || `${x}. ${MES2[m - 1]} ${r}`; };
const denMes = p => { const [m, d] = P.zPoradi(Math.round(p)); return cizi(2000, m, d) || `${d}. ${m}.`; };
const jednotka = k => V[k].j, hod = (k, v, d) => `${f(v, d === undefined ? V[k].d : d)} ${jednotka(k)}`;
const N = () => stav.normal, nT = () => `${N()[0]}–${N()[1]}`;
const jih = () => M0.lat < 0;
const dl = (n, h, ...p) => `<div class="dlazdice"><div class="n">${n}</div><div class="h">${h}</div>${p.filter(Boolean).map(x => `<div class="p">${x}</div>`).join('')}</div>`;
const panel = (nadpis, pod, telo) => `<section class="panel"><h3>${nadpis}</h3>${pod ? `<p class="pod">${pod}</p>` : ''}${telo}</section>`;
const tab = (hlav, radky, trida) => `<div class="tab-obal"><table class="tab ${trida || ''}"><thead><tr>${hlav.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${radky.join('')}</tbody></table></div>`;
const tr = (b, t) => `<tr${t ? ` class="${t}"` : ''}>${b.map(x => `<td>${x}</td>`).join('')}</tr>`;
const odkazDen = d => `<button class="odkaz" data-den="${d}">${datum(d)}</button>`;

/* pořadí slovy: bere se bližší konec žebříčku */
function poradiSlovy(hodnoty, x, k) {
  const v = P.platne(hodnoty); if (!ma(x) || v.length < 10) return '';
  const a = P.poradiShora(v, x), b = P.poradiShora(v.map(y => -y), -x), hore = a <= b, p = hore ? a : b;
  if (V[k].dny && x === 0) return '';
  return `${p === 1 ? '' : p + '. '}${hore ? V[k].hi : V[k].lo} z ${v.length} let`;
}
const procSlovy = p => p >= 98 ? 'mimořádně vysoká hodnota' : p >= 90 ? 'neobvykle vysoká hodnota' : p > 75 ? 'vyšší než obvykle' : p >= 25 ? 'obvyklá hodnota' : p > 10 ? 'nižší než obvykle' : p > 2 ? 'neobvykle nízká hodnota' : 'mimořádně nízká hodnota';

/* ---------- úložiště modelových řad (IndexedDB) ---------- */
function db() { return new Promise((ok, zle) => { const o = indexedDB.open('webapp_statistika_pocasi', 1); o.onupgradeneeded = () => o.result.createObjectStore('rady'); o.onsuccess = () => ok(o.result); o.onerror = () => zle(o.error); }); }
async function dbCti(k) { try { const d = await db(); return await new Promise(ok => { const q = d.transaction('rady').objectStore('rady').get(k); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch (e) { return null; } }
/* vrací, jestli se zápis opravdu povedl */
async function dbPis(k, v) { try { const d = await db(); return await new Promise(ok => { const t = d.transaction('rady', 'readwrite'), s = t.objectStore('rady'); if (v === null) s.delete(k); else s.put(v, k); t.oncomplete = () => ok(true); t.onerror = t.onabort = () => ok(false); }); } catch (e) { return false; } }
async function dbVse() { try { const d = await db(); return await new Promise(ok => { const o = [], q = d.transaction('rady').objectStore('rady').openCursor(); q.onsuccess = () => { const c = q.result; if (c) { o.push([c.key, c.value]); c.continue(); } else ok(o); }; q.onerror = () => ok(o); }); } catch (e) { return []; } }

/* ---------- načítání ---------- */
async function rozbal(buf) {
  let b = new Uint8Array(buf);
  if (b[0] === 0x1f && b[1] === 0x8b) {
    if (!window.DecompressionStream) throw new Error('Prohlížeč je příliš starý a neumí data rozbalit. Aktualizujte ho prosím.');
    b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  return b;
}
async function nactiStanici(id) {
  const s = CHMU.stanice.find(x => x.id === id); if (!s) throw new Error('Stanice v seznamu není.');
  const o = await fetch(`historicalWeather/stanice/${id}.bin?d=${CHMU.stazeno}`); if (!o.ok) throw new Error(`Soubor stanice se nenačetl (${o.status}).`);
  return P.zeStanice(await rozbal(await o.arrayBuffer()), s);
}
const PROM = 'temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,sunshine_duration,cloud_cover_mean,relative_humidity_2m_mean,wind_speed_10m_mean,wind_gusts_10m_max';
async function openMeteo(dotaz) {
  let o; try { o = await fetch('https://archive-api.open-meteo.com/v1/archive?' + dotaz); } catch (e) { throw new Error('Server Open-Meteo není dostupný. Zkontrolujte připojení k internetu.'); }
  const j = await o.json().catch(() => ({}));
  if (o.status === 429) throw Object.assign(new Error(/daily/i.test(j.reason) ? 'Open-Meteo dnes už víc dat zdarma nevydá. Zkuste to zítra.' : /hourly/i.test(j.reason) ? 'Open-Meteo v téhle hodině už víc dat zdarma nevydá. Zkuste to za hodinu.' : 'Open-Meteo pustí jen pár dlouhých řad za sebou. Zkuste to za minutu.'), { minuta: !/daily|hourly/i.test(j.reason) });
  if (!o.ok || j.error) throw new Error(`Open-Meteo odpovědělo chybou: ${j.reason || o.status}`);
  return j;
}
const dnes = () => { const d = new Date(); return P.denZ(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const dotazModel = (m, a, b, prom) => openMeteo(`latitude=${m.lat}&longitude=${m.lon}&start_date=${P.isoZ(a)}&end_date=${P.isoZ(b)}&daily=${prom || PROM}&timezone=auto&models=era5`);
const popisModelu = m => ({ typ: 'model', nazev: m.nazev, lat: m.lat, lon: m.lon, vyska: m.vyska });
async function nactiModel(m, od) {
  const k = klicMista(m), u = await dbCti(k), dotaz = (a, b) => dotazModel(m, a, b);
  let r = u ? u.rada : null;
  if (r && od && r.od > od) { const j = await dotaz(od, r.od - 1); r = P.spoj(P.zOpenMeteo(j), r); m.vyska = j.elevation; await dbPis(k, { rada: r, vyska: j.elevation, kdy: dnes(), misto: popisModelu(m) }); }
  if (!r) { const j = await dotaz(od || P.denZ(1961, 1, 1), dnes()); r = P.zOpenMeteo(j); m.vyska = j.elevation; await dbPis(k, { rada: r, vyska: j.elevation, kdy: dnes(), misto: popisModelu(m) }); }
  else {
    m.vyska = u.vyska;
    /* poslední týdny se ještě opravují (ERA5T → ERA5), proto se stáhnou s přesahem */
    if (r.od + r.n - 1 < dnes() - 7 && u.kdy !== dnes()) try { const j = await dotaz(r.od + r.n - 95, dnes()); r = P.spoj(r, P.zOpenMeteo(j)); await dbPis(k, { rada: r, vyska: u.vyska, kdy: dnes(), misto: popisModelu(m) }); } catch (e) { /* stačí uložená řada */ }
  }
  return r;
}
/* řada stanice načtená z uloženého JSON – žije jen v prohlížeči, data na webu nemění */
async function nactiSoubor(m) { const u = await dbCti(klicMista(m)); if (!u) throw new Error('Data ze souboru už v prohlížeči nejsou. Načtěte soubor JSON znovu.'); return u.rada; }
let Rz = null;                          // řada bez doplnění z modelu, jen změřené hodnoty
let nacitani = 0;
async function otevri(misto, od) {
  const c = ++nacitani;
  $('stav').hidden = false; $('stav').textContent = misto.typ === 'stanice' ? 'Načítám měření stanice…' : 'Stahuju denní řadu z modelu ERA5, může to trvat několik sekund…';
  $('pohled').style.opacity = R ? .4 : 1;
  try {
    let r = misto.typ === 'stanice' ? await nactiStanici(misto.id) : misto.typ === 'soubor' ? await nactiSoubor(misto) : await nactiModel(misto, od);
    if (c !== nacitani) return;
    /* ERA5 má slunečního svitu o víc než polovinu víc, než stanice naměří – radši neukazovat */
    if (misto.typ !== 'stanice' && misto.typ !== 'soubor') r.S = null;
    const zaklad = r, dp = misto.typ === 'stanice' || misto.typ === 'soubor' ? await dbCti('doplnek:' + klicMista(misto)) : null;
    if (c !== nacitani) return;
    if (dp && !(stav.bezDoplnku || []).includes(klicMista(misto))) r = P.sDoplnkem(r, dp.rada);
    Rz = zaklad; R = r; M = P.mesice(r); SPI = {}; pam = {}; posledni = r.od + r.n - 1; stav.misto = misto;
    M0 = misto.typ === 'stanice' ? Object.assign({}, CHMU.stanice.find(s => s.id === misto.id), { stanice: true }) : Object.assign({ presuny: [] }, misto, misto.typ === 'soubor' ? { stanice: true, soubor: true } : {});
    stav.mista = [misto, ...stav.mista.filter(x => klicMista(x) !== klicMista(misto))].slice(0, 12);
    const [pr, pm] = P.rozloz(posledni);
    stav.rok = Math.min(Math.max(stav.rok || pr, P.rozloz(r.od)[0]), pr); stav.mesic = stav.mesic || pm;
    if (!stav.den || stav.den > posledni || stav.den < r.od) stav.den = posledni;
    uloz(); $('stav').hidden = true; $('pohled').style.opacity = 1; kresli();
  } catch (e) {
    if (c !== nacitani) return;
    $('pohled').style.opacity = 1;
    $('stav').innerHTML = `${esc(e.message)}<br><br><button class="tl" id="znovu">⟳ Zkusit znovu</button> <button class="tl" id="zeSouboru">📂 Načíst z JSON</button>`;
    $('zeSouboru').onclick = () => D.vyber();
    $('znovu').onclick = () => otevri(misto, od);
  }
}
const klicMista = m => m.typ === 'stanice' ? m.id : m.typ === 'soubor' ? `soubor:${m.id}` : `${(+m.lat).toFixed(2)},${(+m.lon).toFixed(2)}`;
const nazevMista = m => m.typ === 'stanice' ? (CHMU.stanice.find(s => s.id === m.id) || { nazev: m.id }).nazev : m.nazev;

/* obec → nejbližší stanice (do 30 km a 150 výškových metrů), jinak model přímo pro místo */
function proObec(o) {
  const s = CHMU.stanice.map(x => ({ x, km: P.vzdalenost(o, x), dv: ma(o.vyska) ? x.vyska - o.vyska : 0 })).filter(q => q.km <= 30 && Math.abs(q.dv) <= 150).sort((a, b) => a.km + Math.abs(a.dv) / 15 - b.km - Math.abs(b.dv) / 15)[0];
  return s ? { typ: 'stanice', id: s.x.id, obec: o } : Object.assign({ typ: 'model' }, o);
}

/* kolik dnů které veličiny není změřeno, ale doplněno z modelu */
const doplneno = () => mem('dopl', () => Object.keys(R.dopl || {}).map(k => [k, R.dopl[k].reduce((a, b) => a + b, 0)]));
const jeDoplneny = (k, d) => !!(R.dopl && R.dopl[k] && R.dopl[k][d - R.od]);
/* rekordy se počítají jen ze změřených hodnot: po dobu výpočtu se řada vymění za původní */
let zmereno = null;
function jenMereni(fn) { if (R === Rz) return fn(); const z = [R, M, pam, posledni]; if (!zmereno || zmereno.r !== Rz) zmereno = { r: Rz, m: P.mesice(Rz), pam: {} }; R = Rz; M = zmereno.m; pam = zmereno.pam; posledni = Rz.od + Rz.n - 1; try { return fn(); } finally { [R, M, pam, posledni] = z; } }

/* ---------- hlavička ---------- */
function hlava() {
  const od = datum(R.od), m = stav.misto, h = [];
  if (M0.stanice) {
    h.push(`<h2>${esc(M0.nazev)}</h2><div class="meta">Měření stanice ČHMÚ · ${f(M0.vyska, 0)} m n. m. · denní data ${od} – ${datum(posledni)}</div>`);
    if (M0.soubor) h.push(`<div class="meta"><span>Načteno ze souboru JSON, stav dat k ${datum(M0.stazeno)}.</span>${CHMU.stanice.some(s => s.id === m.id) ? ` <button class="odkaz" data-stanice="${esc(m.id)}">Otevřít data z webu</button>` : ''}</div>`);
    const dv_ = doplneno(); if (dv_.length) h.push(`<div class="meta">⚠️ <span>Statistiky obsahují i odhady z modelu ERA5, ne jen měření:</span> ${dv_.map(([k, c]) => `<span>${V[k].n}</span> (<span>${dnuT(c)}</span>)`).join(', ')}. <button class="odkaz" id="oDoplneni">Podrobnosti a vypnutí</button></div>`);
    if (m.obec) { const o = m.obec, km = P.vzdalenost(o, M0), dv = ma(o.vyska) ? M0.vyska - o.vyska : 0; h.push(`<div class="meta"><span>${esc(o.nazev)}: nejbližší vhodná stanice je ${f(km, 0)} km daleko${Math.abs(dv) < 10 ? '.' : dv > 0 ? ` a o ${f(dv, 0)} m výš.` : ` a o ${f(-dv, 0)} m níž.`}</span> <button class="odkaz" id="naModel">Použít model přímo pro obec</button></div>`); }
  } else {
    h.push(`<h2>${esc(M0.nazev)}</h2><div class="meta"><span>Model ERA5, není to měření</span> · ${ma(m.vyska) ? `<span>${f(m.vyska, 0)} m n. m.</span> · ` : ''}<span>denní data ${od} – ${datum(posledni)}</span>${R.od > P.denZ(1941, 1, 1) ? ' · <button class="odkaz" id="doplnit">doplnit roky 1940–1960</button>' : ''}</div>`);
    const s = M0.lat > 48.5 && M0.lat < 51.1 && M0.lon > 12 && M0.lon < 18.9 && CHMU.stanice.map(x => ({ x, km: P.vzdalenost(M0, x) })).sort((a, b) => a.km - b.km)[0];
    if (stav.pohled === 'prehled') h.push('<p class="upoz" style="margin:8px 0 0">Model popisuje průměr čtverce o straně asi 25 km. Teplotní trend vystihuje dobře, ale mívá méně horkých dnů než měření a srážky se můžou lišit o třetinu. V údolích a na horách berte čísla s rezervou.</p>');
    if (s) h.push(`<div class="meta">Nejbližší skutečné měření: <button class="odkaz" data-stanice="${s.x.id}">${esc(s.x.nazev)}</button> (${f(s.km, 0)} km)</div>`);
  }
  $('hlava').innerHTML = h.join('');
  const od_ = $('oDoplneni'); if (od_) od_.onclick = () => jdi('data');
  const a = $('naModel'); if (a) a.onclick = () => otevri(Object.assign({ typ: 'model' }, m.obec));
  const b = $('doplnit'); if (b) b.onclick = () => otevri(m, P.denZ(1940, 1, 1));
  $('tlNormal').textContent = nT() + ' ▾';
}

/* ---------- společné výpočty ---------- */
const nor = (k, o, od, doo) => mem(`n|${k}|${o}|${od || N()[0]}|${doo || N()[1]}`, () => P.normal(M, k, o, od || N()[0], doo || N()[1]));
const radaO = (k, o) => mem(`r|${k}|${o}`, () => P.radaObdobi(M, k, o));
const denN = k => mem(`d|${k}|${nT()}`, () => P.denniNormal(R, k, N()[0], N()[1], 7));
const veget = r => mem(`v|${r}`, () => P.vegetace(R, r, jih()));
const mraz = r => mem(`m|${r}`, () => P.mrazy(R, r, jih()));
const plnyRok = () => { const [r, m, d] = P.rozloz(posledni); return m === 12 && d === 31 ? r : r - 1; };
const prvniRok = () => { const [r, m, d] = P.rozloz(R.od); return m === 1 && d === 1 ? r : r + 1; };
const roky = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
function prumLet(fn, a, b) { const v = P.platne(roky(a, b).map(fn)); return v.length >= .8 * (b - a + 1) ? P.prumer(v) : NaN; }
/* pořadí dne v roce → číslo ve dnech od začátku sledovaného roku (na jihu od července) */
const normalChybi = () => !ma(nor('T', 'rok').prumer);

/* srovnání hodnoty období s normálem; když období ještě neskončilo, srovnává se stejný kus roku */
function srovnani(k, rok, obdobi, p1, p2) {
  const cele = P.zaObdobi(M, k, rok, obdobi);
  if (ma(cele)) return { x: cele, n: nor(k, obdobi).prumer, vse: radaO(k, obdobi).y, cast: false };
  const v = P.DNY[k] ? P.DNY[k].v : k; if (!R[v]) return null;
  const konec = P.denZ(rok, ...P.zPoradi(p2)); let po = Math.min(konec, posledni);
  while (po > posledni - 20 && !ma(P.hodnota(R, v, po))) po--;
  const [pr, pm, pd] = P.rozloz(po); if (pr !== rok || P.poradi(pm, pd) < p1 || po === konec || po < posledni - 19) return null;
  const q = P.poradi(pm, pd), x = P.zaOkno(R, k, rok, p1, q); if (!ma(x)) return null;
  const vse = mem(`o|${k}|${p1}|${q}`, () => roky(M.rok0, M.rok1).map(r => P.zaOkno(R, k, r, p1, q)));
  const no = P.platne(vse.slice(Math.max(0, N()[0] - M.rok0), N()[1] - M.rok0 + 1));
  return { x, n: no.length >= .8 * (N()[1] - N()[0] + 1) ? P.prumer(no) : NaN, vse, cast: true, po };
}
function dlSrovnani(k, s, des) {
  if (!s || !ma(s.x)) return '';
  const v = V[k], d = des === undefined ? v.d : des, roz = s.x - s.n;
  const od = !ma(s.n) ? '' : v.proc ? (s.n > 0 ? `<b>${f(100 * s.x / s.n, 0)} %</b> normálu (${f(s.n, d)} ${v.j})` : '') : `<b>${fz(roz, v.dny && s.n >= 10 ? 0 : 1)}</b> proti normálu ${f(s.n, v.dny && s.n >= 10 ? 0 : 1)} ${v.j}`;
  return dl(v.n + (v.p ? ` (${v.p})` : ''), v.dny ? dnuT(Math.round(s.x)) : `${f(s.x, d)} ${v.j}`, od, poradiSlovy(s.vse, s.x, k));
}

/* ---------- PŘEHLED ---------- */
function prehled() {
  const o = [], z = [], do_ = plnyRok(), od = Math.max(prvniRok(), M.rok0), posl10 = [do_ - 9, do_];
  const t61 = nor('T', 'rok', 1961, 1990).prumer, t10 = nor('T', 'rok', ...posl10).prumer;
  if (ma(t61) && ma(t10)) z.push(['🌡️', `Posledních deset let (${posl10.join('–')}) bylo v průměru o ${f(Math.abs(t10 - t61), 1)} °C ${t10 > t61 ? 'tepleji' : 'chladněji'} než v letech 1961–1990: ${f(t10, 1)} °C proti ${f(t61, 1)} °C.`]);
  const rt = radaO('T', 'rok'), i61 = Math.max(0, 1961 - M.rok0), tt = P.trend(rt.roky.slice(i61), rt.y.slice(i61));
  if (tt) z.push(['📈', tt.p < .05 ? `Od roku ${tt.od} se ${tt.sen > 0 ? 'otepluje' : 'ochlazuje'} o ${f(Math.abs(tt.sen) * 10, 2)} °C za deset let (95% interval ${f(tt.dolni * 10, 2)} až ${f(tt.horni * 10, 2)} °C). Trend je průkazný.` : `Od roku ${tt.od} není v roční teplotě průkazný trend.`]);
  const l61 = nor('letni', 'rok', 1961, 1990).prumer, l10 = nor('letni', 'rok', ...posl10).prumer, h61 = nor('tropicky', 'rok', 1961, 1990).prumer, h10 = nor('tropicky', 'rok', ...posl10).prumer, m61 = nor('mrazovy', 'rok', 1961, 1990).prumer, m10 = nor('mrazovy', 'rok', ...posl10).prumer;
  if (ma(l61) && ma(l10)) z.push(['☀️', `Letních dnů bývalo v letech 1961–1990 průměrně ${f(l61, 0)} za rok, teď jich je ${f(l10, 0)}. Tropických ${f(h61, 0)}, teď ${f(h10, 0)}.`]);
  if (ma(m61) && ma(m10)) z.push(['❄️', `Mrazových dnů bývalo ${f(m61, 0)} za rok, teď jich je ${f(m10, 0)}.`]);
  const rr = radaO('R', 'rok'), tr_ = P.trend(rr.roky.slice(i61), rr.y.slice(i61));
  if (tr_) z.push(['🌧️', tr_.p < .05 ? `Ročních srážek od roku ${tr_.od} průkazně ${tr_.sen > 0 ? 'přibývá' : 'ubývá'}, o ${f(Math.abs(tr_.sen) * 10, 0)} mm za deset let.` : `Roční srážky od roku ${tr_.od} kolísají, průkazně se ale nemění.`]);
  const pi = rt.y[rt.y.length - 1] === rt.y[rt.y.length - 1] ? M.rok1 : do_, px = P.zaObdobi(M, 'T', pi, 'rok'); if (ma(px) && P.platne(rt.y).length >= 10) { const po = poradiSlovy(rt.y, px, 'T'); z.push(['📅', `Rok ${pi} měl průměr ${f(px, 1)} °C: ${po}.`]); }
  o.push(panel('Co data říkají', '', `<ul class="zjisteni">${z.map(x => `<li data-z="${x[0]}">${x[1]}</li>`).join('') || '<li data-z="ℹ️">Řada je na souhrnné závěry příliš krátká.</li>'}</ul>`));
  o.push(panel('Roční teplota proti normálu', `Každý sloupec je jeden rok: o kolik °C byl teplejší (červeně) nebo chladnější (modře) než průměr ${nT()}. Kliknutím otevřete rok.`, '<div id="g1"></div>'));
  o.push(`<div class="dva">${panel('Teplota během roku', `Průměr ${nT()}: sloupec sahá od průměrného denního minima k maximu.`, '<div id="g2"></div>')}${panel('Srážky během roku', `Průměrný měsíční úhrn ${nT()}.`, '<div id="g3"></div>')}</div>`);
  /* podnebí */
  const T = [], Rm = []; for (let i = 1; i <= 12; i++) { T.push(nor('T', 'm' + i).prumer); Rm.push(nor('R', 'm' + i).prumer); }
  const kp = P.koppen(T, Rm, jih()), dt = nor('T', 'rok').prumer, dr = nor('R', 'rok').prumer, dm = P.deMartonne(dt, dr), ko = P.kontinentalita(T, M0.lat);
  const gsl = prumLet(r => { const v = veget(r); return v ? v.delka : NaN; }, ...N()), bm = prumLet(r => { const v = mraz(r); return v ? v.delka : NaN; }, ...N()), gdd = prumLet(r => { const v = veget(r); return v ? v.suma : NaN; }, ...N());
  const kl = [
    dl('Průměrná roční teplota', `${f(dt, 1)} °C`), dl('Roční srážky', `${f(dr, 0)} mm`), R.S ? dl('Sluneční svit za rok', `${f(nor('S', 'rok').prumer, 0)} h`) : '',
    kp ? dl('Podnebí podle Köppena', kp, P.KOPPEN[kp]) : '',
    ma(dm) ? dl('Sucho podle de Martonna', f(dm, 0), dm < 10 ? 'suché' : dm < 20 ? 'polosuché' : dm < 24 ? 'středomořské' : dm < 28 ? 'polovlhké' : dm < 35 ? 'vlhké' : dm < 55 ? 'velmi vlhké' : 'mimořádně vlhké', 'srážky ÷ (teplota + 10)') : '',
    ma(ko) ? dl('Kontinentalita (Gorczyński)', `${f(ko, 0)} %`, 'rozdíl nejteplejšího a nejchladnějšího měsíce', '0 = oceán, 100 = nitro Sibiře') : '',
    ma(gsl) ? dl('Vegetační období', dnuT(Math.round(gsl)), 'mezi prvním a posledním souvislým teplým obdobím nad 5 °C') : '',
    ma(gdd) ? dl('Suma teplot nad 5 °C', `${f(gdd, 0)} °C·d`, 'součet denních průměrů nad 5 °C za rok') : '',
    ma(bm) ? dl('Bez mrazu', dnuT(Math.round(bm)), 'od posledního jarního do prvního podzimního mrazu') : ''
  ];
  o.push(`<h3 style="margin:4px 0 -4px">Podnebí místa, průměr ${nT()}</h3><div class="dl">${kl.join('')}</div>`);
  /* tabulka normálů */
  const sl = ['T', 'TX', 'TN', 'R', 'srazkovy', 'S', 'letni', 'tropicky', 'mrazovy', 'ledovy', R.SNIH ? 'snehovy' : 'snezeni'].filter(k => M[k]);
  const hd = { T: 'Průměr °C', TX: 'Maxima °C', TN: 'Minima °C', R: 'Srážky mm', srazkovy: 'Dny ≥ 1 mm', S: 'Slunce h', letni: 'Letní dny', tropicky: 'Tropické dny', mrazovy: 'Mrazové dny', ledovy: 'Ledové dny', snehovy: 'Dny se sněhem', snezeni: 'Dny se sněžením' };
  const bun = (k, ob) => f(nor(k, ob).prumer, k === 'S' || k === 'R' ? 0 : 1);
  o.push(panel(`Měsíční normály ${nT()}`, 'Průměr za měsíc. Počty dnů jsou průměrný počet takových dnů v měsíci.', tab(['Měsíc', ...sl.map(k => hd[k])], [...MES.map((m, i) => tr([m, ...sl.map(k => bun(k, 'm' + (i + 1)))])), tr(['rok', ...sl.map(k => bun(k, 'rok'))], 'soucet')])));
  $('pohled').innerHTML = o.join('');
  /* grafy */
  const n = nor('T', 'rok').prumer, rk = rt.roky, od_ = rt.y.map(v => v - n), kz = P.klouzavy(od_, 11);
  if (ma(n)) G.graf($('g1'), { x: rk, vyska: 260, tikyX: tikyRoku(rk), y: { nula: true, jednotka: '°C' }, popis: 'Odchylka roční teploty od normálu po letech',
    vrstvy: [{ typ: 'sloupce', y: od_, barva: i => od_[i] >= 0 ? 'var(--g-teplo)' : 'var(--g-chlad)' }, { typ: 'cara', y: kz, barva: 'var(--g-prumer)', sirka: 2.5 }],
    legenda: [['plocha', 'var(--g-teplo)', 'teplejší než normál'], ['plocha', 'var(--g-chlad)', 'chladnější než normál'], ['cara', 'var(--g-prumer)', 'klouzavý průměr 11 let']],
    tip: i => [String(rk[i]), [[od_[i] >= 0 ? 'var(--g-teplo)' : 'var(--g-chlad)', 'proti normálu', `${fz(od_[i], 1)} °C`], [null, 'roční průměr', `${f(rt.y[i], 1)} °C`], ...(ma(kz[i]) ? [['var(--g-prumer)', 'průměr 11 let', `${fz(kz[i], 1)} °C`]] : [])]], klik: i => jdi('rok', { rok: rk[i] }) });
  else $('g1').innerHTML = `<p class="pod">Řada neobsahuje dost let z období ${nT()}. Vyberte nahoře jiné období pro srovnání.</p>`;
  const x12 = roky(1, 12), ty = MESZ.map((m, i) => [i + 1, m]), c = k => x12.map(i => nor(k, 'm' + i).prumer);
  const tx = c('TX'), tn = c('TN');
  G.graf($('g2'), { x: x12, vyska: 230, tikyX: ty, y: { jednotka: '°C' }, popis: 'Průměrné teploty po měsících', vrstvy: [{ typ: 'rozsah', lo: tn, hi: tx, barva: 'var(--g-teplo)', sirka: 18, kryti: .45 }, { typ: 'cara', y: T, barva: 'var(--g-prumer)' }, { typ: 'body', y: T, barva: 'var(--g-prumer)' }],
    legenda: [['svetla', 'var(--g-teplo)', 'od minima k maximu'], ['cara', 'var(--g-prumer)', 'denní průměr']], tip: i => [MES[i], [['var(--g-teplo)', 'průměrné maximum', `${f(tx[i], 1)} °C`], ['var(--g-prumer)', 'denní průměr', `${f(T[i], 1)} °C`], ['var(--g-teplo)', 'průměrné minimum', `${f(tn[i], 1)} °C`]]] });
  G.graf($('g3'), { x: x12, vyska: 230, tikyX: ty, y: { nula: true, jednotka: 'mm' }, popis: 'Průměrné srážky po měsících', vrstvy: [{ typ: 'sloupce', y: Rm, barva: 'var(--g-dest)' }], tip: i => [MES[i], [['var(--g-dest)', 'průměrný úhrn', `${f(Rm[i], 0)} mm`], [null, 'dnů aspoň s 1 mm', f(nor('srazkovy', 'm' + (i + 1)).prumer, 1)]]] });
}
function tikyRoku(r) { const n = r.length, k = [1, 2, 5, 10, 20, 50].find(q => n / q <= 14) || 50; return r.filter(x => x % k === 0).map(x => [x, String(x)]); }

/* ---------- DEN ---------- */
function den() {
  const d = stav.den, [rok, me, de] = P.rozloz(d), p = P.poradi(me, de), o = [];
  o.push(`<div class="ovl"><h2>${datumD(d)}</h2><button class="tl" data-posun="-1" aria-label="Předchozí den">◀</button><input type="date" class="vstup" id="vDen" aria-label="Datum" min="${isoPole(R.od)}" max="${isoPole(posledni)}" value="${isoPole(d)}"><button class="tl" data-posun="1" aria-label="Další den">▶</button><button class="tl" data-posunRok="-1">o rok dřív</button><button class="tl" data-posunRok="1">o rok později</button></div>`);
  const dlz = [];
  const pol = [['T', 'Průměrná teplota', '°C', 1], ['TX', 'Maximum', '°C', 1], ['TN', 'Minimum', '°C', 1], ['R', 'Srážky', 'mm', 1], ['S', 'Sluneční svit', 'h', 1], ['SNIH', 'Sníh na zemi', 'cm', 0], ['NAPADLO', 'Nový sníh', 'cm', 1], ['G', 'Nejsilnější náraz větru', 'km/h', 0], ['OBL', 'Oblačnost', '%', 0], ['H', 'Vlhkost', '%', 0], ['F', 'Průměrný vítr', 'km/h', 0]];
  for (const [k, n, j, dd] of pol) {
    const x = P.hodnota(R, k, d); if (!ma(x)) continue;
    const ok = P.okoliDne(R, k, me, de, 7, ...N()), dost = ok.length >= .8 * 15 * (N()[1] - N()[0] + 1), q = dost ? P.percentil(ok, x) : NaN, dn = dost ? P.prumer(ok) : NaN;
    if (k === 'SNIH' && x === 0 && !(dn > .5)) continue;
    if (k === 'NAPADLO' && x === 0) continue;
    dlz.push(dl(n, `${f(x, dd)} ${j}`, jeDoplneny(k, d) ? '<b>odhad z modelu, neměřeno</b>' : '', !dost ? '' : k === 'R' || k === 'SNIH' || k === 'NAPADLO' ? (k === 'R' ? `srážky aspoň 1 mm tu v tuhle dobu bývají ${f(100 * ok.filter(y => y >= 1).length / ok.length, 0)} % dnů` : `obvykle ${f(dn, 0)} cm`) : `<b>${fz(x - dn, dd)}</b> proti obvyklým ${f(dn, dd)} ${j}`, !dost ? '' : k === 'R' ? (x >= 1 ? `vydatnější než ${f(q, 0)} % dnů` : '') : k === 'SNIH' || k === 'NAPADLO' ? '' : `${procSlovy(q)}, výš než ${f(q, 0)} % dnů`));
  }
  o.push(dlz.length ? `<div class="dl">${dlz.join('')}</div><p class="zdroje"><span>Obvyklé hodnoty jsou z dnů ${denMes((p + 359) % 366)} až ${denMes((p + 7) % 366)} v letech ${nT()}.</span>${M0.stanice && R.R ? ' <span>Srážky dne platí od 7 h ráno do 7 h ráno dalšího dne (v létě od 8 do 8 h).</span>' : ''}</p>` : '<p class="upoz">Pro tento den řada nemá žádnou hodnotu.</p>');
  o.push(panel('Průběh po hodinách', M0.stanice ? 'Hodinové hodnoty jsou z modelu pro místo stanice, ne z měření, a od denních hodnot výš se proto můžou lišit.' : 'Hodiny jsou z nejpodrobnějšího modelu pro daný rok, denní hodnoty výš z ERA5. Můžou se proto trochu lišit.', '<div id="hodiny"><p class="pod">Načítám…</p></div>'));
  o.push(panel(`Den ${de}. ${me}. v jiných letech`, 'Sloupec sahá od minima k maximu dne. Kliknutím otevřete stejný den v jiném roce.', '<div id="g1"></div>'));
  const tx = P.denniRekordy(Rz, 'TX'), tn = P.denniRekordy(Rz, 'TN'), rr = P.denniRekordy(Rz, 'R'), re = [];
  const rek = (n, v, r, j, dd) => { if (ma(v) && r) re.push(tr([n, `${f(v, dd)} ${j}`, `<button class="odkaz" data-den="${P.denZ(r, me, de)}">${r}</button>`])); };
  if (tx) { rek('Nejvyšší maximum', tx.max[p], tx.rokMax[p], '°C', 1); rek('Nejnižší maximum', tx.min[p], tx.rokMin[p], '°C', 1); }
  if (tn) { rek('Nejvyšší minimum', tn.max[p], tn.rokMax[p], '°C', 1); rek('Nejnižší minimum', tn.min[p], tn.rokMin[p], '°C', 1); }
  if (rr) rek('Nejvíc srážek', rr.max[p], rr.rokMax[p], 'mm', 1);
  o.push(panel(`Rekordy dne ${de}. ${me}.`, `Za celou řadu od roku ${P.rozloz(R.od)[0]}.`, tab(['', 'Hodnota', 'Rok'], re)));
  $('pohled').innerHTML = o.join('');
  $('vDen').onchange = e => { const x = e.target.value; if (x) jdi('den', { den: Math.max(R.od, Math.min(posledni, P.zIso(x))) }); };
  const rk = roky(...[R.od, posledni].map(x => P.rozloz(x)[0])), v = k => rk.map(r => me === 2 && de === 29 && !P.prestupny(r) ? NaN : P.hodnota(R, k, P.denZ(r, me, de)));
  const a = v('TX'), b = v('TN'), t = v('T'), iv = rk.indexOf(rok);
  G.graf($('g1'), { x: rk, vyska: 230, tikyX: tikyRoku(rk), y: { jednotka: '°C' }, popis: 'Teploty stejného dne v jednotlivých letech', vybrany: iv, vrstvy: [{ typ: 'rozsah', lo: b, hi: a, barva: 'var(--g-teplo)', kryti: .55 }, { typ: 'znacka', x: rok, popis: String(rok) }],
    tip: i => [`${de}. ${me}. ${rk[i]}`, [['var(--g-teplo)', 'maximum', `${f(a[i], 1)} °C`], [null, 'průměr', `${f(t[i], 1)} °C`], ['var(--g-teplo)', 'minimum', `${f(b[i], 1)} °C`]]], klik: i => { const x = P.denZ(rk[i], me, de); if (x >= R.od && x <= posledni) jdi('den', { den: x }); } });
  hodiny(d);
}
/* datum pro <input type=date>, rok vždy čtyřmístný */
const isoPole = d => P.isoZ(d);
let hodC = 0; const hodPam = {};
async function hodiny(d) {
  const c = ++hodC, el = $('hodiny'), klic = `${klicMista(stav.misto)}|${d}`;
  if (d < P.denZ(1940, 1, 1)) { el.innerHTML = '<p class="pod">Hodinová data model nabízí až od roku 1940.</p>'; return; }
  await new Promise(r => setTimeout(r, hodPam[klic] ? 0 : 350)); if (c !== hodC) return;
  try {
    const j = hodPam[klic] || (hodPam[klic] = await openMeteo(`latitude=${M0.lat}&longitude=${M0.lon}&start_date=${P.isoZ(d)}&end_date=${P.isoZ(d)}&hourly=temperature_2m,precipitation,relative_humidity_2m,cloud_cover,wind_speed_10m,wind_gusts_10m&timezone=auto${ma(M0.vyska) ? '&elevation=' + M0.vyska : ''}`));
    if (c !== hodC || !$('hodiny')) return;
    const h = j.hourly, n = h.time.length, x = roky(0, n - 1), cas = i => h.time[i].slice(11, 16), ty = x.filter(i => i % 3 === 0).map(i => [i, String(+h.time[i].slice(11, 13))]);
    if (!h.temperature_2m.some(ma)) { el.innerHTML = '<p class="pod">Pro tento den hodinová data ještě nejsou.</p>'; return; }
    el.innerHTML = '<div class="dva"><div id="h1"></div><div id="h2"></div><div id="h3"></div><div id="h4"></div></div><details class="vic"><summary>Tabulka po hodinách</summary><div id="ht"></div></details>';
    const tip = i => [cas(i), [['var(--g-teplo)', 'teplota', `${f(h.temperature_2m[i], 1)} °C`], ['var(--g-dest)', 'srážky za předchozí hodinu', `${f(h.precipitation[i], 1)} mm`], ['var(--g-a)', 'vlhkost', `${f(h.relative_humidity_2m[i], 0)} %`], ['var(--g-seda)', 'oblačnost', `${f(h.cloud_cover[i], 0)} %`], ['var(--g-a)', 'vítr', `${f(h.wind_speed_10m[i], 0)} km/h`], ['var(--g-b)', 'nárazy', `${f(h.wind_gusts_10m[i], 0)} km/h`]]];
    const sp = { x, vyska: 170, tikyX: ty, tip };
    G.graf($('h1'), Object.assign({}, sp, { popis: 'Teplota po hodinách', y: { jednotka: 'Teplota °C' }, vrstvy: [{ typ: 'cara', y: h.temperature_2m, barva: 'var(--g-teplo)' }] }));
    G.graf($('h2'), Object.assign({}, sp, { popis: 'Srážky po hodinách', y: { jednotka: 'Srážky mm', nula: true, max: Math.max(...h.precipitation) < 1 ? 1 : undefined }, vrstvy: [{ typ: 'sloupce', y: h.precipitation, barva: 'var(--g-dest)' }] }));
    G.graf($('h3'), Object.assign({}, sp, { popis: 'Vlhkost a oblačnost po hodinách', y: { min: 0, max: 100, jednotka: '%' }, legenda: [['cara', 'var(--g-a)', 'vlhkost'], ['cara', 'var(--g-seda)', 'oblačnost']], vrstvy: [{ typ: 'cara', y: h.cloud_cover, barva: 'var(--g-seda)' }, { typ: 'cara', y: h.relative_humidity_2m, barva: 'var(--g-a)' }] }));
    G.graf($('h4'), Object.assign({}, sp, { popis: 'Vítr po hodinách', y: { jednotka: 'km/h', nula: true }, legenda: [['cara', 'var(--g-a)', 'vítr'], ['cara', 'var(--g-b)', 'nárazy']], vrstvy: [{ typ: 'cara', y: h.wind_speed_10m, barva: 'var(--g-a)' }, { typ: 'cara', y: h.wind_gusts_10m, barva: 'var(--g-b)' }] }));
    $('ht').innerHTML = tab(['Čas', 'Teplota °C', 'Srážky mm', 'Vlhkost %', 'Oblačnost %', 'Vítr km/h', 'Nárazy km/h'], x.map(i => tr([cas(i), f(h.temperature_2m[i], 1), f(h.precipitation[i], 1), f(h.relative_humidity_2m[i], 0), f(h.cloud_cover[i], 0), f(h.wind_speed_10m[i], 0), f(h.wind_gusts_10m[i], 0)])));
  } catch (e) { if (c === hodC && $('hodiny')) $('hodiny').innerHTML = `<p class="pod">Hodinový průběh se nenačetl. ${esc(e.message)}</p>`; }
}

/* ---------- graf teplot po dnech (měsíc i rok) ---------- */
function grafDnu(el, dny, tiky, vyska, klikDen) {
  const X = dny.map((_, i) => i), h = k => dny.map(d => P.hodnota(R, k, d)), po = dny.map(d => { const [, m, x] = P.rozloz(d); return P.poradi(m, x); });
  const nx = denN('TX'), nn = denN('TN'), nt = denN('T'), z = (q, c) => q ? po.map(i => q[c][i]) : po.map(() => NaN);
  const tx = h('TX'), tn = h('TN'), t = h('T'), lo = z(nn, 'p10'), hi = z(nx, 'p90'), no = z(nt, 'prumer'), b = i => t[i] >= no[i] ? 'var(--g-teplo)' : 'var(--g-chlad)';
  const hust = dny.length > 60;
  G.graf(el, { x: X, vyska, tikyX: tiky, y: { jednotka: '°C' }, popis: 'Denní teploty proti obvyklému rozmezí',
    vrstvy: [{ typ: 'pas', lo, hi, barva: 'var(--g-pas)' }, { typ: 'cara', y: no, barva: 'var(--g-seda)', sirka: 1.5, carky: true }, ...(hust ? [{ typ: 'rozsah', lo: tn, hi: tx, barva: 'var(--g-teplo)', kryti: .5 }, { typ: 'cara', y: t, barva: 'var(--g-prumer)', sirka: 1.4 }] : [{ typ: 'rozsah', lo: tn, hi: tx, barva: 'var(--g-teplo)', sirka: 14, kryti: .5 }, { typ: 'cara', y: t, barva: 'var(--g-prumer)' }, { typ: 'body', y: t, barva: 'var(--g-prumer)', r: 3 }])],
    legenda: [['svetla', 'var(--g-teplo)', 'od minima k maximu'], ['cara', 'var(--g-prumer)', 'průměr dne'], ['carky', 'var(--g-seda)', `obvyklý průměr ${nT()}`], ['svetla', 'var(--g-pas)', 'obvyklé rozmezí (minima od 10. percentilu, maxima do 90.)']],
    tip: i => [datum(dny[i]), [['var(--g-teplo)', 'maximum', `${f(tx[i], 1)} °C`], ['var(--g-prumer)', 'průměr', `${f(t[i], 1)} °C`], ['var(--g-teplo)', 'minimum', `${f(tn[i], 1)} °C`], ['var(--g-seda)', 'obvyklý průměr', `${f(no[i], 1)} °C`], ...(R.R ? [[null, 'srážky', `${f(P.hodnota(R, 'R', dny[i]), 1)} mm`]] : [])]], klik: i => dny[i] <= posledni && klikDen(dny[i]) });
}
/* nasčítané srážky proti rozpětí všech let normálu */
function grafSoucet(el, rok, p1, p2, tiky) {
  const X = roky(p1, p2), radek = r => { let s = 0; return X.map(p => { if (p === 59 && !P.prestupny(r)) return s; const [m, d] = P.zPoradi(p), x = P.hodnota(R, 'R', P.denZ(r, m, d)); s += x; return s; }); };
  const vs = mem(`s|${p1}|${p2}|${nT()}`, () => { const L = roky(...N()).map(radek).filter(l => ma(l[l.length - 1])); if (L.length < .8 * (N()[1] - N()[0] + 1)) return null; const q = a => X.map((_, i) => P.kvantil(L.map(l => l[i]), a)); return { lo: q(.1), me: q(.5), hi: q(.9) }; });
  const y = radek(rok), nan = X.map(() => NaN);
  G.graf(el, { x: X, vyska: 220, tikyX: tiky, y: { nula: true, jednotka: 'mm' }, popis: 'Nasčítané srážky', vrstvy: [{ typ: 'pas', lo: vs ? vs.lo : nan, hi: vs ? vs.hi : nan, barva: 'var(--g-pas)' }, { typ: 'cara', y: vs ? vs.me : nan, barva: 'var(--g-seda)', sirka: 1.5, carky: true }, { typ: 'cara', y, barva: 'var(--g-dest)', sirka: 2.5 }],
    legenda: [['cara', 'var(--g-dest)', String(rok)], ['carky', 'var(--g-seda)', `polovina let ${nT()} byla sušší`], ['svetla', 'var(--g-pas)', '8 let z 10']],
    tip: i => [`do ${denMes(X[i])}`, [['var(--g-dest)', String(rok), `${f(y[i], 0)} mm`], ...(vs ? [['var(--g-seda)', 'střední hodnota', `${f(vs.me[i], 0)} mm`], ['var(--g-pas)', '8 let z 10', `${f(vs.lo[i], 0)}–${f(vs.hi[i], 0)} mm`]] : [])]] });
}
const voliRok = id => `<select class="vstup" id="${id}" aria-label="Rok">${roky(P.rozloz(R.od)[0], P.rozloz(posledni)[0]).reverse().map(r => `<option${r === stav.rok ? ' selected' : ''}>${r}</option>`).join('')}</select>`;
const spi = n => SPI[n + nT()] || (SPI[n + nT()] = P.spi(M, n, ...N()));

/* ---------- MĚSÍC ---------- */
function mesic() {
  const r = stav.rok, m = stav.mesic, od = P.denZ(r, m, 1), n = P.dniVMesici(r, m), dny = roky(od, od + n - 1), p1 = P.poradi(m, 1), p2 = P.poradi(m, n), o = [], ob = 'm' + m;
  o.push(`<div class="ovl"><h2>${MES[m - 1]} ${r}</h2><button class="tl" data-posunMes="-1" aria-label="Předchozí měsíc">◀</button><select class="vstup" id="vMes" aria-label="Měsíc">${MES.map((x, i) => `<option value="${i + 1}"${i + 1 === m ? ' selected' : ''}>${x}</option>`).join('')}</select>${voliRok('vRok')}<button class="tl" data-posunMes="1" aria-label="Další měsíc">▶</button><button class="tl" data-posunMes="-12">o rok dřív</button><button class="tl" data-posunMes="12">o rok později</button></div>`);
  const s = {}; for (const k of ['T', 'TX', 'TN', 'R', 'S', 'letni', 'tropicky', 'tropNoc', 'mrazovy', 'ledovy', 'srazkovy', 'snehovy', 'snezeni', 'vetrny', 'OBL', 'H', 'F']) if (M[k]) s[k] = srovnani(k, r, ob, p1, p2);
  const c = Object.values(s).find(x => x && x.cast); if (c) o.push(`<p class="upoz">Data jsou zatím do ${datum(c.po)}. Neúplné hodnoty se srovnávají se stejnou částí měsíce v jiných letech.</p>`);
  const ux = P.usek(R, 'TX', od, n), un = P.usek(R, 'TN', od, n), ur = P.usek(R, 'R', od, n), ug = P.usek(R, 'G', od, n), d = [];
  const zaj = k => s[k] && (s[k].x > 0 || s[k].n >= .5);
  for (const k of ['T', 'R', 'S']) d.push(dlSrovnani(k, s[k]));
  if (ma(ux.max)) d.push(dl('Nejvyšší teplota', `${f(ux.max, 1)} °C`, odkazDen(ux.dnMax)));
  if (ma(un.min)) d.push(dl('Nejnižší teplota', `${f(un.min, 1)} °C`, odkazDen(un.dnMin)));
  if (ur.max > 0) d.push(dl('Nejvíc srážek za den', `${f(ur.max, 1)} mm`, odkazDen(ur.dnMax)));
  if (ma(ug.max)) d.push(dl('Nejsilnější náraz větru', `${f(ug.max, 0)} km/h`, odkazDen(ug.dnMax)));
  for (const k of ['letni', 'tropicky', 'tropNoc', 'mrazovy', 'ledovy', 'srazkovy', 'snehovy', 'snezeni', 'vetrny']) if (zaj(k)) d.push(dlSrovnani(k, s[k]));
  for (const k of ['OBL', 'H', 'F']) d.push(dlSrovnani(k, s[k]));
  const s3 = spi(3), is = (r - M.rok0) * 12 + m - 1; if (s3 && ma(s3[is])) d.push(dl('Sucho za 3 měsíce (SPI-3)', f(s3[is], 1), P.spiSlovy(s3[is]), '0 = normál, pod −1 sucho'));
  o.push(d.filter(Boolean).length ? `<div class="dl">${d.join('')}</div>` : '<p class="upoz">Pro tento měsíc řada nemá data.</p>');
  o.push(panel('Teplota po dnech', 'Kliknutím otevřete den.', '<div id="g1"></div>'));
  if (R.R) o.push(`<div class="dva">${panel('Srážky po dnech', '', '<div id="g2"></div>')}${panel('Srážky od začátku měsíce', '', '<div id="g3"></div>')}</div>`);
  const sl = [['TN', 'Minimum °C', 1], ['TX', 'Maximum °C', 1], ['T', 'Průměr °C', 1], ['R', 'Srážky mm', 1], ['S', 'Slunce h', 1], ['SNIH', 'Sníh cm', 0], ['NAPADLO', 'Nový sníh cm', 1], ['G', 'Náraz km/h', 0], ['OBL', 'Oblačnost %', 0], ['H', 'Vlhkost %', 0], ['F', 'Vítr km/h', 0]].filter(x => R[x[0]]);
  o.push(panel('Denní hodnoty', '', tab(['Den', ...sl.map(x => x[1])], dny.filter(x => x <= posledni).map(x => tr([odkazDen(x), ...sl.map(q => f(P.hodnota(R, q[0], x), q[2]))])))));
  $('pohled').innerHTML = o.join('');
  $('vMes').onchange = e => jdi('mesic', { mesic: +e.target.value }); $('vRok').onchange = e => jdi('mesic', { rok: +e.target.value });
  const ty = dny.map((_, i) => [i, String(i + 1)]);
  grafDnu($('g1'), dny, ty, 270, x => jdi('den', { den: x }));
  if (R.R) {
    const y = dny.map(x => P.hodnota(R, 'R', x));
    G.graf($('g2'), { x: dny.map((_, i) => i), vyska: 220, tikyX: ty, y: { nula: true, jednotka: 'mm' }, popis: 'Denní srážky', vrstvy: [{ typ: 'sloupce', y, barva: 'var(--g-dest)' }], tip: i => [datum(dny[i]), [['var(--g-dest)', 'srážky', `${f(y[i], 1)} mm`]]], klik: i => dny[i] <= posledni && jdi('den', { den: dny[i] }) });
    grafSoucet($('g3'), r, p1, p2, roky(p1, p2).map((p, i) => [p, String(i + 1)]));
  }
}

/* ---------- ROK ---------- */
function rok() {
  const r = stav.rok, od = P.denZ(r, 1, 1), doo = P.denZ(r, 12, 31), dny = roky(od, doo), o = [];
  o.push(`<div class="ovl"><h2>Rok ${r}</h2><button class="tl" data-posunR="-1" aria-label="Předchozí rok">◀</button>${voliRok('vRok')}<button class="tl" data-posunR="1" aria-label="Další rok">▶</button></div>`);
  const s = {}; for (const k of ['T', 'R', 'S', 'letni', 'tropicky', 'tropNoc', 'mrazovy', 'ledovy', 'srazkovy', 'srazky10', 'snehovy', 'snezeni', 'vetrny', 'OBL', 'H', 'F']) if (M[k]) s[k] = srovnani(k, r, 'rok', 0, 365);
  const c = Object.values(s).find(x => x && x.cast); if (c) o.push(`<p class="upoz">Data jsou zatím do ${datum(c.po)}. Neúplné hodnoty se srovnávají se stejnou částí roku v jiných letech.</p>`);
  if (M0.operativniOd && doo >= M0.operativniOd) o.push(`<p class="upoz">Měření od ${datum(M0.operativniOd)} jsou provozní, ČHMÚ je může ještě opravit.</p>`);
  const ux = P.usek(R, 'TX', od, 366), un = P.usek(R, 'TN', od, 366), ur = P.usek(R, 'R', od, 366), ug = P.usek(R, 'G', od, 366), us = P.usek(R, 'SNIH', od, 366);
  const d = ['T', 'R', 'S'].map(k => dlSrovnani(k, s[k]));
  if (ma(ux.max)) d.push(dl('Nejvyšší teplota', `${f(ux.max, 1)} °C`, odkazDen(ux.dnMax)));
  if (ma(un.min)) d.push(dl('Nejnižší teplota', `${f(un.min, 1)} °C`, odkazDen(un.dnMin)));
  if (ur.max > 0) d.push(dl('Nejvíc srážek za den', `${f(ur.max, 1)} mm`, odkazDen(ur.dnMax)));
  if (ma(ug.max)) d.push(dl('Nejsilnější náraz větru', `${f(ug.max, 0)} km/h`, odkazDen(ug.dnMax)));
  if (us.max > 0) d.push(dl('Nejvíc sněhu na zemi', `${f(us.max, 0)} cm`, odkazDen(us.dnMax)));
  for (const k of ['letni', 'tropicky', 'tropNoc', 'mrazovy', 'ledovy', 'srazkovy', 'srazky10', 'snehovy', 'snezeni', 'vetrny', 'OBL', 'H', 'F']) d.push(dlSrovnani(k, s[k]));
  o.push(`<div class="dl">${d.join('')}</div>`);
  o.push(panel('Teplota den po dni', 'Kliknutím otevřete den.', '<div id="g1"></div>'));
  if (R.R) o.push(panel('Srážky od začátku roku', '', '<div id="g2"></div>'));
  /* měsíční tabulka */
  const s3 = spi(3), rad = [], jm = MES.map((m, i) => {
    const me = i + 1, ob = 'm' + me, sr = k => srovnani(k, r, ob, P.poradi(me, 1), P.poradi(me, P.dniVMesici(r, me))) || { x: NaN, n: NaN }, v = k => sr(k).x, t = v('T'), nt = sr('T').n, q = v('R'), nq = sr('R').n, sl = v('S'), ix = (r - M.rok0) * 12 + i;
    return tr([`<button class="odkaz" data-mes="${me}">${m}</button>`, f(t, 1), fz(t - nt, 1), f(q, 0), ma(q) && nq > 0 ? f(100 * q / nq, 0) : '–', ...(R.S ? [f(sl, 0)] : []), f(v('letni'), 0), f(v('mrazovy'), 0), f(v('srazkovy'), 0), ...(s3 ? [`${f(s3[ix], 1)}${ma(s3[ix]) ? ` · ${P.spiSlovy(s3[ix])}` : ''}`] : [])]);
  });
  o.push(panel('Měsíc po měsíci', `Odchylka a procenta jsou proti průměru ${nT()}. SPI-3 hodnotí srážky za tři měsíce končící daným měsícem: 0 je normál, pod −1 sucho, nad +1 vlhko.`, tab(['Měsíc', 'Teplota °C', 'Odchylka °C', 'Srážky mm', '% normálu', ...(R.S ? ['Slunce h'] : []), 'Letní dny', 'Mrazové dny', 'Dny ≥ 1 mm', ...(s3 ? ['SPI-3'] : [])], jm)));
  /* události */
  const ev = [], uv = (n, h, p) => ev.push(`<tr><td>${n}</td><td>${h}</td><td class="slova">${p || ''}</td></tr>`), rozs = b => `${datum(b.od)} – ${datum(b.od + b.n - 1)}`;
  const vl = P.horkeVlny(R, od, doo); uv('Horké vlny', vl.length ? dnuT(vl.reduce((a, b) => a + b.n, 0)) : 'žádná', vl.map(b => `${rozs(b)} (max. ${f(b.max, 1)} °C)`).join('<br>'));
  const nej = l => l.reduce((a, b) => (b.n > (a ? a.n : 0) ? b : a), null);
  if (R.R) { const su = nej(P.sucho(R, od, doo)), mo = nej(P.mokro(R, od, doo)), r5 = P.maxUhrn(R, 5, od, Math.min(doo, posledni)); if (su) uv('Nejdelší období bez 1 mm srážek za den', dnuT(su.n), rozs(su)); if (mo) uv('Nejvíc dnů se srážkami po sobě', dnuT(mo.n), rozs(mo)); if (r5.den) uv('Nejvíc srážek za 5 dní', `${f(r5.mm, 1)} mm`, rozs({ od: r5.den - 4, n: 5 })); }
  const le = nej(P.behy(R, 'TX', x => x < 0, od, doo)); if (le) uv('Nejvíc ledových dnů po sobě', dnuT(le.n), rozs(le));
  const mz = mraz(r), vg = veget(r), nb = prumLet(y => { const v = mraz(y); return v ? v.delka : NaN; }, ...N()), ng = prumLet(y => { const v = veget(y); return v ? v.delka : NaN; }, ...N());
  if (mz) { if (mz.jarni !== null) uv('Poslední jarní mráz', datum(mz.jarni)); if (mz.podzimni !== null) uv('První podzimní mráz', datum(mz.podzimni)); uv('Období bez mrazu', dnuT(mz.delka), ma(nb) ? `obvykle ${f(nb, 0)} dní` : ''); }
  if (vg && vg.zacatek !== null) uv('Vegetační období (nad 5 °C)', dnuT(vg.delka), `${datum(vg.zacatek)} – ${datum(vg.konec)}${ma(ng) ? `, obvykle ${f(ng, 0)} dní` : ''}`);
  o.push(panel('Události roku', '', tab(['Událost', 'Hodnota', 'Kdy'], ev, 'udalosti')));
  $('pohled').innerHTML = o.join('');
  $('vRok').onchange = e => jdi('rok', { rok: +e.target.value });
  grafDnu($('g1'), dny, MESZ.map((m, i) => [P.denZ(r, i + 1, 15) - od, m]), 300, x => jdi('den', { den: x }));
  if (R.R) grafSoucet($('g2'), r, 0, 365, MESZ.map((m, i) => [P.poradi(i + 1, 15), m]));
}

/* ---------- TRENDY ---------- */
function trendy() {
  const T = stav.trend, kl = Object.keys(V).filter(k => M[k]); if (!kl.includes(T.v)) T.v = 'T';
  const v = V[T.v], ra = radaO(T.v, T.o), dost = ra.roky.filter((_, i) => ma(ra.y[i])), r0 = dost.length ? dost[0] : M.rok0, od = Math.max(T.od || r0, r0), i0 = od - M.rok0, x = ra.roky.slice(i0), y = ra.y.slice(i0), t = P.trend(x, y), o = [];
  const zac = [...new Set([r0, 1775, 1850, 1900, 1950, 1961, 1971, 1981, 1991].filter(q => q >= r0 && q <= plnyRok() - 20))].sort((a, b) => a - b);
  o.push(`<div class="ovl"><label>Co <select class="vstup" id="tV">${kl.map(k => `<option value="${k}"${k === T.v ? ' selected' : ''}>${V[k].n}</option>`).join('')}</select></label><label>Kdy <select class="vstup" id="tO">${Object.keys(OBD).map(k => `<option value="${k}"${k === T.o ? ' selected' : ''}>${OBD[k]}</option>`).join('')}</select></label><label>Od roku <select class="vstup" id="tOd">${[...new Set([...zac, od])].sort((a, b) => a - b).map(q => `<option${q === od ? ' selected' : ''}>${q}</option>`).join('')}</select></label></div>`);
  const des = v.dny || v.proc ? 1 : 2; let ver = 'Na výpočet trendu je v řadě málo let (potřeba je aspoň 10).';
  if (t) ver = t.p < .05 ? `${v.n}: ${t.sen > 0 ? 'růst' : 'pokles'} o ${f(Math.abs(t.sen) * 10, des)} ${v.j} za deset let. 95% interval spolehlivosti je ${fz(t.dolni * 10, des)} až ${fz(t.horni * 10, des)} ${v.j}.` : `${v.n}: průkazný trend není. Odhad je ${fz(t.sen * 10, des)} ${v.j} za deset let, ale takovou změnu dokáže i náhodné kolísání.`;
  o.push(panel(`${v.n}, ${OBD[T.o]}`, v.p ? `Počet dnů, kdy bylo ${v.p}.` : '', `<p class="verdikt">${ver}</p><div id="g1"></div>${t ? `<p class="pod" style="margin-top:8px"><span>${t.n} let s úplnými daty</span> · <span>Mannův–Kendallův test</span> p ${t.p < .001 ? `&lt; ${f(.001, 3)}` : '= ' + f(t.p, 3)}${t.oprava > 1.01 ? ' <span>(s opravou na podobnost sousedních let)</span>' : ''} · <span>sklon podle Sena</span></p>` : ''}`));
  const pres = M0.stanice ? M0.presuny.filter(q => +q[0].slice(0, 4) >= od) : [];
  if (pres.length) o.push(`<p class="upoz">Stanice se v tomto období stěhovala: ${pres.map(q => `<span>${datum(P.zIso(q[0]))} (${q[1] >= .1 ? `o ${f(q[1], 1)} km` : 'v místě'}${q[2] ? `, ${fz(q[2], 0)} m výšky` : ''})</span>`).join('; ')}. Část změny proto může být jen jiným místem měření, hlavně u teploty.</p>`);
  if (M0.stanice && (T.v === 'G' || T.v === 'vetrny') && od < 2005) o.push('<p class="upoz">Vítr se v průběhu let měřil různými přístroji a s různou přesností. Dlouhodobý trend nárazů proto není spolehlivý.</p>');
  if (M0.stanice && T.v === 'S' && od < 2005) o.push('<p class="upoz">Sluneční svit se dřív četl ze spálené stopy na papíru, dnes ho měří elektronické čidlo. Malá část změny může být dána přístrojem.</p>');
  /* dekády */
  const dek = []; for (let q = Math.ceil(r0 / 10) * 10; q <= plnyRok(); q += 10) { const a = q, b = Math.min(q + 9, plnyRok()), h = P.platne(roky(a, b).map(r => P.zaObdobi(M, T.v, r, T.o))); if (h.length >= 8 || (b - a < 9 && h.length >= 5)) dek.push({ a, b, h, p: P.prumer(h) }); }
  const nn = nor(T.v, T.o).prumer, dd = v.dny ? 1 : v.proc ? 0 : 1;
  if (dek.length > 1) o.push(panel('Desetiletí', `Průměr za desetiletí, rozdíl je proti normálu ${nT()}.`, tab(['Období', 'Let', 'Průměr', 'Proti normálu', 'Nejnižší rok', 'Nejvyšší rok'], dek.map(q => tr([`${q.a}–${q.b}`, q.h.length, `${f(q.p, dd)} ${v.j}`, fz(q.p - nn, dd), f(Math.min(...q.h), dd), f(Math.max(...q.h), dd)])))));
  o.push(panel('Všechny měsíce najednou', `<label>Zobrazit <select class="vstup" id="mV"><option value="T">teplotu – odchylku od normálu</option><option value="R"${stav.mrizka === 'R' ? ' selected' : ''}>srážky – procenta normálu</option></select></label> Kliknutím otevřete měsíc.`, '<div id="g2"></div>'));
  $('pohled').innerHTML = o.join('');
  $('tV').onchange = e => { T.v = e.target.value; uloz(); kresli(1); }; $('tO').onchange = e => { T.o = e.target.value; uloz(); kresli(1); }; $('tOd').onchange = e => { T.od = +e.target.value; uloz(); kresli(1); };
  $('mV').onchange = e => { stav.mrizka = e.target.value; uloz(); kresli(1); };
  const kz = P.klouzavy(y, 11), pr = t ? x.map(q => q >= t.od && q <= t.do ? t.posun + t.sen * q : NaN) : x.map(() => NaN), sl = v.dny || v.proc;
  G.graf($('g1'), { x, vyska: 300, tikyX: tikyRoku(x), y: { jednotka: v.j, nula: !!sl }, popis: `${v.n} po letech`,
    vrstvy: [sl ? { typ: 'sloupce', y, barva: T.v === 'S' ? 'var(--g-slunce)' : v.proc || /sraz|sneh|snez|mraz|ledo/.test(T.v) ? 'var(--g-chlad)' : 'var(--g-teplo)' } : { typ: 'cara', y, barva: 'var(--g-seda)', sirka: 1 }, ...(sl ? [] : [{ typ: 'body', y, barva: v.teplo ? 'var(--g-teplo)' : 'var(--g-chlad)', r: x.length > 120 ? 2.5 : 4 }]), { typ: 'cara', y: kz, barva: 'var(--g-prumer)', sirka: 2.5 }, { typ: 'cara', y: pr, barva: 'var(--g-prumer)', sirka: 1.5, carky: true }, ...pres.map(q => ({ typ: 'znacka', x: +q[0].slice(0, 4) - (q[0].slice(5, 7) === '01' ? .5 : 0), popis: '' })), ...(pres.length ? [] : [])],
    legenda: [[sl ? 'plocha' : 'bod', T.v === 'S' ? 'var(--g-slunce)' : sl && (v.proc || /sraz|sneh|snez|mraz|ledo/.test(T.v)) || !sl && !v.teplo ? 'var(--g-chlad)' : 'var(--g-teplo)', 'jednotlivé roky'], ['cara', 'var(--g-prumer)', 'klouzavý průměr 11 let'], ['carky', 'var(--g-prumer)', 'trend'], ...(pres.length ? [['carky', 'var(--g-seda)', 'svisle: stěhování stanice']] : [])],
    tip: i => [String(x[i]), [[null, v.n, `${f(y[i], v.dny || v.proc ? 0 : 1)} ${v.j}`], ...(ma(kz[i]) ? [['var(--g-prumer)', 'průměr 11 let', `${f(kz[i], 1)} ${v.j}`]] : []), ...(ma(nn) ? [[null, 'proti normálu', `${fz(y[i] - nn, v.dny || v.proc ? 0 : 1)} ${v.j}`]] : [])]], klik: i => T.o === 'rok' ? jdi('rok', { rok: x[i] }) : /^m\d/.test(T.o) ? jdi('mesic', { rok: x[i], mesic: +T.o.slice(1) }) : jdi('rok', { rok: x[i] }) });
  /* mřížka */
  const kk = stav.mrizka === 'R' && M.R ? 'R' : 'T', rk = roky(M.rok0, M.rok1), nm = roky(1, 12).map(i => nor(kk, 'm' + i).prumer), hx = (i, m) => { const a = M[kk][i * 12 + m]; return kk === 'T' ? a - nm[m] : 100 * a / nm[m]; };
  const mezR = [50, 75, 90, 110, 125, 150], bR = q => { let i = 0; while (i < 6 && q >= mezR[i]) i++; return G.BARVY_R[i]; };
  G.mrizka($('g2'), { roky: rk, nazvy: MESZ, hodnota: hx, barva: kk === 'T' ? q => G.odchylka(q, 5) : bR, popis: 'Mřížka měsíců a let',
    legenda: kk === 'T' ? [['plocha', 'var(--g-z5)', 'o víc než 4 °C chladnější'], ['plocha', 'var(--g-z3)', 'o 2–3 °C chladnější'], ['plocha', 'var(--g-z1)', 'do 1 °C chladnější'], ['plocha', 'var(--g-t1)', 'do 1 °C teplejší'], ['plocha', 'var(--g-t3)', 'o 2–3 °C teplejší'], ['plocha', 'var(--g-t5)', 'o víc než 4 °C teplejší']] : [['plocha', G.BARVY_R[0], 'pod 50 %'], ['plocha', G.BARVY_R[1], '50–75 %'], ['plocha', G.BARVY_R[2], '75–90 %'], ['plocha', G.BARVY_R[3], 'kolem normálu'], ['plocha', G.BARVY_R[4], '110–125 %'], ['plocha', G.BARVY_R[5], '125–150 %'], ['plocha', G.BARVY_R[6], 'nad 150 %']],
    tip: (i, m) => { const a = M[kk][i * 12 + m], q = hx(i, m); return [`${MES[m]} ${rk[i]}`, ma(a) ? [[null, kk === 'T' ? 'proti normálu' : 'normálu', kk === 'T' ? `${fz(q, 1)} °C` : `${f(q, 0)} %`], [null, kk === 'T' ? 'průměr měsíce' : 'úhrn', hod(kk, a)]] : [[null, '', 'bez úplných dat']]]; }, klik: (i, m) => jdi('mesic', { rok: rk[i], mesic: m + 1 }) });
}

/* ---------- TEHDY A DNES ---------- */
function obdobi() {
  const mi = prvniRok(), mx = plnyRok(), o = []; if (!stav.b) stav.b = [mx - 9, mx];
  const srov = p => { p[0] = Math.max(mi, Math.min(mx, p[0] | 0)); p[1] = Math.max(p[0], Math.min(mx, p[1] | 0)); return p; }, A = srov([...stav.a]), B = srov([...stav.b]), nA = A.join('–'), nB = B.join('–');
  const pole_ = (i, p) => `<input type="number" class="vstup" id="${i}0" min="${mi}" max="${mx}" value="${p[0]}" aria-label="od roku">–<input type="number" class="vstup" id="${i}1" min="${mi}" max="${mx}" value="${p[1]}" aria-label="do roku">`;
  o.push(`<div class="ovl"><label>Tehdy ${pole_('a', A)}</label><label>Dnes ${pole_('b', B)}</label><button class="tl" id="abZaklad">1961–1990 a posledních 10 let</button></div>`);
  const vyn = [], rad = [], por = (n, pop, g, d, j) => { const a = P.platne(roky(...A).map(g)), b = P.platne(roky(...B).map(g)); if (a.length < .8 * (A[1] - A[0] + 1) || b.length < .8 * (B[1] - B[0] + 1)) { vyn.push(n); return; } const pa = P.prumer(a), pb = P.prumer(b), p = P.mannWhitney(a, b); rad.push(tr([`${n}${pop ? ` (${pop})` : ''}`, `${f(pa, d)} ${j}`, `${f(pb, d)} ${j}`, `${fz(pb - pa, d)} ${j}`, !ma(p) ? 'málo let' : p < .05 ? 'ano' : 'ne'])); };
  const poD = (den_, r) => den_ === null || den_ === undefined ? NaN : (() => { const [, m, x] = P.rozloz(den_); return P.poradi(m, x); })();
  for (const k of ['T', 'TX', 'TN', 'R', 'S', 'letni', 'tropicky', 'tropNoc', 'mrazovy', 'ledovy', 'srazkovy', 'srazky10', 'snehovy', 'snezeni']) if (M[k]) por(V[k].n, V[k].p, r => P.zaObdobi(M, k, r, 'rok'), V[k].proc ? 0 : 1, V[k].j);
  por('Dny v horkých vlnách', '', r => ma(P.zaObdobi(M, 'TX', r, 'leto')) ? P.horkeVlny(R, P.denZ(r, 1, 1), P.denZ(r, 12, 31)).reduce((a, b) => a + b.n, 0) : NaN, 1, 'dní');
  por('Vegetační období', 'nad 5 °C', r => { const v = veget(r); return v ? v.delka : NaN; }, 0, 'dní');
  por('Období bez mrazu', '', r => { const v = mraz(r); return v ? v.delka : NaN; }, 0, 'dní');
  por('Nejvyšší teplota roku', '', r => { const u = P.usek(R, 'TX', P.denZ(r, 1, 1), 365); return u.chybi <= 10 ? u.max : NaN; }, 1, '°C');
  por('Nejnižší teplota roku', '', r => { const u = P.usek(R, 'TN', P.denZ(r, 1, 1), 365); return u.chybi <= 10 ? u.min : NaN; }, 1, '°C');
  if (!jih()) { const med = (g, a) => { const v = P.platne(roky(...a).map(r => { const q = mraz(r); return q ? poD(q[g]) : NaN; })); return v.length >= .8 * (a[1] - a[0] + 1) ? P.kvantil(v, .5) : NaN; }; for (const [g, n] of [['jarni', 'Poslední jarní mráz (střední datum)'], ['podzimni', 'První podzimní mráz (střední datum)']]) { const a = med(g, A), b = med(g, B); if (ma(a) && ma(b)) { const q = Math.round(b) - Math.round(a); rad.push(tr([n, denMes(a), denMes(b), q === 0 ? 'stejně' : `o ${dnuT(Math.abs(q))} ${q < 0 ? 'dřív' : 'později'}`, ''])); } } }
  o.push(panel(`${nA} proti ${nB}`, 'Průměry za rok. „Průkazné“ znamená, že takový rozdíl by při náhodném kolísání vyšel nejvýš v 5 případech ze 100 (Mannův–Whitneyho test).', rad.length ? tab(['', nA, nB, 'Rozdíl', 'Průkazné'], rad) + (vyn.length ? `<p class="pod">Vynecháno, protože v jednom z období chybí víc než pětina let: ${vyn.map(n => `<span>${n}</span>`).join(', ')}.</p>` : '') : '<p class="pod">V jednom z období chybí víc než pětina let. Zvolte jiné roky.</p>'));
  o.push(`<div class="dva">${panel('O kolik se oteplily měsíce', `Rozdíl průměrných teplot ${nB} minus ${nA}.`, '<div id="g1"></div>')}${panel('Jak se změnily srážky v měsících', `Srážky ${nB} v procentech úhrnu ${nA}; 100 % znamená beze změny.`, '<div id="g2"></div>')}</div>`);
  o.push(panel('Jak často bývá jaká denní maximální teplota', 'Kolik dnů v průměrném roce mělo maximum v daném rozmezí 2 °C.', '<div id="g3"></div>'));
  $('pohled').innerHTML = o.join('');
  const zm = () => { const a = [+$('a0').value, +$('a1').value], b = [+$('b0').value, +$('b1').value]; if ([...a, ...b].every(q => q >= mi && q <= mx) && a[0] <= a[1] && b[0] <= b[1]) { stav.a = a; stav.b = b; uloz(); kresli(1); } };
  for (const i of ['a0', 'a1', 'b0', 'b1']) $(i).onchange = zm;
  $('abZaklad').onclick = () => { stav.a = [1961, 1990]; stav.b = [mx - 9, mx]; uloz(); kresli(1); };
  const x = roky(1, 12), ty = MESZ.map((m, i) => [i + 1, m]), q = (k, p) => x.map(i => nor(k, 'm' + i, ...p).prumer), ta = q('T', A), tb = q('T', B), ra = q('R', A), rb = q('R', B), dt = x.map((_, i) => tb[i] - ta[i]), dr = x.map((_, i) => 100 * rb[i] / ra[i]);
  G.graf($('g1'), { x, vyska: 220, tikyX: ty, y: { nula: true, jednotka: '°C' }, popis: 'Změna teploty po měsících', vrstvy: [{ typ: 'sloupce', y: dt, barva: i => dt[i] >= 0 ? 'var(--g-teplo)' : 'var(--g-chlad)' }], tip: i => [MES[i], [[null, 'rozdíl', `${fz(dt[i], 1)} °C`], [null, nA, `${f(ta[i], 1)} °C`], [null, nB, `${f(tb[i], 1)} °C`]]] });
  G.graf($('g2'), { x, vyska: 220, tikyX: ty, y: { jednotka: '%' }, popis: 'Změna srážek po měsících', vrstvy: [{ typ: 'sloupce', y: dr, zaklad: 100, barva: i => dr[i] >= 100 ? 'var(--g-vl2)' : 'var(--g-su2)' }], legenda: [['plocha', 'var(--g-vl2)', 'vlhčí'], ['plocha', 'var(--g-su2)', 'sušší']], tip: i => [MES[i], [[null, `z úhrnu ${nA}`, `${f(dr[i], 0)} %`], [null, nA, `${f(ra[i], 0)} mm`], [null, nB, `${f(rb[i], 0)} mm`]]] });
  const hist = p => { const h = {}; let n = 0; for (let d = Math.max(R.od, P.denZ(p[0], 1, 1)); d <= Math.min(posledni, P.denZ(p[1], 12, 31)); d++) { const t = P.hodnota(R, 'TX', d); if (ma(t)) { h[Math.floor(t / 2)] = (h[Math.floor(t / 2)] || 0) + 1; n++; } } for (const k in h) h[k] = h[k] / n * 365.25; return h; };
  const ha = hist(A), hb = hist(B), ks = [...Object.keys(ha), ...Object.keys(hb)].map(Number), kx = ks.length ? roky(Math.min(...ks), Math.max(...ks)) : [0], ya = kx.map(k => ha[k] || 0), yb = kx.map(k => hb[k] || 0);
  G.graf($('g3'), { x: kx, vyska: 250, tikyX: kx.filter(k => k % 5 === 0).map(k => [k - .5, `${G.cislo(k * 2, 0)} °C`]), y: { nula: true, jednotka: 'dnů za rok' }, popis: 'Rozložení denních maxim ve dvou obdobích', vrstvy: [{ typ: 'pas', lo: kx.map(() => 0), hi: ya, barva: 'var(--g-a)', kryti: .12 }, { typ: 'pas', lo: kx.map(() => 0), hi: yb, barva: 'var(--g-b)', kryti: .12 }, { typ: 'cara', y: ya, barva: 'var(--g-a)' }, { typ: 'cara', y: yb, barva: 'var(--g-b)' }],
    legenda: [['cara', 'var(--g-a)', nA], ['cara', 'var(--g-b)', nB]], tip: i => [`${G.cislo(kx[i] * 2, 0)} až ${G.cislo(kx[i] * 2 + 2, 0)} °C`, [['var(--g-a)', nA, `${f(ya[i], 1)} dne za rok`], ['var(--g-b)', nB, `${f(yb[i], 1)} dne za rok`]]] });
}

/* ---------- REKORDY ---------- */
const rekordy = () => jenMereni(rekordy_);
function rekordy_() {
  const r0 = P.rozloz(R.od)[0], odR = Math.max(stav.rekOd || r0, r0), od = Math.max(R.od, P.denZ(odR, 1, 1)), o = [];
  const moz = [...new Set([r0, 1900, 1950, 1961, 1991, 2001].filter(q => q >= r0 && q < P.rozloz(posledni)[0]).concat(odR))].sort((a, b) => a - b);
  o.push(`<div class="ovl"><label>Počítat od roku <select class="vstup" id="rOd">${moz.map(q => `<option${q === odR ? ' selected' : ''}>${q}</option>`).join('')}</select></label></div>`);
  const top = (k, sm, fl) => { const a = []; if (!R[k]) return a; for (let d = od; d <= posledni; d++) { const x = P.hodnota(R, k, d); if (x === x && (!fl || fl(x))) a.push([x, d]); } return a.sort((p, q) => sm * (q[0] - p[0]) || p[1] - q[1]).slice(0, 10); };
  const kd = (n, pod, l, d, j) => l.length ? panel(n, pod, `<ol>${l.map(([x, q]) => `<li>${odkazDen(q)}<b>${f(x, d)} ${j}</b></li>`).join('')}</ol>`) : '';
  const c = [];
  c.push(kd('Nejteplejší dny', 'nejvyšší denní maximum', top('TX', 1), 1, '°C'), kd('Nejmrazivější noci', 'nejnižší denní minimum', top('TN', -1), 1, '°C'), kd('Nejteplejší noci', 'nejvyšší denní minimum', top('TN', 1), 1, '°C'), kd('Nejstudenější dny', 'nejnižší denní maximum', top('TX', -1), 1, '°C'), kd('Nejvydatnější srážky', 'úhrn za den', top('R', 1, x => x > 0), 1, 'mm'), kd('Nejsilnější vítr', 'náraz', top('G', 1), 0, 'km/h'));
  /* sníh: jen nejvyšší den každé zimy, jinak by byl celý žebříček z jedné zimy */
  if (R.SNIH) { const zi = {}; for (let d = od; d <= posledni; d++) { const x = P.hodnota(R, 'SNIH', d); if (!(x > 0)) continue; const [r, m] = P.rozloz(d), z = m >= 8 ? r + 1 : r; if (!zi[z] || x > zi[z][0]) zi[z] = [x, d]; } c.push(kd('Nejvíc sněhu na zemi', 'nejvyšší hodnota každé zimy', Object.values(zi).sort((a, b) => b[0] - a[0]).slice(0, 10), 0, 'cm')); }
  const be = (n, pod, l) => l.length ? panel(n, pod, `<ol>${l.sort((a, b) => b.n - a.n).slice(0, 10).map(b => `<li><span>${odkazDen(b.od)} – ${odkazDen(b.od + b.n - 1)}</span><b>${dnuT(b.n)}</b></li>`).join('')}</ol>`) : '';
  c.push(be('Nejdelší horké vlny', 'definice je v „O datech“', P.horkeVlny(R, od, posledni)), be('Nejdelší období beze srážek', 'každý den méně než 1 mm', P.sucho(R, od, posledni)), be('Nejdelší deštivá období', 'každý den aspoň 1 mm', P.mokro(R, od, posledni)), be('Nejdelší mrazy', 'celý den pod nulou', P.behy(R, 'TX', x => x < 0, od, posledni)));
  const le = (n, k, sm, d, j) => { const a = []; if (!M[k]) return ''; const q = radaO(k, 'rok'); q.roky.forEach((r, i) => { if (r >= odR && ma(q.y[i])) a.push([q.y[i], r]); }); return a.length ? panel(n, 'za kalendářní rok', `<ol>${a.sort((x, y) => sm * (y[0] - x[0])).slice(0, 10).map(x => `<li><button class="odkaz" data-rok="${x[1]}">${x[1]}</button><b>${f(x[0], d)} ${j}</b></li>`).join('')}</ol>`) : ''; };
  c.push(le('Nejteplejší roky', 'T', 1, 2, '°C'), le('Nejchladnější roky', 'T', -1, 2, '°C'), le('Nejdeštivější roky', 'R', 1, 0, 'mm'), le('Nejsušší roky', 'R', -1, 0, 'mm'), le('Nejslunečnější roky', 'S', 1, 0, 'h'), le('Nejvíc tropických dnů', 'tropicky', 1, 0, 'dní'));
  o.push(`<div class="zebr">${c.join('')}</div>`);
  const zac = { T: 'teplota', TX: 'maxima a minima', R: 'srážky', S: 'sluneční svit', SNIH: 'sníh', G: 'vítr' }, t = []; for (const k in zac) if (R[k]) { let i = 0; while (i < R.n && R[k][i] !== R[k][i]) i++; t.push(`<span>${zac[k]}</span> <span>od ${datum(R.od + i)}</span>`); }
  o.push(`<p class="zdroje">Měření jednotlivých veličin začíná různě: ${t.join(', ')}. Roky s neúplnými daty do ročních žebříčků nevstupují.${M0.stanice ? '' : ' Model vyhlazuje místní extrémy, skutečné rekordy bývají vyšší.'}${zmereno && zmereno.r === R && zmereno.m === M ? ' <span>Rekordy jsou jen ze změřených hodnot, odhady z modelu se nepočítají.</span>' : ''}</p>`);
  $('pohled').innerHTML = o.join('');
  $('rOd').onchange = e => { stav.rekOd = +e.target.value; uloz(); kresli(1); };
}

/* ---------- přepínání pohledů ---------- */
const D = window.POCASI_DATA({ P, G, V, $, f, mn, dnuT, datum, esc, ma, panel, tab, tr, dnes, roky, bezH: s => bezH(s), db: { cti: dbCti, pis: dbPis, vse: dbVse }, dotazModel, popisModelu, klicMista, otevri, kresli: z => kresli(z), uloz, CHMU, zavri: () => zavri(), jdi: (...a) => jdi(...a), stav, get R() { return R; }, get Rz() { return Rz; }, get M0() { return M0; } });
const POHLEDY = { prehled, den, mesic, rok, trend: trendy, obdobi, rekordy, data: D.pohled };
function kresli(zustat) {
  if (!R) return;
  G.schovej(); hlava(); if (!POHLEDY[stav.pohled]) stav.pohled = 'prehled';
  document.querySelectorAll('.pohled').forEach(b => { const a = b.dataset.pohled === stav.pohled; b.setAttribute('aria-selected', a); b.tabIndex = a ? 0 : -1; if (a) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  if (stav.pohled !== 'data') D.zapomen();
  const s = $('hlavni').scrollTop; POHLEDY[stav.pohled](); $('hlavni').scrollTop = zustat ? s : 0;
}
function jdi(pohled, zm) { const jiny = pohled !== stav.pohled; Object.assign(stav, zm || {}); if (zm && zm.den !== undefined) { const [r, m] = P.rozloz(zm.den); stav.rok = r; stav.mesic = m; } stav.pohled = pohled; uloz(); kresli(!jiny); }
$('pohledy').addEventListener('click', e => { const b = e.target.closest('.pohled'); if (b) { if (b.dataset.pohled === 'den' && P.rozloz(stav.den)[0] !== stav.rok) { const x = P.denZ(stav.rok, stav.mesic, 1); stav.den = Math.max(R.od, Math.min(posledni, x)); } jdi(b.dataset.pohled); } });
$('pohledy').addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!k) return; const b = [...document.querySelectorAll('.pohled')], i = (b.indexOf(document.activeElement) + k + b.length) % b.length; b[i].click(); b[i].focus(); });
$('pohled').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, [pr, pm] = P.rozloz(posledni), [r0, m0] = P.rozloz(R.od);
  if (d.den) jdi('den', { den: Math.max(R.od, Math.min(posledni, +d.den)) });
  else if (d.rok) jdi('rok', { rok: +d.rok });
  else if (d.mes) jdi('mesic', { mesic: +d.mes });
  else if (d.posun) jdi('den', { den: Math.max(R.od, Math.min(posledni, stav.den + +d.posun)) });
  else if (d.posunrok) { const [r, m, x] = P.rozloz(stav.den), nr = r + +d.posunrok, n = P.denZ(nr, m, Math.min(x, P.dniVMesici(nr, m))); if (n >= R.od && n <= posledni) jdi('den', { den: n }); }
  else if (d.posunmes) { const i = Math.max(r0 * 12 + m0 - 1, Math.min(pr * 12 + pm - 1, stav.rok * 12 + stav.mesic - 1 + +d.posunmes)); jdi('mesic', { rok: Math.floor(i / 12), mesic: i % 12 + 1 }); }
  else if (d.posunr) jdi('rok', { rok: Math.max(r0, Math.min(pr, stav.rok + +d.posunr)) });
});
$('hlava').addEventListener('click', e => { const b = e.target.closest('[data-stanice]'); if (b) otevri({ typ: 'stanice', id: b.dataset.stanice }); });

/* ---------- nabídky ---------- */
function zavri() { document.querySelectorAll('.nabidka').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
function umisti(n, b) { n.hidden = false; const r = b.getBoundingClientRect(); n.style.top = r.bottom + 5 + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px'; }
document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const n = $(b.dataset.nabidka), byla = !n.hidden; zavri(); if (byla) return; if (n.id === 'nabMisto') nabMisto(); if (n.id === 'nabNormal') nabNormal(); umisti(n, b); b.setAttribute('aria-expanded', 'true'); }));
document.addEventListener('click', e => { if (!e.target.closest('.nabidka') && e.target !== $('hledat')) zavri(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') zavri(); });
addEventListener('resize', zavri);

const tlac = (text, vpr, akce, akt) => { const b = document.createElement('button'); b.className = 'tl' + (akt ? ' akt' : ''); const t = document.createElement('span'); t.textContent = text; const s = document.createElement('small'); s.textContent = vpr || ''; b.append(t, s); b.onclick = () => { zavri(); akce(); }; return b; };
const nadp = t => { const d = document.createElement('div'); d.className = 'nadp'; d.textContent = t; return d; };
const odRoku = s => P.rozloz(Math.min(...Object.values(s.prvky).map(p => p[0])))[0];
function nabMisto() {
  const n = $('nabMisto'); n.textContent = '';
  n.append(tlac('📍 Podle mé polohy', '', mojePoloha));
  const ul = stav.mista.filter(m => klicMista(m) !== klicMista(stav.misto || {}) ).slice(0, 6);
  if (ul.length) { n.append(nadp('Naposledy otevřená')); ul.forEach(m => n.append(tlac(m.obec ? `${m.obec.nazev} → ${nazevMista(m)}` : nazevMista(m), m.typ === 'stanice' ? 'měření' : m.typ === 'soubor' ? 'ze souboru' : 'model', () => otevri(m)))); }
  n.append(nadp(`Stanice ČHMÚ (${CHMU.stanice.length})`));
  CHMU.stanice.forEach(s => n.append(tlac(s.nazev, `${s.vyska} m · od ${odRoku(s)}`, () => otevri({ typ: 'stanice', id: s.id }), stav.misto && stav.misto.id === s.id)));
}
function nabNormal() {
  const n = $('nabNormal'); n.textContent = ''; const poz = document.createElement('div'); poz.className = 'pozn'; poz.textContent = 'Normál je třicetiletý průměr, se kterým se srovnávají dny, měsíce i roky. Platný je 1991–2020; pro změnu klimatu se používá 1961–1990.';
  for (const [a, b, p] of [[1991, 2020, 'platný normál'], [1981, 2010, ''], [1971, 2000, ''], [1961, 1990, 'pro změnu klimatu'], [1931, 1960, ''], [1901, 1930, '']]) { if (a < M.rok0) continue; n.append(tlac(`${a}–${b}`, p, () => { stav.normal = [a, b]; uloz(); kresli(1); }, N()[0] === a)); }
  n.append(poz);
}
function mojePoloha() {
  if (!navigator.geolocation) { Dialog.chyba('Prohlížeč polohu zjistit neumí.'); return; }
  navigator.geolocation.getCurrentPosition(p => otevri(proObec({ nazev: 'Moje poloha', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) })), () => Dialog.chyba('Polohu se nepodařilo zjistit. Najděte prosím obec podle názvu.'));
}
/* hledání: stanice hned, obce z geokódovače Open-Meteo */
const bezH = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let hC = 0, hCas = 0;
function hledej() {
  const q = $('hledat').value.trim(), n = $('nabHledat'), c = ++hC; clearTimeout(hCas);
  if (q.length < 2) { n.hidden = true; return; }
  const st = CHMU.stanice.filter(s => bezH(s.nazev).includes(bezH(q)));
  const sestav = (ob, zpr) => {
    n.textContent = '';
    if (st.length) { n.append(nadp('Stanice ČHMÚ')); st.slice(0, 8).forEach(s => n.append(tlac(s.nazev, `${s.vyska} m · od ${odRoku(s)}`, () => { $('hledat').value = ''; otevri({ typ: 'stanice', id: s.id }); }))); }
    if (ob && ob.length) { n.append(nadp('Obce')); ob.forEach(o => { const m = { nazev: o.name, lat: o.latitude, lon: o.longitude, vyska: o.elevation }; n.append(tlac(`${o.name}${[o.admin2 || o.admin1, o.country].filter(Boolean).map(x => ', ' + x).join('')}`, ma(o.elevation) ? `${f(o.elevation, 0)} m` : '', () => { $('hledat').value = ''; otevri(proObec(m)); })); }); }
    if (zpr) { const d = document.createElement('div'); d.className = 'pozn'; d.textContent = zpr; n.append(d); }
    umisti(n, $('hledat')); n.style.minWidth = Math.min(innerWidth - 12, Math.max(280, $('hledat').offsetWidth)) + 'px';
  };
  zavri(); sestav(null, 'Hledám obce…');
  hCas = setTimeout(async () => {
    try { const o = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=cs&format=json`), j = await o.json(); if (c === hC) sestav(j.results || [], (j.results || []).length || st.length ? '' : 'Nic se nenašlo.'); }
    catch (e) { if (c === hC) sestav(null, 'Obce se nepodařilo vyhledat, zkontrolujte připojení.'); }
  }, 300);
}
$('hledat').addEventListener('input', hledej);
$('hledat').addEventListener('focus', () => { if ($('hledat').value.trim().length >= 2) hledej(); });
$('hledat').addEventListener('keydown', e => {
  const b = [...$('nabHledat').querySelectorAll('.tl')]; if ($('nabHledat').hidden || !b.length) return; let i = b.findIndex(x => x.classList.contains('akt'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (i >= 0) b[i].classList.remove('akt'); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; b[i].classList.add('akt'); b[i].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); b[Math.max(0, i)].click(); }
});

/* ---------- export ---------- */
$('nabExport').addEventListener('click', e => {
  const b = e.target.closest('[data-export]'); if (!b) return; zavri(); const t = b.dataset.export; if (t === 'nacti') { D.vyber(); return; } if (!R) return;
  if (t === 'tisk') { window.print(); return; } if (t === 'json') { D.ulozAktualni(); return; } if (t === 'moje') { jdi('data'); return; }
  const c = (v, d) => ma(v) ? String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ',') : '', L = [];
  if (t === 'den') { const k = [['T', 'Průměrná teplota °C', 1], ['TX', 'Maximum °C', 1], ['TN', 'Minimum °C', 1], ['R', 'Srážky mm', 1], ['S', 'Sluneční svit h', 1], ['SNIH', 'Sníh na zemi cm', 0], ['NAPADLO', 'Nový sníh cm', 1], ['G', 'Náraz větru km/h', 1], ['F', 'Průměrný vítr km/h', 1], ['H', 'Vlhkost %', 0], ['OBL', 'Oblačnost %', 0]].filter(x => R[x[0]]); const dz = doplneno().map(q => q[0]); L.push(['Datum', ...k.map(x => x[1]), ...(dz.length ? ['Odhad z modelu'] : [])]); for (let i = 0; i < R.n; i++) L.push([P.isoZ(R.od + i), ...k.map(x => c(R[x[0]][i], x[2])), ...(dz.length ? [dz.filter(q => R.dopl[q][i]).map(q => V[q].n).join(', ')] : [])]); }
  else { const k = Object.keys(V).filter(x => M[x]), h = k.map(x => `${V[x].n}${V[x].p ? ` (${V[x].p})` : ''}${V[x].dny ? '' : ' ' + V[x].j}`), d = x => V[x].dny ? 0 : x === 'R' || x === 'S' ? 1 : 2;
    if (t === 'mesic') { L.push(['Rok', 'Měsíc', ...h]); for (let i = 0; i < M.N; i++) L.push([M.rok0 + Math.floor(i / 12), i % 12 + 1, ...k.map(x => c(M[x][i], d(x)))]); }
    else { L.push(['Rok', ...h]); for (let r = M.rok0; r <= M.rok1; r++) L.push([r, ...k.map(x => c(P.zaObdobi(M, x, r, 'rok'), d(x)))]); } }
  L.push([], [M0.stanice ? `Zdroj: ČHMÚ, opendata.chmi.cz, CC BY 4.0, stanice ${M0.nazev}, staženo ${M0.soubor ? P.isoZ(M0.stazeno) : CHMU.stazeno}` : `Zdroj: ERA5 (Copernicus/ECMWF) přes Open-Meteo.com, CC BY 4.0, ${M0.lat}, ${M0.lon}`]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + L.map(r => r.map(x => /[;"\n]/.test(x) ? `"${String(x).replace(/"/g, '""')}"` : x).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `pocasi_${bezH(M0.nazev).replace(/[^a-z0-9]+/g, '_')}_${{ den: 'denni', mesic: 'mesicni', rok: 'rocni' }[t]}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

/* ---------- o datech ---------- */
$('tlInfo').onclick = () => { $('infoTelo').innerHTML = window.POCASI_INFO(datum(P.zIso(CHMU.stazeno)), CHMU.stanice.length); $('dlgInfo').showModal(); };
$('dlgInfo').addEventListener('click', e => { if (e.target === $('dlgInfo') || e.target.closest('[data-zavrit]')) $('dlgInfo').close(); });

/* ---------- start ---------- */
let sirka = 0, casR = 0;
new ResizeObserver(() => { const w = $('hlavni').clientWidth; if (Math.abs(w - sirka) < 8) return; const prvni = !sirka; sirka = w; if (prvni) return; clearTimeout(casR); casR = setTimeout(() => kresli(1), 150); }).observe($('hlavni'));
window.STATISTIKA = { D, get Rz() { return Rz; }, stav, otevri, proObec, kresli, get R() { return R; }, get M() { return M; } };
/* místo ze staré verze stránky (jen název a souřadnice) */
if (!stav.misto) try { const s = JSON.parse(localStorage.getItem('lastLocation')); if (s && ma(s.lat) && ma(s.lon)) stav.misto = proObec({ nazev: s.name, lat: s.lat, lon: s.lon }); localStorage.removeItem('lastLocation'); } catch (e) {}
if (stav.misto && stav.misto.typ === 'stanice' && !CHMU.stanice.some(s => s.id === stav.misto.id)) stav.misto = null;
otevri(stav.misto || { typ: 'stanice', id: '11518' });
})();
