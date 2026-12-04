/* ============================================================
   Technický generátor pro tisk – měrka na válec (obvodová π-páska).
   Registruje režim:
     valec – páska, která se ovine kolem sloupu, trubky, sudu nebo kmene; na horní hraně
             ukazuje průměr, na dolní obvod. Začátek pásky leží při měření navrch a odečítá
             se na jeho hraně; vystřižený zoubek na začátku nese nonius (0,1 mm / 0,01").
   Geometrie (vše v mm, y dolů): x = 0 je nulová hrana (rovný střih), hodnota průměru d
   leží v x = π·(d + t), obvod c v x = c + π·t (t = tloušťka pásky – oprava na to,
   že se páska navíjí po své střednici, ne po povrchu válce).
   Čisté funkce bez DOM.
   ============================================================ */
(function (koren) {
  'use strict';
  const TT = typeof module !== 'undefined' ? require('./jadro.js') : koren.TT;
  const { cara, cesta, text } = TT.prvky;
  const { F, C, H } = TT.pole;
  const fmt = TT.fmt, sirka = TT.sirkaTextu;
  const PI = Math.PI, IN = 25.4, REZ = 0.2;

  const omez = (v, a, b, z) => { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : z; };

  /* nejjemnější krok z řady 1–5 × 10^k, který dá na papíře rozestup ≥ min */
  function krokRady(f, min) {
    for (let e = -3; e <= 4; e++) for (const r of [1, 5]) { const b = r * Math.pow(10, e); if (b * f >= min - 1e-9) return b; }
    return 1e5;
  }
  /* úrovně rysek od nejjemnější: 0,5 → 1 → 5 → 10 (končí mocninou deseti ≥ 10·b) */
  function urovne(b) {
    const s = [b];
    for (let i = 0; i < 6; i++) {
      const p = s[s.length - 1], e = Math.pow(10, Math.floor(Math.log10(p) + 1e-9));
      if (Math.abs(p / e - 1) < 1e-6 && p >= 10 * b - 1e-9) break;
      s.push(Math.abs(p / e - 1) < 1e-6 ? p * 5 : p * 2);
    }
    return s;
  }
  const DELKY = { 3: [1, 0.75, 0.5], 4: [1, 0.8, 0.62, 0.45] };

  /* Rysky jedné stupnice: f = mm papíru na jednotku hodnoty, x0 = posun (π·t),
     od = první x na papíře, kde smí rysky být; del = dělitel popisků (cm = 10). */
  function stupnice(o) {
    const lv = urovne(o.b), n = lv.length, dl = DELKY[n] || DELKY[4];
    const pomery = lv.map((s) => Math.round(s / o.b)).reverse();      // od nejhrubší
    const maxTxt = fmt(Math.round(o.vMax / o.del), 0);
    const minPop = sirka(maxTxt, o.vel) + 3;
    const kand = lv.slice(1).concat([2, 5, 10, 20, 50, 100].map((k) => lv[n - 1] * k));
    const popKrok = kand.find((k) => k * o.f >= minPop) || kand[kand.length - 1];
    const popPomer = Math.round(popKrok / o.b);
    const rysky = [];
    const N = Math.floor(o.vMax / o.b + 1e-6);
    for (let i = 0; i <= N; i++) {
      const v = i * o.b, x = o.x0 + v * o.f;
      if (x < o.od - 1e-9) continue;
      let u = n - 1;
      for (let q = 0; q < pomery.length; q++) if (i % pomery[q] === 0) { u = q; break; }
      const r = { x, v, u, d: dl[u] };
      if (i % popPomer === 0) r.popis = fmt(v / o.del, 3);
      rysky.push(r);
    }
    return { rysky, popKrok, nejkratsi: dl[n - 1], b: o.b };
  }

  const JEDN_PRUMER = { mm: { u: 1, del: 1, txt: 'Ø mm', nonius: 1, rozl: '0,1 mm' }, cm: { u: 1, del: 10, txt: 'Ø cm', nonius: 1, rozl: '0,1 mm' }, in: { u: IN, del: 1, txt: 'Ø in', nonius: 0.1, rozl: '0,01 in' } };
  const JEDN_OBVOD = { mm: { u: 1, del: 10, txt: 'obvod cm' }, in: { u: IN, del: 1, txt: 'obvod in' } };

  function genValec(vst) {
    const o = Object.assign({}, VYCHOZI, vst);
    const chyby = [], P = [];
    const S = omez(o.sirka, 12, 80, 25), T = omez(o.rysky, 2, 20, 6), vel = omez(o.pismo, 1.4, 8, 2.6);
    const tl = omez(o.tl, 0.05, 1, 0.15), t = omez(o.tloustka, 0, 3, 0.1), dob = omez(o.dobeh, 5, 300, 25);
    const dMax = omez(o.dMax, 5, 5000, 320);
    const jp = JEDN_PRUMER[o.prumer] || JEDN_PRUMER.mm;
    const jo = o.obvod === 'zadna' ? null : (JEDN_OBVOD[o.obvod] || JEDN_OBVOD.mm);
    const x0 = PI * t;
    const fD = PI * jp.u;                         // mm papíru na jednotku průměru
    const gap = Math.max(0.8, vel * 0.4);

    /* --- začátek pásky: zoubek s noniem, nebo jen jazýček s nápisem --- */
    const nonius = !!o.nonius;
    const bD = nonius ? jp.nonius : krokRady(fD, 1.0);
    const st0 = stupnice({ b: bD, f: fD, x0, od: 0, vMax: 0, del: jp.del, vel });   // jen kvůli délce nejkratší rysky
    const e = Math.max(1, T * st0.nejkratsi - 0.6);                                  // výška zoubku (horní pruh)
    const krokN = 0.9 * bD * fD;                                                     // dílek nonia
    const Lz = nonius ? 10 * krokN + 3 : 0;
    const sStart = nonius ? Lz + 2 : Math.max(10, vel * 2 + 6);
    const vMaxD = dMax / jp.u;
    const navic = nonius ? 9 * bD : 0;            // nonius potřebuje rysky ještě 9 dílků za největším průměrem
    const W = x0 + (dMax / jp.u + navic) * fD + dob;
    if (x0 + vMaxD * fD < sStart + 5) chyby.push('Největší průměr je příliš malý – páska nedosáhne ani přes začátek.');

    /* --- obrys k vystřižení --- */
    if (nonius) P.push(cesta([[0, e], [Lz, e], [Lz, 0], [W, 0], [W, S], [0, S]], true, REZ, 'rez'));
    else P.push(cesta([[0, 0], [W, 0], [W, S], [0, S]], true, REZ, 'rez'));

    /* --- horní hrana: průměr --- */
    const sd = stupnice({ b: bD, f: fD, x0, od: sStart, vMax: vMaxD + navic, del: jp.del, vel });
    const yPopD = T + gap + vel / 2;
    for (const r of sd.rysky) {
      P.push(cara(r.x, 0, r.x, T * r.d, r.u === 0 ? tl * 1.5 : tl));
      if (r.popis != null && r.x + sirka(r.popis, vel) / 2 < W - 0.8) P.push(text(r.x, yPopD, r.popis, vel));
    }
    const dMin = sd.rysky.length ? sd.rysky[0].v : vMaxD;

    /* --- dolní hrana: obvod --- */
    let so = null;
    if (jo) {
      const fC = jo.u, bC = krokRady(fC, 1.0);
      so = stupnice({ b: bC, f: fC, x0, od: sStart, vMax: (vMaxD + navic) * jp.u * PI / jo.u, del: jo.del, vel });
      const yPopC = S - (T + gap + vel / 2);
      for (const r of so.rysky) {
        P.push(cara(r.x, S, r.x, S - T * r.d, r.u === 0 ? tl * 1.5 : tl));
        if (r.popis != null && r.x + sirka(r.popis, vel) / 2 < W - 0.8) P.push(text(r.x, yPopC, r.popis, vel));
      }
    }

    /* --- šířka pásky --- */
    const stran = jo ? 2 : 1;
    const potreba = stran * (T + gap + vel + 0.6) + (jo ? vel * 0.7 + 1 : 0);
    if (potreba > S + 1e-6) chyby.push(`Šířka pásky ${fmt(S)} mm je na zvolené rysky a písmo malá (potřeba ≥ ${fmt(potreba, 1)} mm).`);

    /* --- popisky jednotek uprostřed, opakovaně (po rozstříhání na pásy je má každý kus) --- */
    const malVel = Math.max(1.4, vel * 0.7);
    const horniOkraj = T + gap + vel + 0.4, dolniOkraj = jo ? S - (T + gap + vel + 0.4) : S - 0.8;
    const yMid = (horniOkraj + dolniOkraj) / 2;
    if (o.popisky && dolniOkraj - horniOkraj >= malVel + 0.6) {
      const txt = jo ? `nahoře ${jp.txt} · dole ${jo.txt}` : `${jp.txt} (průměr)`;
      const wTxt = sirka(txt, malVel), krok = Math.max(120, wTxt + 40);
      for (let x = sStart + 8 + wTxt / 2; x + wTxt / 2 < W - dob; x += krok) P.push(text(x, yMid, txt, malVel));
    }

    /* --- začátek: nonius na hraně zoubku, nápisy --- */
    if (nonius) {
      const Tv = T * 0.75, velN = Math.max(1.4, vel * 0.72);
      for (let k = 0; k <= 10; k++) {
        const x = k * krokN, dlouha = k % 5 === 0;
        P.push(cara(x, e - 0.4, x, e + (dlouha ? Tv : Tv * 0.65), dlouha ? tl * 1.5 : tl));
        P.push(text(k === 0 ? Math.max(x, sirka('0', velN) / 2 + 0.3) : x, e + Tv + gap + velN / 2, String(k), velN));
      }
      const yN = e + Tv + gap + velN + gap + malVel / 2;
      if (yN + malVel / 2 < S - 0.5) P.push(text(Lz / 2, yN, `nonius ${jp.rozl}`, malVel));
      const yZ = yN + malVel + gap;
      if (yZ + malVel / 2 < S - 0.5) P.push(text(Lz / 2, yZ, 'ZAČÁTEK – navrch', malVel));
    } else {
      const vz = Math.min(vel * 0.8, (sStart - 3) * 0.6);
      const nap = ['ZAČÁTEK – navrch', 'ZAČÁTEK', '0'].find((s) => sirka(s, vz) <= S - 2) || '0';
      P.push(text(sStart / 2, S / 2, nap, vz, { rot: -90 }));
    }
    // šipky k nulové hraně (u dolní stupnice a pod zoubkem)
    const sipka = (yc) => { const h = Math.min(1.6, S / 12); const c = cesta([[0.35, yc], [2.6, yc - h], [2.6, yc + h]], true, 0.1, 'kresba'); c.vypln = true; P.push(c); };
    if (jo) sipka(S - T * 0.55);
    if (!nonius) sipka(T * 0.55);

    const delka = W;
    const rozsah = `Ø ${fmt(dMin / jp.del * 1, 3)}–${fmt(vMaxD / jp.del, 3)} ${jp.txt.replace('Ø ', '')}`;
    const info = [
      `Měrka na válec ${rozsah} · délka pásky ${fmt(delka, 1)} mm`,
      `${nonius ? 'nonius ' + jp.rozl + ' · ' : ''}${jo ? jo.txt + ' · ' : ''}oprava na tloušťku ${fmt(t, 2)} mm`,
    ];
    if (t > 0.6) chyby.push('Tloušťka nad 0,6 mm – páska se špatně ovine, raději papír nebo tenký karton.');
    return TT.kresba(P, 'Měrka na válec', info, 0.6, { chyby, obrys: { w: W, h: S }, valec: { x0, fD, krokN, e, Lz, sStart, bD, W } });
  }

  const VYCHOZI = {
    dMax: 320, prumer: 'mm', obvod: 'mm', nonius: true, tloustka: 0.1,
    sirka: 25, rysky: 6, pismo: 2.6, tl: 0.15, dobeh: 25, popisky: true,
  };

  TT.registruj({
    id: 'valec', ikona: '🛢️', nazev: 'Měrka na válec', poradi: 61,
    popis: 'Obvodová π-páska: oviňte ji kolem sloupu, trubky, sudu nebo kmene – nahoře přečtete průměr, dole obvod. Na začátku je nonius pro průměr na 0,1 mm. Dlouhá páska se rozdělí na pásy ke slepení.',
    vychozi: VYCHOZI,
    schema: [
      H('Rozsah'),
      C('dMax', 'Největší průměr', 'mm', { pul: true, napoveda: 'Délka pásky = π × průměr + doběh. Lze psát i 12in nebo 60cm.' }),
      F('prumer', 'vyber', 'Průměr (horní hrana)', { pul: true, moznosti: [['mm', 'v mm'], ['cm', 'v cm (rysky po mm)'], ['in', 'v palcích (desetinné)']] }),
      F('obvod', 'vyber', 'Obvod (dolní hrana)', { pul: true, moznosti: [['mm', 'v cm a mm'], ['in', 'v palcích'], ['zadna', '— bez obvodu —']] }),
      F('nonius', 'zaskrt', 'Nonius na začátku (0,1 mm / 0,01")', { pul: true, napoveda: 'Začátek pásky má vystřižený zoubek. Celé milimetry čtěte u nuly nonia, desetiny podle rysky nonia, která se kryje s ryskou pod ní.' }),
      C('tloustka', 'Tloušťka pásky', 'mm', { pul: true, napoveda: 'Páska se navíjí po své střednici – stupnice to opraví. Kancelářský papír 80 g ≈ 0,1 mm, karton 160 g ≈ 0,2 mm.' }),
      H('Vzhled'),
      C('sirka', 'Šířka pásky', 'mm', { pul: true }),
      C('rysky', 'Délka rysek', 'mm', { pul: true }),
      C('pismo', 'Výška písma', 'mm', { pul: true }),
      C('dobeh', 'Doběh za koncem stupnice', 'mm', { pul: true }),
      F('popisky', 'zaskrt', 'Opakovat popis jednotek uprostřed', { pul: true }),
    ],
    predvolby: [
      ['Sloupy a trubky do Ø 320 mm (nonius 0,1 mm)', { dMax: 320 }],
      ['Trubky a tyče Ø 12–120 mm', { dMax: 120 }],
      ['Sloupy a sudy do Ø 640 mm', { dMax: 640 }],
      ['Stromy – výčetní tloušťka do 1 m (cm)', { dMax: 1000, prumer: 'cm', nonius: false, sirka: 28 }],
      ['Palcová π-páska do 12" (0,01")', { dMax: 12 * IN, prumer: 'in', obvod: 'in' }],
      ['Jen průměr, bez nonia', { dMax: 320, obvod: 'zadna', nonius: false, sirka: 16 }],
      ['Z kartonu 0,3 mm do Ø 400 mm', { dMax: 400, tloustka: 0.3 }],
    ],
    gen: genValec,
  });
  TT.valec = genValec;
})(typeof window !== 'undefined' ? window : globalThis);
