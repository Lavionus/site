/* Štukové šablony – 2D výstupy (bez DOM, běží i v node):
   svgProfil(p, o, model, volby) → SVG editoru profilu (třídy pro CSS stránky, uzly k tažení myší, kóty, podříznutí, břit)
   vykres(p, o, model, meta)     → strana A4 naležato ve formátu pantograf/sablona.js ({W, H, prvky}) – profil v měřítku s kótami,
                                   tabulka prvků, údaje o šabloně a spotřebě
   sablony(p, o, model, format)  → strany šablony 1:1 (A4/A3): úvod s kontrolním čtvercem 100 mm, pak obrysy dílů; velké díly
                                   rozdělené na listy s překryvem 20 mm a lícovacími křížky. Prvky nesou meta pro test.
   dxfObrysy / svgObrysy         → obrysy všech plochých dílů pro laser, plotr a CNC (mm, vrstvy REZ, VRTANI, POPIS)
   dxfProfil / svgProfilSoubor   → samotný profil (lomená čára + podklad). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.STUK;
  const PR = uzel ? require('./profil.js') : window.STUK_PROFIL;
  const f = (x, d = 1) => K.fmt(x, d);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const FORMAT = { A4: [297, 210], A3: [420, 297] };
  const OKRAJ = 10, PREKRYV = 20;
  const bezDiak = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/[·]/g, '-');

  /* ---------------- editor profilu (SVG pro stránku) ---------------- */
  function svgProfil(p, o, model, volby = {}) {
    const pr = o.pr, B = pr.Pv;
    if (B.length < 2) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><text x="50" y="30" text-anchor="middle" font-size="5" class="popis">Profil je prázdný – přidejte prvky nebo kreslete myší.</text></svg>';
    const rozm = Math.max(pr.U, pr.xmax, 20);
    const fs = Math.max(2.2, rozm * 0.032), m = Math.max(10, rozm * 0.16);
    let x0 = Math.min(0, pr.xmin) - m * 1.4, x1 = Math.max(pr.xmax, 10) + m * 1.3, y0 = Math.min(0, pr.ymin) - m, y1 = Math.max(pr.U, pr.ymax) + m * 0.9;
    if (o.obrysDesky && volby.deska !== false) for (const q of o.obrysDesky.vnejsi) for (const [x, y] of q) { x1 = Math.max(x1, x + 3); y0 = Math.min(y0, y - 3); y1 = Math.max(y1, y + 3); }
    const W = x1 - x0, H = y1 - y0;
    const X = x => n3(x), Y = y => n3(-y);
    const pts = P => P.map(q => X(q[0]) + ',' + Y(q[1])).join(' ');
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n3(x0)} ${n3(-y1)} ${n3(W)} ${n3(H)}" class="profil-svg" data-x0="${n3(x0)}" data-y1="${n3(y1)}" style="--fs:${n3(fs)}">`;
    // mřížka 10 mm (5 mm u malých profilů)
    const krok = rozm < 60 ? 5 : rozm < 250 ? 10 : 50;
    let g = '';
    for (let x = Math.ceil(x0 / krok) * krok; x <= x1; x += krok) g += `M${X(x)} ${Y(y0)}V${Y(y1)}`;
    for (let y = Math.ceil(y0 / krok) * krok; y <= y1; y += krok) g += `M${X(x0)} ${Y(y)}H${X(x1)}`;
    s += `<path class="mriz" d="${g}" vector-effect="non-scaling-stroke"/>`;
    // podklad se šrafou
    const yp0 = Math.min(0, pr.ymin) - m * 0.6, yp1 = pr.kout ? pr.U : Math.max(pr.U, pr.ymax) + m * 0.6, sr = Math.max(2, rozm / 40);
    let h = '';
    for (let y = yp0; y < yp1; y += sr) h += `M${X(0)} ${Y(y)}L${X(-sr)} ${Y(y - sr)}`;
    if (pr.kout) for (let x = -sr; x < pr.xmax + m * 0.6; x += sr) h += `M${X(x)} ${Y(pr.U)}L${X(x + sr)} ${Y(pr.U + sr)}`;
    s += `<path class="srafa" d="${h}" vector-effect="non-scaling-stroke"/>`;
    s += `<path class="podklad" d="M${X(0)} ${Y(yp0)}V${Y(yp1)}${pr.kout ? `M${X(0)} ${Y(pr.U)}H${X(pr.xmax + m * 0.6)}` : ''}" vector-effect="non-scaling-stroke"/>`;
    if (o.rot) s += `<path class="osa" d="M${X(x0)} ${Y(-o.R0)}H${X(x1)}" vector-effect="non-scaling-stroke"/><text class="popis" x="${X(x1 - fs * 0.3)}" y="${Y(-o.R0 + fs * 0.4)}" text-anchor="end" font-size="${n3(fs * 0.85)}">${esc(t('osa otáčení'))}</text>`;
    // hmota, deska šablony, profil
    if (pr.M.length >= 3) s += `<polygon class="hmota" points="${pts(pr.M)}"/>`;
    if (o.obrysDesky && volby.deska !== false) for (const q of o.obrysDesky.vnejsi.concat(o.obrysDesky.otvory)) s += `<polygon class="deska" points="${pts(q)}" vector-effect="non-scaling-stroke"/>`;
    s += `<polyline class="profil" points="${pts(B)}" vector-effect="non-scaling-stroke"/>`;
    // podříznutí
    if (pr.podriznuti.mista.length) {
      const e = PR.smerPodkladu(pr.kout ? 'kout' : 'stena');
      let smax = -Infinity, use = [];
      for (let i = 0; i < B.length; i++) {
        const sv = B[i][0] * e[0] + B[i][1] * e[1];
        if (i && sv < smax - 0.02) use.push(`M${X(B[i - 1][0])} ${Y(B[i - 1][1])}L${X(B[i][0])} ${Y(B[i][1])}`);
        smax = Math.max(smax, sv);
      }
      s += `<path class="podriz" d="${use.join('')}" vector-effect="non-scaling-stroke"/>`;
    }
    // kóty: celková výška vpravo, vyložení dole, výšky prvků vlevo
    const kota = (a, b, txt, svisle, poz) => {
      if (svisle) {
        const xx = poz;
        return `<path class="kota" d="M${X(xx)} ${Y(a)}V${Y(b)}M${X(xx - fs * 0.35)} ${Y(a)}H${X(xx + fs * 0.35)}M${X(xx - fs * 0.35)} ${Y(b)}H${X(xx + fs * 0.35)}" vector-effect="non-scaling-stroke"/>`
          + `<text class="kota-t" x="${X(xx + fs * 0.45)}" y="${Y((a + b) / 2) }" font-size="${n3(fs)}" dominant-baseline="middle">${esc(txt)}</text>`;
      }
      const yy = poz;
      return `<path class="kota" d="M${X(a)} ${Y(yy)}H${X(b)}M${X(a)} ${Y(yy - fs * 0.35)}V${Y(yy + fs * 0.35)}M${X(b)} ${Y(yy - fs * 0.35)}V${Y(yy + fs * 0.35)}" vector-effect="non-scaling-stroke"/>`
        + `<text class="kota-t" x="${X((a + b) / 2)}" y="${Y(yy - fs * 1.2)}" font-size="${n3(fs)}" text-anchor="middle">${esc(txt)}</text>`;
    };
    s += kota(0, pr.U, f(pr.U, 1), true, Math.max(pr.xmax, 10) + m * 0.45);
    s += kota(0, pr.xmax, f(pr.xmax, 1), false, Math.min(0, pr.ymin) - m * 0.45);
    const xl = Math.min(0, pr.xmin) - m * 0.95;
    p.profil.prvky.forEach((q, i) => {
      const a = pr.zacatky[i][1], b = pr.konce[i][1];
      if (Math.abs(b - a) >= fs * 1.1) s += `<path class="kota slaba" d="M${X(xl)} ${Y(a)}V${Y(b)}M${X(xl - fs * 0.25)} ${Y(b)}H${X(xl + fs * 0.25)}" vector-effect="non-scaling-stroke"/><text class="kota-t slaba" x="${X(xl - fs * 0.3)}" y="${Y((a + b) / 2)}" font-size="${n3(fs * 0.8)}" text-anchor="end" dominant-baseline="middle">${esc(f(b - a, 1))}</text>`;
    });
    s += `<path class="kota slaba" d="M${X(xl - fs * 0.25)} ${Y(0)}H${X(xl + fs * 0.25)}" vector-effect="non-scaling-stroke"/>`;
    // čísla a uzly prvků
    const r = Math.max(0.9, rozm * 0.011), vyb = volby.vybrany;
    p.profil.prvky.forEach((q, i) => {
      const z = pr.zacatky[i], k = pr.konce[i];
      if (q.typ === 'body') q.body.forEach((b, j) => { if (j < q.body.length - 1) s += `<circle class="bod${vyb === i ? ' vybrany' : ''}" data-i="${i}" data-j="${j}" cx="${X(z[0] + b[0])}" cy="${Y(z[1] + b[1])}" r="${n3(r * 0.75)}"/>`; });
      const mx = (z[0] + k[0]) / 2, my = (z[1] + k[1]) / 2;
      s += `<text class="cislo${vyb === i ? ' vybrany' : ''}" x="${X(mx + fs * 0.9)}" y="${Y(my)}" font-size="${n3(fs * 0.85)}" dominant-baseline="middle">${i + 1}</text>`;
    });
    s += `<circle class="uzel start" cx="${X(0)}" cy="${Y(0)}" r="${n3(r)}"/>`;
    p.profil.prvky.forEach((q, i) => { const k = pr.konce[i]; s += `<circle class="uzel${vyb === i ? ' vybrany' : ''}" data-i="${i}"${q.typ === 'body' ? ` data-j="${q.body.length - 1}"` : ''} cx="${X(k[0])}" cy="${Y(k[1])}" r="${n3(r)}"/>`; });
    return s + '</svg>';
  }

  /* ---------------- kreslicí prvky pro strany (formát PANTO_SAB) ---------------- */
  function kreslic(P) {
    return {
      cara: (b, s = 0.3, z = false, d, meta) => P.push({ t: 'l', b, s, z, d, meta }),
      kruh: (cx, cy, r, s = 0.2, plny = false, meta) => P.push({ t: 'c', cx, cy, r, s, f: plny, meta }),
      text: (x, y, txt, h = 2.6, a = 'l', b = false, rot = 0) => P.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, b, rot }),
    };
  }
  /** Kóta na straně (souřadnice strany, y dolů). */
  function kotaStr(k, a, b, txt, svisle, poz) {
    if (svisle) {
      k.cara([[poz, a], [poz, b]], 0.15); k.cara([[poz - 1.2, a], [poz + 1.2, a]], 0.15); k.cara([[poz - 1.2, b], [poz + 1.2, b]], 0.15);
      k.text(poz - 0.8, (a + b) / 2, txt, 2.2, 'c', false, 90);
    } else {
      k.cara([[a, poz], [b, poz]], 0.15); k.cara([[a, poz - 1.2], [a, poz + 1.2]], 0.15); k.cara([[b, poz - 1.2], [b, poz + 1.2]], 0.15);
      k.text((a + b) / 2, poz - 0.9, txt, 2.2, 'c');
    }
  }

  /* ---------------- výkres A4 ---------------- */
  function vykres(p, o, model, meta = {}) {
    const W = 297, H = 210, P = [], k = kreslic(P), pr = o.pr;
    const MER = [5, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05];
    const deska = o.obrysDesky && (p.druh === 'linearni' || p.druh === 'rotacni');
    let bx0 = Math.min(0, pr.xmin), bx1 = Math.max(pr.xmax, 1), by0 = Math.min(0, pr.ymin), by1 = Math.max(pr.U, pr.ymax);
    if (deska) for (const q of o.obrysDesky.vnejsi) for (const [x, y] of q) { bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
    const sw = 150, sh = 160;
    const mer = MER.find(m => (bx1 - bx0 + 30) * m <= sw && (by1 - by0 + 20) * m <= sh) || MER[MER.length - 1];
    const ox = 32 - bx0 * mer, oy = 22 + (by1 + 6) * mer;
    const PX = x => ox + x * mer, PY = y => oy - y * mer;
    const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
    k.text(12, 14, `${p.nazev || 'Štuková šablona'} – profil a šablona · ${nazevM(mer)} · rozměry v mm`, 3.4, 'l', true);
    // podklad a šrafa
    const yA = PY(by0 - 4), yB = PY(pr.kout ? pr.U : by1 + 4);
    k.cara([[PX(0), yA], [PX(0), yB]], 0.5);
    for (let y = yB; y < yA; y += 3) k.cara([[PX(0), y], [PX(0) - 2.5, y + 2.5]], 0.12);
    if (pr.kout) { k.cara([[PX(0), PY(pr.U)], [PX(bx1 + 4), PY(pr.U)]], 0.5); for (let x = PX(0); x < PX(bx1 + 4); x += 3) k.cara([[x, PY(pr.U)], [x + 2.5, PY(pr.U) - 2.5]], 0.12); }
    if (o.rot) { k.cara([[PX(bx0) - 4, PY(-o.R0)], [PX(bx1) + 4, PY(-o.R0)]], 0.15, false, 'o'); k.text(PX(bx1) + 4, PY(-o.R0) - 1, 'osa', 2.2, 'r'); }
    // šablona (deska) čárkovaně, profil plně
    if (deska) for (const q of o.obrysDesky.vnejsi.concat(o.obrysDesky.otvory)) k.cara(q.map(([x, y]) => [PX(x), PY(y)]), 0.2, true, 'c', { deska: true });
    k.cara(pr.Pv.map(([x, y]) => [PX(x), PY(y)]), 0.5, false, undefined, { profil: true, mer, ox, oy });
    // kóty
    kotaStr(k, PY(0), PY(pr.U), f(pr.U, 1), true, PX(bx1) + 8);
    kotaStr(k, PX(0), PX(pr.xmax), f(pr.xmax, 1), false, PY(by0) + 8);
    const xl = PX(bx0) - 10;
    p.profil.prvky.forEach((q, i) => {
      const a = pr.zacatky[i], b = pr.konce[i];
      if (Math.abs(b[1] - a[1]) * mer >= 3) {
        k.cara([[xl, PY(a[1])], [xl, PY(b[1])]], 0.12); k.cara([[xl - 1, PY(b[1])], [xl + 1, PY(b[1])]], 0.12);
        k.text(xl - 1, PY((a[1] + b[1]) / 2) + 0.8, f(b[1] - a[1], 1), 2.0, 'r');
      }
      const mx = PX((a[0] + b[0]) / 2) + 2.5, my = PY((a[1] + b[1]) / 2);
      k.kruh(mx + 1.2, my - 0.8, 1.9, 0.12); k.text(mx + 1.2, my, String(i + 1), 2.0, 'c', true);
    });
    k.cara([[xl - 1, PY(0)], [xl + 1, PY(0)]], 0.12);
    // tabulka prvků
    let ty = 22;
    const sl = [194, 202, 238, 252, 266, 280];
    k.text(sl[0], ty, 'Prvky profilu (zdola od podkladu)', 2.8, 'l', true); ty += 4.5;
    ['č.', 'prvek', 'p', 'v', 'd'].forEach((h, i) => k.text(i ? sl[i] : sl[0], ty, h, 2.1, i > 1 ? 'r' : 'l', true));
    k.cara([[sl[0], ty + 1], [287, ty + 1]], 0.2);
    const radky = p.profil.prvky.slice(0, 22);
    radky.forEach((q, i) => {
      const y = ty + 4.3 + i * 3.6, T = PR.TYPY[q.typ];
      k.text(sl[0], y, String(i + 1), 2.0); k.text(sl[1], y, T.zkr, 2.0);
      if (q.typ === 'body') k.text(sl[2], y, `${q.body.length} b.`, 2.0, 'r');
      else { k.text(sl[2], y, f(q.p, 1), 2.0, 'r'); k.text(sl[3], y, f(q.v, 1), 2.0, 'r'); if (T.pole.includes('d')) k.text(sl[4], y, f(q.d, 1), 2.0, 'r'); }
    });
    if (p.profil.prvky.length > 22) k.text(sl[0], ty + 4.3 + 22 * 3.6, `… a dalších ${p.profil.prvky.length - 22}`, 2.0);
    ty += 8 + Math.min(23, radky.length + (p.profil.prvky.length > 22 ? 1 : 0)) * 3.6;
    const v = o.vyp, S = p.sablona;
    const udaje = [
      ['Podklad', pr.kout ? 'kout stěna–strop' : o.rot ? `strop, osa R ${f(o.R0, 0)}` : 'jedna rovina'],
      ['Plocha průřezu', `${f(v.A, 0)} mm²`],
      ['Rozvinutá délka', `${f(pr.rozvinuta, 1)} mm`],
      ['Hmota na 1 m', `${f(v.litruNaMetr, 2)} l · ${f(v.kgNaMetr, 2)} kg směsi`],
      ['Hmotnost lišty', `${f(v.hmotnostNaMetr, 2)} kg/m`],
      ['Tažitelnost', pr.podriznuti.mista.length ? `podříznutí ${f(pr.podriznuti.hloubka, 2)} mm` : 'bez podříznutí'],
    ];
    if (p.druh === 'linearni' || p.druh === 'rotacni') udaje.push(['Vůle břitu', `${f(S.vule, 2)} mm`], ['Deska', `${f(o.X1, 0)} × ${f(o.Ye - o.Y0, 0)} × ${f(S.tl, 1)} mm`], [o.plech ? 'Plech' : 'Úkos břitu', o.plech ? `${f(S.plech, 1)} mm, deska −${f(S.odsazeni, 1)} mm` : `${f(S.ukos, 0)}°, břit ${f(S.brit, 1)} mm`]);
    if (p.druh === 'pokos') udaje.push(['Roh', `${f(o.gama, 0)}°, řez ${f(o.uhelRezu, 1)}° od osy`]);
    udaje.forEach(([a, b], i) => { k.text(sl[0], ty + i * 3.8, a, 2.1); k.text(287, ty + i * 3.8, b, 2.1, 'r', true); });
    // rohové razítko
    const ry0 = 184;
    k.cara([[172, ry0], [287, ry0], [287, 200], [172, 200]], 0.35, true);
    k.cara([[172, ry0 + 6], [287, ry0 + 6]], 0.2);
    k.text(174, ry0 + 4.3, (p.nazev || 'Štuková šablona').slice(0, 44), 2.9, 'l', true);
    k.text(174, ry0 + 10.3, `${K.NAZVY.druh[p.druh]} · ${p.profil.prvky.length} prvků`, 2.2);
    k.text(174, ry0 + 14.3, `${meta.datum || ''} · hodnoty hmot typické – ověřit (${K.AKTUALIZACE})`, 1.9);
    k.cara([[8, 8], [289, 8], [289, 202], [8, 202]], 0.35, true);
    return { W, H, prvky: P, meritko: mer };
  }

  /* ---------------- šablony 1:1 ---------------- */
  /** Ořízne úsečku na obdélník (Liang–Barsky) → [a, b] nebo null. */
  function orezUsecku(a, b, r) {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const p = [-dx, dx, -dy, dy], q = [a[0] - r[0], r[2] - a[0], a[1] - r[1], r[3] - a[1]];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-12) { if (q[i] < 0) return null; continue; }
      const u = q[i] / p[i];
      if (p[i] < 0) { if (u > t1) return null; if (u > t0) t0 = u; } else { if (u < t0) return null; if (u < t1) t1 = u; }
    }
    return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  }
  /** Uzavřený mnohoúhelník oříznutý na obdélník r = [x0, y0, x1, y1] → lomené čáry. */
  function orezMnohouhelnik(P, r) {
    const out = [];
    let akt = null;
    for (let i = 0; i < P.length; i++) {
      const s = orezUsecku(P[i], P[(i + 1) % P.length], r);
      if (!s) { akt = null; continue; }
      if (akt && Math.hypot(akt[akt.length - 1][0] - s[0][0], akt[akt.length - 1][1] - s[0][1]) < 1e-9) akt.push(s[1]);
      else { akt = [s[0], s[1]]; out.push(akt); }
    }
    // spojit poslední s první, když navazují
    if (out.length > 1) { const a = out[0], z = out[out.length - 1]; if (Math.hypot(a[0][0] - z[z.length - 1][0], a[0][1] - z[z.length - 1][1]) < 1e-9) { out[0] = z.concat(a.slice(1)); out.pop(); } }
    return out;
  }
  const obalBodu = polys => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of polys) for (const [x, y] of q) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };

  function sablony(p, o, model, format) {
    const [W, H] = FORMAT[format || p.vyroba.format] || FORMAT.A4, obr = (model && model.obrysy) || [];
    const strany = [];
    const nova = () => { const s = { W, H, prvky: [] }; strany.push(s); return s; };
    const s0 = nova(), k0 = kreslic(s0.prvky);
    k0.text(OKRAJ + 2, OKRAJ + 8, `${p.nazev || 'Štuková šablona'} – šablona 1:1`, 5, 'l', true);
    k0.text(OKRAJ + 2, OKRAJ + 14, `${K.NAZVY.druh[p.druh]} · profil ${f(o.pr.U, 1)} × ${f(o.pr.xmax, 1)} mm · vůle břitu ${f(p.sablona.vule, 2)} mm`, 2.8);
    const qx = OKRAJ + 5, qy = OKRAJ + 22;
    k0.cara([[qx, qy], [qx + 100, qy], [qx + 100, qy + 100], [qx, qy + 100]], 0.3, true, undefined, { ctverec: 100 });
    for (let i = 10; i < 100; i += 10) { k0.cara([[qx + i, qy], [qx + i, qy + (i % 50 ? 3 : 6)]], 0.15); k0.cara([[qx, qy + i], [qx + (i % 50 ? 3 : 6), qy + i]], 0.15); }
    k0.text(qx + 50, qy + 50, 'kontrolní čtverec 100 × 100 mm', 3, 'c', true);
    k0.text(qx + 50, qy + 56, 'změřte – tiskněte na 100 %, bez přizpůsobení stránce', 2.4, 'c');
    const tx = qx + 112, Wtext = W - tx - OKRAJ;
    const radky = [
      'Postup:',
      '1. Změřte čtverec. Liší-li se o víc než 0,5 mm, upravte tisk.',
      '2. Listy velkých dílů slepte na čárkovaných čarách přesahu –',
      '   lícovací křížky se musí krýt (označení A1, A2… = řada, sloupec).',
      '3. Šablonu nalepte na plech / překližku, středy děr naznačte důlčíkem.',
      '4. Vystřihněte nůžkami na plech (překližku lupenkovou pilkou),',
      '   hranu profilu dopilujte pilníkem PŘESNĚ na čáru.',
      '5. Plechový břit zkoste z rubu pilníkem (30–45°), otřepy srazte.',
      '6. Nosná deska je o odsazení menší – plech přesahuje do hmoty.',
      '',
      'Díly:',
    ].concat(obr.map((d, i) => { const b = obalBodu(d.vnejsi); return `${i + 1}. ${d.nazev} – ${f(b[2] - b[0], 0)} × ${f(b[3] - b[1], 0)} mm, ${d.material}`; }));
    if (!obr.length) radky.push('(tento druh nemá ploché díly k výřezu)');
    const vel = Math.min(2.6, Wtext / 62);
    radky.forEach((r, i) => k0.text(tx, qy + 3 + i * 4.6, r, vel, 'l', /:$/.test(r)));
    // díly
    const Uw = W - 2 * OKRAJ - 4, Uh = H - 2 * OKRAJ - 14;
    let s = null, k = null, x = 0, y = 0, radek = 0;
    const kresliDil = (kk, d, okno, ox, oy, popis) => {
      const PX = xx => ox + (xx - okno[0]), PY = yy => oy + (okno[3] - yy);
      kk.text(ox, oy - 2.5, popis, 2.6, 'l', true);
      for (const q of d.vnejsi.concat(d.otvory || [])) for (const c of orezMnohouhelnik(q, okno)) kk.cara(c.map(([a, b]) => [PX(a), PY(b)]), 0.35, false, undefined, { dil: d.id, obrys: true, ox: ox - okno[0], oy: oy + okno[3] });
      for (const h of d.diry || []) {
        if (h.x < okno[0] || h.x > okno[2] || h.y < okno[1] || h.y > okno[3]) continue;
        kk.kruh(PX(h.x), PY(h.y), h.d / 2, 0.25, false, { dil: d.id, d: h.d, x: h.x, y: h.y });
        kk.cara([[PX(h.x) - h.d / 2 - 2, PY(h.y)], [PX(h.x) + h.d / 2 + 2, PY(h.y)]], 0.12); kk.cara([[PX(h.x), PY(h.y) - h.d / 2 - 2], [PX(h.x), PY(h.y) + h.d / 2 + 2]], 0.12);
        kk.text(PX(h.x) + h.d / 2 + 1, PY(h.y) - 1, `Ø ${f(h.d, 1)}`, 2.0);
      }
      if (d.cep && d.cep.x >= okno[0] && d.cep.x <= okno[2] && d.cep.y >= okno[1] && d.cep.y <= okno[3]) {
        kk.cara([[PX(d.cep.x) - 5, PY(d.cep.y)], [PX(d.cep.x) + 5, PY(d.cep.y)]], 0.2); kk.cara([[PX(d.cep.x), PY(d.cep.y) - 5], [PX(d.cep.x), PY(d.cep.y) + 5]], 0.2);
        kk.text(PX(d.cep.x) + 2, PY(d.cep.y) - 2, 'osa čepu', 2.0);
      }
      // podklad (stěna) – hrana x = 0
      if (d.profil && okno[0] <= 0.01 && okno[1] <= 0 && okno[3] >= 0) kk.text(PX(0) + 1.5, PY(0) + 4, '← podklad (stěna)', 2.0);
    };
    obr.forEach((d, i) => {
      const b = obalBodu(d.vnejsi), sw = b[2] - b[0], sh = b[3] - b[1];
      if (sw <= Uw && sh <= Uh) {
        if (!s || x + sw > Uw) { x = 0; y += radek + (radek ? 10 : 0); radek = 0; }
        if (!s || y + sh > Uh) { s = nova(); k = kreslic(s.prvky); x = 0; y = 0; radek = 0; }
        kresliDil(k, d, [b[0], b[1], b[2], b[3]], OKRAJ + 2 + x, OKRAJ + 12 + y, `${i + 1}. ${d.nazev} · 1:1`);
        x += sw + 10; radek = Math.max(radek, sh);
      } else {
        // dělení na listy s překryvem
        const nx = Math.ceil((sw - PREKRYV) / (Uw - PREKRYV)), ny = Math.ceil((sh - PREKRYV) / (Uh - PREKRYV));
        const kx = nx > 1 ? (sw - Uw) / (nx - 1) : 0, ky = ny > 1 ? (sh - Uh) / (ny - 1) : 0;
        for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
          s = nova(); k = kreslic(s.prvky); x = 0; y = 0; radek = 0;
          const wx0 = b[0] + c * kx, wy1 = b[3] - r * ky, okno = [wx0, wy1 - Math.min(Uh, sh), wx0 + Math.min(Uw, sw), wy1];
          const ox = OKRAJ + 2, oy = OKRAJ + 12, PX = xx => ox + (xx - okno[0]), PY = yy => oy + (okno[3] - yy);
          const jm = `${String.fromCharCode(65 + r)}${c + 1}`;
          kresliDil(k, d, okno, ox, oy, `${i + 1}. ${d.nazev} · list ${jm} (${r * nx + c + 1}/${nx * ny}) · 1:1`);
          // přesahy: čárkovaná čára uprostřed překryvu + lícovací křížky
          const spoj = (svisle, hod, cislo) => {
            if (svisle) {
              k.cara([[PX(hod), oy], [PX(hod), oy + (okno[3] - okno[1])]], 0.25, false, 'c', { spoj: cislo, svisle: true, hod });
              for (const yy of [okno[1] + 0.25 * (okno[3] - okno[1]), okno[1] + 0.75 * (okno[3] - okno[1])]) { k.cara([[PX(hod) - 2.5, PY(yy)], [PX(hod) + 2.5, PY(yy)]], 0.2); k.kruh(PX(hod), PY(yy), 1.3, 0.2, false, { lic: cislo, hod, yy }); }
            } else {
              k.cara([[ox, PY(hod)], [ox + (okno[2] - okno[0]), PY(hod)]], 0.25, false, 'c', { spoj: cislo, svisle: false, hod });
              for (const xx of [okno[0] + 0.25 * (okno[2] - okno[0]), okno[0] + 0.75 * (okno[2] - okno[0])]) { k.cara([[PX(xx), PY(hod) - 2.5], [PX(xx), PY(hod) + 2.5]], 0.2); k.kruh(PX(xx), PY(hod), 1.3, 0.2, false, { lic: cislo, hod, xx }); }
            }
          };
          if (c > 0) spoj(true, wx0 + (b[0] + (c - 1) * kx + Uw - wx0) / 2, `${jm}-L`);
          if (c < nx - 1) spoj(true, b[0] + (c + 1) * kx + (wx0 + Uw - b[0] - (c + 1) * kx) / 2, `${jm}-P`);
          if (r > 0) { const yPrev = b[3] - (r - 1) * ky - Uh; spoj(false, (yPrev + wy1) / 2, `${jm}-H`); }
          if (r < ny - 1) { const yNext = b[3] - (r + 1) * ky; spoj(false, (okno[1] + yNext) / 2, `${jm}-D`); }
        }
        s = null;
      }
    });
    strany.forEach((st, i) => {
      const kk = kreslic(st.prvky);
      kk.text(W - OKRAJ, OKRAJ - 3, `${(p.nazev || 'Štuková šablona').slice(0, 40)} – šablona 1:1 · strana ${i + 1}/${strany.length}`, 2.2, 'r');
      const ky = H - OKRAJ + 2;
      kk.cara([[OKRAJ, ky], [OKRAJ + 50, ky]], 0.3, false, undefined, { meritko: 50 }); kk.cara([[OKRAJ, ky - 1.5], [OKRAJ, ky + 1.5]], 0.3); kk.cara([[OKRAJ + 50, ky - 1.5], [OKRAJ + 50, ky + 1.5]], 0.3);
      kk.text(OKRAJ + 52, ky + 0.8, '50 mm', 2.2);
    });
    return strany;
  }

  /* ---------------- obrysy pro laser / CNC ---------------- */
  function rozlozeni(model) {
    const obr = (model && model.obrysy) || [];
    let x = 0, H = 0;
    const out = obr.map(d => { const b = obalBodu(d.vnejsi), dx = x - b[0], dy = -b[1]; x += b[2] - b[0] + 15; H = Math.max(H, b[3] - b[1]); return { d, dx, dy }; });
    return { dily: out, W: Math.max(1, x - 15), H: Math.max(1, H) };
  }
  function dxfObrysy(model) {
    const R = rozlozeni(model), L = [];
    const g = (c, v) => L.push(String(c), String(v));
    const n = x => (Math.round(x * 10000) / 10000).toString();
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, 3);
    for (const [jm, bar] of [['REZ', 1], ['VRTANI', 5], ['POPIS', 7]]) { g(0, 'LAYER'); g(2, jm); g(70, 0); g(62, bar); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES');
    for (const l of R.dily) {
      const d = l.d;
      for (const q of d.vnejsi.concat(d.otvory || [])) {
        g(0, 'POLYLINE'); g(8, 'REZ'); g(66, 1); g(70, 1); g(10, 0); g(20, 0); g(30, 0);
        for (const [x, y] of q) { g(0, 'VERTEX'); g(8, 'REZ'); g(10, n(x + l.dx)); g(20, n(y + l.dy)); g(30, 0); }
        g(0, 'SEQEND'); g(8, 'REZ');
      }
      for (const h of d.diry || []) { g(0, 'CIRCLE'); g(8, 'VRTANI'); g(10, n(h.x + l.dx)); g(20, n(h.y + l.dy)); g(30, 0); g(40, n(h.d / 2)); }
      const b = obalBodu(d.vnejsi);
      g(0, 'TEXT'); g(8, 'POPIS'); g(10, n(b[0] + l.dx + 2)); g(20, n(b[3] + l.dy + 2)); g(30, 0); g(40, 3); g(1, bezDiak(d.nazev));
    }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return L.join('\n') + '\n';
  }
  function svgObrysy(model) {
    const R = rozlozeni(model), Hh = R.H + 8, n = x => n3(x);
    const pt = (x, y, l) => n(x + l.dx) + ',' + n(Hh - (y + l.dy));
    let rez = '', vrt = '', pop = '';
    for (const l of R.dily) {
      const d = l.d;
      for (const q of d.vnejsi.concat(d.otvory || [])) rez += `<polygon data-dil="${esc(d.id)}" points="${q.map(([x, y]) => pt(x, y, l)).join(' ')}"/>`;
      for (const h of d.diry || []) { const [cx, cy] = pt(h.x, h.y, l).split(','); vrt += `<circle data-dil="${esc(d.id)}" cx="${cx}" cy="${cy}" r="${n(h.d / 2)}"/>`; }
      const b = obalBodu(d.vnejsi), [tx, ty] = pt(b[0] + 2, b[3] + 2, l).split(',');
      pop += `<text x="${tx}" y="${ty}" font-size="3">${esc(d.nazev)}</text>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(R.W)}mm" height="${n(Hh)}mm" viewBox="0 0 ${n(R.W)} ${n(Hh)}">`
      + `<g id="REZ" fill="none" stroke="#ff0000" stroke-width="0.1">${rez}</g><g id="VRTANI" fill="none" stroke="#0000ff" stroke-width="0.1">${vrt}</g>`
      + `<g id="POPIS" fill="#000" font-family="Arial">${pop}</g></svg>`;
  }
  /** Samotný profil: lomená čára (vrstva PROFIL) a podklad (vrstva PODKLAD). */
  function dxfProfil(o) {
    const pr = o.pr, L = [];
    const g = (c, v) => L.push(String(c), String(v));
    const n = x => (Math.round(x * 10000) / 10000).toString();
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES');
    g(0, 'POLYLINE'); g(8, 'PROFIL'); g(66, 1); g(70, 0); g(10, 0); g(20, 0); g(30, 0);
    for (const [x, y] of pr.Pv) { g(0, 'VERTEX'); g(8, 'PROFIL'); g(10, n(x)); g(20, n(y)); g(30, 0); }
    g(0, 'SEQEND'); g(8, 'PROFIL');
    g(0, 'LINE'); g(8, 'PODKLAD'); g(10, 0); g(20, 0); g(30, 0); g(11, 0); g(21, n(pr.U)); g(31, 0);
    if (pr.kout) { g(0, 'LINE'); g(8, 'PODKLAD'); g(10, 0); g(20, n(pr.U)); g(30, 0); g(11, n(pr.xe)); g(21, n(pr.U)); g(31, 0); }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return L.join('\n') + '\n';
  }
  function svgProfilSoubor(o) {
    const pr = o.pr, m = 5, W = Math.max(pr.xmax, 1) + 2 * m, H = Math.max(pr.U, pr.ymax) - Math.min(0, pr.ymin) + 2 * m, y1 = Math.max(pr.U, pr.ymax) + m;
    const pt = ([x, y]) => n3(x + m) + ',' + n3(y1 - y);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n3(W)}mm" height="${n3(H)}mm" viewBox="0 0 ${n3(W)} ${n3(H)}">`
      + `<polyline id="PODKLAD" fill="none" stroke="#888" stroke-width="0.2" points="${pt([0, 0])} ${pt([0, pr.U])}${pr.kout ? ' ' + pt([pr.xe, pr.U]) : ''}"/>`
      + `<polyline id="PROFIL" fill="none" stroke="#000" stroke-width="0.3" points="${pr.Pv.map(pt).join(' ')}"/></svg>`;
  }

  const API = { svgProfil, vykres, sablony, dxfObrysy, svgObrysy, dxfProfil, svgProfilSoubor, orezMnohouhelnik, orezUsecku, obalBodu, FORMAT, PREKRYV, OKRAJ };
  if (uzel) module.exports = API; else window.STUK_VYK = API;
})();
