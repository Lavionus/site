/* ============================================================
   Vrána v pasti – pasti (bez DOM, testuje se v node).
   Každá past: znak v mapě → objekt v st.pasti (čistá data, kvůli
   snímku kontrolního bodu), krok, reakce na hůl / střelu / výbuch.
   Zásada: každá past má viditelnou nápovědu (popis v PASTI.*.poznas,
   kresba v ui.js) a jde vyřešit (PASTI.*.reseni).
   ============================================================ */
var VRANA = (typeof VRANA !== 'undefined') ? VRANA : (typeof global !== 'undefined' && global.VRANA) || {};
if (typeof global !== 'undefined') global.VRANA = VRANA;

(function (V) {
  'use strict';
  const T = V.T, DT = V.DT;

  // ---------- popisy pro deník a hlášky ----------
  const PASTI = {
    sipy: { nazev: 'Šípy ze zdi', poznas: 'Tmavá díra ve zdi ve výšce hrudi a vyvýšená deska v podlaze.', reseni: 'Desku přeskoč. Když šlápneš, lehni si – šíp letí nad ležícím.', smrt: 'Šíp ze zdi. Ta díra nebyla na ozdobu.' },
    hroty: { nazev: 'Vysouvací hroty', poznas: 'Řada drobných dírek v kamenné podlaze.', reseni: 'Krátkou řadu přeběhni nebo přeskoč. Do dlouhé šťouchni holí a projdi, než se hroty znovu nabijí.', smrt: 'Hroty z podlahy. Ty dírky v kameni…' },
    propadlo: { nazev: 'Propadlo', poznas: 'Dlaždice jiné barvy s rovnou rýhou kolem.', reseni: 'Šťouchni do ní holí – otevře se a zůstane otevřená. Pak přeskoč.', smrt: 'Propadlo. Ta dlaždice byla jiná.' },
    kamen: { nazev: 'Padající kámen', poznas: 'Prasklina ve stropě a sypající se prach.', reseni: 'Když se ze stropu sype prach, zastav – kámen spadne před tebe. Pak ho přeskoč. Nízko visící kámen jde i sestřelit.', smrt: 'Kámen ze stropu. Prasklina nelhala.' },
    balvan: { nazev: 'Valící se balvan', poznas: 'Velký balvan na vyvýšeném místě a deska v podlaze.', reseni: 'Po šlápnutí uteč na žebřík nebo do nízké chodby. Zastavený balvan odstřelíš dynamitem.', smrt: 'Balvan. Byl rychlejší.' },
    drtic: { nazev: 'Drtič', poznas: 'Kamenný blok na řetězu, rýhy v podlaze pod ním, pravidelné dunění.', reseni: 'Počkej, až vyjede nahoru, a proběhni.', smrt: 'Drtič. Chce to rytmus.' },
    kyvadlo: { nazev: 'Kyvadlo', poznas: 'Je vidět – ostří na řetězu se houpe.', reseni: 'Vyrazit, když se ostří vzdaluje.', smrt: 'Kyvadlo. Počkej, až se vrací.' },
    mriz: { nazev: 'Padající mříž', poznas: 'Hroty mříže vykukují u stropu, v podlaze deska.', reseni: 'Desku přeskoč. Zavřenou mříž zvedne páka.', smrt: 'Mříž. Hroty nahoře byly vidět.' },
    voda: { nazev: 'Zatopení', poznas: 'Zelená stopa vody na zdech – až sem voda stoupá. V podlaze deska.', reseni: 'Vylez nad stopu vody a počkej, až opadne.', smrt: 'Utonul. Stopa na zdi ukazovala, kam až voda stoupá.' },
    plyn: { nazev: 'Jedovatý plyn', poznas: 'Průduch v podlaze se zelenými skvrnami kolem, občas zasyčí.', reseni: 'Když zasyčí, ustup. Počkej, až se mrak rozplyne, a hned projdi – chvíli se nabíjí.', smrt: 'Plyn. Zelené skvrny kolem průduchu.' },
    vozik: { nazev: 'Rozjetý vozík', poznas: 'Koleje vedoucí k tobě a deska v podlaze.', reseni: 'Po šlápnutí uteč z kolejí – na žebřík, na římsu, přeskoč ho.', smrt: 'Vozík. Koleje vedly přímo k tobě.' },
    zaval: { nazev: 'Řítící se štola', poznas: 'Praskání a padající kamínky za zády hned, jak vstoupíš do štoly.', reseni: 'Utíkej a nezastavuj se – zával je pomalejší než ty. Překážky přeskakuj v běhu.', smrt: 'Zával. Kdo zastaví, toho štola dožene.' },
    vitr: { nazev: 'Poryv větru', poznas: 'Praporek se zatřepetá a vzduchem letí proužky – za chvíli zafouká.', reseni: 'Když se praporek rozvlní, lehni si – vleže tě vítr neodfoukne. Propasti přeskakuj mezi poryvy.', smrt: 'Poryv tě odfoukl do mraků. Vleže by tě nechal.' },
    vrtule: { nazev: 'Vrtule', poznas: 'Kovové listy v průchodu; před zastavením zpomalí, před rozběhem zahučí.', reseni: 'Počkej, až se zastaví, a hned proběhni – stojí jen chvíli.', smrt: 'Vrtule. Projít se dalo, až stála.' },
    kolo: { nazev: 'Ozubené kolo', poznas: 'Rýha v podlaze, po které kolo jezdí sem a tam, a jeho hučení.', reseni: 'Přeskoč ho, když se blíží – je nízké. Nestůj v rýze.', smrt: 'Ozubené kolo. Bylo nízké – stačilo skočit.' },
    most: { nazev: 'Shnilý most', poznas: 'Tmavá, prohnutá prkna.', reseni: 'Přeběhni a nezastavuj se.', smrt: 'Shnilé prkno. Mělo se přeběhnout.' },
  };
  const NA_DESKU = ['sipy', 'balvan', 'vozik', 'mriz', 'voda'];   // co spouští deska ve stejné obrazovce

  // pevné dlaždice pastí: S vrhač šípů, v podlaha s hroty, ~ propadlo, O průduch, _ deska; - shnilé prkno nese shora
  for (const c of 'Sv~O_') V.PEVNE.add(c);
  V.NESE.add('-');

  // ---------- pomocné ----------
  const prekryv = V.prekryv;
  function nova(st, druh, o) {
    const p = Object.assign({ druh, id: st.pasti.length }, o);
    p.mistnost = V.mistnostBodu(p.x + 1, p.y + 1);
    st.pasti.push(p);
    return p;
  }
  const hlas = (st, druh, x, y) => st.udalosti.push({ typ: 'past', druh, x, y });
  const zabij = (st, druh) => V.zemri(st, druh);
  // nepřátelé (nepratele.js): kdo stojí na dlaždici, zabití nepřátel v obdélníku
  const stoji = (st, tx, ty) => V.nekdoStoji ? V.nekdoStoji(st, tx, ty) : (hrdinaZije(st) && V.stojiNa(st.hrac, tx, ty));
  // stojí někdo těžištěm nad dlaždicí? (propadlo: musí na něj vstoupit celou vahou)
  const stojiStred = (st, tx, ty) => {
    const nad = o => !o.leze && Math.abs(o.y + o.h - ty * T) < 0.01 && o.x + o.w / 2 >= tx * T && o.x + o.w / 2 < tx * T + T;
    if (hrdinaZije(st) && nad(st.hrac)) return true;
    return (st.nepratele || []).some(e => e.mistnost === st.mistnost && e.stav !== 'mrtvy' && e.stav !== 'pryc' && e.druh !== 'netopyr' && nad(e));
  };
  const zabijN = (st, r, druh, jenChodci) => V.zabijNepratele ? V.zabijNepratele(st, r, druh, jenChodci) : 0;
  const naObrazovce = (st, p) => p.mistnost === st.mistnost;
  const hrdinaZije = st => st.hrac.mrtvy <= 0 && !st.konec;
  function setDl(st, tx, ty, c) { st.dlazdice[ty * st.sirka + tx] = c; st.verze++; }
  // souvislá řada stejných pastí v řádku (hroty, propadla)
  function skupina(st, p) {
    const vse = st.pasti.filter(q => q.druh === p.druh && q.ty === p.ty);
    const ids = new Set([p.id]);
    let x = p.tx;
    while (vse.some(q => q.tx === x - 1)) { x--; ids.add(vse.find(q => q.tx === x).id); }
    x = p.tx;
    while (vse.some(q => q.tx === x + 1)) { x++; ids.add(vse.find(q => q.tx === x).id); }
    return st.pasti.filter(q => ids.has(q.id));
  }
  // posun valícího se tělesa; vrací true při nárazu do stěny
  function val(st, p) {
    p.vy = Math.min(V.F.maxPad, (p.vy || 0) + V.F.gravitace * DT);
    V.posunY(st, p, p.vy * DT, false);
    return V.posunX(st, p, p.vx * DT);
  }

  // ---------- znaky v mapě ----------
  const Z = V.PASTI_ZNAKY = {};
  Z._ = (st, gx, gy) => { nova(st, 'deska', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, dole: false }); return '_'; };
  Z.S = (st, gx, gy) => { nova(st, 'sipy', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, smer: 0, nabito: 0, sipy: [] }); return 'S'; };
  Z.v = (st, gx, gy) => { nova(st, 'hroty', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, stav: 'klid', t: 0 }); return 'v'; };
  Z['~'] = (st, gx, gy) => { nova(st, 'propadlo', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, t: -1, otevreno: false }); return '~'; };
  Z.K = (st, gx, gy) => { nova(st, 'kamen', { x: gx * T + 1, y: gy * T, w: T - 2, h: T - 1, stav: 'visi', t: 0, vy: 0, D: null }); return '.'; };
  Z.B = (st, gx, gy) => { nova(st, 'balvan', { x: gx * T, y: gy * T, w: 2 * T, h: 2 * T, stav: 'klid', vx: 0, vy: 0 }); return '.'; };
  Z.R = (st, gx, gy) => { nova(st, 'vozik', { x: gx * T, y: gy * T + T - 10, w: 2 * T, h: 10, stav: 'klid', vx: 0, vy: 0 }); return '.'; };
  Z.D = (st, gx, gy) => { nova(st, 'drtic', { x: gx * T, y0: gy * T, y: gy * T, w: 2 * T, h: 12, dno: null, stav: 'nahore', t: 0.5 + (gx % 3) * 0.45 }); return '.'; };
  // Y = závěs kyvadla (na trámu, ~7 dlaždic nad podlahou; řetěz ke stropu jen kresba)
  Z.Y = (st, gx, gy) => { nova(st, 'kyvadlo', { x: gx * T, y: gy * T, w: T, h: T, ax: gx * T + T / 2, ay: gy * T, L: null, faze: gx * 0.37, videno: false, bx: 0, by: 0 }); return '.'; };
  Z.M = (st, gx, gy) => { nova(st, 'mriz', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, stav: 'nahore', spodek: gy * T + 3, vy: 0 }); return '.'; };
  Z.w = (st, gx, gy) => { nova(st, 'voda', { x: gx * T, y: gy * T, w: T, h: T, max: gy * T, stav: 'klid', t: 0, hladina: null, dno: null, podVodou: 0 }); return '.'; };
  Z.O = (st, gx, gy) => { nova(st, 'plyn', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, stav: 'klid', t: 0, mrak: 0, dych: 0 }); return 'O'; };
  // W = praporek: fouká přes celou obrazovku směrem od praporku (praporek vlevo = fouká doprava)
  Z.W = (st, gx, gy) => { nova(st, 'vitr', { x: gx * T, y: gy * T, w: T, h: T, smer: (gx % V.SL) < V.SL / 2 ? 1 : -1, stav: 'klid', t: 1.5 + (gx % 3) * 0.5 }); return '.'; };
  // F = vrtule (střed v dlaždici; listy ~9 px)
  Z.F = (st, gx, gy) => { nova(st, 'vrtule', { x: gx * T, y: gy * T, w: T, h: T, cx: gx * T + T / 2, cy: gy * T + T / 2, r: 9, stav: 'toci', t: 1.6 + (gx % 4) * 0.4, uhel: 0, otacky: 1, videno: false }); return '.'; };
  // J = ozubené kolo: jezdí v rýze podlahy mezi svým místem a zarážkou k ve stejném řádku
  Z.J = (st, gx, gy) => { nova(st, 'kolo', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, cx: gx * T + T / 2, cy: (gy + 1) * T, r: 7, min: null, max: null, smer: 1, uhel: 0, videno: false }); return '.'; };
  Z.Z = (st, gx, gy) => { nova(st, 'zaval', { x: gx * T, y: gy * T, w: T, h: T, stav: 'ceka', fx: 0, smer: 0 }); return '.'; };
  Z['-'] = (st, gx, gy) => { nova(st, 'most', { tx: gx, ty: gy, x: gx * T, y: gy * T, w: T, h: T, t: -1, pryc: false }); return '-'; };

  // ---------- spouštění ----------
  function spustDeskou(st, mistnost) {
    for (const p of st.pasti) if (p.mistnost === mistnost && NA_DESKU.includes(p.druh)) SPUST[p.druh](st, p);
  }
  const SPUST = {
    sipy(st, p) {
      if (p.nabito > 0) return;
      if (!p.smer) p.smer = V.pevna(V.dlazdice(st, p.tx + 1, p.ty)) ? -1 : 1;
      p.sipy.push({ x: p.smer > 0 ? p.x + T : p.x - 6, y: p.y + 4, w: 6, h: 1, vx: p.smer * 200 });
      p.nabito = 1.0;
      hlas(st, 'sipy', p.x + T / 2, p.y + 4);
    },
    balvan(st, p) {
      if (p.stav !== 'klid') return;
      const h = st.hrac;
      p.stav = 'vali'; p.vx = (h.x + h.w / 2 >= p.x + p.w / 2 ? 1 : -1) * 95;
      hlas(st, 'balvan', p.x + T, p.y + T);
    },
    vozik(st, p) {
      if (p.stav !== 'klid') return;
      const h = st.hrac;
      p.stav = 'jede'; p.vx = (h.x + h.w / 2 >= p.x + p.w / 2 ? 1 : -1) * 120;
      hlas(st, 'vozik', p.x + T, p.y);
    },
    mriz(st, p) {
      if (p.stav !== 'nahore') return;
      p.stav = 'pada'; p.vy = 60;
      hlas(st, 'mriz', p.x + T / 2, p.y);
    },
    voda(st, p) {
      if (p.stav !== 'klid') return;
      p.stav = 'stoupa';
      hlas(st, 'voda', p.x, p.max);
    },
    hroty(st, p) {
      for (const q of skupina(st, p)) if (q.stav === 'klid') { q.stav = 'tres'; q.t = 0.4; }
    },
    propadlo(st, p) {
      for (const q of skupina(st, p)) if (!q.otevreno && q.t < 0) q.t = 0.12;
    },
    plyn(st, p) { if (p.stav === 'klid') { p.stav = 'tres'; p.t = 0.35; } },
  };

  // ---------- krok pastí (jen v obrazovce s hrdinou) ----------
  const KROK = {
    deska(st, p, h) {
      const dole = stoji(st, p.tx, p.ty);
      if (dole && !p.dole) { p.dole = true; st.udalosti.push({ typ: 'deska', x: p.x + T / 2, y: p.y }); spustDeskou(st, p.mistnost); }
      else if (!dole) p.dole = false;
    },
    sipy(st, p, h) {
      p.nabito = Math.max(0, p.nabito - DT);
      for (let i = p.sipy.length - 1; i >= 0; i--) {
        const s = p.sipy[i];
        s.x += s.vx * DT;
        if (hrdinaZije(st) && prekryv(h, s)) { zabij(st, 'sipy'); p.sipy.splice(i, 1); continue; }
        if (zabijN(st, s, 'sipy')) { p.sipy.splice(i, 1); continue; }
        const tx = Math.floor((s.vx > 0 ? s.x + s.w : s.x) / T);
        if (V.pevna(V.dlazdice(st, tx, Math.floor(s.y / T))) || V.mistnostBodu(s.x, s.y) !== p.mistnost) {
          st.udalosti.push({ typ: 'zasah', x: s.vx > 0 ? tx * T : (tx + 1) * T, y: s.y, co: 'sip' });
          p.sipy.splice(i, 1);
        }
      }
    },
    hroty(st, p, h) {
      if (p.stav === 'klid') { if (stoji(st, p.tx, p.ty)) SPUST.hroty(st, p); return; }
      p.t -= DT;
      if (p.stav === 'tres' && p.t <= 0) { p.stav = 'venku'; p.t = 1.0; hlas(st, 'hroty', p.x + T / 2, p.y); }
      else if (p.stav === 'venku') {
        const r = { x: p.x + 1, y: p.y - 7, w: T - 2, h: 7 };
        if (hrdinaZije(st) && prekryv(h, r)) zabij(st, 'hroty');
        zabijN(st, r, 'hroty', true);
        if (p.t <= 0) { p.stav = 'zpet'; p.t = 1.2; }
      } else if (p.stav === 'zpet' && p.t <= 0) p.stav = 'klid';
    },
    propadlo(st, p, h) {
      if (p.otevreno) return;
      if (p.t < 0) { if (stojiStred(st, p.tx, p.ty)) SPUST.propadlo(st, p); return; }
      p.t -= DT;
      if (p.t <= 0) { p.otevreno = true; setDl(st, p.tx, p.ty, '.'); hlas(st, 'propadlo', p.x + T / 2, p.y); }
    },
    kamen(st, p, h) {
      if (p.stav === 'pryc') return;
      if (p.stav === 'visi') {
        if (p.D == null) {
          // předstih: jdoucí hrdina dorazí pod kámen právě ve chvíli, kdy kámen doletí do výšky hlavy
          let ty = Math.floor((p.y + p.h) / T);
          while (ty < st.vyska && !V.pevna(V.dlazdice(st, Math.floor((p.x + p.w / 2) / T), ty))) ty++;
          const draha = Math.max(0, ty * T - V.HRAC.h - (p.y + p.h));
          p.D = V.F.chuze * (0.35 + Math.sqrt(2 * draha / V.F.gravitace));
        }
        const dx = p.x + p.w / 2 - (h.x + h.w / 2);
        const blizi = Math.abs(dx) < 6 || (Math.abs(dx) <= p.D && Math.sign(h.vx) === Math.sign(dx) && Math.abs(h.vx) > 1);
        if (hrdinaZije(st) && blizi && h.y > p.y) { p.stav = 'tres'; p.t = 0.35; st.udalosti.push({ typ: 'prach', x: p.x + p.w / 2, y: p.y + p.h }); }
        return;
      }
      if (p.stav === 'tres') { p.t -= DT; if (p.t <= 0) { p.stav = 'pada'; hlas(st, 'kamen', p.x + p.w / 2, p.y); } return; }
      // padá
      p.vy = Math.min(V.F.maxPad, p.vy + V.F.gravitace * DT);
      if (hrdinaZije(st) && prekryv(h, p)) zabij(st, 'kamen');
      zabijN(st, p, 'kamen');
      V.posunY(st, p, p.vy * DT, false);
      if (p.naZemi) {
        p.stav = 'pryc';
        const tx = Math.floor((p.x + p.w / 2) / T), ty = Math.floor((p.y + p.h - 1) / T);
        if (V.dlazdice(st, tx, ty) === '.' && !prekryv(h, { x: tx * T, y: ty * T, w: T, h: T })) setDl(st, tx, ty, 'X');
        st.udalosti.push({ typ: 'sut', x: p.x + p.w / 2, y: p.y + p.h });
      }
    },
    balvan(st, p, h) {
      if (p.stav === 'klid' && hrdinaZije(st) && prekryv(h, p)) {   // ležící balvan je překážka (přeskočit ano, projít ne)
        if (h.x + h.w / 2 < p.x + p.w / 2) h.x = p.x - h.w; else h.x = p.x + p.w;
        h.vx = 0;
      }
      if (p.stav !== 'vali') return;
      if (hrdinaZije(st) && prekryv(h, p)) zabij(st, 'balvan');
      zabijN(st, p, 'balvan');
      const naraz = val(st, p);
      if (naraz || V.mistnostBodu(p.x + p.w / 2, p.y + p.h / 2) !== p.mistnost) {
        p.stav = 'stoji';
        // zastavený balvan = 2 × 2 křehké skály (jde odstřelit)
        const tx = Math.round(p.x / T), ty = Math.round(p.y / T);
        for (let y = ty; y < ty + 2; y++) for (let x = tx; x < tx + 2; x++)
          if (V.dlazdice(st, x, y) === '.' && !prekryv(h, { x: x * T, y: y * T, w: T, h: T })) setDl(st, x, y, 'X');
        p.stav = 'pryc';
        st.udalosti.push({ typ: 'naraz', x: p.x + p.w / 2, y: p.y + p.h });
      }
    },
    vozik(st, p, h) {
      if (p.stav !== 'jede') return;
      if (hrdinaZije(st) && prekryv(h, p)) zabij(st, 'vozik');
      zabijN(st, p, 'vozik');
      if (val(st, p) || V.mistnostBodu(p.x + p.w / 2, p.y + p.h / 2) !== p.mistnost) {
        p.stav = 'stoji'; p.vx = 0;
        st.udalosti.push({ typ: 'naraz', x: p.x + p.w / 2, y: p.y + p.h });
      }
    },
    drtic(st, p, h) {
      if (p.dno === null) {    // spodní poloha = podlaha pod drtičem
        let ty = Math.floor(p.y0 / T) + 1;
        while (ty < st.vyska && !V.pevna(V.dlazdice(st, Math.floor(p.x / T), ty))) ty++;
        p.dno = ty * T - p.h;
      }
      if (!p.videno && Math.abs(h.x - p.x) < 64) { p.videno = true; hlas(st, 'drtic', p.x + T, p.y); }
      p.t -= DT;
      if (p.stav === 'nahore' && p.t <= 0) p.stav = 'dolu';
      else if (p.stav === 'dolu') {
        p.y = Math.min(p.dno, p.y + 380 * DT);
        if (p.y >= p.dno) { p.stav = 'dole'; p.t = 0.6; st.udalosti.push({ typ: 'buch', x: p.x + p.w / 2, y: p.dno + p.h }); }
      } else if (p.stav === 'dole' && p.t <= 0) p.stav = 'nahoru';
      else if (p.stav === 'nahoru') {
        p.y = Math.max(p.y0, p.y - 45 * DT);
        if (p.y <= p.y0) { p.stav = 'nahore'; p.t = 1.4; }
      }
      if (p.stav === 'dolu' || (p.stav === 'dole' && p.t > 0.5)) zabijN(st, p, 'drtic');
      if (!hrdinaZije(st) || !prekryv(h, p)) return;
      if (p.stav === 'dolu' || (p.stav === 'dole' && p.t > 0.5)) { zabij(st, 'drtic'); return; }
      // stojící drtič je jako zeď: hrdinu vytlačí stranou
      if (h.x + h.w / 2 < p.x + p.w / 2) h.x = p.x - h.w; else h.x = p.x + p.w;
      h.vx = 0;
    },
    kyvadlo(st, p, h) {
      if (p.L === null) {
        let ty = Math.floor(p.ay / T) + 1;
        while (ty < st.vyska && !V.pevna(V.dlazdice(st, Math.floor(p.ax / T), ty))) ty++;
        // Y = závěs na trámu asi 7 dlaždic nad podlahou: krátké rameno, nejnižší bod ostří ve výšce hrudi
        p.L = Math.max(16, ty * T - 14 - p.ay);
      }
      const u = 1.25 * Math.sin(st.cas * 2 * Math.PI / 2.8 + p.faze);
      p.bx = p.ax + p.L * Math.sin(u); p.by = p.ay + p.L * Math.cos(u);
      if (!p.videno && Math.abs(h.x - p.ax) < 64) { p.videno = true; hlas(st, 'kyvadlo', p.ax, p.ay); }
      if (hrdinaZije(st) && V.vzdal(h, p.bx, p.by) < 4) zabij(st, 'kyvadlo');
      zabijN(st, { x: p.bx - 4, y: p.by - 4, w: 8, h: 8 }, 'kyvadlo');
    },
    mriz(st, p, h) {
      if (p.stav !== 'pada') return;
      p.vy += 900 * DT;
      const novy = p.spodek + p.vy * DT;
      const ty = Math.floor((novy - 0.01) / T);
      const tel = { x: p.x, y: p.ty * T, w: T, h: novy - p.ty * T };
      if (hrdinaZije(st) && prekryv(h, tel)) zabij(st, 'mriz');
      zabijN(st, tel, 'mriz');
      if (V.pevna(V.dlazdice(st, p.tx, ty)) || ty >= st.vyska) {
        // dopadla: vyplnit mříží až k podlaze
        for (let y = p.ty; y < ty; y++) if (V.dlazdice(st, p.tx, y) === '.') setDl(st, p.tx, y, 'G');
        p.stav = 'dole';
        st.udalosti.push({ typ: 'buch', x: p.x + T / 2, y: ty * T });
        return;
      }
      p.spodek = novy;
    },
    voda(st, p, h) {
      if (p.dno === null) { p.dno = (Math.floor(p.y / (V.RA * T)) + 1) * V.RA * T; p.hladina = p.dno; }
      if (p.stav === 'stoupa') { p.hladina = Math.max(p.max, p.hladina - 12 * DT); if (p.hladina <= p.max) { p.stav = 'drzi'; p.t = 4; } }
      else if (p.stav === 'drzi') { p.t -= DT; if (p.t <= 0) p.stav = 'klesa'; }
      else if (p.stav === 'klesa') { p.hladina = Math.min(p.dno, p.hladina + 12 * DT); if (p.hladina >= p.dno) p.stav = 'klid'; }
      if (p.hladina < p.dno) zabijN(st, { x: (Math.floor(p.x / (V.SL * T))) * V.SL * T, y: p.hladina + 20, w: V.SL * T, h: p.dno }, 'voda', true);
      if (!hrdinaZije(st)) return;
      if (h.y > p.hladina) { p.podVodou += DT; if (p.podVodou >= 2.0) { p.podVodou = 0; zabij(st, 'voda'); } }
      else p.podVodou = 0;
    },
    plyn(st, p, h) {
      const cx = p.x + T / 2;
      if (p.stav === 'klid') {
        if (hrdinaZije(st) && Math.abs(h.x + h.w / 2 - cx) < 36 && h.y + h.h <= p.y && h.y + h.h > p.y - 3 * T) SPUST.plyn(st, p);
        return;
      }
      p.t -= DT;
      if (p.stav === 'tres' && p.t <= 0) { p.stav = 'syci'; p.t = 2.6; hlas(st, 'plyn', cx, p.y); }
      else if (p.stav === 'syci') {
        p.mrak = Math.min(1, p.mrak + DT / 0.3);
        if (p.mrak >= 0.6) zabijN(st, mrak(p), 'plyn');
        if (hrdinaZije(st) && prekryv(h, mrak(p))) { p.dych += DT; if (p.dych >= 0.3) { p.dych = 0; zabij(st, 'plyn'); } }
        else p.dych = Math.max(0, p.dych - DT);
        if (p.t <= 0) { p.stav = 'mizi'; p.t = 0.6; }
      } else if (p.stav === 'mizi') { p.mrak = Math.max(0, p.t / 0.6); if (p.t <= 0) { p.stav = 'zpet'; p.t = 2.5; p.mrak = 0; p.dych = 0; } }
      else if (p.stav === 'zpet' && p.t <= 0) p.stav = 'klid';
    },
    vitr(st, p, h) {
      p.t -= DT;
      if (p.stav === 'klid' && p.t <= 0) { p.stav = 'varuje'; p.t = 0.9; st.udalosti.push({ typ: 'varovani_vitr', x: p.x, y: p.y }); }
      else if (p.stav === 'varuje' && p.t <= 0) { p.stav = 'fouka'; p.t = 1.6; hlas(st, 'vitr', p.x, p.y); }
      else if (p.stav === 'fouka') {
        // tlačí stojícího i skákajícího (ne ležícího ani na žebříku)
        if (hrdinaZije(st) && !h.plazi && !h.leze) V.posunX(st, h, p.smer * 58 * DT);
        if (p.t <= 0) { p.stav = 'klid'; p.t = 3.2; }
      }
    },
    vrtule(st, p, h) {
      p.t -= DT;
      if (p.stav === 'toci') { p.otacky = Math.min(1, p.otacky + DT * 2); if (p.t <= 0.5) p.otacky = Math.max(0.15, p.t / 0.5); if (p.t <= 0) { p.stav = 'stoji'; p.t = 1.4; p.otacky = 0; } }
      else if (p.stav === 'stoji' && p.t <= 0) { p.stav = 'toci'; p.t = 2.4; p.otacky = 0.2; st.udalosti.push({ typ: 'rozbeh', x: p.cx, y: p.cy }); }
      p.uhel += p.otacky * 20 * DT;
      if (!p.videno && Math.abs(h.x - p.cx) < 80) { p.videno = true; hlas(st, 'vrtule', p.cx, p.cy); }
      if (p.stav === 'toci' && p.otacky > 0.12) {
        const r = { x: p.cx - p.r, y: p.cy - p.r, w: 2 * p.r, h: 2 * p.r };
        if (hrdinaZije(st) && V.vzdal(h, p.cx, p.cy) < p.r) zabij(st, 'vrtule');
        zabijN(st, r, 'vrtule');
      }
    },
    kolo(st, p, h) {
      if (p.min === null) {     // rozsah: k zarážce k ve stejném řádku (zarážky jádro už smazalo → hledá se v definici)
        p.min = p.cx; p.max = p.cx;
        const zar = (st.zarazky || []).filter(z => z.ty === p.ty);
        for (const z of zar) { const x = z.tx * T + T / 2; if (x < p.min) p.min = x; if (x > p.max) p.max = x; }
      }
      if (p.min === p.max) return;
      p.cx += p.smer * 50 * DT; p.uhel += p.smer * 50 * DT / p.r;
      if (p.cx >= p.max) { p.cx = p.max; p.smer = -1; } else if (p.cx <= p.min) { p.cx = p.min; p.smer = 1; }
      if (!p.videno && Math.abs(h.x - p.cx) < 90) { p.videno = true; hlas(st, 'kolo', p.cx, p.cy); }
      if (hrdinaZije(st) && V.vzdal(h, p.cx, p.cy) < p.r) zabij(st, 'kolo');
      zabijN(st, { x: p.cx - p.r, y: p.cy - p.r, w: 2 * p.r, h: p.r }, 'kolo', true);
    },
    zaval(st, p, h) {
      const L = Math.floor(p.x / (V.SL * T)) * V.SL * T, P = L + V.SL * T;
      if (p.stav === 'ceka') {
        if (!hrdinaZije(st)) return;
        // čelo závalu začne za zády: na té straně obrazovky, kterou hrdina vešel
        const vpravo = h.x + h.w / 2 > L + V.SL * T / 2;
        p.smer = vpravo ? -1 : 1; p.fx = vpravo ? P + 24 : L - 24; p.stav = 'bezi';
        hlas(st, 'zaval', vpravo ? P - 4 : L + 4, h.y);
        return;
      }
      if (p.stav !== 'bezi') return;
      p.fx += p.smer * 55 * DT;
      const za = p.smer > 0 ? { x: L - 40, y: p.y - 200, w: p.fx - L + 40, h: 400 } : { x: p.fx, y: p.y - 200, w: P + 40 - p.fx, h: 400 };
      if (hrdinaZije(st) && (p.smer > 0 ? h.x < p.fx : h.x + h.w > p.fx)) zabij(st, 'zaval');
      zabijN(st, za, 'zaval');
      if (Math.random() < 0.3) st.udalosti.push({ typ: 'sut', x: p.fx - p.smer * 6, y: p.y - 120 + Math.random() * 120 });
      if (p.smer > 0 ? p.fx > P + 40 : p.fx < L - 40) p.stav = 'konec';
    },
    most(st, p, h) {
      if (p.pryc) return;
      if (p.t < 0) { if (stoji(st, p.tx, p.ty)) { p.t = 0.45; hlas(st, 'most', p.x + T / 2, p.y); } return; }
      p.t -= DT;
      if (p.t <= 0) { p.pryc = true; setDl(st, p.tx, p.ty, '.'); st.udalosti.push({ typ: 'sut', x: p.x + T / 2, y: p.y + 2, co: 'drevo' }); }
    },
  };
  // mrak plynu: 3 dlaždice široký, roste nahoru až 5 dlaždic
  function mrak(p) {
    const s = 4 + 8 * p.mrak, v = 40 * p.mrak;
    return { x: p.x + T / 2 - s, y: p.y - v, w: 2 * s, h: v };
  }

  // ---------- háky jádra ----------
  V.HAKY.krok.push(st => {
    const h = st.hrac;
    for (const p of st.pasti) if (naObrazovce(st, p) && KROK[p.druh]) KROK[p.druh](st, p, h);
  });
  // hůl: deska, hroty, propadlo, průduch
  V.HAKY.hul.push((st, o) => {
    for (const p of st.pasti) {
      if (!naObrazovce(st, p)) continue;
      const cil = { x: p.x, y: p.y - 3, w: T, h: 6 };   // horní hrana dlaždice
      if (!prekryv(o, cil)) continue;
      if (p.druh === 'deska') { st.udalosti.push({ typ: 'deska', x: p.x + T / 2, y: p.y }); spustDeskou(st, p.mistnost); return true; }
      if (p.druh === 'hroty' && p.stav === 'klid') { SPUST.hroty(st, p); return true; }
      if (p.druh === 'propadlo' && !p.otevreno) {
        for (const q of skupina(st, p)) if (!q.otevreno) { q.otevreno = true; setDl(st, q.tx, q.ty, '.'); }
        hlas(st, 'propadlo', p.x + T / 2, p.y);
        return true;
      }
      if (p.druh === 'plyn' && p.stav === 'klid') { SPUST.plyn(st, p); return true; }
    }
    return false;
  });
  // střela: shodí kámen, zastaví se o drtič, balvan, vozík
  V.HAKY.strela.push((st, s) => {
    for (const p of st.pasti) {
      if (!naObrazovce(st, p)) continue;
      if (p.druh === 'kamen' && (p.stav === 'visi' || p.stav === 'tres') && prekryv(s, p)) {
        p.stav = 'pada'; hlas(st, 'kamen', p.x + p.w / 2, p.y);
        st.udalosti.push({ typ: 'zasah', x: s.x, y: s.y, co: 'kamen' });
        return true;
      }
      if ((p.druh === 'drtic' || (p.druh === 'balvan' && p.stav !== 'pryc') || p.druh === 'vozik') && prekryv(s, p)) {
        st.udalosti.push({ typ: 'zasah', x: s.x, y: s.y, co: p.druh });
        return true;
      }
    }
    return false;
  });
  // výbuch: shodí visící kámen, rozbije jedoucí balvan a vozík
  V.HAKY.vybuch.push((st, x, y) => {
    for (const p of st.pasti) {
      if (!naObrazovce(st, p)) continue;
      if (p.druh === 'kamen' && p.stav === 'visi' && V.vzdal(p, x, y) <= 24) { p.stav = 'pada'; hlas(st, 'kamen', p.x, p.y); }
      if ((p.druh === 'balvan' && p.stav === 'vali') || (p.druh === 'vozik' && p.stav !== 'pryc')) {
        if (V.vzdal(p, x, y) <= 20) { p.stav = 'pryc'; st.udalosti.push({ typ: 'sut', x: p.x + p.w / 2, y: p.y + p.h / 2 }); }
      }
    }
  });

  Object.assign(V, { PASTI, NA_DESKU, mrakPlynu: mrak });
})(VRANA);
