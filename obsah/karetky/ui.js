/* Tkaní na karetkách – stránka: kreslení, pohledy, projekty, výstupy.
   localStorage: 'webapp_karetky' (rozpracovaný vzor), 'webapp_karetky_projekty' (moje), 'webapp_karetky_gui' (zobrazení), 'webapp_karetky_tkani' (kde kdo skončil, podle id).
   Pás z dílů, vyrovnání zkrutu, obrázek, sdílení a režim u stavu jsou v profi.js, který se napojuje přes window.KARETKY_UI. */
(function () {
  'use strict';
  const K = window.KARETKY, VZ = window.KARETKY_VZORY, L = window.KARETKY_LATKA, V = window.KARETKY_VYSTUP, PA = window.KARETKY_PAS, P = window.PAPIR, $ = id => document.getElementById(id), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (s, p) => (window.I18N ? I18N.t(s, p) : typeof s === 'object' ? t(s.other, p) : p ? s.replace(/\{([\p{L}\d]+)\}/gu, (_, j) => p[j]) : s), cis = V.cis;
  const KLIC = 'webapp_karetky', KMOJE = 'webapp_karetky_projekty', KGUI = 'webapp_karetky_gui', KTK = 'webapp_karetky_tkani';
  /** Uložená data; cizí nebo poškozený obsah (jiný typ, než se čeká) se bere, jako by tam nebyl. */
  const cti = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' && Array.isArray(v) === Array.isArray(d) ? v : d; } catch (e) { return d; } };
  const ctiMoje = () => cti(KMOJE, []).filter(x => x && typeof x === 'object' && x.id && x.data);
  const plno = {};   // hlásí se jednou pro každý klíč, ne při každé úpravě
  const pis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); plno[k] = false; } catch (e) { if (!plno[k]) Dialog.chyba(t('Úložiště prohlížeče je plné. Uložte vzor do souboru.')); plno[k] = true; } };

  const GUI0 = { pohled: 'navrh', zal: 'kontrola', bk: 0, vidi: innerWidth < 600 ? { plan: false, lic: true, rub: false } : { plan: true, lic: true, rub: true }, opak: 0, vel: 13, styl: 'smer', karetka: { velikost: 60, dira: 6, okraj: 8, zaobleni: 6, navleceni: true, prazdne: 0, format: 'A4' } };
  /** Zobrazení z úložiště: co nemá správný typ nebo rozsah, dostane výchozí hodnotu. */
  function srovnejGui(g) {
    const doplnit = (z, x) => { for (const k in z) if (typeof x[k] !== typeof z[k] || !x[k] && typeof z[k] === 'object' || typeof z[k] === 'number' && !isFinite(x[k])) x[k] = K.kopie(z[k]); else if (typeof z[k] === 'object') doplnit(z[k], x[k]); return x; }, jedno = (k, V1) => { if (!V1.includes(g[k])) g[k] = GUI0[k]; };
    doplnit(GUI0, g); jedno('pohled', ['navrh', 'latka', 'tkat', 'karetky']); jedno('zal', ['kontrola', 'navod', 'material', 'pas']); jedno('styl', ['smer', 'pretoceni']); jedno('opak', [0, 1, 2, 3, 6]); g.vel = K.cl(g.vel, 4, 30); g.bk = g.bk ? K.cl(Math.round(g.bk), 8, 44) : 0; if (!['plan', 'lic', 'rub'].some(k => g.vidi[k])) g.vidi = K.kopie(GUI0.vidi);
    for (const k of ['obrazek', 'stav']) if (!g[k] || typeof g[k] !== 'object') delete g[k]; return g;
  }
  const gui = srovnejGui(cti(KGUI, {}));
  let pr = null, sim = null, hist = [], hpos = -1, barva = 0, nastroj = 'barva', kur = { r: 0, c: 0 };   // kurzor: řádek opakování a karetka (od 0)
  let tkani = cti(KTK, {});
  let slozeny = null; const cely = () => slozeny || (slozeny = PA.slozPas(pr));   // co se opravdu utká: celý pás z dílů, bez dílů přímo vzor
  let doplnky = {};   // funkce z profi.js: vse, tkani
  const jeMotiv = () => pr.rezim !== 'volny', kR = () => pr.otac.length, kK = () => pr.karty.length;
  const pomer = () => K.cl(10 / pr.mat.utku / pr.mat.karta, 0.45, 3);   // výška řádku : šířka karetky podle skutečných rozměrů

  /* ---------- změny a historie ---------- */
  function zapamatuj() { const s = JSON.stringify(pr); if (hist[hpos] === s) return false; hist = hist.slice(Math.max(0, hpos - 80), hpos + 1); hist.push(s); hpos = hist.length - 1; return true; }
  let vMoje = false; const MOJE_MAX = 150;   // je už rozdělaný vzor mezi mými tkanicemi?
  function uloz() {
    pis(KLIC, pr); const M = ctiMoje().filter(x => x.id !== pr.id); M.unshift({ id: pr.id, nazev: pr.nazev, cas: Date.now(), data: pr }); vMoje = true;
    if (M.length > MOJE_MAX) Dialog.info(t('Moje tkanice drží nejvýš {n} vzorů, nejstarší „{j}“ z nich vypadl.', { n: MOJE_MAX, j: M[MOJE_MAX].nazev })); pis(KMOJE, M.slice(0, MOJE_MAX));
  }
  function hotovo(o = {}) { pr = K.oprav(pr); if (zapamatuj() && !o.neukladat) uloz(); vse(); }
  function vrat(d) { if (!hist[hpos + d]) return; hpos += d; pr = JSON.parse(hist[hpos]); uloz(); vse(); }
  /** o.lehce = vzor z knihovny: pamatuje se jako rozdělaný, mezi moje tkanice jde až s první úpravou nebo utkaným řádkem (prohlížení knihovny by jinak vytlačilo vlastní práci). */
  function nacti(x, o = {}) { pr = K.oprav(x); vMoje = false; hist = []; hpos = -1; kur = { r: 0, c: Math.min(2, pr.karty.length - 1) }; barva = Math.min(barva, pr.paleta.length - 1); gui.bk = 0; zapamatuj(); if (o.lehce) pis(KLIC, pr); else if (!o.neukladat) uloz(); vse(); dolu(); }
  const ulozGui = () => pis(KGUI, gui);
  /** U motivu: posun vzorových karetek kvůli krajům. */
  const okr = () => (jeMotiv() ? pr.motiv.leva.length : 0), sirkaM = () => pr.motiv.b[0].length;

  /* ---------- návrhové plátno ---------- */
  const dpr = () => Math.min(3, window.devicePixelRatio || 1);
  let M = { bk: 16, hr: 22, opak: 1, osa: 30, bn: 18, dno: 0 };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
  function rozmery() {
    const W = kK(), vid = ['plan', 'lic', 'rub'].filter(k => gui.vidi[k]).length || 1, sir = $('plocha').clientWidth - 24 - (vid - 1) * 18;
    const uz = innerWidth <= 700, vejde = Math.floor((uz ? sir - 34 : sir / vid - 34) / W), bk = gui.bk || K.cl(vejde, uz ? 15 : 11, 26), hr = Math.max(8, Math.round(bk * pomer())), vys = Math.max(260, $('plocha').clientHeight - 46), bn = K.cl(bk, 15, 22), dno = 20 + pr.n * bn + 22;
    const opak = gui.opak || K.cl(Math.floor((vys - dno) / (kR() * hr)), 1, 12);
    M = { bk, hr, opak: Math.min(opak, Math.max(1, Math.floor(900 / kR()))), osa: 30, bn, dno };
  }
  function pripravPlatno(c, w, h) { const d = dpr(); c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.width = w + 'px'; c.style.height = h + 'px'; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return g; }
  function kresliDesky() {
    rozmery(); sim = K.tkej(pr, M.opak); const W = kK(), R = sim.R, w = M.osa + W * M.bk + 6, hT = R * M.hr, h = hT + M.dno, C = { t: css('--text'), m: css('--text-muted'), f: css('--text-faint'), b: css('--border'), bs: css('--border-strong'), a: css('--accent'), i: css('--bg-input'), z: css('--bg-hover') };
    const kar = pr.pas && pr.rezim === 'kepr' ? cely().karty : pr.karty;   // u kepru závisí začátek navlečení na celém pásu
    const kazdy = M.hr >= 14 ? 1 : M.hr >= 9 ? 2 : 4;
    for (const k of ['plan', 'lic', 'rub']) {
      document.querySelector(`[data-deska="${k}"]`).hidden = !gui.vidi[k]; if (!gui.vidi[k]) continue;
      const c = $({ plan: 'cPlan', lic: 'cLic', rub: 'cRub' }[k]), g = pripravPlatno(c, w, h), sl = i => M.osa + (k === 'rub' ? W - 1 - i : i) * M.bk;
      g.font = '10px system-ui,sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let r = 0; r < R; r++) { const q = r % kR() + 1; if (q % kazdy && q !== 1) continue; g.fillStyle = r < kR() ? C.m : C.f; g.fillText(String(q), M.osa - 5, hT - (r + 0.5) * M.hr); }
      if (k === 'plan') kresliPlan(g, C, hT, R); else { const d = dpr(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); L.kresli(g, pr, sim, { strana: k, x: M.osa * d, y: 0, bk: M.bk * d, hr: M.hr * d }); g.restore(); }
      // hranice opakování a kurzor
      g.strokeStyle = C.a; g.lineWidth = 1; for (let o = 1; o < M.opak; o++) { const y = Math.round(hT - o * kR() * M.hr) + 0.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(M.osa - 26, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]); }
      g.lineWidth = 2; g.strokeStyle = C.a; if (kur.r < R) { g.strokeRect(sl(kur.c) + 1, hT - (kur.r + 1) * M.hr + 1, M.bk - 2, M.hr - 2); }
      // čísla karetek
      g.textAlign = 'center'; g.fillStyle = C.m; g.font = `${M.bk < 14 ? 9 : 10}px system-ui,sans-serif`;
      for (let i = 0; i < W; i++) { if (M.bk < 14 && (i + 1) % 5 && i && i !== kur.c) continue; g.fillStyle = i === kur.c ? C.a : C.m; g.fillText(String(i + 1), sl(i) + M.bk / 2, hT + 11); }
      if (k === 'lic') { const y0 = hT + 20; for (let q = 0; q < pr.n; q++) { const hh = pr.n - 1 - q; g.fillStyle = C.t; g.font = '600 11px system-ui,sans-serif'; g.fillText(K.PISMENA[hh], M.osa - 12, y0 + (q + 0.5) * M.bn); for (let i = 0; i < W; i++) { const v = kar[i].d[hh], x = sl(i); g.fillStyle = v < 0 ? C.i : pr.paleta[v].b; g.fillRect(x, y0 + q * M.bn, M.bk, M.bn); g.strokeStyle = C.bs; g.lineWidth = 1; g.strokeRect(x + 0.5, y0 + q * M.bn + 0.5, M.bk, M.bn); if (v < 0) { g.fillStyle = C.f; g.fillText('×', x + M.bk / 2, y0 + (q + 0.5) * M.bn); } } }
        for (let i = 0; i < W; i++) { g.fillStyle = C.t; g.fillText(pr.karty[i].s, sl(i) + M.bk / 2, y0 + pr.n * M.bn + 11); } }
    }
  }
  function kresliPlan(g, C, hT, R) {
    for (let r = 0; r < R; r++) for (let c = 0; c < kK(); c++) {
      const z = pr.otac[r % kR()][c], x = M.osa + c * M.bk, y = hT - (r + 1) * M.hr; g.fillStyle = z === 'B' ? C.bs : C.i; g.fillRect(x, y, M.bk, M.hr); g.strokeStyle = C.b; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, M.bk, M.hr);
      if (z === '.') { g.fillStyle = C.f; g.fillRect(x + M.bk * 0.3, y + M.hr / 2 - 1, M.bk * 0.4, 2); continue; }
      const b = K.barvaNiti(pr, c, sim.lic[r][c]), s = K.sklon(pr.karty[c].s, z), a = s === '/' ? 1 : -1, X = x + M.bk / 2, Y = y + M.hr / 2, dx = M.bk * 0.2 * a, dy = M.hr * 0.36;
      g.lineCap = 'round'; g.beginPath(); g.moveTo(X - dx, Y + dy); g.lineTo(X + dx, Y - dy); g.strokeStyle = C.m; g.lineWidth = Math.max(3.4, M.bk * 0.3 + 1.6); g.stroke(); g.strokeStyle = b == null ? C.i : pr.paleta[b].b; g.lineWidth = Math.max(2, M.bk * 0.3); g.stroke(); g.lineCap = 'butt';
    }
  }
  let ram = 0; const kresliBrzy = () => { if (!ram) ram = requestAnimationFrame(() => { ram = 0; kresli(); }); };
  function kresli() { if (!pr) return; if (gui.pohled === 'navrh') kresliDesky(); else if (gui.pohled === 'latka') kresliLatku(); else if (gui.pohled === 'tkat') vypisTkani(); else vypisListy(); }
  function dolu() { requestAnimationFrame(() => { const p = $('plocha'); p.scrollTop = p.scrollHeight; }); }

  /* ---------- myš, prst, klávesnice na plátně ---------- */
  function kde(cv, e) { // → {r, c} řádek pásu a karetka | {h, c} dírka | {sz, c} | {cislo, c}
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left - M.osa, y = e.clientY - b.top, W = kK(), hT = sim.R * M.hr; let c = Math.floor(x / M.bk); if (c < 0 || c >= W) return null; if (cv === $('cRub')) c = W - 1 - c;
    if (y < hT) return { r: sim.R - 1 - Math.floor(y / M.hr), c }; const d = y - hT - 20; if (d < 0) return { cislo: true, c }; if (cv !== $('cLic')) return { cislo: true, c };
    const h = Math.floor(d / M.bn); return h < pr.n ? { h: pr.n - 1 - h, c } : { sz: true, c };
  }
  const nahrad = (s, i, z) => s.slice(0, i) + z + s.slice(i + 1);
  /** Jedna změna pole; tah = rozdělané tažení (drží hodnotu z prvního pole). Vrací, zda se něco změnilo. */
  function zmen(cil, plocha, tah) {
    const c = cil.c, l = okr();
    if (cil.sz) { if (tah.byl) return false; if (jeMotiv() && c >= l && c < l + sirkaM()) { info('Navlečení vzorových karetek určuje technika vlevo.'); return false; } const k = c < l ? pr.motiv && pr.motiv.leva[c] : jeMotiv() ? pr.motiv.prava[c - l - sirkaM()] : null, cl = k || pr.karty[c]; cl.s = cl.s === 'S' ? 'Z' : 'S'; return true; }
    if (cil.cislo) return false;
    if (cil.h != null) return obarvi(c, cil.h);
    const r = cil.r % kR();
    if (jeMotiv()) {
      if (c < l || c >= l + sirkaM()) { if (plocha === 'plan') { info('Kraje se otáčejí samy podle nastavení vlevo.'); return false; } const h = sim[plocha === 'rub' ? 'rub' : 'lic'][cil.r][c]; return obarvi(c, h); }
      const m = c - l, z = K.zacatekDvojice(pr, r, m), b = pr.motiv.b; if (tah.v == null) tah.v = K.lozisko(pr)[r][m] === '1' ? '0' : '1';
      let zm = false; for (const q of [z, (z + 1) % b.length]) if (b[q][m] !== tah.v) { b[q] = nahrad(b[q], m, tah.v); zm = true; } return zm;
    }
    if (plocha === 'plan' && nastroj === 'barva' || nastroj === 'smer') { if (tah.v == null) tah.v = pr.otac[r][c] === 'F' ? 'B' : 'F'; if (pr.otac[r][c] === tah.v) return false; pr.otac[r] = nahrad(pr.otac[r], c, tah.v); return true; }
    if (nastroj === 'stat') { if (tah.v == null) tah.v = pr.otac[r][c] === '.' ? 'F' : '.'; if (pr.otac[r][c] === tah.v) return false; pr.otac[r] = nahrad(pr.otac[r], c, tah.v); return true; }
    const h = sim[plocha === 'rub' ? 'rub' : 'lic'][cil.r][c]; if (h == null) { info('Karetka v tomhle řádku stojí, po povrchu žádná nit nepřechází.'); return false; } return obarvi(c, h);
  }
  function obarvi(c, h) {
    const l = okr(); if (jeMotiv()) { const W = sirkaM(); if (c >= l && c < l + W) { info('Barvy vzorových karetek změníte vlevo u příze: Vzor a Podklad.'); return false; } if (barva < 0) return false; const k = c < l ? pr.motiv.leva[c] : pr.motiv.prava[c - l - W]; if (k.d.every(x => x === barva)) return false; k.d = k.d.map(() => barva); return true; }
    if (pr.karty[c].d[h] === barva) return false; pr.karty[c].d[h] = barva; return true;
  }
  let posledni = 0; function info(s) { if (Date.now() - posledni < 1500) return; posledni = Date.now(); Dialog.info(t(s)); }
  let tah = null;
  for (const [id, pl] of [['cPlan', 'plan'], ['cLic', 'lic'], ['cRub', 'rub']]) {
    const cv = $(id);
    cv.addEventListener('pointerdown', e => { if (e.button) return; zavriNabidky(); const q = kde(cv, e); if (!q) return; tah = { pl, cv, dotyk: e.pointerType === 'touch', q, x: e.clientX, y: e.clientY, h: {} }; if (tah.dotyk) return; cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } krokTahu(q); });
    cv.addEventListener('pointermove', e => { if (!tah || tah.dotyk || tah.cv !== cv) return; const q = kde(cv, e); if (q && q.r != null && tah.q.r != null || q && q.h != null && tah.q.h != null) krokTahu(q); });
    cv.addEventListener('pointerup', e => { if (!tah || tah.cv !== cv) return; if (tah.dotyk && Math.hypot(e.clientX - tah.x, e.clientY - tah.y) < 10) krokTahu(tah.q); const z = tah.zm; tah = null; if (z) hotovo(); else vypisKaretku(); });
    cv.addEventListener('pointercancel', () => { const z = tah && tah.zm; tah = null; if (z) hotovo(); });
    if (pl !== 'rub') cv.addEventListener('keydown', e => {
      const s = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (s) { e.preventDefault(); kur.r = K.mod(kur.r + s[0], kR()); kur.c = K.mod(kur.c + s[1], kK()); kresli(); vypisKaretku(); vypisRadu(); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (zmen({ r: kur.r, c: kur.c }, pl, {})) hotovo(); }
    });
  }
  function krokTahu(q) {
    const kl = JSON.stringify(q); if (tah.posl === kl) return; tah.posl = kl; kur.c = q.c; if (q.r != null) kur.r = q.r % kR();
    if (zmen(q, tah.pl, tah.h)) { tah.zm = true; if (jeMotiv()) Object.assign(pr, K.zMotivu(pr)); } tah.h.byl = true; kresliBrzy();
  }

  /* ---------- pohled Tkanina ---------- */
  function kresliLatku() {
    const celek = !!pr.pas && gui.celek !== false; $('latka').hidden = celek; $('latkaCelek').hidden = !celek; if (celek) return kresliCelek();
    const d = dpr(), bk = gui.vel, hr = bk * pomer(), sir = Math.max(600, $('latka').clientWidth - 30), o = Math.max(1, Math.min(Math.ceil(Math.max(sir, kR() * hr) / (kR() * hr)), Math.floor(9000 / (kR() * hr * d)) || 1)), s = K.tkej(pr, o), po = Math.min(s.R, Math.floor(16000 / hr / d));
    for (const [id, st] of [['lLic', 'lic'], ['lRub', 'rub']]) { const w = po * hr, h = L.sirka(pr, bk, true), g = pripravPlatno($(id), w, h); g.setTransform(1, 0, 0, 1, 0, 0); L.lezato(g, pr, s, { strana: st, x: 0, y: 0, bk: bk * d, hr: hr * d, od: 0, po, pomerne: true }); }
  }
  /** Celý pás zalomený do řad pod sebe, u každé rozsah řádků a názvy dílů, které v ní začínají. */
  function kresliCelek() {
    const c = cely(), s = K.tkej(c), d = dpr(), bk = gui.vel, hr = bk * pomer(), sir = Math.max(200, $('latkaCelek').clientWidth - 30), na = Math.max(4, Math.floor(sir / hr)), h = L.sirka(c, bk, true), vejde = Math.max(1, Math.floor(5e7 / (na * hr * h * d * d))), rad = Math.ceil(s.R / na), E = $('latkaCelek'); E.innerHTML = '';
    for (let i = 0; i < Math.min(rad, vejde); i++) {
      const od = i * na, po = Math.min(s.R, od + na), e = document.createElement('div'); e.className = 'pas'; const jm = V.slucUseky(c.useky).filter(q => q.u.druh === 'dil' && q.od > od && q.od <= po).map(q => V.nazevUseku(Object.assign({}, q.u, { z: 1 }), t) + (q.kolik > 1 ? ` × ${q.kolik}` : ''));
      e.innerHTML = `<h3><b>${od + 1}–${po}</b> <span data-i18n="ne">${esc(jm.join(' · '))}</span></h3><canvas data-i18n="ne"></canvas>`; E.append(e); const g = pripravPlatno(e.querySelector('canvas'), (po - od) * hr, h); g.setTransform(1, 0, 0, 1, 0, 0); L.lezato(g, c, s, { x: 0, y: 0, bk: bk * d, hr: hr * d, od, po, pomerne: true });
    }
    if (rad > vejde) { const p = document.createElement('p'); p.className = 'pozn'; p.textContent = t('Zobrazeno je prvních {a} z {b} řádků. Menší velikost ukáže víc.', { a: Math.min(s.R, vejde * na), b: s.R }); E.append(p); }
  }
  /** Obrázek pásu pro export a tisk (bílé okraje, líc i rub). */
  function obrazek(strana, radku, bk) { const q = cely(), hr = bk * pomer(), s = K.tkej(q, Math.ceil(radku / q.otac.length)), c = L.platno(radku * hr, L.sirka(q, bk, true)), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); L.lezato(g, q, s, { strana, x: 0, y: 0, bk, hr, od: 0, po: radku, pomerne: true }); return c; }

  /* ---------- panely ---------- */
  const vz = (v, dal = '') => `<button class="vz${v < 0 ? ' nic' : ''}" style="${v < 0 ? '' : `background:${pr.paleta[v].b};color:${V.tmava(pr.paleta[v].b) ? '#fff' : '#111'}`}" ${dal}>${v < 0 ? '×' : v + 1}</button>`;
  const nazB = i => V.nazevBarvy(pr, i, t);
  function vypisBarvy() {
    $('barvy').innerHTML = pr.paleta.map((p, i) => vz(i, `data-barva="${i}" aria-pressed="${i === barva}" title="${esc(nazB(i))}" aria-label="${esc(nazB(i))}"`)).join('') + (jeMotiv() ? '' : vz(-1, `data-barva="-1" aria-pressed="${barva === -1}" title="${esc(t('Prázdná dírka'))}" aria-label="${esc(t('Prázdná dírka'))}"`));
    const b = Math.max(0, barva); $('bHex').value = pr.paleta[b].b; $('bJmeno').value = pr.paleta[b].j; $('bHex').disabled = $('bJmeno').disabled = $('bSila').disabled = $('bMetraz').disabled = barva < 0; $('bSila').value = K.sila(pr, b); $('bMetraz').value = pr.paleta[b].metraz || ''; $('bMetraz').placeholder = String(Math.round(K.metraz(pr, b, pr.mat.metraz)));
    const O = pr.paleta.map((p, i) => `<option value="${i}">${esc(nazB(i))}</option>`).join(''); for (const [id, v] of [['fUtek', pr.utek], ['mC1', jeMotiv() ? pr.motiv.c1 : 0], ['mC0', jeMotiv() ? pr.motiv.c0 : 1]]) { $(id).innerHTML = O; $(id).value = v; }
  }
  function vypisKaretku() {
    kur.c = Math.min(kur.c, kK() - 1); kur.r = Math.min(kur.r, kR() - 1); if (jeMotiv()) return; const k = pr.karty[kur.c]; $('cisloK').textContent = kur.c + 1; $('kCislo').value = kur.c + 1; $('kCislo').max = kK(); $('kSZ').value = k.s;
    $('dirky').innerHTML = k.d.map((v, i) => `<div><label>${K.PISMENA[i]}</label>${vz(v, `data-dirka="${i}" title="${esc(t('Dát sem vybranou barvu'))}" aria-label="${esc(K.PISMENA[i] + ': ' + (v < 0 ? t('Prázdná dírka') : nazB(v)))}"`)}</div>`).join('');
  }
  function vypisRadu() { const z = pr.otac[kur.r] && pr.otac[kur.r][kur.c], s = z === 'F' ? t('vpřed') : z === 'B' ? t('vzad') : t('stojí'); $('rada').textContent = t('Řádek {r}, karetka {k}: {s}', { r: kur.r + 1, k: kur.c + 1, s }); }
  const nalez = (dr, h) => `<div class="nalez ${dr}">${h}</div>`;
  function vypisKontrolu() {
    const c = cely(), pas = !!c.useky, m = K.material(c), z = K.zkrut(c, m.radku, pr.mat.mez), f = K.nejdelsi(c, pas ? 1 : 3), o = K.opakovani(pr), pv = K.prevaha(c), H = [], po = Math.max(...z.poOpakovani.map(Math.abs));
    H.push(`<div class="kpi"><div><b>${kK()} × ${pr.n}</b><span>${t('karetek a dírek')}</span></div><div><b>${m.niti}</b><span>${t('nití osnovy')}</span></div><div><b>${cis(m.sirka)} mm</b><span>${t('šířka pásu')}</span></div><div><b>${cis(m.delkaOpakovani)} cm</b><span>${t(pas ? 'celý pás' : 'jedno opakování')}</span></div></div>`);
    if (pas) H.push(nalez(c.uriznuto ? 'var' : '', c.uriznuto ? t('Pás je delší než {n} řádků, konec se nevešel.', { n: K.MEZ.pas }) : t('Kontroluje se celý pás, {n} řádků.', { n: m.radku })));
    else H.push(o === 1 ? nalez('ok', t('Po každém opakování jsou všechny karetky zpátky v poloze A.')) : nalez('var', o ? t('Vzor se přesně opakuje až po {n} opakováních plánu ({r} řádků). Náhled s tím počítá.', { n: o, r: o * kR() }) : ''));
    if (z.kdy == null) H.push(nalez('ok', t({ one: 'Zkrut osnovy zůstane do {n} otáčky, tkanice jde utkat bez rozkrucování.', other: 'Zkrut osnovy zůstane do {n} otáček, tkanice jde utkat bez rozkrucování.' }, { n: z.max })));
    else H.push(nalez('var', t('Na řádku {r} (asi {d} cm) dosáhne zkrut volné osnovy {n} otáček u karetek {k}.', { r: z.kdy, d: cis(z.kdy / pr.mat.utku), n: pr.mat.mez, k: K.psatRozsahy(z.karty) }) + ' ' + t(jeMotiv() ? 'Tam osnovu rozkruťte, nebo zkrut vyrovnejte předem. Pouhé obrácení směru by obrázek pokazilo.' : 'Tam osnovu rozkruťte, nebo otočte směr; vzor se od toho místa zrcadlí a sklon stehů obrátí.') + (jeMotiv() || !po ? '' : `<div class="tlacitka"><button class="tl" data-prikaz="zrcadlo">⇅ ${esc(t('Přidat zrcadlovou půlku'))}</button></div>`) + (pas ? '' : `<div class="tlacitka"><button class="tl" data-prikaz="vyrovnat">⚖️ ${esc(t('Vyrovnat zkrut…'))}</button></div>`)));
    if (pas) { if (po) H.push(nalez('', t('Otáčky, které v osnově zůstanou na konci pásu: až {n}.', { n: po }))); } else H.push(po ? nalez('', t('Otáčky, které v osnově zůstanou po jednom opakování: až {n}.', { n: po })) : nalez('ok', t('Vpřed a vzad se během opakování vyrovná u všech karetek.')));
    const d = Math.max(f.lic, f.rub); H.push(d <= 3 ? nalez('ok', t('Nejdelší volná nit jde přes {n} útky. To je pevné.', { n: d })) : nalez('var', t({ few: 'Volná nit jde až přes {n} útky (karetka {k}). Dlouhé nitě se zachytávají, zvažte jiné místo obratu.', other: 'Volná nit jde až přes {n} útků (karetka {k}). Dlouhé nitě se zachytávají, zvažte jiné místo obratu.' }, { n: d, k: f.kde ? f.kde.c + 1 : 1 })));
    if (Math.abs(pv) > 0.5 && kK() > 3) H.push(nalez('var', t('{p} % stehů se kloní na jednu stranu, hotový pás se může kroutit. Pomůže střídat S a Z nebo navléct půlky proti sobě.', { p: Math.round((1 + Math.abs(pv)) * 50) })));
    $('zKontrola').innerHTML = H.join('');
  }
  function radkyNavodu(N, Z, ted) { return Z.map(z => { const j = ted && ted >= z.od && ted <= z.do, h = ted && z.do < ted; return `<li class="${j ? 'ted' : h ? 'hotovo' : ''}"><b>${z.od === z.do ? z.od : z.od + '–' + z.do}</b><span>${h ? '✓ ' : ''}${esc(z.text)}</span></li>`; }).join(''); }
  const vetaPrvni = N => (N.prvni && N.prvni.length ? t('Před 1. řádkem přetočit kolem svislé osy karetky {k}.', { k: K.psatRozsahy(N.prvni) }) : N.styl === 'pretoceni' ? t('Přetočit = otočit karetku o půl kruhu kolem svislé osy, S se změní na Z.') : '');
  const vetaNavrat = N => (N.navrat && N.navrat.length ? t('Před dalším opakováním přetočit karetky {k}.', { k: K.psatRozsahy(N.navrat) }) : '');
  /** Seznam řádků návodu; u složeného pásu po dílech s nadpisy. */
  const seznam = (N, ted) => { const c = cely(); return !c.useky ? radkyNavodu(N, K.zhustit(N), ted) : c.useky.map(u => `<li class="nadpis"><span>${esc(V.nazevUseku(u, t))}</span></li>` + radkyNavodu(N, K.zhustit({ radky: N.radky.slice(u.od - 1, u.do) }), ted)).join(''); };
  function vypisNavod() { const N = K.navod(cely(), gui.styl, t); $('gStyl').value = gui.styl; $('gPrvni').textContent = vetaPrvni(N); $('gSeznam').innerHTML = seznam(N); $('gNavrat').textContent = pr.pas ? '' : vetaNavrat(N); }
  function vypisMaterial() {
    const m = K.material(cely()); for (const [id, k] of MATP) if (document.activeElement !== $(id)) $(id).value = pr.mat[k]; $('mDelka').disabled = !!pr.pas; if (pr.pas) $('mDelka').value = Math.round(m.delka * 10) / 10;
    $('mKpi').innerHTML = `<div><b>${cis(m.nit, 0)} cm</b><span>${t('nastříhat každou nit')}</span></div><div><b>${m.radku}</b><span>${t('řádků celkem')}</span></div><div><b>${cis(m.opakovani)} ×</b><span>${t('opakování vzoru')}</span></div><div><b>${cis(m.sirka)} mm</b><span>${t('šířka pásu')}</span></div>`;
    $('mTab').innerHTML = `<tr><th>${t('Barva')}</th><th>${t('Nití')}</th><th>${t('Osnova m')}</th><th>${t('Útek m')}</th><th>g</th></tr>` + m.barvy.map(b => `<tr><td><i class="vzorek" style="background:${pr.paleta[b.i].b}"></i><span${pr.paleta[b.i].j ? ' data-i18n="ne"' : ''}>${esc(pr.paleta[b.i].j || String(b.i + 1))}</span></td><td>${b.niti}</td><td>${cis(b.metru)}</td><td>${b.utekMetru ? cis(b.utekMetru) : '–'}</td><td>${cis(b.gramu)}</td></tr>`).join('');
  }
  const MATP = [['mDelka', 'delka'], ['mMez', 'mez'], ['mKarta', 'karta'], ['mUtku', 'utku'], ['mSetk', 'setkani'], ['mOdpad', 'odpad'], ['mMetraz', 'metraz']];
  function vse() {
    slozeny = null; const mo = jeMotiv(); document.title = '🧵 ' + pr.nazev; $$('[data-jen]').forEach(e => { e.hidden = (e.dataset.jen === 'motiv') !== mo; });
    $('fNazev').value = pr.nazev; $('fRezim').value = pr.rezim; $('fKaret').value = mo ? sirkaM() : kK(); $('popKaret').textContent = t(mo ? 'Vzorových karetek' : 'Karetek'); $('fRadku').value = kR(); $('fRadku').step = mo ? 4 : 1; $('fRadku').min = mo ? 4 : 1; $('fDirek').value = pr.n; $('fDirek').disabled = mo;
    $('poznRezim').textContent = t({ volny: 'Barvy určuje navlečení, tvar vzoru směr otáčení každé karetky.', dvoj: 'Dvě světlé a dvě tmavé nitě v karetce. Obrázek se kreslí po dvou řádcích, rub má opačné barvy.', kepr: 'Jako dvojvazba, ale karetky jsou proti sobě posunuté o řádek. Šikmé hrany ve směru kepru jsou hladké, vodorovné zubaté.' }[pr.rezim]);
    $('obMotivBarvy').hidden = !mo; if (mo) { $('mSz').value = pr.motiv.sz; $('mSmer').value = pr.motiv.smer; $('mKraj').value = Math.max(pr.motiv.leva.length, pr.motiv.prava.length); $('mPo').value = pr.motiv.okraj.po; $('obSz').hidden = pr.rezim !== 'dvoj'; $('obSmer').hidden = pr.rezim !== 'kepr'; if (barva < 0) barva = 0; }
    barva = Math.min(barva, pr.paleta.length - 1); $('tlZpet').disabled = hpos <= 0; $('tlZnovu').disabled = hpos >= hist.length - 1;
    vypisBarvy(); vypisKaretku(); vypisKontrolu(); vypisNavod(); vypisMaterial(); vypisGui(); vypisRadu(); kresli(); if (doplnky.vse) doplnky.vse();
  }
  function vypisGui() {
    for (const k of ['navrh', 'latka', 'tkat', 'karetky']) $('p' + k[0].toUpperCase() + k.slice(1)).hidden = gui.pohled !== k; $$('.lista [data-pohled]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pohled === gui.pohled));
    $('prac').classList.toggle('bez-panelu', gui.pohled !== 'navrh'); $$('[data-nastroj]').forEach(b => b.setAttribute('aria-pressed', b.dataset.nastroj === nastroj)); $$('[data-vidi]').forEach(b => b.setAttribute('aria-pressed', !!gui.vidi[b.dataset.vidi]));
    $('fOpak').value = gui.opak; $('lVel').value = gui.vel; $('tStyl').value = gui.styl; const x = gui.karetka; for (const [id, k] of XP) if (document.activeElement !== $(id)) $(id).value = x[k]; $('xNavl').checked = x.navleceni; $('xFormat').value = x.format;
    $$('#zalozky button').forEach(b => b.setAttribute('aria-selected', b.dataset.zal === gui.zal)); $('zKontrola').hidden = gui.zal !== 'kontrola'; $('zNavod').hidden = gui.zal !== 'navod'; $('zMaterial').hidden = gui.zal !== 'material'; $('zPas').hidden = gui.zal !== 'pas';
    $('obCelek').hidden = !(pr && pr.pas); $('fCelek').value = gui.celek === false ? 'dil' : 'pas';
  }
  function pohled(k) { gui.pohled = k; ulozGui(); vypisGui(); kresli(); if (k === 'navrh') dolu(); }

  /* ---------- pohled Tkát ---------- */
  const TK = () => { const x = tkani[pr.id]; if (!x || typeof x !== 'object' || !(x.r >= 0)) return (tkani[pr.id] = { r: 0 }); x.r = Math.min(Math.floor(x.r), 120000); return x; };
  /** Uloží jen místo v tomhle vzoru; ostatní se berou z úložiště, protože je mohlo mezitím posunout druhé okno. */
  function ulozTk() { const x = TK(); x.cas = Date.now(); tkani = cti(KTK, {}); tkani[pr.id] = x; if (!vMoje) uloz(); const k = Object.keys(tkani); if (k.length > 150) for (const i of k.sort((a, b) => (tkani[a].cas || 0) - (tkani[b].cas || 0)).slice(0, k.length - 150)) delete tkani[i]; pis(KTK, tkani); }
  const PRESTAVKA = 180000;   // delší pauza mezi řádky se do tempa nepočítá
  function posunTk(d) {
    const c = cely(), m = K.material(c).radku, x = TK(), n = K.cl(x.r + d, 0, c.useky ? m : Math.max(m, kR())); if (n === x.r) return false; const dt = Date.now() - (x.cas || 0); if (d === 1 && dt < PRESTAVKA) { x.ms = (x.ms || 0) + dt; x.k = (x.k || 0) + 1; }
    x.r = n; ulozTk(); vypisTkani(); if (d > 0 && n === m) Dialog.info(t('Hotovo, pás má plánovanou délku.')); return true;
  }
  const casem = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? t('{m} min', { m }) : t('{h} h {m} min', { h: Math.floor(m / 60), m: m % 60 }); };
  let nakresleno = [];   // co je na šipkách karetek (pro testy)
  /** Vše, co se u stavu ukazuje a čte: který řádek, co udělat, co potom, kolik jich je stejných, zkrut a jak případně párat. */
  function stavTk() {
    const c = cely(), x = TK(), R = c.otac.length, m = K.material(c), N = K.navod(c, gui.styl, t); if (c.useky && x.r > m.radku) x.r = m.radku; const q = x.r % R, o = Math.floor(x.r / R), konec = x.r >= m.radku, pred = q === 0 && !(c.useky && konec) ? (o === 0 ? N.prvni : N.navrat) : null, u = c.useky ? PA.usekRadku(c.useky, Math.min(x.r, R - 1)) : null;
    // pokyn pro řádek i (počítá i přes opakování): na začátku dalšího opakování se u přetáčení nejdřív přetáčí
    const pokyn = i => { const V1 = i % R ? null : i ? N.navrat : N.prvni; return (V1 && V1.length ? t('nejdřív přetočit {k}', { k: K.psatRozsahy(V1) }) + ' · ' : '') + N.radky[i % R].text; }, dal = x.r + 1 < m.radku ? pokyn(x.r + 1) : ''; let stejnych = 0; if (!konec) { const ted = pokyn(x.r); while (x.r + 1 + stejnych < m.radku && pokyn(x.r + 1 + stejnych) === ted) stejnych++; }
    const veta = konec ? t('Pás má plánovanou délku.') : pokyn(x.r), nt = new Array(kK()).fill(0); for (let r = 0; r < x.r; r++) { const Z = c.otac[r % R]; for (let i = 0; i < nt.length; i++) nt[i] += K.krok(Z[i]); } const mx = Math.max(...nt.map(Math.abs));
    const d = K.uTkadleny(c, x.r, gui.styl), sk = {}; d.forEach((h, i) => (sk[h] = sk[h] || []).push(i + 1)); const klice = Object.keys(sk).sort(), zb = m.radku - x.r;
    return {
      c, x, R, m, N, q, o, konec, pred, veta, mx, T: c.otac[q], u,
      radek: u ? t('{d}, řádek {r} z {n}', { d: V.nazevUseku(u, t), r: Math.min(x.r, R - 1) + 2 - u.od, n: u.do - u.od + 1 }) : t('Řádek {r} z {n}, opakování {o}', { r: q + 1, n: R, o: o + 1 }),
      celkem: t('Hotovo {a} z {b} řádků ({d} cm)', { a: x.r, b: m.radku, d: cis(x.r / pr.mat.utku) }),
      kontrola: (x.r ? t('Kontrola po předchozím řádku, nahoře blíž k vám je dírka:') : t('Na začátku je nahoře blíž k vám dírka:')) + ' ' + klice.map(h => K.PISMENA[h] + (klice.length > 1 ? ' (' + K.psatRozsahy(sk[h]) + ')' : '')).join(', '),
      cislo: u ? Math.min(x.r, R - 1) + 2 - u.od : q + 1, potom: dal ? t('Potom: {s}', { s: dal }) : '', stejnych,
      zkrut: mx >= pr.mat.mez ? '⚠️ ' + t('Zkrut osnovy je {n} otáček, je čas ji rozkroutit.', { n: mx }) : t('Otáčky nakroucené v osnově: nejvýš {n}.', { n: mx }),
      parat: x.r ? t('Párat předchozí řádek: vytáhnout útek a otočit {s}', { s: PA.parani(c, N, x.r - 1, t) }) : '',
      tempo: (x.k || 0) >= 10 && !konec ? t('Tempo asi {n} řádků za hodinu, zbývá {c}.', { n: Math.round(3600000 / (x.ms / x.k)), c: casem(zb * x.ms / x.k) }) : '',
    };
  }
  /** Karetky v tomto řádku: šipka = směr, kterým se karetka opravdu otočí (při přetáčení vždy vpřed), barva = nit, která přejde po líci; ⇄ = nejdřív přetočit. */
  function kresliKrok(cv, S, bk) {
    const { c: p, T, o, x, pred, N, q } = S, pret = gui.styl === 'pretoceni', otoc = new Set([...(pred || []), ...(N.radky[q].pretocit || [])]), W = kK(), z0 = bk / 26, vy = Math.max(74, Math.round(74 * z0)), g = pripravPlatno(cv, W * bk + 2, vy), s1 = K.tkej(p, o + 1), C = { t: css('--text'), m: css('--text-muted'), i: css('--bg-input'), b: css('--border-strong') }; nakresleno = [];
    const vel = z0 > 1 ? z0 : 1; if (S.konec && p.useky) return s1;
    for (let c = 0; c < W; c++) { const z = pret && T[c] === 'B' ? 'F' : T[c], h = s1.lic[x.r][c], b = K.barvaNiti(p, c, h), X = 1 + c * bk; g.fillStyle = b == null ? C.i : pr.paleta[b].b; g.fillRect(X + 1, 16 * vel, bk - 3, 40 * vel); g.strokeStyle = C.b; g.strokeRect(X + 1.5, 16 * vel + 0.5, bk - 4, 40 * vel - 1); g.fillStyle = C.m; g.font = `${10 * vel}px system-ui,sans-serif`; g.textAlign = 'center'; g.fillText(String(c + 1), X + bk / 2 - 0.5, 11 * vel); const svet = b == null ? C.t : V.tmava(pr.paleta[b].b) ? '#fff' : '#111'; g.fillStyle = g.strokeStyle = svet; const cx = X + bk / 2 - 0.5; g.lineWidth = 2.4 * vel;
      if (z === '.') g.fillRect(cx - 5 * vel, 35 * vel, 10 * vel, 2.4 * vel); else { const a = (z === 'F' ? -1 : 1) * vel; g.beginPath(); g.moveTo(cx, 36 * vel - a * 11); g.lineTo(cx, 36 * vel + a * 8); g.stroke(); g.beginPath(); g.moveTo(cx, 36 * vel + a * 14); g.lineTo(cx - 5.5 * vel, 36 * vel + a * 5); g.lineTo(cx + 5.5 * vel, 36 * vel + a * 5); g.fill(); g.lineWidth = 1; }
      const popis = otoc.has(c + 1) ? '⇄' : z === '.' ? '–' : z; nakresleno.push(z + popis); g.fillStyle = popis === '⇄' ? C.t : C.m; g.font = popis === '⇄' ? `bold ${14 * vel}px system-ui,sans-serif` : `${10 * vel}px system-ui,sans-serif`; g.fillText(popis, cx, 69 * vel); g.lineWidth = 1; }
    return s1;
  }
  function kresliUtkane(cv, S, s1, b2, vyska) { const h2 = b2 * pomer(), x = S.x, uk = Math.min(x.r, Math.floor(vyska / h2)), dd = dpr(), g2 = pripravPlatno(cv, kK() * b2, Math.max(24, uk * h2)); if (uk) { g2.setTransform(1, 0, 0, 1, 0, 0); L.kresli(g2, S.c, s1, { x: 0, y: 0, bk: b2 * dd, hr: h2 * dd, od: x.r - uk, po: x.r }); } else { g2.fillStyle = css('--text-muted'); g2.font = '12px system-ui,sans-serif'; g2.fillText(t('zatím nic'), 2, 14); } }
  function vypisTkani() {
    const S = stavTk(), { x, m, N, q } = S; $('tRadek').textContent = S.radek; $('tCelkem').textContent = S.celkem; $('tVeta').textContent = S.veta; $('tKontrola').textContent = S.kontrola; $('tDalsi').textContent = S.potom; $('tPrubeh').style.width = Math.min(100, x.r / m.radku * 100) + '%';
    $('tZkrut').textContent = S.zkrut; $('tParat').textContent = S.parat; $('tTempo').textContent = S.tempo; $('tParat').hidden = !S.parat; $('tTempo').hidden = !S.tempo;
    const s1 = kresliKrok($('cKrok'), S, innerWidth <= 700 ? 22 : 26); kresliUtkane($('cUtkane'), S, s1, K.cl(Math.floor(320 / kK()), 7, 16), 220);
    $('tPrvni').textContent = vetaPrvni(N); $('tNavrat').textContent = pr.pas ? '' : vetaNavrat(N); $('tSeznam').innerHTML = seznam(N, S.konec && S.c.useky ? S.R + 1 : q + 1); if (doplnky.tkani) doplnky.tkani(S);
  }
  /* Prohlížeč zámek displeje zahodí při každém odchodu z karty nebo zhasnutí, proto se po návratu bere znovu. */
  let zamek = null, chciSvetlo = false; const ukazSvetlo = () => { for (const i of ['tlSvetlo', 'stSvetlo']) $(i).setAttribute('aria-pressed', String(chciSvetlo)); };
  async function drzSvetlo() {
    if (!chciSvetlo || zamek || document.hidden) return;
    try { const z = await navigator.wakeLock.request('screen'); if (!chciSvetlo || zamek) return void z.release(); zamek = z; z.addEventListener('release', () => { if (zamek !== z) return; zamek = null; if (!document.hidden) { chciSvetlo = false; ukazSvetlo(); } }); }
    catch (e) { if (document.hidden) return; chciSvetlo = false; ukazSvetlo(); Dialog.info(t('Tenhle prohlížeč neumí držet displej rozsvícený.')); }
  }
  async function svetlo() { chciSvetlo = !chciSvetlo; ukazSvetlo(); if (chciSvetlo) return drzSvetlo(); const z = zamek; zamek = null; if (z) z.release(); }
  document.addEventListener('visibilitychange', drzSvetlo);

  /* ---------- karetky k vystřižení ---------- */
  const XP = [['xVel', 'velikost'], ['xDira', 'dira'], ['xOkraj', 'okraj'], ['xRoh', 'zaobleni'], ['xPocet', 'prazdne']];
  const listyK = () => V.listyKaretek(cely(), Object.assign({ t }, gui.karetka));
  const nahledL = (el, A, max) => { el.innerHTML = A.slice(0, max).map(a => P.svg(a, { papir: '#ffffff' }).replace(/ width="[^"]*" height="[^"]*"/, '')).join(''); };
  function vypisListy() { nahledL($('listy'), listyK(), 12); }

  /* ---------- tisk ---------- */
  const obrTisk = () => { const bk = 14, r = Math.max(8, Math.min(Math.round(1700 / (bk * pomer())), pr.pas ? cely().otac.length : Math.max(kR(), Math.round(kK() * 7 / pomer())))), q = st => { const c = obrazek(st, r, bk); return { data: c.toDataURL('image/png'), w: c.width, h: c.height }; }; return { lic: q('lic'), rub: q('rub'), radku: r }; };
  const archy = () => V.listy(cely(), { t, format: $('tFormat').value, styl: $('tStyl2').value, obr: obrTisk(), karetka: Object.assign({}, gui.karetka), co: { prehled: $('tPrehled').checked, rozpis: $('tRozpis').checked, navod: $('tNavod').checked, karetky: $('tKaretky').checked } });
  function nahledTisku() { const A = archy(); $('tPocet').textContent = t('Listů: {n}', { n: A.length }); nahledL($('tNahled'), A, 30); $('tTisk').disabled = $('tPdf').disabled = !A.length; }
  const skript = u => new Promise((ok, ne) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = ne; document.head.appendChild(s); });
  function stahni(b, n) { const a = document.createElement('a'); a.href = URL.createObjectURL(b instanceof Blob ? b : new Blob([b], { type: 'text/plain;charset=utf-8' })); a.download = n; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); window.KARETKY_UI.stazeno = { n, b }; }
  const jmeno = () => pr.nazev.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'tkanice';
  async function pdf(A, n) { try { if (!window.jspdf) await skript('lib/jspdf.umd.min.js'); if (!(window.FONTY_JS || {})['LiberationSans-Regular.ttf']) await skript('stitky_panely/fonty/LiberationSans-Regular.ttf.js').catch(() => {}); stahni(P.pdf(window.jspdf.jsPDF, A, { pismo: (window.FONTY_JS || {})['LiberationSans-Regular.ttf'] }).output('blob'), n + '.pdf'); } catch (e) { console.error(e); Dialog.chyba(t('PDF se nepodařilo vytvořit.')); } }

  /* ---------- okna ---------- */
  const nahledy = {};
  function nahledVzoru(id) { if (nahledy[id]) return nahledy[id]; const x = K.oprav(VZ.postav(id)), bk = 260 / Math.max(14, x.karty.length) > 14 ? 7 : 6, hr = bk * 1.33, r = Math.round(440 / hr), s = K.tkej(x, Math.ceil(r / x.otac.length)), c = L.platno(r * hr, x.karty.length * bk); L.lezato(c.getContext('2d'), x, s, { x: 0, y: 0, bk, hr, od: 0, po: r }); return (nahledy[id] = c.toDataURL('image/png')); }
  function oknoVzory() {
    $('vzoryTelo').innerHTML = Object.entries(VZ.SKUPINY).map(([k, n]) => `<h3>${esc(n)}</h3><div class="mriz">` + VZ.VZORY.filter(v => v.sk === k).map(v => `<button class="volba" data-vzor="${v.id}"><img alt="" src="${nahledVzoru(v.id)}"><b>${esc(v.nazev)}</b><small>${esc(v.popis)}</small></button>`).join('') + '</div>').join('') + `<p class="pozn"><span>${esc('Vzory jsou vlastní, obrázky počítá tatáž simulace jako návrh.')}</span> <span>${esc('Převzaté navlečení:')}</span> ` + VZ.VZORY.filter(v => v.zdroj).map(v => `${esc(v.nazev)} – <a href="${v.zdroj[1]}" target="_blank" rel="noopener" data-i18n="ne">${esc(v.zdroj[0])}</a>`).join(' · ') + '</p>'; $('dlgVzory').showModal();
  }
  function oknoMoje() { const Mo = ctiMoje(); $('mojeTelo').innerHTML = Mo.length ? Mo.map(x => `<div class="moje"><span><b data-i18n="ne">${esc(x.nazev)}</b><br><small class="pozn">${new Date(x.cas).toLocaleString(window.I18N ? I18N.locale : 'cs')}</small></span><button class="tl" data-moje="${esc(x.id)}">${esc('Otevřít')}</button><button class="tl nebezpeci" data-smaz="${esc(x.id)}" aria-label="Smazat" title="Smazat">🗑</button></div>`).join('') : `<p>${esc('Zatím tu nic není. Každá úprava se ukládá sama.')}</p>`; if (!$('dlgMoje').open) $('dlgMoje').showModal(); }
  function zavriNabidky() { $$('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); $$('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
  function otevriNabidku(n, b) { zavriNabidky(); n.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); n.style.top = (r.bottom + 4) + 'px'; n.style.maxHeight = (innerHeight - r.bottom - 12) + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px'; }

  /* ---------- odkaz ---------- */
  function zhus(x) { const y = K.kopie(x); delete y.id; if (y.motiv) { delete y.karty; delete y.otac; } return y; }
  const naB64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const zB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  const odkaz = () => location.href.split('#')[0].split('?')[0] + '#p=' + naB64(JSON.stringify(zhus(pr)));

  /* ---------- příkazy ---------- */
  const prazdna = () => ({ nazev: t('Nová tkanice'), n: 4, paleta: VZ.PAL.more.map(b => ({ b, j: '' })), utek: 0, rezim: 'volny', karty: [...Array(12)].map((_, i) => ({ s: i % 2 ? 'Z' : 'S', d: i < 2 || i > 9 ? [0, 0, 0, 0] : [1, 1, 1, 1] })), otac: [...Array(16)].map(() => 'F'.repeat(12)) });
  function zmenKarty(f) { const D = pr.pas ? pr.pas.dily : [], Y = pr.karty.map((k, i) => ({ k, o: pr.otac.map(T => T[i]), d: D.map(x => x.otac.map(T => T[i])) })); const Q = f(Y) || Y; if (!Q.length || Q.length > K.MEZ.karet) return false; pr.karty = Q.map(q => q.k); pr.otac = pr.otac.map((_, r) => Q.map(q => q.o[r]).join('')); D.forEach((x, j) => { x.otac = x.otac.map((_, r) => Q.map(q => q.d[j][r]).join('')); }); return true; }
  const kop = q => ({ k: K.kopie(q.k), o: q.o.slice(), d: q.d.map(x => x.slice()) });
  function nastavKaret(n) { if (jeMotiv()) { n = K.cl(n, 2, K.MEZ.karet - 20); pr.motiv.b = pr.motiv.b.map(r => r.slice(0, n).padEnd(n, '0')); } else { n = K.cl(n, 1, K.MEZ.karet); zmenKarty(Y => { while (Y.length > n) Y.pop(); while (Y.length < n) { const z = kop(Y[Y.length - 1]); z.k.s = z.k.s === 'S' ? 'Z' : 'S'; z.o = z.o.map((_, r) => Y[Y.length - 1].o[r]); Y.push(z); } return Y; }); } }
  function nastavRadku(n) { if (jeMotiv()) { n = K.cl(Math.ceil(n / 4) * 4, 4, K.MEZ.radku); const W = sirkaM(); pr.motiv.b = [...Array(n)].map((_, r) => pr.motiv.b[r] || '0'.repeat(W)); } else { n = K.cl(n, 1, K.MEZ.radku); const p = pr.otac; pr.otac = [...Array(n)].map((_, r) => p[r] || p[r % p.length]); } }
  function nastavRezim(k) {
    if (k === pr.rezim) return;
    if (pr.pas && (k === 'volny' || !jeMotiv())) { delete pr.pas; Dialog.info(t('Pás z dílů se při téhle změně zruší, zůstal vybraný díl. Vrátí ho tlačítko Zpět.')); }
    if (k === 'volny') { pr.rezim = 'volny'; delete pr.motiv; return hotovo(); }
    if (jeMotiv()) pr.rezim = k;
    else { const W = Math.max(5, kK() - 4), kraj = s => ({ s, d: [pr.utek, pr.utek, pr.utek, pr.utek] }); pr.n = 4; pr.rezim = k; const R = Math.max(8, Math.ceil(kR() / 4) * 4), s = (W - 1) / 2; pr.motiv = { b: [...Array(R)].map((_, r) => [...Array(W)].map((_, c) => (Math.floor((Math.floor(r / 2) * 2 + Math.abs(c - s) * (k === 'kepr' ? 1 : 2)) / 4) % 2 ? '1' : '0')).join('')), c1: pr.utek ? pr.utek : 0, c0: pr.utek === 1 ? 0 : 1, sz: 'stridave', smer: k === 'kepr' ? 'zrcadlo' : 'Z', leva: [kraj('Z'), kraj('S')], prava: [kraj('Z'), kraj('S')], okraj: { po: 0 } }; Dialog.info(t('Vznikl nový motiv. Původní vzor vrátí tlačítko Zpět.')); }
    hotovo(); dolu();
  }
  const motiv = f => { pr.motiv.b = f(pr.motiv.b); hotovo(); };
  const obrat = s => [...s].reverse().join('');
  const PR = {
    vzory: oknoVzory, moje: oknoMoje, zpet: () => vrat(-1), znovu: () => vrat(1), napoveda: () => $('dlgNapoveda').showModal(),
    novy: () => nacti(prazdna(), { lehce: true }), kopie: () => { pr.id = K.noveId(); pr.nazev += ' 2'; hotovo(); Dialog.info(t('Uloženo jako nová tkanice.')); },
    odkaz: async () => { const u = odkaz(); if (u.length > 30000) return Dialog.chyba(t('Vzor je na odkaz moc velký, pošlete ho jako soubor.')); try { await navigator.clipboard.writeText(u); Dialog.info(t('Odkaz je ve schránce.')); } catch (e) { await Dialog.zeptej(t('Odkaz na vzor'), u); } },
    json: () => stahni(JSON.stringify(pr, null, 1), jmeno() + '.json'), otevrit: () => $('soubor').click(),
    zrcadlo: () => { if (kR() * 2 > K.MEZ.radku) return Dialog.chyba(t('Vzor by byl moc dlouhý.')); pr = K.zrcadlo(pr); hotovo(); dolu(); }, opacne: () => { pr.otac = pr.otac.map(K.opac); hotovo(); },
    pulka: () => { zmenKarty(Y => { const n = Y.length, h = Math.floor(n / 2); for (let i = 0; i < h; i++) { const z = kop(Y[i]); z.k.s = z.k.s === 'S' ? 'Z' : 'S'; Y[n - 1 - i] = z; } return Y; }); hotovo(); },
    inverze: () => motiv(b => b.map(r => [...r].map(z => (z === '1' ? '0' : '1')).join(''))), mZleva: () => motiv(b => b.map(obrat)), mShora: () => motiv(b => b.slice().reverse()), mSmazat: () => motiv(b => b.map(r => '0'.repeat(r.length))),
    mSoumerne: () => motiv(b => b.map(r => { const n = r.length, l = r.slice(0, Math.ceil(n / 2)); return l + obrat(r.slice(0, Math.floor(n / 2))); })), uvolnit: () => { nastavRezim('volny'); Dialog.info(t('Teď jde měnit každá karetka zvlášť.')); },
    tisk: () => { $('tStyl2').value = gui.styl; $('dlgTisk').showModal(); nahledTisku(); }, svg: () => { const A = V.listy(cely(), { t, co: { rozpis: true } }); stahni(new Blob([P.svg(A[0], { papir: '#ffffff' })], { type: 'image/svg+xml' }), jmeno() + '_rozpis.svg'); if (A.length > 1) Dialog.info(t('Uložena je první stránka, celý rozpis je v PDF.')); },
    svgKaretky: () => { const A = listyK(); A.forEach((a, i) => stahni(new Blob([P.svg(a)], { type: 'image/svg+xml' }), `${jmeno()}_karetky_${i + 1}.svg`)); }, xTisk: () => P.tiskni(listyK(), pr.nazev), xPdf: () => pdf(listyK(), jmeno() + '_karetky'),
    png: () => { const R = cely().otac.length, r = pr.pas ? Math.min(R, Math.floor(16000 / 6 / pomer())) : Math.max(R, Math.min(R * 6, Math.ceil(2400 / 24 / pomer()))), bk = K.cl(Math.floor((pr.pas ? 16000 : 8000) / r / pomer()), 6, 24), a = obrazek('lic', r, bk), b = obrazek('rub', r, bk), m = 24, c = L.platno(a.width + 2 * m, a.height * 2 + 3 * m), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(a, m, m); g.drawImage(b, m, a.height + 2 * m); c.toBlob(x => (x ? stahni(x, jmeno() + '.png') : Dialog.chyba(t('Obrázek se nepodařilo vytvořit.')))); if (r < R) Dialog.info(t('Na obrázku je prvních {n} řádků, delší se do něj nevejde.', { n: r })); },
    /** U přetáčení sloupce karetek říkají totéž co věta: točí se jen vpřed, ⇄ = nejdřív přetočit; první a poslední řádek nesou přetočení mimo plán. */
    csv: () => {
      const N = K.navod(cely(), gui.styl, t), pret = N.styl === 'pretoceni', q = s => `"${String(s).replace(/"/g, '""')}"`, zvl = (v, V1) => (v ? [['', v, ...pr.karty.map((_, i) => (V1.includes(i + 1) ? '⇄' : ''))]] : []), sl = r => [...r.T].map((z, i) => (pret ? (r.pretocit.includes(i + 1) ? '⇄' : '') + z.replace('B', 'F') : z));
      const R = [[t('řádek'), t('návod'), ...pr.karty.map((_, i) => i + 1)], ...(N.prvni && N.prvni.length ? zvl(vetaPrvni(N), N.prvni) : []), ...N.radky.map(r => [r.r, r.text, ...sl(r)]), ...(pr.pas ? [] : zvl(vetaNavrat(N), N.navrat || []))];
      stahni(new Blob(['\ufeff' + R.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), jmeno() + '.csv');
    },
    tdd: () => { try { stahni(K.naTdd(cely()), jmeno() + '.tdd'); } catch (e) { Dialog.chyba(t(e.message)); } },
    barvaNova: () => { if (pr.paleta.length >= 24) return; pr.paleta.push({ b: pr.paleta[Math.max(0, barva)].b, j: '' }); barva = pr.paleta.length - 1; hotovo(); },
    barvaSmazat: () => { if (barva < 0) return; if (pr.paleta.length <= 2) return Dialog.info(t('Dvě barvy musí zůstat.')); const q = v => (v === barva ? 0 : v > barva ? v - 1 : v), f = k => { k.d = k.d.map(q); }; pr.paleta.splice(barva, 1); pr.karty.forEach(f); pr.utek = q(pr.utek); if (jeMotiv()) { const Mo = pr.motiv; Mo.leva.forEach(f); Mo.prava.forEach(f); Mo.c1 = q(Mo.c1); Mo.c0 = q(Mo.c0); if (Mo.c1 === Mo.c0) Mo.c0 = Mo.c1 ? 0 : 1; } barva = 0; hotovo(); },
    kPosun: () => { const d = pr.karty[kur.c].d; d.push(d.shift()); hotovo(); }, kZdvojit: () => { if (zmenKarty(Y => { Y.splice(kur.c + 1, 0, kop(Y[kur.c])); return Y; })) kur.c++; hotovo(); }, kSmazat: () => { zmenKarty(Y => { Y.splice(kur.c, 1); return Y; }); kur.c = Math.max(0, Math.min(kur.c, kK() - 1)); hotovo(); },
    kVlevo: () => kPresun(-1), kVpravo: () => kPresun(1),
    vyplnit: () => vyplnit($('sSekv').value), rVlozit: () => { if (kR() < K.MEZ.radku) pr.otac.splice(kur.r, 0, pr.otac[kur.r]); hotovo(); }, rSmazat: () => { if (kR() > 1) pr.otac.splice(kur.r, 1); kur.r = Math.min(kur.r, pr.otac.length - 1); hotovo(); },
    napis: () => { const tx = $('nText').value.trim(); if (!tx) return Dialog.info(t('Napište text nápisu.')); const smer = $('nSmer').value, r = K.textMotiv(tx, sirkaM(), { smer, sirka: +$('nSirka').value, mezera: Math.max(0, +$('nMez').value || 0) }); if (r.b.length > K.MEZ.radku) return Dialog.chyba(t('Nápis je moc dlouhý, vejde se nejvýš {n} řádků.', { n: K.MEZ.radku })); if (smer === 'podel' && sirkaM() < r.potreba) { nastavKaret(r.potreba); Dialog.info(t('Vzorových karetek je teď {n}, aby se písmo vešlo.', { n: r.potreba })); return zapisNapis(tx, smer); } zapisNapis(tx, smer, r); if (r.malo) Dialog.chyba(t('Písmeno je širší než pás, přidejte karetky.')); },
    plus: () => zvetsi(1.2), minus: () => zvetsi(1 / 1.2), sedni: () => { gui.bk = 0; ulozGui(); kresli(); },
    tDal: () => posunTk(1), tZpet: () => posunTk(-1), svetlo, tkatZnovu: async () => { if (TK().r && !(await Dialog.potvrd(t('Začít počítat od prvního řádku?')))) return; Object.assign(TK(), { r: 0, ms: 0, k: 0 }); ulozTk(); vypisTkani(); },
    naRadek: async () => { const v = await Dialog.zeptej(t('Kolik řádků už máte utkaných celkem?'), String(TK().r)); if (v == null || v.trim() === '' || !(+v >= 0)) return; const m = K.material(cely()).radku; TK().r = K.cl(Math.round(+v), 0, pr.pas ? m : Math.max(kR(), m)); ulozTk(); vypisTkani(); },
  };
  function zapisNapis(tx, smer, r) { const q = r || K.textMotiv(tx, sirkaM(), { smer, sirka: +$('nSirka').value, mezera: Math.max(0, +$('nMez').value || 0) }); pr.motiv.b = q.b; if (pr.pas) pr.pas.dily[pr.pas.i].nazev = tx; else pr.nazev = tx; hotovo(); dolu(); }
  function kPresun(d) { const a = kur.c, b = a + d; if (b < 0 || b >= kK()) return; zmenKarty(Y => { [Y[a], Y[b]] = [Y[b], Y[a]]; return Y; }); kur.c = b; hotovo(); }
  function vyplnit(s) { const S = K.sekvence(s), Q = K.rozsah($('sKarty').value, kK()); if (!S.length) return Dialog.info(t('Zapište střídání třeba 4F 4B.')); if (!Q.length) return Dialog.info(t('Zadané karetky ve vzoru nejsou.')); if (Q.length === kK() && kR() % S.length) nastavRadku(Math.min(K.MEZ.radku, Math.ceil(kR() / S.length) * S.length)); pr.otac = pr.otac.map((T, r) => { const a = [...T]; for (const c of Q) a[c - 1] = S[r % S.length]; return a.join(''); }); hotovo(); }
  function zvetsi(f) { gui.bk = K.cl(Math.round(M.bk * f + (f > 1 ? 0.5 : -0.5)), 8, 44); ulozGui(); kresli(); }
  const prikaz = k => { const f = PR[k]; if (f) return f(); };

  document.addEventListener('click', e => {
    const q = s => e.target.closest(s), n = q('[data-nabidka]'); if (n) { const m = $(n.dataset.nabidka), byla = !m.hidden; if (byla) zavriNabidky(); else otevriNabidku(m, n); return; }
    let b; if ((b = q('[data-prikaz]'))) { zavriNabidky(); return prikaz(b.dataset.prikaz); } if (!q('.nabidka')) zavriNabidky();
    if ((b = q('[data-zavrit]'))) return b.closest('dialog').close(); if ((b = q('[data-pohled]'))) return pohled(b.dataset.pohled); if ((b = q('[data-nastroj]'))) { nastroj = b.dataset.nastroj; return vypisGui(); }
    if ((b = q('[data-vidi]'))) { const v = gui.vidi, k = b.dataset.vidi; if (v[k] && Object.values(v).filter(Boolean).length < 2) return; v[k] = !v[k]; ulozGui(); vypisGui(); return kresli(); }
    if ((b = q('[data-zal]'))) { gui.zal = b.dataset.zal; ulozGui(); return vypisGui(); } if ((b = q('[data-barva]'))) { barva = +b.dataset.barva; nastroj = 'barva'; vypisGui(); return vypisBarvy(); }
    if ((b = q('[data-dirka]'))) { pr.karty[kur.c].d[+b.dataset.dirka] = barva; return hotovo(); } if ((b = q('[data-sekv]'))) { $('sSekv').value = b.dataset.sekv; return vyplnit(b.dataset.sekv); }
    if ((b = q('[data-vzor]'))) { $('dlgVzory').close(); const x = VZ.postav(b.dataset.vzor); x.nazev = t(x.nazev); return nacti(x, { lehce: true }); }
    if ((b = q('[data-moje]'))) { const x = ctiMoje().find(y => String(y.id) === b.dataset.moje); $('dlgMoje').close(); if (x) try { nacti(x.data); } catch (err) { Dialog.chyba(t('Soubor není čitelný vzor.')); } return; }
    if ((b = q('[data-smaz]'))) { const i = b.dataset.smaz; return Dialog.potvrd(t('Smazat tkanici z prohlížeče?')).then(a => { if (!a) return; pis(KMOJE, ctiMoje().filter(x => String(x.id) !== i)); if (i === pr.id) vMoje = false; oknoMoje(); }); }
  });
  const zm = (id, f, ud = 'change') => $(id).addEventListener(ud, e => f(e.target.type === 'checkbox' ? e.target.checked : e.target.value, e.target)), cislo = (v, d) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : d; };
  zm('fNazev', v => { pr.nazev = v.trim() || t('Tkanice'); hotovo(); }); zm('fRezim', nastavRezim); zm('fKaret', v => { nastavKaret(Math.round(cislo(v, kK()))); hotovo(); }); zm('fRadku', v => { nastavRadku(Math.round(cislo(v, kR()))); hotovo(); dolu(); });
  zm('fDirek', v => { const n = +v, s = pr.n; pr.n = n; pr.karty.forEach(k => { k.d = [...Array(n)].map((_, i) => k.d[i % s]); }); hotovo(); });
  zm('bHex', v => { if (barva >= 0) { pr.paleta[barva].b = v; hotovo(); } }); zm('bJmeno', v => { if (barva >= 0) { pr.paleta[barva].j = v.trim(); hotovo(); } });
  zm('bSila', v => { if (barva >= 0) { pr.paleta[barva].sila = cislo(v, 1); hotovo(); } }); zm('bMetraz', v => { if (barva >= 0) { pr.paleta[barva].metraz = v.trim() === '' ? 0 : cislo(v, 0); hotovo(); } }); zm('fCelek', v => { gui.celek = v !== 'dil'; ulozGui(); vypisGui(); kresli(); }); zm('fUtek', v => { pr.utek = +v; hotovo(); });
  const dveBarvy = (k, j) => v => { const Mo = pr.motiv; if (Mo[j] === +v) Mo[j] = Mo[k]; Mo[k] = +v; hotovo(); }; zm('mC1', dveBarvy('c1', 'c0')); zm('mC0', dveBarvy('c0', 'c1'));
  zm('mSz', v => { pr.motiv.sz = v; hotovo(); }); zm('mSmer', v => { pr.motiv.smer = v; hotovo(); }); zm('mPo', v => { pr.motiv.okraj.po = Math.round(cislo(v, 0)); hotovo(); });
  zm('mKraj', v => { const n = K.cl(Math.round(cislo(v, 2)), 0, 10), Mo = pr.motiv, bar = Mo.leva[0] ? Mo.leva[0].d[0] : pr.utek; for (const k of ['leva', 'prava']) { while (Mo[k].length > n) Mo[k].pop(); while (Mo[k].length < n) Mo[k].push({ s: Mo[k].length % 2 ? 'S' : 'Z', d: [bar, bar, bar, bar] }); } hotovo(); });
  zm('kSZ', v => { pr.karty[kur.c].s = v; hotovo(); }); zm('kCislo', v => { kur.c = K.cl(Math.round(cislo(v, 1)), 1, kK()) - 1; vypisKaretku(); vypisRadu(); kresli(); });
  zm('kHromadne', (v, e) => { if (!v) return; const n = kK(); pr.karty.forEach((k, i) => { k.s = v === 'S' || v === 'Z' ? v : v === 'SZ' ? (i % 2 ? 'Z' : 'S') : (i < n / 2) === (v === 'pul') ? 'S' : 'Z'; }); e.value = ''; hotovo(); });
  for (const [id, k] of MATP) zm(id, v => { pr.mat[k] = cislo(v, pr.mat[k]); hotovo(); }); for (const [id, k] of XP) zm(id, v => { const e = $(id); gui.karetka[k] = K.cl(cislo(v, gui.karetka[k]), +e.min, +e.max); if (k === 'prazdne') gui.karetka[k] = Math.round(gui.karetka[k]); ulozGui(); vypisListy(); });
  zm('xNavl', v => { gui.karetka.navleceni = v; ulozGui(); vypisListy(); }); zm('xFormat', v => { gui.karetka.format = v; ulozGui(); vypisListy(); });
  zm('fOpak', v => { gui.opak = +v; ulozGui(); kresli(); dolu(); }); zm('lVel', v => { gui.vel = +v; ulozGui(); kresliBrzy(); }, 'input'); for (const id of ['tStyl', 'gStyl']) zm(id, v => { gui.styl = v; ulozGui(); vypisGui(); vypisNavod(); if (gui.pohled === 'tkat') vypisTkani(); });
  for (const id of ['tFormat', 'tStyl2', 'tPrehled', 'tRozpis', 'tNavod', 'tKaretky']) zm(id, nahledTisku); $('tTisk').addEventListener('click', () => P.tiskni(archy(), pr.nazev)); $('tPdf').addEventListener('click', () => pdf(archy(), jmeno()));
  zm('soubor', async (_, e) => { const f = e.files[0]; e.value = ''; if (f) nactiText(await f.text()); });
  function nactiText(s) { try { const x = /^\s*\{/.test(s) ? JSON.parse(s) : K.zTdd(s); if (!x.id || x.id === pr.id || ctiMoje().some(y => y.id === x.id)) x.id = K.noveId(); nacti(x); Dialog.info(t('Vzor je načtený.')); } catch (err) { Dialog.chyba(err instanceof SyntaxError ? t('Soubor není čitelný vzor.') : t(err.message)); } }
  document.addEventListener('dragover', e => e.preventDefault()); document.addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) nactiText(await f.text()); });

  document.addEventListener('keydown', e => {
    const pole = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !/^(checkbox|range)$/.test(e.target.type), ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (e.key === 'Escape') return zavriNabidky(); if (document.querySelector('dialog[open]')) return;
    if (e.key === 'F1') { e.preventDefault(); return prikaz('napoveda'); }
    if (ctrl && !$('stav').hidden) { if (/^[sozyp]$/.test(k)) e.preventDefault(); return; }   // u stavu zkratky vzor nemění
    if (ctrl) { const m = { s: 'json', o: 'otevrit', p: 'tisk' }[k]; if (m) { e.preventDefault(); return prikaz(m); } if (pole) return; if (k === 'z') { e.preventDefault(); return prikaz(e.shiftKey ? 'znovu' : 'zpet'); } if (k === 'y') { e.preventDefault(); return prikaz('znovu'); } return; }
    if (doplnky.klavesa && doplnky.klavesa(e, pole)) return;
    if (pole || e.altKey) return; if ('1234'.includes(k)) return pohled(['navrh', 'latka', 'tkat', 'karetky'][+k - 1]);
    if (gui.pohled === 'tkat') { const m = { ' ': 'tDal', arrowup: 'tDal', enter: 'tDal', arrowdown: 'tZpet', backspace: 'tZpet' }[k]; if (m && !(e.target.tagName === 'BUTTON' && /^( |enter)$/.test(k))) { e.preventDefault(); return prikaz(m); } return; }
    if (k === 'v') return prikaz('vzory'); if (gui.pohled !== 'navrh') return; const m = { '+': 'plus', '=': 'plus', '-': 'minus', 0: 'sedni' }[k]; if (m) return prikaz(m); const s = { b: 'barva', d: 'smer', h: 'stat' }[k]; if (s && !jeMotiv()) { nastroj = s; vypisGui(); }
  });
  addEventListener('resize', () => { zavriNabidky(); kresliBrzy(); if (doplnky.velikost) doplnky.velikost(); }); new MutationObserver(kresliBrzy).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });

  /* ---------- start ---------- */
  /** Vzor z odkazu je vlastní kopie. Kdo otevře stejný odkaz podruhé a nic na něm neměnil, dostane tu, kterou už má, i s místem, kde přestal tkát. */
  const bezpecne = x => { const y = K.oprav(x), s = JSON.stringify(zhus(y)), mam = ctiMoje().find(q => { try { return JSON.stringify(zhus(K.oprav(q.data))) === s; } catch (e) { return false; } }); y.id = mam ? mam.id : K.noveId(); return y; };
  window.KARETKY_UI = { get pr() { return pr; }, set pr(x) { pr = x; }, get sim() { return sim; }, get M() { return M; }, get kur() { return kur; }, get tk() { return TK(); }, get sipky() { return nakresleno; }, get cely() { return cely(); }, gui, prikaz, nacti, hotovo, pohled, archy, listyK, odkaz, obrazek, nactiText,
    PR, doplnky, t, cis, esc, zm, cislo, cti, ctiMoje, KMOJE, ulozGui, vypisGui, jeMotiv, kR, kK, sirkaM, pomer, dpr, pripravPlatno, stavTk, kresliKrok, kresliUtkane, posunTk, nahledVzoru, nastavRezim, nastavKaret, zavriNabidky, svetlo, zhus, naB64, zB64, dolu };   // pro profi.js a testy
  /** Vzor z odkazu: #p= (starší, celý JSON) nebo #z= (stlačený). Vrací projekt, null = žádný odkaz. */
  async function zOdkazu(h) {
    const m = String(h).match(/^#([pz])=(.+)/); if (!m) return null; if (m[1] === 'p') return bezpecne(JSON.parse(zB64(m[2])));
    return bezpecne(JSON.parse(await window.KARETKY_PROFI.rozbal(m[2])));
  }
  const zahodKotvu = () => history.replaceState(null, '', location.pathname + location.search);
  async function zacatek() {
    let start = null; if (/^#[pz]=/.test(location.hash)) { try { start = await zOdkazu(location.hash); } catch (e) { Dialog.chyba(t('Odkaz na vzor je poškozený.')); } zahodKotvu(); }
    if (start) return nacti(start); let u = null; try { u = K.oprav(cti(KLIC, null)); } catch (e) { /* první spuštění */ } if (u) nacti(u, { neukladat: true }); else { const x = VZ.postav('kosoctverce'); x.nazev = t(x.nazev); nacti(x, { neukladat: true }); }
  }
  addEventListener('hashchange', async () => { if (!/^#[pz]=/.test(location.hash)) return; try { const x = await zOdkazu(location.hash); zahodKotvu(); nacti(x); } catch (e) { zahodKotvu(); Dialog.chyba(t('Odkaz na vzor je poškozený.')); } });
  /* Druhé okno: stejný vzor se převezme (jinak by ho první úprava tady tiše přepsala, Zpět vrátí stav předtím), místo při tkaní také. */
  addEventListener('storage', e => {
    if (!pr) return; if (e.key === KTK) { tkani = cti(KTK, {}); if (gui.pohled === 'tkat') vypisTkani(); } if (e.key === KMOJE && $('dlgMoje').open) oknoMoje(); if (e.key !== KLIC || !e.newValue || tah) return;
    let x = null; try { x = K.oprav(JSON.parse(e.newValue)); } catch (q) { return; } if (x.id !== pr.id || JSON.stringify(x) === JSON.stringify(pr)) return;
    pr = x; zapamatuj(); vMoje = true; vse();
  });
  window.KARETKY_START = zacatek;   // spustí profi.js, až se napojí
})();
