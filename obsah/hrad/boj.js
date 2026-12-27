/* Kamenný pán – nepřátelé, obléhání a obrana.
   S.utok = jeden útok: pochod → priprava (tábor, stroje) → utok ⇄ prestavka → odchod.
   Útočník nemá žádnou výhodu navíc: slabinu hledá ve skutečné pevnosti, výšce a výhledu obránců. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, C = H.Cesty, B = H.Stavby, R = H.N, L = H.Lide, Tr = H.Teren;
  const BJ = DATA.BOJ, vzd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const sl = (u, jedn, mnoz) => DATA.VOJSKA[u.typ].mn ? mnoz : jedn;   // „vojsko útočí / lupiči útočí“
  const zprava = (W, d, t, o) => H.Zpravy.pridej(W, d, t, o);

  /* ================= zahájení ================= */
  function velikost(W, typ, k) {
    const S = W.S, V = DATA.VOJSKA[typ], O = DATA.OBTIZNOST[S.obtiznost], roky = S.den / DATA.ROK;
    const bohatstvi = Math.min(1, S.lide.length / 110) * 0.35 + Math.min(1, S.stavby.length / 160) * 0.25;
    const q = Math.min(1, 0.1 + roky * 0.105 + bohatstvi * Math.min(1, roky / 3)) * (0.9 + 0.2 * R.dalsi(S));
    return Math.max(4, Math.round((V.lidi[0] + (V.lidi[1] - V.lidi[0]) * q) * (O.sila || 0.7) * (k || 1) * (typ === 'lupici' || S.velkych ? 1 : 0.76)));   // první vojsko přijde na zkoušku, menší
  }

  function zahaj(W, h) {                                   // h = {typ, pocet, vstup, jmeno, soused}
    const S = W.S, T = W.T, V = DATA.VOJSKA[h.typ], vs = T.vstupy[h.vstup % T.vstupy.length];
    const u = S.utok = { typ: h.typ, jmeno: h.jmeno || V.nazev, soused: h.soused || null, vstup: h.vstup % T.vstupy.length, x: vs.x + 0.5, z: vs.z + 0.5, faze: 'pochod', od: S.den, fazeOd: S.cas,
      nep: [], stroje: [], pocatek: 0, padlo: 0, vlnaPadlo: 0, vlna: 0, tabor: null, plan: null, zasypano: [], zasyp: null, podkop: null, skody: {}, pruniky: [], ukradeno: {},
      ztraty: { vojaci: 0, lide: 0 }, stavPred: {}, zboreno: [], konecDen: S.den + V.trpelivost, dolezli: 0, vykupne: 0, zkouska: !!h.zkouska };
    let i = 0;
    for (const t in V.slozeni) {
      const n = t === 'podkopnik' ? (h.pocet >= 24 ? Math.max(2, Math.round(h.pocet * V.slozeni[t])) : 0) : Math.round(h.pocet * V.slozeni[t]);
      for (let k = 0; k < n; k++) { const E = DATA.NEPRATELE[t]; u.nep.push({ id: S.dalsiId++, typ: t, x: u.x + (R.dalsi(S) - 0.5) * 3, z: u.z + (R.dalsi(S) - 0.5) * 3, y: 0, top: 0, zivot: E.zivot, nab: R.dalsi(S) * 3, uder: 0, cekej: i++ * 0.16, stav: 'jde', stroj: 0, ox: R.dalsi(S) * 0.7 - 0.35, oz: R.dalsi(S) * 0.7 - 0.35, lup: 0, smer: 0 }); }
    }
    u.hladPred = S.statistika.hladem; u.pocatek = u.nep.length; u.vykupne = Math.round(u.pocatek * V.vykupne);
    for (const s of S.stavby) if (C.jeHradba(s) && C.stoji(s)) u.stavPred[s.id] = s.stav;
    vyberTabor(W, u);
    zprava(W, 'utok', `${u.jmeno}: ${u.pocatek} ${DATA.VOJSKA[h.typ].koho} se blíží ${odkud(W, u)}!`, { x: u.x, z: u.z });
    W.udalosti.push({ t: 'utok' });
    return u;
  }
  function odkud(W, u) { const dx = u.x - W.D.stred.x, dz = u.z - W.D.stred.z; return 'od ' + (Math.abs(dz) > Math.abs(dx) ? (dz < 0 ? 'severu' : 'jihu') : (dx > 0 ? 'východu' : 'západu')); }

  function vyberTabor(W, u) {
    const S = W.S, D = W.D, T = W.T; let nej = null, ns = 1e9;
    const hr = S.stavby.filter(s => (C.jeHradba(s) || s.typ === 'tvrz') && C.stoji(s)).map(s => C.stred(s));
    const po = C.poleSmeru(W, 'tabor0', [C.bunka(u.x, u.z)], 'pesi');
    for (let z = 5; z < N - 5; z += 2) for (let x = 5; x < N - 5; x += 2) {
      const c = z * N + x; if (!D.cenaN[c] || T.sklon[c] > 0.5 || po.d[c] > 1e8 || D.uroven[c] !== 0) continue;
      let m = 1e9; for (const h of hr) m = Math.min(m, Math.hypot(h[0] - x, h[1] - z));
      if (m < BJ.tabor - 5) continue; const sc = Math.abs(m - BJ.tabor) * 2 + po.d[c] * 0.35 + T.sklon[c] * 5; if (sc < ns) { ns = sc; nej = { x: x + 0.5, z: z + 0.5 }; }
    }
    u.tabor = nej || { x: u.x, z: u.z };
  }

  /* ================= hodnocení hradu útočníkem ================= */
  function pata(W, id) {                                   // buňky u vnější paty dílu
    const D = W.D, o = D.ochoz.get(id); if (!o) return [];
    const s = o.s, v = new Set(), kolik = s.a ? Math.ceil(C.delka(s)) : 5;
    for (let i = 0; i < kolik; i++) {
      let x, z; if (s.a) { const t = (i + 0.5) / kolik; x = s.a[0] + (s.c[0] - s.a[0]) * t; z = s.a[1] + (s.c[1] - s.a[1]) * t; } else { const a = Math.atan2(o.nz, o.nx) + (i - 2) * 0.5; x = s.x + Math.cos(a) * s.r * 0.8; z = s.z + Math.sin(a) * s.r * 0.8; }
      for (let t = 0.6; t < 3.2; t += 0.5) { const c = C.bunka(x + o.nx * t, z + o.nz * t); if (D.zed[c] || !D.cenaN[c]) continue; if (D.uroven[c] === o.venku) { v.add(c); break; } }
    }
    return [...v];
  }
  function obranci(W, id) { let n = 0; for (const p of W.S.lide) if (p.top === id) n++; return n; }

  function hodnot(W, u, uroven) {                          // seznam úseků od nejslabšího
    const D = W.D, S = W.S, pok = C.pokryti(W), v = [], po = C.poleSmeru(W, 'odTabora', [C.bunka(u.tabor.x, u.tabor.z)], 'pesi');
    for (const [id, o] of D.ochoz) {
      const s = o.s; if (o.venku !== (uroven || 0) || s.typ === 'vez') continue;
      const p = pata(W, id); if (!p.length) continue; const d = Math.min(...p.map(c => po.d[c])); if (d > 1e8 && !uroven) continue;
      let kr = 0; for (const c of p) kr += pok[c]; kr /= p.length;
      let pr = 0; for (const c of p) { const x = c % N, z = (c / N) | 0; for (let t = 0; t < 4; t++) if (D.prikop[C.bunka(x + 0.5 + o.nx * t, z + 0.5 + o.nz * t)]) { pr = 1; break; } }
      const pev = B.pevnost(s) * s.stav, ob = obranci(W, id);
      v.push({ id, s, d, pokryti: kr, prikop: pr, pevnost: pev, leze: s.vyska * 9 + kr * 1.1 + pr * 14 + ob * 6 + Math.min(60, d) * 0.12, boreni: pev * 0.12 + kr * 0.8 + pr * 12 + (s.typ === 'brana' ? -6 : 0) + Math.min(60, d) * 0.12 });
    }
    return v;
  }

  function jadro(W) { const s = W.S.stavby.find(s => s.typ === 'tvrz'); return s; }
  function poleJadro(W) { const s = jadro(W); return C.poleSmeru(W, 'jadro', okolo(W, s), 'pesi'); }
  function okolo(W, s) { const v = [], D = W.D; for (const c of s.b) for (const [dx, dz] of C.OKOLI) { const e = c + dx + dz * N; if (D.cenaN[e]) v.push(e); } return v; }

  function naplanuj(W, u) {
    const S = W.S, D = W.D, V = DATA.VOJSKA[u.typ], pl = u.plan = { druh: 'volno', cile: [], kolik: 0 };
    const cj = poleJadro(W).d[C.bunka(u.tabor.x, u.tabor.z)];
    if (cj < 1e8) { pl.popis = 'Cesta k tvrzi je volná.'; return; }
    const h = hodnot(W, u, 0); if (!h.length) { pl.druh = 'cekani'; return; }
    h.sort((a, b) => a.leze - b.leze); const nej = h[0];
    // druhý bod: nejméně 8 polí od prvního, aby obránci museli dělit síly
    const n = u.nep.length, druhy = h.find(q => q.leze < nej.leze + 10 && Math.hypot(C.stred(q.s)[0] - C.stred(nej.s)[0], C.stred(q.s)[1] - C.stred(nej.s)[1]) > 8);
    pl.druh = 'ztec'; pl.cile = [nej.id]; if (druhy && n >= 22) pl.cile.push(druhy.id);
    const bo = h.slice().sort((a, b) => a.boreni - b.boreni); pl.boreni = bo[0].id;
    const br = h.filter(q => q.s.typ === 'brana').sort((a, b) => a.boreni - b.boreni)[0]; pl.beranidlo = br && br.boreni < bo[0].boreni + 14 ? br.id : bo[0].id;
    pl.skore = nej.leze;
    if (u.typ === 'lupici' && nej.leze > 30 + n * 0.9) { pl.druh = 'okoli'; return; }        // na tohle si netroufnou
    if (u.typ === 'kral' && nej.leze > 62 && S.den < u.konecDen - 1.5 && u.vlna === 0) pl.druh = 'obkliceni';
  }
  const NAZEV4 = { 'Palisáda': 'palisádu', 'Kamenná zeď': 'kamennou zeď', 'Kvádrová zeď': 'kvádrovou zeď', 'Dřevěná brána': 'dřevěnou bránu', 'Kamenná brána': 'kamennou bránu', 'Dřevěná věž': 'dřevěnou věž', 'Hranatá věž': 'hranatou věž', 'Okrouhlá věž': 'okrouhlou věž' };
  function popisCile(W, id) { const o = W.D.ochoz.get(id); return o ? `${NAZEV4[B.nazev(o.s)] || B.nazev(o.s).toLowerCase()} (${DATA.STRANY1[o.strana].toLowerCase()})` : 'hradbu'; }

  /* ================= krok ================= */
  function krok(W, dt) {
    const S = W.S; posadka(W, dt); const u = S.utok; if (!u) return;
    const V = DATA.VOJSKA[u.typ], t = S.cas - u.fazeOd;
    if (S.tik % 5 === 0) { stavPoplachu(W, u); brany(W, u); }
    const zivi = u.nep.length;
    switch (u.faze) {
      case 'pochod': {
        const bl = u.nep.filter(e => e.dosel || vzd(e, u.tabor) < 7).length;
        if (u.typ === 'lupici' ? bl > 0 : bl >= zivi * 0.7 || t > 110) {
          if (u.typ === 'lupici') { naplanuj(W, u); faze(W, u, 'utok'); }
          else { faze(W, u, 'priprava'); zprava(W, 'utok', `${u.jmeno} ${sl(u, 'rozbíjí', 'rozbíjejí')} tábor ${odkud(W, { x: u.tabor.x, z: u.tabor.z })} a ${sl(u, 'staví', 'stavějí')} žebříky${stroju(u) ? ' a stroje' : ''}.`, { x: u.tabor.x, z: u.tabor.z }); }
        } break;
      }
      case 'priprava': {
        stavbaStroju(W, u, dt);
        const hot = u.stroje.every(s => s.hotov) && t > 25;
        if (hot) { naplanuj(W, u); if (u.plan.druh === 'obkliceni') { faze(W, u, 'obkliceni'); zprava(W, 'utok', `${u.jmeno}: na hradby zatím nikdo neútočí. ${sl(u, 'Chce', 'Chtějí')} hrad vyhladovět.`, {}); } else spustVlnu(W, u); }
        break;
      }
      case 'obkliceni': stroje(W, u, dt); podkop(W, u, dt); if (S.den > u.konecDen - 1 || otevreno(W, u)) { naplanuj(W, u); if (u.plan.druh === 'obkliceni') u.plan.druh = 'ztec'; spustVlnu(W, u); } break;
      case 'utok': {
        stroje(W, u, dt); podkop(W, u, dt); zasypavani(W, u, dt);
        if (S.tik % 20 === 0 && u.plan.druh !== 'volno' && otevreno(W, u)) { u.plan = { druh: 'volno', cile: [], kolik: 0 }; zprava(W, 'zle', 'Nepřítel má volnou cestu dovnitř!', { klic: 'pruchod' }); }
        else if (S.tik % 20 === 0 && u.plan.druh === 'volno' && !otevreno(W, u)) naplanuj(W, u);
        else if (S.tik % 20 === 0 && u.plan.druh === 'ztec' && u.plan.cile.some(id => !W.D.ochoz.get(id))) naplanuj(W, u);
        const mez = Math.max(4, Math.round((zivi + u.vlnaPadlo) * (u.typ === 'kral' ? 0.3 : 0.27)));
        if (u.padlo >= u.pocatek * V.ustup) ustup(W, u, sl(u, 'ztratilo', 'ztratili') + ' příliš mnoho lidí');
        else if (u.typ === 'lupici') { if (t > 75 || u.nep.every(e => e.lup)) ustup(W, u, u.nep.some(e => e.lup) ? 'utíkají s kořistí' : 'odcházejí s prázdnou'); }
        else if (u.vlnaPadlo >= mez && !u.nep.some(e => e.uvnitr)) { faze(W, u, 'prestavka'); zprava(W, 'dobre', `Útok odražen! ${u.jmeno} se ${sl(u, 'stahuje', 'stahují')} do tábora.`, {}); for (const e of u.nep) { e.stav = 'zpet'; e.leze = null; } }
        else if (t > 200 && !u.nep.some(e => e.uvnitr || e.top)) { faze(W, u, 'prestavka'); }
        break;
      }
      case 'prestavka': {
        stroje(W, u, dt); podkop(W, u, dt); const pau = u.stroje.some(s => s.typ === 'katapult' && s.hotov) ? 70 : 45;
        if (S.den > u.konecDen) ustup(W, u, sl(u, 'nemá už co jíst a táhne domů', 'nemají už co jíst a táhnou domů'));
        else if (S.obdobi === 3 && u.vlna > 0 && R.sance(S, 0.004 * dt)) ustup(W, u, sl(u, 'nechce mrznout před hradbami', 'nechtějí mrznout před hradbami'));
        else if (t > pau) { naplanuj(W, u); if (u.plan.druh !== 'cekani') spustVlnu(W, u); else faze(W, u, 'prestavka'); }
        break;
      }
      case 'odchod': if (!zivi || t > 90) konec(W, u); break;
    }
    if (!S.utok) return;
    if (u.faze !== 'odchod' && !zivi) { ustup(W, u, sl(u, 'je rozprášeno', 'jsou rozprášeni')); }
    for (const e of u.nep.slice()) nepritel(W, u, e, dt);
    if (!u.zapsanKonec && u.faze !== 'odchod' && jadroPadlo(W)) prohra(W, u);
  }
  function faze(W, u, f) { u.faze = f; u.fazeOd = W.S.cas; }
  const stroju = u => u.stroje.length;
  const jadroPadlo = W => { const j = jadro(W); return !j || j.trosky; };
  function otevreno(W, u) { return poleJadro(W).d[C.bunka(u.tabor.x, u.tabor.z)] < 1e8; }

  function spustVlnu(W, u) {
    faze(W, u, 'utok'); u.vlna++; u.vlnaPadlo = 0; let i = 0;
    const pl = u.plan; for (const e of u.nep) { e.stav = 'jde'; e.leze = null; e.cekej = (i % 12) * 0.25; if (pl.cile.length) e.cil = pl.cile[i % 5 < 3 ? 0 : pl.cile.length - 1]; i++; }
    zprava(W, 'utok', pl.druh === 'volno' ? `${u.jmeno} útočí! Cesta k tvrzi je otevřená.` : `${u.jmeno} útočí! Míří na ${popisCile(W, pl.cile[0] || pl.boreni)}.`, pl.cile.length ? { id: pl.cile[0] } : {});
    W.udalosti.push({ t: 'roh' });
  }
  function ustup(W, u, proc) {
    if (u.faze === 'odchod') return; faze(W, u, 'odchod'); u.proc = proc; for (const e of u.nep) { e.stav = 'pryc'; e.leze = null; e.stroj = 0; if (e.top) dolu(W, e, false); }
    for (const s of u.stroje) s.lidi = 0; W.S.vypad = null;
    zprava(W, 'dobre', `${u.jmeno} ${proc}.`, {});
  }

  /* ---------- poplach a brány ---------- */
  function stavPoplachu(W, u) {
    const S = W.S, D = W.D; let min = 1e9;
    for (const e of u.nep) { const d = Math.hypot(e.x - D.stred.x, e.z - D.stred.z); if (d < min) min = d; }
    const drive = S.poplach, zavreno = D.nejUroven > 0;
    if (u.faze === 'odchod') S.poplach = min < 26;
    else if (u.faze === 'utok') S.poplach = true;
    else if (u.faze === 'pochod') S.poplach = min < BJ.poplach + 14;
    else S.poplach = !zavreno || S.lide.some(p => !p.top && D.uroven[C.bunka(p.x, p.z)] === 0 && D.uroven[C.bunka(p.x, p.z)] >= 0 && S.cas - u.fazeOd < 20);
    S.oblezeni = u.faze !== 'odchod' && zavreno;
    if (S.poplach && !drive) { W.udalosti.push({ t: 'zvon' }); if (!u.zvonilo) { u.zvonilo = true; zprava(W, 'utok', 'Zvoní na poplach. Lidé se stahují do hradu.', {}); } }
    if (S.poplach && S.domobrana) svolejDomobranu(W); else if (!S.poplach) rozpustDomobranu(W);
  }
  function svolejDomobranu(W) {
    const S = W.S, ma = S.lide.filter(p => p.vojak === 'domobrana').length, ci = S.lide.filter(p => !p.vojak && p.zdravi > 50 && !(p.role === 'stavitel' && S.rozkazOprav));
    // víc střelců, než je míst na ochozech, k ničemu není: z oken tvrze jich střílí nejvýš osm
    let mist = 8; for (const o of W.D.ochoz.values()) if (o.vzdal >= 0) mist += o.mist; mist -= S.lide.filter(L.VOJAK).length;
    let n = Math.min(Math.floor((ci.length + ma) * 0.22), Math.max(4, mist), DATA.BOJ.domobranaZaklad + DATA.BOJ.domobranaNaVojaka * S.lide.filter(L.VOJAK).length) - ma; for (const p of ci) { if (n-- <= 0) break; L.zrusUkol(W, p); if (p.nese) p.nese = null; p.vojak = 'domobrana'; p.uvnitr = false; }
  }
  function rozpustDomobranu(W) { for (const p of W.S.lide) if (p.vojak === 'domobrana') { if (p.top) dolu(W, p, true); p.vojak = null; p.post = null; p.trasa = null; p.ukol = null; p.cesta = null; } }

  function brany(W, u) {
    const S = W.S; let zm = false;
    for (const s of S.stavby) if (s.typ === 'brana' && C.stoji(s)) {
      const [x, z] = C.stred(s); let chci = true;
      if (s.rucne) chci = s.rucne === 'otevrena';
      else if (u && u.faze !== 'odchod') { const bl = u.nep.some(e => Math.hypot(e.x - x, e.z - z) < 15); chci = !(bl || (u.faze !== 'pochod' && S.cas - u.fazeOd > 12) || u.faze === 'utok'); if (s.vynucena) chci = true; if (S.vypad && S.vypad.brana === s.id) chci = true; }
      else s.vynucena = false;
      if (chci !== s.otevrena) { s.otevrena = chci; zm = true; W.udalosti.push({ t: 'brana', id: s.id }); }
    }
    if (zm) { C.prepocti(W); W.verzeScena++; }
  }

  /* ================= stroje ================= */
  function stavbaStroju(W, u, dt) {
    const V = DATA.VOJSKA[u.typ], S = W.S;
    if (!u.strojeZadane) {
      u.strojeZadane = true; let k = 0;
      for (const t in V.stroje) { const n = Math.min(t === 'katapult' ? 3 : 2, Math.floor(u.pocatek / V.stroje[t])); for (let i = 0; i < n; i++) { const St = DATA.STROJE[t], a = k++ * 1.3; u.stroje.push({ id: S.dalsiId++, typ: t, x: u.tabor.x + Math.cos(a) * 3.2, z: u.tabor.z + Math.sin(a) * 3.2, y: 0, zivot: St.zivot, zbyva: St.cas * (1 + k * 0.12), hotov: false, nab: 0, smer: 0, lidi: 0 }); } }
    }
    for (const s of u.stroje) if (!s.hotov) { s.zbyva -= dt * Math.min(1.2, u.nep.length / 24 + 0.35); if (s.zbyva <= 0) { s.hotov = true; zprava(W, 'utok', `V táboře stojí ${DATA.STROJE[s.typ].nazev}.`, { x: s.x, z: s.z }); } }
  }
  function stroje(W, u, dt) {
    const S = W.S, D = W.D;
    for (const s of u.stroje.slice()) {
      const St = DATA.STROJE[s.typ]; if (!s.hotov) { stavbaStroju(W, u, dt); continue; }
      if (s.zivot <= 0) { u.stroje.splice(u.stroje.indexOf(s), 1); for (const e of u.nep) if (e.stroj === s.id) e.stroj = 0; zprava(W, 'dobre', `Zničen stroj: ${St.nazev}.`, { x: s.x, z: s.z }); W.udalosti.push({ t: 'zboreni', x: s.x, z: s.z }); continue; }
      if (s.typ !== 'katapult' && u.faze !== 'utok') { s.pristavena = 0; const po = C.poleSmeru(W, 'taborS', [C.bunka(u.tabor.x, u.tabor.z)], 'stroj'); if (vzd(s, u.tabor) > 5) posun(W, s, po, 'stroj', St.rychlost * dt); continue; }
      // osádka
      let l = 0; for (const e of u.nep) if (e.stroj === s.id) l++;
      if (l < St.lidi) for (const e of u.nep) { if (l >= St.lidi) break; if (!e.stroj && !e.top && !e.leze && !e.uvnitr && e.typ !== 'lucistnik' && e.typ !== 'podkopnik' && e.stav !== 'boj' && vzd(e, s) < 16) { e.stroj = s.id; l++; } }
      s.lidi = l; if (l < 2) continue;
      const vk = Math.min(1, l / St.lidi);
      if (s.typ === 'katapult') { katapult(W, u, s, dt, vk); continue; }
      const pl = u.plan; if (!pl || pl.druh === 'volno') continue;
      const cil = s.typ === 'vez' ? (D.ochoz.get(pl.boreni) ? (D.ochoz.get(pl.cile[0]) ? pl.cile[0] : pl.boreni) : 0) : (D.ochoz.get(pl.beranidlo) ? pl.beranidlo : pl.boreni), o = D.ochoz.get(cil); if (!o) continue;
      const pt = pata(W, cil), po = C.poleSmeru(W, 'strojPata' + cil, pt.filter(c => D.cenaS[c]), 'stroj'), c = C.bunka(s.x, s.z);
      if (po.d[c] > 1e8) { zadejZasyp(W, u, cil, s); continue; }
      if (pt.includes(c) || po.d[c] < 0.9) {
        const [mx, mz] = C.stred(o.s); s.smer = Math.atan2(mx - s.x, mz - s.z);
        if (s.typ === 'vez') { s.pristavena = cil; continue; }
        s.nab -= dt; if (s.nab <= 0) { s.nab = 2.2; const zpev = o.s.typ === 'vez' && DATA.VEZE[o.s.druh].protiStrojum || 1; B.poskod(W, o.s, St.sila * vk * zpev * (0.85 + 0.3 * R.dalsi(S)), 'beranidlo'); W.udalosti.push({ t: 'naraz', x: s.x, z: s.z, id: s.id }); }
      } else posun(W, s, po, 'stroj', St.rychlost * vk * dt);
    }
  }
  function katapult(W, u, s, dt, vk) {
    const S = W.S, D = W.D, St = DATA.STROJE.katapult; if (!u.plan) return;
    let cil = D.ochoz.get(s.cil); if (!cil || cil.venku !== 0) { s.cil = u.plan.boreni || u.plan.cile[0] || 0; cil = D.ochoz.get(s.cil); if (!cil) { const h = hodnot(W, u, 0).sort((a, b) => a.boreni - b.boreni)[0]; s.cil = h ? h.id : 0; cil = D.ochoz.get(s.cil); } }
    let mx, mz; if (cil) [mx, mz] = C.stred(cil.s); else { const j = jadro(W); if (!j) return; mx = j.x; mz = j.z; }
    const d = Math.hypot(mx - s.x, mz - s.z);
    if (d > St.dosah - 1.5) {
      const po = C.poleSmeru(W, 'katapult' + (s.cil || 0), kruh(W, mx, mz, St.dosah - 3), 'stroj'); if (po.d[C.bunka(s.x, s.z)] < 1e8 && po.d[C.bunka(s.x, s.z)] > 0.5) { posun(W, s, po, 'stroj', St.rychlost * vk * dt); return; } if (d > St.dosah + 4) return;
    }
    s.smer = Math.atan2(mx - s.x, mz - s.z); s.nab -= dt * vk; if (s.nab > 0) return; s.nab = St.nabiti;
    const tref = R.sance(S, 0.68), tx = mx + (tref ? 0 : (R.dalsi(S) - 0.5) * 8), tz = mz + (tref ? 0 : (R.dalsi(S) - 0.5) * 8);
    W.S.letici.push({ t: 'kamen', x0: s.x, z0: s.z, y0: W.T.vyska[C.bunka(s.x, s.z)] + 1, x1: tx, z1: tz, y1: W.T.vyska[C.bunka(tx, tz)] + (cil ? cil.s.vyska * 0.6 : 1), od: S.cas, do: S.cas + 1.9, id: tref && cil ? cil.s.id : 0, sila: St.sila * (0.8 + 0.4 * R.dalsi(S)) }); W.udalosti.push({ t: 'katapult', x: s.x, z: s.z });
  }
  function kruh(W, x, z, r) { const v = [], D = W.D; for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) { const d = Math.hypot(i, j); if (d > r || d < r - 2) continue; const c = C.bunka(x + i, z + j); if (D.cenaS[c] && D.uroven[c] === 0) v.push(c); } return v; }

  function letici(W) {
    const S = W.S; for (let i = S.letici.length - 1; i >= 0; i--) {
      const l = S.letici[i]; if (S.cas < l.do) continue; S.letici.splice(i, 1);
      if (l.t === 'kamen') {
        W.udalosti.push({ t: 'dopad', x: l.x1, z: l.z1, y: l.y1 }); let s = l.id && W.D.podleId.get(l.id);
        if (!s) { const c = C.bunka(l.x1, l.z1); s = W.D.podleId.get(W.D.zed[c] || W.D.bud[c]); }
        for (const p of S.lide.slice()) if (Math.hypot(p.x - l.x1, p.z - l.z1) < 1.1 && !p.uvnitr) zranObrance(W, p, 30 + 25 * R.dalsi(S), null);
        if (s && C.stoji(s)) B.poskod(W, s, l.sila, 'katapult');
      } else if (l.t === 'sip') { const e = S.utok && S.utok.nep.find(q => q.id === l.id); if (e && l.sila) zranNepritele(W, e, l.sila); }
      else if (l.t === 'sipN') { const p = S.lide.find(q => q.id === l.id); if (p && l.sila) zranObrance(W, p, l.sila, null); }
      else if (l.t === 'balista') { const s = S.utok && S.utok.stroje.find(q => q.id === l.id); if (s) s.zivot -= l.sila; }
      else if (l.t === 'pochoden') { const s = W.D.podleId.get(l.id); if (s && R.sance(S, S.pocasi.druh === 'dest' ? 0.25 : 0.6)) B.zapal(W, s, 0.1); }
    }
  }

  function zadejZasyp(W, u, cil, s) {
    if (u.zasyp) return; const D = W.D, pt = pata(W, cil); if (!pt.length) return;
    const po = C.poleSmeru(W, 'pata' + cil, pt, 'pesi'); let c = C.bunka(s.x, s.z); const b = [];
    for (let i = 0; i < 300 && c >= 0; i++) { if (D.prikop[c] && !u.zasypano.includes(c)) { b.push(c); } if (po.d[c] <= 0) break; const n = C.dalsi(W, po, c, 'pesi'); if (n < 0) break; c = n; }
    if (!b.length) { s.zivot -= 0; u.bezStroju = true; return; }
    // rozšířit na šířku stroje
    const v = new Set(b); u.zasyp = { bunky: [...v], prace: v.size * 14 }; zprava(W, 'utok', 'Nepřítel zasypává příkop.', { x: b[0] % N, z: (b[0] / N) | 0 });
  }
  function zasypavani(W, u, dt) {
    const q = u.zasyp; if (!q) return; const x = q.bunky[0] % N + 0.5, z = ((q.bunky[0] / N) | 0) + 0.5; let l = 0;
    for (const e of u.nep) if (!e.stroj && !e.top && !e.leze && e.typ !== 'lucistnik') { if (l < 8) { e.zasyp = true; if (Math.hypot(e.x - x, e.z - z) < 3) q.prace -= dt; l++; } else e.zasyp = false; }
    if (q.prace <= 0) { u.zasypano.push(...q.bunky); u.zasyp = null; for (const e of u.nep) e.zasyp = false; C.prepocti(W); W.verzeScena++; }
  }

  /* ---------- podkop ---------- */
  function podkop(W, u, dt) {
    const S = W.S, D = W.D, ko = u.nep.filter(e => e.typ === 'podkopnik'); if (ko.length < 2) { if (u.podkop) { u.podkop = null; zprava(W, 'dobre', 'Podkopníci jsou mrtví, podkop skončil.', {}); } return; }
    if (!u.podkop) {
      if (u.podkopu >= 2) return;
      const h = hodnot(W, u, 0).filter(q => q.s.mat !== 'drevo' && q.s.typ === 'zed' && !q.prikop && !q.s.b.some(c => W.T.povrch[c] === Tr.SKALA)).sort((a, b) => a.pokryti - b.pokryti || a.id - b.id)[0]; if (!h) return;
      const [mx, mz] = C.stred(h.s), o = D.ochoz.get(h.id); let c = -1; for (let t = 11; t > 6 && c < 0; t--) { const k = C.bunka(mx + o.nx * t, mz + o.nz * t); if (D.cenaN[k] && D.uroven[k] === 0) c = k; } if (c < 0) return;
      u.podkop = { id: h.id, c, post: 0, cas: BJ.podkopCas * (W.T.vyska[h.s.b[0]] > 4 ? 1.8 : 1) }; u.podkopu = (u.podkopu || 0) + 1; return;
    }
    const q = u.podkop, x = q.c % N + 0.5, z = ((q.c / N) | 0) + 0.5; let l = 0; for (const e of ko) if (Math.hypot(e.x - x, e.z - z) < 2) l++;
    q.post += dt * Math.min(1.5, l / 2) / q.cas; const o = D.ochoz.get(q.id); if (!o) { u.podkop = null; return; }
    if (q.post > 0.3 && !q.slyset) { q.slyset = true; zprava(W, 'zle', `Pod zemí je slyšet kopání, míří pod ${popisCile(W, q.id)}. Zastaví ho jen výpad.`, { id: q.id }); }
    if (q.post >= 1) { const s = o.s; u.podkop = null; B.zbor(W, s, 'podkop'); }
  }

  /* ================= jednotliví nepřátelé ================= */
  function posun(W, e, pole, druh, kr) {                  // pohyb po poli směrů; vrací false = nemá kam
    const D = W.D, c = C.bunka(e.x, e.z), n = C.dalsi(W, pole, c, druh); if (n < 0) return false;
    const tx = n % N + 0.5 + (e.ox || 0), tz = ((n / N) | 0) + 0.5 + (e.oz || 0), dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz) || 1;
    const cena = (druh === 'stroj' ? D.cenaS : D.cenaN)[c] || 1.5; kr *= cena < 1 ? 1.15 : 1 / (0.6 + 0.4 * cena);
    let nx = e.x + dx / d * Math.min(kr, d), nz = e.z + dz / d * Math.min(kr, d); const k = C.bunka(nx, nz), M = druh === 'stroj' ? D.cenaS : D.cenaN;
    if (!M[k] && k !== c) { const sx = c % N + 0.5, sz = ((c / N) | 0) + 0.5, q = Math.hypot(sx - e.x, sz - e.z) || 1; nx = e.x + (sx - e.x) / q * kr; nz = e.z + (sz - e.z) / q * kr; }
    e.x = nx; e.z = nz; e.smer = Math.atan2(dx, dz); return true;
  }

  function nepritel(W, u, e, dt) {
    const S = W.S, D = W.D, E = DATA.NEPRATELE[e.typ]; if (e.zivot <= 0) return;
    if (e.cekej > 0) { e.cekej -= dt; return; }
    e.uder -= dt; e.nab -= dt; const c = C.bunka(e.x, e.z), rych = E.rychlost * dt * (0.92 + (e.id % 7) * 0.025);
    e.uvnitr = !e.top && D.uroven[c] > 0;
    if (e.stav === 'pryc') {
      if (e.top) dolu(W, e, false);
      const po = C.poleSmeru(W, 'ven' + u.vstup, [C.bunka(u.x, u.z)], 'pesi'); if (!posun(W, e, po, 'pesi', rych * 1.25) || Math.hypot(e.x - u.x, e.z - u.z) < 2.5) { u.nep.splice(u.nep.indexOf(e), 1); u.odeslo = (u.odeslo || 0) + 1; } return;
    }
    // souboj zblízka
    const sou = nejblizObrance(W, e); if (sou) { e.stav = 'boj'; e.smer = Math.atan2(sou.x - e.x, sou.z - e.z); if (e.uder <= 0) { e.uder = BJ.uder; W.udalosti.push({ t: 'mec', x: e.x, z: e.z }); zranObrance(W, sou, E.utok * (0.7 + 0.6 * R.dalsi(S)) * (e.leze ? 0.6 : 1), e); } return; }
    if (e.stav === 'boj') e.stav = 'jde';
    if (e.top) { naHradbe(W, u, e, dt); return; }
    if (e.leze) { leze(W, u, e, dt); return; }
    if (e.stav === 'zpet' || u.faze === 'pochod' || u.faze === 'priprava' || u.faze === 'prestavka' || u.faze === 'obkliceni') {
      if (e.typ === 'podkopnik' && u.podkop && u.faze !== 'pochod') { const po = C.poleSmeru(W, 'podkop' + u.podkop.c, [u.podkop.c], 'pesi'); if (po.d[c] > 1.2) posun(W, e, po, 'pesi', rych); else e.stav = 'kope'; return; }
      if (e.stroj) { u_stroje(W, u, e, rych); return; }
      const po = C.poleSmeru(W, 'tabor', [C.bunka(u.tabor.x, u.tabor.z)], 'pesi'); const r = 2 + (e.id % 5); if (po.d[c] > r) { if (!posun(W, e, po, 'pesi', rych * (u.typ === 'lupici' ? 1 : 0.95))) e.dosel = true; } else if (u.faze === 'pochod') { e.dosel = true; e.stav = 'tabor'; } else if (e.stav === 'zpet') e.stav = 'tabor'; else e.stav = 'tabor'; return;
    }
    if (e.typ === 'podkopnik') { if (u.podkop) { const po = C.poleSmeru(W, 'podkop' + u.podkop.c, [u.podkop.c], 'pesi'); if (po.d[c] > 1.2) { e.stav = 'jde'; posun(W, e, po, 'pesi', rych); } else e.stav = 'kope'; return; } }
    if (e.stroj) { u_stroje(W, u, e, rych); return; }
    e.stav = 'jde';
    if (e.typ === 'lucistnik') { if (strelecN(W, u, e, rych)) return; }
    if (e.zasyp && u.zasyp) { const po = C.poleSmeru(W, 'zasyp' + u.zasyp.bunky[0], [u.zasyp.bunky[0]], 'pesi'); if (po.d[c] > 2) posun(W, e, po, 'pesi', rych); else e.stav = 'kope'; return; }
    if (u.typ === 'lupici') { lupic(W, u, e, rych, dt); return; }
    // uvnitř: část jde otevřít bránu, ostatní na tvrz
    if (e.uvnitr || u.plan.druh === 'volno') { dovnitr(W, u, e, rych, dt); return; }
    const id = D.ochoz.get(e.cil) ? e.cil : u.plan.cile.find(i => D.ochoz.get(i)); if (!id) { e.stav = 'tabor'; return; }
    kHradbe(W, u, e, id, rych, dt);
  }

  function u_stroje(W, u, e, rych) {
    const s = u.stroje.find(q => q.id === e.stroj); if (!s) { e.stroj = 0; return; }
    if (s.pristavena) { const o = W.D.ochoz.get(s.pristavena); if (o) { if (vzd(e, s) < 1.8 && u.nep.filter(q => q.leze && q.leze.vez === s.id).length < 3) { e.leze = { id: s.pristavena, t: 0, vez: s.id, k: e.id % 5 }; e.stroj = 0; return; } } }
    const a = (e.id % 8) / 8 * 6.283, tx = s.x + Math.cos(a) * 0.9, tz = s.z + Math.sin(a) * 0.9, d = Math.hypot(tx - e.x, tz - e.z); e.stav = 'tlaci'; if (d > 0.15) { const kr = Math.min(d, rych * 1.2); const nx = e.x + (tx - e.x) / d * kr, nz = e.z + (tz - e.z) / d * kr; if (W.D.cenaN[C.bunka(nx, nz)]) { e.x = nx; e.z = nz; } else { const po = C.poleSmeru(W, 'kstroji' + C.bunka(s.x, s.z), [C.bunka(s.x, s.z)], 'pesi'); posun(W, e, po, 'pesi', rych); } } e.smer = s.smer;
  }

  function kHradbe(W, u, e, id, rych, dt) {
    const D = W.D, pt = pata(W, id), c = C.bunka(e.x, e.z), o = D.ochoz.get(id); if (!pt.length) { e.stav = 'tabor'; return; }
    const po = C.poleSmeru(W, 'pata' + id, pt, 'pesi'); if (po.d[c] > 1e8) { dovnitr(W, u, e, rych, dt); return; }
    // věž přistavená k hradbě: přednostně po ní
    const vz = u.stroje.find(s => s.pristavena); if (vz && vzd(e, vz) < 9 && u.nep.filter(q => q.leze && q.leze.vez === vz.id).length < 3) { if (vzd(e, vz) < 1.6) { e.leze = { id: vz.pristavena, t: 0, vez: vz.id, k: e.id % 5 }; return; } const pv = C.poleSmeru(W, 'kvezi' + C.bunka(vz.x, vz.z), [C.bunka(vz.x, vz.z)], 'pesi'); posun(W, e, pv, 'pesi', rych); return; }
    if (po.d[c] > 0.5) { posun(W, e, po, 'pesi', rych); return; }
    const s = o.s; e.smer = Math.atan2(-o.nx, -o.nz);
    // u paty: lézt, sekat do dřeva nebo zapálit
    const lezu = u.nep.filter(q => q.leze && q.leze.id === id && !q.leze.vez).length, zeb = s.a ? 2 + Math.floor(C.delka(s) / 2.5) : 2;
    if (s.mat === 'drevo' && e.id % 5 === 0) { sekat(W, e, s); if (e.nab <= 0 && !s.hori && e.id % 10 === 0) { e.nab = 14; W.S.letici.push({ t: 'pochoden', x0: e.x, z0: e.z, y0: W.T.vyska[c] + 1, x1: C.stred(s)[0], z1: C.stred(s)[1], y1: W.T.vyska[c] + 1.2, od: W.S.cas, do: W.S.cas + 0.7, id: s.id }); } return; }
    if (lezu < zeb) { e.leze = { id, t: 0, k: e.id % 5 }; e.stav = 'leze'; } else if (s.mat === 'drevo' || s.typ === 'brana') sekat(W, e, s); else e.stav = 'ceka';
  }
  function sekat(W, e, s) { e.stav = 'seka'; if (e.uder <= 0) { e.uder = BJ.uder; const E = DATA.NEPRATELE[e.typ]; W.udalosti.push({ t: 'seka', x: e.x, z: e.z }); B.poskod(W, s, E.utok * (s.mat === 'drevo' ? 0.2 : 0.05), 'sekery'); } }
  function leze(W, u, e, dt) {
    const o = W.D.ochoz.get(e.leze.id); if (!o) { e.leze = null; return; } const s = o.s; e.stav = 'leze'; e.smer = Math.atan2(-o.nx, -o.nz);
    e.leze.t += dt / (e.leze.vez ? 2.2 : BJ.zebrikCas * s.vyska * 0.9); if (e.leze.t < 1) return;
    const st = C.stanoviste(W, s, e.leze.k); e.top = s.id; e.x = st.x; e.z = st.z; e.leze = null; e.nahore = 0; u.dolezli++;
    if (!u.pruniky.some(p => p.id === s.id)) { zapisPrunik(W, u, s, 'zebriky'); zprava(W, 'zle', `Nepřítel vylezl na ${popisCile(W, s.id)}!`, { id: s.id, klic: 'ochoz' }); }
  }
  function naHradbe(W, u, e, dt) {
    const S = W.S, o = W.D.ochoz.get(e.top); if (!o) { e.top = 0; return; }
    e.nahore = (e.nahore || 0) + dt; e.stav = 'jde';
    // obránce na sousedním dílu? jít po ochozu za ním
    if (e.nahore < 9) for (const n of o.sousedi) if (S.lide.some(p => p.top === n)) { const q = W.D.ochoz.get(n), st = C.stanoviste(W, q.s, e.id); const d = Math.hypot(st.x - e.x, st.z - e.z), kr = 1.6 * dt; e.smer = Math.atan2(st.x - e.x, st.z - e.z); if (d <= kr + 0.2) { e.top = n; e.x = st.x; e.z = st.z; } else { e.x += (st.x - e.x) / d * kr; e.z += (st.z - e.z) / d * kr; } return; }
    if (e.nahore > 1.8) dolu(W, e, true);
  }
  function dolu(W, e, dovnitr) {                           // seskok z ochozu na vnitřní (nebo vnější) stranu
    const o = W.D.ochoz.get(e.top); e.top = 0; const k = dovnitr ? -1 : 1; let c = -1;
    if (o) for (let t = 0.8; t < 4 && c < 0; t += 0.5) { const q = C.bunka(e.x + o.nx * k * t, e.z + o.nz * k * t); if (W.D.cenaN[q] && !W.D.zed[q]) c = q; }
    if (c < 0) c = C.nejblizsiVolna(W, e.x, e.z, W.D.cenaN); if (c >= 0) { e.x = c % N + 0.5; e.z = ((c / N) | 0) + 0.5; } e.nahore = 0;
  }
  function dovnitr(W, u, e, rych, dt) {
    const S = W.S, D = W.D, c = C.bunka(e.x, e.z);
    // otevřít bránu zevnitř, dokud většina vojska stojí venku
    if (e.uvnitr && u.plan.druh !== 'volno' && e.id % 2 === 0) {
      const br = S.stavby.find(s => s.typ === 'brana' && C.stoji(s) && !s.otevrena && D.ochoz.get(s.id) && D.ochoz.get(s.id).venku === 0);
      if (br) { const vn = C.uStavby(W, br).filter(k => D.uroven[k] >= 1), po = C.poleSmeru(W, 'brana' + br.id, vn, 'pesi'); if (po.d[c] < 1e8) { if (po.d[c] > 0.6) posun(W, e, po, 'pesi', rych); else { e.stav = 'seka'; br.vyklep = (br.vyklep || 0) + dt; if (br.vyklep > 5) { br.vyklep = 0; br.vynucena = true; br.otevrena = true; zapisPrunik(W, u, br, 'zevnitr'); C.prepocti(W); W.verzeScena++; zprava(W, 'zle', 'Nepřítel otevřel bránu zevnitř!', { id: br.id }); } } return; } }
    }
    // část vojska plení a pálí, co má po cestě; bez hradeb polovina, na nádvoří třetina
    if (e.id % (u.plan.druh === 'volno' ? 2 : 3) === 0 && u.typ !== 'lupici' && plundruj(W, u, e, rych)) return;
    const j = jadro(W); if (!j) return; const po = poleJadro(W);
    if (po.d[c] > 1e8) {                                   // další hradba v cestě: zdolat ji stejně jako první
      const ur = Math.max(0, D.uroven[c]); if (!u.plan2 || u.plan2.ur !== ur || !D.ochoz.get(u.plan2.id)) { const h = hodnot(W, u, ur).sort((a, b) => a.leze - b.leze)[0]; u.plan2 = h ? { ur, id: h.id } : null; if (h) zprava(W, 'utok', `${ur ? 'Nepřítel je na nádvoří a útočí na' : 'Nepřítel leze na'} ${popisCile(W, h.id)}.`, { id: h.id, klic: 'vnitrni' }); }
      if (u.plan2) { const pt = pata(W, u.plan2.id), pp = C.poleSmeru(W, 'pata' + u.plan2.id, pt, 'pesi'); if (pp.d[c] < 1e8) kHradbe(W, u, e, u.plan2.id, rych, dt); else plundruj(W, u, e, rych); } else plundruj(W, u, e, rych); return;
    }
    // lidé v dosahu: honit je
    if (po.d[c] > 0.6) { posun(W, e, po, 'pesi', rych); return; }
    e.smer = Math.atan2(j.x - e.x, j.z - e.z); sekat(W, e, j);
    if (e.id % 6 === 0 && e.nab <= 0) { e.nab = 18; B.zapal(W, j, 0.08); }
  }
  function plundruj(W, u, e, rych) {                        // vrací false, když už není co ničit
    const D = W.D, c = C.bunka(e.x, e.z); let s = e.cilB ? D.podleId.get(e.cilB) : null;
    if (!s || !C.stoji(s) || W.S.tik % 40 === e.id % 40) { const v = W.S.stavby.filter(q => !C.jeHradba(q) && C.stoji(q) && q.typ !== 'pole' && q.typ !== 'tvrz' && vzd(q, e) < 34).sort((a, b) => vzd(a, e) - vzd(b, e)); s = null; for (const q of v.slice(0, 6)) if (C.poleSmeru(W, 'bud' + q.id, okolo(W, q), 'pesi').d[c] < 1e8) { s = q; break; } e.cilB = s ? s.id : 0; }
    if (!s) return false; const po = C.poleSmeru(W, 'bud' + s.id, okolo(W, s), 'pesi'); if (po.d[c] > 1e8) { e.cilB = 0; return false; }
    if (po.d[c] > 0.6) posun(W, e, po, 'pesi', rych); else { e.smer = Math.atan2(s.x - e.x, s.z - e.z); sekat(W, e, s); if (e.nab <= 0) { e.nab = 9; B.zapal(W, s, 0.14); } } return true;
  }

  const KORIST = { jidlo: 1, zelezo: 1, zbrane: 1, sipy: 1 };   // kámen a klády nikdo na zádech nepovleče
  function lupic(W, u, e, rych, dt) {
    const S = W.S, D = W.D, c = C.bunka(e.x, e.z);
    if (e.lup) { const po = C.poleSmeru(W, 'ven' + u.vstup, [C.bunka(u.x, u.z)], 'pesi'); if (!posun(W, e, po, 'pesi', rych) || Math.hypot(e.x - u.x, e.z - u.z) < 2.5) { u.nep.splice(u.nep.indexOf(e), 1); u.odeslo = (u.odeslo || 0) + 1; } return; }
    // nejbližší dosažitelný sklad
    if (!e.cilB || S.tik % 30 === e.id % 30) {
      e.cilB = 0; let nd = 1e8; for (const s of S.stavby) { const B1 = DATA.BUDOVY[s.typ]; if (!B1 || B1.skryty || !C.stoji(s)) continue; let h = 0; for (const i in s.zasoby) if (KORIST[i]) h += s.zasoby[i] * DATA.SUROVINY[i].cena; if (h < 6) continue; const po = C.poleSmeru(W, 'bud' + s.id, okolo(W, s).concat(s.typ === 'pole' ? s.b : []), 'pesi'); const d = po.d[c] - Math.min(12, h * 0.1); if (po.d[c] < 1e8 && d < nd) { nd = d; e.cilB = s.id; } }
    }
    const s = D.podleId.get(e.cilB);
    if (s && C.stoji(s)) {
      const po = C.poleSmeru(W, 'bud' + s.id, okolo(W, s).concat(s.typ === 'pole' ? s.b : []), 'pesi'); if (po.d[c] > 0.6) { posun(W, e, po, 'pesi', rych); return; }
      e.stav = 'krade'; e.krade = (e.krade || 0) + dt; if (e.krade < 4) return; e.krade = 0;
      let nej = null, nh = 0; for (const i in s.zasoby) { if (!KORIST[i]) continue; const h = s.zasoby[i] * DATA.SUROVINY[i].cena; if (h > nh) { nh = h; nej = i; } }
      if (nej) { const k = Math.min(s.zasoby[nej], nej === 'zbrane' ? 1 : 9); s.zasoby[nej] -= k; e.lup = k; e.lupCo = nej; u.ukradeno[nej] = (u.ukradeno[nej] || 0) + k; if (e.id % 4 === 0 && !(s.typ === 'tvrz')) B.zapal(W, s, 0.08); if (!u.pruniky.some(p => p.druh === 'kradez')) u.pruniky.push({ druh: 'kradez', id: s.id, nazev: B.nazev(s), uroven: D.uroven[s.b[0]] }); } else e.cilB = 0;
      return;
    }
    const pl = u.plan; if (pl.druh === 'ztec' && pl.cile.length && D.ochoz.get(pl.cile[0])) { if (e.uvnitr) { dovnitr(W, u, e, rych, dt); return; } kHradbe(W, u, e, pl.cile[0], rych, dt); return; }
    if (pl.druh === 'okoli') { // zapálit, co je venku
      const v = S.stavby.filter(q => !C.jeHradba(q) && C.stoji(q) && D.uroven[q.b[0]] === 0 && B.hori(q) && !q.hori).sort((a, b) => vzd(a, e) - vzd(b, e))[0]; if (v) { const po = C.poleSmeru(W, 'bud' + v.id, okolo(W, v), 'pesi'); if (po.d[c] < 1e8) { if (po.d[c] > 0.6) posun(W, e, po, 'pesi', rych); else if (e.nab <= 0) { e.nab = 22; B.zapal(W, v, 0.1); } return; } }
      e.stav = 'ceka'; if (S.cas - u.fazeOd > 30) ustup(W, u, 'si na hradby netroufají a odcházejí'); return;
    }
    if (e.uvnitr || pl.druh === 'volno') dovnitr(W, u, e, rych, dt); else e.stav = 'ceka';
  }

  function strelecN(W, u, e, rych) {
    const S = W.S, D = W.D, E = DATA.NEPRATELE.lucistnik, y = W.T.vyska[C.bunka(e.x, e.z)] + 0.8; let nej = null, nd = E.dosah;
    if (e.nab <= 0 || !e.cilP) { for (const p of S.lide) { if (p.uvnitr) continue; const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < nd && C.vidi(W, e.x, y, e.z, p.x, (p.top ? p.y : W.T.vyska[C.bunka(p.x, p.z)]) + 0.8, p.z, 0, p.top)) { nd = d; nej = p; } } e.cilP = nej ? nej.id : 0; if (e.nab <= 0 && !nej) e.nab = 0.6; }
    else { const p = S.lide.find(q => q.id === e.cilP); if (p && Math.hypot(p.x - e.x, p.z - e.z) < E.dosah) { nej = p; } else e.cilP = 0; }
    if (!nej) return false; e.stav = 'strili'; e.smer = Math.atan2(nej.x - e.x, nej.z - e.z);
    if (e.nab <= 0) {
      e.nab = E.nabiti * (0.9 + 0.2 * R.dalsi(S)); const d = Math.hypot(nej.x - e.x, nej.z - e.z), s = nej.top && D.podleId.get(nej.top); const kryt = s ? (s.doplnky.cimburi ? BJ.kryti : 0) + BJ.krytiBez : 0;
      const sance = (0.5 - d * 0.018) * (1 - kryt); const zas = R.sance(S, sance); strela(W, 'sipN', e.x, y, e.z, nej.x, (nej.top ? nej.y : W.T.vyska[C.bunka(nej.x, nej.z)]) + 0.7, nej.z, nej.id, zas ? E.strela * (0.7 + 0.6 * R.dalsi(S)) : 0);
    }
    return true;
  }
  function strela(W, t, x0, y0, z0, x1, y1, z1, id, sila) { const S = W.S, d = Math.hypot(x1 - x0, z1 - z0); if (!sila) { x1 += (R.dalsi(S) - 0.5) * 2; z1 += (R.dalsi(S) - 0.5) * 2; } S.letici.push({ t, x0, y0, z0, x1, y1, z1, id, sila, od: S.cas, do: S.cas + 0.25 + d * 0.055 }); W.udalosti.push({ t: 'tetiva', x: x0, z: z0 }); }

  // nejbližší obránce nebo civilista na dosah ruky (stejné patro)
  function nejblizObrance(W, e) {
    const S = W.S; let n = null, nd = e.top || e.leze ? 1.7 : 1.25; const patro = e.top || (e.leze && e.leze.t > 0.86 ? e.leze.id : 0); if (e.leze && !patro) return null;
    for (const p of S.lide) { if (p.uvnitr || (p.top || 0) !== patro) continue; const dx = p.x - e.x, dz = p.z - e.z; if (dx > nd || dx < -nd || dz > nd || dz < -nd) continue; const d = Math.hypot(dx, dz); if (d < nd) { nd = d; n = p; } } return n;
  }

  /* ================= zranění ================= */
  function zranNepritele(W, e, sila) {
    const u = W.S.utok; if (!u || e.zivot <= 0) return; e.zivot -= sila * (1 - DATA.NEPRATELE[e.typ].obrana); e.zasah = W.S.cas; if (e.zivot > 0) return;
    const i = u.nep.indexOf(e); if (i < 0) return; u.nep.splice(i, 1); u.padlo++; u.vlnaPadlo++; W.S.statistika.nepratel++; W.udalosti.push({ t: 'smrtN', x: e.x, z: e.z, typ: e.typ, top: e.top });
    if (e.lup) { const s = W.S.stavby.find(q => B.kapacita(q, e.lupCo)); if (s) { B.uloz(W, e.lupCo, Math.floor(e.lup), e.x, e.z); u.ukradeno[e.lupCo] -= e.lup; } }
  }
  function zranObrance(W, p, sila, e) {
    const S = W.S, V = DATA.VOJACI[p.vojak === 'domobrana' ? 'strelec' : p.vojak], ob = V ? V.obrana * (S.stavby.some(s => s.typ === 'zbrojnice' && C.stoji(s)) ? 1.25 : 1) + (S.mistri.zbrojir && V ? 0.14 : 0) : 0;
    p.zdravi -= sila * (1 - ob) * 100 / (V ? V.zivot : 55); p.zasah = S.cas; if (p.zdravi > 0) return;
    const v = L.VOJAK(p), umre = R.sance(S, (S.mistri.lekar ? 0.3 : 0.6)) || (e && e.uvnitr && !v);
    if (umre) { if (S.utok) S.utok.ztraty[v ? 'vojaci' : 'lide']++; L.zemri(W, p, null); if (S.utok && (S.utok.ztraty.vojaci + S.utok.ztraty.lide) % 4 === 1) zprava(W, 'zle', `${p.jmeno} ${v ? 'padl na hradbách' : 'zahynul'}. Celkem ztráty: ${S.utok.ztraty.vojaci + S.utok.ztraty.lide}.`.replace('padl na', 'zemřel(a) na').replace('zahynul', 'zahynul(a)'), { klic: 'ztraty' }); }
    else { p.zdravi = 6; p.ranen = true; if (p.top) dolu(W, p, true); L.zrusUkol(W, p); p.trasa = null; p.post = null; if (p.vojak === 'domobrana') p.vojak = null; }
  }

  /* ================= posádka ================= */
  // rozmístění po stranách: auto = podle hrozby, jinak podle kvót hráče
  function kvoty(W, vojaci) {
    const S = W.S, D = W.D, u = S.utok, v = [0, 0, 0, 0, 0], mista = [0, 0, 0, 0, 0]; for (const [, o] of D.ochoz) if (o.vzdal >= 0) mista[o.strana] += o.mist;
    if (S.posadka.rezim === 'rucne') { const s = S.posadka.kvoty.reduce((a, b) => a + b, 0) || 1; let z = vojaci; for (let i = 0; i < 5; i++) { v[i] = Math.min(z, Math.round(vojaci * S.posadka.kvoty[i] / s)); z -= v[i]; } if (z) { const i = S.posadka.kvoty.indexOf(Math.max(...S.posadka.kvoty)); v[i] += z; } }
    else {
      const h = [0, 0, 0, 0, 0]; for (let i = 0; i < 5; i++) h[i] = mista[i] ? (i === 4 ? 0.25 : 1) : 0;
      if (u && u.faze !== 'odchod') for (const e of u.nep) { const dx = e.x - D.stred.x, dz = e.z - D.stred.z, d = Math.hypot(dx, dz), s = Math.abs(dz) > Math.abs(dx) ? (dz < 0 ? 0 : 2) : (dx > 0 ? 1 : 3); const w = d < 12 ? 0.8 : d < 40 ? 1 : 0.4; const cil = e.leze || e.top ? D.ochoz.get(e.top || e.leze.id) : D.ochoz.get(e.cil); h[u.faze === 'utok' && cil ? cil.strana : s] += w * (e.leze || e.top ? 3 : 1); }
      const s = h.reduce((a, b) => a + b, 0) || 1; let z = vojaci; const por = [0, 1, 2, 3, 4].sort((a, b) => h[b] - h[a]); for (const i of por) { v[i] = Math.min(z, mista[i] + 2, Math.ceil(vojaci * h[i] / s)); z -= v[i]; }
      for (const i of por) if (z > 0 && mista[i] > v[i]) { const k = Math.min(z, mista[i] - v[i]); v[i] += k; z -= k; }
    }
    for (let i = 0; i < 4; i++) if (S.rozkazy[i] === 'ustoupit') { v[4] += v[i]; v[i] = 0; }
    return { v, mista };
  }
  function rozestav(W) {
    const S = W.S, D = W.D, u = S.utok, voj = S.lide.filter(p => p.vojak && !p.ranen && p.zdravi > 15 && !(S.vypad && S.vypad.ids.includes(p.id))); if (!voj.length) { W.kvoty = null; return; }
    const { v } = kvoty(W, voj.length); W.kvoty = v;
    // stanoviště podle naléhavosti
    const post = [[], [], [], [], []]; const zlo = u ? u.nep.filter(e => u.faze === 'utok' || u.faze === 'pochod') : [];
    for (const [id, o] of D.ochoz) {
      if (o.vzdal < 0) continue; const [mx, mz] = C.stred(o.s); let d = 40, nal = 0; for (const e of zlo) { const q = Math.hypot(e.x - mx, e.z - mz); if (q < d) d = q; if ((e.leze && e.leze.id === id) || e.top === id) nal += 12; }
      if (u && u.plan && u.faze === 'utok' && u.plan.cile.includes(id)) nal += 14;
      const zakl = (o.s.typ === 'vez' ? 9 : o.s.typ === 'brana' ? 6 : 0) + nal - d * 0.9 - o.vzdal * 0.3;
      for (let k = 0; k < o.mist; k++) post[o.strana].push({ id, k, sc: zakl - k * (nal ? 1.2 : 4), vez: o.s.typ === 'vez' });
    }
    const volni = new Set(voj), prirad = (p, q) => { volni.delete(p); q.obs = true; if (!p.post || p.post.id !== q.id || p.post.k !== q.k) { p.post = { id: q.id, k: q.k }; p.trasa = null; } };
    for (let i = 0; i < 5; i++) {
      const ps = post[i].sort((a, b) => b.sc - a.sc || a.id - b.id || a.k - b.k).slice(0, v[i]);
      // kdo už na úseku stojí, zůstává; zbytek podle vzdálenosti
      for (const q of ps) { let nej = null, nd = 1e9; const o = D.ochoz.get(q.id), [mx, mz] = C.stred(o.s); for (const p of volni) { const d = Math.hypot(p.x - mx, p.z - mz) - (p.top === q.id ? 8 : p.top ? 3 : 0) - (p.post && p.post.id === q.id && p.post.k === q.k ? 6 : 0) - (q.vez && p.vojak !== 'kopinik' ? 5 : 0); if (d < nd) { nd = d; nej = p; } } if (nej) prirad(nej, q); }
    }
    for (const p of volni) if (p.post) { p.post = null; p.trasa = null; }
  }

  function trasaNa(W, p, id) {                             // body [{x,z,top}] z místa p na díl id; null = nejde, 0 = čekej
    const D = W.D, cil = D.ochoz.get(id); if (!cil || cil.vzdal < 0) return null;
    // hledání po ochozu od cíle
    const zp = new Map([[id, 0]]), fr = [id], pr = []; for (let i = 0; i < fr.length; i++) { const o = D.ochoz.get(fr[i]); if (o.pristup) pr.push(fr[i]); if (fr[i] === p.top) break; for (const n of o.sousedi) if (!zp.has(n)) { zp.set(n, fr[i]); fr.push(n); } }
    const po = od => { const v = []; for (let k = zp.get(od); k; k = zp.get(k)) { const [x, z] = C.stred(D.podleId.get(k)); v.push({ x, z, top: k }); } return v; };
    if (p.top && zp.has(p.top)) return po(p.top);
    if (W.rozpocet <= 0) return 0; W.rozpocet--;
    const v = []; let x = p.x, z = p.z; if (p.top) { const o = D.ochoz.get(p.top); const c = C.nejblizsiVolna(W, p.x, p.z, null, k => D.uroven[k] >= (o ? Math.max(1, o.venku) : 0)); const k = c >= 0 ? c : C.nejblizsiVolna(W, p.x, p.z); x = k % N + 0.5; z = ((k / N) | 0) + 0.5; v.push({ x, z, top: 0 }); }
    pr.sort((a, b) => { const q = C.stred(D.podleId.get(a)), r = C.stred(D.podleId.get(b)); return Math.hypot(q[0] - x, q[1] - z) - Math.hypot(r[0] - x, r[1] - z); });
    for (const a of pr.slice(0, 3)) { const s = D.podleId.get(a), b = C.najdi(W, x, z, C.uStavby(W, s)); if (!b) continue; for (let i = 0; i < b.length; i += 2) v.push({ x: b[i], z: b[i + 1], top: 0 }); const [mx, mz] = C.stred(s); v.push({ x: mx, z: mz, top: a }); return v.concat(po(a)); }
    return null;
  }
  function pohybTrasy(W, p, rych) {                        // true = došel
    const T = p.trasa; if (!T || !T.length) return true; const b = T[0], dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
    if (b.top && !W.D.ochoz.get(b.top)) { p.trasa = null; return false; } if (!b.top && !W.D.cena[C.bunka(b.x, b.z)]) { p.trasa = null; return false; }
    if ((p.top || 0) !== (b.top || 0) && !(p.top && b.top)) { p.stoupa = (p.stoupa || 0) + rych; if (p.stoupa < 1.6) return false; p.stoupa = 0; p.top = b.top; if (d > 2.6 && b.top) { p.x = b.x; p.z = b.z; } }
    if (d <= rych) { p.x = b.x; p.z = b.z; p.top = b.top; T.shift(); return !T.length; }
    p.x += dx / d * rych; p.z += dz / d * rych; p.smer = Math.atan2(dx, dz); return false;
  }

  function posadka(W, dt) {
    const S = W.S, D = W.D, u = S.utok; if (S.tik % (u ? 15 : 50) === 0) rozestav(W); if (S.tik % 10 === 0 && !u) brany(W, null);
    let y; const hor = S.poplach ? 1.3 : 0.8;
    for (const p of S.lide.slice()) {
      if (p.ranen) { p.zdravi = Math.min(100, p.zdravi + dt * 0.05 * (W.maLazebnu ? 3 : 1)); if (p.zdravi > 45) p.ranen = false; if (p.vojak && p.top) dolu(W, p, true); if (p.vojak) { leziRanen(W, p, dt); continue; } }
      if (!p.vojak) continue; const V = DATA.VOJACI[p.vojak] || DATA.VOJACI.strelec; p.nab = (p.nab || 0) - dt; p.uder = (p.uder || 0) - dt; p.unava = Math.max(0, (p.unava || 0) - dt * 0.6); p.uvnitr = false;
      const rych = DATA.LIDE.rychlost * hor * dt * (0.7 + 0.3 * p.zdravi / 100); p.y = p.top && D.ochoz.get(p.top) ? C.vrchol(W, D.podleId.get(p.top), p.x, p.z) : W.T.vyska[C.bunka(p.x, p.z)]; if (p.top && !D.ochoz.get(p.top)) { p.top = 0; continue; }
      p.dela = null;
      if (S.vypad && S.vypad.ids.includes(p.id)) { vypadClen(W, p, dt, rych * 1.15 * (W.maStaje ? 1.5 : 1)); continue; }
      if (u) {
        const e = nejblizNepritel(W, p, p.vojak === 'kopinik' ? 1.9 : 1.6); if (e) { p.dela = 'boj'; p.smer = Math.atan2(e.x - p.x, e.z - p.z); p.unava = Math.min(100, p.unava + dt * 2.2); if (p.uder <= 0) { p.uder = BJ.uder; const k = p.vojak === 'domobrana' ? 0.5 : 1; zranNepritele(W, e, V.utok * k * (0.7 + 0.6 * R.dalsi(S)) * (1 + 0.1 * L.dov(p, 'boj')) * (e.leze ? 1.5 : 1) * (1 - 0.35 * p.unava / 100) * (W.maZbrojnici ? 1.15 : 1)); L.uc(p, 'boj', 30); W.udalosti.push({ t: 'mec', x: p.x, z: p.z }); } continue; }
        // nepřítel uvnitř: pěší ho loví na zemi
        if (p.vojak === 'kopinik' && !p.honi) { const q = u.nep.find(n => n.uvnitr && Math.hypot(n.x - p.x, n.z - p.z) < 16); if (q) { p.honi = q.id; p.trasa = null; } }
        if (p.honi) { const q = u.nep.find(n => n.id === p.honi); if (!q || !q.uvnitr) { p.honi = 0; p.trasa = null; } else { if (!p.trasa || S.tik % 12 === p.id % 12) { const t = trasaZem(W, p, [C.bunka(q.x, q.z)]); if (t === null) { p.honi = 0; } else if (t) p.trasa = t; } if (p.trasa) pohybTrasy(W, p, rych); continue; } }
      }
      if (p.post) {
        if (p.top === p.post.id && (!p.trasa || !p.trasa.length)) {
          const st = C.stanoviste(W, D.podleId.get(p.post.id), p.post.k), d = Math.hypot(st.x - p.x, st.z - p.z); if (d > 0.1) { const k = Math.min(d, rych); p.x += (st.x - p.x) / d * k; p.z += (st.z - p.z) / d * k; }
          const o = D.ochoz.get(p.post.id); if (!u) { p.smer = Math.atan2(o.nx, o.nz); p.dela = 'hlida'; } else if (p.vojak !== 'kopinik' || p.nab > -9) strelba(W, p, dt);
          continue;
        }
        if (!p.trasa) { if (p.cekejT > 0) { p.cekejT -= dt; continue; } const t = trasaNa(W, p, p.post.id); if (t === 0) continue; if (t === null) { p.post = null; p.cekejT = 3; continue; } p.trasa = t; }
        pohybTrasy(W, p, rych); if (u && p.vojak !== 'kopinik' && p.top) strelba(W, p, dt); continue;
      }
      // bez místa na hradbě: stráž u tvrze, na zemi
      if (p.cekejT > 0) p.cekejT -= dt; const j = jadro(W); if (!j) continue; const vd = Math.hypot(p.x - j.x, p.z - j.z);
      if ((vd > 7 || p.top) && !p.trasa) { const t = trasaZem(W, p, okolo(W, j)); if (t) p.trasa = t; } if (p.trasa) pohybTrasy(W, p, rych); else if (u) strelba(W, p, dt); else if (!p.trasa && W.maKasarnu) { p.dela = 'cvici'; L.uc(p, 'boj', dt); }
    }
    if (S.vypad) vypad(W, dt);
    y = 0; return y;
  }
  function leziRanen(W, p, dt) { const j = jadro(W); p.dela = 'krci'; if (!j) return; if (Math.hypot(p.x - j.x, p.z - j.z) > 5 && !p.trasa) { const t = trasaZem(W, p, okolo(W, j)); if (t) p.trasa = t; } if (p.trasa) { p.y = W.T.vyska[C.bunka(p.x, p.z)]; pohybTrasy(W, p, dt * 1.1); } }
  function trasaZem(W, p, cile) {
    if (W.rozpocet <= 0) return 0; W.rozpocet--; let x = p.x, z = p.z; const v = [];
    if (p.top) { const o = W.D.ochoz.get(p.top); const c = C.nejblizsiVolna(W, x, z, null, k => W.D.uroven[k] >= (o ? o.venku + 1 : 1)), k = c >= 0 ? c : C.nejblizsiVolna(W, x, z); if (k < 0) return null; x = k % N + 0.5; z = ((k / N) | 0) + 0.5; v.push({ x, z, top: 0 }); }
    const b = C.najdi(W, x, z, cile); if (!b) return null; for (let i = 0; i < b.length; i += 2) v.push({ x: b[i], z: b[i + 1], top: 0 }); return v;
  }
  function nejblizNepritel(W, p, r) {
    let n = null, nd = r; for (const e of W.S.utok.nep) { const patro = e.top || (e.leze && e.leze.t > 0.8 ? e.leze.id : 0); if (patro !== (p.top || 0) || (e.leze && !patro)) continue; const dx = e.x - p.x, dz = e.z - p.z; if (dx > 3 || dx < -3 || dz > 3 || dz < -3) continue; const d = Math.hypot(dx, dz) - (e.leze ? 0.9 : 0); if (d < nd) { nd = d; n = e; } } return n;
  }

  function strelba(W, p, dt) {
    const S = W.S, D = W.D, u = S.utok, dom = p.vojak === 'domobrana', V = DATA.VOJACI.strelec; if (p.vojak === 'kopinik') { if (p.nab <= 0) kamenem(W, p); return; }
    const s = p.top ? D.podleId.get(p.top) : null, o = p.top ? D.ochoz.get(p.top) : null;
    if (s && s.doplnky.balista && p.post && p.post.k === 0) { balista(W, p, s, o); }
    if (p.nab > 0) { p.dela = 'strili'; return; } p.nab = 0.5; if ((W.zas.sipy || 0) < 1) { kamenem(W, p); return; }
    const oy = p.y + 0.8, ox = p.x + (o ? o.nx * (s.a ? 0 : s.r * 0.4) : 0), oz = p.z + (o ? o.nz * (s.a ? 0 : s.r * 0.4) : 0);
    const st = o ? S.rozkazy[o.strana] : 'drzet', dos = st === 'setrit' ? 7.5 : V.dosah + Math.min(4, Math.max(0, (p.y - W.T.vyska[C.bunka(p.x + (o ? o.nx * 6 : 0), p.z + (o ? o.nz * 6 : 0))]) * 0.5));
    const k = []; for (const e of u.nep) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < dos) k.push([d - (e.leze ? 3 : 0) + (e.stroj ? 2 : 0) + (e.top ? 2 : 0), e, d]); } if (!k.length) return; k.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(6, k.length); i++) {
      const e = k[i][1], d = k[i][2], c = C.bunka(e.x, e.z); let ty = W.T.vyska[c] + 0.6; const q = e.leze ? D.podleId.get(e.leze.id) : null; if (e.leze && q) ty += q.vyska * e.leze.t; if (e.top) ty = C.vrchol(W, D.podleId.get(e.top) || s, e.x, e.z) + 0.6;
      if (s && !e.top && !C.dostrelDolu(s, oy - ty, d)) continue; if (!C.vidi(W, ox, oy, oz, e.x, ty, e.z, p.top, e.top || (e.leze && !s ? e.leze.id : 0))) continue;
      p.nab = V.nabiti * (dom ? 1.35 : 1) * (0.92 + 0.16 * R.dalsi(S)) * (1 + 0.3 * p.unava / 100); p.unava = Math.min(100, p.unava + 1.2); p.smer = Math.atan2(e.x - p.x, e.z - p.z); p.dela = 'strili'; if (R.sance(S, 0.94)) { B.odeber(W, 'sipy', 1); W.zas.sipy--; }
      const sance = Math.max(0.08, 0.69 - d * 0.026 + 0.035 * L.dov(p, 'boj') + Math.min(0.14, Math.max(0, oy - ty) * 0.025)) * (dom ? 0.46 : 1) * (e.stroj ? 0.5 : 1) * (S.pocasi.druh === 'bourka' ? 0.7 : 1) * (S.dne > 0.85 || S.dne < 0.05 ? 0.85 : 1);
      const zas = R.sance(S, sance); strela(W, 'sip', p.x, oy, p.z, e.x, ty, e.z, e.id, zas ? V.strela * (0.7 + 0.6 * R.dalsi(S)) * (W.maZbrojnici ? 1.15 : 1) : 0); L.uc(p, 'boj', 14); return;
    }
  }
  function kamenem(W, p) {                                 // bez šípů: kameny na ty u paty (jen s podsebitím) a na lezoucí
    const S = W.S, u = S.utok; if (!u || !p.top) return; const s = W.D.podleId.get(p.top), pod = s.doplnky.podsebiti;
    for (const e of u.nep) { if (e.top) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if ((e.leze && e.leze.id === p.top && d < 3.2) || (pod && d < 2.6)) { p.nab = 3.4; p.dela = 'strili'; const zas = R.sance(S, 0.55); strela(W, 'sip', p.x, p.y + 0.8, p.z, e.x, W.T.vyska[C.bunka(e.x, e.z)] + 0.5, e.z, e.id, zas ? 13 : 0); return; } }
    p.nab = 0.6;
  }
  function balista(W, p, s, o) {
    s.balNab = (s.balNab || 0) - 0.1; if (s.balNab > 0) return; const S = W.S; let nej = null, nd = 21; for (const q of S.utok.stroje) if (q.hotov) { const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < nd) { nd = d; nej = q; } } if (!nej) return;
    s.balNab = 7.5; const zas = R.sance(S, 0.85 - nd * 0.015); strela(W, 'balista', s.x + o.nx, s.y + s.vyska + 0.8, s.z + o.nz, nej.x, W.T.vyska[C.bunka(nej.x, nej.z)] + 0.8, nej.z, nej.id, zas ? 42 + 16 * R.dalsi(S) : 0);
  }

  /* ---------- výpad ---------- */
  function zahajVypad(W, kolik) {
    const S = W.S, u = S.utok; if (!u || S.vypad) return 'Teď není na koho vyrazit.'; const br = S.stavby.filter(s => s.typ === 'brana' && C.stoji(s) && W.D.ochoz.get(s.id) && W.D.ochoz.get(s.id).venku === 0); if (!br.length) return 'Výpad potřebuje bránu.';
    const k = S.lide.filter(p => p.vojak === 'kopinik' && !p.ranen && p.zdravi > 50).sort((a, b) => b.zdravi - a.zdravi).slice(0, kolik || 8); if (k.length < 3) return 'Na výpad jsou potřeba aspoň tři zdraví kopiníci.';
    if (!u.stroje.some(s => s.hotov) && !u.podkop && u.faze !== 'utok') return 'Nepřítel je v táboře a nemá stroje ani podkop. Výpad by byl k ničemu.';
    S.vypad = { ids: k.map(p => p.id), faze: 'ven', od: S.cas, brana: br[0].id, zabito: u.padlo }; for (const p of k) { p.trasa = null; p.post = null; p.honi = 0; } brany(W, u); zprava(W, 'stavba', `Výpad: ${k.length} kopiníků vyráží z brány.`, { id: br[0].id }); return null;
  }
  function cilVypadu(W, x, z) { const u = W.S.utok; if (!u) return null; let n = null, nd = 1e9; if (u.podkop) { const c = u.podkop.c; n = { x: c % N + 0.5, z: ((c / N) | 0) + 0.5, podkop: true }; nd = Math.hypot(n.x - x, n.z - z) - 14; } for (const s of u.stroje) if (s.hotov) { const d = Math.hypot(s.x - x, s.z - z); if (d < nd) { nd = d; n = s; } } if (!n) for (const e of u.nep) if (!e.top && !e.uvnitr) { const d = Math.hypot(e.x - x, e.z - z); if (d < nd) { nd = d; n = e; } } return n; }
  function vypadClen(W, p, dt, rych) {
    const S = W.S, v = S.vypad, u = S.utok; const e = nejblizNepritel(W, p, 2); if (e) { p.dela = 'boj'; p.smer = Math.atan2(e.x - p.x, e.z - p.z); if (p.uder <= 0) { p.uder = BJ.uder; const V = DATA.VOJACI.kopinik; zranNepritele(W, e, V.utok * (W.maStaje ? 1.7 : 1.2) * (0.7 + 0.6 * R.dalsi(S)) * (1 + 0.1 * L.dov(p, 'boj'))); W.udalosti.push({ t: 'mec', x: p.x, z: p.z }); } if (v.faze === 'ven' || R.sance(S, 0.4)) return; }
    if (v.faze === 'ven') {
      const c = cilVypadu(W, p.x, p.z); if (!c) { v.faze = 'zpet'; return; } const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < 1.7 && c.hotov) { p.dela = 'boj'; if (p.uder <= 0) { p.uder = BJ.uder; c.zivot -= 14; W.udalosti.push({ t: 'seka', x: p.x, z: p.z }); } return; }
      if (!p.trasa || S.tik % 15 === p.id % 15) { const t = trasaZem(W, p, [C.nejblizsiVolna(W, c.x, c.z)]); if (t) p.trasa = t; else if (t === null) { v.faze = 'zpet'; p.trasa = null; return; } } pohybTrasy(W, p, rych); return;
    }
    if (!p.trasa) { const j = jadro(W); const t = trasaZem(W, p, okolo(W, j)); if (t) p.trasa = t; else if (t === null) { p.cekejT = 1; } } pohybTrasy(W, p, rych * 1.1);
  }
  function vypad(W) {
    const S = W.S, v = S.vypad, u = S.utok; v.ids = v.ids.filter(id => { const p = S.lide.find(q => q.id === id); return p && !p.ranen; }); const cl = v.ids.map(id => S.lide.find(q => q.id === id));
    if (v.faze === 'ven' && (S.cas - v.od > 45 || cl.length < v.ids.length * 0.5 || !u || cl.reduce((a, p) => a + p.zdravi, 0) / (cl.length || 1) < 40 || !cilVypadu(W, W.D.stred.x, W.D.stred.z))) { v.faze = 'zpet'; v.zpet = S.cas; for (const p of cl) p.trasa = null; }
    if (v.faze === 'zpet' && !v.zpet) { v.zpet = S.cas; for (const p of cl) p.trasa = null; }
    if (!cl.length || !u || (v.faze === 'zpet' && (S.cas - v.zpet > 40 || cl.every(p => W.D.uroven[C.bunka(p.x, p.z)] >= 1)))) { S.vypad = null; if (u) zprava(W, cl.length ? 'dobre' : 'zle', cl.length ? `Výpad se vrátil. Padlo při něm ${u.padlo - v.zabito} nepřátel.` : 'Z výpadu se nikdo nevrátil.', {}); }
  }

  /* ================= vyhodnocení ================= */
  function zapisPrunik(W, u, s, druh) {
    if (u.pruniky.some(p => p.id === s.id && p.druh === druh)) return; const o = W.D.ochoz.get(s.id), pok = C.pokryti(W), pt = pata(W, s.id); let k = 0; for (const c of pt) k += pok[c]; k = pt.length ? k / pt.length : 0;
    u.pruniky.push({ id: s.id, druh, cas: S_cas(W, u), nazev: B.nazev(s), strana: o ? o.strana : 0, stavPred: u.stavPred[s.id] === undefined ? 1 : u.stavPred[s.id], vyska: s.vyska, mat: s.mat, pokryti: Math.round(k), obrancu: obranci(W, s.id), uroven: o ? o.venku : 0, cimburi: !!s.doplnky.cimburi, zatarasa: !!s.zatarasa });
  }
  const S_cas = (W, u) => Math.round((W.S.den - u.od) * 10) / 10;
  function poZboreni(W, s, zdroj) {
    const u = W.S.utok; if (u && C.jeHradba(s)) { zapisPrunik(W, u, s, zdroj || 'zboreni'); u.zboreno.push(s.id); }
    // kdo na zdi stál, padá dolů
    for (const p of W.S.lide.slice()) if (p.top === s.id) { p.top = 0; p.trasa = null; zranObrance(W, p, 14 + 18 * R.dalsi(W.S), null); }
    if (u) for (const e of u.nep.slice()) if (e.top === s.id || (e.leze && e.leze.id === s.id)) { e.top = 0; e.leze = null; zranNepritele(W, e, 14 + 18 * R.dalsi(W.S)); }
  }
  const JAK = { zebriky: 'přes žebříky', beranidlo: 'beranidlem', katapult: 'katapultem', podkop: 'podkopem', ohen: 'ohněm', sekery: 'sekerami', zevnitr: 'otevřením brány zevnitř', zboreni: 'zřícením' };

  function rozbor(W, u, vysledek) {
    const S = W.S, r = { den: S.den, typ: u.typ, jmeno: u.jmeno, vysledek, proc: u.proc || '', vykup: !!u.vyplacen, trvani: S.den - u.od, pocet: u.pocatek, padlo: u.padlo, ztraty: u.ztraty, ukradeno: Object.fromEntries(Object.entries(u.ukradeno).filter(q => q[1] >= 1).map(q => [q[0], Math.round(q[1])])), pruniky: u.pruniky.slice(0, 8), skody: 0, body: [], rady: [] };
    for (const s of S.stavby) { if (!u.skody[s.id] && !u.zboreno.includes(s.id)) continue; const c = B.cenaCelku(s).cena, podil = s.trosky ? 0.7 : Math.min(1, u.skody[s.id] / B.pevnost(s)) * DATA.UDRZBA.cenaOpravy; for (const i in c) r.skody += c[i] * DATA.SUROVINY[i].cena * podil; } r.skody = Math.round(r.skody);
    const pr = u.pruniky.find(p => p.druh !== 'kradez'); const kr = u.pruniky.find(p => p.druh === 'kradez');
    if (pr) {
      r.body.push(`Nepřítel se dostal dovnitř ${JAK[pr.druh] || ''}: ${pr.nazev.toLowerCase()}, ${DATA.STRANY1[pr.strana].toLowerCase()}.`);
      if (pr.stavPred < 0.72) { r.body.push(`Úsek byl před útokem ve stavu ${Math.round(pr.stavPred * 100)} %. V plném stavu by vydržel ${(1 / Math.max(0.1, pr.stavPred)).toLocaleString((G.I18N && G.I18N.locale) || 'cs-CZ', { maximumFractionDigits: 1 })}× déle.`); r.rady.push('Zvyšte prioritu oprav na hradbách, hlavně před zimou.'); }
      if (pr.pokryti <= 3) { r.body.push('Na patu tohoto úseku téměř nikdo nedostřelil, byl to mrtvý úhel.'); r.rady.push('Postavte vedle něj věž, která vystupuje před hradbu, nebo přidejte podsebití.'); }
      if (pr.obrancu === 0) { r.body.push('V tu chvíli na něm nestál žádný obránce.'); r.rady.push('Zkontrolujte, že na ochoz vedou schody, a najměte víc vojáků.'); }
      if (pr.druh === 'zebriky' && pr.vyska <= 2) { r.body.push(`Hradba je vysoká jen ${pr.vyska * 2} m, žebřík na ni stačil za pár vteřin.`); r.rady.push('Zvyšte hradbu nebo před ni vykopejte příkop.'); }
      if (pr.druh === 'beranidlo') r.rady.push('Beranidlo zastaví příkop, balista na věži nebo výpad.'); if (pr.druh === 'katapult') r.rady.push('Katapult zničí balista na věži nebo výpad kopiníků.'); if (pr.druh === 'podkop') r.rady.push('Podkop přeruší výpad. Zeď na skále podkopat nejde.'); if (pr.druh === 'ohen' || (pr.mat === 'drevo' && pr.druh !== 'zebriky')) r.rady.push('Dřevěná hradba hoří a dá se prosekat. Kámen ne.');
    } else if (kr) { r.body.push(kr.uroven > 0 ? `Lupiči se dostali až do budovy ${kr.nazev}.` : `Kořist ležela mimo hradby (${kr.nazev}).`); r.rady.push('Zásoby držte za hradbou, nebo ve sklepě, který lupiči nenajdou.'); }
    else r.body.push('Hradby nikdo nepřekonal.');
    if (u.zboreno.length && !pr) r.body.push(`Zřítilo se úseků: ${u.zboreno.length}.`);
    const hl = S.statistika.hladem - (u.hladPred || 0); if (hl > 0) { const zizen = S.voda < 1; r.body.push(`${zizen ? 'Žízní' : 'Hlady'} za obléhání zemřelo lidí: ${hl}.`); r.rady.unshift(zizen ? 'Uvnitř hradeb postavte další studnu nebo cisternu, venkovní studny jsou za obléhání k ničemu.' : 'Před obléháním naplňte sýpku za hradbou, venku se jídlo ztratí.'); }
    if ((W.zas.sipy || 0) < 10) { r.body.push('Na konci už skoro nezbyly šípy.'); r.rady.push('Kovárna ať kuje šípy, nebo je kupte od kupců.'); }
    if (vysledek !== 'prohra') r.body.push(`Konec útoku: ${u.jmeno} ${u.proc || 'na ústupu'}.`);
    r.rady = [...new Set(r.rady)].slice(0, 3); return r;
  }

  function konec(W, u) {
    const S = W.S, r = rozbor(W, u, 'ubraneno'); for (const s of S.stavby) if (s.typ === 'brana') { s.vynucena = false; s.vyklep = 0; }
    S.rozbory.unshift(r); S.rozbory.length = Math.min(12, S.rozbory.length); S.utok = null; S.poplach = false; S.oblezeni = false; S.vypad = null; S.statistika.utoku++; if (u.typ !== 'lupici' && !u.zkouska) S.velkych = (S.velkych || 0) + 1; rozpustDomobranu(W); C.prepocti(W); W.verzeScena++;
    if (!u.zkouska) H.Svet.poUtoku(W, u, r); W.udalosti.push({ t: 'poUtoku', r }); zprava(W, 'dobre', `Po útoku: padlo ${r.padlo} z ${r.pocet} nepřátel, naše ztráty ${r.ztraty.vojaci + r.ztraty.lide}.`, { rozbor: true });
  }
  function prohra(W, u) {
    const S = W.S, r = rozbor(W, u, 'prohra'); r.body.unshift('Tvrz padla do rukou nepřítele.'); u.zapsanKonec = true; S.rozbory.unshift(r); S.konec = { den: S.den, duvod: `Hrad ${sl(u, 'dobylo', 'dobyli')}: ${u.jmeno}.`, rozbor: r }; W.udalosti.push({ t: 'prohra', r });
  }

  /* ---------- vyjednávání ---------- */
  function cenaMiru(W) {
    const S = W.S, u = S.utok; if (!u || u.faze === 'odchod') return null; const V = DATA.VOJSKA[u.typ], k = Math.max(0.35, u.nep.length / u.pocatek) * (u.nep.some(e => e.uvnitr) ? 1.8 : 1);
    // vyjednávat se dá jen z jisté síly: komu se dá všechno vzít zadarmo, s tím podruhé nikdo nemluví
    const voj = S.lide.filter(p => L.VOJAK(p) && !p.ranen).length, vy = S.vykupnych || 0;
    if (u.typ !== 'lupici' && ((W.D.nejUroven === 0 && vy >= 1) || (vy >= 1.5 && voj * 4 < u.nep.length))) return { odmita: true, popis: W.D.nejUroven === 0 ? 'Nevyjednávají. Hrad bez hradeb si vezmou i bez vašeho svolení.' : 'Nevyjednávají. S tak malou posádkou z vás dostanou všechno silou.' };
    // kdo platí, tomu cena roste: každé výkupné zdraží další a část pokladny vidí nepřítel rovnou
    const m = Math.round(Math.max(u.vykupne * Math.pow(1.55, S.vykupnych || 0), S.penize * 0.3) * k); if (u.typ === 'lupici') return { jidlo: Math.round(m * 0.8), penize: Math.round(m * 0.5), popis: 'Lupiči odejdou za jídlo a trochu peněz.' };
    if (u.typ === 'soused') return { penize: m, jidlo: Math.round(m * 0.25), popis: 'Soused chce odškodné. Vztah se o něco zlepší.' };
    if (u.typ === 'zoldneri') return { penize: Math.round(m * (V.zaplatitelni ? 0.85 : 1)), popis: 'Žoldnéři jdou za penězi, čí jsou, je jim jedno.' };
    return { penize: m, zelezo: 10, popis: 'Panovník chce poplatek a slib věrnosti.' };
  }
  function zaplatMir(W) {
    const S = W.S, c = cenaMiru(W); if (!c) return 'Není s kým jednat.'; if (c.odmita) return c.popis; if (S.penize < (c.penize || 0)) return 'Tolik peněz nemáte.'; for (const i of ['jidlo', 'zelezo']) if (c[i] && B.celkem(W, i) < c[i]) return `Chybí ${DATA.SUROVINY[i].nazev.toLowerCase()}.`;
    S.penize -= c.penize || 0; for (const i of ['jidlo', 'zelezo']) if (c[i]) B.odeber(W, i, c[i]); if (S.utok.soused) H.Svet.vztah(W, S.utok.soused, 12); S.utok.vyplacen = true; S.vykupnych = (S.vykupnych || 0) + 1; S.nalada = (S.nalada || 0) - 7; if (S.vykupnych > 1) zprava(W, 'zle', 'Po kraji se mluví o tom, že váš hrad platí. Další na sebe nenechají dlouho čekat.', {}); ustup(W, S.utok, sl(S.utok, 'vzalo výkupné a odtáhlo', 'vzali výkupné a odtáhli')); return null;
  }

  H.Boj = { zahaj, velikost, krok, letici, hodnot, pata, naplanuj, poZboreni, zranObrance, zranNepritele, zahajVypad, cenaMiru, zaplatMir, rozestav, brany, popisCile, ustup, jadro, kvoty, odkud, JAK, obranci, dolu };
})(typeof window !== 'undefined' ? window : globalThis);
