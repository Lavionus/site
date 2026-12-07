/* Oko – kresba očního pozadí (to, co vidí lékař oftalmoskopem). Pravé oko: terč zrakového nervu vpravo
 * (nazálně), žlutá skvrna uprostřed. Souřadnice v milimetrech po sítnici, počátek ve fovee, +x k nosu, +y nahoru.
 *
 * Stejný kód kreslí plochý pohled (posun a zvětšení) i texturu vnitřního povrchu sítnice pro 3D model
 * (nelineární zobrazení – u zadního pólu jemnější), liší se jen promítací funkce.
 */
(function (root) {
'use strict';

const TERC = { x: 4.4, y: 0.6, rx: 0.86, ry: 0.96 };
const R_SITNICE = 10.8;          // poloměr křivosti sítnice (mm) pro převod oblouk ↔ úhel
const ORA_DEG = 120;

const NALEZY = {
  zdrave: { nazev: 'Zdravé oko', popis: 'Oranžově červené pozadí, ostře ohraničený terč s malou prohlubní, tepny a žíly v pravidelných obloucích, tmavší žlutá skvrna bez cév.',
    stupne: null,
    legenda: [
      { typ: 'terc', barva: '#f6d79a', nazev: 'Terč zrakového nervu', text: 'Zde nervová vlákna opouštějí oko. Světlejší střed je mělká prohlubeň.' },
      { typ: 'makula', barva: '#7a2a14', nazev: 'Žlutá skvrna', text: 'Tmavší oblast bez cév; uprostřed fovea, místo nejostřejšího vidění.' },
      { typ: 'tepna', barva: '#d2452c', nazev: 'Tepny', text: 'Světlejší a užší, uprostřed mají světlý odlesk.' },
      { typ: 'zila', barva: '#6e1716', nazev: 'Žíly', text: 'Tmavší a asi o polovinu širší než tepny.' }
    ] },
  glaukom: { nazev: 'Zelený zákal', popis: 'Jak ubývá nervových vláken, prohlubeň uprostřed terče se zvětšuje a terč bledne. Lékař sleduje poměr šířky prohlubně k šířce terče.',
    stupne: ['zdravý terč', 'podezření', 'pokročilý', 'téměř zaniklý nerv'],
    legenda: [
      { typ: 'exkavace', barva: '#fff6dc', nazev: 'Prohlubeň terče', text: 'Bledý střed terče. U zdravého oka zabírá asi třetinu, u pokročilého glaukomu skoro celý terč.' },
      { typ: 'lem', barva: '#eba777', nazev: 'Lem nervových vláken', text: 'Růžový okraj terče tvořený živými vlákny. Ztenčuje se nejdřív dole a nahoře.' },
      { typ: 'atrofie', barva: '#e8c9a0', nazev: 'Úbytek tkáně kolem terče', text: 'Světlý srpek vedle terče, kde ztenčená sítnice odkrývá hlubší vrstvy.' }
    ] },
  myopie: { nazev: 'Vysoká krátkozrakost', popis: 'Protažené oko má ztenčenou sítnici a cévnatku: pozadí je světlejší, prosvítají cévy cévnatky a u terče je bílý srpek.',
    stupne: ['mírná', 'střední', 'vysoká', 'velmi vysoká'],
    legenda: [
      { typ: 'srpek', barva: '#f3ead2', nazev: 'Srpek u terče', text: 'Sítnice a cévnatka nedosahují až k okraji terče a je vidět bílá bělima.' },
      { typ: 'tygr', barva: '#e08a50', nazev: 'Prosvítající cévnatka', text: 'Ztenčená sítnice odkrývá pruhy cév cévnatky – „tygrované“ pozadí.' }
    ] },
  vpmd_sucha: { nazev: 'Makulární degenerace – suchá forma', popis: 'Ve žluté skvrně přibývají žlutá ložiska (drúzy), později tkáň místy zaniká.',
    stupne: ['první drúzy', 'četné drúzy', 'splývající drúzy', 'zánik tkáně'],
    legenda: [
      { typ: 'druzy', barva: '#f0d67a', nazev: 'Drúzy', text: 'Žlutavá ložiska odpadních látek pod sítnicí. Pár malých je po padesátce běžných, velké a četné znamenají riziko.' },
      { typ: 'pigment', barva: '#3a2414', nazev: 'Přesuny pigmentu', text: 'Tmavé shluky – známka poškození podpůrné vrstvy sítnice.' },
      { typ: 'atrofie', barva: '#ecc49a', nazev: 'Zánik tkáně', text: 'Ostře ohraničené světlé ložisko, kde světločivné buňky zanikly. V tomto místě oko nevidí.' }
    ] },
  vpmd_vlhka: { nazev: 'Makulární degenerace – vlhká forma', popis: 'Pod žlutou skvrnu vrůstají z cévnatky nové cévky, prosakují a krvácejí.',
    stupne: ['počínající', 'prosakování', 'krvácení', 'jizva'],
    legenda: [
      { typ: 'membrana', barva: '#7f8a66', nazev: 'Novotvořené cévky', text: 'Šedozelené ložisko pod žlutou skvrnou – pletenec křehkých cév z cévnatky.' },
      { typ: 'krev', barva: '#6a1010', nazev: 'Krvácení pod sítnici', text: 'Tmavě červená skvrna kolem ložiska.' },
      { typ: 'exsudaty', barva: '#f6e08a', nazev: 'Tukové výpotky', text: 'Žluté lesklé tečky v místech, kde cévky prosakují.' },
      { typ: 'druzy', barva: '#f0d67a', nazev: 'Drúzy', text: 'Bývají i u vlhké formy.' }
    ] },
  diabeticka: { nazev: 'Diabetická retinopatie', popis: 'Poškozené cévky se vydouvají, prosakují a krvácejí. V pokročilém stadiu rostou nové křehké cévy.',
    stupne: ['mírná', 'středně těžká', 'těžká', 'proliferativní'],
    legenda: [
      { typ: 'mikro', barva: '#b01818', nazev: 'Mikroaneuryzmata', text: 'Drobné červené tečky – vydutě oslabených vlásečnic. První viditelná známka.' },
      { typ: 'krev', barva: '#6a1010', nazev: 'Krvácení do sítnice', text: 'Tmavě červené tečky a skvrny.' },
      { typ: 'exsudaty', barva: '#f6e08a', nazev: 'Tvrdé exsudáty', text: 'Žluté lesklé usazeniny tuků z prosakujících cévek, často v kroužku. Ve žluté skvrně zhoršují vidění.' },
      { typ: 'vata', barva: '#f1ece0', nazev: 'Vatovitá ložiska', text: 'Bílé neostré skvrny – místa, kde sítnice trpí nedostatkem krve.' },
      { typ: 'nove', barva: '#c8402c', nazev: 'Novotvořené cévy', text: 'Jemné pletence cév na terči a podél oblouků. Snadno praskají a krvácejí do sklivce.' },
      { typ: 'preretinalni', barva: '#4a0808', nazev: 'Krvácení před sítnici', text: 'Tmavá skvrna s rovnou horní hladinou – krev se usadila mezi sítnicí a sklivcem.' }
    ] },
  okluze_zily: { nazev: 'Uzávěr sítnicové žíly', popis: 'Krev nemůže odtékat: žíly jsou přeplněné a vinuté, sítnice je posetá krvácením a otéká.',
    stupne: ['částečný', 'výrazný', 'úplný', 'úplný s otokem'],
    legenda: [
      { typ: 'krev', barva: '#7a1010', nazev: 'Plaménková krvácení', text: 'Čárkovitá krvácení ve směru nervových vláken ve všech čtyřech kvadrantech.' },
      { typ: 'zila', barva: '#5a1010', nazev: 'Rozšířené vinuté žíly', text: 'Přeplněné krví, která nemá kam odtékat.' },
      { typ: 'vata', barva: '#f1ece0', nazev: 'Vatovitá ložiska', text: 'Místa nedokrvené sítnice.' },
      { typ: 'terc', barva: '#f1b890', nazev: 'Oteklý terč', text: 'Okraje terče jsou neostré.' }
    ] },
  okluze_tepny: { nazev: 'Uzávěr sítnicové tepny', popis: 'Nedokrvená sítnice zbělá a otéká. Jen fovea zůstane červená, protože je tenká a prosvítá jí cévnatka.',
    stupne: ['částečný', 'výrazný', 'úplný', 'úplný'],
    legenda: [
      { typ: 'bleda', barva: '#e9d9c6', nazev: 'Zbělalá sítnice', text: 'Otok vnitřních vrstev sítnice bez přísunu krve.' },
      { typ: 'tresen', barva: '#c02a1a', nazev: 'Třešňová skvrna', text: 'Červená fovea uprostřed bledé sítnice – typický obraz.' },
      { typ: 'tepna', barva: '#b8553c', nazev: 'Zúžené tepny', text: 'Tenké, místy s přerušovaným sloupcem krve.' }
    ] },
  odchlipeni: { nazev: 'Odchlípení sítnice', popis: 'Odchlípená sítnice je šedavá, zvlněná a vlaje; cévy na ní tmavnou a kroutí se. Na okraji bývá trhlina.',
    stupne: ['trhlina', 'malé odchlípení', 'rozsáhlé', 'se žlutou skvrnou'],
    legenda: [
      { typ: 'odchlipeni', barva: '#9aa6a8', nazev: 'Odchlípená sítnice', text: 'Šedavá, zvlněná plocha – sítnice odstává od podkladu a je pod ní tekutina.' },
      { typ: 'trhlina', barva: '#c8301c', nazev: 'Trhlina', text: 'Podkovovitý otvor, kterým pod sítnici zatéká tekutina. Vzniká tahem sklivce.' }
    ] },
  rp: { nazev: 'Pigmentová degenerace sítnice', popis: 'Typická trojice: tmavé shluky pigmentu ve střední periferii, zúžené cévy a bledý voskový terč.',
    stupne: ['počínající', 'rozvinutá', 'pokročilá', 'pokročilá'],
    legenda: [
      { typ: 'pigment', barva: '#17100c', nazev: 'Shluky pigmentu', text: 'Tmavé rozvětvené útvary tvarem připomínající kostní buňky.' },
      { typ: 'tepna', barva: '#b8553c', nazev: 'Zúžené cévy', text: 'Tepny i žíly jsou nápadně tenké.' },
      { typ: 'terc', barva: '#efe2b4', nazev: 'Bledý terč', text: 'Voskově žlutavý terč zrakového nervu.' }
    ] },
  otok_terce: { nazev: 'Otok terče zrakového nervu', popis: 'Při zvýšeném tlaku v lebce a u části zánětů zrakového nervu terč otéká: jeho okraje jsou neostré, vyvýšené a překrvené. U zánětu nervu to platí jen asi u třetiny nemocných – častěji zánět leží za okem a pozadí je zpočátku normální.',
    stupne: ['mírný', 'zřetelný', 'výrazný', 'výrazný s krvácením'],
    legenda: [
      { typ: 'terc', barva: '#f0b48c', nazev: 'Neostré okraje terče', text: 'Oteklá nervová vlákna překrývají hranici terče i začátky cév.' },
      { typ: 'krev', barva: '#7a1010', nazev: 'Krvácení u terče', text: 'Drobná čárkovitá krvácení na okraji.' }
    ] }
};

function nahoda(seminko) { let s = seminko >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const lerp = (a, b, t) => a + (b - a) * t;
const hladky = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

function krivka(body, naUsek) {
  const v = [], n = body.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = body[Math.max(0, i - 1)], p1 = body[i], p2 = body[i + 1], p3 = body[Math.min(n - 1, i + 2)];
    for (let j = 0; j < naUsek; j++) {
      const t = j / naUsek, t2 = t * t, t3 = t2 * t;
      v.push([0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  v.push(body[n - 1].slice());
  return v;
}

/* ---------- cévní strom ---------- */

const KMENY = [
  // [typ, řídicí body] – horní spánkový oblouk, horní nosní; dolní se zrcadlí
  ['a', [[4.2, 1.0], [3.7, 2.9], [1.7, 4.9], [-1.8, 5.6], [-6, 4.9], [-10.5, 3.5], [-15.5, 2.1], [-20, 1.2]]],
  ['v', [[4.5, 1.05], [4.3, 3.2], [2.4, 5.6], [-1.2, 6.5], [-5.6, 6.0], [-10.2, 4.8], [-15.5, 3.6], [-20, 3.0]]],
  ['a', [[4.65, 1.1], [5.5, 2.9], [7.4, 5.2], [10.4, 7.8], [14, 10.2], [18, 12.5]]],
  ['v', [[4.9, 1.0], [6.1, 2.6], [8.4, 4.6], [11.6, 6.8], [15.4, 8.8], [19.5, 10.6]]]
];

function cevniStrom(volby) {
  const rnd = nahoda(volby.seminko || 11), cary = [];
  const vin = volby.vinutost || 1;
  const vetev = (x, y, uhel, w, delka, hl, typ, zatoc) => {
    const body = [[x, y]], sirky = [w], krok = 0.28;
    let d = 0, dalsi = 0.9 + rnd() * 1.4, strana = rnd() < 0.5 ? 1 : -1;
    while (d < delka) {
      uhel += (rnd() - 0.5) * 0.22 * vin + zatoc * krok;
      x += Math.cos(uhel) * krok; y += Math.sin(uhel) * krok; d += krok;
      const rf = Math.hypot(x, y), rt = Math.hypot(x - TERC.x, y - TERC.y);
      if (rf < 0.75 || rt < 1.0 || Math.hypot(x, y) > 21) break;      // střed žluté skvrny je bez cév
      const ww = w * (1 - 0.6 * d / delka);
      body.push([x, y]); sirky.push(ww);
      if (hl < 3 && d > dalsi && ww > 0.022) {
        vetev(x, y, uhel + strana * (0.6 + rnd() * 0.5), ww * 0.66, delka * (0.42 + rnd() * 0.25), hl + 1, typ, -strana * 0.03);
        strana = -strana; dalsi = d + 0.9 + rnd() * 1.6;
      }
    }
    if (body.length > 2) cary.push({ body, sirky, typ, hl });
  };
  KMENY.forEach(([typ, ridici], ik) => {
    for (const zrc of [1, -1]) {
      const b = ridici.map(p => [p[0] + (zrc < 0 ? (rnd() - 0.5) * 0.4 : 0), zrc > 0 ? p[1] : 2 * TERC.y - p[1] + (rnd() - 0.5) * 0.3 - 0.25]);
      b[0] = [TERC.x - 0.05 + (ik % 2) * 0.12, TERC.y + zrc * 0.12];
      const kmen = krivka(b, 9), w0 = (typ === 'a' ? 0.105 : 0.15) * (typ === 'a' ? volby.tepny || 1 : volby.zily || 1);
      const body = [], sirky = [];
      let d = 0, dalsi = 1.2 + rnd() * 0.8, strana = zrc;
      for (let i = 0; i < kmen.length; i++) {
        const p = kmen[i], t = i / (kmen.length - 1);
        const n = i < kmen.length - 1 ? [kmen[i + 1][0] - p[0], kmen[i + 1][1] - p[1]] : [p[0] - kmen[i - 1][0], p[1] - kmen[i - 1][1]];
        const dl = Math.hypot(n[0], n[1]) || 1, vl = (typ === 'v' ? 0.05 : 0.03) * vin * Math.sin(i * (typ === 'v' ? 0.9 : 1.3) * (0.6 + vin * 0.4) + ik) * Math.min(1, i / 5) * (vin > 1.5 ? 3 : 1);
        const x = p[0] - n[1] / dl * vl, y = p[1] + n[0] / dl * vl, w = w0 * (1 - 0.62 * t);
        body.push([x, y]); sirky.push(w);
        if (i > 0) d += Math.hypot(x - body[i - 1][0], y - body[i - 1][1]);
        if (d > dalsi && i > 3 && i < kmen.length - 3) {
          const uh = Math.atan2(n[1], n[0]);
          vetev(x, y, uh + strana * (0.7 + rnd() * 0.45), w * 0.6, 3.2 + rnd() * 3.6, 1, typ, -strana * 0.035);
          strana = -strana; dalsi = d + 1.0 + rnd() * 1.5;
        }
      }
      cary.push({ body, sirky, typ, hl: 0 });
    }
  });
  // drobné větvičky od terče ke žluté skvrně (papilomakulární svazek)
  for (let i = 0; i < 4; i++) {
    const typ = i % 2 ? 'v' : 'a', uh = Math.PI + (i - 1.5) * 0.28;
    vetev(TERC.x - 0.8, TERC.y + (i - 1.5) * 0.3, uh, 0.035 * (typ === 'a' ? volby.tepny || 1 : volby.zily || 1), 2.2 + rnd(), 2, typ, 0);
  }
  return cary;
}

/* ---------- promítání ---------- */

function projPlocha(W, H, stred, sirkaMm) {
  const m = W / sirkaMm;
  const f = (x, y) => [W / 2 + (x - stred[0]) * m, H / 2 - (y - stred[1]) * m];
  f.m = () => m; f.zpet = (px, py) => [(px - W / 2) / m + stred[0], -(py - H / 2) / m + stred[1]];
  return f;
}

/* Textura pro 3D: poloměr v textuře = (úhel od fovey / 120°)^0,6 – shodně s mapaPozadi() v model3d.js. */
function projTextura(S) {
  const f = (x, y) => {
    const r = Math.hypot(x, y);
    if (r < 1e-6) return [S / 2, S / 2];
    const al = r / R_SITNICE * 180 / Math.PI, rr = Math.pow(Math.min(1, al / ORA_DEG), 0.6);
    return [S / 2 + S / 2 * rr * x / r, S / 2 - S / 2 * rr * y / r];
  };
  f.m = (x, y) => {
    const r = Math.max(0.15, Math.hypot(x, y)), al = r / R_SITNICE * 180 / Math.PI;
    return S / 2 * Math.pow(Math.min(1, al / ORA_DEG), 0.6) / r;          // tečné měřítko px/mm v daném místě
  };
  return f;
}

/* ---------- kreslení ---------- */

function kresli(ctx, W, H, volby) {
  volby = volby || {};
  const nalez = NALEZY[volby.nalez] ? volby.nalez : 'zdrave', s = volby.stupen == null ? 0.5 : Math.max(0, Math.min(1, volby.stupen));
  const P = volby.proj || projPlocha(W, H, volby.stred || [1.6, 0.3], volby.sirka || 15);
  const rnd = nahoda(97), znacky = [];
  const znac = (typ, x, y, r) => { if (znacky.filter(z => z.typ === typ).length < 9) znacky.push({ typ, x, y, r: r || 0.3 }); };
  const je = n => nalez === n;

  const skvrna = (x, y, r, barva, alfa, tvrdost, sx, sy, uhel) => {
    const p = P(x, y), rp = r * P.m(x, y);
    if (rp < 0.25 || p[0] < -rp * 2 || p[1] < -rp * 2 || p[0] > W + rp * 2 || p[1] > H + rp * 2) return;
    ctx.save(); ctx.translate(p[0], p[1]);
    if (uhel) ctx.rotate(-uhel);
    if (sx || sy) ctx.scale(sx || 1, sy || 1);
    const g = ctx.createRadialGradient(0, 0, rp * (tvrdost == null ? 0.15 : tvrdost), 0, 0, rp);
    g.addColorStop(0, barva); g.addColorStop(1, barva.length === 7 ? barva + '00' : 'rgba(0,0,0,0)');
    ctx.globalAlpha = alfa == null ? 1 : alfa; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, rp, 0, 7); ctx.fill(); ctx.restore();
  };
  const cara = (body, sirky, barva, alfa) => {
    ctx.strokeStyle = barva; ctx.globalAlpha = alfa == null ? 1 : alfa; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 0; i < body.length - 1; i++) {
      const a = P(body[i][0], body[i][1]), b = P(body[i + 1][0], body[i + 1][1]);
      const w = (typeof sirky === 'number' ? sirky : (sirky[i] + sirky[i + 1]) / 2) * P.m(body[i][0], body[i][1]);
      ctx.lineWidth = Math.max(0.35, w);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  const obrys = (fn, n, barva, alfa) => {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const q = fn(i / n * 2 * Math.PI), p = P(q[0], q[1]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
    ctx.closePath(); ctx.globalAlpha = alfa == null ? 1 : alfa; ctx.fillStyle = barva; ctx.fill(); ctx.globalAlpha = 1;
  };

  // --- podklad ---
  const svetle = je('myopie') ? s : 0, seda = je('rp') ? s : 0;
  const zaklad = svetle > 0 ? mixBarev('#c4522b', '#e28b55', svetle * 0.8) : seda > 0 ? mixBarev('#c4522b', '#8a5038', seda * 0.8) : '#c4522b';
  ctx.globalAlpha = 1; ctx.fillStyle = zaklad; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {                                         // jemné ztmavení k okrajům a mramorování
    const a = rnd() * 6.28, r = 6 + rnd() * 16;
    skvrna(Math.cos(a) * r, Math.sin(a) * r, 3 + rnd() * 5, rnd() < 0.5 ? '#8e2f18' : '#de6a3a', 0.13);
  }
  skvrna(TERC.x, TERC.y, 5.5, '#e2703f', 0.33);                           // světlejší okolí terče
  // cévy cévnatky (u krátkozrakosti a při zániku tkáně prosvítají)
  if (svetle > 0.15) {
    for (let i = 0; i < 420; i++) {
      const a = rnd() * 6.28, r = 2 + rnd() * 18, x = Math.cos(a) * r, y = Math.sin(a) * r, uh = a + (rnd() - 0.5) * 1.2, dl = 2 + rnd() * 4;
      const b = [];
      for (let k = 0; k <= 6; k++) b.push([x + Math.cos(uh) * dl * k / 6 + Math.sin(k) * 0.2, y + Math.sin(uh) * dl * k / 6 + Math.cos(k * 1.3) * 0.2]);
      cara(b, 0.1 + rnd() * 0.13, rnd() < 0.55 ? '#f3b078' : '#a84a26', 0.4 * svetle);
      if (i % 70 === 0) znac('tygr', x, y, 1.2);
    }
  }
  // --- žlutá skvrna ---
  const makAlfa = je('okluze_tepny') ? 0.3 : 0.5;
  skvrna(0, 0, 2.9, '#7a2a14', makAlfa, 0.1);
  skvrna(0, 0, 0.8, '#5e1c0c', 0.45, 0.1);
  znac('makula', 0, 0, 1.6);

  // --- zbělání sítnice při uzávěru tepny ---
  if (je('okluze_tepny')) {
    for (let i = 0; i < 40; i++) { const a = rnd() * 6.28, r = 1.2 + rnd() * 9; skvrna(Math.cos(a) * r, Math.sin(a) * r, 3.5, '#efe2d0', 0.16 * (0.4 + s)); }
    skvrna(0, 0, 4.2, '#f1e6d6', 0.55 * s, 0.4);
    skvrna(0, 0, 0.62, '#b8281a', 0.95, 0.5);
    znac('tresen', 0, 0, 0.9); znac('bleda', -3.5, 3, 1.5); znac('bleda', 2, -3.5, 1.5);
  }

  // --- terč ---
  const otok = je('otok_terce') ? s : je('okluze_zily') ? s * 0.7 : 0;
  const cd = je('glaukom') ? lerp(0.3, 0.92, s) : je('otok_terce') ? 0.05 : 0.3;
  const sikmy = je('myopie') ? 1 - 0.22 * s : 1;
  const tercBarva = je('rp') ? mixBarev('#f3c489', '#efe2b4', s) : je('glaukom') ? mixBarev('#f3c489', '#f1e4c4', s * 0.8) : otok ? mixBarev('#f3c489', '#f0a47c', otok) : '#f3c489';
  if (je('myopie')) {                                                    // srpek na spánkové straně terče
    obrys(u => [TERC.x - 0.15 - (TERC.rx * sikmy + 0.25 + 1.0 * s) * Math.max(0, -Math.cos(u)) + TERC.rx * sikmy * Math.max(0, Math.cos(u)) * 0.2,
      TERC.y + (TERC.ry + 0.12 + 0.25 * s) * Math.sin(u)], 40, '#f3ead2', 0.92);
    znac('srpek', TERC.x - TERC.rx - 0.5 * s - 0.1, TERC.y, 0.6);
  }
  if (je('glaukom') && s > 0.3) {                                         // úbytek tkáně kolem terče
    obrys(u => [TERC.x + (TERC.rx + 0.14 + 0.5 * s * Math.max(0, -Math.cos(u))) * Math.cos(u), TERC.y + (TERC.ry + 0.14 + 0.15 * s) * Math.sin(u)], 40, '#e8c9a0', 0.75);
    znac('atrofie', TERC.x - TERC.rx - 0.3, TERC.y - 0.2, 0.5);
  }
  skvrna(TERC.x, TERC.y, 1.25, '#f6c088', 0.5);
  obrys(u => [TERC.x + TERC.rx * sikmy * Math.cos(u), TERC.y + TERC.ry * Math.sin(u)], 44, tercBarva, 1);
  // prohlubeň: u glaukomu se protahuje svisle a dolů
  const cx = TERC.x - 0.06, cy = TERC.y - (je('glaukom') ? 0.07 * s : 0);
  if (cd > 0.08) {
    obrys(u => [cx + TERC.rx * sikmy * cd * Math.cos(u), cy + TERC.ry * Math.min(0.96, cd * (je('glaukom') ? 1.08 : 1)) * Math.sin(u)], 40, je('glaukom') ? '#fbf3dc' : '#fbe6bc', 0.96);
    skvrna(cx, cy, TERC.rx * cd * 0.8, '#fffaf0', 0.5);
  }
  znac('terc', TERC.x, TERC.y, 1.1);
  if (je('glaukom')) { znac('exkavace', cx, cy, TERC.rx * cd + 0.1); znac('lem', TERC.x + TERC.rx * 0.82, TERC.y, 0.3); }

  // --- cévy ---
  const strom = cevniStrom({
    seminko: 11,
    vinutost: je('okluze_zily') ? 1 + 1.6 * s : je('odchlipeni') ? 1.15 : 1,
    tepny: je('rp') ? 1 - 0.55 * s : je('okluze_tepny') ? 1 - 0.6 * s : je('diabeticka') ? 1 : 1,
    zily: je('rp') ? 1 - 0.5 * s : je('okluze_zily') ? 1 + 0.8 * s : je('diabeticka') && s > 0.5 ? 1.2 : 1
  });
  const bTepna = je('okluze_tepny') ? '#b8553c' : '#d2452c', bZila = je('okluze_zily') ? '#560d0d' : '#6e1716';
  for (const typ of ['v', 'a']) for (const c of strom) {
    if (c.typ !== typ) continue;
    cara(c.body, c.sirky, typ === 'a' ? bTepna : bZila, 0.95);
    if (typ === 'a' && c.hl === 0) cara(c.body, c.sirky.map(w => w * 0.3), '#ffc9a8', 0.5);
    if (typ === 'v' && je('diabeticka') && s > 0.55 && c.hl === 0) {     // „korálkové“ žíly
      for (let i = 6; i < c.body.length - 4; i += 2) skvrna(c.body[i][0], c.body[i][1], c.sirky[i] * 1.05, bZila, 0.9, 0.7);
    }
  }
  if (!je('glaukom')) { const t = strom.find(c => c.typ === 'a' && c.hl === 0), z = strom.find(c => c.typ === 'v' && c.hl === 0);
    znac('tepna', t.body[14][0], t.body[14][1], 0.5); znac('zila', z.body[18][0], z.body[18][1], 0.5); }
  if (je('rp') || je('okluze_tepny')) { const t = strom.find(c => c.typ === 'a' && c.hl === 0); znac('tepna', t.body[12][0], t.body[12][1], 0.5); }
  if (je('okluze_zily')) { const z = strom.find(c => c.typ === 'v' && c.hl === 0); znac('zila', z.body[16][0], z.body[16][1], 0.6); }
  // odlesk fovey
  if (!je('vpmd_sucha') && !je('vpmd_vlhka') && !je('okluze_tepny')) skvrna(0.02, 0.02, 0.11, '#ffe2b8', 0.75, 0.3);

  // --- otok terče překrývá začátky cév ---
  if (otok > 0) {
    skvrna(TERC.x, TERC.y, 1.0 + 1.3 * otok, je('okluze_zily') ? '#e89a78' : '#f2b890', 0.72 * otok, 0.45);
    skvrna(TERC.x, TERC.y, 0.7, '#f6caa4', 0.5 * otok, 0.2);
    if (je('otok_terce') && s > 0.55) for (let i = 0; i < Math.round(9 * s); i++) {
      const a = rnd() * 6.28, r = 1.0 + rnd() * 0.7, x = TERC.x + Math.cos(a) * r, y = TERC.y + Math.sin(a) * r;
      skvrna(x, y, 0.26, '#7a1010', 0.85, 0.3, 1, 0.3, a); znac('krev', x, y, 0.4);
    }
  }

  // --- nálezy podle nemoci ---
  if (je('vpmd_sucha') || je('vpmd_vlhka')) {
    const pocet = Math.round(je('vpmd_vlhka') ? 26 : 8 + 95 * s);
    for (let i = 0; i < pocet; i++) {
      const a = rnd() * 6.28, r = 0.15 + Math.pow(rnd(), 0.8) * (1.6 + 1.6 * s), x = Math.cos(a) * r, y = Math.sin(a) * r, vel = 0.045 + rnd() * (0.05 + 0.13 * s);
      skvrna(x, y, vel * 1.5, '#f2da80', 0.85, 0.45);
      if (i % 9 === 0) znac('druzy', x, y, 0.35);
    }
    if (je('vpmd_sucha') && s > 0.3) for (let i = 0; i < Math.round(14 * s); i++) {
      const a = rnd() * 6.28, r = rnd() * 1.6, x = Math.cos(a) * r, y = Math.sin(a) * r;
      skvrna(x, y, 0.08 + rnd() * 0.08, '#2e1c10', 0.8, 0.4); if (i % 4 === 0) znac('pigment', x, y, 0.3);
    }
    if (je('vpmd_sucha') && s > 0.62) {                                    // zánik tkáně: ostře ohraničené světlé ložisko
      const vel = lerp(0.5, 1.9, (s - 0.62) / 0.38), r2 = nahoda(5), okr = [];
      for (let i = 0; i < 14; i++) okr.push(0.75 + r2() * 0.5);
      const tvar = u => { const i = u / 6.2832 * 14, i0 = Math.floor(i) % 14, i1 = (i0 + 1) % 14, f = i - Math.floor(i); const rr = vel * lerp(okr[i0], okr[i1], hladky(f)); return [0.25 + rr * Math.cos(u), -0.1 + rr * 0.85 * Math.sin(u)]; };
      obrys(tvar, 56, '#ecc49a', 0.93);
      for (let i = 0; i < 9; i++) { const y = -0.1 + (i - 4) * vel * 0.17, dx = vel * 0.75 * Math.sqrt(Math.max(0, 1 - Math.pow((i - 4) / 4.6, 2))); cara([[0.25 - dx, y], [0.25, y + 0.07], [0.25 + dx, y - 0.04]], 0.07, '#d87c48', 0.55); }
      znac('atrofie', 0.25, -0.1, vel + 0.1);
    }
    if (je('vpmd_vlhka')) {
      skvrna(0.2, -0.1, 1.5 + 1.4 * s, '#e59a62', 0.35, 0.3);                 // otok
      if (s > 0.35) { skvrna(0.35, -0.35, 1.1 + 1.6 * s, '#5c0c0c', 0.9 * hladky((s - 0.3) / 0.3), 0.55, 1, 0.8); znac('krev', 1.2, -0.9, 0.6); }
      skvrna(0.15, 0.05, 0.75 + 0.5 * s, s > 0.85 ? '#d8d2bc' : '#7f8a66', 0.85, 0.5, 1, 0.85); znac('membrana', 0.15, 0.05, 0.9);
      for (let i = 0; i < Math.round(30 * s); i++) { const a = rnd() * 6.28, r = 1.6 + rnd() * 0.9 + s, x = 0.2 + Math.cos(a) * r, y = Math.sin(a) * r * 0.9; skvrna(x, y, 0.07 + rnd() * 0.06, '#f8e692', 0.95, 0.5); if (i % 8 === 0) znac('exsudaty', x, y, 0.3); }
    }
  }
  if (je('diabeticka')) {
    const mikro = Math.round(14 + 90 * s);
    for (let i = 0; i < mikro; i++) {
      const a = rnd() * 6.28, r = 0.9 + Math.pow(rnd(), 0.7) * (5 + 6 * s), x = Math.cos(a) * r + 1.2, y = Math.sin(a) * r;
      if (Math.hypot(x - TERC.x, y - TERC.y) < 1.1) continue;
      skvrna(x, y, 0.055 + rnd() * 0.03, '#a81414', 0.95, 0.55); if (i % 12 === 0) znac('mikro', x, y, 0.3);
    }
    if (s > 0.2) for (let i = 0; i < Math.round(46 * (s - 0.15)); i++) {
      const a = rnd() * 6.28, r = 1.2 + rnd() * (5 + 6 * s), x = Math.cos(a) * r + 1, y = Math.sin(a) * r;
      if (Math.hypot(x - TERC.x, y - TERC.y) < 1.2) continue;
      skvrna(x, y, 0.13 + rnd() * 0.2, '#600c0c', 0.9, 0.45, 1, 0.7 + rnd() * 0.3, rnd() * 3); if (i % 8 === 0) znac('krev', x, y, 0.4);
    }
    if (s > 0.22) {                                                         // tvrdé exsudáty: kroužek u žluté skvrny + shluky
      const n = Math.round(60 * (s - 0.15));
      for (let i = 0; i < n; i++) {
        const kruh = i < n * 0.6, a = rnd() * 6.28, r = kruh ? 1.25 + rnd() * 0.35 : rnd() * 0.8;
        const x = (kruh ? -0.9 : 2.4) + Math.cos(a) * r, y = (kruh ? 1.1 : -2.6) + Math.sin(a) * r * 0.9;
        skvrna(x, y, 0.06 + rnd() * 0.07, '#f9e88e', 0.97, 0.6); if (i % 14 === 0) znac('exsudaty', x, y, 0.3);
      }
    }
    if (s > 0.45) for (let i = 0; i < Math.round(11 * (s - 0.35)); i++) {
      const a = rnd() * 6.28, r = 3 + rnd() * 5, x = Math.cos(a) * r + 1.5, y = Math.sin(a) * r;
      skvrna(x, y, 0.42 + rnd() * 0.25, '#f3eee2', 0.85, 0.15, 1, 0.65, rnd() * 3); znac('vata', x, y, 0.55);
    }
    if (s > 0.72) {                                                         // novotvořené cévy a krvácení před sítnici
      const q = (s - 0.72) / 0.28, pletenec = (x0, y0, vel, pocet) => {
        for (let i = 0; i < pocet; i++) {
          let x = x0 + (rnd() - 0.5) * vel * 0.4, y = y0 + (rnd() - 0.5) * vel * 0.4, uh = rnd() * 6.28; const b = [[x, y]];
          for (let k = 0; k < 14; k++) { uh += (rnd() - 0.5) * 1.5; x += Math.cos(uh) * vel * 0.09; y += Math.sin(uh) * vel * 0.09; b.push([x, y]); }
          cara(b, 0.022, '#c8402c', 0.9);
        }
      };
      pletenec(TERC.x, TERC.y, 1.5, Math.round(10 + 22 * q)); znac('nove', TERC.x, TERC.y + 0.9, 0.6);
      pletenec(-2.4, 5.6, 1.6, Math.round(8 + 14 * q)); znac('nove', -2.4, 5.6, 0.9);
      pletenec(6.5, -4.4, 1.4, Math.round(6 + 12 * q)); znac('nove', 6.5, -4.4, 0.8);
      // „lodičkové“ krvácení: rovná horní hladina, oblé dno
      const bx = -1.2, by = -4.6, vel = 1.4 + 1.2 * q;
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) { const u = Math.PI + Math.PI * i / 30, p = P(bx + vel * Math.cos(u), by + vel * 0.75 * Math.sin(u)); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
      ctx.closePath(); ctx.fillStyle = '#470808'; ctx.globalAlpha = 0.93; ctx.fill(); ctx.globalAlpha = 1;
      znac('preretinalni', bx, by - vel * 0.3, vel);
    }
  }
  if (je('okluze_zily')) {
    const n = Math.round(60 + 520 * s);
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, r = 1.3 + Math.pow(rnd(), 0.75) * (6 + 11 * s), x = TERC.x + Math.cos(a) * r, y = TERC.y + Math.sin(a) * r;
      if (Math.hypot(x, y) < 0.7) continue;
      // plaménky míří ve směru nervových vláken – paprsčitě od terče, kolem žluté skvrny v oblouku
      const smer = a + 0.5 * Math.sin(a * 2) * Math.exp(-Math.hypot(x, y) / 5);
      skvrna(x, y, 0.3 + rnd() * 0.5, '#7c0e0e', 0.75, 0.25, 1, 0.24, smer); if (i % 70 === 0) znac('krev', x, y, 0.6);
    }
    for (let i = 0; i < Math.round(9 * s); i++) { const a = rnd() * 6.28, r = 2.5 + rnd() * 4, x = TERC.x + Math.cos(a) * r, y = TERC.y + Math.sin(a) * r; skvrna(x, y, 0.5, '#f3eee2', 0.85, 0.15, 1, 0.6, a); znac('vata', x, y, 0.6); }
    if (s > 0.7) skvrna(0, 0, 2.2, '#d98a5a', 0.4, 0.3);
  }
  if (je('rp')) {
    const n = Math.round(40 + 300 * s);
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, r = lerp(13, 7.5, s) + rnd() * (5 + 5 * s), x = Math.cos(a) * r, y = Math.sin(a) * r, vel = 0.22 + rnd() * 0.3;
      for (let k = 0; k < 4 + Math.floor(rnd() * 3); k++) {                // „kostní buňka“: hvězdice s výběžky
        const u = rnd() * 6.28, d = vel * (0.7 + rnd() * 0.9);
        cara([[x, y], [x + Math.cos(u) * d * 0.5 + (rnd() - 0.5) * 0.1, y + Math.sin(u) * d * 0.5 + (rnd() - 0.5) * 0.1], [x + Math.cos(u) * d, y + Math.sin(u) * d]], [0.09, 0.06, 0.02], '#17100c', 0.92);
      }
      if (i % 45 === 0) znac('pigment', x, y, 0.7);
    }
  }
  if (je('odchlipeni')) {
    // šedavá zvlněná plocha nahoře spánkově; hranice postupuje ke žluté skvrně
    for (let i = 0; i < 900; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 23, x = Math.cos(a) * r, y = Math.sin(a) * r, v = vahaOdchlipeni(x, y, s);
      if (v > 0.05) skvrna(x, y, 2.6, '#a9b3b4', 0.3 * v);
    }
    for (let j = 0; j < 9; j++) {                                           // záhyby
      const b = [], r0 = 5 + j * 1.8;
      for (let i = 0; i <= 40; i++) { const a = lerp(1.2, 3.6, i / 40), r = r0 + 0.5 * Math.sin(i * 0.9 + j), x = Math.cos(a) * r - 1, y = Math.sin(a) * r + 1; if (vahaOdchlipeni(x, y, s) > 0.4) b.push([x, y]); }
      if (b.length > 3) { cara(b, 0.5, '#59656a', 0.26); cara(b.map(p => [p[0] + 0.42, p[1] + 0.34]), 0.42, '#e6ecec', 0.3); }
    }
    for (const c of strom) {                                                // cévy na odchlípené sítnici tmavnou
      const b = c.body.filter(p => vahaOdchlipeni(p[0], p[1], s) > 0.5);
      if (b.length > 3 && c.hl < 2) cara(b, c.sirky[0] * 0.9, '#3c0c0c', 0.55);
    }
    // podkovovitá trhlina na okraji
    const tx = -8.5, ty = 11.5, b = [];
    for (let i = 0; i <= 20; i++) { const u = Math.PI * (0.15 + 1.0 * i / 20) + 0.6; b.push([tx + 1.1 * Math.cos(u), ty + 1.1 * Math.sin(u)]); }
    skvrna(tx, ty, 1.5, '#c8301c', 0.85, 0.3); cara(b, 0.22, '#f1e9dc', 0.9);
    znac('trhlina', tx, ty, 1.6); znac('odchlipeni', -7, 6.5, 2.5);
  }
  // kruhový okraj zorného pole přístroje
  if (volby.kruh) {
    const r = Math.min(W, H) / 2 - 2, g = ctx.createRadialGradient(W / 2, H / 2, r * 0.93, W / 2, H / 2, r);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(W / 2 + r, H / 2); ctx.arc(W / 2, H / 2, r, 0, 2 * Math.PI, true); ctx.closePath(); ctx.fill('evenodd');
  }
  return { znacky, proj: P };
}

/* Jak silně je místo [x, y] odchlípené při rozsahu s (0–1): odpovídá výseči nahoře spánkově v 3D modelu. */
function vahaOdchlipeni(x, y, s) {
  const r = Math.hypot(x, y), fi = Math.atan2(y, x);
  let d = fi - 125 * Math.PI / 180; d = Math.atan2(Math.sin(d), Math.cos(d));
  const sirka = (35 + 75 * s) * Math.PI / 180, dosahMm = lerp(70, 6, s) * Math.PI / 180 * R_SITNICE;
  return hladky(1 - Math.abs(d) / sirka) * hladky((r - dosahMm) / 4);
}

function mixBarev(a, b, t) {
  const h = c => [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)), A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/* Textura vnitřního povrchu sítnice pro 3D model. */
function textura(nalez, stupen, S) {
  const c = document.createElement('canvas'); c.width = c.height = S || 2048;
  kresli(c.getContext('2d'), c.width, c.height, { nalez, stupen, proj: projTextura(c.width) });
  return c;
}

/* ---------- prohlížeč očního pozadí (scéna stránky) ---------- */

const POHLEDY = {
  zadni: { nazev: 'Zadní pól', stred: [1.6, 0.3], sirka: 15 },
  terc: { nazev: 'Terč', stred: [TERC.x, TERC.y], sirka: 5.5 },
  makula: { nazev: 'Žlutá skvrna', stred: [0, 0], sirka: 7 },
  siroke: { nazev: 'Široký pohled', stred: [0, 1.5], sirka: 40 }
};

class Prohlizec {
  constructor(v) {
    const POM = root.OKO_POM;
    this.naZmenu = v.naZmenu || (() => {});
    this.stav = { nalez: 'zdrave', stupen: 0.5, stred: POHLEDY.zadni.stred.slice(), sirka: POHLEDY.zadni.sirka, popisky: true, zvyrazni: null, pohled: 'zadni' };
    this.pl = POM.platno(v.jeviste, () => this.kresli());
    this.jeviste = v.jeviste;
    const c = this.pl.platno, ukaz = new Map();
    c.style.cursor = 'grab';
    let roztec = 0;
    const mm = () => this.stav.sirka / this.pl.w;
    c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (x) {} ukaz.set(e.pointerId, [e.clientX, e.clientY]); if (ukaz.size === 2) { const p = [...ukaz.values()]; roztec = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); } });
    c.addEventListener('pointermove', e => {
      const p = ukaz.get(e.pointerId); if (!p) return;
      if (ukaz.size === 1) { this.stav.stred[0] -= (e.clientX - p[0]) * mm(); this.stav.stred[1] += (e.clientY - p[1]) * mm(); }
      ukaz.set(e.pointerId, [e.clientX, e.clientY]);
      if (ukaz.size === 2) { const q = [...ukaz.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (roztec > 5) this.priblizit(roztec / d); roztec = d; }
      this.omez(); this.stav.pohled = null; this.pl.prekresli();
    });
    const pust = e => ukaz.delete(e.pointerId);
    c.addEventListener('pointerup', pust); c.addEventListener('pointercancel', pust);
    c.addEventListener('wheel', e => {
      e.preventDefault();
      const r = c.getBoundingClientRect(), pred = this.naMm(e.clientX - r.left, e.clientY - r.top);
      this.priblizit(Math.exp(e.deltaY * 0.0012));
      const po = this.naMm(e.clientX - r.left, e.clientY - r.top);
      this.stav.stred[0] += pred[0] - po[0]; this.stav.stred[1] += pred[1] - po[1];
      this.omez(); this.stav.pohled = null; this.pl.prekresli();
    }, { passive: false });
  }
  naMm(px, py) { const m = this.pl.w / this.stav.sirka; return [(px - this.pl.w / 2) / m + this.stav.stred[0], -(py - this.pl.h / 2) / m + this.stav.stred[1]]; }
  priblizit(f) { this.stav.sirka = Math.max(2.5, Math.min(46, this.stav.sirka * f)); }
  omez() { const s = this.stav.stred; s[0] = Math.max(-20, Math.min(20, s[0])); s[1] = Math.max(-20, Math.min(20, s[1])); }

  nastav(z) {
    z = z || {};
    if (z.nalez) this.stav.nalez = NALEZY[z.nalez] ? z.nalez : 'zdrave';
    if (z.stupen != null) this.stav.stupen = z.stupen;
    if (z.pohled || z.siroke != null) {
      const p = POHLEDY[z.pohled || (z.siroke ? 'siroke' : 'zadni')];
      this.stav.stred = p.stred.slice(); this.stav.sirka = p.sirka; this.stav.pohled = z.pohled || (z.siroke ? 'siroke' : 'zadni');
    }
    this.stav.zvyrazni = null;
    if (this._ovl) this._ovl();
    this.pl.prekresli();
    this.naZmenu({});
  }

  ovladani(lista, spodek) {
    const POM = root.OKO_POM, h = POM.h, st = this.stav;
    const stavej = () => {
      lista.textContent = ''; spodek.textContent = '';
      const vyber = h('select', { class: 'vyber', 'aria-label': 'Nález', onchange: e => { st.nalez = e.target.value; st.zvyrazni = null; stavej(); this.pl.prekresli(); this.naZmenu({ uzivatel: true }); } },
        Object.keys(NALEZY).map(id => h('option', { value: id, text: NALEZY[id].nazev, selected: id === st.nalez })));
      lista.append(h('span', { class: 'nadpis', text: 'Oční pozadí' }), vyber,
        POM.prepinac(Object.keys(POHLEDY).map(id => [id, POHLEDY[id].nazev]), st.pohled, id => { this.nastav({ pohled: id }); }, 'Výřez'),
        h('span', { class: 'mezera' }),
        h('label', { class: 'tl tl-maly' }, h('input', { type: 'checkbox', checked: st.popisky, onchange: e => { st.popisky = e.target.checked; this.pl.prekresli(); } }), h('span', { text: 'Popisky' })));
      const N = NALEZY[st.nalez];
      if (N.stupne) spodek.append(POM.posuvnik({ nazev: 'Pokročilost', od: 0, do: 1, krok: 0.01, hodnota: st.stupen,
        format: x => POM.T(N.stupne[Math.min(3, Math.floor(x * 4))]), naZmenu: x => { st.stupen = x; this.pl.prekresli(); this.naZmenu({}); } }));
      spodek.append(h('span', { class: 'pozn', text: 'Tažením posouvejte, kolečkem nebo dvěma prsty přibližujte.' }));
    };
    this._ovl = stavej;
    stavej();
  }

  info(el) {
    const POM = root.OKO_POM, h = POM.h, N = NALEZY[this.stav.nalez];
    el.textContent = '';
    el.append(h('h3', { text: N.nazev }), h('p', { text: N.popis }),
      h('div', { class: 'legenda' }, N.legenda.map(l => h('button', { type: 'button', class: this.stav.zvyrazni === l.typ ? 'aktivni' : '', disabled: this.typy && !this.typy.has(l.typ), title: this.typy && !this.typy.has(l.typ) ? POM.T('V tomto stadiu ještě není vidět – zvyšte pokročilost') : null,
        onclick: () => { this.stav.zvyrazni = this.stav.zvyrazni === l.typ ? null : l.typ; this.pl.prekresli(); this.info(el); } },
        h('span', { class: 'barva-vzorek', style: 'background:' + l.barva }), h('b', { text: l.nazev }), ' – ', h('span', { text: l.text })))),
      h('p', { class: 'pozn', text: 'Klepnutím na položku ji na obrázku zvýrazníte.' }));
  }

  kresli() {
    const POM = root.OKO_POM, { ctx, w, h: vy } = this.pl, st = this.stav;
    if (!w) return;
    const vys = kresli(ctx, w, vy, { nalez: st.nalez, stupen: st.stupen, stred: st.stred, sirka: st.sirka });
    const P = vys.proj;
    this.typy = new Set(vys.znacky.map(z => z.typ));
    ctx.globalAlpha = 1;
    if (st.zvyrazni) {
      ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
      for (const z of vys.znacky) if (z.typ === st.zvyrazni) {
        const p = P(z.x, z.y), r = Math.max(9, z.r * P.m() + 5);
        ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(p[0], p[1], r + 1.5, 0, 7); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    if (st.popisky && w > 200) {
      const pop = (text, x, y, dx, dy) => {
        const p = P(x, y), t = POM.T(text);
        if (p[0] < 10 || p[1] < 10 || p[0] > w - 10 || p[1] > vy - 10) return;
        ctx.font = '600 12px system-ui, sans-serif';
        const sir = ctx.measureText(t).width + 12, lx = Math.max(4, Math.min(w - sir - 4, p[0] + dx - (dx < 0 ? sir : 0))), ly = Math.max(14, Math.min(vy - 10, p[1] + dy));
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(dx < 0 ? lx + sir : lx, ly); ctx.stroke();
        ctx.fillStyle = 'rgba(20,20,24,.78)'; ctx.beginPath(); ctx.roundRect(lx, ly - 11, sir, 22, 6); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(t, lx + 6, ly + 1);
      };
      pop('Terč zrakového nervu', TERC.x + 0.6, TERC.y - 0.5, 34, 46);
      pop('Žlutá skvrna (fovea)', 0, 0, -30, 52);
      const z = vys.znacky;
      const t = z.find(q => q.typ === 'tepna'), zi = z.find(q => q.typ === 'zila');
      if (t) pop('Tepna', t.x, t.y, -26, -30);
      if (zi) pop('Žíla', zi.x, zi.y, 28, -30);
      // orientace: pravé oko, nos vpravo
      ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(POM.T('← ke spánku'), 8, vy - 8);
      const tn = POM.T('k nosu →'); ctx.fillText(tn, w - ctx.measureText(tn).width - 8, vy - 8);
    }
  }
  velikost() { this.pl.prekresli(); }
}

root.OKO_POZADI = { NALEZY, TERC, kresli, textura, projPlocha, projTextura, cevniStrom, vahaOdchlipeni, Prohlizec, POHLEDY };
})(typeof self !== 'undefined' ? self : this);
