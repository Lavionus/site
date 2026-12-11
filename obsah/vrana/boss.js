/* ============================================================
   Vrána v pasti – boss Zatopeného kláštera: varhaník (bez DOM).
   V  varhany (hrací stůl s varhaníkem, kulisa na kůru; řídí souboj)
   o  píšťala ve zdi – před výstřelem se rozsvítí, pak vypustí zvukovou vlnu
      (horní ve výšce hrudi = proplazit se; dolní u země = přeskočit)
   b  měch (2 × 1,5 dlaždice) – kulka se odrazí, dynamit ho roztrhne
   Po zničení všech měchů varhany zmlknou: píšťaly se rozpadnou, mříže
   v obrazovce se otevřou. Stav je v st.pasti (snímek kontrolního bodu).
   ============================================================ */
var VRANA = (typeof VRANA !== 'undefined') ? VRANA : (typeof global !== 'undefined' && global.VRANA) || {};
if (typeof global !== 'undefined') global.VRANA = VRANA;

(function (V) {
  'use strict';
  const T = V.T, DT = V.DT;
  const BOSS = {
    varhany: { nazev: 'Varhaník', smrt: 'Zvuková vlna z píšťal. Horní podlez vleže, dolní přeskoč – a sleduj, která se rozsvítí.' },
    obr: { nazev: 'Velký automat', smrt: 'Rázová vlna Velkého automatu. Běží po podlaze – přeskoč ji.' },
    kapitan: { nazev: 'Kapitán vzducholodi', smrt: 'Kapitánova bomba. Kam dopadne, tam bliká – uteč z dosahu.' },
  };
  const VLNA = { v: 110, w: 6, h: 4, varovani: 0.7, interval: 1.8, zrychleni: 0.35 };

  V.PEVNE.add('o');   // píšťala je zazděná ve zdi
  const OBR = { zivoty: 3, buseni: 2.0, para: 0.6, otevreno: 1.4, vlna: 120, vlnaH: 6 };
  const KAPITAN = { zivoty: 3, chuze: 25, interval: 2.4, napriah: 0.7, zasah: 0.5, let: 1.0, g: 600, roznetka: 0.9, polomer: 18, dosah: 220 };

  function nova(st, druh, o) {
    const p = Object.assign({ druh, id: st.pasti.length }, o);
    p.mistnost = V.mistnostBodu(p.x + 1, p.y + 1);
    st.pasti.push(p);
    return p;
  }
  const Z = V.PASTI_ZNAKY;
  Z.V = (st, gx, gy) => { nova(st, 'varhany', { x: gx * T, y: gy * T, w: 4 * T, h: 3 * T, stav: 'ceka', t: 1.2, poradi: 0, vlny: [], zniceno: 0 }); return '.'; };
  Z.o = (st, gx, gy) => { nova(st, 'pistala', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, smer: 0, stav: 'klid', t: 0 }); return 'o'; };
  // C = kapitán vzducholodi: chodí po palubě (± 7 dlaždic od místa), hází bomby, štít sklopí jen při napřáhnutí
  Z.C = (st, gx, gy) => { nova(st, 'kapitan', { x: gx * T, y: (gy + 1) * T - 22, w: 10, h: 22, min: (gx - 7) * T, max: (gx + 7) * T, smer: -1,
    stav: 'chuze', t: 1.5, zivoty: KAPITAN.zivoty, bomby: [] }); return '.'; };
  // U = Velký automat (levý dolní roh 4 × 5 dlaždic; stojí na podlaze, jádro v úrovni hrudi hrdiny)
  // směr: automat v levé polovině obrazovky se dívá doprava (vlny i jádro vpravo), v pravé doleva
  Z.U = (st, gx, gy) => { nova(st, 'obr', { x: gx * T, y: (gy + 1) * T - 40, w: 32, h: 40, smer: (gx % V.SL) < V.SL / 2 ? 1 : -1, stav: 'ceka', t: 1.5, cyklus: 0, zivoty: OBR.zivoty, vlny: [] }); return '.'; };
  Z.b = (st, gx, gy) => { nova(st, 'mech', { x: gx * T, y: gy * T + T - 12, w: 2 * T, h: 12, cely: true }); return '.'; };

  const hrdinaZije = st => st.hrac.mrtvy <= 0 && !st.konec;
  const v = (st, druh, k) => st.pasti.filter(p => p.druh === druh && p.mistnost === k);

  function krokVarhan(st, o) {
    const h = st.hrac;
    // vlny letí vždy (i po porážce doletí)
    for (let i = o.vlny.length - 1; i >= 0; i--) {
      const w = o.vlny[i];
      w.x += w.vx * DT;
      if (hrdinaZije(st) && V.prekryv(h, w)) { V.zemri(st, 'varhany'); o.vlny.splice(i, 1); continue; }
      if (V.zabijNepratele) V.zabijNepratele(st, w, 'varhany');
      const tx = Math.floor((w.vx > 0 ? w.x + w.w : w.x) / T);
      if (V.pevna(V.dlazdice(st, tx, Math.floor((w.y + w.h / 2) / T))) || V.mistnostBodu(w.x + w.w / 2, w.y) !== o.mistnost) o.vlny.splice(i, 1);
    }
    if (o.stav === 'porazen') return;
    const pistaly = v(st, 'pistala', o.mistnost).sort((a, b) => b.ty - a.ty || a.tx - b.tx);
    for (const p of pistaly) {
      if (!p.smer) p.smer = V.pevna(V.dlazdice(st, p.tx + 1, p.ty)) ? -1 : 1;
      if (p.stav === 'sviti') {
        p.t -= DT;
        if (p.t <= 0) {
          p.stav = 'klid';
          o.vlny.push({ x: p.smer > 0 ? p.x + T : p.x - VLNA.w, y: p.y + 1, w: VLNA.w, h: VLNA.h, vx: p.smer * VLNA.v, nizka: p.ty % 2 });
          st.udalosti.push({ typ: 'vlna', x: p.x + T / 2, y: p.y + 3, ton: pistaly.indexOf(p) });
        }
      }
    }
    o.t -= DT;
    if (o.t > 0 || !pistaly.length) return;
    if (o.stav === 'ceka') { o.stav = 'hraje'; st.udalosti.push({ typ: 'past', druh: 'varhany', x: o.x, y: o.y }); }
    // další tón: střídá píšťaly; po zničení měchu hraje rychleji
    const p = pistaly[o.poradi % pistaly.length];
    o.poradi++;
    p.stav = 'sviti'; p.t = VLNA.varovani;
    st.udalosti.push({ typ: 'sviti', x: p.x + T / 2, y: p.y + 3 });
    o.t = Math.max(0.9, VLNA.interval - o.zniceno * VLNA.zrychleni);
  }

  function krokKapitana(st, k) {
    const h = st.hrac;
    // bomby: let po oblouku, dopad, doutnák, výbuch
    for (let i = k.bomby.length - 1; i >= 0; i--) {
      const b = k.bomby[i];
      if (b.stav === 'leti') {
        b.vy += KAPITAN.g * DT; b.x += b.vx * DT;
        V.posunY(st, b, b.vy * DT, false);
        if (b.naZemi || V.pevna(V.dlazdice(st, Math.floor((b.x + b.w / 2) / T), Math.floor((b.y + b.h / 2) / T)))) { b.stav = 'lezi'; b.t = KAPITAN.roznetka; b.vx = 0; st.udalosti.push({ typ: 'dopad_bomby', x: b.x + 2, y: b.y + 4 }); }
      } else if ((b.t -= DT) <= 0) {
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        st.udalosti.push({ typ: 'vybuch', x: cx, y: cy });
        if (hrdinaZije(st) && V.vzdal(h, cx, cy) <= KAPITAN.polomer) V.zemri(st, 'kapitan');
        if (V.zabijNepratele) V.zabijNepratele(st, { x: cx - KAPITAN.polomer, y: cy - KAPITAN.polomer, w: 2 * KAPITAN.polomer, h: 2 * KAPITAN.polomer }, 'kapitan');
        k.bomby.splice(i, 1);
      }
    }
    if (k.stav === 'porazen') return;
    k.t -= DT;
    const dx = h.x + h.w / 2 - (k.x + k.w / 2);
    if (k.stav === 'chuze') {
      if (k.x <= k.min) k.smer = 1; else if (k.x >= k.max) k.smer = -1;
      V.posunX(st, k, k.smer * KAPITAN.chuze * DT);
      if (k.t <= 0 && hrdinaZije(st) && Math.abs(dx) < KAPITAN.dosah) {
        k.stav = 'napriah'; k.t = KAPITAN.napriah; k.smer = Math.sign(dx) || k.smer;
        st.udalosti.push({ typ: 'napriah', x: k.x + k.w / 2, y: k.y });
        if (k.uvod !== true) { k.uvod = true; st.udalosti.push({ typ: 'past', druh: 'kapitan', x: k.x, y: k.y }); }
      }
    } else if (k.stav === 'napriah' && k.t <= 0) {
      // hod: bomba dopadne tam, kde hrdina stál
      const x0 = k.x + k.w / 2, y0 = k.y + 4, cil = h.x + h.w / 2, yz = h.y + h.h - 4;
      const vy = (yz - y0 - 0.5 * KAPITAN.g * KAPITAN.let * KAPITAN.let) / KAPITAN.let;
      k.bomby.push({ x: x0 - 2, y: y0, w: 4, h: 4, vx: (cil - x0) / KAPITAN.let, vy, stav: 'leti', t: 0, cil, ycil: h.y + h.h });   // cil = místo dopadu (stín)
      st.udalosti.push({ typ: 'hod', x: x0, y: y0 });
      k.stav = 'chuze'; k.t = Math.max(1.2, KAPITAN.interval - (KAPITAN.zivoty - k.zivoty) * 0.4);
    } else if (k.stav === 'zasah' && k.t <= 0) { k.stav = 'chuze'; k.t = 1.0; }
    if (hrdinaZije(st) && k.stav !== 'porazen' && V.prekryv(h, k)) V.zemri(st, 'kapitan');
  }
  // jádro: dvířka v úrovni hrudi hrdiny na přední (levé) straně automatu
  const jadroObra = o => ({ x: o.smer > 0 ? o.x + o.w - 6 : o.x - 2, y: o.y + o.h - 20, w: 8, h: 12 });
  function krokObra(st, o) {
    const h = st.hrac;
    for (let i = o.vlny.length - 1; i >= 0; i--) {
      const w = o.vlny[i];
      w.x += w.vx * DT;
      if (hrdinaZije(st) && V.prekryv(h, w)) { V.zemri(st, 'obr'); o.vlny.splice(i, 1); continue; }
      if (V.zabijNepratele) V.zabijNepratele(st, w, 'obr');
      if (V.pevna(V.dlazdice(st, Math.floor((w.vx > 0 ? w.x + w.w : w.x) / T), Math.floor((w.y + 1) / T))) || V.mistnostBodu(w.x + w.w / 2, w.y) !== o.mistnost) o.vlny.splice(i, 1);
    }
    if (o.stav === 'porazen') return;
    o.t -= DT;
    if (o.stav === 'ceka' && o.t <= 0) { o.stav = 'buseni'; o.t = OBR.buseni; st.udalosti.push({ typ: 'past', druh: 'obr', x: o.x, y: o.y }); }
    else if (o.stav === 'buseni' && o.t <= 0) {
      o.cyklus++;
      if (o.cyklus % 3 === 0) { o.stav = 'para'; o.t = OBR.para; st.udalosti.push({ typ: 'para', x: o.x, y: o.y + o.h - 16 }); }
      else {
        // úder pěstí do podlahy: rázová vlna doleva po podlaze (nízká – přeskočit)
        o.vlny.push({ x: o.smer > 0 ? o.x + o.w : o.x - 8, y: o.y + o.h - OBR.vlnaH, w: 8, h: OBR.vlnaH, vx: o.smer * OBR.vlna });
        st.udalosti.push({ typ: 'uder_obra', x: o.x, y: o.y + o.h });
        o.t = Math.max(1.2, OBR.buseni - (OBR.zivoty - o.zivoty) * 0.3);
      }
    } else if (o.stav === 'para' && o.t <= 0) { o.stav = 'otevreno'; o.t = OBR.otevreno; }
    else if (o.stav === 'otevreno' && o.t <= 0) { o.stav = 'buseni'; o.t = 1.0; }
    else if (o.stav === 'zasah' && o.t <= 0) { o.stav = 'buseni'; o.t = 1.2; }
    if (hrdinaZije(st) && V.prekryv(h, o)) V.zemri(st, 'obr');
  }
  function otevriMrize(st, o) {
    const rx = Math.floor(o.x / (V.SL * T)) * V.SL, ry = Math.floor(o.y / (V.RA * T)) * V.RA;
    for (let y = ry; y < ry + V.RA; y++) for (let x = rx; x < rx + V.SL; x++) if (st.dlazdice[y * st.sirka + x] === 'G') st.dlazdice[y * st.sirka + x] = 'g';
    st.verze++;
  }

  function porazka(st, o) {
    o.stav = 'porazen';
    for (const p of v(st, 'pistala', o.mistnost)) { p.stav = 'pryc'; st.dlazdice[p.ty * st.sirka + p.tx] = '.'; st.udalosti.push({ typ: 'sut', x: p.x + T / 2, y: p.y + T / 2 }); }
    // mříže v obrazovce se otevřou
    const rx = Math.floor(o.x / (V.SL * T)) * V.SL, ry = Math.floor(o.y / (V.RA * T)) * V.RA;
    for (let y = ry; y < ry + V.RA; y++) for (let x = rx; x < rx + V.SL; x++) if (st.dlazdice[y * st.sirka + x] === 'G') st.dlazdice[y * st.sirka + x] = 'g';
    st.verze++;
    st.body += 1000;
    st.udalosti.push({ typ: 'boss_porazen', x: o.x + o.w / 2, y: o.y, body: 1000 });
  }

  V.HAKY.krok.push(st => {
    for (const o of st.pasti) {
      if (o.mistnost !== st.mistnost) continue;
      if (o.druh === 'varhany') krokVarhan(st, o);
      else if (o.druh === 'obr') krokObra(st, o);
      else if (o.druh === 'kapitan') krokKapitana(st, o);
    }
  });
  // kulka a Velký automat: zraní jen otevřené jádro, jinak se odrazí od pancíře
  V.HAKY.strela.push((st, s) => {
    for (const o of st.pasti) {
      if (o.druh !== 'obr' || o.mistnost !== st.mistnost || o.stav === 'porazen') continue;
      const j = jadroObra(o);
      if (o.stav === 'otevreno' && V.prekryv(s, j)) {
        o.zivoty--; o.stav = 'zasah'; o.t = 0.6;
        st.udalosti.push({ typ: 'zasah_bosse', x: j.x, y: j.y, zbyva: o.zivoty });
        if (o.zivoty <= 0) { o.stav = 'porazen'; otevriMrize(st, o); st.body += 2000; st.udalosti.push({ typ: 'boss_porazen', x: o.x + o.w / 2, y: o.y, body: 2000, kdo: 'obr' }); }
        return true;
      }
      if (V.prekryv(s, o)) { st.udalosti.push({ typ: 'odraz', x: s.x, y: s.y, co: 'pancir' }); return true; }
    }
    return false;
  });
  // kulka a kapitán: štít kryje, jen při napřáhnutí zraní
  V.HAKY.strela.push((st, s) => {
    for (const k of st.pasti) {
      if (k.druh !== 'kapitan' || k.mistnost !== st.mistnost || k.stav === 'porazen' || !V.prekryv(s, k)) continue;
      if (k.stav !== 'napriah') { st.udalosti.push({ typ: 'odraz', x: s.x, y: s.y, co: 'stit' }); return true; }
      k.zivoty--; k.stav = 'zasah'; k.t = KAPITAN.zasah;
      st.udalosti.push({ typ: 'zasah_bosse', x: k.x + k.w / 2, y: k.y, zbyva: k.zivoty });
      if (k.zivoty <= 0) { k.stav = 'porazen'; otevriMrize(st, k); st.body += 1000; st.udalosti.push({ typ: 'boss_porazen', x: k.x + k.w / 2, y: k.y, body: 1000, kdo: 'kapitan' }); }
      return true;
    }
    return false;
  });
  V.HAKY.vybuch.push((st, x, y) => {
    for (const m of st.pasti) {
      if (m.druh !== 'mech' || !m.cely || m.mistnost !== st.mistnost || V.vzdal(m, x, y) > 22) continue;
      m.cely = false;
      st.udalosti.push({ typ: 'mech', x: m.x + m.w / 2, y: m.y });
      const o = v(st, 'varhany', m.mistnost)[0];
      if (!o) continue;
      o.zniceno++;
      if (v(st, 'mech', m.mistnost).every(q => !q.cely) && o.stav !== 'porazen') porazka(st, o);
    }
  });
  V.HAKY.strela.push((st, s) => {
    for (const m of st.pasti) if (m.druh === 'mech' && m.cely && m.mistnost === st.mistnost && V.prekryv(s, m)) {
      st.udalosti.push({ typ: 'odraz', x: s.x, y: s.y });
      return true;   // kulka se od napnuté kůže odrazí
    }
    return false;
  });

  Object.assign(V, { BOSS, VLNA, KAPITAN, OBR, jadroObra });
})(VRANA);
