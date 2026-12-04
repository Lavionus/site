/* Sloup → krabice – mechanika (bez DOM, běží i v node). Orientační výpočty, ne náhrada zkoušky:
   - tíha krabice G = m·g na rameni a = výška desky nad osou + vyložení těžiště; boční síla + vítr na krabici
     (q = ½ρv², c = 1,3, plocha W × H),
   - svislý sloup: sesunutí, překlopení horní hrany, pootočení boční silou; vodorovné zábradlí: pootočení a posun,
   - tření: sedlo μ·N·k (klínový účinek) + páska na zbytku obvodu μp·T·π; potřebná síla v pásce vs. použitelná,
   - U-třmen, vruty, šrouby do nýtovacích matic, šrouby objímky (předpětí z momentu, omezené otlačením plastu),
     magnety (přídržná síla s mezerou nátěru), VHB (dlouhodobé zatížení 0,0017 MPa), klip (síla nasazení a držení),
   - úchyty krabice, tlak pásky v tunelu; odhad pevnosti tištěného dílu podle perimetrů a výplně.
   Dovolené napětí = pevnost tištěného dílu × součinitel tisku / 2,5. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.SLK;
  const fmt = K.fmt, g = 9.81;
  const BEZPECNOST_MAT = 2.5;
  const MU_PASKA = 0.15, MU_MAGNET = 0.2;
  const MOMENT_TRMEN = { M6: 4, M8: 8, M10: 12 };
  const MOMENT_OBJ = { M5: 2.5, M6: 4, M8: 8, M10: 12 };
  /** Nýtovací matice v oceli: použitelná síla (N) – typické, ověřit u výrobce. */
  const NYT = { M5: 1500, M6: 2000, M8: 3000 };
  const vrutStrih = d => 110 * d, vrutVytazeni = d => 12 * d;
  const VYTAZENI_VLOZKY = { M3: 700, M4: 900, M5: 1100, M6: 1400, '1/4"': 1400 };
  const VHB_DLOUHODOBE = 0.0017;   // MPa (3M: 4 in² na 1 lb statického zatížení)

  /** Součinitel pevnosti tištěného dílu vůči plnému (perimetry a výplň) – hrubý odhad. */
  const soucinitelTisku = t => Math.min(1, 0.45 + 0.07 * t.perimetru + 0.005 * t.vypln);

  function spocitej(p, o) {
    const mat = K.MATERIALY[p.tisk.material], m = p.mech, S = m.bezpecnost;
    const kT = soucinitelTisku(p.tisk);
    const dov = mat.sigma * kT / BEZPECNOST_MAT, dovZ = mat.sigmaZ * kT / BEZPECNOST_MAT, tauZ = 0.6 * dovZ;
    const mu = K.TRENI[m.treni].mu;
    const kb = o.krab;
    const A = (kb.Wb * kb.Hb) / 1e6;                               // m²
    const Fv = 0.5 * 1.25 * m.vitr * m.vitr * 1.3 * A;
    const G = m.hmotnost * g, a = o.hNadOsou + m.vylozeni, Fb = m.bocni + Fv, R = o.Rekv;
    const svisly = p.orient.sloup === 'svisly';
    const u = o.upev, H = [], radky = [];
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const r = { G, a, mu, kSedla: o.kSedla, svisly, radky, hlaseni: H, mat, Fv, Fb, kT };
    if (Fv > 0) radky.push({ nazev: 'Vítr na krabici', hodnota: Fv, mez: Fv, jedn: 'N', vyuziti: 0, pozn: `${fmt(m.vitr, 0)} m/s na ${fmt(A * 1e4, 0)} cm², přičteno k boční síle` });

    const nr = Math.max(1, u.rady.length), Ly = o.Ly;
    const trPas = 2 * mu * o.kSedla + MU_PASKA * Math.PI;
    if (u.druh === 'spona' || u.druh === 'stahovaci') {
      const Tdov = m.napnuti > 0 ? m.napnuti : u.Tdov;
      const T = {};
      if (svisly) { T.sesunuti = S * G / (nr * trPas); T.klopeni = S * G * a / (2 * nr * Ly / 2); T.pootoceni = Fb > 0 ? S * Fb * a / (R * nr * trPas) : 0; }
      else { T.pootoceni = S * (G + Fb) * a / (R * nr * trPas); T.sesunuti = Fb > 0 ? S * Fb / (nr * trPas) : 0; T.klopeni = 0; }
      const Tpotr = Math.max(T.sesunuti, T.klopeni, T.pootoceni);
      Object.assign(r, { T, Tpotr, Tdov, vyuziti: Tpotr / Tdov, prvek: u.pas ? u.pas.nazev : `páska ${fmt(u.w, 1)} mm` });
      const jm = { sesunuti: svisly ? 'Sesunutí po sloupu' : 'Posun podél trubky', klopeni: 'Překlopení horní hrany', pootoceni: svisly ? 'Pootočení boční silou' : 'Pootočení kolem trubky' };
      const vz = { sesunuti: svisly ? 'T = S·G / (n·(2μk + μp·π))' : 'T = S·Fb / (n·(2μk + μp·π))', klopeni: 'T = S·G·a / (2·n·Ly/2)', pootoceni: svisly ? 'T = S·Fb·a / (R·n·(2μk + μp·π))' : 'T = S·(G + Fb)·a / (R·n·(2μk + μp·π))' };
      for (const kl of ['sesunuti', 'klopeni', 'pootoceni']) if (T[kl] > 0) radky.push({ nazev: jm[kl], hodnota: T[kl], mez: Tdov, jedn: 'N', vyuziti: T[kl] / Tdov, pozn: vz[kl] });
      const Ltun = 2 * Math.min(u.xVen, o.xo + 2);
      const tlak = 2 * Tdov / (u.w * Ltun);
      radky.push({ nazev: 'Tlak pásky na stěnu tunelu', hodnota: tlak, mez: 1.5 * dov, jedn: 'MPa', vyuziti: tlak / (1.5 * dov), pozn: `2·T / (šířka × délka tunelu ${fmt(Ltun, 0)} mm)` });
      const tNad = Math.max(0.5, o.Zt - u.zt1);
      const strih = 2 * Tdov / (2 * Ltun * tNad);
      radky.push({ nazev: 'Střih materiálu nad tunelem', hodnota: strih, mez: tauZ, jedn: 'MPa', vyuziti: strih / tauZ, pozn: `nad tunelem ${fmt(tNad, 1)} mm, přes vrstvy` });
      if (r.vyuziti > 1) {
        const n2 = Math.min(6, Math.ceil(nr * r.vyuziti));
        hl('varovani', `Potřebná síla v pásce ${fmt(Tpotr, 0)} N je víc, než ${r.prvek} spolehlivě unese (${fmt(Tdov, 0)} N) – podložka může sjet nebo se pootočit.`, ['upev.rad', 'upev.paska', 'upev.roztec', 'sedlo.vlozka'],
          n2 > nr && n2 <= 4 && (o.Ly - u.wt - 4) / Math.max(1, n2 - 1) >= u.wt + 4 ? { text: `${n2} řady`, zmeny: { 'upev.rad': n2, 'upev.roztec': Math.floor((o.Ly - u.wt - 6) / Math.max(1, n2 - 1)) } } : undefined);
        if (!/^pryz/.test(m.treni)) hl('info', 'Pryžová vložka v sedle zvýší tření asi 2,5× – stačí slabší stažení.', 'sedlo.vlozka', { text: 'vložka 1,5 mm', zmeny: { 'sedlo.vlozka': 1.5, 'mech.treni': m.treni.replace('plast_', 'pryz_').replace('pryz_nerez', 'pryz_ocel') } });
      } else if (r.vyuziti > 0.7) hl('info', `Páska je využitá na ${fmt(r.vyuziti * 100, 0)} % – utáhněte pořádně a po čase dotáhněte (plast sedá).`, 'upev.rad');
    } else if (u.druh === 'trmen') {
      const d = u.d, Mt = MOMENT_TRMEN[p.upev.zavit];
      const Fsroub = Mt * 1000 / (0.2 * d), Apod = Math.PI / 4 * ((2.1 * d) ** 2 - (d + 1) ** 2), Fplast = 1.5 * dov * Apod;
      const Fnoha = Math.min(Fsroub, Fplast), Nrad = 2 * Fnoha;
      const tr = mu * Nrad * o.kSedla + MU_PASKA * Nrad * Math.PI / 2;
      const kap = (svisly ? tr : tr * R / a) * nr;
      Object.assign(r, { Fnoha, Fsroub, Fplast, Mt, prvek: `U-třmen ${p.upev.zavit}`, vyuziti: (svisly ? S * G : S * (G + Fb)) / kap });
      radky.push({ nazev: 'Síla v noze třmenu', hodnota: Fnoha, mez: Fplast, jedn: 'N', vyuziti: Fnoha / Fplast, pozn: `utaženo ${fmt(Mt, 0)} N·m; omezeno otlačením pod podložkou` });
      radky.push({ nazev: svisly ? 'Sesunutí po sloupu' : 'Pootočení kolem trubky', hodnota: svisly ? S * G : S * (G + Fb), mez: kap, jedn: 'N', vyuziti: r.vyuziti, pozn: svisly ? 'S·G proti tření všech třmenů' : 'síla na rameni a přepočtená na obvod' });
      if (r.vyuziti > 1) hl('varovani', `Třmeny ${p.upev.zavit} třením neudrží krabici s bezpečností ${fmt(S, 1)} (využití ${fmt(r.vyuziti * 100, 0)} %).`, ['upev.rad', 'upev.zavit', 'sedlo.vlozka']);
      if (Fsroub > Fplast * 1.2) hl('info', `Matici třmenu utahujte s citem (≈ ${fmt(Mt * Fplast / Fsroub, 1)} N·m) – víc už plast pod podložkou otlačí.`, 'upev.zavit');
    } else if (u.druh === 'vruty' || u.druh === 'nyt') {
      const d = u.d, nyt = u.druh === 'nyt';
      const Fs1 = nyt ? NYT[u.zavit] : vrutStrih(d), Lz = 6 * d, Fv1 = nyt ? NYT[u.zavit] : vrutVytazeni(d) * Lz;
      const otl = d * Math.max(2, o.Zt) * 1.5 * dov;
      const strihKap = Math.min(nr * Fs1, nr * otl);
      const ram = u.rady.map(x => x.y + Ly / 2), vytah = S * G * a * Math.max(...ram) / ram.reduce((s2, x) => s2 + x * x, 0);
      Object.assign(r, { prvek: nyt ? `šrouby ${u.zavit} do nýtovacích matic` : `vruty Ø ${fmt(d)}`, vyuziti: Math.max(S * G / strihKap, vytah / Fv1) });
      radky.push({ nazev: nyt ? 'Střih šroubů tíhou krabice' : 'Střih vrutů tíhou krabice', hodnota: S * G, mez: strihKap, jedn: 'N', vyuziti: S * G / strihKap, pozn: `${nr} × ${fmt(Fs1, 0)} N, otlačení plastu ${fmt(otl, 0)} N` });
      radky.push({ nazev: nyt ? 'Vytržení horní nýtovací matice' : 'Vytržení horního vrutu (klopení)', hodnota: vytah, mez: Fv1, jedn: 'N', vyuziti: vytah / Fv1, pozn: nyt ? 'typická únosnost matice v oceli' : `zašroubováno ${fmt(Lz, 0)} mm do dřeva` });
      if (r.vyuziti > 1) hl('varovani', nyt ? `Šrouby do nýtovacích matic jsou přetížené (${fmt(r.vyuziti * 100, 0)} %) – přidejte řadu nebo větší závit.` : `Vruty Ø ${fmt(d)} jsou přetížené (${fmt(r.vyuziti * 100, 0)} %) – přidejte řadu nebo silnější vruty.`, nyt ? ['upev.rad', 'upev.nytZavit'] : ['upev.rad', 'upev.d']);
    } else if (u.druh === 'objimka') {
      const ob = o.obj, n = ob.ys.length, Mt = MOMENT_OBJ[ob.zavit];
      const Fsroub = Mt * 1000 / (0.2 * ob.d), Apod = Math.PI / 4 * ((ob.S * 1.15) ** 2 - (ob.d + 0.5) ** 2), Fplast = 1.5 * dov * Apod;
      const F1 = Math.min(Fsroub, Fplast), Fside = n * F1;
      const trosa = mu * Math.PI * Fside;                                  // axiálně
      const vyuz = svisly ? Math.max(S * G / trosa, Fb > 0 ? S * Fb * a / (trosa * R) : 0) : S * (G + Fb) * a / (trosa * R);
      Object.assign(r, { prvek: `objímka ${n * 2} × ${ob.zavit}`, vyuziti: vyuz, F1, Fsroub, Fplast, Mt });
      radky.push({ nazev: 'Předpětí šroubu objímky', hodnota: F1, mez: Fplast, jedn: 'N', vyuziti: F1 / Fplast, pozn: `${fmt(Mt, 1)} N·m; omezeno otlačením pod maticí` });
      radky.push({ nazev: svisly ? 'Sesunutí po sloupu' : 'Pootočení kolem trubky', hodnota: svisly ? S * G : S * (G + Fb) * a / R, mez: trosa, jedn: 'N', vyuziti: svisly ? S * G / trosa : S * (G + Fb) * a / (trosa * R), pozn: 'tření objímky μ·π·ΣF (dělená svěrka)' });
      if (svisly && Fb > 0) radky.push({ nazev: 'Pootočení boční silou', hodnota: S * Fb * a / R, mez: trosa, jedn: 'N', vyuziti: S * Fb * a / (trosa * R), pozn: 'moment na obvodu sloupu' });
      if (vyuz > 1) hl('varovani', `Objímka třením neudrží krabici (využití ${fmt(vyuz * 100, 0)} %) – víc šroubů, větší závit nebo pryžová vložka.`, ['objimka.sroubu', 'objimka.zavit', 'sedlo.vlozka']);
      hl('info', `Šrouby objímky utahujte do ≈ ${fmt(Mt * Math.min(1, Fplast / Fsroub), 1)} N·m křížem, ať se půlky stáhnou rovnoměrně.`, 'objimka.zavit');
    } else if (u.druh === 'magnety') {
      const nM = u.pozice.length * nr, kont = o.dutina.typ === 'poly' ? 0.9 : 0.5;
      const F1 = K.silaMagnetu(u.Dm, u.hm, m.nater + 0.05) * kont, N1 = nM * F1;
      const sesun = MU_MAGNET * N1, odtrh = N1;
      const potrS = svisly ? S * G : S * Fb, potrO = svisly ? S * G * a / (Ly / 2) : S * (G + Fb) * a / Math.max(10, R);
      Object.assign(r, { prvek: `${nM} magnety Ø ${fmt(u.Dm)} × ${fmt(u.hm)}`, vyuziti: Math.max(potrS / sesun, potrO / odtrh), F1 });
      radky.push({ nazev: 'Přídržná síla magnetů', hodnota: N1, mez: N1, jedn: 'N', vyuziti: 0, pozn: kont < 0.7 ? `${nM} × ${fmt(F1, 0)} N (mezera ${fmt(m.nater, 2)} mm, kulatý sloup – čárový dotyk)` : `${nM} × ${fmt(F1, 0)} N (mezera ${fmt(m.nater, 2)} mm, plochý dotyk)` });
      radky.push({ nazev: svisly ? 'Sesunutí po sloupu' : 'Posun', hodnota: potrS, mez: sesun, jedn: 'N', vyuziti: potrS / sesun, pozn: `tření magnet – ocel μ ${fmt(MU_MAGNET, 2)}` });
      radky.push({ nazev: 'Odtržení horní hrany (klopení)', hodnota: potrO, mez: odtrh, jedn: 'N', vyuziti: potrO / odtrh, pozn: 'moment G·a na rameni poloviny desky' });
      if (r.vyuziti > 1) hl('varovani', `Magnety krabici neudrží (využití ${fmt(r.vyuziti * 100, 0)} %) – větší nebo víc magnetů, nebo jiné upevnění.`, ['upev.magnetD', 'upev.magnetH', 'upev.magnetu', 'upev.rad']);
    } else if (u.druh === 'vhb') {
      const sirka = o.druh === 'tvar' ? 2 * o.xe : 2 * o.alfa * (o.Rs || o.xe);
      const Apl = sirka * Ly, kap = VHB_DLOUHODOBE * Apl;
      const potr = svisly ? S * G : S * (G + Fb);
      Object.assign(r, { prvek: `VHB ${fmt(sirka, 0)} × ${fmt(Ly, 0)} mm`, vyuziti: potr / kap });
      radky.push({ nazev: 'Dlouhodobá únosnost VHB ve smyku', hodnota: potr, mez: kap, jedn: 'N', vyuziti: potr / kap, pozn: `${fmt(Apl / 100, 0)} cm² × ${fmt(VHB_DLOUHODOBE * 1000, 1)} kPa (krátkodobě ≈ 300× víc)` });
      if (r.vyuziti > 1) hl('varovani', `Páska VHB dlouhodobě neunese krabici ${fmt(m.hmotnost, 2)} kg (využití ${fmt(r.vyuziti * 100, 0)} %) – zvětšete plochu nebo přidejte stahovací pásku.`, ['upev.druh', 'deska.H', 'sedlo.uhel']);
    } else Object.assign(r, { prvek: 'bez upevnění', vyuziti: 0 });

    /* klip: síla nasazení a přídržná síla ramen */
    if (o.klip && o.klip.delta !== undefined) {
      const kl = o.klip, I = Ly * kl.tl ** 3 / 12, F1 = 3 * mat.E * I * kl.delta / Math.pow(kl.L, 3);
      const drz = 2 * F1 * 0.6 * mu;
      const potr = svisly ? S * G : S * (G + Fb);
      r.klip = { F1, drz };
      radky.push({ nazev: 'Síla nasazení klipu', hodnota: 2 * F1, mez: 2 * F1, jedn: 'N', vyuziti: 0, pozn: `rozevření ${fmt(kl.delta, 1)} mm na rameno, E ${fmt(mat.E, 0)} MPa` });
      if (u.druh === 'zadne') {
        r.vyuziti = potr / Math.max(0.1, drz);
        radky.push({ nazev: 'Klip drží jen třením', hodnota: potr, mez: drz, jedn: 'N', vyuziti: r.vyuziti, pozn: 'předpětí ramen × tření' });
        if (r.vyuziti > 1) hl('varovani', `Klip sám krabici neudrží (využití ${fmt(r.vyuziti * 100, 0)} %) – přidejte stahovací pásku nebo zvětšete opásání.`, ['upev.druh', 'klip.uhel', 'klip.tl'],
          { text: 'stahovací páska', zmeny: { 'upev.druh': 'stahovaci', 'upev.paska': 'stah36', 'upev.sirka': 3.6, 'upev.tl': 1.1, 'upev.rad': 1, 'upev.roztec': 0 } });
      }
    }

    /* úchyty krabice */
    const n = kb.otvory.filter(h => h.role === 'krabice').length;
    if (n) {
      const ot = kb.otvory.filter(h => h.role === 'krabice');
      const vs = ot.map(h => h.v), vmax = Math.max(...vs), vmin = Math.min(...vs);
      const horni = ot.filter(h => h.v > vmax - 1).length || 1;
      const rameno = vmax - vmin > 1 ? vmax - vmin : 0, e = m.vylozeni;
      const Ftah = svisly ? (rameno > 0 ? S * G * e / (rameno * horni) : S * G * e / Math.max(10, kb.d * 3) / n) : S * G / n;
      let kap = 0, popis = '';
      const k = p.krab;
      if (o.rychlo) { kap = 2 * o.rychlo.delka * Math.min(o.rychlo.h, 4) * tauZ; popis = 'rybina – střih hran drážky'; }
      else if (k.prvek === 'matice' || k.prvek === 'pruchozi' || k.prvek === 'keyhole') {
        const obvod = k.prvek === 'matice' ? 3 * kb.S : k.prvek === 'keyhole' ? Math.PI * kb.dc : Math.PI * 2 * kb.d;
        const tl = k.prvek === 'pruchozi' ? Math.max(1, o.td) : k.stena;
        kap = obvod * tl * tauZ; popis = `protržení stěny ${fmt(tl, 1)} mm před ${k.prvek === 'matice' ? 'maticí' : k.prvek === 'keyhole' ? 'hlavou' : 'podložkou'}`;
      } else if (k.prvek === 'vlozka') { kap = (VYTAZENI_VLOZKY[k.zavit] || 1000) / BEZPECNOST_MAT; popis = 'vytržení vložky (typické / 2,5)'; }
      else { kap = Math.PI * kb.d * kb.hl * 0.5 * tauZ; popis = `závit samořezu ${fmt(kb.hl, 0)} mm v plastu`; }
      if (k.vzor === 'mrizka') kap *= 1;
      r.krabice = { Ftah, kap, vyuziti: Ftah / kap };
      radky.push({ nazev: 'Vytržení horního úchytu krabice', hodnota: Ftah, mez: kap, jedn: 'N', vyuziti: Ftah / kap, pozn: popis });
      if (Ftah > kap) hl('varovani', `Úchyty krabice jsou přetížené (${fmt(Ftah / kap * 100, 0)} %) – silnější šroub, matice místo samořezu, nebo silnější stěna.`, ['krab.prvek', 'krab.zavit', 'krab.stena', 'tisk.perimetru', 'tisk.vypln', 'tisk.material', 'krab.hloubka']);
    }

    r.perimetru = r.vyuziti > 0.6 || (r.krabice && r.krabice.vyuziti > 0.5) ? 5 : 4;
    r.vypln = m.hmotnost > 3 || r.vyuziti > 0.6 ? 40 : 25;
    r.maxV = Math.max(r.vyuziti || 0, r.krabice ? r.krabice.vyuziti : 0, ...radky.map(x => x.vyuziti));
    if (m.hmotnost > 5 && o.td < 5) hl('info', `Krabice ${fmt(m.hmotnost, 1)} kg: deska ${fmt(o.td, 1)} mm se může prohýbat – zvažte 5–6 mm.`, 'deska.tl', { text: 'deska 5 mm', pole: 'deska.tl', hodnota: 5 });
    if (p.tisk.perimetru < r.perimetru && r.maxV > 0.5) hl('info', `Doporučeno ${r.perimetru} perimetrů (zadáno ${p.tisk.perimetru}).`, 'tisk.perimetru', { text: `${r.perimetru} perimetrů`, pole: 'tisk.perimetru', hodnota: r.perimetru });
    return r;
  }

  const API = { spocitej, soucinitelTisku, BEZPECNOST_MAT, MU_PASKA, MU_MAGNET, MOMENT_TRMEN, MOMENT_OBJ, NYT, VYTAZENI_VLOZKY, VHB_DLOUHODOBE };
  if (uzel) module.exports = API; else window.SLK_MECH = API;
})();
