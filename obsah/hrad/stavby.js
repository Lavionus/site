/* Kamenný pán – pravidla stavění: umístění, ceny, projekty (stavba, přestavba, doplněk, oprava, bourání),
   sklady, opotřebení, poškození a oheň. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, C = H.Cesty, Tr = H.Teren;

  const zao = x => Math.max(0, Math.round(x));
  const soucin = (o, k) => { const v = {}; for (const i in o) { const q = zao(o[i] * k); if (q > 0) v[i] = q; } return v; };
  const secti = (a, b) => { const v = { ...a }; for (const i in b) v[i] = (v[i] || 0) + b[i]; return v; };

  /* ---------- pevnost ---------- */
  function pevnost(s) {
    let p;
    if (s.typ === 'zed' || s.typ === 'brana') {
      p = DATA.ZED.pevnost * Math.pow(s.vyska, DATA.ZED.expV) * Math.pow(s.tl, DATA.ZED.expT) * DATA.MATERIALY[s.mat].pevnost;
      if (s.typ === 'brana') p = DATA.BRANA[s.mat].pevnost * (s.doplnky.mriz ? 1.6 : 1);
    } else if (s.typ === 'vez') p = DATA.VEZE[s.druh].pevnost;
    else p = (DATA.BUDOVY[s.typ].pevnost || 1) * (s.typ === 'tvrz' && s.mat !== 'drevo' ? 2.6 : 1);
    return p * (0.75 + 0.25 * (s.kvalita || 1));
  }
  function nazev(s) {
    if (s.typ === 'zed') return { drevo: 'Palisáda', lomovy: 'Kamenná zeď', kvadry: 'Kvádrová zeď' }[s.mat];
    if (s.typ === 'brana') return s.mat === 'drevo' ? 'Dřevěná brána' : 'Kamenná brána';
    if (s.typ === 'vez') return DATA.VEZE[s.druh].nazev;
    if (s.typ === 'vykop') return s.druh === 'prikop' ? 'Výkop příkopu' : 'Stavba cesty';
    if (s.typ === 'tvrz' && s.mat !== 'drevo') return 'Kamenná tvrz';
    return DATA.BUDOVY[s.typ].nazev;
  }
  const hori = s => s.mat === 'drevo' && !(DATA.BUDOVY[s.typ] || {}).nehori && s.typ !== 'pole';
  const maMaltu = s => s.mat === 'lomovy' || s.mat === 'kvadry';

  /* ---------- ceny ---------- */
  const objem = o => o.delka * o.vyska * o.tl;
  function cenaZdi(o) {
    const m = DATA.MATERIALY[o.mat], v = objem(o);
    return { cena: soucin(m.cena, v), prace: m.prace * v };
  }
  function cenaDoplnku(s, d) {
    const q = DATA.DOPLNKY[d], drevo = s.mat === 'drevo';
    return { cena: { ...(drevo && q.cenaDrevo ? q.cenaDrevo : q.cena) }, prace: q.prace * (drevo ? 0.6 : 1) };
  }
  // cena, ze které se počítají opravy
  function cenaCelku(s) {
    if (s.typ === 'zed') return cenaZdi({ delka: C.delka(s), vyska: s.vyska, tl: s.tl, mat: s.mat });
    if (s.typ === 'brana') { const b = DATA.BRANA[s.mat]; return { cena: b.cena, prace: b.prace }; }
    if (s.typ === 'vez') { const b = DATA.VEZE[s.druh]; return { cena: b.cena, prace: b.prace }; }
    if (s.typ === 'tvrz' && s.mat !== 'drevo') return { cena: { kamen: 150, vapno: 38, drevo: 40 }, prace: 1100 };
    const b = DATA.BUDOVY[s.typ]; return { cena: b.cena, prace: b.prace };
  }

  /* ---------- kontrola umístění ---------- */
  function odemceno(W, mistr) { return !mistr || W.S.mistri[mistr]; }

  function prichyt(W, x, z) {                            // přichycení konce zdi k věži nebo konci jiné zdi
    let nej = null, nd = 1.6;
    for (const s of W.S.stavby) {
      if (s.typ === 'vez') { const d = Math.hypot(s.x - x, s.z - z) - s.r + 0.4; if (d < nd) { nd = d; nej = [s.x, s.z]; } }
      else if (C.jeLinie(s)) for (const e of [s.a, s.c]) { const d = Math.hypot(e[0] - x, e[1] - z); if (d < nd) { nd = d; nej = [e[0], e[1]]; } }
    }
    return nej || [Math.floor(x) + 0.5, Math.floor(z) + 0.5];
  }

  function planZdi(W, od, kam, o) {
    const { T, D, S } = W, a = prichyt(W, od[0], od[1]), c = prichyt(W, kam[0], kam[1]);
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), v = { dily: [], cena: {}, prace: 0, stromy: 0, chyba: null, varovani: [] };
    if (L < 1.2) { v.chyba = 'Úsek je příliš krátký.'; return v; }
    if (L > 60) { v.chyba = 'Najednou jde naplánovat nejvýš 60 polí (120 m).'; return v; }
    if (!odemceno(W, DATA.MATERIALY[o.mat].mistr)) { v.chyba = 'Kvádry umí jen mistr kameník.'; return v; }
    const n = Math.max(1, Math.ceil(L / DATA.ZED.dilek - 0.15));
    let sklon = 0;
    for (let i = 0; i < n; i++) {
      const p = [a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n], q = [a[0] + (c[0] - a[0]) * (i + 1) / n, a[1] + (c[1] - a[1]) * (i + 1) / n];
      const b = C.rastr(p[0], p[1], q[0], q[1]); let ch = null, str = 0, prekryv = 0;
      for (const k of b) {
        const x = k % N, z = (k / N) | 0;
        if (x < 6 || z < 6 || x > N - 7 || z > N - 7) ch = 'Příliš blízko kraje mapy.';
        else if (T.povrch[k] === Tr.VODA || T.povrch[k] === Tr.MOST) ch = 'Přes řeku se stavět nedá.';
        else if (T.sklon[k] > 1.75) ch = 'Svah je tu moc prudký.';
        else if (D.prikop[k]) ch = 'V cestě je příkop.';
        else if (D.bud[k]) ch = 'V cestě stojí ' + nazev(D.podleId.get(D.bud[k])).toLowerCase() + '.';
        const st = T.stromBunky[k]; if (st >= 0 && !(st in S.pokaceno)) str++;
        sklon = Math.max(sklon, T.sklon[k]);
        const kr = Math.min(Math.hypot(x + 0.5 - a[0], z + 0.5 - a[1]), Math.hypot(x + 0.5 - c[0], z + 0.5 - c[1]));
        if (kr > 1.3) for (const s of S.stavby) if (C.jeHradba(s) && s.b.includes(k)) prekryv++;
      }
      if (prekryv > 1) ch = ch || 'Tudy už hradba vede.';
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]), q2 = cenaZdi({ delka: d, vyska: o.vyska, tl: o.tl, mat: o.mat });
      v.dily.push({ a: p, c: q, b, chyba: ch, stromy: str }); v.stromy += str;
      v.cena = secti(v.cena, q2.cena); v.prace += q2.prace + str * DATA.STAVBA.stromPlus;
      if (ch) v.chyba = v.chyba || ch;
    }
    if (sklon > 0.9) v.varovani.push('Prudký svah: ochoz bude ve schodech, stavba trvá déle.');
    v.sklon = sklon; v.delka = L; v.od = a; v.kam = c;
    if (sklon > 0.6) v.prace *= 1 + DATA.STAVBA.terenPlus * Math.min(1, sklon - 0.6);
    // navazuje ochoz?
    const nav = e => S.stavby.some(s => (s.typ === 'vez' && Math.hypot(s.x - e[0], s.z - e[1]) < s.r + 0.8) || (C.jeLinie(s) && [s.a, s.c].some(f => Math.hypot(f[0] - e[0], f[1] - e[1]) < 0.8)));
    v.navazuje = nav(a) || nav(c);
    if (!v.navazuje && S.stavby.some(C.jeHradba)) v.varovani.push('Ochoz nenavazuje na žádnou hradbu.');
    if (uzavre(W, v)) v.varovani.push('Tímhle se okruh uzavře a nemá bránu. Lidé zůstanou zavření.');
    return v;
  }
  // uzavře nový úsek okruh bez brány? (zkouška zaplavením od středu hradu)
  function uzavre(W, v) {
    const { D, S } = W; if (S.stavby.some(s => s.typ === 'brana')) return false;
    const plna = new Set(); for (const d of v.dily) for (const c of d.b) plna.add(c);
    for (const s of S.stavby) if (C.jeHradba(s) && !s.trosky) for (const c of s.b) plna.add(c);
    const st = C.bunka(D.stred.x, D.stred.z), fr = [st], byl = new Set(fr);
    for (let i = 0; i < fr.length; i++) {
      const c = fr[i], x = c % N, z = (c / N) | 0; if (x < 4 || z < 4 || x > N - 5 || z > N - 5) return false;
      for (const d of [1, -1, N, -N]) { const e = c + d; if (!byl.has(e) && !plna.has(e) && D.zaklad[e]) { byl.add(e); fr.push(e); } }
    }
    return fr.length > 1;
  }

  function planVeze(W, x, z, druh) {
    const { T, D, S } = W, V = DATA.VEZE[druh], v = { chyba: null, varovani: [], cena: { ...V.cena }, prace: V.prace, stromy: 0 };
    // přichytit na konec zdi nebo na střed dílu
    let nej = null, nd = 1.9;
    for (const s of S.stavby) if (C.jeLinie(s)) for (const e of [s.a, s.c]) { const d = Math.hypot(e[0] - x, e[1] - z); if (d < nd) { nd = d; nej = e; } }
    v.x = nej ? nej[0] : Math.floor(x) + 0.5; v.z = nej ? nej[1] : Math.floor(z) + 0.5; v.r = V.r; v.b = [];
    if (!odemceno(W, V.mistr)) v.chyba = 'Okrouhlou věž umí jen mistr kameník.';
    let min = 99, max = -99;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const px = Math.floor(v.x) + i, pz = Math.floor(v.z) + j; if (Math.hypot(px + 0.5 - v.x, pz + 0.5 - v.z) > V.r) continue;
      const k = pz * N + px; v.b.push(k);
      if (px < 6 || pz < 6 || px > N - 7 || pz > N - 7) { v.chyba = 'Příliš blízko kraje mapy.'; continue; }
      if (T.povrch[k] === Tr.VODA || T.povrch[k] === Tr.MOST) v.chyba = 'Ve vodě věž stát nemůže.';
      if (D.bud[k]) v.chyba = 'V cestě stojí ' + nazev(D.podleId.get(D.bud[k])).toLowerCase() + '.';
      if (D.prikop[k]) v.chyba = 'V cestě je příkop.';
      const st = T.stromBunky[k]; if (st >= 0 && !(st in S.pokaceno)) v.stromy++;
      min = Math.min(min, T.vyska[k]); max = Math.max(max, T.vyska[k]);
    }
    for (const s of S.stavby) {
      if (s.typ === 'vez' && !s.trosky && Math.hypot(s.x - v.x, s.z - v.z) < s.r + V.r) v.chyba = 'Příliš blízko jiné věže.';
      if (s.typ === 'brana') { const m = C.stred(s); if (Math.hypot(m[0] - v.x, m[1] - v.z) < V.r + 0.9) v.chyba = 'Věž by zastavěla bránu.'; }
    }
    if (max - min > 3) v.chyba = v.chyba || 'Svah je tu moc prudký.';
    if (!nej && S.stavby.some(C.jeHradba)) v.varovani.push('Věž nestojí na hradbě, bude osamocená.');
    v.prace += v.stromy * DATA.STAVBA.stromPlus;
    return v;
  }

  function planBrany(W, s) {
    const v = { chyba: null, varovani: [], cena: {}, prace: 0 };
    if (!s || s.typ !== 'zed') { v.chyba = 'Bránu postavíte na dílu hradby. Najeďte na něj.'; return v; }
    if (s.trosky) { v.chyba = 'Díl je zničený, nejdřív ho obnovte.'; return v; }
    if (s.projekt && s.projekt.druh !== 'stavba') { v.chyba = 'Na dílu se právě pracuje.'; return v; }
    const L = C.delka(s); if (L < 2.4) { v.chyba = 'Díl je na bránu krátký, potřebuje aspoň 5 m.'; return v; }
    const b = DATA.BRANA[s.mat]; v.cena = { ...b.cena }; v.prace = b.prace;
    const D = W.D, nx = -(s.c[1] - s.a[1]) / L, nz = (s.c[0] - s.a[0]) / L, m = C.stred(s);
    for (const k of [1, -1]) { const c = C.bunka(m[0] + nx * 1.6 * k, m[1] + nz * 1.6 * k); if (!D.zaklad[c]) v.chyba = 'Před bránou je sráz nebo voda.'; else if (D.bud[c]) v.chyba = 'Průjezd by zastavěla budova.'; }
    return v;
  }

  function otocena(typ, rot) { const b = DATA.BUDOVY[typ]; return rot % 2 ? [b.h, b.w] : [b.w, b.h]; }
  function planBudovy(W, typ, x, z, rot) {
    const { T, D, S } = W, B = DATA.BUDOVY[typ], [w, h] = otocena(typ, rot || 0), v = { chyba: null, varovani: [], cena: { ...B.cena }, prace: B.prace, stromy: 0, b: [] };
    const x0 = Math.floor(x - w / 2 + 0.5), z0 = Math.floor(z - h / 2 + 0.5);
    v.x = x0 + w / 2; v.z = z0 + h / 2; v.w = w; v.h = h; v.x0 = x0; v.z0 = z0;
    let min = 99, max = -99, volnych = 0;
    if (x0 < 5 || z0 < 5 || x0 + w > N - 5 || z0 + h > N - 5) { v.chyba = 'Příliš blízko kraje mapy.'; return v; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (z0 + j) * N + x0 + i; v.b.push(k);
      const p = T.povrch[k];
      if (p === Tr.VODA || p === Tr.MOST) v.chyba = 'Ve vodě stavět nejde.';
      if (D.zed[k] || S.stavby.some(s => C.jeHradba(s) && s.b.includes(k))) v.chyba = 'V cestě je hradba.';
      else if (D.bud[k]) v.chyba = 'Místo je zastavěné.';
      else if (D.prikop[k]) v.chyba = 'V cestě je příkop.';
      if (B.plocha && (p === Tr.SKALA || p === Tr.RUDA)) v.chyba = 'Na skále nic neporoste.';
      if (B.plocha && p === Tr.CESTA) v.chyba = 'Tudy vede cesta.';
      const st = T.stromBunky[k]; if (st >= 0 && !(st in S.pokaceno)) v.stromy++;
      min = Math.min(min, T.vyska[k]); max = Math.max(max, T.vyska[k]);
    }
    if (max - min > (B.plocha ? 2.4 : 1.7)) v.chyba = v.chyba || 'Svah je tu moc prudký.';
    else if (max - min > 1) { v.varovani.push('Svah: víc práce na základech.'); v.prace *= 1 + DATA.STAVBA.terenPlus; }
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if ((i < 0 || j < 0 || i === w || j === h) && D.cena[(z0 + j) * N + x0 + i]) volnych++;
    if (volnych < 3) v.chyba = v.chyba || 'Ke stavbě by se nedalo dojít.';
    if (B.jediny && S.stavby.some(s => s.typ === typ && !s.trosky)) v.chyba = 'Tuhle budovu už máte, stačí jedna.';
    if (typ === 'studna') { const vy = Math.max(0, T.vyska[C.bunka(v.x, v.z)]); v.prace *= 1 + vy * 0.3; if (vy > 3) v.varovani.push('Vysoko nad řekou: studna bude hluboká a kopání dlouhé.'); }
    if (B.potrebuje) {
      const o = okoli(W, typ, v.x, v.z, w, h);
      if (o.n < o.treba) v.chyba = v.chyba || { skala: 'Musí stát u skály (šedé výchozy).', ruda: 'Musí stát na rezavé skále s rudou.', les: 'V okolí není dost lesa.', voda: 'Musí stát u vody.' }[B.potrebuje];
      v.okoli = o;
    }
    if (S.utok && S.utok.faze !== 'odchod' && !B.plocha) v.varovani.push('Za obléhání se staví jen s rizikem.');
    v.prace += v.stromy * DATA.STAVBA.stromPlus; v.y = min; v.yMax = max;
    v.uroven = D.uroven[C.bunka(v.x, v.z)];
    if (v.uroven === 0 && D.nejUroven > 0 && ['sypka', 'sklad', 'studna', 'cisterna', 'zbrojnice', 'kasarna', 'palac'].includes(typ)) v.varovani.push('Leží mimo hradby.');
    return v;
  }
  function okoli(W, typ, x, z, w, h) {
    const { T, S } = W, co = DATA.BUDOVY[typ].potrebuje; let n = 0;
    const R = co === 'les' ? 9 : 2 + Math.max(w, h) / 2;
    for (let j = Math.floor(z - R); j <= z + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
      if (i < 1 || j < 1 || i > N - 2 || j > N - 2) continue; const k = j * N + i, p = T.povrch[k];
      if (co === 'skala' && p === Tr.SKALA && T.sklon[k] < 1.6) n++;
      else if (co === 'ruda' && p === Tr.RUDA) n++;
      else if (co === 'voda' && p === Tr.VODA) n++;
      else if (co === 'les') { const st = T.stromBunky[k]; if (st >= 0 && !(st in S.pokaceno)) n++; }
    }
    return { n, treba: { skala: 6, ruda: 5, voda: 4, les: 25 }[co] };
  }

  /* ---------- založení stavby ---------- */
  function novyProjekt(druh, cena, prace, cil) { return { druh, potreba: { ...cena }, dodano: {}, naceste: {}, prace: Math.max(4, prace), udelano: 0, umeni: 0, cil: cil || null }; }
  function zaloz(W, s) {
    const S = W.S; s.id = S.dalsiId++; s.stav = 1; s.kvalita = 0.8; s.hotovo = false; s.trosky = false; s.hori = 0; s.doplnky = s.doplnky || {}; s.prior = s.prior || 1; s.zasoby = {}; s.rez = {};
    // vykácet stromy v půdorysu
    let drevo = 0;
    for (const k of s.b) { const st = W.T.stromBunky[k]; if (st >= 0 && !(st in S.pokaceno)) { S.pokaceno[st] = 1e9; drevo += 2; } }
    if (drevo) uloz(W, 'drevo', drevo, s.b[0] % N, (s.b[0] / N) | 0);
    S.stavby.push(s); W.zmena = true; return s;
  }
  function postavZed(W, plan, o) {
    const v = [];
    for (const d of plan.dily) {
      const q = cenaZdi({ delka: Math.hypot(d.c[0] - d.a[0], d.c[1] - d.a[1]), vyska: o.vyska, tl: o.tl, mat: o.mat });
      const s = zaloz(W, { typ: 'zed', mat: o.mat, vyska: o.vyska, tl: o.tl, a: d.a, c: d.c, b: d.b, ya: H.Teren.vyskaV(W.T, d.a[0], d.a[1]), yc: H.Teren.vyskaV(W.T, d.c[0], d.c[1]) });
      s.projekt = novyProjekt('stavba', q.cena, q.prace * (plan.sklon > 0.6 ? 1 + DATA.STAVBA.terenPlus * Math.min(1, plan.sklon - 0.6) : 1) + d.stromy * DATA.STAVBA.stromPlus); v.push(s);
    }
    return v;
  }
  function postavVez(W, plan, druh) {
    const V = DATA.VEZE[druh], y = Math.max(...plan.b.map(k => W.T.vyska[k]));
    const s = zaloz(W, { typ: 'vez', druh, mat: V.mat, r: V.r, vyska: V.vyska, x: plan.x, z: plan.z, y, b: plan.b });
    s.projekt = novyProjekt('stavba', plan.cena, plan.prace); return s;
  }
  function postavBudovu(W, typ, plan, rot, hotova) {
    const B = DATA.BUDOVY[typ];
    const s = zaloz(W, { typ, mat: B.mat, x: plan.x, z: plan.z, w: plan.w, h: plan.h, rot: rot || 0, y: plan.yMax, ymin: plan.y, b: plan.b, vyska: { tvrz: 5.2, palac: 3.4, kaple: 4.2, studna: 1, cisterna: 0.8, sklep: 0.9, pole: 0 }[typ] === undefined ? 2.1 : { tvrz: 5.2, palac: 3.4, kaple: 4.2, studna: 1, cisterna: 0.8, sklep: 0.9, pole: 0 }[typ] });
    if (B.vstup) s.vstup = {};
    if (typ === 'pole') { s.osev = 0; s.pece = 0; s.sklizeno = 0; s.faze = 'uhor'; }
    if (typ === 'cisterna') s.voda = 0;
    if (hotova) { s.hotovo = true; s.kvalita = 0.85; } else s.projekt = novyProjekt('stavba', plan.cena, plan.prace);
    return s;
  }

  /* ---------- sklady ---------- */
  function kapacita(s, co) {
    const k = (DATA.BUDOVY[s.typ] || {}).sklad; if (!k || !s.hotovo || s.trosky) return 0;
    return k[co] || k[DATA.SUROVINY[co].druh] || 0;
  }
  function volno(s, co) {
    const K = kapacita(s, co); if (!K) return 0; const sk = DATA.BUDOVY[s.typ].sklad;
    if (sk[co]) return K - (s.zasoby[co] || 0);
    let n = 0; for (const i in s.zasoby) if (DATA.SUROVINY[i].druh === DATA.SUROVINY[co].druh) n += s.zasoby[i] * (i === 'sipy' ? 1 : i === 'zbrane' ? 5 : 1);
    return (K - n) / (co === 'zbrane' ? 5 : 1);
  }
  const mam = (s, co) => (s.zasoby[co] || 0) - (s.rez[co] || 0);
  function celkem(W, co) { let n = 0; for (const s of W.S.stavby) if (s.zasoby[co]) n += s.zasoby[co]; return n; }
  function kapacitaCelkem(W, co) { let n = 0; for (const s of W.S.stavby) { const k = kapacita(s, co); if (k) n += co === 'zbrane' ? k / 5 : k; } return n; }
  // vložit do nejbližšího skladu s místem; vrací, kolik se vešlo
  function uloz(W, co, kolik, x, z) {
    let zb = kolik;
    const sk = W.S.stavby.filter(s => kapacita(s, co)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    for (const s of sk) { const v = Math.min(zb, Math.max(0, Math.floor(volno(s, co)))); if (v > 0) { s.zasoby[co] = (s.zasoby[co] || 0) + v; zb -= v; } if (zb <= 0) break; }
    return kolik - zb;
  }
  // odebrat odkudkoli (platby, výstroj, jídlo); nesahá na rezervované zboží nosičů, dokud to jde
  function odeber(W, co, kolik) {
    let zb = kolik;
    for (const kolo of [0, 1]) for (const s of W.S.stavby) {
      if (zb <= 1e-9) break; const m = kolo ? (s.zasoby[co] || 0) : mam(s, co); if (m <= 0) continue;
      const v = Math.min(zb, m); s.zasoby[co] -= v; zb -= v; if (s.zasoby[co] < 1e-6) delete s.zasoby[co];
    }
    return kolik - zb;
  }

  /* ---------- projekty ---------- */
  function podilMaterialu(p) {
    let m = 1; for (const i in p.potreba) m = Math.min(m, (p.dodano[i] || 0) / p.potreba[i]); return m;
  }
  const maPracovat = p => p.udelano < p.prace * Math.min(1, podilMaterialu(p) + 1e-6);
  function stojiKvuliMrazu(W, s) {
    const p = s.projekt; if (!p || W.S.obdobi !== 3) return false;
    if (p.druh === 'bourani' || p.druh === 'zataras') return false;
    const mat = p.cil && p.cil.mat ? p.cil.mat : s.mat;
    if (p.druh === 'doplnek') return s.mat !== 'drevo' && !!p.potreba.vapno;
    return mat === 'lomovy' || mat === 'kvadry';
  }
  function pracuj(W, s, prace, umeni) {                  // jeden díl práce; vrací true, když je hotovo
    const p = s.projekt; if (!p) return true;
    if (p.druh === 'vykop') { p.udelano += prace; return p.udelano >= p.prace; }
    const strop = p.prace * Math.min(1, podilMaterialu(p) + 1e-6), d = Math.min(prace, strop - p.udelano);
    if (d > 0) {
      p.udelano += d; p.umeni += d * umeni;
      if (p.druh === 'oprava') s.stav = Math.min(p.cil.kam, s.stav + d / p.prace * p.cil.o);
    }
    if (p.udelano >= p.prace - 1e-6) { dokonci(W, s); return true; }
    return false;
  }
  function dokonci(W, s) {
    const p = s.projekt, S = W.S; s.projekt = null;
    const kval = Math.min(1, DATA.STAVBA.kvalitaMin + 0.1 * (p.umeni / p.prace));
    if (p.druh === 'stavba' || p.druh === 'obnova') {
      s.hotovo = true; s.trosky = false; s.stav = 1; s.kvalita = kval; s.zatarasa = false; W.zmena = true; vytlac(W, s);
      if (s.typ === 'brana') s.otevrena = true;
      S.statistika.postaveno++;
      H.Zpravy.pridej(W, 'stavba', p.druh === 'obnova' ? `Obnoveno: ${nazev(s)}.` : `Hotovo: ${nazev(s)}.`, { id: s.id, tise: s.typ === 'zed' });
    } else if (p.druh === 'zataras') { s.trosky = false; s.hotovo = true; s.stav = p.cil.stav; s.zatarasa = true; W.zmena = true; vytlac(W, s); }
    else if (p.druh === 'doplnek') { s.doplnky[p.cil.co] = true; if (p.cil.co === 'most') vykopejPredBranou(W, s); W.zmena = true; H.Zpravy.pridej(W, 'stavba', `${DATA.DOPLNKY[p.cil.co].nazev}: hotovo.`, { id: s.id, tise: true }); }
    else if (p.druh === 'prestavba') {
      const c = p.cil; if (c.typ === 'brana') { s.typ = 'brana'; s.otevrena = true; s.vyska += DATA.BRANA[s.mat].vyskaPlus; }
      if (c.mat) s.mat = c.mat; if (c.vyska) s.vyska = c.vyska; if (c.tl) s.tl = c.tl;
      if (c.mat && s.typ === 'brana' && c.vyska) s.vyska = c.vyska + DATA.BRANA[c.mat].vyskaPlus;
      s.stav = 1; s.kvalita = kval; W.zmena = true; H.Zpravy.pridej(W, 'stavba', `Přestavěno: ${nazev(s)}.`, { id: s.id, tise: s.typ === 'zed' });
    } else if (p.druh === 'bourani') { const c = cenaCelku(s).cena; for (const i in c) uloz(W, i, Math.floor(c[i] * 0.5 * s.stav), s.x || s.a[0], s.z || s.a[1]); odstran(W, s); }
    else if (p.druh === 'oprava') s.stav = Math.min(1, Math.max(s.stav, p.cil.kam));
  }
  function vykopejPredBranou(W, s) {
    // s padacím mostem se hráz před bránou prokope, pokud na ni příkop z obou stran navazuje
    const S = W.S, m = C.mostBunky(W, s), pr = new Set(S.prikopy);
    for (const c of m) { if (W.D.zed[c] || W.D.bud[c]) continue; let n = 0; for (const d of [1, -1, N, -N, 2, -2, 2 * N, -2 * N]) if (pr.has(c + d)) n++; if (n >= 1 && !S.prikopy.includes(c)) S.prikopy.push(c); }
  }
  // koho by hotová stavba zazdila, ten uskočí vedle
  function vytlac(W, s) {
    H.Cesty.prepocti(W); W.zmena = false; W.verzeScena++;
    const b = new Set(s.b);
    for (const p of W.S.lide) if (!p.top && b.has(C.bunka(p.x, p.z)) && !W.D.cena[C.bunka(p.x, p.z)]) {
      const nej = W.D.nejUroven, c = C.nejblizsiVolna(W, p.x, p.z, null, k => W.D.uroven[k] >= Math.min(1, nej)); const k = c >= 0 ? c : C.nejblizsiVolna(W, p.x, p.z);
      if (k >= 0) { p.x = k % N + 0.5; p.z = ((k / N) | 0) + 0.5; p.cesta = null; }
    }
  }
  function odstran(W, s) {
    const S = W.S; s.trosky = true; zrusRezervace(W, s);
    S.stavby.splice(S.stavby.indexOf(s), 1); W.zmena = true;
  }
  function zrusRezervace(W, s) { for (const p of W.S.lide) if (p.ukol && (p.ukol.id === s.id || p.ukol.z === s.id)) H.Lide.zrusUkol(W, p); }

  function zadejDoplnek(W, s, d) {
    const q = cenaDoplnku(s, d); s.projekt = novyProjekt('doplnek', q.cena, q.prace, { co: d });
  }
  function duvodDoplnku(W, s, d) {
    const q = DATA.DOPLNKY[d]; if (!q.na.includes(s.typ)) return 'Sem nepatří.';
    if (s.doplnky[d]) return 'Už tu je.';
    if (!s.hotovo || s.trosky) return 'Nejdřív musí stát.';
    if (s.projekt) return 'Právě se tu pracuje.';
    if (q.jenKamen && s.mat === 'drevo') return 'Jen na kamennou zeď.';
    if (!odemceno(W, q.mistr)) return 'Umí jen ' + DATA.MISTRI[q.mistr].nazev.toLowerCase() + '.';
    if (q.budova && !W.S.stavby.some(b => b.typ === q.budova && C.stoji(b))) return 'Potřebuje: ' + DATA.BUDOVY[q.budova].nazev.toLowerCase() + '.';
    return null;
  }

  /* ---------- opravy a opotřebení ---------- */
  function zadejOpravu(W, s, kam) {
    kam = kam || 1; const o = kam - s.stav; if (o < 0.02 || s.projekt || !C.stoji(s)) return false;
    const c = cenaCelku(s), cena = {};
    for (const i in c.cena) { const q = Math.ceil(c.cena[i] * o * DATA.UDRZBA.cenaOpravy - 0.15); if (q > 0) cena[i] = q; }
    s.projekt = novyProjekt('oprava', cena, Math.max(6, c.prace * o * DATA.UDRZBA.praceOpravy), { kam, o }); return true;
  }
  function zadejObnovu(W, s) { const c = cenaCelku(s); s.projekt = novyProjekt('obnova', soucin(c.cena, 0.7), c.prace * 0.75); }
  function zadejZataras(W, s) { s.projekt = novyProjekt('zataras', { drevo: 6 }, 16, { stav: Math.min(0.5, 70 / pevnost(s)) }); }

  function opotrebuj(W) {                                // jednou za den
    const S = W.S, U = DATA.UDRZBA, O = DATA.MATERIALY;
    const pocasi = S.pocasi.druh === 'dest' || S.pocasi.druh === 'bourka' ? U.dest : S.pocasi.druh === 'snih' || S.pocasi.druh === 'mraz' ? U.mraz : 1;
    const stari = 1 + Math.min(1, S.den / 200);
    for (const s of S.stavby) {
      if (!C.stoji(s) || s.typ === 'pole') continue;
      const B = DATA.BUDOVY[s.typ], k = (B && B.opotrebeni) || (O[s.mat] ? O[s.mat].opotrebeni : 1);
      s.stav = Math.max(0.05, s.stav - U.zaDen * 2.4 * k * pocasi * stari * (1.6 - 0.75 * s.kvalita) * (0.8 + 0.4 * H.N.dalsi(S)));
    }
  }
  function planujOpravy(W) {                              // každou chvíli: co kleslo pod mez, dostane opravu
    const S = W.S, U = DATA.UDRZBA; if (S.opravy.rezim === 'ne') return;
    const boj = S.utok && ['utok', 'priprava'].includes(S.utok.faze);
    let bezi = 0; for (const s of S.stavby) if (s.projekt && s.projekt.druh === 'oprava') bezi++;
    const r = S.stavby.filter(s => C.stoji(s) && !s.projekt && s.typ !== 'pole' && !s.hori && !s.bezOprav);
    for (const s of r) {
      const prah = U.prah[s.prior === 2 ? 'vysoka' : s.prior === 0 ? 'nizka' : S.opravy.rezim];
      if (s.stav < prah && !(boj && !C.jeHradba(s))) { if (bezi >= 6 + S.lide.length / 10) break; if (zadejOpravu(W, s, 1)) bezi++; }
    }
    if (S.opravy.obnova && !boj) for (const s of S.stavby) if (s.trosky && !s.projekt) zadejObnovu(W, s);
  }

  /* ---------- poškození a oheň ---------- */
  function poskod(W, s, kolik, zdroj) {
    if (!C.stoji(s) || s.typ === 'pole') return;
    s.stav -= kolik / pevnost(s);
    if (W.S.utok) { const q = W.S.utok.skody; q[s.id] = (q[s.id] || 0) + kolik; }
    if (s.stav <= 0) zbor(W, s, zdroj);
  }
  function zbor(W, s, zdroj) {
    s.stav = 0; s.trosky = true; s.hori = 0; s.projekt = null; s.zatarasa = false;
    zrusRezervace(W, s); s.zasoby = {}; s.rez = {}; if (s.vstup) s.vstup = {};
    H.Zpravy.pridej(W, 'zle', C.jeHradba(s) ? `Zřítil se úsek: ${nazev(s).toLowerCase()}${popisMista(W, s)}.` : `Zničeno: ${nazev(s).toLowerCase()}.`, { id: s.id, x: C.stred(s)[0], z: C.stred(s)[1] });
    W.S.statistika.zniceno++;
    H.Boj.poZboreni(W, s, zdroj); C.prepocti(W); W.verzeScena++; W.udalosti.push({ t: 'zboreni', id: s.id, x: C.stred(s)[0], z: C.stred(s)[1] });
  }
  function popisMista(W, s) { const o = W.D.ochoz.get(s.id); return o ? ' – ' + DATA.STRANY1[o.strana].toLowerCase() : ''; }

  function zapal(W, s, sila) { if (hori(s) && C.stoji(s) && !s.hori) { s.hori = sila || 0.12; W.udalosti.push({ t: 'ohen', id: s.id }); H.Zpravy.pridej(W, 'zle', `Hoří ${nazev(s).toLowerCase()}!`, { id: s.id, x: C.stred(s)[0], z: C.stred(s)[1], klic: 'ohen' }); return true; } return false; }
  function ohen(W, dt) {                                  // volá se po celých sekundách
    const S = W.S, B = DATA.BOJ, mokro = S.pocasi.druh === 'dest' || S.pocasi.druh === 'bourka' || S.pocasi.druh === 'snih';
    for (const s of S.stavby.slice()) {
      if (!s.hori) continue;
      s.hori += (B.ohenRust * (mokro ? 0.3 : 1) - (mokro ? 0.012 : 0)) * dt;
      if (s.hori <= 0.02) { s.hori = 0; continue; }
      s.hori = Math.min(1, s.hori); s.stav -= B.ohenSkoda * s.hori * dt * (s.typ === 'tvrz' ? 0.35 : 1);
      if (s.zasoby.jidlo && s.hori > 0.4) s.zasoby.jidlo *= 1 - 0.01 * dt;
      if (s.hori > 0.55 && H.N.sance(S, 0.028 * dt)) {
        const m = C.stred(s), r = S.stavby.filter(q => q !== s && !q.hori && hori(q) && C.stoji(q) && blizko(s, q) < 3.2);
        if (r.length) zapal(W, H.N.vyber(S, r), 0.1);
      }
      if (s.stav <= 0) zbor(W, s, 'ohen');
    }
  }
  function blizko(p, q) {                                 // vzdálenost půdorysů (přibližně, podle buněk)
    let m = 99; for (let i = 0; i < p.b.length; i += 2) for (let j = 0; j < q.b.length; j += 2) { const d = Math.hypot(p.b[i] % N - q.b[j] % N, ((p.b[i] / N) | 0) - ((q.b[j] / N) | 0)); if (d < m) m = d; } return m;
  }

  H.Stavby = { pevnost, nazev, hori, maMaltu, cenaZdi, cenaDoplnku, cenaCelku, planZdi, planVeze, planBrany, planBudovy, okoli, otocena, prichyt,
    postavZed, postavVez, postavBudovu, novyProjekt, kapacita, volno, mam, celkem, kapacitaCelkem, uloz, odeber, podilMaterialu, maPracovat, stojiKvuliMrazu,
    pracuj, odstran, zrusRezervace, zadejDoplnek, duvodDoplnku, zadejOpravu, zadejObnovu, zadejZataras, opotrebuj, planujOpravy, poskod, zbor, zapal, ohen, popisMista, odemceno, soucin, secti };
})(typeof window !== 'undefined' ? window : globalThis);
