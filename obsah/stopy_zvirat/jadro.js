/* ============================================================
   stopy_zvirat/jadro.js – určování stop, stopní dráhy, měření na fotce, vývoz deníku (bez DOM)

   urci(vstup)  → { kandidati: [{druh, vaha, podil, shoda, duvody: [{s: 'ano'|'cast'|'ne', t}]}], zaver, dvojice, udaju }
     vstup.stav = 'cely' (nebo nic) | 'castecny' | 'rozmazany', vstup.chybi = ['predek', 'zadek', 'bok', 'prst']:
     u neúplné stopy jsou míry a počet prstů jen spodní mez, co není vidět, nic neznamená, a výsledek je vždy
     jen seznam možností (kandidat.mozny), nikdy „pravděpodobné“
   napovi(vstup, o) → otázky, které seznam nejvíc zkrátí
   draha(druh, typ, o) → stopy na dráze v mm (s = dopředu, t = doprava)
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const D = uzel ? require('./druhy.js') : window.STOPY_DRUHY, R0 = uzel ? require('./rady.js') : window.STOPY_RADY;
  const desetinna = !uzel && window.I18N && !/^cs/.test(I18N.locale || 'cs') ? '.' : ',';   // eslint-disable-line no-undef
  const cislo = (x, m = 1) => { const k = Math.round(x * 10 ** m) / 10 ** m; return desetinna === '.' ? String(k) : String(k).replace('.', ','); };
  const rozsah = r => r ? (r[0] === r[1] ? cislo(r[0]) : cislo(r[0]) + '–' + cislo(r[1])) : '';

  /* ---------- určování ---------- */
  const TVARY = { kopyto: 'kopýtka (spárky)', mozoly: 'mozoly prstů a dlaně', ruka: 'dlouhé prsty jako ručka', zajic: 'chlupatá tlapka bez dlaňového mozolu', ptak: 'ptačí noha' };
  /** Doplňkové otázky podle tvaru otisku: [popisek, {hodnota: [volba, věta]}] */
  const ZNAKY = {
    prostredni: ['Prostřední prsty', { pred: ['celé před krajními', 'prostřední prsty jsou celé před krajními'], prekryv: ['vedle krajních, překrývají se', 'prostřední a krajní prsty se překrývají'], nesoumerne: ['jeden je víc vpředu', 'jeden z prostředních prstů je víc vpředu'], srostle: ['bříška vzadu srostlá', 'bříška prostředních prstů jsou vzadu srostlá'], vejir: ['vějíř', 'prsty jsou vějířovitě rozevřené'], rada: ['všechny skoro v řadě', 'prsty jsou skoro v jedné řadě'] }],
    patky: ['Patky (bříška vzadu)', { tretina: ['do třetiny stopy', 'patky sahají asi do třetiny'], pulka: ['skoro do poloviny', 'patky sahají skoro do poloviny'], slabe: ['nezřetelné', 'patky jsou nezřetelné'] }],
    sparky: ['Spárky k sobě', { sevrene: ['sevřené', 'spárky jsou sevřené'], vpredu: ['rozevřené vpředu', 'spárky jsou vpředu rozevřené'], cele: ['mezera po celé délce', 'mezi spárky je mezera po celé délce'], jedno: ['jedno kulaté kopyto', 'kopyto je v jednom kuse'] }],
    uhel: ['Rozevření prstů', { uzke: ['úzké, sevřené', 'prsty jsou sevřené dopředu'], stredni: ['střední (asi 45°)', 'prsty svírají střední úhel'], siroke: ['široké (60° a víc)', 'prsty jsou široce rozevřené'], dvadva: ['dva dopředu, dva dozadu', 'dva prsty míří dopředu a dva dozadu'] }],
  };
  /** Znaky, které se s ničím nepletou: nedělené kopyto má jen kůň, prsty dva a dva jen sovy. */
  const TVRDE = { jedno: 0.02, dvadva: 0.06 };
  const STAV = { cely: 'celá a čitelná', castecny: 'kus chybí', rozmazany: 'rozmazaná' };
  const CHYBI = { predek: 'předek', zadek: 'zadek', bok: 'bok', prst: 'některý prst' };
  // co se s čím splete, když je otisk nejasný
  const BLIZKE = { 'mozoly-ruka': 0.22, 'mozoly-zajic': 0.18, 'ruka-zajic': 0.12, 'mozoly-kopyto': 0.02, 'ruka-ptak': 0.02 };
  // u neúplného otisku se tvar splete snáz
  const BLIZKE_CAST = { 'mozoly-ruka': 0.45, 'mozoly-zajic': 0.45, 'ruka-zajic': 0.3 };
  const blizkost = (a, b) => a === b ? 1 : BLIZKE[a + '-' + b] || BLIZKE[b + '-' + a] || 0.01;
  /** Druh dráhy, kterou vidí člověk ↔ dráhy druhů. */
  const DRAHA_TYP = {
    carovani: 'cara', klus: 'cara', chuze: 'dve', chuze_pes: 'dve', chuze_medved: 'dve', chuze_jezevec: 'dve', chuze_jezek: 'dve', krecek: 'dve', hrabos: 'dve', mys_chuze: 'dve', bobr: 'dve', krtek: 'dve', nutrie: 'dve', ondatra: 'dve',
    dvojice: 'pary', chuze_myval: 'pary', skok2: 'pary', skok_cval: 'ctverice', skok_vydra: 'ctverice', cval: 'ctverice', cval_kopyt: 'ctverice', zajic: 'tvarT', zajic_utek: 'tvarT', veverka: 'ctverice', mys_skok: 'ctverice',
    ptak_chuze: 'cara', ptak_kratce: 'cara', kachna: 'dve', ptak_skok: 'pary',
  };
  const DRAHY_POPIS = { cara: 'stopy v jedné linii', dve: 'dvě řady stop střídavě', pary: 'dvojice stop vedle sebe', ctverice: 'skupiny po čtyřech', tvarT: 'skupiny ve tvaru T' };

  /** Vyčistí zadání z úložiště: nechá jen známé údaje se známými hodnotami, zbytek zahodí. */
  function cistyVstup(v) {
    const o = {}, C = { tvar: Object.keys(TVARY), drapy: ['ano', 'ne'], blana: ['ano', 'ne'], paspark: ['ano', 'ne'], noha: ['p', 'z'], palec: ['dlouhy', 'tecka', 'ne'], krokTyp: ['krok', 'sousedni', 'skok'], draha: Object.keys(DRAHY_POPIS), kde: D.PROSTREDI.map(p => p[0]), podklad: ['snih', 'tani'], obdobi: R0.OBDOBI.map(p => p[0]), stav: ['castecny', 'rozmazany'] };
    if (!v || typeof v !== 'object' || Array.isArray(v)) return o;
    for (const k in ZNAKY) C[k] = Object.keys(ZNAKY[k][1]);
    for (const k in C) if (C[k].includes(v[k])) o[k] = v[k];
    for (const k of ['delka', 'sirka', 'krok', 'rozkrok']) if (typeof v[k] === 'number' && v[k] < 1000 && (v[k] > 0 || k === 'rozkrok' && v[k] === 0)) o[k] = v[k];
    if ([1, 2, 3, 4, 5].includes(v.prsty)) o.prsty = v.prsty;
    if (o.stav === 'castecny' && Array.isArray(v.chybi)) { const c = Object.keys(CHYBI).filter(k => v.chybi.includes(k)); if (c.length) o.chybi = c; }
    return o;
  }

  /** Jak dobře hodnota sedí do rozsahu: 1 uvnitř, mimo klesá podle poměrné vzdálenosti. */
  function vRozsahu(v, r, sig) { const d = v < r[0] ? Math.log(r[0] / v) : v > r[1] ? Math.log(v / r[1]) : 0; return Math.exp(-0.5 * (d / sig) ** 2); }
  /** Široký rozsah (pes 2,5–12 cm) říká o velikosti málo, proto má menší váhu. */
  const hustota = r => Math.sqrt(0.35 / (Math.log(r[1] / r[0]) + 0.35));
  const stupen = f => f > 0.75 ? 'ano' : f > 0.25 ? 'cast' : 'ne', stupenMiry = g => g === 1 ? 'ano' : g > 0.25 ? 'cast' : 'ne';   // míra mimo rozsah zdroje nikdy nedostane fajfku

  function velikost(d, v, sig) {   // nejlepší z přední a zadní stopy → {f, vaha, duvody}
    // nohu, kterou zdroje neměří (přední u kuny lesní, křečka…), nelze srovnávat s mírami té druhé: bere se volný odhad z kresby a menší váha
    const nohy = d.kresba.z ? (v.noha ? [v.noha] : ['p', 'z']) : ['p'];
    let nej = null;
    for (const n of nohy) {
      const q = d[n], jina = v.noha === 'z' && !d.kresba.z, s = jina ? sig * 1.8 : sig, V = []; let f = 1, w = 1;
      const jm = !d.kresba.z ? '' : n === 'p' ? 'přední' : 'zadní';
      if (!q) {
        for (const [nazev, x, k] of [['délka', v.delka, d.kresba[n][0]], ['šířka', v.sirka, d.kresba[n][1]]]) {
          if (!(x > 0)) continue; const g = vRozsahu(x, [k * 0.85, k * 1.15], sig * 1.5); f *= 0.9 * g; w *= 0.6 * g;
          V.push({ s: g > 0.4 ? 'cast' : 'ne', f: Math.min(0.8, g), t: `${nazev} ${cislo(x)} cm: ${jm} stopu zdroje neměří, podle kresby ${g > 0.4 ? 'může sedět' : 'nesedí'}` });
        }
        if (!nej || w > nej.w) nej = { f, w, V, n }; continue;
      }
      for (const [klic, nazev, x] of [['l', 'délka', v.delka], ['s', 'šířka', v.sirka]]) {
        if (!(x > 0)) continue;
        if (!q[klic]) {   // šířku zdroj nemá: porovná se jen hrubě podle poměru stran na kresbě (délka v rozsahu druhu)
          const k = d.kresba[n], pom = k[1] / k[0], g = vRozsahu(x, [q.l[0] * pom, q.l[1] * pom], 0.22) * (v.delka > 0 ? vRozsahu(x / v.delka, [pom * 0.88, pom * 1.14], 0.2) : 1);
          V.push({ s: g > 0.6 ? 'cast' : stupen(g), f: Math.min(0.8, g), t: g > 0.4 ? 'spolehlivou šířku stopy zdroje neuvádějí, podle tvaru může sedět' : 'spolehlivou šířku stopy zdroje neuvádějí, podle tvaru nesedí' }); w *= 0.75 * g; f *= 0.9 * g; continue;
        }
        const g = vRozsahu(x, q[klic], s); f *= g; w *= g * hustota(q[klic]);
        const kde = rozsah(q[klic]) + ' cm' + (jm ? ', ' + jm + ' stopa' : '');
        V.push({ s: stupenMiry(g), f: g, t: g === 1 ? `${nazev} ${cislo(x)} cm sedí (${kde})` : g > 0.25 ? `${nazev} ${cislo(x)} cm je těsně mimo (${kde})` : x < q[klic][0] ? `${nazev} ${cislo(x)} cm je málo (${kde})` : `${nazev} ${cislo(x)} cm je moc (${kde})` });
      }
      if (jina) V.push({ s: 'cast', f: 0.8, t: 'zadní stopu zdroje nerozlišují, porovnáno s přední' });
      if (!nej || w > nej.w) nej = { f, w, V, n };
    }
    return nej;
  }

  /** Neúplná stopa: naměřený kus se musí do stopy druhu vejít (spodní mez), rozmazaná smí být i o něco větší. */
  function velikostCasti(d, v, sig) {
    // i noha, kterou zdroje neměří (přední u křečka, kuny lesní…), je možná: vezme se hrubý odhad z kresby
    const nohy = d.kresba.z ? (v.noha ? [v.noha] : ['p', 'z']) : ['p'], chybi = v.chybi && v.chybi.length ? v.chybi : v.stav === 'castecny' ? ['predek', 'zadek', 'bok', 'prst'] : [], sm = v.stav === 'rozmazany' ? 0.3 : sig;
    const mez = { l: chybi.some(x => x !== 'bok'), s: chybi.some(x => x !== 'predek' && x !== 'zadek') || chybi.length > 0 };   // když chybí předek nebo zadek, nejširší místo mohlo být právě tam
    let nej = null;
    for (const n of nohy) {
      const q = d[n] || { l: [d.kresba[n][0] * 0.8, d.kresba[n][0] * 1.2], s: null, odhad: 1 }, V = [], jm = !d.kresba.z || !d.p && d.tvar === 'kopyto' ? '' : n === 'p' ? 'přední' : 'zadní'; let f = 1, w = 1;
      for (const [klic, nazev, x] of [['l', 'délka', v.delka], ['s', 'šířka', v.sirka]]) {
        if (!(x > 0)) continue;
        const pom = d.kresba[n][1] / d.kresba[n][0], R = q[klic] || [q.l[0] * pom * 0.85, q.l[1] * pom * 1.15], odh = !q[klic] || !!q.odhad, s = odh ? sm * 2 : sm, kde = rozsah(R) + ' cm' + (jm ? ', ' + jm + ' stopa' : '');
        const g = x > R[1] ? Math.exp(-0.5 * (Math.log(x / R[1]) / s) ** 2) : mez[klic] ? 1 : vRozsahu(x, R, s);
        f *= g; w *= g * (x < R[0] && mez[klic] ? Math.max(0.3, Math.sqrt(x / R[0])) : 1) * hustota(R);   // čím menší kus stopy, tím méně pravděpodobné, ale možné
        V.push({ s: odh && g > 0.75 ? 'cast' : stupen(g), f: g, t: odh ? (g > 0.4 ? `${nazev} ${cislo(x)} cm: míru zdroje neuvádějí, podle tvaru může sedět` : `${nazev} ${cislo(x)} cm: míru zdroje neuvádějí, podle tvaru je moc`) : x > R[1] ? (g > 0.4 ? `${nazev} ${cislo(x)} cm je o málo víc než celá stopa (${kde})` : `${nazev} ${cislo(x)} cm je víc než celá stopa (${kde})`) : x < R[0] ? (mez[klic] ? `kus dlouhý ${cislo(x)} cm se do stopy vejde (${kde})`.replace('dlouhý', klic === 's' ? 'široký' : 'dlouhý') : `${nazev} ${cislo(x)} cm je málo (${kde})`) : `${nazev} ${cislo(x)} cm sedí (${kde})` });
      }
      if (!nej || w > nej.w) nej = { f, w, V, n };
    }
    return nej;
  }

  function urci(v) {
    const cast = v.stav === 'castecny' || v.stav === 'rozmazany';
    const sig = v.podklad === 'tani' ? 0.2 : v.podklad === 'snih' ? 0.13 : 0.09, K = [];
    let udaju = 0; for (const k of ['delka', 'sirka', 'krok']) if (v[k] > 0) udaju++; if (typeof v.rozkrok === 'number') udaju++;   // rozkrok 0 = čárování
    for (const k of ['tvar', 'prsty', 'drapy', 'blana', 'paspark', 'draha', 'kde', 'prostredni', 'patky', 'sparky', 'uhel', 'palec', 'obdobi']) if (v[k] != null && v[k] !== '') udaju++;
    for (const d of D.DRUHY) {
      let w = 1; const F = [], R = [];
      const dej = (f, t, s) => { w *= f; F.push(f); R.push({ s: s || stupen(f), f, t }); };
      if (v.tvar) { const f = cast && v.tvar !== d.tvar ? BLIZKE_CAST[v.tvar + '-' + d.tvar] || BLIZKE_CAST[d.tvar + '-' + v.tvar] || blizkost(v.tvar, d.tvar) : blizkost(v.tvar, d.tvar); if (f === 1) dej(1, `tvar otisku: ${TVARY[d.tvar]}`); else dej(f, `má jiný tvar otisku: ${TVARY[d.tvar]}`); }
      const vel = v.delka > 0 || v.sirka > 0 ? (cast ? velikostCasti : velikost)(d, v, sig) : null;
      if (vel) { w *= Math.max(vel.w, 1e-6); for (const x of vel.V) { F.push(x.f); R.push(x); } }
      const noha = v.noha || (vel && vel.n) || null;
      if (v.prsty && cast) {   // vidět mohou být jen některé prsty
        const m = d.tvar === 'ptak' ? (d.palec === 'ne' ? 3 : 4) : v.noha ? d.prsty[v.noha] : Math.max(d.prsty.p, d.prsty.z), x = v.prsty;
        if (x > m) dej(0.02, `má jen ${m === 1 ? 'jedno kopyto' : m + ' prsty'}, vidět je jich ${x}`); else dej(1, x === m ? `${x} prsty v otisku sedí` : `má ${m} prstů, ${x} z nich mohou být vidět`);
      } else if (v.prsty) {
        const N = [...new Set(d.tvar === 'ptak' ? [d.prsty.p] : v.noha ? [d.prsty[v.noha]] : [d.prsty.p, d.prsty.z])], x = v.prsty;
        if (N.includes(x)) dej(1, `${x} prsty v otisku sedí`);
        else if (d.tvar === 'ptak' && d.palec === 'tecka' && x === 4 || d.tvar === 'ptak' && d.palec === 'dlouhy' && x === 3) dej(0.4, 'zadní prst se někdy neotiskne, jindy je vidět jen jako tečka');
        else if (d.tvar === 'ptak' && d.palec === 'kratky' && x === 3) dej(0.65, 'zadní prst se někdy neotiskne');
        else if (d.prsty.p === 5 && x === 4 && d.skupina === 'lasicovite' && d.id !== 'jezevec') dej(0.4, 'má pět prstů, ale pátý se často neotiskne');
        else if (N[0] === 5 && x === 4) dej(0.2, 'má pět prstů; čtyři jen při neúplném otisku');
        else dej(0.02, `má ${N.join(' nebo ')} prsty, ne ${x}`);
      }
      if (v.drapy === 'ano') { if (d.drapy === 'ano') dej(1, 'drápy se otiskují'); else dej(d.drapy === 'zridka' ? 0.12 : 0.05, d.drapy === 'zridka' ? 'drápy zatahuje, otisknou se jen výjimečně' : 'drápy nemá'); }
      if (v.drapy === 'ne' && cast) { if (d.drapy !== 'ano') dej(1, 'otisk bez drápů odpovídá'); else dej(v.stav === 'rozmazany' || !v.chybi || !v.chybi.length || v.chybi.includes('predek') ? 0.9 : 0.5, 'drápy má, ale u neúplného otisku mohou chybět'); }
      else if (v.drapy === 'ne') { if (d.drapy === 'ano') dej(d.tvar === 'ptak' ? 0.7 : 0.28, 'drápy obvykle otiskuje; na tvrdé zemi mohou chybět'); else dej(1, 'otisk bez drápů odpovídá'); }
      if (v.blana === 'ano') { if (d.blana) dej(1, d.laloky ? 'na prstech má plovací laloky' : 'má plovací blánu'); else dej(0.04, 'plovací blánu nemá'); }
      if (v.blana === 'ne' && d.blana && !cast) dej(d.tvar === 'ptak' ? 0.25 : 0.7, d.tvar === 'ptak' ? 'blána bývá v otisku vidět' : 'plovací blána se otiskne jen v měkkém bahně');
      if (v.paspark === 'ano' && d.tvar === 'kopyto') { if (d.paspark) dej(1, 'paspárky otiskuje skoro vždy'); else if (d.bezPaspark) dej(0.02, 'paspárky nemá'); else dej(0.35, 'paspárky otiskne jen v hlubokém terénu nebo v běhu'); }
      if (v.paspark === 'ne' && d.tvar === 'kopyto' && cast) dej(1, 'chybějící paspárky u neúplného otisku nic neznamenají');
      else if (v.paspark === 'ne' && d.tvar === 'kopyto') { if (d.paspark) dej(0.15, 'paspárky by měly být vidět'); else dej(1, 'bez paspárků odpovídá'); }
      for (const klic of ['prostredni', 'patky', 'sparky', 'uhel']) if (v[klic] && d.znak && d.znak[klic]) {
        const ma = [].concat(d.znak[klic]); if (ma[0] === v[klic]) dej(1, ZNAKY[klic][1][v[klic]][1] + ' – odpovídá'); else if (ma.includes(v[klic])) dej(0.7, ZNAKY[klic][1][v[klic]][1] + ' – někdy');
        else if (TVRDE[v[klic]] || TVRDE[ma[0]] && !ma.includes(v[klic]) && ma.length === 1) dej(cast ? 0.3 : TVRDE[v[klic]] || TVRDE[ma[0]], 'čekal bych: ' + ZNAKY[klic][1][ma[0]][1]);
        else dej(cast ? 0.5 : 0.25, 'čekal bych: ' + ZNAKY[klic][1][ma[0]][1]);
      }
      if (v.palec && d.tvar === 'ptak') {
        const T = { dlouhy: { dlouhy: 1, kratky: 0.45, tecka: 0.15, ne: 0.04 }, tecka: { dlouhy: 0.2, kratky: 0.8, tecka: 1, ne: 0.4 }, ne: { dlouhy: 0.2, kratky: 0.5, tecka: 0.7, ne: 1 } }, f = cast ? Math.max(T[v.palec][d.palec], v.palec === 'dlouhy' ? 0 : 0.7) : T[v.palec][d.palec];
        dej(f, { dlouhy: 'zadní prst má dlouhý', kratky: 'zadní prst má krátký, ale zřetelný', tecka: 'zadní prst otiskne nanejvýš jako tečku', ne: 'zadní prst neotiskuje' }[d.palec]);
      }
      if (v.krok > 0 && d.krok) {
        const skok = d.krok.typ === 'skok', V = v.krokTyp === 'skok' ? 'skok' : 'krok';
        if (skok !== (V === 'skok')) dej(0.55, skok ? 'obvykle skáče, krok nesrovnávám' : 'obvykle chodí, skok nesrovnávám');
        else {
          const x = v.krok * (v.krokTyp === 'sousedni' && !skok ? 2 : 1), r = d.krok.nejasne ? [d.krok.cm[0], d.krok.cm[1] * (skok ? 1 : 2)] : d.krok.cm, g = Math.max(d.krok.nejasne ? 0.35 : 0.05, vRozsahu(x, r, 0.22)), kde = rozsah(r) + ' cm';
          dej(g, skok ? (g === 1 ? `délka skoku ${cislo(x)} cm sedí (${kde})` : g > 0.75 ? `délka skoku ${cislo(x)} cm je těsně mimo (${kde})` : `délka skoku ${cislo(x)} cm nesedí (${kde})`) : g === 1 ? `délka kroku ${cislo(x)} cm sedí (${kde})` : g > 0.75 ? `délka kroku ${cislo(x)} cm je těsně mimo (${kde})` : `délka kroku ${cislo(x)} cm nesedí (${kde})`, stupenMiry(g)); w *= hustota(r);
        }
      }
      if (v.rozkrok >= 0 && v.rozkrok !== '' && v.rozkrok != null && d.rozkrok) {
        const r = d.rozkrok.cm, o = v.rozkrok < r[0] ? r[0] - v.rozkrok : v.rozkrok > r[1] ? v.rozkrok - r[1] : 0, g = Math.max(0.08, Math.exp(-0.5 * (o / (1 + 0.3 * r[1])) ** 2));
        dej(g, g === 1 ? `rozkrok ${cislo(v.rozkrok)} cm sedí (${rozsah(r)} cm)` : g > 0.75 ? `rozkrok ${cislo(v.rozkrok)} cm je těsně mimo (${rozsah(r)} cm)` : `rozkrok ${cislo(v.rozkrok)} cm nesedí (${rozsah(r)} cm)`, stupenMiry(g));
      }
      if (v.draha) { const ma = d.drahy.some(x => DRAHA_TYP[x] === v.draha), hl = DRAHA_TYP[d.drahy[0]] === v.draha; if (hl) dej(1, `obvyklá dráha: ${DRAHY_POPIS[v.draha]}`); else if (ma) dej(0.6, `takovou dráhu dělá jen někdy: ${DRAHY_POPIS[v.draha]}`); else dej(0.12, `dráhu většinou nedělá takovou: ${DRAHY_POPIS[v.draha]}`); }
      if (v.kde) { if (d.kde.includes(v.kde) || v.kde === 'pastvina' && d.kde.includes('pole')) dej(1, 'v tomto prostředí žije'); else dej(0.35, 'v tomto prostředí ho najdete zřídka'); }
      if (v.obdobi && R0.SEZONA[d.id] && R0.SEZONA[d.id][v.obdobi]) { const q = R0.SEZONA[d.id][v.obdobi]; dej(q[0], q[1]); }
      w *= [1, 0.75, 0.4, 0.15][d.vzacny];
      if (d.vzacny >= 2) R.push({ s: 'cast', f: 0.5, t: d.hojny ? 'zvíře je hojné, ale stopy na povrchu nechává zřídka' : d.vzacny === 3 ? 'u nás velmi vzácný nebo jen zatoulaný' : 'u nás vzácný, jen v některých oblastech' });
      if (d.pozor) R.push({ s: 'cast', f: 0.55, t: d.pozor });
      const shoda = F.length ? Math.exp(F.reduce((a, f) => a + Math.log(Math.max(f, 1e-4)), 0) / F.length) : 0;
      K.push({ druh: d, id: d.id, vaha: w, shoda, nejhorsi: Math.min(1, ...F), mira: (vel ? vel.f : 1) * (v.tvar && v.tvar !== d.tvar ? 0 : 1), duvody: R.sort((a, b) => a.f - b.f), noha: noha || 'p' });
      const k = K[K.length - 1]; k.mozny = k.nejhorsi >= 0.12;
    }
    K.sort((a, b) => b.vaha - a.vaha);
    const S = K.reduce((a, k) => a + k.vaha, 0) || 1; for (const k of K) k.podil = k.vaha / S;
    // závěr: přiznat, co se ze zadání poznat nedá
    let zaver = 'vice', dvojice = null; const a = K[0], b = K[1];
    if (udaju < 2) zaver = 'malo';
    else if (cast) zaver = K.some(k => k.mozny) ? 'neuplna' : 'nic';
    else if (a.nejhorsi < 0.12) zaver = 'nic';
    else {
      for (const [P, text] of D.NEROZLISITELNE) { if (!P.includes(a.id)) continue; const j = K.find(k => k.id === P.find(x => x !== a.id)); if (j.mira > 0.25 || j.mira > 0.1 && j.nejhorsi >= 0.12 && j.shoda > 0.55 * a.shoda) dvojice = { ids: P, text }; }
      if (dvojice) zaver = 'dvojice'; else if (udaju >= 4 && a.podil > 0.6 && a.podil > 3 * b.podil) zaver = 'pravdepodobne';
    }
    return { kandidati: K, zaver, dvojice, udaju, neuplna: cast, moznych: K.filter(k => k.mozny).length };
  }

  /* ---------- co nejvíc napoví ---------- */
  /** Nejobvyklejší odpověď druhu na otázku; null = otázka se ho netýká nebo ji zdroje neznají. */
  function typicky(d, k, noha) {
    if (k === 'drapy') return d.drapy === 'ano' ? 'ano' : 'ne'; if (k === 'prsty') return d.tvar === 'kopyto' ? null : d.prsty[noha] || d.prsty.p;
    if (k === 'paspark') return d.tvar === 'kopyto' ? (d.paspark ? 'ano' : 'ne') : null; if (k === 'blana') return d.blana ? 'ano' : 'ne';
    if (k === 'palec') return d.tvar === 'ptak' ? (d.palec === 'kratky' ? 'tecka' : d.palec) : null; if (k === 'draha') return DRAHA_TYP[d.drahy[0]];
    return d.znak && d.znak[k] ? [].concat(d.znak[k])[0] : null;
  }
  const OTAZKY = { drapy: 'jestli jsou vidět drápy', prsty: 'počet prstů', paspark: 'jestli jsou za spárky paspárky', blana: 'plovací blána', palec: 'zadní prst', draha: 'jak stopy leží za sebou (dráha)', prostredni: 'poloha prostředních prstů', patky: 'délka patek', sparky: 'jak jsou spárky k sobě', uhel: 'rozevření prstů' };
  const entropie = P => { const s = P.reduce((a, x) => a + x, 0); let h = 0; for (const p of P) if (p > 0) h -= p / s * Math.log2(p / s); return h; };
  /** Nezodpovězené otázky podle toho, o kolik bitů v průměru zúží výběr: [{klic, zisk, t}]. */
  function napovi(v, o) {
    o = o || urci(v); const S = o.kandidati.reduce((a, k) => a + k.vaha, 0); if (!(S > 0)) return [];
    const h0 = entropie(o.kandidati.map(k => k.vaha)), V = [];
    for (const k of Object.keys(OTAZKY)) {
      if (v[k] != null && v[k] !== '') continue;
      if (v.tvar && (k === 'paspark' || k === 'patky' || k === 'sparky') !== (v.tvar === 'kopyto') && k !== 'draha' || (k === 'palec' || k === 'uhel') && v.tvar !== 'ptak' || k === 'prostredni' && v.tvar !== 'mozoly' || !v.tvar && k !== 'draha' || v.tvar === 'zajic' && k !== 'draha' && k !== 'drapy') continue;
      const G = new Map(); let zna = 0; for (const c of o.kandidati) { const a = typicky(c.druh, k, c.noha); if (a == null) continue; zna += c.vaha; G.set(a, (G.get(a) || 0) + c.vaha); }
      if (G.size < 2 || zna < S * 0.5) continue; let h = 0; for (const [a, p] of G) h += p / zna * entropie(urci(Object.assign({}, v, { [k]: a })).kandidati.map(c => c.vaha));
      if (h0 - h > 0.08) V.push({ klic: k, zisk: h0 - h, t: OTAZKY[k] });
    }
    return V.sort((a, b) => b.zisk - a.zisk);
  }

  /* ---------- stopní dráhy ---------- */
  const DRAHY = {
    chuze: 'Chůze', chuze_pes: 'Chůze psa', chuze_medved: 'Chůze', chuze_jezevec: 'Chůze', chuze_myval: 'Chůze (dvojice)', chuze_jezek: 'Chůze', carovani: 'Čárování', klus: 'Klus', cval: 'Cval', cval_kopyt: 'Rychlý běh',
    dvojice: 'Chůze po dvojicích', skok2: 'Skok (dvojice stop)', skok_cval: 'Rychlý skok', skok_vydra: 'Skok se stopou ocasu', zajic: 'Hopkání', zajic_utek: 'Útěk', veverka: 'Skoky', mys_chuze: 'Běh', mys_skok: 'Skoky', hrabos: 'Běh', krecek: 'Chůze',
    krtek: 'Lezení po povrchu', bobr: 'Chůze (ocas zahlazuje)', nutrie: 'Chůze', ondatra: 'Chůze', ptak_chuze: 'Chůze', ptak_kratce: 'Krátké kroky', ptak_skok: 'Poskakování', kachna: 'Kolébavá chůze',
  };
  const DRAHY_VYSVETLENI = {
    chuze: 'Zadní noha dopadá do otisku přední nebo těsně za něj, stopy se střídají ve dvou řadách.', chuze_pes: 'Dvě řady stop s rozkrokem, dráha se vlní a pes odbíhá.', chuze_medved: 'Zadní stopa zčásti přišlápne přední téže strany, špičky míří dovnitř.', chuze_jezevec: 'Krátký krok, špičky míří dovnitř, zadní stopa překrývá přední.',
    chuze_myval: 'Zadní stopa leží vždy vedle přední stopy opačné strany.', chuze_jezek: 'Krátké střídavé kroky, zadní stopa zčásti překrývá přední.', carovani: 'Všechny stopy v jedné linii: zadní noha šlape přesně do otisku přední.', klus: 'Stopy skoro v jedné linii, zadní dopadá do přední nebo kousek před ni.',
    cval: 'Všechny čtyři stopy blízko u sebe, pak mezera; zadní dopadají před přední.', cval_kopyt: 'Spárky rozevřené, čtveřice stop a dlouhá mezera; zadní nohy před předními.', dvojice: 'Zadní stopa skoro dostihne přední, vznikají dvojice blízko sebe.', skok2: 'Zadní nohy dopadnou do otisků předních: dvojice stop, jedna o kousek vpředu.',
    skok_cval: 'Tři nebo čtyři stopy ve skupině, mezi skupinami dlouhá mezera.', skok_vydra: 'Šikmá čtveřice stop, ve sněhu rýha po ocase a těle.', zajic: 'Dvě přední stopy za sebou vzadu, dvě velké zadní vedle sebe vpředu. Zvíře běží směrem k velkým stopám.', zajic_utek: 'Skupina se protáhne a skoky měří metry.',
    veverka: 'Přední nohy vedle sebe vzadu, větší zadní před nimi a dál od sebe.', mys_chuze: 'Střídavé stopy s rýhou po ocase.', mys_skok: 'Čtveřice stop, uprostřed rýha po dlouhém ocase.', hrabos: 'Husté střídavé stopy bez rýhy po ocase.', krecek: 'Střídavé stopy bez rýhy po ocase.',
    krtek: 'Stopy po obou stranách široké rýhy, kterou ve sněhu nebo hlíně udělá tělo.', bobr: 'Zadní stopa přikryje přední a široký ocas většinu otisků zahladí.', nutrie: 'Střídavé stopy a úzká rýha po oblém ocase.', ondatra: 'Střídavé stopy a vlnovka po zploštělém ocase.', ptak_chuze: 'Stopy se střídají skoro v přímce.', ptak_kratce: 'Velmi krátké kroky, stopy skoro na sebe navazují.', ptak_skok: 'Obě nohy vedle sebe.', kachna: 'Špičky míří dovnitř, stopy se střídají do vlnovky.',
  };
  /** Délka cyklu (téže nohy) nebo skoku v mm + zda je z dat. */
  function delkaCyklu(d) {
    const L = (d.kresba.z || d.kresba.p)[0] * 10;
    if (!d.krok) return { S: L * (d.tvar === 'ptak' ? 4.2 : 6), zdroj: false };
    const [a, b] = d.krok.cm, m = b / a > 2.5 ? Math.sqrt(a * b) : (a + b) / 2;
    return { S: m * 10 * (d.krok.typ === 'krok' && d.krok.nejasne ? 2 : 1), zdroj: true };
  }
  function draha(d, typ, o = {}) {
    typ = typ || d.drahy[0];
    const lp = d.kresba.p[0] * 10, lz = (d.kresba.z || d.kresba.p)[0] * 10, sz = (d.kresba.z || d.kresba.p)[1] * 10, ma = delkaCyklu(d), n = o.cyklu || 3;
    let S = ma.S, W = d.rozkrok ? (d.rozkrok.cm[0] + d.rozkrok.cm[1]) / 2 * 10 : d.tvar === 'ptak' ? sz * 0.55 : sz * 1.4;
    const V = [], ocas = []; let ocasSirka = 0, ocasVlna = 0;
    const ven = d.tvar === 'kopyto' ? 7 : 3, dej = (noha, strana, s, t, u = 0) => V.push({ noha, strana, s, t: strana === 'L' ? -t : t, uhel: strana === 'L' ? -u : u, konc: strana + (noha === 'z' ? 'Z' : 'P') });   // u > 0 = špička ven, konc = končetina (LP, PP, LZ, PZ) pro chuze.js
    const zadnou = q => ({ konc: q.strana + 'Z' });   // druh, u kterého zdroje zadní stopu nekreslí zvlášť: tatáž kresba, ale zadní noha
    const skoci = d.krok && d.krok.typ === 'skok';
    if (skoci && ['chuze', 'klus', 'cval'].includes(typ)) S = Math.max(lz * 5, S * 0.7);
    const stridave = (posun, u, w = W, uz = u) => { for (let i = 0; i < n; i++) for (const [q, st] of [[0, 'L'], [0.5, 'P']]) { const s = (i + q) * S; dej('p', st, s, w / 2, u); if (posun != null && d.kresba.z) dej('z', st, s + posun, w / 2, uz); } };
    switch (typ) {
      case 'chuze': case 'chuze_pes': stridave(typ === 'chuze_pes' ? -lz * 0.35 : d.tvar === 'kopyto' ? -lp * 0.12 : -lz * 0.16, ven); if (!d.kresba.z) for (const q of V.slice()) V.push(Object.assign({}, q, { s: q.s - lp * 0.14, noha: 'p' }, zadnou(q))); if (typ === 'chuze_pes') for (const q of V) q.t += Math.sin(q.s / S * 1.6) * W * 0.35; break;
      case 'chuze_medved': stridave(-lp * 0.35 - (lz - lp) * 0.15, -8); break;
      case 'chuze_jezevec': stridave(-lp * 0.5, -10); break;
      case 'chuze_jezek': stridave(-lp * 0.55, 8); break;
      case 'chuze_myval': for (let i = 0; i < n; i++) for (const [q, st, j] of [[0, 'L', 'P'], [0.5, 'P', 'L']]) { dej('p', st, (i + q) * S, W / 2, 0); dej('z', j, (i + q) * S + lz * 0.05, W / 2, 0); } break;
      case 'dvojice': for (let i = 0; i < n; i++) for (const [q, st] of [[0, 'L'], [0.5, 'P']]) { dej('p', st, (i + q) * S, W / 2, 0); dej('z', st, (i + q) * S - lz * 1.08, W / 2 * 0.8, 0); } break;
      case 'carovani': stridave(lz * 0.03, 0, Math.min(W, sz * 0.35)); break;
      case 'klus': S *= 1.25; if (d.kresba.z) stridave(lz * 0.55, d.tvar === 'kopyto' ? 4 : 0, Math.min(W * 0.6, sz)); else { stridave(null, 4, W * 0.6); for (const q of V.slice()) V.push(Object.assign({}, q, { s: q.s + lp * 0.5 }, zadnou(q))); } break;
      case 'cval': case 'cval_kopyt': { const G = lz * 4.4, C = Math.max(S * 1.35, G * 1.9), z = d.kresba.z ? 'z' : 'p'; for (let i = 0; i < n; i++) { const s = i * C; dej('p', 'L', s, W * 0.35, ven); dej('p', 'P', s + G * 0.27, W * 0.35, ven); dej(z, 'L', s + G * 0.62, W * 0.5, ven); dej(z, 'P', s + G * 0.86, W * 0.45, ven); if (z === 'p') for (const q of V.slice(-2)) Object.assign(q, zadnou(q)); } S = C; break; }
      case 'skok2': for (let i = 0; i < n + 1; i++) { const k = i % 2 ? -1 : 1; for (const st of ['L', 'P']) { const s = i * S + (st === 'L' ? k : -k) * lz * 0.18; dej('p', st, s, W * 0.24, 2); dej('z', st, s + lz * 0.1, W * 0.24, 2); } } break;
      case 'skok_cval': { const C = S * 1.4; for (let i = 0; i < n; i++) { const s = i * C; dej('p', 'L', s, W * 0.3, 0); dej('p', 'P', s + lz * 0.9, W * 0.1, 0); dej('z', 'L', s + lz * 2, W * 0.32, 0); dej('z', 'P', s + lz * 2.7, W * 0.26, 0); } S = C; break; }
      case 'skok_vydra': for (let i = 0; i < n; i++) { const s = i * S * 1.3, g = lz * 1.15; dej('p', 'L', s, W * 0.42, 0); dej('z', 'L', s + g, W * 0.1, 0); dej('p', 'P', s + 1.9 * g, W * 0.12, 0); dej('z', 'P', s + 2.8 * g, W * 0.4, 0); } S *= 1.3; ocasSirka = sz * 0.5; ocasVlna = W * 0.1; break;
      case 'zajic': case 'zajic_utek': { const r = typ === 'zajic_utek' ? 2 : 1, g = lz * (r > 1 ? 1.5 : 1.25); S = (d.id === 'kralik' ? S : S * 0.9) * (r > 1 ? 1.5 : 1); S = Math.max(S, g * 3); for (let i = 0; i < n; i++) { const s = i * S; dej('p', 'P', s, sz * 0.25, 0); dej('p', 'L', s + lp * (r > 1 ? 2.6 : 1.7), sz * 0.2, 0); dej('z', 'L', s + lp * 1.9 + g, W * 0.45, 3); dej('z', 'P', s + lp * 1.9 + g * (r > 1 ? 1.5 : 1.06), W * 0.45, 3); } break; }
      case 'veverka': case 'mys_skok': { const m = typ === 'mys_skok'; if (m) S = Math.max(S, lz * 5); for (let i = 0; i < n + 1; i++) { const s = i * S; for (const st of ['L', 'P']) { dej('p', st, s, m ? sz * 0.55 : W * 0.24, 4); dej('z', st, s + lp * 0.55 + lz * 0.75, m ? sz * 0.95 : W * 0.46, 13); } } if (m) { ocasSirka = Math.max(0.8, lz * 0.06); ocasVlna = 0.5; } break; }
      case 'mys_chuze': stridave(-lp * 1.25, 8, Math.max(W, sz * 1.5)); ocasSirka = Math.max(0.8, lz * 0.07); ocasVlna = lz * 0.12; break;
      case 'hrabos': S = Math.max(S, lz * 3); stridave(-lp * 1.4, 6, Math.max(W, sz * 1.3)); break;
      case 'krecek': stridave(-lp * 1.2, 5); break;
      case 'krtek': S = Math.max(S, lz * 3); stridave(-lp * 1.05, 42, Math.max(W, sz * 2), 8); ocasSirka = W * 0.62; ocasVlna = W * 0.05; break;
      case 'bobr': stridave(-lp * 0.7, 6); ocasSirka = W * 0.75; ocasVlna = W * 0.14; break;
      case 'nutrie': stridave(-lp * 1.2, 5); ocasSirka = lz * 0.07; ocasVlna = lz * 0.1; break;
      case 'ondatra': stridave(-lp * 1.1, 5); ocasSirka = lz * 0.05; ocasVlna = W * 0.16; break;
      case 'ptak_chuze': stridave(null, -5, Math.min(W, sz * 0.4)); break;
      case 'ptak_kratce': S = lp * 3; stridave(null, -9, sz * 0.8); ma.zdroj = false; break;
      case 'kachna': stridave(null, -16, sz * 1.15); break;
      case 'ptak_skok': S = lp * 4; for (let i = 0; i < n + 1; i++) { dej('p', 'L', i * S, sz * 0.8, 0); dej('p', 'P', i * S + lp * 0.18, sz * 0.8, 0); } ma.zdroj = false; break;
      default: stridave(-lz * 0.2, 0);
    }
    V.sort((a, b) => a.s - b.s || (a.noha === 'p' ? -1 : 1));
    const s0 = Math.min(...V.map(q => q.s)) - lz, s1 = Math.max(...V.map(q => q.s)) + lz, tm = Math.max(...V.map(q => Math.abs(q.t))) + Math.max(sz, d.kresba.p[1] * 10) * 0.75;
    if (ocasSirka) for (let i = 0; i <= 80; i++) { const s = s0 + (s1 - s0) * i / 80; ocas.push([s, Math.sin(s / S * 2 * Math.PI) * ocasVlna]); }
    return { typ, stopy: V, s0, s1, t: tm, S, W, ocas, ocasSirka, zdroj: ma.zdroj };
  }

  /* ---------- měření na fotce ---------- */
  const PREDMETY = [['kc1', 'Mince 1 Kč', 20], ['kc2', 'Mince 2 Kč', 21.5], ['kc5', 'Mince 5 Kč', 23], ['kc10', 'Mince 10 Kč', 24.5], ['kc20', 'Mince 20 Kč', 26], ['kc50', 'Mince 50 Kč', 27.5], ['e1', 'Mince 1 €', 23.25], ['e2', 'Mince 2 €', 25.75], ['karta', 'Platební karta (delší strana)', 85.6], ['jine', 'Pravítko nebo vlastní délka', 50]];
  const vzd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  /** Měřítko z úsečky A–B známé délky, u mince i z kolmého průměru C–D. → {mm: mm na pixel, sklon: °, nejistota: poměrná} */
  function meritko(A, B, mm, C, E) {
    const d1 = vzd(A, B); if (!(d1 > 1) || !(mm > 0)) return null;
    let mmpx = mm / d1, sklon = 0, nej = 2 / d1;                       // 1 px chyby na každém konci
    if (C && E) { const d2 = vzd(C, E); if (d2 > 1) { mmpx = mm / ((d1 + d2) / 2); const k = Math.min(d1, d2) / Math.max(d1, d2); sklon = Math.acos(Math.min(1, k)) * 180 / Math.PI; nej = Math.hypot(nej, (1 - k) / (1 + k)); } }
    return { mm: mmpx, sklon, nejistota: nej };
  }
  const delkaNa = (m, A, B) => { const d = vzd(A, B), mm = d * m.mm; return { mm, chyba: mm * Math.hypot(m.nejistota, 2 / Math.max(d, 1)) }; };

  /* ---------- poloha z EXIF (JPEG) ---------- */
  function gpsZJpegu(buf) {
    const v = new DataView(buf); if (v.byteLength < 12 || v.getUint16(0) !== 0xFFD8) return null;
    let i = 2;
    while (i + 4 < v.byteLength) {
      const m = v.getUint16(i), l = v.getUint16(i + 2); if ((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) return null;
      if (m === 0xFFE1 && v.getUint32(i + 4) === 0x45786966) {
        try {
          const t = i + 10, le = v.getUint16(t) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
          const ifd = p => { const M = {}; const n = u16(p); for (let k = 0; k < n; k++) { const e = p + 2 + k * 12; M[u16(e)] = e; } return M; };
          const I = ifd(t + u32(t + 4)); if (!I[0x8825]) return null;
          const G = ifd(t + u32(I[0x8825] + 8)); if (!G[2] || !G[4]) return null;
          const st = e => { const p = t + u32(e + 8), z = j => u32(p + j * 8) / (u32(p + j * 8 + 4) || 1); return z(0) + z(1) / 60 + z(2) / 3600; };
          let la = st(G[2]), lo = st(G[4]); if (G[1] && String.fromCharCode(v.getUint8(G[1] + 8)) === 'S') la = -la; if (G[3] && String.fromCharCode(v.getUint8(G[3] + 8)) === 'W') lo = -lo;
          if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180) || (la === 0 && lo === 0)) return null;
          return [Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6];
        } catch (e) { return null; }
      }
      i += 2 + l;
    }
    return null;
  }
  /** „49.123, 16.456“, „49°12'30"N 16°3'0"E“ → [šířka, délka] nebo null. */
  function polohaZTextu(s) {
    s = String(s || '').trim(); if (!s) return null;
    let m = s.match(/^\s*(-?\d{1,2}(?:[.,]\d+)?)\s*°?\s*([NS])?\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([EW])?\s*$/i), la, lo;
    if (m) { la = +m[1].replace(',', '.') * (/s/i.test(m[2] || '') ? -1 : 1); lo = +m[3].replace(',', '.') * (/w/i.test(m[4] || '') ? -1 : 1); }
    else {
      const R = [...s.matchAll(/(\d{1,3})\s*°\s*(\d{1,2}(?:[.,]\d+)?)?\s*['′]?\s*(\d{1,2}(?:[.,]\d+)?)?\s*(?:["″]|'')?\s*([NSEW])/gi)]; if (R.length !== 2) return null;
      const h = r => (+r[1] + +(r[2] || '0').replace(',', '.') / 60 + +(r[3] || '0').replace(',', '.') / 3600) * (/[SW]/i.test(r[4]) ? -1 : 1);
      const a = R.find(r => /[NS]/i.test(r[4])), b = R.find(r => /[EW]/i.test(r[4])); if (!a || !b) return null; la = h(a); lo = h(b);
    }
    return Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? [Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6] : null;
  }

  /* ---------- vývoz deníku ---------- */
  const x = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nazev = z => { const d = z.druh && D.najdi(z.druh); return d ? d.nazev : 'Neurčená stopa'; };
  const JISTOTA = { jiste: 'jisté', asi: 'pravděpodobné', nevim: 'nejisté' };
  /** U zvláště chráněných druhů a velkých šelem se přesná poloha nikdy nevyváží, ani když uživatel zaokrouhlení vypne. */
  const chraneny = z => { const d = z && z.druh && D.najdi(z.druh); return !!d && (d.ochrana[0] > 0 || d.ochrana[1] > 0); };
  /** hrubě = poloha zaokrouhlená na setiny stupně (asi 1 km) kvůli ochraně nor a tokanišť. */
  const misto = (z, hrube) => hrube || chraneny(z) ? [Math.round(z.lat * 100) / 100, Math.round(z.lon * 100) / 100] : [z.lat, z.lon];
  const popis = z => [z.jistota && 'určení: ' + JISTOTA[z.jistota], z.delka && `stopa ${cislo(z.delka)}${z.sirka ? ' × ' + cislo(z.sirka) : ''} cm`, z.krok && `krok ${cislo(z.krok)} cm`, z.pozn].filter(Boolean).join('; ');
  const sPolohou = Z => Z.filter(z => typeof z.lat === 'number' && typeof z.lon === 'number');
  function gpx(Z, hrube) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Stopy zvirat" xmlns="http://www.topografix.com/GPX/1/1">\n${sPolohou(Z).map(z => { const [a, o] = misto(z, hrube), t = new Date(z.kdy); return `  <wpt lat="${a}" lon="${o}">${isNaN(t) ? '' : `<time>${t.toISOString().replace(/\.\d+Z/, 'Z')}</time>`}<name>${x(nazev(z))}</name><desc>${x([z.misto, popis(z)].filter(Boolean).join('; '))}</desc><sym>Animal Tracks</sym></wpt>`; }).join('\n')}\n</gpx>\n`;
  }
  function geojson(Z, hrube) {
    return JSON.stringify({ type: 'FeatureCollection', features: sPolohou(Z).map(z => { const [a, o] = misto(z, hrube), d = z.druh && D.najdi(z.druh); return { type: 'Feature', geometry: { type: 'Point', coordinates: [o, a] }, properties: { druh: nazev(z), latinsky: d ? d.lat : null, kdy: z.kdy, misto: z.misto || '', jistota: z.jistota || null, delka_cm: z.delka || null, sirka_cm: z.sirka || null, krok_cm: z.krok || null, poznamka: z.pozn || '', poloha_zaokrouhlena: !!hrube || chraneny(z) } }; }) }, null, 1);
  }
  function csv(Z, hrube) {
    const b = s => { s = String(s == null ? '' : s); if (/^[=+\-@\t]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return '\ufeff' + [['Datum', 'Druh', 'Latinsky', 'Určení', 'Místo', 'Šířka', 'Délka', 'Stopa délka [cm]', 'Stopa šířka [cm]', 'Krok [cm]', 'Poznámka']].concat(Z.map(z => { const d = z.druh && D.najdi(z.druh); return [String(z.kdy || '').replace('T', ' '), nazev(z), d ? d.lat : '', JISTOTA[z.jistota] || '', z.misto, ...(typeof z.lat === 'number' && typeof z.lon === 'number' ? misto(z, hrube) : ['', '']), z.delka ? cislo(z.delka) : '', z.sirka ? cislo(z.sirka) : '', z.krok ? cislo(z.krok) : '', z.pozn]; })).map(r => r.map(b).join(';')).join('\r\n') + '\r\n';
  }
  /** Zkontroluje záznam z cizího souboru; vrací čistý záznam nebo null. */
  function cistyZaznam(z) {
    if (!z || typeof z !== 'object') return null;
    const c = v => typeof v === 'number' && isFinite(v) && v > 0 && v < 1000 ? v : null, t = (v, n) => String(v == null ? '' : v).slice(0, n);
    const la = typeof z.lat === 'number' && Math.abs(z.lat) <= 90 ? z.lat : null, lo = typeof z.lon === 'number' && Math.abs(z.lon) <= 180 ? z.lon : null;
    return { id: /^[\w-]{4,40}$/.test(z.id) ? z.id : null, kdy: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(z.kdy) ? z.kdy.slice(0, 16) : '', druh: D.najdi(z.druh) ? z.druh : '', jistota: JISTOTA[z.jistota] ? z.jistota : 'nevim', misto: t(z.misto, 200), lat: la != null && lo != null ? la : null, lon: la != null && lo != null ? lo : null, delka: c(z.delka), sirka: c(z.sirka), krok: c(z.krok), pozn: t(z.pozn, 4000), fotky: Array.isArray(z.fotky) ? z.fotky.filter(f => typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f)).slice(0, 12) : [] };
  }

  const API = { urci, cistyVstup, napovi, typicky, STAV, CHYBI, chraneny, misto, draha, delkaCyklu, DRAHY, DRAHY_VYSVETLENI, DRAHA_TYP, DRAHY_POPIS, TVARY, ZNAKY, PREDMETY, meritko, delkaNa, gpsZJpegu, polohaZTextu, gpx, geojson, csv, cistyZaznam, nazev, JISTOTA, cislo, rozsah };
  if (uzel) module.exports = API; else window.STOPY_JADRO = API;
})();
