/* Sloup → krabice – výkres A4 naležato (bez DOM, běží i v node).
   Vlevo nahoře řez napříč sloupem (z modelu, šrafy, sloup čerchovaně, kóty šířky, výšky, výšky desky nad osou, sedla),
   vlevo dole pohled na desku (líc, osa sloupu svisle při otočení 0°): obrys, otvory krabice s roztečemi, průchod kabelu,
   otvory třmenu / vrutů, tunely pásek čárkovaně. Vpravo parametry (u V-sedla tabulka průměrů), kusovník, razítko,
   kontrolní úsečka 50 mm.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, kusovnik: [[název, ks, pozn.]], obrysy (z postav), hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.SLK;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  function vykres(p, o, meta = {}) {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const Kr = (x, y, r, s = 0.35, d) => prvky.push({ t: 'k', x, y, r, s, d });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0, max = 0) => { let s = t(String(txt)); if (max && s.length > max) s = s.slice(0, max - 1) + '…'; prvky.push({ t: 'txt', x, y, h, txt: s, a, u }); };
    const kota = (P1, P2, od, txt) => {
      const dx = P2[0] - P1[0], dy = P2[1] - P1[1], l = Math.hypot(dx, dy);
      if (l < 0.3) return;
      const ux = dx / l, uy = dy / l, nx = uy, ny = -ux;
      const A = [P1[0] + nx * od, P1[1] + ny * od], B = [P2[0] + nx * od, P2[1] + ny * od], sg = Math.sign(od) || 1;
      if (od) {
        L([[P1[0] + nx * sg, P1[1] + ny * sg], [A[0] + nx * sg * 1.5, A[1] + ny * sg * 1.5]], 0.18);
        L([[P2[0] + nx * sg, P2[1] + ny * sg], [B[0] + nx * sg * 1.5, B[1] + ny * sg * 1.5]], 0.18);
      }
      L([A, B], 0.18);
      const sip = (Q, s) => L([[Q[0] + s * (ux * 2.2 - uy * 0.7), Q[1] + s * (uy * 2.2 + ux * 0.7)], Q, [Q[0] + s * (ux * 2.2 + uy * 0.7), Q[1] + s * (uy * 2.2 - ux * 0.7)]], 0.18);
      sip(A, 1); sip(B, -1);
      let uhel = Math.atan2(-uy, ux) * 180 / Math.PI;
      if (uhel > 90.5 || uhel <= -89.5) uhel += 180;
      if (uhel > 180) uhel -= 360;
      const ur = uhel * Math.PI / 180, nah = [-Math.sin(ur), -Math.cos(ur)], kr = l < 10;
      const Mq = kr ? [B[0] + ux * 3, B[1] + uy * 3] : [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      T(Mq[0] + nah[0] * 0.8, Mq[1] + nah[1] * 0.8, txt, 2.6, kr ? 'l' : 'c', uhel);
    };
    /** Šrafy 45° (sudý–lichý: díry se nešrafují). */
    const srafy = (polys, krok) => {
      if (!polys.length) return;
      const Q = polys.map(poly => poly.map(([x, y]) => [x - y, x + y]));
      const vse = Q.flat();
      const u0 = Math.min(...vse.map(a => a[0])), u1 = Math.max(...vse.map(a => a[0]));
      for (let u = Math.ceil(u0 / krok) * krok; u < u1; u += krok) {
        const xs = [];
        for (const q of Q) for (let i = 0; i < q.length; i++) {
          const [a1, b1] = q[i], [a2, b2] = q[(i + 1) % q.length];
          if ((a1 <= u && a2 > u) || (a2 <= u && a1 > u)) xs.push(b1 + (b2 - b1) * (u - a1) / (a2 - a1));
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) L([[(u + xs[i]) / 2, (xs[i] - u) / 2], [(u + xs[i + 1]) / 2, (xs[i + 1] - u) / 2]], 0.13);
      }
    };

    /* ---------- měřítko: řez (šířka Lx, výška od osy sloupu po desku) a pohled na desku (Lx × Ly) ---------- */
    const ob = meta.obrysy;
    const zDol = Math.min(o.zSpodek, o.obj ? o.obj.zSpod2 - 2 : Infinity, o.zOsa - o.xSloup * 0.35);
    const vR = o.Zt - zDol, W = 128, Hc = 160;
    const m = MERITKA.find(q => (o.Lx + 34) * q <= W && (vR + o.Ly + 56) * q <= Hc) || MERITKA[MERITKA.length - 1];
    const A1 = { x: OK + 6, y: OK + 14, w: W, h: (vR + 14) * m }, A2 = { x: OK + 6, y: A1.y + A1.h + 22, w: W, h: (o.Ly + 14) * m };

    /* řez */
    const cx = A1.x + A1.w / 2, cy = A1.y + 6 + o.Zt * m;
    const F = (x, z) => [cx + x * m, cy - z * m];
    const rez = ob && ob.rez.length ? ob.rez : [[[-o.xo, o.ze], [o.xo, o.ze], [o.Lx / 2, o.Zt - o.td], [o.Lx / 2, o.Zt], [-o.Lx / 2, o.Zt], [-o.Lx / 2, o.Zt - o.td]]];
    const polR = rez.map(b => b.map(q => F(q[0], q[1])));
    for (const b of polR) L(b, 0.5, true);
    srafy(polR, 1.4);
    if (ob && ob.rez2 && ob.rez2.length) { const pol2 = ob.rez2.map(b => b.map(q => F(q[0], q[1]))); for (const b of pol2) L(b, 0.5, true); srafy(pol2, 1.0); }
    // sloup (sloupy u V-sedla a stupňů) čerchovaně
    const kruhy = [];
    if (o.druh === 'v') { for (const D of [p.sedlo.Dmin, p.sedlo.Dmax]) kruhy.push([D / 2, o.osaPro(D)]); }
    else if (o.druh === 'stupne') o.stupne.forEach((D, i) => kruhy.push([D / 2, o.osaStupne(i)]));
    else if (!o.sloupBody) kruhy.push([o.xSloup, o.zOsa]);
    if (o.sloupBody) { const b = o.sloupBody.map(([x, z]) => F(x, z + o.zOsa)); L(b, 0.25, true, 'c'); }
    // jen část kružnice nad spodním okrajem řezu (velký sloup by zasahoval do pohledu na desku)
    for (const [r, z] of kruhy) {
      let usek = [];
      for (let i = 0; i <= 144; i++) {
        const a = Math.PI / 2 + 2 * Math.PI * i / 144, zz = z + r * Math.sin(a);
        if (zz >= zDol - 2) usek.push(F(r * Math.cos(a), zz));
        else { if (usek.length > 1) L(usek, 0.25, false, 'c'); usek = []; }
      }
      if (usek.length > 1) L(usek, 0.25, false, 'c');
    }
    L([F(0, o.Zt + 4 / m), F(0, zDol - 2 / m)], 0.18, false, 'o');
    L([F(-o.xSloup - 3, o.zOsa), F(o.xSloup + 3, o.zOsa)], 0.18, false, 'o');
    kota(F(-o.Lx / 2, o.Zt), F(o.Lx / 2, o.Zt), 6, f(o.Lx, 1));
    kota(F(o.Lx / 2, o.ze), F(o.Lx / 2, o.Zt), -6, f(o.vyska, 1));
    kota(F(-o.Lx / 2, o.zOsa), F(-o.Lx / 2, o.Zt), 9, `${f(o.hNadOsou, 1)} nad osou`);
    if (o.druh !== 'v') kota(F(-o.xe, o.ze), F(o.xe, o.ze), -5, `${f(2 * o.xe, 1)}`);
    else kota(F(-o.xe, o.ze), F(o.xe, o.ze), -5, `V ${f(p.sedlo.uhelV, 0)}°`);
    // tunely pásek za rovinou řezu (skryté hrany)
    const u0 = o.upev;
    if (u0.druh === 'spona' || u0.druh === 'stahovaci') {
      const xv = Math.min(u0.xVen, o.Lx / 2);
      L([F(-xv, u0.zt0), F(xv, u0.zt0), F(xv, u0.zt1), F(-xv, u0.zt1)], 0.25, true, 'c');
    }
    if (o.obj) for (const sx of [-1, 1]) L([F(sx * o.obj.xs, o.obj.zSpod2 - 1), F(sx * o.obj.xs, o.ze + o.obj.hM)], 0.18, false, 'o');
    T(A1.x - 2, A1.y - 4, `Řez napříč sloupem${ob && ob.yRezu ? ` v y = ${f(ob.yRezu, 0)}` : ' v ose desky'} · ${nazevM(m)}`, 3.4);

    /* pohled na desku */
    const px = A2.x + A2.w / 2, py = A2.y + A2.h / 2;
    const P = (x, y) => [px + x * m, py - y * m];
    const pud = ob && ob.pudorys.length ? ob.pudorys : [[[-o.Lx / 2, -o.Ly / 2], [o.Lx / 2, -o.Ly / 2], [o.Lx / 2, o.Ly / 2], [-o.Lx / 2, o.Ly / 2]]];
    for (const b of pud) L(b.map(q => P(q[0], q[1])), 0.5, true);
    // sloup za deskou čárkovaně, osa
    L([P(-o.xSloup, -o.Ly / 2 - 4), P(-o.xSloup, o.Ly / 2 + 4)], 0.2, false, 'c'); L([P(o.xSloup, -o.Ly / 2 - 4), P(o.xSloup, o.Ly / 2 + 4)], 0.2, false, 'c');
    // krabice (obrys zad) a doplňky desky
    const kb0 = o.krab;
    { const rot = p.orient.otoceni === 90, [cx0, cy0] = o.naModel(0, p.krab.posun), a2 = (rot ? kb0.Hb : kb0.Wb) / 2, b2 = (rot ? kb0.Wb : kb0.Hb) / 2;
      if (p.krab.sirka > 0 || p.krab.vyska > 0) L([P(cx0 - a2, cy0 - b2), P(cx0 + a2, cy0 - b2), P(cx0 + a2, cy0 + b2), P(cx0 - a2, cy0 + b2)], 0.2, true, 'c'); }
    if (o.rychlo) { const R = o.rychlo; for (const s2 of [-1, 1]) for (const w2 of [R.w0, R.w1]) { const a = o.naModel(s2 * w2 / 2, R.vDo), b = o.naModel(s2 * w2 / 2, Math.min(R.vOd, p.deska.H / 2)); L([P(...a), P(...b)], 0.22, false, w2 === R.w0 ? undefined : 'c'); } }
    if (o.tesneni) { const t2 = o.tesneni, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => P(...o.naModel(su * t2.W / 2, t2.v0 + sv * t2.H / 2))); L(c, 0.22, true); }
    if (o.deleni) L([P(-o.Lx / 2 - 3, 0), P(o.Lx / 2 + 3, 0)], 0.3, false, 'c');
    L([P(0, -o.Ly / 2 - 6), P(0, o.Ly / 2 + 6)], 0.18, false, 'o'); L([P(-o.Lx / 2 - 4, 0), P(o.Lx / 2 + 4, 0)], 0.18, false, 'o');
    // tunely pásek (skryté)
    const u = o.upev;
    if (u.druh === 'spona' || u.druh === 'stahovaci') for (const r of u.rady) {
      const xv = Math.min(u.xVen, o.Lx / 2);
      L([P(-xv, r.y - u.wt / 2), P(xv, r.y - u.wt / 2)], 0.25, false, 'c'); L([P(-xv, r.y + u.wt / 2), P(xv, r.y + u.wt / 2)], 0.25, false, 'c');
    }
    const kb = o.krab;
    for (const h of kb.otvory) {
      if (kb.naAdapteru && h.role !== 'striska') continue;
      const rr = Math.max(kb.dS / 2, kb.rStopa);
      if (kb.drazka > 0) {
        const sl = kb.drazka / 2, nx = -h.dy, ny = h.dx;
        L([P(h.x - h.dx * sl + nx * rr, h.y - h.dy * sl + ny * rr), P(h.x + h.dx * sl + nx * rr, h.y + h.dy * sl + ny * rr)], 0.35);
        L([P(h.x - h.dx * sl - nx * rr, h.y - h.dy * sl - ny * rr), P(h.x + h.dx * sl - nx * rr, h.y + h.dy * sl - ny * rr)], 0.35);
        Kr(...P(h.x - h.dx * sl, h.y - h.dy * sl), rr * m, 0.35); Kr(...P(h.x + h.dx * sl, h.y + h.dy * sl), rr * m, 0.35);
      } else Kr(...P(h.x, h.y), kb.dS / 2 * m, 0.35);
      if (p.krab.prvek === 'matice') { const b = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.push(P(h.x + kb.E / 2 * Math.cos(a), h.y + kb.E / 2 * Math.sin(a))); } L(b, 0.25, true, 'c'); }
      L([P(h.x - 2, h.y), P(h.x + 2, h.y)], 0.13); L([P(h.x, h.y - 2), P(h.x, h.y + 2)], 0.13);
    }
    // rozteče
    const xs = [...new Set(kb.otvory.map(h => Math.round(h.x * 100) / 100))].sort((a, b) => a - b);
    const ys = [...new Set(kb.otvory.map(h => Math.round(h.y * 100) / 100))].sort((a, b) => a - b);
    if (p.krab.vzor !== 'kruh') {
      if (xs.length >= 2) kota(P(xs[0], o.Ly / 2), P(xs[xs.length - 1], o.Ly / 2), 6, f(xs[xs.length - 1] - xs[0], 1));
      if (ys.length >= 2) kota(P(o.Lx / 2, ys[0]), P(o.Lx / 2, ys[ys.length - 1]), -6, f(ys[ys.length - 1] - ys[0], 1));
    } else if (kb.otvory.length) { Kr(...P(0, 0), p.krab.a / 2 * m, 0.18, 'o'); T(...P(p.krab.a / 2 * 0.72 + 2, p.krab.a / 2 * 0.72 + 2), `Ø ${f(p.krab.a, 1)}`, 2.6); }
    kota(P(-o.Lx / 2, -o.Ly / 2), P(o.Lx / 2, -o.Ly / 2), -6, f(o.Lx, 1));
    kota(P(-o.Lx / 2, -o.Ly / 2), P(-o.Lx / 2, o.Ly / 2), 6, f(o.Ly, 1));
    for (const s of o.svisle) {
      if (s.druh === 'krabice') continue;
      Kr(...P(s.x, s.y), s.r * m, 0.35);
      if (s.rStopa > s.r + 0.1) Kr(...P(s.x, s.y), s.rStopa * m, 0.25);
      if (s.druh === 'kabel') T(...P(s.x + s.r + 1.5, s.y + s.r + 1), `kabel Ø ${f(2 * s.r, 1)}`, 2.3);
    }
    if (o.kabel && o.kabel.kanal) { const ya = o.kabel.y, yb = o.kabel.yKonec; L([P(-o.kabel.r, ya), P(-o.kabel.r, yb)], 0.25, false, 'c'); L([P(o.kabel.r, ya), P(o.kabel.r, yb)], 0.25, false, 'c'); }
    T(A2.x - 2, A2.y - 11, `Pohled na desku (líc) · ${nazevM(m)}${p.orient.sloup === 'svisly' ? ' · sloup svisle' : ''}`, 3.4);

    /* ---------- parametry ---------- */
    const N = K.NAZVY, radky = [];
    const sl = p.sloup, tvarS = sl.tvar === 'hranol' ? (sl.naRoh ? `sloup hranatý ${f(sl.a)} × ${f(sl.b)} na roh` : `sloup hranatý ${f(sl.a)} × ${f(sl.b)}`)
      : sl.tvar === 'polygon' ? `sloup mnohoboký, ${sl.n} stran` : sl.tvar === 'kuzel' ? `sloup kuželový, úbytek ${f(sl.ubytek)} mm/m` : sl.tvar === 'drevo' ? 'sloup dřevěný' : 'sloup kulatý';
    radky.push(['Díl', `${t(N.dil[p.dil])} · ${t(tvarS)}`]);
    radky.push(['Sedlo', o.druh === 'tvar' ? `podle tvaru sloupu, obejmutí ${f(-o.ze, 1)} mm, vůle ${f(p.vule.sedlo, 2)}` : o.druh === 'v' ? `${N.druh.v} ${f(p.sedlo.uhelV, 0)}°, Ø ${f(p.sedlo.Dmin)}–${f(p.sedlo.Dmax)}`
      : o.druh === 'stupne' ? `Stupně Ø ${o.stupne.map(x => f(x)).join(' / ')}, opásání ±${f(o.alfa * 180 / Math.PI, 0)}°`
        : p.sedlo.vlozka ? `Válec Ø ${f(2 * o.Rs, 2)} (sloup ${f(p.sedlo.D)} + vůle + vložka), opásání ±${f(o.alfa * 180 / Math.PI, 0)}°`
          : `Válec Ø ${f(2 * o.Rs, 2)} (sloup ${f(p.sedlo.D)} + vůle), opásání ±${f(o.alfa * 180 / Math.PI, 0)}°`]);
    radky.push(['Deska', `${f(p.deska.W)} × ${f(p.deska.H)} mm, R ${f(o.rDesky, 1)}, tl. ${f(o.td, 1)}`]);
    radky.push(['Nad vrcholem sedla', `${f(o.Zt, 1)} mm; deska nad osou ${f(o.hNadOsou, 1)} mm`]);
    radky.push(['Tělo', p.telo.boky === 'zebra' ? `žebra (dutá), ${p.telo.zeber} × ${f(p.telo.tlZebra, 1)} mm` : N.boky[p.telo.boky]]);
    radky.push(['Ke sloupu', u.druh === 'spona' || u.druh === 'stahovaci' ? `${u.rady.length} × tunel ${f(u.wt, 1)} × ${f(u.ht, 1)} mm, rozteč ${f(p.upev.roztec)}`
      : u.druh === 'trmen' ? `${u.rady.length} × U-třmen ${p.upev.zavit}, rozteč nohou ${f(2 * u.xL, 1)}` : u.druh === 'vruty' ? `${u.rady.length} × vrut Ø ${f(u.d)}`
        : u.druh === 'nyt' ? `${u.rady.length} × šroub ${u.zavit} do nýtovací matice` : u.druh === 'magnety' ? `${u.pozice.length * u.rady.length} × magnet Ø ${f(u.Dm)} × ${f(u.hm)}`
          : u.druh === 'vhb' ? `páska VHB ${f(o.vhb, 1)} mm` : u.druh === 'objimka' ? `${o.obj.ys.length * 2} × ${o.obj.zavit}, uši ${f(p.objimka.usi)} mm, rozteč ${f(2 * o.obj.xs, 1)}` : 'bez upevnění']);
    if (o.klip) radky.push(['Klip', `opásání ${f(p.klip.uhel, 0)}°, otvor ${f(o.klip.otvor, 1)} mm, stěna ${f(p.klip.tl, 1)}`]);
    if (p.dil === 'konzola') radky.push(['Konzola', `odstup ${f(p.konzola.odstup)} mm, posun ${f(p.konzola.bocne)} mm`]);
    if (o.sklon) radky.push(['Sklon desky', `${f(p.deska.sklon, 0)}° podél sloupu`]);
    if (o.rychlo) radky.push(['Rybina', `${f(o.rychlo.w0)}/${f(o.rychlo.w1, 1)} × ${f(o.rychlo.h)} mm, vůle ${f(o.rychlo.sp, 2)}`]);
    if (kb.otvory.length) radky.push(['Krabice', `${N.vzor[p.krab.vzor]} · ${p.krab.zavit} · ${N.prvek[p.krab.prvek]}`]);
    if (p.krab.prvek === 'matice' && kb.otvory.length) radky.push(['Šachta matice', `s ${f(kb.S, 2)}, stěna ${f(p.krab.stena, 1)} mm`]);
    if ((p.krab.prvek === 'vlozka' || p.krab.prvek === 'samorez') && kb.otvory.length) radky.push(['Otvor', `Ø ${f(kb.D, 2)} × ${f(kb.hl, 1)} mm`]);
    if (o.kabel) radky.push(['Kabel', o.kabel.kanal ? `Ø ${f(2 * o.kabel.r, 1)}, kanálek v sedle` : `Ø ${f(2 * o.kabel.r, 1)}`]);
    radky.push(['Tisk', meta.hmotnost ? `${meta.material || p.tisk.material}, lícem dolů, bez podpor, ${f(meta.hmotnost, 0)} g` : `${meta.material || p.tisk.material}, lícem dolů, bez podpor`]);
    let y = 22;
    T(154, y - 4, 'Parametry', 3.2);
    for (const [a, b] of radky) { y += 5; T(154, y, a, 2.5); T(285, y, b, 2.3, 'r'); L([[152, y + 1.3], [287, y + 1.3]], 0.12); }
    if (o.druh === 'v' || o.druh === 'stupne') {
      y += 8; T(154, y, o.druh === 'v' ? 'Sloupy ve V-sedle (deska nad osou)' : 'Stupně (deska nad osou)', 3); y += 1;
      const Ds = o.druh === 'v' ? [...new Set([p.sedlo.Dmin, ...K.SLOUPY.map(s => s.D).filter(D => D > p.sedlo.Dmin && D < p.sedlo.Dmax), p.sedlo.Dmax])].sort((a, b) => a - b) : o.stupne;
      const radek = [];
      for (const D of Ds.slice(0, 12)) { const d = K.dosedani(p, o, D); if (d.sedi) radek.push(`Ø ${f(D)} → ${f(d.h, 1)}`); }
      for (let i = 0; i < radek.length; i += 3) { y += 4.4; T(154, y, radek.slice(i, i + 3).join('   ·   '), 2.3); }
    }

    /* ---------- kusovník ---------- */
    let yk = Math.max(y + 10, 80);
    T(154, yk, 'Kusovník', 3.2); yk += 1.5;
    const kus = (meta.kusovnik || []).slice(0, Math.max(0, Math.floor((H0 - OK - 24 - yk) / 4.4)));
    for (const [n, ks, pz] of kus) { yk += 4.4; T(161, yk, `${ks}×`, 2.5, 'r'); T(163, yk, n, 2.3, 'l', 0, 50); if (pz) T(285, yk, pz, 2, 'r', 0, 44); L([[152, yk + 1.2], [287, yk + 1.2]], 0.12); }

    /* ---------- rám, razítko, kontrolní úsečka ---------- */
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 135, ry = H0 - OK - 22;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 85, ry], [rx + 85, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, p.nazev || 'Podložka', 4, 'l', 0, 44);
    T(rx + 2, ry + 15.5, 'Sloup → krabice (podložka)', 2.6);
    T(rx + 87, ry + 7, meta.datum || '', 2.6);
    T(rx + 87, ry + 15.5, 'rozměry v mm · list 1/1', 2.6);
    const kx = OK + 4, ky = H0 - OK - 4, dl = Math.min(50 * m, 120);
    L([[kx, ky], [kx + dl, ky]], 0.35); L([[kx, ky - 1.5], [kx, ky + 1]], 0.25); L([[kx + dl, ky - 1.5], [kx + dl, ky + 1]], 0.25);
    T(kx + dl + 2, ky + 1, `= ${f(dl / m, 0)} mm (kontrola měřítka)`, 2.3);
    return { W: W0, H: H0, meritko: nazevM(m), m, prvky };
  }

  /* ---------- výstupy ---------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8 + 1)} ${n3(s * 5 + 0.6)}"` : d === 'o' ? ` stroke-dasharray="${n3(6)} ${n3(1.2)} ${n3(1)} ${n3(1.2)}"` : '');
  function svg(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Liberation Sans, Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#ffffff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linecap="round" stroke-linejoin="round"${dash(e.d, e.s)}/>`;
      else if (e.t === 'k') s += `<circle cx="${n3(e.x)}" cy="${n3(e.y)}" r="${n3(e.r)}" fill="none" stroke="#000" stroke-width="${n3(e.s)}"${dash(e.d, e.s)}/>`;
      else {
        const an = e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start', rot = e.u ? ` transform="rotate(${n3(-e.u)} ${n3(e.x)} ${n3(e.y)})"` : '';
        s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${an}" fill="#000"${rot}>${esc(e.txt)}</text>`;
      }
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/→/g, '->').replace(/·/g, '-');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Sloup → krabice – výkres' });
    doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
    for (const e of v.prvky) {
      if (e.t === 'txt') {
        const s = uni ? e.txt : bezDiakritiky(e.txt);
        doc.setFontSize(e.h / 0.3528);
        const w = doc.getTextWidth(s), kk = e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0, ur = (e.u || 0) * Math.PI / 180;
        doc.text(s, e.x - Math.cos(ur) * kk, e.y + Math.sin(ur) * kk, e.u ? { angle: e.u } : undefined);
        continue;
      }
      doc.setLineWidth(e.s);
      if (e.d === 'c') doc.setLineDashPattern([e.s * 8 + 1, e.s * 5 + 0.6], 0); else if (e.d === 'o') doc.setLineDashPattern([6, 1.2, 1, 1.2], 0);
      if (e.t === 'k') doc.circle(e.x, e.y, e.r, 'S');
      else if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
      else { const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z); }
      if (e.d) doc.setLineDashPattern([], 0);
    }
    return doc;
  }

  /** DXF (R12, mm) obrysu desky a otvorů v souřadnicích desky (u vodorovně, v svisle) – pro řezání / vrtací šablonu. */
  function dxf(p, o) {
    const out = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
    const n = x => (Math.round(x * 1000) / 1000).toString();
    const cara = (a, b, vrstva) => out.push('0', 'LINE', '8', vrstva, '10', n(a[0]), '20', n(a[1]), '11', n(b[0]), '21', n(b[1]));
    const kruh = (c, r, vrstva) => out.push('0', 'CIRCLE', '8', vrstva, '10', n(c[0]), '20', n(c[1]), '40', n(r));
    const b = o.obrysU;
    for (let i = 0; i < b.length; i++) cara(b[i], b[(i + 1) % b.length], 'OBRYS');
    const kb = o.krab;
    for (const h of kb.otvory) {
      const r = (kb.naAdapteru && h.role !== 'striska') ? kb.dS / 2 : kb.rStopa;
      kruh([h.u, h.v], Math.max(r, kb.dS / 2), h.role === 'striska' ? 'STRISKA' : 'KRABICE');
      cara([h.u - 3, h.v], [h.u + 3, h.v], 'OSY'); cara([h.u, h.v - 3], [h.u, h.v + 3], 'OSY');
    }
    const zpet = (x, y) => (p.orient.otoceni === 90 ? [y, -(x - o.bx)] : [x - o.bx, y]);
    for (const s of o.svisle) if (s.druh !== 'krabice' && s.druh !== 'striska' && !s.jenDole) kruh(zpet(s.x, s.y), s.r, s.druh.toUpperCase());
    out.push('0', 'ENDSEC', '0', 'EOF');
    return out.join('\n') + '\n';
  }

  const API = { vykres, svg, pdf, dxf, MERITKA };
  if (uzel) module.exports = API; else window.SLK_VYK = API;
})();
