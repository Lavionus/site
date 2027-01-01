/* Modelář 3D – datový model scény (bez DOM, jde v node).
   Dokument: { verze: 1, uzly: [uzel, …] } – pořadí uzlů = pořadí v seznamu.
   Uzel: { id, druh, nazev, rozmer: [sx, sy, sz], param: {…},
           poloha: [x, y, z] (střed obalového kvádru ve světě, mm),
           rotace: [rx, ry, rz] (stupně, Euler XYZ jako v three.js),
           zrcadlo: [bool, bool, bool] (zrcadlení podle lokálních os),
           role: 'teleso' | 'dira', barva: '#rrggbb', skryto, zamceno }.
   Světová matice = posun(poloha) · rotace · zrcadlo.
   Skupina: druh 'skupina', deti: [uzly v lokálních souřadnicích skupiny],
   zaklad: [x, y, z] (přirozená velikost = obálka plných dětí, střed v 0),
   operace: 'sjednoceni' | 'prunik' | 'obal' (konvexní obal plných částí), barevne: bool (zachovat barvy částí).
   Její matice má navíc měřítko rozmer/zaklad, takže zvětšení skupiny
   nevyžaduje nový boolean – ten závisí jen na dětech a operaci.
   Importovaný model: druh 'sit', zdroj: id geometrie v registru M.zdroje
   (síť vycentrovaná v 0), zaklad = její velikost; měřítko jako u skupiny.
   Geometrie zdrojů není v dokumentu, takže historie i ukládání jsou levné
   a stejný model se uloží jen jednou.
   S dokumentem se zachází jako s neměnným: úpravy vrací nový dokument
   a nezměněné uzly sdílí (na tom stojí historie undo v etapě 3). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';

  const MIN_ROZMER = 0.01, MAX_ROZMER = 10000, MAX_POLOHA = 100000;

  let citac = 0;
  /** Platné id uzlu: jen písmena, číslice, _ a - (id ze souboru jde do HTML a selektorů). */
  M.idOk = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x);
  M.noveId = function () {
    citac = (citac + 1) % 1e6;
    return 'u' + Date.now().toString(36) + citac.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  };

  M.novyDokument = () => ({ verze: 1, uzly: [] });

  /** Přepínač (ano/ne) ze vstupu: boolean, 1/0, „true“/„false“; jinak výchozí (stejně u tvarů i dílů). */
  M.prepinac = (v, vychozi) => typeof v === 'boolean' ? v : v === 1 || v === 'true' ? true : v === 0 || v === 'false' ? false : vychozi;

  const cislo = (v, nahr) => (typeof v === 'number' && isFinite(v)) ? v : nahr;
  const barvaOk = b => typeof b === 'string' && /^#[0-9a-f]{6}$/i.test(b);

  M.SKUPINA = { nazev: 'Skupina', ikona: '🧩', barva: '#7a8b99', rozmer: [20, 20, 20], param: {}, parametry: [] };
  M.MODEL = { nazev: 'Model', ikona: '📦', barva: '#8e9aa8', rozmer: [20, 20, 20], param: {}, parametry: [] };
  M.SKICA = { nazev: 'Skica', ikona: '✏️', barva: '#3a8fd8', rozmer: [20, 20, 10], param: {}, get parametry() { return M.SKICA_PARAMETRY; } };
  /** Popis druhu (tvar z katalogu, skupina, importovaný model, skica). */
  M.popisDruhu = druh => druh === 'skupina' ? M.SKUPINA : druh === 'sit' ? M.MODEL : druh === 'skica' ? M.SKICA
    : (M.DILY && M.DILY[druh]) || M.TVARY[druh];
  const jeDil = druh => !!(M.DILY && M.DILY[druh]);
  /** Má uzel přirozenou geometrii z parametrů (skica, díl): stred + zaklad, rozmer škáluje. */
  M.maPrirozene = u => u.druh === 'skica' || jeDil(u.druh);
  /** Počítá se geometrie uzlu ve workeru (manifold)? */
  M.pocitaWorker = u => u.druh === 'skupina' || M.maPrirozene(u);
  /** Střed a velikost přirozené geometrie z parametrů. */
  M.rozmeryPrirozene = (druh, param) => druh === 'skica' ? M.rozmeryTelesaSkici(param) : M.rozmeryDilu(druh, param);
  M.normalizujParamPrirozene = (druh, param) => druh === 'skica' ? M.normalizujParamSkici(param) : M.normalizujParamDilu(druh, param);
  M.jeSkupina = u => !!u && u.druh === 'skupina';
  /** Má uzel přirozenou geometrii se základem (měřítko rozmer/zaklad)? */
  M.maZaklad = u => u.druh === 'skupina' || u.druh === 'sit' || M.maPrirozene(u);

  // ------------------------------------------------------------ zdroje importovaných sítí
  /** id → { poz: Float32Array, idx: Uint32Array, nazev, format } */
  M.zdroje = M.zdroje || new Map();

  /** Hash bajtů (dva nezávislé 53bitové cyrb53 = 106 bitů) – klíč zdroje. */
  M.hashBajtu = function (bajty) {
    const b = bajty instanceof Uint8Array ? bajty : new Uint8Array(bajty.buffer, bajty.byteOffset, bajty.byteLength);
    let a1 = 0xdeadbeef, a2 = 0x41c6ce57, c1 = 0x9e3779b9, c2 = 0x85ebca6b;
    for (let i = 0; i < b.length; i++) {
      const x = b[i];
      a1 = Math.imul(a1 ^ x, 2654435761); a2 = Math.imul(a2 ^ x, 1597334677);
      c1 = Math.imul(c1 ^ x, 2246822519); c2 = Math.imul(c2 ^ x, 3266489917);
    }
    const fin = (h1, h2) => {
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0');
    };
    return fin(a1, a2) + fin(c1, c2) + b.length.toString(36);
  };

  /** Klíč zdroje z jeho obsahu: síť, a jsou-li, i barvy trojúhelníků a text STEP
      (stejná síť s jinými barvami je jiný zdroj – záznam v registru se nikdy nemění). */
  M.klicZdroje = function (sit, extra = null) {
    const p = new Uint8Array(sit.poz.buffer, sit.poz.byteOffset, sit.poz.byteLength);
    const i = new Uint8Array(sit.idx.buffer, sit.idx.byteOffset, sit.idx.byteLength);
    const spoj = new Uint8Array(p.length + i.length);
    spoj.set(p); spoj.set(i, p.length);
    let k = 'z' + M.hashBajtu(spoj);
    if (extra && extra.barvyTroj && extra.paleta) {
      const bt = new Uint8Array(extra.barvyTroj.buffer, extra.barvyTroj.byteOffset, extra.barvyTroj.byteLength);
      const pal = new TextEncoder().encode(extra.paleta.join(','));
      const b = new Uint8Array(bt.length + pal.length); b.set(bt); b.set(pal, bt.length);
      k += 'b' + M.hashBajtu(b);
    }
    if (extra && typeof extra.step === 'string') k += 's' + M.hashBajtu(new TextEncoder().encode(extra.step + '|' + (extra.stredStep || []).join(',')));
    return k;
  };

  /** Přidá síť do registru zdrojů (deduplikace podle klíče), vrátí id.
      extra = {barvyTroj, paleta} (barvy ze souboru) a/nebo {step, stredStep} (přesná geometrie STEP). */
  M.pridejZdroj = function (sit, nazev = '', format = '', extra = null) {
    const barvy = extra && extra.barvyTroj && extra.paleta && extra.paleta.length > 1 && extra.barvyTroj.length === sit.idx.length / 3
      ? { barvyTroj: extra.barvyTroj, paleta: extra.paleta } : null;
    const step = extra && typeof extra.step === 'string' ? { step: extra.step, stredStep: extra.stredStep } : null;
    const id = M.klicZdroje(sit, Object.assign({}, barvy, step));
    if (!M.zdroje.has(id)) M.zdroje.set(id, Object.assign({ poz: sit.poz, idx: sit.idx, nazev, format }, barvy, step));
    return id;
  };

  /** Barvy trojúhelníků importovaného modelu {barvyTroj, paleta}, nebo null
      (model bez barev ze souboru, nebo je má uživatel vypnuté). */
  M.barvySite = function (u) {
    if (u.druh !== 'sit' || u.jednobarevne) return null;
    const z = M.zdroje.get(u.zdroj);
    return z && z.barvyTroj && z.paleta && z.paleta.length > 1 ? { barvyTroj: z.barvyTroj, paleta: z.paleta } : null;
  };

  const BARVY_NAZVY = [['červená', 0xd93025], ['oranžová', 0xf08c2a], ['žlutá', 0xf2c81e], ['zelená', 0x3cae5c], ['tmavě zelená', 0x1e6b34],
    ['tyrkysová', 0x1fa5a0], ['modrá', 0x2f7fd8], ['tmavě modrá', 0x23357a], ['fialová', 0x8e44ad], ['růžová', 0xe84393],
    ['hnědá', 0x7a5230], ['béžová', 0xd8c3a0], ['šedá', 0x8a939c], ['bílá', 0xf4f4f4], ['černá', 0x222222]];
  /** Český název nejbližší barvy (pro názvy objektů a souborů po barvách). */
  M.nazevBarvy = function (hex) {
    const c = parseInt(String(hex).replace('#', ''), 16);
    const r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255;
    let nej = 'barva', d0 = Infinity;
    for (const [n, x] of BARVY_NAZVY) {
      const dr = r - (x >> 16 & 255), dg = g - (x >> 8 & 255), db = b - (x & 255);
      const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (d < d0) { d0 = d; nej = n; }
    }
    return nej;
  };

  /** Síť zdroje (vyhodí chybu, když chybí – třeba poškozený soubor projektu). */
  M.sitZdroje = function (id) {
    const z = M.zdroje.get(id);
    if (!z) throw new Error('chybí geometrie importovaného modelu (' + id + ')');
    return z;
  };

  /** Všechna id zdrojů použitá v uzlech (rekurzivně). odvozene = i sítě skupin s přesnou
      úpravou (počítá je OCCT; do souboru se neukládají, při otevření se spočítají znovu). */
  M.zdrojeUzlu = function (uzly, set = new Set(), odvozene = false) {
    for (const u of uzly) {
      if (u.druh === 'sit') set.add(u.zdroj);
      if (u.druh === 'skupina') {
        if (odvozene && u.occt) set.add(M.klicOcct(u));
        M.zdrojeUzlu(u.deti, set, odvozene);
        if (u.vypnuto && u.vypnuto.deti) M.zdrojeUzlu(u.vypnuto.deti.map(x => x.uzel), set, false);
      }
    }
    return set;
  };
  /** Skupiny s přesnou úpravou (nejhlubší první), jejichž síť ještě není v registru. */
  M.chybejiciOcct = function (u, out = []) {
    if (u.druh === 'skupina') {
      for (const d of u.deti) M.chybejiciOcct(d, out);
      if (u.occt && !M.zdroje.has(M.klicOcct(u))) out.push(u);
    }
    return out;
  };

  /** Přirozená síť tvaru nebo importovaného modelu (ne skupiny). */
  M.sitUzlu = u => {
    if (M.maPrirozene(u)) throw new Error('skica a díly se počítají ve workeru');
    return u.druh === 'sit' ? M.sitZdroje(u.zdroj) : M.sitTvaru(u.druh, u.rozmer, u.param);
  };

  /** Opraví a doplní parametry tvaru podle popisu v katalogu. */
  M.normalizujParam = function (druh, param) {
    if (druh === 'skupina') return {};
    const t = M.TVARY[druh], p = {};
    for (const [k, v] of Object.entries(t.param)) p[k] = v;
    for (const d of t.parametry) {
      if (d.odvozeny) continue;                  // pole jen v inspektoru (zapisuje rozměr a parametry)
      if (d.volby) { const v = param && param[d.klic]; p[d.klic] = d.volby.some(x => x[0] === v) ? v : t.param[d.klic]; continue; }
      if (d.prepinac) { p[d.klic] = M.prepinac(param && param[d.klic], !!t.param[d.klic]); continue; }
      if (d.text) { const v = param && param[d.klic]; p[d.klic] = typeof v === 'string' && (!d.vzor || d.vzor.test(v.trim())) ? (d.vzor ? v.trim().toLowerCase() : v.slice(0, 200)) : t.param[d.klic]; continue; }
      let v = cislo(param && param[d.klic], t.param[d.klic]);
      if (d.cele) v = Math.round(v);
      p[d.klic] = M.omez(v, d.min, d.max);
    }
    return p;
  };

  /** Vrátí opravený uzel (nový objekt): meze rozměrů, typy, výchozí hodnoty.
      Používá se pro nové uzly i pro data ze souboru. */
  // už ověřené uzly (dokument je neměnný): dítě skupiny se při úpravě skupiny nepřestavuje znovu – historie
  // pak sdílí nezměněné podstromy a velká skupina se při každém posunu nekopíruje celá
  const normalizovane = new WeakSet();
  /** Název bez řídicích znaků (v 3MF by byl neplatné XML), oříznutý, nejvýš 80 znaků; jinak výchozí. */
  const cistyNazev = (n, vychozi) => {
    const c = typeof n === 'string' ? n.replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
    return c || vychozi;
  };
  M.normalizujUzel = function (u) {
    const v = normalizuj(u);
    normalizovane.add(v);
    return v;
  };
  function normalizuj(u) {
    if (!u || !M.popisDruhu(u.druh)) throw new Error('neznámý tvar: ' + (u && u.druh));
    const t = M.popisDruhu(u.druh);
    const trojice = (v, nahr, min, max) => [0, 1, 2].map(i => M.omez(cislo(Array.isArray(v) ? v[i] : undefined, nahr[i]), min, max));
    if (M.maPrirozene(u)) {
      const param = M.normalizujParamPrirozene(u.druh, u.param);
      // střed a velikost tělesa: z uzlu, nebo spočítat z parametrů (nový uzel)
      const r = Array.isArray(u.stred) && Array.isArray(u.zaklad) ? null : M.rozmeryPrirozene(u.druh, param);
      // i spočítané rozměry v mezích (z extrémních parametrů nesmí vzniknout Infinity/NaN)
      let zaklad = trojice(r ? r.zaklad : u.zaklad, [10, 10, 10], MIN_ROZMER, MAX_ROZMER);
      let stred = trojice(r ? r.stred : u.stred, [0, 0, 0], -MAX_POLOHA, MAX_POLOHA);
      let rozmer0 = u.rozmer, poloha0 = u.poloha;
      // díl s uloženou obálkou: ověřit proti parametrům (obálka dílu se mezi verzemi může změnit, nebo je
      // soubor podvržený) – jinak by se síť posunula a roztáhla; měřítko a poloha počátku dílu zůstanou
      if (!r && jeDil(u.druh)) {
        const o = M.rozmeryPrirozene(u.druh, param), tol = 1e-4 * Math.max(1, ...o.zaklad);
        if ([0, 1, 2].some(i => Math.abs(o.zaklad[i] - zaklad[i]) > tol || Math.abs(o.stred[i] - stred[i]) > tol)) {
          const k = [0, 1, 2].map(i => (Array.isArray(rozmer0) && cislo(rozmer0[i], 0) > 0 ? rozmer0[i] : zaklad[i]) / zaklad[i]);
          const zr = [0, 1, 2].map(i => Array.isArray(u.zrcadlo) && u.zrcadlo[i] ? -1 : 1);
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...trojice(u.rotace, [0, 0, 0], -36000, 36000).map(x => x * Math.PI / 180), 'XYZ'));
          const d = new THREE.Vector3(...o.stred.map((x, i) => (x - stred[i]) * k[i] * zr[i])).applyQuaternion(q);
          const p0 = trojice(poloha0, [0, 0, zaklad[2] / 2], -MAX_POLOHA, MAX_POLOHA);
          poloha0 = p0.map((x, i) => Math.round((x + d.getComponent(i)) * 1e6) / 1e6);
          zaklad = trojice(o.zaklad, [10, 10, 10], MIN_ROZMER, MAX_ROZMER); stred = trojice(o.stred, [0, 0, 0], -MAX_POLOHA, MAX_POLOHA);
          rozmer0 = zaklad.map((z, i) => z * k[i]);
        }
      }
      // háček S byl krátce tvarem (rozměr bez základu): jeho rozměr k dílu nepatří – díl v přirozené velikosti
      if (r && u.druh === 'hakS' && Array.isArray(u.rozmer)) rozmer0 = null;
      // podklad skici jen jako vložený obrázek (data URL) – cizí adresa by při otevření skici prozradila IP (sledovací pixel)
      const pod = u.podklad && typeof u.podklad.data === 'string' && u.podklad.data.length < 12e6
        && /^data:image\/[a-z0-9.+-]+;base64,/i.test(u.podklad.data) ? {
        data: u.podklad.data, x: cislo(u.podklad.x, 0), y: cislo(u.podklad.y, 0),
        sirka: M.omez(cislo(u.podklad.sirka, 100), 0.1, 1e5), pruhlednost: M.omez(cislo(u.podklad.pruhlednost, 0.5), 0, 1),
        pomer: M.omez(cislo(u.podklad.pomer, 1), 0.01, 100),          // výška / šířka obrázku
      } : null;
      return {
        id: M.idOk(u.id) ? u.id : M.noveId(),
        druh: u.druh,
        nazev: cistyNazev(u.nazev, t.nazev),
        rozmer: trojice(rozmer0, zaklad, MIN_ROZMER, MAX_ROZMER),
        param,
        poloha: trojice(poloha0, [0, 0, zaklad[2] / 2], -MAX_POLOHA, MAX_POLOHA),
        rotace: trojice(u.rotace, [0, 0, 0], -36000, 36000),
        zrcadlo: [0, 1, 2].map(i => !!(Array.isArray(u.zrcadlo) && u.zrcadlo[i])),
        role: (u.role || t.role) === 'dira' ? 'dira' : 'teleso',
        barva: barvaOk(u.barva) ? u.barva.toLowerCase() : t.barva,
        skryto: !!u.skryto,
        zamceno: !!u.zamceno,
        ...extraUzlu(u),
        zaklad, stred, podklad: u.druh === 'skica' ? pod : null,
        // propojené díly (šroub ↔ matice, krabička ↔ víko): stejné id vazby = sdílené rozměry závitu / krabičky
        ...(typeof u.vazba === 'string' && /^[\w-]{1,40}$/.test(u.vazba) ? { vazba: u.vazba } : {}),
      };
    }
    if (u.druh === 'sit') {
      if (typeof u.zdroj !== 'string' || !u.zdroj) throw new Error('model bez zdroje geometrie');
      const zaklad = trojice(u.zaklad, t.rozmer, MIN_ROZMER, MAX_ROZMER);
      return {
        id: M.idOk(u.id) ? u.id : M.noveId(),
        druh: 'sit',
        nazev: cistyNazev(u.nazev, t.nazev),
        rozmer: trojice(u.rozmer, zaklad, MIN_ROZMER, MAX_ROZMER),
        param: {},
        poloha: trojice(u.poloha, [0, 0, zaklad[2] / 2], -MAX_POLOHA, MAX_POLOHA),
        rotace: trojice(u.rotace, [0, 0, 0], -36000, 36000),
        zrcadlo: [0, 1, 2].map(i => !!(Array.isArray(u.zrcadlo) && u.zrcadlo[i])),
        role: u.role === 'dira' ? 'dira' : 'teleso',
        barva: barvaOk(u.barva) ? u.barva.toLowerCase() : t.barva,
        skryto: !!u.skryto,
        zamceno: !!u.zamceno,
        ...extraUzlu(u),
        zdroj: u.zdroj,
        zaklad,
        ...(u.jednobarevne ? { jednobarevne: true } : {}),     // barvy trojúhelníků ze souboru vypnuté
      };
    }
    if (u.druh === 'skupina') {
      if (!Array.isArray(u.deti) || !u.deti.length) throw new Error('prázdná skupina');
      const zaklad = trojice(u.zaklad, t.rozmer, MIN_ROZMER, MAX_ROZMER);
      return {
        id: M.idOk(u.id) ? u.id : M.noveId(),
        druh: 'skupina',
        nazev: cistyNazev(u.nazev, t.nazev),
        rozmer: trojice(u.rozmer, zaklad, MIN_ROZMER, MAX_ROZMER),
        param: {},
        poloha: trojice(u.poloha, [0, 0, zaklad[2] / 2], -MAX_POLOHA, MAX_POLOHA),
        rotace: trojice(u.rotace, [0, 0, 0], -36000, 36000),
        zrcadlo: [0, 1, 2].map(i => !!(Array.isArray(u.zrcadlo) && u.zrcadlo[i])),
        role: u.role === 'dira' ? 'dira' : 'teleso',
        barva: barvaOk(u.barva) ? u.barva.toLowerCase() : t.barva,
        skryto: !!u.skryto,
        zamceno: !!u.zamceno,
        ...extraUzlu(u),
        deti: u.deti.map(d => normalizovane.has(d) && !d.skryto && !d.zamceno ? d : M.normalizujUzel(Object.assign({}, d, { skryto: false, zamceno: false }))),
        zaklad,
        operace: u.operace === 'prunik' || u.operace === 'obal' ? u.operace : 'sjednoceni',
        barevne: !!u.barevne,
        occt: normalizujOcct(u.occt),
        // úkos stěn nebo odlehčení vnitřku (jadro/naSiti.js) – jen když je
        ...(u.sitUprava && M.normalizujSitUpravu && M.normalizujSitUpravu(u.sitUprava) ? { sitUprava: M.normalizujSitUpravu(u.sitUprava) } : {}),
      };
    }
    return {
      id: M.idOk(u.id) ? u.id : M.noveId(),
      druh: u.druh,
      nazev: cistyNazev(u.nazev, t.nazev),
      rozmer: trojice(u.rozmer, t.rozmer, MIN_ROZMER, MAX_ROZMER),
      param: M.normalizujParam(u.druh, u.param || {}),
      poloha: trojice(u.poloha, [0, 0, t.rozmer[2] / 2], -MAX_POLOHA, MAX_POLOHA),
      rotace: trojice(u.rotace, [0, 0, 0], -36000, 36000),
      zrcadlo: [0, 1, 2].map(i => !!(Array.isArray(u.zrcadlo) && u.zrcadlo[i])),
      role: u.role === 'dira' ? 'dira' : 'teleso',
      barva: barvaOk(u.barva) ? u.barva.toLowerCase() : t.barva,
      skryto: !!u.skryto,
      zamceno: !!u.zamceno,
      ...extraUzlu(u),
    };
  };

  /** Vzorce polí (jadro/promenne.js) a u skupiny vlastní proměnné (parametrický díl) – jen když jsou. */
  function extraUzlu(u) {
    const z = {};
    const vz = M.normalizujVzorce ? M.normalizujVzorce(u.vzorce) : null;
    if (vz) z.vzorce = vz;
    // seskupené pole: parametry pro „Upravit pole“
    if (u.druh === 'skupina' && u.pole && M.normalizujMetuPole) { const p = M.normalizujMetuPole(u.pole); if (p) z.pole = p; }
    if (u.druh === 'skupina' && M.normalizujPromenne && Array.isArray(u.promenne)) {
      const p = M.normalizujPromenne(u.promenne);
      if (p.length) z.promenne = p;
    }
    if (u.druh === 'skupina' && u.vypnuto) { const v = normalizujVypnute(u.vypnuto); if (v) z.vypnuto = v; }
    return z;
  }

  /** Vypnuté kroky stavby (jadro/postup.js) leží stranou, takže do geometrie ani klíčů nevstupují:
      { occt, sitUprava, deti: [{i (pořadí ve skupině), uzel}] }. */
  function normalizujVypnute(v) {
    const z = {}, o = normalizujOcct(v.occt), s = v.sitUprava && M.normalizujSitUpravu ? M.normalizujSitUpravu(v.sitUprava) : null;
    if (o) z.occt = o;
    if (s) z.sitUprava = s;
    const d = (Array.isArray(v.deti) ? v.deti : []).filter(x => x && x.uzel && typeof x.uzel === 'object').map(x => ({ i: Math.max(0, Math.round(+x.i) || 0), uzel: M.normalizujUzel(x.uzel) }));
    if (d.length) z.deti = d;
    return Object.keys(z).length ? z : null;
  }
  /** Skupina s vypnutými díly projitými funkcí f (nová id, přejmenování proměnných…). */
  M.mapujVypnuteDeti = (u, f) => u.vypnuto && u.vypnuto.deti ? Object.assign({}, u, { vypnuto: Object.assign({}, u.vypnuto, { deti: u.vypnuto.deti.map(x => ({ i: x.i, uzel: f(x.uzel) })) }) }) : u;

  /** Přesná úprava skupiny (OpenCascade): zaoblení / sražení hran, skořepina, odsazení stěn; jinak null. */
  function normalizujOcct(o) {
    if (!o || !['zaobleni', 'srazeni', 'skorepina', 'odsazeni'].includes(o.operace)) return null;
    // odsazení stěn (vůle): kladné zvětší, záporné zmenší – jen hodnota
    if (o.operace === 'odsazeni') {
      const h = Math.round(M.omez(cislo(o.hodnota, 0.2), -100, 100) * 1e6) / 1e6;
      return { operace: 'odsazeni', hodnota: Math.abs(h) < 0.001 ? 0.001 * (h < 0 ? -1 : 1) : h, hrany: [], plochy: [] };
    }
    const bod = b => Array.isArray(b) && b.length === 3 && b.every(x => typeof x === 'number' && isFinite(x)) ? b.map(x => Math.round(x * 1e6) / 1e6) : null;
    const hodnota = M.omez(cislo(o.hodnota, 1), 0.01, 1000);
    return {
      operace: o.operace,
      hodnota,
      // bod uprostřed hrany a konce rovné hrany: přesné dohledání i po zvětšení skupiny (starší projekty je nemají)
      hrany: (Array.isArray(o.hrany) ? o.hrany : []).map(h => {
        const x = { stred: bod(h && h.stred), delka: Math.round(cislo(h && h.delka, 0) * 1e6) / 1e6 };
        const b2 = bod(h && h.bod); if (b2) x.bod = b2;
        const kk = h && Array.isArray(h.konce) && h.konce.length === 2 ? h.konce.map(bod) : null; if (kk && kk[0] && kk[1]) x.konce = kk;
        // vlastní velikost hrany (6 mm u jedné, 4 mm u další); jen když se liší od velikosti úpravy
        const vl = h && typeof h.hodnota === 'number' && isFinite(h.hodnota) ? M.omez(h.hodnota, 0.01, 1000) : hodnota;
        if (Math.abs(vl - hodnota) > 1e-9) x.hodnota = vl;
        // proměnné zaoblení (poloměr na konci hrany) / nesouměrné sražení (druhá délka); jen když se liší
        const h2 = h && typeof h.hodnota2 === 'number' && isFinite(h.hodnota2) && o.operace !== 'skorepina' ? M.omez(h.hodnota2, 0.01, 1000) : null;
        if (h2 != null && Math.abs(h2 - vl) > 1e-9) x.hodnota2 = h2;
        // těleso pod úpravou se od výběru změnilo: poloha hrany je dopočítaná, smí se vzít nejbližší podobná
        if (h && h.odhad) x.odhad = true;
        return x;
      }).filter(h => h.stred && h.delka > 0),
      plochy: (Array.isArray(o.plochy) ? o.plochy : []).map(h => ({ stred: bod(h && h.stred), normala: bod(h && h.normala) })).filter(h => h.stred && h.normala),
    };
  }

  /** Kopie uzlu s novým id – i u všech dětí skupiny (id musí být v dokumentu jedinečná). */
  /** Kopie uzlů s novými id; propojení (vazba) zůstane jen mezi kopiemi, když se kopíruje celý pár
      (šroub i matice, krabička i víko) – dostanou novou společnou vazbu. Kopie jednoho dílu propojená není. */
  M.kopieSVazbami = function (uzly) {
    const pocet = new Map();
    const sber = u => { if (u.vazba) pocet.set(u.vazba, (pocet.get(u.vazba) || 0) + 1); (u.deti || []).forEach(sber); };
    uzly.forEach(sber);
    const nova = new Map([...pocet].filter(([, n]) => n >= 2).map(([v]) => [v, 'v' + M.noveId()]));
    const kopie = u => {
      const k = Object.assign({}, u, { id: M.noveId() }, u.deti ? { deti: u.deti.map(kopie) } : {});
      if (u.vazba && nova.has(u.vazba)) k.vazba = nova.get(u.vazba); else delete k.vazba;
      return M.mapujVypnuteDeti(k, M.noveIdHluboko);
    };
    return uzly.map(kopie);
  };
  // kopie dostane nové id a není propojená s protikusem originálu (vazba se nekopíruje)
  M.noveIdHluboko = u => { const k = Object.assign({}, u, { id: M.noveId() }, u.deti ? { deti: u.deti.map(M.noveIdHluboko) } : {}); delete k.vazba; return M.mapujVypnuteDeti(k, M.noveIdHluboko); };

  /** Další volný název typu „Kvádr 3“. */
  M.dalsiNazev = function (dok, druh) {
    const zaklad = M.popisDruhu(druh).nazev;
    let max = 0;
    const re = new RegExp('^' + zaklad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' (\\d+)$');   // závorky v názvu („Pant (tisk v celku)“)
    for (const u of dok.uzly) { const m = re.exec(u.nazev); if (m) max = Math.max(max, +m[1]); }
    // skupiny otevřené k úpravě dílů v seznamu nejsou – vnořená by jinak dostala stejné jméno jako ta kolem
    for (let uv = dok.uvnitr; uv; uv = uv.rodic) { const m = re.exec(uv.skupina.nazev); if (m) max = Math.max(max, +m[1]); }
    return zaklad + ' ' + (max + 1);
  };

  /** Nový uzel daného druhu; prepis doplní/přepíše vlastnosti. */
  M.novyUzel = function (druh, prepis = {}, dok) {
    if (jeDil(druh)) {
      const d = M.DILY[druh];
      const u = M.normalizujUzel(Object.assign({ druh, param: d.param, barva: d.barva, role: d.role }, prepis,
        { nazev: prepis.nazev || (dok ? M.dalsiNazev(dok, druh) : d.nazev) }));
      return prepis.poloha ? u : Object.assign(u, { poloha: [0, 0, u.rozmer[2] / 2] });
    }
    const t = M.TVARY[druh];
    const u = Object.assign({ druh, rozmer: t.rozmer.slice(), param: Object.assign({}, t.param), barva: t.barva }, prepis);
    if (!prepis.nazev && dok) u.nazev = M.dalsiNazev(dok, druh);
    if (!prepis.poloha) u.poloha = [0, 0, u.rozmer[2] / 2];
    return M.normalizujUzel(u);
  };

  // index id → uzel pro každé (neměnné) pole uzlů; s tisíci těles by hledání procházením bylo kvadratické
  const indexy = new WeakMap();
  M.najdiUzel = (dok, id) => {
    let ix = indexy.get(dok.uzly);
    // (pole se rozestavěné ještě může doplňovat – nesedí-li počet, index postavit znovu)
    if (!ix || ix.velikost !== dok.uzly.length) { ix = new Map(dok.uzly.map(u => [u.id, u])); ix.velikost = dok.uzly.length; indexy.set(dok.uzly, ix); }
    return ix.get(id) || null;
  };

  M.pridejUzly = function (dok, uzly) {
    return Object.assign({}, dok, { uzly: dok.uzly.concat(uzly) });
  };

  M.odeberUzly = function (dok, ids) {
    const set = new Set(ids);
    return Object.assign({}, dok, { uzly: dok.uzly.filter(u => !set.has(u.id)) });
  };

  /** Upraví vybrané uzly: zmena je objekt vlastností, nebo funkce uzel → objekt.
      Výsledek projde normalizací; nezměněné uzly zůstanou stejné objekty. */
  M.upravUzly = function (dok, ids, zmena) {
    const set = new Set(ids);
    let zmeneno = false;
    const uzly = dok.uzly.map(u => {
      if (!set.has(u.id)) return u;
      const z = typeof zmena === 'function' ? zmena(u) : zmena;
      if (!z) return u;
      const novy = M.normalizujUzel(Object.assign({}, u, z, { id: u.id }));
      if (JSON.stringify(novy) === JSON.stringify(u)) return u;
      zmeneno = true;
      return novy;
    });
    return zmeneno ? Object.assign({}, dok, { uzly }) : dok;
  };

  // ------------------------------------------------------------ geometrie uzlu
  /** Rotace uzlu jako kvaternion. */
  M.quatUzlu = function (u) {
    const e = new THREE.Euler(u.rotace[0] * M.st, u.rotace[1] * M.st, u.rotace[2] * M.st, 'XYZ');
    return new THREE.Quaternion().setFromEuler(e);
  };

  /** Kvaternion → [rx, ry, rz] ve stupních (zaokrouhleno na 1e-6°, −0 → 0). */
  M.rotaceZQuat = function (q) {
    const e = new THREE.Euler().setFromQuaternion(q.clone().normalize(), 'XYZ');
    return [e.x, e.y, e.z].map(r => { const d = Math.round(r / M.st * 1e6) / 1e6; return d === 0 ? 0 : d; });
  };

  /** Měřítko přirozené geometrie uzlu (skupina: rozmer/zaklad, tvar: 1). */
  M.meritkoUzlu = u => M.maZaklad(u) ? u.rozmer.map((r, i) => r / u.zaklad[i]) : [1, 1, 1];

  /** Matice uzlu (poloha · rotace · zrcadlo · měřítko skupiny) jako THREE.Matrix4. */
  M.maticeUzlu = function (u, cil = new THREE.Matrix4()) {
    const z = u.zrcadlo || [false, false, false], k = M.meritkoUzlu(u);
    return cil.compose(new THREE.Vector3(...u.poloha), M.quatUzlu(u),
      new THREE.Vector3(k[0] * (z[0] ? -1 : 1), k[1] * (z[1] ? -1 : 1), k[2] * (z[2] ? -1 : 1)));
  };

  /** Tuhá matice uzlu (poloha · rotace, bez zrcadla) – lokální rámec úchytů. */
  M.tuhaMaticeUzlu = function (u, cil = new THREE.Matrix4()) {
    return cil.compose(new THREE.Vector3(...u.poloha), M.quatUzlu(u), new THREE.Vector3(1, 1, 1));
  };

  // vrcholy sítí podle klíče geometrie (obálky a položení počítají se skutečnou geometrií)
  const vrcholyCache = new Map();
  let vrcholuVCache = 0;
  /** Plné děti skupiny (skupina samých děr: všechny). */
  M.plneDeti = g => { const p = g.deti.filter(d => d.role !== 'dira'); return p.length ? p : g.deti; };
  /** Lokální vrcholy sítě uzlu (Float32Array x,y,z; sdílené, neměnit).
      U skupiny jsou to vrcholy plných dětí v přirozených souřadnicích skupiny
      (díry obálku nezvětšují; kde díra ořízne okraj, je obálka mírně větší). */
  M.vrcholyUzlu = function (u) {
    const k = M.klicGeometrie(u);
    let v = vrcholyCache.get(k);
    if (v) { vrcholyCache.delete(k); vrcholyCache.set(k, v); }       // naposledy použité na konec (LRU)
    if (!v) {
      if (u.druh === 'skupina') {
        const casti = M.plneDeti(u).map(d => {
          const p = M.vrcholyUzlu(d), e = M.maticeUzlu(d).elements, o = new Float32Array(p.length);
          for (let i = 0; i < p.length; i += 3)
            for (let j = 0; j < 3; j++) o[i + j] = e[j] * p[i] + e[4 + j] * p[i + 1] + e[8 + j] * p[i + 2] + e[12 + j];
          return o;
        });
        if (u.operace === 'prunik' && casti.length > 1) {
          // průnik: obálka je nejvýš průnik obálek částí (sjednocení by ji zvětšilo a položení by nesedělo)
          const mn = [-Infinity, -Infinity, -Infinity], mx = [Infinity, Infinity, Infinity];
          for (const c of casti) {
            const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
            for (let i = 0; i < c.length; i += 3) for (let j = 0; j < 3; j++) { a[j] = Math.min(a[j], c[i + j]); b[j] = Math.max(b[j], c[i + j]); }
            for (let j = 0; j < 3; j++) { mn[j] = Math.max(mn[j], a[j]); mx[j] = Math.min(mx[j], b[j]); }
          }
          for (let j = 0; j < 3; j++) if (mx[j] < mn[j]) mx[j] = mn[j] = (mx[j] + mn[j]) / 2;    // prázdný průnik
          v = new Float32Array(24);
          for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) v[i * 3 + j] = (i >> j) & 1 ? mx[j] : mn[j];
        } else {
          v = new Float32Array(casti.reduce((s, c) => s + c.length, 0));
          let o = 0;
          for (const c of casti) { v.set(c, o); o += c.length; }
        }
        if (u.occt && u.occt.operace === 'odsazeni') {
          // odsazení zvětší / zmenší těleso o hodnotu na každou stranu: obálka podle toho (rohy obálky)
          // (hodnota je ve skutečných mm, vrcholy v přirozených souřadnicích – vydělit měřítkem skupiny)
          const sk = M.meritkoUzlu(u), h = sk.map(x => u.occt.hodnota / x), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
          for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], v[i + j]); mx[j] = Math.max(mx[j], v[i + j]); }
          const a = mn.map((x, j) => Math.min(x - h[j], (x + mx[j]) / 2)), b = mx.map((x, j) => Math.max(x + h[j], (x + mn[j]) / 2));
          v = new Float32Array(24);
          for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) v[i * 3 + j] = (i >> j) & 1 ? b[j] : a[j];
        }
      } else if (M.maPrirozene(u)) {
        // body obálky bez manifoldu (skica: vrstvy tělesa, díl: analytická obálka), posunuté o střed
        v = (u.druh === 'skica' ? M.bodyObalkySkici(u.param).body : M.bodyObalkyDilu(u.druh, u.param)).slice();
        for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) v[i + k] -= u.stred[k];
      } else v = M.sitUzlu(u).poz;
      // limit počtem i velikostí: skupiny s velkým importem kopírují všechny jeho vrcholy (~6 MB na variantu)
      // nejdéle nepoužité ven (celé vymazání by u dokumentu s víc než 400 tvary počítalo pořád znovu)
      while (vrcholyCache.size && (vrcholyCache.size > 400 || vrcholuVCache + v.length > 3e7)) {
        const [k0, v0] = vrcholyCache.entries().next().value;
        vrcholyCache.delete(k0); vrcholuVCache -= v0.length;
      }
      vrcholyCache.set(k, v);
      vrcholuVCache += v.length;
    }
    return v;
  };

  /** Světová obálka skutečné geometrie uzlu {min, max} (pole). */
  // uzly jsou neměnné: obálka se počítá jednou na objekt (úchyty ji chtějí každý snímek)
  const obalkyCache = new WeakMap();
  M.obalkaUzlu = function (u) {
    let c = obalkyCache.get(u);
    if (!c) { c = obalkaZVrcholu(u); obalkyCache.set(u, c); }
    return { min: c.min.slice(), max: c.max.slice() };
  };
  function obalkaZVrcholu(u) {
    const e = M.maticeUzlu(u).elements, p = M.vrcholyUzlu(u);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      for (let k = 0; k < 3; k++) {
        const w = e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k];
        if (w < min[k]) min[k] = w;
        if (w > max[k]) max[k] = w;
      }
    }
    return { min, max };
  }

  /** Výška spodku uzlu nad deskou. */
  M.spodekUzlu = u => M.obalkaUzlu(u).min[2];

  /** Změna, která posune uzel tak, aby jeho spodek byl ve výšce z. */
  M.polohaSeSpodkem = function (u, z) {
    const d = z - M.spodekUzlu(u);
    return [u.poloha[0], u.poloha[1], u.poloha[2] + d];
  };

  /** 53bitový hash textu (cyrb53) – krátký klíč pro velké podstromy. */
  M.hash = function (text) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };

  /** Popis geometrie podstromu (bez id, názvů a zámků): na něm závisí výsledek booleanu. */
  function popisGeometrie(u, sBarvou) {
    const z = [u.druh, u.rozmer, u.param, u.poloha, u.rotace, u.zrcadlo, u.role];
    if (u.druh === 'sit') z.push(u.zdroj, u.zaklad, !!u.jednobarevne);      // barvy ze souboru vypnuté = jiná barevná skupina
    if (M.maPrirozene(u)) z.push(u.zaklad, u.stred);
    if (sBarvou) z.push(u.barva);
    if (u.druh === 'skupina') z.push(u.zaklad, u.operace, u.barevne, u.occt, u.deti.map(d => popisGeometrie(d, sBarvou && u.barevne)));
    if (u.sitUprava) z.push(u.sitUprava);
    return z;
  }
  /** Klíč booleanu skupiny (přirozená geometrie, nezávisí na rozmer). */
  M.klicBooleanu = u => 'B' + M.hash(JSON.stringify([u.operace, u.barevne, u.occt || null, u.deti.map(d => popisGeometrie(d, u.barevne)), ...(u.sitUprava ? [u.sitUprava] : [])]));
  /** Skupina, kterou přesné jádro nepostaví z částí a dostane ji jako síť z manifoldu (konvexní obal, úkos, výplň). */
  M.jenSiti = u => u.druh === 'skupina' && (u.operace === 'obal' || !!u.sitUprava);
  /** Klíč odvozeného zdroje: síť spočítaná přesným jádrem pro skupinu s úpravou. */
  M.klicOcct = u => {
    // úprava se počítá ve skutečné velikosti, takže síť závisí i na zvětšení skupiny
    const s = u.zaklad ? u.rozmer.map((x, i) => Math.round(x / u.zaklad[i] * 1e9) / 1e9) : [1, 1, 1];
    return 'O' + M.klicBooleanu(u).slice(1) + (s.every(x => x === 1) ? '' : '|' + s.join(','));
  };

  /** Klíč geometrie: uzly se stejným klíčem mají stejnou (přirozenou) síť. */
  // uzly jsou neměnné: klíč (u skupiny JSON + hash celého podstromu) se počítá jednou na objekt
  const klicCache = new WeakMap();
  M.klicGeometrie = u => { let k = klicCache.get(u); if (k === undefined) { k = klicGeometrieVypocet(u); klicCache.set(u, k); } return k; };
  const klicGeometrieVypocet = u => u.druh === 'skupina' ? 'skupina|' + (u.occt ? M.klicOcct(u) : M.klicBooleanu(u))
    : u.druh === 'sit' ? 'sit|' + u.zdroj + (u.jednobarevne ? '|1' : '')
    : M.maPrirozene(u) ? u.druh + '|' + M.hash(JSON.stringify([u.param, u.stred]))
    : u.druh + '|' + u.rozmer.join(',') + '|' + JSON.stringify(u.param);

  /** Klíč výpočtu ve workeru (skupina: boolean, skica: její geometrie). */
  M.klicVypoctu = u => u.druh === 'skupina' ? (u.occt ? M.klicOcct(u) : M.klicBooleanu(u)) : M.klicGeometrie(u);

  /** Nová skica z parametrů; spodek na desce v bodě [x, y] (nebo zadaná poloha). */
  M.novaSkica = function (param, prepis = {}, dok) {
    const p = M.normalizujParamSkici(param);
    const r = M.rozmeryTelesaSkici(p);
    return M.normalizujUzel(Object.assign({ druh: 'skica', param: p, stred: r.stred, zaklad: r.zaklad, rozmer: r.zaklad,
      nazev: dok ? M.dalsiNazev(dok, 'skica') : undefined, poloha: [0, 0, r.zaklad[2] / 2] }, prepis));
  };

  /** Změna parametrů skici nebo dílu: zachová měřítko a polohu počátku přirozených
      souřadnic ve světě. Vrací změnu {param, stred, zaklad, rozmer, poloha}. */
  M.upravPrirozeny = M.upravSkicu = function (u, novyParam) {
    const p = M.normalizujParamPrirozene(u.druh, Object.assign({}, u.param, novyParam));
    const r = M.rozmeryPrirozene(u.druh, p);
    const k = M.meritkoUzlu(u);
    const rozmer = r.zaklad.map((z, i) => Math.round(z * k[i] * 1e6) / 1e6);
    // počátek skici ve světě = poloha − M·stred; po změně stejný
    const d = new THREE.Vector3(...r.stred.map((x, i) => (x - u.stred[i]) * k[i] * (u.zrcadlo[i] ? -1 : 1))).applyQuaternion(M.quatUzlu(u));
    return { param: p, stred: r.stred, zaklad: r.zaklad, rozmer, poloha: u.poloha.map((x, i) => Math.round((x + d.getComponent(i)) * 1e6) / 1e6) };
  };

  /** Skica změněná úchytem nebo polem rozměru (měřítko rozmer/zaklad ≠ 1): změna se zapeče do parametrů
      (šířka, hloubka, výška vytažení), měřítko zůstane 1 a těleso má skutečné rozměry jako normální tvar –
      zaoblení a otvory se nedeformují. Jinak (rotace, tažení, kóty s proměnnými) beze změny. */
  M.zapecMeritkoSkici = function (u) {
    if (!u || u.druh !== 'skica' || !M.lzeZapectMeritkoSkici || !M.lzeZapectMeritkoSkici(u.param)) return u;
    const k = M.meritkoUzlu(u);
    if (k.every(x => Math.abs(x - 1) < 1e-9)) return u;
    // stejné těleso v měřítku 1 se zvětšenými přirozenými souřadnicemi, pak nové parametry se zachovaným počátkem skici
    const u1 = Object.assign({}, u, { zaklad: u.rozmer.slice(), stred: u.stred.map((x, i) => x * k[i]) });
    const p = M.skicaSMeritkem(u.param, k[0], k[1], k[2]);
    return M.normalizujUzel(Object.assign({}, u1, M.upravPrirozeny(u1, p), { id: u.id }));
  };
  /** Skica (nebo díl) převedená na běžné těleso: síť sit v přirozených souřadnicích uzlu (jak ji vrací výpočet,
      vystředěná) se převede maticí uzlu do jeho rámce (svět, ve skupině souřadnice skupiny), natočení se zapeče
      do sítě – výsledek je model s osami desky (rotace 0, obálka = skutečná velikost), id zůstane. */
  M.sitZeSkici = function (u, sit) {
    const m = M.maticeUzlu(u), e = m.elements, a = sit.poz, poz = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3)
      for (let k = 0; k < 3; k++) poz[i + k] = e[k] * a[i] + e[4 + k] * a[i + 1] + e[8 + k] * a[i + 2] + e[12 + k];
    const idx = new Uint32Array(sit.idx);
    if (m.determinant() < 0) for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; }
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < poz.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], poz[i + k]); max[k] = Math.max(max[k], poz[i + k]); }
    if (!(max[0] >= min[0])) throw new Error('skica nedala žádné těleso');
    const c = [0, 1, 2].map(k => (min[k] + max[k]) / 2);
    for (let i = 0; i < poz.length; i += 3) for (let k = 0; k < 3; k++) poz[i + k] -= c[k];
    const zdroj = M.pridejZdroj({ poz, idx }, u.nazev, 'skica');
    const zaklad = [0, 1, 2].map(k => Math.max(0.01, Math.round((max[k] - min[k]) * 1e6) / 1e6));
    return M.normalizujUzel({ id: u.id, druh: 'sit', zdroj, zaklad, rozmer: zaklad, nazev: u.nazev, barva: u.barva, role: u.role,
      skryto: u.skryto, zamceno: u.zamceno, poloha: c.map(x => Math.round(x * 1e6) / 1e6), rotace: [0, 0, 0] });
  };

  /** Zapéct měřítko skic mezi uzly ids (nejvyšší úroveň). */
  M.zapecMeritkaSkic = function (dok, ids) {
    const mn = new Set(ids);
    let zmena = false;
    const uzly = dok.uzly.map(u => { if (!mn.has(u.id)) return u; const n = M.zapecMeritkoSkici(u); if (n !== u) zmena = true; return n; });
    return zmena ? Object.assign({}, dok, { uzly }) : dok;
  };

  // ------------------------------------------------------------ moje vůle pro tisk (z kalibrační destičky)
  /** Parametry vůle dílu nebo tvaru pro změřenou radiální vůli v (mezera kolík–díra na stranu), nebo null.
      Šroub má svou malou výchozí vůli 0,1 mm na průměr (0,05 na stranu) – zbytek nese matice / díra. */
  M.vulePro = function (druh, v) {
    const r2 = x => Math.round(x * 1000) / 1000;
    switch (druh) {
      case 'sadaSroub': case 'pant': case 'vicko': case 'cepZacvak': return { vule: r2(v) };
      case 'matice': case 'zavitDira': case 'sroubovice': return { vule: r2(Math.max(0, v - 0.05)) };
      case 'hakS': case 'klip': case 'prichytka': return { vule: r2(2 * v) };
      case 'krabiceSVikem': case 'zapadkaDira': case 'kapsa': return { vule: r2(v) };
      case 'puzzle': return { odsazeni: r2(v / 2) };
      default: return null;
    }
  };
  /** Uzel s vůlí podle předvolby (M.mojeVule), u sady šroub + matice rozdělenou jako při vložení. */
  M.sVuli = function (u, v) {
    if (!(v >= 0)) return u;
    let z = M.vulePro(u.druh, v);
    if (u.druh === 'sroub' && u.vazba) z = { vule: Math.round(0.8 * v * 1000) / 1000 };        // šroub ze sady
    if (u.druh === 'matice' && u.vazba) z = { vule: Math.round(0.6 * v * 1000) / 1000 };       // matice ze sady
    if (!z) return u;
    if (M.maPrirozene(u)) return M.normalizujUzel(Object.assign({}, u, M.upravPrirozeny(u, z)));
    return M.normalizujUzel(Object.assign({}, u, { param: Object.assign({}, u.param, z) }));
  };

  // ------------------------------------------------------------ propojené díly
  /** Parametry, které propojené díly sdílejí (mají-li je oba). */
  M.SPOJENE_KLICE = ['velikost', 'prumer', 'stoupani', 'sx', 'sy', 'stena', 'zaobleni', 'hlZacvaku'];
  const ZAPADKY = new Set(['zapadka', 'zapadkaDira']);
  /** Změna parametru propojeného dílu, když se na jeho protikusu změní klic na v (nebo null). */
  function zmenaProtikusu(u, klic, v, zdroj) {
    const d = M.DILY && M.DILY[u.druh];
    if (!d) return null;
    // výška nebo dno krabičky: lem víka nesmí být hlubší než dutina (jinak víko nedosedne)
    if (u.druh === 'vicko' && zdroj && zdroj.druh === 'krabice' && (klic === 'sz' || klic === 'dno')) {
      const p = Object.assign({}, zdroj.param, { [klic]: v }), max = Math.round(M.omez(0.8 * (p.sz - p.dno), 1, 4) * 100) / 100;
      // ručně nastavený mělčí lem nechat; hlubší než dutina zmenšit, po zvýšení krabičky vrátit nejvýš na 4 mm
      return { lem: u.param.lem > max ? max : u.param.lem < max && u.param.lem >= 4 - 1e-9 ? u.param.lem : Math.min(max, Math.max(u.param.lem, Math.min(4, max))) };
    }
    if (klic === 'sloupky' && u.druh === 'vicko') return { typ: v ? 'sroubky' : zdroj && zdroj.param.zacvak ? 'zacvak' : 'nasazovaci' };
    if (klic === 'zacvak' && u.druh === 'vicko') return { typ: v ? 'zacvak' : zdroj && zdroj.param.sloupky ? 'sroubky' : 'nasazovaci' };
    if (klic === 'typ' && u.druh === 'krabice') return { sloupky: v === 'sroubky', zacvak: v === 'zacvak' };
    // západka a její okénko sdílejí všechny rozměry jazýčku
    if (zdroj && ZAPADKY.has(u.druh) && ZAPADKY.has(zdroj.druh)) return klic !== 'druh' && klic in d.param ? { [klic]: v } : null;
    if (M.SPOJENE_KLICE.includes(klic) && klic in d.param) return { [klic]: v };
    return null;
  }
  /** Všechny uzly stromu (i části skupin). */
  const vsechnyUzly = (uzly, out = []) => { for (const u of uzly) { out.push(u); if (u.deti) vsechnyUzly(u.deti, out); } return out; };
  /** Protikusy uzlů ids (stejná vazba, nejsou mezi ids; i uvnitř skupin) se změnou parametru: [[uzel, změna param]]. */
  M.propojeneZmeny = function (dok, ids, klic, v) {
    const vyb = new Set(ids), vse = vsechnyUzly(dok.uzly);
    const zdroje = vse.filter(u => vyb.has(u.id) && u.vazba), vazby = new Set(zdroje.map(u => u.vazba));
    if (!vazby.size) return [];
    const zamcene = new Set();
    const sberZamcene = (uzly, z) => { for (const u of uzly) { if (z || u.zamceno) zamcene.add(u.id); if (u.deti) sberZamcene(u.deti, z || u.zamceno); } };
    sberZamcene(dok.uzly, false);
    return vse.filter(u => u.vazba && vazby.has(u.vazba) && !vyb.has(u.id) && !zamcene.has(u.id))
      .map(u => [u, zmenaProtikusu(u, klic, v, zdroje.find(z => z.vazba === u.vazba))]).filter(x => x[1]);
  };
  /** Protikusy uzlu (stejná vazba, kdekoli ve stromu). */
  M.protikusy = (dok, u) => u && u.vazba ? vsechnyUzly(dok.uzly).filter(x => x.vazba === u.vazba && x.id !== u.id) : [];
  /** Povolené dvojice propojení (díly, které spolu opravdu fungují). */
  const PARY = [['zapadka', 'zapadkaDira'], ['sroub', 'matice'], ['sroub', 'zavitDira'], ['sroub', 'sroubovice'], ['matice', 'zavitDira'], ['matice', 'sroubovice'],
    ['sroub', 'sroub'], ['matice', 'matice'], ['krabice', 'vicko']];
  const smiPar = (a, b) => PARY.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  /** Lze uzly propojit? (každý má mezi ostatními povoleného partnera: šroub ↔ matice / díra / šroubovice, krabička ↔ víko) */
  M.lzePropojit = uzly => uzly.length >= 2 && uzly.every(u => uzly.some(x => x !== u && smiPar(u.druh, x.druh)));

  /** Skupina s novými dětmi: obálka a střed se přepočítají z plných částí (děti se posunou do nového středu)
      a poloha ve světě se upraví tak, aby se nic nepohnulo; měřítko skupiny (rozměr / základ) zůstane. */
  /** Úpravy skupiny (přesná, na síti i vypnuté) s body projitými funkcí bod, normálami funkcí normala a hranami
      dodatečně funkcí hrana(nová, původní). Vrací jen změněná pole. */
  /** Osa ('x+', 'x-', …), ke které má směr nejblíž. */
  M.osaVektoru = v => { const c = v.reduce((a, x, i) => Math.abs(x) > Math.abs(v[a]) + 1e-9 ? i : a, 0); return 'xyz'[c] + (v[c] < 0 ? '-' : '+'); };
  M.mapujUpravy = function (g, bod, normala = n => n, hrana = h => h) {
    const occt = o => !o || o.operace === 'odsazeni' ? o : Object.assign({}, o, {
      hrany: (o.hrany || []).map(h => hrana(Object.assign({}, h, { stred: bod(h.stred) }, h.bod ? { bod: bod(h.bod) } : {}, h.konce ? { konce: h.konce.map(bod) } : {}), h)),
      plochy: (o.plochy || []).map(f => Object.assign({}, f, { stred: bod(f.stred), normala: normala(f.normala) })),
    });
    const misto = f => ({ stred: bod(f.stred), normala: normala(f.normala) });
    const sit = s => {
      if (!s || !s.plochy) return s;
      const n = Object.assign({}, s, { plochy: s.plochy.map(misto) });
      if (s.zatizeni) n.zatizeni = { drzi: s.zatizeni.drzi.map(misto), sily: s.zatizeni.sily.map(f => Object.assign(misto(f), { smer: normala(f.smer), kg: f.kg })) };
      // směr tisku je osa dílu: otočí se s ním
      if (s.typ === 'tvar' && s.smer !== 'vse' || s.zatizeni) { const v = [0, 0, 0], k = s.nahoru || 'z+'; v['xyz'.indexOf(k[0])] = k[1] === '-' ? -1 : 1; n.nahoru = M.osaVektoru(normala(v)); }
      return n;
    };
    const z = {};
    if (g.occt) z.occt = occt(g.occt);
    if (g.sitUprava) z.sitUprava = sit(g.sitUprava);
    if (g.vypnuto) z.vypnuto = Object.assign({}, g.vypnuto, g.vypnuto.occt ? { occt: occt(g.vypnuto.occt) } : {}, g.vypnuto.sitUprava ? { sitUprava: sit(g.vypnuto.sitUprava) } : {});
    return z;
  };

  /** Kam se posunul bod na povrchu skupiny, když se změnily její díly (stejné id před a po): funkce bod → bod, nebo
      null (nic společného se nezměnilo). Každá souřadnice jde s nejbližší kotvou dílu, ve kterém bod leží – jeho
      stěnou nebo středem; při shodě rozhoduje menší díl (hrana díry jde s dírou, hrana kvádru s kvádrem).
      km = měřítko zapečené do dílů (původní obálky se jím vynásobí). */
  M.posunBoduPodleDilu = function (stare, nove, km = [1, 1, 1]) {
    const pary = [];
    let zmena = false;
    for (const s of stare) {
      const n = nove.find(d => d.id === s.id);
      if (!n) continue;
      const a = M.obalkaUzlu(s), b = M.obalkaUzlu(n);
      const A = [0, 1, 2].map(i => [a.min[i] * km[i], a.max[i] * km[i], (a.min[i] + a.max[i]) / 2 * km[i]]), B = [0, 1, 2].map(i => [b.min[i], b.max[i], (b.min[i] + b.max[i]) / 2]);
      if (A.some((x, i) => x.some((v, j) => Math.abs(v - B[i][j]) > 1e-6))) zmena = true;
      pary.push({ A, B, V: A.reduce((v, x) => v * Math.max(1e-6, x[1] - x[0]), 1) });
    }
    if (!zmena) return null;
    pary.sort((x, y) => x.V - y.V);
    return p => {
      const tol = 0.05, uvnitr = pary.filter(q => p.every((x, i) => x > q.A[i][0] - tol && x < q.A[i][1] + tol)), kde = uvnitr.length ? uvnitr : pary;
      return p.map((x, i) => {
        let nej = Infinity, posun = 0;
        for (const q of kde) for (let j = 0; j < 3; j++) { const d = Math.abs(x - q.A[i][j]); if (d < nej - 2e-3) { nej = d; posun = q.B[i][j] - q.A[i][j]; } }
        return x + posun;
      });
    };
  };

  /** stoji = díly se nepohnuly, jen se uvnitř nich vypnul nebo zapnul krok: popisky a body úprav nechat na místě. */
  M.prestavSkupinu = function (g, deti, km = [1, 1, 1], stoji = false) {
    if (M.dilySPlochou && !stoji) deti = M.dilySPlochou(g.deti, deti);      // popisky a kapsy jdou s plochou, na které sedí
    const plne = deti.filter(d => d.role !== 'dira'), ob = M.obalkaVice(plne.length ? plne : deti);
    const c = [0, 1, 2].map(i => Math.round((ob.min[i] + ob.max[i]) / 2 * 1e6) / 1e6);
    const zaklad = [0, 1, 2].map(i => Math.max(0.01, Math.round((ob.max[i] - ob.min[i]) * 1e6) / 1e6));
    const k0 = i => g.rozmer[i] / g.zaklad[i], k = [0, 1, 2].map(k0), zr = g.zrcadlo.map(z => z ? -1 : 1);
    const d = new THREE.Vector3(...c.map((x, i) => x * k[i] * zr[i])).applyQuaternion(M.quatUzlu(g));
    // přesná úprava skupiny (zaoblení, skořepina) má body hran a ploch v souřadnicích skupiny: posunout s dětmi
    // a když se díly změnily (delší kvádr, posunutá díra), jít s jejich stěnami
    let upravy = {};
    if (g.occt || g.sitUprava || g.vypnuto) {
      const kam = stoji ? null : M.posunBoduPodleDilu(g.deti, deti, km), bod = b => (kam ? kam(b) : b).map((x, i) => Math.round((x - c[i]) * 1e6) / 1e6);
      const jiny = deti.length !== g.deti.length || deti.some((x, i) => x.id !== g.deti[i].id || M.klicGeometrie(x) !== M.klicGeometrie(g.deti[i]) || x.poloha.some((v, k) => v !== g.deti[i].poloha[k])
        || x.rotace.some((v, k) => v !== g.deti[i].rotace[k]) || x.rozmer.some((v, k) => v !== g.deti[i].rozmer[k]));
      const vzd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      upravy = M.mapujUpravy(g, bod, n => n, (n, h) => {
        if (!jiny) return n;
        n.odhad = true;
        if (n.konce) {                                   // rovná hrana: délka i střed z konců
          n.delka = vzd(n.konce[0], n.konce[1]);
          n.stred = [0, 1, 2].map(i => (n.konce[0][i] + n.konce[1][i]) / 2);
          if (n.bod) n.bod = n.stred.slice();
        } else if (h.bod && vzd(h.bod, h.stred) > 1e-3) n.delka = h.delka * vzd(n.bod, n.stred) / vzd(h.bod, h.stred);     // oblouk: podle poloměru
        return n;
      });
      if (upravy.vypnuto && upravy.vypnuto.deti) upravy.vypnuto.deti = upravy.vypnuto.deti.map(x => ({ i: x.i, uzel: Object.assign({}, x.uzel, { poloha: x.uzel.poloha.map((p, i) => Math.round((p - c[i]) * 1e6) / 1e6) }) }));
      // odsazení stěn: základ skupiny je o hodnotu na každou stranu větší (stejně jako v M.odsadUzel)
      if (g.occt && g.occt.operace === 'odsazeni') zaklad.forEach((z, i) => { zaklad[i] = Math.max(0.01, Math.round((z + 2 * g.occt.hodnota / k0(i)) * 1e6) / 1e6); });
    }
    return M.normalizujUzel(Object.assign({}, g, upravy, {
      deti: deti.map(x => Object.assign({}, x, { poloha: x.poloha.map((p, i) => Math.round((p - c[i]) * 1e6) / 1e6) })),
      zaklad, rozmer: zaklad.map((z, i) => z * k[i]), poloha: g.poloha.map((p, i) => Math.round((p + d.getComponent(i)) * 1e6) / 1e6),
    }));
  };
  /** Úprava uzlu id kdekoli ve stromu (zmena = objekt nebo funkce uzel → změny); skupiny na cestě se přestaví.
      diryStoji = díry vedle uzlu i hrany a plochy úprav nad ním zůstanou, kde jsou (vypnutí a zapnutí kroku stavby není změna rozměru dílu). */
  M.upravVnorene = function (dok, id, zmena, { diryStoji = false } = {}) {
    let zmeneno = false;
    const projdi = (uzly, veSkupine) => {
      const i = uzly.findIndex(u => u.id === id);
      if (i >= 0) {
        const u = uzly[i], z = typeof zmena === 'function' ? zmena(u) : zmena;
        if (!z) return uzly;
        const n = M.normalizujUzel(Object.assign({}, u, z, { id: u.id }));
        if (JSON.stringify(n) === JSON.stringify(u)) return uzly;
        zmeneno = true;
        const out = uzly.slice(); out[i] = n;
        return veSkupine && !diryStoji ? M.dirySDilem(out, u, n) : out;
      }
      return uzly.map(u => {
        if (!u.deti) return u;
        const deti = projdi(u.deti, true);
        return deti === u.deti || deti.every((d, k) => d === u.deti[k]) ? u : M.prestavSkupinu(u, deti, undefined, diryStoji);
      });
    };
    const uzly = projdi(dok.uzly, false);
    return zmeneno ? Object.assign({}, dok, { uzly }) : dok;
  };
  /** Uzel natažený nebo zkrácený podél osy světa k tak, aby jeho obálka byla od–do: mění se délka (parametr dílu, výška
      vytažení, rozměr rovného tvaru), průřez a hlava díry zůstanou. null = takhle změnit nejde (šikmý, rotační…). */
  const DELKOVE = ['delka', 'vyska', 'hloubka', 'pruchod'];
  /** Tvar, který má podél místní osy j všechny vrcholy jen na obou koncích (hranol) – natažením se průřez nezmění. */
  function rovnyPodel(u, j) {
    const p = M.vrcholyUzlu(u);
    let m = 0;
    for (let i = j; i < p.length; i += 3) m = Math.max(m, Math.abs(p[i]));
    for (let i = j; i < p.length; i += 3) if (m - Math.abs(p[i]) > 1e-4 * m) return false;
    return true;
  }
  M.natahniUzel = function (u, k, od, doo) {
    const o = M.obalkaUzlu(u), o3 = [0, 1, 2], prirustek = (doo - od) - (o.max[k] - o.min[k]), r6 = x => Math.round(x * 1e6) / 1e6;
    const srovnej = n => {
      const p = M.obalkaUzlu(n), sedi = o3.every(i => Math.abs((p.max[i] - p.min[i]) - (i === k ? doo - od : o.max[i] - o.min[i])) < 1e-3);
      if (!sedi) return null;
      return M.normalizujUzel(Object.assign({}, n, { poloha: n.poloha.map((x, i) => r6(x + (i === k ? (od + doo) / 2 : (o.min[i] + o.max[i]) / 2) - (p.min[i] + p.max[i]) / 2)) }));
    };
    if (Math.abs(prirustek) < 1e-9) return srovnej(u);
    if (doo - od < 0.01) return null;
    const e = M.maticeUzlu(u).elements, osa = o3.find(j => { const v = [e[4 * j], e[4 * j + 1], e[4 * j + 2]]; return Math.abs(v[k]) > 0.9999 * Math.hypot(...v); });
    if (u.deti) return osa === undefined ? null : natahniSkupinu(u, k, osa, od, doo);
    if (osa === undefined) return natahniSikmy(u, k, od - o.min[k], doo - o.max[k]);
    const vzorec = klic => u.vzorce && u.vzorce[klic];
    if (M.maPrirozene(u)) {
      const mer = M.meritkoUzlu(u)[osa];
      for (const klic of DELKOVE) {
        if (typeof u.param[klic] !== 'number' || vzorec('param.' + klic) || vzorec('odv.' + klic)) continue;
        try { const n = srovnej(M.normalizujUzel(Object.assign({}, u, M.upravPrirozeny(u, { [klic]: r6(u.param[klic] + prirustek / mer) })))); if (n) return n; } catch (x) { /* jiný parametr */ }
      }
      return null;
    }
    if (!(u.druh === 'kvadr' || (osa === 2 && u.druh === 'valec') || rovnyPodel(u, osa)) || vzorec('rozmer.' + osa)) return null;
    return srovnej(M.normalizujUzel(Object.assign({}, u, { rozmer: u.rozmer.map((x, i) => i === osa ? r6(x + prirustek) : x) })));
  };
  /** Šikmá díra: natáhne se podél vlastní osy tak, že její konce se ve směru k posunou o dMin a dMax a osa zůstane
      na téže přímce. */
  function natahniSikmy(u, k, dMin, dMax) {
    const q = M.quatUzlu(u), osy = [0, 1, 2].map(j => new THREE.Vector3(+(j === 0), +(j === 1), +(j === 2)).applyQuaternion(q));
    // vodorovně narovnaná kopie: natahuje se v ose z, a výsledek se otočí zpět
    const rovny = M.normalizujUzel(Object.assign({}, u, { rotace: [0, 0, 0], poloha: [0, 0, 0] })), o = M.obalkaUzlu(rovny);
    for (const j of [2, 0, 1].sort((a, b) => Math.abs(osy[b].getComponent(k)) - Math.abs(osy[a].getComponent(k)))) {
      const c = osy[j].getComponent(k);
      if (Math.abs(c) < 0.25) continue;                     // skoro rovnoběžně se stěnou: délka by utekla
      const a = (c > 0 ? dMin : dMax) / c, b = (c > 0 ? dMax : dMin) / c, n = M.natahniUzel(rovny, j, o.min[j] + a, o.max[j] + b);
      if (!n) continue;
      const p = new THREE.Vector3(...n.poloha).applyQuaternion(q);
      return M.normalizujUzel(Object.assign({}, n, { rotace: u.rotace, poloha: u.poloha.map((x, i) => Math.round((x + p.getComponent(i)) * 1e6) / 1e6) }));
    }
    return null;
  }
  /** Seskupené díry: díly přes celou délku skupiny se natáhnou, díly u jednoho konce jdou s ním. */
  function natahniSkupinu(u, k, osa, od, doo) {
    if (u.occt || u.sitUprava || u.vypnuto || u.pole) return null;
    const o = M.obalkaUzlu(u), v = new THREE.Vector3(+(osa === 0), +(osa === 1), +(osa === 2)).applyQuaternion(M.quatUzlu(u)).getComponent(k) * (u.zrcadlo[osa] ? -1 : 1);
    const m = M.meritkoUzlu(u)[osa], a = (v > 0 ? od - o.min[k] : o.max[k] - doo) / m, b = (v > 0 ? doo - o.max[k] : o.min[k] - od) / m;
    const plne = u.deti.filter(d => d.role !== 'dira'), g = M.obalkaVice(plne.length ? plne : u.deti), tol = 0.05 * (g.max[osa] - g.min[osa]) + 1e-3;
    const deti = [];
    for (const d of u.deti) {
      const q = M.obalkaUzlu(d), dole = q.min[osa] < g.min[osa] + tol, nahore = q.max[osa] > g.max[osa] - tol;
      if (dole && nahore) { const n = M.natahniUzel(d, osa, q.min[osa] + a, q.max[osa] + b); if (!n) return null; deti.push(n); continue; }
      const x = dole ? a : nahore ? b : (a + b) / 2;
      deti.push(M.normalizujUzel(Object.assign({}, d, { poloha: d.poloha.map((c, i) => i === osa ? c + x : c) })));
    }
    const n = M.prestavSkupinu(u, deti), p = M.obalkaUzlu(n);
    return Math.abs(p.min[k] - od) < 1e-3 && Math.abs(p.max[k] - doo) < 1e-3 ? n : null;
  }
  /** Díry ve skupině (uzly) po změně dílu stary → novy: díra přes jednu stěnu dílu jde se stěnou (krabička se prodlouží
      o 20 mm → otvor pro konektor se posune o 10 mm a dál ji prořízne), díra přes obě protější stěny se o změnu
      prodlouží (deska zesílí → otvor zůstane průchozí). Skládaná díra (díra pro šroub + přístup k hlavě): natáhne se
      rovná část. Díry s vlastním vzorcem polohy zůstanou; popisky vede M.dilySPlochou. */
  M.dirySDilem = function (uzly, stary, novy) {
    if (stary.role === 'dira') return uzly;
    const a = M.obalkaUzlu(stary), b = M.obalkaUzlu(novy), tol = 1e-3, o3 = [0, 1, 2];
    const d = o3.map(k => [b.min[k] - a.min[k], b.max[k] - a.max[k]]);
    if (d.every(x => Math.abs(x[0]) < 1e-9 && Math.abs(x[1]) < 1e-9)) return uzly;
    const uDilu = o => o3.every(k => o.min[k] < a.max[k] + 1e-6 && o.max[k] > a.min[k] - 1e-6);
    const presMin = (o, k) => o.min[k] < a.min[k] + tol && o.max[k] > a.min[k] + tol, presMax = (o, k) => o.max[k] > a.max[k] - tol && o.min[k] < a.max[k] - tol;
    const obalky = new Map(uzly.map(u => [u, M.obalkaUzlu(u)])), diry = uzly.filter(u => u !== novy && u.role === 'dira' && u.druh !== 'popisek' && uDilu(obalky.get(u)));
    const plne = uzly.filter(u => u !== novy && u.role !== 'dira');
    const prekryv = (x, y, bez) => o3.every(i => x.min[i] < y.max[i] - (i === bez ? -tol : tol) && x.max[i] > y.min[i] + (i === bez ? -tol : tol));
    // složená průchozí díra: jedna část přes jednu stěnu, druhá přes protější, na ose na sebe navazují
    const slozena = (s, k, min) => diry.some(t => {
      if (t === s) return false;
      const x = obalky.get(s), y = obalky.get(t);
      return (min ? presMax(y, k) && !presMin(y, k) : presMin(y, k) && !presMax(y, k)) && prekryv(x, y, k)
        && o3.every(i => i === k || Math.abs(x.min[i] + x.max[i] - y.min[i] - y.max[i]) < 0.02);
    });
    return uzly.map(s => {
      if (!diry.includes(s)) return s;
      const pevna = k => s.vzorce && (s.vzorce['poloha.' + k] || (k === 2 && s.vzorce.spodek));
      let n = s;
      for (const k of o3) {
        const [dMin, dMax] = d[k], o = obalky.get(s);
        if (pevna(k) || (Math.abs(dMin) < 1e-9 && Math.abs(dMax) < 1e-9)) continue;
        const nMin = presMin(o, k), nMax = presMax(o, k);
        if (!nMin && !nMax) continue;
        let od = o.min[k] + dMin, doo = o.max[k] + dMax;
        const jen = nMin && nMax ? null : nMin ? dMin : dMax;
        if (jen === null || (s.druh === 'kolik' && slozena(s, k, nMin))) {
          // díra vede i jiným dílem: nezkracovat, ať ho dál prořízne
          if (plne.some(p => prekryv(o, obalky.get(p), -1))) { od = Math.min(od, o.min[k]); doo = Math.max(doo, o.max[k]); }
          const nat = Math.abs(od - o.min[k]) < 1e-9 && Math.abs(doo - o.max[k]) < 1e-9 ? n : M.natahniUzel(n, k, od, doo);
          if (nat) { n = nat; continue; }
          if (jen === null) continue;
        }
        if (Math.abs(jen) > 1e-9) n = M.normalizujUzel(Object.assign({}, n, { poloha: n.poloha.map((p, i) => i === k ? Math.round((p + jen) * 1e6) / 1e6 : p) }));
      }
      return n;
    });
  };
  /** Změna parametru klic = v u nezamčených uzlů ids a stejná změna sdíleného parametru u jejich protikusů
      (i ve skupinách); protikus nejvyšší úrovně, který by pak zasahoval do vybraného dílu, se odsune vedle
      (mezera 5 mm, jako při vložení). Vrací {dok, propojenych}. */
  M.dokSeZmenouParametru = function (dok, ids, klic, v, deska = null) {
    const zmen = (u, z) => M.maPrirozene(u) ? M.upravPrirozeny(u, z) : { param: Object.assign({}, u.param, z) };
    const volne = ids.filter(id => { const u = M.najdiVeStromu(dok, id); return u && !u.zamceno; });
    // přepnutí na vlastní průměr závitu: každý díl převezme průměr a stoupání své dosavadní normy (závit se nezmění)
    const naVlastni = klic === 'velikost' && v === 'vlastni' && M.udajeZavitu;
    const zmenaPro = u => {
      if (naVlastni && u.param && u.param.velikost !== 'vlastni' && 'prumer' in u.param) { const z = M.udajeZavitu(u.param); return { velikost: 'vlastni', prumer: z.d, stoupani: z.p }; }
      return { [klic]: v };
    };
    const prot = new Map();
    for (const [u, z] of M.propojeneZmeny(dok, volne, klic, v)) prot.set(u.id, [u, naVlastni ? zmenaPro(u) : z]);
    // překryvy před změnou (sestavený pár – matice na šroubu, víko na krabičce – se nemá rozhodit)
    const vrchol = (dd, id) => dd.uzly.find(x => x.id === id || (x.deti && vsechnyUzly(x.deti).some(y => y.id === id)));
    const prekryv3 = (a, b) => [0, 1, 2].every(i => a.min[i] < b.max[i] - 1e-6 && a.max[i] > b.min[i] + 1e-6);
    const predtim = new Set();
    for (const [u] of prot.values()) for (const id of volne) {
      const a = vrchol(dok, id), b = vrchol(dok, u.id);
      if (a && b && a.id !== b.id && prekryv3(M.obalkaUzlu(a), M.obalkaUzlu(b))) predtim.add(b.id);
    }
    let d = M.upravUzly(dok, volne, u => zmen(u, zmenaPro(u)));
    let zmenenych = 0;
    for (const [u, z] of prot.values()) { const d2 = M.upravVnorene(d, u.id, x => zmen(x, z)); if (d2 !== d) zmenenych++; d = d2; }
    // odsunout protikus (nebo jeho skupinu), se kterým se vybraný díl teď nově překrývá (šroub M24 vedle matice…)
    const posunute = new Set(), vybraneVrcholy = new Set(volne.map(id => (vrchol(d, id) || {}).id));
    for (const [u] of prot.values()) {
      const top = vrchol(d, u.id);
      if (!top || posunute.has(top.id) || predtim.has(top.id) || vybraneVrcholy.has(top.id) || !M.posunUzly) continue;
      for (const id of volne) {
        const su = vrchol(d, id);
        if (!su || su.id === top.id) continue;
        const a = M.obalkaUzlu(su), b = M.obalkaUzlu(top);
        if (!prekryv3(a, b)) continue;
        // vedle vybraného dílu: nejdřív na stranu, na které byl (v X), pak druhou, pak před / za (v Y) –
        // první možnost, kde zůstane celý na desce; nevejde-li se nikde, na původní stranu
        const vpravo = (b.min[0] + b.max[0]) >= (a.min[0] + a.max[0]);
        const vzadu = (b.min[1] + b.max[1]) >= (a.min[1] + a.max[1]);
        const xP = [a.max[0] + 5 - b.min[0], 0, 0], xL = [a.min[0] - 5 - b.max[0], 0, 0];
        const yP = [0, a.max[1] + 5 - b.min[1], 0], yL = [0, a.min[1] - 5 - b.max[1], 0];
        const moznosti = vpravo ? [xP, xL] : [xL, xP];
        moznosti.push(...(vzadu ? [yP, yL] : [yL, yP]));
        const naDesce = v => !deska || (b.min[0] + v[0] >= -deska.sirka / 2 - 1e-6 && b.max[0] + v[0] <= deska.sirka / 2 + 1e-6
          && b.min[1] + v[1] >= -deska.hloubka / 2 - 1e-6 && b.max[1] + v[1] <= deska.hloubka / 2 + 1e-6);
        d = M.posunUzly(d, [top.id], moznosti.find(naDesce) || moznosti[0]);
        posunute.add(top.id);
        break;
      }
    }
    return { dok: d, propojenych: zmenenych };
  };
  M.najdiVeStromu = (dok, id) => vsechnyUzly(dok.uzly).find(u => u.id === id) || null;

  /** Dokument s uzly ids propojenými (nová společná vazba) nebo rozpojenými (vazba null). */
  M.nastavVazbu = function (dok, ids, propojit) {
    const v = propojit ? 'v' + M.noveId() : null, mn = new Set(ids);
    return Object.assign({}, dok, { uzly: dok.uzly.map(u => {
      if (!mn.has(u.id)) return u;
      const k = Object.assign({}, u); if (v) k.vazba = v; else delete k.vazba;
      return k;
    }) });
  };

  // ------------------------------------------------------------ kvalita (počet segmentů oblých ploch)
  /** Úrovně kvality: násobek výchozího počtu segmentů tvaru (v mezích, které tvar dovolí). */
  M.KVALITY = [
    { id: 'hruba', nazev: 'Hrubá', kratce: 'Hrubá', nasobek: 0.5 },
    { id: 'stredni', nazev: 'Střední', kratce: 'Střední', nasobek: 1 },
    { id: 'jemna', nazev: 'Jemná', kratce: 'Jemná', nasobek: 2 },
    { id: 'max', nazev: 'Velmi jemná', kratce: 'Max', nasobek: 4 },
  ];
  /** Popis pole segmentů uzlu a výchozí hodnota, nebo null (kvádr bez zaoblení, síť, skupina…). */
  function poleSegmentu(u) {
    if (u.druh === 'skica') return { d: M.SKICA_PARAMETRY.find(q => q.klic === 'segmentu'), vych: M.SKICA_VYCHOZI.segmentu };
    const t = M.TVARY[u.druh] || (M.DILY && M.DILY[u.druh]);
    const d = t && t.parametry.find(q => q.klic === 'segmentu');
    if (!d) return null;
    if (u.druh === 'kvadr' && !(u.param && u.param.zaobleni > 0)) return null;      // ostré hrany: segmenty nic nedělají
    return { d, vych: t.param.segmentu };
  }
  /** Počet segmentů uzlu pro úroveň kvality (null = uzel kvalitu nemá). */
  M.segmentyKvality = function (u, kvalita) {
    const q = poleSegmentu(u), k = M.KVALITY.find(x => x.id === kvalita);
    if (!q || !k) return null;
    let v = q.vych * k.nasobek;
    if (q.d.krok >= 4) v = Math.round(v / 4) * 4;
    return M.omez(Math.round(v), q.d.min, q.d.max);
  };
  /** Úroveň kvality uzlu (u skupiny společná všem částem), 'vlastni' při jiném počtu, null bez segmentů. */
  M.kvalitaUzlu = function (u) {
    if (u.druh === 'skupina') {
      const k = [...new Set(u.deti.map(M.kvalitaUzlu).filter(Boolean))];
      return k.length === 1 ? k[0] : k.length ? 'vlastni' : null;
    }
    if (!poleSegmentu(u)) return null;
    // od nejjemnější: u tvaru s mezí 128 dají Jemná i Velmi jemná stejný počet – ukázat tu vyšší, kterou uživatel zvolil
    const hit = M.KVALITY.slice().reverse().find(k => M.segmentyKvality(u, k.id) === u.param.segmentu);
    return hit ? hit.id : 'vlastni';
  };
  /** Uzel s kvalitou (rekurzivně ve skupinách); bez segmentů beze změny (stejný objekt). */
  M.sKvalitou = function (u, kvalita) {
    if (u.druh === 'skupina') {
      const deti = u.deti.map(d => M.sKvalitou(d, kvalita));
      return deti.every((d, i) => d === u.deti[i]) ? u : M.normalizujUzel(Object.assign({}, u, { deti }));
    }
    const v = M.segmentyKvality(u, kvalita);
    if (v == null || v === u.param.segmentu) return u;
    if (M.maPrirozene(u)) return M.normalizujUzel(Object.assign({}, u, M.upravPrirozeny(u, { segmentu: v })));
    return M.normalizujUzel(Object.assign({}, u, { param: Object.assign({}, u.param, { segmentu: v }) }));
  };
  // díly, jejichž síť roste s druhou mocninou segmentů (šroubovice: segmenty po obvodu i podél závitu)
  const KVADRATICKE = new Set(['sroub', 'matice', 'zavitDira', 'sroubovice', 'sadaSroub', 'pruzina', 'koule', 'torus', 'polokoule', 'kapsle', 'cocka', 'paraboloid', 'vaza']);
  /** Odhad počtu trojúhelníků uzlu při kvalitě: tvary přesně (síť se postaví), ostatní poměrem segmentů
      ze stávajícího počtu ted (z výpočtu ve scéně; u skupiny průměrně). Bez segmentů vrací ted. */
  M.odhadTrojKvality = function (u, kvalita, ted) {
    if (u.druh === 'skupina') {
      const p = u.deti.map(d => { const a = poleSegmentu(d), n = a && M.segmentyKvality(d, kvalita); return a && n ? Math.pow(n / d.param.segmentu, KVADRATICKE.has(d.druh) ? 2 : 1) : 1; });
      return Math.round((ted || 0) * p.reduce((s, x) => s + x, 0) / Math.max(1, p.length));
    }
    const n = M.segmentyKvality(u, kvalita);
    if (n == null) return ted || 0;
    if (M.TVARY[u.druh]) { try { return M.sitTvaru(u.druh, u.rozmer, Object.assign({}, u.param, { segmentu: n })).idx.length / 3; } catch (e) { /* odhad poměrem */ } }
    return Math.round((ted || 0) * Math.pow(n / u.param.segmentu, KVADRATICKE.has(u.druh) ? 2 : 1));
  };

  /** Dokument s kvalitou uzlů ids (nejvyšší úroveň; skupiny včetně částí). */
  M.nastavKvalitu = function (dok, ids, kvalita) {
    const mn = new Set(ids);
    let zmena = false;
    const uzly = dok.uzly.map(u => {
      if (!mn.has(u.id) || u.zamceno) return u;
      const n = M.sKvalitou(u, kvalita);
      if (n !== u) zmena = true;
      return n;
    });
    return zmena ? Object.assign({}, dok, { uzly }) : dok;
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
