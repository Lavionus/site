/* ============================================================
   Karty na postřeh – jádro bez DOM (window.POSTREH, v node require).

   Balíček = konečná projektivní rovina řádu n: symboly jsou body, karty
   přímky. Každé dvě přímky se protnou právě v jednom bodě, takže každé dvě
   karty mají právě jeden společný symbol. Na kartě je n + 1 symbolů, karet
   i symbolů je n² + n + 1. Rovina se staví nad konečným tělesem GF(n);
   pro n = 4, 8, 9 (mocniny prvočísel) se počítá s polynomy modulo
   nerozložitelný polynom.

   Co tu je:
     teleso(q), balicek(naKarte), over(karty)      matematika a její kontrola
     vyber(karty, pocet)                           menší balíček s vyrovnaným využitím symbolů
     nahoda(seminko), zamichej(pole, rnd)          náhoda se semínkem
     rozloz(pocet, rnd, volby)                     kruhy symbolů na kartě bez překryvu
     sazba(text, mer)                              zalomení a velikost textového symbolu
     sestav(stav)                                  celý balíček podle nastavení
     SADY, PISMENA, sestavSymboly(volby)           čím se karty potisknou
     rozvrhListu(volby), zrcadlo(mista, sirka)     tiskový list v mm
     rubTvary(vzor)                                vzor rubu jako seznam tvarů
     vychozi(), normalizuj(stav)                   nastavení stránky
   ============================================================ */
(function (root) {
'use strict';

const RADY = [2, 3, 4, 5, 7, 8, 9];
const NA_KARTE = RADY.map(n => n + 1);
const MAX_SYMBOLU = 91;

/* ---------- konečná tělesa ---------- */
function rozklad(q) {
  for (let p = 2; p <= q; p++) {
    if (q % p) continue;
    let k = 0, x = q;
    while (x % p === 0) { x /= p; k++; }
    return x === 1 ? { p, k } : null;
  }
  return null;
}

const telesa = {};
/* GF(q): prvky jsou čísla 0…q−1. U mocniny prvočísla p^k jsou to zápisy
   polynomu v soustavě o základu p (číslice = koeficienty). */
function teleso(q) {
  if (telesa[q]) return telesa[q];
  const r = rozklad(q);
  if (!r) throw new Error('GF(' + q + ') neexistuje');
  const { p, k } = r;
  const cifry = a => { const c = []; for (let i = 0; i < k; i++) { c.push(a % p); a = Math.floor(a / p); } return c; };
  const cislo = c => { let a = 0; for (let i = k - 1; i >= 0; i--) a = a * p + c[i]; return a; };
  const plus = [], krat = [];
  for (let a = 0; a < q; a++) {
    plus.push([]);
    const ca = cifry(a);
    for (let b = 0; b < q; b++) { const cb = cifry(b); plus[a].push(cislo(ca.map((x, i) => (x + cb[i]) % p))); }
  }
  // násobení modulo x^k = −(m[k−1]·x^(k−1) + … + m[0]); zkouší se polynomy, dokud nevyjde těleso
  function tabulka(m) {
    const t = [];
    for (let a = 0; a < q; a++) {
      t.push([]);
      const ca = cifry(a);
      for (let b = 0; b < q; b++) {
        const cb = cifry(b), s = new Array(2 * k - 1).fill(0);
        for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) s[i + j] = (s[i + j] + ca[i] * cb[j]) % p;
        for (let i = 2 * k - 2; i >= k; i--) {
          const c = s[i]; if (!c) continue;
          s[i] = 0;
          for (let j = 0; j < k; j++) s[i - k + j] = (((s[i - k + j] - c * m[j]) % p) + p) % p;
        }
        t[a].push(cislo(s.slice(0, k)));
      }
    }
    return t;
  }
  const jeTeleso = t => { for (let a = 1; a < q; a++) if (new Set(t[a]).size !== q) return false; return true; };
  let polynom = null;
  if (k === 1) { for (let a = 0; a < q; a++) { krat.push([]); for (let b = 0; b < q; b++) krat[a].push(a * b % p); } }
  else {
    for (let m = 1; m < q && !polynom; m++) {
      const t = tabulka(cifry(m));
      if (jeTeleso(t)) { polynom = cifry(m); krat.push(...t); }
    }
    if (!polynom) throw new Error('nenašel se nerozložitelný polynom pro GF(' + q + ')');
  }
  return (telesa[q] = { q, p, k, polynom, plus: (a, b) => plus[a][b], krat: (a, b) => krat[a][b] });
}

/* ---------- projektivní rovina ---------- */
/* Body: (x, y) → x·n + y; body v nekonečnu: směrnice m → n² + m, svislý směr → n² + n.
   Přímky: y = m·x + b, svislice x = c a přímka v nekonečnu. */
function balicek(naKarte) {
  const n = naKarte - 1;
  if (RADY.indexOf(n) < 0) throw new Error('nepodporovaný počet symbolů na kartě: ' + naKarte);
  const F = teleso(n), karty = [];
  for (let m = 0; m < n; m++) for (let b = 0; b < n; b++) {
    const k = [];
    for (let x = 0; x < n; x++) k.push(x * n + F.plus(F.krat(m, x), b));
    k.push(n * n + m);
    karty.push(k);
  }
  for (let c = 0; c < n; c++) {
    const k = [];
    for (let y = 0; y < n; y++) k.push(c * n + y);
    k.push(n * n + n);
    karty.push(k);
  }
  const nek = [];
  for (let m = 0; m <= n; m++) nek.push(n * n + m);
  karty.push(nek);
  return karty;
}

function spolecne(a, b) {
  const m = new Set(a);
  return b.filter(s => m.has(s));
}

/* Kontrola hrubou silou. naSymbol = kolikrát má být každý symbol v balíčku (jen u plného balíčku). */
function over(karty, naSymbol) {
  const chyby = [], pouziti = [];
  karty.forEach((k, i) => {
    if (new Set(k).size !== k.length) chyby.push({ typ: 'opakovani', a: i });
    k.forEach(s => { pouziti[s] = (pouziti[s] || 0) + 1; });
  });
  for (let i = 0; i < pouziti.length; i++) if (!pouziti[i]) pouziti[i] = 0;
  for (let i = 0; i < karty.length; i++) for (let j = i + 1; j < karty.length; j++) {
    const s = spolecne(karty[i], karty[j]).length;
    if (s !== 1) chyby.push({ typ: 'dvojice', a: i, b: j, spolecnych: s });
  }
  if (naSymbol) pouziti.forEach((p, s) => { if (p !== naSymbol) chyby.push({ typ: 'symbol', symbol: s, pouzit: p }); });
  return { ok: !chyby.length, chyby, pouziti };
}

/* ---------- náhoda se semínkem ---------- */
function otisk(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
function nahoda(seminko) {
  let a = otisk(String(seminko));
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function zamichej(pole, rnd) {
  const p = pole.slice();
  for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const x = p[i]; p[i] = p[j]; p[j] = x; }
  return p;
}

/* ---------- menší balíček ---------- */
/* Libovolná podmnožina karet zůstává platná. Součet použití symbolů i součet
   jejich čtverců vyjde pro každý výběr k karet stejně (každé dvě karty sdílejí
   právě jeden symbol), úplně rovnoměrné využití tedy u menšího balíčku nejde.
   Vybírá se proto tak, aby žádný symbol nevybočoval ani nahoru, ani dolů:
   co nejmenší Σ (použití − průměr)⁴ – hladově kartu po kartě a potom výměnami,
   dokud to jde zlepšit. Symboly se nakonec přečíslují na 0…m−1, nevyužité vypadnou. */
function nerovnost(pouziti, prumer) {
  let s = 0;
  for (const c of pouziti) { const d = (c - prumer) * (c - prumer); s += d * d; }
  return s;
}
function vyber(karty, pocet, rnd) {
  const N = karty.length;
  pocet = Math.max(1, Math.min(N, Math.round(pocet)));
  const symbolu = 1 + Math.max(...karty.map(k => Math.max(...k)));
  const prumer = pocet * karty[0].length / symbolu;
  const c = new Array(symbolu).fill(0), vybrane = new Array(N).fill(false);
  const poradi = rnd ? zamichej(karty.map((_, i) => i), rnd) : karty.map((_, i) => i);
  const f = x => { const d = (x - prumer) * (x - prumer); return d * d; };
  const cena = k => { let s = 0; for (const x of karty[k]) s += f(c[x] + 1) - f(c[x]); return s; };   // o kolik přidání karty zhorší nerovnost
  const nejlepsi = vychozi => {
    let nej = vychozi, nejCena = vychozi < 0 ? Infinity : cena(vychozi) - 1e-9;
    for (const i of poradi) { if (vybrane[i] || i === vychozi) continue; const x = cena(i); if (x < nejCena) { nejCena = x; nej = i; } }
    return nej;
  };
  for (let krok = 0; krok < pocet; krok++) { const i = nejlepsi(-1); vybrane[i] = true; karty[i].forEach(s => c[s]++); }
  for (let kolo = 0; kolo < 40 && pocet < N; kolo++) {
    let zlepseno = false;
    for (const a of poradi) {
      if (!vybrane[a]) continue;
      vybrane[a] = false; karty[a].forEach(s => c[s]--);
      const b = nejlepsi(a);
      if (b !== a) zlepseno = true;
      vybrane[b] = true; karty[b].forEach(s => c[s]++);
    }
    if (!zlepseno) break;
  }
  const cislo = new Array(symbolu).fill(-1), pouziti = [];
  let m = 0;
  for (let s = 0; s < symbolu; s++) if (c[s]) { cislo[s] = m++; pouziti.push(c[s]); }
  const puvodni = [];
  for (let i = 0; i < N; i++) if (vybrane[i]) puvodni.push(i);
  return { karty: puvodni.map(i => karty[i].map(s => cislo[s])), symbolu: m, pouziti, puvodni, vynechano: symbolu - m, nerovnost: nerovnost(c, prumer) };
}

/* ---------- rozložení symbolů na kartě ---------- */
/* Jednotky: kruhová karta má poloměr 1, čtvercová polovinu strany 1, střed v [0, 0].
   Kruhy se nejdřív náhodně rozhodí, odstrkají od sebe a od okraje a postupně
   nafukují; na závěr se poloměry přepočítají tak, aby mezera mezi kruhy i od
   okraje byla zaručená – výsledek tedy nikdy nepřekrývá ani nepřesahuje. */
const OKRAJ_KARTY = 0.07, MEZERA_SYMBOLU = 0.035;

function rozloz(pocet, rnd, volby) {
  const v = volby || {}, ctverec = v.tvar === 'ctverec', k = pocet;
  let vahy = [];
  for (let i = 0; i < k; i++) vahy.push(v.ruzne === false ? 1 : 0.68 + 0.64 * ((i + rnd()) / k));
  vahy = zamichej(vahy, rnd);
  const soucet = vahy.reduce((s, w) => s + w * w, 0);
  const plocha = ctverec ? 4 : Math.PI;
  const s0 = Math.sqrt(0.42 * plocha / (Math.PI * soucet));

  function uvolni(P, R) {
    for (let it = 0; it < 140; it++) {
      let posun = 0;
      for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
        let dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy);
        const min = R[i] + R[j] + MEZERA_SYMBOLU;
        if (d >= min) continue;
        if (d < 1e-9) { dx = 0.001 * (i + 1); dy = 0.001 * (j + 1); d = Math.hypot(dx, dy); }
        const t = (min - d) / 2 / d * 1.02;
        P[i].x -= dx * t; P[i].y -= dy * t; P[j].x += dx * t; P[j].y += dy * t;
        posun += min - d;
      }
      for (let i = 0; i < k; i++) {
        const lim = Math.max(0, 1 - OKRAJ_KARTY - R[i]);
        if (ctverec) { P[i].x = Math.max(-lim, Math.min(lim, P[i].x)); P[i].y = Math.max(-lim, Math.min(lim, P[i].y)); }
        else { const d = Math.hypot(P[i].x, P[i].y); if (d > lim) { P[i].x *= lim / d; P[i].y *= lim / d; } }
      }
      if (posun < 1e-4) break;
    }
  }
  // největší společné měřítko poloměrů, při kterém se při daných středech nic nepřekrývá
  function meritko(P, R) {
    let f = Infinity;
    for (let i = 0; i < k; i++) {
      const kraj = ctverec ? 1 - OKRAJ_KARTY - Math.max(Math.abs(P[i].x), Math.abs(P[i].y)) : 1 - OKRAJ_KARTY - Math.hypot(P[i].x, P[i].y);
      f = Math.min(f, kraj / R[i]);
      for (let j = i + 1; j < k; j++) f = Math.min(f, (Math.hypot(P[j].x - P[i].x, P[j].y - P[i].y) - MEZERA_SYMBOLU) / (R[i] + R[j]));
    }
    return f;
  }

  let nej = null;
  for (let pokus = 0; pokus < 4; pokus++) {
    const P = [];
    for (let i = 0; i < k; i++) {
      if (ctverec) P.push({ x: (rnd() * 2 - 1) * 0.6, y: (rnd() * 2 - 1) * 0.6 });
      else { const a = rnd() * 2 * Math.PI, d = Math.sqrt(rnd()) * 0.6; P.push({ x: Math.cos(a) * d, y: Math.sin(a) * d }); }
    }
    let s = s0, stav = null;
    for (let kolo = 0; kolo < 14; kolo++) {
      const R = vahy.map(w => w * s);
      uvolni(P, R);
      const f = meritko(P, R);
      if (f > 0 && (!stav || f * s > stav.s)) stav = { s: f * s, P: P.map(p => ({ x: p.x, y: p.y })) };
      if (f < 0.985) break;
      s *= 1.05;
    }
    if (stav && (!nej || stav.s > nej.s)) nej = stav;
  }
  if (!nej) {   // pojistka: pravidelný věnec (nemělo by nastat)
    const P = [];
    for (let i = 0; i < k; i++) P.push({ x: Math.cos(i / k * 2 * Math.PI) * 0.5, y: Math.sin(i / k * 2 * Math.PI) * 0.5 });
    nej = { s: meritko(P, vahy), P };
  }
  // 0,999 = rezerva na zaokrouhlení; u málo symbolů strop, ať nejsou přes půl karty
  const s = Math.min(nej.s * 0.999, 0.46 / Math.max(...vahy));
  return nej.P.map((p, i) => ({
    x: p.x, y: p.y, r: vahy[i] * s,
    uhel: v.otaceni === false ? 0 : Math.round(rnd() * 360),
  }));
}

/* ---------- textový symbol ---------- */
/* Rozdělí text na řádky a určí velikost písma (v násobcích poloměru kruhu symbolu)
   tak, aby se celý blok vešel do kruhu. mer(text) = šířka textu při velikosti písma 1.
   Dlouhé slovo bez mezer se smí rozdělit spojovníkem, jinak by vyšlo nečitelně drobné. */
const VYSKA_RADKU = 1.08, DLOUHE_SLOVO = 13;
function sazba(text, mer) {
  const slova = String(text == null ? '' : text).trim().split(/\s+/).filter(Boolean);
  if (!slova.length) return { radky: [''], velikost: 1, sirka: 0, vyska: 1 };
  const casti = [];      // { t: text, spoj: pokračuje dalším kusem téhož slova }
  slova.forEach(s => {
    const znaky = Array.from(s);
    if (znaky.length <= DLOUHE_SLOVO) { casti.push({ t: s, spoj: false }); return; }
    const kusu = Math.ceil(znaky.length / 9), delka = Math.ceil(znaky.length / kusu);
    for (let i = 0; i < kusu; i++) casti.push({ t: znaky.slice(i * delka, (i + 1) * delka).join(''), spoj: i < kusu - 1 });
  });
  const m = casti.length, maxRadku = Math.min(m, 4);
  const radek = (od, po) => {
    let r = '';
    for (let i = od; i < po; i++) r += casti[i].t + (i < po - 1 ? (casti[i].spoj ? '' : ' ') : (casti[i].spoj ? '-' : ''));
    return r;
  };
  const moznosti = [];
  if (m <= 8) {
    for (let L = 1; L <= maxRadku; L++) {
      (function del(od, zbyva, radky) {
        if (zbyva === 1) { moznosti.push(radky.concat([radek(od, m)])); return; }
        for (let i = od + 1; i <= m - (zbyva - 1); i++) del(i, zbyva - 1, radky.concat([radek(od, i)]));
      })(0, L, []);
    }
  } else {
    // mnoho slov: řádky zhruba stejně dlouhé
    const kum = [0];
    for (let i = 1; i <= m; i++) kum.push(radek(0, i).length);
    for (let L = 1; L <= maxRadku; L++) {
      const radky = [];
      let od = 0;
      for (let j = 1; j < L; j++) {
        let nej = od + 1;
        for (let i = od + 1; i <= m - (L - j); i++) if (Math.abs(kum[i] - j * kum[m] / L) < Math.abs(kum[nej] - j * kum[m] / L)) nej = i;
        radky.push(radek(od, nej)); od = nej;
      }
      radky.push(radek(od, m)); moznosti.push(radky);
    }
  }
  let nej = null;
  for (const radky of moznosti) {
    const W = Math.max(...radky.map(r => mer(r))), H = (radky.length - 1) * VYSKA_RADKU + 1;
    const f = Math.min(1.4, 2 * 0.93 / Math.hypot(W, H));
    if (!nej || f > nej.velikost + 1e-9) nej = { radky, velikost: f, sirka: W, vyska: H };
  }
  return nej;
}

/* ---------- symboly ---------- */
const E = s => s.trim().split(/\s+/);
const SADY = {
  smisena: { nazev: 'Smíšená', emoji: E(`
    🐶 🍎 🚗 ⚽ 🌵 🎈 ⭐ ❤️ 🔑 🌙 ☀️ ⚡ 🔥 💧 ❄️ 🌈 🎁 🎂 🍕 🍦 🍌 🍓 🥕 🐱 🐸 🐢 🐙 🦋 🐝 🐘 🦒
    🦁 🐧 🦉 🐬 🚀 ✈️ 🚲 ⛵ 🚂 🚁 🏠 🌳 🌷 🍄 🍀 🎸 🥁 🎺 🎨 ✂️ ✏️ 📚 💡 ⏰ 🔔 👓 👑 💎 ⚓ 🎯 🎲
    🧩 🧸 🎩 👟 ☂️ 🧲 🔨 🔒 📷 🎃 👻 🤖 👽 ☠️ 💣 🕷️ 🦄 🐉 🌍 🏆 🍩 🍉 🍒 🧀 🥚 🍔 🌽 🍇 🐞 🐌 🦀
    🐠 🦖 🚜 🚒 🎪 🎭 ⛄ 🌻 🍁 ☁️ 👣 👁️ ✋ 🕯️ 🧦 🥨 🦔 🐿️ 🦆 🍭 🧁 🥝 🍋 🚦 🧭 🎹 🔦 🧵`) },
  zvirata: { nazev: 'Zvířata', emoji: E(`
    🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌
    🐞 🐜 🕷️ 🦂 🐢 🐍 🦎 🐙 🦑 🦐 🦀 🐡 🐠 🐬 🐳 🦈 🐊 🐆 🦍 🐘 🦏 🐪 🦒 🐑 🐐 🦌 🐩 🦃 🕊️ 🐿️ 🦔
    🐉 🦕 🦖 🦓 🦛 🦘 🦙 🦚 🦜 🦢 🦞 🦗 🦡 🦝`) },
  jidlo: { nazev: 'Jídlo a pití', emoji: E(`
    🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥝 🥑 🍅 🍆 🥒 🥕 🌽 🌶️ 🥔 🍄 🥜 🌰 🍞 🥐 🥖 🥨 🧀 🥚 🍳 🥞
    🥓 🍗 🍖 🌭 🍔 🍟 🍕 🌮 🌯 🥗 🍝 🍜 🍲 🍣 🍤 🍙 🍚 🍡 🍦 🍩 🍪 🎂 🍰 🍫 🍬 🍭 🍮 🍯 🥛 ☕ 🍵
    🍷 🍺 🥤 🥥 🥦 🥬 🥭 🧁 🍿 🥫 🍱 🥟 🥠 🥧 🍈 🍠 🍢 🍥 🍧 🍶 🍸 🍹 🍾 🥂 🥃 🥄 🍴 🥢 🧂 🍼 🍘`) },
  doprava: { nazev: 'Doprava', emoji: E(`
    🚗 🚕 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🚚 🚛 🚜 🛵 🏍️ 🚲 🛴 🚂 🚇 🚊 🚀 ✈️ 🛩️ 🚁 🛶 ⛵ 🚤 🚢 ⚓ ⛽ 🚦 🚧
    🛑 🚏 🗺️ 🧭 🛸 🚠 🛷 🛹 🚙 🚃 🚄 🛰️ 🛤️ 🛣️ 🎫 🧳 🏁 🚩 🚨 ⛔ 🎢 🎡 🔧 ⛑️ ⚠️ 🅿️ 📍 💺 🛒 🐎 🌉
    🛢️ ⚙️`) },
  priroda: { nazev: 'Příroda a počasí', emoji: E(`
    🌵 🌲 🌳 🌴 🌱 🌿 🍀 🍃 🍂 🍁 🍄 🌾 💐 🌷 🌹 🥀 🌺 🌸 🌼 🌻 🌝 ⭐ 🌙 ☀️ ⛅ ☁️ 🌧️ ❄️ ⛄ 🌈 🔥
    💧 🌊 🌋 🏔️ 🏝️ 🏜️ 🌍 ⚡ ☄️ 🌪️ 🌫️ ☔ 🐚 🕸️ 🌰 🐝 🦋 🐞 🐌 🐛 🐸 🦔 🐿️ 🦉 🦌 🐟 🌠`) },
  sport: { nazev: 'Sport a hry', emoji: E(`
    ⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥅 🏒 🏑 🏏 ⛳ 🏹 🎣 🥊 🥋 ⛸️ 🎿 🛷 🥌 🏂 🏆 🥇 🎽 🚴 🏊 🏄 🎯
    🎳 ⛷️ 🏇 🥏 🥍 🛹 🏁 🤸 🤾 🤺 🚣 🧗 🧘 ♟️ 🎮 🎲 🧩 🏟️ ⏱️ 📣 👟 🧢 ⛺ 🃏 🎰 🕹️ 🛶`) },
  vanoce: { nazev: 'Vánoce a zima', emoji: E(`
    🎄 🎅 🎁 ⛄ ❄️ 🔔 🕯️ ⭐ 🦌 🍪 🧦 🧣 🧤 🛷 ⛸️ 🎿 👼 🎶 🍬 🍭 🥂 🍾 🎆 🎉 🎀 🕊️ 🏠 🔥 🧸 🎺 🥁
    🎻 📯 🍷 🍗 🥧 🍊 🍎 🌰 🥜 🍫 ☕ 🧥 👢 ⛷️ 🏔️ 🌲 🌙 ✨ 💝 💌 📬 🚂 🧩 🎈 🐟 👑 🍰 🥨 ⛪ 🕰️ 📖
    🎹 🛍️ ✉️ 🧶 🏂 🥌 🐧 🦉 🧁 🍯`) },
  doma: { nazev: 'Věci doma', emoji: E(`
    🏠 🚪 🛏️ 🛋️ 🚽 🚿 🛁 🧴 🧹 🧺 🧻 🧼 🧽 🔑 💡 🔦 🕯️ 📺 📻 📱 💻 ⌨️ 🖨️ ☎️ ⏰ 🕰️ 📷 🔌 🔋 📚 📖
    ✏️ ✂️ 📎 📌 📏 🖌️ 🔨 🔧 🔩 🧰 🧲 🧷 🧵 🧶 👓 🕶️ 👕 👖 🧦 👟 👞 👠 👒 🎩 🧢 👜 🎒 ☂️ 💍 🧸 🎁
    🎈 🖼️ 🍴 🥄 🔪 🍽️ 🏺 🥛 ☕ 🧯 🗑️ 📦 ✉️ 💰 💳 🔒 🔔 🎀 🧭 ⌚ 🔍 🧮 🧪 🧳 📅 🎧 🎤 🌡️ 🧱`) },
};
// písmena s diakritikou (Á Č Ď É Ě Í Ň Ó Ř Š Ť Ú Ů Ý Ž) jsou zapsaná kódy – jsou to data, ne text rozhraní k překladu
const PISMENA = 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z'.split(' ')
  .concat([0xC1, 0x10C, 0x10E, 0xC9, 0x11A, 0xCD, 0x147, 0xD3, 0x158, 0x160, 0x164, 0xDA, 0x16E, 0xDD, 0x17D].map(c => String.fromCharCode(c)));
const ZDROJE = ['emoji', 'pismena', 'cisla', 'slova'];
const MAX_TEXT = 40;
// tmavé barvy textových symbolů (tisknou se na bílou kartu)
const BARVY_TEXTU = ['#c0392b', '#1f5fbf', '#1e8449', '#7d3c98', '#b9500a', '#0e7c86', '#8a6d00', '#c2185b', '#34495e'];

function radkySlov(text) {
  const videno = new Set(), out = [];
  String(text || '').split(/\r?\n/).forEach(r => {
    const s = r.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
    if (s && !videno.has(s)) { videno.add(s); out.push(s); }
  });
  return out;
}
const klicSymbolu = s => s.typ + ':' + s.h;

function vsechnaEmoji() {
  const videno = new Set(), out = [];
  Object.keys(SADY).forEach(k => SADY[k].emoji.forEach(e => { if (!videno.has(e)) { videno.add(e); out.push(e); } }));
  return out;
}

/* Seznam symbolů pro balíček: nejdřív vlastní obrázky, potom zvolený zdroj,
   co chybí, doplní emoji (zvolená sada, pak smíšená, pak ostatní). Jednotlivé
   výměny (vymeny[pořadí] = symbol) se použijí nakonec. */
function sestavSymboly(volby) {
  const v = volby || {}, pocet = Math.max(0, Math.round(v.pocet || 0));
  const out = [], videno = new Set();
  const pridej = s => { const k = klicSymbolu(s); if (videno.has(k) || out.length >= pocet) return false; videno.add(k); out.push(s); return true; };
  let zVlastnich = 0, zeZdroje = 0, doplneno = 0;
  (v.vlastni || []).forEach(id => { if (pridej({ typ: 'obr', h: id })) zVlastnich++; });
  const zdroj = ZDROJE.indexOf(v.zdroj) >= 0 ? v.zdroj : 'emoji';
  const sada = SADY[v.sada] ? v.sada : 'smisena';
  let hlavni = [];
  if (zdroj === 'emoji') hlavni = SADY[sada].emoji.map(e => ({ typ: 'emoji', h: e }));
  else if (zdroj === 'pismena') hlavni = PISMENA.map(p => ({ typ: 'text', h: p }));
  else if (zdroj === 'cisla') { for (let i = 1; i <= pocet; i++) hlavni.push({ typ: 'text', h: String(i) }); }
  else hlavni = radkySlov(v.slova).map(s => ({ typ: 'text', h: s }));
  hlavni.forEach(s => { if (pridej(s)) zeZdroje++; });
  const nadbytek = Math.max(0, hlavni.length - zeZdroje) + Math.max(0, (v.vlastni || []).length - zVlastnich);
  if (out.length < pocet) {
    const zaloha = (zdroj === 'emoji' ? [] : SADY[sada].emoji).concat(SADY.smisena.emoji, vsechnaEmoji());
    for (const e of zaloha) { if (out.length >= pocet) break; if (pridej({ typ: 'emoji', h: e })) doplneno++; }
  }
  const vymeny = v.vymeny || {};
  let vymeneno = 0;
  Object.keys(vymeny).forEach(k => {
    const i = Number(k), s = vymeny[k];
    if (!Number.isInteger(i) || i < 0 || i >= out.length || !platnySymbol(s)) return;
    out[i] = { typ: s.typ, h: s.h, vymena: true }; vymeneno++;
  });
  return { symboly: out, zVlastnich, zeZdroje, doplneno, nadbytek, vymeneno };
}
function platnySymbol(s) {
  if (!s || typeof s !== 'object') return false;
  if (s.typ === 'obr') return Number.isInteger(s.h);
  return (s.typ === 'emoji' || s.typ === 'text') && typeof s.h === 'string' && s.h.length > 0 && s.h.length <= MAX_TEXT;
}
/* Pořadí symbolů, které jsou v seznamu víckrát (po ruční výměně). */
function duplicity(symboly) {
  const kde = {}, out = [];
  symboly.forEach((s, i) => { const k = klicSymbolu(s); if (k in kde) out.push(i); else kde[k] = i; });
  return out;
}

/* ---------- celý balíček ---------- */
function sestav(stav) {
  const v = stav || {};
  const naKarte = NA_KARTE.indexOf(v.naKarte) >= 0 ? v.naKarte : 6;
  const plny = balicek(naKarte), N = plny.length;
  const rnd = nahoda(String(v.seminko == null ? '' : v.seminko) + '/' + naKarte);
  const perm = zamichej(plny.map((_, i) => i), rnd);
  let karty = plny.map(k => k.map(s => perm[s]));
  const pocet = v.pocetKaret > 0 ? Math.max(2, Math.min(N, Math.round(v.pocetKaret))) : N;
  let symbolu = N, pouziti = new Array(N).fill(naKarte);
  if (pocet < N) { const m = vyber(karty, pocet, rnd); karty = m.karty; symbolu = m.symbolu; pouziti = m.pouziti; }
  karty = zamichej(karty, rnd).map(k => zamichej(k, rnd));
  const volby = { tvar: v.tvar, otaceni: v.otaceni, ruzne: v.ruzne };
  return {
    naKarte, rad: naKarte - 1, plnych: N, symbolu, pouziti,
    karty: karty.map(k => ({ symboly: k, mista: rozloz(k.length, rnd, volby) })),
  };
}

/* ---------- tiskový list ---------- */
const FORMATY = { A4: [210, 297], A3: [297, 420], Letter: [215.9, 279.4] };
function rozvrhListu(volby) {
  const v = volby || {}, f = FORMATY[v.format] || FORMATY.A4;
  const d = v.prumer, okraj = v.okraj, mezera = v.mezera;
  function zkus(W, H) {
    const sl = Math.max(0, Math.floor((W - 2 * okraj + mezera + 1e-6) / (d + mezera)));
    const rd = Math.max(0, Math.floor((H - 2 * okraj + mezera + 1e-6) / (d + mezera)));
    const mista = [];
    const x0 = (W - (sl * d + (sl - 1) * mezera)) / 2 + d / 2, y0 = (H - (rd * d + (rd - 1) * mezera)) / 2 + d / 2;
    for (let r = 0; r < rd; r++) for (let s = 0; s < sl; s++) mista.push({ x: x0 + s * (d + mezera), y: y0 + r * (d + mezera) });
    return { sirka: W, vyska: H, naSirku: W > H, sloupcu: sl, radku: rd, naList: sl * rd, mista };
  }
  const vyska = zkus(f[0], f[1]), sirka = zkus(f[1], f[0]);
  if (v.orientace === 'vyska') return vyska;
  if (v.orientace === 'sirka') return sirka;
  return sirka.naList > vyska.naList ? sirka : vyska;
}
/* Rub při oboustranném tisku (otočení kolem svislé osy listu): místa zrcadlově. */
function zrcadlo(mista, sirka) { return mista.map(m => ({ x: sirka - m.x, y: m.y })); }

/* ---------- rub ---------- */
const RUB_VZORY = ['tecky', 'pruhy', 'karo', 'paprsky', 'plna'];
const RUB_BARVY = { modra: '#1f5fbf', cervena: '#c0392b', zelena: '#1e8449', fialova: '#6c3483', oranzova: '#c75300', seda: '#4d5560' };
/* Tvary vzoru v jednotkách karty (poloměr 100); kreslí se barvou rubu přes světlý podklad a ořezávají tvarem karty. */
function rubTvary(vzor) {
  const t = [];
  if (vzor === 'tecky') {
    let radek = 0;
    for (let y = -132; y <= 132; y += 19, radek++) for (let x = -132 + (radek % 2 ? 11 : 0); x <= 132; x += 22) t.push({ typ: 'kruh', x, y, r: 5 });
  } else if (vzor === 'pruhy') {
    for (let c = -290; c <= 290; c += 26) t.push({ typ: 'cara', x1: -145, y1: -145 + c, x2: 145, y2: 145 + c, w: 9 });
  } else if (vzor === 'karo') {
    for (let c = -290; c <= 290; c += 24) {
      t.push({ typ: 'cara', x1: -145, y1: -145 + c, x2: 145, y2: 145 + c, w: 3 });
      t.push({ typ: 'cara', x1: -145, y1: 145 + c, x2: 145, y2: -145 + c, w: 3 });
    }
  } else if (vzor === 'paprsky') {
    const n = 24;
    for (let i = 0; i < n; i += 2) {
      const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI;
      t.push({ typ: 'klin', body: [[0, 0], [Math.cos(a) * 150, Math.sin(a) * 150], [Math.cos(b) * 150, Math.sin(b) * 150]] });
    }
  }
  return t;
}

/* ---------- nastavení ---------- */
function vychozi() {
  return {
    verze: 1, naKarte: 6, pocetKaret: 0, seminko: '1',
    zdroj: 'emoji', sada: 'smisena', slova: '', barevny: true, vlastni: true, obrKruh: false, vymeny: {},
    tvar: 'kruh', otaceni: true, ruzne: true,
    format: 'A4', orientace: 'auto', prumer: 85, okraj: 8, mezera: 4, obrys: 'plny',
    rub: false, rubVzor: 'tecky', rubBarva: 'modra', rubNapis: '', pravidla: true,
    rezim: 'karty', hraRezim: 'cas', hraDvojic: 10,
  };
}
function normalizuj(vstup) {
  const s = vychozi(), v = vstup && typeof vstup === 'object' ? vstup : {};
  const cislo = (x, min, max, nahr) => { const n = Number(x); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : nahr; };
  const zVyctu = (x, moznosti, nahr) => (moznosti.indexOf(x) >= 0 ? x : nahr);
  const ano = (x, nahr) => (typeof x === 'boolean' ? x : nahr);
  s.naKarte = zVyctu(Number(v.naKarte), NA_KARTE, s.naKarte);
  const plnych = (s.naKarte - 1) * (s.naKarte - 1) + s.naKarte;
  s.pocetKaret = Math.round(cislo(v.pocetKaret, 0, plnych, 0));
  if (s.pocetKaret === 1) s.pocetKaret = 2;
  if (s.pocetKaret >= plnych) s.pocetKaret = 0;
  s.seminko = String(v.seminko == null || v.seminko === '' ? s.seminko : v.seminko).slice(0, 40);
  s.zdroj = zVyctu(v.zdroj, ZDROJE, s.zdroj);
  s.sada = SADY[v.sada] ? v.sada : s.sada;
  s.slova = typeof v.slova === 'string' ? v.slova.slice(0, 8000) : '';
  s.barevny = ano(v.barevny, s.barevny); s.vlastni = ano(v.vlastni, s.vlastni); s.obrKruh = ano(v.obrKruh, s.obrKruh);
  if (v.vymeny && typeof v.vymeny === 'object') Object.keys(v.vymeny).forEach(k => {
    const i = Number(k), x = v.vymeny[k];
    if (Number.isInteger(i) && i >= 0 && i < MAX_SYMBOLU && platnySymbol(x)) s.vymeny[i] = { typ: x.typ, h: x.h };
  });
  s.tvar = zVyctu(v.tvar, ['kruh', 'ctverec'], s.tvar);
  s.otaceni = ano(v.otaceni, s.otaceni); s.ruzne = ano(v.ruzne, s.ruzne);
  s.format = FORMATY[v.format] ? v.format : s.format;
  s.orientace = zVyctu(v.orientace, ['auto', 'vyska', 'sirka'], s.orientace);
  s.prumer = Math.round(cislo(v.prumer, 30, 250, s.prumer) * 10) / 10;
  s.okraj = Math.round(cislo(v.okraj, 0, 40, s.okraj) * 10) / 10;
  s.mezera = Math.round(cislo(v.mezera, 0, 30, s.mezera) * 10) / 10;
  s.obrys = zVyctu(v.obrys, ['plny', 'carkovany', 'zadny'], s.obrys);
  s.rub = ano(v.rub, s.rub);
  s.rubVzor = zVyctu(v.rubVzor, RUB_VZORY, s.rubVzor);
  s.rubBarva = RUB_BARVY[v.rubBarva] ? v.rubBarva : s.rubBarva;
  s.rubNapis = typeof v.rubNapis === 'string' ? v.rubNapis.slice(0, MAX_TEXT) : '';
  s.pravidla = ano(v.pravidla, s.pravidla);
  s.rezim = zVyctu(v.rezim, ['karty', 'tisk', 'hra'], s.rezim);
  s.hraRezim = zVyctu(v.hraRezim, ['cas', 'trenink'], s.hraRezim);
  s.hraDvojic = zVyctu(Number(v.hraDvojic), [5, 10, 20, 30], s.hraDvojic);
  return s;
}

const POSTREH = {
  RADY, NA_KARTE, MAX_SYMBOLU, OKRAJ_KARTY, MEZERA_SYMBOLU, VYSKA_RADKU, MAX_TEXT,
  teleso, balicek, spolecne, over, vyber, nerovnost, nahoda, zamichej, rozloz, sazba, sestav,
  SADY, PISMENA, ZDROJE, BARVY_TEXTU, radkySlov, klicSymbolu, vsechnaEmoji, sestavSymboly, platnySymbol, duplicity,
  FORMATY, rozvrhListu, zrcadlo, RUB_VZORY, RUB_BARVY, rubTvary, vychozi, normalizuj,
};
if (typeof module !== 'undefined' && module.exports) module.exports = POSTREH;
else root.POSTREH = POSTREH;
})(typeof window !== 'undefined' ? window : globalThis);
