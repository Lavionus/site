/* ============================================================
   vyuctovani_najmu/agenda.js – pronajímatelská agenda bez DOM:
   dluhy a úrok z prodlení, zvýšení nájemného, podklad pro daň,
   porovnání let, přehled domů, předání bytu, průvodce.
   Peníze v celých haléřích, předpisy a sazby v data.js.
   ============================================================ */
(function (koren) {
  'use strict';
  const J = typeof module !== 'undefined' && module.exports ? require('./jadro.js') : koren.VYUCTOVANI;
  const { hal, soucet, den, pridejDny, pridejMesice, DATA } = J;

  /* ---------- dluhy ---------- */
  function sazbaProdleni(prvniDen) {
    const pol = prvniDen.slice(0, 4) + (prvniDen.slice(5, 7) < '07' ? '-01-01' : '-07-01'), r = DATA.REPO[pol];
    return r == null ? null : r + DATA.PRIRAZKA_PRODLENI;
  }
  /** Úrok z prodlení jedné položky ke dni dnes: zvlášť z dosud nezaplacené části a z toho, co přišlo pozdě. */
  function urokPolozky(q, dnes) {
    const o = { zDluhu: 0, zPozdnich: 0, chybiSazba: false, sazba: null, dnu: 0 };
    if (q.bezUroku || q.prodleniOd > dnes) return o;
    const s = sazbaProdleni(q.prodleniOd), a = den(q.prodleniOd);
    o.dnu = q.dluh ? den(dnes) + 1 - a : 0;
    if (s == null) { o.chybiSazba = true; return o; }
    o.sazba = s;
    if (q.dluh > 0) o.zDluhu = Math.round(J.urokJednoduchy(q.dluh, s, a, den(dnes) + 1));
    for (const c of q.casti) if (c.datum >= q.prodleniOd) o.zPozdnich += J.urokJednoduchy(c.N + c.Z, s, a, den(c.datum) + 1);
    o.zPozdnich = Math.round(o.zPozdnich);
    return o;
  }
  /** Stav plateb každého nájemníka ke dni. → [{najem, ucet, poSplatnosti:[{…položka, urok}], dluh, urok, urokPozdni, dnu, mesicni, vaznyDluh, preplVyuct}] */
  function dluhy(p, v, dnes) {
    return p.najmy.filter(n => n.druh !== 'vlastnik').map(n => {
      const x = v.ucty.find(q => q.usek.najem === n), nedoplatek = x && !x.pausal ? Math.max(0, -x.vysledek) : 0;
      const u = J.ucetNajmu(p, n, { usek: x && x.usek, keDni: dnes, nedoplatek });
      for (const q of u.polozky) q.urok = urokPolozky(q, dnes);
      const po = u.polozky.filter(q => q.prodleniOd <= dnes && q.dluh > 0), dluh = soucet(po.map(q => q.dluh));
      const posl = u.usek ? u.usek.mesice.filter(m => m.ym <= dnes.slice(0, 7)).pop() || u.usek.mesice[0] : null, s = posl ? J.sazbyMesice(p, n, posl.ym) : { najemne: 0, zalohy: 0 }, mesicni = s.najemne + s.zalohy;
      return { najem: n, ucet: u, poSplatnosti: po, dluh, mesicni, urok: soucet(u.polozky.map(q => q.urok.zDluhu)), urokPozdni: soucet(u.polozky.map(q => q.urok.zPozdnich)), chybiSazba: u.polozky.some(q => q.urok.chybiSazba && (q.dluh || q.casti.some(c => c.datum >= q.prodleniOd))),
        dnu: po.length ? den(dnes) + 1 - den(po[0].prodleniOd) : 0, vaznyDluh: mesicni > 0 && dluh >= DATA.VYPOVED_MESICU * mesicni,
        preplVyuct: x && !x.pausal && J.jeDatum(n.doruceno) && n.doruceno <= dnes ? Math.max(0, x.vysledek) : 0 };
    });
  }

  /* ---------- zvýšení nájemného ---------- */
  /** § 6 odst. 2 nař. vlády 453/2013: rozpětí ze srovnatelných nájemných (3 až 30 hodnot). */
  function srovnatelne(vzorky) {
    const h = vzorky.map(x => hal(x.castka)).filter(x => x > 0).sort((a, b) => a - b), n = h.length;
    if (n < 3) return { n, chybi: 3 - n };
    const k = n < 12 ? 0 : Math.floor(n / 6), c = h.slice(k, n - k);
    return { n, vyrazeno: k * 2, od: c[0], do: c[c.length - 1] };
  }
  const prvniMesic = (iso, k) => pridejMesice(iso.slice(0, 7) + '-01', k);
  /**
   * Zvýšení nájemného. zpusob 'navrh' = § 2249 OZ, 'dolozka' = ujednané zvyšování (§ 2248), 'stavba' = § 2250.
   * → {ted, nove, max, prekazky:[…], upozorneni:[…], pct, od (první měsíc), odpovedDo, soudDo}
   */
  function zvyseni(p, n, dnes) {
    const z = n.zvyseni, Z = DATA.ZVYSENI, ted = J.sazbyMesice(p, n, (dnes || p.obdobi.do).slice(0, 7)).najemne;
    const o = { zpusob: z.zpusob || 'navrh', ted, max: null, prekazky: [], upozorneni: [], nove: hal(z.nove) };
    const dojiti = J.jeDatum(z.dojiti) ? z.dojiti : dnes;
    if (!ted) { o.prekazky.push('Chybí měsíční nájemné. Vyplňte ho v části Nájemníci.'); return o; }
    if (o.zpusob === 'dolozka') {
      const rok = z.rok || Math.max(...Object.keys(DATA.INFLACE).map(Number)), inf = z.inflace != null ? z.inflace : DATA.INFLACE[rok];
      o.rok = rok; o.inflace = inf;
      if (inf == null) { o.prekazky.push('Inflaci za rok ' + rok + ' tu nemám, doplňte ji podle ČSÚ.'); return o; }
      if (inf <= 0) { o.prekazky.push('Při nulové nebo záporné inflaci se nájemné nezvyšuje.'); return o; }
      o.max = Math.floor(ted * (1 + inf / 100) + 1e-6);
      o.od = z.od ? z.od + '-01' : prvniMesic(dojiti, 1);
      if (!z.dolozka) o.upozorneni.push('Doplňte ustanovení smlouvy, které zvyšování dovoluje. Bez něj doložku použít nejde.');
    } else if (o.zpusob === 'stavba') {
      const pct = z.stavbaPct === DATA.STAVBA.bezDohody ? DATA.STAVBA.bezDohody : DATA.STAVBA.dohoda;
      o.stavbaPct = pct;
      if (!(z.stavba > 0)) { o.prekazky.push('Zadejte náklady na úpravy připadající na tento byt.'); return o; }
      o.max = ted + Math.floor(hal(z.stavba) * pct / 100 / 12 + 1e-6);
      o.od = z.od ? z.od + '-01' : prvniMesic(dojiti, 1);
    } else {
      const zakl = hal(z.pred3) || ted; o.zaklad = zakl;
      o.strop = Math.floor(zakl * (100 + Z.pct) / 100 + 1e-6);
      const sr = srovnatelne(z.vzorky || []); o.srovnani = sr;
      const obv = sr.do || hal(z.srovnatelne); o.obvykle = obv;
      if (!obv) o.prekazky.push('Doložte srovnatelné nájemné: aspoň 3 srovnatelné byty, nebo výši z posudku znalce.');
      o.max = obv ? Math.min(o.strop, obv) : o.strop;
      const posl = J.jeDatum(z.posledni) ? z.posledni : n.od, nejdriv = posl ? pridejMesice(posl, Z.klidMesicu) : '';
      o.nejdriv = nejdriv;
      if (nejdriv && dojiti < nejdriv) o.prekazky.push('Od posledního zvýšení (nebo začátku nájmu) musí uplynout 12 měsíců, návrh lze dát nejdřív ' + J.datumCz(nejdriv) + '.');
      if (!hal(z.pred3)) o.upozorneni.push('Vyplňte nájemné před třemi lety. Teď se počítá, že se za tu dobu nezvyšovalo.');
      if (obv && obv <= ted) o.prekazky.push('Srovnatelné nájemné není vyšší než současné.');
      if (o.strop <= ted) o.prekazky.push('Dvacet procent za tři roky je už vyčerpaných.');
      o.od = prvniMesic(dojiti, Z.ucinnostMesic);
      o.odpovedDo = pridejMesice(dojiti, Z.odpovedMesicu); o.soudDo = pridejMesice(o.odpovedDo, Z.soudMesicu);
    }
    o.dojiti = dojiti;
    o.navrzeno = Math.floor(o.max / 100) * 100 > ted ? Math.floor(o.max / 100) * 100 : o.max;
    if (!o.nove) o.nove = Math.max(ted, o.navrzeno);
    if (o.nove > o.max) o.prekazky.push('Navržené nájemné ' + J.kc(o.nove) + ' je nad nejvyšší možnou částkou ' + J.kc(o.max) + '.');
    if (o.nove <= ted && !o.prekazky.length) o.prekazky.push('Nové nájemné není vyšší než současné.');
    o.pct = (o.nove - ted) / ted * 100;
    return o;
  }

  /* ---------- podklad pro daň z příjmů (§ 9 ZDP) ---------- */
  /**
   * Příjmy z nájmu přijaté v kalendářním roce (rozhoduje den platby). Zálohy na služby, které se vyúčtují, ani jistota se nezahrnují.
   * Kde nejsou zapsané platby, bere se předpis a řádek je označený jako odhad.
   */
  function dan(projekty, rok, volby) {
    volby = volby || {};
    const R = String(rok), vyn = new Set(volby.vynechat || []), radky = [], vydaje = [], domy = [], dluhyN = [], upozorneni = [];
    for (const p of projekty) {
      const vRoce = p.obdobi.od.slice(0, 4) <= R && p.obdobi.do.slice(0, 4) >= R;
      if (!vRoce && !p.evidence.pohyby.some(x => x.datum.startsWith(R)) && !p.vydaje.some(x => x.datum.startsWith(R))) continue;
      const zahrnut = !vyn.has(p.id), zEvidence = p.evidence.pohyby.length > 0; let najemne = 0, sluzby = 0, odhad = !zEvidence;
      const moje = [];
      for (const n of p.najmy) {
        if (n.druh === 'vlastnik') continue;
        let N = 0, Z = 0, volne = 0;
        if (zEvidence) {
          const v0 = J.jeDatum(n.doruceno) && !n.pausal ? J.spocti(p).ucty.find(q => q.usek.najem === n) : null, u = J.ucetNajmu(p, n, { nedoplatek: v0 ? Math.max(0, -v0.vysledek) : 0 });
          for (const q of u.polozky) for (const c of q.casti) if (c.id !== 'prevod' && c.datum.startsWith(R)) { N += c.N; Z += c.Z; }
          const zb = soucet(u.zbytky.filter(z => z.id !== 'prevod' && z.datum.startsWith(R)).map(z => z.castka));
          if (zb) { const s = J.sazbyMesice(p, n, R + '-12'), d = J.rozdel(zb, [s.najemne, s.zalohy]) || [zb, 0]; volne = zb; N += d[0]; Z += d[1]; }
          // nájemné splatné do konce roku a k 31. 12. nezaplacené – evidence pohledávek podle § 9 odst. 5
          const k = J.ucetNajmu(p, n, { keDni: R + '-12-31' }); const dl = soucet(k.polozky.filter(q => q.splatnost <= R + '-12-31').map(q => q.dluhN));
          if (dl && zahrnut) dluhyN.push({ projekt: p, najem: n, castka: dl });
        } else if (n.najemne > 0 || n.zmeny.some(z => z.najemne > 0)) {
          const byt = p.byty.find(b => b.id === n.bytId), us = J.usekyBytu(p, byt).find(x => x.najem === n);
          for (const m of us ? us.mesice : []) if (m.ym.startsWith(R)) N += J.castMesice(J.sazbyMesice(p, n, m.ym).najemne, m);
        }
        if (n.pausal) { N += Z; Z = 0; }                                       // paušál se nevyúčtovává, příjmem je celý
        if (N || Z) moje.push({ projekt: p, najem: n, najemne: N, sluzby: Z, volne, odhad });
        najemne += N; sluzby += Z;
      }
      const vyd = p.vydaje.filter(x => x.datum.startsWith(R) && hal(x.castka));
      if (zahrnut) { radky.push(...moje); vydaje.push(...vyd.map(x => ({ projekt: p, datum: x.datum, popis: x.popis, castka: hal(x.castka) }))); if (moje.some(x => x.volne)) upozorneni.push(p.nazev + ': část plateb není přiřazená k žádnému měsíci. Podíl nájemného v ní je odhad podle předpisu.'); }
      domy.push({ projekt: p, zahrnut, najemne, sluzby, vydaje: soucet(vyd.map(x => hal(x.castka))), odhad });
    }
    const z = domy.filter(d => d.zahrnut).map(d => d.projekt);
    for (let i = 0; i < z.length; i++) for (let k = i + 1; k < z.length; k++) if (J.stejnyDum(z[i], z[k]) && z[i].najmy.some(n => n.druh !== 'vlastnik' && z[k].najmy.some(m => m.id === n.id || m.jmeno && m.jmeno === n.jmeno)) && z[i].obdobi.od <= z[k].obdobi.do && z[k].obdobi.od <= z[i].obdobi.do) upozorneni.push('Projekty „' + z[i].nazev + '“ a „' + z[k].nazev + '“ jsou stejný dům ve stejné době, příjem by se počítal dvakrát. Jeden vyřaďte.');
    if (domy.some(d => d.zahrnut && d.odhad && d.najemne)) upozorneni.push('Kde nejsou zapsané platby, počítá se s tím, že nájemné přišlo celé a včas. Pro přiznání rozhoduje, co v roce opravdu přišlo.');
    if (!DATA.DAN.roky.includes(+rok)) upozorneni.push('Pravidla paušálních výdajů jsou ověřená pro roky ' + DATA.DAN.roky.join(', ') + ', rok ' + rok + ' si ověřte.');
    vydaje.sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
    const prijmy = soucet(radky.map(r => r.najemne)) + Math.max(0, hal(volby.dalsi)), skut = soucet(vydaje.map(x => x.castka)), pausal = Math.min(Math.round(prijmy * DATA.DAN.pct / 100), DATA.DAN.strop * 100);
    return { rok: +rok, radky, domy, vydaje, dluhy: dluhyN, upozorneni, dalsi: Math.max(0, hal(volby.dalsi)), prijmy, sluzby: soucet(radky.map(r => r.sluzby)), skut, pausal, zakladPausal: prijmy - pausal, zakladSkut: prijmy - skut };
  }
  const naKoruny = h => Math.round(h / 100);
  function danCsv(d) {
    const c = J.csvKc, r = [['Dům', 'Kdo', 'Přijaté nájemné', 'Přijaté zálohy na služby (nezahrnují se)', 'Původ'], ...d.radky.map(x => [x.projekt.nazev, x.najem.jmeno, c(x.najemne), c(x.sluzby), x.odhad ? 'odhad podle předpisu' : 'zapsané platby'])];
    if (d.dalsi) r.push(['', 'Další příjmy z nájmu', c(d.dalsi), '', '']);
    r.push(['Příjmy celkem', '', c(d.prijmy), c(d.sluzby), ''], [], ['Datum', 'Výdaj', 'Částka', 'Dům', ''], ...d.vydaje.map(x => [x.datum, x.popis, c(x.castka), x.projekt.nazev, '']), ['Výdaje skutečné', '', c(d.skut), '', ''], ['Výdaje 30 %', '', c(d.pausal), '', '']);
    return '\ufeff' + r.map(x => x.map(J.csvPole).join(';')).join('\r\n') + '\r\n';
  }

  /* ---------- porovnání let ---------- */
  function porovnani(projekty, p0) {
    const rada = projekty.filter(p => J.stejnyDum(p, p0) && !!p.ukazka === !!p0.ukazka).sort((a, b) => (a.obdobi.od < b.obdobi.od ? -1 : a.obdobi.od > b.obdobi.od ? 1 : 0));
    const klic = s => s.druh + '|' + J.otiskTextu(s.nazev), sluzby = new Map(), byty = new Map();
    const roky = rada.map(p => {
      const v = J.spocti(p), dnu = v.souhrn.dnu, sl = {}, by = {};
      v.sluzby.forEach(r => { const k = klic(r.sluzba); if (!sluzby.has(k)) sluzby.set(k, { klic: k, nazev: r.sluzba.nazev, ikona: J.DRUHY[r.sluzba.druh].ikona, jednotka: r.info.celkem ? r.sluzba.jednotka : '' }); const q = sl[k] || (sl[k] = { castka: 0, mnozstvi: 0 }); q.castka += r.naklad; if (r.sluzba.klic === 'meridlo' && r.info.celkem > 0) q.mnozstvi += r.info.celkem; });
      p.byty.forEach((b, i) => { const k = J.otiskTextu(b.nazev) || b.id; if (!byty.has(k)) byty.set(k, { klic: k, nazev: b.nazev }); by[k] = (by[k] || 0) + soucet(v.poBytech[i].map(u => v.ucty.find(x => x.usek === u).naklad)); });
      const prazdno = soucet(v.useky.filter(u => !u.najem).map(u => u.dny)), najemne = soucet(p.najmy.filter(n => n.druh !== 'vlastnik').map(n => { const b = p.byty.find(q => q.id === n.bytId), u = J.usekyBytu(p, b).find(x => x.najem === n); return u ? soucet(u.mesice.map(m => J.castMesice(J.sazbyMesice(p, n, m.ym).najemne, m))) : 0; }));
      return { projekt: p, dnu, sluzby: sl, byty: by, naklad: v.souhrn.naklad, najemne, obsazeno: p.byty.length ? 100 * (1 - prazdno / (p.byty.length * dnu)) : 0, vlastnik: v.souhrn.vlastnik, denne: v.souhrn.naklad / dnu };
    });
    return { roky, sluzby: [...sluzby.values()], byty: [...byty.values()] };
  }

  /** Smyšlený předchozí rok k ukázce domu – jen aby bylo co porovnávat. */
  function ukazkaMinule() {
    const p = J.normalizuj(JSON.parse(JSON.stringify(J.ukazkaDum()))), k = { teplo: .94, tepla: .97, voda: .91, osvetleni: 1.08, uklid: .92, odpad: .9, kominy: 1 };
    p.id = 'ukazka-dum-2025'; p.nazev = 'Dům U Lípy 2025'; p.ukazka = true; p.obdobi = { od: '2025-01-01', do: '2025-12-31' }; p.evidence = J.novaEvidence(); p.najmy = p.najmy.filter(n => n.id !== 'n3');
    const z = p.najmy.find(n => n.id === 'n2'); z.do = ''; z.kauce.vraceno = ''; z.kauce.srazky = [];
    for (const n of p.najmy) { n.platby = {}; n.osoby.mesice = {}; if (n.druh !== 'vlastnik') n.doruceno = '2026-03-16'; if (n.id === 'n1') n.osoby.vychozi = 2; if (n.najemne) n.najemne = Math.round(n.najemne * .96 / 100) * 100; }
    for (const s of p.sluzby) {
      s.naklad = Math.round(s.naklad * k[s.druh]); s.nakladVoda = Math.round(s.nakladVoda * .93); s.doklady = []; s.dodavka = null; s.dodavkaVoda = null;
      for (const [b, m] of Object.entries(s.mereni)) { const h = Object.values(m.useky).reduce((a, q) => a + (q.kon - q.poc), 0), n = p.najmy.find(x => x.bytId === b), poc = Object.values(m.useky)[0].poc; m.useky = { [n.id]: J.normHodnota(s.klic === 'teplo' ? { poc: 0, kon: m.minule } : { poc: Math.round((poc - h * 1.04) * 10) / 10, kon: poc }) }; m.minule = null; }
    }
    return p;
  }

  /* ---------- víc domů ---------- */
  function prehledDomu(projekty, dnes) {
    return projekty.map(p => {
      const v = J.spocti(p), D = dluhy(p, v, dnes), L = J.lhutaDoruceni(p), ceka = v.ucty.some(x => !x.vlastnik && !x.pausal && !x.usek.najem.doruceno);
      return { projekt: p, dumId: J.otiskTextu(p.dum.adresa) || J.dumId(p), bytu: p.byty.length, volno: p.byty.filter((b, i) => { const u = v.poBytech[i]; return dnes >= p.obdobi.od && dnes <= p.obdobi.do && u.some(q => !q.najem && q.od <= den(dnes) && den(dnes) < q.do); }).length, naklad: v.souhrn.naklad, chyb: v.kontroly.filter(k => k.uroven === 'chyba').length,
        platby: p.evidence.pohyby.length > 0, dluh: p.evidence.pohyby.length ? soucet(D.map(d => d.dluh)) : 0, dluzniku: p.evidence.pohyby.length ? D.filter(d => d.dluh > 0).length : 0, lhuta: L.posun, ceka, poLhute: ceka && dnes > L.posun };
    }).sort((a, b) => (a.projekt.obdobi.od > b.projekt.obdobi.od ? -1 : a.projekt.obdobi.od < b.projekt.obdobi.od ? 1 : a.projekt.nazev.localeCompare(b.projekt.nazev, 'cs')));
  }

  /* ---------- předání bytu ---------- */
  /** Výchozí protokol: měřidla podle služeb a energií, místnosti a vybavení k doplnění. */
  function novePredani(p, n, druh, dnes) {
    const m = p.sluzby.filter(s => ['meridlo', 'tepla'].includes(s.klic)).map(s => ({ nazev: s.druh === 'voda' ? 'Studená voda' : s.druh === 'tepla' ? 'Teplá voda' : s.nazev, cislo: '', stav: null, jednotka: s.jednotka || 'm³', sId: s.id }));
    const jine = n.predani[druh === 'prevzeti' ? 'vraceni' : 'prevzeti'];
    const o = { datum: (druh === 'prevzeti' ? n.od : n.do) || dnes, osoby: '', klice: jine ? jine.klice : 'byt 2×, vchod 2×, schránka 1×', poznamka: '',
      meridla: jine ? jine.meridla.map(x => Object.assign({}, x, { stav: null })) : [...m, { nazev: 'Elektřina', cislo: '', stav: null, jednotka: 'kWh', sId: '' }, { nazev: 'Plyn', cislo: '', stav: null, jednotka: 'm³', sId: '' }],
      veci: jine ? jine.veci.map(x => Object.assign({}, x)) : ['Vstupní dveře a zámky', 'Podlahy', 'Stěny a stropy', 'Okna a žaluzie', 'Kuchyňská linka a spotřebiče', 'Koupelna a WC', 'Topení', 'Zásuvky a osvětlení', 'Sklep nebo komora'].map(co => ({ co, stav: 'ok', popis: '' })) };
    if (druh === 'prevzeti') for (const x of o.meridla) if (x.sId) { const s = p.sluzby.find(q => q.id === x.sId), h = s && s.mereni[n.bytId] && s.mereni[n.bytId].useky[n.id]; if (h && h.poc != null) x.stav = h.poc; }
    if (druh === 'vraceni') for (const x of o.meridla) if (x.sId) { const s = p.sluzby.find(q => q.id === x.sId), h = s && s.mereni[n.bytId] && s.mereni[n.bytId].useky[n.id]; if (h && h.kon != null) x.stav = h.kon; }
    return o;
  }
  /**
   * Stavy z protokolu do měření služeb: převzetí = počáteční stav nájemníka (a konečný předchozího úseku), vrácení = konečný (a počáteční dalšího).
   * Vrací počet zapsaných stavů; datum mimo období nebo jinde než na hranici nájmu se nezapíše.
   */
  function zapisStavy(p, n, druh) {
    const q = n.predani[druh], byt = p.byty.find(b => b.id === n.bytId); if (!q || !byt) return 0;
    const us = J.usekyBytu(p, byt), i = us.findIndex(u => u.najem === n); if (i < 0) return 0;
    const u = us[i], hranice = druh === 'prevzeti' ? u.od : u.do - 1;
    if (!J.jeDatum(q.datum) || Math.abs(den(q.datum) - hranice) > 7) return 0;
    let k = 0;
    for (const m of q.meridla) {
      const s = p.sluzby.find(x => x.id === m.sId); if (!s || m.stav == null) continue;
      const M = s.mereni[byt.id] || (s.mereni[byt.id] = J.normMereni({})), dej = (us2, pole) => { const h = M.useky[us2.klic] || (M.useky[us2.klic] = J.normHodnota({})); h[pole] = m.stav; h.mnoz = null; };
      if (us.length > 1) M.odectenoPriZmene = true;
      if (druh === 'prevzeti') { dej(u, 'poc'); if (us[i - 1]) dej(us[i - 1], 'kon'); } else { dej(u, 'kon'); if (us[i + 1]) dej(us[i + 1], 'poc'); }
      k++;
    }
    return k;
  }

  /* ---------- průvodce prvním vyplněním ---------- */
  function pruvodce(p, v) {
    const P = p.pronajimatel, najemci = p.najmy.filter(n => n.druh !== 'vlastnik'), jeden = (pole, f) => pole.findIndex(x => !f(x));
    const kroky = [], K = (kod, nazev, kde, co, chybi) => kroky.push({ kod, nazev, kde, co, sel: chybi || '', hotovo: !chybi });
    K('vy', 'Vy a období', 'dum', 'Vyplňte své jméno, adresu domu a účet, na který vám chodí platby.', !P.jmeno ? '[data-p="pronajimatel.jmeno"]' : !p.dum.adresa ? '[data-p="dum.adresa"]' : !P.ucet ? '[data-p="pronajimatel.ucet"]' : '');
    const b = jeden(p.byty, x => x.plocha > 0);
    K('byty', 'Byty', 'dum', 'Ke každému bytu zadejte podlahovou plochu.', !p.byty.length ? '[data-pr=pridejByt]' : b >= 0 ? `[data-p="byty.${b}.plocha"]` : '');
    const n1 = p.najmy.findIndex(n => n.druh !== 'vlastnik' && (!n.jmeno || !n.od)), n2 = p.najmy.findIndex(n => n.druh !== 'vlastnik' && !(n.najemne > 0));
    K('lide', 'Nájemníci', 'najemnici', 'Kdo v bytě bydlí, od kdy, kolik je osob a jaké platí nájemné. Prázdný byt nechte bez nájemníka.', !najemci.length ? '[data-pr=pridejNajem]' : n1 >= 0 ? `[data-p="najmy.${n1}.${p.najmy[n1].jmeno ? 'od' : 'jmeno'}"]` : n2 >= 0 ? `[data-p="najmy.${n2}.najemne"]` : '');
    const s0 = p.sluzby.findIndex((s, i) => !v.sluzby[i].naklad);
    K('sluzby', 'Služby', 'sluzby', 'Ke každé službě zadejte skutečný náklad za období. Co neposkytujete, odeberte.', !p.sluzby.length ? '[data-zmena=novaSluzba]' : s0 >= 0 ? (p.sluzby[s0].klic === 'primo' && p.byty[0] ? `[data-p="sluzby.${s0}.primo.${p.byty[0].id}"]` : `[data-p="sluzby.${s0}.naklad"]`) : '');
    const nz = p.najmy.findIndex(n => n.druh !== 'vlastnik' && !n.pausal && !p.sluzby.some(s => n.zalohy[s.id] > 0));
    K('zalohy', 'Zálohy', 'najemnici', 'U nájemníka rozbalte měsíční zálohy a zadejte, kolik na které služby platí.', nz >= 0 && p.sluzby.length ? `[data-p="najmy.${nz}.zalohy.${p.sluzby[0].id}"]` : nz >= 0 ? '[data-zmena=novaSluzba]' : '');
    const chyb = v.kontroly.filter(k => k.uroven === 'chyba').length;
    K('kontrola', 'Kontrola', 'vysledek', chyb ? 'Projděte chyby v zadání.' : 'Všechno sedí, otevřete dokument pro nájemníka.', chyb ? '.kontroly li.chyba' : '');
    const hotovo = kroky.filter(k => k.hotovo).length;
    return { kroky, hotovo, dalsi: kroky.find(k => !k.hotovo) || null };
  }

  /** Výpis plateb do tabulky. */
  function platbyCsv(p) {
    const jm = id => { const n = p.najmy.find(x => x.id === id), b = n && p.byty.find(x => x.id === n.bytId); return [b ? b.nazev : '', n ? n.jmeno : '']; };
    const r = [['Datum', 'Byt', 'Nájemník', 'Částka', 'Na co', 'Měsíc', 'VS', 'Účet', 'Od koho', 'Zpráva'], ...p.evidence.pohyby.map(x => [x.datum, ...jm(x.najemId), J.csvKc(hal(x.castka)), J.UCELY[x.ucel], x.ym, x.vs, x.ucet, x.nazev, x.zprava])];
    return '\ufeff' + r.map(x => x.map(J.csvPole).join(';')).join('\r\n') + '\r\n';
  }

  const api = { sazbaProdleni, urokPolozky, dluhy, srovnatelne, zvyseni, dan, danCsv, naKoruny, porovnani, ukazkaMinule, prehledDomu, novePredani, zapisStavy, pruvodce, platbyCsv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else koren.VYUCTOVANI_AGENDA = api;
})(typeof window !== 'undefined' ? window : globalThis);
