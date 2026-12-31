/* Vrhcáby (backgammon) – pravidla, generátor tahů, zápis a počítačový soupeř. Bez DOM.
   Rozestavení: Int8Array(52). Hráč p má svá pole na p*26+1 … p*26+24 (číslované ze svého pohledu, domů se jde k 1),
   p*26+25 je bar, p*26+0 kameny vyvedené ven. Pole i jednoho hráče je pole 25−i druhého.
   Krok = [odkud, kam], kam = 0 znamená ven. Hráč 0 = bílý, 1 = černý. */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const SIT_ZDROJ = k => (uzel ? require(k ? './sit_hyper.js' : './sit.js') : k ? g.STARE_SIT_HYPER : g.STARE_SIT), Z = () => (uzel ? require('./zaver.js') : g.STARE_ZAVER);

  const BAR = 25, VEN = 0;
  /* Varianty se liší jen rozestavením; když ve volbách varianta chybí, je to obyčejná hra. */
  const VARIANTY = { klasik: { 24: 2, 13: 5, 8: 3, 6: 5 }, nack: { 24: 2, 23: 2, 13: 4, 8: 3, 6: 4 }, hyper: { 24: 1, 23: 1, 22: 1 } }, ROZESTAVENI = {}, KAMENU = {};
  for (const [id, r] of Object.entries(VARIANTY)) { const p = ROZESTAVENI[id] = new Int8Array(52); KAMENU[id] = 0; for (const [i, n] of Object.entries(r)) { p[+i] = p[26 + +i] = n; KAMENU[id] += n; } }
  const ZACATEK = ROZESTAVENI.klasik;

  // ---------- pravidla jednoho hodu ----------
  function vseDoma(p, o) { for (let i = 7; i <= 25; i++) if (p[o + i]) return false; return true; }
  function jdeKrok(p, hrac, z, d) {
    const o = hrac * 26, s = 26 - o;
    if (!p[o + z] || (z !== BAR && p[o + BAR])) return false;
    const na = z - d;
    if (na > 0) return p[s + 25 - na] < 2;
    if (!vseDoma(p, o)) return false;
    if (na === 0) return true;
    for (let i = z + 1; i <= 6; i++) if (p[o + i]) return false;   // větší číslo vyvádí jen z nejvzdálenějšího pole
    return true;
  }
  /* provede krok na místě, vrátí true, když vyhodil soupeřův kámen */
  function krok(p, hrac, z, d) {
    const o = hrac * 26, s = 26 - o, na = z - d;
    p[o + z]--;
    if (na <= 0) { p[o]++; return false; }
    p[o + na]++;
    if (p[s + 25 - na] === 1) { p[s + 25 - na] = 0; p[s + BAR]++; return true; }
    return false;
  }
  function zpetKrok(p, hrac, z, d, hit) {
    const o = hrac * 26, s = 26 - o, na = z - d;
    p[o + z]++;
    if (na <= 0) { p[o]--; return; }
    p[o + na]--;
    if (hit) { p[s + 25 - na] = 1; p[s + BAR]--; }
  }

  /* Kolik čísel z hodu jde nejvýš odehrát. */
  function nejdelsi(p, hrac, kostky) {
    const o = hrac * 26; let nej = 0;
    const videno = [];
    for (let k = 0; k < kostky.length; k++) {
      const d = kostky[k]; if (videno.includes(d)) continue; videno.push(d);
      const zbyle = kostky.slice(); zbyle.splice(k, 1);
      for (let z = 25; z >= 1; z--) {
        if (!p[o + z]) continue;
        if (jdeKrok(p, hrac, z, d)) {
          const h = krok(p, hrac, z, d), n = 1 + nejdelsi(p, hrac, zbyle);
          zpetKrok(p, hrac, z, d, h);
          if (n > nej) nej = n;
          if (nej === kostky.length) return nej;
        }
        if (z === BAR) break;
      }
    }
    return nej;
  }
  const rozbal = hod => hod[0] === hod[1] ? [hod[0], hod[0], hod[0], hod[0]] : [hod[0], hod[1]];

  /* Dovolené další kroky při zbylých číslech: jen ty, po kterých jde odehrát co nejvíc čísel,
     a když jde jen jedno ze dvou různých, musí to být větší. → [{z, d, na}] */
  function dalsiKroky(p, hrac, zbyle) {
    const o = hrac * 26, max = nejdelsi(p, hrac, zbyle), ven = [];
    if (!max) return ven;
    const ruzna = [...new Set(zbyle)];
    let cisla = ruzna;
    if (max === 1 && ruzna.length === 2) {
      const vetsi = Math.max(...ruzna);
      for (let z = 25; z >= 1; z--) if (p[o + z] && jdeKrok(p, hrac, z, vetsi)) { cisla = [vetsi]; break; }
    }
    for (const d of cisla) {
      const zb = zbyle.slice(); zb.splice(zb.indexOf(d), 1);
      for (let z = 25; z >= 1; z--) {
        if (!p[o + z] || !jdeKrok(p, hrac, z, d)) continue;
        const h = krok(p, hrac, z, d), n = 1 + nejdelsi(p, hrac, zb);
        zpetKrok(p, hrac, z, d, h);
        if (n === max) ven.push({ z, d, na: Math.max(0, z - d) });
      }
    }
    return ven;
  }

  /* Všechny různé výsledné pozice hodu. → [{p, kroky:[[z,na,d],…]}]; prázdné pole = nedá se hrát */
  const klicPozice = p => String.fromCharCode.apply(null, p.map(x => x + 40));
  function tahy(p0, hrac, a, b) {
    const o = hrac * 26, p = new Int8Array(p0), ven = new Map(), kroky = [];
    let max = 0;
    const uloz = () => {
      const n = kroky.length;
      if (n < max || !n) return;
      if (n > max) { max = n; ven.clear(); }
      const k = klicPozice(p);
      if (!ven.has(k)) ven.set(k, { p: new Int8Array(p), kroky: kroky.map(x => x.slice()), prvni: kroky[0][2] });
    };
    if (a === b) {
      const jdi = (n, od) => {
        let nic = true;
        if (n) for (let z = od; z >= 1; z--) {
          if (p[o + z] && jdeKrok(p, hrac, z, a)) {
            nic = false;
            const h = krok(p, hrac, z, a); kroky.push([z, Math.max(0, z - a), a]);
            jdi(n - 1, z);
            kroky.pop(); zpetKrok(p, hrac, z, a, h);
          }
        }
        if (nic) uloz();
      };
      jdi(4, 25);
    } else {
      for (const [d, e] of [[Math.max(a, b), Math.min(a, b)], [Math.min(a, b), Math.max(a, b)]]) {
        for (let z = 25; z >= 1; z--) {
          if (!p[o + z] || !jdeKrok(p, hrac, z, d)) continue;
          const h = krok(p, hrac, z, d); kroky.push([z, Math.max(0, z - d), d]);
          let nic = true;
          for (let y = 25; y >= 1; y--) {
            if (!p[o + y] || !jdeKrok(p, hrac, y, e)) continue;
            nic = false;
            const h2 = krok(p, hrac, y, e); kroky.push([y, Math.max(0, y - e), e]);
            uloz();
            kroky.pop(); zpetKrok(p, hrac, y, e, h2);
          }
          if (nic) uloz();
          kroky.pop(); zpetKrok(p, hrac, z, d, h);
        }
      }
    }
    let r = [...ven.values()];
    if (max === 1 && a !== b) { const v = Math.max(a, b); if (r.some(t => t.prvni === v)) r = r.filter(t => t.prvni === v); }
    return r;
  }

  const bodyDoCile = (p, hrac) => { let s = 0; for (let i = 1; i <= 25; i++) s += i * p[hrac * 26 + i]; return s; };
  function kontakt(p) {
    let a = 25, b = 25;
    while (a > 0 && !p[a]) a--;
    while (b > 0 && !p[26 + b]) b--;
    return a + b > 25;    // nejzadnější kameny se ještě míjejí
  }
  /* 0 = hraje se, jinak 1 běžná výhra, 2 gammon, 3 backgammon pro hráče, který vyvedl vše */
  function vse(p, hrac) {                              // má hráč všechny kameny venku?
    const o = hrac * 26; if (p[o] === 15) return true; if (p[o] < 3) return false;
    for (let i = 1; i <= 25; i++) if (p[o + i]) return false;
    return true;
  }
  function vyhra(p, hrac) {
    if (!vse(p, hrac)) return 0;
    const s = 26 - hrac * 26;
    if (p[s] > 0) return 1;
    for (let i = 19; i <= 25; i++) if (p[s + i]) return 3;   // v domě vítěze (jeho 1–6 = 24–19 poraženého) nebo na baru
    return 2;
  }

  // ---------- partie a utkání: stav + události ----------
  /* volby: { cil: 1|3|5|7|0 (0 = volná hra na body), krychle: bool, crawford: bool, jacoby: bool } */
  function novy(volby) {
    const v = Object.assign({ cil: 5, krychle: true, crawford: true, jacoby: false }, volby || {}); if (v.varianta && !ROZESTAVENI[v.varianta]) throw new Error('vrhcáby: neznámá varianta');
    return novaPartie({ volby: v, skore: [0, 0], partie: 0, bylCrawford: false, hodu: 0 });
  }
  function novaPartie(z) {
    const cil = z.volby.cil, blizko = cil > 0 && z.skore.some(s => s === cil - 1);
    const crawford = !!(z.volby.crawford && z.volby.krychle && blizko && !z.bylCrawford && cil > 1);
    return {
      volby: z.volby, skore: z.skore.slice(), partie: z.partie + 1, hodu: z.hodu,
      crawford, bylCrawford: z.bylCrawford || crawford,
      p: new Int8Array(ROZESTAVENI[z.volby.varianta || 'klasik']), naTahu: -1, faze: 'zacatek', kostky: null, zbyle: [], kroky: [], predTahem: null,
      krychle: { hodnota: 1, vlastnik: -1 }, vysledek: null, zapas: -1,
    };
  }
  const kopie = s => Object.assign({}, s, {
    skore: s.skore.slice(), p: new Int8Array(s.p), kostky: s.kostky && s.kostky.slice(), zbyle: s.zbyle.slice(),
    kroky: s.kroky.map(k => k.slice()), predTahem: s.predTahem && new Int8Array(s.predTahem), krychle: Object.assign({}, s.krychle), vysledek: s.vysledek && Object.assign({}, s.vysledek),
  });
  function smiZdvojit(s) {
    if (s.faze !== 'hod' || !s.volby.krychle || s.crawford) return false;
    if (s.volby.cil === 1) return false;
    if (s.krychle.vlastnik !== -1 && s.krychle.vlastnik !== s.naTahu) return false;
    if (s.krychle.hodnota >= 64) return false;
    return !(s.volby.cil && s.skore[s.naTahu] + s.krychle.hodnota >= s.volby.cil);   // k ničemu: hodnota už na výhru stačí
  }
  function konecPartie(s, vitez, druh, duvod) {
    const zdvojeno = s.krychle.hodnota > 1;
    let nasobek = druh;
    if (druh > 1 && !s.volby.cil && s.volby.jacoby && s.volby.krychle && !zdvojeno) nasobek = 1;
    const body = nasobek * s.krychle.hodnota;
    s.vysledek = { vitez, druh, body, duvod };
    s.skore[vitez] += body;
    s.faze = 'konec'; s.kostky = null; s.zbyle = []; s.kroky = []; s.predTahem = null;
    if (s.volby.cil && s.skore[vitez] >= s.volby.cil) s.zapas = vitez;
    return s;
  }
  /* Události: {t:'zac',k:[a,b]} {t:'hod',k:[a,b]} {t:'krok',z,d} {t:'zpet'} {t:'hotovo'} {t:'tah',kroky:[[z,na,d]…]}
     {t:'dvoj'} {t:'prijmi'} {t:'odmitni'} {t:'vzdej',h,n} {t:'dalsi'} → nový stav (vyhodí chybu, když událost nejde) */
  function proved(s0, u) {
    const s = kopie(s0), chyba = t => { throw new Error('vrhcáby: ' + t); };
    const kostkaOk = k => k && k.length === 2 && k.every(x => x >= 1 && x <= 6 && x % 1 === 0);
    switch (u.t) {
      case 'zac':
        if (s.faze !== 'zacatek' || !kostkaOk(u.k)) chyba('losování');
        s.hodu++;
        s.kostky = u.k.slice();
        if (u.k[0] === u.k[1]) return s;                       // stejná čísla – hází se znovu
        s.naTahu = u.k[0] > u.k[1] ? 0 : 1; s.faze = 'tah'; s.zbyle = rozbal(u.k); s.predTahem = new Int8Array(s.p); s.kroky = [];
        return s;
      case 'hod':
        if (s.faze !== 'hod' || !kostkaOk(u.k)) chyba('hod');
        s.hodu++;
        s.kostky = u.k.slice(); s.faze = 'tah'; s.zbyle = rozbal(u.k); s.predTahem = new Int8Array(s.p); s.kroky = [];
        return s;
      case 'krok': {
        if (s.faze !== 'tah') chyba('krok mimo tah');
        if (!dalsiKroky(s.p, s.naTahu, s.zbyle).some(k => k.z === u.z && k.d === u.d)) chyba('nedovolený krok ' + u.z + '/' + u.d);
        const h = krok(s.p, s.naTahu, u.z, u.d);
        s.kroky.push([u.z, Math.max(0, u.z - u.d), h ? 1 : 0]); s.zbyle.splice(s.zbyle.indexOf(u.d), 1);
        return s;
      }
      case 'zpet':
        if (s.faze !== 'tah') chyba('zpět mimo tah');
        s.p = new Int8Array(s.predTahem); s.kroky = []; s.zbyle = rozbal(s.kostky);
        return s;
      case 'hotovo': {
        if (s.faze !== 'tah') chyba('hotovo mimo tah');
        const h = s.naTahu, v = vyhra(s.p, h);
        if (!v && nejdelsi(s.p, h, s.zbyle)) chyba('ještě jde hrát');
        if (v) return konecPartie(s, h, v, 'vyvedeno');
        s.naTahu = 1 - h; s.faze = 'hod'; s.zbyle = []; s.kroky = []; s.predTahem = null; s.kostky = null;
        return s;
      }
      case 'tah': {
        if (s.faze !== 'tah' || s.kroky.length) chyba('tah');
        let t = s;
        for (const [z, , d] of u.kroky) t = proved(t, { t: 'krok', z, d });
        return proved(t, { t: 'hotovo' });
      }
      case 'dvoj':
        if (!smiZdvojit(s)) chyba('zdvojení');
        s.faze = 'nabidka'; return s;
      case 'prijmi':
        if (s.faze !== 'nabidka') chyba('přijetí');
        s.krychle = { hodnota: s.krychle.hodnota * 2, vlastnik: 1 - s.naTahu }; s.faze = 'hod'; return s;
      case 'odmitni':
        if (s.faze !== 'nabidka') chyba('odmítnutí');
        return konecPartie(s, s.naTahu, 1, 'odmitnuto');
      case 'vzdej':
        if (s.faze === 'konec' || s.faze === 'zacatek' || ![1, 2, 3].includes(u.n) || !(u.h === 0 || u.h === 1)) chyba('vzdání');
        return konecPartie(s, 1 - u.h, u.n, 'vzdano');
      case 'dalsi':
        if (s.faze !== 'konec' || s.zapas >= 0) chyba('další partie');
        return novaPartie(s);
    }
    return chyba('neznámá událost ' + u.t);
  }

  // ---------- zápis ----------
  /* 24/18, 13/11(2), bar/20*, 6/off – kroky téhož kamene se spojí, vyhození zůstane označené i cestou */
  function zapisTahu(kroky) {
    if (!kroky.length) return '—';
    const cesty = [];
    for (const [z, na, hit] of kroky) {
      const c = cesty.find(x => x.konec === z && !x.zavrena);
      if (c) { c.konec = na; if (hit) c.body.push(na + '*'); c.hit = hit; }
      else cesty.push({ zac: z, konec: na, body: [], hit });
      const posl = c || cesty[cesty.length - 1];
      if (hit && !c) posl.body.push(na + '*');
    }
    const jm = i => i === BAR ? 'bar' : i === VEN ? 'off' : String(i);
    const t = cesty.map(c => { const mezi = c.body.filter(b => b !== c.konec + '*'); return [jm(c.zac), ...mezi, jm(c.konec) + (c.hit ? '*' : '')].join('/'); });
    const pocty = new Map(); t.forEach(x => pocty.set(x, (pocty.get(x) || 0) + 1));
    return [...pocty].sort((a, b) => (parseInt(b[0]) || 25) - (parseInt(a[0]) || 25)).map(([x, n]) => n > 1 ? x + '(' + n + ')' : x).join(' ');
  }

  // ---------- neuronová síť (naučená samohrou, viz _test/stare_deskovky_uceni.js) ----------
  /* Vstup z pohledu hráče, který bude házet: 24×4 vlastních, 24×4 soupeřových, bary, vyvedené. Výstup: P(výhra), P(gammon pro), P(gammon proti). */
  const VSTUPU = 196, VYSTUPU = 3;
  function vstup(p, hrac, x) {
    x.fill(0);
    for (let s = 0; s < 2; s++) {
      const o = (s ? 1 - hrac : hrac) * 26, q = s * 98;
      for (let i = 1; i <= 24; i++) {
        const n = p[o + i]; if (!n) continue;
        const k = q + (i - 1) * 4;
        x[k] = 1; if (n > 1) x[k + 1] = 1; if (n > 2) x[k + 2] = 1; if (n > 3) x[k + 3] = (n - 3) / 2;
      }
      x[q + 96] = p[o + BAR] / 2; x[q + 97] = p[o] / 15;
    }
    return x;
  }
  /* hyper-backgammon (tři kameny) má vlastní síť: ta na patnáct kamenů takové pozice nikdy neviděla a hrála je hůř než jednoduchá pravidla */
  const site = [null, null], kteraSit = p => { let n = 0; for (let i = 0; i < 26; i++) n += p[i]; return n <= 3 ? 1 : 0; };
  function nactiSit(k) {
    if (site[k]) return site[k];
    const z = SIT_ZDROJ(k); if (!z) return null;
    const bin = typeof atob === 'function' ? atob(z.vahy) : Buffer.from(z.vahy, 'base64').toString('latin1');
    const n = bin.length / 2, v = new Float32Array(n);
    for (let i = 0; i < n; i++) { let c = bin.charCodeAt(2 * i) | bin.charCodeAt(2 * i + 1) << 8; if (c > 32767) c -= 65536; v[i] = c / z.meritko; }
    const H = z.skrytych; let i = 0; const kus = k => v.subarray(i, i += k);
    return site[k] = { H, A: kus(VSTUPU * H), a: kus(H), B: kus(H * VYSTUPU), b: kus(VYSTUPU), h: new Float32Array(H), x: new Float32Array(VSTUPU), y: new Float32Array(VYSTUPU) };
  }
  function sitSpocti(S, p, hrac) {
    const { H, A, a, B, b, h, x, y } = S;
    vstup(p, hrac, x);
    h.set(a);
    for (let i = 0; i < VSTUPU; i++) { const xi = x[i]; if (xi) { const o = i * H; for (let j = 0; j < H; j++) h[j] += xi * A[o + j]; } }
    for (let j = 0; j < H; j++) h[j] = 1 / (1 + Math.exp(-h[j]));
    for (let k = 0; k < VYSTUPU; k++) { let s = b[k]; const o = k * H; for (let j = 0; j < H; j++) s += B[o + j] * h[j]; y[k] = 1 / (1 + Math.exp(-s)); }
    return y;
  }
  /* Odhad pro hráče, který bude házet: {v, g, m} = výhra, z toho gammon, prohra gammonem */
  function odhad(p, hrac) {
    for (const h of [0, 1]) { const w = vyhra(p, h); if (w) return h === hrac ? { v: 1, g: w > 1 ? 1 : 0, m: 0 } : { v: 0, g: 0, m: w > 1 ? 1 : 0 }; }
    const y = sitSpocti(nactiSit(kteraSit(p)), p, hrac);
    let v = y[0]; const zav = kontakt(p) ? null : Z();
    if (zav) { const a = zav.kod(p, hrac), b = a < 0 ? -1 : zav.kod(p, 1 - hrac); if (b >= 0) v = zav.sance(a, b); }      // oba doma a už se nepotkají: počítá se přesně
    const lzeG = !p[(1 - hrac) * 26], lzeM = !p[hrac * 26];      // kdo už vyváděl, gammonem neprohraje
    return { v, g: lzeG ? Math.min(y[1], v) : 0, m: lzeM ? Math.min(y[2], 1 - v) : 0 };
  }

  // ---------- hodnota výsledku (volná hra i utkání) ----------
  /* Rovnost zápasu podle „kolik bodů schází“, Tom Keith: How to Compute a Match Equity Table (bkgm.com), převod z −1…+1 na 0…1 */
  const MET = [
    [0, .40, .51, .66, .71, .81, .84], [-.40, 0, .19, .35, .49, .61, .69], [-.51, -.19, 0, .16, .31, .44, .54],
    [-.66, -.35, -.16, 0, .15, .29, .40], [-.71, -.49, -.31, -.15, 0, .14, .26], [-.81, -.61, -.44, -.29, -.14, 0, .12], [-.84, -.69, -.54, -.40, -.26, -.12, 0]];
  /* po Crawfordově partii (vede hráč, kterému schází 1): šance vedoucího podle toho, kolik schází druhému; hodnoty z téhož článku */
  const POCRAWFORD = [1, 0, .02, .40, .42, .66, .67, .80];
  function sanceZapasu(s, skore, h) {
    const cil = s.volby.cil, a = cil - skore[h], b = cil - skore[1 - h];
    if (a <= 0) return 1; if (b <= 0) return -1;
    if ((a === 1 || b === 1) && a !== b && s.bylCrawford) return a === 1 ? POCRAWFORD[b] : -POCRAWFORD[a];
    return MET[a - 1][b - 1];
  }
  /* hodnota konce partie za n bodů pro hráče h (h vyhrál, když kdo = 1, prohrál při −1) */
  function cena(s, h, body, kdo) {
    if (!s.volby.cil) return kdo * body;
    const sk = s.skore.slice(); sk[kdo > 0 ? h : 1 - h] += body;
    return sanceZapasu(s, sk, h);
  }
  /* očekávaná hodnota pro h, když se dohraje s krychlí hodnoty kr bez dalších zdvojení; o = odhad z pohledu h */
  function ocekavani(s, h, o, kr) {
    const g = (!s.volby.cil && s.volby.jacoby && s.volby.krychle && kr === 1) ? 1 : 2;
    return (o.v - o.g) * cena(s, h, kr, 1) + o.g * cena(s, h, g * kr, 1) + (1 - o.v - o.m) * cena(s, h, kr, -1) + o.m * cena(s, h, g * kr, -1);
  }

  // ---------- soupeř ----------
  const HODY = (() => { const r = []; for (let a = 1; a <= 6; a++) for (let b = 1; b <= a; b++) r.push([a, b, a === b ? 1 : 2]); return r; })();
  const obrat = o => ({ v: 1 - o.v, g: o.m, m: o.g });

  /* jednoduché bodování pro střední úroveň: běh, slabé kameny, uzavřená pole, řada */
  function hodnotaLidska(p, h) {
    const o = h * 26, s = 26 - o;
    if (vse(p, h)) return 1e6;
    let v = bodyDoCile(p, 1 - h) - bodyDoCile(p, h) + p[o] * 6 - p[s] * 6;
    if (!kontakt(p)) return v;
    const cile = []; for (let i = 1; i <= 25; i++) if (p[s + i]) cile.push(25 - i);     // odkud (v mém číslování) soupeř míří na mé kameny
    let rada = 0, nejRada = 0;
    for (let i = 1; i <= 24; i++) {
      const n = p[o + i];
      if (n >= 2) { v += i <= 6 ? 7 : i <= 8 ? 6 : i >= 19 ? 4 : 2; rada++; if (rada > nejRada) nejRada = rada; } else rada = 0;
      if (n > 3) v -= (n - 3) * 2;
      if (n === 1) {
        let stril = 0;
        for (const c of cile) { const r = i - c; if (r > 0) stril = Math.max(stril, r <= 6 ? 11 + r * .8 : r <= 12 ? 5 : 1); }
        v -= stril * (25 - i) / 24 * (1 + .12 * pocetPoli(p, 1 - h));
      }
    }
    v += nejRada * nejRada * 1.3;
    v += p[s + BAR] * (8 + 5 * pocetPoli(p, h));
    return v;
  }
  const pocetPoli = (p, h) => { let n = 0; for (let i = 1; i <= 6; i++) if (p[h * 26 + i] >= 2) n++; return n; };

  /* hodnota pozice po mém tahu (hází soupeř) */
  const poTahu = (s, h, p) => { const w = vyhra(p, h); return ocekavani(s, h, w ? { v: 1, g: w > 1 ? 1 : 0, m: 0 } : obrat(odhad(p, 1 - h)), s.krychle.hodnota); };
  /* o krok dál: průměr přes 21 hodů soupeře a jeho nejlepší odpověď */
  function hloubeji(s, h, p) {
    if (vyhra(p, h)) return poTahu(s, h, p);
    const j = 1 - h; let sum = 0;
    for (const [a, b, vaha] of HODY) {
      const t = tahy(p, j, a, b); let nej;
      if (!t.length) nej = -ocekavani(s, h, odhad(p, h), s.krychle.hodnota);
      else { nej = -Infinity; for (const x of t) { const e = poTahu(s, j, x.p); if (e > nej) nej = e; } }
      sum -= vaha * nej;
    }
    return sum / 36;
  }

  /* krychle: 1 sám nezdvojuje, 2 rozhoduje podle závodu, 3 podle sítě */
  const UROVNE = { 1: { sum: 34, krychle: 1 }, 2: { sum: 0, krychle: 2 }, 3: { sit: 2, krychle: 3 } };
  /* žebříček pro přizpůsobivého soupeře, změřený zápasy sousedních stupňů (_test/stare_deskovky_zebricek.js) */
  const STUPNE = [{ sum: 110, krychle: 1 }, { sum: 45, krychle: 1 }, { sum: 18, krychle: 2 }, { sum: 0, krychle: 2 }, { sit: 1, sum: .22, krychle: 3 }, { sit: 1, sum: 0, krychle: 3 }, { sit: 2, krychle: 3 }];
  const stupne = () => STUPNE;
  /* Vybere tah: { kroky, hodnota, poradi:[{kroky, hodnota}] }. uroven 1 lehká, 2 střední, 3 těžká, nebo stupeň žebříčku */
  function vyberTah(s, uroven, nahoda) {
    const S = typeof uroven === 'object' ? uroven : UROVNE[uroven];
    const h = s.naTahu, t = tahy(s.p, h, s.kostky[0], s.kostky[1]);
    if (!t.length) return { kroky: [], hodnota: 0, poradi: [] };
    if (!S.sit) {
      const rnd = nahoda || Math.random;
      for (const x of t) x.e = hodnotaLidska(x.p, h) + (rnd() - .5) * S.sum;
      t.sort((a, b) => b.e - a.e);
    } else if (S.sit === 1) {                                // síť bez výhledu na soupeřovy odpovědi, slabší stupně s nepřesným odhadem
      const rnd = nahoda || Math.random, k = s.volby.cil ? .5 : s.krychle.hodnota;
      for (const x of t) x.e = poTahu(s, h, x.p) + (rnd() - .5) * S.sum * k;
      t.sort((a, b) => b.e - a.e);
    } else {
      for (const x of t) x.e = poTahu(s, h, x.p);
      t.sort((a, b) => b.e - a.e);
      const mez = t[0].e, n = Math.min(t.length, 8), uzke = t.slice(0, n).filter(x => mez - x.e < .16 * s.krychle.hodnota || s.volby.cil);
      if (uzke.length > 1) { for (const x of uzke) x.e = hloubeji(s, h, x.p); uzke.sort((a, b) => b.e - a.e); t.splice(0, uzke.length, ...uzke); }
    }
    return { kroky: t[0].kroky, hodnota: t[0].e, poradi: t.slice(0, 5).map(x => ({ kroky: x.kroky, hodnota: x.e })) };
  }

  // ---------- zdvojení ----------
  /* Podíl „živé krychle“ podle R. Janowského (Take-Points in Money Games, bkgm.com): 0 = krychle už nikomu nepomůže,
     1 = vždycky se zdvojí přesně v nejlepší chvíli. Běžně kolem 2/3; pro závod vyladěno podle databáze závodů T. Keitha
     (Cube Handling in Noncontact Positions, bkgm.com), měření je v _test/stare_deskovky_krychle.js. muze = smí hráč, z jehož pohledu se počítá, krychli použít */
  const zivost = (p, muze) => kontakt(p) ? .68 : muze ? .78 : Math.max(.4, Math.min(.65, .42 + .003 * Math.min(bodyDoCile(p, 0), bodyDoCile(p, 1))));
  /* hodnota výhry a prohry při krychli kr z pohledu h; bezG = gammony se nepočítají (Jacobyho pravidlo a netknutá krychle) */
  function mezeHodnot(s, h, o, kr, bezG) {
    const gw = bezG || o.v <= 0 ? 0 : o.g / o.v, gl = bezG || o.v >= 1 ? 0 : o.m / (1 - o.v);
    return { vyh: (1 - gw) * cena(s, h, kr, 1) + gw * cena(s, h, 2 * kr, 1), pro: (1 - gl) * cena(s, h, kr, -1) + gl * cena(s, h, 2 * kr, -1) };
  }
  const krychleKNicemu = (s, h, kr) => s.volby.cil ? s.skore[h] + kr >= s.volby.cil : kr >= 64;
  /* nejmenší šance na výhru, se kterou má hráč h přijmout zdvojení z kr na 2kr; x = živost krychle */
  function bodPrijeti(s, h, o, kr, x) {
    const M = mezeHodnot(s, h, o, 2 * kr, false), pusti = cena(s, h, kr, -1), mrtvy = (pusti - M.pro) / (M.vyh - M.pro || 1e-9);
    if (krychleKNicemu(s, h, 2 * kr) || !x || kr > 32) return mez01(mrtvy);
    const cp = 1 - bodPrijeti(s, 1 - h, obrat(o), 2 * kr, 1), zivy = cp * (pusti - M.pro) / (cena(s, h, 2 * kr, 1) - M.pro || 1e-9);
    return mez01(x * zivy + (1 - x) * mrtvy);
  }
  const mez01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  /* Očekávaný zisk hráče h, který hodí, při krychli kr v držení vlastnik (−1 uprostřed, 0/1 hráč); mezi mrtvou a živou krychlí se prokládá podílem x */
  function sKrychli(s, h, o, kr, vlastnik, x) {
    const bezG = !s.volby.cil && s.volby.jacoby && s.volby.krychle && kr === 1, M = mezeHodnot(s, h, o, kr, bezG), mrtva = M.pro + (M.vyh - M.pro) * o.v;
    if (!s.volby.krychle || s.crawford) return mrtva;
    const ja = vlastnik !== 1 - h && !krychleKNicemu(s, h, kr), on = vlastnik !== h && !krychleKNicemu(s, 1 - h, kr);
    if (!ja && !on) return mrtva;
    const B = [[0, M.pro]];
    if (on) B.push([bodPrijeti(s, h, o, kr, 1), cena(s, h, kr, -1)]);
    if (ja) B.push([1 - bodPrijeti(s, 1 - h, obrat(o), kr, 1), cena(s, h, kr, 1)]);
    B.push([1, M.vyh]);
    let i = 1; while (i < B.length - 1 && o.v > B[i][0]) i++;
    const [a, ya] = B[i - 1], [b, yb] = B[i], ziva = b > a ? ya + (yb - ya) * (o.v - a) / (b - a) : yb;
    return x * ziva + (1 - x) * mrtva;
  }
  /* Rozbor rozhodnutí o krychli pro hráče na tahu před hodem. Hodnoty jsou v bodech, v utkání v šanci na celé utkání (−1 až 1).
     nd = nezdvojit, dt = zdvojit a soupeř přijme, dp = zdvojit a soupeř odmítne */
  function rozborKrychle(s, odh) {
    const h = s.naTahu, kr = s.krychle.hodnota, o = odh || odhadPresny(s.p, h), x = zivost(s.p, false), up = odh ? null : uplne(s, h), dp = cena(s, h, kr, 1);
    const nd = up ? up.nd * kr : sKrychli(s, h, o, kr, s.krychle.vlastnik, zivost(s.p, s.krychle.vlastnik !== 1 - h)), dt = up ? up.dt * kr : sKrychli(s, h, o, 2 * kr, 1 - h, x);
    const prijme = dt <= dp, po = Math.min(dt, dp), zdvojit = po > nd + 1e-9;
    return { v: up ? up.v : o.v, g: up ? 0 : o.g, m: up ? 0 : o.m, presne: !!up, nd, dt, dp, zdvojit, prijme, moc: !zdvojit && dt > dp, prijeti: bodPrijeti(s, 1 - h, obrat(o), kr, x), chybaNd: Math.max(0, po - nd), chybaZdvojeni: Math.max(0, nd - po), chybaPrijeti: Math.max(0, dt - dp), chybaOdmitnuti: Math.max(0, dp - dt) };
  }
  /* malá koncovka ve hře na body: úplný výpočet se všemi hody, tahy i dalším zdvojováním */
  function uplne(s, h) {
    if (s.volby.cil || kontakt(s.p) || !s.p[0] || !s.p[26] || s.krychle.hodnota > 4 || s.krychle.vlastnik === 1 - h) return null;
    const z = Z(), a = z.kod(s.p, h), b = a < 0 ? -1 : z.kod(s.p, 1 - h);
    return b >= 0 && z.jdeUplne(a, b) ? z.krychle(a, b, s.krychle.vlastnik === h) : null;
  }
  const zpusobKrychle = u => typeof u === 'object' ? u.krychle : u;
  /* Má hráč na tahu zdvojit? Lehká úroveň krychli sama nenabízí. */
  function chceZdvojit(s, uroven) {
    const u = zpusobKrychle(uroven);
    if (!smiZdvojit(s) || u === 1) return false;
    if (u === 3) { const r = rozborKrychle(s); return r.zdvojit; }
    const h = s.naTahu, o = odhadBehu(s.p, h), kr = s.krychle.hodnota;
    const padne = cena(s, h, kr, 1), bez = ocekavani(s, h, o, kr), vezme = ocekavani(s, h, o, 2 * kr);
    if (bez >= padne) return false;                          // hraje se dál na gammon
    if (Math.min(vezme, padne) <= bez) return false;
    if (s.volby.cil && s.skore[1 - h] === s.volby.cil - 1) return true;   // po Crawfordovi není co ztratit
    return o.v >= (kontakt(s.p) ? .69 : .72) || vezme >= padne;
  }
  /* Přijme druhý hráč nabídku? (na tahu je ten, kdo zdvojil) */
  function prijmeZdvojeni(s, uroven) {
    if (zpusobKrychle(uroven) === 3) return rozborKrychle(s).prijme;
    const j = 1 - s.naTahu, o = obrat(odhadBehu(s.p, s.naTahu)), kr = s.krychle.hodnota;
    const rezerva = s.volby.cil ? .02 : .06 * kr;            // držení krychle má svou cenu
    return ocekavani(s, j, o, 2 * kr) + rezerva >= cena(s, j, kr, -1);
  }
  /* Za kolik je rozumné přijmout vzdání: nejnižší násobek, při kterém vítěz dalším hraním nezíská víc */
  function cenaVzdani(s, h) {
    const w = 1 - h, o = s.naTahu === w ? odhadPresny(s.p, w) : obrat(odhadPresny(s.p, h));
    const max = [19, 20, 21, 22, 23, 24, 25].some(i => s.p[h * 26 + i]) && !s.p[h * 26] && s.p[w * 26] ? 3 : s.p[h * 26] ? 1 : 2;
    const hraj = ocekavani(s, w, o, s.krychle.hodnota);
    for (let n = 1; n < max; n++) if (cena(s, w, n * s.krychle.hodnota, 1) >= hraj - 1e-3) return n;
    return max;
  }
  function odhadPresny(p, h) {                               // hráč h bude házet: průměr přes jeho hody, v závodě rozdělení počtu hodů do konce
    if (!kontakt(p) && Z()) return Z().zavod(p, h);
    let v = 0, g = 0, m = 0;
    for (const [a, b, vaha] of HODY) {
      const t = tahy(p, h, a, b); let nej = null, e = -Infinity;
      if (!t.length) nej = obrat(odhad(p, 1 - h));
      else for (const x of t) { const w = vyhra(x.p, h), o = w ? { v: 1, g: w > 1 ? 1 : 0, m: 0 } : obrat(odhad(x.p, 1 - h)), q = 2 * o.v - 1 + o.g - o.m; if (q > e) { e = q; nej = o; } }
      v += vaha * nej.v; g += vaha * nej.g; m += vaha * nej.m;
    }
    return { v: v / 36, g: g / 36, m: m / 36 };
  }
  function odhadBehu(p, h) {                                 // střední úroveň: jen podle zbývající cesty a barů
    const a = bodyDoCile(p, h) - 4 + 6 * p[h * 26 + BAR], b = bodyDoCile(p, 1 - h) + 6 * p[26 - h * 26 + BAR], s = Math.sqrt(a + b + 1) * 1.35;
    return { v: 1 / (1 + Math.exp(-1.7 * (b - a) / s)), g: 0, m: 0 };
  }

  // ---------- ověření simulací ----------
  /* Dohrává partii z dané pozice obyčejnou hrou sítě (včetně zdvojování) a počítá průměr pro hráče h.
     co: 'nd' hází se bez zdvojení, 'dt' soupeř zdvojení přijal, 'dal' normální pokračování (na tahu je s.naTahu a smí zdvojit).
     zkratit: true = jakmile se kameny minou a všechny jsou doma, dosadí se místo dohrávání vypočtená hodnota.
     První dva hody se berou rovnoměrně ze všech 36 × 36 dvojic, tím se srovnají náhodné výkyvy. */
  function simulace(s, o) {
    const h = o.hrac === undefined ? s.naTahu : o.hrac, rnd = o.nahoda || Math.random, zac = Math.floor(rnd() * 1296); let n = 0, soucet = 0, ctverce = 0;
    const kost = () => 1 + Math.floor(rnd() * 6);
    function partie(i) {
      const poradi = (i * 473 + zac) % 1296, dane = [poradi % 36, poradi / 36 | 0];
      let p = s.p, t = s.naTahu, kr = s.krychle.hodnota, vl = s.krychle.vlastnik, zdvojit = o.co === 'dal'; if (o.co === 'dt') { kr *= 2; vl = 1 - t; }
      const w = Object.assign({}, s, { krychle: { hodnota: kr, vlastnik: vl } });
      for (let kolo = 0; kolo < 400; kolo++) {
        w.krychle.hodnota = kr; w.krychle.vlastnik = vl; w.p = p; w.naTahu = t; w.faze = 'hod';
        if (zdvojit && smiZdvojit(w)) { const od = odhad(p, t); if (od.v > .45 || s.volby.cil) { const r = rozborKrychle(w, od); if (r.zdvojit) { if (!r.prijme) return cena(s, h, kr, t === h ? 1 : -1); kr *= 2; vl = 1 - t; w.krychle.hodnota = kr; w.krychle.vlastnik = vl; } } }
        if (o.zkratit && (zdvojit || kolo) && !kontakt(p) && Z().kod(p, 0) >= 0 && Z().kod(p, 1) >= 0) { const r = rozborKrychle(w, odhad(p, t)), e = smiZdvojit(w) ? Math.max(r.nd, Math.min(r.dt, r.dp)) : r.nd; return t === h ? e : -e; }
        zdvojit = true;
        const a = kolo < 2 ? dane[kolo] % 6 + 1 : kost(), b = kolo < 2 ? (dane[kolo] / 6 | 0) + 1 : kost(), T = tahy(p, t, a, b);
        if (T.length) {
          let nej = T[0].p, e = -Infinity; if (T.length > 1) for (const x of T) { const v = poTahu(w, t, x.p); if (v > e) { e = v; nej = x.p; } }
          p = nej; const v = vyhra(p, t);
          if (v) { const nas = v > 1 && !s.volby.cil && s.volby.jacoby && s.volby.krychle && kr === 1 ? 1 : v; return cena(s, h, nas * kr, t === h ? 1 : -1); }
        }
        t = 1 - t;
      }
      return 0;
    }
    return { krok(k) { for (let i = 0; i < k; i++) { const v = partie(n++); soucet += v; ctverce += v * v; } const pr = soucet / n; return { n, prumer: pr, chyba: n > 1 ? Math.sqrt(Math.max(0, ctverce / n - pr * pr) / n) : 9 }; } };
  }

  const API = {
    BAR, VEN, VARIANTY, ROZESTAVENI, KAMENU, UROVNE, stupne, vse, rozborKrychle, sKrychli, bodPrijeti, simulace, poTahu, hloubeji, cena, obrat, zivost, ZACATEK, VSTUPU, VYSTUPU, HODY, novy, proved, kopie, tahy, dalsiKroky, nejdelsi, rozbal, jdeKrok, krok, zpetKrok, vyhra, kontakt, bodyDoCile, klicPozice,
    smiZdvojit, zapisTahu, vstup, odhad, odhadPresny, vyberTah, chceZdvojit, prijmeZdvojeni, cenaVzdani, hodnotaLidska, sanceZapasu, ocekavani, sitSpocti,
    nastavSit(s, k = 0) { site[k] = s; },
  };
  if (uzel) module.exports = API;
  g.STARE_VRHCABY = API;
})(typeof self !== 'undefined' ? self : globalThis);
