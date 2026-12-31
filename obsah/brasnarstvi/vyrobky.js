/* ============================================================
   brasnarstvi/vyrobky.js – další výrobky nad jadro.js (bez DOM, jde i v node).
   Pouzdro na telefon a na brýle (obalka), řemínek k hodinkám, popruh, obojek, vodítko (pasek s konci), zápisník na gumičku, pytlík se stažením, vlastní díl.
   Smlouva dílu, švu a poza() je v jadro.js. Kování = doplnky {typ: 'dratky', U: [[A, B, průměr, barva?]…] | u => […]}.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, J = uzel ? require('./jadro.js') : window.BRASNA, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY;
  const { dilna, hotovo, vedle, delit, pamet, ram, oblouk, konec, prstenec, uCara, vyrez, zavri, kladne, nejvetsi, mez, r3 } = J.dil, { krivka, rozdel, oko, cz } = J;
  const PI = Math.PI, vse = /./, KOV = '#c9b27a', OCEL = '#b9bcc2';

  /* ---------- pouzdro na věc tvaru krabičky: telefon, brýle ----------
     Mezi švy musí být šířka + tloušťka věci (obvod 2 × (šířka + tloušťka)), pode dnem polovina tloušťky.
     Souřadnice věci a švu: x zleva, y od ústí dolů při pohledu zepředu. */
  function obalka(p, druh) {
    const Z = dilna(p, druh), { c } = Z, { q, s, t } = c, pre = q.kon === 'prelozene', B = q.d / 2, dl = (q.d + q.vule) / 2, nad = q.klopa ? 3 : -q.vyc;
    let kul = 0; const Ws0 = q.w + q.d + q.vule;
    if (!pre && q.rohy > 1.2 * s) { kul = Math.min(q.rohy - s, dl - 0.3); if (kul < 0.8 * s) kul = 0; if (kul < q.rohy - s - 0.05) c.hlas('info', `Spodní rohy mají poloměr ${cz(kul + s, 1)} mm, do kulatějších by se obsah nevešel.`, ['rohy']); }
    const Ws = pre || kul ? Ws0 : c.nahoru(Ws0), W = Ws + 2 * s, V0 = nad + q.h + dl - s, V = pre ? Math.max(1, Math.floor((V0 - 2) / c.p + 1e-6)) * c.p : kul ? V0 : c.nahoru(V0);
    const yf = pre ? s + V0 : 0, H = pre ? yf : 2 * s + V, dno = (pre ? yf : s + V) - dl, vrch = dno - q.h, R0 = kul ? kul + s : Math.min(q.rohy, s), A = PI * t / 2, cx = W / 2;
    // vyboulení stěn podle tloušťky obsahu; nad ústím (chlopeň) už je stálé
    const nabeh = Math.min(3, dl * 0.4) / dl, naklon = 1 / (1 - nabeh / 2), boule = (x, y) => { const a = Math.min(x - s, W - s - x), b = dno + dl - y, v = mez(((a < kul && b < kul ? kul - Math.hypot(kul - a, kul - b) : Math.min(a, b)) - 0.1) / (dl - 0.1), 0, 1); return B * Math.min(1, naklon * (v < nabeh ? v * v / (2 * nabeh) : v - nabeh / 2)); };
    /* chlopeň: ze zad přes tloušťku věci dopředu */
    const kl = q.klopa, celk = q.d + 2 * t + 1, r2 = Math.min(2 + t / 2, celk / 2), A2 = PI / 2 * r2, rov = Math.max(0, celk - 2 * r2), vyk = kl ? q.klopaD + 2 * A2 + rov : 0, wf = Math.max(20, q.w - 4);
    const uk = u => [[q.klopaD, 0], [A2, -PI / 2 * u], [rov, 0], [A2, -PI / 2 * u], [yf || H, 0]], Ck = pamet(u => krivka(uk(u), { s: vyk, P: [0, 0], a: 0 })), Ct = krivka([[yf, 0], [A, -PI], [yf, 0]], { s: 0, P: [0, 0], a: 0 });
    const prst = O => { const vy = Math.min(16, q.h * 0.15), a = Math.min(14, W / 5), rr = (a * a + vy * vy) / (2 * vy), al = Math.asin(Math.min(1, a / rr)); return Q.rozdil(O, [[[cx - a, -1], [cx + a, -1], ...oblouk(cx, vy - rr, rr, PI / 2 - al, PI / 2 + al, 24)]]); };
    const vyrezat = q.vykroj && !kl, horni = O => (vyrezat ? prst(O) : O), panel = ram(0, 0, W, H, pre ? 0 : [0, 0, R0, R0]);
    // zadní díl s chlopní: koutky mezi chlopní a ramenem zaoblené, ostrý kout by se natrhl
    const sKlopou = O => { if (!kl) return O; const U = Q.sjednot(O.map(kladne), [ram(cx - wf / 2, -vyk, wf, vyk + 1, [10, 10, 0, 0])]), k = Q.odsad(Q.odsad(U, 3, true), -3, true), pas = [Q.obdelnik(cx - wf / 2 - 8, -8, wf + 16, 8.5)]; return Q.sjednot(U, Q.prunik(k, pas)); };
    const dolu = (y, h, u) => { const [a, b] = vedle(Ck(u)(y + vyk), h - t / 2); return [a, B + t / 2 + b]; };   // chlopeň: [dolů, od věci dozadu]
    let zadni, predni, predY, naPred;
    if (pre) {
      const zpet = O => O.map(r => kladne(r.map(b => [b[0], 2 * yf + A - b[1]]))), O = nejvetsi(Q.sjednot(kl ? sKlopou([panel]) : horni([panel]), [Q.obdelnik(0, yf - 0.02, W, A + 0.04)], zpet(horni([panel]))));
      const d = c.dil({ id: 'telo', nazev: 'Tělo pouzdra', O: [O.map(b => [b[0], b[1] + vyk])], ohyby: [[0, vyk + yf, W, vyk + yf], [0, vyk + yf + A, W, vyk + yf + A]].concat(kl ? [q.klopaD, vyk].map(y => [cx - wf / 2, y, cx + wf / 2, y]) : []), vrstva: 1, poza: (x, y0, h, u) => {
        const y = y0 - vyk; if (y < 0) { const [a, b] = dolu(y, h, u); return [cx - x, H / 2 - a, -b]; }
        const f = y > yf + A ? 2 * yf + A - y : y, [a, b] = vedle(Ct(y), h - t / 2 + (y > yf && y < yf + A ? 0 : boule(x, f))); return [cx - x, H / 2 - a, -t / 2 - b]; } });
      zadni = predni = d; predY = f => vyk + 2 * yf + A - f; naPred = x => W - x;
      for (const [id, x] of [['krajL', s], ['krajP', W - s]]) { const v = c.sev(id, id === 'krajL' ? 'Levý bok' : 'Pravý bok', rozdel([[x, s], [x, s + V]], c.p).b); c.clen(v, d, b => [W - b[0], predY(b[1])]); c.clen(v, d, b => [W - b[0], b[1] + vyk]); }
    } else {
      predni = c.dil({ id: 'predni', nazev: 'Přední díl', O: [nejvetsi(horni([panel]))], vrstva: 1, poza: (x, y, h) => [x - cx, H / 2 - y, h + boule(x, y)] }); predY = f => f; naPred = x => x;
      zadni = c.dil({ id: 'zadni', nazev: kl ? 'Zadní díl s klopou' : 'Zadní díl', O: [nejvetsi(sKlopou(kl ? [panel] : horni([panel]))).map(b => [b[0], b[1] + vyk])], ohyby: kl ? [q.klopaD, vyk].map(y => [cx - wf / 2, y, cx + wf / 2, y]) : [], vrstva: 1, poza: (x, y0, h, u) => { const y = y0 - vyk; if (y < 0) { const [a, b] = dolu(y, h, u); return [cx - x, H / 2 - a, -b]; } return [cx - x, H / 2 - y, -h - boule(x, y)]; } });
      const v = c.sev('obvod', 'Obvod', rozdel(uCara(s, s, s + Ws, s + V, kul), c.p, kul ? { rohy: [] } : {}).b); c.clen(v, predni); c.clen(v, zadni, b => [W - b[0], b[1] + vyk]);
    }
    const kroky = (a, b, d) => { const n = Math.max(2, Math.ceil((b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); }, gx = [...kroky(s, s + dl, 4), ...kroky(W - s - dl, W - s, 4)], gy = kroky(dno, dno + dl, 4).concat(0);
    for (const d of new Set([predni, zadni])) { d.rx = gx; d.ry = (d === zadni ? gy.map(y => y + vyk).concat(kl ? delit(uk(1)) : []) : gy).concat(pre ? gy.map(predY) : [], pre ? delit([[yf, 0], [A, PI]], vyk) : []); }
    if (kl) {
      const yk = 13, dole = zadni.poza(cx, yk, 0, 1), f = H / 2 - dole[1], v = c.sev('uzaver', 'Druk nebo magnet chlopně', [[cx, 0]], { typ: 'druk' });
      if (f > dno - 12 || q.klopaD < 25) { c.hlas('chyba', 'Chlopeň nemá délku, na kterou by šel dát druk.', ['klopaD'], { text: 'Upravit chlopeň', pole: druh + '.klopaD', hodnota: Math.round(Math.max(30, Math.min(q.h * 0.4, 90))) }); Z.S.pop(); }
      else { v.cleny.push({ dil: zadni.id, od: 0, b: [[cx, yk]] }, { dil: predni.id, od: 0, b: [[naPred(cx), predY(f)]] }); zadni.kruhy.push([cx, yk, 4]); predni.kruhy.push([naPred(cx), predY(f), 4]); c.drukY = f; }
    }
    if (!kl && q.vyc > q.h * 0.5) c.hlas('varovani', 'Víc než půlka věci je venku, může vypadnout.', ['vyc']);
    if (pre && t > 2.2) c.hlas('info', 'Takhle silná kůže se dole neohne naostro. Místo ohybu zevnitř ztenčete, nebo zvolte dva díly.', ['t', 'kon']);
    c.napln({ id: 'vec', nazev: druh === 'telefon' ? 'Telefon' : 'Brýle', nosic: predni.id, O: ram(cx - q.w / 2, vrch, q.w, q.h, druh === 'telefon' ? Math.min(9, q.w / 6) : Math.min(q.w, q.h) * 0.4), h: [-B, B], T: q.d, rovna: (x, y, h) => [x - cx, H / 2 - y, h], barva: druh === 'telefon' ? '#2f3a48' : '#3a3f47' });
    c.hlas('ok', `Mezi švy je ${cz(Ws, 1)} mm. Věc ${cz(q.w)} × ${cz(q.d)} mm potřebuje na šířku ${cz(q.w + q.d, 1)} mm, protože se kůže kolem ní vyklene.`);
    c.vnitrek = { Ws, dno, vrch, dl, sevDno: pre ? yf : s + V }; c.otevira = kl;
    return hotovo(Z, p, druh, [['Hotové pouzdro', `${cz(W)} × ${cz(H)} mm`, 'naplocho, bez obsahu'], ['Obsah', `${cz(q.h)} × ${cz(q.w)} × ${cz(q.d)} mm`, kl ? 'chlopeň s drukem' : q.vyc > 0 ? `nahoře vyčnívá ${cz(-vrch, 0)} mm` : 'celý uvnitř']]);
  }
  const krokyObalky = (r, K, ma, q) => {
    const pre = q.kon === 'prelozene'; if (q.klopa) { K('Prorazte díry na druk a na chlopeň osaďte jeho první polovinu.', { nove: pre ? vse : /^zadni$/, u: 0 }); K('Pouzdro s věcí uvnitř jen sepněte svorkami, chlopeň zavřete a zkontrolujte místo druhé poloviny. Osaďte ji ještě před sešitím, potom už se dovnitř s nářadím nedostanete.', { nove: vse, napln: true, kov: true, u: 1 }); }
    if (pre) K('Místo dolního ohybu zevnitř ztenčete, navlhčete a přeložte rubem k sobě. Boky slepte jen v pruhu mezi krajem a stehem.', { nove: vse, u: q.klopa ? 0 : 1 }); else K('Oba díly slepte rubem k sobě po stranách a dole, jen v pruhu mezi krajem a stehem.', { nove: vse, u: q.klopa ? 0 : 1 });
    K(pre ? 'Sešijte oba boky od ústí dolů. První steh zdvojte přes hranu.' : 'Sešijte obvod od ústí k ústí. První a poslední steh zdvojte přes hranu.', { sevy: vse, u: q.klopa ? 0 : 1 }); K('Vložte věc zabalenou ve fólii, vlhkou kůži kolem ní vytvarujte prsty a nechte den schnout.', { napln: true, u: 1 });
  };
  const mzObalka = { t: [0.8, 3.5], roztec: [2.5, 6], kraj: [2.5, 7], w: [20, 200], h: [40, 260], d: [2, 60], vule: [0, 10], rohy: [0, 40], vyc: [0, 60], klopaD: [25, 160] }, vyObalka = { kon: ['dvoudilne', 'prelozene'] };

  /* ---------- pásek s konci ----------
     konec = {typ: 'oko', d: tyčka, trn?: otvor na trn, v0: volno za tyčkou, presah, dkr?: drát D kroužku mezi vrstvami} – přeložený rubem k sobě a sešitý
           | {typ: 'smycka', obvod, presah} – držadlo · {typ: 'spicka', tvar, dirky: [vzdálenosti od osy začátku], za, dirka}
     o.L = vzdálenost os tyček po napnutém pásku (u špičky k její hraně), dirky = vzdálenosti od osy tyčky na začátku; o.kotva: {kde: 'zac' | 'kon', P: poloha osy, a: směr}. Líc míří doleva od směru chodu. */
  function velkaSmycka(obvod, t) { let a = t, b = obvod; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (oko(m, t, t).L < obvod) a = m; else b = m; } return oko(a, t, t); }
  function pripravKonec(c, e, w) {
    const { s, t, p } = { s: c.s, t: c.t, p: c.p }; if (e.typ === 'spicka') return Object.assign({ F: 0, Fx: 0, oL: 0, stred: 0, U: () => [], boxy: [] }, e);
    const o = e.typ === 'smycka' ? velkaSmycka(e.obvod, t) : oko(e.d, t, t), slot = e.trn ? Math.max(o.L + 2 * e.trn + 3, 10) : 0, v0 = Math.max(e.v0 || 0, s + 1, slot ? (slot - o.L) / 2 + 2.4 : 0), kr = (c.q.vidlicky ? Math.floor((w - 2 * s) / p + 1e-6) * p : w - 2 * s);
    const vs = kr < p * 0.9 ? w - 2 * s : kr, boxy = [], box = (a, min) => { const n = Math.max(2, Math.ceil(min / p - 1e-6)); boxy.push([a, a + n * p]); return a + n * p; }; let konecV, bump = null;
    if (e.dkr) { const v1 = box(v0, Math.max(2 * p, e.presah * 0.45)), r = Math.max(e.dkr + 0.3, e.dkr / 2 + t / 2 + 0.3, t / 2 + 1), be = PI / 3, g = 4 * r * Math.sin(be), g1 = v1 + s; bump = { g1, g, r, be, navic: 4 * r * be - g, vyska: 2 * r * (1 - Math.cos(be)) }; konecV = box(g1 + g + s, Math.max(2 * p, e.presah * 0.45)); } else konecV = box(v0, e.presah);
    const F = konecV + s, Fx = F + (bump ? bump.navic : 0), z = bump ? bump.navic : 0, fold = v => (bump && v > bump.g1 ? (v >= bump.g1 + bump.g ? v + z : bump.g1 + (v - bump.g1) * (1 + z / bump.g)) : v);
    const ven = bump ? [[bump.r * bump.be, 1], [2 * bump.r * bump.be, -2], [bump.r * bump.be, 1]].map(([l, k]) => [l, k * bump.be]) : [];
    return Object.assign({}, e, { F, Fx, oL: o.L, stred: o.stred, dosah: o.dosah, slot, vs, boxy, bump, fold, uzky: vs < 0.6 * p, U: konc => { const V = bump ? [[F - bump.g1 - bump.g, 0], ...ven, [bump.g1, 0]] : [[F, 0]]; return konc ? o.useky(1).concat(V.slice().reverse()) : V.concat(o.useky(1)); } });
  }
  function pasek(c, o) {
    const { s, t, p } = c, Z = pripravKonec(c, o.zac, o.w0), K = pripravKonec(c, o.kon, o.w1), M = o.L - Z.stred - K.stred, xm = Z.Fx + Z.oL, xk = xm + M, Lx = xk + K.oL + K.Fx, W = Math.max(o.w0, o.w1), y0 = W / 2, osaZ = xm - Z.stred, sp = K.typ === 'spicka';
    const misto = M - Z.F - K.F; if (misto < 1) return { chyba: Math.ceil(o.L + 1 - misto) };
    const xa = xm + Z.F + 1, xb = Math.max(xa + 1, sp ? osaZ + Math.min(...K.dirky) - 6 : xk - K.F - 1), sir = x => (x <= xa ? o.w0 : x >= xb ? o.w1 : o.w0 + (o.w1 - o.w0) * (x - xa) / (xb - xa));
    const horni = [[1.5, -o.w0 / 2], [xa, -o.w0 / 2], [xb, -o.w1 / 2]], kz = Math.min(1.5, s / 3), hrot = sp ? konec(o.w1, Lx, K.tvar).map(b => [b[1], b[0] - o.w1 / 2]) : [[Lx - kz, -o.w1 / 2], [Lx, -o.w1 / 2 + kz], [Lx, o.w1 / 2 - kz], [Lx - kz, o.w1 / 2]];
    const O = kladne([[0, -o.w0 / 2 + kz], [kz, -o.w0 / 2], ...horni.slice(1), ...hrot, [xb, o.w1 / 2], [xa, o.w0 / 2], [kz, o.w0 / 2], [0, o.w0 / 2 - kz]].map(b => [b[0], b[1] + y0]));
    const tahle = (e, x) => ram(x - e.slot / 2, y0 - e.trn / 2, e.slot, e.trn, e.trn / 2), otv = []; if (Z.slot) otv.push(tahle(Z, Z.Fx + Z.oL / 2)); if (K.slot) otv.push(tahle(K, xk + K.oL / 2));
    const rz = Z.F + (o.rovneZ || 2), rk = K.F ? K.F + (o.rovneK || 2) : Math.min(5, M / 6), str = Math.max(0.1, M - rz - rk), uhel = Math.max(o.uhel || 0, -str / 14), U = [...Z.U(false), [M - str - rk, 0], [str, uhel], [rk, 0], ...(sp ? [] : K.U(true))];
    const C = krivka(U, o.kotva.kde === 'zac' ? { s: xm, P: vedle([o.kotva.P[0] + Math.cos(o.kotva.a) * Z.stred, o.kotva.P[1] + Math.sin(o.kotva.a) * Z.stred, o.kotva.a], t / 2), a: o.kotva.a } : { s: xk, P: vedle([o.kotva.P[0] - Math.cos(o.kotva.a) * K.stred, o.kotva.P[1] - Math.sin(o.kotva.a) * K.stred, o.kotva.a], t / 2), a: o.kotva.a });
    const tf = o.tf, deleni = []; for (let i = 0, n = Math.max(6, Math.ceil(Math.abs(uhel) / 0.07)); i <= n; i++) deleni.push(xk - rk - str + str * i / n);
    const d = c.dil({ id: o.id, nazev: o.nazev, kde: o.kde, O: [O, ...otv], kruhy: sp ? K.dirky.map(a => [osaZ + a, y0, K.dirka]) : [], smer: true, rx: delit(U).concat(deleni), ohyby: [Z, K].flatMap((e, i) => (e.F ? (i ? [xk, xk + K.oL] : [Z.Fx, xm]).map(x => [x, y0 - sir(x) / 2, x, y0 + sir(x) / 2]) : [])), poza: (x, y, h) => { const [a, b] = vedle(C(x), h - t / 2); return tf(a, b, y - y0); } });
    for (const [e, kon] of [[Z, 0], [K, 1]]) e.boxy.forEach(([a, b], i) => {
      const obd = rozdel([[a, -e.vs / 2], [b, -e.vs / 2], [b, e.vs / 2], [a, e.vs / 2], [a, -e.vs / 2]], p, { zavrena: true }).b, v = c.sev(o.id + (kon ? 'K' : 'Z') + (i + 1), e.nazevSvu || 'Přeložený konec', obd, { uzavreny: true, kde: o.kde });
      if (kon) { c.clen(v, d, q => [xk - q[0], y0 + q[1]]); c.clen(v, d, q => [xk + K.oL + e.fold(q[0]), y0 + q[1]]); } else { c.clen(v, d, q => [xm + q[0], y0 + q[1]]); c.clen(v, d, q => [Z.Fx - e.fold(q[0]), y0 + q[1]]); }
    });
    /* rám na konci: osa tyčky, směr ven z pásku, kolmo k líci */
    const ramy = [[Z, 0], [K, 1]].map(([e, kon]) => { if (!e.F) return null; const q = C(kon ? xk : xm), zn = kon ? 1 : -1, n = [-Math.sin(q[2]), Math.cos(q[2])], P = [q[0] + zn * Math.cos(q[2]) * e.stred - n[0] * t / 2, q[1] + zn * Math.sin(q[2]) * e.stred - n[1] * t / 2]; return (a, v, b) => tf(P[0] + zn * Math.cos(q[2]) * a + n[0] * b, P[1] + zn * Math.sin(q[2]) * a + n[1] * b, v); });
    const kruzek = (v, b0) => { const x = xm + v, q = C(x), n = [-Math.sin(q[2]), Math.cos(q[2])]; return (a, w, b) => tf(q[0] + Math.cos(q[2]) * a + n[0] * (b + b0), q[1] + Math.sin(q[2]) * a + n[1] * (b + b0), w); };
    return { d, Z, K, C, tf, W, xm, xk, Lx, M, osaZ, sir, ramy, kruzek, misto, prvni: sp ? osaZ + K.dirky[0] - xm - Z.F : 0 };
  }
  /* kování z drátů */
  const prezka = (R, w, d, trn, b = 0) => { const a = w / 2 + d * 0.8, L = w * 0.95; return [[R(0, -a, b), R(0, a, b), d, KOV], [R(L, -a, b), R(L, a, b), d, KOV], [R(0, -a, b), R(L, -a, b), d, KOV], [R(0, a, b), R(L, a, b), d, KOV], [R(0, 0, b + d * 0.8), R(L + 1, 0, b + d * 0.8), Math.max(1, trn - 1), KOV]]; };
  function karabina(R, w, d) { const V = [], a = w / 2 + d * 0.8, k = [[0, -a], [0, a], [a * 0.8, a * 0.55], [a * 1.1, 0], [a * 0.8, -a * 0.55]]; k.forEach((b, i) => { const e = k[(i + 1) % k.length]; V.push([R(b[0], b[1], 0), R(e[0], e[1], 0), d, OCEL]); }); const r = Math.max(7, w * 0.42), x0 = a * 1.1 + r + d * 0.6, P = Array.from({ length: 15 }, (_, i) => { const u = PI + 0.25 + (2 * PI - 0.75) * i / 14; return [x0 + r * 1.5 * (Math.cos(u) + 1) - r + 0.5, r * Math.sin(u)]; }); for (let i = 1; i < P.length; i++) V.push([R(P[i - 1][0], P[i - 1][1], 0), R(P[i][0], P[i][1], 0), d, OCEL]); return V; }
  function dKrouzek(R, w, d) { const V = [], a = w / 2 + d, zdv = d * 1.6, n = 12; V.push([R(0, -a, 0), R(0, a, 0), d, OCEL]); let m = null; for (let i = 0; i <= n; i++) { const u = PI * i / n, b = [Math.sin(u) * a * 0.35, -a * Math.cos(u), zdv + Math.sin(u) * a * 0.8]; if (!i) V.push([R(0, -a, 0), R(b[0], b[1], b[2]), d, OCEL]); if (m) V.push([R(...m), R(...b), d, OCEL]); m = b; if (i === n) V.push([R(b[0], b[1], b[2]), R(0, a, 0), d, OCEL]); } return V; }
  const mzP = s => Math.min(s, 2.5);
  /** Kam poutka: pevné mezi přezku a první řadu stehů, posuvné na volný pásek za přehybem. */
  function mista(c, P, sp, druh) { const V = [P.Z.boxy[0][0] - mzP(c.s) - sp]; if (c.q.poutek > 1) { if (P.misto > sp + 6 && (!P.prvni || P.prvni > sp + 12)) V.push(P.Z.F + 4); else c.hlas('info', 'Posuvné poutko nemá na krátkém pásku místo, zůstalo jen pevné.', ['poutek'], { text: 'Jen jedno poutko', pole: druh + '.poutek', hodnota: 1 }); } return V; }
  /** Pevné a posuvné poutko kolem pásku u přezky; X = vzdálenost od začátku rovného úseku. */
  function poutka(c, P, w, n, sp, mista) {
    const { s, p, t } = c, ti = c.ti, pr = Math.max(9, 2 * Math.min(s, 3) + 2), N = prstenec(w + 1, 2 * t + 0.8, ti, pr), kr = Math.min(s, sp / 3), hb = Math.max(1, Math.min(sp - 2 * kr, Math.floor((sp - 2 * kr) / p + 1e-6) * p || sp - 2 * kr));
    for (let i = 0; i < Math.min(n, mista.length); i++) {
      const v = mista[i], q = P.C(P.xm + v), co = Math.cos(q[2]), si = Math.sin(q[2]), e = c.dil({ id: 'poutko' + (i + 1), nazev: 'Poutko na pásek', kde: i ? 'posuvné' : 'pevné', mat: 'B', t: ti, O: [ram(0, 0, N.L, sp, 0.5)], rx: delit(N.U), ztencit: [[0, pr], [N.L - pr, N.L]], vrstva: 0,
        poza: (a, y, h) => { const k = vedle(N.C(a), ti / 2 - h), al = v => v, sm = sp - y, b = -t - 0.4 - ti / 2 - 0.4 + k[1] + t / 2; void al; return P.tf(q[0] + co * sm - si * b, q[1] + si * sm + co * b, -k[0]); } });
      const sv = c.sev('poutko' + (i + 1), 'Konce poutka přes sebe', [[pr / 2, (sp - hb) / 2], [pr / 2, (sp + hb) / 2]], { ztenceno: true }); c.clen(sv, e); c.clen(sv, e, a => [a[0] + N.P, a[1]]);
    }
    c.poutko = { sirka: w + 1, vyska: 2 * t + 0.8 };
  }
  const uzky = (c, P, druh, w) => { if (P.Z && (P.Z.uzky || P.K.uzky)) c.hlas('chyba', `Pásek široký ${cz(w, 1)} mm je na dvě řady stehů ${cz(c.s, 1)} mm od kraje úzký.`, ['sirka'], { text: 'Rozšířit pásek', pole: druh + '.sirka', hodnota: Math.ceil(2 * c.s + 1.2 * c.p) }); };
  const stoji = (a, b, v) => [a, -v, b], lezi = (a, b, v) => [a, b, v];

  /* ---- řemínek k hodinkám: kratší díl s přezkou, delší s dírkami ---- */
  function hodinky(p) {
    const Z = dilna(p, 'hodinky'), { c } = Z, { q, s, t } = c, w0 = q.sirka - 0.5, w1 = Math.min(w0, q.prezka - 0.5), np = q.poutek, sp = q.sirkaPoutka, LK = q.kratky, delkaSmycky = q.obvod + q.vule + PI * t, LD = delkaSmycky - q.nozky - LK, posl = LD + (q.direk - 1) / 2 * q.rozestup;
    const v0 = Math.max(q.trn * 1.5 + 3, np ? sp + mzP(s) + 1 : 0), kratky = pasek(c, { id: 'kratky', nazev: 'Kratší díl', kde: 's přezkou', w0: w1, w1: w0, L: LK, zac: { typ: 'oko', d: q.tyc, trn: q.trn, v0, presah: q.prehyb, nazevSvu: 'Přehyb u přezky' }, kon: { typ: 'oko', d: q.osicka, presah: q.prehyb, nazevSvu: 'Přehyb u hodinek' }, rovneZ: np > 1 ? sp + 8 : 2, uhel: -1.15, kotva: { kde: 'kon', P: [-q.nozky / 2, 0], a: 0 }, tf: lezi });
    const dirky = Array.from({ length: q.direk }, (_, i) => LD + (i - (q.direk - 1) / 2) * q.rozestup), delsi = dirky[0] < 5 || kratky.chyba ? { chyba: 1 } : pasek(c, { id: 'delsi', nazev: 'Delší díl', kde: 's dírkami', w0, w1, L: posl + q.spicka, zac: { typ: 'oko', d: q.osicka, presah: q.prehyb, nazevSvu: 'Přehyb u hodinek' }, kon: { typ: 'spicka', tvar: q.konec, dirky, za: q.spicka, dirka: q.dirka }, uhel: -1.9, kotva: { kde: 'zac', P: [q.nozky / 2, 0], a: 0 }, tf: lezi });
    // když na jeden díl nezbývá místo ani po změně délky: kratší přehyby, pak i méně dírek a jedno poutko; délka kratšího dílu se dopočítá
    const nahradni = () => [{ prehyb: 6 }, { prehyb: 6, poutek: Math.min(np, 1) }, { prehyb: 6, poutek: Math.min(np, 1), direk: Math.min(q.direk, 5) }].map(v => { let k = LK; for (let i = 0; i < 4; i++) { const H = hodinky(Object.assign({}, p, { zkouska: true, hodinky: Object.assign({}, q, v, { kratky: k }) })).hlaseni.find(h => h.uroven === 'chyba'); if (!H) break; if (!H.oprava || H.oprava.pole !== 'hodinky.kratky') return null; k = H.oprava.hodnota; }
      const Z2 = Object.assign({}, v, { kratky: k }), zm = Object.entries(Z2).filter(([a, x]) => x !== q[a]); return { text: Z2.direk < q.direk ? 'Kratší přehyby a méně dírek' : Z2.poutek < np ? 'Kratší přehyby a jedno poutko' : 'Kratší přehyby', zmeny: Object.fromEntries(zm.map(([a, x]) => ['hodinky.' + a, x])) }; }).filter(Boolean);
    if (kratky.chyba) { Z.D.length = Z.S.length = 0; c.hlas('chyba', 'Kratší díl je krátký, přehyby na obou koncích se nevejdou vedle sebe.', ['kratky'], { text: `Prodloužit na ${cz(kratky.chyba)} mm`, pole: 'hodinky.kratky', hodnota: kratky.chyba }); Z.H[Z.H.length - 1].moznosti = nahradni; return hotovo(Z, p, 'hodinky', []); }
    // o kolik musí být kratší díl kratší, aby na delším první dírka vyšla za přehyb; jen když se na něj oba přehyby ještě vejdou
    const zh = pripravKonec(c, { typ: 'oko', d: q.osicka, presah: q.prehyb }, w0), novy = Math.floor(LK - Math.max(1, 5.05 - (dirky[0] - zh.stred - zh.F))), nejm = kratky.chyba ? Infinity : kratky.Z.stred + kratky.K.stred + kratky.Z.F + kratky.K.F + 1, oprKr = novy >= nejm ? { text: `Kratší díl ${novy} mm`, pole: 'hodinky.kratky', hodnota: novy } : undefined;
    if (delsi.chyba || delsi.prvni < 5) { Z.D.length = Z.S.length = 0; c.hlas('chyba', 'Na delší díl nezbývá délka. Zkraťte kratší díl nebo přeměřte zápěstí.', ['obvod', 'kratky'], oprKr); Z.H[Z.H.length - 1].moznosti = nahradni; return hotovo(Z, p, 'hodinky', []); }
    uzky(c, kratky, 'hodinky', w1); if (np) poutka(c, kratky, w1, np, sp, mista(c, kratky, sp, 'hodinky'));
    if (q.prezka > q.sirka) c.hlas('info', 'Přezka je širší než řemínek, bude se v ní vyklánět.', ['prezka']); if (2 * t > 4.2) c.hlas('varovani', `U hodinek jsou dvě vrstvy silné ${cz(2 * t, 1)} mm. Mezi osičku a pouzdro hodinek se nemusí vejít, konce ztenčete.`, ['t'], { text: 'Kůže 1,6 mm', pole: 'hodinky.t', hodnota: 1.6 });
    const Rh = Math.max(10, q.nozky / 2 - 4); c.doplnek({ typ: 'dratky', cast: 'kratky', U: prezka(kratky.ramy[0], w1, q.tyc, q.trn) }); c.doplnek({ typ: 'dratky', cast: 'hodinky', U: [[[0, -2, 0], [0, 7, 0], 2 * Rh, OCEL], [[0, 6, 0], [0, 7.4, 0], 2 * Rh - 5, '#f4f1e6'], [[Rh, 2.5, 0], [Rh + 3, 2.5, 0], 4.5, OCEL], [[0, 7.7, 0], [0, 7.7, -Rh * 0.6], 1.1, '#333333'], [[0, 7.7, 0], [Rh * 0.45, 7.7, Rh * 0.2], 1.4, '#333333'], ...[-1, 1].flatMap(k => [[[k * q.nozky / 2, 0, -w0 / 2 - 1], [k * q.nozky / 2, 0, w0 / 2 + 1], q.osicka, OCEL], ...[-1, 1].map(z => [[k * Rh * 0.8, 1, z * (w0 / 2 + 2)], [k * (q.nozky / 2 + 0.5), 0, z * (w0 / 2 + 2)], 3, OCEL])])] });
    c.mira = { kratky, delsi, delkaSmycky }; return hotovo(Z, p, 'hodinky', [['Kratší díl', `${cz(LK)} mm`, `od osičky k přezce, šířka ${cz(w0, 1)} → ${cz(w1, 1)} mm`], ['Delší díl', `${cz(posl + q.spicka)} mm`, `od osičky ke špičce, střední dírka na ${cz(LD)} mm`], ['Sedí na zápěstí', `${cz(q.obvod - (q.direk - 1) / 2 * q.rozestup)}–${cz(q.obvod + (q.direk - 1) / 2 * q.rozestup)} mm`, 'na střední dírku ' + cz(q.obvod) + ' mm']]);
  }
  /* ---- popruh přes rameno: pevný, nebo stavitelný na přezku ---- */
  function popruh(p) {
    const Z = dilna(p, 'popruh'), { c } = Z, { q, s } = c, w = q.sirka, sp = q.sirkaPoutka, kar = { typ: 'oko', d: q.tyc, presah: q.prehyb, nazevSvu: 'Přehyb u karabiny' }, tf = dv => (a, b, v) => [a, -v + dv, b];
    if (q.typ === 'pevny') {
      const P = pasek(c, { id: 'pas', nazev: 'Popruh', w0: w, w1: w, L: q.delka, zac: kar, kon: kar, uhel: -1.6, kotva: { kde: 'zac', P: [0, 0], a: 0.8 }, tf: tf(0) }); if (P.chyba) { c.hlas('chyba', 'Popruh je na dva přehyby krátký.', ['delka'], { text: 'Prodloužit', pole: 'popruh.delka', hodnota: P.chyba }); Z.D.length = Z.S.length = 0; return hotovo(Z, p, 'popruh', []); }
      uzky(c, P, 'popruh', w); for (const R of P.ramy) c.doplnek({ typ: 'dratky', cast: 'pas', U: karabina(R, w, q.tyc) }); c.mira = { pas: P }; return hotovo(Z, p, 'popruh', [['Délka popruhu', `${cz(q.delka)} mm`, 'mezi oky karabin'], ['Pás kůže', `${cz(P.Lx)} × ${cz(w)} mm`, 'rozvinutý']]);
    }
    const LK = q.kratky, LD = q.delka - LK, np = q.poutek, dirky = Array.from({ length: q.direk }, (_, i) => LD + (i - (q.direk - 1) / 2) * q.rozestup), posl = dirky[q.direk - 1] + q.spicka;
    const kr = pasek(c, { id: 'kratky', nazev: 'Kratší díl', kde: 's přezkou', w0: w, w1: w, L: LK, zac: { typ: 'oko', d: q.tyc, trn: q.trn, v0: Math.max(q.trn * 1.5 + 3, np ? sp + mzP(s) + 1 : 0), presah: q.prehyb, nazevSvu: 'Přehyb u přezky' }, kon: kar, rovneZ: np > 1 ? sp + 8 : 2, uhel: -0.3, kotva: { kde: 'zac', P: [0, 0], a: 0.15 }, tf: tf(w * 0.9) });
    const dl = kr.chyba || dirky[0] < 5 ? { chyba: 1 } : pasek(c, { id: 'delsi', nazev: 'Delší díl', kde: 's dírkami', w0: w, w1: w, L: posl, zac: kar, kon: { typ: 'spicka', tvar: q.konec, dirky, za: q.spicka, dirka: q.dirka }, uhel: -1.2, kotva: { kde: 'zac', P: [0, 0], a: 0.6 }, tf: tf(-w * 0.9) });
    if (kr.chyba || dl.chyba || dl.prvni < 10) { Z.D.length = Z.S.length = 0; if (kr.chyba) c.hlas('chyba', 'Kratší díl je krátký, přehyby na obou koncích se nevejdou vedle sebe.', ['kratky'], { text: `Prodloužit na ${cz(kr.chyba)} mm`, pole: 'popruh.kratky', hodnota: kr.chyba }); else c.hlas('chyba', 'Na delší díl s dírkami nezbývá délka.', ['delka', 'kratky'], { text: 'Prodloužit popruh', pole: 'popruh.delka', hodnota: Math.ceil(LK + 2 * q.prehyb + 80 + q.direk * q.rozestup) }); return hotovo(Z, p, 'popruh', []); }
    uzky(c, kr, 'popruh', w); if (np) poutka(c, kr, w, np, sp, mista(c, kr, sp, 'popruh')); c.doplnek({ typ: 'dratky', cast: 'kratky', U: prezka(kr.ramy[0], w, q.tyc, q.trn) }); c.doplnek({ typ: 'dratky', cast: 'kratky', U: karabina(kr.ramy[1], w, q.tyc) }); c.doplnek({ typ: 'dratky', cast: 'delsi', U: karabina(dl.ramy[0], w, q.tyc) });
    c.mira = { kratky: kr, delsi: dl }; const kj = (q.direk - 1) / 2 * q.rozestup; return hotovo(Z, p, 'popruh', [['Délka popruhu', `${cz(q.delka - kj)}–${cz(q.delka + kj)} mm`, 'mezi oky karabin'], ['Delší díl', `${cz(dl.Lx)} × ${cz(w)} mm`, 'rozvinutý'], ['Kratší díl', `${cz(kr.Lx)} × ${cz(w)} mm`, 's přezkou']]);
  }
  /* ---- obojek: přezka, D kroužek mezi vrstvami, dírky ---- */
  function obojek(p) {
    const Z = dilna(p, 'obojek'), { c } = Z, { q, s, t } = c, w = q.sirka, sp = q.sirkaPoutka, np = q.poutek, str = q.obvod + PI * t, dirky = Array.from({ length: q.direk }, (_, i) => str + (i - (q.direk - 1) / 2) * q.rozestup), L = dirky[q.direk - 1] + q.spicka;
    const P = pasek(c, { id: 'pas', nazev: 'Obojek', w0: w, w1: w, L, zac: { typ: 'oko', d: q.tyc, trn: q.trn, v0: Math.max(q.trn * 1.5 + 3, np ? sp + mzP(s) + 1 : 0), presah: q.prehyb, dkr: q.krouzek, nazevSvu: 'Přehyb u přezky a kroužku' }, kon: { typ: 'spicka', tvar: q.konec, dirky, za: q.spicka, dirka: q.dirka }, rovneZ: np > 1 ? sp + 8 : 2, uhel: -2 * PI * 0.86, kotva: { kde: 'zac', P: [0, 0], a: 0 }, tf: stoji });
    if (P.chyba || P.prvni < 8) { Z.D.length = Z.S.length = 0; const o = P.chyba ? q.obvod + P.chyba - L + L - dirky[0] + 10 : q.obvod + 9 - P.prvni; c.hlas('chyba', 'Obojek je na přezku, kroužek a dírky krátký.', ['obvod', 'direk'], { text: 'Nejkratší možný', pole: 'obojek.obvod', hodnota: Math.ceil(o) }); return hotovo(Z, p, 'obojek', []); }
    uzky(c, P, 'obojek', w); if (np) poutka(c, P, w, np, sp, mista(c, P, sp, 'obojek'));
    const b = P.Z.bump; c.doplnek({ typ: 'dratky', cast: 'pas', U: prezka(P.ramy[0], w, q.tyc, q.trn) }); c.doplnek({ typ: 'dratky', cast: 'pas', U: dKrouzek(P.kruzek(b.g1 + b.g / 2, -t / 2 - q.krouzek / 2 - 0.1), w, q.krouzek) });
    c.mira = { pas: P, str }; const kj = (q.direk - 1) / 2 * q.rozestup; c.hlas('info', 'Pevnost v tahu stránka nepočítá. U silného psa švy u přezky a kroužku zdvojte nýtem.', []);
    return hotovo(Z, p, 'obojek', [['Sedí na obvod', `${cz(q.obvod - kj)}–${cz(q.obvod + kj)} mm`, 'na střední dírku ' + cz(q.obvod) + ' mm'], ['Pás kůže', `${cz(P.Lx)} × ${cz(w)} mm`, `D kroužek s vnitřní šířkou aspoň ${cz(Math.ceil(w + 1))} mm`]]);
  }
  /* ---- vodítko: karabina a držadlo ---- */
  function voditko(p) {
    const Z = dilna(p, 'voditko'), { c } = Z, { q } = c, w = q.sirka, vs = velkaSmycka(q.ruka, c.t), P = pasek(c, { id: 'pas', nazev: 'Vodítko', w0: w, w1: w, L: q.delka - vs.dosah + vs.stred, zac: { typ: 'oko', d: q.tyc, presah: q.prehyb, nazevSvu: 'Přehyb u karabiny' }, kon: { typ: 'smycka', obvod: q.ruka, presah: q.prehyb, nazevSvu: 'Držadlo' }, uhel: -2.6, kotva: { kde: 'zac', P: [0, 0], a: 1.3 }, tf: stoji });
    if (P.chyba) { Z.D.length = Z.S.length = 0; c.hlas('chyba', 'Vodítko je na přehyby a držadlo krátké.', ['delka'], { text: 'Prodloužit', pole: 'voditko.delka', hodnota: Math.ceil(q.delka + P.chyba) }); return hotovo(Z, p, 'voditko', []); }
    uzky(c, P, 'voditko', w); c.doplnek({ typ: 'dratky', cast: 'pas', U: karabina(P.ramy[0], w, q.tyc) }); c.mira = { pas: P, smycka: vs }; c.hlas('info', 'Pevnost v tahu stránka nepočítá. U silného psa švy zdvojte nýtem.', []);
    return hotovo(Z, p, 'voditko', [['Délka vodítka', `${cz(q.delka)} mm`, 'od karabiny po konec držadla'], ['Pás kůže', `${cz(P.Lx)} × ${cz(w)} mm`, 'rozvinutý'], ['Držadlo', `${cz(vs.L)} mm`, 'vnitřní obvod smyčky přibližně']]);
  }
  const krokyPasku = (r, K, ma, q) => {
    if (r.dily.some(d => d.kruhy.length || d.O.length > 1)) K('Prorazte dírky a otvor na trn. Hrany otvoru zabruste.', { nove: /^(pas|kratky|delsi)$/ }); if (ma('poutko')) K('Konce poutek ztenčete na polovinu, slepte přes sebe a sešijte dvěma stehy tam a zpět.', { nove: /^poutko/, sevy: /^poutko/, jen: /^poutko/ });
    K(r.druh === 'hodinky' ? 'Konce pásku, které se budou překládat, zevnitř ztenčete aspoň na polovinu. Přechod tak bude plynulý.' : 'Úplný konec každého přehybu zevnitř ztenčete do klínu. V ohybu kolem kování nechte kůži silnou, tam nese celý tah.', { nove: /^(pas|kratky|delsi)$/ });
    K(ma('poutko2') ? 'Navlékněte kování i obě poutka, konce navlhčete a přeložte rubem k sobě. Po sešití už poutka přes přehyb nepřetáhnete.' : ma('poutko') ? 'Navlékněte kování i pevné poutko, konce navlhčete a přeložte rubem k sobě.' : 'Navlékněte kování, konce navlhčete a přeložte rubem k sobě.', { nove: vse, kov: true }); if (r.druh === 'obojek') K('D kroužek vložte mezi vrstvy do volného místa mezi oběma švy, obloukem ven na líc.', { kov: true }); K('Přehyby slepte a sešijte dokola, poslední tři stehy zdvojte.', { sevy: vse, kov: true });
  };
  const VCH = { konec: ['spicka', 'kulaty', 'rovny'] };

  /* ---------- zápisník na gumičku: jeden kus kůže, sešity drží na gumě ve hřbetu ---------- */
  function zapisnik(p) {
    const Z = dilna(p, 'zapisnik'), { c } = Z, { q, t } = c, r = 0.5, A = PI / 2 * (r + t / 2), tl = q.vlozek * q.tlVlozky, ts = Math.max(0.5, tl + 0.5 - 2 * r), leg = q.w + q.presah, W = 2 * leg + 2 * A + ts, H = q.h + 2 * q.presah, hr = 2 * A + ts, dd = q.guma + 0.8, vejde = Math.max(2, 2 * Math.floor(((hr + 4) / (dd + 2) + 1) / 2)), m = Math.min(vejde, Math.max(2, 2 * Math.ceil(q.vlozek / 2))), od = 9, x0 = leg;
    const U = u => [[leg, 0], [A, PI / 2 * u], [ts, 0], [A, PI / 2 * u], [leg, 0]], C = pamet(u => krivka(U(u), { s: W / 2, P: [0, 0], a: 0 })), roz = Math.max(dd + 2, Math.min(6, (hr - 2) / (m - 1))), X = Array.from({ length: m }, (_, i) => W / 2 + (i - (m - 1) / 2) * roz);
    const d = c.dil({ id: 'obal', nazev: 'Obal zápisníku', O: [ram(0, 0, W, H, q.rohy)], rx: delit(U(1)), ohyby: [leg, leg + A, leg + A + ts, leg + hr].map(x => [x, 0, x, H]), kruhy: X.flatMap(x => [[x, od, dd], [x, H - od, dd]]).concat(q.zavirani ? [[W / 2, H / 2, dd]] : []), vrstva: 1, poza: (x, y, h, u) => { const [a, zz] = vedle(C(u)(W - x), t / 2 - h); return [a, H / 2 - y, zz]; } });
    // gumička: rovnoběžné prameny uvnitř hřbetu, venku krátké přeskoky
    const uvn = H - 2 * od, venku = roz * (m - 1), delkaG = m * (uvn + 2 * t) + 2 * venku, bod = (x, y, h, u) => d.poza(x, y, h, u), g = q.guma, bG = p.barvaNiti;
    c.doplnek({ typ: 'dratky', cast: 'guma', U: u => { const V = []; X.forEach((x, i) => { V.push([bod(x, od, -g / 2, u), bod(x, H - od, -g / 2, u), g, bG]); if (i) { const y = i % 2 ? H - od : od; V.push([bod(X[i - 1], y, t + g / 2, u), bod(x, y, t + g / 2, u), g, bG]); } }); V.push([bod(X[0], od, t + g / 2, u), bod(X[m - 1], od, t + g / 2, u), g, bG]); return V; } });
    const obvodZ = 2 * (leg + r + t) + 2 * (tl + 2 * t + 1); for (let i = 0; i < q.vlozek; i++) for (const zr of [0, 1]) { const o = (i + 0.5) * q.tlVlozky / 2; c.napln({ id: 'vlozka' + (i + 1) + (zr ? 'P' : 'L'), nazev: 'Sešit', nosic: 'obal', O: ram(zr ? W - leg + 0.5 : leg - q.w - 0.5, q.presah, q.w, q.h, 2), h: [-o - q.tlVlozky * 0.22, -o + q.tlVlozky * 0.22], T: q.tlVlozky / 2, barva: ['#efe6d0', '#d9dfe6', '#e6d9d3', '#dde6d6'][i % 4] }); }
    if (q.rohy > leg / 2) c.hlas('info', 'Rohy jsou hodně kulaté, papír uvnitř z nich bude koukat.', ['rohy']); if (m < q.vlozek) c.hlas('info', `Do hřbetu se vedle sebe vejdou jen ${m} prameny gumičky. Zbylé sešity k nim připojte spojovací gumičkou po dvou.`, ['vlozek', 'tlVlozky', 'guma']); if (q.vlozek > 4) c.hlas('info', 'S víc než čtyřmi sešity se zápisník špatně otevírá.', ['vlozek']);
    c.hlas('ok', `Sešity ${cz(q.w)} × ${cz(q.h)} mm mají kolem dokola ${cz(q.presah, 1)} mm kůže navíc a hřbet je široký na ${cz(tl, 1)} mm papíru.`);
    c.otevira = true; c.guma = { delka: delkaG, zaviraci: obvodZ, m, X, od }; const kus = Math.ceil((delkaG * 0.95 + 120) / 10) * 10, kus2 = Math.ceil((obvodZ * 0.9 + 80) / 10) * 10;
    return hotovo(Z, p, 'zapisnik', [['Zavřený zápisník', `${cz(leg + r + t)} × ${cz(H)} mm`, `tlustý asi ${cz(tl + 2 * t)} mm`], ['Gumička do hřbetu', `${cz(kus / 10)} cm`, `${m} prameny, i s kusem na uzel`.replace(/^(\d+) prameny/, (x, n) => (n > 4 ? n + ' pramenů' : x))], ...(q.zavirani ? [['Gumička na zavírání', `${cz(kus2 / 10)} cm`, 'ustřihněte a zkuste, guma se liší']] : [])]);
  }
  const krokyZapisniku = (r, K, ma, q) => {
    K('Podle šablony vyražte průbojníkem otvory na gumičku ve hřbetu.', { nove: vse, u: 0 }); K('Gumičku provlečte horním otvorem dovnitř, dolním ven, vedlejším zase dovnitř a tak dál. Uvnitř vzniknou rovnoběžné prameny.', { kov: true, u: 0 });
    if (q.zavirani) K('Prostředním otvorem prostrčte zevnitř smyčku gumičky na zavírání a uvnitř na ní udělejte uzel. Smyčka obejme zavřený zápisník.', { kov: true, u: 0 }); K('Oba konce vyjdou horními otvory ven na hřbet. Svažte je tam, gumičku přitom lehce napněte.', { kov: true, u: 0.4 }); K('Každý sešit otevřete uprostřed a zasuňte pod jeden pramen gumičky.', { kov: true, napln: true, u: 0.35 });
  };

  /* ---------- pytlík se stažením ---------- */
  function pytlik(p) {
    const Z = dilna(p, 'pytlik'), { c } = Z, { q, s, t } = c, tk = q.tkanice > 1 ? 2 * q.snurka : q.snurka + 1;   // dvě šňůrky jdou stejnými dírkami
    // nejmenší celý rozestup, při kterém mezi dírkami zbude dost kůže (počet dírek se zaokrouhluje, proto se zkouší)
    const ridsi = krok => { for (let h = Math.ceil(tk + 6); h <= 40; h++) if (krok(h) >= tk + 4) return { text: 'Větší rozestup', pole: 'pytlik.rozestup', hodnota: h }; return null; };
    if (q.odKraje < tk / 2 + 4) c.hlas('varovani', 'Dírky jsou blízko horního kraje, kůže se může protrhnout.', ['odKraje'], { text: `Dírky ${cz(Math.ceil(tk / 2 + 4))} mm od kraje`, pole: 'pytlik.odKraje', hodnota: Math.ceil(tk / 2 + 4) });
    if (q.typ === 'kolo') {
      const R = q.prumer / 2, Rd = R - q.odKraje, pocet = h => Math.max(8, 2 * Math.round(PI * Rd / h)), n = pocet(q.rozestup), D = Array.from({ length: n }, (_, i) => { const a = 2 * PI * (i + 0.5) / n; return [R + Rd * Math.sin(a), R - Rd * Math.cos(a), tk]; }), krokD = 2 * Rd * Math.sin(PI / n);
      if (krokD < tk + 4) c.hlas('chyba', 'Dírky jsou moc u sebe, kůže mezi nimi by se protrhla.', ['rozestup'], ridsi(h => 2 * Rd * Math.sin(PI / pocet(h)))
        || { text: 'Větší kolo', zmeny: { 'pytlik.prumer': Math.ceil(2 * ((tk + 4) / (2 * Math.sin(PI / 8)) + q.odKraje)) + 1, 'pytlik.rozestup': Math.ceil(tk + 6) } });   // u malého kola je dírek nejmíň osm a rozestup nic nezmění
      // stažení je jen pro obrázek: dno zůstane rovné, stěna se zvedne a nařasí tak, aby obvod zůstal stejný
      const Rb = R * 0.42, m = n / 2, poza = (x, y, h, u) => { const dx = x - R, dy = y - R, ro = Math.hypot(dx, dy) || 1e-9, a = Math.atan2(dy, dx), k = J.dil.sm(u); let r = ro, z = 0, si = 0, co = 1; if (ro > Rb && k > 0) { const om = 1.35 * k, l = ro - Rb, rr = 18 + R * 0.1, a1 = Math.min(om, l / rr); r = Rb + rr * Math.sin(a1) + Math.max(0, l - rr * a1) * Math.cos(om); z = rr * (1 - Math.cos(a1)) + Math.max(0, l - rr * a1) * Math.sin(om); si = Math.sin(a1); co = Math.cos(a1); const kr = l / (R - Rb); r -= k * kr * kr * R * 0.24; } const pom = ro / Math.max(1, r), am = pom > 1.0005 ? r * 2 * Math.sqrt(pom - 1) / m * 0.9 : 0, r2 = r + am * Math.cos(m * a) ; return [(r2 + si * h) * Math.cos(a), z - co * h, -(r2 + si * h) * Math.sin(a)]; };
      const kol = Array.from({ length: 11 }, (_, i) => 2 * R * i / 10); c.dil({ id: 'kolo', nazev: 'Kolo', O: [Q.kruh(R, R, R, 180)], rx: Array.from({ length: 41 }, (_, i) => 2 * R * i / 40), ry: Array.from({ length: 41 }, (_, i) => 2 * R * i / 40), kruhy: D, poza: (x, y, h, u) => poza(x, y, h, u) }); void kol;
      c.otevira = true; c.snura = { n, krok: krokD, obvod: 2 * PI * Rd }; const L = Math.ceil((2 * PI * Rd + 2 * q.konce) / 10) * 10; c.snura.delka = L;
      const I = Z.D[0]; c.doplnek({ typ: 'dratky', cast: 'snura', U: u => D.map((b, i) => { const e = D[(i + 1) % n], h = i % 2 ? t + q.snurka / 2 : -q.snurka / 2; return [I.poza(b[0], b[1], h, u), I.poza(e[0], e[1], h, u), q.snurka, p.barvaNiti]; }) });
      return hotovo(Z, p, 'pytlik', [['Kolo z kůže', `Ø ${cz(q.prumer)} mm`, `${n} dírek po ${cz(krokD, 1)} mm`], ['Šňůrka', q.tkanice > 1 ? `2 × ${cz(L / 10)} cm` : `${cz(L / 10)} cm`, 'po rozevření leží kolo naplocho']]);
    }
    const Ws = q.w, W = Ws + 2 * s, A = PI * t / 2, dole = Math.max(2, c.p / 2), V = c.nahoru(Math.max(3 * c.p, q.h + q.odKraje + 8 - s - dole)), H = s + V + dole, m = Math.max(2, Math.round(Ws / q.rozestup)), kr = Ws / m, yd = q.odKraje, Ct = krivka([[H, 0], [A, -PI], [H, 0]], { s: 0, P: [0, 0], a: 0 });
    const xs = Array.from({ length: m }, (_, i) => s + kr * (i + 0.5)), D = xs.flatMap(x => [[x, yd, tk], [x, 2 * H + A - yd, tk]]); if (kr < tk + 4) c.hlas('chyba', 'Dírky jsou moc u sebe, kůže mezi nimi by se protrhla.', ['rozestup'], ridsi(h => Ws / Math.max(2, Math.round(Ws / h))));   // při rozestupu aspoň tk + 4 je od švu dost daleko i krajní dírka
    const b0 = (x, f) => Math.min(10, Ws * 0.12) * Math.sin(PI * mez((x - s - 0.1) / (Ws - 0.2), 0, 1)) ** 2 * J.dil.sm((H - 1 - f) / (H * 0.5));
    const d = c.dil({ id: 'telo', nazev: 'Tělo pytlíku', O: [ram(0, 0, W, 2 * H + A, 0)], kruhy: D, rx: Array.from({ length: 21 }, (_, i) => s + Ws * i / 20), ry: delit([[H, 0], [A, PI]]).concat(Array.from({ length: 12 }, (_, i) => H * (0.5 + i / 24)), Array.from({ length: 12 }, (_, i) => H + A + H * i / 24)), ohyby: [[0, H, W, H], [0, H + A, W, H + A]], vrstva: 1, poza: (x, y, h) => { const f = y > H + A ? 2 * H + A - y : y, [a, b] = vedle(Ct(y), h - t / 2 + (y > H && y < H + A ? 0 : b0(x, f))); return [W / 2 - x, H / 2 - a, -t / 2 - b]; } });
    for (const [id, x] of [['krajL', s], ['krajP', W - s]]) { const v = c.sev(id, id === 'krajL' ? 'Levý bok' : 'Pravý bok', rozdel([[x, s], [x, s + V]], c.p).b); c.clen(v, d, b => [W - b[0], 2 * H + A - b[1]]); c.clen(v, d, b => [W - b[0], b[1]]); }
    const L = Math.ceil((2 * W + 2 * q.konce) / 10) * 10; c.snura = { n: 2 * m, krok: kr, delka: L }; c.vnitrek = { Ws, vyska: s + V - yd };
    c.doplnek({ typ: 'dratky', cast: 'snura', U: () => { const V2 = []; for (const [f, y] of [[0, yd], [1, 2 * H + A - yd]]) for (let i = 0; i + 1 < m; i++) { const h = (i + f * m) % 2 ? t + q.snurka / 2 : -q.snurka / 2; V2.push([d.poza(xs[i], y, h, 1), d.poza(xs[i + 1], y, h, 1), q.snurka, p.barvaNiti]); } return V2; } });
    if (t > 1.6) c.hlas('varovani', 'Silná kůže se při stažení nesloží. Na pytlík je vhodná měkká kůže kolem 1 mm.', ['t'], { text: 'Kůže 1 mm', pole: 'pytlik.t', hodnota: 1 });
    return hotovo(Z, p, 'pytlik', [['Pytlík naplocho', `${cz(W)} × ${cz(H)} mm`, `uvnitř ${cz(Ws)} × ${cz(s + V - yd)} mm pod šňůrku`], ['Šňůrka', q.tkanice > 1 ? `2 × ${cz(L / 10)} cm` : `${cz(L / 10)} cm`, `${J.pocet(2 * m, 'dírka', 'dírky', 'dírek')} po ${cz(kr, 1)} mm`]]);
  }
  const krokyPytliku = (r, K, ma, q) => {
    K('Průbojníkem vyražte dírky na šňůrku.', { nove: vse, u: 0 }); if (q.typ !== 'kolo') { K('Kůži přeložte rubem k sobě a boky slepte v pruhu mezi krajem a stehem. Chcete-li švy schovat dovnitř, přeložte ji lícem k sobě a hotový pytlík obraťte.', { nove: vse }); K('Sešijte oba boky odshora dolů, začátek i konec zdvojte přes hranu.', { sevy: vse }); }
    K('Šňůrku navlékejte střídavě dovnitř a ven. Dírek je sudý počet, takže oba konce vyjdou na stejné straně kůže.', { kov: true, u: 0 }); if (q.tkanice > 1) K('Druhou šňůrku navlékněte stejnými dírkami od protější strany. Pytlík se pak stahuje tahem do stran.', { kov: true, u: 0 }); K('Konce svažte nebo provlékněte korálkem a pytlík stáhněte.', { kov: true, u: 1 });
  };

  /* ---------- vlastní díl: obrys, vrstvy, šev a otvory ---------- */
  function vlastni(p) {
    const Z = dilna(p, 'vlastni'), { c } = Z, { q, s, t } = c, w = q.w, h = q.h; let O;
    if (q.tvar === 'kruh') O = Array.from({ length: 144 }, (_, i) => [w / 2 + w / 2 * Math.cos(2 * PI * i / 144), h / 2 + h / 2 * Math.sin(2 * PI * i / 144)]); else if (q.tvar === 'body') { const B = q.body.map(b => [b[0] * w, b[1] * h]); O = q.hladky ? Q.hladka(B, true, 8) : B; O = nejvetsi(Q.sjednot([kladne(O)])); if (q.rohy > 0.3 && !q.hladky) { const m = Q.odsad(Q.odsad([O], -q.rohy, true), q.rohy, true); if (m.length === 1) O = m[0]; } } else O = ram(0, 0, w, h, q.rohy);
    O = kladne(Q.zjednodus(O, 0.01)); const n = q.vrstev, ob = Q.obal([O]), diry = [], pridejDiru = (x, y) => diry.push([x, y, q.otvor]), o = q.odKraje + q.otvor / 2, mx = (ob[0] + ob[2]) / 2;
    const sikme = (x0, y0, dx, dy) => { let a = 0, b = Math.hypot(w, h); for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (Q.uvnitr([O], x0 + dx * m, y0 + dy * m)) a = m; else b = m; } return a; };
    if (q.otvory === 'stred') pridejDiru(mx, (ob[1] + ob[3]) / 2); if (q.otvory === 'nahore') pridejDiru(mx, ob[1] + o); if (q.otvory === 'rada') { const m = Math.max(2, Math.floor((ob[2] - ob[0] - 2 * o) / Math.max(q.otvor + 3, q.rozestup) + 1e-6) + 1), L = ob[2] - ob[0] - 2 * o; for (let i = 0; i < m; i++) pridejDiru(ob[0] + o + L * i / (m - 1), ob[1] + o); }
    if (q.otvory === 'rohy') for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const cx = (ob[0] + ob[2]) / 2, cy = (ob[1] + ob[3]) / 2, sx = a * (w / 2 - o), sy = b * (h / 2 - o), l = Math.hypot(sx, sy) || 1, max = sikme(cx, cy, sx / l, sy / l) - o; const k = Math.min(l, Math.max(0, max)); pridejDiru(cx + sx / l * k, cy + sy / l * k); }
    let B = null, uz = q.sev === 'dokola'; if (q.sev !== 'zadny') {
      const V = Q.kusy(Q.odsad([O], -s, false)); if (!V.length || V[0].plocha < 4 * c.p * c.p) c.hlas('chyba', 'Díl je na dvě řady stehů malý.', ['w', 'h'], { text: 'Bez švu', pole: 'vlastni.sev', hodnota: 'zadny' }); else {
        if (V.length > 1) c.hlas('varovani', 'Tvar je místy užší než dva stehy vedle sebe. Šev tam vynechá zúženou část.', ['kraj']); const r = kladne(Q.zjednodus(V[0].obrys, 0.01));
        if (uz) { const i = r.reduce((m, b, k) => (b[0] + b[1] < r[m][0] + r[m][1] ? k : m), 0); B = rozdel(zavri(r.slice(i).concat(r.slice(0, i))), c.p, { zavrena: true }).b; } else { const y1 = Q.obal([r])[1], cara = vyrez(r, b => b[1] - y1 - 0.6 * c.p); if (cara.length > 1) B = rozdel(cara, c.p).b; }
        // steh mezi dírami nesmí uříznout zářez obrysu
        if (B && B.length < 3) B = null;
      }
    }
    const zc = -(n * t) / 2, D = [];
    if (diry.some(k => !Q.uvnitr([O], k[0], k[1]) || Math.min(...O.map((a, i) => { const e = O[(i + 1) % O.length], dx = e[0] - a[0], dy = e[1] - a[1], u = mez(((k[0] - a[0]) * dx + (k[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(k[0] - a[0] - u * dx, k[1] - a[1] - u * dy); })) < k[2] / 2 + 1)) c.hlas('chyba', 'Otvor zasahuje do kraje dílu.', ['otvor', 'odKraje', 'otvory'], { text: 'Bez otvorů', pole: 'vlastni.otvory', hodnota: 'zadne' });
    if (B && diry.some(k => B.some(b => Math.hypot(b[0] - k[0], b[1] - k[1]) < k[2] / 2 + 0.7))) c.hlas('chyba', 'Otvor zasahuje do stehu.', ['otvor', 'odKraje', 'otvory'], { text: 'Bez otvorů', pole: 'vlastni.otvory', hodnota: 'zadne' });
    else if (B && diry.some(k => B.some(b => Math.hypot(b[0] - k[0], b[1] - k[1]) < k[2] / 2 + 1.5))) c.hlas('varovani', 'Otvor je moc blízko stehu.', ['odKraje', 'otvor']);
    if (Z.H.some(h => h.uroven === 'chyba')) diry.length = 0; for (let i = 0; i < n; i++) { const zad = n > 1 && i === 0, z = zc + i * t; D.push(c.dil({ id: 'vrstva' + (i + 1), nazev: n === 1 ? 'Díl' : i === n - 1 ? 'Přední díl' : zad ? 'Zadní díl' : 'Prostřední díl', O: [zad ? O.map(b => [w - b[0], b[1]]).reverse() : O], kruhy: diry.map(k => [zad ? w - k[0] : k[0], k[1], k[2]]), vrstva: i - (n - 1) / 2, poza: zad ? (x, y, h1) => [w / 2 - x, h / 2 - y, z + t - h1] : (x, y, h1) => [x - w / 2, h / 2 - y, z + h1] })); }
    c.kontury = { kraj: O, nastroj: O, posun: 0, xl: 0 };
    if (B && n > 1) { const v = c.sev('obvod', 'Obvod', B, { uzavreny: uz }); D.forEach((d, i) => c.clen(v, d, b => [n > 1 && i === 0 ? w - b[0] : b[0], b[1]])); } else if (B) { c.jednovrstvy = true; const v = c.sev('obvod', 'Ozdobný steh', B, { uzavreny: uz }); c.clen(v, D[0]); }
    return hotovo(Z, p, 'vlastni', [['Hotový díl', `${cz(ob[2] - ob[0], 1)} × ${cz(ob[3] - ob[1], 1)} mm`, n > 1 ? `${n} vrstvy, tloušťka ${cz(n * t, 1)} mm` : `tloušťka ${cz(t, 1)} mm`]]);
  }
  const krokyVlastni = (r, K, ma, q) => { if (q.otvory !== 'zadne') K('Průbojníkem vyražte otvory ve všech vrstvách zvlášť.', { nove: /1$/ }); if (q.vrstev > 1) K('Vrstvy slepte, vnější lícem ven, a po zaschnutí společně zabruste hrany.', { nove: vse }); if (r.sevy.length) K(q.vrstev > 1 ? 'Sešijte je po naznačených dírách, poslední tři stehy zdvojte.' : 'Prošijte ozdobný steh, poslední tři stehy zdvojte.', { nove: vse, sevy: vse }); };

  J.pridej('telefon', { nazev: 'Pouzdro na telefon', vychozi: { w: 75, h: 160, d: 9, vule: 1, kon: 'dvoudilne', rohy: 8, vyc: 0, vykroj: true, klopa: false, klopaD: 60 }, sit: [1.8, 1.2, 4, 4, 400, 300], meze: mzObalka, vycty: vyObalka, stavba: p => obalka(p, 'telefon'), postup: krokyObalky, uprav: p => { const v = p.telefon; v.vyc = Math.min(v.vyc, r3(v.h * 0.6)); } });
  J.pridej('bryle', { nazev: 'Pouzdro na brýle', vychozi: { w: 48, h: 158, d: 32, vule: 2, kon: 'dvoudilne', rohy: 14, vyc: 0, vykroj: false, klopa: true, klopaD: 55 }, sit: [2, 1.2, 4, 4, 500, 300], meze: mzObalka, vycty: vyObalka, stavba: p => obalka(p, 'bryle'), postup: krokyObalky, uprav: p => { const v = p.bryle; v.vyc = Math.min(v.vyc, r3(v.h * 0.6)); } });
  J.pridej('hodinky', { nazev: 'Řemínek k hodinkám', vychozi: { sirka: 20, prezka: 18, obvod: 175, nozky: 46, vule: 5, kratky: 75, osicka: 1.5, tyc: 1.8, trn: 2, prehyb: 8, direk: 7, rozestup: 6.5, spicka: 28, dirka: 2, konec: 'spicka', poutek: 2, sirkaPoutka: 6 }, sit: [1.6, 1, 3, 3, 250, 150], vycty: VCH, stavba: hodinky, postup: krokyPasku,
    meze: { t: [0.8, 2.5], ti: [0.6, 1.5], roztec: [2.5, 4], kraj: [2, 4], sirka: [14, 30], prezka: [12, 30], obvod: [120, 250], nozky: [25, 65], vule: [0, 20], kratky: [45, 120], osicka: [1, 3], tyc: [1.2, 3], trn: [1.5, 4], prehyb: [6, 20], direk: [3, 11, true], rozestup: [5, 9], spicka: [12, 45], dirka: [1.5, 3], poutek: [0, 2, true], sirkaPoutka: [5, 12] } });
  const mzPas = { t: [1.2, 5], ti: [1, 2.5], tyc: [2, 8], trn: [3, 9], prehyb: [12, 60], direk: [3, 11, true], rozestup: [12, 40], spicka: [25, 150], dirka: [2, 8], poutek: [0, 2, true], sirkaPoutka: [8, 25] };
  J.pridej('popruh', { nazev: 'Popruh přes rameno', vychozi: { typ: 'stavitelny', delka: 1100, sirka: 30, kratky: 350, tyc: 4, trn: 5, prehyb: 24, direk: 7, rozestup: 25, spicka: 90, dirka: 4.5, konec: 'spicka', poutek: 2, sirkaPoutka: 12 }, sit: [2.8, 1.6, 5, 4.5, 1100, 200], vycty: Object.assign({ typ: ['stavitelny', 'pevny'] }, VCH), meze: Object.assign({}, mzPas, { delka: [300, 1800], sirka: [12, 60], kratky: [100, 900] }), stavba: popruh, postup: krokyPasku });
  J.pridej('obojek', { nazev: 'Obojek pro psa', vychozi: { obvod: 400, sirka: 25, tyc: 3.5, trn: 4, krouzek: 3.5, prehyb: 24, direk: 5, rozestup: 20, spicka: 50, dirka: 4, konec: 'kulaty', poutek: 1, sirkaPoutka: 10 }, sit: [3, 1.6, 4, 4, 700, 100], vycty: VCH, meze: Object.assign({}, mzPas, { obvod: [180, 900], sirka: [10, 60], krouzek: [2, 7] }), stavba: obojek, postup: krokyPasku });
  J.pridej('voditko', { nazev: 'Vodítko', vychozi: { delka: 1200, sirka: 18, ruka: 320, tyc: 3.5, prehyb: 32 }, sit: [3, 1.6, 5, 4, 1600, 100], meze: { t: [1.2, 5], delka: [400, 2500], sirka: [10, 40], ruka: [200, 600], tyc: [2, 8], prehyb: [15, 80] }, stavba: voditko, postup: krokyPasku });
  const VLOZKY = { A5: [148, 210], TN: [110, 210], A6: [105, 148], pas: [89, 124], vlastni: null };
  J.pridej('zapisnik', { nazev: 'Zápisník na gumičku', vychozi: { format: 'TN', w: 110, h: 210, vlozek: 3, tlVlozky: 4, presah: 5, rohy: 6, guma: 1.5, zavirani: true }, sit: [2, 1.2, 4, 4, 400, 300], vycty: { format: Object.keys(VLOZKY) }, meze: { t: [1, 4], w: [60, 330], h: [80, 440], vlozek: [1, 6, true], tlVlozky: [1, 15], presah: [2, 20], rohy: [0, 30], guma: [0.8, 4] }, stavba: zapisnik, postup: krokyZapisniku, uprav: p => { const f = VLOZKY[p.zapisnik.format]; if (f) [p.zapisnik.w, p.zapisnik.h] = f; } });
  J.pridej('pytlik', { nazev: 'Pytlík se stažením', vychozi: { typ: 'preklad', w: 100, h: 130, prumer: 240, odKraje: 14, rozestup: 14, snurka: 3, konce: 130, tkanice: 2 }, sit: [1, 1, 4, 4, 400, 300], vycty: { typ: ['preklad', 'kolo'] }, meze: { t: [0.6, 2.5], w: [40, 400], h: [50, 400], prumer: [80, 600], odKraje: [8, 40], rozestup: [9, 40], snurka: [1.5, 6], konce: [40, 400], tkanice: [1, 2, true] }, stavba: pytlik, postup: krokyPytliku });
  const BODY = [[0, 0.2], [0.18, 0], [0.82, 0], [1, 0.2], [1, 0.8], [0.82, 1], [0.18, 1], [0, 0.8]];
  J.pridej('vlastni', { nazev: 'Vlastní díl', vychozi: { tvar: 'obdelnik', w: 110, h: 70, rohy: 10, body: BODY, hladky: false, vrstev: 2, sev: 'dokola', otvory: 'nahore', otvor: 5, odKraje: 8, rozestup: 25 }, sit: [2, 1.2, 4, 4, 300, 200], vycty: { tvar: ['obdelnik', 'kruh', 'body'], sev: ['dokola', 'bezhorni', 'zadny'], otvory: ['zadne', 'nahore', 'stred', 'rohy', 'rada'] }, meze: { t: [0.6, 6], w: [15, 900], h: [15, 900], rohy: [0, 200], vrstev: [1, 3, true], otvor: [1, 60], odKraje: [2, 100], rozestup: [5, 200] }, stavba: vlastni, postup: krokyVlastni,
    uprav: p => { const v = p.vlastni; let B = Array.isArray(v.body) ? v.body : BODY; B = B.filter(b => Array.isArray(b) && Number.isFinite(b[0]) && Number.isFinite(b[1])).map(b => [r3(mez(b[0], 0, 1)), r3(mez(b[1], 0, 1))]).slice(0, 40); v.body = B.length > 2 && Math.abs(Q.obsah(B)) > 0.03 ? B : BODY.map(b => b.slice()); } });
  J.VLOZKY = VLOZKY; J.velkaSmycka = velkaSmycka;
})();
