/* ============================================================
   Mostní dílna – výstupy: výkres (SVG), výpočtový list (data pro
   HTML i PDF), tabulka CSV. Bez DOM; jsPDF se předává parametrem.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'));
  else koren.MOSTY_VYSTUP = tovarna(koren.MOSTY);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const TAH = '#1d5fbd', TLAK = '#c23a22', SEDA = '#666666', CERNA = '#111111';
  const cislo = (x, d) => (typeof I18N !== 'undefined' && I18N.cislo ? I18N.cislo(x, { minimumFractionDigits: d, maximumFractionDigits: d }) : Number(x).toLocaleString('cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const kN = (N, d) => cislo(Math.abs(N) < 0.5 * Math.pow(10, 3 - (d == null ? 1 : d)) ? 0 : N / 1000, d == null ? 1 : d);
  const T = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  /** Výkres mostu do obdélníku w×h mm. st = statika (síly u prutů), může chybět. */
  function vykres(m, st, w, h) {
    const p = [], t = m.teren, ys = m.uzly.map(u => u[1]).concat([0, t.y1 || 0], m.kotvy.map(k => k[1])), xs = m.uzly.map(u => u[0]).concat([0, t.L], m.kotvy.map(k => k[0]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((w - 34) / (x1 - x0), (h - 34) / Math.max(1, y1 - y0));
    const X = x => (w - (x1 - x0) * k) / 2 + (x - x0) * k, Y = y => h - 24 - (y - y0) * k - Math.max(0, (h - 34 - (y1 - y0) * k) / 2);
    const l = (a, b, s, c, d) => p.push({ t: 'l', b: [a, b], s, c, d }), txt = (x, y, v, s, c, a) => p.push({ t: 'txt', x, y, h: v, txt: s, c: c || CERNA, a: a || 'c' });
    l([X(0) - 12, Y(0)], [X(0), Y(0)], 0.5, CERNA); l([X(0), Y(0)], [X(0), Y(y0) + 5], 0.5, CERNA); l([X(t.L), Y(t.y1 || 0)], [X(t.L) + 12, Y(t.y1 || 0)], 0.5, CERNA); l([X(t.L), Y(t.y1 || 0)], [X(t.L), Y(y0) + 5], 0.5, CERNA);
    m.pruty.forEach((q, i) => {
      const a = m.uzly[q[0]], b = m.uzly[q[1]], pr = M.PROFILY[q[2]], N = st && st.ok ? st.N[i] : 0;
      l([X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], pr.lano ? 0.35 : Math.max(0.5, Math.min(2.2, pr.vyska * k * 0.5)), Math.abs(N) < 50 ? SEDA : N > 0 ? TAH : TLAK, pr.lano ? [2, 1] : null);
    });
    for (const [x, y, typ] of m.kotvy) { const px = X(x), py = Y(y); p.push({ t: 'p', b: [[px, py], [px - 2.2, py + 3.6], [px + 2.2, py + 3.6]], f: '#ffffff', c: CERNA, s: 0.35 }); if (typ === 'k') l([px - 2.8, py + 4.5], [px + 2.8, py + 4.5], 0.35, CERNA); }
    m.uzly.forEach((u, i) => { p.push({ t: 'c', x: X(u[0]), y: Y(u[1]), r: 0.9, f: '#ffffff', c: CERNA, s: 0.3 }); const c = String(i + 1); p.push({ t: 'r', x: X(u[0]) + 2.6 - c.length * 0.7, y: Y(u[1]) - 3.7, w: c.length * 1.4, h: 2.6, f: '#ffffff' }); txt(X(u[0]) + 2.6, Y(u[1]) - 2.4, 2.1, c, SEDA); });
    // popisek prutu stojí uprostřed; kde by se kryl s jiným popiskem, styčníkem nebo podporou, posune se po prutu
    const obsazeno = m.uzly.flatMap((u, i) => [[X(u[0]) - 1.1, Y(u[1]) - 1.1, 2.2, 2.2, 3], [X(u[0]) + 1.2, Y(u[1]) - 3.6, String(i + 1).length * 1.3 + 0.8, 2.3, 1]]).concat(m.kotvy.map(q => [X(q[0]) - 2, Y(q[1]) + 1.1, 4, q[2] === 'k' ? 3.5 : 2.6, 1]));
    const prekryv = (x, y, w, h) => obsazeno.reduce((c, o) => c + o[4] * Math.max(0, Math.min(x + w / 2, o[0] + o[2]) - Math.max(x - w / 2, o[0])) * Math.max(0, Math.min(y + h / 2, o[1] + o[3]) - Math.max(y - h / 2, o[1])), 0);
    m.pruty.forEach((q, i) => {
      const a = m.uzly[q[0]], b = m.uzly[q[1]], N = st && st.ok ? st.N[i] : null, s = `${i + 1}` + (N == null ? '' : `: ${kN(N, 0)}`), l = Math.hypot(X(a[0]) - X(b[0]), Y(a[1]) - Y(b[1])); if (l < 9) return;
      const v = l < 14 ? 1.9 : 2.3, sir = v * [...s].reduce((c, z) => c + (/\d/.test(z) ? 0.556 : 0.33), 0) + 0.8, vys = v + 0.7; let nej = Infinity, mx = 0, my = 0;
      for (const d of [0.5, 0.44, 0.56, 0.38, 0.62, 0.32, 0.68, 0.26, 0.74]) { const x = X(a[0]) + (X(b[0]) - X(a[0])) * d, y = Y(a[1]) + (Y(b[1]) - Y(a[1])) * d, o = prekryv(x, y, sir, vys) + Math.abs(d - 0.5); if (o < nej - 1e-9) { nej = o; mx = x; my = y; } }
      obsazeno.push([mx - sir / 2, my - vys / 2, sir, vys, 1]); p.push({ t: 'r', x: mx - sir / 2, y: my - vys / 2, w: sir, h: vys, f: '#ffffff' }); txt(mx, my, v, s, N == null || Math.abs(N) < 50 ? CERNA : N > 0 ? TAH : TLAK);
    });
    // kóty: pole mostovky a rozpětí
    const tr = M.trasa(m), body = tr.ok ? [tr.useky[0].x0, ...tr.useky.map(u => u.x1)] : [0, t.L], ky = h - 11;
    for (let i = 1; i < body.length; i++) { l([X(body[i - 1]), ky], [X(body[i]), ky], 0.18, SEDA); txt((X(body[i - 1]) + X(body[i])) / 2, ky - 1.6, 2, cislo(body[i] - body[i - 1], (body[i] - body[i - 1]) % 1 ? 1 : 0), SEDA); }
    for (const x of body) l([X(x) - 0.8, ky + 0.8], [X(x) + 0.8, ky - 0.8], 0.25, SEDA);
    l([X(0), ky + 5.5], [X(t.L), ky + 5.5], 0.18, SEDA); for (const x of [0, t.L]) { l([X(x) - 0.8, ky + 6.3], [X(x) + 0.8, ky + 4.7], 0.25, SEDA); l([X(x), ky - 3], [X(x), ky + 6.5], 0.12, SEDA); } txt((X(0) + X(t.L)) / 2, ky + 3.8, 2.4, `${cislo(t.L, t.L % 1 ? 1 : 0)} m`, CERNA);
    const vy = Math.max(...m.uzly.map(u => u[1]), 0) - Math.min(...m.uzly.map(u => u[1]), 0); if (vy > 0) { const vx = X(x1) + 14, a = Y(Math.max(...m.uzly.map(u => u[1]), 0)), b = Y(Math.min(...m.uzly.map(u => u[1]), 0)); l([vx, a], [vx, b], 0.18, SEDA); for (const y of [a, b]) l([vx - 0.8, y + 0.8], [vx + 0.8, y - 0.8], 0.25, SEDA); txt(vx - 1, (a + b) / 2, 2.2, `${cislo(vy, vy % 1 ? 1 : 0)} m`, CERNA, 'r'); }
    if (st && st.ok) txt(2, 3.2, 2.3, `${T('Síly v kN')}, ${polohaText(st)}`, SEDA, 'l');
    return { w, h, prvky: p };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n2 = x => Math.round(x * 100) / 100;
  function svg(v, o) {
    o = o || {}; const r = [`<svg xmlns="http://www.w3.org/2000/svg" ${o.bezRozmeru ? '' : `width="${v.w}mm" height="${v.h}mm" `}viewBox="0 0 ${v.w} ${v.h}" font-family="Liberation Sans, Arial, sans-serif">`, `<rect width="${v.w}" height="${v.h}" fill="#ffffff"/>`];
    for (const e of v.prvky) {
      if (e.t === 'l') r.push(`<line x1="${n2(e.b[0][0])}" y1="${n2(e.b[0][1])}" x2="${n2(e.b[1][0])}" y2="${n2(e.b[1][1])}" stroke="${e.c}" stroke-width="${n2(e.s)}"${e.d ? ` stroke-dasharray="${e.d.join(' ')}"` : ''}/>`);
      else if (e.t === 'p') r.push(`<polygon points="${e.b.map(q => q.map(n2).join(',')).join(' ')}" fill="${e.f}" stroke="${e.c}" stroke-width="${e.s}"/>`);
      else if (e.t === 'c') r.push(`<circle cx="${n2(e.x)}" cy="${n2(e.y)}" r="${e.r}" fill="${e.f}" stroke="${e.c}" stroke-width="${e.s}"/>`);
      else if (e.t === 'r') r.push(`<rect x="${n2(e.x)}" y="${n2(e.y)}" width="${n2(e.w)}" height="${n2(e.h)}" fill="${e.f}"/>`);
      else r.push(`<text x="${n2(e.x)}" y="${n2(e.y + e.h * 0.36)}" font-size="${e.h}" fill="${e.c}" text-anchor="${e.a === 'c' ? 'middle' : e.a === 'r' ? 'end' : 'start'}">${esc(e.txt)}</text>`);
    }
    return r.join('\n') + '\n</svg>';
  }

  const vlivText = v => [v.t ? `${cislo(v.t, 0)} °C` : '', v.v ? T(v.v > 0 ? 'vítr, závětrný nosník' : 'vítr, návětrný nosník') : ''].filter(Boolean).join(' + ') || T('bez větru a teploty');
  /** Při které poloze vozidla a kterých vlivech platí síly na výkrese. */
  const polohaText = st => (st.s == null || !st.napravy.length ? T('vozidlo mimo most') : `${T('první náprava na x =')} ${cislo(st.s, 1)} m`) + (st.stav && (st.stav.t || st.stav.v) ? ', ' + vlivText(st.stav) : '');
  /** Obsah výpočtového listu: [{nadpis, dvojice:[[popis,hodnota]] | hlava, radky, poznamka}] */
  function list(m, ob, st, info) {
    const v = M.VOZIDLA[m.vozidlo], c = M.cena(m), ur = M.urcitost(m), o = [], d = info && info.datum || '';
    o.push({ nadpis: 'Zadání', dvojice: [['Most', m.nazev || 'bez názvu'], ...(d ? [['Datum', d]] : []), ['Rozpětí', `${cislo(m.teren.L, m.teren.L % 1 ? 1 : 0)} m`], ['Vozidlo', T(v.nazev) + `, ${cislo(v.hmotnost, 1)} t`], ['Nápravy (vzdálenost od první / hmotnost)', v.napravy.map(q => `${cislo(q[0], 2)} m / ${cislo(q[1], 2)} t`).join('; ')], ['Dynamický součinitel', cislo(m.dyn, 2)], ['Součinitel stálého zatížení γG', cislo(m.gG, 2)], ['Součinitel zatížení vozidlem γQ', cislo(m.gQ, 2)], ['Hlavní nosníky', 'dva stejné; statika je pro jeden, s polovinou vozidla'], ...(st && st.ok ? [['Síly na výkrese platí pro', polohaText(st)]] : []), ...(m.vitr ? [['Vítr v nárazu, kolmo na most', `${cislo(m.vitr, 0)} km/h, rozteč nosníků ${cislo(m.sirka || 4, 1)} m`]] : []), ...(m.tPlus || m.tMinus ? [['Změna teploty', `${m.tPlus ? '+' : ''}${cislo(m.tPlus || 0, 0)} / ${m.tMinus ? '−' : ''}${cislo(m.tMinus || 0, 0)} °C`]] : [])] });
    o.push({ nadpis: 'Statická určitost', dvojice: [['Pruty + vazby − 2 × styčníky', `${ur.pruty} + ${ur.vazby} − 2 × ${ur.stycniky} = ${ur.stupen}`], ['Soustava', ur.stupen < 0 ? 'pohyblivá' : ur.stupen === 0 ? 'staticky určitá' : 'staticky neurčitá']] });
    if (ob && ob.ok) {
      o.push({ nadpis: 'Výsledek přejezdu', dvojice: [['Nejvyšší využití', `${cislo(ob.vyuziti * 100, 0)} %`], ['Rozhoduje prut', `${ob.nejPrut + 1}`], ['Největší průhyb od vozidla', `${cislo(ob.pruhyb * 1000, 1)} mm` + (ob.pruhyb > 1e-6 ? ` = L/${cislo(Math.floor(m.teren.L / ob.pruhyb), 0)}` : '')], ['Únosnost', ob.prvni ? 'nevyhoví' : 'vyhoví'], ...(ob.stavy && ob.stavy.length > 1 ? [['Rozhodující vlivy', vlivText(ob.pruty[ob.nejPrut].stav)]] : [])] });
      const km = M.kmitani(m, 3), pos = ob.reakce.filter(r => r.typ === 'k' && r.uMax - r.uMin > 5e-5); if (km.length) o.push({ nadpis: 'Kmitání prázdného mostu', dvojice: km.map((k, i) => [`${i + 1}. vlastní frekvence`, `${cislo(k.f, 2)} Hz (${T(k.svisly > 0.5 ? 'svisle' : 'podél mostu')})`]) });
      if (pos.length) o.push({ nadpis: 'Posun posuvných ložisek', dvojice: pos.map(r => [`Styčník ${r.uzel + 1}`, `${cislo(r.uMin * 1000, 1)} až ${cislo(r.uMax * 1000, 1)} mm`]) });
      o.push({ nadpis: 'Reakce podpor, krajní hodnoty [kN]', hlava: ['Uzel', 'Podpora', 'Svislá min.', 'Svislá max.', 'Vodorovná min.', 'Vodorovná max.'], radky: ob.reakce.map(r => [r.uzel + 1, r.typ === 'p' ? 'pevná' : 'posuvná', kN(r.yMin), kN(r.yMax), kN(r.xMin), kN(r.xMax)]) });
      o.push({ nadpis: 'Pruty – krajní síly za celý přejezd', hlava: ['Prut', 'Uzly', 'Profil', 'Délka [m]', 'N min. [kN]', 'N max. [kN]', 'Únosnost v tahu [kN]', 'Únosnost v tlaku [kN]', 'Štíhlost', 'χ', 'Využití', 'Rozhoduje'],
        radky: m.pruty.map((p, i) => { const q = ob.pruty[i], u = ob.cap[i], pr = M.PROFILY[p[2]]; return [i + 1, `${p[0] + 1}–${p[1] + 1}`, T(pr.nazev) + (pr.deck || pr.lano ? '' : ' ' + T(M.MATERIALY[pr.mat].nazev)), cislo(M.delka(m, p), 2), kN(q.Nmin), kN(q.Nmax), kN(u.tah, 0), pr.lano ? '–' : kN(u.tlak, 0), pr.lano ? '–' : cislo(u.lambda, 0), pr.lano ? '–' : cislo(u.chi, 2), `${cislo(q.v * 100, 0)} %`, q.duvod]; }), nad: ob.pruty.map(q => q.v > 1), poznamka: 'Záporná síla je tlak, kladná tah. U mostovky je ve využití přičtený i ohyb od kol.' });
    }
    if (st && st.ok) { let y = 0, x = 0, f = 0; for (const r of st.reakce) { y += r.y; x += r.x; } for (let i = 1; i < st.F.length; i += 2) f += st.F[i]; o.push({ nadpis: 'Kontrola rovnováhy v zobrazené poloze', dvojice: [['Součet svislých reakcí', `${kN(y, 2)} kN`], ['Součet svislého zatížení', `${kN(-f, 2)} kN`], ['Součet vodorovných reakcí', `${kN(x, 2)} kN`]] }); }
    const vy = {}; m.pruty.forEach(p => { const k = vy[p[2]] = vy[p[2]] || { n: 0, l: 0 }; k.n++; k.l += M.delka(m, p); });
    o.push({ nadpis: 'Výkaz materiálu (oba nosníky)', hlava: ['Profil', 'Kusů', 'Délka [m]', 'Hmotnost [kg]', 'Cena [Kč]'], radky: [...Object.keys(vy).map(id => { const q = M.PROFILY[id], k = vy[id]; return [T(q.nazev) + (q.deck || q.lano ? '' : ' ' + T(M.MATERIALY[q.mat].nazev)), k.n * 2, cislo(k.l * 2, 1), cislo(k.l * 2 * q.hmot, 0), cislo(k.l * 2 * q.cena, 0)]; }), ['Styčníky', c.styc * 2, '', '', cislo(c.stycniky, 0)], ['Celkem', '', '', cislo(c.hmot, 0), cislo(c.celkem, 0)]], poznamka: 'Ceny jsou herní, nejde o ceník.' });
    o.push({ nadpis: 'Předpoklady', text: ['Pruty jsou spojené klouby, zatížení působí ve styčnících, deformace jsou malé (lineární výpočet, lana působí jen v tahu).', 'Vzpěr: ocel EN 1993-1-1 čl. 6.3.1, křivka c, podélníky mostovky b; dřevo EN 1995-1-1 čl. 6.3.2. Vzpěrná délka je délka prutu.', ...(m.vitr ? ['Vítr je zjednodušený: tlak ½ · 1,25 kg/m³ · v², součinitel síly 2,0, oba nosníky bez zákrytu a pás vozidel 2 m, u kolejí 4 m (EN 1991-1-4 čl. 8.3.1). Závětrný nosník přitěžuje, návětrný odlehčuje, mostovka přenáší ohyb do strany.'] : []), m.vitr || m.tPlus || m.tMinus ? 'Nepočítají se brzdné síly, únava, spoje, ztužení mezi nosníky ani základy. Výukový výpočet, nenahrazuje statický posudek.' : 'Nepočítá se vítr, brzdné síly, únava, teplota, spoje, ztužení mezi nosníky ani základy. Výukový výpočet, nenahrazuje statický posudek.'] });
    return o;
  }
  function html(oddily) {
    return oddily.map(s => `<section><h3>${esc(s.nadpis)}</h3>` + (s.dvojice ? `<table class="dvojice"><tbody>${s.dvojice.map(d => `<tr><th>${esc(d[0])}</th><td>${esc(d[1])}</td></tr>`).join('')}</tbody></table>` : '')
      + (s.hlava ? `<div class="tab-obal"><table><thead><tr>${s.hlava.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.radky.map((r, i) => `<tr${s.nad && s.nad[i] ? ' class="nad"' : ''}>${r.map(b => `<td>${esc(b)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '')
      + (s.text ? s.text.map(t => `<p>${esc(t)}</p>`).join('') : '') + (s.poznamka ? `<p class="pozn">${esc(s.poznamka)}</p>` : '') + '</section>').join('');
  }
  const csvBunka = b => { const s = String(b).replace(/\u00a0|\u202f/g, ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = oddily => '\ufeff' + oddily.filter(s => s.hlava || s.dvojice).map(s => [[T(s.nadpis)], ...(s.dvojice ? s.dvojice.map(d => [T(d[0]), T(String(d[1]))]) : [s.hlava.map(T), ...s.radky.map(r => r.map(b => typeof b === 'string' ? T(b) : b))])].map(r => r.map(csvBunka).join(';')).join('\r\n')).join('\r\n\r\n') + '\r\n';

  /** PDF A4: výkres nahoře, pod ním výpočtový list. pismo = TTF v base64 (diakritika). */
  function pdf(jsPDF, v, oddily, o) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'p', compress: true }); let uni = false;
    if (o.pismo) { doc.addFileToVFS('LiberationSans-Regular.ttf', o.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); uni = true; }
    const P = s => uni ? String(s).replace(/⌀/g, 'Ø').replace(/\u202f/g, '\u00a0') : String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[–−]/g, '-').replace(/⌀/g, 'D').replace(/χ/g, 'chi').replace(/γ/g, 'gama ');
    const font = (h, c) => { doc.setFont(uni ? 'LS' : 'helvetica', 'normal'); doc.setFontSize(h / 0.3528); doc.setTextColor(c || CERNA); };
    const B = 14, SI = 210 - 2 * B; let y = 16;
    font(5.6); doc.text(P(o.nadpis), B, y); y += 5; font(3); doc.text(P('Výpočtový list mostu – Mostní dílna'), B, y); y += 3;
    const oy = y; for (const e of v.prvky) {
      if (e.t === 'l') { doc.setDrawColor(e.c); doc.setLineWidth(e.s); if (e.d) doc.setLineDashPattern(e.d, 0); doc.line(e.b[0][0] + B, e.b[0][1] + oy, e.b[1][0] + B, e.b[1][1] + oy); if (e.d) doc.setLineDashPattern([], 0); }
      else if (e.t === 'p') { doc.setDrawColor(e.c); doc.setFillColor(e.f); doc.setLineWidth(e.s); doc.triangle(e.b[0][0] + B, e.b[0][1] + oy, e.b[1][0] + B, e.b[1][1] + oy, e.b[2][0] + B, e.b[2][1] + oy, 'FD'); }
      else if (e.t === 'c') { doc.setDrawColor(e.c); doc.setFillColor(e.f); doc.setLineWidth(e.s); doc.circle(e.x + B, e.y + oy, e.r, 'FD'); }
      else if (e.t === 'r') { doc.setFillColor(e.f); doc.rect(e.x + B, e.y + oy, e.w, e.h, 'F'); }
      else { font(e.h, e.c); doc.text(P(e.txt), e.x + B, e.y + oy + e.h * 0.36, { align: e.a === 'c' ? 'center' : e.a === 'r' ? 'right' : 'left' }); }
    }
    y = oy + v.h + 4;
    const misto = h => { if (y + h > 284) { doc.addPage(); y = 16; } };
    const pat = () => { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); font(2.6, SEDA); doc.text(`${i} / ${n}`, 210 - B, 291, { align: 'right' }); } };
    for (const s of oddily) {
      misto(16); font(4, TAH); doc.text(P(s.nadpis), B, y + 4); y += 6.5;
      const tab = (radky, sir, hlava) => {
        const kresli = (r, hl, nad) => { font(2.7, nad ? TLAK : CERNA); const b = r.map((t, i) => doc.splitTextToSize(P(t), sir[i] - 1.6)), vy = Math.max(...b.map(q => q.length)) * 3.2 + 1.6; if (y + vy > 284) { doc.addPage(); y = 16; if (!hl && hlava) kresli(hlava, true); font(2.7, nad ? TLAK : CERNA); } if (hl) { doc.setFillColor('#e8edf4'); doc.rect(B, y, sir.reduce((a, q) => a + q, 0), vy, 'F'); } let x = B; b.forEach((q, i) => { doc.text(q, x + 0.8, y + 3.2); x += sir[i]; }); y += vy; doc.setDrawColor('#c9ced6'); doc.setLineWidth(0.12); doc.line(B, y, B + sir.reduce((a, q) => a + q, 0), y); };
        if (hlava) kresli(hlava, true); radky.forEach((r, i) => kresli(r, false, s.nad && s.nad[i]));
      };
      if (s.dvojice) tab(s.dvojice, [72, SI - 72]);
      if (s.hlava) { const vahy = s.hlava.length === 12 ? [12, 11, 38, 12, 13, 13, 16, 16, 13, 8, 15, 15] : s.hlava.length === 5 ? [60, 20, 30, 36, 36] : s.hlava.map(() => SI / s.hlava.length); tab(s.radky, vahy, s.hlava); }
      for (const t of [...(s.text || []), ...(s.poznamka ? [s.poznamka] : [])]) { font(2.7, SEDA); const b = doc.splitTextToSize(P(t), SI); misto(b.length * 3.4 + 2); font(2.7, SEDA); doc.text(b, B, y + 3.4); y += b.length * 3.4 + 1; }
      y += 3;
    }
    pat(); return doc;
  }
  return { vykres, svg, list, html, csv, pdf, cislo, kN, esc };
});
