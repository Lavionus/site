/* Staré deskové hry – rozhraní: deska na plátně, výběr a tažení kamenů, animace, soupeř ve workeru, zápis, výsledky, soubory. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), J = STARE_JADRO, M = STARE_MLYN, V = STARE_VRHCABY, T = STARE_TAFL, D = STARE_DESKA, U = STARE_ULOHY, L = STARE_VYUKA, R3 = STARE_ROZBOR;
  const t = s => typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s;
  const cislo = (x, d = 0) => x.toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/^-/, '−');
  const KLIC = 'webapp_hra_stare_deskovky', KLIC_V = 'webapp_hra_stare_deskovky_vysledky', KLIC_P = 'webapp_hra_stare_deskovky_postup';
  const STRANY = { mlyn: ['Bílý', 'Černý'], vrhcaby: ['Bílý', 'Černý'], tafl: ['Útočníci', 'Obránci'] };
  const UROVEN = { 0: 'podle vás', 1: 'lehký', 2: 'střední', 3: 'těžký' };
  const NAZVY = { mlyn: 'Mlýn', mlyn_maly: 'Malý mlýn', mlyn_sest: 'Mlýn se 6 kameny', mlyn_lasker: 'Laskerův mlýn', mlyn_dvanact: 'Mlýn s 12 kameny', vrhcaby: 'Vrhcáby', vrhcaby_nack: 'Nackgammon', vrhcaby_hyper: 'Hyper-backgammon', brandubh: 'Brandubh 7×7', tablut: 'Tablut 9×9', trh: 'Zjednodušený tablut 9×9', kodan: 'Kodaňská 11×11', tawl: 'Tawlbwrdd 11×11' };
  const ZAKLADNI = ['mlyn', 'vrhcaby', 'brandubh', 'tablut', 'kodan'];

  // ---------- stav ----------
  let nast = { tahy: true, souradnice: true, zvuk: true, animace: true, autohod: false, otocit: false };
  let partie = {}, hra = 'mlyn', posledniVolby = {};
  let P, stavy, S;                     // aktuální partie, všechny její stavy, zobrazený stav (u vrhcáb i s rozehraným tahem)
  let kroky = [];                      // vrhcáby: rozehrané kroky [{z,d}]
  let kamen = null;                    // mlýn: tah čekající na výběr braného kamene {z,na}
  let vyber = -1, cile = [], kurzor = -1, prohlizim = -1, znovu = [], rada = null, bezi = 0, premysli = 0, tazeny = null, zprava = '';
  const objekt = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}, ctiKlic = k => { try { return objekt(JSON.parse(localStorage.getItem(k) || 'null')); } catch (e) { return {}; } };
  /* uložená partie dané hry; poškozená nebo cizí se zahodí */
  function zUloziste(h) { const q = objekt(ctiKlic(KLIC).partie)[h]; if (!q || q.hra !== h) return null; try { const p = J.nacti(q); p.zapsano = q.zapsano > 0 ? q.zapsano : 0; return p; } catch (e) { return null; } }
  { const u = ctiKlic(KLIC), n = objekt(u.nast), v = objekt(u.volby); for (const k in nast) if (typeof n[k] === 'boolean') nast[k] = n[k];
    for (const k in v) if (/^\w{1,20}$/.test(k) && (typeof v[k] === 'boolean' || typeof v[k] === 'number' || /^\w{1,20}$/.test(v[k]))) posledniVolby[k] = v[k]; if (typeof u.hra === 'string' && Object.hasOwn(STRANY, u.hra)) hra = u.hra; }
  const otisk = p => p && JSON.stringify([p.volby, p.rezim, p.uroven, p.clovek, p.start, p.udalosti]);
  /* Zapisuje se jen partie právě otevřené hry, ostatní zůstanou, jak jsou: stránka může být otevřená ve dvou oknech. */
  let neulozeno = false; const uloz = () => { if (jinde) return; try { neulozeno = true; const q = objekt(ctiKlic(KLIC).partie); if (!cviceni && partie[hra]) q[hra] = partie[hra]; localStorage.setItem(KLIC, JSON.stringify({ nast, hra, volby: posledniVolby, partie: q })); neulozeno = false; } catch (e) { /* plné nebo zakázané úložiště, hraje se dál */ } };
  const ctiVysledky = () => { const v = ctiKlic(KLIC_V); for (const k in v) if (!Array.isArray(v[k]) || v[k].length !== 3 || !v[k].every(x => x >= 0 && x % 1 === 0)) delete v[k]; return v; };

  const druhHry = p => druhZ(p.hra, p.volby), druhZ = (h, v) => { const d = h === 'tafl' ? v.varianta : h === 'mlyn' ? v.druh : v.varianta; return h === 'tafl' ? d : d && d !== 'klasik' ? h + '_' + d : h; };
  const druhM = () => P.volby.druh || 'klasik', bodM = i => D.mlynBod(i, druhM()), mR = () => D.mlynR(druhM()), WM = () => M.VARIANTY[druhM()];
  /* postup: hotové kroky výuky, vyřešené úlohy a stupně přizpůsobivého soupeře */
  let postup = null; const ctiPostup = () => { const u = ctiKlic(KLIC_P); return { lekce: objekt(u.lekce), ulohy: objekt(u.ulohy), stupne: objekt(u.stupne) }; }; postup = ctiPostup();
  /* změna se zapíše do toho, co je uložené teď – jiné okno mohlo mezitím něco přidat */
  const zmenPostup = fn => { let jde = false; try { jde = localStorage.getItem(KLIC_P) !== null; } catch (e) { /* bez úložiště platí to, co je v paměti */ } if (jde) postup = ctiPostup(); fn(postup); try { localStorage.setItem(KLIC_P, JSON.stringify(postup)); } catch (e) { /* nevadí */ } };
  const stupen = (h, v) => { const d = druhZ(h, v), s = postup.stupne[d]; return s && s.s >= 1 ? { s: Math.min(+s.s, J.pocetStupnu(h, v)), n: s.n > 0 ? +s.n : 0 } : J.prvniStupen(h, v); };
  let jinde = false;                   // tutéž partii právě hraje jiné okno; tady čeká, dokud si ji uživatel nepřevezme
  let cviceni = null;                  // výuka nebo úloha: vlastní dočasná partie, rozehrané partie zůstávají stranou v partie[…]
  const jePocitac = h => P.rezim === 'pc' && h !== P.clovek;
  const naTahu = () => J.naTahu(hra, S);
  const muzuHrat = () => !jinde && prohlizim < 0 && (!cviceni || cviceni.stav === 'ceka') && !bezi && !premysli && naTahu() >= 0 && !jePocitac(naTahu());
  const muzuHodit = () => !jinde && !cviceni && hra === 'vrhcaby' && prohlizim < 0 && !bezi && !premysli && (S.faze === 'zacatek' && !S.kostky || S.faze === 'hod' && !jePocitac(S.naTahu));
  const konec = s => hra === 'vrhcaby' ? s.faze === 'konec' : !!s.vysledek, posledni = () => stavy[stavy.length - 1];
  const jmeno = h => P.rezim === 'dva' ? t(STRANY[hra][h]) : h === P.clovek ? t('Vy') : cviceni ? t('Soupeř') : t('Počítač');

  // ---------- soupeř ve workeru ----------
  let worker = null, cislo_zpravy = 0; const cekaji = new Map(), soupere = () => ({ uroven: P.uroven, stupen: P.stupen });
  function novyWorker(pokus) {
    const w = worker = new Worker('stare_deskovky/worker.js'); let zije = false;
    w.onmessage = e => { zije = true; const c = cekaji.get(e.data.id); if (!c) return; cekaji.delete(e.data.id); e.data.chyba ? c.ne(new Error(e.data.chyba)) : c.ano(e.data.vysledek); };
    /* když se nenačte (výpadek sítě), zkusí se to jednou znovu; chyba už zrušeného vlákna se nového netýká */
    w.onerror = e => {
      e.preventDefault(); if (w !== worker) return; w.terminate(); worker = null;
      if (!zije && !pokus) { setTimeout(() => { if (worker || !cekaji.size) return; novyWorker(1); for (const c of cekaji.values()) worker.postMessage(c.zprava); }, 400); return; }
      console.error('worker', e.message); for (const c of cekaji.values()) c.ne(new Error(e.message || 'worker')); cekaji.clear();
    };
  }
  function ptej(co, stav, dalsi) {
    const id = ++cislo_zpravy, zprava = Object.assign({ id, hra, co, stav }, dalsi); if (!worker) { novyWorker(cekaji.size ? 1 : 0); for (const c of cekaji.values()) worker.postMessage(c.zprava); }
    return new Promise((ano, ne) => { cekaji.set(id, { ano, ne, zprava }); worker.postMessage(zprava); });
  }
  function zrusPremysleni() { premysli = 0; generace++; bezi = 0; anim = null; kostkyAnim = null; if (cekaji.size) { if (worker) worker.terminate(); worker = null; cekaji.clear(); } }
  let generace = 0;                    // zvedne se při každé změně partie; běžící animace a odpovědi ze staré generace se zahodí
  async function rusne(fn) { const g = generace; bezi++; await fn(); if (g !== generace) return false; bezi--; return true; }
  const pockej = ms => new Promise(r => setTimeout(r, ms));

  // ---------- plátno ----------
  const C = $('deska'), X = C.getContext('2d'); let mer = 1, dpr = 1, pozadi = null, pozadiKlic = '';
  const lw = () => D.ROZMERY[hra][0], lh = () => D.ROZMERY[hra][1];
  const dole = () => hra !== 'vrhcaby' ? 0 : P.rezim === 'pc' ? P.clovek : nast.otocit ? 1 : 0;      // kdo má ve vrhcábech domov vpravo dole
  function velikost() {
    const st = $('stul'), uzke = matchMedia('(max-width:900px)').matches, W = st.clientWidth;
    let H = st.clientHeight; if (uzke) H = Math.max(260, innerHeight - 190);
    const w = Math.max(200, Math.floor(Math.min(W, H * lw() / lh(), hra === 'vrhcaby' ? 1240 : 980))), h = Math.floor(w * lh() / lw());
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    C.style.width = w + 'px'; C.style.height = h + 'px'; $('stul').parentNode.style.setProperty('--sirka', w + 'px');
    if (C.width !== Math.round(w * dpr) || C.height !== Math.round(h * dpr)) { C.width = Math.round(w * dpr); C.height = Math.round(h * dpr); }
    mer = C.width / lw();
    const k = [hra, druhHry(P), C.width, C.height, nast.souradnice].join();
    if (k !== pozadiKlic) { pozadi = D.deska(hra, C.width, C.height, { souradnice: nast.souradnice, druh: hra === 'mlyn' ? druhM() : '', varianta: hra === 'tafl' ? T.varianta(S) : null }); pozadiKlic = k; }
    kresli();
  }

  // ---------- rozmístění kamenů a míst ----------
  const taflR = n => D.taflPole(n) * .36;
  const vR = () => D.V.r;
  function vrhKamen(h, i, k, n) {           // střed k-tého kamene (od okraje) hráče h na jeho poli i, kde jich stojí n
    const VV = D.V, d = dole();
    if (i === 25) return [VV.barX + VV.bar / 2, h === d ? 470 + 92 + k * Math.min(60, 200 / Math.max(1, n)) : 470 - 92 - k * Math.min(60, 200 / Math.max(1, n))];
    if (i === 0) return [VV.tac + 45, h === d ? 878 - k * 22 : 62 + k * 22];
    const [x, dol] = D.vrhPole(h === d ? i : 25 - i), krok = Math.min(74, 300 / Math.max(1, n - 1));
    return [x, dol ? 890 - 38 - k * krok : 50 + 38 + k * krok];
  }
  /* seznam kamenů stavu: { d: druh, x, y, r, i: místo, plochy: kámen na hraně v zásobníku } */
  function scena(s) {
    const v = [];
    if (hra === 'mlyn') { for (let i = 0; i < WM().n; i++) for (const h of [0, 1]) if (s.d[h] >> i & 1) { const [x, y] = bodM(i); v.push({ d: 'mlyn' + h, x, y, r: mR(), i }); } }
    else if (hra === 'tafl') { const n = T.varianta(s).n; s.d.forEach((p, i) => { if (p) { const [x, y] = D.taflBod(n, i); v.push({ d: 'tafl' + p, x, y, r: taflR(n) * (p === 3 ? 1.13 : 1), i }); } }); }
    else for (const h of [0, 1]) for (let i = 0; i <= 25; i++) { const n = s.p[h * 26 + i]; for (let k = 0; k < n; k++) { const [x, y] = vrhKamen(h, i, k, n); v.push({ d: 'vrh' + h, x, y, r: vR(), i, h, k, plochy: i === 0 }); } }
    return v;
  }
  /* místa na desce: { i, x, y } + zásah */
  function mista() {
    if (hra === 'mlyn') return Array.from({ length: WM().n }, (_, i) => { const [x, y] = bodM(i); return { i, x, y, r: Math.max(60, mR() * 1.25) }; });
    if (hra === 'tafl') { const n = T.varianta(S).n; return Array.from({ length: n * n }, (_, i) => { const [x, y] = D.taflBod(n, i); return { i, x, y, r: D.taflPole(n) / 2 }; }); }
    const h = naTahu() < 0 ? dole() : S.naTahu, v = [];
    for (let i = 0; i <= 25; i++) { const [x, y] = vrhKamen(h, i, 0, 1); v.push({ i, x, y: i === 25 ? y : i === 0 ? (y > 470 ? 700 : 240) : y > 470 ? 700 : 240 }); }
    return v;
  }
  function mistoPod(x, y) {
    if (hra !== 'vrhcaby') { let nej = -1, nd = 1e9; for (const m of mista()) { const d = Math.max(Math.abs(m.x - x), Math.abs(m.y - y)); if (d < m.r && d < nd) { nd = d; nej = m.i; } } return nej; }
    const VV = D.V, h = S.naTahu, d = dole(); if (h < 0) return -1;
    if (x > VV.tac - 12) return (y > 470) === (h === d) ? 0 : -1;
    if (x > VV.barX && x < VV.barX + VV.bar) return 25;
    for (let i = 1; i <= 24; i++) { const [cx, dol] = D.vrhPole(i); if (Math.abs(cx - x) <= 40 && dol === (y > 470)) return h === d ? i : 25 - i; }
    return -1;
  }
  function nazevMista(i) {
    if (hra === 'mlyn') return WM().JMENA[i];
    if (hra === 'tafl') return T.varianta(S).nazvy(i);
    return i === 25 ? t('bar') : i === 0 ? t('ven') : String(i);
  }
  const coTam = i => {
    if (hra === 'mlyn') return S.d[0] >> i & 1 ? t('bílý kámen') : S.d[1] >> i & 1 ? t('černý kámen') : t('volno');
    if (hra === 'tafl') return [t('volno'), t('útočník'), t('obránce'), t('král')][S.d[i]];
    const h = S.naTahu < 0 ? 0 : S.naTahu, a = S.p[h * 26 + i], b = i >= 1 && i <= 24 ? S.p[(1 - h) * 26 + 25 - i] : 0;
    return a ? t('vlastní kameny:') + ' ' + a : b ? t('kameny soupeře:') + ' ' + b : t('volno');
  };

  // ---------- dovolené tahy pro výběr ----------
  let tahyCache = null, tahyStav = null;
  const vsechny = () => { if (tahyStav !== S) { tahyStav = S; tahyCache = hra === 'vrhcaby' ? (S.faze === 'tah' ? V.dalsiKroky(S.p, S.naTahu, S.zbyle) : []) : (hra === 'mlyn' ? M : T).tahy(S); } return tahyCache; };
  function zdroje() {
    return [...new Set(vsechny().map(x => x.z))].filter(z => hra === 'vrhcaby' || z >= 0);
  }
  /* cíle z místa z: [{ i, kroky? }] */
  function cileZ(z) {
    if (hra !== 'vrhcaby') return [...new Set(vsechny().filter(x => x.z === z).map(x => x.na))].map(i => ({ i }));
    const ven = new Map();
    const jdi = (p, zb, odkud, cesta, vyhozeno) => {
      for (const k of V.dalsiKroky(p, S.naTahu, zb)) {
        if (k.z !== odkud) continue;
        const q = new Int8Array(p), hit = V.krok(q, S.naTahu, k.z, k.d), z2 = zb.slice(); z2.splice(z2.indexOf(k.d), 1);
        const c = [...cesta, { z: k.z, d: k.d }], n = vyhozeno + (hit ? 1 : 0), st = ven.get(k.na);
        if (!st || c.length < st.kroky.length || c.length === st.kroky.length && n > st.n) ven.set(k.na, { i: k.na, kroky: c, n });
        if (k.na > 0 && z2.length) jdi(q, z2, k.na, c, n);
      }
    };
    jdi(S.p, S.zbyle, z, [], 0);
    return [...ven.values()];
  }
  function obnovCile() {
    if (!muzuHrat() || kamen) { cile = []; return; }
    if (vyber >= 0) cile = cileZ(vyber); else cile = hra === 'mlyn' && S.ruka[S.naTahu] ? [...new Set(vsechny().filter(x => x.z < 0).map(x => x.na))].map(i => ({ i })) : [];
  }
  const kBrani = () => kamen ? vsechny().filter(x => x.z === kamen.z && x.na === kamen.na && x.ber >= 0).map(x => x.ber) : [];

  // ---------- kreslení ----------
  let anim = null, kostkyAnim = null, naplanovano = false;
  const zadejKresleni = () => { if (!naplanovano) { naplanovano = true; requestAnimationFrame(() => { naplanovano = false; kresli(); }); } };
  function kruh(x, y, r, barva, w, vypln) { X.beginPath(); X.arc(x, y, r, 0, 7); if (vypln) { X.fillStyle = vypln; X.fill(); } if (w) { X.lineWidth = w + 3; X.strokeStyle = 'rgba(0,0,0,.45)'; X.stroke(); X.lineWidth = w; X.strokeStyle = barva; X.stroke(); } }
  const ZELENA = '#8dff9e', ZLATA = '#ffd45e', CERVENA = '#ff7a66', MODRA = '#7cc8ff';
  function kamenNa(k, alfa, zvetseni) {
    if (k.plochy) {                                      // vyvedené kameny leží v zásobníku na hraně
      const O = D.VZHLED[k.d], g = X.createLinearGradient(0, k.y - 10, 0, k.y + 10); g.addColorStop(0, O.a); g.addColorStop(.5, O.b); g.addColorStop(1, O.c);
      X.save(); X.shadowColor = 'rgba(0,0,0,.6)'; X.shadowBlur = 4 * mer; X.shadowOffsetY = 2 * mer; X.fillStyle = g; X.beginPath(); X.roundRect(k.x - 36, k.y - 9.5, 72, 19, 5); X.fill(); X.restore(); return;
    }
    D.kresliKamen(X, k.d, k.x, k.y, k.r, mer, alfa, zvetseni);
  }
  function misto(i) { return mista().find(m => m.i === i); }
  function kresli() {
    if (!pozadi) return; C.classList.toggle('klavesy', kurzorVidet);
    X.setTransform(1, 0, 0, 1, 0, 0); X.clearRect(0, 0, C.width, C.height); X.drawImage(pozadi, 0, 0); X.setTransform(mer, 0, 0, mer, 0, 0);
    const rucni = muzuHrat(), poleR = hra === 'tafl' ? taflR(T.varianta(S).n) : mR();
    // poslední tah
    const posl = !anim && posledniTah();
    if (posl) for (const [i, w] of posl) { const m = hra === 'vrhcaby' ? { x: w.x, y: w.y } : misto(i); if (hra === 'tafl') { const c = D.taflPole(T.varianta(S).n) - 8; X.fillStyle = 'rgba(255,205,90,.30)'; X.fillRect(m.x - c / 2, m.y - c / 2, c, c); } else kruh(m.x, m.y, hra === 'vrhcaby' ? 41 : mR() + 7, 'rgba(255,205,90,.85)', 3); }
    // kameny
    const sc = anim ? anim.scena : scena(S);
    for (const k of sc) {
      if (kamen && !anim && hra === 'mlyn' && k.i === kamen.z) continue;
      if (tazeny && k.i === tazeny.i && (hra !== 'vrhcaby' || k.h === S.naTahu && k.k === S.p[k.h * 26 + k.i] - 1)) continue;
      kamenNa(k);
    }
    if (kamen && !anim) { const [x, y] = bodM(kamen.na); D.kresliKamen(X, 'mlyn' + S.naTahu, x, y, mR(), mer); }
    if (hra === 'vrhcaby') { for (const h of [0, 1]) for (let i = 1; i <= 25; i++) { const n = (anim ? anim.stav : S).p[h * 26 + i]; if (n > (i === 25 ? 4 : 5)) { const [x, y] = vrhKamen(h, i, n - 1, n); popis(x, y, n, h); } } kresliKostky(); }
    // nápověda na desce
    if (!anim && rucni) {
      if (kamen) for (const i of kBrani()) { const m = misto(i); kruh(m.x, m.y, mR() + 5, CERVENA, 5); X.lineWidth = 6; X.strokeStyle = 'rgba(90,0,0,.8)'; X.lineCap = 'round'; for (const s of [1, -1]) { X.beginPath(); X.moveTo(m.x - 14, m.y - 14 * s); X.lineTo(m.x + 14, m.y + 14 * s); X.stroke(); } X.lineWidth = 3; X.strokeStyle = '#ffd9d2'; for (const s of [1, -1]) { X.beginPath(); X.moveTo(m.x - 14, m.y - 14 * s); X.lineTo(m.x + 14, m.y + 14 * s); X.stroke(); } }
      else {
        if (nast.tahy && vyber < 0) for (const z of zdroje()) { if (hra === 'vrhcaby') { const n = S.p[S.naTahu * 26 + z], [x, y] = vrhKamen(S.naTahu, z, n - 1, n); kruh(x, y, 39, ZELENA, 2.5); } else if (hra === 'mlyn') { const m = misto(z); kruh(m.x, m.y, mR() + 3, 'rgba(141,255,158,.75)', 2.5); } }
        if (vyber >= 0 && !tazeny) { let x, y, r = poleR + 5; if (hra === 'vrhcaby') { const n = S.p[S.naTahu * 26 + vyber]; [x, y] = vrhKamen(S.naTahu, vyber, n - 1, n); r = 40; } else ({ x, y } = misto(vyber)); kruh(x, y, r, ZLATA, 4.5); }
        if (nast.tahy || vyber >= 0) for (const c of cile) kresliCil(c.i, tazeny && tazeny.nad === c.i);
      }
    }
    if (rada && !anim) kresliRadu(rada);
    if (!anim) { const q = chybaZde(); if (q) { const u = P.udalosti[q.i]; if (u && (u.na !== undefined || u.t === 'tah')) kresliRadu(u.t ? { kroky: u.kroky } : u, CERVENA); if (q.nej) kresliRadu(q.co ? { kroky: q.nej } : q.nej); } }
    if (kurzor >= 0 && document.activeElement === C && kurzorVidet) { const m = mista().find(q => q.i === kurzor); if (m) { X.setLineDash([10, 7]); if (hra === 'vrhcaby' && m.i >= 1 && m.i <= 24) { X.lineWidth = 4; X.strokeStyle = MODRA; X.strokeRect(m.x - 38, m.y > 470 ? 508 : 54, 76, 378); } else kruh(m.x, m.y, poleR + 12, MODRA, 4); X.setLineDash([]); } }
    if (anim) for (const l of anim.letici) kamenNa(l, l.alfa, l.zvetseni);
    if (tazeny) { if (hra === 'vrhcaby') D.kresliKamen(X, 'vrh' + S.naTahu, tazeny.x, tazeny.y, 40, mer); else D.kresliKamen(X, tazeny.d, tazeny.x, tazeny.y, tazeny.r * 1.08, mer); }
  }
  function popis(x, y, n, h) { X.font = '700 30px Georgia,serif'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.lineWidth = 5; X.strokeStyle = h ? '#120b0a' : '#fffaf0'; X.strokeText(n, x, y + 1); X.fillStyle = h ? '#ffd88a' : '#4a1712'; X.fillText(n, x, y + 1); }
  function kresliCil(i, nad) {
    if (hra === 'vrhcaby') {
      const h = S.naTahu, n = S.p[h * 26 + i]; let [x, y] = vrhKamen(h, i, i ? n : Math.max(0, n), n + 1);
      if (i === 0) { X.lineWidth = 5; X.strokeStyle = nad ? ZLATA : ZELENA; X.strokeRect(D.V.tac + 4, y > 470 ? 474 : 54, 82, 412); return; }
      kruh(x, y, nad ? 36 : 27, nad ? ZLATA : ZELENA, 4, 'rgba(141,255,158,.35)'); return;
    }
    const m = misto(i), r = hra === 'mlyn' ? (S.ruka[S.naTahu] ? 13 : 22) * mR() / 47 : D.taflPole(T.varianta(S).n) * .15; kruh(m.x, m.y, nad ? r * 1.6 : r, nad ? ZLATA : ZELENA, hra === 'mlyn' ? 4 : 3, 'rgba(141,255,158,.4)');
  }
  function sipka(a, b, barva = MODRA) {
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, k = 24;
    X.lineCap = 'round'; for (const [w, c] of [[13, 'rgba(0,30,60,.75)'], [7, barva]]) { X.lineWidth = w; X.strokeStyle = c; X.beginPath(); X.moveTo(a.x + ux * 20, a.y + uy * 20); X.lineTo(b.x - ux * 8, b.y - uy * 8); X.lineTo(b.x - ux * (8 + k) - uy * k * .6, b.y - uy * (8 + k) + ux * k * .6); X.moveTo(b.x - ux * 8, b.y - uy * 8); X.lineTo(b.x - ux * (8 + k) + uy * k * .6, b.y - uy * (8 + k) - ux * k * .6); X.stroke(); }
  }
  function kresliRadu(rada, barva = MODRA) {
    if (hra === 'vrhcaby') { const p = new Int8Array(S.p), h = S.naTahu; for (const [z, na, d] of rada.kroky) { const n = p[h * 26 + z], a = vrhKamen(h, z, n - 1, n); V.krok(p, h, z, d); const m = p[h * 26 + na], b = vrhKamen(h, na, m - 1, m); sipka({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, barva); } return; }
    const b = misto(rada.na); if (rada.z >= 0) sipka(misto(rada.z), b, barva); else kruh(b.x, b.y, mR() + 3, barva, 6); if (rada.ber >= 0) { const m = misto(rada.ber); kruh(m.x, m.y, mR() + 6, barva, 5); }
  }
  /* místa posledního tahu v zobrazené pozici */
  function posledniTah() {
    if (hra === 'vrhcaby') {                              // kam dopadly kameny soupeře, dokud hráč na tahu sám netáhl
      let i = (prohlizim >= 0 ? prohlizim : P.udalosti.length) - 1; while (i >= 0 && ['hod', 'dvoj', 'prijmi'].includes(P.udalosti[i].t)) i--;
      const u = P.udalosti[i]; if (!u || u.t !== 'tah' || kroky.length) return null; const h = stavy[i].naTahu;
      return [...new Set(u.kroky.map(k => k[1]))].filter(na => na && S.p[h * 26 + na]).map(na => { const n = S.p[h * 26 + na], [x, y] = vrhKamen(h, na, n - 1, n); return [na, { x, y }]; });
    }
    const i = (prohlizim >= 0 ? prohlizim : P.udalosti.length) - 1, u = P.udalosti[i]; if (!u || u.na === undefined || kamen) return null;
    return u.z >= 0 ? [[u.z], [u.na]] : [[u.na]];
  }
  const KP = () => S.naTahu === dole() || S.naTahu < 0 ? 1 : 0;           // kostky dolního hráče vpravo, horního vlevo
  function kresliKostky() {
    const VV = D.V, s = anim ? anim.stav : S, pravo = s.naTahu < 0 || s.naTahu === dole(), cx = pravo ? VV.barX + VV.bar + 240 : VV.x0 + 240;
    if (s.volby.krychle && s.volby.cil !== 1) {
      const kr = s.krychle, nabidka = s.faze === 'nabidka', y = nabidka ? 470 : kr.vlastnik < 0 ? 470 : kr.vlastnik === dole() ? 832 : 108;
      D.krychle(X, nabidka ? cx : VV.barX + VV.bar / 2, y, nabidka ? 84 : 56, nabidka ? kr.hodnota * 2 : kr.hodnota === 1 ? 64 : kr.hodnota);
    }
    if (!s.kostky || s.faze === 'nabidka') return;
    const A = kostkyAnim, los = s.faze === 'zacatek' || s.hodLos;
    let zb = s.zbyle ? s.zbyle.slice() : [], k = s.kostky;
    if (k[0] === k[1] && !los) { const zbyva = s.faze === 'tah' ? zb.length : 4; for (let i = 0; i < 4; i++) jedna(cx + (i - 1.5) * 76, k[0], i >= zbyva, i, s.naTahu === 1); }
    else [0, 1].forEach(i => { let hot = false; if (s.faze === 'tah' && !A) { const j = zb.indexOf(k[i]); if (j >= 0) zb.splice(j, 1); else hot = true; } jedna(cx + (i - .5) * 86, k[i], hot, i, los ? i === 1 : s.naTahu === 1); });
    function jedna(x, n, hotovo, i, tm) {
      if (!A) { D.kostka(X, x, 470, 62, n, { hotovo, tmava: tm, uhel: [.07, -.1, .05, -.06][i] }); return; }
      const f = A.f, w = 1 - f, sk = Math.abs(Math.sin(f * 9 + i)) * w * 60;                 // odskakuje a točí se, na konci ukáže hozené číslo
      D.kostka(X, x + w * w * (i % 2 ? 190 : 150) * (cx > 600 ? 1 : -1) * .9, 470 + Math.sin(f * 7 + i * 2) * w * 90, 62, f > .82 ? n : 1 + (Math.floor(f * 17 + i * 3) * 5 + i) % 6, { tmava: tm, uhel: w * w * 14 * (i % 2 ? 1 : -1) + .06, vyska: sk });
    }
  }

  // ---------- animace ----------
  const klid = () => !nast.animace || matchMedia('(prefers-reduced-motion: reduce)').matches;
  function prubeh(ms, fn) { const g = generace; return new Promise(r => { if (klid() || document.hidden) { fn(1); kresli(); r(); return; } const t0 = performance.now(); const k = now => { if (g !== generace) { r(); return; } const f = Math.min(1, Math.max(0, (now - t0) / ms)); fn(f); kresli(); f < 1 ? requestAnimationFrame(k) : r(); }; requestAnimationFrame(k); }); }
  const mek = f => f < .5 ? 2 * f * f : 1 - (1 - f) * (1 - f) * 2;
  /* faze: { stav, scena, leti:[{d,r,od:[x,y],do:[x,y]}], mizi:[{…}], ms } */
  async function animuj(faze) {
    const g = generace;
    for (const F of faze) {
      anim = { stav: F.stav || S, scena: F.scena, letici: [] };
      const delka = F.ms || Math.min(620, 220 + Math.max(0, ...(F.leti || []).map(l => Math.hypot(l.do[0] - l.od[0], l.do[1] - l.od[1]))) * .55);
      await prubeh(delka, f => { const e = mek(f); anim.letici = [...(F.leti || []).map(l => ({ d: l.d, r: l.r, x: l.od[0] + (l.do[0] - l.od[0]) * e, y: l.od[1] + (l.do[1] - l.od[1]) * e, zvetseni: 1 + Math.sin(Math.PI * f) * .14 })), ...(F.mizi || []).map(m => ({ ...m, alfa: 1 - f, zvetseni: 1 + f * .25 }))]; });
      if (g !== generace) return;
      if (F.zvuk) zvuk(F.zvuk);
    }
    anim = null;
  }
  const bez = (sc, fn) => sc.filter(k => !fn(k));
  function fazeTahu(a, u, b, prvniHotova) {
    if (hra === 'mlyn') {
      const h = a.naTahu, d = 'mlyn' + h, kam = bodM(u.na), od = u.z >= 0 ? bodM(u.z) : [500, h === (P.rezim === 'pc' ? P.clovek : 0) ? 1040 : -40], F = [];
      const zaklad = bez(scena(a), k => k.i === u.z);
      if (!prvniHotova) F.push({ stav: a, scena: zaklad, leti: [{ d, r: mR(), od, do: kam }], zvuk: 'drevo' });
      if (u.ber >= 0) { const [x, y] = bodM(u.ber); F.push({ stav: a, scena: [...bez(zaklad, k => k.i === u.ber), { d, x: kam[0], y: kam[1], r: mR(), i: u.na }], mizi: [{ d: 'mlyn' + (1 - h), x, y, r: mR() }], ms: 320, zvuk: 'bere' }); }
      return F;
    }
    const n = T.varianta(a).n, sc = scena(a), k = sc.find(q => q.i === u.z), kam = D.taflBod(n, u.na), F = [], zaklad = bez(sc, q => q.i === u.z);
    if (!prvniHotova) F.push({ stav: a, scena: zaklad, leti: [{ d: k.d, r: k.r, od: [k.x, k.y], do: kam }], zvuk: 'kamen' });
    if (b.padli && b.padli.length) F.push({ stav: a, scena: [...bez(zaklad, q => b.padli.includes(q.i)), { ...k, x: kam[0], y: kam[1], i: u.na }], mizi: zaklad.filter(q => b.padli.includes(q.i)), ms: 360, zvuk: 'bere' });
    return F;
  }
  function fazeKroku(s, z, d) {                     // jeden posun ve vrhcábech
    const h = s.naTahu, n = s.p[h * 26 + z], po = Object.assign({}, s, { p: new Int8Array(s.p) }), hit = V.krok(po.p, h, z, d), na = Math.max(0, z - d), m = po.p[h * 26 + na];
    const zaklad = bez(scena(s), k => k.h === h && k.i === z && k.k === n - 1), F = [];
    const cil = hit ? vrhKamen(h, na, 0, 1) : vrhKamen(h, na, m - 1, m);
    F.push({ stav: s, scena: zaklad, leti: [{ d: 'vrh' + h, r: vR(), od: vrhKamen(h, z, n - 1, n), do: cil }], zvuk: 'kuze' });
    if (hit) { const j = 1 - h, b = po.p[j * 26 + 25]; F.push({ stav: s, scena: [...bez(zaklad, k => k.h === j && k.i === 25 - na), { d: 'vrh' + h, x: cil[0], y: cil[1], r: vR(), h, i: na, k: 0 }], leti: [{ d: 'vrh' + j, r: vR(), od: cil, do: vrhKamen(j, 25, b - 1, b) }], zvuk: 'bere' }); }
    return F;
  }

  // ---------- zvuk ----------
  let zv = null;
  function zvuk(co) {
    if (!nast.zvuk) return;
    try {
      zv = zv || new (window.AudioContext || window.webkitAudioContext)(); if (zv.state === 'suspended') zv.resume();
      const uder = (kdy, f, q, hl, del) => { const n = zv.createBufferSource(), b = zv.createBuffer(1, zv.sampleRate * .12 | 0, zv.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (zv.sampleRate * del)); n.buffer = b; const p = zv.createBiquadFilter(); p.type = 'bandpass'; p.frequency.value = f; p.Q.value = q; const g = zv.createGain(); g.gain.value = hl; n.connect(p).connect(g).connect(zv.destination); n.start(zv.currentTime + kdy); };
      if (co === 'drevo') { uder(0, 620, 4, 1.6, .018); uder(0, 1500, 3, .5, .008); }
      else if (co === 'kamen') { uder(0, 2300, 6, 1.1, .02); uder(0, 900, 3, .9, .012); }
      else if (co === 'kuze') { uder(0, 380, 2, 1.7, .02); uder(0, 1900, 3, .25, .006); }
      else if (co === 'bere') { uder(0, 900, 3, .8, .015); uder(.07, 700, 3, .6, .015); }
      else if (co === 'kostky') for (let i = 0; i < 7; i++) uder(i * .085 * (1 + i * .06), 1700 + Math.random() * 1500, 5, .55 * (1 - i * .08), .009);
    } catch (e) { /* bez zvuku */ }
  }

  // ---------- události partie ----------
  function nastavStav() {
    S = prohlizim >= 0 ? stavy[prohlizim] : stavy[stavy.length - 1]; vyber = -1; kamen = null; rada = null; tazeny = null; kroky = [];
    obnovCile(); vykresliVse();
  }
  async function udalost(u, volby = {}) {
    const a = stavy[stavy.length - 1], b = J.proved(hra, a, u); vyber = -1; cile = []; rada = null; zprava = '';
    if (!volby.zeZnovu) znovu = [];
    P.udalosti.push(u); stavy.push(b); uloz();
    const F = u.t || volby.bezAnimace ? [] : fazeTahu(a, u, b, volby.polozeno), g = generace, plati = () => g === generace;
    if (!await rusne(async () => {
      if (u.t === 'zac' || u.t === 'hod') {
        kroky = []; S = Object.assign({}, b, { hodLos: u.t === 'zac' }); zvuk('kostky'); vykresliListy(); kostkyAnim = { f: 0 };
        await prubeh(820, f => { kostkyAnim = { f }; }); if (!plati()) return;
        kostkyAnim = null; if (u.t === 'zac') { kresli(); await pockej(klid() ? 0 : 500); }
      } else if (u.t === 'tah' && !volby.bezAnimace) {
        let s = a; for (const [z, , d] of u.kroky) { await animuj(fazeKroku(s, z, d)); if (!plati()) return; s = V.proved(s, { t: 'krok', z, d }); S = s; kresli(); await pockej(klid() ? 0 : 90); if (!plati()) return; }
      } else await animuj(F);
    })) return;                                    // mezitím se partie změnila (zpět, nová, jiná hra)
    kamen = null; kroky = []; S = stavy[stavy.length - 1]; obnovCile(); zapisVysledek(); vykresliVse(); ohlasTah(u); dal();
  }
  /* co se zahrálo, řekne čtečka obrazovky (na desce je to jen obrázek) */
  function ohlasTah(u) {
    if (cviceni || u.t === 'hod' || u.t === 'zac' || u.t === 'dalsi') return; const r = J.zapis(P, stavy).filter(x => x.i === P.udalosti.length - 1 && x.druh !== 'konec' && x.kdo >= 0).pop();
    if (r) $('hlas').textContent = (P.rezim === 'dva' ? t(STRANY[hra][r.kdo]) : jmeno(r.kdo)) + ': ' + (r.hod ? r.hod + ', ' : '') + textRadku(r);
  }
  /* co má následovat bez zásahu člověka */
  async function dal() {
    if (jinde || bezi || prohlizim >= 0) return;
    if (cviceni) { cvicDal(); return; }
    const g = ++generace, h = naTahu(), zive = () => g === generace && !bezi;
    if (konec(S)) { karticka(); return; }
    if (hra === 'vrhcaby') {
      if (S.faze === 'zacatek') { if (S.kostky) { zprava = 'Padlo oběma stejně, hází se znovu.'; vykresliListy(); await pockej(klid() ? 0 : 700); if (zive()) hod(); } return; }
      if (S.faze === 'tah' && !S.kroky.length && !V.nejdelsi(S.p, S.naTahu, S.zbyle)) { zprava = 'Tento hod nejde nikam zahrát.'; vykresliListy(); await pockej(klid() ? 60 : 1300); if (zive()) udalost({ t: 'tah', kroky: [] }); return; }
      if (S.faze === 'hod' && !jePocitac(h) && nast.autohod && !V.smiZdvojit(S)) { hod(); return; }
    }
    if (!jePocitac(h)) return;
    premysli = 1; vykresliListy(); const t0 = Date.now(), dost = async () => { const z = (klid() ? 40 : 480) - (Date.now() - t0); if (z > 0) await pockej(z); };
    try {
      if (hra === 'vrhcaby' && S.faze === 'hod') {
        const z = V.smiZdvojit(S) && await ptej('dvoj', S, soupere()); if (!zive()) return; premysli = 0;
        if (z) { await dost(); if (zive()) udalost({ t: 'dvoj' }); } else hod();
        return;
      }
      if (hra === 'vrhcaby' && S.faze === 'nabidka') { const ano = await ptej('prijmi', S, soupere()); await dost(); if (!zive()) return; premysli = 0; zprava = ''; await udalost({ t: ano ? 'prijmi' : 'odmitni' }); if (ano) Dialog.info(t('Počítač zdvojení přijal.')); return; }
      const r = await ptej('tah', S, soupere()); await dost(); if (!zive()) return; premysli = 0;
      udalost(hra === 'vrhcaby' ? { t: 'tah', kroky: r.kroky } : r.tah);
    } catch (e) { if (g !== generace) return; premysli = 0; console.error(e); Dialog.chyba(t('Počítač se zastavil. Vraťte tah nebo začněte znovu.')); vykresliListy(); }
  }
  function hod() {
    if (hra !== 'vrhcaby' || jinde || bezi || cviceni) return; if (S.faze !== 'hod' && S.faze !== 'zacatek') return;
    premysli = 0; const k = J.dalsiHod(P, S); udalost({ t: S.faze === 'zacatek' ? 'zac' : 'hod', k });
  }

  // ---------- tahy člověka ----------
  async function zahraj(z, na, polozeno) {
    zprava = '';
    if (hra === 'vrhcaby') {
      const c = cileZ(z).find(q => q.i === na); if (!c) return; vyber = -1; cile = [];
      for (const [i, k] of c.kroky.entries()) { const pred = S; if (!(polozeno && c.kroky.length === 1)) { if (!await rusne(() => animuj(fazeKroku(pred, k.z, k.d)))) return; } else zvuk('kuze'); S = V.proved(pred, { t: 'krok', z: k.z, d: k.d }); kroky.push(k); if (i < c.kroky.length - 1) kresli(); }
      rada = null; obnovCile(); vykresliVse(); return;
    }
    const mozne = vsechny().filter(x => x.z === z && x.na === na); if (!mozne.length) return;
    if (hra === 'mlyn' && mozne[0].ber >= 0) {
      if (!polozeno) { if (!await rusne(() => animuj(fazeTahu(S, { z, na, ber: -1 }, null)))) return; } else zvuk('drevo');
      kamen = { z, na }; vyber = -1; cile = []; rada = null; vykresliVse(); return;
    }
    if (hra === 'tafl' && S.naTahu === 1 && T.opakovani(S, mozne[0]) >= 2 && !await Dialog.potvrd(t('Tahle pozice by nastala potřetí a obránci by prohráli. Opravdu táhnout?'))) { vyber = -1; obnovCile(); kresli(); return; }
    if (!vsechny().includes(mozne[0])) return;             // během dotazu partii změnilo jiné okno
    if (polozeno) zvuk(hra === 'mlyn' ? 'drevo' : 'kamen');
    udalost(mozne[0], { polozeno });
  }
  function hotovo() { if (hra === 'vrhcaby' && muzuHrat() && S.faze === 'tah' && !vsechny().length) udalost({ t: 'tah', kroky: S.kroky.map((k, i) => [k[0], k[1], kroky[i].d]) }, { bezAnimace: true }); }
  function klikMisto(i) {
    if (!muzuHrat()) return; zprava = '';
    if (kamen) { if (kBrani().includes(i)) { const u = { z: kamen.z, na: kamen.na, ber: i }; udalost(u, { polozeno: true }); } else if (i === kamen.na || i === kamen.z) { kamen = null; obnovCile(); vykresliVse(); } return; }
    if (hra === 'vrhcaby' && S.faze !== 'tah') return;
    const cil = cile.some(c => c.i === i);
    if (cil && (vyber >= 0 || hra === 'mlyn')) { zahraj(vyber, i); return; }
    vyber = i !== vyber && zdroje().includes(i) ? i : -1; obnovCile(); vykresliListy(); zadejKresleni();
  }
  function zpetKrok() {                            // vrátit jen rozdělaný kus tahu
    if (kamen) { kamen = null; obnovCile(); vykresliVse(); return true; }
    if (kroky.length) { kroky.pop(); let s = stavy[stavy.length - 1]; for (const k of kroky) s = V.proved(s, { t: 'krok', z: k.z, d: k.d }); S = s; vyber = -1; obnovCile(); vykresliVse(); return true; }
    return false;
  }
  /* kam se dá vrátit: poslední rozhodnutí člověka */
  function kamZpet() {
    for (let i = P.udalosti.length - 1; i >= 0; i--) { const h = J.naTahu(hra, stavy[i]), u = P.udalosti[i]; if (hra === 'vrhcaby' && (u.t === 'zac' || u.t === 'dalsi' || u.t === 'hod')) continue; if (hra === 'vrhcaby' && u.t === 'tah' && !u.kroky.length) continue; if (h >= 0 && !jePocitac(h)) return i; }
    return -1;
  }
  function zpet() {
    if (jinde || prohlizim >= 0) return; if (!bezi && !premysli && zpetKrok()) return;
    if (cviceni) { if (cviceni.stav === 'ne') cvicZnovu(); return; }
    const i = kamZpet(); if (i < 0) return;
    zrusPremysleni(); znovu = [...P.udalosti.splice(i), ...znovu]; stavy.length = i + 1; P.vraceno = true; zprava = ''; skryjKarticku(); uloz(); nastavStav();
  }
  function znovuTah() {
    if (jinde || !znovu.length || bezi || premysli || prohlizim >= 0) return; zrusPremysleni();
    do { const u = znovu.shift(); P.udalosti.push(u); stavy.push(J.proved(hra, stavy[stavy.length - 1], u)); }
    while (znovu.length && !(J.naTahu(hra, stavy[stavy.length - 1]) >= 0 && !jePocitac(J.naTahu(hra, stavy[stavy.length - 1])) && !(hra === 'vrhcaby' && ['hod', 'zac', 'dalsi'].includes(znovu[0].t))));
    uloz(); nastavStav(); dal();
  }
  async function porad() {
    if (cviceni || !muzuHrat() || kamen || kroky.length) return;
    if (hra === 'vrhcaby' && (S.faze === 'zacatek' || S.faze === 'tah' && !vsechny().length)) return;      // není co radit
    premysli = 1; vykresliListy(); const g = ++generace, h = naTahu();
    try {
      if (hra === 'vrhcaby' && S.faze !== 'tah') {
        if (S.faze === 'nabidka') { const a = await ptej('prijmi', S, { uroven: 3 }); if (g !== generace) return; zprava = a ? 'Rada: zdvojení přijměte.' : 'Rada: zdvojení odmítněte.'; }
        else { const a = V.smiZdvojit(S) && await ptej('dvoj', S, { uroven: 3 }), o = await ptej('sance', S, { hrac: h }); if (g !== generace) return; zprava = t(a ? 'Rada: zdvojte.' : 'Rada: jen hoďte.') + ' ' + t('Šance na výhru:') + ' ' + cislo(o.v * 100) + ' %'; }
      } else {
        const r = await ptej('tah', S, { uroven: 3 }); if (g !== generace) return;
        rada = hra === 'vrhcaby' ? r : r.tah; let s = S; const kk = []; if (hra === 'vrhcaby') { for (const [z, , d] of r.kroky) { s = V.proved(s, { t: 'krok', z, d }); } kk.push(...s.kroky); }
        zprava = t('Rada:') + ' ' + (hra === 'mlyn' ? M.zapisTahu(r.tah, druhM()) : hra === 'tafl' ? T.zapisTahu(S, r.tah) : V.zapisTahu(kk));
      }
      P.radil = true; uloz();
    } catch (e) { if (g === generace) { console.error(e); Dialog.chyba(t('Rada se nepovedla.')); } } finally { if (g === generace) { premysli = 0; obnovCile(); vykresliListy(); kresli(); } }
  }

  // ---------- myš, dotyk, klávesnice ----------
  let kurzorVidet = false, stisk = null;
  const bod = e => { const r = C.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * lw(), (e.clientY - r.top) / r.height * lh()]; };
  C.addEventListener('pointerdown', e => {
    if (e.button) return; kurzorVidet = false; const [x, y] = bod(e); C.focus({ preventScroll: true }); stisk = { x, y, i: mistoPod(x, y), posun: false }; kurzor = stisk.i;
    try { C.setPointerCapture(e.pointerId); } catch (q) { /* starší prohlížeč */ }
    if (muzuHrat() && !kamen && zdroje().includes(stisk.i)) stisk.zdroj = true;
  });
  C.addEventListener('pointermove', e => {
    const [x, y] = bod(e);
    if (!stisk) { const i = mistoPod(x, y), z = muzuHrat() && i >= 0 && (kamen ? kBrani().includes(i) : zdroje().includes(i) || cile.some(c => c.i === i)); C.style.cursor = z || muzuHodit() && x > D.V.barX ? 'pointer' : 'default'; return; }
    if (!stisk.zdroj) return;
    if (!stisk.posun && Math.hypot(x - stisk.x, y - stisk.y) * mer / dpr < 7) return;
    if (!stisk.posun) { stisk.posun = true; vyber = stisk.i; obnovCile(); const k = scena(S).filter(q => q.i === vyber && (hra !== 'vrhcaby' || q.h === S.naTahu)).pop(); tazeny = { i: vyber, d: k.d, r: k.r, x, y, nad: -1 }; }
    tazeny.x = x; tazeny.y = y; const n = mistoPod(x, y); tazeny.nad = cile.some(c => c.i === n) ? n : -1; zadejKresleni();
  });
  function pusteno(e) {
    if (!stisk) return; const s = stisk, tah = tazeny; stisk = null; tazeny = null; if (e.type === 'pointercancel') { vyber = -1; obnovCile(); zadejKresleni(); return; }
    if (tah) { if (tah.nad >= 0) zahraj(vyber, tah.nad, true); else { vyber = -1; obnovCile(); vykresliListy(); zadejKresleni(); } return; }
    if (muzuHodit()) { if (s.x > D.V.barX) hod(); return; }
    if (hra === 'vrhcaby' && muzuHrat() && !vsechny().length && Math.abs(s.y - 470) < 48) { hotovo(); return; }
    if (s.i >= 0) klikMisto(s.i); else if (vyber >= 0) { vyber = -1; obnovCile(); vykresliListy(); zadejKresleni(); }
  }
  C.addEventListener('pointerup', pusteno); C.addEventListener('pointercancel', pusteno);
  C.addEventListener('focus', zadejKresleni); C.addEventListener('blur', zadejKresleni);
  function posunKurzor(dx, dy) {
    kurzorVidet = true; const m = mista(); let a = m.find(q => q.i === kurzor); if (!a) { kurzor = (zdroje()[0] ?? cile[0]?.i ?? m[0].i); zadejKresleni(); return ohlas(); }
    let nej = null, nd = 1e9; for (const b of m) { const u = (b.x - a.x) * dx + (b.y - a.y) * dy, v = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx); if (u < 8 || v > u * 2.2) continue; const d = u + v * 2.5; if (d < nd) { nd = d; nej = b; } }
    if (nej) kurzor = nej.i; zadejKresleni(); ohlas();
  }
  const ohlas = () => { $('hlas').textContent = nazevMista(kurzor) + ', ' + coTam(kurzor) + (cile.some(c => c.i === kurzor) ? ', ' + t('sem jde táhnout') : ''); };
  C.addEventListener('keydown', e => {
    const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (s && !e.ctrlKey && !e.altKey) { e.preventDefault(); posunKurzor(...s); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (muzuHodit()) hod(); else if (hra === 'vrhcaby' && muzuHrat() && S.faze === 'tah' && !vsechny().length) hotovo(); else if (kurzor >= 0) { kurzorVidet = true; klikMisto(kurzor); ohlas(); } }
  });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { const n = document.querySelector('.nabidka:not([hidden])'), z = n && document.querySelector('[data-nabidka="' + n.id + '"]'); zavriNabidky(); if (z) z.focus(); else if (!zpetVyber()) skryjKarticku(); }
    else if (k === 'h' && hra === 'vrhcaby') { muzuHodit() ? hod() : hotovo(); }
    else if (k === 'd' && hra === 'vrhcaby' && muzuHrat() && V.smiZdvojit(S)) cviceni ? cvicOdpovez('dvoj') : udalost({ t: 'dvoj' });
    else if (k === 'enter' && cviceni && cviceni.stav !== 'ceka' && e.target.tagName !== 'BUTTON') { const b = $('akce').querySelector('.hlavni-tl'); if (!b) return; b.click(); }
    else if (k === 'z') zpet(); else if (k === 'y') znovuTah(); else if (k === 'r') porad(); else if (k === 'n') otevriNovou(); else return;
    e.preventDefault();
  });
  function zpetVyber() { if (kamen) return zpetKrok(); if (vyber >= 0) { vyber = -1; obnovCile(); vykresliListy(); zadejKresleni(); return true; } return false; }

  // ---------- texty kolem desky ----------
  const el = (tag, trida, text) => { const e = document.createElement(tag); if (trida) e.className = trida; if (text !== undefined) e.textContent = text; return e; };
  const popisUrovne = () => t(UROVEN[P.uroven]) + (P.uroven ? '' : ', ' + t('stupeň') + ' ' + P.stupen);
  const obrCache = {}; const obr = d => obrCache[d] || (obrCache[d] = D.sprite(d, 24).toDataURL());
  const kamenHrace = h => hra === 'mlyn' ? 'mlyn' + h : hra === 'vrhcaby' ? 'vrh' + h : h ? 'tafl3' : 'tafl1';
  function listaHrace(box, h) {
    box.innerHTML = ''; const im = el('img'); im.src = obr(kamenHrace(h)); im.alt = ''; box.append(im);
    const b = el('b', '', jmeno(h)); box.append(b);
    if (P.rezim === 'pc') { const kdo = el('span', 'pozn', h === P.clovek ? t(STRANY[hra][h]) : t(STRANY[hra][h]) + (cviceni ? '' : ' · ' + popisUrovne())); box.append(kdo); }
    const i = el('span', 'info');
    if (hra === 'mlyn') {
      if (S.ruka[h]) { const z = el('span', 'zasoba'); z.title = t('Kameny k položení:') + ' ' + S.ruka[h]; for (let k = 0; k < S.ruka[h]; k++) { const o = el('img'); o.src = obr('mlyn' + h); o.alt = ''; z.append(o); } i.append(z); }
      i.append(el('span', '', t('na desce') + ' ' + M.bitu(S.d[h]))); const zt = WM().kamenu - S.ruka[h] - M.bitu(S.d[h]); if (zt && !cviceni) i.append(el('span', '', t('ztraceno') + ' ' + zt));
    } else if (hra === 'tafl') { let n = 0; for (const x of S.d) if (h ? x === 2 : x === 1) n++; i.append(el('span', '', t('zbývá') + ' ' + n), el('span', '', t('ztraceno') + ' ' + S.sebrano[h])); }
    else { i.append(el('span', '', t('zbývá') + ' ' + V.bodyDoCile(S.p, h) + ' ' + t('polí')), el('span', 'body', t('body') + ' ' + S.skore[h] + (S.volby.cil > 1 ? ' / ' + S.volby.cil : ''))); }
    box.append(i); box.classList.toggle('na-tahu', naTahu() === h);
  }
  const DUVOD = { kameny: 'Soupeři zbyly jen dva kameny.', rada: 'Tři kameny v řadě.', plno: 'Deska je plná.', zablokovan: 'Soupeř nemá kam táhnout.', opakovani: 'Stejná pozice nastala potřetí.', padesat: 'Padesát tahů bez vzatého kamene.', dohoda: 'Remíza dohodou.', vzdano: 'Soupeř se vzdal.', zajat: 'Král je zajatý.', roh: 'Král utekl do rohu.', okraj: 'Král utekl na okraj.', pevnost: 'Král má na okraji nedobytnou pevnost.', obkliceni: 'Útočníci uzavřeli kruh kolem krále.', bezTahu: 'Soupeř nemá kam táhnout.', odmitnuto: 'Zdvojení odmítnuto.', vyvedeno: 'Všechny kameny jsou venku.' };
  const DUVOD_PROHRA = { rada: 'Soupeř má tři kameny v řadě.', kameny: 'Zbyly vám jen dva kameny.', zablokovan: 'Nemáte kam táhnout.', vzdano: 'Vzdali jste.', bezTahu: 'Nemáte kam táhnout.' };
  const DRUH = { 1: 'běžná výhra', 2: 'gammon', 3: 'backgammon' };
  const kdoVyhral = v => v < 0 ? t('Remíza') : P.rezim === 'dva' ? { mlyn: [t('Vyhrál bílý'), t('Vyhrál černý')], vrhcaby: [t('Vyhrál bílý'), t('Vyhrál černý')], tafl: [t('Vyhráli útočníci'), t('Vyhráli obránci')] }[hra][v] : v === P.clovek ? t('Vyhráli jste') : t('Vyhrál počítač');
  const duvod = r => t(P.rezim === 'pc' && r.vitez >= 0 && r.vitez !== P.clovek && DUVOD_PROHRA[r.duvod] || DUVOD[r.duvod]);

  function vykresliListy() {
    const d = hra === 'vrhcaby' ? dole() : P.rezim === 'pc' ? P.clovek : hra === 'tafl' ? 1 : 0;
    listaHrace($('hracD'), d); listaHrace($('hracH'), 1 - d);
    const st = $('stav'), ak = $('akce'); let text = '', dul = false; ak.innerHTML = '';
    const tl = (txt, fn, hl, titul) => { const b = el('button', 'tl' + (hl ? ' hlavni-tl' : ''), txt); b.type = 'button'; if (titul) b.title = titul; b.onclick = fn; ak.append(b); return b; };
    const h = naTahu(), kdo = P.rezim === 'pc' ? t('Jste na tahu.') : h >= 0 ? t({ mlyn: ['Hraje bílý.', 'Hraje černý.'], vrhcaby: ['Hraje bílý.', 'Hraje černý.'], tafl: ['Hrají útočníci.', 'Hrají obránci.'] }[hra][h]) : '';
    if (cviceni) { cvicListy(tl); vykresliTlacitka(); return; }
    if (jinde) { text = t('Partie se hraje v jiném okně.'); tl(t('Hrát tady'), prevezmi, true); }
    else if (prohlizim >= 0) text = textChyby() || t('Prohlížíte si zápis.');
    else if (konec(S)) { const r = S.vysledek; text = kdoVyhral(r.vitez) + '. ' + duvod(r); dul = true; if (hra === 'vrhcaby') { text += ' ' + t('Body:') + ' ' + r.body + (r.druh > 1 ? ' (' + t(DRUH[r.druh]) + ')' : ''); if (S.zapas < 0) tl(t('Další partie'), dalsiPartie, true); } if (hra !== 'vrhcaby' || S.zapas >= 0) tl(t('Nová partie'), otevriNovou, true); }
    else if (hra === 'vrhcaby' && S.faze === 'zacatek') { text = t('Losuje se, kdo začne: každý hodí jednou kostkou.'); if (!bezi) tl('🎲 ' + t('Losovat'), hod, true); }
    else if (h >= 0 && jePocitac(h) || premysli) text = hra === 'vrhcaby' && S.faze === 'nabidka' && !jePocitac(1 - h) ? t('Počítač zvažuje zdvojení…') : t('Počítač přemýšlí…');
    else if (hra === 'vrhcaby') {
      if (S.faze === 'nabidka') { text = t('Soupeř zdvojuje. Přijmete hru za dvojnásobek?') + ' (' + S.krychle.hodnota * 2 + ')'; dul = true; tl(t('Přijmout'), () => udalost({ t: 'prijmi' }), true); tl(t('Odmítnout'), () => udalost({ t: 'odmitni' })); }
      else if (S.faze === 'hod') { text = kdo + ' ' + t('Hoďte kostkami.'); if (!bezi) { tl('🎲 ' + t('Hodit'), hod, true, 'H'); if (V.smiZdvojit(S)) tl('✖ ' + t('Zdvojit na') + ' ' + S.krychle.hodnota * 2, () => udalost({ t: 'dvoj' }), false, 'D'); } if (S.crawford) text += ' ' + t('Crawfordova partie, bez krychle.'); }
      else if (!bezi) { if (!vsechny().length && (S.kroky.length || !zprava)) { text = t(S.kroky.length ? 'Tah je kompletní.' : 'Tento hod nejde nikam zahrát.'); tl('✓ ' + t('Hotovo'), hotovo, true, 'H'); } else text = vyber >= 0 ? t('Vyberte, kam kámen postavit.') : kdo + ' ' + t('Zbývá zahrát:') + ' ' + S.zbyle.join(', '); if (S.kroky.length) tl('↶ ' + t('Vrátit posun'), zpetKrok); }
    } else if (kamen) { text = t('Mlýn! Vyberte kámen soupeře, který vezmete.'); dul = true; }
    else if (hra === 'mlyn') { const f = M.faze(S); text = kdo + ' ' + (vyber >= 0 ? t('Vyberte, kam kámen posunout.') : t(f === 'kladeni' ? 'Položte kámen na volný průsečík.' : f === 'oboji' ? 'Položte nový kámen, nebo posuňte kámen po čáře.' : f === 'skakani' ? 'Máte tři kameny, smíte skákat kamkoli.' : 'Posuňte kámen po čáře.')); }
    else text = kdo + ' ' + (vyber >= 0 ? t('Vyberte, kam kámen posunout.') : t(h ? 'Dostaňte krále ven.' : 'Nepusťte krále ven.'));
    if (zprava) text = t(zprava);
    st.textContent = text; st.classList.toggle('dulezite', dul); vykresliTlacitka();
  }
  function vykresliTlacitka() {
    if (cviceni) { $('tlZpet').disabled = !(kamen || kroky.length || cviceni.stav === 'ne'); $('tlZnovu').disabled = $('tlRada').disabled = true; return; }
    $('tlZpet').disabled = jinde || prohlizim >= 0 || !(kamen || kroky.length || kamZpet() >= 0); $('tlZnovu').disabled = jinde || !znovu.length || prohlizim >= 0; $('tlRada').disabled = !muzuHrat() || !!kamen || !!kroky.length || hra === 'vrhcaby' && (S.faze === 'zacatek' || S.faze === 'tah' && !vsechny().length);
  }
  function vykresliZapis() {
    const R = J.zapis(P, stavy), box = $('zapisTelo'), po = prohlizim >= 0 ? prohlizim : P.udalosti.length; box.innerHTML = '';
    $('pOdtud').hidden = prohlizim < 0; $('pZac').disabled = $('pZpet').disabled = !R.length || po <= 0; $('pDal').disabled = $('pKon').disabled = prohlizim < 0;
    if (!R.length) { box.append(el('div', 'cely prazdno', t('Zatím žádný tah.'))); return; }
    let c = 0, sloupec = 0, akt = null;
    const prvni = hra === 'vrhcaby' ? -1 : 0;
    for (const r of R) {
      if (r.kdo < 0 || r.druh === 'konec' || r.druh === 'remiza') { box.append(cely(r)); sloupec = 0; continue; }
      const chce = r.kdo;
      if (sloupec === 0 || chce < sloupec) { box.append(el('span', 'c', ++c + '.')); sloupec = 1; if (chce === 1) box.append(el('span')); }
      const b = el('button'); b.type = 'button'; if (r.hod) b.append(el('i', '', r.hod + ':')); b.append(textRadku(r)); const zn = znacka(r.i); if (zn) b.append(el('span', 'zn zn' + zn, ['', '?!', '?', '??'][zn])); b.dataset.i18n = 'ne';
      if (r.i + 1 === po || hra === 'vrhcaby' && r.i + 2 === po && prohlizim < 0 && P.udalosti[r.i + 1] && P.udalosti[r.i + 1].t === 'hod') { b.setAttribute('aria-current', 'true'); akt = b; }
      b.onclick = () => prohlizej(r.i + 1); box.append(b); if (chce === 1) sloupec = 0; else sloupec = 1;
      if (chce === 0) { const dal2 = R[R.indexOf(r) + 1]; if (!dal2 || dal2.kdo !== 1 || dal2.druh === 'konec') { box.append(el('span')); sloupec = 0; } }
    }
    if (akt && !$('zal-zapis').hidden) { const o = $('panelObsah'); if (o.scrollHeight > o.clientHeight + 4) { const a = akt.offsetTop - o.offsetTop; if (a < o.scrollTop + 60 || a > o.scrollTop + o.clientHeight - 40) o.scrollTop = a - o.clientHeight / 2; } }
    function cely(r) { const e = el('div', 'cely'); if (r.druh === 'konec') { const k = P.rezim === 'dva' ? '' : ''; e.textContent = kdoVyhral(r.vysledek.vitez) + k + (hra === 'vrhcaby' ? ' · ' + t('Body:') + ' ' + r.vysledek.body + ' · ' + t('Stav') + ' ' + r.skore.join(' : ') : '. ' + duvod(r.vysledek)); } else e.textContent = r.druh === 'los' ? t('Losování') + ' ' + r.text + ', ' + t('hází se znovu') : t('Remíza dohodou.'); return e; }
  }
  const textRadku = r => ({ tah: r.text === '—' ? t('nejde hrát') : r.text.replace('bar', t('bar')).replace(/off/g, t('off')), dvoj: t('zdvojuje na') + ' ' + r.text, prijmi: t('přijímá'), odmitni: t('odmítá'), vzdat: t('vzdává') })[r.druh] || r.text;
  function prohlizej(i) { if (bezi) return; if (premysli) zrusPremysleni(); skryjKarticku(); prohlizim = i >= P.udalosti.length ? -1 : Math.max(0, i); nastavStav(); if (prohlizim < 0) dal(); }
  function krokZapisu(o) { const R = J.zapis(P, stavy).map(r => r.i + 1), po = prohlizim >= 0 ? prohlizim : P.udalosti.length; const c = o < 0 ? [...R].reverse().find(x => x < po) ?? 0 : R.find(x => x > po) ?? P.udalosti.length; prohlizej(c); }

  function vykresliKostky() {
    const box = $('zal-kostky'); if (box.hidden || hra !== 'vrhcaby') return; box.innerHTML = '';
    const h = []; P.udalosti.forEach((u, i) => { if (u.t === 'zac') h.push([u.k[0], u.k[1], -1]); else if (u.t === 'hod') h.push([u.k[0], u.k[1], stavy[i].naTahu]); });
    const s = J.statistika(h);
    if (!s.kostek) { box.append(el('p', 'prazdno', t('Statistika se ukáže po prvním hodu.'))); return; }
    const sl = el('div', 'sloupce'), max = Math.max(...s.celkem, s.kostek / 6) * 1.12; s.celkem.forEach(n => { const d = el('div'); d.style.height = n / max * 100 + '%'; d.append(el('span', '', String(n))); sl.append(d); }); sl.style.setProperty('--cek', s.kostek / 6 / max * 100 + '%');
    const os = el('div', 'osa'); for (let i = 1; i <= 6; i++) os.append(el('span', '', String(i)));
    box.append(el('h3', '', t('Kolikrát které číslo padlo')), sl, os, el('p', 'pozn', t('Čárkovaně je průměr, který by měl vyjít po mnoha hodech.')));
    const tb = el('table', 'cisla'); const rad = (...b) => { const r = tb.insertRow(); b.forEach((x, i) => { const c = document.createElement(r.rowIndex ? 'td' : 'th'); c.textContent = x; r.append(c); }); };
    rad('', jmeno(0), jmeno(1), t('Čeká se')); rad(t('Hodů'), s.hodu[0], s.hodu[1], ''); rad(t('Dvojic'), s.dvojic[0], s.dvojic[1], '1 : 6'); rad(t('Polí na hod'), s.hodu[0] ? cislo(s.prumer[0], 2) : '–', s.hodu[1] ? cislo(s.prumer[1], 2) : '–', cislo(J.OCEKAVANY_HOD, 2)); box.append(tb);
    box.append(el('p', '', t('Poctivé kostky by se od rovnoměrného rozdělení odchýlily aspoň takto v') + ' ' + cislo(s.p * 100) + ' % ' + t('případů.')), el('p', 'pozn', t('Podezřelé by bylo, kdyby toto číslo zůstávalo pod 1 % i po stovkách hodů.')));
  }
  function vykresliVse() { vykresliListy(); vykresliZapis(); vykresliKostky(); vykresliRozbor(); zadejKresleni(); }

  // ---------- konec, výsledky ----------
  const rekordy = {}; const druhVysledku = p => druhHry(p) + '_' + p.uroven;
  function rekord(d, u) { const k = d + '_' + u; return rekordy[k] || (rekordy[k] = Rekord.sleduj('webapp_hra_stare_deskovky_' + k, d.startsWith('vrhcaby') ? { vyssiLepsi: true, popisek: t('Nejvyšší výhra v partii (body)') } : { vyssiLepsi: false, popisek: t('Nejrychlejší výhra (tahy)') })); }
  const konecnych = () => stavy.filter((s, i) => konec(s) && (!i || !konec(stavy[i - 1])));
  let novyRekord = false;
  function zapisVysledek() {
    novyRekord = false; if (cviceni || P.rezim !== 'pc' || !konec(S)) return;
    const n = konecnych().length; if ((P.zapsano || 0) >= n) return; P.zapsano = n; uloz();
    if (P.vraceno || P.radil) return;
    const v = S.vysledek.vitez, vs = ctiVysledky(), k = druhVysledku(P), r = vs[k] || (vs[k] = [0, 0, 0]); r[v < 0 ? 1 : v === P.clovek ? 0 : 2]++;
    try { localStorage.setItem(KLIC_V, JSON.stringify(vs)); } catch (e) { /* nevadí */ }
    if (!P.uroven) {                                 // soupeř podle vás: po partii (u utkání až po celém utkání) se posune o kousek
      const utk = hra === 'vrhcaby' && P.volby.cil > 1; if (utk && S.zapas < 0) return; const w = utk ? S.zapas : v, st = J.dalsiStupen(hra, P.volby, stupen(hra, P.volby), w < 0 ? 0 : w === P.clovek ? 1 : -1);
      zmenPostup(q => { q.stupne[druhHry(P)] = st; }); if (!utk) { P.stupen = Math.round(st.s); uloz(); } return;
    }
    if (v === P.clovek && S.vysledek.duvod !== 'vzdano') novyRekord = rekord(druhHry(P), P.uroven).zapis(hra === 'vrhcaby' ? S.vysledek.body : P.udalosti.filter((u, i) => stavy[i].naTahu === P.clovek).length);
  }
  function skryjKarticku() { $('karticka').hidden = true; }
  function karticka() {
    const k = $('karticka'), r = S.vysledek; k.innerHTML = ''; const zapas = hra === 'vrhcaby' && S.zapas >= 0 && S.volby.cil > 1;
    k.append(el('h2', '', zapas ? (P.rezim === 'pc' ? t(S.zapas === P.clovek ? 'Vyhráli jste utkání' : 'Utkání vyhrál počítač') : t(S.zapas ? 'Utkání vyhrál černý' : 'Utkání vyhrál bílý')) : kdoVyhral(r.vitez)));
    k.append(el('p', '', duvod(r) + (hra === 'vrhcaby' ? ' ' + t('Body:') + ' ' + r.body + (r.druh > 1 ? ' (' + t(DRUH[r.druh]) + ')' : '') + ' · ' + t('Stav') + ' ' + S.skore.join(' : ') : '')));
    if (P.rezim === 'pc' && !P.uroven) { const st = stupen(hra, P.volby); k.append(el('p', 'rek', t('Soupeř příště: stupeň') + ' ' + Math.round(st.s) + ' ' + t('z') + ' ' + J.pocetStupnu(hra, P.volby) + '.')); }
    else if (P.rezim === 'pc') { const b = el('div', 'rek'), s = el('span'); b.append(s); rekord(druhHry(P), P.uroven).prvek(s); k.append(b); if (novyRekord) k.insertBefore(el('p', '', t('Nový rekord!')), b); }
    const a = el('div', 'akce'), tl = (x, fn, hl) => { const b = el('button', 'tl' + (hl ? ' hlavni-tl' : ''), x); b.type = 'button'; b.onclick = fn; a.append(b); };
    if (hra === 'vrhcaby' && S.zapas < 0) tl(t('Další partie'), dalsiPartie, true); else tl(t('Hrát znovu'), odveta, true);
    tl(t('Rozebrat partii'), () => { skryjKarticku(); AKCE.rozbor(); }); tl(t('Prohlédnout desku'), skryjKarticku); k.append(a); k.hidden = false;
  }
  function dalsiPartie() { if (hra !== 'vrhcaby' || S.faze !== 'konec' || S.zapas >= 0) return; skryjKarticku(); udalost({ t: 'dalsi' }); }
  function odveta() { zacni(hra, P.volby, { rezim: P.rezim, uroven: P.uroven, clovek: P.clovek }); }
  function vysledky() {
    const vs = ctiVysledky(), box = $('vysledkyTelo'); box.innerHTML = '';
    const ma = d => [0, 1, 2, 3].some(u => (vs[d + '_' + u] || []).some(Boolean));
    for (const d of Object.keys(NAZVY).filter(d => ZAKLADNI.includes(d) || ma(d))) {
      const vr = d.startsWith('vrhcaby'), tb = el('table', 'cisla'), r0 = tb.insertRow(); for (const x of [t(NAZVY[d]), t('výhry'), t('remízy'), t('prohry'), t(vr ? 'nejvíc bodů' : 'nejméně tahů')]) { const h = el('th', '', x); r0.append(h); }
      for (const u of [1, 2, 3, 0]) {
        const st = postup.stupne[d]; if (!u && !(st && st.s >= 1)) continue; const v = vs[d + '_' + u] || [0, 0, 0], r = tb.insertRow(), rk = u ? rekord(d, u).hodnota() : null;
        [u ? t({ 1: 'Lehká', 2: 'Střední', 3: 'Těžká' }[u]) : t('Podle vás, stupeň') + ' ' + Math.round(st.s), v[0], vr ? '–' : v[1], v[2], rk === null ? '–' : rk].forEach(x => { r.insertCell().textContent = x; });
      }
      box.append(tb);
    }
    $('dlgVysledky').showModal();
  }

  // ---------- nová partie ----------
  const F = $('formNova'), hodnotaF = n => (F.querySelector(`input[name="${n}"]:checked`) || {}).value;
  function zacni(h, volby, dalsi) { zrusPremysleni(); if (roz && roz.stav === 'bezi') { zrusRozbor(); roz = null; } hra = h; if (dalsi.uroven === 0) dalsi.stupen = Math.round(stupen(h, volby).s); partie[h] = J.novaPartie(h, volby, dalsi); prepni(h, true); }
  function prepni(h, nova) {
    zrusPremysleni(); cviceni = null; hra = h; jinde = false; if (!nova && !neulozeno) { const q = zUloziste(h); if (q && otisk(q) !== otisk(partie[h])) partie[h] = q; } P = partie[h]; if (!P) P = partie[h] = h === 'mlyn' ? J.novaPartie('mlyn', { letani: true, zMlynu: true }) : h === 'vrhcaby' ? J.novaPartie('vrhcaby', { cil: 5, krychle: true, crawford: true, jacoby: false }) : J.novaPartie('tafl', { varianta: 'brandubh' }, { clovek: 1 });
    ukaz(nova); if (konec(S)) { zapisVysledek(); vykresliListy(); } else dal();        // výsledek se dopíše i po zavření stránky uprostřed posledního tahu
  }
  const prevezmi = () => prepni(hra, false);
  /* Jiné okno táhlo v téže partii: ukázat ji a počkat, ať si dvě okna navzájem nepřepisují tahy. */
  addEventListener('storage', e => {
    if (e.key === KLIC_P) { postup = ctiPostup(); vykresliUceni(); return; } if (e.key !== KLIC || !e.newValue || cviceni) return;
    const q = zUloziste(hra); if (!q || otisk(q) === otisk(partie[hra])) return;
    zrusPremysleni(); jinde = true; partie[hra] = P = q; ukaz(true);
  });
  /* zobrazí partii v P (rozehranou i cvičnou) */
  function ukaz(nova) {
    const h = hra; stavy = J.prehraj(P); prohlizim = -1; znovu = []; zprava = ''; kurzor = -1; skryjKarticku();
    document.querySelectorAll('#hry [data-hra]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hra === h));
    document.querySelectorAll('[data-pro]').forEach(a => { a.hidden = a.dataset.pro !== h; }); document.querySelectorAll('[data-varianta]').forEach(a => { a.hidden = !a.dataset.varianta.split(' ').includes(druhHry(P)); }); document.querySelectorAll('[data-ne]').forEach(a => { a.hidden = a.dataset.ne.split(' ').includes(druhHry(P)); });
    const zk = document.querySelector('[data-zal="kostky"]'); zk.hidden = h !== 'vrhcaby'; if (h !== 'vrhcaby' && zk.getAttribute('aria-selected') === 'true') zalozka('zapis');
    document.querySelectorAll('[data-akce="remiza"]').forEach(b => { b.hidden = h === 'vrhcaby' || !!cviceni; }); document.querySelectorAll('[data-jenpartie]').forEach(b => { b.hidden = !!cviceni; });
    if (!nova && !cviceni && !P.udalosti.length && !$('zal-zapis').hidden) zalozka('pravidla');
    S = stavy[stavy.length - 1]; nastavStav(); velikost(); vykresliUceni(); uloz();
  }
  function otevriNovou() {
    const p = cviceni ? partie[hra] || P : P, nastav = (n, v) => { const i = F.querySelector(`input[name="${n}"][value="${v}"]`); if (i) i.checked = true; };
    nastav('hra', hra); const v = posledniVolby;
    nastav('druh', hra === 'mlyn' ? p.volby.druh || 'klasik' : v.druh || 'klasik'); nastav('rozestaveni', hra === 'vrhcaby' ? p.volby.varianta || 'klasik' : v.rozestaveni || 'klasik'); nastav('malySkok', v.malySkok ? '1' : '0'); F.elements.bezStredu.checked = !!v.bezStredu;
    nastav('varianta', hra === 'tafl' ? p.volby.varianta : v.varianta || 'brandubh'); nastav('cil', hra === 'vrhcaby' ? p.volby.cil : v.cil ?? 5); nastav('souper', p.rezim === 'dva' ? 'dva' : p.uroven); nastav('strana', v.strana ?? p.clovek);
    for (const n of ['letani', 'zMlynu', 'krychle', 'crawford', 'jacoby']) F.elements[n].checked = v[n] ?? (n !== 'jacoby');
    obnovForm(); $('dlgNova').showModal();
  }
  function obnovForm() {
    const h = hodnotaF('hra'), c = hodnotaF('cil'), dm = hodnotaF('druh'); F.querySelectorAll('[data-jen]').forEach(e => { e.hidden = e.dataset.jen !== h || !!e.dataset.druhy && !e.dataset.druhy.split(' ').includes(dm); }); $('nStrana').hidden = hodnotaF('souper') === 'dva';
    F.querySelectorAll('[data-strana]').forEach(e => { e.textContent = t(h === 'tafl' ? ['Útočníky', 'Krále a obránce'][e.dataset.strana] : ['Bílé', 'Černé'][e.dataset.strana]); });
    F.elements.krychle.disabled = c === '1'; F.elements.crawford.disabled = c === '1' || c === '0' || !F.elements.krychle.checked; F.elements.jacoby.disabled = c !== '0' || !F.elements.krychle.checked;
    const q = h === hra && !cviceni ? P : zUloziste(h) || partie[h]; let rozehrana = false; if (q && q.udalosti.length) { const s = J.prehraj(q).pop(); rozehrana = h === 'vrhcaby' ? s.zapas < 0 : !s.vysledek; } $('nPozn').hidden = !rozehrana;
  }
  F.addEventListener('change', obnovForm);
  F.addEventListener('submit', e => {
    if (!e.submitter || e.submitter.value !== 'ano') return; const h = hodnotaF('hra'), so = hodnotaF('souper'), st = hodnotaF('strana'), z = n => F.elements[n].checked;
    posledniVolby = { druh: hodnotaF('druh'), rozestaveni: hodnotaF('rozestaveni'), malySkok: hodnotaF('malySkok') === '1', bezStredu: z('bezStredu'), varianta: hodnotaF('varianta'), cil: +hodnotaF('cil'), strana: st, letani: z('letani'), zMlynu: z('zMlynu'), krychle: z('krychle'), crawford: z('crawford'), jacoby: z('jacoby') };
    const dm = hodnotaF('druh'), ro = hodnotaF('rozestaveni'), mlyn = dm === 'klasik' ? { letani: z('letani'), zMlynu: z('zMlynu') } : dm === 'maly' ? { druh: dm, letani: hodnotaF('malySkok') === '1', zMlynu: true, bezStredu: z('bezStredu') } : { druh: dm, letani: dm !== 'sest' && z('letani'), zMlynu: z('zMlynu') };
    const volby = h === 'mlyn' ? mlyn : h === 'tafl' ? { varianta: hodnotaF('varianta') } : { cil: +hodnotaF('cil'), krychle: z('krychle') && hodnotaF('cil') !== '1', crawford: z('crawford'), jacoby: z('jacoby'), ...(ro === 'klasik' ? {} : { varianta: ro }) };
    zacni(h, volby, { rezim: so === 'dva' ? 'dva' : 'pc', uroven: so === 'dva' ? 2 : +so, clovek: so === 'dva' ? 0 : st === 'los' ? (J.hodKostkou() > 3 ? 1 : 0) : +st });
  });

  // ---------- vzdání a remíza ----------
  async function vzdat() {
    if (!jdeVzdat()) return; const p = P;
    if (hra === 'vrhcaby') { $('dlgVzdat').showModal(); return; }
    if (!await Dialog.potvrd(t('Opravdu partii vzdát?')) || p !== P || !jdeVzdat()) return;      // počítač mohl mezitím táhnout, nebo i vyhrát
    zrusPremysleni(); nastavStav(); udalost({ t: 'vzdat', h: P.rezim === 'pc' ? P.clovek : S.naTahu });
  }
  const jdeVzdat = () => !cviceni && !jinde && prohlizim < 0 && !konec(posledni()) && posledni().faze !== 'zacatek', jdeRemiza = () => !jinde && !cviceni && hra !== 'vrhcaby' && prohlizim < 0 && !konec(posledni()) && !bezi && !premysli;
  $('vzdatVolby').addEventListener('click', async e => {
    const n = +(e.target.dataset.n || 0); if (!n) return; $('dlgVzdat').close(); if (!jdeVzdat()) return; zrusPremysleni(); nastavStav(); const h = P.rezim === 'pc' ? P.clovek : naTahu();
    if (P.rezim === 'pc') { const g = generace; premysli = 1; vykresliListy(); const min = await ptej('vzdani', S, { hrac: h }).catch(() => 1); if (g !== generace) return; premysli = 0; if (n < min) { Dialog.info(t(min === 2 ? 'Počítač nabídku odmítl. Hraje na gammon.' : 'Počítač nabídku odmítl. Hraje na backgammon.')); nastavStav(); dal(); return; } }
    udalost({ t: 'vzdej', h, n });
  });
  async function remiza() {
    if (!jdeRemiza()) return; const p = P;
    if (P.rezim === 'dva') { if (await Dialog.potvrd(t('Souhlasí s remízou oba hráči?')) && p === P && jdeRemiza()) udalost({ t: 'remiza' }); return; }
    if (P.udalosti.length < 20) { Dialog.info(t('Na remízu je brzy, počítač chce hrát.')); return; }
    premysli = 1; vykresliListy(); const g = ++generace, ano = await ptej('remiza', S, { hrac: 1 - P.clovek }).catch(() => false); if (g !== generace) return; premysli = 0;
    if (ano) udalost({ t: 'remiza' }); else { Dialog.info(t('Počítač remízu odmítl, věří si na výhru.')); vykresliListy(); }
  }

  // ---------- soubory a tisk ----------
  function nazevSouboru(p) { const d = new Date(), z = n => String(n).padStart(2, '0'); return druhHry(P) + '_' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '_' + z(d.getHours()) + z(d.getMinutes()) + '.' + p; }
  function textZapisu() {
    const R = J.zapis(P, stavy), r = [t(hra === 'tafl' ? 'Hnefatafl' : NAZVY[druhHry(P)]) + (hra === 'tafl' ? ' – ' + t(NAZVY[P.volby.varianta]) : ''), ...[0, 1].map(h => t(STRANY[hra][h]) + ': ' + (jePocitac(h) ? t('Počítač') + ' (' + popisUrovne() + ')' : t('Hráč'))), ''];
    let c = 0, radek = ''; const zavri = () => { if (radek) r.push(radek); radek = ''; };
    for (const x of R) {
      if (x.kdo < 0 || x.druh === 'konec') { zavri(); r.push(x.druh === 'los' ? t('Losování') + ' ' + x.text : x.druh === 'remiza' ? t('Remíza dohodou.') : kdoVyhral(x.vysledek.vitez) + (hra === 'vrhcaby' ? ', ' + t('Body:') + ' ' + x.vysledek.body + ', ' + t('Stav') + ' ' + x.skore.join(':') : '')); continue; }
      const tx = (x.hod ? x.hod + ': ' : '') + textRadku(x) + (znacka(x.i) ? ' ' + ['', '?!', '?', '??'][znacka(x.i)] : '');
      if (x.kdo === 0 || !radek) { zavri(); radek = (String(++c) + '.').padEnd(5) + (x.kdo ? '…'.padEnd(26) : tx.padEnd(26)); if (x.kdo) radek += tx; } else { radek += tx; zavri(); }
    }
    zavri(); return r.map(x => x.trimEnd()).join('\n') + '\n';
  }
  function stahni(text, jm, typ) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: typ })); a.download = jm; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function tisk() {
    const mm = 190, c = []; const kr = (x, y, r, v, o = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${v}" stroke="#000" stroke-width=".4"${o}/>`; let deskaS = '', kam = [];
    if (hra === 'mlyn') {
      const W = WM(), dm = druhM(), kraj = Math.min(...W.JMENA.map((_, i) => bodM(i)[0])), b = i => bodM(i).map(x => 10 + (x - kraj) / (1000 - 2 * kraj) * 170), uh = new Set();
      for (const m of W.MLYNY) { c.push([b(m[0]), b(m[2])]); if (dm === 'maly' && m[1] === 8 && !(m[0] & 1)) uh.add(c.length - 1); }
      if (W.n === 16) for (const i of [1, 3, 5, 7]) c.push([b(i), b(8 + i)]);
      deskaS = c.map(([p, q], i) => `<path d="M${p}L${q}" stroke="#000" stroke-width="${uh.has(i) ? '.4' : 1}"${uh.has(i) ? ' stroke-dasharray="2 2"' : ''}/>`).join('') + W.JMENA.map((_, i) => kr(...b(i), 2.4, '#000')).join(''); kam = [[W.kamenu, 'B'], [W.kamenu, 'C']];
    }
    else if (hra === 'tafl') { const W = T.varianta(S), n = W.n, q = 180 / n; for (let i = 0; i < n * n; i++) { const x = 5 + i % n * q, y = 5 + (i / n | 0) * q, z = W.zakaz[i], s = W.start[i]; deskaS += `<rect x="${x}" y="${y}" width="${q}" height="${q}" fill="${z ? '#ccc' : '#fff'}" stroke="#000" stroke-width=".5"/>` + (z ? `<path d="M${x} ${y}l${q} ${q}M${x + q} ${y}l${-q} ${q}" stroke="#000" stroke-width=".4"/>` : '') + (s === 1 ? kr(x + q / 2, y + q / 2, 1.4, '#000') : s === 2 ? kr(x + q / 2, y + q / 2, 1.4, '#fff') : s === 3 && !z ? kr(x + q / 2, y + q / 2, 2.4, '#fff') + kr(x + q / 2, y + q / 2, 1.2, '#000') : ''); } kam = [[W.plan.join('').split('U').length - 1, 'C'], [W.plan.join('').split('O').length - 1, 'B'], [1, 'K']]; }
    else { for (let i = 1; i <= 24; i++) { const [x0, dol] = D.vrhPole(i), x = 5 + (x0 - 50) / 1030 * 180, w = 80 / 1030 * 180 / 2 - .4, y = dol ? 140 : 5; deskaS += `<path d="M${x - w} ${y}L${x + w} ${y}L${x} ${dol ? 82 : 63}Z" fill="${i % 2 ? '#fff' : '#bbb'}" stroke="#000" stroke-width=".4"/><text x="${x}" y="${dol ? 144.5 : 3.6}" font-size="3.4" text-anchor="middle">${i}</text>`; } const bx = 5 + 480 / 1030 * 180; deskaS += `<rect x="5" y="5" width="180" height="135" fill="none" stroke="#000"/><rect x="${bx}" y="5" width="${70 / 1030 * 180}" height="135" fill="none" stroke="#000" stroke-width=".6"/>`; const kk = V.KAMENU[P.volby.varianta || 'klasik']; kam = [[kk, 'B'], [kk, 'C']]; }
    const r = hra === 'mlyn' ? 9 : hra === 'vrhcaby' ? 6 : Math.min(11, 180 / T.varianta(S).n * .36); let ks = '', x = r + 3, y = r + 3; for (const [n, d] of kam) { for (let i = 0; i < n; i++) { if (x > mm - r) { x = r + 3; y += 2 * r + 3; } ks += kr(x, y, r, d === 'C' ? '#555' : '#fff') + kr(x, y, r * .6, 'none') + (d === 'K' ? `<text x="${x}" y="${y + r * .35}" font-size="${r}" text-anchor="middle" font-weight="700">♔</text>` : ''); x += 2 * r + 3; } x = r + 3; y += 2 * r + 5; }
    const V2 = hra === 'vrhcaby' ? 148 : 190; $('tisk').innerHTML = `<section><svg width="${mm}mm" height="${V2}mm" viewBox="0 0 ${mm} ${V2}">${deskaS}</svg></section><section><svg width="${mm}mm" height="${y}mm" viewBox="0 0 ${mm} ${y}">${ks}</svg></section>`;
    print();
  }
  const AKCE = {
    remiza, vzdat, tisk, rozbor() { zalozka('rozbor'); rozeber(); naPanel(); },
    async kopirovat() { try { await navigator.clipboard.writeText(textZapisu()); Dialog.info(t('Zápis je ve schránce.')); } catch (e) { stahni(textZapisu(), nazevSouboru('txt'), 'text/plain'); } },
    txt() { stahni(textZapisu(), nazevSouboru('txt'), 'text/plain'); },
    ulozit() { stahni(JSON.stringify(P), nazevSouboru('json'), 'application/json'); },
    nacist() { $('soubor').click(); },
  };
  $('soubor').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; let p;
    try { p = J.nacti(JSON.parse(await f.text())); } catch (q) { Dialog.chyba(t('Soubor neobsahuje platnou partii.')); return; }
    const st = partie[p.hra]; if (st && st.udalosti.length && !await Dialog.potvrd(t('Nahradit rozehranou partii této hry?'))) return;
    p.zapsano = 1e6; partie[p.hra] = p; prepni(p.hra, true); Dialog.info(t('Partie načtena.'));       // cizí partie se do výsledků nepočítá
  });

  // ---------- lišta, záložky ----------
  function zavriNabidky() { document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
  function vzhledNabidky() { document.querySelectorAll('[data-nast]').forEach(b => { b.setAttribute('aria-pressed', !!nast[b.dataset.nast]); b.hidden = b.dataset.nast === 'autohod' && hra !== 'vrhcaby' || b.dataset.nast === 'otocit' && (hra !== 'vrhcaby' || P.rezim !== 'dva'); }); }
  function zalozka(z) { document.querySelectorAll('#zalozky button').forEach(b => { b.setAttribute('aria-selected', b.dataset.zal === z); $('zal-' + b.dataset.zal).hidden = b.dataset.zal !== z; }); $('panelObsah').scrollTop = 0; vykresliZapis(); vykresliKostky(); vykresliRozbor(); vykresliUceni(); }
  document.addEventListener('click', e => {
    const n = e.target.closest('[data-nabidka]');
    if (n) { const m = $(n.dataset.nabidka), byla = !m.hidden; zavriNabidky(); if (!byla) { vzhledNabidky(); document.querySelector('[data-akce="vzdat"]').disabled = !jdeVzdat(); document.querySelector('[data-akce="remiza"]').disabled = !jdeRemiza(); document.querySelector('[data-akce="rozbor"]').disabled = !P.udalosti.length; m.hidden = false; n.setAttribute('aria-expanded', 'true'); const r = n.getBoundingClientRect(); m.style.top = r.bottom + 4 + 'px'; m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6)) + 'px'; } return; }
    const a = e.target.closest('[data-akce]'); if (a) { zavriNabidky(); AKCE[a.dataset.akce](); return; }
    const s = e.target.closest('[data-nast]'); if (s) { nast[s.dataset.nast] = !nast[s.dataset.nast]; vzhledNabidky(); uloz(); velikost(); vykresliVse(); if (s.dataset.nast === 'autohod') dal(); return; }
    const z = e.target.closest('[data-zavri]'); if (z) { z.closest('dialog').close(); return; }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  document.querySelectorAll('#hry [data-hra]').forEach(b => { b.onclick = () => { if (b.dataset.hra !== hra) prepni(b.dataset.hra); }; });
  document.querySelectorAll('#zalozky button').forEach(b => { b.onclick = () => zalozka(b.dataset.zal); });
  $('zalozky').addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const v = [...$('zalozky').children].filter(b => !b.hidden), i = v.indexOf(document.activeElement); if (i >= 0) { const n = v[(i + (e.key === 'ArrowRight' ? 1 : -1) + v.length) % v.length]; n.focus(); n.click(); } });
  $('tlUceni').onclick = () => { zalozka('uceni'); naPanel(); };
  $('tlNova').onclick = otevriNovou; $('tlZpet').onclick = zpet; $('tlZnovu').onclick = znovuTah; $('tlRada').onclick = porad; $('tlVysledky').onclick = vysledky; $('tlPomoc').onclick = () => $('dlgPomoc').showModal();
  $('pZac').onclick = () => prohlizej(0); $('pZpet').onclick = () => krokZapisu(-1); $('pDal').onclick = () => krokZapisu(1); $('pKon').onclick = () => prohlizej(P.udalosti.length);
  $('pOdtud').onclick = async () => { if (prohlizim < 0) return; const i = prohlizim, p = P; if (!await Dialog.potvrd(t('Zahodit další tahy a hrát od této pozice?')) || p !== P || jinde) return; zrusPremysleni(); P.udalosti.length = i; stavy.length = i + 1; P.vraceno = true; prohlizim = -1; znovu = []; uloz(); nastavStav(); dal(); };
  $('tlVynulovat').onclick = async () => { if (!await Dialog.potvrd(t('Smazat všechny výsledky a rekordy těchto her?'))) return; try { localStorage.removeItem(KLIC_V); } catch (e) { /* nevadí */ } for (const d of Object.keys(NAZVY)) for (const u of [1, 2, 3]) rekord(d, u).vynuluj(); zmenPostup(q => { q.stupne = {}; }); $('dlgVysledky').close(); vysledky(); };

  // ---------- výuka a úlohy ----------
  const DATA = STARE_ULOHY_DATA, idUlohy = u => { let h = 5381; for (const c of JSON.stringify([u.hra, u.typ, u.n, u.start])) h = Math.imul(h, 33) ^ c.charCodeAt(0); return (h >>> 0).toString(36); };
  const nTym = n => t(['', 'prvním', 'druhým', 'třetím'][n]);
  const zadani = u => u.typ === 'bere' ? t('Zavřete mlýn a vezměte kámen nejpozději svým') + ' ' + nTym(u.n) + ' ' + t('tahem, ať se soupeř brání jakkoli.')
    : u.typ === 'vyhra' ? t('Vyhrajte nejpozději svým') + ' ' + nTym(u.n) + ' ' + t('tahem, ať se soupeř brání jakkoli.')
    : t({ koncovka: 'Oba vyvádíte. Zahrajte hod tak, aby šance na výhru byla co největší.', kryti: 'Zahrajte hod tak, aby vás soupeř mohl vyhodit co nejméně hody z 36.', krychle: 'Jste na tahu a ještě jste nehodili. Zdvojíte?', prijmout: 'Soupeř zdvojil. Přijmete hru za dvojnásobek?' }[u.typ]);
  function cvicPozice(h, volby, start, clovek) {
    zrusPremysleni(); hra = h; P = J.novaPartie(h, volby, { rezim: 'pc', uroven: 3, clovek, start }); cviceni.od = 0; cviceni.stav = 'ceka'; cviceni.vzkaz = ''; cviceni.vysl = null; ukaz(true);
  }
  function zacniLekci(id, i = 0) { const l = L.LEKCE.find(x => x.id === id); cviceni = { typ: 'lekce', l, i }; krokLekce(i); zalozka('uceni'); naDesku(); }
  function krokLekce(i) {
    const l = cviceni.l, K = l.kroky[i]; cviceni.i = i; cviceni.K = K;
    if (K.s) cvicPozice(l.hra, K.v || l.volby, K.s, K.s.dv ? 1 - K.s.h : K.s.h);
    else { cviceni.od = P.udalosti.length; cviceni.stav = 'ceka'; cviceni.vzkaz = ''; nastavStav(); vykresliUceni(); }
  }
  function zacniUlohu(k) { const u = DATA[k]; cviceni = { typ: 'uloha', u, k, zbyva: u.n }; const pri = u.typ === 'prijmout'; cvicPozice(u.hra, u.volby, pri ? Object.assign({ dv: 1 }, u.start) : u.start, pri ? 1 - u.start.h : u.start.h); zalozka('uceni'); naDesku(); }
  function konecCviceni() { cviceni = null; prepni(hra); }
  /* na telefonu je panel pod deskou, po výběru úlohy se vrátí nahoru */
  function naDesku() { if (matchMedia('(max-width:900px)').matches) scrollTo({ top: 0, behavior: klid() ? 'auto' : 'smooth' }); }
  function naPanel() { if (matchMedia('(max-width:900px)').matches) $('zalozky').scrollIntoView({ behavior: klid() ? 'auto' : 'smooth' }); }
  function cvicStav(stav, vzkaz) { cviceni.stav = stav; cviceni.vzkaz = vzkaz; obnovCile(); vykresliListy(); vykresliUceni(); zadejKresleni(); }
  function cvicZnovu() { zrusPremysleni(); rada = null; P.udalosti.length = cviceni.od; stavy.length = cviceni.od + 1; cviceni.stav = 'ceka'; cviceni.vzkaz = ''; cviceni.vysl = null; nastavStav(); vykresliUceni(); }
  function splnenaUloha() { if (!cviceni.ukazano) zmenPostup(q => { q.ulohy[idUlohy(cviceni.u)] = 1; }); }
  /* po každém tahu v cvičení: posoudit ho a zahrát za soupeře */
  async function cvicDal() {
    const c = cviceni, n = P.udalosti.length; if (c.stav !== 'ceka' || n <= c.od) return; const u = P.udalosti[n - 1], a = stavy[n - 1], b = stavy[n];
    if (c.typ === 'lekce') { if (L.splnil(hra, c.K.cil, a, u, b)) lekceSplnena(); else cvicStav('ne', t(c.K.ne)); return; }
    const g = generace, vrh = hra === 'vrhcaby', uprav = c.u; cvicStav('overuje', t('Ověřuji…'));
    try {
      if (vrh) {
        const r = await ptej('vrh', a, { typ: uprav.typ, p: predKoncem(a, u) }); if (g !== generace || cviceni !== c) return; c.vysl = r; const pr = x => uprav.typ === 'kryti' ? x + ' ' + t('z 36') : cislo(x * 100, 1) + ' %';
        if (r.ok) { splnenaUloha(); cvicStav('hotovo', t('Správně.') + ' ' + t(uprav.typ === 'kryti' ? 'Soupeř trefí jen' : 'Šance na výhru je') + ' ' + pr(r.ja.v) + '.'); }
        else cvicStav('ne', t(uprav.typ === 'kryti' ? 'Soupeř teď trefí' : 'Šance na výhru je') + ' ' + pr(r.ja.v) + ', ' + t('jde to lépe.'));
        return;
      }
      const r = await ptej('uloha', a, { tah: u, n: c.zbyva, cil: uprav.typ }); if (g !== generace || cviceni !== c) return;
      if (r.hotovo) { splnenaUloha(); cvicStav('hotovo', t('Správně, úloha je vyřešená.')); return; }
      if (r.ok) { c.zbyva--; c.stav = 'hraje'; await udalost(r.odpoved); if (cviceni !== c) return; c.od = P.udalosti.length; cvicStav('ceka', t('Správně, pokračujte.')); return; }
      if (r.vyvraceni) rada = r.vyvraceni;
      cvicStav('ne', r.vyvraceni ? t('Takhle to nevyjde, soupeř odpoví') + ' ' + (hra === 'mlyn' ? M.zapisTahu(r.vyvraceni, druhM()) : T.zapisTahu(b, r.vyvraceni)) + '.' : t('Takhle to nevyjde.'));
    } catch (e) { if (g !== generace) return; console.error(e); cvicStav('ne', t('Výpočet se nepovedl, zkuste to znovu.')); }
  }
  const predKoncem = (a, u) => { const p = new Int8Array(a.p); for (const [z, , d] of u.kroky) V.krok(p, a.naTahu, z, d); return p; };
  async function lekceSplnena() {
    const c = cviceni, l = c.l, posl = c.i === l.kroky.length - 1; zmenPostup(q => { q.lekce[l.id] = Math.max(q.lekce[l.id] || 0, c.i + 1); }); cvicStav(posl ? 'hotovo' : 'ano', t(c.K.ano));
    if (c.K.odp) { const s = S, moz = (hra === 'mlyn' ? M : T).tahy(s), o = c.K.odp.map(x => moz.find(m => (hra === 'mlyn' ? M.zapisTahu(m, druhM()) : T.zapisTahu(s, m)) === x)).find(Boolean), g = generace; await pockej(klid() ? 60 : 900); if (o && g === generace && cviceni === c && c.stav === 'ano') udalost(o); }
  }
  /* odpověď tlačítkem: krychle */
  async function cvicOdpovez(co) {
    const c = cviceni; if (!c || c.stav !== 'ceka') return;
    if (c.typ === 'lekce') { if (L.splnil(hra, c.K.cil, S, { t: co === 'nd' ? 'hod' : co }, S)) lekceSplnena(); else cvicStav('ne', t(c.K.ne)); return; }
    const pri = c.u.typ === 'prijmout', r = U.krychle(Object.assign({}, S, { faze: 'hod' })), ok = pri ? r.prijme === (co === 'prijmi') : r.zdvojit === (co === 'dvoj'); c.vysl = { krychle: r, pri };
    if (ok) splnenaUloha(); cvicStav(ok ? 'hotovo' : 'ne', (ok ? t('Správně.') : t('Špatně.')) + ' ' + proc(r, pri));
  }
  const bodu = x => { const z = Math.round(x * 100); return (z < 0 ? '−' : z ? '+' : '') + cislo(Math.abs(z / 100), 2); };
  function proc(r, pri) {
    if (pri) return t('Kdo přijme, v průměru ztratí') + ' ' + cislo(r.dt, 2) + ' ' + t('bodu, kdo odmítne, ztratí 1 bod.');
    const po = Math.min(r.dt, r.dp); return t('Bez zdvojení čekáte v průměru') + ' ' + bodu(r.nd) + ', ' + t('se zdvojením') + ' ' + bodu(po) + (r.dt > r.dp ? ' (' + t('soupeř odmítne') + ')' : '') + '.';
  }
  async function ukazReseni() {
    const c = cviceni, u = c.u; if (c.stav === 'overuje' || c.stav === 'hraje') return; if (c.stav === 'ne') cvicZnovu(); c.ukazano = true;
    if (u.typ === 'krychle' || u.typ === 'prijmout') { const pri = u.typ === 'prijmout', r = U.krychle(Object.assign({}, S, { faze: 'hod' })); c.vysl = { krychle: r, pri }; cvicStav('hotovo', t(pri ? (r.prijme ? 'Správně je přijmout.' : 'Správně je odmítnout.') : r.zdvojit ? 'Správně je zdvojit.' : 'Správně je nezdvojovat.') + ' ' + proc(r, pri)); return; }
    while (zpetKrok()); const g = generace; c.stav = 'overuje'; c.vzkaz = t('Ověřuji…'); vykresliListy();
    try {
      const vrh = hra === 'vrhcaby', r = await ptej(vrh ? 'vrh' : 'reseni', S, { typ: u.typ, n: c.zbyva, cil: u.typ }); if (g !== generace || cviceni !== c) return;
      if (vrh) { c.vysl = r; rada = { kroky: r.R[0].kroky }; } else rada = r[0]; c.stav = 'ceka'; vyber = -1; obnovCile(); let s = S, kk = []; if (vrh) { for (const [z, , d] of rada.kroky) s = V.proved(s, { t: 'krok', z, d }); kk = s.kroky; }
      cvicStav('ceka', t('Řešení:') + ' ' + (vrh ? V.zapisTahu(kk) : hra === 'mlyn' ? M.zapisTahu(rada, druhM()) : T.zapisTahu(S, rada)));
    } catch (e) { if (g !== generace) return; console.error(e); cvicStav('ceka', t('Výpočet se nepovedl, zkuste to znovu.')); }
  }
  const dalsiUloha = () => { const moje = DATA.map((u, k) => k).filter(k => DATA[k].hra === hra), i = moje.indexOf(cviceni.k), po = [...moje.slice(i + 1), ...moje.slice(0, i)]; return po.find(k => !postup.ulohy[idUlohy(DATA[k])]) ?? po[0]; };
  function cvicListy(tl) {
    const c = cviceni, st = $('stav'), lek = c.typ === 'lekce'; let zad = lek ? t(c.K.t) : zadani(c.u);
    st.textContent = ''; st.classList.remove('dulezite');
    if (c.stav === 'ceka' || c.stav === 'ne' || c.stav === 'overuje' || c.stav === 'hraje') st.append(el('div', 'zadani', zad));
    if (c.vzkaz) st.append(el('div', 'vzkaz ' + (c.stav === 'ano' || c.stav === 'hotovo' ? 'dobre' : c.stav === 'ne' ? 'spatne' : ''), (c.stav === 'ano' || c.stav === 'hotovo' ? '✓ ' : c.stav === 'ne' ? '✗ ' : '') + c.vzkaz));
    if (c.stav === 'ceka' && !bezi) {
      if (kamen) st.append(el('div', 'vzkaz', t('Mlýn! Vyberte kámen soupeře, který vezmete.')));
      if (hra === 'vrhcaby') {
        if (S.faze === 'nabidka') { tl(t('Přijmout'), () => cvicOdpovez('prijmi'), true); tl(t('Odmítnout'), () => cvicOdpovez('odmitni'), true); }
        else if (S.faze === 'hod') { tl('✖ ' + t('Zdvojit na') + ' ' + S.krychle.hodnota * 2, () => cvicOdpovez('dvoj'), true, 'D'); tl('🎲 ' + t('Nezdvojit, házet'), () => cvicOdpovez('nd'), true); }
        else { if (!vsechny().length && S.kroky.length) tl('✓ ' + t('Hotovo'), hotovo, true, 'H'); if (S.kroky.length) tl('↶ ' + t('Vrátit posun'), zpetKrok); }
      }
      if (!lek && !c.ukazano) tl(t('Ukázat řešení'), ukazReseni);
    }
    if (c.stav === 'ne') { tl('↶ ' + t('Zkusit znovu'), cvicZnovu, true); if (!lek && !c.ukazano) tl(t('Ukázat řešení'), ukazReseni); }
    if (lek && c.stav === 'ano') tl(t('Další krok') + ' ▶', () => krokLekce(c.i + 1), true);
    if (c.stav === 'hotovo') { if (lek) { const dl = L.LEKCE.filter(x => x.hra === hra), n = dl[dl.indexOf(c.l) + 1]; if (n) tl(t('Další lekce') + ' ▶', () => zacniLekci(n.id), true); else { const k = DATA.findIndex(u => u.hra === hra); tl(t('Zkusit úlohy') + ' ▶', () => zacniUlohu(k), true); } } else tl(t('Další úloha') + ' ▶', () => zacniUlohu(dalsiUloha()), true); }
    tl(t('Zpět k partii'), konecCviceni);
  }
  function vykresliUceni() {
    const box = $('zal-uceni'); if (box.hidden) return; box.innerHTML = ''; const c = cviceni, moje = DATA.map((u, k) => [u, k]).filter(([u]) => u.hra === hra), hot = moje.filter(([u]) => postup.ulohy[idUlohy(u)]).length;
    if (c && c.vysl) { box.append(el('h3', '', t('Srovnání možností'))); box.append(c.vysl.krychle ? tabulkaKrychle(c.vysl.krychle, c.vysl.pri) : tabulkaTahu(c.vysl, c.u.typ)); }
    box.append(el('h3', '', t('Krok za krokem')));
    for (const l of L.LEKCE.filter(x => x.hra === hra)) {
      const h = postup.lekce[l.id] || 0, b = el('button', 'tl lekce', ''); b.type = 'button'; if (c && c.l === l) b.setAttribute('aria-current', 'true');
      b.append(el('b', '', t(l.nazev)), el('span', 'pozn', c && c.l === l ? t('krok') + ' ' + (c.i + 1) + ' ' + t('z') + ' ' + l.kroky.length : h >= l.kroky.length ? '✓ ' + t('hotovo') : h ? h + ' ' + t('z') + ' ' + l.kroky.length : l.kroky.length + ' ' + t('kroků'))); b.onclick = () => zacniLekci(l.id, h < l.kroky.length ? prvniKrok(l, h) : 0); box.append(b);
    }
    box.append(el('h3', '', t('Úlohy') + ' (' + hot + ' ' + t('z') + ' ' + moje.length + ')')); const skup = new Map(); for (const [u, k] of moje) { const n = skupina(u); if (!skup.has(n)) skup.set(n, []); skup.get(n).push([u, k]); }
    let por = 0; for (const [n, v] of skup) { box.append(el('div', 'pozn', n)); const m = el('div', 'mrizka'); for (const [u, k] of v) { por++; const ho = postup.ulohy[idUlohy(u)], b = el('button', 'tl' + (ho ? ' hotova' : ''), por + (ho ? ' ✓' : '')); b.type = 'button'; b.title = zadani(u); b.setAttribute('aria-label', t('Úloha') + ' ' + por + ': ' + zadani(u) + (ho ? ' ' + t('Vyřešeno.') : '')); if (c && c.k === k && c.typ === 'uloha') b.setAttribute('aria-current', 'true'); b.onclick = () => zacniUlohu(k); m.append(b); } box.append(m); }
    box.append(el('p', 'pozn', t(hra === 'vrhcaby' ? 'Koncovky, krychle i rány jsou spočítané přesně přes všechny hody. Když je víc stejně dobrých tahů, platí všechny.' : 'Řešení našlo úplné prohledání všech tahů a obran. Uznává se každý tah, který k cíli opravdu vede.')));
  }
  const prvniKrok = (l, h) => { while (h > 0 && !l.kroky[h].s) h--; return h; };
  const skupina = u => u.hra === 'mlyn' ? (u.volby.druh ? t(NAZVY['mlyn_' + u.volby.druh]) : t(u.typ === 'bere' ? 'Mlýn: zavřít mlýn' : 'Mlýn: vyhrát')) : u.hra === 'tafl' ? t(NAZVY[u.volby.varianta]) : t({ koncovka: 'Vyvádění: nejlepší tah', krychle: 'Zdvojit, nebo ne?', prijmout: 'Přijmout, nebo odmítnout?', kryti: 'Co nejmíň ran' }[u.typ]);
  function tabulka(hlava, radky) { const tb = el('table', 'cisla'), r = tb.insertRow(); for (const x of hlava) r.append(el('th', '', x)); for (const [bunky, tr] of radky) { const q = tb.insertRow(); if (tr) q.className = tr; for (const x of bunky) q.insertCell().textContent = x; } return tb; }
  const zapisKroku = (s, kroky) => { let q = Object.assign({}, s, { p: new Int8Array(s.p) }); const v = []; for (const [z, na, d] of kroky) v.push([z, na, V.krok(q.p, s.naTahu, z, d) ? 1 : 0]); return V.zapisTahu(v).replace(/off/g, t('off')).replace(/bar/g, t('bar')); };
  function tabulkaTahu(r, typ) { const s = stavy[cviceni.od], f = x => typ === 'kryti' ? x + ' / 36' : cislo(x * 100, 1) + ' %', v = r.R.map(x => [[zapisKroku(s, x.kroky), f(x.v)], r.ja && x.k === r.ja.k ? 'ja' : '']); if (r.ja && !r.R.some(x => x.k === r.ja.k)) v.push([[zapisKroku(s, r.ja.kroky), f(r.ja.v)], 'ja']); return tabulka([t('Tah'), t(typ === 'kryti' ? 'Hodů, které vyhodí' : 'Šance na výhru')], v); }
  function tabulkaKrychle(r, pri, presne = true, cil = 0) {
    const f = x => cil ? cislo((x + 1) * 50, 1) + ' %' : bodu(x), v = [[[t('Šance na výhru'), cislo(r.v * 100, 1) + ' %']], [[t('Bez zdvojení'), f(r.nd)], !pri && !r.zdvojit ? 'ja' : ''], [[t('Zdvojit, soupeř přijme'), f(r.dt)], r.prijme && (pri || r.zdvojit) ? 'ja' : ''], [[t('Zdvojit, soupeř odmítne'), f(r.dp)], !r.prijme && (pri || r.zdvojit) ? 'ja' : '']];
    return tabulka([t('Pohled hráče, který bude házet'), t(cil ? 'utkání' : 'bodů')], v);
  }

  // ---------- rozbor partie ----------
  let roz = null, rw = null, kr = null;    // roz: { P, n, stav, prubeh, v }, kr: rozbor krychle { S, r, sim, prubeh }
  const rozPlati = () => roz && roz.P === P && roz.stav === 'hotovo' && P.udalosti.length >= roz.n && roz.udalosti.every((u, i) => P.udalosti[i] === u);
  let mapaChyb = null, mapaRoz = null; const chyby = () => { if (!rozPlati()) return null; if (mapaRoz !== roz) { mapaRoz = roz; mapaChyb = new Map(roz.v.tahu.map(q => [q.i, q])); } return mapaChyb; };
  const znacka = i => { const m = cviceni ? null : chyby(), q = m && m.get(i); return q && (roz.v.hra !== 'vrhcaby' || q.verdikt === undefined || q.verdikt >= 0) ? q.trida : 0; };
  const chybaZde = () => { if (prohlizim < 0 || cviceni) return null; const m = chyby(), q = m && m.get(prohlizim); return q && znacka(prohlizim) ? q : null; };
  function rozWorker(zprava, prubeh) {
    zrusRozbor(); return new Promise((ano, ne) => { const w = rw = new Worker('stare_deskovky/worker.js'); w.onmessage = e => { if (w !== rw) return; if (e.data.prubeh) { prubeh(e.data.prubeh); return; } zrusRozbor(); e.data.chyba ? ne(new Error(e.data.chyba)) : ano(e.data.vysledek); }; w.onerror = e => { e.preventDefault(); if (w !== rw) return; zrusRozbor(); ne(new Error(e.message || 'worker')); }; rw.postMessage(Object.assign({ id: 1, hra }, zprava)); });
  }
  function zrusRozbor() { if (rw) { rw.terminate(); rw = null; } }
  async function rozeber() {
    if (cviceni || !P.udalosti.length) return; const p = P, r = roz = { P, n: P.udalosti.length, stav: 'bezi', prubeh: 0, udalosti: P.udalosti.slice() }; if (kr) kr.prubeh = 0;
    if (P.rezim === 'pc' && !konec(posledni())) { P.radil = true; uloz(); }
    vykresliRozbor();
    try { r.v = await rozWorker({ co: 'rozbor', partie: { v: 1, hra: p.hra, volby: p.volby, start: p.start, udalosti: p.udalosti.slice(0, r.n) } }, x => { r.prubeh = x.hotovo / x.celkem; r.overuje = x.hotovo > r.n; const b = $('rozPrubeh'); if (b) { b.value = r.prubeh; $('rozText').textContent = t(r.overuje ? 'Ověřuji nejhorší tahy…' : 'Procházím tahy…'); } }); r.stav = 'hotovo'; }
    catch (e) { if (roz !== r) return; console.error(e); r.stav = 'chyba'; }
    if (roz === r) { vykresliRozbor(); vykresliZapis(); zadejKresleni(); }
  }
  const jmenoStrany = h => P.rezim === 'dva' ? t(STRANY[hra][h]) : jmeno(h);
  const ztrataText = q => { const v = roz.v; return v.hra === 'vrhcaby' ? (v.cil ? cislo(q.ztrata, 1) + ' ' + t('% utkání') : cislo(q.ztrata, 2) + ' ' + t('bodu')) : q.proc ? t({ otocil: 'z výhry prohra', zahozenaVyhra: 'zahozená jistá výhra', prohrava: 'vede k prohře' }[q.proc]) + (q.za ? ' ' + t(q.proc === 'zahozenaVyhra' ? '(byla do' : '(do') + ' ' + Math.ceil(q.za / 2) + ' ' + t(q.za < 3 ? 'tahu)' : 'tahů)') : '') : t('ztráta asi') + ' ' + cislo(q.ztrata / 100, 1) + ' ' + t('kamene'); };
  const tahText = (i, u) => { const s = stavy[i]; return hra === 'mlyn' ? M.zapisTahu(u, druhM()) : hra === 'tafl' ? T.zapisTahu(s, u) : zapisKroku(s, u.kroky || u); };
  const coUdelal = q => { const u = P.udalosti[q.i]; return q.co === 'nd' ? t('nezdvojil') : q.co === 'dvoj' ? t('zdvojil') : q.co === 'prijmi' ? t('přijal') : q.co === 'odmitni' ? t('odmítl') : tahText(q.i, u); };
  const coMel = q => q.co === 'nd' ? t('zdvojit') : q.co === 'dvoj' ? t('nezdvojovat') : q.co === 'prijmi' ? t('odmítnout') : q.co === 'odmitni' ? t('přijmout') : tahText(q.i, q.nej);
  function textChyby() { const q = chybaZde(); return q ? jmenoStrany(q.kdo) + ': ' + coUdelal(q) + ', ' + t('lepší bylo') + ' ' + coMel(q) + '. ' + ztrataText(q)[0].toUpperCase() + ztrataText(q).slice(1) + '.' : ''; }
  /* Štěstí je v tabulce na krychli 1, proto se i odečítá od výsledku přepočteného na krychli 1. */
  const vysledekVolne = v => t('Výsledek') + ' ' + bodu(v.vysledek) + ' ' + t('pro bílého') + (v.krychle > 1 ? ', ' + t('přepočteno na krychli 1') + ' ' + bodu(v.naKrychli1) : '') + '. ' + t('Po odečtení štěstí v kostkách') + ' (' + bodu(v.hraci[0].stesti - v.hraci[1].stesti) + ') ' + t('vychází') + ' ' + bodu(v.bezStesti) + '.';
  function graf(v) {
    const w = 320, h = 118, vr = v.hra === 'vrhcaby', K = vr ? v.krivka : v.krivka.map((x, i) => ({ i, v: x })), n = Math.max(1, P.udalosti.length, K.length ? K[K.length - 1].i : 1), mx = vr ? (v.cil ? 50 : Math.max(1, ...K.map(k => Math.abs(k.v)))) : 1;
    const Y = k => h / 2 - (vr ? k.v / mx : R3.prevaha(k.v, v.jiste)) * (h / 2 - 5), X0 = i => 4 + i / n * (w - 8), body = K.map(k => X0(k.i).toFixed(1) + ' ' + Y(k).toFixed(1));
    const f = el('figure', 'graf'), kde = prohlizim >= 0 ? prohlizim : n, ch = v.tahu.filter(q => q.trida >= 2 && znacka(q.i)).map(q => { let k = K[0]; for (const x of K) if (x.i <= q.i) k = x; return `<circle cx="${X0(q.i).toFixed(1)}" cy="${Y(k).toFixed(1)}" r="4" class="zn${q.trida}"/>`; }).join('');
    f.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img"><path class="plocha" d="M${X0(K[0].i)} ${h / 2}L${body.join('L')}L${X0(K[K.length - 1].i)} ${h / 2}Z"/><path class="osaG" d="M0 ${h / 2}H${w}"/><path class="cara" d="M${body.join('L')}"/><path class="ted" d="M${X0(kde)} 0V${h}"/>${ch}</svg>`;
    const sv = f.firstChild; sv.setAttribute('aria-label', t('Vývoj partie: nahoře převaha')+ ' ' + t({ mlyn: 'bílého', vrhcaby: 'bílého', tafl: 'útočníků' }[hra])); sv.addEventListener('click', e => { const b = sv.getBoundingClientRect(), i = Math.round(((e.clientX - b.left) / b.width * w - 4) / (w - 8) * n); prohlizej(Math.max(0, Math.min(n, i))); });
    const pop = el('figcaption', 'pozn', ''); pop.append(el('span', '', '▲ ' + t({ mlyn: 'převaha bílého', vrhcaby: 'převaha bílého', tafl: 'převaha útočníků' }[hra])), el('span', '', '▼ ' + t({ mlyn: 'převaha černého', vrhcaby: 'převaha černého', tafl: 'převaha obránců' }[hra]))); f.append(pop); return f;
  }
  function vykresliRozbor() {
    const box = $('zal-rozbor'); if (box.hidden) return; box.innerHTML = '';
    const tl = (x, fn, hl, kam = box) => { const b = el('button', 'tl' + (hl ? ' hlavni-tl' : ''), x); b.type = 'button'; b.onclick = fn; kam.append(b); return b; };
    if (cviceni) { box.append(el('p', 'prazdno', t('Rozbor patří k partii, ne k výuce.'))); return; }
    if (roz && roz.P === P && roz.stav === 'bezi') {
      const p = el('progress'); p.id = 'rozPrubeh'; p.max = 1; p.value = roz.prubeh; const x = el('p', 'pozn', t(roz.overuje ? 'Ověřuji nejhorší tahy…' : 'Procházím tahy…')); x.id = 'rozText'; box.append(x, p); tl(t('Zrušit'), () => { zrusRozbor(); roz = null; vykresliRozbor(); });
    } else if (rozPlati()) {
      const v = roz.v, vr = v.hra === 'vrhcaby'; box.append(graf(v));
      const J2 = vr ? (v.cil ? t('% utkání') : t('bodů')) : '', d = v.cil ? 1 : 2;
      box.append(vr ? tabulka(['', jmenoStrany(0), jmenoStrany(1)], [[[t('Chyby v tazích') + ' (' + J2 + ')', cislo(v.hraci[0].chybaTahu, d), cislo(v.hraci[1].chybaTahu, d)]], [[t('Chyby u krychle') + ' (' + J2 + ')', cislo(v.hraci[0].chybaKrychle, d), cislo(v.hraci[1].chybaKrychle, d)]], [[t('Štěstí v kostkách') + ' (' + J2 + ')', bodu(v.hraci[0].stesti), bodu(v.hraci[1].stesti)]], [[t('Nepřesností, chyb, hrubých')].concat(v.hraci.map(h => h.tridy.join(' / ')))]])
        : tabulka(['', jmenoStrany(0), jmenoStrany(1)], [[[t('Nepřesností')].concat(v.hraci.map(h => h.tridy[0]))], [[t('Chyb')].concat(v.hraci.map(h => h.tridy[1]))], [[t('Hrubých chyb')].concat(v.hraci.map(h => h.tridy[2]))], [[t('Průměrná ztráta (kamene)')].concat(v.hraci.map(h => cislo(h.prumer / 100, 2)))]]));
      if (vr && v.konec) box.append(el('p', '', v.cil ? t('Utkání vyhrál') + ' ' + jmenoStrany(v.vysledek > 0 ? 0 : 1) + '. ' + t('Po odečtení štěstí v kostkách vychází lépe') + ' ' + jmenoStrany(v.bezStesti >= 0 ? 0 : 1) + ' (' + t('o') + ' ' + cislo(Math.abs(v.bezStesti), 1) + ' %).' : vysledekVolne(v)));
      if (P.udalosti.length > roz.n) { box.append(el('p', 'pozn', t('Od rozboru se hrálo dál.'))); tl(t('Rozebrat znovu'), rozeber, true); }
      box.append(el('h3', '', t('Nejhorší tahy'))); if (!v.nejhorsi.length) box.append(el('p', 'prazdno', t('Žádná větší chyba se nenašla.')));
      const m = chyby(), R = J.zapis(P, stavy); let cis = 0, minule = 1; const cisla = new Map(); for (const r of R) { if (r.kdo < 0 || r.druh === 'konec') { minule = 1; continue; } if (r.kdo <= minule || !cis) cis++; minule = r.kdo; cisla.set(r.i, cis); }
      for (const i of v.nejhorsi) {
        const q = m.get(i), b = tl('', () => { prohlizej(i); naDesku(); }, false); b.classList.add('chyba'); if (prohlizim === i) b.setAttribute('aria-current', 'true'); const cl = cisla.get(i) || cisla.get(i + 1);
        b.append(el('b', '', (cl ? cl + '. ' : '') + jmenoStrany(q.kdo) + ' ' + coUdelal(q) + ' '), el('span', 'zn zn' + q.trida, ['', '?!', '?', '??'][q.trida]), el('div', 'pozn', ztrataText(q) + ' · ' + t('lepší') + ' ' + coMel(q) + (q.sim ? ' · ' + t('simulace') + ' ' + cislo(q.sim.rozdil, d) + ' ± ' + cislo(q.sim.chyba, d) + (q.verdikt ? '' : ', ' + t('nejisté')) : q.presne ? ' · ' + t('přesný výpočet') : '')));
      }
      const pz = vr ? t('Chyba je rozdíl proti nejlepšímu tahu podle sítě a všech 21 odpovědí soupeře, bez dalšího zdvojování. Štěstí je hodnota hodu proti průměru všech hodů. Nejhorší tahy a zdvojení se ještě dohrály 648krát náhodnými kostkami. Všechno jsou odhady.') + (v.cil ? '' : ' ' + t('Body jsou přepočtené na krychli 1, jen výsledek partie je v plné hodnotě.'))
        : t('Počítáno na') + ' ' + (v.druh === 'maly' ? t('celou hru do konce') : v.hloubka + ' ' + t('půltahů dopředu, nejhorší tahy znovu na') + ' ' + v.overeni) + '. ' + t('Ztráta v kamenech je odhad, vynucené konce jsou jisté.');
      box.append(el('p', 'pozn', pz));
    } else {
      if (roz && roz.P === P && roz.stav === 'chyba') box.append(el('p', '', t('Rozbor se nepovedl.')));
      const b = tl(t('Rozebrat partii'), rozeber, true); b.disabled = !P.udalosti.some(u => !u.t || u.t === 'tah');
      box.append(el('p', 'pozn', t('Najde nejhorší tahy obou stran a ukáže, co bylo lepší. Trvá pár vteřin, ve vrhcábech i přes minutu, a jde kdykoli zrušit.') + (P.rezim === 'pc' && !konec(posledni()) ? ' ' + t('Rozbor rozehrané partie je rada, partie se pak nezapočítá do výsledků.') : '')));
    }
    if (hra === 'vrhcaby') rozborKrychle(box, tl);
  }
  function rozborKrychle(box, tl) {
    const s = S, jde = s.faze === 'nabidka' || V.smiZdvojit(s) && !kroky.length; box.append(el('h3', '', t('Zdvojení v této pozici')));
    if (!jde) { box.append(el('p', 'pozn', t('Počítá se před hodem hráče, který smí zdvojit. V zápisu se k takové pozici dá vrátit.'))); return; }
    if (!kr || kr.S !== s) { tl(t('Spočítat zdvojení'), async () => { const k = kr = { S: s }; try { k.r = await ptej('krychle', s); } catch (e) { console.error(e); if (kr === k) { kr = null; Dialog.chyba(t('Výpočet se nepovedl.')); } return; } if (P.rezim === 'pc' && !konec(stavy[stavy.length - 1])) { P.radil = true; uloz(); } if (kr === k) vykresliRozbor(); }); return; }
    if (!kr.r) { box.append(el('p', 'pozn', t('Počítám…'))); return; }
    const r = kr.r, cil = s.volby.cil, h = s.naTahu, f = x => cil ? cislo((x + 1) * 50, 1) + ' %' : bodu(x);
    box.append(el('p', '', jmenoStrany(h) + ': ' + t(r.zdvojit ? 'zdvojit' : r.moc ? 'nezdvojovat, hrát na gammon' : 'nezdvojovat') + '. ' + jmenoStrany(1 - h) + ': ' + t(r.prijme ? 'zdvojení přijmout' : 'zdvojení odmítnout') + '.')); box.append(tabulkaKrychle(r, false, r.presne, cil));
    if (!r.presne) box.append(el('p', 'pozn', t('Soupeř má přijmout, když má šanci aspoň') + ' ' + cislo(r.prijeti * 100) + ' %, ' + t('tady má') + ' ' + cislo((1 - r.v) * 100) + ' %.'));
    if (kr.sim) { const q = kr.sim; box.append(tabulka([t('Simulace, partií') + ' ' + q.nd.n, t('průměr'), '±'], [[[t('Bez zdvojení'), f(q.nd.prumer), cil ? cislo(q.nd.chyba * 50, 1) : cislo(q.nd.chyba, 2)]], [[t('Zdvojit, soupeř přijme'), f(q.dt.prumer), cil ? cislo(q.dt.chyba * 50, 1) : cislo(q.dt.chyba, 2)]]])); }
    if (kr.prubeh) { const p = el('progress'); p.id = 'krPrubeh'; p.max = 1; p.value = kr.prubeh; box.append(p); tl(t('Zrušit'), () => { zrusRozbor(); kr.prubeh = 0; vykresliRozbor(); }); }
    else if (!r.presne && (!kr.sim || kr.sim.nd.n < 1296)) tl(t('Ověřit simulací'), async () => { const k = kr; if (roz && roz.stav === 'bezi') roz = null; k.prubeh = .001; vykresliRozbor(); try { k.sim = await rozWorker({ co: 'simulace', stav: Object.assign({}, s, { faze: 'hod' }) }, x => { k.prubeh = x.hotovo / x.celkem; const b = $('krPrubeh'); if (b) b.value = k.prubeh; }); } catch (e) { console.error(e); } k.prubeh = 0; if (kr === k) vykresliRozbor(); });
    box.append(el('p', 'pozn', r.presne ? t('Malá koncovka, spočítáno přesně přes všechny hody i další zdvojení.') : t('Odhad podle Janowského vzorců a naučené sítě. Při zkoušce na 24 pozicích s bojem se se simulací shodl v 15 případech u zdvojení a ve 22 u přijetí. Simulace dohrává partii náhodnými kostkami, ± je směrodatná chyba.')));
  }

  // ---------- malé obrázky v pravidlech ----------
  function obrazky() {
    const kam = (x, y, r, h, pad) => `<g${pad ? ' opacity=".45"' : ''}><circle cx="${x}" cy="${y}" r="${r}" fill="${h === 'C' || h === 'U' ? '#2b2022' : '#efe2c2'}" stroke="${h === 'C' || h === 'U' ? '#cdbfa6' : '#4b3a1e'}" stroke-width="1.2"/>${h === 'K' ? `<circle cx="${x}" cy="${y}" r="${r * .62}" fill="none" stroke="#b8402e" stroke-width="2.4"/>` : ''}</g>${pad ? `<path d="M${x - r * .7} ${y - r * .7}l${r * 1.4} ${r * 1.4}m0 ${-r * 1.4}l${-r * 1.4} ${r * 1.4}" stroke="#e0452f" stroke-width="3" stroke-linecap="round"/>` : ''}`;
    document.querySelectorAll('[data-mriz]').forEach(f => {
      const R = f.dataset.mriz.split('/'), w = R[0].length, h = R.length, q = 24, zv = (f.dataset.pole || '').split(' '); let s = '';
      R.forEach((r, y) => [...r].forEach((z, x) => { const sp = z === 'X' || zv.includes(x + ',' + y); s += `<rect x="${x * q}" y="${y * q}" width="${q}" height="${q}" fill="${sp ? '#a5584a' : (x + y) % 2 ? '#7f878a' : '#8b9396'}" stroke="#3a4144"/>`; if (/[UOKuok]/.test(z)) s += kam(x * q + 12, y * q + 12, 8.6, z.toUpperCase(), z !== z.toUpperCase()); }));
      f.insertAdjacentHTML('afterbegin', `<svg viewBox="-1 -1 ${w * q + 2} ${h * q + 2}" aria-hidden="true">${s}</svg>`);
    });
    document.querySelectorAll('[data-mlyn]').forEach(f => {
      const W = M.VARIANTY[f.dataset.druh || 'klasik'], kraj = 500 - Math.min(...W.JMENA.map((_, i) => D.mlynBod(i, W.id)[0])), b = n => D.mlynBod(W.JMENA.indexOf(n), W.id).map(x => (x - 500) / kraj * (W.rada ? 45 : 52) + 62); let s = '<rect width="124" height="124" rx="6" fill="#a97a4c"/>';
      for (const m of W.MLYNY) s += `<path d="M${b(W.JMENA[m[0]])}L${b(W.JMENA[m[2]])}" stroke="#2a150b" stroke-width="${W.rada && m[1] === 8 && !(m[0] & 1) ? .7 : 2}"/>`; if (W.n === 16) for (const i of [1, 3, 5, 7]) s += `<path d="M${b(W.JMENA[i])}L${b(W.JMENA[8 + i])}" stroke="#2a150b" stroke-width="2"/>`;
      for (const c of f.dataset.mlyn.split(' ')) { const [k, v] = c.split(':'); if (k === '>') { const [p, z] = v.split('-').map(b); const sm = Math.sign(z[1] - p[1]) || 1; s += `<path d="M${p[0]} ${p[1] + (W.rada ? 14 : 11) * sm}L${z[0]} ${z[1] - 3 * sm}m-4 ${-7 * sm}l4 ${7 * sm}l4 ${-7 * sm}" fill="none" stroke="#1c6fd0" stroke-width="3" stroke-linecap="round"/>`; } else for (const n of v.split(',')) s += kam(...b(n), W.rada ? 12 : 7.4, k); }
      f.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 124 124" aria-hidden="true">${s}</svg>`);
    });
  }

  addEventListener('resize', () => { if (P) velikost(); });
  if (window.ResizeObserver) { let w = 0; new ResizeObserver(() => requestAnimationFrame(() => { const n = $('stul').clientWidth + 'x' + $('stul').clientHeight; if (n !== w) { w = n; if (P) velikost(); } })).observe($('stul')); }
  obrazky(); prepni(hra);
  window.STARE_UI = { get kurzor() { return kurzor; }, set kurzor(v) { kurzor = v; }, get cviceni() { return cviceni; }, get rozbor() { return roz; }, get postup() { return postup; }, zacniUlohu, zacniLekci, get P() { return P; }, get S() { return S; }, get stavy() { return stavy; }, get zanepr() { return !!(bezi || premysli); }, get cile() { return cile; }, get kamen() { return kamen; }, get prohlizim() { return prohlizim; }, mista, vrhKamen, nast, mer: () => mer / dpr, textZapisu, vsechny, udalost };
})();
