/* ohnostroj/kresba.js – kreslení ohňostroje ve WebGL2 (OHNO_KRESBA). Poloha každé hvězdy i jiskry se počítá v kartě z času,
   nic se nepamatuje: představení jde zastavit, přetočit i kreslit pozpátku. */
(function () {
'use strict';
const O = window.OHNO, MAX_SVETEL = 8;
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aV; layout(location=1) in vec4 aD; layout(location=2) in vec4 aS;
uniform vec3 uP; uniform vec4 uL; uniform vec4 uSt; uniform vec3 uB1,uB2,uJ; uniform vec4 uZ; uniform mat3 uRot; uniform vec4 uPl; uniform vec4 uEx; uniform vec2 uW;
out vec3 vC;
/* uL = poloměr, odpor, tíže, zdržení | uSt = krok stopy, dohasnutí, třpyt, počet | uZ = čas, změna barvy, děti, čára | uPl = měřítko x, y, obzor, bodů na metr | uEx = velikost, jas, poslední čas hvězdy (0 = bez omezení) */
float h1(float n){return fract(sin(n)*43758.5453);}
vec3 misto(float t){
  float k=uL.y,R=uL.x,e=1.-exp(-k*t); vec3 p=uP+uRot*(aV*R*e);
  if(uZ.w>.5) p+=vec3(aD.x*R,0.,0.); else if(t>aD.w) p+=uRot*(aD.xyz*R*(1.-exp(-k*(t-aD.w))));
  float g=max(0.,t-uL.w); p.y-=uL.z/k*(g-(1.-exp(-k*g))/k);
  p.xz+=uW*(t-e/k); return p; }
void main(){
  float j=float(gl_VertexID),T=uZ.x-aS.w,zi=aS.x,te=T,j1=1.; gl_Position=vec4(3.,3.,0.,1.); gl_PointSize=1.; vC=vec3(0.);
  if(T<0.||j>=uSt.w) return;
  if(j>.5){ te=(floor(T/uSt.x)-(j-1.))*uSt.x; if(te<0.) return; }
  if(te>zi||(uEx.z>0.&&te>uEx.z)) return;
  float age=T-te; vec3 p=misto(te); float u=te/zi,ja=1.; vec3 b=mix(uB1,uB2,aS.y);
  if(uZ.y>0.) b=mix(uB1,uB2,smoothstep(uZ.y-.05,uZ.y+.05,u+(aS.z-.5)*.06));
  float hor=(1.-smoothstep(.72,1.,u))*(1.+1.6*exp(-te*7.));            /* zážeh jasný, konec dohasíná */
  if(uZ.z>1.5){ if(te<aD.w) { hor/=uZ.z; b=mix(uB1,uJ,.15);} else hor*=1.25*exp(-(te-aD.w)*(uZ.z>4.5?5.:1.2)); }
  float tr=h1(aS.z*91.7+floor((uZ.x+aS.z)*24.)*1.37+j*3.1);
  if(j<.5){ ja=hor*(1.-uSt.z*.75*tr); }
  else { p.y-=1.9*age*age; p.xz+=uW*age*.5; ja=hor*exp(-age/uSt.y)*(1.-uSt.z*.9*tr)*.5; b=mix(b,uJ,.55+.45*smoothstep(0.,.3,age)); p+=(vec3(h1(aS.z+j),h1(aS.z*3.+te*7.),h1(aS.z*7.+te*3.))-.5)*age*uL.x*.05; }
  if(ja<.004) return;
  float f=uPl.w/(1.+p.z/430.);
  gl_Position=vec4(p.x*uPl.x*f, uPl.z+p.y*uPl.y*f, 0.,1.);
  float v=uEx.x*(j<.5?1.:.72)*(1.+.7*exp(-te*5.)); if(v<1.3){ ja*=v*v/1.69; v=1.3; }
  gl_PointSize=v; vC=b*ja*uEx.y; }`;
const FS = `#version 300 es
precision highp float; in vec3 vC; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float s=(1.-r); o=vec4(vC*(s*s*1.4+vec3(.5)*pow(s,8.)),1.); }`;
/* dým: měkké kotouče, svítí jen tím, co na ně dopadá */
const VD = `#version 300 es
precision highp float; layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; out vec4 vC; out float vS;
void main(){ gl_Position=vec4(aP.xy,0.,1.); gl_PointSize=aP.z; vC=aC; vS=aP.w; }`;
const FD = `#version 300 es
precision highp float; in vec4 vC; in float vS; out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q); if(r>1.) discard; vec2 w=q*1.7+vS*17.; float t=n(w*1.3)*.55+n(w*2.9)*.3+n(w*6.1)*.15; float a=smoothstep(1.,.1,r+(t-.5)*.9)*vC.a; o=vec4(vC.rgb*a,a); }`;
const VK = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const FR = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uK; uniform vec2 uV; out vec4 o;
uniform float uZm;
void main(){ vec2 u=gl_FragCoord.xy*uV; if(uZm>.5){ vec3 z=vec3(0.); for(int i=0;i<16;i++) z+=texture(uT,u+(vec2(float(i%4),float(i/4))-1.5)*uV*.25).rgb; o=vec4(z/16.,1.); return; } vec3 c=texture(uT,u).rgb*.227; c+=(texture(uT,u+uK*1.385).rgb+texture(uT,u-uK*1.385).rgb)*.316; c+=(texture(uT,u+uK*3.23).rgb+texture(uT,u-uK*3.23).rgb)*.0703; o=vec4(c,1.); }`;
const FC = `#version 300 es
precision highp float; uniform sampler2D uSky,uB1,uB2,uNoc,uDen; uniform vec2 uRoz; uniform float uH,uCas,uVoda,uJas; uniform vec3 uOk; uniform vec4 uSv[${MAX_SVETEL}]; uniform vec3 uSb[${MAX_SVETEL}]; out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
vec3 nebe(vec2 u,float ostre){
  vec4 d=texture(uDen,u); vec3 ohen=texture(uSky,u).rgb*ostre+texture(uB1,u).rgb*(.55+.6*(1.-ostre))+texture(uB2,u).rgb*.55; vec3 zare=vec3(0.); vec2 a=vec2(uRoz.x/uRoz.y,1.);
  for(int i=0;i<${MAX_SVETEL};i++){ vec2 q=(u-uSv[i].xy)*a; float r=dot(q,q)/(uSv[i].z*uSv[i].z); zare+=uSb[i]*(.05/(.25+r)+uSv[i].w*exp(-r*26.)); }
  vec3 c=texture(uNoc,u).rgb; c=c*c; vec3 alb=d.a>.01?d.rgb*d.rgb:vec3(0.);
  return c + ohen*(1.-d.a*.97) + zare*(1.-d.a)*.55 + alb*(uOk*.9+zare*.5); }
void main(){ vec2 u=gl_FragCoord.xy/uRoz; vec3 c; 
  if(u.y>=uH||uVoda<.5) c=nebe(u,1.);
  else { float d=(uH-u.y)/uH,z=1./(d+.045); vec2 w=vec2((u.x-.5)*uRoz.x/uRoz.y*z*5.,z*7.); float t=uCas;
    float vl=n(w*vec2(1.,2.2)+vec2(t*.5,t*.9))+.5*n(w*vec2(2.3,5.)-vec2(t*.7,t*1.3))-.75; float vl2=n(w*vec2(3.1,9.)+vec2(-t*.6,t*2.1))-.5;
    float y=uH+uH*d+(.93-2.*uH)*d*d; vec2 s=vec2(u.x+(vl*.012+vl2*.006)*(.25+d*1.5),0.); c=vec3(0.); float sir=(.012+.11*d)*(1.+vl2*.8);
    for(int i=0;i<5;i++){ float q=(float(i)-2.)*.5; c+=nebe(vec2(s.x+q*.002,clamp(y+vl*.05*(d+.08)+q*sir,uH+.002,.995)),.75); }
    c=c*.2*(.34+.42*(1.-d)*(1.-d))*(.72+.75*smoothstep(-.2,.55,vl+vl2*.6)); c+=vec3(.0012,.0022,.0045);
    vec4 f=texture(uDen,u); vec3 no=texture(uNoc,u).rgb; c=mix(c,no*no+f.rgb*f.rgb*uOk*.8,f.a); }
  c*=uJas; c=1.-exp(-c*1.35); c=pow(c,vec3(.4545)); c+=(h(gl_FragCoord.xy+fract(uCas)*61.)-.5)/160.; o=vec4(c,1.); }`;

class Kresba {
  constructor(platno, o = {}) {
    this.c = platno; const g = this.g = platno.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.drzet }); if (!g) throw new Error('webgl2');
    this.pul = !!g.getExtension('EXT_color_buffer_float') || !!g.getExtension('EXT_color_buffer_half_float'); g.getExtension('OES_texture_float_linear');
    this.maxBod = g.getParameter(g.ALIASED_POINT_SIZE_RANGE)[1]; this.maxPx = o.maxPx || 1.5e6; this.tvary = new Map(); this.napisy = new Map(); this.H = .2; this.voda = 1;
    this.pHv = this.program(VS, FS); this.pDy = this.program(VD, FD); this.pRo = this.program(VK, FR); this.pSl = this.program(VK, FC);
    this.prazdne = g.createVertexArray(); this.dymB = g.createBuffer(); this.dymV = g.createVertexArray(); g.bindVertexArray(this.dymV); g.bindBuffer(g.ARRAY_BUFFER, this.dymB); for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, i * 16); } g.bindVertexArray(null);
    this.tNoc = this.textura(); this.tDen = this.textura();
  }
  program(v, f) {
    const g = this.g, p = g.createProgram(); for (const [t, z] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const s = g.createShader(t); g.shaderSource(s, z); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s)); g.attachShader(p, s); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p)); const u = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = g.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = g.getUniformLocation(p, a); } return { p, u };
  }
  textura() { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); return t; }
  cil(w, h) { const g = this.g, t = this.textura(); if (this.pul) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); if (this.pul && g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) { this.pul = false; g.deleteTexture(t); g.deleteFramebuffer(f); return this.cil(w, h); } return { t, f, w, h }; }
  /** w, h = velikost v CSS bodech, dpr = hustota. Vrací true, když se rozměr změnil a pozadí je potřeba namalovat znovu. */
  rozmer(w, h, dpr = 1) {
    let W = Math.max(2, Math.round(w * dpr)), Hh = Math.max(2, Math.round(h * dpr)); const m = Math.min(1, Math.sqrt(this.maxPx * 2.2 / (W * Hh))); W = Math.round(W * m); Hh = Math.round(Hh * m);
    if (this.W === W && this.Hh === Hh) return false; this.W = this.c.width = W; this.Hh = this.c.height = Hh; const g = this.g; for (const c of [this.f0, this.f1, this.f1b, this.f2, this.f2b]) if (c) { g.deleteTexture(c.t); g.deleteFramebuffer(c.f); }
    const q = Math.min(1, Math.sqrt(this.maxPx / (W * Hh))), a = Math.max(2, Math.round(W * q)), b = Math.max(2, Math.round(Hh * q)), c = [Math.max(2, a >> 2), Math.max(2, b >> 2)], d = [Math.max(2, a >> 4), Math.max(2, b >> 4)];
    this.f0 = this.cil(a, b); this.f1 = this.cil(...c); this.f1b = this.cil(...c); this.f2 = this.cil(...d); this.f2b = this.cil(...d);
    /* záběr: 2×200 m na šířku a 308 m do výšky, co se nevejde, rozhodne o měřítku */
    this.H = W / Hh < .8 ? .27 : .2; this.px = Math.min(W / 404, Hh * (1 - this.H) / 308); return true;
  }
  /** Metry → podíl plátna (0–1, y zdola). */
  naPlatno(x, y) { return [.5 + x * this.px / this.W, this.H + y * this.px / this.Hh]; }
  zPlatna(u, v) { return [(u - .5) * this.W / this.px, (v - this.H) * this.Hh / this.px]; }
  /** Pozadí: dvě plátna – jak vypadá potmě a co se rozsvítí ohňostrojem (průhlednost = zakrývá nebe). */
  pozadi(noc, den, voda) { const g = this.g; this.voda = voda ? 1 : 0; g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); for (const [t, c] of [[this.tNoc, noc], [this.tDen, den]]) { g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); } g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); }
  body(klic, data) { let m = this.tvary.get(klic); if (m) return m; const g = this.g, D = data(), b = g.createBuffer(), v = g.createVertexArray(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, D, g.STATIC_DRAW); [[3, 0], [4, 12], [4, 28]].forEach(([n, o], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, O.N * 4, o); g.vertexAttribDivisor(i, 1); }); g.bindVertexArray(null); m = { v, b, n: D.length / O.N }; this.tvary.set(klic, m); if (this.tvary.size > 140) { const [k, x] = this.tvary.entries().next().value; g.deleteBuffer(x.b); g.deleteVertexArray(x.v); this.tvary.delete(k); } return m; }
  otoc(u, d) { const R = O.rng(u.t * 31 + u.x * 7 + u.v), i = O.DRUHY[d].id; let a = 0, b = 0, c = 0; if (['vrba', 'kamuro', 'palma'].includes(i)) a = R() * 6.283; else if (['pivonka', 'chryzantema', 'praskavka', 'dvojita', 'promena'].includes(i)) { a = R() * 6.283; b = .4 + R() * 2; } else if (i === 'prsten') { a = (R() - .5) * 1.7; b = (R() - .5) * 1.5; } else if (i === 'saturn') { b = .35 + R() * .3; c = (R() - .5) * .9; } else if (i === 'vlocka' || i === 'kriz') c = R() * 6; /* kříže musí zůstat čelem k divákům */ else if (i === 'hvezda' || i === 'srdce' || i === 'motyl') c = (R() - .5) * .3;
    const [A, B, C, D, E, F] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]; /* Rz(c)·Rx(b)·Ry(a), po sloupcích */ return [E * A - F * D * B, F * A + E * D * B, -C * B, -F * C, E * C, D, E * B + F * D * A, F * B - E * D * A, C * A]; }
  /** Jedna rána v čase t od výbuchu (t < 0 = koule stoupá). */
  rana(u, t, w, sila, napis) {
    const g = this.g, U = this.pHv.u, D = O.DRUHY[u.d], x = O.xM(u.x), y = O.vM(u.v), A = O.BARVY[u.a].c, B = O.BARVY[u.b].c, m = this.f0.w / this.W, px = this.px * m, V = Math.max(1, px * 1.1) * (this.bod || 1);
    const posli = (o, telo) => { g.uniform3f(U.uP, o.x, o.y, 0); g.uniform4f(U.uL, o.R, o.k, o.g, o.drz || 0); const s = o.s; g.uniform4f(U.uSt, s[1], s[2], o.tr, this.jenHlavy ? 1 : s[0]); g.uniform3fv(U.uB1, o.a); g.uniform3fv(U.uB2, o.b); g.uniform3fv(U.uJ, o.j); g.uniform4f(U.uZ, o.t, o.zm || 0, o.deti || 0, o.cara || 0); g.uniformMatrix3fv(U.uRot, false, o.rot); g.uniform2f(U.uW, w, w * .25); g.uniform4f(U.uEx, o.p, o.jas * sila, o.konec || 0, 0); g.bindVertexArray(telo.v); g.drawArraysInstanced(g.POINTS, 0, this.jenHlavy ? 1 : s[0], telo.n); };
    const ZL = [1, .42, .1], ST = [.8, .86, 1], JED = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    if (!D.start && !u.bezStopy && t < 1.6) { const v = O.vystup(y), T = v.T + t, pa = D.id === 'palma'; if (T < 0) return; /* stoupající koule: jedna hvězda s řídkou zlatou stopou, u palmy zůstane jako kmen */
      posli({ x, y: 0, R: v.v0 / O.KV, k: O.KV, g: O.G, s: pa ? [46, .035, .9] : [20, .028, .32], konec: v.T, tr: .6, a: [1, .5, .18], b: ZL, j: ZL, t: T, rot: JED, p: V * 1.7, jas: pa ? 1.7 : .62 }, this.body('koule', () => new Float32Array([0, 1, 0, 0, 0, 0, 0, 9, 0, .5, 0]))); }
    if (t < 0) return;
    if (t > O.zivot(u.d)) return; let telo; if (u.d === O.NAPIS) { if (!napis) return; const k = 'n' + napis.klic; telo = this.body(k, () => O.tvar(u.d, 5, napis.b)); } else { const q = (u.t + u.x) % 4; telo = this.body(u.d + '|' + q, () => O.tvar(u.d, q + 1)); }
    const R = u.d === O.NAPIS ? napis.R : O.polomer(u), hust = .85 + .5 * Math.min(1, R / 90), j = D.js === 1 ? ZL : D.js === 2 ? ST : A.map((q, i) => q * .7 + ZL[i] * .3);
    posli({ x, y: D.start === 'zem' ? 0 : y, R, k: D.k, g: D.g, drz: D.drz, s: D.s, tr: D.tr, a: A, b: B, j, t, zm: D.zm, deti: D.deti, cara: D.start === 'cara' ? 1 : 0, rot: this.otoc(u, u.d), p: V * D.p * hust, jas: D.id === 'vodopad' ? .8 : 1.25 }, telo);
  }
  /** Světla, která osvětlují nebe, dým a krajinu. */
  svetla(ziv, w) {
    const S = []; for (const { u, t } of ziv) { const D = O.DRUHY[u.d], z = D.z + (D.trva || 0); if (t < 0 || t > z) continue; const R = u.d === O.NAPIS ? 70 : O.polomer(u), q = t / z, sil = R / 60, A = O.BARVY[u.a].c, B = O.BARVY[u.b].c, zl = D.js === 1 ? .45 : 0, c = [0, 1, 2].map(i => (A[i] * .75 + B[i] * .25) * (1 - zl) + [1, .5, .16][i] * zl), blesk = (D.start ? .12 : 1) * Math.exp(-t / .07) * (D.id === 'dunivka' ? 3.2 : 1) * (this.bezBlesku ? .12 : 1), telo = Math.min(1, t * 6) * Math.pow(1 - q, 1.3) * (D.start ? .35 : .8);
      S.push({ x: O.xM(u.x) + w * t * .7, y: (D.start === 'zem' ? R * .6 * Math.min(1, t * 1.6) : O.vM(u.v)) - D.g / D.k * Math.max(0, t - .8 - (D.drz || 0)) * .6, R, c, b: blesk, i: (telo * .8 + blesk * 1.4) * sil }); }
    return S.sort((a, b) => b.i - a.i);
  }
  /** Nakreslí okamžik. ziv = [{u, t od výbuchu, napis}], o = {w vítr m/s, cas (hladina), dym: [{u, t}]} */
  kresli(ziv, o) { this.nebe(ziv, o, true, 1); this.sloz(o); }
  nebe(ziv, o, smaz, sila) {
    const g = this.g; if (g.isContextLost()) return; const f = this.f0; g.bindFramebuffer(g.FRAMEBUFFER, f.f); g.viewport(0, 0, f.w, f.h); if (smaz) { g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); } g.enable(g.BLEND);
    const S = this.svetla(ziv, o.w), m = f.w / this.W; if (smaz || !this.S) this.S = S;
    if (o.dym && o.dym.length) { /* dým jde pod hvězdy */
      const D = [], sv = S.slice(0, 10); for (const { u, t } of o.dym) { const d = O.DRUHY[u.d], Rn = u.d === O.NAPIS ? 60 : O.polomer(u), R = O.rng(u.t * 13 + u.x), n = 7, a = Math.min(1, t * 1.4) * Math.exp(-t / 5.5) * .5; if (a < .012) continue; for (let i = 0; i < n; i++) { const q = R() * 6.283, r = Math.sqrt(R()) * Rn * .62, zi = R(), x = O.xM(u.x) + Math.cos(q) * r + o.w * t * (.8 + zi * .5), y = (d.start === 'zem' ? 25 : O.vM(u.v)) + Math.sin(q) * r * .8 - 1.2 * t, vel = (Rn * .55 + 10) * (1 + t * .16) * (.7 + zi * .6), c = [.0025, .0028, .0036]; for (const s of sv) { const dx = x - s.x, dy = y - s.y, e = s.i * .06 / (1 + (dx * dx + dy * dy) / (s.R * s.R * .8)); c[0] += s.c[0] * e; c[1] += s.c[1] * e; c[2] += s.c[2] * e; } const P = this.naPlatno(x, y); D.push(P[0] * 2 - 1, P[1] * 2 - 1, Math.min(this.maxBod, vel * 2 * this.px * m), zi, ...c, a); } }
      if (D.length) { g.useProgram(this.pDy.p); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.bindVertexArray(this.dymV); g.bindBuffer(g.ARRAY_BUFFER, this.dymB); g.bufferData(g.ARRAY_BUFFER, new Float32Array(D), g.DYNAMIC_DRAW); g.drawArrays(g.POINTS, 0, D.length / 8); }
    }
    g.useProgram(this.pHv.p); g.blendFunc(g.ONE, g.ONE); g.uniform4f(this.pHv.u.uPl, 2 / this.W, 2 / this.Hh, this.H * 2 - 1, this.px); for (const q of ziv) this.rana(q.u, q.t, o.w, sila, q.napis); g.bindVertexArray(null); g.disable(g.BLEND); if (!smaz) this.S = this.S.concat(S).sort((a, b) => b.i - a.i).slice(0, 30);
  }
  rozmaz(z, a, b) { const g = this.g, U = this.pRo.u; g.useProgram(this.pRo.p); g.activeTexture(g.TEXTURE0); g.uniform1i(U.uT, 0); g.uniform2f(U.uV, 1 / a.w, 1 / a.h); g.viewport(0, 0, a.w, a.h); for (const [c, t, x, y, m] of [[a, z, 0, 0, 1], [b, a, 1, 0, 0], [a, b, 0, 1, 0]]) { g.uniform1f(U.uZm, m); g.bindFramebuffer(g.FRAMEBUFFER, c.f); g.bindTexture(g.TEXTURE_2D, t.t); g.uniform2f(U.uK, x / a.w, y / a.h); g.drawArrays(g.TRIANGLES, 0, 3); } }
  sloz(o) {
    const g = this.g; if (g.isContextLost()) return; g.bindVertexArray(this.prazdne); this.rozmaz(this.f0, this.f1, this.f1b); this.rozmaz(this.f1, this.f2, this.f2b); g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, this.W, this.Hh); g.useProgram(this.pSl.p); const U = this.pSl.u;
    [['uSky', this.f0.t], ['uB1', this.f1.t], ['uB2', this.f2.t], ['uNoc', this.tNoc], ['uDen', this.tDen]].forEach(([n, t], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(U[n], i); });
    /* víc ohňů naráz oči oslní: záře roste pomaleji než součet */ const sou = this.S.reduce((a, q) => a + q.i, 0), P = new Float32Array(MAX_SVETEL * 4).fill(1), C = new Float32Array(MAX_SVETEL * 3), ok = [.004, .005, .009], str = (o.silaSvetel || 1) * .85 / (1 + sou * .055); this.S.forEach((s, i) => { const k = s.i * .085 * str; for (let j = 0; j < 3; j++) ok[j] += s.c[j] * k; if (i < MAX_SVETEL) { const [x, y] = this.naPlatno(s.x, s.y); P.set([x, y, Math.max(20, s.R) * 1.6 * this.px / this.Hh, s.b * 1.6], i * 4); C.set(s.c.map(q => q * Math.min(2.4, s.i) * .5 * str), i * 3); } });
    g.uniform4fv(U.uSv, P); g.uniform3fv(U.uSb, C); g.uniform3fv(U.uOk, ok); g.uniform2f(U.uRoz, this.W, this.Hh); g.uniform1f(U.uH, this.H); g.uniform1f(U.uCas, (o.cas || 0) % 600); g.uniform1f(U.uVoda, this.voda); g.uniform1f(U.uJas, o.jas || 1); g.drawArrays(g.TRIANGLES, 0, 3); g.activeTexture(g.TEXTURE0); g.bindVertexArray(null);
  }
  /** Dlouhá expozice: sečte n okamžiků mezi t0 a t1, jako když má fotoaparát otevřenou závěrku. okamzik(t) → seznam ziv. */
  expozice(okamzik, t0, t1, o, n = 150) { this.jenHlavy = true; this.S = null; const k = this.g; for (let i = 0; i < n; i++) this.nebe(okamzik(t0 + (t1 - t0) * (i + .5) / n), o, i === 0, .062); this.jenHlavy = false; this.S = this.S.slice(0, 12); this.sloz({ ...o, silaSvetel: .5 }); k.finish(); }
  znic() { const e = this.g.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
}
window.OHNO_KRESBA = Kresba;
})();
