/* Mlýn a jeho příbuzní – pravidla, generátor tahů, zápis a počítačový soupeř. Bez DOM.
   Velká deska: 24 průsečíků = 3 čtverce po 8 bodech (0 = levý horní roh vnějšího, dál po směru hodin, pak prostřední a vnitřní).
   Kameny každého hráče jsou v jednom čísle po bitech. Hráč 0 = bílý (začíná), 1 = černý. Tah = { z, na, ber }, −1 = nic.
   Varianta je ve volbách jako druh; když chybí, je to obyčejný mlýn s devíti kameny (tak vypadají starší uložené partie). */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const bitMaska = v => v.reduce((a, i) => a | 1 << i, 0);
  /* kamenu: kolik má každý; kdykoli: posouvat se smí už při kladení; plna: zaplněná deska je remíza; rada: vyhrává první trojice v řadě a nic se nebere */
  const VARIANTY = {
    klasik: { ctvercu: 3, kamenu: 9 },
    maly: { ctvercu: 1, kamenu: 3, rada: true },
    sest: { ctvercu: 2, kamenu: 6, bezSkoku: true },
    lasker: { ctvercu: 3, kamenu: 10, kdykoli: true },
    dvanact: { ctvercu: 3, kamenu: 12, uhlopricky: true, plna: true },
  };
  for (const [id, V] of Object.entries(VARIANTY)) {
    const c = V.ctvercu, S = V.SOUSEDE = [], L = V.MLYNY = [];
    V.id = id;
    if (V.rada) {                                    // 3 × 3: obvod po směru hodin a uprostřed bod 8
      for (let i = 0; i < 8; i++) { const s = [(i + 1) % 8, (i + 7) % 8]; if (i & 1) s.push(8); S.push(s); }
      S.push([1, 3, 5, 7]);                          // posouvá se jen po stranách a středem, úhlopříčkou ne (Murray)
      for (let k = 0; k < 8; k += 2) L.push([k, k + 1, (k + 2) % 8]);
      for (let k = 0; k < 4; k++) L.push([k, 8, k + 4]);
      V.JMENA = ['a3', 'b3', 'c3', 'c2', 'c1', 'b1', 'a1', 'a2', 'b2'];
    } else {
      for (let i = 0; i < 8 * c; i++) {
        const q = i >> 3, k = i & 7, s = [q * 8 + (k + 1) % 8, q * 8 + (k + 7) % 8];
        if (k & 1 || V.uhlopricky) { if (q > 0) s.push(i - 8); if (q < c - 1) s.push(i + 8); }
        S.push(s);
      }
      for (let q = 0; q < c; q++) for (let k = 0; k < 8; k += 2) L.push([q * 8 + k, q * 8 + k + 1, q * 8 + (k + 2) % 8]);
      if (c === 3) for (let k = V.uhlopricky ? 0 : 1; k < 8; k += V.uhlopricky ? 1 : 2) L.push([k, 8 + k, 16 + k]);
      const smer = [[-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0]];
      V.JMENA = S.map((_, i) => { const d = c - (i >> 3), [x, y] = smer[i & 7]; return 'abcdefg'[c + x * d] + (c + 1 + y * d); });
    }
    V.n = S.length; V.MASKY = L.map(bitMaska); V.SB = S.map(bitMaska); V.VSE = V.n === 32 ? -1 : (1 << V.n) - 1;
    V.MB = S.map((_, i) => V.MASKY.filter(m => m >> i & 1));
  }
  const varianta = s => VARIANTY[s.volby.druh || 'klasik'];
  const { JMENA, SOUSEDE, MLYNY } = VARIANTY.klasik;
  const bitu = x => { x -= x >> 1 & 0x55555555; x = (x & 0x33333333) + (x >> 2 & 0x33333333); return (x + (x >> 4) & 0x0f0f0f0f) * 0x01010101 >>> 24; };

  function novy(volby) {
    const v = Object.assign({ letani: true, zMlynu: true }, volby || {}), k = VARIANTY[v.druh || 'klasik'].kamenu;
    return { volby: v, d: [0, 0], ruka: [k, k], naTahu: 0, bez: 0, hist: [], vysledek: null };
  }
  /* celá pozice v jednom čísle: deska v trojkové soustavě, kameny v ruce a kdo je na tahu */
  const TROJ = (() => { const t = new Float64Array(4096); for (let i = 1; i < 4096; i++) { const b = 31 - Math.clz32(i); t[i] = t[i ^ 1 << b] + 3 ** b; } return t; })();
  const T12 = 531441, T24 = 282429536481;
  const klic = (a, b, r0, r1, h) => TROJ[a & 4095] + TROJ[a >> 12] * T12 + 2 * (TROJ[b & 4095] + TROJ[b >> 12] * T12) + ((r0 * 13 + r1) * 2 + h) * T24;
  const klicStavu = s => klic(s.d[0], s.d[1], s.ruka[0], s.ruka[1], s.naTahu);
  const vMlynu = (d, i, V = VARIANTY.klasik) => { for (const m of V.MB[i]) if ((d & m) === m) return true; return false; };
  /* které soupeřovy kameny se smějí vzít */
  function kBrani(souper, zMlynu, V = VARIANTY.klasik) {
    let volne = 0;
    for (let i = 0; i < V.n; i++) if (souper >> i & 1 && !vMlynu(souper, i, V)) volne |= 1 << i;
    return volne || (zMlynu ? souper : 0);
  }
  /* smí hráč se zbylými třemi kameny skákat? (v malém mlýně platí volba od začátku posouvání) */
  const skace = (V, letani, kamenu) => letani && !V.bezSkoku && kamenu === 3;
  const faze = (s, h = s.naTahu) => { const V = varianta(s); return s.ruka[h] ? V.kdykoli ? 'oboji' : 'kladeni' : skace(V, s.volby.letani, bitu(s.d[h])) ? 'skakani' : 'posouvani'; };

  function tahy(s) {
    if (s.vysledek) return [];
    const V = varianta(s), h = s.naTahu, ja = s.d[h], on = s.d[1 - h], volno = V.VSE & ~(ja | on), ven = [];
    const pridej = (z, na) => {
      const po = (z < 0 ? ja : ja & ~(1 << z)) | 1 << na;
      if (!V.rada && vMlynu(po, na, V)) {
        const b = kBrani(on, s.volby.zMlynu, V);
        if (b) { for (let i = 0; i < V.n; i++) if (b >> i & 1) ven.push({ z, na, ber: i }); return; }
      }
      ven.push({ z, na, ber: -1 });
    };
    if (s.ruka[h]) {
      const jen = V.rada && s.volby.bezStredu && !ja && !on ? volno & ~256 : volno;      // první kámen nesmí doprostřed
      for (let i = 0; i < V.n; i++) if (jen >> i & 1) pridej(-1, i);
      if (!V.kdykoli) return ven;
    }
    const leti = skace(V, s.volby.letani, bitu(ja) + s.ruka[h]);
    for (let z = 0; z < V.n; z++) {
      if (!(ja >> z & 1)) continue;
      const kam = leti ? volno : V.SB[z] & volno;
      for (let i = 0; i < V.n; i++) if (kam >> i & 1) pridej(z, i);
    }
    return ven;
  }
  const stejny = (a, b) => a.z === b.z && a.na === b.na && a.ber === b.ber;
  function proved(s, t) {
    if (!tahy(s).some(x => stejny(x, t))) throw new Error('mlýn: nedovolený tah ' + JSON.stringify(t));
    return provedBez(s, t);
  }
  function provedBez(s, t) {
    const V = varianta(s), h = s.naTahu, d = s.d.slice(), ruka = s.ruka.slice();
    if (t.z < 0) ruka[h]--; else d[h] &= ~(1 << t.z);
    d[h] |= 1 << t.na;
    if (t.ber >= 0) d[1 - h] &= ~(1 << t.ber);
    const nevratny = t.ber >= 0 || t.z < 0;
    const n = { volby: s.volby, d, ruka, naTahu: 1 - h, bez: nevratny ? 0 : s.bez + 1, hist: nevratny ? [] : s.hist.slice(), vysledek: null };
    const k = klicStavu(n); n.hist.push(k);
    if (V.rada) { if (vMlynu(d[h], t.na, V)) { n.vysledek = { vitez: h, duvod: 'rada' }; return n; } }
    else if (bitu(d[1 - h]) + ruka[1 - h] < 3) { n.vysledek = { vitez: h, duvod: 'kameny' }; return n; }
    if (V.plna && (d[0] | d[1]) === V.VSE) n.vysledek = { vitez: -1, duvod: 'plno' };
    else if (!tahy(n).length) n.vysledek = { vitez: h, duvod: 'zablokovan' };
    else if (n.hist.filter(x => x === k).length >= 3) n.vysledek = { vitez: -1, duvod: 'opakovani' };
    else if (n.bez >= 100) n.vysledek = { vitez: -1, duvod: 'padesat' };
    return n;
  }
  const zapisTahu = (t, druh) => { const J = (VARIANTY[druh] || VARIANTY.klasik).JMENA; return (t.z < 0 ? '' : J[t.z] + '-') + J[t.na] + (t.ber < 0 ? '' : 'x' + J[t.ber]); };

  // ---------- soupeř: alfa-beta s postupným prohlubováním ----------
  const VYHRA = 100000, VEL = 1 << 18;
  let TK = null, TH, TI, TT;                        // tabulka pozic: klíč, hodnota, hloubka+druh, tah
  function hodnota(ja, on, rj, ro, letani, V = VARIANTY.klasik) {        // z pohledu hráče na tahu
    const { n: N, SB, SOUSEDE, MASKY } = V, volno = V.VSE & ~(ja | on), nj = bitu(ja) + rj, no = bitu(on) + ro;
    let v = (nj - no) * 100;
    const strana = (d, s, r, n) => {
      let x = 0; const leti = letani && !V.bezSkoku && !r && n === 3;
      if (!r && !leti) { let hyb = 0, stoji = 0; for (let i = 0; i < N; i++) if (d >> i & 1) { const k = bitu(SB[i] & volno); hyb += k; if (!k) stoji++; } x += hyb * 4 - stoji * 5; if (n > 3 && hyb < 3) x -= 30; }
      else if (r) { for (let i = 0; i < N; i++) if (d >> i & 1) x += SOUSEDE[i].length * 3 + bitu(SB[i] & volno) * 2; }
      let otevrene = 0;
      for (const m of MASKY) {
        const k = d & m, p = bitu(k);
        if (p === 3) x += 12;
        else if (p === 2 && !(s & m)) {
          const c = m & ~k, i = 31 - Math.clz32(c);
          if (r || leti || SB[i] & d & ~m) otevrene++;
          x += 6;
        }
      }
      x += otevrene * 22 + (otevrene > 1 ? 26 : 0);
      return x;
    };
    v += strana(ja, on, rj, nj) - strana(on, ja, ro, no);
    return v;
  }
  /* volby: { hloubka, cas (ms), uzly, sum, nahoda } */
  function hledej(s, o) {
    const V = varianta(s); if (V.rada) return hledejMaly(s, o);
    const zMlynu = s.volby.zMlynu, letani = s.volby.letani && !V.bezSkoku, start = Date.now(), { n: N, SB, VSE, kdykoli, plna } = V;
    if (!TK) { TK = new Float64Array(VEL); TH = new Int32Array(VEL); TI = new Int16Array(VEL); TT = new Int32Array(VEL); }
    TK.fill(-1);
    let uzly = 0, stop = false; const cesta = new Set(s.hist), historie = new Int32Array(1 << 10), zas = [];
    for (let i = 0; i < 64; i++) zas.push(new Int32Array(1200));
    const gen = (ja, on, r, sez) => {
      let n = 0; const volno = VSE & ~(ja | on);
      const pridej = (z, i) => {
        const po = (z ? ja & ~(1 << z - 1) : ja) | 1 << i, kod = z | i << 5;
        if (vMlynu(po, i, V)) { const b = kBrani(on, zMlynu, V); if (b) { for (let k = 0; k < N; k++) if (b >> k & 1) sez[n++] = kod | k + 1 << 10; return; } }
        sez[n++] = kod;
      };
      if (r) { for (let i = 0; i < N; i++) if (volno >> i & 1) pridej(0, i); if (!kdykoli) return n; }
      const leti = letani && bitu(ja) + r === 3;
      for (let z = 0; z < N; z++) if (ja >> z & 1) { const kam = leti ? volno : SB[z] & volno; for (let i = 0; i < N; i++) if (kam >> i & 1) pridej(z + 1, i); }
      return n;
    };
    /* ja/on = kameny hráče na tahu a soupeře, h = kdo je na tahu */
    const ab = (ja, on, rj, ro, h, hl, a, b, ply) => {
      if (++uzly % 2048 === 0 && (o.cas && Date.now() - start > o.cas || o.uzly && uzly > o.uzly)) stop = true;
      if (stop) return 0;
      if (bitu(ja) + rj < 3) return -VYHRA + ply;
      if (plna && (ja | on) === VSE) return 0;
      const k = h ? klic(on, ja, ro, rj, h) : klic(ja, on, rj, ro, h);
      if (ply && (!rj || kdykoli) && cesta.has(k)) return 0;
      const ix = (k % 262139) | 0; let tt = -1;
      if (TK[ix] === k) {
        tt = TT[ix]; const i = TI[ix], hh = i >> 2, dr = i & 3; let v = TH[ix];
        if (v > VYHRA - 500) v -= ply; else if (v < -VYHRA + 500) v += ply;
        if (ply && hh >= hl && (dr === 0 || dr === 1 && v >= b || dr === 2 && v <= a)) return v;
      }
      const sez = zas[ply]; const n = hl > 0 || ply < 1 ? gen(ja, on, rj, sez) : -1;
      if (n === 0) return -VYHRA + ply;
      if (n < 0) {
        let muze = 0;                                // zablokovaný hráč prohrál i na konci výpočtu
        if (!rj && !(letani && bitu(ja) === 3)) { const volno = VSE & ~(ja | on); for (let i = 0; i < N && !muze; i++) if (ja >> i & 1) muze = SB[i] & volno; if (!muze) return -VYHRA + ply; }
        return hodnota(ja, on, rj, ro, letani, V);
      }
      const skore = t => t === tt ? 1e9 : (t >> 10 ? 1e8 : 0) + historie[t & 1023];
      cesta.add(k);
      let nej = -Infinity, nt = 0; const a0 = a;
      for (let i = 0; i < n; i++) {
        let m = i, ms = skore(sez[i]);
        for (let j = i + 1; j < n; j++) { const q = skore(sez[j]); if (q > ms) { ms = q; m = j; } }
        const t = sez[m]; sez[m] = sez[i]; sez[i] = t;
        const z = t & 31, na = t >> 5 & 31, c = t >> 10;
        const nj = (z ? ja & ~(1 << z - 1) : ja) | 1 << na, non = c ? on & ~(1 << c - 1) : on;
        const dal = hl - 1 + (c && ply < 8 && hl === 1 ? 1 : 0);
        let v;
        if (i === 0) v = -ab(non, nj, ro, z ? rj : rj - 1, 1 - h, dal, -b, -a, ply + 1);
        else { v = -ab(non, nj, ro, z ? rj : rj - 1, 1 - h, dal, -a - 1, -a, ply + 1); if (v > a && v < b) v = -ab(non, nj, ro, z ? rj : rj - 1, 1 - h, dal, -b, -a, ply + 1); }
        if (stop) break;
        if (v > nej) { nej = v; nt = t; }
        if (v > a) a = v;
        if (a >= b) { historie[t & 1023] += hl * hl; break; }
      }
      cesta.delete(k); if (s.hist.includes(k)) cesta.add(k);
      if (stop) return 0;
      let u = nej; if (u > VYHRA - 500) u += ply; else if (u < -VYHRA + 500) u -= ply;
      TK[ix] = k; TH[ix] = u; TI[ix] = hl << 2 | (nej <= a0 ? 2 : nej >= b ? 1 : 0); TT[ix] = nt;
      return nej;
    };
    const h = s.naTahu, vse = tahy(s), koren = vse.map(t => ({ t, v: 0 })), rnd = o.nahoda || Math.random;
    for (let i = koren.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [koren[i], koren[j]] = [koren[j], koren[i]]; }
    let hotovo = 0;
    for (let hl = 1; hl <= (o.hloubka || 40); hl++) {
      let a = -Infinity; const presne = !!o.sum;
      for (const k of koren) {
        const { z, na, ber } = k.t, nj = (z >= 0 ? s.d[h] & ~(1 << z) : s.d[h]) | 1 << na, non = ber >= 0 ? s.d[1 - h] & ~(1 << ber) : s.d[1 - h];
        const rj = z >= 0 ? s.ruka[h] : s.ruka[h] - 1;
        let v;
        if (a === -Infinity || presne) v = -ab(non, nj, s.ruka[1 - h], rj, 1 - h, hl - 1, -Infinity, Infinity, 1);
        else { v = -ab(non, nj, s.ruka[1 - h], rj, 1 - h, hl - 1, -a - 1, -a, 1); if (v > a && !stop) v = -ab(non, nj, s.ruka[1 - h], rj, 1 - h, hl - 1, -Infinity, -a, 1); }
        if (stop) break;
        k.n = v; if (v > a) a = v; else if (!presne) k.n = Math.min(v, a - 1e-3);
      }
      if (stop) { // rozdělaná hloubka: vezme se jen to, co už předběhlo dosavadní nejlepší tah
        const hot = koren.filter(k => k.n !== undefined); if (hot.length) { const m = hot.reduce((x, y) => y.n > x.n ? y : x); koren.splice(koren.indexOf(m), 1); koren.unshift(m); }
        break;
      }
      for (const k of koren) { k.v = k.n; k.n = undefined; }
      koren.sort((x, y) => y.v - x.v); hotovo = hl;
      if (Math.abs(koren[0].v) > VYHRA - 500 || koren.length === 1 && !o.sum) break;
    }
    if (o.sum) { for (const k of koren) k.v += (rnd() - .5) * o.sum; koren.sort((x, y) => y.v - x.v); }
    return { tah: koren[0].t, hodnota: koren[0].v, hloubka: hotovo, uzly };
  }
  /* Malý mlýn je dost malý na úplné vyřešení: všechny dosažitelné pozice, od konce dozadu. Hodnota ±(VYHRA − zbývající půltahy), 0 = remíza. */
  const reseni = {};
  function vyresMaly(volby) {
    const jm = (volby.letani ? 'L' : 'P') + (volby.bezStredu ? 'S' : ''); if (reseni[jm]) return reseni[jm];
    const ix = new Map(), P = [], pridej = s => { const k = klicStavu(s); let i = ix.get(k); if (i === undefined) { i = P.length; ix.set(k, i); P.push({ s, dal: null, v: 0 }); } return i; };
    pridej(novy({ druh: 'maly', letani: !!volby.letani, bezStredu: !!volby.bezStredu }));
    for (let i = 0; i < P.length; i++) {
      const p = P[i], h = p.s.naTahu;
      if (vMlynu3(p.s.d[1 - h])) { p.v = -VYHRA; p.dal = []; continue; }
      p.dal = tahy(p.s).map(t => { const d = p.s.d.slice(), ruka = p.s.ruka.slice(); if (t.z < 0) ruka[h]--; else d[h] &= ~(1 << t.z); d[h] |= 1 << t.na; return pridej({ volby: p.s.volby, d, ruka, naTahu: 1 - h, vysledek: null }); });
      if (!p.dal.length) p.v = -VYHRA;
    }
    for (let n = 1, zmena = true; zmena || n < 3; n++) {        // v kole n se najdou výhry a prohry na n půltahů
      const nove = []; zmena = false;
      for (const p of P) if (!p.v) {
        let vsechno = true, vyhra = false;
        for (const j of p.dal) { const v = P[j].v; if (v < 0) vyhra = true; if (v <= 0) vsechno = false; }
        if (vyhra) nove.push([p, VYHRA - n]); else if (vsechno) nove.push([p, -VYHRA + n]);
      }
      for (const [p, v] of nove) { p.v = v; zmena = true; }
    }
    return reseni[jm] = { pozic: P.length, hodnota: s => { const i = ix.get(klicStavu(s)); return i === undefined ? undefined : P[i].v; } };
  }
  const vMlynu3 = d => VARIANTY.maly.MASKY.some(m => (d & m) === m);
  function hledejMaly(s, o) {
    const R = vyresMaly(s.volby), rnd = o.nahoda || Math.random, dohled = o.cas || o.uzly ? 99 : o.hloubka || 99;
    const koren = tahy(s).map(t => { const n = provedBez(s, t); let v = n.vysledek && n.vysledek.duvod === 'rada' ? VYHRA - 1 : -R.hodnota(n); if (v > 0) v -= n.vysledek ? 0 : 1; else if (v < 0) v += 1; return { t, v }; });
    for (const k of koren) if (VYHRA - Math.abs(k.v) > dohled) k.v = 0;               // slabší úroveň vidí jen pár tahů dopředu
    for (let i = koren.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [koren[i], koren[j]] = [koren[j], koren[i]]; }
    koren.sort((a, b) => b.v - a.v);
    if (o.chyba && rnd() < o.chyba) koren.unshift(koren.splice(Math.floor(rnd() * koren.length), 1)[0]);
    return { tah: koren[0].t, hodnota: koren[0].v, hloubka: 99, uzly: R.pozic, presne: true };
  }
  const UROVNE = { 1: { hloubka: 2, sum: 110 }, 2: { hloubka: 4, sum: 14 }, 3: { cas: 1400 } }, UROVNE_MALY = { 1: { hloubka: 2, chyba: .25 }, 2: { hloubka: 4 }, 3: {} };
  /* žebříček pro přizpůsobivého soupeře, změřený zápasy sousedních stupňů (_test/stare_deskovky_zebricek.js) */
  const STUPNE = [{ hloubka: 1, sum: 420 }, { hloubka: 1, sum: 220 }, { hloubka: 2, sum: 150, smes: .5 }, { hloubka: 2, sum: 150 }, { hloubka: 2, sum: 90 }, { hloubka: 3, sum: 50, smes: .5 }, { hloubka: 3, sum: 50, smes: .2 }, { hloubka: 4, sum: 14 }, { uzly: 60000 }, { uzly: 400000, cas: 1500 }];
  const STUPNE_MALY = [{ hloubka: 1, chyba: .5 }, { hloubka: 2, chyba: .3 }, { hloubka: 2 }, { hloubka: 4 }, { hloubka: 6 }, {}];
  const stupne = volby => volby && volby.druh === 'maly' ? STUPNE_MALY : STUPNE;
  const souper = (s, uroven, o) => hledej(s, smichej(Object.assign({}, uroven ? (varianta(s).rada ? UROVNE_MALY : UROVNE)[uroven] : null, o)));
  /* mezistupeň: s pravděpodobností smes se táhne po výpočtu o půltah kratším */
  const smichej = o => { if (o.smes && (o.nahoda || Math.random)() < o.smes) o.hloubka--; return o; };
  const JISTE = VYHRA - 500;                       // od téhle hodnoty jde o vynucený konec
  /* půltahů do vynuceného konce, 0 = nic vynuceného */
  const doKonce = v => Math.abs(v) >= JISTE ? VYHRA - Math.abs(v) : 0;
  /* z pohledu hráče h: vyhlídky pro nabídku remízy */
  const vyhlidky = (s, h) => { const v = hodnota(s.d[s.naTahu], s.d[1 - s.naTahu], s.ruka[s.naTahu], s.ruka[1 - s.naTahu], s.volby.letani, varianta(s)); return s.naTahu === h ? v : -v; };

  const API = { JMENA, SOUSEDE, MLYNY, VARIANTY, varianta, novy, tahy, proved, provedBez, faze, vMlynu, kBrani, bitu, zapisTahu, stejny, souper, hledej, vyhlidky, klicStavu, vyresMaly, stupne, JISTE, VYHRA, doKonce };
  if (uzel) module.exports = API;
  g.STARE_MLYN = API;
})(typeof self !== 'undefined' ? self : globalThis);
