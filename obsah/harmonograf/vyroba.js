/* Harmonograf a elipsograf – díly z překližky: šablony 1:1, obrysy pro laser/CNC (SVG, DXF) a výkresy (bez DOM, běží i v node).
   dilyPloche(p) → ploché díly {cislo, id, nazev, kusu, tloustka, obrys: [[x,y]…], vyrezy: [[[x,y]…]…], otvory: [{x,y,d,popis}], x0,x1,y0,y1}
     elipsograf z překližky: základní deska, 4 dolní a 4 horní dlaždice (T-drážka), kluzáky ze dvou vrstev, rameno z lišty;
     harmonograf: deska rámu (díry pro tyče, domky, spojky nohou) a stolek (příruba).
   stranky(p, format) → strany šablony 1:1 (A4/A3 naležato): titulní s kontrolním čtvercem 100 mm, díly vedle sebe,
     velké díly rozdělené na dlaždice s překryvem 15 mm a lícovacími křížky.
   vykres(p, meta) → strany výkresu (A4 naležato) s kótami.  Kreslení stran: PANTO_SAB.svgStrana / pdfStranky (pantograf/sablona.js).
   svgObrysy(p) / dxfObrysy(p) – vrstvy REZ, VRTANI, POPIS. Souřadnice v mm, y nahoru (strany y dolů). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.HARMO;
  const OBR = uzel ? require('./obrazec.js') : window.HARMO_OBR;
  const f = (x, d = 1) => K.fmt(x, d);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const FORMAT = { A4: [297, 210], A3: [420, 297] };
  const OKRAJ = 10, PREKRYV = 15;

  const kruhPoly = (r, cx = 0, cy = 0, n = 72) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  /** Čtvrtina kruhu R bez kříže šířky w (x ≥ w/2, y ≥ w/2), proti směru hodinových ručiček. */
  function ctvrtina(R, w, n = 40) {
    const h = w / 2, a0 = Math.asin(h / R), a1 = Math.PI / 2 - a0, b = [[h, h]];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; b.push([R * Math.cos(a), R * Math.sin(a)]); }
    return b;
  }
  const otoc = (b, k) => b.map(([x, y]) => (k === 1 ? [-y, x] : k === 2 ? [-x, -y] : k === 3 ? [y, -x] : [x, y]));
  function obal(d) {
    const B = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of d.obrys) { B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], y); B[2] = Math.max(B[2], x); B[3] = Math.max(B[3], y); }
    d.x0 = B[0]; d.y0 = B[1]; d.x1 = B[2]; d.y1 = B[3];
    return d;
  }
  const obd = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const vrtak = d => Math.round(d * 10) / 10;

  /** Ploché díly z překližky / desky podle druhu. */
  function dilyPloche(p) {
    const out = [];
    const pridej = d => out.push(obal(Object.assign({ cislo: out.length + 1, vyrezy: [], otvory: [] }, d)));
    if (p.druh === 'elipsograf') {
      const o = K.rozmeryEl(p), tp = p.vyroba.preklizka, M4 = K.SROUBY.M4, R = o.R;
      const deska = { id: 'zaklad', nazev: 'Základní deska', kusu: 1, tloustka: tp, obrys: kruhPoly(R, 0, 0, 120), otvory: [] };
      if (p.el.pripinacky) for (let i = 0; i < 4; i++) { const a = (45 + 90 * i) * Math.PI / 180; deska.otvory.push({ x: (R - 6) * Math.cos(a), y: (R - 6) * Math.sin(a), d: 1.6, popis: 'připínáček' }); }
      deska.otvory.push({ x: 0, y: 0, d: 1, popis: 'střed', znacka: true });
      pridej(deska);
      pridej({ id: 'dolni', nazev: `Dolní dlaždice (kanál ${f(o.w2, 1)} mm)`, kusu: 4, tloustka: tp, obrys: ctvrtina(R, o.w2), pozn: 'lepí se na základní desku, mezi dlaždicemi kříž šířky kanálu' });
      pridej({ id: 'horni', nazev: `Horní dlaždice (hrdlo ${f(o.w1, 1)} mm)`, kusu: 4, tloustka: tp, obrys: ctvrtina(R, o.w1), pozn: 'lepí se na dolní dlaždice – přesahy tvoří T-drážku' });
      const Ls = o.Ls, ws2 = o.w2 - p.el.vule, ws1 = o.w1 - p.el.vule;
      pridej({ id: 'kluzak_d', nazev: 'Kluzák – spodní díl', kusu: 2, tloustka: tp, obrys: obd(-Ls / 2, Ls / 2, -ws2 / 2, ws2 / 2), otvory: [{ x: 0, y: 0, d: M4.otvor, popis: 'M4' }], pozn: `tloušťku obrousit na ${f(tp - 0.4, 1)} mm (vůle pod horní dlaždicí)` });
      pridej({ id: 'kluzak_h', nazev: 'Kluzák – horní díl', kusu: 2, tloustka: tp, obrys: obd(-Ls / 2, Ls / 2, -ws1 / 2, ws1 / 2), otvory: [{ x: 0, y: 0, d: M4.otvor, popis: 'M4' }], pozn: 'slepit se spodním dílem, otvor M4 = čep (šroub)' });
      const ram = { vyrezy: [], id: 'rameno', nazev: `Rameno – lišta ${f(o.wA, 0)} × ${f(o.tA, 0)}`, kusu: 1, tloustka: o.tA, obrys: obd(-o.Rr, o.konec, -o.wA / 2, o.wA / 2),
        otvory: [{ x: 0, y: 0, d: o.dP, popis: 'pero', ref: true }], pozn: 'otvory = vzdálenost od středu pera (a, b)' };
      if (o.wA < 2 * o.Rr) ram.obrys = obd(-o.Rr, o.konec, -Math.max(o.wA, 2 * o.Rr) / 2, Math.max(o.wA, 2 * o.Rr) / 2);
      if (p.el.nastaveni === 'otvory') for (const x of o.poz) ram.otvory.push({ x, y: 0, d: M4.otvor, popis: f(x, 0) });
      else {
        const r = M4.otvor / 2, b = [];
        for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + Math.PI * i / 16; b.push([o.aMax + r * Math.cos(a), r * Math.sin(a)]); }
        for (let i = 0; i <= 16; i++) { const a = Math.PI / 2 + Math.PI * i / 16; b.push([o.bStart + r * Math.cos(a), r * Math.sin(a)]); }
        ram.vyrezy.push(b);
        ram.stupnice = { od: Math.ceil(o.bStart / 5) * 5, do: o.aMax };
      }
      pridej(ram);
      return out;
    }
    if (p.druh === 'harmonograf') {
      const h = p.hg, o = K.rozmeryHg(p), ram = K.ramHg(p);
      const deska = { id: 'deska', nazev: 'Deska rámu', kusu: 1, tloustka: h.deska, obrys: obd(ram.x0, ram.x1, ram.y0, ram.y1), otvory: [] };
      const dom = (A, q) => { const X = [-A[1], A[0]]; for (const s of [-1, 1]) deska.otvory.push({ x: q[0] + X[0] * s * (o.Lf / 2 - 6) + A[0] * o.Bz / 2, y: q[1] + X[1] * s * (o.Lf / 2 - 6) + A[1] * o.Bz / 2, d: 3, popis: 'domek', vrut: true }); };
      for (const j of ram.js) {
        const k = h['k' + j], [px, py] = ram.poz[j];
        deska.otvory.push({ x: px, y: py, d: ram.dira(j), popis: `tyč ${j}`, ref: j === 1 });
        if (k.zaves === 'kardan') for (const s of [-1, 1]) dom([0, s], [px, py + s * (o.LoY / 2 + 2)]);
        else { const A = j === 3 ? [1, 0] : [0, 1]; for (const s of [-1, 1]) dom([A[0] * s, A[1] * s], [px + s * A[0] * (o.Lh / 2 + 2), py + s * A[1] * (o.Lh / 2 + 2)]); }
      }
      const a = h.noha, Fl = a + 34;
      for (const [x, y] of rohyNohou(p)) for (const sx of [-1, 1]) for (const sy of [-1, 1]) deska.otvory.push({ x: x + sx * (Fl / 2 - 7), y: y + sy * (Fl / 2 - 7), d: 3, popis: 'spojka', vrut: true });
      pridej(deska);
      const st = { id: 'stolek', nazev: 'Stolek', kusu: 1, tloustka: h.stolekTl, obrys: obd(-h.stolek / 2, h.stolek / 2, -h.stolek / 2, h.stolek / 2), otvory: [{ x: 0, y: 0, d: 1, popis: 'střed', znacka: true, ref: true }] };
      for (let i = 0; i < 4; i++) { const an = (45 + 90 * i) * Math.PI / 180, r = o.Df / 2 - 8; st.otvory.push({ x: r * Math.cos(an), y: r * Math.sin(an), d: 3, popis: 'příruba', vrut: true }); }
      pridej(st);
    }
    return out;
  }
  /** Středy nohou pod deskou rámu. */
  function rohyNohou(p) {
    return K.ramHg(p).rohy;
  }

  /* ---------------- kreslicí prvky (formát PANTO_SAB) ---------------- */
  function kreslic(P) {
    return {
      cara: (b, s = 0.3, z = false, d, meta) => P.push({ t: 'l', b, s, z, d, meta }),
      kruh: (cx, cy, r, s = 0.2, plny = false, meta) => P.push({ t: 'c', cx, cy, r, s, f: plny, meta }),
      text: (x, y, txt, h = 2.6, a = 'l', b = false, rot = 0) => P.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, b, rot }),
    };
  }
  /** Kóta mezi body A a B (strana y dolů), odsazená o `od` kolmo, text uprostřed. */
  function kota(k, A, B, od, text, h = 2.4) {
    const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, n = [-dy / l, dx / l];
    const a = [A[0] + n[0] * od, A[1] + n[1] * od], b = [B[0] + n[0] * od, B[1] + n[1] * od];
    k.cara([A, [a[0] + n[0] * 1.5 * Math.sign(od), a[1] + n[1] * 1.5 * Math.sign(od)]], 0.12); k.cara([B, [b[0] + n[0] * 1.5 * Math.sign(od), b[1] + n[1] * 1.5 * Math.sign(od)]], 0.12);
    k.cara([a, b], 0.15);
    const u = [dx / l, dy / l], sip = (q, s) => k.cara([[q[0] + s * 2 * u[0] + 0.7 * n[0], q[1] + s * 2 * u[1] + 0.7 * n[1]], q, [q[0] + s * 2 * u[0] - 0.7 * n[0], q[1] + s * 2 * u[1] - 0.7 * n[1]]], 0.15);
    sip(a, 1); sip(b, -1);
    const uhel = -Math.atan2(dy, dx) * 180 / Math.PI;
    let r = uhel > 90 ? uhel - 180 : uhel <= -90 ? uhel + 180 : uhel;
    if (Math.abs(r) < 1e-9) r = 0;
    // text nad čarou kóty: „nahoru“ textu otočeného o r (SVG rotate(−r)) je (−sin r, −cos r)
    const up = [-Math.sin(r * Math.PI / 180), -Math.cos(r * Math.PI / 180)];
    k.text((a[0] + b[0]) / 2 + up[0] * 0.8, (a[1] + b[1]) / 2 + up[1] * 0.8, text, h, 'c', false, r);
  }
  /** Ořízne úsečku na obdélník (Liang–Barsky) → úsečka nebo null. */
  function orezUsecky(p0, p1, R) {
    let t0 = 0, t1 = 1;
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    for (const [pp, q] of [[-dx, p0[0] - R[0]], [dx, R[2] - p0[0]], [-dy, p0[1] - R[1]], [dy, R[3] - p0[1]]]) {
      if (Math.abs(pp) < 1e-12) { if (q < 0) return null; continue; }
      const r = q / pp;
      if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [[p0[0] + t0 * dx, p0[1] + t0 * dy], [p0[0] + t1 * dx, p0[1] + t1 * dy]];
  }
  /** Lomená čára (uzavřená) oříznutá na obdélník R = [x0, y0, x1, y1] → seznam souvislých úseků. */
  function orezPoly(b, R) {
    const out = []; let akt = null;
    for (let i = 0; i < b.length; i++) {
      const s = orezUsecky(b[i], b[(i + 1) % b.length], R);
      if (!s) { akt = null; continue; }
      if (akt && Math.hypot(akt[akt.length - 1][0] - s[0][0], akt[akt.length - 1][1] - s[0][1]) < 1e-9) akt.push(s[1]);
      else { akt = [s[0], s[1]]; out.push(akt); }
    }
    return out;
  }
  /** Otvor v šabloně: kružnice, kříž středu, důlek, popis. */
  function otvor(k, q, X, Y, meta) {
    const r = q.d / 2, c = Math.max(r + 2.5, 3.5);
    if (!q.znacka) k.kruh(X, Y, r, 0.2, false, meta);
    k.cara([[X - c, Y], [X + c, Y]], 0.12); k.cara([[X, Y - c], [X, Y + c]], 0.12);
    k.kruh(X, Y, 0.35, 0.1, true);
    if (q.popis && !q.znacka) k.text(X + c + 0.6, Y - 0.8, q.vrut ? `${q.popis} · předvrt Ø ${f(q.d, 1)}` : `${q.popis} · Ø ${f(vrtak(q.d), 1)}`, 1.9);
  }

  /** Strany šablony 1:1. */
  function stranky(p, format) {
    const dily = dilyPloche(p), [W, H] = FORMAT[format || p.vyroba.format] || FORMAT.A4, strany = [];
    const nova = () => { const s = { W, H, prvky: [] }; strany.push(s); return s; };
    const nazev = p.nazev || 'Harmonograf';
    // titulní strana
    const s0 = nova(), k0 = kreslic(s0.prvky);
    k0.text(OKRAJ + 2, OKRAJ + 8, `${nazev} – šablona 1:1`, 5, 'l', true);
    k0.text(OKRAJ + 2, OKRAJ + 14, p.druh === 'elipsograf' ? `elipsograf z překližky ${f(p.vyroba.preklizka, 0)} mm · deska Ø ${f(p.el.deska, 0)} · T-drážka ${f(p.el.krk, 1)} / ${f(p.el.krk + 2 * p.el.lem, 1)} mm`
      : `harmonograf – dřevěné díly rámu · deska ${f(K.ramHg(p).L, 0)} × ${f(K.ramHg(p).W, 0)} mm`, 2.8);
    const qx = OKRAJ + 5, qy = OKRAJ + 22;
    k0.cara([[qx, qy], [qx + 100, qy], [qx + 100, qy + 100], [qx, qy + 100]], 0.3, true, undefined, { ctverec: 100 });
    for (let i = 10; i < 100; i += 10) { k0.cara([[qx + i, qy], [qx + i, qy + (i % 50 ? 3 : 6)]], 0.15); k0.cara([[qx, qy + i], [qx + (i % 50 ? 3 : 6), qy + i]], 0.15); }
    k0.text(qx + 50, qy + 50, 'kontrolní čtverec 100 × 100 mm', 3, 'c', true);
    k0.text(qx + 50, qy + 56, 'změřte – tiskněte na 100 %, bez přizpůsobení stránce', 2.4, 'c');
    const tx = qx + 112;
    const radky = ['Postup:', '1. Změřte čtverec. Liší-li se o víc než 0,5 mm, upravte tisk.', '2. Velké díly jsou na dlaždicích (A1, A2…) s překryvem 15 mm –',
      '   přiložte je podle lícovacích křížků ⊕ a slepte páskou.', '3. Šablonu nalepte na materiál, středy otvorů naznačte důlčíkem.',
      '4. Vrtejte nejdřív Ø 2–3 mm, pak vrtákem podle popisu.', '5. Obrys vyřízněte (lupénková pila, laser), zbruste.', '', 'Díly:']
      .concat(dily.map(d => `${d.cislo}. ${d.nazev} – ${d.kusu} ks, ${f(d.x1 - d.x0, 0)} × ${f(d.y1 - d.y0, 0)} × ${f(d.tloustka, 0)} mm`));
    radky.forEach((r, i) => k0.text(tx, qy + 3 + i * 4.4, r, 2.5, 'l', /:$/.test(r)));
    // díly: po řadách na stranách, velké na dlaždicích
    const U = W - 2 * OKRAJ, V = H - 2 * OKRAJ - 10;
    let s = null, k = null, x = 0, y = 0, radek = 0;
    const misto = (w, hh) => {
      if (!s || x + w > U + 1e-9) { x = 0; y += radek; radek = 0; }
      if (!s || y + hh > V + 1e-9) { s = nova(); k = kreslic(s.prvky); x = 0; y = 0; radek = 0; }
      const r = [OKRAJ + x, OKRAJ + 10 + y]; x += w + 6; radek = Math.max(radek, hh + 6); return r;
    };
    const kresliDil = (kk, d, X, Y, R, tag) => {
      for (const b of [d.obrys].concat(d.vyrezy)) for (const u of orezPoly(b, R)) kk.cara(u.map(([xx, yy]) => [X(xx), Y(yy)]), 0.35, false, undefined, { dil: d.cislo, obrys: true });
      for (const q of d.otvory) if (q.x >= R[0] - 1e-6 && q.x <= R[2] + 1e-6 && q.y >= R[1] - 1e-6 && q.y <= R[3] + 1e-6) otvor(kk, q, X(q.x), Y(q.y), { dil: d.cislo, x: q.x, y: q.y, d: q.d, popis: q.popis });
      if (d.stupnice) for (let xs = d.stupnice.od; xs <= d.stupnice.do + 1e-9; xs += 5) if (xs >= R[0] && xs <= R[2]) {
        kk.cara([[X(xs), Y(d.y1)], [X(xs), Y(d.y1) + (xs % 10 ? 2 : 3.5)]], 0.15);
        if (xs % 10 === 0) kk.text(X(xs), Y(d.y1) + 6, f(xs, 0), 1.9, 'c');
      }
      kk.text(X(R[0]) + 1, Y(R[3]) - 1.5, `${d.cislo} · ${d.nazev} · ${d.kusu}× · ${f(d.tloustka, 0)} mm${tag ? ' · ' + tag : ''}`, 2.4, 'l', true);
    };
    for (const d of dily) {
      const w = d.x1 - d.x0, hh = d.y1 - d.y0 + 8;
      if (w <= U && hh <= V) {
        const popisek = `${d.cislo} · ${d.nazev} · ${d.kusu}× · ${f(d.tloustka, 0)} mm`.length * 2.4 * 0.5;
        const [ox, oy] = misto(Math.min(U, Math.max(w, popisek)), hh);
        kresliDil(k, d, xx => ox + xx - d.x0, yy => oy + 6 + d.y1 - yy, [d.x0 - 0.01, d.y0 - 0.01, d.x1 + 0.01, d.y1 + 0.01]);
        continue;
      }
      // dlaždice: sloupce A, B, C…, řady 1, 2, 3…
      const sw = U - PREKRYV, sh = V - 8 - PREKRYV, nx = Math.ceil((w - PREKRYV) / sw), ny = Math.ceil((d.y1 - d.y0 - PREKRYV) / sh);
      for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
        const sp = nova(), kk = kreslic(sp.prvky);
        const R = [d.x0 + ix * sw, d.y1 - iy * sh - (sh + PREKRYV), d.x0 + ix * sw + sw + PREKRYV, d.y1 - iy * sh];
        const X = xx => OKRAJ + (xx - R[0]), Y = yy => OKRAJ + 16 + (R[3] - yy);
        const jm = String.fromCharCode(65 + ix) + (iy + 1);
        kresliDil(kk, d, X, Y, R, `dlaždice ${jm} (${ix + 1 + iy * nx}/${nx * ny})`);
        kk.cara([[X(R[0]), Y(R[3])], [X(R[2]), Y(R[3])], [X(R[2]), Y(R[1])], [X(R[0]), Y(R[1])]], 0.1, true, 'c');
        // lícovací křížky v rozích překryvu
        for (const cx of [R[0] + PREKRYV / 2, R[2] - PREKRYV / 2]) for (const cy of [R[1] + PREKRYV / 2, R[3] - PREKRYV / 2]) {
          kk.kruh(X(cx), Y(cy), 1.6, 0.2, false, { lic: jm, x: cx, y: cy }); kk.cara([[X(cx) - 3, Y(cy)], [X(cx) + 3, Y(cy)]], 0.15); kk.cara([[X(cx), Y(cy) - 3], [X(cx), Y(cy) + 3]], 0.15);
        }
        if (ix < nx - 1) kk.text(X(R[2]) - 1, Y(R[3]) + 3.5, `→ ${String.fromCharCode(66 + ix)}${iy + 1}: přiložit (překryv ${PREKRYV} mm)`, 1.9, 'r');
        if (iy < ny - 1) kk.text(X(R[0]) + 1, Y(R[1]) - 2, `↓ ${jm[0]}${iy + 2}`, 1.9);
      }
      s = null;
    }
    strany.forEach((st, i) => {
      const kk = kreslic(st.prvky);
      kk.text(W - OKRAJ, OKRAJ - 3, `${nazev} – šablona 1:1 · strana ${i + 1}/${strany.length}`, 2.2, 'r');
      const ky = H - OKRAJ + 2;
      kk.cara([[OKRAJ, ky], [OKRAJ + 50, ky]], 0.3, false, undefined, { meritko: 50 }); kk.cara([[OKRAJ, ky - 1.5], [OKRAJ, ky + 1.5]], 0.3); kk.cara([[OKRAJ + 50, ky - 1.5], [OKRAJ + 50, ky + 1.5]], 0.3);
      kk.text(OKRAJ + 52, ky + 0.8, '50 mm', 2.2);
    });
    return strany;
  }

  /* ---------------- výkres ---------------- */
  /** Strany výkresu (A4 naležato) s kótami podle druhu. meta = {radky, kusovnik, datum, nazev}. */
  function vykres(p, meta = {}) {
    const W = 297, H = 210, strany = [];
    const nova = () => { const s = { W, H, prvky: [] }; strany.push(s); return s; };
    const ramecek = (k, titul, i) => {
      k.cara([[8, 8], [289, 8], [289, 202], [8, 202]], 0.35, true);
      const ry0 = 186;
      k.cara([[190, ry0], [289, ry0], [289, 202], [190, 202]], 0.35, true);
      k.text(192, ry0 + 4.6, String(meta.nazev || p.nazev || 'Harmonograf').slice(0, 44), 2.9, 'l', true);
      k.text(192, ry0 + 9.6, titul.slice(0, 64), 2.2);
      k.text(192, ry0 + 13.8, `${meta.datum || ''} · rozměry v mm · list ${i}`, 2.0);
    };
    const tabulka = (k, x, y, radky, w = 92) => {
      radky.forEach(([a, b], i) => { k.text(x, y + i * 4.1, a, 2.15); k.text(x + w, y + i * 4.1, b, 2.15, 'r', true); });
      return y + radky.length * 4.1;
    };
    if (p.druh === 'elipsograf') {
      const o = K.rozmeryEl(p), e = p.el, s = nova(), k = kreslic(s.prvky);
      ramecek(k, 'Elipsograf – rameno, drážka a kluzák', 1);
      k.text(14, 16, 'Rameno – polohy od středu pera (shora)', 3, 'l', true);
      const m = Math.min(1, 255 / (o.konec + o.Rr)), ox = 18 + o.Rr * m, oy = 40, X = x => ox + x * m, Y = y => oy - y * m;
      k.cara([[X(-o.Rr), Y(-o.wA / 2)], [X(o.konec), Y(-o.wA / 2)], [X(o.konec), Y(o.wA / 2)], [X(-o.Rr), Y(o.wA / 2)]], 0.4, true);
      k.kruh(X(0), Y(0), o.Rr * m, 0.3); k.kruh(X(0), Y(0), o.dP / 2 * m, 0.25, false, { otvor: 'P', x: 0 });
      if (e.nastaveni === 'otvory') for (const x of o.poz) k.kruh(X(x), Y(0), o.dOtvor / 2 * m, 0.2, false, { otvor: 'A', x });
      else { k.cara([[X(o.bStart), Y(o.dOtvor / 2)], [X(o.aMax), Y(o.dOtvor / 2)]], 0.25); k.cara([[X(o.bStart), Y(-o.dOtvor / 2)], [X(o.aMax), Y(-o.dOtvor / 2)]], 0.25); }
      k.cara([[X(-o.Rr - 3), Y(0)], [X(o.konec + 3), Y(0)]], 0.12, false, 'o');
      kota(k, [X(0), Y(o.wA / 2)], [X(e.b), Y(o.wA / 2)], -8, `b = ${f(e.b, 1)} (kluzák X)`);
      kota(k, [X(0), Y(o.wA / 2)], [X(e.a), Y(o.wA / 2)], -15, `a = ${f(e.a, 1)} (kluzák Y)`);
      kota(k, [X(e.b), Y(-o.wA / 2)], [X(e.a), Y(-o.wA / 2)], 7, `a − b = ${f(e.a - e.b, 1)}`);
      kota(k, [X(-o.Rr), Y(-o.wA / 2)], [X(o.konec), Y(-o.wA / 2)], 14, `${f(o.delkaRamene, 1)}`);
      k.text(14, 70, e.nastaveni === 'otvory' ? `Otvory Ø ${f(o.dOtvor, 1)} po ${f(e.krok, 1)} mm: ${f(o.bStart, 0)} … ${f(o.aMax, 0)} mm od pera (${o.poz.length} otvorů)`
        : `Drážka ${f(o.dOtvor, 1)} mm od ${f(o.bStart, 0)} do ${f(o.aMax, 0)} mm, stupnice po 5 mm, čísla po 10 mm`, 2.4);
      // průřez drážky a kluzáku 4 : 1
      const mm = 4, px = 75, py = 150, Xp = y => px + y * mm, Yp = z => py - z * mm;
      k.text(14, 82, `Průřez drážky a kluzáku ${mm} : 1 (vůle ${f(e.vule, 2)} mm na šířku)`, 3, 'l', true);
      const zf = o.T - o.H, prof = [[-o.w2 / 2, zf], [o.w2 / 2, zf], [o.w2 / 2, zf + o.h2], [o.w1 / 2, zf + o.h2 + o.lem], [o.w1 / 2, o.T], [o.w2 / 2 + 6, o.T], [o.w2 / 2 + 6, 0], [-o.w2 / 2 - 6, 0], [-o.w2 / 2 - 6, o.T], [-o.w1 / 2, o.T], [-o.w1 / 2, zf + o.h2 + o.lem], [-o.w2 / 2, zf + o.h2]];
      k.cara(prof.map(([y, z]) => [Xp(y), Yp(z)]), 0.4, true, undefined, { profil: 'drazka' });
      const c = e.vule / 2, d = c * (Math.SQRT2 - 1);
      const sl = [[-o.ws2 / 2, zf], [o.ws2 / 2, zf], [o.ws2 / 2, zf + o.h2 - d], [o.ws1 / 2, zf + o.h2 + o.lem - d], [o.ws1 / 2, zf + o.Hs], [-o.ws1 / 2, zf + o.Hs], [-o.ws1 / 2, zf + o.h2 + o.lem - d], [-o.ws2 / 2, zf + o.h2 - d]];
      k.cara(sl.map(([y, z]) => [Xp(y), Yp(z)]), 0.25, true, 'c', { profil: 'kluzak' });
      kota(k, [Xp(-o.w1 / 2), Yp(o.T)], [Xp(o.w1 / 2), Yp(o.T)], -9, `${f(o.w1, 2)}`);
      kota(k, [Xp(-o.w2 / 2), Yp(zf)], [Xp(o.w2 / 2), Yp(zf)], 9, `${f(o.w2, 2)}`);
      kota(k, [Xp(o.w2 / 2 + 6), Yp(0)], [Xp(o.w2 / 2 + 6), Yp(o.T)], -8, `${f(o.T, 1)}`);
      kota(k, [Xp(-o.w2 / 2 - 6), Yp(zf)], [Xp(-o.w2 / 2 - 6), Yp(o.T)], 8, `${f(o.H, 1)}`);
      k.text(Xp(o.w2 / 2 + 22), Yp(o.T - 1), `rybina 45°, lem ${f(o.lem, 1)} mm`, 2.2);
      k.text(Xp(o.w2 / 2 + 22), Yp(o.T - 4), `kluzák (čárkovaně) ${f(o.ws1, 2)} / ${f(o.ws2, 2)} × ${f(o.Hs, 1)}`, 2.2);
      k.text(Xp(o.w2 / 2 + 22), Yp(o.T - 7), `čep Ø ${f(o.dc, 1)} v otvoru Ø ${f(o.dcO, 2)}`, 2.2);
      tabulka(k, 190, 84, (meta.radky || []).slice(0, 22));
    } else if (p.druh === 'harmonograf') {
      const h = p.hg, o = K.rozmeryHg(p), ram = K.ramHg(p), V = K.vyskyHg(p), s = nova(), k = kreslic(s.prvky);
      ramecek(k, 'Harmonograf – pohled zepředu, délky tyčí a polohy závaží', 1);
      const Ztop = Math.max(...ram.js.map(j => V[j].top)) + 60, m = Math.min(165 / (ram.L + 80), 168 / Ztop);
      const ox = 16 - (ram.x0 - 20) * m, oy = 196, X = x => ox + x * m, Y = z => oy - z * m;
      k.text(14, 16, `Pohled zepředu 1 : ${f(1 / m, 1)}`, 3, 'l', true);
      k.cara([[X(ram.x0 - 30), Y(0)], [X(ram.x1 + 30), Y(0)]], 0.3);
      k.cara([[X(ram.x0), Y(V.Zb - h.deska)], [X(ram.x1), Y(V.Zb - h.deska)], [X(ram.x1), Y(V.Zb)], [X(ram.x0), Y(V.Zb)]], 0.35, true);
      for (const xr of [ram.rohy[0][0], ram.rohy[1][0]]) k.cara([[X(xr - h.noha / 2), Y(0)], [X(xr - h.noha / 2), Y(V.Zb - h.deska)], [X(xr + h.noha / 2), Y(V.Zb - h.deska)], [X(xr + h.noha / 2), Y(0)]], 0.3);
      kota(k, [X(ram.x1 + 10), Y(0)], [X(ram.x1 + 10), Y(V.Zb)], -6, f(V.Zb, 0));
      for (const j of ram.js) {
        const kk = h['k' + j], px = j === 3 ? ram.poz[3][0] + 2 * o.Rm + 40 : ram.poz[j][0], Z = V[j].Z;
        k.cara([[X(px), Y(Z - kk.pod)], [X(px), Y(Z + kk.nad)]], 0.6);
        k.kruh(X(px), Y(Z), 1.6, 0.3);
        k.cara([[X(px - o.Rm), Y(Z - kk.s - o.Hm / 2)], [X(px + o.Rm), Y(Z - kk.s - o.Hm / 2)], [X(px + o.Rm), Y(Z - kk.s + o.Hm / 2)], [X(px - o.Rm), Y(Z - kk.s + o.Hm / 2)]], 0.3, true);
        if (j === 1) k.cara([[X(px - h.stolek / 2), Y(V[1].top + o.tFl)], [X(px + h.stolek / 2), Y(V[1].top + o.tFl)]], 0.6);
        const sx = j === 1 ? 1 : -1;
        kota(k, [X(px + sx * (o.Rm + 4)), Y(Z)], [X(px + sx * (o.Rm + 4)), Y(Z - kk.s)], sx * 5, `s${j} = ${f(kk.s, 0)}`, 2.1);
        kota(k, [X(px + sx * 4), Y(Z)], [X(px + sx * 4), Y(Z + kk.nad)], sx * 4, f(kk.nad, 0), 2.1);
        kota(k, [X(px - sx * 6), Y(Z - kk.pod)], [X(px - sx * 6), Y(Z)], -sx * 4, f(kk.pod, 0), 2.1);
        k.text(X(px), Y(Z - kk.pod) + 4, j === 3 ? 'kyvadlo 3 (vzadu)' : `kyvadlo ${j}`, 2.2, 'c', true);
      }
      // rameno s perem (kyvadlo 2) a pero ke stolku
      { const j = 2, px = ram.poz[2][0], v = V[2];
        k.cara([[X(px + o.xKloub), Y(v.zH)], [X(0), Y(v.zH)]], 0.7);
        k.cara([[X(0), Y(V.zPapir)], [X(0), Y(v.zBoss + o.Hpero + 20)]], 0.5);
        k.text(X((px + o.xKloub) / 2), Y(v.zH) - 1.5, `rameno ${j} → pero`, 2.1, 'c'); }
      if (ram.js.length > 1) kota(k, [X(ram.poz[2][0]), Y(V.Zb + 10)], [X(0), Y(V.Zb + 10)], 0, f(h.roztec, 0), 2.1);
      tabulka(k, 190, 16, (meta.radky || []).slice(0, 40));
      // strana 2: deska rámu shora
      const s2 = nova(), k2 = kreslic(s2.prvky);
      ramecek(k2, 'Deska rámu shora – díry pro tyče, domky a spojky nohou', 2);
      const deska = dilyPloche(p).find(d => d.id === 'deska');
      const m2 = Math.min(265 / ram.L, 150 / ram.W), ox2 = 16 - ram.x0 * m2, oy2 = 24 + ram.y1 * m2, X2 = x => ox2 + x * m2, Y2 = y => oy2 - y * m2;
      k2.text(14, 16, `Deska ${f(ram.L, 0)} × ${f(ram.W, 0)} × ${f(h.deska, 0)} mm, 1 : ${f(1 / m2, 1)}; kóty od středu kyvadla 1 (R)`, 3, 'l', true);
      k2.cara(deska.obrys.map(([x, y]) => [X2(x), Y2(y)]), 0.4, true);
      for (const q of deska.otvory) k2.kruh(X2(q.x), Y2(q.y), Math.max(0.4, q.d / 2 * m2), 0.2, false, { x: q.x, y: q.y, d: q.d, popis: q.popis });
      kota(k2, [X2(ram.x0), Y2(ram.y0)], [X2(ram.x1), Y2(ram.y0)], 6, f(ram.L, 0));
      kota(k2, [X2(ram.x1), Y2(ram.y0)], [X2(ram.x1), Y2(ram.y1)], -6, f(ram.W, 0));
      let ty = Y2(ram.y0) + 16;
      k2.text(14, ty, 'Díry (x, y od středu kyvadla 1):', 2.4, 'l', true); ty += 4.2;
      const tyce = deska.otvory.filter(q => /tyč/.test(q.popis));
      for (const q of tyce) { k2.text(14, ty, `${q.popis}: x ${f(q.x, 1)}, y ${f(q.y, 1)}, Ø ${f(q.d, 0)} – pro výkyv ±${f(h.uhel, 0)}°`, 2.2); ty += 3.8; }
      k2.text(14, ty, `Domky a spojky: předvrt Ø 3 pro vruty 4 mm (${deska.otvory.filter(q => q.vrut).length} děr, polohy v šabloně 1:1 / DXF).`, 2.2);
    } else {
      const s = nova(), k = kreslic(s.prvky);
      ramecek(k, 'Kalibrační vzorek', 1);
      k.text(14, 20, 'Kalibrace vůlí', 4, 'l', true);
      tabulka(k, 14, 30, (meta.radky || []).slice(0, 30), 160);
    }
    return strany;
  }

  /* ---------------- obrysy pro laser / CNC ---------------- */
  function rozlozeni(p) {
    const dily = dilyPloche(p);
    let y = 0, W = 0;
    const out = [];
    for (const d of dily) for (let i = 0; i < (d.id === 'deska' ? 1 : d.kusu); i++) { const dy = y - d.y0; y += d.y1 - d.y0 + 8; W = Math.max(W, d.x1 - d.x0); out.push({ d, dx: -d.x0, dy }); }
    return { dily: out, W, H: Math.max(1, y - 8), laser: p.vyroba.laser };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function svgObrysy(p) {
    const R = rozlozeni(p), Hh = R.H, n = x => (Math.round(x * 1000) / 1000).toString();
    const pt = (x, y, l) => [n(x + l.dx), n(Hh - (y + l.dy))];
    let rez = '', vrt = '', pop = '';
    for (const l of R.dily) {
      const d = l.d;
      for (const b of [d.obrys].concat(d.vyrezy)) rez += `<polygon data-dil="${d.cislo}" points="${b.map(([x, y]) => pt(x, y, l).join(',')).join(' ')}"/>`;
      for (const q of d.otvory) {
        const [cx, cy] = pt(q.x, q.y, l);
        if (R.laser === 'vrtani' || q.vrut || q.znacka) vrt += `<circle data-dil="${d.cislo}" data-otvor="${esc(q.popis)}" data-d="${n(q.d)}" cx="${cx}" cy="${cy}" r="0.5"/>`;
        else rez += `<circle data-dil="${d.cislo}" data-otvor="${esc(q.popis)}" cx="${cx}" cy="${cy}" r="${n(q.d / 2)}"/>`;
      }
      const [tx, ty] = pt(d.x0 + 2, d.y1 - 1, l);
      pop += `<text x="${tx}" y="${n(+ty + 3)}" font-size="3">${d.cislo}</text>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(R.W)}mm" height="${n(Hh)}mm" viewBox="0 0 ${n(R.W)} ${n(Hh)}">`
      + `<g id="REZ" fill="none" stroke="#ff0000" stroke-width="0.1">${rez}</g><g id="VRTANI" fill="none" stroke="#0000ff" stroke-width="0.1">${vrt}</g>`
      + `<g id="POPIS" fill="#000" font-family="Arial">${pop}</g></svg>`;
  }
  function dxfObrysy(p) {
    const R = rozlozeni(p), L = [], g = (c, v) => L.push(String(c), String(v)), n = x => (Math.round(x * 10000) / 10000).toString();
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, 3);
    for (const [jm, bar] of [['REZ', 1], ['VRTANI', 5], ['POPIS', 7]]) { g(0, 'LAYER'); g(2, jm); g(70, 0); g(62, bar); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'ENTITIES');
    for (const l of R.dily) {
      const d = l.d;
      for (const b of [d.obrys].concat(d.vyrezy)) {
        g(0, 'POLYLINE'); g(8, 'REZ'); g(66, 1); g(70, 1); g(10, 0); g(20, 0); g(30, 0);
        for (const [x, y] of b) { g(0, 'VERTEX'); g(8, 'REZ'); g(10, n(x + l.dx)); g(20, n(y + l.dy)); g(30, 0); }
        g(0, 'SEQEND'); g(8, 'REZ');
      }
      for (const q of d.otvory) {
        const vr = R.laser === 'vrtani' || q.vrut || q.znacka;
        g(0, 'CIRCLE'); g(8, vr ? 'VRTANI' : 'REZ'); g(10, n(q.x + l.dx)); g(20, n(q.y + l.dy)); g(30, 0); g(40, n(vr ? 0.5 : q.d / 2));
        g(0, 'TEXT'); g(8, 'POPIS'); g(10, n(q.x + l.dx + q.d / 2 + 0.5)); g(20, n(q.y + l.dy + q.d / 2 + 0.5)); g(30, 0); g(40, 1.5); g(1, OBR.bezDiakritiky(`${q.popis} D${f(vrtak(q.d), 1)}`));
      }
      g(0, 'TEXT'); g(8, 'POPIS'); g(10, n(d.x0 + l.dx + 2)); g(20, n(d.y0 + l.dy + 1)); g(30, 0); g(40, 3); g(1, OBR.bezDiakritiky(`${d.cislo} ${d.nazev}`));
    }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return L.join('\n') + '\n';
  }

  const API = { dilyPloche, rohyNohou, stranky, vykres, svgObrysy, dxfObrysy, orezPoly, orezUsecky, ctvrtina, FORMAT, PREKRYV };
  if (uzel) module.exports = API; else window.HARMO_VYR = API;
})();
