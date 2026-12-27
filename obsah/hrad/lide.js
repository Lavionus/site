/* Kamenný pán – lidé: role, úkoly, chůze, práce a doprava. Každý má jméno, řemeslo, dovednost, zdraví a spokojenost.
   Úkol p.ukol = {t, f, …}: 'dones' (z → id), 'stav', 'strom', 'misto', 'pole', 'lov', 'spat', 'ukryt', 'hasit', 'volno'. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, C = H.Cesty, B = H.Stavby, R = H.N, Tr = H.Teren;
  const VOJAK = p => p.vojak && p.vojak !== 'domobrana';

  const celeJmeno = (j, p) => j + ' ' + (/[ae]$/.test(j) ? p.replace(/ý$/, 'á') : p);   // Markéta Rychlá
  function novy(W, x, z, uprav) {
    const S = W.S, L = DATA.LIDE;
    const p = { id: S.dalsiId++, jmeno: celeJmeno(R.vyber(S, L.jmena), R.vyber(S, L.privlastky)), x, z, role: 'nosic', prac: 0, domov: 0, zdravi: 100, spok: 60, hlad: 0,
      dov: {}, ukol: null, cesta: null, ci: 0, nese: null, top: 0, y: 0, vojak: null, cekej: R.dalsi(S) * 0.5, odkdy: S.den, barva: Math.floor(R.dalsi(S) * 1000) };
    const remesla = Object.keys(DATA.ROLE); p.dov[R.vyber(S, remesla)] = 1 + R.dalsi(S) * 1.6; p.dov[R.vyber(S, remesla)] = 0.5 + R.dalsi(S);
    Object.assign(p, uprav || {}); S.lide.push(p); return p;
  }
  const dov = (p, r) => p.dov[r] || 0;
  function uc(p, r, dt, k) { p.dov[r] = Math.min(5, dov(p, r) + DATA.PRACE.zkusenost * dt * (k || 1) * (1 - dov(p, r) / 6)); }

  /* ---------- rozdělení práce ---------- */
  function mist(W, role) {
    const kde = DATA.ROLE[role].kde; if (!kde) return 999; let n = 0;
    for (const s of W.S.stavby) if (s.typ === kde && C.stoji(s)) n += (DATA.BUDOVY[kde].mist || {})[role] || 0;
    return role === 'rolnik' ? Math.ceil(n / 1.6) : n;
  }
  const civil = p => !VOJAK(p);
  function rozdel(W) {
    const S = W.S, ci = S.lide.filter(civil), poc = {};
    for (const p of ci) { if (!DATA.ROLE[p.role]) p.role = 'nosic'; poc[p.role] = (poc[p.role] || 0) + 1; }
    for (const r in DATA.ROLE) if (r !== 'nosic') {
      const chci = Math.min(S.plan[r] || 0, mist(W, r));
      if ((poc[r] || 0) > chci) { const q = ci.filter(p => p.role === r).sort((a, b) => dov(a, r) - dov(b, r)); for (let i = 0; i < poc[r] - chci; i++) { zmenRoli(W, q[i], 'nosic'); poc.nosic = (poc.nosic || 0) + 1; } poc[r] = chci; }
    }
    for (const r in DATA.ROLE) if (r !== 'nosic') {
      const chci = Math.min(S.plan[r] || 0, mist(W, r));
      while ((poc[r] || 0) < chci) {
        const q = ci.filter(p => p.role === 'nosic'); if (!q.length) return;
        q.sort((a, b) => dov(b, r) - dov(a, r) || a.id - b.id); zmenRoli(W, q[0], r); poc[r] = (poc[r] || 0) + 1;
      }
    }
    // pracoviště: volná místa podle vzdálenosti
    const obs = new Map(); for (const p of ci) if (p.prac) { const s = W.D.podleId.get(p.prac); if (!s || !C.stoji(s) || s.typ !== DATA.ROLE[p.role].kde) p.prac = 0; else obs.set(p.prac, (obs.get(p.prac) || 0) + 1); }
    for (const p of ci) {
      const kde = DATA.ROLE[p.role].kde; if (!kde || p.role === 'rolnik' || p.prac) continue;
      let nej = null, nd = 1e9;
      for (const s of S.stavby) if (s.typ === kde && C.stoji(s) && (obs.get(s.id) || 0) < DATA.BUDOVY[kde].mist[p.role]) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < nd) { nd = d; nej = s; } }
      if (nej) { p.prac = nej.id; obs.set(nej.id, (obs.get(nej.id) || 0) + 1); }
    }
  }
  function zmenRoli(W, p, r) { if (p.role === r) return; if (p.ukol && !['dones', 'spat', 'ukryt'].includes(p.ukol.t)) zrusUkol(W, p); p.role = r; p.prac = 0; }

  function ubytuj(W) {
    const S = W.S, domy = S.stavby.filter(s => C.stoji(s) && DATA.BUDOVY[s.typ] && DATA.BUDOVY[s.typ].luzka).map(s => ({ s, v: DATA.BUDOVY[s.typ].luzka }));
    const najdi = id => domy.find(d => d.s.id === id);
    for (const p of S.lide) { const d = najdi(p.domov); if (d && d.v > 0 && !(VOJAK(p) && d.s.typ === 'domek')) d.v--; else p.domov = 0; }
    for (const p of S.lide) if (!p.domov) {
      const q = domy.filter(d => d.v > 0 && !(d.s.typ === 'kasarna' && !VOJAK(p))); if (!q.length) continue;
      const pr = p.prac && W.D.podleId.get(p.prac), x = pr ? pr.x : p.x, z = pr ? pr.z : p.z;
      q.sort((a, b) => (VOJAK(p) ? (b.s.typ === 'kasarna') - (a.s.typ === 'kasarna') : 0) || Math.hypot(a.s.x - x, a.s.z - z) - Math.hypot(b.s.x - x, b.s.z - z));
      p.domov = q[0].s.id; q[0].v--;
    }
    S.volnaLuzka = domy.reduce((n, d) => n + d.v, 0) ;
    S.bezStrechy = S.lide.filter(p => !p.domov).length;
  }

  /* ---------- chůze ---------- */
  function jdiK(W, p, cile) {                             // 0 = čekej na výpočet, 1 = jde, -1 = nedá se dojít
    if (W.rozpocet <= 0) return 0; W.rozpocet--;
    const b = C.najdi(W, p.x, p.z, cile); if (!b) return -1;
    p.cesta = b; p.ci = 0; return 1;
  }
  function chuze(W, p, dt) {                              // true = došel
    if (!p.cesta) return true; const D = W.D;
    let kr = dt * DATA.LIDE.rychlost * (p.nese ? 0.88 : 1) * (0.6 + 0.4 * p.zdravi / 100) * (W.S.poplach ? 1.35 : 1);
    const cen = D.cena[C.bunka(p.x, p.z)] || 1.5; kr *= cen < 1 ? 1.25 : 1 / (0.65 + 0.35 * cen);
    while (kr > 0) {
      if (p.ci >= p.cesta.length) { p.cesta = null; return true; }
      const tx = p.cesta[p.ci], tz = p.cesta[p.ci + 1], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (!D.cena[C.bunka(tx, tz)]) { p.cesta = null; p.zmatek = true; return false; }
      if (d <= kr) { p.x = tx; p.z = tz; kr -= d; p.ci += 2; } else { p.x += dx / d * kr; p.z += dz / d * kr; kr = 0; if (d > 1e-6) p.smer = Math.atan2(dx, dz); }
    }
    return false;
  }

  /* ---------- úkoly ---------- */
  function zrusUkol(W, p) {
    const u = p.ukol; p.ukol = null; p.cesta = null; p.uvnitr = false; p.dela = null; if (!u) return;
    if (u.t === 'dones') {
      const z = W.D.podleId.get(u.z), k = W.D.podleId.get(u.id);
      if (u.f === 0 && z) uvolni(z, u.co, u.kolik);
      if (u.druh === 'projekt' && k && k.projekt) { const n = k.projekt.naceste; n[u.co] = Math.max(0, (n[u.co] || 0) - u.kolik); }
      if (u.druh === 'vstup' && k && k.vstupCeka) k.vstupCeka[u.co] = Math.max(0, (k.vstupCeka[u.co] || 0) - u.kolik);
    }
  }
  function uvolni(s, co, k) { s.rez[co] = Math.max(0, (s.rez[co] || 0) - k); if (s.rez[co] < 1e-6) delete s.rez[co]; }

  function donaska(W, p, z, co, kam, druh, kolik) {
    z.rez[co] = (z.rez[co] || 0) + kolik;
    if (druh === 'projekt') kam.projekt.naceste[co] = (kam.projekt.naceste[co] || 0) + kolik;
    if (druh === 'vstup') { kam.vstupCeka = kam.vstupCeka || {}; kam.vstupCeka[co] = (kam.vstupCeka[co] || 0) + kolik; }
    p.ukol = { t: 'dones', f: 0, z: z.id, id: kam.id, co, kolik, druh };
  }
  const nosnost = (W, co) => Math.round(DATA.NOSNOST[co] * (W.maStaje ? 1.5 : 1));

  // co je kam potřeba donést (přepočítává se jednou za sekundu)
  function potreby(W) {
    const S = W.S, v = [], mam = {}, chybi = {}; let i = 0;
    for (const co in DATA.SUROVINY) mam[co] = 0;
    for (const s of S.stavby) for (const co in s.zasoby) mam[co] += Math.max(0, B.mam(s, co));
    const proj = S.stavby.filter(s => s.projekt).sort((a, b) => priorita(W, b) - priorita(W, a) || a.id - b.id);
    for (const s of proj) {
      const p = s.projekt, pr = priorita(W, s); i++;
      for (const co in p.potreba) {
        const t = p.potreba[co] - (p.dodano[co] || 0) - (p.naceste[co] || 0); if (t <= 0) continue;
        const rez = ['oprava', 'zataras', 'obnova'].includes(p.druh) || s.typ === 'drevorubna' ? 0 : (S.opravy.rezerva[co] || 0);
        const k = Math.min(t, mam[co] - rez);
        if (k <= 0) { chybi[co] = (chybi[co] || 0) + t; continue; }
        v.push({ co, kolik: k, s, druh: 'projekt', pr: pr * 10 + 30 - Math.min(20, i * 1.5), max: rez });
        mam[co] -= k; if (k < t) chybi[co] = (chybi[co] || 0) + t - k;
      }
    }
    for (const s of S.stavby) {
      if (!C.stoji(s)) continue; const Bu = DATA.BUDOVY[s.typ]; if (!Bu) continue;
      if (Bu.vstup && lidiNa(W, s.id)) for (const co in Bu.vstup) {
        const t = Bu.vstup[co] - (s.vstup[co] || 0) - ((s.vstupCeka || {})[co] || 0); if (t < Bu.vstup[co] * 0.4) continue;
        const rez = Math.min(S.opravy.rezerva[co] || 0, 12); const k = Math.min(t, mam[co] - rez); if (k > 0) { v.push({ co, kolik: k, s, druh: 'vstup', pr: 34 }); mam[co] -= k; }
      }
      // odvoz z pracovišť a z pole do skladů
      const odvoz = { drevorubna: 1, lom: 1, vapenka: 1, dul: 1, lovci: 1, rybari: 1, pole: 1 }[s.typ]; if (!odvoz) continue;
      for (const co in s.zasoby) { const k = B.mam(s, co), K = s.typ === 'pole' ? 60 : B.kapacita(s, co); if (k >= Math.min(8, DATA.NOSNOST[co])) v.push({ co, kolik: k, z: s, druh: 'sklad', pr: s.typ === 'pole' ? 42 : 12 + 30 * Math.min(1, k / K) }); }
    }
    W.potreby = v; S.chybi = chybi;
  }
  function priorita(W, s) { const p = s.projekt; if (p.druh === 'zataras') return 6; const boj = W.S.poplach && C.jeHradba(s); return s.prior + (p.druh === 'oprava' ? 0.6 : p.druh === 'obnova' ? 0.8 : 0) + (boj ? 2 : 0) + (p.udelano > 0 ? 0.3 : 0); }
  function lidiNa(W, id) { return W.naPraci.get(id) || 0; }

  const SKLADY = { sklad: 1, tvrz: 1, sypka: 1, sklep: 1, zbrojnice: 1, palac: 1 };
  function skladPro(W, co, x, z, krome) {
    let nej = null, nd = 1e9;
    for (const s of W.S.stavby) { if (s === krome || !SKLADY[s.typ] || B.volno(s, co) < 3) continue; const d = Math.hypot(s.x - x, s.z - z) - (s.typ === 'sypka' && co === 'jidlo' ? 25 : 0) - (W.D.uroven[s.b[0]] > 0 ? 6 : 0); if (d < nd) { nd = d; nej = s; } }
    return nej;
  }
  function zdroj(W, co, x, z, px, pz) {
    let nej = null, nd = 1e9;
    for (const s of W.S.stavby) { const m = s.zasoby[co] ? B.mam(s, co) : 0; if (m < 1) continue; const d = Math.hypot(s.x - x, s.z - z) + 0.6 * Math.hypot(s.x - px, s.z - pz) - (m >= nosnost(W, co) ? 4 : 0); if (d < nd) { nd = d; nej = s; } }
    return nej;
  }
  function vyberDonasku(W, p, jen) {
    let nej = null, ns = -1e9;
    for (const q of W.potreby) {
      if (q.kolik < 1 || (jen && q.s !== jen)) continue;
      if (q.s && q.druh === 'projekt' && !q.s.projekt) continue;
      const m = q.z || q.s, [mx, mz] = C.stred(m); const sc = q.pr - 0.45 * Math.hypot(mx - p.x, mz - p.z);
      if (sc > ns) { ns = sc; nej = q; }
    }
    if (!nej) return false;
    let z = nej.z, kam = nej.s; const [cx, cz] = C.stred(kam || z);
    if (!z) { z = zdroj(W, nej.co, cx, cz, p.x, p.z); if (!z) { nej.kolik = 0; return false; } }
    if (!kam) { kam = skladPro(W, nej.co, z.x, z.z, z); if (!kam) { nej.kolik = 0; return false; } }
    const k = Math.floor(Math.min(nosnost(W, nej.co), nej.kolik, B.mam(z, nej.co))); if (k < 1) { nej.kolik = 0; return false; }
    if (p.blok && p.blok.id === (kam.id) && p.blok.do > W.S.cas) return false;
    nej.kolik -= k; donaska(W, p, z, nej.co, kam, nej.druh, k); return true;
  }

  function vyberStavbu(W, p) {
    const S = W.S; let nej = null, ns = -1e9, i = 0;
    for (const s of S.stavby) {
      const q = s.projekt; if (!q) continue; i++;
      if (B.stojiKvuliMrazu(W, s) || !B.maPracovat(q)) continue;
      const l = W.naStavbe.get(s.id) || 0, max = Math.min(DATA.STAVBA.nejvicLidi, Math.ceil(q.prace / DATA.STAVBA.naJednoho)); if (l >= max) continue;
      if (p.blok && p.blok.id === s.id && p.blok.do > S.cas) continue;
      const [x, z] = C.stred(s), sc = priorita(W, s) * 22 - Math.hypot(x - p.x, z - p.z) * 0.8 - Math.min(12, i * 0.4) + (l ? 3 : 0);
      if (sc > ns) { ns = sc; nej = s; }
    }
    if (!nej) return false;
    p.ukol = { t: 'stav', f: 0, id: nej.id }; W.naStavbe.set(nej.id, (W.naStavbe.get(nej.id) || 0) + 1); return true;
  }

  function rozhodni(W, p) {
    const S = W.S, D = W.D;
    if (p.nese) { const k = skladPro(W, p.nese.co, p.x, p.z); if (k) { p.ukol = { t: 'dones', f: 1, z: 0, id: k.id, co: p.nese.co, kolik: p.nese.k, druh: 'sklad' }; return; } p.nese = null; }
    if (S.poplach) { if (p.role === 'stavitel' && S.rozkazOprav && vyberStavbu(W, p)) return; p.ukol = { t: 'ukryt', f: 0 }; return; }
    // oheň blízko: pomůžou nejbližší
    for (const s of S.stavby) if (s.hori) { const [x, z] = C.stred(s); if (Math.hypot(x - p.x, z - p.z) < 38 && (W.hasi.get(s.id) || 0) < 7) { W.hasi.set(s.id, (W.hasi.get(s.id) || 0) + 1); p.ukol = { t: 'hasit', f: 0, id: s.id }; return; } }
    const u = S.dne + ((p.id * 37) % 11 - 5) * 0.006; if (u > DATA.NOC_OD || u < DATA.NOC_DO) { p.ukol = { t: 'spat', f: 0 }; return; }
    if (p.zdravi < 35) { p.ukol = { t: 'spat', f: 0, nemoc: true }; return; }
    const pr = D.podleId.get(p.prac);
    switch (p.role) {
      case 'stavitel': if (vyberStavbu(W, p)) return; break;
      case 'drevorubec': if (pr && drevo(W, p, pr)) return; break;
      case 'lamac': case 'hornik': if (pr) { const co = p.role === 'lamac' ? 'kamen' : 'zelezo'; if (B.volno(pr, co) >= 3) { p.ukol = { t: 'misto', f: 0, id: pr.id, cas: 0 }; return; } } break;
      case 'vapenik': case 'kovar': if (pr) {
        if (p.role === 'vapenik' && B.volno(pr, 'vapno') < 3) break;
        const co = p.role === 'vapenik' ? DATA.PRACE.vapno : DATA.PRACE[coKovat(W)];
        if (Object.keys(co.z).every(i => (pr.vstup[i] || 0) >= co.z[i])) { p.ukol = { t: 'misto', f: 0, id: pr.id, cas: 0 }; return; }
        if (vyberDonasku(W, p, pr)) return;
      } break;
      case 'kuchar': case 'lazebnik': if (pr) { p.ukol = { t: 'misto', f: 0, id: pr.id, cas: 0 }; return; } break;
      case 'rolnik': if (pole(W, p)) return; break;
      case 'lovec': case 'rybar': if (pr && B.volno(pr, 'jidlo') >= 3 && lov(W, p, pr)) return; break;
    }
    if (vyberDonasku(W, p)) return;
    // bez vlastní práce: pomoc na stavbě
    if (p.role !== 'stavitel' && vyberStavbu(W, p)) return;
    p.ukol = { t: 'volno', f: 0, cas: 2 + R.dalsi(S) * 3 };
  }
  function coKovat(W) {
    const S = W.S; if (S.kovani !== 'auto') return S.kovani; const st = S.lide.filter(p => p.vojak === 'strelec').length;
    const si = W.zas.sipy || 0, zb = W.zas.zbrane || 0; return si < 60 + st * 14 ? 'sipy' : zb < 6 ? 'zbrane' : si < 200 + st * 30 ? 'sipy' : 'zbrane';
  }

  function drevo(W, p, pr) {
    const S = W.S, T = W.T; if (B.volno(pr, 'drevo') < 3 && !skladPro(W, 'drevo', pr.x, pr.z)) return false;
    const zabrane = new Set(); for (const q of S.lide) if (q.ukol && q.ukol.t === 'strom') zabrane.add(q.ukol.i);
    let nej = -1, nd = 30;
    for (let i = 0; i < T.stromy.length; i++) { const t = T.stromy[i], d = Math.hypot(t.x - pr.x, t.z - pr.z); if (d < nd && !(i in S.pokaceno) && !zabrane.has(i) && W.D.oblast[t.c] === W.D.oblast[C.bunka(p.x, p.z)]) { nd = d; nej = i; } }
    if (nej < 0) return false; p.ukol = { t: 'strom', f: 0, i: nej, id: pr.id, cas: 0 }; return true;
  }
  function pole(W, p) {
    const S = W.S, P = DATA.PRACE.pole, ob = S.obdobi; let nej = null, nd = 1e9;
    const zab = {}; for (const q of S.lide) if (q !== p && q.ukol && q.ukol.t === 'pole') zab[q.ukol.id] = (zab[q.ukol.id] || 0) + 1;
    for (const s of S.stavby) {
      if (s.typ !== 'pole' || !s.hotovo || (zab[s.id] || 0) >= 2) continue;
      const prace = ob === 0 ? s.osev < 1 : ob === 1 ? s.osev > 0 && s.pece < 1 : ob === 2 ? s.osev > 0 && s.sklizeno < 1 : false; if (!prace) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z) + (zab[s.id] ? 25 : 0); if (d < nd) { nd = d; nej = s; }
    }
    if (!nej) return false; p.ukol = { t: 'pole', f: 0, id: nej.id, cas: 0 }; return true;
  }
  function lov(W, p, pr) {
    const S = W.S, T = W.T, voda = p.role === 'rybar';
    for (let i = 0; i < 24; i++) {
      const a = R.dalsi(S) * 6.283, d = voda ? 1.5 + R.dalsi(S) * 6 : 4 + R.dalsi(S) * 10, x = pr.x + Math.cos(a) * d, z = pr.z + Math.sin(a) * d, c = C.bunka(x, z);
      if (!W.D.cena[c]) continue;
      if (voda) { let ok = false; for (const [dx, dz] of C.OKOLI) if (T.povrch[c + dx + dz * N] === Tr.VODA) ok = true; if (!ok) continue; } else { const st = T.stromBunky[c]; if (st < 0 && i < 18) continue; }
      p.ukol = { t: 'lov', f: 0, c, id: pr.id, cas: 0 }; return true;
    }
    return false;
  }

  function vykon(W, p, role) {                            // rychlost práce
    const S = W.S, po = S.pocasi.druh, v = ['stavitel', 'drevorubec', 'lamac', 'rolnik'].includes(role) ? (po === 'dest' ? 0.85 : po === 'bourka' ? 0.65 : po === 'snih' || po === 'mraz' ? 0.75 : 1) : 1;
    return (0.72 + 0.12 * dov(p, role)) * v * (0.55 + 0.45 * p.zdravi / 100) * (0.8 + 0.3 * p.spok / 100);
  }

  function nejde(W, p, id) { zrusUkol(W, p); if (id) p.blok = { id, do: W.S.cas + 25 }; p.cekej = 1; }

  function krok(W, p, dt) {
    if (p.cekej > 0) { p.cekej -= dt; return; }
    if (!p.ukol) { rozhodni(W, p); if (!p.ukol) { p.cekej = 0.5; return; } }
    const S = W.S, D = W.D, u = p.ukol;
    if (S.poplach && !['ukryt', 'hasit'].includes(u.t) && !(u.t === 'stav' && S.rozkazOprav)) { zrusUkol(W, p); p.ukol = { t: 'ukryt', f: 0 }; return; }
    switch (u.t) {
      case 'dones': {
        const kam = D.podleId.get(u.id), z = D.podleId.get(u.z);
        if (u.f === 0) {
          if (!z || !kam || z.trosky || (u.druh === 'projekt' && !kam.projekt)) { zrusUkol(W, p); return; }
          if (!u.jde) { const r = jdiK(W, p, C.uStavby(W, z)); if (!r) return; if (r < 0) { nejde(W, p, kam.id); return; } u.jde = 1; return; }
          if (!chuze(W, p, dt)) { if (p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
          const k = Math.min(u.kolik, Math.floor(z.zasoby[u.co] || 0)); uvolni(z, u.co, u.kolik);
          if (k < 1) { u.f = 1; zrusUkol(W, p); return; }
          z.zasoby[u.co] -= k; if (z.zasoby[u.co] < 1e-6) delete z.zasoby[u.co];
          if (u.druh === 'projekt' && kam.projekt && k < u.kolik) kam.projekt.naceste[u.co] = Math.max(0, kam.projekt.naceste[u.co] - (u.kolik - k));
          if (u.druh === 'vstup' && k < u.kolik) kam.vstupCeka[u.co] = Math.max(0, kam.vstupCeka[u.co] - (u.kolik - k));
          p.nese = { co: u.co, k }; u.kolik = k; u.f = 1; u.jde = 0; p.cekej = 0.5; return;
        }
        if (!kam || (u.druh === 'projekt' && !kam.projekt) || kam.trosky && u.druh !== 'projekt') { zrusUkol(W, p); return; }
        if (!u.jde) { const r = jdiK(W, p, C.uStavby(W, kam)); if (!r) return; if (r < 0) { nejde(W, p, kam.id); return; } u.jde = 1; return; }
        if (!chuze(W, p, dt)) { if (p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
        const n = p.nese; p.nese = null; p.ukol = null; p.cekej = 0.4; if (!n) return;
        if (u.druh === 'projekt') { const q = kam.projekt; q.naceste[n.co] = Math.max(0, (q.naceste[n.co] || 0) - u.kolik); const zbyva = Math.max(0, (q.potreba[n.co] || 0) - (q.dodano[n.co] || 0)), d = Math.min(n.k, zbyva); q.dodano[n.co] = (q.dodano[n.co] || 0) + d; if (n.k > d) p.nese = { co: n.co, k: n.k - d }; }
        else if (u.druh === 'vstup') { kam.vstup[n.co] = (kam.vstup[n.co] || 0) + n.k; kam.vstupCeka[n.co] = Math.max(0, (kam.vstupCeka[n.co] || 0) - u.kolik); }
        else { const v = Math.min(n.k, Math.max(0, Math.floor(B.volno(kam, n.co)))); if (v > 0) kam.zasoby[n.co] = (kam.zasoby[n.co] || 0) + v; if (n.k > v) p.nese = { co: n.co, k: n.k - v }; }
        return;
      }
      case 'stav': {
        const s = D.podleId.get(u.id); if (!s || !s.projekt) { zrusUkol(W, p); return; }
        if (!u.jde) { const r = jdiK(W, p, C.uStavby(W, s)); if (!r) return; if (r < 0) { nejde(W, p, s.id); return; } u.jde = 1; return; }
        if (p.cesta) { if (!chuze(W, p, dt) && p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
        if (B.stojiKvuliMrazu(W, s) || !B.maPracovat(s.projekt)) {
          // došel materiál: stavitel si pro něj zajde sám
          zrusUkol(W, p); if (!vyberDonasku(W, p, s)) p.cekej = 0.3; return;
        }
        p.dela = 'stavi'; const [mx, mz] = C.stred(s); p.smer = Math.atan2(mx - p.x, mz - p.z);
        const drev = (s.projekt.cil && s.projekt.cil.mat || s.mat) === 'drevo';
        if (B.pracuj(W, s, dt * vykon(W, p, 'stavitel') * (drev && W.maDilnu ? 1.33 : 1), Math.min(4.5, dov(p, 'stavitel')))) zrusUkol(W, p);
        uc(p, 'stavitel', dt); return;
      }
      case 'strom': {
        if (u.f === 0) {
          const t = W.T.stromy[u.i];
          if (!u.jde) { const r = jdiK(W, p, [t.c]); if (!r) return; if (r < 0) { S.pokaceno[u.i] = S.den + 3; zrusUkol(W, p); return; } u.jde = 1; return; }
          if (p.cesta) { if (!chuze(W, p, dt) && p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
          if (u.i in S.pokaceno) { zrusUkol(W, p); return; }
          p.dela = 'seka'; u.cas += dt * vykon(W, p, 'drevorubec'); uc(p, 'drevorubec', dt); if (u.cas < DATA.PRACE.strom.cas) return;
          S.pokaceno[u.i] = S.den + DATA.PRACE.strom.doroste; W.udalosti.push({ t: 'strom', i: u.i });
          p.nese = { co: 'drevo', k: DATA.PRACE.strom.vynos }; p.dela = null; S.statistika.drevo += p.nese.k;
          const pr = D.podleId.get(u.id), kam = pr && C.stoji(pr) && B.volno(pr, 'drevo') >= 3 ? pr : skladPro(W, 'drevo', p.x, p.z);
          if (kam) p.ukol = { t: 'dones', f: 1, z: 0, id: kam.id, co: 'drevo', kolik: p.nese.k, druh: 'sklad' }; else { p.nese = null; p.ukol = null; }
        }
        return;
      }
      case 'misto': {
        const s = D.podleId.get(u.id); if (!s || !C.stoji(s)) { zrusUkol(W, p); return; }
        if (!u.jde) { const m = pracMisto(W, s, p); const r = jdiK(W, p, m); if (!r) return; if (r < 0) { nejde(W, p, 0); p.cekej = 4; return; } u.jde = 1; return; }
        if (p.cesta) { if (!chuze(W, p, dt) && p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
        p.smer = Math.atan2(s.x - p.x, s.z - p.z) + (p.role === 'lamac' || p.role === 'hornik' ? Math.PI : 0);
        if (p.role === 'kuchar' || p.role === 'lazebnik') { p.dela = 'pracuje'; u.cas += dt; uc(p, p.role, dt); if (u.cas > 8) { p.ukol = null; p.dela = null; } return; }
        const P = p.role === 'lamac' ? DATA.PRACE.kamen : p.role === 'hornik' ? DATA.PRACE.zelezo : p.role === 'vapenik' ? DATA.PRACE.vapno : DATA.PRACE[u.co || (u.co = coKovat(W))];
        const co = p.role === 'lamac' ? 'kamen' : p.role === 'hornik' ? 'zelezo' : p.role === 'vapenik' ? 'vapno' : u.co;
        if (P.z && !u.vzal) { for (const i in P.z) if ((s.vstup[i] || 0) < P.z[i]) { zrusUkol(W, p); return; } for (const i in P.z) s.vstup[i] -= P.z[i]; u.vzal = 1; }
        p.dela = p.role === 'vapenik' ? 'pracuje' : 'busi'; u.cas += dt * vykon(W, p, p.role); uc(p, p.role, dt); if (u.cas < P.cas) return;
        S.statistika[co] = (S.statistika[co] || 0) + P.vynos;
        if (co === 'zbrane' || co === 'sipy') B.uloz(W, co, P.vynos, s.x, s.z); else s.zasoby[co] = (s.zasoby[co] || 0) + Math.min(P.vynos, Math.max(0, B.volno(s, co)));
        p.ukol = null; p.dela = null; return;
      }
      case 'pole': {
        const s = D.podleId.get(u.id), P = DATA.PRACE.pole; if (!s) { zrusUkol(W, p); return; }
        if (!u.jde) { const r = jdiK(W, p, [R.vyber(S, s.b)]); if (!r) return; if (r < 0) { nejde(W, p, 0); return; } u.jde = 1; return; }
        if (p.cesta) { if (!chuze(W, p, dt) && p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
        p.dela = 'pole'; const v = dt * vykon(W, p, 'rolnik'); uc(p, 'rolnik', dt); u.cas += dt; let konec = false;
        if (S.obdobi === 0) { s.osev = Math.min(1, s.osev + v / P.seti); s.faze = 'oseto'; konec = s.osev >= 1; }
        else if (S.obdobi === 1) { s.pece = Math.min(1, s.pece + v / P.pece); s.faze = 'roste'; konec = s.pece >= 1; }
        else if (S.obdobi === 2) { const d = Math.min(1 - s.sklizeno, v / P.sklizen); s.sklizeno += d; const q = d * P.vynos * s.osev * (0.45 + 0.55 * s.pece) * S.uroda; s.zasoby.jidlo = (s.zasoby.jidlo || 0) + q; S.statistika.jidlo += q; konec = s.sklizeno >= 1; if (konec) s.faze = 'uhor'; }
        else konec = true;
        if (konec) { p.ukol = null; p.dela = null; } else if (u.cas > 7) { u.cas = 0; u.jde = 0; p.dela = null; }
        return;
      }
      case 'lov': {
        if (!u.jde) { const r = jdiK(W, p, [u.c]); if (!r) return; if (r < 0) { nejde(W, p, 0); return; } u.jde = 1; return; }
        if (p.cesta) { if (!chuze(W, p, dt) && p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
        const ryby = p.role === 'rybar', P = ryby ? DATA.PRACE.ryby : DATA.PRACE.lov; p.dela = ryby ? 'ryby' : 'lovi'; u.cas += dt * vykon(W, p, p.role); uc(p, p.role, dt);
        if (u.cas < P.cas) return;
        const k = Math.max(1, Math.round(P.vynos * (S.obdobi === 3 ? 0.55 : 1) * (ryby ? 1 : 0.35 + 0.65 * S.zver) + R.dalsi(S) - 0.5)); if (!ryby) S.zver = Math.max(0, S.zver - 0.0065);
        S.statistika.jidlo += k; p.nese = { co: 'jidlo', k }; p.dela = null; const pr = D.podleId.get(u.id);
        if (pr && C.stoji(pr)) p.ukol = { t: 'dones', f: 1, z: 0, id: pr.id, co: 'jidlo', kolik: k, druh: 'sklad' }; else p.ukol = null; return;
      }
      case 'hasit': {
        const s = D.podleId.get(u.id); if (!s || !s.hori) { zrusUkol(W, p); return; }
        if (!u.jde) { const r = jdiK(W, p, C.uStavby(W, s)); if (!r) return; if (r < 0) { nejde(W, p, 0); return; } u.jde = 1; return; }
        if (p.cesta) { if (!chuze(W, p, dt) && p.zmatek) { p.zmatek = false; u.jde = 0; } return; }
        p.dela = 'hasi'; const voda = !S.utok || S.voda > 0; if (S.utok && S.voda > 0) S.voda = Math.max(0, S.voda - 0.15 * dt);
        s.hori = Math.max(0, s.hori - dt * (voda ? 0.012 : 0.003)); if (s.hori <= 0.01) { s.hori = 0; zrusUkol(W, p); } return;
      }
      case 'spat': {
        const s = D.podleId.get(p.domov);
        if (!u.jde) { const cil = s && C.stoji(s) ? C.uStavby(W, s) : C.uStavby(W, S.stavby[0]); const r = jdiK(W, p, cil); if (!r) return; u.jde = 1; return; }
        if (p.cesta) { chuze(W, p, dt); return; }
        p.uvnitr = !!s; p.dela = 'spi'; p.zdravi = Math.min(100, p.zdravi + dt * 0.12);
        const t = S.dne; if (u.nemoc ? p.zdravi > 60 : (t > DATA.NOC_DO + ((p.id * 13) % 9) * 0.004 && t < DATA.NOC_OD - 0.05)) zrusUkol(W, p); return;
      }
      case 'ukryt': {
        if (!S.poplach) { zrusUkol(W, p); return; }
        if (!u.jde) {
          const st = D.stred, max = D.nejUroven; let c = -1; const ob = D.oblast[C.bunka(p.x, p.z)];
          c = C.nejblizsiVolna(W, st.x + ((p.id * 7) % 7 - 3), st.z + ((p.id * 5) % 7 - 3), null, k => D.oblast[k] === ob && D.uroven[k] >= max); if (c < 0) c = C.nejblizsiVolna(W, p.x, p.z);
          const r = jdiK(W, p, [c]); if (!r) return; u.jde = 1; return;
        }
        if (p.cesta) { chuze(W, p, dt); return; }
        for (const s of S.stavby) if (s.hori && (W.hasi.get(s.id) || 0) < 7) { const [x, z] = C.stred(s); if (Math.hypot(x - p.x, z - p.z) < 24) { W.hasi.set(s.id, (W.hasi.get(s.id) || 0) + 1); p.uvnitr = false; p.ukol = { t: 'hasit', f: 0, id: s.id }; return; } }
        // v tvrzi se schová každý, kdo k ní doběhne
        const tv = S.stavby.find(s => s.typ === 'tvrz'); p.dela = 'krci'; p.uvnitr = !!(tv && C.stoji(tv) && !tv.hori && Math.hypot(p.x - tv.x, p.z - tv.z) < 7.5); return;
      }
      case 'volno': {
        u.cas -= dt; if (u.cas <= 0) { p.ukol = null; return; }
        if (!u.jde) { u.jde = 1; const st = D.stred, c = C.nejblizsiVolna(W, st.x + (R.dalsi(S) - 0.5) * 14, st.z + (R.dalsi(S) - 0.5) * 14); if (c >= 0 && Math.hypot(p.x - st.x, p.z - st.z) > 9) jdiK(W, p, [c]); return; }
        if (p.cesta) chuze(W, p, dt); return;
      }
    }
  }
  // kde u pracoviště stát: lamač a horník u skály, ostatní u budovy
  function pracMisto(W, s, p) {
    const u = C.uStavby(W, s); if (p.role !== 'lamac' && p.role !== 'hornik') return u;
    const T = W.T, co = p.role === 'lamac' ? Tr.SKALA : Tr.RUDA, v = [];
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = Math.floor(s.x) + i, z = Math.floor(s.z) + j; if (x < 1 || z < 1 || x > N - 2 || z > N - 2) continue; const c = z * N + x; if (T.povrch[c] === co && W.D.cena[c] && W.D.oblast[c] === W.D.oblast[C.bunka(p.x, p.z)]) v.push(c); }
    return v.length ? [v[(p.id * 7) % v.length]] : u;
  }

  function prepoctiPocty(W) {                             // pomocné počty pro rozhodování (jednou za krok)
    const S = W.S; W.naPraci = new Map(); W.naStavbe = new Map(); W.hasi = new Map();
    for (const p of S.lide) { if (p.prac) W.naPraci.set(p.prac, (W.naPraci.get(p.prac) || 0) + 1); const u = p.ukol; if (u && u.t === 'stav') W.naStavbe.set(u.id, (W.naStavbe.get(u.id) || 0) + 1); if (u && u.t === 'hasit') W.hasi.set(u.id, (W.hasi.get(u.id) || 0) + 1); }
  }

  function zemri(W, p, duvod) {
    const S = W.S; zrusUkol(W, p); const i = S.lide.indexOf(p); if (i < 0) return; S.lide.splice(i, 1);
    S.statistika.mrtvi++; S.zal = Math.min(30, S.zal + (VOJAK(p) ? 1 : 1.6)); W.udalosti.push({ t: 'smrt', x: p.x, z: p.z, y: p.y, top: p.top });
    if (duvod) H.Zpravy.pridej(W, 'zle', `${p.jmeno} ${duvod}.`, { x: p.x, z: p.z, klic: 'smrt' + duvod });
  }
  function odejdi(W, p, duvod) { zrusUkol(W, p); W.S.lide.splice(W.S.lide.indexOf(p), 1); W.S.statistika.odeslo++; if (duvod) H.Zpravy.pridej(W, 'zle', `${p.jmeno} odchází: ${duvod}.`, { klic: 'odchod' }); }

  H.Lide = { novy, dov, uc, mist, rozdel, ubytuj, jdiK, chuze, krok, zrusUkol, potreby, prepoctiPocty, zemri, odejdi, civil, VOJAK, coKovat, skladPro, vykon, priorita };
})(typeof window !== 'undefined' ? window : globalThis);
