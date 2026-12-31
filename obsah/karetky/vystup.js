/* karetky/vystup.js – listy k tisku a PDF (mm) přes papir2d/vystup.js: přehled, rozpis, návod, karetky 1 : 1 */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.KARETKY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const T0 = (s, p) => (p ? s.replace(/\{([\p{L}\d]+)\}/gu, (_, j) => p[j]) : s);
  const cis = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(!uzel && window.I18N && I18N.jazyk && I18N.jazyk !== 'cs' ? 'en' : 'cs', { maximumFractionDigits: d });
  /** Má na barvě být bílé písmo? Rozhoduje vyšší kontrast podle WCAG. */
  const tmava = b => { const [r, g, c] = [1, 3, 5].map(i => { const v = parseInt(b.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), j = r * 0.2126 + g * 0.7152 + c * 0.0722; return 1.05 / (j + 0.05) > (j + 0.05) / 0.0556; };
  /** Šířka textu v Liberation Sans/Arial přibližně (em). */
  const sirka = (t, vel) => [...t].reduce((a, z) => a + (/[ilj.,:;|!'·–\- ]/.test(z) ? 0.3 : /[mwMW]/.test(z) ? 0.85 : /[A-ZÁ-Ž]/.test(z) ? 0.68 : 0.55), 0) * vel;
  function zalom(t, vel, w) { const V = []; let r = ''; for (const s of String(t).split(' ')) { const q = r ? r + ' ' + s : s; if (sirka(q, vel) > w && r) { V.push(r); r = s; } else r = q; } if (r) V.push(r); return V; }
  /** Text zkrácený tak, aby se vešel do šířky w. */
  const doSirky = (t, vel, w) => { let s = String(t); if (sirka(s, vel) <= w) return s; while (s.length > 1 && sirka(s + '…', vel) > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  const TX = (x, y, t, vel, o) => P.text(x, y, t, vel, Object.assign({ uziv: true }, o));   // texty jsou už přeložené funkcí t

  /** Navlečení jako tabulka; vrací výšku. */
  function navleceni(A, pr, x, y, w, t) {
    const n = pr.n, W = pr.karty.length, naRadek = Math.min(W, Math.floor((w - 8) / 3.4)), bloku = Math.ceil(W / naRadek), b = Math.min(7.5, (w - 8) / Math.min(W, naRadek)), h = Math.min(6, Math.max(4, b)); let Y = y;
    for (let q = 0; q < bloku; q++) {
      const od = q * naRadek, po = Math.min(W, od + naRadek);
      for (let r = 0; r < n; r++) {
        const d = n - 1 - r; A.prvky.push(TX(x + 4, Y + r * h + h * 0.72, K.PISMENA[d], Math.min(4, h * 0.75), { kotva: 'middle', tucne: true }));
        for (let c = od; c < po; c++) { const v = pr.karty[c].d[d], X = x + 8 + (c - od) * b, ob = P.obdelnik(X, Y + r * h, b, h); A.prvky.push(P.tisk(ob, { vypln: v < 0 ? '#ffffff' : pr.paleta[v].b, barva: '#444444', sila: 0.15 })); if (b >= 3) A.prvky.push(TX(X + b / 2, Y + r * h + h * 0.7, v < 0 ? '×' : String(v + 1), Math.min(3, b * 0.62), { kotva: 'middle', barva: v >= 0 && tmava(pr.paleta[v].b) ? '#ffffff' : '#222222' })); }
      }
      for (let c = od; c < po; c++) { const X = x + 8 + (c - od + 0.5) * b; A.prvky.push(TX(X, Y + n * h + 3.4, pr.karty[c].s, Math.min(3.4, b * 0.8), { kotva: 'middle', tucne: true })); if (W < 30 || b > 4 || (c + 1) % 5 === 0 || c === od) A.prvky.push(TX(X, Y + n * h + 6.6, String(c + 1), Math.min(2.6, b * 0.62), { kotva: 'middle', barva: '#666666' })); }
      Y += n * h + 10;
    }
    return Y - y;
  }

  /** Jedna karetka; střed cx, cy. o = {velikost, dira, okraj, zaobleni, karta, cislo, paleta, t} */
  function karetka(n, cx, cy, o) {
    const t = o.t || T0, k = K.karetka(n, o), V = k.vrcholy, N = V.length, r = k.zaobleni, prv = [], c = [];
    V.forEach((v, i) => { const a = V[(i + N - 1) % N], b = V[(i + 1) % N], da = Math.hypot(a[0] - v[0], a[1] - v[1]), db = Math.hypot(b[0] - v[0], b[1] - v[1]), p = [v[0] + (a[0] - v[0]) * r / da, v[1] + (a[1] - v[1]) * r / da], q = [v[0] + (b[0] - v[0]) * r / db, v[1] + (b[1] - v[1]) * r / db], m = (A, B) => [A[0] + (B[0] - A[0]) * 0.58, A[1] + (B[1] - A[1]) * 0.58], m1 = m(p, v), m2 = m(q, v); c.push([i ? 'L' : 'M', cx + p[0], cy + p[1]], ['C', cx + m1[0], cy + m1[1], cx + m2[0], cy + m2[1], cx + q[0], cy + q[1]]); });
    c.push(['Z']); prv.push(P.rez(c));
    const a = o.velikost || 60, vel = Math.max(2.6, a * 0.075);
    k.dirky.forEach(([x, y], i) => {
      prv.push(P.rez(P.kruh(cx + x, cy + y, k.r)));
      const l = Math.hypot(x, y), f = (l - k.r - vel * 0.75) / l; prv.push(TX(cx + x * f, cy + y * f + vel * 0.36, K.PISMENA[i], vel, { kotva: 'middle', tucne: true }));
      if (o.karta && o.paleta) { const b = o.karta.d[i], g = (l - k.r - vel * 2) / l, q = P.kruh(cx + x * g, cy + y * g, vel * 0.42); prv.push(P.tisk(q, { vypln: b < 0 ? '#ffffff' : o.paleta[b].b, barva: '#333333', sila: 0.15 })); if (b < 0) prv.push(TX(cx + x * g, cy + y * g + vel * 0.25, '×', vel * 0.8, { kotva: 'middle' })); }
    });
    // směr vpřed: karetka se při pohledu zleva točí proti hodinovým ručičkám
    const R = a * (n === 3 ? 0.1 : 0.13), y0 = cy + (n === 3 ? -a * 0.06 : 0), u = g => [cx + R * Math.cos(g * Math.PI / 180), y0 + R * Math.sin(g * Math.PI / 180)], B = []; for (let g = -20; g >= -160; g -= 10) B.push(u(g));
    prv.push(P.tisk(P.lomena(B), { sila: 0.3 })); const e = u(-160), s = a * 0.03; prv.push(P.tisk([['M', e[0] - s * 0.9, e[1] + s * 1.1], ['L', e[0] - s * 0.7, e[1] - s * 0.9], ['L', e[0] + s * 1.1, e[1] + s * 0.2], ['Z']], { vypln: '#222222', sila: 0 }));
    prv.push(TX(cx, y0 - R - a * 0.02, t('vpřed'), a * 0.04, { kotva: 'middle' }));
    if (o.cislo) { prv.push(TX(cx, y0 + a * 0.05, String(o.cislo), a * 0.12, { kotva: 'middle', tucne: true })); if (o.karta) prv.push(TX(cx, y0 + a * 0.14, o.karta.s, a * 0.085, { kotva: 'middle' })); }
    return prv;
  }
  const rozmerKaretky = (n, a) => (n === 6 ? [a, a * 0.8661] : n === 3 ? [a, a * 0.8661] : [a, a]);

  function listyKaretek(pr, o = {}) {
    const t = o.t || T0, F = P.FORMATY[o.format] || P.FORMATY.A4, a = o.velikost || 60, [w, h] = rozmerKaretky(pr.n, a), m = 10, mez = 3, sl = Math.max(1, Math.floor((F[0] - 2 * m + mez) / (w + mez))), rd = Math.max(1, Math.floor((F[1] - 2 * m - 12 + mez) / (h + mez))), V = [];
    const S = o.prazdne ? [...Array(o.prazdne)].map(() => null) : pr.karty.map((k, i) => i);
    for (let i = 0; i < S.length; i += sl * rd) {
      const A = P.arch(F, false, t('Karetky') + ' ' + (V.length + 1)); A.prvky.push(...P.meritko(m, 8).map(p => (p.t === 'text' ? Object.assign(p, { text: t('kontrola: 50 mm (tisknout na 100 %)'), uziv: true }) : p))); A.prvky.push(TX(F[0] - m, 9, t('potištěnou stranou doleva'), 3, { kotva: 'end' }));
      S.slice(i, i + sl * rd).forEach((q, j) => { const x = m + (j % sl) * (w + mez) + w / 2, y = m + 6 + Math.floor(j / sl) * (h + mez), cy = pr.n === 3 ? y + h / 3 : y + h / 2; A.prvky.push(...karetka(pr.n, x, cy, { velikost: a, dira: o.dira, okraj: o.okraj, zaobleni: o.zaobleni, karta: q == null || !o.navleceni ? null : pr.karty[q], cislo: q == null ? null : q + 1, paleta: pr.paleta, t })); });
      V.push(A);
    }
    return V;
  }

  function hlava(A, pr, nadpis, t) { const w = A.w - 30 - sirka(nadpis, 3.6), v = K.cl(5.5 * w / (sirka(pr.nazev, 5.5) * 1.08), 3.8, 5.5); A.prvky.push(TX(12, 15, doSirky(pr.nazev, v * 1.08, w), v, { tucne: true }), TX(A.w - 12, 15, nadpis, 3.6, { kotva: 'end', barva: '#555555' }), P.tisk(P.usecka(12, 18, A.w - 12, 18), { sila: 0.3 })); return 25; }
  const nazevBarvy = (pr, i, t) => (pr.paleta[i].j ? `${i + 1} ${pr.paleta[i].j}` : t('barva {n}', { n: i + 1 }));

  /** Popis úseku složeného pásu. */
  function nazevUseku(u, t) {
    if (u.druh === 'srov') return t('srovnání karetek do polohy A'); if (u.druh === 'faze') return t('dva řádky podkladu, otáčení se tím obrátí');
    return (u.nazev || t('díl {n}', { n: u.dil + 1 })) + (u.z > 1 ? ` ${u.kolik}/${u.z}` : '') + (u.zrc ? ' · ' + t('pozpátku') : '');
  }
  /** Stejné díly za sebou jako jedna položka: [{u, od, do, kolik}]. */
  function slucUseky(U) { const V = []; for (const u of U) { const l = V[V.length - 1]; if (l && u.druh === 'dil' && l.u.druh === 'dil' && l.u.dil === u.dil && !!l.u.zrc === !!u.zrc) { l.do = u.do; l.kolik++; } else V.push({ u, od: u.od, do: u.do, kolik: 1 }); } return V; }

  function listPrehled(pr, o, V) {
    const t = o.t, F = P.FORMATY[o.format] || P.FORMATY.A4, A = P.arch(F, false, t('Přehled')), w = F[0] - 24, m = K.material(pr); let y = hlava(A, pr, t('Přehled'), t); V.push(A);
    const dalsi = v => { if (y + v > F[1] - 12) { const B = P.arch(F, false, t('Přehled')); V.push(B); y = hlava(B, pr, t('Přehled'), t); return B; } return V[V.length - 1]; };
    const cast = pr.useky && o.obr && o.obr.radku < pr.otac.length ? ' · ' + t('řádky {a}–{b}', { a: 1, b: o.obr.radku }) : '';
    for (const [j, d] of [[t('Líc') + cast, o.obr && o.obr.lic], [t('Rub') + cast, o.obr && o.obr.rub]]) if (d) { const vh = Math.min(48, w * d.h / d.w), vw = vh * d.w / d.h, a = dalsi(vh + 8); a.prvky.push(TX(12, y + 2, j, 3.2, { barva: '#555555' }), P.obrazek(12, y + 3.5, vw, vh, d.data)); y += vh + 9; }
    let a = dalsi(pr.n * 6 + 20); a.prvky.push(TX(12, y + 3, t('Navlečení (začátek: dírka A nahoře blíž ke tkadleně)'), 3.6, { tucne: true })); y += 6; y += navleceni(a, pr, 12, y, w, t) + 2;
    const R = [t(pr.useky ? '{k} karetek po {n} dírkách, {r} řádků celkem' : '{k} karetek po {n} dírkách, {r} řádků v opakování', { k: pr.karty.length, n: pr.n, r: pr.otac.length }), pr.useky ? t('Hotová délka {d} cm = {r} řádků, šířka asi {s} mm', { d: cis(m.delka), r: m.radku, s: cis(m.sirka) }) : t('Hotová délka {d} cm = {r} řádků ({o} opakování), šířka asi {s} mm', { d: cis(pr.mat.delka), r: m.radku, o: cis(m.opakovani), s: cis(m.sirka) }), t('Každou nit osnovy nastříhejte {d} cm', { d: cis(m.nit, 0) })];
    a = dalsi(8 + m.barvy.length * 6 + 26); for (const r of R) { a.prvky.push(TX(12, y + 3, r, 3.5)); y += 5.4; } y += 3;
    const S = [12, 78, 104, 134, 160]; [t('Barva'), t('Nití osnovy'), t('Osnova m'), t('Útek m'), t('Celkem g')].forEach((x, i) => a.prvky.push(TX(S[i], y + 3, x, 3, { barva: '#555555' }))); y += 5;
    for (const b of m.barvy) { a.prvky.push(P.tisk(P.obdelnik(12, y - 0.4, 5, 4.2), { vypln: pr.paleta[b.i].b, sila: 0.15 }), TX(19, y + 3, doSirky(nazevBarvy(pr, b.i, t), 3.4, 56), 3.4), TX(S[1], y + 3, String(b.niti), 3.4), TX(S[2], y + 3, cis(b.metru), 3.4), TX(S[3], y + 3, b.utekMetru ? cis(b.utekMetru) : '–', 3.4), TX(S[4], y + 3, cis(b.gramu), 3.4)); y += 5.6; }
    if (pr.useky) {
      y += 3; a = dalsi(12); a.prvky.push(TX(12, y + 3, t('Pořadí dílů'), 3.6, { tucne: true })); y += 6;
      for (const q of slucUseky(pr.useky)) { a = dalsi(6); const jm = q.kolik > 1 ? nazevUseku(Object.assign({}, q.u, { z: 1 }), t) + ` × ${q.kolik}` : nazevUseku(q.u, t); a.prvky.push(TX(12, y + 3, q.od === q.do ? String(q.od) : `${q.od}–${q.do}`, 3.2, { tucne: true }), TX(34, y + 3, doSirky(jm, 3.2, w - 24), 3.2)); y += 4.8; }
    }
    y += 4; const N = [t('S: při pohledu shora jde nit karetkou zezadu zleva dopředu doprava. Z: zezadu zprava dopředu doleva.'), t('Vpřed: horní hrana karetky jde od tkadleny k volné osnově. Řádek = otočit, vyčistit prošlup, přirazit a prohodit útek.')];
    for (const r of N) for (const l of zalom(r, 3.2, w)) { a = dalsi(6); a.prvky.push(TX(12, y + 3, l, 3.2, { barva: '#444444' })); y += 4.6; }
  }

  function listyRozpis(pr, o, V) {
    const t = o.t, F = P.FORMATY[o.format] || P.FORMATY.A4, W = pr.karty.length, R = pr.otac.length, s = K.tkej(pr), b = Math.min(6.5, (F[0] - 36) / W), h = Math.min(6.5, Math.max(4.2, b)), na = Math.floor((F[1] - 50) / h);
    for (let od = 0; od < R; od += na) {
      const po = Math.min(R, od + na), A = P.arch(F, false, t('Rozpis')); hlava(A, pr, t('Plán otáčení, řádky {a}–{b}', { a: od + 1, b: po }), t); V.push(A); const y0 = 26 + (po - od) * h, x0 = 24;
      for (let r = od; r < po; r++) {
        const y = y0 - (r - od + 1) * h; A.prvky.push(TX(x0 - 2, y + h * 0.7, String(r + 1), Math.min(3, h * 0.6), { kotva: 'end', barva: '#444444' }));
        for (let c = 0; c < W; c++) {
          const z = pr.otac[r][c], x = x0 + c * b, u = K.sklon(pr.karty[c].s, z), bi = K.barvaNiti(pr, c, s.lic[r][c]); A.prvky.push(P.tisk(P.obdelnik(x, y, b, h), { vypln: z === 'B' ? '#cfcfcf' : '#ffffff', barva: '#999999', sila: 0.1 }));
          if (z === '.') { A.prvky.push(P.tisk(P.usecka(x + b * 0.3, y + h / 2, x + b * 0.7, y + h / 2), { sila: 0.3 })); continue; } if (bi == null) continue;
          const q = 0.17 * b, X1 = u === '/' ? x + b * 0.3 : x + b * 0.7, X2 = u === '/' ? x + b * 0.7 : x + b * 0.3; A.prvky.push(P.tisk([['M', X1 - q, y + h * 0.9], ['L', X1 + q, y + h * 0.9], ['L', X2 + q, y + h * 0.1], ['L', X2 - q, y + h * 0.1], ['Z']], { vypln: pr.paleta[bi].b, barva: '#333333', sila: 0.12 }));
        }
      }
      for (let c = 0; c < W; c++) if (W < 30 || (c + 1) % 5 === 0 || !c) A.prvky.push(TX(x0 + (c + 0.5) * b, y0 + 3.4, String(c + 1), Math.min(2.8, b * 0.62), { kotva: 'middle', barva: '#444444' }));
      A.prvky.push(TX(12, F[1] - 12, o.styl === 'pretoceni' ? t('Čte se zdola nahoru. Šedé pole = karetka je přetočená, otáčí se stále vpřed. Sklon a barva = steh na líci.') : t('Čte se zdola nahoru. Bílé pole = vpřed, šedé = vzad, sklon a barva = steh na líci.'), 3.1, { barva: '#444444' }));
    }
  }

  function listyNavod(pr, o, V) {
    const t = o.t, F = P.FORMATY[o.format] || P.FORMATY.A4, N = K.navod(pr, o.styl, t), Z = pr.useky ? pr.useky.flatMap(u => K.zhustit({ radky: N.radky.slice(u.od - 1, u.do) }).map((z, i) => (i ? z : Object.assign(z, { nadpis: nazevUseku(u, t) })))) : K.zhustit(N), w = F[0] - 24, wt = w - 18 - 62; let A, y;
    const novy = () => { A = P.arch(F, false, t('Návod')); V.push(A); y = hlava(A, pr, t('Návod řádek po řádku'), t); }; novy();
    const veta = (x, o2) => { for (const l of zalom(x, 3.4, w)) { if (y > F[1] - 14) novy(); A.prvky.push(TX(12, y + 3, l, 3.4, o2)); y += 5; } };
    veta(t('Každý řádek: otočit karetky, vyčistit prošlup, přirazit předchozí útek a prohodit nový.')); if (N.prvni && N.prvni.length) veta(t('Před 1. řádkem přetočit kolem svislé osy karetky {k}.', { k: K.psatRozsahy(N.prvni) }), { tucne: true }); y += 2;
    for (const z of Z) {
      const L = zalom(z.text, 3.5, wt), k = z.do - z.od + 1, rc = Math.ceil(Math.min(k, 60) / 12), v = Math.max(L.length * 4.8, rc * 5) + 2; if (y + v + (z.nadpis ? 7 : 0) > F[1] - 12) novy();
      if (z.nadpis) { A.prvky.push(TX(12, y + 4.6, doSirky(z.nadpis, 3.7, w), 3.4, { tucne: true, barva: '#555555' })); y += 7; }
      A.prvky.push(TX(12, y + 3.4, z.od === z.do ? String(z.od) : `${z.od}–${z.do}`, 3.5, { tucne: true })); L.forEach((l, i) => A.prvky.push(TX(30, y + 3.4 + i * 4.8, l, 3.5)));
      for (let i = 0; i < Math.min(k, 60); i++) A.prvky.push(P.tisk(P.obdelnik(F[0] - 12 - 60 + (i % 12) * 5, y + 0.4 + Math.floor(i / 12) * 5, 3.6, 3.6), { sila: 0.2 })); y += v; A.prvky.push(P.tisk(P.usecka(12, y - 1, F[0] - 12, y - 1), { sila: 0.08, barva: '#aaaaaa' }));
    }
    y += 3; if (N.navrat && N.navrat.length) veta(t('Před dalším opakováním přetočit karetky {k}.', { k: K.psatRozsahy(N.navrat) }), { tucne: true });
    if (pr.useky) return veta(t('Konec pásu.')); const op = K.opakovani(pr); veta(op === 1 ? t('Po posledním řádku jsou všechny karetky zpátky v poloze A, pokračujte znovu řádkem 1.') : t('Karetky se vrátí do polohy A až po {n} opakováních. Pokračujte řádkem 1 bez srovnávání.', { n: op }));
  }

  function listy(pr, o = {}) {
    const q = Object.assign({ format: 'A4', styl: 'smer', t: T0, co: { prehled: true, rozpis: true, navod: true, karetky: false } }, o), V = [];
    if (q.co.prehled) listPrehled(pr, q, V); if (q.co.rozpis) listyRozpis(pr, q, V); if (q.co.navod) listyNavod(pr, q, V); if (q.co.karetky) V.push(...listyKaretek(pr, Object.assign({}, q.karetka, { format: q.format, t: q.t })));
    return V;
  }
  const API = { listy, listyKaretek, karetka, sirka, doSirky, zalom, cis, nazevUseku, slucUseky, tmava, nazevBarvy, rozmerKaretky };
  if (uzel) module.exports = API; else window.KARETKY_VYSTUP = API;
})();
