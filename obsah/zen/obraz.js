/* Zenová zahrada – vykreslení (WebGL2). Písek a předměty jsou dvě výškové mapy; světlo, stíny, lesk vody a lucerny
   počítá jeden shader. Kreslí se jen po změně, takže stojící zahrada nic nestojí. */
(function () {
'use strict';
const VS = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uP,uV,uB; uniform vec2 uZ,uPosun,uRozm; uniform float uMer,uSnih,uMax;
uniform vec3 uSlunce,uSlBarva,uNebe,uPisek; uniform vec4 uL[8]; uniform int uLn; uniform float uLs; uniform vec3 uObrys;
out vec4 o;
float h1(vec2 p){ uvec2 q=uvec2(ivec2(floor(p))+100000); uint n=q.x*1597334677u^q.y*3812015801u; n=(n^(n>>15u))*2246822519u; n^=n>>13u; return float(n>>8u)/16777216.; }
float sm(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return sm(p)*.5+sm(p*2.03+7.)*.28+sm(p*4.1+3.)*.15+sm(p*8.3)*.07; }
const float OB=20.;                                  // šířka kamenné obruby
float venku(vec2 p){ vec2 q=max(-p,p-uZ); return max(q.x,q.y); }   // >0 = mimo písek
float predmet(vec2 p){ return venku(p)>0.?0.:textureLod(uV,p/uZ,0.).r; }
vec4 barva(vec2 p){                                  // jen z buněk, kde předmět je – jinak by kolem něj byl černý lem
  vec2 q=p-.5,i=floor(q),f=q-i; ivec2 m=ivec2(uZ)-1; vec4 s=vec4(0.); float v=0.,na=0.;
  for(int k=0;k<4;k++){ vec2 d=vec2(k&1,k>>1); vec4 c=texelFetch(uB,clamp(ivec2(i+d),ivec2(0),m),0); float w=mix(1.-f.x,f.x,d.x)*mix(1.-f.y,f.y,d.y); if(c.a>.1){ s+=vec4(c.rgb,0.)*w; v+=w; if(w>=na){ na=w; s.a=c.a; } } }
  return v>0.?vec4(s.rgb/v,s.a):vec4(.4,.39,.37,1.); }
float vyska(vec2 p){ float d=venku(p);
  if(d>0.){ if(d<OB){ float e=min(d,OB-d); return 13.*smoothstep(0.,4.,e)+fb(p*.12)*1.6; } return -9.; }
  float q=textureLod(uV,p/uZ,0.).r; return q>.4?q:textureLod(uP,p/uZ,0.).r; }
float stin(vec2 p,float z,vec3 L,float dosah,float mek){ float r=1.,t=2.5; vec2 s=normalize(L.xy); float k=L.z/length(L.xy);
  for(int i=0;i<44;i++){ float H=vyska(p+s*t),y=z+k*t; r=min(r,(y-H)*mek/t+.5); if(r<0.||t>dosah||y>uMax) break; t+=1.2+t*.075; } return smoothstep(0.,1.,clamp(r,0.,1.)); }
void main(){
  vec2 f=vec2(gl_FragCoord.x,uRozm.y-gl_FragCoord.y), p=(f-uPosun)/uMer; float d=venku(p); vec3 alb; float H=vyska(p),lesk=0.,voda=0.,mek=0.; vec3 n;
  float e=max(.75,.8/uMer);
  float hx=vyska(p+vec2(e,0))-vyska(p-vec2(e,0)),hy=vyska(p+vec2(0,e))-vyska(p-vec2(0,e)); n=normalize(vec3(-hx,-hy,2.*e));
  if(d>OB){                                         // prkna verandy kolem zahrady
    float sirka=46.; vec2 q=p; float r=floor(q.y/sirka),fy=fract(q.y/sirka); float posun=h1(vec2(r,3.))*400.,sp=fract((q.x+posun)/430.);
    float id=h1(vec2(r,floor((q.x+posun)/430.))); float let_=fb(vec2(q.x*.012+id*40.,q.y*.22+sin(q.x*.011+id*6.)*1.3)); float jem=sm(vec2(q.x*.05,q.y*1.7+id*9.));
    alb=mix(vec3(.05,.034,.024),vec3(.135,.092,.063),let_*.85+id*.25)*(0.86+.2*jem); float sp2=min(min(fy,1.-fy)*sirka,min(sp,1.-sp)*430.); alb*=smoothstep(.3,2.2,sp2)*.8+.2;
    n=normalize(vec3((jem-.5)*.05,(fy-.5)*.14+(let_-.5)*.16,1.)); lesk=.22; H=-9.;
    alb*=.45+.55*smoothstep(0.,34.,d-OB);
  } else if(d>0.){                                  // obruba z kamenných kvádrů
    vec2 q=p; bool vod=(p.y<0.||p.y>uZ.y); float u=vod?q.x:q.y,k=fract(u/132.),id=h1(vec2(floor(u/132.),vod?1.:2.)+(p.x>uZ.x?7.:0.)+(p.y>uZ.y?3.:0.));
    float v=.75+.35*fb(p*.09+id*30.)+(h1(p*1.1)-.5)*.13+id*.12; alb=vec3(.27,.265,.25)*v; alb=mix(alb,vec3(.16,.2,.09),smoothstep(.55,.75,fb(p*.035+9.))*.7);
    alb*=smoothstep(0.,1.6,min(k,1.-k)*132.)*.7+.3;
  } else { float q=textureLod(uV,p/uZ,0.).r;
    if(q>.4){ vec4 b=barva(p); alb=pow(b.rgb,vec3(2.2)); voda=smoothstep(.62,.55,b.a)*step(.3,b.a); mek=b.a<.9&&b.a>.65?1.:0.; 
      float z=(sm(p*1.9)-.5)*.16+(h1(p*1.4)-.5)*.1; alb*=1.+z*(1.-voda); if(voda>.5){ n=normalize(vec3(.05*sin(p.x*.35+p.y*.2),.05*cos(p.y*.4),1.)); }
      alb=mix(alb,vec3(.86,.9,.97),uSnih*(1.-voda)*smoothstep(.45,.85,n.z+(fb(p*.08)-.5)*.5)); }
    else { float g=h1(p*1.25),g2=sm(p*.9+5.),s=fb(p*.014);     // zrnka: světlá, tmavá a tu a tam lesklé
      alb=uPisek*(.86+.16*s+(g-.5)*.2+(g2-.5)*.1); alb=mix(alb,uPisek*.42,step(.966,h1(p*1.1+31.))*.55); alb=mix(alb,vec3(.95),step(.985,h1(p*1.3+77.))*.35);
      n=normalize(n+vec3(g-.5,h1(p*1.25+9.)-.5,0.)*.16); alb=mix(alb,vec3(.86,.9,.97),uSnih*.82); lesk=.05+uSnih*.1; } }
  // zastínění koutů: okolí vyšší než bod ubírá světlo oblohy
  float ao=0.; for(int i=0;i<10;i++){ float a=float(i)*2.399+h1(p)*1.5,r=4.+float(i)*4.6; ao+=clamp((vyska(p+vec2(cos(a),sin(a))*r)-H)/r,0.,1.3); } ao=clamp(1.-ao/10.*1.15,.25,1.);
  float brazdy=clamp(1.+(H)*.035,.8,1.12); if(d>0.) brazdy=1.;
  float nl=dot(n,uSlunce); nl=mek>.5?max(0.,(nl+.35)/1.35):max(nl,0.); float st=stin(p,H+.6,uSlunce,300.,5.);
  vec3 sv=uNebe*ao*brazdy*(.72+.28*n.z)+uSlBarva*nl*st;
  for(int i=0;i<uLn;i++){ vec4 l=uL[i]; vec3 v=vec3(l.xy-p,(mek>.5||H>12.?max(H+5.,l.z):l.z)-H); float r=length(v.xy); if(r>520.) continue; v/=length(v); float ut=1./(1.+pow(r/(64.*l.w),2.)); 
    float vl=length(l.xy-p)<47.*l.w?1.:0.; float s2=1.; if(vl<.5){ s2=stinL(p,H,l); } sv+=uLs*vec3(1.,.52,.2)*2.9*ut*max(0.,dot(n,normalize(vec3(v.xy,max(v.z,.25))))*.8+.2)*s2*(H>l.z+6.?.25:1.); }
  vec3 c=alb*sv; vec3 hv=normalize(uSlunce+vec3(0,0,1)); float sp=pow(max(dot(n,hv),0.),voda>.5?220.:28.); c+=uSlBarva*sp*st*(voda>.5?1.4:lesk*.35);
  if(voda>.5) c+=uNebe*.32*(.7+.3*sm(p*.08));
  if(uObrys.z>0.){ float r=abs(length(p-uObrys.xy)-uObrys.z); c=mix(c,vec3(1.,.93,.75),(1.-smoothstep(1.,2.6,r*uMer))*.75); }
  vec2 vg=(f/uRozm-.5); c*=1.-dot(vg,vg)*.42; c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c+=(h1(f)-.5)/255.; o=vec4(c,1.);
}`.replace('void main(){\n  vec2 f', `float stinL(vec2 p,float H,vec4 l){ vec2 s=l.xy-p; float D=length(s); s/=D; float r=1.; for(int i=1;i<16;i++){ float t=D*float(i)/16.; if(t>D-45.*l.w) break; float y=mix(H+1.,l.z,t/D); r=min(r,(y-predmet(p+s*t))*2.2/8.+1.); } return clamp(r,0.,1.); }
void main(){
  vec2 f`);

const DOBY = {
  rano:     { nazev: '🌅 Ráno',        vys: 17, az: 205, sl: [2.9, 2.1, 1.42], ne: [.25, .32, .45] },
  den:      { nazev: '☀️ Den',         vys: 33, az: 230, sl: [1.75, 1.6, 1.36], ne: [.24, .285, .36] },
  podvecer: { nazev: '🌇 Podvečer',    vys: 13, az: 335, sl: [4.1, 2.05, .95],  ne: [.36, .32, .46] },
  noc:      { nazev: '🌙 Noc',         vys: 28, az: 300, sl: [.26, .36, .58],   ne: [.045, .06, .115], lampy: 1 },
};
const PISKY = { svetly: { nazev: 'světlý', b: [.70, .655, .565] }, zlaty: { nazev: 'zlatavý', b: [.72, .565, .37] }, sedy: { nazev: 'šedý štěrk', b: [.47, .475, .475] }, cerny: { nazev: 'sopečný', b: [.105, .105, .118] }, ruzovy: { nazev: 'růžový', b: [.74, .53, .475] } };

class Obraz {
  constructor(cv) {
    this.cv = cv; this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    this.ok = !!this.gl; this.pohled = { mer: 1, x: 0, y: 0 }; this.obrys = null; if (!this.ok) return; this.priprav();
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ztraceno = true; });
    cv.addEventListener('webglcontextrestored', () => { this.ztraceno = false; this.priprav(); if (this.poObnove) this.poObnove(); });
  }
  priprav() {
    const g = this.gl, sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(x)); return x; };
    const p = this.pr = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p);
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    this.u = {}; const n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const k = g.getActiveUniform(p, i).name.replace('[0]', ''); this.u[k] = g.getUniformLocation(p, k); }
    this.tex = {}; ['uP', 'uV', 'uB'].forEach((k, i) => { const t = this.tex[k] = g.createTexture(); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); for (const [q, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, q, v); g.uniform1i(this.u[k], i); });
  }
  rozmer(w, h) { const g = this.gl; this.w = w; this.h = h; g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.FLOAT, null); g.activeTexture(g.TEXTURE1); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.FLOAT, null); g.activeTexture(g.TEXTURE2); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); }
  _cast(j, z, data, fmt, typ) { const g = this.gl; g.activeTexture(g.TEXTURE0 + j); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_ROW_LENGTH, this.w); g.pixelStorei(g.UNPACK_SKIP_PIXELS, z.x0); g.pixelStorei(g.UNPACK_SKIP_ROWS, z.y0); g.texSubImage2D(g.TEXTURE_2D, 0, z.x0, z.y0, z.x1 - z.x0 + 1, z.y1 - z.y0 + 1, fmt, typ, data); }
  pisek(z, v) { if (z && !this.ztraceno) this._cast(0, z, v, this.gl.RED, this.gl.FLOAT); }
  predmety(z, vyska, barva) { if (!z || this.ztraceno) return; this._cast(1, z, vyska, this.gl.RED, this.gl.FLOAT); this._cast(2, z, barva, this.gl.RGBA, this.gl.UNSIGNED_BYTE); }
  kresli(s, W = this.cv.width, H = this.cv.height, pohled = this.pohled, vyrez = null) {      // vyrez = [x0, y0, x1, y1] ve světě: jen tahle část; s = {doba, uhel, pisek, snih, lampy: [{x,y,z,sila}]}
    if (!this.ok || this.ztraceno) return; const g = this.gl, u = this.u, D = DOBY[s.doba] || DOBY.den, az = (D.az + (s.uhel || 0)) * Math.PI / 180, el = D.vys * Math.PI / 180;
    g.viewport(0, 0, W, H); g.uniform2f(u.uZ, this.w, this.h); g.uniform2f(u.uPosun, pohled.x, pohled.y); g.uniform2f(u.uRozm, W, H); g.uniform1f(u.uMer, pohled.mer); g.uniform1f(u.uMax, s.max || 200);
    g.uniform3f(u.uSlunce, Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)); g.uniform3fv(u.uSlBarva, D.sl); g.uniform3fv(u.uNebe, D.ne); g.uniform3fv(u.uPisek, (PISKY[s.pisek] || PISKY.svetly).b); g.uniform1f(u.uSnih, s.snih || 0);
    const l = (s.lampy || []).slice(0, 8), pole = new Float32Array(32); l.forEach((q, i) => pole.set([q.x, q.y, q.z, q.sila], i * 4)); g.uniform4fv(u.uL, pole); g.uniform1i(u.uLn, D.lampy ? l.length : 0); g.uniform1f(u.uLs, D.lampy ? (s.plamen || 1) : 0);
    const ob = this.obrys; g.uniform3f(u.uObrys, ob ? ob.x : 0, ob ? ob.y : 0, ob ? ob.r : 0); if (vyrez) { const m = pohled.mer, x0 = Math.floor(vyrez[0] * m + pohled.x), y0 = Math.floor(vyrez[1] * m + pohled.y), x1 = Math.ceil(vyrez[2] * m + pohled.x), y1 = Math.ceil(vyrez[3] * m + pohled.y); g.enable(g.SCISSOR_TEST); g.scissor(x0, H - y1, Math.max(0, x1 - x0), Math.max(0, y1 - y0)); }
    g.drawArrays(g.TRIANGLES, 0, 3); g.disable(g.SCISSOR_TEST);
  }
}
window.ZEN_OBRAZ = { Obraz, DOBY, PISKY };
})();
