/* orloj/plakat.js – plakát A4 s orlojem v daném okamžiku (ORLOJ_PLAKAT.kresli(platno, W, {stav, nazev, vzhled, datum, udaje})). */
(function () {
'use strict';
const O = window.ORLOJ, K = window.ORLOJ_KRESBA, F_NAZEV = "'Orloj Grenze', 'Times New Roman', serif";
let mezi = {};                                                                                  // hotové vrstvy, ať psaní nadpisu nekreslí vše znovu
function vrstva(jmeno, N, sirka) { const kl = jmeno + N + (jmeno === 'deska' ? sirka : ''); if (!mezi[kl]) { const p = document.createElement('canvas'); K[jmeno](p, N, sirka); mezi[kl] = p; } return mezi[kl]; }
/* číselník do plátna: střed x, y, průměr D */
function ciselnik(c, x, y, D, s, hustota) {
  const N = Math.min(2100, Math.round(D * hustota)), J = D / 2 / K.OKRAJ, dej = (p, u, r = 0, v = D) => { c.save(); c.translate(x, y); c.rotate(u * O.RAD); c.drawImage(p, -v / 2, -r * J - v / 2, v, v); c.restore(); };
  dej(vrstva('deska', N, s.sirka), 0); dej(vrstva('cesky', N), s.H0); dej(vrstva('zverokruh', N), s.LST); dej(vrstva('ruckaMesice', N), s.Hm);
  const m = document.createElement('canvas'); K.mesicKoule(m, Math.round(D * .068 * hustota), s.el); dej(m, s.Hm, O.polomer(s.dM), D * .067);
  dej(vrstva('ruckaSlunce', N), s.Hs); const z = document.createElement('canvas'); K.znakSlunce(z, Math.round(D * .086 * hustota)); dej(z, s.Hs, O.polomer(s.dS), D * .085);
}
function kresli(platno, W, { stav: s, nazev, vzhled, datum, udaje }) {
  const H = Math.round(W * 297 / 210); platno.width = W; platno.height = H; const c = platno.getContext('2d'), j = W / 210, noc = vzhled !== 'pergamen'; c.scale(j, j);
  const zl = noc ? '#f0cf7a' : '#7a4a10', text = noc ? '#f3ead2' : '#33210d', slabe = noc ? '#c9bd9c' : '#6b5232';
  if (noc) { const g = c.createRadialGradient(105, 135, 30, 105, 140, 210); g.addColorStop(0, '#24345f'); g.addColorStop(1, '#080c1a'); c.fillStyle = g; } else { const g = c.createRadialGradient(105, 140, 40, 105, 145, 200); g.addColorStop(0, '#fbf1d6'); g.addColorStop(1, '#d9bd86'); c.fillStyle = g; } c.fillRect(0, 0, 210, 297);
  let n = 1410; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (noc ? 420 : 900); i++) { c.beginPath(); c.arc(r() * 210, r() * 297, noc ? .08 + r() * r() * .42 : .1 + r() * .5, 0, 7); c.fillStyle = noc ? `rgba(255,244,214,${.25 + r() * .7})` : `rgba(110,70,20,${r() * .07})`; c.fill(); }
  c.strokeStyle = zl; c.lineWidth = .9; c.strokeRect(8, 8, 194, 281); c.lineWidth = .3; c.strokeRect(10.5, 10.5, 189, 276);
  for (const [x, y] of [[8, 8], [202, 8], [8, 289], [202, 289]]) { c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = zl; c.fillRect(-2.2, -2.2, 4.4, 4.4); c.restore(); }
  const pis = (t, x, y, vel, pismo, barva, max, vaha = '') => { let v = vel; c.font = `${vaha} ${v}px ${pismo}`; const w = c.measureText(t).width; if (max && w > max) { v *= max / w; c.font = `${vaha} ${v}px ${pismo}`; } c.fillStyle = barva; c.textAlign = 'center'; c.fillText(t, x, y); };
  pis(nazev || datum.den, 105, 32, 15, F_NAZEV, zl, 172, '600'); pis(nazev ? datum.cele : datum.cas, 105, 43, 6.2, F_NAZEV, text, 170, '500');
  c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 6 * j; c.beginPath(); c.arc(105, 138, 84, 0, 7); c.fillStyle = '#000'; c.fill(); c.restore(); ciselnik(c, 105, 138, 172, s, j);
  udaje.forEach(([popis, hodnota], i) => { const x = 43 + (i % 3) * 62, y = 243 + Math.floor(i / 3) * 21; pis(popis, x, y, 3.7, K.F_RIM, slabe, 57); pis(hodnota, x, y + 7.6, 6.6, F_NAZEV, text, 57, '600'); });
  c.strokeStyle = zl; c.globalAlpha = .5; for (const x of [74, 136]) { c.beginPath(); c.moveTo(x, 238); c.lineTo(x, 275); c.stroke(); } c.globalAlpha = 1;
}
window.ORLOJ_PLAKAT = { kresli, uvolni: () => { mezi = {}; } };
})();
