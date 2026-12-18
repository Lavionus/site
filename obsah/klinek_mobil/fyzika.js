/* Klínek pod mobil – fyzika a ergonomie (bez DOM, běží i v node).
   spocitej(p, o, mDilu?) → {ergo, polohy: [{…} pro každou polohu telefonu], hlaseni}
   Ergonomie: displej kolmo k pohledu = úhel sklonu α = atan(vzdálenost očí / (výška očí − výška středu displeje)).
   Statika telefonu stojícího spodní hranou na stole a opřeného zády o plochu klínu (klínek, otočný, stupně):
     moment k hraně na stole: N·s_N = G·x_T  (síla od klínu kolmo na záda v místě s_N, x_T = vodorovná vzdálenost těžiště);
     vodorovně: tření na hraně f = N·sin α − F_t·cos α, svisle R = G − N·cos α − F_t·sin α (F_t ≤ μ_klín·N = tření o klín).
     Telefon nesklouzne, když f ≤ μ_hrana·R; klín se neposune, když f ≤ μ_dílu·(N·cos α + F_t·sin α + G_klínu).
     Překlopení dozadu: těžiště vodorovně za koncem opory. Klepnutí kolmo na horní hranu displeje zvedne spodní hranu,
     když F·(L − s_konec) > G·(x_konec − x_T).
   Rampa: telefon leží celý na rampě, sklouznutí drží zarážka (bez ní tan α ≤ μ), klepnutí jen u přečnívajícího telefonu.
   Tření jsou orientační (KLIN.TRENI, ověřit). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.KLIN;
  const fmt = K.fmt, g0 = 9.81, deg = r => r * 180 / Math.PI;

  /** Ideální úhel z polohy očí (displej kolmo k pohledu) pro výšku středu displeje hc. */
  function idealniUhel(oci, vzdalenost, hc = 15) {
    const dz = Math.max(1, oci - hc);
    return deg(Math.atan(vzdalenost / dz));
  }

  function spocitej(p, o, mDilu) {
    o = o || K.odvozene(p);
    const H = [], polohy = [];
    const pridej = (uroven, pole, text, extra) => H.push(Object.assign({ uroven, pole, text }, extra || {}));
    if (o.chyba) return { ergo: null, polohy, hlaseni: H };
    const L = o.L, T = o.T, G = o.m * g0;
    const mu = K.TRENI, obal = p.treni.obal, stul = p.treni.stul;
    // drážkovaná plocha a TPU vložka se u vlastního profilu nedělají – záda leží na hladkém tisku
    const muZada = mu.zada[obal][p.druh === 'vlastni' ? 'hladky' : p.druh === 'klinek' || p.druh === 'rampa' ? p.protiskluz.povrch : (p.protiskluz.povrch === 'tpu' ? 'hladky' : p.protiskluz.povrch)];
    const muHrana = mu.hrana[obal][stul];
    const muDil = mu.dil[o.noz ? 'guma' : 'tisk'][stul];
    // hmotnost dílu: z modelu, jinak z plochy profilu × šířka × 1,25 g/cm³ × 60 % (výplň tisku)
    const plocha = Math.abs(K.plochaPoly(o.P));
    const mKlin = mDilu !== undefined ? mDilu : plocha * o.W / 1000 * 1.25 * 0.6 / 1000;
    const Gk = mKlin * g0;

    for (const c of o.konfig) {
      const a = c.alfa, sa = Math.sin(a), ca = Math.cos(a);
      const r = { uhel: c.uhel, alfa: a };
      // těžiště telefonu (vodorovně od spodní hrany / rohu zarážky) a výška středu displeje
      const xT = (L / 2) * ca - (T / 2) * sa, zT = (L / 2) * sa + (T / 2) * ca;
      r.xT = xT; r.zT = zT;
      const zSpodni = c.C ? c.C[1] : 0;
      r.hc = zSpodni + (L / 2) * sa + T * ca;
      if (c.opora === 'rampa') {
        const Lr = c.Lr !== undefined ? c.Lr : o.Lr;   // vlastní profil: délka stěny od zarážky
        const sKon = Math.min(L, Lr), xKon = sKon * ca;
        r.rezerva = xKon - xT;
        r.prevrz = r.rezerva < 0;
        r.klouzani = { potreba: Math.tan(a), muZada, drziZarazka: true };
        r.Fklep = L > Lr + 1 ? G * Math.max(0, xKon - xT) / (L - Lr) : Infinity;
        r.posunDilu = 0;
        polohy.push(r);
        continue;
      }
      const s0 = Math.max(0, c.s0), sKon = Math.min(L, c.s1);
      const sN = 0.25 * s0 + 0.75 * sKon;   // výslednice opory blíž konci (telefon se opírá hlavně o zadní část plochy)
      const N = G * xT / Math.max(1, sN);
      r.N = N;
      const xKon = sKon * ca;
      r.rezerva = xKon - xT;          // vodorovně: konec opory před / za těžištěm
      // tření na hraně: bez tření o klín a s plným třením o klín
      const f0 = N * sa, R0 = G - N * ca;
      const Ft = Math.min(muZada * N, N * sa / Math.max(1e-6, ca));
      const f1 = Math.max(0, N * sa - Ft * ca), R1 = G - N * ca - Ft * sa;
      r.muPotreba0 = R0 > 0 ? f0 / R0 : Infinity;
      r.muPotreba = R1 > 0 ? f1 / R1 : Infinity;
      r.muHrana = muHrana; r.muZada = muZada;
      r.prevrz = r.rezerva < 0 || R1 <= 0;
      r.klouze = r.muPotreba > muHrana;
      // posun dílu dozadu: vodorovná síla f0 (bez tření o záda – nejhorší) proti tření dílu o stůl
      const zat = N * ca + Gk;
      r.muDilPotreba = zat > 0 ? f0 / zat : Infinity;
      r.muDil = muDil;
      r.posouvaSe = r.muDilPotreba > muDil;
      // klepnutí na horní hranu
      r.Fklep = sKon >= L - 0.5 ? Infinity : G * Math.max(0, xKon - xT) / (L - sKon);
      r.stupen = c.opora === 'stupen';
      polohy.push(r);
    }
    // ergonomie (pro první / zvolenou polohu)
    const iK = Math.min(polohy.length, Math.max(1, p.nahled.poloha)) - 1, r0 = polohy[iK];
    const hc = r0 ? r0.hc : 15;
    const ideal = idealniUhel(p.ergo.oci, p.ergo.vzdalenost, hc);
    const ergo = { ideal, hc, beta: 90 - ideal, odchylka: r0 ? ideal - r0.uhel : 0, mKlin };

    // hlášení
    polohy.forEach((r, i) => {
      const u = fmt(r.uhel, r.uhel % 1 ? 1 : 0);
      // vlastní profil: poloha na dvou hranách vzniká i mimoděk (přes vršek zarážky…) – hlásí se, jen když je zvolená
      if (o.konfig[i].zpusob === 'hrany' && i !== iK) return;
      if (r.prevrz) pridej('chyba', ['geom.podepreni', 'geom.delkaRampy', 'geom.velikost'], r.rezerva < 0 ? `Při ${u}° je těžiště telefonu ${fmt(-r.rezerva, 0)} mm za koncem opory – telefon se překlopí dozadu.` : `Při ${u}° je opora skoro pod těžištěm – telefon se překlopí dozadu.`,
        { navrhy: p.druh === 'klinek' ? [{ text: '', zmeny: { 'geom.podepreni': Math.min(100, Math.ceil(p.geom.podepreni + 10)) } }] : p.druh === 'rampa' ? [{ text: '', zmeny: { 'geom.delkaRampy': Math.ceil(L * 0.65) } }] : [] });
      if (r.klouze && !r.prevrz) {
        const navrhy = [];
        if ((p.druh === 'klinek') && p.protiskluz.povrch !== 'tpu') navrhy.push({ text: '', zmeny: { 'protiskluz.povrch': 'tpu' } });
        if (p.druh === 'klinek' && p.geom.podepreni < 95) navrhy.push({ text: '', zmeny: { 'geom.podepreni': Math.min(100, p.geom.podepreni + 15) } });
        pridej('varovani', ['protiskluz.povrch', 'treni.stul', 'geom.uhel'], `Při ${u}° může spodní hrana telefonu ujet k vám – potřebuje tření ${fmt(r.muPotreba, 2)}, ${K.NAZVY.obal[obal]} na podložce „${K.NAZVY.stul[stul]}“ má asi ${fmt(r.muHrana, 2)}. Pomůže TPU vložka, menší úhel nebo podložka pod telefon.`, { navrhy });
      }
      if (r.posouvaSe && !r.prevrz && i === iK) pridej('varovani', ['protiskluz.nozicky', 'treni.stul'], p.protiskluz.nozicky ? `Při ${u}° telefon tlačí díl dozadu – na podložce „${K.NAZVY.stul[stul]}“ se může posunout i s nožičkami (potřeba tření ${fmt(r.muDilPotreba, 2)}, je asi ${fmt(r.muDil, 2)}).` : `Při ${u}° telefon tlačí díl dozadu – na podložce „${K.NAZVY.stul[stul]}“ se může posunout (potřeba tření ${fmt(r.muDilPotreba, 2)}, je asi ${fmt(r.muDil, 2)}).`,
        { navrhy: p.protiskluz.nozicky ? [] : [{ text: 'gumové nožičky', zmeny: { 'protiskluz.nozicky': 4 } }] });
      if (Number.isFinite(r.Fklep) && !r.prevrz) {
        if (r.Fklep < 0.5) pridej('varovani', ['geom.podepreni', 'geom.delkaRampy'], `Při ${u}° klepnutí silou ${fmt(r.Fklep, 2)} N na horní okraj displeje zvedne spodní hranu – podepřete telefon blíž konci.`,
          { navrhy: p.druh === 'klinek' ? [{ text: '', zmeny: { 'geom.podepreni': Math.min(100, p.geom.podepreni + 15) } }] : p.druh === 'rampa' ? [{ text: '', zmeny: { 'geom.delkaRampy': Math.ceil(Math.min(L - 5, o.Lr + 25)) } }] : [] });
        else if (r.Fklep < 1.5) pridej('info', ['geom.podepreni'], `Při ${u}° klepnutí na horní okraj displeje silou nad ${fmt(r.Fklep, 1)} N telefon nadzvedne (běžné ťuknutí ≈ 1 N).`);
      }
    });
    if (r0 && Math.abs(ergo.odchylka) > 25) pridej('info', ['ergo.oci', 'geom.uhel'], `Pro oči ve výšce ${fmt(p.ergo.oci, 0)} mm a ${fmt(p.ergo.vzdalenost, 0)} mm od telefonu by byl displej kolmo k pohledu při ${fmt(ideal, 0)}° – teď se díváte o ${fmt(Math.abs(ergo.odchylka), 0)}° šikmo.`);
    return { ergo, polohy, hlaseni: H, muZada, muHrana, muDil };
  }

  const API = { spocitej, idealniUhel };
  if (uzel) module.exports = API; else window.KLIN_FYZ = API;
})();
