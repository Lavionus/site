/* hraci_strojek/editor.js – děrování pásku na plátně (HRACI_EDITOR). Kreslí jen viditelný výřez, posouvá se nativním posuvníkem obalu. */
(function () {
'use strict';
const H = window.HRACI, LEV = 44, ODS = 14, RUL = 20, DOLE = 8;
/** o = {obal, paska, platno, skl(), zmen(d), tukni(midi), naTick(t), hlas(text), t} */
function vytvor(o) {
  const pl = o.platno, g = pl.getContext('2d'), E = { rezim: 'dirky', mrizka: 12, zx: 40 / H.TPD, vyber: new Set(), poz: 0 }; let ry = 17, sir = 0, vys = 0, dpr = 1, kur = null, tah = null, ram = null, nad = null, zare = new Map(), hotovo = true, schr = [];
  const T = () => H.strojek(o.skl().s).tony, kl = x => x[0] + '|' + x[1];
  const xT = t => LEV + ODS + t * E.zx - o.obal.scrollLeft, tX = x => (x - LEV - ODS + o.obal.scrollLeft) / E.zx, yR = r => RUL + (T().length - 1 - r) * ry + ry / 2, rY = y => T().length - 1 - Math.floor((y - RUL) / ry);
  const prichyt = t => Math.max(0, Math.round(t / E.mrizka) * E.mrizka);
  E.rozmer = () => { const n = T().length; ry = n > 15 ? 13 : 18; sir = o.obal.clientWidth; vys = RUL + n * ry + DOLE; dpr = Math.min(devicePixelRatio || 1, 2.5); o.paska.style.width = LEV + (H.konec(o.skl()) + H.TPD * 16) * E.zx + 'px'; o.paska.style.height = vys + 'px'; const W = Math.round(sir * dpr), Hh = Math.round(vys * dpr); if (pl.width !== W || pl.height !== Hh) { pl.width = W; pl.height = Hh; pl.style.width = sir + 'px'; pl.style.height = vys + 'px'; } E.kresli(); };
  E.kresli = () => { if (hotovo) { hotovo = false; requestAnimationFrame(maluj); } };
  function maluj() {
    hotovo = true; if (!sir) return; const s = o.skl(), Tn = T(), n = Tn.length, t0 = Math.max(0, tX(LEV)), t1 = tX(sir), ted = performance.now(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#f3e7c9'; g.fillRect(0, 0, sir, vys); g.fillStyle = '#e4d3a8'; g.fillRect(0, 0, sir, RUL);
    for (let r = 0; r < n; r++) { const y = Math.round(yR(r)) + .5, c = Tn[r] % 12 === 0, cer = [1, 3, 6, 8, 10].includes(Tn[r] % 12); if (cer) { g.fillStyle = 'rgba(110,70,30,.09)'; g.fillRect(LEV, yR(r) - ry / 2, sir, ry); } g.strokeStyle = c ? 'rgba(140,60,20,.75)' : 'rgba(110,70,30,.32)'; g.lineWidth = 1; g.beginPath(); g.moveTo(LEV, y); g.lineTo(sir, y); g.stroke(); }
    const kr = E.mrizka * E.zx >= 7 ? E.mrizka : H.TPD; for (let t = Math.floor(t0 / kr) * kr; t <= t1; t += kr) { const doba = t % H.TPD === 0, b = t / H.TPD - s.p, takt = doba && Math.abs(b / s.m - Math.round(b / s.m)) < 1e-6, x = Math.round(xT(t)) + .5; if (x < LEV) continue; g.strokeStyle = takt ? 'rgba(110,50,20,.8)' : doba ? 'rgba(110,70,30,.38)' : 'rgba(110,70,30,.15)'; g.lineWidth = takt ? 1.5 : 1; g.beginPath(); g.moveTo(x, takt ? RUL - 8 : RUL); g.lineTo(x, vys - DOLE); g.stroke(); if (takt && (s.m * H.TPD * E.zx > 26 || Math.round(b / s.m) % 4 === 0)) { g.fillStyle = '#5c3a1a'; g.font = '11px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(Math.round(b / s.m) + 1, x + 4, RUL / 2); } }
    const xk = xT(H.konec(s)); if (xk < sir) { g.fillStyle = 'rgba(70,45,20,.13)'; g.fillRect(Math.max(LEV, xk), RUL, sir, vys); }
    const R = Math.min(ry * .4, H.TPD * E.zx * .3, 7), posun = tah && tah.typ === 'presun' ? tah : null, tiche = H.nemaDirky(s.d);
    s.d.forEach((d, i) => { const vyb = E.vyber.has(kl(d)); let [t, m] = d, r = Tn.indexOf(m); if (posun && vyb) { t += posun.dt; r += posun.dr; } const x = xT(t), y = yR(r); if (x < LEV - 9 || x > sir + 9) return; const z = zare.get(kl(d)); if (z && ted - z < 420) { const q = 1 - (ted - z) / 420; g.fillStyle = `rgba(255,150,20,${.75 * q})`; g.beginPath(); g.arc(x, y, R + 7 * q, 0, 7); g.fill(); E.kresli(); }
      g.beginPath(); g.arc(x, y, R, 0, 7); if (tiche.has(i) && !(posun && vyb)) { g.fillStyle = '#fbdcd3'; g.fill(); g.strokeStyle = '#b3180c'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.moveTo(x - R * .6, y - R * .6); g.lineTo(x + R * .6, y + R * .6); g.moveTo(x + R * .6, y - R * .6); g.lineTo(x - R * .6, y + R * .6); g.stroke(); } else { g.fillStyle = '#33200f'; g.fill(); }
      if (vyb) { g.strokeStyle = '#0a5ad0'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, R + 2.5, 0, 7); g.stroke(); } });
    if (nad && !tah && E.rezim === 'dirky') { g.strokeStyle = 'rgba(50,30,10,.55)'; g.lineWidth = 1.5; g.beginPath(); g.arc(xT(nad[0]), yR(nad[1]), R, 0, 7); g.stroke(); }
    if (kur && document.activeElement === pl) { g.strokeStyle = '#0a5ad0'; g.lineWidth = 2; g.strokeRect(xT(kur[0]) - R - 4, yR(kur[1]) - R - 4, 2 * R + 8, 2 * R + 8); }
    if (ram) { g.fillStyle = 'rgba(10,90,208,.14)'; g.strokeStyle = '#0a5ad0'; g.lineWidth = 1; const a = xT(ram[0]), b = xT(ram[2]); g.fillRect(a, ram[1], b - a, ram[3] - ram[1]); g.strokeRect(a, ram[1], b - a, ram[3] - ram[1]); }
    { const x = xT(E.poz); if (x >= LEV - 1) { g.strokeStyle = '#c22a12'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 6); g.lineTo(x, vys); g.stroke(); g.fillStyle = '#c22a12'; g.beginPath(); g.moveTo(x - 6, 2); g.lineTo(x + 6, 2); g.lineTo(x, 11); g.fill(); } }
    g.fillStyle = '#d9c491'; g.fillRect(0, 0, LEV, vys); g.fillStyle = '#4a2e12'; g.font = `${Math.min(12, ry - 1)}px system-ui,sans-serif`; g.textAlign = 'right'; g.textBaseline = 'middle'; for (let r = 0; r < n; r++) { const z = [...zare].some(([k, v]) => +k.split('|')[1] === Tn[r] && ted - v < 300); if (z) { g.fillStyle = '#f0a02c'; g.fillRect(0, yR(r) - ry / 2, LEV, ry); g.fillStyle = '#4a2e12'; } g.fillText(H.nazev(Tn[r]), LEV - 7, yR(r)); } g.fillStyle = 'rgba(60,35,10,.5)'; g.fillRect(LEV - 1, 0, 1, vys);
  }
  E.zasvit = d => { zare.set(kl(d), performance.now()); if (zare.size > 80) for (const [k, v] of zare) if (performance.now() - v > 600) zare.delete(k); E.kresli(); };
  /** Posune značku hraní; při sledování drží pásek ve výřezu. */
  E.naPoz = (t, sleduj) => { E.poz = t; if (sleduj) { const x = xT(t), cil = LEV + (sir - LEV) * .35; if (x > cil || x < LEV) o.obal.scrollLeft = Math.max(0, LEV + t * E.zx - cil); } E.kresli(); };
  E.lupa = k => { const st = tX(LEV); E.zx = Math.max(.5, Math.min(4, E.zx * k)); E.rozmer(); o.obal.scrollLeft = st * E.zx; };
  E.nove = () => { E.vyber.clear(); zare.clear(); E.rozmer(); };

  const najdi = (x, y) => { const s = o.skl(), Tn = T(); let nej = null, v = Math.max(9, ry * .62); for (const d of s.d) { const q = Math.hypot(xT(d[0]) - x, yR(Tn.indexOf(d[1])) - y); if (q < v) { v = q; nej = d; } } return nej; };
  const misto = e => { const r = pl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const popis = (t, r) => { const m = T()[r], je = o.skl().d.some(d => d[0] === t && d[1] === m); o.hlas(`${H.nazev(m)}, ${o.t('doba {n}', { n: (t / H.TPD + 1).toLocaleString(o.locale()) })}: ${o.t(je ? 'dírka' : 'prázdné')}`); };
  function prepni(t, r) { const s = o.skl(), m = T()[r]; if (m == null) return; const i = s.d.findIndex(d => d[0] === t && d[1] === m); if (i >= 0) o.zmen(s.d.filter((_, j) => j !== i)); else { o.zmen(H.serad([...s.d, [t, m]])); o.tukni(m); } }
  pl.addEventListener('pointerdown', e => {
    if (e.button) return; const [x, y] = misto(e), r = rY(y); if (y < RUL && x > LEV) { o.naTick(Math.max(0, tX(x))); return; } if (x < LEV) { if (T()[r] != null) o.tukni(T()[r]); return; } if (r < 0 || r >= T().length) return; const d = najdi(x, y), dotek = e.pointerType !== 'mouse';
    if (E.rezim === 'vyber' || e.shiftKey) { pl.setPointerCapture(e.pointerId); if (d && E.vyber.has(kl(d))) tah = { typ: 'presun', x, y, dt: 0, dr: 0, d }; else { tah = { typ: 'ram', x: tX(x), y, plus: e.ctrlKey || e.metaKey, d }; if (!tah.plus) E.vyber.clear(); ram = [tX(x), y, tX(x), y]; } }
    else if (dotek) tah = { typ: 'tuk', x, y, d }; else { pl.setPointerCapture(e.pointerId); if (d) { if (!E.vyber.has(kl(d))) { E.vyber.clear(); E.vyber.add(kl(d)); tah = { typ: 'presun', x, y, dt: 0, dr: 0, d, jedna: true }; } else tah = { typ: 'presun', x, y, dt: 0, dr: 0, d }; } else { E.vyber.clear(); tah = { typ: 'tuk', x, y, d: null }; } }
    E.kresli();
  });
  pl.addEventListener('pointermove', e => { const [x, y] = misto(e); if (!tah) { const r = rY(y); nad = x > LEV && y > RUL && r >= 0 && r < T().length && e.pointerType === 'mouse' && !najdi(x, y) ? [prichyt(tX(x)), r] : null; E.kresli(); return; }
    if (tah.typ === 'ram') { ram = [Math.min(tah.x, tX(x)), Math.min(tah.y, y), Math.max(tah.x, tX(x)), Math.max(tah.y, y)]; } else if (tah.typ === 'presun') { const p = Math.hypot(x - tah.x, y - tah.y) > 4 || tah.pohyb; if (p) { tah.pohyb = true; tah.dt = prichyt(tah.d[0] + (x - tah.x) / E.zx) - tah.d[0]; tah.dr = Math.round((tah.y - y) / ry); } } E.kresli(); });
  pl.addEventListener('pointerup', e => { if (!tah) return; const [x, y] = misto(e), z = tah; tah = null;
    if (z.typ === 'ram') { const [a, b, c, d] = ram; ram = null; if (Math.abs(xT(c) - xT(a)) < 4 && d - b < 4) { if (z.d) E.vyber.add(kl(z.d)); } else for (const q of o.skl().d) { const yy = yR(T().indexOf(q[1])); if (q[0] >= a && q[0] <= c && yy >= b && yy <= d) E.vyber.add(kl(q)); } o.hlas(o.t('Vybráno dírek: {n}', { n: E.vyber.size })); }
    else if (z.typ === 'presun') { if (z.pohyb) presun(z.dt, z.dr); else if (z.jedna || E.rezim === 'dirky') { E.vyber.clear(); prepni(z.d[0], T().indexOf(z.d[1])); } }
    else if (z.typ === 'tuk' && Math.hypot(x - z.x, y - z.y) < 8) { if (z.d) prepni(z.d[0], T().indexOf(z.d[1])); else prepni(prichyt(tX(x)), rY(y)); }
    if (z.jedna) E.vyber.clear(); E.kresli(); });
  pl.addEventListener('pointercancel', () => { tah = ram = null; E.kresli(); }); pl.addEventListener('pointerleave', () => { nad = null; E.kresli(); });
  /** Posune výběr o ticky a řádky; co by vyjelo z pásku, zastaví celý přesun. */
  function presun(dt, dr) { const s = o.skl(), Tn = T(), vyb = s.d.filter(d => E.vyber.has(kl(d))); if (!vyb.length || (!dt && !dr)) return; const nove = vyb.map(([t, m]) => [t + dt, Tn[Tn.indexOf(m) + dr]]); if (nove.some(d => d[0] < 0 || d[1] == null)) { o.hlas(o.t('Dál to nejde, pásek tu končí.')); return; } const zb = s.d.filter(d => !E.vyber.has(kl(d))); E.vyber = new Set(nove.map(kl)); o.zmen(H.serad([...zb, ...nove])); if (nove.length < 7 && dr) o.tukni(nove[nove.length - 1][1]); }
  E.presun = presun; E.smaz = () => { if (!E.vyber.size) return; const v = E.vyber; E.vyber = new Set(); o.zmen(o.skl().d.filter(d => !v.has(kl(d)))); };
  E.kopiruj = () => { const v = o.skl().d.filter(d => E.vyber.has(kl(d))); if (!v.length) return 0; const z = Math.floor(v[0][0] / H.TPD) * H.TPD; schr = v.map(([t, m]) => [t - z, m]); schr.del = Math.ceil((v[v.length - 1][0] - z + 1) / H.TPD) * H.TPD; return v.length; };
  E.vloz = t => { if (!schr.length) return; const Tn = T(), od = prichyt(t), N = schr.map(([a, m]) => [a + od, m]).filter(d => Tn.includes(d[1])); E.vyber = new Set(N.map(kl)); o.zmen(H.serad([...o.skl().d, ...N])); };
  E.vse = () => { E.vyber = new Set(o.skl().d.map(kl)); E.kresli(); };
  pl.addEventListener('keydown', e => {
    const c = e.ctrlKey || e.metaKey, k = e.key; if (c && /^[acxv]$/i.test(k)) { e.preventDefault(); const q = k.toLowerCase(); if (q === 'a') E.vse(); else if (q === 'v') E.vloz(kur ? kur[0] : E.poz); else if (E.kopiruj() && q === 'x') E.smaz(); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); if (E.vyber.size) E.smaz(); else if (kur) { const m = T()[kur[1]]; o.zmen(o.skl().d.filter(d => d[0] !== kur[0] || d[1] !== m)); } return; } if (k === 'Escape') { E.vyber.clear(); E.kresli(); return; }
    const S = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k]; if (S) { e.preventDefault(); if (E.vyber.size) { presun(S[0] * E.mrizka, S[1]); return; } kur = kur || [prichyt(tX(LEV + 30)), Math.floor(T().length / 2)]; kur = [Math.max(0, prichyt(kur[0]) + S[0] * E.mrizka), Math.max(0, Math.min(T().length - 1, kur[1] + S[1]))]; const x = xT(kur[0]); if (x < LEV + 20) o.obal.scrollLeft -= LEV + 60 - x; else if (x > sir - 30) o.obal.scrollLeft += x - sir + 90; popis(...kur); E.kresli(); return; }
    if (k === 'Enter') { e.preventDefault(); if (!kur) kur = [prichyt(tX(LEV + 30)), Math.floor(T().length / 2)]; prepni(...kur); popis(...kur); }
  });
  pl.addEventListener('focus', E.kresli); pl.addEventListener('blur', E.kresli); o.obal.addEventListener('scroll', E.kresli, { passive: true }); new ResizeObserver(() => E.rozmer()).observe(o.obal);
  E.mistoDirky = (t, m) => { const r = pl.getBoundingClientRect(); return [r.left + xT(t), r.top + yR(T().indexOf(m))]; }; return E;
}
window.HRACI_EDITOR = { vytvor };
})();
