/* ============================================================
   Heritage/kresba.js – z rodokmenu a rozložení udělá výkres (seznam prvků)
   a ten umí vykreslit na plátno, do SVG i do PDF. Obrazovka a všechny
   výstupy tak vždy ukazují totéž.

   Prvky: { t:'r', x,y,w,h,r, vypln, obrys, s }           obdélník
          { t:'c', d:[['M',x,y],['L',x,y],['C',…6],['Z']], obrys, s, vypln, car } čára/tvar
          { t:'t', x,y, txt, v, b, barva, a:'l'|'c'|'r', u }  text (u = úhel ve stupních po směru hodin)
          { t:'o', x,y,w,h, src }                         fotka
   Společné: k = [x0,y0,x1,y1] obálka karty (přeskočí se mimo výřez), pru = průhlednost.
   ============================================================ */
(function (g) {
  'use strict';
  const J = g.HERITAGE || (typeof require !== 'undefined' ? require('./jadro.js') : null);
  const T = s => (g.I18N && g.I18N.t ? g.I18N.t(s) : s);
  const PISMO = '"Liberation Sans", Arial, Helvetica, sans-serif';
  const W = 188;

  const BARVY_TISK = { pozadi: '#ffffff', karta: '#ffffff', text: '#1d232a', slaby: '#4f5963', cara: '#7a858f', okraj: '#b9c2cb', muz: '#2f74b5', zena: '#b8416b', jine: '#7a5aa6', koren: '#c98a00', vyber: '#1f5bb5', svatba: '#a3355c' };
  const BARVY_CB = { pozadi: '#ffffff', karta: '#ffffff', text: '#000000', slaby: '#222222', cara: '#000000', okraj: '#000000', muz: '#000000', zena: '#777777', jine: '#bbbbbb', koren: '#000000', vyber: '#000000', svatba: '#000000' };

  // měření textu: v prohlížeči plátnem, v node odhadem
  let mctx = null;
  function sirka(txt, v, b) {
    if (mctx === null) { try { mctx = g.document.createElement('canvas').getContext('2d') || false; } catch (e) { mctx = false; } }
    if (!mctx) return txt.length * v * (b ? 0.58 : 0.53);
    mctx.font = `${b ? 'bold ' : ''}${v}px ${PISMO}`; return mctx.measureText(txt).width;
  }
  function zkrat(txt, v, b, max) {
    txt = String(txt).replace(/\s+/g, ' ').trim();
    if (sirka(txt, v, b) <= max) return txt;
    let a = 0, c = txt.length;
    while (a < c) { const m = (a + c + 1) >> 1; if (sirka(txt.slice(0, m) + '…', v, b) <= max) a = m; else c = m - 1; }
    return txt.slice(0, a).trimEnd() + '…';
  }

  const VYCHOZI = { datumy: 'roky', mista: true, povolani: true, adresa: false, poznamka: false, foto: true };

  // řádky karty pod jménem
  function radky(p, n) {
    const v = [];
    if (p.birthSurname && p.birthSurname !== p.lastName) v.push({ txt: `${T('roz.')} ${p.birthSurname}` });
    if (n.datumy !== 'ne') {
      const f = n.datumy === 'plna' ? J.datumHezky : J.rokHezky, na = f(p.birthDate), um = f(p.deathDate), z = J.zemrel(p);
      if (n.datumy === 'plna' || n.mista && (p.birthPlace || p.deathPlace)) {
        if (na || n.mista && p.birthPlace) v.push({ txt: ['*', na, n.mista ? p.birthPlace : ''].filter(Boolean).join(' ') });
        if (z) v.push({ txt: ['†', um, n.mista ? p.deathPlace : ''].filter(Boolean).join(' ') });
      } else { const l = J.leta(p); if (l) v.push({ txt: l }); }
    } else if (n.mista && p.birthPlace) v.push({ txt: '* ' + p.birthPlace });
    if (n.povolani && p.occupation) v.push({ txt: p.occupation, i: 1 });
    if (n.adresa && p.address) v.push({ txt: p.address });
    if (n.poznamka && p.notes) v.push({ txt: p.notes, i: 1 });
    return v;
  }
  // všechny karty jsou stejně vysoké – podle nejplnější z nich
  function vyskaKarty(lide, n, fotky) {
    let m = 1;
    for (const p of lide) m = Math.max(m, radky(p, n).length);
    return Math.max(n.foto && fotky && lide.some(p => fotky[p.id]) ? 70 : 0, 30 + m * 14.5 + 5);
  }

  const cara = (b, o) => ({ t: 'c', d: b.map((q, i) => [i ? 'L' : 'M', q[0], q[1]]), ...o });

  /* o: { R, pos, H, rezim:'manual'|'auto'|'butterfly', kridla, koren, vybrany, svetli:Set|null, nast, fotky, barvy } */
  function scena(o) {
    const { R, pos, H, barvy: B } = o, n = o.nast || VYCHOZI, cary = [], karty = [];
    const zvyr = x => !o.svetli || o.svetli.has(x), PRU = 0.28;
    const kr = o.kridla || new Map();
    // --- křídla motýla: vodorovné závorky k rodičům
    for (const [id, s] of kr) {
      const dite = [...R.deti(id)].find(d => (kr.get(d) === s || d === o.koren) && Math.abs(pos.get(d).x - pos.get(id).x) < W * 1.8 && pos.get(d).x !== pos.get(id).x);
      if (!dite) continue;
      const a = pos.get(dite), b = pos.get(id), xa = s < 0 ? a.x : a.x + W, xb = s < 0 ? b.x + W : b.x, xm = (xa + xb) / 2;
      const jde = o.svetli && o.svetli.has(id) && o.svetli.has(dite);
      const nad = dite === o.koren && b.y + H < a.y;      // křídla zvednutá nad výchozí osobu
      cary.push(cara(nad ? [[a.x + W / 2, a.y], [a.x + W / 2, b.y + H / 2], [xb, b.y + H / 2]] : [[xa, a.y + H / 2], [xm, a.y + H / 2], [xm, b.y + H / 2], [xb, b.y + H / 2]], { obrys: jde ? B.vyber : B.cara, s: jde ? 2.4 : 1.5, pru: zvyr(id) && zvyr(dite) ? 1 : PRU }));
    }
    // --- rodiny
    const fam = J.rodiny(R).map(f => ({ ...f, rodice: f.rodice.filter(x => pos.has(x)), deti: f.deti.filter(x => pos.has(x) && !(kr.size && f.rodice.some(r => kr.has(r)) && (x === o.koren || kr.has(x)))) }))
      .filter(f => f.rodice.length && !(kr.size && !f.deti.length && f.rodice.every(x => kr.has(x))));
    const pr = J.pruhy(R, fam, pos, W, H), oblouky = new Map();
    for (const f of fam) {
      const k = J.kotvaRodiny(f.rodice, pos, W, H), par = f.rodice.length === 2, pary = par && f.rodice.every(zvyr);
      if (par) {
        const jeSvatba = R.partneri(f.rodice[0]).includes(f.rodice[1]), sty = { obrys: B.svatba, s: 1.7, pru: pary ? 1 : PRU, car: jeSvatba ? null : [4, 4] };
        if (k.druh === 'vedle') cary.push(cara([[k.a.x + W, k.y], [k.b.x, k.y]], sty));
        else if (k.druh === 'obloukem') { const hk = k.a.x + '|' + k.a.y, ho = oblouky.get(hk) || 0; oblouky.set(hk, ho + 1); const y = k.y + 7 + Math.min(ho, 2) * 5; cary.push(cara([[k.a.x + W * (0.6 + 0.08 * Math.min(ho, 3)), k.a.y + H], [k.a.x + W * (0.6 + 0.08 * Math.min(ho, 3)), y], [k.b.x + W * 0.3, y], [k.b.x + W * 0.3, k.b.y + H]], sty)); k.y = y; }
        else cary.push(cara([[k.a.x + W / 2, k.a.y + H / 2], [k.b.x + W / 2, k.b.y + H / 2]], sty));
      }
      if (!f.deti.length) continue;
      const sv = f.deti.filter(d => o.svetli && o.svetli.has(d) && f.rodice.some(r => o.svetli.has(r)));
      const kresli = (deti, sty) => {
        const dolni = deti.filter(d => pos.get(d).y >= Math.max(...f.rodice.map(r => pos.get(r).y)) + H + 14), ostatni = deti.filter(d => !dolni.includes(d));
        if (dolni.length) {
          const yb = pr.has(f.id) ? pr.get(f.id).y : k.y + 24, xs = dolni.map(d => pos.get(d).x + W / 2);
          const d = [['M', k.x, k.y], ['L', k.x, yb]], a = Math.min(k.x, ...xs), b = Math.max(k.x, ...xs);
          if (b - a > 0.5) d.push(['M', a, yb], ['L', b, yb]);
          dolni.forEach((q, i) => d.push(['M', xs[i], yb], ['L', xs[i], pos.get(q).y]));
          cary.push({ t: 'c', d, ...sty });
        }
        for (const q of ostatni) {        // v ručním rozložení může být dítě i vedle rodičů
          const p = pos.get(q), x2 = p.x + W / 2, y2 = p.y > k.y ? p.y : p.y + H, dy = p.y > k.y ? 40 : -40;
          cary.push({ t: 'c', d: [['M', k.x, k.y], ['C', k.x, k.y + dy, x2, y2 - dy, x2, y2]], ...sty });
        }
      };
      kresli(f.deti, { obrys: B.cara, s: 1.5, pru: o.svetli && !sv.length ? PRU : o.svetli ? 0.55 : 1 });
      if (sv.length) kresli(sv, { obrys: B.vyber, s: 2.4 });
    }
    // --- karty
    for (const [id, q] of pos) {
      const p = R.get(id); if (!p) continue;
      const je = id === o.koren, vyb = id === o.vybrany, bp = { male: B.muz, female: B.zena }[p.gender] || B.jine, x = q.x, y = q.y, kk = [x - 4, y - 4, x + W + 4, y + H + 4], pru = zvyr(id) ? 1 : PRU, pr2 = [];
      if (vyb) pr2.push({ t: 'r', x: x - 3.5, y: y - 3.5, w: W + 7, h: H + 7, r: 10, obrys: B.vyber, s: 2.5 });
      pr2.push({ t: 'r', x, y, w: W, h: H, r: 7, vypln: B.karta, obrys: je ? B.koren : B.okraj, s: je ? 2.4 : 1.1 });
      pr2.push({ t: 'r', x: x + 1.5, y: y + 8, w: 4, h: H - 16, r: 2, vypln: bp });
      const foto = n.foto && o.fotky && o.fotky[id]; let lx = x + 13;
      if (foto) { const fh = Math.min(60, H - 10), fw = fh * 0.8; pr2.push({ t: 'o', x: x + 9, y: y + (H - fh) / 2, w: fw, h: fh, src: foto }); lx = x + 9 + fw + 7; }
      const sx = x + W - 8 - lx, rad = radky(p, n);
      let ty = y + Math.max(17, (H - 17 - rad.length * 14.5) / 2 + 13);
      if (je) pr2.push({ t: 'c', d: hvezda(x + W - 11, y + 11, 5.5), vypln: B.koren });
      const sj = sx - (je && ty < y + 24 ? 12 : 0), vj = [13, 12, 11].find(v => sirka(J.jmeno(p), v, true) <= sj) || 12;
      pr2.push({ t: 't', x: lx, y: ty, txt: zkrat(J.jmeno(p), vj, true, sj), v: vj, b: true, barva: B.text, a: 'l' }); ty += 15.5;
      for (const r of rad) { if (ty > y + H - 3) break; pr2.push({ t: 't', x: lx, y: ty, txt: zkrat(r.txt, 11, false, sx), v: 11, barva: B.slaby, a: 'l' }); ty += 14.5; }
      for (const e of pr2) { e.k = kk; e.pru = pru; karty.push(e); }
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of pos.values()) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + W); y1 = Math.max(y1, q.y + H); }
    if (!pos.size) x0 = y0 = x1 = y1 = 0;
    return { prvky: cary.concat(karty), meze: { x0, y0, x1, y1 } };
  }
  function hvezda(x, y, r) { const d = []; for (let i = 0; i < 10; i++) { const u = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; d.push([i ? 'L' : 'M', x + q * Math.cos(u), y + q * Math.sin(u)]); } d.push(['Z']); return d; }

  /* Vějíř předků: výchozí osoba dole uprostřed, každá generace jeden oblouk. */
  function vejir(o) {
    const { R, koren, barvy: B } = o, pr = [], oblasti = [];
    if (!R.get(koren)) return { prvky: pr, meze: { x0: 0, y0: 0, x1: 0, y1: 0 }, oblasti };
    const gen = J.vyvod(R, koren, o.maxGen || 7), n = gen.length - 1, r0 = 74, tl = [0, 62, 66, 74, 118, 118, 118, 118], roz = n > 3 ? 220 : 200;
    const u0 = -90 - roz / 2, rad = a => a * Math.PI / 180, bod = (r, u) => [r * Math.cos(rad(u)), r * Math.sin(rad(u))];
    const vysec = (r1, r2, a, b) => {
      const d = [], k = Math.max(1, Math.ceil((b - a) / 30)), kr = (b - a) / k, h = 4 / 3 * Math.tan(rad(kr) / 4);
      const ob = (r, z, s) => { for (let i = 0; i < k; i++) { const p = z + s * kr * i, q = p + s * kr, [x1, y1] = bod(r, p), [x2, y2] = bod(r, q), c = h * s; d.push(['C', x1 - c * y1, y1 + c * x1, x2 + c * y2, y2 - c * x2, x2, y2]); } };
      d.push(['M', ...bod(r1, a)], ['L', ...bod(r2, a)]); ob(r2, a, 1); d.push(['L', ...bod(r1, b)]); ob(r1, b, -1); d.push(['Z']); return d;
    };
    let r = r0;
    for (let i = 1; i <= n; i++) {
      const r2 = r + tl[i], ks = roz / gen[i].length;
      gen[i].forEach((id, k) => {
        const a = u0 + k * ks, b = a + ks, p = id && R.get(id), str = (a + b) / 2, dite = gen[i - 1][k >> 1];
        if (!p && !dite) return;
        const bp = p ? (p.gender === 'female' ? B.zena : p.gender === 'male' ? B.muz : B.jine) : B.okraj, vyb = id && id === o.vybrany;
        pr.push({ t: 'c', d: vysec(r + 1, r2 - 1, a + 0.12, b - 0.12), vypln: p ? smes(bp, B.karta, 0.16) : B.karta, obrys: vyb ? B.vyber : B.okraj, s: vyb ? 3 : 1, pru: p ? 1 : 0.6 });
        if (!p) return;
        oblasti.push({ id, r1: r, r2, a, b });
        const ln = J.leta(p), rm = (r + r2) / 2;
        if (i <= 3) {                                          // text napříč výsečí
          const tet = 2 * rm * Math.sin(rad(Math.min(ks, 80)) / 2) * 0.86, u = str + 90, vel = i === 3 ? 11 : 13, [dx, dy] = [Math.cos(rad(str)), Math.sin(rad(str))];
          const kus = sirka(J.jmeno(p), vel, true) > tet && p.lastName ? [[p.firstName, 1], [p.lastName, 1], [ln, 0]] : [[J.jmeno(p), 1], [ln, 0]];
          kus.filter(q => q[0]).forEach(([t, tuc], q, vs) => { const po = ((vs.length - 1) / 2 - q) * (vel + 2.5) - vel * 0.35; pr.push({ t: 't', x: dx * (rm + po), y: dy * (rm + po), txt: zkrat(t, tuc ? vel : 10.5, !!tuc, tet), v: tuc ? vel : 10.5, b: !!tuc, barva: tuc ? B.text : B.slaby, a: 'c', u }); });
        } else {                                               // vnější generace: text po paprsku
          const vlevo = str < -90, u = vlevo ? str + 180 : str, vys = 2 * rm * Math.sin(rad(ks) / 2), dva = ln && vys > 22, vel = Math.max(4.5, Math.min(11, vys * (dva ? 0.42 : 0.72)));
          const dej = (t, po, tuc) => { const [x, y] = bod(rm, str), un = rad(u + 90); pr.push({ t: 't', x: x + Math.cos(un) * po, y: y + Math.sin(un) * po, txt: zkrat(t, vel, tuc, tl[i] - 10), v: vel, b: tuc, barva: tuc ? B.text : B.slaby, a: 'c', u }); };
          if (dva) { dej(J.jmeno(p), -vel * 0.2, true); dej(ln, vel * 1.0, false); } else dej(J.jmeno(p) + (ln ? ', ' + ln : ''), vel * 0.35, false);
        }
      });
      r = r2;
    }
    const p = R.get(koren), kruh = [['M', r0, 0]], c = r0 * 0.5523;
    kruh.push(['C', r0, c, c, r0, 0, r0], ['C', -c, r0, -r0, c, -r0, 0], ['C', -r0, -c, -c, -r0, 0, -r0], ['C', c, -r0, r0, -c, r0, 0], ['Z']);
    pr.push({ t: 'c', d: kruh, vypln: B.karta, obrys: koren === o.vybrany ? B.vyber : B.koren, s: 2.5 });
    const jm = [p.firstName, p.lastName].filter(Boolean); if (!jm.length) jm.push(J.jmeno(p));
    jm.forEach((t, i) => pr.push({ t: 't', x: 0, y: -8 + i * 17 - (jm.length - 1) * 4, txt: zkrat(t, 14, true, r0 * 1.75), v: 14, b: true, barva: B.text, a: 'c' }));
    if (J.leta(p)) pr.push({ t: 't', x: 0, y: 28, txt: J.leta(p), v: 11, barva: B.slaby, a: 'c' });
    oblasti.push({ id: koren, r1: 0, r2: r0, a: -360, b: 360 });
    const yy = Math.max(r0, bod(r, u0)[1]) + 6, xx = n ? (roz >= 180 ? r : r * Math.sin(rad(roz / 2))) : r0;
    return { prvky: pr, meze: { x0: -xx - 4, y0: -r - 4, x1: xx + 4, y1: yy }, oblasti };
  }
  function vejirPod(s, x, y) {
    const r = Math.hypot(x, y); let u = Math.atan2(y, x) * 180 / Math.PI; if (u > 90) u -= 360;
    const o = s.oblasti.find(q => r >= q.r1 && r < q.r2 && u >= q.a && u < q.b); return o ? o.id : null;
  }
  function rgb(h) { const m = String(h).match(/^#([0-9a-f]{6})/i); if (m) { const v = parseInt(m[1], 16); return [v >> 16, v >> 8 & 255, v & 255]; } const k = String(h).match(/[\d.]+/g); return k && k.length >= 3 ? k.slice(0, 3).map(Number) : [128, 128, 128]; }
  const smes = (a, b, p) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v * p + y[i] * (1 - p)).toString(16).padStart(2, '0')).join(''); };

  /* ================= PLÁTNO ================= */
  const obrazky = new Map();
  function obrazek(src, hotovo) {
    let i = obrazky.get(src);
    if (!i) { i = new Image(); i.onload = () => hotovo && hotovo(); i.src = src; obrazky.set(src, i); }
    return i.complete && i.naturalWidth ? i : null;
  }
  // před ukládáním obrázku počkat, až se fotky rozbalí
  const nactiObrazky = seznam => Promise.all(seznam.map(q => { obrazek(q); return obrazky.get(q).decode().catch(() => {}); }));
  function cesta(ctx, d) { ctx.beginPath(); for (const q of d) q[0] === 'M' ? ctx.moveTo(q[1], q[2]) : q[0] === 'L' ? ctx.lineTo(q[1], q[2]) : q[0] === 'C' ? ctx.bezierCurveTo(q[1], q[2], q[3], q[4], q[5], q[6]) : ctx.closePath(); }
  // vyrez = [x0,y0,x1,y1] ve světových souřadnicích, meritko = px na jednotku (malé texty se vynechají)
  function naPlatno(ctx, prvky, { vyrez, meritko = 1, hotovo } = {}) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    for (const e of prvky) {
      if (vyrez && e.k && (e.k[2] < vyrez[0] || e.k[0] > vyrez[2] || e.k[3] < vyrez[1] || e.k[1] > vyrez[3])) continue;
      if (e.t === 't' && e.v * meritko < 3) continue;
      ctx.globalAlpha = e.pru ?? 1;
      if (e.t === 'r') { ctx.beginPath(); ctx.roundRect(e.x, e.y, e.w, e.h, e.r || 0); if (e.vypln) { ctx.fillStyle = e.vypln; ctx.fill(); } if (e.obrys) { ctx.strokeStyle = e.obrys; ctx.lineWidth = e.s; ctx.stroke(); } }
      else if (e.t === 'c') { cesta(ctx, e.d); if (e.vypln) { ctx.fillStyle = e.vypln; ctx.fill(); } if (e.obrys) { ctx.strokeStyle = e.obrys; ctx.lineWidth = e.s; ctx.setLineDash(e.car || []); ctx.stroke(); ctx.setLineDash([]); } }
      else if (e.t === 't') {
        ctx.font = `${e.b ? 'bold ' : ''}${e.v}px ${PISMO}`; ctx.fillStyle = e.barva; ctx.textBaseline = 'alphabetic'; ctx.textAlign = e.a === 'c' ? 'center' : e.a === 'r' ? 'right' : 'left';
        if (e.u) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.u * Math.PI / 180); ctx.fillText(e.txt, 0, 0); ctx.restore(); } else ctx.fillText(e.txt, e.x, e.y);
      } else if (e.t === 'o') { const i = obrazek(e.src, hotovo); if (i) { ctx.save(); ctx.beginPath(); ctx.roundRect(e.x, e.y, e.w, e.h, 4); ctx.clip(); ctx.drawImage(i, e.x, e.y, e.w, e.h); ctx.restore(); } }
    }
    ctx.globalAlpha = 1;
  }

  /* ================= SVG ================= */
  const n2 = x => String(Math.round(x * 100) / 100), esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function svg(s, { okraj = 30, barvy, nadpis } = {}) {
    const m = s.meze, hl = nadpis ? 40 : 0, x = m.x0 - okraj, y = m.y0 - okraj - hl, w = m.x1 - m.x0 + 2 * okraj, h = m.y1 - m.y0 + 2 * okraj + hl;
    let v = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)}" width="${n2(w)}" height="${n2(h)}" font-family="Liberation Sans, Arial, Helvetica, sans-serif"><rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="${barvy.pozadi}"/>`;
    if (nadpis) v += `<text x="${n2(x + w / 2)}" y="${n2(y + 38)}" font-size="24" font-weight="bold" text-anchor="middle" fill="${barvy.text}">${esc(nadpis)}</text>`;
    let i = 0;
    for (const e of s.prvky) {
      const op = e.pru !== undefined && e.pru < 1 ? ` opacity="${e.pru}"` : '', st = e.obrys ? ` stroke="${e.obrys}" stroke-width="${n2(e.s)}"` : '';
      if (e.t === 'r') v += `<rect x="${n2(e.x)}" y="${n2(e.y)}" width="${n2(e.w)}" height="${n2(e.h)}" rx="${e.r || 0}" fill="${e.vypln || 'none'}"${st}${op}/>`;
      else if (e.t === 'c') v += `<path d="${e.d.map(q => q[0] + q.slice(1).map(n2).join(' ')).join('')}" fill="${e.vypln || 'none'}"${st}${e.car ? ` stroke-dasharray="${e.car.join(' ')}"` : ''}${op}/>`;
      else if (e.t === 't') v += `<text x="${n2(e.x)}" y="${n2(e.y)}" font-size="${n2(e.v)}"${e.b ? ' font-weight="bold"' : ''} fill="${e.barva}"${e.a !== 'l' ? ` text-anchor="${e.a === 'c' ? 'middle' : 'end'}"` : ''}${e.u ? ` transform="rotate(${n2(e.u)} ${n2(e.x)} ${n2(e.y)})"` : ''}${op}>${esc(e.txt)}</text>`;
      else if (e.t === 'o') { i++; v += `<clipPath id="f${i}"><rect x="${n2(e.x)}" y="${n2(e.y)}" width="${n2(e.w)}" height="${n2(e.h)}" rx="4"/></clipPath><image x="${n2(e.x)}" y="${n2(e.y)}" width="${n2(e.w)}" height="${n2(e.h)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#f${i})" href="${esc(e.src)}"${op}/>`; }
    }
    return v + '</svg>';
  }

  /* ================= PDF =================
     Vektorově, na jeden list nebo rozdělené na listy k slepení. */
  const LISTY = { a4: [210, 297], a3: [297, 420], a2: [420, 594], a1: [594, 841], a0: [841, 1189] };
  function plan(meze, { format = 'a4', orientace = 'auto', listu = 1, okraj = 8, presah = 10, hlava = 9 }) {
    const [a, b] = LISTY[format], w = Math.max(1, meze.x1 - meze.x0), h = Math.max(1, meze.y1 - meze.y0);
    const pokus = naSirku => {
      const [pw, ph] = naSirku ? [b, a] : [a, b], uw = pw - 2 * okraj, uh = ph - 2 * okraj - hlava;
      if (listu <= 1) return { pw, ph, uw, uh, sl: 1, ra: 1, k: Math.min(uw / w, uh / h, 0.45) };
      // „listu“ = počet listů vedle sebe; svisle tolik, kolik je potřeba
      const cw = listu * uw - (listu - 1) * presah, k = Math.min(cw / w, 0.45), ra = Math.max(1, Math.ceil((h * k - presah) / (uh - presah) - 1e-6)), sl = Math.max(1, Math.ceil((w * k - presah) / (uw - presah) - 1e-6));
      return { pw, ph, uw, uh, sl, ra, k };
    };
    const na = pokus(true), vy = pokus(false);
    const v = orientace === 'sirka' ? na : orientace === 'vyska' ? vy : listu <= 1 ? (na.k >= vy.k ? na : vy) : (na.sl * na.ra / na.k <= vy.sl * vy.ra / vy.k ? na : vy);
    return { ...v, naSirku: v === na, okraj, presah, hlava, celkem: v.sl * v.ra };
  }
  // poloha listu r/c ve světových souřadnicích [x0, y0, x1, y1]
  function oblastListu(m, p, r, c) {
    const x = p.sl === 1 ? (p.uw - (m.x1 - m.x0) * p.k) / 2 : 0, y = p.ra === 1 ? (p.uh - (m.y1 - m.y0) * p.k) / 2 : 0;
    const x0 = m.x0 + (c * (p.uw - p.presah) - x) / p.k, y0 = m.y0 + (r * (p.uh - p.presah) - y) / p.k; return [x0, y0, x0 + p.uw / p.k, y0 + p.uh / p.k];
  }
  // jen listy, na kterých něco je: [[r, c], …]
  function listy(s, p) {
    const v = []; for (let r = 0; r < p.ra; r++) for (let c = 0; c < p.sl; c++) {
      const o = oblastListu(s.meze, p, r, c), ob = e => { if (e.k) return e.k; if (e.t === 't') return [e.x, e.y, e.x, e.y]; const q = [Infinity, Infinity, -Infinity, -Infinity]; for (const d of e.d) for (let i = 1; i < d.length; i += 2) { q[0] = Math.min(q[0], d[i]); q[1] = Math.min(q[1], d[i + 1]); q[2] = Math.max(q[2], d[i]); q[3] = Math.max(q[3], d[i + 1]); } return q; };
      if (p.celkem === 1 || s.prvky.some(e => { const q = ob(e); return q[2] > o[0] && q[0] < o[2] && q[3] > o[1] && q[1] < o[3]; })) v.push([r, c]);
    } return v;
  }
  const bezDiakritiky = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/†/g, '+');
  function pdf(jsPDF, s, { format, orientace, listu, nadpis, pata, pisma, barvy }) {
    const p = plan(s.meze, { format, orientace, listu }), doc = new jsPDF({ unit: 'mm', format: [Math.min(p.pw, p.ph), Math.max(p.pw, p.ph)], orientation: p.naSirku ? 'l' : 'p', compress: true });
    let uni = false;
    if (pisma && pisma.normal) { doc.addFileToVFS('LS.ttf', pisma.normal); doc.addFont('LS.ttf', 'LS', 'normal'); doc.addFileToVFS('LSB.ttf', pisma.bold || pisma.normal); doc.addFont('LSB.ttf', 'LS', 'bold'); uni = true; }
    const pismo = b => doc.setFont(uni ? 'LS' : 'helvetica', b ? 'bold' : 'normal'), txt = t => (uni ? t : bezDiakritiky(t));
    doc.setProperties({ title: nadpis || 'Rodokmen', creator: 'Heritage' });
    const seznam = listy(s, p);
    const pozadi = rgb(barvy.pozadi);
    seznam.forEach(([r, c], poradi) => {
      if (poradi) doc.addPage([Math.min(p.pw, p.ph), Math.max(p.pw, p.ph)], p.naSirku ? 'l' : 'p');
      const [vx0, vy0, vx1, vy1] = oblastListu(s.meze, p, r, c), ox = p.okraj - vx0 * p.k, oy = p.okraj + p.hlava - vy0 * p.k, X = x => ox + x * p.k, Y = y => oy + y * p.k;
      doc.saveGraphicsState();
      if (p.celkem > 1) { doc.rect(p.okraj, p.okraj + p.hlava, p.uw, p.uh, null); doc.clip(); doc.discardPath(); }
      for (const e of s.prvky) {
        if (e.k && (e.k[2] < vx0 || e.k[0] > vx1 || e.k[3] < vy0 || e.k[1] > vy1)) continue;
        // průhlednost se do PDF přepočítá na světlejší barvu
        const bar = h => (e.pru < 1 ? rgb(smes(h, barvy.pozadi, e.pru)) : rgb(h)), druh = e.vypln && e.obrys ? 'FD' : e.vypln ? 'F' : 'S';
        if (e.vypln) doc.setFillColor(...bar(e.vypln)); if (e.obrys) { doc.setDrawColor(...bar(e.obrys)); doc.setLineWidth(Math.max(0.1, e.s * p.k)); }
        if (e.t === 'r') doc.roundedRect(X(e.x), Y(e.y), e.w * p.k, e.h * p.k, (e.r || 0) * p.k, (e.r || 0) * p.k, druh);
        else if (e.t === 'c') {
          if (e.car) doc.setLineDashPattern(e.car.map(q => q * p.k), 0);
          for (const q of e.d) q[0] === 'M' ? doc.moveTo(X(q[1]), Y(q[2])) : q[0] === 'L' ? doc.lineTo(X(q[1]), Y(q[2])) : q[0] === 'C' ? doc.curveTo(X(q[1]), Y(q[2]), X(q[3]), Y(q[4]), X(q[5]), Y(q[6])) : doc.close();
          druh === 'FD' ? doc.fillStroke() : druh === 'F' ? doc.fill() : doc.stroke();
          if (e.car) doc.setLineDashPattern([], 0);
        } else if (e.t === 't') {
          pismo(e.b); doc.setFontSize(e.v * p.k / 0.352778); doc.setTextColor(...bar(e.barva));
          const t = txt(e.txt); let x = X(e.x), y = Y(e.y); const sir = doc.getTextWidth(t), po = e.a === 'c' ? sir / 2 : e.a === 'r' ? sir : 0, u = (e.u || 0) * Math.PI / 180;
          x -= po * Math.cos(u); y -= po * Math.sin(u);
          doc.text(t, x, y, e.u ? { angle: -e.u } : undefined);
        } else if (e.t === 'o') { try { doc.addImage(e.src, 'JPEG', X(e.x), Y(e.y), e.w * p.k, e.h * p.k, 'f' + e.src.length + e.src.slice(-24), 'FAST'); } catch (x) { /* poškozená fotka výkres nezastaví */ } }
      }
      doc.restoreGraphicsState();
      doc.setTextColor(...rgb(barvy.text)); pismo(true); doc.setFontSize(format === 'a4' ? 12 : 16);
      if (nadpis && !poradi) doc.text(txt(nadpis), p.okraj, p.okraj + 5);
      pismo(false); doc.setFontSize(7); doc.setTextColor(90, 90, 90);
      const vp = [p.celkem > 1 ? `${T('list')} ${r + 1}/${c + 1}` : '', pata || ''].filter(Boolean).join('   ');
      if (vp) doc.text(txt(vp), p.pw - p.okraj, p.okraj + 4, { align: 'right' });
      if (p.celkem > 1) {                                      // značky pro slepení: kde začíná sousední list
        doc.setDrawColor(150, 150, 150); doc.setLineWidth(0.15); const y0 = p.okraj + p.hlava, x1 = p.okraj + p.uw - p.presah, y1 = y0 + p.uh - p.presah;
        if (c < p.sl - 1) { doc.line(x1, y0 - 3, x1, y0); doc.line(x1, y0 + p.uh, x1, y0 + p.uh + 3); }
        if (r < p.ra - 1) { doc.line(p.okraj - 3, y1, p.okraj, y1); doc.line(p.okraj + p.uw, y1, p.okraj + p.uw + 3, y1); }
      }
    });
    return { doc, plan: { ...p, listu: seznam.length } };
  }

  const api = { nactiObrazky, W, VYCHOZI, BARVY_TISK, BARVY_CB, LISTY, scena, vejir, vejirPod, vyskaKarty, naPlatno, svg, pdf, plan, listy, smes, zkrat, sirka, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.HERITAGE_KRESBA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
