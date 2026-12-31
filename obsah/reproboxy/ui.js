/* ============================================================
   Reproboxy na míru – ovládání stránky. Stav P = {verze, nazev, menice: [vlastní], navrhy: [N…], akt, mistnost, mereni: {basF, basZ, vysF, vysZ}, ceny}.
   Místnost, stavba, měření a návrhář jsou v ui_dalsi.js (volá se odsud jako REPRO_DALSI).
   Formulář: pole s data-c="cesta" patří k aktivnímu návrhu, data-kdyz="cesta=hodnota" (& a, | nebo) řídí viditelnost.
   ============================================================ */
(function () {
  'use strict';
  const R = window.REPRO, B = window.REPRO_BEDNA, PR = window.REPRO_PRIKLADY, G = window.REPRO_GRAFY, VY = window.REPRO_VYKRES, F = B.F, PO = window.REPRO_POSLECH, ME = window.REPRO_MERENI, PS = window.REPRO_PROSTOR;
  const $ = (id) => document.getElementById(id), $$ = (s, r = document) => [...r.querySelectorAll(s)], KLIC = 'webapp_reproboxy', KLIC_MOJE = 'webapp_reproboxy_projekty', KLIC_GUI = 'webapp_reproboxy_gui', NEJVIC = 6;
  const vz = R.vzduch(20), tr = (s) => (window.I18N && I18N.preloz ? I18N.preloz(s) : s), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const vezmi = (o, c) => c.split('.').reduce((a, k) => (a == null ? a : a[k]), o), poloz = (o, c, v) => { const k = c.split('.'), l = k.pop(); k.reduce((a, x) => a[x] || (a[x] = {}), o)[l] = v; }, kopie = PR.kopie;
  const cti = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, pis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { if (!hlaseno || k === KLIC_MOJE) { hlaseno = true; Dialog.chyba('Prohlížeč nedovolil uložit data (úložiště je plné nebo zakázané). Návrh si uložte do souboru.'); } return false; } }; let hlaseno = false;
  const ctiMoje = () => { const s = cti(KLIC_MOJE); return Array.isArray(s) ? s.filter((q) => q && q.p && Array.isArray(q.p.navrhy)) : []; };
  const GUI = Object.assign({ zalozka: 'krivky', velky: '' }, cti(KLIC_GUI));

  const dalsi2 = window.REPRO_DALSI({ $, $$, R, B, PR, G, F, ME, PS, PO, vz, tr, esc, kopie, zmen: (...a) => zmen(...a), vypocet: (n) => vypocet(n), N: () => N(), P: () => P, menic: (n) => menic(n), menice: () => menice(), normalizuj: (v) => normalizuj(v), barvy: (p) => barvy(p), volne: (t) => volne(t), NEJVIC,
    spany: (v) => spany(v), soucastky: (V) => soucastky(V), vyhTabulka: (V) => vyhTabulka(V), ohybNavrhu: (...a) => ohybNavrhu(...a), scena: () => pripojScenu(), sBednou: (f) => sBednou(f), stahni: (...a) => stahni(...a), soubor: (p) => soubor(p), csv: (r) => csv(r), cz: (x, d) => cz(x, d), jmeno: () => jmeno(), dnes: () => dnes(), TYPY: () => TYPY, barva: (n) => barva(n) });

  /* ============================================================ stav ============================================================ */
  const TYPY = { uzavrena: 'uzavřená', reflex: 'bassreflex', pasivni: 'pasivní zářič', pasmova: 'pásmová propust' }, TYPY_POPIS = { uzavrena: 'Nejjednodušší stavba, snese nepřesnost.', reflex: 'Hlubší bas, ladí se nátrubkem.', pasivni: 'Jako bassreflex, ale bez foukání. Ladí se závažím.', pasmova: 'Jen pro subwoofer: měnič je uvnitř, hraje nátrubek.' };
  let P, zpet = [], znovu = [], posledni = '', cas = 0;
  /** Načtený projekt doplní o chybějící pole a srovná typy a meze podle formuláře. */
  function normalizuj(v) {
    const p = { verze: 1, nazev: String((v && v.nazev) || '').slice(0, 80), menice: [], navrhy: [], akt: 0 };
    for (const m of (v && Array.isArray(v.menice) ? v.menice : []).slice(0, 60)) if (m && typeof m === 'object') p.menice.push(doplnMenic(m));
    for (const n of (v && Array.isArray(v.navrhy) ? v.navrhy : []).slice(0, NEJVIC)) {
      if (!n || typeof n !== 'object') continue; const N = PR.novyNavrh(), projdi = (vzor, z) => { for (const k in vzor) { const h = z && z[k]; if (h == null) continue; if (typeof vzor[k] === 'object') { if (typeof h === 'object') projdi(vzor[k], h); } else if (typeof vzor[k] === typeof h && (typeof h !== 'number' || isFinite(h))) vzor[k] = h; } };
      projdi(N, n); N.kroky = N.kroky.slice(0, 200); if (n.vyh && n.vyh.hodnoty && typeof n.vyh.hodnoty === 'object') for (const k in n.vyh.hodnoty) if (/^([dh][0-3]|z[rc]|r[sp]|obr)$/.test(k) && R.kladne(n.vyh.hodnoty[k])) N.vyh.hodnoty[k] = n.vyh.hodnoty[k]; if (Number.isInteger(n.barva)) N.barva = n.barva % NEJVIC; N.nazev = N.nazev.slice(0, 60);
      for (const e of $$('#panel [data-c]')) { const h = vezmi(N, e.dataset.c); if (e.type === 'number') { if (e.min !== '' && h < +e.min) poloz(N, e.dataset.c, +e.min); if (e.max !== '' && h > +e.max) poloz(N, e.dataset.c, +e.max); } else if (e.tagName === 'SELECT' && e.options.length && e.id !== 'menic' && ![...e.options].some((o) => o.value === String(h))) poloz(N, e.dataset.c, vezmi(PR.NAVRH, e.dataset.c)); }
      N.ks = Math.max(1, Math.round(N.ks)); if (!Object.keys(TYPY).includes(N.typ)) N.typ = 'reflex'; if (![...p.menice, ...PR.MENICE].some((m) => m.id === N.menic)) N.menic = PR.MENICE[2].id; p.navrhy.push(N);
    }
    if (!p.navrhy.length) p.navrhy = PR.SESTAVY[0].navrhy.map(PR.novyNavrh); p.akt = Math.max(0, Math.min(p.navrhy.length - 1, (v && v.akt) | 0)); barvy(p); dalsi2.normalizuj(p, v || {}); return p;
  }
  function barvy(p) { const uz = new Set(); for (const n of p.navrhy) { if (!Number.isInteger(n.barva) || uz.has(n.barva)) { let b = 0; while (uz.has(b) || p.navrhy.some((q) => q !== n && q.barva === b)) b++; n.barva = b; } uz.add(n.barva); } }
  function doplnMenic(m) {
    const o = { id: String(m.id || 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), nazev: String(m.nazev || tr('Můj reproduktor')).slice(0, 60) }; for (const k of ['fs', 'qms', 'qes', 'vas', 'sd', 're', 'z', 'le', 'xmax', 'pmax', 'vnejsi', 'vyrez', 'hloubka', 'objem', 'hmot']) { const x = +m[k]; o[k] = isFinite(x) && x > 0 ? x : 0; }
    const d = 2 * Math.sqrt(o.sd / Math.PI) * 10 || 100; if (!o.vnejsi) o.vnejsi = Math.round(d * 1.34); if (!o.vyrez) o.vyrez = Math.round(d * 1.12); if (!o.hloubka) o.hloubka = Math.round(d * 0.55); if (!o.z) o.z = Math.round((o.re || 6) * 1.3); return o;
  }
  const N = () => P.navrhy[P.akt], menice = () => [...P.menice, ...PR.MENICE], menic = (n) => menice().find((m) => m.id === n.menic) || PR.MENICE[2];
  function zmen(f, slouc) {
    const pred = JSON.stringify(P); f(); const po = JSON.stringify(P); if (pred === po) return; const ted = Date.now();
    if (!slouc || slouc !== posledni || ted - cas > 900) { zpet.push(pred); if (zpet.length > 100) zpet.shift(); } posledni = slouc || ''; cas = ted; znovu = []; uloz(); prekresli();
  }
  function krok(z, d) { if (!z.length) return; d.push(JSON.stringify(P)); P = JSON.parse(z.pop()); posledni = ''; uloz(); prekresli(); }
  let casU; const uloz = () => { clearTimeout(casU); casU = setTimeout(zapis, 300); }, zapis = () => { clearTimeout(casU); casU = 0; pis(KLIC, P); };
  addEventListener('pagehide', () => { if (casU) zapis(); });     // beze změny nic nezapisovat, přepsala by se práce z druhého okna

  /* ============================================================ výpočet ============================================================ */
  const pamet = new Map();
  /** Vše o jednom návrhu (s pamětí podle obsahu návrhu a měniče). */
  function vypocet(n) {
    const ts = menic(n), kl = JSON.stringify([n, ts, n.vyh.mereni && P.mereni ? P.mereni.id : 0], (k, v) => (['nazev', 'barva', 'skryty', 'kroky'].includes(k) ? undefined : v)); if (pamet.has(kl)) return pamet.get(kl); n = kopie(n);   // návrh se dál mění, v paměti musí zůstat ten spočtený
    const m1 = R.menic(ts, vz), m = R.skupina(m1, n.pocet, n.zapojeni, n.iso), bed = B.spocti(n, ts, vz), dD = bed.chyba && (n.typ === 'reflex' || n.typ === 'pasmova') ? B.natrubek(Object.assign({ vyplnK: B.VYPLN[n.vypln].k }, n), n.vb, 200, vz) : bed.P;
    const S = R.soustava(m, Object.assign({}, n, { vypln: B.VYPLN[n.vypln].k, sp: dD ? dD.S : 0 }), vz); if (n.prostor === 'volne') S.K = tabulka(ohybNavrhu(n, ts, bed));
    const U = R.souhrn(S, n.fmin), K = R.krivky(S, 10, 1000, 300);
    const V = { n, ts, m1, m, S, U, K, bed, nat: dD, nalezy: B.kontroly(n, ts, m, S, U, bed.chyba ? null : bed, vz) }; if (bed.chyba) V.nalezy.unshift({ u: 'chyba', t: bed.chyba, r: 'Upravte rozměry, objem nebo nátrubek.' });
    V.vyh = n.vyskac.je && n.vyh.je && n.typ !== 'pasmova' ? vyhybka(V) : null; if (V.vyh) { const p = V.nalezy.findIndex((q) => q.u !== 'chyba' && q.u !== 'pozor'); V.nalezy.splice(p < 0 ? V.nalezy.length : p, 0, ...B.kontrolaVyhybky(V.vyh.zMin.z, V.vyh.zMin.f)); } if (pamet.size > 40) pamet.clear(); pamet.set(kl, V); return V;
  }
  /** Ohyb kolem čela pro prvky, které na něm hrají basy (průměr přes více měničů). */
  function ohybNavrhu(n, ts, b) {
    if (b.chyba) return () => [0.5, 0]; const q = n.typ === 'pasmova' ? [...b.roz.celo, ...b.roz.zada].filter((c) => c.druh === 'natrubek') : b.roz.celo.filter((c) => c.druh === 'bas'), r = n.typ === 'pasmova' ? n.port.d / 2 : 10 * Math.sqrt(ts.sd / Math.PI);
    const f = (q.length ? q : [{ x: b.W / 2, y: b.H / 6 }]).map((c) => PS.ohyb({ W: b.W, H: b.H, x: c.x, y: c.y, r }, vz)); return (x) => { const s = f.map((g) => g(x)).reduce(R.K.plus); return [s[0] / f.length, s[1] / f.length]; };
  }
  /** Hladká funkce kmitočtu předpočítaná do tabulky 5–1100 Hz (kreslí se z ní stovky bodů). */
  function tabulka(f) { const n = 260, l0 = Math.log(5), k = (n - 1) / (Math.log(1100) - l0), t = R.rada(5, 1100, n).map(f); return (x) => { const u = Math.max(0, Math.min(n - 1.001, (Math.log(x) - l0) * k)), i = Math.floor(u), a = u - i; return [t[i][0] + (t[i + 1][0] - t[i][0]) * a, t[i][1] + (t[i + 1][1] - t[i][1]) * a]; }; }
  /** Součástky podle tabulky výhybek (bez ručních úprav). */
  function vyhTabulka(V) {
    const y = V.n.vyh, zok = (q) => q.map((p) => (y.rady && p.druh === 'C' ? Object.assign({}, p, { h: R.vyrabena(p.h) }) : p));
    const zob = y.zobel && V.m.le ? R.zobel(V.m.re, V.m.le * 1000) : null, Rb = zob ? V.m.re : R.K.abs(R.bod(V.S, y.f).Zvc), dolni = zok(R.vyhybka(y.typ, 'dolni', y.f, Rb)), horni = zok(R.vyhybka(y.typ, 'horni', y.f, y.rv)), lp = y.utlum > 0 ? R.lpad(y.rv, y.utlum) : null; if (zob && y.rady) zob.c = R.vyrabena(zob.c);
    return { dolni, horni, zobel: zob, lpad: lp, obratit: y.typ === 'lr2' || y.typ === 'bw2', Rb };
  }
  function vyhybka(V) {
    const y = V.n.vyh, o = ME.kopie(vyhTabulka(V)), Rb = vyhTabulka(V).Rb, k = ME.klice(o); o.zmeneno = false; for (const q of k) if (R.kladne(y.hodnoty[q])) { ME.pis(o, q, y.hodnoty[q]); o.zmeneno = true; } if (y.hodnoty.obr) { o.zmeneno = o.zmeneno || o.obratit !== (y.hodnoty.obr === 2); o.obratit = y.hodnoty.obr === 2; }
    Object.assign(o, { nazev: R.TYPY_VYH[y.typ].nazev, f: y.f, Rb, mer: y.mereni ? dalsi2.zMereni() : null });
    // zátěže a křivky měničů: z měření, jinak vypočtená impedance basu a odpor výškového (za útlumem 0 dB = úroveň basu)
    const m = o.mer && !o.mer.chybi ? o.mer : null, zv = Math.pow(10, y.utlum / 20); o.D = { Zb: m && m.Zb || ((f) => R.bod(V.S, f).Zvc), Zv: m && m.Zv || (() => [y.rv, 0]), Fb: m ? m.Fb : () => [1, 0], Fv: m ? m.Fv : () => [zv, 0], dz: m ? y.dz : 0, c: vz.c };
    o.pasmo = [Math.max(150, y.f / 6), Math.min(18000, y.f * 5)]; o.roz = ME.rozbor(o, o.D, y.f, ...o.pasmo);
    o.b = R.rada(100, 20000, 200).map((f) => { const q = ME.spoj(o, o.D, f), d = (x) => R.db(R.K.abs(x)); return { f, d: d(q.b), h: d(q.h), s: d(q.s), z: R.K.abs(q.z), rb: d(o.D.Fb(f)), rv: d(o.D.Fv(f)) }; });
    o.zMin = o.b.reduce((a, q) => (q.z < a.z ? q : a)); o.ztraty = ME.ztraty(o, o.D, V.S.Vg); return o;
  }

  /* ============================================================ formulář ============================================================ */
  const plati = (podm) => podm.split('|').some((q) => q.split('&').every((c) => { const [, a, op, b] = c.match(/^(.+?)(!?=)(.*)$/), h = String(vezmi(N(), a)); return op === '=' ? h === b : h !== b; }));
  const MEZE_TAH = { vb: () => { const v = menic(N()).vas * N().pocet; return [Math.max(0.3, v / 25), Math.min(1000, Math.max(v * 2.5, 5))]; }, fb: () => { const f = menic(N()).fs; return [Math.max(8, f * 0.4), Math.min(250, f * 2.2)]; } };
  function formular() {
    const n = N(), sel = $('menic'), sk = (nazev, m) => `<optgroup label="${esc(nazev)}">${m.map((q) => `<option value="${esc(q.id)}"${m === P.menice ? ' data-i18n="ne"' : ''}>${esc(q.nazev)}</option>`).join('')}</optgroup>`;
    sel.innerHTML = (P.menice.length ? sk('Moje reproduktory', P.menice) : '') + sk('Vzory (vymyšlené hodnoty)', PR.MENICE);
    for (const e of $$('#panel [data-c]')) { const h = vezmi(n, e.dataset.c); if (e.type === 'checkbox') e.checked = !!h; else if (e !== document.activeElement || e.tagName === 'SELECT') e.value = typeof h === 'number' ? +h.toFixed(3) : h; }
    for (const e of $$('#panel [data-kdyz]')) e.hidden = !plati(e.dataset.kdyz);
    for (const e of $$('#panel [data-typ-bedny]')) e.setAttribute('aria-pressed', e.dataset.typBedny === n.typ);
    $('typInfo').textContent = TYPY_POPIS[n.typ]; $('vbPopis').textContent = n.typ === 'pasmova' ? 'Uzavřená komora za měničem (l)' : 'Čistý objem (l)';
    for (const e of $$('#panel [data-tah]')) { const [a, b] = MEZE_TAH[e.dataset.tah](); if (e !== document.activeElement) e.value = Math.round(1000 * Math.log(n[e.dataset.tah] / a) / Math.log(b / a)); }
  }
  $('panel').addEventListener('input', (e) => {
    const t = e.target; if (t.dataset.tah) { const c = t.dataset.tah, [a, b] = MEZE_TAH[c](), h = a * Math.pow(b / a, t.value / 1000); zmen(() => { N()[c] = +h.toPrecision(3); }, 'tah-' + c); return; }
    const c = t.dataset.c; if (!c) return; let h = t.type === 'checkbox' ? t.checked : t.type === 'number' || t.dataset.typ === 'cislo' ? parseFloat(t.value) : t.value; if (typeof h === 'number' && !isFinite(h)) return; if (c === 'ks') h = Math.max(1, Math.round(h));
    zmen(() => { poloz(N(), c, h); if (c === 'vypln') N().qmc = B.VYPLN[h].qmc; if (/^vyh\.(typ|f|rv|utlum|zobel|rady)$/.test(c)) N().vyh.hodnoty = {}; if (c === 'pz.vzor') { if (h !== 'vlastni') N().pz = PR.zaric(h, { n: N().pz.n, kde: N().pz.kde }); } else if (/^pz\.(?!n$|kde$)/.test(c)) N().pz.vzor = 'vlastni'; if (c === 'bedna.rezim' && h !== 'pomer') { const b = vypocet(vyberPred()).bed; if (!b.chyba) Object.assign(N().bedna, { sirka: b.W, vyska: b.H, hloubka: b.D }); } }, t.tagName === 'SELECT' || t.type === 'checkbox' ? '' : c);
  });
  const vyberPred = () => { const n = kopie(N()); n.bedna.rezim = predRezim; return n; }; let predRezim = 'pomer';
  $('panel').addEventListener('change', (e) => { if (e.target.type === 'number') formular(); });
  $('panel').addEventListener('click', (e) => { const b = e.target.closest('[data-typ-bedny]'); if (b && b.dataset.typBedny !== N().typ) zmen(() => dalsi2.prepni(N(), b.dataset.typBedny)); });

  /* ============================================================ kreslení ============================================================ */
  const barva = (n) => getComputedStyle(document.documentElement).getPropertyValue('--n' + n.barva).trim(), videt = () => P.navrhy.map((n, i) => ({ n, i })).filter((q) => !q.n.skryty || q.i === P.akt);
  const spany = (v) => v.map((x) => `<span>${esc(x)}</span>`).join(' ');
  const W1 = (x) => (isFinite(x) ? `${F(x, x < 10 ? 1 : 0)} W` : '–');
  const GRAFY = [
    { id: 'spl', nazev: 'Hladina', jed: 'dB v 1 m', y: (b) => b.spl, osa: (m) => { const h = Math.ceil((m + 2) / 5) * 5; return [h - 40, h, 5]; }, body: (V) => ([V.U.f3, V.U.f3h].filter((f) => isFinite(f)).map((f) => ({ f, y: G.hodnota(V.K.map((b) => [b.f, b.spl]), f) }))) },
    { id: 'x', nazev: 'Výchylka membrány', jed: 'mm, jedním směrem', y: (b) => b.x, mez: (V) => (V.m.xmax ? { y: V.m.xmax * 1000, popis: 'Xmax' } : null) },
    { id: 'v', nazev: 'Vzduch v nátrubku', jed: 'm/s', y: (b) => (b.v ? b.v : NaN), jen: (V) => V.n.typ === 'reflex' || V.n.typ === 'pasmova', mez: (V) => ({ y: V.n.vMax, popis: 'mez šumu' }) },
    { id: 'xp', nazev: 'Výchylka zářiče', jed: 'mm, jedním směrem', y: (b) => b.xp, jen: (V) => V.n.typ === 'pasivni', mez: (V) => (V.n.pz.xmax ? { y: V.n.pz.xmax, popis: 'Xmax' } : null) },
    { id: 'z', nazev: 'Impedance', jed: 'Ω', y: (b) => b.z },
    { id: 'max', nazev: 'Nejvyšší hladina', jed: 'dB v 1 m, než narazí na mez', y: (b) => b.max, osa: (m) => { const h = Math.ceil((m + 2) / 5) * 5; return [h - 50, h, 10]; } },
    { id: 'gd', nazev: 'Skupinové zpoždění', jed: 'ms', y: (b) => b.gd },
  ];
  function kresliGrafy() {
    const box = $('grafy'), Vs = videt().map((q) => ({ V: vypocet(q.n), n: q.n, i: q.i })).filter((q) => !q.V.m1.chybi.length); if (!box.children.length) box.innerHTML = GRAFY.map((g) => `<div class="graf" data-g="${g.id}"><div class="hl"><b>${esc(g.nazev)}</b><span>${esc(g.jed)}</span><button data-velky="${g.id}" title="Zvětšit nebo zmenšit graf" aria-label="Zvětšit nebo zmenšit graf">⤢</button></div><div class="pl"></div><p class="veta"></p></div>`).join(''); const Va = vypocet(N()), vety = Va.m1.chybi.length ? {} : PO.vety(Va);
    for (const g of GRAFY) {
      const e = box.querySelector(`[data-g="${g.id}"]`), q = Vs.filter((v) => !g.jen || g.jen(v.V)); e.hidden = !q.length; e.classList.toggle('velky', GUI.velky === g.id); const ve = e.querySelector('.veta'); ve.innerHTML = spany(vety[g.id] || []); ve.hidden = !vety[g.id]; if (!q.length) continue;
      const rady = q.map((v) => ({ b: v.V.K.map((b) => [b.f, g.y(b)]), barva: barva(v.n), cislo: v.i + 1, nazev: v.n.nazev, akt: v.i === P.akt })); rady.sort((a, b) => a.akt - b.akt); let max = -Infinity; for (const r of rady) for (const [, y] of r.b) if (y > max) max = y;
      const cary = [], uz = new Set(); if (g.mez) for (const v of q) { const c = g.mez(v.V), kl = c && c.y.toFixed(2); if (c && !uz.has(kl)) { uz.add(kl); if (c.y < max * 3) max = Math.max(max, c.y * 1.08); cary.push({ y: c.y, popis: `${tr(c.popis)} ${F(c.y, 1)}` }); } }
      let osa, krok; if (g.osa) { const o = g.osa(max); osa = [o[0], o[1]]; krok = o[2]; } else { const h = G.hezky(0, max * 1.04, 5); osa = [0, h.max]; krok = h.krok; }
      G.kresli(e.querySelector('.pl'), { nazev: g.nazev, osaY: osa, krok, rady, cary, body: g.body ? q.flatMap((v) => g.body(v.V).map((b) => Object.assign(b, { barva: barva(v.n) }))) : [], f0: 10, f1: 1000 });
    }
  }
  function kriz(plochy, e, jednotky) {
    const t = e.target.closest('.pl'), bub = $('bublina'); if (!t || !t._graf) { bub.hidden = true; plochy().forEach((p) => p._graf && p._graf.ukaz(null)); return; }
    const r = t.getBoundingClientRect(), f = t._graf.kmitocet(e.clientX - r.left); plochy().forEach((p) => p._graf && p._graf.ukaz(f));
    bub.innerHTML = `<div><span>${F(f, f < 100 ? 1 : 0)} Hz</span></div>` + [...t._graf.g.rady].sort((a, b) => a.cislo - b.cislo).map((q) => { const y = G.hodnota(q.b, f); return `<div><i style="background:${q.barva}"></i><span${t.closest('#grafy') ? ' data-i18n="ne"' : ''}>${esc(q.nazev)}</span><b>${isFinite(y) ? F(y, 1) + ' ' + jednotky(t) : '–'}</b></div>`; }).join('');
    bub.hidden = false; const w = bub.offsetWidth, h = bub.offsetHeight; bub.style.left = Math.max(4, Math.min(innerWidth - w - 4, e.clientX + (e.clientX + w + 20 > innerWidth ? -w - 14 : 14))) + 'px'; bub.style.top = Math.max(4, Math.min(innerHeight - h - 4, e.clientY - h - 10)) + 'px';
  }
  const JED = { spl: 'dB', x: 'mm', xp: 'mm', v: 'm/s', z: 'Ω', max: 'dB', gd: 'ms' };
  for (const [id, j] of [['grafy', (t) => JED[t.parentNode.dataset.g]], ['vyhGraf', () => 'dB'], ['mistGraf', () => 'dB']]) { const p = () => $$('.pl', $(id)); $(id).addEventListener('pointermove', (e) => kriz(p, e, j)); $(id).addEventListener('pointerdown', (e) => kriz(p, e, j)); $(id).addEventListener('pointerleave', () => kriz(p, { target: document.body })); }
  $('grafy').addEventListener('click', (e) => { const b = e.target.closest('[data-velky]'); if (b) { GUI.velky = GUI.velky === b.dataset.velky ? '' : b.dataset.velky; pis(KLIC_GUI, GUI); kresliGrafy(); } });

  function navrhyLista() {
    $('navrhy').innerHTML = P.navrhy.map((n, i) => `<div class="navrh${i === P.akt ? ' akt' : ''}${n.skryty && i !== P.akt ? ' skryty' : ''}" style="--b:var(--n${n.barva})"><button class="jm" data-navrh="${i}" aria-pressed="${i === P.akt}"><span class="c">${i + 1}</span><span data-i18n="ne">${esc(n.nazev)}</span></button>${P.navrhy.length > 1 && i !== P.akt ? `<button class="oko" data-oko="${i}" title="Ukázat nebo schovat v grafech" aria-label="Ukázat nebo schovat v grafech" aria-pressed="${!n.skryty}">${n.skryty ? '◌' : '👁'}</button>` : ''}</div>`).join('') + (P.navrhy.length < NEJVIC ? '<button class="tl" data-prikaz="nKopie" title="Přidat návrh jako kopii tohoto">➕</button>' : '');
  }
  $('navrhy').addEventListener('click', (e) => { const a = e.target.closest('[data-navrh]'), o = e.target.closest('[data-oko]'); if (o) zmen(() => { const n = P.navrhy[+o.dataset.oko]; n.skryty = !n.skryty; }); else if (a && +a.dataset.navrh !== P.akt) { P.akt = +a.dataset.navrh; uloz(); prekresli(); } });

  function kpi(V) {
    const { U, S, bed, m, n } = V, d = (b, s, zle) => `<div${zle ? ' class="spatne"' : ''}><b>${b}</b><span>${s}</span></div>`;
    const lad = n.typ !== 'uzavrena', trub = n.typ === 'reflex' || n.typ === 'pasmova', pas = n.typ === 'pasmova';
    $('kpi').innerHTML = (pas ? d(`${F(U.f3, 0)}–${F(U.f3h, 0)} Hz`, 'pásmo −3 dB') : d(`${F(U.f3, 0)} Hz`, 'dolní mez −3 dB')) + (lad ? d(`${F(n.fb, 1)} Hz`, 'ladění') : d(F(S.qtc, 2), 'Qtc', S.qtc > 1.1)) + d(`${F(m.spl283 + (U.zisk || 0), 1)} dB`, 'citlivost 2,83 V/1 m') + d(`${F(U.x, 1)} mm`, `výchylka při ${F(n.prikon)} W`, m.xmax && U.x > m.xmax * 1000 * 1.0001)
      + (trub ? d(`${F(U.v, 1)} m/s`, 'vzduch v nátrubku', U.v > n.vMax * 1.0001) + d(V.nat && V.nat.L >= 1 ? `${V.nat.Lz} mm` : '–', 'délka nátrubku') : '') + (n.typ === 'pasivni' ? d(`${F(U.xp, 1)} mm`, 'výchylka zářiče', n.pz.xmax && U.xp > n.pz.xmax * 1.0001) + d(S.pridat < 0 ? '–' : `+${F(S.pridat, S.pridat < 20 ? 1 : 0)} g`, 'závaží na zářič', S.pridat < -0.005 * S.m0 * 1000) : '')
      + d(W1(U.pBezp), { X: 'unese do Xmax', V: 'unese do meze šumu', P: 'tepelná mez', R: 'unese do Xmax zářiče' }[U.omez]) + d(bed.chyba ? '–' : `${bed.W} × ${bed.H} × ${bed.D}`, 'š × v × h bedny (mm)');
  }
  function srovnani() {
    const Vs = P.navrhy.map((n) => ({ n, V: vypocet(n) })), r = (nazev, f) => `<tr><td>${nazev}</td>${Vs.map(({ n, V }) => `<td>${f(V, n)}</td>`).join('')}</tr>`, ref = (V, n) => n.typ !== 'uzavrena', trub = (n) => n.typ === 'reflex' || n.typ === 'pasmova', nekdo = (t) => P.navrhy.some((n) => n.typ === t);
    $('srovnani').innerHTML = `<table><tr><th>Údaj</th>${P.navrhy.map((n, i) => `<th data-i18n="ne">${i + 1}. ${esc(n.nazev)}</th>`).join('')}</tr>` + r('Reproduktor', (V, n) => (V.m.celkem > 1 ? V.m.celkem + '× ' : '') + `<span${P.menice.some((q) => q.id === n.menic) ? ' data-i18n="ne"' : ''}>${esc(V.ts.nazev)}</span>`) + r('Typ', (V, n) => `<span>${TYPY[n.typ]}</span>${n.iso ? ' <span>zdvojeně</span>' : ''}`) + r('Čistý objem', (V, n) => (n.typ === 'pasmova' ? `${F(n.vb, 1)} + ${F(n.vp, 1)} l` : F(n.vb, 1) + ' l')) + r('Ladění / rezonance v bedně', (V, n) => F(ref(V, n) ? n.fb : V.S.fc, 1) + ' Hz') + r('Qtc', (V, n) => (ref(V, n) ? '–' : F(V.S.qtc, 2)))
      + r('Pokles −3 / −6 / −10 dB', (V) => `${F(V.U.f3)} / ${F(V.U.f6)} / ${F(V.U.f10)} Hz`) + (nekdo('pasmova') ? r('Horní mez −3 dB', (V, n) => (n.typ === 'pasmova' ? `${F(V.U.f3h)} Hz` : '–')) : '') + r('Převýšení', (V) => (V.U.spicka < 0.05 ? '0 dB' : F(V.U.spicka, 1) + ' dB')) + r('Největší výchylka', (V) => F(V.U.x, 1) + ' mm') + (nekdo('pasivni') ? r('Výchylka zářiče', (V, n) => (n.typ === 'pasivni' ? F(V.U.xp, 1) + ' mm' : '–')) : '') + r('Vzduch v nátrubku', (V, n) => (trub(n) ? F(V.U.v, 1) + ' m/s' : '–')) + r('Nejmenší impedance', (V) => F(V.U.zMin, 1) + ' Ω') + r('Největší skupinové zpoždění', (V) => F(V.U.gd, 1) + ' ms') + r('Unese od nejnižší hudby', (V) => W1(V.U.pBezp)) + r('Vnější rozměry š × v × h', (V) => (V.bed.chyba ? '–' : `${V.bed.W} × ${V.bed.H} × ${V.bed.D} mm`)) + '</table>';
  }

  let scena3d; function pripojScenu() { if (scena3d === undefined) { scena3d = window.THREE ? window.REPRO_NAHLED.pripoj($('scena')) : null; if (!scena3d) { const p = document.createElement('p'); p.className = 'pozn'; p.style.padding = '60px 16px'; p.textContent = 'Tento prohlížeč neumí 3D zobrazení. Bednu najdete rozkreslenou v záložce Výkresy a přířezy.'; $('scena').prepend(p); } } return scena3d; }
  function bednaStranka(V) {
    const b = V.bed, o = b.o, pas = V.n.typ === 'pasmova'; pripojScenu(); if (scena3d) scena3d.ukaz(b, V.n); $('rozm').textContent = b.chyba ? tr(b.chyba) : `${b.W} × ${b.H} × ${b.D} mm`; if (b.chyba) { $('objemy').innerHTML = ''; $('rezonance').innerHTML = ''; $('rezPozn').textContent = ''; return; }
    const r = (t, x, zn = '−') => (x > 0.0005 ? `<tr><td>${t}</td><td>${zn} ${F(x, 2)} l</td></tr>` : '');
    $('objemy').innerHTML = `<table><tr><td>Vnitřek korpusu ${b.Wi} × ${b.Hi} × ${b.Di} mm</td><td>${F(o.vnitrni, 2)} l</td></tr>${r('Basový reproduktor', o.reproduktory)}${r('Vysokotónový reproduktor', o.vyskac)}${r('Nátrubek nebo štěrbina', o.natrubek)}${r('Výztuhy', o.vyztuhy)}${r('Pasivní zářič', o.zaric)}${r('Příčka', o.pricka || 0)}${r('Druhý měnič v dolní komoře', o.predni || 0)}${r('Ostatní', o.ostatni)}${pas ? `<tr><td><b>Uzavřená komora nahoře</b></td><td><b>${F(b.cisty, 2)} l</b></td></tr><tr><td><b>Laděná komora dole</b></td><td><b>${F(b.cistyP, 2)} l</b></td></tr>` : `<tr><td><b>Čistý objem</b></td><td><b>${F(b.cisty, 2)} l</b></td></tr>`}</table>`;
    const w = R.stojateVlny(b.Wi, pas ? Math.max(b.hH, b.hD) : b.Hi, b.Di, 1500, vz), os = (i) => w.find((q) => q.druh === 1 && q.n[i] === 1), rr = (t, f) => `<tr><td>${t}</td><td>${f ? F(f) + ' Hz' : '> 1500 Hz'}</td></tr>`;
    $('rezonance').innerHTML = `<table>${rr('Stojatá vlna na výšku', os(1) && os(1).f)}${rr('Stojatá vlna na šířku', os(0) && os(0).f)}${rr('Stojatá vlna na hloubku', os(2) && os(2).f)}${b.P ? rr('Nátrubek jako píšťala', b.P.rez) : ''}${rr('Bok bedny (odhad)', b.steny.bok)}${rr('Záda (odhad)', b.steny.zada)}${rr('Ohyb kolem čela', 115 / (b.W / 1000))}</table>`;
    $('rezPozn').textContent = 'Stěny jsou spočítané jako volně podepřené desky, přilepené budou znít o něco výš. U ohybu kolem čela je v prostoru bas o 3 dB slabší než výšky.';
  }
  function dalsi(V) { return { N: V.n, ts: V.ts, m: V.m, S: V.S, U: V.U, B: V.bed, vyh: V.vyh, matNazev: V.bed.mat && V.bed.mat.nazev }; }
  const dnes = () => { const d = new Date(); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; }, jmeno = () => (P.nazev ? P.nazev + ' – ' : '') + N().nazev, listyNavrhu = (V, format) => VY.listy(dalsi(V), { format, projekt: jmeno(), datum: dnes() });
  function vykresyStranka(V) {
    const b = V.bed; if (b.chyba) { $('prirezy').innerHTML = ''; $('listy').innerHTML = ''; $('material').textContent = tr(b.chyba); $('ksText').textContent = ''; return; } const k = V.n.ks;
    $('ksText').textContent = k === 1 ? tr('jednu bednu') : `${k} ${tr(k < 5 ? 'bedny' : 'beden')}`;
    $('prirezy').innerHTML = `<table><tr><th>Díl</th><th>Kusů</th><th>Délka</th><th>Šířka</th><th>Tloušťka</th><th class="vl">Poznámka</th></tr>${b.dily.map((d) => `<tr><td>${esc(d.nazev)}</td><td>${d.ks * k}</td><td>${F(d.delka, d.delka % 1 ? 1 : 0)}</td><td>${F(d.sirka, d.sirka % 1 ? 1 : 0)}</td><td>${F(d.tl, d.tl % 1 ? 1 : 0)}</td><td class="vl">${esc(d.pozn)}</td></tr>`).join('')}</table>`;
    const m = [`Desky celkem ${F(b.plochaDilu * k, 2)} m² bez prořezu, dřevo jedné bedny váží asi ${F(b.hmotnost, 1)} kg.`]; if (V.n.vypln === 'lehka') m.push(`Rouno na stěny asi ${F(b.vnitrniPlocha * 0.8 * k, 2)} m².`); if (b.P && b.P.druh === 'trubka') m.push(`Trubka ⌀ ${F(V.n.port.d, 1)} mm uvnitř: ${b.P.n * k} ks po ${b.P.Lz} mm.`);
    $('material').innerHTML = m.map((x) => `<span>${esc(x)}</span>`).join(' '); $('listy').innerHTML = listyNavrhu(V, 'A3').map((l) => `<div class="list" data-i18n="ne" tabindex="0">${VY.V.svg(l)}</div>`).join('');
  }
  function vyhybkaStranka(V) {
    const y = V.vyh; $('vyhPrazdna').hidden = !!y; $('vyhObsah').hidden = !y; if (!y) return; $('schema').innerHTML = `<div data-i18n="ne">${VY.V.svg(VY.schema(dalsi(V))).replace(/height="210mm" viewBox="0 0 297 210"/, 'viewBox="14 28 186 124"').replace('width="297mm"', '')}</div>`;
    const h = soucastky(V), fok = document.activeElement && document.activeElement.dataset.komp;
    $('soucastky').innerHTML = `<table><tr><th>Značka</th><th class="vl">Součástka</th><th>Hodnota</th><th class="vl">Větev</th><th class="vl">Zapojení</th></tr>${h.map((q) => `<tr><td>${q.znacka}</td><td class="vl">${q.druh}</td><td class="pravy"><input type="number" class="komp" step="any" min="0" data-komp="${q.k}" value="${+(q.h * q.nas).toPrecision(3)}" aria-label="${q.znacka}"> ${q.jed}</td><td class="vl">${q.vetev}</td><td class="vl">${q.zapojeni}</td></tr>`).join('')}<tr><td colspan="5" class="vl"><label class="chk"><input type="checkbox" id="vyhObr"${y.obratit ? ' checked' : ''}> Vysokotónový zapojit s prohozenými póly</label></td></tr></table>`; if (fok) { const e = $('soucastky').querySelector(`[data-komp="${fok}"]`); if (e) e.focus(); }
    const box = $('vyhGraf'), mer = y.mer && !y.mer.chybi; if (!box.children.length) box.innerHTML = '<div class="graf velky" data-g="vyh"><div class="hl"><b>Přenos výhybky</b><span></span></div><div class="pl" style="height:260px"></div><p class="veta"></p></div>'; box.querySelector('.hl span').textContent = mer ? 'dB, naměřené reproduktory s výhybkou' : 'dB, do vypočtené impedance basu a odporu výškového';
    const nej = Math.ceil((Math.max(...y.b.flatMap((q) => (mer ? [q.s, q.rb, q.rv] : [q.s]))) + 1) / 10) * 10, ra = (k, barva, cislo, nazev, o) => Object.assign({ b: y.b.map((q) => [q.f, q[k]]), barva, cislo, nazev: tr(nazev) }, o);
    G.kresli(box.querySelector('.pl'), { nazev: 'Přenos výhybky', osaY: mer ? [nej - 50, nej] : [-40, 10], krok: 10, f0: 100, f1: 20000, rady: [...(mer ? [ra('rb', 'var(--text-faint)', 'b', 'Bas bez výhybky', { carka: '2 4' }), ra('rv', 'var(--text-faint)', 'v', 'Výšky bez výhybky', { carka: '6 3 1 3' })] : []), ra('d', 'var(--n0)', 'B', 'Bas'), ra('h', 'var(--n1)', 'V', 'Výšky'), ra('s', 'var(--n2)', 'S', 'Součet', { akt: true, carka: '7 4' })] });
    const ro = y.roz; box.querySelector('.veta').innerHTML = spany([ro.rozpeti < 3 ? 'Přechod mezi reproduktory nebude slyšet.' : ro.rozpeti < 6 ? 'Přechod mezi reproduktory zvuk trochu zabarví.' : 'Kolem dělicího kmitočtu zvuk silně kolísá, hlasy budou znít nepřirozeně.', `Součet se mezi ${F(y.pasmo[0])} a ${F(y.pasmo[1])} Hz liší nejvýš o ${F(ro.rozpeti, 1)} dB.`]);
    $('tlTabulka').disabled = !y.zmeneno; $('vyhPozn').innerHTML = spany([`Dolní větev je ${y.zmeneno ? 'v tabulce' : 'počítaná'} pro ${F(y.Rb, 1)} Ω, horní pro ${F(V.n.vyh.rv, 1)} Ω. Nejmenší impedance celé soustavy v tomto pásmu je ${F(y.zMin.z, 1)} Ω u ${F(y.zMin.f)} Hz.`, ...(mer ? ['Výsledek platí pro místo, odkud jste měřili. Do strany se součet mění.', ...(y.mer.dopoctena ? ['Měření nemá fázi, dopočítala se z tvaru křivky. Vzdálenost reproduktorů proto zadejte ručně.'] : [])] : ['Součet předpokládá měniče s rovnou charakteristikou, ve stejné rovině a se stejnou citlivostí po útlumu. Skutečné měniče mají vlastní průběh, výslednou výhybku dolaďte podle měření.']), ...(Object.keys(y.ztraty).length ? [`Rezistory při trvalém tónu ${F(V.n.prikon, V.n.prikon % 1 ? 1 : 0)} W zatíží nejvýš: ${soucastky(V).filter((q) => q.k in y.ztraty).map((q) => `${q.znacka} ${F(y.ztraty[q.k], y.ztraty[q.k] < 10 ? 1 : 0)} W`).join(', ')}. Hudba je zatíží méně, s touto hodnotou máte jistotu.`] : []), 'Cívku pro bas volte s malým odporem a její odpor zadejte v oddílu Buzení jako odpor v sérii.']);
    dalsi2.mereniStranka(V);
  }
  /** Součástky výhybky v pořadí a s čísly jako ve schématu (nejdřív bas). */
  function soucastky(V) {
    const y = V.vyh, c = { L: 0, C: 0, R: 0 }, r = [], J = { L: ['Cívka', 1000, 'mH'], C: ['Kondenzátor', 1e6, 'µF'], R: ['Rezistor', 1, 'Ω'] }; if (!y) return r;
    const dej = (k, d, h, vetev, zapojeni) => r.push({ k, h, znacka: d + (++c[d]), druh: J[d][0], nas: J[d][1], jed: J[d][2], vetev, zapojeni, w: y.ztraty[k] || 0, hodnota: VY.jednotka({ druh: d, h }) }), kde = (p) => (p.kde === 'serie' ? 'v sérii' : 'paralelně');
    y.dolni.forEach((p, i) => dej('d' + i, p.druh, p.h, 'Bas', kde(p))); if (y.zobel) { dej('zr', 'R', y.zobel.r, 'Bas', 'Zobelův článek'); dej('zc', 'C', y.zobel.c, 'Bas', 'Zobelův článek'); }
    y.horni.forEach((p, i) => dej('h' + i, p.druh, p.h, 'Výšky', kde(p))); if (y.lpad) { dej('rs', 'R', y.lpad.rs, 'Výšky', 'útlum, v sérii'); dej('rp', 'R', y.lpad.rp, 'Výšky', 'útlum, paralelně'); } return r;
  }
  $('soucastky').addEventListener('change', (e) => { const t = e.target; if (t.id === 'vyhObr') { zmen(() => { N().vyh.hodnoty.obr = t.checked ? 2 : 1; }); return; } const k = t.dataset.komp; if (!k) return; const q = soucastky(vypocet(N())).find((x) => x.k === k), h = parseFloat(t.value) / q.nas; if (!(h > 0)) { t.value = +(q.h * q.nas).toPrecision(3); return; } zmen(() => { N().vyh.hodnoty[k] = h; }); });
  function kontrolaStranka(V) { const IK = { chyba: '⛔', pozor: '⚠️', tip: '💡', ok: '✅' }; $('nalezy').innerHTML = [...V.nalezy, ...dalsi2.odchylky(V)].map((q) => `<div class="nalez ${q.u}"><span aria-hidden="true">${IK[q.u]}</span><div><span>${esc(q.t)}</span>${q.r ? `<small>${esc(q.r)}</small>` : ''}</div></div>`).join(''); }

  let naplan = 0;
  function prekresli() { if (!naplan) naplan = requestAnimationFrame(() => { naplan = 0; vykresli(); }); }
  function vykresli() {
    const V = vypocet(N()), chyb = V.nalezy.filter((q) => q.u === 'chyba').length, poz = V.nalezy.filter((q) => q.u === 'pozor').length; predRezim = N().bedna.rezim;
    formular(); navrhyLista(); kpi(V); $('tlZpet').disabled = !zpet.length; $('tlZnovu').disabled = !znovu.length;
    $('odznak').innerHTML = chyb + poz ? `<span class="odz${chyb ? ' chyba' : ''}">${chyb + poz}</span>` : '';
    $('menicInfo').textContent = `Qts ${F(V.m1.qts, 2)} · EBP ${F(V.m1.ebp)} · ${F(V.m1.spl283, 1)} dB (2,83 V) · Mms ${F(V.m1.Mms * 1000, 1)} g · BL ${F(V.m1.BL, 1)} T·m`;
    $('portInfo').innerHTML = V.nat ? spany([`Délka ${F(Math.max(0, V.nat.L))} mm včetně tloušťky čela, průřez ${F(V.nat.S * 1e4, 1)} cm².`, ...(N().typ === 'reflex' ? [`Pro plný zdvih doporučuje Small aspoň ${F(R.plochaSmall(N().fb, V.m.vd) * 1e4)} cm².`] : [])]) : '';
    dalsi2.panel(V);
    for (const e of $$('#zalozky button')) e.setAttribute('aria-selected', e.dataset.z === GUI.zalozka); for (const e of $$('[data-s]')) e.hidden = e.dataset.s !== GUI.zalozka;
    ({ krivky: () => { kresliGrafy(); srovnani(); }, bedna: () => bednaStranka(V), vykresy: () => vykresyStranka(V), vyhybka: () => vyhybkaStranka(V), kontrola: () => kontrolaStranka(V), mistnost: () => dalsi2.mistnostStranka(V), stavba: () => dalsi2.stavbaStranka(V) }[GUI.zalozka] || (() => {}))();
  }
  $('zalozky').addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (b) { GUI.zalozka = b.dataset.z; pis(KLIC_GUI, GUI); vykresli(); } });
  if (!$$('#zalozky button').some((b) => b.dataset.z === GUI.zalozka)) GUI.zalozka = 'krivky';
  if (window.ResizeObserver) new ResizeObserver(() => { if (P && GUI.zalozka === 'krivky') kresliGrafy(); else if (P && GUI.zalozka === 'vyhybka') vyhybkaStranka(vypocet(N())); else if (P && GUI.zalozka === 'mistnost') dalsi2.mistnostStranka(vypocet(N())); }).observe($('stranka'));
  new MutationObserver(() => prekresli()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });
  $('rozlozit').addEventListener('input', (e) => scena3d && scena3d.nastav({ rozlozit: e.target.value / 100 }));
  $('tlRez').onclick = (e) => { const z = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', z); if (scena3d) scena3d.nastav({ rez: z, az: z ? 0.95 : 0.6 }); };
  $('tlZezadu').onclick = () => scena3d && scena3d.nastav({ az: scena3d.P.az > 1.6 ? 0.6 : Math.PI + 0.6 });

  /* ============================================================ reproduktor – editor a měření ============================================================ */
  const POLE = ['nazev', 'fs', 'qms', 'qes', 'qts', 'vas', 'sd', 're', 'z', 'le', 'xmax', 'pmax', 'vnejsi', 'vyrez', 'hloubka', 'objem', 'hmot']; let upravuji = null;
  function ctiMenic() { const o = {}; for (const k of POLE) { const e = $('m_' + k); o[k] = k === 'nazev' ? e.value.trim() : parseFloat(e.value) || 0; } return o; }
  function infoMenice() { const o = ctiMenic(), q = R.doplnQ({ qms: o.qms, qes: o.qes, qts: o.qts }), m = R.menic(Object.assign({}, o, q), vz); $('mInfo').textContent = m.chybi.length ? `${tr('Ještě chybí:')} ${m.chybi.join(', ')}` : `Qts ${F(m.qts, 3)} · Mms ${F(m.Mms * 1000, 1)} g · Cms ${F(m.Cms * 1000, 2)} mm/N · BL ${F(m.BL, 1)} T·m · ${F(m.spl283, 1)} dB (2,83 V) · EBP ${F(m.ebp)}`; return m; }
  function otevriMenic(o, id) { upravuji = id || null; for (const k of POLE) $('m_' + k).value = o[k] || o[k] === 0 ? (typeof o[k] === 'number' ? (o[k] ? +o[k].toPrecision(6) : k === 'objem' || k === 'le' || k === 'hmot' ? 0 : '') : o[k]) : ''; $('mText').value = ''; if (o.qms && o.qes) $('m_qts').value = +R.doplnQ(o).qts.toPrecision(3); infoMenice(); if (!$('dlgMenic').open) $('dlgMenic').showModal(); }
  $('dlgMenic').addEventListener('input', (e) => { const k = e.target.id; if (k === 'm_qms' || k === 'm_qes') { const a = +$('m_qms').value, b = +$('m_qes').value; if (a && b) $('m_qts').value = +(a * b / (a + b)).toPrecision(3); } else if (k === 'm_qts') { const t = +e.target.value, a = +$('m_qms').value; if (t && a > t) $('m_qes').value = +(a * t / (a - t)).toPrecision(3); } infoMenice(); });
  $('mCti').onclick = () => { const o = R.zTextu($('mText').value), k = Object.keys(o); if (!k.length) { Dialog.chyba('V textu jsem nenašel žádný parametr.'); return; } if (o.qts || o.qms || o.qes) for (const q of ['qms', 'qes', 'qts']) if (!o[q]) $('m_' + q).value = ''; for (const q of k) $('m_' + q).value = o[q]; const d = R.doplnQ({ qms: +$('m_qms').value, qes: +$('m_qes').value, qts: +$('m_qts').value }); for (const q of ['qms', 'qes', 'qts']) if (d[q]) $('m_' + q).value = +d[q].toPrecision(4); infoMenice(); Dialog.info(`Nalezeno parametrů: ${k.length}. Zkontrolujte je proti datovému listu.`); };
  $('mUloz').onclick = () => {
    const o = ctiMenic(), m = infoMenice(); if (m.chybi.length) { Dialog.chyba(`${tr('Ještě chybí:')} ${m.chybi.join(', ')}`); return; } Object.assign(o, R.doplnQ({ qms: o.qms, qes: o.qes, qts: o.qts })); if (o.vyrez && o.vnejsi && o.vyrez >= o.vnejsi) { Dialog.chyba('Výřez musí být menší než průměr koše.'); return; }
    zmen(() => { const n = doplnMenic(Object.assign(o, { id: upravuji || undefined })), i = P.menice.findIndex((q) => q.id === upravuji); if (i >= 0) P.menice[i] = n; else P.menice.push(n); N().menic = n.id; }); $('dlgMenic').close(); Dialog.info('Reproduktor uložen. Naladění bedny teď upravte pro něj.');
  };
  function mereni() {
    const g = (k) => parseFloat($('z_' + k).value), cil = Math.sqrt(g('re') * g('zmax')); $('zCil').textContent = isFinite(cil) ? `Najděte po obou stranách vrcholu kmitočty, kde je impedance ${F(cil, 1)} Ω.` : '';
    const q = R.zImpedance({ re: g('re'), fs: g('fs'), zmax: g('zmax'), f1: g('f1'), f2: g('f2') }), v = R.vasHmotou({ fs: g('fs'), fm: g('fm'), hmota: g('hm'), sd: g('sd') }, vz);
    $('zVysledek').innerHTML = q ? `<table><tr><td>Qms</td><td>${F(q.qms, 2)}</td></tr><tr><td>Qes</td><td>${F(q.qes, 3)}</td></tr><tr><td>Qts</td><td>${F(q.qts, 3)}</td></tr>${v ? `<tr><td>Hmotnost membrány Mms</td><td>${F(v.mms, 1)} g</td></tr><tr><td>Vas</td><td>${F(v.vas, 1)} l</td></tr>` : ''}<tr><td>Souměrnost vrcholu √(f1·f2) / fs</td><td>${F(q.soumer, 3)}</td></tr></table>` : '<table><tr><td>Zkontrolujte hodnoty: f1 musí být pod vrcholem, f2 nad ním a impedance vrcholu větší než Re.</td></tr></table>';
    if (q && Math.abs(q.soumer - 1) > 0.08) $('zVysledek').insertAdjacentHTML('beforeend', '<p class="pozn" style="padding:6px 9px">Vrchol není souměrný. Změřte kmitočty znovu, souměrnost má být blízko 1.</p>'); return { q, v, g };
  }
  $('dlgMereni').addEventListener('input', mereni);
  $('zPouzit').onclick = () => { const { q, v, g } = mereni(); if (!q) { Dialog.chyba('Měření zatím nedává výsledek.'); return; } const o = { nazev: tr('Změřený reproduktor'), fs: g('fs'), re: g('re'), qms: q.qms, qes: q.qes, sd: g('sd'), vas: v ? v.vas : 0, le: 0, xmax: 0, pmax: 0, z: Math.round(g('re') * 1.3), vnejsi: 0, vyrez: 0, hloubka: 0, objem: 0 }; $('dlgMereni').close(); otevriMenic(o); };

  /* ============================================================ export ============================================================ */
  const soubor = (pr) => (jmeno().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'reproboxy') + pr;
  function stahni(data, nazev, typ) { const a = document.createElement('a'), u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: typ })); a.href = u; a.download = nazev; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  let pismo; const PISMO = 'LiberationSans-Regular.ttf';
  const nactiPismo = () => (window.FONTY_JS && window.FONTY_JS[PISMO] ? Promise.resolve(window.FONTY_JS[PISMO]) : pismo || (pismo = new Promise((h) => { const s = document.createElement('script'); s.src = 'stitky_panely/fonty/' + PISMO + '.js'; s.onload = () => h((window.FONTY_JS || {})[PISMO] || null); s.onerror = () => { pismo = null; h(null); }; document.head.appendChild(s); })));
  async function pdf(listy, pripona, nazev) { try { const f = await nactiPismo(), d = VY.V.pdf(window.jspdf.jsPDF, listy, { pismo: f, nazev: `${jmeno()} – ${tr(nazev)}` }); d.setProperties({ title: `${jmeno()} – ${tr(nazev)}`, creator: tr('Reproboxy na míru') }); stahni(d.output('blob'), soubor(pripona), 'application/pdf'); if (!f) Dialog.info('Písmo se nepodařilo načíst, PDF je bez diakritiky.'); } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); } }
  const sBednou = (f) => () => { const V = vypocet(N()); if (V.bed.chyba) { Dialog.chyba(V.bed.chyba); return; } return f(V); }, cz = (x, d = 2) => (isFinite(x) ? x.toFixed(d).replace('.', document.documentElement.lang === 'en' ? '.' : ',') : ''), bunka = (x) => { const s = String(x == null ? '' : x); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }, csv = (r) => '\ufeff' + r.map((q) => q.map(bunka).join(';')).join('\r\n');
  async function grafyPng() {
    const W = 1500, H = 640, Vs = $$('#grafy .graf').filter((g) => !g.hidden), sl = 2, r = Math.ceil(Vs.length / sl), c = document.createElement('canvas'), k = c.getContext('2d'), st = getComputedStyle(document.documentElement), b = (n) => st.getPropertyValue(n).trim(); c.width = W * sl / 1.5; c.height = (H * r) / 1.5 + 60; k.fillStyle = b('--bg-panel'); k.fillRect(0, 0, c.width, c.height); k.fillStyle = b('--text'); k.font = '600 22px sans-serif'; k.fillText(jmeno(), 20, 34);
    for (let i = 0; i < Vs.length; i++) { const g = Vs[i], s = g.querySelector('svg').cloneNode(true), w = +s.getAttribute('width'), h = +s.getAttribute('height'), puv = $$('*', g.querySelector('svg')); $$('*', s).forEach((e, j) => { const q = getComputedStyle(puv[j]); for (const v of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-weight', 'visibility']) e.style.setProperty(v, q.getPropertyValue(v)); e.style.fontFamily = 'sans-serif'; });
      const im = new Image(); await new Promise((h2) => { im.onload = im.onerror = h2; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s)); }); const pw = c.width / sl, ph = (c.height - 60) / r, x = i % sl * pw, y = 60 + Math.floor(i / sl) * ph, z = Math.min((pw - 30) / w, (ph - 50) / h); k.fillStyle = b('--text'); k.font = '600 17px sans-serif'; k.fillText(g.querySelector('.hl b').textContent + ', ' + g.querySelector('.hl span').textContent, x + 16, y + 20); k.drawImage(im, x + 12, y + 30, w * z, h * z); }
    c.toBlob((o) => stahni(o, soubor('_grafy.png')));
  }
  const PRIK = {
    zpet: () => krok(zpet, znovu), znovu: () => krok(znovu, zpet), napoveda: () => $('dlgNapoveda').showModal(),
    ploche: () => { if (N().typ === 'pasmova') { dalsi2.naladPropust(); return; } const V = vypocet(N()), q = R.naladeni(V.S.qts, N().ql); if (!q || q.zvlneni > 3) { Dialog.chyba(`Pro Qts ${F(V.S.qts, 2)} rovné naladění neexistuje. Zkuste uzavřenou bednu.`); return; } zmen(() => { N().vb = +(V.m.Vas / q.alfa * 1000 / B.VYPLN[N().vypln].k).toPrecision(3); N().fb = +(q.h * V.m.fs).toFixed(1); }); Dialog.info(`Naladění ${q.typ}: ${F(N().vb, 1)} l, ${F(N().fb, 1)} Hz, −3 dB na ${F(N().typ === 'reflex' ? q.f3 * V.m.fs : vypocet(N()).U.f3)} Hz`); },
    fbProObjem: () => { const n = N(), V = vypocet(n), q = R.najdiFb(V.m, Object.assign({}, n, { vypln: B.VYPLN[n.vypln].k }), vz, 0.5); if (!q) { Dialog.chyba('V tomto objemu nejde bednu naladit bez většího převýšení. Zmenšete objem nebo zvolte uzavřenou.'); return; } zmen(() => { n.fb = +q.fb.toFixed(1); }); Dialog.info(`Ladění ${F(q.fb, 1)} Hz, −3 dB na ${F(q.f3)} Hz`); },
    zQtc: () => { const n = N(), V = vypocet(n), q = R.objemProQtc(V.m, n.qtcCil, { qmc: n.qmc, rg: n.rg, vypln: B.VYPLN[n.vypln].k }); if (q && (q.vb > 1000 || q.vb < 0.3)) { Dialog.chyba(`Pro Qtc ${F(n.qtcCil, 2)} by bedna musela mít ${F(q.vb, q.vb < 1 ? 2 : 0)} l, to už nejde postavit.`); return; } if (!q) { Dialog.chyba(`Qtc ${F(n.qtcCil, 2)} s tímto reproduktorem nejde dosáhnout. Musí být vyšší než jeho Qts ${F(V.S.qts, 2)}.`); return; } zmen(() => { n.vb = +q.vb.toPrecision(3); }); },
    objemZBedny: sBednou((V) => { if (!(V.bed.cisty > 0.3)) { Dialog.chyba('Bedna je příliš malá.'); return; } zmen(() => { N().vb = +V.bed.cisty.toPrecision(4); }); }),
    zapniVyh: () => zmen(() => { N().vyskac.je = true; N().vyh.je = true; }),
    nKopie: () => { if (P.navrhy.length >= NEJVIC) { Dialog.chyba('Naráz jde porovnat nejvýš šest návrhů.'); return; } zmen(() => { const n = kopie(N()); delete n.barva; n.nazev = volne(n.nazev); n.skryty = false; P.navrhy.push(n); P.akt = P.navrhy.length - 1; barvy(P); }); },
    nDruhy: () => { if (P.navrhy.length >= NEJVIC) { Dialog.chyba('Naráz jde porovnat nejvýš šest návrhů.'); return; } zmen(() => { const V = vypocet(N()), n = kopie(N()); if (n.typ === 'uzavrena' && n.vypln === 'plna') n.vypln = 'lehka'; const kf = B.VYPLN[n.vypln].k; delete n.barva; n.skryty = false; if (n.typ !== 'uzavrena') { n.typ = 'uzavrena'; const q = R.objemProQtc(V.m, Math.max(0.71, V.S.qts * 1.25), { qmc: n.qmc, rg: n.rg, vypln: kf }); if (q) n.vb = +q.vb.toPrecision(3); n.nazev = volne(tr('Uzavřená')); } else { n.typ = 'reflex'; const q = R.naladeni(V.S.qts, n.ql); if (q) { n.vb = +Math.min(1000, V.m.Vas / q.alfa * 1000 / kf).toPrecision(3); n.fb = +(q.h * V.m.fs).toFixed(1); } n.port.d = Math.max(20, Math.round(2000 * Math.sqrt(R.plochaSmall(n.fb, V.m.vd) / Math.PI))); n.nazev = volne(tr('Bassreflex')); } for (let i = 0; i < 7 && !dalsi2.srovnej(n) && n.typ === 'uzavrena'; i++) n.vb = +(n.vb * 1.25).toPrecision(3); P.navrhy.push(n);     // malá uzavřená bedna: přidávat, dokud se do ní měnič nevejde
       P.akt = P.navrhy.length - 1; barvy(P); }); },
    nJmeno: async () => { const t = await Dialog.zeptej('Název návrhu', N().nazev); if (t && t.trim()) zmen(() => { N().nazev = t.trim().slice(0, 60); }); },
    nSmazat: async () => { if (P.navrhy.length < 2) { Dialog.info('Poslední návrh smazat nejde, založte místo toho nový projekt.'); return; } if (await Dialog.potvrd('Smazat tento návrh?', { ok: 'Smazat' })) zmen(() => { P.navrhy.splice(P.akt, 1); P.akt = Math.max(0, P.akt - 1); }); },
    mUpravit: () => { const m = menic(N()), vl = P.menice.includes(m); otevriMenic(vl ? m : Object.assign({}, m, { nazev: `${tr('Kopie:')} ${tr(m.nazev)}` }), vl ? m.id : null); }, mNovy: () => otevriMenic({ nazev: tr('Můj reproduktor') }), mMereni: () => { $('dlgMenic').close(); $('dlgMereni').showModal(); mereni(); },
    mSmazat: async () => { const m = menic(N()); if (!P.menice.includes(m)) { Dialog.info('Vzory smazat nejde, jen vlastní reproduktory.'); return; } if (await Dialog.potvrd(`Smazat reproduktor „${m.nazev}“?`, { ok: 'Smazat' })) zmen(() => { P.menice = P.menice.filter((q) => q !== m); for (const n of P.navrhy) if (n.menic === m.id) n.menic = PR.MENICE[2].id; }); },
    novy: async () => { if (await Dialog.potvrd('Založit nový projekt? Neuložené návrhy zmizí, vrátíte je tlačítkem Zpět.', { ok: 'Nový projekt' })) zmen(() => { P = normalizuj({ menice: P.menice, navrhy: [{ nazev: tr('Návrh') }] }); }); },
    prejmenovat: async () => { const t = await Dialog.zeptej('Název projektu', P.nazev); if (t !== null) zmen(() => { P.nazev = t.trim().slice(0, 80); }); },
    ulozit: async () => { let t = P.nazev; if (!t) { t = await Dialog.zeptej('Název projektu', N().nazev); if (!t || !t.trim()) return; zmen(() => { P.nazev = t.trim().slice(0, 80); }); } const s = ctiMoje(), i = s.findIndex((q) => q.nazev === P.nazev), z = { nazev: P.nazev, cas: Date.now(), p: kopie(P) }; if (i >= 0) s[i] = z; else s.unshift(z); if (pis(KLIC_MOJE, s)) Dialog.info(`Uloženo jako „${P.nazev}“`); },
    moje: () => { moje(); $('dlgMoje').showModal(); },
    json: () => stahni(JSON.stringify(Object.assign({ typ: 'reproboxy' }, P), null, 1), soubor('.json'), 'application/json'), otevrit: () => $('soubor').click(),
    odkaz: async () => { const m = menic(N()), t = await G3D.zakoduj({ navrhy: [N()], menice: P.menice.includes(m) ? [m] : [] }), u = location.href.split('#')[0].split('?')[0] + '#p=' + t; try { await navigator.clipboard.writeText(u); Dialog.info('Odkaz je ve schránce.'); } catch (e) { await Dialog.zeptej('Zkopírujte odkaz', u); } },
    pdf: sBednou((V) => pdf(listyNavrhu(V, 'A3'), '_vykresy.pdf', 'výkresy')), pdfA4: sBednou((V) => pdf(listyNavrhu(V, 'A4'), '_vykresy_A4.pdf', 'výkresy')), sablony: sBednou((V) => pdf(VY.V.dlazdice(VY.sablony(V.bed)), '_sablony.pdf', 'šablony 1 : 1')), svg: sBednou((V) => stahni(VY.V.svg(listyNavrhu(V, 'A3')[0]), soubor('_sestava.svg'), 'image/svg+xml')), dxf: sBednou((V) => stahni(VY.V.dxf(VY.dilyDxf(V.bed)), soubor('_dily.dxf'), 'application/dxf')),
    csvDily: sBednou((V) => stahni(csv([['Díl', 'Kusů', 'Délka (mm)', 'Šířka (mm)', 'Tloušťka (mm)', 'Materiál', 'Poznámka'].map(tr)].concat(V.bed.dily.map((d) => [tr(d.nazev), d.ks * V.n.ks, cz(d.delka, 1), cz(d.sirka, 1), cz(d.tl, 1), tr(V.bed.mat.nazev), tr(d.pozn)]))), soubor('_prirezy.csv'), 'text/csv')),
    reznyPlan: sBednou((V) => { if (pis('webapp_rezny_plan_vstup', B.proReznyPlan(V.bed, jmeno(), V.n.ks))) window.open('rezny_plan.html', '_blank'); }),
    csvKrivky: () => { const GR = GRAFY.filter((g) => g.id !== 'xp' || P.navrhy.some((n) => n.typ === 'pasivni')), Vs = P.navrhy.map((n) => vypocet(n)), hl = ['Kmitočet (Hz)']; P.navrhy.forEach((n, i) => { for (const g of GR) hl.push(`${i + 1}. ${n.nazev}: ${tr(g.nazev)} (${JED[g.id]})`); }); stahni(csv([hl.map(tr)].concat(Vs[0].K.map((b, k) => [cz(b.f, 2), ...Vs.flatMap((V) => GR.map((g) => cz(g.y(V.K[k]), 3)))]))), soubor('_krivky.csv'), 'text/csv'); },
    frd: () => stahni('* ' + soubor('') + '\r\n* Hz dB deg\r\n' + vypocet(N()).K.map((b) => `${b.f.toFixed(3)} ${b.spl.toFixed(3)} ${b.faze.toFixed(2)}`).join('\r\n'), soubor('.frd'), 'text/plain'), zma: () => stahni('* ' + soubor('') + '\r\n* Hz Ohm deg\r\n' + vypocet(N()).K.map((b) => `${b.f.toFixed(3)} ${b.z.toFixed(3)} ${b.zFaze.toFixed(2)}`).join('\r\n'), soubor('.zma'), 'text/plain'),
    png: () => { if (GUI.zalozka !== 'krivky') { GUI.zalozka = 'krivky'; vykresli(); } grafyPng(); },
    tisk: sBednou((V) => { $('tisk').innerHTML = listyNavrhu(V, 'A4').map((l) => VY.V.svg(l)).join(''); let s = $('tiskStyl'); if (!s) { s = document.createElement('style'); s.id = 'tiskStyl'; document.head.appendChild(s); } s.textContent = '@page{size:A4 landscape;margin:0}'; setTimeout(() => window.print(), 60); }),
  };
  Object.assign(PRIK, dalsi2.prikazy);
  const volne = (t) => { const b = t.replace(/ \(\d+\)$/, ''); let k = 2; if (!P.navrhy.some((n) => n.nazev === b)) return b; while (P.navrhy.some((n) => n.nazev === `${b} (${k})`)) k++; return `${b} (${k})`; };
  function moje() {
    const s = ctiMoje(); $('mojeSeznam').innerHTML = s.length ? s.map((q, i) => `<div class="radek"><button class="jm" data-otevri="${i}"><span data-i18n="ne">${esc(q.nazev)}</span><small data-i18n="ne">${new Date(q.cas).toLocaleDateString(document.documentElement.lang || 'cs')} · ${q.p.navrhy.map((n) => esc(n.nazev)).join(', ')}</small></button><button class="tl nebezpeci" data-smaz="${i}" title="Smazat projekt" aria-label="Smazat projekt">🗑</button></div>`).join('') : '<p>Zatím tu nic není. Projekt uložíte v nabídce Projekt nebo klávesou Ctrl+S.</p>';
  }
  $('mojeSeznam').addEventListener('click', async (e) => { const a = e.target.closest('[data-otevri]'), d = e.target.closest('[data-smaz]'), s = ctiMoje(); if (a) { zmen(() => { P = normalizuj(s[+a.dataset.otevri].p); }); $('dlgMoje').close(); } else if (d && await Dialog.potvrd(`Smazat projekt „${s[+d.dataset.smaz].nazev}“?`, { ok: 'Smazat' })) { s.splice(+d.dataset.smaz, 1); pis(KLIC_MOJE, s); moje(); } });
  $('soubor').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) nactiText(await f.text()); });
  function nactiText(t) { let o; try { o = JSON.parse(t); } catch (e) { Dialog.chyba('Soubor není platný JSON.'); return; } if (!o || !Array.isArray(o.navrhy)) { Dialog.chyba('V souboru není projekt reproboxů.'); return; } zmen(() => { P = normalizuj(o); }); Dialog.info('Projekt načten.'); }

  $('nabPriklady').innerHTML = PR.SESTAVY.map((s) => `<button class="tl" data-sestava="${s.id}"><span><span>${esc(s.nazev)}</span><small>${esc(s.popis)}</small></span></button>`).join('');
  $('nabPriklady').addEventListener('click', (e) => { const b = e.target.closest('[data-sestava]'); if (!b) return; const s = PR.SESTAVY.find((q) => q.id === b.dataset.sestava); zavriNabidky(); zmen(() => { P = normalizuj({ nazev: '', menice: P.menice, navrhy: s.navrhy.map((n) => { const q = PR.novyNavrh(n); q.nazev = tr(q.nazev); return q; }) }); }); if (scena3d) scena3d.nastav({ az: 0.6 }); });

  /* ============================================================ nabídky, klávesy ============================================================ */
  let otevrena = null; function zavriNabidky() { if (otevrena) { $(otevrena.dataset.nabidka).hidden = true; otevrena.setAttribute('aria-expanded', 'false'); otevrena = null; } }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-nabidka]'); if (t) { const byla = otevrena === t; zavriNabidky(); if (!byla) { const n = $(t.dataset.nabidka), r = t.getBoundingClientRect(); n.hidden = false; n.style.left = Math.max(6, Math.min(innerWidth - n.offsetWidth - 6, r.left)) + 'px'; n.style.top = r.bottom + 4 + 'px'; otevrena = t; t.setAttribute('aria-expanded', 'true'); if (!e.detail) n.querySelector('.tl').focus(); } return; }
    if (e.target.closest('[data-zavri]')) { e.target.closest('dialog').close(); return; }
    const p = e.target.closest('[data-prikaz]'); if (p) { zavriNabidky(); const f = PRIK[p.dataset.prikaz]; if (f) f(); return; } if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  for (const d of $$('dialog.okno')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && otevrena) { const t = otevrena; zavriNabidky(); t.focus(); return; }
    if (otevrena && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const s = $$('.tl', $(otevrena.dataset.nabidka)), i = s.indexOf(document.activeElement); e.preventDefault(); s[(i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + s.length) % s.length].focus(); return; }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.closest('#zalozky')) { const s = $$('#zalozky button'), t = s[(s.indexOf(e.target.closest('button')) + (e.key === 'ArrowRight' ? 1 : -1) + s.length) % s.length]; e.preventDefault(); t.focus(); t.click(); return; }
    if (e.key === 'F1') { e.preventDefault(); PRIK.napoveda(); return; } if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(), pole = /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
    if (k === 's') { e.preventDefault(); PRIK.ulozit(); } else if (k === 'p') { e.preventDefault(); PRIK.tisk(); } else if (!pole && k === 'z') { e.preventDefault(); if (e.shiftKey) PRIK.znovu(); else PRIK.zpet(); } else if (!pole && k === 'y') { e.preventDefault(); PRIK.znovu(); }
  });

  /* ============================================================ start ============================================================ */
  P = normalizuj(cti(KLIC)); vykresli();
  if (location.hash.startsWith('#p=')) G3D.dekoduj(location.hash.slice(3)).then((o) => { zmen(() => { const n = normalizuj(o); n.menice = [...n.menice, ...P.menice.filter((m) => !n.menice.some((q) => q.id === m.id))]; P = n; }); history.replaceState(null, '', location.pathname + location.search); Dialog.info('Návrh z odkazu je načtený, předchozí vrátí tlačítko Zpět.'); }).catch(() => Dialog.chyba('Odkaz s návrhem je poškozený.'));
  window.REPRO_UI = { dalsi: dalsi2, get P() { return P; }, vypocet: () => vypocet(N()), prikaz: PRIK, nactiText, get scena() { return scena3d; } };
})();
