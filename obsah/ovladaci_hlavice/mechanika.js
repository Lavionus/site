/* Ovládací hlavice – mechanika (bez DOM, běží i v node). Orientační výpočty, ne náhrada zkoušky:
   - moment rukou podle průměru a tvaru úchopu (odhad z typických sil prstů / dlaně),
   - osová síla šroubu z momentu M = k · F · d (k ≈ 0,2 pro suchý ocelový závit),
   - otlačení plastu v rozích šestihranu, krut stěny pouzdra, ohyb laloku, tlak a protržení dna pod hlavou / maticí,
     střih tištěného závitu, vytržení zatavovací vložky (typické hodnoty),
   - doporučení stěny, perimetrů a výplně.
   Dovolené napětí = pevnost tištěného dílu / 2,5 (rozptyl tisku, tečení plastu); střih = 0,5 ×, tlak = 1,5 × dovolené. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.OVH;
  const fmt = K.fmt;
  const BEZPECNOST = 2.5;
  /** Tečná síla ruky na obvodu (N, dospělý, odhad): konečky prstů, celá ruka kolem, dlaň shora. */
  const SILA = { prsty: 45, ruka: 80, dlan: 110 };
  /** Vytržení zatavovací vložky z PLA/PETG (N, typické hodnoty – ověřit u výrobce vložky). */
  const VYTAZENI = { M3: 700, M4: 900, M5: 1100, M6: 1400, M8: 1800, M10: 2200, M12: 2600 };

  /** Jak se hlavice drží a kolikrát lépe než hladký válec přenese moment (tvarový styk laloků). */
  function uchop(p, o) {
    const D = p.telo.prumer;
    let druh = D < 34 ? 'prsty' : D < 48 ? 'ruka' : 'dlan';
    if (p.druh === 'hrib' && p.hrib.tvar === 'dlan' && D >= 40) druh = 'dlan';
    let f = 1, popis = 'vroubkování';
    if (p.druh === 'hvezdice') { f = p.hvezdice.laloku <= 6 ? 1.45 : 1.3; popis = `${p.hvezdice.laloku} laloků – tvarový styk`; }
    else if (p.druh === 'tulipan') { f = 1.5; popis = `${p.tulipan.laloku} velké laloky – tvarový styk`; }
    else if (p.druh === 'vroubek') { f = { primy: 1, krizovy: 1.05, sikmy: 0.95, drazky: 1.05 }[p.vroubek.typ]; popis = K.NAZVY.vroubek[p.vroubek.typ]; }
    else { f = o.prohl ? 1.1 : p.hrib.tvar === 'koule' ? 0.7 : 0.8; popis = o.prohl ? `${o.prohl.n} prohlubní pro prsty` : 'hladký tvar – drží se třením'; }
    return { druh, f, popis, F: SILA[druh] };
  }

  function spocitej(p, o) {
    const k = o.kapsa, mat = K.MATERIALY[p.tisk.material];
    const dov = mat.sigma / BEZPECNOST, dovZ = mat.sigmaZ / BEZPECNOST, tau = 0.5 * dov;
    const u = uchop(p, o);
    const Mruka = u.F * u.f * o.R / 1000;                       // N·m
    const M = p.mech.moment > 0 ? p.mech.moment : Mruka;
    const Mn = M * 1000;                                        // N·mm
    const F = Mn / (p.mech.k * k.d);                            // osová síla šroubu (N)
    const r = [], H = [];
    const radek = (nazev, hodnota, jedn, mez, pozn, pole) => { r.push({ nazev, hodnota, jedn, mez, vyuziti: mez > 0 ? hodnota / mez : 0, pozn, pole }); };

    // 1) otlačení v rozích šestihranu / kolíku krytky (síla na 6 ploch v rameni ~0,4·E, styčná plocha čtvrtina strany)
    if (k.tvar === 'hex') {
      const E = k.s * 2 / Math.sqrt(3), Ff = Mn / (6 * 0.4 * E), A = 0.25 * (E / 2) * k.h;
      radek('Otlačení v rozích šestihranu', Ff / A, 'MPa', dov, `síla na plochu ${fmt(Ff, 0)} N, styk ${fmt(A, 1)} mm²`, 'naboj.prumer');
    }
    if (k.typ === 'inbus' && p.pouzdro.pojistka === 'kolik' && o.krytka && o.krytka.kolik) {
      const E = k.sk * 2 / Math.sqrt(3), Ff = Mn / (6 * 0.4 * E), A = 0.25 * (E / 2) * 0.6 * k.t;
      radek('Kolík krytky v inbusu', Ff / A, 'MPa', dov, `kolík s ${fmt(k.sk, 1)} – jen proti povolení, ne k utahování`, 'pouzdro.pojistka');
    }
    if (k.typ === 'vrat') {
      const Ff = Mn / (4 * 0.4 * k.a * Math.SQRT2), A = 0.25 * k.a * (k.f - 0.5);
      radek('Otlačení u čtyřhranu', Ff / A, 'MPa', dov, `čtyřhran ${fmt(k.a, 2)} × ${fmt(k.f, 1)} mm`, 'telo.vyska');
    }
    // 2) krut stěny kolem pouzdra
    const zA = k.stena[0], zB = Math.min(o.Ztop, k.stena[1]);
    const Ro = o.rObrysMin(zA, zB), Ri = k.rK;
    if (Ro > Ri) {
      const J = Math.PI / 2 * (Ro ** 4 - Ri ** 4);
      radek('Krut stěny kolem pouzdra', Mn * Ro / J, 'MPa', tau, `stěna ${fmt(Ro - Ri, 2)} mm (Ø ${fmt(2 * Ro, 1)} kolem Ø ${fmt(2 * Ri, 1)})`, o.hub && zA < o.zG ? 'naboj.prumer' : 'telo.prumer');
    }
    // 3) ohyb laloku – ruka tlačí na dva laloky na obvodu
    if (p.druh === 'hvezdice' || p.druh === 'tulipan') {
      const Fl = Mn / (2 * o.R);
      const b = Math.max(1, o.Zr - o.zK - o.ct * 0.5);
      const w = p.druh === 'hvezdice' ? o.hv.koren : 1.4 * o.tu.rl;
      const L = p.druh === 'hvezdice' ? o.hv.h : o.R - o.tu.rc;
      radek('Ohyb laloku u kořene', 6 * Fl * L / (b * w * w), 'MPa', dov, `síla ${fmt(Fl, 0)} N na lalok, kořen ${fmt(w, 1)} × ${fmt(b, 1)} mm`, p.druh === 'hvezdice' ? 'hvezdice.zaobUvnitr' : 'tulipan.sirka');
    }
    // 4) osová síla: dno pod hlavou / maticí, závit, vložka
    const dnoNese = k.otvira === 'nahore' || k.otvira === 'bok' || k.otvira === 'zadne';
    if (dnoNese) {
      const Dh = k.tvar === 'hex' ? k.s * 1.05 : k.s, A = Math.PI / 4 * (Dh * Dh - k.dS * k.dS);
      const t = Math.max(0.1, k.z0 - (k.typ === 'vrat' ? k.f : 0));
      radek(k.typ === 'matice' ? 'Tlak na dno pod maticí' : 'Tlak na dno pod hlavou', F / A, 'MPa', 1.5 * dov, `osová síla ${fmt(F, 0)} N na mezikruží ${fmt(A, 0)} mm² (v tlaku plast snese víc)`, 'pouzdro.odsazeni');
      radek('Protržení dna', F / (Math.PI * Dh * t), 'MPa', tau, `dno ${fmt(t, 1)} mm, obvod Ø ${fmt(Dh, 1)}`, 'pouzdro.odsazeni');
    }
    if (k.tvar === 'zavit') {
      const Le = Math.min(k.Lz, o.Ztop) - 1;
      radek('Střih tištěného závitu', F / (Math.PI * k.d * Le * 0.5), 'MPa', tau * dovZ / dov, `délka v záběru ${fmt(Le, 1)} mm, smyk mezi vrstvami`, 'pouzdro.hloubka');
    }
    if (k.typ === 'vlozka') radek('Vytržení vložky', F, 'N', VYTAZENI[k.vel], 'typická únosnost vložky v PLA/PETG – ověřit u výrobce', 'pouzdro.velikost');

    // doporučení tisku
    const stena = Ro - Ri, maxV = Math.max(0, ...r.map(x => x.vyuziti));
    // perimetry: běžně 4, při větším využití vyplnit stěnu kolem pouzdra (šířka dráhy ~0,45 mm)
    const perimetru = maxV > 0.6 ? Math.max(5, Math.min(10, Math.ceil(Math.min(stena, 4.5) / 0.45))) : maxV > 0.35 ? Math.max(4, Math.min(7, Math.ceil(Math.min(stena, 3) / 0.45))) : 4;
    const vypln = maxV > 0.6 ? 100 : maxV > 0.35 ? 60 : 40;
    for (const x of r) {
      if (x.vyuziti > 1) H.push({ uroven: 'varovani', pole: [x.pole], text: `Mechanika: ${x.nazev.toLowerCase()} ${fmt(x.hodnota, x.jedn === 'N' ? 0 : 1)} ${x.jedn} je víc než dovolených ${fmt(x.mez, x.jedn === 'N' ? 0 : 1)} ${x.jedn} při momentu ${fmt(M, 1)} N·m – zesilte, nebo počítejte s menším utažením.` });
    }
    if (maxV > 0.6) H.push({ uroven: 'info', pole: ['tisk.material'], text: `Mechanika: díl je využitý na ${fmt(maxV * 100, 0)} % – tiskněte s ${perimetru} perimetry a ${vypln} % výplní.` });
    return { uchop: u, Mruka, M, F, radky: r, maxV, perimetru, vypln, dov, tau, mat, hlaseni: H };
  }

  const API = { spocitej, uchop, SILA, VYTAZENI, BEZPECNOST };
  if (uzel) module.exports = API; else window.OVH_MECH = API;
})();
