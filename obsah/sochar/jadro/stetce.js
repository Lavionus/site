/* ============================================================
   sochar/jadro/stetce.js – štětce a tah (bez DOM, běží i v node).
   Tah = řada razítek (dabů) podél cesty ukazatele. Každé razítko:
     střed(y) podle symetrie → vrcholy v kouli (BVH) → váhy (útlum × (1 − maska))
     → normála a střed oblasti → štětec posune vrcholy → normály, BVH, rozsahy pro GPU.
   Symetrie je „podle polohy“: zrcadlový střed se hledá v kouli, takže funguje i na nesouměrné síti.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  /* ---------- křivky útlumu: x = vzdálenost / poloměr (0..1) → 0..1 ---------- */
  const KRIVKY = {
    hladka:     { nazev: 'Hladká', f: x => 3 * x ** 4 - 4 * x ** 3 + 1 },
    kulata:     { nazev: 'Kulatá', f: x => Math.sqrt(Math.max(0, 1 - x * x)) },
    ostra:      { nazev: 'Ostrá', f: x => (1 - x) ** 2 },
    spicata:    { nazev: 'Špičatá', f: x => (1 - x) ** 4 },
    linearni:   { nazev: 'Lineární', f: x => 1 - x },
    plocha:     { nazev: 'Plochá', f: x => x < 0.6 ? 1 : (u => 3 * u ** 4 - 4 * u ** 3 + 1)((x - 0.6) / 0.4) },
    konstantni: { nazev: 'Konstantní', f: () => 1 },
  };

  /* ---------- štětce ----------
     aplikuj(k): k = {sit, idx, n, w (váhy), c (střed razítka), r, sila, smer (+1/−1),
                      an (normála oblasti), ac (střed oblasti), tmp (Float32Array pro Jacobiho krok)} */
  const STETCE = {
    kreslit: {
      nazev: 'Kreslit', ikona: '✏️', klavesa: 'D', popis: 'Navrší hlínu ve směru povrchu (Ctrl = vyhloubí)',
      vychozi: { sila: 0.5, krivka: 'hladka' },
      aplikuj(k) {
        const P = k.sit.poz, a = k.r * 0.1 * k.sila * k.smer, n = k.an;
        for (let j = 0; j < k.n; j++) { const o = k.idx[j] * 3, s = a * k.w[j]; P[o] += n[0] * s; P[o + 1] += n[1] * s; P[o + 2] += n[2] * s; }
      },
    },
    hlina: {
      nazev: 'Hlína', ikona: '🧱', klavesa: 'C', popis: 'Nabírá hlínu s plochým čelem – vyplní prohlubně, vrcholky nechá',
      vychozi: { sila: 0.5, krivka: 'plocha' },
      aplikuj(k) {
        const P = k.sit.poz, n = k.an, ac = k.ac, posun = k.r * 0.12 * k.sila * k.smer;
        const px = ac[0] + n[0] * posun, py = ac[1] + n[1] * posun, pz = ac[2] + n[2] * posun;
        for (let j = 0; j < k.n; j++) {
          const o = k.idx[j] * 3, d = (P[o] - px) * n[0] + (P[o + 1] - py) * n[1] + (P[o + 2] - pz) * n[2];
          if (d * k.smer >= 0) continue;               // nad rovinou (při nabírání) se nic neděje
          const s = -d * k.w[j] * Math.min(1, k.sila * 0.9);
          P[o] += n[0] * s; P[o + 1] += n[1] * s; P[o + 2] += n[2] * s;
        }
      },
    },
    nafouknout: {
      nazev: 'Nafouknout', ikona: '🎈', klavesa: 'I', popis: 'Posune povrch po vlastních normálách (Ctrl = splaskne)',
      vychozi: { sila: 0.5, krivka: 'hladka' },
      aplikuj(k) {
        const P = k.sit.poz, N = k.sit.nor, a = k.r * 0.08 * k.sila * k.smer;
        for (let j = 0; j < k.n; j++) { const o = k.idx[j] * 3, s = a * k.w[j]; P[o] += N[o] * s; P[o + 1] += N[o + 1] * s; P[o + 2] += N[o + 2] * s; }
      },
    },
    vyhladit: {
      nazev: 'Vyhladit', ikona: '💧', klavesa: 'S', popis: 'Uhladí nerovnosti (Shift s kterýmkoli štětcem)',
      vychozi: { sila: 0.5, krivka: 'hladka' },
      aplikuj(k) { vyhlad(k, Math.min(1, k.sila)); },
    },
    zplostit: {
      nazev: 'Zploštit', ikona: '▭', klavesa: 'T', popis: 'Srovná povrch do průměrné roviny pod štětcem',
      vychozi: { sila: 0.5, krivka: 'hladka' },
      aplikuj(k) {
        const P = k.sit.poz, n = k.an, ac = k.ac, f = Math.min(1, k.sila * 0.5);
        for (let j = 0; j < k.n; j++) {
          const o = k.idx[j] * 3, d = (P[o] - ac[0]) * n[0] + (P[o + 1] - ac[1]) * n[1] + (P[o + 2] - ac[2]) * n[2];
          const s = -d * k.w[j] * f; P[o] += n[0] * s; P[o + 1] += n[1] * s; P[o + 2] += n[2] * s;
        }
      },
    },
    stipnout: {
      nazev: 'Štípnout', ikona: '🤏', klavesa: 'P', popis: 'Stáhne povrch ke středu štětce – zostří hrany a rýhy (Ctrl = roztáhne)',
      vychozi: { sila: 0.5, krivka: 'hladka' },
      aplikuj(k) { stipni(k, 0.18 * k.sila * k.smer); },
    },
    ryha: {
      nazev: 'Rýha', ikona: '〰️', klavesa: 'R', popis: 'Vyryje ostrou rýhu – vrásky, švy, záhyby (Ctrl = vytáhne hřbet)',
      vychozi: { sila: 0.5, krivka: 'spicata' },
      aplikuj(k) {
        const P = k.sit.poz, n = k.an, a = -k.r * 0.05 * k.sila * k.smer;
        for (let j = 0; j < k.n; j++) { const o = k.idx[j] * 3, s = a * k.w[j]; P[o] += n[0] * s; P[o + 1] += n[1] * s; P[o + 2] += n[2] * s; }
        stipni(k, 0.12 * k.sila);
      },
    },
    vrstva: {
      nazev: 'Vrstva', ikona: '🥞', klavesa: 'V', popis: 'Navrší rovnoměrnou vrstvu – v jednom tahu se výška ani opakovaným přejetím nezvětší (Ctrl = sníží)',
      vychozi: { sila: 0.5, krivka: 'plocha' }, absolutni: true,
      aplikuj(k) {   // jen zaznamená největší váhu; polohu nastaví poloha()
        const st = k.tah.stavVrstvy || (k.tah.stavVrstvy = new Map()), P = k.sit.poz, N = k.sit.nor;
        for (let j = 0; j < k.n; j++) {
          const i = k.idx[j]; let z = st.get(i);
          if (!z) { const o = i * 3; z = { p: [P[o], P[o + 1], P[o + 2]], n: [N[o], N[o + 1], N[o + 2]], w: 0 }; st.set(i, z); }
          if (k.w[j] > z.w) z.w = k.w[j];
        }
      },
      poloha(tah, i) {
        const z = tah.stavVrstvy.get(i), h = tah.n.polomer * 0.25 * tah.n.sila * tah.n.smer * z.w, P = tah.sit.poz, o = i * 3;
        P[o] = z.p[0] + z.n[0] * h; P[o + 1] = z.p[1] + z.n[1] * h; P[o + 2] = z.p[2] + z.n[2] * h;
      },
    },
    srovnat: {
      nazev: 'Srovnat', ikona: '📐', klavesa: 'F', popis: 'Srovná do jedné roviny určené začátkem tahu – ploché tváře, řezy, podstavce',
      vychozi: { sila: 0.6, krivka: 'plocha' },
      aplikuj(k) {
        const t = k.tah;
        if (!t.rovina) t.rovina = { c: k.zrc.zpet(k.ac, k.mapa), n: k.zrc.vektorZpet(k.an, k.mapa) };   // rovina ve výchozím rámci, ať ji určí kterékoli razítko
        const c = k.zrc.bod(t.rovina.c, k.mapa), n = k.zrc.vektor(t.rovina.n, k.mapa), P = k.sit.poz, f = Math.min(1, k.sila * 0.6);
        for (let j = 0; j < k.n; j++) {
          const o = k.idx[j] * 3, d = (P[o] - c[0]) * n[0] + (P[o + 1] - c[1]) * n[1] + (P[o + 2] - c[2]) * n[2];
          const s = -d * k.w[j] * f; P[o] += n[0] * s; P[o + 1] += n[1] * s; P[o + 2] += n[2] * s;
        }
      },
    },
    uchopit: {
      nazev: 'Uchopit', ikona: '✊', klavesa: 'G', popis: 'Uchopí hlínu pod štětcem a přesune ji – nos, uši, celé tvary',
      vychozi: { sila: 1, krivka: 'hladka' }, typ: 'uchop',
    },
    tahnout: {
      nazev: 'Táhnout', ikona: '🪝', klavesa: 'K', popis: 'Vytahuje hlínu za ukazatelem – rohy, prsty, chapadla, ocasy',
      vychozi: { sila: 1, krivka: 'hladka' }, typ: 'tahni',
      aplikuj(k) {
        if (!k.posun) return;
        const P = k.sit.poz, v = k.posun, f = Math.min(1, k.sila);
        for (let j = 0; j < k.n; j++) { const o = k.idx[j] * 3, s = k.w[j] * f; P[o] += v[0] * s; P[o + 1] += v[1] * s; P[o + 2] += v[2] * s; }
      },
    },
    zkroutit: {
      nazev: 'Zkroutit', ikona: '🌀', klavesa: 'O', popis: 'Otočí hlínu pod štětcem kolem osy pohledu – táhněte vodorovně',
      vychozi: { sila: 1, krivka: 'hladka' }, typ: 'uchop',
    },
    meritko: {
      nazev: 'Zvětšit', ikona: '⤡', klavesa: 'L', popis: 'Zvětší nebo zmenší hlínu pod štětcem (táhněte doprava / doleva) – oči, nos, ústa',
      vychozi: { sila: 1, krivka: 'hladka' }, typ: 'uchop',
    },
    maska: {
      nazev: 'Maska', ikona: '🎭', klavesa: 'M', popis: 'Zamaskuje místa, která se nemají hýbat (Ctrl = odmaskuje)',
      vychozi: { sila: 0.8, krivka: 'hladka' }, atribut: 'maska',
      pouzij(sit, i, zbyva, smer) {
        const M = sit.maska;
        let m = smer > 0 ? 1 - (1 - M[i]) * zbyva : M[i] * zbyva;
        if (m > 0.995) m = 1; else if (m < 0.005) m = 0;     // k plné masce se jen blíží – dorovnat
        M[i] = m;
      },
    },
    barva: {
      nazev: 'Barva', ikona: '🖌️', klavesa: 'B', popis: 'Maluje barvou do povrchu (Ctrl = smaže barvu, E = kapátko)',
      vychozi: { sila: 0.6, krivka: 'hladka' }, atribut: 'barva',
      pouzij(sit, i, zbyva, smer, tah) {
        const B = sit.barva, c = smer > 0 ? (tah.n.barva || [200, 60, 50]) : [255, 255, 255], o = i * 3;
        for (let q = 0; q < 3; q++) B[o + q] = Math.round(c[q] + (B[o + q] - c[q]) * zbyva);
      },
    },
  };

  function stipni(k, f) {
    const P = k.sit.poz, n = k.an, c = k.c;
    for (let j = 0; j < k.n; j++) {
      const o = k.idx[j] * 3;
      let vx = c[0] - P[o], vy = c[1] - P[o + 1], vz = c[2] - P[o + 2];
      const d = vx * n[0] + vy * n[1] + vz * n[2]; vx -= n[0] * d; vy -= n[1] * d; vz -= n[2] * d;
      const s = f * k.w[j]; P[o] += vx * s; P[o + 1] += vy * s; P[o + 2] += vz * s;
    }
  }

  /** Laplaceovo vyhlazení (Jacobiho krok – výsledek nezávisí na pořadí vrcholů). */
  function vyhlad(k, f) {
    const s = k.sit, P = s.poz, nb = k.nb, tmp = k.tmp;
    for (let j = 0; j < k.n; j++) {
      const i = k.idx[j], m = s.sousede(i, nb); let x = 0, y = 0, z = 0;
      const o = i * 3, w = m ? f * k.w[j] : 0;
      if (!m) { tmp[j * 3] = P[o]; tmp[j * 3 + 1] = P[o + 1]; tmp[j * 3 + 2] = P[o + 2]; continue; }
      for (let q = 0; q < m; q++) { const o2 = nb[q] * 3; x += P[o2]; y += P[o2 + 1]; z += P[o2 + 2]; }
      tmp[j * 3] = P[o] + (x / m - P[o]) * w; tmp[j * 3 + 1] = P[o + 1] + (y / m - P[o + 1]) * w; tmp[j * 3 + 2] = P[o + 2] + (z / m - P[o + 2]) * w;
    }
    for (let j = 0; j < k.n; j++) { const o = k.idx[j] * 3; P[o] = tmp[j * 3]; P[o + 1] = tmp[j * 3 + 1]; P[o + 2] = tmp[j * 3 + 2]; }
  }

  /* ---------- tah ---------- */
  class Tah {
    /**
     * n = {stetec, polomer (mm), sila 0..1, krivka, smer ±1, symetrie {x,y,z}, stredSym [x,y,z],
     *      roztec (násobek poloměru), maska (true = respektovat masku)}
     */
    constructor(sit, bvh, historie, n) {
      this.sit = sit; this.bvh = bvh; this.hist = historie; this.n = Object.assign({ smer: 1, roztec: 0.15, maska: true, stredSym: [0, 0, 0] }, n);
      // rámec zrcadlení: SCH.Zrcadlo (lokální osy, radiálně), nebo jednoduše {x,y,z} + střed
      this.zrc = this.n.zrcadlo || new SCH.Zrcadlo({ stred: this.n.stredSym.slice(), aktivni: Object.assign({ x: false, y: false, z: false }, this.n.symetrie) });
      this.mapy = this.zrc.transformace();
      this.st = STETCE[this.n.stetec] || STETCE.kreslit;
      this.krivka = (KRIVKY[this.n.krivka] || KRIVKY[this.st.vychozi.krivka] || KRIVKY.hladka).f;
      this.posledni = null; this.razitek = 0;
      this.zmenene = new Set();         // všechny vrcholy dotčené tahem
      this.davka = [];                  // vrcholy změněné od posledního odeslání na GPU (vyprázdní stránka)
      this.davkaTri = [];               // trojúhelníky změněné dynamickou topologií (dtto)
      this.w = new Float32Array(4096); this.tmp = new Float32Array(4096 * 3); this.nb = new Int32Array(4096);
      // dynamická topologie: {detail: podíl poloměru, mm: pevná délka hrany (má přednost)}; ne pro masku a uchopení
      const d = this.n.dyntopo;
      this.dyn = d && SCH.topologie && !this.st.atribut && this.st.typ !== 'uchop' && !this.st.absolutni   // Vrstva si pamatuje původní polohy – nové vrcholy by ji rozjely
        ? { maxL: Math.max(0.02, d.mm || this.n.polomer * (d.detail || 0.15)) } : null;
      if (this.dyn) this.dyn.minL = this.dyn.maxL * 0.4;
      this.topoZmena = false; this.topoNeodeslano = false;
      if (historie) { historie.zacni(sit, this.st.nazev); if (this.dyn) historie.zaznamenejSit(sit); }
      // plné přečíslování (i vrcholů) jen uvnitř kroku, který si pamatuje celou síť – jinak by rozbilo historii
      if (this.dyn && (historie || !this.n.bezUklidu) && SCH.topologie.mrtveVrcholy(sit) > 0.25) {
        SCH.topologie.kompaktuj(sit, []); sit.normaly(); bvh.postav(); this.prestavba = true; this.topoNeodeslano = true;
        this.kompaktovano = true;
      }
      // největší váha štětce na vrchol (jen dyntopo se zrcadlením) – dorovnání souměrnosti na konci tahu podle ní
      this.vahy = this.dyn && this.mapy.length > 1 ? new Map() : null;
    }

    /** Bod na povrchu (zásah paprsku). Vrátí počet provedených razítek (0, když je bod blíž než rozteč). */
    bod(p, sila = 1, fPolomeru = 1) {
      this.fPol = fPolomeru;
      const r = this.n.polomer * fPolomeru, krok = Math.max(1e-6, r * this.n.roztec);
      if (!this.posledni) { this.razitko(p, sila); this.posledni = p.slice(); return 1; }
      const d = Math.hypot(p[0] - this.posledni[0], p[1] - this.posledni[1], p[2] - this.posledni[2]);
      if (d < krok) return 0;
      this.smerTahu = [(p[0] - this.posledni[0]) / d, (p[1] - this.posledni[1]) / d, (p[2] - this.posledni[2]) / d];
      // dlouhý skok (rychlý pohyb) rozdělit na víc razítek po přímce – povrch je pod nimi blízko
      const kroku = Math.min(32, Math.floor(d / krok)); let pocet = 0;
      for (let i = 1; i <= kroku; i++) {
        const t = i / kroku, q = [this.posledni[0] + (p[0] - this.posledni[0]) * t, this.posledni[1] + (p[1] - this.posledni[1]) * t, this.posledni[2] + (p[2] - this.posledni[2]) * t];
        if (i === kroku) { q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; }
        this.razitko(q, sila); pocet++;
      }
      this.posledni = p.slice();
      return pocet;
    }

    /** Jedno razítko v bodě c (a v zrcadlových bodech); posun = vektor tahu (štětec Táhnout). */
    razitko(c, silaTlaku = 1, posun = null) {
      const s = this.sit, st = this.st, atr = st.atribut || 'poz', r = this.n.polomer * (this.fPol || 1);
      if (this.dyn) {          // nejdřív zjemnit/zhrubit síť pod štětcem (i v zrcadlových místech)
        for (const m of this.mapy) {
          const z = SCH.topologie.upravOblast(s, this.bvh, this.zrc.bod(c, m), this.n.polomer, this.dyn.maxL, this.dyn.minL);
          if (z.zmena) {
            this.topoZmena = this.topoNeodeslano = true;
            if (z.zmenene.length) {
              this.bvh.refit(z.zmenene, z.zmenene.length);
              const T = s.tri, vr = [];
              for (const t of z.zmenene) { this.davkaTri.push(t); if (T[t * 3] !== T[t * 3 + 1]) vr.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); }
              for (const i of SCH.poZmeneVrcholu(s, null, vr)) this.davka.push(i);    // normály i bez razítka (vše zamaskované)
            }
          }
        }
        // nové trojúhelníky se v BVH procházejí lineárně → po čase přestavět (jinak dlouhý tah zpomaluje kvadraticky)
        if (this.bvh.navic.length > 20000) { this.bvh.postav(); this.prestavba = true; this.topoNeodeslano = true; }
      }
      const P = s.poz;
      // 1) kontexty všech zrcadlových razítek ze stejného (původního) stavu
      const ulohy = [];
      for (const m of this.mapy) {
        const cc = this.zrc.bod(c, m);
        const n = this.bvh.koule(cc, r);
        if (!n) continue;
        const idx = this.bvh.vysl.slice(0, n);
        if (this.w.length < n) { this.w = new Float32Array(n * 2); this.tmp = new Float32Array(n * 6); }
        const k = this._kontext(cc, idx, n, silaTlaku, st.atribut !== 'maska', r);   // barva maskou chráněná je, maska ne
        if (!k) continue;
        if (this.n.alfa) this._alfa(k, m);
        k.w = this.w.slice(0, n); k.mapa = m; k.zrc = this.zrc; k.tah = this;
        if (this.vahy) { const V = this.vahy; for (let j = 0; j < n; j++) { const w = k.w[j]; if (w > 0 && !(V.get(idx[j]) >= w)) V.set(idx[j], w); } }
        k.posun = posun ? this.zrc.vektor(posun, m) : null;
        ulohy.push(k);
      }
      this.razitek++;
      if (!ulohy.length) return [];
      if (this.hist) for (const k of ulohy) this.hist.zaznamenej(s, atr, k.idx, k.n);
      if (st.atribut) {            // maska / barva: zbývající podíl Π(1 − w·f) přes všechna razítka, použít jednou → souměrné
        const zbyva = new Map();
        for (const k of ulohy) {
          const f = Math.min(1, k.sila);
          for (let j = 0; j < k.n; j++) { const w = k.w[j] * f; if (w <= 0) continue; const i = k.idx[j]; zbyva.set(i, (zbyva.has(i) ? zbyva.get(i) : 1) * (1 - w)); }
        }
        for (const [i, z] of zbyva) { st.pouzij(s, i, z, this.n.smer, this); this.davka.push(i); this.zmenene.add(i); }
        this.davkaAtr = atr;
        return [];
      }
      if (ulohy.length === 1 && !st.absolutni) { st.aplikuj(ulohy[0]); return this._poZmene(ulohy[0].idx); }
      // 2) víc razítek: každé počítá z původních poloh, posuny se sečtou (souměrné i v překryvu u roviny)
      const { U, orig, acc, pos } = this._sjednot(ulohy);
      if (st.absolutni) {
        for (const k of ulohy) st.aplikuj(k);
        for (let q = 0; q < U.length; q++) { st.poloha(this, U[q]); pos[U[q]] = -1; }
        return this._poZmene(U);
      }
      for (const k of ulohy) {
        st.aplikuj(k);
        for (let j = 0; j < k.n; j++) {
          const i = k.idx[j], q = pos[i] * 3, o = i * 3;
          if (P[o] === orig[q] && P[o + 1] === orig[q + 1] && P[o + 2] === orig[q + 2]) continue;
          acc[q] += P[o] - orig[q]; acc[q + 1] += P[o + 1] - orig[q + 1]; acc[q + 2] += P[o + 2] - orig[q + 2];
          P[o] = orig[q]; P[o + 1] = orig[q + 1]; P[o + 2] = orig[q + 2];
        }
      }
      for (let q = 0; q < U.length; q++) {
        const o = U[q] * 3; P[o] = orig[q * 3] + acc[q * 3]; P[o + 1] = orig[q * 3 + 1] + acc[q * 3 + 1]; P[o + 2] = orig[q * 3 + 2] + acc[q * 3 + 2];
        pos[U[q]] = -1;
      }
      return this._poZmene(U);
    }

    /** Sjednocení vrcholů několika skupin {idx, n}: U, původní polohy, nulový součet posunů, mapa poloh (vrátit na −1!). */
    _sjednot(skupiny) {
      const s = this.sit, P = s.poz;
      if (!this.pozice || this.pozice.length < s.kapV) this.pozice = new Int32Array(s.kapV).fill(-1);
      const pos = this.pozice, U = [];
      for (const k of skupiny) for (let j = 0; j < k.n; j++) { const i = k.idx[j]; if (pos[i] < 0) { pos[i] = U.length; U.push(i); } }
      const orig = new Float32Array(U.length * 3), acc = new Float32Array(U.length * 3);
      for (let q = 0; q < U.length; q++) { const o = U[q] * 3; orig[q * 3] = P[o]; orig[q * 3 + 1] = P[o + 1]; orig[q * 3 + 2] = P[o + 2]; }
      return { U, orig, acc, pos };
    }

    /* ---------- uchopovací štětce (Uchopit, Zkroutit, Zvětšit): vrcholy se zachytí na začátku ---------- */
    uchop(c) {
      const s = this.sit, r = this.n.polomer, f = this.krivka, P = s.poz, M = s.maska;
      this.uchopeni = [];
      for (const m of this.mapy) {
        const cc = this.zrc.bod(c, m), n = this.bvh.koule(cc, r);
        const idx = this.bvh.vysl.slice(0, n), w = new Float32Array(n);
        for (let j = 0; j < n; j++) {
          const o = idx[j] * 3, d = Math.hypot(P[o] - cc[0], P[o + 1] - cc[1], P[o + 2] - cc[2]);
          w[j] = f(Math.min(1, d / r)) * (this.n.maska ? 1 - M[idx[j]] : 1) * Math.min(1, this.n.sila);
        }
        this.uchopeni.push({ m, cc, idx, w, n });
      }
      const sj = this._sjednot(this.uchopeni);
      for (const i of sj.U) sj.pos[i] = -1;
      this.uchU = sj.U; this.uchOrig = sj.orig;
      this.uchPoz = new Int32Array(s.kapV).fill(-1); sj.U.forEach((i, q) => { this.uchPoz[i] = q; });
      if (this.hist) this.hist.zaznamenej(s, 'poz', Int32Array.from(sj.U), sj.U.length);
      return sj.U.length;
    }
    /** p = {posun:[x,y,z]} | {uhel, osa:[x,y,z]} | {meritko} – vždy vůči stavu při uchopení. */
    pohni(p) {
      if (!this.uchopeni) return [];
      const P = this.sit.poz, U = this.uchU, O = this.uchOrig, pos = this.uchPoz, acc = new Float32Array(U.length * 3);
      for (const g of this.uchopeni) {
        const v = p.posun ? this.zrc.vektor(p.posun, g.m) : null;
        let R = null;
        if (p.osa) { const a = this.zrc.vektor(p.osa, g.m), d = Math.hypot(a[0], a[1], a[2]) || 1; R = { a: [a[0] / d, a[1] / d, a[2] / d], u: p.uhel * g.m.znak }; }
        for (let j = 0; j < g.n; j++) {
          const w = g.w[j]; if (!w) continue;
          const q = pos[g.idx[j]] * 3;
          if (v) { acc[q] += v[0] * w; acc[q + 1] += v[1] * w; acc[q + 2] += v[2] * w; continue; }
          const x = O[q] - g.cc[0], y = O[q + 1] - g.cc[1], z = O[q + 2] - g.cc[2];
          if (R) {
            const u = R.u * w, c = Math.cos(u), sn = Math.sin(u), [ax, ay, az] = R.a, dt = ax * x + ay * y + az * z;
            const rx = x * c + (ay * z - az * y) * sn + ax * dt * (1 - c), ry = y * c + (az * x - ax * z) * sn + ay * dt * (1 - c), rz = z * c + (ax * y - ay * x) * sn + az * dt * (1 - c);
            acc[q] += rx - x; acc[q + 1] += ry - y; acc[q + 2] += rz - z;
          } else if (p.meritko !== undefined) {
            const k = (p.meritko - 1) * w; acc[q] += x * k; acc[q + 1] += y * k; acc[q + 2] += z * k;
          }
        }
      }
      for (let q = 0; q < U.length; q++) { const o = U[q] * 3; P[o] = O[q * 3] + acc[q * 3]; P[o + 1] = O[q * 3 + 1] + acc[q * 3 + 1]; P[o + 2] = O[q * 3 + 2] + acc[q * 3 + 2]; }
      this.razitek++;
      return this._poZmene(U);
    }

    /**
     * Alfa: váhy × vzorek. Body i normála se převedou zpět do výchozího rámce zrcadla (Mᵀ), takže zrcadlová
     * místa dostanou stejný vzorek (výsledek je souměrný, nesouměrné razítko se zrcadlí).
     * razítko: tečná soustava natočená podle směru tahu, mimo kruh 0; vzor: dlaždice o velikosti n.alfa.meritko (mm).
     */
    _alfa(k, m) {
      const A = this.n.alfa, M = m.M, P = this.sit.poz, o = this.zrc.stred;
      const zpet = (x, y, z) => [M[0] * x + M[3] * y + M[6] * z, M[1] * x + M[4] * y + M[7] * z, M[2] * x + M[5] * y + M[8] * z];
      const nn = zpet(k.an[0], k.an[1], k.an[2]), dn = Math.hypot(nn[0], nn[1], nn[2]) || 1; nn[0] /= dn; nn[1] /= dn; nn[2] /= dn;
      let ref = A.rezim === 'razitko' && this.smerTahu ? this.smerTahu.slice() : [0, 1, 0];
      if (Math.abs(ref[0] * nn[0] + ref[1] * nn[1] + ref[2] * nn[2]) > 0.95) ref = A.rezim === 'razitko' && this.smerTahu ? [0, 1, 0] : [0, 0, 1];
      if (Math.abs(ref[0] * nn[0] + ref[1] * nn[1] + ref[2] * nn[2]) > 0.95) ref = [1, 0, 0];
      const dr = ref[0] * nn[0] + ref[1] * nn[1] + ref[2] * nn[2];
      const t1 = [ref[0] - nn[0] * dr, ref[1] - nn[1] * dr, ref[2] - nn[2] * dr], d1 = Math.hypot(t1[0], t1[1], t1[2]);
      t1[0] /= d1; t1[1] /= d1; t1[2] /= d1;
      const t2 = [nn[1] * t1[2] - nn[2] * t1[1], nn[2] * t1[0] - nn[0] * t1[2], nn[0] * t1[1] - nn[1] * t1[0]];
      const vz = A.rezim === 'vzor', sk = vz ? (A.meritko || k.r) : 2 * k.r, sila = A.sila === undefined ? 1 : A.sila;
      for (let j = 0; j < k.n; j++) {
        if (k.w[j] <= 0) continue;
        const i = k.idx[j] * 3;
        const q = vz ? zpet(P[i] - o[0], P[i + 1] - o[1], P[i + 2] - o[2]) : zpet(P[i] - k.c[0], P[i + 1] - k.c[1], P[i + 2] - k.c[2]);
        if (vz) { q[0] += o[0]; q[1] += o[1]; q[2] += o[2]; }
        const u = (q[0] * t1[0] + q[1] * t1[1] + q[2] * t1[2]) / sk + (vz ? 0 : 0.5), v = (q[0] * t2[0] + q[1] * t2[1] + q[2] * t2[2]) / sk + (vz ? 0 : 0.5);
        const a = SCH.alfy.vzorek(A, u, v);
        k.w[j] *= 1 - sila + sila * a;
      }
    }

    _kontext(c, idx, n, silaTlaku, respektMasky = true, polomer) {
      const s = this.sit, P = s.poz, N = s.nor, M = s.maska, r = polomer || this.n.polomer, f = this.krivka, w = this.w;
      const an = [0, 0, 0], ac = [0, 0, 0]; let sw = 0, nenul = 0;
      for (let j = 0; j < n; j++) {
        const o = idx[j] * 3, d = Math.hypot(P[o] - c[0], P[o + 1] - c[1], P[o + 2] - c[2]);
        let v = f(Math.min(1, d / r));
        if (this.n.maska && respektMasky) v *= 1 - M[idx[j]];
        w[j] = v; if (v > 0) nenul++;
        const vn = f(Math.min(1, d / r));     // normála oblasti bez ohledu na masku
        an[0] += N[o] * vn; an[1] += N[o + 1] * vn; an[2] += N[o + 2] * vn;
        ac[0] += P[o] * vn; ac[1] += P[o + 1] * vn; ac[2] += P[o + 2] * vn; sw += vn;
      }
      if (!nenul || !sw) return null;
      const d = Math.hypot(an[0], an[1], an[2]) || 1;
      an[0] /= d; an[1] /= d; an[2] /= d; ac[0] /= sw; ac[1] /= sw; ac[2] /= sw;
      return { sit: s, idx, n, w, c, r, an, ac, sila: this.n.sila * silaTlaku, smer: this.n.smer, tmp: this.tmp, nb: this.nb };
    }

    /** Po posunu vrcholů: normály, BVH; dotčené vrcholy se sbírají do this.davka (pro GPU). */
    _poZmene(dotcene) {
      if (!dotcene.length) return dotcene;
      for (const i of dotcene) this.zmenene.add(i);
      const nor = poZmeneVrcholu(this.sit, this.bvh, dotcene);
      for (const i of nor) this.davka.push(i);
      return nor;
    }

    konec() {
      if (this.topoZmena && this.mapy.length > 1 && SCH.zrcadlo) {
        // dynamická topologie vytváří na obou stranách jinou síť → drobná nesouměrnost by se tahy sčítala;
        // dotčené vrcholy se dorovnají na zrcadlový obraz protější strany (jen zrcadlení podle os, ne radiálně)
        // jen vrcholy, na které štětec působil, posun násobený jeho vahou a jen drobné odchylky (do délky hrany)
        // → záměrně nesouměrná socha se nesrovná
        const s = this.sit, V = this.vahy, vr = [...this.zmenene].filter(i => s.vt[i] && s.vt[i].length && !(s.maska[i] > 0.5) && V && V.get(i) > 0);
        // nové trojúhelníky BVH prochází lineárně → u mnoha dotazů nejdřív přestavět strom
        if (vr.length && this.bvh.navic.length > 1000) { this.bvh.postav(); this.prestavba = true; this.topoNeodeslano = true; }
        ['x', 'y', 'z'].forEach((k, osa) => {
          if (!this.zrc.aktivni[k] || !vr.length) return;
          const d = SCH.zrcadlo.srovnejSoumernostVrcholu(s, this.bvh, this.zrc, osa, vr, i => Math.min(1, V.get(i) || 0), this.dyn.maxL);
          if (d) { const nor = SCH.poZmeneVrcholu(s, this.bvh, vr); for (const i of nor) this.davka.push(i); }
        });
      }
      if (this.topoZmena) {
        // oprava (skoro) degenerovaných trojúhelníků u vrcholů, kterých se tah dotkl, a u nových trojúhelníků;
        // mrtvé trojúhelníky a vrcholy zůstanou do úklidu (SCH.topologie.uklid – v klidu nebo před operací)
        const s = this.sit, kand = new Set(this.bvh.navic);
        for (const v of this.zmenene) { const l = s.vt[v]; if (l) for (const t of l) kand.add(t); }
        const zm = [], oprav = SCH.topologie.opravDegenerovane(s, [...kand], null, null, zm);
        if (oprav) {
          const vr = new Set(); for (const t of [...kand, ...zm]) { const o = t * 3; if (s.tri[o] !== s.tri[o + 1]) for (let q = 0; q < 3; q++) vr.add(s.tri[o + q]); }
          s.normaly([...vr], vr.size);
          this.bvh.refit(zm, zm.length);      // překlopené/sloučené trojúhelníky musí zůstat ve svých obalech
        }
        if (this.bvh.navic.length > 20000) { this.bvh.postav(); this.prestavba = true; }
      }
      // tah, který nic nezměnil (vše zamaskované), nemá v historii nechávat snímek celé sítě
      if (this.hist && this.hist.akt && !this.topoZmena && !this.kompaktovano && !this.zmenene.size) this.hist.akt.sit = null;
      if (this.hist) this.hist.konec();
      return this.zmenene;
    }
  }

  /** Po posunu vrcholů (pole indexů): normály vrcholů a jejich 1-okolí, refit BVH.
      Vrátí vrcholy s novou normálou (= co poslat na GPU). */
  function poZmeneVrcholu(s, bvh, dotcene) {
    const raz = s.razitko(), R = s._razitko, T = s.tri, vt = s.vt, tri = [];
    const rT = new Set();
    for (const i of dotcene) { if (R[i] === raz) continue; R[i] = raz; for (const t of vt[i]) if (!rT.has(t)) { rT.add(t); tri.push(t); } }
    const raz2 = s.razitko(), nor = [];
    for (const t of tri) for (let q = 0; q < 3; q++) { const v = T[t * 3 + q]; if (R[v] !== raz2) { R[v] = raz2; nor.push(v); } }
    s.normaly(nor, nor.length);
    if (bvh) bvh.refit(tri, tri.length);
    return nor;
  }

  SCH.poZmeneVrcholu = poZmeneVrcholu;
  SCH.KRIVKY = KRIVKY;
  SCH.STETCE = STETCE;
  SCH.Tah = Tah;
})();
