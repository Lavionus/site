/* ============================================================
   karetky/jadro.js – tkaní na karetkách: skutečná poloha nití v karetce (bez DOM, jde require v node)

   KONVENCE (na stránce v nápovědě „Jak číst schéma“)
   Tkadlena sedí u hotového konce pásu, volná osnova míří od ní. Karetky stojí svisle, číslují se zleva od 1.
   Poloha 0 = horní otvor blíž ke tkadleně, dál se jde dolů a dozadu:
       n = 4:  0 horní bližší · 1 dolní bližší · 2 dolní vzdálenější · 3 horní vzdálenější
       n = 3:  0 horní bližší · 1 dolní · 2 horní vzdálenější                  (plochou stranou nahoru, prošlup 2 : 1)
       n = 6:  0 horní bližší · 1 střední bližší · 2 dolní bližší · 3 dolní vzdálenější · 4 střední vzd. · 5 horní vzd.
               (dva přirozené prošlupy, útek jde horním tam a dolním zpět)
   Dírky A, B, C… jsou na začátku v polohách 0, 1, 2… (při pohledu na karetku zleva po směru hodinových ručiček).
   F = vpřed: horní hrana jde OD tkadleny. B = vzad: k ní. '.' = karetka stojí.
   Řádek = nejdřív otočit, pak prohodit útek. Při tahu vpřed přejde po líci nit z polohy 0 (bližší → vzdálenější).
   S = při pohledu shora jde nit karetkou jako prostřední tah písmene S (\): zezadu zleva dopředu doprava. Z obráceně (/).
   Z toho plyne: S vpřed a Z vzad = stehy na líci /, S vzad a Z vpřed = \.

   projekt = {v, id, nazev, n, paleta: [{b: '#rrggbb', j: 'název'}], utek: index barvy,
              rezim: 'volny' | 'dvoj' | 'kepr', karty: [{s: 'S'|'Z', d: [index barvy | -1 …]}], otac: ['FFB.' … řádek 1 první],
              motiv: {…}  (jen dvoj/kepr – z něj se karty a otáčení počítají), mat: {…},
              pas: {…}    (nepovinné – pás složený z dílů, viz pas.js; otac/motiv.b je právě upravovaný díl)}
   Barva může mít navíc `sila` (tloušťka příze proti běžné, 1 = neuvádí se) a `metraz` (m na 100 g).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const PISMENA = 'ABCDEF', mod = (a, n) => ((a % n) + n) % n, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const MEZ = { karet: 120, radku: 600, pas: 6000, dilu: 40 };

  /* ---------- pohyb karetky ---------- */
  const krok = z => (z === 'F' ? 1 : z === 'B' ? -1 : 0);
  /** Která dírka je po posunu p v dané poloze. */
  const dirka = (p, poloha, n) => mod(p + poloha, n);
  /** Dírky nad a pod útkem: [[poloha, blíž?]…]. U tří dírek je dole jen jedna (null = uprostřed). */
  function polohy(n) {
    if (n === 3) return { nahore: [[0, true], [2, false]], dole: [[1, null]] };
    if (n === 6) return { nahore: [[0, true], [5, false]], dole: [[2, true], [3, false]] };
    return { nahore: [[0, true], [3, false]], dole: [[1, true], [2, false]] };
  }
  /** Sklon stehu na líci (na rubu při pohledu na rub je stejný). */
  const sklon = (s, z) => (z === '.' ? '|' : (s === 'S') === (z === 'F') ? '/' : '\\');

  /**
   * Otáčení celého pásu. Vrací {n, R, p: [řádek 0..R][karetka], lic, rub: [řádek][karetka] = dírka, která v tom řádku přešla po líci / rubu
   * (null = karetka stála), net: [řádek 0..R][karetka] = otáčky vpřed minus vzad}.
   * opak = kolikrát se plán otáčení zopakuje (stav se nenuluje – počítá se dál, tak jak to dělá skutečná karetka).
   */
  function tkej(pr, opak = 1) {
    const n = pr.n, K = pr.karty.length, R = pr.otac.length * opak, L = pr.otac.length;
    let p = new Array(K).fill(0), net = new Array(K).fill(0);
    const P = [p], N = [net], lic = [], rub = [];
    for (let r = 0; r < R; r++) {
      const T = pr.otac[r % L], a = new Array(K), b = new Array(K), q = new Array(K), m = new Array(K);
      for (let c = 0; c < K; c++) {
        const z = T[c], v = p[c];
        q[c] = mod(v + krok(z), n); m[c] = net[c] + krok(z);
        a[c] = z === 'F' ? dirka(v, 0, n) : z === 'B' ? dirka(v, n - 1, n) : null;
        if (z === '.') b[c] = null;
        else if (n === 3) b[c] = dirka(q[c], 1, 3);
        else b[c] = z === 'F' ? dirka(v, n / 2, n) : dirka(v, n / 2 - 1, n);
      }
      P.push(q); N.push(m); lic.push(a); rub.push(b); p = q; net = m;
    }
    return { n, R, p: P, lic, rub, net: N };
  }
  const barvaNiti = (pr, c, h) => (h == null ? null : pr.karty[c].d[h] < 0 ? null : pr.karty[c].d[h]);

  /**
   * Volné úseky (floaty): souvislé úseky útků, nad kterými (líc) nebo pod kterými (rub) nit leží.
   * Vrací [{c, h, k0, x: [strana v každém útku]}], x = -1 vlevo, 1 vpravo, 0 uprostřed – už z pohledu na danou stranu.
   */
  function floaty(pr, sim, strana, od = 0, po = sim.R) {
    const n = pr.n, S = polohy(n)[strana === 'rub' ? 'dole' : 'nahore'], V = [], K = pr.karty.length;
    for (let c = 0; c < K; c++) {
      const s = (pr.karty[c].s === 'S' ? -1 : 1) * (strana === 'rub' ? -1 : 1);   // bližší okraj karetky je u S vlevo; na rubu se strany prohodí
      let otevrene = new Map();
      for (let k = Math.max(0, od - 8); k <= Math.min(sim.R, po + 8); k++) {
        const nove = new Map();
        for (const [pol, bliz] of S) {
          const h = dirka(sim.p[k][c], pol, n); if (pr.karty[c].d[h] < 0) continue;
          const x = bliz === null ? 0 : bliz ? s : -s, f = otevrene.get(h);
          if (f) { f.x.push(x); nove.set(h, f); } else { const g = { c, h, k0: k, x: [x] }; V.push(g); nove.set(h, g); }
        }
        otevrene = nove;
      }
    }
    return V;
  }
  /** Nejdelší volný úsek (přes kolik útků) na líci i rubu, jen uvnitř opakovaného pásu. */
  function nejdelsi(pr, opak = 3) {   // totéž co nejdelší z floaty(), jen bez skládání úseků (u dlouhého pásu desetkrát rychleji)
    const sim = tkej(pr, opak), v = { lic: 0, rub: 0, kde: null }, n = pr.n, P = polohy(n);
    for (const [s, S] of [['lic', P.nahore], ['rub', P.dole]]) for (let c = 0; c < pr.karty.length; c++) {
      const d = pr.karty[c].d, beh = new Int32Array(n), kdy = new Int32Array(n).fill(-2);   // délka rozběhnutého úseku a poslední útek, ve kterém nit na povrchu byla
      for (let k = 0; k <= sim.R; k++) for (const [pol] of S) {
        const h = dirka(sim.p[k][c], pol, n); if (d[h] < 0) continue; beh[h] = kdy[h] === k - 1 ? beh[h] + 1 : 1; kdy[h] = k;
        if (beh[h] > v[s]) { v[s] = beh[h]; if (beh[h] > Math.max(s === 'rub' ? v.lic : 0, v.kde ? v.kde.x : 0)) v.kde = { c, k: k - beh[h] + 1, x: beh[h] }; }
      }
    }
    return v;
  }

  /* ---------- opakování a zkrut ---------- */
  /** Kolikrát se musí plán zopakovat, než jsou všechny karetky zpátky v poloze A (jen do 12, víc = 0). */
  function opakovani(pr) {
    const s = tkej(pr).net[pr.otac.length]; let m = 1;
    const nsd = (a, b) => (b ? nsd(b, a % b) : a);
    for (const x of s) { const k = pr.n / nsd(mod(x, pr.n), pr.n) || 1; m = m * k / nsd(m, k); }
    return m;
  }
  /**
   * Zkrut volné osnovy za karetkami: kolik čtvrtotáček (u n dírek n-tin) se nastřádá.
   * Vrací {poOpakovani: [..], max, kdy: řádek (od 1), kde první karetka dosáhne meze, nebo null, karty: které}.
   */
  function zkrut(pr, radkuCelkem, mez) {
    const L = pr.otac.length, K = pr.karty.length, net = new Array(K).fill(0), po = tkej(pr).net[L];
    let max = 0, kdy = null, karty = [];
    for (let r = 0; r < radkuCelkem; r++) {
      const T = pr.otac[r % L];
      for (let c = 0; c < K; c++) { net[c] += krok(T[c]); const a = Math.abs(net[c]); if (a > max) max = a; if (kdy == null && a >= mez && a > 0) kdy = r + 1; }
      if (kdy === r + 1) karty = net.map((x, c) => (Math.abs(x) >= mez ? c + 1 : 0)).filter(Boolean);
    }
    return { poOpakovani: po, max, kdy, karty, konec: net };
  }
  /** Převaha stehů / nad \ na líci (−1…1): pás s jednostranným sklonem má sklon se kroutit. */
  function prevaha(pr) { let s = 0, m = 0; for (const T of pr.otac) for (let c = 0; c < T.length; c++) if (T[c] !== '.') { m++; s += sklon(pr.karty[c].s, T[c]) === '/' ? 1 : -1; } return m ? s / m : 0; }
  /** Zrcadlová druhá půlka: řádky pozpátku a opačným směrem – vzor se odrazí a osnova se rozkroutí. */
  const OPAC = { F: 'B', B: 'F', '.': '.' }, opac = T => [...T].map(z => OPAC[z]).join('');
  function zrcadlo(pr) { return Object.assign({}, pr, { otac: pr.otac.concat(pr.otac.slice().reverse().map(opac)) }); }

  /* ---------- plán otáčení ze zápisu „4F 4B“ ---------- */
  function sekvence(text) {
    const V = []; const re = /(\d*)\s*([FBPZVfbpzv.0sS+-])/g; let m;
    const t = String(text).replace(/vpřed/gi, 'F').replace(/vzad/gi, 'B').replace(/stojí|stoji/gi, '.');
    while ((m = re.exec(t))) { const z = /[FfPp+]/.test(m[2]) ? 'F' : /[BbZzVv-]/.test(m[2]) ? 'B' : '.'; for (let i = 0; i < Math.min(200, m[1] === '' ? 1 : +m[1]); i++) V.push(z); }
    return V.slice(0, MEZ.radku);
  }
  /** „1-4, 7, 10-12“ → [1,2,3,4,7,…]; prázdné = všechny; „liché“/„sudé“. */
  function rozsah(text, K) {
    const t = String(text || '').trim().toLowerCase(), V = new Set(), vse = [...Array(K)].map((_, i) => i + 1);
    if (!t || /^(vš|vs|all)/.test(t)) return vse;
    if (/^(lich|odd)/.test(t)) return vse.filter(i => i % 2); if (/^(sud|even)/.test(t)) return vse.filter(i => i % 2 === 0);
    for (const k of t.split(/[,; ]+/)) { const m = k.match(/^(\d+)(?:[-–](\d+))?$/); if (!m) continue; const a = +m[1], b = m[2] ? +m[2] : a; for (let i = Math.max(1, Math.min(a, b)); i <= Math.min(K, Math.max(a, b)); i++) V.add(i); }
    return [...V].sort((a, b) => a - b);
  }
  const naRozsahy = V => { const R = []; for (const i of V) { const l = R[R.length - 1]; if (l && l[1] === i - 1) l[1] = i; else R.push([i, i]); } return R; };
  const psatRozsahy = V => naRozsahy(V).map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`)).join(', ');

  /* ---------- návod řádek po řádku ---------- */
  const T0 = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (_, j) => p[j]) : s);
  /** Text jednoho řádku; styl 'smer' = každá skupina svým směrem, 'pretoceni' = všechno vpřed, měnící se karetky se předem přetočí. */
  function radekSmer(T, t = T0) {
    const S = { F: [], B: [], '.': [] }; [...T].forEach((z, i) => S[z].push(i + 1));
    const jen = z => S[z].length === T.length;
    if (jen('F')) return t('všechny vpřed'); if (jen('B')) return t('všechny vzad'); if (jen('.')) return t('všechny nechat stát');
    const V = []; if (S.F.length) V.push(t('vpřed {k}', { k: psatRozsahy(S.F) })); if (S.B.length) V.push(t('vzad {k}', { k: psatRozsahy(S.B) })); if (S['.'].length) V.push(t('nechat stát {k}', { k: psatRozsahy(S['.']) }));
    return V.join(' · ');
  }
  /**
   * Návod: [{r (od 1), text, T}] pro jedno opakování plánu.
   * U stylu 'pretoceni' záleží na předchozím řádku, proto má i `prvni` (co udělat před 1. řádkem) a `navrat` (co přetočit před dalším opakováním).
   */
  function navod(pr, styl = 'smer', t = T0) {
    if (styl !== 'pretoceni') return { styl: 'smer', prvni: null, navrat: null, radky: pr.otac.map((T, i) => ({ r: i + 1, T, text: radekSmer(T, t) })) };
    const K = pr.karty.length, obr = new Array(K).fill(false), radky = [];
    const zmena = T => { const V = []; for (let c = 0; c < K; c++) if (T[c] !== '.' && obr[c] !== (T[c] === 'B')) { V.push(c + 1); obr[c] = !obr[c]; } return V; };
    const vpred = T => { const s = [], j = []; [...T].forEach((z, i) => (z === '.' ? s : j).push(i + 1)); return !s.length ? t('všechny vpřed') : !j.length ? t('všechny nechat stát') : t('vpřed {k}', { k: psatRozsahy(j) }) + ' · ' + t('nechat stát {k}', { k: psatRozsahy(s) }); };
    const prvni = zmena(pr.otac[0]), zacatek = obr.slice();
    pr.otac.forEach((T, i) => { const V = zmena(T); radky.push({ r: i + 1, T, pretocit: V, text: (V.length ? t('přetočit {k}', { k: psatRozsahy(V) }) + ' · ' : '') + vpred(T) }); });
    return { styl: 'pretoceni', prvni, navrat: obr.map((x, c) => (x !== zacatek[c] ? c + 1 : 0)).filter(Boolean), radky };
  }
  /** Které dírky jsou po `radku` utkaných řádcích nahoře blíž ke tkadleně – kontrola, že se člověk nespletl. Přetočená karetka tam má dírku, která by jinak byla vzadu. */
  function uTkadleny(pr, radku, styl = 'smer') {
    const L = pr.otac.length, p = new Array(pr.karty.length).fill(0), obr = pr.otac[0] ? [...pr.otac[0]].map(z => z === 'B') : [];
    if (styl === 'pretoceni') for (let c = 0; c < obr.length; c++) if (pr.otac[0][c] === '.') obr[c] = false;
    for (let r = 0; r < radku; r++) { const T = pr.otac[r % L]; if (styl === 'pretoceni' && r && r % L === 0) for (let c = 0; c < obr.length; c++) obr[c] = T[c] === 'B'; for (let c = 0; c < p.length; c++) { p[c] += krok(T[c]); if (T[c] !== '.') obr[c] = T[c] === 'B'; } }
    return p.map((x, c) => dirka(x, styl === 'pretoceni' && obr[c] ? pr.n - 1 : 0, pr.n));
  }
  /** Stejné řádky za sebou spojí: [{od, do, text}]. */
  function zhustit(N) { const V = []; for (const x of N.radky) { const l = V[V.length - 1]; if (l && l.text === x.text) l.do = x.r; else V.push({ od: x.r, do: x.r, text: x.text }); } return V; }

  /* ---------- dvojvazba (rep 3/1) a lomený kepr 3/1 ---------- */
  /*
     Karetka vzoru má dvě sousední nitě barvy 1 a dvě barvy 0. Barvu lze měnit po dvou otočkách; otáčí se vždy po dvojicích stejným směrem.
     Poloha na začátku dvojice je 0 nebo 2 a směr je barvou vynucený: z 0 dá FF barvu 1 a BB barvu 0, z 2 obráceně.
     Dvojvazba má dvojice u všech karetek ve stejném řádku, kepr je posouvá o jeden útek na karetku (t = r ± c).
     motiv = {b: ['0110…' po útcích, řádek 1 první], c1, c0: barvy, sz: 'stridave'|'S', smer: 'S'|'Z'|'zrcadlo' (kepr),
              leva: [{s,d}], prava: [{s,d}], okraj: {po: po kolika řádcích se krajové karetky obrátí, 0 = samo tak, aby se zkrut vynuloval}}
  */
  function posunKepru(pr, c, W) {
    if (pr.rezim !== 'kepr') return 0;
    const m = pr.motiv.smer; if (m === 'S') return c; if (m === 'zrcadlo') { const s = (W - 1) / 2; return Math.round(Math.abs(c - s)) ; }
    return mod(-c, 4);
  }
  /** Skutečné barvy líce po zaokrouhlení na dvojice: [řádek] = '0110…'. */
  function lozisko(pr) {
    const b = pr.motiv.b, R = b.length, W = b[0].length, V = b.map(() => new Array(W));
    for (let c = 0; c < W; c++) { const o = posunKepru(pr, c, W) % 2; for (let r = 0; r < R; r++) { const zac = mod(r - mod(r + o, 2), R); V[r][c] = b[zac][c]; } }
    return V.map(x => x.join(''));
  }
  /** Řádek (od 0), kterým začíná dvojice, do níž řádek r karetky c patří. */
  const zacatekDvojice = (pr, r, c) => { const W = pr.motiv.b[0].length, o = posunKepru(pr, c, W) % 2; return mod(r - mod(r + o, 2), pr.motiv.b.length); };
  /** Z motivu spočítá navlečení a plán otáčení. */
  function zMotivu(pr) {
    const M = pr.motiv, L = lozisko(pr), R = L.length, W = L[0].length, ot = [...Array(R)].map(() => new Array(W)), karty = [];
    for (let c = 0; c < W; c++) {
      const t0 = mod(posunKepru(pr, c, W), 4), s = pr.rezim === 'kepr' || M.sz === 'S' ? 'S' : c % 2 ? 'Z' : 'S';
      // t = (r + t0) mod 4: na začátku dvojice (t = 0 / 2) je karetka v poloze 0 / 2; uprostřed dvojice je o jednu otočku dál podle barvy
      const b0 = L[0][c] === '1'; let p0 = t0;
      if (t0 === 1) p0 = b0 ? 1 : 3; if (t0 === 3) p0 = b0 ? 1 : 3;
      for (let r = 0; r < R; r++) { const t = mod(r + t0, 4), z = (t < 2) === (L[r][c] === '1') ? 'F' : 'B'; ot[r][c] = z; }
      const zakl = [M.c1, M.c1, M.c0, M.c0]; karty.push({ s, d: zakl.map((_, h) => zakl[mod(h + p0, 4)]) });
    }
    const po = M.okraj && M.okraj.po || obratOkraje(R), lk = M.leva.length, pk = M.prava.length;
    const plan = M.okraj && M.okraj.vyr && !M.okraj.po ? okrajPlan(R) : null, okr = plan ? r => plan[r] : r => (Math.floor(r / po) % 2 ? 'B' : 'F');
    return { karty: [...M.leva.map(kopie), ...karty, ...M.prava.map(kopie)], otac: ot.map((T, r) => okr(r).repeat(lk) + T.join('') + okr(r).repeat(pk)) };
  }
  /** Po kolika řádcích obracet kraje, aby se jejich zkrut během opakování vynuloval (sudý počet stejných úseků, nejvýš 24 řádků). */
  function obratOkraje(R) { let m = 2; while (R / m > 24 && R % (2 * m) === 0) m *= 2; return Math.max(1, R / m); }
  /** Vyrovnané kraje pro libovolný počet řádků: po 12 vpřed a vzad, zbytek napůl. Zkrut nepřesáhne 12 otáček a na konci je nulový (u lichého počtu 1). */
  function okrajPlan(R) { const c = 24, z = R % c, p = Math.ceil(z / 2); let s = ''; for (let r = 0; r < R - z; r++) s += r % c < c / 2 ? 'F' : 'B'; return s + 'F'.repeat(p) + 'B'.repeat(z - p); }
  const kopie = x => JSON.parse(JSON.stringify(x));
  /** Doplní motiv na násobek 4 řádků (jinak by druhé opakování začínalo v jiné poloze). */
  function doplnMotiv(b, W) { const V = b.map(x => x.slice(0, W).padEnd(W, '0')); while (!V.length || V.length % 4) V.push('0'.repeat(W)); return V; }

  /* ---------- písmo pro dvojvazbu: 7 řádků, háčky a čárky zvlášť ---------- */
  const PISMO = {
    A: '.##.|#..#|#..#|####|#..#|#..#|#..#', B: '###.|#..#|#..#|###.|#..#|#..#|###.', C: '.##.|#..#|#...|#...|#...|#..#|.##.', D: '###.|#.##|#..#|#..#|#..#|#.##|###.',
    E: '####|#...|#...|###.|#...|#...|####', F: '####|#...|#...|###.|#...|#...|#...', G: '.##.|#..#|#...|#.##|#..#|#..#|.##.', H: '#..#|#..#|#..#|####|#..#|#..#|#..#',
    I: '#|#|#|#|#|#|#', J: '..#|..#|..#|..#|..#|#.#|.#.', K: '#..#|#..#|#.#.|##..|#.#.|#..#|#..#', L: '#...|#...|#...|#...|#...|#...|####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#..#|##.#|##.#|#.##|#.##|#..#|#..#', O: '.##.|#..#|#..#|#..#|#..#|#..#|.##.', P: '####|#..#|#..#|####|#...|#...|#...',
    Q: '.##.|#..#|#..#|#..#|#..#|#.#.|.#.#', R: '####|#..#|#..#|####|#.#.|#..#|#..#', S: '.###|#...|#...|.##.|...#|...#|###.', T: '###|.#.|.#.|.#.|.#.|.#.|.#.',
    U: '#..#|#..#|#..#|#..#|#..#|#..#|.##.', V: '#...#|#...#|#...#|.#.#.|.#.#.|.#.#.|..#..', W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', X: '#..#|#..#|#..#|.##.|#..#|#..#|#..#',
    Y: '#.#|#.#|#.#|.#.|.#.|.#.|.#.', Z: '####|...#|..#.|..#.|.#..|#...|####',
    0: '.##.|#..#|#..#|#..#|#..#|#..#|.##.', 1: '.#|##|.#|.#|.#|.#|.#', 2: '.##.|#..#|...#|..#.|.#..|#...|####', 3: '###.|...#|...#|.##.|...#|...#|###.', 4: '#..#|#..#|#..#|####|...#|...#|...#',
    5: '####|#...|#...|###.|...#|...#|###.', 6: '.##.|#...|#...|###.|#..#|#..#|.##.', 7: '####|...#|...#|..#.|..#.|.#..|.#..', 8: '.##.|#..#|#..#|.##.|#..#|#..#|.##.', 9: '.##.|#..#|#..#|.###|...#|...#|.##.',
    '.': '.|.|.|.|.|.|#', ',': '..|..|..|..|..|.#|#.', '!': '#|#|#|#|#|.|#', '?': '.##.|#..#|...#|..#.|.#..|....|.#..', '-': '...|...|...|###|...|...|...', '+': '...|...|.#.|###|.#.|...|...',
    ':': '.|.|#|.|#|.|.', '/': '..#|..#|.#.|.#.|.#.|#..|#..', '&': '.#..|#.#.|#.#.|.#..|#.##|#.#.|.#.#', '♥': '.#.#.|#####|#####|#####|.###.|.###.|..#..', '*': '.....|#.#.#|.###.|#####|.###.|#.#.#|.....', "'": '#|#|.|.|.|.|.', ' ': '..|..|..|..|..|..|..',
  };
  const ZNAMENKA = { '\u0301': ['.#', '#.'], '\u030c': ['#.#', '.#.'], '\u030a': ['##', '##'], '\u0308': ['#.#', '...'], '\u0302': ['.#.', '#.#'] };
  /** Text → obrázek [řádek shora] = '0110…'. vyska = požadovaný počet řádků (natáhne svislé tahy). */
  function pismo(text, vyska) {
    const zn = [...String(text).toUpperCase().normalize('NFD')], G = []; let hacky = false;
    for (const ch of zn) { if (ZNAMENKA[ch]) { if (G.length) { G[G.length - 1].z = ch; hacky = true; } } else if (PISMO[ch]) G.push({ g: PISMO[ch].split('|') }); else if (!/[\u0300-\u036f]/.test(ch)) G.push({ g: PISMO['?'].split('|') }); }
    const nad = hacky ? 3 : 0, H = Math.max(7 + nad, vyska || 0), navic = H - nad - 7;
    // které řádky písmene se opakují: svislé tahy mezi vodorovnými (1, 5, 2, 4), dokola
    const kolik = new Array(7).fill(1); [1, 5, 2, 4].forEach((r, i) => { kolik[r] += Math.floor(navic / 4) + (i < navic % 4 ? 1 : 0); });
    const V = [...Array(H)].map(() => '');
    G.forEach((q, i) => {
      const w = q.g[0].length, R = []; q.g.forEach((r, j) => { for (let k = 0; k < kolik[j]; k++) R.push(r); });
      const Z = [...Array(nad)].map(() => '.'.repeat(w)); let sir = w, d = 0, zd = 0;
      if (q.z) { const m = ZNAMENKA[q.z], mw = m[0].length; sir = Math.max(w, mw); d = Math.floor((sir - w) / 2); zd = q.z === '\u0301' ? Math.ceil((sir - mw) / 2) : Math.floor((sir - mw) / 2); for (let j = 0; j < 2; j++) Z[j] = ('.'.repeat(zd) + m[j]).padEnd(sir, '.'); }
      const C = Z.map(x => x.padEnd(sir, '.')).concat(R.map(x => ('.'.repeat(d) + x).padEnd(sir, '.')));
      for (let j = 0; j < H; j++) V[j] += (i ? '.' : '') + C[j];
    });
    return V.map(x => x.replace(/#/g, '1').replace(/\./g, '0'));
  }
  /**
   * Obrázek textu → motiv po útcích. smer 'podel': čte se zleva doprava, když leží začátek pásu vlevo (karetka 1 nahoře).
   * smer 'napric': písmena pod sebou, čtou se s koncem tkaní nahoře – proto se poslední písmeno tká první.
   */
  function textMotiv(text, W, o = {}) {
    const mez = o.mezera == null ? 4 : o.mezera, si = Math.max(1, o.sirka || 1);
    if (o.smer === 'napric') {
      const zn = [...String(text).toUpperCase().normalize('NFC')], V = []; let malo = false;
      for (const ch of zn.reverse()) {
        const O = pismo(ch, 0), w = O[0].length, k = Math.max(1, Math.floor(W / w)); if (w > W) malo = true; const l = Math.floor((W - w * k) / 2);
        for (let j = O.length - 1; j >= 0; j--) { const r = ('0'.repeat(Math.max(0, l)) + [...O[j]].map(x => x.repeat(k)).join('')).padEnd(W, '0').slice(0, W); for (let i = 0; i < 2 * si; i++) V.push(r); }
        for (let i = 0; i < 4; i++) V.push('0'.repeat(W));
      }
      for (let i = 0; i < mez * 2; i++) V.push('0'.repeat(W));
      return { b: doplnMotiv(V, W), malo, potreba: 5 };
    }
    const zaklad = pismo(text, 0).length, okr = W >= zaklad + 2 ? 1 : 0, O = pismo(text, W - 2 * okr), H = O.length, V = [];
    const nul = '0'.repeat(W), pred = Math.floor(mez / 2);
    for (let i = 0; i < pred * 2; i++) V.push(nul);   // půl mezery před text, aby nezačínal na samém kraji tkaní
    for (let x = 0; x < O[0].length; x++) { let r = '0'.repeat(okr); for (let y = 0; y < Math.min(H, W); y++) r += O[y][x]; r = r.padEnd(W, '0').slice(0, W); for (let i = 0; i < 2 * si; i++) V.push(r); }
    for (let i = pred * 2; i < mez * 2; i++) V.push(nul);
    return { b: doplnMotiv(V, W), malo: H > W, potreba: zaklad + 2, pred: pred * 2 };
  }

  /* ---------- délky a spotřeba ---------- */
  const MAT = { karta: 1.5, utku: 5, delka: 100, setkani: 20, odpad: 50, metraz: 170, mez: 24 };
  /** Tloušťka příze proti běžné (1) – z ní šířka karetky v pásu a odhad metráže. */
  const sila = (pr, b) => (b >= 0 && pr.paleta[b] && pr.paleta[b].sila) || 1;
  /** Poměrná šířka každé karetky: průměrná tloušťka jejích nití (odhad). */
  const sirky = pr => pr.karty.map(k => { const D = k.d.filter(b => b >= 0); return D.length ? D.reduce((a, b) => a + sila(pr, b), 0) / D.length : 1; });
  /** Metráž barvy: vlastní, nebo z běžné příze (stejný materiál, dvojnásobná tloušťka = čtyřnásobná hmotnost). */
  const metraz = (pr, b, zaklad) => pr.paleta[b].metraz || (sila(pr, b) === 1 ? zaklad : zaklad / sila(pr, b) ** 2);
  function material(pr) {
    const cely = !!pr.useky, m = Object.assign({}, MAT, pr.mat); if (cely) m.delka = pr.otac.length / m.utku;   // složený pás má délku danou počtem řádků
    const radku = cely ? pr.otac.length : Math.max(1, Math.ceil(m.delka * m.utku)), nit = m.delka * (1 + m.setkani / 100) + m.odpad, S = sirky(pr), sirka = S.every(x => x === 1) ? pr.karty.length * m.karta : S.reduce((a, b) => a + b, 0) * m.karta;   // cm, mm
    const osn = pr.paleta.map(() => 0); for (const k of pr.karty) for (const b of k.d) if (b >= 0) osn[b]++;
    // útek: jednou přes šířku a kousek na otočení u kraje; u šesti dírek horním prošlupem tam a dolním zpět
    const utek = radku * (sirka / 10) * 1.1 * (pr.n === 6 ? 2 : 1) + 20, barvy = osn.map((k, i) => ({ i, niti: k, metru: k * nit / 100, utekMetru: i === pr.utek ? utek / 100 : 0 }));
    for (const b of barvy) { b.celkem = b.metru + b.utekMetru; b.gramu = b.celkem / metraz(pr, b.i, m.metraz) * 100; }
    return { radku, delka: m.delka, opakovani: radku / pr.otac.length, nit, sirka, utek, niti: osn.reduce((a, b) => a + b, 0), barvy: barvy.filter(b => b.celkem > 0), delkaOpakovani: pr.otac.length / m.utku };
  }

  /* ---------- kontrola a oprava načtených dat ---------- */
  const hexB = b => (/^#[0-9a-f]{6}$/i.test(b) ? b.toLowerCase() : '#888888');
  function oprav(x) {
    if (!x || typeof x !== 'object' || !Array.isArray(x.karty) && !x.motiv) throw new Error('Soubor neobsahuje návrh tkanice.');
    const n = [3, 4, 6].includes(+x.n) ? +x.n : 4, pal = (Array.isArray(x.paleta) ? x.paleta : []).slice(0, 24).map(p => {
      const q = { b: hexB(p && p.b), j: String(p && p.j || '').slice(0, 40) }, si = p && Math.round(+p.sila * 100) / 100, me = p && +p.metraz;
      if (si > 0 && si !== 1) q.sila = cl(si, 0.25, 4); if (me > 0 && isFinite(me)) q.metraz = cl(me, 1, 100000); return q;
    });
    while (pal.length < 2) pal.push({ b: pal.length ? '#f2e6c9' : '#23407a', j: '' });
    const bar = v => (v === -1 ? -1 : cl(Math.round(+v) || 0, 0, pal.length - 1));
    const kar = k => ({ s: k && k.s === 'Z' ? 'Z' : 'S', d: [...Array(n)].map((_, i) => bar(k && k.d ? k.d[i] : 0)) });
    const pr = { v: 1, id: String(x.id || noveId()).slice(0, 40), nazev: String(x.nazev || 'Tkanice').slice(0, 80), n, paleta: pal, utek: Math.max(0, bar(x.utek)), rezim: ['dvoj', 'kepr'].includes(x.rezim) && x.motiv && n === 4 ? x.rezim : 'volny', karty: [], otac: [], mat: {} };
    for (const k in MAT) { const v = +(x.mat && x.mat[k]); pr.mat[k] = isFinite(v) && v >= 0 && x.mat && x.mat[k] !== '' ? v : MAT[k]; }
    for (const k of ['karta', 'utku', 'delka', 'metraz', 'mez']) if (!(pr.mat[k] > 0)) pr.mat[k] = MAT[k];
    pr.mat.delka = Math.min(pr.mat.delka, 2000); pr.mat.utku = Math.min(pr.mat.utku, 60);
    if (pr.rezim !== 'volny') {
      const M = x.motiv, b = (Array.isArray(M.b) ? M.b : []).slice(0, MEZ.radku).map(r => String(r).replace(/[^1]/g, '0')), W = cl(Math.max(1, ...b.map(r => r.length)), 2, MEZ.karet - 20);
      const okr = V => (Array.isArray(V) ? V : []).slice(0, 10).map(kar);
      pr.motiv = { b: doplnMotiv(b, W), c1: Math.max(0, bar(M.c1 == null ? 0 : M.c1)), c0: Math.max(0, bar(M.c0 == null ? 1 : M.c0)), sz: M.sz === 'S' ? 'S' : 'stridave', smer: ['S', 'Z', 'zrcadlo'].includes(M.smer) ? M.smer : 'Z', leva: okr(M.leva), prava: okr(M.prava), okraj: { po: cl(Math.round(+(M.okraj && M.okraj.po)) || 0, 0, 999) } };
      if (M.okraj && M.okraj.vyr) pr.motiv.okraj.vyr = 1;
      Object.assign(pr, zMotivu(pr));
    } else {
      if (!Array.isArray(x.karty)) throw new Error('Soubor neobsahuje návrh tkanice.');
      pr.karty = x.karty.slice(0, MEZ.karet).map(kar); while (pr.karty.length < 1) pr.karty.push(kar(null));
      const K = pr.karty.length; pr.otac = (Array.isArray(x.otac) ? x.otac : []).slice(0, MEZ.radku).map(T => String(T).replace(/[^FB]/g, '.').slice(0, K).padEnd(K, 'F')); if (!pr.otac.length) pr.otac = ['F'.repeat(K)];
    }
    if (x.pas && Array.isArray(x.pas.dily) && x.pas.dily.length) pr.pas = opravPas(pr, x.pas);
    return pr;
  }
  /** Díly pásu: všechny mají navlečení projektu, liší se jen plánem otáčení (volný) nebo motivem. Právě upravovaný díl drží otac / motiv.b projektu. */
  function opravPas(pr, x) {
    const mo = pr.rezim !== 'volny', K = pr.karty.length, W = mo ? pr.motiv.b[0].length : 0, i = cl(Math.round(+x.i) || 0, 0, Math.min(x.dily.length, MEZ.dilu) - 1);
    const dily = x.dily.slice(0, MEZ.dilu).map((d, j) => {
      const q = { nazev: String(d && d.nazev || '').slice(0, 60), opak: cl(Math.round(+(d && d.opak)) || 1, 1, 200) };
      if (mo) q.b = j === i ? pr.motiv.b.slice() : doplnMotiv((Array.isArray(d && d.b) ? d.b : []).slice(0, MEZ.radku).map(r => String(r).replace(/[^1]/g, '0')), W);
      else { q.otac = j === i ? pr.otac.slice() : (Array.isArray(d && d.otac) ? d.otac : []).slice(0, MEZ.radku).map(T => String(T).replace(/[^FB]/g, '.').slice(0, K).padEnd(K, 'F')); if (!q.otac.length) q.otac = ['F'.repeat(K)]; }
      return q;
    });
    return { dily, i, opak: cl(Math.round(+x.opak) || 1, 1, 100), vyr: x.vyr !== false, srov: x.srov !== false };
  }
  const noveId = () => 'k' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

  /* ---------- formát .tdd (Tablet Weaving Draft Designer) ---------- */
  /* Tam se první řádek čte dole, sklon v plánu je sklon stehu, S/Z i směr vpřed jsou stejné jako tady; jen dírky jdou obráceně (vpřed D, C, B, A). */
  function zTdd(text) {
    const radky = String(text).replace(/\r/g, '').split('\n').filter(l => !/^#/.test(l)), pal = {}, ot = [], barvy = []; let sz = '', faze = '', nazev = '';
    const kom = String(text).split('\n').filter(l => /^#/.test(l)); if (kom[1]) nazev = kom[1].replace(/^#\s*/, '').trim();
    for (const l of radky) {
      const m = l.match(/^\s*([0-9a-b])\s*-\s*(#[0-9a-f]{6})/i);
      if (m) pal[m[1].toLowerCase()] = m[2].toLowerCase();
      else if (/^[/\\]+\s*$/.test(l)) ot.push(l.trim());
      else if (/^[SZ]+\s*$/.test(l)) sz = l.trim();
      else if (/^[TOE]+\s*$/.test(l) && sz) faze = l.trim();
      else if (/^[0-9ab ]+$/i.test(l) && ot.length && !sz) barvy.push(l.toLowerCase());
    }
    const K = sz.length, n = barvy.length; if (!K || !ot.length || ![3, 4, 6].includes(n)) throw new Error('Tohle není soubor .tdd se 3, 4 nebo 6 dírkami.');
    const klice = Object.keys(pal).filter(k => barvy.some(r => r.slice(0, K).includes(k))), R = ot.length;
    if (!klice.length) throw new Error('V souboru .tdd chybí barvy.');
    const karty = [...sz].map((s, c) => ({ s, d: [...Array(n)].map((_, h) => { const z = (barvy[n - 1 - h][c] || ' '); return z === ' ' ? -1 : Math.max(0, klice.indexOf(z)); }) }));
    const otac = ot.reverse().map((l, r) => [...l.padEnd(K, '/')].slice(0, K).map((z, c) => { const vpred = (sz[c] === 'S') === (z === '/'), f = faze[c] || 'T'; if (f !== 'T' && (f === (vpred ? 'O' : 'E')) !== (r % 2 === 0)) return '.'; return vpred ? 'F' : 'B'; }).join(''));
    return oprav({ nazev: nazev || 'Tkanice', n, paleta: klice.map(k => ({ b: pal[k], j: '' })), karty, otac: otac.slice(0, R) });
  }
  function naTdd(pr) {
    // vadí jen barvy, které opravdu jsou v osnově; nepoužité se při dlouhé paletě vynechají
    if (pr.paleta.length > 12) { const U = [...new Set(pr.karty.flatMap(k => k.d))].filter(b => b >= 0).sort((a, b) => a - b); if (U.length <= 12) pr = Object.assign({}, pr, { paleta: U.map(b => pr.paleta[b]), karty: pr.karty.map(k => ({ s: k.s, d: k.d.map(b => (b < 0 ? -1 : U.indexOf(b))) })) }); }
    if (pr.paleta.length > 12) throw new Error('Formát .tdd má nejvýš 12 barev.');
    if (pr.otac.some(T => T.includes('.'))) throw new Error('Formát .tdd neumí karetky, které stojí jen v některých řádcích.');
    const Z = '0123456789ab', K = pr.karty.length;
    return '# tdd v1.1\n# ' + pr.nazev.replace(/\n/g, ' ') + '\n\n' + pr.otac.slice().reverse().map(T => [...T].map((z, c) => sklon(pr.karty[c].s, z)).join('')).join('\n') + '\n\n'
      + [...Array(pr.n)].map((_, y) => pr.karty.map(k => (k.d[pr.n - 1 - y] < 0 ? ' ' : Z[k.d[pr.n - 1 - y]])).join('')).join('\n') + '\n' + pr.karty.map(k => k.s).join('') + '\n' + 'T'.repeat(K) + '\n\n'
      + pr.paleta.map((p, i) => `${Z[i]} - ${p.b.toUpperCase()}`).join('\n') + '\n';
  }

  /* ---------- karetka 1 : 1 ---------- */
  /** Obrys a dírky karetky (mm, střed v 0, osa y dolů, pohled zleva: tkadlena vpravo). */
  function karetka(n, o = {}) {
    const a = o.velikost || 60, r = (o.dira || 6) / 2, okr = o.okraj == null ? 8 : o.okraj, V = [];
    // vrcholy po směru hodinových ručiček od pravého horního (poloha 0 = nahoře blíž ke tkadleně)
    const R = n === 4 ? a / Math.SQRT2 : n === 3 ? a / Math.sqrt(3) : a / 2, u0 = n === 4 ? -45 : n === 3 ? -30 : -60;
    for (let i = 0; i < n; i++) { const u = (u0 + i * 360 / n) * Math.PI / 180; V.push([R * Math.cos(u), R * Math.sin(u)]); }
    const kr = Math.cos(Math.PI / n), d = V.map(([x, y]) => { const f = 1 - okr / kr / R; return [x * f, y * f]; });
    return { vrcholy: V, dirky: d, r, zaobleni: Math.min(o.zaobleni == null ? 6 : o.zaobleni, a / 5) };
  }

  const API = { PISMENA, MEZ, MAT, PISMO, mod, cl, krok, dirka, polohy, sklon, tkej, barvaNiti, floaty, nejdelsi, opakovani, zkrut, prevaha, zrcadlo, opac, sekvence, rozsah, psatRozsahy, navod, uTkadleny, radekSmer, zhustit, obratOkraje, okrajPlan, sila, sirky, metraz, lozisko, zacatekDvojice, zMotivu, doplnMotiv, pismo, textMotiv, material, oprav, noveId, zTdd, naTdd, karetka, kopie };
  if (uzel) module.exports = API; else window.KARETKY = API;
})();
