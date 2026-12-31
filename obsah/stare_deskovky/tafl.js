/* Hnefatafl – pět variant (Brandubh 7×7, Tablut a zjednodušený tablut 9×9, kodaňský a velšský tawlbwrdd 11×11): pravidla, tahy, zápis a počítačový soupeř. Bez DOM.
   Deska: Int8Array(n*n), 0 prázdno, 1 útočník, 2 obránce, 3 král; index = řádek*n + sloupec, řádek 0 nahoře.
   Hráč 0 = útočníci, 1 = obránci s králem; začínají útočníci, jen u zjednodušeného tablutu král. Tah = { z, na }. */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;

  /* cil: kam utíká král; kral: jak se zajímá (viz kralZajat); stena: štítová zeď; pevnost: pevnost na okraji; linne10: zajetí obránce o obsazený trůn;
     bezTrunu: prostřední pole je obyčejné; zacina: kdo má první tah */
  const VARIANTY = {
    brandubh: { n: 7, cil: 'roh', kral: 'dva', rohy: true, plan: ['...U...', '...U...', '...O...', 'UUOKOUU', '...O...', '...U...', '...U...'] },
    tablut: { n: 9, cil: 'okraj', kral: 'linne', rohy: false, linne10: true,
      plan: ['...UUU...', '....U....', '....O....', 'U...O...U', 'UUOOKOOUU', 'U...O...U', '....O....', '....U....', '...UUU...'] },
    kodan: { n: 11, cil: 'roh', kral: 'ctyri', rohy: true, stena: true, pevnost: true,
      plan: ['...UUUUU...', '.....U.....', '...........', 'U....O....U', 'U...OOO...U', 'UU.OOKOO.UU', 'U...OOO...U', 'U....O....U', '...........', '.....U.....', '...UUUUU...'] },
    trh: { n: 9, cil: 'okraj', kral: 'dva', rohy: false, bezTrunu: true, zacina: 1,
      plan: ['...UUU...', '....U....', '....O....', 'U...O...U', 'UUOOKOOUU', 'U...O...U', '....O....', '....U....', '...UUU...'] },
    tawl: { n: 11, cil: 'okraj', kral: 'dva', rohy: false, bezTrunu: true,
      plan: ['....UUU....', '....U.U....', '.....U.....', '.....O.....', 'UU..OOO..UU', 'U.UOOKOOU.U', 'UU..OOO..UU', '.....O.....', '.....U.....', '....U.U....', '....UUU....'] },
  };
  const PISMENA = 'abcdefghijk';
  for (const [id, V] of Object.entries(VARIANTY)) {
    const n = V.n; V.id = id; V.trun = V.bezTrunu ? -1 : (n * n - 1) / 2; V.zacina = V.zacina || 0; V.rohyPole = [0, n - 1, n * (n - 1), n * n - 1];
    V.jeRoh = new Uint8Array(n * n); if (V.rohy) V.rohyPole.forEach(i => { V.jeRoh[i] = 1; });
    V.okraj = new Uint8Array(n * n); V.zakaz = new Uint8Array(n * n);
    /* sousedé ve směrech vpravo, vlevo, dolů, nahoru; −1 = mimo */
    V.sous = new Int16Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      const r = i / n | 0, c = i % n;
      V.okraj[i] = +(!r || !c || r === n - 1 || c === n - 1);
      V.zakaz[i] = +(i === V.trun || V.jeRoh[i]);
      V.sous[4 * i] = c < n - 1 ? i + 1 : -1; V.sous[4 * i + 1] = c ? i - 1 : -1; V.sous[4 * i + 2] = r < n - 1 ? i + n : -1; V.sous[4 * i + 3] = r ? i - n : -1;
    }
    V.start = Int8Array.from(V.plan.join('').replace(/\./g, '0').replace(/U/g, '1').replace(/O/g, '2').replace(/K/g, '3'), Number);
    V.nazvy = i => PISMENA[i % n] + (n - (i / n | 0));
  }

  const klicDesky = (d, h) => h + String.fromCharCode.apply(null, d.map(x => x + 48));
  function novy(volby) {
    const v = Object.assign({ varianta: 'brandubh' }, volby || {}), V = VARIANTY[v.varianta];
    const d = new Int8Array(V.start);
    return { volby: v, d, naTahu: V.zacina, hist: [klicDesky(d, V.zacina)], bez: 0, vysledek: null, sebrano: [0, 0] };
  }
  const varianta = s => VARIANTY[s.volby.varianta];

  function tahyZ(V, d, z) {
    const p = d[z], ven = [];
    if (!p) return ven;
    for (let k = 0; k < 4; k++) {
      let i = V.sous[4 * z + k];
      while (i >= 0 && !d[i]) {                      // prázdným trůnem se prochází, stát na něm a v rohu smí jen král
        if (p === 3 || !V.zakaz[i]) ven.push(i);
        else if (V.jeRoh[i]) break;
        i = V.sous[4 * i + k];
      }
    }
    return ven;
  }
  function tahy(s) {
    if (s.vysledek) return [];
    return vsechnyTahy(varianta(s), s.d, s.naTahu);
  }
  function vsechnyTahy(V, d, h) {
    const ven = [];
    for (let z = 0; z < d.length; z++) if (d[z] && (d[z] === 1) === (h === 0)) for (const na of tahyZ(V, d, z)) ven.push({ z, na });
    return ven;
  }

  /* Je král na poli k zajatý? na = pole, kam právě táhl útočník (past zavírá tahem) */
  function kralZajat(V, d, k, na) {
    const S = V.sous, t = V.trun;
    if (V.kral === 'ctyri' || k === t) {
      if (V.okraj[k]) return false;
      for (let i = 0; i < 4; i++) { const q = S[4 * k + i]; if (d[q] !== 1 && !(q === t && !d[q])) return false; }
      return true;
    }
    if (V.kral === 'linne') {
      let vedle = false; for (let i = 0; i < 4; i++) if (S[4 * k + i] === t) vedle = true;
      if (vedle) { for (let i = 0; i < 4; i++) { const q = S[4 * k + i]; if (q !== t && d[q] !== 1) return false; } return true; }
    }
    for (let i = 0; i < 4; i++) if (S[4 * k + i] === na) { const q = S[4 * k + (i ^ 1)]; return q >= 0 && (d[q] === 1 || V.jeRoh[q] === 1); }   // trůn proti králi nepůsobí
    return false;
  }
  /* Které kameny padnou po tahu na pole na (kámen už tam stojí). Král v seznamu = zajetí krále. */
  function zajeti(V, d, na) {
    const ja = d[na] === 1, S = V.sous, ven = [];
    for (let i = 0; i < 4; i++) {
      const q = S[4 * na + i]; if (q < 0 || !d[q] || (d[q] === 1) === ja) continue;
      if (d[q] === 3) { if (kralZajat(V, d, q, na)) ven.push(q); continue; }
      const r = S[4 * q + i]; if (r < 0) continue;
      let past = d[r] ? (d[r] === 1) === ja : V.jeRoh[r] === 1 || r === V.trun;
      if (!past && V.linne10 && ja && r === V.trun && d[r] === 3) {     // Linné, pravidlo 10: král na trůnu, na třech stranách útočníci
        let u = 0; for (let k = 0; k < 4; k++) if (d[S[4 * r + k]] === 1) u++;
        past = u === 3;
      }
      if (past) ven.push(q);
    }
    if (V.stena) stitovaZed(V, d, na, ja, ven);
    return ven;
  }
  /* Řada dvou a více kamenů na okraji: sevřená z obou konců (jeden smí zastoupit roh) a proti každému stojí soupeř. */
  function stitovaZed(V, d, na, ja, ven) {
    const S = V.sous, muj = i => i >= 0 && d[i] && (d[i] === 1) === ja, cizi = i => i >= 0 && d[i] && (d[i] === 1) !== ja;
    for (let ven1 = 0; ven1 < 4; ven1++) {                      // ven1 = směr ven z desky, dov = směr dovnitř
      const dov = ven1 ^ 1, podel = ven1 < 2 ? [2, 3] : [0, 1], zacatky = [];
      if (S[4 * na + ven1] < 0) { for (const p of podel) { const q = S[4 * na + p]; if (cizi(q)) zacatky.push(q); } }
      else { const q = S[4 * na + ven1]; if (S[4 * q + ven1] < 0 && cizi(q)) zacatky.push(q); }
      for (const z of zacatky) {
        const rada = [z]; let rohu = 0, ok = true;
        for (const p of podel) {
          let q = S[4 * z + p];
          while (cizi(q)) { rada.push(q); q = S[4 * q + p]; }
          if (!muj(q)) { if (q >= 0 && !d[q] && V.jeRoh[q]) rohu++; else ok = false; }
        }
        if (!ok || rohu > 1 || rada.length < 2 || !rada.every(q => muj(S[4 * q + dov]))) continue;
        for (const q of rada) if (d[q] !== 3 && !ven.includes(q)) ven.push(q);
      }
    }
  }

  /* Útočníci kolem krále a všech zbylých obránců uzavřeli souvislý kruh: z okraje se k žádnému bílému nejde dostat jinak než přes útočníky */
  const fr = new Int16Array(200), vid = new Uint8Array(200);
  function obkliceni(V, d) {
    const S = V.sous, N = d.length; let k = 0; vid.fill(0);
    for (let i = 0; i < N; i++) if (V.okraj[i] && d[i] !== 1) { if (d[i]) return false; fr[k++] = i; vid[i] = 1; }
    for (let j = 0; j < k; j++) for (let s = 0; s < 4; s++) {
      const q = S[4 * fr[j] + s]; if (q < 0 || vid[q] || d[q] === 1) continue;
      if (d[q]) return false;
      vid[q] = 1; fr[k++] = q;
    }
    return true;
  }
  /* Pevnost na okraji (kodaňská pravidla 6b): král se dotýká okraje, může se hnout a hradbu nejde prorazit.
     Hledá se největší množina obránců, které útočníci nemohou zajmout, a vnitřek, kam se nedostanou. */
  function pevnost(V, d) {
    const k = d.indexOf(3), S = V.sous, N = d.length;
    if (k < 0 || !V.okraj[k]) return false;
    const pevny = new Uint8Array(N); for (let i = 0; i < N; i++) pevny[i] = +(d[i] === 2);
    for (;;) {
      const uvnitr = new Uint8Array(N), f = [k]; uvnitr[k] = 1;
      for (let j = 0; j < f.length; j++) for (let s = 0; s < 4; s++) { const q = S[4 * f[j] + s]; if (q < 0 || uvnitr[q] || pevny[q]) continue; if (d[q] === 1) return false; uvnitr[q] = 1; f.push(q); }
      const bezp = i => i < 0 || (pevny[i] || uvnitr[i]) && !(V.zakaz[i] && !d[i]);        // prázdný trůn a roh pomáhají útočníkům
      const pryc = [];
      for (let i = 0; i < N; i++) if (pevny[i]) {
        const vod = S[4 * i] >= 0 && S[4 * i + 1] >= 0 && !bezp(S[4 * i]) && !bezp(S[4 * i + 1]);
        const svi = S[4 * i + 2] >= 0 && S[4 * i + 3] >= 0 && !bezp(S[4 * i + 2]) && !bezp(S[4 * i + 3]);
        if (vod || svi) pryc.push(i);
      }
      for (let ven1 = 0; ven1 < 4; ven1++) {                     // štítová zeď proti hradbě stojící na okraji
        const dov = ven1 ^ 1, p = ven1 < 2 ? 2 : 0;
        for (let i = 0; i < N; i++) {
          const clen = x => x >= 0 && (pevny[x] || x === k);
          if (S[4 * i + ven1] >= 0 || !clen(i) || clen(S[4 * i + p + 1])) continue;
          const rada = []; let q = i; while (clen(q)) { rada.push(q); q = S[4 * q + p]; }
          const kraj = x => x >= 0 && !bezp(x);
          if (rada.length > 1 && kraj(S[4 * i + p + 1]) && kraj(q) && rada.every(x => !bezp(S[4 * x + dov]))) pryc.push(...rada.filter(x => x !== k));
        }
      }
      if (!pryc.length) {
        for (let s = 0; s < 4; s++) { const q = S[4 * k + s]; if (q >= 0 && !d[q]) return true; }
        return false;
      }
      for (const i of pryc) pevny[i] = 0;
    }
  }

  const utekl = (V, k) => V.cil === 'okraj' ? V.okraj[k] === 1 : V.jeRoh[k] === 1;
  function proved(s, t) {
    const V = varianta(s);
    if (s.vysledek || !(s.d[t.z] && (s.d[t.z] === 1) === (s.naTahu === 0)) || !tahyZ(V, s.d, t.z).includes(t.na)) throw new Error('hnefatafl: nedovolený tah ' + JSON.stringify(t));
    const d = new Int8Array(s.d), h = s.naTahu;
    d[t.na] = d[t.z]; d[t.z] = 0;
    const padli = zajeti(V, d, t.na), kral = padli.some(i => d[i] === 3);
    if (!kral) for (const i of padli) d[i] = 0;
    const n = { volby: s.volby, d, naTahu: 1 - h, hist: padli.length ? [] : s.hist.slice(), bez: padli.length ? 0 : s.bez + 1, vysledek: null, sebrano: s.sebrano.slice(), padli };
    n.sebrano[1 - h] += padli.length - (kral ? 1 : 0);
    const k = klicDesky(d, n.naTahu); n.hist.push(k);
    if (kral) n.vysledek = { vitez: 0, duvod: 'zajat' };
    else if (h === 1 && utekl(V, d.indexOf(3))) n.vysledek = { vitez: 1, duvod: V.cil };
    else if (h === 1 && V.pevnost && pevnost(V, d)) n.vysledek = { vitez: 1, duvod: 'pevnost' };
    else if (h === 0 && obkliceni(V, d)) n.vysledek = { vitez: 0, duvod: 'obkliceni' };
    else if (!vsechnyTahy(V, d, n.naTahu).length) n.vysledek = { vitez: h, duvod: 'bezTahu' };
    else if (n.hist.filter(x => x === k).length >= 3) n.vysledek = { vitez: 0, duvod: 'opakovani' };
    return n;
  }
  /* pro varování v rozhraní: kolikrát už pozice po tahu nastala */
  function opakovani(s, t) {
    const V = varianta(s), d = new Int8Array(s.d); d[t.na] = d[t.z]; d[t.z] = 0;
    if (zajeti(V, d, t.na).length) return 0;
    const k = klicDesky(d, 1 - s.naTahu); return s.hist.filter(x => x === k).length;
  }
  function zapisTahu(s, t, padli) {
    const V = varianta(s); if (!padli) { const d = new Int8Array(s.d); d[t.na] = d[t.z]; d[t.z] = 0; padli = zajeti(V, d, t.na); }
    return V.nazvy(t.z) + '-' + V.nazvy(t.na) + (padli.length ? 'x' + padli.map(V.nazvy).join(',') : '');
  }

  // ---------- soupeř ----------
  const VYHRA = 100000, VEL = 1 << 18;
  let ZOB = null, TA, TB, TH, TI, TT;
  function pripravTabulky() {
    if (ZOB) return; let x = 987654321;
    const r = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x | 0; };
    ZOB = [new Int32Array(121 * 4 + 1).map(r), new Int32Array(121 * 4 + 1).map(r)];
    TA = new Int32Array(VEL); TB = new Int32Array(VEL); TH = new Int32Array(VEL); TI = new Int16Array(VEL); TT = new Int32Array(VEL);
  }
  /* strážná pole u rohů: odtud útočníci drží útěk */
  for (const V of Object.values(VARIANTY)) {
    V.straz = new Int8Array(V.n * V.n); if (!V.rohy) continue;
    const n = V.n, o = n === 7 ? [[1, 1, 9], [0, 1, 5], [1, 0, 5]] : [[1, 1, 12], [0, 2, 12], [2, 0, 12]];
    for (const [r, c, w] of o) for (const R of [r, n - 1 - r]) for (const C of [c, n - 1 - c]) V.straz[R * n + C] = w;
  }
  const kb = new Int16Array(130), kd = new Int8Array(130);
  /* z pohledu útočníků */
  function hodnota(V, d, k, naTahu) {
    const S = V.sous, N = d.length; let u = 0, o = 0, v = 0;
    for (let i = 0; i < N; i++) { const x = d[i]; if (x === 1) { u++; v += V.straz[i]; } else if (x === 2) o++; }
    v += u * V.vU - o * V.vO;
    // kolika tahy je král u cíle (jen přes prázdná pole), nejvýš 3
    kd.fill(0, 0, N); let konec = 1, dal = 99, cest = 0, cest2 = 0, pohyb = 0; kb[0] = k; kd[k] = 1;
    for (let j = 0; j < konec; j++) {
      const z = kb[j], h = kd[z]; if (h >= 4 || h > dal) break;
      for (let s = 0; s < 4; s++) { let q = S[4 * z + s]; while (q >= 0 && !d[q]) { if (h === 1) pohyb++; if (!kd[q]) { kd[q] = h + 1; if (utekl(V, q)) { if (dal === 99) dal = h; } else kb[konec++] = q; } if (utekl(V, q)) { if (h === 1) cest++; else if (h === 2) cest2++; if (V.cil === 'okraj') break; } q = S[4 * q + s]; } }
    }
    if (dal === 1) { if (naTahu === 1) return -VYHRA + 400; v -= cest > 1 ? 1800 : 150; }
    else if (dal === 2) v -= 40 + Math.min(cest2, 6) * V.vC;
    else if (dal === 3) v -= 18;
    v -= Math.min(pohyb, 12) * 2;
    let kolem = 0; for (let s = 0; s < 4; s++) { const q = S[4 * k + s]; if (q >= 0 && (d[q] === 1 || q === V.trun && !d[q])) kolem++; }
    v += kolem * V.vK;
    // kruh: kolik polí a okrajů má král ještě dosažitelných, když útočníci stojí
    let obl = 1, okr = 0; vid.fill(0); fr[0] = k; vid[k] = 1;
    for (let j = 0; j < obl; j++) { if (V.okraj[fr[j]]) okr++; for (let s = 0; s < 4; s++) { const q = S[4 * fr[j] + s]; if (q >= 0 && !vid[q] && d[q] !== 1) { vid[q] = 1; fr[obl++] = q; } } }
    if (!okr) { if (obkliceni(V, d)) return VYHRA - 400; v += 260; }
    v -= obl * V.vR + okr * V.vE;
    // kvadranty: útočníci mají stát kolem krále ze všech stran
    const n = V.n, kr = k / n | 0, kc = k % n; let a = 0, b = 0, c = 0, e = 0;
    for (let i = 0; i < N; i++) if (d[i] === 1) { const r = i / n | 0, q = i % n; if (r < kr) a++; else if (r > kr) b++; if (q < kc) c++; else if (q > kc) e++; }
    v += (Math.min(a, 4) + Math.min(b, 4) + Math.min(c, 4) + Math.min(e, 4)) * 5;
    return v;
  }
  Object.assign(VARIANTY.brandubh, { vU: 50, vO: 90, vC: 10, vK: 14, vR: 1, vE: 1 });
  Object.assign(VARIANTY.tablut, { vU: 40, vO: 75, vC: 16, vK: 14, vR: 1, vE: 2 });
  Object.assign(VARIANTY.trh, { vU: 40, vO: 75, vC: 16, vK: 10, vR: 1, vE: 2 });
  Object.assign(VARIANTY.tawl, { vU: 40, vO: 66, vC: 14, vK: 10, vR: 1.5, vE: 3 });
  Object.assign(VARIANTY.kodan, { vU: 40, vO: 66, vC: 12, vK: 16, vR: 1.5, vE: 5 });

  function hledej(s, o) {
    pripravTabulky(); TA.fill(0); TB.fill(0);
    const V = varianta(s), S = V.sous, d = new Int8Array(s.d), N = d.length, start = Date.now(), rnd = o.nahoda || Math.random;
    let uzly = 0, stop = false, k = d.indexOf(3), ha = 0, hb = 0;
    const Z0 = ZOB[0], Z1 = ZOB[1], xor = (i, p) => { ha ^= Z0[4 * i + p]; hb ^= Z1[4 * i + p]; };
    for (let i = 0; i < N; i++) if (d[i]) xor(i, d[i]);
    if (s.naTahu) { ha ^= Z0[484]; hb ^= Z1[484]; }
    const klic = () => ha + ':' + hb, cesta = new Map();
    // dosavadní pozice partie: opakování je pro obránce špatné
    for (const h of s.hist) { let a = 0, b = 0; for (let i = 0; i < N; i++) { const p = h.charCodeAt(i + 1) - 48; if (p) { a ^= Z0[4 * i + p]; b ^= Z1[4 * i + p]; } } if (h[0] === '1') { a ^= Z0[484]; b ^= Z1[484]; } const q = a + ':' + b; cesta.set(q, (cesta.get(q) || 0) + 1); }
    const hist = new Int32Array(N * N * 2), zas = [], killer = new Int32Array(80);
    for (let i = 0; i < 80; i++) zas.push(new Int32Array(900));
    const gen = (h, sez) => {
      let m = 0;
      for (let z = 0; z < N; z++) {
        const p = d[z]; if (!p || (p === 1) !== (h === 0)) continue;
        for (let s4 = 0; s4 < 4; s4++) { let i = S[4 * z + s4]; while (i >= 0 && !d[i]) { if (p === 3 || !V.zakaz[i]) sez[m++] = z * N + i; i = S[4 * i + s4]; } }
      }
      return m;
    };
    const tahni = (z, na) => {
      const p = d[z]; d[na] = p; d[z] = 0; xor(z, p); xor(na, p); if (p === 3) k = na;
      const padli = zajeti(V, d, na); for (const i of padli) if (d[i] !== 3) { xor(i, d[i]); d[i] = 0; }
      ha ^= Z0[484]; hb ^= Z1[484];
      return padli;
    };
    const zpet = (z, na, padli, h) => {
      const p = d[na]; for (const i of padli) if (i !== k || p === 3) { d[i] = h ? 1 : 2; xor(i, d[i]); }
      d[z] = p; d[na] = 0; xor(z, p); xor(na, p); if (p === 3) k = z;
      ha ^= Z0[484]; hb ^= Z1[484];
    };
    const ab = (h, hl, a, b, ply, prodl) => {
      if (++uzly % 1024 === 0 && (o.cas && Date.now() - start > o.cas || o.uzly && uzly > o.uzly)) stop = true;
      if (stop) return 0;
      const ka = ha, kbb = hb, ix = (ha ^ hb >>> 7) & VEL - 1; let tt = -1;
      if (TA[ix] === ka && TB[ix] === kbb && TI[ix]) {
        tt = TT[ix]; const i = TI[ix], dr = i & 3; let v = TH[ix];
        if (v > VYHRA - 300) v -= ply; else if (v < -VYHRA + 300) v += ply;
        if ((i >> 2) >= hl && (dr === 3 || dr === 1 && v >= b || dr === 2 && v <= a)) return v;
      }
      if (hl <= 0) {
        const e = hodnota(V, d, k, h);
        if (h === 0 && e < -1000 && e > -VYHRA + 500 && prodl < 2) { hl = 1; prodl++; }   // král hrozí útěkem dvěma cestami: ověřit, jestli to útočníci zastaví
        else return h ? -e : e;
      }
      const sez = zas[ply], m = gen(h, sez); if (!m) return -VYHRA + ply;
      const kk = klic(); cesta.set(kk, (cesta.get(kk) || 0) + 1);
      let nej = -Infinity, nt = 0; const a0 = a, off = h * N * N;
      for (let i = 0; i < m; i++) {
        let mi = i, ms = -1;
        for (let j = i; j < m; j++) { const t = sez[j], q = t === tt ? 2e9 : (t === killer[ply] ? 1e6 : 0) + hist[off + t] + (V.okraj[t % N] && d[t / N | 0] === 3 ? 1e8 : 0); if (q > ms) { ms = q; mi = j; } }
        const t = sez[mi]; sez[mi] = sez[i]; sez[i] = t;
        const z = t / N | 0, na = t % N, padli = tahni(z, na);
        let v;
        if (padli.length && padli.includes(k) && h === 0) v = VYHRA - ply - 1;
        else if (h === 1 && d[na] === 3 && utekl(V, na)) v = VYHRA - ply - 1;
        else if (h === 1 && V.pevnost && V.okraj[k] && pevnost(V, d)) v = VYHRA - ply - 1;
        else {
          const op = cesta.get(klic()) || 0;
          if (op) v = h === 0 ? (op > 1 ? VYHRA - ply - 1 : 3000) : (op > 1 ? -VYHRA + ply + 1 : -3000);
          else {
            const dal = hl - 1;
            if (i === 0) v = -ab(1 - h, dal, -b, -a, ply + 1, prodl);
            else {
              const red = dal > 1 && i > 8 && !padli.length ? 1 : 0;
              v = -ab(1 - h, dal - red, -a - 1, -a, ply + 1, prodl);
              if (red && v > a && !stop) v = -ab(1 - h, dal, -a - 1, -a, ply + 1, prodl);
              if (v > a && v < b && !stop) v = -ab(1 - h, dal, -b, -a, ply + 1, prodl);
            }
          }
        }
        zpet(z, na, padli, h);
        if (stop) break;
        if (v > nej) { nej = v; nt = t; }
        if (v > a) a = v;
        if (a >= b) { hist[off + t] += hl * hl; if (!padli.length) killer[ply] = t; break; }
      }
      const c = cesta.get(kk) - 1; if (c) cesta.set(kk, c); else cesta.delete(kk);
      if (stop) return 0;
      let u = nej; if (u > VYHRA - 300) u += ply; else if (u < -VYHRA + 300) u -= ply;
      TA[ix] = ka; TB[ix] = kbb; TH[ix] = u; TI[ix] = hl << 2 | (nej <= a0 ? 2 : nej >= b ? 1 : 3); TT[ix] = nt;
      return nej;
    };
    const h = s.naTahu, koren = tahy(s).map(t => ({ t, v: 0 }));
    for (let i = koren.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [koren[i], koren[j]] = [koren[j], koren[i]]; }
    let hotovo = 0;
    for (let hl = 1; hl <= (o.hloubka || 30); hl++) {
      let a = -Infinity;
      for (const x of koren) {
        const { z, na } = x.t, padli = tahni(z, na); let v;
        if (h === 0 && padli.includes(k)) v = VYHRA;
        else if (h === 1 && d[na] === 3 && utekl(V, na)) v = VYHRA;
        else if (h === 1 && V.pevnost && pevnost(V, d)) v = VYHRA;
        else if (h === 0 && obkliceni(V, d)) v = VYHRA;
        else {
          const op = cesta.get(klic()) || 0;
          if (op) v = h === 0 ? (op > 1 ? VYHRA : 150) : (op > 1 ? -VYHRA : -3000);     // útočníci opakování jen mírně vítají, ať se partie hýbe
          else if (a === -Infinity || o.sum) v = -ab(1 - h, hl - 1, -Infinity, Infinity, 1, 0);
          else { v = -ab(1 - h, hl - 1, -a - 1, -a, 1, 0); if (v > a && !stop) v = -ab(1 - h, hl - 1, -Infinity, -a, 1, 0); else if (!stop) v = Math.min(v, a - 1e-3); }
        }
        zpet(z, na, padli, h);
        if (stop) break;
        x.n = v; if (v > a) a = v;
      }
      if (stop) { const hot = koren.filter(x => x.n !== undefined); if (hot.length) { const m = hot.reduce((x, y) => y.n > x.n ? y : x); koren.splice(koren.indexOf(m), 1); koren.unshift(m); } break; }
      for (const x of koren) { x.v = x.n; x.n = undefined; }
      koren.sort((x, y) => y.v - x.v); hotovo = hl;
      if (koren[0].v > VYHRA - 300 || koren[0].v < -VYHRA + 300 || koren.length === 1) break;
    }
    if (o.sum) { for (const x of koren) if (Math.abs(x.v) < 2500) x.v += (rnd() - .5) * o.sum; koren.sort((x, y) => y.v - x.v); }
    return { tah: koren[0].t, hodnota: koren[0].v, hloubka: hotovo, uzly };
  }
  const UROVNE = { 1: { hloubka: 1, sum: 70 }, 2: { hloubka: 2, sum: 16 }, 3: { cas: 2000 } };
  /* žebříček pro přizpůsobivého soupeře, změřený zápasy sousedních stupňů (_test/stare_deskovky_zebricek.js) */
  const STUPNE = [{ hloubka: 1, sum: 340 }, { hloubka: 2, sum: 90, smes: .7 }, { hloubka: 2, sum: 90, smes: .35 }, { hloubka: 2, sum: 90 }, { hloubka: 2, sum: 16 }, { hloubka: 3, sum: 6, smes: .4 }, { hloubka: 3, sum: 6 }, { uzly: 70000, cas: 2500 }];
  const stupne = () => STUPNE;
  const souper = (s, uroven, o) => hledej(s, smichej(Object.assign({}, uroven ? UROVNE[uroven] : null, o)));
  /* mezistupeň: s pravděpodobností smes se táhne po výpočtu o půltah kratším */
  const smichej = o => { if (o.smes && (o.nahoda || Math.random)() < o.smes) o.hloubka--; return o; };
  const JISTE = VYHRA - 300, doKonce = v => Math.abs(v) >= JISTE ? Math.max(1, VYHRA - Math.abs(v)) : 0;
  const vyhlidky = (s, h) => { const v = hodnota(varianta(s), s.d, s.d.indexOf(3), s.naTahu); return h === 0 ? v : -v; };

  const API = { VARIANTY, novy, varianta, tahy, tahyZ, zajeti, obkliceni, pevnost, proved, opakovani, zapisTahu, klicDesky, souper, hledej, hodnota, vyhlidky, stupne, JISTE, VYHRA, doKonce };
  if (uzel) module.exports = API;
  g.STARE_TAFL = API;
})(typeof self !== 'undefined' ? self : globalThis);
