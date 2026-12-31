/* ============================================================
   karetky/latka.js – kreslení tkaniny z volných úseků nití (KARETKY.floaty), ne z barevných polí

   Každý úsek je skutečný kus nitě ležící na povrchu: nad kterými útky a u kterého okraje karetky v nich leží.
   Souřadnice: sloupec = karetka (šířka bk), řádek = útek (výška hr); 1. řádek je dole, konec tkaní nahoře.
   Rub se kreslí při pohledu na rub: pás otočený kolem podélné osy, takže karetka 1 je vpravo.
   Silnější příze má tlustší nit; s o.pomerne je i karetka v pásu tím širší (K.sirky), jinak zůstává pravidelná mřížka pro kreslení.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.KARETKY;
  const rgb = b => [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  const CERNA = [18, 14, 20], BILA = [255, 252, 244];
  const pamet = new Map(); let pametKlic = '';

  function platno(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

  /** Jeden steh jako obrázek: x = strany okraje v jednotlivých útcích (dole první), plynulá nit s oblým stínováním a skaním. */
  function steh(barva, x, bk, hr, tl = 1) {
    const klic = barva + x.join() + (tl === 1 ? '' : '|' + tl) + '|' + bk; if (pamet.has(klic)) return pamet.get(klic);
    const n = x.length, presah = hr * 0.62, w = bk * 1.6, h = (n - 1) * hr + 2 * presah, c = platno(w, h), g = c.getContext('2d'), r0 = bk * 0.31 * tl, a = bk * 0.235, C = rgb(barva);
    // nit, která leží přes tři a víc útků, se uprostřed narovná a vyklene přes sousedy; nit jen nad jedním útkem zůstane utopená mezi nimi
    const vyklen = n > 2, xx = x.map((v, i) => (vyklen && i && i < n - 1 ? v * 0.3 : v)), kon = [xx[0], ...xx, xx[n - 1]], ys = [-presah / hr, ...x.map((_, i) => i), n - 1 + presah / hr];
    // osa nitě: hladká křivka přes útky; na koncích se nit noří dolů
    const osa = t => { let i = 0; while (i < ys.length - 2 && t > ys[i + 1]) i++; const u = K.cl((t - ys[i]) / (ys[i + 1] - ys[i]), 0, 1), s = u * u * (3 - 2 * u) * 0.55 + u * 0.45; return (kon[i] + (kon[i + 1] - kon[i]) * s) * a; };
    const t0 = ys[0], t1 = ys[ys.length - 1], N = Math.max(10, Math.ceil(h / 1.2)), L = [], P = [], S = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, t = t0 + (t1 - t0) * u, sire = n === 1 ? 0.72 : vyklen ? 1 + 0.36 * Math.sin(Math.PI * K.cl((t + 0.3) / (n - 0.4), 0, 1)) : 1, kr = Math.min(u, 1 - u) * (n - 1 + 2 * presah / hr), z = Math.min(1, Math.sqrt(Math.min(1, kr / 0.75)) * 1.02), r = r0 * z * sire, X = w / 2 + osa(t), Y = h - (u * h);
      const dx = osa(t + 0.02) - osa(t - 0.02), dy = -0.04 * hr, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; L.push([X - nx * r, Y - ny * r]); P.push([X + nx * r, Y + ny * r]); S.push([X, Y, r, nx, ny]);
    }
    const obrys = q => { g.beginPath(); L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] + (q || 0), p[1])); P.slice().reverse().forEach(p => g.lineTo(p[0] + (q || 0), p[1])); g.closePath(); };
    // stín pod nití
    g.save(); g.globalAlpha = 0.34; g.fillStyle = '#000'; obrys(bk * 0.05); g.fill(); g.restore();
    g.save(); obrys(); g.clip();
    // oblý povrch: pruhy napříč nití od stínu ke světlu
    const M = 9; for (let j = 0; j < M; j++) {
      const v0 = -1 + 2 * j / M, v1 = v0 + 2 / M + 0.06, v = (v0 + v1) / 2, sv = -0.38 - v, os = Math.sqrt(Math.max(0, 1 - v * v)), jas = os * 0.95 - Math.abs(sv) * 0.24;
      g.fillStyle = jas > 0.72 ? mix(C, BILA, (jas - 0.72) * 0.85) : mix(C, CERNA, Math.min(0.72, (0.72 - jas) * 0.78));
      g.beginPath(); S.forEach((s, i) => g[i ? 'lineTo' : 'moveTo'](s[0] + s[3] * s[2] * v0, s[1] + s[4] * s[2] * v0)); S.slice().reverse().forEach(s => g.lineTo(s[0] + s[3] * s[2] * v1, s[1] + s[4] * s[2] * v1)); g.closePath(); g.fill();
    }
    // skaní: šikmé rýhy příze (stejné u všech nití, nesouvisí se sklonem stehu)
    if (bk > 9) { g.lineWidth = Math.max(0.6, bk * 0.035); const roz = bk * 0.3; for (let y = -h; y < h * 2; y += roz) { g.strokeStyle = mix(C, CERNA, 0.5); g.globalAlpha = 0.33; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(w / 2, y - roz * 0.9, w, y - roz * 2.6); g.stroke(); g.strokeStyle = mix(C, BILA, 0.45); g.globalAlpha = 0.22; g.beginPath(); g.moveTo(0, y + roz * 0.3); g.quadraticCurveTo(w / 2, y - roz * 0.6, w, y - roz * 2.3); g.stroke(); } g.globalAlpha = 1; }
    // konce se noří pod útek
    const kon2 = Math.min(presah * 0.9, h * 0.3); for (const [y0, y1] of [[h, h - kon2], [0, kon2]]) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, 'rgba(10,6,14,.62)'); q.addColorStop(1, 'rgba(10,6,14,0)'); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), w, kon2); }
    g.restore();
    const o = { c, dx: (w - bk) / 2, presah }; pamet.set(klic, o); return o;
  }

  /**
   * Nakreslí líc nebo rub. o = {strana, x, y (levý horní roh), bk, hr (rozměr pole v bodech plátna), od, po (řádky 0..R)}.
   * Útek k leží na hranici mezi řádky k a k+1 zdola; steh řádku r (od 0) spojuje útky r a r+1.
   */
  function kresli(ctx, pr, sim, o) {
    const { strana = 'lic', x = 0, y = 0, bk, hr } = o, od = o.od || 0, po = o.po == null ? sim.R : o.po, W = pr.karty.length, H = (po - od) * hr;
    const F0 = o.pomerne ? K.sirky(pr) : null, ruzne = F0 && F0.some(v => v !== 1), kraj = [0]; if (ruzne) for (const v of F0) kraj.push(kraj[kraj.length - 1] + v * bk); const cela = ruzne ? kraj[W] : W * bk;
    const kl = bk + '|' + hr; if (kl !== pametKlic || pamet.size > 900) { pamet.clear(); pametKlic = kl; }
    const sl = c => (ruzne ? x + (strana === 'rub' ? cela - kraj[c + 1] : kraj[c]) : x + (strana === 'rub' ? W - 1 - c : c) * bk), ut = k => y + H - (k - od) * hr;   // střed útku k
    ctx.save(); ctx.beginPath(); ctx.rect(x - bk * 0.2, y, cela + bk * 0.4, H); ctx.clip();
    // podklad: hloubka mezi nitěmi a útek, který prosvítá tam, kde nitě chybí
    const U = rgb(pr.paleta[pr.utek] ? pr.paleta[pr.utek].b : '#888888'); ctx.fillStyle = mix(U, CERNA, 0.72); ctx.fillRect(x, y, cela, H);
    ctx.fillStyle = mix(U, CERNA, 0.16); for (let k = od; k <= po; k++) ctx.fillRect(x, ut(k) - hr * 0.27, cela, hr * 0.54);
    ctx.fillStyle = mix(U, BILA, 0.25); for (let k = od; k <= po; k++) ctx.fillRect(x, ut(k) - hr * 0.16, cela, hr * 0.12);
    // smyčky útku u krajů
    ctx.fillStyle = mix(U, CERNA, 0.12); for (let k = od; k <= po; k++) for (const [e, z] of [[x, -1], [x + cela, 1]]) { ctx.beginPath(); ctx.ellipse(e + z * bk * 0.02, ut(k), bk * 0.16, hr * 0.36, 0, 0, 7); ctx.fill(); }
    const vrstva = f => (f.x.length === 1 ? 0 : f.x.length > 2 ? 2 : 1);
    const F = K.floaty(pr, sim, strana, od, po).filter(f => f.k0 <= po + 1 && f.k0 + f.x.length - 1 >= Math.max(1, od - 1));
    F.sort((a, b) => vrstva(a) - vrstva(b) || a.k0 - b.k0);
    for (const f of F) { const b = pr.karty[f.c].d[f.h], q = K.sila(pr, b) / (ruzne ? F0[f.c] : 1), s = steh(pr.paleta[b].b, f.x, ruzne ? bk * F0[f.c] : bk, hr, q === 1 ? 1 : Math.round(K.cl(q, 0.45, 1.6) * 100) / 100); ctx.drawImage(s.c, sl(f.c) - s.dx, ut(f.k0 + f.x.length - 1) - s.presah); }
    ctx.restore();
  }

  /** Šířka nakresleného pásu v bodech (bk = šířka karetky s běžnou přízí). */
  const sirka = (pr, bk, pomerne) => (pomerne ? K.sirky(pr).reduce((a, b) => a + b, 0) : pr.karty.length) * bk;
  /** Pás položený naležato (začátek tkaní vlevo, karetka 1 nahoře u líce) – otočený o 90° po směru hodin, ne zrcadlený. */
  function lezato(ctx, pr, sim, o) {
    const W = sirka(pr, o.bk, o.pomerne), H = ((o.po == null ? sim.R : o.po) - (o.od || 0)) * o.hr;
    ctx.save(); ctx.translate(o.x + H, o.y); ctx.rotate(Math.PI / 2); kresli(ctx, pr, sim, Object.assign({}, o, { x: 0, y: 0 })); ctx.restore(); return { w: H, h: W };
  }

  const API = { kresli, lezato, steh, platno, sirka };
  if (uzel) module.exports = API; else window.KARETKY_LATKA = API;
})();
