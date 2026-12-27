/* Zenová zahrada – ovládání, ukládání, padající lístky a zvuk. */
(function () {
'use strict';
const $ = id => document.getElementById(id), { Pisek, Ruka } = ZEN_PISEK, { D, Vrstva, vyrob } = ZEN_PREDMETY, { Obraz, DOBY, PISKY } = ZEN_OBRAZ;
const { el, clamp, rnd, hlaska, sklad } = RELAX, Z = RELAX.zvuk, uloziste = sklad('zen');
const cv = $('gl'), vrch = $('vrch'), g = vrch.getContext('2d'), KLIC = 'webapp_zen';
const TVARY = { siroka: ['▭ široká', 1600, 1000], ctverec: ['◻ čtverec', 1200, 1200], svitek: ['▯ na výšku', 900, 1500] };
const POCASI = { nic: 'bezvětří', kvety: '🌸 okvětní lístky', listi: '🍁 javorové listí', snih: '❄️ sníh', svetlusky: '✨ světlušky' };
const VZORY = { rovne: '☰ Rovné pruhy', vlny: '〰️ Vlny', krivky: '🎯 Vrstevnice kolem kamenů', spirala: '🌀 Spirála', supiny: '🐟 Mořské vlnky (seigaiha)', sachovnice: '▦ Šachovnice (ičimacu)' };
const NAMETY = ['Tři kameny a kolem nich jen vlny.', 'Zkus jednu čáru přes celou zahradu, aniž bys zvedl ruku.', 'Polož kámen mimo střed a nech druhou půlku prázdnou.', 'Udělej kruhy a pak je protni jedním rovným tahem.', 'Přepni na noc a postav lucernu tak, aby svítila na brázdy.', 'Kolik klidu se vejde do pěti předmětů?', 'Uhlaď všechno. Chvíli se dívej. Pak teprve hrabej.', 'Cesta z nášlapných kamenů, která nikam nevede.', 'Nech písek uhrabat zahradníkem a změň v něm jedinou věc.', 'Hrabej tak pomalu, jak dýcháš.'];

const nast = { nastroj: 'hrabe', zuby: 7, roztec: 16, hloubka: 0.21, rovne: false, doba: 'podvecer', uhel: 0, pisek: 'svetly', pocasi: 'listi' };
try { const u = JSON.parse(localStorage.getItem(KLIC) || 'null'); if (u) for (const k in nast) if (typeof u[k] === typeof nast[k]) nast[k] = u[k]; } catch { /* nevadí */ }
if (!DOBY[nast.doba]) nast.doba = 'podvecer'; if (!PISKY[nast.pisek]) nast.pisek = 'svetly'; if (!POCASI[nast.pocasi]) nast.pocasi = 'nic';
const ulozNast = () => { try { localStorage.setItem(KLIC, JSON.stringify(nast)); } catch { /* nevadí */ } };

let pisek, vrstva, predmety = [], tvar = 'siroka', obraz, W = 1, H = 1, dpr = 1, zoom = 1, stred = null, spinavo = true, vybrany = null;
let historie = [], vpred = [], zaloha = null, zmeneno = 0, prace = null;
const nastroj = () => nast.nastroj === 'prst' ? { typ: 'hrabe', zuby: 1, roztec: 19, hloubka: 4.4 } : nast.nastroj === 'prkno' ? { typ: 'prkno', sirka: 96, hloubka: 2 } : { typ: 'hrabe', zuby: nast.zuby, roztec: nast.roztec, hloubka: nast.roztec * nast.hloubka };

/* ---------- zahrada ---------- */
function novaPlocha(t) { tvar = TVARY[t] ? t : 'siroka'; const [, w, h] = TVARY[tvar]; pisek = new Pisek(w, h); vrstva = new Vrstva(w, h); zaloha = new Float32Array(w * h); if (obraz.ok) obraz.rozmer(w, h); historie = []; vpred = []; vybrany = null; zoom = 1; stred = null; }
const cele = () => ({ x0: 0, y0: 0, x1: pisek.w - 1, y1: pisek.h - 1 });
function prekresliPredmety(z) { const o = vrstva.sloz(predmety, z, pisek.maska); if (o) obraz.predmety(o, vrstva.vyska, vrstva.barva); spinavo = true; }
const spoj = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const novyPredmet = (typ, x, y, vel = 1, rot = 0, seed = 1 + Math.floor(Math.random() * 9999)) => ({ typ, x, y, vel, rot, seed });

const PREDLOHY = {
  patnact: { nazev: '🪨 Patnáct kamenů', pop: 'pět skupin na mechu, ticho mezi nimi', vzor: 'rovne', pocasi: 'nic', p: (w, h, N) => { const o = [];
    [[.15, .42, 5, 1.25], [.36, .76, 2, .8], [.52, .27, 3, 1], [.72, .7, 2, .85], [.87, .36, 3, 1]].forEach(([x, y, n, v], i) => { o.push(novyPredmet('mech', x * w, y * h, v, i, 11 + i)); for (let k = 0; k < n; k++) { const a = k / n * 6.28 + i, d = k ? 46 * v : 0; o.push(novyPredmet(k === 0 ? 'skala' : 'kamen', x * w + Math.cos(a) * d, y * h + Math.sin(a) * d * .62, (k ? .42 + N() * .22 : .85) * v, a, 40 + i * 7 + k)); } }); return o; } },
  javor: { nazev: '🍁 Pod javorem', pop: 'podzimní strom, lucerna a mísa s vodou', vzor: 'vlny', pocasi: 'listi', p: (w, h) => [novyPredmet('mech', w * .22, h * .32, 1.5, .4, 5), novyPredmet('javor', w * .21, h * .3, 1.45, 0, 8), novyPredmet('kamen', w * .315, h * .44, .8, 1, 21), novyPredmet('lucerna', w * .36, h * .27, 1, .5, 3), novyPredmet('misa', w * .74, h * .7, 1.1, 0, 4), novyPredmet('kamen', w * .81, h * .63, 1.05, 2, 9), novyPredmet('azalka', w * .83, h * .76, .95, 0, 6), novyPredmet('skala', w * .6, h * .3, 1.15, .7, 14), novyPredmet('kamen', w * .655, h * .37, .55, 0, 33)] },
  cesta: { nazev: '🌉 Cesta přes mostek', pop: 'nášlapné kameny, borovice a pagoda', vzor: 'krivky', pocasi: 'kvety', p: (w, h) => { const o = []; for (let i = 0; i < 9; i++) if (i !== 4 && i !== 5) o.push(novyPredmet('slapak', w * (.06 + i * .11), h * (.72 - i * .055 + Math.sin(i * 1.5) * .045), .85 + (i % 3) * .1, i, 50 + i)); o.push(novyPredmet('mostek', w * .555, h * .475, 1, -.28, 2), novyPredmet('mech', w * .27, h * .26, 1.5, 1, 7), novyPredmet('borovice', w * .25, h * .25, 1.25, 0, 4), novyPredmet('borovice', w * .34, h * .3, .75, 1, 9), novyPredmet('pagoda', w * .8, h * .74, 1.15, .3, 2), novyPredmet('sakura', w * .9, h * .62, 1.1, 0, 5), novyPredmet('oblazky', w * .69, h * .8, 1, 0, 3)); return o; } },
  tri: { nazev: '⚪ Tři kameny', pop: 'skoro nic, a přesto zahrada', vzor: 'krivky', pocasi: 'nic', p: (w, h) => [novyPredmet('skala', w * .36, h * .42, 1.7, 0, 12), novyPredmet('kamen', w * .47, h * .55, 1.1, 1, 18), novyPredmet('kamen', w * .72, h * .7, .8, 2, 27)] },
  prazdna: { nazev: '◌ Prázdný písek', pop: 'uhlazený, čeká na první tah', vzor: null, pocasi: 'nic', p: () => [] },
};
function zaloz(id, t = tvar, hned) {
  const P = PREDLOHY[id]; novaPlocha(t); predmety = P.p(pisek.w, pisek.h, RELAX.nahoda(7)); prekresliPredmety(cele()); pisek.vyrovnej(RELAX.nahoda(3));
  if (P.vzor) zahradnik(P.vzor, hned, true); zmena(); umistiPohled(); obnovListu();
}

/* ---------- kroky zpět ---------- */
const kopiePredmetu = () => predmety.map(p => ({ ...p }));
let predTim = null;
function zacniKrok() { zaloha.set(pisek.v); pisek.vyzvedni(); predTim = kopiePredmetu(); }
function dokonciKrok(z) {                      // z = změněný obdélník písku, nebo null
  let pred = null; if (z) { const v = pisek.v; pisek.v = zaloha; pred = pisek.vyrez(z); pisek.v = v; }
  historie.push({ z, pred, predmety: predTim }); vpred = []; let pam = 0; for (let i = historie.length - 1; i >= 0; i--) { pam += historie[i].pred ? historie[i].pred.length * 2 : 0; if (pam > 6e7 || historie.length - i > 60) { historie.splice(0, i + 1); break; } }
  zmena(); obnovListu();
}
function krok(z1, z2) {
  if (prace) dokonciPraci(); const k = z1.pop(); if (!k) return;
  const ted = { z: k.z, pred: k.z ? pisek.vyrez(k.z) : null, predmety: kopiePredmetu() };
  predmety = k.predmety.map(p => ({ ...p })); vybrany = null; prekresliPredmety(cele()); if (k.z) pisek.vloz(k.z, k.pred); z2.push(ted); Z.cvak({ hlas: .15 }); zmena(); obnovListu();
}

/* ---------- ukládání ---------- */
let ulozCas = 0;
function zmena() { spinavo = true; zmeneno++; clearTimeout(ulozCas); ulozCas = setTimeout(uloz, 1500); }
const data = () => ({ verze: 1, tvar, predmety: kopiePredmetu(), pisek: pisek.vyrez(cele()), nalada: { doba: nast.doba, uhel: nast.uhel, pisek: nast.pisek, pocasi: nast.pocasi } });
function uloz() { clearTimeout(ulozCas); ulozCas = 0; return uloziste.zapis('aktualni', data()); }
function nacti(d) {
  if (!d || !TVARY[d.tvar] || !d.pisek) return false; const [, w, h] = TVARY[d.tvar]; if (d.pisek.length !== w * h) return false;
  if (prace) prace = null; novaPlocha(d.tvar); predmety = (d.predmety || []).filter(p => D[p.typ] && isFinite(p.x + p.y + p.vel + p.rot)); prekresliPredmety(cele()); pisek.vloz(cele(), d.pisek);
  if (d.nalada) for (const k in d.nalada) if (k in nast) nast[k] = d.nalada[k]; ulozNast(); umistiPohled(); zvukNalady(); obnovListu(); spinavo = true; return true;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && ulozCas) uloz(); });
addEventListener('pagehide', () => { if (ulozCas) uloz(); });

/* ---------- pohled ---------- */
function umistiPohled() {
  if (!pisek) return; const okraj = Math.min(W, H) < 520 ? 26 : 52, fit = Math.min(W / (pisek.w + okraj * 2), H / (pisek.h + okraj * 2)), m = fit * zoom * dpr;
  if (!stred || zoom <= 1.001) stred = { x: pisek.w / 2, y: pisek.h / 2 };
  const vx = Math.max(0, pisek.w / 2 + okraj - W * dpr / m / 2), vy = Math.max(0, pisek.h / 2 + okraj - H * dpr / m / 2);
  stred.x = clamp(stred.x, pisek.w / 2 - vx, pisek.w / 2 + vx); stred.y = clamp(stred.y, pisek.h / 2 - vy, pisek.h / 2 + vy);
  obraz.pohled = { mer: m, x: W * dpr / 2 - stred.x * m, y: H * dpr / 2 - stred.y * m }; spinavo = true; umistiUpravu();
}
const doSveta = (x, y) => ({ x: (x * dpr - obraz.pohled.x) / obraz.pohled.mer, y: (y * dpr - obraz.pohled.y) / obraz.pohled.mer });
const naObraz = (x, y) => ({ x: (x * obraz.pohled.mer + obraz.pohled.x) / dpr, y: (y * obraz.pohled.mer + obraz.pohled.y) / dpr });
function priblizeni(k, x, y) { const pred = doSveta(x, y); zoom = clamp(zoom * k, 1, 5); umistiPohled(); const po = doSveta(x, y); stred.x += pred.x - po.x; stred.y += pred.y - po.y; umistiPohled(); }

/* ---------- hrabání ---------- */
let ruka = null, cilRuky = null, zvukHrabani = Z.plynuly({ f: 2400, q: .55 }), kurzor = { x: -999, y: -999, dx: 1, dy: 0, je: false }, rychlost = 0;
function hrabejDal() {
  if (!ruka) { rychlost *= .8; return; }
  const n = nastroj(), us = ruka.posun(cilRuky.x, cilRuky.y);
  for (const [a, b] of us) pisek.tah(a, b, n);
  if (us.zacatek) { pisek.hromadka(us.zacatek, n, 1); }
  if (us.length) { const b = us[us.length - 1][1]; kurzor.dx = b.dx; kurzor.dy = b.dy; ometListky(b.x, b.y, n.typ === 'prkno' ? 52 : n.zuby * n.roztec / 2 + 8, b.dx, b.dy); }
  kurzor.x = ruka.x; kurzor.y = ruka.y; rychlost += (us.length * 4 - rychlost) * .25;
  zvukHrabani.nastav(clamp(rychlost / 26, 0, 1) * (nast.nastroj === 'prst' ? .05 : .085), nast.nastroj === 'prkno' ? 1100 : 1700 + rychlost * 45, (kurzor.x / pisek.w - .5) * 1.2);
}
function pustRuku() {
  if (!ruka) return; const n = nastroj(); if (ruka.posl) pisek.hromadka(ruka.posl, n, 1); ruka = null; zvukHrabani.konec();
  const z = pisek.zmena; if (z) { obraz.pisek(z, pisek.v); const o = zmenaTahu ? spoj(zmenaTahu, z) : z; pisek.vyzvedni(); dokonciKrok(o); } else if (zmenaTahu) dokonciKrok(zmenaTahu); zmenaTahu = null;
}
let zmenaTahu = null;

/* kruhy kolem předmětu (i se vším, co se ho dotýká) nebo kolem bodu */
function kruhy(x, y) {
  if (prace) { dokonciPraci(); return; }
  const n = { typ: 'hrabe', zuby: Math.max(3, Math.min(9, nast.zuby)), roztec: nast.roztec, hloubka: nast.roztec * nast.hloubka }, dosah = n.zuby * n.roztec + n.roztec;
  const p = vrstva.pod(predmety, x, y, 26); let z, dist;
  const vyrezni = q => ({ x0: Math.max(0, Math.floor(q.x0)), y0: Math.max(0, Math.floor(q.y0)), x1: Math.min(pisek.w - 1, Math.ceil(q.x1)), y1: Math.min(pisek.h - 1, Math.ceil(q.y1)) });
  if (p) {
    const sk = new Set([p]), fronta = [p]; while (fronta.length) { const a = fronta.pop(), ra = vrstva.tvar(a).polomer; for (const b of predmety) if (!sk.has(b) && Math.hypot(a.x - b.x, a.y - b.y) < ra + vrstva.tvar(b).polomer - 4) { sk.add(b); fronta.push(b); } }
    z = [...sk].map(q => vrstva.obdelnik(q)).reduce(spoj); z = vyrezni({ x0: z.x0 - dosah, y0: z.y0 - dosah, x1: z.x1 + dosah, y1: z.y1 + dosah });
    const w = z.x1 - z.x0 + 1, h = z.y1 - z.y0 + 1, m = new Uint8Array(w * h);
    for (const q of sk) { const t = vrstva.tvar(q), ox = Math.round(q.x) - t.m, oy = Math.round(q.y) - t.m; for (let j = 0; j < t.n; j++) for (let i = 0; i < t.n; i++) if (t.vyska[j * t.n + i]) { const X = ox + i - z.x0, Y = oy + j - z.y0; if (X >= 0 && Y >= 0 && X < w && Y < h) m[Y * w + X] = 1; } }
    dist = new Pisek(w, h).vzdalenosti(m); Z.ton('misa', 196, { hlas: .28 });
  } else { z = vyrezni({ x0: x - dosah, y0: y - dosah, x1: x + dosah, y1: y + dosah }); const w = z.x1 - z.x0 + 1; dist = new Float32Array(w * (z.y1 - z.y0 + 1)); for (let i = 0; i < dist.length; i++) dist[i] = Math.hypot(i % w + z.x0 - x, Math.floor(i / w) + z.y0 - y); Z.ton('misa', 262, { hlas: .22 }); }
  if (dist.length < 9) return; zacniKrok(); let r = 0; const zv = Z.plynuly({ f: 2100, q: .5 });
  prace = { z: null, krok(dt) { const r2 = r + dt * (RELAX.pomalu ? 900 : 95); pisek.kruhy(dist, r, r2, n, z); r = r2; zv.nastav(.05, 1800 + r * 4); return r > dosah; }, hned() { pisek.kruhy(dist, r, 1e5, n, z); }, konec() { zv.konec(); } };
}
/* celý písek postupně podle vzoru */
function zahradnik(vzor, hned, bezKroku) {
  if (prace) dokonciPraci(); const n = { typ: 'hrabe', zuby: 1, roztec: nast.roztec, hloubka: nast.roztec * nast.hloubka }, o = pisek.vzor(vzor, n), { v, maska, w } = pisek;
  const pas = .012; if (!bezKroku) zacniKrok(); let t = 0; const zv = Z.plynuly({ f: 2000, q: .5 });
  const od = (a, b) => { let x0 = w, y0 = pisek.h, x1 = -1, y1 = -1; for (let i = 0; i < v.length; i++) { const p = o.poradi[i]; if (p < a || p >= b + pas || maska[i]) continue; const k = clamp((b - p) / pas + 1, 0, 1); v[i] += (o.cil[i] - v[i]) * k; const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 >= 0) pisek.oznac(x0, y0, x1, y1); };
  if (hned || RELAX.pomalu) { od(-1, 2); zv.konec(); if (!bezKroku) dokonciKrok(cele()); pisek.oznac(0, 0, w - 1, pisek.h - 1); return; }
  prace = { bezKroku, celek: true, krok(dt) { const t2 = t + dt / 11; od(t - .001, t2); t = t2; zv.nastav(.055, 1700 + 500 * Math.sin(t * 60), t * 1.4 - .7); return t > 1 + pas; }, hned() { od(t - .001, 2); }, konec() { zv.konec(); if (!bezKroku) Z.ton('misa', 220, { hlas: .3 }); } };
}
function dokonciPraci() { const p = prace; if (!p) return; p.hned(); ukonciPraci(); }
function ukonciPraci() { const p = prace; prace = null; p.konec(); const z = pisek.vyzvedni(); if (z) obraz.pisek(z, pisek.v); p.z = p.z && z ? spoj(p.z, z) : p.z || z; if (!p.bezKroku && p.z) dokonciKrok(p.z); else zmena(); }

/* ---------- předměty ---------- */
function volneMisto(typ) { const r = D[typ].r; for (let k = 0; k < 60; k++) { const x = clamp(stred.x + rnd(-1, 1) * pisek.w * .1 * (1 + k / 12), r, pisek.w - r), y = clamp(stred.y + rnd(-1, 1) * pisek.h * .1 * (1 + k / 12), r, pisek.h - r); if (predmety.every(p => Math.hypot(p.x - x, p.y - y) > r + D[p.typ].r * p.vel + 6)) return { x, y }; } return { x: stred.x, y: stred.y }; }
function pridej(typ) {
  if (prace) dokonciPraci(); if (predmety.length >= 60) { hlaska('V zahradě je už šedesát věcí. Víc by jí ubralo klid.'); return; }
  zacniKrok(); const m = volneMisto(typ), p = novyPredmet(typ, m.x, m.y, 1, typ === 'mostek' || D[typ].svetlo ? 0 : rnd(0, 6.28)); zaradit(p); prekresliPredmety(vrstva.obdelnik(p)); vybrany = p; nastavNastroj('ruka'); dokonciKrok(null); polozZvuk(p); umistiUpravu();
}
const zaradit = p => { if (p.typ === 'mech' || p.typ === 'slapak') { let i = 0; while (i < predmety.length && predmety[i].typ === 'mech') i++; predmety.splice(i, 0, p); } else predmety.push(p); };
function polozZvuk(p) { const t = p.typ; if (/kamen|skala|slapak|oblazky|misa|lucerna|pagoda/.test(t)) { Z.ton('drevo', 210 / p.vel, { hlas: .5 }); Z.sum({ f: 700, delka: .16, hlas: .12 }); } else Z.sum({ f: 3200, delka: .25, hlas: .07 }); if (t === 'misa') Z.kapka({ za: .15 }); }
function uprav(co) {
  const p = vybrany; if (!p) return; const byl = vrstva.obdelnik(p); zacniKrok();
  if (co === 'smaz') { predmety.splice(predmety.indexOf(p), 1); prekresliPredmety(byl); pisek.otisk(p.x, p.y, vrstva.tvar(p).polomer * .8); vybrany = null; const z = pisek.vyzvedni(); if (z) obraz.pisek(z, pisek.v); dokonciKrok(z); Z.sum({ f: 900, delka: .2, hlas: .08 }); umistiUpravu(); return; }
  if (co === 'vlevo') p.rot -= Math.PI / 12; if (co === 'vpravo') p.rot += Math.PI / 12; if (co === 'mensi') p.vel = clamp(p.vel / 1.12, .4, 2.2); if (co === 'vetsi') p.vel = clamp(p.vel * 1.12, .4, 2.2); if (co === 'jiny') p.seed = 1 + Math.floor(Math.random() * 9999);
  prekresliPredmety(spoj(byl, vrstva.obdelnik(p))); dokonciKrok(null); umistiUpravu();
}
function umistiUpravu() {
  const u = $('uprava'), p = vybrany; u.hidden = !p || nast.nastroj !== 'ruka'; if (!p || !obraz.ok) { obraz.obrys = null; spinavo = true; return; }
  const r = vrstva.tvar(p).polomer, s = naObraz(p.x, p.y), R = r * obraz.pohled.mer / dpr; obraz.obrys = nast.nastroj === 'ruka' ? { x: p.x, y: p.y, r: r + 7 } : null; spinavo = true;
  u.style.left = clamp(s.x, 125, Math.max(125, W - 125)) + 'px'; u.style.top = (s.y + R + 64 > H ? Math.max(6, s.y - R - 62) : s.y + R + 14) + 'px';
}

/* ---------- vstup ---------- */
const prsty = new Map(); let dvojice = null, tazeny = null, posunPohledu = null;
const misto = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!obraz.ok) return; try { cv.setPointerCapture(e.pointerId); } catch { /* syntetická událost */ }
  const m = misto(e); prsty.set(e.pointerId, m); cv.focus({ preventScroll: true });
  if (prsty.size === 2) { if (ruka) { zrusTah(); } tazeny = null; const [a, b] = [...prsty.values()]; dvojice = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; }
  if (prsty.size > 2) return; if (e.button === 1 || e.button === 2) { posunPohledu = m; return; }
  const s = doSveta(m.x, m.y); kurzor.je = e.pointerType !== 'touch'; if (prace) { dokonciPraci(); if (prace) return; if (nast.nastroj === 'kruhy') return; }
  if (nast.nastroj === 'ruka') {
    const p = vrstva.pod(predmety, s.x, s.y, (e.pointerType === 'touch' ? 22 : 6) * dpr / obraz.pohled.mer); vybrany = p; umistiUpravu();
    if (p) { zacniKrok(); tazeny = { p, dx: p.x - s.x, dy: p.y - s.y, x: p.x, y: p.y, pohl: false }; cv.classList.add('drzi'); } else if (zoom > 1) posunPohledu = m; return;
  }
  if (nast.nastroj === 'kruhy') { kruhy(s.x, s.y); return; }
  zacniKrok(); zmenaTahu = null; ruka = new Ruka(s.x, s.y, { rovne: nast.rovne !== e.shiftKey, mekkost: .38, otaceni: .28 }); cilRuky = s; Object.assign(kurzor, { x: s.x, y: s.y });
});
function zrusTah() { if (!ruka) return; ruka = null; zvukHrabani.konec(); const z = pisek.zmena ? (zmenaTahu ? spoj(zmenaTahu, pisek.zmena) : pisek.zmena) : zmenaTahu; if (z) { pisek.v.set(zaloha); pisek.oznac(z.x0, z.y0, z.x1, z.y1); } zmenaTahu = null; spinavo = true; }
cv.addEventListener('pointermove', e => {
  if (!obraz.ok) return; const m = misto(e), s = doSveta(m.x, m.y); if (prsty.has(e.pointerId)) prsty.set(e.pointerId, m);
  if (dvojice && prsty.size === 2) { const [a, b] = [...prsty.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; priblizeni(d / (dvojice.d || 1), x, y); stred.x -= (x - dvojice.x) * dpr / obraz.pohled.mer; stred.y -= (y - dvojice.y) * dpr / obraz.pohled.mer; umistiPohled(); dvojice = { d, x, y }; return; }
  if (posunPohledu) { stred.x -= (m.x - posunPohledu.x) * dpr / obraz.pohled.mer; stred.y -= (m.y - posunPohledu.y) * dpr / obraz.pohled.mer; posunPohledu = m; umistiPohled(); return; }
  if (tazeny) {
    const { p } = tazeny, nx = clamp(s.x + tazeny.dx, 4, pisek.w - 4), ny = clamp(s.y + tazeny.dy, 4, pisek.h - 4); if (!tazeny.pohl && Math.hypot(nx - tazeny.x, ny - tazeny.y) < 3) return;
    const byl = vrstva.obdelnik(p); if (!tazeny.pohl) { tazeny.pohl = true; tazeny.otisk = vrstva.tvar(p).polomer * .8; } p.x = nx; p.y = ny; prekresliPredmety(spoj(byl, vrstva.obdelnik(p))); umistiUpravu(); return;
  }
  if (ruka) { cilRuky = s; return; }
  if (e.pointerType !== 'touch') { kurzor.je = true; const vx = s.x - kurzor.x, vy = s.y - kurzor.y, L = Math.hypot(vx, vy); if (L > 3) { const k = Math.min(.25, L / 90); kurzor.dx += (vx / L - kurzor.dx) * k; kurzor.dy += (vy / L - kurzor.dy) * k; } kurzor.x = s.x; kurzor.y = s.y; }
});
function pust(e) {
  prsty.delete(e.pointerId); if (prsty.size < 2) dvojice = null; posunPohledu = null; cv.classList.remove('drzi');
  if (tazeny) { const t = tazeny; tazeny = null; if (t.pohl) { if (Math.hypot(t.p.x - t.x, t.p.y - t.y) > t.otisk * .3) pisek.otisk(t.x, t.y, t.otisk); const z = pisek.vyzvedni(); if (z) obraz.pisek(z, pisek.v); dokonciKrok(z); polozZvuk(t.p); } umistiUpravu(); }
  pustRuku();
}
cv.addEventListener('pointerup', pust); cv.addEventListener('pointercancel', e => { zrusTah(); pust(e); });
cv.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !ruka) kurzor.je = false; });
let kolo = 0;
cv.addEventListener('wheel', e => { e.preventDefault(); const m = misto(e); if (vybrany && nast.nastroj === 'ruka' && !e.ctrlKey) { const s = doSveta(m.x, m.y); if (Math.hypot(s.x - vybrany.x, s.y - vybrany.y) < vrstva.tvar(vybrany).polomer + 12) { kolo += e.deltaY; if (Math.abs(kolo) > 60) { uprav(kolo > 0 ? 'vpravo' : 'vlevo'); kolo = 0; } return; } } priblizeni(Math.exp(-clamp(e.deltaY, -200, 200) * .0016), m.x, m.y); }, { passive: false });

/* ---------- lístky, sníh, světlušky (plátno nad zahradou) ---------- */
let castice = [], dalsi = 0; const LIMIT = { nic: 0, kvety: 90, listi: 46, snih: 130, svetlusky: 26 };
const BARVY = { kvety: ['#f6cdd8', '#fbe3ea', '#efb4c6'], listi: ['#b8371f', '#d1642a', '#8f2420', '#cf9136'] };
function novaCastice(hned) { const t = nast.pocasi; return { t, x: rnd(-.05, 1.05) * pisek.w, y: rnd(-.05, 1.05) * pisek.h, z: hned ? 0 : 1, v: rnd(.05, .11) * (t === 'snih' ? 1.6 : 1), a: rnd(0, 6.28), va: rnd(-1.4, 1.4), f: rnd(0, 6.28), q: rnd(.75, 1.25), b: Math.floor(rnd(0, 4)), vx: 0, vy: 0, zije: t === 'svetlusky' ? 1e9 : rnd(60, 150), al: 0 }; }
function nastavCastice() { castice = []; const n = LIMIT[nast.pocasi]; if (nast.pocasi !== 'nic' && nast.pocasi !== 'snih') for (let i = 0; i < n * .5; i++) { const c = novaCastice(nast.pocasi !== 'svetlusky'); c.al = 1; castice.push(c); } }
function ometListky(x, y, r, dx, dy) { for (const c of castice) if (c.z <= 0 && c.t !== 'svetlusky') { const ex = c.x - x, ey = c.y - y; if (Math.abs(ex * -dy + ey * dx) < r && Math.abs(ex * dx + ey * dy) < 14) { c.vx = dx * rnd(50, 130) - dy * rnd(-40, 40); c.vy = dy * rnd(50, 130) + dx * rnd(-40, 40); c.va = rnd(-5, 5); } } }
function tikCastic(dt, t) {
  const n = LIMIT[nast.pocasi]; if (castice.length < n && (dalsi -= dt) < 0) { castice.push(novaCastice()); dalsi = nast.pocasi === 'snih' ? rnd(.05, .25) : rnd(.4, 1.8); }
  for (let i = castice.length - 1; i >= 0; i--) { const c = castice[i]; c.zije -= dt; c.al = c.zije < 3 ? Math.max(0, c.zije / 3) : Math.min(1, c.al + dt);
    if (c.t === 'svetlusky') { c.x += Math.sin(t * .31 * c.q + c.f) * 16 * dt; c.y += Math.cos(t * .27 * c.q + c.f * 2) * 16 * dt; continue; }
    if (c.z > 0) { c.z -= c.v * dt * 1.6; const vit = 9 + 7 * Math.sin(t * .4); c.x += (vit + Math.sin(t * 1.7 + c.f) * 17) * dt; c.y += (8 + Math.cos(t * 1.3 + c.f) * 13) * dt; c.a += c.va * dt; if (c.z <= 0 && c.t === 'snih') c.zije = Math.min(c.zije, 5); }
    else if (c.vx || c.vy) { c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; const k = Math.exp(-4 * dt); c.vx *= k; c.vy *= k; if (Math.hypot(c.vx, c.vy) < 2) c.vx = c.vy = 0; }
    if (c.zije <= 0 || c.x > pisek.w * 1.1 || c.y > pisek.h * 1.1) castice.splice(i, 1);
  }
}
const cesty = {};
function tvarListku(t) { if (cesty[t]) return cesty[t]; const p = new Path2D(); if (t === 'kvety') { p.moveTo(0, 7); p.bezierCurveTo(-7, 2, -5, -7, -1.4, -7.4); p.lineTo(0, -5.6); p.lineTo(1.4, -7.4); p.bezierCurveTo(5, -7, 7, 2, 0, 7); } else { const b = [[0, -11], [2, -5.5], [5.5, -8], [5, -3], [10.5, -3.6], [6.4, .6], [8, 4], [3, 3.4], [.8, 5], [.7, 11], [-.7, 11], [-.8, 5], [-3, 3.4], [-8, 4], [-6.4, .6], [-10.5, -3.6], [-5, -3], [-5.5, -8], [-2, -5.5]]; b.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); } return cesty[t] = p; }
let zare = null; function svetluska() { if (zare) return zare; zare = document.createElement('canvas'); zare.width = zare.height = 64; const c = zare.getContext('2d'), r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(250,255,190,1)'); r.addColorStop(.12, 'rgba(226,255,130,.85)'); r.addColorStop(.4, 'rgba(180,230,80,.18)'); r.addColorStop(1, 'rgba(160,220,60,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); return zare; }
let vrchVidet = true;
function kresliVrch(t) {
  const co = !!(castice.length || (kurzor.je || ruka) && nast.nastroj !== 'ruka' && !document.body.classList.contains('rx-necinny')); if (co !== vrchVidet) { vrchVidet = co; vrch.style.visibility = co ? '' : 'hidden'; if (!co) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vrch.width, vrch.height); } } if (!co) return;
  const m = obraz.pohled.mer; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vrch.width, vrch.height); const noc = nast.doba === 'noc', Db = DOBY[nast.doba], az = (Db.az + nast.uhel) * Math.PI / 180, dl = 26 / Math.tan(Db.vys * Math.PI / 180);
  const kresli = (c, stin) => { const X = (c.x + (stin ? -Math.cos(az) * dl * (Math.max(0, c.z) * 1.6 + .06) : 0)) * m + obraz.pohled.x, Y = (c.y + (stin ? -Math.sin(az) * dl * (Math.max(0, c.z) * 1.6 + .06) : 0)) * m + obraz.pohled.y, k = m * c.q * 1.15 * (1 + Math.max(0, c.z) * (stin ? .1 : .5));
    if (c.t === 'snih') { g.globalAlpha = c.al * (stin ? .12 : c.z > 0 ? .95 : .8); g.fillStyle = stin ? '#000' : noc ? '#aeb9d2' : '#fff'; g.beginPath(); g.arc(X, Y, 2.6 * k, 0, 7); g.fill(); return; }
    const pr = c.z > 0 ? .45 + .55 * Math.abs(Math.cos(c.a * 1.7 + c.f)) : 1; g.setTransform(Math.cos(c.a) * k, Math.sin(c.a) * k, -Math.sin(c.a) * k * pr, Math.cos(c.a) * k * pr, X, Y); g.globalAlpha = c.al * (stin ? (c.z > 0 ? .14 : .34) : 1); g.fillStyle = stin ? '#1a1008' : BARVY[c.t][c.b % BARVY[c.t].length]; g.fill(tvarListku(c.t)); if (!stin) { g.globalAlpha *= noc ? .62 : nast.doba === 'den' ? 0 : .12; g.fillStyle = noc ? '#0a1226' : '#7a3a10'; g.fill(tvarListku(c.t)); } g.setTransform(1, 0, 0, 1, 0, 0); };
  if (nast.pocasi === 'svetlusky') { g.globalCompositeOperation = 'lighter'; for (const c of castice) { const p = Math.max(0, Math.sin(t * .9 * c.q + c.f)); if (p < .02) continue; g.globalAlpha = c.al * p * p * (noc ? 1 : .35); const k = 30 * m * c.q; g.drawImage(svetluska(), c.x * m + obraz.pohled.x - k, c.y * m + obraz.pohled.y - k, k * 2, k * 2); } g.globalCompositeOperation = 'source-over'; }
  else { for (const c of castice) if (c.t !== 'snih' || c.z > 0) kresli(c, true); for (const c of castice) kresli(c, false); }
  g.globalAlpha = 1; if ((kurzor.je || ruka) && nast.nastroj !== 'ruka' && !document.body.classList.contains('rx-necinny')) kresliNaradi(m, noc);
}
function kresliNaradi(m, noc) {
  const n = nastroj(), s = n.typ === 'prkno' ? n.sirka / 2 : n.zuby * n.roztec / 2, x = kurzor.x * m + obraz.pohled.x, y = kurzor.y * m + obraz.pohled.y; if (nast.nastroj === 'kruhy' || nast.nastroj === 'prst') { g.setTransform(m, 0, 0, m, x, y); g.strokeStyle = noc ? 'rgba(220,226,255,.75)' : 'rgba(60,34,14,.7)'; g.lineWidth = 2; for (let r = nast.nastroj === 'prst' ? 9 : 10, i = 0; i < (nast.nastroj === 'prst' ? 1 : 3); i++, r += 9) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.globalAlpha = 1 - i * .3; g.stroke(); } g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); return; }
  const a = Math.atan2(kurzor.dy, kurzor.dx), zved = ruka ? 5 : 16; const cast = (stin) => { g.setTransform(Math.cos(a) * m, Math.sin(a) * m, -Math.sin(a) * m, Math.cos(a) * m, x + (stin ? zved * m : 0), y + (stin ? zved * 1.2 * m : 0)); g.fillStyle = g.strokeStyle = stin ? 'rgba(20,10,4,.28)' : noc ? '#6d6350' : '#c9a066'; g.lineCap = 'round';
    g.lineWidth = 7; g.beginPath(); g.moveTo(4, 0); g.lineTo(230, 0); g.stroke(); if (n.typ !== 'prkno') { g.lineWidth = 3.5; g.beginPath(); g.moveTo(58, 0); g.lineTo(4, -s * .55); g.moveTo(58, 0); g.lineTo(4, s * .55); g.stroke(); }
    g.beginPath(); g.roundRect(-5, -s, 11, s * 2, 4); g.fill(); if (stin) return; g.fillStyle = noc ? 'rgba(255,255,255,.12)' : 'rgba(255,236,196,.55)'; g.fillRect(-4, -s + 2, 2.5, s * 2 - 4); g.fillRect(8, -2.4, 220, 1.8);
    if (n.typ !== 'prkno') { g.fillStyle = noc ? '#4e4637' : '#8d6a3c'; for (let i = 0; i < n.zuby; i++) { g.beginPath(); g.roundRect(-9, -s + (i + .5) * n.roztec - 2.6, 13, 5.2, 2.4); g.fill(); } } else { g.fillStyle = 'rgba(80,50,20,.35)'; g.fillRect(1.5, -s + 2, 1.4, s * 2 - 4); } g.fillStyle = noc ? '#3a3428' : '#5d4020'; for (const u of [70, 76, 82]) g.fillRect(u, -4, 2.4, 8); };
  g.globalAlpha = ruka ? .92 : .8; cast(true); cast(false); g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
}

/* ---------- zvuk podle nálady ---------- */
function zvukNalady() {
  const d = nast.doba, p = nast.pocasi, o = { rano: { ptaci: .42, reka: .22 }, den: { ptaci: .3, reka: .24, vitr: .1 }, podvecer: { ptaci: .14, reka: .22, zvonkohra: .16, cvrcci: .08 }, noc: { cvrcci: .3, reka: .22 } }[d];
  if (p === 'snih') { delete o.ptaci; delete o.cvrcci; o.vitr = .24; o.reka = .06; } if (p === 'kvety' || p === 'listi') o.vitr = Math.max(o.vitr || 0, .14); Z.prostredi(o);
  Z.hudba({ stupnice: 'zen', zaklad: d === 'noc' ? 50 : 52, hustota: d === 'noc' ? .6 : .75, nastroje: ['harfa', 'fletna', 'misa'] });
}

/* ---------- lišta ---------- */
function nastavNastroj(n) { nast.nastroj = n; ulozNast(); if (n !== 'ruka') vybrany = null; cv.classList.toggle('ruka', n === 'ruka'); umistiUpravu(); obnovListu(); }
function obnovListu() {
  document.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.n === nast.nastroj))); $('bZpet').disabled = $('pZpet').disabled = !historie.length; $('bVpred').disabled = !vpred.length;
  $('zuby').value = nast.zuby; $('roztec').value = nast.roztec; $('hloubka').value = nast.hloubka; $('rovne').checked = nast.rovne; $('tZuby').textContent = `Zubů: ${nast.zuby}`; $('uhel').value = nast.uhel;
  const oznac = (id, v) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === v))); oznac('doby', nast.doba); oznac('pocasi', nast.pocasi); oznac('pisky', nast.pisek); oznac('tvary', tvar); $('bSvetlo').firstChild.textContent = DOBY[nast.doba].nazev.split(' ')[0] + ' ';
}
const volby = (id, polozky, f) => { for (const [k, t] of polozky) { const b = el('button', { className: 'tl', text: t, onclick: () => f(k) }); b.dataset.k = k; $(id).append(b); } };
const zmenNaladu = (k, v) => { nast[k] = v; ulozNast(); if (k === 'pocasi') nastavCastice(); zvukNalady(); obnovListu(); zmena(); };
async function smiZahodit() { return !zmeneno || !historie.length || await Dialog.potvrd('Začít novou zahradu? Ta současná zmizí, pokud ji nemáš uloženou v Moje zahrady.', { ok: 'Začít znovu', zrus: 'Nechat' }); }
async function ulozene() {
  const s = (await uloziste.cti('seznam')) || [], b = $('ulozene'); b.replaceChildren(); if (!s.length) return;
  for (const z of s) b.append(el('div', {}, el('img', { src: z.nahled || '', alt: '' }), el('button', { className: 'tl', text: z.nazev, title: 'Otevřít zahradu', onclick: async () => { const d = await uloziste.cti('zahrada-' + z.id); RELAX.zavriNabidku(); if (nacti(d)) { nastavCastice(); hlaska(z.nazev); zmena(); } else hlaska('Zahradu se nepodařilo načíst.'); } }), el('button', { className: 'tl', text: '🗑️', title: 'Smazat uloženou zahradu', 'aria-label': 'Smazat', onclick: async () => { if (!await Dialog.potvrd(`Smazat zahradu „${z.nazev}“?`)) return; await uloziste.zapis('seznam', ((await uloziste.cti('seznam')) || []).filter(q => q.id !== z.id)); await uloziste.smaz('zahrada-' + z.id); ulozene(); } })));
}
function snimek(w, h) {                          // zahrada bez okolí obrazovky, i s lístky
  const c = document.createElement('canvas'); c.width = w; c.height = h; const pw = cv.width, ph = cv.height, okr = 40, m = Math.min(w / (pisek.w + 2 * okr), h / (pisek.h + 2 * okr)), po = { mer: m, x: (w - pisek.w * m) / 2, y: (h - pisek.h * m) / 2 }, stary = obraz.pohled, ob = obraz.obrys, je = kurzor.je, vw = vrch.width, vh = vrch.height;
  cv.width = w; cv.height = h; vrch.width = w; vrch.height = h; obraz.pohled = po; obraz.obrys = null; kurzor.je = false; obraz.kresli(stavObrazu(1), w, h, po); kresliVrch(performance.now() / 1000); const x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.drawImage(vrch, 0, 0);
  cv.width = pw; cv.height = ph; vrch.width = vw; vrch.height = vh; obraz.pohled = stary; obraz.obrys = ob; kurzor.je = je; spinavo = true; return c;
}
async function ulozJako() {
  RELAX.zavriNabidku(); const nazev = await Dialog.zeptej('Jak se zahrada jmenuje?', 'Zahrada ' + new Date().toLocaleDateString('cs-CZ')); if (nazev === null || nazev === undefined || nazev === false) return;
  const id = Date.now().toString(36), k = snimek(288, 180).toDataURL('image/webp', .8), s = (await uloziste.cti('seznam')) || []; s.unshift({ id, nazev: String(nazev).trim() || 'Zahrada', nahled: k });
  const ok = await uloziste.zapis('zahrada-' + id, data()) && await uloziste.zapis('seznam', s); hlaska(ok ? 'Zahrada je uložená.' : 'Uložit se nepodařilo, prohlížeč nemá místo.');
}

/* ---------- smyčka ---------- */
const lampy = () => predmety.filter(p => D[p.typ].svetlo).map(p => ({ x: p.x, y: p.y, z: 21 * p.vel, sila: D[p.typ].svetlo * p.vel }));
const stavObrazu = pl => ({ doba: nast.doba, uhel: nast.uhel, pisek: nast.pisek, snih: nast.pocasi === 'snih' ? .5 : 0, lampy: lampy(), plamen: pl, max: Math.max(16, ...predmety.map(p => vrstva.tvar(p).max + 12)) });
let plamenCas = 0, plamen = 1;
function krokSmycky(dt, t) {
  if (!pisek) return;
  if (prace && prace.krok(dt)) ukonciPraci(); hrabejDal();
  const z = pisek.vyzvedni(); if (z) { obraz.pisek(z, pisek.v); if (ruka) zmenaTahu = zmenaTahu ? spoj(zmenaTahu, z) : z; else if (prace) prace.z = prace.z ? spoj(prace.z, z) : z; if (!spinavo) { const o = 6 + nast.roztec * .32 / Math.tan(DOBY[nast.doba].vys * Math.PI / 180); obraz.kresli(stavObrazu(plamen), cv.width, cv.height, obraz.pohled, [z.x0 - o, z.y0 - o, z.x1 + o, z.y1 + o]); } }
  if (nast.doba === 'noc' && !RELAX.pomalu && (plamenCas -= dt) < 0) { plamenCas = .16; plamen = .94 + .07 * Math.sin(t * 5.1) * Math.sin(t * 2.3) + rnd(-.015, .015); if (!spinavo) for (const l of lampy()) { const r = 230 * l.sila; obraz.kresli(stavObrazu(plamen), cv.width, cv.height, obraz.pohled, [l.x - r, l.y - r, l.x + r, l.y + r]); } }
  if (spinavo) { spinavo = false; obraz.kresli(stavObrazu(plamen)); }
  if (!RELAX.pomalu || castice.length < LIMIT[nast.pocasi]) tikCastic(dt, t); kresliVrch(t);
}

/* ---------- start ---------- */
async function start() {
  const nac = window.NACITANI || { plan() {}, hotovo() {} }; nac.plan({ obraz: 800, zahrada: 320 }); await RELAX.krok('obraz', 'Prosévám písek…');
  try { obraz = new Obraz(cv); if (obraz.ok) await obraz.pripravPo(); } catch (e) { obraz = { ok: false }; console.error(e); }
  if (!obraz.ok) { $('bezGl').hidden = false; nac.hotovo(); return; }
  obraz.poObnove = () => { obraz.rozmer(pisek.w, pisek.h); obraz.pisek(cele(), pisek.v); obraz.predmety(cele(), vrstva.vyska, vrstva.barva); spinavo = true; };
  RELAX.scena({ scena: $('scena'), tlacitko: $('bCela') }); RELAX.zvukTlacitko($('bZvuk'));
  for (const [t, p] of [['bHrabe', 'nHrabe'], ['bPridat', 'nPridat'], ['bZahradnik', 'nZahradnik'], ['bZahrady', 'nZahrady'], ['bSvetlo', 'nSvetlo'], ['bPomoc', 'nPomoc']]) RELAX.nabidka($(t), $(p), { pred: p === 'nZahrady' ? ulozene : p === 'nPridat' ? nahledy : null });
  document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => nastavNastroj(b.dataset.n));
  for (const k of ['zuby', 'roztec', 'hloubka', 'uhel']) $(k).oninput = e => { nast[k] = +e.target.value; ulozNast(); obnovListu(); spinavo = true; }; $('rovne').onchange = e => { nast.rovne = e.target.checked; ulozNast(); };
  volby('doby', Object.entries(DOBY).map(([k, d]) => [k, d.nazev]), k => zmenNaladu('doba', k)); volby('pocasi', Object.entries(POCASI), k => zmenNaladu('pocasi', k)); volby('pisky', Object.entries(PISKY).map(([k, d]) => [k, d.nazev]), k => zmenNaladu('pisek', k));
  for (const k in VZORY) $('vzory').append(el('button', { className: 'tl', text: VZORY[k], onclick: () => { RELAX.zavriNabidku(); zahradnik(k); } }));
  for (const k in PREDLOHY) $('predlohy').append(el('button', { className: 'tl', text: PREDLOHY[k].nazev, title: PREDLOHY[k].pop, onclick: async () => { RELAX.zavriNabidku(); if (!await smiZahodit()) return; if (PREDLOHY[k].pocasi !== nast.pocasi) { nast.pocasi = PREDLOHY[k].pocasi; ulozNast(); nastavCastice(); zvukNalady(); } zaloz(k); } }));
  volby('tvary', Object.entries(TVARY).map(([k, t]) => [k, t[0]]), async k => { if (k === tvar) return; RELAX.zavriNabidku(); if (await smiZahodit()) zaloz('tri', k); });
  for (const k in D) { const b = el('button', { className: 'tl', onclick: () => { RELAX.zavriNabidku(); pridej(k); } }, el('canvas', { width: 128, height: 128 }), el('span', { text: D[k].nazev.replace(/^\S+ /, '') })); b.dataset.typ = k; $('zbozi').append(b); }
  $('uprava').addEventListener('click', e => { const b = e.target.closest('button'); if (b) uprav(b.dataset.u); });
  $('bZpet').onclick = $('pZpet').onclick = () => krok(historie, vpred); $('bVpred').onclick = () => krok(vpred, historie); $('bUloz').onclick = ulozJako;
  $('bObrazek').onclick = () => { RELAX.zavriNabidku(); const s = 2400 / Math.max(pisek.w, pisek.h); RELAX.ulozObrazek(snimek(Math.round((pisek.w + 80) * s), Math.round((pisek.h + 80) * s)), 'zenova-zahrada'); };
  const den = new Date(); $('namet').textContent = NAMETY[(den.getFullYear() * 372 + den.getMonth() * 31 + den.getDate()) % NAMETY.length];
  addEventListener('keydown', e => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox') return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey) { if (k === 'z') { e.preventDefault(); e.shiftKey ? krok(vpred, historie) : krok(historie, vpred); } else if (k === 'y') { e.preventDefault(); krok(vpred, historie); } return; } if (e.altKey) return;
    const c = /^(Digit|Numpad)([0-5])$/.exec(e.code); if (c) { if (c[2] === '0') { zoom = 1; umistiPohled(); } else nastavNastroj(['hrabe', 'prst', 'kruhy', 'prkno', 'ruka'][c[2] - 1]); }
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') { nast.zuby = clamp(nast.zuby + (e.code === 'BracketRight' ? 1 : -1), 2, 15); ulozNast(); obnovListu(); } else if ((k === 'delete' || k === 'backspace') && vybrany) uprav('smaz');
  });
  const d = await uloziste.cti('aktualni'); await RELAX.krok('zahrada', 'Pokládám kameny a hrabu první řádky…'); novaPlocha('siroka');
  RELAX.platno(cv, (w, h, r) => { W = w; H = h; dpr = r; vrch.width = cv.width; vrch.height = cv.height; umistiPohled(); });
  if (!nacti(d)) { zaloz('javor', W < H * .8 ? 'svitek' : 'siroka', true); hlaska('Táhni po písku a hrabej.', 6); } zmeneno = 0; nastavCastice(); zvukNalady(); nastavNastroj(nast.nastroj); RELAX.smycka(krokSmycky);
}
let nahledyJsou = false;
function nahledy() { if (nahledyJsou) return; nahledyJsou = true; for (const b of $('zbozi').children) { const t = vyrob(b.dataset.typ, 4, Math.min(1, 58 / D[b.dataset.typ].r), .3), c = b.querySelector('canvas'), x = c.getContext('2d'), o = document.createElement('canvas'); o.width = o.height = t.n; const im = new ImageData(t.n, t.n); for (let j = 1; j < t.n - 1; j++) for (let i = 1; i < t.n - 1; i++) { const k = j * t.n + i; if (!t.vyska[k]) continue; const s = clamp(1.02 + (t.vyska[k + 1] - t.vyska[k - 1] + t.vyska[k + t.n] - t.vyska[k - t.n]) * .11, .35, 1.6); for (let q = 0; q < 3; q++) im.data[k * 4 + q] = t.barva[k * 4 + q] * s; im.data[k * 4 + 3] = 255; } o.getContext('2d').putImageData(im, 0, 0); const m = Math.min(1, 124 / (t.polomer * 2)); x.drawImage(o, 64 - t.n * m / 2, 64 - t.n * m / 2, t.n * m, t.n * m); } }
window.ZEN = { nast, start, zahradnik, zaloz, kruhy, pridej, uprav, uloz, snimek, krok: dt => krokSmycky(dt, performance.now() / 1000), hotovo: () => dokonciPraci(), nalada: zmenNaladu, get pisek() { return pisek; }, get predmety() { return predmety; }, get obraz() { return obraz; }, get castice() { return castice; }, naObraz, doSveta, stav: () => ({ predmetu: predmety.length, historie: historie.length, vpred: vpred.length, zoom, tvar, prace: !!prace, tah: !!ruka }) };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
