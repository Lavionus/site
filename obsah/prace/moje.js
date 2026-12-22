/* Volná místa – osobní data bez DOM: oblíbené a přihlášky, skryté nabídky a firmy, uložená hledání,
   „nové od minula“. Vše v localStorage webapp_prace_moje. V prohlížeči i Workeru PRACE_MOJE, v node module.exports. */
(function (koren) {
  'use strict';
  const J = typeof module !== 'undefined' && module.exports ? require('./jadro.js') : koren.PRACE_JADRO;
  const FAZE = [['', 'Zajímá mě'], ['odeslano', 'Odpověděl/a jsem'], ['pohovor', 'Pohovor'], ['nabidka', 'Dostal/a jsem nabídku'],
    ['odmitnuto', 'Odmítnuto'], ['vzdano', 'Už nechci']];
  const UZAVRENE = ['odmitnuto', 'vzdano'];
  const NAVSTEVA_MS = 4 * 3600000;   // po čtyřech hodinách pauzy začíná nová návštěva
  const MAX_HLEDANI = 30;

  const prazdne = () => ({ v: 1, oblibene: {}, skryte: {}, firmy: {}, hledani: [], hlidat: false });
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const txt = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
  const cas = x => (Number.isFinite(x) && x > 0 ? x : 0);

  /* Cokoli z úložiště nebo ze souboru → platná data (cizí a poškozené položky vypadnou). */
  function ocisti(d) {
    const ven = prazdne();
    d = obj(d);
    for (const [id, o] of Object.entries(obj(d.oblibene))) {
      if (!/^\d{1,15}$/.test(id)) continue;
      const x = obj(o), sn = obj(x.sn);
      ven.oblibene[id] = {
        kdy: cas(x.kdy), pozn: txt(x.pozn, 2000), faze: FAZE.some(f => f[0] === x.faze) ? x.faze : '',
        termin: /^\d{4}-\d\d-\d\d$/.test(x.termin) ? x.termin : '',
        sn: { nazev: txt(sn.nazev, 200), firma: txt(sn.firma, 200), misto: txt(sn.misto, 200), mzda: txt(sn.mzda, 60), ref: txt(sn.ref, 40) },
      };
    }
    for (const [id, k] of Object.entries(obj(d.skryte))) if (/^\d{1,15}$/.test(id)) ven.skryte[id] = cas(k);
    for (const [k, n] of Object.entries(obj(d.firmy))) if (k && typeof n === 'string') ven.firmy[k.slice(0, 200)] = n.slice(0, 200);
    if (Array.isArray(d.hledani)) {
      for (const h of d.hledani.slice(0, MAX_HLEDANI)) {
        const x = obj(h);
        if (typeof x.url !== 'string' || !x.nazev) continue;
        ven.hledani.push({ id: txt(x.id, 24) || 'h' + ven.hledani.length, nazev: txt(x.nazev, 80), url: x.url.slice(0, 1000), videno: cas(x.videno) });
      }
    }
    ven.hlidat = d.hlidat === true;
    return ven;
  }

  /* { predchozi, posledni } – predchozi = konec minulé návštěvy, od něj se počítají „nové“. */
  function navsteva(ulozena, ted) {
    const u = obj(ulozena), posledni = cas(u.posledni), predchozi = cas(u.predchozi);
    if (!posledni) return { predchozi: ted, posledni: ted };   // první návštěva: nic není „nové“, dokud něco nepřibude
    return ted - posledni > NAVSTEVA_MS ? { predchozi: posledni, posledni: ted } : { predchozi: predchozi || posledni, posledni: ted };
  }

  /* Osobní podklad pro J.filtruj. */
  function osobni(moje, poprve, od) {
    return {
      skryte: new Set(Object.keys(moje.skryte).map(Number)), firmy: new Set(Object.keys(moje.firmy)),
      oblibene: new Set(Object.keys(moje.oblibene).map(Number)),
      nove: m => (poprve[m.id] || 0) > od,
    };
  }

  /* Uložené hledání → nabídky, které od jeho posledního zobrazení přibyly. */
  function noveVHledani(h, mista, meta, moje, poprve, dnes) {
    const nove = mista.filter(m => (poprve[m.id] || 0) > h.videno);   // nových je málo – filtr pak běží jen nad nimi
    if (!nove.length) return [];
    return J.filtruj(nove, Object.assign(J.zUrl(h.url), { jen: '' }), meta, dnes, osobni(moje, poprve, h.videno));
  }

  /* Pro úvodní stránku (webapp_prace_souhrn). */
  function souhrn(mista, meta, moje, poprve, ted) {
    return { kdy: ted, hledani: moje.hledani.map(h => ({ nazev: h.nazev, url: h.url, pocet: noveVHledani(h, mista, meta, moje, poprve).length })).filter(h => h.pocet) };
  }

  /* Skryté nabídky, které z úřadu práce zmizely, není proč pamatovat (jen když máme celou sadu). */
  function uklid(moje, mista) {
    if (mista.length < 1000) return false;
    const jsou = new Set(mista.map(m => m.id));
    let zmena = false;
    for (const id in moje.skryte) if (!jsou.has(+id)) { delete moje.skryte[id]; zmena = true; }
    return zmena;
  }

  /* Sloučení se zálohou: nic se neztratí, u shodné nabídky platí záloha. */
  function sluc(a, b) {
    const x = ocisti(a), y = ocisti(b);
    const znam = new Set(x.hledani.map(h => h.url));
    return ocisti({ oblibene: Object.assign(x.oblibene, y.oblibene), skryte: Object.assign(x.skryte, y.skryte),
      firmy: Object.assign(x.firmy, y.firmy), hledani: x.hledani.concat(y.hledani.filter(h => !znam.has(h.url))), hlidat: x.hlidat || y.hlidat });
  }

  /* 1 nová nabídka / 3 nové nabídky / 12 nových nabídek */
  function slovy(n) {
    return J.kc(n) + (n === 1 ? ' nová nabídka' : n >= 2 && n <= 4 ? ' nové nabídky' : ' nových nabídek');
  }

  const api = { FAZE, UZAVRENE, MAX_HLEDANI, prazdne, ocisti, navsteva, osobni, noveVHledani, souhrn, uklid, sluc, slovy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else koren.PRACE_MOJE = api;
})(typeof self !== 'undefined' ? self : this);
