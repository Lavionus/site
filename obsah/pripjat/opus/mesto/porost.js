// Pripjať (Opus 5.6) – stromy a tráva. Blízko plné stromy ze školní scény, dál jejich obrázky (impostory) vyfocené při startu.
// Obrázky se řadí od nejbližších a s dálkou řídnou, takže i pohled ze střechy zvládne slabá karta.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka,mu,ZEM,teren,TEREN} from './latky.js';
import {spolecne} from '../materialy.js';

const BUNKA=64, DR=5;           // velikost buňky v metrech, počet druhů stromů (čtyři ze školní scény a borovice)
export function rozmisti(data,{asf,des,dum,cst,les,vodaV,hash,mimo}){     // seznam stromů po buňkách: x, z, velikost, druh, náhoda, starý (stál už 1986)
  const [sx,sz]=data.stred,R=data.r,KR=6.4,n=Math.floor(2*R/KR),b=new Map();let celkem=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const h1=hash(i,j),h2=hash(i+91,j),h3=hash(i,j+57),x=sx-R+(i+.15+.7*h1)*KR,z=sz-R+(j+.15+.7*h2)*KR,l=les(x,z);if(h3>l*.92||mimo(x,z))continue;
    const a=asf(x,z),s=des(x,z),c=cst(x,z),d=dum(x,z),h4=hash(i+7,j+13),h5=hash(i+3,j+29),nal=a<-3.6&&s>1&&h5<.22||s<-2.5&&a>1&&h5<.16;if(!nal&&(a<1.1||s<.7)||c<.7||d<2.4||vodaV(x,z)<4)continue;   // nal = nálet v prasklém asfaltu velkých ploch
    const v=(.50+.62*h4*h4+.12*l)*(d<5?.72:1)*(nal?.5:1),stary=h5<.16&&d>4||a<4.5&&h5<.3?1:0,k=Math.floor(x/BUNKA)+','+Math.floor(z/BUNKA);
    let q=b.get(k);if(!q)b.set(k,q={x:0,z:0,l:[]});q.l.push(x,z,v,les(x,z)>.55&&hash(i+31,j+3)<.30&&!nal?4:Math.floor(h5*97)%4,h4,stary);celkem++}
  for(const [k,q] of b){const [a,c]=k.split(',').map(Number);q.x=(a+.5)*BUNKA;q.z=(c+.5)*BUNKA;q.l=new Float32Array(q.l)}
  return {bunky:[...b.values()],celkem}}

// Podzimní odstín koruny podle náhody stromu: hlavně zelenožlutá, občas žlutá, vzácně rezavá. Stejná pravidla má shader níže.
export const ODSTINY=[[.42,[.62,.86,.46]],[.74,[1.0,.98,.44]],[.90,[1.14,.90,.38]],[1.01,[1.10,.66,.36]]];
const GLSL_OD=`vec3 odstin(float h){return ${ODSTINY.slice(0,-1).map(([m,b])=>`h<${m.toFixed(2)}?vec3(${b.map(q=>q.toFixed(2))}):`).join('')}vec3(${ODSTINY.at(-1)[1].map(q=>q.toFixed(2))});}`;
export const odstin=h=>ODSTINY.find(([m])=>h<m)[1];
// Borovice: holý kmen a deštník z chomáčů jehličí
export function borovice({std,hloubkovy,okoli}){
  const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');let s=9;const n=()=>(s=s*16807%2147483647)/2147483647;x.lineCap='round';
  for(let i=0;i<46;i++){const X=128+(n()-.5)*150,Y=128+(n()-.5)*120,z=70+n()*70|0;for(let k=0;k<22;k++){const a=n()*6.28,l=16+n()*26;x.strokeStyle=`rgb(${z*.72|0},${z*.92|0},${z*.56|0})`;x.lineWidth=1.6+n()*1.3;x.beginPath();x.moveTo(X,Y);x.lineTo(X+Math.cos(a)*l,Y+Math.sin(a)*l);x.stroke()}}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  const P=[],N=[],U=[],C=[],I=[],K={P:[],N:[],U:[],C:[],I:[]},valec=(a,b,r0,r1,m)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A).normalize(),u=new T.Vector3(1,0,0).cross(v);if(u.lengthSq()<.01)u.set(0,0,1);u.normalize();const w=v.clone().cross(u),i0=K.P.length/3;for(let e=0;e<2;e++)for(let i=0;i<=m;i++){const q=i/m*6.2832,d=u.clone().multiplyScalar(Math.cos(q)).addScaledVector(w,Math.sin(q)),p=(e?B:A).clone().addScaledVector(d,e?r1:r0),y=p.y;K.P.push(p.x,p.y,p.z);K.N.push(d.x,d.y,d.z);K.U.push(i/m,y*.4);const h=Math.min(1,Math.max(0,(y-2.5)/5));K.C.push((.20+.24*h)*255,(.15+.08*h)*255,(.115)*255,255)}for(let i=0;i<m;i++){const q=i0+i;K.I.push(q,q+m+1,q+1,q+1,q+m+1,q+m+2)}};
  valec([0,-.3,0],[.1,6,.05],.21,.15,8);valec([.1,6,.05],[-.05,11.6,0],.15,.05,7);const cho=[];
  for(let i=0;i<17;i++){const y=6.3+5*Math.pow(i/16,.8),a=i*2.4+n(),l=(2.7-1.9*Math.pow(i/16,1.6))*(.75+.5*n()),e=[Math.cos(a)*l,y+.35+l*.16,Math.sin(a)*l];valec([0,y-.2,0],e,.05,.018,4);for(let k=0;k<4;k++){const q=.42+k*.2;cho.push([e[0]*q+(n()-.5)*.5,y+(e[1]-y)*q+(n()-.2)*.45,e[2]*q+(n()-.5)*.5,.95+n()*.55])}}cho.push([0,11.5,0,1.1],[0,11.9,0,.8]);
  for(const [X,Y,Zz,v] of cho)for(let k=0;k<2;k++){const a=n()*6.28,b=k?1.25:.35*(n()-.5),ux=Math.cos(a)*v,uz=Math.sin(a)*v,wx=-Math.sin(a)*Math.sin(b)*v,wy=Math.cos(b)*v*.72,wz=Math.cos(a)*Math.sin(b)*v,i0=P.length/3;for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){P.push(X+(ux*i+wx*j)*.75,Y+wy*j*.75,Zz+(uz*i+wz*j)*.75);const nx=X+ux*i*.5,ny=(Y-8.5)*.8+wy*j+1,nz=Zz+uz*i*.5,L=Math.hypot(nx,ny,nz)||1;N.push(nx/L,ny/L,nz/L);U.push((i+1)/2,(j+1)/2);const o=(.55+.45*Math.min(1,Math.hypot(X,Zz)/1.8))*255;C.push(o,o,o,255)}I.push(i0,i0+1,i0+2,i0,i0+2,i0+3)}
  const mk=(p,q,u,b,i)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(q,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('color',new T.BufferAttribute(new Uint8Array(b),4,true));g.setIndex(i);return g};
  const kmen=mk(K.P,K.N,K.U,K.C,K.I),koruna=mk(P,N,U,C,I),mt=(l)=>{const m=std({vertexColors:true,map:l?t:null,alphaTest:l?.45:0,side:l?T.DoubleSide:T.FrontSide,roughness:.9},{kyv:'strom',venku:okoli(l?'.85':'.7'),propust:l?.35:0,uni:{jm:'bor'+l}});return m};
  return {g:{vetev:kmen,koruna},mapaK:t,plne:{kmen:{g:kmen,m:mt(0),h:hloubkovy(null,'strom',false),jm:'kmen'},koruna:{g:koruna,m:mt(1),h:hloubkovy(t,'strom',false),jm:'koruna'}},v:12.7,r:3.6,stala:true}}

// Vyfotí druhy stromů ze dvou stran do atlasu: barva s průhledností a normála
export function vyfot(r,stromy,tx,{vel=[2048,1024]}={}){
  const sl=stromy.length,SM=2,o={type:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,depthBuffer:true},A=new T.WebGLRenderTarget(...vel,o),B=new T.WebGLRenderTarget(...vel,o),sc=new T.Scene(),kam=new T.OrthographicCamera(-1,1,1,-1,.1,100),roz=[];
  const mat=(map,list)=>new T.ShaderMaterial({side:T.DoubleSide,uniforms:{map:{value:map},ma:{value:map?1:0},li:{value:list?1:0},co:{value:0}},vertexShader:'attribute vec4 color;varying vec2 u;varying vec3 n,c;varying float y;void main(){u=uv;n=mat3(modelViewMatrix)*normal;c=color.rgb;y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform sampler2D map;uniform float ma,li,co;varying vec2 u;varying vec3 n,c;varying float y;void main(){vec4 t=ma>.5?texture2D(map,u):vec4(1.);if(li>.5&&t.a<.4)discard;vec3 k=normalize(n);if(k.z<0.)k=-k;gl_FragColor=co<.5?vec4(sqrt(clamp(t.rgb*c,0.,1.)),1.):vec4(k*.5+.5,1.);}'});
  const mt={kmen:mat(tx.kura,0),vetev:mat(null,0),koruna:mat(tx.koruna,1)},mb=mat(stromy.find(s=>s.mapaK)?.mapaK||null,1);const pc=r.getClearColor(new T.Color),pa=r.getClearAlpha(),au=r.autoClear;r.autoClear=false;
  for(const [cil,co] of [[A,0],[B,1]]){r.setRenderTarget(cil);r.setClearColor(co?0x8080ff:0x000000,0);r.clear();
    stromy.forEach((s,i)=>{for(let k=0;k<SM;k++){const w=vel[0]/sl,h=vel[1]/SM,H=s.v,W=s.r*2;roz[i]=[W,H];kam.left=-W/2;kam.right=W/2;kam.bottom=0;kam.top=H;kam.near=.1;kam.far=100;kam.updateProjectionMatrix();const a=k*Math.PI/2+.4;kam.position.set(Math.sin(a)*40,0,Math.cos(a)*40);kam.lookAt(0,0,0);kam.updateMatrixWorld();
      sc.clear();for(const [c,g] of Object.entries(s.g)){const mm=c==='koruna'&&s.mapaK?mb:mt[c];mm.uniforms.co.value=co;const m=new T.Mesh(g,mm);m.frustumCulled=false;sc.add(m)}cil.viewport.set(i*w+2,k*h+2,w-4,h-4);cil.scissor.set(i*w,k*h,w,h);cil.scissorTest=true;r.setRenderTarget(cil);r.render(sc,kam)}});
    cil.scissorTest=false;cil.viewport.set(0,0,...vel)}
  r.setRenderTarget(null);r.setClearColor(pc,pa);r.autoClear=au;for(const m of Object.values(mt))m.dispose();return {barva:A.texture,normala:B.texture,roz}}

export function postavPorost({Q,foto,tx,plne,seznam}){
  const MAX=[5000,8000,15000,26000][Q],DAL=[420,700,1000,1500][Q],BL=[14,22,30,40][Q],MB=[14,30,54,90][Q];
  const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,1],3));g.setIndex([0,1,2,0,2,3]);
  const D=new Float32Array(MAX*4),E=new Float32Array(MAX*2),aD=new T.InstancedBufferAttribute(D,4),aE=new T.InstancedBufferAttribute(E,2);aD.setUsage(T.DynamicDrawUsage);aE.setUsage(T.DynamicDrawUsage);g.setAttribute('aD',aD);g.setAttribute('aE',aE);g.instanceCount=0;
  const uni={fB:{value:foto.barva},fN:{value:foto.normala},roz:{value:foto.roz.map(q=>new T.Vector2(...q))}},VP=`attribute vec4 aD;attribute vec2 aE;varying vec2 vF;varying vec4 vI;uniform vec2 roz[${DR}];uniform vec3 uOko;`;
  // aD = x, z, velikost, druh; aE = náhoda, y paty
  const natoc=(oko)=>`vec2 rz=roz[int(aD.w+.5)]*aD.z*mix(1.,.62,uRok);vec2 kO=${oko};kO/=max(1e-4,length(kO));vec3 pr=vec3(kO.y,0.,-kO.x);transformed=vec3(aD.x,aE.y,aD.y)+pr*position.x*rz.x+vec3(0.,1.,0.)*position.y*rz.y;
    {float q=position.y*position.y;transformed.xz+=vec2(sin(uCas*.9+aD.x*.7),cos(uCas*.8+aD.y*.4))*q*.12;}
    float st=step(.5,fract(aE.x*7.));vF=vec2((aD.w+(aE.x>.5?uv0(position.x):1.-uv0(position.x)))/${DR}.,(position.y+st)*.5);vI=vec4(aE.x,kO,position.y);`;
  const m=latka('stromy',{kvalita:Q,levny:true,propust:.55,okoliK:.8,dvoj:true,uni,vPars:VP+'float uv0(float x){return clamp(x+.5,.006,.994);}',vTelo:natoc('uOko.xz-vec2(aD.x,aD.y)'),pars:'varying vec2 vF;varying vec4 vI;uniform sampler2D fB,fN;'+GLSL_OD,
    telo:`vec4 t=texture2D(fB,vF);vec2 fw=fwidth(vF)*vec2(2048.,1024.);if(t.a*(1.+.35*max(0.,log2(max(fw.x,fw.y)))*.35)<.42)discard;vec3 n=texture2D(fN,vF).xyz/max(.3,t.a)*2.-1.;vec3 R=vec3(vI.z,0.,-vI.y);float zr=vI.x>.5?1.:-1.;gN=normalize(R*n.x*zr+vec3(0.,1.,0.)*(n.y+.35)+vec3(vI.y,0.,vI.z)*n.z);
      vec3 b=t.rgb/max(.3,t.a);b*=b;float lis=smoothstep(.0,.05,max(b.r,b.g)-b.b);bool bor=vF.x>.8;vec3 od=bor?vec3(.8,.95,.8):mix(odstin(vI.x),vec3(.44,.92,.42),uRok);b*=mix(vec3(1.),od,lis);b*=.82+.36*fract(vI.x*13.);{float ch=S1(vF*vec2(17.,7.)+vI.x*3.).g;b*=mix(1.,.45+1.1*ch,lis);}diffuseColor.rgb=b;gAO=mix(.35,1.,smoothstep(.0,.75,vI.w));`});
  const sit=new T.Mesh(g,m);sit.frustumCulled=false;sit.name='stromy';sit.receiveShadow=true;sit.castShadow=true;
  const hl=(jm)=>{const h=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});h.onBeforeCompile=s=>{Object.assign(s.uniforms,uni,mu,{uCas:spolecne.uCas});s.vertexShader='uniform float uCas,uRok;uniform vec3 uSlunce;'+VP+'float uv0(float x){return clamp(x+.5,.006,.994);}\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+natoc('uSlunce.xz'));s.fragmentShader='varying vec2 vF;varying vec4 vI;uniform sampler2D fB;\n'+s.fragmentShader.replace('#include <map_fragment>','if(texture2D(fB,vF).a<.42)discard;')};h.customProgramCacheKey=()=>'mestoStrom'+jm;return h};
  sit.customDepthMaterial=hl('a');
  const dalSit=new T.Mesh(g,hl('b'));dalSit.frustumCulled=false;
  // plné stromy poblízku
  const BI=new T.Color(1,1,1),plneG=new T.Group(),plneM=plne.map(casti=>Object.values(casti).map(({g,m,h,jm})=>{const q=new T.InstancedMesh(g,m,MB);q.count=0;q.frustumCulled=false;q.castShadow=q.receiveShadow=true;q.customDepthMaterial=h;q.name='strom.'+jm;q.instanceMatrix.setUsage(T.DynamicDrawUsage);if(jm==='koruna'){for(let i=0;i<MB;i++)q.setColorAt(i,BI);q.instanceColor.setUsage(T.DynamicDrawUsage)}plneG.add(q);return q}));
  let kde=[1e9,1e9],rok=0,kmeny=[];const M=new T.Matrix4(),V=new T.Vector3(),S=new T.Vector3(),Qa=new T.Quaternion(),Os=new T.Vector3(0,1,0);
  function aktualizuj(x,z,r1986,vodaV,pevne=false){
    if(!pevne&&rok===r1986&&Math.hypot(x-kde[0],z-kde[1])<(Q>1?3:4))return false;kde=[x,z];rok=r1986;kmeny=[];
    const bl=seznam.bunky.map(b=>[Math.hypot(b.x-x,b.z-z),b]).filter(q=>q[0]<DAL+46).sort((a,b)=>a[0]-b[0]);let n=0;const poc=plneM.map(()=>0),bliz=[];
    for(const [d,b] of bl){if(n>=MAX)break;const l=b.l,krok=d<190?1:d<420?2:d<800?4:7,zv=krok===1?1:krok===2?1.18:krok===4?1.45:1.8;
      for(let i=0;i<l.length&&n<MAX;i+=6){if(r1986&&!l[i+5])continue;if(krok>1&&!r1986&&(i/6|0)%krok)continue;const e=l[i],f=l[i+1],q=Math.hypot(e-x,f-z);if(q<BL+4)bliz.push([q,l,i]);
        if(q<BL)continue;D[n*4]=e;D[n*4+1]=f;D[n*4+2]=l[i+2]*zv;D[n*4+3]=l[i+3];E[n*2]=l[i+4];E[n*2+1]=teren(vodaV(e,f))-.12;n++}}
    bliz.sort((a,b)=>a[0]-b[0]);for(const [q,l,i] of bliz){if(q>=BL)break;const k=l[i+3],p=plneM[k],c=poc[k];kmeny.push([l[i],l[i+1],.10+.12*l[i+2]]);
        if(c>=MB){if(n<MAX){D[n*4]=l[i];D[n*4+1]=l[i+1];D[n*4+2]=l[i+2];D[n*4+3]=k;E[n*2]=l[i+4];E[n*2+1]=ZEM-.12;n++}continue}
        poc[k]++;const v=l[i+2]*(r1986?.62:1);M.compose(V.set(l[i],teren(vodaV(l[i],l[i+1]))-.06,l[i+1]),Qa.setFromAxisAngle(Os,l[i+4]*6.28),S.set(v,v,v));const od=k===4?[.8,.95,.8]:r1986?[.44,.92,.42]:odstin(l[i+4]),jas=.82+.36*(l[i+4]*13%1);BI.setRGB(od[0]*jas,od[1]*jas,od[2]*jas);for(const m of p){m.setMatrixAt(c,M);if(m.instanceColor)m.setColorAt(c,BI)}}
    plneM.forEach((p,k)=>p.forEach(m=>{m.count=poc[k];m.visible=poc[k]>0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}));
    g.instanceCount=n;aD.needsUpdate=aE.needsUpdate=true;return true}
  // tráva a podrost kolem chodce: mřížka se posouvá s kamerou přímo ve vrcholech
  const pas=(jm,pocet,L,vyska,map,uvw,husta)=>{
    const P=[],N=[],U=[],I=[],K=husta?3:2;for(let k=0;k<K;k++){const a=k*Math.PI/K,x=Math.cos(a)*.5,z=Math.sin(a)*.5;P.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z);for(let i=0;i<4;i++)N.push(0,1,0);const [a0,a1,b0,b1]=uvw;U.push(a0,b1,a1,b1,a1,b0,a0,b0);I.push(...[0,1,2,0,2,3].map(i=>i+k*4))}
    const q=new T.InstancedBufferGeometry();q.setAttribute('position',new T.Float32BufferAttribute(P,3));q.setAttribute('normal',new T.Float32BufferAttribute(N,3));q.setAttribute('uv',new T.Float32BufferAttribute(U,2));q.setIndex(I);
    let s=jm.length*7919;const nh=()=>(s=s*16807%2147483647)/2147483647,O=new Float32Array(pocet*4);for(let i=0;i<O.length;i++)O[i]=nh();q.setAttribute('aO',new T.InstancedBufferAttribute(O,4));q.instanceCount=pocet;
    const mt=latka(jm,{kvalita:Q,levny:!husta||Q<2,propust:.45,okoliK:husta?.72:.6,dvoj:true,uni:{mp:{value:map},L:{value:L}},vPars:`attribute vec4 aO;uniform vec3 uOko,uRam;uniform float L;uniform sampler2D maska,porost;varying vec4 vT;varying vec2 vQ;${TEREN}`,
      vTelo:`vec2 c=uOko.xz+mod(aO.xy*L-uOko.xz,vec2(L))-L*.5;vec2 mk=(c-uRam.xy)/(2.*uRam.z)+.5;vec4 M=textureLod(maska,mk,0.),Ps=textureLod(porost,mk,0.);float a=(M.r-.502)*15.94,s=(M.g-.502)*15.94,dd=M.b*15.94,cs=(M.a-.502)*15.94,vo=(Ps.b-.502)*63.75;float d=length(c-uOko.xz)/(L*.5);
        float skv=smoothstep(${husta?'-.6,.7':'.8,2.'},min(min(a,s),cs+.3));${husta?'skv=max(skv,step(.90,aO.w)*.55*step(uRok,.5));':''}skv*=step(${husta?'.12':'1.0'},dd)*smoothstep(${husta?'1.5,4.':'2.,6.'},vo)*mix(1.,${husta?'.28':'0.'},uRok);
        ${husta?'':'skv*=smoothstep(1.2,3.,length(c-uOko.xz));'}float v=(.45+.9*aO.z)*${vyska.toFixed(2)}*skv*smoothstep(1.,.72,d);if(c.x>-8.7&&c.x<20.6&&abs(c.y)<12.7)v=0.;vec3 kp=vec3(cos(aO.w*6.28)*position.x-sin(aO.w*6.28)*position.z,position.y,sin(aO.w*6.28)*position.x+cos(aO.w*6.28)*position.z)*v*vec3(${husta?'1.7,1.,1.7':'1.5,1.,1.5'});
        kp.x+=position.y*position.y*.10*v*sin(uCas*1.7+c.x*2.+c.y);transformed=v<.03?vec3(0.,-99.,0.):vec3(c.x,teren(vo)-.03,c.y)+kp;vT=vec4(aO.zw,position.y,Ps.g);vQ=uv;`,
      pars:'uniform sampler2D mp;varying vec4 vT;varying vec2 vQ;',telo:`${husta?'vec4 t=texture2D(mp,vQ);vec2 fw=fwidth(vQ)*512.;':'float ku=vT.x*6.28;vec2 kq=mat2(cos(ku),sin(ku),-sin(ku),cos(ku))*(vQ*vec2(2.6,2.))+vT.xy*3.,q0=vQ*2.-vec2(1.,.75);vec4 t=textureGrad(mp,vec2(.12,.02)+fract(kq)*vec2(.28,.66),dFdx(kq)*vec2(.28,.66),dFdy(kq)*vec2(.28,.66));vec2 fw=fwidth(kq)*180.;float ob=length(q0*vec2(1.,.92));if(ob+.42*S1(vQ*.9+vT.xy).r>1.12)discard;'}if(t.a*(1.+.3*max(0.,log2(max(fw.x,fw.y))))<.42)discard;vec3 b=t.rgb;b*=mix(${husta?'mix(vec3(.75,.78,.42),vec3(1.05,.92,.60),vT.y)':'mix(vec3(.42,.52,.27),vec3(.66,.47,.24),step(.62,vT.y))'},vec3(.5,.8,.35),uRok);diffuseColor.rgb=b*(.7+.5*vT.x);gN=${husta?'vec3(0.,1.,0.)':'normalize(vec3(sin(vQ.x*19.+vT.x*9.),.9,cos(vQ.y*17.+vT.y*9.))+.8*normalize(cameraPosition-vSvet))'};${husta?'':'diffuseColor.rgb*=.4+1.2*S1(vQ*3.1+vT.x).g;'}gAO=mix(.38,1.,vT.z)*(1.-.35*vT.w*(1.-uRok));`});
    const h=new T.Mesh(q,mt);h.frustumCulled=false;h.receiveShadow=true;h.name=jm;return h};
  const trava=pas('travaV',[1600,4200,9000,16000][Q],[30,38,48,60][Q],.62,tx.trava,[0,1,.05,.99],true),kere=pas('kere',[180,420,800,1300][Q],[80,96,120,140][Q],1.9,tx.koruna,[0,1,0,1],false);
  return {sit,dalSit,plneG,trava,kere,aktualizuj,get kmeny(){return kmeny},get pocet(){return g.instanceCount},hned(){kde=[1e9,1e9]}}
}
