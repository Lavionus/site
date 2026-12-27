/* Rybníček s koi – ovládání, hejno, lekníny, žába, počasí a zvuk. */
(function () {
'use strict';
const $ = id => document.getElementById(id), K = KOI_RYBY, B = KOI_BREH, { Voda, DOBY } = KOI_VODA, { el, clamp, rnd, hlaska } = RELAX, Z = RELAX.zvuk, KLIC = 'webapp_koi', uloziste = RELAX.sklad('koi'), TAU = Math.PI * 2;
const cv = $('gl'), vrch = $('vrch'), g = vrch.getContext('2d');
const OBDOBI = { jaro: '🌸 Jaro', leto: '🌿 Léto', podzim: '🍁 Podzim', zima: '❄️ Zima' }, JMENA = 'Haru Momo Kin Sora Yuki Aki Taro Hana Kuro Mizu Nami Riku Suzu Tora Umi Ren Koko Beni Akira Asa Ayame Botan Čika Daiči Emi Fudži Fuku Ginko Hiro Hoši Ičigo Iro Jun Kaede Kai Kaze Kenta Kiku Kiri Kohaku Kuma Kumo Kuri Maki Mame Maru Mei Miči Mikan Miko Mito Moči Mori Nagi Nao Natsu Niko Nori Rei Rin Ringo Roku Saki Sakura Sango Sen Šima Širo Šizuku Sota Sumi Take Taki Tama Tane Tenši Toki Tomo Tsuki Tsuru Ume Wakaba Waka Yama Yoru Yume Yuzu Zen Hikari Hotaru Inazuma Kawa Kinu Kohana Manabu Nijiko Ocha Raiko Satsuki Sakana Taiyo Ueda Yanagi Azuki'.split(' ');
/* s = kolikrát je svět širší než malý rybníček; břeh zůstává stejný, jen je vidět z větší výšky */
const VELIKOSTI = { maly: { nazev: 'Malý', max: 18, s: 1, listu: 40 }, stredni: { nazev: 'Střední', max: 45, s: 1.32, listu: 60 }, velky: { nazev: 'Velký', max: 100, s: 1.7, listu: 80 } }, RADA = Object.keys(VELIKOSTI);
const mesic = new Date().getMonth(), hodina = new Date().getHours();
let S = { verze: 1, ryby: [], listy: [], nalezeno: [], snedeno: 0, seed: 3, doba: hodina < 6 || hodina > 20 ? 'noc' : hodina < 9 ? 'rano' : hodina > 17 ? 'vecer' : 'den', obdobi: mesic < 2 || mesic === 11 ? 'zima' : mesic < 5 ? 'jaro' : mesic < 8 ? 'leto' : 'podzim', dest: false, ruka: 'voda', vel: 'maly', jmena: false };
const strop = () => VELIKOSTI[S.vel].max, vetsi = () => RADA[RADA.indexOf(S.vel) + 1] || null, plno = () => S.ryby.length >= strop();
let W = 1, H = 1, dpr = 1, w = 1600, h = 1000, w0 = 1600, h0 = 1000, voda, dist = () => 100, dMapa = null, ryby = [], krmivo = [], platky = [], lampy = [], tex = {}, plamen = 1, hotovo = false, zaba = null, vazka = null, svetlusky = [], casT = 0;

/* ---------- uložení ---------- */
function nacti() { try { const u = JSON.parse(localStorage.getItem(KLIC) || 'null'); if (u && Array.isArray(u.ryby)) { Object.assign(S, u); if (!VELIKOSTI[S.vel]) S.vel = 'maly'; S.ryby = u.ryby.filter(r => K.DRUHY[r.druh] && r.cm > 5 && r.cm < 120).slice(0, strop()); } } catch { /* nevadí */ } if (!DOBY[S.doba]) S.doba = 'den'; if (!OBDOBI[S.obdobi]) S.obdobi = 'leto'; if (!Array.isArray(S.listy)) S.listy = []; if (!Array.isArray(S.nalezeno)) S.nalezeno = []; }
let ulozCas = 0; function uloz(hned) { clearTimeout(ulozCas); const f = () => { try { localStorage.setItem(KLIC, JSON.stringify(S)); } catch { /* nevadí */ } }; if (hned) f(); else ulozCas = setTimeout(f, 800); }
addEventListener('pagehide', () => uloz(true));
function volneJmeno() { const j = JMENA.filter(q => !S.ryby.some(r => r.jmeno === q)); return j[Math.floor(Math.random() * j.length)] || 'Koi'; }
function novaRyba(druh, cm) { const d = { id: Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), druh, seed: 1 + Math.floor(Math.random() * 9000), cm: cm || rnd(24, 38), jmeno: volneJmeno(), od: Date.now() }; S.ryby.push(d); if (!S.nalezeno.includes(druh)) S.nalezeno.push(druh); return d; }
function zacatek() { K.PRVNI.forEach((d, i) => novaRyba(d, 28 + i * 6 + rnd(0, 4))); S.listy = [[.24, .3, 150, 'list'], [.31, .4, 118, 'list'], [.2, .43, 96, 'list'], [.265, .345, 84, 'kvet', 'ruzova'], [.77, .7, 160, 'list'], [.69, .78, 112, 'list'], [.79, .57, 92, 'list'], [.735, .735, 78, 'kvet', 'bila'], [.63, .22, 104, 'list']].map(([x, y, v, t, b], i) => ({ x, y, v, t, b, uhel: i * 1.7, s: i })); }

/* ---------- rybníček podle velikosti okna ---------- */
/* břeh se maluje asi vteřinu: poslední tři zůstávají v paměti a naposledy použitý i v úložišti, takže příště je hned */
const brehy = new Map(), brehKlic = () => [2, w0, h0, S.seed, S.obdobi].join('/'); let brehCas = 0;
function breh(f) { const k = brehKlic(); let b = brehy.get(k); if (b) { brehy.delete(k); brehy.set(k, b); } else { b = B.postav(w0, h0, f, S.seed, S.obdobi); brehy.set(k, b); if (brehy.size > 3) brehy.delete(brehy.keys().next().value); } clearTimeout(brehCas); if (!b.ulozeno) brehCas = setTimeout(() => ulozBreh(k, b), 3000); return b; }
function ulozBreh(k, b) { b.platno.toBlob(o => { if (o) uloziste.zapis('breh', { k, obr: o, lampy: b.lampy }).then(ok => { brehy.forEach(q => { q.ulozeno = false; }); b.ulozeno = ok; }); }, 'image/png'); }
async function nactiBreh() { try { const u = await uloziste.cti('breh'); if (!u || !u.obr) return; const o = await createImageBitmap(u.obr), c = document.createElement('canvas'); c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); brehy.set(u.k, { platno: c, lampy: u.lampy, ulozeno: true }); } catch { /* namaluje se znovu */ } }
function postavSvet() {
  if (!voda || !voda.ok || W < 40 || H < 40) return; const pom = W / H, plocha = Math.min(1600 * 1000, Math.max(620 * 900, W * H * 1.25)), sv = VELIKOSTI[S.vel].s; const pw = w, ph = h; w0 = Math.round(Math.sqrt(plocha * pom)); h0 = Math.round(w0 / pom); w = Math.round(w0 * sv); h = Math.round(h0 * sv);
  const f = B.tvarVody(w0, h0, S.seed); dMapa = B.mapaVzdalenosti(w0, h0, f); if (sv !== 1) dMapa.d.forEach((v, i, d) => { d[i] = v * sv; }); const m = dMapa; dist = (x, y) => { const X = clamp(x / w * m.w - .5, 0, m.w - 1.001), Y = clamp(y / h * m.h - .5, 0, m.h - 1.001), i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, k = j * m.w + i; return (m.d[k] * (1 - u) + m.d[k + 1] * u) * (1 - v) + (m.d[k + m.w] * (1 - u) + m.d[k + m.w + 1] * u) * v; };
  const b = breh(f); lampy = b.lampy.map(l => ({ x: l.x * sv, y: l.y * sv, v: l.v * sv })); voda.svet(w, h, dMapa, b.platno);
  if (hotovo) for (const r of ryby) { const nx = r.x / pw * w, ny = r.y / ph * h; for (const p of r.patr) { p.x += nx - r.x; p.y += ny - r.y; } r.x = nx; r.y = ny; if (dist(r.x, r.y) < 30) { r.x = w / 2 + rnd(-60, 60); r.y = h / 2 + rnd(-60, 60); r.patr.forEach((p, i) => { p.x = r.x - Math.cos(r.uhel) * i * 5; p.y = r.y - Math.sin(r.uhel) * i * 5; }); } }
  krmivo = []; platky = []; const n = S.obdobi === 'podzim' ? 16 : S.obdobi === 'jaro' ? 26 : 0; for (let i = 0; i < n; i++) platky.push(novyPlatek(true)); if (S.obdobi === 'zima') zaba = null; else if (!zaba) zaba = { k: -1, x: 0, y: 0, uhel: 0, skok: 0, dalsi: 20 }; usadZabu(); vazka = S.obdobi === 'leto' ? { x: w * .3, y: h * .3, cx: w * .5, cy: h * .4, uhel: 0, sed: 0 } : null;
  svetlusky = Array.from({ length: S.obdobi === 'leto' ? 16 : 0 }, () => ({ x: rnd(0, w), y: rnd(0, h), f: rnd(0, 6), q: rnd(.7, 1.3) }));
}
function texturaRyby(d) { const k = 'r' + d.id; if (!tex[k]) { const t = K.kresba(d.druh, d.seed); tex[k] = { t: voda.textura(t.w, t.h, t.data, { mip: true }), p: null }; zmensi(d.druh, d.seed, t); const p = K.ploutev(t.zaklad[0] + t.zaklad[1] < 120 ? [70, 70, 80] : t.zaklad); tex[k].p = voda.textura(p.w, p.h, p.data, { mip: true }); } return tex[k]; }
const obrTex = (k, f, mip = true) => tex[k] || (tex[k] = voda.textura(0, 0, null, { obraz: f(), mip }));
const texListu = l => l.t === 'kvet' ? obrTex('kv' + l.b, () => B.kvet(l.b)) : obrTex('li' + (l.s % 6) + (S.obdobi === 'podzim' ? 'p' : ''), () => B.list(l.s % 6, S.obdobi === 'podzim'));

/* ---------- lístky na hladině ---------- */
function novyPlatek(hned) { let x, y, i = 0; do { x = rnd(0, w); y = rnd(0, h); } while (dist(x, y) < 30 && i++ < 20); return { x, y, uhel: rnd(0, TAU), v: S.obdobi === 'podzim' ? rnd(26, 38) : rnd(13, 19), i: Math.floor(rnd(0, 4)), vx: 0, vy: 0, a: hned ? 1 : 0, zije: rnd(60, 160), pad: hned ? 0 : 1 }; }
function tikPlatku(dt, t) { for (let i = platky.length - 1; i >= 0; i--) { const p = platky[i]; p.zije -= dt; p.a = p.zije < 4 ? Math.max(0, p.zije / 4) : Math.min(1, p.a + dt * .8); if (p.pad > 0) { p.pad -= dt * .5; if (p.pad <= 0) voda.kapni(p.x, p.y, .25, 1); continue; } const [sx, sy] = voda.sklon(p.x, p.y); p.vx += (-sx * 50 + 3 * Math.sin(t * .1 + p.i) - p.vx * .8) * dt; p.vy += (-sy * 50 + 2 * Math.cos(t * .13 + p.i) - p.vy * .8) * dt; const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt; if (dist(nx, ny) > 12) { p.x = nx; p.y = ny; } else { p.vx *= -.3; p.vy *= -.3; } p.uhel += dt * .12 * Math.sin(t * .2 + p.x); if (p.zije <= 0) platky[i] = novyPlatek(); } }

/* ---------- žába a vážka ---------- */
const listyVeSvete = () => S.listy.map(l => ({ l, x: l.x * w, y: l.y * h, r: l.v * mer() / 2 })), mer = () => clamp(Math.min(w0, h0) / 1000, .62, 1);
function usadZabu(k) { if (!zaba) return; const L = listyVeSvete().filter(q => q.l.t === 'list' && q.r > 36); if (!L.length) { zaba.k = null; return; } const q = k || L[Math.floor(Math.random() * L.length)]; zaba.k = q.l; zaba.x = q.x; zaba.y = q.y; zaba.skok = 0; }
function skokZaby() { if (!zaba || zaba.skok > 0) return; const L = listyVeSvete().filter(q => q.l.t === 'list' && q.r > 36 && q.l !== zaba.k); const c = L.length ? L[Math.floor(Math.random() * L.length)] : null; if (!c) { Z.ton('fletna', 150, { hlas: .3, delka: .3 }); return; } zaba.od = { x: zaba.x, y: zaba.y }; zaba.kam = c; zaba.skok = 1; zaba.uhel = Math.atan2(c.y - zaba.y, c.x - zaba.x); voda.kapni(zaba.x, zaba.y, 1.4, 4); kvak(); }
function kvak() { const pan = (zaba.x / w - .5) * 1.4; for (let i = 0; i < 2; i++) { Z.sum({ f: 420, f2: 260, q: 7, delka: .16, hlas: .5, pan, za: i * .2 }); Z.ton('marimba', 130, { hlas: .22, pan, delka: .5, za: i * .2 }); } }
function tikZvirat(dt, t) {
  if (zaba && zaba.k) { if (zaba.skok > 0) { zaba.skok -= dt * 1.7; const u = 1 - Math.max(0, zaba.skok); zaba.x = K.mix(zaba.od.x, zaba.kam.x, u); zaba.y = K.mix(zaba.od.y, zaba.kam.y, u); if (zaba.skok <= 0) { usadZabu(zaba.kam); voda.kapni(zaba.x, zaba.y, 1.8, 5); Z.plac({ hlas: .12, pan: (zaba.x / w - .5) * 1.4 }); } } else { zaba.x = zaba.k.x * w; zaba.y = zaba.k.y * h; if ((zaba.dalsi -= dt) < 0) { zaba.dalsi = rnd(25, 70); Math.random() < .5 ? skokZaby() : kvak(); } } }
  if (vazka) { const v = vazka; if (v.sed > 0) v.sed -= dt; else { const dx = v.cx - v.x, dy = v.cy - v.y, d = Math.hypot(dx, dy); if (d < 12) { if (Math.random() < .5) v.sed = rnd(2, 7); let i = 0; do { v.cx = rnd(.1, .9) * w; v.cy = rnd(.1, .9) * h; } while (Math.hypot(v.cx - v.x, v.cy - v.y) < 160 && i++ < 9); } else { const k = Math.min(d * 2.6, 330); v.x += dx / d * k * dt; v.y += dy / d * k * dt; let u = Math.atan2(dy, dx) - v.uhel; u = ((u + Math.PI) % TAU + TAU) % TAU - Math.PI; v.uhel += u * Math.min(1, dt * 7); } } }
}

/* ---------- krmení, dotek ---------- */
let prst = null, sype = 0;
function nasyp(x, y, n = 1) { for (let i = 0; i < n && krmivo.length < 60 + S.ryby.length; i++) { const X = x + rnd(-16, 16) * (n > 1 ? 1.6 : 1), Y = y + rnd(-16, 16) * (n > 1 ? 1.6 : 1); if (dist(X, Y) < 16) continue; krmivo.push({ x: X, y: Y, a: 1, zije: 45 }); voda.kapni(X, Y, .5, 1); Z.kapka({ hlas: .05, f: rnd(700, 1400), pan: (X / w - .5) * 1.4, za: i * .04 }); } }
function snedl(r, k) { const i = krmivo.indexOf(k); if (i < 0) return; krmivo.splice(i, 1); voda.kapni(k.x, k.y, 1.1, 2); Z.kapka({ f: 240 + 9000 / r.L, hlas: .13, pan: (k.x / w - .5) * 1.4 }); r.d.cm += K.vyrostla(r.d.cm); S.snedeno++; if (S.snedeno % 40 === 0) prekvapeni(); uloz(); }
const fanfara = () => [0, 2, 4, 7].forEach((n, i) => Z.ton('harfa', Z.stupen('pentaDur', 60, n), { hlas: .3, za: i * .16 }));
function prekvapeni() {
  const nove = K.PORADI.filter(d => !S.nalezeno.includes(d)), druh = nove.length ? nove[Math.floor(Math.random() * nove.length)] : K.PORADI[Math.floor(Math.random() * K.PORADI.length)];
  if (plno()) { if (nove.length) { S.nalezeno.push(druh); obnovPocet(); } if (vetsi()) karta(null, druh, 'Čeká u kraje, v rybníčku už je plno.', () => { zmenVelikost(vetsi()); privitej(druh); }); else if (nove.length) karta(null, druh, 'Zastavil se u kraje a zase odplul. V rybníčku už je plno.'); return; }
  const d = novaRyba(druh, rnd(20, 30)); vpust(d, true); obnovPocet(); karta(d, druh, nove.length ? 'Do rybníčku připlul nový koi.' : 'Hejno se rozrostlo.'); fanfara(); uloz(true);
}
/* nový koi na přání: jen z variet, které už v atlasu jsou */
function privitej(druh) { if (plno()) return null; if (!K.DRUHY[druh]) druh = S.nalezeno[Math.floor(Math.random() * S.nalezeno.length)]; const d = novaRyba(druh, rnd(20, 34)); vpust(d, true); ukaz(d); obnovPocet(); fanfara(); uloz(true); return d; }
function zmenVelikost(k) { if (!VELIKOSTI[k] || k === S.vel || S.ryby.length > VELIKOSTI[k].max) return false; S.vel = k; postavSvet(); uloz(true); return true; }
let ukazana = null; function ukaz(d) { ukazana = { d, t: 7 }; }
function vpust(d, zKraje) { let x = w / 2, y = h / 2, u = rnd(0, TAU); for (let i = 0; i < 60; i++) { x = rnd(.12, .88) * w; y = rnd(.12, .88) * h; const v = dist(x, y); if (zKraje ? v > 40 && v < 90 : v > 90) break; } if (zKraje) u = Math.atan2(h / 2 - y, w / 2 - x); texturaRyby(d); const r = new K.Ryba(d, x, y, u); if (hotovo) { r.a = 0; r.z = .95; } ryby.push(r); return r; }
function odeber(d) { S.ryby = S.ryby.filter(r => r !== d); ryby = ryby.filter(r => r.d !== d); fronta = fronta.filter(q => q !== d); const t = tex['r' + d.id]; if (t) { voda.gl.deleteTexture(t.t); voda.gl.deleteTexture(t.p); delete tex['r' + d.id]; } }
let fronta = [], frontaCas = 0;               // ryby velkého hejna, které po startu teprve připlouvají z hloubky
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
const nahledy = new Map();
function zmensi(druh, seed, t) { const k = druh + seed; let c = nahledy.get(k); if (c) return c; t = t || K.kresba(druh, seed); const v = document.createElement('canvas'); v.width = t.w; v.height = t.h; v.getContext('2d').putImageData(new ImageData(t.data, t.w, t.h), 0, 0); c = document.createElement('canvas'); c.width = 300; c.height = 100; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(v, 0, 0, 300, 100); nahledy.set(k, c); return c; }
function nahled(c, druh, seed) { const o = zmensi(druh, seed); c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); return c; }
let kartaCas = 0;
function karta(d, druh, text, zvetsit) { const k = $('karta'), D = K.DRUHY[druh]; nahled(k.querySelector('canvas'), druh, d ? d.seed : 5); k.querySelector('b').textContent = D.nazev; k.querySelector('small').replaceChildren(el('span', { text }), ' ', el('span', { text: D.pop })); const v = $('kartaVic'); v.hidden = !zvetsit; v.onclick = () => { k.hidden = true; if (zvetsit) zvetsit(); }; k.hidden = false; clearTimeout(kartaCas); kartaCas = setTimeout(() => { k.hidden = true; }, zvetsit ? 30000 : 14000); }
const cislo = v => v.toFixed(0);
function kresliHejno() {
  const b = $('hejno'); b.replaceChildren(); $('hejnoNadpis').textContent = `Hejno: ${S.ryby.length} z ${strop()}`;
  $('velikosti').querySelectorAll('button').forEach(t => { const v = VELIKOSTI[t.dataset.k], male = S.ryby.length > v.max; t.setAttribute('aria-pressed', String(t.dataset.k === S.vel)); t.disabled = male; t.title = male ? 'Tolik ryb se sem nevejde' : ''; });
  const vz = $('varieta'), zv = vz.value; vz.replaceChildren(el('option', { value: '', text: '🎲 Kterýkoli' }), ...K.PORADI.filter(k => S.nalezeno.includes(k)).map(k => el('option', { value: k, text: K.DRUHY[k].nazev }))); vz.value = S.nalezeno.includes(zv) ? zv : ''; vz.disabled = $('bPrivitat').disabled = plno(); $('hejnoPlno').hidden = !plno(); $('hejnoPlno').textContent = vetsi() ? 'Rybníček je plný. Zvětši ho a vejdou se další.' : 'Rybníček je plný. Místo uvolníš, když některou rybu pustíš do jezera.'; $('jmena').checked = S.jmena;
  for (const d of S.ryby) { const dni = Math.floor((Date.now() - d.od) / 864e5); b.append(el('div', {}, el('button', { className: 'ryba', title: 'Ukázat v rybníčku', 'aria-label': 'Ukázat v rybníčku', onclick: () => { RELAX.zavriNabidku(); ukaz(d); } }, nahled(el('canvas', {}), d.druh, d.seed)), el('div', {}, el('b', { text: d.jmeno }), el('small', { text: `${K.DRUHY[d.druh].nazev} · ${cislo(d.cm)} cm` }), el('small', { text: dni ? `dní u tebe: ${dni}` : 'u tebe ode dneška' })), el('div', {},
    el('button', { className: 'tl', text: '✏️', title: 'Přejmenovat', 'aria-label': 'Přejmenovat', onclick: async () => { const j = await Dialog.zeptej('Jak se bude koi jmenovat?', d.jmeno); if (j && String(j).trim()) { d.jmeno = String(j).trim().slice(0, 24); uloz(); kresliHejno(); } } }), ' ',
    el('button', { className: 'tl', text: '🌊', title: 'Pustit do velkého jezera', 'aria-label': 'Pustit do jezera', disabled: S.ryby.length < 2, onclick: async () => { if (!await Dialog.potvrd(`Pustit rybu ${d.jmeno} do velkého jezera? V rybníčku se uvolní místo.`, { ok: 'Pustit', zrus: 'Nechat' })) return; odeber(d); uloz(); kresliHejno(); } })))); }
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
  if (fronta.length && (frontaCas -= dt) < 0) { frontaCas = .05; vpust(fronta.shift()); }
  for (const r of ryby) if (r.a < 1) r.a = Math.min(1, r.a + dt * .6);
  for (const r of ryby) if (r.z < .22 && r.v > 34 && Math.random() < dt * r.v * .055) { const p = r.patr[Math.random() < .5 ? 1 : 11]; voda.kapni(p.x, p.y, Math.min(.75, r.v * .006), 2); }
  if (S.dest && (destCas -= dt) < 0) { const n = Math.ceil(w * h / 420000); for (let i = 0; i < n; i++) { const x = rnd(0, w), y = rnd(0, h); if (dist(x, y) > 0) { voda.kapni(x, y, rnd(.5, 1.1), 1); if (destKapky.length < 70) destKapky.push({ x, y, t: 0 }); } } destCas = .03; }
  vlnCas += dt; let i = 0; while (vlnCas > 1 / 60 && i++ < 3) { voda.vlna(.985); vlnCas -= 1 / 60; } if (vlnCas > .05) vlnCas = 0;
  tikPlatku(dt, t); tikZvirat(dt, t); if ((plamCas -= dt) < 0) { plamCas = .07; plamen += ((RELAX.pomalu ? 1 : rnd(.9, 1.08)) - plamen) * .4; } tikNavrch(dt, t); kresli(t); kresliVrch(t, dt);
}
const destKapky = [];
function kresli(t) {
  const listy = []; for (const k of krmivo) listy.push({ x: k.x, y: k.y, w: 9, uhel: 0, tex: obrTex('gr', B.granule), a: Math.min(1, k.zije) });
  for (const q of listyVeSvete()) { const [sx, sy] = voda.sklon(q.x, q.y), l = q.l, kv = l.t === 'kvet', zav = kv && (S.doba === 'noc'); if (kv && S.obdobi === 'zima') continue; listy.push({ x: q.x - sx * 5 + Math.sin(t * .4 + l.s) * 1.6, y: q.y - sy * 5 + Math.cos(t * .33 + l.s * 2) * 1.6, w: q.r * 2 * (zav ? .74 : 1), uhel: l.uhel + Math.sin(t * .17 + l.s * 1.3) * .05, tex: zav ? obrTex('kz' + l.b, () => B.kvet(l.b, .35)) : texListu(l), stin: true, a: S.obdobi === 'zima' ? .55 : 1 }); if (zaba && zaba.k === l && zaba.skok <= 0) listy.push(zabaSprite(t, 0)); }
  for (const p of platky) listy.push({ x: p.x + p.pad * 60, y: p.y - p.pad * 90, w: p.v * (1 + Math.max(0, p.pad) * .6), uhel: p.uhel + p.pad * 3, tex: obrTex('pl' + S.obdobi + p.i, () => B.listek(S.obdobi === 'podzim' ? 'listi' : 'kvet', p.i)), a: p.a, stin: p.pad <= 0 });
  if (zaba && zaba.k && zaba.skok > 0) listy.push(zabaSprite(t, Math.sin(Math.PI * (1 - zaba.skok))));
  if (vazka && S.doba !== 'noc') { const v = vazka, k = 62 * mer(); listy.push({ x: v.x, y: v.y, w: k, h: k * (v.sed > 0 ? 1 : .78 + .22 * Math.sin(t * 90)), uhel: v.uhel, tex: obrTex('vazka', () => { const o = B.vazka(), c = document.createElement('canvas'); c.width = c.height = Math.max(48, Math.min(256, Math.round(k * cv.width / w * 1.25))); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, c.width, c.height); return c; }, false), stin: true }); }
  voda.kresli({ doba: S.doba, t: RELAX.pomalu ? t * .4 : t, ryby: ryby.map(r => { const q = tex['r' + r.d.id]; return { r, tex: q.t, ploutev: q.p }; }), listy, lampy, plamen, zima: S.obdobi === 'zima', dest: S.dest, navrch: navrch(t), svetla: zareSvetlusek(t) });
}
const zabaSprite = (t, v) => ({ x: zaba.x, y: zaba.y - v * 34, w: 74 * mer() * (1 + v * .3 + (v ? 0 : .012 * Math.sin(t * 3))), uhel: zaba.uhel, tex: obrTex('zaba', B.zaba), stin: v > 0 });
/* co létá nad celou scénou, kreslí karta spolu s hladinou – druhé plátno přes celou obrazovku stojí na 4K displeji 3–4 ms */
const obrazek = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
const VLOCKA = () => obrazek(32, 32, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 16, 13, 0, 7); g.fill(); }), KROUZEK = () => obrazek(64, 64, g => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.stroke(); });
const CARKA = () => obrazek(16, 16, g => { const q = g.createLinearGradient(0, 0, 0, 16); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.5, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 16, 16); });
const ZARE = () => obrazek(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(250,255,190,1)'); r.addColorStop(.12, 'rgba(226,255,130,.85)'); r.addColorStop(.4, 'rgba(180,230,80,.18)'); r.addColorStop(1, 'rgba(160,220,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const B_KROUZEK = [230 / 255, 240 / 255, 250 / 255], B_DEST = [.92, .95, .98], B_DESTN = [.67, .75, .86], B_SNIH = [1, 1, 1], B_SNIHN = [.78, .84, .94];
function navrch(t) {
  const L = [], noc = S.doba === 'noc'; for (const k of destKapky) L.push({ x: k.x, y: k.y, w: (2 + k.t * 11) * 64 / 28, h: (2 + k.t * 10) * 64 / 28, tex: obrTex('krouzek', KROUZEK), barva: B_KROUZEK, a: (1 - k.t) * (noc ? .22 : .42) });
  if (S.dest) for (let i = 0; i < 34; i++) L.push({ x: rnd(0, w), y: rnd(0, h), w: 20.6, h: 3.4, uhel: 1.326, tex: obrTex('carka', CARKA), barva: noc ? B_DESTN : B_DEST, a: noc ? .16 : .26 });
  if (S.obdobi === 'zima') for (let i = 0; i < 70; i++) { const q = K.hash(i, 1, 7), z = .5 + q; L.push({ x: (K.hash(i, 2, 7) * w + t * 13 * z + Math.sin(t * .6 + i) * 18) % w, y: (K.hash(i, 3, 7) * h + t * 21 * z) % h, w: (1.1 + z * 1.4) * 32 / 13, tex: obrTex('vlocka', VLOCKA), barva: noc ? B_SNIHN : B_SNIH, a: noc ? .7 : .92 }); }
  return L;
}
const zareSvetlusek = t => S.doba !== 'noc' ? null : svetlusky.map(s => { const p = Math.max(0, Math.sin(t * .9 * s.q + s.f)); return { x: s.x, y: s.y, w: 50 * s.q, tex: obrTex('zare', ZARE), a: p * p }; });
function tikNavrch(dt, t) { for (let i = destKapky.length - 1; i >= 0; i--) if ((destKapky[i].t += dt * 3.2) > 1) destKapky.splice(i, 1); if (S.doba === 'noc') for (const s of svetlusky) { s.x += Math.sin(t * .31 * s.q + s.f) * 18 * dt; s.y += Math.cos(t * .27 * s.q + s.f * 2) * 18 * dt; } }
let vrchVidet = true;
function kresliVrch(t, dt) {
  const co = !!(S.jmena || ukazana); if (co !== vrchVidet) { vrchVidet = co; vrch.style.visibility = co ? '' : 'hidden'; if (!co) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vrch.width, vrch.height); } } if (!co) return;   // jen jména ryb; jinak se plátno vůbec neskládá
  const m = cv.width / w; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vrch.width, vrch.height); g.setTransform(m, 0, 0, m, 0, 0);
  kresliJmena(dt);
}

/* jména nad rybami: všechna (volba v Hejnu), nebo jen té, kterou si vybral v seznamu – kolem ní se rozbíhají kruhy */
function kresliJmena(dt) {
  if (ukazana && (ukazana.t -= dt) <= 0) ukazana = null; if (!S.jmena && !ukazana) return; const q = w / W; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const r of ryby) { const vyb = ukazana && ukazana.d === r.d; if (!S.jmena && !vyb) continue; const p = r.patr[5]; g.globalAlpha = r.a;
    if (vyb) { const u = ukazana.t; g.lineWidth = 2.5 * q; for (const z of [0, .5]) { const f = (u * .8 + z) % 1; g.strokeStyle = `rgba(255,240,190,${f * .85 * Math.min(1, u)})`; g.beginPath(); g.arc(p.x, p.y, r.L * (.95 - .4 * f), 0, 7); g.stroke(); } }
    g.font = `600 ${(vyb ? 17 : 13) * q}px system-ui,sans-serif`; const y = Math.max(14 * q, p.y - (r.L * .16 + 12 * q)); g.lineWidth = 3.5 * q; g.strokeStyle = 'rgba(8,18,18,.72)'; g.strokeText(r.d.jmeno, p.x, y); g.fillStyle = '#fff6df'; g.fillText(r.d.jmeno, p.x, y); }
  g.globalAlpha = 1;
}

/* ---------- start ---------- */
async function start() {
  const nac = window.NACITANI || { plan() {}, hotovo() {} }; nac.plan({ voda: 650, breh: 950, ryby: 200 }); nacti(); await RELAX.krok('voda', 'Napouštím vodu…');
  try { voda = new Voda(cv); if (voda.ok) await voda.pripravPo(); } catch (e) { voda = { ok: false }; console.error(e); } if (!voda.ok) { $('bezGl').hidden = false; nac.hotovo(); return; }
  const prvni = !S.ryby.length; if (prvni) zacatek(); RELAX.scena({ scena: $('scena'), tlacitko: $('bCela'), prodleva: 5 }); RELAX.zvukTlacitko($('bZvuk'));
  for (const [t, p, f] of [['bKoi', 'nKoi', kresliHejno], ['bAtlas', 'nAtlas', kresliAtlas], ['bRostliny', 'nRostliny'], ['bSvetlo', 'nSvetlo'], ['bPomoc', 'nPomoc']]) RELAX.nabidka($(t), $(p), { pred: f });
  const volby = (id, seznam, f) => { for (const [k, t] of seznam) { const b = el('button', { className: 'tl', text: t, onclick: () => f(k) }); b.dataset.k = k; $(id).append(b); } };
  volby('doby', Object.entries(DOBY).map(([k, d]) => [k, d.nazev]), k => nastav('doba', k)); volby('obdobi', Object.entries(OBDOBI), k => nastav('obdobi', k));
  volby('rostliny', [['list', '🍃 List leknínu'], ['ruzova', '🌸 Růžový květ'], ['bila', '🤍 Bílý květ'], ['zluta', '💛 Žlutý květ'], ['fialova', '💜 Fialový květ']], k => { if (S.listy.length >= VELIKOSTI[S.vel].listu) { hlaska('Hladina už je plná. Něco přetáhni na břeh.'); return; } let x = .5, y = .5; for (let i = 0; i < 80; i++) { x = rnd(.15, .85); y = rnd(.15, .85); if (dist(x * w, y * h) > 70 && S.listy.every(l => Math.hypot((l.x - x) * w, (l.y - y) * h) > (l.v + 90) * .5)) break; } S.listy.push({ x, y, v: k === 'list' ? Math.round(rnd(90, 160)) : Math.round(rnd(70, 92)), t: k === 'list' ? 'list' : 'kvet', b: k === 'list' ? undefined : k, uhel: rnd(0, TAU), s: Math.floor(rnd(0, 600)) }); voda.kapni(x * w, y * h, 1.6, 5); Z.plac({ hlas: .1 }); nastav('ruka', 'rovnat'); });
  volby('velikosti', RADA.map(k => [k, VELIKOSTI[k].nazev]), k => { zmenVelikost(k); kresliHejno(); }); $('velikosti').querySelectorAll('button').forEach(b => b.append(el('small', { text: ' ≤ ' + VELIKOSTI[b.dataset.k].max })));
  $('bPrivitat').onclick = () => { const d = privitej($('varieta').value); if (d) { kresliHejno(); $('hejno').lastElementChild.scrollIntoView({ block: 'nearest' }); } }; $('jmena').onchange = e => { S.jmena = e.target.checked; uloz(); };
  document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => nastav('ruka', b.dataset.n)); $('bDest').onclick = () => nastav('dest', !S.dest); $('bBreh').onclick = () => { S.seed = 1 + Math.floor(Math.random() * 9999); postavSvet(); uloz(); };
  $('bObrazek').onclick = () => { RELAX.zavriNabidku(); kresli(casT); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.drawImage(vrch, 0, 0); RELAX.ulozObrazek(c, 'rybnicek-koi'); }; $('kartaZavri').onclick = () => { $('karta').hidden = true; };
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox') return; const c = /^(Digit|Numpad)([1-3])$/.exec(e.code), k = e.key.toLowerCase(); if (c) nastav('ruka', ['voda', 'krmit', 'rovnat'][c[2] - 1]); else if (k === 'r') nastav('dest', !S.dest); else if (k === 'd') { const o = Object.keys(DOBY); nastav('doba', o[(o.indexOf(S.doba) + 1) % o.length]); } });
  voda.poObnove = () => { tex = {}; for (const r of ryby) texturaRyby(r.d); postavSvet(); }; let cas = 0;
  await nactiBreh(); await RELAX.krok('breh', 'Kladu kameny na břeh…');
  RELAX.platno(cv, (a, b, r) => { const jenOstrost = hotovo && a === W && b === H; W = a; H = b; dpr = r; vrch.width = cv.width; vrch.height = cv.height; if (!hotovo) { postavSvet(); return; } voda.velikost(); if (jenOstrost) return; clearTimeout(cas); cas = setTimeout(postavSvet, 160); }, 1.5);
  await RELAX.krok('ryby', 'Vypouštím koi…'); fronta = S.ryby.slice(14); S.ryby.slice(0, 14).forEach(d => vpust(d)); hotovo = true; obnovListu(); zvuky(); if (prvni) hlaska('Polož prst na hladinu a chvíli ho tam nech.', 7); RELAX.smycka(krok);
}
window.KOI = { get S() { return S; }, get ryby() { return ryby; }, get krmivo() { return krmivo; }, get voda() { return voda; }, get zaba() { return zaba; }, nasyp, nastav, prekvapeni, privitej, zmenVelikost, ukaz, get fronta() { return fronta.length; }, krok, dist: (x, y) => dist(x, y), svet: () => ({ w, h }), skokZaby };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
