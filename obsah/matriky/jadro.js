/* Průvodce matrikami – výpočty bez DOM (prohlížeč: window.MATRIKY, node: require).
   Kalendář, Velikonoce, svátky a latinské pády půjčuje kurent/jadro.js, slovníky kurent/slovniky.js a kurent/data.js. */
(function (koren) {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports;
const K = uzel ? require('../kurent/jadro.js') : koren.KurentJadro;
const KS = uzel ? require('../kurent/slovniky.js') : koren.KurentSlovniky;
const KD = uzel ? require('../kurent/data.js') : koren.KurentData;
const D = uzel ? require('./data.js') : koren.MATRIKY_DATA;
const S = uzel ? require('./slovnik.js') : koren.MATRIKY_SLOVNIK;
const PEVNE = K.pevneSvatky(KS.SVATKY);

/* ---------- místa ---------- */
const bezDia = s => String(s || '').replace(/ß|ẞ/g, 'ss').replace(/ſ/g, 's').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/* mista.json → seznam {nazev, obec, cast, okres, archiv, puvodni, hranice, lat, lon} */
function rozbalMista(j) {
  const vysl = [];
  for (const z of j.obce) {
    const [nazev, oi, lat, lon, puv, hr, casti] = z.split('|');
    const okres = j.okresy[+oi], puvodni = puv ? j.okresy[+puv] : null, [ha, hk] = (hr || '').split(':');
    const zaklad = { obec: nazev, okres: okres[0], okresIdx: +oi, archiv: (puvodni || okres)[1], puvodni: puvodni ? puvodni[0] : '', zmena: !!puvodni && puvodni[1] !== okres[1], hranice: ha ? { archiv: ha, km: +hk } : null, lat: +lat, lon: +lon };
    vysl.push({ ...zaklad, nazev, cast: false, klic: bezDia(nazev) });
    for (const c of (casti || '').split(';')) if (c && c !== nazev) vysl.push({ ...zaklad, nazev: c, cast: true, klic: bezDia(c) });
  }
  return vysl;
}
/* hledání: shoda celého názvu, pak začátek, pak začátek slova; obce před částmi; „lhota tábor“ zúží na okres nebo obec */
function najdiMisto(mista, dotaz, max) {
  const q = bezDia(dotaz); if (!q) return [];
  const slova = q.split(' '), vysl = [];
  for (const m of mista) {
    let b = 0;
    if (m.klic === q) b = 100; else if (m.klic.startsWith(q)) b = 70; else if ((' ' + m.klic).includes(' ' + q)) b = 45;
    else if (slova.length > 1) { const okoli = m.klic + ' ' + bezDia(m.okres) + ' ' + bezDia(m.obec); if (m.klic.startsWith(slova[0]) && slova.every(s => (' ' + okoli).includes(' ' + s))) b = 60; }
    if (b) vysl.push([b + (m.cast ? 0 : 5) - Math.min(m.klic.length, 30) / 40, m]);
  }
  return vysl.sort((a, b) => b[0] - a[0] || a[1].nazev.localeCompare(b[1].nazev, 'cs') || a[1].okres.localeCompare(b[1].okres, 'cs')).slice(0, max || 12).map(x => x[1]);
}

/* ---------- lhůty ---------- */
const naDen = iso => { const m = /^(\d{3,4})-(\d{2})-(\d{2})$/.exec(iso); return m ? { r: +m[1], m: +m[2], d: +m[3] } : null; };
const isoZ = x => `${String(x.r).padStart(4, '0')}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
/* první den po uplynutí lhůty (lhůta v letech končí dnem, který se číslem shoduje; 29. 2. → poslední den února) */
function denPoLhute(den, let_) {
  const r = den.r + let_, d = K.platneDatum(r, den.m, den.d, 'greg') ? den.d : 28;
  return K.zJdn(K.jdn(r, den.m, d, 'greg') + 1, 'greg');
}
/* typ N|O|Z, den {r,m?,d?} zápisu, dnes ISO.
   pristup: 'volny' | 'omezeny' | 'nejiste' (známe jen rok a lhůta končí letos); uschova: 'archiv' (kniha už mohla odejít) | 'urad' | 'nejiste' */
function lhuta(typ, den, dnes) {
  const L = D.LHUTY[typ], n = naDen(dnes), dn = K.jdn(n.r, n.m, n.d, 'greg');
  const od = l => (den.m ? { prvni: denPoLhute(den, l), posledni: denPoLhute(den, l) } : { prvni: denPoLhute({ r: den.r, m: 1, d: 1 }, l), posledni: denPoLhute({ r: den.r, m: 12, d: 31 }, l) });
  const posud = o => { const a = K.jdn(o.prvni.r, o.prvni.m, o.prvni.d, 'greg'), b = K.jdn(o.posledni.r, o.posledni.m, o.posledni.d, 'greg'); return dn >= b ? 1 : dn < a ? -1 : 0; };
  const p = od(L.pristup), u = od(L.uschova), sp = posud(p), su = posud(u);
  return { pristup: sp > 0 ? 'volny' : sp < 0 ? 'omezeny' : 'nejiste', uschova: su > 0 ? 'archiv' : su < 0 ? 'urad' : 'nejiste', volnyOd: p.posledni, archivOd: u.posledni, letPristup: L.pristup, letUschova: L.uschova };
}
/* který archiv: vojenské a židovské matriky mají vlastní; od roku 1950 jsou v civilních matrikách všichni */
function kterySbor(archiv, vyznani, rok) { return rok >= 1950 ? archiv : vyznani === 'zid' ? 'na' : vyznani === 'voj' ? 'vha' : archiv; }
const obdobiRoku = rok => D.OBDOBI.find(o => rok >= o[0] && rok <= o[1]) || null;
/* [text] co čekat v knize toho roku a vyznání */
function coCekat(rok, vyznani) {
  const v = [];
  if (rok >= 1950) { const o = obdobiRoku(rok); return o ? [o[2]] : v; }
  if (vyznani === 'zid') v.push(rok < 1784 ? 'Židovské matriky se povinně vedou až od roku 1784. Pro starší dobu zkuste soupisy židovských rodin v Národním archivu.' : rok < 1869 ? 'Židovské matriky z té doby doplňují kontrolní knihy vedené katolickými faráři – prohlédněte obojí. Od roku 1787 se psaly německy a s pevným příjmením.' : 'Židovské matriky už mají platnost úřední listiny a vedou se samostatně.');
  else if (vyznani === 'ev') v.push(rok < 1781 ? 'Před tolerančním patentem (1781) vlastní evangelické matriky zpravidla nejsou. Hledejte v katolických.' : rok < 1850 ? 'Evangelické záznamy zpočátku platily jen jako soukromé a úřední zápis vedl katolický farář. Hledejte v evangelické i katolické knize.' : 'Evangelické sbory vedou vlastní matriky s úřední platností.');
  else if (vyznani === 'civ') v.push(rok < 1868 ? 'Civilní matriky vznikly až v letech 1868 až 1870. Hledejte v církevních.' : 'Civilní matriky vedly okresní úřady, ve velkých městech magistráty. Zapisovali se do nich lidé bez vyznání.');
  else if (vyznani === 'voj') v.push('Vojenské matriky vedli polní kuráti po plucích a nemocnicích. Vojáka v poli tedy v matrice jeho rodné obce nemusíte najít vůbec.');
  const o = obdobiRoku(rok);
  if (o && (vyznani === 'kat' || rok >= 1939)) v.push(o[2]);
  return v;
}

/* ---------- kalendář ---------- */
/* který kalendář v dané zemi platil: 'jul', 'greg', nebo null pro dny vynechané při přechodu */
function kalendarPro(r, m, d, zeme) {
  const p = D.PRECHOD[zeme], c = r * 10000 + m * 100 + d, n = a => a[0] * 10000 + a[1] * 100 + a[2];
  return c <= n(p.posledniJul) ? 'jul' : c >= n(p.prvniGreg) ? 'greg' : null;
}
const hranicniJdn = zeme => K.jdn(...D.PRECHOD[zeme].prvniGreg, 'greg');
/* den → datum v kalendáři, který tehdy v zemi platil */
function datumZeme(jdn, zeme) { const kal = jdn >= hranicniJdn(zeme) ? 'greg' : 'jul'; return { ...K.zJdn(jdn, kal), kal, jdn }; }
/* svátky roku v kalendáři země (rok přechodu správně napůl) */
function svatky(rok, zeme) {
  const h = hranicniJdn(zeme), p = D.PRECHOD[zeme], rp = p.prvniGreg[0], kalCely = rok < rp ? 'jul' : rok > rp ? 'greg' : null, domaci = v => v.map(s => ({ ...s, ...datumZeme(s.jdn, zeme) })).sort((x, y) => x.jdn - y.jdn);
  if (kalCely) { const v = K.svatkyRoku(rok, kalCely, PEVNE); return domaci((p.drivVelikonoce || []).includes(rok) ? oTydenDriv(v) : v); }
  // rok přechodu: Velikonoce podle nového kalendáře, jen když do něj už spadly; advent podle nového; pevné svátky podle dne v občanském kalendáři
  const vg = K.velikonoce(rok, 'greg'), jaro = K.jdn(vg.r, vg.m, vg.d, 'greg') >= h ? 'greg' : 'jul', a = K.svatkyRoku(rok, jaro, []), g = K.svatkyRoku(rok, 'greg', []), prvniAdvent = g.find(s => s.id === 'advent1').jdn;
  const v = a.filter(s => !s.id.startsWith('advent') && s.jdn < prvniAdvent && !(jaro === 'greg' && s.id.startsWith('epif') && s.jdn < h)).concat(g.filter(s => s.id.startsWith('advent')));
  // neděle po Zjevení před přechodem na začátku roku; nejdál do Devítníku
  const devitnik = a.find(s => s.id === 'septuagesima').jdn;
  for (const s of K.svatkyRoku(rok, 'jul', [])) if (s.id.startsWith('epif') && s.jdn < h && s.jdn < devitnik && jaro === 'greg') v.push(s);
  for (const kal of ['jul', 'greg']) for (const s of K.svatkyRoku(rok, kal, PEVNE)) if (s.druh === 'pevny' && (kal === 'jul') === (s.jdn < h)) v.push(s);
  const videno = new Set();   // číslo neděle po Zjevení se může potkat z obou kalendářů
  return domaci(v).filter(s => !videno.has(s.id) && videno.add(s.id));
}
/* Velikonoce o týden dřív: posune pohyblivé svátky, ubere neděli po Zjevení a přidá neděli po Letnicích */
function oTydenDriv(v) {
  const n = v.filter(s => s.druh !== 'pohyblivy' && !s.id.startsWith('pent')).concat(v.filter(s => s.druh === 'pohyblivy').map(s => ({ ...s, jdn: s.jdn - 7 }))), dev = n.find(s => s.id === 'septuagesima').jdn, pent = v.filter(s => s.id.startsWith('pent')), pos = pent[pent.length - 1], c = pent.length + 2;
  return n.filter(s => !(s.id.startsWith('epif') && s.jdn >= dev)).concat(pent.map(s => ({ ...s, jdn: s.jdn - 7 })), [{ ...pos, id: 'pent' + c, cs: `${c}. neděle po Letnicích (${c - 1}. po Trojici)`, la: `Dominica ${K.rimske(c)} post Pentecosten / ${c - 1}. Sonntag nach Trinitatis` }]);
}
/* katolický zákaz slavných svateb podle Tridentského koncilu: od 1. neděle adventní do Zjevení Páně a od Popeleční středy do Bílé neděle včetně.
   → [{od, do}] pro daný rok (postní, adventní), nebo [] mimo dobu platnosti */
function zakazSvateb(rok, zeme) {
  if (rok < 1564 || rok > 1917) return [];
  const s = svatky(rok, zeme), n = i => s.find(x => x.id === i); return [{ od: n('popelecni'), do: n('quasimodo') }, { od: n('advent1'), do: svatky(rok + 1, zeme).find(x => x.id === 's1_6') }];
}
const KLICE = {
  s1_1: /circumcisi|obrezani|novy rok|noveho roku|novem roce|neujahr/, s1_6: /epiphani|tri kral|trech kral|trium regum|triking|drei ?konig|zjeveni pane/, s1_20: /fabian/, s1_21: /agnet|anezk|agnes/, s1_25: /conversio|obraceni sv|pauli bekehr/,
  s2_2: /purificatio|hromnic|lichtmess|ocistovani|maria\w* reinigung/, s2_3: /blasii|blazej|blasius/, s2_5: /agath|agat/, s2_24: /matthiae|matej|matthias|mathias/, s3_19: /joseph|josef/, s3_25: /annunti|zvestovani|verkundigung/,
  s4_23: /adalbert|vojtech/, s4_24: /georg|jiri/, s4_25: /marci|marek|marka|markus/, s5_1: /philipp|filip/, s5_3: /inventio|nalezeni|kreuzerfindung/, s5_4: /florian/, s5_16: /nepomu/, s6_15: /\bviti\b|\bvit(a|u)?\b|\bveit/,
  s6_24: /joan\w* bapt|jan\w* krtitel|johann\w* (des )?tauf|johanni/, s6_29: /petri|petr\w* a pav|peter und paul/, s7_2: /visitatio|navstiveni|heimsuchung/, s7_4: /procop|prokop/, s7_22: /magdalen/, s7_25: /jacobi|jakub|jakob/, s7_26: /\bannae\b|\bann(y|a)\b/,
  s8_10: /laurent|vavrin|lorenz/, s8_15: /assumptio|nanebevzeti|himmelfahrt mari|maria\w* himmelfahrt/, s8_24: /bartholom|bartolom/, s9_8: /nativ\w* (bmv|b m v|beatae|mariae)|narozeni (bl\w* |blahosl\w* )?(p |panny )?mari|maria\w* geburt/, s9_14: /exaltatio|povyseni|kreuzerhohung/,
  s9_16: /ludmil/, s9_21: /matthaei|matous|matthaus/, s9_28: /wenceslai|venceslai|vaclav|wenzel/, s9_29: /michael|michal|michaeli/, s10_16: /\bgall|havel|havl/, s10_28: /simonis|simon/, s11_1: /omnium sanct|vsech svat|vsechsvat|aller ?heilig/,
  s11_2: /defunctorum|zesnul|dusick|aller ?seel/, s11_11: /martin/, s11_19: /elisabeth|alzbet/, s11_25: /cathar|katerin|kathar|kathrein/, s11_30: /andrea|ondrej/, s12_4: /barbar|barbor/, s12_6: /nicola|mikulas|nikola/, s12_8: /concepti|poceti|empfangnis/,
  s12_13: /luciae|lucie|lucia/, s12_21: /thoma|tomas/, s12_24: /stedry|heiligabend|heiliger abend/, s12_25: /nativ\w* (dom|christi)|narozeni (pane|krist)|christi geburt|bozi hod vanoc|\bvanoc|weihnacht|christtag/, s12_26: /stephan|stepan/, s12_27: /evangelist|(joan|jan|johan)\w* ev\b/, s12_28: /innocent|mladat|unschuldig/,
  septuagesima: /septuages|devitnik/, sexagesima: /sexages/, estomihi: /quinquages|esto ?mihi/, popelecni: /ciner|popelec|aschermitt/, invocavit: /invocavit|1 nedele postni/, reminiscere: /reminisc|2 nedele postni/, oculi: /oculi|3 nedele postni/, laetare: /laetare|letare|mitfasten|druzebn|4 nedele postni/,
  judica: /judica|passionis|smrtn|5 nedele postni/, palmarum: /palm|kvetn/, zeleny: /coena|zelen|grundonner/, velky_patek: /parasceve|velk\w* pat(ek|k)|karfreitag/, pondeli: /ostermontag|velikonocni pondel|pondel\w* velikonocni|feria (ii|2|secunda) pasch/, exaudi: /exaudi/, velikonoce: /resurrection|pasch|velikono|oster/, quasimodo: /quasimodo|in albis|bila nedele|bile nedel/,
  misericordia: /misericord/, jubilate: /jubilate/, cantate: /cantate/, rogate: /rogate|vocem jucun/, nanebevstoupeni: /ascensi|nanebevstoup|christi himmelfahrt/, svatodusni_pondeli: /svatodusni pondel|pondel\w* svatodusni|pfingstmontag|feria (ii|2|secunda) pentec/, letnice: /pentecost|letnic|svatodus|pfingst/, trojice: /trinitat|trojic|dreifaltig/, bozi_telo: /corpor|boz\w* tel|fronleichnam/,
  advent1: /advent/,
};
/* další dny svatých a výročí, která by se jinak spletla s hlavním svátkem téhož světce: [vzor, měsíc, den, česky, latinsky]; mají přednost před KLICE */
const DALSI_SVATKY = [
  [/decollat|stet\w* (sv\w* )?jan|enthauptung/, 8, 29, 'Stětí sv. Jana Křtitele', 'Decollatio S. Joannis Baptistae'], [/vincul|kettenfeier|petr\w* v okov/, 8, 1, 'sv. Petr v okovech', 'S. Petri ad vincula'],
  [/cathedr\w* (s\w* )?petr|petr\w* cathedr|stuhlfeier|stolec\w* (sv\w* )?petr|nastoleni (sv\w* )?petr/, 2, 22, 'Nastolení sv. Petra', 'Cathedra S. Petri'], [/translat\w* .*[wv]ences|preneseni .*vaclav/, 3, 4, 'Přenesení sv. Václava', 'Translatio S. Wenceslai'],
  [/invent\w* .*steph|nalezeni .*stepan/, 8, 3, 'Nalezení ostatků sv. Štěpána', 'Inventio S. Stephani'], [/apparit\w* .*micha|zjeveni .*micha/, 5, 8, 'Zjevení sv. Michaela', 'Apparitio S. Michaelis'],
  [/pr(ae|e)sentat\w* (bmv|b |beat|s\w* mar|mar)|obetovani (p |panny )?mari|maria\w* opferung/, 11, 21, 'Obětování P. Marie', 'Praesentatio BMV'], [/divisi\w* .*apost|rozeslani .*apost|rozchod .*apost|apostel ?teilung/, 7, 15, 'Rozeslání apoštolů', 'Divisio Apostolorum'],
  [/anton\w* (de |z |von )?pad/, 6, 13, 'sv. Antonín Paduánský', 'S. Antonii de Padua'], [/s[iy]lvest/, 12, 31, 'sv. Silvestr', 'S. Silvestri'],
];
/* přívlastky jmenovců, jejichž den neznáme – raději nic než den jiného světce */
const JINY_SVATEC = /\b(translat|preneseni|aquin|akvin|sen(en|sk)|sien|neri|pazz|tolet|tolent|regis\b|kral[ei]\b|konigs?\b|calasan|kalasan|de paula|xaver|cantuar|capistr|gonzag|de valois|hungar|uhersk)/;
/* číslovky řadové u nedělí: „Dominica quarta“, „druhá neděle“, „zweiter Sonntag“ */
const RADOVE = { prim: 1, secund: 2, terti: 3, quart: 4, quint: 5, sext: 6, septim: 7, octav: 8, non: 9, decim: 10, undecim: 11, duodecim: 12, vigesim: 20, vicesim: 20, prvni: 1, druh: 2, tret: 3, ctvrt: 4, pat: 5, sest: 6, sedm: 7, osm: 8, devat: 9, desat: 10, jedenact: 11, dvanact: 12, trinact: 13, ctrnact: 14, patnact: 15, sestnact: 16, sedmnact: 17, osmnact: 18, devatenact: 19, dvacat: 20,
  erst: 1, zweit: 2, dritt: 3, viert: 4, funft: 5, sechst: 6, siebent: 7, siebt: 7, acht: 8, neunt: 9, zehnt: 10, elft: 11, zwolft: 12, dreizehnt: 13, vierzehnt: 14, funfzehnt: 15, sechzehnt: 16, siebzehnt: 17, achtzehnt: 18, neunzehnt: 19, zwanzigst: 20 };
const radova = w => { const x = /^\d+$|^[ivx]+$/.test(w) ? w : w.replace(/(ni|iho|eho|emu|ou|ym|am|ae|as|en|er|es|em|a|e|y|i|o)$/, ''); return /^\d+$/.test(x) ? +x : /^[ivx]+$/.test(x) ? (K.zRimskeho(x.toUpperCase()) || { hodnota: 0 }).hodnota : Object.hasOwn(RADOVE, w) ? RADOVE[w] : Object.hasOwn(RADOVE, x) ? RADOVE[x] : 0; };
const NEDELE = '(?:dominic\\w*|domin|dom|nedel\\w*|sonnt?ag\\w*)', RADA = '(?:\\d+|[ivx]+|[a-z]{3,})';
/* najde „neděli s pořadovým číslem“ → { cis, od } (od = kde v textu začíná), nebo null */
function cislovanaNedele(t) {
  const m = new RegExp(`\\b${NEDELE} (${RADA})\\b(?: (${RADA})\\b)?`).exec(t);
  if (m) { const a = radova(m[1]), b = a >= 10 && m[2] ? radova(m[2]) : 0; if (a) return { cis: a + (b < 10 ? b : 0), od: m.index }; }
  const n = new RegExp(`(?:\\b(${RADA}) )?\\b(${RADA}) (?:ten |te |ter )?(?:(?:postni|adventni|velikonocni) )?(?:nedel\\w*|sonntag\\w*|(?:advent|fasten)s?sonntag\\w*)`).exec(t);
  if (n) { const a = radova(n[2]), b = n[1] ? radova(n[1]) : 0; if (a) return { cis: a + (b === 20 && a < 10 ? 20 : 0), od: n.index }; }
  return null;
}
const DNY = [/dominic|nedel|sonntag/, /feri\w* (2|ii|secunda)\b|pondel|montag/, /feri\w* (3|iii|tertia)\b|uter|dienstag/, /feri\w* (4|iv|quarta)\b|stred|mittwoch/, /feri\w* (5|v|quinta)\b|ctvrt|donnerstag/, /feri\w* (6|vi|sexta)\b|patek|patk|freitag/, /sabbat|sobot|samstag|sonnabend/];
/* „feria 3 post Dominicam Laetare“, „ve středu po sv. Martině“, „pridie S. Wenceslai“ + rok → den */
function rozeberSvatek(text, rok, zeme) {
  let t = bezDia(String(text || '').replace(/ß/g, 'ss')); if (!t) return null;
  const seznam = svatky(rok, zeme), nd = cislovanaNedele(t), cis = nd ? nd.cis : 0, na = id => seznam.find(s => s.id === id) || null;
  let cil = null, ciselna = false;
  if (cis) {
    const id = /advent/.test(t) ? 'advent' + cis : /epiphan|zjeven|tri kral|trech kral|drei ?konig|trium reg/.test(t) ? 'epif' + cis : /pentecost|letnic|svat\w* duch|pfingst/.test(t) ? (cis === 1 ? 'trojice' : 'pent' + cis) : /trinit|trojic/.test(t) ? 'pent' + (cis + 1)
      : /quadrag|postni|fasten/.test(t) ? ['', 'invocavit', 'reminiscere', 'oculi', 'laetare', 'judica'][cis] : /pasch|velikon|ostern/.test(t) ? ['', 'quasimodo', 'misericordia', 'jubilate', 'cantate', 'rogate', 'exaudi'][cis] : '';
    cil = na(id); if (!cil && id) return null; ciselna = !!cil;   // neděle s tímhle číslem v roce není
  }
  if (!cil) { const x = DALSI_SVATKY.find(s => s[0].test(t)), kal = x && kalendarPro(rok, x[1], x[2], zeme); if (x) { if (!kal) return null; cil = { id: 'd' + x[1] + '_' + x[2], cs: x[3], la: x[4], druh: 'pevny', jdn: K.jdn(rok, x[1], x[2], kal) }; } }
  if (!cil && JINY_SVATEC.test(t.replace(/tri kral\w*|trech kral\w*|trium regum|drei ?konig\w*/g, ''))) return null;
  let j0 = null;
  if (!cil) {
    if (/karsamstag|sabb\w* sanct|bil\w* sobot|ostersamstag|ostersonnabend|osterabend/.test(t)) { cil = { ...na('velikonoce'), id: 'bila_sobota', cs: 'Bílá sobota', la: 'Sabbatum sanctum / Karsamstag' }; cil.jdn--; }
    else if (/masopustni uter|uter\w* masopustni|fastnachts? ?dienstag|faschings? ?dienstag/.test(t)) { cil = { ...na('popelecni'), id: 'masopust', cs: 'masopustní úterý', la: 'Fastnachtsdienstag' }; cil.jdn--; }
    if (cil) j0 = cil.jdn;
  }
  if (!cil) for (const id of Object.keys(KLICE)) if (KLICE[id].test(t)) {
    if (id === 's12_27' && !/joan|jan|johan/.test(t)) continue;
    cil = na(id); if (cil) break;
  }
  if (!cil) return null;
  let j = cil.jdn, jak = 'v den svátku';
  // u číslované neděle rozhoduje jen to, co je před ní („feria 3 post Dominicam 5 post Pentecosten“)
  const zbytek = ciselna ? t.slice(0, nd.od) : t, w = [1, 2, 3, 4, 5, 6, 0].find(i => DNY[i].test(zbytek)) ?? -1, po = /\b(post|po|nach|proxima post)\b/.test(zbytek), pred = /\b(ante|pred|vor)\b/.test(zbytek), wj = K.denTydne(cil.jdn);
  const celaNedele = cil.id in { invocavit: 1, reminiscere: 1, oculi: 1, laetare: 1, judica: 1, quasimodo: 1, misericordia: 1, jubilate: 1, cantate: 1, rogate: 1, exaudi: 1, septuagesima: 1, sexagesima: 1, estomihi: 1, palmarum: 1 };
  if (j0 !== null) jak = 'v ten den';
  else if (/\b(pridie|vigili\w*|predvecer|vorabend|den pred|tag vor)\b/.test(zbytek)) { if (cil.id !== 's12_24') j--; jak = 'den před svátkem'; }
  else if (/\b(postridie|crastin\w*|den po|tag nach)\b/.test(zbytek)) { j++; jak = 'den po svátku'; }
  else if (/\b(infra|intra|v|innerhalb der|in der) o[ck]ta\w*/.test(zbytek) && w >= 0) { j = K.denOd(j, w, 1); jak = `${K.DNY_CS[w]} v oktávu svátku`; }
  else if (/\b(octava|octave|oktav\w*)\b/.test(zbytek)) { j += 7; jak = 'oktáv, osmý den včetně svátku'; }
  else if (w >= 0 && !(w === 0 && celaNedele && !/dominic\w* (proxima )?(post|ante)|nedel\w* (po|pred)\b|sonntag (nach|vor)/.test(zbytek)) && (po || pred)) { j = K.denOd(j, w, pred ? -1 : 1); jak = `${K.DNY_CS[w]} ${pred ? 'před svátkem' : 'po svátku'}`; }
  // „feria 3 Paschatis“, „úterý svatodušní“, „středa Laetare“ = den v týdnu, který tou nedělí začíná
  else if (w > 0 && wj === 0 && cil.druh !== 'pevny') { j += w; jak = `${K.DNY_CS[w]} po neděli`; }
  else if (w >= 0 && w !== wj) jak = `v den svátku; zapsaný den (${K.DNY_CS[w]}) ale nesouhlasí, ověřte rok a svátek`;
  return { svatek: cil, jak, ...datumZeme(j, zeme), den: K.DNY_CS[K.denTydne(j)] };
}
/* datum z textu zápisu; pracuje i s „téhož“ a bez roku (rok pak dodá volající) */
function datumZapisu(text, rokVychozi) {
  const t = String(text || '').trim(); if (!t) return null;
  let d = K.rozeberDatum(t) || (rokVychozi ? K.rozeberDatum(t + ' ' + rokVychozi) : null);
  if (!d) { const m = /\b([IVXLCDM]{1,6})\.?\s+([\p{L}\d]+)\.?\s*(\d{3,4})?/u.exec(t), n = m && (K.zRimskeho(m[1]) || {}).hodnota, me = m && K.mesicZTextu(m[2]), r = m && +(m[3] || rokVychozi || 0); if (n && n <= 31 && me && r) d = { d: n, m: me, r }; }
  return d && d.m >= 1 && d.m <= 12 && d.d >= 1 && d.d <= 31 ? d : null;
}

/* ---------- věk ---------- */
const SLOVNI = { unus: 1, unius: 1, duo: 2, duorum: 2, duarum: 2, tres: 3, trium: 3, quattuor: 4, quatuor: 4, quinque: 5, sex: 6, septem: 7, octo: 8, novem: 9, decem: 10, undecim: 11, duodecim: 12, ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, jeden: 1, jedna: 1, jeden: 1, dva: 2, dve: 2, tri: 3, ctyri: 4, pet: 5, sest: 6, sedm: 7, osm: 8, devet: 9, deset: 10 };
Object.setPrototypeOf(SLOVNI, null);
const JEDNOTKY = [['r', /^(ann(orum|i|os|o)?|jahre?|jahren|jahr|rok[ua]?|roky|roku|let|leta?|j)$/], ['m', /^(mens(ium|is|es|ibus)?|monat(e|en|h|he)?|mesic(e|u)?|mes|mon|m)$/], ['t', /^(hebd(omadarum|omadae|omada|omadas)?|septiman(arum|ae|a)|sept|wochen?|tyden|tydn(y|u|e))$/], ['d', /^(dierum|dies|diebus|tage?|tagen|tag|dn(y|i|u)|den|t|d)$/], ['h', /^(hor(arum|ae|as|a)?|stunden?|hodin(y|a|u)?|st|h)$/]];
/* „annorum 67 mensium 3“, „3 Jahre 2 Monate“, „v 45. roce“, „im 45ten Lebensjahre“, „1 1/2 roku“ → { r, m, t, d, h, vRoce, rozpozn } */
function rozeberVek(text) {
  const p = String(text || '').replace(/½/g, ' 1/2 ').replace(/¼/g, ' 1/4 ').replace(/¾/g, ' 3/4 '), puv = p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss');
  const vr = /(?:\bv|\bve|\bim|\banno)\s+(?:sv(?:em|eho)\s+)?(\d{1,3})\.?(?:ten|sten|tem|tim|stem|\s*)\s*(?:roce|leto?|lebensjahre?|jahre?\b(?!n)|aetatis)/.exec(puv) || /(\d{1,3})\.?\s*(?:rok|roku)\s+(?:sveho\s+)?(?:veku|zivota)/.exec(puv);
  if (vr) return { r: +vr[1] - 1, m: null, t: null, d: null, h: null, vRoce: true };
  const v = { r: null, m: null, t: null, d: null, h: null, vRoce: false }, tok = puv.replace(/(\d)([a-z])/g, '$1 $2').split(/[^a-z0-9/]+/).filter(Boolean);
  const cislo = x => { if (/^\d{1,3}$/.test(x)) return +x; const z = /^(\d)\/(\d)$/.exec(x); if (z && +z[2]) return z[1] / z[2]; return x in SLOVNI ? SLOVNI[x] : null; };
  const jedn = x => (JEDNOTKY.find(j => j[1].test(x)) || [null])[0];
  // pořadí „jednotka číslo“ (latina) nebo „číslo jednotka“ (němčina, čeština) podle toho, co je v textu první
  const iC = tok.findIndex(x => cislo(x) !== null), iJ = tok.findIndex(x => jedn(x) && !(x in SLOVNI));
  if (iC < 0) return null;
  if (iJ < 0) { if (tok.length === 1 && /^\d+$/.test(tok[0])) { v.r = +tok[0]; return v; } return null; }
  const latinsky = iJ < iC; let cekaC = null, cekaJ = null;
  for (const x of tok) {
    const c = cislo(x), j = c === null ? jedn(x) : null;
    if (latinsky) { if (j) { cekaJ = j; } else if (c !== null && cekaJ) v[cekaJ] = (v[cekaJ] || 0) + c; }
    else if (c !== null) cekaC = (cekaC || 0) + c; else if (j && cekaC !== null) { v[j] = (v[j] || 0) + cekaC; cekaC = null; }
  }
  // zlomky roku na měsíce, zlomky měsíce na týdny
  if (v.r !== null && v.r % 1) { const zb = v.r % 1; v.r = Math.floor(v.r); v.m = (v.m || 0) + Math.round(zb * 12); }
  if (v.m !== null && v.m % 1) { const zb = v.m % 1; v.m = Math.floor(v.m); v.t = (v.t || 0) + Math.round(zb * 4); }
  for (const k of ['t', 'd', 'h']) if (v[k] !== null) v[k] = Math.round(v[k]);
  return ['r', 'm', 't', 'd', 'h'].some(k => v[k] !== null) ? v : null;
}
/* posun data o měsíce zpět; neexistující den se zarovná na konec měsíce */
function minusMesice(x, mesicu, kal) {
  const c = x.r * 12 + x.m - 1 - mesicu, r = Math.floor(c / 12), m = c - r * 12 + 1; let d = x.d;
  while (!K.platneDatum(r, m, d, kal)) d--;
  return { r, m, d };
}
/* den úmrtí (sňatku) + věk → rozpětí data narození [od, do]. Dokončený věk: „67 let“ = 67. narozeniny byly, 68. ještě ne.
   Nejjemnější udaná jednotka určuje šířku rozpětí. */
function narozeniZVeku(den, vek, kal) {
  kal = kal || 'greg';
  const mesicu = (vek.r || 0) * 12 + (vek.m || 0), dni = (vek.t || 0) * 7 + (vek.d || 0), jd = x => K.jdn(x.r, x.m, x.d, kal);
  let od, do_;
  const zakl = jd(minusMesice(den, mesicu, kal));
  if (vek.h !== null && vek.h !== undefined) { do_ = zakl - dni - Math.floor(vek.h / 24); od = do_ - 1; }
  else if (vek.d !== null && vek.d !== undefined) od = do_ = zakl - dni;
  else if (vek.t !== null && vek.t !== undefined) { do_ = zakl - dni; od = do_ - 6; }
  else if (vek.m !== null && vek.m !== undefined) { do_ = zakl; od = jd(minusMesice(den, mesicu + 1, kal)) + 1; }
  else { do_ = zakl; od = jd(minusMesice(den, mesicu + 12, kal)) + 1; }
  return { od: K.zJdn(Math.min(od, do_), kal), do: K.zJdn(do_, kal), odJdn: Math.min(od, do_), doJdn: do_ };
}

/* ---------- slovník a jména ---------- */
const OV = { la: new Set((S.OVERENO[0] || '').split(' ')), de: new Set((S.OVERENO[1] || '').split(' ')) };
const slovaZ = s => String(s || '').replace(/\(.*?\)/g, ' ').split(/[^\p{L}]+/u).filter(x => x.length > 1);
const jeOvereno = (la, de) => slovaZ(la).every(w => OV.la.has(w)) && slovaZ(de).every(w => OV.de.has(w));
let slovnik_ = null;
/* jednotný slovník: {druh, la, de, cs, pozn, ov} */
function slovnik() {
  if (slovnik_) return slovnik_;
  const v = [], ma = new Set(), pridej = (druh, la, de, cs, pozn, zkr) => {
    const prvni = s => bezDia(String(s).split(/[,/(]/)[0]), k = druh + '|' + prvni(la || de) + '|' + prvni(cs); if (ma.has(k)) return; ma.add(k);   // celé první slovní spojení: „febris“ a „febris puerperalis“ jsou dvě hesla
    v.push({ druh, la, de, cs, pozn: pozn || '', ov: zkr ? null : jeOvereno(la, de) });
  };
  for (const r of S.SLOVA) pridej(...r, r[0] === 'zkratka');
  for (const r of KS.POVOLANI) pridej('povolani', ...r);
  for (const r of KS.NEMOCI) pridej('smrt', ...r);
  for (const r of KS.VZTAHY) pridej('rodina', ...r);
  const cas = /^(annus|hora|mane|aetas)/, mesic = /^(Ianuarius|Februarius|Martius|Aprilis|Maius|Iunius|Iulius|Augustus|September|October|November|December)/, misto = /^(pagus|oppidum|parochia|dominium|domus)/, znam = new Set(v.flatMap(x => slovaZ(x.la).map(bezDia)));
  for (const r of KD.SLOVNICEK) {
    if (mesic.test(r[0]) || znam.has(bezDia(slovaZ(r[0])[0])) && !cas.test(r[0])) continue;   // měsíce má slovnik.js úplné
    pridej(cas.test(r[0]) ? 'cas' : misto.test(r[0]) ? 'misto' : 'udalost', ...r);
  }
  const zk = new Set(['7ber', 'n']);
  for (const r of KD.ZKRATKY.concat(KS.ZKRATKY2)) { const k = bezDia(r[0]).split(' ')[0]; if (/^(7ber|m̄)/.test(r[0]) || zk.has(k + r[1])) continue; zk.add(k + r[1]); v.push({ druh: 'zkratka', la: r[0], de: r[2] ? r[1] : '', cs: r[2] || r[1], pozn: r[3] || '', ov: null }); }
  for (const r of KS.JMENA) v.push({ druh: 'jmeno', la: r[0].replace(/\//g, ', '), de: r[2], cs: r[1], pozn: '', ov: null });
  return (slovnik_ = v);
}
function hledejSlovo(dotaz, druh) {
  const q = bezDia(dotaz), vse = slovnik().filter(x => !druh || x.druh === druh);
  if (!q) {   // bez dotazu abecedně v rámci druhu; čas a příbuzenství mají svoje přirozené pořadí
    const poradi = new Map(), klic = x => bezDia(x.la || x.de || x.cs); vse.forEach(x => { if (!poradi.has(x.druh)) poradi.set(x.druh, poradi.size); });
    return vse.map((x, i) => [x, i]).sort(([a, i], [c, j]) => poradi.get(a.druh) - poradi.get(c.druh) || (a.druh === 'cas' || a.druh === 'rodina' ? i - j : klic(a).localeCompare(klic(c)) || i - j)).map(x => x[0]);
  }
  const tvar = / /.test(q) ? null : najdiHeslo(q), zakl = tvar && !tvar.presne ? tvar.hesla.map(x => bezDia(x.plne)).filter(Boolean) : [];   // „sepulta“ → sepultus, „Bauers“ → Bauer
  const kand = K.latinskyNominativ(String(dotaz).trim()).map(bezDia).concat(zakl).filter(x => x.length > 2), b = x => {
    const slova = bezDia([x.la, x.de, x.cs].join(' ')).split(' ');
    if (slova.includes(q)) return 3; if (slova.some(s => s.startsWith(q))) return 2; if (slova.some(s => kand.includes(s))) return 2; if (bezDia([x.la, x.de, x.cs, x.pozn].join(' ')).includes(q)) return 1; return 0;
  };
  const obou = vse.map(x => [b(x), x]).filter(x => x[0]);
  if (obou.length || q.length < 5) return obou.sort((a, c) => c[0] - a[0]).map(x => x[1]);
  // překlep nebo starý pravopis: nejbližší slova
  return vse.map(x => [Math.min(...bezDia([x.la, x.de, x.cs].join(' ')).split(' ').map(s => (Math.abs(s.length - q.length) > 2 ? 9 : K.levenshtein(s, q)))), x]).filter(x => x[0] <= (q.length > 7 ? 2 : 1)).sort((a, c) => a[0] - c[0]).map(x => x[1]);
}
/* latinské jméno → [pád, tvar] (1., 2., 3., 4., 6. pád) */
function sklonuj(nom) {
  const v = (a, b, c, d) => [['1. pád', nom], ['2. pád', a], ['3. pád', b], ['4. pád', c], ['6. pád', d]], k = n => nom.slice(0, -n);
  if (/(Thomas|Matthias|Elias|Andreas|Lucas)$/.test(nom)) return v(k(2) + 'ae', k(2) + 'ae', k(2) + 'am', k(2) + 'a');
  if (/^Jo(h)?annes$/.test(nom)) return v(k(2) + 'is', k(2) + 'i', k(2) + 'em', k(2) + 'e');
  if (nom === 'Agnes') return v('Agnetis', 'Agneti', 'Agnetem', 'Agnete');
  if (nom === 'Cunegundis') return v('Cunegundis', 'Cunegundi', 'Cunegundem', 'Cunegunde');
  if (nom === 'Simon') return v('Simonis', 'Simoni', 'Simonem', 'Simone');
  if (/us$/.test(nom)) return v(k(2) + 'i', k(2) + 'o', k(2) + 'um', k(2) + 'o');
  if (/a$/.test(nom)) return v(nom + 'e', nom + 'e', nom + 'm', nom);
  return v(nom + 'is', nom + 'i', nom + 'em', nom + 'e');
}
let tvary_ = null;
const klicJmena = x => bezDia(x).replace(/ph/g, 'f').replace(/th/g, 't').replace(/y/g, 'i').replace(/w/g, 'v').replace(/tt/g, 't').replace(/ck/g, 'k').replace(/^j/, 'i');
function tvaryJmen() {
  if (tvary_) return tvary_;
  tvary_ = new Map();
  const dej = (t, j, popis) => { const k = klicJmena(t); if (!tvary_.has(k)) tvary_.set(k, []); if (!tvary_.get(k).some(x => x.jmeno === j && x.popis === popis)) tvary_.get(k).push({ jmeno: j, popis }); };
  for (const j of KS.JMENA) {
    for (const n of j[0].split('/')) for (const [pad, t] of sklonuj(n)) dej(t, j, pad + ', latinsky');
    for (const n of j[2].split(', ')) { dej(n, j, 'německy'); dej(n + (/[sxz]$/.test(n) ? 'ens' : 's'), j, '2. pád, německy'); }
    for (const n of j[1].split(', ')) dej(n, j, 'česky');
  }
  return tvary_;
}
/* → [{jmeno:[la,cs,de], popis}] */
function najdiJmeno(slovo) {
  const p = tvaryJmen().get(klicJmena(slovo)); if (p) return p;
  return K.najdiJmeno(KS.JMENA, slovo).map(j => ({ jmeno: j, popis: 'podobný tvar' }));
}

/* ---------- rozbor vlastního přepisu ---------- */
let hesla_ = null;
function hesla() {
  if (hesla_) return hesla_;
  hesla_ = new Map();
  const dej = (w, jaz, x) => { const k = bezDia(w); if (k.length < 2 && !/^[a-z]$/.test(k)) return; if (!hesla_.has(k)) hesla_.set(k, []); if (!hesla_.get(k).some(y => y.cs === x.cs)) hesla_.get(k).push({ ...x, jaz }); };
  for (const [w, jaz, cs] of S.DROBNA) dej(w, jaz, { druh: 'slovo', cs });
  for (const x of slovnik()) {
    if (x.druh === 'jmeno') continue;
    if (x.druh === 'zkratka') { for (const z of x.la.split(/[\/,]/)) if (bezDia(z) && !/ /.test(bezDia(z))) dej(z, 'zkr', { druh: 'zkratka', cs: x.cs, plne: x.de }); continue; }
    if (x.la.startsWith('domus')) { dej('domus', 'la', { druh: 'misto', cs: 'dům' }); dej('Haus', 'de', { druh: 'misto', cs: 'dům' }); continue; }
    const leva = [['la', x.la], ['de', x.de]];
    for (const [jaz, s] of leva) {
      const cs = x.cs.split(' / '), pul = s.split(' / ');
      pul.forEach((p, i) => p.replace(/, -a\b/g, '').split(/,\s*/).forEach(w => { if (w && !/\s/.test(w.trim())) dej(w, jaz, { druh: x.druh, cs: pul.length === cs.length ? cs[i] : x.cs, plne: w.trim() }); }));
    }
  }
  return hesla_;
}
const OHYB = [['ae', 'a'], ['am', 'a'], ['a', 'us'], ['ae', 'us'], ['i', 'us'], ['i', 'is'], ['e', 'is'], ['o', 'us'], ['um', 'us'], ['os', 'us'], ['is', ''], ['i', ''], ['em', ''], ['e', ''], ['icis', 'ex'], ['icem', 'ex'], ['ice', 'ex'], ['icis', 'ix'], ['onis', 'o'], ['i', ''], ['ii', 'ius'], ['ri', 'er'], ['s', ''], ['es', ''], ['en', ''], ['n', ''], ['er', ''], ['ern', 'er'], ['em', ''], ['ine', 'o'], ['inis', 'o'], ['inem', 'o'], ['io', 'ium']];
function hesloCesky(slovo) {
  const k = bezDia(slovo), z = (hesla().get(k) || []).filter(x => x.jaz === 'zkr' && k.length > 2), c = ceska().get(k);
  return z.length ? { hesla: z, presne: true } : c ? { hesla: [c], presne: true } : null;
}
function najdiHeslo(slovo, jaz) {
  const k = bezDia(slovo), vse = hesla(); if (!k) return null;
  const h = { has: x => vse.has(x), get: x => { const p = vse.get(x), v = jaz ? p.filter(y => y.jaz === jaz) : p; return v.length ? v : p; } };
  if (h.has(k)) return { hesla: h.get(k), presne: true };
  if (Object.hasOwn(S.TVARY, k) && h.has(S.TVARY[k])) return { hesla: h.get(S.TVARY[k]), presne: false };
  if (k.length >= 5) for (const [z, na] of OHYB) if (k.endsWith(z) && k.length - z.length >= 3) { const c = k.slice(0, k.length - z.length) + na; if (h.has(c) && c.length > 3) return { hesla: h.get(c), presne: false }; }
  if (/^(i|j)/.test(k)) { const c = (k[0] === 'i' ? 'j' : 'i') + k.slice(1); if (h.has(c)) return { hesla: h.get(c), presne: true }; }
  return null;
}
/* slovo je jméno měsíce (Novák, Martin ani Juliana ne); se zkratkami jen uvnitř data */
const RE_CELY_MESIC = /^(januar(i(us|i|o|a))?|ianuari(us|i|o)|j[ae]nner|led(en|na)|unora?|februar(i(us|i|o))?|feber|hornung|mart(ius|ii|io)|marz|lenzmonat|ostermonat|wonnemonat|brachmonat|erntemonat|herbstmonat|wintermonat|brez(en|na)|april(is|e)?|dub(en|na)|mai(us|i|o)?|kvet(en|na)|[ij]uni(us|i|o)?|cerv(en|na|enec|ence)|[ij]uli(us|i|o)?|heumonat|august(us|i|o)?|srp(en|na)|septemb(er|ris|ri)|zari|o[ck]tob(er|ris|ri)|weinmonat|rij(en|na)|novemb(er|ris|ri)|listopadu?|de[cz]emb(er|ris|ri)|christmonat|prosin(ec|ce))$/;
const RE_ZKR_MESIC = /^(jan|feb|febr|mart|apr|aug|sept?|o[ck]t|nov|de[cz]|(7|8|9|10|vii|viii|ix|x)(bris|ber|bre))$/;
const mesicSlovo = (w, zkr) => { const k = bezDia(w).replace(/ /g, ''); return RE_CELY_MESIC.test(k) || zkr && RE_ZKR_MESIC.test(k) ? K.mesicZTextu(w) || { hornung: 2, lenzmonat: 3, ostermonat: 4, wonnemonat: 5, brachmonat: 6, erntemonat: 8, herbstmonat: 9, wintermonat: 11, heumonat: 7, weinmonat: 10, christmonat: 12 }[k] || null : null; };
const RE_MESIC = '(?:[7-9]|10|VII|VIII|IX|X)\\s?-?(?:bris|ber|bre)|[A-Za-zÀ-ž]{3,}';
/* text → části [{t, druh:'text'|'datum'|'vek'|'jmeno'|<druh slovníku>, cs, presne}] ; spojením t vznikne přesně původní text */
const RE_CS = /[ěřůčšžý]|\b(syn|dcera|manž|roz|vdovec|vdova|roku|let|rolník|bylo?|jeho|její|matka|otec)\b/giu;
/* 'la' | 'de' | 'cs' podle drobných slov a hlásek */
function jazykTextu(text) {
  const w = bezDia(text).split(' '), ma = j => w.filter(x => S.DROBNA.some(d => d[1] === j && bezDia(d[0]) === x)).length;
  const la = ma('la') + (String(text).match(/\b\w+(orum|arum|ibus|tus|avit)\b/g) || []).length, de = ma('de') + (String(text).match(/ß|\b\w+(ung|lich|heit|chen)\b/g) || []).length, cs = (String(text).match(RE_CS) || []).length;
  return cs > la && cs > de ? 'cs' : de > la ? 'de' : la ? 'la' : 'cs';
}
let ceska_ = null;   // česká slova, ke kterým má slovník vysvětlení
function ceska() {
  if (!ceska_) { ceska_ = new Map(); for (const x of slovnik()) if (x.pozn && ['povolani', 'smrt', 'rodina'].includes(x.druh)) for (const w of x.cs.replace(/\(.*?\)/g, '').split(/[,/]/)) if (bezDia(w) && !/ /.test(bezDia(w))) ceska_.set(bezDia(w), { druh: x.druh, cs: x.pozn }); }
  return ceska_;
}
function rozborTextu(text, rok) {
  const jaz = jazykTextu(text);
  const t = String(text || ''), casti = [], pridej = (s, x) => { if (s) casti.push({ t: s, ...x }); };
  const zabrano = [], vem = (od, do_, x) => { if (!zabrano.some(z => od < z.do && do_ > z.od)) zabrano.push({ od, do: do_, x }); };
  let m, re = new RegExp(`\\b(\\d{1,2})\\.?\\s?(?:sten|ten|ter|te|mo|ma)?\\.?\\s+(${RE_MESIC})\\.?(?:\\s+(\\d{4}))?`, 'g');
  while ((m = re.exec(t))) { const me = mesicSlovo(m[2], true), r = +(m[3] || rok || 0); if (!me || +m[1] > 31 || !+m[1]) { re.lastIndex = m.index + m[1].length; continue; } vem(m.index, m.index + m[0].length, { druh: 'datum', cs: `${+m[1]}. ${K.MESICE_GEN ? K.MESICE_GEN[me - 1] : me}${r ? ' ' + r : ''}`, den: { d: +m[1], m: me, r: r || null } }); }
  re = /\b(?:annorum|annos|mensium|hebdomadarum|septimanarum|dierum|horarum)\s+\d{1,3}(?:[\s,]+(?:et\s+)?(?:mensium|hebdomadarum|septimanarum|dierum|horarum)\s+\d{1,3})*|\b\d{1,3}\s+(?:Jahre?|Monate?|Wochen?|Tage?|Stunden?|let|roků|roky|měsíců|měsíce|týdnů|dní)(?![\p{L}])(?:[\s,]+(?:und\s+|a\s+)?\d{1,3}\s+(?:Monate?|Wochen?|Tage?|Stunden?|měsíců|měsíce|týdnů|týdny|dní|dny)(?![\p{L}]))*/giu;
  while ((m = re.exec(t))) { const v = rozeberVek(m[0]); if (v) vem(m.index, m.index + m[0].length, { druh: 'vek', cs: vekCesky(v), vek: v }); }
  re = /[\p{L}]+(?:\.(?=\s|,|$))?|\d+(?:bris|ber)\.?/gu;
  while ((m = re.exec(t))) {
    const w = m[0], holy = w.replace(/\.$/, ''), od = m.index, do_ = od + w.length; if (zabrano.some(z => od < z.do && do_ > z.od)) continue;
    const me = mesicSlovo(holy), h = jaz === 'cs' ? hesloCesky(holy) : najdiHeslo(holy, jaz), j = /^\p{Lu}/u.test(holy) && holy.length > 2 ? najdiJmeno(holy) : [];
    if (j.length && !(h && h.presne && !/^(česky|německy|1\. pád|2\. pád)/.test(j[0].popis))) vem(od, od + holy.length, { druh: 'jmeno', cs: [...new Set(j.map(x => x.jmeno[1]))].join(' / '), pozn: [...new Set(j.map(x => x.popis))].slice(0, 3).join('; '), presne: j[0].popis !== 'podobný tvar' });
    else if (h) vem(od, w.endsWith('.') && h.hesla[0].druh === 'zkratka' ? do_ : od + holy.length, { druh: h.hesla[0].druh, cs: h.hesla[0].druh === 'slovo' ? h.hesla[0].cs : [...new Set(h.hesla.map(x => x.cs))].slice(0, 3).join(' / '), pozn: h.hesla[0].plne && bezDia(h.hesla[0].plne) !== bezDia(holy) ? h.hesla[0].plne : '', presne: h.presne });
    else if (me) vem(od, do_, { druh: 'cas', cs: K.MESICE_CS[me - 1], presne: true });
  }
  zabrano.sort((a, b) => a.od - b.od); let i = 0;
  for (const z of zabrano) { pridej(t.slice(i, z.od), { druh: 'text' }); pridej(t.slice(z.od, z.do), z.x); i = z.do; }
  pridej(t.slice(i), { druh: 'text' });
  return casti;
}
const sklon = (n, a, b, c) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
function vekCesky(v) {
  if (v.vRoce) return `v ${v.r + 1}. roce života, tedy ${sklon(v.r, 'dokončený rok', 'dokončené roky', 'dokončených let')}`;
  return [v.r !== null && sklon(v.r, 'rok', 'roky', 'let'), v.m !== null && sklon(v.m, 'měsíc', 'měsíce', 'měsíců'), v.t !== null && sklon(v.t, 'týden', 'týdny', 'týdnů'), v.d !== null && sklon(v.d, 'den', 'dny', 'dní'), v.h !== null && sklon(v.h, 'hodina', 'hodiny', 'hodin')].filter(Boolean).join(', ');
}

const api = { bezDia, rozbalMista, najdiMisto, naDen, isoZ, denPoLhute, lhuta, kterySbor, obdobiRoku, coCekat, kalendarPro, datumZeme, svatky, zakazSvateb, rozeberSvatek, KLICE, datumZapisu,
  rozeberVek, narozeniZVeku, vekCesky, slovnik, hledejSlovo, sklonuj, najdiJmeno, najdiHeslo, jazykTextu, rozborTextu, sklon, K, PEVNE };
if (uzel) module.exports = api; else koren.MATRIKY = api;
})(typeof window !== 'undefined' ? window : globalThis);
