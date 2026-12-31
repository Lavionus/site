/* Malovaný les – tráva. LES.travnik(K) vrátí { trs, drn(), veci(), popredi() }: trs = jeden trs, drn = krátký porost, který
   pokryje zem, veci = trsy k řazení odzadu dopředu [Y, kresli, pořadí, X], popredi = velká stébla u spodního okraje.
   Stébla se ohýbají společným větrem, uvnitř trsu tmavnou ke kořenu a barva se mění po loukách, ne po jednotlivých stéblech. */
(function (root) {
'use strict';
const L = root.LES, { nahoda, sum2, mez, lerp, hladce, css, svetlost, michej, prechod } = L;
const DRUHY = {
  louka: { hust: 1, ks: 9, vys: 1, sir: 1, ohyb: 1, klasy: .05, pop: 1, vejir: .55 },
  vysoka: { hust: .95, ks: 10, vys: 1.65, sir: 1.15, ohyb: 1.25, klasy: .1, pop: 1.25, vejir: .45 },
  kratka: { hust: 2, ks: 9, vys: .4, sir: .95, ohyb: .8, klasy: 0, pop: 0, vejir: .6 },
  trsy: { hust: .42, ks: 26, vys: 1.3, sir: 1, ohyb: 1.15, klasy: .05, pop: .6, vejir: 1.25 },
  klasy: { hust: 1, ks: 8, vys: 1.4, sir: .85, ohyb: .85, klasy: .4, pop: 1, vejir: .4 }
};
L.travnik = function (K) {
  const { x, s, P, W, H, yh, cesta, povrch, sp, SV, Q, zem, nebe, det, ml } = K, D = DRUHY[s.krajina.travnik], sila = s.krajina.trava / 100, Hz = H - yh;
  const V = sum2(sp + '|vitr'), B = sum2(sp + '|louky'), G = sum2(sp + '|shluky'), smer = nahoda(sp + '|vitr-smer').pul(), klasB = michej(P.trava[P.trava.length - 1], P.svetlo, .25);
  const vitr = (X, Y) => smer * (.16 + .34 * V(X / 330, Y / 110)), plocha = (X, Y) => B.fbm(X / 210, Y / 62, 2) * .55;
  const vDalce = (c, X, p) => p < 1 ? michej(c, nebe(X, yh * .95), .3 * (1 - p) * (.35 + ml)) : c;

  function steblo(X, Y, h, nakl, w, c, c2, r, klas) {
    const z = Math.abs(nakl), kx = X + nakl * h, ky = Y - h * Math.sqrt(Math.max(.16, 1 - z * z * .62)) + Math.max(0, z - .6) * h * .34, mx = X + nakl * h * .2, my = Y - h * .7;
    x.globalAlpha = .93; x.fillStyle = css(c); x.beginPath(); x.moveTo(X - w * .5, Y); x.quadraticCurveTo(mx - w * .62, my, kx, ky); x.quadraticCurveTo(mx + w * .62, my, X + w * .5, Y); x.fill();
    if (w > 1.1) { x.globalAlpha = .6; x.strokeStyle = css(c2); x.lineWidth = w * .34; const o = SV.L * w * .16; x.beginPath(); x.moveTo(lerp(X, mx, .75) + o, lerp(Y, my, .62)); x.quadraticCurveTo(mx + nakl * h * .16 + o, my - (my - ky) * .35, kx, ky); x.stroke(); }
    if (!klas) return;
    const a = Math.atan2(ky - my, kx - mx), d = Math.min(h * .24, 30), zr = mez(w * .8, .9, 1.9), kz = Math.max(6, Math.round(d / zr / .95)); x.fillStyle = css(svetlost(klasB, r.gauss() * .14)); x.globalAlpha = .92;
    for (let i = 0; i < kz; i++) { const t = i / (kz - 1), px = kx - Math.cos(a) * d * t, py = ky - Math.sin(a) * d * t, q = (i % 2 ? 1 : -1) * .5, e = zr * (.6 + .6 * Math.sin(Math.PI * Math.min(1, t * .8 + .15))); x.beginPath(); x.ellipse(px + Math.cos(a + 1.57) * e * q, py + Math.sin(a + 1.57) * e * q, e * 1.25, e * .55, a + q * .7, 0, 7); x.fill(); }
  }
  function trs(X, Y, vys, r, hust) {
    const p = mez(Q(Y), 0, 1), n = Math.max(3, Math.round(D.ks * (.55 + .9 * r()) * (hust ?? 1))), t0 = .3 + plocha(X, Y), v0 = vitr(X, Y), sir = vys * (D.ks > 20 ? .34 : .42), stin = svetlost(prechod(P.trava, 0), -.35);
    if (p > .12) { x.globalAlpha = .2; x.fillStyle = css(stin); x.beginPath(); x.ellipse(X, Y + vys * .02, sir * 1.35, vys * .085, 0, 0, 7); x.fill(); }
    for (let i = 0; i < n; i++) {
      const f = (i + 1) / n, u = r.gauss(), x0 = X + u * sir * .5, h = vys * r.mezi(.5, 1.12) * (1 - Math.abs(u) * .1), nakl = (v0 + u * D.vejir * .42 + r.gauss() * .17) * D.ohyb;
      const ton = mez(t0 + (f - .5) * .55 + r.gauss() * .12, 0, 1), c = vDalce(svetlost(prechod(P.trava, ton), -.16 + .2 * f + r.gauss() * .06), x0, p), w = mez(vys * .034 * D.sir, .55, 4.2) * r.mezi(.65, 1.25);
      steblo(x0, Y + r.gauss() * 2.5 * p + f * 2, h, nakl, w, c, svetlost(c, .3), r, D.klasy && r() < D.klasy * (.4 + p));
    }
  }
  /* drn: krátké tahy odzadu dopředu, aby mezi trsy neprosvítala holá zem */
  function drn() {
    if (!sila) return; const r = nahoda(sp + '|drn'), rad = Math.round(64 * Math.max(.6, det)); x.lineCap = 'round';
    for (let j = 0; j < rad; j++) { const q = Math.pow((j + .5) / rad, 1.45), p = L.persp(q) * .85 + .15 * q, n = Math.round(W / (3.1 + 15 * p) * (.5 + .75 * sila) * Math.max(.6, det));
      for (let i = 0; i < n; i++) { const X = r.mezi(-10, W + 10), Y = yh + 2 + (q + r.gauss() * .012) * Hz; if (cesta.vzdal(X, Y) < 3) continue; const h = (3.5 + 25 * p) * r.mezi(.5, 1.3) * (.6 + .6 * sila), nk = vitr(X, Y) + r.gauss() * .3;
        x.globalAlpha = .34 + .3 * r(); x.strokeStyle = css(vDalce(michej(svetlost(prechod(P.trava, mez(.24 + plocha(X, Y) + r.gauss() * .17, 0, 1)), r.gauss() * .1), zem(X, Y), .3), X, mez(q * 1.3, 0, 1))); x.lineWidth = (.7 + 3.6 * p) * r.mezi(.6, 1.3); x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + nk * h * .2, Y - h * .6, X + nk * h, Y - h); x.stroke(); } }
    x.lineCap = 'butt';
  }
  function veci() {
    const o = [], r = nahoda(sp + '|travnik'), n = Math.round(2500 * sila * D.hust * W / 1000 * Math.max(.5, det));
    for (let i = 0; i < n; i++) {
      const q = i % 3 ? Math.pow(r(), 2) * .75 : Math.pow(r(), .85), Y = yh + 3 + q * Hz, X = r.mezi(-20, W + 20), v = cesta.vzdal(X, Y), sh = G.fbm(X / 170, Y / 58, 2), okraj = Math.exp(-Math.max(0, v) / 55), mok = v < 0 && povrch === 'voda' && r() < .03 && q > .25, los = r(), a = r.mezi(.6, 1.3), se = r();
      if ((v < 4 && !mok) || los > .62 + sh * 1.1 + okraj * .3) continue;
      const vys = (11 + 86 * Math.pow(q, .8)) * a * (.55 + .8 * sila) * D.vys * (1 + .5 * mez(sh, -.5, .8)) * (mok ? .8 : 1);
      o.push([Y, () => trs(X, Y, vys, nahoda(sp + '|trv' + i), mok ? .5 : 1), se, X, vys]);
    }
    return o;
  }
  /* popředí: velká tmavší stébla hlavně v rozích, střed zůstává volný */
  function popredi() {
    if (sila < .15 || !D.pop) return; const r = nahoda(sp + '|travpop'), n = Math.round(34 * sila * D.pop * W / 1000), T = [];
    for (let i = 0; i < n; i++) { const u = r.pul() * Math.pow(r(), .55), X = W * (.5 + u * .54), Y = H + r.mezi(4, 34); if (cesta.vzdal(X, H - 6) < 14 && povrch !== 'voda') continue; if (cesta.vzdal(X, H - 6) < -30) continue; T.push([X, Y, r.mezi(80, 215) * (.35 + .65 * Math.abs(u) * 1.2) * (.55 + .6 * sila) * Math.pow(D.vys, .5)]); }
    for (const [X, Y, h] of T) for (let j = 0; j < 4; j++) { const c = svetlost(prechod(P.trava, mez(.16 + plocha(X, Y) + r.gauss() * .16, 0, .8)), -.12 + r.gauss() * .08), hh = h * r.mezi(.55, 1.1); steblo(X + r.gauss() * 13, Y, hh, (vitr(X, Y) * 1.2 + r.gauss() * .24) * D.ohyb, r.mezi(2.6, 5.4) * D.sir, c, svetlost(c, .34), r, r() < D.klasy * 1.4 + .03); }
    for (let i = 0; i < 12 * sila * D.pop * W / 1000; i++) { const X = r() * W, Y = r.mezi(lerp(yh, H, .5), H), v = cesta.vzdal(X, Y); if (v < 6) continue; const c = svetlost(prechod(P.trava, r.mezi(.6, 1)), r.mezi(-.05, .25)); steblo(X, Y, r.mezi(70, 150) * (.5 + .6 * sila) * mez(Q(Y) + .15, .4, 1) * Math.pow(D.vys, .6), vitr(X, Y) + r.gauss() * .25, r.mezi(1.3, 2.4), c, svetlost(c, .3), r, r() < .3); }
  }
  return { trs, drn, veci, popredi };
};
})(typeof self !== 'undefined' ? self : globalThis);
