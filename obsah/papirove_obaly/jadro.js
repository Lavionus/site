/* ============================================================
   papirove_obaly/jadro.js – jádro generátoru papírových obalů (bez DOM, jde require v node).
   Souřadnice rozvinu v mm, osa y DOLŮ (jako na papíře / v SVG), díváme se na stranu POTISKU
   (vnějšek obalu). Obal se skládá z „panelů“ (mnohoúhelníků) spojených klouby (ohyby).
   Obrys řezu se nekreslí ručně: hrany, které patří jen jednomu panelu, jsou řez, hrany sdílené
   dvěma panely jsou ohyb. Obrys je proto vždy uzavřený a odpovídá skládacímu modelu (vzor
   krabice_fefco/jadro.js). Ohyb „hora“ = při pohledu na potisk hřbet k nám (panel jde od
   pozorovatele, kladný úhel), „údolí“ = opačně.
   Skládání: panel se otočí kolem svého kloubu (rodič → dítě), vrstvy přeložených chlopní se
   odsadí o tloušťku t dovnitř. Ve 3D je x vpravo, y dolů, z k pozorovateli (vnějšek přední stěny).
   ============================================================ */
(function (koren) {
  'use strict';
  const EPS = 1e-6;

  /* ---------- materiály (typické hodnoty, stav 11/2026 – ověřit mikrometrem / listem výrobce) ---------- */
  const MATERIALY = [
    { id: 'p80', nazev: 'Kancelářský papír 80 g/m²', g: 80, t: 0.10, barva: '#f7f7f4' },
    { id: 'p120', nazev: 'Papír 120 g/m² (obálkový, kraft)', g: 120, t: 0.15, barva: '#f3efe6' },
    { id: 'k160', nazev: 'Kreslicí karton 160 g/m²', g: 160, t: 0.19, barva: '#f6f4ee' },
    { id: 'k200', nazev: 'Kreslicí karton 200 g/m²', g: 200, t: 0.24, barva: '#f6f4ee' },
    { id: 'k250', nazev: 'Karton 250 g/m²', g: 250, t: 0.30, barva: '#f4f2ec' },
    { id: 'k300', nazev: 'Karton 300 g/m²', g: 300, t: 0.36, barva: '#f4f2ec' },
    { id: 'gc300', nazev: 'Skládačkový karton GC1 300 g/m²', g: 300, t: 0.45, barva: '#f2f2ee' },
    { id: 'gc350', nazev: 'Skládačkový karton GC1 350 g/m²', g: 350, t: 0.52, barva: '#f2f2ee' },
    { id: 'kraft', nazev: 'Kraftový karton 300 g/m²', g: 300, t: 0.40, barva: '#c49a6c' },
    { id: 'seda', nazev: 'Šedá lepenka 1 mm (≈ 600 g/m²)', g: 600, t: 1.0, barva: '#9b9a94' }
  ];
  const MATERIALY_DATUM = '11/2026';

  /* ---------- formáty obálek (vnější rozměr hotové obálky, mm) ----------
     ISO 269:1985 (zrušena 2009 bez náhrady, rozměry se dál používají) a DIN 678-1 – stejné hodnoty. */
  const OBALKY = [
    { id: 'C6', nazev: 'C6', w: 162, h: 114, obsah: 'A6 (A4 složená na čtvrtiny)', zdroj: 'ISO 269 / DIN 678-1' },
    { id: 'C5', nazev: 'C5', w: 229, h: 162, obsah: 'A5 (A4 složená napůl)', zdroj: 'ISO 269 / DIN 678-1' },
    { id: 'C4', nazev: 'C4', w: 324, h: 229, obsah: 'A4 nepřeložená', zdroj: 'ISO 269 / DIN 678-1' },
    { id: 'DL', nazev: 'DL', w: 220, h: 110, obsah: '⅓ A4 (A4 složená na třetiny)', zdroj: 'ISO 269 / DIN 678-1' },
    { id: 'C65', nazev: 'C6/C5', w: 229, h: 114, obsah: '⅓ A4', zdroj: 'ISO 269 / DIN 678-1' },
    { id: 'B6', nazev: 'B6', w: 176, h: 125, obsah: 'C6 obálka nebo A6 karta', zdroj: 'ISO 269 / DIN 678-1' },
    { id: 'ctv', nazev: 'čtvercová 155', w: 155, h: 155, obsah: 'přání 150 × 150 mm', zdroj: 'běžný obchodní rozměr – ověřit' }
  ];

  /* ---------- formáty archů ---------- */
  const ARCHY = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594], SRA3: [320, 450], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };

  /* ---------- pomocné 2D ---------- */
  const R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const kl = (v) => Math.round(v * 1e4) / 1e4;
  const klic = (p) => kl(p[0]) + ',' + kl(p[1]);
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const norm2 = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
  function plochaPoly(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  function obvod(p, uzavrena) { let s = 0; for (let i = 0; i < p.length - (uzavrena ? 0 : 1); i++) s += dist(p[i], p[(i + 1) % p.length]); return s; }
  function teziste(poly) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], c = p[0] * q[1] - q[0] * p[1]; a += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c; }
    if (Math.abs(a) < 1e-9) { let x = 0, y = 0; for (const p of poly) { x += p[0]; y += p[1]; } return [x / poly.length, y / poly.length]; }
    return [cx / (3 * a), cy / (3 * a)];
  }
  function bbox(body) {
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const p of body) { if (p[0] < minx) minx = p[0]; if (p[0] > maxx) maxx = p[0]; if (p[1] < miny) miny = p[1]; if (p[1] > maxy) maxy = p[1]; }
    return { minx, miny, maxx, maxy, w: maxx - minx, h: maxy - miny };
  }
  // kružnicový oblouk z a do b s průhybem f (kladný = vlevo od směru a→b při ose y dolů = „ven“ podle znaménka), n úseků, BEZ koncových bodů
  function oblouk(a, b, f, n) {
    const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy), out = [];
    if (Math.abs(f) < EPS || c < EPS) return out;
    const nx = -dy / c, ny = dx / c, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const r = (c * c / 4 + f * f) / (2 * Math.abs(f)), sg = Math.sign(f);
    const cx = mx + nx * sg * (Math.abs(f) - r), cy = my + ny * sg * (Math.abs(f) - r);
    const ua = Math.atan2(a[1] - cy, a[0] - cx), uv = Math.atan2(my + ny * f - cy, mx + nx * f - cx);
    let ub = Math.atan2(b[1] - cy, b[0] - cx);
    const nrm = (u) => { while (u < 0) u += 2 * Math.PI; while (u >= 2 * Math.PI) u -= 2 * Math.PI; return u; };
    const d1 = nrm(ub - ua), dv = nrm(uv - ua);
    const delta = dv < d1 ? d1 : d1 - 2 * Math.PI;
    for (let i = 1; i < n; i++) { const u = ua + delta * i / n; out.push([cx + r * Math.cos(u), cy + r * Math.sin(u)]); }
    return out;
  }
  function delkaOblouku(c, f) { if (Math.abs(f) < EPS) return c; const r = (c * c / 4 + f * f) / (2 * Math.abs(f)); return 2 * r * Math.asin(Math.min(1, c / (2 * r))); }
  // zaoblení vybraných rohů mnohoúhelníku poloměrem r (n úseků na roh)
  function zaobli(poly, indexy, r, n) {
    n = n || 6; const out = [];
    for (let i = 0; i < poly.length; i++) {
      if (!indexy.includes(i) || r <= EPS) { out.push(poly[i]); continue; }
      const p = poly[i], a = poly[(i - 1 + poly.length) % poly.length], b = poly[(i + 1) % poly.length];
      const ua = norm2([a[0] - p[0], a[1] - p[1]]), ub = norm2([b[0] - p[0], b[1] - p[1]]);
      const uhel = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1])));
      if (uhel < 1e-3 || uhel > Math.PI - 1e-3) { out.push(p); continue; }
      const dl = Math.min(r / Math.tan(uhel / 2), dist(a, p) * 0.49, dist(b, p) * 0.49);
      const rr = dl * Math.tan(uhel / 2);
      const p1 = [p[0] + ua[0] * dl, p[1] + ua[1] * dl], p2 = [p[0] + ub[0] * dl, p[1] + ub[1] * dl];
      const bis = norm2([ua[0] + ub[0], ua[1] + ub[1]]), dc = rr / Math.sin(uhel / 2);
      const c = [p[0] + bis[0] * dc, p[1] + bis[1] * dc];
      const u1 = Math.atan2(p1[1] - c[1], p1[0] - c[0]), u2 = Math.atan2(p2[1] - c[1], p2[0] - c[0]);
      let d = u2 - u1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      for (let k = 0; k <= n; k++) { const u = u1 + d * k / n; out.push([c[0] + rr * Math.cos(u), c[1] + rr * Math.sin(u)]); }
    }
    return out;
  }
  function elipsa(cx, cy, rx, ry, n) { const o = []; for (let i = 0; i < n; i++) { const u = 2 * Math.PI * i / n; o.push([cx + rx * Math.cos(u), cy + ry * Math.sin(u)]); } return o; }
  function zaoblenyObdelnik(x, y, w, h, r, n) { r = Math.max(0, Math.min(r, w / 2 - 0.01, h / 2 - 0.01)); return r > 0.01 ? zaobli(R(x, y, w, h), [0, 1, 2, 3], r, n || 6) : R(x, y, w, h); }
  const fmt = (v, d) => { const k = Math.pow(10, d == null ? 1 : d); return (Math.round(v * k) / k).toString().replace('.', ','); };

  // vzdálenost bodu od úsečky
  function vzdUsecka(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const u = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
    return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
  }
  // vlastní průsečík dvou úseček (ne v koncových bodech)
  function protinajiSe(a, b, c, d, tol) {
    tol = tol == null ? 1e-7 : tol;
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = cross2(r, s);
    if (Math.abs(den) < 1e-12) return false;
    const q = [c[0] - a[0], c[1] - a[1]], u = cross2(q, s) / den, v = cross2(q, r) / den;
    return u > tol && u < 1 - tol && v > tol && v < 1 - tol;
  }
  function uvnitr(p, poly) {
    let in_ = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (((a[1] > p[1]) !== (b[1] > p[1])) && (p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0])) in_ = !in_;
    }
    return in_;
  }
  function vzdOdObrysu(p, poly) { let m = Infinity; for (let i = 0; i < poly.length; i++) m = Math.min(m, vzdUsecka(p, poly[i], poly[(i + 1) % poly.length])); return m; }
  // samoprotnutí uzavřené lomené čáry
  function samoprotnuti(loop) {
    const n = loop.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (protinajiSe(loop[i], loop[(i + 1) % n], loop[j], loop[(j + 1) % n], 1e-6)) return [i, j];
    }
    return null;
  }
  // překrývají se dva mnohoúhelníky plochou (dotyk hranou nevadí)? tol = hloubka průniku v mm
  function prekryv2d(A, B, tol) {
    tol = tol == null ? 0.05 : tol;
    const ba = bbox(A), bb = bbox(B);
    if (ba.maxx < bb.minx + tol || bb.maxx < ba.minx + tol || ba.maxy < bb.miny + tol || bb.maxy < ba.miny + tol) return false;
    for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++)
      if (protinajiSe(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length], 1e-4)) {
        // průsečík hran – ověřit, že nejde jen o dotyk (bod kousek uvnitř obou)
        const a = A[i], b = A[(i + 1) % A.length], c = B[j], d = B[(j + 1) % B.length];
        const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = cross2(r, s);
        const u = cross2([c[0] - a[0], c[1] - a[1]], s) / den, P = [a[0] + u * r[0], a[1] + u * r[1]];
        for (const [ox, oy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = [P[0] + ox * tol * 2, P[1] + oy * tol * 2]; if (uvnitr(q, A) && uvnitr(q, B) && vzdOdObrysu(q, A) > tol && vzdOdObrysu(q, B) > tol) return true; }
      }
    // vrchol (nebo těžiště) jednoho uvnitř druhého
    const vzorky = (P) => P.concat([teziste(P)], P.map((p, i) => { const q = P[(i + 1) % P.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }));
    for (const p of vzorky(A)) if (uvnitr(p, B) && vzdOdObrysu(p, B) > tol && (uvnitr(p, A) || vzdOdObrysu(p, A) < 1e-6)) { if (tol <= 0 || vzdOdObrysu(p, B) > tol) return true; }
    for (const p of vzorky(B)) if (uvnitr(p, A) && vzdOdObrysu(p, A) > tol && (uvnitr(p, B) || vzdOdObrysu(p, B) < 1e-6)) return true;
    return false;
  }
  // nejmenší vzdálenost dvou mnohoúhelníků (0 = protínají se / jeden v druhém)
  function vzdPoly(A, B) {
    for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (protinajiSe(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length], 0)) return 0;
    if (uvnitr(A[0], B) || uvnitr(B[0], A)) return 0;
    let m = Infinity;
    for (const p of A) m = Math.min(m, vzdOdObrysu(p, B));
    for (const p of B) m = Math.min(m, vzdOdObrysu(p, A));
    return m;
  }
  // Douglas–Peucker pro uzavřenou smyčku
  function zjednodus(loop, eps) {
    if (loop.length < 8) return loop.slice();
    const dp = (pts) => {
      if (pts.length < 3) return pts;
      let mi = 0, md = 0;
      for (let i = 1; i < pts.length - 1; i++) { const d = vzdUsecka(pts[i], pts[0], pts[pts.length - 1]); if (d > md) { md = d; mi = i; } }
      if (md <= eps) return [pts[0], pts[pts.length - 1]];
      const l = dp(pts.slice(0, mi + 1)), r = dp(pts.slice(mi));
      return l.slice(0, -1).concat(r);
    };
    // rozdělit v nejvzdálenějším bodě od prvního
    let far = 0, fd = 0; for (let i = 1; i < loop.length; i++) { const d = dist(loop[0], loop[i]); if (d > fd) { fd = d; far = i; } }
    const a = dp(loop.slice(0, far + 1)), b = dp(loop.slice(far).concat([loop[0]]));
    return a.slice(0, -1).concat(b.slice(0, -1));
  }
  // odsazení konvexního mnohoúhelníku: d[i] = posun hrany i (kladný = ven); pro nekonvexní vrací null
  function odsadKonvexni(poly, d) {
    const n = poly.length, s = Math.sign(plochaPoly(poly)) || 1;
    for (let i = 0; i < n; i++) { const a = poly[(i - 1 + n) % n], b = poly[i], c = poly[(i + 1) % n]; if (s * cross2([b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]]) < -1e-9) return null; }
    const cary = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], u = norm2([b[0] - a[0], b[1] - a[1]]);
      const nn = s > 0 ? [u[1], -u[0]] : [-u[1], u[0]]; // vnější normála (y dolů: plocha>0 = po směru hodin na obrazovce)
      const di = typeof d === 'number' ? d : d[i];
      cary.push({ p: [a[0] + nn[0] * di, a[1] + nn[1] * di], u });
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const A = cary[(i - 1 + n) % n], B = cary[i], den = cross2(A.u, B.u);
      if (Math.abs(den) < 1e-9) { out.push(B.p); continue; }
      const q = [B.p[0] - A.p[0], B.p[1] - A.p[1]], u = cross2(q, B.u) / den;
      out.push([A.p[0] + A.u[0] * u, A.p[1] + A.u[1] * u]);
    }
    return out;
  }

  /* ---------- stavitel dílu ---------- */
  function Dil(nazev, id) {
    this.nazev = nazev; this.id = id || 'dil';
    this.panely = []; this.diry = []; this.rezy = []; this.perf = []; this.lepidlo = []; this.folie = []; this.spoje = []; this.kotvy = {};
  }
  /* panel: id, poly, o = { rodic, kloub [a,b], uhel (° ; kladný = hora), faze, vrstva (násobek t dovnitř),
     druh ('stena'|'vicko'|'dno'|'chlopen'|'lepeni'|'zasuv'|'prach'|'ucho'|'lem'), nazev, skup (skupina pro potisk),
     typ ('hora'|'udoli' – přebije znaménko úhlu, např. u ohybu s úhlem 0), virt (pomyslný kloub bez čáry),
     cil { panel, bod, odsaz } (úhel se dopočítá, aby bod ležel v rovině cílového panelu) } */
  Dil.prototype.p = function (id, poly, o) {
    o = o || {};
    this.panely.push({ id, poly, rodic: o.rodic || null, kloub: o.kloub || null, uhel: o.uhel == null ? 90 : o.uhel, faze: o.faze || 0,
      vrstva: o.vrstva || 0, druh: o.druh || 'stena', nazev: o.nazev || '', skup: o.skup || id, typ: o.typ || null, virt: !!o.virt, cil: o.cil || null, potisk: o.potisk !== false });
    return this;
  };
  Dil.prototype.panel = function (id) { return this.panely.find(p => p.id === id); };

  /* ---------- zpracování dílu: řez, ohyby, délky ---------- */
  // klíč bodu s tolerancí (zaokrouhlení na mřížku by rozdělilo body těsně u hranice buňky)
  function klicovac() {
    const bunky = new Map(); let n = 0;
    return (p) => {
      const ix = Math.round(p[0] * 1000), iy = Math.round(p[1] * 1000);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = bunky.get((ix + a) + ',' + (iy + b));
        if (l) for (const z of l) if (Math.abs(z.p[0] - p[0]) < 2e-5 && Math.abs(z.p[1] - p[1]) < 2e-5) return z.k;
      }
      const k = 'v' + (n++), kk = ix + ',' + iy;
      if (!bunky.has(kk)) bunky.set(kk, []);
      bunky.get(kk).push({ p, k });
      return k;
    };
  }
  function zpracujDil(d) {
    const klic = klicovac();
    // všechny vrcholy (pro dělení hran v T-spojích)
    const vrcholy = new Map();
    for (const p of d.panely) for (const v of p.poly) vrcholy.set(klic(v), v);
    const vrch = [...vrcholy.values()];
    const segs = new Map();
    for (const p of d.panely) {
      const n = p.poly.length;
      for (let i = 0; i < n; i++) {
        const a = p.poly[i], b = p.poly[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        if (L2 < 1e-10) continue;
        const ts = [0, 1];
        const bx0 = Math.min(a[0], b[0]) - 1e-4, bx1 = Math.max(a[0], b[0]) + 1e-4, by0 = Math.min(a[1], b[1]) - 1e-4, by1 = Math.max(a[1], b[1]) + 1e-4;
        for (const v of vrch) {
          if (v[0] < bx0 || v[0] > bx1 || v[1] < by0 || v[1] > by1) continue;
          const u = ((v[0] - a[0]) * dx + (v[1] - a[1]) * dy) / L2;
          if (u <= 1e-9 || u >= 1 - 1e-9) continue;
          const px = a[0] + u * dx - v[0], py = a[1] + u * dy - v[1];
          if (px * px + py * py < 1e-8) ts.push(u);
        }
        ts.sort((x, y) => x - y);
        for (let k = 0; k < ts.length - 1; k++) {
          if (ts[k + 1] - ts[k] < 1e-9) continue;
          const pa = [a[0] + ts[k] * dx, a[1] + ts[k] * dy], pb = [a[0] + ts[k + 1] * dx, a[1] + ts[k + 1] * dy];
          const ka = klic(pa), kb = klic(pb); if (ka === kb) continue;
          const kk = ka < kb ? ka + '|' + kb : kb + '|' + ka;
          let s = segs.get(kk); if (!s) { s = { a: pa, b: pb, ka, kb, panely: [] }; segs.set(kk, s); }
          s.panely.push(p.id);
        }
      }
    }
    const podle = new Map(d.panely.map(p => [p.id, p]));
    const rez = [], ohyby = [], chyby = [];
    for (const s of segs.values()) {
      if (s.panely.length === 1) rez.push(s);
      else if (s.panely.length === 2) {
        const [p1, p2] = s.panely.map(id => podle.get(id));
        const dite = p1.rodic === p2.id ? p1 : p2.rodic === p1.id ? p2 : null;
        if (dite && dite.virt) continue;
        let typ = 'hora';
        if (dite) typ = dite.typ || (dite.uhel < 0 ? 'udoli' : 'hora');
        else typ = typSourozencu(p1, p2, podle);
        ohyby.push({ a: s.a, b: s.b, typ, panely: s.panely });
      } else chyby.push('hrana sdílená ' + s.panely.length + '× (' + s.panely.join(', ') + ')');
    }
    // řetězení obrysu do smyček
    const sous = new Map();
    for (const s of rez) for (const k of [s.ka, s.kb]) { if (!sous.has(k)) sous.set(k, []); sous.get(k).push(s); }
    for (const [k, l] of sous) if (l.length !== 2) chyby.push('vrchol obrysu ' + k + ' má stupeň ' + l.length);
    const smycky = [], pouzite = new Set();
    for (const s0 of rez) {
      if (pouzite.has(s0)) continue;
      const sm = [s0.a]; let akt = s0, kon = s0.kb; pouzite.add(s0);
      let uzavrena = false;
      for (let g = 0; g < 200000; g++) {
        sm.push(akt.ka === kon ? akt.a : akt.b);
        if (kon === s0.ka) { uzavrena = true; break; }
        const dal = (sous.get(kon) || []).find(x => !pouzite.has(x));
        if (!dal) break;
        pouzite.add(dal); akt = dal; kon = dal.ka === kon ? dal.kb : dal.ka;
      }
      if (uzavrena && klic(sm[sm.length - 1]) === klic(sm[0])) sm.pop(); else chyby.push('neuzavřená smyčka obrysu');
      smycky.push(zjednodusKolinearni(sm));
    }
    // vnější smyčka = největší plocha; ostatní (otvory mezi panely) jsou díry
    smycky.sort((a, b) => Math.abs(plochaPoly(b)) - Math.abs(plochaPoly(a)));
    const diry = smycky.slice(1).concat(d.diry.map(h => h.slice()));
    const obrys = smycky[0] || [];
    // ohyby: odečíst zářezy (řezy ležící na čáře ohybu) a sloučit navazující úseky stejného typu
    let ohybyCisté = [];
    for (const o of ohyby) ohybyCisté.push(...odectiRezy(o, d.rezy));
    const sloucene = slucUseky(ohybyCisté);
    let plocha = 0; for (const p of d.panely) plocha += Math.abs(plochaPoly(p.poly));
    for (const h of d.diry) plocha -= Math.abs(plochaPoly(h));
    const box = bbox(obrys.length ? obrys : d.panely.flatMap(p => p.poly));
    const delky = {
      rez: obvod(obrys, true) + diry.reduce((s, h) => s + obvod(h, true), 0) + d.rezy.reduce((s, r) => s + obvod(r, false), 0),
      hora: sloucene.filter(o => o.typ === 'hora').reduce((s, o) => s + dist(o.a, o.b), 0),
      udoli: sloucene.filter(o => o.typ === 'udoli').reduce((s, o) => s + dist(o.a, o.b), 0),
      perf: d.perf.reduce((s, p) => s + obvod(p, false), 0),
      lepidlo: d.lepidlo.reduce((s, p) => s + Math.abs(plochaPoly(p)), 0)
    };
    return { obrys, diry, ohyby: sloucene, rezy: d.rezy, perf: d.perf, lepidlo: d.lepidlo, folie: d.folie, plocha, box, delky, chyby };
  }
  // hrana mezi dvěma panely, které nejsou rodič–dítě (např. sousední lemy tašky): typ podle hrany jejich rodičů,
  // u panelů přehnutých o 180° obráceně (hora ↔ údolí)
  function typSourozencu(p1, p2, podle) {
    if (p1.typ && !p1.rodic) return p1.typ;
    const r1 = podle.get(p1.rodic), r2 = podle.get(p2.rodic);
    if (r1 && r2 && r1 !== r2) {
      const dite = r1.rodic === r2.id ? r1 : r2.rodic === r1.id ? r2 : null;
      if (dite) {
        let typ = dite.typ || (dite.uhel < 0 ? 'udoli' : 'hora');
        if (Math.abs(p1.uhel) >= 179 && Math.abs(p2.uhel) >= 179) typ = typ === 'hora' ? 'udoli' : 'hora';
        return typ;
      }
    }
    return p1.typ || p2.typ || 'hora';
  }
  function zjednodusKolinearni(sm) {
    const out = [];
    for (let i = 0; i < sm.length; i++) {
      const a = sm[(i - 1 + sm.length) % sm.length], b = sm[i], c = sm[(i + 1) % sm.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) < 1e-7 * Math.max(1, dist(a, b) * dist(b, c)) && ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) > 0) continue;
      out.push(b);
    }
    return out;
  }
  // odečte z ohybu kolineární řezy (zámkové zářezy na konci ohybu)
  function odectiRezy(o, rezy) {
    let casti = [[0, 1]];
    const dx = o.b[0] - o.a[0], dy = o.b[1] - o.a[1], L2 = dx * dx + dy * dy;
    for (const r of rezy) {
      if (r.length !== 2) continue;
      const [p, q] = r;
      if (vzdPrimka(p, o.a, o.b) > 1e-4 || vzdPrimka(q, o.a, o.b) > 1e-4) continue;
      let u1 = ((p[0] - o.a[0]) * dx + (p[1] - o.a[1]) * dy) / L2, u2 = ((q[0] - o.a[0]) * dx + (q[1] - o.a[1]) * dy) / L2;
      if (u1 > u2) [u1, u2] = [u2, u1];
      const nove = [];
      for (const [s, e] of casti) {
        if (u2 <= s || u1 >= e) { nove.push([s, e]); continue; }
        if (u1 > s) nove.push([s, u1]);
        if (u2 < e) nove.push([u2, e]);
      }
      casti = nove;
    }
    return casti.filter(([s, e]) => (e - s) * Math.sqrt(L2) > 0.05).map(([s, e]) => ({ a: [o.a[0] + s * dx, o.a[1] + s * dy], b: [o.a[0] + e * dx, o.a[1] + e * dy], typ: o.typ }));
  }
  function vzdPrimka(p, a, b) { const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0], d[1]) || 1; return Math.abs(cross2(d, [p[0] - a[0], p[1] - a[1]])) / L; }
  function slucUseky(us) {
    const skup = new Map();
    for (const o of us) {
      const a = o.a, b = o.b;
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
      if (dx < -1e-9 || (Math.abs(dx) < 1e-9 && dy < 0)) { dx = -dx; dy = -dy; }
      const c = -dy * a[0] + dx * a[1];
      const k = o.typ + ':' + kl(dx * 1000) + ',' + kl(dy * 1000) + ',' + Math.round(c * 1000);
      if (!skup.has(k)) skup.set(k, { typ: o.typ, l: [] });
      const ua = a[0] * dx + a[1] * dy, ub = b[0] * dx + b[1] * dy;
      skup.get(k).l.push([Math.min(ua, ub), Math.max(ua, ub), ua < ub ? a : b, ua < ub ? b : a]);
    }
    const out = [];
    for (const g of skup.values()) {
      g.l.sort((x, y) => x[0] - y[0]);
      let cur = null;
      for (const s of g.l) {
        if (cur && s[0] <= cur[1] + 1e-6) { if (s[1] > cur[1]) { cur[1] = s[1]; cur[3] = s[3]; } }
        else { if (cur) out.push({ a: cur[2], b: cur[3], typ: g.typ }); cur = s.slice(); }
      }
      if (cur) out.push({ a: cur[2], b: cur[3], typ: g.typ });
    }
    return out;
  }

  /* ---------- skládání: matice 3×4 (řádkově) ---------- */
  const mI = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  function mMul(a, b) {
    const o = new Array(12);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
      o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3];
    }
    return o;
  }
  function mBod(m, p) { const x = p[0], y = p[1], z = p[2] || 0; return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]; }
  function mSmer(m, v) { return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]]; }
  function mPosun(x, y, z) { return [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]; }
  function mRotOsa(o, u, th) { // rotace kolem osy bodem o (3D) se směrem u (jednotkový)
    const c = Math.cos(th), s = Math.sin(th), C = 1 - c, [x, y, z] = u;
    const Rr = [c + x * x * C, x * y * C - z * s, x * z * C + y * s, 0, y * x * C + z * s, c + y * y * C, y * z * C - x * s, 0, z * x * C - y * s, z * y * C + x * s, c + z * z * C, 0];
    return mMul(mPosun(o[0], o[1], o[2] || 0), mMul(Rr, mPosun(-o[0], -o[1], -(o[2] || 0))));
  }
  const v3sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const v3dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const v3cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const v3norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // rotace panelu kolem kloubu o úhel (°): kladný úhel = hora = panel odchází od pozorovatele (−z)
  function rotKloub(p, uhelDeg) {
    const [a, b] = p.kloub, u = norm2([b[0] - a[0], b[1] - a[1]]);
    const c = teziste(p.poly), zn = Math.sign(cross2(u, [c[0] - a[0], c[1] - a[1]])) || 1;
    // kladná rotace kolem u posune bod ve směru z = cross2(u, v) → chceme −z pro kladný úhel
    return mRotOsa([a[0], a[1], 0], [u[0], u[1], 0], -zn * uhelDeg * Math.PI / 180);
  }
  function fazeDilu(d) { return [...new Set(d.panely.filter(p => p.rodic).map(p => p.faze))].sort((a, b) => a - b); }
  // matice panelů při složení s ∈ ⟨0,1⟩ (fáze postupně). Úhly s cílem se dopočítají při s = 1 a škálují.
  function slozDil(d, s, t) {
    t = t || 0;
    const faze = fazeDilu(d), nf = Math.max(1, faze.length);
    const podle = new Map(d.panely.map(p => [p.id, p]));
    if (!d._cile) d._cile = new Map();
    const mat = new Map();
    const lokal = (p) => { const fi = faze.indexOf(p.faze); return Math.max(0, Math.min(1, s * nf - fi)); };
    const spocti = (p, zas) => {
      if (mat.has(p.id)) return mat.get(p.id);
      if (!p.rodic) { mat.set(p.id, mI()); return mat.get(p.id); }
      const mr = spocti(podle.get(p.rodic), zas);
      if (!p.kloub) { mat.set(p.id, mr); return mr; } // zakřivený ohyb – tvar dodá vlastni3d
      let uhel = p.uhel;
      if (p.cil) uhel = uhelCile(d, p, mr, t);
      const m = mMul(mr, rotKloub(p, uhel * lokal(p)));
      mat.set(p.id, m); return m;
    };
    for (const p of d.panely) spocti(p);
    return mat;
  }
  // matice při úplném složení (pro cíle)
  function slozenoPlne(d, t) { if (!d._plne || d._plneT !== t) { d._plne = null; d._plne = slozDil(d, 1, t); d._plneT = t; } return d._plne; }
  function rovinaPanelu(d, id, t, mat) {
    const p = d.panel(id), m = (mat || slozenoPlne(d, t)).get(id);
    const n = v3norm(mSmer(m, [0, 0, 1]));
    const o = mBod(m, [p.poly[0][0], p.poly[0][1], -p.vrstva * t]);
    return { n, o };
  }
  function uhelCile(d, p, mr, t) {
    const key = p.id + '@' + t;
    if (d._cile.has(key)) return d._cile.get(key);
    d._cile.set(key, p.uhel); // ochrana proti zacyklení
    const cp = d.panel(p.cil.panel);
    // cílová rovina při plném složení (rodič cílového panelu může mít také cíl – rekurze přes slozDil)
    const plne = slozDil(d, 1, t);
    const ro = rovinaPanelu(d, cp.id, t, plne);
    const bod = p.cil.bod || p.poly.reduce((best, q) => vzdUsecka(q, p.kloub[0], p.kloub[1]) > vzdUsecka(best, p.kloub[0], p.kloub[1]) ? q : best, p.poly[0]);
    const odsaz = (p.cil.odsaz || 0) * t;
    const f = (u) => { const m = mMul(mr, rotKloub(p, u)); const q = mBod(m, [bod[0], bod[1], -p.vrstva * t]); return v3dot(v3sub(q, ro.o), ro.n) - odsaz; };
    const smer = p.uhel < 0 ? -1 : 1;
    let best = p.uhel, bestV = Infinity, prev = null, prevU = 0, nalez = null;
    for (let k = 0; k <= 180; k += 1) {
      const u = smer * k, v = f(u);
      if (Math.abs(v) < bestV) { bestV = Math.abs(v); best = u; }
      if (prev != null && Math.sign(v) !== Math.sign(prev) && k > 2) { nalez = [prevU, u]; break; }
      prev = v; prevU = u;
    }
    if (nalez) {
      let [a, b] = nalez, fa = f(a);
      for (let i = 0; i < 50; i++) { const c = (a + b) / 2, fc = f(c); if (Math.sign(fc) === Math.sign(fa)) { a = c; fa = fc; } else b = c; }
      best = (a + b) / 2;
    }
    d._cile.set(key, best);
    return best;
  }
  // panely ve 3D: [{p, pts3, n (vnější normála), m}]
  function panely3d(d, s, t, mat) {
    mat = mat || slozDil(d, s, t);
    return d.panely.map(p => {
      const m = mat.get(p.id), z = -p.vrstva * t * Math.min(1, s * 4);
      return { p, m, pts3: p.poly.map(q => mBod(m, [q[0], q[1], z])), n: v3norm(mSmer(m, [0, 0, 1])), z };
    });
  }

  /* ---------- měření složeného modelu ---------- */
  // rozměry mezi středními rovinami stěn (druh 'stena', 'dno', 'vicko') v osách kořenového panelu; vnitřní = − t
  function merKvadr(d, t, druhy) {
    druhy = druhy || ['stena'];
    const P = panely3d(d, 1, t, slozenoPlne(d, t)).filter(x => druhy.includes(x.p.druh));
    const b = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
    for (const x of P) for (const q of x.pts3) for (let k = 0; k < 3; k++) { b[k][0] = Math.min(b[k][0], q[k]); b[k][1] = Math.max(b[k][1], q[k]); }
    return { x: b[0][1] - b[0][0], y: b[1][1] - b[1][0], z: b[2][1] - b[2][0], box: b };
  }
  // ve složeném stavu: dvojice rovnoběžných panelů ve stejné rovině (stejná vrstva), které se překrývají
  function kolize(d, t) {
    const P = panely3d(d, 1, t, slozenoPlne(d, t));
    const out = [];
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const A = P[i], B = P[j];
      if (Math.abs(Math.abs(v3dot(A.n, B.n)) - 1) > 1e-4) continue;
      // ve stejné rovině jen když leží všechny vrcholy B v rovině A (ouško sklopené pod střechu se jí dotýká jen kloubem)
      const tolR = Math.max(0.02, t * 0.25);
      if (B.pts3.some(q => Math.abs(v3dot(v3sub(q, A.pts3[0]), A.n)) > tolR)) continue;
      // promítnout do roviny A
      const e1 = v3norm(v3sub(A.pts3[1], A.pts3[0])), e2 = v3cross(A.n, e1);
      const pr = (q) => { const v = v3sub(q, A.pts3[0]); return [v3dot(v, e1), v3dot(v, e2)]; };
      const a2 = A.pts3.map(pr), b2 = B.pts3.map(pr);
      if (prekryv2d(a2, b2, 0.15)) out.push([A.p.id, B.p.id]);
    }
    return out;
  }
  // spoje: dvojice hran, které se po složení mají potkat (lepená hrana, zámek) – délka a vzdálenost ve 3D
  function overSpoje(d, t) {
    const mat = slozenoPlne(d, t), out = [];
    for (const s of d.spoje) {
      const ma = mat.get(s.a[0]), mb = mat.get(s.b[0]);
      const pa = d.panel(s.a[0]), pb = d.panel(s.b[0]);
      const A = s.a[1].map(q => mBod(ma, [q[0], q[1], -pa.vrstva * t])), B = s.b[1].map(q => mBod(mb, [q[0], q[1], -pb.vrstva * t]));
      const la = dist(s.a[1][0], s.a[1][1]), lb = dist(s.b[1][0], s.b[1][1]);
      // hrany mohou mít opačný směr
      const d1 = Math.max(Math.hypot(...v3sub(A[0], B[0])), Math.hypot(...v3sub(A[1], B[1])));
      const d2 = Math.max(Math.hypot(...v3sub(A[0], B[1])), Math.hypot(...v3sub(A[1], B[0])));
      out.push({ nazev: s.nazev || (s.a[0] + '↔' + s.b[0]), la, lb, vzd: Math.min(d1, d2) });
    }
    return out;
  }
  /* ---------- postup skládání a lepení ----------
     Ke každé lepené ploše najde panel, na kterém leží (vlastnik), a panel, ke kterému se po složení přitiskne (cil).
     Stejné plochy (zoubky dna…) mají jedno číslo. Kroky jdou podle fází skládání: ohyby, pak lepení, zasunutí. */
  function postup(d, t, prvni) {
    const mat = slozenoPlne(d, t), podle = new Map(d.panely.map(p => [p.id, p]));
    const faze = fazeDilu(d), fazePanelu = (p) => { let m = -1; for (let q = p, i = 0; q && i < 50; q = podle.get(q.rodic), i++) if (q.rodic && !q.virt) m = Math.max(m, faze.indexOf(q.faze)); return m; };
    const plochy = [], skupiny = new Map(); let cislo = prvni || 1;
    for (const l of d.lepidlo) {
      const c = teziste(l), vl = d.panely.find(p => uvnitr(c, p.poly)); if (!vl) continue;
      const m = mat.get(vl.id), b3 = mBod(m, [c[0], c[1], -vl.vrstva * t]), n1 = v3norm(mSmer(m, [0, 0, 1]));
      let cil = null, nej = Infinity;
      if (!d.vlastni3d || vl.kloub) for (const p of d.panely) {
        if (p === vl || p.virt && p.druh !== 'stit') continue;
        const mp = mat.get(p.id), n = v3norm(mSmer(mp, [0, 0, 1])); if (Math.abs(v3dot(n, n1)) < 0.98) continue;
        const o = mBod(mp, [p.poly[0][0], p.poly[0][1], -p.vrstva * t]), h = Math.abs(v3dot(v3sub(b3, o), n)); if (h > 4 * t + 0.6 || h >= nej) continue;
        // zpět do rozvinu cílového panelu (rotace je ortonormální → transponovaná)
        const q = v3sub(b3, [mp[3], mp[7], mp[11]]), r = [mp[0] * q[0] + mp[4] * q[1] + mp[8] * q[2], mp[1] * q[0] + mp[5] * q[1] + mp[9] * q[2]];
        if (uvnitr(r, p.poly)) { nej = h; cil = p; }
      }
      const krok = Math.max(0, fazePanelu(vl), cil ? fazePanelu(cil) : 0);
      const kl = krok + '|' + (vl.nazev || vl.druh) + '|' + (cil ? cil.nazev || cil.druh : '');
      plochy.push({ poly: l, stred: c, r: Math.min(...l.map((q, i) => vzdUsecka(c, q, l[(i + 1) % l.length]))), panel: vl.id, cil: cil ? cil.id : null, krok, kl });
    }
    plochy.sort((x, y) => x.krok - y.krok);
    for (const p of plochy) { if (!skupiny.has(p.kl)) skupiny.set(p.kl, { n: cislo++, panel: p.panel, cil: p.cil, krok: p.krok, pocet: 0 }); const g = skupiny.get(p.kl); g.pocet++; p.n = g.n; }
    const lepene = new Set(plochy.map(p => p.panel));
    const kroky = faze.map((fz, i) => {
      const pp = d.panely.filter(p => p.rodic && !p.virt && p.faze === fz), sl = (l) => { const m = new Map(); for (const p of l) { const k = p.nazev || p.druh; m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([nazev, pocet]) => ({ nazev, pocet })); };
      const vic = (p) => p.druh === 'zasuv' && !lepene.has(p.id), ohyb = pp.filter(p => !vic(p) && (p.uhel || p.cil));
      return { hora: sl(ohyb.filter(p => (p.typ || (p.uhel < 0 ? 'udoli' : 'hora')) === 'hora')), udoli: sl(ohyb.filter(p => (p.typ || (p.uhel < 0 ? 'udoli' : 'hora')) !== 'hora')), zasunout: sl(pp.filter(vic)),
        lepeni: [...skupiny.values()].filter(g => g.krok === i) };
    }).filter(k => k.hora.length || k.udoli.length || k.zasunout.length || k.lepeni.length);
    if (!faze.length && skupiny.size) kroky.push({ hora: [], udoli: [], zasunout: [], lepeni: [...skupiny.values()] });
    return { plochy, skupiny: [...skupiny.values()], kroky, dalsi: cislo };
  }
  // „nahoru“ panelu na rozvinu, aby potisk po složení stál správně (svislé stěny: k nebi; vodorovné: od čela dozadu)
  function nahoruPanelu(d, id, t) {
    // směry ve světě (díl může být ve světě otočený – tácek dnem dolů, kotouč vodorovně…)
    const S = d.svet ? d.svet(1) : (d.svetZaklad || mI());
    const m = mMul(S, slozenoPlne(d, t).get(id));
    const v1 = mSmer(m, [1, 0, 0]), v2 = mSmer(m, [0, 1, 0]);
    const U = [0, -1, 0], Z = [0, 0, -1];
    let a = v3dot(v1, U), b = v3dot(v2, U);
    if (Math.hypot(a, b) < 0.35) { a = v3dot(v1, Z); b = v3dot(v2, Z); }
    if (Math.hypot(a, b) < 1e-6) return [0, -1];
    let u = norm2([a, b]);
    // přichytit na násobky 90°, pokud je blízko
    for (const c of [[0, -1], [0, 1], [1, 0], [-1, 0]]) if (u[0] * c[0] + u[1] * c[1] > Math.cos(1.5 * Math.PI / 180)) u = c;
    return u;
  }
  // rámec skupiny panelů pro potisk: střed, nahoru, vpravo, rozměry v tomto rámci
  function ramecSkupiny(d, skup, t) {
    const P = d.panely.filter(p => p.skup === skup);
    if (!P.length) return null;
    const hlavni = P[Math.floor(P.length / 2)];
    const up = nahoruPanelu(d, hlavni.id, t), right = [-up[1], up[0]];
    const body = P.flatMap(p => p.poly);
    let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity;
    for (const q of body) { const r = q[0] * right[0] + q[1] * right[1], u = q[0] * up[0] + q[1] * up[1]; r0 = Math.min(r0, r); r1 = Math.max(r1, r); u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
    const rc = (r0 + r1) / 2, uc = (u0 + u1) / 2;
    return { skup, stred: [right[0] * rc + up[0] * uc, right[1] * rc + up[1] * uc], up, right, sirka: r1 - r0, vyska: u1 - u0, panely: P.map(p => p.id), nazev: hlavni.nazev };
  }

  /* ---------- transformace pro rozmístění (rotace po 90° + posun) ---------- */
  function otocBod(p, rot) {
    switch (((rot % 360) + 360) % 360) { case 90: return [-p[1], p[0]]; case 180: return [-p[0], -p[1]]; case 270: return [p[1], -p[0]]; default: return [p[0], p[1]]; }
  }
  // transformace kusu: bod kusu → bod archu (rotace, pak posun tak, aby min. rohu otočeného boxu = (x, y))
  function transformKusu(box, kus) {
    const rohy = [[box.minx, box.miny], [box.maxx, box.miny], [box.maxx, box.maxy], [box.minx, box.maxy]].map(p => otocBod(p, kus.rot));
    const b = bbox(rohy);
    return (p) => { const q = otocBod(p, kus.rot); return [q[0] - b.minx + kus.x, q[1] - b.miny + kus.y]; };
  }
  function rozmerOtoceny(box, rot) { return (rot % 180) ? [box.h, box.w] : [box.w, box.h]; }

  /* ---------- rozmístění kusů na arch ----------
     obrysy: vnější smyčky kusu (souřadnice kusu), box: jejich box. Zkouší otočení 0/90°, mřížku, posun řad
     o půl kroku a střídání řad otočených o 180°. Kroky se hledají měřením vzdálenosti obrysů (zapadání). */
  function rozmisti(obrysy, box, arch, o) {
    o = Object.assign({ mezera: 3, max: Infinity, otaceni: true, stridat: true }, o || {});
    const uw = arch.w - 2 * arch.okraj, uh = arch.h - 2 * arch.okraj;
    const zj = obrysy.map(l => zjednodus(l, 0.25));
    const varianty = [];
    const tvar = (rot) => {
      const tr = transformKusu(box, { x: 0, y: 0, rot });
      const [w, h] = rozmerOtoceny(box, rot);
      return { rot, polys: zj.map(l => l.map(tr)), w, h };
    };
    const posunute = (T, dx, dy) => T.polys.map(l => l.map(p => [p[0] + dx, p[1] + dy]));
    // obrysy jsou zjednodušené (odchylka ≤ 0,25 mm) → mezeru o to zvětšit
    const volno = (A, B) => { for (const a of A) for (const b of B) if (vzdPoly(a, b) < o.mezera + 0.5) return false; return true; };
    // nejmenší krok ve směru (sx, sy) – sestupně od bezpečné hodnoty, pak půlení
    const minKrok = (Ta, Tb, smer, pevne, jine) => {
      const kolize = (k) => {
        for (const [ox, oy] of pevne) {
          const dx = smer[0] * k + ox, dy = smer[1] * k + oy;
          if (!volno(Ta.polys, posunute(Tb, dx, dy))) return true;
        }
        return false;
      };
      const max = (smer[0] ? Math.max(Ta.w, Tb.w) : Math.max(Ta.h, Tb.h)) + o.mezera + 0.01;
      const krok = Math.max(0.5, max / 60);
      let k = max;
      if (kolize(k)) return max;
      while (k - krok > 0 && !kolize(k - krok)) k -= krok;
      let a = Math.max(0, k - krok), b = k;
      for (let i = 0; i < 7; i++) { const c = (a + b) / 2; if (kolize(c)) a = c; else b = c; }
      return b;
    };
    const rotace = o.otaceni ? [0, 90] : [0];
    for (const rot of rotace) {
      const A = tvar(rot);
      if (A.w > uw + 1e-6 || A.h > uh + 1e-6) continue;
      const dx = minKrok(A, A, [1, 0], [[0, 0]]);
      const vzory = [{ nazev: 'mřížka', B: A, sx: 0 }];
      if (o.stridat) {
        vzory.push({ nazev: 'řady posunuté o půl kroku', B: A, sx: dx / 2 });
        const B = tvar(rot + 180);
        vzory.push({ nazev: 'řady otočené o 180°', B, sx: 0 });
        vzory.push({ nazev: 'řady otočené o 180° a posunuté', B, sx: dx / 2 });
      }
      for (const vz of vzory) {
        const B = vz.B;
        const okoli = (sx) => [-2, -1, 0, 1, 2].map(k => [sx + k * dx, 0]);
        const dyAB = minKrok(A, B, [0, 1], okoli(vz.sx));
        const dyBA = minKrok(B, A, [0, 1], okoli(-vz.sx));
        // naskládat řady
        const kusy = [];
        let y = 0, rad = 0;
        while (true) {
          const T = rad % 2 ? B : A, sx = rad % 2 ? vz.sx : 0;
          if (y + T.h > uh + 1e-6) break;
          for (let x = sx; x + T.w <= uw + 1e-6; x += dx) kusy.push({ x, y, rot: T.rot % 360 });
          // první sloupec řady s posunem: zkusit i před ním (x = sx − dx ≥ 0)
          y += rad % 2 ? dyBA : dyAB; rad++;
          if (kusy.length > 2000) break;
        }
        varianty.push({ rot, nazev: vz.nazev, kusy, dx, dyAB, dyBA });
      }
    }
    if (!varianty.length) return { n: 0, kusy: [], vejdeSe: false };
    varianty.sort((a, b) => b.kusy.length - a.kusy.length || a.rot - b.rot);
    const v = varianty[0];
    let kusy = v.kusy.slice(0, Math.min(v.kusy.length, o.max));
    // vycentrovat skupinu na archu
    const tr = kusy.map(k => { const [w, h] = rozmerOtoceny(box, k.rot); return { x0: k.x, y0: k.y, x1: k.x + w, y1: k.y + h }; });
    const gx0 = Math.min(...tr.map(r => r.x0)), gx1 = Math.max(...tr.map(r => r.x1)), gy0 = Math.min(...tr.map(r => r.y0)), gy1 = Math.max(...tr.map(r => r.y1));
    const ox = arch.okraj + (uw - (gx1 - gx0)) / 2 - gx0, oy = arch.okraj + (uh - (gy1 - gy0)) / 2 - gy0;
    kusy = kusy.map(k => ({ x: k.x + ox, y: k.y + oy, rot: k.rot }));
    return { n: v.kusy.length, kusy, vejdeSe: true, nazev: v.nazev, rot: v.rot };
  }
  // dělení velkého kusu na listy (dlaždice s překryvem)
  function rozdelNaListy(box, arch, prekryv, orientace) {
    const uw = arch.w - 2 * arch.okraj, uh = arch.h - 2 * arch.okraj;
    const n = (dim, u) => dim <= u + 1e-6 ? 1 : Math.ceil((dim - prekryv) / (u - prekryv));
    return { nx: n(box.w, uw), ny: n(box.h, uh), uw, uh, prekryv };
  }

  /* ---------- výpočet archu (formát + orientace) ---------- */
  function rozmerArchu(a) {
    let [w, h] = a.format === 'vlastni' ? [+a.sirka || 210, +a.vyska || 297] : (ARCHY[a.format] || ARCHY.A4);
    if (a.orientace === 'l' && w < h) [w, h] = [h, w];
    if (a.orientace === 'p' && w > h) [w, h] = [h, w];
    return { w, h, okraj: a.okraj == null ? 8 : +a.okraj };
  }

  const API = {
    EPS, MATERIALY, MATERIALY_DATUM, OBALKY, ARCHY, Dil, R, kl, klic, dist, norm2, cross2, plochaPoly, obvod, teziste, bbox,
    oblouk, delkaOblouku, zaobli, elipsa, zaoblenyObdelnik, fmt, vzdUsecka, protinajiSe, uvnitr, samoprotnuti, prekryv2d, vzdPoly,
    zjednodus, odsadKonvexni, zpracujDil, slucUseky, mI, mMul, mBod, mSmer, mPosun, mRotOsa, v3sub, v3dot, v3cross, v3norm,
    slozDil, slozenoPlne, panely3d, merKvadr, kolize, overSpoje, postup, nahoruPanelu, ramecSkupiny, rovinaPanelu, fazeDilu,
    otocBod, transformKusu, rozmerOtoceny, rozmisti, rozdelNaListy, rozmerArchu
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else koren.PAPOBAL = API;
})(typeof self !== 'undefined' ? self : this);
