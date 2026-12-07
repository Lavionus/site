/* Generátor smutečních oznámení – aplikace: stav, editor, náhled, volné prvky (obrázky, symboly, texty),
   zpět/vpřed, šablony, tisk (1 kus / více na A4 / pro tiskárnu se spadávkou), PNG, návrhy, export. */
(function () {
'use strict';
const P = window.PARTE, O = window.OBRAZKY;
const $ = id => document.getElementById(id);
const dlg = () => window.Dialog || { info: t => console.log(t), chyba: t => console.error(t), potvrd: async () => true, zeptej: async (t, v) => v };
const KLIC = 'webapp_smutecni_oznameni', KLIC_NAVRHY = 'webapp_smutecni_oznameni_navrhy';
const PX_MM = 96 / 25.4;
const f1 = n => Math.round(n * 10) / 10;

/* ---------- typografie po částech ---------- */
const STYLY_VYCHOZI = {
  jmeno: { vel: 2.4, pismo: 'jmeno', tucne: true }, osloveni: { vel: 0.95 }, rozena: { vel: 0.95 }, podtitul: { vel: 0.92, kurziva: true },
  nadpis: { vel: 1.7, pismo: 'jmeno', rozpal: 0.06 }, vers: { vel: 0.95, kurziva: true }, uvod: { vel: 1 }, data: { vel: 1, rozpal: 0.03 },
  rozlouceni: { vel: 1 }, prosby: { vel: 1 }, vzpomente: { vel: 1 }, pozNadpis: { vel: 1, kurziva: true }, pozustali: { vel: 1 }, adresa: { vel: 0.8 },
};
const CASTI_STYLU = [['jmeno', 'Jméno'], ['osloveni', '„pan / paní“'], ['rozena', 'Rozená'], ['podtitul', 'Řádek pod jménem'], ['nadpis', 'Nadpis'],
  ['vers', 'Verš'], ['uvod', 'Úvodní text'], ['data', 'Data narození a úmrtí'], ['rozlouceni', 'Rozloučení'], ['prosby', 'Poděkování a prosby'],
  ['vzpomente', 'Vzpomeňte s námi'], ['pozNadpis', 'Nadpis pozůstalých'], ['pozustali', 'Pozůstalí'], ['adresa', 'Adresa']];
const stylZaklad = k => Object.assign({ vel: 1, pismo: 'text', kurziva: false, tucne: false, velka: false, rozpal: 0, barva: '' }, STYLY_VYCHOZI[k]);

/* ---------- výchozí stav, šablony ---------- */
const VYCHOZI = {
  verze: 2, druh: 'parte', pohlavi: 'm', osloveni: true, titulPred: '', jmeno: 'Josef', prijmeni: 'Novák', titulZa: '', rozena: '', podtitul: '',
  narozeni: '1942-03-12', umrti: '2026-12-03', dataStyl: 'hvezda',
  uvod: 'bolest', sloveso: 'opustil', okolnost: 'dlouha', vek: 'vek', privlastek: 'milovany',
  vztahy: ['manzel', 'tatinek', 'dedecek', 'pradedecek'], vztahyVlastni: '',
  nadpis: '', vers: 'Kdo v srdci žije, neumírá.', versAutor: '', versIdx: 0,
  obradTyp: 'rozlouceni', obradDatum: '2026-12-11', obradCas: '13:00', casStyl: 'hodin',
  obradMisto: 'v obřadní síni krematoria v Kolíně', ulozeni: 'zadne', ulozeniMisto: '',
  podekovani: 'soustrast', podekovaniVlastni: '', prosba: '', vzpomente: 'znali', vzpomenteVlastni: '',
  vzpominkaTyp: 'umrti', vzpominkaDatum: '',
  pozustaliNadpis: 'Zarmoucená rodina',
  pozustali: 'manželka Marie\nsyn Petr s manželkou Janou\ndcera Eva s manželem Pavlem\nvnoučata Tomáš, Lucie a Jakub\npravnučka Anička',
  pozustaliSloupce: 1, adresa: '',
  rucne: {}, skryte: {}, objekty: [], styly: {},
  sablona: 'klasicke', format: 'a5n', vlastniW: 150, vlastniH: 100,
  fText: 'EB Garamond', fJmeno: 'Cormorant Garamond',
  velikost: 1, radkovani: 1.45, mezery: 0.75, okraj: 14, prizpusobit: 'vyplnit', zarovnani: 'stred', rozlozeni: 'stred',
  ram: 'okraj_linka', ramSila: 1, ramOdsaz: 5, paska: 'zadna', paskaSila: 1,
  symbol: 'kriz', symbolVel: 3.2, symbolBarva: '',
  oddelovac: 'zadny', oddKde: { vers: true, jmeno: false, rozlouceni: false, pozustali: false }, oddBarva: '', oddSirka: 9,
  barva: '#111111', inkoust: '#1a1a1a', papir: '#ffffff',
  tiskRezim: 'jeden', tiskZnacky: true, pngDpi: 300,
};
const VZHLED = { paska: 'zadna', paskaSila: 1, barva: '#111111', inkoust: '#1a1a1a', papir: '#ffffff', zarovnani: 'stred', ramSila: 1, ramOdsaz: 5, symbolBarva: '', oddelovac: 'zadny' };
const SABLONY = {
  klasicke: { nazev: 'Klasické – černý okraj a kříž', ram: 'okraj_linka', symbol: 'kriz', fText: 'EB Garamond', fJmeno: 'Cormorant Garamond' },
  paska: { nazev: 'Se smuteční páskou v rohu', ram: 'linka', paska: 'vlevo', symbol: 'kriz_stihly', fText: 'PT Serif', fJmeno: 'PT Serif', jmenoVelka: true },
  slavnostni: { nazev: 'Slavnostní – zdobený kříž', ram: 'dvojita', symbol: 'kriz_zdobny', fText: 'EB Garamond', fJmeno: 'Cinzel', oddelovac: 'koso' },
  zareni: { nazev: 'Kříž se zářením, vykrojené rohy', ram: 'vykrojena', symbol: 'kriz_paprsky', fText: 'Cormorant Garamond', fJmeno: 'Cormorant Garamond', oddelovac: 'ornament' },
  pravoslavne: { nazev: 'Pravoslavné', ram: 'silna_tenka', symbol: 'kriz_pravoslavny', fText: 'EB Garamond', fJmeno: 'Cinzel' },
  svice: { nazev: 'Se svící', ram: 'okraj', symbol: 'svice', fText: 'PT Serif', fJmeno: 'Playfair Display' },
  holubice: { nazev: 'Holubice, ozdobný rámeček', ram: 'ozdobna', symbol: 'holubice', fText: 'Cormorant Garamond', fJmeno: 'Cormorant Garamond', oddelovac: 'tecky' },
  civilni: { nazev: 'Civilní – ratolest', ram: 'dvojita_tenka', symbol: 'ratolest', fText: 'Lora', fJmeno: 'Playfair Display' },
  venec: { nazev: 'Věnec, zaoblený rámeček', ram: 'zaoblena', symbol: 'venec', fText: 'Lora', fJmeno: 'Parisienne', jmenoTucne: false, oddelovac: 'list' },
  jemne: { nazev: 'Jemné – růže, krémový papír', ram: 'linka', symbol: 'ruze', fText: 'Cormorant Garamond', fJmeno: 'Great Vibes', barva: '#6b6b6b', inkoust: '#333333', papir: '#fbf8f1', jmenoTucne: false },
  motyl: { nazev: 'Motýl, ozdobné rohy', ram: 'rohy_ozdobne', symbol: 'motyl', fText: 'Cormorant Garamond', fJmeno: 'Parisienne', barva: '#3f4150', inkoust: '#26272e', jmenoTucne: false },
  venkovske: { nazev: 'Venkovské – klas', ram: 'silna', symbol: 'klas', fText: 'Merriweather', fJmeno: 'Merriweather' },
  lipa: { nazev: 'Lipový list', ram: 'teckovana', symbol: 'list', fText: 'Lora', fJmeno: 'Lora', barva: '#334233', inkoust: '#1f261f', papir: '#fdfcf7' },
  noc: { nazev: 'Měsíc a hvězdy', ram: 'okraj_zaobleny', symbol: 'mesic', fText: 'PT Serif', fJmeno: 'Playfair Display' },
  moderni: { nazev: 'Moderní – pruh vlevo', ram: 'pruh', symbol: 'zadny', fText: 'Lato', fJmeno: 'Montserrat', jmenoVelka: true, zarovnani: 'vlevo' },
  moderni2: { nazev: 'Moderní – pruh nahoře', ram: 'pruh_nahore', symbol: 'zadny', fText: 'Lato', fJmeno: 'Montserrat', jmenoVelka: true, oddelovac: 'kratka' },
  horske: { nazev: 'Horské – pro milovníky hor', ram: 'rohy', symbol: 'hory', fText: 'Lato', fJmeno: 'Playfair Display' },
  strom: { nazev: 'Strom života', ram: 'linka', symbol: 'strom', fText: 'Lora', fJmeno: 'Lora', barva: '#2f3a2f', inkoust: '#1f251f', papir: '#fdfcf8' },
};
const PISMA = ['EB Garamond', 'Cormorant Garamond', 'PT Serif', 'Lora', 'Merriweather', 'Playfair Display', 'Cinzel', 'Lato', 'Montserrat'];
const PISMA_JMENO = PISMA.concat(['Great Vibes', 'Parisienne']);
const BEZPATKOVA = ['Lato', 'Montserrat'];
const zasobnik = f => `'${f}', ${BEZPATKOVA.includes(f) ? 'Arial, sans-serif' : 'Georgia, serif'}`;
const PAPIRY = [['#ffffff', 'Bílý'], ['#fbf8f1', 'Krémový'], ['#f8f3e6', 'Slonová kost'], ['#f3f3f1', 'Perlový'], ['#efe9df', 'Šedobéžový'], ['#e9e9e9', 'Světle šedý']];

let d = null, poskozenaData = false;          // naplní se při startu (nacti volá normalizuj → novyObjekt)
let zoom = 'vejit', aktualniK = 1, stranaEl = null, vyber = null, castStylu = 'jmeno';
const vyskyTextu = {}, vyskyPouzite = {};

/* ---------- normalizace a migrace ---------- */
function novyObjekt(typ, v, roz) {
  const { w, h } = roz || P.rozmer(d || VYCHOZI);
  return Object.assign({
    id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), typ, x: w / 2, y: h / 2, w: 40, rot: 0, opac: 1,
    vrstva: 'pred', umisteni: 'volne', skryty: false, zamceny: false, celaStrana: false,
    fotoId: null, alfa: false, orez: null, otoc: 0, zrcadlo: false, pomer: 1, pomerCil: 0, tvar: 'obdelnik', mekke: 0, filtr: 'zadny',
    jas: 0, kontrast: 0, obrys: 0, obrysBarva: '#111111', paska: false,
    symbol: 'kriz', barva: '',
    text: 'Navždy v našich srdcích', pismo: 'jmeno', velikost: 14, tucne: false, kurziva: true, velka: false, zarovnaniText: 'center', radkovani: 1.3,
  }, v || {});
}
/* data z importu / návrhu / úložiště se do HTML vkládají jako atributy a styly – proto přísně ověřit */
const BARVA_RE = /^#[0-9a-f]{3,8}$/i, ID_RE = /^[\w-]{1,60}$/;
const barva = (v, z) => BARVA_RE.test(String(v || '')) ? v : z;
const cislo = (v, z, min, max) => { v = +v; return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : z; };
const vycet = (v, povolene, z) => povolene.includes(v) ? v : z;
const text = (v, z) => typeof v === 'string' ? v : (typeof v === 'number' ? String(v) : z);
const PISMA_VSE = ['text', 'jmeno'];
function ocistiObjekt(p, roz, idcka) {
  const z = novyObjekt(vycet(p.typ, ['obrazek', 'symbol', 'text'], 'text'), {}, roz), o = {};
  for (const k of Object.keys(z)) {
    const v = p[k], vz = z[k];
    if (typeof vz === 'boolean') o[k] = !!v;
    else if (typeof vz === 'number') o[k] = vz;
    else if (typeof vz === 'string') o[k] = text(v, vz);
    else o[k] = vz;
  }
  o.typ = z.typ;
  o.id = ID_RE.test(String(p.id || '')) && !idcka.has(p.id) ? p.id : z.id; idcka.add(o.id);
  o.x = cislo(p.x, z.x, -2000, 2000); o.y = cislo(p.y, z.y, -2000, 2000); o.w = cislo(p.w, z.w, 1, 2000);
  o.rot = cislo(p.rot, 0, -360, 360); o.opac = cislo(p.opac, 1, 0.02, 1);
  o.umisteni = vycet(p.umisteni, ['volne', 'nahore', 'vlevo', 'vpravo'], 'volne'); o.vrstva = vycet(p.vrstva, ['pred', 'za'], 'pred');
  o.fotoId = ID_RE.test(String(p.fotoId || '')) ? p.fotoId : null;
  o.otoc = vycet(+p.otoc || 0, [0, 90, 180, 270], 0);
  const r = p.orez;
  o.orez = r && typeof r === 'object' ? { x: cislo(r.x, 0, 0, 1), y: cislo(r.y, 0, 0, 1), w: cislo(r.w, 1, 0.01, 1), h: cislo(r.h, 1, 0.01, 1) } : null;
  o.pomer = cislo(p.pomer, 1, 0.01, 100); o.pomerCil = cislo(p.pomerCil, 0, 0, 100);
  o.tvar = vycet(p.tvar, ['obdelnik', 'zaobleny', 'oval', 'kruh'], 'obdelnik'); o.filtr = vycet(p.filtr, ['zadny', 'cb', 'sepie', 'vybledly'], 'zadny');
  o.mekke = cislo(p.mekke, 0, 0, 1); o.jas = cislo(p.jas, 0, -1, 1); o.kontrast = cislo(p.kontrast, 0, -1, 1);
  o.obrys = cislo(p.obrys, 0, 0, 10); o.obrysBarva = barva(p.obrysBarva, '#111111');
  o.symbol = vycet(p.symbol, P.SYMBOLY.map(s => s[0]).filter(s => s !== 'zadny'), 'kriz'); o.barva = p.barva ? barva(p.barva, '') : '';
  o.pismo = vycet(p.pismo, PISMA_VSE.concat(PISMA_JMENO), 'jmeno'); o.velikost = cislo(p.velikost, 14, 2, 300);
  o.zarovnaniText = vycet(p.zarovnaniText, ['center', 'left', 'right'], 'center'); o.radkovani = cislo(p.radkovani, 1.3, 0.5, 4);
  return o;
}
function normalizuj(x) {
  x = x && typeof x === 'object' ? x : {};
  const o = Object.assign(JSON.parse(JSON.stringify(VYCHOZI)), x);
  if (!Array.isArray(o.vztahy)) o.vztahy = [];
  for (const k of ['rucne', 'skryte', 'styly', 'oddKde']) if (!o[k] || typeof o[k] !== 'object') o[k] = k === 'oddKde' ? Object.assign({}, VYCHOZI.oddKde) : {};
  if (!P.FORMATY[o.format]) o.format = 'a5n';
  if (!['parte', 'podekovani', 'vzpominka'].includes(o.druh)) o.druh = 'parte';
  o.pohlavi = o.pohlavi === 'z' ? 'z' : 'm';
  const st = {};
  for (const [k] of CASTI_STYLU) {
    const s = Object.assign(stylZaklad(k), o.styly[k] || {}), zk = stylZaklad(k);
    st[k] = { vel: cislo(s.vel, zk.vel, 0.2, 6), pismo: vycet(s.pismo, PISMA_VSE.concat(PISMA_JMENO), zk.pismo), kurziva: !!s.kurziva, tucne: !!s.tucne,
      velka: !!s.velka, rozpal: cislo(s.rozpal, 0, 0, 1), barva: s.barva ? barva(s.barva, '') : '' };
  }
  // verze 1: jméno měla vlastní volby, fotka byla jediná
  if (x.jmenoVel != null) st.jmeno.vel = +x.jmenoVel;
  if (x.jmenoTucne != null) st.jmeno.tucne = !!x.jmenoTucne;
  if (x.jmenoVelka != null) st.jmeno.velka = !!x.jmenoVelka;
  o.styly = st;
  if (!Array.isArray(o.objekty)) o.objekty = [];
  if (x.fotoId && !x.objekty) {
    const tvar = x.fotoTvar || 'oval';
    o.objekty.push(novyObjekt('obrazek', {
      fotoId: x.fotoId, umisteni: x.fotoPozice || 'nahore', tvar, filtr: x.fotoCB === false ? 'zadny' : 'cb', paska: !!x.fotoPaska,
      w: x.fotoPozice === 'nahore' || !x.fotoPozice ? 30 : 38, pomerCil: tvar === 'kruh' ? 1 : 4 / 3, pomer: tvar === 'kruh' ? 1 : 4 / 3,
    }));
  }
  ['jmenoVel', 'jmenoTucne', 'jmenoVelka', 'fotoId', 'fotoPozice', 'fotoTvar', 'fotoCB', 'fotoPaska', 'fotoVel', 'fotoZoom', 'fotoX', 'fotoY'].forEach(k => delete o[k]);
  // vzhled a čísla
  o.barva = barva(o.barva, VYCHOZI.barva); o.inkoust = barva(o.inkoust, VYCHOZI.inkoust); o.papir = barva(o.papir, VYCHOZI.papir);
  o.symbolBarva = o.symbolBarva ? barva(o.symbolBarva, '') : ''; o.oddBarva = o.oddBarva ? barva(o.oddBarva, '') : '';
  const C = { velikost: [0.3, 3], radkovani: [1, 3], mezery: [0, 4], okraj: [0, 80], ramSila: [0.1, 5], ramOdsaz: [0, 60], paskaSila: [0.3, 4],
    symbolVel: [0.5, 12], oddSirka: [1, 40], vlastniW: [40, 420], vlastniH: [40, 420] };
  for (const [k, [mi, ma]] of Object.entries(C)) o[k] = cislo(o[k], VYCHOZI[k], mi, ma);
  o.pngDpi = +o.pngDpi === 150 ? 150 : 300; o.pozustaliSloupce = +o.pozustaliSloupce === 2 ? 2 : 1; o.versIdx = Math.round(cislo(o.versIdx, -1, -1, P.VERSE.length - 1));
  o.zarovnani = vycet(o.zarovnani, ['stred', 'vlevo'], 'stred'); o.rozlozeni = vycet(o.rozlozeni, ['stred', 'nahore', 'rovnomerne'], 'stred');
  o.prizpusobit = vycet(o.prizpusobit, ['vyplnit', 'zmensit', 'rucne'], 'vyplnit'); o.tiskRezim = vycet(o.tiskRezim, ['jeden', 'a4', 'tiskarna'], 'jeden');
  o.ram = vycet(o.ram, P.RAMY.map(r => r[0]), 'okraj_linka'); o.paska = vycet(o.paska, ['zadna', 'vlevo', 'vpravo'], 'zadna');
  o.symbol = vycet(o.symbol, P.SYMBOLY.map(s => s[0]), 'kriz'); o.oddelovac = vycet(o.oddelovac, P.ODDELOVACE.map(s => s[0]), 'zadny');
  o.fText = vycet(o.fText, PISMA, VYCHOZI.fText); o.fJmeno = vycet(o.fJmeno, PISMA_JMENO, VYCHOZI.fJmeno);
  o.tiskZnacky = o.tiskZnacky !== false; o.osloveni = !!o.osloveni;
  for (const k of ['vers', 'jmeno', 'rozlouceni', 'pozustali']) if (k in o.oddKde) o.oddKde[k] = !!o.oddKde[k];
  for (const k of Object.keys(o.skryte)) o.skryte[k] = !!o.skryte[k];
  for (const k of Object.keys(o.rucne)) if (typeof o.rucne[k] !== 'string') delete o.rucne[k];
  o.vztahy = o.vztahy.filter(v => typeof v === 'string');
  const roz = P.rozmer(o), idcka = new Set();
  o.objekty = o.objekty.filter(p => p && typeof p === 'object').map(p => ocistiObjekt(p, roz, idcka));
  // v textu může být jen jeden portrét nahoře a jeden po straně
  let nahore = false, bok = false;
  for (const p of o.objekty) {
    if (p.umisteni === 'nahore') { if (nahore) p.umisteni = 'volne'; nahore = true; }
    if (p.umisteni === 'vlevo' || p.umisteni === 'vpravo') { if (bok) p.umisteni = 'volne'; bok = true; }
  }
  o.verze = 2;
  return o;
}
function nacti() {
  let surove = null;
  try { surove = localStorage.getItem(KLIC); } catch (e) { surove = null; }
  if (!surove) return normalizuj({});
  try { const x = JSON.parse(surove); if (x && typeof x === 'object') return normalizuj(x); } catch (e) { /* níže */ }
  // poškozený záznam: schovat kopii a uživatele upozornit (nepřepsat bez varování)
  try { localStorage.setItem('webapp_smutecni_oznameni_poskozene', surove); } catch (e) { /* plno */ }
  poskozenaData = true;
  return normalizuj({});
}
let casUlozeni = 0;
function ulozPozdeji() {
  clearTimeout(casUlozeni);
  casUlozeni = setTimeout(() => { try { localStorage.setItem(KLIC, JSON.stringify(d)); } catch (e) { dlg().chyba('Uložení se nepovedlo – úložiště prohlížeče je plné.'); } }, 350);
}

/* ---------- zpět / vpřed ---------- */
let historie = [], hPoz = -1, hCas = 0, hCeka = false;
function zapisHistorii() {
  hCeka = false;
  const s = JSON.stringify(d);
  if (historie[hPoz] === s) return;
  historie = historie.slice(0, hPoz + 1); historie.push(s);
  if (historie.length > 120) historie.shift();
  hPoz = historie.length - 1;
  stavZpet();
}
function zaznamenej(hned) { clearTimeout(hCas); if (hned) zapisHistorii(); else { hCeka = true; hCas = setTimeout(zapisHistorii, 450); } }
function krokHistorie(o) {
  if (hCeka) { clearTimeout(hCas); zapisHistorii(); }
  const n = hPoz + o;
  if (n < 0 || n >= historie.length) return;
  hPoz = n;
  zrusTah();
  d = normalizuj(JSON.parse(historie[hPoz]));
  if (vyber && !najdi(vyber)) vyber = null;
  zmena(true, true);
  vykresliVlastnosti();
  stavZpet();
}
function stavZpet() { $('tlZpet').disabled = hPoz <= 0; $('tlVpred').disabled = hPoz >= historie.length - 1; }

/* ---------- fotky ---------- */
const nacitane = new Set();
function zajistiZdroj(o) {
  if (!o.fotoId || O.zdrojHned(o.fotoId) || nacitane.has(o.fotoId)) return;
  nacitane.add(o.fotoId);
  O.zdroj(o.fotoId).then(z => { nacitane.delete(o.fotoId); if (z) vykresli(); });
}
/** výřez se zadaným poměrem (výška/šířka) uprostřed obrázku */
function orezNaPomer(o, a) {
  const s = O.otocenyZdroj(o.fotoId, o.otoc);
  if (!s || !a) return;
  if (s.h / s.w > a) { const hf = a * s.w / s.h; o.orez = { x: 0, y: (1 - hf) / 2, w: 1, h: hf }; }
  else { const wf = s.h / (a * s.w); o.orez = { x: (1 - wf) / 2, y: 0, w: wf, h: 1 }; }
  o.pomer = a;
}
function zajistiOrez(o) {
  if (o.typ !== 'obrazek' || o.orez || !O.zdrojHned(o.fotoId)) return;
  if (o.pomerCil) orezNaPomer(o, o.pomerCil);
  else { o.orez = { x: 0, y: 0, w: 1, h: 1 }; o.pomer = O.pomer(o.fotoId, o) || 1; }
}
function fotkyVPouziti() {
  const ids = new Set();
  const sber = s => { const r = /"fotoId":"([^"]+)"/g; let m; while ((m = r.exec(s || ''))) ids.add(m[1]); };
  sber(JSON.stringify(d)); historie.forEach(sber);
  // i uložený stav (jiná karta s otevřeným generátorem) a návrhy
  try { sber(localStorage.getItem(KLIC)); sber(localStorage.getItem(KLIC_NAVRHY)); } catch (e) { /* nedostupné úložiště */ }
  return ids;
}
async function uklidFotky() {
  if (!d) return;
  try {
    const klice = await O.klice(), drz = fotkyVPouziti(), ted = Date.now();
    for (const k of klice) {
      if (drz.has(k)) continue;
      const m = /^f([0-9a-z]{8})/.exec(k), vznik = m ? parseInt(m[1], 36) : 0;
      if (ted - vznik < 10 * 60e3) continue;           // čerstvě importovaná fotka ještě nemusí být ve stavu
      await O.smaz(k);
    }
  } catch (e) { /* bez IndexedDB */ }
}
/** výřez se stejným středem, ale jiným poměrem (výška/šířka v pixelech) */
function orezSPomerem(o, a) {
  const s = O.otocenyZdroj(o.fotoId, o.otoc);
  if (!s || !a) return;
  const r = o.orez || { x: 0, y: 0, w: 1, h: 1 }, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  let w = r.w, h = a * r.w * s.w / s.h;
  if (h > 1) { h = 1; w = s.h / (a * s.w); }
  if (w > 1) { w = 1; h = a * s.w / s.h; }
  o.orez = { x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)), w, h };
  o.pomer = a;
}
/** po změně formátu: pozadí přes celou stranu znovu přes celou stranu, volné prvky na stejné relativní místo */
function zmenaFormatu(stary) {
  const { w, h } = P.rozmer(d);
  if (!stary || (stary.w === w && stary.h === h)) return;
  for (const o of d.objekty) {
    if (o.celaStrana) { o.x = w / 2; o.y = h / 2; o.w = w; o.rot = 0; if (O.zdrojHned(o.fotoId)) orezSPomerem(o, h / w); else { o.orez = null; o.pomerCil = h / w; o.pomer = h / w; } }
    else if (o.umisteni === 'volne') { o.x = f1(o.x * w / stary.w); o.y = f1(o.y * h / stary.h); }
  }
}

/* ---------- prvky ---------- */
const najdi = id => d.objekty.find(o => o.id === id);
function vyskaObj(o) {
  if (o.typ === 'obrazek') return o.w * (O.pomer(o.fotoId, o) || o.pomer || 1);
  if (o.typ === 'symbol') return o.w * P.symbolPomer(o.symbol);
  return vyskyTextu[o.id] || o.velikost * 0.3528 * o.radkovani;
}
function pismoCss(p) { return p === 'jmeno' ? 'var(--p-fjmeno)' : p === 'text' ? 'var(--p-ftext)' : zasobnik(p); }
function objHtml(o, s, tok) {
  const { w: PW, h: PH } = P.rozmer(d);
  let vnitrek = '', h = vyskaObj(o), w = o.w, extra = '';
  if (o.typ === 'obrazek') {
    zajistiZdroj(o); zajistiOrez(o);
    h = vyskaObj(o);
    let zdroj = o;
    if (o.celaStrana && s && O.zdrojHned(o.fotoId)) { zdroj = Object.assign({}, o); orezSPomerem(zdroj, (PH + 2 * s) / (PW + 2 * s)); }
    const url = O.zdrojHned(o.fotoId) ? O.upec(o.fotoId, zdroj, Math.round(Math.min(2400, Math.max(200, o.w / 25.4 * 300)) / 100) * 100) : '';
    if (!url) vnitrek = '<div class="nacitani"></div>';
    else {
      const rad = o.mekke > 0 ? '0' : (o.tvar === 'oval' || o.tvar === 'kruh') ? '50%' : o.tvar === 'zaobleny' ? '7%' : '0';
      const obrys = o.obrys > 0 && !(o.mekke > 0) ? `;border:${o.obrys}mm solid ${o.obrysBarva}` : '';
      vnitrek = `<img src="${url}" alt="" draggable="false" style="border-radius:${rad}${obrys}">` + (o.paska ? '<div class="fpaska"></div>' : '');
    }
    if (o.celaStrana && s) { w = PW + 2 * s; h = PH + 2 * s; }
  } else if (o.typ === 'symbol') vnitrek = P.symbolSVG(o.symbol, o.barva || d.symbolBarva || d.barva, d.papir);
  else {
    vnitrek = P.naHtml(o.text);
    extra = `;font-family:${pismoCss(o.pismo)};font-size:${o.velikost}pt;color:${o.barva || 'inherit'};font-weight:${o.tucne ? 600 : 400};font-style:${o.kurziva ? 'italic' : 'normal'}`
      + `;text-transform:${o.velka ? 'uppercase' : 'none'};letter-spacing:${o.velka ? '.08em' : '0'};text-align:${o.zarovnaniText};line-height:${o.radkovani}`;
  }
  // poloha přes left/top a jen rotace v transformaci, průhlednost na vnitřní vrstvě –
  // html2canvas jinak prvek s translate(-50 %) a zároveň opacity < 1 posune (PNG nesedělo s náhledem)
  const rot = o.rot ? `transform:rotate(${o.rot}deg)` : 'transform:none';
  const styl = tok
    ? `width:${f1(w)}mm;height:${f1(h)}mm;${rot}`
    : `left:${(o.x + s - w / 2).toFixed(2)}mm;top:${(o.y + s - h / 2).toFixed(2)}mm;width:${w.toFixed(2)}mm;${o.typ !== 'text' ? `height:${h.toFixed(2)}mm;` : ''}${rot}`;
  if (o.typ === 'text') vyskyPouzite[o.id] = h;
  return `<div class="prvek prvek-${o.typ}${tok ? ' tok' : ''}" data-obj="${o.id}" style="${(styl + extra).replace(/"/g, '&quot;')}"><div class="pv" style="opacity:${o.opac}">${vnitrek}</div></div>`;
}

/* ---------- sestavení strany ---------- */
function stylCss(k) {
  const s = d.styly[k] || stylZaklad(k);
  const vel = s.vel * (k === 'jmeno' && s.velka ? 0.78 : 1);
  return `font-size:${vel}em;font-family:${pismoCss(s.pismo)};font-style:${s.kurziva ? 'italic' : 'normal'};font-weight:${s.tucne ? 600 : 400};`
    + `text-transform:${s.velka ? 'uppercase' : 'none'};letter-spacing:${(+s.rozpal || 0) + (s.velka ? 0.08 : 0)}em${s.barva ? ';color:' + s.barva : ''}`;
}
const st = k => ` style="${stylCss(k).replace(/"/g, '&quot;')}"`;
function paskaHtml(w, h, s) {
  if (d.paska !== 'vlevo' && d.paska !== 'vpravo') return '';
  const t = Math.min(12, Math.max(3, Math.min(w, h) * 0.045 * (+d.paskaSila || 1))), L = 90, c = t * 1.6 + 2;
  const x = (d.paska === 'vlevo' ? c - L / 2 : w - c - L / 2) + s;
  return `<div class="paska" style="width:${L}mm;height:${t.toFixed(2)}mm;left:${x.toFixed(2)}mm;top:${(c - t / 2 + s).toFixed(2)}mm;transform:rotate(${d.paska === 'vlevo' ? -45 : 45}deg)"></div>`;
}
function blokHtml(b, objs) {
  const h = P.naHtml;
  switch (b.id) {
    case 'symbol': return `<div class="b b-symbol">${P.symbolSVG(d.symbol, d.symbolBarva || d.barva, d.papir)}</div>`;
    case 'nadpis': return `<div class="b b-nadpis"${st('nadpis')}>${h(b.text)}</div>`;
    case 'vers': return `<div class="b b-vers"${st('vers')}><div>${h(b.text)}</div>${b.autor ? `<div class="autor">${h(b.autor)}</div>` : ''}</div>`;
    case 'uvod': return `<div class="b b-uvod"${st('uvod')}>${h(b.text)}</div>`;
    case 'foto': { const o = objs.find(x => x.id === b.obj); return o ? `<div class="b b-foto">${objHtml(o, 0, true)}</div>` : ''; }
    case 'jmeno': return `<div class="b b-jmeno">${b.osloveni ? `<div${st('osloveni')}>${h(b.osloveni)}</div>` : ''}<div class="jm"${st('jmeno')}>${h(b.jmeno)}</div>`
      + `${b.rozena ? `<div class="rozena"${st('rozena')}>${h(b.rozena)}</div>` : ''}${b.podtitul ? `<div class="podtitul"${st('podtitul')}>${h(b.podtitul)}</div>` : ''}</div>`;
    case 'data': return `<div class="b b-data"${st('data')}>${h(b.text)}</div>`;
    case 'rozlouceni': return `<div class="b b-rozl"${st('rozlouceni')}>${h(b.text)}</div>`;
    case 'prosby': return `<div class="b b-prosby"${st('prosby')}>${b.texty.map(t => `<div>${h(t)}</div>`).join('')}</div>`;
    case 'vzpomente': return `<div class="b b-vzp"${st('vzpomente')}>${h(b.text)}</div>`;
    case 'odd': return `<div class="b b-odd" style="width:${d.oddSirka}em">${P.oddelovacSvg(d.oddelovac, d.oddBarva || d.barva)}</div>`;
    case 'pozustali': {
      let sl;
      if (b.sloupce === 2) {
        const pul = Math.ceil(b.radky.length / 2);
        sl = `<div class="sloupce"${st('pozustali')}><div>${b.radky.slice(0, pul).map(h).join('<br>')}</div><div>${b.radky.slice(pul).map(h).join('<br>')}</div></div>`;
      } else sl = `<div${st('pozustali')}>${b.radky.map(h).join('<br>')}</div>`;
      return `<div class="b b-poz">${b.nadpis ? `<div class="pnadpis"${st('pozNadpis')}>${h(b.nadpis)}</div>` : ''}${b.radky.length ? sl : ''}</div>`;
    }
    case 'adresa': return `<div class="b b-adresa"${st('adresa')}>${h(b.text)}</div>`;
  }
  return '';
}
function dnesIso() { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
function stranaHtml(volby) {
  const s = (volby && volby.spad) || 0;
  const { w, h } = P.rozmer(d);
  const objs = d.objekty.filter(o => !o.skryty && (o.typ !== 'obrazek' || o.fotoId));
  const bok = objs.find(o => o.typ === 'obrazek' && (o.umisteni === 'vlevo' || o.umisteni === 'vpravo'));
  const bloky = P.sestav(d, dnesIso());
  const vnitrek = bloky.map(b => blokHtml(b, objs)).join('');
  const obsah = bok
    ? `<div class="obsah s-fotkou${bok.umisteni === 'vpravo' ? ' vpravo' : ''}"><div class="sl-foto">${objHtml(bok, 0, true)}</div><div class="sl-text">${vnitrek}</div></div>`
    : `<div class="obsah">${vnitrek}</div>`;
  const ods = P.ramOdstup(d.ram, d.ramSila), ok = +d.okraj || 14;
  const volne = v => objs.filter(o => o.umisteni === 'volne' && o.vrstva === v).map(o => objHtml(o, s)).join('');
  const styl = [
    `width:${w + 2 * s}mm`, `height:${h + 2 * s}mm`, `--p-papir:${d.papir}`, `--p-inkoust:${d.inkoust}`, `--p-barva:${d.barva}`,
    `--p-ftext:${zasobnik(d.fText)}`, `--p-fjmeno:${zasobnik(d.fJmeno)}`, `--p-rad:${d.radkovani}`, `--p-mezery:${d.mezery}`,
    `--p-zakl:${(P.zakladPt(w, h) * (d.prizpusobit === 'vyplnit' ? 1 : +d.velikost || 1)).toFixed(3)}pt`, `--p-symbol:${d.symbolVel}`,
  ].join(';').replace(/"/g, '&quot;');
  const tridy = ['strana', 'rozl-' + d.rozlozeni, d.zarovnani === 'vlevo' ? 'zar-vlevo' : ''].filter(Boolean).join(' ');
  return `<div class="${tridy}" style="${styl}"><div class="vrstva vrstva-za">${volne('za')}</div>`
    + P.ramSvg(w, h, { typ: d.ram, barva: d.barva, sila: d.ramSila, odsaz: d.ramOdsaz, spad: s })
    + `<div class="vnitrek" style="top:${f1(ok + ods.t + s)}mm;bottom:${f1(ok + ods.b + s)}mm;left:${f1(ok + ods.l + s)}mm;right:${f1(ok + ods.r + s)}mm">${obsah}</div>`
    + `<div class="vrstva vrstva-pred">${volne('pred')}</div>${paskaHtml(w, h, s)}</div>`;
}

/** najde měřítko písma (--s), při kterém obsah vyplní stranu / nepřeteče */
function prizpusob(strana) {
  const vn = strana.querySelector('.vnitrek'), ob = vn.firstElementChild;
  const vejde = s => { strana.style.setProperty('--s', s); return ob.scrollHeight <= vn.clientHeight + 0.5 && ob.scrollWidth <= vn.clientWidth + 0.5; };
  let s = 1, preteka = false;
  if (d.prizpusobit === 'rucne') preteka = !vejde(1);
  else if (d.prizpusobit === 'zmensit' && vejde(1)) s = 1;
  else {
    let lo = 0.2, hi = d.prizpusobit === 'vyplnit' ? 2.6 : 1;
    if (!vejde(lo)) { s = lo; preteka = true; }
    else { for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (vejde(m)) lo = m; else hi = m; } s = lo * 0.985; }
  }
  strana.style.setProperty('--s', s.toFixed(4));
  return { s, preteka };
}

/* ---------- vykreslení ---------- */
function vykresli() {
  $('stranaMisto').innerHTML = stranaHtml();
  stranaEl = $('stranaMisto').firstElementChild;
  const { preteka } = prizpusob(stranaEl);
  $('pretekaHint').hidden = !preteka;
  // volný text: výška je známá až po vykreslení – když se liší od odhadu, prvek se usadí znovu
  stranaEl.querySelectorAll('.prvek-text').forEach(el => {
    const id = el.dataset.obj, v = el.offsetHeight / PX_MM;
    vyskyTextu[id] = v;
    const o = najdi(id);
    if (o && o.umisteni === 'volne' && Math.abs(v - (vyskyPouzite[id] || 0)) > 0.2) aplikujNaDom(o);
  });
  umistiNahled();
  const { w, h } = P.rozmer(d), r = P.rozvrhTisku(w, h);
  $('infoPod').textContent = `${w} × ${h} mm` + (r.n > 1 ? ` · na list A4 se ${r.n > 4 ? 'vejde' : 'vejdou'} ${r.n} ${r.n > 4 ? 'kusů' : 'kusy'}` : '');
  vykresliSeznamPrvku();
}
function umistiNahled() {
  if (!stranaEl) return;
  const { w, h } = P.rozmer(d), pw = w * PX_MM, ph = h * PX_MM, sc = $('scena');
  let k;
  if (zoom === 'vejit') { const dw = Math.max(120, sc.clientWidth - 40), dh = Math.max(120, sc.clientHeight - 70); k = Math.min(dw / pw, dh / ph, 2.5); }
  else k = zoom;
  stranaEl.style.transform = `scale(${k})`;
  $('nahledObal').style.width = (pw * k) + 'px'; $('nahledObal').style.height = (ph * k) + 'px';
  $('zoomHodnota').textContent = Math.round(k * 100) + ' %';
  aktualniK = k;
  $('nahledObal').classList.toggle('pevny', zoom === 'vejit');
  kresliOvladani();
}

/* ---------- výběr a ovládání prvků v náhledu ---------- */
function boxObj(o) {
  if (o.umisteni === 'volne') return { cx: o.x, cy: o.y, w: o.w, h: vyskaObj(o), rot: o.rot };
  const el = stranaEl && stranaEl.querySelector(`[data-obj="${o.id}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect(), R = stranaEl.getBoundingClientRect(), k = aktualniK * PX_MM;
  return { cx: (r.left + r.width / 2 - R.left) / k, cy: (r.top + r.height / 2 - R.top) / k, w: o.w, h: vyskaObj(o), rot: o.rot };
}
function obsahuje(b, p) {
  const a = -b.rot * Math.PI / 180, dx = p.x - b.cx, dy = p.y - b.cy;
  const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= b.w / 2 + 0.5 && Math.abs(ly) <= b.h / 2 + 0.5;
}
function najdiPrvek(p) {
  // pozadí přes celou stranu se v náhledu nechytá (jinak by ho bralo každé klepnutí do textu) – vybírá se v seznamu prvků
  const v = d.objekty.filter(o => !o.skryty && !o.zamceny && !o.celaStrana && (o.typ !== 'obrazek' || o.fotoId));
  const poradi = [...v.filter(o => o.umisteni === 'volne' && o.vrstva === 'pred').reverse(), ...v.filter(o => o.umisteni !== 'volne'),
    ...v.filter(o => o.umisteni === 'volne' && o.vrstva === 'za').reverse()];
  return poradi.find(o => { const b = boxObj(o); return b && obsahuje(b, p); }) || null;
}
function bodMm(e) { const R = stranaEl.getBoundingClientRect(), k = aktualniK * PX_MM; return { x: (e.clientX - R.left) / k, y: (e.clientY - R.top) / k }; }
function kresliOvladani() {
  const ov = $('vyberBox'), pl = $('plovak'), o = vyber && najdi(vyber);
  if (!o || o.skryty || !stranaEl) { ov.hidden = true; pl.hidden = true; return; }
  const b = boxObj(o);
  if (!b) { ov.hidden = true; pl.hidden = true; return; }
  const k = aktualniK * PX_MM;
  ov.hidden = false;
  Object.assign(ov.style, { left: b.cx * k + 'px', top: b.cy * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px', transform: `translate(-50%,-50%) rotate(${b.rot}deg)` });
  ov.classList.toggle('text', o.typ === 'text');
  ov.classList.toggle('zamceny', !!o.zamceny);
  ov.classList.toggle('tok', o.umisteni !== 'volne');
  pl.hidden = false;
  pl.querySelector('[data-akce="orez"]').hidden = o.typ !== 'obrazek';
  pl.querySelector('[data-akce="vrstva"]').hidden = o.umisteni !== 'volne';
  pl.querySelector('[data-akce="vrstva"]').textContent = o.vrstva === 'za' ? '⬆ Před text' : '⬇ Za text';
  const a = b.rot * Math.PI / 180, hh = (Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a))) / 2 * k;
  const obalW = $('nahledObal').clientWidth;
  let top = b.cy * k - hh - pl.offsetHeight - 26;
  if (top < 2) top = b.cy * k + hh + 10;
  pl.style.top = top + 'px';
  pl.style.left = Math.max(0, Math.min(obalW - pl.offsetWidth, b.cx * k - pl.offsetWidth / 2)) + 'px';
}
function vyber_(id) {
  vyber = id;
  if (id) { const s = $('sekcePrvky'); if (s && !s.open) s.open = true; }
  vykresliVlastnosti(); vykresliSeznamPrvku(); kresliOvladani();
}
function aplikujNaDom(o) {
  const el = stranaEl && stranaEl.querySelector(`[data-obj="${o.id}"]`);
  if (!el) return;
  const t = document.createElement('div'); t.innerHTML = objHtml(o, 0, o.umisteni !== 'volne');
  el.replaceWith(t.firstElementChild);
  if (o.typ === 'text') {
    const n = stranaEl.querySelector(`[data-obj="${o.id}"]`);
    if (n) { const v = n.offsetHeight / PX_MM; if (Math.abs(v - (vyskyTextu[o.id] || 0)) > 0.2) { vyskyTextu[o.id] = v; aplikujNaDom(o); } }
  }
}

/* tažení: posun / změna velikosti / otáčení, přichytávání k vodítkům */
let tah = null;
function vodítka(x, y) {
  const k = aktualniK * PX_MM, vx = $('vodX'), vy = $('vodY');
  vx.hidden = x == null; vy.hidden = y == null;
  if (x != null) vx.style.left = x * k + 'px';
  if (y != null) vy.style.top = y * k + 'px';
}
function prichyt(o, nx, ny, vypnuto) {
  if (vypnuto) return { x: nx, y: ny, gx: null, gy: null };
  const { w, h } = P.rozmer(d), ok = +d.okraj || 14, tol = 7 / (aktualniK * PX_MM);
  const b = boxObj(o), a = o.rot * Math.PI / 180;
  const hw = (Math.abs(b.w * Math.cos(a)) + Math.abs(b.h * Math.sin(a))) / 2, hh = (Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a))) / 2;
  const cilX = [0, w / 2, w, ok, w - ok], cilY = [0, h / 2, h, ok, h - ok];
  for (const p of d.objekty) if (p !== o && !p.skryty && p.umisteni === 'volne') { cilX.push(p.x); cilY.push(p.y); }
  const nejlepsi = (v, pul, cile) => {
    let best = null;
    for (const off of [0, -pul, pul]) for (const c of cile) { const dd = Math.abs(c - (v + off)); if (dd < tol && (!best || dd < best.d)) best = { d: dd, v: c - off, g: c }; }
    return best;
  };
  const bx = nejlepsi(nx, hw, cilX), by = nejlepsi(ny, hh, cilY);
  return { x: bx ? bx.v : nx, y: by ? by.v : ny, gx: bx ? bx.g : null, gy: by ? by.g : null };
}
function zacniTah(druh, e, p) {
  const o = najdi(vyber);
  if (!o || o.zamceny) return;
  e.preventDefault();
  try { $('nahledObal').setPointerCapture(e.pointerId); } catch (_) { /* syntetická událost */ }
  const b = boxObj(o);
  if (!b) return;
  tah = { id: e.pointerId, druh, o, start: p, b0: b, o0: { x: o.x, y: o.y, w: o.w, rot: o.rot, velikost: o.velikost }, zmena: false };
}
function zrusTah() { tah = null; vodítka(null, null); }
function pohybTahu(e) {
  if (!tah || e.pointerId !== tah.id) return;
  const o = tah.o, p = bodMm(e), b0 = tah.b0;
  if (tah.druh === 'posun') {
    const dx = p.x - tah.start.x, dy = p.y - tah.start.y;
    if (!tah.zmena && Math.hypot(dx, dy) < 0.8) return;
    if (o.umisteni !== 'volne') {           // obrázek z textu se tažením uvolní a zůstane, kde byl
      o.umisteni = 'volne'; o.vrstva = 'pred'; o.x = b0.cx; o.y = b0.cy; tah.o0.x = b0.cx; tah.o0.y = b0.cy;
      vykresli(); vykresliVlastnosti();
    }
    const q = prichyt(o, tah.o0.x + dx, tah.o0.y + dy, e.altKey);
    o.x = q.x; o.y = q.y; o.celaStrana = false;
    vodítka(q.gx, q.gy);
  } else if (tah.druh === 'rot') {
    let a = Math.atan2(p.y - b0.cy, p.x - b0.cx) * 180 / Math.PI + 90;
    if (e.shiftKey) a = Math.round(a / 15) * 15;
    else { const r45 = Math.round(a / 45) * 45; if (Math.abs(a - r45) < 3) a = r45; }
    a = ((a + 180) % 360 + 360) % 360 - 180;
    o.rot = Math.round(a * 10) / 10;
  } else {
    const a = b0.rot * Math.PI / 180, ux = [Math.cos(a), Math.sin(a)], uy = [-Math.sin(a), Math.cos(a)];
    const h = tah.druh, sx = h.includes('e') ? 1 : h.includes('w') ? -1 : 0, sy = h.includes('s') ? 1 : h.includes('n') ? -1 : 0;
    const roh = sx && sy;
    const A = [b0.cx - sx * b0.w / 2 * ux[0] - sy * b0.h / 2 * uy[0], b0.cy - sx * b0.w / 2 * ux[1] - sy * b0.h / 2 * uy[1]];
    const v = [p.x - A[0], p.y - A[1]], lx = v[0] * ux[0] + v[1] * ux[1], ly = v[0] * uy[0] + v[1] * uy[1];
    let nw, nh;
    if (roh) { const asp = b0.h / b0.w; nw = Math.max(3, Math.max(Math.abs(lx), Math.abs(ly) / asp)); nh = nw * asp; }
    else { nw = Math.max(5, lx * sx); nh = b0.h; }
    o.w = Math.round(nw * 10) / 10;
    if (o.typ === 'text' && roh) o.velikost = Math.max(4, Math.round(tah.o0.velikost * nw / b0.w * 10) / 10);
    o.celaStrana = false;
    if (o.umisteni === 'volne') {
      o.x = A[0] + (sx || 0) * nw / 2 * ux[0] + (sy || 0) * nh / 2 * uy[0];
      o.y = A[1] + (sx || 0) * nw / 2 * ux[1] + (sy || 0) * nh / 2 * uy[1];
    }
  }
  tah.zmena = true;
  if (o.umisteni !== 'volne' && tah.druh !== 'rot') vykresli(); else aplikujNaDom(o);
  kresliOvladani(); zapisVlastnosti();
}
function konecTahu(e) {
  if (!tah || (e && e.pointerId !== tah.id)) return;
  const zm = tah.zmena;
  tah = null; vodítka(null, null);
  if (zm) { vykresli(); kresliOvladani(); zapisVlastnosti(); ulozPozdeji(); zaznamenej(true); }
}
const obal = $('nahledObal');
obal.addEventListener('pointerdown', e => {
  if (e.button !== 0 || tah || e.target.closest('#plovak') || !stranaEl) return;
  const p = bodMm(e), hnd = e.target.closest('[data-h]');
  if (hnd && vyber) return zacniTah(hnd.dataset.h, e, p);
  if (vyber && e.target.closest('#vyberBox')) return zacniTah('posun', e, p);    // vybraný prvek jde táhnout i pod jinými
  const hit = najdiPrvek(p);
  if (hit) { if (vyber !== hit.id) vyber_(hit.id); zacniTah('posun', e, p); }
  else if (vyber) vyber_(null);
});
obal.addEventListener('pointermove', pohybTahu);
obal.addEventListener('pointerup', konecTahu);
obal.addEventListener('pointercancel', konecTahu);
obal.addEventListener('dblclick', e => {
  const o = najdiPrvek(bodMm(e));
  if (!o) return;
  vyber_(o.id);
  if (o.typ === 'obrazek') orez(o);
  else if (o.typ === 'text') { const t = document.querySelector('#vlastnosti [data-o="text"]'); if (t) { t.focus(); t.select(); } }
});

/* ---------- akce s prvky ---------- */
function pridejPrvek(o) {
  d.objekty.push(o); vyber = o.id;
  zmena(); vyber_(o.id);
}
async function pridejObrazek(soubor, volby) {
  if (!soubor) return;
  try {
    const f = await O.importuj(soubor);
    const { w, h } = P.rozmer(d), v = volby || {};
    const o = novyObjekt('obrazek', { fotoId: f.id, alfa: f.alfa, w: Math.round(Math.min(w * 0.4, 60)) });
    o.orez = { x: 0, y: 0, w: 1, h: 1 }; o.pomer = f.h / f.w;
    if (v.druh === 'portret') { o.umisteni = d.objekty.some(x => x.umisteni === 'nahore') ? 'volne' : 'nahore'; o.tvar = 'oval'; o.filtr = 'cb'; o.w = 30; orezNaPomer(o, 4 / 3); }
    if (v.druh === 'pozadi') { o.vrstva = 'za'; o.opac = 0.3; o.celaStrana = true; o.w = w; orezNaPomer(o, h / w); }
    if (v.x != null) { o.x = v.x; o.y = v.y; }
    pridejPrvek(o);
  } catch (e) { dlg().chyba('Obrázek se nepodařilo načíst.'); }
}
let volbaSouboru = null;
function vyberSoubor(volby) { volbaSouboru = volby || {}; $('fotoSoubor').click(); }
$('fotoSoubor').addEventListener('change', async e => {
  const f = e.target.files[0], v = volbaSouboru || {}; e.target.value = '';
  if (!f) return;
  if (v.vymenit) {
    const o = najdi(v.vymenit); if (!o) return;
    try { const n = await O.importuj(f); o.fotoId = n.id; o.alfa = n.alfa; o.orez = null; o.otoc = 0; o.zrcadlo = false; o.pomerCil = o.pomer || 0; zmena(); vykresliVlastnosti(); uklidFotky(); }
    catch (err) { dlg().chyba('Obrázek se nepodařilo načíst.'); }
    return;
  }
  pridejObrazek(f, v);
});
async function orez(o) {
  if (!O.zdrojHned(o.fotoId)) await O.zdroj(o.fotoId);
  if (!O.zdrojHned(o.fotoId)) return dlg().chyba('Obrázek se nenačetl.');
  const { w, h } = P.rozmer(d);
  const v = await O.orezDialog(o.fotoId, o, { pomerStrany: h / w, pomerTvaru: o.tvar === 'kruh' ? 1 : 0, vychoziPomer: o.tvar === 'kruh' ? 'tvar' : '' });
  if (!v) return;
  Object.assign(o, { otoc: v.otoc, zrcadlo: v.zrcadlo, orez: v.orez, pomer: v.pomer });
  if (o.celaStrana) o.celaStrana = Math.abs(v.pomer - h / w) < 0.01;
  zmena(); vykresliVlastnosti();
}
function presCelouStranu(o) {
  const { w, h } = P.rozmer(d);
  o.umisteni = 'volne'; o.vrstva = 'za'; o.x = w / 2; o.y = h / 2; o.w = w; o.rot = 0; o.celaStrana = true;
  orezNaPomer(o, h / w);
  zmena(); vykresliVlastnosti();
}
function akcePrvku(a, id) {
  const o = najdi(id || vyber);
  if (!o) return;
  const i = d.objekty.indexOf(o), { w, h } = P.rozmer(d);
  switch (a) {
    case 'smazat': d.objekty.splice(i, 1); if (vyber === o.id) vyber = null; zmena(); vykresliVlastnosti(); uklidFotky(); return;
    case 'duplikovat': {
      const k = novyObjekt(o.typ, JSON.parse(JSON.stringify(o)));
      k.id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      if (k.umisteni !== 'volne') { const b = boxObj(o); k.umisteni = 'volne'; if (b) { k.x = b.cx; k.y = b.cy; } }
      k.x += 5; k.y += 5; k.celaStrana = false; k.zamceny = false;
      d.objekty.splice(i + 1, 0, k); vyber = k.id; zmena(); vykresliVlastnosti(); return;
    }
    case 'nahoru': if (i < d.objekty.length - 1) { d.objekty.splice(i, 1); d.objekty.splice(i + 1, 0, o); } break;
    case 'dolu': if (i > 0) { d.objekty.splice(i, 1); d.objekty.splice(i - 1, 0, o); } break;
    case 'skryt': o.skryty = !o.skryty; break;
    case 'zamek': o.zamceny = !o.zamceny; break;
    case 'vrstva': o.vrstva = o.vrstva === 'za' ? 'pred' : 'za'; break;
    case 'stredX': o.x = w / 2; break;
    case 'stredY': o.y = h / 2; break;
    case 'celaStrana': return presCelouStranu(o);
    case 'orez': return orez(o);
    case 'vymenit': return vyberSoubor({ vymenit: o.id });
    case 'zrusVyber': return vyber_(null);
  }
  zmena(); vykresliVlastnosti();
}

/* ---------- panel prvků ---------- */
const nazevPrvku = o => o.typ === 'obrazek' ? (o.celaStrana ? 'Obrázek na pozadí' : o.umisteni !== 'volne' ? 'Portrét v textu' : 'Obrázek')
  : o.typ === 'symbol' ? 'Symbol: ' + ((P.SYMBOLY.find(s => s[0] === o.symbol) || [])[1] || '') : 'Text: ' + (P.bezZnacek(o.text).split('\n')[0].slice(0, 24) || '…');
function vykresliSeznamPrvku() {
  const el = $('seznamPrvku');
  if (!d.objekty.length) { el.innerHTML = '<div class="hint">Zatím žádné prvky. Přidejte fotografii, obrázek na pozadí, symbol nebo vlastní text – v náhledu je pak můžete táhnout, zvětšovat a otáčet.</div>'; return; }
  el.innerHTML = d.objekty.slice().reverse().map(o => {
    const z = o.typ === 'obrazek' && O.zdrojHned(o.fotoId);
    const ik = o.typ === 'obrazek' ? (z ? `<img src="${z.url}" alt="">` : '🖼️') : o.typ === 'symbol' ? P.symbolSVG(o.symbol, '#111', '#fff') : 'T';
    return `<div class="prvek-pol${o.id === vyber ? ' vybrany' : ''}${o.skryty ? ' skryty' : ''}" data-vyber="${o.id}">`
      + `<span class="ik">${ik}</span><span class="nz">${P.esc(nazevPrvku(o))}<small>${o.celaStrana ? 'přes celou stranu – vybírá se zde' : o.umisteni !== 'volne' ? 'v textu' : o.vrstva === 'za' ? 'za textem' : 'před textem'}${o.opac < 1 ? ` · ${Math.round(o.opac * 100)} %` : ''}</small></span>`
      + `<button type="button" class="mini" data-akce="nahoru" data-id="${o.id}" title="O vrstvu výš" aria-label="O vrstvu výš">▲</button>`
      + `<button type="button" class="mini" data-akce="dolu" data-id="${o.id}" title="O vrstvu níž" aria-label="O vrstvu níž">▼</button>`
      + `<button type="button" class="mini" data-akce="skryt" data-id="${o.id}" title="${o.skryty ? 'Zobrazit' : 'Skrýt'}" aria-label="Skrýt nebo zobrazit">${o.skryty ? '🚫' : '👁'}</button>`
      + `<button type="button" class="mini" data-akce="zamek" data-id="${o.id}" title="${o.zamceny ? 'Odemknout' : 'Zamknout polohu'}" aria-label="Zamknout">${o.zamceny ? '🔒' : '🔓'}</button></div>`;
  }).join('');
}
const sel = (k, pary, v) => `<select data-o="${k}">${pary.map(([a, b]) => `<option value="${a}"${String(v) === String(a) ? ' selected' : ''}>${b}</option>`).join('')}</select>`;
const rozsah = (k, nazev, min, max, krok, v, jed) => `<label class="pop">${nazev} <span class="hodn" data-ohodn="${k}">${formatHodn(v, jed)}</span></label><input type="range" data-o="${k}" data-jed="${jed || ''}" min="${min}" max="${max}" step="${krok}" value="${v}">`;
function formatHodn(v, jed) { v = +v; return jed === '%' ? Math.round(v * 100) + ' %' : jed === '°' ? f1(v) + '°' : jed === 'mm' ? f1(v) + ' mm' : jed === 'pt' ? f1(v) + ' pt' : jed === '±' ? (v > 0 ? '+' : '') + Math.round(v * 100) : v.toFixed(2).replace('.', ','); }
function vykresliVlastnosti() {
  const el = $('vlastnosti'), o = vyber && najdi(vyber);
  if (!o) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const volne = o.umisteni === 'volne', { w } = P.rozmer(d);
  let h = `<div class="vl-hlava"><b>${P.esc(nazevPrvku(o))}</b><button type="button" class="mini" data-akce="zrusVyber" title="Zrušit výběr (Esc)">✕</button></div>`;
  if (o.typ === 'obrazek') {
    h += `<div class="segment"><button type="button" class="mini" data-akce="orez">✂️ Oříznout a otočit</button><button type="button" class="mini" data-akce="vymenit">🔄 Vyměnit</button><button type="button" class="mini" data-akce="celaStrana">⛶ Přes celou stranu</button></div>`;
    h += `<label class="pop">Umístění</label>` + sel('umisteni', [['volne', 'volně – kamkoli'], ['nahore', 'v textu nad jménem'], ['vlevo', 'v textu vlevo'], ['vpravo', 'v textu vpravo']], o.umisteni);
  }
  if (volne) {
    h += `<div class="segment" style="margin-top:8px"><button type="button" data-ovrstva="pred" aria-pressed="${o.vrstva === 'pred'}">Před textem</button><button type="button" data-ovrstva="za" aria-pressed="${o.vrstva === 'za'}">Za textem (pozadí)</button></div>`;
    h += `<div class="radek3"><div><label class="pop">X (mm)</label><input type="number" data-o="x" step="0.5" value="${f1(o.x)}"></div><div><label class="pop">Y (mm)</label><input type="number" data-o="y" step="0.5" value="${f1(o.y)}"></div>`
      + `<div><label class="pop">Šířka (mm)</label><input type="number" data-o="w" min="3" step="0.5" value="${f1(o.w)}"></div></div>`;
  } else h += `<label class="pop">Šířka (mm)</label><input type="number" data-o="w" min="5" step="0.5" value="${f1(o.w)}">`;
  h += rozsah('w', 'Velikost', 3, Math.round(w * 1.2), 0.5, o.w, 'mm');
  h += rozsah('rot', 'Otočení', -180, 180, 0.5, o.rot, '°');
  h += rozsah('opac', 'Neprůhlednost', 0.05, 1, 0.01, o.opac, '%');
  if (volne) h += `<div class="segment"><button type="button" class="mini" data-akce="stredX">↔ Na střed</button><button type="button" class="mini" data-akce="stredY">↕ Na střed</button><button type="button" class="mini" data-akce="duplikovat">⧉ Duplikovat</button><button type="button" class="mini nebezpecne" data-akce="smazat">🗑 Smazat</button></div>`;
  else h += `<div class="segment"><button type="button" class="mini" data-akce="duplikovat">⧉ Duplikovat</button><button type="button" class="mini nebezpecne" data-akce="smazat">🗑 Smazat</button></div>`;
  if (o.typ === 'obrazek') {
    h += `<div class="radek"><div><label class="pop">Tvar</label>${sel('tvar', [['obdelnik', 'obdélník'], ['zaobleny', 'zaoblený'], ['oval', 'ovál'], ['kruh', 'kruh / elipsa']], o.tvar)}</div>`
      + `<div><label class="pop">Barvy</label>${sel('filtr', [['zadny', 'původní'], ['cb', 'černobílá'], ['sepie', 'sépie'], ['vybledly', 'vybledlá']], o.filtr)}</div></div>`;
    h += rozsah('mekke', 'Měkké okraje (prolnutí)', 0, 1, 0.02, o.mekke, '%');
    h += rozsah('jas', 'Jas', -0.6, 0.6, 0.02, o.jas, '±') + rozsah('kontrast', 'Kontrast', -0.6, 0.6, 0.02, o.kontrast, '±');
    h += `<div class="radek"><div><label class="pop">Obrys (mm)</label><input type="number" data-o="obrys" min="0" max="5" step="0.1" value="${o.obrys}"></div><div><label class="pop">Barva obrysu</label><input type="color" data-o="obrysBarva" value="${o.obrysBarva}"></div></div>`;
    h += `<label class="chk"><input type="checkbox" data-o="paska"${o.paska ? ' checked' : ''}> Smuteční páska přes roh</label>`;
    h += `<label class="chk"><input type="checkbox" data-o="zrcadlo"${o.zrcadlo ? ' checked' : ''}> Zrcadlit</label>`;
  }
  if (o.typ === 'symbol') {
    h += `<label class="pop">Symbol</label><div class="symboly mala">${P.SYMBOLY.filter(s => s[0] !== 'zadny').map(([id, n]) => `<button type="button" data-osymbol="${id}" aria-pressed="${o.symbol === id}" title="${n}" aria-label="${n}">${P.symbolSVG(id, '#111', '#fff')}</button>`).join('')}</div>`;
    h += `<label class="chk"><input type="checkbox" data-obarva-ram${o.barva ? '' : ' checked'}> Barva jako hlavní symbol</label><input type="color" data-o="barva" value="${o.barva || d.symbolBarva || d.barva}"${o.barva ? '' : ' hidden'}>`;
  }
  if (o.typ === 'text') {
    h += `<label class="pop">Text <span class="hint">(**tučně**, *kurzíva*)</span></label><textarea data-o="text" rows="3">${P.esc(o.text)}</textarea>`;
    h += `<div class="radek"><div><label class="pop">Písmo</label>${sel('pismo', [['jmeno', 'jako jméno'], ['text', 'jako text']].concat(PISMA_JMENO.map(f => [f, f])), o.pismo)}</div>`
      + `<div><label class="pop">Velikost (pt)</label><input type="number" data-o="velikost" min="4" max="120" step="0.5" value="${o.velikost}"></div></div>`;
    h += `<div class="radek"><div><label class="pop">Zarovnání</label>${sel('zarovnaniText', [['center', 'na střed'], ['left', 'vlevo'], ['right', 'vpravo']], o.zarovnaniText)}</div><div><label class="pop">Barva</label><input type="color" data-o="barva" value="${o.barva || d.inkoust}"></div></div>`;
    h += `<div class="cipy" style="margin-top:8px"><label><input type="checkbox" data-o="tucne"${o.tucne ? ' checked' : ''}>Tučně</label><label><input type="checkbox" data-o="kurziva"${o.kurziva ? ' checked' : ''}>Kurzíva</label><label><input type="checkbox" data-o="velka"${o.velka ? ' checked' : ''}>VELKÁ PÍSMENA</label></div>`;
    h += rozsah('radkovani', 'Řádkování', 0.9, 2.2, 0.05, o.radkovani, '');
  }
  h += `<label class="chk"><input type="checkbox" data-o="zamceny"${o.zamceny ? ' checked' : ''}> Zamknout (v náhledu nepůjde chytit)</label>`;
  if (volne) h += `<div class="hint">Táhněte v náhledu, rohy mění velikost, kroužek nahoře otáčí (Shift = po 15°). Alt vypne přichytávání. Šipky posouvají o 1 mm (Shift o 5 mm), Delete maže.</div>`;
  el.innerHTML = h;
}
function zapisVlastnosti() {
  const o = vyber && najdi(vyber);
  if (!o) return;
  document.querySelectorAll('#vlastnosti [data-o]').forEach(el => {
    if (document.activeElement === el) return;
    const v = o[el.dataset.o];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.type === 'number') el.value = f1(+v);
    else if (el.type !== 'color' || v) el.value = v;
  });
  document.querySelectorAll('#vlastnosti [data-ohodn]').forEach(el => {
    const i = document.querySelector(`#vlastnosti input[type=range][data-o="${el.dataset.ohodn}"]`);
    el.textContent = formatHodn(o[el.dataset.ohodn], i ? i.dataset.jed : '');
  });
}
$('vlastnosti').addEventListener('input', e => {
  const el = e.target, o = najdi(vyber);
  if (!o) return;
  if (el.hasAttribute('data-obarva-ram')) { o.barva = el.checked ? '' : (d.symbolBarva || d.barva); zmena(); vykresliVlastnosti(); return; }
  const k = el.dataset.o; if (!k) return;
  let v = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? +el.value : el.value;
  if (el.type === 'number' && !isFinite(v)) return;
  if (k === 'umisteni') {
    const b = boxObj(o);
    const misto = u => u === 'vlevo' || u === 'vpravo' ? 'bok' : u;     // vlevo i vpravo sdílejí jedno místo vedle textu
    if (v !== 'volne') d.objekty.forEach(p => { if (p !== o && misto(p.umisteni) === misto(v)) { const bb = boxObj(p); p.umisteni = 'volne'; if (bb) { p.x = bb.cx; p.y = bb.cy; } } });
    if (v === 'volne' && b) { o.x = b.cx; o.y = b.cy; }
    o.umisteni = v; o.celaStrana = false;
    zmena(); vykresliVlastnosti(); return;
  }
  if (k === 'w' || k === 'x' || k === 'y') o.celaStrana = false;
  if (k === 'w') v = Math.max(3, v);
  o[k] = v;
  const tok = o.umisteni !== 'volne';
  if (['x', 'y', 'rot', 'opac'].includes(k) && !tok && stranaEl) { aplikujNaDom(o); kresliOvladani(); zapisVlastnosti(); ulozPozdeji(); zaznamenej(); vykresliSeznamPrvku(); }
  else { zmena(); zapisVlastnosti(); }
});
$('vlastnosti').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const o = najdi(vyber); if (!o) return;
  if (b.dataset.akce) return akcePrvku(b.dataset.akce);
  if (b.dataset.ovrstva) { o.vrstva = b.dataset.ovrstva; zmena(); vykresliVlastnosti(); }
  if (b.dataset.osymbol) { o.symbol = b.dataset.osymbol; zmena(); vykresliVlastnosti(); }
});
$('seznamPrvku').addEventListener('click', e => {
  const b = e.target.closest('button[data-akce]');
  if (b) return akcePrvku(b.dataset.akce, b.dataset.id);
  const r = e.target.closest('[data-vyber]');
  if (r) vyber_(r.dataset.vyber);
});
$('plovak').addEventListener('click', e => { const b = e.target.closest('[data-akce]'); if (b) akcePrvku(b.dataset.akce); });

/* ---------- editor (texty a vzhled) ---------- */
const opt = (v, t) => `<option value="${P.esc(v)}">${P.esc(t)}</option>`;
function naplnSelecty() {
  const z = d.pohlavi === 'z', r = t => P.rod(t, z).replace(/\u00a0/g, ' ');
  const sl = (id, pary) => { $(id).innerHTML = pary.map(([v, t]) => opt(v, t)).join(''); $(id).value = d[id]; };
  sl('uvod', [['bolest', 'S bolestí v srdci oznamujeme…'], ['zarmutek', 'S hlubokým zármutkem oznamujeme…'], ['smutek', 'Se smutkem v srdci oznamujeme…'],
    ['oznamujeme', 'Oznamujeme všem příbuzným…'], ['vule', 'Smířeni s vůlí Boží oznamujeme…'], ['zadny', 'Bez úvodu – „Dne … nás opustil…“']]);
  sl('sloveso', Object.entries(P.SLOVESA).map(([k, v]) => [k, (v.nas ? 'nás ' : '') + r(v.t)]));
  sl('okolnost', Object.entries(P.OKOLNOSTI).map(([k, v]) => [k, v ? r(v) : '— neuvádět —']));
  const vek = s => r(P.vekText(d.narozeni, d.umrti, s)) || '(zkontrolujte data narození a úmrtí)';
  sl('vek', [['vek', vek('vek')], ['nedozite', vek('nedozite')], ['pozehnany', vek('pozehnany')], ['zadny', '— neuvádět —']]);
  sl('privlastek', P.PRIVLASTKY.map(p => [p[0], p[0] === 'zadny' ? '— bez přívlastku —' : p[z ? 2 : 1]]));
  sl('dataStyl', [['hvezda', '* 12. 3. 1942   † 3. 12. 2026'], ['slovy', '* 12. března 1942   † 3. prosince 2026'], ['pomlcka', '12. 3. 1942 – 3. 12. 2026'], ['roky', '1942 – 2026'], ['zadny', '— neuvádět —']]);
  sl('obradTyp', [['rozlouceni', 'Poslední rozloučení'], ['obrad', 'Smuteční obřad'], ['mse', 'Zádušní mše svatá'], ['pohreb', 'Pohřeb'],
    ['uzky', 'V úzkém rodinném kruhu'], ['bez', 'Bez obřadu'], ['pozdeji', 'Termín bude upřesněn'], ['zadny', '— neuvádět —']]);
  sl('casStyl', [['hodin', 've 13.00 hodin'], ['hod', 've 13.00 hod.'], ['dvojtecka', 've 13:00']]);
  sl('ulozeni', [['zadne', '— neuvádět —'], ['hrob', 'tělo do rodinného hrobu'], ['urna', 'urna do rodinného hrobu'], ['rozptyl', 'rozptyl popela']]);
  sl('podekovani', Object.entries(P.PODEKOVANI).map(([k, v]) => [k, v || '— bez poděkování —']).concat([['vlastni', 'Vlastní text…']]));
  sl('vzpomente', Object.entries(P.VZPOMENTE).map(([k, v]) => [k, v ? r(v) : '— neuvádět —']).concat([['vlastni', 'Vlastní text…']]));
  $('oslTxt').textContent = z ? 'paní' : 'pan';
  $('vztahy').innerHTML = P.VZTAHY.map(v => `<label><input type="checkbox" value="${v[0]}"${d.vztahy.includes(v[0]) ? ' checked' : ''}>${v[z ? 2 : 1]}${d.vztahy.includes(v[0]) && d.vztahy.length > 1 ? ` <small>${d.vztahy.indexOf(v[0]) + 1}</small>` : ''}</label>`).join('');
  const skup = { lidove: 'Lidové verše', bible: 'Bible kralická', modlitba: 'Modlitba' };
  $('versVyber').innerHTML = opt('-1', '— vlastní text —') + Object.entries(skup).map(([s, n]) => `<optgroup label="${n}">`
    + P.VERSE.map((v, i) => v.s === s ? opt(i, r(v.t).replace(/\n/g, ' ') + (v.a ? ` (${v.a})` : '')) : '').join('') + '</optgroup>').join('');
  $('versVyber').value = String(d.versIdx >= 0 ? d.versIdx : -1);
}
const miniRam = (typ, barva) => P.ramSvg(105, 74, { typ, barva: barva || '#111', sila: 1.4 }).replace(/style="[^"]*"/, 'style="position:absolute;inset:0;width:100%;height:100%"');
function naplnPevne() {
  $('format').innerHTML = Object.entries(P.FORMATY).map(([k, f]) => opt(k, f.nazev)).join('');
  $('formatLista').innerHTML = $('format').innerHTML;
  $('fText').innerHTML = PISMA.map(f => opt(f, f)).join('');
  $('fJmeno').innerHTML = PISMA_JMENO.map(f => opt(f, f)).join('');
  $('nadpisyPoz').innerHTML = P.NADPISY_POZUSTALYCH.map(t => `<option value="${P.esc(t)}">`).join('');
  $('symboly').innerHTML = `<button type="button" data-symbol="zadny" class="bez" title="Bez symbolu">bez symbolu</button>`
    + Object.entries(P.SKUPINY_SYMBOLU).map(([sk, n]) => `<div class="skup-sym">${n}</div>` + P.SYMBOLY.filter(s => s[2] === sk)
      .map(([id, nz]) => `<button type="button" data-symbol="${id}" title="${nz}" aria-label="${nz}">${P.symbolSVG(id, '#111', '#fff')}</button>`).join('')).join('');
  $('ramy').innerHTML = P.RAMY.map(([id, n]) => `<button type="button" data-ram="${id}" title="${n}" aria-label="${n}"><span class="mini-strana">${id === 'zadny' ? '' : miniRam(id)}</span><small>${n}</small></button>`).join('');
  $('oddelovac').innerHTML = P.ODDELOVACE.map(([k, n]) => opt(k, n)).join('');
  $('casti').innerHTML = P.CASTI.map(([id, n]) => `<label><input type="checkbox" data-cast="${id}">${n}</label>`).join('');
  $('castStylu').innerHTML = CASTI_STYLU.map(([k, n]) => opt(k, n)).join('');
  $('stPismo').innerHTML = opt('text', 'jako text') + opt('jmeno', 'jako jméno') + PISMA_JMENO.map(f => opt(f, f)).join('');
  $('papiry').innerHTML = PAPIRY.map(([c, n]) => `<button type="button" data-papir="${c}" title="${n}" aria-label="${n}" style="background:${c}"></button>`).join('');
  $('nabSablona').innerHTML = '<div class="titulek">Šablony vzhledu</div><div class="sablony">' + Object.entries(SABLONY).map(([k, s]) =>
    `<button type="button" class="sab" data-sablona="${k}"><span class="mini-strana" style="background:${s.papir || '#fff'}">${miniRam(s.ram, s.barva)}`
    + `${s.symbol !== 'zadny' ? `<span class="mini-sym">${P.symbolSVG(s.symbol, s.barva || '#111', s.papir || '#fff')}</span>` : '<span class="mini-sym txt">Aa</span>'}</span><small>${P.esc(s.nazev)}</small></button>`).join('')
    + '</div><div class="hint" style="padding:4px 10px">Šablona změní jen vzhled – texty a prvky zůstanou.</div>';
}
function zapisDoEditoru() {
  document.querySelectorAll('#editor [data-k]').forEach(el => {
    const k = el.dataset.k, v = d[k];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (document.activeElement !== el) el.value = v == null ? '' : v;
  });
  document.querySelectorAll('[data-hodn]').forEach(el => {
    const k = el.dataset.hodn, v = +d[k];
    el.textContent = (k === 'okraj' || k === 'ramOdsaz') ? f1(v) + ' mm' : (k === 'velikost' || k === 'ramSila' || k === 'paskaSila') ? Math.round(v * 100) + ' %' : v.toFixed(2).replace('.', ',');
  });
  $('formatLista').value = d.format;
  const aria = (s, attr, hod) => document.querySelectorAll(s).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(hod))));
  aria('#druhSeg button', 'druh', d.druh); aria('#pohlaviSeg button', 'pohlavi', d.pohlavi); aria('#sloupceSeg button', 'sloupce', d.pozustaliSloupce);
  aria('#symboly button', 'symbol', d.symbol); aria('#ramy button', 'ram', d.ram); aria('#papiry button', 'papir', d.papir);
  document.querySelectorAll('[data-cast]').forEach(c => { c.checked = !d.skryte[c.dataset.cast]; });
  document.querySelectorAll('[data-oddkde]').forEach(c => { c.checked = !!d.oddKde[c.dataset.oddkde]; });
  $('oddVolby').hidden = d.oddelovac === 'zadny';
  $('symbolBarvaVlastni').checked = !!d.symbolBarva; $('symbolBarva').hidden = !d.symbolBarva; if (!d.symbolBarva) $('symbolBarva').value = d.barva;
  $('oddBarvaVlastni').checked = !!d.oddBarva; $('oddBarva').hidden = !d.oddBarva; if (!d.oddBarva) $('oddBarva').value = d.barva;
  $('vzpominkaVolby').hidden = d.druh !== 'vzpominka';
  $('parteVolby').hidden = d.druh !== 'parte';
  $('vztahyBox').hidden = d.druh === 'podekovani';
  $('sekceObrad').hidden = d.druh === 'vzpominka';
  ['ulozeni', 'ulozeniMisto', 'obradTyp', 'casStyl', 'obradMisto', 'obradCas'].forEach(id => { $(id).disabled = d.druh === 'podekovani'; });
  $('podekovaniBox').hidden = d.druh !== 'parte';
  $('vzpomenteBox').hidden = d.druh === 'podekovani';
  $('rozenaBox').hidden = d.pohlavi !== 'z';
  $('podekovaniVlastni').hidden = d.podekovani !== 'vlastni';
  $('vzpomenteVlastni').hidden = d.vzpomente !== 'vlastni';
  $('vlastniRozmer').hidden = d.format !== 'vlastni';
  $('velikostBox').hidden = d.prizpusobit === 'vyplnit';
  $('ramVolby').hidden = d.ram === 'zadny';
  $('paskaSilaBox').hidden = d.paska === 'zadna';
  $('druhHint').textContent = {
    parte: 'Oznámení o úmrtí s pozváním na poslední rozloučení.',
    podekovani: 'Poděkování za účast na pohřbu (do novin, na nástěnku). Datum rozloučení zadejte v sekci Poslední rozloučení.',
    vzpominka: 'Vzpomínka k výročí úmrtí nebo nedožitým narozeninám.',
  }[d.druh];
  // typografie vybrané části
  const s = d.styly[castStylu];
  $('castStylu').value = castStylu;
  document.querySelectorAll('[data-st]').forEach(el => {
    const k = el.dataset.st;
    if (el.type === 'checkbox') el.checked = !!s[k];
    else if (k === 'barva') el.value = s.barva || d.inkoust;
    else if (document.activeElement !== el) el.value = s[k];
  });
  $('stBarvaVlastni').checked = !!s.barva; $('stBarva').hidden = !s.barva;
  $('stVelHodn').textContent = Math.round(s.vel * 100) + ' %';
  $('stRozpalHodn').textContent = (+s.rozpal).toFixed(2).replace('.', ',');
  // výsledné texty
  const auto = { uvod: P.uvodAuto(d, dnesIso()), rozlouceni: P.rozlouceniAuto(d) };
  for (const blok of ['uvod', 'rozlouceni']) {
    const ta = document.querySelector(`[data-blok="${blok}"]`), rucne = d.rucne[blok] != null;
    if (document.activeElement !== ta) ta.value = rucne ? d.rucne[blok] : P.rod(auto[blok], d.pohlavi === 'z').replace(/⟦([^⟧]*)⟧/g, '[$1]').replace(/\u00a0/g, ' ');
    const sv = document.querySelector(`[data-stav="${blok}"]`);
    sv.className = 'auto-stav' + (rucne ? ' rucne' : '');
    sv.innerHTML = rucne ? '✍️ Upraveno ručně – změny údajů výše se sem nepromítnou. <button type="button" class="mini" data-auto="' + blok + '">↺ Automaticky</button>' : '⚙️ Sestaveno automaticky z údajů výše.';
  }
  const { w, h } = P.rozmer(d), r = P.rozvrhTisku(w, h);
  $('tlTiskJeden').setAttribute('aria-pressed', String(d.tiskRezim === 'jeden' || (d.tiskRezim === 'a4' && r.n < 2)));
  $('tlTiskA4').setAttribute('aria-pressed', String(d.tiskRezim === 'a4' && r.n >= 2));
  $('tlTiskTiskarna').setAttribute('aria-pressed', String(d.tiskRezim === 'tiskarna'));
  $('tlTiskZnacky').setAttribute('aria-pressed', String(!!d.tiskZnacky));
  $('tlPng150').setAttribute('aria-pressed', String(+d.pngDpi === 150));
  $('tlPng300').setAttribute('aria-pressed', String(+d.pngDpi !== 150));
  $('tlTiskA4').textContent = `Více kusů na list A4 (${r.n}×)`;
  $('tlTiskA4').disabled = r.n < 2;
}
function zmena(predvyplnit, bezHistorie) {
  if (predvyplnit) naplnSelecty();
  zapisDoEditoru();
  vykresli();
  ulozPozdeji();
  if (!bezHistorie) zaznamenej();
}
document.getElementById('editor').addEventListener('input', e => {
  const el = e.target;
  if (el.closest('#vlastnosti')) return;
  if (el.dataset.k) {
    const k = el.dataset.k;
    // vlastní rozměr se při psaní neořezává („1“ → 40 uprostřed psaní 150) – mimo rozsah se počká na dopsání
    if ((k === 'vlastniW' || k === 'vlastniH') && !(+el.value >= 40 && +el.value <= 420)) return;
    const stary = ['format', 'vlastniW', 'vlastniH'].includes(k) ? P.rozmer(d) : null;
    d[k] = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? +el.value : el.value;
    if (k === 'vers' || k === 'versAutor') { d.versIdx = -1; $('versVyber').value = '-1'; }
    if (stary) zmenaFormatu(stary);
    if (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date' || el.type === 'color') zmena(['narozeni', 'umrti'].includes(k));
    else { vykresli(); zapisDoEditoru(); ulozPozdeji(); zaznamenej(); }
    return;
  }
  if (el.dataset.st) {
    const s = d.styly[castStylu], k = el.dataset.st;
    s[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    zmena(); return;
  }
  if (el.id === 'stBarvaVlastni') { d.styly[castStylu].barva = el.checked ? d.inkoust : ''; zmena(); return; }
  if (el.id === 'castStylu') { castStylu = el.value; zapisDoEditoru(); return; }
  if (el.id === 'symbolBarvaVlastni') { d.symbolBarva = el.checked ? d.barva : ''; zmena(); return; }
  if (el.id === 'oddBarvaVlastni') { d.oddBarva = el.checked ? d.barva : ''; zmena(); return; }
  if (el.dataset.oddkde) { d.oddKde[el.dataset.oddkde] = el.checked; zmena(); return; }
  if (el.dataset.blok) { d.rucne[el.dataset.blok] = el.value; vykresli(); zapisDoEditoru(); ulozPozdeji(); zaznamenej(); return; }
  if (el.id === 'versVyber') {
    const i = +el.value; d.versIdx = i;
    if (i >= 0) { d.vers = P.rod(P.VERSE[i].t, d.pohlavi === 'z'); d.versAutor = P.VERSE[i].a || ''; }
    zmena(); return;
  }
  if (el.closest('#vztahy')) {
    d.vztahy = d.vztahy.filter(x => x !== el.value);
    if (el.checked) d.vztahy.push(el.value);
    zmena(true); return;
  }
  if (el.dataset.cast) { if (el.checked) delete d.skryte[el.dataset.cast]; else d.skryte[el.dataset.cast] = true; zmena(); }
});
document.getElementById('editor').addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.k === 'vlastniW' || el.dataset.k === 'vlastniH') {
    const stary = P.rozmer(d);
    d[el.dataset.k] = Math.min(420, Math.max(40, Math.round(+el.value) || VYCHOZI[el.dataset.k]));
    el.value = d[el.dataset.k];
    zmenaFormatu(stary); zmena();
  }
});
document.getElementById('editor').addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b || b.closest('#vlastnosti') || b.closest('#seznamPrvku')) return;
  if (b.dataset.druh) {
    if (b.dataset.druh === d.druh) return;
    if (d.rucne.uvod != null && !(await dlg().potvrd('Úvodní text jste upravili ručně. Při změně druhu oznámení se nahradí novým automatickým textem. Pokračovat?'))) return;
    const stary = d.druh; d.druh = b.dataset.druh;
    const nadpisy = { parte: '', podekovani: 'Poděkování', vzpominka: 'Vzpomínka' };
    if (!d.nadpis || d.nadpis === nadpisy[stary]) d.nadpis = nadpisy[d.druh];
    if (d.druh === 'vzpominka' && !P.datum(d.vzpominkaDatum)) d.vzpominkaDatum = pristiVyroci();
    if (d.druh === 'vzpominka' && d.pozustaliNadpis === 'Zarmoucená rodina') d.pozustaliNadpis = 'S láskou vzpomínají';
    if (d.druh !== 'vzpominka' && d.pozustaliNadpis === 'S láskou vzpomínají') d.pozustaliNadpis = 'Zarmoucená rodina';
    delete d.rucne.uvod;
    zmena(true);
  } else if (b.dataset.pohlavi) {
    d.pohlavi = b.dataset.pohlavi;
    if (d.versIdx >= 0 && P.VERSE[d.versIdx]) d.vers = P.rod(P.VERSE[d.versIdx].t, d.pohlavi === 'z');
    zmena(true);
  } else if (b.dataset.sloupce) { d.pozustaliSloupce = +b.dataset.sloupce; zmena(); }
  else if (b.dataset.symbol) { d.symbol = b.dataset.symbol; zmena(); }
  else if (b.dataset.ram) { d.ram = b.dataset.ram; zmena(); }
  else if (b.dataset.papir) { d.papir = b.dataset.papir; zmena(); }
  else if (b.dataset.auto) { delete d.rucne[b.dataset.auto]; zmena(); }
  else if (b.dataset.pridat) {
    const { w, h } = P.rozmer(d);
    if (b.dataset.pridat === 'symbol') pridejPrvek(novyObjekt('symbol', { symbol: d.symbol !== 'zadny' ? d.symbol : 'kriz', w: Math.round(Math.min(w, h) * 0.12), x: w * 0.85, y: h * 0.2 }));
    else if (b.dataset.pridat === 'text') pridejPrvek(novyObjekt('text', { w: Math.round(w * 0.6), y: h * 0.85 }));
    else vyberSoubor({ druh: b.dataset.pridat });
  }
  else if (b.dataset.stylVychozi != null) { d.styly[castStylu] = stylZaklad(castStylu); zmena(); }
  else if (b.dataset.vlozitProsbu) { d.prosba = (d.prosba ? d.prosba.trim() + '\n' : '') + b.dataset.vlozitProsbu; zmena(); const ta = $('prosba'); ta.focus(); const i = ta.value.indexOf('…'); if (i >= 0) ta.setSelectionRange(i, i + 1); }
});
function pristiVyroci() {
  const u = P.datum(d.umrti); if (!u) return '';
  let r = new Date().getFullYear();
  const iso = rr => `${rr}-${String(u.m).padStart(2, '0')}-${String(u.d).padStart(2, '0')}`;
  if (iso(r) < dnesIso()) r++;
  if (r <= u.r) r = u.r + 1;
  return P.datum(iso(r)) ? iso(r) : `${r}-${String(u.m).padStart(2, '0')}-28`;
}
$('formatLista').addEventListener('change', e => { const stary = P.rozmer(d); d.format = e.target.value; zmenaFormatu(stary); zoom = 'vejit'; zmena(); });

/* ---------- šablony ---------- */
function pouzijSablonu(k) {
  const s = SABLONY[k]; if (!s) return;
  const kopie = Object.assign({}, s); delete kopie.nazev; delete kopie.jmenoVelka; delete kopie.jmenoTucne;
  Object.assign(d, VZHLED, kopie, { sablona: k });
  d.styly.jmeno.velka = !!s.jmenoVelka;
  d.styly.jmeno.tucne = s.jmenoTucne !== false;
  zmena();
}

/* ---------- tisk ---------- */
function prvekZHtml(html) { const t = document.createElement('div'); t.innerHTML = html; return t.firstElementChild; }
function klonStrany() { const c = stranaEl.cloneNode(true); c.style.transform = ''; c.classList.add('export'); return c; }
function pripravTisk() {
  const { w, h } = P.rozmer(d), t = $('tisk');
  t.innerHTML = '';
  const r = P.rozvrhTisku(w, h), list = document.createElement('div');
  list.className = 'list';
  const zn = (css) => { const e = document.createElement('div'); e.className = 'znacka'; e.style.cssText = css; list.appendChild(e); };
  let LW, LH;
  if (d.tiskRezim === 'tiskarna') {
    const S = 3, M = 12;
    LW = w + 2 * M; LH = h + 2 * M;
    const c = prvekZHtml(stranaHtml({ spad: S }));
    c.classList.add('export'); c.style.setProperty('--s', stranaEl.style.getPropertyValue('--s'));
    c.style.left = (M - S) + 'mm'; c.style.top = (M - S) + 'mm';
    list.appendChild(c);
    const L = M - S - 2;
    for (const x of [M, M + w]) { zn(`left:${x - 0.05}mm;top:0;width:.1mm;height:${L}mm;background:#000`); zn(`left:${x - 0.05}mm;bottom:0;width:.1mm;height:${L}mm;background:#000`); }
    for (const y of [M, M + h]) { zn(`top:${y - 0.05}mm;left:0;height:.1mm;width:${L}mm;background:#000`); zn(`top:${y - 0.05}mm;right:0;height:.1mm;width:${L}mm;background:#000`); }
  } else if (d.tiskRezim === 'a4' && r.n >= 2) {
    LW = r.listW; LH = r.listH;
    for (let i = 0; i < r.sl; i++) for (let j = 0; j < r.ra; j++) { const c = klonStrany(); c.style.left = (r.ox + i * w) + 'mm'; c.style.top = (r.oy + j * h) + 'mm'; list.appendChild(c); }
    if (d.tiskZnacky) {
      for (let i = 0; i <= r.sl; i++) { const x = r.ox + i * w; if (x < 0.6 || x > LW - 0.6) continue; zn(`left:${x - 0.08}mm;top:0;width:.16mm;height:6mm`); zn(`left:${x - 0.08}mm;bottom:0;width:.16mm;height:6mm`); }
      for (let j = 0; j <= r.ra; j++) { const y = r.oy + j * h; if (y < 0.6 || y > LH - 0.6) continue; zn(`top:${y - 0.08}mm;left:0;height:.16mm;width:6mm`); zn(`top:${y - 0.08}mm;right:0;height:.16mm;width:6mm`); }
    }
  } else { LW = w; LH = h; const c = klonStrany(); c.style.left = '0'; c.style.top = '0'; list.appendChild(c); }
  list.style.width = LW + 'mm'; list.style.height = LH + 'mm';
  $('tiskStranka').textContent = `@page{size:${LW}mm ${LH}mm;margin:0}`;
  t.appendChild(list);
}
addEventListener('beforeprint', pripravTisk);
addEventListener('afterprint', () => { $('tisk').innerHTML = ''; });
async function stahniPng() {
  if (typeof html2canvas === 'undefined') return dlg().chyba('Export PNG není dostupný – knihovna se nenačetla.');
  const dilna = $('pngDilna'), c = klonStrany();
  dilna.innerHTML = ''; dilna.appendChild(c);
  try {
    await document.fonts.ready;
    const platno = await html2canvas(c, { scale: (+d.pngDpi || 300) / 96, backgroundColor: d.papir, useCORS: true, logging: false });
    const blob = await new Promise(ok => platno.toBlob(ok, 'image/png'));
    stahni(blob, nazevSouboru('png'));
  } catch (e) { dlg().chyba('Obrázek se nepodařilo vytvořit.'); }
  finally { dilna.innerHTML = ''; }
}
function nazevSouboru(pripona) {
  const z = { parte: 'parte', podekovani: 'podekovani', vzpominka: 'vzpominka' }[d.druh];
  const jm = (d.prijmeni || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  return `${z}${jm ? '-' + jm : ''}.${pripona}`;
}
function stahni(blob, jmeno) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = jmeno;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- návrhy, export, import ---------- */
function navrhy() { try { const x = JSON.parse(localStorage.getItem(KLIC_NAVRHY) || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; } }
async function ulozNavrh() {
  const vychozi = [d.jmeno, d.prijmeni].filter(Boolean).join(' ') + ' – ' + ({ parte: 'parte', podekovani: 'poděkování', vzpominka: 'vzpomínka' })[d.druh];
  const n = await dlg().zeptej('Název návrhu:', vychozi);
  if (!n || !n.trim()) return;
  const seznam = navrhy(), stavajici = seznam.find(x => x.nazev === n.trim());
  if (stavajici && !(await dlg().potvrd(`Návrh „${n.trim()}“ už existuje. Přepsat?`))) return;
  const zaznam = { id: stavajici ? stavajici.id : 'n' + Date.now().toString(36), nazev: n.trim(), ulozeno: new Date().toISOString(), data: JSON.parse(JSON.stringify(d)) };
  const novy = seznam.filter(x => x !== stavajici); novy.unshift(zaznam);
  try { localStorage.setItem(KLIC_NAVRHY, JSON.stringify(novy)); dlg().info('💾 Návrh uložen'); } catch (e) { dlg().chyba('Návrh se nepodařilo uložit – úložiště je plné.'); }
}
function vykresliNavrhy() {
  const s = navrhy();
  $('navrhySeznam').innerHTML = s.length ? s.map(n => `<div class="navrh-pol"><div class="nz"><b>${P.esc(n.nazev)}</b><small>${new Date(n.ulozeno).toLocaleString('cs-CZ')}</small></div>`
    + `<button type="button" class="tl" data-otevrit="${n.id}">Otevřít</button><button type="button" class="tl" data-smazat="${n.id}" title="Smazat" aria-label="Smazat">🗑</button></div>`).join('')
    : '<p class="hint">Zatím tu nic není. Návrh uložíte přes 📁 Soubor → Uložit návrh.</p>';
}
$('navrhySeznam').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.otevrit) {
    const n = navrhy().find(x => x.id === b.dataset.otevrit); if (!n) return;
    if (!(await dlg().potvrd(`Otevřít návrh „${n.nazev}“? Rozpracované oznámení se nahradí (vrátit ho jde tlačítkem Zpět).`))) return;
    zrusTah(); d = normalizuj(n.data); vyber = null; zmena(true); vykresliVlastnosti(); zavriModal('navrhyBg');
  } else if (b.dataset.smazat) {
    const n = navrhy().find(x => x.id === b.dataset.smazat);
    if (!n || !(await dlg().potvrd(`Smazat návrh „${n.nazev}“?`))) return;
    localStorage.setItem(KLIC_NAVRHY, JSON.stringify(navrhy().filter(x => x.id !== n.id)));
    vykresliNavrhy(); uklidFotky();
  }
});
async function exportuj() {
  const fotky = {};
  for (const o of d.objekty) if (o.fotoId && !fotky[o.fotoId]) { try { const u = await O.nacti(o.fotoId); if (u) fotky[o.fotoId] = u; } catch (e) { /* chybí */ } }
  const obsah = { typ: 'smutecni-oznameni', verze: 2, data: d, fotky };
  stahni(new Blob([JSON.stringify(obsah, null, 1)], { type: 'application/json' }), nazevSouboru('json'));
}
$('importSoubor').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const x = JSON.parse(await f.text());
    if (!x || x.typ !== 'smutecni-oznameni' || typeof x.data !== 'object') throw new Error('typ');
    const data = JSON.parse(JSON.stringify(x.data));
    const fotky = Object.assign({}, x.fotky || {});
    if (typeof x.foto === 'string' && x.data.fotoId) fotky[x.data.fotoId] = x.foto;          // export verze 1
    const mapa = {}, nove = [];
    try {
      for (const [id, url] of Object.entries(fotky)) {
        // jen rastrové obrázky v base64 – SVG nebo jiný obsah by šel podstrčit do <img src="…">
        if (typeof url !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)) continue;
        const nid = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await O.uloz(nid, url); mapa[id] = nid; nove.push(nid);
      }
    } catch (chybaUloziste) {
      for (const id of nove) { try { await O.smaz(id); } catch (e2) { /* nic */ } }
      return dlg().chyba('Obrázky se nepodařilo uložit – úložiště prohlížeče je nejspíš plné. Smažte nepotřebné návrhy a zkuste to znovu.');
    }
    if (data.fotoId) data.fotoId = mapa[data.fotoId] || null;
    (data.objekty || []).forEach(o => { if (o && o.fotoId) o.fotoId = mapa[o.fotoId] || null; });
    zrusTah(); d = normalizuj(data); vyber = null; zmena(true); vykresliVlastnosti(); uklidFotky();
    dlg().info('⬆️ Oznámení načteno');
  } catch (err) { dlg().chyba('Soubor není export z Generátoru smutečních oznámení.'); }
});
async function kopiruj() {
  const t = P.prostyText(d, dnesIso());
  try { await navigator.clipboard.writeText(t); dlg().info('📋 Text zkopírován'); }
  catch (e) { await dlg().zeptej('Zkopírujte text ručně (Ctrl+C):', t); }
}

/* ---------- příkazy, nabídky, klávesy ---------- */
const PRIKAZY = {
  tisk: () => { pripravTisk(); window.print(); },
  png: stahniPng,
  zpet: () => krokHistorie(-1),
  vpred: () => krokHistorie(1),
  oddalit: () => { zoom = Math.max(0.2, aktualniK / 1.2); umistiNahled(); },
  priblizit: () => { zoom = Math.min(6, aktualniK * 1.2); umistiNahled(); },
  vejit: () => { zoom = 'vejit'; umistiNahled(); },
  napoveda: () => otevriModal('napovedaBg'),
  nove: async () => {
    if (!(await dlg().potvrd('Začít nové oznámení? Rozpracovaný text i prvky se nahradí ukázkou (uložené návrhy zůstanou).'))) return;
    const ponech = {}; ['format', 'sablona', 'tiskRezim', 'tiskZnacky', 'pngDpi'].forEach(k => { ponech[k] = d[k]; });
    d = normalizuj(ponech); vyber = null;
    if (SABLONY[d.sablona]) pouzijSablonu(d.sablona); else zmena(true);
    naplnSelecty(); vykresliVlastnosti(); uklidFotky();
  },
  ulozit: ulozNavrh,
  navrhy: () => { vykresliNavrhy(); otevriModal('navrhyBg'); },
  kopirovat: kopiruj,
  export: exportuj,
  import: () => $('importSoubor').click(),
  vlozitObrazek: () => vyberSoubor({}),
  vlozitPortret: () => vyberSoubor({ druh: 'portret' }),
  vlozitPozadi: () => vyberSoubor({ druh: 'pozadi' }),
  vlozitSymbol: () => { const { w, h } = P.rozmer(d); pridejPrvek(novyObjekt('symbol', { symbol: d.symbol !== 'zadny' ? d.symbol : 'kriz', w: Math.round(Math.min(w, h) * 0.12), x: w * 0.85, y: h * 0.2 })); },
  vlozitText: () => { const { w, h } = P.rozmer(d); pridejPrvek(novyObjekt('text', { w: Math.round(w * 0.6), y: h * 0.85 })); },
  tiskJeden: () => { d.tiskRezim = 'jeden'; zmena(); },
  tiskA4: () => { d.tiskRezim = 'a4'; zmena(); },
  tiskTiskarna: () => { d.tiskRezim = 'tiskarna'; zmena(); },
  tiskZnacky: () => { d.tiskZnacky = !d.tiskZnacky; zmena(); },
  png150: () => { d.pngDpi = 150; zmena(); },
  png300: () => { d.pngDpi = 300; zmena(); },
};
function zavriNabidky() {
  document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
  document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
  e.stopPropagation();
  const n = $(b.dataset.nabidka), bylo = !n.hidden;
  zavriNabidky();
  if (bylo) return;
  n.hidden = false; b.setAttribute('aria-expanded', 'true');
  const r = b.getBoundingClientRect();
  n.style.top = (r.bottom + 4) + 'px';
  n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
}));
document.addEventListener('click', e => {
  const s = e.target.closest('[data-sablona]');
  if (s) { zavriNabidky(); return pouzijSablonu(s.dataset.sablona); }
  const b = e.target.closest('[data-prikaz]');
  if (b && !b.disabled) {
    e.stopPropagation();
    if (!b.closest('#nabTisk')) zavriNabidky();
    const f = PRIKAZY[b.dataset.prikaz]; if (f) f();
    return;
  }
  if (!e.target.closest('.nabidka')) zavriNabidky();
});
document.querySelectorAll('#prepinac [data-pohled]').forEach(b => b.addEventListener('click', () => {
  document.body.classList.toggle('pohled-nahled', b.dataset.pohled === 'nahled');
  document.querySelectorAll('#prepinac [data-pohled]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  umistiNahled();
}));
function otevriModal(id) { $(id).classList.add('zobraz'); const z = $(id).querySelector('[data-zavrit]'); if (z) z.focus(); }
function zavriModal(id) { $(id).classList.remove('zobraz'); }
['napovedaBg', 'navrhyBg'].forEach(id => $(id).addEventListener('mousedown', e => { if (e.target === $(id) || e.target.closest('[data-zavrit]')) zavriModal(id); }));
const piseSe = el => el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'color'].includes(el.type)));
document.addEventListener('keydown', e => {
  if (document.querySelector('.orez-bg.zobraz')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { zavriNabidky(); ['napovedaBg', 'navrhyBg'].forEach(zavriModal); if (vyber && !piseSe(document.activeElement)) vyber_(null); return; }
  if (e.key === 'F1') { e.preventDefault(); return PRIKAZY.napoveda(); }
  if (ctrl && e.code === 'KeyS') { e.preventDefault(); return ulozNavrh(); }
  if (piseSe(document.activeElement)) return;
  if (ctrl && e.code === 'KeyZ') { e.preventDefault(); return krokHistorie(e.shiftKey ? 1 : -1); }
  if (ctrl && e.code === 'KeyY') { e.preventDefault(); return krokHistorie(1); }
  const o = vyber && najdi(vyber);
  if (!o) return;
  // šipky a Delete patří prvku jen tehdy, když fokus není v editoru (posuvník, tlačítko) ani v okně
  const fokus = document.activeElement;
  if (document.querySelector('.modal-bg.zobraz, dialog[open]')) return;
  if (fokus && fokus !== document.body && !fokus.closest('#scena')) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return akcePrvku('smazat'); }
  if (ctrl && e.code === 'KeyD') { e.preventDefault(); return akcePrvku('duplikovat'); }
  const kroky = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (kroky && o.umisteni === 'volne' && !o.zamceny) {
    e.preventDefault();
    const k = e.shiftKey ? 5 : 1;
    o.x = Math.round((o.x + kroky[0] * k) * 100) / 100; o.y = Math.round((o.y + kroky[1] * k) * 100) / 100; o.celaStrana = false;
    aplikujNaDom(o); kresliOvladani(); zapisVlastnosti(); ulozPozdeji(); zaznamenej();
  }
});
$('scena').addEventListener('wheel', e => {
  if (!(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();
  zoom = Math.min(6, Math.max(0.2, aktualniK * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); umistiNahled();
}, { passive: false });
// obrázky přetažením nebo vložením ze schránky
$('scena').addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('scena').classList.add('pretahuje'); } });
$('scena').addEventListener('dragleave', () => $('scena').classList.remove('pretahuje'));
$('scena').addEventListener('drop', e => {
  $('scena').classList.remove('pretahuje');
  const f = [...(e.dataTransfer.files || [])].find(x => x.type.startsWith('image/'));
  if (!f) return;
  e.preventDefault();
  const p = stranaEl ? bodMm(e) : null, { w, h } = P.rozmer(d);
  pridejObrazek(f, p && p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h ? { x: p.x, y: p.y } : {});
});
document.addEventListener('paste', e => {
  if (piseSe(document.activeElement)) return;
  const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(x => x.type.startsWith('image/'));
  if (f) { e.preventDefault(); pridejObrazek(f); }
});
let casResize = 0;
addEventListener('resize', () => { zavriNabidky(); clearTimeout(casResize); casResize = setTimeout(umistiNahled, 80); });

/* ---------- start ---------- */
if (window.self === window.top) document.body.classList.add('samostatne');
d = nacti();
if (poskozenaData) setTimeout(() => dlg().chyba('Uložené oznámení bylo poškozené – otevřela se ukázka. Původní data zůstala zálohovaná v prohlížeči.'), 600);
naplnPevne();
naplnSelecty();
zapisDoEditoru();
vykresli();
zapisHistorii();
const nacistPisma = () => Promise.all([d.fText, d.fJmeno].concat(d.objekty.filter(o => o.typ === 'text' && PISMA_JMENO.includes(o.pismo)).map(o => o.pismo))
  .flatMap(f => [`400 16px '${f}'`, `600 16px '${f}'`, `italic 400 16px '${f}'`].map(s => document.fonts.load(s, 'ěščřžýáíéůú').catch(() => null))));
nacistPisma().then(vykresli);
if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { if (!tah) vykresli(); });
uklidFotky();

// pro testy
window.SMUTECNI = {
  stav: () => d, nastav: x => { Object.assign(d, x); zmena(true); }, prizpusob: () => prizpusob(stranaEl), strana: () => stranaEl,
  pripravTisk, SABLONY, vyber: id => vyber_(id), vybrany: () => vyber, najdi, boxObj, novyObjekt, pridejPrvek, normalizuj, historie: () => [hPoz, historie.length],
};
})();
