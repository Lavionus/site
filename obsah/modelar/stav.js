/* Modelář 3D – stav aplikace: dokument, výběr, historie, rovina (bez DOM, jde v node).
   Všechny změny dokumentu jdou přes M.zmenDokument, výběr přes M.nastavVyber.
   Tažení (úchyty, posun) běží jako „úprava“: M.zacniUpravu() → dočasné
   změny bez historie → M.dokonciUpravu(popis) zapíše jediný krok,
   M.zrusUpravu() (Esc) vrátí stav před tažením.
   Události: 'dokument' {dok, popis}, 'vyber', 'historie', 'rovina'. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';

  /** Náhledy pod myší (zarovnání, zrcadlení): před klávesovým příkazem se zruší. */
  const nahledy = [];
  M.registrujNahled = f => nahledy.push(f);
  M.zrusNahledy = () => { for (const f of nahledy) f(); return !M.app.uprava; };
  M.app = { dok: M.novyDokument(), vyber: [], uprava: null, rovina: null, schranka: null, duplikace: null, pivot: null };
  M.historie = M.vytvorHistorii(500);
  M.historie.zapis({ dok: M.app.dok, vyber: [], popis: '' });

  /** Před zápisem do historie: ručně změněné hodnoty ruší svůj vzorec (jadro/promenne.js), kopie dostanou jen platné vzorce. */
  function bezNeplatnychVzorcu(dok) {
    const z = M.historie.zaznamy[M.historie.index];
    if (!z || !M.srovnejVzorce) return dok;
    const r = M.srovnejVzorce(z.dok, dok);
    if (r.zruseno && typeof Dialog !== 'undefined') Dialog.info('Hodnota změněná ručně už nesleduje proměnné – její vzorec se zrušil (Zpět ho vrátí).');
    return r.dok;
  }

  /** Nastaví nový dokument (neměnný objekt). volby.docasne = bez zápisu do historie
      (tažení), volby.sloucit = klíč pro slučování opakovaných akcí (šipky). */
  M.zmenDokument = function (dok, popis = '', volby = {}) {
    if (dok === M.app.dok) return false;
    // přichycené poznámky: s tělesem jedou, při obalení / seskupení / smazání zůstanou na místě
    if (M.srovnejPoznamky && M.app.dok) dok = M.srovnejPoznamky(M.app.dok, dok);
    if (!volby.nahraditPosledni && !volby.docasne && !M.app.uprava && !volby.bezHistorie) dok = bezNeplatnychVzorcu(dok);
    M.app.dok = dok;
    const ids = new Set(dok.uzly.map(u => u.id));
    const vyber = M.app.vyber.filter(id => ids.has(id));
    if (volby.nahraditPosledni && !M.app.uprava) {
      // dopočet k poslední akci: bez nového kroku historie
      M.historie.nahradAktualni(dok);
    } else if (!volby.docasne && !M.app.uprava && !volby.bezHistorie) {
      // M.sloucitDalsi: jednorázový klíč slučování pro další změnu (šipky a barva v inspektoru)
      // slučovat jen opakování na týchž tělesech (šipky na krychli a pak na válci = dva kroky Zpět)
      const sloucit = volby.sloucit || M.sloucitDalsi || null;
      M.historie.zapis({ dok, vyber, popis }, sloucit ? sloucit + '|' + vyber.join(',') : null);
      M.sloucitDalsi = null;
      M.vysli('historie', M.historie);
    }
    M.vysli('dokument', { dok, popis, docasne: !!(volby.docasne || M.app.uprava) });
    if (vyber.length !== M.app.vyber.length) M.nastavVyber(vyber);
    return true;
  };

  // ------------------------------------------------------------ úpravy tažením
  M.zacniUpravu = function () {
    M.app.uprava = { zaklad: M.app.dok, vyber: M.app.vyber.slice() };
    return M.app.uprava.zaklad;
  };
  M.dokonciUpravu = function (popis) {
    const u = M.app.uprava;
    if (!u) return;
    M.app.uprava = null;
    if (M.app.dok !== u.zaklad) {
      M.app.dok = bezNeplatnychVzorcu(M.app.dok);
      M.historie.zapis({ dok: M.app.dok, vyber: M.app.vyber.slice(), popis });
      M.vysli('historie', M.historie);
      M.vysli('dokument', { dok: M.app.dok, popis, docasne: false });
    }
  };
  M.zrusUpravu = function () {
    const u = M.app.uprava;
    if (!u) return;
    M.app.uprava = null;
    M.app.dok = u.zaklad;
    M.vysli('dokument', { dok: u.zaklad, popis: 'Zrušeno', docasne: false });
    M.nastavVyber(u.vyber);
  };

  // ------------------------------------------------------------ zpět / znovu
  function obnovZaznam(z) {
    if (!z) return false;
    M.app.dok = z.dok;
    M.vysli('dokument', { dok: z.dok, popis: 'Historie', docasne: false });
    M.app.vyber = [];
    M.nastavVyber(z.vyber);
    M.app.duplikace = null;
    M.vysli('historie', M.historie);
    return true;
  }
  // náhled pod myší se před Zpět/Znovu zruší (jinak by Ctrl+Z potichu nic neudělal)
  const bezNahledu = () => { if (M.app.uprava && M.zrusNahledy) M.zrusNahledy(); return !M.app.uprava; };
  M.zpet = () => bezNahledu() && obnovZaznam(M.historie.zpet());
  M.znovu = () => bezNahledu() && obnovZaznam(M.historie.znovu());
  M.skocVHistorii = i => !M.app.uprava && obnovZaznam(M.historie.skoc(i));

  // ------------------------------------------------------------ výběr
  M.nastavVyber = function (ids) {
    // uvnitř otevřené skupiny jdou vybrat jen její díly (tělesa mimo jsou zešedlá)
    const venku = M.venkuSkupiny(M.app.dok);
    const existuji = new Set(M.app.dok.uzly.filter(u => !u.skryto && !venku.has(u.id)).map(u => u.id));
    const novy = [...new Set(ids)].filter(id => existuji.has(id));
    if (novy.length === M.app.vyber.length && novy.every((id, i) => id === M.app.vyber[i])) return;
    M.app.vyber = novy;
    if (!M.app.uprava) M.historie.nastavVyber(novy);
    // opakování Ctrl+D platí jen, dokud jsou vybrané právě poslední kopie
    const d = M.app.duplikace;
    if (d && !(d.kopie.length === novy.length && d.kopie.every(id => novy.includes(id)))) M.app.duplikace = null;
    M.vysli('vyber', novy);
  };
  M.prepniVyber = function (id) {
    const v = M.app.vyber;
    M.nastavVyber(v.includes(id) ? v.filter(x => x !== id) : v.concat(id));
  };
  M.vybraneUzly = () => M.app.vyber.map(id => M.najdiUzel(M.app.dok, id)).filter(Boolean);
  M.vybraneVolne = () => M.vybraneUzly().filter(u => !u.zamceno);

  // ------------------------------------------------------------ pracovní rovina
  M.rovina = () => M.app.rovina || M.ROVINA_DESKY;
  M.nastavRovinu = function (r) {
    M.app.rovina = r;
    M.vysli('rovina', M.rovina());
  };

  // ------------------------------------------------------------ akce
  /** Přidá nový tvar a vybere ho. */
  M.pridejTvar = function (druh, prepis = {}) {
    // sada šroub + matice = dva samostatné objekty se sladěnou vůlí
    const kv = M.kvalitaNovych ? M.kvalitaNovych() : 'stredni';
    const sKv = u => kv === 'stredni' || (prepis.param && 'segmentu' in prepis.param) ? u : M.sKvalitou(u, kv);
    const DVOJICE = { sadaSroub: [M.uzlySadySroubu, 'Přidat šroub a matici'], krabiceSVikem: [M.uzlyKrabice, 'Přidat krabičku s víkem'], zapadka: [M.uzlyZapadky, 'Přidat západku s okénkem'] };
    if (DVOJICE[druh] && DVOJICE[druh][0]) {
      const vlastniVule = prepis.param && 'vule' in prepis.param;
      const uzly = DVOJICE[druh][0](prepis, M.app.dok).map(sKv).map(u => M.sMojiVuli && !vlastniVule ? M.sMojiVuli(u) : u);
      M.zmenDokument(M.pridejUzly(M.app.dok, uzly), DVOJICE[druh][1]);
      M.nastavVyber(uzly.map(u => u.id));
      return uzly[0];
    }
    let u = sKv(M.novyUzel(druh, prepis, M.app.dok));
    if (M.sMojiVuli && !(prepis.param && ('vule' in prepis.param || 'odsazeni' in prepis.param))) u = M.sMojiVuli(u);
    M.zmenDokument(M.pridejUzly(M.app.dok, [u]), 'Přidat ' + u.nazev);
    M.nastavVyber([u.id]);
    return u;
  };

  /** Kvalita oblých ploch vybraných těles (i částí skupin) – jeden krok historie. */
  M.nastavKvalituVybranych = function (kvalita) {
    const k = M.KVALITY.find(x => x.id === kvalita);
    if (!k) return false;
    const dok = M.nastavKvalitu(M.app.dok, M.app.vyber, kvalita);
    if (dok === M.app.dok) return false;
    M.zmenDokument(dok, 'Kvalita: ' + k.nazev.toLowerCase());
    return true;
  };

  /* Předvolby prohlížeče (moje vůle, kvalita nových těles): localStorage, a když není (soukromé okno,
     zakázané úložiště), aspoň v paměti do zavření stránky – volba se nesmí tiše ztratit. Starší klíče
     s tečkou (modelar.vule) se převezmou. */
  const pametPredvoleb = {};
  function predvolba(klic, stary, nova) {
    try {
      if (nova === null) localStorage.removeItem(klic);
      else if (nova !== undefined) localStorage.setItem(klic, String(nova));
      let v = localStorage.getItem(klic);
      if (v == null && stary) { v = localStorage.getItem(stary); if (v != null) { localStorage.setItem(klic, v); localStorage.removeItem(stary); } }
      if (nova !== undefined) delete pametPredvoleb[klic];
      return v;
    } catch (e) {
      if (nova === null) delete pametPredvoleb[klic];
      else if (nova !== undefined) pametPredvoleb[klic] = String(nova);
      return klic in pametPredvoleb ? pametPredvoleb[klic] : null;
    }
  }
  /** Ukládá se předvolba trvale (localStorage funguje)? */
  M.predvolbyTrvale = function () { try { localStorage.setItem('modelar_test', '1'); localStorage.removeItem('modelar_test'); return true; } catch (e) { return false; } };

  /** Moje vůle pro tisk (radiální, mm; z kalibrační destičky); null = výchozí vůle dílů. */
  M.mojeVule = function (nova) {
    const v = parseFloat(predvolba('modelar_vule', 'modelar.vule', nova));
    return v >= 0 && v <= 2 ? v : null;
  };
  M.sMojiVuli = u => { const v = M.mojeVule(); return v == null ? u : M.sVuli(u, v); };

  /** Kvalita nově vkládaných těles ('stredni' = výchozí tvarů). */
  M.kvalitaNovych = function (nova) {
    const v = predvolba('modelar_kvalitaNovych', 'modelar.kvalitaNovych', nova);
    return M.KVALITY.some(k => k.id === v) ? v : 'stredni';
  };

  /** Dokument bez nepotvrzeného náhledu (rozdělané pole, zarovnání…): pro uložení do souboru, export a výkres. */
  M.potvrzenyDok = () => M.app.uprava && M.app.uprava.zaklad ? M.app.uprava.zaklad : M.app.dok;

  /** Smaže vybrané (zamčené zůstanou). */
  M.smazVybrane = function () {
    const ids = M.vybraneVolne().map(u => u.id);
    if (!ids.length) return 0;
    M.zmenDokument(M.odeberUzly(M.app.dok, ids), 'Smazat');
    return ids.length;
  };

  /** Úprava uzlů s ohledem na zámek (zamčeným jde měnit jen zámek a viditelnost). */
  M.upravVybrane = function (zmena, popis = 'Upravit', ids = M.app.vyber, volby = {}) {
    // náhled pod myší (zarovnání, zrcadlení) zrušit – jinak by se úprava zapsala jen dočasně a s náhledem zmizela
    if (M.app.uprava && M.zrusNahledy) M.zrusNahledy();
    const dok = M.app.dok;
    const povol = ids.filter(id => {
      const u = M.najdiUzel(dok, id);
      if (!u) return false;
      if (!u.zamceno) return true;
      const z = typeof zmena === 'function' ? null : zmena;
      return z && Object.keys(z).every(k => k === 'zamceno' || k === 'skryto');
    });
    const novy = M.upravUzly(dok, povol, zmena);
    M.zmenDokument(novy, popis, volby);
    // skrytý uzel nemůže zůstat vybraný
    const skryte = new Set(novy.uzly.filter(u => u.skryto).map(u => u.id));
    if (M.app.vyber.some(id => skryte.has(id))) M.nastavVyber(M.app.vyber.filter(id => !skryte.has(id)));
    return novy !== dok;
  };

  /** Funkce dok → dok nad vybranými (transformace z jadro/transformace.js). */
  M.provedNaVybranych = function (fn, popis, volby = {}) {
    const ids = M.app.vyber.slice();
    if (!ids.length) return false;
    return M.zmenDokument(fn(M.app.dok, ids), popis, volby);
  };

  /** Ctrl+D: duplikát na místě; po posunu/otočení kopie další Ctrl+D zopakuje krok. */
  M.duplikuj = function () {
    const ids = M.app.vyber.slice();
    if (!ids.length) return [];
    const d = M.app.duplikace;
    const opakovat = d && d.kopie.length === ids.length && d.kopie.every(id => ids.includes(id))
      && M.app.dok.uzly.some(u => u.id === d.zdroje[0]);
    const r = opakovat ? M.opakujDuplikaci(M.app.dok, d.zdroje, d.kopie) : M.duplikujUzly(M.app.dok, ids);
    M.zmenDokument(r.dok, 'Duplikovat');
    const zdroje = opakovat ? d.kopie : ids;
    M.nastavVyber(r.kopie);
    M.app.duplikace = { zdroje, kopie: r.kopie };
    return r.kopie;
  };

  // ------------------------------------------------------------ skupiny
  /** Ctrl+G: seskupí vybraná (aspoň 2 nezamčená) tělesa a vybere skupinu. */
  M.seskupVybrane = function () {
    // šroubovice (či jiné těleso) celé uvnitř díry téže skupiny: díra by ji odečetla – poradit postup
    const vyb = M.vybraneVolne(), diry = vyb.filter(u => u.role === 'dira').map(u => M.obalkaUzlu(u));
    const pohlcene = vyb.filter(u => u.role !== 'dira' && diry.some(o => { const a = M.obalkaUzlu(u); return [0, 1, 2].every(k => a.min[k] >= o.min[k] - 0.05 && a.max[k] <= o.max[k] + 0.05); }));
    const r = M.seskupUzly(M.app.dok, M.app.vyber);
    if (!r.id) return null;
    if (pohlcene.length && typeof Dialog !== 'undefined') Dialog.info(`${pohlcene.map(u => '„' + u.nazev + '“').join(', ')} leží celé v díře téže skupiny – díra ho odečte. Šroubovici (vložku) dej do díry až potom: nejdřív seskup těleso s dírou, pak k výsledku přidej šroubovici a seskup znovu (Ctrl+Z vrátí).`);
    M.zmenDokument(r.dok, 'Seskupit');
    M.nastavVyber([r.id]);
    return r.id;
  };
  /** Ctrl+Shift+G: rozdělí vybrané skupiny a vybere jejich části. */
  M.rozdelVybrane = function () {
    const r = M.rozdelSkupiny(M.app.dok, M.app.vyber);
    if (!r.ids.length) return [];
    M.zmenDokument(r.dok, 'Zrušit seskupení');
    M.nastavVyber(r.ids);
    return r.ids;
  };

  // ------------------------------------------------------------ úprava uvnitř skupiny
  /** Otevře skupinu k úpravě dílů (dvojklik). vyber = id dílu, který se má hned vybrat. Vrací true / false. */
  M.otevriSkupinu = function (id, vyber = null) {
    if (M.app.uprava && M.zrusNahledy) M.zrusNahledy();
    if (M.app.uprava) return false;
    const proc = M.procNejdeOtevrit(M.app.dok, id);
    if (proc) { if (typeof Dialog !== 'undefined') Dialog.info(proc); return false; }
    // rozdělaný režim klikání končí; panely počítající s celým modelem (tisk, sestava – drží id skupiny) se zavřou
    if (M.app.rezim && M.nastavRezim) M.nastavRezim(null);
    if (M.zavriPanely) M.zavriPanely(['oknoTisk', 'oknoSestavy']);
    const g = M.najdiUzel(M.app.dok, id);
    const dok = M.dokOtevriSkupinu(M.app.dok, id);
    if (!dok) return false;
    M.zmenDokument(dok, `Otevřít skupinu „${g.nazev}“`);
    M.nastavVyber(vyber && dok.uzly.some(u => u.id === vyber) ? [vyber] : []);
    return true;
  };
  /** Zavře otevřenou skupinu (Hotovo, Esc bez výběru) a vybere ji. vse = zavřít i nadřazené (výběr se zruší;
      s vybrat = true zůstane vybraná nejvyšší z nich). Vrací true / false. */
  M.zavriSkupinu = function (vse = false, vybrat = false) {
    if (!M.app.dok.uvnitr) return false;
    if (M.app.uprava && M.zrusNahledy) M.zrusNahledy();
    if (M.app.uprava) return false;
    if (M.app.rezim && M.nastavRezim) M.nastavRezim(null);
    const g = M.app.dok.uvnitr.skupina, horni = M.cestaSkupin(M.app.dok)[0].id;
    const dok = vse ? M.dokZavreny(M.app.dok) : M.dokZavriSkupinu(M.app.dok);
    // zavřít vše: vnitřní skupina je po zavření uvnitř vnější, ne nahoře
    const zustala = !!M.najdiVeStromu(dok, g.id);
    const vzorcu = M.pocetVzorcuPolohy(M.uzlyUvnitr(M.app.dok));
    M.zmenDokument(dok, zustala ? `Zavřít skupinu „${g.nazev}“` : `Zavřít skupinu „${g.nazev}“ (bez dílů – odstraněna)`);
    M.nastavVyber(vse ? (vybrat && dok.uzly.some(u => u.id === horni) ? [horni] : []) : zustala ? [g.id] : []);
    // vzorec polohy zadaný dílu při úpravě platil ve světě; ve skupině se poloha počítá od jejího středu
    const gz = M.najdiVeStromu(dok, g.id);
    if (vzorcu && gz && typeof Dialog !== 'undefined' && M.pocetVzorcuPolohy(gz.deti) < vzorcu)
      Dialog.info('Vzorce polohy a natočení u dílů skupiny přestaly platit – ve skupině se poloha počítá od jejího středu. Hodnoty zůstaly, jak byly.');
    return true;
  };
  /** Otevře skupiny po cestě k vnořenému dílu id a vybere ho (klik na díl ve stromu objektů). */
  M.otevriKDilu = function (id) {
    const cesta = M.cestaKUzlu(M.app.dok, id);
    if (!cesta) return false;
    // napřed ověřit celou cestu (zamčená, skrytá nebo parametrická skupina po cestě): jinak by vnější zůstaly otevřené
    for (const gid of cesta) {
      const g = M.najdiVeStromu(M.app.dok, gid), proc = g ? M.procNejdeOtevrit({ uzly: [g] }, gid) : 'To není skupina.';
      if (proc) { if (typeof Dialog !== 'undefined') Dialog.info(proc); return false; }
    }
    for (const gid of cesta) if (!M.otevriSkupinu(gid)) return false;
    M.nastavVyber([id]);
    return true;
  };

  // ------------------------------------------------------------ schránka (jen uvnitř aplikace)
  M.kopiruj = function () {
    const uzly = M.vybraneUzly();
    if (!uzly.length) return 0;
    M.app.schranka = { uzly: JSON.parse(JSON.stringify(uzly)), vlozeno: 0 };
    return uzly.length;
  };
  /** Vloží kopii schránky posunutou o `posun` mm doprava a dopředu za každé vložení. */
  M.vloz = function (posun = 10) {
    const s = M.app.schranka;
    if (!s) return [];
    s.vlozeno++;
    const nove = [];
    const kopie = M.kopieSVazbami(s.uzly);
    for (const [i, u] of s.uzly.entries()) nove.push(M.normalizujUzel(Object.assign(kopie[i], {
      zamceno: false, skryto: false,
      nazev: M.nazevKopie({ uzly: M.app.dok.uzly.concat(nove) }, u),
      poloha: [u.poloha[0] + posun * s.vlozeno, u.poloha[1] - posun * s.vlozeno, u.poloha[2]],
    })));
    M.zmenDokument(M.pridejUzly(M.app.dok, nove), 'Vložit');
    M.nastavVyber(nove.map(u => u.id));
    return nove.map(u => u.id);
  };

  /** Otevře dokument (načtený projekt) s čistou historií a prázdným výběrem. */
  M.otevriDokument = function (dok) {
    // jiný projekt: žádný režim klikání ani bod otáčení z předchozího
    if (M.app.rezim && M.nastavRezim) M.nastavRezim(null);
    M.app.pivot = null;
    M.app.uprava = null;
    M.app.izolace = null;
    M.app.dok = dok;
    M.app.vyber = [];
    M.app.duplikace = null;
    M.historie.vymaz({ dok, vyber: [], popis: '' });
    M.vysli('dokument', { dok, popis: 'Otevřít', docasne: false });
    M.vysli('vyber', []);
    M.vysli('historie', M.historie);
  };

  /** Nový prázdný dokument (a vyčištěná historie). */
  M.novyProjekt = () => M.otevriDokument(M.novyDokument());

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
