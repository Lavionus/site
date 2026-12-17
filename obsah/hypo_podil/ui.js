/* Dělení hypotéky ve dvou – obsluha stránky (výpočty jsou v jadro.js → window.HYPO).
   Stav = jeden objekt (HYPO.normalizuj), formulář a seznam událostí ho jen zobrazují.
   Kroky zpět: po každé dokončené změně se uloží snímek stavu (krok()).               */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const H = window.HYPO;
const KLIC = 'webapp_hypo_podil_v1', KLIC_VAR = 'webapp_hypo_podil_varianty';
const dosad = (s, p) => p ? s.replace(/\{(\w+)\}/g, (c, k) => (p[k] === undefined ? c : p[k])) : s;
const T = (s, p) => (window.I18N && I18N.t) ? I18N.t(s, p) : dosad(typeof s === 'string' ? s : s.other, p);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- formáty ---------- */
const cis = (n, d) => n.toLocaleString('cs-CZ', { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 });
const pevne = t => t.replace(/ (Kč|CZK)/, '\u00a0$1');          // částka se od měny nezalomí
function fmt(n) { return isFinite(n) ? pevne(T('{n} Kč', { n: cis(Math.round(n)) })) : '–'; }
function fmtM(n) { return isFinite(n) ? pevne(T('{n} Kč / měs.', { n: cis(Math.round(n)) })) : '–'; }
function pct(n) { return isFinite(n) ? cis(n, 1) + ' %' : '–'; }
function saz(n) { return cis(n, 2).replace(/([,.]\d)0$/, '$1') + ' %'; }
function doba(m) {
  if (!isFinite(m) || m <= 0) return '–';
  const r = Math.floor(m / 12), z = m % 12, c = [];
  if (r) c.push(T({ one: '{n} rok', few: '{n} roky', other: '{n} let' }, { n: r }));
  if (z || !r) c.push(T('{n} měs.', { n: z }));
  return c.join(' ');
}
// „37. měsíc (5/2029)“ – datum jen když je zadaná první splátka
function kdy(m) { const d = H.popisDatum(stav, m); return T('{m}. měsíc', { m }) + (d ? ' (' + d + ')' : ''); }
// totéž ve 2. pádě: „do 37. měsíce (5/2029)“
function kdyG(m) { const d = H.popisDatum(stav, m); return T('{m}. měsíce', { m }) + (d ? ' (' + d + ')' : ''); }
function hlaska(text, druh) { return '<div class="hlaska ' + (druh || 'varovani') + '">' + esc(text) + '</div>'; }

/* ---------- stav ---------- */
let stav = H.vychozi();
// jména k zobrazení: výchozí „Osoba A/B“ se v jiném jazyce přeloží, vlastní jména zůstávají
const jm = { get A() { return stav.jmA === 'Osoba A' ? T('Osoba A') : stav.jmA; }, get B() { return stav.jmB === 'Osoba B' ? T('Osoba B') : stav.jmB; } };
let R = null, BEZ = null, DOP = [];
let varianty = [];
let zalozka = 'zadani', planRezim = 'roky', zatezOd = null;
let uklizetHash = false;          // zapne se, když prohlížeč ukládání nedovolí nebo po „Odkaz“
const zpet = [], znovu = [];
let zaklad = '';                  // stav po posledním potvrzeném kroku (JSON)

const POLE_CISLA = ['vkladA', 'vkladB', 'hypo', 'sazba', 'roky', 'fixace', 'startRok', 'cilA', 'prodejCena', 'prodejNaklady'];
function zFormulare() {
  const o = { verze: H.VERZE, udalosti: stav.udalosti, sledovany: stav.sledovany, jmA: $('jmA').value, jmB: $('jmB').value,
              cilTyp: $('cilTyp').value, startMesic: +$('startMesic').value, prodejZpusob: $('prodejZpusob').value };
  POLE_CISLA.forEach(k => { o[k] = +$(k).value || 0; });
  stav = H.normalizuj(o);
}
function doFormulare() {
  ['jmA', 'jmB', 'vkladA', 'vkladB', 'hypo', 'sazba', 'fixace', 'cilTyp', 'cilA', 'startMesic', 'prodejZpusob'].forEach(k => { $(k).value = stav[k]; });
  $('roky').value = Math.round(stav.roky * 1000) / 1000;
  $('startRok').value = stav.startRok || '';
  $('prodejCena').value = stav.prodejCena || ''; $('prodejNaklady').value = stav.prodejNaklady || '';
}
// snímek pro kroky zpět – bez měsíce sledovaného ve Shrnutí (listování v něm není úprava zadání)
const snimek = () => JSON.stringify(Object.assign({}, stav, { sledovany: 0 }));
function krok() {
  const ted = snimek();
  if (ted === zaklad) return;
  zpet.push(zaklad); if (zpet.length > 100) zpet.shift();
  znovu.length = 0; zaklad = ted; tlacitkaKroku();
}
function tlacitkaKroku() { $('btnZpet').disabled = !zpet.length; $('btnZnovu').disabled = !znovu.length; }
function obnov(json) {
  const sled = stav.sledovany;
  stav = H.normalizuj(JSON.parse(json)); stav.sledovany = sled;
  zaklad = snimek();
  doFormulare(); kresliUdalosti(); prepocti(); tlacitkaKroku();
}
// nahradí celé zadání (import, varianta, výchozí) jako jeden krok, který jde vrátit
function nahrad(novy) {
  krok();
  stav = H.normalizuj(novy);
  doFormulare(); kresliUdalosti(); prepocti(); krok();
}

/* ---------- dnešek a sledovaný měsíc ---------- */
let dnesFn = () => new Date();                                     // testy si dnešek podstrčí (HYPO_UI.nastavDnes)
const dnesM = () => H.dnesMesic(stav, dnesFn());                    // měsíc splácení, který běží dnes; null bez data první splátky
// měsíc, ke kterému se ukazuje Shrnutí: ručně zvolený, jinak dnešní (bez data první splátky první)
function sledovanyM() {
  const konec = R.radky.length - 1;
  if (stav.sledovany > 0) return Math.min(stav.sledovany, konec);
  const d = dnesM();
  return d == null ? Math.min(1, konec) : Math.min(Math.max(0, d), konec);
}
const zaJak = n => T('za {d}', { d: doba(n) });

/* ---------- výběr měsíce: číslo měsíce splácení, nebo kalendářní měsíc a rok (druhé se dopočítá) ---------- */
const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
function vmHtml(atributy, m, popis) {
  const d = H.datum(stav, m);
  let h = '<span class="vm" data-vm><input type="text" inputmode="numeric" data-cast="cislo" ' + atributy + ' value="' + m + '" aria-label="' +
    esc(popis || T('Měsíc splácení nebo datum')) + '" title="' + esc(T('Číslo měsíce splácení (1 = první splátka), nebo datum jako 5/2029')) + '">';
  if (d) h += '<span class="vm-je" aria-hidden="true">=</span><select data-cast="m" aria-label="' + esc(T('Kalendářní měsíc')) + '">' +
    MESICE.map((x, i) => '<option value="' + (i + 1) + '"' + (i + 1 === d.mesic ? ' selected' : '') + '>' + esc(T(x)) + '</option>').join('') + '</select>' +
    '<input type="number" data-cast="rok" min="' + stav.startRok + '" max="' + (stav.startRok + 100) + '" step="1" value="' + d.rok + '" aria-label="' + esc(T('Rok')) + '">';
  else h += '<button type="button" class="vm-kal jen-obrazovka" data-kalendar title="' + esc(T('Vybírat kalendářní měsíc a rok půjde, až když v Zadání vyplníte první splátku')) + '">📅</button>';
  return h + '</span>';
}
function vmNastav(obal, m) {
  obal.querySelector('[data-cast="cislo"]').value = m;
  const d = H.datum(stav, m), sel = obal.querySelector('[data-cast="m"]');
  if (d && sel) { sel.value = d.mesic; obal.querySelector('[data-cast="rok"]').value = d.rok; }
}
// výběr na pevném místě stránky (Shrnutí, Plánování): postaví se jednou, pak se jen přepisují hodnoty
function vmDo(el, atributy, m, popis) {
  const podoba = stav.startMesic + '/' + stav.startRok;
  if (el.dataset.podoba !== podoba || !el.firstChild) { el.innerHTML = vmHtml(atributy, m, popis); el.dataset.podoba = podoba; }
  else vmNastav(el.firstChild, m);
}
// přečte pole s číslem měsíce nebo datem; při chybě vrátí původní hodnotu a NaN
function ctiMesic(t, puvodni) {
  const m = H.parsujKdy(t.value, stav);
  if (!isNaN(m)) return m;
  const jeDatum = /\d{4}/.test(t.value);
  Dialog.chyba(jeDatum && !stav.startRok ? T('Datum jde zadat, až když v Zadání vyplníte měsíc a rok první splátky.')
    : jeDatum && /^\s*[\d\s.\/-]+$/.test(t.value) ? T('Tenhle měsíc je mimo dobu splácení – první splátka je {d}.', { d: H.popisDatum(stav, 1) })
    : T('Nerozumím údaji „{co}“ – zadejte číslo měsíce splácení, nebo datum jako 5/2029.', { co: t.value }));
  t.value = puvodni;
  return NaN;
}
// změna kalendářního měsíce nebo roku → dopočítat číslo měsíce a ohlásit ji jako změnu hlavního pole
document.addEventListener('change', e => {
  const t = e.target, cast = t.dataset && t.dataset.cast, obal = cast && cast !== 'cislo' && t.closest('[data-vm]');
  if (!obal) return;
  const hl = obal.querySelector('[data-cast="cislo"]');
  const m = H.datumNaMesic(stav, Math.round(+obal.querySelector('[data-cast="rok"]').value), +obal.querySelector('[data-cast="m"]').value);
  if (isNaN(m)) {
    Dialog.chyba(T('Tenhle měsíc je mimo dobu splácení – první splátka je {d}.', { d: H.popisDatum(stav, 1) }));
    vmNastav(obal, isFinite(+hl.value) && hl.value !== '' ? +hl.value : 1); return;        // v poli je vždy číslo (i 0 = před začátkem)
  }
  hl.value = m;
  hl.dispatchEvent(new Event('change', { bubbles: true }));
  // seznam událostí se po změně překreslí – vrátit kurzor do stejné části výběru
  const a = document.activeElement, novy = !document.contains(t) && a && a.closest && a.closest('[data-vm]');
  if (novy) { const x = novy.querySelector('[data-cast="' + cast + '"]'); if (x) x.focus({ preventScroll: true }); }
});

/* ---------- přepočet a vykreslení ---------- */
function prepocti() {
  R = H.simuluj(stav); BEZ = H.simuluj(stav, { bezMimo: true }); DOP = H.dopady(stav, R);
  document.querySelectorAll('.ljmA').forEach(e => { e.textContent = jm.A; });
  document.querySelectorAll('.ljmB').forEach(e => { e.textContent = jm.B; });
  kresliZadani(); kresliPrehled(); kresliDopady(); kresliSouhrnUdalosti(); kresliShrnuti(); kresliVysledek();
  if (zalozka === 'vysledek') { kresliGrafy(); kresliZatez(); }
  if (zalozka === 'plan') kresliPlan();
  if (zalozka === 'planovani') kresliPlanovani();
  if (zalozka === 'porovnani') kresliVarianty();
  uloz();
}

function kresliZadani() {
  const v = R.v, pA = R.startA, pB = R.startB, suma = pA + pB;
  const podA = suma > 0 ? pA / suma * 100 : v.cil * 100;
  $('poleCil').hidden = v.typ !== 'vlastni';
  if (v.typ !== 'vlastni') $('cilA').value = (v.cil * 100).toFixed(1);

  $('vzCelk').textContent = fmt(v.C);
  $('vzCilPct').textContent = v.typ === 'pul' ? T('polovina') : pct(v.cil * 100) + ' / ' + pct((1 - v.cil) * 100);
  $('vzCil').textContent = v.typ === 'pul' ? fmt(v.C / 2) : fmt(v.cil * v.C) + ' / ' + fmt((1 - v.cil) * v.C);
  $('vzCilA2').textContent = fmt(v.cil * v.C);
  $('vzCilB2').textContent = fmt((1 - v.cil) * v.C);
  $('vzVkA').textContent = fmt(v.vA);
  $('vzVkB').textContent = fmt(v.vB);
  $('vzDluhA').textContent = fmt(pA);
  $('vzDluhB').textContent = fmt(pB);
  $('vzKontrola').textContent = fmt(pA + pB);

  const zpravy = [];
  if (v.C <= 0) zpravy.push(hlaska(T('Zadejte vklady a výši hypotéky.'), 'chyba'));
  const pres = (jm, vklad, cil) => hlaska(T('{kdo} už vlastním vkladem {vklad} přesahuje svůj cílový podíl {pct} (ten odpovídá částce {cil}). Na hypotéce by tedy neplatil(a) nic a rozdíl {rozdil} je potřeba vyrovnat jinak – hotově, nebo větším podílem na nemovitosti.',
    { kdo: jm, vklad: fmt(vklad), pct: pct(cil * 100), cil: fmt(cil * v.C), rozdil: fmt(vklad - cil * v.C) }));
  if (R.varovani.includes('A')) zpravy.push(pres(jm.A, v.vA, v.cil));
  if (R.varovani.includes('B')) zpravy.push(pres(jm.B, v.vB, 1 - v.cil));
  $('hlaskyStart').innerHTML = zpravy.join('');

  $('barA').style.width = podA + '%';
  $('barB').style.width = (100 - podA) + '%';
  $('barA').textContent = podA >= 14 ? pct(podA) : '';
  $('barB').textContent = (100 - podA) >= 14 ? pct(100 - podA) : '';
  $('splA').textContent = fmtM(R.spl0A);
  $('splB').textContent = fmtM(R.spl0B);
  $('dluhA').textContent = fmt(pA);
  $('dluhB').textContent = fmt(pB);
  $('pctA').textContent = pct(podA);
  $('pctB').textContent = pct(100 - podA);
  $('splCelk').textContent = fmtM(R.spl0A + R.spl0B);
}

function kresliPrehled() {
  const s = R.spl0A + R.spl0B, p = s > 0 ? R.spl0A / s * 100 : R.v.cil * 100;
  $('phA').textContent = fmt(R.spl0A) + ' (' + pct(p) + ')';
  $('phB').textContent = fmt(R.spl0B) + ' (' + pct(100 - p) + ')';
  $('phCelk').textContent = fmtM(s);
  $('phDoba').textContent = doba(R.mesic);
  $('phUrok').textContent = fmt(R.urok);
  $('phPodil').textContent = pct(R.podilA) + ' / ' + pct(100 - R.podilA);
  const n = stav.udalosti.length;
  $('pocetUdalosti').textContent = n; $('pocetUdalosti').hidden = !n;
  const d = dnesM(), konec = R.radky.length - 1;
  $('phDnesObal').hidden = d == null;
  if (d != null) $('phDnes').textContent = d < 1 ? T('před první splátkou') : d > konec ? T('splaceno')
    : T('{m}. měsíc', { m: d }) + ' · ' + T('zbývá {c}', { c: fmt(R.radky[d].dA + R.radky[d].dB) });
}

/* ---------- události ---------- */
const TYPY = { mimo: 'Mimořádná splátka', sazba: 'Změna sazby', doba: 'Změna splatnosti', rozdeleni: 'Dočasně jiné rozdělení' };
const OPAK = [[0, 'Jednorázově'], [1, 'Každý měsíc'], [3, 'Každé 3 měsíce'], [6, 'Každých 6 měsíců'], [12, 'Každý rok']];

function kresliUdalosti() {
  const opt = (v, text, sel) => '<option value="' + v + '"' + (sel ? ' selected' : '') + '>' + esc(text) + '</option>';
  const pole = (popis, html, trida) => '<label' + (trida ? ' class="' + trida + '"' : '') + '><span>' + esc(popis) + '</span>' + html + '</label>';
  const cislo = (k, val, extra) => '<input type="number" data-k="' + k + '" value="' + val + '" ' + (extra || '') + '>';
  const pozn = u => pole(T('Poznámka'), '<input type="text" data-k="pozn" maxlength="200" data-i18n="ne" value="' + esc(u.pozn) + '">', 'siroke');
  $('seznamUdalosti').innerHTML = stav.udalosti.length ? stav.udalosti.map((u, i) => {
    let p = '', barva = '';
    if (u.typ === 'mimo') {
      barva = u.kdo === 'A' ? ' barva-A' : u.kdo === 'B' ? ' barva-B' : '';
      p += pole(T('Kdo platí'), '<select data-k="kdo">' + opt('A', jm.A, u.kdo === 'A') + opt('B', jm.B, u.kdo === 'B') +
        opt('pomer', T('Oba – v poměru splátek'), u.kdo === 'pomer') + opt('pul', T('Oba – napůl'), u.kdo === 'pul') + '</select>');
      p += pole(T('Částka (Kč)'), cislo('hodnota', u.hodnota, 'min="0" step="' + (u.opak ? 500 : 10000) + '"'));
      p += pole(T('Co se změní'), '<select data-k="nasledek">' + opt('splatka', T('Nižší splátka, doba stejná'), u.nasledek === 'splatka') +
        opt('doba', T('Stejná splátka, kratší doba'), u.nasledek === 'doba') + '</select>');
      const seznam = OPAK.some(o => o[0] === u.opak) ? OPAK : OPAK.concat([[u.opak, T('Každých {n} měsíců', { n: u.opak })]]);
      p += pole(T('Opakování'), '<select data-k="opak">' + seznam.map(o => opt(o[0], T(o[1]), o[0] === u.opak)).join('') + '</select>');
      if (u.opak) p += pole(T('Kolikrát (0 = do doplacení)'), cislo('pocet', u.pocet, 'min="0" step="1"'));
      p += pole(T('Poplatek bance (Kč)'), cislo('poplatek', u.poplatek, 'min="0" step="100"'));
    } else if (u.typ === 'sazba') {
      barva = ' barva-s';
      p += pole(T('Nová sazba (% ročně)'), cislo('hodnota', u.hodnota, 'min="0" max="100" step="0.01"'));
      p += pole(T('Co se změní'), '<select data-k="nasledek">' + opt('splatka', T('Přepočítat splátku, doba stejná'), u.nasledek === 'splatka') +
        opt('doba', T('Nechat splátku, změní se doba'), u.nasledek === 'doba') + '</select>');
    } else if (u.typ === 'doba') {
      p += pole(T('Nově zbývá splácet (měsíců)'), cislo('hodnota', u.hodnota, 'min="1" max="720" step="1"'));
    } else {
      p += pole(T('Do měsíce (včetně)'), vmHtml('data-k="do"', u.do, T('Do měsíce (včetně)')));
      p += pole(T('Podíl na splátce – {kdo} (%)', { kdo: jm.A }), cislo('hodnota', u.hodnota, 'min="0" max="100" step="5"'));
    }
    return '<div class="ud' + barva + (u.zapnuto ? '' : ' vypnuto') + '" data-i="' + i + '">' +
      '<div class="ud-hlava">' +
        '<label class="zap" title="' + esc(T('Započítat do výpočtu')) + '"><input type="checkbox" data-k="zapnuto"' + (u.zapnuto ? ' checked' : '') +
          ' aria-label="' + esc(T('Započítat do výpočtu')) + '"></label>' +
        '<span class="kdy">' + esc(T('Měsíc')) + ' ' + vmHtml('data-k="mesic"', u.mesic) + '</span>' +
        '<span class="odznak" data-odznak="' + i + '" hidden></span>' +
        '<select data-k="typ" aria-label="' + esc(T('Druh události')) + '">' + Object.keys(TYPY).map(k => opt(k, T(TYPY[k]), k === u.typ)).join('') + '</select>' +
        '<span class="akce"><button data-akce="kopie" title="' + esc(T('Zkopírovat událost')) + '">⧉</button>' +
          '<button class="smaz" data-akce="smaz" title="' + esc(T('Smazat událost')) + '">✕</button></span>' +
      '</div>' +
      '<div class="ud-pole">' + p + pozn(u) + '</div>' +
      '<div class="dopad" data-dopad="' + i + '"></div></div>';
  }).join('') : '<div class="prazdno">' + esc(T('Zatím žádná událost – hypotéka se splácí podle výchozího poměru až do konce. Přidejte mimořádnou splátku nebo změnu sazby tlačítky nahoře, případně seznam naimportujte z CSV (nabídka Soubor).')) + '</div>';
}

// co která událost udělala – čte se ze záznamu simulace
function dopadText(u, i) {
  if (!u.zapnuto) return [T('Vypnuto – do výpočtu se nepočítá.'), ''];
  const z = R.log[i];
  if (!z) return [u.typ === 'mimo' && u.hodnota <= 0 ? T('Nulová částka – nic se nezmění.')
    : T('Až po doplacení hypotéky ({konec}) – tahle událost se už neprojeví.', { konec: T('{m}. měsíc', { m: R.mesic }) }), 'zle'];
  const c = [], pred = z.pred, po = z.po;
  const celkPred = pred.plA + pred.plB, celkPo = po.plA + po.plB;
  const splatky = () => {
    if (Math.abs(celkPred - celkPo) > 0.5) c.push(T('splátka bance {a} → {b}', { a: fmt(celkPred), b: fmt(celkPo) }));
    if (Math.abs(pred.plA - po.plA) > 0.5) c.push(jm.A + ' ' + fmt(pred.plA) + ' → ' + fmt(po.plA));
    if (Math.abs(pred.plB - po.plB) > 0.5) c.push(jm.B + ' ' + fmt(pred.plB) + ' → ' + fmt(po.plB));
    if (pred.konec !== po.konec) c.push(po.konec < pred.konec
      ? T('doplaceno o {d} dřív – {k}', { d: doba(pred.konec - po.konec), k: kdy(po.konec) })
      : T('doplaceno o {d} později – {k}', { d: doba(po.konec - pred.konec), k: kdy(po.konec) }));
  };
  let druh = '';
  if (u.typ === 'mimo') {
    const d = DOP[i];
    // u opakované splátky zasahují mezi výskyty jiné události – ukazují se proto jen součty a její vlastní přínos
    if (u.opak) {
      c.push(T('provedeno {n}×, celkem {c}, naposledy {k}', { n: z.pocet, c: fmt(z.castka), k: kdy(z.posledni) }));
      if (d && d.mesicu > 0) c.push(T('doplaceno o {d} dřív', { d: doba(d.mesicu) }));
    } else {
      if (z.castka < u.hodnota - 0.5) c.push(T('započteno jen {c} – víc dluhu už nezbývalo', { c: fmt(z.castka) }));
      splatky();
    }
    if (d && d.uspora > 1) c.push(T('úspora na úrocích {u}', { u: fmt(d.uspora) }));
    if (z.poplatek > 0) c.push(T('poplatky {p}', { p: fmt(z.poplatek) }));
  } else if (u.typ === 'sazba') {
    if (Math.abs(pred.sazba - po.sazba) < 0.0005) {
      druh = 'zle';
      c.push(T('stejná sazba, jaká platí i před změnou ({s}) – splátka se nemá podle čeho změnit; zadejte sazbu, kterou vám banka nabídla po konci fixace', { s: saz(po.sazba) }));
    } else {
      c.push(T('sazba {a} → {b}', { a: saz(pred.sazba), b: saz(po.sazba) }));
      splatky();
      if (z.nouze) { druh = 'zle'; c.push(T('původní splátka by nepokryla ani úrok, proto se přepočítala')); }
    }
  } else if (u.typ === 'doba') {
    c.push(T('dosud zbývalo {a}, nově {b}', { a: doba(pred.konec - z.mesic + 1), b: doba(u.hodnota) }));
    splatky();
  } else {
    const navic = z.castkaA;
    c.push(T('platí {n} měs.: {a} {x} / {b} {y}', { n: z.pocet, a: jm.A, x: fmt(pred.plA + pred.plB > 0 ? u.hodnota / 100 * (pred.plA + pred.plB) : 0),
      b: jm.B, y: fmt((1 - u.hodnota / 100) * (pred.plA + pred.plB)) }));
    if (Math.abs(navic) > 1) c.push(T('{kdo} tím zaplatí o {c} víc, než by odpovídalo poměru, a o to si doplácí svůj podíl dopředu',
      { kdo: navic > 0 ? jm.A : jm.B, c: fmt(Math.abs(navic)) }));
    const s = po.plA + po.plB;
    if (s > 0.5) c.push(T('poměr potom {a} / {b}', { a: pct(po.plA / s * 100), b: pct(po.plB / s * 100) }));
  }
  return ['→ ' + (c.join(' · ') || T('beze změny')), druh];
}
function kresliDopady() {
  document.querySelectorAll('#seznamUdalosti [data-dopad]').forEach(e => {
    const i = +e.dataset.dopad, u = stav.udalosti[i];
    if (!u) return;
    const d = dopadText(u, i);
    e.textContent = d[0]; e.className = 'dopad' + (d[1] ? ' ' + d[1] : '');
  });
  // kde je událost proti dnešku
  const dn = dnesM();
  document.querySelectorAll('#seznamUdalosti [data-odznak]').forEach(e => {
    const i = +e.dataset.odznak, u = stav.udalosti[i];
    if (!u || dn == null) { e.hidden = true; return; }
    const z = R.log[i], konec = u.typ === 'rozdeleni' ? u.do : (u.typ === 'mimo' && u.opak && z ? z.posledni : u.mesic);
    const bezi = u.mesic <= dn && konec >= dn;
    e.textContent = u.mesic > dn ? zaJak(u.mesic - dn) : !bezi ? T('proběhlo') : konec === u.mesic ? T('tento měsíc') : T('právě probíhá');
    e.className = 'odznak' + (bezi ? ' ted' : ''); e.hidden = false;
  });
}

function kresliSouhrnUdalosti() {
  const z = [];
  H.nadLimit(stav, R).forEach(x => z.push(hlaska(T('V {rok}. roce splácení jdou na mimořádné splátky {c}, to je {p} původní výše úvěru. Zdarma bývá mimořádná splátka jen na konci fixace a jednou ročně do 25 % – jinak si banka může účtovat náklady. Ověřte si to ve smlouvě a případný poplatek doplňte k události.',
    { rok: x.rok, c: fmt(x.castka), p: pct(x.pct) }), 'info')));
  $('hlaskyUdalosti').innerHTML = z.join('');
  const uA = BEZ.st.A.urok - R.st.A.urok, uB = BEZ.st.B.urok - R.st.B.urok;
  const r = (popis, a, b, c) => '<tr><td>' + esc(popis) + '</td><td>' + a + '</td><td>' + b + '</td><td>' + c + '</td></tr>';
  $('tabMimo').querySelector('tbody').innerHTML =
    r(T('Mimořádně zaplaceno'), fmt(R.st.A.mimo), fmt(R.st.B.mimo), fmt(R.mimo)) +
    r(T('Úspora na úrocích'), fmt(uA), fmt(uB), fmt(uA + uB)) +
    r(T('Poplatky bance'), fmt(R.st.A.poplatky), fmt(R.st.B.poplatky), fmt(R.poplatky)) +
    r(T('Zaplacené úroky'), fmt(R.st.A.urok), fmt(R.st.B.urok), fmt(R.urok)) +
    '<tr><td>' + esc(T('Splaceno za')) + '</td><td colspan="3">' + esc(doba(R.mesic) +
      (R.mesic !== BEZ.mesic ? ' ' + T('(bez mimořádných splátek {b})', { b: doba(BEZ.mesic) }) : '')) + '</td></tr>';
}

function seradUdalosti() { stav.udalosti.sort((a, b) => a.mesic - b.mesic); }
function zmenTyp(u, typ) {
  const n = H.novaUdalost(typ, u.mesic);
  n.zapnuto = u.zapnuto; n.pozn = u.pozn;
  // u sazby se předvyplní jiná hodnota než ta současná – jinak by událost nic nedělala
  if (typ === 'sazba') n.hodnota = Math.round((sazbaV(u.mesic) + 1) * 100) / 100;
  if (typ === 'doba') n.hodnota = Math.max(12, zbyvaV(u.mesic));
  return n;
}
// sazba a zbývající doba platné těsně před daným měsícem (podle poslední simulace)
function sazbaV(m) { const x = R && R.radky[Math.min(Math.max(0, m - 1), R.radky.length - 1)]; return x ? x.sazba : stav.sazba; }
function zbyvaV(m) { return R ? Math.max(1, R.mesic - m + 1) : Math.round(stav.roky * 12); }

function pridejUdalost(druh) {
  const n = Math.max(1, R ? R.mesic : Math.round(stav.roky * 12));
  const posledni = stav.udalosti.reduce((a, u) => Math.max(a, u.mesic), 0);
  const fix = stav.fixace > 0 ? Math.round(stav.fixace * 12) : 0;
  let u;
  if (druh === 'mimo') u = H.novaUdalost('mimo', Math.min(n, posledni ? posledni + 12 : 24));
  else if (druh === 'pravidelna') u = H.normalizujUdalost({ typ: 'mimo', mesic: Math.min(n, 13), hodnota: 2000, opak: 1, nasledek: 'doba', kdo: 'pomer' });
  else if (druh === 'sazba') {
    // první volné výročí fixace; bez fixace rok po poslední události
    const sazby = stav.udalosti.filter(x => x.typ === 'sazba').map(x => x.mesic);
    let m = fix ? fix + 1 : Math.min(n, posledni + 12 || 61);
    while (fix && sazby.includes(m) && m + fix <= 1200) m += fix;
    u = H.novaUdalost('sazba', m);
    u.hodnota = Math.round((sazbaV(m) + 1) * 100) / 100;
  } else if (druh === 'doba') {
    const m = Math.min(n, fix ? fix + 1 : 61);
    u = H.novaUdalost('doba', m);
    u.hodnota = Math.max(12, zbyvaV(m) - 60);
  } else u = H.normalizujUdalost({ typ: 'rozdeleni', mesic: Math.min(n, 13), do: Math.min(n, 24), hodnota: 100 });
  stav.udalosti.push(u);
  seradUdalosti(); kresliUdalosti(); prepocti(); krok();
  const karta = document.querySelector('#seznamUdalosti .ud[data-i="' + stav.udalosti.indexOf(u) + '"]');
  if (karta) { karta.scrollIntoView({ block: 'center', behavior: 'smooth' }); const p = karta.querySelector('[data-k="hodnota"]'); if (p) p.focus({ preventScroll: true }); }
}

/* ---------- shrnutí: stav k měsíci ---------- */
const sZnam = n => (n < -0.5 ? '−' : n > 0.5 ? '+' : '') + fmt(Math.abs(n));
function kresliShrnuti() {
  const m = sledovanyM(), k = H.stavK(stav, R, m), d = dnesM(), A = jm.A, B = jm.B, v = R.v;
  vmDo($('shrVyber'), 'data-shr-pole', m, T('Měsíc, ke kterému se shrnutí ukazuje'));
  const jinde = d != null && stav.sledovany !== 0 && m !== Math.min(Math.max(0, d), k.konec);
  $('shrJinde').hidden = !jinde;
  if (jinde) $('shrJinde').textContent = d < 1 ? T('dnes ještě před první splátkou') : d > k.konec ? T('dnes už je splaceno') : T('dnes je {k}', { k: kdy(d) });
  $('shrDnes').disabled = d == null || stav.sledovany === 0;
  $('shrDnes').title = d == null ? T('Dnešek poznám, až když v Zadání vyplníte měsíc a rok první splátky.') : T('Ukazovat stav k dnešku');
  document.querySelectorAll('#zal-shrnuti [data-shr]').forEach(b => { const n = +b.dataset.shr; if (n) b.disabled = n < 0 ? m <= 1 : m >= k.konec; });
  $('hlaskyShrnuti').innerHTML = (R.chyba ? hlaska(T('Tohle zadání se nedá splatit, čísla níže proto nedávají smysl – podívejte se na upozornění v záložce Výsledek.'), 'chyba') : '') +
    (d == null ? hlaska(T('Vyplňte v Zadání měsíc a rok první splátky – shrnutí se pak samo drží dnešního dne a u měsíců uvidíte kalendářní data. Zatím si měsíc vyberte číslem.'), 'info') : '');

  const celk = k.plA + k.plB;
  let veta;
  if (v.H <= 0) veta = T('Zadejte vklady a výši hypotéky.');
  else if (m === 0) veta = T('Splácení ještě nezačalo. První splátka bude {s}: {a} {x}, {b} {y}.', { s: fmt(celk), a: A, x: fmt(k.plA), b: B, y: fmt(k.plB) }) +
    (H.popisDatum(stav, 1) ? ' ' + T('Splatná je {d}.', { d: H.popisDatum(stav, 1) }) : '');
  else if (k.hotovo) veta = T('Hotovo – po splátce za {k} je hypotéka doplacená.', { k: kdy(m) });
  else veta = T('Po splátce za {k} máte splaceno {p} hypotéky. Bance zbývá doplatit {z} a při současném plánu budete splácet ještě {d}.',
    { k: kdy(m), p: pct(k.splacenoPct), z: fmt(k.Z), d: doba(k.zbyvaMesicu) });
  $('shrVeta').textContent = (stav.sledovany === 0 && d != null && d >= 1 && d <= k.konec ? T('Dnešní stav.') + ' ' : '') + veta.replace(/\.\.$/, '.');

  $('shrPostup').style.width = k.splacenoPct + '%';
  $('shrSplaceno').textContent = T('splaceno {a} z {h}', { a: fmt(Math.max(0, v.H - k.Z)), h: fmt(v.H) });
  $('shrZbyvaPct').textContent = T('zbývá {p}', { p: pct(100 - k.splacenoPct) });

  $('shrZ').textContent = fmt(k.Z);
  $('shrZPod').textContent = A + ' ' + fmt(k.dA) + ' · ' + B + ' ' + fmt(k.dB);
  $('shrSpl').textContent = k.hotovo ? '–' : fmtM(celk);
  let pod = k.hotovo ? T('splaceno') : A + ' ' + fmt(k.plA) + ' · ' + B + ' ' + fmt(k.plB);
  if (!k.hotovo && k.pristi && (Math.abs(k.pristi.plA - k.plA) > 0.5 || Math.abs(k.pristi.plB - k.plB) > 0.5))
    pod += ' — ' + T('od příštího měsíce {s}: {a} {x}, {b} {y}', { s: fmt(k.pristi.plA + k.pristi.plB), a: A, x: fmt(k.pristi.plA), b: B, y: fmt(k.pristi.plB) });
  $('shrSplPod').textContent = pod;
  $('shrKonec').textContent = k.hotovo ? T('splaceno') : doba(k.zbyvaMesicu);
  $('shrKonecPod').textContent = T('poslední splátka: {k}', { k: kdy(k.konec) });
  $('shrSazba').textContent = saz(k.sazba);
  const fix = stav.fixace > 0 ? Math.round(stav.fixace * 12) : 0, c = [];
  if (fix && m <= fix && fix < k.konec) c.push(T('fixace do {k}', { k: kdyG(fix) }));
  if (k.udalost) c.push(T('nejbližší událost: {co} – {k}', { co: T(TYPY[k.udalost.typ]), k: kdy(k.udalost.mesic) }) + ', ' + zaJak(k.udalost.mesic - m));
  else if (!k.hotovo) c.push(T('žádná další událost není naplánovaná'));
  $('shrSazbaPod').innerHTML = c.map(esc).join('<br>');

  for (const X of ['A', 'B']) {
    const z = k.zaplaceno[X], vklad = X === 'A' ? v.vA : v.vB;
    $('shVklad' + X).textContent = fmt(vklad);
    $('shSplatky' + X).textContent = fmt(z.splatky);
    $('shUrok' + X).textContent = fmt(z.urok);
    $('shMimo' + X).textContent = fmt(z.mimo);
    $('shPop' + X).textContent = fmt(z.poplatky);
    $('shRadPop' + X).hidden = k.zaplaceno.A.poplatky + k.zaplaceno.B.poplatky < 0.5;
    $('shCelk' + X).textContent = fmt(vklad + z.splatky + z.mimo + z.poplatky);
    $('shEq' + X).textContent = fmt(k['eq' + X]);
    $('shZbyva' + X).textContent = fmt(k['d' + X]);
    $('shTed' + X).textContent = k.hotovo ? '–' : fmt(k['pl' + X]);
  }
  $('shBarA').style.width = k.podilA + '%';
  $('shBarB').style.width = (100 - k.podilA) + '%';
  $('shBarA').textContent = k.podilA >= 14 ? pct(k.podilA) : '';
  $('shBarB').textContent = (100 - k.podilA) >= 14 ? pct(100 - k.podilA) : '';
  $('shBarPopis').textContent = T('podíl podle toho, co má kdo v domě uloženo: {a} / {b} (cílový {c} / {d})',
    { a: pct(k.podilA), b: pct(100 - k.podilA), c: pct(v.cil * 100), d: pct((1 - v.cil) * 100) });
  kresliVyporadani(m);
}

function kresliVyporadani(m) {
  const w = H.vyporadani(stav, R, m, { cena: stav.prodejCena, naklady: stav.prodejNaklady, zpusob: stav.prodejZpusob });
  const A = jm.A, B = jm.B, el = $('vypVysledek');
  $('kartaVyporadani').classList.toggle('jen-obrazovka', !w.platne);      // bez ceny se do tisku nedává
  if (!w.platne) {
    el.innerHTML = '<div class="prazdno" style="margin:0">' + esc(T('Zadejte cenu, za kterou by se nemovitost prodala (nebo na kolik ji odhadujete), a uvidíte, kolik by každý z vás dostal.')) + '</div>';
    return;
  }
  const krokR = (popis, castka) => '<div class="krok"><span>' + esc(popis) + '</span><span>' + esc(castka) + '</span></div>';
  let h = '<div class="vzorec">' + krokR(T('Cena nemovitosti'), fmt(w.cena)) +
    (w.naklady > 0 ? krokR('− ' + T('náklady prodeje'), fmt(w.naklady)) : '') +
    krokR('− ' + T('doplatit bance (zůstatek hypotéky, {k})', { k: m === 0 ? T('začátek') : kdy(m) }), fmt(w.dluh)) + '<hr>' +
    krokR(T('Zbývá k rozdělení'), sZnam(w.kRozdeleni).replace(/^\+/, '')) +
    krokR(T('Zhodnocení proti původní hodnotě {c}', { c: fmt(R.v.C) }), sZnam(w.zhodnoceni)) + '</div>';
  if (w.ztrata) h += '<div class="hlaska chyba" style="margin:12px 0 0">' + esc(T('Cena po odečtení nákladů nepokryje zůstatek hypotéky – chybí {c}. Schodek byste bance museli doplatit ze svého; rozdělení níže ukazuje, kolik by připadlo na každého.',
    { c: fmt(-w.kRozdeleni) })) + '</div>';
  const panel = (X, jmeno, eq, zhod, dostane) => '<div class="panel"><h3><span class="tecka" style="background:var(--os' + X + ')"></span><span data-i18n="ne">' + esc(jmeno) + '</span></h3>' +
    '<div class="big" style="color:var(--os' + X + ')">' + esc(dostane >= 0 ? T('dostane {c}', { c: fmt(dostane) }) : T('doplatí {c}', { c: fmt(-dostane) })) + '</div>' +
    '<div class="row"><span>' + esc(T('Uloženo v domě (vklad + splacená jistina)')) + '</span><b>' + esc(fmt(eq)) + '</b></div>' +
    '<div class="row"><span>' + esc(zhod >= 0 ? T('Díl zhodnocení') : T('Díl ztráty')) + '</span><b>' + esc(sZnam(zhod)) + '</b></div></div>';
  h += '<div class="souhrn" style="margin-top:14px">' + panel('A', A, w.eqA, w.zhodA, w.A) + panel('B', B, w.eqB, w.zhodB, w.B) + '</div>';
  const body = [stav.prodejZpusob === 'kapital'
    ? T('Dělí se v poměru toho, co má kdo v domě dosud uloženo: {a} / {b}.', { a: pct(w.podilA), b: pct(100 - w.podilA) })
    : Math.abs(R.podilA - R.v.cil * 100) < 0.05
      ? T('Každý dostane zpět, co má v domě uloženo, a zhodnocení se dělí podle dohodnutých podílů {a} / {b}.', { a: pct(R.podilA), b: pct(100 - R.podilA) })
      : T('Každý dostane zpět, co má v domě uloženo, a zhodnocení se dělí podle podílů, na které splácení podle zadání vychází: {a} / {b}.', { a: pct(R.podilA), b: pct(100 - R.podilA) })];
  if (!w.ztrata && (w.A < -0.5 || w.B < -0.5))
    body.push(T('{kdo} nese větší díl ztráty, než kolik má v domě uloženo – rozdíl {c} doplatí druhému.', { kdo: w.A < 0 ? A : B, c: fmt(Math.abs(Math.min(w.A, w.B))) }));
  if (!w.ztrata && w.A > 0.5 && w.B > 0.5) {
    // jména jen v 1. pádě – skloňovat je neumíme
    const necha = (kdo, komu, c) => T('Když si nemovitost nechá {kdo}: {komu} dostane vyplaceno {c} a {kdo} převezme zbytek hypotéky {z} (s převzetím úvěru musí souhlasit banka).',
      { kdo, komu, c: fmt(c), z: fmt(w.dluh) });
    body.push(necha(A, B, w.B), necha(B, A, w.A));
    if (w.naklady > 0) body.push(T('Při vyplacení mezi sebou se nic neprodává – náklady prodeje pak nastavte na nulu.'));
  }
  el.innerHTML = h + '<ul class="vyp-seznam">' + body.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
}

/* ---------- plánování: hledání cíle, splátka nebo spoření ---------- */
let PL = null;                    // rozpracované hodnoty záložky Plánování (nejsou součástí zadání)
function plVychozi() {
  const konec = Math.max(1, R.radky.length - 1), d = dnesM();
  const od = Math.min(konec, Math.max(1, d == null ? 13 : d + 1)), x = R.radky[od];
  PL = { druh: 'doba', cil: Math.max(od, konec - 60), cilKc: x ? Math.floor((x.plA + x.plB) * 0.8 / 100) * 100 : 0, od, kdo: 'pomer',
         castka: 300000, mesic: od, urok: 4, dan: true, kdoS: 'pomer', navrhCil: null, navrhSplatka: null };
}
function kdoVolby(sel, val) {
  const klic = jm.A + '\n' + jm.B + '\n' + T('Oba – napůl');
  if (sel.dataset.klic !== klic) {
    sel.innerHTML = [['A', jm.A], ['B', jm.B], ['pomer', T('Oba – v poměru splátek')], ['pul', T('Oba – napůl')]]
      .map(o => '<option value="' + o[0] + '">' + esc(o[1]) + '</option>').join('');
    sel.dataset.klic = klic;
  }
  sel.value = val;
}
function kresliPlanovani() {
  if (!PL) plVychozi();
  const konec = Math.max(1, R.radky.length - 1), doby = PL.druh === 'doba', nepsat = id => document.activeElement === $(id);
  $('plDruh').value = PL.druh;
  $('plPoleCil').hidden = !doby; $('plPoleCilKc').hidden = doby;
  $('plOdPopis').textContent = doby ? T('Platit navíc od měsíce') : T('Mimořádná splátka v měsíci');
  vmDo($('plCil'), 'data-pl="cil"', PL.cil, T('Splaceno nejpozději v měsíci')); vmDo($('plOd'), 'data-pl="od"', PL.od, T('Od kterého měsíce'));
  vmDo($('plsMesic'), 'data-pl="mesic"', PL.mesic, T('V měsíci'));
  // pozdější změna sazby s volbou „nechat splátku“ umí nižší splátku protáhnout tak, že úroky vyjdou vyšší
  const uroky = u => (u >= -0.5 ? T('Na úrocích tím ušetříte {u}.', { u: fmt(u) })
    : T('Na úrocích ale zaplatíte o {u} víc – některá pozdější změna sazby nechává splátku stejnou, a splácení se tím protáhne.', { u: fmt(-u) }));
  if (!nepsat('plCilKc')) $('plCilKc').value = PL.cilKc;
  if (!nepsat('plsCastka')) $('plsCastka').value = PL.castka;
  if (!nepsat('plsUrok')) $('plsUrok').value = PL.urok;
  $('plsDan').checked = PL.dan;
  kdoVolby($('plKdo'), PL.kdo); kdoVolby($('plsKdo'), PL.kdoS);
  PL.navrhCil = PL.navrhSplatka = null;
  const chyba = R.chyba || R.v.H <= 0;
  $('hlaskyPlanovani').innerHTML = chyba ? hlaska(T('Plánovat jde až nad zadáním, které se dá splatit – podívejte se na upozornění v záložce Výsledek.'), 'chyba') : '';
  if (chyba) { $('plVysledek').innerHTML = ''; $('plsVysledek').innerHTML = ''; return; }
  const vysl = (cislo, odstavce, tlacitko) => '<div class="vysl">' + (cislo ? '<div class="cislo">' + esc(cislo) + '</div>' : '') +
    odstavce.map(x => '<p>' + esc(x) + '</p>').join('') + (tlacitko ? '<button data-prikaz="' + tlacitko[0] + '">' + esc(tlacitko[1]) + '</button>' : '') + '</div>';

  // --- hledání cíle
  const c = H.hledejCil(stav, { druh: PL.druh, cil: doby ? PL.cil : PL.cilKc, od: PL.od, kdo: PL.kdo });
  let h;
  if (c.stav === 'pozde') h = vysl('', [T('V tomto měsíci už je hypotéka splacená.')]);
  else if (c.stav === 'splneno') h = vysl('', [doby ? T('Tenhle cíl už plníte – podle zadání je hypotéka doplacená za {d}, poslední splátka je {k}.', { d: doba(c.ted), k: kdy(c.ted) })
    : T('Tenhle cíl už plníte – splátka bance je v tu dobu {s} měsíčně.', { s: fmt(c.ted) })]);
  else if (c.stav === 'nelze') h = vysl('', [doby && PL.cil < PL.od ? T('Cílový měsíc je dřív než měsíc, od kterého chcete platit navíc.')
    : T('Tohoto cíle se zvoleným plátcem dosáhnout nejde – ani kdyby splatil všechno, co mu zbývá. Zkuste jiného plátce nebo mírnější cíl.')]);
  else {
    PL.navrhCil = c.udalost;
    h = doby
      ? vysl(fmtM(c.castka) + ' ' + T('navíc'), [
          T('Abyste měli splaceno do {k}, stačí od {od} platit každý měsíc {c} navíc. Hypotéka skončí o {d} dřív než teď.', { k: kdyG(PL.cil), od: kdyG(PL.od), c: fmt(c.castka), d: doba(c.konecPred - c.konec) }),
          T('Navíc tak zaplatíte celkem {s}.', { s: fmt(c.celkem) }) + ' ' + uroky(c.uspora) +
            (c.konec < PL.cil ? ' ' + T('Protože je částka zaokrouhlená nahoru, vyjde poslední splátka už na {k}.', { k: kdy(c.konec) }) : '')],
          ['plPridatCil', '+ ' + T('Přidat jako událost')])
      : vysl(fmt(c.castka), [
          T('Mimořádná splátka {c} za {od} sníží splátku bance z {a} na {b}.', { c: fmt(c.castka), od: kdy(PL.od), a: fmt(c.ted), b: fmt(c.po) }),
          uroky(c.uspora)],
          ['plPridatCil', '+ ' + T('Přidat jako událost')]);
  }
  $('plVysledek').innerHTML = h;

  // --- splátka, nebo spoření
  const cisty = PL.urok * (PL.dan ? 0.85 : 1);
  const p = H.splatkaNeboSporeni(stav, { castka: PL.castka, mesic: PL.mesic, kdo: PL.kdoS, urok: cisty });
  if (p.stav === 'pozde') { $('plsVysledek').innerHTML = vysl('', [T('V tomto měsíci už je hypotéka splacená.')]); return; }
  if (!(p.castka > 0.5)) { $('plsVysledek').innerHTML = vysl('', [T('Zadejte částku, o které se rozhodujete.')]); return; }
  PL.navrhSplatka = p.udalost;
  const panel = (nadpis, cislo, radky, lepsi) => '<div class="panel"' + (lepsi ? ' style="border-color:var(--accent)"' : '') + '><h3>' + esc(nadpis) + (lepsi ? ' ✓' : '') + '</h3><div class="big">' + esc(cislo) + '</div>' +
    radky.map(r => '<div class="row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>').join('') + '</div>';
  const stejne = Math.abs(p.rozdil) < 1;
  const verdikt = stejne ? T('Vychází to nastejno – úrok spoření po zdanění je stejný jako úrok hypotéky.')
    : p.rozdil > 0 ? T('Víc se vyplatí mimořádná splátka: na konci splácení ({k}) budete mít o {r} víc.', { k: kdy(p.konec), r: fmt(p.rozdil) })
    : T('Víc se vyplatí spoření: na konci splácení ({k}) budete mít o {r} víc.', { k: kdy(p.konec), r: fmt(-p.rozdil) });
  $('plsVysledek').innerHTML = '<div class="souhrn">' +
    panel(T('Dát na hypotéku'), fmt(p.wSplatka), [p.usporaUroku >= -0.5 ? [T('Úspora na úrocích hypotéky'), fmt(p.usporaUroku)] : [T('Úroky hypotéky navíc'), fmt(-p.usporaUroku)], [T('Na splátkách ušetříte celkem'), fmt(p.usetrenoNaSplatkach)]], !stejne && p.rozdil > 0) +
    panel(T('Uložit na spoření'), fmt(p.wSporeni), [[T('Výnos spoření po zdanění'), fmt(p.vynosSporeni)], [T('Úrok spoření po zdanění'), saz(cisty)]], !stejne && p.rozdil < 0) + '</div>' +
    vysl('', [verdikt + ' ' + T('Rozhoduje úrok: hypotéka {h}, spoření po zdanění {s}.', { h: sazbyOd(p.mesic), s: saz(cisty) }) +
      (p.castka < PL.castka - 0.5 ? ' ' + T('Počítá se jen s částkou {c} – víc dluhu plátci nezbývá.', { c: fmt(p.castka) }) : '')],
      ['plPridatSplatku', '+ ' + T('Přidat mimořádnou splátku jako událost')]).replace('class="vysl"', 'class="vysl" style="margin-top:12px"');
}
// sazba hypotéky od daného měsíce do konce – jedna hodnota, nebo rozpětí, když se během splácení mění
function sazbyOd(m) {
  const x = R.radky.slice(Math.max(1, m)).map(r => r.sazba);
  if (!x.length) return saz(stav.sazba);
  const a = Math.min.apply(null, x), b = Math.max.apply(null, x);
  return b - a < 0.0005 ? saz(a) : saz(a).replace(' %', '') + '–' + saz(b);
}
function plPridat(u, pozn) {
  if (!u) return;
  const n = H.normalizujUdalost(Object.assign({}, u, { pozn }));
  stav.udalosti.push(n);
  seradUdalosti(); kresliUdalosti(); prepocti(); krok();
  ukazZalozku('udalosti');
  const karta = document.querySelector('#seznamUdalosti .ud[data-i="' + stav.udalosti.indexOf(n) + '"]');
  if (karta) karta.scrollIntoView({ block: 'center' });
  Dialog.info(T('Událost přidána – vrátí ji tlačítko Zpět.'));
}

/* ---------- výsledek ---------- */
function kresliVysledek() {
  const v = R.v;
  // poměr splátek v čase; když se splátka mění skoro každý měsíc, stačí roční průměry
  const useky = R.useky.filter(u => u.do >= u.od), mnoho = useky.length > 36;
  $('usekyPozn').hidden = !mnoho;
  const radek = (obd, sazba, a, b) => {
    const s = a + b, p = s > 0 ? a / s * 100 : 0;
    return '<tr><td>' + obd + '</td><td>' + esc(sazba) + '</td><td>' + pct(p) + '</td><td>' + esc(fmt(a)) + '</td><td>' + pct(100 - p) +
      '</td><td>' + esc(fmt(b)) + '</td><td>' + esc(fmt(s)) + '</td></tr>';
  };
  $('useky').querySelector('tbody').innerHTML = mnoho
    ? R.roky.map(y => { const n = y.do - y.od + 1;
        return radek(esc(T('{n}. rok (průměr)', { n: y.rok })), saz(y.sazba), y.zA / n, y.zB / n); }).join('')
    : useky.map(u => radek(esc(u.od === u.do ? kdy(u.od) : T('{a}.–{b}. měsíc', { a: u.od, b: u.do })) +
        '<span class="mut"> (' + esc(doba(u.do - u.od + 1)) + ')</span>', saz(u.sazba), u.plA, u.plB)).join('');

  const vz = [];
  if (R.chyba === 'urok') vz.push(hlaska(T('Splátka nepokryje ani úrok – dluh by rostl. Zkuste delší dobu splácení nebo nižší sazbu.'), 'chyba'));
  if (R.chyba === 'strop') vz.push(hlaska(T('Při tomto zadání se hypotéka nesplatí ani za 110 let – zkontrolujte události.'), 'chyba'));
  const prv = R.radky[Math.min(1, R.radky.length - 1)], posl = R.radky[R.radky.length - 1];
  if (R.radky.length > 2 && Math.abs(prv.sA - posl.sA) > 0.0005)
    vz.push(hlaska(T('Poměr splátek se během splácení změnil: {kdo} začíná na {a} a končí na {b}. Kdo dá mimořádnou splátku, doplatí tím kus svého podílu dopředu a od té chvíle platí menší část.',
      { kdo: jm.A, a: pct(prv.sA * 100), b: pct(posl.sA * 100) })));
  const uA = BEZ.st.A.urok - R.st.A.urok, uB = BEZ.st.B.urok - R.st.B.urok;
  if (uA > 1 || uB > 1) {
    const c = [];
    if (uA > 1) c.push(jm.A + ' ' + fmt(uA));
    if (uB > 1) c.push(jm.B + ' ' + fmt(uB));
    vz.push(hlaska(T('Úspora na úrocích díky mimořádným splátkám: {kdo}.', { kdo: c.join(', ') }) +
      (R.mesic !== BEZ.mesic ? ' ' + T('Hypotéka je splacená za {a} místo {b}.', { a: doba(R.mesic), b: doba(BEZ.mesic) }).replace(/\.\.$/, '.') : ''), 'info'));
  }
  const rozdil = R.podilA - v.cil * 100;
  if (Math.abs(rozdil) > 0.05 && !R.varovani.length && !R.chyba) {
    const vic = rozdil > 0 ? jm.A : jm.B, min = rozdil > 0 ? jm.B : jm.A;
    vz.push(hlaska(T('{vic} zaplatil(a) víc, než měl(a) doplatit – vlastní podíl vychází na {p} místo cílových {c}. Buď to tak zapište do katastru, nebo ať {min} rozdíl {r} doplatí hotově.',
      { vic, min, p: pct(rozdil > 0 ? R.podilA : 100 - R.podilA), c: pct(rozdil > 0 ? v.cil * 100 : (1 - v.cil) * 100),
        r: fmt(Math.abs(rozdil) / 100 * (R.eqA + R.eqB)) })));
  }
  const fix = stav.fixace > 0 ? Math.round(stav.fixace * 12) : 0;
  if (fix && fix < R.mesic && !stav.udalosti.some(u => u.typ === 'sazba' && u.zapnuto && u.mesic > fix))
    vz.push(hlaska(T('Fixace končí po {n}. měsíci a novou sazbu zatím neznáte – počítá se dál s {s}. Až ji banka nabídne, přidejte ji jako událost „Změna sazby“; co by udělaly jiné sazby, ukazuje zátěžový test níže.',
      { n: fix, s: saz(sazbaV(fix + 1)) }), 'info'));
  $('hlaskyVys').innerHTML = vz.join('');

  $('vysBarA').style.width = R.podilA + '%';
  $('vysBarB').style.width = (100 - R.podilA) + '%';
  $('vysBarA').textContent = R.podilA >= 14 ? pct(R.podilA) : '';
  $('vysBarB').textContent = (100 - R.podilA) >= 14 ? pct(100 - R.podilA) : '';
  for (const k of ['A', 'B']) {
    const s = R.st[k], vklad = k === 'A' ? v.vA : v.vB;
    $('rVklad' + k).textContent = fmt(vklad);
    $('rJist' + k).textContent = fmt(s.jist);
    $('rMimo' + k).textContent = fmt(s.mimo);
    $('rUrok' + k).textContent = fmt(s.urok);
    $('rPop' + k).textContent = fmt(s.poplatky);
    $('rNavic' + k).textContent = fmt(s.navic);
    $('radPop' + k).hidden = R.poplatky < 0.5;
    $('radNavic' + k).hidden = !(s.navic > 0.5);
    $('rCelk' + k).textContent = fmt(vklad + s.splatky + s.mimo + s.poplatky);
  }
  $('rDoba').textContent = doba(R.mesic) + (H.popisDatum(stav, R.mesic) ? ' (' + T('poslední splátka {d}', { d: H.popisDatum(stav, R.mesic) }) + ')' : '');
  $('rBance').textContent = fmt(R.st.A.splatky + R.st.B.splatky + R.mimo + R.poplatky);
}

function kresliZatez() {
  const fix = stav.fixace > 0 ? Math.round(stav.fixace * 12) : 0;
  const max = Math.max(2, R.mesic);
  const od = Math.min(max, Math.max(2, zatezOd || (fix ? fix + 1 : 13)));
  if (document.activeElement !== $('zatezOd')) $('zatezOd').value = od;
  const tb = $('tabZatez').querySelector('tbody');
  if (R.mesic < 2 || !R.radky[od]) { tb.innerHTML = '<tr><td colspan="7" class="mut">' + esc(T('V tomto měsíci už je hypotéka splacená.')) + '</td></tr>'; return; }
  const pred = R.radky[od - 1], ted = R.radky[od];
  const zakl = od > 1 ? pred.sazba : stav.sazba;
  const sazby = [-2, -1, 0, 1, 2, 3].map(d => Math.round((zakl + d) * 100) / 100).filter(s => s >= 0);
  if (!sazby.some(s => Math.abs(s - ted.sazba) < 0.0005)) sazby.push(ted.sazba);
  sazby.sort((a, b) => a - b);
  const predCelk = pred.plA + pred.plB;
  tb.innerHTML = H.zatez(stav, od, sazby).map(z => {
    const s = z.plA + z.plB, d = s - predCelk;
    return '<tr' + (Math.abs(z.sazba - ted.sazba) < 0.0005 ? ' class="zvyr"' : '') + '><td>' + saz(z.sazba) + '</td><td>' + esc(fmt(z.plA)) + '</td><td>' +
      esc(fmt(z.plB)) + '</td><td>' + esc(fmt(s)) + '</td><td>' + (Math.abs(d) < 0.5 ? '–' : (d > 0 ? '+' : '−') + esc(fmt(Math.abs(d)))) +
      '</td><td>' + esc(fmt(z.urok)) + '</td><td>' + esc(doba(z.mesic)) + '</td></tr>';
  }).join('');
  $('zatezPozn').textContent = T('Co by se splátkou udělala jiná sazba od {k}. Sloupec Rozdíl je proti splátce {s} placené těsně předtím. Zvýrazněný řádek odpovídá tomu, s čím počítá vaše zadání; změny sazby zadané na později se v testu neuvažují.',
    { k: kdy(od), s: fmt(predCelk) });
}

/* ---------- grafy ---------- */
const geom = {};
function platno(id) {
  const cv = $(id), dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return null;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const s = getComputedStyle(document.documentElement);
  const b = n => s.getPropertyValue(n).trim();
  return { c, w, h, A: b('--osA') || '#4caf7d', B: b('--osB') || '#e0a63f', mrizka: b('--border') || '#404040', akcent: b('--accent') || '#5b9bd5',
           popis: b('--text-faint') || '#888', text: b('--text') || '#ddd', font: '11px ' + (b('--font') || 'sans-serif') };
}
function osaX(p, g) {
  const { c } = p;
  c.fillStyle = p.popis; c.textAlign = 'center'; c.textBaseline = 'top';
  const krok = g.maxM > 240 ? 60 : (g.maxM > 120 ? 24 : 12);
  for (let m = 0; m <= g.maxM; m += krok) {
    const d = H.datum(stav, m + 1);
    c.fillText(d ? String(d.rok) : T('{n} r.', { n: Math.round(m / 12) }), g.x(m), g.T + g.gh + 6);
  }
}
function znackyUdalosti(p, g) {
  const { c } = p;
  stav.udalosti.filter(u => u.zapnuto && u.mesic <= g.maxM).forEach(u => {
    c.strokeStyle = u.typ !== 'mimo' ? p.popis : (u.kdo === 'B' ? p.B : u.kdo === 'A' ? p.A : p.popis);
    c.lineWidth = 1; c.setLineDash([2, 3]);
    c.beginPath(); c.moveTo(g.x(u.mesic), g.T); c.lineTo(g.x(u.mesic), g.T + g.gh); c.stroke();
    c.setLineDash([]);
  });
}
function znackaDnes(p, g) {
  const d = dnesM();
  if (d == null || d < 0 || d > g.maxM) return;
  const { c } = p, x = g.x(d), vpravo = x > g.L + g.gw * 0.8;
  c.strokeStyle = p.akcent; c.lineWidth = 2; c.setLineDash([]);
  c.beginPath(); c.moveTo(x, g.T); c.lineTo(x, g.T + g.gh); c.stroke();
  c.fillStyle = p.akcent; c.font = 'bold ' + p.font; c.textBaseline = 'top'; c.textAlign = vpravo ? 'right' : 'left';
  c.fillText(T('dnes'), x + (vpravo ? -5 : 5), g.T + 2);
  c.font = p.font;
}
function kurzor(p, g, m) {
  if (m == null) return;
  const { c } = p;
  c.strokeStyle = p.text; c.lineWidth = 1; c.setLineDash([]);
  c.beginPath(); c.moveTo(g.x(m), g.T); c.lineTo(g.x(m), g.T + g.gh); c.stroke();
}
function kresliGrafPodil(mK) {
  const p = platno('graf'); if (!p) return;
  const { c, w, h } = p, b = R.radky;
  const g = { L: 42, T: 12, gw: Math.max(10, w - 42 - 10), gh: Math.max(10, h - 12 - 22), maxM: Math.max(1, b[b.length - 1].m) };
  g.x = m => g.L + m / g.maxM * g.gw;
  const y = q => g.T + (100 - q) / 100 * g.gh;
  geom.graf = g;
  c.strokeStyle = p.mrizka; c.lineWidth = 1; c.fillStyle = p.popis; c.font = p.font;
  c.textAlign = 'right'; c.textBaseline = 'middle';
  for (let q = 0; q <= 100; q += 25) { c.beginPath(); c.moveTo(g.L, y(q)); c.lineTo(g.L + g.gw, y(q)); c.stroke(); c.fillText(q + ' %', g.L - 6, y(q)); }
  osaX(p, g);
  // podíl na splátce je po měsících schodovitý – kreslí se od druhého bodu, bod 0 je stav před první splátkou
  const cesta = () => { c.beginPath(); b.forEach((r, i) => { const q = r.sA * 100; if (i) { c.lineTo(g.x(r.m - 1), y(q)); c.lineTo(g.x(r.m), y(q)); } else c.moveTo(g.x(0), y(b[Math.min(1, b.length - 1)].sA * 100)); }); };
  cesta(); c.lineTo(g.x(g.maxM), y(0)); c.lineTo(g.x(0), y(0)); c.closePath(); c.fillStyle = p.A + '2e'; c.fill();
  cesta(); c.lineTo(g.x(g.maxM), y(100)); c.lineTo(g.x(0), y(100)); c.closePath(); c.fillStyle = p.B + '2e'; c.fill();
  cesta(); c.strokeStyle = p.A; c.lineWidth = 2.2; c.stroke();
  c.beginPath();
  b.forEach((r, i) => { const q = (r.eqA + r.eqB) > 0 ? r.eqA / (r.eqA + r.eqB) * 100 : 50; i ? c.lineTo(g.x(r.m), y(q)) : c.moveTo(g.x(r.m), y(q)); });
  c.setLineDash([6, 4]); c.strokeStyle = p.A; c.lineWidth = 1.4; c.stroke();
  c.setLineDash([2, 4]); c.strokeStyle = p.popis; c.lineWidth = 1;
  c.beginPath(); c.moveTo(g.L, y(R.v.cil * 100)); c.lineTo(g.L + g.gw, y(R.v.cil * 100)); c.stroke();
  c.setLineDash([]);
  znackyUdalosti(p, g); znackaDnes(p, g); kurzor(p, g, mK);
}
function kresliGrafDluh(mK) {
  const p = platno('grafDluh'); if (!p) return;
  const { c, w, h } = p, b = R.radky, bz = BEZ.radky;
  const jeBez = R.mimo > 0.5;
  $('legBez').hidden = !jeBez;
  const maxM = Math.max(1, b[b.length - 1].m, jeBez ? bz[bz.length - 1].m : 0);
  const maxD = Math.max(1, b[0].dA + b[0].dB);
  const g = { L: 56, T: 12, gw: Math.max(10, w - 56 - 10), gh: Math.max(10, h - 12 - 22), maxM };
  g.x = m => g.L + m / maxM * g.gw;
  const y = d => g.T + (1 - d / maxD) * g.gh;
  geom.grafDluh = g;
  c.strokeStyle = p.mrizka; c.lineWidth = 1; c.fillStyle = p.popis; c.font = p.font;
  c.textAlign = 'right'; c.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const d = maxD * i / 4;
    c.beginPath(); c.moveTo(g.L, y(d)); c.lineTo(g.L + g.gw, y(d)); c.stroke();
    c.fillText(maxD >= 2e6 ? T('{n} mil.', { n: cis(d / 1e6, 1) }) : T('{n} tis.', { n: cis(d / 1e3) }), g.L - 6, y(d));
  }
  osaX(p, g);
  const plocha = (horni, dolni, barva) => {
    c.beginPath();
    b.forEach((r, i) => { i ? c.lineTo(g.x(r.m), y(horni(r))) : c.moveTo(g.x(r.m), y(horni(r))); });
    for (let i = b.length - 1; i >= 0; i--) c.lineTo(g.x(b[i].m), y(dolni(b[i])));
    c.closePath(); c.fillStyle = barva; c.fill();
  };
  plocha(r => r.dA, () => 0, p.A + '99');
  plocha(r => r.dA + r.dB, r => r.dA, p.B + '99');
  c.beginPath(); b.forEach((r, i) => { i ? c.lineTo(g.x(r.m), y(r.dA + r.dB)) : c.moveTo(g.x(r.m), y(r.dA + r.dB)); });
  c.strokeStyle = p.text; c.lineWidth = 1.2; c.stroke();
  if (jeBez) {
    c.beginPath(); bz.forEach((r, i) => { i ? c.lineTo(g.x(r.m), y(r.dA + r.dB)) : c.moveTo(g.x(r.m), y(r.dA + r.dB)); });
    c.setLineDash([6, 4]); c.strokeStyle = p.popis; c.lineWidth = 1.4; c.stroke(); c.setLineDash([]);
  }
  znackyUdalosti(p, g); znackaDnes(p, g); kurzor(p, g, mK);
}
function kresliGrafy() { if (!R) return; kresliGrafPodil(null); kresliGrafDluh(null); }

function najetiGrafu(id, infoId, kresli, popis) {
  const cv = $(id);
  const pohyb = e => {
    const g = geom[id]; if (!g || !R) return;
    const r = cv.getBoundingClientRect();
    const m = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left - g.L) / g.gw)) * g.maxM);
    kresli(m); $(infoId).textContent = popis(m);
  };
  cv.addEventListener('pointermove', pohyb);
  cv.addEventListener('pointerdown', pohyb);
  cv.addEventListener('pointerleave', () => { kresli(null); $(infoId).textContent = ''; });
}
najetiGrafu('graf', 'grafInfo', kresliGrafPodil, m => {
  const r = R.radky[Math.min(m, R.radky.length - 1)];
  if (m > r.m) return T('{k}: splaceno', { k: kdy(m) });
  if (m === 0) return T('Začátek: vlastní vklady {a} + {b}, podíl na nemovitosti {q}',
    { a: fmt(r.eqA), b: fmt(r.eqB), q: pct((r.eqA + r.eqB) > 0 ? r.eqA / (r.eqA + r.eqB) * 100 : 50) });
  return T('{k}: {jmA} platí {a} ({p}), {jmB} {b} · podíl na nemovitosti {q}', { k: kdy(m), jmA: jm.A, jmB: jm.B, a: fmt(r.zA), b: fmt(r.zB),
    p: pct(r.sA * 100), q: pct((r.eqA + r.eqB) > 0 ? r.eqA / (r.eqA + r.eqB) * 100 : 50) });
});
najetiGrafu('grafDluh', 'grafDluhInfo', kresliGrafDluh, m => {
  const r = R.radky[m], z = BEZ.radky[m];
  const bez = R.mimo > 0.5 ? ' · ' + T('bez mimořádných splátek {d}', { d: fmt(z ? z.dA + z.dB : 0) }) : '';
  if (!r) return T('{k}: splaceno', { k: kdy(m) }) + bez;
  return (m === 0 ? T('Začátek') : kdy(m)) + ': ' + T('zbývá {jmA} {a} + {jmB} {b} = {c}', { jmA: jm.A, jmB: jm.B, a: fmt(r.dA), b: fmt(r.dB), c: fmt(r.dA + r.dB) }) + bez;
});

/* ---------- umořovací plán ---------- */
function kresliPlan() {
  const A = esc(jm.A), B = esc(jm.B), th = a => '<tr>' + a.map(x => '<th>' + x + '</th>').join('') + '</tr>';
  const td = a => '<tr>' + a.map(x => '<td>' + x + '</td>').join('') + '</tr>';
  const f = x => esc(fmt(x)), mimo = x => (x > 0.5 ? esc(fmt(x)) : '<span class="mut">–</span>');
  document.querySelectorAll('[data-plan]').forEach(b => b.setAttribute('aria-pressed', b.dataset.plan === planRezim));
  const t = $('plan'), dn = dnesM(), dnesTr = '<span class="odznak ted">' + esc(T('dnes')) + '</span>';
  const radek = (jeDnes, a) => td(a).replace('<tr>', jeDnes ? '<tr class="dnes">' : '<tr>');
  if (planRezim === 'roky') {
    t.querySelector('thead').innerHTML = th([esc(T('Rok')), esc(T('Sazba')), esc(T('Splátky')) + ' ' + A, esc(T('Mimořádně')) + ' ' + A, esc(T('Úroky')) + ' ' + A, esc(T('Zbývá')) + ' ' + A,
      esc(T('Splátky')) + ' ' + B, esc(T('Mimořádně')) + ' ' + B, esc(T('Úroky')) + ' ' + B, esc(T('Zbývá')) + ' ' + B, esc(T('Podíl na nemovitosti')) + ' ' + A]);
    t.querySelector('tbody').innerHTML = R.roky.map(y => {
      const d1 = H.popisDatum(stav, y.od), d2 = H.popisDatum(stav, y.do);
      const je = dn != null && dn >= y.od && dn <= y.do;
      return radek(je, [y.rok + '.' + (d1 ? ' <span class="mut">(' + d1 + '–' + d2 + ')</span>' : '') + (je ? ' ' + dnesTr : ''), saz(y.sazba), f(y.zA), mimo(y.mA), f(y.uA), f(y.dA), f(y.zB), mimo(y.mB), f(y.uB), f(y.dB), pct(y.podil)]);
    }).join('');
  } else {
    t.querySelector('thead').innerHTML = th([esc(T('Měsíc')), esc(T('Sazba')), esc(T('Splátka')) + ' ' + A, esc(T('z toho úrok')), esc(T('Mimořádně')) + ' ' + A, esc(T('Zbývá')) + ' ' + A,
      esc(T('Splátka')) + ' ' + B, esc(T('z toho úrok')), esc(T('Mimořádně')) + ' ' + B, esc(T('Zbývá')) + ' ' + B, esc(T('Podíl na splátce')) + ' ' + A]);
    t.querySelector('tbody').innerHTML = R.radky.slice(1).map(x => {
      const d = H.popisDatum(stav, x.m);
      return radek(x.m === dn, [x.m + '.' + (d ? ' <span class="mut">(' + d + ')</span>' : '') + (x.m === dn ? ' ' + dnesTr : ''), saz(x.sazba), f(x.zA), f(x.uA), mimo(x.mA), f(x.dA), f(x.zB), f(x.uB), mimo(x.mB), f(x.dB), pct(x.sA * 100)]);
    }).join('');
  }
}

// po otevření plánu odroluje tabulku na řádek s dneškem
function planNaDnesek() {
  const r = $('plan').querySelector('tr.dnes'), box = r && r.closest('.scroll');
  if (box) box.scrollTop = Math.max(0, r.offsetTop - 80);
}

/* ---------- varianty ---------- */
function nactiVarianty() {
  try { varianty = (JSON.parse(localStorage.getItem(KLIC_VAR)) || []).map(v => ({ nazev: String(v.nazev), stav: H.normalizuj(v.stav) })); }
  catch (e) { varianty = []; }
}
function ulozVarianty() {
  try { localStorage.setItem(KLIC_VAR, JSON.stringify(varianty)); }
  catch (e) { Dialog.chyba(T('Varianty se nepodařilo uložit do prohlížeče – uložte si je do souboru (Soubor → Uložit zadání).')); }
}
function kresliVarianty() {
  const radek = (nazev, s, akce, zvyr) => {
    const r = H.simuluj(s);
    return '<tr' + (zvyr ? ' class="zvyr"' : '') + '><td data-i18n="ne">' + nazev + '</td><td>' + esc(fmtM(r.spl0A + r.spl0B)) + '</td><td>' + esc(fmt(r.mimo)) +
      '</td><td>' + esc(fmt(r.st.A.urok)) + '</td><td>' + esc(fmt(r.st.B.urok)) + '</td><td>' + esc(fmt(r.urok)) + '</td><td>' + esc(doba(r.mesic)) +
      '</td><td>' + pct(r.podilA) + '</td><td class="akce">' + akce + '</td></tr>';
  };
  const bezUdalosti = Object.assign({}, stav, { udalosti: [] });
  $('tabVarianty').querySelector('tbody').innerHTML =
    radek(esc(T('Aktuální zadání')), stav, '', true) +
    (stav.udalosti.length ? radek(esc(T('Aktuální zadání bez událostí')), bezUdalosti, '', false) : '') +
    varianty.map((v, i) => radek(esc(v.nazev), v.stav,
      '<button data-var="nacti" data-vi="' + i + '">' + esc(T('Načíst')) + '</button><button data-var="prepis" data-vi="' + i + '" title="' + esc(T('Přepsat aktuálním zadáním')) + '">' + esc(T('Přepsat')) +
      '</button><button class="smaz" data-var="smaz" data-vi="' + i + '" title="' + esc(T('Smazat variantu')) + '">✕</button>', false)).join('');
}
function kresliNabidkuVariant() {
  $('nabVariantySeznam').innerHTML = varianty.length
    ? varianty.map((v, i) => '<button class="tl" data-var="nacti" data-vi="' + i + '" data-i18n="ne" style="width:100%">' + esc(v.nazev) + '</button>').join('')
    : '<div class="titulek" style="text-transform:none">' + esc(T('Zatím žádná uložená varianta.')) + '</div>';
}
async function ulozVariantu() {
  const nazev = await Dialog.zeptej(T('Název varianty'), T('Varianta {n}', { n: varianty.length + 1 }));
  if (nazev == null || !nazev.trim()) return;
  const n = nazev.trim().slice(0, 60), i = varianty.findIndex(v => v.nazev === n);
  if (i >= 0) {
    if (!(await Dialog.potvrd(T('Varianta „{n}“ už existuje. Přepsat ji aktuálním zadáním?', { n })))) return;
    varianty[i].stav = H.normalizuj(stav);
  } else {
    if (varianty.length >= 30) { Dialog.chyba(T('Variant může být nejvýš 30 – některou nejdřív smažte.')); return; }
    varianty.push({ nazev: n, stav: H.normalizuj(stav) });
  }
  ulozVarianty(); kresliVarianty(); Dialog.info(T('Varianta „{n}“ uložena.', { n }));
}
async function akceVarianty(co, i) {
  const v = varianty[i]; if (!v) return;
  if (co === 'nacti') { nahrad(v.stav); Dialog.info(T('Načtena varianta „{n}“ – původní zadání vrátí tlačítko Zpět.', { n: v.nazev })); }
  else if (co === 'prepis') {
    if (!(await Dialog.potvrd(T('Přepsat variantu „{n}“ aktuálním zadáním?', { n: v.nazev })))) return;
    v.stav = H.normalizuj(stav); ulozVarianty();
  } else if (co === 'smaz') {
    if (!(await Dialog.potvrd(T('Smazat variantu „{n}“?', { n: v.nazev })))) return;
    varianty.splice(i, 1); ulozVarianty();
  }
  kresliVarianty();
}

/* ---------- soubory ---------- */
const UI = { stazeno: null };
function stahni(nazev, text, mime) {
  UI.stazeno = { nazev, text };
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: mime }));
  a.href = url; a.download = nazev; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
const dnes = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
// český Excel čeká středník a desetinnou čárku, jinde čárku a tečku
const csvVolby = () => (/^(cs|sk)/.test((window.I18N && I18N.locale) || 'cs') ? {} : { sep: ',', carka: false });

const sJmeny = () => Object.assign({}, stav, { jmA: jm.A, jmB: jm.B });      // hlavičky exportu se jmény k zobrazení
function nactiJson(text) {
  let d;
  try { d = H.zeSouboru(JSON.parse(text)); }
  catch (e) { Dialog.chyba(T('Soubor se nepodařilo načíst – není to záloha z této stránky.')); return; }
  nahrad(d.stav);
  let pridano = 0;
  d.varianty.forEach(v => {
    if (varianty.length >= 30) return;
    if (varianty.some(x => x.nazev === v.nazev && JSON.stringify(x.stav) === JSON.stringify(v.stav))) return;
    let n = v.nazev, k = 2;
    while (varianty.some(x => x.nazev === n)) n = v.nazev + ' (' + (k++) + ')';
    varianty.push({ nazev: n, stav: v.stav }); pridano++;
  });
  if (pridano) ulozVarianty();
  Dialog.info(T('Zadání načteno ({u} událostí, {v} nových variant). Původní zadání vrátí tlačítko Zpět.', { u: d.stav.udalosti.length, v: pridano }));
}
async function nactiCsv(text) {
  const d = H.udalostiZCsv(text, stav, T);
  const chyby = d.chyby.length
    ? '<div class="hlaska varovani">' + esc(T('Při importu CSV se nepodařilo přečíst {n} řádků:', { n: d.chyby.length })) + '<ul>' +
      d.chyby.slice(0, 12).map(c => '<li>' + esc((c.radek ? T('řádek {r}', { r: c.radek }) + ': ' : '') + c.text) + '</li>').join('') +
      (d.chyby.length > 12 ? '<li>…</li>' : '') + '</ul></div>' : '';
  if (!d.udalosti.length) { $('importChyby').innerHTML = chyby; ukazZalozku('udalosti'); Dialog.chyba(T('V souboru jsem nenašel žádnou použitelnou událost.')); return; }
  let nahradit = false;
  if (stav.udalosti.length)
    nahradit = await Dialog.potvrd(T('V souboru je {n} událostí. Přidat je ke stávajícím ({s}), nebo jimi stávající nahradit?', { n: d.udalosti.length, s: stav.udalosti.length }),
      { ok: T('Nahradit'), zrus: T('Přidat') });
  krok();
  stav.udalosti = (nahradit ? [] : stav.udalosti).concat(d.udalosti).slice(0, 500);
  seradUdalosti(); kresliUdalosti(); prepocti(); krok();
  $('importChyby').innerHTML = chyby;
  ukazZalozku('udalosti');
  Dialog.info(T('Naimportováno {n} událostí.', { n: d.udalosti.length }));
}
async function nactiSoubor(f) {
  if (!f) return;
  let text;
  try { text = await f.text(); } catch (e) { Dialog.chyba(T('Soubor se nepodařilo přečíst.')); return; }
  if (/\.json$/i.test(f.name) || /^\s*\{/.test(text)) nactiJson(text); else await nactiCsv(text);
}
$('souborJson').addEventListener('change', e => { nactiSoubor(e.target.files[0]); e.target.value = ''; });
$('souborCsv').addEventListener('change', e => { nactiSoubor(e.target.files[0]); e.target.value = ''; });
// soubor jde i přetáhnout do stránky
let pretah = 0;
addEventListener('dragenter', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) { pretah++; document.body.classList.add('pretah'); } });
addEventListener('dragleave', () => { if (--pretah <= 0) { pretah = 0; document.body.classList.remove('pretah'); } });
addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault(); });
addEventListener('drop', e => {
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault(); pretah = 0; document.body.classList.remove('pretah');
  nactiSoubor(e.dataTransfer.files[0]);
});

/* ---------- uložení v prohlížeči a v odkazu ---------- */
function doHashe(o) {
  try { history.replaceState(null, '', location.pathname + location.search + '#d=' + encodeURIComponent(JSON.stringify(o))); return true; }
  catch (e) { return false; }
}
function kratce(text, druh, title) {
  const e = $('stavKratky');
  e.textContent = text; e.className = 'vpravo' + (druh ? ' ' + druh : ''); e.title = title || '';
}
function banner(html, druh) {
  const e = $('stavUlozeni');
  e.hidden = !html; e.innerHTML = html || ''; e.className = 'stav' + (druh ? ' ' + druh : '');
}
let bannerOdkaz = false;
function uloz() {
  const o = stav;
  try {
    localStorage.setItem(KLIC, JSON.stringify(o));
    const c = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    kratce(T('✓ Uloženo {cas}', { cas: c }), 'ok', T('Uloženo v tomto prohlížeči – při dalším otevření se hodnoty načtou zpět.'));
    if (!bannerOdkaz) banner('');
    if (uklizetHash) doHashe(o);
  } catch (e) {
    const plno = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
    if (plno) {
      // Nejdřív zkusit uvolnit vlastní starý záznam – třeba to stačí.
      try { localStorage.removeItem(KLIC); localStorage.setItem(KLIC, JSON.stringify(o)); kratce(T('✓ Uloženo'), 'ok'); return; } catch (e2) {}
    }
    uklizetHash = true;
    const ok = doHashe(o);
    const zaloha = ok ? ' Hodnoty proto průběžně zapisuji do adresy stránky – když si ji uložíte do záložek, zůstanou zachované.'
                      : ' Hodnoty se nepodaří uchovat ani v adrese stránky; uložte si je do souboru (Soubor → Uložit zadání).';
    kratce(T('✗ Neuloženo'), 'zle');
    if (plno) {
      const m = mista();
      banner('<b>✗ Úložiště prohlížeče je plné</b>' + (m ? ' – zabráno ' + kb(m.celkem) + ', z toho nejvíc ' +
        m.polozky.slice(0, 2).map(x => '<b data-i18n="ne">' + esc(x.k) + '</b> (' + kb(x.b) + ')').join(' a ') : '') +
        '. Všechny aplikace tohoto webu sdílejí jedno úložiště, takže jedna zaplněná appka zablokuje ukládání i ostatním. ' +
        'Celý seznam s možností nepotřebné položky smazat najdete v <a href="nastaveni.html" id="odkazNastaveni">⚙️ Nastavení</a> ' +
        '(tlačítko v horní liště webu).' + zaloha, 'zle');
    } else {
      banner('<b>✗ Tento prohlížeč ukládání nedovolil</b> (' + esc(e && e.name ? e.name : 'chyba') + ').' + zaloha, 'zle');
    }
  }
}
// zabrané místo pro hlášku o plném úložišti – kvótu (bývá kolem 5 MB) sdílí celý web
function kb(b) { return b > 1048576 ? (b / 1048576).toLocaleString('cs-CZ', { maximumFractionDigits: 1 }) + ' MB'
                                    : Math.round(b / 1024).toLocaleString('cs-CZ') + ' kB'; }
function mista() {
  try {
    const polozky = []; let celkem = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const b = (k.length + (localStorage.getItem(k) || '').length) * 2;   // UTF-16
      celkem += b; polozky.push({ k, b });
    }
    polozky.sort((a, b) => b.b - a.b);
    return { celkem, polozky };
  } catch (e) { return null; }
}
// v rozcestníku otevřít Nastavení přes hlavní okno (jinak by se načetlo jen do rámu bez menu)
$('stavUlozeni').addEventListener('click', e => {
  if (e.target.id !== 'odkazNastaveni' || window.parent === window) return;
  e.preventDefault();
  window.parent.postMessage({ otevri: 'obsah/nastaveni.html' }, '*');
});
function odkaz() {
  uklizetHash = true;
  if (!doHashe(stav)) { Dialog.chyba(T('Odkaz se nepodařilo vytvořit.')); return; }
  bannerOdkaz = true;
  const zaklad = '<b>🔗 Hodnoty jsou v adrese stránky</b> – uložte si ji do záložek nebo pošlete druhému z vás.';
  // hláška se ukáže hned; kopírování do schránky se v některých prohlížečích
  // ptá na svolení a čekat na ně by vypadalo, že tlačítko nic nedělá
  banner(zaklad + ' Zkopírujte adresu z řádku prohlížeče.', 'ok');
  try {
    navigator.clipboard.writeText(location.href)
      .then(() => banner(zaklad + ' Odkaz je zkopírovaný do schránky.', 'ok'))
      .catch(() => {});
  } catch (e) {}
}

/* ---------- tisk ---------- */
let temaPredTiskem, tiskRezim = null;        // 'vse' | 'shrnuti'; Ctrl+P na záložce Shrnutí tiskne jen shrnutí
addEventListener('beforeprint', () => {
  // rozsah si vyzvedne hned – některé prohlížeče pouštějí tisk až po návratu z window.print()
  const k = document.documentElement, jenShrnuti = tiskRezim ? tiskRezim === 'shrnuti' : zalozka === 'shrnuti';
  tiskRezim = null;
  temaPredTiskem = k.getAttribute('data-theme');
  k.setAttribute('data-theme', 'light');
  document.body.classList.add('tisk');
  document.body.classList.toggle('tisk-shrnuti', jenShrnuti);
  const kdyTisk = new Date().toLocaleDateString('cs-CZ');
  if (jenShrnuti) {
    const m = sledovanyM();
    $('tiskHlavicka').textContent = T('Shrnutí hypotéky – {a} a {b} · stav po splátce za {k} · hypotéka {h} · vytištěno {kdy}',
      { a: jm.A, b: jm.B, k: m === 0 ? T('začátek') : kdy(m), h: fmt(stav.hypo), kdy: kdyTisk });
    return;
  }
  $('tiskHlavicka').textContent = T('Dělení hypotéky – {a} a {b} · hypotéka {h}, sazba {s}, splatnost {d} · vytištěno {kdy}',
    { a: jm.A, b: jm.B, h: fmt(stav.hypo), s: saz(stav.sazba), d: doba(R.v.n), kdy: kdyTisk });
  const rezim = planRezim; planRezim = 'roky'; kresliPlan(); planRezim = rezim;
  kresliZatez(); kresliGrafy();
});
addEventListener('afterprint', () => {
  const k = document.documentElement;
  if (temaPredTiskem) k.setAttribute('data-theme', temaPredTiskem); else k.removeAttribute('data-theme');
  document.body.classList.remove('tisk', 'tisk-shrnuti');
  tiskRezim = null;
  ukazZalozku(zalozka, true);
});

/* ---------- záložky, nabídky, příkazy ---------- */
function ukazZalozku(id, bezPosunu) {
  zalozka = id;
  document.querySelectorAll('.zal').forEach(s => { s.hidden = s.id !== 'zal-' + id; });
  document.querySelectorAll('#zalozky [data-zal]').forEach(b => b.setAttribute('aria-selected', b.dataset.zal === id));
  if (id === 'vysledek') { kresliGrafy(); kresliZatez(); }
  if (id === 'plan') { kresliPlan(); if (!bezPosunu) planNaDnesek(); }
  if (id === 'planovani') kresliPlanovani();
  if (id === 'porovnani') kresliVarianty();
  if (!bezPosunu) scrollTo(0, 0);
}
$('zalozky').addEventListener('click', e => { const b = e.target.closest('[data-zal]'); if (b) ukazZalozku(b.dataset.zal); });

function zavriNabidky() {
  document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
  document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
  e.stopPropagation();
  const n = $(b.dataset.nabidka), bylo = !n.hidden;
  zavriNabidky();
  if (bylo) return;
  if (n.id === 'nabVarianty') kresliNabidkuVariant();
  n.hidden = false; b.setAttribute('aria-expanded', 'true');
  const r = b.getBoundingClientRect();
  n.style.top = (r.bottom + 4) + 'px';
  n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
}));

const PRIKAZY = {
  zpet() { krok(); if (!zpet.length) return; znovu.push(zaklad); obnov(zpet.pop()); },
  znovu() { if (!znovu.length) return; zpet.push(zaklad); obnov(znovu.pop()); },
  otevritJson() { $('souborJson').click(); },
  ulozitJson() { stahni('hypoteka_podil_' + dnes() + '.json', JSON.stringify(H.doSouboru(stav, varianty), null, 2), 'application/json'); },
  importCsv() { $('souborCsv').click(); },
  exportCsv() {
    if (!stav.udalosti.length) { Dialog.info(T('Zatím není co exportovat – seznam událostí je prázdný. Zkuste vzorové CSV.')); return; }
    stahni('hypoteka_udalosti_' + dnes() + '.csv', H.udalostiDoCsv(stav, csvVolby()), 'text/csv;charset=utf-8');
  },
  vzorCsv() { stahni('hypoteka_udalosti_vzor.csv', H.csvPis(H.VZOR_CSV, csvVolby()), 'text/csv;charset=utf-8'); },
  planMesiceCsv() { stahni('hypoteka_plan_mesice_' + dnes() + '.csv', H.csvPis(H.planMesice(R, sJmeny(), T), csvVolby()), 'text/csv;charset=utf-8'); },
  planRokyCsv() { stahni('hypoteka_plan_roky_' + dnes() + '.csv', H.csvPis(H.planRoky(R, sJmeny(), T), csvVolby()), 'text/csv;charset=utf-8'); },
  planCsv() { PRIKAZY[planRezim === 'roky' ? 'planRokyCsv' : 'planMesiceCsv'](); },
  tisk() { tiskRezim = 'vse'; window.print(); },
  tiskShrnuti() { tiskRezim = 'shrnuti'; window.print(); },
  plPridatCil() { if (PL) plPridat(PL.navrhCil, PL.druh === 'doba' ? T('cíl: splaceno do {k}', { k: kdyG(PL.cil) }) : T('cíl: splátka nejvýš {s}', { s: fmt(PL.cilKc) })); },
  plPridatSplatku() { if (PL) plPridat(PL.navrhSplatka, ''); },
  odkaz,
  vychozi() {
    nahrad(H.vychozi());
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    uklizetHash = false; bannerOdkaz = false; banner('');
    Dialog.info(T('Vráceny výchozí hodnoty – původní zadání vrátí tlačítko Zpět.'));
  },
  ulozVariantu,
  porovnat() { ukazZalozku('porovnani'); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-prikaz]');
  if (b && !b.disabled) { zavriNabidky(); PRIKAZY[b.dataset.prikaz](); return; }
  const v = e.target.closest('[data-var]');
  if (v) { zavriNabidky(); akceVarianty(v.dataset.var, +v.dataset.vi); return; }
  const p = e.target.closest('[data-pridej]');
  if (p) { pridejUdalost(p.dataset.pridej); return; }
  const pl = e.target.closest('[data-plan]');
  if (pl) { planRezim = pl.dataset.plan; kresliPlan(); planNaDnesek(); return; }
  if (e.target.closest('[data-kalendar]')) {
    ukazZalozku('zadani'); $('startMesic').focus();
    Dialog.info(T('Vyplňte měsíc a rok první splátky – potom půjde vybírat kalendářní měsíc a rok.')); return;
  }
  if (!e.target.closest('.nabidka')) zavriNabidky();
});
addEventListener('resize', () => { zavriNabidky(); if (zalozka === 'vysledek') kresliGrafy(); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { zavriNabidky(); return; }
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase(), vPoli = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'checkbox';
  if (k === 's') { e.preventDefault(); PRIKAZY.ulozitJson(); }
  else if (k === 'o') { e.preventDefault(); PRIKAZY.otevritJson(); }
  else if (vPoli) return;                              // v poli nechat vlastní zpět prohlížeče
  else if (k === 'z' && !e.shiftKey) { e.preventDefault(); PRIKAZY.zpet(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); PRIKAZY.znovu(); }
});

/* ---------- vstupy ---------- */
['jmA', 'jmB', 'vkladA', 'vkladB', 'hypo', 'sazba', 'roky', 'fixace', 'startMesic', 'startRok', 'cilA', 'cilTyp', 'prodejCena', 'prodejNaklady', 'prodejZpusob'].forEach(id => {
  $(id).addEventListener('input', () => {
    // měsíc bez roku by se neuložil – doplní se letošní rok
    if (id === 'startMesic' && +$('startMesic').value && !$('startRok').value) $('startRok').value = new Date().getFullYear();
    zFormulare();
    if (id === 'jmA' || id === 'jmB' || id === 'startMesic' || id === 'startRok') kresliUdalosti();
    prepocti();
  });
});
$('zatezOd').addEventListener('input', () => { zatezOd = Math.round(+$('zatezOd').value) || null; kresliZatez(); });

// Shrnutí: listování po měsících, návrat na dnešek, měsíc napsaný do pole
$('zal-shrnuti').addEventListener('click', e => {
  const b = e.target.closest('[data-shr]'); if (!b) return;
  stav.sledovany = b.dataset.shr === 'dnes' ? 0 : Math.min(R.radky.length - 1, Math.max(1, sledovanyM() + (+b.dataset.shr)));
  kresliShrnuti(); uloz();
});
$('shrVyber').addEventListener('change', e => {
  if (e.target.dataset.cast !== 'cislo') return;
  const m = ctiMesic(e.target, sledovanyM()); if (isNaN(m)) return;
  stav.sledovany = Math.min(m, Math.max(1, R.radky.length - 1));
  kresliShrnuti(); uloz();
});
// Plánování
$('zal-planovani').addEventListener('input', e => {
  const t = e.target, pole = { plDruh: 'druh', plKdo: 'kdo', plsKdo: 'kdoS' }[t.id], cisla = { plCilKc: 'cilKc', plsCastka: 'castka', plsUrok: 'urok' }[t.id];
  if (!PL) return;
  if (pole) PL[pole] = t.value; else if (cisla) PL[cisla] = Math.max(0, +t.value || 0); else if (t.id === 'plsDan') PL.dan = t.checked; else return;
  kresliPlanovani();
});
$('zal-planovani').addEventListener('change', e => {
  const k = e.target.dataset.pl; if (!k || !PL) return;
  const m = ctiMesic(e.target, PL[k]); if (isNaN(m)) return;
  PL[k] = m; kresliPlanovani();
});

const sez = $('seznamUdalosti');
sez.addEventListener('input', e => {
  const t = e.target, k = t.dataset.k, karta = t.closest('.ud');
  if (!k || !karta || k === 'mesic' || k === 'do') return;       // měsíc až po dopsání (change)
  const i = +karta.dataset.i;
  let u = stav.udalosti[i];
  if (k === 'zapnuto') u.zapnuto = t.checked;
  else if (k === 'pozn') u.pozn = t.value;
  else if (k === 'typ') u = zmenTyp(u, t.value);
  else if (k === 'kdo' || k === 'nasledek') u[k] = t.value;
  else u[k] = +t.value || 0;
  stav.udalosti[i] = H.normalizujUdalost(u);
  const prekreslit = ['typ', 'kdo', 'opak', 'zapnuto'].includes(k);
  if (prekreslit) kresliUdalosti();
  prepocti();
  if (prekreslit) {       // pole se vyměnila – vrátit do nich kurzor a krok potvrdit hned (change už nedorazí)
    krok();
    const p = sez.querySelector('.ud[data-i="' + i + '"] [data-k="' + k + '"]');
    if (p) p.focus({ preventScroll: true });
  }
});
sez.addEventListener('change', e => {
  const t = e.target, k = t.dataset.k, karta = t.closest('.ud');
  if (!karta || (k !== 'mesic' && k !== 'do')) return;
  const u = stav.udalosti[+karta.dataset.i];
  const m = ctiMesic(t, u[k]);
  if (isNaN(m)) return;
  if (k === 'mesic' && u.typ === 'rozdeleni') u.do = m + Math.max(0, u.do - u.mesic);
  u[k] = m;
  stav.udalosti[+karta.dataset.i] = H.normalizujUdalost(u);
  const novy = stav.udalosti[+karta.dataset.i];
  seradUdalosti(); kresliUdalosti(); prepocti();
  const p = sez.querySelector('.ud[data-i="' + stav.udalosti.indexOf(novy) + '"] [data-k="' + k + '"]');
  if (p && document.activeElement === document.body) p.focus({ preventScroll: true });
});
sez.addEventListener('click', e => {
  const b = e.target.closest('[data-akce]'); if (!b) return;
  const i = +b.closest('.ud').dataset.i;
  if (b.dataset.akce === 'smaz') stav.udalosti.splice(i, 1);
  else stav.udalosti.splice(i + 1, 0, H.normalizujUdalost(Object.assign({}, stav.udalosti[i])));
  kresliUdalosti(); prepocti(); krok();
});
// každá dokončená úprava pole = jeden krok zpět
document.addEventListener('change', krok);

new MutationObserver(() => { if (zalozka === 'vysledek' || document.body.classList.contains('tisk')) kresliGrafy(); })
  .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
if (window.self === window.top) document.body.classList.add('samostatne');

/* ---------- start: hodnoty z odkazu mají přednost před uloženými v prohlížeči ---------- */
let zHashe = false;
try {
  const m = location.hash.match(/^#d=(.*)$/);
  if (m) { stav = H.normalizuj(JSON.parse(decodeURIComponent(m[1]))); zHashe = true; uklizetHash = true; }
} catch (e) {}
if (!zHashe) {
  try { const u = JSON.parse(localStorage.getItem(KLIC)); if (u) stav = H.normalizuj(u); } catch (e) {}
}
nactiVarianty();
seradUdalosti();
zaklad = snimek();
doFormulare(); kresliUdalosti(); prepocti(); tlacitkaKroku();

// pro testy (_test/hypo_podil_ui.py)
UI.stav = () => stav; UI.vysledek = () => R; UI.varianty = () => varianty;
UI.nahrad = nahrad; UI.nactiJson = nactiJson; UI.nactiCsv = nactiCsv; UI.zalozka = ukazZalozku; UI.prikaz = n => PRIKAZY[n]();
UI.nastavDnes = d => { dnesFn = d ? () => new Date(d) : () => new Date(); kresliUdalosti(); prepocti(); if (zalozka === 'plan') kresliPlan(); };
UI.dnesMesic = dnesM; UI.sledovany = () => sledovanyM(); UI.planovani = () => PL;
window.HYPO_UI = UI;
})();
