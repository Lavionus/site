/* Kamenný pán – nová hra, krok simulace, příkazy hráče, zprávy a ukládání.
   W = {S: uložitelný stav, T: terén ze semínka, D: odvozené mapy, …pomocné hodnoty}. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, C = H.Cesty, B = H.Stavby, L = H.Lide, R = H.N;

  /* ---------- zprávy ---------- */
  H.Zpravy = {
    pridej(W, druh, text, o) {
      const S = W.S; o = o || {}; if (o.klic) { if (S.klice[o.klic] > S.cas - 18) return; S.klice[o.klic] = S.cas; }
      const z = { n: S.zpravN++, den: S.den, druh, text }; for (const k of ['id', 'x', 'z', 'panel', 'udalost', 'rozbor', 'obdobi', 'tise']) if (o[k] !== undefined) z[k] = o[k];
      S.zpravy.push(z); if (S.zpravy.length > 90) S.zpravy.splice(0, S.zpravy.length - 90); W.udalosti.push({ t: 'zprava', z });
    }
  };

  /* ---------- založení ---------- */
  const PLAN0 = { drevorubna: ['drevorubec', 3], lom: ['lamac', 3], vapenka: ['vapenik', 1], dul: ['hornik', 2], pole: ['rolnik', 1], lovci: ['lovec', 2], rybari: ['rybar', 2], kovarna: ['kovar', 1], kuchyne: ['kuchar', 1], lazebna: ['lazebnik', 1] };

  function obal(S, T) {
    const W = { S, T: T || H.Teren.vytvor(S.seminko, S.mapa), D: null, udalosti: [], potreby: [], zas: {}, rozpocet: 8, verzeScena: 0, zmena: false, naPraci: new Map(), naStavbe: new Map(), hasi: new Map() };
    W.prepoctiZasoby = () => { const z = {}; for (const co in DATA.SUROVINY) z[co] = 0; for (const s of S.stavby) for (const co in s.zasoby) z[co] += s.zasoby[co]; W.zas = z; };
    C.prepocti(W); priznaky(W); L.prepoctiPocty(W); L.potreby(W); W.vodaS = H.Svet.vodaStav(W); return W;
  }
  function priznaky(W) {
    const v = new Set(); for (const s of W.S.stavby) if (C.stoji(s)) v.add(s.typ);
    W.maStaje = v.has('staje'); W.maDilnu = v.has('dilna'); W.maTrziste = v.has('trziste'); W.maKasarnu = v.has('kasarna'); W.maZbrojnici = v.has('zbrojnice');
    W.maLazebnu = v.has('lazebna') && W.S.lide.some(p => p.role === 'lazebnik' && p.prac); W.prepoctiZasoby();
  }

  function nova(o) {
    o = o || {}; const seminko = typeof o.seminko === 'number' ? o.seminko | 0 : R.zeSlova(o.seminko || 'hrad'), ob = DATA.OBTIZNOST[o.obtiznost || 'stredni'], k = ob.start;
    const S = { verze: DATA.VERZE, nazev: o.nazev || 'Kamenec', seminko, mapa: o.mapa || 'ostrozna', obtiznost: o.obtiznost || 'stredni', cetnost: o.cetnost || 'bezne', rng: (seminko * 7919 + 13) | 0,
      tik: 0, cas: 0, den: 0, dne: 0, obdobi: 0, rok: 1, penize: Math.round(120 * k), dan: 2, spok: 60, spokCil: 60, spokDuvody: [], lide: [], stavby: [], dalsiId: 1, pokaceno: {}, cesty: [], prikopy: [],
      plan: { stavitel: 4 }, autoPlan: true, opravy: { rezim: 'bezna', obnova: true, rezerva: { drevo: 15, kamen: 10, vapno: 4 } }, kovani: 'auto', osidlovani: true, domobrana: true, rozkazOprav: true,
      posadka: { rezim: 'auto', kvoty: [1, 1, 1, 1, 1] }, rozkazy: ['drzet', 'drzet', 'drzet', 'drzet', 'drzet'], pocasi: { druh: 'slunce' }, uroda: 1, zver: 1, voda: 0, hlad: 0, zima: 0, zal: 0, nalada: 0, dluh: 0, volnaLuzka: 0, bezStrechy: 0,
      sousede: DATA.SOUSEDE.map(q => ({ id: q.id, nazev: q.nazev, povaha: q.povaha, vztah: q.vztah, zaklad: q.vztah })), mistri: {}, mistriNabidka: {}, hrozba: null, utok: null, poplach: false, oblezeni: false, vypad: null, letici: [], vozy: [], rozbory: [],
      udalost: null, odlozene: [], byloU: {}, posledniUdalost: 0, zpravy: [], zpravN: 1, klice: {}, historie: [], ucet: {}, chybi: {}, konec: null, kampan: null, statistika: { postaveno: 0, zniceno: 0, mrtvi: 0, odeslo: 0, prislo: 0, hladem: 0, nepratel: 0, utoku: 0, drevo: 0, jidlo: 0 } };
    const T = H.Teren.vytvor(S.seminko, S.mapa), W = obal(S, T);
    // tvrz co nejblíž středu
    let pl = null, nd = 1e9; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const d = Math.hypot(i, j); if (d >= nd) continue; const p = B.planBudovy(W, 'tvrz', N / 2 + i, N / 2 + j, 0); if (!p.chyba) { pl = p; nd = d; } }
    if (!pl) { pl = B.planBudovy(W, 'tvrz', N / 2, N / 2, 0); pl.chyba = null; }
    const tv = B.postavBudovu(W, 'tvrz', pl, 0, true); C.prepocti(W);
    // jeden hotový domek vedle tvrze, ať mají všichni kde spát
    for (const [dx, dz] of [[-5, 1], [5, 1], [0, 5], [0, -5], [-6, -3], [6, -3]]) { const p = B.planBudovy(W, 'domek', tv.x + dx, tv.z + dz, 0); if (!p.chyba) { B.postavBudovu(W, 'domek', p, 0, true); C.prepocti(W); break; } }
    tv.zasoby = { drevo: Math.round(125 * k), kamen: Math.round(20 * k), zelezo: 6, jidlo: Math.round(150 * k), zbrane: 5, sipy: Math.round(120 * k) }; if (tv.zasoby.drevo + tv.zasoby.kamen > 150) { tv.zasoby.drevo = 128; tv.zasoby.kamen = 24; }
    for (let i = 0; i < 15; i++) { const c = C.nejblizsiVolna(W, tv.x + 3 + R.dalsi(S) * 5, tv.z - 4 + R.dalsi(S) * 8); L.novy(W, c % N + 0.5, ((c / N) | 0) + 0.5, i < 2 ? { vojak: 'strelec', dov: { boj: 1 } } : i < 5 ? { dov: { stavitel: 1.5 + R.dalsi(S) } } : null); }
    S.tik = Math.round(DATA.DEN * 0.1 / DATA.DT); cas(S); L.ubytuj(W); L.rozdel(W); priznaky(W); H.Svet.spokojenost(W); S.uroda = 0.95 + 0.15 * R.dalsi(S);
    C.prepocti(W); return W;
  }
  function cas(S) { S.cas = Math.round(S.tik) * DATA.DT; S.den = S.tik * DATA.DT / DATA.DEN; S.dne = S.den - Math.floor(S.den); }

  /* ---------- krok ---------- */
  function krok(W) {
    const S = W.S, dt = DATA.DT; if (S.konec) return; const d0 = Math.floor(S.den); S.tik++; cas(S); W.rozpocet = 8;
    if (W.zmena) { W.zmena = false; C.prepocti(W); W.verzeScena++; }
    if (S.tik % 10 === 0) {
      priznaky(W); L.prepoctiPocty(W); if (S.tik % 30 === 0) B.planujOpravy(W); L.potreby(W); H.Svet.voda(W, 1); B.ohen(W, 1); H.Svet.hrozbaKrok(W); if (S.tik % 50 === 0) L.rozdel(W); if (S.kampan) H.Kampan.krok(W);
      const tv = S.stavby.find(s => s.typ === 'tvrz'); if ((!tv || tv.trosky) && !S.konec && !S.utok) { S.konec = { den: S.den, duvod: 'Tvrz lehla popelem.' }; W.udalosti.push({ t: 'prohra' }); }
    } else if (S.tik % 5 === 0) L.prepoctiPocty(W);
    const lide = S.lide; for (let i = lide.length - 1; i >= 0; i--) { const p = lide[i]; if (p.vojak) continue; if (p.ranen) { p.dela = 'krci'; p.zdravi = Math.min(100, p.zdravi + dt * 0.05 * (W.maLazebnu ? 3 : 1)); if (p.zdravi > 40) { p.ranen = false; p.dela = null; } continue; } L.krok(W, p, dt); }
    H.Boj.krok(W, dt); if (S.letici.length) H.Boj.letici(W); if (S.vozy.length) H.Svet.vozy(W, dt);
    if (Math.floor(S.den) !== d0) H.Svet.den(W);
    if (W.udalosti.length > 400) W.udalosti.splice(0, W.udalosti.length - 400);
  }

  /* ---------- ukládání ---------- */
  function uloz(W) { if (W.zmena) { W.zmena = false; C.prepocti(W); W.verzeScena++; } priznaky(W); L.prepoctiPocty(W); L.potreby(W); W.vodaS = H.Svet.vodaStav(W); return JSON.stringify(W.S); }
  function prevod(S) {                                    // starší verze uložené hry → dnešní; každý krok zvedne verzi o 1
    if (!S || typeof S !== 'object' || !S.verze || !Array.isArray(S.stavby)) throw new Error('Soubor není uložená hra Kamenného pána.');
    if (S.verze > DATA.VERZE) throw new Error('Hra je uložená novější verzí. Obnovte stránku.');
    if (S.verze < 1) S.verze = 1;
    return S;
  }
  function nacti(text) { const S = prevod(typeof text === 'string' ? JSON.parse(text) : text); return obal(S); }

  /* ---------- příkazy hráče: vracejí {ok, proc, …} ---------- */
  const ok = o => ({ ok: true, ...(o || {}) }), ne = proc => ({ ok: false, proc });
  const st = (W, id) => W.S.stavby.find(s => s.id === id);
  const Prikazy = {
    zed(W, od, kam, o) { const p = B.planZdi(W, od, kam, o); if (p.chyba) return ne(p.chyba); const v = B.postavZed(W, p, o); W.zmena = true; prep(W); return ok({ ids: v.map(s => s.id), konec: p.kam, plan: p }); },
    vez(W, x, z, druh) { const p = B.planVeze(W, x, z, druh); if (p.chyba) return ne(p.chyba); const s = B.postavVez(W, p, druh); prep(W); return ok({ ids: [s.id] }); },
    budova(W, typ, x, z, rot) { const p = B.planBudovy(W, typ, x, z, rot); if (p.chyba) return ne(p.chyba); const s = B.postavBudovu(W, typ, p, rot); if (W.S.autoPlan && PLAN0[typ]) s.novyPlan = true; prep(W); return ok({ ids: [s.id], plan: p }); },
    brana(W, id) {
      const s = st(W, id), p = B.planBrany(W, s); if (p.chyba) return ne(p.chyba);
      if (!s.hotovo) { const vr = s.projekt; vratMaterial(W, s); s.typ = 'brana'; s.vyska += DATA.BRANA[s.mat].vyskaPlus; s.projekt = B.novyProjekt('stavba', p.cena, p.prace); if (vr) s.projekt.prior = vr.prior; } else s.projekt = B.novyProjekt('prestavba', p.cena, p.prace, { typ: 'brana' });
      prep(W); return ok({ ids: [id] });
    },
    vykop(W, druh, bunky) {
      const S = W.S, D = W.D, T = W.T, uz = new Set(druh === 'prikop' ? S.prikopy : S.cesty); for (const s of S.stavby) if (s.typ === 'vykop') for (const c of s.b) uz.add(c);
      const br = new Set(); if (druh === 'prikop') for (const s of S.stavby) if (s.typ === 'brana' && !s.doplnky.most) for (const c of C.mostBunky(W, s)) br.add(c);
      const v = []; let proc = 'Tady se kopat nedá.'; for (const c of bunky) { const p = T.povrch[c], x = c % N, z = (c / N) | 0; if (uz.has(c) || D.zed[c] || D.bud[c] || p === 3 || p === 5 || x < 5 || z < 5 || x > N - 6 || z > N - 6) continue; if (S.stavby.some(s => s.b.includes(c))) continue; if (druh === 'prikop' && T.sklon[c] > 1.05) continue; if (br.has(c)) { proc = 'Před bránou zůstává hráz. Prokope ji až padací most.'; continue; } if (druh === 'cesta' && (p === 4 || T.sklon[c] > 1.05)) continue; uz.add(c); v.push(c); }
      if (!v.length) return ne(proc); const ids = []; const skala = c => T.povrch[c] === 1 || T.povrch[c] === 2 ? 2.2 : 1;
      for (let i = 0; i < v.length; i += 5) { const b = v.slice(i, i + 5), s = { id: S.dalsiId++, typ: 'vykop', druh, mat: 'zadny', x: b.reduce((a, c) => a + c % N + 0.5, 0) / b.length, z: b.reduce((a, c) => a + ((c / N) | 0) + 0.5, 0) / b.length, b, stav: 1, kvalita: 1, hotovo: false, trosky: false, hori: 0, doplnky: {}, prior: 1, zasoby: {}, rez: {}, vyska: 0, y: T.vyska[b[0]] };
        s.projekt = B.novyProjekt('vykop', {}, b.reduce((a, c) => a + DATA[druh === 'prikop' ? 'PRIKOP' : 'CESTA'].prace * skala(c), 0)); for (const c of b) { const t = T.stromBunky[c]; if (t >= 0 && !(t in S.pokaceno)) S.pokaceno[t] = 1e9; } S.stavby.push(s); ids.push(s.id); }
      prep(W); return ok({ ids });
    },
    zasypat(W, bunky) { const S = W.S, m = new Set(bunky), n = S.prikopy.length; S.prikopy = S.prikopy.filter(c => !m.has(c)); prep(W); return n > S.prikopy.length ? ok() : ne('Tady příkop není.'); },
    doplnek(W, id, d) { const s = st(W, id); if (!s) return ne('Stavba už neexistuje.'); const p = B.duvodDoplnku(W, s, d); if (p) return ne(p); B.zadejDoplnek(W, s, d); return ok(); },
    prestavba(W, id, c) {
      const s = st(W, id); if (!s || !C.stoji(s)) return ne('Přestavět jde jen stojící díl.'); if (s.projekt) return ne('Právě se tu pracuje.'); let q;
      if (s.typ === 'tvrz') { if (s.mat !== 'drevo') return ne('Tvrz už je kamenná.'); s.projekt = B.novyProjekt('prestavba', { kamen: 150, vapno: 38, drevo: 40 }, 1100, { mat: 'lomovy' }); return ok(); }
      if (!C.jeLinie(s)) return ne('Tohle přestavět nejde.'); const m = DATA.MATERIALY[c.mat]; if (!B.odemceno(W, m.mistr)) return ne('Kvádry umí jen mistr kameník.');
      if (s.typ === 'brana') q = { cena: DATA.BRANA[c.mat].cena, prace: DATA.BRANA[c.mat].prace }; else { q = B.cenaZdi({ delka: C.delka(s), vyska: c.vyska, tl: c.tl, mat: c.mat }); if (c.mat === s.mat) { const u = B.cenaZdi({ delka: C.delka(s), vyska: s.vyska, tl: s.tl, mat: s.mat }), k = Math.max(0.15, 1 - u.prace / q.prace); q = { cena: B.soucin(q.cena, k), prace: q.prace * k }; } }
      if (c.mat === s.mat && c.vyska <= s.vyska && c.tl <= s.tl) return ne('Takhle už hradba stojí.');
      s.projekt = B.novyProjekt('prestavba', q.cena, q.prace, { mat: c.mat, vyska: c.vyska, tl: c.tl }); return ok({ cena: q.cena });
    },
    bourat(W, id) { const s = st(W, id); if (!s) return ne('Stavba už neexistuje.'); if (s.typ === 'tvrz') return ne('Bez tvrze by hrad padl.'); if (!s.hotovo && !s.trosky) return Prikazy.zrus(W, id); if (s.trosky) { B.odstran(W, s); prep(W); return ok(); } if (s.typ === 'pole') { B.odstran(W, s); prep(W); return ok(); } if (s.projekt) vratMaterial(W, s); s.projekt = B.novyProjekt('bourani', {}, B.cenaCelku(s).prace * 0.25); return ok(); },
    zrus(W, id) { const s = st(W, id); if (!s || !s.projekt) return ne('Není co rušit.'); vratMaterial(W, s); s.projekt = null; if (!s.hotovo && !s.trosky) B.odstran(W, s); prep(W); return ok(); },
    priorita(W, id, n) { const s = st(W, id); if (!s) return ne(''); s.prior = n; return ok(); },
    oprav(W, id) { const s = st(W, id); if (!s) return ne(''); if (s.trosky) { if (s.projekt) return ne('Už se obnovuje.'); if (W.S.utok && W.S.utok.faze === 'utok' && C.jeHradba(s)) B.zadejZataras(W, s); else B.zadejObnovu(W, s); s.prior = 2; return ok(); } return B.zadejOpravu(W, s, 1) ? ok() : ne(s.projekt ? 'Právě se tu pracuje.' : 'Není co opravovat.'); },
    zatarasit(W) { let n = 0; for (const s of W.S.stavby) if (s.trosky && C.jeHradba(s)) { if (s.projekt) s.projekt = null; B.zadejZataras(W, s); s.prior = 2; n++; } W.S.rozkazOprav = true; return n ? ok({ n }) : ne('Žádný průlom k zatarasení.'); },
    plan(W, role, n) { if (!DATA.ROLE[role]) return ne(''); W.S.plan[role] = Math.max(0, Math.min(99, n)); L.rozdel(W); return ok(); },
    rozumne(W) { rozumne(W); L.rozdel(W); return ok(); },
    najmi(W, typ, n) {
      const S = W.S, V = DATA.VOJACI[typ]; let k = 0, proc = ''; for (let i = 0; i < n; i++) {
        if (S.penize < V.penize) { proc = `Nábor stojí ${V.penize} mincí.`; break; } if (Math.floor(B.celkem(W, 'zbrane')) < V.cena.zbrane) { proc = 'Chybí zbraně. Kuje je kovárna, nebo je kupte.'; break; }
        const p = S.lide.filter(q => !L.VOJAK(q) && !q.ranen && q.zdravi > 40).sort((a, b) => (L.dov(b, 'boj') + (b.role === 'nosic' ? 1.5 : 0)) - (L.dov(a, 'boj') + (a.role === 'nosic' ? 1.5 : 0)))[0]; if (!p || S.lide.filter(q => !L.VOJAK(q)).length < 5) { proc = 'Nezbyl by nikdo na práci.'; break; }
        S.penize -= V.penize; B.odeber(W, 'zbrane', V.cena.zbrane); L.zrusUkol(W, p); if (p.nese) { B.uloz(W, p.nese.co, p.nese.k, p.x, p.z); p.nese = null; } p.vojak = typ; p.role = 'nosic'; p.prac = 0; p.domov = 0; k++; }
      if (k) { L.ubytuj(W); L.rozdel(W); W.prepoctiZasoby(); H.Boj.rozestav(W); } return k ? ok({ n: k, proc }) : ne(proc);
    },
    propust(W, typ, n) { let k = 0; for (const p of W.S.lide.filter(q => q.vojak === typ).sort((a, b) => L.dov(a, 'boj') - L.dov(b, 'boj')).slice(0, n)) { if (p.top) H.Boj.dolu(W, p, true); p.vojak = null; p.post = null; p.trasa = null; p.ukol = null; p.cesta = null; B.uloz(W, 'zbrane', DATA.VOJACI[typ].cena.zbrane, p.x, p.z); k++; } if (k) { L.ubytuj(W); L.rozdel(W); } return k ? ok() : ne('Žádný takový voják.'); },
    dan(W, n) { W.S.dan = Math.max(0, Math.min(3, n)); return ok(); },
    opravy(W, o) { Object.assign(W.S.opravy, o); return ok(); },
    rezerva(W, co, n) { W.S.opravy.rezerva[co] = Math.max(0, n); return ok(); },
    rozkaz(W, i, r) { W.S.rozkazy[i] = r; H.Boj.rozestav(W); return ok(); },
    posadka(W, rezim, kvoty) { W.S.posadka.rezim = rezim; if (kvoty) W.S.posadka.kvoty = kvoty; H.Boj.rozestav(W); return ok(); },
    branaRucne(W, id, r) { const s = st(W, id); if (!s || s.typ !== 'brana') return ne(''); s.rucne = r; H.Boj.brany(W, W.S.utok); return ok(); },
    obchod(W, co, k, smer) { const p = H.Svet.obchod(W, co, k, smer); return p ? ne(p) : ok(); },
    mistr(W, id) { const S = W.S, m = DATA.MISTRI[id]; if (!S.mistriNabidka[id]) return ne('Mistr zatím nemá důvod přijít.'); if (S.mistri[id]) return ne('Už u vás pracuje.'); if (S.penize < m.penize) return ne(`Chce ${m.penize} mincí.`); S.penize -= m.penize; S.mistri[id] = true; H.Zpravy.pridej(W, 'dobre', `${m.nazev} přijal práci. Nově: ${m.odemyka}.`, {}); return ok(); },
    volba(W, i) { const p = H.Udalosti.rozhodni(W, i); prep(W); return p ? ne(p) : ok(); },
    vypad(W, n) { const p = H.Boj.zahajVypad(W, n); return p ? ne(p) : ok(); },
    mir(W) { const p = H.Boj.zaplatMir(W); return p ? ne(p) : ok(); },
    spojenec(W) { const S = W.S, q = S.sousede.find(s => s.id === 'jasena'); if (!S.utok || S.utok.faze === 'odchod') return ne('Teď pomoc nepotřebujete.'); if (S.utok.spojenec) return ne('Posel už je na cestě.'); if (q.vztah < 40) return ne('Paní z Jasené pomůže, až bude vztah aspoň 40.'); if (S.penize < 40) return ne('Výprava stojí 40 mincí.'); S.penize -= 40; q.vztah -= 15; S.utok.spojenec = true; S.odlozene.push({ id: 'spojenec', den: S.den + 1, data: {} }); H.Zpravy.pridej(W, 'dobre', 'Posel vyklouzl z hradu. Pomoc z Jasené dorazí zítra.', {}); return ok(); },
    dar(W, id) { const S = W.S; if (S.penize < 25) return ne('Dar stojí 25 mincí.'); if (S.utok && S.utok.soused === id) return ne('Teď už je na dary pozdě.'); const q = S.sousede.find(s => s.id === id); if (S.den - (q.dar || -9) < 3) return ne('Další dar až za pár dní, jinak vypadá jako úplatek.'); q.dar = S.den; S.penize -= 25; H.Svet.vztah(W, id, 12); return ok(); },
    prepinac(W, co, h) { if (!['domobrana', 'osidlovani', 'rozkazOprav', 'autoPlan', 'kovani'].includes(co)) return ne(''); W.S[co] = h; return ok(); },
    bezOprav(W, id, h) { const s = st(W, id); if (s) s.bezOprav = h; return ok(); }
  };
  function vratMaterial(W, s) { const p = s.projekt; B.zrusRezervace(W, s); if (!p) return; const [x, z] = C.stred(s); if (p.druh !== 'oprava') for (const i in p.dodano) B.uloz(W, i, Math.floor(p.dodano[i] * (1 - p.udelano / p.prace * 0.6)), x, z); }
  function prep(W) { W.zmena = false; C.prepocti(W); W.verzeScena++; W.prepoctiZasoby(); L.prepoctiPocty(W); L.potreby(W); }

  // rozumné rozdělení práce podle toho, čeho je málo
  function rozumne(W) {
    const S = W.S, z = W.zas, n = S.lide.filter(p => !L.VOJAK(p)).length, m = {}; for (const r in DATA.ROLE) m[r] = L.mist(W, r); const P = {}; let zb = n; const dej = (r, k) => { k = Math.max(0, Math.min(Math.round(k), m[r] - (P[r] || 0), zb)); P[r] = (P[r] || 0) + k; zb -= k; };
    const cel = S.lide.length, dny = (z.jidlo || 0) / (cel || 1), pol = S.stavby.filter(s => s.typ === 'pole' && s.hotovo).length;
    if (S.obdobi === 0 || S.obdobi === 2) dej('rolnik', Math.ceil(pol / 1.8)); else if (S.obdobi === 1) dej('rolnik', Math.ceil(pol / 3));
    const chceJidlo = dny < 3 ? 0.4 : dny < 7 ? 0.27 : dny < 14 ? 0.18 : 0.08; let k = Math.max(0, chceJidlo * n - (P.rolnik || 0) * 0.5); dej('rybar', Math.ceil(k / 2)); dej('lovec', k - (P.rybar || 0)); if (k > (P.rybar || 0) + (P.lovec || 0)) dej('rybar', k - P.rybar - P.lovec);
    dej('kuchar', n > 16 ? 1 : 0); dej('lazebnik', n > 20 ? 1 : 0); const pr = S.stavby.filter(s => s.projekt), ch = S.chybi || {}; const prace = pr.reduce((a, s) => a + s.projekt.prace - s.projekt.udelano, 0);
    dej('drevorubec', n * ((z.drevo || 0) < 40 || ch.drevo ? 0.24 : (z.drevo || 0) < 120 ? 0.15 : S.obdobi === 2 ? 0.12 : 0.05)); dej('lamac', n * (ch.kamen || (z.kamen || 0) < 40 ? 0.24 : (z.kamen || 0) < 200 ? 0.15 : 0.05)); dej('vapenik', (ch.vapno || (z.vapno || 0) < 60) && m.vapenik ? Math.max(1, n * 0.06) : 0); dej('hornik', (z.zelezo || 0) < 40 ? Math.max(1, n * 0.07) : 0); dej('kovar', (z.zelezo || 0) + (S.stavby.some(s => s.typ === 'kovarna' && (s.vstup.zelezo || 0) > 1) ? 5 : 0) > 2 ? Math.max(1, n * 0.05) : 0);
    dej('stavitel', prace > 20 ? Math.max(2, Math.min(n * 0.34, prace / 45 + 1)) : Math.max(2, n * 0.1)); S.plan = { ...S.plan, ...P }; for (const r in DATA.ROLE) if (!(r in P) && r !== 'nosic') S.plan[r] = 0;
  }

  // nové pracoviště: hned na něj pošle pár lidí, ať hra nezačíná hledáním v panelech
  const dokonciPuv = B.pracuj;
  B.pracuj = function (W, s, d, u) {
    const vyk = s.typ === 'vykop', r = dokonciPuv(W, s, d, u); if (!r) return r;
    if (vyk) { const S = W.S, kam = s.druh === 'prikop' ? S.prikopy : S.cesty; for (const c of s.b) if (!kam.includes(c)) kam.push(c); B.odstran(W, s); W.zmena = true; }
    else if (s.novyPlan && s.hotovo) { delete s.novyPlan; const p = PLAN0[s.typ]; if (p) { const S = W.S; S.plan[p[0]] = Math.min((S.plan[p[0]] || 0) + p[1], L.mist(W, p[0])); L.rozdel(W); } }
    return r;
  };
  function dokonciHned(W, s, stav) { s.projekt = null; s.hotovo = true; s.trosky = false; s.stav = stav === undefined ? 1 : stav; s.kvalita = 0.85; if (s.typ === 'brana') s.otevrena = true; if (s.novyPlan) { delete s.novyPlan; const p = PLAN0[s.typ]; if (p) W.S.plan[p[0]] = Math.min((W.S.plan[p[0]] || 0) + p[1], 99); } }

  H.Prikazy = Prikazy;
  // odhad doby stavby: vedle stavitelů pomáhají volní nosiči, u jednoho díla je místo jen pro pár lidí; ověřuje _test/hrad_test.js odhad
  function odhad(W, p) {
    const S = W.S, ci = S.lide.filter(q => !q.vojak && !q.ranen), st = ci.filter(q => q.role === 'stavitel'), nos = ci.filter(q => q.role === 'nosic').length * 0.5, n = p.dily ? p.dily.length : 1, mist = n * Math.min(DATA.STAVBA.nejvicLidi, Math.max(1, Math.ceil(p.prace / n / DATA.STAVBA.naJednoho)));
    const sil = st.length + nos, lidi = st.length ? Math.min(mist, Math.max(1, Math.round(sil))) : 0, vyk = st.length ? st.reduce((a, q) => a + L.vykon(W, q, 'stavitel'), 0) / st.length : 0.8, den = DATA.DEN * 0.74 * vyk * 1.06;
    let fronta = 0; for (const s of S.stavby) if (s.projekt && s.projekt.druh !== 'vykop') fronta += Math.max(0, s.projekt.prace - s.projekt.udelano); const chybi = {}, volne = co => { let v = B.celkem(W, co); for (const s of S.stavby) if (s.projekt) v -= Math.max(0, (s.projekt.potreba[co] || 0) - (s.projekt.dodano[co] || 0)); return v; };
    for (const co in p.cena) { const v = p.cena[co] - Math.max(0, volne(co)); if (v > 0.5) chybi[co] = Math.ceil(v); }
    return { lidi, dny: lidi ? 0.15 + p.prace / (lidi * den) : Infinity, fronta: st.length ? fronta / (sil * den) : 0, chybi, stavitelu: st.length };
  }

  H.Hra = { nova, krok, uloz, nacti, obal, prevod, priznaky, rozumne, dokonciHned, cas, odhad, PLAN0 };
})(typeof window !== 'undefined' ? window : globalThis);
