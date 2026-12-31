/* Otisky prstů – strany A4 jako plátna: cvičný list, cvičný protokol a karta deseti otisků (náhled, tisk i PDF používají totéž).
   Pevná mez: žádný otisk se nevytiskne ve skutečné velikosti ani zrcadlově, vždy je aspoň ZVETSENI× větší než prst. */
(function () {
  'use strict';
  const K = OTISKY_KRESBA, D = 200 / 25.4, W = Math.round(210 * D), H = Math.round(297 * D);   // 200 dpi
  const mm = v => v * D, ZVETSENI = 1.5, mereni = [], tr = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);
  function novaStrana(cislo, titul, podtitul, znacka) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high';
    text(x, titul, 14, 16, 5.6, '700'); if (podtitul) text(x, podtitul, 14, 23, 3.4);
    text(x, znacka || 'List č. ' + cislo, 196, 16, 3.6, '400', 'right'); cara(x, 14, 26, 196, 26);
    text(x, 'Uměle vytvořené otisky, žádný nepatří skutečné osobě. Cvičení, ne expertiza.', 105, 290, 2.9, '400', 'center', '#555'); return { c, x };
  }
  function text(x, t, X, Y, v, rez, zar, b) { x.font = (rez || '400') + ' ' + mm(v) + 'px system-ui, "Segoe UI", Roboto, sans-serif'; x.textAlign = zar || 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = b || '#111'; x.fillText(t, mm(X), mm(Y)); }
  function cara(x, a, b, c, d) { x.beginPath(); x.moveTo(mm(a), mm(b)); x.lineTo(mm(c), mm(d)); x.lineWidth = mm(0.25); x.strokeStyle = '#444'; x.stroke(); }
  /* otisk do obdélníku v mm; vrací převod bodu otisku na plátno */
  function otisk(x, O, X, Y, w, h, ramec) {
    const s = Math.min(mm(w) / O.w, mm(h) / O.h), ox = mm(X) + (mm(w) - O.w * s) / 2, oy = mm(Y) + (mm(h) - O.h * s) / 2, zv = s * O.meritko / D / OTISKY.MM; if (zv < ZVETSENI) throw new Error('Otisk by se tiskl jen ' + zv.toFixed(2) + '× zvětšený'); mereni.push(zv); if (mereni.length > 500) mereni.shift(); x.drawImage(K.obraz(O), ox, oy, O.w * s, O.h * s);
    if (ramec !== false) { x.lineWidth = mm(0.2); x.strokeStyle = '#888'; x.strokeRect(ox, oy, O.w * s, O.h * s); } const k = s * O.meritko; return (a, b) => [ox + a * k, oy + b * k];
  }
  const sing = (x, O, p, k) => { O.jadra.filter(b => b.videt).forEach(b => K.jadro(x, ...p(b.x, b.y), k)); O.delty.filter(b => b.videt).forEach(b => K.delta(x, ...p(b.x, b.y), k)); };
  const ZAVERY = { shoda: 'shoda', vylouceni: 'vyloučení', nepr: 'neprůkazné' };

  /* ulohy = výsledky workeru; vrací pole pláten: nejdřív zadání, pak řešení */
  function strany(cislo, ulohy, reseni, znacka) {
    const strana = (c, titul, podtitul) => novaStrana(c, titul, podtitul, znacka);
    const S = [], R = [], po = d => ulohy.filter(u => u.druh === d);
    const V = po('vzor'), L = po('linie'), M = po('markanty'), P = po('porovnani');
    for (let i = 0; i < V.length; i += 6) {
      const c = V.slice(i, i + 6), s = strana(cislo, 'Určete vzor', 'Napište vzor a počet delt. Vyznačte jádro a deltu.'), r = strana(cislo, 'Řešení: vzory', 'Kroužek s křížkem je jádro, trojúhelník je delta.');
      c.forEach((u, j) => { const X = 14 + (j % 3) * 62, Y = 32 + (j >> 1 > 0 && j > 2 ? 1 : 0) * 126; for (const [q, re] of [[s, 0], [r, 1]]) { const p = otisk(q.x, u.otisk, X, Y, 58, 78); text(q.x, String(i + j + 1), X + 2, Y + 6, 4.4, '700'); if (re) { sing(q.x, u.otisk, p, 1.5); text(q.x, K.TYPY[u.typ].nazev, X, Y + 86, 3.8, '700'); text(q.x, K.TYPY[u.typ].delt, X, Y + 92, 3.2); } else { text(q.x, 'Vzor', X, Y + 88, 3.4); cara(q.x, X + 10, Y + 88.5, X + 58, Y + 88.5); text(q.x, 'Delt', X, Y + 98, 3.4); cara(q.x, X + 10, Y + 98.5, X + 58, Y + 98.5); } } });
      S.push(s.c); R.push(r.c);
    }
    for (let i = 0; i < L.length; i += 2) {
      const s = strana(cislo, 'Spočítejte linie', 'Kolik linií protne nebo se dotkne úsečky mezi deltou a jádrem? Delta a jádro se nepočítají.'), r = strana(cislo, 'Řešení: počet linií', 'Tečky označují započítané linie. Rozdíl jedné linie je v pořádku.');
      L.slice(i, i + 2).forEach((u, j) => { const X = 14 + j * 93, Y = 34, O = u.otisk, po = O.pocitani; for (const [q, re] of [[s, 0], [r, 1]]) {
        const p = otisk(q.x, O, X, Y, 89, 119); text(q.x, String(i + j + 1), X + 3, Y + 8, 5, '700'); K.usecka(q.x, p(po.D.x, po.D.y), p(po.C.x, po.C.y), null, 2.2); K.jadro(q.x, ...p(po.C.x, po.C.y), 1.6); K.delta(q.x, ...p(po.D.x, po.D.y), 1.6);
        if (re) { po.pruseciky.forEach(b => { const a = p(b.x, b.y); q.x.fillStyle = K.BARVY.moje; q.x.beginPath(); q.x.arc(a[0], a[1], 5, 0, 7); q.x.fill(); }); text(q.x, 'Počet linií: ' + u.pocet, X, Y + 130, 4.4, '700'); text(q.x, K.TYPY[u.typ].nazev, X, Y + 137, 3.4); } else { text(q.x, 'Počet linií', X, Y + 130, 3.8); cara(q.x, X + 22, Y + 130.5, X + 60, Y + 130.5); } } });
      S.push(s.c); R.push(r.c);
    }
    M.forEach((u, i) => {
      const O = u.otisk, s = strana(cislo, 'Najděte markanty', u.jenZakladni ? 'Zakroužkujte konce a vidlice a očíslujte je.' : 'Zakroužkujte markanty, očíslujte je a do tabulky napište jejich druh.'), r = strana(cislo, 'Řešení: markanty', 'Vyznačené jsou čitelné markanty podle předlohy.');
      otisk(s.x, O, 25, 32, 160, 184); const p = otisk(r.x, O, 25, 32, 160, 184), c = O.markanty.filter(m => m.citelny);
      for (let k = 0; k < 20; k++) { const X = 14 + Math.floor(k / 5) * 47, Y = 228 + (k % 5) * 11; text(s.x, (k + 1) + '.', X, Y, 3.4); cara(s.x, X + 7, Y + 0.6, X + 41, Y + 0.6); }
      c.forEach((m, k) => { K.znacka(r.x, ...p(m.x, m.y), K.BARVY.ok, k + 1, 2.2); if (k < 24) { text(r.x, (k + 1) + '.', 14 + Math.floor(k / 6) * 47, 226 + (k % 6) * 9.5, 3.4); text(r.x, K.DRUHY[m.druh].kratce, 21 + Math.floor(k / 6) * 47, 226 + (k % 6) * 9.5, 3.4); } }); S.push(s.c); R.push(r.c);
    });
    P.forEach((u, i) => {
      const s = strana(cislo, 'Porovnejte stopu s kontrolními otisky', 'Očíslujte odpovídající markanty a u každého otisku zakroužkujte závěr.'), r = strana(cislo, 'Řešení: porovnání', 'Čitelné markanty stopy: ' + u.pocet);
      const n = u.kandidati.length, w = n === 2 ? 80 : 58, h = w * 4 / 3;
      for (const [q, re] of [[s, 0], [r, 1]]) {
        const p = otisk(q.x, u.stopa, 55, 32, 100, 112); text(q.x, 'Stopa', 57, 38, 4, '700', 'left', u.stopa.volby.prostredi === 'svetly' ? '#fff' : '#111'); const id = new Map(); let k = 0;
        const K2 = u.kandidati.find(q => q.stejny); if (re && K2) for (const m of u.stopa.markanty) if (m.citelny && K2.otisk.markanty[m.id].citelny) id.set(m.id, ++k); if (re) for (const [a, b] of id) { const m = u.stopa.markanty[a]; K.znacka(q.x, ...p(m.x, m.y), K.BARVY.ok, b, 1.5); }
        u.kandidati.forEach((d, j) => { const X = 14 + j * (n === 2 ? 100 : 62), Y = 154, pk = otisk(q.x, d.otisk, X, Y, w, h); text(q.x, 'ABC'[j], X + 2, Y + 6, 4.6, '700'); const Yt = Y + h + 7;
          if (!re) { ['shoda', 'vyloučení', 'neprůkazné'].forEach((t, m) => text(q.x, t, X, Yt + m * 7, 3.6)); }
          else { if (d.stejny) for (const [a, b] of id) { const m = d.otisk.markanty[a]; K.znacka(q.x, ...pk(m.x, m.y), K.BARVY.ok, b, 0.95); } text(q.x, d.stejny ? 'Stejný prst' : 'Jiný prst', X, Yt, 3.8, '700'); text(q.x, 'Správný závěr:', X, Yt + 7, 3.4); text(q.x, ZAVERY[OTISKY_CVICENI.spravnyZaver(u, j)], X, Yt + 13, 3.6, '700'); } });
      }
      S.push(s.c); R.push(r.c);
    });
    return reseni === false ? S : S.concat(R);
  }
  /* odstavec: přeloží se celý a teprve potom se zalomí; vrací y pod posledním řádkem */
  function odstavec(x, t, X, Y, sirka, v, rez, radek) {
    x.font = (rez || '400') + ' ' + mm(v) + 'px system-ui, "Segoe UI", Roboto, sans-serif'; let r = ''; const ven = []; for (const s of tr(t).split(' ')) { const n = r ? r + ' ' + s : s; if (r && x.measureText(n).width > mm(sirka)) { ven.push(r); r = s; } else r = n; } if (r) ven.push(r);
    ven.forEach((q, i) => text(x, q, X, Y + i * (radek || v * 1.45), v, rez)); return Y + ven.length * (radek || v * 1.45);
  }
  const nadpis = (x, t, X, Y) => { text(x, t, X, Y, 4.4, '700'); return Y + 6; };
  const OMEZENI = [
    'Protokol vznikl ve výuce na uměle vytvořených otiscích. Není to znalecký posudek a nic nedokazuje.',
    'Závěr shoda znamená, že si znaky odpovídají a žádný rozdíl nezůstal nevysvětlený. Neznamená, že byli vyloučeni všichni ostatní lidé na světě.',
    'I zkušení examinátoři se mýlí: v pokusu z roku 2011 mylně vyloučili správný otisk v 7,5 % případů a mylně ztotožnili cizí v 0,1 %.',
    'Změny rozboru po pohledu na kontrolní otisk je třeba zapsat zvlášť, protože je mohl ovlivnit.'
  ];
  /* d = {u: zadání, o: odpověď, v: vyhodnocení nebo null, over: srovnání nebo null, pravda, znacka, datum, uroven, tridy, zavery} */
  function protokol(d) {
    const { u, o, v } = d, P = 'ABC', S = [], strana = novaStrana, s = strana('', 'Cvičný protokol o porovnání stopy', 'Postup ACE-V: rozbor, porovnání, vyhodnocení, ověření', d.znacka), x = s.x, R = o.zn.filter(z => !z.d), L = 118;
    const znacky = (x, p, k) => o.zn.forEach((z, i) => K.znacka(x, ...p(z.x, z.y), z.d ? K.BARVY.nahoda : z.j ? K.BARVY.moje : K.BARVY.chybi, i + 1, k, !z.j || !!z.d));
    text(x, 'Datum', 14, 34, 3.4); text(x, d.datum, 32, 34, 3.4, '700'); text(x, 'Úroveň', 70, 34, 3.4); text(x, d.uroven, 86, 34, 3.4, '700'); text(x, 'Zpracoval', 124, 34, 3.4); cara(x, 142, 34.6, 196, 34.6);
    let y = nadpis(x, '1. Rozbor stopy', 14, 45); znacky(x, otisk(x, u.stopa, 14, 49, 98, 113), 1.5); y = 53;
    for (const [n, h] of [['Značek celkem', R.length], ['z toho jistých', R.filter(z => z.j).length], ['z toho nejistých', R.filter(z => !z.j).length], ['Doplněno po otevření otisků', o.zn.length - R.length]]) { text(x, n, L, y, 3.4); text(x, String(h), 196, y, 3.4, '700', 'right'); y += 6; }
    text(x, 'Stopa je podle rozboru', L, y + 1, 3.4); y = odstavec(x, d.tridy[o.trida], L, y + 7, 78, 3.8, '700') + 3; y = odstavec(x, 'Rozbor byl uzavřen dřív, než se otevřely kontrolní otisky. Potom už nešlo žádnou jeho značku změnit.', L, y, 78, 3.2) + 3;
    for (const [b, t, c] of [[K.BARVY.moje, 'jistá značka', 0], [K.BARVY.chybi, 'nejistá značka', 1], [K.BARVY.nahoda, 'doplněná později', 1]]) { K.znacka(x, mm(L + 3), mm(y), b, '', 0.9, c); text(x, t, L + 9, y + 1.2, 3.2); y += 7; }
    y = nadpis(x, '2. Porovnání a vyhodnocení', 14, 174); const sl = [14, 43, 60, 94, 128, 166]; ['Kontrolní otisk', 'Dvojic', 'z toho doplněných', 'Vysvětl. rozdílů', 'Nevysvětl. rozdílů', 'Závěr'].forEach((t, i) => text(x, t, sl[i], y, 2.8, '700')); cara(x, 14, y + 1.6, 196, y + 1.6); y += 7;
    u.kandidati.forEach((k, i) => { [P[i], o.dv[i].length, o.dv[i].filter(q => o.zn[q.z].d).length, o.ne[i].filter(q => q.v).length, o.ne[i].filter(q => !q.v).length].forEach((t, j) => text(x, String(t), sl[j], y, 3.6)); text(x, d.zavery[o.zaver[i]], sl[5], y, 3.6, '700'); cara(x, 14, y + 2, 196, y + 2); y += 7; });
    y = nadpis(x, '3. Ověření', 14, y + 6); y = odstavec(x, d.over ? (d.over.kdo === 'jiny' ? 'Slepé ověření provedl jiný člověk, který závěr neznal.' : 'Slepé ověření provedl týž člověk s odstupem, bez zobrazení původního závěru. Nezávislého znalce to nenahrazuje.') : 'Ověření zatím neproběhlo.', 14, y, 182, 3.4); if (d.over) { text(x, `Shodných závěrů: ${d.over.s.filter(q => q.shoda).length} z ${d.over.s.length}`, 14, y, 3.6, '700'); y += 6; }
    y = nadpis(x, '4. Omezení závěru', 14, y + 4); for (const t of OMEZENI) { text(x, '•', 14, y, 3.2); y = odstavec(x, t, 18, y, 178, 3.2) + 1.2; } S.push(s.c);
    u.kandidati.forEach((k, i) => {
      if (!o.dv[i].length && !o.ne[i].length) return; const q = strana('', 'Porovnání s kontrolním otiskem ' + P[i], 'Stejné číslo označuje dvojici. Křížek označuje místo, které nesedí.', d.znacka), pa = otisk(q.x, u.stopa, 14, 34, 86, 99), pb = otisk(q.x, k.otisk, 108, 34, 88, 118); text(q.x, 'Stopa', 14, 31.5, 3.6, '700'); text(q.x, 'Kontrolní otisk ' + P[i], 108, 31.5, 3.6, '700');
      o.dv[i].forEach((e, j) => { const z = o.zn[e.z], b = z.d ? K.BARVY.nahoda : K.BARVY.moje; K.znacka(q.x, ...pa(z.x, z.y), b, j + 1, 1.3, !!z.d); K.znacka(q.x, ...pb(e.b.x, e.b.y), b, j + 1, 1.05, !!z.d); }); o.ne[i].forEach(e => { const z = o.zn[e.z]; K.znacka(q.x, ...pa(z.x, z.y), K.BARVY.spatne, '✗', 1.3, !!e.v); });
      let Y = 164; for (const [n, h] of [['Dvojice zapsané už v rozboru', o.dv[i].filter(e => !o.zn[e.z].d).length], ['Dvojice doplněné po otevření otisku', o.dv[i].filter(e => o.zn[e.z].d).length], ['Rozdíly označené za vysvětlitelné', o.ne[i].filter(e => e.v).length], ['Nevysvětlené rozdíly', o.ne[i].filter(e => !e.v).length]]) { text(q.x, n, 14, Y, 3.6); text(q.x, String(h), 100, Y, 3.6, '700', 'right'); Y += 7; }
      text(q.x, 'Závěr', 14, Y + 3, 3.6); text(q.x, d.zavery[o.zaver[i]], 100, Y + 3, 4.2, '700', 'right'); text(q.x, 'Odůvodnění', 14, Y + 14, 3.6, '700'); for (let j = 0; j < 7; j++) cara(q.x, 14, Y + 24 + j * 9, 196, Y + 24 + j * 9); S.push(q.c);
    });
    if (v && d.pravda) {
      const q = strana('', 'Vyhodnocení proti pravdě', 'Program otisky vytvořil, proto ví, který prst stopu zanechal. Skutečný znalec tuto stranu nikdy nedostane.', d.znacka), p = otisk(q.x, u.stopa, 14, 32, 120, 138); u.stopa.markanty.filter(m => m.citelny).forEach((m, i) => K.znacka(q.x, ...p(m.x, m.y), K.BARVY.ok, i + 1, 1.5));
      text(q.x, 'Čitelné markanty', 140, 38, 3.4); text(q.x, String(v.celkem), 196, 38, 3.6, '700', 'right'); text(q.x, 'Nalezeno v rozboru', 140, 45, 3.4); text(q.x, String(v.nalezeno), 196, 45, 3.6, '700', 'right'); text(q.x, 'Výsledek', 140, 52, 3.4); text(q.x, v.body + ' %', 196, 52, 3.6, '700', 'right');
      let Y = 184; ['Kontrolní otisk', 'Skutečnost', 'Váš závěr', 'Správný závěr'].forEach((t, i) => text(q.x, t, [14, 54, 104, 154][i], Y, 3.2, '700')); cara(q.x, 14, Y + 1.8, 196, Y + 1.8); Y += 8; v.zavery.forEach((z, i) => { [P[i], z.stejny ? 'Stejný prst' : 'Jiný prst', d.zavery[z.zaver], d.zavery[z.spravne]].forEach((t, j) => text(q.x, t, [14, 54, 104, 154][j], Y, 3.6)); cara(q.x, 14, Y + 2, 196, Y + 2); Y += 8; }); S.push(q.c);
    }
    return S;
  }
  /* karta deseti otisků; na skutečné kartě jsou otisky 1 : 1, tady schválně ne */
  function karta(u, znacka, reseni) {
    const N = OTISKY_KARTA.PRSTY, strana = novaStrana, s = strana('', 'Cvičná karta deseti otisků', 'Umělá osoba. Otisky jsou zvětšené, ne ve skutečné velikosti.', znacka), x = s.x;
    [['Pravá ruka', 0, 34], ['Levá ruka', 5, 97]].forEach(([t, a, Y]) => { text(x, t, 14, Y, 4, '700'); for (let i = 0; i < 5; i++) { const X = 14 + i * 36.6; otisk(x, u.otisky[a + i], X, Y + 3, 35, 46.6); text(x, a + i + 1 + '.', X, Y + 54, 3.2, '700'); text(x, N[a + i], X + (a + i === 9 ? 8 : 6), Y + 54, 2.9); } });
    text(x, 'Stopa', 14, 164, 4, '700'); otisk(x, u.stopa, 14, 167, 98, 113); let Y = odstavec(x, 'Který prst z karty stopu zanechal? Nemusí to být žádný. Rozhodněte podle markantů, ne podle celkového vzoru.', 122, 172, 74, 3.6) + 6; for (const t of ['Prst', 'Závěr', 'Počet dvojic']) { text(x, t, 122, Y, 3.6); cara(x, 152, Y + 0.6, 196, Y + 0.6); Y += 11; }
    if (!reseni) return [s.c]; const q = strana('', 'Řešení: karta deseti otisků', '', znacka), p = otisk(q.x, u.stopa, 14, 34, 86, 99), sp = OTISKY_KARTA.spravne(u), m = u.stopa.markanty.filter(m => m.citelny && (u.kde < 0 || u.otisky[u.kde].markanty[m.id].citelny)); m.forEach((e, i) => K.znacka(q.x, ...p(e.x, e.y), K.BARVY.ok, i + 1, 1.3));
    if (u.kde >= 0) { const b = otisk(q.x, u.otisky[u.kde], 108, 34, 88, 118); m.forEach((e, i) => { const g = u.otisky[u.kde].markanty[e.id]; K.znacka(q.x, ...b(g.x, g.y), K.BARVY.ok, i + 1, 1.05); }); }
    text(q.x, 'Stopu zanechal', 14, 166, 3.6); text(q.x, u.kde >= 0 ? N[u.kde] : 'nikdo z této karty', 60, 166, 4, '700'); text(q.x, 'Správný závěr:', 14, 174, 3.6); text(q.x, typeof sp === 'number' ? N[sp] : sp === 'zadny' ? 'nikdo z této karty' : 'neprůkazné', 60, 174, 4, '700'); text(q.x, 'Čitelné markanty stopy: ' + u.pocet, 14, 182, 3.6); return [s.c, q.c];
  }
  window.OTISKY_LIST = { strany, protokol, karta, OMEZENI, ZAVERY, ZVETSENI, mereni };
})();
