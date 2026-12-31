/* ============================================================
   mramorovani/hreben.js – vlastní hřeben: hroty na liště myší i čísly, uložené hřebeny, šablona 1 : 1 k tisku
   ============================================================ */
(function () {
  'use strict';
  const U = window.MRAMOR_UI, M = window.MRAMOR, { $, T, cis, zaok } = U;
  const PREDLOHY = [['Pravidelný', [10, 10, 10, 10]], ['Po dvojicích', [4, 14]], ['Po trojicích', [4, 4, 16]], ['Hustší a řidší', [3, 4, 6, 9, 13, 9, 6, 4]], ['Rostoucí', [3, 4, 5.5, 7.5, 10, 13.5, 18]]];
  let g = [10, 10, 10, 10], vybrany = -1, chyt = -1;
  const soucet = () => g.reduce((a, b) => a + b, 0), polohy = () => { const v = [0]; for (const x of g) v.push(v[v.length - 1] + x); return v; }, jednou = () => $('hrJednou').checked;
  const cti = t => t.split(/[;\s·|]+|,(?=\s)/).map(x => +x.replace(',', '.')).filter(x => x > 0).slice(0, M.NEJ_MEZER).map(x => M.mez(zaok(x, 100), 0.8, 300));

  /* průhyb rovného pruhu barvy, spočítaný stejným krokem jako papír */
  function pruhyb(tah, L, od, n) { const q = U.nast.par.hreben, sc = M.sestav({ sirka: L, vyska: L, seed: 1, paleta: [], papir: {}, kroky: [{ t: 'hreben', uhel: 0, roztec: 10, tah, faze: 0, ruka: 0, profil: q.profil, ostrost: q.ostrost, mezery: g, kde: 0, jednou: jednou() }] }), v = []; for (let i = 0; i <= n; i++) { const P = [0, od + i / n * L]; sc.ops[0].vpred(P); v.push(P[0]); } return v; }
  function kresli(text) {
    const S = soucet(), o = jednou() ? Math.max(...g) * 0.8 : 0, L = S + 2 * o, w = 640, k = w / (L * 1.06), X = x => (x + o + L * 0.03) * k, pol = polohy(), n = 640, h = 190, tah = Math.min(L * 0.12, 60), pr = pruhyb(tah, L, -o, n), Y = 62;
    let s = `<rect x="0" y="14" width="${w}" height="16" rx="3" fill="var(--bg-control)" stroke="var(--border-strong)"/>`;
    pol.forEach((x, i) => { const pos = !jednou() && i === g.length; s += `<g data-h="${i}" class="hrot${i === vybrany ? ' vyb' : ''}${pos ? ' opak' : ''}"${pos ? '' : ` tabindex="0" role="slider" aria-label="${T('Hrot {n}', { n: i + 1 })}" aria-valuenow="${zaok(x)}"`}><rect x="${X(x) - 9}" y="4" width="18" height="60" fill="transparent"/><path d="M${X(x)} 14V58" /><circle cx="${X(x)}" cy="22" r="4.5"/></g>`; });
    g.forEach((x, i) => { const sir = x * k; if (sir > 24) s += `<text x="${X(pol[i] + x / 2)}" y="46">${cis(x)}</text>`; });
    for (let r = 0; r < 4; r++) { let d = ''; const z = -Math.min(...pr); for (let i = 0; i <= n; i += 2) d += (d ? 'L' : 'M') + X(-o + i / n * L).toFixed(1) + ' ' + (Y + 16 + r * 13 + (pr[i] + z) * Math.min(k, 60 / Math.max(1e-6, Math.max(...pr) + z))).toFixed(1); s += `<path class="pruh${r % 2}" d="${d}"/>`; }
    $('hrKresba').setAttribute('viewBox', `0 0 ${w} ${h}`); $('hrKresba').innerHTML = s; if (text !== false) $('hrMezery').value = g.map(x => cis(x, 2)).join('  ');
    $('hrInfo').textContent = jednou() ? T('Hrotů: {n}, lišta {s} mm. Mimo lištu se barva nepohne.', { n: g.length + 1, s: cis(S) }) : T('Hrotů: {n}, opakují se po {s} mm přes celou vanu.', { n: g.length, s: cis(S) });
    $('hrPryc').disabled = vybrany < 0 || g.length < 2; kresli.k = k; kresli.o = o + L * 0.03;
  }
  const mist = e => { const r = $('hrKresba').getBoundingClientRect(); return (e.clientX - r.left) / r.width * 640 / kresli.k - kresli.o; };
  function posunHrot(i, x) { const pol = polohy(); if (i === 0) { const d = M.mez(x, pol[0] - 200, pol[1] - 0.8); g[0] = zaok(pol[1] - d); } else if (i < g.length) { x = M.mez(x, pol[i - 1] + 0.8, pol[i + 1] - 0.8); g[i - 1] = Math.max(0.8, zaok(x - pol[i - 1])); g[i] = Math.max(0.8, zaok(pol[i + 1] - pol[i - 1] - g[i - 1])); } else g[i - 1] = Math.max(0.8, zaok(Math.min(x - pol[i - 1], 300))); }
  $('hrKresba').onpointerdown = e => {
    e.preventDefault(); const h = e.target.closest('[data-h]'), x = mist(e); if (h) { chyt = +h.dataset.h; vybrany = chyt < g.length || jednou() ? chyt : -1; }
    else { const pol = polohy(); if (x > 0.8 && x < pol[pol.length - 1] - 0.8 && g.length < M.NEJ_MEZER) { const i = pol.findIndex(q => q > x) - 1; if (x - pol[i] >= 0.8 && pol[i + 1] - x >= 0.8) { const c = g[i], a = zaok(x - pol[i]); g.splice(i, 1, a, zaok(c - a)); vybrany = chyt = i + 1; } } }
    $('hrKresba').setPointerCapture(e.pointerId); kresli();
  };
  $('hrKresba').onpointermove = e => { if (chyt < 0) return; if (chyt === 0) return; posunHrot(chyt, mist(e)); kresli(); };
  $('hrKresba').onpointerup = $('hrKresba').onpointercancel = () => { chyt = -1; };
  $('hrKresba').onkeydown = e => { const h = e.target.closest('[data-h]'); if (!h) return; const i = +h.dataset.h, d = { ArrowLeft: -0.5, ArrowRight: 0.5 }[e.key]; if (d) { e.preventDefault(); posunHrot(i, polohy()[i] + (i ? d : 0)); vybrany = i; kresli(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); vybrany = i; pryc(); } const z = $('hrKresba').querySelector(`[data-h="${Math.min(i, g.length)}"]`); if (z) z.focus(); };
  function pryc() { const i = vybrany; if (i < 0 || g.length < 2) return; if (i === 0) g.shift(); else if (i >= g.length) g.pop(); else g.splice(i - 1, 2, zaok(g[i - 1] + g[i])); vybrany = -1; kresli(); }
  $('hrPryc').onclick = pryc; $('hrMezery').oninput = () => { const v = cti($('hrMezery').value); if (v.length) { g = v; vybrany = -1; kresli(false); } }; $('hrMezery').onchange = () => kresli(); $('hrJednou').onchange = () => kresli();
  $('hrPredlohy').innerHTML = PREDLOHY.map((q, i) => `<button class="tl" data-i="${i}">${q[0]}</button>`).join(''); $('hrPredlohy').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { g = PREDLOHY[+b.dataset.i][1].slice(); vybrany = -1; kresli(); } };

  function ulozene() {
    const kam = $('hrUlozene'); kam.textContent = ''; U.nast.hrebeny.forEach((h, i) => { const s = document.createElement('span'); s.className = 'cip'; const a = U.tl(h.nazev, () => { g = h.mezery.slice(); $('hrJednou').checked = !!h.jednou; vybrany = -1; kresli(); }); a.dataset.i18n = 'ne'; const b = U.tl('✕', () => { U.nast.hrebeny.splice(i, 1); U.uloz(); ulozene(); }); b.title = b.ariaLabel = T('Smazat hřeben {nazev}', { nazev: h.nazev }); s.append(a, b); kam.append(s); });
  }
  $('hrUloz').onclick = async () => { const n = await Dialog.zeptej(T('Název hřebenu'), T('Hřeben {n}', { n: U.nast.hrebeny.length + 1 })); if (!n || !n.trim()) return; const z = { nazev: n.trim().slice(0, 40), mezery: g.slice(), jednou: jednou() }, st = U.nast.hrebeny.findIndex(h => h.nazev === z.nazev); if (st >= 0) U.nast.hrebeny[st] = z; else { if (U.nast.hrebeny.length >= 30) return Dialog.info(T('Uložených hřebenů může být nejvýš 30.')); U.nast.hrebeny.push(z); } U.uloz(); ulozene(); };

  /* použije se pro nástroj, nebo pro krok, ze kterého se okno otevřelo */
  let krok = null;
  U.hreben = k => { krok = k || null; const q = k || U.nast.par.hreben; g = q.mezery ? q.mezery.slice() : (r => [r, r, r, r])(M.mez(q.roztec, 0.8, 300)); $('hrJednou').checked = !!q.jednou; vybrany = -1; ulozene(); U.otevri('dHreben'); kresli(); };
  $('hrPouzij').onclick = () => {
    const q = krok || U.nast.par.hreben; q.mezery = g.slice(); if (jednou()) q.jednou = true; else if (krok) delete q.jednou; else q.jednou = false; $('dHreben').close();
    if (krok) { q.roztec = M.mez(zaok(soucet() / g.length, 100), 0.8, 300); if (q.kde === undefined) q.kde = 0; U.zmena(); } else { U.kresliNastroje(); U.uloz(); U.kresliNad(); }
  };
  $('hrRovny').onclick = () => { const q = krok || U.nast.par.hreben; if (krok) { delete q.mezery; delete q.jednou; delete q.kde; } else { q.mezery = null; q.jednou = false; } $('dHreben').close(); if (krok) U.zmena(); else { U.kresliNastroje(); U.uloz(); U.kresliNad(); } };

  /* ---------- šablona na lištu ve skutečné velikosti: pásy po 270 mm na A4 na šířku ---------- */
  function sablona() {
    const S = soucet(), cil = jednou() ? S : Math.max(S, U.p.sirka > U.p.vyska ? U.p.vyska : U.p.sirka), pol = [0]; while (pol[pol.length - 1] < cil - 0.01 && pol.length < 400) pol.push(pol[pol.length - 1] + g[(pol.length - 1) % g.length]); const L = pol[pol.length - 1], PAS = 270, pasu = Math.ceil((L + 0.01) / PAS); let s = '';
    for (let i = 0; i < pasu; i++) {
      const y = 38 + (i % 4) * 42, od = i * PAS; if (i % 4 === 0) s += (i ? '</svg>' : '') + `<svg viewBox="0 0 297 210"><text x="13.5" y="12" font-size="5">${U.esc(T('Hřeben na mramorování, hrotů: {n}, délka {s} mm', { n: pol.length, s: cis(L) }))}</text><text x="13.5" y="19" font-size="3.4">${U.esc(T('Tiskněte ve skutečné velikosti (100 %). Kontrolní úsečka vpravo nahoře má mít přesně 50 mm.'))}</text><path d="M230 15h50M230 13v4M280 13v4"/>`;
      s += `<rect x="13.5" y="${y}" width="${Math.min(PAS, L - od)}" height="22" fill="none"/><text x="13.5" y="${y - 2}" font-size="3">${pasu > 1 ? U.esc(T('pás {a} z {b}', { a: i + 1, b: pasu })) : ''}</text>`;
      pol.forEach((x, j) => { if (x < od - 0.001 || x > od + PAS + 0.001) return; const X = 13.5 + x - od; s += `<path d="M${X} ${y + 4}v14M${X - 1.5} ${y + 11}h3"/>` + (g[j % g.length] > 3.4 || j % 5 === 0 ? `<text x="${X}" y="${y + 21.4}" font-size="2.4" text-anchor="middle">${cis(x)}</text>` : ''); });
    }
    return s + '</svg>';
  }
  $('hrTisk').onclick = () => U.tiskni(T('Hřeben na mramorování'), 'A4 landscape', 'svg{width:297mm;height:209mm;display:block;break-after:page;font-family:sans-serif}svg:last-child{break-after:auto}path,rect{stroke:#000;stroke-width:.15}', sablona());
  U.sablonaHrebenu = sablona;
})();
