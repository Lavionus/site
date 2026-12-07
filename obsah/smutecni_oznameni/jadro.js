/* Generátor smutečních oznámení – jádro bez DOM (testuje se v node: _test/smutecni_oznameni_test.js).
   Česká data a časy s předložkami, rod zesnulého, věk, ustálené formulace parte,
   verše, symboly (SVG s natvrdo dosazenou barvou – kvůli exportu PNG přes html2canvas)
   a rozvržení více kusů na list A4. */
(function (koren) {
'use strict';

const NBSP = '\u00a0';
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const DNY = ['neděli', 'pondělí', 'úterý', 'středu', 'čtvrtek', 'pátek', 'sobotu'];   // 4. pád po „v“

/* ---------- data a čas ---------- */

function datum(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const r = +m[1], me = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(r, me - 1, d));
  if (dt.getUTCFullYear() !== r || dt.getUTCMonth() !== me - 1 || dt.getUTCDate() !== d) return null;
  return { r, m: me, d, den: dt.getUTCDay() };
}
const datumSlovy = s => { const x = datum(s); return x ? `${x.d}.${NBSP}${MESICE[x.m - 1]} ${x.r}` : ''; };
const datumCisly = s => { const x = datum(s); return x ? `${x.d}.${NBSP}${x.m}.${NBSP}${x.r}` : ''; };

/** „v pátek“, „ve středu“, „ve čtvrtek“ */
function denSPredlozkou(s) {
  const x = datum(s); if (!x) return '';
  const den = DNY[x.den];
  return (x.den === 3 || x.den === 4 ? 've ' : 'v ') + den;          // ve středu, ve čtvrtek; v sobotu
}

/** čas „13:00“ → „ve 13.00 hodin“ / „ve 13.00 hod.“ / „ve 13:00“.
    „ve“ před číslovkou začínající skupinou souhlásek: dvě, tři, čtyři, dvanáct, třináct, čtrnáct, dvacet… */
function casText(cas, styl) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(cas || '').trim());
  if (!m) return '';
  const h = +m[1], min = m[2];
  if (h > 23 || +min > 59) return '';
  const ve = [2, 3, 4, 12, 13, 14, 20, 21, 22, 23].includes(h) ? 've' : 'v';
  if (styl === 'dvojtecka') return `${ve} ${h}:${min}`;
  if (styl === 'hod') return `${ve} ${h}.${min}${NBSP}hod.`;
  return `${ve} ${h}.${min}${NBSP}hodin`;
}

/** celé roky, měsíce a dny mezi dvěma daty (od ≤ do), jinak null */
const dniVMesici = (r, m) => new Date(Date.UTC(r, m, 0)).getUTCDate();
function rozdil(od, do_) {
  const a = datum(od), b = datum(do_);
  if (!a || !b) return null;
  if (b.r * 10000 + b.m * 100 + b.d < a.r * 10000 + a.m * 100 + a.d) return null;
  // den, který v cílovém měsíci neexistuje (29. 2., 31.), připadá na jeho poslední den (§ 605 OZ)
  let mes = (b.r - a.r) * 12 + (b.m - a.m);
  if (b.d < Math.min(a.d, dniVMesici(b.r, b.m))) mes--;
  const kr = a.r + Math.floor((a.m - 1 + mes) / 12), km = (a.m - 1 + mes) % 12 + 1;
  const kd = Math.min(a.d, dniVMesici(kr, km));
  const dny = Math.round((Date.UTC(b.r, b.m - 1, b.d) - Date.UTC(kr, km - 1, kd)) / 864e5);
  return { roky: Math.floor(mes / 12), mesice: mes % 12, dny };
}

/** věk zesnulého jako fráze do oznámení */
function vekText(narozeni, umrti, styl) {
  if (!styl || styl === 'zadny') return '';
  const v = rozdil(narozeni, umrti);
  if (!v) return '';
  const n = v.roky;
  if (n === 0) {
    if (styl === 'nedozite' || styl === 'pozehnany') return '';
    if (v.mesice === 0) return v.dny > 0 ? `ve věku ${v.dny} ${v.dny === 1 ? 'dne' : 'dnů'}` : '';
    return `ve věku ${v.mesice} ${v.mesice === 1 ? 'měsíce' : 'měsíců'}`;
  }
  if (styl === 'nedozite') return n + 1 >= 2 ? `v nedožitých ${n + 1} letech` : '';
  if (styl === 'pozehnany') return `v požehnaném věku ${n} ${n === 1 ? 'roku' : 'let'}`;
  return `ve věku ${n} ${n === 1 ? 'roku' : 'let'}`;
}

/** „uplyne 5 let“ / „uplynou 2 roky“ / „uplynul 1 rok“… podle toho, zda je datum v budoucnu, minulosti či dnes */
function uplynuti(n, kdy, dnes) {
  const d = datum(kdy), t = datum(dnes);
  let cas = 'budouci';
  if (d && t) {
    const a = d.r * 10000 + d.m * 100 + d.d, b = t.r * 10000 + t.m * 100 + t.d;
    cas = a > b ? 'budouci' : a < b ? 'minuly' : 'pritomny';
  }
  const tvar = n === 1 ? 0 : (n >= 2 && n <= 4) ? 1 : 2;
  const slovo = ['rok', 'roky', 'let'][tvar];
  const sloveso = {
    budouci: ['uplyne', 'uplynou', 'uplyne'],
    minuly: ['uplynul', 'uplynuly', 'uplynulo'],
    pritomny: ['uplývá', 'uplývají', 'uplývá'],
  }[cas][tvar];
  return `${sloveso} ${n}${NBSP}${slovo}`;
}

/* ---------- rod a skladba ---------- */

/** {mužský|ženský} → podle rodu; nevnořené skupiny */
const rod = (text, zena) => String(text || '').replace(/\{([^{}|]*)\|([^{}]*)\}/g, (_, m, z) => zena ? z : m);

/** „a, b a c“ */
function seznam(pole) {
  const p = pole.filter(Boolean);
  if (p.length <= 1) return p.join('');
  return p.slice(0, -1).join(', ') + ' a ' + p[p.length - 1];
}

const VZTAHY = [
  ['manzel', 'manžel', 'manželka'], ['tatinek', 'tatínek', 'maminka'], ['otec', 'otec', 'matka'],
  ['dedecek', 'dědeček', 'babička'], ['pradedecek', 'pradědeček', 'prababička'],
  ['syn', 'syn', 'dcera'], ['bratr', 'bratr', 'sestra'], ['vnuk', 'vnuk', 'vnučka'],
  ['stryc', 'strýc', 'teta'], ['prastryc', 'prastrýc', 'prateta'], ['tchan', 'tchán', 'tchyně'],
  ['zet', 'zeť', 'snacha'], ['svagr', 'švagr', 'švagrová'], ['synovec', 'synovec', 'neteř'],
  ['bratranec', 'bratranec', 'sestřenice'], ['kmotr', 'kmotr', 'kmotra'],
  ['druh', 'druh', 'družka'], ['partner', 'partner', 'partnerka'], ['pritel', 'přítel', 'přítelkyně'],
  ['kamarad', 'kamarád', 'kamarádka'], ['kolega', 'kolega', 'kolegyně'], ['soused', 'soused', 'sousedka'],
];
const PRIVLASTKY = [
  ['milovany', 'náš milovaný', 'naše milovaná'], ['drahy', 'náš drahý', 'naše drahá'],
  ['mily', 'náš milý', 'naše milá'], ['dobry', 'náš dobrý', 'naše dobrá'],
  ['nejdrazsi', 'náš nejdražší', 'naše nejdražší'], ['laskavy', 'náš laskavý', 'naše laskavá'],
  ['zadny', '', ''],
];
/** 7. pád přívlastku: „náš milovaný“ → „naším milovaným“, „naše drahá“ → „naší drahou“ */
function privlastek7(fraze, zena) {
  return String(fraze || '').split(' ').filter(Boolean).map(s => {
    if (s === 'náš') return 'naším';
    if (s === 'naše') return 'naší';
    if (zena) return s.replace(/á$/, 'ou');
    return s.replace(/ý$/, 'ým').replace(/í$/, 'ím');
  }).join(' ');
}
/** předložka s/se: „se zesnulým“, „s naším“ */
const sSe = slovo => (/^[szšž]/i.test(slovo) ? 'se ' : 's ') + slovo;

const UVODY = {
  bolest: 'S bolestí v srdci oznamujeme všem příbuzným, přátelům a známým, že',
  zarmutek: 'S hlubokým zármutkem oznamujeme všem příbuzným, přátelům a známým, že',
  smutek: 'Se smutkem v srdci oznamujeme, že',
  oznamujeme: 'Oznamujeme všem příbuzným, přátelům a známým, že',
  vule: 'Smířeni s vůlí Boží oznamujeme všem příbuzným, přátelům a známým, že',
  zadny: '',
};
const SLOVESA = {
  opustil: { nas: true, t: 'navždy {opustil|opustila}' },
  odesel: { nas: false, t: 'od nás navždy {odešel|odešla}' },
  zemrel: { nas: false, t: '{zemřel|zemřela}' },
  zesnul: { nas: false, t: 'tiše {zesnul|zesnula}' },
  vecnost: { nas: false, t: '{odešel|odešla} na věčnost' },
};
const OKOLNOSTI = {
  zadna: '', nahle: 'náhle a nečekaně', dlouha: 'po dlouhé těžké nemoci', kratka: 'po krátké těžké nemoci',
  boj: 'po statečném boji s těžkou nemocí', tise: 'tiše', pokojne: 'tiše a pokojně', spanek: 've spánku',
  rodina: 'v kruhu své rodiny', zaopatren: '{zaopatřen|zaopatřena} svátostmi', nehoda: 'při tragické nehodě',
};
const OBRADY = {
  rozlouceni: 'Poslední rozloučení se {zesnulým|zesnulou} se bude konat %KDY%%KDE%.',
  obrad: 'Smuteční obřad se bude konat %KDY%%KDE%.',
  mse: 'Zádušní mše svatá za {zesnulého|zesnulou} bude sloužena %KDY%%KDE%.',
  pohreb: 'Pohřeb {zesnulého|zesnulé} se bude konat %KDY%%KDE%.',
  uzky: 'Poslední rozloučení se {zesnulým|zesnulou} proběhne v úzkém rodinném kruhu.',
  bez: 'Na přání {zesnulého|zesnulé} se pohřeb uskuteční bez obřadu.',
  pozdeji: 'O termínu posledního rozloučení vás budeme informovat.',
  zadny: '',
};
const ULOZENI = {
  zadne: '',
  hrob: 'Poté bude {jeho|její} tělo uloženo do rodinného hrobu%KDE%.',
  urna: 'Urna s {jeho|jejím} popelem bude uložena do rodinného hrobu%KDE%.',
  rozptyl: '{Jeho|Její} popel bude rozptýlen%KDE%.',
};
const PODEKOVANI = {
  soustrast: 'Za projevy soustrasti děkujeme.',
  kvetiny: 'Děkujeme za projevy soustrasti a květinové dary.',
  vzpominka: 'Prosíme o tichou vzpomínku.',
  zadne: '',
};
const VZPOMENTE = {
  znali: 'Kdo jste {ho|ji} znali a měli rádi, vzpomeňte s námi.',
  kratke: 'Kdo jste {ho|ji} znali, vzpomeňte s námi.',
  tichou: 'Kdo jste {ho|ji} znali, věnujte {mu|jí} s námi tichou vzpomínku.',
  laskou: 'Kdo jste {ho|ji} znali, vzpomeňte s láskou.',
  zadne: '',
};
const NADPISY_POZUSTALYCH = ['Zarmoucená rodina', 'Za zarmoucenou rodinu', 'Zarmoucení pozůstalí', 'S láskou vzpomínají', 'Navždy vzpomínají', 'Za pozůstalé'];

/* verše: lidové a biblické (Kralická bible – volné dílo); {mužský|ženský} podle rodu zesnulého */
const VERSE = [
  { s: 'lidove', t: 'Kdo v srdci žije, neumírá.' },
  { s: 'lidove', t: 'Kdo tě znal, vzpomene,\nkdo tě měl rád, nezapomene.' },
  { s: 'lidove', t: '{Odešel|Odešla} jsi, jak osud si přál,\nv našich srdcích však žiješ dál.' },
  { s: 'lidove', t: '{Odešel jsi tiše, jak jsi žil|Odešla jsi tiše, jak jsi žila},\nv našich srdcích zůstáváš stále s námi.' },
  { s: 'lidove', t: 'Člověk odchází, ale vzpomínky zůstávají.' },
  { s: 'lidove', t: 'Neumírá ten, kdo žije v srdcích svých blízkých.' },
  { s: 'lidove', t: 'Nermuťme se, že jsme {ho|ji} ztratili,\nale buďme vděčni, že jsme {ho|ji} měli.' },
  { s: 'lidove', t: 'Utichlo srdce, ustala práce,\nzůstala jen láska a vzpomínka.' },
  { s: 'lidove', t: 'Práce a starost byl tvůj život,\nnikdy jsi {nemyslel|nemyslela} na sebe,\npro rodinu jsi {žil|žila}.' },
  { s: 'lidove', t: 'Tvé srdce dotlouklo,\nale v nás bude žít dál.' },
  { s: 'lidove', t: 'Nic není silnější než láska a vzpomínka.' },
  { s: 'lidove', t: 'Kdo v lásce žil, v lásce zůstává.' },
  { s: 'lidove', t: 'Hory zůstanou, {odešel|odešla} jen poutník.' },
  { s: 'lidove', t: 'Dobrý člověk nikdy neumírá\nv srdcích těch, kteří {ho|ji} milovali.' },
  { s: 'lidove', t: 'Tak tiše, jak padá listí,\n{odešel|odešla} jsi od nás.' },
  { s: 'lidove', t: 'Kdo žije v srdcích druhých, ten nezemřel.' },
  { s: 'bible', t: 'Já jsem vzkříšení i život. Kdož věří ve mne,\nbyť pak i umřel, živ bude.', a: 'Jan 11,25' },
  { s: 'bible', t: 'Boj ten dobrý bojoval jsem, běh dokonal jsem,\nvíru zachoval jsem.', a: '2 Tm 4,7' },
  { s: 'bible', t: 'Hospodin dal, Hospodin vzal;\nbudiž jméno Hospodinovo požehnáno.', a: 'Jb 1,21' },
  { s: 'bible', t: 'Hospodin jest můj pastýř,\nnebudeť mi nic nedostatek.', a: 'Ž 23,1' },
  { s: 'bible', t: 'Byť mi se dostalo jíti přes údolí stínu smrti,\nnebudu se báti zlého, nebo ty se mnou jsi.', a: 'Ž 23,4' },
  { s: 'bible', t: 'Všecko má jistý čas,\na každá věc pod nebem svou chvíli.', a: 'Kaz 3,1' },
  { s: 'bible', t: 'Blahoslavení lkající,\nnebo oni potěšeni budou.', a: 'Mt 5,4' },
  { s: 'modlitba', t: 'Odpočinutí věčné dej {mu|jí}, Pane,\na světlo věčné ať {mu|jí} svítí.' },
];

/* ---------- symboly (SVG) ---------- */

const f2 = n => Math.round(n * 100) / 100;
const lupen = (x, y, uhel, delka, sirka, barva) =>
  `<path d="M0,${-delka / 2} Q${sirka},0 0,${delka / 2} Q${-sirka},0 0,${-delka / 2}Z" transform="translate(${f2(x)} ${f2(y)}) rotate(${f2(uhel)})" fill="${barva}"/>`;

function ratolest(b) {
  const P0 = [16, 96], P1 = [8, 46], P2 = [50, 6];
  const bod = t => [0, 1].map(i => (1 - t) * (1 - t) * P0[i] + 2 * (1 - t) * t * P1[i] + t * t * P2[i]);
  const tecna = t => [0, 1].map(i => 2 * (1 - t) * (P1[i] - P0[i]) + 2 * t * (P2[i] - P1[i]));
  let s = `<path d="M${P0} Q${P1} ${P2}" fill="none" stroke="${b}" stroke-width="1.8" stroke-linecap="round"/>`;
  for (let i = 0; i < 11; i++) {
    const t = 0.14 + i * 0.075, [x, y] = bod(t), [tx, ty] = tecna(t);
    const d = Math.hypot(tx, ty), ux = tx / d, uy = ty / d, strana = i % 2 ? 1 : -1;
    const nx = -uy * strana, ny = ux * strana;
    const uhel = Math.atan2(uy, ux) * 180 / Math.PI + 90 + strana * 48;
    s += lupen(x + nx * 6.5 + ux * 2.5, y + ny * 6.5 + uy * 2.5, uhel, 15, 4.6, b);
  }
  s += lupen(52, 3, 40, 12, 3.8, b);
  return { vb: '0 0 64 100', s };
}
function klas(b) {
  let s = `<path d="M30,98 C30,80 30,60 30,30" fill="none" stroke="${b}" stroke-width="1.8" stroke-linecap="round"/>`;
  s += lupen(22, 80, -24, 34, 4.5, b);
  for (let i = 0; i < 6; i++) {
    const y = 64 - i * 7.4;
    for (const st of [-1, 1]) {
      s += lupen(30 + st * 4.6, y, st * 28, 11.5, 3.8, b);
      const kx = 30 + st * 7.4, ky = y - 5;
      s += `<line x1="${f2(kx)}" y1="${f2(ky)}" x2="${f2(kx + st * 6)}" y2="${f2(ky - 13)}" stroke="${b}" stroke-width=".7" stroke-linecap="round"/>`;
    }
  }
  s += lupen(30, 18, 0, 11, 3.6, b);
  s += `<line x1="30" y1="12" x2="30" y2="1" stroke="${b}" stroke-width=".7"/>`;
  return { vb: '0 0 60 100', s };
}
function ruze(b) {
  const body = [];
  for (let u = 0; u <= Math.PI * 4.6; u += 0.18) {
    const r = 1.4 + 2.05 * u;
    body.push(`${f2(32 + r * Math.cos(u) * 1.12)},${f2(26 + r * Math.sin(u) * 0.86)}`);
  }
  let s = `<polyline points="${body.join(' ')}" fill="none" stroke="${b}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M10,30 C12,48 22,54 32,54 C42,54 52,48 54,30" fill="none" stroke="${b}" stroke-width="2.2" stroke-linecap="round"/>`;
  s += `<path d="M32,54 C31,68 34,82 30,98" fill="none" stroke="${b}" stroke-width="2" stroke-linecap="round"/>`;
  s += lupen(22, 70, -60, 17, 5.5, b) + lupen(42, 80, 58, 17, 5.5, b);
  return { vb: '0 0 64 100', s };
}
function stringSymbol(id, b, papir) {
  switch (id) {
    case 'kriz': return { vb: '0 0 60 100', s: `<rect x="24" y="0" width="12" height="100" fill="${b}"/><rect x="6" y="24" width="48" height="12" fill="${b}"/>` };
    case 'kriz_stihly': return { vb: '0 0 60 100', s: `<rect x="27.5" y="0" width="5" height="100" fill="${b}"/><rect x="10" y="25" width="40" height="5" fill="${b}"/>` };
    case 'kriz_zdobny': return { vb: '0 0 60 100', s: `<rect x="26" y="8" width="8" height="92" fill="${b}"/><rect x="8" y="26" width="44" height="8" fill="${b}"/>`
      + `<circle cx="30" cy="7" r="6.5" fill="${b}"/><circle cx="7" cy="30" r="6.5" fill="${b}"/><circle cx="53" cy="30" r="6.5" fill="${b}"/>` };
    case 'svice': return { vb: '0 0 40 100', s: `<path d="M20,2 C27,12 29,20 20,30 C11,20 13,12 20,2Z" fill="${b}"/>`
      + `<path d="M20,15 C23,20 23,24 20,27 C17,24 17,20 20,15Z" fill="${papir}"/>`
      + `<rect x="19.2" y="29" width="1.6" height="7" fill="${b}"/><rect x="10" y="35" width="20" height="63" rx="2" fill="${b}"/>` };
    case 'srdce': return { vb: '0 0 60 100', s: `<path d="M30,82 C12,66 3,54 3,40 C3,28 11,20 21,20 C26,20 29,23 30,27 C31,23 34,20 39,20 C49,20 57,28 57,40 C57,54 48,66 30,82Z" fill="${b}"/>` };
    case 'hvezda': return { vb: '0 0 100 100', s: `<path d="M50,8 L88,74 L12,74Z M50,92 L12,26 L88,26Z" fill="none" stroke="${b}" stroke-width="5" stroke-linejoin="round"/>` };
    case 'kotva': return { vb: '0 0 60 100', s: `<g fill="none" stroke="${b}" stroke-width="5" stroke-linecap="round">`
      + `<circle cx="30" cy="11" r="7"/><line x1="30" y1="18" x2="30" y2="92"/><line x1="15" y1="30" x2="45" y2="30"/>`
      + `<path d="M7,66 Q10,92 30,92 Q50,92 53,66"/></g><path d="M1,70 L7,60 L13,70Z M47,70 L53,60 L59,70Z" fill="${b}"/>` };
    case 'strom': return { vb: '0 0 80 100', s: `<path d="M36,98 L44,98 L42,62 L52,50 L49,47 L41.5,55 L41,42 L39,42 L38.5,57 L29,47 L26,50 L37,63Z" fill="${b}"/>`
      + `<g fill="${b}"><circle cx="40" cy="26" r="20"/><circle cx="22" cy="36" r="14"/><circle cx="58" cy="36" r="14"/><circle cx="30" cy="16" r="12"/><circle cx="52" cy="17" r="12"/></g>` };
    case 'hory': return { vb: '0 0 100 64', s: `<path d="M0,62 L32,8 L46,30 L60,14 L100,62Z" fill="${b}"/>`
      + `<path d="M32,8 L40,21.5 L35,19 L31,23 L26,18Z M60,14 L67,22.5 L62,21 L58,24 L54,21Z" fill="${papir}"/>` };
    case 'ratolest': return ratolest(b);
    case 'klas': return klas(b);
    case 'ruze': return ruze(b);
    case 'kriz_pravoslavny': return { vb: '0 0 60 100', s: `<g fill="${b}"><rect x="26" y="0" width="8" height="100"/><rect x="17" y="10" width="26" height="5"/>`
      + `<rect x="5" y="26" width="50" height="7"/><path d="M14,63 L46,72 L46,78.5 L14,69.5Z"/></g>` };
    case 'kriz_keltsky': return { vb: '0 0 60 100', s: `<rect x="25" y="0" width="10" height="100" fill="${b}"/><rect x="4" y="21" width="52" height="10" fill="${b}"/>`
      + `<circle cx="30" cy="26" r="14.5" fill="none" stroke="${b}" stroke-width="4"/>` };
    case 'kriz_paprsky': {
      let s = '';
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12, d1 = 9, d2 = i % 2 ? 17 : 23;
        s += `<line x1="${f2(30 + d1 * Math.cos(a))}" y1="${f2(28 + d1 * Math.sin(a))}" x2="${f2(30 + d2 * Math.cos(a))}" y2="${f2(28 + d2 * Math.sin(a))}" stroke="${b}" stroke-width="${i % 2 ? 0.7 : 1.1}" stroke-linecap="round"/>`;
      }
      return { vb: '0 0 60 100', s: s + `<rect x="27" y="4" width="6" height="96" fill="${b}"/><rect x="12" y="25" width="36" height="6" fill="${b}"/>` };
    }
    case 'srdce_obrys': return { vb: '0 0 60 100', s: `<path d="M30,80 C13,65 5,54 5,41 C5,30 12,22 21,22 C26,22 29,25 30,29 C31,25 34,22 39,22 C48,22 55,30 55,41 C55,54 47,65 30,80Z" fill="none" stroke="${b}" stroke-width="3.2" stroke-linejoin="round"/>` };
    case 'holubice': return { vb: '0 0 100 70', s: `<path d="M92,21 C86,16 79,16 74,20 C68,25 62,30 52,33 L22,44 L5,39 L14,50 L3,57 L27,53 C43,51 59,48 70,40 C76,35 80,30 83,26 C86,24 89,23 92,21Z" fill="${b}"/>`
      + `<path d="M62,33 C56,18 45,8 29,2 C34,12 38,20 40,27 C33,21 23,17 12,17 C23,25 34,31 47,35Z" fill="${b}"/><circle cx="80.5" cy="21" r="1.4" fill="${papir}"/>` };
    case 'motyl': return { vb: '0 0 80 70', s: `<g fill="${b}"><ellipse cx="23" cy="24" rx="18" ry="13" transform="rotate(-28 23 24)"/><ellipse cx="57" cy="24" rx="18" ry="13" transform="rotate(28 57 24)"/>`
      + `<ellipse cx="28" cy="48" rx="11" ry="9" transform="rotate(25 28 48)"/><ellipse cx="52" cy="48" rx="11" ry="9" transform="rotate(-25 52 48)"/><ellipse cx="40" cy="38" rx="2.8" ry="18"/></g>`
      + `<g fill="${papir}"><circle cx="21" cy="23" r="3.4"/><circle cx="59" cy="23" r="3.4"/><circle cx="28" cy="49" r="2.2"/><circle cx="52" cy="49" r="2.2"/></g>`
      + `<path d="M39,21 C37,13 33,8 28,6 M41,21 C43,13 47,8 52,6" fill="none" stroke="${b}" stroke-width="1.3" stroke-linecap="round"/>` };
    case 'pirko': {
      let s = `<path d="M27,3 C12,18 7,52 17,80 C19,83 21,83 22,80 C34,52 38,20 27,3Z" fill="${b}"/>`;
      s += `<path d="M20,98 C20,70 22,40 27,6" fill="none" stroke="${papir}" stroke-width="1.1"/><path d="M20,98 L20.5,82" stroke="${b}" stroke-width="1.6" stroke-linecap="round"/>`;
      for (const [y, st] of [[24, 1], [36, -1], [50, 1], [62, -1]]) s += `<path d="M${f2(21 + (y < 40 ? 3 : 1))},${y} l${st * 9},${-6}" stroke="${papir}" stroke-width=".9"/>`;
      return { vb: '0 0 40 100', s };
    }
    case 'venec': return venec(b);
    case 'ratolesti': { const r = ratolest(b).s; return { vb: '0 0 110 100', s: `<g transform="translate(46 0)">${r}</g><g transform="translate(64 0) scale(-1 1)">${r}</g>` }; }
    case 'tulipan': return { vb: '0 0 60 100', s: `<g fill="${b}"><path d="M30,8 C38,16 40,34 30,44 C20,34 22,16 30,8Z"/><path d="M30,45 C16,45 9,30 12,12 C20,18 26,27 30,45Z"/>`
      + `<path d="M30,45 C44,45 51,30 48,12 C40,18 34,27 30,45Z"/></g><path d="M30,44 C30,64 28,80 30,98" fill="none" stroke="${b}" stroke-width="2.2" stroke-linecap="round"/>` + lupen(22, 77, -32, 30, 6, b) };
    case 'kapka': return { vb: '0 0 60 100', s: `<path d="M30,10 C40,30 52,48 52,64 C52,78 42,88 30,88 C18,88 8,78 8,64 C8,48 20,30 30,10Z" fill="${b}"/><path d="M18,62 C18,72 23,78 30,80" fill="none" stroke="${papir}" stroke-width="2.4" stroke-linecap="round"/>` };
    case 'nekonecno': return { vb: '0 0 100 50', s: `<path d="M50,25 C62,8 90,8 90,25 C90,42 62,42 50,25 C38,8 10,8 10,25 C10,42 38,42 50,25Z" fill="none" stroke="${b}" stroke-width="5" stroke-linejoin="round"/>` };
    case 'zapad': {
      let s = `<path d="M24,46 A26,26 0 0 1 76,46Z" fill="${b}"/>`;
      for (let a = 200; a <= 340; a += 20) { const r = a * Math.PI / 180; s += `<line x1="${f2(50 + 31 * Math.cos(r))}" y1="${f2(46 + 31 * Math.sin(r))}" x2="${f2(50 + 41 * Math.cos(r))}" y2="${f2(46 + 41 * Math.sin(r))}" stroke="${b}" stroke-width="2.6" stroke-linecap="round"/>`; }
      return { vb: '0 0 100 60', s: s + `<rect x="6" y="48" width="88" height="3" rx="1.5" fill="${b}"/><rect x="20" y="54" width="60" height="2.4" rx="1.2" fill="${b}"/>` };
    }
    case 'mesic': return { vb: '0 0 80 70', s: `<circle cx="34" cy="38" r="26" fill="${b}"/><circle cx="46" cy="30" r="22" fill="${papir}"/>`
      + `<polygon points="${hvezdaBody(64, 14, 6, 2.5)}" fill="${b}"/><polygon points="${hvezdaBody(72, 34, 4, 1.7)}" fill="${b}"/><polygon points="${hvezdaBody(58, 52, 3, 1.3)}" fill="${b}"/>` };
    case 'hvezda5': return { vb: '0 0 100 100', s: `<polygon points="${hvezdaBody(50, 53, 46, 19)}" fill="${b}"/>` };
    case 'list': return { vb: '0 0 80 100', s: `<path d="M40,8 C60,20 74,38 72,58 C70,74 56,82 44,74 C42,72 41,70 40,68 C39,70 38,72 36,74 C24,82 10,74 8,58 C6,38 20,20 40,8Z" fill="${b}"/>`
      + `<path d="M40,66 L40,16 M40,44 L27,32 M40,44 L53,32 M40,57 L23,50 M40,57 L57,50" fill="none" stroke="${papir}" stroke-width="1.3" stroke-linecap="round"/><path d="M40,68 L40,98" stroke="${b}" stroke-width="2.4" stroke-linecap="round"/>` };
    default: return null;
  }
}
function hvezdaBody(cx, cy, R, r) {
  return Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; return f2(cx + q * Math.cos(a)) + ',' + f2(cy + q * Math.sin(a)); }).join(' ');
}
function venec(b) {
  const cx = 50, cy = 50, R = 34;
  let s = '';
  const vetev = (od, do_) => {
    const a0 = od * Math.PI / 180, a1 = do_ * Math.PI / 180, sm = Math.sign(a1 - a0);
    s += `<path d="M${f2(cx + R * Math.cos(a0))},${f2(cy + R * Math.sin(a0))} A${R},${R} 0 0 ${do_ > od ? 1 : 0} ${f2(cx + R * Math.cos(a1))},${f2(cy + R * Math.sin(a1))}" fill="none" stroke="${b}" stroke-width="1.6"/>`;
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * (i + 0.6) / n, tx = -Math.sin(a) * sm, ty = Math.cos(a) * sm;
      const ug = Math.atan2(ty, tx) * 180 / Math.PI + 90;
      for (const st of [-1, 1]) {
        const rr = R + st * 4.6;
        s += lupen(cx + rr * Math.cos(a) + tx * 1.5, cy + rr * Math.sin(a) + ty * 1.5, ug - st * 32, 12, 3.6, b);
      }
    }
  };
  vetev(100, 252); vetev(80, -72);
  s += `<path d="M50,84 C42,77 35,81 37,88 C39,92 45,90 50,84Z M50,84 C58,77 65,81 63,88 C61,92 55,90 50,84Z" fill="${b}"/>`
    + `<path d="M50,85 L44,98 M50,85 L56,98" stroke="${b}" stroke-width="2" stroke-linecap="round"/>`;
  return { vb: '0 0 100 100', s };
}
/* [id, název, skupina] */
const SYMBOLY = [
  ['zadny', 'Bez symbolu', ''],
  ['kriz', 'Kříž', 'vira'], ['kriz_stihly', 'Kříž štíhlý', 'vira'], ['kriz_zdobny', 'Kříž zdobený', 'vira'],
  ['kriz_paprsky', 'Kříž se zářením', 'vira'], ['kriz_pravoslavny', 'Kříž pravoslavný', 'vira'], ['kriz_keltsky', 'Kříž keltský', 'vira'],
  ['svice', 'Svíce', 'vira'], ['hvezda', 'Davidova hvězda', 'vira'], ['holubice', 'Holubice', 'vira'],
  ['ratolest', 'Ratolest', 'priroda'], ['ratolesti', 'Dvě ratolesti', 'priroda'], ['venec', 'Věnec', 'priroda'], ['klas', 'Klas', 'priroda'],
  ['ruze', 'Růže', 'priroda'], ['tulipan', 'Tulipán', 'priroda'], ['list', 'Lipový list', 'priroda'], ['strom', 'Strom', 'priroda'],
  ['hory', 'Hory', 'priroda'], ['zapad', 'Západ slunce', 'priroda'], ['mesic', 'Měsíc a hvězdy', 'priroda'],
  ['srdce', 'Srdce', 'ostatni'], ['srdce_obrys', 'Srdce obrys', 'ostatni'], ['motyl', 'Motýl', 'ostatni'], ['pirko', 'Pírko', 'ostatni'],
  ['kapka', 'Slza', 'ostatni'], ['nekonecno', 'Nekonečno', 'ostatni'], ['kotva', 'Kotva', 'ostatni'], ['hvezda5', 'Hvězda', 'ostatni'],
];
const SKUPINY_SYMBOLU = { vira: 'Víra', priroda: 'Příroda', ostatni: 'Ostatní' };
/** do SVG atributů jen platná barva #rgb / #rrggbb(aa) – data z importu nesmí vložit vlastní kód */
const barvaOk = (b, z) => /^#[0-9a-f]{3,8}$/i.test(String(b || '')) ? b : z;
function symbolSVG(id, barva, papir) {
  const x = stringSymbol(id, barvaOk(barva, '#111'), barvaOk(papir, '#fff'));
  if (!x) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x.vb}" role="img" aria-label="${(SYMBOLY.find(s => s[0] === id) || [])[1] || ''}">${x.s}</svg>`;
}
/** poměr výška/šířka symbolu (pro volně umístěné symboly) */
function symbolPomer(id) {
  const x = stringSymbol(id, '#000', '#fff');
  if (!x) return 1;
  const v = x.vb.split(' ').map(Number);
  return v[3] / v[2];
}

/* ---------- rámečky (SVG v mm – vektorově do tisku i PDF) ---------- */

const RAMY = [
  ['zadny', 'Bez rámečku'], ['linka', 'Tenká linka'], ['silna', 'Silná linka'], ['dvojita', 'Dvojitá linka'],
  ['dvojita_tenka', 'Dvě tenké linky'], ['silna_tenka', 'Silná a tenká linka'], ['trojita', 'Trojitá linka'],
  ['teckovana', 'Tečkovaná'], ['carkovana', 'Čárkovaná'], ['zaoblena', 'Zaoblená'], ['vykrojena', 'Vykrojené rohy'],
  ['ozdobna', 'Ozdobná s kosočtverci'], ['rohy', 'Rohové linky'], ['rohy_ozdobne', 'Ozdobné rohy'],
  ['okraj', 'Černý okraj'], ['okraj_linka', 'Černý okraj a linka'], ['okraj_zaobleny', 'Černý okraj zaoblený'],
  ['pruh', 'Pruh vlevo'], ['ramec_pruh', 'Pruh vlevo a linka'], ['pruh_nahore', 'Pruh nahoře'], ['pruhy', 'Pruhy nahoře a dole'],
];
/** o = { typ, barva, sila (násobek tloušťky), odsaz (mm od okraje), spad (mm spadávky – rám se rozšíří až do ní) } */
function ramSvg(w, h, o) {
  o = o || {};
  const typ = o.typ || 'zadny';
  if (typ === 'zadny' || !RAMY.some(r => r[0] === typ)) return '';
  const cis = (v, z, min, max) => { v = +v; return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : z; };
  const b = barvaOk(o.barva, '#111'), k = cis(o.sila, 1, 0.1, 5), s = cis(o.spad, 0, 0, 20);
  const od = Math.min(cis(o.odsaz, 5, 0, 60), Math.min(w, h) / 2 - 3 * k - 1);
  const W = w + 2 * s, H = h + 2 * s;
  const obd = (i, sw, navic) => (w - 2 * i - sw < 1 || h - 2 * i - sw < 1) ? '' : `<rect x="${f2(s + i + sw / 2)}" y="${f2(s + i + sw / 2)}" width="${f2(Math.max(1, w - 2 * i - sw))}" height="${f2(Math.max(1, h - 2 * i - sw))}" fill="none" stroke="${b}" stroke-width="${f2(sw)}"${navic || ''}/>`;
  const vykroj = (i, sw, r) => {
    const x0 = s + i + sw / 2, y0 = x0, x1 = s + w - i - sw / 2, y1 = s + h - i - sw / 2;
    if (x1 - x0 < 1 || y1 - y0 < 1) return '';
    r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
    return `<path d="M${f2(x0 + r)},${f2(y0)} H${f2(x1 - r)} A${f2(r)},${f2(r)} 0 0 0 ${f2(x1)},${f2(y0 + r)} V${f2(y1 - r)} A${f2(r)},${f2(r)} 0 0 0 ${f2(x1 - r)},${f2(y1)}`
      + ` H${f2(x0 + r)} A${f2(r)},${f2(r)} 0 0 0 ${f2(x0)},${f2(y1 - r)} V${f2(y0 + r)} A${f2(r)},${f2(r)} 0 0 0 ${f2(x0 + r)},${f2(y0)}Z" fill="none" stroke="${b}" stroke-width="${f2(sw)}"/>`;
  };
  const zaobl = (x0, y0, x1, y1, r) => (r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2)), `M${f2(x0 + r)},${f2(y0)} H${f2(x1 - r)} A${f2(r)},${f2(r)} 0 0 1 ${f2(x1)},${f2(y0 + r)} V${f2(y1 - r)} A${f2(r)},${f2(r)} 0 0 1 ${f2(x1 - r)},${f2(y1)}`
    + ` H${f2(x0 + r)} A${f2(r)},${f2(r)} 0 0 1 ${f2(x0)},${f2(y1 - r)} V${f2(y0 + r)} A${f2(r)},${f2(r)} 0 0 1 ${f2(x0 + r)},${f2(y0)}Z`);
  const okraj = t => `<path d="M0,0 H${f2(W)} V${f2(H)} H0Z M${f2(s + t)},${f2(s + t)} V${f2(s + h - t)} H${f2(s + w - t)} V${f2(s + t)}Z" fill="${b}" fill-rule="evenodd"/>`;
  const rohy = (kresli) => [[1, 1, s + od, s + od], [-1, 1, s + w - od, s + od], [1, -1, s + od, s + h - od], [-1, -1, s + w - od, s + h - od]]
    .map(([sx, sy, x, y]) => `<g transform="translate(${f2(x)} ${f2(y)}) scale(${sx} ${sy})">${kresli}</g>`).join('');
  const L = Math.min(w, h) * 0.16;
  let g = '';
  switch (typ) {
    case 'linka': g = obd(od, 0.35 * k); break;
    case 'silna': g = obd(od, 1.1 * k); break;
    case 'dvojita': g = obd(od, 0.55 * k) + obd(od + 1.5 * k, 0.55 * k); break;
    case 'dvojita_tenka': g = obd(od, 0.25 * k) + obd(od + 1.6 * k, 0.25 * k); break;
    case 'silna_tenka': g = obd(od, 1.2 * k) + obd(od + 2.6 * k, 0.3 * k); break;
    case 'trojita': g = obd(od, 0.22 * k) + obd(od + 1.1 * k, 0.22 * k) + obd(od + 2.2 * k, 0.22 * k); break;
    case 'teckovana': g = obd(od, 0.7 * k, ` stroke-dasharray="0 ${f2(1.7 * k)}" stroke-linecap="round"`); break;
    case 'carkovana': g = obd(od, 0.4 * k, ` stroke-dasharray="${f2(3 * k)} ${f2(1.8 * k)}"`); break;
    case 'zaoblena': g = obd(od, 0.45 * k, ` rx="${f2(4 * k)}"`) + obd(od + 1.5 * k, 0.2 * k, ` rx="${f2(3 * k)}"`); break;
    case 'vykrojena': g = vykroj(od, 0.5 * k, 6 * k) + vykroj(od + 1.6 * k, 0.22 * k, 6 * k); break;
    case 'ozdobna': {
      const d = 2.2 * k, x0 = s + od, y0 = s + od, x1 = s + w - od, y1 = s + h - od;
      const kos = (x, y) => `<path d="M${f2(x)},${f2(y - d)} L${f2(x + d)},${f2(y)} L${f2(x)},${f2(y + d)} L${f2(x - d)},${f2(y)}Z" fill="${b}"/>`;
      g = obd(od, 0.35 * k) + obd(od + 1.8 * k, 0.2 * k)
        + [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]].map(([x, y]) => kos(x, y)).join('');
      break;
    }
    case 'rohy': g = rohy(`<path d="M0,${f2(L)} V0 H${f2(L)}" fill="none" stroke="${b}" stroke-width="${f2(0.45 * k)}"/>`); break;
    case 'rohy_ozdobne': {
      const m = 1.8 * k, l2 = L * 0.55;
      g = rohy(`<path d="M0,${f2(L)} V0 H${f2(L)} M${f2(m)},${f2(m + l2)} V${f2(m)} H${f2(m + l2)}" fill="none" stroke="${b}" stroke-width="${f2(0.4 * k)}"/>`
        + `<path d="M${f2(m)},${f2(m + l2 * 0.6)} A${f2(l2 * 0.6)},${f2(l2 * 0.6)} 0 0 0 ${f2(m + l2 * 0.6)},${f2(m)}" fill="none" stroke="${b}" stroke-width="${f2(0.3 * k)}"/>`
        + `<circle cx="${f2(m + l2 + 1.6 * k)}" cy="${f2(m)}" r="${f2(0.55 * k)}" fill="${b}"/><circle cx="${f2(m)}" cy="${f2(m + l2 + 1.6 * k)}" r="${f2(0.55 * k)}" fill="${b}"/>`
        + `<circle cx="${f2(L + 1.6 * k)}" cy="0" r="${f2(0.7 * k)}" fill="${b}"/><circle cx="0" cy="${f2(L + 1.6 * k)}" r="${f2(0.7 * k)}" fill="${b}"/>`);
      break;
    }
    case 'okraj': g = okraj(4 * k); break;
    case 'okraj_linka': g = okraj(3 * k) + obd(3 * k + 2.6, 0.3 * k); break;
    case 'okraj_zaobleny': { const t = 5 * k; g = `<path d="M0,0 H${f2(W)} V${f2(H)} H0Z ${zaobl(s + t, s + t, s + w - t, s + h - t, 6 * k)}" fill="${b}" fill-rule="evenodd"/>`; break; }
    case 'pruh': g = `<rect x="0" y="0" width="${f2(s + 7 * k)}" height="${f2(H)}" fill="${b}"/>`; break;
    case 'ramec_pruh': g = `<rect x="0" y="0" width="${f2(s + 6 * k)}" height="${f2(H)}" fill="${b}"/>`
      + (w - 6 * k - 2.5 - od > 1 && h - 2 * od > 1 ? `<rect x="${f2(s + 6 * k + 2.5)}" y="${f2(s + od)}" width="${f2(w - 6 * k - 2.5 - od)}" height="${f2(h - 2 * od)}" fill="none" stroke="${b}" stroke-width="${f2(0.35 * k)}"/>` : ''); break;
    case 'pruh_nahore': g = `<rect x="0" y="0" width="${f2(W)}" height="${f2(s + 9 * k)}" fill="${b}"/>`; break;
    case 'pruhy': g = `<rect x="0" y="0" width="${f2(W)}" height="${f2(s + 6 * k)}" fill="${b}"/><rect x="0" y="${f2(s + h - 6 * k)}" width="${f2(W)}" height="${f2(s + 6 * k)}" fill="${b}"/>`; break;
  }
  return `<svg class="ram" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f2(W)} ${f2(H)}" preserveAspectRatio="none" style="position:absolute;left:0;top:0;width:${f2(W)}mm;height:${f2(H)}mm">${g}</svg>`;
}
/** kolik mm navíc musí obsah ustoupit od okraje kvůli plným plochám rámečku */
function ramOdstup(typ, sila) {
  const k = +sila || 1, z = { l: 0, t: 0, r: 0, b: 0 };
  switch (typ) {
    case 'okraj': z.l = z.t = z.r = z.b = 4 * k; break;
    case 'okraj_linka': z.l = z.t = z.r = z.b = 3 * k + 2.6; break;
    case 'okraj_zaobleny': z.l = z.t = z.r = z.b = 5 * k; break;
    case 'pruh': z.l = 7 * k; break;
    case 'ramec_pruh': z.l = 6 * k + 2.5; break;
    case 'pruh_nahore': z.t = 9 * k; break;
    case 'pruhy': z.t = z.b = 6 * k; break;
  }
  return z;
}

/* ---------- oddělovače mezi částmi ---------- */

const ODDELOVACE = [
  ['zadny', 'Bez oddělovače'], ['linka', 'Linka'], ['kratka', 'Krátká linka'], ['dvojita', 'Dvojitá linka'], ['tecky', 'Tři tečky'],
  ['koso', 'Linka s kosočtvercem'], ['ornament', 'Ozdobná linka'], ['list', 'Linka s lístkem'], ['kriz', 'Linka s křížkem'],
];
function oddelovacSvg(typ, b) {
  b = barvaOk(b, '#111');
  let g = '';
  const car = (x1, x2, y, sw) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${b}" stroke-width="${sw}" stroke-linecap="round"/>`;
  switch (typ) {
    case 'linka': g = car(2, 118, 5, 0.7); break;
    case 'kratka': g = car(38, 82, 5, 0.8); break;
    case 'dvojita': g = car(22, 98, 3.9, 0.55) + car(22, 98, 6.1, 0.55); break;
    case 'tecky': g = `<g fill="${b}"><circle cx="48" cy="5" r="1.4"/><circle cx="60" cy="5" r="1.4"/><circle cx="72" cy="5" r="1.4"/></g>`; break;
    case 'koso': g = car(12, 53, 5, 0.6) + car(67, 108, 5, 0.6) + `<path d="M60,1.3 L63.7,5 L60,8.7 L56.3,5Z" fill="${b}"/>`; break;
    case 'ornament': g = `<path d="M6,5 L52,4.3 L52,5.7Z M114,5 L68,4.3 L68,5.7Z" fill="${b}"/><path d="M60,2 L63,5 L60,8 L57,5Z" fill="${b}"/>`
      + `<circle cx="54.5" cy="5" r=".9" fill="${b}"/><circle cx="65.5" cy="5" r=".9" fill="${b}"/>`; break;
    case 'list': g = car(10, 48, 5, 0.6) + car(72, 110, 5, 0.6) + lupen(60, 5, 90, 18, 3.6, b); break;
    case 'kriz': g = car(10, 53, 5, 0.6) + car(67, 110, 5, 0.6) + `<rect x="59.2" y=".5" width="1.6" height="9" fill="${b}"/><rect x="56.3" y="2.6" width="7.4" height="1.6" fill="${b}"/>`; break;
    default: return '';
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 10" preserveAspectRatio="xMidYMid meet">${g}</svg>`;
}

/* ---------- formáty a tisk ---------- */

const FORMATY = {
  a5n: { nazev: 'A5 na šířku – 210 × 148 mm', w: 210, h: 148 },
  a5v: { nazev: 'A5 na výšku – 148 × 210 mm', w: 148, h: 210 },
  a4v: { nazev: 'A4 na výšku – 210 × 297 mm', w: 210, h: 297 },
  a4n: { nazev: 'A4 na šířku – 297 × 210 mm', w: 297, h: 210 },
  a3v: { nazev: 'A3 plakát na vývěsku – 297 × 420 mm', w: 297, h: 420 },
  a6n: { nazev: 'A6 pohlednice – 148 × 105 mm', w: 148, h: 105 },
  dl: { nazev: 'DL do obálky – 210 × 99 mm', w: 210, h: 99 },
  noviny: { nazev: 'Do novin – 100 × 70 mm', w: 100, h: 70 },
  ctverec: { nazev: 'Čtverec (sociální sítě) – 120 × 120 mm', w: 120, h: 120 },
  vlastni: { nazev: 'Vlastní rozměr…', w: 0, h: 0 },
};
function rozmer(d) {
  const f = FORMATY[d.format] || FORMATY.a5n;
  if (d.format !== 'vlastni') return { w: f.w, h: f.h };
  const omez = (x, z) => Math.min(420, Math.max(40, +x || z));
  return { w: omez(d.vlastniW, 150), h: omez(d.vlastniH, 100) };
}
/** výchozí velikost písma v pt podle plochy (A5 = 10,5 pt) */
const zakladPt = (w, h) => f2(10.5 * Math.sqrt((w * h) / (210 * 148)));

/** kolik kusů w×h se vejde na A4 (na výšku či na šířku, bez otáčení) */
function rozvrhTisku(w, h) {
  const moznosti = [[210, 297], [297, 210]].map(([LW, LH]) => {
    const sl = Math.floor((LW + 0.5) / w), ra = Math.floor((LH + 0.5) / h);
    return { listW: LW, listH: LH, sl, ra, n: sl * ra, ox: f2((LW - sl * w) / 2), oy: f2((LH - ra * h) / 2) };
  });
  return moznosti[1].n > moznosti[0].n ? moznosti[1] : moznosti[0];
}

/* ---------- skladba oznámení ---------- */

const CHYBI = (t) => `⟦${t}⟧`;   // nevyplněný údaj – v náhledu zvýrazněný
const najdi = (tab, id) => (tab.find(x => x[0] === id) || tab[0]);

function jmenoCele(d) {
  const z = [d.titulPred, d.jmeno, d.prijmeni].map(s => String(s || '').trim()).filter(Boolean).join(' ');
  const za = String(d.titulZa || '').trim();
  return (z || CHYBI('jméno a příjmení')) + (za ? ', ' + za : '');
}
function vztahyText(d) {
  const z = d.pohlavi === 'z';
  const pole = (d.vztahy || []).map(id => { const v = VZTAHY.find(x => x[0] === id); return v ? v[z ? 2 : 1] : ''; });
  String(d.vztahyVlastni || '').split(',').map(s => s.trim()).filter(Boolean).forEach(s => pole.push(s));
  return seznam(pole);
}
function privlastekText(d) { return najdi(PRIVLASTKY, d.privlastek)[d.pohlavi === 'z' ? 2 : 1]; }

function uvodAuto(d, dnes) {
  const z = d.pohlavi === 'z';
  const kdo = [privlastekText(d), vztahyText(d)].filter(Boolean).join(' ');
  if (d.druh === 'podekovani') {
    const kdy = datum(d.obradDatum) ? ` dne ${datumSlovy(d.obradDatum)}` : '';
    const s = sSe([privlastek7(privlastekText(d), z), z ? 'zesnulou' : 'zesnulým'].filter(Boolean).join(' '));
    return `Děkujeme všem příbuzným, přátelům a známým, kteří se${kdy} přišli naposledy rozloučit ${s}.`;
  }
  if (d.druh === 'vzpominka') {
    const den = datum(d.vzpominkaDatum) ? datumSlovy(d.vzpominkaDatum) : CHYBI('datum vzpomínky');
    if (d.vzpominkaTyp === 'narozeniny') {
      const r = rozdil(d.narozeni, d.vzpominkaDatum);
      const n = r ? `${r.roky}${NBSP}${r.roky === 1 ? 'roku' : 'let'}` : CHYBI('kolik let');
      return rod(`Dne ${den} by se {dožil|dožila} ${n} ${kdo}`.trim(), z);
    }
    const r = rozdil(d.umrti, d.vzpominkaDatum);
    const kolik = r && r.roky > 0 ? uplynuti(r.roky, d.vzpominkaDatum, dnes) : CHYBI('uplyne N let');
    return rod(`Dne ${den} ${kolik}, kdy nás navždy {opustil|opustila} ${kdo}`.trim(), z);
  }
  let sl = SLOVESA[d.sloveso] || SLOVESA.opustil;
  if (/tiše/.test(OKOLNOSTI[d.okolnost] || '') && /^tiše /.test(sl.t)) sl = { nas: sl.nas, t: sl.t.replace(/^tiše /, '') };
  const kdy = 'dne ' + (datum(d.umrti) ? datumSlovy(d.umrti) : CHYBI('datum úmrtí'));
  // „zaopatřen svátostmi“ patří za sloveso jako vsuvka: „…navždy opustil, zaopatřen svátostmi, náš milovaný…“
  const vsuvka = d.okolnost === 'zaopatren';
  const pred = vsuvka ? '' : (OKOLNOSTI[d.okolnost] || '');
  const sloveso = vsuvka ? sl.t + ', ' + OKOLNOSTI.zaopatren + (kdo ? ',' : '') : sl.t;
  const casti = [pred, vekText(d.narozeni, d.umrti, d.vek), sloveso, kdo].filter(Boolean).join(' ');
  const uvod = UVODY[d.uvod] !== undefined ? UVODY[d.uvod] : UVODY.bolest;
  const veta = uvod
    ? `${uvod} ${sl.nas ? 'nás ' : ''}${kdy} ${casti}`
    : `${kdy[0].toUpperCase()}${kdy.slice(1)} ${sl.nas ? 'nás ' : ''}${casti}`;
  return rod(veta, z);
}

function rozlouceniAuto(d) {
  if (d.druh !== 'parte') return '';
  const z = d.pohlavi === 'z';
  const vzor = OBRADY[d.obradTyp] !== undefined ? OBRADY[d.obradTyp] : OBRADY.rozlouceni;
  const den = datum(d.obradDatum) ? `${denSPredlozkou(d.obradDatum)} ${datumSlovy(d.obradDatum)}` : CHYBI('den a datum');
  const cas = casText(d.obradCas, d.casStyl);
  const kdy = `**${den}${cas ? ' ' + cas : ''}**`;
  const kde = String(d.obradMisto || '').trim();
  let t = vzor ? vzor.replace('%KDY%', kdy).replace('%KDE%', kde ? ' ' + kde : '') : '';
  const ul = ULOZENI[d.ulozeni] || '';
  if (ul) {
    const km = String(d.ulozeniMisto || '').trim();
    t = (t ? t + ' ' : '') + ul.replace('%KDE%', km ? ' ' + km : '');
  }
  // „hod.“ na konci věty nesmí dostat druhou tečku („hod.**.“)
  return rod(t, z).replace(/\.(\*\*)?\.(?=\s|$)/g, '.$1');
}

function datumRadek(d) {
  const n = d.narozeni, u = d.umrti;
  if (datum(n) && datum(u) && !rozdil(n, u) && d.dataStyl && d.dataStyl !== 'zadny') return CHYBI('datum úmrtí je před datem narození');
  switch (d.dataStyl) {
    case 'hvezda': return [datum(n) ? `*${NBSP}${datumCisly(n)}` : '', datum(u) ? `†${NBSP}${datumCisly(u)}` : ''].filter(Boolean).join('   ');
    case 'slovy': return [datum(n) ? `*${NBSP}${datumSlovy(n)}` : '', datum(u) ? `†${NBSP}${datumSlovy(u)}` : ''].filter(Boolean).join('   ');
    case 'pomlcka': return [datumCisly(n), datumCisly(u)].filter(Boolean).join(' – ');
    case 'roky': return [datum(n) ? datum(n).r : '', datum(u) ? datum(u).r : ''].filter(Boolean).join(' – ');
    default: return '';
  }
}

function prosbyTexty(d) {
  const z = d.pohlavi === 'z', out = [];
  if (d.druh === 'parte') {
    const p = d.podekovani === 'vlastni' ? d.podekovaniVlastni : PODEKOVANI[d.podekovani];
    if (p && String(p).trim()) out.push(rod(p, z));
  }
  if (d.druh === 'podekovani') out.push('Děkujeme také za projevy soustrasti a květinové dary.');
  if (String(d.prosba || '').trim()) out.push(rod(d.prosba.trim(), z));
  return out;
}

const PORADI = {
  parte: ['symbol', 'nadpis', 'vers', 'uvod', 'foto', 'jmeno', 'data', 'rozlouceni', 'prosby', 'vzpomente', 'pozustali', 'adresa'],
  podekovani: ['symbol', 'nadpis', 'vers', 'foto', 'jmeno', 'data', 'uvod', 'prosby', 'pozustali', 'adresa'],
  vzpominka: ['symbol', 'nadpis', 'vers', 'uvod', 'foto', 'jmeno', 'data', 'prosby', 'vzpomente', 'pozustali', 'adresa'],
};
const CASTI = [
  ['symbol', 'Symbol'], ['nadpis', 'Nadpis'], ['vers', 'Verš'], ['uvod', 'Úvodní text'], ['foto', 'Fotografie'],
  ['jmeno', 'Jméno'], ['data', 'Data narození a úmrtí'], ['rozlouceni', 'Rozloučení'], ['prosby', 'Poděkování a prosby'],
  ['vzpomente', 'Vzpomeňte s námi'], ['pozustali', 'Pozůstalí'], ['adresa', 'Adresa'],
];

/** sestaví bloky oznámení v pořadí podle druhu; prázdné a skryté vynechá */
function sestav(d, dnes) {
  const z = d.pohlavi === 'z', skryte = d.skryte || {}, rucne = d.rucne || {};
  const bloky = [];
  for (const id of PORADI[d.druh] || PORADI.parte) {
    if (skryte[id]) continue;
    let b = null;
    switch (id) {
      case 'symbol': if (d.symbol && d.symbol !== 'zadny') b = {}; break;
      case 'nadpis': { const t = String(d.nadpis || '').trim(); if (t) b = { text: rod(t, z) }; break; }
      case 'vers': { const t = String(d.vers || '').trim(); if (t) b = { text: rod(t, z), autor: String(d.versAutor || '').trim() }; break; }
      case 'uvod': { const t = rucne.uvod != null ? rod(rucne.uvod, z) : uvodAuto(d, dnes); if (t.trim()) b = { text: t }; break; }
      case 'foto': { const o = (d.objekty || []).find(x => x.typ === 'obrazek' && x.umisteni === 'nahore' && !x.skryty); if (o) b = { obj: o.id }; break; }
      case 'jmeno': b = {
        osloveni: d.osloveni ? (z ? 'paní' : 'pan') : '',
        jmeno: jmenoCele(d),
        rozena: z && String(d.rozena || '').trim() ? 'roz.' + NBSP + d.rozena.trim() : '',
        podtitul: rod(String(d.podtitul || '').trim(), z),
      }; break;
      case 'data': { const t = datumRadek(d); if (t) b = { text: t }; break; }
      case 'rozlouceni': { const t = rucne.rozlouceni != null ? rod(rucne.rozlouceni, z) : rozlouceniAuto(d); if (t.trim()) b = { text: t }; break; }
      case 'prosby': { const p = prosbyTexty(d); if (p.length) b = { texty: p }; break; }
      case 'vzpomente': { const t = d.vzpomente === 'vlastni' ? d.vzpomenteVlastni : VZPOMENTE[d.vzpomente]; if (t && String(t).trim()) b = { text: rod(t, z) }; break; }
      case 'pozustali': {
        const radky = String(d.pozustali || '').split('\n').map(s => s.trim()).filter(Boolean);
        const nadpis = String(d.pozustaliNadpis || '').trim();
        if (radky.length || nadpis) b = { nadpis, radky, sloupce: +d.pozustaliSloupce === 2 && radky.length > 1 ? 2 : 1 };
        break;
      }
      case 'adresa': { const t = String(d.adresa || '').trim(); if (t) b = { text: t }; break; }
    }
    if (b) { b.id = id; bloky.push(b); }
  }
  // oddělovače
  const kde = d.oddKde || {};
  if (d.oddelovac && d.oddelovac !== 'zadny') {
    const vlozZa = (id, za) => { const i = bloky.findIndex(b => b.id === id); if (za ? i >= 0 && i < bloky.length - 1 : i > 0) bloky.splice(za ? i + 1 : i, 0, { id: 'odd' }); };
    if (kde.vers) vlozZa('vers', true);
    if (kde.jmeno) vlozZa(bloky.some(b => b.id === 'data') ? 'data' : 'jmeno', true);
    if (kde.rozlouceni) vlozZa('rozlouceni', true);
    if (kde.pozustali && bloky.findIndex(b => b.id === 'pozustali') > 0) vlozZa('pozustali', false);
    for (let i = bloky.length - 1; i > 0; i--) if (bloky[i].id === 'odd' && bloky[i - 1].id === 'odd') bloky.splice(i, 1);
  }
  return bloky;
}

/* lehký zápis: **tučně**, nový řádek = <br>; ⟦chybí⟧ = zvýraznění */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function naHtml(text) {
  return esc(text)
    .replace(/\*\*([^\n]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/__([^_\n]+)__/g, '<u>$1</u>')
    .replace(/⟦([^⟧]*)⟧/g, '<span class="chybi">[$1]</span>')
    .replace(/\n/g, '<br>');
}
const bezZnacek = text => String(text).replace(/\*\*([^\n]+?)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/__([^_\n]+)__/g, '$1').replace(/⟦([^⟧]*)⟧/g, '[$1]').replace(/\u00a0/g, ' ');

/** oznámení jako prostý text (do zprávy, na sociální sítě) */
function prostyText(d, dnes) {
  const out = [];
  for (const b of sestav(d, dnes)) {
    switch (b.id) {
      case 'jmeno': out.push([b.osloveni, b.jmeno, b.rozena, b.podtitul].filter(Boolean).join('\n')); break;
      case 'vers': out.push(b.text + (b.autor ? '\n(' + b.autor + ')' : '')); break;
      case 'prosby': out.push(b.texty.join('\n')); break;
      case 'pozustali': out.push([b.nadpis, ...b.radky].filter(Boolean).join('\n')); break;
      case 'symbol': case 'foto': case 'odd': break;
      default: out.push(b.text);
    }
  }
  return bezZnacek(out.filter(Boolean).join('\n\n'));
}

const PARTE = {
  NBSP, MESICE, VZTAHY, PRIVLASTKY, UVODY, SLOVESA, OKOLNOSTI, OBRADY, ULOZENI, PODEKOVANI, VZPOMENTE,
  NADPISY_POZUSTALYCH, VERSE, SYMBOLY, FORMATY, CASTI, PORADI,
  datum, datumSlovy, datumCisly, denSPredlozkou, casText, rozdil, vekText, uplynuti, rod, seznam,
  privlastek7, sSe, jmenoCele, vztahyText, uvodAuto, rozlouceniAuto, datumRadek, prosbyTexty,
  sestav, naHtml, bezZnacek, prostyText, symbolSVG, symbolPomer, rozmer, zakladPt, rozvrhTisku, esc,
  SKUPINY_SYMBOLU, RAMY, ramSvg, ramOdstup, ODDELOVACE, oddelovacSvg, barvaOk,
};
if (typeof module !== 'undefined' && module.exports) module.exports = PARTE;
koren.PARTE = PARTE;
})(typeof window !== 'undefined' ? window : globalThis);
