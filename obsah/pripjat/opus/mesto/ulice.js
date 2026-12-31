// Pripjať (Opus 5.6) – věci v ulicích: vraky, hřiště, zastávky, kiosky, zátarasy, odpad, popadané stromy, přechody a malby na zdech.
// Tvary jsou z Blenderu (tools/pripjat/ulice.py), polohy z tools/pripjat/ulice_data.mjs (OpenStreetMap a doplněné). Blízké kusy se slévají po čtvercích do společných sítí.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka,mu,ZEM} from './latky.js';
import {rozbal} from '../domy/nabytek.js';
import {DRUHY,PALETY,naSvet,prekazky,polomer} from './ulice_druhy.js';
const {sin,cos,floor,hypot,max,min,abs,PI}=Math;

const rozbalGz=async(j,co)=>{const o=await fetch(new URL(j,import.meta.url));if(!o.ok)throw new Error(j+' '+o.status);let b=await o.arrayBuffer();const u=new Uint8Array(b);if(u[0]===31&&u[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();return co==='json'?JSON.parse(new TextDecoder().decode(b)):b};
const obraz=j=>fetch(new URL(j,import.meta.url)).then(o=>{if(!o.ok)throw new Error(j+' '+o.status);return o.blob()}).then(b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'}));
// bez těchto souborů zůstanou ulice prázdné, hra jede dál
export async function nactiUlice(){try{const [b,d,m]=await Promise.all([rozbalGz('ulice.bin.gz'),rozbalGz('ulice.json.gz','json'),obraz('malby.webp').catch(()=>null)]);return {modely:rozbal(b),kusy:rozlozUlice(d),prechody:d.prechody,malby:d.malby,obraz:m}}catch(e){console.warn('ulice',e);return null}}
export function rozlozUlice(d){const o=[];for(let i=0;i<d.l.length;i+=5){const k=d.jmena[d.l[i]],x=d.l[i+1]/20,z=d.l[i+2]/20;o.push({k,x,z,u:d.l[i+3]/100,sem:d.l[i+4],D:DRUHY[k],id:'u_'+d.l[i+1]+'_'+d.l[i+2]})}return o}
// čtverečky po metru, kde nesmí růst stromy; f(x,z,kus) navíc pro sešlapanou trávu
export function podKusy(kusy,okraj,f){for(const q of kusy){const D=q.D,o=D.o||(D.steny?D.steny.reduce((a,s)=>[min(a[0],s[0],s[2]),max(a[1],s[0],s[2]),min(a[2],s[1],s[3]),max(a[3],s[1],s[3])],[9,-9,9,-9]):D.r?[-D.r,D.r,-D.r,D.r]:null);if(!o)continue;const R=polomer(q.k)+okraj+1,c=cos(q.u),s=sin(q.u);
  for(let z=floor(q.z-R);z<=q.z+R;z++)for(let x=floor(q.x-R);x<=q.x+R;x++){const e=x+.5-q.x,g=z+.5-q.z,a=e*c-g*s,b=e*s+g*c;if(a>o[0]-okraj&&a<o[1]+okraj&&b>o[2]-okraj&&b<o[3]+okraj)f(x,z,q)}}}

const TELO=`
vec3 K=pow(vK.rgb,vec3(2.2)),q=vSvet,c=K;float kod=floor(vK.a*255.+.5),m=mod(kod,8.),rv=floor(kod/8.)/3.,st=1.-uRok,nahore=smoothstep(.55,.92,gN.y),vys=q.y-(${ZEM.toFixed(2)}),w=max(fwidth(q.x)+fwidth(q.z),fwidth(q.y)),vy=0.,lesk=0.;
vec2 pp=naPlochu();vec4 n1=S1((q.xz+q.yy)*.31),n2=S1(pp*1.1);float od=n1.r*.5+n2.r*.5;
float vr=m<1.5?F_REZ:m<2.5?F_LATKA:m<3.5?F_SUT:m<4.5?F_BETON:m<6.5?F_NATERC:F_DREVO;vec4 f=FO(vr,pp/(m>1.5&&m<2.5?.5:1.15));
if(m<1.5){ // nátěr a kov: vybledlá barva, rez od spodních hran a z míst, kde drží voda
  float mira=(m<.5?.34:.50)+.26*rv,r=st*smoothstep(1.02-mira,1.12-mira,od+.42*(1.-f.a)*.6+.16*exp(-vys*2.2)+.05*nahore),sed=dot(K,vec3(.3,.6,.1));
  c=mix(K,mix(vec3(sed),K,.72)*(.58+.45*n2.b),st);c*=1.-.35*st*smoothstep(.50,.80,S2(vec2(pp.x*.7,q.y*.16)).g)*(1.-nahore);
  vec3 rz=mix(mix(vec3(.13,.052,.022),vec3(.27,.12,.052),n2.b),f.rgb*vec3(1.0,.72,.52),.45);c=mix(c,rz,r);vy=f.a*.0012*r-r*.0006;lesk=(1.-r)*mix(.55,1.,uRok)*(m<.5?1.:.6);}
else if(m<2.5){c=K*f.rgb*2.8;c=mix(c,vec3(.12,.11,.08),st*smoothstep(.45,.75,n1.g)*.5);vy=f.a*.0014;}
else if(m<3.5){c=K*(.65+.6*n2.b);}
else if(m<4.5){c=K*mix(vec3(1.),f.rgb*2.5,.85);c*=1.-.3*st*smoothstep(.45,.75,n1.g);vy=f.a*.0016;}
else if(m<5.5){float sp=st*smoothstep(.25,.80,n1.g*.55+n2.b*.45);vec3 V=normalize(cameraPosition-q);float fr=pow(1.-max(0.,dot(V,gN)),4.);c=mix(vec3(.012,.015,.016),vec3(.085,.080,.062),sp*.8);gEm+=obloha(reflect(-V,gN))*(.035+.50*fr)*(1.-.75*sp);}
else if(m<6.5){c=K*(.7+.5*n2.b);c=mix(c,vec3(.16,.14,.10),st*.45*exp(-vys*4.));}
else{c=K*mix(vec3(1.),f.rgb*2.9,.85);c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.05,1.,.92),st*.45);vy=f.a*.0012;}
if(lesk>0.){vec3 V=normalize(cameraPosition-q);gEm+=obloha(reflect(-V,gN))*lesk*(.018+.30*pow(1.-max(0.,dot(V,gN)),5.));}
// listí, mech a prach na vodorovných plochách, bláto u země
if(m<4.6||m>5.5||nahore>.5){float mech=step(.5,n1.b);vec4 h=FO(mix(F_HRABANKA,F_MECH,mech),q.xz/mix(1.3,.7,mech));float mm=st*nahore*smoothstep(.50,.72,n1.g*.62+h.a*.38+.05*rv);c=mix(c,h.rgb*mix(1.05,1.2,mech),mm*.92);vy=mix(vy,h.a*.012,mm);c=mix(c,vec3(.23,.21,.165),st*(1.-mm)*(.10+.22*nahore)*n2.g);}
c=mix(c,vec3(.115,.10,.075),st*.55*smoothstep(.45,.0,vys+n2.g*.18));
#if KVALITA>0
relief(vy,w);
#endif
c*=mix(1.,.72,uMokro*(1.-.5*nahore));diffuseColor.rgb=c;`;

const VRSTVY=[{od:200,do:999,cela:96,r:255},{od:100,do:200,cela:48,r:135},{od:0,do:100,cela:32,r:68}];
export function vytvorUlice(ul,{Q,vyska,uvolni=()=>{}}){
  const ko=new T.Group();ko.name='ulice';
  const mat=latka('ulice',{kvalita:Q,dvoj:true,vPars:'attribute vec4 aK;varying vec4 vK;',vTelo:'vK=aK;',pars:'varying vec4 vK;',telo:TELO});
  const vrstvy=VRSTVY.map(v=>({...v,r:v.r*[.7,.85,1,1.2][Q],bunky:new Map(),site:new Map()})),hledat=new Map(),lin=v=>[(v>>16&255)/128,(v>>8&255)/128,(v&255)/128];
  for(const q of ul.kusy){q.y=vyska(q.x,q.z)-.015;const v=vrstvy.find(v=>q.D.d>=v.od&&q.D.d<v.do),k=floor(q.x/v.cela)*4096+floor(q.z/v.cela);let l=v.bunky.get(k);if(!l)v.bunky.set(k,l=[]);l.push(q);if(q.D.s){const h=floor(q.x/16)*4096+floor(q.z/16);let o=hledat.get(h);if(!o)hledat.set(h,o=[]);o.push(q)}}
  const vrchy=new Map(),vse=new Map();for(const q of ul.kusy){const h=floor(q.x/16)*4096+floor(q.z/16),o=vse.get(h);if(o)o.push(q);else vse.set(h,[q])}const model=k=>{const m=/^(\D+)(\d+)$/.exec(k);return ul.modely.get(m[1])[+m[2]]};
  const barvy=q=>{const V=j=>j[(q.sem*7+3)%j.length],LA=[0x6b3a2c,0x4c5a3a,0x5a4a63,0x7a6238,0x3f5562];return [[1,1,1],lin(V(PALETY[q.D.lak||'drevo'])),lin(LA[q.sem%5]),lin(LA[(q.sem>>2)%5])]};
  function sit(kusy,rok){
    const l=kusy.filter(q=>!q.pryc&&!(rok&&q.D.dnes)).map(q=>[q,model(q.k)]);if(!l.length)return null;let nv=0,ni=0;for(const [,m] of l){nv+=m[0].length/3;ni+=m[3].length}
    const P=new Float32Array(nv*3),N=new Int8Array(nv*3),C=new Uint8Array(nv*4),I=nv>65535?new Uint32Array(ni):new Uint16Array(ni);let a=0,b=0;
    let x0=0,z0=0;for(const [q] of l){x0+=q.x/l.length;z0+=q.z/l.length}
    for(const [q,[p,n,k,i]] of l){const c=cos(q.u),s=sin(q.u),pal=barvy(q),rz=(1+q.sem%3)*8,n0=p.length/3;
      for(let v=0;v<n0;v++){const e=v*3,o=(a+v)*3,X=p[e]/2000,Z=p[e+2]/2000;P[o]=q.x-x0+X*c+Z*s;P[o+1]=q.y+p[e+1]/2000;P[o+2]=q.z-z0-X*s+Z*c;N[o]=n[e]*c+n[e+2]*s;N[o+1]=n[e+1];N[o+2]=-n[e]*s+n[e+2]*c;const h=v*4,g=(a+v)*4,t=pal[k[h+3]>>3];C[g]=min(255,k[h]*t[0]);C[g+1]=min(255,k[h+1]*t[1]);C[g+2]=min(255,k[h+2]*t[2]);C[g+3]=(k[h+3]&7)+rz}
      for(let j=0;j<i.length;j++)I[b+j]=i[j]+a;a+=n0;b+=i.length}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3,true));g.setAttribute('aK',new T.BufferAttribute(C,4,true));g.setIndex(new T.BufferAttribute(I,1));g.computeBoundingSphere();
    const m=new T.Mesh(g,mat);m.position.set(x0,0,z0);m.castShadow=m.receiveShadow=true;m.renderOrder=3;m.name='ulice';m.matrixAutoUpdate=false;m.updateMatrix();return m}
  // ---------- přechody a malby ----------
  const cary=(()=>{if(!ul.prechody.length)return null;const P=[],N=[],U=[],I=[];ul.prechody.forEach(([x,z,u,w],i)=>{for(const [a,b] of [[-2,-w/2],[2,-w/2],[2,w/2],[-2,w/2]]){const [X,Z]=naSvet(x,z,u,a,b);P.push(X,vyska(X,Z)+.012,Z);N.push(0,1,0);U.push(a,b)}I.push(i*4,i*4+2,i*4+1,i*4,i*4+3,i*4+2)});
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);
    const m=new T.Mesh(g,latka('prechody',{kvalita:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,vPars:'varying vec2 vQ;',vTelo:'vQ=uv;',pars:'varying vec2 vQ;',telo:`float w=fwidth(vQ.y),pr=smoothstep(.25+w,.25-w,abs(fract(vQ.y)-.5))*smoothstep(2.,1.94,abs(vQ.x));vec4 n=S1(vSvet.xz*.21),f=FO(F_NATER,vSvet.xz/1.3);float t=smoothstep(.40,.62,n.r*.6+f.a*.45),kr=mix(t*.62,1.,uRok);diffuseColor=vec4(vec3(.52,.51,.47)*(.75+.4*n.b),pr*kr*.9);`}));
    m.receiveShadow=true;m.name='prechody';m.renderOrder=4.7;return m})();if(cary)ko.add(cary);
  const malby=(()=>{if(!ul.malby.length||!ul.obraz)return null;const P=[],N=[],U=[],V=[],I=[];ul.malby.forEach(([k,x,z,u],i)=>{const nx=sin(u),nz=cos(u),ex=cos(u),ez=-sin(u),y=vyska(x+nx,z+nz)+.30,sl=k%4,ra=k>>2;for(const [a,b] of [[-1.05,-.35],[1.05,-.35],[1.05,2.25],[-1.05,2.25]]){P.push(x+ex*a+nx*.035,y+b,z+ez*a+nz*.035);N.push(nx,0,nz);U.push(a/1.4+.5,b/1.87);V.push((sl)/4,1-(ra+1)/3)}I.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3)});
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('aO',new T.Float32BufferAttribute(V,2));g.setIndex(I);
    const c=document.createElement('canvas');c.width=ul.obraz.width;c.height=ul.obraz.height;c.getContext('2d').drawImage(ul.obraz,0,0);const t=new T.CanvasTexture(c);t.anisotropy=4;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;
    const m=new T.Mesh(g,latka('malby',{kvalita:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uni:{ma:{value:t}},vPars:'attribute vec2 aO;varying vec2 vQ,vO;',vTelo:'vQ=uv;vO=aO;',pars:'uniform sampler2D ma;varying vec2 vQ,vO;',telo:`vec2 u=clamp(vQ,.004,.996);float a=smoothstep(.62,.38,textureGrad(ma,vO+u/vec2(4.,3.),dFdx(vQ)/vec2(4.,3.),dFdy(vQ)/vec2(4.,3.)).r);vec2 pp=naPlochu();vec4 n=S1(pp*.6),f=FO(F_NATER,pp/1.1);
      vec2 e=min(vQ-vec2(-.25,-.187),vec2(1.25,1.203)-vQ)*vec2(1.4,1.87);float ok=smoothstep(.02,.16,min(e.x,e.y)+(n.r-.5)*.5+(f.a-.5)*.12);a*=.95-.6*smoothstep(.50,.72,n.r*.5+(1.-f.a)*.5);   // očištěná omítka pod malbou, okraj roztřepený
      vec3 zed=FO(F_OMITKA,pp/2.1).rgb*(.72+.4*n.b);diffuseColor=vec4(mix(zed,vec3(.022,.022,.024)+.02*n.b,a),max(ok,a));if(diffuseColor.a<.01)discard;`}));
    m.receiveShadow=true;m.name='malby';m.renderOrder=3.2;return m})();if(malby)ko.add(malby);

  let rok=false,px=1e9,pz=1e9,fronta=[];
  const zahod=v=>{for(const m of v.site.values())if(m){ko.remove(m);m.geometry.dispose()}v.site.clear()};
  function seznam(x,z,vys){fronta=[];for(const v of vrstvy){const r=v.r*(vys&&v.od>=200?1.35:1),c=v.cela,dos=(i,j)=>hypot(max(i*c-x,0,x-(i+1)*c),max(j*c-z,0,z-(j+1)*c));
      for(const [k,m] of v.site){const i=floor(k/4096+.5-1e-9),j=k-i*4096;if(dos(i,j)>r+c*.35){if(m){ko.remove(m);m.geometry.dispose()}v.site.delete(k)}}
      const n=Math.ceil(r/c)+1,a=floor(x/c),b=floor(z/c);for(let i=a-n;i<=a+n;i++)for(let j=b-n;j<=b+n;j++){const k=i*4096+j;if(v.bunky.has(k)&&!v.site.has(k)){const d=dos(i,j);if(d<r)fronta.push([d,v,k])}}}fronta.sort((a,b)=>a[0]-b[0])}
  const postav=([,v,k])=>{if(v.site.has(k))return false;const m=sit(v.bunky.get(k),rok);v.site.set(k,m);if(m)ko.add(m);return !!m};
  const api={ko,kusy:ul.kusy,
    // po jednom čtverci za snímek, po skoku na jiné místo všechno najednou; vrací true, když se má překreslit stín
    aktualizuj(x,z,jeRok,vys=false){let zm=false;const d=hypot(x-px,z-pz);if(jeRok!==rok){rok=jeRok;for(const v of vrstvy)zahod(v);px=1e9;if(malby)malby.visible=!rok;return api.aktualizuj(x,z,jeRok,vys)}
      if(d>5){px=x;pz=z;seznam(x,z,vys);if(d>30){for(const f of fronta)zm=postav(f)||zm;fronta=[];return zm}}
      if(fronta.length){const f=fronta.shift();zm=postav(f)&&f[0]<50}return zm},
    blizko(x,z,r,f){for(let i=floor((x-r)/16);i<=floor((x+r)/16);i++)for(let j=floor((z-r)/16);j<=floor((z+r)/16);j++)for(const q of hledat.get(i*4096+j)||[])if(!q.pryc&&hypot(q.x-x,q.z-z)<r+4&&!(rok&&q.D.dnes))f(q)},
    // těžba (Přežití): všechny kusy v okolí, jejich výška, zásah bodem a odebrání z ulice
    okolo(x,z,r){const o=[];for(let i=floor((x-r-5)/16);i<=floor((x+r+5)/16);i++)for(let j=floor((z-r-5)/16);j<=floor((z+r+5)/16);j++)for(const q of vse.get(i*4096+j)||[])if(!q.pryc&&!(rok&&q.D.dnes)&&hypot(q.x-x,q.z-z)<r+polomer(q.k))o.push(q);return o},
    vyskaKusu(q){const k='v'+q.k;if(!vrchy.has(k)){const P=model(q.k)[0];let v=0;for(let i=1;i<P.length;i+=3)v=max(v,P[i]/2000);vrchy.set(k,v)}return vrchy.get(k)},
    uvnitr(q,x,z,r=0){const c=cos(q.u),s=sin(q.u),e=x-q.x,g=z-q.z,a=e*c-g*s,b=e*s+g*c,D=q.D;if(D.o)return a>D.o[0]-r&&a<D.o[1]+r&&b>D.o[2]-r&&b<D.o[3]+r;if(D.r){const [p,w]=D.posun||[0,0];return hypot(a-p,b-w)<D.r+r}
      return (D.steny||[]).some(([a0,b0,a1,b1])=>{const f=a1-a0,h=b1-b0,t=max(0,min(1,((a-a0)*f+(b-b0)*h)/(f*f+h*h||1)));return hypot(a-a0-f*t,b-b0-h*t)<.22+r})},
    odeber(q,pryc=true){if(!!q.pryc===pryc)return false;q.pryc=pryc;for(const v of vrstvy){if(q.D.d<v.od||q.D.d>=v.do)continue;const k=floor(q.x/v.cela)*4096+floor(q.z/v.cela);if(!v.site.has(k))continue;const m=v.site.get(k);if(m){ko.remove(m);m.geometry.dispose()}const n=sit(v.bunky.get(k),rok);v.site.set(k,n);if(n)ko.add(n)}return true},
    // ids = co v ulicích už nestojí; ostatní se vrátí
    odebrane(ids){for(const q of ul.kusy)if(!!q.pryc!==ids.has(q.id))api.odeber(q,ids.has(q.id))},
    // nejbližší bod obrysu kusu k hráči
    okraj(q,x,z){const o=q.D.o||[-.4,.4,-.4,.4],c=cos(q.u),s=sin(q.u),e=x-q.x,g=z-q.z,a=max(o[0],min(o[1],e*c-g*s)),b=max(o[2],min(o[3],e*s+g*c)),[X,Z]=naSvet(q.x,q.z,q.u,a,b);return [X,Z,hypot(X-x,Z-z)]},
    // výška střechy kusu nad zemí v podélné vzdálenosti a od středu; jen vozidla a kiosky
    vrch(q,a=0){if(!/^(vrak|autobus|nakladak|sanitka|kiosek)$/.test(q.D.s))return 0;const k=q.k+a;if(!vrchy.has(k)){const P=model(q.k)[0];let v=0;for(let i=0;i<P.length;i+=3)if(abs(P[i]/2000-a)<.35&&abs(P[i+2])<700)v=max(v,P[i+1]/2000);vrchy.set(k,v)}return vrchy.get(k)},
    pocet:()=>vrstvy.map(v=>[...v.site.values()].filter(Boolean).length)};
  return api}
export {prekazky};
