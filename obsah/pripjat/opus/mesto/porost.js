// Pripjať (Opus 5.6) – stromy a tráva. Blízko plné stromy ze školní scény, dál jejich obrázky (impostory) vyfocené při startu.
// Obrázky se řadí od nejbližších a s dálkou řídnou, takže i pohled ze střechy zvládne slabá karta.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka,mu,ZEM,teren,TEREN} from './latky.js';
import {spolecne} from '../materialy.js';

const BUNKA=64, DR=8;           // velikost buňky v metrech, počet druhů stromů
// druhy v stromy.bin.gz: 0, 1 bříza, 2 javor, 3 topol, 4, 5 borovice, 6 osika, 7 jabloň
const LISTNATE=[0,2,1,6,0,2,3,6,1,7,0,2],BOR=k=>k===4||k===5,BOR_OD=[.95,1.02,.92];
export function rozmisti(data,{asf,des,dum,cst,les,vodaV,hash,mimo}){     // seznam stromů po buňkách: x, z, velikost, druh, náhoda, starý (stál už 1986)
  const [sx,sz]=data.stred,R=data.r,KR=6.4,n=Math.floor(2*R/KR),b=new Map();let celkem=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const h1=hash(i,j),h2=hash(i+91,j),h3=hash(i,j+57),x=sx-R+(i+.15+.7*h1)*KR,z=sz-R+(j+.15+.7*h2)*KR,l=les(x,z);if(h3>l*.92||mimo(x,z))continue;
    const a=asf(x,z),s=des(x,z),c=cst(x,z),d=dum(x,z),h4=hash(i+7,j+13),h5=hash(i+3,j+29),nal=a<-3.6&&s>1&&h5<.22||s<-2.5&&a>1&&h5<.16;if(!nal&&(a<1.1||s<.7)||c<.7||d<2.4||vodaV(x,z)<4)continue;   // nal = nálet v prasklém asfaltu velkých ploch
    const v=(.50+.62*h4*h4+.12*l)*(d<5?.72:1)*(nal?.5:1),stary=h5<.16&&d>4||a<4.5&&h5<.3?1:0,k=Math.floor(x/BUNKA)+','+Math.floor(z/BUNKA);
    let q=b.get(k);if(!q)b.set(k,q={x:0,z:0,l:[]});q.l.push(x,z,v,les(x,z)>.55&&hash(i+31,j+3)<.34&&!nal?4+(h4>.55?1:0):nal?[1,6][Math.floor(h5*97)%2]:LISTNATE[Math.floor(h5*977)%12],h4,stary);celkem++}
  for(const [k,q] of b){const [a,c]=k.split(',').map(Number);q.x=(a+.5)*BUNKA;q.z=(c+.5)*BUNKA;q.l=new Float32Array(q.l)}
  return {bunky:[...b.values()],celkem}}

// Podzimní odstín koruny podle náhody stromu: hlavně zelenožlutá, občas žlutá, vzácně rezavá. Stejná pravidla má shader níže.
export const ODSTINY=[[.34,[.52,.80,.42]],[.60,[.80,.98,.42]],[.80,[1.06,.96,.36]],[.93,[1.16,.84,.34]],[1.01,[1.02,.60,.36]]];
const GLSL_OD=`vec3 odstin(float h){return ${ODSTINY.slice(0,-1).map(([m,b])=>`h<${m.toFixed(2)}?vec3(${b.map(q=>q.toFixed(2))}):`).join('')}vec3(${ODSTINY.at(-1)[1].map(q=>q.toFixed(2))});}`;
export const odstin=h=>ODSTINY.find(([m])=>h<m)[1];
// Stromy z Blenderu a generátoru (tools/pripjat/stromy.py): kmen s větvemi a karty s olistěnými větvičkami
export async function nactiStromy(){
  const q=await fetch(new URL('stromy.bin.gz',import.meta.url));if(!q.ok)throw new Error('stromy '+q.status);let b=await q.arrayBuffer();const u=new Uint8Array(b);if(u[0]===31&&u[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),TY={u16:Uint16Array,i8:Int8Array,u8:Uint8Array,i16:Int16Array},pole=j=>{const [z,d,t]=h.pole[j];return new TY[t](b,4+n+z,d)};
  return Array.from({length:h.pocet},(_,i)=>{const o={g:{},v:0,r:0};for(const [c,jm] of [['k','kmen'],['l','koruna']]){const g=new T.BufferGeometry(),P=Float32Array.from(pole(`s${i}.${c}.p`),v=>v/1000),U=Float32Array.from(pole(`s${i}.${c}.u`),v=>v/4096),C=pole(`s${i}.${c}.c`),C4=new Uint8Array(C.length/3*4).fill(255);for(let k=0;k<C.length/3;k++)for(let e=0;e<3;e++)C4[k*4+e]=C[k*3+e];
    g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(pole(`s${i}.${c}.n`),3,true));g.setAttribute('uv',new T.BufferAttribute(U,2));g.setAttribute('color',new T.BufferAttribute(C4,4,true));g.setIndex(new T.BufferAttribute(pole(`s${i}.${c}.i`),1));o.g[jm]=g;for(let k=0;k<P.length;k+=3){o.v=Math.max(o.v,P[k+1]);o.r=Math.max(o.r,Math.hypot(P[k],P[k+2]))}}return o})}
export function pripravStromy(druhy,{std,hloubkovy,okoli,tx}){
  const mk=std({vertexColors:true,map:tx.kury,roughness:.92},{kyv:'strom',venku:okoli('.7'),uni:{jm:'kmenB'}}),ml=std({vertexColors:true,map:tx.vetve,alphaTest:.42,side:T.DoubleSide,roughness:1,color:0xd2d2d2},{kyv:'strom',venku:okoli('1.25'),propust:.62,uni:{jm:'listB'}});ml.defines.LIST=1;const hk=hloubkovy(null,'strom',false),hl=hloubkovy(tx.vetve,'strom',true);
  return druhy.map(o=>({...o,plne:{kmen:{g:o.g.kmen,m:mk,h:hk,jm:'kmen'},koruna:{g:o.g.koruna,m:ml,h:hl,jm:'koruna'}}}))}

// Průhlednost listí: zmenšený obrázek má v alfě, jakou část bodu listí zakrývá. Pevný práh by z toho udělal plnou placku,
// proto se práh v každém bodě a snímku mění a časové vyhlazení (post.js) složí správnou hustotu i s dírami.
// zm = kolik bodů obrázku připadá na bod obrazovky; zblízka je práh skoro pevný, jinak by okraje zrnily
export const prah=zm=>`.47+(ign(gl_FragCoord.xy+uSnimek*5.588)-.5)*clamp(${zm}*.42-.06,.12,.78)`;
// Vyfotí druhy stromů ze dvou stran do atlasu: barva s průhledností a normála (obojí vynásobené průhledností). Fotí se v trojnásobném rozlišení a zprůměruje.
export function vyfot(r,stromy,tx,{vel=[2048,1024]}={}){
  const sl=stromy.length,SM=2,NZ=3,o={type:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,depthBuffer:true},A=new T.WebGLRenderTarget(...vel,o),B=new T.WebGLRenderTarget(...vel,o),sc=new T.Scene(),kam=new T.OrthographicCamera(-1,1,1,-1,.1,100),roz=[];
  const mat=(map,list)=>new T.ShaderMaterial({side:T.DoubleSide,uniforms:{map:{value:map},ma:{value:map?1:0},li:{value:list?1:0},co:{value:0}},vertexShader:'attribute vec4 color;varying vec2 u;varying vec3 n,c;varying float y;void main(){u=uv;n=mat3(modelViewMatrix)*normal;c=color.rgb;y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform sampler2D map;uniform float ma,li,co;varying vec2 u;varying vec3 n,c;varying float y;void main(){vec4 t=ma>.5?texture2D(map,u,-1.):vec4(1.);if(li>.5&&t.a<.45)discard;vec3 k=normalize(n);if(k.z<0.)k=-k;gl_FragColor=co<.5?vec4(sqrt(clamp(t.rgb*c,0.,1.)),1.):vec4(k*.5+.5,1.);}'});
  const tw=vel[0]/sl-4,th=vel[1]/SM-4,velky=new T.WebGLRenderTarget(tw*NZ,th*NZ,{type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true}),sc2=new T.Scene(),kam2=new T.OrthographicCamera(-1,1,1,-1,0,1),prum=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:velky.texture},co:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D t;uniform float co;varying vec2 u;void main(){ivec2 p=ivec2(u*vec2(textureSize(t,0)))/${NZ}*${NZ};vec3 s=vec3(0.);float a=0.;for(int y=0;y<${NZ};y++)for(int x=0;x<${NZ};x++){vec4 c=texelFetch(t,p+ivec2(x,y),0);s+=(co<.5?c.rgb*c.rgb:c.rgb)*c.a;a+=c.a;}vec3 b=s/max(a,1e-3);if(co<.5)b=sqrt(b);a/=${(NZ*NZ).toFixed(1)};gl_FragColor=vec4(b*a,a);}`}),ct=new T.Mesh(new T.PlaneGeometry(2,2),prum);ct.frustumCulled=false;sc2.add(ct);
  const mt={kmen:mat(tx.kury,0),koruna:mat(tx.vetve,1)};const pc=r.getClearColor(new T.Color),pa=r.getClearAlpha(),au=r.autoClear;r.autoClear=false;
  for(const [cil,co] of [[A,0],[B,1]]){r.setRenderTarget(cil);r.setClearColor(0,0);r.clear();prum.uniforms.co.value=co;
    stromy.forEach((s,i)=>{for(let k=0;k<SM;k++){const w=vel[0]/sl,h=vel[1]/SM,H=s.v,W=s.r*2;roz[i]=[W,H];kam.left=-W/2;kam.right=W/2;kam.bottom=0;kam.top=H;kam.near=.1;kam.far=100;kam.updateProjectionMatrix();const a=k*Math.PI/2+.4;kam.position.set(Math.sin(a)*40,0,Math.cos(a)*40);kam.lookAt(0,0,0);kam.updateMatrixWorld();
      sc.clear();for(const [c,g] of Object.entries(s.g)){const mm=mt[c];mm.uniforms.co.value=co;const m=new T.Mesh(g,mm);m.frustumCulled=false;sc.add(m)}r.setRenderTarget(velky);r.clear();r.render(sc,kam);
      cil.viewport.set(i*w+2,k*h+2,w-4,h-4);cil.scissor.set(i*w,k*h,w,h);cil.scissorTest=true;r.setRenderTarget(cil);r.render(sc2,kam2)}});
    cil.scissorTest=false;cil.viewport.set(0,0,...vel)}
  r.setRenderTarget(null);r.setClearColor(pc,pa);r.autoClear=au;for(const m of Object.values(mt))m.dispose();velky.dispose();prum.dispose();ct.geometry.dispose();return {barva:A.texture,normala:B.texture,roz,vel:`vec2(${vel[0]}.,${vel[1]}.)`}}

export function postavPorost({Q,foto,tx,plne,seznam}){
  const MAX=[5000,8000,15000,26000][Q],DAL=[420,700,1000,1500][Q],BL=[12,17,28,40][Q],MB=[14,30,54,90][Q];
  const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,1],3));g.setIndex([0,1,2,0,2,3]);
  const D=new Float32Array(MAX*4),E=new Float32Array(MAX*2),aD=new T.InstancedBufferAttribute(D,4),aE=new T.InstancedBufferAttribute(E,2);aD.setUsage(T.DynamicDrawUsage);aE.setUsage(T.DynamicDrawUsage);g.setAttribute('aD',aD);g.setAttribute('aE',aE);g.instanceCount=0;
  const uni={fB:{value:foto.barva},fN:{value:foto.normala},roz:{value:foto.roz.map(q=>new T.Vector2(...q))}},VP=`attribute vec4 aD;attribute vec2 aE;varying vec2 vF;varying vec4 vI;uniform vec2 roz[${DR}];uniform vec3 uOko;`;
  // aD = x, z, velikost, druh; aE = náhoda, y paty
  const natoc=(oko)=>`vec2 rz=roz[int(aD.w+.5)]*aD.z*mix(1.,.62,uRok);vec2 kO=${oko};kO/=max(1e-4,length(kO));vec3 pr=vec3(kO.y,0.,-kO.x);transformed=vec3(aD.x,aE.y,aD.y)+pr*position.x*rz.x+vec3(0.,1.,0.)*position.y*rz.y;
    {float q=position.y*position.y;transformed.xz+=vec2(sin(uCas*.9+aD.x*.7),cos(uCas*.8+aD.y*.4))*q*.12;}
    float st=step(.5,fract(aE.x*7.));vF=vec2((aD.w+(aE.x>.5?uv0(position.x):1.-uv0(position.x)))/${DR}.,(position.y+st)*.5);vI=vec4(aE.x,kO,position.y);`;
  const m=latka('stromy',{kvalita:Q,levny:true,propust:.55,okoliK:.8,dvoj:true,uni,vPars:VP+'float uv0(float x){return clamp(x+.5,.006,.994);}',vTelo:natoc('uOko.xz-vec2(aD.x,aD.y)'),pars:'varying vec2 vF;varying vec4 vI;uniform sampler2D fB,fN;'+GLSL_OD,
    telo:`vec2 vx=dFdx(vF),vy=dFdy(vF);bool bor=vF.x>.5&&vF.x<.75;float ko=smoothstep(.10,.30,vI.w)*(bor?.12:1.);
      vec2 uv=vF;float bu=floor(vF.x*${DR}.);uv.x=clamp(uv.x,(bu+.006)/${DR}.,(bu+.994)/${DR}.);
      vec4 t=textureGrad(fB,uv,vx*.7,vy*.7);vec2 zm=(abs(vx)+abs(vy))*${foto.vel};if(t.a<${prah('max(zm.x,zm.y)')})discard;vec4 nn=textureGrad(fN,uv,vx,vy);vec3 n=nn.xyz/max(.05,nn.a)*2.-1.;float ch=S1(vF*vec2(17.,7.)+vI.x*3.).g,dr=S1(vF*vec2(61.,16.)+vI.x*7.).r;n.xy+=(vec2(ch,dr)-.5)*1.6*ko;vec3 R=vec3(vI.z,0.,-vI.y);float zr=vI.x>.5?1.:-1.;gN=normalize(R*n.x*zr+vec3(0.,1.,0.)*(n.y+.35)+vec3(vI.y,0.,vI.z)*n.z);
      vec3 b=t.rgb/max(.05,t.a);b*=b;float lis=smoothstep(.0,.05,max(b.r,b.g)-b.b);vec3 od=bor?vec3(.95,1.02,.92):mix(odstin(vI.x),vec3(.44,.92,.42),uRok);b*=mix(vec3(1.),od,lis);b*=.82+.36*fract(vI.x*13.);{b*=mix(1.,(.74+.48*ch)*(.66+.68*dr)*mix(.62,1.06,smoothstep(.25,.95,t.a)),lis);}diffuseColor.rgb=b;gAO=mix(.62,1.,smoothstep(.0,.6,vI.w));`});
  const sit=new T.Mesh(g,m);sit.frustumCulled=false;sit.name='stromy';sit.receiveShadow=true;sit.castShadow=true;
  const hl=(jm)=>{const h=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});h.onBeforeCompile=s=>{Object.assign(s.uniforms,uni,mu,{uCas:spolecne.uCas});s.vertexShader='uniform float uCas,uRok;uniform vec3 uSlunce;'+VP+'float uv0(float x){return clamp(x+.5,.006,.994);}\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+natoc('uSlunce.xz')+'transformed.xz-=kO*rz.x*.75*position.y;');s.fragmentShader='varying vec2 vF;varying vec4 vI;uniform sampler2D fB;\n'+s.fragmentShader.replace('#include <map_fragment>','if(texture2D(fB,vF).a<.34+.28*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;')};h.customProgramCacheKey=()=>'mestoStrom'+jm;return h};
  sit.customDepthMaterial=hl('a');
  const dalSit=new T.Mesh(g,hl('b'));dalSit.frustumCulled=false;
  // plné stromy poblízku
  const BI=new T.Color(1,1,1),plneG=new T.Group(),plneM=plne.map(casti=>Object.values(casti).map(({g,m,h,jm})=>{const q=new T.InstancedMesh(g,m,MB);q.count=0;q.frustumCulled=false;q.castShadow=q.receiveShadow=true;q.customDepthMaterial=h;q.name='strom.'+jm;q.instanceMatrix.setUsage(T.DynamicDrawUsage);if(jm==='koruna'){for(let i=0;i<MB;i++)q.setColorAt(i,BI);q.instanceColor.setUsage(T.DynamicDrawUsage)}plneG.add(q);return q}));
  let kde=[1e9,1e9],rok=0,kmeny=[];const M=new T.Matrix4(),V=new T.Vector3(),S=new T.Vector3(),Qa=new T.Quaternion(),Os=new T.Vector3(0,1,0);
  function aktualizuj(x,z,r1986,vodaV,pevne=false){
    if(!pevne&&rok===r1986&&Math.hypot(x-kde[0],z-kde[1])<(Q>1?3:4))return false;kde=[x,z];rok=r1986;kmeny=[];
    const bl=seznam.bunky.map(b=>[Math.hypot(b.x-x,b.z-z),b]).filter(q=>q[0]<DAL+46).sort((a,b)=>a[0]-b[0]);let n=0;const poc=plneM.map(()=>0),bliz=[];
    for(const [d,b] of bl){if(n>=MAX)break;const l=b.l,krok=d<190?1:d<420?2:d<800?4:7,zv=krok===1?1:krok===2?1.18:krok===4?1.45:1.8;
      for(let i=0;i<l.length&&n<MAX;i+=6){if(!l[i+2]||r1986&&!l[i+5])continue;if(krok>1&&!r1986&&(i/6|0)%krok)continue;const e=l[i],f=l[i+1],q=Math.hypot(e-x,f-z);if(q<BL+4)bliz.push([q,l,i]);
        if(q<BL)continue;D[n*4]=e;D[n*4+1]=f;D[n*4+2]=l[i+2]*zv;D[n*4+3]=l[i+3];E[n*2]=l[i+4];E[n*2+1]=teren(vodaV(e,f))-.12;n++}}
    bliz.sort((a,b)=>a[0]-b[0]);for(const [q,l,i] of bliz){if(q>=BL)break;const k=l[i+3],p=plneM[k],c=poc[k];{const u=[l[i],l[i+1],.10+.12*l[i+2]];u.v=l[i+2];u.l=l;u.i=i;kmeny.push(u)}
        if(c>=MB){if(n<MAX){D[n*4]=l[i];D[n*4+1]=l[i+1];D[n*4+2]=l[i+2];D[n*4+3]=k;E[n*2]=l[i+4];E[n*2+1]=ZEM-.12;n++}continue}
        poc[k]++;const v=l[i+2]*(r1986?.62:1);M.compose(V.set(l[i],teren(vodaV(l[i],l[i+1]))-.06,l[i+1]),Qa.setFromAxisAngle(Os,l[i+4]*6.28),S.set(v,v,v));const od=BOR(k)?BOR_OD:r1986?[.44,.92,.42]:odstin(l[i+4]),jas=.82+.36*(l[i+4]*13%1);BI.setRGB(od[0]*jas,od[1]*jas,od[2]*jas);for(const m of p){m.setMatrixAt(c,M);if(m.instanceColor)m.setColorAt(c,BI)}}
    plneM.forEach((p,k)=>p.forEach(m=>{m.count=poc[k];m.visible=poc[k]>0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}));
    g.instanceCount=n;aD.needsUpdate=aE.needsUpdate=true;return true}
  // ---------- kácení (Přežití) ---------- skácený strom má velikost 0; původní se pamatuje, ať jde vrátit
  const skacene=new Map(),idS=(l,i)=>`t_${Math.round(l[i]*10)}_${Math.round(l[i+1]*10)}`,hned=()=>{kde=[1e9,1e9]};
  const porazit=(l,i)=>{skacene.set(idS(l,i),[l,i,l[i+2]]);l[i+2]=0};
  // množina ids = co ve městě nestojí; ostatní stromy se vrátí
  function vykacet(ids){let zm=false;for(const [id,[l,i,v]] of skacene)if(!ids.has(id)){l[i+2]=v;skacene.delete(id);zm=true}
    for(const id of ids){if(skacene.has(id))continue;const m=/^t_(-?\d+)_(-?\d+)$/.exec(id);if(!m)continue;const x=m[1]/10,z=m[2]/10;for(const b of seznam.bunky){if(Math.abs(b.x-x)>BUNKA/2+.2||Math.abs(b.z-z)>BUNKA/2+.2)continue;for(let i=0;i<b.l.length;i+=6)if(b.l[i+2]&&idS(b.l,i)===id){porazit(b.l,i);zm=true}}}
    if(zm)hned();return zm}
  // jeden strom z blízka: zmizí ze skupiny a vrátí se jako samostatné sítě, které spadnou
  function skacej(q){const {l,i}=q,v=l[i+2];if(!v)return null;const k=l[i+3],M0=new T.Matrix4().compose(new T.Vector3(),new T.Quaternion().setFromAxisAngle(Os,l[i+4]*6.28),new T.Vector3(v,v,v)),y=teren(40)-.06,od=BOR(k)?BOR_OD:odstin(l[i+4]),jas=.82+.36*(l[i+4]*13%1);
    const site=plneM[k].map(m=>{const s=new T.InstancedMesh(m.geometry,m.material,1);s.frustumCulled=false;s.castShadow=s.receiveShadow=true;s.customDepthMaterial=m.customDepthMaterial;s.renderOrder=3.4;s.name='padly';s.setMatrixAt(0,new T.Matrix4().makeTranslation(l[i],y,l[i+1]).multiply(M0));if(m.instanceColor)s.setColorAt(0,new T.Color(od[0]*jas,od[1]*jas,od[2]*jas));plneG.add(s);return s});
    porazit(l,i);hned();return {x:l[i],y,z:l[i+1],M:M0,site}}
  // tráva a podrost kolem chodce: mřížka se posouvá s kamerou přímo ve vrcholech
  const pas=(jm,pocet,L,vyska,map,uvw,husta)=>{
    const P=[],N=[],U=[],I=[],K=3;for(let k=0;k<K;k++){const a=k*Math.PI/K,x=Math.cos(a)*.5,z=Math.sin(a)*.5;P.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z);for(let i=0;i<4;i++)N.push(0,1,0);const [a0,a1,b0,b1]=uvw;U.push(a0,b1,a1,b1,a1,b0,a0,b0);I.push(...[0,1,2,0,2,3].map(i=>i+k*4))}
    const q=new T.InstancedBufferGeometry();q.setAttribute('position',new T.Float32BufferAttribute(P,3));q.setAttribute('normal',new T.Float32BufferAttribute(N,3));q.setAttribute('uv',new T.Float32BufferAttribute(U,2));q.setIndex(I);
    let s=jm.length*7919;const nh=()=>(s=s*16807%2147483647)/2147483647,O=new Float32Array(pocet*4);for(let i=0;i<O.length;i++)O[i]=nh();q.setAttribute('aO',new T.InstancedBufferAttribute(O,4));q.instanceCount=pocet;
    const sv=husta&&Q<2,mt=latka(jm,{kvalita:Q,levny:!husta||Q<2,def:sv?{STIN_V:1}:{},vPo:sv?`
        vStin=1.;
        #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
        {vec4 e4=directionalShadowMatrix[0]*vec4(vSvet,1.);vec3 e=e4.xyz/e4.w;if(e.x>.005&&e.x<.995&&e.y>.005&&e.y<.995&&e.z<1.){float s=0.;for(int i=0;i<5;i++){float a=float(i)*1.2566+aO.z*6.;vec2 o=i==0?vec2(0.):vec2(cos(a),sin(a))*.0034;s+=step(e.z-.0011,unpackRGBAToDepth(textureLod(directionalShadowMap[0],e.xy+o,0.)));}vStin=s*.2;}}
        #endif
`:'',propust:.45,okoliK:husta?.72:.6,dvoj:true,uni:{mp:{value:map},L:{value:L},bloky:spolecne.uBloky},vPars:`${sv?'#include <packing>\nvarying float vStin;\n#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0\nuniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];\n#endif\n':''}attribute vec4 aO;uniform vec3 uOko,uRam;uniform float L;uniform sampler2D maska,porost,bloky;varying vec4 vT;varying vec2 vQ;varying vec3 vK;${TEREN}`,
      vTelo:`vec2 c=uOko.xz+mod(aO.xy*L-uOko.xz,vec2(L))-L*.5;vec2 mk=(c-uRam.xy)/(2.*uRam.z)+.5;vec4 M=textureLod(maska,mk,0.),Ps=textureLod(porost,mk,0.);float a=(M.r-.502)*15.94,s=(M.g-.502)*15.94,dd=M.b*15.94,cs=(M.a-.502)*15.94,vo=(Ps.b-.502)*63.75;float d=length(c-uOko.xz)/(L*.5);
        float rak=${husta?'smoothstep(-3.4,-2.4,vo)*smoothstep(2.8,1.2,vo)*step(-.35,sin(c.x*.23+1.)+sin(c.y*.19+c.x*.06))':'0.'};   // rákos u břehu
        float skv=smoothstep(${husta?'-.6,.7':'.8,2.'},min(min(a,s),cs+.3));${husta?'skv=max(skv,step(.90,aO.w)*.55*step(uRok,.5));':''}skv*=step(${husta?'.12':'1.0'},dd)*${husta?'max(smoothstep(1.5,4.,vo),rak)':'smoothstep(2.,6.,vo)'}*mix(1.,${husta?'.28':'0.'},uRok);
        ${husta?'':'skv*=smoothstep(1.2,3.,length(c-uOko.xz));'}float v=(.45+.9*aO.z)*${vyska.toFixed(2)}*(1.+1.15*rak)*skv*smoothstep(1.,.72,d);if(c.x>-8.7&&c.x<20.6&&abs(c.y)<12.7)v=0.;{vec4 bo=textureLod(bloky,c/96.,0.);v*=(1.-step(.5,bo.r))*(1.-bo.b);}vec3 kp=vec3(cos(aO.w*6.28)*position.x-sin(aO.w*6.28)*position.z,position.y,sin(aO.w*6.28)*position.x+cos(aO.w*6.28)*position.z)*v*vec3(${husta?'1.45,1.,1.45':'1.33,1.,1.33'});
        kp.x+=position.y*position.y*.10*v*sin(uCas*1.7+c.x*2.+c.y);transformed=v<.03?vec3(0.,-99.,0.):vec3(c.x,teren(vo)-.03,c.y)+kp;vT=vec4(aO.zw,position.y,Ps.g);vQ=uv+vec2(floor(fract(aO.w*7.3)*4.)*.25,0.);vK=vec3(kp.x,kp.y*.8+.22*v,kp.z);`,
      pars:'uniform sampler2D mp;varying vec4 vT;varying vec2 vQ;varying vec3 vK;',telo:`vec4 t=texture2D(mp,vQ);vec2 zm=fwidth(vQ)*vec2(2048.,390.);if(t.a<${prah('max(zm.x,zm.y)')})discard;vec3 b=t.rgb;b*=mix(${husta?'mix(vec3(.80,.84,.74),vec3(.98,.88,.78),vT.y)':'vec3(1.)'},vec3(.5,.8,.35),uRok);diffuseColor.rgb=b*(.72+.42*vT.x);gN=${husta?'vec3(0.,1.,0.)':'normalize(vK)'};gAO=mix(.48,1.,vT.z)*(1.-.35*vT.w*(1.-uRok));`});
    const h=new T.Mesh(q,mt);h.frustumCulled=false;h.receiveShadow=true;h.name=jm;return h};
  const trava=pas('travaV',[1600,4200,9000,16000][Q],[30,38,48,60][Q],.74,tx.travy,[.004,.246,.01,.995],true),kere=pas('kere',[180,420,800,1300][Q],[80,96,120,140][Q],2.1,tx.kere,[.003,.247,.01,.995],false);
  // padající listí pod korunami: body se točí kolem kamery, padají a houpou se
  const NL=[160,420,800,1300][Q],lg=new T.BufferGeometry(),LP=new Float32Array(NL*3),LS=new Float32Array(NL);for(let i=0;i<NL;i++){LP[i*3]=Math.random();LP[i*3+1]=Math.random();LP[i*3+2]=Math.random();LS[i]=Math.random()}
  lg.setAttribute('position',new T.BufferAttribute(LP,3));lg.setAttribute('s',new T.BufferAttribute(LS,1));
  const padani=new T.Points(lg,new T.ShaderMaterial({uniforms:{cas:spolecne.uCas,okoli:spolecne.okoli,maska:mu.maska,porost:mu.porost,uRam:mu.uRam,px:{value:600},stin:{value:null},ms:{value:new T.Matrix4},sj:{value:new T.Color}},
    vertexShader:`#include <packing>
      attribute float s;uniform float cas,px;uniform sampler2D maska,porost,stin;uniform mat4 ms;uniform vec3 uRam,sj,okoli;varying vec3 c;varying vec4 o;${TEREN}
      void main(){const float L=26.,V=7.5;float f=fract(position.y+cas*(.075+.05*s)),k=cas*(.9+s)+s*60.;vec2 x=position.xz*L+vec2(cas*.35)+vec2(sin(k),cos(k*.83+s*9.))*.55;x=cameraPosition.xz+mod(x-cameraPosition.xz,vec2(L))-L*.5;
        vec2 mk=(x-uRam.xy)/(2.*uRam.z)+.5;float dd=textureLod(maska,mk,0.).b*15.94;vec4 Ps=textureLod(porost,mk,0.);vec3 q=vec3(x.x,teren((Ps.b-.502)*63.75)+V*(1.-f)+.02,x.y);
        vec4 h=ms*vec4(q,1.);vec2 e=h.xy/h.w;float v=e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.?step(h.z/h.w-.0006,unpackRGBAToDepth(textureLod(stin,e,0.))):.5;
        vec3 b=s<.55?vec3(.50,.36,.07):s<.8?vec3(.42,.20,.05):vec3(.30,.33,.09);c=b*(okoli+sj*v*.22);
        vec4 m=viewMatrix*vec4(q,1.);float D=max(.1,-m.z),r=px*projectionMatrix[1][1]*(.055+.035*s)*.5/D;o=vec4(cos(k*1.7),sin(k*1.7),.25+.75*abs(sin(k*2.3)),1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(r,1.6,60.);
        if(s>Ps.g*1.4+.14||dd<.4||D<1.6||r<.8)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader:'varying vec3 c;varying vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;p=vec2(p.x*o.x-p.y*o.y,p.x*o.y+p.y*o.x);p.y/=o.z;float w=.62*(1.-p.x*p.x)*(1.-.25*p.x);if(abs(p.y)>w)discard;gl_FragColor=vec4(c*(1.-.35*smoothstep(.12,.0,abs(p.y))),1.);}'}));
  padani.frustumCulled=false;padani.renderOrder=3.7;padani.name='padani';
  return {sit,dalSit,plneG,trava,kere,padani,aktualizuj,get kmeny(){return kmeny},get pocet(){return g.instanceCount},hned,vykacet,skacej,
    // paty všech dnešních stromů do vzdálenosti R (kmeny jsou jen ty nejbližší)
    stromy(x,z,R){const o=[];for(const b of seznam.bunky){if(Math.hypot(b.x-x,b.z-z)>R+70)continue;const l=b.l;for(let i=0;i<l.length;i+=6)if(l[i+2]&&Math.hypot(l[i]-x,l[i+1]-z)<R)o.push([l[i],l[i+1]])}return o}}
}
