/* Modelář 3D – transformace uzlů (bez DOM, jde v node).
   Všechny funkce berou dokument a vrací nový (neměnné úpravy), zamčené
   uzly se nehýbou. Pracovní rovina: { puvod: [x,y,z], osy: [u, v, n] }
   (ortonormální báze, n je normála); deska = M.ROVINA_DESKY. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const V = THREE.Vector3;

  M.ROVINA_DESKY = { puvod: [0, 0, 0], osy: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };

  /** Kvaternion natočení roviny (lokální X, Y, Z → u, v, n). */
  M.quatRoviny = function (r) {
    const m = new THREE.Matrix4().makeBasis(new V(...r.osy[0]), new V(...r.osy[1]), new V(...r.osy[2]));
    return new THREE.Quaternion().setFromRotationMatrix(m);
  };

  /** Rovina v bodě s normálou n; osa u je průmět světové X (nebo Y). */
  M.rovinaZBodu = function (bod, normala) {
    const n = new V(...normala).normalize();
    let u = new V(1, 0, 0).sub(n.clone().multiplyScalar(n.x));
    if (u.lengthSq() < 1e-6) u = new V(0, 1, 0).sub(n.clone().multiplyScalar(n.y));
    u.normalize();
    const v = new V().crossVectors(n, u);
    const c = x => Math.abs(x) < 1e-12 ? 0 : x;
    return { puvod: bod.slice(), osy: [u.toArray().map(c), v.toArray().map(c), n.toArray().map(c)] };
  };

  const zamcene = (dok, ids) => {
    const set = new Set(ids);
    return dok.uzly.filter(u => set.has(u.id) && !u.zamceno);
  };

  /** Společná světová obálka uzlů. */
  M.obalkaVice = function (uzly) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const u of uzly) {
      const o = M.obalkaUzlu(u);
      for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], o.min[k]); max[k] = Math.max(max[k], o.max[k]); }
    }
    return { min, max, stred: [0, 1, 2].map(k => (min[k] + max[k]) / 2) };
  };

  M.posunUzly = function (dok, ids, d) {
    return M.upravUzly(dok, zamcene(dok, ids).map(u => u.id), u => ({ poloha: u.poloha.map((v, i) => v + d[i]) }));
  };

  /** Otočení kolem světové osy (vektor) procházející bodem stred, úhel ve stupních. */
  M.otocUzly = function (dok, ids, osa, uhel, stred) {
    const qa = new THREE.Quaternion().setFromAxisAngle(new V(...osa).normalize(), uhel * M.st);
    const c = new V(...stred);
    return M.upravUzly(dok, zamcene(dok, ids).map(u => u.id), u => {
      const p = new V(...u.poloha).sub(c).applyQuaternion(qa).add(c);
      return { poloha: p.toArray().map(x => Math.round(x * 1e9) / 1e9), rotace: M.rotaceZQuat(qa.clone().multiply(M.quatUzlu(u))) };
    });
  };

  /** Magnet: přisadí těleso id plochou A na plochu B jiného tělesa. a, b = {bod: [x,y,z], normala: [x,y,z]} ve světě
      (bod A = střed přisazované plochy, bod B = místo kliknutí na cílové ploše). Těleso se otočí nejkratší cestou tak,
      aby normála A mířila proti normále B (plochy k sobě), a posune, aby bod A ležel na bodu B. Vrací nový dokument. */
  M.prisadPlochu = function (dok, id, a, b) {
    const u = M.najdiUzel(dok, id);
    if (!u || u.zamceno) return dok;
    const nA = new V(...a.normala).normalize(), cil = new V(...b.normala).normalize().negate();
    const q = new THREE.Quaternion().setFromUnitVectors(nA, cil);
    let d = dok;
    const uhel = 2 * Math.acos(M.omez(q.w, -1, 1)) / M.st;
    if (Math.abs(uhel) > 1e-6) {
      const s = Math.sqrt(Math.max(0, 1 - q.w * q.w));
      const osa = s > 1e-9 ? [q.x / s, q.y / s, q.z / s] : [0, 0, 1];
      d = M.otocUzly(d, [id], osa, uhel, a.bod);
    }
    const posun = [0, 1, 2].map(i => b.bod[i] - a.bod[i]);
    return M.posunUzly(d, [id], posun);
  };

  /** Zrcadlení podle světové osy (0 X, 1 Y, 2 Z) přes rovinu procházející bodem stred.
      S·R·Z(m) = (S·R·L_b)·Z(m ⊕ b): b je lokální osa nejbližší ose zrcadlení,
      takže nenatočené těleso rotaci nezmění. */
  M.zrcadliUzly = function (dok, ids, osa, stred) {
    return M.upravUzly(dok, zamcene(dok, ids).map(u => u.id), u => {
      const R = new THREE.Matrix4().makeRotationFromQuaternion(M.quatUzlu(u));
      const e = R.elements;                         // sloupce = lokální osy ve světě
      let b = 0;
      for (let k = 1; k < 3; k++) if (Math.abs(e[k * 4 + osa]) > Math.abs(e[b * 4 + osa])) b = k;
      const S = new THREE.Matrix4().makeScale(osa === 0 ? -1 : 1, osa === 1 ? -1 : 1, osa === 2 ? -1 : 1);
      const L = new THREE.Matrix4().makeScale(b === 0 ? -1 : 1, b === 1 ? -1 : 1, b === 2 ? -1 : 1);
      const Rn = S.clone().multiply(R).multiply(L);
      const zrcadlo = u.zrcadlo.slice(); zrcadlo[b] = !zrcadlo[b];
      const poloha = u.poloha.slice(); poloha[osa] = 2 * stred[osa] - poloha[osa];
      return { poloha, rotace: M.rotaceZQuat(new THREE.Quaternion().setFromRotationMatrix(Rn)), zrcadlo };
    });
  };

  /** Stejnoměrné zvětšení/zmenšení uzlů k× kolem bodu stred (poměry i vzájemné rozestupy zůstanou).
      Jde i u natočených těles (nestejnoměrné by je zkosilo). Zamčené se nemění. Parametry tvarů v mm (tloušťka
      stěny, poloměr zaoblení) zůstávají – stejně jako při změně rozměru jednoho tělesa úchytem nebo číslem. */
  M.zmenMeritkoUzlu = function (dok, ids, k, stred) {
    if (!(k > 0) || !isFinite(k)) return dok;
    const volne = zamcene(dok, ids);
    // meze rozměru (0,01 až 10000 mm) platí pro celý výběr najednou – jinak by se ořízla jen část a poměry se rozbily
    for (const u of volne) k = Math.min(Math.max(k, 0.01 / Math.min(...u.rozmer)), 10000 / Math.max(...u.rozmer));
    if (!(k > 0) || Math.abs(k - 1) < 1e-12) return dok;
    const z9 = x => Math.round(x * 1e9) / 1e9;
    return M.upravUzly(dok, volne.map(u => u.id), u => {
      const z = { rozmer: u.rozmer.map(r => z9(Math.max(0.01, r * k))), poloha: u.poloha.map((p, i) => z9(stred[i] + (p - stred[i]) * k)) };
      return u.druh === 'skica' ? M.zapecMeritkoSkici(M.normalizujUzel(Object.assign({}, u, z))) : z;
    });
  };

  /** Zrcadlená kopie: originály zůstanou, kopie se zrcadlí přes rovinu kolmou k ose `osa` v souřadnici `kde`
      (stěna obálky výběru = kopie sedí hned vedle, souměrně). Zamčené se nekopírují. Vrací {dok, kopie}. */
  M.zrcadliKopii = function (dok, ids, osa, kde) {
    const volne = zamcene(dok, ids).map(u => u.id);
    if (!volne.length) return { dok, kopie: [] };
    const r = M.duplikujUzly(dok, volne), st = [0, 0, 0];
    st[osa] = kde;
    return { dok: M.zrcadliUzly(r.dok, r.kopie, osa, st), kopie: r.kopie };
  };

  /** Zarovnání uzlů na společnou obálku: kde = 'min' | 'stred' | 'max'. */
  /** Šum z float32 vrcholů (relativně ~1e-7): hodnota těsně u násobku desetitisíciny mm se na něj dorovná,
      jiné hodnoty zůstanou (na 1e-9). */
  function bezSumu(x) {
    const r = Math.round(x * 1e4) / 1e4;
    return Math.abs(x - r) < 1e-6 * Math.max(1, Math.abs(x)) ? (r === 0 ? 0 : r) : Math.round(x * 1e9) / 1e9;
  }

  M.zarovnejUzly = function (dok, ids, osa, kde, klic = null) {
    const vsechny = dok.uzly.filter(u => ids.includes(u.id));
    if (vsechny.length < 2) return dok;
    // vztažné těleso (klic): ostatní se zarovnají k němu a ono se nehne; jinak k obálce všech
    const vztazne = klic && vsechny.find(u => u.id === klic);
    const ob = vztazne ? M.obalkaUzlu(vztazne) : M.obalkaVice(vsechny);
    if (vztazne) ob.stred = [0, 1, 2].map(i => (ob.min[i] + ob.max[i]) / 2);
    const cil = kde === 'min' ? ob.min[osa] : kde === 'max' ? ob.max[osa] : ob.stred[osa];
    return M.upravUzly(dok, zamcene(dok, ids).filter(u => u.id !== klic).map(u => u.id), u => {
      const o = M.obalkaUzlu(u);
      const ted = kde === 'min' ? o.min[osa] : kde === 'max' ? o.max[osa] : (o.min[osa] + o.max[osa]) / 2;
      // posun z obálek (vrcholy ve float32): šum dorovnat, ať v dokumentu nezůstane 81,10000038
      const poloha = u.poloha.slice(); poloha[osa] = bezSumu(poloha[osa] + cil - ted);
      return { poloha };
    });
  };

  /** Rozmístí tělesa podél osy: mezera = null → stejné mezery mezi krajními (ty se nehnou, aspoň 3 tělesa),
      jinak za sebou s danou mezerou od prvního (podle polohy v ose). Zamčená tělesa se nehýbou ani nepočítají. */
  M.rozmistiUzly = function (dok, ids, osa, mezera = null) {
    const p = zamcene(dok, ids).map(u => ({ u, o: M.obalkaUzlu(u) })).sort((a, b) => (a.o.min[osa] + a.o.max[osa]) - (b.o.min[osa] + b.o.max[osa]));
    if (p.length < (mezera == null ? 3 : 2)) return dok;
    const del = q => q.o.max[osa] - q.o.min[osa];
    const m = mezera != null ? mezera
      : (p[p.length - 1].o.max[osa] - p[0].o.min[osa] - p.reduce((s, q) => s + del(q), 0)) / (p.length - 1);
    const cile = new Map();
    let x = p[0].o.min[osa];
    for (const q of p) { cile.set(q.u.id, x - q.o.min[osa]); x += del(q) + m; }
    return M.upravUzly(dok, p.map(q => q.u.id), u => {
      const poloha = u.poloha.slice(); poloha[osa] = bezSumu(poloha[osa] + cile.get(u.id));
      return { poloha };
    });
  };

  /** Výběr jako celek na střed desky (XY = 0) a spodkem na desku; vzájemná poloha těles zůstane. */
  M.naStredDesky = function (dok, ids) {
    const uzly = zamcene(dok, ids);
    if (!uzly.length) return dok;
    const ob = M.obalkaVice(uzly);
    const d = [-(ob.min[0] + ob.max[0]) / 2, -(ob.min[1] + ob.max[1]) / 2, -ob.min[2]];
    return M.upravUzly(dok, uzly.map(u => u.id), u => ({ poloha: u.poloha.map((x, i) => bezSumu(x + d[i])) }));
  };

  /* Vrcholy spočítaných skupin (klíč geometrie → pozice v souřadnicích skupiny). Spodek skupiny
     se pak bere ze skutečného výsledku: díra nebo průnik může spodní část odříznout a obálka plných
     částí by ležela níž než výsledek (položení na desku by nedosedlo). */
  const vysledkySkupin = new Map();
  M.zapisVysledekSkupiny = function (klic, pozice) {
    vysledkySkupin.delete(klic);
    vysledkySkupin.set(klic, pozice);
    while (vysledkySkupin.size > 40) vysledkySkupin.delete(vysledkySkupin.keys().next().value);
  };
  const vysledekSkupiny = u => u.druh === 'skupina' ? vysledkySkupin.get(M.klicGeometrie(u)) || null : null;

  /** Nejmenší vzdálenost geometrie uzlu od roviny (podél normály). */
  const minCache = new WeakMap();           // uzel → Map(rovina → hodnota); uzly jsou neměnné
  function minNadRovinou(u, r) {
    const klic = r.osy[2].join(',') + '|' + r.puvod.join(',') + (vysledekSkupiny(u) ? '|v' : '');
    let m = minCache.get(u);
    if (!m) { m = new Map(); minCache.set(u, m); }
    if (m.has(klic)) return m.get(klic);
    const v = minNadRovinouVypocet(u, r);
    if (m.size > 8) m.clear();
    m.set(klic, v);
    return v;
  }
  function minNadRovinouVypocet(u, r) {
    const e = M.maticeUzlu(u).elements, p = vysledekSkupiny(u) || M.vrcholyUzlu(u), n = r.osy[2], p0 = r.puvod;
    let min = Infinity;
    for (let i = 0; i < p.length; i += 3) {
      let d = 0;
      for (let k = 0; k < 3; k++) d += (e[k] * p[i] + e[4 + k] * p[i + 1] + e[8 + k] * p[i + 2] + e[12 + k] - p0[k]) * n[k];
      if (d < min) min = d;
    }
    return min;
  }
  M.minNadRovinou = minNadRovinou;

  /** Položí každý uzel na rovinu (spodek obálky podél normály = 0). */
  M.polozNaRovinu = function (dok, ids, r = M.ROVINA_DESKY) {
    const n = r.osy[2];
    return M.upravUzly(dok, zamcene(dok, ids).map(u => u.id), u => {
      const d = minNadRovinou(u, r);
      return { poloha: u.poloha.map((v, i) => bezSumu(v - n[i] * d)) };
    });
  };

  /** Natočí uzel tak, aby stěna se světovou normálou `normala` ležela na rovině, a položí ho. */
  M.polozPlochou = function (dok, id, normala, r = M.ROVINA_DESKY) {
    const u = M.najdiUzel(dok, id);
    if (!u || u.zamceno) return dok;
    const q = new THREE.Quaternion().setFromUnitVectors(new V(...normala).normalize(), new V(...r.osy[2]).negate());
    const d2 = M.upravUzly(dok, [id], { rotace: M.rotaceZQuat(q.multiply(M.quatUzlu(u))) });
    return M.polozNaRovinu(d2, [id], r);
  };

  /** Změna velikosti tahem za úchyt v lokálním (tuhém) rámci uzlu.
      uchyt: { sx, sy, sz } ∈ {−1, 0, 1} – strana, za kterou se táhne
      (protější strana stojí); cil: lokální bod pod kurzorem [x, y, z].
      volby: krok (přichycení rozměru), uniform (zachovat poměry), min.
      Vrací { rozmer, poloha }. */
  M.zmenaVelikosti = function (u, uchyt, cil, volby = {}) {
    const krok = volby.krok || 0, min = volby.min || 0.1;
    const s = [uchyt.sx || 0, uchyt.sy || 0, uchyt.sz || 0];
    const h = u.rozmer.map(v => v / 2);
    const rozmer = u.rozmer.slice(), stred = [0, 0, 0];
    const prichyt = w => Math.max(min, krok > 0 ? Math.round(w / krok) * krok : w);
    for (let i = 0; i < 3; i++) {
      if (!s[i]) continue;
      const o = -s[i] * h[i];                       // protější strana
      rozmer[i] = prichyt((cil[i] - o) * s[i]);
    }
    if (volby.uniform) {
      // nejvíc změněná tažená osa určí poměr pro všechny tři
      let k = 1, nej = -1;
      for (let i = 0; i < 3; i++) if (s[i]) {
        const r = rozmer[i] / u.rozmer[i];
        if (Math.abs(r - 1) > nej) { nej = Math.abs(r - 1); k = r; }
      }
      for (let i = 0; i < 3; i++) rozmer[i] = Math.max(min, u.rozmer[i] * k);
    }
    for (let i = 0; i < 3; i++) {
      // tažená osa: protější strana stojí; netažená: střed, jen Z drží spodek
      if (s[i]) stred[i] = -s[i] * h[i] + s[i] * rozmer[i] / 2;
      else if (i === 2) stred[i] = -h[i] + rozmer[i] / 2;
    }
    const p = new V(...stred).applyMatrix4(M.tuhaMaticeUzlu(u));
    return { rozmer: rozmer.map(v => Math.round(v * 1e9) / 1e9), poloha: p.toArray().map(v => Math.round(v * 1e9) / 1e9) };
  };

  /** Název kopie: automatický „Kvádr 3“ dostane další volné číslo, vlastní název zůstane. */
  M.nazevKopie = function (dok, u) {
    const t = M.popisDruhu(u.druh);
    if (new RegExp('^' + t.nazev.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\d+$').test(u.nazev)) return M.dalsiNazev(dok, u.druh);
    // vlastní název: kopie „Krabička (2)“, ať se v seznamu dají rozlišit
    const jmena = new Set(dok.uzly.map(x => x.nazev)), zaklad = u.nazev.replace(/ \(\d+\)$/, '');
    if (!jmena.has(u.nazev)) return u.nazev;
    for (let i = 2; ; i++) if (!jmena.has(`${zaklad} (${i})`)) return `${zaklad} (${i})`;
  };

  /** Kopie uzlů na stejném místě (přidají se na konec seznamu). Vrací {dok, kopie}. */
  M.duplikujUzly = function (dok, ids) {
    const set = new Set(ids), kopie = [], uzly = dok.uzly.slice();
    const zdroje = dok.uzly.filter(u => set.has(u.id)), nove = M.kopieSVazbami(zdroje);
    for (const [i, u] of zdroje.entries()) {
      const k = Object.assign(nove[i], { zamceno: false, nazev: M.nazevKopie({ uzly }, u) });
      kopie.push(k);
      uzly.push(k);
    }
    return { dok: Object.assign({}, dok, { uzly }), kopie: kopie.map(k => k.id) };
  };

  /** Opakování duplikace (Ctrl+D jako v Tinkercadu): kopie se posunula/otočila
      vůči zdroji, další kopie dostane stejnou tuhou transformaci vůči ní.
      zdroje[i] ↔ kopie[i]. Vrací {dok, kopie}. */
  M.opakujDuplikaci = function (dok, zdroje, kopie) {
    const z = M.najdiUzel(dok, zdroje[0]), k = M.najdiUzel(dok, kopie[0]);
    if (!z || !k) return M.duplikujUzly(dok, kopie);
    const X = M.tuhaMaticeUzlu(k).multiply(M.tuhaMaticeUzlu(z).invert());
    const r = M.duplikujUzly(dok, kopie);
    const p = new V(), q = new THREE.Quaternion(), s = new V();
    const d = M.upravUzly(r.dok, r.kopie, u => {
      X.clone().multiply(M.tuhaMaticeUzlu(u)).decompose(p, q, s);
      return { poloha: p.toArray().map(v => Math.round(v * 1e6) / 1e6), rotace: M.rotaceZQuat(q) };
    });
    return { dok: d, kopie: r.kopie };
  };

  // ------------------------------------------------------------ skupiny
  const zaokr = (x, d = 1e9) => { const r = Math.round(x * d) / d; return r === 0 ? 0 : r; };

  /** Seskupí uzly (aspoň 2, nezamčené) do nové skupiny na místě prvního z nich.
      Střed a přirozená velikost skupiny = obálka plných dětí; děti dostanou
      polohu vůči středu. Skupina samých děr je díra. Vrací {dok, id}. */
  M.seskupUzly = function (dok, ids, volby = {}) {
    const set = new Set(ids);
    const vybrane = dok.uzly.filter(u => set.has(u.id) && !u.zamceno);
    if (vybrane.length < 2) return { dok, id: null };
    const plne = vybrane.filter(u => u.role !== 'dira');
    const ob = M.obalkaVice(plne.length ? plne : vybrane);
    const c = ob.stred.map(x => zaokr(x));
    const zaklad = [0, 1, 2].map(i => Math.max(0.01, zaokr(ob.max[i] - ob.min[i])));
    const g = M.normalizujUzel({
      druh: 'skupina', nazev: volby.nazev || M.dalsiNazev(dok, 'skupina'),
      deti: vybrane.map(u => Object.assign({}, bezVzorcuRamu(u, false), { poloha: u.poloha.map((x, i) => zaokr(x - c[i])) })),
      zaklad, rozmer: zaklad, poloha: c, rotace: [0, 0, 0],
      role: plne.length ? 'teleso' : 'dira',
      barva: (plne[0] || vybrane[0]).barva, barevne: !!volby.barevne, operace: volby.operace || 'sjednoceni',
    });
    const prvni = dok.uzly.findIndex(u => set.has(u.id) && !u.zamceno);
    const uzly = [];
    dok.uzly.forEach((u, i) => {
      if (i === prvni) uzly.push(g);
      if (!(set.has(u.id) && !u.zamceno)) uzly.push(u);
    });
    return { dok: Object.assign({}, dok, { uzly }), id: g.id };
  };

  /** Uzel přenesený do jiné soustavy (do skupiny, ze skupiny, při otevření a zavření skupiny): vzorce polohy
      a natočení by počítaly v jiných souřadnicích – vzorec se zruší, hodnota zůstane; iRozmery = i vzorce rozměrů
      (díl změnil velikost měřítkem skupiny). */
  function bezVzorcuRamu(u, iRozmery) {
    if (!u.vzorce) return u;
    const vz = {};
    let zbylo = 0, pryc = 0;
    for (const [k, x] of Object.entries(u.vzorce)) {
      if (/^(poloha\.|spodek$|rotace\.)/.test(k) || (iRozmery && /^(rozmer\.|odv\.)/.test(k))) pryc++;
      else { vz[k] = x; zbylo++; }
    }
    if (!pryc) return u;
    const n = Object.assign({}, u);
    if (zbylo) n.vzorce = vz; else delete n.vzorce;
    return n;
  }
  /** Kolik vzorců polohy a natočení uzly mají (pro hlášku, že po zavření skupiny přestaly platit). */
  M.pocetVzorcuPolohy = uzly => uzly.reduce((n, u) => n + (u.vzorce ? Object.keys(u.vzorce).filter(k => /^(poloha\.|spodek$|rotace\.)/.test(k)).length : 0), 0);

  /** Uzel s maticí W (svět ← přirozené souřadnice) převedený na polohu,
      rotaci, zrcadlo a rozměr. Přesné, když W nemá zkosení (měřítko skupiny
      podél os dítěte); jinak nejbližší pravoúhlé přiblížení. */
  function uzelZMatice(d, W) {
    const p = new V(), q = new THREE.Quaternion(), s = new V();
    W.decompose(p, q, s);
    const k = [Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)];
    const zaklad = M.maZaklad(d) ? d.zaklad : d.rozmer;
    return M.normalizujUzel(Object.assign({}, bezVzorcuRamu(d, k.some(x => Math.abs(x - 1) > 1e-9)), {
      poloha: p.toArray().map(x => zaokr(x, 1e6)),
      rotace: M.rotaceZQuat(q),
      zrcadlo: [s.x < 0, s.y < 0, s.z < 0],
      rozmer: zaklad.map((r, i) => zaokr(r * k[i], 1e6)),
    }));
  }

  /** Matice, která jednotkovou krychli převede na kvádr uzlu (poloha · rotace · zrcadlo · rozměr). Na rozdíl
      od M.maticeUzlu nese i velikost tvarů bez základu (kvádr, válec…), takže se podle ní dá porovnávat. */
  function plnaMatice(u) {
    const z = u.zrcadlo || [], r = u.rozmer;
    return new THREE.Matrix4().compose(new V(...u.poloha), M.quatUzlu(u), new V(r[0] * (z[0] ? -1 : 1), r[1] * (z[1] ? -1 : 1), r[2] * (z[2] ? -1 : 1)));
  }
  /** Uzel d s polohou, natočením, zrcadlem a rozměrem podle plné matice P (zkosení se zahodí – těleso ho neumí). */
  function uzelZPlne(d, P) {
    const p = new V(), q = new THREE.Quaternion(), s = new V();
    P.decompose(p, q, s);
    const rozmer = [Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)].map(x => Math.max(0.01, zaokr(x, 1e6)));
    return M.normalizujUzel(Object.assign({}, bezVzorcuRamu(d, rozmer.some((x, i) => Math.abs(x - d.rozmer[i]) > 1e-6)), {
      poloha: p.toArray().map(x => zaokr(x, 1e6)),
      rotace: M.rotaceZQuat(q),
      zrcadlo: [s.x < 0, s.y < 0, s.z < 0],
      rozmer,
    }));
  }

  /** Rozdělí vybrané skupiny: děti se vrátí do světa na místě skupiny.
      Vrací {dok, ids} (ids = uvolněné děti). */
  M.rozdelSkupiny = function (dok, ids) {
    const set = new Set(ids), nove = [];
    const uzly = [];
    for (const u of dok.uzly) {
      if (!(set.has(u.id) && u.druh === 'skupina' && !u.zamceno)) { uzly.push(u); continue; }
      const G = M.maticeUzlu(u);
      for (const d of u.deti) {
        const W = G.clone().multiply(M.maticeUzlu(d));
        let n = uzelZMatice(d, W);
        if (u.deti.length === 1 && M.prevezmiVzorceMista) n = M.prevezmiVzorceMista(n, u);       // obal úpravy pryč: vzorce polohy zpět dílu
        // skupina přepnutá na díru: po rozdělení jsou dírou i její části (jinak by z díry byla tělesa)
        if (u.role === 'dira' && n.role !== 'dira') n = M.normalizujUzel(Object.assign({}, n, { role: 'dira' }));
        nove.push(n.id);
        uzly.push(n);
      }
      // vypnuté díly (postup stavby) se neztratí: zůstanou vedle jako skryté
      for (const x of (u.vypnuto && u.vypnuto.deti) || []) uzly.push(M.normalizujUzel(Object.assign({}, uzelZMatice(x.uzel, G.clone().multiply(M.maticeUzlu(x.uzel))), { skryto: true })));
    }
    return { dok: nove.length ? Object.assign({}, dok, { uzly }) : dok, ids: nove };
  };

  // ------------------------------------------------------------ úprava uvnitř skupiny
  /* Skupina „otevřená“ k úpravě: její díly jsou dočasně uzly nejvyšší úrovně (ve světě), takže na ně fungují
     úchyty, inspektor, zarovnání i všechny příkazy. Stav nese dokument sám (dok.uvnitr), proto jím Zpět/Znovu
     prochází bez zvláštní péče:
       dok.uvnitr = { skupina (původní uzel), puvodni: {id dítěte → {nat, svet}}, venku: [id těles mimo], rodic }
     Co není ve `venku`, patří do skupiny (i tělesa přidaná během úpravy). Při zavření se díly převedou zpět do
     souřadnic skupiny; nedotčený díl se vrátí přesně původní (i u roztažené skupiny s natočeným dílem, kde je
     převod ven a zpět jen přibližný). Do souboru a úložiště jde vždy zavřený dokument (M.dokZavreny). */
  const idVenku = new WeakMap();
  /** Set id těles mimo otevřenou skupinu (prázdný, když žádná otevřená není). */
  M.venkuSkupiny = function (dok) {
    const uv = dok && dok.uvnitr;
    if (!uv) return PRAZDNY;
    let s = idVenku.get(uv);
    if (!s) { s = new Set(uv.venku); idVenku.set(uv, s); }
    return s;
  };
  const PRAZDNY = new Set();
  /** Dokument, ve kterém tělesa ids nepatří do žádné otevřené skupiny (samostatný díl vytvořený během úpravy: držák, zkušební výřez). */
  M.mimoSkupinu = function (dok, ids) {
    const ven = uv => uv && Object.assign({}, uv, { venku: uv.venku.concat(ids), rodic: ven(uv.rodic) || null });
    return dok.uvnitr ? Object.assign({}, dok, { uvnitr: ven(dok.uvnitr) }) : dok;
  };
  /** Je těleso mimo právě upravovanou skupinu (zešedlé, nejde vybrat)? */
  M.jeVenku = (dok, id) => M.venkuSkupiny(dok).has(id);
  /** Uzly, se kterými jde pracovat: uvnitř otevřené skupiny jen její díly, jinak všechny. */
  M.uzlyUvnitr = dok => dok.uvnitr ? dok.uzly.filter(u => !M.venkuSkupiny(dok).has(u.id)) : dok.uzly;
  /** Cesta otevřených skupin od vnější k vnitřní: [{id, nazev}]. */
  M.cestaSkupin = function (dok) {
    const c = [];
    for (let uv = dok && dok.uvnitr; uv; uv = uv.rodic) c.unshift({ id: uv.skupina.id, nazev: uv.skupina.nazev });
    return c;
  };
  /** Proč skupinu nejde otevřít (text), nebo '' když to jde. */
  M.procNejdeOtevrit = function (dok, id) {
    const g = M.najdiUzel(dok, id);
    if (!g || g.druh !== 'skupina') return 'To není skupina.';
    if (g.zamceno) return 'Skupina je zamčená – nejdřív ji odemkni.';
    if (g.skryto) return 'Skupina je skrytá.';
    if (M.jeVenku(dok, id)) return 'Těleso je mimo právě upravovanou skupinu.';
    if (g.promenne && g.promenne.length) return 'Parametrický díl se upravuje svými proměnnými v inspektoru. Jednotlivé části zpřístupní Zrušit seskupení.';
    return '';
  };
  /** Otevře skupinu k úpravě: díly ve světě místo skupiny. Vrací nový dokument, nebo null. */
  M.dokOtevriSkupinu = function (dok, id) {
    if (M.procNejdeOtevrit(dok, id)) return null;
    const g = M.najdiUzel(dok, id), G = M.maticeUzlu(g), puvodni = {}, uzly = [];
    for (const u of dok.uzly) {
      if (u !== g) { uzly.push(u); continue; }
      for (const d of g.deti) {
        // role dílů zůstává (i u skupiny-díry: uvnitř je vidět, co je těleso a co díra)
        const n = uzelZMatice(d, G.clone().multiply(M.maticeUzlu(d)));
        puvodni[d.id] = { nat: d, svet: n };
        uzly.push(n);
      }
    }
    const venku = dok.uzly.filter(u => u !== g).map(u => u.id);
    return Object.assign({}, dok, { uzly, uvnitr: { skupina: g, puvodni, venku, rodic: dok.uvnitr || null } });
  };
  /** Zavře naposledy otevřenou skupinu: díly zpět do skupiny se stejným id, názvem, operací, měřítkem i úpravou.
      Skupina bez dílů zanikne. Vrací nový dokument (bez otevřené skupiny = tentýž). */
  M.dokZavriSkupinu = function (dok) {
    const uv = dok.uvnitr;
    if (!uv) return dok;
    const venku = M.venkuSkupiny(dok), g = uv.skupina;
    const zbytek = Object.assign({}, dok);
    if (uv.rodic) zbytek.uvnitr = uv.rodic; else delete zbytek.uvnitr;
    const dily = dok.uzly.filter(u => !venku.has(u.id));
    if (!dily.length) { zbytek.uzly = dok.uzly.slice(); return zbytek; }
    const vloz = nova => {
      const uzly = [];
      let vlozeno = false;
      for (const u of dok.uzly) {
        if (venku.has(u.id)) { uzly.push(u); continue; }
        if (!vlozeno) { uzly.push(nova); vlozeno = true; }
      }
      zbytek.uzly = uzly;
      return zbytek;
    };
    // nic se nezměnilo (jen nahlédnutí dovnitř): přesně tatáž skupina – žádné zaokrouhlení, žádný nový výpočet
    if (dily.length === g.deti.length && dily.every((u, i) => { const p = uv.puvodni[u.id]; return p && p.svet === u && p.nat === g.deti[i]; })) return vloz(g);
    const G = M.maticeUzlu(g);
    // díl ve skupině není skrytý ani zamčený (skupina se chová jako jedno těleso)
    const odkryj = n => n.skryto || n.zamceno ? M.normalizujUzel(Object.assign({}, n, { skryto: false, zamceno: false })) : n;
    const nedotceny = u => { const p = uv.puvodni[u.id]; return p && p.svet === u ? p : null; };
    /* Kam má díl ve světě patřit (matice jednotkové krychle → kvádr dílu). Díl, který ve skupině byl, se vrací
       přes rozdíl proti stavu při otevření: jen posunutý díl roztažené skupiny si tak nechá i zkosení, které
       samostatné těleso neumí. */
    const cile = dily.map(u => {
      const p = uv.puvodni[u.id];
      if (!p) return plnaMatice(u);
      const Gn = G.clone().multiply(plnaMatice(p.nat));
      return p.svet === u ? Gn : plnaMatice(u).multiply(plnaMatice(p.svet).invert()).multiply(Gn);
    });
    const odchylka = (Gs, n, W) => { const e = Gs.clone().multiply(plnaMatice(n)).elements, f = W.elements; let m = 0; for (let i = 0; i < 15; i++) m = Math.max(m, Math.abs(e[i] - f[i])); return m; };
    const preved = (zakl, Gs, presne) => {
      const inv = Gs.clone().invert();
      let chyba = 0;
      const deti = dily.map((u, i) => {
        const p = presne && nedotceny(u);
        if (p) return p.nat;
        const n = odkryj(uzelZPlne(u, inv.clone().multiply(cile[i])));
        chyba = Math.max(chyba, odchylka(Gs, n, cile[i]));
        return n;
      });
      return { zakl, deti, chyba };
    };
    let v = preved(g, G, true);
    // roztažená skupina (měřítko nestejné v osách) neumí díl natočený vůči svým osám bez zkosení: když převod
    // nesedí, měřítko se zapeče do dílů (skupina dostane měřítko 1) – tělesa zůstanou ve světě, jak je uživatel postavil
    const km = M.meritkoUzlu(g);
    if (v.chyba > 1e-3 && Math.max(...km) - Math.min(...km) > 1e-9 * Math.max(...km)) {
      const g1 = zapecOcct(Object.assign({}, g, { rozmer: g.zaklad.slice() }), km), G1 = M.maticeUzlu(g1), inv1 = G1.clone().invert(), invG = G.clone().invert();
      let chyba = 0;
      const deti = dily.map((u, i) => {
        const n = odkryj(uzelZPlne(u, inv1.clone().multiply(cile[i]))), e = odchylka(G1, n, cile[i]);
        if (e > 1e-3 && uv.puvodni[u.id]) {
          // díl, který zkosený už byl (natočený v roztažené skupině) a teď se neotočil: zkosení mu zůstane
          // v pomocné podskupině s původním měřítkem – zapečení se ho tím nedotkne
          const p = nedotceny(u), m = p ? p.nat : odkryj(uzelZPlne(u, invG.clone().multiply(cile[i])));
          const obal = obalMeritkem(m, km), e2 = odchylka(G1.clone().multiply(M.maticeUzlu(obal)), obal.deti[0], cile[i]);
          if (e2 < e * 0.5) { chyba = Math.max(chyba, e2); return obal; }
        }
        chyba = Math.max(chyba, e);
        return n;
      });
      if (chyba < v.chyba * 0.5) v = { zakl: g1, deti, chyba };
    }
    const deti = v.deti;
    let gz = v.zakl;
    const kmStare = gz === g ? [1, 1, 1] : km;
    // role skupiny se mění, jen když se změnilo složení: zbyly jen díry (plné díly smazané) = díra, jako při
    // seskupení; přibyl první plný díl = těleso. Jinak platí, co uživatel skupině nastavil.
    const melaPlne = g.deti.some(d => d.role !== 'dira'), maPlne = deti.some(d => d.role !== 'dira');
    const role = melaPlne === maPlne ? g.role : maPlne ? 'teleso' : 'dira';
    if (role !== gz.role) gz = Object.assign({}, gz, { role });
    // pole (řada, kruh…): „Upravit pole“ bere první díly jako originály – po přidání, smazání nebo přeřazení dílů neplatí
    if (gz.pole && !(deti.length === g.deti.length && deti.every((d, i) => d.id === g.deti[i].id))) { gz = Object.assign({}, gz); delete gz.pole; }
    return vloz(M.prestavSkupinu(gz, deti, kmStare));
  };
  /** Podskupina s jedním dílem a měřítkem km kolem počátku nadřazené soustavy (díl se v ní zkosí stejně jako
      v roztažené skupině, ze které pochází). */
  function obalMeritkem(n, km) {
    const ob = M.obalkaVice([n]), c = ob.stred.map(x => zaokr(x, 1e6));
    const zaklad = [0, 1, 2].map(i => Math.max(0.01, zaokr(ob.max[i] - ob.min[i], 1e6)));
    return M.normalizujUzel({
      druh: 'skupina', nazev: n.nazev, deti: [Object.assign({}, n, { poloha: n.poloha.map((x, i) => zaokr(x - c[i], 1e6)) })],
      zaklad, rozmer: zaklad.map((z, i) => z * km[i]), poloha: c.map((x, i) => zaokr(x * km[i], 1e6)), rotace: [0, 0, 0],
      role: n.role, barva: n.barva, operace: 'sjednoceni',
    });
  }
  /** Skupina se zapečeným měřítkem km: body přesné úpravy (hrany, plochy) jsou v souřadnicích skupiny před
      měřítkem – přenést je do nových (délka rovné hrany z konců, normála plochy inverzní transpozicí). */
  function zapecOcct(g, km) {
    if (!g.occt && !g.sitUprava && !g.vypnuto) return g;
    const krat = b => b.map((x, i) => zaokr(x * km[i], 1e6));
    const prumer = Math.cbrt(Math.abs(km[0] * km[1] * km[2]));
    return Object.assign({}, g, M.mapujUpravy(g, krat, v => { const nn = v.map((x, i) => x / km[i]), l = Math.hypot(...nn) || 1; return nn.map(x => x / l); }, (n, h) => {
      n.delka = n.konce && n.konce.length === 2 ? zaokr(Math.hypot(...n.konce[0].map((x, i) => x - n.konce[1][i])), 1e6) : zaokr((h.delka || 0) * prumer, 1e6);
      return n;
    }));
  }
  /** Dokument se všemi otevřenými skupinami zavřenými (pro uložení, export, výkres). */
  M.dokZavreny = function (dok) {
    let d = dok;
    for (let i = 0; d && d.uvnitr && i < 64; i++) d = M.dokZavriSkupinu(d);
    // poznámky přichycené k dílům jdou se skupinou (při ukládání mimo M.zmenDokument by zůstaly viset na dílu)
    return d !== dok && M.srovnejPoznamky ? M.srovnejPoznamky(dok, d) : d;
  };
  /** Cesta skupin k uzlu id ve stromu dokumentu: [id skupin od vnější…], nebo null (uzel není / je nahoře = []). */
  M.cestaKUzlu = function (dok, id) {
    const hledej = (uzly, cesta) => {
      for (const u of uzly) {
        if (u.id === id) return cesta;
        if (u.deti) { const c = hledej(u.deti, cesta.concat(u.id)); if (c) return c; }
      }
      return null;
    };
    return hledej(dok.uzly, []);
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
