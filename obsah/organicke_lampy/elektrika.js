/* ============================================================
   organicke_lampy/elektrika.js – elektrika, světlo, oteplení a stabilita lampy (bez DOM, běží i v node).
   elektrika(p, sitC, dr) → {useky, delka, prikon, proud, napeti, zdroj, odpor, svetlo, teplota, hlaseni, …}
   stabilita(p, model) → {hmotnosti, teziste, uhel, rezerva, potrebaZavazi, hlaseni}
   kusovnik(p, model, el) → řádky [{nazev, ks, pozn, druh: 'tisk'|'nakup'}]
   Hodnoty jsou orientační (typické hodnoty pásků, vláken a plniv – ověřit měřením).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.ORL;
  const fmt = K.fmt;
  const RHO_CU = 0.0175;          // Ω·mm²/m
  const R_PASKU = 0.3;            // Ω/m smyčky (obě vodivé cesty pásku) – typické pro 2 oz FPC, ověřit
  const K_TEPLA = { pasek: 4, neon: 4.5, filament: 3.5, retez: 1 };   // °C na W/m v drážce z plastu (hrubý odhad – ověřit teploměrem)
  const T_OKOLI = 25;
  const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
  const SVETLA_ADR = z => z.druh === 'pasek' && !!((K.SVETLA.pasek[z.typ] || {}).adresovatelny);
  const odporE12 = R => { if (R <= 0) return 0; const d = 10 ** Math.floor(Math.log10(R) - 1); for (const x of E12.concat([100])) if (x * d >= R - 1e-9) return x * d; return 100 * d; };

  function elektrika(p, sitC, dr, kanal) {
    const z = p.zdroj, el = p.elektro, H = [], hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole, oprava });
    const useky = [];
    for (const c of sitC.cesty) {
      // tam a zpět: úsek se špičkou vede nahoru, přes otočku a zpět dolů – oba konce u paty
      for (const car of K.caryCesty(c, p, dr, 2)) if (car.L > 1) useky.push({ jmeno: c.jmeno + (car.strana ? ` ${car.strana}` : ''), L: car.L, cesta: sitC.cesty.indexOf(c), s0: c.sSvetla0, s1: c.sSvetla1,
        obaKonce: !!(c.nohaZ && c.nohaK) || !!car.otocka, otocka: car.otocka || null, rOtocky: car.rOtocky || 0 });
    }
    const delka = useky.reduce((s, u) => s + u.L, 0);
    const jas = z.jas / 100;
    // zdroj v jednom kuse: od napájení dutinou podstavy, průchody u pat, úseky v pořadí obejití a zpět k napájení.
    // Trasa v dutině je napjatá (doporučená trasa z výkresu) – k ní rezerva na prohnutí (% délky v dutině), na každý průchod
    // (ohyb pod hrdlem) a na oba konce u napájení (pájení). Rozpad: svítí viditelně (jazyky) / v podstavě / rezervy / celkem.
    let kus = null;
    if (kanal && kanal.jedenKus) {
      const sl = [], pr = K.hloubkaHrdla(p) + kanal.Lp, proc = (z.rezervaDutina || 0) / 100, rPr = z.rezervaPruchod || 0, rK = z.rezervaKonce || 0;
      let napjato = 0, rez = 0;
      const dutinou = seg => { napjato += seg.L; rez += seg.L * proc; sl.push({ typ: 'kanal', L: seg.L * (1 + proc), napjato: seg.L, jmeno: `dutinou ${seg.od} → ${seg.kam}` }); };
      const pruchod = jm => { napjato += pr; rez += rPr; sl.push({ typ: 'pruchod', L: pr + rPr, napjato: pr, jmeno: `průchod u paty (${jm})` }); };
      if (rK > 0) { sl.push({ typ: 'rezerva', L: rK, jmeno: 'konec u napájení (pájení)' }); rez += rK; }
      kanal.poradi.forEach((q, i) => {
        const seg = kanal.segmenty[i];
        if (seg) dutinou(seg);
        pruchod(q.jmeno);
        const u = useky.find(x => x.jmeno === q.jmeno);
        if (u) sl.push({ typ: 'usek', L: u.L, jmeno: q.jmeno, otocka: u.otocka, obraceny: q.obraceny });
        if (q.vystup) pruchod(q.jmeno);
      });
      const posl = kanal.segmenty[kanal.poradi.length];
      if (posl) dutinou(posl);
      if (rK > 0) { sl.push({ typ: 'rezerva', L: rK, jmeno: 'konec u napájení (pájení)' }); rez += rK; }
      let x = 0; for (const s of sl) { s.od = x; x += s.L; }
      const viditelne = sl.filter(s => s.typ === 'usek').reduce((a, s) => a + s.L, 0);
      // vPodstave = vše mimo jazyky (napjatá trasa + rezervy) – tolik pásku leží v podstavě
      kus = { segmenty: sl, L: x, potreba: x, viditelne, napjato, rezervy: rez, vPodstave: x - viditelne };
    }
    const o = { useky, delka, druh: z.druh, hlaseni: H, jas: z.jas, tamzpet: z.vedeni === 'tamzpet' };
    if (!useky.length) { hl('chyba', 'Lampa nemá žádný úsek pro světlo.'); return Object.assign(o, { prikon: 0, proud: 0, napeti: z.napeti, lm: 0 }); }
    let prikonLed = 0, prikon = 0, proud = 0, napeti = z.napeti, lm = 0, q = 0;
    if (z.druh === 'pasek' || z.druh === 'neon') {
      for (const u of useky) {
        u.kusDelka = z.krok > 0 ? Math.floor(u.L / z.krok) * z.krok : u.L;
        u.zbytek = u.L - u.kusDelka;
      }
      const L = useky.reduce((s, u) => s + u.kusDelka, 0);
      o.delkaZdroje = L;
      // jeden kus: zaokrouhlit NAHORU na krok střihu (dolů by pásek vyšel až o krok kratší, než je potřeba) – přebytek se
      // ustřihne u napájení nebo nechá v dutině. Samostatné kusy na jazyk: DOLŮ – kus musí do drážky dané délky vejít
      // (delší by přečníval z drážky), zbytek drážky zůstane bez světla (hlášení níže).
      if (kus) {
        const nakup = z.krok > 0 ? Math.ceil(kus.L / z.krok - 1e-9) * z.krok : kus.L;
        Object.assign(kus, { nakup, prebytek: nakup - kus.L });
        o.delkaZdroje = nakup; for (const u of useky) u.kusDelka = u.L;
      }
      // napájí se celá délka (i část v podstavě) – příkon a proud z ní; užitečné světlo jen z viditelné části (jazyky)
      prikonLed = o.delkaZdroje / 1000 * z.wm * jas;
      prikon = prikonLed; proud = prikon / napeti;
      lm = (kus ? kus.viditelne : o.delkaZdroje) / 1000 * z.wm * jas * z.lmw;
      if (kus) {
        kus.prikonPodstava = (o.delkaZdroje - kus.viditelne) / 1000 * z.wm * jas;
        const vP = fmt(o.delkaZdroje - kus.viditelne, 0), wP = fmt(kus.prikonPodstava, 2);
        hl('info', SVETLA_ADR(z) ? `Pásek v jednom kuse: v podstavě leží ${vP} mm, které svítí do dutiny a berou ${wP} W zbytečně – přelepte je černou izolepou, nebo je vypněte ve WLED segmentem (viz Elektrika).`
          : `Pásek v jednom kuse: v podstavě leží ${vP} mm, které svítí do dutiny a berou ${wP} W zbytečně – přelepte je černou izolepou (světlo neprosvítí podstavou).`, 'zdroj.rezervaDutina');
      }
      q = z.wm * jas;
      // úbytek podél nejdelšího úseku (napájení z jednoho konce)
      // úbytek podél nejdelšího úseku: napájení z jednoho konce (R·I·L/2), úsek s patou na obou koncích z obou konců (R·I·L/8)
      o.ubytekPasku = Math.max(...useky.map(u => { const l = u.kusDelka / 1000, I = l * z.wm * jas / napeti; return R_PASKU * I * l / (u.obaKonce ? 8 : 2); }));
      o.obaKonce = useky.some(u => u.obaKonce);
      // zdroj v jednom kuse = jeden pásek celé délky (i kus v podstavě), napájený z obou konců u konektoru: R·I·L/8 s celou délkou
      if (kus) { const l = o.delkaZdroje / 1000, I = l * z.wm * jas / napeti; o.ubytekPasku = R_PASKU * I * l / 8; o.obaKonce = true; }
      if (o.ubytekPasku / napeti > 0.05) hl('varovani', `Úbytek napětí podél pásku ${fmt(o.ubytekPasku, 2)} V (${fmt(o.ubytekPasku / napeti * 100, 0)} %) – konec bude tmavší, napájejte z obou konců.`);
      const nedelitelne = useky.filter(u => u.L >= z.krok && u.zbytek > z.krok * 0.6);
      if (nedelitelne.length && z.krok >= 25) hl('info', `Pásek se stříhá po ${fmt(z.krok, 0)} mm – na konci ${nedelitelne.length > 1 ? 'úseků' : 'úseku'} zůstane až ${fmt(Math.max(...nedelitelne.map(u => u.zbytek)), 0)} mm drážky bez světla.`, 'zdroj.krok');
    } else if (z.druh === 'filament') {
      let N = 0;
      for (const u of useky) { u.kusu = Math.floor((u.L + 0.5) / z.delka); u.zbytek = u.L - u.kusu * z.delka; N += u.kusu; }
      o.kusu = N;
      // nejlepší délka vláken z databáze (nejmenší nevyužitý zbytek)
      const navrhy = Object.entries(K.SVETLA.filament).filter(([k2]) => k2 !== 'vlastni').map(([k2, v]) => {
        const zb = useky.reduce((s, u) => s + (u.L - Math.floor((u.L + 0.5) / v.delka) * v.delka), 0), kusu = useky.reduce((s, u) => s + Math.floor((u.L + 0.5) / v.delka), 0);
        return { typ: k2, delka: v.delka, zbytek: zb, kusu };
      }).filter(x => x.kusu > 0).sort((a, b) => a.zbytek - b.zbytek);
      o.navrhDelky = navrhy[0] || null;
      const zbytek = useky.reduce((s, u) => s + u.zbytek, 0);
      if (!N) hl('chyba', `Trasa světla (${fmt(delka, 0)} mm) je kratší než jedno vlákno ${fmt(z.delka, 0)} mm – zvolte kratší vlákno.`, 'zdroj.typ',
        navrhy.length ? { text: `Vlákna ${fmt(navrhy[0].delka, 0)} mm`, zmeny: Object.assign({ 'zdroj.typ': navrhy[0].typ }, ...Object.entries(K.SVETLA.filament[navrhy[0].typ]).filter(([a]) => !['nazev'].includes(a)).map(([a, b]) => ({ ['zdroj.' + a]: b }))) } : undefined);
      else if (zbytek > 0.35 * z.delka * useky.length && navrhy.length && navrhy[0].typ !== z.typ && navrhy[0].zbytek < zbytek * 0.6)
        hl('info', `Z celých vláken ${fmt(z.delka, 0)} mm zbude ${fmt(zbytek, 0)} mm trasy bez světla; s vlákny ${fmt(navrhy[0].delka, 0)} mm jen ${fmt(navrhy[0].zbytek, 0)} mm.`, 'zdroj.typ',
          { text: `Vlákna ${fmt(navrhy[0].delka, 0)} mm`, zmeny: Object.assign({ 'zdroj.typ': navrhy[0].typ }, ...Object.entries(K.SVETLA.filament[navrhy[0].typ]).filter(([a]) => a !== 'nazev').map(([a, b]) => ({ ['zdroj.' + a]: b }))) });
      const If = z.proud / 1000 * jas;
      prikonLed = N * z.napeti * If;
      napeti = 5;
      proud = N * If;
      prikon = napeti * proud;
      // předřadný odpor na vlákno z 5 V
      const R = (napeti - z.napeti) / (z.proud / 1000);
      o.odpor = { R, E12: odporE12(R), P: (napeti - z.napeti) * z.proud / 1000 };
      // výkon na skutečném odporu E12 a rezistor s dvojnásobnou rezervou (v uzavřené plastové podstavě se nesmí přehřívat)
      o.odpor.PE12 = o.odpor.E12 > 0 ? (napeti - z.napeti) ** 2 / o.odpor.E12 : 0;
      o.odpor.Pdoporuc = [0.25, 0.5, 1, 2, 3, 5].find(x => x >= 2 * Math.max(o.odpor.P, o.odpor.PE12) - 1e-9) || 5;
      lm = prikonLed * z.lmw;
      q = z.napeti * z.proud / 1000 / (z.delka / 1000) * jas;
    } else {
      // řetěz: drátek vede po všech úsecích za sebou + 200 mm přívod
      const potreba = (kus ? kus.L : delka) + 200, delky = (K.SVETLA.retez[z.typ] || K.SVETLA.retez.vlastni).delky;
      const vybrana = delky.find(d => d >= potreba) || null;
      o.retezDelka = vybrana; o.retezPotreba = potreba;
      if (!vybrana) hl('varovani', `Trasa potřebuje ${fmt(potreba / 1000, 2)} m řetězu – nejdelší běžný má ${fmt(delky[delky.length - 1] / 1000, 0)} m, spojte dva.`);
      const n = Math.floor(delka / z.roztec);
      o.led = n;
      prikonLed = (vybrana ? Math.floor(vybrana / z.roztec) : n) * z.w * jas;
      prikon = prikonLed; proud = prikon / napeti;
      lm = n * z.lm * jas;
      q = z.w / (z.roztec / 1000) * jas;
      o.uchytek = Math.round(delka / z.uchytky);
    }
    // zdroj napájení
    let zdroj = el.zdroj;
    // automaticky: s modulem USB-C nabíječka (PD pro 12 V), se zářezem nebo bez přívodu externí zdroj s kabelem podle napětí
    if (zdroj === 'auto') zdroj = el.napajeni === 'usb' ? (napeti <= 5.5 ? 'usb5' : napeti <= 12.5 ? 'usbpd12' : 'adapter24') : napeti <= 5.5 ? 'adapter5' : napeti <= 12.5 ? 'adapter12' : 'adapter24';
    const ZDR = { usb5: { nazev: 'USB-C 5 V (bez PD, 5,1 kΩ na CC)', U: 5, Imax: 3 }, usbpd9: { nazev: 'USB-C PD se spouštěčem 9 V', U: 9, Imax: 3 }, usbpd12: { nazev: 'USB-C PD se spouštěčem 12 V', U: 12, Imax: 3 }, adapter5: { nazev: 'zdroj 5 V s kabelem (adaptér / nabíječka)', U: 5, Imax: 3 }, adapter12: { nazev: 'adaptér 12 V', U: 12, Imax: 5 }, adapter24: { nazev: 'adaptér 24 V', U: 24, Imax: 5 } };
    const Z = ZDR[zdroj];
    o.zdroj = Object.assign({ id: zdroj }, Z);
    if (Math.abs(Z.U - napeti) > 0.6 && !(z.druh === 'retez' && napeti <= Z.U)) hl('chyba', `${K.NAZVY.zdroj[z.druh]} potřebuje ${fmt(napeti, 0)} V, zvolený zdroj dává ${fmt(Z.U, 0)} V.`, 'elektro.zdroj', { text: 'Zdroj automaticky', pole: 'elektro.zdroj', hodnota: 'auto' });
    if (z.druh === 'retez' && napeti < Z.U - 0.6) hl('info', `Řetěz na ${fmt(napeti, 0)} V z ${fmt(Z.U, 0)} V potřebuje předřadný odpor nebo měnič (USB řetězy ho mají v konektoru).`);
    const Itot = prikon / Z.U;
    const adr = z.druh === 'pasek' && !!((K.SVETLA.pasek[z.typ] || {}).adresovatelny);   // proud hlídá limit (ABL) v ovladači
    if (Itot > Z.Imax * 0.85 && !adr) hl(Itot > Z.Imax ? 'chyba' : 'varovani', `Odběr ${fmt(Itot, 2)} A je na zdroji ${Z.nazev} (max ${fmt(Z.Imax, 1)} A) moc – zkraťte světlo nebo zvolte silnější zdroj.`, 'elektro.zdroj');
    if (zdroj === 'usb5' && Itot > 1.5) hl('info', 'Přes 1,5 A z USB-C 5 V dá jen nabíječka, která umí 3 A (USB-C proud 3 A); běžná USB-A nabíječka dá 1–2,4 A.');
    if (el.napajeni === 'zadne' && zdroj.startsWith('usb')) hl('info', 'Napájení z USB-C, ale podstava nemá otvor pro USB-C – zvolte ho v oddílu Napájení.', 'elektro.napajeni', { text: 'Modul USB-C', pole: 'elektro.napajeni', hodnota: 'usb' });
    if (el.napajeni === 'zarez' && zdroj.startsWith('usbpd')) hl('varovani', 'USB-C PD spouštěč potřebuje modul USB-C – se zářezem na kabel použijte zdroj s kabelem.', 'elektro.zdroj', { text: 'Zdroj automaticky', pole: 'elektro.zdroj', hodnota: 'auto' });
    // přívodní kabel (jen adaptér / USB kabel uživatele), vnitřní vodiče
    // ~200 mm na úsek uvnitř podstavy; řetěz a zdroj v jednom kuse vedou jedním kusem – vodiče jen k napájení
    const vnitrni = z.druh === 'retez' || kus ? 0.2 : useky.length * 0.2;
    o.ubytekKabelu = 2 * (el.kabel + vnitrni) * Itot * RHO_CU / el.prurez;
    if (o.ubytekKabelu / Z.U > 0.05) hl('varovani', `Úbytek na vodičích ${fmt(o.ubytekKabelu, 2)} V – zvětšete průřez vodičů.`, 'elektro.prurez');
    o.vodice = { vnitrni, prurezDoporuc: Itot > 3 ? 0.75 : Itot > 1.5 ? 0.5 : Itot > 0.5 ? 0.25 : 0.14 };
    if (el.prurez < o.vodice.prurezDoporuc - 1e-9) hl('varovani', `Na proud ${fmt(Itot, 2)} A doporučuji vodiče aspoň ${fmt(o.vodice.prurezDoporuc, 2)} mm².`, 'elektro.prurez', { text: `Vodiče ${fmt(o.vodice.prurezDoporuc, 2)} mm² (doporučené)`, pole: 'elektro.prurez', hodnota: o.vodice.prurezDoporuc });
    // oteplení v drážce
    const mat = K.MATERIALY[p.tisk.material];
    const T = T_OKOLI + K_TEPLA[z.druh] * q;
    o.teplota = { T, q, tmax: mat.tmax, material: mat.nazev };
    if (T > mat.tmax + 10) hl('chyba', `Zdroj světla v drážce se ohřeje asi na ${fmt(T, 0)} °C – ${mat.nazev} ${mat.pozn}. Zvolte ${p.tisk.material === 'PLA' ? 'PETG nebo ASA' : 'ASA'}, slabší pásek nebo ztlumte.`, 'tisk.material',
      p.tisk.material === 'ASA' ? undefined : { text: 'Materiál ASA', pole: 'tisk.material', hodnota: 'ASA' });
    else if (T > mat.tmax - 5) hl('varovani', `Zdroj světla v drážce se ohřeje asi na ${fmt(T, 0)} °C – na hranici pro ${mat.nazev} (${mat.pozn}).`, 'tisk.material');
    if (kus) { o.jedenKus = kus; o.obaKonce = true; }
    // adresovatelné RGB: počet LED, proud při plné bílé, data vodič, rezistor, kondenzátor, napájení z obou konců, limit proudu ve WLED
    const dbZ = (K.SVETLA[z.druh] || {})[z.typ] || {};
    if (z.druh === 'pasek' && dbZ.adresovatelny) {
      const Lz = (o.delkaZdroje || delka) / 1000, led = Math.round(Lz * dbZ.ledM), Imax = led * dbZ.mA / 1000;
      // limit proudu ve WLED (ABL): zdroj s rezervou 15 % a zároveň oteplení drážky do tmax − 5 °C (při plném jasu by pásek
      // v plastové drážce hřál víc, než snese materiál – oteplení výše je spočtené pro nastavený jas)
      const Itepla = Math.max(0, (mat.tmax - 5 - T_OKOLI) / K_TEPLA.pasek) * Lz / dbZ.napeti;
      const limit = Math.min(Z.Imax * 0.85, Imax, Itepla);
      const kond = dbZ.napeti <= 5.5 ? '1000 µF / 10 V' : dbZ.napeti <= 12.5 ? '1000 µF / 25 V' : '1000 µF / 35 V';
      o.adresovatelne = { led, Imax, limit, omezenoTeplem: Itepla < Math.min(Z.Imax * 0.85, Imax), kondenzator: kond, wNaLed: dbZ.wm / dbZ.ledM, obaKonce: led > 100 || Lz > 1, rgbw: !!dbZ.rgbw, zalozniData: !!dbZ.zalozniData };
      hl('info', `Adresovatelné LED (${led} ks, ${fmt(dbZ.wm / dbZ.ledM, 2)} W na LED při plné bílé): data z ovladače (ESP32 / WLED) přes rezistor 330 Ω do DIN na začátku pásku, kondenzátor ${kond} na napájení u pásku, společná zem. Ve WLED nastavte limit proudu ${fmt(limit * 1000, 0)} mA.`, 'elektro.stmivac',
        el.stmivac !== 'esp32' ? { text: 'Ovladač ESP32 / WLED', pole: 'elektro.stmivac', hodnota: 'esp32' } : undefined);
      if (o.adresovatelne.omezenoTeplem) hl('info', `Limit proudu ${fmt(limit * 1000, 0)} mA je daný oteplením drážky (${mat.nazev} do ${fmt(mat.tmax, 0)} °C) – při plném jasu by pásek hřál víc.`, 'tisk.material');
      if (dbZ.napeti > 5.5 && el.stmivac === 'esp32') hl('info', `ESP32 potřebuje 5 V – z ${fmt(dbZ.napeti, 0)} V pásku ho napájejte přes step-down měnič (je v kusovníku).`, 'elektro.stmivac');
      // jeden kus: které LED leží v podstavě (indexy od 0 od začátku pásku u napájení = DIN) – ve WLED je vypnout segmentem
      if (kus) {
        const roz = 1000 / dbZ.ledM, rozsahy = [];
        let pocet = 0;
        for (let i = 0; i < led; i++) {
          const x = (i + 0.5) * roz, sg = kus.segmenty.find(q => x >= q.od && x < q.od + q.L);
          if (sg && sg.typ === 'usek') continue;
          pocet++;
          const r2 = rozsahy[rozsahy.length - 1];
          if (r2 && r2[1] === i - 1) r2[1] = i; else rozsahy.push([i, i]);
        }
        Object.assign(o.adresovatelne, { vPodstave: pocet, rozsahy });
        if (pocet) hl('info', `V podstavě je ${pocet} z ${led} LED (indexy ${rozsahy.map(r2 => (r2[0] === r2[1] ? `${r2[0]}` : `${r2[0]}–${r2[1]}`)).join(', ')}) – ve WLED pro ně nastavte segment s vypnutým světlem; svítí jen jazyky.`, 'elektro.stmivac');
      }
      if (o.adresovatelne.obaKonce) hl('info', 'U delšího pásku přiveďte napájení (ne data) i na konec – jinak bílá na konci zrůžoví úbytkem napětí.');
      if (Imax > Z.Imax) hl('info', `Plná bílá by brala ${fmt(Imax, 2)} A, zdroj dá ${fmt(Z.Imax, 1)} A – limit proudu ve WLED (ABL) je nutný.`);
    }
    // difuzor (průsvitné PETG) ubere část světla – propustnost zadaná uživatelem (typicky 0,7–0,85, ověřit)
    if (dr && dr.difuzor) { lm *= p.difuzor.propustnost; o.difuzor = { propustnost: p.difuzor.propustnost }; }
    // osvětlenost stolu (hrubý odhad): bodový zdroj ve výšce středu světla, rovnoměrně do všech směrů, bez odrazů
    const zs = sitC.cesty.flatMap(c => c.P ? c.P.map(q => q[2]) : []), hc = zs.length ? (Math.min(...zs) + Math.max(...zs)) / 2 / 1000 : 0.15;
    const Icd = lm / (4 * Math.PI), luxy = r => { const d = Math.hypot(r, hc); return Icd * (hc / d) / (d * d); };
    o.osvetleni = { hc, E30: luxy(0.3), E50: luxy(0.5), cri: 'pro čtení a věrné barvy CRI ≥ 90 (údaj výrobce)' };
    Object.assign(o, { prikonLed, prikon, proud: Itot, proudLed: proud, napeti, lm, svitivost: lm / Math.max(1, delka / 1000) });
    return o;
  }

  /* ---------------- stabilita ---------------- */
  /** Hmotnost tištěného dílu: plné stěny (3 dráhy ≈ 1,2 mm) + výplň uvnitř. */
  const hmotnostDilu = (objem, plocha, hustota, vypln) => {
    const stena = Math.min(objem, plocha * 1.2);
    return (stena + Math.max(0, objem - stena) * vypln / 100) / 1000 * hustota;
  };
  /** Konvexní obal 2D bodů (monotone chain), proti směru hodinových ručiček. */
  function obal2D(B) {
    const P = B.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const dol = [], hor = [];
    for (const q of P) { while (dol.length >= 2 && cr(dol[dol.length - 2], dol[dol.length - 1], q) <= 0) dol.pop(); dol.push(q); }
    for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; while (hor.length >= 2 && cr(hor[hor.length - 2], hor[hor.length - 1], q) <= 0) hor.pop(); hor.push(q); }
    return dol.slice(0, -1).concat(hor.slice(0, -1));
  }
  /** Znaménková vzdálenost bodu od hranice konvexního polygonu (kladná uvnitř). */
  function vzdalOdHranice(B, x, y) {
    let m = Infinity, uvnitr = true;
    for (let i = 0; i < B.length; i++) {
      const a = B[i], b = B[(i + 1) % B.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
      const d = ((x - a[0]) * ey - (y - a[1]) * ex) / l;   // >0 vpravo od hrany (vně u CCW)
      if (d > 0) uvnitr = false;
      m = Math.min(m, Math.abs(d));
    }
    return uvnitr ? m : -m;
  }
  function stabilita(p, model) {
    const o = model.o, H = [], hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole, oprava });
    const mat = K.MATERIALY[p.tisk.material], v = p.tisk.vypln, L = o.rozvrzeni;
    const prvky = [
      { nazev: 'tělo', m: hmotnostDilu(o.telo.objem, o.telo.plocha, mat.hustota, v), C: o.telo.teziste },
      { nazev: 'podstava', m: hmotnostDilu(o.podstava.objem, o.podstava.plocha, mat.hustota, v), C: o.podstava.teziste },
      { nazev: 'víčko', m: hmotnostDilu(o.viko.objem, o.viko.plocha, mat.hustota, v), C: o.viko.teziste },
    ];
    if (o.koreny && o.koreny.objem) prvky.push({ nazev: 'kořeny', m: hmotnostDilu(o.koreny.objem, o.koreny.plocha, mat.hustota, v), C: o.koreny.teziste });
    const pl = K.PLNIVA[p.zavazi.plnivo], mz = p.zavazi.pouzit ? o.zavazi.objem / 1000 * pl.hustota : 0;
    if (mz > 0) prvky.push({ nazev: 'závaží', m: mz, C: o.zavazi.teziste });
    const M = prvky.reduce((s, q) => s + q.m, 0);
    const C = [0, 1, 2].map(i => prvky.reduce((s, q) => s + q.m * q.C[i], 0) / (M || 1));
    // opěrný polygon: nožičky (obal středů + poloměr) nebo obrys podstavy
    let opora;
    if (L.noz.length >= 3) opora = obal2D(L.noz.flatMap(q => Array.from({ length: 12 }, (_, i) => [q.x + p.viko.nozickyD / 2 * Math.cos(Math.PI * i / 6), q.y + p.viko.nozickyD / 2 * Math.sin(Math.PI * i / 6)])));
    else opora = obal2D(L.B);
    // kořeny stromu leží na stole – rozšíří opěrnou plochu (obal bodů dosedu)
    if (o.koreny && o.koreny.dosed && o.koreny.dosed.length) opora = obal2D(opora.concat(o.koreny.dosed));
    const d = vzdalOdHranice(opora, C[0], C[1]);
    const uhel = Math.atan2(d, Math.max(1, C[2])) * 180 / Math.PI;
    // kolik závaží by bylo potřeba na 15°
    const uhelS = m2 => {
      const Mm = M - mz + m2, Cm = [0, 1, 2].map(i => (prvky.filter(q => q.nazev !== 'závaží').reduce((s, q) => s + q.m * q.C[i], 0) + m2 * o.zavazi.teziste[i]) / Mm);
      return Math.atan2(vzdalOdHranice(opora, Cm[0], Cm[1]), Math.max(1, Cm[2])) * 180 / Math.PI;
    };
    let potreba = null;
    if (uhel < 15 && o.zavazi.objem > 0) { let a = 0, b = 20000; if (uhelS(b) >= 15) { for (let i = 0; i < 40; i++) { const m2 = (a + b) / 2; if (uhelS(m2) >= 15) b = m2; else a = m2; } potreba = b; } }
    const out = { prvky, M, C, opora, d, uhel, potreba, plnivo: pl };
    if (d < 0) hl('chyba', `Těžiště lampy je mimo opěrnou plochu (o ${fmt(-d, 1)} mm) – převrhne se. Zvětšete podstavu nebo přidejte závaží.`, 'podstava.prumer');
    else if (uhel < 6) hl('chyba', `Lampa se převrhne už při náklonu ${fmt(uhel, 1)}° – zvětšete podstavu nebo přidejte závaží.`, 'podstava.prumer');
    else if (uhel < 11) hl('varovani', `Lampa se převrhne při náklonu ${fmt(uhel, 1)}° – doporučuji aspoň 12°.${potreba ? ` Závaží asi ${fmt(potreba, 0)} g (${pl.nazev}).` : ''}`, p.zavazi.pouzit ? 'zavazi.plnivo' : 'zavazi.pouzit',
      !p.zavazi.pouzit ? { text: 'Přidat závaží', pole: 'zavazi.pouzit', hodnota: true } : (pl.hustota < 6 ? { text: 'Olověné broky', pole: 'zavazi.plnivo', hodnota: 'broky' } : undefined));
    // (komora vedle trasy zdroje v jednom kuse se nevešla → hlásí Kontrola modelu s opravou, tady se neopakuje)
    if (p.zavazi.pouzit && !(o.zavazi.objem > 0) && !(L.kanal && L.kanal.jedenKus && !L.podil)) hl('varovani', 'Na závaží v podstavě nezbylo místo (paty a součástky zabírají celou dutinu) – zvětšete podstavu.', 'podstava.prumer');
    if (potreba && mz && potreba > mz) hl('info', `Na náklon 15° by bylo potřeba asi ${fmt(potreba, 0)} g závaží (vejde se ${fmt(mz, 0)} g).`);
    out.hlaseni = H;
    return out;
  }

  /* ---------------- litá výplň ---------------- */
  /** Objem k lití, hmotnost, suchá směs a voda, zrání; hydrostatický tlak čerstvé výplně na stěnu a ohybové napětí stěny
      (K.tlakVyplne: konzola σ = p·h²/t² při lití do otevřené podstavy, pás podepřený víčkem σ ≈ p·h²/(2·t²)) – hodnoty typické, ověřit. */
  function vyplnLita(p, o) {
    const pl = K.PLNIVA[p.zavazi.plnivo];
    if (!pl || !pl.lite || !o || !o.zavazi || !(o.zavazi.objem > 0)) return null;
    const V = o.zavazi.objem / 1e6, kg = V * pl.hustota;   // litry; g/cm³ = kg/l
    const sucha = V * pl.sucha;                              // kg suché směsi (sucha = kg na litr)
    const voda = sucha * pl.voda;
    const tv = K.tlakVyplne(p, o.zavazi.vyska);   // Pa, MPa – hustota čerstvé směsi, okrajové podmínky podle způsobu lití
    return { litru: V, kg, sucha, voda, zrani: pl.zrani, hydratace: pl.hydratace, tlak: tv.tlak, napeti: tv.napeti, rhoCerstve: tv.rho, konzola: tv.konzola, nazev: pl.nazev, pryskyrice: pl.voda === 0 };
  }

  /* ---------------- teplo v podstavě ---------------- */
  /** Ztrátový výkon v podstavě a oteplení vzduchu uvnitř (hrubý odhad – ověřit teploměrem).
      Bez větrání: prostup povrchem podstavy (bok + horní plocha, dno na stole se nepočítá), h ≈ 6 W/m²K: ΔT = P / (h·S).
      S větráním (komínový efekt): průtok otvory Q = Cd·A·√(2·g·H·ΔT/T), Cd = 0,6, A = přívod a odvod za sebou (1/A² = 1/Ap² + 1/Ao²),
      H = výška komína; odvedené teplo ρ·cp·Q·ΔT. Rovnice P = h·S·ΔT + ρ·cp·Cd·A·√(2gH/T)·ΔT^1,5 se řeší půlením. */
  const H_STENY = 6, CD = 0.6, RHO = 1.2, CP = 1005, T_K = 298;
  function teplo(p, model, e) {
    const el = p.elektro, z = p.zdroj, jas = z.jas / 100, H = [], hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole, oprava });
    const slozky = [];
    const pridej = (nazev, W) => { if (W > 1e-4) slozky.push({ nazev, W }); };
    if (e && e.jedenKus && e.jedenKus.prikonPodstava) pridej('pásek v podstavě (svítí dovnitř)', e.jedenKus.prikonPodstava);
    if (e && e.odpor && e.kusu) pridej(`předřadné odpory vláken (${e.kusu} ks)`, e.kusu * e.odpor.PE12 * jas);
    if (el.stmivac === 'esp32') pridej('ESP32 (Wi-Fi)', 0.5);
    if (el.stmivac === 'stepdown') pridej('step-down měnič (účinnost 90 %)', (e ? e.prikon : 0) * (1 / 0.9 - 1));
    else if (el.stmivac === 'esp32' && z.napeti > 5.5) pridej('step-down pro ESP32 (účinnost 85 %)', 0.5 * (1 / 0.85 - 1));
    if (el.stmivac === 'modul' || el.stmivac === 'pot') pridej('stmívač PWM (tranzistor)', 0.02 * (e ? e.prikon : 0) + 0.05);
    if (el.stmivac === 'dotyk') pridej('dotykový spínač', 0.02);
    if (e && e.zdroj && /^usbpd/.test(e.zdroj.id) && el.napajeni === 'usb') pridej('USB-C PD spouštěč', 0.05);
    const P = slozky.reduce((a, q) => a + q.W, 0);
    const L = model && model.o && model.o.rozvrzeni;
    if (!L) return { P, slozky, hlaseni: H };
    // povrch podstavy, kterým teplo prostupuje: bok (obvod × výška) + horní plocha
    let obvod = 0, plocha = 0; const B = L.B;
    for (let i = 0; i < B.length; i++) { const a = B[i], b = B[(i + 1) % B.length]; obvod += Math.hypot(b[0] - a[0], b[1] - a[1]); plocha += a[0] * b[1] - b[0] * a[1]; }
    const S = (obvod * L.Hb + Math.abs(plocha) / 2) / 1e6;
    const mat = K.MATERIALY[p.tisk.material], Tmez = mat.tmax - 5, dTmez = Tmez - T_OKOLI;
    const dT0 = P / (H_STENY * S);
    const V = L.vetrani, Ao = V ? V.Aodvod / 1e6 : 0, Ap = V ? V.Aprivod / 1e6 : 0;
    // bez přívodu (kořenová pata) jeden otvor vyměňuje vzduch oběma směry – účinná plocha asi třetina
    const Aef = V ? (Ap > 0 && Ao > 0 ? 1 / Math.sqrt(1 / (Ap * Ap) + 1 / (Ao * Ao)) : (Ao + Ap) / 3) : 0, Hk = V ? V.H / 1000 : 0;
    const konv = (A, dT, Hc = Hk) => RHO * CP * CD * A * Math.sqrt(2 * 9.81 * Hc * Math.max(dT, 0) / T_K) * dT;
    const res = (A, Hc = Hk) => { let a = 0, b = Math.max(1, dT0); for (let i = 0; i < 60; i++) { const m2 = (a + b) / 2; if (H_STENY * S * m2 + konv(A, m2, Hc) > P) b = m2; else a = m2; } return (a + b) / 2; };
    const dTv = V ? res(Aef) : null;
    // pro srovnání: stejné otvory jako horní plocha + víčko (komín přes celou výšku podstavy)
    let dTalt = null;
    if (V && p.vetrani.rozlozeni !== 'plocha' && Ap > 0 && Ao > 0) dTalt = res(Aef, (L.Hb - L.strop / 2) / 1000);
    // doporučená plocha (přívod = odvod) pro oteplení na mez materiálu: A_ef = A/√2
    let Adop = null;
    if (dT0 > dTmez && dTmez > 0) {
      const Hd = V ? Hk : (L.Hb - L.strop) / 1000, zbyva = P - H_STENY * S * dTmez;
      const Aef2 = zbyva / (RHO * CP * CD * Math.sqrt(2 * 9.81 * Hd * dTmez / T_K) * dTmez);
      Adop = Aef2 * Math.SQRT2 * 1e4;   // cm² na každou stranu
    }
    const out = { Talt: dTalt === null ? null : T_OKOLI + dTalt, P, slozky, S, dT0, T0: T_OKOLI + dT0, dTv, Tv: dTv === null ? null : T_OKOLI + dTv, Tmez, Aodvod: Ao * 1e4, Aprivod: Ap * 1e4, Adop, H: Hk, hlaseni: H };
    if (!p.vetrani.pouzit && out.T0 > Tmez) hl('varovani', Adop ? `Vzduch v podstavě se ohřeje asi na ${fmt(out.T0, 0)} °C (ztráty ${fmt(P, 2)} W) – ${mat.nazev} snese ~${fmt(mat.tmax, 0)} °C. Zapněte větrání, asi ${fmt(Adop, 1)} cm² přívodu i odvodu.`
      : `Vzduch v podstavě se ohřeje asi na ${fmt(out.T0, 0)} °C (ztráty ${fmt(P, 2)} W) – ${mat.nazev} snese ~${fmt(mat.tmax, 0)} °C. Zapněte větrání.`, 'vetrani.pouzit', { text: 'Zapnout větrání', pole: 'vetrani.pouzit', hodnota: true });
    if (p.vetrani.pouzit && out.Tv !== null && out.Tv > Tmez) {
      // víc otvorů jen tam, kde se ještě vejdou (na kruhu v horní ploše / ve víčku je jich nejvýš V.nMax) – jinak by oprava nepomohla
      const nove = Math.min(40, V.nMax || 40, Math.ceil(p.vetrani.pocet * Math.max(1.3, (Adop || 0) / Math.max(1e-6, Math.min(out.Aodvod, out.Aprivod || out.Aodvod)))));
      hl('varovani', Adop ? `I s větráním bude v podstavě asi ${fmt(out.Tv, 0)} °C (mez ${mat.nazev} ~${fmt(Tmez, 0)} °C) – zvětšete plochu otvorů na asi ${fmt(Adop, 1)} cm².`
        : `I s větráním bude v podstavě asi ${fmt(out.Tv, 0)} °C (mez ${mat.nazev} ~${fmt(Tmez, 0)} °C) – zvětšete plochu otvorů.`, 'vetrani.pocet', nove > p.vetrani.pocet ? { text: `Otvorů ${nove}`, pole: 'vetrani.pocet', hodnota: nove } : undefined);
    }
    return out;
  }

  /** Délka vodičů (m): přívod uvnitř podstavy ke každému úseku, u řetězu a zdroje v jednom kuse jen k napájení. */
  const delkaVodicu = (p, e) => (p.zdroj.druh === 'retez' || e.jedenKus ? 0.5 : e.useky.length * 0.35 + 0.3);

  /* ---------------- kusovník ---------------- */
  function kusovnik(p, model, e) {
    const z = p.zdroj, el = p.elektro, R = [], o = model ? model.o : null;
    if (model) for (const d of model.dily) R.push({ nazev: d.nazev, ks: p.tisk.kusu, pozn: d.druh === 'podstava' ? 'tisk vzhůru nohama' : d.druh === 'kolik' ? (p.tisk.spoj === 'ctverec' ? 'čtvercové kolíky – tisk nastojato' : 'kolíky – tisk nastojato') : d.druh === 'difuzor' ? `průsvitné PETG, ${fmt(d.delka, 0)} mm, tisk naplocho` : d.druh === 'koreny' ? 'kořenová pata – tisk dnem dolů, bez podpor' : d.kostra ? `${fmt(d.objem / 1000, 1)} cm³, z toho základna (plotna) ${fmt(d.kostra / 1000 * K.MATERIALY[p.tisk.material].hustota, 1)} g – odloupnout` : `${fmt(d.objem / 1000, 1)} cm³`, druh: 'tisk', d });
    const db = (K.SVETLA[z.druh] || {})[z.typ] || {};
    if (z.druh === 'pasek' || z.druh === 'neon') R.push({ nazev: z.typ === 'vlastni' ? K.NAZVY.zdroj[z.druh] : db.nazev, ks: 1, pozn: e.jedenKus ? (e.jedenKus.prebytek > 0.5 ? `${fmt((e.delkaZdroje || e.delka) / 1000, 2)} m v jednom kuse: viditelně ${fmt(e.jedenKus.viditelne, 0)} + v podstavě ${fmt(e.jedenKus.napjato, 0)} + rezervy ${fmt(e.jedenKus.rezervy, 0)} mm, přebytek ${fmt(e.jedenKus.prebytek, 0)} mm (zaokrouhleno nahoru na krok střihu)` : `${fmt((e.delkaZdroje || e.delka) / 1000, 2)} m v jednom kuse: viditelně ${fmt(e.jedenKus.viditelne, 0)} + v podstavě ${fmt(e.jedenKus.napjato, 0)} + rezervy ${fmt(e.jedenKus.rezervy, 0)} mm`) : `${fmt((e.delkaZdroje || e.delka) / 1000, 2)} m, kusy ${e.useky.map(u => fmt(u.kusDelka || u.L, 0)).join(' + ')} mm`, druh: 'nakup' });
    else if (z.druh === 'filament') {
      R.push({ nazev: `LED vlákno ${fmt(z.delka, 0)} mm, ${fmt(z.napeti, 1)} V`, ks: e.kusu || 0, pozn: `${fmt(z.proud, 0)} mA, Ø ${fmt(z.prumer, 1)} mm`, druh: 'nakup' });
      if (e.odpor) R.push({ nazev: `Rezistor ${fmt(e.odpor.E12, 1)} Ω / ${fmt(e.odpor.Pdoporuc, 2)} W`, ks: e.kusu || 0, pozn: 'jeden na vlákno (z 5 V)', druh: 'nakup' });
    } else R.push({ nazev: `Světelný řetěz – ${db.nazev || 'vlastní'}`, ks: 1, pozn: e.retezDelka ? `${fmt(e.retezDelka / 1000, 0)} m (potřeba ${fmt(e.retezPotreba / 1000, 2)} m)` : `potřeba ${fmt(e.retezPotreba / 1000, 2)} m`, druh: 'nakup' });
    if (el.napajeni === 'zarez') R.push({ nazev: `Napájecí zdroj ${fmt(e.zdroj ? e.zdroj.U : z.napeti, 0)} V s kabelem Ø ${fmt(el.zarezD, 1)} mm`, ks: 1, pozn: `${e.zdroj ? e.zdroj.nazev : ''}; kabel vede zářezem v boku podstavy${el.zarezTah === 'sloupek' ? ', uvnitř obtočit kolem sloupku' : el.zarezTah === 'zub' ? ' (zacvakne se)' : ''}`, druh: 'nakup' });
    if (el.usb) R.push({ nazev: e.zdroj && /^usbpd/.test(e.zdroj.id) ? `Modul USB-C PD se spouštěčem ${fmt(e.zdroj.U, 0)} V` : 'Modul USB-C (napájecí, 2 piny)', ks: 1, pozn: `deska ${fmt(el.pcbW, 1)} × ${fmt(el.pcbD, 1)} × ${fmt(el.pcbT, 1)} mm (typické – ověřit)`, druh: 'nakup' });
    if (el.vypinac !== 'zadny') R.push({ nazev: K.VYPINACE[el.vypinac].nazev, ks: 1, pozn: 'otvor typický – ověřit', druh: 'nakup' });
    if (el.stmivac !== 'zadny') { const sm = K.STMIVACE[el.stmivac]; R.push({ nazev: sm.nazev, ks: 1, pozn: el.stmivac === 'modul' ? `kapsa ${fmt(el.modW, 0)} × ${fmt(el.modD, 0)} × ${fmt(el.modH, 0)} mm` : sm.modul ? `kapsa ${fmt(sm.w, 0)} × ${fmt(sm.d, 0)} × ${fmt(sm.h, 0)} mm (typické – ověřit)` : 'knoflík na hřídel', druh: 'nakup' }); }
    if (e.adresovatelne) {
      R.push({ nazev: 'Rezistor 330 Ω (datový vodič)', ks: 1, pozn: 'u DIN pásku', druh: 'nakup' });
      R.push({ nazev: `Kondenzátor ${e.adresovatelne.kondenzator}`, ks: 1, pozn: 'na napájení u začátku pásku', druh: 'nakup' });
      if (p.zdroj.napeti <= 5.5) R.push({ nazev: 'Převodník úrovně 74AHCT125 (volitelně)', ks: 1, pozn: '3,3 V data z ESP32 → 5 V, když pásek bliká', druh: 'nakup' });
      else if (el.stmivac === 'esp32') R.push({ nazev: `Step-down měnič ${fmt(p.zdroj.napeti, 0)} → 5 V`, ks: 1, pozn: 'napájení ESP32 z napětí pásku', druh: 'nakup' });
    }
    R.push({ nazev: `Vodiče ${fmt(el.prurez, 2)} mm²`, ks: 1, pozn: `≈ ${fmt(delkaVodicu(p, e), 1)} m (rudý + černý)`, druh: 'nakup' });
    // šrouby a nožičky podle rozvržení modelu (lití jako dno: bez šroubů, nožičky na výplň; kořenová pata: bez nožiček)
    const L = o && o.rozvrzeni, sroubu = L ? L.srouby.length : p.viko.upevneni === 'srouby' ? p.viko.sroubu : 0;
    const nozicek = p.viko.nozicky === 'zadne' ? 0 : L ? (L.noz.length || (L.liteDno ? p.viko.nozicku : 0)) : p.viko.nozicku;
    if (sroubu) R.push({ nazev: `Šroub do plastu Ø ${fmt(p.viko.pilot + 0.5, 1)} × 8–10`, ks: sroubu, pozn: 'víčko', druh: 'nakup' });
    if (nozicek) R.push({ nazev: p.viko.nozicky === 'kapsy' || (L && L.liteDno) ? `Samolepicí gumová nožka Ø ${fmt(p.viko.nozickyD, 0)}` : `Nasouvací gumová nožka Ø ${fmt(p.viko.nozickyD, 0)}`, ks: nozicek, pozn: p.vetrani && p.vetrani.pouzit && K.vetraniEf(p.vetrani).privod === 'viko' ? `výška aspoň ${fmt(p.vetrani.mezera, 0)} mm (vzduch pod víčko)` : '', druh: 'nakup' });
    const vl = vyplnLita(p, o);
    if (vl) R.push({ nazev: `Výplň – ${vl.nazev}`, ks: 1, pozn: vl.pryskyrice ? `${fmt(vl.sucha, 2)} kg směsi (${fmt(vl.litru, 2)} l), poměr složek podle výrobce` : `${fmt(vl.sucha, 2)} kg suché směsi + ${fmt(vl.voda, 2)} l vody (${fmt(vl.litru, 2)} l)`, druh: 'nakup' });
    else if (p.zavazi.pouzit && o && o.zavazi.objem > 0) R.push({ nazev: `Závaží – ${K.PLNIVA[p.zavazi.plnivo].nazev}`, ks: 1, pozn: `≈ ${fmt(o.zavazi.objem / 1000 * K.PLNIVA[p.zavazi.plnivo].hustota, 0)} g (${fmt(o.zavazi.objem / 1000, 0)} cm³)`, druh: 'nakup' });
    if (o && o.deleni && o.deleni.dilu > 1 && p.tisk.spoj === 'filament') R.push({ nazev: 'Kolíky z filamentu Ø 1,75', ks: '–', pozn: 'nastříhat na 10–12 mm', druh: 'nakup' });
    return R;
  }

  /** Čas a cena tisku, cena nákupu podle cen zadaných uživatelem (p.ceny podle názvu položky), nářadí – odhad, ověřit sliceru. */
  function naklady(p, model, R) {
    const mat = K.MATERIALY[p.tisk.material], v = p.tisk.vypln, out = { tisk: [], nakup: [], naradi: [] };
    let g = 0, Veff = 0;
    for (const x of R.filter(r => r.druh === 'tisk' && r.d)) {
      const m = hmotnostDilu(x.d.objem, x.d.plocha, mat.hustota, v) * p.tisk.kusu;
      const stena = Math.min(x.d.objem, x.d.plocha * 1.2), ve = (stena + Math.max(0, x.d.objem - stena) * v / 100) * p.tisk.kusu;
      g += m; Veff += ve;
      out.tisk.push({ nazev: x.nazev, g: m, cena: m / 1000 * p.tisk.cenaKg, hodin: ve / p.tisk.prutok / 3600 * 1.35 });
    }
    let nakup = 0, zadano = 0;
    // cena se zadává za kus (řádek s počtem „–“ = jednou); násobí se počtem kusů v řádku a počtem lamp
    for (const x of R.filter(r => r.druh === 'nakup')) {
      const c = p.ceny[x.nazev], ks = (typeof x.ks === 'number' && x.ks > 0 ? x.ks : 1) * p.tisk.kusu;
      if (c !== undefined) { nakup += c * ks; zadano++; }
      out.nakup.push({ nazev: x.nazev, cena: c, ks, celkem: c !== undefined ? c * ks : undefined });
    }
    out.g = g; out.cenaTisku = g / 1000 * p.tisk.cenaKg; out.hodin = Veff / p.tisk.prutok / 3600 * 1.35;
    out.cenaNakupu = nakup; out.zadano = zadano; out.polozek = out.nakup.length; out.celkem = out.cenaTisku + nakup;
    out.naradi = ['páječka a cín', 'smršťovací bužírka', 'odizolovací kleště a štípačky', 'multimetr', 'šroubovák'];
    if (p.viko.upevneni === 'srouby' || p.tisk.spoj !== 'lepidlo') out.naradi.push('vteřinové lepidlo (CA)');
    if (p.podstava.tvar === 'korenovy') out.naradi.push('dvousložkové lepidlo (kořeny na podstavu)');
    if (p.zavazi.pouzit && K.PLNIVA[p.zavazi.plnivo].lite) out.naradi.push('kelímek a míchadlo, rukavice, lepicí páska / plastelína na utěsnění, váha');
    return out;
  }

  const API = { teplo, delkaVodicu, naklady, vyplnLita, elektrika, stabilita, kusovnik, hmotnostDilu, obal2D, vzdalOdHranice, odporE12, K_TEPLA, R_PASKU };
  if (uzel) module.exports = API; else window.ORL_EL = API;
})();
