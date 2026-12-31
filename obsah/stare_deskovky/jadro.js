/* Staré deskové hry – společné jádro bez DOM: spravedlivé kostky, statistika hodů, partie jako seznam událostí
   (přehrání, zpět, uložení, zápis). Pravidla jednotlivých her jsou v mlyn.js, vrhcaby.js a tafl.js. */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const M = uzel ? require('./mlyn.js') : g.STARE_MLYN, V = uzel ? require('./vrhcaby.js') : g.STARE_VRHCABY, T = uzel ? require('./tafl.js') : g.STARE_TAFL;
  const HRY = { mlyn: M, vrhcaby: V, tafl: T };

  // ---------- kostky ----------
  /* Kryptografický generátor; bajty 252–255 se zahazují, aby každé oko mělo přesně stejnou šanci (252 = 6 × 42). */
  function hodKostkou(bajt) {
    const dalsi = bajt || (() => { const b = new Uint8Array(1); g.crypto.getRandomValues(b); return b[0]; });
    for (;;) { const b = dalsi(); if (b < 252) return b % 6 + 1; }
  }
  /* hody: [[a,b,kdo]…] kdo 0/1, u losování −1 (a = bílý, b = černý) */
  function statistika(hody) {
    const oka = [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]], soucet = [0, 0], hodu = [0, 0], dvojic = [0, 0];
    for (const [a, b, kdo] of hody) {
      if (kdo < 0) { oka[0][a - 1]++; oka[1][b - 1]++; continue; }      // losování je po jedné kostce, do průměru se nepočítá
      oka[kdo][a - 1]++; oka[kdo][b - 1]++; hodu[kdo]++; if (a === b) dvojic[kdo]++;
      soucet[kdo] += a === b ? 4 * a : a + b;
    }
    const celkem = oka[0].map((x, i) => x + oka[1][i]), n = celkem.reduce((a, b) => a + b, 0), cek = n / 6;
    const chi = n ? celkem.reduce((s, x) => s + (x - cek) ** 2 / cek, 0) : 0;
    return { oka, celkem, kostek: n, hodu, dvojic, prumer: soucet.map((s, i) => hodu[i] ? s / hodu[i] : 0), chi, p: n ? pChi5(chi) : 1 };
  }
  /* pravděpodobnost, že poctivé kostky dají aspoň takovou odchylku (chí-kvadrát, 5 stupňů volnosti) */
  function pChi5(x) {
    if (x <= 0) return 1;
    const s = Math.sqrt(x), erfc = z => { const t = 1 / (1 + .5 * z), r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (.37409196 + t * (.09678418 + t * (-.18628806 + t * (.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-.82215223 + t * .17087277))))))))); return r; };
    return Math.min(1, erfc(s / Math.SQRT2) + Math.sqrt(2 / Math.PI) * Math.exp(-x / 2) * (s + s * s * s / 3));
  }
  const OCEKAVANY_HOD = 49 / 6;                          // průměr polí na hod včetně dvojic

  // ---------- partie ----------
  /* { hra, volby, rezim:'pc'|'dva', uroven, clovek, udalosti:[], hody:[[a,b]…], vraceno, radil } */
  function novaPartie(hra, volby, dalsi) { return Object.assign({ v: 1, hra, volby, rezim: 'pc', uroven: 2, clovek: 0, udalosti: [], hody: [], vraceno: false, radil: false }, dalsi); }
  const pocatek = p => p.start ? zPozice(p.hra, p.volby, p.start) : HRY[p.hra].novy(p.volby);
  /* Pozice zapsaná krátce (úlohy, výuka). h = kdo je na tahu.
     mlýn { b: 'a7 d7', c: 'g1', r: [v ruce bílý, černý], h }, tafl { d: 'řádky/shora/dolů' (U útočník, O obránce, K král), h },
     vrhcáby { b: '6:5 8:3', c: '…', h, k: [hozené kostky] nebo dv: 1 (právě zdvojil) nebo nic (před hodem), kr: [hodnota, vlastník], sk: [skóre] }, pole čísluje každý ze své strany */
  function zPozice(hra, volby, q) {
    const s = HRY[hra].novy(volby); s.naTahu = q.h;
    if (hra === 'mlyn') { const N = M.varianta(s).JMENA; [q.b, q.c].forEach((t, h) => { s.d[h] = 0; for (const j of (t || '').split(' ').filter(Boolean)) { const i = N.indexOf(j); if (i < 0) throw new Error('pozice ' + j); s.d[h] |= 1 << i; } }); s.ruka = (q.r || [0, 0]).slice(); s.hist = [M.klicStavu(s)]; if (s.d[0] & s.d[1]) throw new Error('dva kameny na jednom místě'); }
    else if (hra === 'tafl') { s.d = Int8Array.from(q.d.replace(/\//g, ''), c => '.UOK'.indexOf(c)); const W = T.varianta(s); if (s.d.length !== W.n * W.n || s.d.some(x => x < 0) || s.d.filter(x => x === 3).length !== 1) throw new Error('pozice'); s.hist = [T.klicDesky(s.d, s.naTahu)]; }
    else {
      s.p = new Int8Array(52); [q.b, q.c].forEach((t, h) => { for (const x of (t || '').split(' ').filter(Boolean)) { const [i, n] = x.split(':').map(Number); s.p[h * 26 + i] = n; } const K = V.KAMENU[volby.varianta || 'klasik']; let n = 0; for (let i = 1; i < 26; i++) n += s.p[h * 26 + i]; if (n > K) throw new Error('mnoho kamenů'); s.p[h * 26] = K - n; });
      s.faze = 'hod'; if (q.kr) s.krychle = { hodnota: q.kr[0], vlastnik: q.kr[1] }; if (q.sk) s.skore = q.sk.slice(); if (q.k) return V.proved(s, { t: 'hod', k: q.k }); if (q.dv) return V.proved(s, { t: 'dvoj' }); }
    return s;
  }
  function doPozice(hra, s) {
    if (hra === 'mlyn') { const N = M.varianta(s).JMENA, v = d => N.filter((_, i) => d >> i & 1).join(' '), o = { b: v(s.d[0]), c: v(s.d[1]), h: s.naTahu }; if (s.ruka[0] || s.ruka[1]) o.r = s.ruka.slice(); return o; }
    if (hra === 'tafl') { const n = T.varianta(s).n; return { d: Array.from({ length: n }, (_, y) => Array.from(s.d.slice(y * n, y * n + n), x => '.UOK'[x]).join('')).join('/'), h: s.naTahu }; }
    const v = h => Array.from({ length: 25 }, (_, i) => s.p[h * 26 + i + 1] ? i + 1 + ':' + s.p[h * 26 + i + 1] : '').filter(Boolean).join(' '), o = { b: v(0), c: v(1), h: s.naTahu }; if (s.kostky) o.k = s.kostky.slice(); if (s.faze === 'nabidka') o.dv = 1; if (s.krychle.hodnota > 1) o.kr = [s.krychle.hodnota, s.krychle.vlastnik]; return o;
  }
  /* pevná řada pseudonáhodných čísel (jen pro výpočty, kostky partie hází hodKostkou) */
  function nahoda(x) { return () => { x = x + 0x6D2B79F5 | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- soupeř, který se přizpůsobuje ----------
  /* Každá varianta má svůj stupeň (desetinné číslo 1 až počet stupňů). Výhra ho zvedne, prohra sníží, remíza nechá.
     Prvních pár partií jsou kroky větší, u her s kostkami menší, protože jedna partie tam o síle řekne málo. */
  const krokStupne = (hra, partii, cil) => hra === 'vrhcaby' ? (partii < 4 ? .8 : partii < 12 ? .5 : .3) * (cil > 1 ? 1.4 : 1) : partii < 3 ? 1.5 : partii < 8 ? 1 : .5;
  const pocetStupnu = (hra, volby) => HRY[hra].stupne(volby).length;
  const prvniStupen = (hra, volby) => ({ s: Math.max(1, Math.round(pocetStupnu(hra, volby) * .4)), n: 0 });
  /* vysledek: 1 výhra člověka, 0 remíza, −1 prohra */
  function dalsiStupen(hra, volby, st, vysledek) { const n = pocetStupnu(hra, volby); return { s: Math.round(100 * Math.max(1, Math.min(n, st.s + vysledek * krokStupne(hra, st.n, volby.cil)))) / 100, n: st.n + 1 }; }
  function proved(hra, s, u) {
    if (!u || typeof u !== 'object') throw new Error('neplatná událost');
    if ((u.t === 'vzdat' || u.t === 'remiza') && (s.vysledek || hra === 'vrhcaby' || u.t === 'vzdat' && u.h !== 0 && u.h !== 1)) throw new Error('po konci partie se nehraje');
    if (u.t === 'vzdat') return Object.assign({}, s, { vysledek: { vitez: 1 - u.h, duvod: 'vzdano' } });
    if (u.t === 'remiza') return Object.assign({}, s, { vysledek: { vitez: -1, duvod: 'dohoda' } });
    return HRY[hra].proved(s, u);
  }
  /* všechny stavy partie; stavy[i] = před událostí i */
  function prehraj(p) { const s = [pocatek(p)]; for (const u of p.udalosti) s.push(proved(p.hra, s[s.length - 1], u)); return s; }
  const naTahu = (hra, s) => hra === 'vrhcaby' ? (s.faze === 'nabidka' ? 1 - s.naTahu : s.faze === 'konec' || s.faze === 'zacatek' ? -1 : s.naTahu) : s.vysledek ? -1 : s.naTahu;
  /* hod z partie: po vrácení tahu padne tentýž */
  function dalsiHod(p, s, bajt) { while (p.hody.length <= s.hodu) p.hody.push([hodKostkou(bajt), hodKostkou(bajt)]); return p.hody[s.hodu].slice(); }

  /* Uložená partie zvenku: ověří se přehráním, neplatná událost vyhodí chybu */
  function nacti(o) {
    const ma = (kde, k) => typeof k === 'string' && Object.hasOwn(kde, k);
    if (!o || o.v !== 1 || !ma(HRY, o.hra) || !Array.isArray(o.udalosti)) throw new Error('neznámý soubor');
    if (o.hra === 'tafl' && !ma(T.VARIANTY, o.volby && o.volby.varianta)) throw new Error('neznámá varianta');
    if (o.hra === 'mlyn' && o.volby && o.volby.druh && !ma(M.VARIANTY, o.volby.druh) || o.hra === 'vrhcaby' && o.volby && o.volby.varianta && !ma(V.VARIANTY, o.volby.varianta)) throw new Error('neznámá varianta');
    const p = novaPartie(o.hra, o.volby || {}, { rezim: o.rezim === 'dva' ? 'dva' : 'pc', uroven: [0, 1, 2, 3].includes(o.uroven) ? o.uroven : 2, clovek: o.clovek ? 1 : 0, udalosti: o.udalosti, vraceno: !!o.vraceno, radil: !!o.radil,
      hody: (Array.isArray(o.hody) ? o.hody : []).filter(h => Array.isArray(h) && h.length === 2 && h.every(x => x >= 1 && x <= 6 && x % 1 === 0)) });
    if (p.uroven === 0) { const n = pocetStupnu(p.hra, p.volby); p.stupen = o.stupen >= 1 && o.stupen <= n ? Math.round(o.stupen) : Math.round(prvniStupen(p.hra, p.volby).s); }
    if (o.start) p.start = o.start;
    if (o.hra === 'vrhcaby') { const c = p.volby.cil; if (![0, 1, 3, 5, 7].includes(c)) throw new Error('neznámá délka'); }
    prehraj(p); return p;
  }

  /* Řádky zápisu: [{ i: index události, kdo, text }] */
  function zapis(p, stavy) {
    const r = [], s = stavy || prehraj(p); let hod = '';
    p.udalosti.forEach((u, i) => {
      const a = s[i], b = s[i + 1];
      if (u.t === 'vzdat') r.push({ i, kdo: u.h, druh: 'vzdat', text: '' });
      else if (u.t === 'remiza') r.push({ i, kdo: -1, druh: 'remiza', text: '' });
      else if (p.hra === 'mlyn') r.push({ i, kdo: a.naTahu, druh: 'tah', text: M.zapisTahu(u, p.volby.druh) });
      else if (p.hra === 'tafl') r.push({ i, kdo: a.naTahu, druh: 'tah', text: T.zapisTahu(a, u, b.padli) });
      else if (u.t === 'zac') { if (u.k[0] === u.k[1]) r.push({ i, kdo: -1, druh: 'los', text: u.k.join('') }); hod = u.k; }
      else if (u.t === 'hod') hod = u.k;
      else if (u.t === 'tah') r.push({ i, kdo: a.naTahu, druh: 'tah', hod: hod[0] >= hod[1] ? hod.join('') : hod[1] + '' + hod[0], text: V.zapisTahu(krokyTahu(a, u)) });
      else if (u.t === 'dvoj') r.push({ i, kdo: a.naTahu, druh: 'dvoj', text: String(a.krychle.hodnota * 2) });
      else if (u.t === 'prijmi') r.push({ i, kdo: 1 - a.naTahu, druh: 'prijmi', text: '' });
      else if (u.t === 'odmitni') r.push({ i, kdo: 1 - a.naTahu, druh: 'odmitni', text: '' });
      else if (u.t === 'vzdej') r.push({ i, kdo: u.h, druh: 'vzdat', text: '' });
      if (b.vysledek && !(a.vysledek)) r.push({ i, kdo: b.vysledek.vitez, druh: 'konec', text: '', vysledek: b.vysledek, skore: b.skore });
    });
    return r;
  }
  function krokyTahu(s, u) { let t = s; for (const [z, , d] of u.kroky) t = V.proved(t, { t: 'krok', z, d }); return t.kroky; }

  const API = { zPozice, doPozice, nahoda, prvniStupen, dalsiStupen, pocetStupnu, HRY, hodKostkou, statistika, pChi5, OCEKAVANY_HOD, novaPartie, pocatek, proved, prehraj, naTahu, dalsiHod, nacti, zapis };
  if (uzel) module.exports = API;
  g.STARE_JADRO = API;
})(typeof self !== 'undefined' ? self : globalThis);
