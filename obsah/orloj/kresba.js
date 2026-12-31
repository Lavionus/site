/* ============================================================
   orloj/kresba.js – vrstvy orloje na plátno (ORLOJ_KRESBA).
   Každá vrstva se nakreslí jednou v základní poloze a stránka ji pak jen otáčí (CSS transform), pohyb tedy nic nestojí.
   Jednotka: rovník = 1, vnější okraj = OKRAJ. Úhly ve stupních od svislice ve směru hodin.
   ============================================================ */
(function () {
'use strict';
const O = window.ORLOJ, RAD = Math.PI / 180, TAU = Math.PI * 2;
const OKRAJ = 2.2, R_RAK = O.polomer(23.44), R_KOZ = O.polomer(-23.44), R_RIM = 1.8, R_CES = 2.08, BETA = -11;
const F_RIM = "'Orloj Cinzel', 'Times New Roman', serif", F_GOT = "'Orloj Svabach', 'Times New Roman', serif";
/* malá písmena Cinzel Decorative jsou hladké verzálky, velká mají ozdobné tahy a splývají */
const RIMSKE = ['i', 'ii', 'iii', 'iiii', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
const nahodne = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mix = (a, b, k) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), c = s => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k); return `rgb(${c(16)},${c(8)},${c(0)})`; };

/* plátno se středem v počátku, jednotka = rovník, y dolů */
function priprav(platno, N) { platno.width = platno.height = N; const c = platno.getContext('2d'); c.setTransform(N / 2 / OKRAJ, 0, 0, N / 2 / OKRAJ, N / 2, N / 2); return c; }
function zlato(c, r, svisle) {
  const g = svisle ? c.createLinearGradient(-r, 0, r, 0) : c.createLinearGradient(-r, -r, r, r);
  [[0, '#fff0b0'], [.18, '#d9a93f'], [.38, '#f7dd8c'], [.55, '#a8741d'], [.72, '#f0cd70'], [.88, '#8d5c14'], [1, '#e6bb55']].forEach(([k, b]) => g.addColorStop(k, b)); return g;
}
const kruh = (c, r, x = 0, y = 0) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
function mezikruzi(c, r1, r2) { c.beginPath(); c.arc(0, 0, r2, 0, TAU); c.arc(0, 0, r1, 0, TAU, true); }
/* zlatá linka se stínem */
function linka(c, cesta, sirka, barva) { c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = sirka * 1.9; c.beginPath(); cesta(); c.stroke(); c.strokeStyle = barva; c.lineWidth = sirka; c.beginPath(); cesta(); c.stroke(); }
/* text na poloměru r pod úhlem; hlava písmen ven */
function napis(c, s, uhel, r, vel, pismo, barva, obrys) {
  c.save(); c.rotate(uhel * RAD); c.translate(0, -r); c.scale(vel / 100, vel / 100); c.font = `100px ${pismo}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const m = c.measureText(s), y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  if (obrys) { c.lineJoin = 'round'; c.lineWidth = 10; c.strokeStyle = obrys; c.strokeText(s, 0, y); } c.fillStyle = barva; c.fillText(s, 0, y); c.restore();
}
/* text po oblouku se středem (0, sy), začíná se od středu nápisu */
function napisObloukem(c, s, sy, r, uhel, vel, pismo, barva, mezera = 1.12) {
  c.save(); c.translate(0, sy); c.font = `100px ${pismo}`; const w = [...s].map(z => c.measureText(z).width * vel / 100 * mezera), celkem = w.reduce((a, b) => a + b, 0); let x = -celkem / 2;
  [...s].forEach((z, i) => { const u = uhel + (x + w[i] / 2) / r / RAD; x += w[i]; c.save(); c.rotate(u * RAD); c.translate(0, -r); c.scale(vel / 100, vel / 100); c.textAlign = 'center'; c.fillStyle = barva; c.fillText(z, 0, 34); c.restore(); }); c.restore();
}
/* jemná zrnitost, ať plochy nevypadají jako z plastu */
function zrno(c, N, sila, semeno = 7) {
  const r = nahodne(semeno), v = 160, p = document.createElement('canvas'); p.width = p.height = v; const q = p.getContext('2d'), d = q.createImageData(v, v);
  for (let i = 0; i < d.data.length; i += 4) { const x = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = x; d.data[i + 3] = 255; } q.putImageData(d, 0, 0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'overlay'; c.globalAlpha = sila; c.fillStyle = c.createPattern(p, 'repeat'); c.fillRect(0, 0, N, N); c.restore();
}

/* ---------- 1. pevná deska ---------- */
function deska(platno, N, sirka = O.SIRKA) {
  const c = priprav(platno, N), z = zlato(c, R_RAK);
  // obruba
  mezikruzi(c, R_CES - .01, OKRAJ - .01); c.fillStyle = zlato(c, OKRAJ); c.fill(); for (const r of [R_CES + .012, 2.14, OKRAJ - .02]) { kruh(c, r); c.strokeStyle = 'rgba(60,34,4,.65)'; c.lineWidth = .012; c.stroke(); }
  for (let u = 0; u < 360; u += 7.5) { kruh(c, .016, 2.11 * Math.sin(u * RAD), -2.11 * Math.cos(u * RAD)); c.fillStyle = '#5a3708'; c.fill(); }
  kruh(c, R_CES); c.fillStyle = '#0b0b0f'; c.fill();
  // obloha
  c.save(); kruh(c, R_RAK); c.clip();
  const obloha = c.createRadialGradient(0, -1.9, .1, 0, -.7, 1.9); obloha.addColorStop(0, '#1d5c9e'); obloha.addColorStop(.6, '#2f7ab8'); obloha.addColorStop(1, '#4d9acb'); c.fillStyle = obloha; c.fillRect(-2, -2, 4, 4);
  const disk = h => { const k = O.kruhVysky(h, sirka); c.beginPath(); c.arc(0, -k.stred, k.r, 0, TAU); };
  const mez = Math.min(26, sirka - 6); for (let h = mez; h > 0; h -= .5) { disk(h); c.fillStyle = `rgba(247,214,150,${.034 * (1 - h / mez)})`; c.fill(); }
  const pasy = [[0, '#e9a24a'], [-3, '#d4702c'], [-8, '#9c3b22'], [-13, '#4d1c22'], [-18, '#120d1c']];
  for (let h = 0; h >= -18; h -= .5) { let i = 0; while (i < pasy.length - 2 && h < pasy[i + 1][0]) i++; disk(h); c.fillStyle = mix(pasy[i][1], pasy[i + 1][1], (pasy[i][0] - h) / (pasy[i][0] - pasy[i + 1][0])); c.fill(); }
  disk(-18); c.save(); c.clip(); const noc = c.createRadialGradient(0, .7, .1, 0, .6, 1); noc.addColorStop(0, '#0a0c1d'); noc.addColorStop(1, '#141128'); c.fillStyle = noc; c.fillRect(-2, -2, 4, 4);
  const r = nahodne(1410); for (let i = 0; i < 130; i++) { const x = r() * 3 - 1.5, y = r() * 2 - .4, v = .003 + r() * r() * .009; kruh(c, v, x, y); c.fillStyle = `rgba(255,${225 + r() * 30 | 0},${170 + r() * 70 | 0},${.35 + r() * .6})`; c.fill(); } c.restore();
  zrno(c, N, .09);
  // nerovné hodiny: každý světlý oblouk ode dne východu do západu dělí na 12 dílů
  for (let k = 1; k < 12; k++) linka(c, () => { for (let d = -23.44; d <= 23.45; d += 1.172) { const H0 = O.zapad(d, sirka), [x, y] = O.bod(-H0 + 2 * H0 * k / 12, d); c.lineTo(x, y); } }, .011, z);
  for (const [r0, s] of [[R_KOZ, .011], [1, .011]]) linka(c, () => c.arc(0, 0, r0, 0, TAU), s, z);
  linka(c, () => { const k = O.kruhVysky(0, sirka); c.arc(0, -k.stred, k.r, 0, TAU); }, .018, z); linka(c, () => { const k = O.kruhVysky(-18, sirka); c.arc(0, -k.stred, k.r, 0, TAU); }, .01, z);
  for (let k = 0; k < 12; k++) { const H0 = O.zapad(20, sirka); napis(c, String(k + 1), -H0 + 2 * H0 * (k + .5) / 12, 1.405, .115, F_RIM, '#0d2340', 'rgba(255,240,200,.55)'); }
  const napisVysky = (s, h, d, strana, vel) => { const H = strana * O.zapad(d, sirka, h), [x, y] = O.bod(H, d), k = O.kruhVysky(h, sirka); if (!isFinite(k.stred)) return; napisObloukem(c, s, -k.stred, k.r, Math.atan2(x, -(y + k.stred)) / RAD, vel, F_RIM, 'rgba(255,226,160,.95)'); };
  for (const [a, b, s] of [['ortvs', 'avrora', -1], ['occasvs', 'crepvscvlvm', 1]]) { napisVysky(a, -3.4, 9, s, .088); napisVysky(b, -11.5, 7, s, .088); }
  // Země uprostřed: Praha je střed světa
  c.save(); kruh(c, .262); c.clip(); const more = c.createRadialGradient(-.08, -.1, .02, 0, 0, .27); more.addColorStop(0, '#5fa6cf'); more.addColorStop(1, '#1a4a78'); c.fillStyle = more; c.fillRect(-.3, -.3, .6, .6);
  zeme(c, sirka, O.DELKA, .262); c.restore(); linka(c, () => c.arc(0, 0, .262, 0, TAU), .016, z);
  c.restore();
  // římský prstenec
  mezikruzi(c, R_RAK, R_RIM); const m = c.createRadialGradient(0, 0, R_RAK, 0, 0, R_RIM); m.addColorStop(0, '#0f1c38'); m.addColorStop(.5, '#1d3462'); m.addColorStop(1, '#0d1830'); c.fillStyle = m; c.fill();
  for (let i = 0; i < 288; i++) { const v = i % 12 === 0 ? .062 : i % 6 === 0 ? .045 : i % 3 === 0 ? .032 : .016, u = i * 1.25 * RAD; c.strokeStyle = i % 3 ? 'rgba(236,200,110,.55)' : '#ecc86e'; c.lineWidth = i % 12 ? .006 : .014; c.beginPath(); c.moveTo(R_RAK * Math.sin(u), -R_RAK * Math.cos(u)); c.lineTo((R_RAK + v) * Math.sin(u), -(R_RAK + v) * Math.cos(u)); c.stroke(); }
  for (let i = 0; i < 24; i++) napis(c, RIMSKE[i % 12], (i + 1) * 15 + 180, 1.685, .15, F_RIM, '#f3d27c', 'rgba(0,0,0,.5)');
  linka(c, () => c.arc(0, 0, R_RAK, 0, TAU), .018, z); linka(c, () => c.arc(0, 0, R_RIM, 0, TAU), .018, zlato(c, R_RIM));
}
/* hrubé obrysy pevnin (délka, šířka) – jen Evropa a okolí v ortografickém průmětu se středem v Praze */
const PEVNINY = ['-9,37 -9,43 -2,43.5 -1.5,46 -4.5,48.5 2,51 8,54 8,57 10.5,57.5 11,54.5 20,54.5 22,57.5 29,60 22,60 21.5,63 25,65.5 21,65.5 17,61 19,60 16.5,56.5 13,55.5 11,59 6,58.5 5,62 14,68 25,71 41,67 60,69 90,75 130,72 140,55 122,40 122,30 108,20 105,9 98,8 97,17 90,22 80,15 77,8 72,20 66,25 57,26 50,30 56,24 58,20 45,13 40,20 34,28 35,32 36,36 30,36.5 27,37 26.5,40 31,41 41,41 37,45 34,44.5 33,46 29,45 28,41.5 24,40.5 24,38 22.5,36.5 20,40 19.5,42 13.5,45.5 12.5,44 18.5,40 16,38 15.5,40 10,44 3,43 0,39.5 -2,37 -6,36', '-6,35.5 10,37 11,33.5 20,31 32,31 43,12 51,12 40,-5 40,-16 32,-28 20,-35 14,-22 9,-1 9,4 -8,4.5 -17,15 -10,30', '-5.5,50 1.5,51 1.5,53 -2,56 -3,58.5 -6,58 -3,54.5 -5,52', '-10,52 -6,52 -6,55 -9.5,54', '-24,65.5 -14,65 -18,63.5 -23,64', '-45,60 -20,70 -20,80 -60,82 -70,77 -54,68', '-56,52 -64,60 -80,63 -95,60 -90,70 -120,70 -160,70 -140,60 -122,45 -98,25 -81,26 -75,38 -66,45', '45,-13 50,-16 47,-25 44,-22', '9,39 9,41 9.7,43 9.7,39', '12.5,38 15.5,38.2 15,36.7', '130,32 140,36 142,43 145,44 140,41 136,35'].map(s => s.split(' ').map(b => b.split(',').map(Number)));
function zeme(c, sirka, delka, R) {
  const sf = Math.sin(sirka * RAD), cf = Math.cos(sirka * RAD), pr = (l, f) => { const a = (l - delka) * RAD, b = f * RAD, k = sf * Math.sin(b) + cf * Math.cos(b) * Math.cos(a); let x = Math.cos(b) * Math.sin(a), y = cf * Math.sin(b) - sf * Math.cos(b) * Math.cos(a); if (k < 0) { const n = Math.hypot(x, y) || 1; x /= n; y /= n; } return [x * R, -y * R, k]; };
  for (const p of PEVNINY) { c.beginPath(); const b = p.map(q => pr(...q)); if (b.every(q => q[2] < 0)) continue; b.forEach(q => c.lineTo(q[0], q[1])); c.closePath(); c.fillStyle = '#c9ad6a'; c.fill(); c.strokeStyle = '#6d4d1c'; c.lineWidth = .003; c.stroke(); }
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = .0025;
  const cara = f => { c.beginPath(); let pred = false; for (let i = 0; i <= 90; i++) { const q = pr(...f(i)); if (q[2] < 0) { pred = false; continue; } if (pred) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); pred = true; } c.stroke(); };
  for (let l = -180; l < 180; l += 30) cara(i => [l, -90 + i * 2]); for (let f = -60; f < 90; f += 30) cara(i => [-180 + i * 4, f]);
  kruh(c, .011); c.fillStyle = '#b01818'; c.fill();
}

/* ---------- 2. prstenec staročeského času (24 nahoře) ---------- */
function cesky(platno, N) {
  const c = priprav(platno, N); mezikruzi(c, R_RIM + .012, R_CES - .004); const g = c.createRadialGradient(0, 0, R_RIM, 0, 0, R_CES); g.addColorStop(0, '#15120f'); g.addColorStop(.5, '#26201b'); g.addColorStop(1, '#0c0a08'); c.fillStyle = g; c.fill();
  for (let i = 0; i < 96; i++) { const u = i * 3.75 * RAD, v = i % 4 ? .022 : .05; c.strokeStyle = '#e4bd62'; c.lineWidth = i % 4 ? .006 : .014; c.beginPath(); c.moveTo((R_RIM + .015) * Math.sin(u), -(R_RIM + .015) * Math.cos(u)); c.lineTo((R_RIM + .015 + v) * Math.sin(u), -(R_RIM + .015 + v) * Math.cos(u)); c.stroke(); }
  for (let i = 1; i <= 24; i++) napis(c, String(i), i * 15, 1.965, .175, F_GOT, i === 24 ? '#ffe9a6' : '#efc866', 'rgba(0,0,0,.6)');
  linka(c, () => c.arc(0, 0, R_CES - .012, 0, TAU), .012, zlato(c, R_CES));
}

/* ---------- 3. zvěrokruh (jarní bod nahoře) ---------- */
/* znaky v poli 24×24 kreslené čárou – písmo by je místy nahradilo barevnými obrázky */
const ZNAKY = [
  'M12 21V9C12 4 9 3 7 3S3 5 3 7.5 5 11 6.5 10.5M12 9c0-5 3-6 5-6s4 2 4 4.5-2 3.5-3.5 3', 'M4 3c1 5 4 6 8 6s7-1 8-6M12 9a6 6 0 1 0 .01 0', 'M4 3c5 2.5 11 2.5 16 0M4 21c5-2.5 11-2.5 16 0M8.5 4.5v15M15.5 4.5v15', 'M21 8C17 3 8 3 4 7M7 6a3 3 0 1 0 .01 0M3 16c4 5 13 5 17 1M17 12a3 3 0 1 0 .01 0',
  'M7 12a3 3 0 1 0 .01 0M9.5 13.5C8 9 6.5 8 7.5 5.5 9 2 16 2 16.5 6.5 17 10 13 15 13.5 19c.3 2.5 4 2.5 5.5 0', 'M3 4c2 0 2.5 1 2.5 3v11M5.5 7c1-3 5-3 5 0v11M10.5 7c1-3 5-3 5 0v9c0 3 2 4 5 5M15.5 11c2-4 6-2 4.5 2-1 3-4 5-7 7', 'M3 20h18M3 15.5h6C5 11 7 5 12 5s7 6 3 10.5h6', 'M3 4c2 0 2.5 1 2.5 3v11M5.5 7c1-3 5-3 5 0v11M10.5 7c1-3 5-3 5 0v9c0 3 2 4 5 3.5M18.5 17l2.5 2.5-2.5 2.5',
  'M4 20L20 4M12.5 4H20v7.5M6 11l7 7', 'M3 4c3 0 4 3 4 6v7M7 10c0-6 6-7 6-1v7c0 3-1 5-3.5 5.5M13 15a3.7 3.7 0 1 1 .5 4', 'M3 10l3.5-3 3.5 3 3.5-3L17 10l3.5-3M3 17l3.5-3 3.5 3 3.5-3 3.5 3 3.5-3', 'M5 3c4 5 4 13 0 18M19 3c-4 5-4 13 0 18M4 12h16'].map(d => new Path2D(d));
function znak(c, i, vel, barva, sirka = 2) { c.save(); c.scale(vel / 24, vel / 24); c.translate(-12, -12); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = barva; c.lineWidth = sirka; c.stroke(ZNAKY[i]); c.restore(); }
const E_ZV = 23.44, bz = (l, b) => O.bodZverokruhu(l, b, E_ZV);
function kruznice(b) { const p = bz(90, b), q = bz(270, b); return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, r: Math.hypot(p[0] - q[0], p[1] - q[1]) / 2 }; }
function zverokruh(platno, N) {
  const c = priprav(platno, N), A = kruznice(0), B = kruznice(BETA), z = zlato(c, 1.6), obrys = () => { c.beginPath(); c.arc(A.x, A.y, A.r, 0, TAU); c.arc(B.x, B.y, B.r, 0, TAU, true); };
  // ramena k hřídeli
  c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = N * .012;
  for (const l of [0, 90, 180, 270]) { const [x, y] = bz(l, BETA); c.beginPath(); c.moveTo(0, 0); c.lineTo(x, y); c.lineWidth = .04; c.strokeStyle = z; c.stroke(); }
  obrys(); c.fillStyle = '#10251f'; c.fill(); c.restore();
  obrys(); c.save(); c.clip(); const ZIVLY = ['#6e2118', '#3f3a16', '#1a4552', '#173a63'];
  for (let i = 0; i < 12; i++) { c.beginPath(); for (let k = 0; k <= 15; k++) c.lineTo(...bz(i * 30 + k * 2, 1)); for (let k = 15; k >= 0; k--) c.lineTo(...bz(i * 30 + k * 2, BETA - 1)); c.closePath(); c.fillStyle = ZIVLY[i % 4]; c.fill(); }
  zrno(c, N, .13, 3); c.restore();
  for (let l = 0; l < 360; l += 1) { const v = l % 30 === 0 ? BETA : l % 10 === 0 ? -2.6 : l % 5 === 0 ? -1.9 : -1.1; c.strokeStyle = l % 5 ? 'rgba(243,210,124,.6)' : '#f3d27c'; c.lineWidth = l % 30 ? .005 : .013; c.beginPath(); c.moveTo(...bz(l, 0)); c.lineTo(...bz(l, v)); c.stroke(); }
  linka(c, () => c.arc(A.x, A.y, A.r, 0, TAU), .018, z); linka(c, () => c.arc(B.x, B.y, B.r, 0, TAU), .016, z);
  for (let i = 0; i < 12; i++) { const [x, y] = bz(i * 30 + 15, BETA * .6), [x2, y2] = bz(i * 30 + 15, BETA), s = Math.hypot(...[0, 1].map(k => bz(i * 30 + 15, 0)[k] - [x2, y2][k])); c.save(); c.translate(x, y); c.rotate(Math.atan2(x - x2, -(y - y2))); c.translate(0, .006); znak(c, i, s * .56, 'rgba(0,0,0,.55)', 4.4); znak(c, i, s * .56, '#ffe39a', 2.3); c.restore(); }
  // hvězdička u jarního bodu = ukazatel hvězdného času
  linka(c, () => { c.moveTo(0, -1); c.lineTo(0, -1.22); }, .02, z); hvezda(c, 0, -1.27, .085, 6, zlato(c, .1));
}
function hvezda(c, x, y, r, n, barva) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const u = i * Math.PI / n, k = i % 2 ? r * .45 : r; c.lineTo(x + k * Math.sin(u), y - k * Math.cos(u)); } c.closePath(); c.save(); c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 5; c.fillStyle = '#e9bd4e'; c.fill(); c.restore(); c.lineWidth = .008; c.strokeStyle = '#7d5210'; c.stroke(); }

/* ---------- 4. ručky ---------- */
function ruckaSlunce(platno, N) {
  const c = priprav(platno, N), z = zlato(c, .09, true); c.save(); c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = N * .012; c.fillStyle = z; c.strokeStyle = '#6b4408'; c.lineWidth = .008;
  c.beginPath(); c.moveTo(-.03, .5); c.lineTo(.03, .5); c.lineTo(.024, -1.46); c.lineTo(-.024, -1.46); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(0, .42); c.bezierCurveTo(-.14, .5, -.1, .66, 0, .6); c.bezierCurveTo(.1, .66, .14, .5, 0, .42); c.fill(); c.stroke();
  // zlatá ruka s nataženým ukazovákem
  c.beginPath(); c.moveTo(-.045, -1.44); c.lineTo(-.062, -1.5); c.quadraticCurveTo(-.1, -1.55, -.082, -1.6); c.quadraticCurveTo(-.062, -1.585, -.05, -1.56); c.lineTo(-.046, -1.64); c.lineTo(-.03, -1.84); c.quadraticCurveTo(-.014, -1.872, .002, -1.84); c.lineTo(.006, -1.64); c.quadraticCurveTo(.03, -1.66, .036, -1.625); c.quadraticCurveTo(.062, -1.635, .064, -1.6); c.quadraticCurveTo(.088, -1.595, .084, -1.56); c.quadraticCurveTo(.09, -1.5, .045, -1.44); c.closePath(); c.fill(); c.stroke(); c.restore();
  c.strokeStyle = 'rgba(90,55,8,.8)'; c.lineWidth = .006; for (const x of [.008, .036, .062]) { c.beginPath(); c.moveTo(x, -1.62); c.lineTo(x - .002, -1.555); c.stroke(); }
  c.fillStyle = '#7a1c1c'; c.fillRect(-.05, -1.46, .1, .035); kruh(c, .075); c.fillStyle = zlato(c, .08); c.fill(); c.stroke(); kruh(c, .03); c.fillStyle = '#5a3708'; c.fill();
}
function ruckaMesice(platno, N) {
  const c = priprav(platno, N); c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = N * .01; const g = c.createLinearGradient(-.04, 0, .04, 0); g.addColorStop(0, '#75828f'); g.addColorStop(.45, '#f1f5f8'); g.addColorStop(1, '#6a7784'); c.fillStyle = g; c.strokeStyle = '#2f3a45'; c.lineWidth = .007;
  c.beginPath(); c.moveTo(-.022, .4); c.lineTo(.022, .4); c.lineTo(.018, -1.6); c.lineTo(0, -1.68); c.lineTo(-.018, -1.6); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(0, .47, .09, .35 * Math.PI, 1.65 * Math.PI); c.arc(.05, .47, .075, 1.55 * Math.PI, .45 * Math.PI, true); c.closePath(); c.fill(); c.stroke(); c.restore();
  c.lineWidth = .007; c.strokeStyle = '#2f3a45'; kruh(c, .05); c.fillStyle = g; c.fill(); c.stroke();
}
/* Slunce a Měsíc: vlastní malá plátna, stránka je posouvá po ručce */
function znakSlunce(platno, N) {
  platno.width = platno.height = N; const c = platno.getContext('2d'); c.setTransform(N / 2, 0, 0, N / 2, N / 2, N / 2); c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = N * .05;
  c.beginPath(); for (let i = 0; i < 32; i++) { const u = i * Math.PI / 16, r = i % 2 ? .56 : i % 4 ? .8 : .95; c.lineTo(r * Math.sin(u), -r * Math.cos(u)); } c.closePath(); const g = c.createRadialGradient(0, 0, .3, 0, 0, .95); g.addColorStop(0, '#ffd95e'); g.addColorStop(1, '#c47a12'); c.fillStyle = g; c.fill(); c.restore();
  kruh(c, .55); const t = c.createRadialGradient(-.18, -.2, .05, 0, 0, .56); t.addColorStop(0, '#fff6c4'); t.addColorStop(.6, '#f6c944'); t.addColorStop(1, '#c98a1c'); c.fillStyle = t; c.fill(); c.strokeStyle = '#7a4a08'; c.lineWidth = .035; c.stroke();
  c.lineCap = 'round'; c.lineWidth = .04; c.beginPath(); c.arc(-.19, -.1, .075, 0, Math.PI); c.moveTo(.265, -.1); c.arc(.19, -.1, .075, 0, Math.PI); c.moveTo(-.3, -.22); c.quadraticCurveTo(-.19, -.3, -.09, -.21); c.moveTo(.3, -.22); c.quadraticCurveTo(.19, -.3, .09, -.21); c.moveTo(.02, -.12); c.lineTo(-.04, .1); c.lineTo(.04, .11); c.moveTo(-.16, .24); c.quadraticCurveTo(0, .37, .16, .24); c.stroke();
  c.fillStyle = 'rgba(214,90,40,.35)'; kruh(c, .08, -.3, .1); c.fill(); kruh(c, .08, .3, .1); c.fill();
}
/* koule napůl stříbrná a napůl černá, otáčí se kolem ručky; el = elongace, dorůstá → svítí strana ve směru pohybu Slunce (vpravo) */
function mesicKoule(platno, N, el) {
  if (platno.width !== N) platno.width = platno.height = N; const c = platno.getContext('2d'); c.setTransform(N / 2, 0, 0, N / 2, N / 2, N / 2); c.clearRect(-1, -1, 2, 2); const R = .8, k = Math.cos(el * RAD), vpravo = O.n360(el) < 180 ? 1 : -1;
  c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = N * .06; kruh(c, R); c.fillStyle = '#14161f'; c.fill(); c.restore();
  c.save(); c.scale(vpravo, 1); c.beginPath(); c.arc(0, 0, R, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, R * Math.abs(k), R, 0, Math.PI / 2, Math.PI * 1.5, k > 0); c.closePath(); c.clip(); c.scale(vpravo, 1);
  c.fillStyle = '#e3e9ee'; c.fillRect(-1, -1, 2, 2); c.fillStyle = 'rgba(130,145,160,.45)'; for (const [x, y, r] of [[-.25, -.3, .2], [.15, -.35, .15], [.3, .02, .17], [-.32, .12, .23], [.05, .4, .1], [-.05, 0, .1]]) { kruh(c, r, x, y); c.fill(); } c.restore();
  const g = c.createRadialGradient(-.25, -.3, .05, 0, 0, R); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); kruh(c, R); c.fillStyle = g; c.fill(); c.strokeStyle = '#cdd6de'; c.lineWidth = .045; c.stroke();
}

/* ---------- 5. ozubená kola za deskou ---------- */
function kolo(platno, N, zuby, barva, tmava) {
  const c = priprav(platno, N), R = 1.95, h = .055; c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = N * .012; c.fillStyle = barva; c.beginPath();
  for (let i = 0; i < zuby; i++) { const u = i / zuby * TAU, d = TAU / zuby; for (const [k, r] of [[0, R - h], [.2, R], [.5, R], [.7, R - h]]) c.lineTo(r * Math.sin(u + d * k), -r * Math.cos(u + d * k)); } c.closePath();
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .12, b = (i + 1) * TAU / 6 - .12; c.moveTo(1.66 * Math.cos(b), 1.66 * Math.sin(b)); c.arc(0, 0, 1.66, b, a, true); c.arc(0, 0, .42, a + .16, b - .16); c.closePath(); } c.fill('evenodd'); c.restore();
  c.strokeStyle = tmava; c.lineWidth = .012; for (const r of [1.66, 1.8, .42, .12]) { kruh(c, r); c.stroke(); } kruh(c, .1); c.fillStyle = '#0c0c10'; c.fill();
  napis(c, String(zuby), 0, 1.73, .11, F_RIM, tmava); napis(c, String(zuby), 180, 1.73, .11, F_RIM, tmava); hvezda(c, 0, -1.4, .07, 4, barva);
}

/* ---------- 6. kalendářní deska ---------- */
const M1 = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'], DNI = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pre = s => (window.I18N ? I18N.t(s) : s);
const dnyMesicu = rok => DNI.map((d, i) => d + (i === 1 && O.prestupny(rok) ? 1 : 0));
/* obrázky do medailonů, pole −1…1 */
const list = (c, x, y, u, d, b) => { c.save(); c.translate(x, y); c.rotate(u); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(d * .45, -d * .5, 0, -d); c.quadraticCurveTo(-d * .45, -d * .5, 0, 0); c.fillStyle = b; c.fill(); c.restore(); };
const cary = (c, b, s, ...p) => { c.strokeStyle = b; c.lineWidth = s; c.lineCap = 'round'; for (const q of p) { c.beginPath(); for (let i = 0; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.stroke(); } };
const pul = (c, y, b) => { c.fillStyle = b; c.beginPath(); c.ellipse(0, y + .9, 1.4, .9, 0, 0, TAU); c.fill(); };
const MESICE = [
  ['#39557e', c => { pul(c, .35, '#e8eef6'); for (let i = 0; i < 6; i++) { c.save(); c.translate(0, -.12); c.rotate(i * TAU / 6); cary(c, '#fff', .06, [0, 0, 0, -.55], [0, -.32, .13, -.46], [0, -.32, -.13, -.46]); c.restore(); } }],
  ['#3a2430', c => { cary(c, '#6e4726', .13, [-.5, .5, .5, .35], [.5, .5, -.5, .35]); list(c, 0, .38, 0, 1.05, '#d8541e'); list(c, -.2, .38, -.25, .7, '#e9862a'); list(c, .2, .38, .25, .7, '#e9862a'); list(c, 0, .38, 0, .6, '#ffd75e'); }],
  ['#7ea7b8', c => { pul(c, .2, '#5b3d22'); for (const y of [.4, .58, .76]) cary(c, '#3d2714', .04, [-.8, y, .8, y - .06]); cary(c, '#5c8f35', .06, [0, .25, 0, -.35]); list(c, 0, -.1, .9, .5, '#8cc152'); list(c, 0, -.2, -.9, .5, '#a5d368'); }],
  ['#8fc1dd', c => { cary(c, '#5b3a24', .08, [-.75, .55, -.1, .1, .6, -.45], [-.1, .1, .35, .25]); for (const [x, y] of [[-.35, .12], [.1, -.22], [.55, -.45], [.38, .3], [-.65, .4]]) { for (let i = 0; i < 5; i++) { c.fillStyle = '#ffe3ea'; kruh(c, .1, x + .11 * Math.cos(i * TAU / 5), y + .11 * Math.sin(i * TAU / 5)); c.fill(); } c.fillStyle = '#d9688a'; kruh(c, .05, x, y); c.fill(); } }],
  ['#a7cf8f', c => { cary(c, '#3f7a34', .06, [0, .8, 0, 0]); list(c, 0, .6, .9, .5, '#4f9440'); list(c, 0, .7, -.9, .5, '#4f9440'); for (let i = 0; i < 9; i++) list(c, 0, -.15, i * TAU / 9, .52, i % 2 ? '#c92f4b' : '#e14a63'); c.fillStyle = '#f7d154'; kruh(c, .14, 0, -.15); c.fill(); }],
  ['#d8c16b', c => { pul(c, .35, '#7da348'); cary(c, '#6e4726', .08, [-.5, .75, .35, -.55]); c.beginPath(); c.moveTo(.35, -.58); c.quadraticCurveTo(-.35, -.75, -.75, -.1); c.quadraticCurveTo(-.3, -.5, .33, -.42); c.closePath(); c.fillStyle = '#e8edf2'; c.fill(); }],
  ['#4d9acb', c => { for (let i = 0; i < 12; i++) list(c, 0, 0, i * TAU / 12, i % 2 ? .62 : .78, '#f2a52b'); c.fillStyle = '#ffd95e'; kruh(c, .37); c.fill(); }],
  ['#c98f3a', c => { for (const u of [-.5, -.25, 0, .25, .5]) { c.save(); c.translate(0, .3); c.rotate(u); cary(c, '#f1cf72', .05, [0, .45, 0, -.8]); for (let k = 0; k < 4; k++) { list(c, 0, -.45 - k * .1, .6, .2, '#ffe08a'); list(c, 0, -.45 - k * .1, -.6, .2, '#ffe08a'); } c.restore(); } cary(c, '#8a2f1c', .12, [-.22, .3, .22, .3]); }],
  ['#8a9a5a', c => { cary(c, '#5b3a24', .06, [0, -.75, 0, -.4]); list(c, 0, -.5, 1.2, .6, '#4c7a2e'); [[-.33, -.25], [0, -.28], [.33, -.25], [-.2, 0], [.18, 0], [0, .26], [-.02, .52]].forEach(([x, y]) => { c.fillStyle = '#4a2466'; kruh(c, .19, x, y); c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; kruh(c, .05, x - .06, y - .06); c.fill(); }); }],
  ['#c9b28a', c => { for (const [u, b] of [[-1.1, '#b8461c'], [-.55, '#d3661f'], [0, '#e58a24'], [.55, '#d3661f'], [1.1, '#b8461c']]) list(c, 0, .3, u, .95, b); cary(c, '#5b2c12', .05, [0, .8, 0, -.4], [0, .3, .5, -.05], [0, .3, -.5, -.05]); }],
  ['#6f7885', c => { for (const [x, y] of [[-.35, .5], [.35, .5], [0, .1]]) { c.fillStyle = '#7a5230'; kruh(c, .3, x, y); c.fill(); c.fillStyle = '#d9b27c'; kruh(c, .22, x, y); c.fill(); c.strokeStyle = '#a87c48'; c.lineWidth = .03; kruh(c, .12, x, y); c.stroke(); } cary(c, '#5b3a24', .08, [.1, 0, .55, -.7]); c.fillStyle = '#dfe5ea'; c.beginPath(); c.moveTo(.4, -.8); c.lineTo(.75, -.55); c.quadraticCurveTo(.45, -.25, .3, -.5); c.fill(); }],
  ['#1d2b52', c => { pul(c, .45, '#e8eef6'); for (const [y, s] of [[.6, .55], [.25, .43], [-.08, .3]]) { c.beginPath(); c.moveTo(-s, y); c.lineTo(0, y - .55); c.lineTo(s, y); c.closePath(); c.fillStyle = '#2f7a4a'; c.fill(); } c.fillStyle = '#ffd95e'; c.beginPath(); for (let i = 0; i < 10; i++) { const u = i * Math.PI / 5, r = i % 2 ? .08 : .19; c.lineTo(r * Math.sin(u), -.66 - r * Math.cos(u)); } c.fill(); }]
];
/* den v roce i (0 = 1. leden) leží pod úhlem (i + 0,5)/n · 360 po směru hodin */
function kalendar(platno, N, rok) {
  platno.width = platno.height = N; const c = platno.getContext('2d'), R = 1.01, jemne = N > 520, zl = () => zlato(c, 1); c.setTransform(N / 2 / R, 0, 0, N / 2 / R, N / 2, N / 2);
  const dny = dnyMesicu(rok), n = dny.reduce((a, b) => a + b, 0), U = i => i / n * 360, prvni = O.denTydne({ r: rok, m: 1, d: 1 });
  kruh(c, 1); c.fillStyle = zl(); c.fill(); kruh(c, .965); c.fillStyle = '#f2e3bf'; c.fill();
  const cisla = []; let i = 0; dny.forEach((pocet, m) => {
    for (let d = 1; d <= pocet; d++, i++) {
      const u = U(i + .5) * RAD, ned = (prvni + i) % 7 === 0; c.beginPath(); c.arc(0, 0, .963, U(i) * RAD - Math.PI / 2, U(i + 1) * RAD - Math.PI / 2); c.arc(0, 0, .86, U(i + 1) * RAD - Math.PI / 2, U(i) * RAD - Math.PI / 2, true); c.closePath(); c.fillStyle = ned ? '#c9543a' : i % 2 ? '#f2e3bf' : '#e6d2a3'; c.fill();
      cisla.push([jemne ? d === 1 || d % 5 === 0 && d < 30 : d === 1 || d % 10 === 0 && d < 30, d, U(i + .5), ned]);
      if (d === 1) { c.strokeStyle = '#5a3708'; c.lineWidth = .007; const a = U(i) * RAD; c.beginPath(); c.moveTo(.965 * Math.sin(a), -.965 * Math.cos(a)); c.lineTo(.74 * Math.sin(a), -.74 * Math.cos(a)); c.stroke(); }
    }
  });
  for (const [ano, d, u, ned] of cisla) if (ano) napis(c, String(d), u, .905, jemne ? .042 : .062, F_RIM, ned ? '#fff6dc' : '#3b2208', ned ? '#c9543a' : '#f2e3bf');
  mezikruzi(c, .74, .855); c.fillStyle = 'rgba(26,48,92,.92)'; c.fill(); kruh(c, .74); const p = c.createRadialGradient(0, 0, .2, 0, 0, .74); p.addColorStop(0, '#f4dc94'); p.addColorStop(.6, '#d9ab4a'); p.addColorStop(1, '#a8741d'); c.fillStyle = p; c.fill(); c.save(); c.clip(); zrno(c, N, .14, 5); c.restore();
  i = 0; dny.forEach((pocet, m) => {
    const u = U(i + pocet / 2), a = U(i) * RAD; c.strokeStyle = '#f3d27c'; c.lineWidth = .008; c.beginPath(); c.moveTo(.855 * Math.sin(a), -.855 * Math.cos(a)); c.lineTo(.74 * Math.sin(a), -.74 * Math.cos(a)); c.stroke();
    napisObloukem(c, pre(M1[m]).toLowerCase(), 0, .797, u, .058, F_RIM, '#f8dc8e', 1.08);
    c.save(); c.rotate(u * RAD); c.translate(0, -.555); c.scale(.132, .132); kruh(c, 1.1); c.fillStyle = '#6b4408'; c.fill(); kruh(c, 1.04); c.fillStyle = '#fbe7a8'; c.fill(); kruh(c, .95); c.clip(); c.fillStyle = MESICE[m][0]; c.fillRect(-1, -1, 2, 2); MESICE[m][1](c); c.restore();
    i += pocet;
  });
  for (const [r, s] of [[.965, .01], [.857, .01], [.74, .012], [.385, .012]]) linka(c, () => c.arc(0, 0, r, 0, TAU), s, zl());
  // střed: tři věže s branou, volně podle pražského znaku
  kruh(c, .375); c.fillStyle = '#7c1a1a'; c.fill(); c.save(); kruh(c, .375); c.clip(); c.scale(.33, .33); c.translate(0, .08);
  const g = '#f0c95f', t = '#5a3708'; c.strokeStyle = t; c.lineWidth = .03; const obd = (x, y, w, h) => { c.fillStyle = g; c.fillRect(x, y, w, h); c.strokeRect(x, y, w, h); };
  for (const [x, v] of [[-.52, -.42], [0, -.62], [.52, -.42]]) { obd(x - .15, v, .3, .95 - v); c.beginPath(); c.moveTo(x - .2, v); c.lineTo(x, v - .32); c.lineTo(x + .2, v); c.closePath(); c.fillStyle = '#2f5b9a'; c.fill(); c.stroke(); kruh(c, .035, x, v - .35); c.fillStyle = g; c.fill(); c.fillStyle = t; c.beginPath(); c.arc(x, v + .22, .055, Math.PI, 0); c.lineTo(x + .055, v + .36); c.lineTo(x - .055, v + .36); c.fill(); }
  obd(-.8, .18, 1.6, .85); for (let x = -.8; x < .75; x += .32) obd(x, .06, .17, .13); for (let y = .35; y < 1; y += .17) cary(c, 'rgba(90,55,8,.45)', .015, [-.8, y, .8, y]); c.fillStyle = '#1c0d04'; c.beginPath(); c.arc(0, .62, .22, Math.PI, 0); c.lineTo(.22, 1.1); c.lineTo(-.22, 1.1); c.fill(); for (const x of [-.12, 0, .12]) cary(c, g, .025, [x, .42, x, 1.05]); c.restore();
}

/* ---------- 7. kamenné průčelí (šířka 100, výška VYSKA) ---------- */
const VYSKA = 122, STRED = [50, 73], POL = 48, OKNA = [[33, 2.5, 13, 20], [67, 2.5, 13, 20]];
function lomeny(c, x, y, w, h) { c.beginPath(); c.moveTo(x - w / 2, y + h); c.lineTo(x - w / 2, y + h * .42); c.quadraticCurveTo(x - w / 2, y + h * .14, x, y); c.quadraticCurveTo(x + w / 2, y + h * .14, x + w / 2, y + h * .42); c.lineTo(x + w / 2, y + h); c.closePath(); }
function pruceli(platno, W) {
  const H = Math.round(W * VYSKA / 100); platno.width = W; platno.height = H; const c = platno.getContext('2d'); c.setTransform(W / 100, 0, 0, W / 100, 0, 0); const r = nahodne(1338);
  const g = c.createLinearGradient(0, 0, 0, VYSKA); g.addColorStop(0, '#8d8271'); g.addColorStop(.5, '#7b7163'); g.addColorStop(1, '#574f45'); c.fillStyle = g; c.fillRect(0, 0, 100, VYSKA);
  for (let y = 0, i = 0; y < VYSKA; y += 7.6, i++) for (let x = i % 2 ? -7 : 0; x < 100; x += 14.3) { const s = r(); c.fillStyle = s > .5 ? `rgba(255,240,210,${(s - .5) * .2})` : `rgba(20,14,8,${(.5 - s) * .3})`; c.fillRect(x, y, 14.3, 7.6); c.strokeStyle = 'rgba(25,18,10,.4)'; c.lineWidth = .28; c.strokeRect(x, y, 14.3, 7.6); c.strokeStyle = 'rgba(255,244,220,.12)'; c.beginPath(); c.moveTo(x + .3, y + 7.2); c.lineTo(x + .3, y + .35); c.lineTo(x + 14, y + .35); c.stroke(); }
  zrno(c, Math.max(W, H), .17, 11);
  // kruhový kamenný rám s růžicemi
  const [sx, sy] = STRED; c.save(); c.translate(sx, sy); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = W * .02; const k = c.createRadialGradient(-15, -20, 30, 0, 0, POL + 2); k.addColorStop(0, '#cfc3ac'); k.addColorStop(1, '#6d6253'); kruh(c, POL + 1.6); c.fillStyle = k; c.fill(); c.restore();
  // římsa
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(15, 23.2, 70, .9); c.fillStyle = '#b5a88f'; c.fillRect(14, 21.7, 72, 1.7); c.fillStyle = '#d8ccb4'; c.fillRect(14, 21.7, 72, .45);
  for (const [x, y, w, h] of OKNA) { lomeny(c, x, y - 1.6, w + 3.2, h + 1.6); c.fillStyle = '#b9ac94'; c.fill(); c.strokeStyle = 'rgba(30,20,10,.6)'; c.lineWidth = .35; c.stroke(); lomeny(c, x, y, w, h); const o = c.createLinearGradient(0, y, 0, y + h); o.addColorStop(0, '#0b0f1f'); o.addColorStop(1, '#1c2647'); c.fillStyle = o; c.fill(); c.stroke(); }
  lomeny(c, 50, 3, 12, 18.8); c.fillStyle = 'rgba(20,14,8,.5)'; c.fill(); c.strokeStyle = '#b9ac94'; c.lineWidth = .8; c.stroke();
  // podstavce postav
  for (const x of [7.25, 92.75]) for (const y of [26.6, 121.2]) { c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.lineTo(x + 7, y + 1.3); c.lineTo(x + 4.6, y + 3.6); c.quadraticCurveTo(x, y + 6.2, x - 4.6, y + 3.6); c.lineTo(x - 7, y + 1.3); c.closePath(); c.fillStyle = '#a89b83'; c.fill(); c.strokeStyle = 'rgba(30,20,10,.6)'; c.lineWidth = .35; c.stroke(); c.fillStyle = '#d8ccb4'; c.fillRect(x - 7, y, 14, .5); }
  const v = c.createRadialGradient(50, 60, 45, 50, 64, 92); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); c.fillStyle = v; c.fillRect(0, 0, 100, VYSKA);
}

/* Firefox při startu pravidla @font-face přestaví a slib z fonts.load() pak nemusí nikdy doběhnout.
   Načtení se proto jen spustí a čeká se, až se změní šířka změřená na plátně. */
async function pisma() {
  const P = [['Orloj Cinzel', 'xiv'], ['Orloj Svabach', '1234'], ['Orloj Grenze', 'Orloj']]; for (const [f, v] of P) document.fonts.load(`40px '${f}'`, v).catch(() => {});
  const sirka = (f, v) => { const c = document.createElement('canvas').getContext('2d'); c.font = `100px ${f}`; return c.measureText(v).width; }, hotovo = () => P.every(([f, v]) => sirka(`'${f}', monospace`, v) !== sirka('monospace', v));
  for (let i = 0; i < 200 && !hotovo(); i++) await new Promise(r => setTimeout(r, 50));
}

window.ORLOJ_KRESBA = { OKRAJ, VYSKA, STRED, POL, OKNA, BETA, F_RIM, F_GOT, M1, bz, dnyMesicu, kruznice, deska, cesky, zverokruh, ruckaSlunce, ruckaMesice, znakSlunce, mesicKoule, kolo, kalendar, pruceli, znak, zlato, napis,
  polomerEkliptiky: (ra, e) => O.polomer(Math.atan(Math.tan(e * RAD) * Math.sin(ra * RAD)) / RAD),
  pisma };
})();
