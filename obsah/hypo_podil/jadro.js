/* Dělení hypotéky ve dvou – výpočetní jádro (bez DOM, běží i v node: _test/hypo_podil_test.js).

   Model: hypotéka běží jako dva dílčí úvěry vedle sebe. Kolik komu zbývá doplatit, určuje
   jediný vzorec, který se použije na začátku i po každé události:

       zbývá doplatit = cílový podíl × (vklady + hypotéka) − vlastní vklad − už splacená jistina

   Mimořádná splátka se připíše plátci ke splacené jistině, takže mu klesne, co ještě zbývá,
   a tím i jeho díl na dalších splátkách. Změna sazby ani splatnosti poměr nemění.

   Stav (to, co se ukládá, exportuje a importuje):
     { format:'hypo_podil', verze:2, jmA, jmB, vkladA, vkladB, hypo, sazba, roky, fixace,
       startMesic, startRok, cilTyp:'pul'|'vklady'|'vlastni', cilA, udalosti:[…],
       sledovany (měsíc pro Shrnutí, 0 = dnes), prodejCena, prodejNaklady, prodejZpusob:'podily'|'kapital' }
   Událost: { typ, mesic, zapnuto, pozn, … }
     mimo      – kdo:'A'|'B'|'pomer'|'pul', hodnota (Kč), nasledek:'splatka'|'doba',
                 opak (krok v měsících, 0 = jednorázově), pocet (0 = do doplacení), poplatek (Kč)
     sazba     – hodnota (% p.a.), nasledek:'splatka' (přepočet splátky) | 'doba' (stejná splátka)
     doba      – hodnota = kolik měsíců nově zbývá splácet (počítáno od měsíce události včetně)
     rozdeleni – do (měsíc včetně), hodnota = podíl osoby A na splátce v % (100 = platí vše A)   */
(function (root) {
'use strict';

const VERZE = 2;
const EPS = 0.005;
const STROP = 1320;                       // nejvýš 110 let – pojistka proti nekonečné smyčce
const TYPY = ['mimo', 'sazba', 'doba', 'rozdeleni'];
const KDO = ['A', 'B', 'pomer', 'pul'];

/* ---------- pomůcky ---------- */
const mezi = (x, a, b) => Math.min(b, Math.max(a, x));
function num(x, d) {
  const n = typeof x === 'number' ? x : parseFloat(String(x == null ? '' : x).replace(',', '.'));
  return isFinite(n) ? n : d;
}
function dosad(s, p) { return p ? s.replace(/\{(\w+)\}/g, (c, k) => (p[k] === undefined ? c : p[k])) : s; }

function anuita(P, rocni, mesicu) {
  if (P <= 0 || mesicu <= 0) return 0;
  const r = rocni / 100 / 12;
  return r === 0 ? P / mesicu : P * r / (1 - Math.pow(1 + r, -mesicu));
}
// obrácená úloha: za kolik měsíců se dluh splatí, když se platí daná splátka
function pocetMesicu(Z, rocni, platba) {
  if (Z <= EPS) return 0;
  if (platba <= 0) return Infinity;
  const r = rocni / 100 / 12;
  if (r === 0) return Math.ceil(Z / platba - 1e-9);
  if (platba <= Z * r) return Infinity;          // splátka nepokryje ani úrok
  return Math.ceil(-Math.log(1 - Z * r / platba) / Math.log(1 + r) - 1e-9);
}

/* ---------- stav ---------- */
function vychozi() {
  return { format: 'hypo_podil', verze: VERZE, jmA: 'Osoba A', jmB: 'Osoba B',
           vkladA: 1500000, vkladB: 500000, hypo: 4000000, sazba: 4.8, roky: 25, fixace: 5,
           startMesic: 0, startRok: 0, cilTyp: 'pul', cilA: 50, udalosti: [],
           sledovany: 0, prodejCena: 0, prodejNaklady: 0, prodejZpusob: 'podily' };
}
function novaUdalost(typ, mesic) {
  return normalizujUdalost({ typ, mesic,
    hodnota: typ === 'mimo' ? 200000 : typ === 'doba' ? 240 : typ === 'rozdeleni' ? 100 : 5.8 });
}
function normalizujUdalost(u) {
  u = u && typeof u === 'object' ? u : {};
  const typ = TYPY.includes(u.typ) ? u.typ : 'mimo';
  const o = { typ, mesic: mezi(Math.round(num(u.mesic, 1)), 1, 1200), zapnuto: u.zapnuto !== false,
              pozn: String(u.pozn == null ? '' : u.pozn).slice(0, 200) };
  if (typ === 'mimo') {
    o.kdo = KDO.includes(u.kdo) ? u.kdo : 'A';
    o.hodnota = Math.max(0, num(u.hodnota, 0));
    o.nasledek = (u.nasledek === 'doba' || u.zkratit === true) ? 'doba' : 'splatka';   // zkratit = formát v1
    o.opak = mezi(Math.round(num(u.opak, 0)), 0, 120);
    o.pocet = mezi(Math.round(num(u.pocet, 0)), 0, 1200);
    o.poplatek = Math.max(0, num(u.poplatek, 0));
  } else if (typ === 'sazba') {
    o.hodnota = mezi(num(u.hodnota, 0), 0, 100);
    o.nasledek = u.nasledek === 'doba' ? 'doba' : 'splatka';
  } else if (typ === 'doba') {
    o.hodnota = mezi(Math.round(num(u.hodnota, 12)), 1, 720);
  } else {
    o.do = mezi(Math.round(num(u.do, o.mesic + 11)), o.mesic, 1200);
    o.hodnota = mezi(num(u.hodnota, 100), 0, 100);
  }
  return o;
}
// Z čehokoli (starý záznam v1, import, odkaz) udělá úplný a bezpečný stav.
function normalizuj(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Data nemají očekávaný tvar.');
  const d = vychozi(), s = vychozi();
  const text = (x, vych) => { const t = String(x == null ? '' : x).trim().slice(0, 40); return t || vych; };
  s.jmA = text(o.jmA, d.jmA); s.jmB = text(o.jmB, d.jmB);
  s.vkladA = Math.max(0, num(o.vkladA, d.vkladA));
  s.vkladB = Math.max(0, num(o.vkladB, d.vkladB));
  s.hypo = Math.max(0, num(o.hypo, d.hypo));
  s.sazba = mezi(num(o.sazba, d.sazba), 0, 100);
  s.roky = mezi(num(o.roky, d.roky), 1 / 12, 50);
  s.fixace = mezi(num(o.fixace, o.verze ? d.fixace : 0), 0, 50);      // starý záznam fixaci neznal
  s.startMesic = mezi(Math.round(num(o.startMesic, 0)), 0, 12);
  s.startRok = Math.round(num(o.startRok, 0));
  if (s.startRok < 1950 || s.startRok > 2200 || !s.startMesic) { s.startMesic = 0; s.startRok = 0; }
  s.cilTyp = ['pul', 'vklady', 'vlastni'].includes(o.cilTyp) ? o.cilTyp : 'pul';
  s.cilA = mezi(num(o.cilA, 50), 0, 100);
  s.udalosti = Array.isArray(o.udalosti) ? o.udalosti.slice(0, 500).map(normalizujUdalost) : [];
  s.sledovany = mezi(Math.round(num(o.sledovany, 0)), 0, 1200);          // 0 = dnešek (podle data první splátky)
  s.prodejCena = Math.max(0, num(o.prodejCena, 0));
  s.prodejNaklady = Math.max(0, num(o.prodejNaklady, 0));
  s.prodejZpusob = o.prodejZpusob === 'kapital' ? 'kapital' : 'podily';
  return s;
}
// Soubor JSON: { format, verze, ulozeno, stav, varianty:[{nazev, stav}] }; přijme i holý stav (v1 i v2).
function zeSouboru(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Soubor neobsahuje data této stránky.');
  const holy = o.stav && typeof o.stav === 'object' ? o.stav : o;
  if (!('hypo' in holy) && !('vkladA' in holy) && !('udalosti' in holy))
    throw new Error('Soubor neobsahuje data této stránky.');
  const varianty = [];
  (Array.isArray(o.varianty) ? o.varianty : []).slice(0, 50).forEach(v => {
    try { varianty.push({ nazev: String(v.nazev || 'Varianta').slice(0, 60), stav: normalizuj(v.stav) }); } catch (e) {}
  });
  return { stav: normalizuj(holy), varianty };
}
function doSouboru(stav, varianty) {
  return { format: 'hypo_podil', verze: VERZE, ulozeno: new Date().toISOString(), stav: normalizuj(stav),
           varianty: (varianty || []).map(v => ({ nazev: v.nazev, stav: normalizuj(v.stav) })) };
}

function vstupy(stav) {
  const vA = stav.vkladA, vB = stav.vkladB, H = stav.hypo;
  const C = vA + vB + H;
  let cil = stav.cilA / 100;
  if (stav.cilTyp === 'pul') cil = 0.5;
  else if (stav.cilTyp === 'vklady') cil = (vA + vB) > 0 ? vA / (vA + vB) : 0.5;
  cil = mezi(cil, 0, 1);
  return { vA, vB, H, sazba: stav.sazba, n: mezi(Math.round(stav.roky * 12), 1, 600), C, cil, typ: stav.cilTyp };
}

/* ---------- kalendář ---------- */
// měsíc splácení (1 = první splátka) → { rok, mesic }, nebo null, když není zadaný začátek
function datum(stav, m) {
  if (!stav.startMesic || !stav.startRok) return null;
  const k = stav.startRok * 12 + stav.startMesic - 1 + (m - 1);
  return { rok: Math.floor(k / 12), mesic: k % 12 + 1 };
}
function popisDatum(stav, m) { const d = datum(stav, m); return d ? d.mesic + '/' + d.rok : ''; }
function mesicZDatumu(stav, rok, mes) {
  if (!stav.startMesic || !stav.startRok) return NaN;
  return rok * 12 + mes - 1 - (stav.startRok * 12 + stav.startMesic - 1) + 1;
}
// „24“, „5/2028“, „05.2028“, „2028-05“, „15. 5. 2028“, „2028-05-15“ → měsíc splácení (NaN = nejde určit)
function parsujKdy(text, stav) {
  const s = String(text == null ? '' : text).trim().replace(/\s+/g, '');
  let m;
  if (/^\d{1,4}$/.test(s) && +s <= 1200) return +s >= 1 ? +s : NaN;
  if ((m = s.match(/^(\d{1,2})[\/.\-](\d{4})$/))) return datumNaMesic(stav, +m[2], +m[1]);
  if ((m = s.match(/^(\d{4})[\/.\-](\d{1,2})(?:[\/.\-]\d{1,2})?$/))) return datumNaMesic(stav, +m[1], +m[2]);
  if ((m = s.match(/^\d{1,2}[\/.](\d{1,2})[\/.](\d{4})$/))) return datumNaMesic(stav, +m[2], +m[1]);
  return NaN;
}
function datumNaMesic(stav, rok, mes) {
  if (mes < 1 || mes > 12) return NaN;
  const k = mesicZDatumu(stav, rok, mes);
  return k >= 1 && k <= 1200 ? k : NaN;
}

/* ---------- simulace ---------- */
// Rozvine opakované splátky na jednotlivé výskyty a seřadí je: v jednom měsíci nejdřív
// sazba, pak splatnost, pak mimořádné splátky (ty se počítají už s novou sazbou).
function rozvin(udalosti, volby) {
  const atomy = [], rozsahy = [], poradi = { sazba: 0, doba: 1, mimo: 2 };
  udalosti.forEach((u, i) => {
    if (!u.zapnuto || i === volby.vynechat) return;
    if (u.typ === 'rozdeleni') { rozsahy.push({ od: u.mesic, do: u.do, x: u.hodnota / 100, i }); return; }
    if (u.typ === 'mimo') {
      if (volby.bezMimo) return;
      const krok = u.opak > 0 ? u.opak : 0;
      const kolik = krok ? (u.pocet > 0 ? u.pocet : Infinity) : 1;
      for (let k = 0, m = u.mesic; k < kolik && m <= STROP; k++, m += krok || 1) atomy.push({ mesic: m, u, i, p: 2 });
      return;
    }
    atomy.push({ mesic: u.mesic, u, i, p: poradi[u.typ] });
  });
  atomy.sort((a, b) => a.mesic - b.mesic || a.p - b.p || a.i - b.i);
  return { atomy, rozsahy };
}

function simuluj(stav, volby) {
  volby = volby || {};
  const v = vstupy(stav);
  const varovani = [];
  let dA = v.cil * v.C - v.vA;          // kolik ještě zbývá doplatit osobě A
  let dB = (1 - v.cil) * v.C - v.vB;
  if (dA < 0) { varovani.push('A'); dA = 0; dB = v.H; }
  if (dB < 0) { varovani.push('B'); dB = 0; dA = v.H; }
  const startA = dA, startB = dB;

  let sazba = v.sazba;
  let konecPlan = v.n;                  // měsíc, ve kterém má být podle plánu doplaceno
  let plA = anuita(dA, sazba, v.n), plB = anuita(dB, sazba, v.n);
  const spl0A = plA, spl0B = plB;
  const nula = () => ({ jist: 0, urok: 0, mimo: 0, poplatky: 0, splatky: 0, navic: 0 });
  const st = { A: nula(), B: nula() };
  const { atomy, rozsahy } = rozvin(stav.udalosti, volby);
  const log = stav.udalosti.map(() => null);
  const radky = [{ m: 0, sazba, plA, plB, zA: 0, zB: 0, uA: 0, uB: 0, jA: 0, jB: 0, mA: 0, mB: 0, fA: 0, fB: 0,
                   dA, dB, eqA: v.vA, eqB: v.vB, sA: (plA + plB) > 0 ? plA / (plA + plB) : v.cil }];
  let ai = 0, mesic = 0, chyba = null;

  const snimek = () => ({ plA, plB, konec: konecPlan, dA, dB, sazba });
  // Rozdělí zbývající dluh Z mezi oba stejným vzorcem jako na začátku.
  function rozdel(Z) {
    const novA = mezi(v.cil * v.C - v.vA - st.A.jist, 0, Z);
    dA = novA; dB = Z - novA;
  }
  // drzCelk = platí se dál stejná celková částka a místo splátky se změní doba.
  // Jinak se splátka přepočítá na zbytek plánované doby.
  function prerozdel(Z, drzCelk) {
    rozdel(Z);
    if (drzCelk) {
      const celk = plA + plB;
      plA = Z > EPS ? celk * dA / Z : 0; plB = Z > EPS ? celk * dB / Z : 0;
      const kolik = pocetMesicu(Z, sazba, celk);
      if (isFinite(kolik)) konecPlan = mesic - 1 + kolik;
    } else {
      const zbyva = Math.max(1, konecPlan - mesic + 1);
      plA = anuita(dA, sazba, zbyva); plB = anuita(dB, sazba, zbyva);
    }
  }
  function zapis(a, pred, castka, cA, cB, pop, nouze) {
    let z = log[a.i];
    if (!z) z = log[a.i] = { mesic, pocet: 0, castka: 0, castkaA: 0, castkaB: 0, poplatek: 0, pred, po: null, posledni: mesic, nouze: false };
    z.pocet++; z.castka += castka; z.castkaA += cA; z.castkaB += cB; z.poplatek += pop;
    z.po = snimek(); z.posledni = mesic; if (nouze) z.nouze = true;
  }

  while (dA + dB > EPS && mesic < STROP) {
    mesic++;
    let mA = 0, mB = 0, fA = 0, fB = 0;
    while (ai < atomy.length && atomy[ai].mesic <= mesic) {
      const a = atomy[ai++], u = a.u, Z = dA + dB, pred = snimek();
      if (Z <= EPS) break;
      if (u.typ === 'sazba') {
        // banka po konci fixace běžně přepočítá splátku na zbytek doby; volba „doba“
        // nechá splátku být a posune konec – když by nepokryla ani úrok, přepočítá se
        let nouze = false;
        if (u.nasledek === 'doba') {
          const kolik = pocetMesicu(Z, u.hodnota, plA + plB);
          sazba = u.hodnota;
          if (isFinite(kolik) && mesic - 1 + kolik <= STROP) prerozdel(Z, true);
          else { nouze = true; prerozdel(Z, false); }
        } else { sazba = u.hodnota; prerozdel(Z, false); }
        zapis(a, pred, 0, 0, 0, 0, nouze);
      } else if (u.typ === 'doba') {
        konecPlan = mesic - 1 + u.hodnota;
        prerozdel(Z, false);
        zapis(a, pred, 0, 0, 0, 0, false);
      } else {
        const castka = Math.min(u.hodnota, Z);
        if (castka <= 0) continue;
        let cA = u.kdo === 'A' ? castka : u.kdo === 'B' ? 0 : u.kdo === 'pul' ? castka / 2 : castka * dA / Z;
        const cB = castka - cA;
        // splátka se připíše plátci: umoří jistinu a sníží mu, co ještě zbývá doplatit
        st.A.mimo += cA; st.A.jist += cA; st.B.mimo += cB; st.B.jist += cB;
        const pA = u.poplatek * cA / castka, pB = u.poplatek - pA;
        st.A.poplatky += pA; st.B.poplatky += pB;
        mA += cA; mB += cB; fA += pA; fB += pB;
        prerozdel(Math.max(0, Z - castka), u.nasledek === 'doba');
        zapis(a, pred, castka, cA, cB, u.poplatek, false);
      }
    }

    const r = sazba / 100 / 12;
    let zA = 0, zB = 0, uA = 0, uB = 0, jA = 0, jB = 0, zobA = plA, zobB = plB;
    let ov = null;
    for (const q of rozsahy) if (mesic >= q.od && mesic <= q.do) ov = q;      // platí poslední zadaný
    if (!ov) {
      for (const k of ['A', 'B']) {
        const d = k === 'A' ? dA : dB;
        if (d <= EPS) continue;
        const u = d * r;
        let platba = Math.min(k === 'A' ? plA : plB, d + u);
        if (platba <= u + EPS) { chyba = 'urok'; platba = u + d / Math.max(1, v.n); }
        const j = platba - u;
        if (k === 'A') { dA = Math.max(0, d - j); zA = platba; uA = u; jA = j; }
        else           { dB = Math.max(0, d - j); zB = platba; uB = u; jB = j; }
      }
    } else if (dA + dB > EPS) {
      // Dočasně jiné rozdělení: společnou splátku platí každý zadaným dílem a stejným dílem
      // se mu připíše i umořená jistina. Kdo platí víc, doplácí si tím svůj podíl dopředu.
      const Z = dA + dB, U = Z * r, celk = plA + plB, pred = snimek();
      let pl = Math.min(celk, Z + U);
      if (pl <= U + EPS) { chyba = 'urok'; pl = U + Z / Math.max(1, v.n); }
      const J = pl - U, x = ov.x;
      const nomA = Math.min(plA, dA + dA * r), nomB = Math.min(plB, dB + dB * r);
      zA = x * pl; zB = pl - zA; uA = x * U; uB = U - uA; jA = x * J; jB = J - jA;
      st.A.navic += zA - nomA; st.B.navic += zB - nomB;
      zobA = x * celk; zobB = celk - zobA;
      // nový zbytek se rozdělí vzorcem už se započtenou jistinou tohoto měsíce (přičte se níž)
      const Zn = Math.max(0, Z - J);
      const novA = mezi(v.cil * v.C - v.vA - st.A.jist - jA, 0, Zn);
      dA = novA; dB = Zn - novA;
      plA = Zn > EPS ? celk * dA / Zn : 0; plB = Zn > EPS ? celk * dB / Zn : 0;
      let z = log[ov.i];
      if (!z) z = log[ov.i] = { mesic, pocet: 0, castka: 0, castkaA: 0, castkaB: 0, poplatek: 0, pred, po: null, posledni: mesic, nouze: false };
      z.pocet++; z.castkaA += zA - nomA; z.posledni = mesic; z.po = snimek();
    }
    st.A.urok += uA; st.A.jist += jA; st.A.splatky += zA;
    st.B.urok += uB; st.B.jist += jB; st.B.splatky += zB;

    const eqA = v.vA + st.A.jist, eqB = v.vB + st.B.jist;
    const pred = radky[radky.length - 1];
    radky.push({ m: mesic, sazba, plA: zobA, plB: zobB, zA, zB, uA, uB, jA, jB, mA, mB, fA, fB, dA, dB, eqA, eqB,
                 sA: (zobA + zobB) > EPS ? zobA / (zobA + zobB) : pred.sA });
  }
  if (dA + dB > EPS) chyba = chyba || 'strop';

  // úseky se stejnou splátkou (pro tabulku „poměr splátek v čase“)
  const useky = [];
  for (let i = 1; i < radky.length; i++) {
    const x = radky[i], u = useky[useky.length - 1];
    if (u && Math.abs(u.plA - x.plA) < EPS && Math.abs(u.plB - x.plB) < EPS && u.sazba === x.sazba) u.do = x.m;
    else useky.push({ od: x.m, do: x.m, plA: x.plA, plB: x.plB, sazba: x.sazba });
  }
  // roční souhrny (roky splácení, ne kalendářní)
  const roky = [];
  for (let i = 1; i < radky.length; i++) {
    const x = radky[i];
    let y = roky[roky.length - 1];
    if (!y || (x.m - 1) % 12 === 0) roky.push(y = { rok: Math.ceil(x.m / 12), od: x.m, do: x.m, zA: 0, zB: 0, mA: 0, mB: 0, uA: 0, uB: 0, fA: 0, fB: 0 });
    y.do = x.m; y.zA += x.zA; y.zB += x.zB; y.mA += x.mA; y.mB += x.mB; y.uA += x.uA; y.uB += x.uB; y.fA += x.fA; y.fB += x.fB;
    y.dA = x.dA; y.dB = x.dB; y.sazba = x.sazba;
    y.podil = (x.eqA + x.eqB) > 0 ? x.eqA / (x.eqA + x.eqB) * 100 : 50;
  }
  const eqA = v.vA + st.A.jist, eqB = v.vB + st.B.jist;
  return { v, st, radky, roky, useky, mesic, chyba, varovani, log, startA, startB, spl0A, spl0B, eqA, eqB,
           urok: st.A.urok + st.B.urok, mimo: st.A.mimo + st.B.mimo, poplatky: st.A.poplatky + st.B.poplatky,
           podilA: (eqA + eqB) > 0 ? eqA / (eqA + eqB) * 100 : 50 };
}

// Co přinesla každá mimořádná splátka zvlášť: o kolik by bez ní byly vyšší úroky a delší splácení.
function dopady(stav, r) {
  r = r || simuluj(stav);
  return stav.udalosti.map((u, i) => {
    if (u.typ !== 'mimo' || !u.zapnuto || !r.log[i]) return null;
    const bez = simuluj(stav, { vynechat: i });
    return { uspora: bez.urok - r.urok, usporaA: bez.st.A.urok - r.st.A.urok, usporaB: bez.st.B.urok - r.st.B.urok,
             mesicu: bez.mesic - r.mesic };
  });
}

// Roky splácení, ve kterých mimořádné splátky přesáhly daný díl původní výše úvěru.
function nadLimit(stav, r, podil) {
  const lim = stav.hypo * (podil === undefined ? 0.25 : podil);
  if (lim <= 0) return [];
  return r.roky.filter(y => y.mA + y.mB > lim + EPS)
    .map(y => ({ rok: y.rok, castka: y.mA + y.mB, pct: (y.mA + y.mB) / stav.hypo * 100 }));
}

// Zátěžový test: co udělá se splátkou jiná sazba od daného měsíce (typicky po konci fixace).
function zatez(stav, mesicOd, sazby) {
  const zaklad = Object.assign({}, stav, {
    udalosti: stav.udalosti.filter(u => !(u.typ === 'sazba' && u.zapnuto && u.mesic >= mesicOd)) });
  return sazby.map(s => {
    const st2 = Object.assign({}, zaklad, { udalosti: zaklad.udalosti.concat([normalizujUdalost({ typ: 'sazba', mesic: mesicOd, hodnota: s })]) });
    const r = simuluj(st2);
    const x = r.radky[mesicOd];
    return { sazba: s, plA: x ? x.plA : 0, plB: x ? x.plB : 0, urok: r.urok, mesic: r.mesic, plati: !!x };
  });
}

/* ---------- stav k měsíci, vypořádání, plánování ---------- */
// Měsíc splácení, do kterého spadá dané datum (může vyjít < 1 i za koncem); null bez data první splátky.
function dnesMesic(stav, d) {
  if (!stav.startMesic || !stav.startRok) return null;
  d = d || new Date();
  return mesicZDatumu(stav, d.getFullYear(), d.getMonth() + 1);
}
// Stav po splátce v měsíci m: zůstatky, co kdo dosud zaplatil, podíly, nejbližší událost.
function stavK(stav, r, m) {
  const posl = r.radky.length - 1;
  m = mezi(Math.round(m) || 0, 0, Math.max(0, posl));
  const x = r.radky[m], dalsi = r.radky[m + 1] || null;
  const nula = () => ({ splatky: 0, urok: 0, mimo: 0, poplatky: 0 });
  const z = { A: nula(), B: nula() };
  for (let i = 1; i <= m; i++) {
    const q = r.radky[i];
    z.A.splatky += q.zA; z.A.urok += q.uA; z.A.mimo += q.mA; z.A.poplatky += q.fA;
    z.B.splatky += q.zB; z.B.urok += q.uB; z.B.mimo += q.mB; z.B.poplatky += q.fB;
  }
  const Z = x.dA + x.dB, H = stav.hypo;
  const plati = m >= 1 ? x : (dalsi || x);                    // splátka platná v tomto měsíci (před začátkem ta první)
  let udalost = null;
  stav.udalosti.forEach((u, i) => { if (u.zapnuto && u.mesic > m && u.mesic <= posl && (!udalost || u.mesic < udalost.mesic)) udalost = { i, mesic: u.mesic, typ: u.typ }; });
  return { m, hotovo: m >= posl, konec: posl, zbyvaMesicu: posl - m, sazba: plati.sazba,
           dA: x.dA, dB: x.dB, Z, splacenoPct: H > 0 ? mezi((H - Z) / H * 100, 0, 100) : 100,
           plA: plati.plA, plB: plati.plB, pristi: dalsi && m >= 1 ? { plA: dalsi.plA, plB: dalsi.plB } : null,
           zaplaceno: z, jistA: x.eqA - stav.vkladA, jistB: x.eqB - stav.vkladB, eqA: x.eqA, eqB: x.eqB,
           podilA: (x.eqA + x.eqB) > 0 ? x.eqA / (x.eqA + x.eqB) * 100 : 50, udalost };
}
// Vypořádání při prodeji nebo rozchodu k měsíci m. Z ceny se odečtou náklady a doplatí banka; zbytek se dělí:
//   'podily'  – každý dostane zpět vložený kapitál a zhodnocení se dělí podle konečných podílů (jak mají být v katastru)
//   'kapital' – celý zbytek se dělí v poměru dosud vloženého kapitálu (kdo má zatím víc vloženo, bere i větší díl zhodnocení)
function vyporadani(stav, r, m, volby) {
  volby = volby || {};
  const k = stavK(stav, r, m), v = r.v;
  const cena = Math.max(0, num(volby.cena, 0)), naklady = Math.max(0, num(volby.naklady, 0));
  const cista = cena - naklady, kRozdeleni = cista - k.Z, zhodnoceni = cista - v.C;
  const pA = r.podilA / 100, kap = k.eqA + k.eqB;
  let A;
  if (volby.zpusob === 'kapital') A = kap > EPS ? kRozdeleni * k.eqA / kap : kRozdeleni * pA;
  else A = k.eqA + pA * zhodnoceni;
  const B = kRozdeleni - A;
  return { m: k.m, cena, naklady, cista, dluh: k.Z, kRozdeleni, zhodnoceni, eqA: k.eqA, eqB: k.eqB,
           A, B, zhodA: A - k.eqA, zhodB: B - k.eqB, podilA: kRozdeleni !== 0 ? A / kRozdeleni * 100 : pA * 100,
           platne: cena > 0, ztrata: kRozdeleni < 0 };
}
// Hledání cíle. druh 'doba': kolik platit měsíčně navíc od měsíce `od`, aby bylo doplaceno nejpozději v měsíci `cil`.
// druh 'splatka': jak velká jednorázová splátka v měsíci `od` srazí splátku bance nejvýš na `cil` Kč.
// Vrací { stav:'ok'|'splneno'|'nelze'|'pozde', castka, ted, po, udalost, uspora, r }.
function hledejCil(stav, o) {
  const zaklad = simuluj(stav), od = mezi(Math.round(o.od) || 1, 1, 1200), doba = o.druh === 'doba';
  const cil = doba ? Math.round(o.cil) : +o.cil;
  if (od > zaklad.mesic) return { stav: 'pozde', konec: zaklad.mesic };
  const kdo = KDO.includes(o.kdo) ? o.kdo : 'pomer';
  const sUd = X => Object.assign({}, stav, { udalosti: stav.udalosti.concat([normalizujUdalost(doba
    ? { typ: 'mimo', mesic: od, kdo, hodnota: X, opak: 1, pocet: 0, nasledek: 'doba' }
    : { typ: 'mimo', mesic: od, kdo, hodnota: X, nasledek: 'splatka' })]) });
  const mira = r => (doba ? r.mesic : (r.radky[od] ? r.radky[od].plA + r.radky[od].plB : 0));
  const ted = mira(zaklad);
  if (!(cil >= 0) || isNaN(cil)) return { stav: 'nelze', ted };
  if (ted <= cil + (doba ? 0 : EPS)) return { stav: 'splneno', ted };
  const max = zaklad.radky[od - 1].dA + zaklad.radky[od - 1].dB;
  if ((doba && cil < od) || mira(simuluj(sUd(max))) > cil + (doba ? 0 : EPS)) return { stav: 'nelze', ted, nejdriv: od };
  let lo = 0, hi = max;
  for (let i = 0; i < 50 && hi - lo > 0.5; i++) {
    const mid = (lo + hi) / 2;
    if (mira(simuluj(sUd(mid))) <= cil + (doba ? 0 : EPS)) hi = mid; else lo = mid;
  }
  const krok = doba ? (hi < 1000 ? 10 : 100) : (hi < 20000 ? 100 : 1000);       // zaokrouhlit nahoru na „hezkou“ částku
  const castka = Math.min(Math.ceil(max), Math.ceil(hi / krok) * krok);
  const s2 = sUd(castka), r = simuluj(s2);
  return { stav: 'ok', castka, ted, po: mira(r), udalost: s2.udalosti[s2.udalosti.length - 1], uspora: zaklad.urok - r.urok,
           celkem: r.mimo - zaklad.mimo, konec: r.mesic, konecPred: zaklad.mesic, r };
}
// Mimořádná splátka, nebo spořit? Obě cesty se porovnají ke konci splácení: buď se částka uloží na spoření
// s daným úrokem (% ročně, už po zdanění), nebo se dá na hypotéku (nižší splátka) a každý měsíc se spoří to,
// oč je splátka nižší. Při stejné sazbě hypotéky a spoření vyjdou obě cesty nastejno.
function splatkaNeboSporeni(stav, o) {
  const zaklad = simuluj(stav), m = mezi(Math.round(o.mesic) || 1, 1, 1200);
  if (m > zaklad.mesic) return { stav: 'pozde', konec: zaklad.mesic };
  const kdo = KDO.includes(o.kdo) ? o.kdo : 'pomer';
  const s2 = Object.assign({}, stav, { udalosti: stav.udalosti.concat([normalizujUdalost({ typ: 'mimo', mesic: m, kdo, hodnota: Math.max(0, num(o.castka, 0)), nasledek: 'splatka' })]) });
  const r = simuluj(s2), zz = r.log[s2.udalosti.length - 1], X = zz ? zz.castka : 0;
  const T = Math.max(zaklad.mesic, r.mesic), q = Math.max(0, num(o.urok, 0)) / 100 / 12;
  // O kolik se v měsíci t zaplatí bance míň – zvlášť řádná splátka (platí se na konci měsíce) a ostatní mimořádné
  // splátky (počítají se před úrokem měsíce, tedy o měsíc dřív); jinak by se obě cesty při stejném úroku rozešly.
  const radek = (res, t) => res.radky[t] || { zA: 0, zB: 0, mA: 0, mB: 0 };
  let wSplatka = 0, usetreno = 0;
  for (let t = m; t <= T; t++) {
    const x0 = radek(zaklad, t), x1 = radek(r, t);
    const dz = x0.zA + x0.zB - x1.zA - x1.zB, dm = x0.mA + x0.mB - (x1.mA + x1.mB - (t === m ? X : 0));
    wSplatka += dz * Math.pow(1 + q, T - t) + dm * Math.pow(1 + q, T - t + 1); usetreno += dz + dm;
  }
  const wSporeni = X * Math.pow(1 + q, T - m + 1);
  return { stav: 'ok', castka: X, mesic: m, konec: T, wSplatka, wSporeni, rozdil: wSplatka - wSporeni,
           usporaUroku: zaklad.urok - r.urok, usetrenoNaSplatkach: usetreno, vynosSporeni: wSporeni - X,
           sazbaHypo: zaklad.radky[m] ? zaklad.radky[m].sazba : stav.sazba, udalost: s2.udalosti[s2.udalosti.length - 1] };
}

/* ---------- CSV ---------- */
// Číslo z textu: desetinná čárka i tečka, mezery, „Kč“, „%“. castka = smí obsahovat oddělovače tisíců.
function cislo(x, castka) {
  if (typeof x === 'number') return x;
  let s = String(x == null ? '' : x).replace(/\s/g, '').replace(/(Kč|CZK|%|,-)$/i, '');
  if (!s) return NaN;
  const c = s.lastIndexOf(','), t = s.lastIndexOf('.');
  if (c >= 0 && t >= 0) s = c > t ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = (castka && /^-?\d{1,3}(,\d{3})+$/.test(s)) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (t >= 0 && castka && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}
// Rozebere CSV na pole polí. Oddělovač (; , tabulátor) pozná z prvního řádku, zvládá uvozovky, BOM, CRLF.
function csvCti(text) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const prvni = text.split(/\r?\n/, 1)[0] || '';
  const pocet = z => { let n = 0, uv = false; for (const ch of prvni) { if (ch === '"') uv = !uv; else if (ch === z && !uv) n++; } return n; };
  const sep = [';', '\t', ','].map(z => [z, pocet(z)]).sort((a, b) => b[1] - a[1])[0];
  const odd = sep[1] > 0 ? sep[0] : ';';
  const radky = [];
  let radek = [], bunka = '', uv = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (uv) {
      if (ch === '"') { if (text[i + 1] === '"') { bunka += '"'; i++; } else uv = false; }
      else bunka += ch;
    } else if (ch === '"') uv = true;
    else if (ch === odd) { radek.push(bunka); bunka = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      radek.push(bunka); bunka = ''; radky.push(radek); radek = [];
    } else bunka += ch;
  }
  if (bunka !== '' || radek.length) { radek.push(bunka); radky.push(radek); }
  return radky.filter(r => r.some(b => b.trim() !== ''));
}
// volby: sep (výchozí „;“), carka (desetinná čárka, výchozí ano), bom (výchozí ano – kvůli Excelu)
function csvPis(radky, volby) {
  volby = volby || {};
  const sep = volby.sep || ';', carka = volby.carka !== false;
  const bunka = x => {
    if (typeof x === 'number') { const s = String(Math.round(x * 100) / 100); return carka ? s.replace('.', ',') : s; }
    const s = String(x == null ? '' : x);
    return /["\r\n]/.test(s) || s.includes(sep) || (!carka && s.includes(',')) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return (volby.bom === false ? '' : '\uFEFF') + radky.map(r => r.map(bunka).join(sep)).join('\r\n') + '\r\n';
}

const CSV_SLOUPCE = ['mesic', 'datum', 'typ', 'kdo', 'hodnota', 'nasledek', 'opakovani', 'pocet', 'do_mesice', 'poplatek', 'zapnuto', 'poznamka'];
const bezDia = s => String(s == null ? '' : s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\-]+/g, '_');
const CSV_ALIAS = {
  mesic: ['mesic', 'month', 'mesic_splaceni'], datum: ['datum', 'date', 'kdy'], typ: ['typ', 'type', 'druh', 'udalost'],
  kdo: ['kdo', 'who', 'platce', 'kdo_plati', 'osoba'], hodnota: ['hodnota', 'castka', 'sazba', 'amount', 'value', 'castka_/_sazba'],
  nasledek: ['nasledek', 'effect', 'ucinek'], opakovani: ['opakovani', 'opak', 'repeat', 'kazdych_mesicu'],
  pocet: ['pocet', 'count', 'kolikrat'], do_mesice: ['do_mesice', 'do', 'until'], poplatek: ['poplatek', 'fee'],
  zapnuto: ['zapnuto', 'enabled', 'aktivni'], poznamka: ['poznamka', 'pozn', 'note', 'popis'] };
const CSV_TYP = { mimo: 'mimo', mimoradna: 'mimo', mimoradna_splatka: 'mimo', extra: 'mimo', splatka: 'mimo', '': 'mimo',
  sazba: 'sazba', zmena_sazby: 'sazba', rate: 'sazba', urok: 'sazba', fixace: 'sazba', refixace: 'sazba',
  doba: 'doba', splatnost: 'doba', zmena_splatnosti: 'doba', term: 'doba',
  rozdeleni: 'rozdeleni', jine_rozdeleni: 'rozdeleni', split: 'rozdeleni' };
const CSV_OPAK = { '': 0, ne: 0, jednorazove: 0, jednou: 0, mesicne: 1, kazdy_mesic: 1, ctvrtletne: 3, pololetne: 6, rocne: 12, kazdy_rok: 12 };

function udalostiDoCsv(stav, volby) {
  const radky = [CSV_SLOUPCE.slice()];
  stav.udalosti.forEach(u => {
    radky.push([u.mesic, popisDatum(stav, u.mesic), u.typ, u.typ === 'mimo' ? u.kdo : '', u.hodnota,
      u.typ === 'mimo' || u.typ === 'sazba' ? u.nasledek : '', u.typ === 'mimo' ? u.opak : '', u.typ === 'mimo' ? u.pocet : '',
      u.typ === 'rozdeleni' ? u.do : '', u.typ === 'mimo' ? u.poplatek : '', u.zapnuto ? 1 : 0, u.pozn]);
  });
  return csvPis(radky, volby);
}
// Vrací { udalosti, chyby:[{ radek, text }] }. t = překladová funkce (text, parametry).
function udalostiZCsv(text, stav, t) {
  t = t || dosad;
  const radky = csvCti(text), udalosti = [], chyby = [];
  if (!radky.length) return { udalosti, chyby: [{ radek: 0, text: t('Soubor je prázdný.') }] };
  // hlavička = první řádek, ve kterém je známý název sloupce; jinak pořadí jako v exportu
  const najdi = b => Object.keys(CSV_ALIAS).find(k => CSV_ALIAS[k].includes(bezDia(b)));
  let sloupce = CSV_SLOUPCE, od = 0;
  if (radky[0].some(b => najdi(b))) { sloupce = radky[0].map(b => najdi(b) || null); od = 1; }
  else if (radky[0].length <= 2) sloupce = ['mesic', 'hodnota'];
  const jmA = bezDia(stav.jmA), jmB = bezDia(stav.jmB);
  for (let i = od; i < radky.length; i++) {
    const b = {};
    sloupce.forEach((s, k) => { if (s && radky[i][k] !== undefined && b[s] === undefined) b[s] = radky[i][k].trim(); });
    const cisloRadku = i + 1, zle = (txt, p) => chyby.push({ radek: cisloRadku, text: t(txt, p) });
    let mesic = parsujKdy(b.mesic, stav);
    if (isNaN(mesic) && b.datum) mesic = parsujKdy(b.datum, stav);
    if (isNaN(mesic)) {
      const co = b.mesic || b.datum || '';
      zle(/\d{4}/.test(co) && !stav.startRok ? 'datum „{co}“ nejde převést na měsíc splácení – vyplňte nejdřív měsíc a rok první splátky'
                                             : 'nerozumím údaji o měsíci „{co}“', { co });
      continue;
    }
    const typ = CSV_TYP[bezDia(b.typ)];
    if (!typ) { zle('neznámý typ události „{co}“', { co: b.typ }); continue; }
    const hodnota = cislo(b.hodnota, typ === 'mimo');
    if (isNaN(hodnota) || hodnota < 0) { zle('chybí částka nebo sazba („{co}“)', { co: b.hodnota || '' }); continue; }
    const u = { typ, mesic, hodnota, pozn: b.poznamka || '' };
    if (b.zapnuto !== undefined && /^(0|ne|no|false|n)$/i.test(b.zapnuto)) u.zapnuto = false;
    const nas = bezDia(b.nasledek);
    u.nasledek = /doba|kratsi|stejna/.test(nas) ? 'doba' : 'splatka';
    if (typ === 'mimo') {
      const kdo = bezDia(b.kdo);
      u.kdo = kdo === 'b' || (kdo && kdo === jmB) ? 'B' : /pomer|oba|spolecne/.test(kdo) ? 'pomer' : /pul|napul|half/.test(kdo) ? 'pul'
            : (kdo === '' || kdo === 'a' || kdo === jmA) ? 'A' : null;
      if (!u.kdo) { zle('nevím, kdo platí („{co}“) – použijte A, B, pomer nebo pul', { co: b.kdo }); continue; }
      const op = bezDia(b.opakovani);
      u.opak = op in CSV_OPAK ? CSV_OPAK[op] : cislo(b.opakovani);
      if (isNaN(u.opak)) { zle('nerozumím opakování „{co}“', { co: b.opakovani }); continue; }
      u.pocet = b.pocet ? cislo(b.pocet) : 0;
      u.poplatek = b.poplatek ? cislo(b.poplatek, true) : 0;
    } else if (typ === 'rozdeleni') {
      const d = b.do_mesice ? parsujKdy(b.do_mesice, stav) : mesic + 11;
      if (isNaN(d)) { zle('nerozumím údaji o měsíci „{co}“', { co: b.do_mesice }); continue; }
      u.do = d;
    }
    udalosti.push(normalizujUdalost(u));
  }
  return { udalosti, chyby };
}

const VZOR_CSV = [CSV_SLOUPCE,
  [24, '', 'mimo', 'A', 200000, 'splatka', 0, 0, '', 0, 1, 'dědictví'],
  [13, '', 'mimo', 'B', 2000, 'doba', 1, 0, '', 0, 1, 'měsíčně navíc do doplacení'],
  [61, '', 'sazba', '', 5.9, 'splatka', '', '', '', '', 1, 'konec fixace'],
  [37, '', 'rozdeleni', '', 100, '', '', '', 48, '', 1, 'rodičovská – vše platí A']];

// Umořovací plán jako tabulka (pole polí, první řádek hlavička). t = překlad hlaviček.
function planMesice(r, stav, t) {
  t = t || dosad;
  const A = stav.jmA, B = stav.jmB;
  const out = [[t('Měsíc'), t('Datum'), t('Sazba %'),
    t('Splátka {kdo}', { kdo: A }), t('Úrok {kdo}', { kdo: A }), t('Jistina {kdo}', { kdo: A }), t('Mimořádná splátka {kdo}', { kdo: A }), t('Zůstatek {kdo}', { kdo: A }),
    t('Splátka {kdo}', { kdo: B }), t('Úrok {kdo}', { kdo: B }), t('Jistina {kdo}', { kdo: B }), t('Mimořádná splátka {kdo}', { kdo: B }), t('Zůstatek {kdo}', { kdo: B }),
    t('Splátka celkem'), t('Zůstatek celkem'), t('Podíl {kdo} na splátce %', { kdo: A }), t('Podíl {kdo} na nemovitosti %', { kdo: A })]];
  r.radky.slice(1).forEach(x => out.push([x.m, popisDatum(stav, x.m), x.sazba, x.zA, x.uA, x.jA, x.mA, x.dA, x.zB, x.uB, x.jB, x.mB, x.dB,
    x.zA + x.zB, x.dA + x.dB, x.sA * 100, (x.eqA + x.eqB) > 0 ? x.eqA / (x.eqA + x.eqB) * 100 : 50]));
  return out;
}
function planRoky(r, stav, t) {
  t = t || dosad;
  const A = stav.jmA, B = stav.jmB;
  const out = [[t('Rok'), t('Měsíce'), t('Sazba %'),
    t('Splátky {kdo}', { kdo: A }), t('Mimořádné splátky {kdo}', { kdo: A }), t('Úroky {kdo}', { kdo: A }), t('Zůstatek {kdo}', { kdo: A }),
    t('Splátky {kdo}', { kdo: B }), t('Mimořádné splátky {kdo}', { kdo: B }), t('Úroky {kdo}', { kdo: B }), t('Zůstatek {kdo}', { kdo: B }),
    t('Podíl {kdo} na nemovitosti %', { kdo: A })]];
  r.roky.forEach(y => out.push([y.rok, y.od + '–' + y.do, y.sazba, y.zA, y.mA, y.uA, y.dA, y.zB, y.mB, y.uB, y.dB, y.podil]));
  return out;
}

const HYPO = { VERZE, EPS, TYPY, anuita, pocetMesicu, vychozi, novaUdalost, normalizuj, normalizujUdalost, zeSouboru, doSouboru,
  vstupy, datum, popisDatum, mesicZDatumu, datumNaMesic, parsujKdy, simuluj, dopady, nadLimit, zatez,
  dnesMesic, stavK, vyporadani, hledejCil, splatkaNeboSporeni,
  cislo, csvCti, csvPis, udalostiDoCsv, udalostiZCsv, VZOR_CSV, CSV_SLOUPCE, planMesice, planRoky };
if (typeof module !== 'undefined' && module.exports) module.exports = HYPO;
else root.HYPO = HYPO;
})(typeof window !== 'undefined' ? window : globalThis);
