/* Malovaný les – živý obraz: hotová malba se rozhýbe (vítr v korunách, trávě a na hladině přes WebGL, nad tím listí, mlha,
   světlušky, sníh, déšť a ptáci na 2D plátně). Všechno je funkcí fáze f = 0…1 s celočíselnými frekvencemi, takže se pohyb
   po jednom kole beze švu opakuje – proto jde uložit jako video ve smyčce. */
(function () {
'use strict';
const L = window.LES, U = window.LES_UI, $ = id => document.getElementById(id), KOLO = 14, TAU = Math.PI * 2;
const VS = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;u.y=1.-u.y;gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;varying vec2 u;uniform sampler2D o,m;uniform float f;uniform float a;
void main(){vec4 k=texture2D(m,u);float x=u.x*a,y=u.y,g=.55+.45*sin(f+x*2.5);
vec2 d=vec2(0.);
d.x+=k.r*(.0030*sin(y*190.+f*5.)+.0021*sin(y*83.-f*3.+x*17.));d.y+=k.r*.0011*sin(x*55.+f*4.+y*30.);
d.x+=k.g*g*(.0052*sin(f*2.+x*3.5+y*2.5)+.0021*sin(f*3.+x*8.+y*6.));d.y+=k.g*g*.0012*sin(f*3.+x*7.);
d.x+=k.g*.0006*sin(f*11.+x*110.+y*80.);
d.x+=k.b*g*(.0021*sin(f*4.+x*48.+y*16.)+.0010*sin(f*7.+x*90.));
vec3 c=texture2D(o,u+vec2(d.x/a,d.y)).rgb;
c*=1.+k.r*.075*sin(y*310.+x*26.+f*6.)*sin(x*40.-f*2.)+.012*sin(f)*min(1.,(k.r+k.g+k.b)*3.);
gl_FragColor=vec4(c,1.);}`;

/* obraz = zdroj pro drawImage; vrátí { kresli(cíl 2D, f), znic } nebo s náhradou bez WebGL (hýbe se jen to, co létá) */
function vytvor(obraz, stav, w, h) {
  const s = L.sezona(stav), k = L.kompozice(s), { W, H, yh, cesta } = k, P = L.paleta(s), Hz = H - yh, voda = L.maVodu(s), vyr = L.vyrez(s), okr = ({ platno: 10, pasparta: 66, ram: 50, zlaty: 50 }[s.malba.ram] || 0) + (s.malba.technika === 'akvarel' ? 40 : 0);
  // maska: R hladina, G koruny (čím výš, tím víc), B tráva; ke kraji obrazu a rámu vše vyzní
  const mw = 192, mh = Math.max(32, Math.round(192 * H / W)), M = new Uint8Array(mw * mh * 4), podpis = !!s.malba.podpis;
  for (let j = 0, i = 0; j < mh; j++) for (let q = 0; q < mw; q++, i += 4) {
    const X = (q + .5) / mw * W, Y = (j + .5) / mh * H, v = cesta.vzdal(X, Y), kr = L.hladce(okr, okr + 46, vyr ? vyr.dovnitr(X, Y) : Math.min(X, W - X, Y, H - Y)) * (podpis && Y > H - okr - 90 && X > W * .5 ? 0 : 1);
    M[i] = voda && Y > yh ? 255 * kr * L.hladce(2, 16, -v) * (.35 + .65 * (Y - yh) / Hz) : 0; M[i + 1] = 255 * kr * Math.pow(L.mez((yh + Hz * .25 - Y) / (yh * 1.02), 0, 1), 1.25); M[i + 2] = Y > yh && (v > 0 || !voda) ? 255 * kr * Math.min(1, s.krajina.trava / 45) * L.hladce(0, 14, v) : 0; M[i + 3] = 255;
  }
  let gc = document.createElement('canvas'), gl = null, prog, ztrata = false; gc.width = w; gc.height = h;
  try { gl = gc.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true }); } catch (e) { gl = null; }
  if (gl) {
    const sh = (t, z) => { const q = gl.createShader(t); gl.shaderSource(q, z); gl.compileShader(q); return q; }; prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) gl = null;
    else {
      gl.useProgram(prog); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      const tex = (j, dej) => { gl.activeTexture(gl.TEXTURE0 + j); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); dej(); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.LINEAR); };
      const pl = document.createElement('canvas'); pl.width = w; pl.height = h; const px = pl.getContext('2d'); px.imageSmoothingQuality = 'high'; px.drawImage(obraz, 0, 0, w, h);
      tex(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pl)); tex(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, M));
      gl.uniform1i(gl.getUniformLocation(prog, 'o'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'm'), 1); gl.uniform1f(gl.getUniformLocation(prog, 'a'), W / H); gl.viewport(0, 0, w, h); gc.addEventListener('webglcontextlost', e => { e.preventDefault(); ztrata = true; });
    }
  }
  const uf = gl && gl.getUniformLocation(prog, 'f');

  // ── co létá ──
  const r = L.nahoda(s.seed + '|zive'), css = c => c.map(v => Math.round(L.mez(v, 0, 255))).join(','), O = s.krajina.ovzdusi, zima = s.barvy.paleta === 'zima', noc = s.krajina.svetlo === 'mesic', plo = W * H / 1.5e6, sm = k.svetlo.L > 0 ? -1 : 1;
  const nl = O.includes('snezeni') || (zima && !O.length) ? 0 : Math.round((4 + s.stromy.listi * .22 + s.krajina.spad * .16) * plo), sakura = L.kvete(s) && s.stromy.druhy.includes('sakura'), BL = sakura ? [P.zaves[1], P.mlha, P.zaves[0]] : P.listi;
  const listi = Array.from({ length: nl }, () => ({ x: r() * W, y0: r.mezi(.02, .5) * yh, y1: r.mezi(yh, H), f: r(), n: r() < .4 ? 2 : 1, d: r.mezi(5, 10.5), c: css(r.vyber(BL)), a: r.mezi(30, 90), k: 1 + Math.floor(r() * 3), t: r() * TAU, dr: r.mezi(40, 260) * sm }));
  const mlhy = Array.from({ length: Math.round(s.krajina.mlha / 100 * 7 * W / 1000 + .4) }, () => ({ x: r(), y: r.mezi(yh * .82, yh + Hz * .5), rx: r.mezi(150, 330), ry: r.mezi(26, 70), a: r.mezi(.05, .13), n: r() < .75 ? 1 : 2 }));
  const musky = O.includes('svetlusky') ? Array.from({ length: Math.round(34 * plo) }, () => ({ x: r() * W, y: r.mezi(yh * .72, H * .96), ax: r.mezi(20, 80), ay: r.mezi(12, 48), a: 1 + Math.floor(r() * 3), b: 1 + Math.floor(r() * 4), t: r() * TAU, u: r() * TAU, bl: 2 + Math.floor(r() * 4), v: r.mezi(1.6, 3.4) })) : [];
  const vlocky = O.includes('snezeni') ? Array.from({ length: Math.round(230 * plo) }, () => { const h2 = Math.pow(r(), 1.6); return { x: r() * W, f: r(), n: 1 + Math.round(h2 * 2), v: 1 + h2 * 4.6, a: r.mezi(8, 34), t: r() * TAU, k: 1 + Math.floor(r() * 3) }; }) : [];
  const kapky = O.includes('dest') ? Array.from({ length: Math.round(240 * plo) }, () => ({ x: r.mezi(-.1, 1.1) * W, f: r(), n: 14 + Math.floor(r() * 10), l: r.mezi(16, 42), a: r.mezi(.12, .4) })) : [];
  const kruhy = []; if (voda) for (let i = 0; i < 260 && kruhy.length < (O.includes('dest') ? 26 : 5); i++) { const X = r() * W, Y = yh + r.mezi(.08, 1) * Hz; if (cesta.vzdal(X, Y) < -18) kruhy.push({ X, Y, f: r(), n: O.includes('dest') ? 7 : 2, R: r.mezi(16, 46) * (.3 + (Y - yh) / Hz) * (O.includes('dest') ? .6 : 1) }); }
  const hejno = s.doplnky.includes('ptaci') || s.zvirata.includes('havran') ? Array.from({ length: 6 }, (_, i) => ({ x: -i * 46 - r() * 30, y: r.gauss() * 26 + Math.abs(i - 2) * 9, d: r.mezi(8, 13), m: 26 + Math.floor(r() * 9), t: r() * TAU })) : [], hy = yh * r.mezi(.16, .34);
  const motyli = s.zvirata.includes('motyli') && !zima ? Array.from({ length: Math.round(9 * Math.max(.7, W / 1000)) }, () => { const q = r.mezi(.2, .8); return { x: r.mezi(.08, .92) * W, y: yh + q * Hz - r.mezi(50, 160) * (.42 + .95 * q), R: 13.5 * (.42 + .95 * q), ax: r.mezi(30, 110), ay: r.mezi(14, 42), a: 1 + Math.floor(r() * 2), b: 2 + Math.floor(r() * 3), m: 44 + Math.floor(r() * 26), t: r() * TAU, u: r() * TAU, c: r.vyber([[244, 150, 44], [250, 226, 110], [246, 244, 236], [96, 150, 236], [222, 84, 60]]) }; }) : [];
  const svit = document.createElement('canvas'); svit.width = svit.height = 64; { const x = svit.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,250,200,1)'); g.addColorStop(.12, 'rgba(255,236,130,.85)'); g.addColorStop(.4, 'rgba(255,214,90,.22)'); g.addColorStop(1, 'rgba(255,200,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const par = document.createElement('canvas'); par.width = par.height = 128; { const x = par.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64), c = css(P.mlha); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(${c},${Math.pow(Math.cos(i / 8 * Math.PI / 2), 2).toFixed(3)})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }

  function leti(x, f) {
    const m = w / W, fr = v => v - Math.floor(v); x.save(); x.setTransform(m, 0, 0, m, 0, 0); x.beginPath(); if (vyr) vyr.cesta(x); else x.rect(okr, okr, W - 2 * okr, H - 2 * okr); x.clip();
    for (const q of kruhy) { const p = fr(f * q.n + q.f); x.globalAlpha = .42 * (1 - p) * Math.min(1, p * 6); x.strokeStyle = `rgb(${css(P.mlha)})`; x.lineWidth = 1.6; x.beginPath(); x.ellipse(q.X, q.Y, q.R * p, q.R * p * .3, 0, 0, TAU); x.stroke(); }
    for (const q of mlhy) { const p = fr(q.x + f * q.n * sm + 1), X = p * (W + 2 * q.rx) - q.rx; x.globalAlpha = q.a * Math.sin(Math.PI * p) * (1 + .25 * Math.sin(f * TAU * 2 + q.x * 9)); x.drawImage(par, X - q.rx, q.y - q.ry, 2 * q.rx, 2 * q.ry); }
    if (hejno.length) { const p = fr(f + .35), z = -sm, X0 = z > 0 ? -60 + p * (W + 420) : W + 60 - p * (W + 420); x.strokeStyle = `rgb(${css(L.michej(P.kura[0], P.nebe[0], .15))})`; x.lineCap = 'round'; x.globalAlpha = .85; for (const b of hejno) { const X = X0 + z * b.x, Y = hy + b.y + Math.sin(p * TAU * 2 + b.t) * 14 - p * 40, u = Math.sin(f * TAU * b.m + b.t) * .75; x.lineWidth = b.d * .2; x.beginPath(); x.moveTo(X - b.d, Y - b.d * u); x.quadraticCurveTo(X - b.d * .4, Y - b.d * u * .55 - 2, X, Y); x.quadraticCurveTo(X + b.d * .4, Y - b.d * u * .55 - 2, X + b.d, Y - b.d * u); x.stroke(); } }
    for (const q of listi) { const p = fr(f * q.n + q.f), Y = q.y0 + (q.y1 - q.y0) * p, X = q.x + q.dr * p + Math.sin(p * TAU * q.k + q.t) * q.a * (.3 + p), n = Math.sin(p * TAU * (q.k + 2) + q.t); x.globalAlpha = Math.min(1, p * 8, (1 - p) * 8) * .92; x.fillStyle = `rgb(${q.c})`; x.beginPath(); x.ellipse(X, Y, q.d, q.d * (.14 + .4 * Math.abs(n)), n * 1.3 + q.t, 0, TAU); x.fill(); }
    for (const q of motyli) { const X = q.x + Math.sin(f * TAU * q.a + q.t) * q.ax, Y = q.y + Math.sin(f * TAU * q.b + q.u) * q.ay, z = .22 + .78 * Math.abs(Math.sin(f * TAU * q.m / 2 + q.t)), R = q.R; x.save(); x.translate(X, Y); x.rotate(Math.cos(f * TAU * q.a + q.t) * .45); x.globalAlpha = .95; for (const [kr, c] of [[1, css(L.svetlost(q.c, -.7))], [.76, css(q.c)]]) { x.fillStyle = `rgb(${c})`; for (const sg of [-1, 1]) { x.beginPath(); x.ellipse(sg * R * .6 * z, -R * .41, R * .66 * z * kr, R * .5 * kr, -.6 * sg, 0, TAU); x.fill(); x.beginPath(); x.ellipse(sg * R * .45 * z, R * .39, R * .46 * z * kr, R * .42 * kr, .5 * sg, 0, TAU); x.fill(); } } x.fillStyle = `rgb(${css(P.kura[0])})`; x.beginPath(); x.ellipse(0, 0, R * .11, R * .62, 0, 0, TAU); x.fill(); x.restore(); }
    x.globalCompositeOperation = 'lighter'; for (const q of musky) { const X = q.x + Math.sin(f * TAU * q.a + q.t) * q.ax, Y = q.y + Math.sin(f * TAU * q.b + q.u) * q.ay, b = Math.max(0, Math.sin(f * TAU * q.bl + q.t)); x.globalAlpha = .12 + .88 * Math.pow(b, 1.6); const R = q.v * 7; x.drawImage(svit, X - R, Y - R, 2 * R, 2 * R); } x.globalCompositeOperation = 'source-over';
    x.fillStyle = `rgb(${css(P.mlha)})`; for (const q of vlocky) { const p = fr(f * q.n + q.f), Y = -12 + p * (H + 24), X = q.x + Math.sin(p * TAU * q.k + q.t) * q.a; x.globalAlpha = .55 + .1 * Math.min(4, q.v); x.beginPath(); x.arc(X, Y, q.v, 0, TAU); x.fill(); }
    if (kapky.length) { x.strokeStyle = `rgb(${css(P.mlha)})`; x.lineWidth = 1.1; x.lineCap = 'butt'; for (const q of kapky) { const p = fr(f * q.n + q.f), Y = -50 + p * (H + 80); x.globalAlpha = q.a; x.beginPath(); x.moveTo(q.x + p * 60 * sm, Y); x.lineTo(q.x + p * 60 * sm - q.l * .08 * sm, Y - q.l); x.stroke(); } }
    x.restore(); x.globalAlpha = 1;
  }
  return {
    gl: !!gl, pocet: { listi: listi.length, mlhy: mlhy.length, musky: musky.length, motyli: motyli.length, vlocky: vlocky.length, kapky: kapky.length, hejno: hejno.length, kruhy: kruhy.length },
    kresli(x, f) { x.setTransform(1, 0, 0, 1, 0, 0); if (gl && !ztrata) { gl.uniform1f(uf, f * TAU); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); x.drawImage(gc, 0, 0); } else x.drawImage(obraz, 0, 0, w, h); leti(x, f); },
    znic() { if (gl) { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } gc = null; gl = null; if (obraz && obraz.close) obraz.close(); }
  };
}
/* pod pohybující se vločky, kapky, světlušky a ptáky patří obraz bez těch namalovaných */
const hybeSe = s => s.krajina.ovzdusi.some(q => q !== 'paprsky') || s.doplnky.includes('ptaci') || s.zvirata.includes('motyli');
function podklad(s) { const o = L.klon(s); o.krajina.ovzdusi = o.krajina.ovzdusi.filter(q => q === 'paprsky'); o.doplnky = o.doplnky.filter(q => q !== 'ptaci'); o.zvirata = o.zvirata.filter(q => q !== 'motyli'); return o; }

// ── přehrávání na stránce ──
const cil = $('ziveKresba'), ctx = cil.getContext('2d'), malir = new U.Malir(); let bezi = false, scena = null, raf = 0, cas0 = 0, minuly = 0, priprava = 0;
function uklid() { cancelAnimationFrame(raf); raf = 0; if (scena) scena.znic(); scena = null; cil.hidden = true; }
function krok(t) { raf = requestAnimationFrame(krok); if (!scena || t - minuly < 31) return; minuly = t; if (!cas0) cas0 = t; scena.kresli(ctx, ((t - cas0) / 1000 / KOLO) % 1); if (cil.hidden) cil.hidden = false; }
async function rozjed() {
  const moje = ++priprava, s = L.klon(U.s), klic = JSON.stringify(s); uklid(); if (U.rozmistuji || $('platno').dataset.hotovo !== klic) return;      // počká na les:hotovo
  const pl = $('platno'), k = Math.min(1, 1500 / Math.max(pl.width, pl.height)), w = Math.round(pl.width * k), h = Math.round(pl.height * k); let obraz = pl;
  if (hybeSe(s)) { let m; try { m = await malir.maluj(podklad(s), { delsi: Math.max(w, h), detail: 1 }); } catch (e) { if (moje === priprava && bezi) { Dialog.chyba(e.message); prepni(false); } return; } if (!m) return; if (moje !== priprava || !bezi) { if (m.bitmapa.close) m.bitmapa.close(); return; } obraz = m.bitmapa; }
  cil.width = w; cil.height = h; scena = vytvor(obraz, s, w, h); cas0 = 0; minuly = 0; raf = requestAnimationFrame(krok);
}
function prepni(z) { bezi = z ?? !bezi; if (bezi && U.rozmistuji) U.prikaz('rozmistit'); $('ziveTl').textContent = bezi ? '⏸' : '▶'; $('ziveTl').setAttribute('aria-pressed', String(bezi)); if (bezi) rozjed(); else { priprava++; malir.zrus(); uklid(); } }
document.addEventListener('les:zmena', () => { if (bezi) { priprava++; uklid(); } });
document.addEventListener('les:hotovo', () => { if (bezi) rozjed(); });
window.LES_ZIVE = { vytvor, podklad, prepni, KOLO, get bezi() { return bezi; }, get scena() { return scena; } };
})();
