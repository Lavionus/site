// Pripjať (Opus 5.6) – skutečné město kolem školy. Data: © přispěvatelé OpenStreetMap (ODbL), převod tools/pripjat/mesto_data.py.
// Škola z příběhu je smyšlená a stojí v severozápadním rohu skutečné Školy č. 3; ostatní domy, ulice, plochy i voda jsou podle mapy.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {mu,ZEM,teren,latka,Dily} from './latky.js';
import {postavBudovy,uvnitr} from './budovy.js';
import {postavZem,postavPloty} from './povrch.js';
import {rozmisti,vyfot,postavPorost,nactiStromy,pripravStromy} from './porost.js';
import {postavPamatky} from './pamatky.js';
import {SNIMKY,MISTA2} from '../hra/pribeh.js';
import {nastavModely} from '../domy/nabytek.js';
import {MISTA_MESTA,stanoviste} from './mista.js';
import {nactiUlice,vytvorUlice,podKusy,prekazky} from './ulice.js';

const CESTA=new URL('.',import.meta.url).href,{min,max,hypot,floor,abs}=Math;
export const SKOLA=[-8.4,20.35,-12.4,12.4], SCHODY=[9.3,12.3,-15.1,-13.6];       // vnější obrys školní scény, venkovní schody u severních dveří
const PESINA=[[10.8,-13],[11.5,-22],[16,-33]];                                    // od dveří ke skutečné slepé příjezdové cestě

async function json(j){const o=await fetch(CESTA+j);if(!o.ok)throw new Error(j+' '+o.status);let b=await o.arrayBuffer();const u=new Uint8Array(b);if(u[0]===31&&u[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();return JSON.parse(new TextDecoder().decode(b))}
async function pruhy(j){ // tři šedé pruhy pod sebou → jedna textura
  const o=await fetch(CESTA+j);if(!o.ok)throw new Error(j+' '+o.status);const b=await createImageBitmap(await o.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'}),n=b.width,c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d',{willReadFrequently:true}),D=new Uint8Array(n*n*4);
  for(let k=0;k<3;k++){x.drawImage(b,0,k*n,n,n,0,0,n,n);const d=x.getImageData(0,0,n,n).data;for(let i=0;i<n*n;i++)D[i*4+k]=d[i*4]}return {n,D}}
const texM=({n,D})=>{const t=new T.DataTexture(D,n,n,T.RGBAFormat,T.UnsignedByteType);t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t};
export const nactiMesto=()=>Promise.all([json('mesto.json.gz'),pruhy('maska.webp'),pruhy('porost.webp'),nactiStromy(),nactiNabytek(),nactiUlice()]);
// nábytek z Blenderu; když se nenačte, domy se zařídí jednoduššími skládanými tvary
const nactiNabytek=async()=>{try{const o=await fetch(new URL('../domy/nabytek.bin.gz',import.meta.url));if(!o.ok)throw new Error('nabytek '+o.status);let b=await o.arrayBuffer();const u=new Uint8Array(b);if(u[0]===31&&u[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();nastavModely(b)}catch(e){console.warn(e)}};

export function vytvorMesto(c,[data,maska,porost,stromy,,ul]){
  const {r,svet,Q,tx}=c,[sx,sz]=data.stred,R=data.r,ko=new T.Group();ko.name='mesto';
  // stezka z porostu do čtvrtého kanálu masky
  {const n=maska.n,m=porost.n;for(let j=0;j<n;j++)for(let i=0;i<n;i++)maska.D[(j*n+i)*4+3]=porost.D[((j*m/n|0)*m+(i*m/n|0))*4];
   const kresliP=(x,z)=>{let d=99;for(let k=0;k<PESINA.length-1;k++){const [a,b]=PESINA[k],[e,f]=PESINA[k+1],t=max(0,min(1,((x-a)*(e-a)+(z-b)*(f-b))/((e-a)**2+(f-b)**2)));d=min(d,hypot(a+(e-a)*t-x,b+(f-b)*t-z))}return d};
   for(let z=-40;z<-8;z++)for(let x=0;x<28;x++){const d=kresliP(x+.5,z+.5)-.8,i=((floor(z-sz+R))*n+floor(x-sx+R))*4+3;maska.D[i]=min(maska.D[i],max(0,min(255,128+d*16)))}}
  // výhled ze stanovišť zůstává bez stromů a keřů: kruh kolem člověka a klín před ním; kolem předmětů hry je sešlapaná tráva
  const vyhledy=[...Object.values(SNIMKY).map(o=>[...o.k,1]),...Object.keys(MISTA_MESTA).filter(k=>!MISTA_MESTA[k].strecha).map(k=>{const q=stanoviste(k);return [q.x,q.z,q.u]})].map(k=>[k[0],k[1],-Math.sin(k[2]),-Math.cos(k[2])]),vyhled=(x,z,dal=24)=>vyhledy.some(([a,b,p,q])=>{const e=x-a,f=z-b,d=hypot(e,f),v=e*p+f*q;return d<3.5||v>0&&v<dal&&abs(e*q-f*p)<1.2+v*.5});
  {const n=maska.n,hodn=(x,z,v)=>{const i=((floor(z-sz+R))*n+floor(x-sx+R))*4+3;maska.D[i]=min(maska.D[i],v)};for(const [a,b] of vyhledy)for(let z=-40;z<=40;z++)for(let x=-40;x<=40;x++)if(vyhled(a+x,b+z,38))hodn(a+x,b+z,140);
   for(const p of Object.values(MISTA2))if(p)for(let z=-2;z<=2;z++)for(let x=-2;x<=2;x++)if(hypot(x,z)<2.3)hodn(p[0]+x,p[2]+z,114);
   // pod vraky a kiosky tráva neprorůstá, na hřištích a kolem laviček je nižší
   if(ul)podKusy(ul.kusy.filter(q=>/^(auto|autobus|nakladak|dodavka|kvas|kiosek|zastavka|dvur4|dvur5|prumysl[0-4]|tabor0)/.test(q.k)),.1,(x,z)=>hodn(x+.5,z+.5,114));if(ul)podKusy(ul.kusy.filter(q=>/^(hriste|dvur|nepor|sport[01]|tabor1|prumysl5|strom)/.test(q.k)),.5,(x,z)=>hodn(x+.5,z+.5,121));if(ul)podKusy(ul.kusy,1.7,(x,z)=>hodn(x+.5,z+.5,134))}
  const cti=(M,k,o,s)=>(x,z)=>{const f=M.n/(2*R),a=max(0,min(M.n-1.001,(x-sx+R)*f-.5)),b=max(0,min(M.n-1.001,(z-sz+R)*f-.5)),i=a|0,j=b|0,u=a-i,v=b-j,q=(j*M.n+i)*4+k,D=M.D,w=M.n*4;return ((D[q]*(1-u)+D[q+4]*u)*(1-v)+(D[q+w]*(1-u)+D[q+w+4]*u)*v-o)/s};
  const asf=cti(maska,0,128,16),des=cti(maska,1,128,16),dum=cti(maska,2,0,16),cst=cti(maska,3,128,16),les=cti(porost,1,0,255),vodaR=cti(porost,2,128,4),vRam=(x,z)=>abs(x-sx)<R-1&&abs(z-sz)<R-1,vodaV=(x,z)=>vRam(x,z)?vodaR(x,z):40;
  mu.maska.value=texM(maska);mu.porost.value=texM(porost);mu.uRam.value.set(sx,sz,R);
  const hash=(a,b)=>{const s=Math.sin(a*127.1+b*311.7+13.7)*43758.5453;return s-floor(s)};

  const bud=postavBudovy(data,{Q}),{zem,voda}=postavZem(data,{Q,tx,vodaV,skola:SKOLA}),ploty=postavPloty(data,{Q,volnaSkola:(a,b,e,f)=>{const x=(a+e)/2,z=(b+f)/2;return min(vodaV(a,b),vodaV(e,f))<2||x>SKOLA[0]-3&&x<SKOLA[1]+3&&z>SKOLA[2]-4&&z<SKOLA[3]+3||hypot(x-11,z+68)<3}}),pam=postavPamatky(data,{Q,vodaV,tx});
  ko.add(zem,voda,ploty.sit,pam.ko);for(const b of bud.bloky){ko.add(b.dum,...b.drobne);for(const m of [b.dum,...b.drobne])m.receiveShadow=true}
  // schody ke dveřím školy
  {const d=new Dily(),[a,b,z0,z1]=SCHODY,w=b-a,x=(a+b)/2;d.box(w,.9,1.2,0x9a968b,x,-.46,(z1-12.4)/2);for(let i=0;i<4;i++)d.box(w,.9,.3,0x9a968b,x,-.63-i*.172,z1-.15-i*.3);d.box(w+.5,.1,1.9,0x8f8b80,x,2.95,-13.3);const m=new T.Mesh(d.hotovo(),bud.materialKusy);m.castShadow=m.receiveShadow=true;m.name='schody';ko.add(m)}

  const plno=new Set();if(ul)podKusy(ul.kusy,1.1,(x,z)=>plno.add(x*4096+z));
  const seznam=rozmisti(data,{asf,des,dum,cst,les,vodaV,hash,mimo:(x,z)=>plno.has(floor(x)*4096+floor(z))||vyhled(x,z)||x>SKOLA[0]-2.2&&x<SKOLA[1]+2&&z>SKOLA[2]-2.2&&z<SKOLA[3]+2||pam.kruhy.some(([a,b,q])=>abs(a-x)<q+1.6&&abs(b-z)<q+1.6)});
  const druhy=pripravStromy(stromy,c);
  const foto=vyfot(r,druhy,tx,{vel:Q?[4096,2048]:[2048,1024]}),por=postavPorost({Q,foto,tx,plne:druhy.map(s=>s.plne),seznam});ko.add(por.sit,por.plneG,por.trava,por.kere,por.padani);
  // pořadí kreslení: domy → stromy → tráva → zem → obloha, ať se zakryté plochy nepočítají zbytečně
  for(const [m,o] of [[ploty.sit,4],[por.sit,3.5],[por.kere,3.6],[por.trava,3.8],[zem,4.5],[voda,4.6]])m.renderOrder=o;por.plneG.traverse(m=>{m.renderOrder=3.4});pam.ko.traverse(m=>{m.renderOrder=3});for(const b of bud.bloky)for(const m of [b.dum,...b.drobne])m.renderOrder=3;
  svet.add(ko);

  // ---------- srážky ----------
  const HC=8,sit=new Map(),dej=(x,z,o)=>{const k=floor(x/HC)*4096+floor(z/HC);let l=sit.get(k);if(!l)sit.set(k,l=[]);l.push(o)};
  const usecka=u=>{const [a,b,e,f]=u,n=max(1,Math.ceil(hypot(e-a,f-b)/2)),vid=new Set();for(let i=0;i<=n;i++){const x=a+(e-a)*i/n,z=b+(f-b)*i/n;for(const [p,q] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]){const k=floor((x+p)/HC)*4096+floor((z+q)/HC);if(vid.has(k))continue;vid.add(k);dej(x+p,z+q,u)}}};
  const [ax,bx,az,bz]=SKOLA;for(const u of [...bud.usecky,...ploty.usecky,...pam.usecky,[ax,az,10.1,az],[11.5,az,bx,az],[bx,az,bx,bz],[bx,bz,ax,bz],[ax,bz,ax,az],[10.07,-12.4,10.07,-13.05],[11.53,-12.4,11.53,-13.05],[SCHODY[0],-12.4,SCHODY[0],-14.4],[SCHODY[1],-12.4,SCHODY[1],-14.4]])usecka(u);
  for(const k of pam.kruhy)dej(k[0],k[1],k.length===3?[...k]:k);
  // věci v ulicích: j = jen dnes (v roce 1986 tu nejsou), clona = výška, do které je přes ně nevidět
  if(ul)for(const q of ul.kusy){const o=prekazky(q.k,q.x,q.z,q.u),z={vec:1,kus:q,dnes:!!q.D.dnes,clona:/^(autobus|nakladak|dodavka|kiosek|zastavka|tabule1)/.test(q.k)?3:/^(auto|kvas|dvur[45]|zataras1|tabor0)/.test(q.k)?1.15:.4};for(const u of o.usecky)usecka(Object.assign(u,z));for(const k of o.kruhy)dej(k[0],k[1],Object.assign(k,z))}
  const neplati=u=>u.kus?.pryc||u.dnes&&mu.uRok.value>.5;
  function vytlac(p,ro=.3,bezVeci=false){ // odsune chodce od zdí, plotů, kmenů a věcí v ulicích
    for(let it=0;it<3;it++){let hnul=false;const i=floor(p.x/HC),j=floor(p.z/HC);
      const o=u=>{if(u.vec&&(bezVeci||neplati(u)))return;let x,z,q=ro;if(u.length===3){x=u[0];z=u[1];q+=u[2]}else{const [a,b,e,f]=u,ex=e-a,ez=f-b,t=max(0,min(1,((p.x-a)*ex+(p.z-b)*ez)/(ex*ex+ez*ez||1)));x=a+ex*t;z=b+ez*t}
        const dx=p.x-x,dz=p.z-z,d=hypot(dx,dz);if(d<q&&d>1e-6){p.x=x+dx/d*q;p.z=z+dz/d*q;hnul=true}};
      for(const l of [sit.get(i*4096+j),sit.get((i+1)*4096+j),sit.get((i-1)*4096+j),sit.get(i*4096+j+1),sit.get(i*4096+j-1)])if(l)for(const u of l)o(u);
      for(const k of por.kmeny)if(abs(k[0]-p.x)<1&&abs(k[1]-p.z)<1)o(k);if(!hnul)break}}
  // stojí mezi dvěma body něco vyššího než vys? (vozy, kiosky, zastávky)
  function clona(x0,z0,x1,z1,vys=1.2){const L=hypot(x1-x0,z1-z0),n=max(1,Math.ceil(L/4)),vid=new Set();for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*i/n;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){if(a&&b)continue;const k=(floor(x/HC)+a)*4096+floor(z/HC)+b;if(vid.has(k))continue;vid.add(k);for(const u of sit.get(k)||[]){if(!u.clona||u.clona<vys||u.length!==4||neplati(u))continue;
      const [p,q,r_,s]=u,ex=x1-x0,ez=z1-z0,fx=r_-p,fz=s-q,d=ex*fz-ez*fx;if(abs(d)<1e-6)continue;const t=((p-x0)*fz-(q-z0)*fx)/d,v=((p-x0)*ez-(q-z0)*ex)/d;if(t>0&&t<1&&v>=0&&v<=1)return true}}}return false}
  const volno=(x,z,ro=.4)=>{const q={x,z};vytlac(q,ro);return hypot(q.x-x,q.z-z)<.02};
  const vSkole=(x,z)=>x>ax&&x<bx&&z>az&&z<bz;
  function vyska(x,z){const [a,b,z0,z1]=SCHODY;if(x>a-.1&&x<b+.1&&z<az+.01&&z>z0-.3)return z>z1?0:max(ZEM,(z-z1)/1.35*.86);return teren(vodaV(x,z))}
  const vDome=(x,z)=>bud.strechy.some(s=>uvnitr(s.P,x,z)&&!s.D.some(D=>uvnitr(D,x,z)));
  const OKRAJ=R-40,smiVen=(x,z)=>abs(x-sx)<OKRAJ&&abs(z-sz)<OKRAJ&&vodaV(x,z)>-1.2;
  function povrch(x,z){return asf(x,z)<0||des(x,z)<0?'beton':vodaV(x,z)<1?'voda':'trava'}

  const ulice=ul?vytvorUlice(ul,{Q,vyska}):null;if(ulice)ko.add(ulice.ko);

  // ---------- vzdálená stínová mapa ----------
  const DR=[1024,1536,2048,3072][Q],rtD=new T.WebGLRenderTarget(DR,DR,{depthBuffer:true,minFilter:T.NearestFilter,magFilter:T.NearestFilter}),scD=new T.Scene(),kD=new T.OrthographicCamera(-1,1,1,-1,1,2600),mD=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}),SI=[330,420,520,620][Q];
  for(const b of bud.bloky)scD.add(new T.Mesh(b.dum.geometry,mD));scD.add(por.dalSit);mu.mapaDal.value=rtD.texture;let kdeD=null;const smD=new T.Vector3();
  function stinDal(x,z,smer,sila){if(sila<=0){return false}if(kdeD&&hypot(x-kdeD[0],z-kdeD[1])<SI*.28&&smD.distanceTo(smer)<.004&&kdeD[2]===mu.uRok.value)return false;
    kdeD=[x,z,mu.uRok.value];smD.copy(smer);kD.left=kD.bottom=-SI;kD.right=kD.top=SI;kD.position.set(x,0,z).addScaledVector(smer,1300);kD.up.set(0,1,0);kD.lookAt(x,0,z);kD.updateProjectionMatrix();kD.updateMatrixWorld();
    const cc=r.getClearColor(new T.Color),ca=r.getClearAlpha(),oko=mu.uOko.value;r.setRenderTarget(rtD);r.setClearColor(0xffffff,1);r.clear();r.render(scD,kD);r.setRenderTarget(null);r.setClearColor(cc,ca);
    mu.maDal.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(kD.projectionMatrix).multiply(kD.matrixWorldInverse);mu.uDal.value=1;return true}

  let venku=null;
  // 1 = hluboko v porostu daleko od domů i cest, 0 = mezi domy
  const divoko=(x,z)=>{const l=min(1,les(x,z)*1.4);if(l<.1)return 0;let n=0;for(let i=0;i<8;i++){const a=x+Math.sin(i*.785)*24,b=z+Math.cos(i*.785)*24;n+=dum(a,b)>13&&asf(a,b)>1.5?1:0}return l*n/8};
  const api={data,ko,znacne:data.znacne,strechy:bud.strechy,materialKusy:bud.materialKusy,vyska,vytlac,volno,clona,ulice,vSkole,vDome,smiVen,povrch,vodaV,asf,des,dum,les,divoko,stinDal,seznam,porost:por,foto,uvnitr,
    get rok(){return mu.uRok.value},
    nastavRok(v){mu.uRok.value=v?1:0;pam.rok(!!v);por.hned();kdeD=null},
    // stíny od domů a stromů jen venku; uvnitř školy je světlo zapečené bez nich
    rezim(v){if(v===venku)return;venku=v;for(const b of bud.bloky){b.dum.castShadow=v;for(const m of b.drobne)m.castShadow=v}pam.ko.traverse(m=>{if(m.isMesh&&!/elektr|sarko|komin/.test(m.name))m.castShadow=v});por.sit.castShadow=v;ploty.sit.castShadow=v;for(const m of por.plneG.children)m.castShadow=true},
    aktualizuj(oko,smer,jas,zen,hor,sj,venkuJe){
      mu.uOko.value.copy(oko);mu.uSlunce.value.copy(smer);mu.zen.value.copy(zen);mu.hor.value.copy(hor);mu.uSlJas.value.copy(sj);
      let zm=por.aktualizuj(oko.x,oko.z,mu.uRok.value>.5,vodaV);if(ulice&&venkuJe)zm=ulice.aktualizuj(oko.x,oko.z,mu.uRok.value>.5,oko.y>12)||zm;api.rezim(venkuJe);if(jas>0)stinDal(oko.x,oko.z,smer,jas);
      const vys=oko.y>12;for(const b of bud.bloky){const d=hypot(b.stred.x-oko.x,b.stred.z-oko.z)-b.R;for(const m of b.drobne)m.visible=d<(m.name==='balkony'?(vys?520:260):vys?300:140)}
      por.trava.visible=por.kere.visible=oko.y<9;por.padani.visible=venkuJe&&oko.y<16&&mu.uRok.value<.5&&mu.uDum.value<0;return zm},
    zrus(){svet.remove(ko)}};
  return api}
