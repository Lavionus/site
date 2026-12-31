/* Modelář 3D – postup stavby tělesa (bez DOM, jde v node).
   Postup se nikde neukládá zvlášť: je to pořadí, ve kterém se strom skupiny počítá – od vnitřku ven, u každé
   skupiny její díly (první je základ, další se přidávají, odečítají nebo prolínají), pak úkos nebo odlehčení a pak
   přesná úprava (zaoblení, sražení, skořepina, odsazení). M.postupUzlu(u) → kroky:
     { klic, typ: 'dil' | 'sit' | 'occt', id (uzel, kterého se krok týká), skupina (id nadřazené), role, uroven,
       nazev, popis, hodnoty: [{klic, popis, hodnota, jednotka, min, max}], vypnuto, lzeVypnout, lzeOdebrat }.
   Změna kroku (M.zmenKrok) jde přes M.upravVnorene: skupiny kolem se přestaví a hrany a plochy pozdějších úprav se
   posunou s díly (M.posunBoduPodleDilu v model.js). Vypnutý krok leží v poli skupiny `vypnuto`. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const r6 = x => Math.round(x * 1e6) / 1e6;
  const NAZVY = { zaobleni: 'Zaoblení hran', srazeni: 'Sražení hran', skorepina: 'Skořepina', odsazeni: 'Odsazení stěn', ukos: 'Úkos stěn', vypln: 'Odlehčení vnitřku', tvar: 'Odlehčení tvaru' };
  const HODNOTA = { zaobleni: 'Poloměr', srazeni: 'Sražení', skorepina: 'Stěna', odsazeni: 'Odsazení' };
  const h = (klic, popis, hodnota, jednotka = 'mm', min = 0.01, max = 10000) => ({ klic, popis, hodnota, jednotka, min, max });

  function hodnotyDilu(u) {
    if (u.druh === 'skupina') return [];
    const t = M.TVARY[u.druh] || (M.DILY && M.DILY[u.druh]) || null, z = [];
    if (M.TVARY[u.druh] || u.druh === 'sit') ['X', 'Y', 'Z'].forEach((o, i) => z.push(h('rozmer.' + i, o, u.rozmer[i])));
    // u skici jen výška vytažení, u dílu první čtyři rozměry (zbytek v inspektoru)
    const par = u.druh === 'skica' ? (u.param.rezim === 'vytazeni' ? [{ klic: 'vyska', popis: 'Výška', jednotka: 'mm', min: 0.01, max: 10000 }] : [])
      : ((t && t.parametry) || []).filter(p => !p.volby && !p.prepinac && !p.text && !p.odvozeny && p.klic !== 'segmentu' && typeof u.param[p.klic] === 'number'
        && !(p.jen && !p.jen(u.param)) && !(p.klic === 'prumer' && 'velikost' in u.param && u.param.velikost !== 'vlastni')).slice(0, 4);
    for (const p of par) z.push(h('param.' + p.klic, p.popis, u.param[p.klic], p.jednotka || '', p.min, p.max));
    // hodnota ze vzorce se mění proměnnou, ne tady
    if (u.vzorce) for (const x of z) if (u.vzorce[x.klic]) x.vzorec = u.vzorce[x.klic];
    return z;
  }
  const popisOcct = o => o.operace === 'skorepina' ? (o.plochy.length ? `otevřené plochy: ${o.plochy.length}` : 'uzavřená') : o.operace === 'odsazeni' ? '' : `hrany: ${o.hrany.length}`;
  const popisSit = s => s.typ === 'ukos' ? (s.plochy.length ? `vybrané stěny: ${s.plochy.length}` : 'všechny svislé stěny') : s.typ === 'tvar' ? (s.smer === 'boky' ? 'jen z boků' : 'ze všech stran') : M.VZORY_VYPLNE[s.vzor];
  const krokOcct = (u, o, uroven, vypnuto) => ({ klic: u.id + '.occt', typ: 'occt', id: u.id, uroven, nazev: NAZVY[o.operace], operace: o.operace, popis: popisOcct(o), vypnuto,
    hodnoty: [h('hodnota', HODNOTA[o.operace], o.hodnota, 'mm', o.operace === 'odsazeni' ? -100 : 0.01, o.operace === 'odsazeni' ? 100 : 1000)],
    ruzne: o.hrany.some(x => x.hodnota != null || x.hodnota2 != null), lzeVypnout: o.operace !== 'odsazeni', lzeOdebrat: true });
  const krokSit = (u, s, uroven, vypnuto) => ({ klic: u.id + '.sit', typ: 'sit', id: u.id, uroven, nazev: NAZVY[s.typ], operace: s.typ, popis: popisSit(s), vypnuto,
    hodnoty: s.typ === 'ukos' ? [h('uhel', 'Úhel', s.uhel, '°', 0.1, 60)]
      : s.typ === 'tvar' ? [h('tuhost', 'Zachovaná tuhost', s.tuhost, '%', 40, 98), h('okraj', 'Stěna kolem otvorů', s.okraj, 'mm', 0.8, 50)] : [h('bunka', 'Buňka', s.bunka, 'mm', 1, 200), h('stena', 'Stěna', s.stena, 'mm', 0.2, 100), h('plast', 'Plášť', s.plast, 'mm', 0, 100)],
    lzeVypnout: true, lzeOdebrat: true });

  /** Kroky stavby tělesa od prvního k poslednímu. */
  M.postupUzlu = function (u) {
    const out = [];
    const projdi = (u, uroven, skupina, jak, vypnuto) => {
      const role = jak || 'zaklad';
      if (u.druh !== 'skupina') {
        out.push({ klic: u.id, typ: 'dil', id: u.id, skupina: skupina ? skupina.id : null, uroven, role, nazev: u.nazev, popis: '', druh: u.druh, hodnoty: hodnotyDilu(u), vypnuto: !!vypnuto,
          lzeVypnout: role !== 'zaklad', lzeOdebrat: role !== 'zaklad' });
        return;
      }
      // díl, který je sám skupinou: řádek celku, jeho stavba odsazená pod ním
      let ur = uroven;
      if (role !== 'zaklad') {
        out.push({ klic: u.id, typ: 'dil', id: u.id, skupina: skupina.id, uroven, role, nazev: u.nazev, popis: M.pocet(u.deti.length, 'část', 'části', 'částí'), druh: 'skupina', hodnoty: [], vypnuto: !!vypnuto, lzeVypnout: true, lzeOdebrat: true });
        if (vypnuto) return;
        ur++;
      }
      const zakl = u.deti.find(d => d.role !== 'dira') || u.deti[0];
      projdi(zakl, ur, u, null);
      const jakoCo = d => d.role === 'dira' && zakl.role !== 'dira' ? 'dira' : u.operace === 'prunik' ? 'prunik' : u.operace === 'obal' ? 'obal' : 'pridat';
      const vyp = ((u.vypnuto && u.vypnuto.deti) || []).slice().sort((a, b) => a.i - b.i);
      let k = 0;
      const vypnute = do_ => { while (k < vyp.length && vyp[k].i <= do_) projdi(vyp[k].uzel, ur, u, jakoCo(vyp[k++].uzel), true); };
      u.deti.forEach((d, i) => { vypnute(i); if (d !== zakl) projdi(d, ur, u, jakoCo(d)); });
      vypnute(Infinity);
      if (u.sitUprava) out.push(krokSit(u, u.sitUprava, ur, false)); else if (u.vypnuto && u.vypnuto.sitUprava) out.push(krokSit(u, u.vypnuto.sitUprava, ur, true));
      if (u.occt) out.push(krokOcct(u, u.occt, ur, false)); else if (u.vypnuto && u.vypnuto.occt) out.push(krokOcct(u, u.vypnuto.occt, ur, true));
    };
    projdi(u, 0, null, null);
    return out;
  };

  /** Uzel id v podstromu, nebo null. */
  M.najdiVPodstromu = function (u, id) {
    if (u.id === id) return u;
    for (const d of u.deti || []) { const x = M.najdiVPodstromu(d, id); if (x) return x; }
    return null;
  };
  const vypnute = (u, zmena) => { const v = Object.assign({}, u.vypnuto, zmena); for (const k of Object.keys(v)) if (!v[k] || (Array.isArray(v[k]) && !v[k].length)) delete v[k]; return Object.keys(v).length ? v : undefined; };

  /** Změna hodnoty kroku. Vrací nový dokument (beze změny = tentýž). Neplatná hodnota = česká výjimka. */
  M.zmenKrok = function (dok, krok, klic, hodnota) {
    const p = krok.hodnoty.find(x => x.klic === klic);
    if (!p || !isFinite(hodnota)) throw new Error('hodnota není číslo');
    if (hodnota < p.min - 1e-9 || hodnota > p.max + 1e-9) throw new Error(`hodnota musí být ${M.mm(p.min)} až ${M.mm(p.max)}`);
    if (krok.typ === 'occt') {
      return M.upravVnorene(dok, krok.id, u => {
        if (u.occt && u.occt.operace === 'odsazeni') { if (Math.abs(hodnota) < 1e-9) throw new Error('nulové odsazení nic nedělá – krok odeber'); const n = M.odsadUzel(u, hodnota); return { occt: n.occt, zaklad: n.zaklad, rozmer: n.rozmer }; }
        const o = u.occt || (u.vypnuto && u.vypnuto.occt);
        // hrany s vlastní velikostí se mění poměrem, stejné dostanou novou hodnotu
        const f = hodnota / o.hodnota, nove = Object.assign({}, o, { hodnota, hrany: o.hrany.map(x => Object.assign({}, x, x.hodnota != null ? { hodnota: r6(x.hodnota * f) } : {}, x.hodnota2 != null ? { hodnota2: r6(x.hodnota2 * f) } : {})) });
        return u.occt ? { occt: nove } : { vypnuto: vypnute(u, { occt: nove }) };
      });
    }
    if (krok.typ === 'sit') return M.upravVnorene(dok, krok.id, u => u.sitUprava ? { sitUprava: Object.assign({}, u.sitUprava, { [klic]: hodnota }) } : { vypnuto: vypnute(u, { sitUprava: Object.assign({}, u.vypnuto.sitUprava, { [klic]: hodnota }) }) });
    const zmena = u => {
      if (klic.startsWith('param.')) {
        const k = klic.slice(6), q = { [k]: hodnota };
        if (M.maPrirozene(u)) {
          const z = M.upravPrirozeny(u, q);
          // kapsa ze skici začíná na povrchu tělesa: hlubší jde dovnitř, ne ven
          if (u.druh === 'skica' && u.role === 'dira' && k === 'vyska') {
            const d = new THREE.Vector3(0, 0, -(hodnota - u.param.vyska) * M.meritkoUzlu(u)[2] * (u.zrcadlo[2] ? -1 : 1)).applyQuaternion(M.quatUzlu(u));
            z.poloha = z.poloha.map((x, j) => r6(x + d.getComponent(j)));
          }
          return z;
        }
        return { param: Object.assign({}, u.param, q) };
      }
      const i = +klic.slice(7), rozmer = u.rozmer.slice();
      rozmer[i] = hodnota;
      const vz = u.vzorce ? Object.assign({}, u.vzorce) : null;
      const n = M.normalizujUzel(Object.assign({}, u, { rozmer }, vz ? { vzorce: vz } : {}));
      if (i !== 2) return { rozmer };
      // výška: spodek dílu (ve směru jeho osy) zůstane, kde je – u díry vršek, ať dál začíná na povrchu
      const d = new THREE.Vector3(0, 0, (n.rozmer[2] - u.rozmer[2]) / 2 * (u.role === 'dira' ? -1 : 1) * (u.zrcadlo[2] ? -1 : 1)).applyQuaternion(M.quatUzlu(u));
      return { rozmer, poloha: u.poloha.map((x, j) => r6(x + d.getComponent(j))) };
    };
    if (krok.vypnuto) return M.upravVnorene(dok, krok.skupina, g => ({ vypnuto: vypnute(g, { deti: g.vypnuto.deti.map(x => x.uzel.id === krok.id ? { i: x.i, uzel: M.normalizujUzel(Object.assign({}, x.uzel, zmena(x.uzel))) } : x) }) }));
    return M.upravVnorene(dok, krok.id, zmena);
  };

  /** Skupina id s novými díly (a vypnutými); vlastní přepočet přes M.prestavSkupinu, i když je hluboko ve stromu. */
  const sDily = (dok, id, f) => M.upravVnorene(dok, id, g => { const r = f(g); const n = M.prestavSkupinu(Object.assign({}, g, { vypnuto: r.vypnuto }), r.deti); return Object.assign({}, n, { vypnuto: n.vypnuto }); }, { diryStoji: true });

  /** Zapne nebo vypne krok. */
  M.prepniKrok = function (dok, krok, zapnout) {
    if (zapnout === !krok.vypnuto || !krok.lzeVypnout) return dok;
    if (krok.typ !== 'dil') {
      const pole = krok.typ === 'occt' ? 'occt' : 'sitUprava';
      return M.upravVnorene(dok, krok.id, u => zapnout ? { [pole]: u.vypnuto[pole], vypnuto: vypnute(u, { [pole]: null }) } : { [pole]: null, vypnuto: vypnute(u, { [pole]: u[pole] }) }, { diryStoji: true });
    }
    return sDily(dok, krok.skupina, g => {
      const v = (g.vypnuto && g.vypnuto.deti) || [];
      if (zapnout) {
        const x = v.find(y => y.uzel.id === krok.id), deti = g.deti.slice();
        deti.splice(Math.min(x.i, deti.length), 0, x.uzel);
        return { deti, vypnuto: vypnute(g, { deti: v.filter(y => y !== x).map(y => y.i >= x.i ? { i: y.i + 1, uzel: y.uzel } : y) }) };
      }
      const i = g.deti.findIndex(d => d.id === krok.id);
      return { deti: g.deti.filter((d, j) => j !== i), vypnuto: vypnute(g, { deti: v.map(y => y.i > i ? { i: y.i - 1, uzel: y.uzel } : y).concat({ i, uzel: g.deti[i] }) }) };
    });
  };

  /** Stav stavby po kroku číslo n (pozdější vypnuté, dřívější zapnuté); n = poslední → celá stavba. */
  M.postupDo = function (dok, id, n) {
    const kroky = () => M.postupUzlu(M.najdiUzel(dok, id));
    const klice = kroky().map(k => k.klic), chci = new Set(klice.slice(0, n + 1));
    // vypnutá podskupina své kroky neukazuje: po každé změně znovu načíst
    for (let i = 0; i < 500; i++) {
      const k = kroky().find(k => k.lzeVypnout && (chci.has(k.klic) || !klice.includes(k.klic)) === k.vypnuto && !(k.vypnuto && !klice.includes(k.klic)));
      if (!k) break;
      dok = M.prepniKrok(dok, k, k.vypnuto);
    }
    return dok;
  };

  /** Odebere krok natrvalo. Obal, který vznikl jen kvůli úpravě, zůstane skupinou s jedním dílem (vnitřek se nepohne). */
  M.odeberKrok = function (dok, krok) {
    if (!krok.lzeOdebrat) return dok;
    if (krok.typ === 'occt' && krok.operace === 'odsazeni') return M.upravVnorene(dok, krok.id, u => { const sk = M.meritkoUzlu(u), zaklad = u.zaklad.map((z, i) => z - 2 * u.occt.hodnota / sk[i]); return { occt: null, zaklad, rozmer: zaklad.map((z, i) => z * sk[i]) }; });
    if (krok.typ !== 'dil') { const pole = krok.typ === 'occt' ? 'occt' : 'sitUprava'; return M.upravVnorene(dok, krok.id, u => ({ [pole]: null, vypnuto: vypnute(u, { [pole]: null }) })); }
    return sDily(dok, krok.skupina, g => {
      const v = (g.vypnuto && g.vypnuto.deti) || [], i = g.deti.findIndex(d => d.id === krok.id);
      return { deti: g.deti.filter(d => d.id !== krok.id), vypnuto: vypnute(g, { deti: v.filter(y => y.uzel.id !== krok.id).map(y => i >= 0 && y.i > i ? { i: y.i - 1, uzel: y.uzel } : y) }) };
    });
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
