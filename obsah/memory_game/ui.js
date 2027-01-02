/* Pexeso – obsluha stránky: hra, sady (i vlastní) a vzhled karet. Pravidla jsou v jadro.js (PEXESO), archy v tisk.js.
   Nastavení: localStorage webapp_pexeso, rozehraná hra webapp_pexeso_hra, bilance webapp_pexeso_vysledky,
   rekordy webapp_hra_memory_*; vlastní sady v IndexedDB webapp_pexeso. */
(function () {
'use strict';
const P = window.PEXESO, $ = id => document.getElementById(id);
const KLIC = 'webapp_pexeso', KLIC_HRA = 'webapp_pexeso_hra', KLIC_VYS = 'webapp_pexeso_vysledky', DB_JMENO = 'webapp_pexeso';
const T = (s, p) => (window.I18N && I18N.t ? I18N.t(s, p) : p ? s.replace(/\{(\w+)\}/g, (c, k) => (p[k] === undefined ? c : p[k])) : s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jazyk = () => (window.I18N && I18N.jazyk !== 'cs' ? 'en' : 'cs');
const cti = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
const pis = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* soukromé okno – jen se nezapamatuje */ } };
const BARVY = ['#3b82f6', '#ef4444', '#16a34a', '#d97706'];
const MAX_OBRAZKU = 64, OBR = 512, ZDROJ = 1000;
const PISMO = 'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif';
const PISMO_EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
const klidne = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- nastavení ---------- */
const VYCHOZI = { rezim: 'hra', sady: ['vlaky'], vyrazene: {}, karet: 16, hraci: '1', typ: 'obrazek', nahled: 0, navrat: 1100, nazvy: true, jmena: ['', '', '', ''], rub: 'kosoctverce', rubBarva: '', zvuk: true,
  tisk: { dvojic: 32, poradi: 'vedle', typ: 'obrazek', popisek: 'ne', karta: 45, mezera: 0, papir: 'A4', naSirku: false, okraj: 7, rez: 'cary', rub: false, hrana: 'dlouha', zahlavi: false, nadpis: '', semeno: 1 } };
const RUBY = ['kosoctverce', 'puntiky', 'vlnky', 'hvezdy', 'paprsky', 'prosty'];
function nactiStav() {
  const s = cti(KLIC, {}) || {}, v = { ...VYCHOZI, ...s, tisk: { ...VYCHOZI.tisk, ...(s.tisk || {}) } };
  if (!P.VELIKOSTI.includes(v.karet)) v.karet = 16;
  if (!Array.isArray(v.sady) || !v.sady.length) v.sady = ['vlaky'];
  if (!Array.isArray(v.jmena)) v.jmena = ['', '', '', ''];
  if (!RUBY.includes(v.rub)) v.rub = RUBY[0];
  if (!v.vyrazene || typeof v.vyrazene !== 'object') v.vyrazene = {};
  return v;
}
const stav = nactiStav();
const uloz = () => pis(KLIC, stav);

/* ---------- vlastní sady (IndexedDB): { id, nazev, fotky:[{id, nazev, obr:Blob, zdroj:Blob, vyrez:{x,y,z}}], text } ---------- */
const DB = (() => {
  let slib = null;
  const otevri = () => slib || (slib = new Promise((ok, ne) => {
    const r = indexedDB.open(DB_JMENO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('sady', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => ne(r.error); r.onblocked = () => ne(new Error('blocked'));
  }));
  const tx = (rezim, f) => otevri().then(d => new Promise((ok, ne) => { const t = d.transaction('sady', rezim), v = f(t.objectStore('sady')); t.oncomplete = () => ok(v.result); t.onerror = t.onabort = () => ne(t.error); }));
  return { vse: () => tx('readonly', s => s.getAll()), uloz: z => tx('readwrite', s => s.put(z)), smaz: id => tx('readwrite', s => s.delete(id)) };
})();
let vlastni = [];
const adresy = new WeakMap();   // Blob → objectURL
const adresa = b => { if (!adresy.has(b)) adresy.set(b, URL.createObjectURL(b)); return adresy.get(b); };
async function ulozSadu(s) {
  try { await DB.uloz(s); return true; } catch { Dialog.chyba(T('Sadu se nepodařilo uložit do prohlížeče. Nejspíš došlo místo.')); return false; }
}

/* ---------- přehled sad ---------- */
const PRAVIDLA = [
  { id: 'pismena', emoji: '🔤', cs: 'Velká a malá písmena', en: 'Capital and small letters', barva: '#1f6f8b', polozky: P.pismena },
  { id: 'nasobilka', emoji: '✖️', cs: 'Násobilka', en: 'Times tables', barva: '#7a3e12', polozky: P.nasobilka },
  { id: 'pocitani', emoji: '➕', cs: 'Počítání do sta', en: 'Sums up to 100', barva: '#3a5f2c', polozky: P.pocitani },
];
const MALOVANE = window.PEXESO_SADY.map(s => ({ ...s, polozky: s.polozky.map(([id, cs, en, cs2, en2]) => {
  const p = { k: s.id + '/' + id, cs, en, obr: `memory_game/obr/${s.id}/${id}.webp` };
  if (cs2) Object.assign(p, { cs2, en2, obr2: `memory_game/obr/${s.id}/${id}_2.webp` });
  if (s.vtyp) p.vtyp = s.vtyp;
  return p;
}) }));
/* Nadpisy v přehledu; sada, která tu chybí, se ukáže v poslední skupině. */
const SKUPINY = [
  ['Stroje a stavby', ['vlaky', 'auta', 'letadla', 'lode', 'hrady', 'obydli']],
  ['Příroda', ['zvirata', 'mazlicci', 'ptaci', 'more', 'dinosauri', 'kvetiny', 'krajiny']],
  ['Postavy a svátky', ['pohadky', 'fantasy', 'scifi', 'vanoce', 'halloween']],
  ['Lidé a co mají rádi', ['remesla', 'nastroje', 'jidlo', 'ovoce']],
  ['Dva různé obrázky, které k sobě patří', ['mladata', 'patri', 'kdysi']],
  ['Učení', ['vlajky', 'znacky', 'hodiny', 'zlomky', 'nasobilka', 'pocitani', 'pismena', 'noty', 'morse', 'souhvezdi']],
];
function vlastniPolozky(s) {
  return s.fotky.map(f => ({ k: s.id + '/' + f.id, cs: f.nazev, en: '', obr: adresa(f.obr), foto: f.id })).concat(P.zTextu(s.text, s.id + '/t').dvojice);
}
/* { id, emoji, nazev, barva, druh: 'malovana'|'pravidlo'|'vlastni', polozky(rng) } */
function sada(id) {
  const m = MALOVANE.find(s => s.id === id); if (m) return { id, emoji: m.emoji, nazev: m[jazyk()], barva: m.barva, druh: 'malovana', polozky: () => m.polozky };
  const p = PRAVIDLA.find(s => s.id === id); if (p) return { id, emoji: p.emoji, nazev: p[jazyk()], barva: p.barva, druh: 'pravidlo', polozky: p.polozky };
  const v = vlastni.find(s => s.id === id); if (v) return { id, emoji: '⭐', nazev: v.nazev, barva: '#44546a', druh: 'vlastni', polozky: () => vlastniPolozky(v), zdroj: v };
  return null;
}
const zvolene = () => { const v = stav.sady.map(sada).filter(Boolean); return v.length ? v : [sada('vlaky')]; };
const jeVyrazena = (sid, k) => (stav.vyrazene[sid] || []).includes(k);
const povolene = (s, r) => s.polozky(r).filter(p => !jeVyrazena(s.id, p.k));
const nazevSad = () => { const z = zvolene(); return z.length === 1 ? z[0].nazev : z.length <= 3 ? z.map(s => s.nazev).join(', ') : T('Směs sad ({n})', { n: z.length }); };
const jmenoPolozky = p => (p.a !== undefined ? p.a + ' = ' + p.b : P.jmeno(p, jazyk()));
const ciziJmeno = p => { const c = p.en && p.cs ? P.jmeno(p, jazyk() === 'cs' ? 'en' : 'cs') : ''; return c === jmenoPolozky(p) ? '' : c; };

/* ---------- kreslení: rub karty a text (společné pro hru i tisk) ---------- */
const merPlatno = document.createElement('canvas').getContext('2d'); merPlatno.font = `700 100px ${PISMO}`;
const mer = s => merPlatno.measureText(s).width / 100;
const rubBarva = () => stav.rubBarva || (zvolene().length === 1 ? zvolene()[0].barva : '#2b4c7e');
const rubZnak = () => (zvolene().length === 1 ? zvolene()[0].emoji : '🃏');
/* v = strana v pixelech; spad = o kolik přesáhne barva okraj (tisk) */
function kresliRub(c, v, druh, barva, znak) {
  c.save(); c.fillStyle = barva; c.fillRect(0, 0, v, v);
  c.beginPath(); c.rect(v * .07, v * .07, v * .86, v * .86); c.clip();
  c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.3)'; c.lineWidth = v * .012; const k = v * .86 / 8, o = v * .07;
  if (druh === 'kosoctverce') for (let i = -9; i < 18; i++) { c.beginPath(); c.moveTo(o + i * k, o); c.lineTo(o + i * k + v, o + v); c.moveTo(o + i * k, o); c.lineTo(o + i * k - v, o + v); c.stroke(); }
  if (druh === 'puntiky') for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { c.beginPath(); c.arc(o + (i + (j % 2) / 2) * k, o + j * k, k * .22, 0, 7); c.fill(); }
  if (druh === 'vlnky') for (let j = 0; j < 12; j++) { c.beginPath(); for (let x = 0; x <= v; x += v / 90) { const y = o + j * k * .75 + Math.sin((x - o) / k * Math.PI) * k * .22; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
  if (druh === 'hvezdy') for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const x = o + (i + .5 + (j % 2 ? .25 : -.25)) * k * 8 / 6, y = o + (j + .5) * k * 8 / 6; c.beginPath(); for (let n = 0; n < 10; n++) { const u = n * Math.PI / 5 - Math.PI / 2, q = k * (n % 2 ? .17 : .42); c.lineTo(x + Math.cos(u) * q, y + Math.sin(u) * q); } c.fill(); }
  if (druh === 'paprsky') for (let i = 0; i < 16; i++) { const u = i * Math.PI / 8; c.beginPath(); c.moveTo(v / 2, v / 2); c.arc(v / 2, v / 2, v, u, u + Math.PI / 16); c.fill(); }
  c.restore(); c.save();
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = v * .014; c.strokeRect(v * .07, v * .07, v * .86, v * .86);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(v / 2, v / 2, v * .21, 0, 7); c.fill();
  c.fillStyle = '#16181c'; c.font = `${v * .23}px ${PISMO_EMOJI}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const m = c.measureText(znak), vy = m.actualBoundingBoxAscent - m.actualBoundingBoxDescent; c.fillText(znak, v / 2, v / 2 + vy / 2);
  c.restore();
}
function rubObrazek(v, druh, barva, znak) { const p = document.createElement('canvas'); p.width = p.height = v; kresliRub(p.getContext('2d'), v, druh, barva, znak); return p; }

/* ---------- zvuk ---------- */
let ak = null;
function ton(f, kdy, delka, typ, hlas) {
  if (!stav.zvuk) return;
  try {
    ak = ak || new (window.AudioContext || window.webkitAudioContext)(); if (ak.state === 'suspended') ak.resume();
    const t = ak.currentTime + kdy, o = ak.createOscillator(), g = ak.createGain(); o.type = typ || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(hlas || .12, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delka);
    o.connect(g).connect(ak.destination); o.start(t); o.stop(t + delka + .02);
  } catch { /* bez zvuku */ }
}
const ZVUK = { otoc: () => ton(520, 0, .07, 'triangle', .07), shoda: () => [659, 988].forEach((f, i) => ton(f, i * .09, .28)), vedle: () => ton(190, .05, .2, 'sine', .1), konec: () => [523, 659, 784, 1047].forEach((f, i) => ton(f, i * .12, .5)) };

/* ---------- hra ---------- */
let h = null, poc = null, sloupcu = 4, casovac = 0, cas = 0, posledni = 0, bezi = false, cekam = false, odkryto = false, pomoc = false, token = 0, meta = null, zakrytCas = 0;
const rng = P.rng((Date.now() ^ Math.random() * 2 ** 31) >>> 0);
const proti = () => !!(poc && poc.uroven);
const jmenoHrace = i => (meta.jmena[i] || (proti() && i === 1 ? T('Počítač') : proti() ? T('Vy') : T('Hráč {n}', { n: i + 1 })));
const casText = s => Math.floor(s / 60) + ':' + String(Math.floor(s) % 60).padStart(2, '0');

function zrusCasy() { token++; clearTimeout(zakrytCas); zakrytCas = 0; cekam = odkryto = false; }
async function nova() {
  zrusCasy(); const ja = token;
  document.querySelectorAll('dialog[open]').forEach(d => d.close()); zavriNabidky(); rezim('hra');
  const r = P.rng(Math.floor(rng() * 2 ** 32)), sady = zvolene(), chci = stav.karet / 2, v = P.vyber(sady.map(s => povolene(s, r)), chci, r);
  if (v.length < 2) { Dialog.chyba(T('V sadě jsou méně než dvě dvojice. Přidejte další nebo vyberte jinou sadu.')); rezim('sady'); return; }
  const cpu = P.UROVNE[stav.hraci] ? stav.hraci : null;
  h = P.novaHra(P.balicek(v, stav.typ, jazyk(), r), cpu ? 2 : +stav.hraci); poc = cpu ? { uroven: cpu, pamet: {} } : null;
  meta = { typ: stav.typ, nahled: stav.nahled, jmena: cpu ? [stav.jmena[0], ''] : stav.jmena.slice(0, h.hracu) };
  cas = 0; bezi = false; pomoc = false; pis(KLIC_HRA, null);
  const s = rozmery(h.karty.length); sloupcu = s.sloupcu;
  vykresliStul(); ukazStav();
  zprava(v.length < chci ? T('Počet dvojic ve vybraných sadách je jen {n}, hraje se s nimi.', { n: v.length }) : T('Rozdávám…'));
  await nacteno(); if (ja !== token) return;
  if (meta.nahled) {
    odkryto = true; $('stul').querySelectorAll('.karta').forEach(k => k.classList.add('lic')); zprava(T('Zapamatujte si karty…'));
    setTimeout(() => { if (ja !== token) return; odkryto = false; srovnej(); naRade(); }, meta.nahled * 1000);
  } else if (v.length >= chci) naRade();
}
const nacteno = () => Promise.race([Promise.all([...$('stul').querySelectorAll('img')].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 6000))]);

function rozmery(n) { const r = $('plocha').getBoundingClientRect(), m = mezera(r.width); return { ...P.stul(n, r.width - 12, r.height - 12, m), m }; }
const mezera = w => (w < 500 ? 5 : w < 900 ? 8 : 12);
function srovnejStul() {
  if (!h || !$('plocha').offsetWidth) return;
  if (!h.tahy && !h.otocene.length && !h.konec) sloupcu = rozmery(h.karty.length).sloupcu;   // v rozehrané hře by přeskládání karet zmátlo paměť
  const r = $('plocha').getBoundingClientRect(), m = mezera(r.width), rad = Math.ceil(h.karty.length / sloupcu);
  const v = Math.max(24, Math.floor(Math.min((r.width - 12 - m * (sloupcu - 1)) / sloupcu, (r.height - 12 - m * (rad - 1)) / rad, 230))), s = $('stul').style;
  s.gridTemplateColumns = `repeat(${sloupcu},${v}px)`; s.gridAutoRows = v + 'px'; s.gap = m + 'px'; s.setProperty('--s', v + 'px');
}
function htmlLic(lic) {
  if (lic.t === 'obr') return `<img src="${esc(P.obrLice(lic))}" alt="" draggable="false">`;
  const t = P.vsad(lic.text, .88, .88, mer, .42);
  return `<span class="txt-lic" style="font-size:calc(var(--s) * ${t.vel.toFixed(4)})">${t.radky.map(x => `<span>${esc(x)}</span>`).join('')}</span>`;
}
const popisLic = k => (k.lic.t === 'txt' ? k.lic.text : P.jmeno(k.lic.p, jazyk(), k.lic.d || 0) || T('obrázek {n}', { n: k.par + 1 }));
let rubUrl = '', rubKlic = '';
function rubStyl() {
  const k = [stav.rub, rubBarva(), rubZnak()].join('|');
  if (k !== rubKlic) { rubKlic = k; rubUrl = rubObrazek(360, stav.rub, rubBarva(), rubZnak()).toDataURL('image/webp', .92); }
  $('stul').style.setProperty('--rub', `url(${rubUrl})`);
}
function vykresliStul() {
  $('stul').innerHTML = h.karty.map((k, i) => `<button type="button" class="karta" data-i="${i}" tabindex="${i ? -1 : 0}" data-i18n="ne"><span class="vnitrek"><span class="strana zada" style="background-image:var(--rub)"></span><span class="strana celo">${htmlLic(k.lic)}</span></span></button>`).join('');
  rubStyl(); srovnejStul(); srovnej();
}
/* stav karet → třídy a popisky pro čtečku */
function srovnej() {
  $('stul').classList.toggle('dohrano', h.konec);
  [...$('stul').children].forEach((el, i) => {
    const k = h.karty[i], lic = k.stav !== P.SKRYTA || odkryto;
    el.classList.toggle('lic', lic); el.classList.toggle('nalezena', k.stav === P.NALEZENA);
    if (k.kdo >= 0 && h.hracu > 1) el.style.setProperty('--hb', BARVY[k.kdo]); else el.style.removeProperty('--hb');
    const co = lic ? popisLic(k) : T('zakrytá');
    el.setAttribute('aria-label', T('Karta {n}, řada {r}: {co}', { n: i % sloupcu + 1, r: Math.floor(i / sloupcu) + 1, co }));
  });
}
function zprava(t, html) { $('zprava')[html ? 'innerHTML' : 'textContent'] = t; }
function ukazStav() {
  if (!h) return;
  const dv = h.karty.length / 2, nal = h.skore.reduce((a, b) => a + b, 0);
  $('stav').innerHTML = (h.hracu > 1 ? h.skore.map((s, i) => `<span class="hrac${i === h.naTahu && !h.konec ? ' natahu' : ''}" style="--hb:${BARVY[i]}" data-i18n="ne"><i></i><span class="jm">${esc(jmenoHrace(i))}</span><b>${s}</b></span>`).join('') : '')
    + `<span class="udaj">${esc(T('Dvojice'))}<b>${nal}/${dv}</b></span><span class="udaj">${esc(T('Tahy'))}<b id="moves">${h.tahy}</b></span>` + (h.hracu === 1 ? `<span class="udaj">${esc(T('Čas'))}<b id="time">${casText(cas)}</b></span>` : '');
}
function naRade() {
  if (!h || h.konec) return;
  if (h.hracu === 1) zprava(h.tahy || h.otocene.length ? '' : T('Otočte první kartu.'));
  else zprava(proti() ? (h.naTahu === 1 ? T('Hraje počítač…') : T('Jste na tahu.')) : T('Na tahu: {jmeno}', { jmeno: jmenoHrace(h.naTahu) }));
  if (proti() && h.naTahu === 1) tahPocitace();
}
/* čas běží, jen když je hra vidět */
function tik() {
  const t = performance.now();
  if (bezi && h && !h.konec && !document.hidden && stav.rezim === 'hra' && !document.querySelector('dialog[open]')) { cas += Math.min(1, (t - posledni) / 1000); const el = $('time'); if (el) { const x = casText(cas); if (el.textContent !== x) el.textContent = x; } }
  posledni = t;
}
casovac = setInterval(tik, 200);

const el = i => $('stul').children[i];
function zakryjTed() {
  clearTimeout(zakrytCas); zakrytCas = 0; if (!h || h.otocene.length !== 2) return;
  P.zakryj(h); if (proti()) P.zapomen(poc.pamet, poc.uroven, rng);
  cekam = false; srovnej(); ukazStav(); ulozHru(); naRade();
}
function otocKartu(i) {
  const res = P.otoc(h, i); if (!res) return false;
  if (!bezi) { bezi = true; posledni = performance.now(); }
  ZVUK.otoc(); if (proti()) P.videl(poc.pamet, i, h.karty[i].par, poc.uroven, rng);
  srovnej();
  if (res === 'prvni') { if (h.hracu === 1) zprava(''); return true; }
  const k = h.karty[i];
  if (res === 'vedle') {
    const dv = h.otocene.slice(), ja = token; cekam = true; ukazStav();
    setTimeout(() => { if (ja === token) { ZVUK.vedle(); dv.forEach(j => { el(j).classList.add('vedle'); setTimeout(() => el(j) && el(j).classList.remove('vedle'), 340); }); } }, 330);
    const doba = proti() && h.naTahu === 1 ? Math.max(1100, stav.navrat) : stav.navrat;   // tah počítače musí být vidět
    if (doba) zakrytCas = setTimeout(zakryjTed, doba + 330); else zprava(T('Dvojice to není. Pokračujte další kartou.'));
    return true;
  }
  const dv = h.karty.map((x, j) => (x.par === k.par ? j : -1)).filter(j => j >= 0);
  dv.forEach(j => { el(j).classList.add('nova'); setTimeout(() => el(j) && el(j).classList.remove('nova'), 900); });
  ZVUK.shoda(); ukazStav();
  const p = k.lic.t === 'obr' ? k.lic.p : h.karty[dv[0]].lic.p || h.karty[dv[1]].lic.p, nz = p ? [jmenoPolozky(p), ciziJmeno(p)] : [dv.map(j => h.karty[j]).sort((a, b) => a.str - b.str).map(x => x.lic.text).join(' = ')];
  if (stav.nazvy && nz[0]) zprava(`<span data-i18n="ne"><b>${esc(nz[0])}</b>${nz[1] ? ' · ' + esc(nz[1]) : ''}</span>`, true);
  ulozHru();
  if (res === 'konec') { const ja = token; setTimeout(() => { if (ja === token) konec(); }, 900); } else if (proti() && h.naTahu === 1) tahPocitace();
  return true;
}
function klik(i) {
  if (!h || odkryto || h.konec) return;
  if (proti() && h.naTahu === 1) return;
  if (cekam) { if (h.karty[i].stav === P.OTOCENA && !stav.navrat) { zakryjTed(); return; } zakryjTed(); if (h.hracu > 1 || h.karty[i].stav !== P.SKRYTA) return; }   // jeden hráč nemusí čekat na otočení zpět; ve více hráčích by klik propadl soupeři
  otocKartu(i);
}
function tahPocitace() {
  const ja = token, krok = () => {
    if (ja !== token || !h || h.konec || h.naTahu !== 1 || cekam) return;
    if (stav.rezim !== 'hra' || document.hidden || document.querySelector('dialog[open]')) { setTimeout(krok, 400); return; }
    const res = h.otocene.length; otocKartu(P.tahPocitace(h, poc.pamet, rng)); if (!res) setTimeout(krok, 900);
  };
  if (poc.ceka === ja + ':' + h.tahy) return; poc.ceka = ja + ':' + h.tahy; setTimeout(krok, 850);
}
function ukazVse() {
  if (!h || h.konec || odkryto || cekam || (proti() && h.naTahu === 1)) return;
  const ja = token; rezim('hra'); pomoc = odkryto = true; srovnej();
  setTimeout(() => { if (ja === token) { odkryto = false; srovnej(); } }, 2000);
}

/* ---------- konec hry, rekordy, výsledky ---------- */
const klicRekordu = (n, typ, nahled) => 'webapp_hra_memory_' + ({ 16: 4, 36: 6, 64: 8 }[n] || 'k' + n) + (typ === 'obrazek' ? '' : '_' + typ) + (nahled ? '_nahled' : '');   // 4, 6, 8 = klíče z původní verze
const rekordy = {};
function rekord(klic, popisek, format) { return rekordy[klic] || (rekordy[klic] = Rekord.sleduj(klic, { vyssiLepsi: false, popisek, format })); }
function konec() {
  bezi = false; pis(KLIC_HRA, null); srovnej(); ukazStav(); zprava('');
  const n = h.karty.length / 2, vys = cti(KLIC_VYS, {}), cisla = []; let nadpis, text = '', novyR = false;
  $('rekordBox').hidden = $('rekordTahy').hidden = h.hracu > 1 || pomoc; $('konecHvezdy').hidden = h.hracu > 1;
  if (h.hracu === 1) {
    const hv = P.hvezdy(n, h.tahy), t = Math.round(cas);
    nadpis = T('Hotovo!'); $('konecHvezdy').innerHTML = [1, 2, 3].map(i => `<span class="${i <= hv ? '' : 'pr'}">⭐</span>`).join('');
    cisla.push([h.tahy, T('Tahy')], [casText(t), T('Čas')], [h.nejSerie, T('Nejdelší série')]);
    text = T('Při dokonalé paměti vychází průměrný počet tahů {n}.', { n: Math.round(P.idealne(n)) });
    if (h.zbytecne) text += ' ' + T('Tahů, při kterých jste už potřebnou kartu znali: {n}.', { n: h.zbytecne });
    if (pomoc) text += ' ' + T('Hra s nápovědou se do rekordů nepočítá.');
    else {
      const k = klicRekordu(h.karty.length, meta.typ, meta.nahled), rc = rekord(k, T('Nejlepší čas'), casText), rt = rekord(k + '_tahy', T('Nejméně tahů'), String);
      rc.prvek($('rekordBox')); rt.prvek($('rekordTahy')); const a = rc.zapis(t), b = rt.zapis(h.tahy); novyR = a || b;
      if (novyR) nadpis = T('Nový rekord!');
    }
    vys.her = (vys.her || 0) + 1;
  } else {
    const w = P.vitezove(h); h.skore.forEach((s, i) => cisla.push([s, jmenoHrace(i)]));
    if (proti()) {
      nadpis = w.length > 1 ? T('Remíza') : w[0] === 0 ? T('Vyhráli jste!') : T('Vyhrál počítač');
      const c = (vys.cpu = vys.cpu || {}), u = (c[poc.uroven] = c[poc.uroven] || [0, 0, 0]); u[w.length > 1 ? 1 : w[0] === 0 ? 0 : 2]++;
    } else nadpis = w.length > 1 ? T('Remíza: {jmena}', { jmena: w.map(jmenoHrace).join(', ') }) : T('Vyhrává {jmeno}!', { jmeno: jmenoHrace(w[0]) });
  }
  pis(KLIC_VYS, vys);
  $('konecNadpis').textContent = (novyR ? '🏆 ' : '🎉 ') + nadpis; $('konecText').textContent = text;
  $('konecCisla').innerHTML = cisla.map(([a, b]) => `<span data-i18n="ne"><b>${esc(a)}</b>${esc(b)}</span>`).join('');
  ZVUK.konec(); if (!klidne() && (h.hracu === 1 || !proti() || P.vitezove(h)[0] === 0)) konfety();
  $('dlgKonec').showModal(); $('konecZnovu').focus();
}
function konfety() {
  const b = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'], pl = document.createElement('div'); pl.className = 'konfety'; $('dlgKonec').appendChild(pl); setTimeout(() => pl.remove(), 3200);
  for (let i = 0; i < 44; i++) {
    const k = document.createElement('i'); k.className = 'konfeta'; k.style.cssText = `left:${Math.random() * 100}%;top:0;background:${b[i % 5]}`; pl.appendChild(k);
    k.animate([{ transform: 'translateY(-20px) rotate(0)', opacity: 1 }, { transform: `translate(${(Math.random() - .5) * 120}px,${260 + Math.random() * 160}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 1400, delay: Math.random() * 250, easing: 'cubic-bezier(.2,.5,.6,1)', fill: 'both' }).onfinish = () => k.remove();
  }
}
function vysledky() {
  const v = cti(KLIC_VYS, {}), rad = P.VELIKOSTI.map(n => { const k = klicRekordu(n, 'obrazek', 0), c = cti(k, null), t = cti(k + '_tahy', null); return c === null && t === null ? '' : `<tr><td>${n}</td><td>${c === null ? '–' : casText(c)}</td><td>${t === null ? '–' : t}</td></tr>`; }).join('');
  const cpu = [['lehky', T('lehký')], ['stredni', T('střední')], ['tezky', T('těžký')]].filter(([u]) => v.cpu && v.cpu[u]).map(([u, n]) => `<tr><td>${esc(n)}</td>${v.cpu[u].map(x => `<td>${x}</td>`).join('')}</tr>`).join('');
  $('vysledky').innerHTML = (rad ? `<h3>Jeden hráč, dva obrázky</h3><table><tr><th>Počet karet</th><th>Nejlepší čas</th><th>Nejméně tahů</th></tr>${rad}</table>` : '')
    + (cpu ? `<h3>Proti počítači</h3><table><tr><th>Soupeř</th><th>Výhry</th><th>Remízy</th><th>Prohry</th></tr>${cpu}</table>` : '') || '<p>Zatím tu nic není. Výsledky se objeví po první dohrané hře.</p>';
  $('dlgVysledky').showModal();
}
async function smazVysledky() {
  if (!await Dialog.potvrd(T('Vymazat všechny rekordy a výsledky pexesa?'))) return;
  try { Object.keys(localStorage).filter(k => k.startsWith('webapp_hra_memory_') || k === KLIC_VYS).forEach(k => localStorage.removeItem(k)); } catch { /* nic */ }
  Object.keys(rekordy).forEach(k => delete rekordy[k]); $('dlgVysledky').close(); Dialog.info(T('Výsledky vymazány.'));
}

/* ---------- rozehraná hra ---------- */
function ulozHru() {
  if (!h || h.konec || !h.tahy) return;
  pis(KLIC_HRA, { h: { ...h, otocene: [], karty: h.karty.map(k => ({ par: k.par, str: k.str, stav: k.stav === P.OTOCENA ? P.SKRYTA : k.stav, kdo: k.kdo, lic: k.lic.t === 'obr' ? { t: 'obr', k: k.lic.p.k, d: k.lic.d } : k.lic })) }, poc: poc && { uroven: poc.uroven, pamet: poc.pamet }, meta, cas, sloupcu, pomoc });
}
function obnovHru() {
  const z = cti(KLIC_HRA, null); if (!z || !z.h || !Array.isArray(z.h.karty)) return false;
  try {
    const vse = new Map();
    for (const k of z.h.karty) if (k.lic.t === 'obr') {
      if (!vse.has(k.lic.k)) { const s = sada(k.lic.k.split('/')[0]), p = s && s.polozky().find(x => x.k === k.lic.k); if (!p) return false; vse.set(k.lic.k, p); }
      k.lic = { t: 'obr', p: vse.get(k.lic.k), d: k.lic.d };
    }
    h = z.h; if (h.otocene.length || h.konec) return false;
    poc = z.poc; meta = z.meta; cas = z.cas || 0; sloupcu = z.sloupcu; pomoc = !!z.pomoc; bezi = false;
    vykresliStul(); ukazStav(); naRade(); if (!(proti() && h.naTahu === 1)) zprava(T('Pokračujete v rozehrané hře.'));
    return true;
  } catch { h = null; pis(KLIC_HRA, null); return false; }
}
addEventListener('pagehide', ulozHru);

/* ---------- sady: přehled ---------- */
let detail = null;
const nahledObr = u => `<img src="${esc(u)}" alt="" loading="lazy" decoding="async">`;
const nahledPolozky = p => (p.obr ? nahledObr(p.obr) + (p.obr2 ? nahledObr(p.obr2) : '') : `<span data-i18n="ne">${esc(p.a)}</span>`);
function vykresliSady() {
  const ids = [...MALOVANE, ...PRAVIDLA].map(s => s.id), zarazene = new Set(SKUPINY.flatMap(s => s[1]));
  const skup = SKUPINY.map(([n, v], i) => [n, [...v.filter(x => ids.includes(x)), ...(i === SKUPINY.length - 1 ? ids.filter(x => !zarazene.has(x)) : [])]]).filter(s => s[1].length);
  const dlazdice = id => {
    const s = sada(id), vse = s.polozky(P.rng(3)), mam = vse.filter(p => !jeVyrazena(id, p.k)), zv = stav.sady.includes(id), zdroj = mam.length >= 4 ? mam : vse, ctv = zdroj[0] && zdroj[0].obr2 ? zdroj.slice(0, 2).flatMap(p => [p.obr, p.obr2]).map(nahledObr) : zdroj.slice(0, 4).map(nahledPolozky);
    return `<div class="sada${zv ? ' zvolena' : ''}"><button class="obal" data-detail="${esc(id)}" data-i18n="ne"><span class="ctver">${[0, 1, 2, 3].map(i => ctv[i] || '<span></span>').join('')}</span><span class="nazev">${esc(s.emoji + ' ' + s.nazev)}</span></button>
      <div class="paticka"><label class="zaskrt"><input type="checkbox" data-sada="${esc(id)}"${zv ? ' checked' : ''}> ${esc(T('Hrát'))}</label><span data-i18n="ne">${esc(T('Dvojic: {n}', { n: mam.length === vse.length ? vse.length : mam.length + '/' + vse.length }))}</span></div></div>`;
  };
  $('sady').innerHTML = skup.map(([n, v]) => `<h3>${esc(T(n))}</h3>` + v.map(dlazdice).join('')).join('') + '<h3>Moje sady</h3>' + vlastni.map(s => dlazdice(s.id)).join('') + `<div class="sada nova"><button class="obal" data-prikaz="novaSada"><b>➕ Vlastní sada</b><span>Z rodinných fotek nebo ze slovíček</span></button></div>
    <div class="sada nova"><button class="obal" data-prikaz="nacistSadu"><b>📂 Načíst sadu</b><span>Ze souboru z jiného zařízení</span></button></div>`;
}
function prepniSadu(id, ano) {
  const m = new Set(stav.sady); ano ? m.add(id) : m.delete(id);
  if (!m.size) { Dialog.info(T('Aspoň jedna sada musí zůstat vybraná.')); vykresliSady(); return; }
  stav.sady = [...m]; zmenaSad();
}
function zmenaSad() { uloz(); popisHry(); if (stav.rezim === 'sady' && !detail) vykresliSady(); if (cerstvy()) pripravNovou = true; if (U.tiskZmena) U.tiskZmena(); }
const cerstvy = () => !h || h.konec || (!h.tahy && !h.otocene.length);
let pripravNovou = false;   // stůl bez jediného tahu (nebo dohraný) se po změně nastavení rozdá znovu, jakmile se k němu hráč vrátí

/* ---------- sady: detail ---------- */
function otevriDetail(id) {
  const s = sada(id); detail = s ? id : null; $('sadyPrehled').hidden = !!detail; $('sadaDetail').hidden = !detail;
  if (!detail) { vykresliSady(); return; }
  const vl = s.druh === 'vlastni', vse = s.polozky(P.rng(3)), chyby = vl ? P.zTextu(s.zdroj.text).chybne : [];
  const d = $('sadaDetail'), poz = $('rezSady').scrollTop;
  d.innerHTML = `<div class="pas"><button class="tl velke" data-prikaz="zpetSady">◀ Všechny sady</button>${vl ? `<input type="text" id="sadaNazev" maxlength="60" style="flex:0 1 280px" aria-label="Název sady">` : `<h2 data-i18n="ne">${esc(s.emoji + ' ' + s.nazev)}</h2>`}
      <button class="tl hlavni-tl velke" data-prikaz="hrajSadu">🎮 Hrát s touto sadou</button><button class="tl velke" data-prikaz="tiskniSadu">🖨 Vytisknout</button>
      ${vl ? `<button class="tl velke" data-prikaz="ulozitSadu">💾 Uložit do souboru</button><button class="tl velke nebezpecne" data-prikaz="smazSadu">🗑 Smazat sadu</button>` : s.druh === 'malovana' ? '<button class="tl" data-prikaz="vsechny">Zaškrtnout vše</button><button class="tl" data-prikaz="zadne">Odškrtnout vše</button>' : ''}</div>
    ${vl ? `<label class="zona" id="zona"><b>📷 Přidat fotky</b><span>Klepněte a vyberte, nebo je sem přetáhněte. Nikam se neodesílají.</span><input type="file" id="soubory" accept="image/*" multiple></label>` : s.druh === 'pravidlo' ? '<p class="napoveda" style="margin-bottom:12px">Dvojice se losují znovu pro každou hru i tisk, toto je ukázka.</p>' : ''}
    <div class="obrazky">${vse.map((p, i) => `<div class="obr${jeVyrazena(id, p.k) ? ' vyrazen' : ''}" data-k="${esc(p.k)}"><button class="nahl${p.obr2 ? ' dva' : ''}" data-obr="${i}" data-i18n="ne" aria-label="${esc(jmenoPolozky(p) || T('obrázek {n}', { n: i + 1 }))}">${p.obr ? nahledPolozky(p) : `${esc(p.a)}<small>${esc(p.b)}</small>`}</button>
      ${p.foto ? `<div class="rohy"><button data-vyrez="${esc(p.foto)}" title="Upravit výřez" aria-label="Upravit výřez">✂️</button><button data-smazfoto="${esc(p.foto)}" title="Odebrat fotku" aria-label="Odebrat fotku">✕</button></div><div class="dole"><input type="text" maxlength="40" data-jmenofoto="${esc(p.foto)}" value="${esc(p.cs)}" placeholder="Název" aria-label="Název fotky" data-i18n="ne"></div>`
      : s.druh === 'malovana' ? `<div class="dole"><label data-i18n="ne"><input type="checkbox" data-polozka="${esc(p.k)}"${jeVyrazena(id, p.k) ? '' : ' checked'}> ${esc(jmenoPolozky(p))}</label></div>` : ''}</div>`).join('')}</div>
    ${vl ? `<div class="textove"><label class="pole" for="sadaText"><span>Dvojice slov: jeden řádek = jedna dvojice, mezi slovy rovnítko</span></label><textarea id="sadaText" spellcheck="false" placeholder="${jazyk() === 'cs' ? 'pes = dog' : 'dog = Hund'}"></textarea>
      <div class="hlaska chyba" id="textChyby"${chyby.length ? '' : ' hidden'}>${esc(T('Řádky, které nejsou dvojice nebo opakují slovo: {r}', { r: chyby.join(', ') }))}</div><div><button class="tl" data-prikaz="textOk">Použít slova</button></div></div>` : ''}`;
  if (vl) {
    $('sadaNazev').value = s.zdroj.nazev; $('sadaText').value = s.zdroj.text || ''; const z = $('zona');
    for (const u of ['dragenter', 'dragover']) z.addEventListener(u, e => { e.preventDefault(); z.classList.add('nad'); });
    for (const u of ['dragleave', 'drop']) z.addEventListener(u, e => { e.preventDefault(); z.classList.remove('nad'); });
    z.addEventListener('drop', e => pridejFotky([...e.dataTransfer.files]));
  }
  $('rezSady').scrollTop = poz;
}
function vyradit(id, k, ven) { const m = new Set(stav.vyrazene[id] || []); ven ? m.add(k) : m.delete(k); if (m.size) stav.vyrazene[id] = [...m]; else delete stav.vyrazene[id]; }
let obrI = 0;
function ukazObr(i) {
  const v = sada(detail).polozky(P.rng(3)); obrI = (i + v.length) % v.length; const p = v[obrI];
  $('obrNazev').textContent = p.obr ? [jmenoPolozky(p), ciziJmeno(p)].filter(Boolean).join(' · ') || T('obrázek {n}', { n: obrI + 1 }) : jmenoPolozky(p);
  $('obrTelo').className = p.obr2 ? 'dva' : ''; $('obrTelo').innerHTML = p.obr ? nahledPolozky(p) : ''; if (!$('dlgObr').open) $('dlgObr').showModal();
}

/* ---------- vlastní sady ---------- */
const mojeSada = () => vlastni.find(s => s.id === detail);
async function novaSada() {
  const n = await Dialog.zeptej(T('Název nové sady'), T('Naše fotky')); if (!n || !n.trim()) return;
  const s = { id: 'v' + Date.now().toString(36), nazev: n.trim().slice(0, 60), fotky: [], text: '' };
  if (!await ulozSadu(s)) return; vlastni.push(s); stav.sady = [s.id]; zmenaSad(); otevriDetail(s.id);
}
const naBlob = (c, q) => new Promise(r => c.toBlob(b => (b ? r(b) : c.toBlob(r, 'image/png')), 'image/webp', q || .88));
async function platnoZ(blob) { const u = URL.createObjectURL(blob), i = new Image(); i.src = u; try { await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } }
/* výřez: x, y = střed ve zlomcích fotky, z = přiblížení (1 = celá kratší strana) */
function kresliVyrez(c, img, v, w) {
  const a = Math.min(img.naturalWidth, img.naturalHeight) / v.z, mx = a / 2 / img.naturalWidth, my = a / 2 / img.naturalHeight;
  v.x = Math.min(1 - mx, Math.max(mx, v.x)); v.y = Math.min(1 - my, Math.max(my, v.y));
  c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, w, w); c.drawImage(img, v.x * img.naturalWidth - a / 2, v.y * img.naturalHeight - a / 2, a, a, 0, 0, w, w);
}
async function pridejFotky(soubory) {
  const s = mojeSada(); if (!s || !soubory.length) return 0; let n = 0, spatne = 0, nad = 0;
  for (const f of soubory) {
    if (s.fotky.length >= MAX_OBRAZKU) { nad++; continue; }
    try {
      const i = await platnoZ(f), m = Math.min(1, ZDROJ / Math.min(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * m); c.height = Math.round(i.naturalHeight * m);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); const zdroj = await naBlob(c), vyrez = { x: .5, y: .5, z: 1 };
      const o = document.createElement('canvas'); o.width = o.height = OBR; kresliVyrez(o.getContext('2d'), i, vyrez, OBR);
      s.fotky.push({ id: 'f' + Date.now().toString(36) + n, nazev: f.name.replace(/\.[^.]+$/, '').replace(/^(img|dsc|pxl|p)?[-_ \d]+.*$/i, '').replace(/_/g, ' ').slice(0, 40), obr: await naBlob(o), zdroj, vyrez }); n++;
    } catch { spatne++; }
  }
  if (n) { await ulozSadu(s); zmenaSad(); otevriDetail(s.id); }
  if (nad) Dialog.chyba(T('Do jedné sady se vejde nejvýš {n} fotek.', { n: MAX_OBRAZKU })); else if (spatne) Dialog.chyba(T('Některé soubory nejsou obrázky, které prohlížeč umí otevřít: {n}', { n: spatne }));
  return n;
}
let vyr = null;
async function otevriVyrez(fid) {
  const f = mojeSada().fotky.find(x => x.id === fid), img = await platnoZ(f.zdroj); vyr = { f, img, v: { ...f.vyrez } };
  $('vyrezZoom').value = vyr.v.z; $('dlgVyrez').showModal(); vyrezKresli();
}
const vyrezKresli = () => kresliVyrez($('vyrezPlatno').getContext('2d'), vyr.img, vyr.v, OBR);
function vyrezPosun(dx, dy) { const a = Math.min(vyr.img.naturalWidth, vyr.img.naturalHeight) / vyr.v.z; vyr.v.x -= dx * a / vyr.img.naturalWidth; vyr.v.y -= dy * a / vyr.img.naturalHeight; vyrezKresli(); }
{ const c = $('vyrezPlatno'); let t = null;
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); t = [e.clientX, e.clientY]; });
  c.addEventListener('pointermove', e => { if (!t) return; const w = c.getBoundingClientRect().width; vyrezPosun((e.clientX - t[0]) / w, (e.clientY - t[1]) / w); t = [e.clientX, e.clientY]; });
  for (const u of ['pointerup', 'pointercancel']) c.addEventListener(u, () => { t = null; });
  c.addEventListener('wheel', e => { e.preventDefault(); vyr.v.z = Math.min(5, Math.max(1, vyr.v.z * Math.exp(-e.deltaY / 600))); $('vyrezZoom').value = vyr.v.z; vyrezKresli(); }, { passive: false });
  c.addEventListener('keydown', e => { const s = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, -.03], ArrowDown: [0, .03] }[e.key]; if (s) { e.preventDefault(); vyrezPosun(-s[0], -s[1]); } });
  $('vyrezZoom').addEventListener('input', e => { vyr.v.z = +e.target.value; vyrezKresli(); }); }
async function vyrezOk() { vyr.f.vyrez = vyr.v; vyr.f.obr = await naBlob($('vyrezPlatno')); await ulozSadu(mojeSada()); $('dlgVyrez').close(); zmenaSad(); otevriDetail(detail); }
const naData = b => new Promise((ok, ne) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ne; r.readAsDataURL(b); });
function stahni(blob, jmeno) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = jmeno; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
const doJmena = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pexeso';
async function exportSady() {
  const s = mojeSada(), v = { pexeso: 1, nazev: s.nazev, text: s.text, fotky: await Promise.all(s.fotky.map(async f => ({ nazev: f.nazev, vyrez: f.vyrez, obr: await naData(f.obr), zdroj: await naData(f.zdroj) }))) };
  stahni(new Blob([JSON.stringify(v)], { type: 'application/json' }), 'pexeso-' + doJmena(s.nazev) + '.json');
}
async function importSady(soubor) {
  try {
    const v = JSON.parse(await soubor.text()); if (v.pexeso !== 1 || !Array.isArray(v.fotky)) throw 0;
    const obr = async d => { if (!/^data:image\/(webp|png|jpeg);base64,/.test(d)) throw 0; const b = await (await fetch(d)).blob(); await platnoZ(b); return b; }, fotky = [], id = 'v' + Date.now().toString(36);
    for (const [i, f] of v.fotky.slice(0, MAX_OBRAZKU).entries()) { const z = f.vyrez || {}; fotky.push({ id: 'f' + i, nazev: String(f.nazev || '').slice(0, 40), vyrez: { x: +z.x || .5, y: +z.y || .5, z: Math.min(5, Math.max(1, +z.z || 1)) }, obr: await obr(f.obr), zdroj: await obr(f.zdroj) }); }
    const s = { id, nazev: String(v.nazev || T('Načtená sada')).slice(0, 60), text: String(v.text || '').slice(0, 20000), fotky };
    if (!await ulozSadu(s)) return false; vlastni.push(s); stav.sady = [id]; zmenaSad(); otevriDetail(id); return true;
  } catch { Dialog.chyba(T('Tohle není soubor se sadou pexesa.')); return false; }
}
async function smazSadu() {
  const s = mojeSada(); if (!await Dialog.potvrd(T('Smazat sadu „{nazev}“ i s obrázky?', { nazev: s.nazev }))) return;
  try { await DB.smaz(s.id); } catch { Dialog.chyba(T('Sadu se nepodařilo smazat.')); return; }
  vlastni = vlastni.filter(x => x !== s); delete stav.vyrazene[s.id]; stav.sady = stav.sady.filter(x => x !== s.id); if (!stav.sady.length) stav.sady = ['vlaky'];
  detail = null; zmenaSad(); otevriDetail(null);
}
async function textOk() { const s = mojeSada(); s.text = $('sadaText').value.slice(0, 20000); await ulozSadu(s); zmenaSad(); otevriDetail(s.id); }
function vyberSoubor(accept, f) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => i.files[0] && f(i.files[0]); i.click(); }

/* ---------- lišta, nabídky, režimy ---------- */
function rezim(r) {
  stav.rezim = r; uloz();
  for (const [k, id] of [['hra', 'rezHra'], ['sady', 'rezSady'], ['tisk', 'rezTisk']]) $(id).hidden = k !== r;
  document.querySelectorAll('.lista [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === r)));
  if (r === 'sady') otevriDetail(detail); if (r === 'tisk' && U.tiskZmena) U.tiskZmena(); if (r === 'hra') srovnejStul();
}
function popisHry() {
  const k = { 1: '1 hráč', 2: '2 hráči', 3: '3 hráči', 4: '4 hráči', lehky: 'počítač', stredni: 'počítač', tezky: 'počítač' }[stav.hraci];
  $('popisHry').textContent = T('{n} karet', { n: stav.karet }) + ' · ' + T(k);
}
function jmena() {
  const n = P.UROVNE[stav.hraci] ? 1 : +stav.hraci; $('jmenaObal').hidden = n === 1 && !P.UROVNE[stav.hraci];
  $('jmena').innerHTML = Array.from({ length: n }, (_, i) => `<input type="text" maxlength="20" data-jmeno="${i}" value="${esc(stav.jmena[i] || '')}" placeholder="${esc(T('Hráč {n}', { n: i + 1 }))}" aria-label="${esc(T('Jméno hráče {n}', { n: i + 1 }))}" autocomplete="off" data-i18n="ne">`).join('');
}
function doFormulare() {
  document.querySelectorAll('[data-s]').forEach(e => { if (e.type === 'checkbox') e.checked = stav[e.dataset.s]; else e.value = String(stav[e.dataset.s]); });
  popisHry(); jmena(); $('tlZvuk').textContent = stav.zvuk ? '🔊' : '🔇'; $('tlZvuk').setAttribute('aria-pressed', String(stav.zvuk));
}
function vykresliRuby() {
  const N = { kosoctverce: 'Kosočtverce', puntiky: 'Puntíky', vlnky: 'Vlnky', hvezdy: 'Hvězdy', paprsky: 'Paprsky', prosty: 'Prostý' };
  $('ruby').innerHTML = RUBY.map(r => `<button type="button" data-rub="${r}" title="${N[r]}" aria-label="${N[r]}" aria-pressed="${r === stav.rub}" style="background-image:url(${rubObrazek(92, r, rubBarva(), rubZnak()).toDataURL()})"></button>`).join('');
}
function zavriNabidky() {
  document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (pripravNovou && cerstvy() && stav.rezim === 'hra') { pripravNovou = false; nova(); }
}
document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
  e.stopPropagation(); const n = $(b.dataset.nabidka), bylo = !n.hidden; zavriNabidky(); if (bylo) return;
  if (n.id === 'nabVzhled') vykresliRuby(); n.hidden = false; b.setAttribute('aria-expanded', 'true');
  const r = b.getBoundingClientRect(); n.style.top = r.bottom + 4 + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
}));
const hrajeSe = () => h && !h.konec && h.tahy > 0;
async function novaSPotvrzenim() { zavriNabidky(); if (hrajeSe() && !await Dialog.potvrd(T('Ukončit rozehranou hru a rozdat novou?'))) return; pripravNovou = false; nova(); }
const PRIKAZY = {
  nova: novaSPotvrzenim, ukaz: ukazVse, vysledky, smazVysledky, napoveda: () => $('dlgNapoveda').showModal(),
  zvuk() { stav.zvuk = !stav.zvuk; uloz(); doFormulare(); if (stav.zvuk) ZVUK.shoda(); },
  cela() { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => Dialog.info(T('Prohlížeč celou obrazovku nepovolil.'))); else Dialog.info(T('Prohlížeč celou obrazovku nepovolil.')); },
  jinaSada() { $('dlgKonec').close(); detail = null; rezim('sady'); },
  zpetSady() { detail = null; otevriDetail(null); }, hrajSadu() { stav.sady = [detail]; zmenaSad(); novaSPotvrzenim(); }, tiskniSadu() { stav.sady = [detail]; zmenaSad(); rezim('tisk'); },
  vsechny() { delete stav.vyrazene[detail]; zmenaSad(); otevriDetail(detail); }, zadne() { stav.vyrazene[detail] = sada(detail).polozky().map(p => p.k); zmenaSad(); otevriDetail(detail); },
  novaSada, smazSadu, textOk, vyrezOk, ulozitSadu: exportSady, nacistSadu: () => vyberSoubor('.json,application/json', importSady),
  obrPred: () => ukazObr(obrI - 1), obrDalsi: () => ukazObr(obrI + 1),
};
document.addEventListener('click', e => {
  const c = e.target.closest ? e.target : null; if (!c) return; let b;
  if ((b = c.closest('.karta'))) { zavriNabidky(); klik(+b.dataset.i); return; }
  if ((b = c.closest('[data-zavri]'))) { b.closest('dialog').close(); return; }
  if ((b = c.closest('[data-rezim]'))) { if (b.dataset.rezim === 'sady' && stav.rezim === 'sady') detail = null; rezim(b.dataset.rezim); zavriNabidky(); return; }
  if ((b = c.closest('[data-prikaz]'))) { e.preventDefault(); const f = PRIKAZY[b.dataset.prikaz]; if (f) f(); return; }
  if ((b = c.closest('[data-rub]'))) { stav.rub = b.dataset.rub; uloz(); vykresliRuby(); rubStyl(); if (U.tiskZmena) U.tiskZmena(); return; }
  if ((b = c.closest('[data-detail]'))) { $('rezSady').scrollTop = 0; otevriDetail(b.dataset.detail); return; }
  if ((b = c.closest('[data-obr]'))) { ukazObr(+b.dataset.obr); return; }
  if ((b = c.closest('[data-vyrez]'))) { otevriVyrez(b.dataset.vyrez); return; }
  if ((b = c.closest('[data-smazfoto]'))) { const s = mojeSada(); s.fotky = s.fotky.filter(f => f.id !== b.dataset.smazfoto); ulozSadu(s); zmenaSad(); otevriDetail(s.id); return; }
  if (!c.closest('.nabidka')) zavriNabidky();
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.s) {
    stav[d.s] = t.type === 'checkbox' ? t.checked : 'cislo' in d ? +t.value : t.value; uloz(); popisHry();
    if (d.s === 'hraci') jmena(); if (d.s === 'rubBarva') { vykresliRuby(); rubStyl(); if (U.tiskZmena) U.tiskZmena(); }
    if (['karet', 'hraci', 'typ', 'nahled'].includes(d.s) && cerstvy()) pripravNovou = true;
  } else if (d.sada) prepniSadu(d.sada, t.checked);
  else if (d.polozka) { vyradit(detail, d.polozka, !t.checked); t.closest('.obr').classList.toggle('vyrazen', !t.checked); zmenaSad(); }
  else if (d.jmenofoto) { const s = mojeSada(); s.fotky.find(f => f.id === d.jmenofoto).nazev = t.value.trim(); ulozSadu(s); zmenaSad(); }
  else if (t.id === 'soubory') { const f = [...t.files]; t.value = ''; pridejFotky(f); }
  else if (t.id === 'sadaNazev') { const s = mojeSada(); s.nazev = t.value.trim() || s.nazev; t.value = s.nazev; ulozSadu(s); zmenaSad(); }
});
document.addEventListener('input', e => { const i = e.target.dataset.jmeno; if (i !== undefined) { stav.jmena[i] = e.target.value.trim(); uloz(); if (h && h.hracu > 1) { meta.jmena[i] = stav.jmena[i]; ukazStav(); } } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { zavriNabidky(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); PRIKAZY.tisk(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,select,textarea')) return;
  if ($('dlgObr').open && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { ukazObr(obrI + (e.key === 'ArrowLeft' ? -1 : 1)); return; }
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'F1') { e.preventDefault(); PRIKAZY.napoveda(); return; }
  if (e.key.toLowerCase() === 'n') { novaSPotvrzenim(); return; } if (e.key.toLowerCase() === 'f') { PRIKAZY.cela(); return; }
  const krok = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -sloupcu, ArrowDown: sloupcu }[e.key];
  if (krok && stav.rezim === 'hra' && h) {
    const a = document.activeElement.closest('.karta'), i = a ? +a.dataset.i : -1, j = a ? i + krok : 0;
    if (j >= 0 && j < h.karty.length && !(a && Math.abs(krok) === 1 && Math.floor(i / sloupcu) !== Math.floor(j / sloupcu))) { if (a) a.tabIndex = -1; el(j).tabIndex = 0; el(j).focus(); }
    e.preventDefault();
  }
});
new ResizeObserver(srovnejStul).observe($('plocha'));
addEventListener('resize', () => { if (!document.activeElement.closest('.nabidka')) zavriNabidky(); });

/* ---------- start ---------- */
const U = window.PEX = { stav, T, esc, jazyk, zvolene, povolene, nazevSad, kresliRub, rubBarva, rubZnak, mer, stahni, doJmena, uloz, PISMO, PRIKAZY, rezim,
  hra: () => h, nova, klik, otevriDetail, pridejFotky, importSady, sada, rekordy, konec: () => konec(), cekam: () => cekam || odkryto, cas: () => cas };
$('volKaret').innerHTML = P.VELIKOSTI.map(n => `<option value="${n}">${n}</option>`).join('');
if (jazyk() !== 'cs') for (const o of document.querySelectorAll('option[value="cizi"]')) o.textContent = T('Obrázek a český název');
doFormulare();
U.start = async () => {
  try { vlastni = await Promise.race([DB.vse(), new Promise((_, ne) => setTimeout(ne, 2500))]); } catch { vlastni = []; }
  const r = stav.rezim; popisHry(); rezim('hra');
  if (!obnovHru()) { const z = stav.rezim; await nova(); stav.rezim = z; }
  if (r !== 'hra') rezim(r); U.pripraveno = true;
};
})();
