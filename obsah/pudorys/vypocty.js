/* Půdorys a rozvody – výpočty bez DOM (test: node _test/pudorys_test.js).
   Skutečné délky tras (i se svislými úseky k prvkům), elektrické okruhy, tepelné ztráty,
   automatické osazení a propojení, pohledy na stěny, kontroly návrhu.
   Elektrické výpočty (úbytek, jištění, fáze) dělá jádro stránky Elektroinstalace (window.ElektroJadro). */
(function () {
'use strict';
const uzel = typeof module !== 'undefined';
const J = uzel ? require('./jadro.js') : window.PUDJADRO;
const EL = () => (uzel ? require('../elektroinstalace/jadro.js') : window.ElektroJadro);
const { V, projekce, bodVPoly, geometrie, prepocitejTrasy, bodSteny, vyskaSteny, transformace, bod, obdel, oblouk, cl,
  noveId, stredPopisku, trasaStenami, trasaZCesty, plochaPoly, TYPY_ROZVODU, PRVKY, NABYTEK, TYPY_OTVORU } = J;

const bezDia = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cz = (v, n) => J.fmtCislo(v, n == null ? 1 : n);

/* ---------- místnosti ---------- */
/* Druh místnosti podle názvu – řídí osazení, teplotu i kontroly. */
function druhMistnosti(nazev) {
  const s = bezDia(nazev);
  if (/koupel|sprch|umyvar/.test(s)) return 'koupelna';
  if (/\bwc\b|zachod|toalet/.test(s)) return 'wc';
  if (/\bkk\b|kuchyn.*obyv|obyv.*kuch/.test(s)) return 'obyvakkk';
  if (/kuchy/.test(s)) return 'kuchyn';
  if (/obyv|jidel/.test(s)) return 'obyvak';
  if (/loznic/.test(s)) return 'loznice';
  if (/pokoj|pracovn|kancel|detsk|studov/.test(s)) return 'pokoj';
  if (/chodb|predsin|hala|zadver|schodis/.test(s)) return 'chodba';
  if (/garaz|dilna/.test(s)) return 'garaz';
  if (/technick|kotel|pradel/.test(s)) return 'technicka';
  if (/satn|spiz|komor|sklad|sklep/.test(s)) return 'sklad';
  if (/teras|balkon|lodz|zahrad/.test(s)) return 'venku';
  return 'jina';
}
const OBYTNE = ['obyvak', 'obyvakkk', 'loznice', 'pokoj'];
const TEPLOTY = { koupelna: 24, wc: 20, chodba: 18, garaz: 5, sklad: 15, technicka: 15, venku: null };
const nazevM = m => (m.zaznam && m.zaznam.nazev) || 'Místnost';
function teplotaMistnosti(m) {
  if (m.zaznam && m.zaznam.ti != null) return m.zaznam.ti;
  const t = TEPLOTY[druhMistnosti(nazevM(m))];
  return t === undefined ? 20 : t;
}
/* Místnost, do které prvek patří. Prvek na líci stěny leží na hranici, proto se bere bod kousek před ním. */
function mistnostPrvku(G, e) {
  const def = PRVKY[e.typ] || {};
  const q = def.stena ? transformace(e.x, e.y, e.rot || 0)(bod(0, 6)) : e;
  return G.mistnosti.find(m => bodVPoly(q, m.uzly)) || null;
}
const mistnostBodu = (G, q) => G.mistnosti.find(m => bodVPoly(q, m.uzly)) || null;

/* ---------- trasy: připojené prvky a délky ---------- */
const PRIPOJITELNE = {
  elektro: ['elektro'], slabo: ['slabo'], voda: ['voda', 'topeni'], odpad: ['odpad'], plyn: ['plyn', 'topeni'],
  topeni: ['topeni'], vzt: ['vzt'],
};
const NA_PROUD = ['kotel', 'zasobnik', 'termostat', 'rozdelovac', 'vztJednotka', 'zvonek'];   // spotřebiče z jiných profesí
/* Prvek v bodě trasy. Automatická trasa zná své kotvy (kolem ostatních prvků jen prochází),
   u ručně kreslené rozhoduje nejbližší vhodný prvek do 12 cm. */
function prvekUBodu(p, r, b) {
  if (r.auto && r.cesta) {
    for (const k of r.cesta) { const e = k.e && p.prvky.find(x => x.id === k.e); if (e && V.dist(e, b) < 1) return e; }
    return null;
  }
  const kat = PRIPOJITELNE[(TYPY_ROZVODU[r.typ] || {}).skup] || [];
  let nej = null, nd = 12;
  for (const e of p.prvky) {
    if (!PRVKY[e.typ] || !(kat.includes(PRVKY[e.typ].kat) || (kat[0] === 'elektro' && NA_PROUD.includes(e.typ)) || (kat[0] === 'slabo' && e.typ === 'rozvadec'))) continue;
    const d = V.dist(e, b);
    if (d < nd) { nd = d; nej = e; }
  }
  return nej;
}
function prvkyTrasy(p, r) {
  return r.body.map((b, i) => ({ i, e: prvekUBodu(p, r, b) })).filter(x => x.e);
}
function delkaTrasy(p, r) {
  let plan = 0, svisle = 0;
  for (let i = 0; i < r.body.length - 1; i++) plan += V.dist(r.body[i], r.body[i + 1]);
  // svislý úsek od vedení k prvku; průběžně připojený prvek = dolů a zase nahoru
  if (!r.bezSvislych) for (const { i, e } of prvkyTrasy(p, r)) svisle += Math.abs((e.z || 0) - (r.z || 0)) * (i === 0 || i === r.body.length - 1 ? 1 : 2);
  const navic = r.navic || 0;
  return { plan, svisle, navic, celkem: plan + svisle + navic };
}

/* Kolena mezi delšími úseky (krátké napojení prvku ke stěně se nepočítá). */
function pocetKolen(body) {
  const u = []; for (let i = 0; i < body.length - 1; i++) { const d = V.sub(body[i + 1], body[i]); if (V.len(d) > 25) u.push(V.norm(d)); }
  let n = 0; for (let i = 0; i < u.length - 1; i++) if (V.dot(u[i], u[i + 1]) < 0.39) n++;      // lom nad 67°
  return n;
}

/* ---------- elektrické okruhy ---------- */
const JE_ZASUVKA = { zasuvka: 1, zasuvka2: 1, zasuvkaIP: 1 };
const JE_SVETLO = { svetlo: 1, svetloS: 1 };
const JE_VYPINAC = { vypinac: 1, vypinac2: 1, schodovy: 1 };
function okruhTrasy(p, r) {
  if (r.okruh) return r.okruh;
  const n = {};
  for (const { e } of prvkyTrasy(p, r)) if (e.okruh) n[e.okruh] = (n[e.okruh] || 0) + 1;
  const k = Object.keys(n).sort((a, b) => n[b] - n[a]);
  return k[0] || '';
}
const radOkruhu = (a, b) => a.localeCompare(b, 'cs', { numeric: true });
/* Nejdelší cesta od rozvaděče po trasách okruhu (kvůli úbytku napětí). Bez spojitého napojení null. */
function nejdelsiCesta(proj, p, trasy) {
  let rozv = p.prvky.find(e => e.typ === 'rozvadec'), koren = rozv && 'e' + rozv.id, zaklad = 0;
  if (!rozv) for (const q of proj.patra) {                       // rozvaděč v jiném patře: stoupací vedení ve stejném místě
    rozv = q.prvky.find(e => e.typ === 'rozvadec');
    if (rozv) { koren = Math.round(rozv.x) + ';' + Math.round(rozv.y); zaklad = Math.abs((p.uroven || 0) - (q.uroven || 0)) + 100; break; }
  }
  if (!rozv) return null;
  const hrany = {};
  const pridej = (a, b, d) => { (hrany[a] = hrany[a] || []).push([b, d]); (hrany[b] = hrany[b] || []).push([a, d]); };
  for (const r of trasy) {
    const uz = r.body.map(b => { const e = prvekUBodu(p, r, b), kb = Math.round(b.x) + ';' + Math.round(b.y); return kb === koren ? { k: kb, v: 0 } : e ? { k: 'e' + e.id, v: r.bezSvislych ? 0 : Math.abs((e.z || 0) - (r.z || 0)) } : { k: kb, v: 0 }; });
    for (let i = 0; i < uz.length - 1; i++) pridej(uz[i].k, uz[i + 1].k, V.dist(r.body[i], r.body[i + 1]) + uz[i].v + uz[i + 1].v);
  }
  const dist = { [koren]: zaklad }, hot = new Set();
  let max = 0;
  for (;;) {
    let u = null;
    for (const k in dist) if (!hot.has(k) && (u === null || dist[k] < dist[u])) u = k;
    if (u === null) break;
    hot.add(u); max = Math.max(max, dist[u]);
    for (const [v, d] of hrany[u] || []) if (dist[v] === undefined || dist[u] + d < dist[v]) dist[v] = dist[u] + d;
  }
  return { delka: max, stoupani: hot.size > 1 ? zaklad : 0, pripojene: new Set([...hot].filter(k => k[0] === 'e').map(k => k.slice(1))) };
}
function druhOkruhu(prvky) {
  const t = prvky.map(x => x.e.typ);
  if (t.includes('zasuvka400')) return 'zas400';
  if (t.some(x => JE_ZASUVKA[x])) return 'zas';
  if (t.some(x => JE_SVETLO[x] || JE_VYPINAC[x])) return 'svet';
  if (t.includes('kotel')) return 'obecny';
  if (t.includes('zasobnik')) return 'bojler';
  return 'obecny';
}
const preloz = s => (typeof window !== 'undefined' && window.I18N ? window.I18N.t(s) : s);
/* Souhrn okruhů celého projektu + rozbor přes ElektroJadro. */
function okruhy(proj) {
  const mapa = {};
  const vem = ozn => mapa[ozn] = mapa[ozn] || { ozn, prvky: [], trasy: [], delka: 0, nejdelsi: 0, stoupani: [], mistnosti: {}, nepripojene: [] };
  proj.patra.forEach((p, pi) => {
    const G = geometrie(p, pi);
    prepocitejTrasy(p, G);
    const zde = {};
    for (const e of p.prvky) {
      if (!e.okruh || !PRVKY[e.typ] || e.typ === 'rozvadec') continue;
      const o = vem(e.okruh), m = mistnostPrvku(G, e);
      o.prvky.push({ e, pi });
      const n = m ? nazevM(m) : '';
      if (n) o.mistnosti[n] = (o.mistnosti[n] || 0) + 1;
      zde[e.okruh] = zde[e.okruh] || [];
    }
    for (const r of p.rozvody) {
      if (r.typ !== 'elektro' && r.typ !== 'el400') continue;
      const ozn = okruhTrasy(p, r); if (!ozn) continue;
      const o = vem(ozn);
      o.trasy.push({ r, pi }); o.delka += delkaTrasy(p, r).celkem;
      (zde[ozn] = zde[ozn] || []).push(r);
    }
    for (const ozn in zde) {
      const c = nejdelsiCesta(proj, p, zde[ozn]);
      if (c) mapa[ozn].nejdelsi = Math.max(mapa[ozn].nejdelsi, c.delka);
      // kabel mezi patry není v žádné kreslené trase – do délek a výkazu patří navíc
      if (c && c.stoupani) { const r = zde[ozn][0]; mapa[ozn].delka += c.stoupani; mapa[ozn].stoupani.push({ typ: r.typ, dim: r.dim || '', delka: c.stoupani }); }
      for (const x of mapa[ozn].prvky) if (x.pi === pi && (!c || !c.pripojene.has(x.e.id))) mapa[ozn].nepripojene.push(x);
    }
  });
  const E = EL(), meta = proj.okruhy || {};
  const seznam = Object.values(mapa).sort((a, b) => radOkruhu(a.ozn, b.ozn));
  if (!E) return { seznam, pel: null, sd: null };
  const rcdPouzite = new Set();
  const pel = E.prazdny();
  pel.sit = E.normSit(proj.sit);
  for (const o of seznam) {
    o.vyvody = o.prvky.filter(x => JE_ZASUVKA[x.e.typ] || x.e.typ === 'zasuvka400').length;
    o.svetla = o.prvky.filter(x => JE_SVETLO[x.e.typ]).length;
    o.delkaVypoctu = o.nejdelsi || o.delka;
    const mt = meta[o.ozn] || {}, druh = mt.druh || druhOkruhu(o.prvky);
    const d = E.DRUHY[druh] || E.DRUHY.obecny;
    const mist = Object.keys(o.mistnosti).sort((a, b) => o.mistnosti[b] - o.mistnosti[a]);
    o.kde = mist.join(', '); o.kdeText = mist.map(preloz).join(', ');      // výčet místností jádro překladu samo nerozebere
    if (mt.rcd && mt.rcd !== 'rcbo') rcdPouzite.add(mt.rcd);
    o.el = E.normOkruh(Object.assign({ id: o.ozn, druh, nazev: o.ozn, mistnost: o.kde.slice(0, 60), P: d.P, cos: d.cos, ks: d.ks, In: d.In, ch: d.ch, S: d.S },
      mt, { id: o.ozn, nazev: mt.nazev || o.ozn, vyvody: o.vyvody, delka: Math.max(1, o.delkaVypoctu / 100) }));
    // koupelna kdekoli na okruhu → přísnější požadavek na chránič
    const koup = mist.find(n => druhMistnosti(n) === 'koupelna');
    if (koup) o.el.mistnost = koup;
    o.kabel = E.kabel(o.el);
    pel.okruhy.push(o.el);
  }
  pel.rcd = [...rcdPouzite].sort(radOkruhu).map(id => E.normRcd({ id, nazev: id, In: 40, IdN: 30, typ: 'A', poly: 4 }));
  const sd = seznam.length ? E.soudobost(pel) : null;
  for (const o of seznam) {
    o.rozbor = E.rozbor(pel, o.el, sd);
    o.faze = sd.faze.okruh[o.ozn] || '';
  }
  return { seznam, pel, sd };
}
function noveOznaceni(proj, pismeno) {
  let max = 0;
  const re = new RegExp('^' + pismeno + '(\\d+)$');
  const zkus = s => { const m = re.exec(s || ''); if (m) max = Math.max(max, +m[1]); };
  for (const p of proj.patra) for (const e of p.prvky) zkus(e.okruh);
  Object.keys(proj.okruhy || {}).forEach(zkus);
  return pismeno + (max + 1);
}
/* Nezařazené zásuvky, vypínače a světla rozdělí do okruhů (zvyklosti: kuchyň a koupelna zvlášť, nejvýš 8 vývodů). */
function navrhniOkruhy(proj, pi) {
  const p = proj.patra[pi], G = geometrie(p, pi);
  let n = 0;
  const volne = p.prvky.filter(e => !e.okruh);
  const mist = new Map();
  for (const e of volne) { const m = mistnostPrvku(G, e), k = m ? m.cislo : '?'; if (!mist.has(k)) mist.set(k, { m, e: [] }); mist.get(k).e.push(e); }
  const skup = [...mist.values()].sort((a, b) => (a.m ? a.m.cislo : 'z').localeCompare(b.m ? b.m.cislo : 'z'));
  for (const e of volne) if (e.typ === 'zasuvka400') { e.okruh = noveOznaceni(proj, 'S'); n++; }
  let akt = null, vAkt = 0;
  for (const s of skup) {
    const z = s.e.filter(e => JE_ZASUVKA[e.typ]); if (!z.length) continue;
    const druh = s.m ? druhMistnosti(nazevM(s.m)) : 'jina', zvlast = ['kuchyn', 'obyvakkk', 'koupelna', 'technicka', 'garaz'].includes(druh);
    let i = 0;
    while (i < z.length) {
      if (zvlast ? i === 0 || vAkt >= 8 : !akt || vAkt >= 8 || (i === 0 && vAkt + z.length > 6)) { z[i].okruh = akt = noveOznaceni(proj, 'Z'); vAkt = 0; }
      z[i].okruh = akt; vAkt++; n++; i++;
    }
    if (zvlast) akt = null;
  }
  akt = null; vAkt = 0;
  for (const s of skup) {
    const sv = s.e.filter(e => JE_SVETLO[e.typ]), vy = s.e.filter(e => JE_VYPINAC[e.typ]);
    if (!sv.length && !vy.length) continue;
    // vypínač patří ke světlům, která už v místnosti okruh mají
    const hotove = s.m && p.prvky.find(e => JE_SVETLO[e.typ] && e.okruh && mistnostPrvku(G, e) === s.m);
    if (!sv.length && hotove) { vy.forEach(e => { e.okruh = hotove.okruh; n++; }); continue; }
    if (!akt || vAkt + sv.length > 10) { sv.concat(vy)[0].okruh = akt = noveOznaceni(proj, 'L'); vAkt = 0; }
    for (const e of sv.concat(vy)) { e.okruh = akt; n++; }
    vAkt += sv.length;
  }
  // chrániče: novým okruhům rozdělit na dva, ať výpadek nezhasne celý byt
  proj.okruhy = proj.okruhy || {};
  const vsechny = [...new Set(proj.patra.flatMap(q => q.prvky.filter(e => e.okruh && e.typ !== 'rozvadec').map(e => e.okruh)))].sort(radOkruhu);
  vsechny.forEach((o, i) => { const mt = proj.okruhy[o] = proj.okruhy[o] || {}; if (mt.rcd === undefined) mt.rcd = 'FI' + (i % 2 + 1); });
  return n;
}

/* ---------- automatické vedení tras ---------- */
const delkaBodu = b => { let L = 0; for (let i = 0; i < b.length - 1; i++) L += V.dist(b[i], b[i + 1]); return L; };
const vzdalenostStenami = (p, G, a, b) => delkaBodu(trasaStenami(p, G, a, b));
const kotva = e => ({ e: e.id, x: e.x, y: e.y });
/* Nejbližší soused od startu (vzdálenost po stěnách). */
function serad(p, G, start, prvky) {
  const zb = prvky.slice(), out = [];
  let a = start;
  while (zb.length) {
    let nej = 0, nd = Infinity;
    zb.forEach((e, i) => { const d = vzdalenostStenami(p, G, a, e); if (d < nd) { nd = d; nej = i; } });
    a = zb.splice(nej, 1)[0]; out.push(a);
  }
  return out;
}
const vyskaVedeni = (p, typ) => {
  const d = TYPY_ROZVODU[typ];
  return d.z >= 200 ? Math.max(150, p.vyska - 30) : d.z;      // kabely a VZT 30 cm pod stropem (střed horní zóny)
};
function novaTrasa(p, G, typ, cesta, dalsi) {
  const d = TYPY_ROZVODU[typ];
  return Object.assign({ id: noveId('r'), typ, auto: true, cesta, body: trasaZCesty(p, G, cesta), z: vyskaVedeni(p, typ), dim: d.dim, popis: '', navic: 0, gen: true }, dalsi || {});
}
function propojOkruh(proj, pi, ozn) {
  const p = proj.patra[pi], G = geometrie(p, pi);
  const E = p.prvky.filter(e => e.okruh === ozn && e.typ !== 'rozvadec');
  if (!E.length || !Object.keys(G.st).length) return 0;
  let start = p.prvky.find(e => e.typ === 'rozvadec'), kStart = start && kotva(start);
  if (!start) {                                                  // rozvaděč v jiném patře → svislá trasa ve stejném místě
    const jiny = proj.patra.flatMap(q => q.prvky).find(e => e.typ === 'rozvadec');
    if (!jiny) return 0;
    start = jiny; kStart = { x: jiny.x, y: jiny.y };
  }
  p.rozvody = p.rozvody.filter(r => !(r.gen && r.okruh === ozn));
  const typ = E.some(e => e.typ === 'zasuvka400') ? 'el400' : 'elektro';
  const sv = E.filter(e => JE_SVETLO[e.typ]), vy = E.filter(e => JE_VYPINAC[e.typ]), ost = E.filter(e => !JE_SVETLO[e.typ] && !JE_VYPINAC[e.typ]);
  const o = (cesta, dim) => { p.rozvody.push(novaTrasa(p, G, typ, cesta, { okruh: ozn, dim, popis: n ? '' : ozn })); };
  let n = 0;
  const dimS = 'CYKY 3×1,5', dimZ = typ === 'el400' ? 'CYKY 5×2,5' : 'CYKY 3×2,5';
  if (ost.length) { o([kStart].concat(serad(p, G, start, ost).map(kotva)), dimZ); n++; }
  if (vy.length) {
    o([kStart].concat(serad(p, G, start, vy).map(kotva)), dimS); n++;
    for (const s of sv) {
      const ms = mistnostPrvku(G, s), vMist = vy.filter(v => mistnostPrvku(G, v) === ms), z = vMist.length ? vMist : vy;
      const v = z.reduce((a, b) => (vzdalenostStenami(p, G, b, s) < vzdalenostStenami(p, G, a, s) ? b : a));
      o([kotva(v), kotva(s)], dimS); n++;
    }
  } else if (sv.length) { o([kStart].concat(serad(p, G, start, sv).map(kotva)), dimS); n++; }
  return n;
}
/* Sítě bez okruhů: zdroj → odběry. hvezda = každý odběr zvlášť k nejbližšímu zdroji. */
const PROPOJENI = {
  sv: { od: ['vodomer', 'uzaver'], k: ['vytokSV', 'zasobnik'] },
  tv: { od: ['zasobnik', 'kotel'], k: ['vytokTV'] },
  odpad: { od: ['stoupacka'], k: ['odpadP', 'vpust'], hvezda: true },
  plyn: { od: ['plynomer', 'plynU'], k: ['kotel'] },
  top_p: { od: ['kotel'], k: ['radiator'] },
  top_z: { od: ['kotel'], k: ['radiator'] },
  slabo: { od: ['rozvadec'], k: ['data', 'tvz'], hvezda: true },
};
function propojSit(proj, pi, typ) {
  const c = PROPOJENI[typ], p = proj.patra[pi], G = geometrie(p, pi);
  if (!c) return { n: 0, duvod: 'Tuhle síť automaticky propojit neumím.' };
  const cile = p.prvky.filter(e => c.k.includes(e.typ));
  let zdroje = [];
  for (const t of c.od) if (!zdroje.length) zdroje = p.prvky.filter(e => e.typ === t);
  const jm = t => PRVKY[t].nazev;
  if (!zdroje.length) return { n: 0, duvod: 'Chybí zdroj', chybi: c.od.map(jm) };
  if (!cile.length) return { n: 0, duvod: 'Není co připojit', chybi: c.k.map(jm) };
  p.rozvody = p.rozvody.filter(r => !(r.gen && r.typ === typ));
  if (c.hvezda) {
    for (const e of cile) {
      const z = zdroje.reduce((a, b) => (V.dist(b, e) < V.dist(a, e) ? b : a));
      const wc = typ === 'odpad' && p.nabytek.some(n => n.typ === 'wc' && vzdOdPoly(e, obdelnikNabytku(n)) < 25);
      p.rozvody.push(novaTrasa(p, G, typ, [kotva(z), kotva(e)], wc ? { dim: 'HT DN 110' } : {}));
    }
    return { n: cile.length };
  }
  p.rozvody.push(novaTrasa(p, G, typ, [kotva(zdroje[0])].concat(serad(p, G, zdroje[0], cile).map(kotva))));
  return { n: cile.length };
}

/* ---------- strany místnosti a pohledy na stěny ---------- */
/* Souvislé rovné líce místnosti; při pohledu zevnitř jde osa x zleva doprava ve směru d. */
function stranyMistnosti(m) {
  const useky = m.hrany.map(h => {
    const g = h.g, L = h.strana === 'L';
    return { g, strana: h.strana, A: L ? g.aL : g.bR, B: L ? g.bL : g.aR, d: L ? g.d : V.mul(g.d, -1) };
  });
  const S = [];
  for (const u of useky) {
    const z = S[S.length - 1];
    if (z && navazuje(z, u)) { z.B = u.B; z.useky.push(u); } else S.push({ A: u.A, B: u.B, d: u.d, useky: [u] });
  }
  if (S.length > 1 && navazuje(S[S.length - 1], S[0])) { const z = S.pop(); S[0].A = z.A; S[0].useky = z.useky.concat(S[0].useky); }
  S.forEach((s, i) => { s.n = V.perp(s.d); s.len = V.dot(V.sub(s.B, s.A), s.d); s.pismeno = i < 26 ? String.fromCharCode(65 + i) : 'A' + (i - 25); });
  return S.filter(s => s.len > 1);
  function navazuje(a, b) { return V.dot(a.d, b.d) > 0.9999 && Math.abs(V.cross(a.d, V.sub(b.A, a.A))) < 0.5; }
}
function pohledSteny(proj, pi, G, s) {
  const p = proj.patra[pi], H = Math.max(...s.useky.map(u => vyskaSteny(p, u.g.w)));
  const podel = q => V.dot(V.sub(q, s.A), s.d), kolmo = q => V.dot(V.sub(q, s.A), s.n);
  const out = { H, len: s.len, otvory: [], prvky: [], nabytek: [], trasy: [] };
  const steny = new Set(s.useky.map(u => u.g.w.id));
  for (const o of p.otvory) {
    if (!steny.has(o.stena)) continue;
    const x = podel(bodSteny(G.st[o.stena], o.pos, 0));
    out.otvory.push({ o, x0: x - o.sirka / 2, x1: x + o.sirka / 2, z0: o.parapet || 0, z1: (o.parapet || 0) + o.vyska });
  }
  for (const e of p.prvky) {
    if (!PRVKY[e.typ] || !PRVKY[e.typ].stena) continue;
    const k = kolmo(e), x = podel(e);
    if (k < -2 || k > 12 || x < -1 || x > s.len + 1) continue;
    // rohový prvek patří stěně, ke které je zády
    const nr = transformace(0, 0, e.rot || 0)(bod(0, 1));
    if (V.dot(nr, s.n) < 0.7) continue;
    out.prvky.push({ e, x, z: e.z || 0 });
  }
  for (const n of p.nabytek) {
    const T = transformace(n.x, n.y, n.rot || 0), R = obdel(-n.w / 2, -n.h / 2, n.w / 2, n.h / 2).map(T);
    const k = Math.min(...R.map(kolmo)), xs = R.map(podel);
    const x0 = Math.max(0, Math.min(...xs)), x1 = Math.min(s.len, Math.max(...xs));
    if (k < -10 || k > 15 || x1 - x0 < 5) continue;
    out.nabytek.push({ n, x0, x1, z1: n.v || NABYTEK[n.typ].v });
  }
  const tl = Math.max(...s.useky.map(u => u.g.t));
  for (const r of p.rozvody) {
    const def = TYPY_ROZVODU[r.typ]; if (!def || (proj.vrstvy && proj.vrstvy[def.skup] === false)) continue;
    const t = { r, def, vodorovne: [], svisle: [] };
    for (let i = 0; i < r.body.length - 1; i++) {
      const a = r.body[i], b = r.body[i + 1];
      if (V.dist(a, b) < 1 || Math.abs(V.dot(V.norm(V.sub(b, a)), s.d)) < 0.99) continue;
      const k = kolmo(a);
      if (k > 12 || k < -tl) continue;
      const x0 = cl(Math.min(podel(a), podel(b)), 0, s.len), x1 = cl(Math.max(podel(a), podel(b)), 0, s.len);
      if (x1 - x0 > 0.5) t.vodorovne.push([x0, x1]);
    }
    for (const { e } of prvkyTrasy(p, r)) {
      const q = out.prvky.find(x => x.e === e);
      if (q && !r.bezSvislych && Math.abs(q.z - r.z) > 1 && !t.svisle.some(v => v.x === q.x)) t.svisle.push({ x: q.x, z: q.z });
    }
    if (t.vodorovne.length || t.svisle.length) out.trasy.push(t);
  }
  return out;
}
/* Instalační zóny podle ČSN 33 2130 ed. 3 (vodorovné pásy 30 cm, svislé 20 cm). */
function instalacniZony(pohled, pracovniDeska) {
  const { H, len } = pohled, Z = [];
  const vod = (n, z0, z1) => Z.push({ nazev: n, x0: 0, x1: len, z0, z1 });
  vod('ZV-h', H - 45, H - 15); vod('ZV-d', 15, 45);
  if (pracovniDeska) vod('ZV-s', 90, 120);
  const sv = (n, a, b) => { a = Math.max(0, a); b = Math.min(len, b); if (b - a > 3) Z.push({ nazev: n, x0: a, x1: b, z0: 0, z1: H }); };
  sv('ZS-r', 10, 30); sv('ZS-r', len - 30, len - 10);
  for (const x of pohled.otvory) {
    const okno = x.o.typ === 'okno', n = okno ? 'ZS-o' : 'ZS-d';
    sv(n, x.x0 - 30, x.x0 - 10); sv(n, x.x1 + 10, x.x1 + 30);
  }
  return Z;
}

/* ---------- automatické osazení místnosti ---------- */
/* Volné úseky líce (mimo otvory a jejich okolí) jako seznam [od, do]. */
function volneUseky(p, G, s, okraj) {
  const zak = [];
  for (const o of p.otvory) {
    const u = s.useky.find(x => x.g.w.id === o.stena); if (!u) continue;
    const x = V.dot(V.sub(bodSteny(u.g, o.pos, 0), s.A), s.d);
    if (o.typ === 'okno' && (o.parapet || 0) >= 60) continue;       // pod oknem zásuvka být může
    zak.push([x - o.sirka / 2 - 15, x + o.sirka / 2 + 15]);
  }
  zak.sort((a, b) => a[0] - b[0]);
  const out = []; let a = okraj;
  for (const [x0, x1] of zak) { if (x0 > a) out.push([a, x0]); a = Math.max(a, x1); }
  if (s.len - okraj > a) out.push([a, s.len - okraj]);
  return out.filter(u => u[1] - u[0] > 15);
}
function obdelnikNabytku(n) { return obdel(-n.w / 2, -n.h / 2, n.w / 2, n.h / 2).map(transformace(n.x, n.y, n.rot || 0)); }
function vzdOdPoly(q, poly) {
  if (bodVPoly(q, poly)) return 0;
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, projekce(q, poly[i], poly[(i + 1) % poly.length]).d);
  return d;
}
function osadMistnost(proj, pi, klic) {
  const p = proj.patra[pi], G = geometrie(p, pi), m = G.mistnosti.find(x => x.klic === klic);
  if (!m) return [];
  const druh = druhMistnosti(nazevM(m)), S = stranyMistnosti(m), nove = [];
  const ma = t => p.prvky.some(e => t(e) && mistnostPrvku(G, e) === m);
  const vloz = (typ, q, rot, dal) => { const e = Object.assign({ id: noveId('e'), typ, x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100, rot: rot || 0, z: PRVKY[typ].z, okruh: '', popis: '' }, dal || {}); if (PRVKY[typ].delka && !e.delka) e.delka = PRVKY[typ].delka; p.prvky.push(e); nove.push(e); return e; };
  const naStrane = (s, x) => ({ q: V.add(s.A, V.mul(s.d, x)), rot: Math.round(Math.atan2(-s.n.x, s.n.y) * 18000 / Math.PI) / 100 });
  const voda = p.nabytek.filter(n => ['vana', 'sprcha'].includes(n.typ)).map(obdelnikNabytku);
  const mokro = q => voda.some(v => vzdOdPoly(q, v) < 62);
  // svítidlo doprostřed; velká nebo protáhlá místnost dostane dvě a víc
  if (!ma(e => JE_SVETLO[e.typ])) {
    const xs = m.rohy.map(q => q.x), ys = m.rohy.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = x1 - x0, h = y1 - y0, pocet = Math.max(1, Math.round(Math.max(w, h) / 450)), body = [];
    for (let i = 0; i < pocet; i++) { const t = (i + 0.5) / pocet; body.push(w >= h ? bod(x0 + w * t, (y0 + y1) / 2) : bod((x0 + x1) / 2, y0 + h * t)); }
    const ok = body.every(q => bodVPoly(q, m.rohy)) ? body : [stredPopisku(m.rohy)];
    ok.forEach(q => vloz('svetlo', { x: Math.round(q.x), y: Math.round(q.y) }, 0, { z: Math.max(200, p.vyska - 5) }));
  }
  // vypínač na straně kliky, 15 cm od zárubně, uvnitř místnosti (u WC a koupelny obvykle zvenku)
  if (!ma(e => JE_VYPINAC[e.typ])) {
    hledej: for (const s of S) for (const u of s.useky) for (const o of p.otvory) {
      if (o.stena !== u.g.w.id || !['dvere', 'dvere2', 'posuvne', 'pruchod'].includes(o.typ)) continue;
      const x = V.dot(V.sub(bodSteny(u.g, o.pos, 0), s.A), s.d);
      const klika = o.zrcadlo ? -1 : 1;                             // klika je naproti závěsu
      const smer = u.strana === 'L' ? klika : -klika;
      for (const k of [smer, -smer]) {
        const xx = x + k * (o.sirka / 2 + 15), n = naStrane(s, xx);
        if (xx > 5 && xx < s.len - 5 && !mokro(n.q)) { vloz('vypinac', n.q, n.rot); break hledej; }
      }
    }
  }
  if (!ma(e => JE_ZASUVKA[e.typ]) && !['wc', 'venku'].includes(druh)) {
    if (druh === 'koupelna') {
      const um = p.nabytek.find(n => n.typ === 'umyvadlo' && mistnostBodu(G, n) === m);
      let nej = null;
      for (const s of S) for (const [a, b] of volneUseky(p, G, s, 20)) for (let x = a; x <= b; x += 10) {
        const n = naStrane(s, x); if (mokro(n.q)) continue;
        const d = um ? Math.abs(vzdOdPoly(n.q, obdelnikNabytku(um)) - 25) : V.dist(n.q, stredPopisku(m.rohy));
        if (!nej || d < nej.d) nej = { d, n };
      }
      if (nej) vloz('zasuvkaIP', nej.n.q, nej.n.rot, { z: 120 });
    } else {
      const rozestup = ['chodba', 'sklad'].includes(druh) ? 600 : 350, linky = p.nabytek.filter(n => ['linka', 'drez', 'sporak'].includes(n.typ)).map(obdelnikNabytku);
      let max = ['chodba', 'sklad'].includes(druh) ? 1 : 12;
      for (const s of S.slice().sort((a, b) => b.len - a.len)) for (const [a, b] of volneUseky(p, G, s, 30)) {
        if (b - a < 60 || !max) continue;
        const k = Math.max(1, Math.round((b - a) / rozestup));
        for (let i = 0; i < k && max; i++) {
          const x = k === 1 ? (a + b) / 2 : a + (b - a) * i / (k - 1), n = naStrane(s, Math.round(x));
          if (mokro(n.q)) continue;
          vloz(k > 1 || b - a > 200 ? 'zasuvka2' : 'zasuvka', n.q, n.rot, linky.some(l => vzdOdPoly(n.q, l) < 15) ? { z: 110 } : {}); max--;
        }
      }
    }
  }
  if (['chodba', 'loznice'].includes(druh) && !ma(e => e.typ === 'hlasic')) {
    const c = stredPopisku(m.rohy); vloz('hlasic', { x: Math.round(c.x + 40), y: Math.round(c.y) }, 0, { z: Math.max(200, p.vyska - 5) });
  }
  if (['obyvak', 'obyvakkk', 'pokoj', 'loznice'].includes(druh) && !ma(e => e.typ === 'data')) {
    const z = nove.find(e => e.typ === 'zasuvka2');
    if (z) { const T = transformace(z.x, z.y, z.rot), q = [T(bod(16, 0)), T(bod(-16, 0))].find(b => S.some(s => { const x = V.dot(V.sub(b, s.A), s.d); return Math.abs(V.dot(V.sub(b, s.A), s.n)) < 1 && x > 8 && x < s.len - 8; })); if (q) vloz('data', q, z.rot); }
  }
  // otopná tělesa pod okna podle tepelné ztráty
  if (!ma(e => e.typ === 'radiator') && !['venku', 'garaz', 'sklad'].includes(druh) && !(m.zaznam && m.zaznam.podlahovka)) {
    const okna = [];
    for (const s of S) for (const u of s.useky) for (const o of p.otvory) if (o.stena === u.g.w.id && o.typ === 'okno') okna.push({ s, o, x: V.dot(V.sub(bodSteny(u.g, o.pos, 0), s.A), s.d) });
    if (okna.length) {
      const z = ztrataMistnosti(proj, pi, m), naMetr = vykonRadiatoru({ typ: 'radiator', delka: 100 }, z.ti, tepelne(proj));
      for (const w of okna) {
        const L = cl(Math.ceil(z.Q / okna.length / naMetr * 10) * 10, 40, Math.max(40, Math.min(w.o.sirka + 40, 2 * Math.min(w.x, w.s.len - w.x) - 10)));
        const n = naStrane(w.s, w.x); vloz('radiator', n.q, n.rot, { delka: L });
      }
    } else if (druh === 'koupelna') {
      hledejT: for (const s of S.slice().sort((a, b) => b.len - a.len)) for (const [a, b] of volneUseky(p, G, s, 5)) for (let x = a + 27; x <= b - 27; x += 10) {
        const n = naStrane(s, x), R = obdel(-25, 0, 25, 12).map(transformace(n.q.x, n.q.y, n.rot));
        if (p.nabytek.some(k => hloubkaPruniku(R, obdelnikNabytku(k)) > 0) || p.prvky.some(e => e.z < 180 && vzdOdPoly(e, R) < 3)) continue;
        vloz('radiator', n.q, n.rot, { delka: 50 }); break hledejT;
      }
    }
  }
  return nove;
}

/* ---------- tepelné ztráty (zjednodušený obálkový výpočet) ---------- */
const TEPELNE = { te: -12, uStena: 0.25, uOkno: 1.1, uDvere: 1.5, uPodlaha: 0.3, uStrop: 0.2, n: 0.5, tPrivod: 55, tZpatecka: 45, podlaha: true, strop: true };
const tepelne = proj => Object.assign({}, TEPELNE, proj.tepelne || {});
function ztrataMistnosti(proj, pi, m) {
  const T = tepelne(proj), p = proj.patra[pi], ti = teplotaMistnosti(m);
  const out = { ti, stena: 0, okna: 0, podlaha: 0, strop: 0, vetrani: 0, Q: 0, plSten: 0, plOken: 0 };
  if (ti == null) return out;
  const dt = Math.max(0, ti - T.te);
  for (const h of m.hrany) {
    const g = h.g, w = g.w;
    if (g.strana[h.strana === 'L' ? 'R' : 'L'] !== 'ven' || w.vytapeno) continue;
    const H = vyskaSteny(p, w);
    let pl = V.dist(h.strana === 'L' ? g.aL : g.aR, h.strana === 'L' ? g.bL : g.bR) * H / 1e4;
    for (const o of p.otvory) {
      if (o.stena !== w.id) continue;
      const a = o.sirka * Math.min(o.vyska, H) / 1e4;
      pl -= a; out.plOken += a;
      out.okna += a * dt * (['okno', 'balkon'].includes(o.typ) ? T.uOkno : T.uDvere);
    }
    out.plSten += Math.max(0, pl); out.stena += Math.max(0, pl) * T.uStena * dt;
  }
  const A = m.plocha / 1e4;
  if (T.podlaha && pi === 0) out.podlaha = A * T.uPodlaha * Math.max(0, ti - 5);      // zemina ≈ 5 °C
  if (T.strop && pi === proj.patra.length - 1) out.strop = A * T.uStrop * dt;
  out.vetrani = 0.34 * T.n * A * p.vyska / 100 * dt;
  out.Q = out.stena + out.okna + out.podlaha + out.strop + out.vetrani;
  return out;
}
/* Deskové těleso typ 22, výška 600: 1 679 W/m při 75/65/20 (katalog Korado Radik Klasik), exponent 1,33. */
function vykonRadiatoru(e, ti, T) {
  if (e.vykon > 0) return e.vykon;
  const dT = Math.max(0, (T.tPrivod + T.tZpatecka) / 2 - (ti == null ? 20 : ti));
  return (e.delka || 80) / 100 * 1679 * Math.pow(dT / 50, 1.33);
}
function teplo(proj) {
  const T = tepelne(proj), radky = [];
  proj.patra.forEach((p, pi) => {
    const G = geometrie(p, pi);
    for (const m of G.mistnosti.slice().sort((a, b) => a.cislo.localeCompare(b.cislo))) {
      const z = ztrataMistnosti(proj, pi, m);
      const tel = p.prvky.filter(e => e.typ === 'radiator' && mistnostPrvku(G, e) === m);
      let vykon = tel.reduce((s, e) => s + vykonRadiatoru(e, z.ti, T), 0);
      if (m.zaznam && m.zaznam.podlahovka) vykon += m.plocha / 1e4 * 0.85 * (m.zaznam.podlahovkaW || 60);
      radky.push(Object.assign(z, { pi, m, tel, vykon }));
    }
  });
  return { T, radky, Q: radky.reduce((s, r) => s + r.Q, 0), vykon: radky.reduce((s, r) => s + r.vykon, 0) };
}

/* ---------- kontroly návrhu ---------- */
/* Hloubka průniku dvou konvexních mnohoúhelníků (0 = nepřekrývají se), dělicí osy. */
function hloubkaPruniku(A, B) {
  let nej = Infinity;
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const e = V.sub(P[(i + 1) % P.length], P[i]); if (V.len(e) < 1e-6) continue;
    const n = V.norm(V.perp(e));
    const pa = A.map(q => V.dot(q, n)), pb = B.map(q => V.dot(q, n));
    const pr = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
    if (pr <= 0) return 0;
    nej = Math.min(nej, pr);
  }
  return nej;
}
/* Křídla dveří: [poloha závěsu na stěně, směr, šířka]. Široké balkonové dveře jsou dvoukřídlé. */
function kridlaDveri(o) {
  const s0 = o.pos - o.sirka / 2, s1 = o.pos + o.sirka / 2;
  return o.typ === 'dvere2' || (o.typ === 'balkon' && o.sirka >= 140) ? [[s0, 1, o.sirka / 2], [s1, -1, o.sirka / 2]] : [[o.zrcadlo ? s1 : s0, o.zrcadlo ? -1 : 1, o.sirka]];
}
/* Kruhové výseče, které opíšou křídla dveří. */
function vyseceDveri(G, o) {
  const g = G.st[o.stena]; if (!g || !['dvere', 'dvere2', 'balkon'].includes(o.typ)) return [];
  const S = o.strana || 1;
  return kridlaDveri(o).map(([sh, smer, w]) => {
    const H = bodSteny(g, sh, S * g.t / 2), na = V.mul(g.n, S), ve = V.mul(g.d, smer);
    const a0 = Math.atan2(na.y, na.x); let da = Math.atan2(ve.y, ve.x) - a0;
    while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    return [H].concat(oblouk(H, w, a0, a0 + da, 8));
  });
}
const cislaDim = s => { const m = /(?:DN|KG|HT|Ø)\D*(\d+)/i.exec(s || ''); return m ? +m[1] : null; };
function kontrola(proj) {
  const N = [];
  const vic = proj.patra.length > 1;
  const pridej = (u, obor, text, pi, cil, b, okr) => N.push({ okr: okr || '', u, obor, text, pi, cil: cil || null, bod: b || null, patro: vic && proj.patra[pi] ? proj.patra[pi].nazev : '' });
  const maRozvadec = proj.patra.some(p => p.prvky.some(e => e.typ === 'rozvadec'));
  proj.patra.forEach((p, pi) => {
    const G = geometrie(p, pi);
    prepocitejTrasy(p, G);
    const nab = p.nabytek.map(n => ({ n, R: obdelnikNabytku(n), jm: NABYTEK[n.typ].nazev }));
    // --- stavba
    for (const id in G.inc) if (G.stupen[id] === 1 && p.steny.length > 1) {
      const w = G.inc[id][0].g.w; let bl = Infinity;
      for (const k in G.st) if (G.st[k].w !== w) bl = Math.min(bl, projekce(p.uzly[id], G.st[k].A, G.st[k].B).d);
      if (bl < 30) pridej('var', 'Stavba', `Konec stěny nedoléhá na sousední stěnu (mezera ${cz(bl)} cm) – místnost se neuzavře.`, pi, 'uzel:' + id, p.uzly[id]);
    }
    for (const m of G.mistnosti) {
      const jm = m.cislo + ' ' + nazevM(m), dr = druhMistnosti(nazevM(m)), cil = 'mistnost:' + m.klic, A = m.plocha / 1e4;
      const otv = []; for (const h of m.hrany) for (const o of p.otvory) if (o.stena === h.g.w.id && !otv.some(x => x.o === o)) otv.push({ o, h });
      if (!m.zaznam) pridej('tip', 'Stavba', `Místnost ${m.cislo} nemá název.`, pi, cil, m.popis);
      if (!otv.some(x => x.o.typ !== 'okno') && dr !== 'venku') pridej('var', 'Stavba', `${jm}: do místnosti nevedou žádné dveře ani průchod.`, pi, cil, m.popis);
      if (OBYTNE.includes(dr)) {
        const okna = otv.filter(x => ['okno', 'balkon'].includes(x.o.typ)).reduce((s, x) => s + x.o.sirka * x.o.vyska / 1e4, 0);
        if (!okna) pridej('chyba', 'Stavba', `${jm}: obytná místnost nemá okno.`, pi, cil, m.popis);
        else if (okna < A / 10) pridej('tip', 'Stavba', `${jm}: okna mají jen ${cz(100 * okna / A, 0)} % plochy podlahy – pro dobré denní světlo se obvykle počítá aspoň 10–12 %.`, pi, cil, m.popis);
        if (A < 8 && !/pracovn|kancel/.test(bezDia(nazevM(m)))) pridej('var', 'Stavba', `${jm}: ${cz(A, 2)} m² – obytná místnost má mít aspoň 8 m² (vyhláška 146/2024 Sb.).`, pi, cil, m.popis);
        if (p.vyska < 250) pridej('var', 'Stavba', `${jm}: světlá výška ${cz(p.vyska, 0)} cm – v obytné místnosti se požaduje 250 cm, v podkroví 220 cm (vyhláška 146/2024 Sb., § 38).`, pi, cil, m.popis);
      }
    }
    const vys = p.otvory.map(o => ({ o, V: vyseceDveri(G, o) }));
    for (let i = 0; i < vys.length; i++) for (const a of vys[i].V) {
      const g = G.st[vys[i].o.stena], q = bodSteny(g, vys[i].o.pos, 0), cil = 'otvor:' + vys[i].o.id;
      for (let j = i + 1; j < vys.length; j++) if (vys[j].V.some(b => hloubkaPruniku(a, b) > 5)) pridej('tip', 'Stavba', 'Křídla dvou dveří si při otevírání překážejí.', pi, cil, q);
      for (const x of nab) if (!['schody'].includes(x.n.typ) && hloubkaPruniku(a, x.R) > 4) pridej('var', 'Zařízení', `Dveře při otevírání narazí: ${x.jm}.`, pi, cil, q);
    }
    // --- zařízení
    const pod = t => ['stul', 'psaci', 'stulK', 'linka'].includes(t);
    for (let i = 0; i < nab.length; i++) {
      for (let j = i + 1; j < nab.length; j++) {
        const a = nab[i], b = nab[j];
        if ((pod(a.n.typ) && ['zidle', 'drez', 'sporak', 'mycka'].includes(b.n.typ)) || (pod(b.n.typ) && ['zidle', 'drez', 'sporak', 'mycka'].includes(a.n.typ))) continue;
        if (a.n.bezKolize || b.n.bezKolize) continue;
        if (hloubkaPruniku(a.R, b.R) > 3) pridej('var', 'Zařízení', `Překrývá se vybavení: ${a.jm} a ${b.jm}.`, pi, 'nabytek:' + a.n.id, a.n);
      }
      for (const id in G.st) if (!['komin', 'sloup', 'schody'].includes(nab[i].n.typ) && hloubkaPruniku(nab[i].R, [G.st[id].aL, G.st[id].bL, G.st[id].bR, G.st[id].aR]) > 4) { pridej('var', 'Zařízení', `Vybavení zasahuje do stěny: ${nab[i].jm}.`, pi, 'nabytek:' + nab[i].n.id, nab[i].n); break; }
    }
    // --- prvek na stěně nesmí viset v otvoru ani na zárubni
    for (const e of p.prvky) {
      const d = PRVKY[e.typ]; if (!d || !d.stena || ['radiator', 'zaluzie'].includes(e.typ)) continue;
      for (const o of p.otvory) {
        const g = G.st[o.stena]; if (!g) continue;
        const s = V.dot(V.sub(e, g.A), g.d), k = Math.abs(V.dot(V.sub(e, g.A), g.n)), par = o.parapet || 0, od = Math.abs(s - o.pos) - o.sirka / 2;
        if (k > g.t / 2 + 3 || e.z < par - 5 || e.z > par + o.vyska + 5) continue;
        const obor = { elektro: 'Elektro', slabo: 'Elektro', topeni: 'Topení' }[d.kat] || 'Voda a odpad', kde = TYPY_OTVORU[o.typ].nazev.toLowerCase();
        if (od < -0.5) pridej('chyba', obor, `${d.nazev}: umístění vychází do otvoru (${kde}).`, pi, 'prvek:' + e.id, e);
        else if (od < 8) pridej('tip', obor, `${d.nazev}: jen ${cz(Math.max(0, od), 0)} cm od otvoru (${kde}) – na rám nebo zárubeň nezbývá místo, obvyklý odstup je 15 cm.`, pi, 'prvek:' + e.id, e);
      }
    }
    // --- elektro
    const elektro = p.prvky.filter(e => PRVKY[e.typ] && PRVKY[e.typ].kat === 'elektro');
    for (const e of elektro) {
      const cil = 'prvek:' + e.id, jm = PRVKY[e.typ].nazev, m = mistnostPrvku(G, e);
      if (e.typ !== 'rozvadec' && e.typ !== 'krabice' && !e.okruh) pridej('tip', 'Elektro', `${jm} nemá přiřazený okruh.`, pi, cil, e);
      if (JE_ZASUVKA[e.typ] || e.typ === 'zasuvka400' || JE_VYPINAC[e.typ]) for (const x of nab) {
        if (mistnostBodu(G, x.n) !== m) continue;
        const d = vzdOdPoly(e, x.R);
        if (['vana', 'sprcha'].includes(x.n.typ) && d < 60 && e.z < 225) pridej('chyba', 'Elektro', `${jm} je ${cz(d, 0)} cm od vany nebo sprchy – v zónách 0–2 (do 60 cm) být nesmí (ČSN 33 2000-7-701).`, pi, cil, e);
        if (['umyvadlo', 'drez'].includes(x.n.typ) && d < 20 && e.z < 120) pridej('var', 'Elektro', `${jm} je v umývacím prostoru (${cz(d, 0)} cm od obrysu, výška ${cz(e.z, 0)} cm) – posuňte ji aspoň 20 cm do strany, nebo do výšky od 120 cm (ČSN 33 2130).`, pi, cil, e);
      }
    }
    if (elektro.length) for (const m of G.mistnosti) {
      const v = elektro.filter(e => mistnostPrvku(G, e) === m), jm = m.cislo + ' ' + nazevM(m);
      if (druhMistnosti(nazevM(m)) === 'venku') continue;
      if (!v.some(e => JE_SVETLO[e.typ])) pridej('tip', 'Elektro', `${jm}: chybí svítidlo.`, pi, 'mistnost:' + m.klic, m.popis);
      else if (!v.some(e => JE_VYPINAC[e.typ])) {
        const ozn = new Set(v.filter(e => JE_SVETLO[e.typ]).map(e => e.okruh).filter(Boolean));
        const vedle = elektro.some(e => JE_VYPINAC[e.typ] && ozn.has(e.okruh));
        pridej(vedle ? 'tip' : 'var', 'Elektro', `${jm}: svítidlo tu nemá vypínač${vedle ? ' (je na okruhu v jiné místnosti – ověřte)' : ''}.`, pi, 'mistnost:' + m.klic, m.popis);
      }
    }
    // --- voda a odpad
    const zdroj = t => p.prvky.some(e => t.includes(e.typ));
    for (const r of p.rozvody) {
      const def = TYPY_ROZVODU[r.typ], b = r.body[Math.floor(r.body.length / 2)], cil = 'rozvod:' + r.id;
      if (r.typ === 'odpad') {
        const L = delkaTrasy(p, r).plan / 100, dn = cislaDim(r.dim), kolen = pocetKolen(r.body), sklon = r.sklon || 3;
        const wc = p.nabytek.some(n => n.typ === 'wc' && [r.body[0], r.body[r.body.length - 1]].some(q => vzdOdPoly(q, obdelnikNabytku(n)) < 25 && !p.prvky.some(e => e.typ === 'stoupacka' && V.dist(e, q) < 3)));
        if (wc && dn && dn < 100) pridej('chyba', 'Voda a odpad', `Odpad od WC má DN ${dn} – WC se připojuje potrubím DN 100 (110).`, pi, cil, b);
        if (L > 4) pridej('var', 'Voda a odpad', `Připojovací potrubí odpadu má ${cz(L)} m – nevětrané se navrhuje do 4 m (s čisticí tvarovkou do 6 m). Přidejte odvětrání nebo stoupačku blíž.`, pi, cil, b);
        if (sklon < (dn >= 100 ? 2 : 3)) pridej('var', 'Voda a odpad', `Sklon odpadu ${cz(sklon)} % je malý – připojovací potrubí má mít aspoň 3 % (DN 100 a 125 aspoň 2 %).`, pi, cil, b);
        if (kolen > 3) pridej('tip', 'Voda a odpad', `Odpad má ${kolen} lomů – nevětrané připojovací potrubí má mít nejvýš 3 kolena nad 67°, u WC jedno.`, pi, cil, b);
      }
      if (def && def.skup === 'elektro' && !okruhTrasy(p, r)) pridej('tip', 'Elektro', `Trasa ${def.nazev} nepatří k žádnému okruhu.`, pi, cil, b);
    }
    if (zdroj(['odpadP', 'vpust']) && !proj.patra.some(q => q.prvky.some(e => e.typ === 'stoupacka'))) pridej('var', 'Voda a odpad', 'Odpad nemá kam téct – chybí stoupačka.', pi);
    if (zdroj(['vytokTV']) && p.prvky.filter(e => e.typ === 'vodomer').length < 2 && !proj.patra.some(q => q.prvky.some(e => ['kotel', 'zasobnik'].includes(e.typ)))) pridej('tip', 'Voda a odpad', 'Výtoky teplé vody nemají zdroj (zásobník nebo kotel).', pi);
    for (const x of nab) {
      if (!['wc', 'umyvadlo', 'vana', 'sprcha', 'drez', 'pracka', 'mycka'].includes(x.n.typ) || !p.prvky.some(e => ['voda', 'odpad'].includes((PRVKY[e.typ] || {}).kat))) continue;
      const blizko = t => p.prvky.some(e => t.includes(e.typ) && vzdOdPoly(e, x.R) < 45);
      if (!blizko(['odpadP', 'vpust', 'stoupacka'])) pridej('tip', 'Voda a odpad', `${x.jm}: v okolí není připojení odpadu.`, pi, 'nabytek:' + x.n.id, x.n);
      if (!blizko(['vytokSV'])) pridej('tip', 'Voda a odpad', `${x.jm}: v okolí není výtok studené vody.`, pi, 'nabytek:' + x.n.id, x.n);
    }
  });
  // --- okruhy
  const O = okruhy(proj), stejne = new Map();
  if (O.seznam.length && !maRozvadec) pridej('var', 'Elektro', 'V projektu není rozvaděč – délky okruhů a úbytek napětí nejde spočítat.', 0);
  for (const o of O.seznam) {
    const x = o.prvky[0] || o.trasy[0], pi = x ? x.pi : 0, cil = o.prvky[0] ? 'prvek:' + o.prvky[0].e.id : o.trasy[0] ? 'rozvod:' + o.trasy[0].r.id : null, b = o.prvky[0] ? o.prvky[0].e : null;
    if (o.vyvody && o.svetla) pridej('tip', 'Elektro', `Okruh ${o.ozn} míchá zásuvky a světla.`, pi, cil, b);
    if (o.rozbor) for (const k of o.rozbor.body) if (k.u === 'chyba' || k.u === 'var') { const q = stejne.get(k.t) || { u: k.u, ozn: [], pi, cil, b }; q.ozn.push(o.ozn); stejne.set(k.t, q); }
  }
  // stejný nález u více okruhů se hlásí jednou
  for (const [t, q] of stejne) pridej(q.u, 'Elektro', t, q.pi, q.cil, q.b, q.ozn.join(', '));
  const bez = O.seznam.filter(o => maRozvadec && o.nepripojene.length);
  if (bez.length > 3) pridej('tip', 'Elektro', `Bez úplného propojení s rozvaděčem: ${bez.map(o => o.ozn).join(', ')}. Trasy doplní Automaticky → propojit okruhy.`, bez[0].nepripojene[0].pi, 'prvek:' + bez[0].nepripojene[0].e.id, bez[0].nepripojene[0].e);
  else for (const o of bez) pridej('tip', 'Elektro', `Okruh ${o.ozn}: ${o.nepripojene.length} z ${o.prvky.length} prvků není propojeno s rozvaděčem.`, o.nepripojene[0].pi, 'prvek:' + o.nepripojene[0].e.id, o.nepripojene[0].e);
  // --- topení
  const T = teplo(proj);
  if (T.radky.some(r => r.vykon > 0)) for (const r of T.radky) {
    if (r.Q < 50 || ['venku', 'garaz', 'sklad', 'chodba', 'wc'].includes(druhMistnosti(nazevM(r.m)))) continue;
    const jm = r.m.cislo + ' ' + nazevM(r.m);
    if (!r.vykon) pridej('tip', 'Topení', `${jm}: ztráta asi ${Math.round(r.Q)} W, ale není tu otopné těleso.`, r.pi, 'mistnost:' + r.m.klic, r.m.popis);
    else if (r.vykon < r.Q * 0.95) pridej('var', 'Topení', `${jm}: tělesa dají asi ${Math.round(r.vykon)} W, ztráta je asi ${Math.round(r.Q)} W.`, r.pi, 'mistnost:' + r.m.klic, r.m.popis);
  }
  const vaha = { chyba: 0, var: 1, tip: 2 };
  return N.sort((a, b) => vaha[a.u] - vaha[b.u]);
}

const api = { preloz, bezDia, druhMistnosti, teplotaMistnosti, mistnostPrvku, mistnostBodu, nazevM, prvkyTrasy, delkaTrasy, okruhTrasy, okruhy, noveOznaceni, navrhniOkruhy,
  propojOkruh, propojSit, PROPOJENI, vyskaVedeni, stranyMistnosti, pohledSteny, instalacniZony, osadMistnost, TEPELNE, tepelne, ztrataMistnosti, vykonRadiatoru, teplo,
  pocetKolen, kridlaDveri, hloubkaPruniku, vyseceDveri, obdelnikNabytku, vzdOdPoly, kontrola, JE_ZASUVKA, JE_SVETLO, JE_VYPINAC, plochaPoly };
if (uzel) module.exports = api; else window.PUDVYPOCTY = api;
})();
