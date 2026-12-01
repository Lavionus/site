/* Spirograf – simulace obrazce a výstupy (bez DOM, spustitelné v node).
   Kolečko se valí roztečnou kružnicí po roztečné křivce pevného dílu (prstenec uvnitř, kolečko / prstenec zvenku,
   oválná dráha nebo tyč). Natočení kolečka γ(s) = γ0 + (τ(s) − τ0) ∓ s / r (− uvnitř, + zvenku), hrot = střed + R(γ)·otvor.
   Počátek s = 0: u kruhu v úhlu 0 (mezera prstence / zub vnějšího ozubení), u dráhy na přechodu pravého oblouku do dolní rovné části.
   Obrazec se uzavře po k = zw / nsd(N, zw) obězích (N = zubů pevného dílu), cípů je N / nsd.
   Výstupy: SVG v mm (1 : 1), PDF A4 přes jsPDF (1 : 1, když se vejde), výkres dílů 1 : 1. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.SPK;
  const TAU = 2 * Math.PI, fmt = K.fmt;

  /** Roztečná křivka pevného dílu: bod(s) → {x, y, tau} (tau spojité i přes víc oběhů), L = délka jednoho oběhu. */
  function krivka(f) {
    if (f.typ === 'kruh') {
      const R = f.R;
      return { L: TAU * R, tau0: Math.PI / 2, bod: s => { const t = s / R; return { x: R * Math.cos(t), y: R * Math.sin(t), tau: t + Math.PI / 2 }; } };
    }
    const R = f.R, Ls = f.Ls, A = Math.PI * R, L = 2 * A + 2 * Ls;
    return {
      L, tau0: 0,
      bod(s0) {
        const n = Math.floor(s0 / L), o = n * TAU;
        let s = s0 - n * L;
        if (s < A) { const t = -Math.PI / 2 + s / R; return { x: Ls / 2 + R * Math.cos(t), y: R * Math.sin(t), tau: o + t + Math.PI / 2 }; }
        s -= A; if (s < Ls) return { x: Ls / 2 - s, y: R, tau: o + Math.PI };
        s -= Ls; if (s < A) { const t = Math.PI / 2 + s / R; return { x: -Ls / 2 + R * Math.cos(t), y: R * Math.sin(t), tau: o + t + Math.PI / 2 }; }
        s -= A; return { x: -Ls / 2 + s, y: -R, tau: o + TAU };
      },
    };
  }

  /** Úplný rozbor vrstvy včetně dráhy valení. */
  function priprav(p, v) {
    const r = K.rozborVrstvy(p, v);
    if (r.chyba) return r;
    const Z = K.zub(p);
    r.kr = krivka(r.f);
    r.s0 = v.posun * Z.roztec;
    r.sCelk = r.obehu * r.kr.L;
    r.vne = r.f.vne;
    r.gama0 = r.vne ? r.kr.tau0 + Math.PI / 2 - Math.PI / r.zw : r.kr.tau0 - Math.PI / 2;
    return r;
  }
  /** Poloha kolečka a hrotu v délce valení s od nasazení (kolečko nasazené o posun zubů dál, zubem do mezery jako v s = 0). */
  function poloha(r, s) {
    const b = r.kr.bod(r.s0 + s), sg = r.vne ? -1 : 1, nx = -Math.sin(b.tau), ny = Math.cos(b.tau);
    const cx = b.x + sg * r.rw * nx, cy = b.y + sg * r.rw * ny;
    const g = r.gama0 + (b.tau - r.kr.tau0) + (r.vne ? 1 : -1) * s / r.rw;     // nasazené o posun zubů dál ve stejné fázi
    const c = Math.cos(g), sn = Math.sin(g), h = r.otvor;
    return { cx, cy, gama: g, x: cx + c * h.x - sn * h.y, y: cy + sn * h.x + c * h.y, kx: b.x, ky: b.y };
  }
  /** Body celého obrazce: {body: Float64Array [x0,y0,…], n, delka, rMin, rMax, box}. maxBodu omezí jemnost. */
  function body(r, maxBodu = 300000) {
    const rychlost = 2 + r.otvor.d * (1 / r.f.R + 1 / r.rw) + (r.f.Ls ? 1 : 0);
    const n = Math.max(200, Math.min(maxBodu, Math.ceil(r.sCelk * rychlost / 0.2)));
    const B = new Float64Array(2 * (n + 1));
    let delka = 0, rMin = Infinity, rMax = 0, x0 = 0, y0 = 0;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i <= n; i++) {
      const q = poloha(r, r.sCelk * i / n);
      B[2 * i] = q.x; B[2 * i + 1] = q.y;
      if (i) delka += Math.hypot(q.x - x0, q.y - y0);
      x0 = q.x; y0 = q.y;
      const d = Math.hypot(q.x, q.y); if (d < rMin) rMin = d; if (d > rMax) rMax = d;
      if (q.x < box[0]) box[0] = q.x; if (q.y < box[1]) box[1] = q.y; if (q.x > box[2]) box[2] = q.x; if (q.y > box[3]) box[3] = q.y;
    }
    return { body: B, n, delka, rMin, rMax, box };
  }

  /* ---------------- obrysy pro kreslení (bez manifoldu) ---------------- */
  function obrysStadionu(Z, zo, ns, t) {
    const Ls = ns * Z.roztec, Rp = K.roztecR(Z, zo), rot = zo % 4 === 0 ? 0 : Math.PI / zo;
    const g = K.obrysKola(zo, Z, t, rot).map(([x, y]) => ({ x, y, a: (Math.atan2(y, x) + TAU) % TAU }));
    if (!ns) return g.map(q => [q.x, q.y]);
    const prava = g.filter(q => q.a >= 1.5 * Math.PI || q.a <= 0.5 * Math.PI).sort((a, b) => ((a.a + Math.PI / 2) % TAU) - ((b.a + Math.PI / 2) % TAU)).map(q => [q.x + Ls / 2, q.y]);
    const leva = g.filter(q => q.a >= 0.5 * Math.PI && q.a <= 1.5 * Math.PI).sort((a, b) => a.a - b.a).map(q => [q.x - Ls / 2, q.y]);
    const hr = K.hrebenHrana(-Ls / 2, Ls / 2, Z, t).filter(([x]) => x >= -Ls / 2 && x <= Ls / 2);
    return prava.concat(hr.slice().reverse().map(([x, y]) => [x, Rp + y]), leva, hr.map(([x, y]) => [x, -(Rp + y)]));
  }
  /** Ozubený obrys pevného dílu, po kterém se kolečko valí (a vnější obrys, je-li jiný), pro kreslení. */
  function obrysPevneho(p, f) {
    const Z = K.zub(p), t = f.vne ? K.vnejsi(Z) : K.dira(Z);
    if (f.typ === 'kruh') return K.obrysKola(f.N, Z, t);
    return obrysStadionu(Z, f.oblouk, p.draha.rovne, t);
  }
  function obrysKolecka(p, zw) { const Z = K.zub(p); return K.obrysKola(zw, Z, K.vnejsi(Z)); }

  /* ---------------- výstupy obrazce ---------------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /** Ořeže body, které se od předchozího liší méně než tol (mm) – menší soubory. */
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
  /** SVG obrazce ve skutečné velikosti (mm). vrstvy = [{body, box, barva}], volby {tloustka, pozadi, okraj}. */
  function svg(vrstvy, vol = {}) {
    const B = spojBox(vrstvy), o = vol.okraj == null ? 5 : vol.okraj, w = B[2] - B[0] + 2 * o, h = B[3] - B[1] + 2 * o;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${n3(w)}mm" height="${n3(h)}mm" viewBox="${n3(B[0] - o)} ${n3(-B[3] - o)} ${n3(w)} ${n3(h)}">`;
    if (vol.pozadi) s += `<rect x="${n3(B[0] - o)}" y="${n3(-B[3] - o)}" width="${n3(w)}" height="${n3(h)}" fill="${esc(vol.pozadi)}"/>`;
    for (const v of vrstvy) {
      const P = prorid(v.body, 0.05);
      let d = '';
      for (let i = 0; i < P.length; i += 2) d += (i ? 'L' : 'M') + n3(P[i]) + ' ' + n3(-P[i + 1]);
      s += `<path d="${d}" fill="none" stroke="${esc(v.barva)}" stroke-width="${n3(vol.tloustka || 0.5)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/·/g, '-');
  function pismoPdf(doc, pismo) {
    if (!pismo) { doc.setFont('helvetica', 'normal'); return false; }
    try { doc.addFileToVFS('LiberationSans-Regular.ttf', pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); return true; } catch (e) { doc.setFont('helvetica', 'normal'); return false; }
  }
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  /** PDF A4 na výšku: obrazec 1 : 1, když se vejde (jinak zmenšený), pod ním popis vrstev. */
  function pdf(jsPDF, vrstvy, vol = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'p' }), uni = pismoPdf(doc, vol.pismo);
    const T = s => (uni ? s : bezDiakritiky(s));
    doc.setProperties({ title: vol.nazev || 'Spirograf', creator: 'Spirograf – kolečka' });
    const B = spojBox(vrstvy), sw = B[2] - B[0], sh = B[3] - B[1], W = 190, H = 230;
    const m = Math.min(1, W / sw, H / sh), cx = 105, cy = 18 + H / 2;
    for (const v of vrstvy) {
      const P = prorid(v.body, 0.08 / m), seg = [];
      for (let i = 2; i < P.length; i += 2) seg.push([(P[i] - P[i - 2]) * m, -(P[i + 1] - P[i - 1]) * m]);
      doc.setDrawColor(...hex(v.barva)); doc.setLineWidth(Math.max(0.1, (vol.tloustka || 0.5) * m));
      doc.lines(seg, cx + (P[0] - (B[0] + B[2]) / 2) * m, cy - (P[1] - (B[1] + B[3]) / 2) * m, [1, 1], 'S', false);
    }
    doc.setTextColor(0, 0, 0); doc.setFontSize(11);
    doc.text(T(vol.nazev || 'Spirograf'), 10, 10);
    doc.setFontSize(8);
    doc.text(T(m === 1 ? `Skutečná velikost 1 : 1 · ${fmt(sw, 0)} × ${fmt(sh, 0)} mm` : `Zmenšeno ${fmt(m * 100, 0)} % (obrazec ${fmt(sw, 0)} × ${fmt(sh, 0)} mm)`), 10, 14.5);
    let y = 18 + H + 8;
    for (const v of vrstvy) { doc.setTextColor(...hex(v.barva)); doc.text(T(v.popis || ''), 10, y); y += 4.2; if (y > 290) break; }
    return doc;
  }

  /* ---------------- výkres dílů 1 : 1 ---------------- */
  /** Prvky výkresu jednoho dílu: obrys, otvory (dole plně, nahoře čárkovaně), roztečné křivky (čerchovaně), text. Souřadnice y dolů, střed v 0. */
  function prvkyDilu(d, Z) {
    const pr = [];
    for (const pl of d.obrys) pr.push({ t: 'l', b: pl.map(([x, y]) => [x, -y]), s: 0.2, z: true });
    for (const q of d.diry) { pr.push({ t: 'k', x: q.x, y: -q.y, r: q.r0, s: 0.15 }); if (q.r1 > q.r0 + 0.05) pr.push({ t: 'k', x: q.x, y: -q.y, r: q.r1, s: 0.1, d: 'c' }); }
    for (const q of d.kapsy) pr.push({ t: 'k', x: q.x, y: -q.y, r: q.r, s: 0.12, d: 'c' });
    for (const r of d.roztece) {
      if (r.typ === 'kruh') pr.push({ t: 'k', x: 0, y: 0, r: r.r, s: 0.1, d: 'o' });
      else if (r.typ === 'oblouk') { const b = []; for (let i = 0; i <= 60; i++) { const a = r.a0 + (r.a1 - r.a0) * i / 60; b.push([r.r * Math.cos(a), -r.r * Math.sin(a)]); } pr.push({ t: 'l', b, s: 0.1, d: 'o' }); }
      else {
        const b = [], R = r.R, Ls = r.Ls;
        for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + Math.PI * i / 40; b.push([Ls / 2 + R * Math.cos(a), -R * Math.sin(a)]); }
        for (let i = 0; i <= 40; i++) { const a = Math.PI / 2 + Math.PI * i / 40; b.push([-Ls / 2 + R * Math.cos(a), -R * Math.sin(a)]); }
        pr.push({ t: 'l', b, s: 0.1, d: 'o', z: true });
      }
    }
    return pr;
  }
  function obalPrvku(pr) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of pr) {
      if (e.t === 'k') { b[0] = Math.min(b[0], e.x - e.r); b[1] = Math.min(b[1], e.y - e.r); b[2] = Math.max(b[2], e.x + e.r); b[3] = Math.max(b[3], e.y + e.r); }
      else if (e.b) for (const [x, y] of e.b) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    }
    return b;
  }
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8 + 0.8)} ${n3(s * 5 + 0.5)}"` : d === 'o' ? ' stroke-dasharray="5 1 0.8 1"' : '');
  /** SVG výkresu všech dílů vedle sebe (1 mm = 1 jednotka), popisek pod každým dílem. */
  function svgVykres(model, p, meta = {}) {
    const Z = K.zub(p), bloky = [];
    let x = 0, y = 0, radek = 0;
    const sirka = Math.max(260, ...model.dily.map(d => { const b = obalPrvku(prvkyDilu(d, Z)); return b[2] - b[0] + 10; }));
    for (const d of model.dily) {
      const pr = prvkyDilu(d, Z), b = obalPrvku(pr), w = b[2] - b[0], h = b[3] - b[1] + 12;
      if (x > 0 && x + w > sirka) { x = 0; y += radek + 8; radek = 0; }
      bloky.push({ pr, dx: x - b[0], dy: y - b[1], d, w, h, b }); x += w + 10; radek = Math.max(radek, h);
    }
    const W = sirka + 20, H = y + radek + 30;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${n3(W)}mm" height="${n3(H)}mm" viewBox="-10 -18 ${n3(W)} ${n3(H)}" font-family="Liberation Sans, Arial, sans-serif"><rect x="-10" y="-18" width="${n3(W)}" height="${n3(H)}" fill="#fff"/>`;
    s += `<text x="0" y="-10" font-size="5" fill="#000">${esc(p.nazev || 'Spirograf')} – díly 1 : 1</text><text x="0" y="-4.5" font-size="2.8" fill="#000">${esc(`modul ${fmt(Z.m, 2)} mm · ${K.NAZVY.profil[Z.profil]} · vůle ${fmt(Z.b, 2)} mm · ${meta.datum || ''} · čerchovaně roztečná kružnice, čárkovaně horní okraj otvoru`)}</text>`;
    for (const bl of bloky) {
      s += `<g transform="translate(${n3(bl.dx)} ${n3(bl.dy)})">`;
      for (const e of bl.pr) {
        if (e.t === 'k') s += `<circle cx="${n3(e.x)}" cy="${n3(e.y)}" r="${n3(e.r)}" fill="none" stroke="#000" stroke-width="${n3(e.s)}"${dash(e.d, e.s)}/>`;
        else s += `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" fill="none" stroke="#000" stroke-width="${n3(e.s)}"${dash(e.d, e.s)}/>`;
      }
      s += `<text x="${n3((bl.b[0] + bl.b[2]) / 2)}" y="${n3(bl.b[3] + 6)}" font-size="3.5" text-anchor="middle" fill="#000">${esc(bl.d.nazev)}</text></g>`;
    }
    return s + '</svg>';
  }
  /** PDF výkresu: každý díl na vlastní stránce 1 : 1 (A4, větší A3; co se nevejde, zmenší). */
  function pdfVykres(jsPDF, model, p, vol = {}) {
    const Z = K.zub(p);
    let doc = null, uni = false;
    for (const d of model.dily) {
      const pr = prvkyDilu(d, Z), b = obalPrvku(pr), w = b[2] - b[0], h = b[3] - b[1];
      const a3 = w > 190 || h > 260, fw = a3 ? 297 : 210, fh = a3 ? 420 : 297;
      const m = Math.min(1, (fw - 20) / w, (fh - 40) / h);
      if (!doc) { doc = new jsPDF({ unit: 'mm', format: a3 ? 'a3' : 'a4', orientation: 'p' }); uni = pismoPdf(doc, vol.pismo); doc.setProperties({ title: vol.nazev || 'Spirograf – výkres', creator: 'Spirograf – kolečka' }); }
      else doc.addPage(a3 ? 'a3' : 'a4', 'p');
      const T = s => (uni ? s : bezDiakritiky(s)), ox = fw / 2 - (b[0] + b[2]) / 2 * m, oy = 25 + (fh - 40) / 2 - (b[1] + b[3]) / 2 * m;
      doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
      for (const e of pr) {
        doc.setLineWidth(e.s);
        if (e.d === 'c') doc.setLineDashPattern([e.s * 8 + 0.8, e.s * 5 + 0.5], 0); else if (e.d === 'o') doc.setLineDashPattern([5, 1, 0.8, 1], 0);
        if (e.t === 'k') doc.circle(ox + e.x * m, oy + e.y * m, e.r * m, 'S');
        else { const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([(e.b[i][0] - e.b[i - 1][0]) * m, (e.b[i][1] - e.b[i - 1][1]) * m]); doc.lines(seg, ox + e.b[0][0] * m, oy + e.b[0][1] * m, [1, 1], 'S', !!e.z); }
        if (e.d) doc.setLineDashPattern([], 0);
      }
      doc.setFontSize(12); doc.text(T(`${vol.nazev || 'Spirograf'} – ${d.nazev}`), 10, 10);
      doc.setFontSize(8);
      doc.text(T(`${m === 1 ? 'Měřítko 1 : 1 (tisk bez přizpůsobení stránce)' : `Zmenšeno ${fmt(m * 100, 0)} %`} · modul ${fmt(Z.m, 2)} mm · vůle ${fmt(Z.b, 2)} mm · ${vol.datum || ''}`), 10, 15);
      doc.text(T('Čerchovaně roztečná kružnice, čárkovaně horní okraj otvoru pro hrot. Kontrola: položte vytištěný díl na výkres.'), 10, 19);
      if (m === 1) { doc.setLineWidth(0.3); doc.line(10, fh - 10, 60, fh - 10); doc.line(10, fh - 11.5, 10, fh - 8.5); doc.line(60, fh - 11.5, 60, fh - 8.5); doc.text(T('= 50 mm (kontrola měřítka)'), 62, fh - 9); }
    }
    return doc;
  }

  const API = { krivka, priprav, poloha, body, obrysPevneho, obrysKolecka, obrysStadionu, svg, pdf, prorid, svgVykres, pdfVykres, prvkyDilu };
  if (uzel) module.exports = API; else window.SPK_OBR = API;
})();
