/* Rybníček s koi – ovládání, hejno, lekníny, žába, počasí a zvuk. */
(function () {
'use strict';
const $ = id => document.getElementById(id), K = KOI_RYBY, B = KOI_BREH, { Voda, DOBY } = KOI_VODA, { el, clamp, rnd, hlaska } = RELAX, Z = RELAX.zvuk, KLIC = 'webapp_koi', MAX = 18, TAU = Math.PI * 2;
const cv = $('gl'), vrch = $('vrch'), g = vrch.getContext('2d');
const OBDOBI = { jaro: '🌸 Jaro', leto: '🌿 Léto', podzim: '🍁 Podzim', zima: '❄️ Zima' }, JMENA = ['Haru', 'Momo', 'Kin', 'Sora', 'Yuki', 'Aki', 'Taro', 'Hana', 'Kuro', 'Mizu', 'Nami', 'Riku', 'Suzu', 'Tora', 'Umi', 'Ren', 'Koko', 'Beni'];
const mesic = new Date().getMonth(), hodina = new Date().getHours();
let S = { verze: 1, ryby: [], listy: [], nalezeno: [], snedeno: 0, seed: 3, doba: hodina < 6 || hodina > 20 ? 'noc' : hodina < 9 ? 'rano' : hodina > 17 ? 'vecer' : 'den', obdobi: mesic < 2 || mesic === 11 ? 'zima' : mesic < 5 ? 'jaro' : mesic < 8 ? 'leto' : 'podzim', dest: false, ruka: 'voda' };
let W = 1, H = 1, dpr = 1, w = 1600, h = 1000, voda, dist = () => 100, dMapa = null, ryby = [], krmivo = [], platky = [], lampy = [], tex = {}, plamen = 1, hotovo = false, zaba = null, vazka = null, svetlusky = [], casT = 0;

/* ---------- uložení ---------- */
function nacti() { try { const u = JSON.parse(localStorage.getItem(KLIC) || 'null'); if (u && Array.isArray(u.ryby)) { Object.assign(S, u); S.ryby = u.ryby.filter(r => K.DRUHY[r.druh] && r.cm > 5 && r.cm < 120).slice(0, MAX); } } catch { /* nevadí */ } if (!DOBY[S.doba]) S.doba = 'den'; if (!OBDOBI[S.obdobi]) S.obdobi = 'leto'; if (!Array.isArray(S.listy)) S.listy = []; if (!Array.isArray(S.nalezeno)) S.nalezeno = []; }
let ulozCas = 0; function uloz(hned) { clearTimeout(ulozCas); const f = () => { try { localStorage.setItem(KLIC, JSON.stringify(S)); } catch { /* nevadí */ } }; if (hned) f(); else ulozCas = setTimeout(f, 800); }
addEventListener('pagehide', () => uloz(true));
function novaRyba(druh, cm) { const d = { id: Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), druh, seed: 1 + Math.floor(Math.random() * 9000), cm: cm || rnd(24, 38), jmeno: JMENA.filter(j => !S.ryby.some(r => r.jmeno === j))[Math.floor(Math.random() * Math.max(1, JMENA.length - S.ryby.length))] || 'Koi', od: Date.now() }; S.ryby.push(d); if (!S.nalezeno.includes(druh)) S.nalezeno.push(druh); return d; }
function zacatek() { K.PRVNI.forEach((d, i) => novaRyba(d, 28 + i * 6 + rnd(0, 4))); S.listy = [[.24, .3, 150, 'list'], [.31, .4, 118, 'list'], [.2, .43, 96, 'list'], [.265, .345, 84, 'kvet', 'ruzova'], [.77, .7, 160, 'list'], [.69, .78, 112, 'list'], [.79, .57, 92, 'list'], [.735, .735, 78, 'kvet', 'bila'], [.63, .22, 104, 'list']].map(([x, y, v, t, b], i) => ({ x, y, v, t, b, uhel: i * 1.7, s: i })); }

/* ---------- rybníček podle velikosti okna ---------- */
function postavSvet() {
  if (!voda || !voda.ok || W < 40 || H < 40) return; const pom = W / H, plocha = Math.min(1600 * 1000, Math.max(620 * 900, W * H * 1.25)); const pw = w, ph = h; w = Math.round(Math.sqrt(plocha * pom)); h = Math.round(w / pom);
  const f = B.tvarVody(w, h, S.seed); dMapa = B.mapaVzdalenosti(w, h, f); const m = dMapa; dist = (x, y) => { const X = clamp(x / w * m.w - .5, 0, m.w - 1.001), Y = clamp(y / h * m.h - .5, 0, m.h - 1.001), i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, k = j * m.w + i; return (m.d[k] * (1 - u) + m.d[k + 1] * u) * (1 - v) + (m.d[k + m.w] * (1 - u) + m.d[k + m.w + 1] * u) * v; };
  const b = B.postav(w, h, f, S.seed, S.obdobi); lampy = b.lampy; voda.svet(w, h, dMapa, b.platno);
  if (hotovo) for (const r of ryby) { const nx = r.x / pw * w, ny = r.y / ph * h; for (const p of r.patr) { p.x += nx - r.x; p.y += ny - r.y; } r.x = nx; r.y = ny; if (dist(r.x, r.y) < 30) { r.x = w / 2 + rnd(-60, 60); r.y = h / 2 + rnd(-60, 60); r.patr.forEach((p, i) => { p.x = r.x - Math.cos(r.uhel) * i * 5; p.y = r.y - Math.sin(r.uhel) * i * 5; }); } }
  krmivo = []; platky = []; const n = S.obdobi === 'podzim' ? 16 : S.obdobi === 'jaro' ? 26 : 0; for (let i = 0; i < n; i++) platky.push(novyPlatek(true)); if (S.obdobi === 'zima') zaba = null; else if (!zaba) zaba = { k: -1, x: 0, y: 0, uhel: 0, skok: 0, dalsi: 20 }; usadZabu(); vazka = S.obdobi === 'leto' ? { x: w * .3, y: h * .3, cx: w * .5, cy: h * .4, uhel: 0, sed: 0 } : null;
  svetlusky = Array.from({ length: S.obdobi === 'leto' ? 16 : 0 }, () => ({ x: rnd(0, w), y: rnd(0, h), f: rnd(0, 6), q: rnd(.7, 1.3) }));
}
function textury() { for (const r of S.ryby) texturaRyby(r); }
function texturaRyby(d) { const k = 'r' + d.id; if (!tex[k]) { const t = K.kresba(d.druh, d.seed); tex[k] = { t: voda.textura(t.w, t.h, t.data, { mip: true }), p: null, kresba: t }; const p = K.ploutev(t.zaklad[0] + t.zaklad[1] < 120 ? [70, 70, 80] : t.zaklad); tex[k].p = voda.textura(p.w, p.h, p.data, { mip: true }); } return tex[k]; }
const obrTex = (k, f) => tex[k] || (tex[k] = voda.textura(0, 0, null, { obraz: f(), mip: true }));
const texListu = l => l.t === 'kvet' ? obrTex('kv' + l.b, () => B.kvet(l.b)) : obrTex('li' + (l.s % 6) + (S.obdobi === 'podzim' ? 'p' : ''), () => B.list(l.s % 6, S.obdobi === 'podzim'));

/* ---------- lístky na hladině ---------- */
function novyPlatek(hned) { let x, y, i = 0; do { x = rnd(0, w); y = rnd(0, h); } while (dist(x, y) < 30 && i++ < 20); return { x, y, uhel: rnd(0, TAU), v: S.obdobi === 'podzim' ? rnd(26, 38) : rnd(13, 19), i: Math.floor(rnd(0, 4)), vx: 0, vy: 0, a: hned ? 1 : 0, zije: rnd(60, 160), pad: hned ? 0 : 1 }; }
function tikPlatku(dt, t) { for (let i = platky.length - 1; i >= 0; i--) { const p = platky[i]; p.zije -= dt; p.a = p.zije < 4 ? Math.max(0, p.zije / 4) : Math.min(1, p.a + dt * .8); if (p.pad > 0) { p.pad -= dt * .5; if (p.pad <= 0) voda.kapni(p.x, p.y, .25, 1); continue; } const [sx, sy] = voda.sklon(p.x, p.y); p.vx += (-sx * 50 + 3 * Math.sin(t * .1 + p.i) - p.vx * .8) * dt; p.vy += (-sy * 50 + 2 * Math.cos(t * .13 + p.i) - p.vy * .8) * dt; const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt; if (dist(nx, ny) > 12) { p.x = nx; p.y = ny; } else { p.vx *= -.3; p.vy *= -.3; } p.uhel += dt * .12 * Math.sin(t * .2 + p.x); if (p.zije <= 0) platky[i] = novyPlatek(); } }

/* ---------- žába a vážka ---------- */
const listyVeSvete = () => S.listy.map(l => ({ l, x: l.x * w, y: l.y * h, r: l.v * mer() / 2 })), mer = () => clamp(Math.min(w, h) / 1000, .62, 1);
function usadZabu(k) { if (!zaba) return; const L = listyVeSvete().filter(q => q.l.t === 'list' && q.r > 36); if (!L.length) { zaba.k = null; return; } const q = k || L[Math.floor(Math.random() * L.length)]; zaba.k = q.l; zaba.x = q.x; zaba.y = q.y; zaba.skok = 0; }
function skokZaby() { if (!zaba || zaba.skok > 0) return; const L = listyVeSvete().filter(q => q.l.t === 'list' && q.r > 36 && q.l !== zaba.k); const c = L.length ? L[Math.floor(Math.random() * L.length)] : null; if (!c) { Z.ton('fletna', 150, { hlas: .3, delka: .3 }); return; } zaba.od = { x: zaba.x, y: zaba.y }; zaba.kam = c; zaba.skok = 1; zaba.uhel = Math.atan2(c.y - zaba.y, c.x - zaba.x); voda.kapni(zaba.x, zaba.y, 1.4, 4); kvak(); }
function kvak() { const pan = (zaba.x / w - .5) * 1.4; for (let i = 0; i < 2; i++) { Z.sum({ f: 420, f2: 260, q: 7, delka: .16, hlas: .5, pan, za: i * .2 }); Z.ton('marimba', 130, { hlas: .22, pan, delka: .5, za: i * .2 }); } }
function tikZvirat(dt, t) {
  if (zaba && zaba.k) { if (zaba.skok > 0) { zaba.skok -= dt * 1.7; const u = 1 - Math.max(0, zaba.skok); zaba.x = K.mix(zaba.od.x, zaba.kam.x, u); zaba.y = K.mix(zaba.od.y, zaba.kam.y, u); if (zaba.skok <= 0) { usadZabu(zaba.kam); voda.kapni(zaba.x, zaba.y, 1.8, 5); Z.plac({ hlas: .12, pan: (zaba.x / w - .5) * 1.4 }); } } else { zaba.x = zaba.k.x * w; zaba.y = zaba.k.y * h; if ((zaba.dalsi -= dt) < 0) { zaba.dalsi = rnd(25, 70); Math.random() < .5 ? skokZaby() : kvak(); } } }
  if (vazka) { const v = vazka; if (v.sed > 0) v.sed -= dt; else { const dx = v.cx - v.x, dy = v.cy - v.y, d = Math.hypot(dx, dy); if (d < 12) { if (Math.random() < .5) v.sed = rnd(2, 7); let i = 0; do { v.cx = rnd(.1, .9) * w; v.cy = rnd(.1, .9) * h; } while (Math.hypot(v.cx - v.x, v.cy - v.y) < 160 && i++ < 9); } else { const k = Math.min(d * 2.6, 330); v.x += dx / d * k * dt; v.y += dy / d * k * dt; let u = Math.atan2(dy, dx) - v.uhel; u = ((u + Math.PI) % TAU + TAU) % TAU - Math.PI; v.uhel += u * Math.min(1, dt * 7); } } }
}

/* ---------- krmení, dotek ---------- */
let prst = null, sype = 0;
function nasyp(x, y, n = 1) { for (let i = 0; i < n && krmivo.length < 60; i++) { const X = x + rnd(-16, 16) * (n > 1 ? 1.6 : 1), Y = y + rnd(-16, 16) * (n > 1 ? 1.6 : 1); if (dist(X, Y) < 16) continue; krmivo.push({ x: X, y: Y, a: 1, zije: 45 }); voda.kapni(X, Y, .5, 1); Z.kapka({ hlas: .05, f: rnd(700, 1400), pan: (X / w - .5) * 1.4, za: i * .04 }); } }
function snedl(r, k) { const i = krmivo.indexOf(k); if (i < 0) return; krmivo.splice(i, 1); voda.kapni(k.x, k.y, 1.1, 2); Z.kapka({ f: 240 + 9000 / r.L, hlas: .13, pan: (k.x / w - .5) * 1.4 }); r.d.cm += K.vyrostla(r.d.cm); S.snedeno++; if (S.snedeno % 40 === 0) prekvapeni(); uloz(); }
function prekvapeni() { const nove = K.PORADI.filter(d => !S.nalezeno.includes(d)); if (S.ryby.length >= MAX) { if (nove.length) { S.nalezeno.push(nove[0]); obnovPocet(); karta(null, nove[0], 'Zastavil se u kraje a zase odplul. V rybníčku už je plno.'); } return; } const druh = nove.length ? nove[Math.floor(Math.random() * nove.length)] : K.PORADI[Math.floor(Math.random() * K.PORADI.length)]; const d = novaRyba(druh, rnd(20, 30)); vpust(d, true); obnovPocet(); karta(d, druh, nove.length ? 'Do rybníčku připlul nový koi.' : 'Hejno se rozrostlo.'); [0, 2, 4, 7].forEach((n, i) => Z.ton('harfa', Z.stupen('pentaDur', 60, n), { hlas: .3, za: i * .16 })); uloz(true); }
function vpust(d, zKraje) { let x = w / 2, y = h / 2, u = rnd(0, TAU); for (let i = 0; i < 60; i++) { x = rnd(.12, .88) * w; y = rnd(.12, .88) * h; const v = dist(x, y); if (zKraje ? v > 40 && v < 90 : v > 90) break; } if (zKraje) u = Math.atan2(h / 2 - y, w / 2 - x); texturaRyby(d); ryby.push(new K.Ryba(d, x, y, u)); }
const misto = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * w, y: (e.clientY - r.top) / r.height * h }; };
let tazeny = null, posledni = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!hotovo || e.button > 0) return; try { cv.setPointerCapture(e.pointerId); } catch { /* syntetická událost */ } cv.focus({ preventScroll: true }); const p = misto(e); posledni = p;
  if (zaba && zaba.k && Math.hypot(p.x - zaba.x, p.y - zaba.y) < 40 * mer()) { skokZaby(); return; }
  if (S.ruka === 'rovnat') { const L = listyVeSvete().reverse().find(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r); if (L) { tazeny = { l: L.l, dx: L.x - p.x, dy: L.y - p.y }; S.listy.splice(S.listy.indexOf(L.l), 1); S.listy.push(L.l); } return; }
  if (S.ruka === 'krmit') { sype = .12; nasyp(p.x, p.y, 3); prst = null; return; }
  if (dist(p.x, p.y) > 0) { voda.kapni(p.x, p.y, 2.6, 3); Z.kapka({ hlas: .22, pan: (p.x / w - .5) * 1.4 }); K.vylekej(ryby, p.x, p.y, 34); prst = { x: p.x, y: p.y, klid: 0, drzi: true }; }
});
cv.addEventListener('pointermove', e => { if (!hotovo) return; const p = misto(e);
  if (tazeny) { tazeny.l.x = clamp((p.x + tazeny.dx) / w, 0, 1); tazeny.l.y = clamp((p.y + tazeny.dy) / h, 0, 1); if (Math.random() < .3) voda.kapni(p.x, p.y, .5, 3); posledni = p; return; }
  if (e.buttons && posledni) { const d = Math.hypot(p.x - posledni.x, p.y - posledni.y); if (S.ruka === 'krmit') { posledni = p; return; } if (prst && prst.drzi && d > 9 && dist(p.x, p.y) > 0) { voda.kapni(p.x, p.y, Math.min(1.5, .25 + d * .03), 2); if (Math.random() < .12) Z.kapka({ hlas: .08, pan: (p.x / w - .5) * 1.4 }); if (d > 26) prst.klid = 0; prst.x = p.x; prst.y = p.y; posledni = p; } } });
function pust() { if (tazeny) { const l = tazeny.l; tazeny = null; if (dist(l.x * w, l.y * h) < -10) { S.listy.splice(S.listy.indexOf(l), 1); if (zaba && zaba.k === l) usadZabu(); Z.sum({ f: 2600, delka: .2, hlas: .06 }); } else voda.kapni(l.x * w, l.y * h, 1.2, 5); uloz(); } sype = 0; prst = null; posledni = null; }
cv.addEventListener('pointerup', pust); cv.addEventListener('pointercancel', pust);

/* ---------- karta a seznamy ---------- */
function nahled(c, druh, seed) { const t = K.kresba(druh, seed), x = c.getContext('2d'); c.width = t.w; c.height = t.h; x.putImageData(new ImageData(t.data, t.w, t.h), 0, 0); return c; }
let kartaCas = 0;
function karta(d, druh, text) { const k = $('karta'), D = K.DRUHY[druh]; nahled(k.querySelector('canvas'), druh, d ? d.seed : 5); k.querySelector('b').textContent = D.nazev; k.querySelector('small').textContent = text + ' ' + D.pop; k.hidden = false; clearTimeout(kartaCas); kartaCas = setTimeout(() => { k.hidden = true; }, 14000); }
const cislo = v => v.toFixed(0);
function kresliHejno() {
  const b = $('hejno'); b.replaceChildren(); $('hejnoNadpis').textContent = `Hejno: ${S.ryby.length} z ${MAX}`;
  for (const d of S.ryby) { const dni = Math.floor((Date.now() - d.od) / 864e5); b.append(el('div', {}, nahled(el('canvas', {}), d.druh, d.seed), el('div', {}, el('b', { text: d.jmeno }), el('small', { text: `${K.DRUHY[d.druh].nazev} · ${cislo(d.cm)} cm` }), el('small', { text: dni ? `dní u tebe: ${dni}` : 'u tebe ode dneška' })), el('div', {},
    el('button', { className: 'tl', text: '✏️', title: 'Přejmenovat', 'aria-label': 'Přejmenovat', onclick: async () => { const j = await Dialog.zeptej('Jak se bude koi jmenovat?', d.jmeno); if (j && String(j).trim()) { d.jmeno = String(j).trim().slice(0, 24); uloz(); kresliHejno(); } } }), ' ',
    el('button', { className: 'tl', text: '🌊', title: 'Pustit do velkého jezera', 'aria-label': 'Pustit do jezera', disabled: S.ryby.length < 2, onclick: async () => { if (!await Dialog.potvrd(`Pustit rybu ${d.jmeno} do velkého jezera? V rybníčku se uvolní místo.`, { ok: 'Pustit', zrus: 'Nechat' })) return; S.ryby = S.ryby.filter(r => r !== d); ryby = ryby.filter(r => r.d !== d); uloz(); kresliHejno(); } })))); }
}
function kresliAtlas() { const b = $('atlas'); b.replaceChildren(); for (const k of K.PORADI) { const zna = S.nalezeno.includes(k), D = K.DRUHY[k]; const r = el('div', { className: zna ? '' : 'nezna' }, nahled(el('canvas', {}), k, 5), el('div', {}, el('b', { text: zna ? D.nazev : 'Ještě nepřiplul' }), el('small', { text: zna ? D.pop : '' }))); b.append(r); } }
const obnovPocet = () => { $('pocet').textContent = `${S.nalezeno.length}/${K.PORADI.length}`; };
function obnovListu() { document.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.n === S.ruka))); for (const [id, v] of [['doby', S.doba], ['obdobi', S.obdobi]]) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === v))); $('bDest').setAttribute('aria-pressed', String(S.dest)); $('iDoba').textContent = DOBY[S.doba].nazev.split(' ')[0]; cv.className = S.ruka; obnovPocet(); }
function nastav(k, v) { S[k] = v; if (k === 'obdobi') { postavSvet(); } zvuky(); obnovListu(); uloz(); }
function zvuky() { const n = S.doba === 'noc', z = S.obdobi === 'zima', o = { reka: .3 }; if (S.dest) o.dest = z ? .2 : .45; if (!z && !S.dest) { if (n || S.doba === 'vecer') o.cvrcci = n ? .3 : .12; if (!n) o.ptaci = S.doba === 'rano' ? .4 : .26; } if (z) o.vitr = .2; if (S.obdobi === 'podzim') o.vitr = .14; Z.prostredi(o); Z.hudba({ stupnice: n ? 'pentaMol' : 'pentaDur', zaklad: n ? 52 : 55, hustota: n ? .65 : .85, nastroje: ['harfa', 'kalimba', 'sklo'] }); }

/* ---------- snímek ---------- */
let vlnCas = 0, destCas = 0, plamCas = 0, svetT = 0;
function krok(dt, t) {
  if (!hotovo || !voda.ok) return; casT = t; if (prst) { prst.klid += dt; if (prst.klid > .9 && Math.random() < dt * 1.2) voda.kapni(prst.x, prst.y, .35, 2); } if (sype > 0 && posledni && S.ruka === 'krmit' && (sype -= dt) <= 0) { sype = .13; nasyp(posledni.x, posledni.y); }
  for (let i = krmivo.length - 1; i >= 0; i--) { const k = krmivo[i], [sx, sy] = voda.sklon(k.x, k.y); k.x -= sx * 22 * dt; k.y -= sy * 22 * dt; if ((k.zije -= dt) < 0) krmivo.splice(i, 1); }
  const svet = { w, h, dist, krmivo, prst: prst && prst.drzi ? prst : null, klid: S.obdobi === 'zima' ? .8 : S.doba === 'noc' ? .35 : 0, snedl }; K.pohni(ryby, svet, dt, t);
  for (const r of ryby) if (r.z < .22 && r.v > 34 && Math.random() < dt * r.v * .055) { const p = r.patr[Math.random() < .5 ? 1 : 11]; voda.kapni(p.x, p.y, Math.min(.75, r.v * .006), 2); }
  if (S.dest && (destCas -= dt) < 0) { const n = Math.ceil(w * h / 420000); for (let i = 0; i < n; i++) { const x = rnd(0, w), y = rnd(0, h); if (dist(x, y) > 0) { voda.kapni(x, y, rnd(.5, 1.1), 1); if (destKapky.length < 70) destKapky.push({ x, y, t: 0 }); } } destCas = .03; }
  vlnCas += dt; let i = 0; while (vlnCas > 1 / 60 && i++ < 3) { voda.vlna(.985); vlnCas -= 1 / 60; } if (vlnCas > .05) vlnCas = 0;
  tikPlatku(dt, t); tikZvirat(dt, t); if ((plamCas -= dt) < 0) { plamCas = .07; plamen += ((RELAX.pomalu ? 1 : rnd(.9, 1.08)) - plamen) * .4; } kresli(t); kresliVrch(t, dt);
}
const destKapky = [];
function kresli(t) {
  const listy = []; for (const k of krmivo) listy.push({ x: k.x, y: k.y, w: 9, uhel: 0, tex: obrTex('gr', B.granule), a: Math.min(1, k.zije) });
  for (const q of listyVeSvete()) { const [sx, sy] = voda.sklon(q.x, q.y), l = q.l, kv = l.t === 'kvet', zav = kv && (S.doba === 'noc'); if (kv && S.obdobi === 'zima') continue; listy.push({ x: q.x - sx * 5 + Math.sin(t * .4 + l.s) * 1.6, y: q.y - sy * 5 + Math.cos(t * .33 + l.s * 2) * 1.6, w: q.r * 2 * (zav ? .74 : 1), uhel: l.uhel + Math.sin(t * .17 + l.s * 1.3) * .05, tex: zav ? obrTex('kz' + l.b, () => B.kvet(l.b, .35)) : texListu(l), stin: true, a: S.obdobi === 'zima' ? .55 : 1 }); if (zaba && zaba.k === l && zaba.skok <= 0) listy.push(zabaSprite(t, 0)); }
  for (const p of platky) listy.push({ x: p.x + p.pad * 60, y: p.y - p.pad * 90, w: p.v * (1 + Math.max(0, p.pad) * .6), uhel: p.uhel + p.pad * 3, tex: obrTex('pl' + S.obdobi + p.i, () => B.listek(S.obdobi === 'podzim' ? 'listi' : 'kvet', p.i)), a: p.a, stin: p.pad <= 0 });
  if (zaba && zaba.k && zaba.skok > 0) listy.push(zabaSprite(t, Math.sin(Math.PI * (1 - zaba.skok))));
  voda.kresli({ doba: S.doba, t: RELAX.pomalu ? t * .4 : t, ryby: ryby.map(r => { const q = tex['r' + r.d.id]; return { r, tex: q.t, ploutev: q.p }; }), listy, lampy, plamen, zima: S.obdobi === 'zima', dest: S.dest });
}
const zabaSprite = (t, v) => ({ x: zaba.x, y: zaba.y - v * 34, w: 74 * mer() * (1 + v * .3 + (v ? 0 : .012 * Math.sin(t * 3))), uhel: zaba.uhel, tex: obrTex('zaba', B.zaba), stin: v > 0 });
let zare = null, vazkaObr = null;
function kresliVrch(t, dt) {
  const m = cv.width / w; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vrch.width, vrch.height); g.setTransform(m, 0, 0, m, 0, 0); const noc = S.doba === 'noc';
  for (let i = destKapky.length - 1; i >= 0; i--) { const k = destKapky[i]; k.t += dt * 3.2; if (k.t > 1) { destKapky.splice(i, 1); continue; } g.strokeStyle = `rgba(230,240,250,${(1 - k.t) * (noc ? .22 : .42)})`; g.lineWidth = 1.1; g.beginPath(); g.ellipse(k.x, k.y, 2 + k.t * 11, 2 + k.t * 10, 0, 0, 7); g.stroke(); }
  if (S.dest) { g.strokeStyle = noc ? 'rgba(170,190,220,.16)' : 'rgba(235,242,250,.26)'; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i < 34; i++) { const x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); g.lineTo(x + 5, y + 20); } g.stroke(); }
  if (S.obdobi === 'zima') { g.fillStyle = noc ? 'rgba(200,214,240,.7)' : 'rgba(255,255,255,.92)'; g.beginPath(); for (let i = 0; i < 70; i++) { const q = K.hash(i, 1, 7), z = .5 + q, x = (K.hash(i, 2, 7) * w + t * 13 * z + Math.sin(t * .6 + i) * 18) % w, y = (K.hash(i, 3, 7) * h + t * 21 * z) % h; g.moveTo(x + 2.6, y); g.arc(x, y, 1.1 + z * 1.4, 0, 7); } g.fill(); }
  if (vazka && !noc) { vazkaObr = vazkaObr || B.vazka(); const v = vazka, k = 62 * mer(); g.save(); g.globalAlpha = .22; g.translate(v.x + 22, v.y + 30); g.rotate(v.uhel); g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(-k * .4, -1.5, k * .5, 3); g.restore(); g.save(); g.translate(v.x, v.y); g.rotate(v.uhel); g.scale(1, v.sed > 0 ? 1 : .78 + .22 * Math.sin(t * 90)); g.drawImage(vazkaObr, -k / 2, -k / 2, k, k); g.restore(); }
  if (noc && svetlusky.length) { if (!zare) { zare = document.createElement('canvas'); zare.width = zare.height = 64; const c = zare.getContext('2d'), r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(250,255,190,1)'); r.addColorStop(.12, 'rgba(226,255,130,.85)'); r.addColorStop(.4, 'rgba(180,230,80,.18)'); r.addColorStop(1, 'rgba(160,220,60,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); } g.globalCompositeOperation = 'lighter'; for (const s of svetlusky) { s.x += Math.sin(t * .31 * s.q + s.f) * 18 * dt; s.y += Math.cos(t * .27 * s.q + s.f * 2) * 18 * dt; const p = Math.max(0, Math.sin(t * .9 * s.q + s.f)); g.globalAlpha = p * p; const k = 25 * s.q; g.drawImage(zare, s.x - k, s.y - k, k * 2, k * 2); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
}

/* ---------- start ---------- */
function start() {
  nacti(); try { voda = new Voda(cv); } catch (e) { voda = { ok: false }; console.error(e); } if (!voda.ok) { $('bezGl').hidden = false; return; }
  const prvni = !S.ryby.length; if (prvni) zacatek(); RELAX.scena({ scena: $('scena'), tlacitko: $('bCela'), prodleva: 5 }); RELAX.zvukTlacitko($('bZvuk'));
  for (const [t, p, f] of [['bKoi', 'nKoi', kresliHejno], ['bAtlas', 'nAtlas', kresliAtlas], ['bRostliny', 'nRostliny'], ['bSvetlo', 'nSvetlo'], ['bPomoc', 'nPomoc']]) RELAX.nabidka($(t), $(p), { pred: f });
  const volby = (id, seznam, f) => { for (const [k, t] of seznam) { const b = el('button', { className: 'tl', text: t, onclick: () => f(k) }); b.dataset.k = k; $(id).append(b); } };
  volby('doby', Object.entries(DOBY).map(([k, d]) => [k, d.nazev]), k => nastav('doba', k)); volby('obdobi', Object.entries(OBDOBI), k => nastav('obdobi', k));
  volby('rostliny', [['list', '🍃 List leknínu'], ['ruzova', '🌸 Růžový květ'], ['bila', '🤍 Bílý květ'], ['zluta', '💛 Žlutý květ'], ['fialova', '💜 Fialový květ']], k => { if (S.listy.length >= 40) { hlaska('Hladina už je plná. Něco přetáhni na břeh.'); return; } let x = .5, y = .5; for (let i = 0; i < 80; i++) { x = rnd(.15, .85); y = rnd(.15, .85); if (dist(x * w, y * h) > 70 && S.listy.every(l => Math.hypot((l.x - x) * w, (l.y - y) * h) > (l.v + 90) * .5)) break; } S.listy.push({ x, y, v: k === 'list' ? Math.round(rnd(90, 160)) : Math.round(rnd(70, 92)), t: k === 'list' ? 'list' : 'kvet', b: k === 'list' ? undefined : k, uhel: rnd(0, TAU), s: Math.floor(rnd(0, 600)) }); voda.kapni(x * w, y * h, 1.6, 5); Z.plac({ hlas: .1 }); nastav('ruka', 'rovnat'); });
  document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => nastav('ruka', b.dataset.n)); $('bDest').onclick = () => nastav('dest', !S.dest); $('bBreh').onclick = () => { S.seed = 1 + Math.floor(Math.random() * 9999); postavSvet(); uloz(); };
  $('bObrazek').onclick = () => { RELAX.zavriNabidku(); kresli(casT); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.drawImage(vrch, 0, 0); RELAX.ulozObrazek(c, 'rybnicek-koi'); }; $('karta').querySelector('button').onclick = () => { $('karta').hidden = true; };
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox') return; const c = /^(Digit|Numpad)([1-3])$/.exec(e.code), k = e.key.toLowerCase(); if (c) nastav('ruka', ['voda', 'krmit', 'rovnat'][c[2] - 1]); else if (k === 'r') nastav('dest', !S.dest); else if (k === 'd') { const o = Object.keys(DOBY); nastav('doba', o[(o.indexOf(S.doba) + 1) % o.length]); } });
  voda.poObnove = () => { tex = {}; textury(); postavSvet(); }; let cas = 0;
  RELAX.platno(cv, (a, b, r) => { W = a; H = b; dpr = r; vrch.width = cv.width; vrch.height = cv.height; if (!hotovo) { postavSvet(); return; } voda.velikost(); clearTimeout(cas); cas = setTimeout(postavSvet, 160); }, 1.5);
  textury(); S.ryby.forEach(d => vpust(d)); hotovo = true; obnovListu(); zvuky(); if (prvni) hlaska('Polož prst na hladinu a chvíli ho tam nech.', 7); RELAX.smycka(krok);
}
window.KOI = { get S() { return S; }, get ryby() { return ryby; }, get krmivo() { return krmivo; }, get voda() { return voda; }, get zaba() { return zaba; }, nasyp, nastav, prekvapeni, krok, dist: (x, y) => dist(x, y), svet: () => ({ w, h }), skokZaby };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
