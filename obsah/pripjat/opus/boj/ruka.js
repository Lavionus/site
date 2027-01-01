// Pripjať (Opus 5.6) – zbraň v ruce hráče: držení, míření, rána, výstřel a dobíjení. Pravidla řeší boj.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {tvarVeci,latkaVeci,ruceTvar,ruceKe,upravaNaZbrani} from './modely.js';
const {sin,cos,min,max,exp,PI,tan}=Math,M=.4;                    // vše se kreslí zmenšené a blíž, aby zbraň nelezla do zdí
// klid = poloha [x,y,z] a natočení [x,y,z]; mir = při míření
const DRZENI={nuz:{klid:[.20,-.185,-.44,.55,.35,-.25]},sekera:{klid:[.25,-.25,-.42,1.05,.12,-.30]},pacidlo:{klid:[.25,-.24,-.42,.98,.12,-.28],jako:'sekera'},kopi:{klid:[.27,-.20,-.40,.10,.16,-.20],jako:'sekera'},
  sekerka:{klid:[.24,-.23,-.42,1.05,.12,-.28],jako:'sekera'},krumpac:{klid:[.26,-.27,-.46,1.0,.10,-.24],jako:'sekera'},lopata:{klid:[.25,-.24,-.40,.62,.12,-.22],jako:'sekera'},kladivo:{klid:[.23,-.21,-.42,1.0,.14,-.28],jako:'sekera'},palka:{klid:[.25,-.25,-.42,1.0,.12,-.28],jako:'sekera'},
  pistole:{klid:[.165,-.165,-.50,.02,.05,0],mir:[0,-.0745,-.46,0,0,0],usti:[0,.052,-.17]},brokovnice:{klid:[.165,-.165,-.36,.03,.07,0],mir:[0,-.071,-.27,0,0,0],usti:[0,.045,-.60],leva:[0,.012,-.27]},kuse:{klid:[.165,-.165,-.38,.03,.07,0],mir:[0,-.066,-.30,0,0,0],jako:'brokovnice',leva:[0,.012,-.27]}};
export function vytvorRuku(c){
  const g=new T.Group(),svit={value:1},uSl={value:0},uBat={value:0},lat=latkaVeci({pohled:true,svit,uni:{uSl,uBat}}),d=new T.Group(),modely={};g.name='ruka';g.add(d);g.visible=false;c.svet.add(g);
  const mesh=(t,o=d)=>{const m=new T.Mesh(t,lat);m.frustumCulled=false;m.renderOrder=-1;o.add(m);return m};
  const obleci=()=>{for(const j of Object.keys(DRZENI)){if(modely[j])d.remove(modely[j]);const k=new T.Group();mesh(tvarVeci(j),k);k.visible=j===ted;d.add(k);modely[j]=k;const r=ruceKe(DRZENI[j].jako||j);if(r){mesh(r,k);continue}const p=mesh(ruceTvar(false),k);p.position.set(0,j==='nuz'?.004:j==='sekera'||DRZENI[j].jako?0:-.018,j==='sekera'||DRZENI[j].jako?.06:j==='nuz'?.015:.02);if(DRZENI[j].leva){const l=mesh(ruceTvar(true),k);l.position.set(...DRZENI[j].leva)}if(j==='pistole'){const l=mesh(ruceTvar(true),k);l.position.set(-.012,-.045,.012);l.rotation.set(.5,.2,.5)}}};let ted=null;obleci();
  // úpravy na zbrani: přidají se k modelu v ruce; hledí posune míření, ať se kouká skrz
  let zvednout=0;function uprav(j,l){const k=modely[j];if(!k||k.upr===l.join())return;k.upr=l.join();for(const m of k.children.filter(q=>q.uprava))k.remove(m);for(const m of l){const t=upravaNaZbrani(j,m);if(t)mesh(t,k).uprava=m}k.hledi=l.includes('hledi')}
  const bl=new T.Mesh(new T.PlaneGeometry(.30,.30),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{a:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float a;varying vec2 u;void main(){float f=atan(u.y,u.x),r=length(u)*2.;gl_FragColor=vec4(vec3(7.,4.,1.6)*a*pow(max(0.,1.-r*(1.15-.4*cos(f*5.+1.))),2.),1.);}'}));bl.renderOrder=9;bl.frustumCulled=false;d.add(bl);
  let jm=null,vy=0,mir=0,trh=0,rana=-1,ranaD=1,strana=1,dob=-1,dobD=1,kym=0,lx=0,ly=0,pu=0,ps=0,zar=0;const Q=new T.Quaternion(),E=new T.Euler(),v=new T.Vector3();
  return {
    g,obleci,uprav,vyber(j){jm=j},get drzi(){return ted===jm&&vy>.8?ted:null},svihni(cas){rana=0;ranaD=cas;strana=-strana},vystrel(s){trh=min(1.6,trh+s);zar=1},dobij(cas){dob=0;dobD=cas},get dobiji(){return dob>=0},prerus(){dob=-1},
    krok(dt,{rychlost,miri,telo,svetlo,slunce,baterka,fov,zaklad,beh,leci}){
      if(ted!==jm||leci){vy=max(0,vy-dt*4.5);if(!vy&&!leci){ted=jm;rana=dob=-1}}else if(ted)vy=min(1,vy+dt*3.6);
      for(const k in modely)modely[k].visible=k===ted;g.visible=!!ted&&vy>.01;if(rana>=0&&(rana+=dt/ranaD)>=1)rana=-1;if(dob>=0&&(dob+=dt/dobD)>=1)dob=-1;trh*=exp(-dt*9);zar=max(0,zar-dt*16);if(!g.visible)return;
      const D=DRZENI[ted],a=D.klid,b=D.mir||a;mir+=((miri&&D.mir&&dob<0?1:0)-mir)*(1-exp(-dt*11));kym+=rychlost*dt*4.25;const k=c.kam,m=1-mir*.85,h=min(1,rychlost/2.4)*m;
      E.setFromQuaternion(k.quaternion,'YXZ');let du=E.y-pu;du=Math.atan2(sin(du),cos(du));const ds=E.x-ps;pu=E.y;ps=E.x;lx+=(max(-.09,min(.09,du*1.1/max(.008,dt)*.016))-lx)*(1-exp(-dt*10));ly+=(max(-.07,min(.07,ds*1.1/max(.008,dt)*.016))-ly)*(1-exp(-dt*10));
      zvednout=modely[ted].hledi?{pistole:-.022,brokovnice:-.026,kuse:-.009}[ted]||0:0;const e=vy*vy*(3-2*vy),dn=(1-e)*.36+(beh?.05:0)+(telo===2?.03:0),dz=dob>=0?sin(min(1,dob*1.12)*PI):0,p=i=>a[i]+(b[i]-a[i])*mir;
      let x=p(0)+cos(kym*.5)*.010*h+lx*m*.7,y=p(1)+zvednout*mir-dn+Math.abs(sin(kym*.5))*.011*h-ly*m*.6-dz*.10,z=p(2)+trh*.055,rx=p(3)-(1-e)*.5+trh*.16-dz*.75+(beh?-.25*m:0),ry=p(4)+lx*.8*m+(beh?.35*m:0),rz=p(5)+dz*.45;
      if(rana>=0){const na=min(1,rana/.32),se=max(0,min(1,(rana-.32)/.28)),zp=max(0,(rana-.6)/.4),n=na*(1-se)-0,s=se*(1-zp)*(1-zp);if(ted==='nuz'){x+=.05*n*strana-.20*s;y+=.02*n+.075*s;z+=.09*n-.24*s;rx+=.25*n-.45*s;ry+=-.2*n+.75*s;rz+=.5*s*strana}else if(ted==='kopi'){x+=-.10*s;y+=.02*n+.05*s;z+=.16*n-.46*s;rx+=.05*n-.06*s;ry+=.10*s}else{x+=.05*n-.24*s;y+=.17*n-.02*s;z+=.10*n-.22*s;rx+=.65*n-1.55*s;ry+=.45*s;rz+=-.25*n+.55*s}}
      d.position.set(x,y,z);d.rotation.set(rx,ry,rz);for(const q in modely)if(q===ted)modely[q].position.set(0,0,0);
      if(D.usti){bl.position.set(...D.usti);bl.material.uniforms.a.value=zar;bl.rotation.z=trh*9}bl.visible=zar>.02&&!!D.usti;
      const t=tan(fov*PI/360)/tan(zaklad*PI/360);g.position.copy(k.position);g.quaternion.copy(k.quaternion);g.scale.set(M*t,M*t,M);svit.value+=(svetlo-svit.value)*(1-exp(-dt*6));uSl.value+=(slunce-uSl.value)*(1-exp(-dt*4));uBat.value=baterka*.05+zar*.5},
    zrus(){c.svet.remove(g)}}}
