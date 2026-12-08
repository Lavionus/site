// Výuková schémata (SVG) pro učebnici zbrojak – kreslená ručně, popisky česky.
// Materiály mají pevné barvy, texty a vodicí čáry currentColor (fungují ve světlém i tmavém tématu).
(function (g) {
  'use strict';
  const MOSAZ = '#c9a54a', MOSAZ_T = '#9c7c2e', MED = '#c27a3e', OLOVO = '#8d939b', OLOVO_T = '#6b7078',
    PRACH = '#4b4b4b', RUDA = '#c0392b', ZATKA = '#e8eef5', ZAP = '#d9822b';

  // popisek s vodicí čarou: bod (x1,y1) na předmětu → text u (x2,y2)
  function popis(x1, y1, x2, y2, text, kotva) {
    const a = kotva || (x2 < x1 ? 'end' : 'start');
    const dx = a === 'end' ? -4 : a === 'middle' ? 0 : 4;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="1"/>` +
      `<circle cx="${x1}" cy="${y1}" r="2.2" fill="currentColor"/>` +
      `<text x="${x2 + dx}" y="${y2 + 4}" text-anchor="${a}" font-size="11" fill="currentColor">${text}</text>`;
  }
  function zrcad(body, osa) { return body.concat(body.slice().reverse().map(([x, y]) => [x, 2 * osa - y])); }
  const pts = p => p.map(([x, y]) => `${x},${y}`).join(' ');
  function prach(x0, x1, y0, y1, krok, osa, profil) {
    let s = '';
    for (let x = x0 + 3; x < x1 - 2; x += krok) for (let y = y0 + 3; y < y1 - 2; y += krok) {
      if (profil && Math.abs(y - osa) > profil(x) - 2) continue;
      s += `<circle cx="${x + ((y * 7) % 3)}" cy="${y}" r="1.3" fill="#2a2a2a"/>`;
    }
    return s;
  }

  // 1) podélný řez kulovým nábojem (lahvovitá nábojnice, celoplášťová střela)
  function kulovy() {
    const osa = 150;
    const vnejsi = zrcad([[40, 106], [60, 106], [60, 114], [70, 114], [74, 108], [250, 110], [272, 127], [305, 127]], osa);
    const dutina = zrcad([[63, 117], [247, 118], [267, 133], [286, 133]], osa);
    const profil = x => x < 247 ? 33 : x < 267 ? 33 - (x - 247) * 0.8 : 17;
    const strela = zrcad([[284, 133], [330, 133], [350, 136], [370, 142], [388, 148], [392, 150]], osa);
    const jadro = zrcad([[288, 136], [330, 136], [349, 139], [367, 144], [381, 149], [384, 150]], osa);
    return `<svg viewBox="0 0 500 300" role="img" aria-label="Podélný řez kulovým nábojem">
      <polygon points="${pts(vnejsi)}" fill="${MOSAZ}" stroke="${MOSAZ_T}" stroke-width="1.5"/>
      <polygon points="${pts(dutina)}" fill="${PRACH}"/>
      ${prach(63, 284, 117, 183, 7, osa, profil)}
      <rect x="40" y="139" width="11" height="22" fill="${MED}" stroke="#8a5225"/>
      <rect x="51" y="146" width="12" height="8" fill="#222"/>
      <polygon points="${pts(strela)}" fill="${MED}" stroke="#8a5225" stroke-width="1.2"/>
      <polygon points="${pts(jadro)}" fill="${OLOVO}"/>
      ${popis(340, 140, 360, 55, 'střela (jednotná)')}
      ${popis(380, 146, 405, 95, 'plášť střely')}
      ${popis(320, 152, 350, 240, 'jádro střely (olovo)')}
      ${popis(200, 111, 205, 45, 'nábojnice')}
      ${popis(160, 160, 165, 262, 'výmetná náplň (střelivina)')}
      ${popis(45, 150, 12, 60, 'zápalka', 'start')}
      ${popis(66, 112, 80, 82, 'drážka pro vytahovač')}
      ${popis(57, 150, 40, 285, 'zápalový otvor', 'start')}
    </svg>`;
  }

  // 2) podélný řez brokovým nábojem
  function brokovy() {
    let broky = '';
    for (let x = 208; x <= 338; x += 12) for (let y = 112; y <= 188; y += 12) broky += `<circle cx="${x + ((y / 12) % 2) * 6}" cy="${y}" r="5.5" fill="${OLOVO}" stroke="${OLOVO_T}"/>`;
    const p = (x1, y1, x2, y2, t, k) => popis(x1 + 50, y1, x2, y2, t, k);
    return `<svg viewBox="0 0 520 300" role="img" aria-label="Podélný řez brokovým nábojem"><g transform="translate(50,0)">
      <path d="M56 102 H362 Q382 104 384 124 V176 Q382 196 362 198 H56 Z" fill="${RUDA}" stroke="#8e2a20"/>
      <rect x="61" y="107" width="301" height="86" fill="#f6e3e0"/>
      <polygon points="40,96 50,96 50,100 125,100 125,105 61,105 61,195 125,195 125,200 50,200 50,204 40,204" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <rect x="61" y="107" width="34" height="86" fill="#d8cfc0"/>
      <rect x="40" y="141" width="18" height="18" fill="${MED}" stroke="#8a5225"/>
      <rect x="95" y="107" width="42" height="86" fill="${PRACH}"/>
      ${prach(95, 137, 107, 193, 7)}
      <path d="M137 107 h20 v86 h-20 z M157 112 h43 v76 h-43" fill="${ZATKA}" stroke="#7a8ea3"/>
      <path d="M157 120 l18 30 l-18 30 M200 112 v76" fill="none" stroke="#7a8ea3"/>
      ${broky}
      <path d="M358 107 Q372 112 374 128 L364 150 L374 172 Q372 188 358 193 L352 150 Z" fill="${RUDA}" stroke="#8e2a20"/>
      <path d="M362 116 L356 150 L362 184" fill="none" stroke="#8e2a20"/>
    </g>
      ${p(90, 101, 60, 40, 'kování (kovová hlavička)', 'start')}
      ${p(180, 120, 250, 72, 'zátka (kontejner na broky)', 'start')}
      ${p(290, 150, 350, 40, 'broky – hromadná střela', 'start')}
      ${p(48, 150, 30, 262, 'zápalka', 'start')}
      ${p(78, 190, 30, 285, 'podložka dna', 'start')}
      ${p(116, 170, 150, 262, 'výmetná náplň (střelivina)', 'start')}
      ${p(300, 199, 330, 262, 'nábojnice (plastová trubka)', 'start')}
      ${p(372, 176, 440, 285, 'hvězdicový uzávěr', 'middle')}
    </svg>`;
  }

  // 3) středový a okrajový zápal – pohled na dno nábojnice
  function zapaly() {
    const txt = (x, y, t, b) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${b ? 12 : 10.5}"${b ? ' font-weight="700"' : ''} fill="currentColor">${t}</text>`;
    return `<svg viewBox="0 0 460 270" role="img" aria-label="Středový a okrajový zápal">
      <g transform="translate(115,95)">
        <circle r="70" fill="${MOSAZ}" stroke="${MOSAZ_T}" stroke-width="2"/>
        <circle r="58" fill="none" stroke="${MOSAZ_T}" stroke-dasharray="3 4"/>
        <circle r="16" fill="${MED}" stroke="#8a5225" stroke-width="1.5"/>
        <circle r="4" fill="#5b3418"/>
        <text y="-34" text-anchor="middle" font-size="11" fill="#5a4410">9 mm LUGER</text>
      </g>
      <g transform="translate(345,95)">
        <circle r="70" fill="${MOSAZ}" stroke="${MOSAZ_T}" stroke-width="2"/>
        <circle r="70" fill="none" stroke="${ZAP}" stroke-width="12" opacity=".85"/>
        <circle r="62" fill="none" stroke="${MOSAZ_T}"/>
        <rect x="58" y="-5" width="10" height="10" fill="#5b3418" transform="rotate(-30)"/>
        <text y="6" text-anchor="middle" font-size="22" font-weight="700" fill="#5a4410">.22</text>
      </g>
      ${txt(115, 192, 'STŘEDOVÝ ZÁPAL', 1)}${txt(115, 210, 'zápalka uprostřed dna nábojnice')}${txt(115, 226, 'zápalník udeří do zápalky')}${txt(115, 242, 'běžné pistolové a puškové náboje')}
      ${txt(345, 192, 'OKRAJOVÝ ZÁPAL', 1)}${txt(345, 210, 'zápalková slož v dutém okraji dna')}${txt(345, 226, 'zápalník udeří na okraj')}${txt(345, 242, '.22 LR, Flobert')}
    </svg>`;
  }

  // 4) typy střel (z boku)
  function strely() {
    const kus = (x, plast, spicka, tvar, nazev, nazev2) => {
      const t = { kulata: 'M0 0 C0 -40 14 -62 22 -62 C30 -62 44 -40 44 0', spicata: 'M0 0 C0 -38 16 -78 22 -80 C28 -78 44 -38 44 0', duta: 'M0 0 C0 -40 8 -58 14 -60 L18 -52 L26 -52 L30 -60 C36 -58 44 -40 44 0' }[tvar];
      return `<g transform="translate(${x},180)">
        <path d="${t} V60 H0 Z" fill="${plast}" stroke="#555" stroke-width="1.2"/>
        ${spicka || ''}
        <text x="22" y="82" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${nazev}</text>
        <text x="22" y="98" text-anchor="middle" font-size="11" fill="currentColor">${nazev2}</text>
      </g>`;
    };
    return `<svg viewBox="0 0 460 290" role="img" aria-label="Typy střel">
      ${kus(30, OLOVO, '', 'kulata', 'olověná', 'bez pláště')}
      ${kus(145, MED, '', 'spicata', 'celoplášťová', 'FMJ · S3')}
      ${kus(260, MED, `<path d="M8 -44 C12 -66 18 -80 22 -80 C26 -80 32 -66 36 -44 Z" fill="${OLOVO}" stroke="#555"/>`, 'spicata', 'poloplášťová', 'SP · S3')}
      ${kus(375, MED, `<path d="M14 -60 L18 -52 L26 -52 L30 -60 L28 -36 L16 -36 Z" fill="#333"/>`, 'duta', 'expanzní', 'HP · krátká zbraň S2')}
      <text x="230" y="24" text-anchor="middle" font-size="11" fill="currentColor">Expanzní střela v náboji pro krátkou zbraň = střela s řízenou deformací</text>
      <text x="230" y="40" text-anchor="middle" font-size="11" fill="currentColor">→ střelivo S2 (příloha č. 2 bod 2.2.1)</text>
    </svg>`;
  }

  // 5) krátká × dlouhá palná zbraň (příloha č. 1 body 1.3 a 1.4)
  function kratkaDlouha() {
    const x = mm => 30 + mm * 0.4;
    const Y = 180;
    let mer = '';
    for (let m = 0; m <= 1000; m += 100) mer += `<line x1="${x(m)}" y1="${Y}" x2="${x(m)}" y2="${Y + (m % 500 ? 6 : 10)}" stroke="currentColor"/><text x="${x(m)}" y="${Y + 24}" text-anchor="middle" font-size="10" fill="currentColor">${m}</text>`;
    return `<svg viewBox="0 0 460 275" role="img" aria-label="Krátká a dlouhá palná zbraň">
      <line x1="${x(0)}" y1="${Y}" x2="${x(1000)}" y2="${Y}" stroke="currentColor"/>${mer}
      <text x="${x(1000)}" y="${Y + 38}" text-anchor="end" font-size="10" fill="currentColor">mm</text>
      <line x1="${x(300)}" y1="30" x2="${x(300)}" y2="${Y}" stroke="#1565c0" stroke-dasharray="4 3"/>
      <line x1="${x(600)}" y1="30" x2="${x(600)}" y2="${Y}" stroke="#2e7d32" stroke-dasharray="4 3"/>
      <text x="${x(300) + 4}" y="40" font-size="11" fill="#1565c0" font-weight="700">300 mm</text>
      <text x="${x(600) + 4}" y="40" font-size="11" fill="#2e7d32" font-weight="700">600 mm</text>
      <rect x="${x(0)}" y="58" width="${x(240) - x(0)}" height="14" rx="3" fill="#1565c0" opacity=".8"/>
      <text x="${x(610) + 4}" y="70" font-size="11" fill="currentColor">hlaveň ≤ 300 mm → krátká</text>
      <rect x="${x(0)}" y="92" width="${x(560) - x(0)}" height="14" rx="3" fill="#2e7d32" opacity=".8"/>
      <text x="${x(610) + 4}" y="104" font-size="11" fill="currentColor">celkem ≤ 600 mm → krátká</text>
      <rect x="${x(0)}" y="126" width="${x(950) - x(0)}" height="16" rx="3" fill="#5f6b77"/>
      <text x="${x(0) + 6}" y="138" font-size="11" fill="#fff">hlaveň nad 300 mm a celkem nad 600 mm → dlouhá</text>
      <text x="${x(0)}" y="245" font-size="10.5" fill="currentColor">Krátká = délka v nejkratším funkčním stavu ≤ 600 mm, NEBO hlaveň ≤ 300 mm</text>
      <text x="${x(0)}" y="262" font-size="10.5" fill="currentColor">(stačí splnit jedno). Dlouhá = každá palná zbraň, která není krátká.</text>
    </svg>`;
  }

  // 6) pohled do ústí dlouhých zbraní – rozlišení jednušky, dvojky a kozlic (otázky 742–748)
  function usti() {
    const hlaven = (x, y, r, kulova) => {
      let s = `<circle cx="${x}" cy="${y}" r="${r + 6}" fill="#3d4247"/><circle cx="${x}" cy="${y}" r="${r}" fill="#111"/>`;
      if (kulova) for (let i = 0; i < 6; i++) { const u = i * Math.PI / 3; s += `<rect x="${x + Math.cos(u) * (r - 2) - 2}" y="${y + Math.sin(u) * (r - 2) - 2}" width="4" height="4" fill="#3d4247" transform="rotate(${i * 60} ${x + Math.cos(u) * (r - 2)} ${y + Math.sin(u) * (r - 2)})"/>`; }
      return s;
    };
    const panel = (x, obsah, n1, n2) => `<g transform="translate(${x},0)"><rect x="4" y="10" width="102" height="120" rx="10" fill="#e9e9e9"/>${obsah}
      <text x="55" y="152" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${n1}</text>
      <text x="55" y="168" text-anchor="middle" font-size="10" fill="currentColor">${n2}</text></g>`;
    return `<svg viewBox="0 0 460 180" role="img" aria-label="Pohled do ústí: jednuška, dvojka, kozlice, kulobroková kozlice">
      ${panel(0, hlaven(55, 70, 16), 'jednuška', '1 hlaveň')}
      ${panel(115, hlaven(34, 70, 15) + hlaven(76, 70, 15), 'dvojka', '2 vedle sebe')}
      ${panel(230, hlaven(55, 46, 15) + hlaven(55, 94, 15), 'kozlice', '2 nad sebou')}
      ${panel(345, hlaven(55, 44, 15) + hlaven(55, 96, 8, true), 'kulobroková', 'broková + kulová')}
    </svg>`;
  }

  // 7) jednoduché kresby nábojů do galerie (tam, kde AI ilustrace nevyšla) – světle šedé pozadí jako fotky
  function kresba(id) {
    const ram = obsah => `<svg viewBox="0 0 320 200" role="img"><rect width="320" height="200" fill="#e9e9e9"/>${obsah}</svg>`;
    if (id === 'naboj22') return ram(`
      <rect x="146" y="92" width="28" height="70" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <rect x="142" y="158" width="36" height="7" rx="2" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <path d="M147 92 C147 64 155 50 160 50 C165 50 173 64 173 92 Z" fill="${OLOVO}" stroke="${OLOVO_T}"/>
      <text x="200" y="120" font-size="12" fill="#333">okraj (rim)</text><line x1="196" y1="116" x2="180" y2="160" stroke="#333"/>`);
    if (id === 'jednuska') return jednuska(false);
    if (id === 'naboj9') return ram(`
      <rect x="140" y="88" width="40" height="76" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <rect x="140" y="158" width="40" height="8" fill="${MOSAZ_T}"/>
      <path d="M141 88 C141 56 152 38 160 38 C168 38 179 56 179 88 Z" fill="${MED}" stroke="#8a5225"/>
      <text x="196" y="62" font-size="12" fill="#333">celoplášťová střela –</text><text x="196" y="77" font-size="12" fill="#333">špička uzavřená</text>
      <text x="196" y="150" font-size="12" fill="#333">dno bez okraje (drážka)</text>`);
    if (id === 'naboj38') return ram(`
      <rect x="140" y="80" width="40" height="80" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <rect x="134" y="156" width="52" height="8" rx="2" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <path d="M141 80 C141 52 152 38 160 38 C168 38 179 52 179 80 Z" fill="${OLOVO}" stroke="${OLOVO_T}"/>
      <text x="196" y="60" font-size="12" fill="#333">olověná kulatá střela</text>
      <text x="200" y="128" font-size="12" fill="#333">vyčnívající okraj</text><line x1="198" y1="132" x2="186" y2="158" stroke="#333"/>`);
    if (id === 'nabojka') return ram(`
      <rect x="140" y="62" width="40" height="96" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <rect x="136" y="154" width="48" height="8" rx="2" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <path d="M140 62 L150 40 L155 58 L160 36 L165 58 L170 40 L180 62 Z" fill="${MOSAZ}" stroke="${MOSAZ_T}"/>
      <text x="196" y="50" font-size="12" fill="#333">hvězdicový uzávěr,</text><text x="196" y="65" font-size="12" fill="#333">žádná střela</text>`);
    if (id === 'signalni') return ram(`
      <rect x="128" y="76" width="64" height="86" fill="#c7ccd1" stroke="#7d848b"/>
      <rect x="122" y="156" width="76" height="10" rx="2" fill="#aeb4ba" stroke="#7d848b"/>
      <rect x="126" y="58" width="68" height="20" rx="5" fill="${RUDA}" stroke="#8e2a20"/>
      <text x="206" y="72" font-size="12" fill="#333">barevné víčko</text>
      <text x="206" y="120" font-size="12" fill="#333">ráže 26,5 mm</text>`);
    if (id === 'diabolka') {
      const d = (x, y, r) => `<g transform="translate(${x},${y}) rotate(${r})"><path d="M-14 0 C-14 -10 -6 -14 0 -14 L4 -8 L22 -14 L22 14 L4 8 L0 14 C-6 14 -14 10 -14 0 Z" fill="${OLOVO}" stroke="${OLOVO_T}"/><ellipse cx="22" cy="0" rx="3" ry="14" fill="${OLOVO_T}"/></g>`;
      return ram(d(110, 90, 0) + d(170, 120, 25) + d(215, 80, -15) + d(150, 60, 190) + `<text x="160" y="180" text-anchor="middle" font-size="12" fill="#333">hlavička + dutá sukénka</text>`);
    }
    return '';
  }

  // 8) jednuška – jednohlavňová lámací brokovnice s vnějším kohoutem (bez popisků = obrázek do galerie)
  function jednuska(popisky) {
    const DREVO = '#8a5a34', DREVO_T = '#5e3b20', KOV = '#3f454b', BASK = '#a7adb3';
    const telo = `
      <defs><linearGradient id="drevoJ" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a06a3e"/><stop offset="1" stop-color="#6f4527"/></linearGradient>
      <linearGradient id="hlavenJ" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6168"/><stop offset=".5" stop-color="#30353a"/><stop offset="1" stop-color="#1e2226"/></linearGradient></defs>
      <path d="M22 118 L250 110 Q272 110 292 116 L300 120 L300 150 Q286 150 276 160 Q266 174 258 176 Q246 176 242 166 Q238 160 226 162 L22 206 Z" fill="url(#drevoJ)" stroke="${DREVO_T}" stroke-width="1.2"/>
      <rect x="18" y="116" width="8" height="92" rx="2" fill="#2b2b2b"/>
      <path d="M296 112 H372 Q378 112 378 120 V146 Q378 152 372 152 H296 Z" fill="${BASK}" stroke="#6d7379" stroke-width="1.2"/>
      <path d="M300 112 L316 112 L313 106 L292 103 Q287 105 289 109 Z" fill="${KOV}"/>
      <path d="M330 112 L328 98 Q327 89 318 85 L311 87 Q320 92 321 99 L322 112 Z" fill="${KOV}"/>
      <path d="M300 152 Q300 176 322 178 Q346 176 350 152" fill="none" stroke="${KOV}" stroke-width="3.5"/>
      <path d="M322 152 Q318 162 324 170" fill="none" stroke="${KOV}" stroke-width="3"/>
      <path d="M372 134 L520 134 Q530 136 532 142 L528 150 L384 152 Q376 150 372 146 Z" fill="url(#drevoJ)" stroke="${DREVO_T}" stroke-width="1.2"/>
      <circle cx="372" cy="146" r="4" fill="#6d7379" stroke="#3a3f44"/>
      <path d="M372 114 L880 118 L880 130 L372 134 Z" fill="url(#hlavenJ)" stroke="#16191c" stroke-width="1"/>
      <rect x="372" y="111" width="508" height="3" fill="#2a2e33"/>
      <circle cx="876" cy="110" r="2.6" fill="#d9d9d9" stroke="#555"/>`;
    const L = (x1, y1, x2, y2, t, k) => popis(x1, y1, x2, y2, t, k);
    const pop = popisky ? `
      ${L(140, 160, 120, 238, 'pažba', 'middle')}
      ${L(268, 128, 175, 75, 'krk pažby', 'middle')}
      ${L(318, 88, 340, 40, 'kohout', 'start')}
      ${L(296, 106, 230, 22, 'páka závěru (otevírání)', 'middle')}
      ${L(345, 130, 410, 62, 'tělo zbraně (baskule)', 'start')}
      ${L(323, 166, 300, 238, 'spoušť a lučík', 'middle')}
      ${L(372, 146, 420, 238, 'kloub – hlaveň se sklápí', 'start')}
      ${L(470, 142, 560, 200, 'předpažbí', 'start')}
      ${L(700, 124, 700, 70, 'jedna broková hlaveň', 'middle')}
      ${L(876, 110, 860, 40, 'muška', 'middle')}` : '';
    return `<svg viewBox="0 ${popisky ? 0 : 70} 900 ${popisky ? 250 : 160}" role="img" aria-label="Jednuška – jednohlavňová lámací brokovnice">${popisky ? '' : '<rect y="70" width="900" height="160" fill="#e9e9e9"/>'}${telo}${pop}</svg>`;
  }

  g.ZBROJAK_SCHEMATA = { kulovy, brokovy, zapaly, strely, kratkaDlouha, usti, kresba, jednuska };
})(typeof window !== 'undefined' ? window : globalThis);
