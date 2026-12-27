/* Kamenný pán – ovládání: smyčka hry, kamera, myš a dotyk, nástroje na stavění, horní pruh, zprávy, minimapa.
   Panely jsou v panely.js, okna (nabídka, kampaň, rozbor) v okna.js. Do stavu se sahá jen přes HRAD.Prikazy. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, C = H.Cesty, B = H.Stavby, L = H.Lide, P = H.Prikazy, Zv = H.Zvuk, Ul = H.Ulozeni;
  const $ = id => document.getElementById(id), mez = (x, a, b) => x < a ? a : x > b ? b : x;
  const esc = t => String(t).replace(/[&<>"]/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[z]);
  const LOK = (G.I18N && G.I18N.locale) || 'cs-CZ', cislo = (n, d) => (+n).toLocaleString(LOK, { maximumFractionDigits: d || 0, minimumFractionDigits: 0 });
  const U = H.UI = { W: null, sc: null, rychlost: 1, predPauzou: 1, stoji: 0, nastroj: null, vybrane: [], panel: '', vrstva: 0, clovek: 0, zkouska: null, akce: {}, panely: {}, demo: false,
    nast: { kvalita: 'auto', noc: true, otresy: true, zvuk: true, hudba: true, hlas: 0.7, pauzaUdalost: true, zpomalUtok: true, mapa: true, ...(Ul.cti().nast || {}) }, hrad: { skupina: 'hradby', mat: 'drevo', vyska: 2, tl: 0.5, sirka: 1 } };

  U.esc = esc; U.cislo = cislo; U.$ = $; U.mez = mez;
  U.ulozNast = () => Ul.zapis({ nast: U.nast });
  const zivaHra = () => U.W && !U.demo;

  /* ================= čas ================= */
  U.nastavRychlost = v => { if (!zivaHra()) return; if (v > 0) U.predPauzou = v; U.rychlost = v; hudKlic = ''; hud(); };
  U.pauza = () => U.nastavRychlost(U.rychlost ? 0 : U.predPauzou);
  let akum = 0, minuly = 0, dalsiSnimek = 0, tHud = 0, tMapa = 0, tPanel = 0, tZvuk = 0, tPrace = 0, denUloz = -1, vzorekCas = -99;
  U.toky = [];
  function smycka(t) {
    requestAnimationFrame(smycka); if (t < dalsiSnimek - 3) return; dalsiSnimek = Math.max(dalsiSnimek + 16.67, t);   // i na 120Hz obrazovce stačí 60 snímků za sekundu
    const dt = Math.min(0.25, (t - minuly) / 1000 || 0); minuly = t; if (!U.W || !U.sc) return; const W = U.W, S = W.S;
    const r = U.stoji ? 0 : U.rychlost; if (r && !S.konec) { akum += Math.min(dt, 0.12) * r; const t0 = performance.now(); let n = 0; while (akum >= DATA.DT && n < 12) { H.Hra.krok(W); akum -= DATA.DT; n++; if (performance.now() - t0 > 24) break; } if (akum > 0.5) akum = 0.5; }
    if (W.udalosti.length) zpracuj(W);
    if (U.W !== W) return;                                  // událost mohla otevřít jinou hru
    kameraKlavesy(dt); if (U.demo) U.sc.kam.az += dt * 0.035; U.sc.snimek(dt, U.demo ? 1 : S.konec ? 0 : r, akum);
    tHud -= dt; tMapa -= dt; tPanel -= dt; tZvuk -= dt; tPrace -= dt;
    if (tZvuk <= 0) { tZvuk = 0.25; zvukOkoli(W); }
    if (r && tPrace <= 0) { tPrace = 0.14 / Math.sqrt(r); zvukPrace(W); }
    if (U.demo) return; sledujCloveka(); bublinaKrok();
    if (tHud <= 0) { tHud = 0.25; hud(); pruhUtoku(); vzorek(W); }
    if (tPanel <= 0) { tPanel = 0.4; U.kresliPanely(); }
    if (tMapa <= 0) { tMapa = S.utok ? 0.4 : 1.2; minimapa(); }
    const d = Math.floor(S.den); if (d !== denUloz) { if (denUloz >= 0 && !U.zkouska && !S.konec) U.autosave(); denUloz = d; }
  }
  // pohyb zásob za poslední den – z čeho vychází „+12 za den“
  function vzorek(W) { const S = W.S; if (S.cas < vzorekCas || S.cas - vzorekCas > 200) { U.toky = []; vzorekCas = -99; } if (S.cas - vzorekCas < 3) return; vzorekCas = S.cas; U.toky.push({ t: S.cas, z: { ...W.zas }, p: S.penize }); while (U.toky.length && S.cas - U.toky[0].t > DATA.DEN) U.toky.shift(); }
  U.zaDen = co => { const q = U.toky[0], W = U.W; if (!q || W.S.cas - q.t < 15) return null; return ((co === 'penize' ? W.S.penize : W.zas[co] || 0) - (co === 'penize' ? q.p : q.z[co] || 0)) / (W.S.cas - q.t) * DATA.DEN; };
  U.autosave = async kam => { if (!zivaHra() || U.zkouska) return; try { await Ul.uloz(kam || 'auto', U.W); U.chybaUloz = ''; } catch (e) { if (U.chybaUloz !== e.message) Dialog.chyba(e.message + ' Uložte hru do souboru (Hra → Uložit do souboru).'); U.chybaUloz = e.message; } };

  /* ================= události ze simulace ================= */
  function smer(x, z) { const k = U.sc.kamTed, d = Math.hypot(x - k.x, z - k.z), dx = (x - k.x) * Math.cos(k.az) - (z - k.z) * Math.sin(k.az); return [mez(dx / (k.vzd * 0.6), -1, 1), mez(1.15 - d / (k.vzd * 1.1), 0, 1) * mez(34 / k.vzd, 0.25, 1)]; }
  const zvukNa = (j, x, z, k) => { if (x === undefined) { Zv.hraj(j, 0, k || 0.8); return; } const [p, s] = smer(x, z); Zv.hraj(j, p, s * (k || 1)); };
  function zpracuj(W) {
    const v = W.udalosti.splice(0); for (const e of v) {
      U.sc.udalost(e); if (U.demo) continue;
      switch (e.t) {
        case 'zprava': zprava(e.z); break;
        case 'strom': { const t = W.T.stromy[e.i]; zvukNa('strom', t.x, t.z); break; }
        case 'zboreni': case 'dopad': case 'katapult': case 'tetiva': case 'mec': case 'seka': case 'naraz': zvukNa(e.t, e.x, e.z); break;
        case 'smrt': case 'smrtN': zvukNa('smrt', e.x, e.z); break;
        case 'zvon': Zv.hraj('zvon', 0, 0.7); break;
        case 'roh': Zv.hraj('roh', 0, 0.7); break;
        case 'brana': { const s = W.D.podleId.get(e.id); if (s) { const [x, z] = C.stred(s); zvukNa('brana', x, z); } break; }
        case 'utok': if (!U.zkouska) U.autosave('predutokem'); if (U.nast.zpomalUtok && U.rychlost > 1) U.nastavRychlost(1); Zv.hraj('roh', 0, 0.8); if (!U.zkouska && !(U.mobil() && U.panel)) U.otevri('obrana'); break;
        case 'udalost': if (U.nast.pauzaUdalost && U.rychlost) { U.poUdalosti = U.rychlost; U.nastavRychlost(0); } Zv.hraj('zvonek', 0, 0.8); udalostKlic = ''; break;
        case 'poUtoku': if (U.zkouska) U.konecZkousky(e.r); else { Zv.hraj(e.r.pruniky.length ? 'hotovo' : 'vyhra', 0, 0.8); U.okna.rozbor(e.r); } break;
        case 'prohra': if (U.zkouska) U.konecZkousky(e.r); else { Zv.hraj('prohra', 0, 0.8); U.okna.prohra(); U.autosave(); } break;
        case 'kampan': Zv.hraj(e.v === 'vyhra' ? 'vyhra' : 'prohra', 0, 0.8); U.okna.konecUkolu(); break;
      }
      if (U.W !== W) return;
    }
  }

  /* ---------- zvuky okolí a práce ---------- */
  function zvukOkoli(W) {
    if (!Zv.bezi()) return; const S = W.S, k = U.sc.kamTed; let reka = 0; for (const [i, j] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) { const x = k.x + i, z = k.z + j; if (x > 0 && z > 0 && x < N && z < N && W.T.povrch[C.bunka(x, z)] === 3) reka += i || j ? 0.18 : 0.4; }
    let ohen = 0; for (const s of S.stavby) if (s.hori) { const [x, z] = C.stred(s); ohen = Math.max(ohen, smer(x, z)[1] * (0.4 + s.hori)); }
    const boj = !!S.utok && ['utok', 'pochod'].includes(S.utok.faze) && S.poplach; Zv.okoli({ obdobi: S.obdobi, noc: S.dne > 0.82 || S.dne < 0.08 ? 1 : 0, pocasi: S.pocasi.druh, reka: Math.min(1, reka), ohen: Math.min(1, ohen), vys: mez((k.vzd - 15) / 60, 0, 1), boj }); Zv.hudba(boj && !U.demo, S.obdobi);
  }
  const PRACE_ZVUK = { stavi: null, seka: 'sekera', busi: null };
  function zvukPrace(W) {
    if (!Zv.bezi() || W.S.utok && W.S.poplach) return; const l = W.S.lide; for (let i = 0; i < 6; i++) { const p = l[Math.random() * l.length | 0]; if (!p || p.uvnitr || !(p.dela in PRACE_ZVUK)) continue; const s = p.ukol && W.D.podleId.get(p.ukol.id); zvukNa(PRACE_ZVUK[p.dela] || (p.dela === 'busi' ? (p.role === 'kovar' ? 'kladivo' : 'dlato') : s && s.mat !== 'drevo' ? 'dlato' : 'kladivo'), p.x, p.z, 0.4); return; }
  }

  /* ================= kamera ================= */
  const klavesy = new Set();
  function posunKamery(dx, dy) { const k = U.sc.kam, c = Math.cos(k.az), s = Math.sin(k.az); k.x += c * dx - s * dy; k.z += -s * dx - c * dy; }   // dx doprava, dy dopředu
  function kameraKlavesy(dt) {
    if (!klavesy.size || U.demo) return; const k = U.sc.kam, v = dt * k.vzd * 0.85, m = (...a) => a.some(q => klavesy.has(q)); let x = 0, y = 0; if (m('KeyW', 'ArrowUp')) y++; if (m('KeyS', 'ArrowDown')) y--; if (m('KeyD', 'ArrowRight')) x++; if (m('KeyA', 'ArrowLeft')) x--; if (x || y) { U.clovekSleduj = false; posunKamery(x * v, y * v); }
    if (m('KeyQ')) k.az -= dt * 1.5; if (m('KeyE')) k.az += dt * 1.5; if (m('NumpadAdd', 'Equal', 'PageUp')) k.vzd *= Math.exp(-dt * 1.4); if (m('NumpadSubtract', 'Minus', 'PageDown')) k.vzd *= Math.exp(dt * 1.4);
  }
  U.skoc = (x, z, vzd) => { const k = U.sc.kam; k.x = x; k.z = z; if (vzd) k.vzd = vzd; else k.vzd = Math.min(k.vzd, 34); U.clovekSleduj = false; };
  U.domu = () => { const D = U.W.D; U.skoc(D.stred.x, D.stred.z + 1, 40); };
  function sledujCloveka() { if (!U.clovekSleduj || !U.clovek) return; const v = U.sc.vidit(U.clovek); if (v) { U.sc.kam.x += (v.x - U.sc.kam.x) * 0.12; U.sc.kam.z += (v.z - U.sc.kam.z) * 0.12; } }
  U.mobil = () => G.innerWidth < 760;

  /* ================= nástroje ================= */
  // {t:'zed'} · {t:'vez',druh} · {t:'brana'} · {t:'budova',typ,rot} · {t:'vykop',druh} · {t:'bourat'}
  const nas = { od: null, plan: null, klik: false, bunky: null, ceka: false, px: 0, py: 0, klic: '', posledni: null, dotyk: false };
  U.nas = nas; U.zpet = [];
  U.zvolNastroj = n => { if (!zivaHra()) return; zrusRozpracovane(); U.nastroj = n; if (n) { U.vyber([]); U.clovek = 0; if (n.t === 'budova') n.rot = n.rot || 0; if (U.mobil()) U.zavriPanel(); } $('plocha').classList.toggle('kresli', !!n); U.kresliPanely(true); listaNastroje(); };
  function zrusRozpracovane() { nas.od = nas.plan = nas.bunky = null; nas.klik = nas.ceka = false; nas.klic = ''; if (U.sc) U.sc.nahled(null); $('bublina').hidden = true; listaNastroje(); }
  U.zrus = () => { if (nas.od || nas.ceka || nas.bunky) { zrusRozpracovane(); return true; } if (U.nastroj) { U.zvolNastroj(null); return true; } if (U.vybrane.length || U.clovek) { U.vyber([]); return true; } if (U.panel) { U.zavriPanel(); return true; } return false; };
  const cil = (px, py) => U.sc.zasah(px, py, true);
  function rovne(a, b) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)) * Math.PI / 4; return [a[0] + Math.cos(u) * d, a[1] + Math.sin(u) * d]; }
  const falesna = o => ({ id: -1, stav: 1, kvalita: 1, hotovo: true, trosky: false, hori: 0, doplnky: {}, zasoby: {}, rez: {}, projekt: null, ...o });
  function nahledZdi(W, p, o) { return p.dily.map((d, i) => falesna({ id: -1 - i, typ: 'zed', mat: o.mat, vyska: o.vyska, tl: o.tl, a: d.a, c: d.c, b: d.b, ya: H.Teren.vyskaV(W.T, d.a[0], d.a[1]), yc: H.Teren.vyskaV(W.T, d.c[0], d.c[1]) })); }

  // spočítá plán podle místa kurzoru a ukáže náhled
  function planuj(px, py, shift) {
    const W = U.W, n = U.nastroj; if (!n || !W) return; const m = cil(px, py); nas.px = px; nas.py = py; if (!m) { return; } let kl;
    if (n.t === 'zed') {
      const o = { mat: U.hrad.mat, vyska: U.hrad.vyska, tl: U.hrad.tl }; if (!nas.od) { const q = B.prichyt(W, m.x, m.z); kl = 'z' + q; if (kl === nas.klic) return; nas.klic = kl; nas.plan = null; U.sc.nahled({ ok: true, kruh: { x: q[0], z: q[1], r: 0.7 } }); return; }
      let kam = [m.x, m.z]; if (shift) kam = rovne(nas.od, kam); kl = [Math.round(kam[0] * 2), Math.round(kam[1] * 2), o.mat, o.vyska, o.tl, W.verzeScena].join(); if (kl === nas.klic) return; nas.klic = kl; const p = nas.plan = B.planZdi(W, nas.od, kam, o); nas.kam = kam;
      U.sc.nahled({ stavby: p.dily.length ? nahledZdi(W, p, o) : [], ok: !p.chyba, kruh: p.kam ? { x: p.kam[0], z: p.kam[1], r: 0.7 } : { x: nas.od[0], z: nas.od[1], r: 0.7 } });
    } else if (n.t === 'vez') {
      const p = B.planVeze(W, m.x, m.z, n.druh), V = DATA.VEZE[n.druh]; kl = [p.x, p.z, p.chyba, W.verzeScena].join(); if (kl === nas.klic) return; nas.klic = kl; nas.plan = p; const y = Math.max(...p.b.map(k => W.T.vyska[k]));
      U.sc.nahled({ stavby: [falesna({ typ: 'vez', druh: n.druh, mat: V.mat, r: V.r, vyska: V.vyska, x: p.x, z: p.z, y, b: p.b })], ok: !p.chyba, kruh: { x: p.x, z: p.z, r: DATA.VOJACI.strelec.dosah } });
    } else if (n.t === 'brana') {
      const q = U.sc.zasah(px, py), s = q && q.id ? W.D.podleId.get(q.id) : null, p = B.planBrany(W, s); kl = (s ? s.id : 0) + '/' + p.chyba; if (kl === nas.klic) return; nas.klic = kl; nas.plan = p; nas.dil = s;
      U.sc.nahled(s && C.jeLinie(s) ? { stavby: [falesna({ ...s, id: s.id, typ: s.typ === 'zed' ? 'brana' : s.typ, stav: 1, projekt: null, hotovo: true, trosky: false, vyska: s.vyska + (s.typ === 'zed' ? DATA.BRANA[s.mat].vyskaPlus : 0), otevrena: true })], ok: !p.chyba } : null);
    } else if (n.t === 'budova') {
      const D = DATA.BUDOVY[n.typ], p = B.planBudovy(W, n.typ, m.x, m.z, n.rot); kl = [p.x, p.z, n.rot, p.chyba, W.verzeScena].join(); if (kl === nas.klic) return; nas.klic = kl; nas.plan = p;
      U.sc.nahled({ stavby: p.b.length && p.yMax !== undefined ? [falesna({ typ: n.typ, mat: D.mat, x: p.x, z: p.z, w: p.w, h: p.h, rot: n.rot, y: p.yMax, ymin: p.y, b: p.b, vyska: 2.1, faze: 'roste', osev: 1, pece: 0.4, sklizeno: 0 })] : [], ok: !p.chyba, bunky: D.plocha ? p.b : null, kruh: D.potrebuje === 'les' ? { x: p.x, z: p.z, r: 9 } : null });
    } else if (n.t === 'vykop') {
      if (!nas.bunky) { kl = 'v' + m.c; if (kl === nas.klic) return; nas.klic = kl; U.sc.nahled({ ok: true, bunky: stetec(m.x, m.z) }); return; }
      const a = nas.posledni || [m.x, m.z]; for (const c of C.rastr(a[0], a[1], m.x, m.z)) for (const d of stetec(c % N + 0.5, ((c / N) | 0) + 0.5)) nas.bunky.add(d); nas.posledni = [m.x, m.z]; kl = 'v' + nas.bunky.size; if (kl === nas.klic) return; nas.klic = kl; U.sc.nahled({ ok: true, bunky: [...nas.bunky] });
    } else if (n.t === 'bourat') { const q = U.sc.zasah(px, py), id = q ? q.id : 0; nas.dil = id ? W.D.podleId.get(id) : null; nas.pr = q && !id && W.D.prikop[q.c] ? q : null; kl = 'b' + id + (nas.pr ? nas.pr.c : ''); if (kl === nas.klic) return; nas.klic = kl; U.sc.vyber([], id); }
  }
  function stetec(x, z) { const v = [], s = U.hrad.sirka, a = Math.floor(x), b = Math.floor(z); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const X = a + i, Z = b + j; if (X > 0 && Z > 0 && X < N && Z < N) v.push(Z * N + X); } return v; }
  U.prekresliNahled = () => { nas.klic = ''; if (U.nastroj) planuj(nas.px, nas.py); listaNastroje(); };

  function poloz(shift) {                                   // potvrzení plánu
    const W = U.W, n = U.nastroj; let r; if (!n) return;
    if (n.t === 'zed') { if (!nas.od || !nas.plan) return; r = P.zed(W, nas.od, nas.kam, { mat: U.hrad.mat, vyska: U.hrad.vyska, tl: U.hrad.tl }); }
    else if (n.t === 'vez') r = P.vez(W, nas.plan.x, nas.plan.z, n.druh); else if (n.t === 'brana') r = P.brana(W, nas.dil ? nas.dil.id : 0);
    else if (n.t === 'budova') r = P.budova(W, n.typ, nas.plan.x, nas.plan.z, n.rot); else if (n.t === 'vykop') r = P.vykop(W, n.druh, [...nas.bunky]);
    if (!r.ok) { U.chyba(r.proc); if (n.t === 'vykop') zrusRozpracovane(); return false; }
    Zv.hraj('polozit', 0, 0.8); if (n.t !== 'brana') U.zpet.push({ ids: r.ids, W }); else U.zpet.push({ ids: [], W }); if (U.zpet.length > 30) U.zpet.shift(); const konec = r.konec, dal = n.t === 'zed' && nas.klik; zrusRozpracovane();
    if (dal) { nas.od = konec; nas.klik = true; } else if (!shift && (n.t === 'brana' || n.t === 'budova' && !['pole', 'domek'].includes(n.typ))) U.zvolNastroj(null);
    if (n.t !== 'zed' && !U.nastroj && r.ids.length === 1 && !U.mobil()) U.vyber(r.ids); U.kresliPanely(true); return true;
  }
  U.poloz = poloz;
  U.vratit = () => { let q; while ((q = U.zpet.pop()) && q.W !== U.W); if (!q) return U.chyba('Není co vracet.'); let n = 0; for (const id of q.ids) { const s = U.W.D.podleId.get(id) || U.W.S.stavby.find(x => x.id === id); if (s && !s.hotovo && s.projekt) { P.zrus(U.W, id); n++; } } if (!n) return U.chyba('Poslední stavba už stojí, jde jen zbourat.'); Zv.hraj('klik'); U.vyber(U.vybrane); };
  U.chyba = t => { if (!t) return; Zv.hraj('chyba', 0, 0.6); toast({ druh: 'chyba', text: t }, 4); };

  /* ---------- odhad doby a bublina s cenou ---------- */
  U.odhad = H.Hra.odhad;
  U.dny = d => !isFinite(d) ? 'nikdy' : d < 0.12 ? 'chvilka' : d < 0.95 ? `${cislo(Math.max(1, Math.round(d * 10)) / 10, 1)} dne` : `${cislo(d, d < 5 ? 1 : 0)} ${d < 1.05 ? 'den' : d % 1 > 0.05 && d < 5 ? 'dne' : d < 4.5 ? 'dny' : 'dní'}`;
  U.cenaText = (cena, W) => Object.keys(cena).filter(c => cena[c] >= 0.5).map(c => { const mam = W ? B.celkem(W, c) : 1e9; return `<span class="cena${mam < cena[c] ? ' malo' : ''}" title="${DATA.SUROVINY[c].nazev}: potřeba ${cislo(Math.ceil(cena[c]))}${W ? `, máte ${cislo(Math.floor(mam))}` : ''}">${DATA.SUROVINY[c].ikona} ${cislo(Math.ceil(cena[c]))}</span>`; }).join(' ') || '<span class="cena">jen práce</span>';
  function popisPlanu() {
    const W = U.W, n = U.nastroj; if (!n) return ''; let p = nas.plan;
    if (n.t === 'bourat') { if (nas.pr) return '<b>Zasypat příkop</b>'; const s = nas.dil; return s ? `<b>${esc(B.nazev(s))}</b><br>${s.typ === 'tvrz' ? 'Tvrz zbourat nejde.' : s.projekt && !s.hotovo ? 'Zrušit stavbu, materiál se vrátí.' : 'Zbourat. Část materiálu se vrátí.'}` : ''; }
    if (n.t === 'vykop') { if (!nas.bunky) return ''; const k = nas.bunky.size; p = { cena: {}, prace: k * DATA[n.druh === 'prikop' ? 'PRIKOP' : 'CESTA'].prace, varovani: [] }; const o = U.odhad(W, p); return `<b>${DATA[n.druh === 'prikop' ? 'PRIKOP' : 'CESTA'].nazev}: ${k} polí</b><br>⏱️ <span>${U.dny(o.dny)}</span> <span>při ${o.lidi} ${o.lidi === 1 ? 'člověku' : 'lidech'}</span>`; }
    if (!p) return n.t === 'zed' && !nas.od ? '' : ''; if (p.chyba) return `<span class="zle">⛔ ${esc(p.chyba)}</span>`;
    const o = U.odhad(W, p), ch = Object.keys(o.chybi); let h = `<div>${U.cenaText(p.cena, W)}</div>`; if (n.t === 'zed') h = `<b>${cislo(p.delka * 2)} m</b> · <span>${p.dily.length} ${p.dily.length === 1 ? 'díl' : p.dily.length < 5 ? 'díly' : 'dílů'}</span>` + h;
    h += o.stavitelu ? `<div>⏱️ <span>asi ${U.dny(o.dny)}</span> <span>při ${o.lidi} ${o.lidi === 1 ? 'člověku' : 'lidech'}</span>${o.fronta > 0.3 ? `, <span>před tím ${U.dny(o.fronta)} jiných staveb</span>` : ''}</div>` : '<div class="zle">Nemáte žádné stavitele (panel Lidé).</div>';
    if (ch.length) h += `<div class="zle">Chybí ${ch.map(c => `${o.chybi[c]} ${DATA.SUROVINY[c].ikona}`).join(', ')}, stavba na ně počká.</div>`; const zd = n.t === 'zed' ? U.hrad.mat !== 'drevo' : n.t === 'vez' ? DATA.VEZE[n.druh].mat !== 'drevo' : n.t === 'budova' && ['lomovy', 'kvadry'].includes(DATA.BUDOVY[n.typ].mat); if (zd && W.S.obdobi === 3) h += '<div class="zle">V zimě malta netuhne, práce začne na jaře.</div>';
    for (const v of p.varovani) h += `<div class="pozor">⚠️ ${esc(v)}</div>`; if (p.okoli && n.t === 'budova') h += `<div class="ticho">${{ les: 'Stromů v okolí', skala: 'Skála v dosahu', ruda: 'Ruda v dosahu', voda: 'Voda v dosahu' }[DATA.BUDOVY[n.typ].potrebuje]}: ${p.okoli.n}</div>`; return h;
  }
  let bubKlic = '';
  function bublinaKrok() {
    const b = $('bublina'), t = U.nastroj ? popisPlanu() : ''; if (nas.dotyk) { b.hidden = true; const q = $('potvrzeni'); if (nas.ceka) { if (q.hidden) q.hidden = false; const h = t; if (h !== q.dataset.h) { q.dataset.h = h; q.firstElementChild.innerHTML = h; } } else if (!q.hidden) q.hidden = true; return; }
    if (!$('potvrzeni').hidden) $('potvrzeni').hidden = true; if (!t || !nas.nad) { b.hidden = true; return; } if (t !== bubKlic) { bubKlic = t; b.innerHTML = t; } b.hidden = false; const r = $('plocha').getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight; let x = nas.px - r.left + 18, y = nas.py - r.top + 18; if (x + w > r.width - 8) x = nas.px - r.left - w - 14; if (y + h > r.height - 8) y = nas.py - r.top - h - 14; b.style.transform = `translate(${Math.max(4, x)}px,${Math.max(4, y)}px)`;
  }
  const NAZEV_NAS = n => n.t === 'zed' ? DATA.MATERIALY[U.hrad.mat].nazev : n.t === 'vez' ? DATA.VEZE[n.druh].nazev : n.t === 'brana' ? 'Brána' : n.t === 'budova' ? DATA.BUDOVY[n.typ].nazev : n.t === 'vykop' ? DATA[n.druh === 'prikop' ? 'PRIKOP' : 'CESTA'].nazev : 'Bourání';
  function rada(n) { const d = nas.dotyk || matchMedia('(pointer: coarse)').matches; return { zed: nas.klik ? 'Klikněte na konec úseku, Esc ukončí' : d ? 'Táhněte prstem od začátku do konce' : 'Táhněte myší, nebo klikejte bod po bodu', vez: 'Klikněte na konec hradby', brana: 'Klikněte na díl hradby', budova: d ? 'Klepněte na místo' : 'Klikněte na místo, R otočí', vykop: 'Táhněte po zemi', bourat: 'Klikněte na stavbu nebo příkop' }[n.t]; }
  function listaNastroje() { const q = $('nastroj'), n = U.nastroj; q.hidden = !n; if (!n) return; q.innerHTML = `<b>${esc(NAZEV_NAS(n))}</b><span>${rada(n)}</span>${n.t === 'budova' ? '<button data-akce="otocit" title="Otočit (R)">⟳</button>' : ''}<button data-akce="zpet" title="Vrátit poslední stavbu (Ctrl+Z)">↶</button><button data-akce="konecNastroje" title="Ukončit (Esc)">✕</button>`; }
  U.listaNastroje = listaNastroje;

  /* ================= výběr ================= */
  U.vyber = ids => { const W = U.W; U.vybrane = (ids || []).filter(id => W && W.S.stavby.some(s => s.id === id)); if (U.vybrane.length) U.clovek = 0; if (U.sc) U.sc.vyber(U.vybrane); U.kresliPanely(true); };
  function klikNaSvet(px, py, shift) {
    const W = U.W, p = U.sc.clovek(px, py), q = U.sc.zasah(px, py), s = q && q.id ? W.D.podleId.get(q.id) : null;
    if (p && !shift && !(s && C.jeHradba(s) && p.top && U.sc.kam.vzd > 30)) { U.vyber([]); U.clovek = p.id; Zv.hraj('klik', 0, 0.5); U.kresliPanely(true); return; }
    U.clovek = 0; if (!s) { if (!shift) U.vyber([]); return; } Zv.hraj('klik', 0, 0.5); if (shift) U.vyber(U.vybrane.includes(s.id) ? U.vybrane.filter(i => i !== s.id) : [...U.vybrane, s.id]); else U.vyber([s.id]);
  }

  /* ================= myš a dotyk ================= */
  const prsty = new Map(); let gesto = null, tah = null;
  function meritko() { const k = U.sc.kamTed, h = $('platno').clientHeight || 1; return 2 * k.vzd * Math.tan(U.sc.kamera.fov * Math.PI / 360) / h; }
  function posunMysi(dx, dy) { const m = meritko(); U.clovekSleduj = false; posunKamery(-dx * m, dy * m / Math.max(0.35, Math.sin(U.sc.kam.el))); }
  function dole(e) {
    if (!zivaHra()) return; Zv.start(); const pl = $('platno'); try { pl.setPointerCapture(e.pointerId); } catch (x) { /* ukazatel už skončil */ } prsty.set(e.pointerId, { x: e.clientX, y: e.clientY }); nas.dotyk = e.pointerType !== 'mouse'; nas.nad = true; schovej(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (prsty.size === 2) { if (tah && tah.kresli && nas.dotyk) zrusRozpracovane(); tah = null; const [a, b] = [...prsty.values()]; gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), u: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; } if (prsty.size > 2) return;
    const n = U.nastroj; tah = { b: e.button, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, jel: false, kresli: false, shift: e.shiftKey };
    if (e.button !== 0 || !n) return; planuj(e.clientX, e.clientY, e.shiftKey);
    if (n.t === 'zed') { const m = cil(e.clientX, e.clientY); if (!m) return; tah.kresli = true; if (nas.ceka) { nas.ceka = false; nas.od = null; } if (!nas.klik) { nas.od = B.prichyt(U.W, m.x, m.z); nas.klic = ''; nas.plan = null; } } else if (n.t === 'vykop') { nas.bunky = new Set(); nas.posledni = null; nas.klic = ''; nas.ceka = false; tah.kresli = true; planuj(e.clientX, e.clientY); }
  }
  function pohyb(e) {
    if (!zivaHra()) return; const q = prsty.get(e.pointerId); if (e.pointerType === 'mouse') { nas.dotyk = false; nas.nad = true; }
    if (!q) { if (U.nastroj && e.pointerType === 'mouse') { nas.px = e.clientX; nas.py = e.clientY; if (!nas.ceka) naplanovano = { x: e.clientX, y: e.clientY, s: e.shiftKey }; } else if (!U.nastroj) naplanovano = { x: e.clientX, y: e.clientY, jen: true }; return; }
    const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (gesto && prsty.size >= 2) { const [a, b] = [...prsty.values()], d = Math.hypot(a.x - b.x, a.y - b.y), u = Math.atan2(b.y - a.y, b.x - a.x), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; let du = u - gesto.u; if (du > Math.PI) du -= 6.2832; if (du < -Math.PI) du += 6.2832; const k = U.sc.kam; k.vzd = mez(k.vzd * gesto.d / Math.max(20, d), 9, 92); k.az += du; posunMysi(x - gesto.x, y - gesto.y); gesto = { d: Math.max(20, d), u, x, y }; return; }
    if (!tah) return; if (!tah.jel && Math.hypot(e.clientX - tah.x0, e.clientY - tah.y0) > (nas.dotyk ? 9 : 5)) { tah.jel = true; $('platno').classList.add('tahne'); }
    if (tah.kresli) { naplanovano = { x: e.clientX, y: e.clientY, s: e.shiftKey }; return; } if (!tah.jel) return;
    if (tah.b === 2) { const k = U.sc.kam; k.az -= dx * 0.0062; k.el = mez(k.el + dy * 0.0045, 0.28, 1.45); } else posunMysi(dx, dy);
  }
  function nahore(e) {
    const byl = prsty.delete(e.pointerId); if (gesto) { if (prsty.size < 2) gesto = null; tah = null; return; } if (!byl || !tah || !zivaHra()) return; const t = tah, n = U.nastroj; tah = null; $('platno').classList.remove('tahne'); if (e.type === 'pointercancel') { if (t.kresli) zrusRozpracovane(); return; }
    if (t.b === 2) { if (!t.jel) U.zrus(); return; } if (t.b !== 0) return;
    if (!n) { if (!t.jel) klikNaSvet(e.clientX, e.clientY, e.shiftKey); return; }
    if (n.t === 'zed') { if (!nas.od) return; planuj(e.clientX, e.clientY, e.shiftKey); const m = cil(e.clientX, e.clientY), d = m ? Math.hypot(m.x - nas.od[0], m.z - nas.od[1]) : 0; if (nas.klik) { if (nas.plan) poloz(e.shiftKey); return; } if (d < 1.2 || !t.jel) { nas.klik = true; nas.klic = ''; listaNastroje(); return; } if (nas.dotyk) { nas.ceka = true; return; } poloz(e.shiftKey); return; }
    if (n.t === 'vykop') { if (!nas.bunky || !nas.bunky.size) return; if (nas.dotyk) { nas.ceka = true; return; } poloz(); return; }
    if (t.jel) return; planuj(e.clientX, e.clientY, e.shiftKey);
    if (n.t === 'bourat') { if (nas.pr) { const c = nas.pr.c, v = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v.push(c + j * N + i); const r = P.zasypat(U.W, v); if (!r.ok) U.chyba(r.proc); else Zv.hraj('polozit'); return; } if (!nas.dil) return; const r = P.bourat(U.W, nas.dil.id); if (!r.ok) U.chyba(r.proc); else Zv.hraj('polozit', 0, 0.7); nas.klic = ''; return; }
    if (nas.dotyk) { nas.ceka = !!nas.plan; return; } if (nas.plan) poloz(e.shiftKey);
  }
  let naplanovano = null, najeto = 0; const naplanujKrok = () => { requestAnimationFrame(naplanujKrok); const q = naplanovano; if (!q || !zivaHra()) return; naplanovano = null; if (q.jen) { if (U.nastroj) return; const z = U.sc.zasah(q.x, q.y), id = z ? z.id : 0; if (id !== najeto) { najeto = id; U.sc.vyber(U.vybrane, id); } $('platno').style.cursor = id ? 'pointer' : ''; } else planuj(q.x, q.y, q.s); };
  function kolecko(e) {
    e.preventDefault(); if (!zivaHra()) return; const k = U.sc.kam, p = U.sc.zasah(e.clientX, e.clientY, true), st = k.vzd, d = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaY; k.vzd = mez(k.vzd * Math.exp(mez(d, -260, 260) * 0.0014), 9, 92); if (p && k.vzd < st) { const f = 1 - k.vzd / st; k.x += (p.x - k.x) * f; k.z += (p.z - k.z) * f; U.clovekSleduj = false; }
  }

  /* ================= klávesy ================= */
  function klavesa(e) {
    if (e.target.closest && e.target.closest('input,select,textarea')) return; if (document.querySelector('dialog[open]')) return; if (!zivaHra()) return; Zv.start();
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); U.vratit(); return; } if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); U.okna.pozice('uloz'); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'NumpadAdd', 'NumpadSubtract', 'Equal', 'Minus', 'PageUp', 'PageDown'].includes(e.code)) { if (e.target.closest && e.target.closest('.nabidka,[role=tab]') && e.code.startsWith('Arrow')) return; klavesy.add(e.code); if (e.code.startsWith('Arrow') || e.code.startsWith('Page')) e.preventDefault(); return; }
    if (e.repeat) return; const naTl = e.target.closest && e.target.closest('button,a,summary');
    const K = { Space: () => { if (naTl) return false; U.pauza(); }, Digit1: () => U.nastavRychlost(1), Digit2: () => U.nastavRychlost(2), Digit3: () => U.nastavRychlost(4), Digit4: () => U.nastavRychlost(4), Digit0: () => U.nastavRychlost(0), KeyB: () => U.prepni('stavet'), KeyL: () => U.prepni('lide'), KeyU: () => U.prepni('udrzba'), KeyO: () => U.prepni('obrana'), KeyT: () => U.prepni('obchod'), KeyK: () => U.prepni('kronika'), KeyV: () => U.nastavVrstvu(1), KeyC: () => U.nastavVrstvu(2), KeyR: () => U.akce.otocit(), KeyM: () => U.akce.minimapa(), Home: () => U.domu(), KeyH: () => U.domu(), Escape: () => { if (!schovej()) U.zrus(); }, Delete: () => U.akce.bourat && U.vybrane.length && U.akce.bourat(), F1: () => U.okna.napoveda(), KeyX: () => U.zvolNastroj(U.nastroj && U.nastroj.t === 'bourat' ? null : { t: 'bourat' }), Enter: () => { if (naTl || !nas.ceka) return false; poloz(); } }[e.code];
    if (K && K() !== false) e.preventDefault();
  }

  /* ================= vrstvy ================= */
  U.nastavVrstvu = n => { if (!zivaHra()) return; U.vrstva = U.vrstva === n ? 0 : n; U.sc.vrstva(U.vrstva); if (U.vrstva && U.W.S.kampan) U.W.S.kampan.vrstva = true; if (U.vrstva && U.W.S.radce) U.W.S.radce.vrstva = true; const l = $('legenda'); l.hidden = !U.vrstva; l.innerHTML = U.vrstva === 1 ? '<b>Stav hradu</b><i class="prechod s1"></i><span>rozpadá se</span><span>v pořádku</span>' : '<b>Pokrytí střelbou</b><i class="prechod s2"></i><span>nikdo nedostřelí</span><span>hodně střelců</span>'; for (const b of document.querySelectorAll('[data-vrstva]')) b.setAttribute('aria-pressed', String(+b.dataset.vrstva === U.vrstva)); };

  /* ================= horní pruh ================= */
  let hudKlic = ''; const OBD = ['🌱', '☀️', '🍂', '❄️'];
  function hud() {
    const W = U.W, S = W.S, z = W.zas, n = S.lide.length, voj = S.lide.filter(L.VOJAK).length, luz = n - S.bezStrechy + S.volnaLuzka, dnyJ = (z.jidlo || 0) / Math.max(1, n * (W.kuchar ? 0.85 : 1)), po = H.Svet.POCASI_NAZVY[S.pocasi.druh] || ['', ''], den = Math.floor(S.den % DATA.OBDOBI) + 1, st = f => f ? ' zle' : '';
    const pol = (id, ik, t, trida, tit) => `<button type="button" class="hodnota${trida}" data-akce="vysvetli:${id}" title="${tit}"><span class="ik">${ik}</span><b>${t}</b></button>`; let h = '';
    h += `<button type="button" class="hodnota datum" data-akce="vysvetli:cas" title="${DATA.OBDOBI_NAZVY[S.obdobi]}, rok ${S.rok}, ${po[1]}"><span class="ik">${OBD[S.obdobi]}</span><span class="d2"><b><span>${DATA.OBDOBI_NAZVY[S.obdobi][0].toUpperCase() + DATA.OBDOBI_NAZVY[S.obdobi].slice(1)}</span> ${den}/5 · <span>rok ${S.rok}</span></b><i style="--p:${Math.round((S.den % DATA.OBDOBI) / DATA.OBDOBI * 100)}%"></i></span><span class="ik poc">${po[0]}</span></button>`;
    for (const co of ['drevo', 'kamen', 'vapno', 'zelezo']) h += pol(co, DATA.SUROVINY[co].ikona, cislo(Math.floor(z[co] || 0)), S.chybi && S.chybi[co] ? ' zle' : '', DATA.SUROVINY[co].nazev);
    h += pol('jidlo', '🍞', `${cislo(Math.floor(z.jidlo || 0))} <small>${dnyJ > 99 ? '99+' : Math.floor(dnyJ)} d</small>`, st(dnyJ < 3), 'Jídlo a na kolik dní vystačí') + pol('zbrane', '⚔️', cislo(Math.floor(z.zbrane || 0)), '', 'Zbraně') + pol('sipy', '🏹', cislo(Math.floor(z.sipy || 0)), st(z.sipy < 30), 'Šípy');
    if (S.oblezeni) h += pol('voda', '💧', cislo(Math.floor(S.voda)), st(S.voda < n), 'Voda v hradu');
    h += pol('lide', '👥', `${n}<small>/${luz}</small>`, st(S.bezStrechy > 0 && S.obdobi === 3), 'Obyvatelé a lůžka') + pol('vojaci', '🛡️', voj, '', 'Vojáci') + pol('spok', S.spok > 60 ? '😊' : S.spok > 40 ? '😐' : '😠', Math.round(S.spok), st(S.spok < 35), 'Spokojenost') + pol('penize', '🪙', cislo(Math.floor(S.penize)), st(S.penize < 10), 'Mince');
    const hr = S.hrozba; if (hr && hr.znamo && !S.utok) { const d = hr.den - S.den; h += `<button type="button" class="hodnota hrozba" data-akce="panel:obrana" title="Blíží se nepřítel"><span class="ik">⚠️</span><b>${esc(hr.jmeno)}</b> <small>${d < 1 ? 'už dnes' : 'za ' + H.Svet.dnu(Math.round(d))}</small></button>`; }
    if (h !== hudKlic) { hudKlic = h; const q = $('hud'); if (!drzi(q)) { const kde = q.scrollLeft; q.innerHTML = h; q.scrollLeft = kde; } else hudKlic = ''; }
    for (const b of document.querySelectorAll('[data-rychlost]')) b.setAttribute('aria-pressed', String(+b.dataset.rychlost === U.rychlost)); $('plocha').classList.toggle('pauza', U.rychlost === 0 && !S.konec); if (!$('vysvetlivka').hidden) kresliVysv();
  }
  U.hud = () => { hudKlic = ''; hud(); };
  // dokud je v bloku stisknuté tlačítko nebo píše uživatel, blok se nepřekresluje (klik by se ztratil)
  let stisk = null; const drzi = q => (stisk && q.contains(stisk)) || (document.activeElement && q.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]),select')); U.drzi = drzi;

  /* ---------- vysvětlivky k číslům ---------- */
  let vysvCo = '', vysvU = null, vysvKl = '';
  function kresliVysv() { const h = U.vysvetleni(vysvCo); if (h === vysvKl) return; vysvKl = h; const q = $('vysvetlivka'); q.innerHTML = h; const r = $('plocha').getBoundingClientRect(), b = vysvU ? vysvU.getBoundingClientRect() : r; q.style.left = mez(b.left - r.left, 6, Math.max(6, r.width - q.offsetWidth - 6)) + 'px'; q.style.top = mez(b.bottom - r.top + 6, 6, Math.max(6, r.height - q.offsetHeight - 6)) + 'px'; }
  function schovej() { const q = $('vysvetlivka'); if (q.hidden) return false; q.hidden = true; vysvCo = ''; return true; }
  U.akce.vysvetli = (co, el) => { if (vysvCo === co && !$('vysvetlivka').hidden) { schovej(); return; } vysvCo = co; vysvKl = ''; const r = el.getBoundingClientRect(); vysvU = { getBoundingClientRect: () => r }; $('vysvetlivka').hidden = false; kresliVysv(); };

  /* ================= pruh útoku ================= */
  const FAZE = { pochod: 'táhnou k hradu', priprava: 'staví tábor a stroje', obkliceni: 'obklíčili hrad a čekají', utok: 'útočí na hradby', prestavka: 'sbírají síly v táboře', odchod: 'odcházejí' }; U.FAZE = FAZE; let utKlic = '';
  function pruhUtoku() {
    const S = U.W.S, u = S.utok, q = $('utok'); let h = ''; if (U.zkouska) h += '<span class="zk">Zkouška nanečisto</span>';
    if (u) { const z = u.nep.length; h += `<span class="ut-t"><b>${esc(u.jmeno)}</b> <span>${u.typ === 'lupici' && u.faze === 'utok' ? 'jdou po zásobách' : FAZE[u.faze] || ''}</span></span><span class="ut-p" title="Zbývá ${z} z ${u.pocatek}"><i style="width:${Math.round(z / u.pocatek * 100)}%"></i><b>${z} / ${u.pocatek}</b></span><button type="button" data-akce="ukazUtok">Ukázat</button>`; }
    if (U.zkouska) h += '<button type="button" data-akce="konecZkousky">Ukončit zkoušku</button>'; if (h === utKlic) return; if (drzi(q)) return; utKlic = h; q.hidden = !h; q.innerHTML = h;
  }
  U.akce.ukazUtok = () => { const u = U.W.S.utok; if (!u) return; const e = u.nep.filter(q => q.stav !== 'pryc'), v = u.faze === 'utok' && e.length ? e : u.nep; if (!v.length) return; const d = U.W.D.stred; v.sort((a, b) => Math.hypot(a.x - d.x, a.z - d.z) - Math.hypot(b.x - d.x, b.z - d.z)); const m = v[Math.floor(v.length / 4)]; U.skoc(m.x, m.z, 30); };

  /* ================= zprávy ================= */
  const IK = { dobre: '✅', zle: '⚠️', utok: '⚔️', stavba: '🔨', obdobi: '📅', udalost: '📜', chyba: '⛔' }; U.IK_ZPRAV = IK;
  function zprava(z) { if (z.tise || z.udalost || z.rozbor) return; if (z.druh === 'zle') Zv.hraj('chyba', 0, 0.25); else if (z.druh === 'stavba') Zv.hraj('hotovo', 0, 0.35); toast(z, z.druh === 'utok' ? 11 : z.druh === 'zle' ? 9 : 6); }
  function toast(z, s) {
    const q = $('zpravy'), e = document.createElement('div'); for (const x of q.children) if (x.dataset.t === z.text) x.remove(); e.className = 'zprava ' + z.druh; e.dataset.t = z.text; const kam = z.x !== undefined || z.id || z.panel; e.innerHTML = `<span class="ik">${IK[z.druh] || 'ℹ️'}</span><${kam ? 'button type="button"' : 'span'} class="tx">${esc(z.text)}</${kam ? 'button' : 'span'}>`; if (kam) e.querySelector('.tx').onclick = () => { U.jdiNaZpravu(z); e.remove(); }; q.appendChild(e); const nej = U.mobil() ? 2 : 4; while (q.children.length > nej) q.firstChild.remove(); setTimeout(() => { e.classList.add('pryc'); setTimeout(() => e.remove(), 400); }, s * 1000);
  }
  U.jdiNaZpravu = z => { if (z.panel) U.otevri(z.panel); if (z.id) { const s = U.W.D.podleId.get(z.id); if (s) { const [x, y] = C.stred(s); U.skoc(x, y); if (!z.panel) U.vyber([s.id]); return; } } if (z.x !== undefined) U.skoc(z.x, z.z); };

  /* ================= minimapa ================= */
  let podklad = null, podT = null;
  const barvaBunky = (T, c) => { const p = T.povrch[c], h = T.vyska[c], k = 0.82 + 0.05 * Math.min(7, h); const b = p === 3 ? [70, 112, 134] : p === 5 ? [150, 115, 75] : p === 4 ? [176, 140, 98] : p === 1 ? [150, 146, 138] : p === 2 ? [168, 104, 72] : [122, 142, 78]; return p === 3 ? b : b.map(x => Math.min(255, x * k)); };
  U.podkladMapy = (T, pokaceno) => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), o = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { let b = barvaBunky(T, i); const s = T.stromBunky[i]; if (s >= 0 && !(pokaceno && s in pokaceno)) b = [62, 92, 48]; const iz = T.vyska[i], vl = i % N ? T.vyska[i - 1] : iz, st = mez(1 + (iz - vl) * 0.22, 0.7, 1.25); o.data.set([b[0] * st, b[1] * st, b[2] * st, 255], i * 4); } x.putImageData(o, 0, 0); return c; };
  function minimapa() {
    const q = $('mapa'); if (q.parentNode.hidden) return; const W = U.W, S = W.S, k = q.width / N, x = q.getContext('2d'), kl = Object.keys(S.pokaceno).length; if (!podklad || podT !== W.T || Math.abs(podklad.kl - kl) > 6) { podklad = U.podkladMapy(W.T, S.pokaceno); podklad.kl = kl; podT = W.T; }
    x.imageSmoothingEnabled = true; x.drawImage(podklad, 0, 0, q.width, q.height); x.fillStyle = 'rgba(70,52,38,.8)'; for (const c of S.prikopy) x.fillRect(c % N * k, ((c / N) | 0) * k, k, k);
    for (const s of S.stavby) { if (C.jeLinie(s)) { x.strokeStyle = s.trosky ? '#8a3a2a' : s.typ === 'brana' ? '#f0c040' : s.hotovo ? (s.mat === 'drevo' ? '#8a5a2c' : '#f1ede2') : 'rgba(240,235,220,.45)'; x.lineWidth = 2.2 * k / 1.6; x.beginPath(); x.moveTo(s.a[0] * k, s.a[1] * k); x.lineTo(s.c[0] * k, s.c[1] * k); x.stroke(); } else if (s.typ === 'vez') { x.fillStyle = '#fff'; x.beginPath(); x.arc(s.x * k, s.z * k, 1.9 * k, 0, 7); x.fill(); } else if (s.typ !== 'vykop') { x.fillStyle = s.typ === 'pole' ? '#cdb45a' : s.hori ? '#ff7a20' : s.typ === 'tvrz' ? '#c23a2c' : s.hotovo ? '#a4573c' : 'rgba(164,87,60,.5)'; x.fillRect((s.x - s.w / 2) * k, (s.z - s.h / 2) * k, s.w * k, s.h * k); } }
    for (const v of S.vozy) { x.fillStyle = '#fff3c0'; x.fillRect(v.x * k - 1.5, v.z * k - 1.5, 3, 3); } if (S.utok) { x.fillStyle = '#ff2a1a'; for (const e of S.utok.nep) x.fillRect(e.x * k - 1, e.z * k - 1, 2.4, 2.4); } const m = U.sc.kamTed, a = m.az, r = m.vzd * 0.5; x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); for (const [i, j] of [[-0.9, -0.9], [0.9, -0.9], [1.25, 1.1], [-1.25, 1.1]]) { const X = (m.x + (Math.cos(a) * i - Math.sin(a) * j) * r) * k, Z = (m.z + (-Math.sin(a) * i - Math.cos(a) * j) * r) * k; x.lineTo(X, Z); } x.closePath(); x.stroke();
  }
  U.akce.minimapa = () => { const q = $('minimapa'); q.hidden = !q.hidden; U.nast.mapa = !q.hidden; U.ulozNast(); minimapa(); const b = document.querySelector('[data-akce=minimapa]'); if (b) b.setAttribute('aria-pressed', String(!q.hidden)); };

  /* ================= otevření hry ================= */
  U.spustHru = (W, o) => {
    o = o || {}; U.W = W; U.demo = !!o.demo; akum = 0; denUloz = Math.floor(W.S.den); vzorekCas = -99; U.toky = []; U.zpet = []; U.nastroj = null; U.vybrane = []; U.clovek = 0; U.clovekSleduj = false; podklad = null; hudKlic = utKlic = ''; udalostKlic = ''; $('zpravy').innerHTML = ''; schovej(); if (U.vrstva) { U.sc.vrstva(0); U.vrstva = 0; $('legenda').hidden = true; for (const b of document.querySelectorAll('[data-vrstva]')) b.setAttribute('aria-pressed', 'false'); } if (!o.demo) W.udalosti = W.udalosti.filter(e => e.t !== 'strom');
    if (!U.zkouska && !o.navrat) U.zkouska = null; U.sc.nastav(W); zrusRozpracovane(); document.body.classList.toggle('demo', U.demo); if (o.kamera) Object.assign(U.sc.kam, o.kamera); if (U.demo) { U.panel = ''; U.rychlost = 1; } else { U.rychlost = o.rychlost === undefined ? 1 : o.rychlost; if (U.rychlost) U.predPauzou = U.rychlost; hud(); pruhUtoku(); minimapa(); } U.kresliPanely(true);
  };
  U.zacniZkousku = h => { const W0 = U.W, kam = { ...U.sc.kam }, W = H.Hra.nacti(H.Hra.uloz(W0)), S = W.S; S.skript = true; S.bezUdalosti = true; S.kampan = null; S.radce = null; S.hrozba = null; S.udalost = null; S.odlozene = []; U.zkouska = { W: W0, kam, rychlost: U.rychlost }; U.spustHru(W, { rychlost: 1, kamera: kam, navrat: true }); H.Boj.zahaj(W, { ...h, zkouska: true }); U.otevri('obrana'); };
  U.konecZkousky = r => { const z = U.zkouska; if (!z) return; U.zkouska = null; U.spustHru(z.W, { rychlost: 0, kamera: z.kam, navrat: true }); if (r) U.okna.rozbor(r, true); };
  U.akce.konecZkousky = () => U.konecZkousky();

  /* ---------- karta události (vpravo, nezakrývá střed) ---------- */
  let udalostKlic = ''; U.kartaUdalosti = () => { const W = U.W, S = W.S, u = S.udalost, q = $('udalost'); if (!u) { if (!q.hidden) { q.hidden = true; udalostKlic = ''; } return; } const d = H.Udalosti.U[u.id], m = H.Udalosti.moznosti(W), h = `<h3>📜 ${esc(d.nazev)}</h3><p>${esc(d.text)}</p><div class="volby-u">${m.map(v => `<button type="button" data-akce="volba:${v.i}"${v.ok ? '' : ' disabled'}><b>${esc(v.t)}</b><small>${esc(v.p)}${v.ok ? '' : ' – na to nemáte'}</small></button>`).join('')}</div><p class="ticho">Bez odpovědi se do dvou dnů rozhodne sama.</p>`; if (h === udalostKlic || drzi(q)) return; udalostKlic = h; q.innerHTML = h; q.hidden = false; };
  U.akce.volba = i => { const r = P.volba(U.W, +i); if (!r.ok) return U.chyba(r.proc); Zv.hraj('polozit', 0, 0.6); if (U.poUdalosti && U.rychlost === 0) U.nastavRychlost(U.poUdalosti); U.poUdalosti = 0; U.kresliPanely(true); };

  /* ================= start ================= */
  U.priprav = () => {
    const pl = $('platno'); U.sc = H.Scena(pl, { kvalita: U.nast.kvalita, meritko: U.nast.meritko, zmenaMeritka: m => { U.nast.meritko = Math.round(m * 100) / 100; U.ulozNast(); }, klid: !U.nast.otresy || matchMedia('(prefers-reduced-motion: reduce)').matches }); U.sc.denNoc(U.nast.noc); Zv.nastav({ zvuk: U.nast.zvuk, hudba: U.nast.hudba, hlas: U.nast.hlas });
    pl.addEventListener('pointerdown', dole); pl.addEventListener('pointermove', pohyb); pl.addEventListener('pointerup', nahore); pl.addEventListener('pointercancel', nahore); pl.addEventListener('pointerleave', () => { nas.nad = false; if (najeto) { najeto = 0; U.sc.vyber(U.vybrane); } }); pl.addEventListener('wheel', kolecko, { passive: false }); pl.addEventListener('contextmenu', e => e.preventDefault()); pl.addEventListener('dblclick', e => { if (!zivaHra() || U.nastroj) return; const q = U.sc.zasah(e.clientX, e.clientY), s = q && U.W.D.podleId.get(q.id); if (s && C.jeLinie(s)) U.akce.celyUsek(s.id); });
    addEventListener('keydown', klavesa); addEventListener('keyup', e => klavesy.delete(e.code)); addEventListener('blur', () => klavesy.clear());
    addEventListener('pointerdown', e => { stisk = e.target; if (!e.target.closest('#vysvetlivka,[data-akce^=vysvetli]')) schovej(); Zv.start(); }, true); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { stisk = null; }, 0), true);
    document.addEventListener('click', e => { const b = e.target.closest('[data-akce]'); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') { if (b && b.dataset.proc) U.chyba(b.dataset.proc); return; } const [f, ...a] = b.dataset.akce.split(':'); if (U.akce[f]) { if (!['vysvetli', 'rychlost'].includes(f)) Zv.hraj('klik', 0, 0.35); U.akce[f](...a, b); } });
    const mm = $('mapa'), kam = e => { if (!zivaHra()) return; const r = mm.getBoundingClientRect(); U.sc.kam.x = (e.clientX - r.left) / r.width * N; U.sc.kam.z = (e.clientY - r.top) / r.height * N; U.clovekSleduj = false; tMapa = 0; }; mm.addEventListener('pointerdown', e => { mm.setPointerCapture(e.pointerId); kam(e); }); mm.addEventListener('pointermove', e => { if (e.buttons) kam(e); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { klavesy.clear(); if (zivaHra() && !U.W.S.konec) U.autosave(); } }); addEventListener('pagehide', () => { if (zivaHra() && !U.W.S.konec) U.autosave(); });
    requestAnimationFrame(smycka); requestAnimationFrame(naplanujKrok);
  };
  U.akce.rychlost = v => U.nastavRychlost(+v); U.akce.pauza = () => U.pauza(); U.akce.otocit = () => { const n = U.nastroj; if (n && n.t === 'budova') { n.rot = (n.rot + 1) % 4; if (nas.ceka || !nas.dotyk) U.prekresliNahled(); } }; U.akce.zpet = () => U.vratit(); U.akce.konecNastroje = () => U.zvolNastroj(null); U.akce.potvrd = () => poloz(); U.akce.odmitni = () => zrusRozpracovane(); U.akce.vrstva = n => U.nastavVrstvu(+n); U.akce.domu = () => U.domu();
})(typeof window !== 'undefined' ? window : globalThis);
