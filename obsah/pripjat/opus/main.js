// Pripjať – verze Opus 5.6. Scéna a zapečené světlo: tools/pripjat/scena.py (Blender/Cycles).
import * as T from '../../lib/three-0.160/three.module.min.js';
import {spolecne,uprav,KYV,TELA} from './materialy.js';
import {vytvorPost} from './post.js';
import {vytvorZvuk} from './zvuk.js';
import {vytvorHru} from './hra/hra.js';
import {nactiMesto,vytvorMesto,SKOLA} from './mesto/mesto.js';
import {MISTA_MESTA,nazevMista,stanoviste} from './mesto/mista.js';

const $=s=>document.querySelector(s), CESTA=new URL('.',import.meta.url).href, {sin,cos,PI,min,max,abs,hypot,exp}=Math;
const canvas=$('#platno'), ULOZ='webapp_pripjat';
let nast={};try{nast=JSON.parse(localStorage.getItem(ULOZ))||{}}catch{}
const uloz=o=>{Object.assign(nast,o);try{localStorage.setItem(ULOZ,JSON.stringify({...JSON.parse(localStorage.getItem(ULOZ)||'{}'),...o}))}catch{}};
const chyba=t=>{$('#nacitani').hidden=true;$('#vstup').hidden=true;$('#chyba').hidden=false;$('#chyba').textContent=t};
const gl=canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
if(!gl||!gl.getExtension('EXT_color_buffer_float')){chyba('Tahle verze potřebuje WebGL 2. Zkus verzi Astra v horním menu.');throw new Error('WebGL2')}

// ---------- kvalita ----------
const STUPNE=[
  {jm:'nizka',  msaa:0,stin:2048,kroku:12,volDel:4,zrc:0,  dpr:1,  prach:700, mpx:.95e6},
  {jm:'stredni',msaa:2,stin:3072,kroku:18,volDel:3,zrc:.34,dpr:1,  prach:1800,mpx:1.2e6},
  {jm:'vysoka', msaa:4,stin:4096,kroku:26,volDel:2,zrc:.5, dpr:1.5,prach:3500,mpx:3.4e6},
  {jm:'ultra',  msaa:4,stin:8192,kroku:44,volDel:2,zrc:1,  dpr:2,  prach:6000,mpx:9e6}];
const mobil=matchMedia('(pointer:coarse)').matches;
const karta=(()=>{const e=gl.getExtension('WEBGL_debug_renderer_info');return String(gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER))})(), silna=/NVIDIA|GeForce|Radeon (RX|Pro)|Apple M\d/i.test(karta), slaba=mobil||/SwiftShader|llvmpipe|Software/i.test(karta);
let auto=!STUPNE.some(s=>s.jm===nast.kvalita), Q=auto?(Number.isInteger(nast.auto)?min(2,max(0,nast.auto)):slaba?0:silna?2:1):STUPNE.findIndex(s=>s.jm===nast.kvalita), K=STUPNE[Q], meritko=1;

const r=new T.WebGLRenderer({canvas,context:gl});
r.shadowMap.enabled=true;r.shadowMap.type=T.BasicShadowMap;r.toneMapping=T.NoToneMapping;r.outputColorSpace=T.LinearSRGBColorSpace;r.info.autoReset=false;
const svet=new T.Scene(), kam=new T.PerspectiveCamera(72,1,.06,7000);kam.rotation.order='YXZ';
const slunce=new T.DirectionalLight(0xffffff,1);svet.add(slunce,slunce.target);slunce.castShadow=true;slunce.shadow.autoUpdate=false;
slunce.shadow.mapSize.set(min(K.stin,gl.getParameter(gl.MAX_TEXTURE_SIZE)),min(K.stin,gl.getParameter(gl.MAX_TEXTURE_SIZE)));
const SC=slunce.shadow.camera, VENKU_R=[38,42,46,50][Q];let DALKA=60;
function ramStinu(ven){DALKA=ven?210:60;const a=ven?VENKU_R:20,b=ven?VENKU_R:15,f=ven?420:120;Object.assign(SC,{left:-a,right:a,top:b,bottom:-b,near:1,far:f});SC.updateProjectionMatrix();slunce.shadow.bias=ven?-.00014:-.00025;slunce.shadow.normalBias=ven?.05:.018;slunce.shadow.radius=(f-1)*.0093*.9/(2*a)}
ramStinu(false);
const bat=new T.SpotLight(0xfff0d8,0,34,.42,.35,1.35);svet.add(bat,bat.target);bat.castShadow=true;bat.shadow.mapSize.set(1024,1024);bat.shadow.camera.near=.12;bat.shadow.bias=-.0009;bat.shadow.normalBias=.012;bat.shadow.radius=2.2;bat.shadow.autoUpdate=false;
const odr=new T.PointLight(0xffe8cc,0,9,2);svet.add(odr);
{ // stopa reflektoru: jasný střed, prstence a nečistoty na skle
  const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),d=x.createImageData(256,256);
  for(let i=0;i<65536;i++){const a=(i%256-127.5)/127.5,b=((i/256|0)-127.5)/127.5,p=hypot(a,b),u=Math.atan2(b,a);let v=.62*exp(-p*p*11)+.42*exp(-p*p*2.4)+.10*exp(-((p-.62)**2)*260)+.05*sin(p*46)*exp(-p*3)+.03*sin(u*7+p*5)*p;v*=p<.97?1:0;v*=1-.10*exp(-((a-.2)**2+(b+.1)**2)*70);d.data.set([255*min(1,v),248*min(1,v),232*min(1,v),255],i*4)}
  x.putImageData(d,0,0);bat.map=new T.CanvasTexture(c);bat.map.colorSpace=T.NoColorSpace}

// ---------- denní doba ----------
const HODIN=[7.5,8.5,9.75,11.25,12.75,14,15.25,16.5,17.5,18.2], rad=PI/180;
function smerSlunce(h){ // Pripjať 51,40° s. š., 30,06° v. d., 8. října, UTC+3; okna haly míří na azimut 235°
  const d=-6*rad,H=(h-3+30.06/15+12.4/60-12)*15*rad,f=51.4*rad,sv=sin(f)*sin(d)+cos(f)*cos(d)*cos(H),v=Math.asin(sv),
    q=Math.atan2(-cos(d)*sin(H),sin(d)*cos(f)-cos(d)*sin(f)*cos(H))+35*rad;return new T.Vector3(sin(q)*cos(v),sv,-cos(q)*cos(v))}
// výška slunce → [jas slunce, barva slunce, nebe v nadhlavníku, u obzoru, průměr nebe]
const NEBE=[[-16,0,[1,.4,.2],[.0016,.0028,.0062],[.0030,.0044,.0078],[.0022,.0034,.0068]],
 [-7,0,[1,.35,.12],[.010,.019,.048],[.075,.060,.075],[.024,.032,.062]],[-2.5,0,[1,.35,.12],[.050,.085,.19],[.42,.24,.17],[.13,.14,.21]],
 [.4,1.2,[1,.33,.10],[.10,.17,.35],[1.05,.55,.26],[.30,.28,.35]],[4,6.5,[1,.52,.23],[.17,.29,.56],[1.45,.98,.56],[.45,.46,.52]],
 [11,13,[1,.74,.45],[.25,.44,.86],[1.55,1.38,1.08],[.64,.72,.85]],[33,20,[1,.87,.70],[.32,.60,1.22],[1.55,1.72,1.78],[.74,.90,1.13]]];
const lerp=(a,b,t)=>a+(b-a)*t,LL=(a,b,t)=>Array.isArray(a)?a.map((x,i)=>lerp(x,b[i],t)):lerp(a,b,t);
function nebe(v){let i=0;while(i<NEBE.length-2&&v>NEBE[i+1][0])i++;const a=NEBE[i],b=NEBE[i+1],t=min(1,max(0,(v-a[0])/(b[0]-a[0])));return a.slice(1).map((x,k)=>LL(x,b[k+1],t))}
let hodina=typeof nast.hodina==='number'?nast.hodina:15.6, den={}, zmenaSvetla=true, stinZnovu=true, sondaZa=0;
const obl={sl:{value:new T.Vector3},sj:{value:new T.Color},zen:{value:new T.Color},hor:{value:new T.Color},noc:{value:0},cas:{value:0},mesic:{value:new T.Vector3}};
function nastavCas(h){
  hodina=h;const s=smerSlunce(h),v=Math.asin(s.y)/rad;let [I,c,z,o,n]=nebe(v),smer=s,noc=min(1,max(0,(-v-3)/8)),mesic=false;
  if(v<-1){mesic=true;smer=smerSlunce(15.4);I=.055*min(1,max(0,(-v-1)/7));c=[.62,.76,1]}
  else I*=min(1,max(0,(v+.6)/2));
  den={smer,v,I,c,n,noc,mesic};slunce.color.setRGB(...c);slunce.intensity=I;slunce.position.copy(smer).multiplyScalar(DALKA).add(slunce.target.position);
  obl.sl.value.copy(s);obl.sj.value.setRGB(...(mesic?[1,.35,.12]:c)).multiplyScalar(mesic?.0:I);obl.zen.value.setRGB(...z);obl.hor.value.setRGB(...o);obl.noc.value=noc;obl.mesic.value.copy(smerSlunce(15.4));
  spolecne.okoli.value.setRGB(...n).multiplyScalar(.8);spolecne.zemLom.value.setRGB(...n).multiplyScalar(.13).add(new T.Color(...c).multiplyScalar(I*max(0,smer.y)*.028));
  zmenaSvetla=stinZnovu=true;const m=Math.round(h*60);$('#casText').textContent=`${m/60|0}:${String(m%60).padStart(2,'0')}`;$('#cas').value=m;
}
slunce.target.position.set(6,2.2,0);

// ---------- načtení ----------
let hotovo=0,celkem=1;const postup=()=>{$('#prouzek i').style.width=Math.round(100*hotovo/celkem)+'%'};
const img=async j=>{const o=await fetch(CESTA+j);if(!o.ok)throw new Error(j+' '+o.status);const b=await createImageBitmap(await o.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});return b};
async function tex(j,o={}){celkem++;const t=new T.Texture(await img(j));t.flipY=false;t.colorSpace=o.srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=o.pevna?T.ClampToEdgeWrapping:T.RepeatWrapping;t.anisotropy=[2,4,8,16][Q];
  if(o.hrube){t.generateMipmaps=false;t.minFilter=t.magFilter=o.bod?T.NearestFilter:T.LinearFilter}t.needsUpdate=true;hotovo++;postup();return t}
async function scena(){celkem+=2;const o=await fetch(CESTA+'scena.bin.gz');if(!o.ok)throw new Error('scena '+o.status);hotovo++;postup();let b=await o.arrayBuffer();const u=new Uint8Array(b);
  if(u[0]===31&&u[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();   // server ji může rozbalit sám
  const n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),TY={f32:Float32Array,u32:Uint32Array,u16:Uint16Array,i8:Int8Array,u8:Uint8Array,i16:Int16Array};hotovo++;postup();
  return {h,pole:j=>{const [z,d,t]=h.pole[j];return new TY[t](b,4+n+z,d)},ma:j=>j in h.pole}}
const okno=(jm)=>{const t=$('#stavNacitani');t.textContent=jm};

const svetla={};let META;
async function svetlo(j){const [l,v]=await Promise.all([tex(`svetlo/l_${j}.webp`,{hrube:1,pevna:1}),tex(`svetlo/v_${j}.webp`,{hrube:1,pevna:1,bod:1})]);svetla[j]={l,v};zmenaSvetla=true}
// Složení světla pro danou hodinu: nebe + dvě sousední polohy slunce
const smes={sc:new T.Scene(),cam:new T.OrthographicCamera(-1,1,1,-1,0,1)};
smes.m=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{n:{value:null},a:{value:null},b:{value:null},cn:{value:new T.Color},ca:{value:new T.Color},cb:{value:new T.Color}},
  vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;uniform sampler2D n,a,b;uniform vec3 cn,ca,cb;vec3 k(sampler2D t){vec3 c=texture2D(t,u).rgb*1.00394;c*=c;return c*c;}void main(){gl_FragColor=vec4(k(n)*cn+k(a)*ca+k(b)*cb,1.);}'});
smes.q=new T.Mesh(new T.PlaneGeometry(2,2),smes.m);smes.q.frustumCulled=false;smes.sc.add(smes.q);
// lightmapa se skládá po obdélnících ploch, každý má v každé mapě vlastní měřítko (atribut mer = nebe, a, b)
smes.mL=new T.ShaderMaterial({depthTest:false,depthWrite:false,side:T.DoubleSide,uniforms:smes.m.uniforms,vertexShader:'attribute vec3 mer;varying vec3 m;varying vec2 u;void main(){u=uv;m=mer;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'varying vec2 u;varying vec3 m;uniform sampler2D n,a,b;uniform vec3 cn,ca,cb;vec3 k(sampler2D t){vec3 c=texture2D(t,u).rgb;return c*c;}void main(){gl_FragColor=vec4(k(n)*cn*m.x+k(a)*ca*m.y+k(b)*cb*m.z,1.);}'});
function plochyL(){const P=[],U=[],I=[],[W,H2]=D.h.lm;META.pole.forEach(([x,y,w,h],i)=>{for(const [a,b] of [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]){P.push(a/W*2-1,b/H2*2-1,0);U.push(a/W,b/H2)}I.push(...[0,1,2,0,2,3].map(q=>q+i*4))});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('mer',new T.Float32BufferAttribute(new Float32Array(P.length),3));g.setIndex(I);smes.gL=g;smes.gV=smes.q.geometry}

let rtL,rtV;
function slozSvetlo(){
  const nej=h=>{let q=null,m=99;HODIN.forEach((x,i)=>{if(svetla[i]&&abs(x-h)<m){m=abs(x-h);q=i}});return q};
  const h=min(18.2,max(7.5,den.mesic?15.4:hodina));let i=HODIN.findIndex(x=>x>=h);i=max(1,i);let a=i-1,b=i,t=(h-HODIN[a])/(HODIN[b]-HODIN[a]);if(!svetla[a]||!svetla[b]){a=b=nej(h);t=0}
  const u=smes.m.uniforms,A=svetla[a],B=svetla[b],N=svetla.nebe,I=den.I*.85;                            // 0,85: stromy, které v pečení nejsou
  if(!smes.gL)plochyL();const me=smes.gL.attributes.mer;for(let i=0;i<META.pole.length;i++)for(let q=0;q<4;q++)me.setXYZ(i*4+q,META.nebe.m[i],META[a].m[i],META[b].m[i]);me.needsUpdate=true;
  const kr=(k,cil)=>{const L=k==='l';smes.q.geometry=L?smes.gL:smes.gV;smes.q.material=L?smes.mL:smes.m;const mr=L?()=>1:i=>META[i].mv;u.n.value=N[k];u.a.value=A[k];u.b.value=B[k];u.cn.value.setRGB(...den.n).multiplyScalar(mr('nebe'));u.ca.value.setRGB(...den.c).multiplyScalar(I*(1-t)*mr(a));u.cb.value.setRGB(...den.c).multiplyScalar(I*t*mr(b));r.setRenderTarget(cil);r.render(smes.sc,smes.cam)};
  kr('l',rtL);kr('v',rtV);r.setRenderTarget(null);
  const pr=k=>[0,1,2].map(c=>META.nebe[k][c]*den.n[c]+I*den.c[c]*lerp(META[a][k][c],META[b][k][c],t));
  const ha=pr('hala'),va=pr('vana');spolecne.sondaJas.value=(ha[0]+ha[1]+ha[2])/3;spolecne.uVoda.value.setRGB(...va);zmenaSvetla=false;sondaZa=.12;
}

// ---------- stavba scény ----------
const vse=[], hala=new Set();let mesto=null,mestoData=null,post,sonda,sondaKam,voda,zrc,zrcKam,prachB,H,D,oblohaM;
const geo=(P,N)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',N);return g};
const f3=(jm)=>{const q=D.pole(jm+'.p');if(q instanceof Float32Array)return q;const n=q.length/4,P=new Float32Array(n*3);for(let i=0;i<n;i++){P[i*3]=q[i*4]*48/65535-12;P[i*3+1]=q[i*4+1]*48/65535-8;P[i*3+2]=q[i*4+2]*48/65535-16}return P};
const nor=jm=>new T.BufferAttribute(D.pole(jm+'.n'),4,true);
const std=(o,u)=>uprav(new T.MeshStandardMaterial({color:0xffffff,roughness:.8,...o}),u,Q);
function pridej(m,{stin=true}={}){m.castShadow=stin;m.receiveShadow=true;svet.add(m);vse.push(m);return m}
// tělesa rozdělit podle místností, ať jde vynechat, co není vidět
const mistnostX=(x,z)=>x<8.16?0:x<12.12?1:z>0?2:3;
function rozdel(P,I){const s=[[],[],[],[]];for(let i=0;i<I.length;i+=3){const a=I[i]*3;s[mistnostX(P[a],P[a+2])].push(I[i],I[i+1],I[i+2])}return s}
function hloubkovy(map,kyv,list,ob=T.DoubleSide){const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map,alphaTest:map?.5:0,side:ob});if(kyv){m.defines={...(list?{LIST:1}:{})};m.onBeforeCompile=s=>{s.uniforms.uCas=spolecne.uCas;s.vertexShader='uniform float uCas;\n'+s.vertexShader.replace('#include <project_vertex>',(list?'vec3 objectNormal=normal;':'')+KYV[kyv]+'\n#include <project_vertex>')};m.customProgramCacheKey=()=>'h'+kyv+list}return m}

let mapy=null;const svetVzorky=[];
function matTelesa(jm,dal={}){ // barvy jsou uložené ×200
  const m=std({vertexColors:true,side:['tisk','listi','latka','sut'].includes(jm)?T.DoubleSide:T.FrontSide},{teleso:true,kyv:jm==='latka'?'latka':null,propust:jm==='latka'?.45:jm==='listi'?.35:jm==='tisk'?.12:0,uni:{jm,...mapy,...dal,telo:'vec4 vC=vec4(clamp(vBarva*1.275,0.,1.3),1.);'+(dal.telo||TELA[jm]).replaceAll('vColor','vC'),pars:'varying vec3 vBarva;'+(dal.pars||'')}});
  const puv=m.onBeforeCompile;m.onBeforeCompile=sh=>{puv(sh);sh.vertexShader='varying vec3 vBarva;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvBarva=color.rgb;')};m.shadowSide=T.DoubleSide;return m}
// nejbližší zapečený vzorek světla; spodní strany ploch mají přirážku, ať věc na stole nevezme tmu zpod desky
function vzorek(p){let q=0,m=1e9;for(const {P,N,s} of svetVzorky)for(let i=0,j=0;i<P.length;i+=3,j++){const a=P[i]-p.x,b=P[i+1]-p.y,c=P[i+2]-p.z,d=a*a+b*b+c*c+(N[j*4+1]<-40?.4:0);if(d<m){m=d;q=s[j]}}return q}
function postav(tx){
  H=D.h;
  Object.assign(spolecne.sum1,{value:tx.sum1});spolecne.sum2.value=tx.sum2;spolecne.hladina.value=H.hladina;
  const o={type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false};rtL=new T.WebGLRenderTarget(...H.lm,{...o,minFilter:T.LinearFilter,magFilter:T.LinearFilter});rtV=new T.WebGLRenderTarget(512,Math.ceil(H.nl/512),{...o,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  spolecne.svetloL.value=rtL.texture;spolecne.svetloV.value=rtV.texture;
  mapy={mapaA:{value:tx.atlas},mapaR:{value:tx.rez},mapaL:{value:tx.listi}};
  const okoli=(k)=>`(mix(zemLom,okoli,.5+.5*inverseTransformDirection(normal,viewMatrix).y)*${k})`;
  for(const [jm,druh] of H.skupiny){
    if(druh==='arch'){
      const P=f3(jm),I=D.pole(jm+'.i'),l=new T.BufferAttribute(D.pole(jm+'.l'),2,true);
      const m=std({},{druh:jm,uni:jm==='mozaika'?{mapaM:{value:tx.mozaika}}:{}});m.shadowSide=T.DoubleSide;
      const g=geo(P,nor(jm));g.setAttribute('l',l);g.setIndex(new T.BufferAttribute(I,1));const q=pridej(new T.Mesh(g,m));if(!['prkna','chodba','beton'].includes(jm))hala.add(q);q.name=jm;
    }else if(druh==='teleso'){
      const P=f3(jm),N=nor(jm),I=D.pole(jm+'.i'),u=new T.BufferAttribute(D.pole(jm+'.u'),2),c=new T.BufferAttribute(D.pole(jm+'.c'),4,true),s=new T.BufferAttribute(new Float32Array(D.pole(jm+'.s')),1);
      const m=matTelesa(jm);if(jm!=='latka')svetVzorky.push({P,N:D.pole(jm+'.n'),s:D.pole(jm+'.s')});
      rozdel(P,I).forEach((ix,k)=>{if(!ix.length)return;const g=geo(P,N);g.setAttribute('uv',u);g.setAttribute('color',new T.BufferAttribute(c.array,4,true));g.attributes.color.itemSize=4;g.setAttribute('s',s);g.setIndex(ix);
        const b=new T.Box3(),v=new T.Vector3();for(const i of ix)b.expandByPoint(v.fromArray(P,i*3));g.boundingBox=b;g.boundingSphere=b.getBoundingSphere(new T.Sphere());
        const q=pridej(new T.Mesh(g,m),{stin:jm!=='listi'});q.name=jm+k;poMist[k].push(q);if(jm==='latka')q.customDepthMaterial=hloubkovy(null,'latka',false);if(k===0)hala.add(q)});
    }else if(druh==='sklo'){
      const g=geo(f3(jm),nor(jm));g.setAttribute('uv',new T.BufferAttribute(D.pole(jm+'.u'),2));g.setIndex(new T.BufferAttribute(D.pole(jm+'.i'),1));
      const m=std({transparent:true,depthWrite:false,side:T.DoubleSide,roughness:.12},{venku:'(okoli*.5)',propust:.55,uni:{jm:'sklo',telo:`vec4 n=S1(vUvK*.7);float sp=smoothstep(.3,.95,n.g*.7+S2(vUvK*vec2(.8,.35)).g*.45);diffuseColor=vec4(vec3(.50,.50,.42),.10+.62*sp);gHrub=.18+.7*sp;`}});
      const q=pridej(new T.Mesh(g,m),{stin:false});q.renderOrder=5;hala.add(q);
    }
  }
  // stromy: do haly prorostlý stromek natrvalo, ostatní druhy si bere město (mesto/porost.js)
  const M=new T.Matrix4(),E=new T.Euler(),Qq=new T.Quaternion(),v3=(...a)=>new T.Vector3(...a),druhy=[];
  const vHale=[M.compose(v3(7,.0,7.35),Qq.setFromEuler(E.set(.05,1,.06)),v3(1,1,1)).clone(),M.compose(v3(6.35,0,7.9),Qq.setFromEuler(E.set(-.04,3,-.1)),v3(.55,.55,.55)).clone()];
  for(let k=0;k<5;k++){const o={g:{},plne:{},v:0,r:0};for(const c of ['kmen','vetev','koruna']){const jm=`strom${k}.${c}`;if(!D.ma(jm+'.p'))continue;
    const g=geo(f3(jm),nor(jm));g.setAttribute('uv',new T.BufferAttribute(D.pole(jm+'.u'),2));{const c4=D.pole(jm+'.c');for(let i=3;i<c4.length;i+=4)c4[i]=255;g.setAttribute('color',new T.BufferAttribute(c4,4,true))}g.setIndex(new T.BufferAttribute(D.pole(jm+'.i'),1));
    const list=c==='koruna',m=std({vertexColors:true,map:c==='kmen'?tx.kura:list?tx.koruna:null,alphaTest:list?.45:0,side:list?T.DoubleSide:T.FrontSide,roughness:.85},{kyv:'strom',venku:okoli(k===4?'.13':list?'.8':'.7'),propust:list?.75:0,uni:{jm:c+(k===4)}});
    if(list)m.defines.LIST=1;const h=hloubkovy(list?tx.koruna:null,'strom',list),P=g.attributes.position;for(let i=0;i<P.count;i++){o.v=max(o.v,P.getY(i));o.r=max(o.r,hypot(P.getX(i),P.getZ(i)))}
    if(k===4){const q=pridej(new T.InstancedMesh(g,m,2));vHale.forEach((w,i)=>q.setMatrixAt(i,w));q.computeBoundingSphere();q.customDepthMaterial=h;q.name='strom.'+c;hala.add(q)}else{o.g[c]=g;o.plne[c]={g,m,h,jm:c}}}
    if(k<4)druhy.push(o)}
  // tráva pod dírou a v parapetech
  {const g=new T.BufferGeometry(),P=[],N=[],U=[],I=[];for(let k=0;k<3;k++){const a=k*PI/3,x=cos(a)*.5,z=sin(a)*.5;P.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z);for(let i=0;i<4;i++)N.push(0,1,0);U.push(0,.99,1,.99,1,.05,0,.05);I.push(...[0,1,2,0,2,3].map(i=>i+k*4))}
   g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);
   const vn=H.trava.map(([x,y,z,ry,s])=>M.compose(v3(x,y-.01,z),Qq.setFromEuler(E.set(0,ry,0)),v3(s*1.2,s,s*1.2)).clone());
   {const q=pridej(new T.InstancedMesh(g,std({map:tx.trava,alphaTest:.4,side:T.DoubleSide,color:0xb9b48a},{kyv:'trava',venku:okoli('.22'),propust:.4,uni:{jm:'tr'}}),vn.length));vn.forEach((m,i)=>q.setMatrixAt(i,m));q.computeBoundingSphere();q.customDepthMaterial=hloubkovy(tx.trava,'trava',false);hala.add(q)}}
  mesto=vytvorMesto({r,svet,Q,tx,stromy:druhy,std,hloubkovy,okoli},mestoData);
  // obloha
  oblohaM=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{...obl,sum1:spolecne.sum1},vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader:`varying vec3 d;uniform vec3 sl,sj,zen,hor,mesic;uniform float noc,cas;uniform sampler2D sum1;float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.),c=dot(v,sl);vec3 b=mix(hor,zen,pow(smoothstep(0.,.75,y),.55));b=mix(b,hor*mix(vec3(1.),sj/max(1e-3,max(sj.r,max(sj.g,sj.b))),.5)*1.25,exp(-y*7.)*(.35+.4*max(0.,c)));
      b+=sj*(.045*pow(max(c,0.),9.)+.16*pow(max(c,0.),120.)+42.*smoothstep(.99988,.99996,c));
      if(v.y>.02){vec2 q=v.xz/(v.y+.16);float n=texture2D(sum1,q*.045+cas*.00035).g*.6+texture2D(sum1,q*.15-cas*.0005).g*.27+texture2D(sum1,q*.5).g*.13,m=smoothstep(.50,.70,n)*smoothstep(.02,.22,v.y);float st=smoothstep(.72,.5,n);
        vec3 ob=hor*.75+zen*.35+sj*(.028+.10*pow(max(0.,c),6.))*(.35+.65*st);b=mix(b,ob,m*.82);
        if(noc>0.){vec3 g=floor(v*210.);float s=h3(g);b+=vec3(.9,.95,1.1)*step(.9975,s)*noc*(1.-m)*.05*fract(s*913.)*smoothstep(.1,.4,v.y);}}
      float me=dot(v,mesic);b+=noc*(vec3(.75,.85,1.)*(.9*smoothstep(.99990,.99994,me)*(.7+.5*texture2D(sum1,v.xy*9.).g)+.012*pow(max(me,0.),300.)));
      if(v.y<0.)b=mix(b,hor*.6,smoothstep(0.,-.1,v.y));gl_FragColor=vec4(b,1.);}`});
  const ob=new T.Mesh(new T.SphereGeometry(1,32,20),oblohaM);ob.frustumCulled=false;ob.renderOrder=4;svet.add(ob);hala.add(ob);
  // plovoucí listí
  {const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,.12,-1,1,.05,-1,1,.12,1,-1,.03,1],3));g.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,.31,0,.31,.31,0,.31],2));g.setAttribute('b',new T.InstancedBufferAttribute(new Float32Array(H.plov.map(p=>p[4])),1));g.setIndex([0,2,1,0,3,2]);
   const m=std({side:T.DoubleSide,color:0xd8c8a8},{venku:'uVodaV',uni:{jm:'plov',telo:TELA.listi.replaceAll('vColor','vec4(.8)'),pars:'uniform vec3 uVodaV;',uVodaV:spolecne.uVoda,...mapy}});const pv=m.onBeforeCompile;m.onBeforeCompile=s=>{pv(s);s.uniforms.uCas=spolecne.uCas;s.vertexShader='attribute float b;uniform float uCas;\n'+s.vertexShader.replace('vUvK=uv;','vUvK=uv+vec2(mod(b,3.),floor(b/3.))/3.+.01;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y+=.14*sin(uCas*.8+b*3.+float(gl_InstanceID));')};
   const q=plov=pridej(new T.InstancedMesh(g,m,H.plov.length),{stin:false});plovNaHladinu();q.computeBoundingSphere();q.name='plov'}
  for(const m of vse)if(!m.renderOrder)m.renderOrder=/^(dlazba|bazen|zed|strop|prkna|beton|chodba|mozaika)$/.test(m.name)?0:1;
  postavVodu();postavPrach();
}

// ---------- voda ----------
const kruhy=Array.from({length:12},()=>new T.Vector4(0,0,-99,0));let kruh=0;
let plov=null,sucho=false;
function plovNaHladinu(){const M=new T.Matrix4(),E=new T.Euler(),Q0=new T.Quaternion(),a=new T.Vector3(),b=new T.Vector3();H.plov.forEach(([x,z,ry,s],i)=>plov.setMatrixAt(i,M.compose(a.set(x,max(H.hladina+.004,vyska(x,z)+.012),z),Q0.setFromEuler(E.set(0,ry,0)),b.set(s,s*.4,s))));plov.instanceMatrix.needsUpdate=true}
function hladina(y){H.hladina=y;spolecne.hladina.value=y;sucho=y<=H.vana[1]+.005;voda.geometry.dispose();voda.geometry=geoVody();if(sucho)svet.remove(voda);else if(!voda.parent)svet.add(voda);plovNaHladinu()}
function geoVody(){const [ME,HL,Z0,Z1]=H.vana,zb=max(Z1,Z0+(H.hladina-ME)/(HL-ME)*(Z1-Z0)),g=new T.PlaneGeometry(10.04,zb+9.04,1,1);g.rotateX(-PI/2);g.translate(0,H.hladina,(zb-9.04)/2);return g}
const cvak=(x,z,s)=>{if(!sucho)kruhy[kruh++%12].set(x,z,spolecne.uCas.value,s)};
function postavVodu(){
  const [ME,HL,Z0,Z1]=H.vana;
  voda=new T.Mesh(geoVody(),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{zr:{value:null},pm:{value:new T.Matrix4},kr:{value:kruhy},cas:spolecne.uCas,barva:spolecne.uVoda,maZr:{value:0},sonda:spolecne.sonda,sP:spolecne.sondaPoz,sum1:spolecne.sum1,van:{value:new T.Vector4(ME,HL,Z0,Z1)},
      sl:{value:slunce.position},fp:{value:bat.position},fd:{value:new T.Vector3},fj:{value:new T.Color}},
    vertexShader:'varying vec3 p;varying vec4 q;uniform mat4 pm;void main(){p=(modelMatrix*vec4(position,1.)).xyz;q=pm*vec4(p,1.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:`varying vec3 p;varying vec4 q;uniform sampler2D zr,sum1;uniform samplerCube sonda;uniform vec4 kr[12],van;uniform float cas,maZr;uniform vec3 barva,sP,fp,fd,fj;
      void main(){vec2 g=vec2(0.);for(int i=0;i<12;i++){float t=cas-kr[i].z;if(t<0.||t>4.5)continue;vec2 d=p.xz-kr[i].xy;float l=length(d)+1e-4,x=l-t*.42;g+=d/l*cos(x*62.)*exp(-x*x*120.)*exp(-t*1.1)*kr[i].w/(1.+l*2.);}
      g+=(vec2(texture2D(sum1,p.xz*.31+cas*.006).g,texture2D(sum1,p.xz*.29-cas*.005+.4).g)-.5)*.03;
      vec3 n=normalize(vec3(-g.x,1.,-g.y)),v=normalize(cameraPosition-p);float F=.02+.98*pow(1.-max(0.,dot(n,v)),5.);
      vec3 R=reflect(-v,n),o;if(maZr>.5)o=texture2D(zr,q.xy/q.w+g*vec2(.35,.35)).rgb;else{vec3 a=(vec3(8.,8.,12.)-p)/R,b=(vec3(-8.,-3.,-12.)-p)/R,m=max(a,b);o=textureLod(sonda,p+R*min(m.x,min(m.y,m.z))-sP,1.).rgb;}
      float dno=mix(van.x,van.y,clamp((van.z-p.z)/(van.z-van.w),0.,1.)),h=max(0.,p.y-dno),a=1.-exp(-h*5.2/max(.25,v.y));
      vec3 w=p-fp;float l=length(w);vec3 kal=(barva*3.1416+fj*.35*smoothstep(.93,.985,dot(w/l,fd))/(1.+l*l))*vec3(.026,.034,.014);
      float blan=smoothstep(.55,.72,texture2D(sum1,p.xz*.17+cas*.0011).g)*.35;kal+=barva*vec3(.10,.095,.06)*blan;a=mix(a,1.,blan*.6);
      float A=F+(1.-F)*a;gl_FragColor=vec4((o*F*(1.-blan*.6)+kal*(1.-F)*a)/max(A,.001),A);}`}));
  voda.renderOrder=2;svet.add(voda);
  zrc=K.zrc?new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:Q>2?2:0}):null;zrcKam=new T.PerspectiveCamera();
}
const drobne=()=>{const p=mesto.porost,l=[p.trava,p.kere,...mesto.ko.children.filter(m=>/^(balkony|vchody|kusy)$/.test(m.name))].filter(m=>m.visible);for(const m of l)m.visible=false;return l};
function zrcadlo(){
  voda.material.uniforms.maZr.value=0;if(!zrc||sucho||venku||!vidi(kam.position,0))return;const fr=zrcadlo.f||(zrcadlo.f=new T.Frustum());kam.updateMatrixWorld();fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(kam.projectionMatrix,kam.matrixWorldInverse));if(!fr.intersectsObject(voda))return;
  const v=H.hladina;zrcKam.fov=kam.fov;zrcKam.aspect=kam.aspect;zrcKam.near=kam.near;zrcKam.far=kam.far;zrcKam.updateProjectionMatrix();
  const p=kam.position,t=new T.Vector3(0,0,-1).applyQuaternion(kam.quaternion),u=new T.Vector3(0,1,0).applyQuaternion(kam.quaternion);
  zrcKam.position.set(p.x,2*v-p.y,p.z);zrcKam.up.set(u.x,-u.y,u.z);zrcKam.lookAt(p.x+t.x,2*v-p.y-t.y,p.z+t.z);zrcKam.updateMatrixWorld();zrcKam.matrixWorldInverse.copy(zrcKam.matrixWorld).invert();
  // šikmá přední rovina: nic pod hladinou se do odrazu nedostane
  const rov=new T.Plane(new T.Vector3(0,1,0),-v+.035).applyMatrix4(zrcKam.matrixWorldInverse),c=new T.Vector4(rov.normal.x,rov.normal.y,rov.normal.z,rov.constant),P=zrcKam.projectionMatrix,e=P.elements,q=new T.Vector4((Math.sign(c.x)+e[8])/e[0],(Math.sign(c.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
  c.multiplyScalar(2/c.dot(q));const pm=P.clone();e[2]=c.x;e[6]=c.y;e[10]=c.z+1;e[14]=c.w;zrcKam.projectionMatrixInverse.copy(P).invert();
  voda.material.uniforms.pm.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(pm).multiply(zrcKam.matrixWorldInverse);
  const skr=vse.filter(m=>m.visible&&(/^(listi|kov[123]|drevo[123]|tisk[123]|guma[123]|latka|sut)/.test(m.name)||m.name==='trava'||Q<2&&/^strom\.(vetev|kmen)/.test(m.name)));const dr=drobne(false);for(const m of skr)m.visible=false;voda.visible=false;prachB.visible=false;r.setRenderTarget(zrc);r.clear();r.render(svet,zrcKam);for(const m of skr)m.visible=true;for(const m of dr)m.visible=true;voda.visible=prachB.visible=true;voda.material.uniforms.zr.value=zrc.texture;voda.material.uniforms.maZr.value=1;
}

// ---------- prach ve světle ----------
function postavPrach(){
  const n=K.prach,P=new Float32Array(n*3),S=new Float32Array(n);for(let i=0;i<n;i++){P[i*3]=Math.random();P[i*3+1]=Math.random();P[i*3+2]=Math.random();S[i]=Math.random()}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('s',new T.BufferAttribute(S,1));
  prachB=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{cas:spolecne.uCas,stin:{value:null},ms:{value:new T.Matrix4},sl:{value:new T.Vector3},sj:{value:new T.Color},fp:{value:bat.position},fd:{value:new T.Vector3},fj:{value:new T.Color},px:{value:1}},
    vertexShader:`#include <packing>
      attribute float s;uniform float cas,px;uniform sampler2D stin;uniform mat4 ms;uniform vec3 sl,sj,fp,fd,fj;varying vec3 c;
      void main(){vec3 R=vec3(9.,5.,9.),q=position*R+vec3(sin(cas*.11+s*40.),.0,cos(cas*.09+s*70.))*.5+vec3(cas*.03,-cas*.012*(.4+s),cas*.018);q=cameraPosition+mod(q-cameraPosition,R)-R*.5;
        vec4 h=ms*vec4(q,1.);vec2 e=h.xy/h.w;float v=step(h.z/h.w-.0006,unpackRGBAToDepth(textureLod(stin,e,0.)));if(q.x<-8.2||q.x>20.2||abs(q.z)>12.)v=0.;
        vec3 d=normalize(q-cameraPosition);float f=.25+1.6*pow(max(0.,dot(d,sl)),4.);vec3 w=q-fp;float l=length(w);c=sj*v*f*.030+fj*smoothstep(.93,.985,dot(w/l,fd))*.02/(1.+l*l);
        vec4 m=viewMatrix*vec4(q,1.);float D=-m.z;c*=smoothstep(.15,.5,D)*smoothstep(5.,2.5,D)*(.4+s);gl_Position=projectionMatrix*m;float z=px*(.0032+.0035*s)/max(.1,D);gl_PointSize=clamp(z,1.2,9.);c*=min(1.,z*z/1.4);if(c.r+c.g<1e-5)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader:'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c*smoothstep(.5,.1,d),1.);}'}));
  prachB.frustumCulled=false;prachB.renderOrder=8;svet.add(prachB);
}

// ---------- pohyb ----------
const kl=new Set(), poz=new T.Vector3(4.4,0,10.6), rych=new T.Vector3();let uhel=.53,sklon=-.10,cilU=.53,cilS=-.10,vyskaOci=1.66,kym=0,delkaKroku=0,sviti=false,vez=false,drep=false,hraje=false,ovl=null,rozh=null,dx=0,dz=0,prohl=null,mistnost='';
let venku=false,strecha=null;         // strecha = {P,D,y,jmeno}
const vSkole=(x,z)=>x>SKOLA[0]&&x<SKOLA[1]&&z>SKOLA[2]&&z<SKOLA[3];
function vyska(x,z){
  if(strecha)return strecha.y;if(!vSkole(x,z)&&mesto)return mesto.vyska(x,z);if(vez)return 3;const [ME,HL,Z0,Z1]=H.vana;if(abs(x)>=5||abs(z)>=9)return 0;
  if(abs(x)<1.2&&z>6.6)return ME*(9-z)/2.4;return z>=Z0?ME:z<=Z1?HL:ME+(HL-ME)*(Z0-z)/(Z0-Z1)}
function volno(x,z){
  if(vez)return abs(x)<.36&&z>-11.05&&z<-7.35;
  const v=vyska(poz.x,poz.z),n=vyska(x,z);if(abs(n-v)>.24)return false;
  for(const [a,b] of [[.24,0],[-.24,0],[0,.24],[0,-.24]])if(vyska(x+a,z+b)-n>.42)return false;
  return !H.prekazky.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d)}
const MISTA={hala:[4.4,10.6,.53,-.10],bazen:[1.6,1.2,-.28,.06],voda:[-3.6,-2.6,-.62,.02],dira:[5.9,2.9,-2.98,.18],vez:[0,-8.6,PI,-.26],chodba:[10.1,8.4,.02,-.04],t101:[13.0,5.7,-2.35,-.10],t102:[13.1,-5.3,-1.05,-.20],klavir:[10.2,-9.6,.75,-.18]};
function naMisto(j){prohl=null;strecha=null;if(MISTA_MESTA[j]){naMistoVen(j);return}const [x,z,u,s]=MISTA[j];vez=j==='vez';poz.set(x,0,z);poz.y=vyska(x,z);uhel=cilU=u;sklon=cilS=s;rych.set(0,0,0);post?.hned()}
const stisk=(...a)=>Number(a.some(k=>kl.has(k)));
function povrchPod(){const x=poz.x,z=poz.z;if(strecha)return 'beton';if(!vSkole(x,z))return mesto.povrch(x,z);if(vez)return 'beton';if(x<8.2)return !sucho&&poz.y<H.hladina-.01?'voda':'beton';return x<12?'beton':'drevo'}
const CESTA_P=[[4.4,10.6,1.66,-.5,2.2,-4,15.6],[1.8,10.2,1.66,-3,1.2,-3,15.8],[0,7.2,.8,-.5,-.6,-4,16],[.3,3.4,.45,-3,.2,-6,16.2],[2.2,-1.2,-.2,-2,-1.6,-8,16.6],[-1.2,-2.2,-.5,2,1,-9,17],[2.6,2.5,.4,6.8,3,6.5,14.2],[0,7.4,.9,7,2.4,6.4,13.6],[2.4,10.3,1.66,7,1.6,5,13.2],[5.7,3.6,1.7,6.8,1,7.4,12.9],[6.3,.2,1.66,10,1.5,0,13],[9.9,.2,1.66,10,1.3,8,12],[9.9,3.8,1.62,11.9,1.4,6.2,10.8],[11.2,6,1.62,17,1.1,7.5,9.4],[13,6,1.62,18.5,1.2,3.5,8.8],[11.2,6,1.62,10,1.4,0,8.6],[9.9,.2,1.62,10.3,1.2,-8,8.8],[10.2,-5.8,1.6,14,1,-6,9.2],[12.9,-5.9,1.6,17.4,.2,-7.3,9.6]];
function prohlidka(dt){
  prohl.t+=dt*.19;const n=CESTA_P.length,i=min(n-1,prohl.t|0),f=min(1,prohl.t-i);if(prohl.t>=n-1){prohl=null;return}
  const b=k=>CESTA_P[max(0,min(n-1,k))],cr=k=>{const a=b(i-1)[k],p=b(i)[k],q=b(i+1)[k],d=b(i+2)[k];return .5*(2*p+(q-a)*f+(2*a-5*p+4*q-d)*f*f+(3*p-a-3*q+d)*f*f*f)};
  poz.set(cr(0),0,cr(1));poz.y=vyska(poz.x,poz.z);kam.position.set(cr(0),cr(2),cr(1));const c=new T.Vector3(cr(3),cr(4),cr(5));kam.up.set(0,1,0);kam.lookAt(c);const e=new T.Euler().setFromQuaternion(kam.quaternion,'YXZ');uhel=cilU=e.y;sklon=cilS=e.x;const h=cr(6);if(abs(h-hodina)>.012)nastavCas(h);return true}
function krokVen(x,z){
  if(strecha){const ok=(a,b)=>naStrese(strecha,a,b,.4);if(ok(x,poz.z))poz.x=x;if(ok(poz.x,z))poz.z=z;return}
  const a=poz.x,b=poz.z;poz.x=x;poz.z=z;mesto.vytlac(poz);if(!mesto.smiVen(poz.x,poz.z)){poz.x=a;poz.z=b;hra.ui.hlaska(mesto.vodaV(x,z)<0?'Do vody ne. Bůhví, co leží na dně.':'Dál už jsou jen lesy zóny. Vrať se do města.',3)}
  else if(vSkole(poz.x,poz.z)&&!vSkole(a,b)&&!(poz.x>10&&poz.x<11.6&&poz.z<-11.8)){poz.x=a;poz.z=b}}
function krok(dt){
  const zmenaM=()=>{const m=strecha||!vSkole(poz.x,poz.z)?jmenoMista():vez?'Skokanská věž':poz.x<8.1?(poz.y<-1?'Dno bazénu':'Plavecká hala'):poz.x<12.1?'Chodba':poz.z>0?'Třída 101':'Třída 102';if(m!==mistnost){mistnost=m;$('#mistnost').textContent=m}};
  if(prohl&&prohlidka(dt)){zmenaM();$('#akce').hidden=true;return}
  ovladac(dt);const stoji=hra.blokuje();if(stoji&&document.pointerLockElement)document.exitPointerLock();
  const a=stoji?0:dx+pad.x+stisk('KeyD','ArrowRight')-stisk('KeyA','ArrowLeft'),b=stoji?0:dz+pad.y+stisk('KeyS','ArrowDown')-stisk('KeyW','ArrowUp'),d=max(1,hypot(a,b)),be=stisk('ShiftLeft','ShiftRight')||pad.beh,ma=(drep?1.1:be?(venku?6.2:4.6):venku?2.7:2.35)*(povrchPod()==='voda'?.6:1);
  const cx=(a*cos(uhel)+b*sin(uhel))/d*ma,cz=(b*cos(uhel)-a*sin(uhel))/d*ma,t=1-exp(-dt*(a||b?9:12));rych.x+=(cx-rych.x)*t;rych.z+=(cz-rych.z)*t;
  const x0=poz.x,z0=poz.z,N=Math.ceil(hypot(rych.x,rych.z)*dt/.1)||1;for(let i=0;i<N;i++){const x=poz.x+rych.x*dt/N,z=poz.z+rych.z*dt/N;if(strecha||!vSkole(poz.x,poz.z)){krokVen(x,z);continue}if(volno(x,poz.z))poz.x=x;else rych.x*=.3;if(volno(poz.x,z))poz.z=z;else rych.z*=.3}
  const v=hypot(poz.x-x0,poz.z-z0);delkaKroku+=v;kym+=v;const cy=vyska(poz.x,poz.z);poz.y+=(cy-poz.y)*(1-exp(-dt*14));
  if(delkaKroku>(be?1.05:.74)){delkaKroku=0;const p=povrchPod();zvuk.krok(p,be);if(p==='voda')cvak(poz.x,poz.z,1.3)}
  const g=nast.hladce===false?1:1-exp(-dt*22);uhel+=(cilU-uhel)*g;sklon+=(cilS-sklon)*g;vyskaOci+=((drep?.95:1.66)-vyskaOci)*(1-exp(-dt*9));
  const sila=min(1,hypot(rych.x,rych.z)/2.4)*(nast.klid?0:1);kam.position.set(poz.x+cos(uhel)*sin(kym*4.25)*.012*sila,poz.y+vyskaOci+abs(sin(kym*4.25))*.028*sila-.014*sila,poz.z-sin(uhel)*sin(kym*4.25)*.012*sila);kam.rotation.set(sklon,uhel,-sin(kym*4.25)*.0022*sila);
  zmenaM();const uV=!vez&&abs(poz.x)<1.3&&poz.z<-8.9&&poz.z>-12&&poz.y>-.1||(!vez&&abs(poz.x)<1.35&&poz.z<-9.2&&poz.y>-.1);const po=hra.popisek()||(!stoji&&(vez||uV||strecha)?strecha?'Sejít dolů':vez?'Slézt dolů':'Vylézt na věž':null);$('#akce').hidden=!po;if(po&&po!==popis)$('#akce span').textContent=popis=po;
  hra.krok(dt,{drzi:kl.has('KeyE')||drziAkci||pad.akce,sviti,uroven:uroven(),rychlost:hypot(rych.x,rych.z)})}
let popis='',drziAkci=false;
function akce(){if($('#akce').hidden||hra.akce())return;if(strecha){dolu();return}if(vez){vez=false;poz.set(1.05,0,-10.6);if(!volnoBod(1.05,-10.6))poz.set(2.7,0,-10.6)}else{vez=true;poz.set(0,3,-10.6);cilU=PI;cilS=-.25}rych.set(0,0,0);zvuk.krok('beton')}
// ---------- město ----------
const OHNISKA_VEN=[[338,135,6,3.5],[413,88,3.5,3],[-522.8,405,60,2.2],[889,633,4.5,3],[467,-182,1.6,5],[-500,60,2.2,7]];
let jmPred=null;
function jmenoMista(){if(strecha)return Object.values(MISTA_MESTA).find(o=>o.strecha===strecha.jmeno)?.nazev||'Střecha';if(!jmPred||hypot(poz.x-jmPred[0],poz.z-jmPred[1])>4)jmPred=[poz.x,poz.z,nazevMista(mesto.data,poz.x,poz.z)];return jmPred[2]}
const naStrese=(s,x,z,o)=>[[o,0],[-o,0],[0,o],[0,-o]].every(([e,f])=>mesto.uvnitr(s.P,x+e,z+f)&&![...s.D,...s.N].some(d=>mesto.uvnitr(d,x+e,z+f))&&!s.vys.some(q=>mesto.uvnitr(q.P,x+e,z+f)));
const plocha=P=>abs(P.reduce((a,p,i)=>{const q=P[(i+1)%P.length];return a+p[0]*q[1]-q[0]*p[1]},0)/2);
const kElektrarne=()=>{const e=mesto.znacne.elektrarna;return Math.atan2(poz.x-e[0],poz.z-e[1])};
function postavSe(k){ // jediné místo, kudy se mění stanoviště: škola, město i střecha
  prohl=null;vez=!!k.vez;strecha=null;poz.set(k.x,0,k.z);
  if(k.strecha){const l=mesto.strechy.filter(s=>s.jmeno===k.strecha).sort((a,b)=>plocha(b.P)-plocha(a.P))[0];if(l){l.vys=mesto.strechy.filter(q=>q!==l&&q.y>l.y+.5&&hypot(q.cx-l.cx,q.cz-l.cz)<60);strecha=l;
    if(k.x==null||!naStrese(l,k.x,k.z,.4)){const e=mesto.znacne.elektrarna;let m=1e9;const xs=l.P.map(p=>p[0]),zs=l.P.map(p=>p[1]);for(let x=min(...xs);x<max(...xs);x+=.7)for(let z=min(...zs);z<max(...zs);z+=.7){const d=hypot(x-e[0],z-e[1]);if(d<m&&naStrese(l,x,z,1)){m=d;poz.set(x,0,z)}}}}}
  poz.y=vyska(poz.x,poz.z);uhel=cilU=k.u??kElektrarne();sklon=cilS=k.s??-.04;rych.set(0,0,0);kl.clear();post?.hned()}
function naMistoVen(j){const o=MISTA_MESTA[j];postavSe(o.strecha?{strecha:o.strecha}:stanoviste(j))}
function dolu(){const j=strecha.jmeno;postavSe(stanoviste(MISTA_MESTA[j]?j:'skola'));zvuk.krok('beton')}
function rok(v){mesto.nastavRok(v);zmacknuto($('#rok86'),!!v);$('#misto small').textContent=v?'PRIPJAŤ 1986':'PRIPJAŤ';stinZnovu=true;post?.hned()}

// Snímek z daného místa (hra): stejný obraz jako na plátně, jen v poměru 3 : 2 a s výškou záběru 50°
const smyckaTed=()=>new Promise(f=>requestAnimationFrame(()=>setTimeout(f,0)));
async function vyfotMisto({k,odsud,rok:rr,h,stary}){
  await smyckaTed();const p0=kam.position.clone(),q0=kam.rotation.clone(),a0=kam.aspect,f0=kam.fov,h0=hodina,r0=mesto.rok,sv0=sviti,str0=strecha;
  sviti=false;if(h!==h0)nastavCas(h);if(rr!==r0)mesto.nastavRok(rr);
  if(k){strecha=null;kam.position.set(k[0],vyska(k[0],k[1])+1.66,k[1]);kam.rotation.set(k[3],k[2],0)}else kam.rotation.set(odsud.s,odsud.u,0);
  kam.aspect=1.5;kam.fov=50;kam.updateProjectionMatrix();stinZnovu=true;post.hned();post.konec.ev.value=rr?1.45:1;for(let i=0;i<7;i++)kresli(.05,cas0+i*.01);
  const c=document.createElement('canvas');c.width=960;c.height=640;const x=c.getContext('2d',{willReadFrequently:!!stary});x.drawImage(canvas,0,0,960,640);if(stary)zestarni(x,960,640);
  sviti=sv0;strecha=str0;if(h!==h0)nastavCas(h0);if(rr!==r0)mesto.nastavRok(r0);kam.position.copy(p0);kam.rotation.copy(q0);kam.aspect=a0;kam.fov=f0;kam.updateProjectionMatrix();stinZnovu=true;post.hned();post.konec.ev.value=r0?1.45:1;kresli(.05,cas0);
  return c.toDataURL('image/jpeg',.86)}
function zestarni(x,w,h){ // vybledlý barevný tisk: slabší modrá, teplé stíny, zrno a tmavší rohy
  const d=x.getImageData(0,0,w,h),D=d.data;for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i+=4){const r=D[i],g=D[i+1],b=D[i+2],l=.3*r+.59*g+.11*b,z=(Math.random()-.5)*13,e=1-.34*(((k/w-.5)**2+(j/h-.5)**2)*2);D[i]=(44+.92*(l+(r-l)*.95)+z)*e;D[i+1]=(35+.89*(l+(g-l)*.95)+z)*e;D[i+2]=(36+.72*(l+(b-l)*.85)+z)*e}x.putImageData(d,0,0)}
const volnoBod=(x,z)=>!H.prekazky.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d);

// baterka se zpožděním za pohledem a odraz jejího světla od první stěny
const smB=new T.Vector3(0,0,-1),pr=new T.Vector3();
function zasah(p,d){let m=30;const osa=(o,s,v)=>{if(abs(s)>1e-4){const t=(v-o)/s;if(t>0&&t<m)m=t}};const h=p.x<8.1;osa(p.x,d.x,d.x>0?(h?8:p.x<12.1?12:20):(h?-8:p.x<12.1?8.3:12.25));osa(p.z,d.z,d.z>0?(p.x>12.1&&p.z<0?0:12):(p.x>12.1&&p.z>0?0:-12));osa(p.y,d.y,d.y>0?(h?8:3.5):h?vyska(max(-7.9,min(7.9,p.x+d.x*3)),p.z+d.z*3):0);return m}
function svetloBaterky(dt,cas){
  kam.updateMatrixWorld();const c=new T.Vector3(0,0,-1).applyQuaternion(kam.quaternion);smB.lerp(c,1-exp(-dt*13)).normalize();const R=new T.Vector3(1,0,0).applyQuaternion(kam.quaternion);
  bat.position.copy(kam.position).addScaledVector(R,.16);bat.position.y-=.17;bat.target.position.copy(kam.position).addScaledVector(smB,9);bat.target.updateMatrixWorld();bat.updateMatrixWorld();
  const na=hra.svetlo(),bl=sviti?na*(1-(na<.9?.35:.05)*(sin(cas*31)*sin(cas*7.3)>(na<.9?.8:.93))):0;bat.intensity=bl*20;const t=zasah(kam.position,smB);pr.copy(kam.position).addScaledVector(smB,max(.3,t-.9));odr.position.lerp(pr,1-exp(-dt*12));odr.intensity=bl*1.5/(1+t*t*.012);bat.shadow.needsUpdate=sviti;
  const fd=bat.target.position.clone().sub(bat.position).normalize(),j=bat.color.clone().multiplyScalar(bat.intensity);for(const u of [post.svetlo,prachB.material.uniforms,voda.material.uniforms]){u.fd.value.copy(fd);u.fj.value.copy(j)}post.svetlo.fp.value.copy(bat.position)}

// ---------- dozimetr ----------
let doz=false,dozH=.3,dozT=0;const OHNISKA=[[6.6,6.8,9.5,1.1],[-7.7,-3,2.6,1.2],[17.4,-7.3,6.2,1.0],[9.5,11,1.8,1.4],[-2,-7,3.4,2.2]];
const uroven=()=>{if(strecha)return .31;if(!vSkole(poz.x,poz.z)){let h=.38;for(const [x,z,s,q] of OHNISKA_VEN)h+=s*exp(-((poz.x-x)**2+(poz.z-z)**2)/(2*q*q));return h}let h=.24;for(const [x,z,s,q] of OHNISKA)h+=s*exp(-((poz.x-x)**2+(poz.z-z)**2)/(2*q*q));return h};
function dozimetr(dt){if(!doz)return;const h=uroven();dozH+=(h*(.93+.14*Math.random())-dozH)*(1-exp(-dt*2.5));if(Math.random()<dt*(1.2+h*5.5))zvuk.dozimetr();if((dozT-=dt)<0){dozT=.35;$('#dozimetr b').textContent=dozH.toFixed(2).replace('.',document.documentElement.lang==='en'?'.':',');$('#dozimetr').classList.toggle('moc',dozH>2.5)}}

// ---------- ovládání ----------
const zvuk=vytvorZvuk();
function otoc(x,y,dotyk){if(hra.blokuje())return;const k=.0026*(1-.6*priblizeni)*(dotyk?nast.dotyk||1:nast.mys||1);cilU-=x*k;cilS=max(-1.5,min(1.5,cilS-y*k*(nast.osaY?-1:1)));if(prohl)prohl=null}
canvas.addEventListener('pointerdown',e=>{zavriNabidky();document.activeElement?.blur?.();if(!hraje||e.button===2)return;canvas.setPointerCapture(e.pointerId);
  if(e.pointerType==='touch'&&e.clientX<innerWidth*.42&&ovl===null){ovl=e.pointerId;const p=$('#packa');p.style.left=e.clientX-55+'px';p.style.top=e.clientY-55+'px';p.style.bottom='auto';prohl=null}
  else if(rozh===null){rozh={id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:performance.now()}}});
canvas.addEventListener('pointermove',e=>{if(document.pointerLockElement===canvas)return;
  if(e.pointerId===ovl){const b=$('#packa').getBoundingClientRect();dx=e.clientX-b.left-55;dz=e.clientY-b.top-55;const d=max(42,hypot(dx,dz));dx/=d;dz/=d;$('#packa i').style.transform=`translate(${dx*38}px,${dz*38}px)`}
  else if(rozh&&e.pointerId===rozh.id){const k=e.pointerType==='touch'?1.9:1.45;otoc((e.clientX-rozh.x)*k,(e.clientY-rozh.y)*k,e.pointerType==='touch');rozh.x=e.clientX;rozh.y=e.clientY}});
const pust=e=>{if(e.pointerId===ovl){ovl=null;dx=dz=0;$('#packa').style.cssText='';$('#packa i').style.cssText=''}if(rozh?.id===e.pointerId){if(e.type==='pointerup'&&e.pointerType==='mouse'&&hypot(e.clientX-rozh.x0,e.clientY-rozh.y0)<4&&performance.now()-rozh.t<350)zamkni();rozh=null}};
for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,pust);
const zamkni=()=>{try{canvas.requestPointerLock?.()?.catch?.(()=>{})}catch{}};
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas&&hypot(e.movementX,e.movementY)<400)otoc(e.movementX,e.movementY)});
addEventListener('blur',()=>{kl.clear();dx=dz=0;mysZoom=false});
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)&&e.code.startsWith('Arrow'))return;
  if(e.code==='Escape'&&document.querySelector('details.nab[open]')){zavriNabidky();return}if(!hraje)return;if(e.code==='Escape'&&hra.ui.otevreno&&!hra.bezi||e.code==='KeyN'&&hra.ui.otevreno==='mapa'){hra.ui.zavri();e.preventDefault();return}if(hra.klavesa(e)){if(/^(Arrow|Escape)/.test(e.code))e.preventDefault();return}
  if(!e.repeat){const f={KeyF:()=>$('#baterka').click(),KeyE:akce,KeyC:()=>{drep=!drep},KeyM:()=>$('#zvuk').click(),KeyG:()=>$('#dozTl').click(),KeyP:foto,KeyN:mapa,KeyH:()=>document.body.classList.toggle('bezUI'),KeyI:()=>dalsiFps()}[e.code];if(f)f()}
  if(/^(Arrow|Key[WASD]$)/.test(e.code)){e.preventDefault();prohl=null}kl.add(e.code)});
addEventListener('keyup',e=>kl.delete(e.code));
const zmacknuto=(b,v)=>b.setAttribute('aria-pressed',String(v));
$('#baterka').onclick=()=>{sviti=!sviti;zmacknuto($('#baterka'),sviti);zvuk.klik()};
$('#zvuk').onclick=()=>{zvuk.prepni(!zvuk.zapnuto);zmacknuto($('#zvuk'),zvuk.zapnuto);uloz({zvuk:zvuk.zapnuto})};
$('#dozTl').onclick=()=>{doz=!doz;zmacknuto($('#dozTl'),doz);$('#dozimetr').hidden=!doz};
$('#akce').onclick=e=>{if(e.detail===0||!drziAkci)akce();$('#akce').blur()};$('#akce').onpointerdown=()=>{if(!$('#akce').hidden){akce();drziAkci=true}};for(const t of ['pointerup','pointercancel','blur'])addEventListener(t,()=>setTimeout(()=>{drziAkci=false}));$('#cas').oninput=e=>{if(prohl)prohl=null;nastavCas(e.target.value/60)};$('#cas').onchange=()=>uloz({hodina});

// ---------- nastavení ----------
const posuv=(id,klic,vych,f,vyp)=>{const e=$(id),o=e.nextElementSibling,z=()=>{o.textContent=vyp(+e.value)};e.value=nast[klic]??vych;z();e.oninput=()=>{uloz({[klic]:+e.value});z();f?.(+e.value)};e.ondblclick=()=>{e.value=vych;e.oninput()}};
const cis=(v,n=1)=>v.toFixed(n).replace('.',document.documentElement.lang==='en'?'.':',');
posuv('#citMys','mys',1,null,v=>cis(v)+'×');posuv('#citDotyk','dotyk',1,null,v=>cis(v)+'×');posuv('#zorne','fov',72,()=>rozmer(),v=>v+'°');posuv('#hlasitost','hlasitost',90,v=>{zvuk.hlasitost=v/100},v=>v+' %');zvuk.hlasitost=(nast.hlasitost??90)/100;
$('#osaY').checked=!!nast.osaY;$('#osaY').onchange=e=>uloz({osaY:e.target.checked});$('#hladce').checked=nast.hladce!==false;$('#hladce').onchange=e=>uloz({hladce:e.target.checked});
const fps={n:0,t:0,mx:0,g:new Float32Array(120),i:0};
function fpsUI(){const f=nast.fps||0;$('#fps').hidden=!f;$('#fps canvas').hidden=$('#fps small').hidden=f<2;$('#fpsVolba').value=f}
const dalsiFps=()=>{uloz({fps:((nast.fps||0)+1)%3});fpsUI()};$('#fpsVolba').onchange=e=>{uloz({fps:+e.target.value});fpsUI()};
function merFps(d){const f=nast.fps||0;if(!f)return;fps.n++;fps.t+=d;fps.mx=max(fps.mx,d);fps.g[fps.i=(fps.i+1)%120]=d;if(fps.t<.5)return;
  $('#fps b').textContent=Math.round(fps.n/fps.t);if(f>1){const i=r.info.render;$('#fps small').textContent=`${(1000*fps.t/fps.n).toFixed(1)} ms · max ${(1000*fps.mx).toFixed(0)} ms\n${bw}×${bh} · ${K.jm} ${auto?'(auto) ':''}${Math.round(meritko*100)} %\n${i.calls} draw · ${(i.triangles/1e6).toFixed(2)} M tri`;
    const c=$('#fps canvas'),x=c.getContext('2d');x.clearRect(0,0,120,30);for(let k=0;k<120;k++){const v=fps.g[(fps.i+1+k)%120],h=min(30,v*600);x.fillStyle=v<.0175?'#8fd17a':v<.034?'#e8c987':'#e0714a';x.fillRect(k,30-h,1,h)}x.fillStyle='#fff5';x.fillRect(0,20,120,.6)}
  fps.n=fps.t=fps.mx=0}
fpsUI();
// Herní ovladač (standardní rozložení)
const pad={x:0,y:0,beh:false,akce:false,pred:[]};
function ovladac(dt){
  const g=[...(navigator.getGamepads?.()||[])].find(q=>q&&q.connected&&q.mapping==='standard');if(!g){pad.x=pad.y=0;pad.beh=pad.akce=pad.zoom=false;return}
  const o=v=>abs(v)<.16?0:Math.sign(v)*(abs(v)-.16)/.84,B=g.buttons.map(q=>q.pressed),nove=i=>B[i]&&!pad.pred[i];pad.x=o(g.axes[0]);pad.y=o(g.axes[1]);const u=o(g.axes[2]),s=o(g.axes[3]);if(u||s)otoc(u*abs(u)*dt*1000,s*abs(s)*dt*750);
  pad.beh=B[4]||B[10];pad.akce=B[0];pad.zoom=B[6];if((pad.x||pad.y)&&prohl)prohl=null;const ok=hra.ui.otevreno;
  if(ok){if(nove(1))hra.klavesa({code:'Escape'});if(nove(0))document.activeElement?.click?.();const l=[...document.querySelectorAll('#okno button:not([disabled])')],i=l.indexOf(document.activeElement);if(nove(15)||nove(13))l[(i+1)%l.length]?.focus();if(nove(14)||nove(12))l[(i-1+l.length)%l.length]?.focus();if(nove(3)&&ok==='denik')hra.denik()}
  else{if(nove(0))akce();if(nove(2))$('#baterka').click();if(nove(3)||nove(9))hra.denik();if(nove(5)||nove(11))drep=!drep;if(nove(1))drep=false}
  pad.pred=B}

$('#cele').hidden=!document.fullscreenEnabled;$('#cele').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
function zavriNabidky(k){document.querySelectorAll('details.nab[open]').forEach(d=>{if(d!==k)d.open=false})}
document.querySelectorAll('details.nab').forEach(d=>d.addEventListener('toggle',()=>{if(d.open){zavriNabidky(d);const n=d.querySelector('.nabidka'),b=d.getBoundingClientRect();n.style.top=b.bottom+4+'px';n.style.left=max(6,min(b.left,innerWidth-n.offsetWidth-6))+'px'}}));
addEventListener('pointerdown',e=>{if(!e.target.closest('details.nab'))zavriNabidky()});
document.querySelectorAll('[data-misto]').forEach(b=>b.onclick=()=>{if(!hraje)vstup();naMisto(b.dataset.misto);zavriNabidky();b.blur()});
document.querySelectorAll('[data-cas]').forEach(b=>b.onclick=()=>{prohl=null;nastavCas(+b.dataset.cas);uloz({hodina});post?.hned();zavriNabidky();b.blur()});
$('#prohlidka').onclick=()=>{if(!hraje)vstup();vez=false;prohl={t:0};post?.hned();$('#prohlidka').blur()};
$('#klid').checked=!!nast.klid;$('#klid').onchange=e=>uloz({klid:e.target.checked});
const kvalUI=()=>document.querySelectorAll('[data-kvalita]').forEach(b=>zmacknuto(b,auto?b.dataset.kvalita==='auto':b.dataset.kvalita===K.jm));
document.querySelectorAll('[data-kvalita]').forEach(b=>b.onclick=()=>{const j=b.dataset.kvalita;uloz({kvalita:j,auto:null});sessionStorage.setItem('webapp_pripjat_kde',JSON.stringify({x:poz.x,z:poz.z,u:cilU,s:cilS,h:hodina,vez,strecha:strecha?.jmeno,rok:mesto.rok,sviti,hra:hra.bezi&&!hra.stav.fakta.konec&&hra.stav.kap,doz}));hra.uloz();location.reload()});
let chciFoto=false;const foto=()=>{chciFoto=true};$('#foto').onclick=()=>{foto();zavriNabidky()};
function vstup(){if(hraje)return;hraje=true;$('#vstup').hidden=true;document.body.classList.add('hraje');if(nast.zvuk!==false&&!zvuk.zapnuto){zvuk.prepni(true);zmacknuto($('#zvuk'),true)}}
$('#vstoupit').onclick=()=>{vstup();if(!mobil)zamkni()};

// ---------- hra ----------
let bylZamek=false;document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===canvas)bylZamek=true;else if(!hra.blokuje())bylZamek=false;kl.clear()});
const HLADINA=-2.52,kde=()=>({x:poz.x,z:poz.z,u:cilU,s:cilS,uhel,sklon,vez,strecha:strecha?.jmeno});
const hra=vytvorHru({T,svet,kam,poz,zvuk,vyska,vzorek,matTelesa,kde,HLADINA,DNO:-2.86,krokSvetla:Q<2?14:7,get H(){return H},presun:null,suche:()=>sucho,cas:()=>cas0,hladina,stin(){stinZnovu=true},naVezi:()=>vez,
  sirka:()=>canvas.clientWidth,vyskaOkna:()=>canvas.clientHeight,cas0:h=>nastavCas(h),filtr(j){canvas.dataset.filtr=j},
  async obrazek(j){const t=new T.Texture(await img(j));t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.needsUpdate=true;return t},
  postav:postavSe,get mesto(){return mesto},Q,vSkole,strecha:()=>strecha?.jmeno||null,venku:()=>!!strecha||!vSkole(poz.x,poz.z),naStrechu(j,u){postavSe({strecha:j})},kElektrarne,vyfotMisto,
  blesk(){const b=$('#blesk');b.classList.remove('je');void b.offsetWidth;b.classList.add('je')},cekej(v){$('#vyvolavam').hidden=!v},prubeh(i,n){$('#vyvolavam i').style.width=100*i/n+'%'},
  poZavreni(){kl.clear();if(bylZamek&&!mobil)zamkni()},nova:(o,kap)=>spustHru(o,false,kap),
  poKonci(){document.body.classList.remove('veHre');menuHry();nastavCas(typeof nast.hodina==='number'?nast.hodina:15.6)}});
const obtiznost=()=>document.querySelector('[name=obtiznost]:checked')?.value||'vyprava';
const kapitola=()=>+document.querySelector('[name=kapitola]:checked')?.value||1;
function menuHry(){const u=hra.ulozena(kapitola()),b=hra.bezi;$('#hraDal').hidden=!u||b;$('#mHraDal').hidden=!hra.posledniUlozena()||b;$('#volbaText').textContent=kapitola()===2?'Olena nechala vyvolat Mykolův film. Najdi v celém městě šest míst a vyfoť je znovu.':'Mykola tu v dubnu 1986 něco schoval. Najdi to a dokonči, co už nestihl.';$('#denik').hidden=$('#mKonec').hidden=!b;$('#hraNova').classList.toggle('vedlejsi',!!u)}
async function spustHru(o,dal,kap=1){try{vstup();prohl=null;strecha=null;rok(0);document.body.classList.add('veHre');menuHry();await hra.start(o,dal,kap);if(!hra.bezi)return;if(!doz&&hra.stav.obt!=='klid')$('#dozTl').click();if(!mobil)bylZamek=true;menuHry()}catch(e){console.error(e.stack||e);document.body.classList.remove('veHre');hra.konec(true);menuHry();Dialog.chyba('Hru se nepodařilo spustit. Zkus stránku obnovit.')}}
async function novaHra(kap){zavriNabidky();if(hra.ulozena(kap)&&!await Dialog.potvrd('Začít novou hru? Rozehraná hra se přepíše.'))return;spustHru(obtiznost(),false,kap)}
const pokracuj=kap=>{zavriNabidky();spustHru(null,true,kap);if(!mobil&&kap===1)zamkni()};
$('#hraNova').onclick=()=>novaHra(kapitola());$('#mHraNova').onclick=()=>novaHra(1);$('#mHraNova2').onclick=()=>novaHra(2);$('#hraDal').onclick=()=>pokracuj(kapitola());$('#mHraDal').onclick=()=>pokracuj(hra.posledniUlozena());document.querySelectorAll('[name=kapitola]').forEach(q=>q.onchange=menuHry);
$('#rok86').onclick=()=>{rok(mesto.rok?0:1);$('#rok86').blur();if(vSkole(poz.x,poz.z)&&!strecha)hra.ui.hlaska('Změnilo se město za dveřmi. Škola zůstává dnešní.',5)};
function mapa(){if(hra.bezi){hra.denik('mapa');return}if(!hraje)vstup();if(hra.ui.otevreno){hra.ui.zavri();return}prohl=null;hra.ui.mapa({data:mesto.data,poz:kde(),mista:Object.keys(MISTA_MESTA),prejdi(j){hra.ui.zavri();naMisto(j)}})}
$('#mapaTl').onclick=()=>{mapa();$('#mapaTl').blur()};$('#fotoKarta').onclick=()=>{hra.foto.duch();$('#fotoKarta').blur()};$('#fotoDalsi').onclick=()=>{hra.foto.dalsi();$('#fotoDalsi').blur()};
$('#denik').onclick=()=>{hra.denik();$('#denik').blur()};$('#mKonec').onclick=()=>{zavriNabidky();hra.konec()};addEventListener('pagehide',()=>hra.uloz());menuHry();

// ---------- snímek ----------
let bw=0,bh=0,zakladFov=72,priblizeni=0,mysZoom=false;
canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('mousedown',e=>{if(e.button===2)mysZoom=true});addEventListener('mouseup',e=>{if(e.button===2)mysZoom=false});
function priblizuj(dt){const c=!hra.blokuje()&&(mysZoom||kl.has('KeyZ')||pad.zoom)?1:0;if(abs(c-priblizeni)<.002){if(priblizeni===c)return;priblizeni=c}else priblizeni+=(c-priblizeni)*(1-exp(-dt*10));kam.fov=zakladFov*(1-.62*priblizeni);kam.updateProjectionMatrix()}
function rozmer(){const b=$('#scenaOpus').getBoundingClientRect();const w=max(1,b.width),h=max(1,b.height);const p=min(devicePixelRatio,K.dpr,Math.sqrt(K.mpx/(w*h)))*meritko;kam.aspect=w/h;zakladFov=(nast.fov||72)+(w<h?12:0);kam.fov=zakladFov*(1-.62*priblizeni);kam.updateProjectionMatrix();r.setPixelRatio(1);bw=max(2,Math.round(w*p));bh=max(2,Math.round(h*p));r.setSize(bw,bh,false);post.rozmer(bw,bh);if(zrc)zrc.setSize(max(2,bw*K.zrc|0),max(2,bh*K.zrc|0));prachB.material.uniforms.px.value=bh}
function udelejSondu(){const v=voda.visible;voda.visible=prachB.visible=false;const i=bat.intensity,j=odr.intensity;bat.intensity=odr.intensity=0;spolecne.sonda.value=null;sondaKam.position.copy(spolecne.sondaPoz.value);const p=[...vse.filter(m=>m.visible&&!hala.has(m)),...drobne()];p.forEach(m=>m.visible=false);sondaKam.update(r,svet);p.forEach(m=>m.visible=true);spolecne.sonda.value=sonda.texture;voda.visible=v;prachB.visible=true;bat.intensity=i;odr.intensity=j}
// Průhledy: z haly do tříd (a zpět) je vidět jen přes dva portály – otvor do chodby a dveře třídy
function vidi(p,k){ // k = 0 hala, 2 třída 101, 3 třída 102
  const tri=p.x>12.12?(p.z>0?2:3):0;if(p.x>=8&&p.x<=12.2||k===tri||k&&tri)return true;
  const s=(k||tri)===2?1:-1,d0=Math.min(5.4*s,6.6*s),d1=d0+1.2,[xa,a0,a1,xb,b0,b1]=k?[8,-1.5,1.5,12.2,d0,d1]:[12.2,d0,d1,8,-1.5,1.5],t=(xb-p.x)/((xa-p.x)||1e-6);
  return p.z+(a1-p.z)*t>=b0-.1&&p.z+(a0-p.z)*t<=b1+.1}
const poMist=[[],[],[],[]];
function viditelnost(p){if(venku){const d=hypot(max(SKOLA[0]-p.x,0,p.x-SKOLA[1]),max(SKOLA[2]-p.z,0,p.z-SKOLA[3])),v=d<34&&p.y<12;for(const l of poMist)for(const m of l)m.visible=v;return}for(const m of poMist[1])m.visible=true;for(const k of [0,2,3]){const v=vidi(p,k);for(const m of poMist[k])m.visible=v}}
const smOko=new T.Vector3();
function stredStinu(p){if(p)slunce.target.position.set(Math.round(p.x/2)*2,p.y>8?p.y-1.6:0,Math.round(p.z/2)*2);else slunce.target.position.set(6,2.2,0);slunce.target.updateMatrixWorld();slunce.position.copy(den.smer).multiplyScalar(DALKA).add(slunce.target.position)}
function kresli(dt,cas){
  r.info.reset();if(zmenaSvetla)slozSvetlo();
  if(stinZnovu||(Q===3&&(snimku%3===0))){slunce.shadow.needsUpdate=true;stinZnovu=false}
  svetloBaterky(dt,cas);r.shadowMap.autoUpdate=true;
  {const p=kam.position,v=!!strecha||!vSkole(p.x,p.z);if(v!==venku){venku=v;ramStinu(v);stredStinu(v?p:null);slunce.shadow.needsUpdate=true}
   else if(v&&hypot(p.x-slunce.target.position.x,p.z-slunce.target.position.z)>VENKU_R*.16){stredStinu(p);slunce.shadow.needsUpdate=true}
   smOko.copy(p);if(!v)smOko.set(6,1.6,0);if(mesto.aktualizuj(smOko,den.smer,den.I,obl.zen.value,obl.hor.value,obl.sj.value,v))slunce.shadow.needsUpdate=true}
  if(sondaZa>0&&(sondaZa-=dt)<=0){r.setRenderTarget(null);udelejSondu()}
  if(slunce.shadow.needsUpdate&&!venku){for(const m of vse)m.visible=true}else viditelnost(kam.position);   // stínová mapa slunce potřebuje celou školu
  zrcadlo();r.setRenderTarget(post.cil);r.clear();r.render(svet,kam);
  const s=slunce.shadow,u=post.svetlo,pu=prachB.material.uniforms;for(const q of [u,pu]){q.stin.value=s.map?.texture;q.ms.value.copy(s.matrix);q.sl.value.copy(den.smer);q.sj.value.copy(slunce.color).multiplyScalar(slunce.intensity)}
  u.sum1.value=spolecne.sum1.value;u.amb.value.setRGB(...den.n);post.konec.mlha.value.copy(obl.hor.value).multiplyScalar(.34).add(obl.zen.value.clone().multiplyScalar(.16));
  post.konec.mn.value+=((sviti?-4.2:-6.2)-post.konec.mn.value)*(1-exp(-dt*3));post.konec.mx.value=2.2;post.konec.ev.value+=((mesto.rok?1.45:1)-post.konec.ev.value)*(1-exp(-dt*4));post.proved(kam,cas%1000,dt);
}
const casy=[];let snimku=0,pred=performance.now(),cas0=0,odKdy=0,kapkaZa=2,bezi=true;
function hlidej(dt){ // automatická kvalita: nejdřív rozlišení, pak stupeň
  if(!auto||document.hidden)return;casy.push(dt);if(casy.length<50)return;const m=[...casy].sort((a,b)=>a-b)[30];casy.length=0;if(++odKdy<2)return;
  const dno=m>.040?.6:.78;                                     // kolem 30 snímků/s raději držet ostrost
  if(m>.021&&meritko>dno+.01){meritko=max(dno,meritko*(m>.034?.80:.9));rozmer()}
  else if(m>.040&&meritko<=.61&&Q>0&&!nast.snizeno){nast.snizeno=1;uloz({auto:Q-1,snizeno:1})}                // příště o stupeň níž
  else if(m<.0172&&meritko<1&&!hlidej.dol){meritko=min(1,meritko*1.08);rozmer();hlidej.pokus=(hlidej.pokus||0)+1;if(hlidej.pokus>4)hlidej.dol=1}
}
function snimek(t){
  if(!bezi)return;requestAnimationFrame(snimek);const dt0=(t-pred)/1000;pred=t;const dt=min(.05,max(.0005,dt0));if(dt0<.5)hlidej(dt0);merFps(dt0);snimku++;cas0+=dt;spolecne.uCas.value=cas0;obl.cas.value=cas0;
  if(hraje){krok(dt);priblizuj(dt)}else{const f=cas0*.05;kam.position.set(3.9+.5*sin(f*2),1.72,10.4);kam.rotation.set(-.09+.012*sin(f*3),.50+.10*sin(f*2.3),0)}
  if((kapkaZa-=dt)<0){kapkaZa=.7+Math.random()*3.6;const x=-4.5+Math.random()*9,z=-8.6+Math.random()*4.6;cvak(x,z,1);if(!venku&&poz.x<13){const d=hypot(x-poz.x,z-poz.z),q=Math.atan2(x-poz.x,-(z-poz.z))+uhel;zvuk.kapka(sin(q)*.8,1/(1+d*.12)*(poz.x>8.2?.35:1))}}
  dozimetr(dt);if(hraje)zvuk.snimek(dt,{hala:!venku&&poz.x<8.2,venku,den:den.v>2?1:0,cas:cas0});kresli(dt,cas0);
  if(chciFoto){chciFoto=false;canvas.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='pripjat.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)},'image/png')}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();bezi=false;chyba('Grafická karta přerušila vykreslování. Načti stránku znovu, případně zvol nižší kvalitu.')});

(async()=>{
  try{
    nastavCas(hodina);kvalUI();const kdeBylo=JSON.parse(sessionStorage.getItem('webapp_pripjat_kde')||'null');sessionStorage.removeItem('webapp_pripjat_kde');if(kdeBylo)nastavCas(kdeBylo.h);
    const h=min(18.2,max(7.5,den.mesic?15.4:hodina));let i=max(1,HODIN.findIndex(x=>x>=h));const J=['sum1','sum2','atlas','rez','listi','koruna','kura','trava','zem','mozaika'],tx={},srgb=new Set(['atlas','rez','listi','koruna','kura','trava','zem','mozaika']);
    const mestoSlib=nactiMesto();mestoSlib.catch(()=>{});
    [D,META]=await Promise.all([scena(),fetch(CESTA+'svetlo/svetlo.json').then(o=>o.json()),svetlo('nebe'),svetlo(i-1),svetlo(i),...J.map(async j=>{tx[j]=await tex(j+'.webp',{srgb:srgb.has(j),pevna:['atlas','mozaika','koruna','trava'].includes(j)})})]);
    okno('Stavím město…');mestoData=await mestoSlib;await new Promise(f=>setTimeout(f,30));post=vytvorPost(r,K);
    const cr=new T.WebGLCubeRenderTarget(Q>1?256:128,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});sonda=cr;sondaKam=new T.CubeCamera(.1,400,cr);spolecne.sonda.value=cr.texture;
    postav(tx);svet.add(sondaKam);rozmer();slozSvetlo();okno('Připravuji materiály…');
    r.setRenderTarget(post.cil);await r.compileAsync(svet,kam);r.setRenderTarget(null);
    if(kdeBylo){hraje=false;vstup();postavSe(kdeBylo);if(kdeBylo.rok)rok(1);if(kdeBylo.sviti)$('#baterka').click();if(kdeBylo.doz)$('#dozTl').click();if(kdeBylo.hra&&hra.ulozena(kdeBylo.hra))await spustHru(null,true,kdeBylo.hra)}
    svetloBaterky(.1,0);kresli(.02,0);udelejSondu();
    $('#nacitani').hidden=true;if(!hraje)$('#vstup').hidden=false;new ResizeObserver(()=>rozmer()).observe($('#scenaOpus'));
    pred=performance.now();requestAnimationFrame(snimek);
    window.PRIPJAT={hra,rok,vyfotMisto,postavSe,get strecha(){return strecha},spustHru,nast,pohled(u,s){uhel=cilU=u;sklon=cilS=s},akce,T,svet,kam,poz,r,post,H,den:()=>den,nastavCas,naMisto,volno,vyska,vstup,get mesto(){return mesto},spolecne,gl,postav(x,z,u,s,h){if(!hraje)vstup();prohl=null;vez=false;strecha=null;poz.set(x,0,z);poz.y=vyska(x,z);uhel=cilU=u;sklon=cilS=s;rych.set(0,0,0);if(h&&h!==hodina)nastavCas(h);post.hned()},stav:()=>({Q,meritko,bw,bh,snimku,info:{...r.info.render},mistnost,hodina}),
      kresli:(n=1)=>{for(let k=0;k<n;k++)kresli(.05,cas0+=.05);gl.finish()},stop(){bezi=false},jed(){bezi=true;requestAnimationFrame(snimek)},krok};
    for(let k=0;k<10;k++)if(!svetla[k])await svetlo(k);
  }catch(e){console.error(e.stack||e);chyba('Verzi Opus 5.6 se nepodařilo načíst. Zkus stránku obnovit, nebo zvol verzi Astra v horním menu.')}
})();
