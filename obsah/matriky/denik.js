/* Deník pátrání – data bez DOM (prohlížeč: window.MATRIKY_DENIK, node: require).
   Projekt: osoby (rodiče odkazem na id), sňatky, hledání. Data se píší volně („7. 11. 1741“, „asi 1705“, „před 1763“, „1704–1705“, „7. 9bris 1741“). */
(function (koren) {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports;
const M = uzel ? require('./jadro.js') : koren.MATRIKY, D = uzel ? require('./data.js') : koren.MATRIKY_DATA, K = M.K;
const VERZE = 1;
const VYSLEDKY = { planovano: 'v plánu', nalezeno: 'nalezeno', castecne: 'možná shoda', nenalezeno: 'nenalezeno', necitelne: 'nečitelné nebo chybí listy' };
const DRUHY = { N: 'matrika narozených', O: 'matrika oddaných', Z: 'matrika zemřelých', I: 'rejstřík', J: 'jiný pramen' };
/* tabulky bez prototypu: klíč „constructor“ ze souboru nebo z úložiště v nich není */
for (const o of [VYSLEDKY, DRUHY]) Object.setPrototypeOf(o, null);
const id = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const st = (s, max) => (s === null || s === undefined || typeof s === 'object' ? '' : String(s).replace(/\r\n?/g, '\n').slice(0, max || 500).trim());

const novaOsoba = o => ({ id: id('o'), jmeno: '', prijmeni: '', rodne: '', pohlavi: '', nar: '', narMisto: '', krest: '', um: '', umMisto: '', pohreb: '', povolani: '', bydliste: '', otec: '', matka: '', pozn: '', ...o });
const novySnatek = o => ({ id: id('s'), a: '', b: '', datum: '', misto: '', pozn: '', ...o });
const noveHledani = o => ({ id: id('h'), osoba: '', druh: 'N', archiv: '', farnost: '', kniha: '', od: '', do: '', strana: '', snimek: '', url: '', kdy: '', vysledek: 'planovano', prepis: '', pozn: '', ...o });
const novyProjekt = nazev => ({ format: 'matriky-denik', v: VERZE, id: id('p'), nazev: nazev || 'Můj rodokmen', vytvoreno: new Date().toISOString(), zmeneno: new Date().toISOString(), osoby: [], snatky: [], hledani: [] });

/* cokoli → platný projekt (cizí a poškozená pole zahodí, odkazy na neexistující osoby vyčistí); výjimka, když to deník není */
function normalizuj(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || !Array.isArray(p.osoby)) throw new Error('Soubor není deník pátrání');
  if (+p.v > VERZE) throw new Error('Deník je z novější verze stránky, obnovte ji a zkuste to znovu');
  const vyber = (vzor, x) => { const v = vzor({}); for (const k of Object.keys(v)) v[k] = st(x[k], k === 'prepis' || k === 'pozn' ? 20000 : 1000) || (k === 'id' ? v.id : ''); return v; };
  const ids = new Set(), jedin = x => { while (ids.has(x.id)) x.id = id('x'); ids.add(x.id); return x; }, obj = a => (Array.isArray(a) ? a.filter(x => x && typeof x === 'object') : []);
  const n = { ...novyProjekt(st(p.nazev, 120) || 'Deník'), id: st(p.id, 60) || id('p'), vytvoreno: st(p.vytvoreno, 40) || new Date().toISOString(), zmeneno: st(p.zmeneno, 40) || new Date().toISOString() };
  n.osoby = obj(p.osoby).map(x => jedin(vyber(novaOsoba, x)));
  const je = new Set(n.osoby.map(o => o.id));
  for (const o of n.osoby) { for (const r of ['otec', 'matka']) if (!je.has(o[r]) || o[r] === o.id) o[r] = ''; if (o.otec && o.otec === o.matka) o.matka = ''; if (!['m', 'z'].includes(o.pohlavi)) o.pohlavi = ''; }
  n.snatky = obj(p.snatky).map(x => jedin(vyber(novySnatek, x))).filter(s => je.has(s.a) && je.has(s.b) && s.a !== s.b);
  n.hledani = obj(p.hledani).map(x => jedin(vyber(noveHledani, x)));
  for (const h of n.hledani) { if (!je.has(h.osoba)) h.osoba = ''; if (!DRUHY[h.druh]) h.druh = 'J'; if (!VYSLEDKY[h.vysledek]) h.vysledek = 'planovano'; if (h.url && !/^https?:\/\//i.test(h.url)) { h.pozn = (h.pozn ? h.pozn + '\n' : '') + h.url; h.url = ''; } }
  return n;
}

/* ---------- data ---------- */
/* → { typ: '='|'asi'|'pred'|'po'|'mezi', r, m, d, r2 } | null */
function datum(text) {
  let t = String(text || '').trim(), typ = '=', m; if (!t) return null;
  if ((m = /^(?:mezi\s+)?(\d{3,4})\s*(?:[–—-]|\ba\b|\baž\b)\s*(\d{3,4})$/i.exec(t)) && +m[2] >= +m[1]) return { typ: 'mezi', r: +m[1], m: null, d: null, r2: +m[2] };
  if ((m = /^(?:asi|kolem|okolo|kol\.|cca\.?|ca\.?|circa|c\.|přibližně|zhruba|odhadem|~)\s*(?=[\d\p{L}])/iu.exec(t))) { typ = 'asi'; t = t.slice(m[0].length); } else if ((m = /^(před|pred|do|<)\s*(?=\d|r\.|rok)/i.exec(t))) { typ = 'pred'; t = t.slice(m[0].length); } else if ((m = /^(po|od|>)\s*(?=\d|r\.|ro[kc])/i.exec(t))) { typ = 'po'; t = t.slice(m[0].length); }
  t = t.replace(/^(?:v\s+)?(?:roce|rokem|roku|rok|r\.)\s*(?=\d{3,4}\s*\??$)/i, '');
  if (/\?$/.test(t)) { if (typ === '=') typ = 'asi'; t = t.replace(/\s*\?+$/, ''); }
  const hot = (r, mm, d) => (r >= 100 && (!mm || (mm >= 1 && mm <= 12)) && (!d || K.platneDatum(r, mm, d, r < 1585 ? 'jul' : 'greg')) ? { typ, r, m: mm || null, d: d || null, r2: null } : null);
  if ((m = /^(\d{3,4})$/.exec(t))) return hot(+m[1]);
  if ((m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(t))) return hot(+m[1], +m[2], m[3] ? +m[3] : 0);
  if ((m = /^(\d{1,2})\s*\/\s*(\d{3,4})$/.exec(t))) return hot(+m[2], +m[1]);
  if ((m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{3,4})$/.exec(t))) return hot(+m[3], +m[2], +m[1]);
  if ((m = /^([\p{L}\d]+)\s+(\d{3,4})$/u.exec(t)) && K.mesicZTextu(m[1])) return hot(+m[2], K.mesicZTextu(m[1]));
  const x = K.rozeberDatum(t); return x ? hot(x.r, x.m, x.d) : null;
}
function datumText(t) {
  const d = typeof t === 'object' ? t : datum(t); if (!d) return st(t);
  if (d.typ === 'mezi') return `${d.r}–${d.r2}`;
  return ({ asi: 'asi ', pred: 'před ', po: 'po ' }[d.typ] || '') + (d.d ? `${d.d}. ${d.m}. ${d.r}` : d.m ? `${d.m}/${d.r}` : d.r);
}
/* krajní roky, mezi nimiž událost leží; neznámá mez = null */
function meze(text) { const d = datum(text); if (!d) return [null, null]; return d.typ === '=' ? [d.r, d.r] : d.typ === 'mezi' ? [d.r, d.r2] : d.typ === 'asi' ? [d.r - 5, d.r + 5] : d.typ === 'pred' ? [null, d.r] : [d.r, null]; }
const GM = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function gedDatum(text) {
  const d = datum(text); if (!d) return st(text) ? `(${st(text).replace(/[()@\n]/g, ' ')})` : '';
  const kal = (r, m, x) => (r < 1584 || r === 1584 && x && M.kalendarPro(r, m, x, 'cechy') === 'jul' ? '@#DJULIAN@ ' : '');
  if (d.typ === 'mezi') return `BET ${kal(d.r)}${d.r} AND ${kal(d.r2)}${d.r2}`;
  return ({ asi: 'ABT ', pred: 'BEF ', po: 'AFT ' }[d.typ] || '') + kal(d.r, d.m, d.d) + [d.d, d.m && GM[d.m - 1], d.r].filter(Boolean).join(' ');
}

/* ---------- osoby ---------- */
const jmeno = o => (o ? [o.jmeno, o.prijmeni].filter(Boolean).join(' ') || '(beze jména)' : '');
const leta = o => { const a = datum(o.nar || o.krest), b = datum(o.um || o.pohreb), r = d => (d ? (d.typ === 'mezi' ? d.r + '–' + d.r2 : ({ asi: '~', pred: '<', po: '>' }[d.typ] || '') + d.r) : '?'); return a || b ? `* ${r(a)}${b ? ' † ' + r(b) : ''}` : ''; };
const podleId = p => new Map(p.osoby.map(o => [o.id, o]));
const citaceDne = iso => { const d = M.naDen(iso); return d ? `${d.d}. ${d.m}. ${d.r}` : ''; };
/* citace podle vzoru Národního archivu: archiv, sbírka, původce, signatura, druh a léta, strana. Dostupné na: … [cit. …]. */
function citace(h) {
  const a = D.ARCHIVY[h.archiv], leta_ = [h.od, h.do].filter(Boolean).filter((x, i, p) => p.indexOf(x) === i).join('–');
  const c = [a ? a.nazev : st(h.archiv), a && 'NOZI'.includes(h.druh) ? a.sbirka : '', h.farnost, /^(sign|inv|kniha|č\.|sig\.)/i.test(h.kniha) || !h.kniha ? h.kniha : 'sign. ' + h.kniha, (h.druh === 'J' ? '' : DRUHY[h.druh]) + (leta_ ? ' ' + leta_ : ''), h.strana && (/^\d+[rv]?$/.test(h.strana) ? (/[rv]$/.test(h.strana) ? 'fol. ' : 's. ') + h.strana : h.strana), h.snimek && 'snímek ' + h.snimek.replace(/^snímek\s*/i, '')].map(x => st(x)).filter(Boolean).join(', ');
  return c + (c ? '.' : '') + (h.url ? ` Dostupné na: ${h.url}${h.kdy ? ` [cit. ${citaceDne(h.kdy) || h.kdy}]` : ''}.` : '');
}

/* ---------- kdo a co chybí ---------- */
/* souvislé roky z [od, do] po odečtení už marně prohledaných let */
function zbyvaRoku(od, do_, hotovo) {
  let v = [[od, do_]];
  for (const [a, b] of hotovo) v = v.flatMap(([x, y]) => (b < x || a > y ? [[x, y]] : [[x, a - 1], [b + 1, y]].filter(r => r[0] <= r[1])));
  return v;
}
const rozsahy = v => v.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`)).join(', ');
/* → [{osoba, co: 'nar'|'rodice'|'snatek'|'um', nazev, druh, od, do, zbyva:[[a,b]], proc, planovano, id}] seřazené od nejsnáz splnitelného */
function chybi(p, dnesRok) {
  const os = podleId(p), v = [];
  const marne = (oid, druh) => p.hledani.filter(h => h.osoba === oid && h.druh === druh && h.vysledek === 'nenalezeno' && /^\d{4}$/.test(h.od)).map(h => [+h.od, /^\d{4}$/.test(h.do) ? +h.do : +h.od]);
  const plan = (oid, druh) => p.hledani.some(h => h.osoba === oid && h.druh === druh && h.vysledek === 'planovano');
  const dej = (o, co, nazev, druh, od, do_, proc, vaha) => {
    od = Math.max(1531, od); do_ = Math.min(dnesRok || 9999, do_);
    if (od > do_) { v.push({ osoba: o.id, co, nazev, druh, od: null, do: null, zbyva: [], proc, planovano: plan(o.id, druh), vaha: vaha + 5 }); return; }
    const zb = zbyvaRoku(od, do_, marne(o.id, druh)); v.push({ osoba: o.id, co, nazev, druh, od, do: do_, zbyva: zb, proc: zb.length ? proc : 'Celé očekávané období už jste prošli bez výsledku. Zkuste sousední farnost nebo jiný tvar příjmení.', planovano: plan(o.id, druh), vaha: vaha + (zb.length ? 0 : 4) });
  };
  for (const o of p.osoby) {
    const narozen = datum(o.nar || o.krest), [na, nb] = meze(o.nar || o.krest), [, ub] = meze(o.um || o.pohreb), deti = p.osoby.filter(x => x.otec === o.id || x.matka === o.id), detiRoky = deti.map(x => meze(x.nar || x.krest)).filter(x => x[0]).map(x => x[0]);
    const sn = p.snatky.filter(s => s.a === o.id || s.b === o.id), snRoky = sn.map(s => meze(s.datum)).filter(x => x[1]).map(x => x[1]);
    const presne = narozen && narozen.typ === '=' && narozen.d;
    if (!presne) {
      const opora = [...snRoky.map(r => r - 18), ...detiRoky.map(r => r - 16), ub].filter(x => x !== null && x !== undefined);
      if (na || nb) dej(o, 'nar', 'zápis o narození', 'N', (na || nb - 25), (nb || na + 25), narozen && narozen.typ === 'asi' ? 'Rok známe jen odhadem, hledejte i o pár let vedle.' : 'Přesný den narození zatím chybí.', 1);
      else if (opora.length) { const h = Math.min(...opora); dej(o, 'nar', 'zápis o narození', 'N', h - (snRoky.length || detiRoky.length ? 27 : 80), h, snRoky.length ? 'Odhad podle roku sňatku; věk ženicha a nevěsty bývá v zápisu o sňatku.' : detiRoky.length ? 'Odhad podle narození dítěte.' : 'Odhad podle úmrtí.', 2); }
      else dej(o, 'nar', 'zápis o narození', 'N', 1, 0, 'O osobě není známý žádný rok. Doplňte aspoň přibližný.', 3);
    }
    if (!o.otec || !o.matka) dej(o, 'rodice', !o.otec && !o.matka ? 'rodiče' : o.otec ? 'matka' : 'otec', 'N', na || nb || 1, na ? nb || na : 0, presne ? 'Rodiče uvádí zápis o narození, případně i zápis o sňatku.' : 'Nejdřív najděte zápis o narození.', presne ? 0 : 3);
    if (o.otec && o.matka && os.get(o.otec) && os.get(o.matka)) {
      const s = p.snatky.find(x => [x.a, x.b].includes(o.otec) && [x.a, x.b].includes(o.matka)), sd = s && datum(s.datum), sour = p.osoby.filter(x => x.otec === o.otec && x.matka === o.matka).map(x => meze(x.nar || x.krest)[0]).filter(Boolean);
      if ((!sd || sd.typ !== '=' || !sd.d) && sour.length && o === p.osoby.filter(x => x.otec === o.otec && x.matka === o.matka).sort((a, b) => (meze(a.nar || a.krest)[0] || 9999) - (meze(b.nar || b.krest)[0] || 9999))[0]) { const n = Math.min(...sour); dej(os.get(o.otec), 'snatek', `sňatek s: ${jmeno(os.get(o.matka))}`, 'O', n - 15, n, 'Hledejte zpětně od narození nejstaršího známého dítěte, nejdřív ve farnosti nevěsty.', 1); }
    }
    const umr = datum(o.um || o.pohreb), opory = [na || nb, ...detiRoky.map(r => (o.pohlavi === 'z' ? r : r - 1)), ...sn.map(s => meze(s.datum)[0])].filter(Boolean);
    if (!(umr && umr.typ === '=' && umr.d) && opory.length && (!dnesRok || Math.min(...opory) < dnesRok - 100)) {
      const spodni = Math.max(...opory), [ua, uc] = meze(o.um || o.pohreb);
      dej(o, 'um', 'zápis o úmrtí', 'Z', ua || spodni, uc || (nb || na ? (nb || na) + 95 : Math.min(...opory) + 75), umr ? 'Přesný den úmrtí zatím chybí.' : 'Žádný zápis o úmrtí. Pomůže zápis o sňatku dětí: je-li rodič zesnulý, bývá to u něj napsané.', 2);
    }
  }
  return v.sort((a, b) => a.vaha - b.vaha || jmeno(os.get(a.osoba)).localeCompare(jmeno(os.get(b.osoba)), 'cs'));
}
/* věcné kontroly deníku → [{osoba, text}] */
function kontroly(p) {
  const os = podleId(p), v = [], rok = t => { const d = datum(t); return d && d.typ === '=' ? d.r : null; };
  // je a jistě dřív než b? porovná jen to, co je u obou zapsané (rok, měsíc, den)
  const driv = (ta, tb) => { const a = datum(ta), b = datum(tb); if (!a || !b || a.typ !== '=' || b.typ !== '=') return false; return a.r !== b.r ? a.r < b.r : !a.m || !b.m ? false : a.m !== b.m ? a.m < b.m : !!a.d && !!b.d && a.d < b.d; };
  for (const o of p.osoby) {
    const n = rok(o.nar || o.krest), u = rok(o.um || o.pohreb);
    if (driv(o.um || o.pohreb, o.nar || o.krest)) v.push({ osoba: o.id, text: 'úmrtí je před narozením' });
    if (driv(o.krest, o.nar)) v.push({ osoba: o.id, text: 'křest je před narozením' }); if (driv(o.pohreb, o.um)) v.push({ osoba: o.id, text: 'pohřeb je před úmrtím' });
    if (n && u && u - n > 105) v.push({ osoba: o.id, text: `věk ${u - n} let je nepravděpodobný` });
    for (const [r, co, min, max] of [['otec', 'otci', 14, 75], ['matka', 'matce', 14, 52]]) { const x = os.get(o[r]), rn = x && rok(x.nar || x.krest); if (rn && n && (n - rn < min || n - rn > max)) v.push({ osoba: o.id, text: `${co} by při narození bylo ${n - rn} let` }); const ru = x && rok(x.um || x.pohreb); if (ru && n && n > ru + (r === 'otec' ? 1 : 0)) v.push({ osoba: o.id, text: `narození až po smrti ${r === 'otec' ? 'otce' : 'matky'}` }); }
    for (const k of ['nar', 'krest', 'um', 'pohreb']) if (o[k] && !datum(o[k])) v.push({ osoba: o.id, text: `datu „${o[k]}“ nerozumím` });
  }
  for (const o of p.osoby) { const videno = new Set(), fronta = [o.otec, o.matka]; while (fronta.length) { const x = os.get(fronta.pop()); if (!x || videno.has(x.id)) continue; videno.add(x.id); fronta.push(x.otec, x.matka); } if (videno.has(o.id)) v.push({ osoba: o.id, text: 'je zapsaný jako svůj vlastní předek' }); }
  for (const s of p.snatky) { const r = rok(s.datum); if (s.datum && !datum(s.datum)) v.push({ osoba: s.a, text: `datu sňatku „${s.datum}“ nerozumím` }); for (const x of [s.a, s.b]) { const n = rok((os.get(x) || {}).nar || (os.get(x) || {}).krest); if (r && n && r - n < 14) v.push({ osoba: x, text: `při sňatku by bylo osobě ${r - n} let` }); } }
  return v;
}

/* ---------- výstupy ---------- */
const radek = s => String(s).replace(/@/g, '@@');
/* GEDCOM 5.5.1; dlouhé a víceřádkové texty dělí CONC/CONT, hledání se stanou poznámkami a citacemi pramenů */
function gedcom(p, dnes) {
  const L = [], os = podleId(p), cis = new Map(p.osoby.map((o, i) => [o.id, `@I${i + 1}@`]));
  const pis = (u, tag, text) => {
    const casti = String(text ?? '').split('\n');
    casti.forEach((c, i) => { let z = tag === 'DATE' ? c : radek(c), prvni = true; do { let k = 200; if (z.length > k) while (k > 150 && (/[@\s]/.test(z[k - 1]) || /[@\s]/.test(z[k]) || /[\ud800-\udbff]/.test(z[k - 1]))) k--; const kus = z.slice(0, k); z = z.slice(k); L.push(prvni ? (i ? `${u + 1} CONT ${kus}` : `${u} ${tag}${kus ? ' ' + kus : ''}`) : `${u + 1} CONC ${kus}`); prvni = false; } while (z); });
  };
  const udalost = (tag, dat, misto) => { if (!dat && !misto) return; L.push(`1 ${tag}`); if (dat) pis(2, 'DATE', gedDatum(dat)); if (misto) pis(2, 'PLAC', misto); };
  L.push('0 HEAD', '1 SOUR MATRIKY', '2 NAME Průvodce matrikami', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8');
  const d = dnes && M.naDen(dnes); if (d) L.push(`1 DATE ${d.d} ${GM[d.m - 1]} ${d.r}`);
  L.push('1 SUBM @U1@', '0 @U1@ SUBM', '1 NAME Deník pátrání');
  // rodiny: dvojice rodičů a sňatky
  const rodiny = new Map(), rodina = (a, b) => { const k = [a, b].sort().join('|'); if (!rodiny.has(k)) { const oa = os.get(a), ob = os.get(b); let m = a, z = b; if (oa && ob ? oa.pohlavi === 'z' && ob.pohlavi !== 'z' || ob.pohlavi === 'm' && oa.pohlavi !== 'm' : false) [m, z] = [b, a]; rodiny.set(k, { m, z, deti: [], snatek: null }); } return rodiny.get(k); };
  for (const o of p.osoby) if (o.otec || o.matka) { const k = [o.otec, o.matka].sort().join('|'); if (!rodiny.has(k)) rodiny.set(k, { m: o.otec, z: o.matka, deti: [], snatek: null }); rodiny.get(k).deti.push(o.id); }
  for (const s of p.snatky) { const r = rodina(s.a, s.b); if (!r.snatek) r.snatek = s; }
  const rod = [...rodiny.values()], cr = new Map(rod.map((r, i) => [r, `@F${i + 1}@`]));
  for (const o of p.osoby) {
    L.push(`0 ${cis.get(o.id)} INDI`);
    const rodne = o.rodne && o.rodne !== o.prijmeni ? o.rodne : '', bezLom = s => s.replace(/[/\s]+/g, ' ').trim();
    pis(1, 'NAME', `${bezLom(o.jmeno)} /${bezLom(rodne || o.prijmeni)}/`.trim()); if (o.jmeno) pis(2, 'GIVN', o.jmeno); if (rodne || o.prijmeni) pis(2, 'SURN', rodne || o.prijmeni); if (rodne && o.prijmeni) pis(2, '_MARNM', o.prijmeni);
    L.push('1 SEX ' + ({ m: 'M', z: 'F' }[o.pohlavi] || 'U'));
    udalost('BIRT', o.nar, o.narMisto); if (o.krest) udalost('CHR', o.krest, o.nar ? '' : o.narMisto);
    udalost('DEAT', o.um, o.umMisto); if (o.pohreb) udalost('BURI', o.pohreb, '');
    if (o.povolani) pis(1, 'OCCU', o.povolani); if (o.bydliste) { L.push('1 RESI'); pis(2, 'PLAC', o.bydliste); }
    if (o.pozn) pis(1, 'NOTE', o.pozn);
    if (o.krest && o.nar) pis(1, 'NOTE', 'Křest: ' + datumText(o.krest)); if (o.pohreb && o.um) pis(1, 'NOTE', 'Pohřeb: ' + datumText(o.pohreb));
    for (const h of p.hledani) if (h.osoba === o.id) {
      if (h.vysledek === 'nalezeno' || h.vysledek === 'castecne') { const c = citace(h); if (c) pis(1, 'SOUR', c + (h.vysledek === 'castecne' ? ' (možná shoda)' : '')); if (h.prepis) pis(1, 'NOTE', `Přepis (${DRUHY[h.druh]}): ${h.prepis}`); }
      else if (h.vysledek === 'nenalezeno') pis(1, 'NOTE', `Nenalezeno: ${DRUHY[h.druh]}${h.farnost ? ', ' + h.farnost : ''}${h.od ? ', ' + rozsahy([[h.od, h.do || h.od]]) : ''}`);
    }
    for (const r of rod) { if (r.m === o.id || r.z === o.id) L.push(`1 FAMS ${cr.get(r)}`); if (r.deti.includes(o.id)) L.push(`1 FAMC ${cr.get(r)}`); }
  }
  for (const r of rod) {
    L.push(`0 ${cr.get(r)} FAM`); if (r.m) L.push('1 HUSB ' + cis.get(r.m)); if (r.z) L.push('1 WIFE ' + cis.get(r.z)); for (const c of r.deti) L.push('1 CHIL ' + cis.get(c));
    if (r.snatek) { udalost('MARR', r.snatek.datum, r.snatek.misto); if (!r.snatek.datum && !r.snatek.misto) L.push('1 MARR Y'); if (r.snatek.pozn) pis(1, 'NOTE', r.snatek.pozn); }
  }
  L.push('0 TRLR');
  return '\ufeff' + L.join('\r\n') + '\r\n';
}
const bunka = s => { s = String(s ?? ''); if (/^\s*[=+\-@＝＋－＠]|^[\t\r]/.test(s)) s = "'" + s; return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const doCsv = r => '\ufeff' + r.map(x => x.map(bunka).join(';')).join('\r\n') + '\r\n';
function csvHledani(p) {
  const os = podleId(p);
  return doCsv([['Datum pátrání', 'Osoba', 'Druh', 'Archiv', 'Farnost', 'Kniha', 'Od', 'Do', 'Strana', 'Snímek', 'Výsledek', 'Přepis', 'Poznámka', 'Odkaz', 'Citace'], ...p.hledani.map(h => [citaceDne(h.kdy) || h.kdy, jmeno(os.get(h.osoba)), DRUHY[h.druh], (D.ARCHIVY[h.archiv] || { nazev: h.archiv }).nazev, h.farnost, h.kniha, h.od, h.do, h.strana, h.snimek, VYSLEDKY[h.vysledek], h.prepis, h.pozn, h.url, citace(h)])]);
}
function csvOsoby(p) {
  const os = podleId(p);
  return doCsv([['Příjmení', 'Jméno', 'Rodné příjmení', 'Pohlaví', 'Narození', 'Místo narození', 'Křest', 'Úmrtí', 'Místo úmrtí', 'Pohřeb', 'Povolání', 'Bydliště', 'Otec', 'Matka', 'Poznámka'], ...p.osoby.map(o => [o.prijmeni, o.jmeno, o.rodne, { m: 'muž', z: 'žena' }[o.pohlavi] || '', datumText(o.nar), o.narMisto, datumText(o.krest), datumText(o.um), o.umMisto, datumText(o.pohreb), o.povolani, o.bydliste, jmeno(os.get(o.otec)), jmeno(os.get(o.matka)), o.pozn])]);
}

/* ---------- převzetí z Heritage (localStorage heritage_people_data, jen čtení) ---------- */
function zHeritage(lide) {
  const p = novyProjekt('Rodokmen z Heritage'), pl = { male: 'm', female: 'z' }, zdroj = obj => (Array.isArray(obj) ? obj : []).filter(x => x && typeof x === 'object' && x.id), v = zdroj(lide), m = new Map(v.map(x => [String(x.id), x]));
  for (const x of v) {
    const rod = (Array.isArray(x.parents) ? x.parents : []).map(String).filter(r => m.has(r)); let otec = rod.find(r => m.get(r).gender === 'male') || '', matka = rod.find(r => m.get(r).gender === 'female') || '';
    for (const r of rod) if (r !== otec && r !== matka) { if (!otec) otec = r; else if (!matka) matka = r; }
    p.osoby.push(novaOsoba({ id: String(x.id), jmeno: st(x.firstName), prijmeni: st(x.lastName), rodne: st(x.birthSurname), pohlavi: pl[x.gender] || '', nar: datumText(st(x.birthDate)), narMisto: st(x.birthPlace), um: datumText(st(x.deathDate)), umMisto: st(x.deathPlace), povolani: st(x.occupation), bydliste: st(x.address), otec, matka, pozn: [st(x.notes, 20000), st(x.sources, 20000) && 'Zdroje: ' + st(x.sources, 20000)].filter(Boolean).join('\n') }));
  }
  const ma = new Set();
  for (const x of v) for (const r of Array.isArray(x.partners) ? x.partners : []) { const k = [String(x.id), String(r)].sort().join('|'); if (!m.has(String(r)) || ma.has(k)) continue; ma.add(k); const s = ((x.marriages || {})[r]) || {}; p.snatky.push(novySnatek({ a: String(x.id), b: String(r), datum: datumText(st(s.date)), misto: st(s.place) })); }
  return normalizuj(p);
}
/* spojí deník ze souboru s otevřeným: nové věci přidá, shodné id nechá být */
function pridejDo(cil, novy) {
  const c = normalizuj(JSON.parse(JSON.stringify(cil))), n = normalizuj(novy); let pocet = 0;
  for (const k of ['osoby', 'snatky', 'hledani']) { const ma = new Set(c[k].map(x => x.id)); for (const x of n[k]) if (!ma.has(x.id)) { c[k].push(x); pocet++; } }
  return { projekt: normalizuj(c), pocet };
}

/* ukázka: smyšlená rodina ze vzorových zápisů */
function ukazka() {
  const p = { ...novyProjekt('Ukázka: Kalinovi (smyšlení)'), id: 'ukazka' }, L = 'Lipová Lhotka', P = 'Olšové Podhájí', o = (i, x) => p.osoby.push(novaOsoba({ id: 'u' + i, ...x }));
  o(1, { jmeno: 'Václav', prijmeni: 'Kalina', pohlavi: 'm', nar: '19. 9. 1868', krest: '20. 9. 1868', narMisto: L + ' 12', povolani: 'chalupník', otec: 'u3', matka: 'u4' });
  o(2, { jmeno: 'Marie', prijmeni: 'Kalinová', rodne: 'Šípková', pohlavi: 'z', nar: '1871–1872', narMisto: P + ' 5' });
  o(3, { jmeno: 'František', prijmeni: 'Kalina', pohlavi: 'm', nar: 'asi 1840', narMisto: L + ' 12', povolani: 'chalupník', otec: 'u5', matka: 'u6' });
  o(4, { jmeno: 'Kateřina', prijmeni: 'Kalinová', rodne: 'Mrázková', pohlavi: 'z', narMisto: P + ' 7' });
  o(5, { jmeno: 'Josef', prijmeni: 'Kalina', pohlavi: 'm', nar: '1811', um: '8. 3. 1897', umMisto: L + ' 12', pohreb: '10. 3. 1897', povolani: 'chalupník, později výměnkář', otec: 'u7', matka: 'u8' });
  o(6, { jmeno: 'Terezie', prijmeni: 'Kalinová', rodne: 'Hrušková', pohlavi: 'z', nar: '1816–1817', narMisto: P + ' 21', um: 'před 1897' });
  o(7, { jmeno: 'Jan', prijmeni: 'Kalina', pohlavi: 'm', um: 'před 1838', povolani: 'sedlák', bydliste: L + ' 3' });
  o(8, { jmeno: 'Barbora', prijmeni: 'Kalinová', rodne: 'Vrbová', pohlavi: 'z', nar: '1780–1781', um: '2. 12. 1855', umMisto: L + ' 3', pohreb: '4. 12. 1855', povolani: 'výměnkářka' });
  o(9, { jmeno: 'Anna', prijmeni: 'Kalinová', pohlavi: 'z', nar: '14. 2. 1843', krest: '15. 2. 1843', narMisto: L + ' 12', otec: 'u5', matka: 'u6' });
  const s = (i, a, b, datum_, misto) => p.snatky.push(novySnatek({ id: 'us' + i, a, b, datum: datum_, misto }));
  s(1, 'u1', 'u2', '30. 1. 1894', P); s(2, 'u5', 'u6', '13. 2. 1838', P);
  const h = (i, x) => p.hledani.push(noveHledani({ id: 'uh' + i, archiv: '', farnost: 'farnost ' + P + ' (smyšlená)', ...x }));
  h(1, { osoba: 'u1', druh: 'N', kniha: 'N 7', od: '1860', do: '1875', strana: '112', snimek: '58', kdy: '2026-11-02', vysledek: 'nalezeno', prepis: 'Václav, syn Františka Kaliny, chalupníka v Lipové Lhotce č. 12, a Kateřiny roz. Mrázkové' });
  h(2, { osoba: 'u5', druh: 'O', kniha: 'O 4', od: '1830', do: '1850', strana: '41', snimek: '43', kdy: '2026-11-05', vysledek: 'nalezeno', prepis: 'Joseph Kalina, Chaluppner in Lipova Lhotka Nr. 12' });
  h(3, { osoba: 'u5', druh: 'N', kniha: 'N 3', od: '1811', do: '1811', kdy: '2026-11-09', vysledek: 'necitelne', pozn: 'Dva listy z března 1811 mají rozpitý inkoust. Zkusit druhopis.' });
  h(4, { osoba: 'u7', druh: 'Z', kniha: 'Z 2', od: '1830', do: '1838', kdy: '2026-11-12', vysledek: 'nenalezeno' });
  h(5, { osoba: 'u3', druh: 'N', kniha: 'N 4', od: '1838', do: '1845', vysledek: 'planovano', pozn: 'Číslo domu 12.' });
  return normalizuj(p);
}

const api = { VERZE, VYSLEDKY, DRUHY, novaOsoba, novySnatek, noveHledani, novyProjekt, normalizuj, datum, datumText, meze, gedDatum, jmeno, leta, podleId, citace, zbyvaRoku, rozsahy, chybi, kontroly, gedcom, csvHledani, csvOsoby, zHeritage, pridejDo, ukazka, id };
if (uzel) module.exports = api; else koren.MATRIKY_DENIK = api;
})(typeof window !== 'undefined' ? window : globalThis);
