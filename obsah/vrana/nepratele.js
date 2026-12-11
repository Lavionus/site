/* ============================================================
   Vrána v pasti – nepřátelé (bez DOM, testuje se v node).
   h hlídka (pašerák s kyjem), s střelec (pašerák s puškou),
   n netopýr, c pašerákův pes. Data v st.nepratele (čistá data kvůli
   snímku kontrolního bodu). Pasti zabíjejí i nepřátele (zabijNepratele),
   chodci šlapou na desky / hroty / propadla / prkna (nekdoStoji).
   ============================================================ */
var VRANA = (typeof VRANA !== 'undefined') ? VRANA : (typeof global !== 'undefined' && global.VRANA) || {};
if (typeof global !== 'undefined') global.VRANA = VRANA;

(function (V) {
  'use strict';
  const T = V.T, DT = V.DT;

  const NEPRATELE = {
    hlidka: { nazev: 'Pašerák s kyjem', body: 50, w: 8, h: 20, chodi: true, smrt: 'Pašerák s kyjem. Šel obejít, omráčit holí, nebo zastřelit.' },
    strelec: { nazev: 'Pašerák s puškou', body: 80, w: 8, h: 20, chodi: true, smrt: 'Pašerák s puškou. Vleže by kulka přeletěla.' },
    netopyr: { nazev: 'Netopýr', body: 30, w: 8, h: 6, chodi: false, smrt: 'Netopýr. Spícího šlo nechat spát.' },
    pes: { nazev: 'Pašerákův pes', body: 60, w: 12, h: 10, chodi: true, smrt: 'Pes. Je rychlejší – ale z hrany neskočí.' },
    automat: { nazev: 'Mechanický strážce', body: 120, w: 10, h: 20, chodi: true, smrt: 'Mechanický strážce. Než vyrazí, rozsvítí oči – to je chvíle na skok nebo výstřel.' },
    mnich: { nazev: 'Mnich se svícnem', body: 70, w: 8, h: 20, chodi: true, smrt: 'Mnich se svícnem. Než udeří, napřáhne se – to je chvíle na ústup.' },
  };
  const RYCHLOST = { hlidka: 40, hlidkaPoplach: 70, pes: 90, netopyr: 55, strela: 150 };
  const STRELEC = { dohled: 220, mireni: 0.7, nabijeni: 1.8 };
  const OMRACENI = 1.5;
  const MNICH = { rychlost: 32, dosah: 20, napriah: 0.45, uder: 0.2, oddech: 0.8, mira: 14 };

  // ---------- znaky v mapě ----------
  function novy(st, druh, gx, gy) {
    const d = NEPRATELE[druh];
    const n = { druh, id: st.nepratele.length, x: gx * T + (T - d.w) / 2, y: (gy + 1) * T - d.h, w: d.w, h: d.h,
      vx: 0, vy: 0, smer: -1, stav: 'klid', t: 0, poplach: 0, omracen: 0, strely: [] };
    if (druh === 'netopyr') { n.y = gy * T; n.stav = 'spi'; }
    n.mistnost = V.mistnostBodu(n.x + n.w / 2, n.y + n.h / 2);
    st.nepratele.push(n);
    return '.';
  }
  V.NEPRATELE_ZNAKY = {
    h: (st, gx, gy) => novy(st, 'hlidka', gx, gy),
    s: (st, gx, gy) => novy(st, 'strelec', gx, gy),
    n: (st, gx, gy) => novy(st, 'netopyr', gx, gy),
    c: (st, gx, gy) => novy(st, 'pes', gx, gy),
    m: (st, gx, gy) => novy(st, 'mnich', gx, gy),
    A: (st, gx, gy) => { novy(st, 'automat', gx, gy); st.nepratele[st.nepratele.length - 1].zivoty = 2; return '.'; },
  };

  // ---------- pomocné ----------
  const zivy = n => n.stav !== 'mrtvy' && n.stav !== 'pryc';
  const hrdinaZije = st => st.hrac.mrtvy <= 0 && !st.konec;
  const naObrazovce = (st, n) => n.mistnost === st.mistnost;
  const stred = o => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 });

  // vidí hrdinu? stejná výška (pata ± 12 px), volná dráha ve výšce hrudi, dohled
  function vidi(st, n, dohled) {
    const h = st.hrac;
    if (!hrdinaZije(st) || Math.abs((h.y + h.h) - (n.y + n.h)) > 12) return false;
    const a = stred(n).x, b = stred(h).x;
    if (Math.abs(a - b) > dohled) return false;
    const ty = Math.floor((n.y + n.h - 13) / T);
    for (let tx = Math.floor(Math.min(a, b) / T); tx <= Math.floor(Math.max(a, b) / T); tx++) if (V.pevna(V.dlazdice(st, tx, ty))) return false;
    return true;
  }
  // může chodec udělat krok směrem smer? (stěna, hrana, okraj obrazovky)
  function muze(st, n, smer) {
    const x = smer > 0 ? n.x + n.w + 1 : n.x - 1;
    const tx = Math.floor(x / T), ty0 = Math.floor(n.y / T), ty1 = Math.floor((n.y + n.h - 1) / T), pod = Math.floor((n.y + n.h) / T);
    for (let ty = ty0; ty <= ty1; ty++) if (V.pevna(V.dlazdice(st, tx, ty))) return false;
    const c = V.dlazdice(st, tx, pod);
    if (!V.pevna(c) && !V.nese(st, tx, pod)) return false;                 // hrana
    if (V.mistnostBodu(x, n.y + n.h / 2) !== n.mistnost) return false;     // nevyleze z obrazovky
    return true;
  }
  function chuze(st, n, v) {
    n.vy = Math.min(V.F.maxPad, n.vy + V.F.gravitace * DT);
    V.posunY(st, n, n.vy * DT, false);
    if (!n.naZemi) return;                                               // padá (propadlo, prkno)
    if (v && muze(st, n, Math.sign(v))) V.posunX(st, n, v * DT);
  }
  function zabijNepritele(st, n, pricina) {
    if (!zivy(n)) return false;
    n.stav = 'mrtvy'; n.t = 0.8; n.pricina = pricina; n.strely = [];
    const b = NEPRATELE[n.druh].body;
    st.body += b;
    st.udalosti.push({ typ: 'zabit', druh: n.druh, pricina, x: n.x + n.w / 2, y: n.y, body: b });
    return true;
  }
  // pro pasti: zabij nepřátele v obdélníku (jenChodci = jen ti na zemi, např. voda, hroty)
  V.zabijNepratele = function (st, r, pricina, jenChodci) {
    let n = 0;
    for (const e of st.nepratele) {
      if (!naObrazovce(st, e) || !zivy(e) || (jenChodci && !NEPRATELE[e.druh].chodi) || !V.prekryv(e, r)) continue;
      if (zabijNepritele(st, e, pricina)) n++;
    }
    return n;
  };
  // pro pasti: stojí na dlaždici hrdina nebo chodící nepřítel?
  V.nekdoStoji = function (st, tx, ty) {
    if (hrdinaZije(st) && V.stojiNa(st.hrac, tx, ty)) return true;
    return st.nepratele.some(e => naObrazovce(st, e) && zivy(e) && NEPRATELE[e.druh].chodi && V.stojiNa(e, tx, ty));
  };

  // ---------- chování ----------
  const KROK = {
    hlidka(st, n, h) {
      if (n.omracen > 0) { chuze(st, n, 0); return; }
      n.poplach = Math.max(0, n.poplach - DT);
      if (n.smer === 0) n.smer = -1;
      if (!muze(st, n, n.smer) && n.naZemi) n.smer = -n.smer;            // zeď / hrana → otočka
      chuze(st, n, n.smer * (n.poplach > 0 ? RYCHLOST.hlidkaPoplach : RYCHLOST.hlidka));
    },
    strelec(st, n, h) {
      chuze(st, n, 0);
      if (n.omracen > 0) { n.stav = 'klid'; return; }
      n.t -= DT;
      if (n.stav === 'klid' && vidi(st, n, STRELEC.dohled)) {
        n.smer = Math.sign(stred(h).x - stred(n).x) || n.smer;
        n.stav = 'miri'; n.t = STRELEC.mireni;
        st.udalosti.push({ typ: 'miri', x: n.x + n.w / 2, y: n.y });
      } else if (n.stav === 'miri' && n.t <= 0) {
        const y = n.y + n.h - 13;
        n.strely.push({ x: n.smer > 0 ? n.x + n.w : n.x - 4, y, w: 4, h: 1, vx: n.smer * RYCHLOST.strela });
        n.stav = 'nabiji'; n.t = STRELEC.nabijeni;
        st.udalosti.push({ typ: 'vystrelNepritele', x: n.smer > 0 ? n.x + n.w + 2 : n.x - 2, y, smer: n.smer });
      } else if (n.stav === 'nabiji' && n.t <= 0) n.stav = 'klid';
    },
    netopyr(st, n, h) {
      if (n.stav === 'spi') {
        if (hrdinaZije(st) && Math.hypot(stred(h).x - stred(n).x, stred(h).y - stred(n).y) < 72) { n.stav = 'leti'; st.udalosti.push({ typ: 'probuzeni', x: n.x, y: n.y }); }
        return;
      }
      if (n.omracen > 0) { n.vy = Math.min(V.F.maxPad, n.vy + V.F.gravitace * DT); V.posunY(st, n, n.vy * DT, false); return; }
      n.t += DT;
      // nejdřív slétne do výšky hrudi (kudy letí kulka), pak se blíží vodorovně a vlní se
      const c = stred(n), dx = stred(h).x - c.x, dy = (h.y + 9) - c.y;
      n.vx = Math.abs(dx) > 1 ? Math.sign(dx) * 45 : 0;
      n.vy = Math.max(-RYCHLOST.netopyr, Math.min(RYCHLOST.netopyr, dy * 2.5)) + Math.sin(n.t * 7) * 25;
      n.smer = Math.sign(n.vx) || n.smer;
      const x0 = n.x, y0 = n.y;
      V.posunX(st, n, n.vx * DT);
      V.posunY(st, n, n.vy * DT, true);
      if (V.mistnostBodu(n.x + n.w / 2, n.y + n.h / 2) !== n.mistnost) { n.x = x0; n.y = y0; }
    },
    automat(st, n, h) {
      if (n.omracen > 0) { n.stav = 'klid'; chuze(st, n, 0); return; }
      n.t -= DT;
      if (n.stav === 'klid') {
        if (!muze(st, n, n.smer) && n.naZemi) n.smer = -n.smer;
        if (vidi(st, n, 140) && Math.sign(stred(h).x - stred(n).x) === n.smer) { n.stav = 'natah'; n.t = 0.6; st.udalosti.push({ typ: 'natah', x: n.x + n.w / 2, y: n.y }); chuze(st, n, 0); return; }
        chuze(st, n, n.smer * 28);
      } else if (n.stav === 'natah') { chuze(st, n, 0); if (n.t <= 0) { n.stav = 'vypad'; n.t = 0.8; } }
      else if (n.stav === 'vypad') {
        if (!muze(st, n, n.smer)) { n.stav = 'chlad'; n.t = 1.2; chuze(st, n, 0); return; }
        chuze(st, n, n.smer * 150);
        if (n.t <= 0) { n.stav = 'chlad'; n.t = 1.2; }
      } else if (n.stav === 'chlad') { chuze(st, n, 0); if (n.t <= 0) n.stav = 'klid'; }
    },
    mnich(st, n, h) {
      if (n.omracen > 0) { n.stav = 'klid'; chuze(st, n, 0); return; }
      n.t -= DT;
      if (n.stav === 'klid') {
        if (!muze(st, n, n.smer) && n.naZemi) n.smer = -n.smer;
        // hrdina těsně před ním ve stejné výšce → napřáhne svícen (varování)
        const dx = stred(h).x - stred(n).x;
        if (hrdinaZije(st) && Math.abs(dx) < MNICH.dosah && Math.sign(dx) === n.smer && Math.abs((h.y + h.h) - (n.y + n.h)) < 12) {
          n.stav = 'napriah'; n.t = MNICH.napriah; st.udalosti.push({ typ: 'napriah', x: n.x + n.w / 2, y: n.y });
          chuze(st, n, 0); return;
        }
        chuze(st, n, n.smer * MNICH.rychlost);
      } else if (n.stav === 'napriah') {
        chuze(st, n, 0);
        if (n.t <= 0) { n.stav = 'uder'; n.t = MNICH.uder; st.udalosti.push({ typ: 'uder', x: n.x + n.w / 2 + n.smer * 10, y: n.y + 8 }); }
      } else if (n.stav === 'uder') {
        chuze(st, n, 0);
        const r = { x: n.smer > 0 ? n.x + n.w : n.x - MNICH.mira, y: n.y + 2, w: MNICH.mira, h: 16 };
        if (hrdinaZije(st) && V.prekryv(h, r)) V.zemri(st, 'mnich');
        if (n.t <= 0) { n.stav = 'oddech'; n.t = MNICH.oddech; }
      } else if (n.stav === 'oddech') { chuze(st, n, 0); if (n.t <= 0) n.stav = 'klid'; }
    },
    pes(st, n, h) {
      if (n.omracen > 0) { chuze(st, n, 0); return; }
      if (n.stav === 'klid') {
        chuze(st, n, 0);
        if (vidi(st, n, 160)) { n.stav = 'vrci'; n.t = 0.5; n.smer = Math.sign(stred(h).x - stred(n).x) || n.smer; st.udalosti.push({ typ: 'vrceni', x: n.x + n.w / 2, y: n.y }); }
        return;
      }
      if (n.stav === 'vrci') { chuze(st, n, 0); n.t -= DT; if (n.t <= 0) n.stav = 'honi'; return; }
      // honí: za hrdinou, na hraně se zastaví
      const dx = stred(h).x - stred(n).x;
      if (Math.abs(dx) > 2) n.smer = Math.sign(dx);
      chuze(st, n, Math.abs(dx) > 2 ? n.smer * RYCHLOST.pes : 0);
    },
  };

  function krokStrelNepritele(st, n, h) {
    for (let i = n.strely.length - 1; i >= 0; i--) {
      const s = n.strely[i];
      s.x += s.vx * DT;
      if (hrdinaZije(st) && V.prekryv(h, s)) { V.zemri(st, 'strelec'); n.strely.splice(i, 1); continue; }
      const tx = Math.floor((s.vx > 0 ? s.x + s.w : s.x) / T);
      if (V.pevna(V.dlazdice(st, tx, Math.floor(s.y / T))) || V.mistnostBodu(s.x, s.y) !== n.mistnost) {
        st.udalosti.push({ typ: 'zasah', x: s.vx > 0 ? tx * T : (tx + 1) * T, y: s.y, co: 'kulka' });
        n.strely.splice(i, 1);
      }
    }
  }

  // bodáky v zemi zabijí i nepřítele, který do nich spadne
  function naBodacich(st, n) {
    const tx0 = Math.floor(n.x / T), tx1 = V.kon(n.x + n.w), ty = V.kon(n.y + n.h);
    for (let tx = tx0; tx <= tx1; tx++) if (V.dlazdice(st, tx, ty) === '^' && n.y + n.h > ty * T + 3) return true;
    return false;
  }

  // ---------- háky jádra ----------
  V.HAKY.krok.push(st => {
    const h = st.hrac;
    for (const n of st.nepratele) {
      if (!naObrazovce(st, n) || n.stav === 'pryc') continue;
      if (n.stav === 'mrtvy') {      // padá k zemi a zmizí
        n.t -= DT; n.vy = Math.min(V.F.maxPad, n.vy + V.F.gravitace * DT); V.posunY(st, n, n.vy * DT, false);
        if (n.t <= 0) n.stav = 'pryc';
        continue;
      }
      n.omracen = Math.max(0, n.omracen - DT);
      KROK[n.druh](st, n, h);
      krokStrelNepritele(st, n, h);
      if (NEPRATELE[n.druh].chodi && naBodacich(st, n)) { zabijNepritele(st, n, 'bodaky'); continue; }
      if (V.vMracich(st, n)) { zabijNepritele(st, n, 'pad'); continue; }
      if (n.omracen <= 0 && hrdinaZije(st) && V.prekryv(h, n)) V.zemri(st, n.druh);
    }
  });
  // střela hrdiny: jeden zásah = konec
  V.HAKY.strela.push((st, s) => {
    for (const n of st.nepratele) {
      if (!naObrazovce(st, n) || !zivy(n)) continue;
      const cil = n.druh === 'netopyr' ? { x: n.x, y: n.y - 3, w: n.w, h: n.h + 6 } : n;   // vlnící se netopýr: tolerance
      if (V.prekryv(s, cil)) {
        if (n.zivoty > 1) { n.zivoty--; st.udalosti.push({ typ: 'zasah', x: s.x, y: s.y, co: 'kov' }); return true; }   // strážce vydrží dvě kulky
        zabijNepritele(st, n, 'strela'); return true;
      }
    }
    return false;
  });
  // výbuch
  V.HAKY.vybuch.push((st, x, y) => {
    for (const n of st.nepratele) if (naObrazovce(st, n) && zivy(n) && V.vzdal(n, x, y) <= 24) zabijNepritele(st, n, 'vybuch');
  });
  // hůl: omráčí
  V.HAKY.hul.unshift((st, o) => {
    for (const n of st.nepratele) {
      if (!naObrazovce(st, n) || !zivy(n) || !V.prekryv(o, n)) continue;
      n.omracen = OMRACENI; n.vy = 0;
      if (n.druh === 'netopyr' && n.stav === 'spi') n.stav = 'leti';
      if (n.druh === 'strelec') { n.stav = 'klid'; }
      st.udalosti.push({ typ: 'omraceni', druh: n.druh, x: n.x + n.w / 2, y: n.y });
      return true;
    }
    return false;
  });
  // hluk (výstřel, výbuch): netopýři a pes se probudí, hlídka se otočí za zvukem a zrychlí
  V.HAKY.hluk.push((st, x, y) => {
    for (const n of st.nepratele) {
      if (!naObrazovce(st, n) || !zivy(n)) continue;
      if (n.druh === 'netopyr' && n.stav === 'spi') { n.stav = 'leti'; st.udalosti.push({ typ: 'probuzeni', x: n.x, y: n.y }); }
      else if (n.druh === 'pes' && n.stav === 'klid') { n.stav = 'vrci'; n.t = 0.5; st.udalosti.push({ typ: 'vrceni', x: n.x + n.w / 2, y: n.y }); }
      else if (n.druh === 'hlidka' || (n.druh === 'mnich' && n.stav === 'klid')) { n.smer = Math.sign(x - stred(n).x) || n.smer; n.poplach = 2.5; }
    }
  });

  Object.assign(V, { NEPRATELE, RYCHLOST_NEPRATEL: RYCHLOST, STRELEC, OMRACENI, MNICH, zabijNepritele, vidiHrdinu: vidi });
})(VRANA);
