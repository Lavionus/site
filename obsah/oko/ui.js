/* Oko – propojení stránky: horní lišta, scény, panel, odkazy #cast=…, #nemoc=…, #scena=…, #tema=… */
import { Model, BARVY_OCI } from './model3d.js';

const D = window.OKO_DATA, J = window.OKO_JADRO, POM = window.OKO_POM, { h, T } = POM;
const $ = id => document.getElementById(id);
const KLIC = 'webapp_oko';
if (parent === window) document.body.classList.add('samostatne');     // mimo rozcestník kreslí podpis.js vpravo nahoře štítek stavu

let ulozene = {};
try { ulozene = JSON.parse(localStorage.getItem(KLIC) || '{}') || {}; } catch (e) { ulozene = {}; }
const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(ulozene)); } catch (e) { /* plné nebo zakázané úložiště */ } };

/* Krátké názvy pro popisky v modelu (plný název je v panelu). */
const STITKY = { terc: 'Terč zrakového nervu', zaves: 'Závěsný aparát', trabekula: 'Trámčina', zluta_skvrna: 'Žlutá skvrna',
  predni_komora: 'Přední komora', zadni_komora: 'Zadní komora', vnitrni_primy: 'Vnitřní přímý sval', zevni_primy: 'Zevní přímý sval',
  horni_primy: 'Horní přímý sval', dolni_primy: 'Dolní přímý sval', horni_sikmy: 'Horní šikmý sval', dolni_sikmy: 'Dolní šikmý sval' };
const nazevCasti = id => T(STITKY[id] || (D.CASTI[id] ? D.CASTI[id].nazev : id));

/* Části, které jsou ve 3D modelu, a jak je nejlépe ukázat: řez [režim, posun, otočení] a pohled kamery. */
const V_MODELU = {
  rohovka: {}, belima: {}, spojivka: {}, duhovka: {}, zornice: {}, nerv: { pohled: 'zezadu' }, kladka: {}, prstenec: { pohled: 'zezadu' },
  vnitrni_primy: {}, zevni_primy: {}, horni_primy: {}, dolni_primy: {}, horni_sikmy: {}, dolni_sikmy: {},
  cocka: { rez: 1 }, sklivec: { rez: 1 }, sitnice: { rez: 1 }, cevnatka: { rez: 1 }, rasnate: { rez: 1, pohled: 'predni' }, zaves: { rez: 1, pohled: 'predni' },
  predni_komora: { rez: 1, pohled: 'predni' }, zadni_komora: { rez: 1, pohled: 'predni' }, trabekula: { rez: 1, pohled: 'uhel' }, schlemm: { rez: 1, pohled: 'uhel' },
  zluta_skvrna: { dno: 1 }, terc: { dno: 1 }, cevy_sitnice: { dno: 1 }
};
const VRSTVY = [
  ['obal', ['rohovka', 'belima', 'spojivka']], ['zivnatka', ['duhovka', 'rasnate', 'zaves', 'cevnatka']], ['sitnice', ['sitnice', 'nerv', 'cevy_sitnice']],
  ['obsah', ['cocka', 'sklivec', 'predni_komora', 'zadni_komora', 'trabekula', 'schlemm']],
  ['svaly', ['vnitrni_primy', 'zevni_primy', 'horni_primy', 'dolni_primy', 'horni_sikmy', 'dolni_sikmy', 'kladka', 'prstenec']]
];
const SVALY = ['vnitrni_primy', 'zevni_primy', 'horni_primy', 'dolni_primy', 'horni_sikmy', 'dolni_sikmy'];

/* Posuvníky stavu modelu, které si ukázka nemoci může vyžádat. */
const procenta = v => Math.round(v * 100) + ' %';
const POSUVNIKY = {
  osa: { nazev: 'Délka oka', od: -2, do: 4, krok: 0.1, format: v => (v > 0 ? '+' : '') + POM.cislo(v, 1) + ' mm ≈ ' + (J.refrakce(J.soustava({ osa: v })) > 0 ? '+' : '') + POM.cislo(J.refrakce(J.soustava({ osa: v })), 1) + ' D' },
  akomodace: { nazev: 'Zaostření', od: 0, do: 1, krok: 0.01, format: v => v < 0.04 ? T('do dálky') : '+' + POM.cislo(J.akomodaceD({ akomodace: v }), 1) + ' D' },
  zakal: { nazev: 'Zákal čočky', od: 0, do: 1, krok: 0.01, format: procenta },
  bombe: { nazev: 'Vyklenutí duhovky', od: 0, do: 1, krok: 0.01, format: procenta },
  odchlipeni: { nazev: 'Rozsah odchlípení', od: 0, do: 1, krok: 0.01, format: procenta },
  pvd: { nazev: 'Odloučení sklivce', od: 0, do: 1, krok: 0.01, format: procenta },
  kuzel: { nazev: 'Vyklenutí rohovky', od: 0, do: 1, krok: 0.01, format: procenta },
  zarudnuti: { nazev: 'Zarudnutí', od: 0, do: 1, krok: 0.01, format: procenta },
  krvaceni: { nazev: 'Rozsah krvácení', od: 0, do: 1, krok: 0.01, format: procenta }
};
const ZDRAVY = { osa: 0, akomodace: 0, zornice: 4, bombe: 0, pvd: 0, kuzel: 0, odchlipeni: 0, zakal: 0, zarudnuti: 0, krvaceni: 0, blana: 0, pohled: [0, 0] };

const NALEHAVOST = {
  ihned: { text: 'Naléhavé – ihned k lékaři', trida: 'pozor', iko: '🚨' },
  brzy: { text: 'K očnímu lékaři během dnů', trida: 'tip', iko: '📅' },
  planovane: { text: 'Řeší se při běžné návštěvě lékaře', trida: '', iko: '🗓️' }
};

const stav = { scena: null, kontext: { typ: 'uvod' }, ukazka: null };
const moduly = {};                 // vytvořené scény
let model = null;

/* ============================== NABÍDKY ============================== */

const nabidka = $('nabidka');
let nabidkaTl = null;
function zavriNabidku(vratFokus) { nabidka.hidden = true; if (nabidkaTl) { nabidkaTl.classList.remove('otevrene'); nabidkaTl.setAttribute('aria-expanded', 'false'); if (vratFokus && nabidkaTl.isConnected) nabidkaTl.focus(); } nabidkaTl = null; }
function otevriNabidku(tl, stavitel) {
  if (nabidkaTl === tl) return zavriNabidku();
  zavriNabidku();
  nabidka.textContent = '';
  stavitel(nabidka);
  nabidka.hidden = false; nabidkaTl = tl; tl.classList.add('otevrene'); tl.setAttribute('aria-expanded', 'true');
  const r = tl.getBoundingClientRect(), sir = nabidka.offsetWidth, vys = nabidka.offsetHeight;
  nabidka.style.left = Math.max(8, Math.min(r.left, innerWidth - sir - 8)) + 'px';
  nabidka.style.top = (r.bottom + 4 + vys > innerHeight - 8 && r.top - vys - 4 > 8 ? r.top - vys - 4 : r.bottom + 4) + 'px';
  // fokus do nabídky, ať se dá projít klávesnicí hned (jen když byla otevřena klávesnicí – jinak by na dotyku vyskočila klávesnice)
  if (tl.matches(':focus-visible')) { const prvni = nabidka.querySelector('button, input, select'); if (prvni) prvni.focus(); }
}
POM.otevriNabidku = otevriNabidku; POM.zavriNabidku = zavriNabidku;
document.addEventListener('pointerdown', e => { if (!nabidka.hidden && !nabidka.contains(e.target) && !(nabidkaTl && nabidkaTl.contains(e.target))) zavriNabidku(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !nabidka.hidden) zavriNabidku(true); });
// skrytá záložka nebo panel prohlížeče: zastavit animace a hlavně kameru
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { for (const k in moduly) if (moduly[k].pauza) moduly[k].pauza(); return; }
  const m = moduly[(stav.scena || '').split(':')[0]];
  if (m && m.velikost) m.velikost();
  if (m && m.spust) m.spust();
});
addEventListener('resize', zavriNabidku);

const polozka = (text, maly, akce, aktivni, latina) => h('button', { type: 'button', class: 'pol' + (aktivni ? ' aktivni' : ''), onclick: () => { zavriNabidku(); akce(); } }, h('span', { text }), maly ? h('small', { text: maly, 'data-i18n': latina ? 'ne' : null, lang: latina ? 'la' : null }) : null);

const HLAVNI_NABIDKY = {
  casti(n) {
    for (const sk of D.SKUPINY_CASTI) {
      n.append(h('h3', { text: sk.iko + ' ' + T(sk.nazev) }));
      for (const [id, c] of Object.entries(D.CASTI)) if (c.skupina === sk.id) n.append(polozka(c.nazev, c.latinsky.split(',')[0], () => jdi({ typ: 'cast', id }), stav.kontext.typ === 'cast' && stav.kontext.id === id, true));
    }
  },
  vidime(n) {
    n.append(h('h3', { text: 'Jak oko pracuje' }),
      polozka('🔦 Cesta světla okem', null, () => jdi({ typ: 'tema', id: 'svetlo' })),
      polozka('📐 Zaostřování, vady a brýle', null, () => jdi({ typ: 'scena', id: 'optika' })),
      polozka('⚫ Zornice a světlo', null, () => jdi({ typ: 'tema', id: 'zornice' })),
      polozka('↔️ Pohyby oka a svaly', null, () => jdi({ typ: 'tema', id: 'pohyby' })),
      polozka('💧 Komorová voda a nitrooční tlak', null, () => jdi({ typ: 'scena', id: 'voda' })),
      h('h3', { text: 'Schémata' }),
      polozka('🔬 Sítnice pod mikroskopem', null, () => jdi({ typ: 'scena', id: 'schema:sitnice' })),
      polozka('🧠 Zraková dráha do mozku', null, () => jdi({ typ: 'scena', id: 'schema:draha' })),
      polozka('😢 Oko zepředu, víčka a slzy', null, () => jdi({ typ: 'scena', id: 'schema:zepredu' })),
      h('h3', { text: 'U lékaře' }),
      polozka('🩺 Jak probíhá oční vyšetření', null, () => jdi({ typ: 'tema', id: 'vysetreni' })));
  },
  nemoci(n) {
    for (const sk of D.SKUPINY_NEMOCI) {
      n.append(h('h3', { text: sk.iko + ' ' + T(sk.nazev) }));
      for (const [id, c] of Object.entries(D.NEMOCI)) if (c.skupina === sk.id) n.append(polozka((c.nalehavost === 'ihned' ? '🚨 ' : '') + T(c.nazev), c.jinak.split(',')[0], () => jdi({ typ: 'nemoc', id }), stav.kontext.typ === 'nemoc' && stav.kontext.id === id));
    }
  },
  zkus(n) {
    n.append(h('h3', { text: 'Pokusy s vlastníma očima' }),
      polozka('⚫ Najdi svou slepou skvrnu', null, () => jdi({ typ: 'scena', id: 'test:slepa' })),
      polozka('#️⃣ Amslerova mřížka', null, () => jdi({ typ: 'scena', id: 'test:amsler' })),
      polozka('🟥 Paobraz – unavené čípky', null, () => jdi({ typ: 'scena', id: 'test:paobraz' })),
      polozka('🎯 Které oko je vedoucí', null, () => jdi({ typ: 'scena', id: 'test:dominantni' })),
      h('h3', { text: 'Jinde na webu' }),
      polozka('🌈 Test barvocitu', '↗', () => otevriStranku('color_vision.html')),
      polozka('🔠 Oční tabulka', '↗', () => otevriStranku('vision_test.html')));
  }
};

function otevriStranku(soubor) {
  if (parent !== window) parent.postMessage({ otevri: 'obsah/' + soubor }, '*'); else location.href = soubor;
}

$('lista').addEventListener('click', e => {
  const tl = e.target.closest('button'); if (!tl) return;
  if (tl.dataset.nabidka) otevriNabidku(tl, HLAVNI_NABIDKY[tl.dataset.nabidka]);
  else if (tl.dataset.scena) { zavriNabidku(); jdi({ typ: 'scena', id: tl.dataset.scena }); }
  else if (tl.dataset.tema) { zavriNabidku(); jdi({ typ: 'tema', id: tl.dataset.tema }); }
});

/* ============================== SCÉNY ============================== */

const JEVISTE = { model: 'jevModel', optika: 'jevOptika', videni: 'jevVideni', pozadi: 'jevPozadi', voda: 'jevVoda', schema: 'jevSchema', test: 'jevTest' };

function modul(druh) {
  if (moduly[druh]) return moduly[druh];
  const jeviste = $(JEVISTE[druh]), naZmenu = z => zmenaVeScene(druh, z || {});
  let m = null;
  try {
    if (druh === 'model') m = scenaModelu(jeviste);
    else if (druh === 'pozadi') m = new window.OKO_POZADI.Prohlizec({ jeviste, naZmenu });
    else if (druh === 'optika' && window.OKO_REZ) m = new window.OKO_REZ.Optika({ jeviste, naZmenu });
    else if (druh === 'voda' && window.OKO_REZ) m = new window.OKO_REZ.Voda({ jeviste, naZmenu });
    else if (druh === 'videni' && window.OKO_VIDENI) m = new window.OKO_VIDENI.Simulator({ jeviste, naZmenu });
    else if (druh === 'schema' && window.OKO_SCHEMATA) m = new window.OKO_SCHEMATA.Schemata({ jeviste, naZmenu, naCast: id => jdi({ typ: 'cast', id }, { nechatScenu: true }) });
    else if (druh === 'test' && window.OKO_TESTY) m = new window.OKO_TESTY.Testy({ jeviste, naZmenu });
  } catch (e) { console.warn('Oko: scénu ' + druh + ' se nepodařilo vytvořit', e); m = null; }
  if (!m) {
    // typicky chybějící WebGL: texty v panelu fungují dál, scéna jen oznámí, že ji nelze zobrazit
    jeviste.textContent = '';
    jeviste.append(h('p', { style: 'padding:20px;max-width:46ch', text: druh === 'model' || druh === 'videni' ? 'Tuto ukázku se nepodařilo spustit – prohlížeč nemá zapnuté WebGL (3D grafiku). Texty v panelu vpravo fungují dál.' : 'Tato ukázka se nepodařila načíst.' }));
    m = { ovladani(l, s) { l.textContent = ''; s.textContent = ''; }, nastav() {}, info() {}, spodek() {}, nastavRez() {}, ukazPad() {}, posvit() {} };
  }
  return (moduly[druh] = m);
}

/* Přepne scénu; id může být 'schema:sitnice' apod. Vrací modul. */
function ukazScenu(id, predvolba) {
  let [druh, varianta] = id.split(':');
  if (!Object.hasOwn(JEVISTE, druh)) { id = druh = 'model'; varianta = undefined; }
  for (const k in JEVISTE) $(JEVISTE[k]).hidden = k !== druh;
  const m = modul(druh);
  const zmena = stav.scena !== id;
  stav.scena = id;
  if (m.ovladani) m.ovladani($('scenaLista'), $('scenaSpodek'), varianta);
  if (predvolba !== undefined || varianta) m.nastav(predvolba || {}, varianta);
  if (m.velikost) m.velikost();
  if (zmena) for (const k in moduly) if (k !== druh && moduly[k].pauza) moduly[k].pauza();
  document.querySelectorAll('#lista [data-scena]').forEach(b => b.classList.toggle('aktivni', b.dataset.scena === druh));
  return m;
}

function zmenaVeScene(druh, z) {
  if (stav.scena && stav.scena.split(':')[0] !== druh) return;
  if (z.uzivatel && stav.kontext.typ === 'nemoc') { stav.kontext = { typ: 'scena', id: stav.scena }; stav.ukazka = null; vykresliPanel(); zapisAdresu(); return; }
  if (z.kontext) {
    if (z.kontext.typ === 'scena') { stav.scena = z.kontext.id; stav.kontext = z.kontext; vykresliPanel(); zapisAdresu(); }
    else jdi(z.kontext, { nechatScenu: true });
    return;
  }
  const info = $('ukazkaInfo');
  if (info && moduly[druh].info) moduly[druh].info(info);
}

/* ---------- scéna 3D modelu ---------- */

function texturaSitnice(nalez, stupen) {
  if (!model) return;
  const klic = nalez + ':' + Math.round(stupen * 20);
  if (texturaSitnice.klic === klic) return;
  texturaSitnice.klic = klic;
  model.texturaSitnice(window.OKO_POZADI.textura(nalez, stupen, innerWidth < 700 ? 1024 : 2048));
}

function scenaModelu(jeviste) {
  model = new Model(jeviste, {
    nazev: nazevCasti,
    stav: { barvaOci: ulozene.barvaOci || 'hneda' },
    naVyber: (cast, kde) => {
      if (!cast) { model.vyber(null); if (stav.kontext.typ === 'cast') jdi({ typ: 'scena', id: 'model' }); return; }
      jdi({ typ: 'cast', id: cast }, { zModelu: true, hloubka: kde && kde.hloubka > 1 });
    }
  });
  model.popisky(ulozene.popisky !== false);
  texturaSitnice('zdrave', 0);
  window.OKO = { model, jdi, stav, moduly };
  const napoveda = h('div', { class: 'scena-napoveda', text: 'Tažením otáčejte · kolečkem přibližujte · klepnutím vyberte část' });
  jeviste.append(napoveda);
  jeviste.addEventListener('pointerdown', () => { napoveda.hidden = true; }, { once: true });

  // kolečko směru pohledu
  const bod = h('div', { class: 'bod' });
  const pad = h('div', { class: 'gaze-pad', hidden: true, title: 'Směr pohledu – táhněte nebo použijte šipky', role: 'application', tabindex: 0, 'aria-label': 'Směr pohledu oka: šipkami otáčíte okem, klávesa Home ho vrátí doprostřed' }, bod,
    h('span', { class: 'pop n', text: 'nahoru' }), h('span', { class: 'pop d', text: 'dolů' }), h('span', { class: 'pop l', text: 'spánek' }), h('span', { class: 'pop p', text: 'nos' }));
  jeviste.append(pad);
  const zPadu = e => {
    const r = pad.getBoundingClientRect();
    let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    const d = Math.hypot(x, y); if (d > 0.82) { x *= 0.82 / d; y *= 0.82 / d; }
    nastavPohled(x / 0.82 * 32, -y / 0.82 * 26);
  };
  const nastavPohled = (vod, svi) => {
    model.nastav({ pohled: [vod, svi] });
    bod.style.left = (50 + vod / 32 * 41) + '%'; bod.style.top = (50 - svi / 26 * 41) + '%';
    zmenaVeScene('model', {});
  };
  pad.addEventListener('pointerdown', e => { try { pad.setPointerCapture(e.pointerId); } catch (x) {} pad.dataset.tah = '1'; zPadu(e); e.preventDefault(); });
  pad.addEventListener('pointermove', e => { if (pad.dataset.tah) zPadu(e); });
  const pust = () => { delete pad.dataset.tah; };
  pad.addEventListener('pointerup', pust); pad.addEventListener('pointercancel', pust);
  pad.addEventListener('dblclick', () => nastavPohled(0, 0));
  pad.addEventListener('keydown', e => {
    const p = model.stav.pohled, k = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key];
    if (k) { e.preventDefault(); nastavPohled(Math.max(-32, Math.min(32, p[0] + k[0])), Math.max(-26, Math.min(26, p[1] + k[1]))); }
    else if (e.key === 'Home') { e.preventDefault(); nastavPohled(0, 0); }
  });

  const ROZBAL = {
    pohled(n) {
      const P = [['vychozi', 'Celé oko'], ['zepredu', 'Zepředu'], ['zboku', 'Z boku od spánku'], ['shora', 'Shora'], ['zezadu', 'Zezadu'], ['svaly', 'Svaly a nerv'],
        ['predni', 'Přední část zblízka', 1], ['uhel', 'Komorový úhel zblízka', 1], ['dno', 'Dovnitř na sítnici', 2]];
      n.append(h('h3', { text: 'Pohled kamery' }));
      for (const p of P) n.append(polozka(p[1], p[2] ? T('s řezem') : null, () => {
        if (p[2] === 1 && model.rezStav.rezim === 'zadny') nastavRez('vodorovny');
        if (p[2] === 2) nastavRez('pricny', 2.5);
        model.pohled(p[0]);
      }));
    },
    rez(n) {
      const rs = model.rezStav, akt = rs.rezim === 'osovy' ? (Math.abs(rs.otoceni - 90) < 1 ? 'svisly' : 'vodorovny') : rs.rezim;
      n.append(h('h3', { text: 'Řez okem' }));
      for (const r of [['zadny', 'Bez řezu'], ['vodorovny', 'Vodorovný řez', 'shora je vidět nerv i žlutá skvrna'], ['svisly', 'Svislý řez', 'předozadní'], ['pricny', 'Příčný řez', 'pohled dovnitř oka'], ['ctvrt', 'Výřez čtvrtiny']])
        n.append(h('button', { type: 'button', class: 'pol' + (akt === r[0] ? ' aktivni' : ''), onclick: () => { nastavRez(r[0], undefined, true); otevriZnovu('rez'); } }, h('span', { text: r[1] }), r[2] ? h('small', { text: r[2] }) : null));
      if (rs.rezim === 'osovy' || rs.rezim === 'pricny') n.append(h('div', { class: 'radek' }, POM.posuvnik({ nazev: 'Posun řezu', od: -9, do: rs.rezim === 'pricny' ? 12 : 9, krok: 0.25, hodnota: rs.posun,
        format: v => POM.cislo(v, 1) + ' mm', naZmenu: v => model.rez(null, v) })));
      if (rs.rezim === 'osovy' || rs.rezim === 'ctvrt') n.append(h('div', { class: 'radek' }, POM.posuvnik({ nazev: 'Otočení řezu', od: 0, do: 180, krok: 1, hodnota: rs.otoceni,
        format: v => v + '°', naZmenu: v => model.rez(null, null, v) })));
      n.append(h('p', { class: 'pozn', text: 'Řezné plochy mají barvu tkáně. Klepnutím na plochu vyberete část.' }));
    },
    vrstvy(n) {
      n.append(h('div', { class: 'tlacitka' },
        h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: 'Zobrazit vše', onclick: () => { model.ukazVse(); otevriZnovu('vrstvy'); } }),
        h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: 'Bez svalů', onclick: () => { model.ukazVse(); VRSTVY[4][1].forEach(c => model.viditelna(c, false)); otevriZnovu('vrstvy'); } }),
        h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: 'Jen vnitřek', onclick: () => { model.jenom(['duhovka', 'rasnate', 'zaves', 'cocka', 'sitnice', 'cevnatka', 'nerv', 'cevy_sitnice']); otevriZnovu('vrstvy'); } })));
      for (const [sk, casti] of VRSTVY) {
        const s = D.SKUPINY_CASTI.find(x => x.id === sk);
        n.append(h('h3', { text: s.iko + ' ' + T(s.nazev) }));
        n.append(h('div', { class: 'dvoj' }, casti.map(c => h('div', { class: 'radek' }, h('label', null,
          h('input', { type: 'checkbox', checked: model.viditelna(c), onchange: e => model.viditelna(c, e.target.checked) }), h('span', { text: nazevCasti(c) }))))));
      }
    },
    zive(n) {
      n.append(h('h3', { text: 'Živé oko' }),
        h('div', { class: 'radek' }, POM.posuvnik({ nazev: 'Okolní světlo', od: 0, do: 1, krok: 0.01, hodnota: (8 - model.stav.zornice) / 6,
          format: v => v < 0.25 ? T('tma') : v > 0.75 ? T('ostré světlo') : T('šero'), naZmenu: v => model.nastav({ zornice: 8 - 6 * v }) })),
        h('div', { class: 'radek' }, POM.posuvnik({ nazev: 'Zaostření', od: 0, do: 1, krok: 0.01, hodnota: model.stav.akomodace,
          format: v => v < 0.04 ? T('do dálky') : v > 0.85 ? T('zblízka') : '+' + POM.cislo(J.akomodaceD({ akomodace: v }), 1) + ' D', naZmenu: v => model.nastav({ akomodace: v }) })),
        h('div', { class: 'tlacitka' },
          h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '🔦 Posvítit do oka', onclick: posvit }),
          h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: pad.hidden ? '↔️ Hýbat okem' : '↔️ Skrýt kolečko pohledu', onclick: () => { ukazPad(pad.hidden); otevriZnovu('zive'); } })),
        h('h3', { text: 'Barva očí' }),
        h('div', { class: 'tlacitka' }, Object.keys(BARVY_OCI).map(b => h('button', { type: 'button', class: 'tl tl-obrys tl-maly' + (model.stav.barvaOci === b ? ' aktivni' : ''),
          onclick: () => { model.nastav({ barvaOci: b }); ulozene.barvaOci = b; uloz(); otevriZnovu('zive'); } }, h('span', { class: 'barva-vzorek', style: 'background:' + BARVY_OCI[b].zaklad }), h('span', { text: BARVY_OCI[b].nazev })))));
    }
  };
  let tlacitka = {};
  const otevriZnovu = k => { const tl = tlacitka[k]; nabidkaTl = null; nabidka.hidden = true; otevriNabidku(tl, ROZBAL[k]); };
  const posvit = () => {
    const puv = model.stav.zornice;
    model.animuj({ zornice: 2.1 }, 450);
    setTimeout(() => model.animuj({ zornice: Math.max(puv, 4.5) }, 1600), 1500);
  };
  const ukazPad = ano => { pad.hidden = !ano; model.rezerva = ano ? 150 : 0; if (!ano) nastavPohled(0, 0); else model.popisky(model.popiskyZap); };
  const nastavRez = (r, posun, sKamerou) => {
    if (r === 'vodorovny') model.rez('osovy', posun == null ? 0 : posun, 0);
    else if (r === 'svisly') model.rez('osovy', posun == null ? 0 : posun, 90);
    else if (r === 'pricny') model.rez('pricny', posun == null ? 2.5 : posun, 0);
    else if (r === 'ctvrt') model.rez('ctvrt', 0, 0);
    else model.rez('zadny', 0, 0);
    if (sKamerou) model.pohled({ vodorovny: 'rez', svisly: { misto: [-80, 16, 30], cil: [1, 0, -1] }, pricny: 'dno', ctvrt: 'vychozi', zadny: 'vychozi' }[r]);
  };

  let posuvnikStavu = null;
  return {
    model, nastavRez, ukazPad, posvit,
    ovladani(lista, spodek) {
      lista.textContent = '';
      const tl = (k, iko, text, tit) => (tlacitka[k] = h('button', { type: 'button', class: 'tl tl-maly', title: tit, 'aria-haspopup': 'true', 'aria-expanded': 'false',
        onclick: e => otevriNabidku(e.currentTarget, ROZBAL[k]) }, h('span', { class: 'iko', text: iko }), h('span', { text }), h('span', { class: 'sipka', text: '▾' })));
      lista.append(
        tl('pohled', '🎥', 'Pohled', 'Přednastavené pohledy kamery'),
        tl('rez', '🔪', 'Řez', 'Rozříznout oko'),
        tl('vrstvy', '🧅', 'Vrstvy', 'Zobrazit a skrýt části'),
        tl('zive', '✨', 'Živé oko', 'Zornice, zaostřování, pohyb, barva očí'),
        h('span', { class: 'mezera' }),
        h('label', { class: 'tl tl-maly', title: 'Zobrazit popisky částí' }, h('input', { type: 'checkbox', checked: model.popiskyZap, onchange: e => { model.popisky(e.target.checked); ulozene.popisky = e.target.checked; uloz(); } }), h('span', { text: 'Popisky' })),
        h('button', { type: 'button', class: 'tl tl-maly', title: 'Vrátit zdravé oko a výchozí pohled', onclick: () => { vychoziModel(); jdi({ typ: 'scena', id: 'model' }); } }, h('span', { class: 'iko', text: '↺' }), h('span', { text: 'Výchozí' })));
      this.spodek(spodek);
    },
    spodek(spodek) {
      spodek.textContent = '';
      posuvnikStavu = null;
      const u = stav.ukazka && stav.ukazka.model;
      if (u && u.posuvnik && POSUVNIKY[u.posuvnik]) {
        const klic = u.posuvnik, p = POSUVNIKY[klic];
        posuvnikStavu = POM.posuvnik(Object.assign({}, p, { hodnota: model.stav[klic], naZmenu: v => {
          model.nastav({ [klic]: v });
          if (klic === 'odchlipeni') { clearTimeout(scenaModelu.cas); scenaModelu.cas = setTimeout(() => texturaSitnice(v > 0.02 ? 'odchlipeni' : 'zdrave', v), 220); }
        } }));
        spodek.append(posuvnikStavu, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: 'Zdravé oko', onclick: () => { clearTimeout(scenaModelu.cas); model.animuj({ [klic]: ZDRAVY[klic] }, 500); posuvnikStavu.nastav(ZDRAVY[klic]); if (klic === 'odchlipeni') texturaSitnice('zdrave', 0); } }));
      }
    },
    /* predvolba: { stav, rez: [režim, posun, otočení], pohled, vyber, pad, vrstvy } */
    nastav(p) {
      if (!p || !Object.keys(p).length) return;
      const cil = Object.assign({}, ZDRAVY, p.stav || {});
      delete cil.pohled;
      model.nastav({ pohled: [0, 0] });
      model.animuj(cil, 700);
      texturaSitnice(cil.odchlipeni > 0.02 ? 'odchlipeni' : 'zdrave', cil.odchlipeni || 0);
      if (p.rez) model.rez(p.rez[0], p.rez[1] || 0, p.rez[2] || 0);
      if (p.pohled) model.pohled(p.pohled);
      ukazPad(!!p.pad);
      model.vyber(p.vyber || null);
      this.spodek($('scenaSpodek'));
      if (posuvnikStavu && p.posuvnik) posuvnikStavu.nastav(cil[p.posuvnik]);
    },
    info(el) {
      el.textContent = '';
      if (pad.hidden) return;
      // které svaly právě táhnou
      const a = model.aktivita || {};
      el.append(h('h3', { text: 'Které svaly pracují' }), h('div', { class: 'svaly-mereni' }, SVALY.map(id => {
        const v = a[id] || 0;
        return h('div', { class: 'sval-radek' }, h('span', { text: nazevCasti(id) }),
          h('span', { class: 'sval-pruh' }, h('i', { class: v > 0 ? 'stah' : 'natazeni', style: `width:${Math.min(100, Math.abs(v) * 100).toFixed(0)}%` })),
          h('small', { text: v > 0.12 ? 'stahuje se' : v < -0.12 ? 'natahuje se' : 'v klidu' }));
      })));
    },
    velikost() { model.velikost(); }
  };
}

/* Při odchodu z ukázky nemoci vrátí oko do zdravého stavu (kameru a řez nechá). */
function uzdravModel() {
  if (!model) return;
  const s = model.stav, nemocne = ['osa', 'bombe', 'pvd', 'kuzel', 'odchlipeni', 'zakal', 'zarudnuti', 'krvaceni', 'blana'].filter(k => Math.abs(s[k]) > 1e-3);
  if (!nemocne.length) return;
  const cil = {}; nemocne.forEach(k => { cil[k] = 0; });
  clearTimeout(scenaModelu.cas);
  model.animuj(cil, 500);
  texturaSitnice('zdrave', 0);
}

function vychoziModel() {
  const m = modul('model');
  stav.ukazka = null;
  if (!model) return;
  clearTimeout(scenaModelu.cas);
  const cil = Object.assign({}, ZDRAVY); delete cil.pohled;
  model.ukazVse(); model.rez('zadny', 0, 0); model.nastav({ pohled: [0, 0] }); model.animuj(cil, 400);
  texturaSitnice('zdrave', 0);
  m.ukazPad(false); model.vyber(null); model.pohled('vychozi');
  m.spodek($('scenaSpodek'));
}

/* ============================== PANEL ============================== */

const panel = $('panelTelo');
const odstavce = seznam => seznam.map(t => h('p', { text: t }));
const stitekCasti = id => h('button', { type: 'button', class: 'stitek', text: D.CASTI[id].nazev, onclick: () => jdi({ typ: 'cast', id }) });
const stitekNemoci = id => h('button', { type: 'button', class: 'stitek', text: D.NEMOCI[id].nazev, onclick: () => jdi({ typ: 'nemoc', id }) });
const drobky = (...casti) => h('div', { class: 'drobky' }, casti.flatMap((c, i) => [i ? h('span', { text: '›' }) : null, typeof c === 'string' ? h('span', { text: c }) : h('button', { type: 'button', text: c[0], onclick: c[1] })]));
const domu = ['Úvod', () => jdi({ typ: 'tema', id: 'uvod' })];
const infoBox = () => h('div', { id: 'ukazkaInfo', class: 'ramecek', hidden: true });

function vykresliPanel() {
  const k = stav.kontext;
  panel.textContent = '';
  if (k.typ === 'cast') panelCasti(k.id);
  else if (k.typ === 'nemoc') panelNemoci(k.id);
  else if (k.typ === 'tema') (TEMATA[k.id] || TEMATA.uvod)();
  else panelSceny(k.id || stav.scena);
  const info = $('ukazkaInfo');
  if (info) {
    const m = moduly[(stav.scena || '').split(':')[0]];
    if (m && m.info) m.info(info);
    info.hidden = !info.childNodes.length;
    new MutationObserver(() => { info.hidden = !info.childNodes.length; }).observe(info, { childList: true });
  }
  $('panel').scrollTop = 0;
  document.querySelectorAll('#lista [data-tema]').forEach(b => b.classList.toggle('aktivni', k.typ === 'tema' && b.dataset.tema === k.id));
}

function panelCasti(id) {
  const c = D.CASTI[id]; if (!c) return TEMATA.uvod();
  const sk = D.SKUPINY_CASTI.find(s => s.id === c.skupina);
  const vModelu = !!V_MODELU[id];
  panel.append(drobky(domu, ['Části oka', () => jdi({ typ: 'tema', id: 'casti' })], T(sk.nazev)),
    h('h2', { text: c.nazev }), h('div', { class: 'latinsky', text: c.latinsky, 'data-i18n': 'ne', lang: 'la' }), h('p', { class: 'perex', text: c.kratce + '.' }));
  const akce = h('div', { class: 'akce' });
  if (vModelu) {
    const hlavni = id === 'zluta_skvrna' || id === 'terc' ? 'sitnice' : id === 'zornice' ? 'duhovka' : id;
    akce.append(h('button', { type: 'button', class: 'tl tl-plne tl-maly', text: '🧊 Ukázat v modelu', onclick: () => ukazCastVModelu(id, true) }));
    if (stav.scena === 'model' && model && id !== 'zluta_skvrna' && id !== 'terc' && id !== 'zornice') {
      const vid = model.viditelna(hlavni);
      akce.append(h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: vid ? '🙈 Skrýt' : '👁️ Zobrazit', onclick: () => { model.viditelna(hlavni, !vid); vykresliPanel(); } }),
        h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '🔎 Jen tato část', onclick: () => { model.jenom([hlavni]);
          // čiré náplně oka jsou vidět jen na řezné ploše – těm řez nechat (nebo zapnout)
          if (!['predni_komora', 'zadni_komora', 'sklivec'].includes(hlavni)) model.rez('zadny'); else if (model.rezStav.rezim === 'zadny') modul('model').nastavRez('vodorovny', 0, true);
          vykresliPanel(); } }),
        h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: 'Zobrazit vše', onclick: () => { model.ukazVse(); vykresliPanel(); } }));
    }
  }
  if (c.schema) akce.append(h('button', { type: 'button', class: 'tl tl-plne tl-maly', text: c.schema === 'voda' ? '💧 Ukázat proudění' : '🖼️ Ukázat ve schématu',
    onclick: () => { ukazScenu(c.schema === 'voda' ? 'voda' : 'schema:' + c.schema, { zvyrazni: id }); } }));
  panel.append(akce);
  if (stav.hloubka) panel.append(h('p', { class: 'pozn', text: 'Tip: dalším klepnutím na stejné místo vyberete část ležící hlouběji.' }));
  panel.append(...odstavce(c.text));
  if (c.cisla) panel.append(h('h3', { text: 'V číslech' }), h('dl', { class: 'hodnoty' }, c.cisla.flatMap(r => [h('dt', { text: r[0] }), h('dd', { text: r[1] })])));
  if (c.zajimavost) panel.append(h('div', { class: 'ramecek tip' }, h('h3', { text: '💡 Zajímavost' }), h('p', { text: c.zajimavost })));
  if (c.nemoci && c.nemoci.length) panel.append(h('h3', { text: 'Nemoci a vady této části' }), h('div', { class: 'stitky' }, c.nemoci.map(stitekNemoci)));
  if (c.souvisi && c.souvisi.length) panel.append(h('h3', { text: 'Souvisí' }), h('div', { class: 'stitky' }, c.souvisi.map(stitekCasti)));
}

function ukazCastVModelu(id, sKamerou) {
  const v = V_MODELU[id]; if (!v) return;
  if (stav.scena !== 'model') ukazScenu('model');
  if (!model) return;
  const m = modul('model'), hlavni = id === 'zluta_skvrna' || id === 'terc' ? 'sitnice' : id === 'zornice' ? 'duhovka' : id;
  if (!model.viditelna(hlavni)) model.viditelna(hlavni, true);
  if (sKamerou) {
    if (v.dno) { if (model.rezStav.rezim === 'zadny') { m.nastavRez('pricny', 2.5); model.pohled('dno'); } }
    else if (v.rez) { if (model.rezStav.rezim === 'zadny' || model.rezStav.rezim === 'pricny') m.nastavRez('vodorovny'); model.pohled(v.pohled || 'rez'); }
    else if (v.pohled) model.pohled(v.pohled);
    else model.zamer(id);
  }
  model.vyber(id);
}

function panelNemoci(id) {
  const n = D.NEMOCI[id]; if (!n) return TEMATA.uvod();
  const sk = D.SKUPINY_NEMOCI.find(s => s.id === n.skupina), nal = NALEHAVOST[n.nalehavost];
  panel.append(drobky(domu, ['Nemoci a vady', () => jdi({ typ: 'tema', id: 'nemoci' })], T(sk.nazev)),
    h('h2', { text: n.nazev }), h('div', { class: 'latinsky', text: n.jinak }),
    h('p', { class: 'perex', text: n.kratce + '.' }));
  if (n.nalehavost !== 'planovane') panel.append(h('div', { class: 'ramecek ' + nal.trida }, h('b', { text: nal.iko + ' ' + T(nal.text) })));
  panel.append(h('h3', { text: 'Názorné ukázky' }), h('div', { class: 'ukazky' }, n.ukazky.map((u, i) => h('button', { type: 'button', class: 'ukazka' + (stav.ukazka === u ? ' aktivni' : ''),
    onclick: () => spustUkazku(u) }, h('span', { class: 'iko', text: u.iko }), h('span', null, h('b', { text: u.nazev }), h('small', { text: u.popis }))))),
    infoBox(),
    h('p', { class: 'pozn', text: n.vyskyt }), ...odstavce(n.text),
    h('h3', { text: 'Příznaky' }), h('ul', null, n.priznaky.map(t => h('li', { text: t }))),
    h('h3', { text: 'Příčiny a rizika' }), h('ul', null, n.rizika.map(t => h('li', { text: t }))),
    h('h3', { text: 'Léčba' }), h('ul', null, n.lecba.map(t => h('li', { text: t }))),
    h('div', { class: 'ramecek ' + (n.nalehavost === 'ihned' ? 'pozor' : 'tip') }, h('h3', { text: '🩺 Kdy k lékaři' }), h('p', { text: n.lekar })));
  if (n.prevence) panel.append(h('div', { class: 'ramecek dobre' }, h('h3', { text: '🛡️ Prevence' }), h('p', { text: n.prevence })));
  if (n.casti && n.casti.length) panel.append(h('h3', { text: 'Kterých částí oka se týká' }), h('div', { class: 'stitky' }, n.casti.map(stitekCasti)));
}

function spustUkazku(u) {
  stav.ukazka = u;
  const druh = u.scena.split(':')[0];
  if (druh === 'model') modul('model');
  ukazScenu(u.scena, u[druh] || (u.zvyrazni ? { zvyrazni: u.zvyrazni } : {}));
  vykresliPanel();
}

/* Panel, když je vybraná jen scéna (bez části či nemoci). */
const POPISY_SCEN = {
  model: () => [h('h2', { text: 'Model oka' }),
    h('p', { class: 'perex', text: 'Prostorový model pravého oka ve skutečných poměrech. Otáčejte jím, rozřízněte ho a klepnutím na kteroukoli část si přečtěte, k čemu slouží.' }),
    h('ul', null, ['Tažením myší nebo prstem model otáčíte, kolečkem nebo dvěma prsty přibližujete.', 'Tlačítkem Řez oko rozříznete – vodorovně, svisle, napříč, nebo vyříznete čtvrtinu.',
      'Ve Vrstvách části skryjete a zobrazíte.', 'Živé oko: zornice reaguje na světlo, čočka zaostřuje, oko se otáčí a svaly pracují.'].map(t => h('li', { text: t }))),
    infoBox(), seznamCasti()],
  optika: () => [h('h2', { text: 'Zaostřování, vady a brýle' }),
    h('p', { class: 'perex', text: 'Řez okem s paprsky světla. Zkuste oko prodloužit nebo zkrátit, přiblížit předmět, přidat roky a nasadit brýle – a sledujte, kam dopadne ostrý obraz.' }), infoBox(),
    h('h3', { text: 'Související' }), h('div', { class: 'stitky' }, ['kratkozrakost', 'dalekozrakost', 'astigmatismus', 'presbyopie'].map(stitekNemoci))],
  videni: () => [h('h2', { text: 'Simulátor vidění' }),
    h('p', { class: 'perex', text: 'Jak svět vidí člověk s oční vadou nebo nemocí. Vyberte vadu, nastavte její sílu a pohybujte ukazatelem – ten určuje, kam se oko dívá.' }), infoBox(),
    h('p', { class: 'pozn', text: 'Simulace je přibližná. Skutečné vnímání se u každého liší a mozek mnoho výpadků doplňuje, takže si jich nemocný dlouho nevšimne.' })],
  pozadi: () => [h('h2', { text: 'Oční pozadí' }),
    h('p', { class: 'perex', text: 'Takto vidí lékař vnitřek oka zornicí: sítnici s cévami, terč zrakového nervu a žlutou skvrnu. Zvolte nález a sledujte, jak se obraz mění.' }), infoBox()],
  voda: () => [h('h2', { text: 'Komorová voda a nitrooční tlak' }),
    h('p', { class: 'perex', text: 'Komorová voda se v oku neustále tvoří a odtéká. Zkuste odtok přiškrtit a sledujte, co se stane s tlakem a se zrakovým nervem.' }), infoBox(),
    h('h3', { text: 'Související' }), h('div', { class: 'stitky' }, [stitekNemoci('glaukom'), stitekCasti('komorova_voda'), stitekCasti('trabekula'), stitekCasti('rasnate')])],
  schema: () => [infoBox()],
  test: () => [infoBox()]
};
function panelSceny(id) {
  const druh = (id || 'model').split(':')[0];
  panel.append(drobky(domu), ...(POPISY_SCEN[druh] || POPISY_SCEN.model)());
}

function seznamCasti() {
  const e = h('div');
  for (const sk of D.SKUPINY_CASTI) {
    e.append(h('h3', { text: sk.iko + ' ' + T(sk.nazev) }), h('div', { class: 'seznam-casti' },
      Object.entries(D.CASTI).filter(([, c]) => c.skupina === sk.id).map(([id, c]) => h('button', { type: 'button', onclick: () => jdi({ typ: 'cast', id }) }, h('span', { text: c.nazev }), h('small', { text: c.latinsky.split(',')[0], 'data-i18n': 'ne', lang: 'la' })))));
  }
  return e;
}

const karta = (iko, nazev, popis, akce) => h('button', { type: 'button', class: 'karta', onclick: akce }, h('span', { class: 'iko', text: iko }), h('b', { text: nazev }), h('small', { text: popis }));

const TEMATA = {
  uvod() {
    panel.append(h('h2', { text: 'Lidské oko' }),
      h('p', { class: 'perex', text: 'Podrobný interaktivní model oka. Otáčejte jím, rozřízněte ho, klepněte na jakoukoli část – a zjistěte, jak oko funguje a co se v něm děje při nejčastějších nemocech.' }),
      h('div', { class: 'karty' },
        karta('🔪', 'Rozříznout oko', 'Co je uvnitř', () => { jdi({ typ: 'scena', id: 'model' }); modul('model').nastavRez('vodorovny', 0, true); }),
        karta('📖', 'Části oka', 'Všech 36 částí s výkladem', () => jdi({ typ: 'tema', id: 'casti' })),
        karta('🔦', 'Cesta světla', 'Od rohovky po mozek', () => jdi({ typ: 'tema', id: 'svetlo' })),
        karta('📐', 'Dioptrie a brýle', 'Paprsky v oku', () => jdi({ typ: 'scena', id: 'optika' })),
        karta('🩺', 'Nemoci a vady', 'Příznaky, léčba, ukázky', () => jdi({ typ: 'tema', id: 'nemoci' })),
        karta('👓', 'Simulátor vidění', 'Jak vidí nemocné oko', () => jdi({ typ: 'scena', id: 'videni' })),
        karta('🔴', 'Oční pozadí', 'Co vidí lékař', () => jdi({ typ: 'scena', id: 'pozadi' })),
        karta('🚑', 'Kdy k lékaři', 'Varovné příznaky', () => jdi({ typ: 'tema', id: 'lekar' }))),
      h('h3', { text: 'Ovládání modelu' }),
      h('ul', null, ['Tažením otáčíte, kolečkem nebo dvěma prsty přibližujete, pravým tlačítkem posouváte.', 'Klepnutím na část zobrazíte její popis. Dalším klepnutím na stejné místo se dostanete o vrstvu hlouběji.',
        'Nad modelem jsou nabídky Pohled, Řez, Vrstvy a Živé oko.'].map(t => h('li', { text: t }))),
      h('div', { class: 'ramecek' }, h('p', { text: 'Model ukazuje pravé oko dospělého člověka v průměrných rozměrech. Velmi tenké vrstvy (sítnice, cévnatka) jsou mírně zesílené, aby byly vidět.' })));
  },
  casti() {
    panel.append(drobky(domu, 'Části oka'), h('h2', { text: 'Části oka' }),
      h('p', { class: 'perex', text: 'Vyberte část ze seznamu, nebo na ni klepněte přímo v modelu.' }), seznamCasti());
  },
  nemoci() {
    panel.append(drobky(domu, 'Nemoci a vady'), h('h2', { text: 'Nemoci a vady oka' }),
      h('p', { class: 'perex', text: 'U každé nemoci najdete vysvětlení, příznaky, léčbu a názorné ukázky v modelu, na očním pozadí nebo v simulátoru vidění.' }));
    for (const sk of D.SKUPINY_NEMOCI) {
      panel.append(h('h3', { text: sk.iko + ' ' + T(sk.nazev) }), h('div', { class: 'karty' },
        Object.entries(D.NEMOCI).filter(([, n]) => n.skupina === sk.id).map(([id, n]) => karta(n.nalehavost === 'ihned' ? '🚨' : n.ukazky[0].iko, n.nazev, n.kratce, () => jdi({ typ: 'nemoc', id })))));
    }
  },
  svetlo() {
    const kroky = [
      ['slzny_film', 'Slzný film', 'Světlo nejdřív projde tenkou vrstvou slz, která vyhlazuje povrch oka.', 'rohovka'],
      ['rohovka', 'Rohovka', 'Největší lom světla – asi dvě třetiny síly celého oka. Paprsky se začnou sbíhat.', 'rohovka'],
      ['predni_komora', 'Přední komora', 'Čirá komorová voda světlo nezdržuje.', 'predni_komora'],
      ['zornice', 'Zornice', 'Duhovka propustí jen svazek uprostřed. Na světle se zornice zúží, ve tmě rozšíří.', 'zornice'],
      ['cocka', 'Čočka', 'Doladí zaostření: na blízko se vyklene, do dálky zploští.', 'cocka'],
      ['sklivec', 'Sklivec', 'Průhledný rosol vyplňuje oko; paprsky se v něm sbíhají k sítnici.', 'sklivec'],
      ['zluta_skvrna', 'Sítnice a žlutá skvrna', 'Na sítnici vznikne ostrý, zmenšený a převrácený obraz. Světločivné buňky ho změní na elektrické signály.', 'zluta_skvrna'],
      ['nerv', 'Zrakový nerv', 'Přes milion vláken odvádí signály z oka.', 'nerv'],
      ['zrakova_draha', 'Mozek', 'Zraková kůra v týlu spojí pohledy obou očí a teprve tady vzniká to, co vidíme.', null]
    ];
    panel.append(drobky(domu, 'Jak vidíme'), h('h2', { text: 'Cesta světla okem' }),
      h('p', { class: 'perex', text: 'Oko je jako fotoaparát: rohovka a čočka jsou objektiv, duhovka clona a sítnice snímač. Projděte cestu světla krok za krokem.' }),
      h('div', { class: 'ukazky' }, kroky.map((k, i) => h('button', { type: 'button', class: 'ukazka', onclick: e => {
        panel.querySelectorAll('.ukazka').forEach(b => b.classList.remove('aktivni')); e.currentTarget.classList.add('aktivni');
        if (k[3]) ukazCastVModelu(k[3], false); else ukazScenu('schema:draha');
      } }, h('span', { class: 'iko', text: (i + 1) + '.' }), h('span', null, h('b', { text: k[1] }), h('small', { text: k[2] }))))),
      h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-plne tl-maly', text: '📐 Sledovat paprsky v řezu', onclick: () => jdi({ typ: 'scena', id: 'optika' }) })),
      h('div', { class: 'ramecek tip' }, h('h3', { text: '💡 Obraz vzhůru nohama' }), h('p', { text: 'Obraz na sítnici je převrácený, stejně jako ve fotoaparátu. Mozku to nevadí – nic neotáčí, jen má odmalička spojeno, že co dopadá na dolní část sítnice, je ve skutečnosti nahoře.' })));
    if (stav.scena !== 'model') ukazScenu('model');
    modul('model').nastavRez('vodorovny', 0, true);
  },
  zornice() {
    const m = modul('model');
    POM.pripoj(panel, drobky(domu, 'Jak vidíme'), h('h2', { text: 'Zornice a světlo' }),
      h('p', { class: 'perex', text: 'Zornice je clona oka. Posuvníkem měňte okolní světlo a sledujte duhovku v modelu.' }),
      model ? POM.posuvnik({ nazev: 'Okolní světlo', od: 0, do: 1, krok: 0.01, hodnota: (8 - model.stav.zornice) / 6, format: v => POM.cislo(8 - 6 * v, 1) + ' mm', naZmenu: v => model.nastav({ zornice: 8 - 6 * v }) }) : null,
      model ? h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-plne tl-maly', text: '🔦 Posvítit do oka', onclick: () => m.posvit() })) : null,
      ...odstavce(D.CASTI.zornice.text),
      h('div', { class: 'ramecek tip' }, h('h3', { text: '💡 Proč tak malý rozsah?' }), h('p', { text: 'Zornice změní množství světla jen asi šestnáctkrát, ale oko zvládá rozdíl jasu miliardkrát větší – mezi nocí při hvězdách a sněhem na slunci. Zbytek obstará sítnice, která mění svou citlivost. Trvá jí to ale desítky minut.' })),
      h('h3', { text: 'Souvisí' }), h('div', { class: 'stitky' }, ['duhovka', 'zornice', 'tycinky_cipky'].map(stitekCasti)));
    if (stav.scena !== 'model') ukazScenu('model');
    if (model) { model.rez('zadny'); model.pohled({ misto: [-14, 5, 50], cil: [0, 0, 8] }); }
  },
  pohyby() {
    panel.append(drobky(domu, 'Jak vidíme'), h('h2', { text: 'Pohyby oka a svaly' }),
      h('p', { class: 'perex', text: 'Okem pohybuje šest svalů. Táhněte kolečkem vpravo dole v modelu a sledujte, které svaly se stahují (zčervenají a ztloustnou) a které se natahují.' }),
      infoBox(),
      h('h3', { text: 'Šest svalů' }), h('div', { class: 'seznam-casti' }, SVALY.map(id => h('button', { type: 'button', onclick: () => jdi({ typ: 'cast', id }) }, h('span', { text: D.CASTI[id].nazev }), h('small', { text: D.CASTI[id].kratce })))),
      h('div', { class: 'ramecek tip' }, h('h3', { text: '💡 Nejrychlejší svaly těla' }), h('p', { text: 'Oči přeskakují z místa na místo asi třikrát za sekundu, i když si toho nevšimneme. Při takovém skoku se oko otočí rychlostí až 500° za sekundu.' })),
      h('p', { text: 'Svaly obou očí pracují vždy společně. Když se díváte doprava, v pravém oku táhne zevní přímý sval a v levém vnitřní přímý – přesně stejnou silou. Když souhra selže, vzniká šilhání a dvojité vidění.' }),
      h('div', { class: 'stitky' }, [stitekNemoci('silhani'), stitekNemoci('tupozrakost')]));
    if (stav.scena !== 'model') ukazScenu('model');
    const m = modul('model');
    if (model) { model.rez('zadny'); model.pohled('svaly'); m.ukazPad(true); }
  },
  lekar() {
    panel.append(drobky(domu, 'Kdy k lékaři'), h('h2', { text: 'Kdy k lékaři' }),
      h('p', { class: 'perex', text: 'Některé příznaky nesnesou odklad. Když si nejste jistí, raději se nechte vyšetřit – u očí platí, že včasná léčba často zachrání zrak.' }));
    for (const s of D.VAROVNE) panel.append(h('div', { class: 'ramecek ' + (s.kdy === 'ihned' ? 'pozor' : s.kdy === 'brzy' ? 'tip' : '') }, h('h3', { text: s.iko + ' ' + T(s.nazev) }),
      h('ul', null, s.body.map(b => h('li', null, h('b', { text: b[0] }), ' – ', h('span', { text: b[1] }), b[2].length ? h('span', { class: 'stitky', style: 'display:inline-flex;margin:0 0 0 6px' }, b[2].map(stitekNemoci)) : null)))));
    panel.append(h('h3', { text: '⛑️ První pomoc' }), h('dl', { class: 'vyklad' }, D.PRVNI_POMOC.flatMap(p => [h('dt', { text: p[0] }), h('dd', { text: p[1] })])),
      h('h3', { text: '🛡️ Jak o oči pečovat' }), h('dl', { class: 'vyklad' }, D.PECE.flatMap(p => [h('dt', { text: p[0] }), h('dd', { text: p[1] })])),
      h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '🩺 Jak probíhá oční vyšetření', onclick: () => jdi({ typ: 'tema', id: 'vysetreni' }) })));
  },
  vysetreni() {
    panel.append(drobky(domu, 'U lékaře'), h('h2', { text: 'Jak probíhá oční vyšetření' }),
      h('p', { class: 'perex', text: 'Běžná prohlídka u očního lékaře nebolí a trvá asi půl hodiny. Tohle vás může čekat.' }),
      h('dl', { class: 'vyklad' }, D.VYSETRENI.flatMap(p => [h('dt', { text: p[0] }), h('dd', { text: p[1] })])),
      h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '🔴 Podívat se na oční pozadí', onclick: () => jdi({ typ: 'scena', id: 'pozadi' }) }),
        h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '💧 Nitrooční tlak', onclick: () => jdi({ typ: 'scena', id: 'voda' }) })));
  },
  slovnicek() {
    const hledat = h('input', { type: 'search', class: 'vyber', placeholder: 'Hledat pojem…', style: 'width:100%;margin:6px 0', 'aria-label': 'Hledat pojem', oninput: e => {
      const q = e.target.value.trim().toLowerCase();
      seznam.querySelectorAll('dt').forEach(dt => { const dd = dt.nextElementSibling, ano = !q || (dt.textContent + ' ' + dd.textContent).toLowerCase().includes(q); dt.hidden = dd.hidden = !ano; });
    } });
    const seznam = h('dl', { class: 'vyklad' }, D.SLOVNICEK.flatMap(p => [h('dt', { text: p[0] }), h('dd', { text: p[1] })]));
    panel.append(drobky(domu, 'Slovníček'), h('h2', { text: 'Slovníček' }), hledat, seznam);
  }
};

/* ============================== NAVIGACE ============================== */

/* kontext: { typ: 'cast'|'nemoc'|'tema'|'scena', id }. volby.zModelu = výběr přišel klepnutím v modelu. */
function jdi(kontext, volby) {
  volby = volby || {};
  stav.kontext = kontext; stav.hloubka = !!volby.hloubka;
  if (kontext.typ !== 'nemoc') { stav.ukazka = null; uzdravModel(); if (moduly.model && stav.scena === 'model') moduly.model.spodek($('scenaSpodek')); }
  if (kontext.typ === 'cast') {
    const c = D.CASTI[kontext.id];
    if (V_MODELU[kontext.id]) { if (volby.zModelu && model) model.vyber(kontext.id); else if (!volby.nechatScenu || stav.scena === 'model') ukazCastVModelu(kontext.id, true); }
    else if (c && c.schema && !volby.nechatScenu) ukazScenu(c.schema === 'voda' ? 'voda' : 'schema:' + c.schema, { zvyrazni: kontext.id });
    if (stav.scena === 'model' && moduly.model) moduly.model.spodek($('scenaSpodek'));
  } else if (kontext.typ === 'nemoc') {
    const n = D.NEMOCI[kontext.id];
    if (n) { spustUkazku(n.ukazky[0]); zapisAdresu(); return; }
  } else if (kontext.typ === 'scena') {
    ukazScenu(kontext.id, kontext.id.includes(':') ? {} : undefined);
    if (kontext.id === 'model' && model) { model.vyber(null); moduly.model.spodek($('scenaSpodek')); }
  } else if (kontext.typ === 'tema') {
    if (!stav.scena) ukazScenu('model');
  }
  vykresliPanel();
  zapisAdresu();
}

function zapisAdresu() {
  const k = stav.kontext, h2 = k.typ === 'tema' && k.id === 'uvod' ? '' : '#' + k.typ + '=' + k.id;
  try { history.replaceState(null, '', location.pathname + location.search + h2); } catch (e) { /* file:// nebo sandbox */ }
}

function zAdresy() {
  const m = /^#(cast|nemoc|tema|scena)=([\w:]+)$/.exec(location.hash);
  if (m) {
    const [, typ, id] = m, [druh, varianta] = id.split(':');
    const zname = typ === 'cast' ? Object.hasOwn(D.CASTI, id) : typ === 'nemoc' ? Object.hasOwn(D.NEMOCI, id) : typ === 'tema' ? Object.hasOwn(TEMATA, id) :
      Object.hasOwn(JEVISTE, druh) && (druh === 'schema' ? Object.hasOwn(window.OKO_SCHEMATA.NAZVY, varianta || '') : druh === 'test' ? Object.hasOwn(window.OKO_TESTY.NAZVY, varianta || '') : !varianta);
    if (zname) return { typ, id };
  }
  return { typ: 'tema', id: 'uvod' };
}

ukazScenu('model');
jdi(zAdresy());
addEventListener('hashchange', () => { const k = zAdresy(); if (k.typ !== stav.kontext.typ || k.id !== stav.kontext.id) jdi(k); });
// změna tématu: plátna kreslená barvami tématu se překreslí
new MutationObserver(() => { for (const k in moduly) if (moduly[k].velikost && k !== 'model') moduly[k].velikost(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
