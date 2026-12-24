/* Rybníček s koi – vykreslení (WebGL2): dno → stíny → ryby (vše do textury) → hladina s lomem → lekníny → břeh. */
(function () {
'use strict';
const K = KOI_RYBY, { clamp } = K;
const HL = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 vP; out vec4 o; uniform vec2 uZ; uniform float uT;
float h1(vec2 p){ uvec2 q=uvec2(ivec2(floor(p))+100000); uint n=q.x*1597334677u^q.y*3812015801u; n=(n^(n>>15u))*2246822519u; n^=n>>13u; return float(n>>8u)/16777216.; }
float sm(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return sm(p)*.5+sm(p*2.03+7.)*.28+sm(p*4.1+3.)*.15+sm(p*8.3)*.07; }
`;
const V_PLOCHA = `#version 300 es
in vec2 a; out vec2 vP; uniform vec2 uZ; uniform float uOtoc; void main(){ vP=vec2(a.x*.5+.5,.5-a.y*.5*uOtoc)*uZ; gl_Position=vec4(a,0.,1.); }`;
const F_DNO = HL + `
uniform sampler2D uDist;
void main(){ vec2 p=vP; float d=texture(uDist,p/uZ).r; vec3 c=mix(vec3(.30,.27,.2),vec3(.17,.18,.15),fb(p*.012)); c*=.8+.4*fb(p*.09); float v=0.; vec3 kam=vec3(0.);
  for(int k=0;k<3;k++){ float s=k==0?64.:k==1?33.:17.; vec2 q=p/s+float(k)*13.7,i=floor(q); float nej=9.; vec2 nid=i; vec2 nr=vec2(0); for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){ vec2 g=i+vec2(a,b); vec2 r=q-g-.2-.6*vec2(h1(g+3.),h1(g+19.)); float u=h1(g+41.)*6.28; r=mat2(cos(u),sin(u),-sin(u),cos(u))*r; r.y*=1.25+.5*h1(g+7.); float D=length(r)/(.3+.24*h1(g+29.)); if(D<nej){ nej=D; nid=g; nr=r; } }
    float je=step(h1(nid+61.),k==0?.42:k==1?.6:.75)*(1.-smoothstep(.93,1.,nej)); float st=(1.-smoothstep(.9,1.35,nej))*step(h1(nid+61.),k==0?.42:k==1?.6:.75); c*=1.-.5*st*(1.-je);
    float t=h1(nid+77.); vec3 b=t<.25?vec3(.24,.25,.27):t<.55?vec3(.4,.37,.31):t<.8?vec3(.3,.31,.27):vec3(.46,.35,.27); b*=.72+.5*fb(p*.13+nid)+.25*(1.-nej)*(1.-nej); b*=1.06-.42*smoothstep(.35,1.,nej); b=mix(b,vec3(.16,.21,.1),smoothstep(.5,.75,fb(p*.045+20.))*.6); c=mix(c,b,je); }
  c=mix(c,vec3(.075,.16,.15),smoothstep(10.,270.,d)*.55); o=vec4(c,1.); }`;
const V_RYBA = `#version 300 es
in vec2 a; in vec3 b; out vec2 vU; out float vA; uniform vec2 uZ; uniform float uOtoc; void main(){ vU=b.xy; vA=b.z; gl_Position=vec4(a.x/uZ.x*2.-1.,(a.y/uZ.y*2.-1.)*uOtoc,0.,1.); }`;
const F_RYBA = `#version 300 es
precision highp float; in vec2 vU; in float vA; out vec4 o; uniform sampler2D uTex; uniform vec4 uBarva; uniform float uStin;
void main(){ if(uStin>0.){ float a=0.; for(int i=0;i<9;i++) a+=texture(uTex,vU+vec2(i%3-1,i/3-1)*vec2(.012,.05)*uStin,2.).a; o=vec4(0.,0.,0.,a/9.*vA); return; } vec4 c=texture(uTex,vU); o=vec4(mix(c.rgb,uBarva.rgb*c.a,uBarva.a),c.a)*vA; }`;
const F_VODA = HL + `
uniform sampler2D uS,uV,uDist; uniform vec3 uHl,uSvetlo,uNebe; uniform vec4 uMesic; uniform float uKaus,uLed; 
float kau(vec2 p,float t){ float s=0.; for(int i=0;i<4;i++){ p=mat2(.8,.6,-.6,.8)*p*1.13+sin(p.yx*1.27+vec2(t,-t*.83)+float(i)*1.9)*.62; s+=1.-abs(sin(p.x)+sin(p.y))*.62; } return pow(clamp(s*.25,0.,1.),3.2); }   // síť světla: čáry, kde se vlnění vyruší
void main(){ vec2 p=vP,uv=p/uZ; float d=texture(uDist,uv).r; vec2 e=1./vec2(textureSize(uV,0));
  vec2 g=vec2(texture(uV,uv+vec2(e.x,0)).r-texture(uV,uv-vec2(e.x,0)).r,texture(uV,uv+vec2(0,e.y)).r-texture(uV,uv-vec2(0,e.y)).r);
  float t=uT; vec2 w=p*.011; vec2 am=vec2(sm(w+vec2(t*.21,t*.1))-sm(w+vec2(1.3+t*.17,-t*.14)),sm(w*1.1+vec2(-t*.16,t*.2)+9.)-sm(w*1.1+vec2(t*.13,1.7+t*.12)+9.))*.42+vec2(sm(p*.045+t*.5)-.5,sm(p*.045-t*.45+7.)-.5)*.12; g=g*1.0+am*(1.-uLed);
  float hl=smoothstep(0.,230.,d); vec2 q=uv+g*vec2(11.,11.)/uZ*(.4+hl); vec3 c=texture(uS,clamp(q,0.,1.)).rgb;
  float k=kau(p*.021+g*.6,t*.55); c*=uSvetlo*(.72+uKaus*k*1.9*(1.-.45*hl)); c=mix(c,uHl*(.35+.65*dot(uSvetlo,vec3(.33))),.07+.2*hl);
  vec3 n=normalize(vec3(-g*2.6,1.)); float mr=fb(p*.0032+vec2(t*.008,t*.005)+n.xy*.6); vec3 neb=uNebe*(.55+.95*smoothstep(.38,.72,mr)); float fr=.09+.5*pow(1.-n.z,1.2); c=mix(c,neb,clamp(fr,0.,.6));
  vec2 jm=vec2(sm(p*.17+t*.9)-sm(p*.17+vec2(4.,-t*.8)),sm(p*.19-t*.7+3.)-sm(p*.19+vec2(t*.85,8.)))*.34; vec3 n2=normalize(vec3(-g*2.2-jm,1.)); float sl=pow(max(0.,dot(n2,normalize(vec3(-.36,-.44,.83)))),900.); c+=sl*uSvetlo*.75*(1.-uMesic.w);
  if(uMesic.w>0.){ vec2 m=p-uMesic.xy+(-g*1.0-jm*.55)*vec2(34.,52.); float r=length(m); c+=vec3(.92,.93,.84)*(1.-smoothstep(uMesic.z-2.,uMesic.z+1.5,r))*.72*uMesic.w*(.82+.18*sm(m*.07)); c+=vec3(.3,.36,.5)*exp(-r*.011)*.33*uMesic.w; }
  if(uLed>0.){ float lk=min(1.,min(uZ.x,uZ.y)/1100.),l=smoothstep((105.+50.*fb(p*.016))*lk*lk,(62.+50.*fb(p*.016))*lk*lk,d)*uLed; float pr=smoothstep(.018,.0,abs(fb(p*.013+4.)-.5))+smoothstep(.01,.0,abs(fb(p*.03+14.)-.5))*.5; vec3 lc=vec3(.74,.83,.9)*(uSvetlo*.7+.1)*(.86+.2*fb(p*.05))+pr*.12*uSvetlo; c=mix(c,lc,l*.8); }
  o=vec4(c+(h1(gl_FragCoord.xy)-.5)/255.,1.); }`;
const F_BREH = HL + `
uniform sampler2D uTex; uniform vec3 uSvetlo; uniform vec4 uL[4]; uniform int uLn; uniform float uPl;
void main(){ vec4 c=texture(uTex,vP/uZ); vec3 s=uSvetlo; for(int i=0;i<uLn;i++){ float r=length(vP-uL[i].xy)/uL[i].w; s+=vec3(1.5,.86,.36)*uPl/(1.+r*r/2600.)*step(24.,r*1.)*(c.a>.7?1.:.3); if(r<24.) s+=vec3(1.1,.66,.3)*uPl*.5; } o=vec4(c.rgb*s,c.a); }`;
const F_ZARE = `#version 300 es
precision highp float; in vec2 vP; out vec4 o; uniform vec4 uL[4]; uniform int uLn; uniform float uPl; void main(){ float a=0.; for(int i=0;i<uLn;i++){ float r=length(vP-uL[i].xy)/uL[i].w; a+=.3*uPl/(1.+r*r/3400.); } o=vec4(vec3(1.,.55,.2)*a,0.); }`;

const DOBY = {
  rano:  { nazev: '🌅 Ráno',  svetlo: [1.06, .93, .78], hl: [.16, .25, .22], nebe: [.86, .72, .66], kaus: .7 },
  den:   { nazev: '☀️ Den',   svetlo: [1.1, 1.08, 1.0], hl: [.1, .27, .25],  nebe: [.62, .78, .9],  kaus: 1 },
  vecer: { nazev: '🌇 Večer', svetlo: [1.08, .84, .72], hl: [.16, .17, .25], nebe: [.95, .6, .5], kaus: .45 },
  noc:   { nazev: '🌙 Noc',   svetlo: [.46, .57, .8],   hl: [.05, .1, .19],  nebe: [.13, .18, .32], kaus: .12, noc: 1 },
};
class Voda {
  constructor(cv) { this.cv = cv; const g = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); this.ok = !!g; if (!g) return; this.ztraceno = false; this.priprav();
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ztraceno = true; }); cv.addEventListener('webglcontextrestored', () => { this.ztraceno = false; this.priprav(); if (this.poObnove) this.poObnove(); }); }
  program(v, f) { const g = this.gl, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(x) + f.slice(0, 60)); g.attachShader(p, x); } g.bindAttribLocation(p, 0, 'a'); g.bindAttribLocation(p, 1, 'b'); g.linkProgram(p); const u = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const k = g.getActiveUniform(p, i).name.replace('[0]', ''); u[k] = g.getUniformLocation(p, k); } return { p, u }; }
  priprav() { const g = this.gl; this.P = { dno: this.program(V_PLOCHA, F_DNO), ryba: this.program(V_RYBA, F_RYBA), voda: this.program(V_PLOCHA, F_VODA), breh: this.program(V_PLOCHA, F_BREH), zare: this.program(V_PLOCHA, F_ZARE) };
    this.bPl = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.bPl); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); this.bR = g.createBuffer(); this.data = new Float32Array(5 * 4096); this.tex = {}; this.fbo = {}; g.disable(g.DEPTH_TEST); }
  textura(w, h, data, o = {}) { const g = this.gl, t = o.t || g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.obraz);
    if (o.obraz) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, o.obraz); else if (o.r) g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.FLOAT, data); else { let d = data; if (d) { d = new Uint8Array(data.length); for (let i = 0; i < d.length; i += 4) { const a = data[i + 3] / 255; d[i] = data[i] * a; d[i + 1] = data[i + 1] * a; d[i + 2] = data[i + 2] * a; d[i + 3] = data[i + 3]; } } g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, d); }
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, o.mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); if (o.mip) g.generateMipmap(g.TEXTURE_2D); return t; }
  /* svět = velikost v jednotkách, dist = {w, h, d} vzdálenost od břehu, breh = canvas */
  svet(w, h, dist, breh) { const g = this.gl; for (const k of ['dist', 'breh', 'vlny', 'dno', 'scena']) if (this.tex[k]) g.deleteTexture(this.tex[k]); this.w = w; this.h = h; this.tex.dist = this.textura(dist.w, dist.h, dist.d, { r: 1 }); this.tex.breh = this.textura(0, 0, null, { obraz: breh }); this.vw = Math.ceil(w / 5); this.vh = Math.ceil(h / 5); this.v1 = new Float32Array(this.vw * this.vh); this.v2 = new Float32Array(this.vw * this.vh); this.tex.vlny = this.textura(this.vw, this.vh, this.v1, { r: 1 });
    this.voda01 = new Uint8Array(this.vw * this.vh); for (let y = 0; y < this.vh; y++) for (let x = 0; x < this.vw; x++) this.voda01[y * this.vw + x] = dist.d[Math.min(dist.h - 1, Math.floor(y / this.vh * dist.h)) * dist.w + Math.min(dist.w - 1, Math.floor(x / this.vw * dist.w))] > -6 ? 1 : 0; this.velikost(); }
  velikost() { const g = this.gl, W = this.cv.width, H = this.cv.height; if (!this.w) return; for (const k of ['dno', 'scena']) { if (this.tex[k]) g.deleteTexture(this.tex[k]); if (this.fbo[k]) g.deleteFramebuffer(this.fbo[k]); this.tex[k] = this.textura(W, H, null); this.fbo[k] = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.fbo[k]); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.tex[k], 0); } this.W = W; this.H = H; g.bindFramebuffer(g.FRAMEBUFFER, this.fbo.dno); g.viewport(0, 0, W, H); g.disable(g.BLEND); this.plocha('dno', { uDist: this.tex.dist }, -1); }
  pouzij(jm, tex) { const g = this.gl, P = this.P[jm]; g.useProgram(P.p); let i = 0; for (const k in tex) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tex[k]); g.uniform1i(P.u[k], i++); } g.uniform2f(P.u.uZ, this.w, this.h); return P.u; }
  plocha(jm, tex, otoc = 1, nast) { const g = this.gl, u = this.pouzij(jm, tex); g.uniform1f(u.uOtoc, otoc); if (nast) nast(u); g.bindBuffer(g.ARRAY_BUFFER, this.bPl); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); }
  /* vlnová rovnice na hrubé mřížce */
  kapni(x, y, sila, r = 2) { const X = Math.round(x / 5), Y = Math.round(y / 5); for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) { const a = X + i, b = Y + j; if (a < 1 || b < 1 || a >= this.vw - 1 || b >= this.vh - 1) continue; const d = Math.hypot(i, j) / (r + 1); if (d < 1) this.v1[b * this.vw + a] -= sila * (1 + Math.cos(Math.PI * d)) * .5; } }
  vlna(utlum) { const { vw, vh, v1, v2, voda01 } = this; for (let y = 1; y < vh - 1; y++) for (let x = 1, i = y * vw + 1; x < vw - 1; x++, i++) { if (!voda01[i]) { v2[i] = 0; continue; } const n = (v1[i - 1] + v1[i + 1] + v1[i - vw] + v1[i + vw]) * .5 - v2[i]; v2[i] = n * utlum; } this.v1 = v2; this.v2 = v1; }
  sklon(x, y) { const X = clamp(Math.round(x / 5), 1, this.vw - 2), Y = clamp(Math.round(y / 5), 1, this.vh - 2), i = Y * this.vw + X, v = this.v1; return [v[i + 1] - v[i - 1], v[i + this.vw] - v[i - this.vw]]; }
  pas(body, sir, z, dx = 0, dy = 0, a = 1) { const d = this.data; let k = 0; const n = body.length; for (let i = 0; i < n; i++) { const b = body[i], u = i / (n - 1); for (const s of [-1, 1]) { d[k++] = b.x + dx + b.nx * s * sir; d[k++] = b.y + dy + b.ny * s * sir; d[k++] = u; d[k++] = s * .5 + .5; d[k++] = a; } } return n * 2; }
  sprite(x, y, w, h, uhel, a, x0 = .5, y0 = .5) { const d = this.data, c = Math.cos(uhel), s = Math.sin(uhel); let k = 0; for (const [u, v] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { const X = (u - x0) * w, Y = (v - y0) * h; d[k++] = x + X * c - Y * s; d[k++] = y + X * s + Y * c; d[k++] = u; d[k++] = v; d[k++] = a; } return 4; }
  tah(n) { const g = this.gl; g.bindBuffer(g.ARRAY_BUFFER, this.bR); g.bufferData(g.ARRAY_BUFFER, this.data.subarray(0, n * 5), g.DYNAMIC_DRAW); g.enableVertexAttribArray(0); g.enableVertexAttribArray(1); g.vertexAttribPointer(0, 2, g.FLOAT, false, 20, 0); g.vertexAttribPointer(1, 3, g.FLOAT, false, 20, 8); g.drawArrays(g.TRIANGLE_STRIP, 0, n); }
  barva(u, b, a, stin = 0, otoc = 1) { const g = this.gl; g.uniform4f(u.uBarva, b[0], b[1], b[2], a); g.uniform1f(u.uStin, stin); g.uniform1f(u.uOtoc, otoc); }
  tex1(t) { const g = this.gl; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); }
  /* v zimě je světlo studenější, ať je sníh bílý */
  svetla(s) { const D = DOBY[s.doba] || DOBY.den; if (!s.zima || D.noc) return D; const [a, b, c] = D.svetlo, m = (a + b + c) / 3; return { ...D, svetlo: [K.mix(a, m * .95, .72), K.mix(b, m, .72), K.mix(c, m * 1.08, .72)] }; }
  /* s = {doba, t, ryby: [{r, tex, ploutev, znac}], listy: [{x, y, w, uhel, tex, a, stin}], lampy, zima} */
  kresli(s) {
    if (!this.ok || this.ztraceno || !this.tex.scena) return; const g = this.gl, D = this.svetla(s); this.textura(this.vw, this.vh, this.v1, { r: 1, t: this.tex.vlny });
    g.bindFramebuffer(g.READ_FRAMEBUFFER, this.fbo.dno); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, this.fbo.scena); g.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, g.COLOR_BUFFER_BIT, g.NEAREST); g.bindFramebuffer(g.FRAMEBUFFER, this.fbo.scena); g.viewport(0, 0, this.W, this.H); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    let u = this.pouzij('ryba', {}); g.uniform1i(u.uTex, 0); const st = D.noc ? .3 : .46, ps = this._p || (this._p = []); s.ryby.forEach((q, i) => { ps[i] = K.pater(q.r, ps[i] || []); });
    s.ryby.forEach((q, i) => { const v = (1 - q.r.z) * 34 + 10; this.barva(u, [0, 0, 0], 0, 1 + (1 - q.r.z) * .8); this.tex1(q.tex); this.tah(this.pas(ps[i], q.r.L * K.POL, 0, v * .8, v, st * (.7 + .3 * q.r.z))); });
    for (const l of s.listy) if (l.stin) { this.barva(u, [0, 0, 0], 0, 1.4); this.tex1(l.tex); this.tah(this.sprite(l.x + 26, l.y + 32, l.w * 1.04, l.w * 1.04, l.uhel, .5 * (l.a === undefined ? 1 : l.a))); }
    const por = s.ryby.map((q, i) => i).sort((a, b) => s.ryby[b].r.z - s.ryby[a].r.z);
    for (const i of por) { const q = s.ryby[i], r = q.r, L = r.L, p = ps[i], mh = .02 + r.z * .2; this.barva(u, D.hl, mh, 0); this.tex1(q.ploutev);
      const ku = (j, s2, v, uh, a) => { const b = p[j], c = Math.atan2(p[Math.max(0, j - 1)].y - p[j + 1].y, p[Math.max(0, j - 1)].x - p[j + 1].x), w = L * K.sirka(j / (K.DILKU - 1)) * .72, m = c + Math.PI - s2 * uh; this.tah(this.sprite(b.x + b.nx * w * s2 * -1, b.y + b.ny * w * s2 * -1, L * v, L * v, m, a, 0, .5)); };
      const m1 = Math.sin(r.kridla) * .28; ku(3, 1, .185, 1.02 + m1, .85); ku(3, -1, .185, 1.02 - m1 * .8, .85); ku(7, 1, .105, .72, .75); ku(7, -1, .105, .72, .75);
      this.tex1(q.tex); this.tah(this.pas(p, L * K.POL, 0)); }
    g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, null);
    this.plocha('voda', { uS: this.tex.scena, uV: this.tex.vlny, uDist: this.tex.dist }, 1, x => { g.uniform1f(x.uT, s.t); g.uniform3fv(x.uHl, D.hl); g.uniform3fv(x.uSvetlo, D.svetlo); g.uniform3fv(x.uNebe, D.nebe); g.uniform1f(x.uKaus, D.kaus * (s.dest ? .3 : 1)); g.uniform1f(x.uLed, s.zima ? 1 : 0); g.uniform4f(x.uMesic, this.w * .69, this.h * .3, Math.min(this.w, this.h) * .052, D.noc && !s.dest ? 1 : 0); });
    g.enable(g.BLEND); u = this.pouzij('ryba', {}); g.uniform1i(u.uTex, 0); const sv = D.svetlo, tm = 1 - (sv[0] + sv[1] + sv[2]) / 3.2;
    for (const l of s.listy) { const a = l.a === undefined ? 1 : l.a; if (l.w > 40) { this.barva(u, [0, 0, 0], 0, -1, -1); g.uniform1f(u.uStin, .7); this.tex1(l.tex); this.tah(this.sprite(l.x + 2.5, l.y + 4, l.w * 1.03, l.w * 1.03, l.uhel, .4 * a)); } this.barva(u, D.noc ? [.03, .06, .15] : D.nebe.map(q => q * .5), clamp(tm, 0, .62), 0, -1); this.tex1(l.tex); this.tah(this.sprite(l.x, l.y, l.w, l.w, l.uhel, a)); }
    const lm = (s.lampy || []).slice(0, 4), pole = new Float32Array(16); lm.forEach((l, i) => pole.set([l.x, l.y, 0, l.v], i * 4)); const lampy = x => { g.uniform4fv(x.uL, pole); g.uniform1i(x.uLn, D.noc || s.doba === 'vecer' ? lm.length : 0); g.uniform1f(x.uPl, s.plamen * (D.noc ? 1 : .35)); };
    if (lm.length && (D.noc || s.doba === 'vecer')) this.plocha('zare', {}, 1, lampy); this.plocha('breh', { uTex: this.tex.breh }, 1, x => { g.uniform3fv(x.uSvetlo, D.svetlo); lampy(x); });
    g.disable(g.BLEND);
  }
}
window.KOI_VODA = { Voda, DOBY };
})();
