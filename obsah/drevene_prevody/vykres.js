/* ============================================================
   Dřevěné mlýnské převody – kreslicí jádro výkresů (bez DOM, běží i v node).
   novyList(format, nazev) → list {W, H, prvky, c, k, t, pohled, …}; souřadnice listu v mm, y dolů.
   Prvky: {t:'l', b, z, s, v} lomená čára (z = uzavřená, v = výplň), {t:'k', x, y, r, s, v} kružnice, {t:'t', x, y, txt, h, a, u, b} text.
   Pohled převádí rozměry dílu (mm, y nahoru) na list v měřítku M a umí kóty.
   Výstupy: svg(list), pdf(jsPDF, listy, volby), dxf(tvary), dlazdice(tvary) – šablony 1:1 rozdělené na listy A4.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', PI = Math.PI;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D, f = G.fmt;
  const pre = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const FORMATY = { A4: [297, 210], A3: [420, 297] }, OK = 10;
  // tloušťka čáry (mm) a čárkování
  const STYL = { silna: [0.6], obrys: [0.4], tenka: [0.16], kota: [0.16], sraf: [0.11], skryta: [0.22, [2.2, 1.1]], osa: [0.16, [7, 1.2, 1.2, 1.2]], pomocna: [0.13, [1, 1]], zadna: [0] };   // zadna = jen výplň
  const MERITKA = [10, 5, 4, 3, 2.5, 2, 1.5, 1, 1 / 1.5, 1 / 2, 1 / 2.5, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 8, 1 / 10, 1 / 12, 1 / 15, 1 / 20, 1 / 25, 1 / 30, 1 / 40, 1 / 50, 1 / 75, 1 / 100];
  const nazevM = m => (m >= 1 ? `${f(m, 1)} : 1` : `1 : ${f(1 / m, 1)}`);
  /** Největší měřítko, ve kterém se rozměr w × h vejde do místa mw × mh. */
  const meritko = (w, h, mw, mh) => MERITKA.find(m => w * m <= mw && h * m <= mh) || MERITKA[MERITKA.length - 1];
  const sirkaTextu = (s, h) => { let w = 0; for (const c of String(s)) w += /[ilIj.,:;'| ]/.test(c) ? 0.29 : /[mwMW%]/.test(c) ? 0.86 : /[A-ZÁ-Ž]/.test(c) ? 0.68 : 0.55; return w * h; };

  function novyList(format, nazev) {
    const [W, H] = FORMATY[format] || FORMATY.A3, prvky = [], z = format === 'A4' ? 0.86 : 1;   // z = zmenšení písma na A4
    const L = {
      W, H, nazev, prvky, format, z, meritka: [],
      c(b, s = 'obrys', zav = false, v = null) { if (b.length > 1) prvky.push({ t: 'l', b, s, z: zav, v }); return L; },
      k(x, y, r, s = 'obrys', v = null) { prvky.push({ t: 'k', x, y, r, s, v }); return L; },
      /** Text: h = výška písma, a = l | c | r, u = natočení ve stupních, max = největší šířka (písmo se zmenší). */
      t(x, y, txt, h = 2.8, a = 'l', u = 0, o = {}) {
        txt = pre(String(txt)); h *= z;
        if (o.max) { const w = sirkaTextu(txt, h); if (w > o.max) h = Math.max(1.5, h * o.max / w); }
        prvky.push({ t: 't', x, y, txt, h, a, u, b: !!o.b, pod: !!o.pod });
        return L;
      },
      /** Zalomený text do šířky w; vrací y za posledním řádkem. */
      odstavec(x, y, w, txt, h = 2.8, r = 1.45) {
        const hz = h * z; let radek = '';
        for (const s of pre(String(txt)).split(' ')) { const n = radek ? radek + ' ' + s : s; if (sirkaTextu(n, hz) > w && radek) { prvky.push({ t: 't', x, y, txt: radek, h: hz, a: 'l', u: 0 }); y += hz * r; radek = s; } else radek = n; }
        if (radek) { prvky.push({ t: 't', x, y, txt: radek, h: hz, a: 'l', u: 0 }); y += hz * r; }
        return y;
      },
      sipka(x, y, ux, uy) { const d = 2.3, s = 0.42; prvky.push({ t: 'l', b: [[x, y], [x + ux * d - uy * s, y + uy * d + ux * s], [x + ux * d + uy * s, y + uy * d - ux * s]], s: 'kota', z: true, v: '#000' }); },
      /** Kóta mezi dvěma body listu; (nx, ny) = směr odsazení, od = vzdálenost kótovací čáry od bodů A, B. */
      kota(A, B, nx, ny, odA, odB, txt) {
        const P = [A[0] + nx * odA, A[1] + ny * odA], Q = [B[0] + nx * odB, B[1] + ny * odB], dx = Q[0] - P[0], dy = Q[1] - P[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const vyn = (S, T, o2) => { const zn = Math.sign(o2) || 1; if (Math.abs(o2) > 1) L.c([[S[0] + nx * zn, S[1] + ny * zn], [T[0] + nx * zn * 1.4, T[1] + ny * zn * 1.4]], 'kota'); };
        vyn(A, P, odA); vyn(B, Q, odB);
        const h = 2.7, w = sirkaTextu(pre(txt), h * z); let u = -Math.atan2(dy, dx) * 180 / PI; if (u > 90.5) u -= 180; if (u <= -89.5) u += 180;
        const ur = u * PI / 180, hx = -Math.sin(ur) * 0.9, hy = -Math.cos(ur) * 0.9;   // text nad čarou (kolmo ke čtení)
        if (d >= w + 1.5 && d > 6) {
          L.c([P, Q], 'kota'); L.sipka(P[0], P[1], ux, uy); L.sipka(Q[0], Q[1], -ux, -uy);
          L.t((P[0] + Q[0]) / 2 + hx, (P[1] + Q[1]) / 2 + hy, txt, h, 'c', u, { pod: true });
        } else {   // málo místa: šipky zvenku, text za koncem
          L.c([[P[0] - ux * 5, P[1] - uy * 5], [Q[0] + ux * (5 + w), Q[1] + uy * (5 + w)]], 'kota'); L.sipka(P[0], P[1], -ux, -uy); L.sipka(Q[0], Q[1], ux, uy);
          L.t(Q[0] + ux * (3.6 + w / 2) + hx, Q[1] + uy * (3.6 + w / 2) + hy, txt, h, 'c', u, { pod: true });
        }
        return L;
      },
      /** Odkaz: šipka na bod (x, y), text u konce (x + dx, y + dy). */
      odkaz(x, y, dx, dy, txt, tecka) {
        const d = Math.hypot(dx, dy) || 1, X = x + dx, Y = y + dy, sm = dx < 0 ? -1 : 1, w = sirkaTextu(pre(txt), 2.7 * z);
        L.c([[x, y], [X, Y], [X + sm * (w + 1), Y]], 'kota');
        if (tecka) L.k(x, y, 0.5, 'kota', '#000'); else L.sipka(x, y, dx / d, dy / d);
        return L.t(X + sm * 0.6, Y - 0.9, txt, 2.7, sm < 0 ? 'r' : 'l', 0, { pod: true });
      },
      /** Číslo pozice v kroužku s odkazovou čarou. */
      pozice(x, y, X, Y, n) { const d = Math.hypot(X - x, Y - y) || 1; L.c([[x, y], [X - (X - x) / d * 3.4, Y - (Y - y) / d * 3.4]], 'kota'); L.k(x, y, 0.55, 'kota', '#000'); L.k(X, Y, 3.4, 'tenka', '#fff'); return L.t(X, Y + 1.05 * z, String(n), 3, 'c', 0, { b: true }); },
      /** Šrafování oblasti (seznam uzavřených obrysů v mm listu, sudá–lichá). */
      sraf(obrysy, uhel = 45, krok = 2.2) {
        const c = Math.cos(uhel * PI / 180), s = Math.sin(uhel * PI / 180), R = obrysy.map(o => o.map(([x, y]) => [x * c + y * s, -x * s + y * c]));
        let a = Infinity, b = -Infinity; for (const o of R) for (const q of o) { a = Math.min(a, q[1]); b = Math.max(b, q[1]); }
        for (let y = Math.ceil(a / krok) * krok + 0.013; y < b; y += krok) {
          const X = [];
          for (const o of R) for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length]; if ((p[1] > y) !== (q[1] > y)) X.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])); }
          X.sort((m, n) => m - n);
          for (let i = 0; i + 1 < X.length; i += 2) if (X[i + 1] - X[i] > 0.2) L.c([[X[i] * c - y * s, X[i] * s + y * c], [X[i + 1] * c - y * s, X[i + 1] * s + y * c]], 'sraf');
        }
        return L;
      },
      pohled: (x0, y0, M) => pohled(L, x0, y0, M),
      /** Pohled vystředěný do místa [x, y, w, h] tak, aby se vešel obal bb = [x0, y0, x1, y1] s okrajem na kóty [l, n, p, d]. */
      misto(box, bb, okraj = [0, 0, 0, 0], maxM = Infinity) {
        const [x, y, w, h] = box, [ol, on, op, od] = okraj, bw = bb[2] - bb[0], bh = bb[3] - bb[1], M = Math.min(maxM, meritko(bw, bh, w - ol - op, h - on - od));
        const V = pohled(L, x + ol + (w - ol - op - bw * M) / 2 - bb[0] * M, y + on + (h - on - od - bh * M) / 2 + bb[3] * M, M);
        return V;
      },
      nadpisPohledu(x, y, txt, M) { L.t(x, y, txt, 3.1, 'c', 0, { b: true }); if (M) { L.meritka.push(M); L.t(x, y + 3.9 * z, `(${nazevM(M)})`, 2.5, 'c'); } return L; },
      /** Tabulka: sloupce [{s: šířka, a: zarovnání}], řádky textů; první řádek je záhlaví. Vrací y pod tabulkou. */
      tabulka(x, y, sl, radky, o = {}) {
        const v = (o.v || 5.2) * z, h = o.h || 2.6, W2 = sl.reduce((a, b) => a + b.s, 0);
        radky.forEach((r, i) => {
          const y1 = y + v * (i + 1); let X = x;
          r.forEach((b, j) => { const a = sl[j].a || 'l'; if (b !== '' && b != null) L.t(a === 'r' ? X + sl[j].s - 1.2 : a === 'c' ? X + sl[j].s / 2 : X + 1.2, y1 - 0.32 * v, b, h, a, 0, { max: sl[j].s - 2, b: i === 0 && !o.bezHlavy }); X += sl[j].s; });
          L.c([[x, y1], [x + W2, y1]], i === 0 && !o.bezHlavy ? 'obrys' : 'tenka');
        });
        const y2 = y + v * radky.length; L.c([[x, y], [x + W2, y], [x + W2, y2], [x, y2]], 'obrys', true);
        let X = x; for (const s of sl.slice(0, -1)) { X += s.s; L.c([[X, y], [X, y2]], 'tenka'); }
        return y2;
      },
    };
    return L;
  }

  function pohled(L, x0, y0, M) {
    const X = x => x0 + M * x, Y = y => y0 - M * y, P = q => [X(q[0]), Y(q[1])];
    const V = {
      M, X, Y, P, L,
      c(b, s, z, v) { L.c(b.map(P), s, z, v); return V; },
      k(x, y, r, s, v) { L.k(X(x), Y(y), r * M, s, v); return V; },
      obdelnik(xa, ya, xb, yb, s, v) { return V.c([[xa, ya], [xb, ya], [xb, yb], [xa, yb]], s, true, v); },
      obl(cx, cy, r, a0, a1, s) { const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 28)); return V.c(Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }), s); },
      osy(cx, cy, rx, ry = rx) { return V.c([[cx - rx - 4 / M, cy], [cx + rx + 4 / M, cy]], 'osa').c([[cx, cy - ry - 4 / M], [cx, cy + ry + 4 / M]], 'osa'); },
      /** Vodorovná kóta x0–x1, kótovací čára ve výšce modelu y posunutá o pap mm listu (+ nahoru); od = výška, odkud vedou vynášecí čáry. */
      kh(xa, xb, y, pap, txt, od0, od1) { const Yk = Y(y) - pap, a = [X(xa), Y(od0 ?? y)], b = [X(xb), Y(od1 ?? od0 ?? y)]; L.kota(a, b, 0, -1, a[1] - Yk, b[1] - Yk, txt ?? f(Math.abs(xb - xa))); return V; },
      /** Svislá kóta y0–y1, kótovací čára u x posunutá o pap (+ vpravo). */
      kv(ya, yb, x, pap, txt, od0, od1) { const Xk = X(x) + pap, a = [X(od0 ?? x), Y(ya)], b = [X(od1 ?? od0 ?? x), Y(yb)]; L.kota(a, b, 1, 0, Xk - a[0], Xk - b[0], txt ?? f(Math.abs(yb - ya))); return V; },
      /** Kóta podél spojnice bodů. */
      ks(A, B, pap, txt) { const a = P(A), b = P(B), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / d, ny = -(b[0] - a[0]) / d; L.kota(a, b, nx, ny, pap, pap, txt ?? f(Math.hypot(B[0] - A[0], B[1] - A[1]))); return V; },
      od(x, y, dx, dy, txt, tecka) { L.odkaz(X(x), Y(y), dx, dy, txt, tecka); return V; },
      poz(x, y, px, py, n) { L.pozice(X(x), Y(y), px, py, n); return V; },
      sraf(obrysy, uhel, krok) { L.sraf(obrysy.map(o => o.map(P)), uhel, krok); return V; },
      t(x, y, txt, h, a, u, o) { L.t(X(x), Y(y), txt, h, a, u, o); return V; },
    };
    return V;
  }

  /** Rám a razítko: {projekt, nazev, cislo, celkem, datum, kdo, meritko, pozn, pomer, pomerNazev = popisek posledního políčka}. */
  function ramecek(L, r) {
    const { W, H } = L, w = 128 * L.z, h = 25 * L.z, x = W - OK - w, y = H - OK - h, z = L.z;
    L.c([[OK, OK], [W - OK, OK], [W - OK, H - OK], [OK, H - OK]], 'silna', true);
    L.c([[x, y], [W - OK, y], [W - OK, H - OK], [x, H - OK]], 'silna', true, '#fff');
    const x1 = x + 80 * z, x2 = x + 104 * z, y1 = y + 9 * z, y2 = y + 17 * z;
    L.c([[x, y1], [W - OK, y1]], 'tenka').c([[x, y2], [W - OK, y2]], 'tenka').c([[x1, y], [x1, H - OK]], 'tenka').c([[x2, y], [x2, H - OK]], 'tenka');
    const m = [...new Set(L.meritka.map(q => nazevM(q)))], bunka = (X, Yy, sir, popis, txt, vel = 3) => { L.t(X + 1.2, Yy + 2.6 * z, popis, 1.7); L.t(X + 1.2, Yy + 6.8 * z, txt, vel, 'l', 0, { max: sir - 2.4, b: vel > 3 }); };
    bunka(x, y, 80 * z, 'Projekt', r.projekt, 3.6); bunka(x, y1, 80 * z, 'Výkres', L.nazev, 3.4); bunka(x, y2, 80 * z, 'Kreslil', r.kdo || '–', 2.8);
    bunka(x1, y, 24 * z, 'Měřítko', m.length === 1 ? m[0] : m.length ? 'u pohledů' : '–', 2.8); bunka(x1, y1, 24 * z, 'Rozměry', 'mm', 2.8); bunka(x1, y2, 24 * z, 'Datum', r.datum || '–', 2.6);
    bunka(x2, y, 24 * z, 'List', `${r.cislo} / ${r.celkem}`, 3.4); bunka(x2, y1, 24 * z, 'Formát', L.format, 2.8); bunka(x2, y2, 24 * z, r.pomerNazev || 'Převod', r.pomer || '–', 2.8);
    L.t(OK + 4, OK + 8 * z, L.nazev, 4.6, 'l', 0, { b: true });
    return { x, y, w, h };
  }

  /* ============================================================ výstupy ============================================================ */
  const n3 = x => String(Math.round(x * 1000) / 1000), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function svg(L) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${L.W}mm" height="${L.H}mm" viewBox="0 0 ${L.W} ${L.H}" font-family="Liberation Sans, Arial, Helvetica, sans-serif" stroke-linejoin="round"><rect width="${L.W}" height="${L.H}" fill="#fff"/>`;
    for (const e of L.prvky) {
      if (e.t === 't') {
        const an = e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start';
        s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${an}"${e.b ? ' font-weight="700"' : ''}${e.pod ? ' stroke="#fff" stroke-width="0.7" paint-order="stroke"' : ''}${e.u ? ` transform="rotate(${n3(-e.u)} ${n3(e.x)} ${n3(e.y)})"` : ''}>${esc(e.txt)}</text>`;
        continue;
      }
      const [w, d] = STYL[e.s] || STYL.obrys, at = `fill="${e.v || 'none'}" stroke="${w ? '#000' : 'none'}" stroke-width="${w}"${d ? ` stroke-dasharray="${d.join(' ')}"` : ''}`;
      s += e.t === 'k' ? `<circle cx="${n3(e.x)}" cy="${n3(e.y)}" r="${n3(e.r)}" ${at}/>` : `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" ${at}/>`;
    }
    return s + '</svg>';
  }

  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–—]/g, '-').replace(/Ø/g, 'D').replace(/×/g, 'x').replace(/→/g, '->').replace(/[·•]/g, '-').replace(/≈/g, '~').replace(/…/g, '...').replace(/½/g, '1/2').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[„“”]/g, '"');
  /** Vícestránkové PDF; každá stránka má formát svého listu. */
  function pdf(jsPDF, listy, o = {}) {
    const fmtP = L => [L.W, L.H], or = L => (L.W > L.H ? 'l' : 'p');
    const doc = new jsPDF({ unit: 'mm', format: fmtP(listy[0]), orientation: or(listy[0]), compress: true });
    let uni = false;
    if (o.pismo) try { doc.addFileToVFS('LS.ttf', o.pismo); doc.addFont('LS.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); }
    doc.setProperties({ title: o.nazev || 'Výkres', creator: 'Dřevěné mlýnské převody' });
    listy.forEach((L, i) => {
      if (i) doc.addPage(fmtP(L), or(L));
      doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0); doc.setLineJoin(1); let carka = false;
      for (const e of L.prvky) {
        if (e.t === 't') {
          const s = uni ? e.txt : bezDiakritiky(e.txt); doc.setFontSize(e.h / 0.3528);
          const w = doc.getTextWidth(s), kk = e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0, u = (e.u || 0) * PI / 180, x = e.x - Math.cos(u) * kk, y = e.y + Math.sin(u) * kk;
          if (e.pod) { doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.7); if (carka) { doc.setLineDashPattern([], 0); carka = false; } doc.text(s, x, y, { angle: e.u || 0, renderingMode: 'stroke' }); doc.setDrawColor(0, 0, 0); }
          if (e.b && !e.pod) { doc.setLineWidth(e.h * 0.03); if (carka) { doc.setLineDashPattern([], 0); carka = false; } doc.text(s, x, y, { angle: e.u || 0, renderingMode: 'fillThenStroke' }); } else doc.text(s, x, y, { angle: e.u || 0, renderingMode: 'fill' });
          continue;
        }
        const [w, d] = STYL[e.s] || STYL.obrys; doc.setLineWidth(w);
        if (d) { doc.setLineDashPattern(d, 0); carka = true; } else if (carka) { doc.setLineDashPattern([], 0); carka = false; }
        if (e.v) { const q = e.v === '#fff' ? 255 : 0; doc.setFillColor(q, q, q); }
        const rez = !w ? 'F' : e.v ? 'FD' : 'S';
        if (e.t === 'k') doc.circle(e.x, e.y, e.r, rez);
        else if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
        else { const seg = []; for (let j = 1; j < e.b.length; j++) seg.push([e.b[j][0] - e.b[j - 1][0], e.b[j][1] - e.b[j - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], rez, !!e.z); }
      }
      if (carka) doc.setLineDashPattern([], 0);
    });
    return doc;
  }

  /* ---------- šablony 1:1: tvar = {nazev, prvky: [{b, z, s} | {k: [x, y, r], s} | {txt, x, y}]} v mm, y nahoru ---------- */
  const kruznice = ([x, y, r]) => { const n = Math.max(24, Math.min(180, Math.ceil(r * 1.5))); return Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos(2 * PI * i / n), y + r * Math.sin(2 * PI * i / n)]); };
  const caryTvaru = q => (q.k ? kruznice(q.k) : q.z ? q.b.concat([q.b[0]]) : q.b);
  function obalTvaru(tv) { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of tv.prvky) if (!q.txt) for (const [x, y] of caryTvaru(q)) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; }
  /** Ořízne úsečku obdélníkem (Liang–Barsky); null = mimo. */
  function orez(a, b, R) {
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [p, q] of [[-dx, a[0] - R[0]], [dx, R[2] - a[0]], [-dy, a[1] - R[1]], [dy, R[3] - a[1]]]) { if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; } const r = q / p; if (p < 0) { if (r > t1) return null; t0 = Math.max(t0, r); } else { if (r < t0) return null; t1 = Math.min(t1, r); } }
    return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  }
  /** Šablony 1:1 na listech A4: velké tvary se rozdělí, listy se slepují podle křížků (překryv 10 mm). */
  function dlazdice(tvary) {
    const listy = [], okr = 12, hlava = 14, prekryv = 10;
    for (const tv of tvary) {
      const b = obalTvaru(tv), w = b[2] - b[0], h = b[3] - b[1];
      const pocet = (W, H) => { const uw = W - 2 * okr, uh = H - 2 * okr - hlava; return { W, H, uw, uh, nx: Math.max(1, Math.ceil((w + 2 - prekryv) / (uw - prekryv))), ny: Math.max(1, Math.ceil((h + 2 - prekryv) / (uh - prekryv))) }; };
      const A = pocet(297, 210), B = pocet(210, 297), d = B.nx * B.ny < A.nx * A.ny ? B : A;
      const sir = d.nx * (d.uw - prekryv) + prekryv, vys = d.ny * (d.uh - prekryv) + prekryv, x0 = (b[0] + b[2]) / 2 - sir / 2, y0 = (b[1] + b[3]) / 2 + vys / 2;   // levý horní roh pole listů
      for (let j = 0; j < d.ny; j++) for (let i = 0; i < d.nx; i++) {
        const L = novyList('A4', tv.nazev); L.W = d.W; L.H = d.H;
        const gx = x0 + i * (d.uw - prekryv), gy = y0 - j * (d.uh - prekryv), ox = okr, oy = okr + hlava, R = [gx, gy - d.uh, gx + d.uw, gy], na = q => [ox + q[0] - gx, oy + gy - q[1]];
        let neco = false;
        for (const q of tv.prvky) {
          if (q.txt) { if (q.x > R[0] + 2 && q.x < R[2] - 30 && q.y > R[1] + 2 && q.y < R[3] - 4) { const [x, y] = na([q.x, q.y]); L.t(x, y, q.txt, q.h || 3.4, q.a || 'l'); } continue; }
          const cary = caryTvaru(q); let beh = [];
          const konec = () => { if (beh.length > 1) { L.c(beh.map(na), q.s || 'obrys'); neco = true; } beh = []; };
          for (let m = 1; m < cary.length; m++) { const u = orez(cary[m - 1], cary[m], R); if (!u) { konec(); continue; } if (!beh.length || Math.hypot(beh[beh.length - 1][0] - u[0][0], beh[beh.length - 1][1] - u[0][1]) > 1e-6) { konec(); beh = [u[0]]; } beh.push(u[1]); }
          konec();
        }
        if (!neco) continue;
        const kr = (x, y) => L.c([[x - 4, y], [x + 4, y]], 'tenka').c([[x, y - 4], [x, y + 4]], 'tenka');
        if (d.nx * d.ny > 1) for (const x of [ox + prekryv / 2, ox + d.uw - prekryv / 2]) for (const y of [oy + prekryv / 2, oy + d.uh - prekryv / 2]) kr(x, y);
        L.c([[ox, oy], [ox + d.uw, oy], [ox + d.uw, oy + d.uh], [ox, oy + d.uh]], 'pomocna', true);
        L.t(okr, okr + 3, tv.nazev, 4, 'l', 0, { b: true });
        L.t(okr, okr + 9, d.nx * d.ny > 1 ? `Šablona 1 : 1 · řada ${j + 1} z ${d.ny}, sloupec ${i + 1} z ${d.nx} · listy slepte na křížky` : 'Šablona 1 : 1 · tisknout ve skutečné velikosti (100 %)', 2.8);
        const kx = d.W - okr - 100, ky = okr + 7; L.c([[kx, ky], [kx + 100, ky]], 'obrys').c([[kx, ky - 2], [kx, ky + 2]], 'obrys').c([[kx + 100, ky - 2], [kx + 100, ky + 2]], 'obrys').c([[kx + 50, ky - 1], [kx + 50, ky + 1]], 'tenka');
        L.t(kx + 50, ky - 2, 'kontrola: 100 mm', 2.6, 'c');
        listy.push(L);
      }
    }
    return listy;
  }

  /** DXF R12: tvary vedle sebe, hladiny podle druhu čáry (OBRYS, OSA, POMOCNA). */
  function dxf(tvary) {
    let s = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n', X = 0;
    const HL = { obrys: 'OBRYS', osa: 'OSA' };
    for (const tv of tvary) {
      const b = obalTvaru(tv), dx = X - b[0], dy = -b[1]; X += b[2] - b[0] + 20;
      for (const q of tv.prvky) {
        const hl = HL[q.s || 'obrys'] || 'POMOCNA';
        if (q.txt) s += `0\nTEXT\n8\nPOPIS\n10\n${n3(q.x + dx)}\n20\n${n3(q.y + dy)}\n40\n${q.h || 4}\n1\n${bezDiakritiky(pre(q.txt))}\n`;
        else if (q.k) s += `0\nCIRCLE\n8\n${hl}\n10\n${n3(q.k[0] + dx)}\n20\n${n3(q.k[1] + dy)}\n40\n${n3(q.k[2])}\n`;
        else { s += `0\nPOLYLINE\n8\n${hl}\n66\n1\n70\n${q.z ? 1 : 0}\n`; for (const [x, y] of q.b) s += `0\nVERTEX\n8\n${hl}\n10\n${n3(x + dx)}\n20\n${n3(y + dy)}\n`; s += '0\nSEQEND\n'; }
      }
      s += `0\nTEXT\n8\nPOPIS\n10\n${n3(b[0] + dx)}\n20\n${n3(-10)}\n40\n5\n1\n${bezDiakritiky(pre(tv.nazev))}\n`;
    }
    return s + '0\nENDSEC\n0\nEOF\n';
  }

  const API = { pre, novyList, ramecek, meritko, nazevM, sirkaTextu, svg, pdf, dxf, dlazdice, obalTvaru, FORMATY, STYL, OK };
  if (uzel) module.exports = API; else window.DPREV_VYK = API;
})();
