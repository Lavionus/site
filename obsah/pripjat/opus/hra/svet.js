// Poslední zvonění – předměty ve scéně. Staví se až při spuštění hry a při ukončení zase zmizí.
// c = kontext z main.js (T, svet, H, matTelesa, vzorek, stin, vyska, hladina…)
import {MISTA_VECI as MV} from './pribeh.js';

export function vytvorSvet(c,atlas){
  const {T}=c,{PI,sin,cos,max,min,hypot}=Math,koren=new T.Group(),V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  const mat={kov:c.matTelesa('kov'),drevo:c.matTelesa('drevo'),guma:c.matTelesa('guma'),papir:c.matTelesa('papir',{telo:'diffuseColor.rgb=texture2D(mapaH,vUvK).rgb*vColor.rgb*.92;gHrub=.7;',pars:'uniform sampler2D mapaH;',mapaH:{value:atlas}})};
  // výřezy v atlasu hra.webp (u0,v0,u1,v1; v shora dolů)
  const VYR={trida:[0,0,.5,1/3],sourozenci:[.5,0,1,1/3],diplom:[.002,.342,.418,.967],obalka:[.441,.352,.690,.692],papir:[.75,.38,.95,.62]};
  const BARVA={mosaz:[.60,.50,.27],kov:[.34,.35,.33],rez:[.42,.24,.13],zelena:[.17,.25,.15],cervena:[.50,.09,.06],modra:[.08,.22,.55],bila:[1,1,1],tma:[.05,.05,.045],hneda:[.20,.10,.055],tyrkys:[.16,.36,.38],oranz:[.80,.34,.06],drevo:[.45,.31,.18]};

  // Skládačka: díly se slijí do jedné sítě na materiál, každý dostane nejbližší zapečený světelný vzorek
  function vec(dily,x=0,y=0,z=0,ry=0,{stin=true,rx=0,rz=0,dvoj=false}={}){
    const g=new T.Group();g.position.set(x,y,z);g.rotation.set(rx,ry,rz);g.updateMatrix();const podle={};
    for(const [druh,geo,barva,m] of dily){let q=geo.index?geo.toNonIndexed():geo;if(m)q.applyMatrix4(m);q.computeBoundingBox();(podle[druh]||(podle[druh]=[])).push([q,barva])}
    for(const [druh,l] of Object.entries(podle)){
      const n=l.reduce((a,[q])=>a+q.attributes.position.count,0),P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),C=new Float32Array(n*4),S=new Float32Array(n);let o=0;
      for(const [q,b] of l){const k=q.attributes.position.count;P.set(q.attributes.position.array,o*3);N.set(q.attributes.normal.array,o*3);U.set(q.attributes.uv.array,o*2);
        const s=c.vzorek(q.boundingBox.getCenter(V()).applyMatrix4(g.matrix));for(let i=0;i<k;i++){C.set([b[0]/1.275,b[1]/1.275,b[2]/1.275,1],(o+i)*4);S[o+i]=s}o+=k}
      const e=new T.BufferGeometry();e.setAttribute('position',new T.BufferAttribute(P,3));e.setAttribute('normal',new T.BufferAttribute(N,3));e.setAttribute('uv',new T.BufferAttribute(U,2));e.setAttribute('color',new T.BufferAttribute(C,4));e.setAttribute('s',new T.BufferAttribute(S,1));
      const h=new T.Mesh(e,mat[druh]);h.castShadow=stin;h.receiveShadow=true;h.renderOrder=1;g.add(h)}
    koren.add(g);return g}
  const M=(x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1)=>new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),Array.isArray(s)?V(...s):V(s,s,s));
  const zkrat=(g,k)=>{const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*k,u.getY(i)*k);return g};
  const box=(w,h,d)=>zkrat(new T.BoxGeometry(w,h,d),max(w,h,d)),valec=(a,b,h,n=12)=>zkrat(new T.CylinderGeometry(a,b,h,n),.3),prstenec=(R,r,n=20)=>zkrat(new T.TorusGeometry(R,r,7,n),.4),koule=(r,n=16)=>zkrat(new T.SphereGeometry(r,n,n*.7|0),.5),soustruh=(b,n=20)=>zkrat(new T.LatheGeometry(b.map(q=>new T.Vector2(...q)),n),.5);
  const list=(w,h,v,ohyb=0)=>{const g=new T.PlaneGeometry(w,h,8,1),u=g.attributes.uv,p=g.attributes.position,[a,b,d,e]=VYR[v];for(let i=0;i<u.count;i++){p.setZ(i,ohyb*(p.getX(i)/w*2)**2);u.setXY(i,a+(d-a)*u.getX(i),b+(e-b)*(1-u.getY(i)))}g.computeVertexNormals();return g};
  const tyc=(a,b,r,n=7)=>{const A=V(...a),B=V(...b),d=B.clone().sub(A),g=valec(r,r,d.length(),n);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize()));const s=A.add(B).multiplyScalar(.5);return g.translate(s.x,s.y,s.z)};

  const v={};
  // ---------- věci příběhu ----------
  {const [x,y,z]=MV.sesit;v.sesit=vec([['papir',list(.17,.21,'obalka'),BARVA.bila,M(0,.0125,0,-PI/2)],['papir',box(.166,.010,.206).applyMatrix4(M(0,.006,0)),[.85,.80,.68]]],x,y,z,PI+.35);for(const h of v.sesit.children){const u=h.geometry.attributes.uv,p=h.geometry.attributes.position;for(let i=0;i<u.count;i++)if(p.getY(i)<.0118)u.setXY(i,.85,.5)}}
  // mříž do 102: rám a pruty na pantech, visací zámek
  {const d=[],K=BARVA.kov,R=BARVA.rez;for(const q of [.03,1.17])d.push(['kov',box(.045,2.16,.045),K,M(0,1.08,q)]);for(const y of [.05,.75,1.45,2.13])d.push(['kov',box(.04,.045,1.16),y===.75?R:K,M(0,y,.6)]);for(let i=1;i<9;i++)d.push(['kov',valec(.009,.009,2.1,6),i%3?K:R,M(0,1.09,.03+i*1.14/9)]);
   d.push(['kov',box(.06,.14,.10),K,M(0,1.05,1.1)]);v.mriz=vec(d,12.06,0,-6.6,0);v.zamek=vec([['kov',box(.032,.055,.05),BARVA.mosaz],['kov',prstenec(.018,.005,14),K,M(0,.036,0,0,PI/2)]],12.0,1.0,-5.5)}
  // zabedněný průchod mezi třídami
  {const d=[];[[.25,.05],[.62,-.07],[1.02,.03],[1.45,-.05],[1.86,.06]].forEach(([y,s],i)=>d.push(['drevo',box(1.28,.16+.02*(i%2),.03),[.42-.05*(i%2),.34,.24],M(0,y,i%2*.02,0,0,s)]));v.prkna=vec(d,18.4,0,.16)}
  // bedna civilní obrany v rohu 102
  {const Z=BARVA.zelena,K=BARVA.kov,d=[['drevo',box(.8,.02,.46),[.10,.12,.09],M(0,.03,0)]];for(const q of [-1,1]){d.push(['drevo',box(.8,.42,.022),Z,M(0,.22,q*.219)],['drevo',box(.022,.42,.42),Z,M(q*.389,.22,0)]);for(const x of [-.36,.36])d.push(['kov',box(.05,.44,.012),K,M(x,.22,q*.234)])}for(const x of [-.41,.41])d.push(['kov',prstenec(.05,.009,14),K,M(x,.27,0,0,PI/2)]);v.bedna=vec(d,18.75,.01,-11.42);
   v.viko=vec([['drevo',box(.82,.07,.48),Z,M(0,.035,.24)],['kov',box(.05,.075,.49),K,M(-.36,.036,.24)],['kov',box(.05,.075,.49),K,M(.36,.036,.24)]],18.75,.44,-11.66);
   v.zamekKod=vec([['kov',box(.17,.09,.03),K],...[0,1,2,3].map(i=>['kov',valec(.013,.013,.024,12),BARVA.mosaz,M(-.05+i*.034,0,.014,0,0,PI/2)])],18.75,.39,-11.165)}
  // ventil u stěny s mozaikou
  {const K=BARVA.kov,R=BARVA.rez;v.potrubi=vec([['kov',tyc([0,0,0],[0,.82,0],.05,12),R],['kov',valec(.085,.085,.03,14),K,M(0,.03,0)],['kov',valec(.08,.08,.16,14),K,M(0,.84,0)],['kov',valec(.095,.095,.022,14),R,M(0,.93,0)],['kov',tyc([0,.94,0],[0,1.02,0],.013),K],['kov',tyc([0,.55,0],[0,.55,-.95],.045,12),R],['kov',valec(.08,.08,.025,14),K,M(0,.55,-.93,PI/2)]],-5.9,0,-11.0);
   const k=[['guma',prstenec(.145,.014,28),BARVA.cervena,M(0,0,0,PI/2)],['guma',valec(.03,.03,.03,12),BARVA.cervena]];for(let i=0;i<5;i++){const a=i*2*PI/5;k.push(['guma',tyc([0,0,0],[.14*cos(a),0,.14*sin(a)],.009),BARVA.cervena])}v.kolo=vec(k,-5.9,1.02,-11.0)}
  const klicek=(k,b)=>[['kov',prstenec(.011*k,.0028*k,16),b],['kov',tyc([0,-.011*k,0],[0,-.052*k,0],.0026*k),b],['kov',box(.013*k,.005*k,.003*k),b,M(.007*k,-.049*k,0)],['kov',box(.010*k,.005*k,.003*k),b,M(.006*k,-.040*k,0)]];
  {const [x,y,z]=MV.klicek;v.klicek=vec([...klicek(1.6,BARVA.mosaz).map(d=>{d[1].applyMatrix4(d[3]||M());d[3]=M(0,.006,0,-PI/2,0,.6);return d}),['guma',box(.20,.004,.022),BARVA.modra,M(-.10,.006,-.02,0,.4)],['guma',box(.14,.004,.022),BARVA.modra,M(-.05,.007,.06,0,-1)]],x,y,z,.5)}
  {const [x,y,z]=MV.krabicka,b=BARVA.tyrkys;v.krabicka=vec([['kov',box(.24,.075,.17),b,M(0,.04,0)],['kov',box(.246,.012,.176),BARVA.mosaz,M(0,.012,0)]],x,y,z,.3);v.vickoK=vec([['kov',box(.246,.02,.176),b,M(0,.01,.088)],['guma',valec(.045,.045,.004,18),BARVA.oranz,M(0,.022,.088)]],x-.088*sin(.3),y+.079,z-.088*cos(.3),.3)}
  // zvon na konzole v chodbě
  {const B=BARVA.mosaz,K=BARVA.kov;v.konzole=vec([['kov',box(.02,.22,.09),K,M(.01,.12,0)],['kov',tyc([0,.2,0],[.34,.2,0],.011),K],['kov',tyc([.02,.03,0],[.2,.2,0],.008),K]],8.3,2.12,-2.4);
   v.zvon=vec([['kov',soustruh([[.012,.0],[.03,-.004],[.055,-.02],[.068,-.06],[.075,-.11],[.09,-.15],[.115,-.175],[.112,-.18],[.085,-.155],[.066,-.11],[.058,-.06],[.045,-.028],[.0,-.018]],28),B],['kov',prstenec(.018,.005,14),B,M(0,.014,0)]],8.62,2.30,-2.4);
   v.srdce=vec([['kov',tyc([0,-.03,0],[0,-.17,0],.006),K],['kov',koule(.021,12),K,M(0,-.178,0)],['guma',tyc([0,-.19,0],[0,-.66,0],.004,5),[.55,.48,.34]],['guma',koule(.016,8),[.55,.48,.34],M(0,-.66,0)]],8.62,2.30,-2.4)}
  // ---------- vzpomínky a baterie ----------
  {const [x,y,z]=MV.v_bryle,G=BARVA.modra;v.v_bryle=vec([['guma',prstenec(.027,.007),G,M(-.036,.03,0,.5,0,0,[1.15,1,1])],['guma',prstenec(.027,.007),G,M(.036,.03,0,.5,0,0,[1.15,1,1])],['guma',box(.02,.006,.008),G,M(0,.03,0)],['guma',prstenec(.075,.0045,26),BARVA.tma,M(0,.008,-.055,PI/2,0,0,[1,1,1])]],x,y,z,1.3)}
  {const [x,y,z]=MV.v_trida;v.v_trida=vec([['papir',list(.19,.127,'trida',.004),BARVA.bila,M(0,.004,0,-PI/2)]],x,y,z,PI-.25)}
  {const [x,y,z]=MV.v_diplom;v.v_diplom=vec([['drevo',box(.36,.50,.018),BARVA.hneda,M(0,0,.009)],['papir',list(.31,.45,'diplom'),BARVA.bila,M(0,0,.0195)]],x-.015,y,z,PI/2,{rz:.05})}
  {const [x,y,z]=MV.v_rozhlas,h=BARVA.hneda,d=[['guma',box(.30,.20,.08),h],['guma',valec(.017,.02,.02,16),BARVA.tma,M(.095,-.06,.048,PI/2)]];for(let i=0;i<8;i++)d.push(['guma',box(.19,.007,.012),BARVA.tma,M(-.03,.07-i*.017,.041)]);d.push(['kov',tyc([.1,.1,-.03],[.12,1.6,-.03],.004,5),BARVA.tma]);v.v_rozhlas=vec(d,x,y,z)}
  {const g=new T.BufferGeometry(),L=.13,W=.045,h=.055,t=[],q=(...a)=>{for(const b of a)t.push(...b)},A=[-L,h*1.1,0],B=[L,h*1.1,0],K1=[-L*.55,0,0],K2=[L*.55,0,0],S=[0,h*1.5,0];
   for(const s of [-1,1]){const O=[0,h*.75,s*W];q(A,K1,O,K1,K2,O,K2,B,O);q([-L*.42,h*.3,0],[L*.42,h*.3,0],[0,h*2.1,s*.004])}
   g.setAttribute('position',new T.Float32BufferAttribute(t,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(t.length/3*2).map((_,i)=>i%2?.5:.85),2));g.computeVertexNormals();
   const g2=g.clone(),p=g2.attributes.position.array;for(let i=0;i<p.length;i+=9)for(let k=0;k<3;k++){const a=p[i+3+k];p[i+3+k]=p[i+6+k];p[i+6+k]=a}g2.computeVertexNormals();
   const [x,y,z]=MV.v_lodka;v.v_lodka=vec([['papir',g,[.95,.93,.85]],['papir',g2,[.85,.83,.76]]],x,y,z,.7)}
  for(const k of ['b1','b2','b3','b4']){const [x,y,z]=MV[k],d=[];for(const s of [-1,1])d.push(['guma',valec(.0165,.0165,.045,14),BARVA.tma,M(s*.019,.0168,-.008,PI/2)],['guma',valec(.0166,.0166,.016,14),BARVA.oranz,M(s*.019,.0168,.022,PI/2)],['kov',valec(.005,.005,.005,8),BARVA.kov,M(s*.019,.0168,.033,PI/2)]);v[k]=vec(d,x,y,z,k.charCodeAt(1)*1.7)}

  // ---------- kopací míč ----------
  const MR=.115,mic={g:null,r:V(),klid:0};
  {const g=koule(MR,24),n=g.index?g.toNonIndexed():g,p=n.attributes.position;mic.g=vec([['guma',n,BARVA.cervena]],2.4,MR,10.7);const C=mic.g.children[0].geometry.attributes.color;for(let i=0;i<p.count;i+=3){const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3/MR;if(Math.abs(y)<.22)for(let k=0;k<3;k++)C.setXYZ(i+k,.78/1.275,.74/1.275,.62/1.275)}}
  const micSmi=(x,z)=>!c.H.prekazky.some(([a,b,d,e])=>x>a+.12&&x<b-.12&&z>d+.12&&z<e-.12);
  function krokMice(dt,hrac,rychlost){
    const p=mic.g.position,r=mic.r,dx=p.x-hrac.x,dz=p.z-hrac.z,d=hypot(dx,dz);
    if(d<.40&&Math.abs(p.y-hrac.y)<.7){const s=max(1.1,rychlost*1.35),k=max(d,.01);r.x=dx/k*s;r.z=dz/k*s;r.y=max(r.y,.5+rychlost*.28);if(mic.klid>.15||r.lengthSq()<1)c.zvuk.mic(.5+rychlost*.12);mic.klid=0;p.x=hrac.x+dx/k*.41;p.z=hrac.z+dz/k*.41}
    if(mic.klid>1.2)return;
    const n=4;for(let i=0;i<n;i++){const h=dt/n;r.y-=9.8*h;const x=p.x+r.x*h,z=p.z+r.z*h,pod=c.vyska(x,z)+MR;
      if(pod-p.y>.10||!micSmi(x,p.z)&&micSmi(p.x,p.z)||!micSmi(p.x,z)&&micSmi(p.x,p.z)){const narX=!micSmi(x,p.z)||c.vyska(x,p.z)+MR-p.y>.10,narZ=!micSmi(p.x,z)||c.vyska(p.x,z)+MR-p.y>.10;if(narX)r.x*=-.55;if(narZ)r.z*=-.55;if(!narX&&!narZ){r.x*=-.5;r.z*=-.5}if(hypot(r.x,r.z)>.8)c.zvuk.mic(.4)}
      else{p.x=x;p.z=z}
      p.y+=r.y*h;const dno=c.vyska(p.x,p.z)+MR,hl=c.H.hladina;
      if(!c.suche()&&p.y-MR<hl-.03&&dno<hl){const po=min(1,(hl-p.y+MR)/(2*MR));r.y+=(po*21-r.y*4.5)*h;r.x*=1-1.4*h;r.z*=1-1.4*h}
      if(p.y<dno){p.y=dno;if(r.y<-1){c.zvuk.mic(min(1,-r.y/5));r.y*=-.58}else r.y=0;const e=.05,gx=(c.vyska(p.x+e,p.z)-c.vyska(p.x-e,p.z))/(2*e),gz=(c.vyska(p.x,p.z+e)-c.vyska(p.x,p.z-e))/(2*e);if(Math.abs(gx)<1)r.x-=gx*6*h;if(Math.abs(gz)<1)r.z-=gz*6*h;const t=1-.55*h;r.x*=t;r.z*=t}}
    const s=hypot(r.x,r.z);if(s>.01){const os=V(r.z/s,0,-r.x/s);mic.g.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(os,s*dt/MR))}
    mic.klid=r.lengthSq()<.004&&Math.abs(p.y-c.vyska(p.x,p.z)-MR)<.02?mic.klid+dt:0;
    if((mic.sv=(mic.sv||0)-dt)<0){mic.sv=.35;const a=mic.g.children[0].geometry.attributes.s;a.array.fill(c.vzorek(p));a.needsUpdate=true}}

  // ---------- stav scény podle uložené hry ----------
  const zablokuj=(jm,ob)=>{if(!v['_'+jm]){v['_'+jm]=ob;c.H.prekazky.push(ob)}},uvolni=jm=>{const i=c.H.prekazky.indexOf(v['_'+jm]);if(i>=0)c.H.prekazky.splice(i,1);v['_'+jm]=null};
  let otMriz=0,otViko=0,otKolo=0,otK=0,kyv=0,kyvR=0;
  function podleStavu(s,hned){
    const f=s.fakta;v.sesit.visible=!f.sesit;v.zamek.visible=!f.mriz;v.kolo.visible=!!f.ventil;v.klicek.visible=!f.klicek;v.srdce.visible=!!f.nasazeno;for(const k of ['b1','b2','b3','b4'])v[k].visible=!s.sebrane.includes(k);v.zamekKod.visible=!f.kolo;
    zablokuj('prkna',[17.66,19.14,-.36,.40]);zablokuj('bedna',[18.11,19.39,-11.9,-10.95]);zablokuj('potrubi',[-6.2,-5.6,-12,-10.7]);if(f.mriz)uvolni('mriz');else zablokuj('mriz',[11.76,12.44,-6.7,-5.3]);
    if(hned){otMriz=f.mriz?1:0;otViko=f.kolo?1:0;otK=f.srdce?1:0;c.hladina(f.vypusteno?c.DNO:c.HLADINA);animuj(0,s)}c.stin()}
  function animuj(dt,s){
    const f=s.fakta,k=(a,b,r)=>a+(b-a)*(1-Math.exp(-dt*r)),st=[otMriz,otViko,otK];otMriz=dt?k(otMriz,f.mriz?1:0,1.8):otMriz;otViko=dt?k(otViko,f.kolo?1:0,3):otViko;otK=dt?k(otK,f.srdce?1:0,4):otK;
    v.mriz.rotation.y=otMriz*1.45;v.viko.rotation.x=-otViko*1.75;v.vickoK.rotation.set(0,0,0);v.vickoK.rotation.order='YXZ';v.vickoK.rotation.y=.3;v.vickoK.rotation.x=-otK*1.9;v.kolo.rotation.y=otKolo;
    if([otMriz,otViko,otK].some((x,i)=>Math.abs(x-st[i])>.0008))c.stin();
    kyvR+=(-kyv*62-kyvR*.75)*dt;kyv+=kyvR*dt;v.zvon.rotation.z=kyv;v.srdce.rotation.z=kyv*.35+(f.nasazeno?-kyvR*.035:0);
    v.v_lodka.position.y=max(c.H.hladina,c.vyska(v.v_lodka.position.x,v.v_lodka.position.z))+(c.suche()?0:.004*sin(c.cas()*1.3)-.006);if(!c.suche())v.v_lodka.rotation.y=.7+.25*sin(c.cas()*.13)}
  c.svet.add(koren);
  return {v,koren,mic,krokMice,podleStavu,animuj,tocKolem(d){otKolo+=d},zhoupni(){kyvR+=3.4},
    zrus(){for(const j of ['prkna','bedna','potrubi','mriz'])uvolni(j);c.svet.remove(koren);koren.traverse(q=>q.geometry?.dispose());Object.values(mat).forEach(m=>m.dispose());c.hladina(c.HLADINA);c.stin()}};
}
