/* ============================================================
   stopy_zvirat/listy.js – tiskové archy A4 v mm (přes papir2d/vystup.js): kresby stop 1:1
   karta(druh, o) | prehled(druhy, o) | porovnani(druhy, noha) | zaznam()  → [arch]
   o = {pasparky}   Kresba je vždy ve skutečné velikosti, na každém archu je kontrolní úsečka 50 mm.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const D = uzel ? require('./druhy.js') : window.STOPY_DRUHY, J = uzel ? require('./jadro.js') : window.STOPY_JADRO, K = uzel ? require('./kresby.js') : window.STOPY_KRESBY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const tr = s => (!uzel && typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const SEDA = '#666666', KR = 12, W = 210, H = 297;
  const BARVA = { mozol: '#4a4038', sparek: '#4a4038', plocha: '#6d6258', prst: '#4a4038', patka: '#2c2520', drap: '#1d1814', pasparek: '#85796c', blana: '#d3cbc0', srst: '#c9c1b6' };
  const PORADI = { srst: 0, blana: 1, plocha: 2, pasparek: 3, sparek: 3, mozol: 4, prst: 4, patka: 5, drap: 6 };
  // šířky znaků Liberation Sans (díly z 1000), stačí na zalomení
  const sirka = (t, v) => { let s = 0; for (const c of t) s += /[ .,;:'|!il íj]/.test(c) ? 0.28 : /[mwMW%–—]/.test(c) ? 0.86 : /[A-ZÁ-Ž]/.test(c) ? 0.7 : /[frt()\-]/.test(c) ? 0.36 : 0.55; return s * v; };
  /** Zalomí přeložený text do šířky; vrací {prvky, y pod textem}. */
  function odstavec(x, y, t, w, vel = 3.2, o = {}) {
    const R = [], V = []; let r = '';
    for (const s of tr(t).split(/\s+/)) { if (r && sirka(r + ' ' + s, vel) > w) { V.push(r); r = s; } else r = r ? r + ' ' + s : s; }
    if (r) V.push(r);
    V.forEach((q, i) => R.push(P.text(x, y + i * vel * 1.32, q, vel, Object.assign({ uziv: true }, o))));
    return { prvky: R, y: y + V.length * vel * 1.32 };
  }
  /** Prvky stopy se středem v (x, y). */
  function otisk(st, x, y) {
    return st.prvky.slice().sort((a, b) => PORADI[a.typ] - PORADI[b.typ]).map(p => P.tisk(P.lomena(p.body.map(([a, b]) => [a + x, b + y]), true), { vypln: BARVA[p.typ], sila: 0 }));
  }
  /** Pravítko od (x, y) délky l mm, vodorovné nebo svislé, čísla v cm. */
  function pravitko(x, y, l, svisle, vel = 2.4) {
    const c = [], T = []; l = Math.ceil(l / 5) * 5;
    for (let i = 0; i <= l; i++) { const d = i % 10 === 0 ? 4 : i % 5 === 0 ? 2.8 : 1.6; c.push(...(svisle ? P.usecka(x, y + i, x - d, y + i) : P.usecka(x + i, y, x + i, y + d))); if (i % 10 === 0) T.push(svisle ? P.text(x - 4.6, y + i + 0.9, String(i / 10), vel, { kotva: 'end', uziv: true, barva: SEDA }) : P.text(x + i, y + 6.6, String(i / 10), vel, { kotva: 'middle', uziv: true, barva: SEDA })); }
    c.push(...(svisle ? P.usecka(x, y, x, y + l) : P.usecka(x, y, x + l, y)));
    return [P.tisk(c, { sila: 0.15, barva: '#333333' }), ...T];
  }
  const cm = J.rozsah;
  const miry = (d, n) => { const q = d[n]; return q ? `${tr('délka')} ${cm(q.l)} cm` + (q.s ? `, ${tr('šířka')} ${cm(q.s)} cm` : '') : tr('rozměry zdroje neuvádějí, kresba podle poměrů'); };
  const nohaText = (d, n) => d.z || d.kresba.z ? (n === 'p' ? 'Přední levá' : 'Zadní levá') : d.tvar === 'ptak' ? 'Levá noha' : 'Levá stopa';
  const zdroje = Z => [...new Set(Z)].map(z => tr(D.ZDROJE[z][0]));
  function pata(a, str) { a.prvky.push(...P.meritko(KR, H - 10), P.text(W - KR, H - 9, str, 2.6, { kotva: 'end', barva: SEDA })); }
  const novy = nazev => P.arch('A4', false, nazev);

  function karta(d, o = {}) {
    const A = [], nohy = d.kresba.z ? ['p', 'z'] : ['p'], ST = nohy.map(n => K.stopa(d, n, 'L', { pasparky: d.paspark || o.pasparky ? undefined : false }));
    let a = novy(d.nazev), y = 20; A.push(a);
    a.prvky.push(P.text(KR, y, d.nazev, 8, { tucne: true }), P.text(KR, y + 6.5, d.lat, 4, { uziv: true, barva: SEDA }), P.text(W - KR, y, 'skutečná velikost 1:1', 3.4, { kotva: 'end', barva: SEDA }));
    y += 14;
    // kresby: vedle sebe, když se vejdou, jinak každá na svůj řádek nebo arch
    let x = KR + 12, radek = 0; const konec = H - 18;
    ST.forEach((st, i) => {
      const b = st.obal, w = b.w + 17, h = b.h + 24;
      if (x + b.w + 3 > W - KR && x > KR + 12) { y += radek; x = KR + 12; radek = 0; }
      if (y + h > konec) { a = novy(d.nazev); A.push(a); y = 16; x = KR + 12; radek = 0; }
      const vysoka = b.h > 235; if (vysoka) y = 5;   // zadní stopa medvěda zabere celý arch
      const cx = x - b.x, cy = y + (vysoka ? 0 : 6) - b.y;
      a.prvky.push(P.text(x, y + (vysoka ? 8 : 1), nohaText(d, nohy[i]), 3.8, { tucne: true }), ...otisk(st, cx, cy));
      const M = st.mira, mx = cx + M.x, my = cy + M.y, dole = cy + Math.max(M.y + M.h, b.y + b.h) + 3;
      a.prvky.push(...pravitko(x - 2.5, my, M.h, true), ...(vysoka ? [] : pravitko(mx, dole, M.w, false)));
      a.prvky.push(P.pomoc([...P.usecka(x - 2.5, my, mx + M.w / 2, my), ...P.usecka(x - 2.5, my + M.h, mx + M.w / 2, my + M.h)], { carka: '1 1' }));
      if (vysoka) { a.prvky.push(...odstavec(W - KR - 40, H - 36, miry(d, nohy[i]), 40, 3, { barva: '#333333' }).prvky); x += w; radek = h + 60; return; }
      const u = odstavec(x, dole + 11, miry(d, nohy[i]), Math.max(b.w + 8, 50), 3, { barva: '#333333' }); a.prvky.push(...u.prvky);
      x += Math.max(w, 64); radek = Math.max(radek, u.y - y + 5);
    });
    y += radek;
    const text = (t, vel = 3.3, od = KR, op = {}) => { const m = odstavec(od, y, t, W - KR - od, vel, op); if (m.y > (op.dno || konec)) { a = novy(d.nazev); A.push(a); y = 18; return text(t, vel, od, op); } if (op.bod) a.prvky.push(P.text(KR, y, '•', vel, { uziv: true })); a.prvky.push(...m.prvky); y = m.y; };
    const nadpis = (t, misto = 14) => { if (y > konec - misto) { a = novy(d.nazev); A.push(a); y = 18; } y += 4; a.prvky.push(P.text(KR, y, t, 3.8, { tucne: true })); y += 5; };
    if (d.krok) text(`${tr(d.krok.typ === 'skok' ? 'Délka skoku' : 'Délka kroku')}: ${cm(d.krok.cm)} cm` + (d.krok.nejasne ? ` (${tr('zdroj neuvádí, jak ji měřil')})` : '') + (d.rozkrok ? `; ${tr('rozkrok')} ${cm(d.rozkrok.cm)} cm` : ''));
    // stopní dráha zmenšeně
    const t = J.draha(d, null, { cyklu: 2 }), dl = t.s1 - t.s0, m = Math.min((W - 2 * KR) / dl, 28 / (2 * t.t)), hh = 2 * t.t * m;
    nadpis('Stopní dráha', hh + 20); if (y + hh + 8 > konec) { a = novy(d.nazev); A.push(a); y = 18; }
    text(`${tr(J.DRAHY[t.typ])}: ${tr(J.DRAHY_VYSVETLENI[t.typ])}`, 3); y += 1;
    const cy = y + hh / 2, V = { p: K.stopa(d, 'p', 'L', { pasparky: !!d.paspark }), z: d.kresba.z ? K.stopa(d, 'z', 'L', { pasparky: !!d.paspark }) : null };
    if (t.ocasSirka) a.prvky.push(P.tisk(P.lomena(t.ocas.map(([s, q]) => [KR + (s - t.s0) * m, cy + q * m])), { sila: t.ocasSirka * m, barva: '#ddd8d0' }));
    for (const q of t.stopy) { const st = V[q.noha] || V.p, zr = q.strana === 'P' ? -1 : 1, u = (90 + q.uhel) * Math.PI / 180, co = Math.cos(u), si = Math.sin(u); for (const p of st.prvky) { if (p.typ === 'srst' && !p.merit) continue; a.prvky.push(P.tisk(P.lomena(p.body.map(([bx, by]) => { const X = bx * zr * m, Y = by * m; return [KR + (q.s - t.s0) * m + X * co - Y * si, cy + q.t * m + X * si + Y * co]; }), true), { vypln: BARVA[p.typ], sila: 0 })); } }
    y += hh + 5; a.prvky.push(P.text(KR, y, `${tr('zmenšeno, délka úseku')} ${J.cislo(dl / 1000, 1)} m` + (t.zdroj ? '' : ` (${tr('rozestupy orientační')})`), 2.6, { uziv: true, barva: SEDA })); y += 2;
    nadpis('Podle čeho poznat'); for (const z of d.znaky) text(z, 3.3, KR + 4, { bod: true });
    nadpis('S čím se plete'); for (const [id, z] of d.zameny) text(tr(D.najdi(id).nazev) + ': ' + tr(z), 3.3, KR + 4, { bod: true });
    if (d.trus || d.stopy) { nadpis('Další znamení'); if (d.trus) text(tr('Trus:') + ' ' + tr(d.trus)); if (d.stopy) text(d.stopy); }
    y += 2; text(tr('Rozměry podle:') + ' ' + zdroje([].concat(d.p ? d.p.zd : [], d.z ? d.z.zd : [], d.krok ? d.krok.zd : [])).join('; '), 2.4, KR, { barva: SEDA, dno: H - 13 });
    A.forEach((b, i) => { if (A.length > 1) b.nazev = `${tr(d.nazev)} ${i + 1}/${A.length}`; pata(b, 'Stopy zvířat – terénní karta'); });
    return A;
  }

  /** Více druhů 1:1 za sebou v řádcích. */
  function prehled(druhy, o = {}) {
    const A = [], B = [];
    for (const d of druhy) for (const n of d.kresba.z ? ['p', 'z'] : ['p']) { const st = K.stopa(d, n, 'L', { pasparky: d.paspark || o.pasparky ? undefined : false }); B.push({ d, n, st, w: Math.max(st.obal.w, 26) + 8, h: st.obal.h + 16 }); }
    if (o.poVysce) B.sort((a, b) => b.h - a.h);
    let a = null, x = 0, y = 0, r = 0; const zacni = () => { a = novy(o.nazev || 'Přehled stop'); A.push(a); a.prvky.push(P.text(KR, 15, o.nazev || 'Přehled stop', 5.5, { tucne: true }), P.text(W - KR, 15, 'skutečná velikost 1:1', 3, { kotva: 'end', barva: SEDA })); x = KR; y = 22; r = 0; };
    zacni();
    for (const b of B) {
      if (x + b.w > W - KR && x > KR) { x = KR; y += r; r = 0; }
      const vysoka = b.st.obal.h > 235; if (vysoka ? a.prvky.length > 2 : y + b.h > H - 16 && (y > 22 || x > KR)) zacni();
      if (vysoka) { a.prvky = []; y = 5; }   // zadní stopa medvěda zabere celý arch, popisek jde vedle paty
      const cx = x + b.w / 2, o2 = b.st.obal; a.prvky.push(...otisk(b.st, cx - (o2.x + o2.w / 2), y - o2.y));
      const t = tr(b.d.nazev), v = Math.min(2.8, 2.8 * (b.w - 2) / sirka(t, 2.8)), k = b.d.kresba[b.n];
      if (vysoka) { a.prvky.push(P.text(W - KR, H - 34, t, 2.8, { kotva: 'end', uziv: true }), P.text(W - KR, H - 30, `${tr('zadní')} ${J.cislo(k[0])} × ${J.cislo(k[1])} cm`, 2.3, { kotva: 'end', uziv: true, barva: SEDA })); y = H; continue; }
      a.prvky.push(P.text(cx, y + o2.h + 4.5, t, v, { kotva: 'middle', uziv: true }), P.text(cx, y + o2.h + 8, `${b.d.kresba.z ? tr(b.n === 'p' ? 'přední' : 'zadní') + ' ' : ''}${J.cislo(k[0])} × ${J.cislo(k[1])} cm`, 2.3, { kotva: 'middle', uziv: true, barva: SEDA }));
      x += b.w; r = Math.max(r, b.h);
    }
    A.forEach(b => pata(b, 'Kreslena je levá noha, typická velikost'));
    return A;
  }
  /** Záznamový list a skládací úhelník s měřítkem k focení. */
  function zaznam() {
    const a = novy('Měřítko k focení'), x = KR + 6, y = 32, c = [], DL = 150, S = 100, s = 25;
    a.prvky.push(P.text(KR, 16, 'Měřítko k focení stop', 6, { tucne: true }), ...odstavec(KR, 22, 'Vystřihněte úhelník, podlepte ho kartonem a položte vedle stopy na stejnou úroveň. Foťte kolmo shora.', W - 2 * KR, 3.1).prvky);
    a.prvky.push(P.rez(P.lomena([[x, y], [x + DL + 5, y], [x + DL + 5, y + s], [x + s, y + s], [x + s, y + S + 5], [x, y + S + 5]], true)));
    for (let i = 0; i <= DL - s; i++) { const d = i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : 3; c.push(...P.usecka(x + s + i, y + s, x + s + i, y + s - d)); if (i % 10 === 0) a.prvky.push(P.text(x + s + i + (i ? 0 : 1.6), y + s - 8.4, String(i / 10), 3.4, { kotva: 'middle', uziv: true })); }
    for (let i = 0; i <= S - s; i++) { const d = i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : 3; c.push(...P.usecka(x + s, y + s + i, x + s - d, y + s + i)); if (i % 10 === 0 && i) a.prvky.push(P.text(x + s - 8.4, y + s + i + 1.2, String(i / 10), 3.4, { kotva: 'end', uziv: true })); }
    a.prvky.push(P.tisk(c, { sila: 0.2, barva: '#000000' }));
    for (let i = 0; i < 13; i++) if (i % 2 === 0) a.prvky.push(P.tisk(P.obdelnik(x + s + i * 10, y + 2, Math.min(10, DL - s - i * 10), 5), { vypln: '#000000', sila: 0 }));
    for (let i = 0; i < 7; i++) if (i % 2 === 0) a.prvky.push(P.tisk(P.obdelnik(x + 2, y + s + i * 10, 5, 10), { vypln: '#000000', sila: 0 }));
    const u = odstavec(x + s + 14, y + s + 12, 'Co změřit: délku od špičky prostředních prstů bez drápů po zadní okraj mozolu, největší šířku, krok mezi dvěma otisky téže nohy a rozkrok mezi řadami. Změřte aspoň tři stopy.', 100, 3.2); a.prvky.push(...u.prvky);
    const b = novy('Záznamový list'), S2 = ['Datum', 'Místo', 'Délka', 'Šířka', 'Krok', 'Prsty', 'Drápy', 'Poznámka'], w = [20, 40, 15, 15, 15, 13, 13, 55]; let xx = KR, yy = 26;
    b.prvky.push(P.text(KR, 16, 'Záznamový list', 6, { tucne: true }), P.text(W - KR, 16, 'míry v cm', 3, { kotva: 'end', barva: SEDA }));
    const vys = 24, radky = 9, cc = []; let X = KR; for (const [i, q] of w.entries()) { b.prvky.push(P.text(X + 1.5, yy + 4.4, S2[i], 3, { tucne: true })); cc.push(...P.usecka(X, yy, X, yy + 7 + vys * radky)); X += q; } cc.push(...P.usecka(X, yy, X, yy + 7 + vys * radky)); xx = X;
    for (let i = 0; i <= radky + 1; i++) { const q = i ? yy + 7 + (i - 1) * vys : yy; cc.push(...P.usecka(KR, q, xx, q)); } b.prvky.push(P.tisk(cc, { sila: 0.2 }));
    b.prvky.push(...odstavec(KR, yy + 7 + vys * radky + 6, 'Trusu ani mláďat se nedotýkejte, k norám nechoďte. V rezervacích zůstaňte na značených cestách.', W - 2 * KR, 3).prvky);
    pata(a, 'Stopy zvířat'); pata(b, 'Stopy zvířat'); return [a, b];
  }
  const API = { karta, prehled, zaznam, otisk, pravitko, odstavec, sirka };
  if (uzel) module.exports = API; else window.STOPY_LISTY = API;
})();
