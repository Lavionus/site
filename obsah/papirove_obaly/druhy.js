/* ============================================================
   papirove_obaly/druhy.js – druhy obalů (stavitelé rozvinů), výchozí hodnoty, předvolby,
   sestavení modelu, měření složeného tvaru a kontroly. Bez DOM, jde require v node.
   Přídavky na tloušťku t: ohyby leží ve střední rovině materiálu, stěna z jedné vrstvy přidá
   ½ t na každé straně (rozměr mezi ohyby = vnitřní + t); každá další vrstva chlopní uvnitř
   (prachové chlopně, dno ze zámkových chlopní) ubírá celé t.
   ============================================================ */
(function (koren) {
  'use strict';
  const J = (typeof module !== 'undefined' && module.exports) ? require('./jadro.js') : koren.PAPOBAL;
  const { Dil, R, oblouk, zaobli, elipsa, zaoblenyObdelnik, dist, teziste, bbox, plochaPoly, fmt } = J;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAN = (deg) => Math.tan(deg * Math.PI / 180);

  /* ---------- společné kusy ---------- */
  // plášť ze 4 stěn: zadní | levý bok | PŘEDNÍ (kořen) | pravý bok | lepicí chlopeň (vlepí se dovnitř zadní stěny)
  function plast(d, L, W, H, t, o) {
    o = o || {};
    const xs = [0, L, L + W, 2 * L + W, 2 * L + 2 * W];
    const horni = o.horni || {}; // vlastní horní hrany (zubatý okraj): id → pole bodů zleva doprava
    const stena = (x0, x1, id) => horni[id] ? [[x0, H], ...horni[id].slice().reverse(), [x1, H]].reverse() : R(x0, 0, x1 - x0, H);
    d.p('predni', o.predniPoly || stena(xs[2], xs[3], 'predni'), { druh: 'stena', nazev: 'přední' });
    d.p('bok_l', stena(xs[1], xs[2], 'bok_l'), { rodic: 'predni', kloub: [[xs[2], 0], [xs[2], H]], uhel: 90, druh: 'stena', nazev: 'levý bok' });
    d.p('zadni', stena(xs[0], xs[1], 'zadni'), { rodic: 'bok_l', kloub: [[xs[1], 0], [xs[1], H]], uhel: 90, druh: 'stena', nazev: 'zadní' });
    d.p('bok_p', stena(xs[3], xs[4], 'bok_p'), { rodic: 'predni', kloub: [[xs[3], 0], [xs[3], H]], uhel: 90, druh: 'stena', nazev: 'pravý bok' });
    const gw = o.gw;
    if (gw > 0) {
      const e = o.lepeniOdsaz || 0, c = Math.min(gw * TAN(20), (H - 2 * e) * 0.2), x = xs[4];
      const poly = [[x, e], [x + gw, e + c], [x + gw, H - e - c], [x, H - e]];
      d.p('lepeni', poly, { rodic: 'bok_p', kloub: [[x, e], [x, H - e]], uhel: 90, vrstva: 1, faze: 1, druh: 'lepeni', nazev: 'lepicí chlopeň', potisk: false });
      const m = Math.min(1.5, gw * 0.15);
      d.lepidlo.push([[x + m, e + c + m], [x + gw - m, e + c + m], [x + gw - m, H - e - c - m], [x + m, H - e - c - m]]);
      d.spoje.push({ nazev: 'lepený spoj pláště', a: ['bok_p', [[x, 0], [x, H]]], b: ['zadni', [[0, 0], [0, H]]] });
    }
    return xs;
  }
  function sirkaLepeni(P, W, H) { return P.chlopen > 0 ? P.chlopen : clamp(Math.round(W * 0.35), 8, 15); }

  // uzávěr se zásuvnou chlopní: víko na stěně „host“, prachové chlopně na bocích, zásuvná chlopeň
  function uzaverTuck(d, xs, L, W, H, t, strana, host, P, faze0) {
    const sg = strana === 'horni' ? -1 : 1, yb = strana === 'horni' ? 0 : H;
    const x0 = host === 'zadni' ? xs[0] : xs[2];
    // víko o t kratší → zásuvná chlopeň leží těsně za čelní stěnou; u zadní stěny je navíc lepicí chlopeň → o 2t
    const dv = W - (host === 'predni' ? 2 : 1) * t;
    const z = P.zasuv > 0 ? P.zasuv : clamp(Math.round(W * 0.5), 10, 25);
    const id = strana === 'horni' ? 'vicko' : 'dno';
    const ylid = yb + sg * dv;
    d.p(id, R(x0, Math.min(yb, ylid), L, dv), { rodic: host, kloub: [[x0, yb], [x0 + L, yb]], uhel: 90, faze: faze0 + 1, druh: strana === 'horni' ? 'vicko' : 'dno', nazev: strana === 'horni' ? 'víko' : 'dno' });
    const i = Math.max(t + 0.3, 0.8), r = Math.min(z * 0.45, (L - 2 * i) * 0.25);
    let zp = [[x0, ylid], [x0 + i, ylid + sg * i], [x0 + i, ylid + sg * z], [x0 + L - i, ylid + sg * z], [x0 + L - i, ylid + sg * i], [x0 + L, ylid]];
    zp = zaobli(zp, [2, 3], r, 6);
    d.p(id + '_zasuv', zp, { rodic: id, kloub: [[x0, ylid], [x0 + L, ylid]], uhel: 90, faze: faze0 + 2, druh: 'zasuv', nazev: 'zásuvná chlopeň', potisk: false });
    if (P.zamky) { const s = Math.min(3, L * 0.08); d.rezy.push([[x0, ylid], [x0 + s, ylid]], [[x0 + L - s, ylid], [x0 + L, ylid]]); }
    // prachové chlopně na bocích
    const g = Math.max(t, 0.5) + 0.3;
    const p = Math.min(L / 2 - t - 0.5, Math.max(10, W * 0.7));
    const vstup = host === 'zadni' ? 'predni' : 'zadni'; // kudy zasouvá zásuvná chlopeň
    for (const [bid, a, b, predniStranaVpravo] of [['bok_l', xs[1], xs[2], true], ['bok_p', xs[3], xs[4], false]]) {
      const w = b - a - 2 * g;
      const velky = Math.min(p * 0.7, w * 0.45), maly = Math.min(p * 0.25, w * 0.2);
      // větší zkosení na straně, kudy se zasouvá
      const vpravo = (vstup === 'predni') === predniStranaVpravo;
      const cL = vpravo ? maly : velky, cR = vpravo ? velky : maly;
      const pts = [[a + g, yb], [a + g + cL, yb + sg * p], [b - g - cR, yb + sg * p], [b - g, yb]];
      d.p(bid + '_' + strana + '_prach', zaobli(pts, [1, 2], Math.min(3, p * 0.2), 4), { rodic: bid, kloub: [[a + g, yb], [b - g, yb]], uhel: 90, vrstva: 1, faze: faze0, druh: 'prach', nazev: 'prachová chlopeň', potisk: false });
    }
    return { dv, z, p };
  }

  // výřez pro prst (půlkruh) do horní hrany přední stěny
  function predniSPrstem(xs, H, L) {
    const rp = Math.min(9, L * 0.18, H * 0.25), cx = (xs[2] + xs[3]) / 2;
    return [[xs[2], 0], [cx - rp, 0], ...oblouk([cx - rp, 0], [cx + rp, 0], rp, 12), [cx + rp, 0], [xs[3], 0], [xs[3], H], [xs[2], H]];
  }

  // dno 1-2-3 (zásuvné zámkové) nebo automatické (crash-lock, předlepené)
  function dnoZamkove(d, xs, L, W, H, t, druh, faze0) {
    const g = Math.max(t, 0.5) + 0.3, ov = Math.min(8, W * 0.2);
    const pz = W / 2 + ov; // přední a zadní klopa
    const ps = Math.min(L / 2 - t - 0.5, 0.6 * (W - 2 * g)); // boční klopy (do délky L)
    const c = (x0, x1) => Math.min(pz * 0.3, (x1 - x0) * 0.15);
    // zadní klopa (vnější vrstva)
    {
      const x0 = xs[0], x1 = xs[1], k = c(x0, x1);
      d.p('dno_zadni', [[x0, H], [x0 + k * 0.4, H + pz], [x1 - k * 0.4, H + pz], [x1, H]], { rodic: 'zadni', kloub: [[x0, H], [x1, H]], uhel: 90, vrstva: 0, faze: faze0 + 2, druh: 'dno', nazev: 'dno', potisk: true });
    }
    // přední klopa (prostřední vrstva), u 1-2-3 s jazýčkem do zářezu zadní klopy
    {
      const x0 = xs[2], x1 = xs[3], k = Math.min(3, L * 0.05);
      let pts = [[x0, H], [x0 + k, H + pz], [x1 - k, H + pz], [x1, H]];
      if (druh === '123') {
        const tz = Math.min(10, W * 0.2), tw = L / 3, cx = (x0 + x1) / 2;
        pts = [[x0, H], [x0 + k, H + pz], [cx - tw / 2, H + pz], [cx - tw / 2 + 2, H + pz + tz], [cx + tw / 2 - 2, H + pz + tz], [cx + tw / 2, H + pz], [x1 - k, H + pz], [x1, H]];
        // zářez v zadní klopě v místě hrany přední klopy
        const cz = (xs[0] + xs[1]) / 2, yz = H + (W - pz);
        d.rezy.push([[cz - tw / 2 - 1, yz], [cz + tw / 2 + 1, yz]]);
      }
      d.p('dno_predni', pts, { rodic: 'predni', kloub: [[x0, H], [x1, H]], uhel: 90, vrstva: 1, faze: faze0 + 1, druh: 'dno', nazev: 'dno', potisk: false });
    }
    // boční klopy (vnitřní vrstva); u crash-lock s diagonálním ohybem a lepeným trojúhelníkem
    for (const [bid, a, b, predniVpravo] of [['bok_l', xs[1], xs[2], true], ['bok_p', xs[3], xs[4], false]]) {
      const w = b - a - 2 * g, k = Math.min(ps * 0.5, w * 0.25);
      const A = a + g, B = b - g;
      if (druh === 'crash' && ps < w - k - 1) {
        // trojúhelník u přední stěny (lepí se na přední klopu), diagonála 45°
        if (predniVpravo) {
          d.p(bid + '_dno', [[A, H], [B, H], [B - ps, H + ps], [A + k, H + ps]], { rodic: bid, kloub: [[A, H], [B, H]], uhel: 90, vrstva: 2, faze: faze0, druh: 'dno', nazev: 'boční klopa dna', potisk: false });
          d.p(bid + '_dno_troj', [[B, H], [B, H + ps], [B - ps, H + ps]], { rodic: bid + '_dno', kloub: [[B, H], [B - ps, H + ps]], uhel: 0, typ: 'udoli', vrstva: 2, faze: faze0, druh: 'lepeni', nazev: 'lepený trojúhelník', potisk: false });
          d.lepidlo.push([[B - 1, H + 2.4], [B - 1, H + ps - 1], [B - ps + 2.4, H + ps - 1]]);
        } else {
          d.p(bid + '_dno', [[A, H], [B, H], [B - k, H + ps], [A + ps, H + ps]], { rodic: bid, kloub: [[A, H], [B, H]], uhel: 90, vrstva: 2, faze: faze0, druh: 'dno', nazev: 'boční klopa dna', potisk: false });
          d.p(bid + '_dno_troj', [[A, H], [A + ps, H + ps], [A, H + ps]], { rodic: bid + '_dno', kloub: [[A, H], [A + ps, H + ps]], uhel: 0, typ: 'udoli', vrstva: 2, faze: faze0, druh: 'lepeni', nazev: 'lepený trojúhelník', potisk: false });
          d.lepidlo.push([[A + 1, H + 2.4], [A + ps - 2.4, H + ps - 1], [A + 1, H + ps - 1]]);
        }
      } else {
        d.p(bid + '_dno', [[A, H], [B, H], [B - k, H + ps], [A + k, H + ps]], { rodic: bid, kloub: [[A, H], [B, H]], uhel: 90, vrstva: 2, faze: faze0, druh: 'dno', nazev: 'boční klopa dna', potisk: false });
      }
    }
    if (druh === 'crash') {
      // přední a zadní klopa se k sobě lepí v překryvu
      const x0 = xs[0], x1 = xs[1], m = 2;
      d.lepidlo.push([[x0 + L * 0.2, H + pz - 2 * ov + m], [x1 - L * 0.2, H + pz - 2 * ov + m], [x1 - L * 0.2, H + pz - m], [x0 + L * 0.2, H + pz - m]]);
    }
    return { vrstev: 2, pz, ps };
  }

  // okénko (výřez) na panelu, poloha v rámci panelu (nahoru = jak bude stát po složení)
  function okno(d, panelId, O, t, kontroly) {
    const p = d.panel(panelId);
    if (!p) return;
    const up = J.nahoruPanelu(d, panelId, t), right = [-up[1], up[0]];
    const c = teziste(p.poly);
    const bb = (() => { let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity; for (const q of p.poly) { const r = (q[0] - c[0]) * right[0] + (q[1] - c[1]) * right[1], u = (q[0] - c[0]) * up[0] + (q[1] - c[1]) * up[1]; r0 = Math.min(r0, r); r1 = Math.max(r1, r); u0 = Math.min(u0, u); u1 = Math.max(u1, u); } return { r0, r1, u0, u1 }; })();
    const sc = [c[0] + right[0] * ((bb.r0 + bb.r1) / 2 + (O.dx || 0)) + up[0] * ((bb.u0 + bb.u1) / 2 + (O.dy || 0)), c[1] + right[1] * ((bb.r0 + bb.r1) / 2 + (O.dx || 0)) + up[1] * ((bb.u0 + bb.u1) / 2 + (O.dy || 0))];
    let w = Math.max(5, O.sirka), h = O.tvar === 'kruh' ? w : Math.max(5, O.vyska);
    // okénko se musí vejít do stěny (aspoň 3 mm od okrajů) – jinak zmenšit
    const pw = bb.r1 - bb.r0 - 6, ph = bb.u1 - bb.u0 - 6;
    if (w > pw || h > ph) {
      const k0 = Math.min(pw / w, ph / h);
      if (O.tvar === 'kruh') { w = h = Math.max(5, Math.min(pw, ph)); } else { w = Math.max(5, Math.min(w, pw)); h = Math.max(5, Math.min(h, ph)); }
      kontroly.push({ u: 'warn', t: 'Okénko je větší než stěna – zmenšeno na {w} × {h} mm.', p: { w: fmt(w), h: fmt(h) } });
      void k0;
    }
    const na = (q) => [sc[0] + right[0] * q[0] - up[0] * q[1], sc[1] + right[1] * q[0] - up[1] * q[1]];
    const tvar = (w2, h2) => {
      if (O.tvar === 'kruh') return elipsa(0, 0, w2 / 2, w2 / 2, 48);
      if (O.tvar === 'oval') return elipsa(0, 0, w2 / 2, h2 / 2, 48);
      return zaoblenyObdelnik(-w2 / 2, -h2 / 2, w2, h2, O.tvar === 'obdelnik' ? 0 : (O.polomer || 5), 6);
    };
    const odOkraje = (dd) => { let m = Infinity; for (const q of dd) m = Math.min(m, J.uvnitr(q, p.poly) ? vzdObrys(q, p.poly) : -1); return m; };
    let dira = tvar(w, h).map(na);
    // nesmí zasahovat do výřezu pro prst ani k ohybům blíž než 3 mm – případně zmenšit
    for (let i = 0; i < 12 && odOkraje(dira) < 3 && Math.min(w, h) > 6; i++) { w *= 0.9; h *= 0.9; dira = tvar(w, h).map(na); if (i === 0) kontroly.push({ u: 'warn', t: 'Okénko zasahuje k okraji stěny – zmenšeno.' }); }
    d.diry.push(dira);
    const m = O.presah == null ? 8 : O.presah;
    const fol = R(-w / 2 - m, -h / 2 - m, w + 2 * m, h + 2 * m).map(na);
    d.folie.push(fol);
    d._okno = { panel: panelId, w, h, folie: [w + 2 * m, h + 2 * m] };
    // kontrola okrajů
    let minOk = Infinity; for (const q of dira) minOk = Math.min(minOk, J.uvnitr(q, p.poly) ? vzdObrys(q, p.poly) : -1);
    if (minOk < 0) kontroly.push({ u: 'chyba', t: 'Okénko přesahuje stěnu – zmenšete ho nebo posuňte.' });
    else if (minOk < 4) kontroly.push({ u: 'warn', t: 'Okénko je jen {minOk} mm od ohybu nebo okraje (doporučeno ≥ 4 mm).', p: { minOk: fmt(minOk) } });
    let folVen = false; for (const q of fol) if (!J.uvnitr(q, p.poly) && vzdObrys(q, p.poly) > 0.5) folVen = true;
    if (folVen && minOk >= 0) kontroly.push({ u: 'warn', t: 'Fólie s přesahem {m} mm sahá přes ohyb – zmenšete přesah nebo ji ořízněte.', p: { m: fmt(m) } });
  }
  function vzdObrys(q, poly) { let m = Infinity; for (let i = 0; i < poly.length; i++) m = Math.min(m, J.vzdUsecka(q, poly[i], poly[(i + 1) % poly.length])); return m; }

  // zubatý (vroubkovaný) okraj zleva doprava na y = y0, zuby výšky h směrem nahoru (−y)
  function zuby(x0, x1, y0, h) {
    const n = Math.max(2, Math.round((x1 - x0) / (h * 1.6))), s = (x1 - x0) / n, out = [];
    for (let i = 0; i < n; i++) out.push([x0 + i * s + s / 2, y0 - h]), (i < n - 1 && out.push([x0 + (i + 1) * s, y0]));
    return out;
  }

  /* ---------- 1. krabička se zásuvným víkem (tuck end) ---------- */
  function stavTuck(P, okenko) {
    const t = P.t, L = P.D + t, W = P.S + t, H = P.V + 3 * t;
    const d = new Dil('krabička', 'krabicka'), k = [];
    const gw = sirkaLepeni(P, W, H);
    const xs0 = [0, L, L + W, 2 * L + W, 2 * L + 2 * W];
    const pp = P.prst ? predniSPrstem(xs0, H, L) : null;
    const xs = plast(d, L, W, H, t, { gw, predniPoly: pp });
    const rte = P.vicko === 'rte';
    uzaverTuck(d, xs, L, W, H, t, 'dolni', rte ? 'predni' : 'zadni', P, 2);
    uzaverTuck(d, xs, L, W, H, t, 'horni', 'zadni', P, 5);
    if (P.trhaci) for (const yy of [P.trhaciV, P.trhaciV + 6]) if (yy > 3 && yy < H - 3) d.perf.push([[0, yy], [xs[4], yy]]);
    if (okenko || P.okno.zap) okno(d, P.okno.stena, P.okno, t, k);
    return { dily: [d], H, kontroly: k, mereni: merKvadr3(d, P, 'Vnitřní') };
  }

  /* ---------- 2. krabička s víkem a dnem (dvoudílná, tácky s rohovými chlopněmi) ---------- */
  function tacek(id, nazev, Di, Si, Hw, t, o) {
    const L = Di + t, W = Si + t, d = new Dil(nazev, id);
    d.p('dno', R(0, 0, L, W), { druh: 'dno', nazev: id === 'vicko' ? 'víko' : 'dno' });
    const nazvy = id === 'vicko' ? ['bok víka', 'bok víka', 'bok víka', 'bok víka'] : ['přední', 'zadní', 'levý bok', 'pravý bok'];
    d.p('predni', R(0, -Hw, L, Hw), { rodic: 'dno', kloub: [[0, 0], [L, 0]], uhel: 90, druh: 'stena', nazev: nazvy[0] });
    d.p('zadni', R(0, W, L, Hw), { rodic: 'dno', kloub: [[0, W], [L, W]], uhel: 90, druh: 'stena', nazev: nazvy[1] });
    // boky volitelně s výřezem pro prsty
    const rp = Math.min(12, W * 0.18, Hw * 0.45), cy = W / 2;
    const bokL = o.prst ? [[-Hw, 0], [0, 0], [0, W], [-Hw, W], [-Hw, cy + rp], ...oblouk([-Hw, cy + rp], [-Hw, cy - rp], rp, 12), [-Hw, cy - rp]] : R(-Hw, 0, Hw, W);
    const bokP = o.prst ? [[L, 0], [L + Hw, 0], [L + Hw, cy - rp], ...oblouk([L + Hw, cy - rp], [L + Hw, cy + rp], rp, 12), [L + Hw, cy + rp], [L + Hw, W], [L, W]] : R(L, 0, Hw, W);
    d.p('bok_l', bokL, { rodic: 'dno', kloub: [[0, 0], [0, W]], uhel: 90, druh: 'stena', nazev: nazvy[2] });
    d.p('bok_p', bokP, { rodic: 'dno', kloub: [[L, 0], [L, W]], uhel: 90, druh: 'stena', nazev: nazvy[3] });
    // rohové lepicí chlopně na koncích přední a zadní stěny (lepí se dovnitř boků)
    const e = Math.max(t, 0.5) + 0.3, fw = clamp(Math.min(15, W / 2 - 1.5), 4, 15), c = Math.min(fw * TAN(20), (Hw - 2 * e) * 0.25);
    for (const [sid, y0, y1] of [['predni', -Hw, 0], ['zadni', W, W + Hw]]) {
      for (const [x, sm] of [[0, -1], [L, 1]]) {
        const poly = [[x, y0 + e], [x + sm * fw, y0 + e + c], [x + sm * fw, y1 - e - c], [x, y1 - e]];
        d.p(sid + (sm < 0 ? '_rl' : '_rp'), poly, { rodic: sid, kloub: [[x, y0 + e], [x, y1 - e]], uhel: 90, vrstva: 1, faze: 1, druh: 'lepeni', nazev: 'rohová chlopeň', potisk: false });
        d.lepidlo.push(insetLepidlo(poly));
      }
    }
    d.spoje.push({ nazev: 'roh vlevo vpředu', a: ['predni', [[0, -Hw], [0, 0]]], b: ['bok_l', [[0, 0], [-Hw, 0]]] });
    // svět: dno vodorovně, otvor nahoru, přední stěna k pozorovateli
    d.svetZaklad = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0];
    d.stredDna = [L / 2, W / 2];
    return d;
  }
  function stavVikoDno(P) {
    const t = P.t, k = [];
    const Hw = P.V + t / 2;
    const dno = tacek('dno', 'dno', P.D, P.S, Hw, t, { prst: P.prst });
    const vule = P.vule, Dv = P.D + 2 * t + vule, Sv = P.S + 2 * t + vule;
    const hv = P.teleskop ? P.V + t : clamp(P.hloubkaVika, 5, P.V + t);
    const Hv = hv + t / 2;
    const vicko = tacek('vicko', 'víko', Dv, Sv, Hv, t, {});
    // sestavení ve 3D: víko na dně, při skládání se spouští shora
    const svet = (dil, nahoru) => (s) => {
      const c = J.mBod(dil.svetZaklad, [dil.stredDna[0], dil.stredDna[1], 0]);
      let m = J.mMul(J.mPosun(-c[0], -c[1], -c[2]), dil.svetZaklad);
      if (nahoru) {
        const zved = (1 - smooth(s, 0.7, 1)) * (Hv + 25);
        m = J.mMul(J.mPosun(0, -Hw - t / 2 - zved, 0), J.mMul([-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0], m));
      }
      return m;
    };
    dno.svet = svet(dno, false); vicko.svet = svet(vicko, true);
    if (P.okno.zap) okno(vicko, 'dno', P.okno, t, k);
    const mer = [];
    mer.push(...merKvadr3(dno, P, 'Dno – vnitřní', true));
    const dv = merTacek(dno, t), vv = merTacek(vicko, t);
    mer.push({ nazev: 'Vůle víka na délku', cil: vule, hodnota: (vv.x - t) - (dv.x + t), tol: 0.05 });
    mer.push({ nazev: 'Vůle víka na šířku', cil: vule, hodnota: (vv.z - t) - (dv.z + t), tol: 0.05 });
    if (hv < 8) k.push({ u: 'warn', t: 'Hloubka víka {hv} mm je malá – víko bude špatně držet (doporučeno ≥ 10 mm).', p: { hv: fmt(hv) } });
    if (vule < 0.3) k.push({ u: 'warn', t: 'Vůle víka pod 0,3 mm – víko půjde těžko nasadit (papír se na ohybech zvětší).' });
    return { dily: [dno, vicko], H: Hw, kontroly: k, mereni: mer, vnejsi: [P.D + 4 * t + vule, P.S + 4 * t + vule, Math.max(Hw + 1.5 * t, Hv + t)] };
  }
  function merTacek(d, t) { const m = J.merKvadr(d, t, ['stena']); return { x: m.x, z: m.y }; }
  const smooth = (s, a, b) => { const x = clamp((s - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  /* ---------- 3. krabička se zámkovým dnem ---------- */
  function stavZamek(P) {
    const t = P.t, L = P.D + t, W = P.S + t, H = P.V + t + 3 * t; // nahoře prachové (1 vrstva), dole až 2 vrstvy navíc
    const d = new Dil('krabička', 'krabicka'), k = [];
    const gw = sirkaLepeni(P, W, H);
    const xs0 = [0, L, L + W, 2 * L + W, 2 * L + 2 * W];
    const xs = plast(d, L, W, H, t, { gw, predniPoly: P.prst ? predniSPrstem(xs0, H, L) : null });
    dnoZamkove(d, xs, L, W, H, t, P.dno, 0);
    uzaverTuck(d, xs, L, W, H, t, 'horni', 'zadni', P, 4);
    if (P.trhaci) for (const yy of [P.trhaciV, P.trhaciV + 6]) if (yy > 3 && yy < H - 3) d.perf.push([[0, yy], [xs[4], yy]]);
    if (P.okno.zap) okno(d, P.okno.stena, P.okno, t, k);
    if (P.dno === 'crash') k.push({ u: 'info', t: 'Automatické dno: trojúhelníky bočních klop přilepte na přední a zadní klopu se složenou krabicí naplocho – po rozevření dno samo zapadne.' });
    return { dily: [d], H, kontroly: k, mereni: merKvadr3(d, P, 'Vnitřní') };
  }

  /* ---------- 4. pillow box (polštářek) – zakřivené ohyby ---------- */
  function stavPolstar(P) {
    const t = P.t, k = [];
    const c = P.S + t, h = (P.V + t) / 2; // průřez = čočka: dva oblouky s tětivou c a průhybem h
    const a = J.delkaOblouku(c, h);       // šířka jedné strany na rozvinu
    const Lb = P.D;                       // délka těla (mezi konci ohybových oblouků)
    const f = h * clamp(P.zakriveni || 1, 0.5, 1.6); // průhyb ohybového oblouku na konci
    const n = 16;
    const d = new Dil('polštářek', 'polstar');
    const sk = [['horni', 0, 'horní strana'], ['spodni', a, 'spodní strana']];
    for (const [id, x0, naz] of sk) {
      const x1 = x0 + a;
      const ohybH = oblouk([x0, 0], [x1, 0], -f, n);      // vyklenutý ven (−y)
      const ohybD = oblouk([x1, Lb], [x0, Lb], -f, n);    // dole ven (+y)
      d.p(id, [[x0, 0], ...ohybH, [x1, 0], [x1, Lb], ...ohybD, [x0, Lb]], { druh: 'stena', nazev: naz, rodic: id === 'horni' ? null : 'horni', kloub: id === 'horni' ? null : [[x0, 0], [x0, Lb]], uhel: 0, typ: 'hora' });
      const rezH = oblouk([x0, 0], [x1, 0], -2 * f, n), rezD = oblouk([x1, Lb], [x0, Lb], -2 * f, n);
      d.p(id + '_ch_h', [[x0, 0], ...rezH, [x1, 0], ...ohybH.slice().reverse()], { rodic: id, druh: 'chlopen', nazev: 'koncová chlopeň', typ: 'hora', uhel: 90, potisk: true });
      d.p(id + '_ch_d', [[x1, Lb], ...rezD, [x0, Lb], ...ohybD.slice().reverse()], { rodic: id, druh: 'chlopen', nazev: 'koncová chlopeň', typ: 'hora', uhel: 90, potisk: true });
    }
    // ohyb mezi stranami je skutečný (rovný), lepicí chlopeň na konci spodní strany
    const gw = P.chlopen > 0 ? P.chlopen : clamp(Math.round(a * 0.15), 8, 14), xE = 2 * a, e = Math.max(2, f * 0.3);
    d.p('lepeni', [[xE, e], [xE + gw, e + gw * 0.4], [xE + gw, Lb - e - gw * 0.4], [xE, Lb - e]], { rodic: 'spodni', kloub: [[xE, e], [xE, Lb - e]], uhel: 0, typ: 'hora', vrstva: 1, druh: 'lepeni', nazev: 'lepicí chlopeň', potisk: false });
    d.lepidlo.push([[xE + 1.5, e + gw * 0.4 + 1.5], [xE + gw - 1.5, e + gw * 0.4 + 1.5], [xE + gw - 1.5, Lb - e - gw * 0.4 - 1.5], [xE + 1.5, Lb - e - gw * 0.4 - 1.5]]);
    // vlastní 3D (ohnuté plochy) – mapování bodu rozvinu na složený tvar
    const r = (c * c / 4 + h * h) / (2 * h), alfa = Math.asin(Math.min(1, c / (2 * r)));
    const krivka = (u) => { const fi = -alfa + u / r; return [r * Math.sin(fi), r * Math.cos(fi) - (r - h)]; }; // u ∈ ⟨0,a⟩ → (X, Z≥0)
    const profil = (u) => { const s = (u / a) * 2 - 1; return Math.max(0, 1 - s * s); }; // přibližně tvar oblouku
    const g = (y) => { const s2 = (y - Lb / 2) / (Lb / 2 + f); return 1 - 0.45 * s2 * s2; }; // zúžení ke koncům
    d.vlastni3d = (q, panel) => {
      // bod rozvinu → 3D (x podél šířky, y podél délky, z tloušťka)
      let u, strana;
      if (panel.startsWith('horni')) { u = q[0]; strana = 1; }
      else if (panel.startsWith('spodni')) { u = q[0] - a; strana = -1; }
      else { u = q[0] - 2 * a; strana = 2; }
      if (strana === 2) { const [X, Z] = krivka(clamp(u, 0, a)); return [X - c / 2, q[1], Z * g(q[1]) - t]; }
      const uu = clamp(strana === 1 ? u : a - u, 0, a);
      const [X, Z0] = krivka(uu);
      const pr = profil(uu), yc0 = -f * pr, yc1 = Lb + f * pr;
      if (q[1] >= yc0 && q[1] <= yc1) return [X - c / 2, q[1], strana * Z0 * g(q[1])];
      // koncová chlopeň: od ohybu šikmo dovnitř k ose
      const konec = q[1] < yc0, yc = konec ? yc0 : yc1, dd = konec ? yc0 - q[1] : q[1] - yc1;
      const Zc = strana * Z0 * g(yc), k2 = 0.8, nn = Math.hypot(k2, 1);
      return [X - c / 2, yc + (konec ? 1 : -1) * dd * k2 / nn, Zc - strana * dd / nn * 0.9];
    };
    d.mrizka3d = [10, 18];
    d.stredRozvinu = a;
    d.svet = () => [0, 1, 0, 0, 0, 0, -1, 0, -1, 0, 0, 0]; // polštářek leží: délka vodorovně, tloušťka svisle
    if (P.V > P.S * 0.6) k.push({ u: 'warn', t: 'Polštářek je velmi bachratý (výška > 0,6 × šířka) – oblouky se budou špatně ohýbat.' });
    if (t > 0.45) k.push({ u: 'warn', t: 'Zakřivené ohyby na materiálu nad 0,45 mm praskají – použijte tenčí karton nebo je důkladně prorýhujte.' });
    const mer = [
      { nazev: 'Šířka (tětiva průřezu)', cil: P.S + t, hodnota: (() => { const p0 = krivka(0), p1 = krivka(a); return p1[0] - p0[0]; })(), tol: 0.05 },
      { nazev: 'Tloušťka uprostřed', cil: P.V + t, hodnota: 2 * krivka(a / 2)[1], tol: 0.05 },
      { nazev: 'Délka oblouku = šířka strany', cil: a, hodnota: (() => { let s = 0, p = krivka(0); for (let i = 1; i <= 200; i++) { const q = krivka(a * i / 200); s += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return s; })(), tol: 0.05 }
    ];
    return { dily: [d], H: Lb, kontroly: k, mereni: mer, vnejsi: [P.S + 2 * t, Lb + 2 * f, P.V + 2 * t] };
  }

  /* ---------- 5. gable box (se střechou a uchem) ---------- */
  function stavGable(P) {
    const t = P.t, L = P.D + t, W = P.S + t, k = [];
    const kb = P.dno === 'tuck' ? 1 : 2;
    const H = P.V + kb * t + t / 2;
    const d = new Dil('gable box', 'gable');
    const gw = sirkaLepeni(P, W, H);
    const xs = plast(d, L, W, H, t, { gw });
    if (P.dno === 'tuck') uzaverTuck(d, xs, L, W, H, t, 'dolni', 'zadni', P, 2);
    else dnoZamkove(d, xs, L, W, H, t, P.dno, 2);
    const al = clamp(P.sklon, 15, 60) * Math.PI / 180;
    const r = (W / 2 - t / 2) / Math.cos(al), hr = (W / 2) * Math.tan(al);
    const hu = Math.max(15, P.ucho);
    for (const [sid, x0] of [['predni', xs[2]], ['zadni', xs[0]]]) {
      const x1 = x0 + L;
      d.p(sid + '_strecha', R(x0, -r, L, r), { rodic: sid, kloub: [[x0, 0], [x1, 0]], uhel: 90 - P.sklon, faze: 6, druh: 'vicko', nazev: 'střecha' });
      d.p(sid + '_ucho', zaobli(R(x0, -r - hu, L, hu), [0, 1], Math.min(8, hu * 0.3), 6), { rodic: sid + '_strecha', kloub: [[x0, -r], [x1, -r]], uhel: -(90 - P.sklon), faze: 7, druh: 'ucho', nazev: 'ucho' });
      // otvor pro ruku
      const ow = Math.min(L * 0.55, 90), oh = Math.min(22, hu * 0.5), cy = -r - hu * 0.55;
      if (ow > 20 && oh > 8) d.diry.push(zaoblenyObdelnik((x0 + x1) / 2 - ow / 2, cy - oh / 2, ow, oh, oh / 2 - 0.1, 8));
      if (sid === 'predni') {
        const m = 3;
        d.lepidlo.push([[x0 + m, -r - m], [x1 - m, -r - m], [x1 - m, cy + oh / 2 + 2], [x0 + m, cy + oh / 2 + 2]]);
      }
    }
    // štíty boků s oušky (ouška se sklopí dovnitř pod střechu)
    const c = t + 0.5;
    for (const [bid, a, b] of [['bok_l', xs[1], xs[2]], ['bok_p', xs[3], xs[4]]]) {
      const xm = (a + b) / 2;
      d.p(bid + '_stit', [[a, 0], [b, 0], [xm, -hr]], { rodic: bid, kloub: [[a, 0], [b, 0]], uhel: 0, virt: true, faze: 5, druh: 'stit', nazev: 'štít' });
      // levé ouško (u hrany a) a pravé (u b); cílová rovina = střecha sousední stěny
      const sousL = bid === 'bok_l' ? 'zadni_strecha' : 'predni_strecha';
      const sousP = bid === 'bok_l' ? 'predni_strecha' : 'zadni_strecha';
      d.p(bid + '_ousko_l', [[a, 0], [xm, -hr], [a + c, -hr]], { rodic: bid + '_stit', kloub: [[a, 0], [xm, -hr]], uhel: 90, faze: 5, vrstva: 0, druh: 'prach', nazev: 'ouško', cil: { panel: sousL, bod: [a + c, -hr], odsaz: -1 }, potisk: false });
      d.p(bid + '_ousko_p', [[b, 0], [b - c, -hr], [xm, -hr]], { rodic: bid + '_stit', kloub: [[b, 0], [xm, -hr]], uhel: 90, faze: 5, vrstva: 0, druh: 'prach', nazev: 'ouško', cil: { panel: sousP, bod: [b - c, -hr], odsaz: -1 }, potisk: false });
    }
    if (P.okno.zap) okno(d, P.okno.stena, P.okno, t, k);
    const mer = merKvadr3(d, P, 'Vnitřní', false, true);
    // výška stěn nad vnitřkem dna
    const vys = paprsek(d, t, 1, 'horni_stena');
    if (vys != null) mer.push({ nazev: 'Vnitřní výška stěn (ode dna)', cil: P.V, hodnota: vys, tol: t + 0.1 });
    return { dily: [d], H, kontroly: k, mereni: mer };
  }

  /* ---------- 6. hranolová (šestiboká) krabička ---------- */
  function nUhelNaHrane(a, b, n, smer) {
    // pravidelný n-úhelník se stranou a→b; smer = +1 vlevo od a→b (y dolů: „dolů“ pro a→b doprava)
    const pts = [a, b];
    let p = b, u = J.norm2([b[0] - a[0], b[1] - a[1]]); const s = dist(a, b), ext = smer * 2 * Math.PI / n;
    for (let i = 0; i < n - 2; i++) {
      const c = Math.cos(ext), sn = Math.sin(ext);
      u = [u[0] * c - u[1] * sn, u[0] * sn + u[1] * c];
      p = [p[0] + u[0] * s, p[1] + u[1] * s]; pts.push(p);
    }
    return pts;
  }
  // chlopně na hranách mnohoúhelníku (kromě hrany kloubu), lichoběžník se zkosením, aby se sousední nepřekrývaly
  function chlopneNaHranach(d, polyId, poly, vynech, hloubka, nUhel, o) {
    const sp = Math.sign(plochaPoly(poly));
    const beta = Math.max(30, 180 / nUhel + 10) * Math.PI / 180;
    poly.forEach((a, i) => {
      if (i === vynech) return;
      const b = poly[(i + 1) % poly.length], s = dist(a, b), u = J.norm2([b[0] - a[0], b[1] - a[1]]);
      const nn = sp > 0 ? [u[1], -u[0]] : [-u[1], u[0]]; // ven z mnohoúhelníku
      let hz = hloubka, cz = hz * Math.tan(beta);
      if (cz > s * 0.42) { cz = s * 0.42; hz = Math.min(hloubka, cz / Math.tan(beta)); }
      for (let pokus = 0; pokus < 6; pokus++, hz *= 0.7, cz *= 0.7) {
        if (hz < 2) return;
        const pts = [a, [a[0] + nn[0] * hz + u[0] * cz, a[1] + nn[1] * hz + u[1] * cz], [b[0] + nn[0] * hz - u[0] * cz, b[1] + nn[1] * hz - u[1] * cz], b];
        if (d.panely.some(p => J.prekryv2d(pts, p.poly, 0.05))) continue; // zasahuje do stěny nebo jiné chlopně
        d.p(polyId + '_ch' + i, pts, Object.assign({ rodic: polyId, kloub: [a, b], uhel: 90, vrstva: 1, potisk: false }, o));
        return;
      }
    });
  }
  function stavHranol(P) {
    const t = P.t, n = Math.round(clamp(P.n, 3, 12)), k = [];
    const ap = P.S / 2 + t / 2, s = 2 * ap * Math.tan(Math.PI / n), H = P.V + t;
    const d = new Dil('hranol', 'hranol');
    const k0 = Math.floor(n / 2);
    for (let i = 0; i < n; i++) {
      const x0 = i * s;
      const o = { druh: 'stena', nazev: i === k0 ? 'přední' : 'stěna ' + (i + 1) };
      if (i < k0) Object.assign(o, { rodic: 'st' + (i + 1), kloub: [[x0 + s, 0], [x0 + s, H]], uhel: 360 / n });
      if (i > k0) Object.assign(o, { rodic: 'st' + (i - 1), kloub: [[x0, 0], [x0, H]], uhel: 360 / n });
      d.p('st' + i, R(x0, 0, s, H), o);
    }
    const gw = P.chlopen > 0 ? P.chlopen : clamp(Math.round(s * 0.3), 8, 14), xE = n * s;
    const hzD = Math.min(12, s * 0.45), hzV = Math.min(14, s * 0.5);
    // chlopně dna a víka leží uvnitř stěn ve stejné vrstvě jako lepicí chlopeň → ta je kratší (když to výška dovolí)
    const kratka = H - hzD - hzV - 2 > 10;
    const eT = kratka ? hzV + 1 : 0, eB = kratka ? hzD + 1 : 0, cg = Math.min(gw * TAN(20), (H - eT - eB) * 0.2);
    d.p('lepeni', [[xE, eT], [xE + gw, eT + cg], [xE + gw, H - eB - cg], [xE, H - eB]], { rodic: 'st' + (n - 1), kloub: [[xE, eT], [xE, H - eB]], uhel: 360 / n, vrstva: kratka ? 1 : 3, faze: 1, druh: 'lepeni', nazev: 'lepicí chlopeň', potisk: false });
    d.lepidlo.push([[xE + 1.5, eT + cg + 1.5], [xE + gw - 1.5, eT + cg + 1.5], [xE + gw - 1.5, H - eB - cg - 1.5], [xE + 1.5, H - eB - cg - 1.5]]);
    d.spoje.push({ nazev: 'lepený spoj pláště', a: ['st' + (n - 1), [[xE, 0], [xE, H]]], b: ['st0', [[0, 0], [0, H]]] });
    // dno na přední stěně (dole), víko na protější stěně (nahoře)
    const xd = k0 * s;
    const dno = nUhelNaHrane([xd + s, H], [xd, H], n, -1);
    d.p('dno', dno, { rodic: 'st' + k0, kloub: [[xd, H], [xd + s, H]], uhel: 90, faze: 2, druh: 'dno', nazev: 'dno' });
    chlopneNaHranach(d, 'dno', dno, 0, hzD, n, { faze: 3, druh: 'lepeni', nazev: 'chlopeň dna' });
    for (const p of d.panely.filter(p => p.rodic === 'dno')) d.lepidlo.push(insetLepidlo(p.poly));
    const kv = (k0 + Math.floor(n / 2)) % n, xv = kv * s;
    const vic = nUhelNaHrane([xv, 0], [xv + s, 0], n, -1);
    d.p('vicko', vic, { rodic: 'st' + kv, kloub: [[xv, 0], [xv + s, 0]], uhel: 90, faze: 4, druh: 'vicko', nazev: 'víko' });
    chlopneNaHranach(d, 'vicko', vic, 0, hzV, n, { faze: 5, druh: 'zasuv', nazev: 'zásuvná chlopeň' });
    // měření: vepsaný průměr ze vzdáleností stěn od osy
    const mat = () => J.slozenoPlne(d, t);
    const steny = () => J.panely3d(d, 1, t, mat()).filter(x => x.p.druh === 'stena');
    const mer = [
      { nazev: 'Vepsaný průměr uvnitř', cil: P.S, hodnota: (() => { const S = steny(); const c = [0, 1, 2].map(k2 => S.reduce((s2, x) => s2 + x.pts3.reduce((a2, q) => a2 + q[k2], 0) / x.pts3.length, 0) / S.length); let m = Infinity; for (const x of S) m = Math.min(m, Math.abs(J.v3dot(J.v3sub(x.pts3[0], c), x.n))); return 2 * (m - t / 2); })(), tol: 0.05 },
      { nazev: 'Vnitřní výška', cil: P.V, hodnota: paprsek(d, t, 1, 'svisle'), tol: t + 0.1 }
    ];
    return { dily: [d], H, kontroly: k, mereni: mer };
  }
  function insetLepidlo(poly) { const c = teziste(poly); return poly.map(q => [q[0] + (c[0] - q[0]) * 0.18, q[1] + (c[1] - q[1]) * 0.18]); }

  /* ---------- 7. pyramida (jehlan) ---------- */
  function stavPyramida(P) {
    const t = P.t, n = Math.round(clamp(P.n, 3, 8)), k = [];
    const ap = P.S / 2 + t / 2, s = 2 * ap * Math.tan(Math.PI / n), Rv = ap / Math.cos(Math.PI / n);
    const V = P.V;
    const d = new Dil('pyramida', 'pyramida');
    const zakl = []; for (let i = 0; i < n; i++) { const u = -Math.PI / 2 + Math.PI / n + 2 * Math.PI * i / n; zakl.push([Rv * Math.cos(u), Rv * Math.sin(u)]); }
    // spodní hrana podstavy vodorovně (pro přední stěnu)
    const rot = (() => { const a = zakl[0], b = zakl[1]; return Math.atan2(b[1] - a[1], b[0] - a[0]); })();
    d.p('podstava', zakl, { druh: 'dno', nazev: 'podstava' });
    const sl = Math.hypot(V, ap), beta = Math.atan2(V, ap) * 180 / Math.PI;
    const sp = Math.sign(plochaPoly(zakl));
    const steny = [];
    for (let i = 0; i < n; i++) {
      const a = zakl[i], b = zakl[(i + 1) % n], u = J.norm2([b[0] - a[0], b[1] - a[1]]);
      const nn = sp > 0 ? [u[1], -u[0]] : [-u[1], u[0]];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], vrch = [m[0] + nn[0] * sl, m[1] + nn[1] * sl];
      d.p('st' + i, [a, b, vrch], { rodic: 'podstava', kloub: [a, b], uhel: 180 - beta, faze: 1, druh: 'stena', nazev: 'stěna ' + (i + 1) });
      steny.push({ a, b, vrch });
    }
    // lepicí chlopně na pravé hraně každé stěny (b → vrch), lepí se dovnitř sousední stěny
    const gt = P.chlopen > 0 ? P.chlopen : clamp(Math.round(s * 0.15), 8, 12);
    for (let i = 0; i < n; i++) {
      const { b, vrch } = steny[i];
      const sous = 'st' + ((i + 1) % n);
      let h = gt, ok = false;
      for (let pokus = 0; pokus < 8 && !ok; pokus++) {
        const u = J.norm2([vrch[0] - b[0], vrch[1] - b[1]]);
        // ven ze stěny i (doprava od b→vrch, tedy od těžiště stěny)
        const tz = teziste([steny[i].a, b, vrch]); let nn = [u[1], -u[0]]; if ((tz[0] - b[0]) * nn[0] + (tz[1] - b[1]) * nn[1] > 0) nn = [-nn[0], -nn[1]];
        // zkosení tak, aby chlopeň po složení nevyčnívala ze sousední stěny (u špičky je stěna úzká)
        const L = dist(b, vrch), thV = 2 * Math.atan2(s / 2, sl), gam = Math.atan2(sl, s / 2);
        const c2 = Math.min(L * 0.45, h / Math.tan(thV) * 1.15 + 1), c1 = Math.min(L * 0.3, Math.max(h * 0.5, h / Math.tan(gam) + 1));
        const pts = [b, [b[0] + nn[0] * h + u[0] * c1, b[1] + nn[1] * h + u[1] * c1], [vrch[0] + nn[0] * h - u[0] * c2, vrch[1] + nn[1] * h - u[1] * c2], vrch];
        const sousP = d.panel(sous);
        const prek = d.panely.some(p => p.id !== 'st' + i && J.prekryv2d(pts, p.poly, 0.05));
        if (!prek && L > c1 + c2 + 5) {
          d.p('st' + i + '_ch', pts, { rodic: 'st' + i, kloub: [b, vrch], uhel: 90, faze: 2, vrstva: 0, druh: 'lepeni', nazev: 'lepicí chlopeň', cil: { panel: sous, odsaz: -1 }, potisk: false });
          d.lepidlo.push(insetLepidlo(pts));
          ok = true;
        } else h *= 0.75;
        void sousP;
      }
      if (!ok) k.push({ u: 'warn', t: 'Stěna {n}: lepicí chlopeň se nevešla (pyramida je příliš plochá) – slepte páskou.', p: { n: i + 1 } });
    }
    void rot;
    // svět: podstava vodorovně, špička nahoru
    d.svetZaklad = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0];
    d.stredDna = [0, 0];
    d.svet = () => { const c = J.mBod(d.svetZaklad, [d.stredDna[0], d.stredDna[1], 0]); return J.mMul(J.mPosun(-c[0], -c[1], -c[2]), d.svetZaklad); };
    const mer = [
      { nazev: 'Výška špičky nad podstavou', cil: V, hodnota: (() => { const P3 = J.panely3d(d, 1, t, J.slozenoPlne(d, t)); return -Math.min(...P3.filter(x => x.p.druh === 'stena').map(x => x.pts3[2][2])); })(), tol: 0.05 },
      { nazev: 'Rozptyl špiček stěn', cil: 0, hodnota: (() => { const P3 = J.panely3d(d, 1, t, J.slozenoPlne(d, t)).filter(x => x.p.druh === 'stena'); const v0 = P3[0].pts3[2]; return Math.max(...P3.map(x => Math.hypot(...J.v3sub(x.pts3[2], v0)))); })(), tol: 0.05 },
      { nazev: 'Vepsaný průměr podstavy (uvnitř)', cil: P.S, hodnota: 2 * (ap - t / 2), tol: 0.01 }
    ];
    if (beta < 35) k.push({ u: 'warn', t: 'Stěny mají sklon jen {beta}° – pyramida je plochá a chlopně se nevejdou.', p: { beta: fmt(beta, 0) } });
    return { dily: [d], H: V, kontroly: k, mereni: mer, vnejsi: [2 * Rv + t, V + t, 2 * Rv + t] };
  }

  /* ---------- 8. obálka ---------- */
  function rozmerObalky(P) {
    if (P.format === 'vlastni') return [Math.max(30, P.obW), Math.max(30, P.obH)];
    const f = J.OBALKY.find(o => o.id === P.format) || J.OBALKY[0];
    return [f.w, f.h];
  }
  function stavObalka(P) {
    const t = P.t, k = [];
    const [W0, H0] = rozmerObalky(P);
    const Wc = W0 - t, Hc = H0 - t;
    const d = new Dil('obálka', 'obalka');
    d.p('predni', R(0, 0, Wc, Hc), { druh: 'stena', nazev: 'adresní strana' });
    // boční chlopně (vrstva za přední stranou)
    const ds = clamp(Math.round(Wc * 0.11), 12, Wc / 2 - 3);
    const zk = Math.min(ds * 0.6, Hc * 0.2);
    d.p('ch_l', zaobli([[0, 0], [-ds, zk], [-ds, Hc - zk], [0, Hc]], [1, 2], Math.min(4, ds * 0.2), 4), { rodic: 'predni', kloub: [[0, 0], [0, Hc]], uhel: 180, vrstva: -1, faze: 0, druh: 'chlopen', nazev: 'boční chlopeň', potisk: false });
    d.p('ch_p', zaobli([[Wc, 0], [Wc, Hc], [Wc + ds, Hc - zk], [Wc + ds, zk]], [2, 3], Math.min(4, ds * 0.2), 4), { rodic: 'predni', kloub: [[Wc, 0], [Wc, Hc]], uhel: 180, vrstva: -1, faze: 0, druh: 'chlopen', nazev: 'boční chlopeň', potisk: false });
    // spodní chlopeň (lepí se na boční)
    const db = Math.round(Hc * 0.62), cb = Math.min(db * 0.9, Wc * 0.22);
    const sp = zaobli([[0, Hc], [Wc, Hc], [Wc - cb, Hc + db], [cb, Hc + db]], [2, 3], Math.min(6, db * 0.15), 5);
    d.p('ch_d', sp, { rodic: 'predni', kloub: [[0, Hc], [Wc, Hc]], uhel: 180, vrstva: -2, faze: 1, druh: 'chlopen', nazev: 'spodní chlopeň', potisk: true });
    // lepidlo podél šikmých hran spodní chlopně (kde leží na bočních chlopních)
    const lw = Math.min(6, ds * 0.4), ly1 = Hc + Math.min(db - 2, ds * 0.9 * db / Math.max(cb, 1));
    for (const s of [1, -1]) {
      const x0 = s > 0 ? 0 : Wc, sx = s;
      const p1 = [x0 + sx * 2, Hc + 2], p2 = [x0 + sx * (cb * (ly1 - Hc) / db), ly1];
      d.lepidlo.push([p1, p2, [p2[0] + sx * lw, p2[1]], [p1[0] + sx * lw, p1[1]]]);
    }
    // zavírací chlopeň
    let horni;
    if (P.klopa === 'rovna') { const dt = Math.round(Hc * 0.32); horni = zaobli([[0, 0], [Wc * 0.02, -dt], [Wc * 0.98, -dt], [Wc, 0]], [1, 2], Math.min(8, dt * 0.3), 6); }
    else if (P.klopa === 'zaoblena') { const dt = Math.round(Math.min(Hc * 0.42, Wc * 0.45)); horni = [[Wc, 0], [0, 0], ...oblouk([0, 0], [Wc, 0], -dt, 40)]; }
    else { const dt = Math.round(Math.min(Hc * 0.55, Wc * 0.45)); horni = zaobli([[0, 0], [Wc / 2, -dt], [Wc, 0]], [1], Math.min(10, dt * 0.25), 8); }
    d.p('ch_h', horni, { rodic: 'predni', kloub: [[0, 0], [Wc, 0]], uhel: 180, vrstva: -3, faze: 2, druh: 'vicko', nazev: 'zavírací chlopeň', potisk: true });
    if (P.lepiciPasek) {
      const ch = d.panel('ch_h'), bb = bbox(ch.poly), y = bb.miny + Math.min(10, bb.h * 0.35);
      const cl = (poly, yy) => { const xs = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((a[1] - yy) * (b[1] - yy) < 0) xs.push(a[0] + (yy - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } return xs.sort((p, q) => p - q); };
      const x1 = cl(ch.poly, y), x2 = cl(ch.poly, y + 6);
      if (x1.length >= 2 && x2.length >= 2) d.lepidlo.push([[x1[0] + 3, y], [x1[x1.length - 1] - 3, y], [x2[x2.length - 1] - 3, y + 6], [x2[0] + 3, y + 6]]);
    }
    // okénko podle DIN 680 (adresní okénko 90 × 45 mm, 20 mm zleva, 15 mm zdola) – jen DL a C6/C5 a C5
    if (P.okenkoDin) {
      if (Wc >= 150 && Hc >= 80) { const w = 90, h = 45; d.diry.push(zaoblenyObdelnik(20, Hc - 15 - h, w, h, 3, 4)); d.folie.push(R(20 - 8, Hc - 15 - h - 8, w + 16, h + 16)); d._okno = { panel: 'predni', w, h, folie: [w + 16, h + 16] }; }
      else k.push({ u: 'warn', t: 'Okénko podle DIN 680 (90 × 45 mm) se vejde jen do obálky aspoň 150 × 80 mm.' });
    }
    // kontrola normy
    const f = J.OBALKY.find(o => o.id === P.format);
    if (f) k.push({ u: 'info', t: 'Formát {nazev} = {w} × {h} mm ({zdroj}), obsah: {obsah}.', p: { nazev: f.nazev, w: f.w, h: f.h, zdroj: f.zdroj, obsah: f.obsah } });
    if (P.g > 170) k.push({ u: 'warn', t: 'Na obálku je {g} g/m² těžký papír – obvykle 80–120 g/m² (přání v obálce do 160 g/m²).', p: { g: P.g } });
    const mer = [
      { nazev: 'Šířka složené obálky', cil: W0, hodnota: merObalka(d, t).w, tol: 0.05 },
      { nazev: 'Výška složené obálky', cil: H0, hodnota: merObalka(d, t).h, tol: 0.05 },
      { nazev: 'Chlopně přesahují obálku o', cil: 0, hodnota: merObalka(d, t).presah, tol: 0.05 }
    ];
    return { dily: [d], H: Hc, kontroly: k, mereni: mer, vnejsi: [W0, H0, 4 * t] };
  }
  // složená obálka: rozměr = přední strana + t, chlopně nesmí přesahovat
  function merObalka(d, t) {
    const P3 = J.panely3d(d, 1, t, J.slozenoPlne(d, t));
    const pr = P3.find(x => x.p.id === 'predni'), bb = bbox(pr.pts3.map(q => [q[0], q[1]]));
    let presah = 0;
    for (const x of P3) for (const q of x.pts3) presah = Math.max(presah, bb.minx - q[0], q[0] - bb.maxx, bb.miny - q[1], q[1] - bb.maxy);
    return { w: bb.w + t, h: bb.h + t, presah: Math.max(0, presah) };
  }

  /* ---------- 9. obálka na CD / kartičku ---------- */
  const OBSAHY_CD = { cd: { nazev: 'CD/DVD Ø 120 mm', w: 120, h: 120 }, vizitka: { nazev: 'vizitka 90 × 50 mm', w: 90, h: 50 }, karta: { nazev: 'karta ID-1 85,6 × 54 mm (ISO/IEC 7810)', w: 85.6, h: 54 }, vlastni: { nazev: 'vlastní', w: 0, h: 0 } };
  function stavCd(P) {
    const t = P.t, k = [];
    const ob = OBSAHY_CD[P.obsah] || OBSAHY_CD.cd;
    const cw = (P.obsah === 'vlastni' ? P.obW : ob.w) + 2 * P.vuleObsah, ch = (P.obsah === 'vlastni' ? P.obH : ob.h) + 2 * P.vuleObsah;
    const Wc = cw + t, Hc = ch + t;
    const d = new Dil('obálka na ' + (P.obsah === 'cd' ? 'CD' : 'kartičku'), 'cd');
    d.p('predni', R(0, 0, Wc, Hc), { druh: 'stena', nazev: 'přední' });
    d.p('zadni', R(0, Hc, Wc, Hc), { rodic: 'predni', kloub: [[0, Hc], [Wc, Hc]], uhel: 180, vrstva: -2, faze: 1, druh: 'stena', nazev: 'zadní' });
    const ds = clamp(Math.round(Wc * 0.12), 8, 15), zk = Math.min(ds, Hc * 0.15);
    d.p('ch_l', [[0, Hc], [0, 2 * Hc], [-ds, 2 * Hc - zk], [-ds, Hc + zk]], { rodic: 'zadni', kloub: [[0, Hc], [0, 2 * Hc]], uhel: 180, vrstva: 1, faze: 0, druh: 'lepeni', nazev: 'lepicí chlopeň', potisk: false });
    d.p('ch_p', [[Wc, Hc], [Wc + ds, Hc + zk], [Wc + ds, 2 * Hc - zk], [Wc, 2 * Hc]], { rodic: 'zadni', kloub: [[Wc, Hc], [Wc, 2 * Hc]], uhel: 180, vrstva: 1, faze: 0, druh: 'lepeni', nazev: 'lepicí chlopeň', potisk: false });
    d.lepidlo.push(insetLepidlo(d.panel('ch_l').poly), insetLepidlo(d.panel('ch_p').poly));
    const dz = clamp(Math.round(Hc * 0.25), 12, 35);
    d.p('zaviraci', zaobli([[0, 0], [ds * 0.3, -dz], [Wc - ds * 0.3, -dz], [Wc, 0]], [1, 2], Math.min(10, dz * 0.35), 6), { rodic: 'predni', kloub: [[0, 0], [Wc, 0]], uhel: 180, vrstva: -3, faze: 2, druh: 'vicko', nazev: 'zavírací chlopeň' });
    if (P.okenkoCd) {
      if (P.obsah === 'cd') { const r = Math.min(50, Wc * 0.4); d.diry.push(elipsa(Wc / 2, Hc / 2, r, r, 64)); d.folie.push(R(Wc / 2 - r - 8, Hc / 2 - r - 8, 2 * r + 16, 2 * r + 16)); d._okno = { panel: 'predni', w: 2 * r, h: 2 * r, folie: [2 * r + 16, 2 * r + 16] }; }
      else { const w = Wc * 0.6, h = Hc * 0.5; d.diry.push(zaoblenyObdelnik(Wc / 2 - w / 2, Hc / 2 - h / 2, w, h, 3, 4)); d.folie.push(R(Wc / 2 - w / 2 - 6, Hc / 2 - h / 2 - 6, w + 12, h + 12)); d._okno = { panel: 'predni', w, h, folie: [w + 12, h + 12] }; }
    }
    const mer = [
      { nazev: 'Vnitřní šířka kapsy', cil: cw, hodnota: (() => { const m = J.merKvadr(d, t, ['stena']); return m.x - t; })(), tol: 0.05 },
      { nazev: 'Vnitřní výška kapsy', cil: ch, hodnota: (() => { const m = J.merKvadr(d, t, ['stena']); return m.y - t; })(), tol: 0.05 }
    ];
    k.push({ u: 'info', t: 'Obsah: {obsah}, vůle {vule} mm na každé straně.', p: { obsah: P.obsah === 'vlastni' ? fmt(P.obW) + ' × ' + fmt(P.obH) + ' mm' : ob.nazev, vule: fmt(P.vuleObsah) } });
    return { dily: [d], H: Hc, kontroly: k, mereni: mer, vnejsi: [Wc + t, Hc + t, 3 * t] };
  }

  /* ---------- 10. tubus (válec s víčky) ---------- */
  function plastValce(id, nazev, dIn, Hp, t, nPruhu, gw) {
    const d = new Dil(nazev, id);
    const C = Math.PI * (dIn + t), w = C / nPruhu, k0 = Math.floor(nPruhu / 2);
    for (let i = 0; i < nPruhu; i++) {
      const x0 = i * w, o = { druh: 'stena', nazev, skup: 'plast', virt: true };
      if (i < k0) Object.assign(o, { rodic: 'pr' + (i + 1), kloub: [[x0 + w, 0], [x0 + w, Hp]], uhel: 360 / nPruhu });
      if (i > k0) Object.assign(o, { rodic: 'pr' + (i - 1), kloub: [[x0, 0], [x0, Hp]], uhel: 360 / nPruhu });
      d.p('pr' + i, R(x0, 0, w, Hp), o);
    }
    // lepicí přesah (pokračuje v oblouku, vlepí se dovnitř prvního pruhu)
    const xE = nPruhu * w, n2 = Math.max(1, Math.round(gw / w)), w2 = gw / n2;
    for (let j = 0; j < n2; j++) {
      const x0 = xE + j * w2, rod = j === 0 ? 'pr' + (nPruhu - 1) : 'lp' + (j - 1);
      d.p('lp' + j, R(x0, 0, w2, Hp), { rodic: rod, kloub: [[x0, 0], [x0, Hp]], uhel: j === 0 ? 360 / nPruhu : 360 * w2 / C, vrstva: 1, virt: true, druh: 'lepeni', nazev: 'lepicí přesah', skup: 'lepeni', potisk: false });
    }
    d.lepidlo.push(R(xE + 1.5, 1.5, gw - 3, Hp - 3));
    d.spoje.push({ nazev: 'lepený spoj pláště', a: ['pr' + (nPruhu - 1), [[xE, 0], [xE, Hp]]], b: ['pr0', [[0, 0], [0, Hp]]] });
    d.osa = () => { // osa válce ve 3D (ve složeném stavu): střed pruhů
      const P3 = J.panely3d(d, 1, t, J.slozenoPlne(d, t)).filter(x => x.p.druh === 'stena');
      const c = [0, 0, 0]; for (const x of P3) for (const q of x.pts3) for (let k = 0; k < 3; k++) c[k] += q[k] / (P3.length * x.pts3.length);
      return c;
    };
    d.prumerMer = () => {
      const P3 = J.panely3d(d, 1, t, J.slozenoPlne(d, t)).filter(x => x.p.druh === 'stena');
      const c = d.osa(); let s = 0, n = 0;
      for (const x of P3) { const m = [(x.pts3[0][0] + x.pts3[1][0]) / 2, (x.pts3[0][2] + x.pts3[1][2]) / 2]; s += Math.hypot(m[0] - c[0], m[1] - c[2]); n++; }
      // střed pruhu leží na tětivě – přepočet na poloměr oblouku
      const r = s / n * Math.tan(Math.PI / nPruhu) / (Math.PI / nPruhu);
      return 2 * r - t;
    };
    return { d, C };
  }
  function kotoucSeZuby(id, nazev, dIn, t, nz, hz) {
    const d = new Dil(nazev, id);
    const rv = dIn / 2 - t / 2; // vrcholy mnohoúhelníku na vnitřní stěně
    const pts = []; for (let i = 0; i < nz; i++) { const u = Math.PI / 2 + Math.PI / nz + 2 * Math.PI * i / nz; pts.push([rv * Math.cos(u), rv * Math.sin(u)]); }
    d.p('kotouc', pts, { druh: 'dno', nazev });
    chlopneNaHranach(d, 'kotouc', pts, -1, hz, nz, { faze: 1, vrstva: 0, druh: 'zub', nazev: 'zoubek' });
    for (const p of d.panely.filter(p => p.rodic === 'kotouc')) d.lepidlo.push(insetLepidlo(p.poly));
    return d;
  }
  function stavTubus(P) {
    const t = P.t, k = [], nPr = 48;
    const dIn = P.S, Hp = P.V + t;
    const gw = P.chlopen > 0 ? P.chlopen : clamp(Math.round(dIn * 0.2), 8, 15);
    const nz = Math.round(clamp(P.zuby, 6, 48)), hz = clamp(P.hloubkaZubu, 4, 25);
    const { d: plastD } = plastValce('plast', 'plášť', dIn, Hp, t, nPr, gw);
    const dno = kotoucSeZuby('dno', 'dno', dIn, t, nz, hz);
    const dV = dIn + 2 * t + P.vule, hv = clamp(P.hloubkaVika, 8, P.V);
    const { d: vplast } = plastValce('vplast', 'plášť víka', dV, hv + t, t, nPr, gw);
    const vdisk = kotoucSeZuby('vdisk', 'víčko', dV, t, nz, hz);
    const dily = [plastD, dno, vplast, vdisk];
    // svět: osa svisle; plášť zůstává, kotouče vodorovně, víko nahoře
    const osaSvet = (pd) => { const c = pd.osa(); return c; };
    const py = (dd) => dd.posun ? dd.posun[1] : 0;
    plastD.svet = () => { const c = osaSvet(plastD); return J.mPosun(-c[0], -py(plastD), -c[2]); };
    const dolu = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0];   // zuby (−z) míří dolů (+y)
    const nahoru = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0]; // zuby míří nahoru (−y)
    const stredKot = (dk) => teziste(dk.panel('kotouc').poly);
    dno.svet = (s) => { const c = stredKot(dno), m = J.mMul(nahoru, J.mPosun(-c[0], -c[1], 0)); const pad = (1 - smooth(s, 0.6, 0.85)) * (hz + 30); return J.mMul(J.mPosun(0, Hp - t / 2 + pad, 0), m); };
    const zved = (s) => (1 - smooth(s, 0.8, 1)) * (hv + 30);
    vdisk.svet = (s) => { const c = stredKot(vdisk), m = J.mMul(dolu, J.mPosun(-c[0], -c[1], 0)); return J.mMul(J.mPosun(0, -t / 2 - zved(s), 0), m); };
    vplast.svet = (s) => { const c = vplast.osa(); return J.mPosun(-c[0], -t - zved(s) - py(vplast), -c[2]); };
    // pozn.: plášť víka sahá od horní hrany víčka dolů
    const mer = [
      { nazev: 'Vnitřní průměr tubusu', cil: dIn, hodnota: plastD.prumerMer(), tol: 0.1 },
      { nazev: 'Vůle víka (průměr)', cil: P.vule, hodnota: vplast.prumerMer() - (plastD.prumerMer() + 2 * t), tol: 0.1 }
    ];
    const mezera = (dIn / 2 - t / 2) * (1 - Math.cos(Math.PI / nz));
    if (mezera > Math.max(0.6, 2 * t)) k.push({ u: 'warn', t: 'Zoubky dna odstávají od stěny až o {mezera} mm – zvyšte počet zoubků (aspoň {n}).', p: { mezera: fmt(mezera), n: Math.ceil(Math.PI / Math.acos(1 - Math.max(0.6, 2 * t) / (dIn / 2))) } });
    if (hz < 5) k.push({ u: 'warn', t: 'Zoubky {hz} mm jsou krátké na lepení (doporučeno 6–12 mm).', p: { hz: fmt(hz) } });
    if (P.vule < 0.3) k.push({ u: 'warn', t: 'Vůle víka pod 0,3 mm – víčko půjde těžko nasadit.' });
    if (t > 0.5 && dIn < 40) k.push({ u: 'warn', t: 'Na průměr pod 40 mm je {t} mm silný materiál příliš tuhý – plášť se bude lámat.', p: { t: fmt(t, 2) } });
    return { dily, H: Hp, kontroly: k, mereni: mer, vnejsi: [dIn + 2 * t + P.vule + 2 * t, Hp + t, dIn + 4 * t + P.vule] };
  }

  /* ---------- 11. dárková taška a 12. sáček s bočními záhyby ---------- */
  function stavTaska(P, jeSacek) {
    const t = P.t, k = [];
    const L = P.D + t, W = P.S + t, kb = 2;
    const H = P.V + kb * t + t / 2;
    const lem = jeSacek ? (P.horni === 'zubaty' ? 0 : Math.max(0, P.lem)) : Math.max(0, P.lem);
    const d = new Dil(jeSacek ? 'sáček' : 'taška', jeSacek ? 'sacek' : 'taska');
    const W2 = W / 2;
    const xs = [0, L, L + W2, L + W, 2 * L + W, 2 * L + W + W2, 2 * L + 2 * W];
    const zub = jeSacek && P.horni === 'zubaty';
    const stena = (x0, x1) => zub ? [[x0, H], [x0, 0], ...zuby(x0, x1, 0, 4), [x1, 0], [x1, H]] : R(x0, 0, x1 - x0, H);
    // pořadí: přední (kořen) | levý bok a|b | zadní | pravý bok a|b | lepení
    const xp = [xs[0], xs[1]];
    d.p('predni', stena(xp[0], xp[1]), { druh: 'stena', nazev: 'přední' });
    d.p('bok_l_a', stena(xs[1], xs[2]), { rodic: 'predni', kloub: [[xs[1], 0], [xs[1], H]], uhel: 90, druh: 'stena', nazev: 'pravý bok', skup: 'bok_l' });
    d.p('bok_l_b', stena(xs[2], xs[3]), { rodic: 'bok_l_a', kloub: [[xs[2], 0], [xs[2], H]], uhel: 0, typ: 'udoli', druh: 'stena', nazev: 'pravý bok', skup: 'bok_l' });
    d.p('zadni', stena(xs[3], xs[4]), { rodic: 'bok_l_b', kloub: [[xs[3], 0], [xs[3], H]], uhel: 90, druh: 'stena', nazev: 'zadní' });
    d.p('bok_p_a', stena(xs[4], xs[5]), { rodic: 'zadni', kloub: [[xs[4], 0], [xs[4], H]], uhel: 90, druh: 'stena', nazev: 'levý bok', skup: 'bok_p' });
    d.p('bok_p_b', stena(xs[5], xs[6]), { rodic: 'bok_p_a', kloub: [[xs[5], 0], [xs[5], H]], uhel: 0, typ: 'udoli', druh: 'stena', nazev: 'levý bok', skup: 'bok_p' });
    const gw = sirkaLepeni(P, W, H), xE = xs[6], cg = Math.min(gw * TAN(15), H * 0.1);
    d.p('lepeni', [[xE, 0], [xE + gw, cg], [xE + gw, H - cg], [xE, H]], { rodic: 'bok_p_b', kloub: [[xE, 0], [xE, H]], uhel: 90, vrstva: 1, faze: 1, druh: 'lepeni', nazev: 'lepicí chlopeň', potisk: false });
    d.lepidlo.push([[xE + 1.5, cg + 1.5], [xE + gw - 1.5, cg + 1.5], [xE + gw - 1.5, H - cg - 1.5], [xE + 1.5, H - cg - 1.5]]);
    d.spoje.push({ nazev: 'lepený spoj pláště', a: ['bok_p_b', [[xE, 0], [xE, H]]], b: ['predni', [[0, 0], [0, H]]] });
    // horní lem (přehnutý dovnitř o 180°)
    if (lem > 0 && !zub) {
      const ids = [['predni', 0, 1], ['bok_l_a', 1, 2], ['bok_l_b', 2, 3], ['zadni', 3, 4], ['bok_p_a', 4, 5], ['bok_p_b', 5, 6]];
      for (const [sid, i0, i1] of ids) d.p(sid + '_lem', R(xs[i0], -lem, xs[i1] - xs[i0], lem), { rodic: sid, kloub: [[xs[i0], 0], [xs[i1], 0]], uhel: 180, vrstva: -2, faze: 4, druh: 'lem', nazev: 'lem', potisk: false });
    }
    // ucha
    if (!jeSacek && lem > 0) {
      for (const [x0, x1] of [[xs[0], xs[1]], [xs[3], xs[4]]]) {
        const cx = (x0 + x1) / 2;
        if (P.ucha === 'otvory') {
          const ow = Math.min(L * 0.45, 90), oh = Math.min(22, lem * 0.55);
          if (ow < 30 || oh < 10) { k.push({ u: 'warn', t: 'Výsekové ucho se nevejde – zvětšete lem (aspoň 25 mm) nebo šířku.' }); break; }
          for (const s of [-1, 1]) d.diry.push(zaoblenyObdelnik(cx - ow / 2, s * lem / 2 - oh / 2, ow, oh, oh / 2 - 0.1, 8));
        } else if (P.ucha === 'dirky') {
          const ox = Math.min(40, L * 0.22), rr = 2.5;
          for (const s of [-1, 1]) for (const dx of [-ox, ox]) d.diry.push(elipsa(cx + dx, s * lem / 2, rr, rr, 20));
        }
      }
    }
    // dno: přední a zadní klopa (překryv, lepené) + klopy bočních polovin (45°)
    const ov = Math.min(10, W * 0.2), pz = W / 2 + ov;
    d.p('dno_predni', [[xs[0], H], [xs[1], H], [xs[1] - 2, H + pz], [xs[0] + 2, H + pz]], { rodic: 'predni', kloub: [[xs[0], H], [xs[1], H]], uhel: 90, vrstva: 1, faze: 3, druh: 'dno', nazev: 'dno', potisk: false });
    d.p('dno_zadni', [[xs[3], H], [xs[4], H], [xs[4] - 2, H + pz], [xs[3] + 2, H + pz]], { rodic: 'zadni', kloub: [[xs[3], H], [xs[4], H]], uhel: 90, vrstva: 0, faze: 3, druh: 'dno', nazev: 'dno', potisk: true });
    d.lepidlo.push([[xs[3] + L * 0.15, H + pz - 2 * ov + 1.5], [xs[4] - L * 0.15, H + pz - 2 * ov + 1.5], [xs[4] - L * 0.15, H + pz - 1.5], [xs[3] + L * 0.15, H + pz - 1.5]]);
    const g = Math.max(t, 0.5) + 0.3, dg = Math.min(W2 - g - 1, L / 2 - t - 1);
    for (const [sid, a, b, rohVlevo] of [['bok_l_a', xs[1], xs[2], true], ['bok_l_b', xs[2], xs[3], false], ['bok_p_a', xs[4], xs[5], true], ['bok_p_b', xs[5], xs[6], false]]) {
      const A = a + (rohVlevo ? g : 0.4), B = b - (rohVlevo ? 0.4 : g);
      const pts = rohVlevo ? [[A, H], [B, H], [A + Math.max(0.5, (B - A) - dg), H + dg], [A, H + dg]] : [[A, H], [B, H], [B, H + dg], [B - Math.max(0.5, (B - A) - dg), H + dg]];
      d.p(sid + '_dno', pts, { rodic: sid, kloub: [[A, H], [B, H]], uhel: 90, vrstva: 2, faze: 2, druh: 'dno', nazev: 'klopa dna', potisk: false });
    }
    if (jeSacek) {
      k.push({ u: 'info', t: 'Sáček se skládá jako taška: boky se přehnou údolním ohybem dovnitř, dno se slepí.' });
    }
    const mer = merKvadr3(d, P, 'Vnitřní', false, true);
    const vys = paprsek(d, t, 1, 'horni_stena');
    if (vys != null) mer.push({ nazev: 'Vnitřní výška (ode dna k okraji)', cil: P.V, hodnota: vys, tol: t + 0.1 });
    if (!jeSacek && P.g < 100) k.push({ u: 'warn', t: 'Taška z papíru pod 100 g/m² neunese víc než lehký dárek – doporučeno 120–200 g/m² a výztuha dna.' });
    return { dily: [d], H, kontroly: k, mereni: mer };
  }
  // plochý sáček (bez záhybů): přední + zadní, boční lepení, dno přehnuté
  function stavSacekPlochy(P) {
    const t = P.t, k = [];
    const L = P.D + t, H = P.V + t;
    const d = new Dil('sáček', 'sacek');
    const zub = P.horni === 'zubaty';
    const top = (x0, x1) => zub ? [[x0, 0], ...zuby(x0, x1, 0, 4), [x1, 0]] : [[x0, 0], [x1, 0]];
    d.p('predni', [...top(L, 2 * L), [2 * L, H], [L, H]], { druh: 'stena', nazev: 'přední' });
    d.p('zadni', [...top(0, L), [L, H], [0, H]], { rodic: 'predni', kloub: [[L, 0], [L, H]], uhel: 180, vrstva: -2, faze: 0, druh: 'stena', nazev: 'zadní' });
    const gw = sirkaLepeni(P, 30, H);
    d.p('lepeni', [[2 * L, 0], [2 * L + gw, gw * 0.4], [2 * L + gw, H - gw * 0.4], [2 * L, H]], { rodic: 'predni', kloub: [[2 * L, 0], [2 * L, H]], uhel: 180, vrstva: -1, faze: 1, druh: 'lepeni', nazev: 'lepicí chlopeň', potisk: false });
    d.lepidlo.push(insetLepidlo(d.panel('lepeni').poly));
    const db = clamp(Math.round(H * 0.15), 12, 30);
    d.p('dno', [[L, H], [2 * L, H], [2 * L - 3, H + db], [L + gw + 2, H + db]], { rodic: 'predni', kloub: [[L, H], [2 * L, H]], uhel: 180, vrstva: -3, faze: 2, druh: 'dno', nazev: 'přehnuté dno', potisk: false });
    d.lepidlo.push(insetLepidlo(d.panel('dno').poly));
    if (P.horni === 'klopa') {
      const dz = clamp(Math.round(H * 0.18), 15, 40);
      d.p('klopa', zaobli([[0, 0], [L, 0], [L - 3, -dz], [3, -dz]], [2, 3], Math.min(8, dz * 0.3), 6), { rodic: 'zadni', kloub: [[0, 0], [L, 0]], uhel: 180, vrstva: -1, faze: 3, druh: 'vicko', nazev: 'zavírací klopa' });
    }
    d.spoje.push({ nazev: 'boční lepení', a: ['lepeni', [[2 * L, 0], [2 * L, H]]], b: ['zadni', [[0, 0], [0, H]]] });
    const mer = [{ nazev: 'Vnitřní šířka', cil: P.D, hodnota: J.merKvadr(d, t, ['stena']).x - t, tol: 0.05 }];
    return { dily: [d], H, kontroly: k, mereni: mer, vnejsi: [L + t, H + t, 4 * t] };
  }

  /* ---------- měření vnitřku paprsky ---------- */
  // paprsek z bodu o ve směru u: nejbližší panel (střední rovina), vrací vzdálenost nebo null
  function zasah(P3, o, u, t) {
    let best = null;
    for (const x of P3) {
      const dn = J.v3dot(u, x.n); if (Math.abs(dn) < 1e-9) continue;
      const s = J.v3dot(J.v3sub(x.pts3[0], o), x.n) / dn; if (s <= 1e-6) continue;
      const q = [o[0] + u[0] * s, o[1] + u[1] * s, o[2] + u[2] * s];
      // zpět do souřadnic rozvinu panelu (matice je tuhá)
      const m = x.m, v = [q[0] - m[3], q[1] - m[7], q[2] - m[11]];
      const lx = m[0] * v[0] + m[4] * v[1] + m[8] * v[2], ly = m[1] * v[0] + m[5] * v[1] + m[9] * v[2];
      if (!J.uvnitr([lx, ly], x.p.poly)) continue;
      if (best == null || s < best) best = s;
    }
    return best;
  }
  // vnitřní rozměry kvádru: mřížka paprsků přes průřez, nejmenší světlost; osy dílu x (délka), y (výška), z (hloubka)
  function vnitrekKvadru(d, t, bezY) {
    const P3 = J.panely3d(d, 1, t, J.slozenoPlne(d, t));
    const st = P3.filter(x => x.p.druh === 'stena');
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const x of st) for (const q of x.pts3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
    const out = {};
    const fr = [0.03, 0.12, 0.3, 0.5, 0.7, 0.88, 0.97];
    for (const ax of [0, 1, 2]) {
      if (ax === 1 && bezY) continue;
      const [b1, b2] = [0, 1, 2].filter(k => k !== ax);
      let min = Infinity;
      for (const f1 of fr) for (const f2 of fr) {
        const o = [0, 0, 0]; o[ax] = (lo[ax] + hi[ax]) / 2; o[b1] = lo[b1] + (hi[b1] - lo[b1]) * f1; o[b2] = lo[b2] + (hi[b2] - lo[b2]) * f2;
        const u = [0, 0, 0]; u[ax] = 1; const um = [0, 0, 0]; um[ax] = -1;
        const cil = ax === 1 ? P3 : st; // vodorovně jen stěny (vnitřní chlopně se nepočítají), svisle i uzávěry
        const a = zasah(cil, o, u, t), b = zasah(cil, o, um, t);
        if (a == null || b == null) continue;
        min = Math.min(min, a + b - t);
      }
      out[ax] = min;
    }
    return out;
  }
  // výška: od vnitřku dna (paprsek dolů ze středu) k horní hraně stěn (y = 0)
  function paprsek(d, t, _x, druh) {
    const P3 = J.panely3d(d, 1, t, J.slozenoPlne(d, t));
    const st = P3.filter(x => x.p.druh === 'stena' && !x.p.id.includes('stit'));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const x of st) for (const q of x.pts3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
    if (druh === 'svisle') {
      const o = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
      const a = zasah(P3, o, [0, 1, 0], t), b = zasah(P3, o, [0, -1, 0], t);
      return a != null && b != null ? a + b - t : null;
    }
    let min = Infinity;
    for (const f1 of [0.2, 0.5, 0.8]) for (const f2 of [0.2, 0.5, 0.8]) {
      const o = [lo[0] + (hi[0] - lo[0]) * f1, 0, lo[2] + (hi[2] - lo[2]) * f2];
      const a = zasah(P3, o, [0, 1, 0], t); if (a != null) min = Math.min(min, a - t / 2);
    }
    return isFinite(min) ? min : null;
  }
  const NAZVY_MER = { 'Vnitřní': ['Vnitřní délka', 'Vnitřní šířka', 'Vnitřní výška'], 'Dno – vnitřní': ['Dno – vnitřní délka', 'Dno – vnitřní šířka', 'Dno – vnitřní výška'] };
  function merKvadr3(d, P, prefix, tacek, bezY) {
    const t = P.t, tol = t + 0.1, N = NAZVY_MER[prefix];
    if (tacek) {
      const m = J.merKvadr(d, t, ['stena']);
      return [
        { nazev: N[0], cil: P.D, hodnota: m.x - t, tol: 0.05 },
        { nazev: N[1], cil: P.S, hodnota: m.y - t, tol: 0.05 },
        { nazev: N[2], cil: P.V, hodnota: -m.box[2][0] - t / 2, tol: 0.05 }
      ];
    }
    const v = vnitrekKvadru(d, t, bezY);
    const out = [{ nazev: N[0], cil: P.D, hodnota: v[0], tol }, { nazev: N[1], cil: P.S, hodnota: v[2], tol }];
    if (!bezY) out.push({ nazev: N[2], cil: P.V, hodnota: v[1], tol });
    return out;
  }

  /* ---------- katalog druhů ---------- */
  const DRUHY = {
    tuck: { nazev: 'Krabička se zásuvným víkem', ikona: '🗃️', popis: 'Skládačka (tuck end) – víko se zásuvnou chlopní, prachové chlopně. Rovné (STE) nebo obrácené (RTE) víko.', stavitel: (P) => stavTuck(P, false), kvadr: true, kv: 3, okno: true, gramaz: [200, 400] },
    okenko: { nazev: 'Krabička s okénkem', ikona: '🪟', popis: 'Zásuvná krabička s výřezem v přední stěně a místem na průhlednou fólii zevnitř.', stavitel: (P) => stavTuck(P, true), kvadr: true, kv: 3, okno: true, gramaz: [200, 400] },
    zamek: { nazev: 'Krabička se zámkovým dnem', ikona: '🔒', popis: 'Dno 1-2-3 (zásuvné) nebo automatické (crash-lock, předlepené), nahoře zásuvné víko. Unese těžší obsah.', stavitel: stavZamek, kvadr: true, kv: 4, okno: true, gramaz: [250, 450] },
    vikodno: { nazev: 'Krabička s víkem a dnem', ikona: '🎁', popis: 'Dvoudílná dárková krabice: dno a o vůli větší víko (tácky s rohovými chlopněmi), víko až přes celou výšku.', stavitel: stavVikoDno, kvadr: true, kv: 0.5, okno: true, gramaz: [250, 600] },
    pillow: { nazev: 'Polštářek (pillow box)', ikona: '🍬', popis: 'Krabička se zakřivenými ohyby po oblouku – konce se zamáčknou dovnitř. Na drobnosti a bonbony.', stavitel: stavPolstar, gramaz: [200, 300] },
    gable: { nazev: 'Gable box s uchem', ikona: '🏠', popis: 'Krabička se sedlovou střechou a uchem na nošení, ouška štítů se sklopí pod střechu.', stavitel: stavGable, kvadr: true, kv: 2.5, okno: true, gramaz: [250, 400] },
    hranol: { nazev: 'Šestiboká krabička', ikona: '⬡', popis: 'Hranol s n stěnami (3–12): dno s lepicími chlopněmi, víko se zásuvnými chlopněmi.', stavitel: stavHranol, gramaz: [250, 400] },
    pyramida: { nazev: 'Pyramida', ikona: '🔺', popis: 'Jehlan s n-úhelníkovou podstavou a lepicími chlopněmi – na dárek nebo dekoraci.', stavitel: stavPyramida, gramaz: [200, 350] },
    obalka: { nazev: 'Obálka', ikona: '✉️', popis: 'Obálka C6, C5, C4, DL, čtvercová nebo vlastní; zavírací chlopeň trojúhelník, rovná, zaoblená.', stavitel: stavObalka, gramaz: [80, 160] },
    cd: { nazev: 'Obálka na CD / kartičku', ikona: '💿', popis: 'Kapsa na CD, vizitku, dárkovou kartu – s okénkem a zavírací chlopní.', stavitel: stavCd, gramaz: [120, 300] },
    tubus: { nazev: 'Tubus', ikona: '🧻', popis: 'Válec: rozvin pláště, dno a víčko jako kotouč se zoubky, nasazovací víko o vůli větší.', stavitel: stavTubus, gramaz: [200, 350] },
    taska: { nazev: 'Dárková taška', ikona: '🛍️', popis: 'Taška s bočními záhyby, lepeným dnem, přehnutým lemem a uchy (výsek nebo dírky na šňůrku).', stavitel: (P) => stavTaska(P, false), gramaz: [100, 250] },
    sacek: { nazev: 'Sáček / pytlík', ikona: '🛍', popis: 'Plochý sáček nebo sáček s bočními záhyby; rovný, vroubkovaný okraj nebo zavírací klopa.', stavitel: (P) => P.varianta === 'plochy' ? stavSacekPlochy(P) : stavTaska(P, true), gramaz: [60, 160] }
  };
  // jen jiná ikona pro sáček (🛍 je taška)
  DRUHY.sacek.ikona = '👝';

  /* ---------- výchozí hodnoty ---------- */
  const SPOLECNE = {
    rozmer: 'vnitrni', material: 'k300', t: 0.36, g: 300, chlopen: 0, zasuv: 0, zamky: true, prst: true, vicko: 'ste', trhaci: false, trhaciV: 20,
    dno: 'crash', vule: 1, hloubkaVika: 20, teleskop: false, zakriveni: 1, sklon: 30, ucho: 40, n: 6, format: 'C6', obW: 160, obH: 110, klopa: 'trojuhelnik',
    lepiciPasek: true, okenkoDin: false, obsah: 'cd', vuleObsah: 2, okenkoCd: true, zuby: 16, hloubkaZubu: 8, lem: 35, ucha: 'otvory', varianta: 'plochy', horni: 'zubaty',
    okno: { zap: false, stena: 'predni', tvar: 'zaobleny', sirka: 40, vyska: 60, polomer: 6, dx: 0, dy: 0, presah: 8 }
  };
  const VYCHOZI = {
    tuck: { D: 60, S: 35, V: 85 },
    okenko: { D: 70, S: 30, V: 100, okno: { zap: true, stena: 'predni', tvar: 'zaobleny', sirka: 45, vyska: 60, polomer: 8, dx: 0, dy: 5, presah: 8 } },
    zamek: { D: 65, S: 45, V: 80, material: 'gc300', t: 0.45, g: 300 },
    vikodno: { D: 80, S: 80, V: 35, vule: 1, hloubkaVika: 18, prst: false },
    pillow: { D: 140, S: 80, V: 30, material: 'k250', t: 0.30, g: 250 },
    gable: { D: 70, S: 50, V: 60, dno: '123', sklon: 30, ucho: 40 },
    hranol: { n: 6, S: 60, V: 45 },
    pyramida: { n: 4, S: 60, V: 60, material: 'k250', t: 0.30, g: 250 },
    obalka: { format: 'C6', material: 'p120', t: 0.15, g: 120, D: 162, S: 114, V: 0 },
    cd: { obsah: 'cd', material: 'k200', t: 0.24, g: 200, D: 124, S: 124, V: 0 },
    tubus: { S: 50, V: 120, vule: 0.6, hloubkaVika: 30, zuby: 16, hloubkaZubu: 8 },
    taska: { D: 70, S: 40, V: 100, lem: 30, ucha: 'otvory', material: 'k160', t: 0.19, g: 160 },
    sacek: { D: 90, S: 0, V: 130, varianta: 'plochy', horni: 'zubaty', material: 'p120', t: 0.15, g: 120, lem: 0 }
  };
  const PREDVOLBY = {
    tuck: [['Parfém / krém 50 ml', { D: 45, S: 45, V: 120 }], ['Balíček karet', { D: 64, S: 22, V: 90 }], ['Mýdlo', { D: 90, S: 30, V: 60, vicko: 'rte' }], ['Svíčka', { D: 75, S: 75, V: 100 }]],
    okenko: [['Sušenky', { D: 120, S: 40, V: 160 }], ['Šperk / přívěsek', { D: 60, S: 25, V: 90, okno: { zap: true, stena: 'predni', tvar: 'kruh', sirka: 35, vyska: 35, polomer: 0, dx: 0, dy: 10, presah: 8 } }]],
    zamek: [['Hrnek', { D: 95, S: 95, V: 105 }], ['Láhev 0,75 l', { D: 85, S: 85, V: 320 }], ['Kniha A5', { D: 150, S: 30, V: 215, dno: '123' }]],
    vikodno: [['Dárková krabice 15 × 15', { D: 150, S: 150, V: 60, hloubkaVika: 25 }], ['Na fotky 10 × 15', { D: 155, S: 105, V: 40, hloubkaVika: 40, teleskop: true }], ['Pralinky', { D: 120, S: 120, V: 30, hloubkaVika: 15 }]],
    pillow: [['Malý (bonbony)', { D: 100, S: 60, V: 22 }], ['Na šperk', { D: 80, S: 50, V: 18 }], ['Velký', { D: 220, S: 110, V: 40, material: 'k300', t: 0.36, g: 300 }]],
    gable: [['Dárek na party', { D: 70, S: 50, V: 60 }], ['Na muffin', { D: 90, S: 90, V: 80, dno: 'crash' }]],
    hranol: [['Trojboký', { n: 3, S: 50, V: 120 }], ['Osmiboký', { n: 8, S: 80, V: 40 }]],
    pyramida: [['Trojboká', { n: 3, S: 60, V: 70 }], ['Šestiboká', { n: 6, S: 70, V: 70 }]],
    obalka: [['C6', { format: 'C6' }], ['C5', { format: 'C5' }], ['DL', { format: 'DL' }], ['DL s okénkem DIN 680', { format: 'DL', okenkoDin: true, klopa: 'rovna' }], ['Čtvercová 155', { format: 'ctv', klopa: 'zaoblena' }]],
    cd: [['CD s okénkem', { obsah: 'cd', okenkoCd: true }], ['Vizitka', { obsah: 'vizitka', okenkoCd: false }], ['Dárková karta', { obsah: 'karta', okenkoCd: true }]],
    tubus: [['Na svitek A4', { S: 60, V: 300 }], ['Na čaj', { S: 70, V: 110, hloubkaVika: 40 }], ['Na tužky', { S: 30, V: 180, zuby: 12, material: 'k200', t: 0.24, g: 200 }]],
    taska: [['Malá (šperk)', { D: 80, S: 40, V: 100, lem: 25, ucha: 'dirky' }], ['Na víno', { D: 90, S: 90, V: 330, lem: 40 }], ['Střední', { D: 180, S: 80, V: 220, lem: 40 }]],
    sacek: [['Plochý na semínka', { D: 70, V: 100, varianta: 'plochy', horni: 'klopa' }], ['Na popcorn', { D: 80, S: 50, V: 180, varianta: 'skladany', horni: 'zubaty' }]]
  };

  function kopie(o) { return JSON.parse(JSON.stringify(o)); }
  function vychozi(druh) {
    const P = Object.assign(kopie(SPOLECNE), kopie(VYCHOZI[druh] || {}));
    P.druh = druh;
    const m = J.MATERIALY.find(x => x.id === P.material); if (m && !(VYCHOZI[druh] || {}).t) { P.t = m.t; P.g = m.g; }
    P.potisk = { barva: '', polozky: [] };
    return P;
  }
  // doplnění chybějících a omezení hodnot
  function normalizuj(vstup) {
    const druh = DRUHY[vstup && vstup.druh] ? vstup.druh : 'tuck';
    const P = Object.assign(vychozi(druh), kopie(vstup || {}));
    P.druh = druh;
    P.okno = Object.assign(kopie(SPOLECNE.okno), (VYCHOZI[druh] || {}).okno || {}, (vstup && vstup.okno) || {});
    const num = (k, a, b, def) => { let v = +P[k]; if (!isFinite(v)) v = def; P[k] = clamp(v, a, b); };
    num('t', 0.05, 3, 0.36); num('g', 30, 2000, 300);
    num('D', 5, 2000, 80); num('S', 0, 2000, 50); num('V', 0, 3000, 80);
    num('chlopen', 0, 60, 0); num('zasuv', 0, 80, 0); num('vule', 0, 10, 1); num('hloubkaVika', 3, 1000, 20);
    num('sklon', 15, 60, 30); num('ucho', 15, 150, 40); num('n', 3, 12, 6); num('obW', 30, 600, 160); num('obH', 30, 600, 110);
    num('vuleObsah', 0, 10, 2); num('zuby', 6, 48, 16); num('hloubkaZubu', 3, 30, 8); num('lem', 0, 120, 35); num('trhaciV', 5, 500, 20); num('zakriveni', 0.5, 1.6, 1);
    // rozumná minima podle druhu
    const minRozmer = { tuck: [10, 10, 10], okenko: [10, 10, 10], zamek: [15, 15, 15], vikodno: [10, 10, 5], pillow: [30, 20, 5], gable: [15, 15, 15], hranol: [0, 15, 10], pyramida: [0, 15, 10], tubus: [0, 10, 15], taska: [30, 15, 40], sacek: [20, 0, 30] }[druh];
    if (minRozmer) { P.D = Math.max(P.D, minRozmer[0]); P.S = Math.max(P.S, minRozmer[1]); P.V = Math.max(P.V, minRozmer[2]); }
    if (druh === 'pillow') P.V = Math.min(P.V, P.S * 0.9);
    if (druh === 'sacek' && P.varianta === 'skladany') P.S = Math.max(P.S, 15);
    // vnější rozměry → vnitřní (kvádrové druhy)
    if (P.rozmer === 'vnejsi' && DRUHY[druh].kvadr) {
      P.vnejsiZadane = { D: P.D, S: P.S, V: P.V };
      P.D = Math.max(5, P.D - 2 * P.t); P.S = Math.max(5, P.S - 2 * P.t); P.V = Math.max(5, P.V - (DRUHY[druh].kv + 1) * P.t);
    }
    if (!P.potisk) P.potisk = { barva: '', polozky: [] };
    if (!Array.isArray(P.potisk.polozky)) P.potisk.polozky = [];
    return P;
  }

  /* ---------- sestavení modelu ---------- */
  function posunDil(d, dx, dy) {
    const pp = (q) => [q[0] + dx, q[1] + dy];
    for (const p of d.panely) { p.poly = p.poly.map(pp); if (p.kloub) p.kloub = p.kloub.map(pp); if (p.cil && p.cil.bod) p.cil.bod = pp(p.cil.bod); }
    d.diry = d.diry.map(h => h.map(pp)); d.rezy = d.rezy.map(h => h.map(pp)); d.perf = d.perf.map(h => h.map(pp));
    d.lepidlo = d.lepidlo.map(h => h.map(pp)); d.folie = d.folie.map(h => h.map(pp));
    for (const s of d.spoje) { s.a[1] = s.a[1].map(pp); s.b[1] = s.b[1].map(pp); }
    if (d.stredDna) d.stredDna = pp(d.stredDna);
    if (d.vlastni3d) { const f = d.vlastni3d; d.vlastni3d = (q, id) => f([q[0] - dx, q[1] - dy], id); }
    d.posun = [(d.posun ? d.posun[0] : 0) + dx, (d.posun ? d.posun[1] : 0) + dy];
    d._plne = null; d._cile = new Map();
  }
  function sestav(vstup) {
    const P = normalizuj(vstup), D = DRUHY[P.druh];
    const r = D.stavitel(P);
    const kontroly = (r.kontroly || []).slice();
    // díly do řad (polička): zkusí několik šířek řady a vybere uspořádání, které se vejde na A4 (jinak nejmenší)
    const geo0 = r.dily.map(d => ({ d, g: J.zpracujDil(d) }));
    const MEZ = 8, A4 = [198, 285];
    const uspor = (sirkaRady) => {
      const por = geo0.map((x, i) => i).sort((a, b) => geo0[b].g.box.h - geo0[a].g.box.h || a - b);
      const mista = []; let x = 0, y = 0, hRady = 0, W = 0;
      for (const i of por) {
        const b = geo0[i].g.box;
        if (x > 0 && x + b.w > sirkaRady + 1e-6) { y += hRady + MEZ; x = 0; hRady = 0; }
        mista[i] = [x, y]; x += b.w + MEZ; hRady = Math.max(hRady, b.h); W = Math.max(W, x - MEZ);
      }
      return { mista, w: W, h: y + hRady };
    };
    let volby = [uspor(Infinity)];
    if (geo0.length > 1) for (const sw of [A4[0], A4[1], 420 - 12]) volby.push(uspor(sw));
    const vejde = (u) => (u.w <= A4[0] && u.h <= A4[1]) || (u.w <= A4[1] && u.h <= A4[0]);
    volby.sort((a, b) => (vejde(b) - vejde(a)) || (Math.max(a.w, a.h) - Math.max(b.w, b.h)) || (a.w * a.h - b.w * b.h));
    const u = volby[0];
    const dily = [];
    geo0.forEach((x, i) => {
      posunDil(x.d, u.mista[i][0] - x.g.box.minx, u.mista[i][1] - x.g.box.miny);
      dily.push({ dil: x.d, geo: J.zpracujDil(x.d) });
    });
    const vse = dily.flatMap(z => z.geo.obrys);
    const box = bbox(vse.length ? vse : [[0, 0], [1, 1]]);
    // souhrny
    const delky = { rez: 0, hora: 0, udoli: 0, perf: 0, lepidlo: 0 };
    let plocha = 0;
    for (const z of dily) { for (const k of Object.keys(delky)) delky[k] += z.geo.delky[k]; plocha += z.geo.plocha; }
    // kontroly geometrie
    for (const z of dily) {
      for (const ch of z.geo.chyby) kontroly.push({ u: 'chyba', t: 'Vnitřní chyba rozvinu ({nazev}): {ch}', p: { nazev: z.dil.nazev, ch } });
      const si = J.samoprotnuti(z.geo.obrys);
      if (si) kontroly.push({ u: 'chyba', t: 'Obrys dílu „{nazev}“ se sám protíná.', p: { nazev: z.dil.nazev } });
      const kol = J.kolize(z.dil, P.t);
      for (const [a, b] of kol) kontroly.push({ u: 'chyba', t: 'Kolize po složení: {a} × {b} leží ve stejné vrstvě a překrývají se.', p: { a: nazevPanelu(z.dil, a), b: nazevPanelu(z.dil, b) } });
      for (const s of J.overSpoje(z.dil, P.t)) {
        if (Math.abs(s.la - s.lb) > 0.05) kontroly.push({ u: 'chyba', t: '{nazev}: hrany mají různou délku ({la} × {lb} mm).', p: { nazev: s.nazev, la: fmt(s.la, 2), lb: fmt(s.lb, 2) } });
        if (s.vzd > P.t * 1.5 + 0.05) kontroly.push({ u: 'chyba', t: '{nazev}: hrany se po složení nepotkají (odchylka {vzd} mm).', p: { nazev: s.nazev, vzd: fmt(s.vzd, 2) } });
      }
      // nejmenší chlopně
      for (const p of z.dil.panely) {
        if (!p.kloub || p.virt || !['lepeni', 'zasuv', 'prach', 'zub', 'chlopen'].includes(p.druh)) continue;
        const h = Math.max(...p.poly.map(q => J.vzdUsecka(q, p.kloub[0], p.kloub[1])));
        const min = { lepeni: 8, zasuv: 10, prach: 8, zub: 5, chlopen: 8 }[p.druh];
        if (h < min - 1e-6) { kontroly.push({ u: h < min * 0.6 ? 'chyba' : 'warn', t: '{nazev} má jen {h} mm (doporučeno ≥ {min} mm) – špatně se lepí a drží.', p: { nazev: p.nazev || p.druh, h: fmt(h), min } }); break; }
      }
      for (const p of z.dil.panely) {
        const bb = bbox(p.poly), m = Math.min(bb.w, bb.h);
        if (m < 6 * P.t && m > 0 && p.druh !== 'zub' && !p.virt && !(z.dil.panely.some(q => q.rodic === p.id && q.virt))) { kontroly.push({ u: 'warn', t: '{nazev} je úzký ({m} mm) vůči tloušťce {t} mm – ostrý ohyb na silném materiálu praská.', p: { nazev: p.nazev || p.id, m: fmt(m), t: fmt(P.t, 2) } }); break; }
      }
    }
    // 2D: panely se na rozvinu nesmí překrývat
    for (const z of dily) {
      const pp = z.dil.panely;
      let nalez = null;
      for (let i = 0; i < pp.length && !nalez; i++) for (let j = i + 1; j < pp.length; j++) if (J.prekryv2d(pp[i].poly, pp[j].poly, 0.05)) { nalez = [pp[i], pp[j]]; break; }
      if (nalez) kontroly.push({ u: 'chyba', t: 'Na rozvinu se překrývají části: {a} a {b} – změňte rozměry.', p: { a: nalez[0].nazev || nalez[0].id, b: nalez[1].nazev || nalez[1].id } });
    }
    // materiál
    if (P.t >= 0.3) kontroly.push({ u: 'info', t: 'Materiál {t} mm: všechny ohyby před skládáním prorýhujte (tupý nůž, vypsaná propiska, rýhovací plotr).', p: { t: fmt(P.t, 2) } });
    if (D.gramaz) {
      if (P.g < D.gramaz[0]) kontroly.push({ u: 'warn', t: 'Na „{nazev}“ je {g} g/m² slabé – doporučeno {a}–{b} g/m².', p: { nazev: D.nazev, g: P.g, a: D.gramaz[0], b: D.gramaz[1] } });
      else if (P.g > D.gramaz[1]) kontroly.push({ u: 'warn', t: 'Na „{nazev}“ je {g} g/m² tuhé – doporučeno {a}–{b} g/m², silnější materiál rýhujte.', p: { nazev: D.nazev, g: P.g, a: D.gramaz[0], b: D.gramaz[1] } });
    }
    // měření složeného tvaru
    const mereni = (r.mereni || []).map(m => Object.assign({}, m, { ok: m.hodnota != null && isFinite(m.hodnota) && Math.abs(m.hodnota - m.cil) <= m.tol + 1e-9 }));
    for (const m of mereni) if (!m.ok) kontroly.push({ u: 'chyba', t: 'Složený tvar: {nazev} = {h} mm, má být {cil} mm.', p: { nazev: m.nazev, h: m.hodnota == null ? '?' : fmt(m.hodnota, 2), cil: fmt(m.cil, 2) } });
    // vnější rozměry složeného obalu
    let vnejsi = r.vnejsi;
    if (!vnejsi) {
      const d0 = dily[0].dil, P3 = J.panely3d(d0, 1, P.t, J.slozenoPlne(d0, P.t)).filter(x => ['stena', 'vicko', 'dno', 'ucho'].includes(x.p.druh));
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const x of P3) for (const q of x.pts3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
      vnejsi = [hi[0] - lo[0] + P.t, hi[2] - lo[2] + P.t, hi[1] - lo[1] + P.t];
      if (d0.svetZaklad) vnejsi = [hi[0] - lo[0] + P.t, hi[1] - lo[1] + P.t, hi[2] - lo[2] + P.t];
    }
    for (const k of kontroly) if (k.p) k.text = k.t.replace(/\{(\w+)\}/g, (m0, x) => (k.p[x] != null ? k.p[x] : m0));
    return {
      P, druh: D, dily, box, sirka: box.w, vyska: box.h, plochaMm2: plocha, hmotnostG: plocha / 1e6 * P.g,
      delky, kontroly, mereni, vnejsi, H: r.H
    };
  }
  function nazevPanelu(d, id) { const p = d.panel(id); return p && p.nazev ? p.nazev : id; }

  // skupiny panelů pro potisk (pro výběr stěny v UI)
  function skupinyPotisku(model) {
    const out = [];
    for (const z of model.dily) {
      const vid = new Set();
      for (const p of z.dil.panely) {
        if (!p.potisk || vid.has(p.skup)) continue;
        vid.add(p.skup);
        const bb = bbox(z.dil.panely.filter(q => q.skup === p.skup).flatMap(q => q.poly));
        if (bb.w < 8 || bb.h < 8) continue;
        out.push({ dil: z.dil.id, skup: p.skup, nazev: (model.dily.length > 1 ? z.dil.nazev + ' – ' : '') + (p.nazev || p.skup) });
      }
    }
    return out;
  }

  /* ---------- potisk: operace kreslení v souřadnicích kusu ----------
     polozky: { typ: 'text'|'obrazek'|'barva', dil, skup, text, vel, barva, pismo, tucne, x, y, sirka, otoceni, obr, vyplnit }
     obrazky: { id: { w, h } } (rozměry v px kvůli poměru stran) */
  function potiskOps(model, obrazky, spadavka) {
    obrazky = obrazky || {};
    const P = model.P, t = P.t, ops = [], b = Math.max(0, spadavka || 0);
    if (P.potisk.barva) for (const z of model.dily) ops.push({ typ: 'pozadi', obrys: z.geo.obrys, diry: z.geo.diry, barva: P.potisk.barva, spadavka: b });
    for (const it of P.potisk.polozky) {
      const z = model.dily.find(q => q.dil.id === it.dil) || model.dily[0];
      const d = z.dil, ram = J.ramecSkupiny(d, it.skup, t);
      if (!ram) continue;
      const clip = d.panely.filter(p => p.skup === it.skup).map(p => clipPanelu(p, z.geo, b));
      const rot = ((+it.otoceni || 0) % 360) * Math.PI / 180, cr = Math.cos(rot), sr = Math.sin(rot);
      const R0 = ram.right, D0 = [-ram.up[0], -ram.up[1]];
      // lokální (x vpravo, y dolů) → otočení → rámec panelu
      const ax = [R0[0] * cr + D0[0] * sr, R0[1] * cr + D0[1] * sr], ay = [-R0[0] * sr + D0[0] * cr, -R0[1] * sr + D0[1] * cr];
      const o = [ram.stred[0] + R0[0] * (+it.x || 0) - D0[0] * (+it.y || 0), ram.stred[1] + R0[1] * (+it.x || 0) - D0[1] * (+it.y || 0)];
      const m = [ax[0], ax[1], ay[0], ay[1], o[0], o[1]];
      if (it.typ === 'barva') ops.push({ typ: 'barva', clip, barva: it.barva || '#cccccc' });
      else if (it.typ === 'text') ops.push({ typ: 'text', clip, m, text: String(it.text || ''), vel: Math.max(1, +it.vel || 8), barva: it.barva || '#222222', pismo: it.pismo || 'sans-serif', tucne: !!it.tucne });
      else if (it.typ === 'obrazek' && it.obr) {
        const info = obrazky[it.obr] || { w: 1, h: 1 };
        let w = Math.max(1, +it.sirka || 40), h = w * info.h / info.w;
        if (it.vyplnit) {
          const sw = ((it.otoceni || 0) % 180) ? ram.vyska : ram.sirka, sh = ((it.otoceni || 0) % 180) ? ram.sirka : ram.vyska;
          const k = Math.max((sw + 2 * b) / info.w, (sh + 2 * b) / info.h); w = info.w * k; h = info.h * k;
        }
        ops.push({ typ: 'obrazek', clip, m, w, h, obr: it.obr });
      }
    }
    return ops;
  }
  // ořez panelu: přes řezné hrany zvětšený o spadávku (konvexní panely), jinak panel sám
  function clipPanelu(p, geo, b) {
    if (b <= 0) return p.poly;
    const okraje = [geo.obrys].concat(geo.diry);
    const naRezu = (a, c) => { const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; for (const l of okraje) for (let i = 0; i < l.length; i++) if (J.vzdUsecka(m, l[i], l[(i + 1) % l.length]) < 1e-3) return true; return false; };
    const dd = p.poly.map((a, i) => naRezu(a, p.poly[(i + 1) % p.poly.length]) ? b : 0);
    return J.odsadKonvexni(p.poly, dd) || p.poly;
  }

  const API = { DRUHY, VYCHOZI, PREDVOLBY, SPOLECNE, OBSAHY_CD, vychozi, normalizuj, sestav, skupinyPotisku, potiskOps, rozmerObalky, vnitrekKvadru, posunDil };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else koren.PAPOBAL_DRUHY = API;
})(typeof self !== 'undefined' ? self : this);
