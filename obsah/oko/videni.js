/* Oko – simulátor vidění (WebGL). Scéna je složená ze tří vrstev podle vzdálenosti (dálka, 3 m, 40 cm),
 * takže se dá každá vrstva rozostřit podle toho, kam oko s danou vadou dokáže zaostřit. Výpadky zorného
 * pole se drží místa, kam se oko dívá (ukazatel myši nebo prst) – jako ve skutečnosti.
 */
(function (root) {
'use strict';
const POM = root.OKO_POM, h = POM.h, T = POM.T;
const SW = 1280, SH = 720;
const PX_NA_D = 2.2;                       // směrodatná odchylka rozmazání v pixelech scény na dioptrii rozostření
const VERGENCE = [0, 0.33, 2.5];           // vrstvy: dálka, 3 m, 40 cm

/* ---------- vady ----------
 * f(s) vrátí nastavení efektů pro sílu s (0–1). rozostreni(V) = dioptrie rozostření předmětu s vergencí V.
 */
const dio = (x, zn) => (zn || '') + POM.cislo(x, 1) + ' D';
const VADY = {
  zdrave: { nazev: 'Zdravé oko', skupina: 'Bez vady', popis: 'Ostrý obraz na všechny vzdálenosti, plné zorné pole, syté barvy.', f: () => ({}) },
  kratkozrakost: { nazev: 'Krátkozrakost', nemoc: 'kratkozrakost', skupina: 'Dioptrické vady', popis: 'Vzdálené věci jsou rozmazané, blízké ostré. Čím větší vada, tím blíž leží hranice ostrého vidění.',
    hodnota: s => dio(0.5 + 7.5 * s, '−'), f: s => ({ rozostreni: V => Math.max(0, 0.5 + 7.5 * s - V) }) },
  dalekozrakost: { nazev: 'Dalekozrakost', nemoc: 'dalekozrakost', skupina: 'Dioptrické vady', popis: 'Čočka musí pořád doostřovat. Na blízko už nestačí – blízké věci jsou rozmazané, při větší vadě i vzdálené. (Ukázka pro oko, které zvládne doostřit 3 dioptrie.)',
    hodnota: s => dio(1 + 6 * s, '+'), f: s => ({ rozostreni: V => Math.max(0, 1 + 6 * s + V - 3) }) },
  astigmatismus: { nazev: 'Astigmatismus', nemoc: 'astigmatismus', skupina: 'Dioptrické vady', popis: 'Obraz je roztažený jedním směrem na všechny vzdálenosti. Čáry v jednom směru jsou ostré, v kolmém rozmazané; světla mají paprsky.',
    hodnota: s => dio(0.5 + 3.5 * s), osa: true, f: (s, osa) => ({ rozostreni: () => 0.5 + 3.5 * s, smer: osa, jednim: true }) },
  presbyopie: { nazev: 'Vetchozrakost', nemoc: 'presbyopie', skupina: 'Dioptrické vady', popis: 'Do dálky ostře, ale čočka se už nedokáže vyklenout – telefon v ruce nebo kniha jsou rozmazané.',
    hodnota: s => T('{n} let', { n: Math.round(42 + 28 * s) }), f: s => ({ rozostreni: V => Math.max(0, V - (3.2 - 3 * s)) }) },
  sedy_zakal: { nazev: 'Šedý zákal', nemoc: 'sedy_zakal', skupina: 'Čočka', popis: 'Jako přes zamlžené, nažloutlé sklo: obraz je matný, barvy vybledlé a každé světlo oslňuje a má kolem sebe zář. Nejhorší je to v noci proti světlům aut.',
    hodnota: s => Math.round(s * 100) + ' %', f: s => ({ rozostreni: () => 0.3 + 1.6 * s, zavoj: 0.62 * s, tonovani: [1, 1 - 0.14 * s, 1 - 0.42 * s], zar: 2.6 * s, kontrast: 1 - 0.35 * s }) },
  glaukom: { nazev: 'Zelený zákal', nemoc: 'glaukom', skupina: 'Zrakový nerv', popis: 'Výpadky začínají v obloucích kolem středu a u nosu, později se zorné pole zužuje od okrajů. Střed zůstává ostrý, proto si nemocný dlouho ničeho nevšimne. Chybějící místa nejsou černá – mozek je zamlží a domyslí.',
    hodnota: s => Math.round(s * 100) + ' %', f: s => ({ tunel: [1.05 - 0.9 * s, 0.22, 0.55 + 0.3 * s], oblouk: s }) },
  neuritida: { nazev: 'Zánět zrakového nervu', nemoc: 'zanet_zrakoveho_nervu', skupina: 'Zrakový nerv', popis: 'Uprostřed je šedavá mlha, barvy jsou vybledlé – hlavně červená – a všechno je tmavší a méně kontrastní.',
    hodnota: s => Math.round(s * 100) + ' %', f: s => ({ stredSeda: s, sytost: 1 - 0.75 * s, jas: 1 - 0.3 * s, kontrast: 1 - 0.3 * s }) },
  vpmd: { nazev: 'Makulární degenerace', nemoc: 'vpmd', skupina: 'Sítnice', popis: 'Skvrna je přesně tam, kam se díváte – a hýbe se s pohledem. Rovné čáry kolem ní se vlní. Okraje zůstávají, takže se člověk v prostoru vyzná, ale nepřečte text a nepozná tvář.',
    hodnota: s => Math.round(s * 100) + ' %', f: s => ({ skotom: [0.035 + 0.2 * s, 0.07 + 0.05 * s, 0.55 + 0.4 * s], vlneni: 0.006 + 0.03 * s }) },
  diabeticka: { nazev: 'Diabetická retinopatie', nemoc: 'diabeticka_retinopatie', skupina: 'Sítnice', popis: 'V obraze plují tmavé skvrny od krvácení a některá místa jsou rozmazaná otokem sítnice. Skvrny se drží pohledu.',
    hodnota: s => Math.round(s * 100) + ' %', f: s => ({ skvrny: 0.25 + 0.75 * s, rozostreni: () => 0.3 + 0.9 * s, kontrast: 1 - 0.15 * s }) },
  odchlipeni: { nazev: 'Odchlípení sítnice', nemoc: 'odchlipeni_sitnice', skupina: 'Sítnice', popis: 'Na okraji se blýská, spustí se sprška tmavých teček a z jedné strany se nasouvá tmavá clona. Když dosáhne středu, je ostré vidění pryč. Tohle je důvod jet ihned na pohotovost.',
    hodnota: s => Math.round(s * 100) + ' %', animace: true, f: s => ({ clona: s, zakalky: 0.5 + 0.5 * s, blesky: 1, sprska: true }) },
  zakalky: { nazev: 'Mušky (sklivcové zákalky)', nemoc: 'sklivcove_zakalky', skupina: 'Sítnice', popis: 'Průsvitné tečky, vlákna a pavučinky plují v zorném poli. Když pohnete okem, doplouvají se zpožděním. Nejvíc jsou vidět proti světlé obloze.',
    hodnota: s => Math.round(s * 100) + ' %', animace: true, f: s => ({ zakalky: 0.25 + 0.75 * s }) },
  rp: { nazev: 'Pigmentová degenerace sítnice', nemoc: 'retinitis_pigmentosa', skupina: 'Sítnice', popis: 'Tunelové vidění: vidět je jen úzký střed. Za šera a v noci nevidí oko skoro nic – zkuste noční scénu.',
    hodnota: s => Math.round(s * 100) + ' %', f: (s, osa, noc) => ({ tunel: [0.62 - 0.52 * s, 0.1, 0.96], jas: noc ? 1 - 0.8 * s : 1 - 0.15 * s }) },
  hemianopsie: { nazev: 'Výpadek poloviny zorného pole', cast: 'zrakova_draha', skupina: 'Mozek', popis: 'Po mozkové mrtvici může vypadnout stejná polovina zorného pole obou očí. Člověk vidí jen to, co je na jedné straně od místa, kam se dívá – a o výpadku často neví.',
    hodnota: s => T(s < 0.5 ? 'levá polovina' : 'pravá polovina'), f: s => ({ pul: s < 0.5 ? -1 : 1 }) },
  aura: { nazev: 'Zraková aura při migréně', nemoc: 'ocni_migrena', skupina: 'Mozek', popis: 'Mihotavý klikatý oblouk se pomalu rozrůstá od středu k okraji; uvnitř není vidět. Po 20 minutách zmizí.',
    hodnota: s => T('{n}. minuta', { n: Math.round(2 + 23 * s) }), animace: true, f: s => ({ aura: s }) },
  suche_oko: { nazev: 'Suché oko', nemoc: 'suche_oko', skupina: 'Povrch oka', popis: 'Slzný film se mezi mrknutími trhá: obraz se postupně rozmazává a mrknutím se na chvíli vyjasní.',
    hodnota: s => Math.round(s * 100) + ' %', animace: true, f: (s, osa, noc, cas) => { const faze = (cas % 4.2) / 4.2; return { rozostreni: () => (0.2 + 2.6 * s) * Math.pow(faze, 1.6), mrknuti: faze > 0.965 ? 1 : 0, zar: 0.5 * s * faze }; } },
  keratokonus: { nazev: 'Keratokonus', nemoc: 'keratokonus', skupina: 'Povrch oka', popis: 'Nepravidelná rohovka vytváří několik posunutých obrazů přes sebe („duchy“) a z každého světla dělá šmouhu s paprsky.',
    hodnota: s => Math.round(s * 100) + ' %', f: s => ({ duchove: 0.2 + 0.8 * s, rozostreni: () => 0.4 + 1.2 * s, zar: 1.2 * s, smer: 100, jednim: false }) },
  dvojite: { nazev: 'Dvojité vidění', nemoc: 'silhani', skupina: 'Souhra očí', popis: 'Když se jedno oko náhle uchýlí, mozek dostane dva různé obrazy a neumí je spojit. Po zakrytí jednoho oka dvojité vidění zmizí.',
    hodnota: s => Math.round(2 + 14 * s) + '°', f: s => ({ dvoj: [0.012 + 0.09 * s, 0.004 + 0.02 * s] }) },
  tupozrakost: { nazev: 'Tupozrakost', nemoc: 'tupozrakost', skupina: 'Souhra očí', popis: 'Tupozraké oko vidí neostře a málo kontrastně i s dokonalými brýlemi – chyba není v optice, ale ve zpracování obrazu v mozku. Drobná písmena vedle sebe splývají.',
    hodnota: s => Math.round(s * 100) + ' %', f: s => ({ rozostreni: () => 0.8 + 3 * s, kontrast: 1 - 0.3 * s }) },
  barvy_deuter: { nazev: 'Barvocit: chybí zelené čípky', nemoc: 'barvoslepost', skupina: 'Barvy', popis: 'Deuteranopie – zelené čípky chybějí úplně. Slabší a mnohem častější obdobou je posunutá citlivost zelených čípků (deuteranomálie), nejčastější porucha barvocitu vůbec. Červená, zelená, oranžová a hnědá splývají do žlutohnědých odstínů.',
    f: () => ({ matice: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881] }) },
  barvy_protan: { nazev: 'Barvocit: chybí červené čípky', nemoc: 'barvoslepost', skupina: 'Barvy', popis: 'Protanopie: červená je tmavá, skoro černá, a splývá se zelenou a hnědou.',
    f: () => ({ matice: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998] }) },
  barvy_tritan: { nazev: 'Barvocit: chybí modré čípky', nemoc: 'barvoslepost', skupina: 'Barvy', popis: 'Vzácná tritanopie: modrá splývá se zelenou a žlutá s růžovou.',
    f: () => ({ matice: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900] }) },
  barvy_achromat: { nazev: 'Barvocit: úplná barvoslepost', nemoc: 'barvoslepost', skupina: 'Barvy', popis: 'Velmi vzácná achromatopsie: svět jen v odstínech šedi, navíc neostře a s oslněním na světle.',
    f: () => ({ sytost: 0, rozostreni: () => 1.2, zar: 0.8 }) }
};

const OBRAZY = { ulice: 'Ulice ve dne', noc: 'Noční jízda', cteni: 'Čtení', trh: 'Barvy na trhu', kamera: '📷 Kamera', fotka: '🖼️ Vlastní obrázek' };

/* ---------- kreslené scény: každá vrátí tři plátna [dálka, 3 m, 40 cm] ---------- */

function vrstva() { const c = document.createElement('canvas'); c.width = SW; c.height = SH; return c; }
function tvar(x, barva, body) { x.fillStyle = barva; x.beginPath(); body.forEach((b, i) => i ? x.lineTo(b[0], b[1]) : x.moveTo(b[0], b[1])); x.closePath(); x.fill(); }
function kruh(x, cx, cy, r, barva) { x.fillStyle = barva; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
function elipsa(x, cx, cy, rx, ry, barva, uhel) { x.fillStyle = barva; x.beginPath(); x.ellipse(cx, cy, rx, ry, uhel || 0, 0, 7); x.fill(); }
function obdelnik(x, l, t, w, hh, barva, r) { x.fillStyle = barva; x.beginPath(); if (r) x.roundRect(l, t, w, hh, r); else x.rect(l, t, w, hh); x.fill(); }
function napis(x, text, px, py, vel, barva, zar, tucne) { x.font = `${tucne === false ? '' : 'bold '}${vel}px Arial, Helvetica, sans-serif`; x.fillStyle = barva; x.textAlign = zar || 'center'; x.textBaseline = 'middle'; x.fillText(text, px, py); }
function zare(x, cx, cy, r, barva) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, barva); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
function prechod(x, l, t, w, hh, barvy) { const g = x.createLinearGradient(0, t, 0, t + hh); barvy.forEach((b, i) => g.addColorStop(i / (barvy.length - 1), b)); x.fillStyle = g; x.fillRect(l, t, w, hh); }

function postava(x, cx, zem, vyska, bunda) {
  const m = vyska / 430, hl = zem - vyska + 46 * m;
  obdelnik(x, cx - 34 * m, zem - 190 * m, 30 * m, 190 * m, '#2f3b52', 8 * m); obdelnik(x, cx + 4 * m, zem - 190 * m, 30 * m, 190 * m, '#2a3549', 8 * m);
  obdelnik(x, cx - 42 * m, zem - 14 * m, 44 * m, 14 * m, '#1c1c1c', 5 * m); obdelnik(x, cx + 2 * m, zem - 14 * m, 44 * m, 14 * m, '#1c1c1c', 5 * m);
  obdelnik(x, cx - 56 * m, zem - 345 * m, 112 * m, 175 * m, bunda, 26 * m);
  obdelnik(x, cx - 76 * m, zem - 335 * m, 26 * m, 150 * m, bunda, 12 * m); obdelnik(x, cx + 50 * m, zem - 335 * m, 26 * m, 150 * m, bunda, 12 * m);
  kruh(x, cx - 63 * m, zem - 180 * m, 13 * m, '#e9b998'); kruh(x, cx + 63 * m, zem - 180 * m, 13 * m, '#e9b998');
  obdelnik(x, cx - 13 * m, hl + 30 * m, 26 * m, 22 * m, '#dba987');
  kruh(x, cx, hl, 42 * m, '#efc4a2');
  x.fillStyle = '#5a3a22'; x.beginPath(); x.arc(cx, hl - 6 * m, 44 * m, Math.PI * 1.02, Math.PI * 1.98); x.quadraticCurveTo(cx, hl - 30 * m, cx - 44 * m, hl - 4 * m); x.fill();
  kruh(x, cx - 15 * m, hl - 2 * m, 5.5 * m, '#fff'); kruh(x, cx + 15 * m, hl - 2 * m, 5.5 * m, '#fff'); kruh(x, cx - 15 * m, hl - 2 * m, 3 * m, '#2b2b2b'); kruh(x, cx + 15 * m, hl - 2 * m, 3 * m, '#2b2b2b');
  x.strokeStyle = '#5a3a22'; x.lineWidth = 2.5 * m; x.beginPath(); x.moveTo(cx - 22 * m, hl - 12 * m); x.lineTo(cx - 8 * m, hl - 13 * m); x.moveTo(cx + 8 * m, hl - 13 * m); x.lineTo(cx + 22 * m, hl - 12 * m); x.stroke();
  x.strokeStyle = '#a5503f'; x.lineWidth = 3 * m; x.lineCap = 'round'; x.beginPath(); x.arc(cx, hl + 10 * m, 15 * m, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
  x.strokeStyle = '#c99a7c'; x.lineWidth = 2 * m; x.beginPath(); x.moveTo(cx, hl + 2 * m); x.lineTo(cx - 3 * m, hl + 10 * m); x.stroke();
}

function strom(x, cx, zem, v, barva) {
  obdelnik(x, cx - v * 0.04, zem - v * 0.45, v * 0.08, v * 0.45, '#6b4a2f');
  kruh(x, cx, zem - v * 0.62, v * 0.3, barva); kruh(x, cx - v * 0.2, zem - v * 0.48, v * 0.22, barva); kruh(x, cx + v * 0.2, zem - v * 0.5, v * 0.24, barva);
}

const SCENY = {
  ulice() {
    const A = vrstva(), B = vrstva(), C = vrstva(), a = A.getContext('2d'), b = B.getContext('2d'), c = C.getContext('2d');
    prechod(a, 0, 0, SW, 450, ['#74b9ee', '#cfe9fa']);
    for (const m of [[190, 95, 1], [560, 60, 0.7], [960, 120, 1.2]]) { elipsa(a, m[0], m[1], 90 * m[2], 26 * m[2], '#fff'); elipsa(a, m[0] - 50 * m[2], m[1] + 12 * m[2], 60 * m[2], 20 * m[2], '#fff'); elipsa(a, m[0] + 55 * m[2], m[1] + 10 * m[2], 70 * m[2], 22 * m[2], '#fff'); }
    tvar(a, '#9fc79a', [[0, 430], [180, 380], [420, 410], [640, 372], [900, 405], [1100, 365], [1280, 400], [1280, 470], [0, 470]]);
    obdelnik(a, 0, 440, SW, 280, '#86b06c');
    tvar(a, '#c9c3b6', [[640, 440], [150, 720], [0, 720], [0, 620]]); tvar(a, '#c9c3b6', [[640, 440], [1130, 720], [1280, 720], [1280, 620]]);
    tvar(a, '#70747a', [[625, 440], [655, 440], [1040, 720], [240, 720]]);
    for (let i = 0; i < 7; i++) { const t0 = i / 7, t1 = t0 + 0.07, y0 = 440 + 280 * t0 * t0, y1 = 440 + 280 * t1 * t1; tvar(a, '#f1f1ec', [[640 - 3 * t0 * 4, y0], [640 + 3 * t0 * 4, y0], [640 + 4 * t1 * 5, y1], [640 - 4 * t1 * 5, y1]]); }
    for (let i = 0; i < 6; i++) { const y0 = 640 + i * 13; tvar(a, '#f3f3ee', [[300 + i * 2 - (y0 - 640) * 1.4, y0], [980 - i * 2 + (y0 - 640) * 1.4, y0], [980 + (y0 - 632) * 1.4, y0 + 8], [300 - (y0 - 632) * 1.4, y0 + 8]]); }
    // domy podél ulice (vzdalují se k úběžníku)
    const dum = (x0, sir, vys, barva, strecha, napisT) => {
      obdelnik(a, x0, 440 - vys, sir, vys + 6, barva); tvar(a, strecha, [[x0 - 8, 440 - vys], [x0 + sir / 2, 440 - vys - sir * 0.32], [x0 + sir + 8, 440 - vys]]);
      const n = Math.max(2, Math.round(sir / 44));
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) obdelnik(a, x0 + (i + 0.3) * sir / n, 440 - vys + 16 + j * vys * 0.42, sir / n * 0.42, vys * 0.24, '#dcefff');
      if (napisT) { obdelnik(a, x0 + 8, 440 - vys * 0.36, sir - 16, 22, '#7a2f22'); napis(a, napisT, x0 + sir / 2, 440 - vys * 0.36 + 11, 15, '#fff'); }
    };
    dum(40, 190, 190, '#e9d3a8', '#a34a35', 'PEKAŘSTVÍ'); dum(250, 130, 150, '#d7dfe6', '#5b6570'); dum(400, 90, 108, '#efc9b0', '#8a4433'); dum(505, 62, 74, '#e4e0c8', '#6a5a4a');
    dum(1050, 200, 205, '#d9c8e2', '#5a4a6a', 'LÉKÁRNA'); dum(900, 130, 150, '#f1e2b6', '#a34a35'); dum(790, 92, 104, '#cfe1d0', '#5b6570');
    // kostelní věž s hodinami
    obdelnik(a, 700, 300, 46, 146, '#f2ece0'); tvar(a, '#4d6a58', [[694, 300], [723, 232], [752, 300]]); kruh(a, 723, 334, 15, '#fff'); a.strokeStyle = '#222'; a.lineWidth = 2; a.beginPath(); a.arc(723, 334, 15, 0, 7); a.moveTo(723, 334); a.lineTo(723, 323); a.moveTo(723, 334); a.lineTo(731, 338); a.stroke();
    // autobus v dálce a směrová tabule
    obdelnik(a, 603, 418, 62, 34, '#c8382c', 5); obdelnik(a, 608, 423, 52, 12, '#cfe6fa', 2); obdelnik(a, 618, 438, 30, 11, '#f6e27a', 2); napis(a, '22', 633, 444, 10, '#222'); kruh(a, 613, 452, 4, '#222'); kruh(a, 655, 452, 4, '#222');
    obdelnik(a, 826, 352, 4, 90, '#777'); obdelnik(a, 780, 338, 96, 28, '#1f5fb0', 3); napis(a, 'CENTRUM ↑', 828, 353, 14, '#fff');
    for (const s of [[590, 440, 44], [560, 446, 60], [690, 442, 40], [742, 448, 64]]) strom(a, s[0], s[1], s[2], '#4f8a45');
    // střední vzdálenost: člověk, cedule s názvem ulice, semafor
    strom(b, 150, 705, 420, '#3f7d3a');
    obdelnik(b, 316, 250, 9, 460, '#6a6f75'); obdelnik(b, 232, 256, 180, 46, '#1d4f9c', 5); obdelnik(b, 236, 260, 172, 38, '#2a66c0', 4); napis(b, 'Lipová', 322, 280, 27, '#fff');
    obdelnik(b, 1130, 180, 10, 530, '#4a4f55'); obdelnik(b, 1108, 150, 54, 138, '#22262b', 8); kruh(b, 1135, 176, 17, '#5a1512'); kruh(b, 1135, 219, 17, '#5c4a12'); kruh(b, 1135, 262, 17, '#2ee06a'); zare(b, 1135, 262, 34, 'rgba(60,255,130,.45)');
    postava(b, 930, 708, 440, '#c8553a');
    // blízko: ruka s telefonem
    c.save(); c.translate(430, 420); c.rotate(-0.09);
    obdelnik(c, 0, 0, 262, 470, '#17191d', 30); obdelnik(c, 10, 12, 242, 440, '#f6f7f9', 20);
    obdelnik(c, 10, 12, 242, 46, '#2a66c0', 20); obdelnik(c, 10, 40, 242, 18, '#2a66c0'); napis(c, 'Jana', 60, 36, 19, '#fff', 'left'); napis(c, '14:32', 240, 36, 15, '#dbe8ff', 'right', false);
    const bublina = (y, text, moje) => { const sir = 12 + text.length * 8.2; obdelnik(c, moje ? 242 - sir : 20, y, sir, 30, moje ? '#cfe9c8' : '#e6e9ee', 12); napis(c, text, moje ? 248 - sir : 26, y + 15, 15, '#1c1c1c', 'left', false); };
    bublina(74, 'Ahoj! Kdy dorazíš?', false); bublina(112, 'V 17:30 u kina', true); bublina(150, 'Dobře, koupím lístky', false); bublina(188, 'Řada 7, sedadla 12 a 13', false); bublina(226, 'Díky, těším se', true);
    napis(c, 'Zpráva…', 30, 418, 13, '#8a9099', 'left', false);
    c.restore();
    c.fillStyle = '#e9b998'; c.beginPath(); c.ellipse(400, 690, 70, 150, 0.5, 0, 7); c.fill(); c.beginPath(); c.ellipse(700, 640, 34, 110, -0.25, 0, 7); c.fill(); c.beginPath(); c.ellipse(560, 760, 190, 90, 0, 0, 7); c.fill();
    return [A, B, C];
  },
  noc() {
    const A = vrstva(), B = vrstva(), C = vrstva(), a = A.getContext('2d'), b = B.getContext('2d'), c = C.getContext('2d');
    prechod(a, 0, 0, SW, 430, ['#04060d', '#101a30']); obdelnik(a, 0, 425, SW, 295, '#0b0d10');
    for (let i = 0; i < 70; i++) kruh(a, (i * 197.3) % SW, (i * 83.7) % 300, i % 7 === 0 ? 1.6 : 0.9, '#cfd8ea');
    kruh(a, 1040, 110, 34, '#e9e6d2'); zare(a, 1040, 110, 110, 'rgba(230,230,200,.18)');
    tvar(a, '#1b1d21', [[622, 430], [658, 430], [1100, 720], [180, 720]]);
    const sv = a.createLinearGradient(0, 720, 0, 470); sv.addColorStop(0, 'rgba(255,240,200,.28)'); sv.addColorStop(1, 'rgba(255,240,200,0)'); a.fillStyle = sv; tvar(a, sv, [[420, 720], [860, 720], [700, 480], [600, 480]]);
    for (let i = 0; i < 7; i++) { const t0 = i / 7, t1 = t0 + 0.07, y0 = 430 + 290 * t0 * t0, y1 = 430 + 290 * t1 * t1; tvar(a, '#d9d9cf', [[640 - 12 * t0, y0], [640 + 12 * t0, y0], [640 + 20 * t1, y1], [640 - 20 * t1, y1]]); }
    tvar(a, '#c9c9bd', [[624, 430], [627, 430], [215, 720], [196, 720]]); tvar(a, '#c9c9bd', [[653, 430], [656, 430], [1084, 720], [1065, 720]]);
    for (const d of [[60, 230, 190], [270, 190, 150], [960, 260, 215], [1150, 200, 160]]) { obdelnik(a, d[0], 430 - d[2], d[1], d[2], '#0d1220'); for (let i = 0; i < 9; i++) if ((i * 7 + d[0]) % 3) obdelnik(a, d[0] + 16 + (i % 3) * d[1] / 3.3, 430 - d[2] + 18 + Math.floor(i / 3) * d[2] / 3.4, 26, 30, i % 2 ? '#f2cf6e' : '#e6a94a'); }
    // pouliční lampy podél pravé strany
    for (let i = 0; i < 6; i++) { const t = 1 - i / 6, x0 = 700 + 420 * t * t, y0 = 395 - 170 * t * t, r = 3 + 9 * t; a.strokeStyle = '#2c3038'; a.lineWidth = 1 + 4 * t; a.beginPath(); a.moveTo(x0 + 26 * t, 430 + 250 * t * t); a.lineTo(x0 + 26 * t, y0); a.lineTo(x0, y0); a.stroke(); zare(a, x0, y0, r * 7, 'rgba(255,190,90,.55)'); kruh(a, x0, y0, r, '#fff3c8'); }
    // protijedoucí auto
    obdelnik(a, 486, 398, 136, 62, '#0c0e12', 14); zare(a, 510, 440, 120, 'rgba(255,250,225,.75)'); zare(a, 598, 440, 120, 'rgba(255,250,225,.75)'); kruh(a, 510, 440, 15, '#fffef4'); kruh(a, 598, 440, 15, '#fffef4');
    // auto před námi – koncová světla
    obdelnik(a, 668, 428, 62, 34, '#0d0f13', 7); zare(a, 676, 450, 26, 'rgba(255,40,30,.8)'); zare(a, 722, 450, 26, 'rgba(255,40,30,.8)'); kruh(a, 676, 450, 5, '#ff5a4a'); kruh(a, 722, 450, 5, '#ff5a4a');
    // semafor a značka
    obdelnik(a, 842, 300, 26, 66, '#15171b', 5); kruh(a, 855, 350, 8, '#3cff8a'); zare(a, 855, 350, 46, 'rgba(60,255,140,.6)'); obdelnik(a, 852, 366, 5, 66, '#2a2d33');
    kruh(b, 1010, 330, 46, '#d8d8d2'); kruh(b, 1010, 330, 46, '#c92a22'); kruh(b, 1010, 330, 34, '#f2f2ec'); napis(b, '50', 1010, 332, 36, '#151515'); obdelnik(b, 1005, 376, 10, 250, '#3a3d43');
    // palubní deska
    c.fillStyle = '#07080a'; c.beginPath(); c.moveTo(0, 720); c.lineTo(0, 620); c.quadraticCurveTo(640, 520, 1280, 620); c.lineTo(1280, 720); c.fill();
    c.strokeStyle = '#131519'; c.lineWidth = 34; c.beginPath(); c.arc(430, 830, 250, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
    kruh(c, 430, 668, 62, '#0e1117'); c.strokeStyle = '#3aa7ff'; c.lineWidth = 3; c.beginPath(); c.arc(430, 668, 58, Math.PI * 0.8, Math.PI * 2.2); c.stroke();
    for (let i = 0; i <= 8; i++) { const u = Math.PI * (0.8 + 1.4 * i / 8); napis(c, String(i * 20), 430 + Math.cos(u) * 43, 668 + Math.sin(u) * 43, 10, '#bfe0ff'); }
    c.strokeStyle = '#ff5a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(430, 668); c.lineTo(430 + Math.cos(Math.PI * 1.24) * 46, 668 + Math.sin(Math.PI * 1.24) * 46); c.stroke();
    obdelnik(c, 770, 640, 190, 54, '#0c1016', 8); napis(c, '50 km/h', 800, 667, 21, '#58d6ff', 'left'); napis(c, '22:15', 945, 667, 15, '#9fb6c9', 'right', false);
    return [A, B, C];
  },
  cteni() {
    const A = vrstva(), B = vrstva(), C = vrstva(), a = A.getContext('2d'), b = B.getContext('2d'), c = C.getContext('2d');
    prechod(a, 0, 0, SW, SH, ['#e9dfcf', '#d8cab4']);
    obdelnik(a, 120, 70, 330, 300, '#fbfbf6', 4); prechod(a, 136, 86, 298, 268, ['#8ec9f5', '#d9eefb']); obdelnik(a, 281, 86, 8, 268, '#fbfbf6'); obdelnik(a, 136, 216, 298, 8, '#fbfbf6'); tvar(a, '#86b06c', [[136, 300], [230, 270], [340, 296], [434, 268], [434, 354], [136, 354]]);
    kruh(a, 860, 170, 76, '#3a2c20'); kruh(a, 860, 170, 66, '#fbf8ee'); for (let i = 0; i < 12; i++) { const u = i / 12 * 6.283 - 1.571; napis(a, String(i || 12), 860 + Math.cos(u) * 52, 170 + Math.sin(u) * 52, 13, '#222'); }
    a.strokeStyle = '#222'; a.lineCap = 'round'; a.lineWidth = 5; a.beginPath(); a.moveTo(860, 170); a.lineTo(884, 148); a.stroke(); a.lineWidth = 3; a.beginPath(); a.moveTo(860, 170); a.lineTo(860, 118); a.stroke();
    obdelnik(a, 1030, 96, 170, 120, '#6a4a34', 3); obdelnik(a, 1040, 106, 150, 100, '#f0e2c6'); napis(a, 'DOMOV', 1115, 150, 24, '#7a2f22');
    obdelnik(a, 0, 500, SW, 220, '#8a6242');
    obdelnik(b, 0, 470, SW, 250, '#9a7150'); obdelnik(b, 0, 470, SW, 14, '#7d5a3e');
    obdelnik(b, 1010, 330, 16, 150, '#4a4a4a'); tvar(b, '#f2d27a', [[950, 250], [1086, 250], [1120, 340], [916, 340]]); zare(b, 1018, 350, 190, 'rgba(255,225,150,.35)');
    obdelnik(b, 150, 400, 110, 82, '#e9eef2', 10); obdelnik(b, 160, 392, 90, 14, '#6a3f24', 6); b.strokeStyle = '#e9eef2'; b.lineWidth = 12; b.beginPath(); b.arc(268, 440, 24, -1.2, 1.2); b.stroke();
    // kniha
    c.save(); c.translate(640, 440);
    tvar(c, '#5a3526', [[-470, -190], [470, -190], [520, 290], [-520, 290]]);
    tvar(c, '#fbf8ee', [[-450, -180], [0, -170], [0, 280], [-496, 280]]); tvar(c, '#f6f2e4', [[0, -170], [450, -180], [496, 280], [0, 280]]);
    const sg = c.createLinearGradient(-40, 0, 40, 0); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.5, 'rgba(0,0,0,.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sg; c.fillRect(-40, -175, 80, 455);
    const text = ['Oko je orgán, který přeměňuje', 'světlo na nervové signály. Paprsky', 'procházejí rohovkou a čočkou a na', 'sítnici vytvářejí převrácený obraz.', 'Odtud putuje informace zrakovým', 'nervem až do týlního laloku mozku,', 'kde teprve vzniká to, co vidíme.'];
    napis(c, 'Kapitola první', -235, -138, 30, '#2b2118');
    text.forEach((r, i) => napis(c, r, -440, -86 + i * 30, 19, '#2b2118', 'left', false));
    ['Drobné písmo v příbalovém letáku bývá', 'první, co po čtyřicítce přestaneme číst.', 'Užívejte 1 tabletu 2× denně po jídle.'].forEach((r, i) => napis(c, r, -440, 150 + i * 22, 13, '#3a2e22', 'left', false));
    napis(c, 'Jak vidíme', 235, -138, 30, '#2b2118');
    ['Rohovka zajistí dvě třetiny lomu', 'světla, čočka zbytek doladí podle', 'vzdálenosti předmětu. Duhovka řídí', 'množství světla jako clona.'].forEach((r, i) => napis(c, r, 30, -86 + i * 30, 19, '#2b2118', 'left', false));
    obdelnik(c, 60, 60, 330, 170, '#e6eef2', 6); kruh(c, 225, 145, 62, '#fff'); kruh(c, 225, 145, 34, '#6b4424'); kruh(c, 225, 145, 15, '#111'); napis(c, 'obr. 1 – oko zepředu', 225, 248, 12, '#3a2e22', 'center', false);
    napis(c, '12', -440, 262, 11, '#3a2e22', 'left', false); napis(c, '13', 440, 262, 11, '#3a2e22', 'right', false);
    c.restore();
    return [A, B, C];
  },
  trh() {
    const A = vrstva(), B = vrstva(), C = vrstva(), a = A.getContext('2d'), b = B.getContext('2d');
    prechod(a, 0, 0, SW, 400, ['#74b9ee', '#d6ecfb']); obdelnik(a, 0, 390, SW, 330, '#b9b3a6');
    for (const d of [[0, 260, 250, '#e9d3a8'], [250, 200, 200, '#d7dfe6'], [900, 220, 230, '#efc9b0'], [1110, 170, 190, '#d9c8e2']]) { obdelnik(a, d[0], 400 - d[2], d[1], d[2], d[3]); for (let i = 0; i < 6; i++) obdelnik(a, d[0] + 24 + (i % 3) * d[1] / 3.2, 400 - d[2] + 24 + Math.floor(i / 3) * 84, 34, 46, '#dcefff'); }
    strom(a, 520, 400, 150, '#4f8a45'); strom(a, 800, 404, 120, '#5b9a4a');
    // stánek s markýzou
    for (let i = 0; i < 16; i++) tvar(b, i % 2 ? '#d63a2f' : '#f7f3ea', [[60 + i * 72.5, 130], [132.5 + i * 72.5, 130], [140 + i * 72.5, 210], [52 + i * 72.5, 210]]);
    obdelnik(b, 70, 130, 12, 470, '#6a4a34'); obdelnik(b, 1198, 130, 12, 470, '#6a4a34'); obdelnik(b, 50, 420, 1180, 240, '#7b5536'); obdelnik(b, 50, 420, 1180, 16, '#5d3f27');
    const bedna = (x0, y0, barvy, pocet, r, cena, nazev) => {
      obdelnik(b, x0, y0, 250, 150, '#b98a5c', 6); obdelnik(b, x0 + 8, y0 + 8, 234, 134, '#8a6240', 4);
      let s = x0 * 13 + y0;
      for (let i = 0; i < pocet; i++) { s = (s * 1664525 + 1013904223) >>> 0; const px = x0 + 26 + (s % 200), py = y0 + 26 + ((s >>> 9) % 100), col = barvy[(s >>> 17) % barvy.length]; kruh(b, px, py, r, col); kruh(b, px - r * 0.3, py - r * 0.3, r * 0.28, 'rgba(255,255,255,.35)'); }
      obdelnik(b, x0 + 150, y0 - 16, 96, 42, '#fbfbf2', 4); napis(b, nazev, x0 + 198, y0 - 2, 13, '#222'); napis(b, cena, x0 + 198, y0 + 15, 14, '#b3261e');
    };
    bedna(90, 260, ['#d8261c', '#c41f18', '#e2382c'], 46, 24, '39 Kč', 'JABLKA'); bedna(370, 260, ['#5fb33a', '#6cc044', '#4fa32e'], 46, 24, '35 Kč', 'JABLKA');
    bedna(650, 260, ['#f28a1e', '#f59a2c', '#ea7c12'], 44, 25, '45 Kč', 'POMERANČE'); bedna(930, 260, ['#6a2f8a', '#7c3aa0', '#55246f'], 120, 11, '89 Kč', 'HROZNY');
    bedna(90, 470, ['#d8261c', '#5fb33a', '#d8261c', '#3f8f2a', '#e2382c'], 60, 19, '49 Kč', 'RAJČATA'); bedna(370, 470, ['#f4d13a', '#efc62c', '#f8dc55'], 30, 28, '32 Kč', 'CITRONY');
    bedna(650, 470, ['#8a5a2c', '#9a6836', '#7c4f24'], 50, 20, '25 Kč', 'BRAMBORY'); bedna(930, 470, ['#e84a8a', '#f06aa0', '#ff8fb5', '#d8261c'], 70, 15, '59 Kč', 'MALINY');
    // semafor u silnice
    obdelnik(b, 1228, 230, 44, 120, '#22262b', 8); kruh(b, 1250, 254, 15, '#ff3b2f'); kruh(b, 1250, 290, 15, '#5c4a12'); kruh(b, 1250, 326, 15, '#1c5a30'); zare(b, 1250, 254, 30, 'rgba(255,60,40,.5)');
    return [A, B, C];
  }
};

/* ---------- shadery ---------- */

const VS = 'attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
const FS_ROZMAZ = `precision mediump float; varying vec2 uv; uniform sampler2D t; uniform vec2 krok; uniform float sigma;
void main(){ if (sigma < 0.25) { gl_FragColor = texture2D(t, uv); return; }
  float st = max(1.0, sigma * 3.0 / 12.0); vec4 s = vec4(0.0); float w = 0.0;
  for (int i = -12; i <= 12; i++) { float d = float(i) * st; float g = exp(-d * d / (2.0 * sigma * sigma)); s += texture2D(t, uv + krok * d) * g; w += g; }
  gl_FragColor = s / w; }`;
const FS_SLOZ = `precision mediump float; varying vec2 uv; uniform sampler2D a, b, c;
void main(){ vec4 A = texture2D(a, uv), B = texture2D(b, uv), C = texture2D(c, uv); vec3 k = A.rgb; k = B.rgb + k * (1.0 - B.a); k = C.rgb + k * (1.0 - C.a); gl_FragColor = vec4(k, 1.0); }`;
const FS_JAS = `precision mediump float; varying vec2 uv; uniform sampler2D t;
void main(){ vec3 k = texture2D(t, uv).rgb; float l = max(k.r, max(k.g, k.b)); gl_FragColor = vec4(k * smoothstep(0.62, 0.98, l), 1.0); }`;
const FS_VYSLEDEK = `precision highp float; varying vec2 uv;
uniform sampler2D ostry, obraz, mlha, zarT;
uniform vec2 pohled; uniform float pomer, cas, porovnat;
uniform float zavoj, zar, kontrast, sytost, jas, vlneni, skvrny, clona, pul, duchove, stredSeda, mrknuti, oblouk;
uniform vec3 tonovani, skotom, tunel; uniform vec2 dvoj; uniform mat3 matice;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sum(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ return 0.5 * sum(p) + 0.3 * sum(p * 2.1 + 7.3) + 0.2 * sum(p * 4.3 + 1.7); }
void main(){
  vec2 q = vec2(uv.x, 1.0 - uv.y);
  if (porovnat > 0.5 && uv.x < 0.5) { gl_FragColor = vec4(texture2D(ostry, q).rgb, 1.0); return; }
  vec2 d = (q - pohled) * vec2(pomer, 1.0); float r = length(d);
  vec2 w = q;
  if (vlneni > 0.0) { float sila = vlneni * exp(-r * r / (2.0 * (skotom.x + 0.07) * (skotom.x + 0.07)));
    w += sila * vec2(sum(d * 9.0 + 3.1) - 0.5, sum(d * 9.0 + 17.7) - 0.5) * 2.0; }
  vec3 k = texture2D(obraz, w).rgb;
  if (duchove > 0.0) { k = k * (1.0 - 0.55 * duchove) + duchove * (0.24 * texture2D(obraz, w + vec2(0.016, -0.011) * duchove).rgb
    + 0.17 * texture2D(obraz, w + vec2(-0.011, -0.022) * duchove).rgb + 0.14 * texture2D(obraz, w + vec2(0.006, 0.027) * duchove).rgb); }
  if (dvoj.x > 0.0) k = 0.5 * k + 0.5 * texture2D(obraz, w + dvoj).rgb;
  vec3 m = texture2D(mlha, w).rgb;
  if (zar > 0.0) { vec3 z = texture2D(zarT, w).rgb; if (duchove > 0.0) z = 0.5 * z + 0.25 * texture2D(zarT, w + vec2(0.03, 0.05) * duchove).rgb + 0.25 * texture2D(zarT, w - vec2(0.02, 0.06) * duchove).rgb; k += z * zar; }
  if (zavoj > 0.0) k = mix(k, vec3(0.78, 0.76, 0.7) * (0.35 + 0.65 * dot(m, vec3(0.33))) + 0.25, zavoj);
  k *= tonovani;
  k = mix(vec3(0.5), k, kontrast);
  k = pow(max(matice * pow(max(k, 0.0), vec3(2.2)), 0.0), vec3(1.0 / 2.2));   // záměna barev se počítá v lineárním světle
  float l = dot(k, vec3(0.299, 0.587, 0.114));
  k = mix(vec3(l), k, sytost);
  k *= jas;
  vec3 seda = mix(vec3(dot(m, vec3(0.33))), vec3(0.42, 0.42, 0.44), 0.55);
  if (stredSeda > 0.0) { float s = stredSeda * (1.0 - smoothstep(0.05, 0.42, r + 0.05 * fbm(d * 5.0))); k = mix(k, seda * 0.8, s * 0.85); }
  if (skotom.z > 0.0) { float okr = r + 0.045 * (fbm(d * 7.0) - 0.5); float s = 1.0 - smoothstep(skotom.x, skotom.x + skotom.y, okr);
    k = mix(k, mix(m * 0.6, vec3(0.2, 0.18, 0.17), 0.6), s * skotom.z); }
  if (tunel.z > 0.0) { float okr = r + 0.09 * (fbm(d * 3.0 + 2.0) - 0.5);
    float s = smoothstep(tunel.x, tunel.x + tunel.y, okr);
    if (oblouk > 0.0) { float u = atan(d.y, d.x); float tt = (r - 0.2) / 0.07; float ob = exp(-tt * tt) * smoothstep(0.1, 0.9, abs(sin(u))) * (1.0 - smoothstep(-0.05, 0.22, d.x));
      s = max(s, ob * smoothstep(0.15, 0.6, oblouk)); s = max(s, smoothstep(0.02, 0.3, -d.x - 0.5 + 0.55 * oblouk) * 0.9); }
    k = mix(k, mix(seda, vec3(0.05), tunel.z > 0.9 ? 0.92 : 0.25), s * tunel.z); }
  if (skvrny > 0.0) { float n = fbm(d * 6.5 + 11.0); float s = smoothstep(0.66 - 0.2 * skvrny, 0.72 - 0.2 * skvrny, n) * step(0.03, r);
    float n2 = fbm(d * 14.0 + 3.0); s = max(s, smoothstep(0.74 - 0.12 * skvrny, 0.78 - 0.12 * skvrny, n2));
    k = mix(k, vec3(0.16, 0.05, 0.04), s * 0.86); k = mix(k, m, 0.5 * skvrny * smoothstep(0.35, 0.6, fbm(d * 2.2 + 30.0))); }
  if (clona > 0.0) { vec2 sm = normalize(vec2(-0.62, -0.78)); float poz = dot(d, sm) + 0.06 * sin(d.x * 14.0 + cas * 0.9) + 0.05 * fbm(d * 4.0);
    float s = smoothstep(0.5 - 1.05 * clona, 0.62 - 1.05 * clona, poz); k = mix(k, vec3(0.045, 0.045, 0.055), s);
    k += 0.1 * (1.0 - smoothstep(0.0, 0.05, abs(poz - (0.56 - 1.05 * clona)))); }
  if (pul != 0.0) { float s = smoothstep(-0.012, 0.012, d.x * pul); k = mix(k, seda * 0.55, s * 0.97); }
  k *= 1.0 - mrknuti * 0.93;
  if (porovnat > 0.5 && abs(uv.x - 0.5) < 0.0018) k = vec3(1.0);
  gl_FragColor = vec4(k, 1.0);
}`;

/* ---------- simulátor ---------- */

class Simulator {
  constructor(v) {
    this.naZmenu = v.naZmenu || (() => {});
    this.jeviste = v.jeviste;
    this.st = { vada: 'zdrave', sila: 0.5, osa: 20, obraz: 'ulice', porovnat: false, blizko: false };
    this.pohled = [0.5, 0.5]; this.cil = [0.5, 0.5];
    this.platno = h('canvas', { class: 'oko-platno' });
    this.pres = h('canvas', { class: 'oko-platno', style: 'position:absolute;inset:0;pointer-events:none' });
    this.hlaska = h('div', { class: 'scena-napoveda', text: 'Pohybujte ukazatelem – určuje, kam se oko dívá' });
    v.jeviste.append(this.platno, this.pres, this.hlaska);
    this.zakalky = []; this.cas0 = performance.now(); this.bezi = false;
    this._krok = this._krok.bind(this);
    try { this.gl = this.platno.getContext('webgl', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true }); } catch (e) { this.gl = null; }
    if (!this.gl) { this.hlaska.textContent = 'Simulátor potřebuje WebGL, které tento prohlížeč nemá zapnuté.'; return; }
    try { this.priprav(); } catch (e) { console.warn('Oko: simulátor vidění', e); this.gl = null; this.hlaska.textContent = 'Simulátor se v tomto prohlížeči nepodařilo spustit (WebGL).'; return; }
    const sleduj = e => {
      const r = this.platno.getBoundingClientRect(), o = this.obdelnik();
      this.cil = [Math.max(0, Math.min(1, (e.clientX - r.left - o.x) / o.w)), Math.max(0, Math.min(1, (e.clientY - r.top - o.y) / o.h))];
      this.hlaska.hidden = true; this.spust();
    };
    this.platno.addEventListener('pointermove', sleduj); this.platno.addEventListener('pointerdown', sleduj);
    this.platno.style.touchAction = 'none'; this.platno.style.cursor = 'crosshair';
    new ResizeObserver(() => this.velikost()).observe(v.jeviste);
    this.nactiObraz('ulice');
  }

  priprav() {
    const gl = this.gl;
    const prog = fs => {
      const p = gl.createProgram();
      for (const [typ, zdroj] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(typ); gl.shaderSource(s, zdroj); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
      return { p, u };
    };
    this.P = { rozmaz: prog(FS_ROZMAZ), sloz: prog(FS_SLOZ), jas: prog(FS_JAS), vysledek: prog(FS_VYSLEDEK) };
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = (w, hh) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const cil = (w, hh) => { const t = tex(w, hh), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h: hh }; };
    this.zdroj = [tex(SW, SH), tex(SW, SH), tex(SW, SH)];
    this.C = { tmp: cil(SW, SH), vr: [cil(SW, SH), cil(SW, SH), cil(SW, SH)], ostry: cil(SW, SH), obraz: cil(SW, SH),
      m1: cil(SW / 4, SH / 4), m2: cil(SW / 4, SH / 4), z1: cil(SW / 4, SH / 4), z2: cil(SW / 4, SH / 4) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  nahraj(vrstvy) {
    const gl = this.gl;
    vrstvy.forEach((c, i) => { gl.bindTexture(gl.TEXTURE_2D, this.zdroj[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); });
    this.spust();
  }

  nactiObraz(id) {
    if (!this.gl) return;
    this.zastavKameru();
    const prazdna = vrstva();
    if (SCENY[id]) { if (!this._sceny) this._sceny = {}; this.nahraj(this._sceny[id] || (this._sceny[id] = SCENY[id]())); return; }
    if (id === 'kamera') {
      const video = this.video = h('video', { autoplay: true, muted: true, playsInline: true });
      const chyba = () => { this.hlaska.hidden = false; this.hlaska.textContent = 'Kameru se nepodařilo spustit – povolte ji v prohlížeči, nebo zvolte jiný obraz.'; this.st.obraz = 'ulice'; if (this._ovl) this._ovl(); this.nactiObraz('ulice'); };
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return chyba();
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(proud => {
        if (this.st.obraz !== 'kamera' || this.video !== video) { proud.getTracks().forEach(t => t.stop()); return; }
        this.proud = proud; video.srcObject = proud; video.play().catch(() => {});
        this.kameraPlatno = vrstva(); this.prazdna = prazdna; this.spust();
      }).catch(chyba);
      return;
    }
    if (id === 'fotka' && this.fotka) { this.nahraj([this.fotka, prazdna, prazdna]); }
  }
  zastavKameru() { if (this.proud) { this.proud.getTracks().forEach(t => t.stop()); this.proud = null; } this.video = null; }

  vyberFotku() {
    const vstup = h('input', { type: 'file', accept: 'image/*' });
    vstup.addEventListener('change', () => {
      const f = vstup.files[0]; if (!f) return;
      const obr = new Image(), url = URL.createObjectURL(f);
      obr.onload = () => { this.fotka = this.naVrstvu(obr, obr.naturalWidth, obr.naturalHeight); URL.revokeObjectURL(url); this.st.obraz = 'fotka'; if (this._ovl) this._ovl(); this.nactiObraz('fotka'); };
      obr.onerror = () => { URL.revokeObjectURL(url); this.hlaska.hidden = false; this.hlaska.textContent = 'Obrázek se nepodařilo načíst.'; };
      obr.src = url;
    });
    vstup.click();
  }
  /* Vykreslí obrázek nebo video do vrstvy 1280×720 tak, aby ji vyplnil. */
  naVrstvu(zdroj, w, hh, do_) {
    const c = do_ || vrstva(), x = c.getContext('2d'), m = Math.max(SW / w, SH / hh);
    x.drawImage(zdroj, (SW - w * m) / 2, (SH - hh * m) / 2, w * m, hh * m);
    return c;
  }

  /* Plocha obrazu uvnitř plátna (zachovává poměr 16 : 9). */
  obdelnik() {
    const W = this.platno.clientWidth, H = this.platno.clientHeight, m = Math.min(W / SW, H / SH);
    return { x: (W - SW * m) / 2, y: (H - SH * m) / 2, w: SW * m, h: SH * m };
  }

  velikost() {
    const W = this.jeviste.clientWidth, H = this.jeviste.clientHeight;
    if (W < 2 || H < 2) return;
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    for (const c of [this.platno, this.pres]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    this.spust();
  }

  nastav(z) {
    z = z || {};
    if (z.vada && VADY[z.vada]) this.st.vada = z.vada;
    if (z.sila != null) this.st.sila = z.sila;
    // předvolba je sdílený objekt z dat – nesmí se měnit; kamera se sama nikdy nezapíná
    // (ukázka bez vlastního obrazu se vrací na ulici; kameru nebo vlastní fotku uživatele nechává být)
    const obraz = z.obraz || (z.vada && SCENY[this.st.obraz] ? 'ulice' : null);
    if (obraz && obraz !== this.st.obraz) { this.st.obraz = obraz; this.nactiObraz(obraz); }
    this.zakalky = [];
    if (this._ovl) this._ovl();
    this.spust(); this.naZmenu({});
  }

  ovladani(lista, spodek) {
    const s = this.st;
    const stavej = () => {
      lista.textContent = ''; spodek.textContent = '';
      const skupiny = [...new Set(Object.values(VADY).map(v => v.skupina))];
      const vyber = h('select', { class: 'vyber', 'aria-label': 'Vada nebo nemoc', onchange: e => { s.vada = e.target.value; this.zakalky = []; stavej(); this.spust(); this.naZmenu({ uzivatel: true }); } },
        skupiny.map(sk => h('optgroup', { label: T(sk) }, Object.keys(VADY).filter(id => VADY[id].skupina === sk).map(id => h('option', { value: id, text: VADY[id].nazev, selected: id === s.vada })))));
      const obraz = h('select', { class: 'vyber', 'aria-label': 'Obraz', onchange: e => { if (e.target.value === 'fotka' && !this.fotka) { e.target.value = s.obraz; return this.vyberFotku(); } s.obraz = e.target.value; this.nactiObraz(s.obraz); stavej(); this.naZmenu({}); } },
        Object.keys(OBRAZY).map(id => h('option', { value: id, text: OBRAZY[id], selected: id === s.obraz })));
      POM.pripoj(lista, vyber, obraz,
        s.obraz === 'fotka' ? h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: 'Jiný obrázek…', onclick: () => this.vyberFotku() }) : null,
        s.obraz === 'kamera' || s.obraz === 'fotka' ? h('label', { class: 'tl tl-maly', title: 'Je to, co obraz ukazuje, blízko u očí (čtení), nebo daleko?' }, h('input', { type: 'checkbox', checked: s.blizko, onchange: e => { s.blizko = e.target.checked; this.spust(); } }), h('span', { text: 'Je to blízko' })) : null,
        h('span', { class: 'mezera' }),
        h('label', { class: 'tl tl-maly', title: 'Vlevo zdravé oko, vpravo oko s vadou' }, h('input', { type: 'checkbox', checked: s.porovnat, onchange: e => { s.porovnat = e.target.checked; this.spust(); } }), h('span', { text: 'Porovnat se zdravým' })));
      const V = VADY[s.vada];
      if (V.hodnota) spodek.append(POM.posuvnik({ nazev: s.vada === 'hemianopsie' ? 'Strana' : s.vada === 'presbyopie' ? 'Věk' : s.vada === 'aura' ? 'Čas' : 'Síla', od: 0, do: 1, krok: 0.01, hodnota: s.sila, format: x => V.hodnota(x), naZmenu: x => { s.sila = x; this.spust(); } }));
      if (V.osa) spodek.append(POM.posuvnik({ nazev: 'Osa', od: 0, do: 180, krok: 1, hodnota: s.osa, format: x => x + '°', naZmenu: x => { s.osa = x; this.spust(); } }));
    };
    this._ovl = stavej; stavej();
    this.velikost(); this.spust();
  }

  info(el) {
    const V = VADY[this.st.vada];
    el.textContent = '';
    el.append(h('h3', { text: V.nazev }), h('p', { text: V.popis }));
    if (this.st.vada === 'rp' && this.st.obraz !== 'noc') el.append(h('p', { class: 'pozn', text: 'Tip: přepněte obraz na Noční jízdu.' }));
    if ((this.st.vada === 'sedy_zakal' || this.st.vada === 'keratokonus' || this.st.vada === 'astigmatismus') && this.st.obraz !== 'noc') el.append(h('p', { class: 'pozn', text: 'Tip: nejvíc je vada znát v noční scéně se světly.' }));
    if (this.st.vada.startsWith('barvy') && this.st.obraz !== 'trh') el.append(h('p', { class: 'pozn', text: 'Tip: přepněte obraz na Barvy na trhu.' }));
    if (V.nemoc) el.append(h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '📖 Více o této nemoci', onclick: () => this.naZmenu({ kontext: { typ: 'nemoc', id: V.nemoc } }) })));
    if (V.cast) el.append(h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '📖 Zraková dráha', onclick: () => this.naZmenu({ kontext: { typ: 'cast', id: V.cast } }) })));
  }

  spust() { if (this.gl && !this.bezi) { this.bezi = true; requestAnimationFrame(this._krok); } }
  pauza() { this.bezi = false; this.zastavKameru(); if (this.st.obraz === 'kamera') { this.st.obraz = 'ulice'; this.nactiObraz('ulice'); this.bezi = false; } }

  _krok(ted) {
    if (!this.bezi) return;
    if (this.jeviste.hidden || !this.jeviste.clientWidth) { this.bezi = false; return; }
    const cas = (ted - this.cas0) / 1000, V = VADY[this.st.vada];
    const dx = this.cil[0] - this.pohled[0], dy = this.cil[1] - this.pohled[1];
    this.pohled[0] += dx * 0.3; this.pohled[1] += dy * 0.3;
    const hybeSe = Math.abs(dx) + Math.abs(dy) > 0.0015;
    if (this.video && this.video.readyState >= 2 && this.kameraPlatno) { this.naVrstvu(this.video, this.video.videoWidth || SW, this.video.videoHeight || SH, this.kameraPlatno); this.nahraj([this.kameraPlatno, this.prazdna, this.prazdna]); }
    this.kresli(cas);
    if (V.animace || hybeSe || this.video) requestAnimationFrame(this._krok); else this.bezi = false;
  }

  kresli(cas) {
    const gl = this.gl, s = this.st, V = VADY[s.vada], C = this.C, P = this.P;
    const noc = s.obraz === 'noc', E = V.f(s.sila, s.osa, noc, cas) || {};
    const jedenObraz = s.obraz === 'kamera' || s.obraz === 'fotka';
    const pas = (prog, cilFb, w, hh, nastav) => { gl.bindFramebuffer(gl.FRAMEBUFFER, cilFb); gl.viewport(0, 0, w, hh); gl.useProgram(prog.p); nastav(prog.u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const tx = (jednotka, t, misto) => { gl.activeTexture(gl.TEXTURE0 + jednotka); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(misto, jednotka); };
    const rozmaz = (zdroj, cil, w, hh, sx, sy, sigma) => pas(P.rozmaz, cil.f, w, hh, u => { tx(0, zdroj, u.t); gl.uniform2f(u.krok, sx / w, sy / hh); gl.uniform1f(u.sigma, sigma); });
    // 1) rozostření každé vrstvy podle její vzdálenosti
    const uh = (E.smer || 0) * Math.PI / 180, ca = Math.cos(uh), sa = Math.sin(uh);
    for (let i = 0; i < 3; i++) {
      const Vg = jedenObraz ? (s.blizko ? VERGENCE[2] : VERGENCE[0]) : VERGENCE[i];
      const sig = E.rozostreni ? E.rozostreni(Vg) * PX_NA_D : 0;
      rozmaz(this.zdroj[i], C.tmp, SW, SH, ca, -sa, sig);
      rozmaz(C.tmp.t, C.vr[i], SW, SH, sa, ca, E.jednim ? 0 : sig);
    }
    // 2) složení vrstev: ostrý obraz (pro porovnání) a obraz s rozostřením
    pas(P.sloz, C.ostry.f, SW, SH, u => { tx(0, this.zdroj[0], u.a); tx(1, this.zdroj[1], u.b); tx(2, this.zdroj[2], u.c); });
    pas(P.sloz, C.obraz.f, SW, SH, u => { tx(0, C.vr[0].t, u.a); tx(1, C.vr[1].t, u.b); tx(2, C.vr[2].t, u.c); });
    // 3) silně rozmazaná kopie (mlha, vyplnění výpadků) a zář kolem světel
    const q = C.m1.w, qh = C.m1.h;
    rozmaz(C.obraz.t, C.m1, q, qh, 1, 0, 9); rozmaz(C.m1.t, C.m2, q, qh, 0, 1, 9);
    if (E.zar) {
      pas(P.jas, C.z1.f, q, qh, u => tx(0, C.obraz.t, u.t));
      rozmaz(C.z1.t, C.z2, q, qh, ca, -sa, 11); rozmaz(C.z2.t, C.z1, q, qh, sa, ca, E.jednim ? 2.5 : 11);
    }
    // 4) výsledek na obrazovku
    const o = this.obdelnik(), dpr = this.platno.width / Math.max(1, this.platno.clientWidth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.platno.width, this.platno.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.viewport(Math.round(o.x * dpr), Math.round((this.platno.clientHeight - o.y - o.h) * dpr), Math.round(o.w * dpr), Math.round(o.h * dpr));
    gl.useProgram(P.vysledek.p);
    const u = P.vysledek.u;
    tx(0, C.ostry.t, u.ostry); tx(1, C.obraz.t, u.obraz); tx(2, C.m2.t, u.mlha); tx(3, C.z1.t, u.zarT);
    gl.uniform2f(u.pohled, this.pohled[0], this.pohled[1]); gl.uniform1f(u.pomer, SW / SH); gl.uniform1f(u.cas, cas); gl.uniform1f(u.porovnat, s.porovnat ? 1 : 0);
    gl.uniform1f(u.zavoj, E.zavoj || 0); gl.uniform1f(u.zar, E.zar || 0); gl.uniform1f(u.kontrast, E.kontrast == null ? 1 : E.kontrast);
    gl.uniform1f(u.sytost, E.sytost == null ? 1 : E.sytost); gl.uniform1f(u.jas, E.jas == null ? 1 : E.jas); gl.uniform1f(u.vlneni, E.vlneni || 0);
    gl.uniform1f(u.skvrny, E.skvrny || 0); gl.uniform1f(u.clona, E.clona || 0); gl.uniform1f(u.pul, E.pul || 0); gl.uniform1f(u.duchove, E.duchove || 0);
    gl.uniform1f(u.stredSeda, E.stredSeda || 0); gl.uniform1f(u.mrknuti, E.mrknuti || 0); gl.uniform1f(u.oblouk, E.oblouk || 0);
    gl.uniform3fv(u.tonovani, E.tonovani || [1, 1, 1]); gl.uniform3fv(u.skotom, E.skotom || [0, 0, 0]); gl.uniform3fv(u.tunel, E.tunel || [0, 0, 0]);
    gl.uniform2fv(u.dvoj, E.dvoj || [0, 0]);
    const M = E.matice || [1, 0, 0, 0, 1, 0, 0, 0, 1];
    gl.uniformMatrix3fv(u.matice, false, [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]);   // řádky → sloupce
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.kresliPres(E, cas, o, dpr);
  }

  /* Vrstva nad obrazem: mušky, záblesky, migrenózní aura, značka pohledu, popisky porovnání. */
  kresliPres(E, cas, o, dpr) {
    const x = this.pres.getContext('2d'), s = this.st;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, this.pres.width, this.pres.height);
    x.save(); x.beginPath(); x.rect(o.x + (s.porovnat ? o.w / 2 : 0), o.y, s.porovnat ? o.w / 2 : o.w, o.h); x.clip();
    const gx = o.x + this.pohled[0] * o.w, gy = o.y + this.pohled[1] * o.h, m = o.h;
    if (E.zakalky) {
      const pocet = Math.round(4 + 16 * E.zakalky + (E.sprska ? 26 : 0));
      while (this.zakalky.length < pocet) { const i = this.zakalky.length, sprska = E.sprska && i >= 12;
        this.zakalky.push({ x: (Math.random() - 0.5) * 0.9, y: (Math.random() - 0.5) * 0.6, px: this.pohled[0], py: this.pohled[1], vel: sprska ? 0.006 + Math.random() * 0.008 : 0.02 + Math.random() * 0.05, druh: sprska ? 0 : Math.floor(Math.random() * 3), faze: Math.random() * 6.28, tuhost: 0.03 + Math.random() * 0.05 }); }
      this.zakalky.length = pocet;
      for (const z of this.zakalky) {
        // muška se drží pohledu se zpožděním a pomalu klesá
        z.px += (this.pohled[0] - z.px) * z.tuhost; z.py += (this.pohled[1] - z.py) * z.tuhost;
        const kx = o.x + (z.px + z.x + 0.012 * Math.sin(cas * 0.4 + z.faze)) * o.w, ky = o.y + (z.py + z.y + 0.014 * Math.sin(cas * 0.3 + z.faze * 2)) * o.h, r = z.vel * m;
        x.globalAlpha = 0.34; x.strokeStyle = '#2a2622'; x.fillStyle = '#2a2622'; x.shadowColor = 'rgba(30,26,22,.9)'; x.shadowBlur = r * 0.5; x.lineWidth = Math.max(1, r * 0.16); x.lineCap = 'round';
        if (z.druh === 0) { x.beginPath(); x.arc(kx, ky, r * 0.42, 0, 7); x.fill(); }
        else if (z.druh === 1) { x.beginPath(); x.arc(kx, ky, r * 0.6, 0, 7); x.stroke(); }
        else { x.beginPath(); for (let i = 0; i <= 14; i++) { const t = i / 14, vx = kx + (t - 0.5) * r * 3.2, vy = ky + Math.sin(t * 7 + z.faze) * r * 0.55 + Math.sin(t * 15 + z.faze * 3) * r * 0.2; i ? x.lineTo(vx, vy) : x.moveTo(vx, vy); } x.stroke(); }
      }
      x.shadowBlur = 0; x.globalAlpha = 1;
    }
    if (E.blesky) {                                                       // záblesky na okraji zorného pole
      const t = cas % 3.1;
      if (t < 0.16 || (t > 1.3 && t < 1.42)) { x.globalAlpha = 0.85 * (1 - (t % 1.3) / 0.16); x.strokeStyle = '#fffbe0'; x.shadowColor = '#fff6c0'; x.shadowBlur = 24; x.lineWidth = 5;
        x.beginPath(); x.arc(gx, gy, m * 0.62, Math.PI * (1.05 + (t > 1 ? 0.2 : 0)), Math.PI * (1.32 + (t > 1 ? 0.2 : 0))); x.stroke(); x.shadowBlur = 0; x.globalAlpha = 1; }
    }
    if (E.aura != null) {                                                 // mihotavý klikatý oblouk (opevnění)
      const R = m * (0.03 + 0.5 * E.aura), sirka = m * (0.012 + 0.05 * E.aura), n = 26;
      const stred = [gx + m * 0.04, gy - m * 0.02];
      const g = x.createRadialGradient(stred[0], stred[1], R * 0.2, stred[0], stred[1], R);
      g.addColorStop(0, 'rgba(150,150,155,0.9)'); g.addColorStop(0.85, 'rgba(150,150,155,0.75)'); g.addColorStop(1, 'rgba(150,150,155,0)');
      x.fillStyle = g; x.beginPath(); x.moveTo(stred[0], stred[1]); x.arc(stred[0], stred[1], R, -Math.PI * 0.62, Math.PI * 0.62); x.closePath(); x.fill();
      for (let v = 0; v < 3; v++) {
        x.beginPath();
        for (let i = 0; i <= n; i++) { const u = -Math.PI * 0.62 + Math.PI * 1.24 * i / n, rr = R + (i % 2 ? sirka : -sirka) * (1 - v * 0.3) + Math.sin(cas * 9 + i * 2.1 + v) * sirka * 0.25, px = stred[0] + Math.cos(u) * rr, py = stred[1] + Math.sin(u) * rr; i ? x.lineTo(px, py) : x.moveTo(px, py); }
        const blik = 0.55 + 0.45 * Math.sin(cas * 17 + v * 2.1);
        x.strokeStyle = ['rgba(255,255,255,' + blik + ')', 'rgba(120,200,255,' + (1 - blik * 0.6) + ')', 'rgba(255,220,90,' + blik * 0.8 + ')'][v];
        x.lineWidth = Math.max(1.5, sirka * 0.3); x.lineJoin = 'miter'; x.stroke();
      }
    }
    x.restore();
    // značka místa, kam se oko dívá
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(gx - 9, gy); x.lineTo(gx - 3, gy); x.moveTo(gx + 3, gy); x.lineTo(gx + 9, gy); x.moveTo(gx, gy - 9); x.lineTo(gx, gy - 3); x.moveTo(gx, gy + 3); x.lineTo(gx, gy + 9); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1; x.beginPath(); x.arc(gx, gy, 11, 0, 7); x.stroke();
    if (s.porovnat) {
      x.font = '600 12px system-ui, sans-serif'; x.textBaseline = 'middle';
      const stit = (t, px, zar) => { const sir = x.measureText(t).width + 12, lx = zar ? px - sir : px; x.fillStyle = 'rgba(18,20,26,.74)'; x.beginPath(); x.roundRect(lx, o.y + 8, sir, 22, 6); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(t, lx + 6, o.y + 19); };
      stit(T('zdravé oko'), o.x + 8, false); stit(T(VADY[s.vada].nazev), o.x + o.w - 8, true);
    }
  }
}

root.OKO_VIDENI = { Simulator, VADY, OBRAZY };
})(typeof self !== 'undefined' ? self : this);
