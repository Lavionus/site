/* ============================================================
   stopy_zvirat/znameni.js – další pobytová znamení: vlastní kresby (SVG řetězce) a popisy (bez DOM)
   ZNAMENI = [{sekce, uvod?, polozky: [{id, nazev, druhy: [id], svg, text, zd: [zdroje]}]}]
   TRUS = [[id, tvar, délka mm, tloušťka mm, popisek]] – siluety ve společném měřítku
   ============================================================ */
(function () {
  'use strict';
  const n = x => Math.round(x * 10) / 10;
  // malý generátor se semínkem, aby kresby vypadaly pokaždé stejně
  const nahoda = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const svg = (vnitrek, w = 160, h = 190) => `<svg viewBox="0 0 ${w} ${h}" class="zn" role="img" aria-hidden="true">${vnitrek}</svg>`;

  /* ---------- šišky ---------- */
  function siska(druh) {
    const r = nahoda(druh === 'veverka' ? 11 : druh === 'mysice' ? 23 : 37), V = [];
    if (druh === 'mysice') {   // hladce ohlodané vřeteno, na špičce pár šupin
      V.push('<path d="M73 172 Q70 110 74 42 L86 42 Q90 110 87 172 Q80 178 73 172Z" fill="#b98d55" stroke="#5d3f1e" stroke-width="1.4"/>');
      for (let y = 50; y < 170; y += 7) for (let x = -1; x <= 1; x++) V.push(`<ellipse cx="${n(80 + x * 5 + (y / 7 % 2 ? 2 : 0))}" cy="${y}" rx="1.7" ry="1.2" fill="#7d5629"/>`);
      for (let i = 0; i < 9; i++) { const k = i % 3, y = 40 - (i / 3 | 0) * 8; V.push(`<path d="M${74 + k * 6} ${y + 6} q-6 -10 2 -16 q8 6 3 16z" fill="#9a6a36" stroke="#5d3f1e"/>`); }
    } else if (druh === 'veverka') {   // roztřepené vřeteno, nahoře chomáč šupin
      V.push('<path d="M72 174 Q68 110 73 52 L87 52 Q92 110 88 174 Q80 180 72 174Z" fill="#b98d55" stroke="#5d3f1e" stroke-width="1.4"/>');
      for (let y = 56; y < 172; y += 5) for (const s of [-1, 1]) { const l = 7 + r() * 13, u = (r() - 0.35) * 9; V.push(`<path d="M${80 + s * 6} ${n(y)} l${n(s * l)} ${n(-u)} M${80 + s * 6} ${n(y + 1.5)} l${n(s * l * 0.7)} ${n(-u + 5)}" stroke="#7d5629" stroke-width="${n(1 + r())}" fill="none"/>`); }
      for (let i = 0; i < 18; i++) { const x = 80 + (r() - 0.5) * 28, y = 50 - (i / 18) * 32, s = x < 80 ? -1 : 1; V.push(`<path d="M80 ${n(y + 12)} Q${n(x + s * 5)} ${n(y + 5)} ${n(x + s * 8)} ${n(y - 6)} Q${n(x - s * 2)} ${n(y - 8)} 80 ${n(y + 2)}Z" fill="#a87640" stroke="#5d3f1e"/>`); }
    } else {   // strakapoud: šupiny zůstaly, ale trčí a jsou rozštěpené
      V.push('<path d="M66 172 Q50 110 68 36 Q80 18 92 36 Q110 110 94 172 Q80 182 66 172Z" fill="#8a5e2e" stroke="#5d3f1e" stroke-width="1.4"/>');
      for (let y = 164; y > 26; y -= 13) { const w = 14 + 18 * Math.sin(Math.PI * (178 - y) / 175); for (let k = -2; k <= 2; k++) { const x = 80 + k * w / 2.1, u = k * 14 + (r() - 0.5) * 60, s = 11 + r() * 5; V.push(`<g transform="translate(${n(x)} ${y}) rotate(${n(u)})"><path d="M-6 4 Q-8 -8 -3 ${n(-s)} L0 -7 L4 ${n(-s + 2)} Q8 -7 6 4Z" fill="${k % 2 ? '#b07d45' : '#9a6a36'}" stroke="#4e3417" stroke-width="1"/></g>`); } }
    }
    return svg(V.join(''));
  }

  /* ---------- lískové oříšky ---------- */
  const SKO = 'M50 14 Q86 20 88 58 Q86 92 50 96 Q14 92 12 58 Q14 20 50 14Z';
  const skorapka = () => `<path d="${SKO}" fill="#b9793b" stroke="#5d3815" stroke-width="1.6"/><path d="M24 66 Q22 36 44 20 M36 88 Q30 60 40 24 M76 66 Q78 38 58 20 M64 88 Q70 60 60 26" stroke="#935a26" stroke-width="1.2" fill="none"/><path d="M20 80 Q50 98 80 80 Q70 95 50 96 Q30 95 20 80Z" fill="#d8b88a"/>`;
  function orisek(druh) {
    if (druh === 'veverka') return svg(`<g transform="translate(0 8)"><path d="M46 14 Q12 20 11 58 Q12 90 46 96 L44 70 L49 50 L43 32Z" fill="#b9793b" stroke="#5d3815" stroke-width="1.6"/><path d="M43 24 Q22 30 21 58 Q22 82 42 88 L40 68 L44 50 L39 34Z" fill="#ecd3a6"/><g transform="translate(8 0)"><path d="M54 14 L49 34 L56 52 L50 72 L54 96 Q88 90 89 58 Q88 20 54 14Z" fill="#b9793b" stroke="#5d3815" stroke-width="1.6"/><path d="M58 24 L54 36 L60 52 L55 70 L58 88 Q80 82 80 58 Q80 30 58 24Z" fill="#ecd3a6"/></g></g>`, 108, 112);
    let d = '';
    if (druh === 'mysice') { const r = nahoda(5), B = []; for (let i = 0; i < 26; i++) { const u = 2 * Math.PI * i / 26, q = 17 + (i % 2 ? 3.6 : 0) + r() * 2; B.push(`${n(50 + Math.cos(u) * q)} ${n(46 + Math.sin(u) * q)}`); } for (let i = 0; i < 22; i++) { const u = 2 * Math.PI * i / 22; d += `<path d="M${n(50 + Math.cos(u) * 22)} ${n(46 + Math.sin(u) * 22)} L${n(50 + Math.cos(u) * (26 + r() * 6))} ${n(46 + Math.sin(u) * (26 + r() * 6))}" stroke="#f0d7a8" stroke-width="1.6"/>`; } d += `<path d="M${B.join('L')}Z" fill="#3a220c" stroke="#ecd3a6" stroke-width="2.4"/>`; }
    if (druh === 'nornik') d = '<ellipse cx="50" cy="46" rx="19" ry="18" fill="#3a220c" stroke="#ecd3a6" stroke-width="2"/>';
    if (druh === 'plsik') { d = '<circle cx="50" cy="46" r="20" fill="#e6c48f"/>'; for (let i = 0; i < 30; i++) { const u = 2 * Math.PI * i / 30; d += `<path d="M${n(50 + Math.cos(u) * 15)} ${n(46 + Math.sin(u) * 15)} L${n(50 + Math.cos(u + 0.22) * 20)} ${n(46 + Math.sin(u + 0.22) * 20)}" stroke="#b98a50" stroke-width="1"/>`; } d += '<circle cx="50" cy="46" r="15" fill="#3a220c"/>'; }
    if (druh === 'strakapoud') d = '<path d="M36 34 L46 27 L52 33 L64 30 L66 44 L72 52 L60 60 L56 70 L46 62 L34 62 L36 50 L29 44Z" fill="#3a220c" stroke="#d8b88a" stroke-width="1.6"/><ellipse cx="30" cy="72" rx="4" ry="3" fill="#4d2f12"/><ellipse cx="70" cy="74" rx="3.6" ry="4.6" fill="#4d2f12"/>';
    return svg(skorapka() + d, 100, 108);
  }

  /* ---------- okus větviček, kmeny ---------- */
  function okus(hladky) {
    const kus = hladky ? '<path d="M66 176 L66 82 L94 60 L94 176Z" fill="#8a6b45" stroke="#4e3a20" stroke-width="1.6"/><path d="M66 82 L94 60 Q92 68 84 75 Q74 82 66 82Z" fill="#f1e2b8" stroke="#4e3a20"/>'
      : '<path d="M66 176 L66 76 L70 58 L73 72 L77 48 L80 70 L84 54 L87 74 L91 62 L94 80 L94 176Z" fill="#8a6b45" stroke="#4e3a20" stroke-width="1.6"/><path d="M69 84 L71 66 L74 80 L77 58 L80 78 L84 63 L87 82 L90 72 L91 88Z" fill="#f1e2b8"/><path d="M78 60 q7 -18 14 -24 M84 64 q12 -10 16 -20" stroke="#6b4f2c" stroke-width="2" fill="none"/>';
    return svg(`<path d="M80 130 Q110 118 124 96" stroke="#8a6b45" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M124 96 q12 -14 6 -26 q-12 8 -6 26z" fill="#6f8f45" stroke="#41552a"/>${kus}`);
  }
  const KMEN = (vnitrek, vyska) => svg(`<path d="M52 6 Q56 100 46 182 L114 182 Q104 100 108 6Z" fill="#6e5335" stroke="#3d2c18" stroke-width="1.6"/><path d="M62 10 q4 60 -3 168 M97 10 q-3 60 4 168 M71 40 q5 30 0 60 M89 90 q-5 30 2 70" stroke="#523c23" stroke-width="1.6" fill="none"/>${vnitrek}<path d="M130 182 V${vyska} M124 182 h12 M124 ${vyska} h12" stroke="currentColor" stroke-width="1.2"/>`);
  const LOUP = {
    jelen: () => KMEN('<path d="M66 150 L68 74 L73 62 L77 78 L81 56 L86 76 L90 60 L93 80 L94 150 Q80 156 66 150Z" fill="#ecd3a0" stroke="#8a6b3c"/><path d="M71 148 V84 M76 148 V80 M81 148 V74 M86 148 V82 M90 148 V84" stroke="#b9945a" stroke-width="1.6"/>', 40),
    medved: () => KMEN('<path d="M64 24 Q80 18 98 24 L96 92 L91 118 L87 96 L82 128 L77 98 L73 122 L68 92Z" fill="#ecd3a0" stroke="#8a6b3c"/><path d="M69 26 L71 96 M76 24 L77 104 M84 24 L84 108 M91 25 L90 98" stroke="#7a4f22" stroke-width="2.6"/><path d="M73 122 q-8 18 -2 28 M91 118 q9 16 3 30" stroke="#6e5335" stroke-width="5" fill="none"/>', 12),
    srnec: () => svg('<path d="M76 182 Q80 90 78 8 L86 8 Q86 90 90 182Z" fill="#6e5335" stroke="#3d2c18" stroke-width="1.4"/><path d="M77 150 Q82 110 79 70 L86 68 Q88 110 89 150Z" fill="#ecd3a0" stroke="#8a6b3c"/><path d="M79 146 q-9 16 -16 14 M88 142 q10 12 8 26 M79 78 q-12 6 -14 20" stroke="#8a6b3c" stroke-width="2.4" fill="none"/><path d="M80 52 L56 40 M84 40 L112 24 M80 96 L60 104 l-7 -2 M87 104 l22 10" stroke="#5a4226" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M112 24 l12 -12 M112 24 l14 0 M56 40 l-12 -8" stroke="#5f7f3c" stroke-width="3"/><path d="M130 182 V70 M124 182 h12 M124 70 h12" stroke="currentColor" stroke-width="1.2"/>'),
    bobr: () => svg('<path d="M58 6 Q60 60 62 82 L78 112 L56 142 Q50 160 46 184 L114 184 Q110 160 104 142 L84 112 L100 82 Q102 60 104 6Z" fill="#6e5335" stroke="#3d2c18" stroke-width="1.6"/><path d="M61 78 L77 112 L55 142 Q80 150 105 142 L85 112 L101 78 Q80 88 61 78Z" fill="#ecd3a0" stroke="#8a6b3c"/><path d="M66 88 l12 -2 M70 98 l10 -3 M76 104 l9 -3 M88 92 l8 -4 M74 122 l10 2 M66 132 l12 3 M86 128 l10 5 M82 138 l9 3" stroke="#a87d40" stroke-width="2.2"/><path d="M34 178 l8 -5 l3 5z M118 176 l9 -4 l2 6z M126 184 l8 -6 l2 5z M22 186 l9 -4 l2 4z" fill="#ecd3a0" stroke="#8a6b3c"/>'),
  };
  const HLINA = {
    krtina: () => svg('<path d="M6 92 Q30 88 42 60 Q58 26 82 28 Q108 30 118 62 Q128 88 154 92Z" fill="#6b4a2c" stroke="#3a2614" stroke-width="1.6"/><g fill="#8a6440"><circle cx="70" cy="48" r="5"/><circle cx="90" cy="58" r="6"/><circle cx="58" cy="72" r="5"/><circle cx="104" cy="76" r="5"/><circle cx="80" cy="80" r="6"/><circle cx="82" cy="38" r="4"/></g><path d="M4 93 H156" stroke="#5f7f3c" stroke-width="4"/>', 160, 104),
    hryzec: () => svg('<path d="M10 92 Q28 90 40 74 Q56 58 72 66 Q92 56 104 72 Q120 88 150 92Z" fill="#6b4a2c" stroke="#3a2614" stroke-width="1.6"/><g fill="#8a6440"><circle cx="58" cy="76" r="4"/><circle cx="80" cy="78" r="5"/><circle cx="96" cy="80" r="4"/></g><ellipse cx="128" cy="90" rx="13" ry="5" fill="#1d120a"/><path d="M4 95 H156" stroke="#5f7f3c" stroke-width="4"/>', 160, 104),
    ryti: () => svg('<path d="M4 60 Q40 52 80 58 T156 56 V100 H4Z" fill="#5a3d24"/><path d="M4 60 Q24 50 34 62 Q44 78 60 66 Q70 52 86 64 Q98 80 116 66 Q130 52 156 58" fill="none" stroke="#3a2614" stroke-width="2"/><path d="M28 58 q-14 -26 10 -30 q18 2 12 24 M96 58 q-6 -22 14 -22 q16 6 6 26" fill="#6b4a2c" stroke="#3a2614" stroke-width="1.6"/><path d="M30 28 l-4 -12 M37 27 l1 -13 M43 30 l6 -11 M104 36 l-3 -12 M111 36 l3 -13 M4 57 l-1 -9 M150 56 l3 -11 M142 57 l-2 -10" stroke="#5f7f3c" stroke-width="2.4"/>', 160, 104),
    hnizdo: () => { const r = nahoda(9); let s = '<path d="M80 104 V0" stroke="#6e5335" stroke-width="12"/><path d="M80 80 L150 58 M80 72 L14 60" stroke="#6e5335" stroke-width="7"/><ellipse cx="86" cy="46" rx="38" ry="32" fill="#7a5a34"/>'; for (let i = 0; i < 70; i++) { const u = r() * 6.283, q = 20 + r() * 20, a = u + 1.2 + r(); s += `<path d="M${n(86 + Math.cos(u) * q)} ${n(46 + Math.sin(u) * q * 0.84)} l${n(Math.cos(a) * 14)} ${n(Math.sin(a) * 12)}" stroke="${['#4e3a20', '#94723f', '#5f7f3c'][i % 3]}" stroke-width="1.8"/>`; } return svg(s + '<ellipse cx="66" cy="56" rx="8" ry="7" fill="#1d120a"/>', 160, 106); },
  };

  /* ---------- trus: siluety v měřítku ---------- */
  const TRUS = [['jelen', 'hrot', 22, 15, 'jelen'], ['danek', 'bobek', 15, 9, 'daněk'], ['srnec', 'bobek', 13, 10, 'srnec'], ['zajic', 'koule', 13, 12, 'zajíc'], ['kralik', 'koule', 9, 8.5, 'králík'], ['prase', 'hrouda', 85, 50, 'prase'], ['vlk', 'valec', 120, 27, 'vlk'], ['liska', 'valec', 75, 22, 'liška'], ['jezevec', 'tupy', 70, 10, 'jezevec'], ['kuna_skalni', 'kroucene', 90, 9, 'kuny'], ['hranostaj', 'kroucene', 35, 6, 'lasice'], ['jezek', 'tupy', 35, 9, 'ježek'], ['bobr', 'bobek', 30, 20, 'bobr'], ['nutrie', 'ryhy', 25, 10, 'nutrie'], ['potkan', 'bobek', 17, 6, 'potkan']];
  /** Silueta trusu ležící vodorovně, střed v 0,0, mm. */
  function trusTvar(tvar, l, w) {
    const a = l / 2, b = w / 2;
    if (tvar === 'koule') return `<ellipse rx="${a}" ry="${b}"/>`;
    if (tvar === 'bobek' || tvar === 'ryhy') return `<rect x="${-a}" y="${-b}" width="${l}" height="${w}" rx="${n(b * 0.95)}"/>` + (tvar === 'ryhy' ? `<path class="ry" d="M${-a * 0.7} ${n(-b * 0.4)}H${a * 0.7}M${-a * 0.8} 0H${a * 0.8}M${-a * 0.7} ${n(b * 0.4)}H${a * 0.7}"/>` : '');
    if (tvar === 'hrot') return `<path d="M${-a} 0Q${-a} ${-b} ${-a * 0.4} ${-b}H${a * 0.4}Q${a * 0.8} ${-b * 0.8} ${a} 0Q${a * 0.8} ${b * 0.8} ${a * 0.4} ${b}H${-a * 0.4}Q${-a} ${b} ${-a} 0Z"/>`;
    if (tvar === 'tupy') return `<path d="M${-a + b} ${-b}Q0 ${n(-b * 1.5)} ${a - b} ${-b}A${b} ${b} 0 0 1 ${a - b} ${b}Q0 ${n(b * 0.6)} ${-a + b} ${b}A${b} ${b} 0 0 1 ${-a + b} ${-b}Z"/>`;
    if (tvar === 'hrouda') return [[-0.62, 0.1, 0.36, 0.7], [-0.2, -0.25, 0.4, 0.7], [0.28, -0.2, 0.42, 0.72], [0.66, 0.15, 0.32, 0.66], [0.05, 0.35, 0.5, 0.62]].map(([x, y, r, q]) => `<ellipse class="kus" cx="${n(x * a)}" cy="${n(y * b)}" rx="${n(r * a)}" ry="${n(q * b)}"/>`).join('');
    const kr = tvar === 'kroucene', K = [], D = [], m = 40;   // válec se zužující se špičkou, případně zakroucený
    for (let i = 0; i <= m; i++) { const t = i / m, x = -a + l * t, s = b * Math.min(1, Math.sqrt(t / 0.08)) * (t > 0.72 ? Math.max(0.05, 1 - (t - 0.72) / 0.3) : 1) * (1 + (kr ? 0.16 : 0.07) * Math.sin(t * (kr ? 34 : 14))), y = Math.sin(t * 5) * b * (kr ? 0.9 : 0.35); K.push(`${n(x)} ${n(y - s)}`); D.unshift(`${n(x)} ${n(y + s)}`); }
    return `<path d="M${K.concat(D).join('L')}Z"/>` + (kr ? `<path class="ry" d="${[0.2, 0.35, 0.5, 0.65].map(t => `M${n(-a + l * t - b * 0.5)} ${n(Math.sin(t * 5) * b * 0.9 - b * 0.7)}l${n(b)} ${n(b * 1.4)}`).join('')}"/>` : '');
  }

  const ZNAMENI = [
    { sekce: 'Šišky', uvod: 'Na smrkové šišce je nejlíp vidět, kdo si vybíral semena.', polozky: [
      { id: 'si_veverka', nazev: 'Veverka', druhy: ['veverka'], svg: siska('veverka'), text: 'Šupiny vytrhává, proto zůstane hrubé, roztřepené vřeteno a nahoře chomáč šupin. Ohryz leží pod stromem volně pohozený.', zd: ['STM', 'DWS'] },
      { id: 'si_mysice', nazev: 'Myšice a norník', druhy: ['mysice'], svg: siska('mysice'), text: 'Vřeteno je ohlodané dohladka, nechají jen posledních pár šupin. Bývají ukryté v krytu, ne na volné ploše.', zd: ['STM', 'DWS'] },
      { id: 'si_strakapoud', nazev: 'Strakapoud', druhy: [], svg: siska('strakapoud'), text: 'Šupiny zůstávají, ale trčí do všech stran a jsou rozštěpené. Šišku si zaklíní do kůry; pod takovou „kovárnou“ jich leží celá hromada.', zd: ['DWS'] },
    ] },
    { sekce: 'Lískové oříšky', polozky: [
      { id: 'or_veverka', nazev: 'Veverka', druhy: ['veverka'], svg: orisek('veverka'), text: 'Hlodáky udělá jen malou rýhu a oříšek silou rozlouskne na půlky.', zd: ['STM', 'DWS'] },
      { id: 'or_mysice', nazev: 'Myšice', druhy: ['mysice'], svg: orisek('mysice'), text: 'Větší otvor s nepravidelně zubatým okrajem, na povrchu kolem něj jsou stopy zubů.', zd: ['STM'] },
      { id: 'or_nornik', nazev: 'Norník rudý', druhy: [], svg: orisek('nornik'), text: 'Otvor pravidelný, okraj dost ostrý a povrch skořápky kolem bez rýh.', zd: ['STM'] },
      { id: 'or_plsik', nazev: 'Plšík lískový', druhy: [], svg: orisek('plsik'), text: 'Kulatý hladký otvor, jako od otvíráku. Plšík je zvláště chráněný, nález stojí za nahlášení.', zd: ['DWS', 'V320'] },
      { id: 'or_strakapoud', nazev: 'Strakapoud', druhy: [], svg: orisek('strakapoud'), text: 'Hranatá vyklovaná díra a důlky po zobáku.', zd: ['DWS'] },
    ] },
    { sekce: 'Okus a kůra', uvod: 'Výšky na obrázcích jsou orientační a na sněhu se posouvají nahoru.', polozky: [
      { id: 'ok_kopyt', nazev: 'Okus: srnec, jelen', druhy: ['srnec', 'jelen'], svg: okus(false), text: 'Přežvýkavci nemají horní řezáky, větvičku utrhnou: konec je nerovný a roztřepený.', zd: ['STM'] },
      { id: 'ok_zajic', nazev: 'Okus: zajíc, králík, hlodavci', druhy: ['zajic', 'kralik'], svg: okus(true), text: 'Hladký řez s ostrým okrajem jako od nože. Králík dosáhne asi 50 cm, zajíc 70 cm.', zd: ['STM'] },
      { id: 'ku_jelen', nazev: 'Loupání: jelen', druhy: ['jelen', 'danek', 'muflon'], svg: LOUP.jelen(), text: 'Pásy kůry do výšky asi 2 m stržené zdola nahoru, na dřevě stopy širokých řezáků. Daněk loupe v zimě častěji napříč, muflon nechává rýhy šikmo na obě strany.', zd: ['STM'] },
      { id: 'ku_medved', nazev: 'Značka medvěda', druhy: ['medved'], svg: LOUP.medved(), text: 'Kůra zdrásaná shora dolů až ve výšce 2–2,5 m, hluboké rovnoběžné rýhy po drápech ve stejných rozestupech.', zd: ['STM', 'AOPK'] },
      { id: 'ku_srnec', nazev: 'Vytloukání: srnec', druhy: ['srnec'], svg: LOUP.srnec(), text: 'Tenký kmínek odřený dokola a s polámanými větvemi, poblíž mohou ležet zbytky lýčí. Kůru loupe po celém obvodu jen 1–1,5 m vysoko.', zd: ['STM'] },
      { id: 'ku_bobr', nazev: 'Ohryz: bobr', druhy: ['bobr'], svg: LOUP.bobr(), text: 'Kmen ohlodaný do kužele se širokými rýhami po zubech, dole třísky. K vodě vedou skluzavky.', zd: ['STM'] },
    ] },
    { sekce: 'Hlína, nory a hnízda', polozky: [
      { id: 'hl_krtek', nazev: 'Krtina', druhy: [], svg: HLINA.krtina(), text: 'Kupka o průměru asi 35 cm bez viditelné díry. Na mokrých loukách staví krtek větší „krtčí hrad“.', zd: ['STM'] },
      { id: 'hl_hryzec', nazev: 'Hryzec', druhy: [], svg: HLINA.hryzec(), text: 'Hromádky menší, nižší a nepravidelné, vedle nich nora o světlosti 4–6 cm. Hraboš má noru 2–3 cm.', zd: ['STM'] },
      { id: 'hl_prase', nazev: 'Rytí prasat', druhy: ['prase'], svg: HLINA.ryti(), text: 'Obrácené drny a brázdy, často celé pásy louky. V blízkosti bývá kaliště a zablácené kmeny.', zd: ['MYS', 'STM'] },
      { id: 'hl_veverka', nazev: 'Hnízdo veverky', druhy: ['veverka'], svg: HLINA.hnizdo(), text: 'Koule z větví a listí až půl metru velká, u kmene. V okolí leží na zemi čerstvé špičky smrkových větví.', zd: ['STM'] },
    ] },
  ];
  const API = { ZNAMENI, TRUS, trusTvar };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.STOPY_ZNAMENI = API;
})();
