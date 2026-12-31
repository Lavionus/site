// Pripjať (Opus 5.6) – vrány: hejna sedí na zemi a na vracích, před chodcem a hlukem vzlétnou, zakrouží a usadí se jinde. Jedno hejno krouží vysoko nad městem.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka,Dily,mx} from './latky.js';
const {sin,cos,hypot,max,min,abs,exp,random,atan2,PI}=Math;
export const PLACHOST=[15,7,4.5];                                       // na kolik metrů se nechají přijít: vstoje, v podřepu, vleže

function tvar(){ // vrána šedá: šedé tělo, černá hlava, křídla a ocas; čumí k +z, rozpětí asi metr
  const d=new Dily(),se=0x77766f,ce=0x17181b,k=new T.SphereGeometry(1,9,6);
  d.pridej(k.clone(),se,mx(0,0,0,-.12,0,0,.075,.078,.17)).pridej(k.clone(),ce,mx(0,.055,.165,0,0,0,.046,.048,.058)).pridej(new T.ConeGeometry(.016,.075,5),ce,mx(0,.048,.245,PI/2,0,0)).pridej(new T.BoxGeometry(.10,.012,.17),ce,mx(0,.012,-.22,.1,0,0));
  const n0=d.n,P=d.P,N=d.N,I=d.I,c=new T.Color(ce);for(const s of [-1,1]){const i=d.n;for(const [x,z] of [[.03,.10],[.03,-.09],[.26,.11],[.25,-.11],[.50,.03],[.46,-.12]]){P.push(s*x,.035,z);N.push(0,1,0);d.C.push(c.r,c.g,c.b);d.n++}for(const [a,b,e] of [[0,1,2],[2,1,3],[2,3,4],[4,3,5]])I.push(i+a,i+b,i+e)}
  const W=new Float32Array(d.n);W.fill(1,n0);const g=d.hotovo();g.setAttribute('aW',new T.BufferAttribute(W,1));return g}

// zvuk.krakani(sila, strana), zvuk.kridla(sila, strana); hluk(x,z) = v Přežití vzlet slyší nemrtví
export function vytvorPtaky({mesto,svet,Q,zvuk,hluk=()=>{}}){
  const HEJN=[2,3,4,4][Q],KUSU=9,VYS=12,n=HEJN*KUSU+VYS,g=tvar(),aL=new T.InstancedBufferAttribute(new Float32Array(n*2),2);aL.setUsage(T.DynamicDrawUsage);g.setAttribute('aL',aL);
  const m=new T.InstancedMesh(g,latka('ptaci',{kvalita:0,levny:true,dvoj:true,vertexColors:true,znak:.25,vPars:'attribute float aW;attribute vec2 aL;',vTelo:`if(aW>.5){float x=abs(transformed.x),s=sign(transformed.x),u=aL.x*(.6+x*1.1);vec3 l=vec3(s*(.03+(x-.03)*cos(u)),transformed.y+(x-.03)*sin(u),transformed.z);vec3 z=vec3(s*(.062+.03*x),.045-.05*x,transformed.z*.7-x*.42);transformed=mix(z,l,aL.y);}`,telo:'diffuseColor.rgb=vColor.rgb*(.8+.4*S1(vSvet.xz*3.).b);'}),n);
  m.name='ptaci';m.frustumCulled=false;m.castShadow=false;m.receiveShadow=true;m.renderOrder=3.3;m.instanceMatrix.setUsage(T.DynamicDrawUsage);svet.add(m);
  const M=new T.Matrix4(),E=new T.Euler(0,0,0,'YXZ'),K=new T.Quaternion(),J=new T.Vector3(1,1,1),NIC=new T.Matrix4().makeScale(0,0,0);let cas=0,hra=[0,0],zaKrak=6,kresleno=false;
  const cesta=(x0,z0,x1,z1)=>{const d=hypot(x1-x0,z1-z0);for(let t=3;t<d;t+=3)if(mesto.dum(x0+(x1-x0)*t/d,z0+(z1-z0)*t/d)<1.5)return false;return true};
  // místo k přistání: volná zem nebo okolí vraku, z místa odletu tam není v cestě dům
  function misto(x,z,rm,rM,od){for(let i=0;i<24;i++){const u=random()*6.28,r=rm+random()*(rM-rm),a=x+sin(u)*r,b=z+cos(u)*r;if(mesto.dum(a,b)<4||!mesto.smiVen(a,b)||mesto.vodaV(a,b)<2||mesto.les(a,b)>.5||od&&!cesta(od[0],od[1],a,b))continue;return [a,b]}return null}
  const hejna=Array.from({length:HEJN},()=>({stav:'nic',za:random()*2,x:0,z:0,l:Array.from({length:KUSU},()=>({p:new T.Vector3(),v:new T.Vector3(),cil:new T.Vector3(),u:0,f:random()*9,r:0,sedi:true,pauza:0,klov:random()*3}))}));
  const vys=Array.from({length:VYS},(_,i)=>({f:i/VYS*6.28+random()*.5,r:20+random()*22,h:38+random()*16,s:.8+random()*.4}));let stred=null;
  function posad(h){ // cílová místa jednotlivých ptáků kolem středu, část na střechách vraků
    const str=[];mesto.ulice?.blizko(h.x,h.z,14,q=>{const v=mesto.ulice.vrch(q);if(v&&!str.some(s=>s[3]===q))str.push([q.x,q.z,v,q],[q.x+cos(q.u)*.9,q.z-sin(q.u)*.9,mesto.ulice.vrch(q,.9),q])});
    h.l.forEach((b,i)=>{const s=str[i];if(s&&s[2]&&random()<.8){b.cil.set(s[0],mesto.vyska(s[0],s[1])+s[2]+.09,s[1]);return}for(let j=0;j<8;j++){const u=random()*6.28,r=1+random()*6,x=h.x+sin(u)*r,z=h.z+cos(u)*r;if(mesto.dum(x,z)<.6||!mesto.volno(x,z,.2))continue;b.cil.set(x,mesto.vyska(x,z)+.13,z);break}})}
  function vzlet(h,x,z,strach){h.stav='leti';h.za=5+random()*5;const m2=misto(h.x,h.z,38,85,[h.x,h.z]);h.dal=m2;const u=atan2(h.x-x,h.z-z);h.smer=u;h.l.forEach(b=>{b.pauza=random()*(strach?.35:.9);b.f=random()*6})}
  const strana=(x,z,uhel)=>max(-.9,min(.9,-sin(atan2(x-hra[0],z-hra[1])-uhel-PI)));
  const api={hejna,m,
    // r = na kolik metrů je hluk slyšet
    vyplas(r,x,z){for(const h of hejna)if(h.stav==='sedi'&&hypot(h.x-x,h.z-z)<min(70,r*.9))h.lek=[x,z]},
    krok(dt,{x,y,z,uhel,telo,rychlost,noc,venku,rok}){
      cas+=dt;hra=[x,z];const ma=venku&&!rok;m.visible=ma;if(!ma){return}
      for(const h of hejna){const d=hypot(h.x-x,h.z-z);
        if(h.stav==='nic'||d>150){if((h.za-=dt)>0&&h.stav==='nic'){continue}h.za=1.5;if(noc){h.stav='nic';continue}const q=misto(x,z,h.byl?75:26,h.byl?125:80);if(!q){h.stav='nic';continue}h.byl=true;[h.x,h.z]=q;h.stav='sedi';h.lek=null;for(const b of h.l)b.cil.y=-99;posad(h);for(const b of h.l){if(b.cil.y<-9)b.cil.set(h.x,mesto.vyska(h.x,h.z)+.13,h.z);b.p.copy(b.cil);b.v.set(0,0,0);b.sedi=true;b.r=0;b.u=random()*6.28}continue}
        if(h.stav==='sedi'){const mez=PLACHOST[telo]*(rychlost<.2?.6:rychlost>3.4?1.5:1);if(d<mez||h.lek){const l=h.lek||[x,z];h.lek=null;vzlet(h,l[0],l[1],true);const s=1/(1+d*.05);zvuk.kridla(s,strana(h.x,h.z,uhel));zvuk.krakani(s,strana(h.x,h.z,uhel));if(d<mez)hluk(h.x,h.z)}}
        else if((h.za-=dt)<0&&h.stav==='leti'){if(!h.dal||noc){h.stav=noc?'pryc':'leti';h.za=4;h.dal=misto(h.x,h.z,38,85,[h.x,h.z])}else{[h.x,h.z]=h.dal;h.stav='seda';h.za=14;posad(h)}}
        else if(h.stav==='pryc'&&h.za<0){h.stav='nic';h.za=20}
        let sedi=0;for(const b of h.l){
          if(h.stav==='sedi'||h.stav==='seda'&&b.sedi){if(h.stav==='seda'&&b.p.distanceTo(b.cil)>.3)b.sedi=false;else{sedi++;b.r=max(0,b.r-dt*3);if((b.klov-=dt)<-1.1){b.klov=.6+random()*5;if(random()<.5)b.u+=(random()-.5)*1.6}continue}}
          if((b.pauza-=dt)>0)continue;b.sedi=false;b.r=min(1,b.r+dt*6);let cx,cy,cz,rych=9.5;
          if(h.stav==='seda'){cx=b.cil.x;cy=b.cil.y;cz=b.cil.z;const l=b.p.distanceTo(b.cil);rych=min(9.5,.8+l*1.1);if(l<.25){b.sedi=true;b.p.copy(b.cil);b.v.set(0,0,0);continue}if(l>9)cy+=min(9,l*.25)}
          else{const u=h.smer+cas*.42+b.f*.25,R=16+b.f*1.6;cx=h.x+sin(h.smer)*14+sin(u)*R;cz=h.z+cos(h.smer)*14+cos(u)*R;cy=(h.stav==='pryc'?46:13)+b.f*1.1;if(h.stav==='pryc'){cx+=sin(h.smer)*90;cz+=cos(h.smer)*90}}
          const dx=cx-b.p.x,dy=cy-b.p.y,dz=cz-b.p.z,l=hypot(dx,dy,dz)||1,t=1-exp(-dt*(h.stav==='seda'?3.2:1.9));b.v.x+=(dx/l*rych-b.v.x)*t;b.v.y+=(dy/l*rych*.8-b.v.y)*t;b.v.z+=(dz/l*rych-b.v.z)*t;
          if(b.p.y<24&&mesto.dum(b.p.x+b.v.x*.8,b.p.z+b.v.z*.8)<1.2){const e=mesto.dum(b.p.x+1,b.p.z)-mesto.dum(b.p.x-1,b.p.z),f=mesto.dum(b.p.x,b.p.z+1)-mesto.dum(b.p.x,b.p.z-1);b.v.x+=e*22*dt;b.v.z+=f*22*dt;b.v.y+=14*dt}
          b.p.addScaledVector(b.v,dt);const zem=mesto.vyska(b.p.x,b.p.z)+.13;if(b.p.y<zem)b.p.y=zem;b.u=atan2(b.v.x,b.v.z)}
        if(h.stav==='seda'&&(sedi===KUSU||h.za<0)){h.stav='sedi';for(const b of h.l){b.sedi=true;b.p.copy(b.cil);b.v.set(0,0,0)}}}
      let i=0;for(const h of hejna)for(const b of h.l){if(h.stav==='nic'){m.setMatrixAt(i++,NIC);continue}
        const s=b.r,klov=b.klov<0&&b.sedi?sin(min(1,-b.klov/1.1)*PI*3)**2*.75:0,stoup=b.sedi?0:max(-.5,min(.7,b.v.y*.07));E.set(klov-stoup-(b.sedi?.25:0),b.u,0);M.compose(b.p,K.setFromEuler(E),J);m.setMatrixAt(i,M);const klouz=!b.sedi&&b.v.y<-.8?.35:1;aL.setXY(i,sin(cas*(b.v.y>.5?21:14)+b.f*7)*.85*klouz+.12,s);i++}
      if(!stred||hypot(stred[0]-x,stred[1]-z)>160)stred=[x+(random()-.5)*60,z+(random()-.5)*60];const V=new T.Vector3();for(const b of vys){const u=cas*.16*b.s+b.f;if(noc){m.setMatrixAt(i++,NIC);continue}V.set(stred[0]+sin(u)*b.r+sin(cas*.05)*30,b.h+sin(cas*.3+b.f*3)*2.5,stred[1]+cos(u)*b.r);E.set(0,u+PI/2,-.22);M.compose(V,K.setFromEuler(E),J);m.setMatrixAt(i,M);const mava=sin(cas*.35+b.f*5)>.1;aL.setXY(i,mava?sin(cas*10+b.f*9)*.6+.1:.14,1);i++}
      m.instanceMatrix.needsUpdate=true;aL.needsUpdate=true;
      if((zaKrak-=dt)<0){zaKrak=7+random()*16;const h=hejna.filter(h=>h.stav==='sedi'||h.stav==='leti')[random()*HEJN|0];if(h){const d=hypot(h.x-x,h.z-z);if(d<95)zvuk.krakani(.8/(1+d*.045),strana(h.x,h.z,uhel),1)}}}};
  return api}
