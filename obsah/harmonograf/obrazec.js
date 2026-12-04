/* Harmonograf a elipsograf – simulace obrazce a výstupy (bez DOM, spustitelné v node).
   Harmonograf: pero proti papíru  x(t) = Σ zⱼ · Aₓⱼ · sin(ωₓⱼ (1 + rⱼ) t + φₓⱼ) · e^(−dⱼ t),  y(t) obdobně,
     ωⱼ = 2π / Tⱼ z mechaniky (poloha závaží → perioda), rⱼ = rozladění, dⱼ = ln 2 / poločas útlumu,
     zⱼ = −1 pro stolek (papír se pohybuje pod perem), +1 pro rameno s perem.
     Kardan kývá ve směru x i y (ωₓ ≠ ω_y – osy jsou v různé výšce), kyvadlo na ose jen v jednom směru.
   Elipsograf: elipsa (a, b) natočená o úhel, mechanismus v poloze θ (pero, kluzáky, rameno).
   Výstupy: SVG v mm (1 : 1), PDF A4/A3 přes jsPDF (1 : 1, když se vejde). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.HARMO;
  const fmt = K.fmt, TAU = 2 * Math.PI;

  /** Kyvadla sestavy s frekvencemi a útlumem pro simulaci. */
  function kyvadla(p) {
    return K.kyvadlaSestavy(p).map(x => ({
      j: x.j, smer: x.smer, znam: x.znam, amax: x.amax,
      wx: x.Tx.ok ? TAU / x.Tx.T : 0, wy: x.Ty.ok ? TAU / x.Ty.T : 0,
      d: Math.LN2 / x.k.utlum, T: x.Ty.T, ok: x.Tx.ok && x.Ty.ok,
    }));
  }
  /** Doba kreslení: zadaná, jinak dokud amplitudy neklesnou na 3 % (nejvýš 15 min). */
  function dobaKresleni(p, ky) {
    if (p.sim.cas > 0) return p.sim.cas;
    const d = Math.min(...ky.map(k => k.d));
    return Math.min(900, Math.log(1 / 0.03) / d);
  }
  /** Poloha pera proti papíru v čase t pro vrstvu v. */
  function bodHarm(ky, v, t) {
    let x = 0, y = 0;
    for (const k of ky) {
      if (!k.ok) continue;
      const c = v['k' + k.j], u = Math.exp(-k.d * t), r = 1 + c.roz / 100;
      if (k.smer !== 'y') x += k.znam * c.ax * Math.sin(k.wx * r * t + c.px * Math.PI / 180) * u;
      if (k.smer !== 'x') y += k.znam * c.ay * Math.sin(k.wy * r * t + c.py * Math.PI / 180) * u;
    }
    return [x, y];
  }
  /** Body obrazce vrstvy: {body: Float64Array [x0,y0,…], n, t1, dt, delka, box}. */
  function harmBody(p, v, maxBodu = 120000) {
    const ky = kyvadla(p), t1 = dobaKresleni(p, ky);
    const wmax = Math.max(1e-6, ...ky.map(k => Math.max(k.wx, k.wy) * (1 + Math.abs(v['k' + k.j].roz) / 100)));
    const n = Math.max(200, Math.min(maxBodu, Math.ceil(t1 * wmax / TAU * 90)));
    const B = new Float64Array(2 * (n + 1)), box = [Infinity, Infinity, -Infinity, -Infinity];
    let delka = 0;
    for (let i = 0; i <= n; i++) {
      const [x, y] = bodHarm(ky, v, t1 * i / n);
      B[2 * i] = x; B[2 * i + 1] = y;
      if (i) delka += Math.hypot(x - B[2 * i - 2], y - B[2 * i - 1]);
      if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y;
    }
    return { body: B, n, t1, dt: t1 / n, delka, box, ky };
  }
  /** Amplituda v čase t (pro test útlumu): A·e^(−d t). */
  const obalka = (A, d, t) => A * Math.exp(-d * t);

  /* ---------------- elipsograf ---------------- */
  /** Body elipsy (a, b) natočené o uhel (°), n úseků, start v θ = 0. */
  function elipsaBody(v, n = 720) {
    const a = Math.max(v.a, v.b), b = Math.min(v.a, v.b), f = v.uhel * Math.PI / 180, c = Math.cos(f), s = Math.sin(f);
    const B = new Float64Array(2 * (n + 1)), box = [Infinity, Infinity, -Infinity, -Infinity];
    let delka = 0;
    for (let i = 0; i <= n; i++) {
      const t = TAU * i / n, x0 = a * Math.cos(t), y0 = b * Math.sin(t), x = c * x0 - s * y0, y = s * x0 + c * y0;
      B[2 * i] = x; B[2 * i + 1] = y;
      if (i) delka += Math.hypot(x - B[2 * i - 2], y - B[2 * i - 1]);
      if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y;
    }
    return { body: B, n, delka, box, a, b };
  }
  /** Mechanismus elipsografu pro vrstvu v v poloze θ (rad): body natočené o úhel vrstvy (deska se pootočí). */
  function mechEl(v, th) {
    const a = Math.max(v.a, v.b), b = Math.min(v.a, v.b), f = v.uhel * Math.PI / 180, c = Math.cos(f), s = Math.sin(f);
    const r = q => [c * q[0] - s * q[1], s * q[0] + c * q[1]];
    const X = K.polohaEl(a, b, th);
    return { P: r(X.P), X: r(X.X), Y: r(X.Y), u: r(X.u), osaX: r([1, 0]), osaY: r([0, 1]), th };
  }
  /** Obvod elipsy (Ramanujan) – délka čáry. */
  const obvodElipsy = (a, b) => { const h = ((a - b) / (a + b)) ** 2; return Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))); };

  /* ---------------- výstupy ---------------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /** Ořeže body bližší než tol (mm) – menší soubory. */
  function prorid(B, tol) {
    const out = [B[0], B[1]];
    let x0 = B[0], y0 = B[1];
    for (let i = 2; i < B.length; i += 2) {
      const x = B[i], y = B[i + 1];
      if (Math.hypot(x - x0, y - y0) >= tol || i === B.length - 2) { out.push(x, y); x0 = x; y0 = y; }
    }
    return out;
  }
  const spojBox = vr => vr.reduce((b, v) => [Math.min(b[0], v.box[0]), Math.min(b[1], v.box[1]), Math.max(b[2], v.box[2]), Math.max(b[3], v.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  /** SVG ve skutečné velikosti (mm), střed obrazce (0, 0) uprostřed. vrstvy = [{body, box, barva}]. */
  function svg(vrstvy, vol = {}) {
    const B = spojBox(vrstvy), o = vol.okraj == null ? 5 : vol.okraj;
    const rx = Math.max(Math.abs(B[0]), Math.abs(B[2])) + o, ry = Math.max(Math.abs(B[1]), Math.abs(B[3])) + o;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${n3(2 * rx)}mm" height="${n3(2 * ry)}mm" viewBox="${n3(-rx)} ${n3(-ry)} ${n3(2 * rx)} ${n3(2 * ry)}">`;
    if (vol.pozadi) s += `<rect x="${n3(-rx)}" y="${n3(-ry)}" width="${n3(2 * rx)}" height="${n3(2 * ry)}" fill="${esc(vol.pozadi)}"/>`;
    if (vol.stred) s += `<path d="M ${n3(-4)} 0 H 4 M 0 -4 V 4" stroke="#999" stroke-width="0.15" fill="none"/>`;
    for (const v of vrstvy) {
      const P = prorid(v.body, 0.1);
      let d = '';
      for (let i = 0; i < P.length; i += 2) d += (i ? 'L' : 'M') + n3(P[i]) + ' ' + n3(-P[i + 1]);
      s += `<path d="${d}" fill="none" stroke="${esc(v.barva)}" stroke-width="${n3(vol.tloustka || 0.4)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/·/g, '-');
  function pismoPdf(doc, pismo) {
    if (!pismo) { doc.setFont('helvetica', 'normal'); return false; }
    try { doc.addFileToVFS('LiberationSans-Regular.ttf', pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); return true; } catch (e) { doc.setFont('helvetica', 'normal'); return false; }
  }
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  /** Volba listu: nejmenší z A4/A3 (na výšku i naležato), kam se obrazec vejde 1 : 1 – okraje 8 mm, nahoře 14 mm na popis, dole 10 mm na měřítko. */
  function list(B, papir) {
    const sw = 2 * Math.max(Math.abs(B[0]), Math.abs(B[2])), sh = 2 * Math.max(Math.abs(B[1]), Math.abs(B[3]));
    const moz = [];
    const formaty = papir === 'A3' ? ['A3'] : papir === 'A5' ? ['A5', 'A4', 'A3'] : ['A4', 'A3'];
    for (const f of formaty) { const [L, S] = K.FORMATY[f]; moz.push({ f, W: S, H: L, o: 'p' }, { f, W: L, H: S, o: 'l' }); }
    const vejde = m => sw <= m.W - 16 + 1e-9 && sh <= m.H - 24 + 1e-9;
    const m = moz.find(vejde) || moz[moz.length - 1];
    const meritko = Math.min(1, (m.W - 16) / sw, (m.H - 24) / sh);
    return Object.assign({ meritko, sw, sh }, m);
  }
  /** PDF 1 : 1 (když se vejde): obrazec se středem uprostřed listu, nahoře název, dole kontrolní úsečka 50 mm a popis vrstev. */
  function pdf(jsPDF, vrstvy, vol = {}) {
    const B = spojBox(vrstvy), L = list(B, vol.papir), m = L.meritko;
    const doc = new jsPDF({ unit: 'mm', format: L.f.toLowerCase(), orientation: L.o }), uni = pismoPdf(doc, vol.pismo);
    const T = s => (uni ? s : bezDiakritiky(s));
    doc.setProperties({ title: vol.nazev || 'Harmonograf', creator: 'Harmonograf a elipsograf' });
    const cx = L.W / 2, cy = 14 + (L.H - 24) / 2;
    for (const v of vrstvy) {
      const P = prorid(v.body, 0.15 / m), seg = [];
      for (let i = 2; i < P.length; i += 2) seg.push([(P[i] - P[i - 2]) * m, -(P[i + 1] - P[i - 1]) * m]);
      doc.setDrawColor(...hex(v.barva)); doc.setLineWidth(Math.max(0.08, (vol.tloustka || 0.4) * m));
      // jsPDF.lines s desítkami tisíc úseků je pomalé – po blocích
      for (let i = 0; i < seg.length; i += 4000) {
        const x0 = P[2 * i], y0 = P[2 * i + 1];
        doc.lines(seg.slice(i, i + 4000), cx + x0 * m, cy - y0 * m, [1, 1], 'S', false);
      }
    }
    if (vol.stred) { doc.setDrawColor(150, 150, 150); doc.setLineWidth(0.15); doc.line(cx - 4, cy, cx + 4, cy); doc.line(cx, cy - 4, cx, cy + 4); }
    doc.setTextColor(0, 0, 0); doc.setFontSize(11);
    doc.text(T(vol.nazev || 'Harmonograf'), 8, 7);
    doc.setFontSize(8);
    doc.text(T(m === 1 ? `Skutečná velikost 1 : 1 · ${fmt(L.sw, 0)} × ${fmt(L.sh, 0)} mm · tiskněte bez přizpůsobení stránce` : `Zmenšeno ${fmt(m * 100, 0)} % (obrazec ${fmt(L.sw, 0)} × ${fmt(L.sh, 0)} mm)`), 8, 11);
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.3);
    const ky = L.H - 5;
    doc.line(8, ky, 58, ky); doc.line(8, ky - 1.5, 8, ky + 1.5); doc.line(58, ky - 1.5, 58, ky + 1.5);
    doc.text(T(`= ${fmt(50 / m, 0)} mm (kontrola měřítka)`), 60, ky + 1);
    let y = ky;
    for (const v of vrstvy.slice().reverse()) { if (!v.popis) continue; doc.setTextColor(...hex(v.barva)); doc.text(T(v.popis), L.W - 8, y, { align: 'right' }); y -= 3.6; if (y < L.H - 22) break; }
    return doc;
  }

  const API = { kyvadla, dobaKresleni, bodHarm, harmBody, obalka, elipsaBody, mechEl, obvodElipsy, prorid, spojBox, svg, pdf, list, bezDiakritiky };
  if (uzel) module.exports = API; else window.HARMO_OBR = API;
})();
