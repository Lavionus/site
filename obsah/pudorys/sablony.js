/* Půdorys a rozvody – vzorové projekty (šablony) bez DOM. Rozměry v cm, stěny v osách. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined';
const J = uzel ? require('./jadro.js') : window.PUDJADRO;
const W = uzel ? require('./vypocty.js') : window.PUDVYPOCTY;
const { V, projekce, geometrie, noveId, novyProjekt, novePatro, pridejStenu, normalizuj, bodSteny, bodVPoly, TYPY_ROZVODU, TYPY_OTVORU, TYPY_STEN, PRVKY, NABYTEK } = J;

/* Okruhy, trasy elektro a dat, topení – vše podle osazených prvků. */
function dokonciRozvody(x, pi, site) {
  const p = x.patra[pi];
  W.navrhniOkruhy(x, pi);
  for (const o of [...new Set(p.prvky.map(e => e.okruh).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'cs', { numeric: true }))) W.propojOkruh(x, pi, o);
  for (const s of site || ['slabo']) W.propojSit(x, pi, s);
}

/* ============================================================
   Ukázkový projekt – byt 3+kk
   ============================================================ */
function otvorNa(p, bodS, typ, sirka, vyska, parapet, smerem) {
  const G = geometrie(p, 0);
  for (const id in G.st) {
    const g = G.st[id];
    const pr = projekce(bodS, g.A, g.B);
    if (pr.d < 1 && pr.t > 0 && pr.t < 1) {
      const strana = smerem ? (V.dot(V.sub(smerem, g.A), g.n) >= 0 ? 1 : -1) : 1;
      p.otvory.push({ id: noveId('o'), stena: id, typ, pos: pr.t * g.len, sirka, vyska, parapet, strana, zrcadlo: false });
      return;
    }
  }
}
function vzorovyProjekt() {
  const x = novyProjekt();
  x.nazev = 'Byt 3+kk';
  const p = x.patra[0];
  p.nazev = '1. NP'; p.vyska = 280;
  const S = (a, b, typ, tl) => pridejStenu(p, a, b, { typ, tl });
  S({ x: 0, y: 0 }, { x: 1200, y: 0 }, 'obvodova', 44);
  S({ x: 1200, y: 0 }, { x: 1200, y: 900 }, 'obvodova', 44);
  S({ x: 1200, y: 900 }, { x: 0, y: 900 }, 'obvodova', 44);
  S({ x: 0, y: 900 }, { x: 0, y: 0 }, 'obvodova', 44);
  S({ x: 700, y: 0 }, { x: 700, y: 900 }, 'nosna', 25);
  S({ x: 0, y: 600 }, { x: 700, y: 600 }, 'pricka', 12.5);
  S({ x: 400, y: 600 }, { x: 400, y: 900 }, 'pricka', 12.5);
  S({ x: 700, y: 480 }, { x: 1200, y: 480 }, 'pricka', 12.5);
  S({ x: 950, y: 480 }, { x: 950, y: 900 }, 'pricka', 12.5);
  // okna
  otvorNa(p, { x: 170, y: 0 }, 'okno', 150, 150, 90);
  otvorNa(p, { x: 480, y: 0 }, 'balkon', 90, 220, 0, { x: 480, y: 100 });
  otvorNa(p, { x: 950, y: 0 }, 'okno', 150, 150, 90);
  otvorNa(p, { x: 0, y: 330 }, 'okno', 120, 150, 90);
  otvorNa(p, { x: 200, y: 900 }, 'okno', 120, 150, 90);
  otvorNa(p, { x: 550, y: 900 }, 'okno', 120, 150, 90);
  otvorNa(p, { x: 1200, y: 240 }, 'okno', 120, 150, 90);
  otvorNa(p, { x: 1200, y: 700 }, 'okno', 60, 60, 150);
  // dveře
  otvorNa(p, { x: 830, y: 900 }, 'dvere', 100, 210, 0, { x: 830, y: 800 });
  otvorNa(p, { x: 700, y: 540 }, 'dvere', 90, 197, 0, { x: 650, y: 540 }); p.otvory[p.otvory.length - 1].zrcadlo = true;
  otvorNa(p, { x: 700, y: 690 }, 'dvere', 80, 197, 0, { x: 650, y: 690 });
  otvorNa(p, { x: 790, y: 480 }, 'dvere', 80, 197, 0, { x: 790, y: 400 });
  otvorNa(p, { x: 950, y: 580 }, 'dvere', 80, 197, 0, { x: 1000, y: 580 });
  otvorNa(p, { x: 300, y: 600 }, 'dvere', 80, 197, 0, { x: 300, y: 700 });
  const M = (x0, y0, nazev, podlaha) => p.mistnosti.push({ id: noveId('m'), x: x0, y: y0, nazev, podlaha });
  M(360, 330, 'Obývací pokoj + kk', 'dřevo');
  M(950, 250, 'Ložnice', 'laminát');
  M(200, 760, 'Pokoj', 'laminát');
  M(550, 760, 'Pracovna', 'laminát');
  M(830, 640, 'Předsíň', 'dlažba');
  M(1080, 640, 'Koupelna', 'dlažba');
  const N = (typ, xx, yy, rot) => p.nabytek.push({ id: noveId('n'), typ, x: xx, y: yy, rot, w: NABYTEK[typ].w, h: NABYTEK[typ].h });
  N('linka', 52, 450, -90); N('lednice', 54.5, 230, -90);
  N('stul', 250, 180, 0); N('zidle', 215, 115, 180); N('zidle', 285, 115, 180); N('zidle', 215, 245, 0); N('zidle', 285, 245, 0);
  N('gauc', 470, 450, 180); N('komoda', 470, 300, 0);
  N('postel2', 1073, 250, 90); N('skrin', 1010, 443.75, 180);
  N('vana', 1093, 840.5, 180); N('umyvadlo', 978.75, 700, -90); N('wc', 1110, 518.75, 0); N('pracka', 1148, 640, 90);
  N('postel1', 124.5, 760, -90); N('psaci', 250, 843, 180);
  N('psaci', 550, 843, 180); N('skrin', 436.25, 700, -90);
  N('komoda', 735, 800, -90);
  const E = (typ, xx, yy, rot, okruh) => p.prvky.push({ id: noveId('e'), typ, x: xx, y: yy, rot, z: PRVKY[typ].z, okruh: okruh || '', popis: '' });
  E('zasuvka2', 22, 380, -90, 'Z1'); E('zasuvka2', 22, 520, -90, 'Z1'); E('zasuvka400', 22, 450, -90, 'S1');
  E('zasuvka', 150, 593.75, 180, 'Z2'); E('zasuvka2', 560, 593.75, 180, 'Z2'); E('tvz', 470, 593.75, 180); E('data', 520, 593.75, 180);
  E('vypinac', 687.5, 480, 90, 'L1'); E('svetlo', 355, 300, 0, 'L1'); E('svetlo', 150, 450, 0, 'L1');
  E('svetlo', 945, 248, 0, 'L2'); E('vypinac', 845, 473.75, 180, 'L2'); E('zasuvka', 1178, 380, 90, 'Z3'); E('zasuvka', 740, 22, 0, 'Z3');
  E('svetlo', 828, 682, 0, 'L3'); E('vypinac', 712.5, 610, -90, 'L3'); E('rozvadec', 943.75, 800, 90); E('hlasic', 828, 560, 0);
  E('svetlo', 1067, 640, 0, 'L3'); E('zasuvkaIP', 956.25, 650, -90, 'Z4');
  E('vytokSV', 956.25, 685, -90); E('vytokTV', 956.25, 715, -90); E('odpadP', 956.25, 700, -90);
  E('vytokSV', 1150, 878, 180); E('vytokTV', 1170, 878, 180); E('vpust', 1000, 620, 0); E('stoupacka', 1163, 505, 0);
  E('vodomer', 908, 878, 180); E('uzaver', 890, 878, 180);
  E('radiator', 170, 22, 0); E('radiator', 950, 22, 0); E('radiator', 200, 878, 180); E('radiator', 550, 878, 180);
  E('svetlo', 200, 760, 0, 'L4'); E('svetlo', 550, 760, 0, 'L4'); E('zasuvka2', 22, 700, -90, 'Z5'); E('zasuvka2', 687.5, 820, 90, 'Z5'); E('data', 687.5, 850, 90);
  E('vypinac', 243, 606.25, 0, 'L4'); E('vypinac', 687.5, 745, 90, 'L4'); E('vypinac', 943.75, 640, 90, 'L3');
  E('vytokSV', 1137, 486.25, 0); E('vytokSV', 1178, 655, 90); E('odpadP', 1178, 640, 90); E('odpadP', 1140, 878, 180);
  E('vodomer', 928, 878, 180);
  p.prvky.push({ id: noveId('e'), typ: 'radiator', x: 1178, y: 760, rot: 90, z: 15, okruh: '', popis: '', delka: 50 });
  for (const e of p.prvky) if (e.typ === 'radiator' && e.y < 100 && e.x < 700) e.delka = 130;
  const R = (typ, body, popis) => p.rozvody.push({ id: noveId('r'), typ, body: body.map(([xx, yy]) => ({ x: xx, y: yy })), z: TYPY_ROZVODU[typ].z, dim: TYPY_ROZVODU[typ].dim, popis: popis || '', navic: 0 });
  R('sv', [[908, 868], [966, 868], [966, 685]], 'SV');
  R('sv', [[966, 868], [1150, 868]]);
  R('tv', [[928, 858], [976, 858], [976, 715]], 'TV');
  R('tv', [[976, 858], [1170, 858], [1170, 868]]);
  R('odpad', [[966, 700], [1000, 700], [1000, 505], [1163, 505]], 'HT 50');
  R('odpad', [[1000, 620], [1000, 700]]);
  R('odpad', [[1163, 505], [1163, 640], [1178, 640]]);
  R('odpad', [[1163, 640], [1163, 862], [1140, 862], [1140, 878]]);
  R('sv', [[1150, 868], [1188, 868], [1188, 655], [1178, 655]]);
  R('sv', [[966, 685], [966, 480], [1137, 480], [1137, 486.25]]);
  normalizuj(p);
  x.tepelne = { podlaha: false, strop: false };        // byt mezi vytápěnými byty
  dokonciRozvody(x, 0);
  return x;
}


/* ---------- stručný zápis šablon ----------
   steny: [x1, y1, x2, y2, typ]; otvory: [x, y, typ, šířka, [bod, kam se otevírá], závěs na druhé straně];
   mistnosti: [x, y, název, podlaha]; nabytek: [typ, x, y, natočení|null] – null = zády k nejbližší stěně místnosti;
   prvky: [typ, x, y] – prvek ke stěně se přilepí sám. */
function kNejblizsiStene(G, q, m) {
  let nej = null;
  for (const s of W.stranyMistnosti(m)) {
    const pr = projekce(q, s.A, s.B);
    if (!nej || pr.d < nej.d) nej = { d: pr.d, F: pr.p, n: s.n };
  }
  return nej && { F: nej.F, n: nej.n, rot: Math.round(Math.atan2(-nej.n.x, nej.n.y) * 18000 / Math.PI) / 100 };
}
function postavPatro(x, pi, z) {
  const p = x.patra[pi];
  for (const [x1, y1, x2, y2, typ] of z.steny) pridejStenu(p, { x: x1, y: y1 }, { x: x2, y: y2 }, { typ, tl: TYPY_STEN[typ].tl });
  for (const [ox, oy, typ, sirka, sm, zrc, vyska, parapet] of z.otvory) {
    const d = TYPY_OTVORU[typ];
    otvorNa(p, { x: ox, y: oy }, typ, sirka || d.sirka, vyska || d.vyska, parapet == null ? d.parapet : parapet, sm && { x: sm[0], y: sm[1] });
    if (zrc) p.otvory[p.otvory.length - 1].zrcadlo = true;
  }
  for (const [mx, my, nazev, podlaha] of z.mistnosti) p.mistnosti.push({ id: noveId('m'), x: mx, y: my, nazev, podlaha });
  const G = geometrie(p, pi);
  const vM = q => G.mistnosti.find(m => bodVPoly(q, m.uzly));
  for (const [typ, nx, ny, rot] of z.nabytek || []) {
    const d = NABYTEK[typ], n = { id: noveId('n'), typ, x: nx, y: ny, rot: rot || 0, w: d.w, h: d.h };
    if (rot == null) { const k = kNejblizsiStene(G, n, vM(n)), c = V.add(k.F, V.mul(k.n, d.h / 2)); n.x = c.x; n.y = c.y; n.rot = k.rot; }
    p.nabytek.push(n);
  }
  for (const [typ, ex, ey, okruh] of z.prvky || []) {
    const e = { id: noveId('e'), typ, x: ex, y: ey, rot: 0, z: PRVKY[typ].z, okruh: okruh || '', popis: '' };
    if (PRVKY[typ].stena) { const k = kNejblizsiStene(G, e, vM(e)); e.x = k.F.x; e.y = k.F.y; e.rot = k.rot; }
    p.prvky.push(e);
  }
  for (const m of geometrie(p, pi).mistnosti.slice().sort((a, b) => a.cislo.localeCompare(b.cislo))) W.osadMistnost(x, pi, m.klic);
}
const obvod = (w, h) => [[0, 0, w, 0, 'obvodova'], [w, 0, w, h, 'obvodova'], [w, h, 0, h, 'obvodova'], [0, h, 0, 0, 'obvodova']];
function projekt(nazev, patra, dal) {
  const x = novyProjekt();
  x.nazev = nazev; x.patra = [];
  patra.forEach((z, i) => { const p = novePatro(z.nazev || (i + 1) + '. NP', i * 280); p.vyska = z.vyska || 260; p.uroven = i * 280; x.patra.push(p); });
  Object.assign(x, dal || {});
  patra.forEach((z, i) => postavPatro(x, i, z));
  patra.forEach((z, i) => dokonciRozvody(x, i, z.site));
  return x;
}
const BYT = { tepelne: { podlaha: false, strop: false } };
const VODA = ['slabo', 'sv', 'tv', 'odpad', 'top_p', 'top_z'];

const SABLONY = [
  { id: 'prazdny', nazev: 'Prázdný projekt', popis: 'Čistá plocha', udelej: () => novyProjekt() },
  { id: 'byt1', nazev: 'Byt 1+kk', popis: '34 m², koupelna, předsíň', udelej: () => projekt('Byt 1+kk', [{
    steny: [...obvod(700, 580), [0, 340, 430, 340, 'pricka'], [250, 340, 250, 580, 'pricka'], [430, 340, 430, 580, 'pricka']],
    otvory: [[170, 0, 'okno', 150], [540, 0, 'balkon', 90, [540, 80]], [700, 230, 'okno', 120], [340, 580, 'dvere', 90, [340, 500]], [250, 410, 'dvere', 70, [300, 410], true], [375, 340, 'dvere', 80, [375, 280]]],
    mistnosti: [[300, 170, 'Obývací pokoj + kk', 'vinyl'], [125, 460, 'Koupelna', 'dlažba'], [340, 500, 'Předsíň', 'dlažba']],
    nabytek: [['linka', 143, 310, null], ['lednice', 295, 310, null], ['stulK', 570, 250, 0], ['zidle', 570, 178, 180], ['zidle', 570, 322, 0], ['gauc', 560, 540, null], ['komoda', 330, 40, null], ['postel1', 60, 150, null],
      ['sprcha', 70, 535, null], ['wc', 100, 370, null], ['umyvadlo', 190, 370, null]],
    prvky: [['rozvadec', 270, 480], ['zasuvka400', 200, 320], ['zasuvkaIP', 50, 320], ['stoupacka', 40, 365], ['odpadP', 100, 350], ['odpadP', 190, 350], ['vpust', 40, 510], ['odpadP', 100, 330], ['vytokSV', 78, 350], ['vytokSV', 175, 350], ['vytokTV', 205, 350], ['vytokSV', 24, 560], ['vytokTV', 24, 545], ['vytokSV', 85, 330], ['vytokTV', 115, 330], ['uzaver', 24, 410], ['zasobnik', 230, 540]],
    site: ['slabo', 'sv', 'tv', 'odpad'] }], BYT) },
  { id: 'byt2', nazev: 'Byt 2+kk', popis: '55 m², ložnice, šatna', udelej: () => projekt('Byt 2+kk', [{
    steny: [...obvod(900, 720), [0, 430, 900, 430, 'nosna'], [530, 0, 530, 430, 'pricka'], [250, 430, 250, 720, 'pricka'], [640, 430, 640, 720, 'pricka']],
    otvory: [[150, 0, 'okno', 150], [400, 0, 'balkon', 90, [400, 80]], [715, 0, 'okno', 150], [0, 580, 'okno', 60, null, false, 60, 150], [900, 580, 'okno', 60, null, false, 60, 150],
      [450, 720, 'dvere', 90, [450, 650]], [360, 430, 'dvere', 80, [360, 380]], [580, 430, 'dvere', 80, [580, 380], true], [250, 500, 'dvere', 70, [300, 500]], [640, 600, 'dvere', 70, [700, 600]]],
    mistnosti: [[240, 220, 'Obývací pokoj + kk', 'vinyl'], [715, 200, 'Ložnice', 'laminát'], [125, 600, 'Koupelna', 'dlažba'], [450, 560, 'Předsíň', 'dlažba'], [770, 520, 'Šatna', 'laminát']],
    nabytek: [['linka', 140, 400, null], ['lednice', 40, 300, null], ['stul', 150, 200, 0], ['zidle', 115, 135, 180], ['zidle', 185, 135, 180], ['zidle', 115, 265, 0], ['zidle', 185, 265, 0], ['gauc', 510, 240, null], ['komoda', 310, 210, 90],
      ['postel2', 870, 215, null], ['skrin', 610, 40, null], ['vana', 110, 690, null], ['umyvadlo', 40, 490, null], ['wc', 110, 450, null], ['pracka', 190, 465, null], ['skrin', 720, 700, null], ['skrin', 800, 450, null]],
    prvky: [['rozvadec', 270, 660], ['zasuvka400', 180, 410], ['zasuvkaIP', 50, 410], ['stoupacka', 60, 450], ['odpadP', 100, 410], ['vytokSV', 85, 410], ['vytokTV', 115, 410], ['odpadP', 110, 445], ['odpadP', 30, 495], ['odpadP', 30, 672], ['odpadP', 190, 445], ['vytokSV', 85, 445], ['vytokSV', 30, 480], ['vytokTV', 30, 510], ['vytokSV', 30, 680], ['vytokTV', 30, 660], ['vytokSV', 175, 445], ['uzaver', 230, 560], ['zasobnik', 230, 675]],
    site: ['slabo', 'sv', 'tv', 'odpad'] }], BYT) },
  { id: 'byt3', nazev: 'Byt 3+kk', popis: '95 m², ukázka se všemi rozvody', udelej: () => vzorovyProjekt() },
  { id: 'bungalov', nazev: 'Bungalov 4+kk', popis: '108 m², technická místnost, topení', udelej: () => projekt('Bungalov 4+kk', [{
    steny: [...obvod(1400, 900), [0, 520, 1400, 520, 'nosna'], [620, 0, 620, 900, 'nosna'], [620, 400, 1400, 400, 'pricka'], [1000, 0, 1000, 400, 'pricka'], [1000, 520, 1000, 900, 'pricka'], [750, 520, 750, 900, 'pricka'], [400, 520, 400, 900, 'pricka']],
    otvory: [[190, 0, 'okno', 180], [450, 0, 'balkon', 160, [450, 80]], [0, 260, 'okno', 150], [810, 0, 'okno', 150], [1200, 0, 'okno', 150], [1400, 700, 'okno', 150], [880, 900, 'okno', 90, null, false, 90, 120], [685, 900, 'okno', 50, null, false, 60, 150], [0, 700, 'okno', 90, null, false, 90, 120],
      [510, 900, 'dvere', 100, [510, 800]], [510, 520, 'dvere', 90, [510, 440]], [400, 640, 'dvere', 80, [350, 640]], [620, 460, 'pruchod', 80], [690, 520, 'dvere', 70, [690, 480]], [880, 520, 'dvere', 80, [880, 600]], [1100, 520, 'dvere', 80, [1100, 600]], [900, 400, 'dvere', 80, [900, 340]], [1100, 400, 'dvere', 80, [1100, 340]]],
    mistnosti: [[320, 220, 'Obývací pokoj + kk', 'vinyl'], [800, 200, 'Ložnice', 'laminát'], [1200, 200, 'Dětský pokoj', 'laminát'], [1200, 740, 'Pracovna', 'laminát'], [1000, 460, 'Chodba', 'dlažba'], [510, 720, 'Zádveří', 'dlažba'], [200, 720, 'Technická místnost', 'dlažba'], [685, 720, 'WC', 'dlažba'], [880, 740, 'Koupelna', 'dlažba']],
    nabytek: [['linka', 200, 490, null], ['lednice', 360, 490, null], ['stul', 170, 260, 0], ['zidle', 135, 195, 180], ['zidle', 205, 195, 180], ['zidle', 135, 325, 0], ['zidle', 205, 325, 0], ['gauc', 470, 330, 180], ['komoda', 480, 200, 0], ['postel2', 740, 200, null], ['skrin', 960, 120, null], ['postel1', 1360, 200, null], ['psaci', 1180, 40, null], ['skrin', 1030, 160, null], ['psaci', 1180, 870, null], ['skrin', 1030, 800, null], ['vana', 850, 860, null], ['umyvadlo', 780, 690, null], ['wc', 685, 870, null], ['pracka', 60, 880, null], ['skrin', 600, 640, null]],
    prvky: [['rozvadec', 380, 740], ['kotel', 150, 540], ['zasobnik', 260, 540], ['zasuvka400', 240, 500], ['zasuvkaIP', 140, 500], ['zasuvka', 110, 880], ['vodomer', 30, 570], ['stoupacka', 730, 720], ['odpadP', 670, 880], ['vytokSV', 710, 880], ['odpadP', 770, 690], ['vytokSV', 770, 675], ['vytokTV', 770, 705], ['odpadP', 770, 830], ['vytokSV', 770, 850], ['vytokTV', 770, 865], ['vytokSV', 60, 880], ['stoupacka', 40, 630], ['odpadP', 40, 880], ['odpadP', 180, 500], ['vytokSV', 165, 500], ['vytokTV', 195, 500]],
    site: VODA }]) },
  { id: 'patrovy', nazev: 'Dům s patrem', popis: '2 podlaží, 140 m²', udelej: () => projekt('Dům s patrem', [{
    steny: [...obvod(900, 900), [0, 480, 900, 480, 'nosna'], [280, 480, 280, 900, 'pricka'], [460, 480, 460, 900, 'pricka']],
    otvory: [[200, 0, 'okno', 180], [600, 0, 'balkon', 180, [600, 80]], [900, 240, 'okno', 150], [0, 240, 'okno', 150], [140, 900, 'dvere', 100, [140, 800]], [140, 480, 'dvere', 80, [140, 420]], [280, 780, 'dvere', 70, [230, 780]], [620, 480, 'dvere', 90, [620, 420]], [370, 900, 'okno', 60, null, false, 60, 150], [640, 900, 'okno', 90]],
    mistnosti: [[330, 230, 'Obývací pokoj + kk', 'vinyl'], [140, 680, 'Zádveří', 'dlažba'], [370, 640, 'WC a technická místnost', 'dlažba'], [600, 680, 'Chodba se schody', 'dlažba']],
    nabytek: [['linka', 350, 450, null], ['lednice', 510, 450, null], ['stul', 170, 220, 0], ['zidle', 135, 155, 180], ['zidle', 205, 155, 180], ['zidle', 135, 285, 0], ['zidle', 205, 285, 0], ['gauc', 860, 240, null], ['komoda', 560, 240, 90], ['wc', 370, 505, null], ['umyvadlo', 440, 620, null], ['schody', 825, 700, 0]],
    prvky: [['rozvadec', 295, 700], ['zasuvka400', 390, 460], ['zasuvkaIP', 290, 460], ['kotel', 440, 760], ['vodomer', 420, 870], ['stoupacka', 300, 510], ['odpadP', 370, 495], ['vytokSV', 345, 495], ['odpadP', 445, 620], ['vytokSV', 445, 605], ['vytokTV', 445, 635]],
    site: VODA }, {
    steny: [...obvod(900, 900), [0, 480, 900, 480, 'nosna'], [450, 0, 450, 480, 'pricka'], [280, 480, 280, 900, 'pricka']],
    otvory: [[220, 0, 'okno', 150], [670, 0, 'okno', 150], [900, 240, 'okno', 120], [0, 240, 'okno', 120], [0, 700, 'okno', 90, null, false, 90, 120], [640, 900, 'okno', 90], [370, 480, 'dvere', 80, [370, 420]], [560, 480, 'dvere', 80, [560, 420]], [280, 800, 'dvere', 80, [230, 800]]],
    mistnosti: [[220, 230, 'Ložnice', 'laminát'], [670, 230, 'Dětský pokoj', 'laminát'], [140, 640, 'Koupelna', 'dlažba'], [560, 680, 'Chodba', 'laminát']],
    nabytek: [['postel2', 40, 240, null], ['skrin', 430, 170, null], ['postel1', 860, 360, null], ['psaci', 670, 40, null], ['skrin', 475, 150, null], ['vana', 130, 510, null], ['umyvadlo', 260, 700, null], ['wc', 260, 620, null], ['schody', 825, 700, 0]],
    prvky: [['uzaver', 260, 560], ['stoupacka', 260, 510], ['odpadP', 270, 620], ['vytokSV', 270, 592], ['odpadP', 270, 700], ['vytokSV', 270, 685], ['vytokTV', 270, 715], ['odpadP', 215, 500], ['vytokSV', 180, 500], ['vytokTV', 195, 500]],
    site: ['slabo', 'sv', 'odpad'] }]) },
  { id: 'kancelar', nazev: 'Kanceláře', popis: 'Open space, zasedačka, kuchyňka', udelej: () => projekt('Kanceláře', [{ vyska: 300,
    steny: [...obvod(1200, 760), [0, 480, 1200, 480, 'sadrokarton'], [760, 0, 760, 480, 'sadrokarton'], [300, 480, 300, 760, 'pricka'], [480, 480, 480, 760, 'pricka'], [900, 480, 900, 760, 'pricka']],
    otvory: [[200, 0, 'okno', 200], [540, 0, 'okno', 200], [980, 0, 'okno', 200], [1200, 240, 'okno', 150], [0, 240, 'okno', 150], [690, 760, 'dvere2', 145, [690, 700]], [620, 480, 'dvere', 90, [620, 420]], [820, 480, 'dvere', 90, [820, 420]], [480, 580, 'dvere', 80, [420, 580]], [900, 600, 'dvere', 80, [960, 600]], [300, 680, 'dvere', 70, [250, 680], true], [1200, 620, 'okno', 90]],
    mistnosti: [[380, 240, 'Kancelář – open space', 'koberec'], [980, 240, 'Zasedací místnost', 'koberec'], [150, 600, 'WC', 'dlažba'], [390, 640, 'Předsíň WC', 'dlažba'], [690, 580, 'Chodba', 'dlažba'], [1050, 600, 'Kuchyňka', 'dlažba']],
    nabytek: [['psaci', 150, 60, null], ['psaci', 330, 60, null], ['psaci', 540, 60, null], ['psaci', 150, 450, null], ['psaci', 330, 450, null], ['stul', 980, 240, 0], ['zidle', 945, 175, 180], ['zidle', 1015, 175, 180], ['zidle', 945, 305, 0], ['zidle', 1015, 305, 0], ['linka', 1050, 740, null], ['lednice', 1160, 520, null], ['wc', 40, 600, null], ['umyvadlo', 390, 740, null]],
    prvky: [['rozvadec', 500, 700], ['stoupacka', 60, 520], ['odpadP', 30, 600], ['vytokSV', 30, 575], ['stoupacka', 325, 730], ['odpadP', 390, 745], ['vytokSV', 375, 745], ['uzaver', 320, 520], ['odpadP', 1090, 745], ['vytokSV', 1075, 745], ['stoupacka', 925, 730]],
    site: ['slabo', 'sv', 'odpad'] }]) },
  { id: 'garaz', nazev: 'Garáž s dílnou', popis: '46 m², zásuvka 400 V', udelej: () => projekt('Garáž s dílnou', [{ vyska: 270,
    steny: [[0, 0, 900, 0, 'nosna'], [900, 0, 900, 560, 'nosna'], [900, 560, 0, 560, 'nosna'], [0, 560, 0, 0, 'nosna'], [560, 0, 560, 560, 'pricka']],
    otvory: [[280, 560, 'pruchod', 300, null, false, 220], [560, 420, 'dvere', 90, [620, 420]], [730, 0, 'okno', 120], [900, 300, 'okno', 120], [0, 200, 'okno', 90, null, false, 60, 150]],
    mistnosti: [[280, 260, 'Garáž', 'beton'], [730, 260, 'Dílna', 'beton']],
    nabytek: [['psaci', 730, 40, null], ['skrin', 870, 480, null]],
    prvky: [['rozvadec', 545, 300], ['zasuvka400', 580, 200], ['zasuvka400', 540, 160]] }]) },
];

const api = { SABLONY, vzorovyProjekt, projekt, otvorNa };
if (uzel) module.exports = api; else window.PUDSABLONY = api;
})();
