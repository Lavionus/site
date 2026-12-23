/* Kostra a svaly – logika bez DOM (čte ji i node): jména částí modelu, hledání, kvíz. */
const KOSTRA_JADRO = (() => {
  /* „Left biceps (2)“ → { klic: 'biceps', strana: 'vlevo' } */
  function rozeber(nazev) {   // části soustav: „n_med.0.l“
    const m = /^([a-z]+_\w+\.\d+)(\.[lr])?$/.exec(nazev); if (m) return { klic: m[1], strana: m[2] === '.l' ? 'vlevo' : m[2] ? 'vpravo' : '' };
    const s = nazev.toLowerCase(), strana = /\bleft\b/.test(s) ? 'vlevo' : /\bright\b/.test(s) ? 'vpravo' : '';
    return { klic: s.replace(/\(2\)|\b(left|right)\b/g, '').replace(/\s+/g, ' ').trim(), strana };
  }
  const bez = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /* hledá v českém i přeloženém názvu, latině a popiscích částí; shoda na začátku slova názvu má přednost */
  function hledej(D, dotaz, tr = x => x) {
    const slova = bez(dotaz).split(/\s+/).filter(Boolean); if (!slova.length) return [];
    const casti = {}; for (const [k, v] of Object.entries(D.casti)) (casti[v[0]] = casti[v[0]] || []).push(k, v[1] || '', v[1] ? tr(v[1]) : '');
    return D.pojmy.map(p => {
      const n = bez([p.cs, tr(p.cs), p.la].join(' ')), vse = n + ' ' + bez(casti[p.id].join(' '));
      if (!slova.every(s => vse.includes(s))) return null;
      return { p, b: slova.reduce((a, s) => a + ((' ' + bez(tr(p.cs))).includes(' ' + s) ? 5 : (' ' + n).includes(' ' + s) ? 3 : n.includes(s) ? 2 : 0) + (bez(tr(p.cs)).split(/[^\p{L}\d]+/u).some(w => w.startsWith(s) && w.length - s.length < 2) ? 1 : 0), 0) + p.zakl };
    }).filter(Boolean).sort((a, b) => b.b - a.b || a.p.cs.localeCompare(b.p.cs, 'cs')).map(x => x.p);
  }
  function zamichej(a, nah) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(nah() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  /* otázky kvízu: typ 'kost' | 'sval' | '' (obojí) | 'nerv' | 'mozek' | 'tepna' | 'zila' | 'organ', oblast '' = celé tělo, vse = i méně známé;
     NENAJIT = zvenku je zakrývá něco jiného, takže se nedají na modelu „najít“ klepnutím */
  const NEKVIZ = ['eye', 'ear', 'tl_fascia', 'linea_alba'];
  const NENAJIT = ['n_vest', 'n_opt', 'n_okohyb', 'n_koreny', 'n_pirif', 'b_insula', 'b_limbic', 'b_callosum', 'b_hippo', 'b_bazalni', 'b_thalamus', 'b_hypot', 'b_epifyza', 'b_plexus', 'b_bila', 'b_micha', 't_ocni', 'v_jatra', 'v_srdce', 'o_slezina', 'o_zlucnik', 'o_slinivka', 'o_prostata', 'o_nadledviny'];
  function vyber(D, { typ, oblast, vse, rezim }) { return D.pojmy.filter(p => (typ ? p.typ === typ : p.typ === 'sval' || p.typ === 'kost') && !(rezim === 'najdi' && NENAJIT.includes(p.id)) && (!oblast || p.o === oblast) && (vse || p.zakl) && !NEKVIZ.includes(p.id)); }
  function kviz(D, o, nah = Math.random) {
    return zamichej(vyber(D, o), nah).slice(0, o.pocet || 10).map(p => {
      const jine = zamichej(D.pojmy.filter(q => q.typ === p.typ && q.id !== p.id && !NEKVIZ.includes(q.id)), nah)
        .sort((a, b) => (b.o === p.o) - (a.o === p.o) || b.zakl - a.zakl).slice(0, 3);
      return { id: p.id, moznosti: zamichej([p, ...jine], nah).map(q => q.id) };
    });
  }
  const klicRekordu = o => [o.rezim, o.typ || 'vse', o.oblast || 'telo', o.vse ? 'vse' : 'zaklad'].join('|');
  function ocisti(d) {
    d = d && typeof d === 'object' ? d : {}; const r = {};
    for (const [k, v] of Object.entries(d.rekordy || {})) if (Number.isInteger(v) && v >= 0 && v <= 10) r[k] = v;
    return { rekordy: r, popisky: d.popisky !== false };
  }
  return { rozeber, bez, hledej, vyber, kviz, klicRekordu, ocisti };
})();
if (typeof module !== 'undefined') module.exports = KOSTRA_JADRO;
