// Pripjať (Opus 5.6) – materiály města. Lambert místo plného PBR: beton, listí a zem lesk nepotřebují a slabší karty to poznají.
// Skla a kaluže odrážejí oblohu spočítanou přímo v shaderu.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {spolecne} from '../materialy.js';
import {FOTO_F} from '../foto.js';

export const mu={                       // společné hodnoty města
  mapaDal:{value:null},maDal:{value:new T.Matrix4},uDal:{value:0},
  maska:{value:null},porost:{value:null},uRam:{value:new T.Vector3},    // střed x, z a poloviční strana
  uDum:{value:-9},                      // pořadí domu, ve kterém je hráč (jeho plášť se zevnitř nekreslí)
  uRok:spolecne.uRok,                       // 0 = dnes, 1 = duben 1986
  zen:{value:new T.Color},hor:{value:new T.Color},uSlunce:{value:new T.Vector3},uSlJas:{value:new T.Color},uOko:{value:new T.Vector3}};

export const ZEM=-.86, VODA=-2.35;
export const TEREN=`float teren(float v){return ${ZEM.toFixed(2)}-3.2*smoothstep(10.,-14.,v);}`;   // v = vzdálenost od břehu
export const teren=v=>{const t=Math.min(1,Math.max(0,(10-v)/24));return ZEM-3.2*t*t*(3-2*t)};

const PARS=`
uniform sampler2D sum1,sum2,maska,porost;uniform vec3 okoli,zemLom,uRam,zen,hor,uSlunce,uSlJas,uOko;uniform float uCas,uRok,uMokro;
varying vec3 vSvet,vNorm;vec3 gN,gEm;float gAO;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){return vec2(hash(p),hash(p+37.7));}
#define S1(p) texture2D(sum1,p)
#define S2(p) texture2D(sum2,p)
vec2 naMasku(vec2 p){return (p-uRam.xy)/(2.*uRam.z)+.5;}
vec3 obloha(vec3 v){float y=max(v.y,0.);vec3 b=mix(hor,zen,pow(smoothstep(0.,.75,y),.55));return b+uSlJas*.16*pow(max(dot(v,uSlunce),0.),60.);}
${TEREN}
${FOTO_F}
vec2 naPlochu(){return abs(gN.y)>.7?vSvet.xz:vec2(dot(vSvet.xz,normalize(vec2(-gN.z,gN.x)+1e-5)),vSvet.y);}   // souřadnice v metrech na ploše
// sklon normály podle výšky v metrech (derivace na obrazovce), s dálkou mizí
void relief(float h,float w){vec3 sx=dFdx(vSvet),sy=dFdy(vSvet),a=cross(sy,gN),b=cross(gN,sx);float d=dot(sx,a);vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b)/max(1e-9,abs(d));g*=min(1.,.55/max(1e-4,length(g)))*(1.-smoothstep(.004,.03,w));gN=normalize(gN-g);}
`;
const SVET_V=`
#ifdef USE_INSTANCING
  vSvet=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vNorm=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
#else
  vSvet=(modelMatrix*vec4(transformed,1.)).xyz;vNorm=normalize(mat3(modelMatrix)*objectNormal);
#endif
`;
// jm = klíč programu; telo = výpočet diffuseColor (smí měnit gN, gEm, gAO); vPars/vTelo = vrchol; propust = prosvítání listí; levny = stín z jednoho vzorku
export function latka(jm,{telo='',pars='',vPars='',vTelo='',vPo='',uni={},propust=0,levny=false,okoliK=1,kvalita=1,dvoj=false,def={},znak=0,...o}={}){   // znak = značka v alfě pro časové vyhlazení (post.js): .5 ruka hráče, .25 pohyblivá postava

  const m=new T.MeshLambertMaterial({color:0xffffff,side:dvoj?T.DoubleSide:T.FrontSide,...o});
  m.defines={MESTO:1,MRAKY:1,KVALITA:kvalita,STIN_H:[2,3,5,8][kvalita],STIN_F:[3,4,8,16][kvalita],...(levny?{LEVNY:1}:{}),...def};
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,spolecne,mu,uni);
    sh.vertexShader='varying vec3 vSvet,vNorm;uniform float uCas,uRok;\n'+vPars+'\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+vTelo).replace('#include <project_vertex>','#include <project_vertex>\n'+SVET_V+vPo);
    let f=sh.fragmentShader.replace('#include <common>','#include <common>\n'+PARS+pars);
    f=f.replace('#include <map_fragment>',`gN=normalize(vNorm)${dvoj?'*(gl_FrontFacing?1.:-1.)':''};gEm=vec3(0.);gAO=1.;\n`+(o.map&&!telo?'#include <map_fragment>\n':'')+telo)
      .replace('#include <color_fragment>',telo?'':'#include <color_fragment>')
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=gEm;')
      .replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>\nirradiance+=mix(zemLom,okoli,.5+.5*gN.y)*gAO*${okoliK.toFixed(2)}*PI;`)
      .replace('#include <lights_fragment_begin>',`
        #if NUM_DIR_LIGHTS>0
        ${propust?'':'gOdv=dot(normal,directionalLights[0].direction);'}
        #endif
        #if NUM_SPOT_LIGHTS>0
        gBat=spotLights[0].color.r;
        #endif
        #include <lights_fragment_begin>`);
    if(propust)f=f.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS>0
        {float zpet=max(0.,-dot(normal,directionalLights[0].direction));reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*gStin*zpet*${propust.toFixed(2)}*RECIPROCAL_PI;}
        #endif`);
    if(znak)f=f.replace('#include <opaque_fragment>',`#include <opaque_fragment>\ngl_FragColor.a=${znak.toFixed(2)};`);
    sh.fragmentShader=f};
  m.customProgramCacheKey=()=>'mesto|'+jm+kvalita+(znak||'');m.name=jm;m.shadowSide=T.DoubleSide;return m}

// Slévání jednoduchých dílů do jedné sítě s barvou po vrcholech
export class Dily{
  constructor(){this.P=[];this.N=[];this.C=[];this.I=[];this.n=0}
  pridej(g,barva,m){if(m)g.applyMatrix4(m);const p=g.attributes.position,n=g.attributes.normal,c=new T.Color(barva);for(let i=0;i<p.count;i++){this.P.push(p.getX(i),p.getY(i),p.getZ(i));this.N.push(n.getX(i),n.getY(i),n.getZ(i));this.C.push(c.r,c.g,c.b)}
    if(g.index)for(const i of g.index.array)this.I.push(i+this.n);else for(let i=0;i<p.count;i++)this.I.push(i+this.n);this.n+=p.count;return this}
  box(w,h,d,barva,x=0,y=0,z=0,ry=0,rx=0,rz=0){return this.pridej(new T.BoxGeometry(w,h,d),barva,mx(x,y,z,rx,ry,rz))}
  tyc(a,b,r,barva,n=6,r2=r){const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),g=new T.CylinderGeometry(r2,r,d.length(),n,1);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));A.add(B).multiplyScalar(.5);return this.pridej(g.translate(A.x,A.y,A.z),barva)}
  hotovo(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.P,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.N,3));g.setAttribute('color',new T.Float32BufferAttribute(this.C,3));g.setIndex(this.I);return g}
}
export const mx=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(sx,sy,sz));
export const nahoda=s=>()=>(s=s*16807%2147483647)/2147483647;
// omšelý beton: zatékání, mech u země
export const omsely=`vec3 b0=vColor.rgb;vec3 q=vSvet;vec4 n=S1((q.xz+q.yy)*.23),m=S1(vec2(q.x+q.z,q.y)*1.1);float st=1.-uRok,wp=max(fwidth(q.x)+fwidth(q.z),fwidth(q.y));vec2 pp=naPlochu();vec4 be=FO(F_BETON,pp/2.2);b0*=mix(vec3(.72+.45*m.b),be.rgb*2.7*vec3(1.02,1.,.95),.85*st);b0*=1.-st*.45*smoothstep(.45,.85,S2(vec2((q.x+q.z)*.6,q.y*.12)).g);vec4 me=FO(F_MECH,pp/.8);float mm=st*smoothstep(.0,.14,n.r*.7+.35*smoothstep(.4,1.,vNorm.y)-.62+(me.a-.5)*.25);diffuseColor.rgb=mix(b0,me.rgb*1.25,mm);
#if KVALITA>0
relief(be.a*.002+mm*me.a*.012,wp);
#endif
`;
// zašlý nátěr s rzí na dílech z Dily
export const zaslost=`vec3 b0=vColor.rgb;vec3 q=vSvet;vec4 n=S1((q.xz+q.yy)*.23),m=S1(vec2(q.x+q.z,q.y)*1.1);float l=mix(smoothstep(.30,.44,n.r*.6+m.r*.4+(b0.r+b0.g+b0.b)*.02),1.,uRok);
  vec3 rz=mix(vec3(.20,.085,.035),vec3(.33,.16,.07),m.b);vec4 fr=FO(F_REZ,naPlochu()/1.1);rz=mix(rz,fr.rgb*vec3(1.05,.80,.62),.7);l*=mix(1.,smoothstep(.62,.40,(fr.r-fr.b)/max(.02,fr.r)*(1.-uRok)*(.5+n.r)),.8);diffuseColor.rgb=mix(rz,b0*mix(.45+.4*m.b+.7*fr.g,1.05,uRok),l);`;
