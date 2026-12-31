/* Staré deskové hry – rozbor dohrané i rozehrané partie: hodnota pozic, ztráta každého tahu, ve vrhcábech zvlášť chyby a štěstí.
   Hodnota závisí jen na pozici (ne na tom, jak vznikla ani jak je počítač rychlý): pevná hloubka, žádné hodiny, žádná náhoda, výsledky se pamatují podle pozice.
   Generátor: rozbor(p, o) průběžně vrací { hotovo, celkem } a nakonec výsledek; běží ve vlastním vlákně (worker.js) a jde kdykoli ukončit. */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const M = uzel ? require('./mlyn.js') : g.STARE_MLYN, V = uzel ? require('./vrhcaby.js') : g.STARE_VRHCABY, T = uzel ? require('./tafl.js') : g.STARE_TAFL, J = uzel ? require('./jadro.js') : g.STARE_JADRO;
  const stred = () => .5;                                            // místo náhody: vždy stejné pořadí tahů
  /* půltahů dopředu pro první průchod a o kolik se přidá při ověřování nejhorších tahů */
  const HLOUBKA = { klasik: [5, 2], maly: [98, 0], sest: [6, 2], lasker: [5, 1], dvanact: [5, 2], brandubh: [3, 2], tablut: [3, 1], trh: [3, 1], kodan: [2, 1], tawl: [2, 1] };
  /* od jaké ztráty (setiny kamene) je tah nepřesnost, chyba, hrubá chyba */
  const MEZE = [45, 110, 260], KAMEN = { mlyn: 100, tafl: 75 };
  const klicPozice = (hra, s) => hra === 'mlyn' ? M.klicStavu(s) : T.klicDesky(s.d, s.naTahu);

  /* ---------- mlýn a hnefatafl ---------- */
  function* bezKostek(p, stavy, o) {
    const hra = p.hra, G = hra === 'mlyn' ? M : T, druh = hra === 'mlyn' ? p.volby.druh || 'klasik' : p.volby.varianta, [D, vic] = o.hloubka ? [o.hloubka, o.vic ?? 2] : HLOUBKA[druh], pamet = new Map();
    /* hodnota pozice pro hráče na tahu při výpočtu na h půltahů */
    const hodnota = (s, h, vnuceno = 0) => {
      if (s.vysledek) return { v: s.vysledek.vitez < 0 ? 0 : s.vysledek.vitez === s.naTahu ? G.VYHRA : -G.VYHRA, tah: null };
      const k = klicPozice(hra, s) + '|' + h; let r = pamet.get(k);
      if (!r && vnuceno < 6 && h > 1) { const t = G.tahy(s); if (t.length === 1) { r = { v: posun(-hodnota(G.proved(Object.assign({}, s, { hist: [], bez: 0 }), t[0]), h - 1, vnuceno + 1).v), tah: t[0] }; pamet.set(k, r); } }   // jediný možný tah: počítá se až za ním
      if (!r) { const q = G.hledej(Object.assign({}, s, { hist: [klicPozice(hra, s)], bez: 0 }), { hloubka: h, nahoda: stred }); r = { v: q.hodnota, tah: q.tah }; pamet.set(k, r); }
      return r;
    };
    const jde = i => p.udalosti[i] && !p.udalosti[i].t, tahu = [], stejny = (a, b) => a.z === b.z && a.na === b.na && (a.ber === undefined || a.ber === b.ber);
    const posun = v => v > G.JISTE ? v - 1 : v < -G.JISTE ? v + 1 : v;   // vynucený konec je o půltah blíž
    const zmer = (i, h) => {
      const a = stavy[i], b = stavy[i + 1], u = p.udalosti[i], A = hodnota(a, h + 1); if (stejny(A.tah, u)) return { pred: A.v, po: A.v, nej: A.tah };
      const po = b.vysledek ? (b.vysledek.vitez < 0 ? 0 : b.vysledek.vitez === a.naTahu ? G.VYHRA : -G.VYHRA) : posun(-hodnota(b, h).v);
      return { pred: Math.max(A.v, po), po, nej: A.tah };
    };
    const celkem = p.udalosti.length; let hotovo = 0;
    for (let i = 0; i < celkem; i++) {
      hotovo++; if (!jde(i)) continue;
      const r = zmer(i, D); tahu.push(ohodnot(i, r, false)); yield { hotovo, celkem: celkem + 6 };
    }
    function ohodnot(i, r, hloub) {
      const jm = KAMEN[hra], z = v => Math.abs(v) >= G.VYHRA - 500, a = r.pred, b = r.po; let ztrata = Math.min(900, Math.max(0, a - b) / jm * 100), druhCh = 0, proc = '';
      if (z(a) || z(b)) {
        if (z(a) && a > 0 && z(b) && b > 0) { ztrata = 0; proc = G.doKonce(b) > G.doKonce(a) + 1 ? 'delsi' : ''; }                      // vyhrává obojí, jen pomaleji
        else if (z(a) && a < 0) { ztrata = 0; }                                                                                     // prohráno už předtím
        else if (z(a) && a > 0) { proc = z(b) ? 'otocil' : 'zahozenaVyhra'; ztrata = z(b) ? 2000 : Math.min(1500, Math.max(400, 1000 - b / jm * 100)); }
        else { proc = 'prohrava'; ztrata = Math.min(1500, Math.max(400, 1000 + a / jm * 100)); }
      }
      druhCh = ztrata >= MEZE[2] ? 3 : ztrata >= MEZE[1] ? 2 : ztrata >= MEZE[0] ? 1 : 0;
      return { i, kdo: stavy[i].naTahu, pred: a, po: b, ztrata, trida: druhCh, proc, za: z(b) && proc !== 'delsi' && proc !== '' ? G.doKonce(b) : z(a) ? G.doKonce(a) : 0, nej: r.nej, overeno: hloub };
    }
    // nejhorší tahy znovu a hlouběji; bez toho se za nejhorší nevydávají
    const adepti = tahu.slice().sort((x, y) => y.ztrata - x.ztrata).filter(x => x.ztrata >= MEZE[0]).slice(0, o.overit ?? 6); let n = 0;
    for (const t of adepti) { const r = vic ? ohodnot(t.i, zmer(t.i, D + vic), true) : Object.assign({}, t, { overeno: true }); r.prvni = t.ztrata; tahu[tahu.indexOf(t)] = r; yield { hotovo: celkem + ++n, celkem: celkem + adepti.length }; }
    // křivka z pohledu hráče 0
    const krivka = []; for (let i = 0; i < stavy.length; i++) { const s = stavy[i]; let v; if (s.vysledek) v = s.vysledek.vitez < 0 ? 0 : s.vysledek.vitez ? -G.VYHRA : G.VYHRA; else { v = hodnota(s, D + 1).v; if (s.naTahu) v = -v; } krivka.push(v); if (i % 8 === 7) yield { hotovo: celkem + n, celkem: celkem + n }; }
    const hraci = [0, 1].map(h => { const v = tahu.filter(t => t.kdo === h); return { tahu: v.length, prumer: v.length ? v.reduce((a, t) => a + Math.min(t.ztrata, 300), 0) / v.length : 0, tridy: [1, 2, 3].map(k => v.filter(t => t.trida === k).length) }; });
    return { hra, druh, tahu, krivka: krivka.map(v => v / KAMEN[hra] * 100), jiste: (G.VYHRA - 500) / KAMEN[hra] * 100, hraci, hloubka: D + 1, overeni: D + 1 + vic, nejhorsi: tahu.filter(t => t.overeno && t.trida).sort((x, y) => y.ztrata - x.ztrata).map(t => t.i) };
  }
  /* pro kreslení: převaha −1…1, vynucený konec na kraji */
  const prevaha = (v, jiste) => Math.abs(v) >= jiste ? Math.sign(v) : Math.sign(v) * .94 * (1 - Math.exp(-Math.abs(v) / 260));

  /* ---------- vrhcáby ---------- */
  function* skostkami(p, stavy, o) {
    const cil = p.volby.cil, jed = s => cil ? 50 : 1 / s.krychle.hodnota; // v utkání procenta šance vyhrát utkání, ve volné hře body přepočtené na krychli 1 (jinak by po pár zdvojeních byl každý tah hrubá chyba)
    const meze = cil ? [1.5, 4, 8] : [.03, .08, .16], rozhod = [], stesti = [], krivka = [], pamet = new Map(), celkem = p.udalosti.length; let hotovo = 0;
    const kl = s => V.klicPozice(s.p) + '|' + [s.naTahu, s.krychle.hodnota, s.krychle.vlastnik, s.skore, s.crawford, s.bylCrawford, s.kostky && s.kostky.slice().sort()].join();
    const jednou = (s, co, fn) => { const k = co + kl(s); let r = pamet.get(k); if (r === undefined) { r = fn(); pamet.set(k, r); } return r; };
    /* hodnota před hodem pro hráče na tahu: průměr nejlepších tahů přes všech 21 hodů. Stejný odhad měří i hod, proto je štěstí v průměru nula. */
    const nejPoHodu = (s, a, b) => { const h = s.naTahu, t = V.tahy(s.p, h, a, b); if (!t.length) return V.poTahu(s, h, s.p); let n = -Infinity; for (const x of t) { const e = V.poTahu(s, h, x.p); if (e > n) n = e; } return n; };
    const predHodem = s => jednou(s, 'H', () => { let v = 0; for (const [a, b, w] of V.HODY) v += w * nejPoHodu(s, a, b); return v / 36; });
    const bily = (s, v) => s.naTahu ? -v : v;
    const naJedna = s => (s.vysledek.vitez ? -s.vysledek.body : s.vysledek.body) / s.krychle.hodnota;   // výsledek partie pro bílého přepočtený na krychli 1
    for (let i = 0; i < celkem; i++) {
      const s = stavy[i], u = p.udalosti[i], h = s.naTahu, jm = jed(s); hotovo++;
      if (u.t === 'hod') {
        const E = predHodem(s), po = nejPoHodu(s, ...u.k); stesti.push({ i, kdo: h, k: u.k, v: (po - E) * jm }); krivka.push({ i, v: bily(s, E) * jm });
        if (V.smiZdvojit(s)) { const r = jednou(s, 'K', () => V.rozborKrychle(s)); rozhod.push({ i, kdo: h, co: 'nd', ztrata: r.chybaNd * jm, presne: r.presne, r }); }
      } else if (u.t === 'dvoj') { const r = jednou(s, 'K', () => V.rozborKrychle(s)); rozhod.push({ i, kdo: h, co: 'dvoj', ztrata: r.chybaZdvojeni * jm, presne: r.presne, r }); }
      else if (u.t === 'prijmi' || u.t === 'odmitni') { const r = V.rozborKrychle(Object.assign({}, s, { faze: 'hod' })); rozhod.push({ i, kdo: 1 - h, co: u.t, ztrata: (u.t === 'prijmi' ? r.chybaPrijeti : r.chybaOdmitnuti) * jm, presne: r.presne, r }); }
      else if (u.t === 'tah') {
        const R = jednou(s, 'T', () => rozborTahu(s)), k = V.klicPozice(stavy[i + 1].faze === 'konec' ? poKrocich(s, u) : stavy[i + 1].p);
        if (R.length > 1) { let m = R.find(x => x.k === k); if (m.e === undefined) m.e = V.hloubeji(s, h, m.p); const nej = R.reduce((a, b) => b.e !== undefined && b.e > a.e ? b : a); rozhod.push({ i, kdo: h, co: 'tah', ztrata: (nej.e - m.e) * jm, hodnota: m.e * jm, nejHodnota: nej.e * jm, nej: nej.kroky, dalsi: R.filter(x => x.e !== undefined).sort((a, b) => b.e - a.e).slice(0, 4).map(x => ({ kroky: x.kroky, e: x.e * jm, hrany: x === m })) }); }
      }
      const b = stavy[i + 1]; if (b.faze === 'konec' && s.faze !== 'konec') krivka.push({ i: i + 1, v: cil ? V.sanceZapasu(b, b.skore, 0) * 50 : naJedna(b) });
      yield { hotovo, celkem: celkem + 5 };
    }
    function poKrocich(s, u) { const q = new Int8Array(s.p); for (const [z, , d] of u.kroky) V.krok(q, s.naTahu, z, d); return q; }
    function rozborTahu(s) {
      const h = s.naTahu, t = V.tahy(s.p, h, ...s.kostky).map(x => ({ p: x.p, kroky: x.kroky, k: V.klicPozice(x.p), e0: V.poTahu(s, h, x.p) })).sort((a, b) => b.e0 - a.e0);
      if (t.length > 1) for (const x of t.slice(0, 6)) x.e = V.hloubeji(s, h, x.p); return t;
    }
    for (const r of rozhod) { if (r.ztrata < 1e-9) r.ztrata = 0; r.trida = r.ztrata >= meze[2] ? 3 : r.ztrata >= meze[1] ? 2 : r.ztrata >= meze[0] ? 1 : 0; }
    // nejhorší tahy: obě pokračování se mnohokrát dohrají náhodnými kostkami (vlastní pevné semínko, budoucí hody partie do toho nevstupují)
    const nejv = (kde, k) => rozhod.filter(r => r.trida && !r.presne && kde(r)).sort((a, b) => b.ztrata - a.ztrata).slice(0, k), kolik = o.overit ?? 5, her = o.her || 648; let n = 0;
    const vyvrat = r => { if (r.verdikt < 0) { r.ztrata = 0; r.trida = 0; } };          // simulace ukázala opak: chyba to nebyla, ať se nepočítá ani v součtech
    const adepti = [...nejv(r => r.co === 'tah', kolik), ...nejv(r => r.co !== 'tah', Math.min(3, kolik))];
    for (const r of adepti) {
      if (r.co !== 'tah') {                                          // krychle: odhad bez simulace se v boji mýlí dost často
        const s = Object.assign({}, stavy[r.i], { faze: 'hod' }), jm = jed(s), S = ['nd', 'dt'].map(co => V.simulace(s, { co, zkratit: true, nahoda: J.nahoda(20261230) })), dp = r.r.dp; let a, b;
        for (let k = 0; k < her; k += 36) { a = S[0].krok(36); b = S[1].krok(36); yield { hotovo: celkem + n + k / her, celkem: celkem + adepti.length }; }
        const nabidka = r.co === 'nd' || r.co === 'dvoj', rozdil = nabidka ? Math.min(b.prumer, dp) - a.prumer : b.prumer - dp, ch = nabidka ? Math.hypot(a.chyba, b.prumer < dp ? b.chyba : 0) : b.chyba;
        r.sim = { rozdil: (r.co === 'nd' || r.co === 'prijmi' ? rozdil : -rozdil) * jm, chyba: ch * jm, her }; r.verdikt = r.sim.rozdil > 2 * r.sim.chyba ? 1 : r.sim.rozdil < -2 * r.sim.chyba ? -1 : 0; vyvrat(r); n++; continue;
      }
      const s = stavy[r.i], h = s.naTahu, jm = jed(s), zahrano = stavy[r.i + 1].faze === 'konec' ? null : stavy[r.i + 1], lepsi = V.proved(s, { t: 'tah', kroky: r.nej });
      if (zahrano && lepsi.faze !== 'konec') {
        const S = [zahrano, lepsi].map(x => V.simulace(x, { co: 'dal', hrac: h, zkratit: true, nahoda: J.nahoda(20261230) })); let a, b;
        for (let k = 0; k < her; k += 36) { a = S[0].krok(36); b = S[1].krok(36); yield { hotovo: celkem + n + k / her, celkem: celkem + adepti.length }; }
        r.sim = { rozdil: (b.prumer - a.prumer) * jm, chyba: Math.hypot(a.chyba, b.chyba) * jm, her }; r.verdikt = r.sim.rozdil > 2 * r.sim.chyba ? 1 : r.sim.rozdil < -2 * r.sim.chyba ? -1 : 0; vyvrat(r);
      }
      n++; yield { hotovo: celkem + n, celkem: celkem + adepti.length };
    }
    const posledni = stavy[stavy.length - 1]; let vysl = 0, konec = false; if (cil) { if (posledni.zapas >= 0) { konec = true; vysl = posledni.zapas ? -50 : 50; } } else if (posledni.faze === 'konec') { konec = true; vysl = posledni.skore[0] - posledni.skore[1]; }
    /* Štěstí i chyby jsou ve volné hře na krychli 1, a proto se odečítají od výsledku přepočteného taky na krychli 1 (každá partie svou krychlí).
       V bodech s plnou krychlí by to nesedělo: zdvojením se hodnota pozice skokem zvětší, a to není štěstí ani chyba. */
    const kStesti = cil ? vysl : stavy.reduce((a, s, i) => i && s.faze === 'konec' && stavy[i - 1].faze !== 'konec' ? a + naJedna(s) : a, 0), krychleKonec = Math.max(...stavy.map(s => s.krychle.hodnota));
    const hraci = [0, 1].map(h => { const t = rozhod.filter(r => r.kdo === h), ta = t.filter(r => r.co === 'tah'), kr = t.filter(r => r.co !== 'tah'), sou = v => v.reduce((a, r) => a + r.ztrata, 0); return { tahu: ta.length, chybaTahu: sou(ta), chybaKrychle: sou(kr), rozhodnuti: t.length, prumer: t.length ? sou(t) / t.length : 0, tridy: [1, 2, 3].map(k => t.filter(r => r.trida === k).length), stesti: stesti.filter(x => x.kdo === h).reduce((a, x) => a + x.v, 0) }; });
    return { hra: 'vrhcaby', druh: p.volby.varianta || 'klasik', cil, jednotka: cil ? 'procent' : 'bodu', tahu: rozhod, stesti, krivka, hraci, konec, vysledek: vysl, naKrychli1: kStesti, krychle: krychleKonec, bezStesti: konec ? kStesti - hraci[0].stesti + hraci[1].stesti : null, meze,
      nejhorsi: rozhod.filter(r => r.trida && (r.verdikt === undefined || r.verdikt >= 0)).sort((a, b) => b.ztrata - a.ztrata).slice(0, 8).map(r => r.i) };
  }
  function* rozbor(p, o) { const stavy = J.prehraj(p); return p.hra === 'vrhcaby' ? yield* skostkami(p, stavy, o || {}) : yield* bezKostek(p, stavy, o || {}); }
  function naraz(p, o) { const r = rozbor(p, o); for (;;) { const k = r.next(); if (k.done) return k.value; } }

  const API = { rozbor, naraz, prevaha, HLOUBKA, MEZE, KAMEN };
  if (uzel) module.exports = API;
  g.STARE_ROZBOR = API;
})(typeof self !== 'undefined' ? self : globalThis);
