// Mudry – jádro bez DOM: hledání, určení podle prstů, kvíz, časovač sestavy. Test: _test/mudry_test.js
const MUDRY_JADRO = (function () {
  const bez = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /** filtr = {text, sk, ruce, jen: Set}; preklad = funkce na text v jazyce rozhraní (hledá se v češtině i v překladu) */
  function hledej(polozky, filtr, preklad) {
    const t = preklad || (x => x);
    const slova = bez(filtr.text || '').split(/\s+/).filter(Boolean);
    return polozky.filter(m => {
      if (filtr.sk && m.sk !== filtr.sk) return false;
      if (filtr.pro && !(m.pro || []).includes(filtr.pro)) return false;
      if (filtr.ruce && m.ruce !== +filtr.ruce) return false;
      if (filtr.jen && !filtr.jen.has(m.id)) return false;
      if (!slova.length) return true;
      const texty = [m.nazev, m.vyznam, m.popis, m.tradice, ...(m.prinosy || [])];
      const kde = bez([m.iast, m.deva, m.jina || '', ...texty, ...texty.map(t)].join(' '));
      return slova.every(s => kde.includes(s));
    });
  }

  /** stav = 4 znaky N/T/O; vrací {presne, podobne} – podobné se liší právě jedním prstem */
  function podlePrstu(polozky, stav) {
    const rozdil = m => [...m.prsty].filter((z, i) => z !== stav[i]).length;
    const s = polozky.filter(m => m.prsty);
    return { presne: s.filter(m => rozdil(m) === 0), podobne: s.filter(m => rozdil(m) === 1) };
  }

  function zamichej(pole, nahoda) {
    const p = pole.slice();
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(nahoda() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    return p;
  }

  /** otázky kvízu; dvojice, které se podle obrázku nedají spolehlivě rozlišit, nejsou nikdy v jedné otázce */
  const ZAMENITELNE = [['abhaja', 'pataka'], ['apana', 'karana']];
  const zamenitelne = (a, b) => ZAMENITELNE.some(z => z.includes(a) && z.includes(b));
  function kviz(polozky, pocet, nahoda) {
    nahoda = nahoda || Math.random;
    return zamichej(polozky, nahoda).slice(0, pocet).map((m, i) => {
      const moznosti = [m];
      // aspoň část špatných odpovědí ze stejné skupiny, ať to není zadarmo
      const ostatni = zamichej(polozky.filter(x => x !== m), nahoda).sort((a, b) => (b.sk === m.sk) - (a.sk === m.sk));
      for (const x of [...ostatni.slice(0, 2), ...zamichej(ostatni.slice(2), nahoda)])
        if (moznosti.length < 4 && !moznosti.some(y => zamenitelne(x.id, y.id))) moznosti.push(x);
      return { spravne: m.id, typ: i % 2 ? 'obrazky' : 'nazvy', moznosti: zamichej(moznosti, nahoda).map(x => x.id) };
    });
  }

  /** kde se sestava nachází po `ms` milisekundách: {krok, zbyva, celkem} nebo {hotovo: true} */
  function poloha(kroky, ms) {
    let od = 0;
    for (let i = 0; i < kroky.length; i++) {
      const d = kroky[i][1] * 60000;
      if (ms < od + d) return { krok: i, zbyva: od + d - ms, celkem: d, hotovo: false };
      od += d;
    }
    return { krok: kroky.length - 1, zbyva: 0, celkem: 1, hotovo: true };
  }
  const zacatek = (kroky, i) => kroky.slice(0, i).reduce((a, k) => a + k[1] * 60000, 0);
  const mmss = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /** vedený dech: nádech 4 s, výdech 6 s (6 dechů za minutu) */
  const NADECH = 4000, VYDECH = 6000;
  const dech = ms => { const f = ms % (NADECH + VYDECH); return f < NADECH ? 'nadech' : 'vydech'; };

  const den = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  /** posledních 7 dní včetně dneška: [{datum: Date, minut}] */
  function tyden(historie, dnes) {
    return [6, 5, 4, 3, 2, 1, 0].map(k => { const d = new Date(dnes.getFullYear(), dnes.getMonth(), dnes.getDate() - k); return { datum: d, minut: historie[den(d)] || 0 }; });
  }

  /** uložená data z localStorage – cokoli vadného zahodit */
  function ocisti(d, polozky) {
    const zna = new Set(polozky.map(m => m.id)); d = d && typeof d === 'object' ? d : {};
    const pole = x => Array.isArray(x) ? x : [];
    return {
      oblibene: [...new Set(pole(d.oblibene).filter(x => zna.has(x)))],
      sestava: pole(d.sestava).filter(k => Array.isArray(k) && zna.has(k[0]) && k[1] >= 1 && k[1] <= 60).map(k => [k[0], Math.round(k[1])]),
      zvuk: d.zvuk !== false,
      dech: d.dech !== false,
      historie: Object.fromEntries(Object.entries(d.historie && typeof d.historie === 'object' ? d.historie : {})
        .filter(([k, m]) => /^\d{4}-\d\d-\d\d$/.test(k) && m > 0 && m <= 1440).sort().slice(-60).map(([k, m]) => [k, Math.round(m)])),
      rekord: d.rekord >= 0 && d.rekord <= 10 ? Math.round(d.rekord) : 0
    };
  }
  return { hledej, podlePrstu, kviz, zamenitelne, poloha, zacatek, mmss, dech, den, tyden, ocisti, bez };
})();
if (typeof module !== 'undefined') module.exports = MUDRY_JADRO;
