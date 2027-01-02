/* ============================================================
   historicalWeather/grafy.js – SVG grafy statistiky počasí (bez knihovny, barvy z CSS proměnných --g-*).

   GRAFY.graf(el, cfg)
     cfg.x       pole čísel (pozice bodů), cfg.pul = půlka šířky sloupce v jednotkách x (výchozí 0,5)
     cfg.tikyX   [[x, popisek], …]
     cfg.vyska, cfg.y { min, max, nula: true, jednotka, des }
     cfg.vrstvy  [{ typ: 'pas', lo, hi, barva } | { typ: 'cara', y, barva, sirka, carky } |
                  { typ: 'sloupce', y, barva | f(i), zaklad } | { typ: 'rozsah', lo, hi, barva } |
                  { typ: 'body', y, barva, r } | { typ: 'hladina', hodnota, popis } | { typ: 'znacka', x, popis }]
     cfg.legenda [[druh, barva, text]]  druh = cara | carky | plocha | bod
     cfg.tip     i => [nadpis, [[barva|null, popis, hodnota], …]]
     cfg.klik    i => …, cfg.vybrany = index zvýrazněného bodu, cfg.popis = text pro čtečky
   Graf se ovládá i klávesnicí: Tab, šipky, Enter.
   ============================================================ */
(function () {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const jeCislo = v => typeof v === 'number' && v === v && isFinite(v);
const s = (jm, a, rodic) => { const e = document.createElementNS(NS, jm); for (const k in a) if (a[k] !== undefined && a[k] !== null) e.setAttribute(k, a[k]); if (rodic) rodic.appendChild(e); return e; };
const cislo = (v, d) => (jeCislo(v) ? v : 0).toLocaleString(window.I18N && I18N.jazyk !== 'cs' ? I18N.locale : 'cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');

function krok(rozsah, pocet) {
  const h = rozsah / Math.max(1, pocet), m = Math.pow(10, Math.floor(Math.log10(h))), p = h / m;
  return (p <= 1 ? 1 : p <= 2 ? 2 : p <= 2.5 ? 2.5 : p <= 5 ? 5 : 10) * m;
}

/* ---------- bublina společná pro všechny grafy ---------- */
let bublina = null;
function ukazBublinu(obsah, px, py) {
  if (!bublina) { bublina = document.createElement('div'); bublina.className = 'g-bublina'; bublina.setAttribute('role', 'status'); document.body.appendChild(bublina); }
  const [nadpis, radky] = obsah;
  bublina.textContent = '';
  const h = document.createElement('div'); h.className = 'g-nadpis'; h.textContent = nadpis; bublina.appendChild(h);
  for (const [barva, popis, hodnota] of radky) {
    const r = document.createElement('div'); r.className = 'g-radek';
    const k = document.createElement('i'); if (barva) k.style.background = barva; else k.style.visibility = 'hidden'; r.appendChild(k);
    const b = document.createElement('b'); b.textContent = hodnota; r.appendChild(b);
    const t = document.createElement('span'); t.textContent = popis; r.appendChild(t);
    bublina.appendChild(r);
  }
  bublina.style.display = 'block';
  const w = bublina.offsetWidth, v = bublina.offsetHeight;
  let x = px + 14, y = py - v - 10;
  if (x + w > innerWidth - 6) x = px - w - 14;
  if (x < 6) x = Math.max(6, Math.min(innerWidth - w - 6, px - w / 2));
  if (y < 6) y = Math.min(innerHeight - v - 6, py + 16);
  bublina.style.left = x + 'px'; bublina.style.top = y + 'px';
}
function schovej() { if (bublina) bublina.style.display = 'none'; }
addEventListener('scroll', schovej, true);

function legenda(el, polozky) {
  if (!polozky || !polozky.length) return;
  const l = document.createElement('div'); l.className = 'g-legenda';
  for (const [druh, barva, text] of polozky) {
    const p = document.createElement('span'), i = document.createElement('i'); i.className = 'g-' + druh; i.style.setProperty('--b', barva); p.appendChild(i);
    const t = document.createElement('span'); t.textContent = text; p.appendChild(t); l.appendChild(p);
  }
  el.appendChild(l);
}

function graf(el, cfg) {
  el.textContent = ''; el.classList.add('g-graf');
  legenda(el, cfg.legenda);
  const W = Math.max(260, Math.floor(el.clientWidth || 600)), H = cfg.vyska || 240, X = cfg.x, pul = cfg.pul === undefined ? .5 : cfg.pul;
  /* svislý rozsah */
  let lo = Infinity, hi = -Infinity; const beru = v => { if (jeCislo(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } };
  for (const v of cfg.vrstvy) { for (const k of ['y', 'lo', 'hi']) if (v[k]) for (const x of v[k]) beru(x); if (v.typ === 'hladina') beru(v.hodnota); if (v.zaklad !== undefined) beru(v.zaklad); }
  if (cfg.y && cfg.y.nula) beru(0);
  if (lo > hi) { const p = document.createElement('p'); p.className = 'g-prazdno'; p.textContent = 'Pro tento výběr nejsou data.'; el.appendChild(p); return; }
  if (hi - lo < 1e-9) { hi += 1; if (!(cfg.y && cfg.y.nula && lo >= 0)) lo -= 1; }
  const dolniNula = lo >= 0 && cfg.y && cfg.y.nula;
  const st = krok(hi - lo, H / 46), rez = (hi - lo) * .04;
  let y0 = dolniNula ? 0 : Math.floor((lo - rez) / st) * st, y1 = Math.ceil((hi + rez) / st) * st;
  if (cfg.y && jeCislo(cfg.y.min)) y0 = cfg.y.min; if (cfg.y && jeCislo(cfg.y.max)) y1 = cfg.y.max;
  const des = Math.max(0, -Math.floor(Math.log10(st) + 1e-9) + (Math.abs(st / Math.pow(10, Math.floor(Math.log10(st) + 1e-9)) - 2.5) < 1e-6 ? 1 : 0));
  const tikyY = []; for (let v = Math.ceil(y0 / st - 1e-9) * st; v <= y1 + st * 1e-6; v += st) tikyY.push(Math.abs(v) < st * 1e-6 ? 0 : v);
  const sirkaPop = Math.max(...tikyY.map(v => cislo(v, des).length)) * 7 + 12;
  const L = Math.max(34, sirkaPop), R = 10, T = cfg.y && cfg.y.jednotka ? 20 : 10, B = 24;
  const xa = X[0] - pul, xb = X[X.length - 1] + pul, px = x => L + (x - xa) / (xb - xa || 1) * (W - L - R), py = v => T + (y1 - v) / (y1 - y0) * (H - T - B);
  const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: cfg.tip ? 0 : undefined, 'aria-label': cfg.popis }, el);

  for (const v of tikyY) { s('line', { x1: L, x2: W - R, y1: py(v), y2: py(v), class: v === 0 && y0 < 0 ? 'g-nula' : 'g-mrizka' }, svg); s('text', { x: L - 6, y: py(v) + 4, class: 'g-osa', 'text-anchor': 'end' }, svg).textContent = cislo(v, des); }
  if (cfg.y && cfg.y.jednotka) s('text', { x: 2, y: 11, class: 'g-osa' }, svg).textContent = cfg.y.jednotka;
  /* popisky osy x – jen ty, které se vejdou */
  const sirky = cfg.tikyX.map(q => String(q[1]).length * 6.6); let obkrok = 1;
  const vejde = k => { let m = -1e9; for (let i = 0; i < cfg.tikyX.length; i += k) { const p = px(cfg.tikyX[i][0]); if (p - sirky[i] / 2 < m + 6) return false; m = p + sirky[i] / 2; } return true; };
  while (obkrok < cfg.tikyX.length && !vejde(obkrok)) obkrok++;
  for (let i = 0; i < cfg.tikyX.length; i += obkrok) { const [x, t] = cfg.tikyX[i], p = px(x), w = sirky[i]; if (p + w / 2 > W + 4) continue; s('text', { x: Math.max(w / 2, p), y: H - 7, class: 'g-osa', 'text-anchor': 'middle' }, svg).textContent = t; }

  const cesta = (y, zacatek) => { let d = '', k = false; for (let i = 0; i < X.length; i++) { if (!jeCislo(y[i])) { k = false; continue; } d += (k ? 'L' : 'M') + px(X[i]).toFixed(1) + ' ' + py(y[i]).toFixed(1); k = true; } return d; };
  const sirkaSl = Math.max(1, Math.min(24, (px(xa + 2 * pul) - px(xa)) - ((px(xa + 2 * pul) - px(xa)) > 5 ? 2 : (px(xa + 2 * pul) - px(xa)) > 2.5 ? .7 : 0)));
  const popisky = [];
  for (const v of cfg.vrstvy) {
    if (v.typ === 'pas') {
      let i = 0;
      while (i < X.length) {
        while (i < X.length && !(jeCislo(v.lo[i]) && jeCislo(v.hi[i]))) i++;
        const a = i; while (i < X.length && jeCislo(v.lo[i]) && jeCislo(v.hi[i])) i++;
        if (i > a) { let d = ''; for (let k = a; k < i; k++) d += (k > a ? 'L' : 'M') + px(X[k]).toFixed(1) + ' ' + py(v.hi[k]).toFixed(1); for (let k = i - 1; k >= a; k--) d += 'L' + px(X[k]).toFixed(1) + ' ' + py(v.lo[k]).toFixed(1); s('path', { d: d + 'Z', style: `fill:${v.barva}`, class: 'g-pas', 'fill-opacity': v.kryti }, svg); }
      }
    } else if (v.typ === 'cara') s('path', { d: cesta(v.y), class: 'g-krivka', style: `stroke:${v.barva};stroke-width:${v.sirka || 2}`, 'stroke-dasharray': v.carky ? '6 4' : undefined }, svg);
    else if (v.typ === 'sloupce') {
      const z = py(Math.max(y0, Math.min(y1, v.zaklad || 0)));
      for (let i = 0; i < X.length; i++) {
        if (!jeCislo(v.y[i])) continue;
        const a = py(v.y[i]), h = Math.abs(a - z); if (h < .05) continue;
        const r = Math.min(sirkaSl / 2, h, 3), x = px(X[i]) - sirkaSl / 2, nahoru = a < z, b = typeof v.barva === 'function' ? v.barva(i) : v.barva;
        s('path', { d: nahoru ? `M${x} ${z}V${a + r}q0 ${-r} ${r} ${-r}h${sirkaSl - 2 * r}q${r} 0 ${r} ${r}V${z}Z` : `M${x} ${z}V${a - r}q0 ${r} ${r} ${r}h${sirkaSl - 2 * r}q${r} 0 ${r} ${-r}V${z}Z`, style: `fill:${b}`, class: i === cfg.vybrany ? 'g-vybrany' : undefined }, svg);
      }
    } else if (v.typ === 'rozsah') {
      const w = Math.min(sirkaSl, v.sirka || 12);
      for (let i = 0; i < X.length; i++) { if (!jeCislo(v.lo[i]) || !jeCislo(v.hi[i])) continue; const a = py(v.hi[i]), b = py(v.lo[i]); s('rect', { x: px(X[i]) - w / 2, y: a, width: w, height: Math.max(1, b - a), rx: Math.min(3, w / 2), style: `fill:${v.barva}`, 'fill-opacity': v.kryti }, svg); }
    } else if (v.typ === 'body') {
      for (let i = 0; i < X.length; i++) if (jeCislo(v.y[i])) s('circle', { cx: px(X[i]), cy: py(v.y[i]), r: i === cfg.vybrany ? (v.r || 4) + 2 : v.r || 4, style: `fill:${typeof v.barva === 'function' ? v.barva(i) : v.barva}`, class: 'g-bod' }, svg);
    } else if (v.typ === 'hladina') {
      s('line', { x1: L, x2: W - R, y1: py(v.hodnota), y2: py(v.hodnota), class: 'g-hladina' }, svg); popisky.push([W - R - 2, py(v.hodnota) - 5, 'end', v.popis]);
    } else if (v.typ === 'znacka') {
      if (v.x < xa || v.x > xb) continue;
      s('line', { x1: px(v.x), x2: px(v.x), y1: T, y2: H - B, class: 'g-znacka' }, svg); if (v.popis) { const vp = px(v.x) > W * .7; popisky.push([px(v.x) + (vp ? -4 : 4), T + 10, vp ? 'end' : 'start', v.popis]); }
    }
  }
  for (const [x, y, k, t] of popisky) s('text', { x, y, class: 'g-popis', 'text-anchor': k }, svg).textContent = t;

  if (!cfg.tip) return;
  const nit = s('line', { y1: T, y2: H - B, class: 'g-nit', style: 'display:none' }, svg);
  let akt = -1;
  const ukaz = (i, mysX, mysY) => {
    akt = i; const b = svg.getBoundingClientRect(), x = px(X[i]);
    nit.setAttribute('x1', x); nit.setAttribute('x2', x); nit.style.display = '';
    ukazBublinu(cfg.tip(i), mysX === undefined ? b.left + x : mysX, mysY === undefined ? b.top + T + 30 : mysY);
  };
  const najdi = e => { const b = svg.getBoundingClientRect(), x = xa + (e.clientX - b.left - L) / (W - L - R) * (xb - xa); let a = 0, c = X.length - 1; while (c - a > 1) { const m = (a + c) >> 1; if (X[m] < x) a = m; else c = m; } return Math.abs(X[a] - x) < Math.abs(X[c] - x) ? a : c; };
  const pryc = () => { nit.style.display = 'none'; schovej(); };
  svg.addEventListener('pointermove', e => ukaz(najdi(e), e.clientX, e.clientY));
  svg.addEventListener('pointerdown', e => ukaz(najdi(e), e.clientX, e.clientY));
  svg.addEventListener('pointerleave', pryc); svg.addEventListener('blur', pryc);
  svg.addEventListener('keydown', e => {
    const k = { ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10 }[e.key];
    if (k) { e.preventDefault(); ukaz(Math.max(0, Math.min(X.length - 1, (akt < 0 ? (cfg.vybrany >= 0 ? cfg.vybrany : 0) : akt + k)))); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); ukaz(e.key === 'Home' ? 0 : X.length - 1); }
    else if (e.key === 'Enter' && cfg.klik && akt >= 0) { schovej(); cfg.klik(akt); }
  });
  if (cfg.klik) { svg.style.cursor = 'pointer'; svg.addEventListener('click', e => { schovej(); cfg.klik(najdi(e)); }); }
}

/* ---------- barvy odchylek: modrá – šedá – červená, 5 stupňů na každou stranu ---------- */
function odchylka(v, max) {
  if (!jeCislo(v)) return 'transparent';
  const k = Math.min(5, Math.ceil(Math.abs(v) / max * 5 - 1e-9));
  return k === 0 ? 'var(--g-str)' : `var(--g-${v > 0 ? 't' : 'z'}${k})`;
}
const BARVY_R = ['var(--g-su3)', 'var(--g-su2)', 'var(--g-su1)', 'var(--g-str)', 'var(--g-vl1)', 'var(--g-vl2)', 'var(--g-vl3)'];

/* mřížka měsíce × roky: cfg.roky, cfg.hodnota(iRok, mesic0) → číslo, cfg.barva(v), cfg.tip(iRok, m), cfg.klik(iRok, m), cfg.nazvy (12 zkratek) */
function mrizka(el, cfg) {
  el.textContent = ''; el.classList.add('g-graf');
  legenda(el, cfg.legenda);
  const n = cfg.roky.length, W = Math.max(260, Math.floor(el.clientWidth || 600)), R = cfg.nazvy.length, L = cfg.okraj || 34, sir = (W - L - 4) / n, v = 19, T = 4, H = T + R * v + 22;
  const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': cfg.popis }, el);
  for (let m = 0; m < R; m++) s('text', { x: L - 5, y: T + m * v + 14, class: 'g-osa', 'text-anchor': 'end' }, svg).textContent = cfg.nazvy[m];
  const mez = sir > 5 ? 1 : 0;
  for (let i = 0; i < n; i++) for (let m = 0; m < R; m++) { const h = cfg.hodnota(i, m); if (!jeCislo(h)) continue; s('rect', { x: (L + i * sir).toFixed(2), y: T + m * v, width: (sir - mez + (mez ? 0 : .3)).toFixed(2), height: v - 1, style: `fill:${cfg.barva(h)}` }, svg); }
  const k = [1, 2, 5, 10, 20, 50].find(q => q * sir > 42) || 50;
  cfg.roky.forEach((r, i) => { if (r % k === 0) s('text', { x: L + (i + .5) * sir, y: H - 7, class: 'g-osa', 'text-anchor': 'middle' }, svg).textContent = r; });
  const ram = s('rect', { class: 'g-ram', width: sir, height: v - 1, style: 'display:none' }, svg);
  let a = n - 1, b = 0;
  const ukaz = (x, y) => { ram.setAttribute('x', L + a * sir); ram.setAttribute('y', T + b * v); ram.style.display = ''; const q = svg.getBoundingClientRect(); ukazBublinu(cfg.tip(a, b), x === undefined ? q.left + L + a * sir : x, y === undefined ? q.top + T + b * v : y); };
  const kde = e => { const q = svg.getBoundingClientRect(); a = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - q.left - L) / sir))); b = Math.max(0, Math.min(R - 1, Math.floor((e.clientY - q.top - T) / v))); };
  svg.addEventListener('pointermove', e => { kde(e); ukaz(e.clientX, e.clientY); });
  const pryc = () => { ram.style.display = 'none'; schovej(); };
  svg.addEventListener('pointerleave', pryc); svg.addEventListener('blur', pryc);
  svg.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); a = Math.max(0, Math.min(n - 1, a + d[0])); b = Math.max(0, Math.min(R - 1, b + d[1])); ukaz(); } else if (e.key === 'Enter' && cfg.klik) { schovej(); cfg.klik(a, b); } });
  if (cfg.klik) { svg.style.cursor = 'pointer'; svg.addEventListener('click', e => { kde(e); schovej(); cfg.klik(a, b); }); }
}

window.GRAFY = { graf, mrizka, odchylka, BARVY_R, schovej, cislo };
})();
