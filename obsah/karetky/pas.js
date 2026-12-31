/* ============================================================
   karetky/pas.js – pás složený z dílů, vyrovnání zkrutu, párání a slova pro režim u stavu (bez DOM, jde require v node)

   PÁS. Osnova se navléká jen jednou, proto mají všechny díly stejné navlečení a liší se plánem otáčení (volný vzor)
   nebo motivem (dvojvazba, kepr). slozPas(pr) z nich udělá obyčejný projekt s jedním dlouhým plánem, takže návod, zkrut,
   materiál i tisk počítá tatáž simulace jako u jednoho vzoru.

   ZKRUT. Kolik otáček v osnově zůstane, je rozdíl stehů / a \ v každé karetce. Vyrovnat ho jde jen jejich změnou:
     volný vzor  – zrcadlový díl (řádky pozpátku a opačně), nebo obrácení směru tam, kde barva na líci zůstane stejná
     dvojvazba   – dva řádky podkladu navíc: dvojice se posune o půl otočky a stejný obrázek se dál tká opačným směrem
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.KARETKY;
  const T0 = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (_, j) => p[j]) : s);
  const blok = 24;   // šířka hledání

  /** Zkrut jednoho plánu: {net: po posledním řádku, lo, hi: krajní hodnoty cestou}. */
  function prubeh(otac, od, po) {
    const m = po - od, net = new Int32Array(m), lo = new Int32Array(m), hi = new Int32Array(m);
    for (const T of otac) for (let c = 0; c < m; c++) { const v = net[c] += K.krok(T[od + c]); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
    return { net, lo, hi };
  }
  /**
   * Znaménka dílů (+1 jak je, −1 obráceně), aby zkrut cestou nepřesáhl mez a změn bylo co nejméně.
   * P = průběhy v pořadí tkaní, lze[i] = smí se díl i obrátit. Pořadí hodnocení: překročení meze, počet změn, největší zkrut.
   */
  function znamenka(P, lze, mez) {
    if (!P.length) return [];
    const m = P[0].net.length; let S = [{ N: new Int32Array(m), max: 0, zm: 0, s: 1, z: null }];
    const cena = x => Math.max(0, x.max - (mez - 1)) * 1e6 + x.zm * 1e3 + x.max;
    P.forEach((q, i) => {
      const D = new Map();
      for (const x of S) for (const s of lze[i] ? [1, -1] : [1]) {
        const N = new Int32Array(m); let max = x.max;
        for (let c = 0; c < m; c++) { const a = x.N[c]; max = Math.max(max, Math.abs(s > 0 ? a + q.hi[c] : a - q.lo[c]), Math.abs(s > 0 ? a + q.lo[c] : a - q.hi[c])); N[c] = a + s * q.net[c]; }
        const y = { N, max, zm: x.zm + (i && s !== x.s || !i && s < 0 ? 1 : 0), s, z: x, p: s }, k = s + ':' + N.join(), st = D.get(k); if (!st || cena(y) < cena(st)) D.set(k, y);
      }
      S = [...D.values()].sort((a, b) => cena(a) - cena(b)).slice(0, blok);
    });
    const V = []; for (let x = S[0]; x.z; x = x.z) V.push(x.p); return V.reverse();
  }

  /** Řádky, které vrátí každou karetku do polohy A: [řetězec otáčení…]; u karetky na místě vpřed a hned zpátky. */
  function srovnani(p, net, n) {
    const m = Math.floor(n / 2), S = p.map((v, c) => {
      let a = K.mod(-v, n); if (a > m || a === n - a && net[c] > 0) a -= n;   // kratší cestou, při shodě tou, která zkrut zmenší
      let s = (a > 0 ? 'F' : 'B').repeat(Math.abs(a)); const zb = m - s.length; s += 'FB'.repeat(zb >> 1); return s + (zb % 2 ? '.' : '');
    });
    return [...Array(m)].map((_, r) => S.map(s => s[r]).join(''));
  }

  /** Celý pás jako jeden projekt; navíc useky: [{druh: 'dil' | 'srov' | 'faze', dil, kolik, z, zrc, od, do}] (řádky od 1). Bez dílů vrací projekt sám. */
  function slozPas(pr) {
    if (!pr.pas) return pr;
    const Q = pr.pas, mo = pr.rezim !== 'volny', U = [], sled = []; let uriznuto = false, soucet = 0;
    for (let o = 0; o < Q.opak; o++) Q.dily.forEach((d, j) => { for (let k = 0; k < d.opak; k++) { soucet += (d.b || d.otac).length + 3; if (soucet > K.MEZ.pas) uriznuto = true; else sled.push({ j, k }); } });
    const usek = (druh, od, po, x) => U.push(Object.assign({ druh, od: od + 1, do: po }, x)), popis = q => ({ dil: q.j, nazev: Q.dily[q.j].nazev, kolik: q.k + 1, z: Q.dily[q.j].opak });
    if (mo) {
      const l = pr.motiv.leva.length, W = pr.motiv.b[0].length, PR = Q.dily.map(d => prubeh(K.zMotivu(Object.assign({}, pr, { motiv: Object.assign({}, pr.motiv, { b: d.b }) })).otac, l, l + W));
      const zn = Q.vyr ? znamenka(sled.map(q => PR[q.j]), sled.map((_, i) => i > 0), pr.mat.mez) : sled.map(() => 1), b = [], nul = '0'.repeat(W);
      sled.forEach((q, i) => { if (i && zn[i] !== zn[i - 1]) { b.push(nul, nul); usek('faze', b.length - 2, b.length); } const od = b.length; b.push(...Q.dily[q.j].b); usek('dil', od, b.length, popis(q)); });
      const x = Object.assign({}, pr, { motiv: Object.assign({}, pr.motiv, { b, okraj: pr.motiv.okraj.po ? pr.motiv.okraj : { po: 0, vyr: 1 } }), useky: U, uriznuto }); delete x.pas; return Object.assign(x, K.zMotivu(x));
    }
    const kar = pr.karty.length, PR = Q.dily.map(d => prubeh(d.otac, 0, kar)), uplny = PR.map(q => q.net.every(v => v % pr.n === 0)), otac = [], net = new Int32Array(kar);
    const zn = Q.vyr ? znamenka(sled.map(q => PR[q.j]), sled.map(q => uplny[q.j]), pr.mat.mez) : sled.map(() => 1), pridej = T => { otac.push(T); for (let c = 0; c < kar; c++) net[c] += K.krok(T[c]); };
    sled.forEach((q, i) => {
      const p = [...net].map(v => K.mod(v, pr.n)); if (Q.srov && q.k === 0 && p.some(v => v)) { const od = otac.length; srovnani(p, net, pr.n).forEach(pridej); usek('srov', od, otac.length); }
      const od = otac.length, O = Q.dily[q.j].otac; (zn[i] > 0 ? O : O.slice().reverse().map(K.opac)).forEach(pridej); usek('dil', od, otac.length, Object.assign(popis(q), zn[i] < 0 ? { zrc: true } : {}));
    });
    const x = Object.assign({}, pr, { otac, useky: U, uriznuto }); delete x.pas; return x;
  }
  /** Úsek, do kterého patří řádek r (od 0). */
  function usekRadku(U, r) { let a = 0, b = U.length - 1; while (a < b) { const s = (a + b) >> 1; if (U[s].do > r) b = s; else a = s + 1; } return U[a]; }

  /* ---------- vyrovnání zkrutu jednoho vzoru ---------- */
  /**
   * Volný vzor: u každé karetky najde jiné otáčení se stejnými barvami na líci a nulovým zkrutem. Mění se jen sklon stehů (a případně rub).
   * Prochází se všechny posloupnosti směrů (stav = zkrut, směr, délka běhu); vybere se ta s nejmenším počtem změněných stehů a bez dvou obratů hned po sobě.
   * Vrací {pr, zmeneno: karetky od 1, nejde: karetky, kterým zkrut zůstal, rub: počet polí rubu s jinou barvou}.
   */
  function vyrovnejLic(pr) {
    const R = pr.otac.length, n = pr.n, s0 = K.tkej(pr), net0 = s0.net[R], sl = pr.karty.map((_, c) => pr.otac.map(T => T[c])), zmeneno = [], nejde = [];
    pr.karty.forEach((k, c) => {
      if (!net0[c]) return;
      const cil = s0.lic.map(r => r[c] == null ? null : k.d[r[c]]), kolik = sl[c].filter(z => z !== '.').length, lim = Math.min(kolik, Math.max(Math.abs(net0[c]), 24) + 8), sir = 2 * lim + 1, INF = 1e9;
      // stav: zkrut × směr (0 vpřed, 1 vzad) × (0 první řádek běhu, 1 delší běh)
      let cena = new Float64Array(sir * 4).fill(INF); cena[(lim) * 4 + 1] = cena[lim * 4 + 3] = 0; const zpet = [];
      for (let r = 0; r < R; r++) {
        const nova = new Float64Array(sir * 4).fill(INF), z = new Int32Array(sir * 4).fill(-1), puv = sl[c][r];
        for (let i = 0; i < sir; i++) for (let q = 0; q < 4; q++) {
          const a = cena[i * 4 + q]; if (a >= INF) continue;
          if (puv === '.') { const j = i * 4 + (q | 1); if (a < nova[j]) { nova[j] = a; z[j] = i * 4 + q; } continue; }
          for (const d of [0, 1]) {
            const p = K.mod(i - lim, n), barva = k.d[d ? K.mod(p + n - 1, n) : p]; if (barva !== cil[r]) continue; const i2 = i + (d ? -1 : 1); if (i2 < 0 || i2 >= sir) continue;
            const stejny = q >> 1 === d, j = i2 * 4 + d * 2 + (stejny ? 1 : 0), v = a + ((d ? 'B' : 'F') === puv ? 0 : 1) + (stejny ? 0 : 0.5 + (q & 1 ? 0 : 6)); if (v < nova[j]) { nova[j] = v; z[j] = i * 4 + q; }
          }
        }
        cena = nova; zpet.push(z);
      }
      let nej = -1, nv = INF; for (let i = 0; i < sir; i++) { const u = Math.abs(i - lim); if (u % n || u >= Math.abs(net0[c])) continue; for (let q = 0; q < 4; q++) { const v = cena[i * 4 + q] + u * 1e4; if (cena[i * 4 + q] < INF && v < nv) { nv = v; nej = i * 4 + q; } } }
      if (nej < 0) { nejde.push(c + 1); return; }
      if (nej >> 2 !== lim) nejde.push(c + 1);
      for (let r = R - 1, q = nej; r >= 0; r--) { if (sl[c][r] !== '.') sl[c][r] = q >> 1 & 1 ? 'B' : 'F'; q = zpet[r][q]; } zmeneno.push(c + 1);
    });
    const v = Object.assign({}, pr, { otac: pr.otac.map((_, r) => sl.map(S => S[r]).join('')) }), s1 = K.tkej(v); let rub = 0;
    if (zmeneno.length) s0.rub.forEach((r, i) => r.forEach((h, c) => { if (h != null && pr.karty[c].d[h] !== pr.karty[c].d[s1.rub[i][c]]) rub++; }));
    return { pr: v, zmeneno, nejde, rub };
  }
  /** Dvojvazba a kepr: druhé opakování s opačným otáčením. Potřebuje posun o dva řádky: vezme se z prázdného konce motivu, jinak se přidají. */
  function vyrovnejMotiv(pr) {
    const b = pr.motiv.b, R = b.length, W = b[0].length, nul = '0'.repeat(W), prazdno = R >= 12 && b.slice(R - 4).every(x => x === nul), pul = prazdno ? b.slice(0, R - 2) : [...b, nul, nul];
    return Object.assign(K.kopie(pr), { motiv: Object.assign(K.kopie(pr.motiv), { b: [...pul, ...pul], okraj: pr.motiv.okraj.po ? pr.motiv.okraj : { po: 0, vyr: 1 } }) });
  }
  /** Čísla pro porovnání: největší zkrut za celou plánovanou délku, zkrut po jednom opakování, nejdelší volná nit. */
  function mira(pr) {
    const c = slozPas(pr), m = K.material(c), z = K.zkrut(c, m.radku, pr.mat.mez), f = K.nejdelsi(c, c.useky ? 1 : 3);
    return { max: z.max, po: Math.max(...z.poOpakovani.map(Math.abs)), kdy: z.kdy, nit: Math.max(f.lic, f.rub), radku: c.otac.length };
  }
  /** Díl z rozpracovaného vzoru. */
  const dilZ = (pr, opak = 1, nazev) => Object.assign({ nazev: nazev || pr.nazev, opak }, pr.rezim === 'volny' ? { otac: pr.otac.slice() } : { b: pr.motiv.b.slice() });
  const pasZ = (pr, opak) => Object.assign(K.kopie(pr), { pas: { dily: [dilZ(pr, opak)], i: 0, opak: 1, vyr: true, srov: true } });
  /** Způsoby vyrovnání, které u tohohle vzoru opravdu pomohou: [{id, pr, mira, …}]. */
  function navrhy(pr) {
    if (pr.pas) return { ted: mira(pr), V: [] };
    const ted = mira(pr), V = [], mo = pr.rezim !== 'volny', zkus = (id, q, dal) => { const x = K.oprav(q), m = mira(x); if (m.max < ted.max || m.po < ted.po) V.push(Object.assign({ id, pr: x, mira: m }, dal)); };
    if (!ted.max) return { ted, V };
    if (!mo) {
      const o = K.opakovani(pr); if (o && o * pr.otac.length <= K.MEZ.radku) { const cele = Object.assign({}, pr, { otac: [].concat(...Array(o).fill(pr.otac)) }), l = vyrovnejLic(cele); if (l.zmeneno.length) zkus('lic', l.pr, { zmeneno: l.zmeneno, nejde: l.nejde, rub: l.rub }); }
      if (ted.po && pr.otac.length * 2 <= K.MEZ.radku) zkus('zrcadlo', K.zrcadlo(pr));
    } else {
      const l = pr.motiv.leva.length, W = pr.motiv.b[0].length, z = K.zkrut(pr, K.material(pr).radku, 1e9).poOpakovani, okr = pr.motiv.leva.length + pr.motiv.prava.length > 0;
      if (okr && !pr.motiv.okraj.vyr && !pr.motiv.okraj.po) zkus('kraje', Object.assign(K.kopie(pr), { motiv: Object.assign(K.kopie(pr.motiv), { okraj: { po: 0, vyr: 1 } }) }));
      if (z.slice(l, l + W).some(v => v)) { const q = vyrovnejMotiv(pr); if (q.motiv.b.length <= K.MEZ.radku) zkus('faze', q, { pridano: q.motiv.b.length - 2 * pr.motiv.b.length }); }
    }
    const k = Math.min(200, Math.max(2, Math.round(K.material(pr).radku / pr.otac.length))); if (ted.po && (k + 1) * (pr.otac.length + 3) < K.MEZ.pas) zkus('pas', pasZ(pr, k), { opak: k });
    return { ted, V };
  }

  /* ---------- párání ---------- */
  /** Jak vzít zpátky řádek r celého pásu (od 0, počítá i přes opakování) podle návodu N = K.navod(pr, styl). Nejdřív se vytáhne útek, pak tohle. */
  function parani(pr, N, r, t = T0) {
    const R = pr.otac.length, o = Math.floor(r / R), T = pr.otac[r %= R]; if (N.styl !== 'pretoceni') return K.radekSmer(K.opac(T), t);
    const pred = [...(r === 0 && (o ? N.navrat : N.prvni) || []), ...(N.radky[r].pretocit || [])];   // karetky se točily jen vpřed, zpátky tedy všechny vzad; pak se přetočí nazpátek
    return K.radekSmer(T.replace(/[FB]/g, 'B'), t) + (pred.length ? ' · ' + t('přetočit {k}', { k: K.psatRozsahy(pred) }) : '');
  }

  /* ---------- předčítání a hlasové povely ---------- */
  /** Text návodu pro hlas: „1–4, 7 · vzad 5“ → „1 až 4, 7. vzad 5“. */
  function proReci(s, t = T0) { return String(s).replace(/(\d+)–(\d+)/g, (_, a, b) => t('{a} až {b}', { a, b })).replace(/\s*·\s*/g, '. ').replace(/⇄|✓/g, '').trim(); }
  const POVELY = { dal: ['další', 'dalsi', 'dál', 'dal', 'hotovo', 'next', 'done'], zpet: ['zpět', 'zpet', 'zpátky', 'zpatky', 'back', 'undo'], znovu: ['znovu', 'opakuj', 'zopakuj', 'repeat', 'again'], stop: ['stop', 'konec', 'vypni', 'end'] };
  /** Povel ze zachycené řeči; rozhoduje poslední známé slovo, delší věta se nebere (nejspíš běžný hovor). */
  function povel(text) {
    const S = String(text || '').toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean); if (!S.length || S.length > 4) return null;
    for (const s of S.reverse()) for (const k in POVELY) if (POVELY[k].includes(s)) return k; return null;
  }
  /** Kolik dalších řádků má přesně stejný pokyn jako řádek r. */
  function stejnych(N, r) { let k = 0; const x = N.radky[r].text; while (N.radky[r + 1 + k] && N.radky[r + 1 + k].text === x) k++; return k; }

  const API = { slozPas, usekRadku, prubeh, znamenka, srovnani, vyrovnejLic, vyrovnejMotiv, mira, dilZ, pasZ, navrhy, parani, proReci, povel, stejnych };
  if (uzel) module.exports = API; else window.KARETKY_PAS = API;
})();
