/* Lakovací podpěry – výkres rozmístění podpěr pod dílem (SVG náhled, SVG 1 : 1, PDF s kótami + rohová šablona 1 : 1 přes jsPDF)
   a rozměrový list dílů pro druhy bez desky. Kreslí se z mezivrstvy prvků (čáry, kružnice, texty v mm), aby SVG i PDF byly stejné.
   Bez DOM, běží i v node. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.LAKP;
  const fmt = K.fmt;
  const n3 = x => String(Math.round(x * 1000) / 1000);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** Půdorysná stopa podpěry (Ø) a popis podle druhu. */
  function patka(p) {
    if (p.druh === 'stoh') return p.stoh.D + 2 * p.stoh.lem;
    if (p.druh === 'hrot') return Math.max(p.podstava.D, p.hrot.D);
    if (p.druh === 'oboustranne') return p.oboustranne.D;
    if (p.druh === 'listy') return p.listy.typ === 'v' ? p.listy.delka : p.listy.tl;
    if (p.druh === 'hreben') return p.hreben.sirka;
    return 20;
  }

  /** Prvky výkresu rozmístění v mm (y dolů, počátek levý horní roh listu). → {W, H, prvky, roh: {x, y} (levý dolní roh dílu)} */
  function prvkyRozmisteni(p, o, vol = {}) {
    const roz = o.roz, D = o.deska, L = D.L, B = D.B, pr = [];
    const ts = vol.mm ? 1 : Math.max(1, Math.max(L, B) / 170);      // náhled / zmenšený výkres: větší písmo a odsazení kót
    const okrajL = 32 * ts, okrajD = 30 * ts, okrajH = (vol.bezHlavicky ? 8 : 26) * ts, okrajP = 12 * ts;
    const W = L + okrajL + okrajP, H = B + okrajH + okrajD;
    const X = x => okrajL + x, Y = y => okrajH + (B - y);
    const cara = (x1, y1, x2, y2, s = 0.25, c = '#000', d) => pr.push({ t: 'l', x1, y1, x2, y2, s: s * ts, c, d });
    const text = (x, y, s, v = 2.6, kotva = 'middle', rot = 0, c = '#000') => pr.push({ t: 't', x, y, s, v: v * ts, kotva, rot, c });
    const kruh = (x, y, r, s = 0.25, c = '#000', d, vypln) => pr.push({ t: 'c', x, y, r, s: s * ts, c, d, vypln });
    const obd = (x, y, w, h, s, c, vypln) => pr.push({ t: 'r', x, y, w, h, s: s * ts, c, vypln });
    const u = ts;
    obd(X(0), Y(B), L, B, 0.5, '#000', '#f3ede2');
    // osy dílu
    cara(X(L / 2), Y(B) - 4 * u, X(L / 2), Y(0) + 4 * u, 0.18, '#6b7280', 'o');
    cara(X(0) - 4 * u, Y(B / 2), X(L) + 4 * u, Y(B / 2), 0.18, '#6b7280', 'o');
    const pk = patka(p);
    if (roz.typ === 'osa') {
      for (const x of roz.xs) {
        obd(X(x - pk / 2), Y(B) - 3 * u, pk, B + 6 * u, 0.3, '#1d4ed8', 'rgba(29,78,216,0.12)');
        cara(X(x), Y(B) - 5 * u, X(x), Y(0) + 5 * u, 0.35, '#1d4ed8');
      }
    } else {
      for (const b of roz.body) {
        kruh(X(b.x), Y(b.y), pk / 2, 0.25, '#1d4ed8', 'c', 'rgba(29,78,216,0.08)');
        cara(X(b.x) - 4 * u, Y(b.y), X(b.x) + 4 * u, Y(b.y), 0.35, '#b91c1c');
        cara(X(b.x), Y(b.y) - 4 * u, X(b.x), Y(b.y) + 4 * u, 0.35, '#b91c1c');
        if (vol.sily !== false && roz.body.length <= 40) text(X(b.x) + 2 * u, Y(b.y) - 2.2 * u, `${fmt(b.F, 1)} N`, 2.2, 'start', 0, '#1d4ed8');
      }
    }
    // řetězové kóty vodorovně (pod dílem) a svisle (vlevo)
    const xs = [...new Set((roz.typ === 'osa' ? roz.xs : roz.body.map(b => b.x)).map(x => Math.round(x * 10) / 10))].sort((a, b) => a - b);
    const ys = roz.typ === 'osa' ? [] : [...new Set(roz.body.map(b => Math.round(b.y * 10) / 10))].sort((a, b) => a - b);
    const kotaV = (a, b, y, popis) => {
      if (b - a < 0.05) return;
      cara(X(a), y, X(b), y, 0.2); cara(X(a), y - 1.6 * u, X(a), y + 1.6 * u, 0.2); cara(X(b), y - 1.6 * u, X(b), y + 1.6 * u, 0.2);
      text((X(a) + X(b)) / 2, y - u, popis || fmt(b - a, 1), 2.4);
    };
    const kotaS = (a, b, x, popis) => {
      if (b - a < 0.05) return;
      cara(x, Y(a), x, Y(b), 0.2); cara(x - 1.6 * u, Y(a), x + 1.6 * u, Y(a), 0.2); cara(x - 1.6 * u, Y(b), x + 1.6 * u, Y(b), 0.2);
      text(x - u, (Y(a) + Y(b)) / 2, popis || fmt(b - a, 1), 2.4, 'middle', -90);
    };
    const yK1 = Y(0) + 9 * u, yK2 = Y(0) + 17 * u;
    const retez = [0].concat(xs, [L]);
    for (let i = 1; i < retez.length; i++) kotaV(retez[i - 1], retez[i], yK1);
    kotaV(0, L, yK2, `${fmt(L, 1)} mm`);
    for (const x of xs) cara(X(x), Y(0) + u, X(x), yK1 + 1.6 * u, 0.12, '#6b7280');
    const xK1 = X(0) - 9 * u, xK2 = X(0) - 17 * u;
    if (ys.length) {
      const r2 = [0].concat(ys, [B]);
      for (let i = 1; i < r2.length; i++) kotaS(r2[i - 1], r2[i], xK1);
      for (const y of ys) cara(X(0) - u, Y(y), xK1 - 1.6 * u, Y(y), 0.12, '#6b7280');
    }
    kotaS(0, B, xK2, `${fmt(B, 1)} mm`);
    if (!vol.bezHlavicky) {
      text(okrajL, 8 * u, vol.nazev || 'Rozmístění podpěr', 4.2, 'start');
      text(okrajL, 14 * u, `${D.nazev} ${fmt(L, 0)} × ${fmt(B, 0)} × ${fmt(D.t, 1)} mm · ${fmt(D.m, 2)} kg · ${roz.body.length} ${roz.typ === 'osa' ? 'podpěry (lišty)' : 'podpěr'} · nejvíc ${fmt(roz.rozbor.Fmax, 1)} N na podpěru · průhyb ≈ ${fmt(roz.rozbor.wMax, 3)} mm (orientačně)`, 2.4, 'start');
      text(okrajL, 19 * u, `Kóty v mm od levého dolního rohu dílu (rub nahoru). Křížek = hrot, čárkovaně = stopa podpěry Ø ${fmt(pk, 0)}.${vol.datum ? ' · ' + vol.datum : ''}`, 2.2, 'start', 0, '#374151');
    }
    // měřítko 50 mm
    const ym = H - 4 * u, n0 = pr.length;
    cara(okrajL, ym, okrajL + 50, ym, 0.3); cara(okrajL, ym - 1.5 * u, okrajL, ym + 1.5 * u, 0.3); cara(okrajL + 50, ym - 1.5 * u, okrajL + 50, ym + 1.5 * u, 0.3);
    text(okrajL + 50 + 2 * u, ym + 0.9 * u, vol.mm ? '50 mm – kontrola měřítka' : '50 mm', 2.2, 'start');
    for (let i = n0; i < pr.length; i++) pr[i].meritko = true;
    return { W, H, prvky: pr, roh: { x: X(0), y: Y(0) } };
  }

  /** Rozměrový list dílů (druhy bez desky): řádky textu. */
  function radkyRozmeru(p, model) {
    const r = [`${K.NAZVY.druh[p.druh]} – rozměry dílů (mm)`];
    for (const d of model.dily) {
      const b = K.obal(d.poz);
      r.push(`${d.nazev}: ${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)} · ${d.ks} ks${d.otocit ? ' · tiskne se horní plochou dolů' : ''}`);
    }
    const o = model.o;
    if (p.druh === 'talir') {
      const g = o.talir;
      r.push(`Čep Ø ${fmt(g.cep, 2)}, kapsa ${p.talir.typ === 'lozisko' ? 'ložiska' : 'čepu'} Ø ${fmt(g.kapsa, 2)}, náboj Ø ${fmt(g.naboj, 1)} × ${fmt(g.nabojH, 1)}, výška stojánku ${fmt(g.vyska, 1)}`);
    }
    if (p.druh === 'figurka') {
      const f = p.figurka;
      r.push(`Rukojeť Ø ${fmt(f.D)} × ${fmt(f.vyska)}, hlava Ø ${fmt(Math.max(f.D, f.hlavaD))}` + (f.horni === 'magnet' ? `, kapsa na magnet Ø ${fmt(f.magnetD + f.vule, 2)} × ${fmt(f.magnetH + 0.1, 1)}` : f.horni === 'kolik' ? `, kolík Ø ${fmt(f.kolikD, 1)} × ${fmt(f.kolikL, 1)}` : f.horni === 'matice' ? `, matice ${f.matice}` : ''));
      if (f.stojan) r.push(`Stojan: otvory Ø ${fmt(f.D + 0.8, 1)} hloubky ${fmt(f.hloubka)}`);
    }
    if (p.druh === 'hacek') {
      const g = o.hacek;
      r.push(p.hacek.tvar === 'S' ? `Horní oblouk vnitřní Ø ${fmt(p.hacek.horni)}, dolní Ø ${fmt(p.hacek.dolni)}, průřez ${fmt(p.hacek.sirka)} × ${fmt(p.hacek.tl)}`
        : `Kolík přes rohy Ø ${fmt(2 * g.rp, 2)} (otvor Ø ${fmt(g.otvor.D, 1)} − vůle ${fmt(p.hacek.vule, 2)}), délka ${fmt(g.hloubka, 1)}; horní oblouk Ø ${fmt(p.hacek.horni)}`);
    }
    if (p.druh === 'kalibrace') r.push(`Hroty zleva: r ${o.spicky.seznam.map(x => fmt(x, 2)).join(' · ')} mm, Ø kužele ${fmt(p.kalibrace.D)}, výška ${fmt(p.kalibrace.vyska)}`);
    return r;
  }

  /* ---------- SVG ---------- */
  const vyplnSvg = c => {
    const r = /rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/.exec(c || '');
    if (!r) return ` fill="${c || 'none'}"`;
    return ` fill="#${[r[1], r[2], r[3]].map(x => Number(x).toString(16).padStart(2, '0')).join('')}" fill-opacity="${r[4]}"`;
  };
  function dashSvg(d, s) { return d === 'c' ? ` stroke-dasharray="${n3(s * 8 + 1)} ${n3(s * 5 + 0.6)}"` : d === 'o' ? ` stroke-dasharray="5 1 0.8 1"` : ''; }
  function svgZPrvku(R, vol = {}) {
    const { W, H, prvky } = R;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n3(W)} ${n3(H)}"${vol.mm ? ` width="${n3(W)}mm" height="${n3(H)}mm"` : ''} font-family="Liberation Sans, Arial, sans-serif">`;
    s += `<rect x="0" y="0" width="${n3(W)}" height="${n3(H)}" fill="#fff"/>`;
    for (const e of prvky) {
      if (e.t === 'l') s += `<line x1="${n3(e.x1)}" y1="${n3(e.y1)}" x2="${n3(e.x2)}" y2="${n3(e.y2)}" stroke="${e.c}" stroke-width="${n3(e.s)}"${dashSvg(e.d, e.s)}/>`;
      else if (e.t === 'c') s += `<circle cx="${n3(e.x)}" cy="${n3(e.y)}" r="${n3(e.r)}"${vyplnSvg(e.vypln)} stroke="${e.c}" stroke-width="${n3(e.s)}"${dashSvg(e.d, e.s)}/>`;
      else if (e.t === 'r') s += `<rect x="${n3(e.x)}" y="${n3(e.y)}" width="${n3(e.w)}" height="${n3(e.h)}"${vyplnSvg(e.vypln)} stroke="${e.c}" stroke-width="${n3(e.s)}"/>`;
      else if (e.t === 't') s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.v)}" text-anchor="${e.kotva}" fill="${e.c}"${e.rot ? ` transform="rotate(${e.rot} ${n3(e.x)} ${n3(e.y)})"` : ''}>${esc(e.s)}</text>`;
    }
    return s + '</svg>';
  }
  /** SVG výkresu: rozmístění, nebo rozměrový list. vol.mm = skutečná velikost (1 : 1). */
  function svgVykres(p, model, vol = {}) {
    const o = model.o;
    if (o.roz) return svgZPrvku(prvkyRozmisteni(p, o, vol), vol);
    const r = radkyRozmeru(p, model), W = 190, H = 16 + 7 * r.length;
    const pr = r.map((t, i) => ({ t: 't', x: 8, y: 12 + 7 * i, s: t, v: i ? 3.2 : 4.2, kotva: 'start', rot: 0, c: '#000' }));
    return svgZPrvku({ W, H, prvky: pr }, vol);
  }

  /* ---------- PDF ---------- */
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/·/g, '-').replace(/≈/g, '~');
  function pismoPdf(doc, pismo) {
    if (!pismo) { doc.setFont('helvetica', 'normal'); return false; }
    try { doc.addFileToVFS('LiberationSans-Regular.ttf', pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); return true; } catch (e) { doc.setFont('helvetica', 'normal'); return false; }
  }
  const hex = c => {
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4), 16)];
    const r = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(c || '');
    if (r) { const a = r[4] === undefined ? 1 : Number(r[4]); return [0, 1, 2].map(i => Math.round(255 - (255 - Number(r[i + 1])) * a)); }
    return [0, 0, 0];
  };
  /** Vykreslí prvky do PDF: měřítko k, posun (ox, oy). */
  function kresliPdf(doc, prvky, k, ox, oy, T) {
    for (const e of prvky) {
      if (e.t === 't') {
        doc.setTextColor(...hex(e.c)); doc.setFontSize(Math.max(5, e.v * k * 2.835));
        const x = ox + e.x * k, y = oy + e.y * k;
        doc.text(T(e.s), x, y, { align: e.kotva === 'middle' ? 'center' : e.kotva === 'end' ? 'right' : 'left', angle: e.rot ? -e.rot : 0 });
        continue;
      }
      doc.setDrawColor(...hex(e.c)); doc.setLineWidth(Math.max(0.08, e.s * k));
      if (e.d === 'c') doc.setLineDashPattern([e.s * 8 + 1, e.s * 5 + 0.6], 0); else if (e.d === 'o') doc.setLineDashPattern([5, 1, 0.8, 1], 0);
      if (e.t === 'l') doc.line(ox + e.x1 * k, oy + e.y1 * k, ox + e.x2 * k, oy + e.y2 * k);
      else if (e.t === 'c') { if (e.vypln) { doc.setFillColor(...hex(e.vypln)); doc.circle(ox + e.x * k, oy + e.y * k, e.r * k, 'FD'); } else doc.circle(ox + e.x * k, oy + e.y * k, e.r * k, 'S'); }
      else if (e.t === 'r') { if (e.vypln) { doc.setFillColor(...hex(e.vypln)); doc.rect(ox + e.x * k, oy + e.y * k, e.w * k, e.h * k, 'FD'); } else doc.rect(ox + e.x * k, oy + e.y * k, e.w * k, e.h * k, 'S'); }
      if (e.d) doc.setLineDashPattern([], 0);
    }
  }
  /** PDF: strana 1 = výkres s kótami (A4 na šířku, zmenšený), strana 2 = rohová šablona 1 : 1 (A4), když se podpěry u rohu vejdou. */
  function pdfVykres(jsPDF, p, model, vol = {}) {
    const o = model.o;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    const uni = pismoPdf(doc, vol.pismo), T = s => (uni ? s : bezDiakritiky(s));
    doc.setProperties({ title: vol.nazev || 'Lakovací podpěry – rozmístění', creator: 'Lakovací podpěry – generátor' });
    if (!o.roz) {
      const r = radkyRozmeru(p, model);
      doc.setFontSize(14); doc.text(T(vol.nazev || 'Lakovací podpěry'), 12, 14);
      doc.setFontSize(10); r.forEach((t, i) => doc.text(T(t), 12, 24 + 7 * i, { maxWidth: 270 }));
      return doc;
    }
    const R = prvkyRozmisteni(p, o, vol);
    const k = Math.min(1, (297 - 16) / R.W, (210 - 16) / R.H);
    kresliPdf(doc, R.prvky.filter(e => k === 1 || !e.meritko), k, 8, 8, T);
    doc.setTextColor(0, 0, 0); doc.setFontSize(8);
    doc.text(T(k < 1 ? `Zmenšeno ${fmt(k * 100, 0)} % – kóty platí v mm. Šablona 1 : 1 je na další straně.` : 'Měřítko 1 : 1 (tisk bez přizpůsobení stránce).'), 8, 205);
    // rohová šablona 1 : 1: levý dolní roh dílu, podpěry do 180 × 250 mm od rohu (platí pro všechny čtyři rohy – rozmístění je souměrné)
    const roz = o.roz, maxX = 175, maxY = 225;
    const body = roz.typ === 'osa' ? roz.xs.map(x => ({ x, y: Math.min(roz.D.B / 2, 30) })) : roz.body;
    const blizko = body.filter(b => b.x <= maxX && b.y <= maxY);
    const ctvrtina = body.filter(b => b.x <= roz.D.L / 2 + 0.01 && b.y <= roz.D.B / 2 + 0.01);
    if (blizko.length && roz.typ !== 'body') {
      doc.addPage('a4', 'p');
      const ox = 22, oy = 280, X = x => ox + x, Y = y => oy - y, pk = patka(p);
      doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.8);
      doc.line(X(0), Y(0), X(Math.min(roz.D.L, maxX + 8)), Y(0));
      doc.line(X(0), Y(0), X(0), Y(Math.min(roz.D.B, maxY + 8)));
      doc.setFontSize(9); doc.setTextColor(0, 0, 0);
      doc.text(T('hrana dílu'), X(40), Y(0) + 5); doc.text(T('hrana dílu'), X(0) - 3, Y(40), { angle: 90 });
      for (const b of blizko) {
        doc.setDrawColor(29, 78, 216); doc.setLineWidth(0.25); doc.setLineDashPattern([2, 1.2], 0);
        if (roz.typ === 'osa') doc.rect(X(b.x - pk / 2), Y(Math.min(roz.D.B, maxY)), pk, Math.min(roz.D.B, maxY)); else doc.circle(X(b.x), Y(b.y), pk / 2, 'S');
        doc.setLineDashPattern([], 0);
        doc.setDrawColor(185, 28, 28); doc.setLineWidth(0.35);
        doc.line(X(b.x) - 5, Y(b.y), X(b.x) + 5, Y(b.y)); doc.line(X(b.x), Y(b.y) - 5, X(b.x), Y(b.y) + 5);
        doc.setFontSize(8); doc.setTextColor(29, 78, 216);
        doc.text(T(roz.typ === 'osa' ? `x ${fmt(b.x, 1)}` : `x ${fmt(b.x, 1)} · y ${fmt(b.y, 1)}`), X(b.x) + 2, Y(b.y) - 2);
      }
      doc.setTextColor(0, 0, 0); doc.setFontSize(13);
      doc.text(T(`${vol.nazev || 'Lakovací podpěry'} – rohová šablona 1 : 1`), 12, 14);
      doc.setFontSize(9);
      doc.text(T('Tiskněte bez přizpůsobení stránce (100 %). Přiložte tlustou čarou k rohu dílu a propíchněte středy křížků. '
        + 'Rozmístění je souměrné – šablona platí pro všechny čtyři rohy (otočte ji nebo převraťte).'), 12, 20, { maxWidth: 186 });
      if (blizko.length < ctvrtina.length) doc.text(T(`Podpěry dál od rohu (${ctvrtina.length - blizko.length} v každé čtvrtině) rozměřte podle kót na první straně.`), 12, 30, { maxWidth: 186 });
      doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.3);
      doc.line(120, 290, 170, 290); doc.line(120, 288.5, 120, 291.5); doc.line(170, 288.5, 170, 291.5);
      doc.setFontSize(8); doc.text(T('50 mm – kontrola měřítka'), 172, 291);
    }
    return doc;
  }

  const API = { patka, prvkyRozmisteni, radkyRozmeru, svgVykres, pdfVykres, bezDiakritiky };
  if (uzel) module.exports = API; else window.LAKP_VYKRES = API;
})();
