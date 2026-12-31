/* Malovaný les – ovládání stránky. Maluje worker (worker.js); bez OffscreenCanvas se maluje tady po dávkách. */
(function () {
'use strict';
const L = window.LES, $ = id => document.getElementById(id), KLIC = 'webapp_malovany_les', KLIC_OBL = 'webapp_malovany_les_oblibene';
const T = t => (window.I18N && I18N.t ? I18N.t(t) : t);
const NAHLED = 1500, OSTRY = 3000, RYCHLY = 560;
let s, posledni, historie = [], budoucnost = [], vyber = null, rozmistuji = false;
let veci = [], vybVec = null, ktere = 'vse';      // kde stojí věci v naposledy namalovaném obraze, vybraná věc a které úchyty jsou vidět

// ── maliř: jeden worker na hlavní obraz, druhý na variace ──
const umiWorker = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && !!(() => { try { return new OffscreenCanvas(1, 1).getContext('2d'); } catch (e) { return null; } })();
function Malir() {
  let w = null, id = 0, cek = null;
  const nacti = src => new Promise((r, x) => { const e = document.createElement('script'); e.src = src; e.onload = r; e.onerror = x; document.head.appendChild(e); });
  this.zrus = () => { id++; if (w) w.postMessage({ typ: 'zrus', id }); const c = cek; cek = null; if (c) c.hotovo(null); };
  /* Vrací { bitmapa | blob | bloby, w, h }, nebo null, když práci vystřídala novější. */
  this.maluj = (stav, o) => new Promise((hotovo, chyba) => {
    if (cek) cek.hotovo(null);
    const moje = ++id; cek = { hotovo, chyba, o };
    const zprava = { typ: 'maluj', id: moje, stav, delsi: o.delsi, detail: o.detail, prubeh: !!o.prubeh, snimky: o.snimky, blob: o.blob, kvalita: o.kvalita, tisk: o.tisk };
    if (umiWorker) {
      if (!w) {
        w = new Worker('malovany_les/worker.js');
        w.onmessage = e => {
          const m = e.data;
          if (m.id !== id || !cek) { if (m.bitmapa) m.bitmapa.close(); return; }
          if (m.typ === 'hotovo') { const c = cek; cek = null; c.hotovo(m); } else if (m.typ === 'chyba') { const c = cek; cek = null; c.chyba(new Error(m.zprava)); } else if (cek.o.prubeh) cek.o.prubeh(m);
        };
        w.onerror = e => { const c = cek; cek = null; w.terminate(); w = null; if (c) c.chyba(new Error(e.message || 'worker')); };
      }
      return w.postMessage(zprava);
    }
    (async () => {
      for (const [je, f] of [['maluj', 'malba'], ['zivot', 'zivot'], ['travnik', 'trava'], ['prvky', 'prvky'], ['premaluj', 'technika'], ['DILA', 'dilo'], ['dalsi', 'dalsi'], ['tiskPlan', 'tisk']]) if (!L[je]) await nacti(`malovany_les/${f}.js`);
      if (stav.malba.podpis) await L.pismoPodpisu('fonty/MarckScript-Regular.ttf'); if (moje !== id) return;
      const [W, H] = o.tisk ? [o.tisk.w, o.tisk.h] : L.pixely(stav, o.delsi), c = document.createElement('canvas'); c.width = W; c.height = H; let t = performance.now(); const kde = [];
      for (const u of L.maluj(c, stav, { detail: o.detail, veci: kde })) if (performance.now() - t > 40) { if (o.prubeh) o.prubeh({ typ: 'prubeh', podil: u.podil || 0 }); await new Promise(r => setTimeout(r)); if (moje !== id) return; t = performance.now(); }
      if (moje !== id) return; cek = null; const soubor = q => new Promise(r => q.toBlob(r, o.blob, o.kvalita));
      if (o.tisk) { const bloby = []; for (const k of o.tisk.kusy) { const b = await soubor(L.vyrizni(c, k, H, o.tisk.b)); bloby.push(new Blob([L.sDpi(new Uint8Array(await b.arrayBuffer()), o.tisk.dpi)], { type: b.type })); } hotovo({ bloby, w: W, h: H }); }
      else if (o.blob) c.toBlob(b => hotovo({ blob: b, w: W, h: H }), o.blob, o.kvalita); else hotovo({ bitmapa: c, w: W, h: H, veci: kde });
    })().catch(chyba);
  });
}
const hlavni = new Malir(), vedlejsi = new Malir(), ukladac = new Malir();

// ── hlavní obraz ──
const platno = $('platno'), ctx = platno.getContext('2d');
let rychleBezi = false, rychleCeka = false, hotovyKlic = '';
function vykresli(m) { if (platno.width !== m.bitmapa.width || platno.height !== m.bitmapa.height) { platno.width = m.bitmapa.width; platno.height = m.bitmapa.height; } ctx.drawImage(m.bitmapa, 0, 0); if (m.bitmapa.close) m.bitmapa.close(); }
function velikostSceny() {
  const p = $('plocha'), { W, H } = L.rozmery(s), sc = $('scena'), cs = getComputedStyle(p), pw = p.clientWidth - parseFloat(cs.paddingLeft) * 2, ph = p.clientHeight - parseFloat(cs.paddingTop) * 2, k = Math.min(pw / W, ph / H) * zoom.z;
  const w = Math.round(W * k), h = Math.round(H * k), mx = Math.max(0, (w - pw) / 2), my = Math.max(0, (h - ph) / 2); zoom.x = L.mez(zoom.x, -mx, mx); zoom.y = L.mez(zoom.y, -my, my);
  sc.style.width = w + 'px'; sc.style.height = h + 'px'; sc.style.transform = zoom.z > 1 ? `translate(${zoom.x}px,${zoom.y}px)` : ''; p.classList.toggle('zvetseno', zoom.z > 1);
  $('mira').textContent = Math.round(w / NAHLED * Math.max(W, H) / W * 100) + ' %'; $('lupy').classList.toggle('jen', zoom.z === 1);
  $('uchyty').setAttribute('viewBox', `0 0 ${W} ${H}`);
}
/* přiblížení: z = kolikrát proti „celý obraz“, x a y = posun středu v px; bod [bx, by] na obrazovce zůstane na místě */
const zoom = { z: 1, x: 0, y: 0 }; let ostreCas = 0;
function priblizeni(z, bx, by) {
  z = L.mez(z, 1, 12); if (z < 1.02) z = 1; const r = $('plocha').getBoundingClientRect(), dx = (bx ?? r.x + r.width / 2) - (r.x + r.width / 2), dy = (by ?? r.y + r.height / 2) - (r.y + r.height / 2), p = z / zoom.z;
  zoom.x = dx - (dx - zoom.x) * p; zoom.y = dy - (dy - zoom.y) * p; zoom.z = z; velikostSceny(); kresliUchyty(); clearTimeout(ostreCas); ostreCas = setTimeout(() => plne(false), 700);
}
/* když by se při přiblížení náhled rozmazal, domaluje se ve dvojnásobku */
const chciPx = () => { const { W, H } = L.rozmery(s), px = $('scena').clientWidth / W * Math.max(W, H) * (devicePixelRatio || 1); return zoom.z > 1 && px > NAHLED * 1.25 ? OSTRY : NAHLED; };
/* rychlý náhled během tažení: běží nejvýš jeden, mezistavy se přeskočí */
async function rychle() {
  if (rychleBezi) { rychleCeka = true; return; }
  rychleBezi = true; hotovyKlic = '';
  try { const m = await hlavni.maluj(L.klon(s), { delsi: RYCHLY, detail: .35 }); if (m) { vykresli(m); prevezmi(m); } } catch (e) { /* ohlásí plný náhled */ }
  rychleBezi = false;
  if (rychleCeka) { rychleCeka = false; rychle(); }
}
async function plne(ukazovat) {
  rychleCeka = false; velikostSceny();
  const klic = JSON.stringify(s), px = chciPx(); if (klic + px === hotovyKlic || (klic + OSTRY === hotovyKlic && platno.dataset.hotovo === klic)) return;
  hotovyKlic = klic + px;
  const zpozdeni = setTimeout(() => { $('prace').hidden = false; }, 350); $('praceCara').style.width = '0';
  $('praceText').textContent = T(px === OSTRY ? 'Dokresluji detaily…' : 'Maluji…');
  try {
    const m = await hlavni.maluj(L.klon(s), { delsi: px, detail: 1, prubeh: u => { if (u.typ === 'prubeh') $('praceCara').style.width = Math.round(u.podil * 100) + '%'; else if (ukazovat && $('malovani').checked) vykresli(u); else u.bitmapa.close(); } });
    clearTimeout(zpozdeni);
    if (!m) return;                                    // vystřídalo ho novější malování
    vykresli(m); prevezmi(m, true); $('prace').hidden = true; platno.dataset.hotovo = klic; naplanujVariace(); document.dispatchEvent(new Event('les:hotovo'));
  } catch (e) { clearTimeout(zpozdeni); hotovyKlic = ''; $('prace').hidden = true; Dialog.chyba(T('Malování selhalo:') + ' ' + e.message); }
}

// ── stav, historie, uložení ──
function uloz() { try { localStorage.setItem(KLIC, JSON.stringify({ s, variace: !$('variace').hidden, malovani: $('malovani').checked, velikost: $('velikost').value, typ: $('typ').value, otevrene: [...document.querySelectorAll('details.blok[open]')].map(d => d.dataset.id) })); } catch (e) { /* plné úložiště nevadí */ } }
function zapis(ukazovat) {
  const t = JSON.stringify(s);
  if (t !== posledni) { historie.push(posledni); if (historie.length > 200) historie.shift(); budoucnost = []; posledni = t; }
  tlacitka(); uloz(); kresliUchyty(); stitek(); document.dispatchEvent(new Event('les:zmena')); plne(ukazovat);
}
const jazyk = () => document.documentElement.lang === 'en' ? 'en' : 'cs';
function stitek() { $('stitekNazev').textContent = L.nazev(s, jazyk()); const t = L.TECHNIKY.find(q => q[0] === s.malba.technika)[1]; $('stitekPopis').textContent = `${s.seed} · ${T(t).replace(/^\S+\s/, '').toLowerCase()}`; }
function nastav(n, ukazovat) { s = L.normalizuj(n); vyber = vybVec = null; panel(); zapis(ukazovat); }
function tlacitka() {
  document.querySelector('[data-prikaz="zpet"]').disabled = !historie.length; document.querySelector('[data-prikaz="znovu"]').disabled = !budoucnost.length;
  if (document.activeElement !== $('seed') || $('seed').value.trim() === '') $('seed').value = s.seed;
}
function vratStav(t) { posledni = t; s = JSON.parse(t); vyber = vybVec = null; $('seed').blur(); panel(); tlacitka(); uloz(); kresliUchyty(); stitek(); document.dispatchEvent(new Event('les:zmena')); plne(false); }

const SLOVA = 'soumrak,mlha,listí,potok,sova,jelen,kapradí,rosa,javor,liška,bažina,ozvěna,listopad,luna,mech,šepot,jantar,tůň,vánek,havran,kořen,šero,jasan,poutník,světluška,březen,ticho,úvoz,studánka,borůvka'.split(',');
const novySeed = () => SLOVA[Math.floor(Math.random() * SLOVA.length)] + '-' + Math.floor(Math.random() * 10000);

// ── panel ──
function el(tag, o, ...deti) { const e = document.createElement(tag); for (const k in o || {}) { if (k === 'text') e.textContent = o[k]; else if (k.startsWith('on')) e[k] = o[k]; else if (k in e && k !== 'list' && typeof o[k] !== 'object') e[k] = o[k]; else e.setAttribute(k, o[k]); } e.append(...deti.filter(x => x !== null && x !== undefined)); return e; }
const nad = t => el('h4', { text: t });
function posuv(sk, k, nazev, jednotka) {
  const [min, max] = L.MEZE[sk][k];
  return posuvnik(nazev, min, max, 1, () => s[sk][k], v => { s[sk][k] = v; }, L.VYCHOZI[sk][k], jednotka ?? (min === 0 || k === 'obzor' ? ' %' : ''));
}
function posuvnik(nazev, min, max, krok, cti, dej, vych, jedn) {
  const ukaz = v => String(Math.round(v * 100) / 100).replace('-', '−') + (jedn || ''), h = el('output', { text: ukaz(cti()) });
  const i = el('input', { type: 'range', min, max, step: krok, 'aria-label': nazev, title: 'Dvojklik = výchozí hodnota' }); i.value = cti();
  i.oninput = () => { dej(+i.value); h.textContent = ukaz(+i.value); kresliUchyty(); clearTimeout(ostreCas); document.dispatchEvent(new Event('les:zmena')); rychle(); };
  i.onchange = () => { dej(+i.value); h.textContent = ukaz(+i.value); zapis(); };
  i.ondblclick = () => { if (vych === undefined) return; i.value = vych; i.onchange(); };
  return el('div', { className: 'par' }, el('div', { className: 'hl' }, el('span', { text: nazev }), h), i);
}
function cipy(sez, cti, dej, vic) {
  const d = el('div', { className: 'cipy' });
  for (const [id, nazev] of sez) { const b = el('button', { className: 'cip', text: nazev, onclick: () => { dej(id); for (const x of d.children) x.setAttribute('aria-pressed', String(vic ? cti().includes(x.dataset.id) : cti() === x.dataset.id)); zapis(); } }); b.dataset.id = id; b.setAttribute('aria-pressed', String(vic ? cti().includes(id) : cti() === id)); d.append(b); }
  return d;
}
const prepinace = (sez, pole) => cipy(sez, pole, id => { const p = pole(), i = p.indexOf(id); i < 0 ? p.push(id) : p.splice(i, 1); }, true);
/* čipy s věcmi, které se dají rozmístit: vypnutím druhu se zapomene i jeho ruční místo */
const druhy = (sez, pole) => cipy(sez, pole, id => { const p = pole(), i = p.indexOf(id); if (i < 0) p.push(id); else { p.splice(i, 1); zapomen(id); } }, true);
function zapomen(druh) { for (const kl in s.umisteni || {}) if (kl.split('.')[0] === druh) delete s.umisteni[kl]; if (s.umisteni && !Object.keys(s.umisteni).length) s.umisteni = null; if (vybVec && vybVec.split('.')[0] === druh) { vybVec = null; panelRozmisteni(); } }
const vseSeedem = () => el('button', { className: 'tl', text: '⟲ Všechny věci podle seedu', onclick: () => { s.umisteni = null; vybVec = null; panel(); zapis(); } });
function volba(nazev, sez, cti, dej) {
  const e = el('select', { className: 'vstup', 'aria-label': nazev }); for (const [id, n] of sez) e.append(el('option', { value: id, text: n })); e.value = cti(); e.onchange = () => { dej(e.value); zapis(); };
  return el('div', { className: 'par' }, el('div', { className: 'hl' }, el('span', { text: nazev })), e);
}
let otevrene = new Set(['namet', 'technika', 'cesta', 'stromy', 'zivot']);
function blok(id, nazev, zamek, ...obsah) {
  const d = el('details', { className: 'blok' }); d.dataset.id = id; d.open = otevrene.has(id); d.ontoggle = () => { d.open ? otevrene.add(id) : otevrene.delete(id); uloz(); };
  const sum = el('summary', {}, el('span', { text: nazev }));
  if (zamek) {
    const zam = !!s.zamky[zamek], z = el('button', { className: 'tl zamek', text: zam ? '🔒' : '🔓', title: zam ? 'Zamčeno: nový seed tuhle část nezmění. Klikni pro odemčení.' : 'Zamknout: nový seed tuhle část nezmění', 'aria-label': 'Zámek seedu', 'aria-pressed': String(zam), onclick: e => { e.preventDefault(); e.stopPropagation(); s.zamky[zamek] = zam ? '' : s.seed; panel(); zapis(); } });
    sum.append(z);
  }
  d.append(sum, ...obsah.filter(Boolean)); return d;
}
function panel() {
  const p = $('panel'), sc = p.parentElement.scrollTop, c = s.cesta, t = s.stromy, dilo = { vitraz: 1, mozaika: 2, linoryt: 3 }[s.malba.technika] || 0, vodni = L.VODNI.includes(c.tvar), ma = c.tvar !== 'nic', kr = s.malba.technika === 'kresba', cm = L.pomerCm(s.format);
  const zacatek = (typ, fn) => v => { fn(v); panel(); };
  const namety = el('div', { className: 'namety' }, ...L.NAMETY.map(n => el('button', { className: 'namet', onclick: () => nastav(L.pouzijNamet(s, n.id), true) }, el('img', { src: `malovany_les/namety/${n.id}.webp`, alt: '', loading: 'lazy' }), el('span', { text: n.nazev }))));
  const palety = el('div', { className: 'palety' }, ...L.PALETY.map(q => { const v = [...q.nebe.slice(0, 5), q.zaves[0], q.stuhy[0], q.zeme[1], q.kura[2]], b = el('button', { className: 'pal', onclick: () => { s.barvy.paleta = q.id; s.barvy.vlastni = null; s.krajina.obdobi = ''; panel(); zapis(); } }, el('i', { style: `background:linear-gradient(90deg,${v.map((h, i) => `${h} ${i / v.length * 100}% ${(i + 1) / v.length * 100}%`).join(',')})` }), el('span', { text: q.nazev })); b.setAttribute('aria-pressed', String(s.barvy.paleta === q.id)); return b; }));
  const B = L.barvyPalety(s);
  const role = L.ROLE.map(([r, n]) => el('div', { className: 'role' }, el('span', { text: n }), ...B[r].slice(0, 8).map((h, i) => el('input', { type: 'color', value: h, 'aria-label': `${T(n)} ${i + 1}`, oninput: e => { barva(r, i, e.target.value); rychle(); }, onchange: e => { barva(r, i, e.target.value); zapis(); } }))));
  function barva(r, i, h) { const v = s.barvy.vlastni = s.barvy.vlastni || {}; v[r] = [...(v[r] || B[r])]; v[r][i] = h; }
  const rol = el('details', {}, el('summary', { text: 'Přebarvit ručně', className: 'pozn' }), ...role, s.barvy.vlastni ? el('button', { className: 'tl', text: '⟲ Barvy podle palety', onclick: () => { s.barvy.vlastni = null; panel(); zapis(); } }) : null);
  rol.open = !!s.barvy.vlastni;
  p.replaceChildren(
    blok('namet', '🖼️ Náměty', '', namety),
    blok('technika', '🖌️ Technika malby', '', cipy(L.TECHNIKY, () => s.malba.technika, zacatek('t', v => { s.malba.technika = v; })), kr ? null : posuv('malba', 'sila', ['Výraznost techniky', 'Sytost skel', 'Pestrost kamínků', 'Podíl černé'][dilo]), posuv('malba', 'stetec', ['Hrubost štětce', 'Velikost skel', 'Velikost kamínků', 'Hrubost rydla'][dilo], ' %'), dilo === 1 ? null : posuv('malba', 'vlneni', ['Vlnění tahů', '', 'Vlnění řad', 'Vlnění rytí'][dilo]), dilo === 3 ? null : posuv('malba', 'plasticita', ['Plastičnost barvy', 'Lesk skla', 'Plastičnost kamínků'][dilo]), posuv('malba', 'platno', ['Struktura plátna', 'Bublinky a šlíry', 'Zrnitost', 'Zrno papíru'][dilo])),
    blok('cesta', '🛤️ Cesta uprostřed', 'cesta', nad('Tvar'), cipy(L.TVARY_CESTY, () => c.tvar, zacatek('tvar', v => { c.tvar = v; c.body = null; })),
      ma && !vodni ? nad('Povrch') : null, ma && !vodni ? cipy(L.POVRCHY, () => c.povrch, zacatek('p', v => { c.povrch = v; })) : null,
      c.tvar === 'rozcesti' ? posuv('cesta', 'vetve', 'Počet cest') : null, c.tvar === 'rozcesti' ? posuv('cesta', 'rozevreni', 'Rozevření', ' %') : null,
      ma ? posuv('cesta', 'sirka', { tun: 'Velikost tůně', ostrov: 'Velikost vody', jezero: 'Velikost jezera' }[c.tvar] || 'Šířka', ' %') : null, ma ? posuv('cesta', 'vinuti', 'Vinutí') : null,
      ma && (vodni || c.povrch === 'voda') ? posuv('cesta', 'odlesky', 'Odlesky a zrcadlení') : null,
      c.body ? el('p', { className: 'pozn' }, el('button', { className: 'tl', text: '⟲ Průběh cesty podle seedu', onclick: () => { c.body = null; panel(); zapis(); } })) : null),
    blok('stromy', '🌳 Stromy', 'stromy', nad('Druhy (můžeš vybrat víc)'),
      cipy(L.STROMY.map(q => [q.id, q.ikona + ' ' + T(q.nazev)]), () => t.druhy, id => { const i = t.druhy.indexOf(id); if (i < 0) t.druhy.push(id); else if (t.druhy.length > 1) t.druhy.splice(i, 1); t.druhy = L.STROMY.map(q => q.id).filter(q => t.druhy.includes(q)); if (t.seznam) preber(); }, true),
      t.seznam ? el('p', { className: 'pozn' }, el('span', { text: 'Stromy máš rozmístěné ručně. ' }), el('button', { className: 'tl', text: '⟲ Rozmístit podle seedu', onclick: () => { t.seznam = null; vyber = vybVec = null; panel(); zapis(); } })) : volba('Rozmístění', L.SKLADBY, () => t.skladba, v => { t.skladba = v; }),
      t.seznam ? null : posuv('stromy', 'pocet', 'Počet stromů', ''), posuv('stromy', 'velikost', 'Velikost', ' %'), posuv('stromy', 'krouceni', 'Kroucení'), posuv('stromy', 'vetveni', 'Jemnost větví', ' %'), posuv('stromy', 'listi', 'Olistění'), posuv('stromy', 'zilky', 'Kresba dřeva'), posuv('stromy', 'koreny', 'Kořeny'), posuv('stromy', 'dalka', 'Les v dálce')),
    blok('barvy', '🎨 Barvy a obloha', 'pozadi', palety, el('p', { className: 'pozn' }, el('button', { className: 'tl', text: '📷 Barvy z fotky…', title: 'Vybere barvy z tvého obrázku. Fotka zůstane v počítači.', onclick: () => $('fotka').click() })), posuv('barvy', 'odstin', 'Posun odstínu', '°'), posuv('barvy', 'sytost', 'Sytost'), posuv('barvy', 'jas', 'Světlost'), posuv('barvy', 'kontrast', 'Kontrast'), rol,
      nad('Denní doba'), cipy([['', 'Podle palety'], ...L.DOBY], () => s.krajina.doba, v => { s = L.doba(s, v); panel(); }),
      nad('Světlo'), cipy(L.SVETLA, () => s.krajina.svetlo, v => { s.krajina.svetlo = v; if (v === 'zadne') zapomen('svetlo'); }), posuv('malba', 'stuhy', 'Stuhy světla'), posuv('malba', 'zaves', 'Svislé pruhy nad obzorem'), nad('Na nebi'), druhy(L.NEBESA, () => s.krajina.nebe)),
    blok('krajina', '🌾 Krajina a doplňky', '', posuv('krajina', 'obzor', 'Výška obzoru'), nad('Tráva'), cipy(L.TRAVNIKY, () => s.krajina.travnik, v => { s.krajina.travnik = v; }), posuv('krajina', 'trava', 'Hustota trávy'), posuv('krajina', 'mlha', 'Mlha'), posuv('krajina', 'spad', 'Spadané listí'), posuv('krajina', 'kopce', 'Kopce v dálce'),
      nad('Za obzorem'), druhy(L.VYHLED, () => s.krajina.vyhled), nad('Ovzduší'), cipy(L.OVZDUSI, () => s.krajina.ovzdusi, id => { const o = s.krajina.ovzdusi, i = o.indexOf(id); i < 0 ? o.push(id) : o.splice(i, 1); }, true),
      nad('Doplňky'), druhy(L.DOPLNKY, () => s.doplnky), s.umisteni ? el('p', { className: 'pozn' }, el('span', { text: 'Některé věci máš rozmístěné ručně. ' }), vseSeedem()) : el('p', { className: 'pozn' }, el('button', { className: 'tl', text: '✥ Rozmístit ručně', title: 'Přetáhnout, zvětšit nebo odebrat věci přímo v obraze', onclick: () => { if (!rozmistuji) prikaz('rozmistit'); } }))),
    blok('zivot', '🦌 Zvířata a podrost', '', nad('Zvířata'), druhy(L.ZVIRATA, () => s.zvirata), nad('Podrost'), druhy(L.PODROST, () => s.podrost), !L.maVodu(s) && (s.podrost.includes('rakosi') || s.podrost.includes('leknin') || s.zvirata.includes('kachny') || s.zvirata.includes('labute')) ? el('p', { className: 'pozn', text: 'Rákosí, lekníny, kachny a labutě potřebují vodu: tůň, jezero nebo potok místo cesty.' }) : null, s.krajina.obdobi === 'zima' && s.zvirata.some(z => L.SPI.includes(z)) ? el('p', { className: 'pozn', text: 'Medvěd, ježek, žába, netopýři a motýli v zimě spí.' }) : null, s.krajina.obdobi === 'zima' && s.podrost.some(p => !L.VZIME.includes(p)) ? el('p', { className: 'pozn', text: 'V zimě zůstane jen padlý kmen, pařezy a rákosí, ostatní podrost je pod sněhem.' }) : s.krajina.obdobi === 'podzim' && s.podrost.some(p => L.LETNI.includes(p)) ? el('p', { className: 'pozn', text: 'Květy na podzim nekvetou.' }) : null),
    blok('platno', '🖼️ Formát, okraj a podpis', '', volba('Formát obrazu', [...L.FORMATY, ['vlastni', 'Vlastní rozměr…']], () => cm ? 'vlastni' : s.format, zacatek('f', v => { const r = L.rozmery(s); s.format = v === 'vlastni' ? (r.W > r.H ? '70x50' : '50x70') : v; })),
      cm ? el('div', { className: 'radek' }, ...['Šířka', 'Výška'].map((n, i) => el('label', { className: 'cislo' }, el('span', { text: n }), el('input', { className: 'vstup', type: 'number', min: 5, max: 500, step: .5, value: cm[i], onchange: e => { const q = [...cm]; q[i] = +e.target.value; const f = q.map(x => +x.toFixed(1)).join('x'); if (L.pomerCm(f)) { s.format = f; panel(); zapis(); } else { e.target.value = cm[i]; Dialog.info(T('Rozměr musí být 5–500 cm a poměr stran nejvýš 4 : 1.')); } } }), ' cm'))) : null,
      volba('Okraj', L.RAMY, () => s.malba.ram, v => { s.malba.ram = v; }), el('label', { className: 'par podpis' }, el('span', { text: 'Podpis v rohu' }), podpisPole())));
  p.parentElement.scrollTop = sc; panelRozmisteni();
}
function podpisPole() { const i = el('input', { className: 'vstup', maxLength: 40, value: s.malba.podpis, placeholder: 'např. J. Novák 2026', onchange: e => { s.malba.podpis = L.normalizuj({ malba: { podpis: e.target.value } }).malba.podpis; e.target.value = s.malba.podpis; zapis(); } }); return i; }
function preber() {   // po změně výběru druhů dostanou nevybrané stromy některý z vybraných
  s.stromy.seznam.forEach((t, i) => { if (!s.stromy.druhy.includes(t.typ)) t.typ = s.stromy.druhy[i % s.stromy.druhy.length]; });
}

// ── rozmísťování přímo v obraze ──
const cistyStrom = t => ({ x: t.x, d: t.d, typ: t.typ, vel: t.vel, seed: t.seed, naklon: t.naklon });
function rucne() { if (!s.stromy.seznam) s.stromy.seznam = L.kompozice(s).stromy.map(cistyStrom); return s.stromy.seznam; }
function panelRozmisteni() {
  const b = $('rozmBlok'); b.hidden = !rozmistuji; if (!rozmistuji) return;
  const sez = s.stromy.seznam, t = vyber !== null && sez ? sez[vyber] : null, deti = [el('div', { className: 'pozn', text: 'Táhni stromy, zvířata, doplňky, body cesty a čáru obzoru. Kliknutím věc vybereš a upravíš.' }), cipySkup()];
  if (vybVec) deti.push(...panelVeci());
  if (t) deti.push(el('b', { text: T('Strom') + ' ' + (vyber + 1) }), volba('Druh', L.STROMY.map(q => [q.id, q.ikona + ' ' + T(q.nazev)]), () => t.typ, v => { t.typ = v; if (!s.stromy.druhy.includes(v)) { s.stromy.druhy = L.STROMY.map(q => q.id).filter(q => q === v || s.stromy.druhy.includes(q)); setTimeout(panel); } }),
    posuvnik('Velikost', .3, 2, .05, () => t.vel, v => { t.vel = v; }, 1), posuvnik('Náklon', -40, 40, 1, () => t.naklon, v => { t.naklon = v; }, 0, '°'),
    el('div', { className: 'radek' }, el('button', { className: 'tl', text: '🎲 Jiný tvar', onclick: () => { t.seed = novySeed(); zapis(); } }), el('button', { className: 'tl', text: '🗑 Odebrat', onclick: () => { sez.splice(vyber, 1); vyber = vybVec = null; panel(); zapis(); } })));
  deti.push(el('div', { className: 'radek' }, el('button', { className: 'tl', text: '➕ Přidat strom', onclick: () => { const z = rucne(); if (z.length >= 20) return Dialog.info(T('Do obrazu se vejde nejvýš 20 stromů.')); z.push({ x: .5, d: .35, typ: s.stromy.druhy[0], vel: 1, seed: novySeed(), naklon: 0 }); vyber = z.length - 1; vybVec = null; panel(); zapis(); } }), s.umisteni ? vseSeedem() : null, el('button', { className: 'tl hlavni-tl', text: '✓ Hotovo', onclick: () => prikaz('rozmistit') })));
  b.replaceChildren(...deti);
}
// ── věci v obraze: zvířata, doplňky, výhled, nebe ──
const cipySkup = () => { const d = el('div', { className: 'cipy' }); for (const [id, n] of [['vse', 'Všechno'], ['stromy', 'Stromy a cesta'], ['veci', 'Zvířata a věci']]) d.append(el('button', { className: 'cip', text: n, 'aria-pressed': String(ktere === id), onclick: () => { ktere = id; vyber = vybVec = null; panelRozmisteni(); kresliUchyty(); } })); return d; };
/* po domalování: kde co stojí. Vybraná věc, která z obrazu zmizela, se odznačí */
function prevezmi(m, hotovo) { veci = m.veci || []; if (!rozmistuji) return; if (hotovo && vybVec && !vec(vybVec)) { vybVec = null; panelRozmisteni(); } kresliUchyty(); }
const vec = klic => veci.find(v => v.klic === klic), KUS_NAVIC = 20;      // kusy přidané ručně se číslují od 20, ať se nepletou s těmi ze seedu
const smiBytVidet = v => { const d = v.klic.split('.')[0], u = (s.umisteni || {})[v.klic]; if (u && u.pryc) return false; return d === 'svetlo' ? s.krajina.svetlo !== 'zadne' : [s.doplnky, s.zvirata, s.podrost, s.krajina.vyhled, s.krajina.nebe].some(p => p.includes(d)); };
function popisVeci(klic) {
  const [d, i] = klic.split('.'), n = d === 'svetlo' ? L.SVETLA.find(q => q[0] === s.krajina.svetlo) : [...L.DOPLNKY, ...L.ZVIRATA, ...L.VYHLED, ...L.NEBESA, ...L.PODROST].find(q => q[0] === d);
  const t = T(n ? n[1] : d), m = /^(\S+)\s+(.*)$/.exec(t) || [t, '•', t]; return { ikona: m[1], nazev: m[2] + (vec(klic) && vec(klic).vic ? ' ' + (veci.filter(v => v.klic.split('.')[0] === d && smiBytVidet(v)).findIndex(v => v.klic === klic) + 1) : '') };
}
/* místo věci v souřadnicích obrazu; ruční umístění platí hned, i když se obraz teprve maluje */
function mistoVeci(v) {
  const { W, H } = L.rozmery(s), yh = H * s.krajina.obzor / 100, u = (s.umisteni || {})[v.klic]; if (!u || u.pryc) return [v.X, v.Y];
  return [u.x * W, v.kam === 'nebe' ? u.y * yh : v.kam === 'x' ? v.Y : yh + u.y * (H - yh)];
}
/* zápis ručního umístění; první dotek převezme místo, kde věc právě stojí */
function uprav(klic, zmena) {
  const v = vec(klic); if (!v) return; const { W, H } = L.rozmery(s), yh = H * s.krajina.obzor / 100, U = s.umisteni = s.umisteni || {};
  U[klic] = Object.assign(U[klic] && !U[klic].pryc ? U[klic] : { x: +(v.X / W).toFixed(4), y: +(v.kam === 'nebe' ? v.Y / yh : v.kam === 'x' ? .4 : (v.Y - yh) / (H - yh)).toFixed(4), v: 1 }, zmena);
}
function odeberVec(klic) {
  const [d, i] = klic.split('.'), zbyva = veci.some(v => v.klic !== klic && v.klic.split('.')[0] === d && smiBytVidet(v)); vybVec = null;
  if (zbyva) { const U = s.umisteni = s.umisteni || {}; if (+i >= KUS_NAVIC) delete U[klic]; else U[klic] = { pryc: 1 }; if (!Object.keys(U).length) s.umisteni = null; }
  else { zapomen(d); if (d === 'svetlo') s.krajina.svetlo = 'zadne'; else for (const p of [s.doplnky, s.zvirata, s.podrost, s.krajina.vyhled, s.krajina.nebe]) if (p.includes(d)) p.splice(p.indexOf(d), 1); }
  panel(); zapis();
}
function pridejKus(klic) {
  const v = vec(klic), d = klic.split('.')[0], { W } = L.rozmery(s); let i = KUS_NAVIC; while (i < 100 && ((s.umisteni || {})[d + '.' + i] || vec(d + '.' + i) && smiBytVidet(vec(d + '.' + i)))) i++;
  if (i > 99 || Object.keys(s.umisteni || {}).length >= 119) return Dialog.info(T('Víc ručně umístěných věcí se do obrazu nevejde.'));
  const novy = d + '.' + i, [X, Y] = mistoVeci(v), u = (s.umisteni || {})[klic], x = X / W + (X / W > .6 ? -.14 : .14); veci = [...veci.filter(q => q.klic !== novy), { ...v, klic: novy, X: x * W, Y }]; uprav(novy, { x: +x.toFixed(4), v: u && u.v || 1 }); vybVec = novy; panel(); zapis();
}
function panelVeci() {
  const v = vec(vybVec); if (!v) return []; const p = popisVeci(vybVec), u = () => (s.umisteni || {})[vybVec], klic = vybVec;
  return [el('b', { text: p.ikona + ' ' + p.nazev }), v.vel ? posuvnik('Velikost', .3, 3, .05, () => u() ? u().v : 1, x => uprav(klic, { v: x }), 1) : null,
    el('div', { className: 'radek' }, v.zrc ? el('button', { className: 'tl', text: '↔ Otočit', onclick: () => { const z = u() && u().z; uprav(klic, { z: 1 }); if (z) delete s.umisteni[klic].z; zapis(); } }) : null,
      v.vic ? el('button', { className: 'tl', text: '➕ Ještě jeden', onclick: () => pridejKus(klic) }) : null,
      u() && +klic.split('.')[1] >= KUS_NAVIC ? null : u() ? el('button', { className: 'tl', text: '⟲ Místo podle seedu', onclick: () => { delete s.umisteni[klic]; if (!Object.keys(s.umisteni).length) s.umisteni = null; panel(); zapis(); } }) : null,
      el('button', { className: 'tl', text: '🗑 Odebrat', onclick: () => odeberVec(klic) }))].filter(Boolean);
}
const NS = 'http://www.w3.org/2000/svg', sv = (t, o, ...d) => { const e = document.createElementNS(NS, t); for (const k in o) e.setAttribute(k, o[k]); e.append(...d); return e; };
function kresliUchyty() {
  const u = $('uchyty'); u.toggleAttribute('hidden', !rozmistuji); if (!rozmistuji) return;
  const fok = document.activeElement && document.activeElement.closest('#uchyty .u'), fokus = fok && fok.dataset.druh + '|' + (fok.dataset.i || 0);
  const k = L.kompozice(s), { W, H, yh } = k, out = [], m = Math.max(1, W / ($('scena').clientWidth || W)), R0 = Math.max(20, 15 * m), R = R0;
  const uch = (druh, i, X, Y, znak, popis, barva, R = R0) => { const g = sv('g', { class: 'u', transform: `translate(${X} ${Y})`, tabindex: 0, role: 'button', 'aria-label': popis }, sv('circle', { class: 'kruh', r: R, fill: barva, 'fill-opacity': .88, stroke: '#fff', 'stroke-width': 3 }), sv('text', { 'text-anchor': 'middle', dy: '.36em', 'font-size': R * 1.05, fill: '#fff', 'pointer-events': 'none' }, znak)); g.dataset.druh = druh; g.dataset.i = i; out.push(g); };
  const o = sv('g', { class: 'u', role: 'button', tabindex: 0, 'aria-label': T('Obzor'), style: 'cursor:ns-resize' }, sv('line', { x1: 0, x2: W, y1: yh, y2: yh, stroke: 'transparent', 'stroke-width': 26 * m }), sv('line', { x1: 0, x2: W, y1: yh, y2: yh, stroke: '#fff', 'stroke-width': 2.5 * m, 'stroke-dasharray': `${12 * m} ${9 * m}` })); o.dataset.druh = 'obzor'; out.push(o);
  const c = k.cesta, mx = x => L.mez(x, R, W - R);
  if (ktere !== 'veci' && (c.trasy.length || c.tun)) {
    c.trasy.forEach(t => { const b = []; for (let q = 0; q <= 1; q += .04) b.push(`${b.length ? 'L' : 'M'}${t.osa(q).toFixed(1)} ${c.Y(q).toFixed(1)}`); out.push(sv('path', { d: b.join(''), fill: 'none', stroke: '#fff', 'stroke-opacity': .8, 'stroke-width': 3 * m, 'stroke-dasharray': `${8 * m} ${7 * m}`, 'pointer-events': 'none' })); });
    if (c.trasy.length) uch('start', 0, mx(c.start), H - R * 1.3, '▲', T('Začátek cesty'), '#1f7a4a');
    if (c.maUzel) uch('uzel', 0, c.uzel[0], c.tun ? c.tun.y : c.Y(c.uzel[1]), '◆', c.tun ? T('Střed tůně') : T('Ohyb nebo rozcestí'), '#1f5fa8');
    c.trasy.forEach((t, i) => uch('cil', i, mx(t.cil), yh, '●', T('Konec cesty') + ' ' + (i + 1), '#8a2f8f'));
  }
  if (ktere !== 'veci') k.stromy.forEach((t, i) => uch('strom', i, t.px, t.py, String(i + 1), T('Strom') + ' ' + (i + 1), i === vyber ? '#c2410c' : '#5a3a1c'));
  if (ktere !== 'stromy') for (const v of veci) {
    if (!smiBytVidet(v)) continue; const [X, Y] = mistoVeci(v), p = popisVeci(v.klic); if (X < -.1 * W || X > 1.1 * W) continue;
    uch('vec', v.klic, mx(X), L.mez(Y - v.vys / 2, R, H - R), p.ikona, p.nazev, v.klic === vybVec ? '#c2410c' : v.rucne ? '#1f5fa8' : '#0f766e', R * .86);
  }
  u.replaceChildren(...out); if (fokus && !tah) { const n = out.find(g => g.dataset.druh + '|' + (g.dataset.i || 0) === fokus); if (n) n.focus({ preventScroll: true }); }
}
let tah = null;
function posunUchyt(druh, i, X, Y) {
  const { W, H } = L.rozmery(s), yh = H * s.krajina.obzor / 100, q = (Y - yh) / (H - yh);
  if (druh === 'obzor') { s.krajina.obzor = Math.round(L.mez(Y / H * 100, 35, 85)); return; }
  if (druh === 'vec') { const v = vec(i); if (!v) return; vybVec = i; vyber = null; uprav(i, { x: +L.mez(X / W, -.1, 1.1).toFixed(4), ...(v.kam === 'x' ? {} : { y: +(v.kam === 'nebe' ? L.mez(Y / yh, .02, 1.15) : L.mez(q, 0, 1.1)).toFixed(4) }) }); return; }
  if (druh === 'strom') { vybVec = null; const t = rucne()[i]; t.x = +L.mez(X / W, -.12, 1.12).toFixed(4); t.d = +L.mez((q - .03) / .86, 0, 1).toFixed(4); vyber = i; return; }
  const b = s.cesta.body = s.cesta.body || {};
  if (druh === 'start') b.start = +L.mez(X / W, -.2, 1.2).toFixed(4);
  if (druh === 'uzel') b.uzel = [+L.mez(X / W, -.1, 1.1).toFixed(4), +L.mez(q, .08, .92).toFixed(4)];
  if (druh === 'cil') { const k = L.kompozice(s); b.cile = k.cesta.cile.map(x => +(x / W).toFixed(4)); b.cile[i] = +L.mez(X / W, -.4, 1.4).toFixed(4); }
}
const bodSvg = e => { const r = $('uchyty').getBoundingClientRect(), { W, H } = L.rozmery(s); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
$('uchyty').addEventListener('pointerdown', e => {
  const g = e.target.closest('.u'); if (!g || e.button) return; e.preventDefault();
  const [X, Y] = bodSvg(e), k = L.kompozice(s), druh = g.dataset.druh, i = druh === 'vec' ? g.dataset.i : +g.dataset.i || 0, st = druh === 'strom' ? k.stromy[i] : null, mv = druh === 'vec' && vec(i) ? mistoVeci(vec(i)) : st ? [st.px, st.py] : null;
  tah = { druh, i, dx: mv ? mv[0] - X : 0, dy: mv ? mv[1] - Y : 0, X, Y, hnul: false }; $('uchyty').setPointerCapture(e.pointerId);
});
$('uchyty').addEventListener('pointermove', e => {
  if (!tah) return; const [X, Y] = bodSvg(e); if (!tah.hnul && Math.hypot(X - tah.X, Y - tah.Y) < 6) return; tah.hnul = true;
  posunUchyt(tah.druh, tah.i, X + tah.dx, Y + tah.dy); kresliUchyty(); document.dispatchEvent(new Event('les:zmena')); rychle();
});
const pust = () => { if (!tah) return; const t = tah; tah = null; if (t.druh === 'strom') { rucne(); vyber = t.i; vybVec = null; } if (t.druh === 'vec') { vybVec = t.i; vyber = null; } if (t.hnul || t.druh === 'strom' || t.druh === 'vec') { panel(); zapis(); } };
$('uchyty').addEventListener('pointerup', pust); $('uchyty').addEventListener('pointercancel', pust);
$('uchyty').addEventListener('keydown', e => {
  const g = e.target.closest('.u'), sm = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!g) return;
  const druh = g.dataset.druh, i = druh === 'vec' ? g.dataset.i : +g.dataset.i || 0;
  if (sm) {
    e.preventDefault(); const k = L.kompozice(s), c = k.cesta, p = druh === 'vec' ? mistoVeci(vec(i)) : druh === 'strom' ? [k.stromy[i].px, k.stromy[i].py] : druh === 'obzor' ? [0, k.yh] : druh === 'start' ? [c.start, 0] : druh === 'uzel' ? [c.uzel[0], c.Y(c.uzel[1])] : [c.cile[i], 0];
    posunUchyt(druh, i, p[0] + sm[0] * 12, p[1] + sm[1] * 12);
  } else if (e.key === 'Enter' && druh === 'strom') { rucne(); vyber = i; vybVec = null; } else if (e.key === 'Enter' && druh === 'vec') { vybVec = i; vyber = null; } else if (e.key === 'Delete' && druh === 'vec') { e.preventDefault(); return odeberVec(i); } else return;
  panel(); zapis(); const n = [...document.querySelectorAll('#uchyty .u')].find(x => x.dataset.druh === druh && (druh === 'vec' ? x.dataset.i : +x.dataset.i || 0) === i); if (n) n.focus();
});

// ── variace ──
let varSeedy = [], varBeh = 0, varCas = 0, varKlic = '';
function naplanujVariace(nove) { if ($('variace').hidden) return; clearTimeout(varCas); varCas = setTimeout(() => variace(nove), 250); }
async function variace(nove) {
  const v = $('variace'), bez = L.klon(s); bez.seed = ''; const klic = JSON.stringify(bez);
  if (!nove && klic === varKlic && v.children.length) return;
  varKlic = klic; const beh = ++varBeh; if (nove || !varSeedy.length) varSeedy = Array.from({ length: 10 }, novySeed);
  const kar = varSeedy.map(seed => { const b = el('button', { className: 'var', title: seed, 'aria-label': T('Variace') + ' ' + seed, text: '…', onclick: () => { nastav({ ...L.klon(s), seed }, true); } }); b.dataset.i18n = 'ne'; return b; });
  v.replaceChildren(el('button', { className: 'tl', text: '🔄 Další', title: 'Jiné seedy', onclick: () => variace(true) }), ...kar);
  for (let i = 0; i < kar.length; i++) {
    let m = null; try { m = await vedlejsi.maluj({ ...bez, seed: varSeedy[i] }, { delsi: 300, detail: .3 }); } catch (e) { return; }
    if (beh !== varBeh) { if (m && m.bitmapa.close) m.bitmapa.close(); return; }
    if (!m) return;
    const c = el('canvas', { width: m.w, height: m.h }); c.getContext('2d').drawImage(m.bitmapa, 0, 0); if (m.bitmapa.close) m.bitmapa.close(); kar[i].replaceChildren(c);
  }
}

// ── soubory, odkaz, oblíbené ──
function rozdil(a, b) { const o = {}; for (const k in a) { if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue; o[k] = a[k] && b[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? rozdil(a[k], b[k]) : a[k]; } return o; }
const doB64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zB64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
function zOdkazu() { const m = /[#&]o=([A-Za-z0-9_-]+)/.exec(location.hash); if (!m) return null; try { return L.zRozdilu(JSON.parse(zB64(m[1]))); } catch (e) { return null; } }
function stahni(blob, jmeno) { const a = el('a', { href: URL.createObjectURL(blob), download: jmeno }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
const jmeno = () => 'les_' + s.seed.normalize('NFD').replace(/[^\w-]+/g, '').slice(0, 40);
let uklada = false;
async function vyrob(delsi, typ) {
  if (uklada) { Dialog.info(T('Jeden obraz se už připravuje.')); return null; }
  uklada = true; const [w, h] = L.pixely(s, delsi);
  $('praceText').textContent = T('Maluji ve velkém rozlišení') + ` ${w} × ${h} px`; $('praceCara').style.width = '0'; $('prace').hidden = false;
  try { const m = await ukladac.maluj(L.klon(s), { delsi, detail: 1, blob: typ, kvalita: .94, prubeh: u => { if (u.typ === 'prubeh') $('praceCara').style.width = Math.round(u.podil * 100) + '%'; else if (u.bitmapa) u.bitmapa.close(); } }); if (!m || !m.blob) throw new Error(T('obraz je na tento prohlížeč moc velký')); return m; }
  catch (e) { Dialog.chyba(T('Uložení se nepovedlo:') + ' ' + e.message); return null; } finally { uklada = false; $('prace').hidden = true; }
}
async function knihovnaPdf() {
  if (!window.jspdf) await new Promise((r, x) => { const e = el('script', { src: 'lib/jspdf.umd.min.js' }); e.onload = r; e.onerror = x; document.head.append(e); }).catch(() => 0);
  if (!window.jspdf) Dialog.chyba(T('Knihovna pro PDF se nenačetla.')); return !!window.jspdf;
}
async function pdf(papir) {
  const mm = papir === 'a3' ? [297, 420] : [210, 297], nas = L.rozmery(s), sir = nas.W > nas.H, m = await vyrob(papir === 'a3' ? 4700 : 3400, 'image/jpeg'); if (!m) return;
  if (!await knihovnaPdf()) return;
  const [pw, ph] = sir ? [mm[1], mm[0]] : mm, okr = 8, k = Math.min((pw - 2 * okr) / m.w, (ph - 2 * okr) / m.h), d = new window.jspdf.jsPDF({ orientation: sir ? 'landscape' : 'portrait', unit: 'mm', format: papir });
  d.addImage(new Uint8Array(await m.blob.arrayBuffer()), 'JPEG', (pw - m.w * k) / 2, (ph - m.h * k) / 2, m.w * k, m.h * k); stahni(d.output('blob'), jmeno() + '_' + papir + '.pdf');
}
const oblibene = () => { try { const o = JSON.parse(localStorage.getItem(KLIC_OBL)); return Array.isArray(o) ? o : []; } catch (e) { return []; } };
function ulozObl(o) { try { localStorage.setItem(KLIC_OBL, JSON.stringify(o)); return true; } catch (e) { Dialog.chyba(T('Úložiště prohlížeče je plné, obraz se neuložil.')); return false; } }
async function oblib() {
  if (oblibene().length >= 60) return Dialog.info(T('Uložit jde nejvýš 60 obrazů. Některý nejdřív odeber.'));
  const stav = L.klon(s); let m; try { m = await ukladac.maluj(stav, { delsi: 260, detail: .35 }); } catch (e) { return Dialog.chyba(e.message); } if (!m) return;
  const c = el('canvas', { width: m.w, height: m.h }); c.getContext('2d').drawImage(m.bitmapa, 0, 0);
  const o = oblibene(); o.unshift({ id: Date.now(), s: rozdil(stav, L.ZAKLAD), seed: stav.seed, nahled: c.toDataURL('image/jpeg', .72) }); if (ulozObl(o)) { Dialog.info(T('Uloženo do Mých obrazů.')); kresliObl(); }
}
function kresliObl() {
  const o = oblibene();
  $('obl').replaceChildren(...(o.length ? o.map(z => { const i = el('img', { src: /^data:image\//.test(z.nahled) ? z.nahled : '', alt: '' }), b = el('button', { className: 'tl', text: '🗑', title: 'Odebrat', 'aria-label': 'Odebrat', onclick: async () => { if (await Dialog.potvrd(T('Odebrat obraz z Mých obrazů?'))) { ulozObl(oblibene().filter(q => q.id !== z.id)); kresliObl(); } } }), otevri = el('button', { className: 'tl', text: 'Otevřít', onclick: () => { $('oknoObl').close(); nastav(L.zRozdilu(z.s), true); } }); i.onclick = otevri.onclick; const n = el('span', { text: L.nazev(L.zRozdilu(z.s), jazyk()) + ' · ' + z.seed, style: 'display:block;margin-bottom:4px;overflow-wrap:anywhere' }); n.dataset.i18n = 'ne'; return el('div', {}, i, n, otevri, ' ', b); }) : [el('p', { className: 'pozn', text: 'Zatím tu nic není.' })]));
}

// ── příkazy ──
async function prikaz(co) {
  zavriNabidky();
  switch (co) {
    case 'novy': nastav({ ...L.klon(s), seed: novySeed() }, true); break;
    case 'prekvap': { const n = novySeed(), z = L.klon(s), o = L.prekvap(n, L.nahoda(n + '|prekvap')); o.format = z.format; for (const [zam, casti] of [['cesta', ['cesta']], ['stromy', ['stromy']], ['pozadi', ['barvy']]]) if (z.zamky[zam]) { o.zamky[zam] = z.zamky[zam]; for (const c of casti) o[c] = z[c]; } nastav(o, true); break; }
    case 'zpet': if (historie.length) { budoucnost.push(posledni); vratStav(historie.pop()); } break;
    case 'znovu': if (budoucnost.length) { historie.push(posledni); vratStav(budoucnost.pop()); } break;
    case 'rozmistit': rozmistuji = !rozmistuji; vyber = vybVec = null; if (rozmistuji && LES_ZIVE.bezi) LES_ZIVE.prepni(false); document.querySelector('.lista [data-prikaz="rozmistit"]').setAttribute('aria-pressed', String(rozmistuji)); panelRozmisteni(); kresliUchyty(); if (rozmistuji) document.querySelector('aside').scrollTop = 0; break;
    case 'variace': { const v = $('variace'); v.hidden = !v.hidden; v.classList.toggle('i-mobil', !v.hidden); document.querySelector('[data-prikaz="variace"]').setAttribute('aria-pressed', String(!v.hidden)); uloz(); velikostSceny(); kresliUchyty(); naplanujVariace(); if (v.hidden) varBeh++; break; }
    case 'lupa': if (zoom.z > 1) priblizeni(1); else { const { W, H } = L.rozmery(s); priblizeni(Math.max(1.5, NAHLED / Math.max(W, H) * W / $('scena').clientWidth)); } break;
    case 'bliz': priblizeni(zoom.z * 1.4); break;
    case 'dal': priblizeni(zoom.z / 1.4); break;
    case 'cela': priblizeni(1); break;
    case 'zive': LES_ZIVE.prepni(); break;
    case 'obrazovka': if (document.fullscreenElement) document.exitFullscreen(); else document.querySelector('main').requestFullscreen().catch(() => Dialog.info(T('Prohlížeč celou obrazovku nepovolil.'))); break;
    case 'oblibene': kresliObl(); $('oknoObl').showModal(); break;
    case 'oblibit': oblib(); break;
    case 'ulozit': { const typ = $('typ').value, m = await vyrob(+$('velikost').value, typ); if (m) stahni(m.blob, jmeno() + '.' + ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[m.blob.type] || 'png')); break; }
    case 'schranka': try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': vyrob(2000, 'image/png').then(m => { if (!m) throw 0; return m.blob; }) })]); Dialog.info(T('Obraz je ve schránce.')); } catch (e) { Dialog.chyba(T('Kopírování do schránky se nepovedlo.')); } break;
    case 'pdfa4': pdf('a4'); break;
    case 'pdfa3': pdf('a3'); break;
    case 'odkaz': { const url = location.href.split('#')[0] + '#o=' + doB64(JSON.stringify(rozdil(s, L.ZAKLAD))); try { await navigator.clipboard.writeText(url); Dialog.info(T('Odkaz je ve schránce.')); } catch (e) { await Dialog.zeptej(T('Zkopíruj odkaz:'), url); } break; }
    case 'export': stahni(new Blob([JSON.stringify({ aplikace: 'malovany_les', stav: s }, null, 1)], { type: 'application/json' }), jmeno() + '.json'); break;
    case 'import': $('soubor').click(); break;
    case 'vychozi': nastav({ ...L.klon(L.VYCHOZI), seed: s.seed }, true); break;
    case 'napoveda': $('napoveda').showModal(); break;
    default: if (window.LES_DILNA && LES_DILNA[co]) LES_DILNA[co]();
  }
}
const nactiSoubor = async f => { try { const o = JSON.parse(await f.text()); if (!o || o.aplikace !== 'malovany_les' || !o.stav) throw 0; nastav(o.stav, true); } catch (e) { Dialog.chyba(T('Tohle není soubor s nastavením Malovaného lesa.')); } };
$('soubor').onchange = () => { const f = $('soubor').files[0]; $('soubor').value = ''; if (f) nactiSoubor(f); };
async function barvyZFotky(f) {
  if (!f || !/^image\//.test(f.type)) return Dialog.info(T('Vyber obrázek.'));
  try {
    const b = await createImageBitmap(f), k = Math.min(1, 240 / Math.max(b.width, b.height)), c = el('canvas', { width: Math.max(1, Math.round(b.width * k)), height: Math.max(1, Math.round(b.height * k)) }), q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(b, 0, 0, c.width, c.height); b.close();
    const p = L.zFotky(q.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (!p) throw 0;
    const n = L.klon(s); n.barvy.vlastni = p; n.barvy.odstin = 0; n.barvy.sytost = 100; n.barvy.jas = 0; otevrene.add('barvy'); nastav(n, true);
  } catch (e) { Dialog.chyba(T('Z tohohle souboru se barvy načíst nepodařilo.')); }
}
$('fotka').onchange = () => { const f = $('fotka').files[0]; $('fotka').value = ''; barvyZFotky(f); };
addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); if (document.querySelector('dialog[open]')) return; if (/json$/.test(f.type)) nactiSoubor(f); else barvyZFotky(f); });

// ── zoom a posun obrazu ──
{
  const p = $('plocha'), prsty = new Map(); let tahnu = null, stisk = null;
  p.addEventListener('wheel', e => { e.preventDefault(); priblizeni(zoom.z * Math.exp(-(e.deltaMode ? e.deltaY * 30 : e.deltaY) * (e.ctrlKey ? .008 : .0016)), e.clientX, e.clientY); }, { passive: false });
  p.addEventListener('dblclick', e => { if (!e.target.closest('.u') && !e.target.closest('.lupy')) zoom.z > 1 ? priblizeni(1) : priblizeni(3, e.clientX, e.clientY); });
  p.addEventListener('pointerdown', e => {
    if (e.target.closest('.u') || e.target.closest('.lupy') || e.button > 1) return; prsty.set(e.pointerId, [e.clientX, e.clientY]);
    if (prsty.size === 2) { const [a, b] = [...prsty.values()]; stisk = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: zoom.z }; tahnu = null; }
    else if (zoom.z > 1) { tahnu = [e.clientX - zoom.x, e.clientY - zoom.y]; p.setPointerCapture(e.pointerId); p.classList.add('tahnu'); }
  });
  p.addEventListener('pointermove', e => {
    if (!prsty.has(e.pointerId)) return; prsty.set(e.pointerId, [e.clientX, e.clientY]);
    if (stisk && prsty.size === 2) { const [a, b] = [...prsty.values()]; return priblizeni(stisk.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / stisk.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    if (tahnu) { zoom.x = e.clientX - tahnu[0]; zoom.y = e.clientY - tahnu[1]; velikostSceny(); }
  });
  const konec = e => { prsty.delete(e.pointerId); if (prsty.size < 2) stisk = null; tahnu = null; p.classList.remove('tahnu'); };
  for (const u of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(u, konec);
}
$('seed').addEventListener('change', () => { const v = $('seed').value.trim().slice(0, 60); if (!v) { $('seed').value = s.seed; return; } if (v !== s.seed) nastav({ ...L.klon(s), seed: v }, true); });
$('seed').addEventListener('keydown', e => { if (e.key === 'Enter') $('seed').blur(); });
for (const id of ['malovani', 'velikost', 'typ']) $(id).addEventListener('change', uloz);

function zavriNabidky() { document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
document.querySelectorAll('[data-nabidka]').forEach(b => { b.setAttribute('aria-expanded', 'false'); b.addEventListener('click', e => { e.stopPropagation(); const n = $(b.dataset.nabidka), bylo = !n.hidden; zavriNabidky(); if (bylo) return; n.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); n.style.top = r.bottom + 4 + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px'; }); });
document.addEventListener('click', e => { const z = e.target.closest('[data-zavri]'); if (z) return z.closest('dialog').close(); const b = e.target.closest('[data-prikaz]'); if (b && !b.disabled) return prikaz(b.dataset.prikaz); if (!e.target.closest('.nabidka')) zavriNabidky(); });
addEventListener('resize', zavriNabidky);
new ResizeObserver(() => { velikostSceny(); kresliUchyty(); }).observe($('plocha'));
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), pole = e.target.closest('input:not([type=range]):not([type=checkbox]):not([type=color]),select,textarea');
  if (ctrl && k === 's') { e.preventDefault(); return prikaz('ulozit'); }
  if (e.key === 'F1') { e.preventDefault(); return prikaz('napoveda'); }
  if (pole) return;
  if (ctrl && k === 'z') { e.preventDefault(); return prikaz(e.shiftKey ? 'znovu' : 'zpet'); }
  if (ctrl && k === 'y') { e.preventDefault(); return prikaz('znovu'); }
  if (ctrl || e.altKey) return;
  if (e.key === 'Escape') { if (document.querySelector('.nabidka:not([hidden])')) return zavriNabidky(); if (rozmistuji) prikaz('rozmistit'); return; }
  const c = { n: 'novy', p: 'prekvap', r: 'rozmistit', v: 'variace', z: 'lupa', t: 'tisk', l: 'zive', f: 'obrazovka', '+': 'bliz', '-': 'dal', 0: 'cela' }[k]; if (c) prikaz(c);
});
addEventListener('hashchange', () => { const o = zOdkazu(); if (o) nastav(o, true); });

// ── start ──
let ulozene = null; try { ulozene = JSON.parse(localStorage.getItem(KLIC)); } catch (e) { /* poškozené = výchozí */ }
ulozene = ulozene && typeof ulozene === 'object' ? ulozene : {};
if (Array.isArray(ulozene.otevrene)) otevrene = new Set(ulozene.otevrene);
if (ulozene.malovani === false) $('malovani').checked = false;
for (const id of ['velikost', 'typ']) if ([...$(id).options].some(o => o.value === ulozene[id])) $(id).value = ulozene[id];
s = zOdkazu() || L.normalizuj(ulozene.s); posledni = JSON.stringify(s);
if (ulozene.variace ?? innerWidth > 860) { $('variace').hidden = false; document.querySelector('[data-prikaz="variace"]').setAttribute('aria-pressed', 'true'); if (ulozene.variace) $('variace').classList.add('i-mobil'); }
if (window.self === window.top) document.body.classList.add('samostatne');
panel(); tlacitka(); stitek(); velikostSceny(); plne(true);
new MutationObserver(stitek).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
window.LES_UI = { get s() { return s; }, get historie() { return historie.length; }, get zoom() { return zoom; }, nastav, prikaz, vyrob, rozdil, el, T, Malir, stahni, jmeno, novySeed, knihovnaPdf, jazyk, get rozmistuji() { return rozmistuji; } };
})();
