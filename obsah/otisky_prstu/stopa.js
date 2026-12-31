/* ============================================================
   Otisky prstů – z předlohy (jadro.js) obraz: kontrolní otisk černí nebo stopa z místa.
   Každý obraz téhož prstu má jiné natočení, protažení kůže, přítlak, výřez a šum, ale tytéž markanty;
   jejich polohy se přepočítají stejným zobrazením jako kresba, takže pravda odpovídá tomu, co je vidět.
   Bez DOM. Výstupem je šedotónové pole, ne model ani zrcadlená předloha k výrobě čehokoli.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'), require('./poskozeni.js'));
  else koren.OTISKY_STOPA = tovarna(koren.OTISKY, koren.OTISKY_POSKOZENI);
})(typeof self !== 'undefined' ? self : this, function (J, PO) {
  'use strict';
  const { W, H, nahoda, smisej, hladkySum, pocetSumu, kubicky, hladce } = J, PI = Math.PI;

  /* prostředí: podklad, barva linie, tečkování podkladu, zrno v linii */
  const PROSTREDI = {
    cern:   { podklad: 246, linie: 30, tecky: 0.02, zrno: 0.10, tahy: 0 },     // daktyloskopická čerň na kartě
    prasek: { podklad: 205, linie: 62, tecky: 0.20, zrno: 0.30, tahy: 0.5 },   // tmavý prášek na světlém podkladu
    svetly: { podklad: 44, linie: 206, tecky: 0.20, zrno: 0.30, tahy: 0.5 }    // světlý prášek na tmavém podkladu
  };

  /* pomalu se měnící šum: spočítat na řídké mřížce a číst bilineárně (kreslí se milion bodů, stroj může být slabý) */
  function ridky(r, w, h, k, krok, naRadu) {
    const s = hladkySum(r, w, h, k), nx = Math.ceil(w / krok) + 2, ny = Math.ceil(h / krok) + 2, g = new Float32Array(nx * ny);
    const uzel = naRadu ? p => { if (g[p] !== g[p]) g[p] = s((p % nx) * krok, Math.floor(p / nx) * krok); } : null;       // jen pravda bez kresby: stačí pár uzlů, spočítají se, až jsou potřeba
    if (naRadu) g.fill(NaN); else for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = s(i * krok, j * krok);
    const f = (x, y) => {
      let u = x / krok, v = y / krok; u = u < 0 ? 0 : u > nx - 1.001 ? nx - 1.001 : u; v = v < 0 ? 0 : v > ny - 1.001 ? ny - 1.001 : v;
      const i = u | 0, j = v | 0, p = j * nx + i; u -= i; v -= j; if (uzel) { uzel(p); uzel(p + 1); uzel(p + nx); uzel(p + nx + 1); } return (1 - v) * ((1 - u) * g[p] + u * g[p + 1]) + v * ((1 - u) * g[p + nx] + u * g[p + nx + 1]);
    };
    f.meze = () => { let a = 0; for (let p = 0; p < g.length; p++) { const c = Math.abs(g[p]); if (c > a) a = c; } return a; }; return f;
  }
  /* drobný šum: dlaždice 256×256, čtená bilineárně dokola */
  function dlazdice(r, k, vynech) {
    if (vynech) { r.preskoc(pocetSumu(256, 256, k)); return null; }
    const s = hladkySum(r, 256, 256, k), g = new Float32Array(65536); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) g[j * 256 + i] = s(i, j);
    return (x, y) => { x += 5120; y += 5120; const i = x | 0, j = y | 0, u = x - i, v = y - j, a = (j & 255) * 256, b = ((j + 1) & 255) * 256, m = i & 255, n = (i + 1) & 255; return (1 - v) * ((1 - u) * g[a + m] + u * g[a + n]) + v * ((1 - u) * g[b + m] + u * g[b + n]); };
  }

  /* plocha dotyku v předloze: superelipsa s nerovným okrajem; 1 uvnitř, 0 venku */
  function dotykFn(d, r, naRadu) {
    const s = ridky(r, W, H, 60, 8, naRadu), s2 = ridky(r, W, H, 11, 3, naRadu), c = Math.cos(d.u || 0), z = Math.sin(d.u || 0);
    // uvnitř i venku je hodnota přesně 1 a 0; kde to jde poznat z kruhové normy, mocniny se nepočítají (superelipsa leží mezi 0,955násobkem a jednonásobkem)
    const sum = naRadu ? 9 : 0.032 * s.meze() + 0.014 * s2.meze() + 1e-6, m = Math.min(d.rx, d.ry) / 26, dov = naRadu ? -1 : Math.max(0, 1 - sum - 0.55 / m) ** 2 - 1e-9, ven = naRadu ? 1e99 : ((1 + sum + 0.45 / m) / 0.9558) ** 2 * 1.0001;
    return (x, y) => {
      const a = x - d.x, b = y - d.y, u = (a * c + b * z) / d.rx, v = (-a * z + b * c) / d.ry, kr = u * u + v * v; if (kr < dov) return 1; if (kr > ven) return 0;
      const e = Math.pow(Math.pow(Math.abs(u), 2.3) + Math.pow(Math.abs(v), 2.3), 1 / 2.3);
      return 1 - hladce(0, 1, (e - 1 + 0.032 * s(x, y) + 0.014 * s2(x, y)) * Math.min(d.rx, d.ry) / 26 + 0.55);
    };
  }

  /* volby: seed, uhel (°), deform (body), dotyk {x,y,rx,ry,u}, pritlak −1…1, sucho 0…1, sum 0…1, smaz 0…1, skvrny 0…1,
     prostredi, meritko (obrazových bodů na bod předlohy), stred (true = dotyk doprostřed obrazu) */
  function otisk(F, volby) {
    const O = Object.assign({ seed: 1, uhel: 0, deform: 0, pritlak: 0, sucho: 0, sum: 0.25, smaz: 0, skvrny: 0, prostredi: 'cern', meritko: 2, stred: false }, volby);
    const d = O.dotyk || { x: W / 2, y: 292, rx: 176, ry: 236, u: 0 }, r = nahoda(smisej(O.seed, 'otisk')), jp = !!O.jenPravda, P = PROSTREDI[O.prostredi], M = O.meritko;
    const w = Math.round((O.w || W) * M), h = Math.round((O.h || H) * M), Px = w / M / 2, Py = h / M / 2;
    const cx = O.stred ? d.x : W / 2, cy = O.stred ? d.y : H / 2, al = O.uhel * PI / 180, ca = Math.cos(al), sa = Math.sin(al);
    // protažení kůže: hladké posunutí, u středu dotyku malé, k okraji větší (kůže tam po podložce klouže)
    const dx = ridky(r, W, H, 150, 10, jp), dy = ridky(r, W, H, 150, 10, jp), tah = [r.mezi(-1, 1), r.mezi(-1, 1)];
    const D = (x, y) => { const q = Math.min(1, ((x - d.x) ** 2 + (y - d.y) ** 2) / (150 * 150)); return [O.deform * (0.75 * dx(x, y) + tah[0] * q), O.deform * (0.75 * dy(x, y) + tah[1] * q)]; };
    const doObrazu = (qx, qy) => { let x = qx, y = qy; if (O.deform) for (let i = 0; i < 12; i++) { const e = D(x, y); x = qx - e[0]; y = qy - e[1]; } const a = x - cx, b = y - cy; return [Px + a * ca - b * sa, Py + a * sa + b * ca]; };
    const natoc = (qx, qy, t) => { const a = doObrazu(qx, qy), b = doObrazu(qx + 5 * Math.cos(t), qy - 5 * Math.sin(t)); return Math.atan2(-(b[1] - a[1]), b[0] - a[0]); };

    const dotyk = dotykFn(d, r, jp), sP = ridky(r, W, H, 70, 8, jp), sT = ridky(r, W, H, 26, 5, jp), sSm = ridky(r, W, H, 85, 8, jp), sucha = ridky(r, W, H, 34, 5, jp);
    const jemny = dlazdice(r, 3.2, jp), hrube = dlazdice(r, 7, jp), smSm = r.mezi(0, PI), smD = [Math.cos(smSm), Math.sin(smSm)];
    const zrnoN = 251 * 257, zrno = jp ? null : new Float32Array(zrnoN); if (jp) r.preskoc(zrnoN); else for (let i = 0; i < zrnoN; i++) zrno[i] = r() - 0.5;
    // pro čitelný otisk se práh drží v mezích, ve kterých je druh každého markantu zaručený (viz J.JAS)
    const mez = J.JAS - 0.03, prahZaklad = (x, y) => 0.05 - 0.17 * O.pritlak + 0.055 * sP(x, y);
    const oter = F.skody ? PO.oterFn(F.skody) : null, sucho = (x, y) => O.sucho > 0 ? 0.95 * O.sucho * hladce(0.05, 1.5, sucha(x, y) + 0.5 * O.sucho) : 0, vada = oter ? (x, y) => sucho(x, y) + oter(x, y) : sucho;
    const smazani = (x, y) => O.smaz > 0 ? hladce(1.15 - 1.5 * O.smaz, 2.0 - 1.5 * O.smaz, sSm(x, y)) : 0;
    // póry do vlastní mapky (dvojnásobné rozlišení předlohy)
    const pw = W * 2, por = jp ? null : new Float32Array(pw * H * 2);
    if (!O.jenPravda) for (const q of F.pory) { const R = 5, s2 = 2 * (q.r * 1.25) ** 2, X = Math.round(q.x * 2), Y = Math.round(q.y * 2); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= pw || b >= H * 2) continue; por[b * pw + a] += Math.exp(-((a - q.x * 2) ** 2 + (b - q.y * 2) ** 2) / s2); } }
    const silaPoru = 0.95 * (1 - 0.35 * Math.max(0, O.pritlak));

    const data = new Uint8ClampedArray(O.jenPravda ? 0 : w * h), uT = r.mezi(-0.5, 0.5), bezTahu = jp || !P.tahy, tahy = ridky(r, w + h, 400, 9, 2, bezTahu), tahyV = ridky(r, w, h, 120, 12, bezTahu);
    const skv = []; for (let i = 0; i < Math.round(O.skvrny * 9); i++) skv.push([r.mezi(0, w), r.mezi(0, h), r.mezi(3, 13) * M, r.mezi(3, 10) * M, r.mezi(0.3, 0.8)]);
    const cT = Math.cos(uT), sTt = Math.sin(uT);
    if (!O.jenPravda) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, z = zrno[(x * 131 + y * 7919 + (x * y) % 61) % zrnoN], ax = x / M - Px, ay = y / M - Py; let qx = cx + ax * ca + ay * sa, qy = cy - ax * sa + ay * ca, a = 0;
      if (O.deform) { const e = D(qx, qy); qx += e[0]; qy += e[1]; }
      if (qx > 2 && qy > 2 && qx < W - 3 && qy < H - 3) {
        const c = dotyk(qx, qy);
        if (c > 0.01) {
          let f = kubicky(F.pole, W, H, qx, qy);
          const sm = smazani(qx, qy);
          if (sm > 0.02) { let s = f, n = 1; const L = 7.5 * sm; for (const t of [-1, -0.66, -0.33, 0.33, 0.66, 1]) { s += kubicky(F.pole, W, H, qx + t * L * smD[0], qy + t * L * smD[1]); n++; } f = s / n; }
          let T = prahZaklad(qx, qy) + O.sum * (0.10 * jemny(qx * 2, qy * 2) + 0.05 * sT(qx, qy)); T = T < -mez ? -mez : T > mez ? mez : T;
          if (P.tahy) T += O.sum * 0.5 * Math.max(0, hrube(qx * 2, qy * 2) - 0.55);
          T += vada(qx, qy) + 1.75 * (1 - c) * (1 + 0.5 * jemny(qx * 2 + 40, qy * 2)); if (sm > 0.02) T -= 0.16 * sm;
          a = hladce(-0.24, 0.24, f - T);
          if (a > 0) { const X = Math.min(pw - 1, Math.round(qx * 2)), Y = Math.min(H * 2 - 1, Math.round(qy * 2)); a *= 1 - Math.min(0.9, silaPoru * por[Y * pw + X]) * (1 - sm); a *= Math.min(1, 0.90 + 0.07 * sT(qx, qy) + P.zrno * z * 1.6) * (0.55 + 0.45 * hladce(0, 0.7, c)); }
          if (O.prostredi !== 'cern') a = Math.max(a, 0.10 * c);      // mezi liniemi zůstane trochu prášku
        }
      }
      let b = P.tecky * Math.max(0, z - 0.33) * 5;
      if (P.tahy) { const t = tahy(Math.abs(x * cT - y * sTt) * 1.0, (x * sTt + y * cT) * 0.02 + 40); b += P.tahy * O.sum * 0.15 * Math.max(0, t + 0.9 * tahyV(x, y) - 0.4); }
      for (const s of skv) { const e = ((x - s[0]) / s[2]) ** 2 + ((y - s[1]) / s[3]) ** 2; if (e < 1.6) b = Math.max(b, s[4] * (1 - hladce(0.5, 1.6, e + 0.35 * jemny(x / M, y / M)))); }
      a = Math.min(1, a + b * (1 - a));
      data[p] = P.podklad + (P.linie - P.podklad) * a + z * (P.tahy ? 11 : 4);
    }
    /* pravda: poloha v obraze a čitelnost 0…1 z týchž vlivů, které kazí kresbu */
    const kvalita = (x, y) => { let k = 1; for (const [i, j] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) k = Math.min(k, hladce(0.72, 0.97, dotyk(x + i, y + j)) * (1 - hladce(0.12, 0.42, vada(x + i, y + j))) * (1 - hladce(0.22, 0.6, smazani(x + i, y + j)))); 
      const o = doObrazu(x, y); for (const s of skv) { const e = ((o[0] * M - s[0]) / s[2]) ** 2 + ((o[1] * M - s[1]) / s[3]) ** 2; k = Math.min(k, hladce(1, 2.2, e)); } return k; };
    const v = b => { const o = doObrazu(b.x, b.y); return { x: o[0], y: o[1] }; }, uvnitr = o => o.x > 6 && o.y > 6 && o.x < w / M - 6 && o.y < h / M - 6;
    const markanty = F.markanty.map(m => { const o = v(m), k = uvnitr(o) ? Math.min(...m.casti.map(c => kvalita(c.x, c.y))) : 0; return { id: m.id, x: o.x, y: o.y, druh: m.druh, uhel: natoc(m.x, m.y, m.uhel), kvalita: k, sporny: m.sporny, citelny: k > 0.5 && !m.sporny && !m.zniceny, casti: m.casti.map(c => ({ ...v(c), druh: c.druh })) }; });
    const zv = b => { const o = v(b); return { x: o.x, y: o.y, videt: uvnitr(o) && dotyk(b.x, b.y) > 0.6 }; };
    const po = F.pocitani && { pocet: F.pocitani.pocet, C: zv(F.pocitani.C), D: zv(F.pocitani.D), pruseciky: F.pocitani.pruseciky.map(v) };
    const smery = []; if (O.smery) for (let y = 12; y < H; y += 17) for (let x = 12; x < W; x += 17) if (dotyk(x, y) > 0.6) { const o = v({ x, y }); if (uvnitr(o)) smery.push([o.x, o.y, natoc(x, y, F.smer(x, y))]); }
    const vystup = { w, h, meritko: M, smery, data, lam: F.lam, typ: F.typ, vybeh: F.vybeh, seed: F.seed, volby: { ...O, dotyk: d }, markanty, jadra: F.jadra.map(zv), delty: F.delty.map(zv), pocitani: po };
    // poškození: čáry a sedřená místa, konce linií, které nejsou markanty, a čísla markantů, které jizva zničila
    if (F.skody) {
      vystup.skody = F.skody.map(s => { const b = s.druh === 'oter' ? Array.from({ length: 24 }, (_, i) => { const t = i * PI / 12, a = 1.1 * s.rx * Math.cos(t), c = 1.1 * s.ry * Math.sin(t); return { x: s.x + a * Math.cos(s.u) - c * Math.sin(s.u), y: s.y + a * Math.sin(s.u) + c * Math.cos(s.u) }; }) : s.body.map(q => ({ x: q[0], y: q[1] })); return { druh: s.druh, body: b.map(q => ({ ...v(q), v: s.druh === 'oter' || dotyk(q.x, q.y) > 0.3 ? 1 : 0 })) }; });
      vystup.vady = F.vady.map(m => { const o = v(m); return { x: o.x, y: o.y, druh: m.druh, puvod: m.puvod, d: m.d, casti: m.casti.map(c => ({ ...v(c), druh: c.druh })), videt: uvnitr(o) && kvalita(m.x, m.y) > 0.5 }; }); vystup.znicene = F.markanty.filter(m => m.zniceny).map(m => m.id);
    }
    return vystup;
  }
  return { otisk, PROSTREDI };
});
