/* Městečko na vodě – vykreslování (three.js): materiál domů, voda s odrazem, obloha, světla, kouř, počasí. */
import * as THREE from 'three';
const { VP, Y0, DNO, yp, Sit } = window.MESTO_STAVBA, { clamp, rnd } = RELAX;
export const DOBY = {
  rano: { nazev: '🌅 Ráno', slunce: [-.8, .36, .5], sBar: '#ffd0a0', sSila: 2.5, nebe: '#b9cde6', zemB: '#a08a78', hSila: 1.75, nahore: '#7fa9d6', obzor: '#fbd9bd', vodaH: '#2f6f86', vodaM: '#74b9b4', noc: 0, exp: .98 },
  den: { nazev: '☀️ Den', slunce: [.55, .95, .45], sBar: '#fff1da', sSila: 2.9, nebe: '#cfe4f7', zemB: '#a59a86', hSila: 1.7, nahore: '#3f8fd4', obzor: '#cfe8f4', vodaH: '#1c7392', vodaM: '#5fc0bb', noc: 0, exp: .96 },
  vecer: { nazev: '🌇 Večer', slunce: [.9, .25, -.3], sBar: '#ff9d5c', sSila: 2.7, nebe: '#a99cc8', zemB: '#a5827c', hSila: 2.1, nahore: '#56609f', obzor: '#ffb27c', vodaH: '#2c4f74', vodaM: '#6c93a4', noc: .55, exp: 1 },
  noc: { nazev: '🌙 Noc', slunce: [-.45, .7, -.55], sBar: '#9fb8ec', sSila: 1.05, nebe: '#6d83b8', zemB: '#4a5272', hSila: 1.75, nahore: '#0b1330', obzor: '#2a3a66', vodaH: '#0c2038', vodaM: '#1d4258', noc: 1, exp: 1.12 }
};
export const POCASI = { jasno: { nazev: '🌤️ Jasno', mlha: .006, tlum: 0 }, mlha: { nazev: '🌫️ Mlha', mlha: .021, tlum: .55 }, dest: { nazev: '🌧️ Déšť', mlha: .016, tlum: .6 }, snih: { nazev: '❄️ Sníh', mlha: .014, tlum: .35 } };
const SUM = `
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
uniform sampler2D uSum;
float sum2(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uSum,(i+f+.5)/256.,0.).r;}
uniform sampler2D uFbm;
float fbm(vec2 p){return textureLod(uFbm,p/64.,0.).r;}`;
/* náhodná mřížka šumu předem v textuře: sum2 je jedno čtení místo čtyř hashů (integrovaná karta: voda a zdi asi třikrát rychlejší) */
const sumTex = () => { const d = new Uint16Array(65536), z = v => v - Math.floor(v); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let a = z(x * .1031), b = z(y * .1031), c = a; const k = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += k; b += k; c += k; d[y * 256 + x] = THREE.DataUtils.toHalfFloat(z((a + b) * c)); } const t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const fbmTex = sum => { const s = sum.image.data, n = 512, z = Float32Array.from(s, v => THREE.DataUtils.fromHalfFloat(v)), f = new Float32Array(n * n); [[1, .55], [2, .28], [4, .17]].forEach(([k, v], o) => { const m = 64 * k - 1, q = k / 8; for (let y = 0, c = 0; y < n; y++) { const Y = (y + .5) * q, j = Math.floor(Y), b = Y - j, w = b * b * (3 - 2 * b), r0 = ((j & m) + o * 61 & 255) * 256, r1 = ((j + 1 & m) + o * 61 & 255) * 256; for (let x = 0; x < n; x++, c++) { const X = (x + .5) * q, i = Math.floor(X), a = X - i, u = a * a * (3 - 2 * a), c0 = (i & m) + o * 37 & 255, c1 = (i + 1 & m) + o * 37 & 255, h = z[r0 + c0], l = z[r1 + c0]; f[c] += v * ((h + (z[r0 + c1] - h) * u) * (1 - w) + (l + (z[r1 + c1] - l) * u) * w); } } }); const t = new THREE.DataTexture(Uint16Array.from(f, v => THREE.DataUtils.toHalfFloat(v)), n, n, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const RM = 256;                                                          // půdorysná mapa: r = pevnina, g = světlo lamp, b = výška okolí

export class Kresba {
  constructor(cv, M) {
    this.M = M; const r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    this.sc = new THREE.Scene(); this.sc.fog = new THREE.FogExp2('#cfe8f4', .006); this.kam = new THREE.PerspectiveCamera(34, 1, .5, 500); this.kam2 = this.kam.clone(); this.R = M.polomer + 1.5;
    this.hemi = new THREE.HemisphereLight(); this.sl = new THREE.DirectionalLight(); this.sl.castShadow = true; const s = this.sl.shadow, K = M.polomer + 1; s.mapSize.set(2048, 2048); Object.assign(s.camera, { left: -K, right: K, top: K, bottom: -K, near: 5, far: 90 }); s.bias = -.0006; s.normalBias = .02; s.radius = 2.5; this.sc.add(this.hemi, this.sl, this.sl.target);
    this.mapa = new THREE.DataTexture(new Uint8Array(RM * RM * 4), RM, RM); this.mapa.magFilter = this.mapa.minFilter = THREE.LinearFilter; this.mapa.needsUpdate = true;
    this.u = { uT: { value: 0 }, uNoc: { value: 0 }, uMapa: { value: this.mapa }, uR: { value: this.R }, uOdraz: { value: 0 }, uSnih: { value: 0 }, uMokro: { value: 0 }, uNebe: { value: new THREE.Color() }, uSum: { value: sumTex() } }; this.u.uFbm = { value: fbmTex(this.u.uSum.value) };
    this.mat = this.material(); this.casti = []; this.kousky(); this.voda(); this.obloha(); this.body(); this.kap = 0; this.D = null; this.p = { doba: 'den', pocasi: 'jasno' }; this.rozmazVyska = null; this.rastr();
  }
  /* ---------- materiál domů ---------- */
  material() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aM; attribute vec4 aB; uniform float uT; varying vec3 vW; varying vec3 vNs; varying vec2 vM;`).replace('#include <begin_vertex>', `#include <begin_vertex>
float st=uT-aB.w; if(st<1.3){float k=st<=0.?0.:1.-exp(-6.5*st)*cos(12.*st);transformed=aB.xyz+(transformed-aB.xyz)*vec3(mix(.72,1.,k),max(k,.02),mix(.72,1.,k));}
vec3 ws=(modelMatrix*vec4(transformed,1.)).xyz; if(aM.x>3.5&&aM.x<4.5){float v=sin(uT*1.3+ws.x*1.7+ws.z*1.1)+.5*sin(uT*2.9+ws.x*5.+ws.y*4.);transformed.xz+=.012*v*vec2(1.,.6);}
vW=ws; vNs=normalize(mat3(modelMatrix)*normal); vM=aM;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uT,uNoc,uR,uOdraz,uSnih,uMokro; uniform vec3 uNebe; uniform sampler2D uMapa; varying vec3 vW; varying vec3 vNs; varying vec2 vM; ${SUM}
float vidim(float w){return 1.-smoothstep(.25,.7,w);}
vec2 bunka(vec2 p,float r,out float okraj){vec2 i=floor(p),f=p-i;float a=9.,b=9.;vec2 kd=i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(h21(i+g),h21(i+g+17.));vec2 d=g+.5+(o-.5)*r-f;float q=dot(d,d);if(q<a){b=a;a=q;kd=i+g;}else if(q<b)b=q;}okraj=sqrt(b)-sqrt(a);return kd;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if(uOdraz>.5&&vW.y<-.02)discard;
float mt=floor(vM.x+.5),rn=vM.y; vec3 Nn=normalize(vNs); vec3 zar=vec3(0.); diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.25,.65,.1))),diffuseColor.rgb,.8);
vec2 st=abs(Nn.y)>.7?vW.xz:vec2(dot(vW.xz,normalize(vec2(-Nn.z,Nn.x)+1e-5)),vW.y);
if(mt<.5){float n=fbm(st*5.+rn*9.);diffuseColor.rgb*=.9+.2*n;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.8,.77,.72),smoothstep(.55,.8,fbm(st*vec2(3.,1.1)+rn*31.))*.45);}
else if(mt<1.5){vec3 dn=normalize(vec3(Nn.x*Nn.y,-(Nn.x*Nn.x+Nn.z*Nn.z)-1e-4,Nn.z*Nn.y)+vec3(1e-5,0.,0.));vec3 bo=normalize(cross(Nn,dn));vec2 q=vec2(dot(vW,bo)/.075,dot(vW,dn)/.095);float fw=max(fwidth(q.x),fwidth(q.y)),v=vidim(fw);float ra=floor(q.y);q.x+=.5*mod(ra,2.);vec2 f=fract(q);float obl=sqrt(max(0.,1.-pow(2.*f.x-1.,2.)));float sv=mix(1.,(.62+.45*obl)*(.74+.4*f.y),v);diffuseColor.rgb*=sv*(.86+.3*mix(.5,h21(vec2(floor(q.x),ra)+floor(rn*50.)),v))*(.92+.16*rn);}
else if(mt<2.5){if(abs(Nn.y)>.7){float ok,fw=fwidth(vW.x*6.5)+fwidth(vW.z*6.5);vec2 kd=bunka(vW.xz*6.5,.75,ok);float v=vidim(fw*.6);diffuseColor.rgb*=mix(1.,(.88+.2*h21(kd))*mix(.72,1.,smoothstep(.03,.16,ok)),v);}else{vec2 q=vec2(st.x/.24,st.y/.12);float ra=floor(q.y);q.x+=.5*mod(ra,2.)+h21(vec2(ra,3.))*.3;vec2 f=fract(q);float fw=max(fwidth(q.x),fwidth(q.y)),v=vidim(fw);float sp=smoothstep(0.,.1,min(min(f.x,1.-f.x)*2.,min(f.y,1.-f.y)));diffuseColor.rgb*=mix(1.,(.84+.26*h21(vec2(floor(q.x),ra)))*mix(.7,1.,sp),v);}
 if(vW.y<.16)diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.5,.62,.5),(1.-smoothstep(-.05,.13+.05*sum2(st*9.),vW.y)));}
else if(mt<3.5){vec3 Vv=normalize(cameraPosition-vW);float fr=.2+.8*pow(1.-abs(dot(Vv,Nn)),3.);diffuseColor.rgb=mix(diffuseColor.rgb*.25,uNebe*.7,fr*.8*(1.-uNoc*.7));float sviti=rn>.001?smoothstep(rn*1.5-.12,rn*1.5,uNoc*.98):0.;vec3 tep=mix(vec3(1.,.47,.13),vec3(1.,.62,.27),fract(rn*17.));zar=tep*sviti*(.92+.12*sin(uT*.7+rn*60.))*(.75+.4*sum2(st*14.));}
else if(mt<4.5){diffuseColor.rgb*=.72+.56*sum2(vW.xz*26.+vW.y*31.);diffuseColor.rgb*=.86+.3*rn;}
else if(mt<5.5){diffuseColor.rgb*=.84+.28*sum2(vec2(st.x*26.,st.y*3.5)+rn*7.);}
else if(mt<6.5){zar=vec3(1.,.72,.36)*(.15+2.6*uNoc)*(.95+.05*sin(uT*9.+vW.x*40.));}
else{diffuseColor.rgb*=.76+.42*fbm(vW.xz*11.)+.12*sum2(vW.xz*60.);}
float snPl=uSnih*smoothstep(.28,.62,Nn.y+.16*(sum2(vW.xz*9.)-.5));if(mt>2.5&&mt<3.5||mt>5.5&&mt<6.5)snPl=0.;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.94,1.)*(.93+.07*sum2(vW.xz*30.)),snPl*.95);
diffuseColor.rgb*=1.-.26*uMokro*step(.3,Nn.y);`)
      .replace('#include <opaque_fragment>', `vec4 mp=texture2D(uMapa,(vW.xz+Nn.xz*.22)/(2.*uR)+.5);float zast=max(0.,mp.b*${(14 * VP).toFixed(2)}+${Y0}-vW.y);float ao=1./(1.+.34*zast);ao*=mix(.8,1.,smoothstep(0.,.35,vW.y-min(${Y0},vW.y)+abs(Nn.y)));if(Nn.y<-.7)ao*=.7;outgoingLight*=ao;
float lam=mp.g*mp.g*exp(-max(0.,vW.y-${Y0})*1.15);outgoingLight+=diffuseColor.rgb*vec3(1.,.58,.25)*lam*1.05*uNoc;outgoingLight+=zar;
#include <opaque_fragment>`); };
    return m;
  }
  /* geometrie ze Sit; cas = funkce(výška bloku) → kdy blok vznikl */
  geo(sity, cas) {
    let n = 0; for (const g of sity) n += g.p.length / 3; const p = new Float32Array(n * 3), no = new Int8Array(n * 3), c = new Uint16Array(n * 3), m = new Float32Array(n * 2), b = new Float32Array(n * 4); let o = 0;
    for (const g of sity) { const k = g.p.length / 3; p.set(g.p, o * 3); for (let i = 0; i < k * 3; i++) { no[o * 3 + i] = Math.round(g.n[i] * 127); c[o * 3 + i] = g.c[i] * 65535; } m.set(g.m, o * 2); let pk = null, pv = -99; for (let i = 0; i < k; i++) { const y = g.s[i * 3 + 1], q = (o + i) * 4; if (y !== pk) { pk = y; pv = cas ? cas(g, y < 0 ? 0 : Math.round((y - Y0) / VP) + 1) : -99; } b[q] = g.s[i * 3]; b[q + 1] = y; b[q + 2] = g.s[i * 3 + 2]; b[q + 3] = pv; } o += k; }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.BufferAttribute(no, 3, true)); G.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); G.setAttribute('aM', new THREE.BufferAttribute(m, 2)); G.setAttribute('aB', new THREE.BufferAttribute(b, 4)); return G;
  }
  objekt(g) { const m = new THREE.Mesh(this.geo([g]), this.mat); m.castShadow = false; this.sc.add(m); return m; }
  /* městečko je rozdělené na kousky, po změně se skládají jen dotčené */
  kousky() { const n = 5, R = this.M.polomer; this.kus = this.M.bunky.map(c => clamp(Math.floor((c.x + R) / (2 * R) * n), 0, n - 1) * n + clamp(Math.floor((c.z + R) / (2 * R) * n), 0, n - 1)); this.kusy = Array.from({ length: n * n }, (_, k) => ({ bunky: this.M.bunky.filter(c => this.kus[c.i] === k).map(c => c.i), mesh: null })); this.sity = new Map(); this.cas = new Map(); }
  prestav(mesto, bunky) {
    const zm = new Set(); for (const i of bunky || this.M.bunky.map(c => c.i)) { const g = mesto.sit(i); if (g) { g.i = i; this.sity.set(i, g); } else this.sity.delete(i); zm.add(this.kus[i]); }
    for (const k of zm) { const K = this.kusy[k], s = K.bunky.map(i => this.sity.get(i)).filter(Boolean); if (K.mesh) { K.mesh.geometry.dispose(); if (!s.length) { this.sc.remove(K.mesh); K.mesh = null; } } if (!s.length) continue; const G = this.geo(s, (g, p) => this.cas.get(g.i * 20 + p) ?? -99); if (K.mesh) K.mesh.geometry = G; else { K.mesh = new THREE.Mesh(G, this.mat); K.mesh.castShadow = K.mesh.receiveShadow = true; this.sc.add(K.mesh); } }
    this.svetla = []; this.kour = []; for (const g of this.sity.values()) { this.svetla.push(...g.svetla); this.kour.push(...g.kour); } this.pudorys(mesto); this.naplnBody(); this.r.shadowMap.needsUpdate = true;
  }
  /* ---------- půdorysná mapa ---------- */
  rastr() { const M = this.M, R = this.R, id = this.id = new Int16Array(RM * RM).fill(-1), P = v => (v / (2 * R) + .5) * RM - .5; for (const c of M.bunky) { const V = c.v.map(v => M.body[v]), x0 = Math.floor(P(Math.min(...V.map(p => p.x)))), x1 = Math.ceil(P(Math.max(...V.map(p => p.x)))), z0 = Math.floor(P(Math.min(...V.map(p => p.z)))), z1 = Math.ceil(P(Math.max(...V.map(p => p.z)))); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = ((i + .5) / RM - .5) * 2 * R, z = ((j + .5) / RM - .5) * 2 * R; let zn = 0, ok = true; for (let e = 0; e < 4 && ok; e++) { const a = V[e], b = V[(e + 1) % 4], q = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x); if (Math.abs(q) < 1e-9) continue; if (!zn) zn = Math.sign(q); else if (Math.sign(q) !== zn) ok = false; } if (ok && i >= 0 && j >= 0 && i < RM && j < RM) id[j * RM + i] = c.i; } } }
  pudorys(mesto) {
    const n = RM * RM, zem = new Float32Array(n), vys = new Float32Array(n), t = new Float32Array(n), vb = mesto.o.map((o, i) => { const v = mesto.vrch(i); return v < 0 ? 0 : v; }); for (let k = 0; k < n; k++) { const i = this.id[k]; if (i >= 0) { zem[k] = mesto.ma(i, 0) ? 1 : 0; vys[k] = vb[i] / 14; } }
    const rozmaz = (a, r) => { for (let pr = 0; pr < 2; pr++) { for (let j = 0; j < RM; j++) { let s = 0; const o = j * RM; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, RM - 1)]; for (let i = 0; i < RM; i++) { t[o + i] = s / (2 * r + 1); s += a[o + Math.min(RM - 1, i + r + 1)] - a[o + Math.max(0, i - r)]; } } for (let i = 0; i < RM; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[clamp(j, 0, RM - 1) * RM + i]; for (let j = 0; j < RM; j++) { a[j * RM + i] = s / (2 * r + 1); s += t[Math.min(RM - 1, j + r + 1) * RM + i] - t[Math.max(0, j - r) * RM + i]; } } } };
    rozmaz(zem, 3); rozmaz(vys, 4); this.zemMapa = zem; const sv = new Float32Array(n), kr = 2 * this.R / RM; for (const [x, , z] of this.svetla) { const cx = (x / (2 * this.R) + .5) * RM - .5, cz = (z / (2 * this.R) + .5) * RM - .5, q = Math.ceil(1.9 / kr); for (let j = Math.max(0, Math.floor(cz - q)); j <= Math.min(RM - 1, cz + q); j++) for (let i = Math.max(0, Math.floor(cx - q)); i <= Math.min(RM - 1, cx + q); i++) { const d = Math.hypot(i - cx, j - cz) * kr; if (d < 1.9) sv[j * RM + i] += Math.pow(1 - d / 1.9, 1.6); } }
    const D = this.mapa.image.data; for (let k = 0; k < n; k++) { D[k * 4] = zem[k] * 255; D[k * 4 + 1] = Math.min(1, sv[k]) * 255; D[k * 4 + 2] = vys[k] * 255; D[k * 4 + 3] = 255; } this.mapa.needsUpdate = true;
  }
  pevnina(x, z) { const i = Math.round((x / (2 * this.R) + .5) * RM - .5), j = Math.round((z / (2 * this.R) + .5) * RM - .5); return this.zemMapa && i >= 0 && j >= 0 && i < RM && j < RM ? this.zemMapa[j * RM + i] : 0; }

  /* ---------- voda ---------- */
  voda() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); this.kapky = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)); this.vu = { ...this.u, uOdr: { value: this.rt.texture }, uMat: { value: new THREE.Matrix4() }, uH: { value: new THREE.Color() }, uMe: { value: new THREE.Color() }, uObz: { value: new THREE.Color() }, uSl: { value: new THREE.Vector3() }, uSB: { value: new THREE.Color() }, uMl: { value: .006 }, uKap: { value: this.kapky }, uKapN: { value: 0 }, uDest: { value: 0 } };
    this.vm = new THREE.ShaderMaterial({ uniforms: this.vu, transparent: true, vertexShader: 'uniform mat4 uMat;varying vec3 vW;varying vec4 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vP=uMat*w;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float uT,uNoc,uR,uMl,uDest,uSnih;uniform sampler2D uOdr,uMapa;uniform vec3 uH,uMe,uObz,uSl,uSB;uniform vec4 uKap[8];uniform int uKapN;varying vec3 vW;varying vec4 vP;${SUM}
vec2 sklon(vec2 p){vec2 e=vec2(.02,0.);
#define V(q) (sum2((q)*1.5+vec2(uT*.32,uT*.2))*.5+sum2((q)*mat2(.8,.6,-.6,.8)*2.9-vec2(uT*.42,-uT*.28))*.27+sum2((q)*6.3+vec2(-uT*.7,uT*.5))*.1)
float a=V(p);return vec2(V(p+e.xy)-a,V(p+e.yx)-a)/.02;}
void main(){float d=length(cameraPosition-vW);vec3 Vv=(cameraPosition-vW)/d;vec2 uv=vW.xz/(2.*uR)+.5;vec4 mp=max(abs(uv.x-.5),abs(uv.y-.5))<.5?texture2D(uMapa,uv):vec4(0.);
float klid=1./(1.+d*.022);vec2 s=sklon(vW.xz)*.15*klid;
for(int i=0;i<uKapN;i++){vec4 k=uKap[i];float t=uT-k.z;if(t<3.5){vec2 q=vW.xz-k.xy;float r=length(q),f=r-t*1.5;s+=q/max(r,.05)*cos(f*11.)*exp(-f*f*7.)*k.w*exp(-t*1.3)*.4;}}
if(uDest>.01){vec2 g=vW.xz*2.6,ig=floor(g);float ph=h21(ig),t=fract(uT*1.3+ph);vec2 c=.25+.5*vec2(h21(ig+floor(uT*1.3+ph)),h21(ig+5.+floor(uT*1.3+ph)));vec2 q=fract(g)-c;float r=length(q);s+=q/max(r,.03)*cos((r-t*.4)*40.)*smoothstep(.09,0.,abs(r-t*.4))*(1.-t)*.35*uDest*klid;}
vec3 N=normalize(vec3(-s.x,1.,-s.y));float c=max(dot(Vv,N),0.);float fr=.035+.965*pow(1.-c,4.6);vec2 sc=vP.xy/vP.w+s*vec2(.4,.75)*min(1.,9./d+.12);vec3 od=texture2D(uOdr,clamp(sc,.002,.998)).rgb;
float bl=smoothstep(.02,.62,mp.r);vec3 vo=mix(uH,uMe,bl*.75+.1*fbm(vW.xz*.35+uT*.02));vo*=.86+.28*fbm(vW.xz*.16-uT*.015);vec3 b=mix(vo,od,clamp(fr*.92+.05,0.,1.));
vec3 Hh=normalize(Vv+uSl);float le=pow(max(dot(normalize(vec3(-s.x*1.6,1.,-s.y*1.6)),Hh),0.),mix(420.,160.,uNoc));b+=uSB*le*2.4*(1.-uDest)*mix(1.,.16,uNoc);
float vl=mp.r+.1*sum2(vW.xz*5.+uT*.25)-.05,pe=smoothstep(.30,.37,vl)*(1.-smoothstep(.40,.5,vl));float p2=.5+.5*sin(uT*.9+sum2(vW.xz*.8)*9.);pe*=.35+.5*p2;b=mix(b,vec3(.93,.97,.96)*mix(1.,.28,uNoc),pe*.42);
b+=vec3(1.,.6,.26)*mp.g*mp.g*uNoc*.16;float ml=max(1.-exp(-uMl*uMl*d*d),smoothstep(70.,210.,d));b=mix(b,uObz,ml);float al=mix(.985,.8,smoothstep(.2,.55,mp.r)*(1.-fr));gl_FragColor=vec4(b,max(al,ml));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const v = this.hladina = new THREE.Mesh(new THREE.CircleGeometry(230, 48).rotateX(-Math.PI / 2), this.vm); v.renderOrder = 1; this.sc.add(v); const st = this.stinV = new THREE.Mesh(new THREE.CircleGeometry(this.R * 1.35, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .24, color: '#062030' })); st.position.y = .004; st.renderOrder = 2; st.receiveShadow = true; this.sc.add(st);
  }
  kapni(x, z, sila = 1) { this.kap = (this.kap + 1) % 8; this.kapky[this.kap].set(x, z, this.u.uT.value, sila); }
  /* ---------- obloha ---------- */
  obloha() {
    this.ou = { uSum: this.u.uSum, uFbm: this.u.uFbm, uT: this.u.uT, uNoc: this.u.uNoc, uOdraz: this.u.uOdraz, uN: { value: new THREE.Color() }, uO: { value: new THREE.Color() }, uSl: this.vu.uSl, uSB: { value: new THREE.Color() }, uD: this.vu.uH, uTl: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.ou, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p;}', fragmentShader: `uniform float uT,uNoc,uTl,uOdraz;uniform vec3 uN,uO,uSl,uSB,uD;varying vec3 vD;${SUM}
void main(){vec3 d=normalize(vD);if(d.y<0.)gl_FragColor=vec4(mix(uO,uD*.55,smoothstep(.07,.3,-d.y)),1.);else{float y=d.y;vec3 b=mix(uO,uN,pow(smoothstep(0.,.75,y),.62));float s=max(dot(d,uSl),0.);b+=uSB*(pow(s,9.)*.22+pow(s,60.)*.35)*(1.-uNoc*.85)*(1.-uTl);b+=uSB*smoothstep(.9994,.9998,s)*4.*(1.-uTl);
if(uNoc>.6&&uOdraz<.5){vec2 q=d.xz/(1.+y)*90.;vec2 i=floor(q);float h=h21(i);vec2 f=fract(q)-.5-(vec2(h21(i+3.),h21(i+9.))-.5)*.6;b+=vec3(.9,.94,1.)*step(.9,h)*smoothstep(.13,0.,length(f))*(.55+.45*sin(uT*(1.+h*2.)+h*60.))*smoothstep(.02,.25,y)*(uNoc-.6)*2.2*(1.-uTl);}
vec2 c=d.xz/(d.y+.22)*1.15+uT*.006;float o=smoothstep(.5-.3*uTl,.86,fbm(c*1.5)+.18*sum2(c*7.)-.08);b=mix(b,mix(uO,vec3(1.),.45*(1.-uNoc))*mix(1.04,.72,uTl)*mix(1.,.55,uNoc),o*smoothstep(.0,.22,d.y)*(.75-.35*uNoc));
gl_FragColor=vec4(b,1.);}
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    this.kopule = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), m); this.kopule.renderOrder = -5; this.kopule.frustumCulled = false; this.sc.add(this.kopule);
  }
  /* ---------- záře lamp, kouř z komínů, déšť a sníh ---------- */
  body() {
    const px = this.pxu = { value: 600 }, bod = (o, vs, fs) => { const g = new THREE.BufferGeometry(), m = new THREE.ShaderMaterial({ uniforms: { ...this.u, uPx: px, uObz: this.vu.uObz, ...o.u }, transparent: true, depthWrite: false, blending: o.b || THREE.NormalBlending, vertexShader: `uniform float uT,uPx,uNoc;attribute vec4 aP;varying float vA;varying float vR;void main(){${vs}}`, fragmentShader: `uniform float uNoc;uniform vec3 uObz;varying float vA;varying float vR;void main(){${fs}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); const p = new THREE[o.cary ? 'LineSegments' : 'Points'](g, m); p.frustumCulled = false; p.renderOrder = 4; this.sc.add(p); return p; };
    this.zare = bod({ b: THREE.AdditiveBlending }, 'vec4 v=viewMatrix*vec4(aP.xyz,1.);gl_Position=projectionMatrix*v;vA=uNoc*(.93+.07*sin(uT*7.+aP.x*30.))*aP.w;vR=0.;gl_PointSize=uPx*1.05/-v.z;', 'float r=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-r),2.4);gl_FragColor=vec4(vec3(1.,.62,.26)*a*vA*.42,1.);');
    this.dym = bod({}, 'float f=fract(uT*.085+aP.w);vec3 p=aP.xyz+vec3(f*f*1.1+.1*sin(uT*.6+aP.w*20.)*f,f*1.7,f*.45);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;vA=smoothstep(0.,.12,f)*(1.-f)*.32;vR=aP.w;gl_PointSize=uPx*(.16+f*.62)/-v.z;', 'float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.93),uObz,.45)*mix(1.,.6,uNoc),vA*pow(max(0.,1.-r),1.3));');
    this.snih = bod({ u: { uStr: this.stred = { value: new THREE.Vector3() } } }, 'vec3 p=aP.xyz*vec3(34.,17.,34.);p.y=mod(p.y-uT*(.8+aP.w*.7),17.);p.x+=sin(uT*.7+aP.w*40.)*.5;p.z+=cos(uT*.6+aP.w*30.)*.4;vec4 v=viewMatrix*vec4(p-vec3(17.,0.,17.),1.);gl_Position=projectionMatrix*v;vA=.9;vR=0.;gl_PointSize=max(1.4,uPx*(.045+.035*aP.w)/-v.z);', 'float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.96,.98,1.)*mix(1.,.6,uNoc),vA*smoothstep(1.,.3,r));');
    this.dest = bod({ cary: true }, 'vec3 p=aP.xyz*vec3(34.,17.,34.);p.y=mod(p.y-uT*17.,17.);float k=aP.w;p.y+=k*.55;p.x+=k*.07;vec4 v=viewMatrix*vec4(p-vec3(17.,0.,17.),1.);gl_Position=projectionMatrix*v;vA=.26;vR=0.;', 'gl_FragColor=vec4(mix(vec3(.86,.92,.97),vec3(.4,.48,.62),uNoc),vA);');
    const nap = (b, n, f) => { const d = new Float32Array(n * 4); for (let i = 0; i < n; i++) d.set(f(i), i * 4); this.dej(b, d); }; nap(this.snih, 1500, () => [Math.random(), Math.random(), Math.random(), Math.random()]); let q; nap(this.dest, 1400, i => { if (i % 2 === 0) q = [Math.random(), Math.random(), Math.random()]; return [...q, i % 2]; }); this.svetla = []; this.kour = []; this.naplnBody();
  }
  dej(b, d) { const n = d.length / 4; b.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, n) * 3), 3)); g.setAttribute('aP', new THREE.BufferAttribute(n ? d : new Float32Array(4), 4)); g.setDrawRange(0, n); b.geometry = g; }
  naplnBody() { const L = this.svetla, l = new Float32Array(L.length * 4); L.forEach((p, i) => l.set([...p, 1], i * 4)); this.dej(this.zare, l); const K = this.kour.slice(0, 60), k = new Float32Array(K.length * 24); K.forEach((p, i) => { for (let j = 0; j < 6; j++) k.set([...p, (j / 6 + i * .137) % 1], (i * 6 + j) * 4); }); this.dej(this.dym, k); }

  /* ---------- doba a počasí: plynulý přechod ---------- */
  nastav(doba, pocasi, hned) { this.p = { doba, pocasi }; const d = DOBY[doba], w = POCASI[pocasi], B = h => new THREE.Color(h), se = new THREE.Color(doba === 'noc' ? '#26304a' : doba === 'vecer' ? '#a08a94' : '#c3ccd2'), sm = (h, k) => B(h).lerp(se, w.tlum * k);
    this.cil = { sm: new THREE.Vector3(...d.slunce).normalize(), sBar: B(d.sBar), sSila: d.sSila * (1 - w.tlum * .85), nebe: sm(d.nebe, .6), zemB: B(d.zemB), hSila: d.hSila * (1 + w.tlum * .25), nahore: sm(d.nahore, 1), obzor: sm(d.obzor, .85), vodaH: sm(d.vodaH, .5), vodaM: sm(d.vodaM, .5), noc: Math.min(1, d.noc + (doba === 'noc' ? 0 : w.tlum * .28)), exp: d.exp, mlha: w.mlha, tlum: w.tlum, snih: pocasi === 'snih' ? 1 : 0, dest: pocasi === 'dest' ? 1 : 0 }; if (hned || !this.D) { this.D = {}; for (const k in this.cil) this.D[k] = this.cil[k].clone ? this.cil[k].clone() : this.cil[k]; this.prechod = 0; this.uplatni(); } else this.prechod = 3.2; }
  uplatni() { const D = this.D, u = this.u, v = this.vu; this.sl.position.copy(D.sm).normalize().multiplyScalar(45); this.sl.color.copy(D.sBar); this.sl.intensity = D.sSila; this.hemi.color.copy(D.nebe); this.hemi.groundColor.copy(D.zemB); this.hemi.intensity = D.hSila; this.sc.fog.color.copy(D.obzor); this.sc.fog.density = D.mlha; u.uNoc.value = D.noc; u.uSnih.value = D.snih; u.uMokro.value = D.dest; u.uNebe.value.copy(D.nebe); v.uH.value.copy(D.vodaH); v.uMe.value.copy(D.vodaM); v.uObz.value.copy(D.obzor); v.uSl.value.copy(D.sm).normalize(); v.uSB.value.copy(D.sBar).multiplyScalar(D.sSila / 2.6); v.uMl.value = D.mlha; v.uDest.value = D.dest; this.ou.uN.value.copy(D.nahore); this.ou.uO.value.copy(D.obzor); this.ou.uSB.value.copy(D.sBar); this.ou.uTl.value = D.tlum; this.r.toneMappingExposure = D.exp; this.stinV.material.opacity = .26 * clamp(D.sSila / 2.6, .2, 1); this.snih.visible = D.snih > .3; this.dest.visible = D.dest > .3; this.zare.visible = D.noc > .02; this.r.shadowMap.needsUpdate = true; }
  krokPrechodu(dt) { if (!(this.prechod > 0)) return; this.prechod -= dt; const k = 1 - Math.exp(-dt * 2.2), kon = this.prechod <= 0; for (const n in this.cil) { const c = this.cil[n]; if (c.lerp) this.D[n].lerp(c, kon ? 1 : k); else this.D[n] += (c - this.D[n]) * (kon ? 1 : k); } this.uplatni(); }

  velikost(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.kam.aspect = w / h; this.kam.fov = w < h ? 46 : 34; this.kam.updateProjectionMatrix(); this.rt.setSize(Math.max(2, Math.round(w * dpr * .5)), Math.max(2, Math.round(h * dpr * .5))); this.pxu.value = h * dpr / (2 * Math.tan(this.kam.fov * Math.PI / 360)); }
  kresli(t, skryj = []) {
    const { r, kam, kam2 } = this; this.u.uT.value = t; this.vu.uKapN.value = this.kapky.some(k => t - k.z < 3.5) ? 8 : 0; kam.updateMatrixWorld(); r.info.reset(); const cil = this.pohled;
    kam2.position.set(kam.position.x, -kam.position.y, kam.position.z); kam2.up.set(0, -1, 0); kam2.lookAt(cil.x, -cil.y, cil.z); kam2.projectionMatrix.copy(kam.projectionMatrix); kam2.projectionMatrixInverse.copy(kam.projectionMatrixInverse); kam2.updateMatrixWorld();
    // obraz od zrcadlené kamery je vodorovně překlopený, matice pro vodu proto bere přímo její projekci
    this.vu.uMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(kam2.projectionMatrix).multiply(kam2.matrixWorldInverse);
    const vid = [this.hladina, this.stinV, this.dym, this.snih, this.dest, ...skryj].map(o => [o, o.visible]); vid.forEach(([o]) => { o.visible = false; }); this.u.uOdraz.value = 1; r.setRenderTarget(this.rt); r.render(this.sc, kam2); r.setRenderTarget(null); this.u.uOdraz.value = 0; vid.forEach(([o, v]) => { o.visible = v; }); r.render(this.sc, kam);
  }
}
export { THREE, Sit };
