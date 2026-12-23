// Pripjať (Opus 5.6) – ručně stavěná místa: lunapark, nápisy, znaky, přístav, stožáry a elektrárna. Polohy i natočení jsou z OpenStreetMap.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka,mx,Dily,nahoda,zaslost,ZEM,VODA} from './latky.js';
const {PI,sin,cos,hypot,max,min}=Math;
const RAKETA={k:[946,453,-1.07]};

const platno=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');f(x,w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
function kresliZnak(x,w,h){ // státní znak sovětské éry: klasy se stuhou, slunce, srp a kladivo, hvězda
  const s=w/200;x.scale(s,s);x.lineCap='round';x.strokeStyle='#caa032';x.fillStyle='#caa032';
  for(const k of [-1,1])for(let i=0;i<15;i++){const a=PI/2+k*(.32+i*.155),r=82,px=100+cos(a)*r,py=104+sin(a)*r;x.save();x.translate(px,py);x.rotate(a+k*(PI/2-.45));x.beginPath();x.ellipse(0,0,15,5.4,0,0,7);x.fill();x.restore()}
  x.fillStyle='#b3261c';for(const k of [-1,1])for(const i of [1.6,5.2,8.8]){const a=PI/2+k*(.3+i*.155);x.save();x.translate(100+cos(a)*82,104+sin(a)*82);x.rotate(a);x.fillRect(-20,-6,40,12);x.restore()}x.fillRect(68,178,64,15);
  x.fillStyle='#dcae34';x.beginPath();x.arc(100,150,24,PI,0);x.fill();x.lineWidth=3;x.strokeStyle='#dcae34';for(let i=0;i<9;i++){const a=PI+(i+.5)*PI/9;x.beginPath();x.moveTo(100+cos(a)*28,150+sin(a)*28);x.lineTo(100+cos(a)*42,150+sin(a)*42);x.stroke()}
  x.fillStyle='#a3231a';x.beginPath();x.moveTo(62,50);x.lineTo(138,50);x.lineTo(138,92);x.quadraticCurveTo(138,120,100,128);x.quadraticCurveTo(62,120,62,92);x.fill();
  x.strokeStyle='#e8c14a';x.lineWidth=7;x.beginPath();x.arc(98,84,22,-1.9,1.75);x.stroke();x.lineWidth=6;x.beginPath();x.moveTo(84,112);x.lineTo(94,102);x.stroke();x.beginPath();x.moveTo(84,70);x.lineTo(116,108);x.stroke();x.lineWidth=11;x.beginPath();x.moveTo(76,78);x.lineTo(92,62);x.stroke();
  x.fillStyle='#c9281c';x.beginPath();for(let i=0;i<10;i++){const a=-PI/2+i*PI/5,r=i%2?6:15;x.lineTo(100+cos(a)*r,24+sin(a)*r)}x.fill()}

export function postavPamatky(data,{Q,vodaV,tx}){
  const ko=new T.Group(),Z=data.znacne,usecky=[],kruhy=[],mk=latka('kusy',{kvalita:Q,vertexColors:true,dvoj:true,telo:zaslost}),sit=(d,jm)=>{const m=new T.Mesh(d.hotovo(),mk);m.name=jm;m.castShadow=m.receiveShadow=true;ko.add(m);return m};
  const naMiste=(m,[x,z,,,a],y=ZEM,o=0)=>{m.position.set(x,y,z);m.rotation.y=-a+o;return m};
  const cedule=(tex,w,h,neon=0)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),latka('cedule'+neon,{kvalita:Q,dvoj:true,uni:{ce:{value:tex}},vPars:'varying vec2 vQ;',vTelo:'vQ=uv;',pars:'uniform sampler2D ce;varying vec2 vQ;',telo:`vec4 t=texture2D(ce,vQ);if(t.a<.45)discard;vec4 n=S1(vec2(vSvet.x+vSvet.z,vSvet.y)*.37),m=S1(vec2(vSvet.x+vSvet.z,vSvet.y)*1.9);float st=1.-uRok;diffuseColor.rgb=t.rgb/max(.2,t.a);diffuseColor.rgb=mix(diffuseColor.rgb*(.75+.4*m.b),mix(vec3(.20,.085,.035),vec3(.33,.16,.07),m.b),st*smoothstep(.47,.60,n.r*.6+m.r*.4)*.85);gEm=diffuseColor.rgb*uRok*${neon.toFixed(1)};`}));m.castShadow=true;m.receiveShadow=true;m.name='cedule';ko.add(m);return m};
  cedule.jednou=0;
  const napis=(text,vys,barva,{mezera=.12}={})=>{const px=96,pis=`700 ${px}px "Arial Narrow","Liberation Sans Narrow",Arial,sans-serif`;const mer=document.createElement('canvas').getContext('2d');mer.font=pis;let w=0;const l=[...text].map(z=>{const q=w;w+=mer.measureText(z).width+px*mezera;return [z,q]});
    const t=platno(Math.ceil(w)+16,px*1.1|0,(x,W,H)=>{x.font=pis;x.fillStyle=barva;x.textBaseline='alphabetic';for(const [z,q] of l)x.fillText(z,q+8,px*.92)});return [t,(w+16)/(px*1.1)*vys]};
  const nosna=(d,w,h,n)=>{for(let i=0;i<=n;i++){const x=-w/2+w*i/n;d.tyc([x,0,-.12],[x,h+.35,-.12],.04,0x5b5a54,4).tyc([x,h*.8,-.12],[x,0,-1.3],.03,0x5b5a54,4)}for(const y of [.32,h*.62+.3])d.tyc([-w/2,y,-.12],[w/2,y,-.12],.035,0x5b5a54,4);return d};
  const naStrese=(text,vys,barva,[x,z],y,ry,neon)=>{const [t,w]=napis(text,vys,barva),g=new T.Group(),c=cedule(t,w,vys,neon);c.position.set(0,vys/2+.35,0);g.add(c,sit(nosna(new Dily(),w,vys,max(4,Math.round(w/4))),'konstrukce'));g.position.set(x,ZEM+y,z);g.rotation.y=ry;ko.add(g);return g};
  const vrch=jm=>{const s=data.budovy.filter(b=>b[8]===jm&&b[0]!==5&&!b[3]);return s.length?max(...s.map(b=>b[2]))/10-.45:4};
  const okraj=(jm,osa,k)=>{let v=-1e9;for(const b of data.budovy)if(b[8]===jm&&b[0]!==5&&b[2]/10-.45>=vrch(jm)-.6){let x=0,z=0;const r=b[6][0];for(let i=0;i<r.length;i+=2){x+=r[i];z+=r[i+1];v=max(v,k*(osa==='x'?x:z)/10)}}return v*k};

  // ---------- lunapark ----------
  { // ruské kolo: 26 m, 20 žlutých kabin
    const d=new Dily(),R=11.6,S=0x8d9089,Y=0xd9a21b,cy=14.1;
    for(const z of [-1.05,1.05]){d.pridej(new T.TorusGeometry(R,.11,5,60),S,mx(0,cy,z)).pridej(new T.TorusGeometry(R-1.5,.08,4,60),S,mx(0,cy,z)).pridej(new T.TorusGeometry(3.1,.08,4,24),S,mx(0,cy,z));for(const s of [-1,1])d.tyc([s*6.6,0,z*2.3],[s*.25,cy,z*1.5],.26,0x7d817a,8,.18).tyc([s*4.6,4.2,z*2.05],[-s*4.6,4.2,z*2.05],.07,0x7d817a,4)}
    for(let i=0;i<20;i++){const a=i*PI/10,b=a+PI/20;for(const z of [-1.05,1.05]){d.tyc([sin(a)*.5,cy+cos(a)*.5,z],[sin(a)*R,cy+cos(a)*R,z],.055,S,4).tyc([sin(a)*R,cy+cos(a)*R,z],[sin(b)*(R-1.5),cy+cos(b)*(R-1.5),z],.04,S,3).tyc([sin(b)*(R-1.5),cy+cos(b)*(R-1.5),z],[sin(b+PI/20)*R,cy+cos(b+PI/20)*R,z],.04,S,3)}d.tyc([sin(a)*R,cy+cos(a)*R,-1.05],[sin(a)*R,cy+cos(a)*R,1.05],.05,S,4);
      const x=sin(a)*R,y=cy+cos(a)*R;d.tyc([x,y,0],[x,y-.9,0],.045,0x6f6f68,5).pridej(new T.CylinderGeometry(.92,.62,.72,12,1,true),Y,mx(x,y-2.35,0)).pridej(new T.CylinderGeometry(.62,.62,.06,12),0x8a6a1c,mx(x,y-2.7,0)).pridej(new T.CylinderGeometry(.16,1.18,.42,12,1,true),0xcf9a1e,mx(x,y-.95,0));for(let k=0;k<4;k++){const q=k*PI/2+.4;d.tyc([x+cos(q)*.88,y-2,sin(q)*.88],[x+cos(q)*.9,y-1.1,sin(q)*.9],.022,0x9c8f68,3)}}
    d.pridej(new T.CylinderGeometry(.5,.5,3.2,14),0x6c6f69,mx(0,cy,0,PI/2)).box(5.2,.28,4.4,0x8d8a80,0,.14,3.2).box(1.8,2.3,1.6,0xb9b19a,4.4,1.15,4.6).box(2.1,.14,1.9,0x6f6a5e,4.4,2.36,4.6);
    const m=sit(d,'kolo');naMiste(m,Z.kolo);const [x,z]=Z.kolo;for(const s of [-1,1])for(const q of [-1,1])kruhy.push([x+s*6.6,z+q*2.4,.45])}
  { // autodrom: plechová podlaha, holá konstrukce střechy a opuštěná autíčka
    const [x,z,L,W,a]=Z.autodrom,d=new Dily(),n=nahoda(31),l=L,w=max(W,10.5);d.box(l,.16,w,0x6b675d,0,.10,0).box(l+.5,.34,.25,0x7a3b30,0,.2,w/2).box(l+.5,.34,.25,0x7a3b30,0,.2,-w/2).box(.25,.34,w,0x7a3b30,l/2,.2,0).box(.25,.34,w,0x7a3b30,-l/2,.2,0);
    for(let i=0;i<=5;i++){const q=-l/2+l*i/5;for(const s of [-1,1])d.tyc([q,0,s*w/2],[q,3.5,s*w/2],.09,0x8b8f88,6);let p=null;for(let k=0;k<=8;k++){const t=k/8*2-1,c=[q,3.5+1.15*(1-t*t),t*w/2];if(p)d.tyc(p,c,.06,0x8b8f88,4);p=c}}
    for(let k=0;k<=6;k++){const t=k/6*2-1,y=3.5+1.15*(1-t*t);d.tyc([-l/2,y,t*w/2],[l/2,y,t*w/2],.045,0x8b8f88,4)}
    const B=[0xc9a11f,0xb5341f,0x2f6d8f,0xc9a11f,0x3d7a4a,0xb5341f,0xd07a24,0x2f6d8f];B.forEach((b,i)=>{const X=(n()-.5)*(l-3),Zz=(n()-.5)*(w-2.4),r=n()*6,M=(...q)=>mx(X,.18,Zz,0,r,i===5?.9:0).multiply(mx(...q));d.pridej(new T.SphereGeometry(1,16,10),b,M(0,.38,0,0,0,0,.98,.36,.60)).pridej(new T.CylinderGeometry(1,1.03,.17,18),0x25231f,M(0,.20,0,0,0,0,1.06,1,.68)).pridej(new T.BoxGeometry(.5,.42,.78),0x3a2a22,M(-.35,.66,0,0,0,.18)).pridej(new T.TorusGeometry(.15,.022,5,14),0x222222,M(.30,.80,0,0,PI/2,.5)).tyc([0,0,0],[0,.01,0],.01,b,3);if(i!==5)d.pridej(new T.CylinderGeometry(.018,.018,1.9,4),0x77736a,M(-.75,1.4,0))});
    const m=sit(d,'autodrom');naMiste(m,[x,z,L,W,a]);for(const s of [-1,1]){const c=cos(a),e=sin(a);for(let i=0;i<=5;i++){const q=-l/2+l*i/5;kruhy.push([x+c*q-e*s*w/2,z+e*q+c*s*w/2,.16])}}}
  { // karusel Romaška: středový sloup, ramena a sedačky s okvětními lístky
    const d=new Dily(),n=12;d.pridej(new T.CylinderGeometry(6.6,6.8,.24,28),0x8a867b,mx(0,.12,0)).pridej(new T.CylinderGeometry(.55,.8,4.4,14),0x8f3f33,mx(0,2.3,0)).pridej(new T.ConeGeometry(1.5,1.0,14),0xb7a23a,mx(0,5.1,0));
    for(let i=0;i<n;i++){const a=i*2*PI/n,c=cos(a),s=sin(a),X=c*5.6,Zz=s*5.6;d.tyc([c*.5,4.2,s*.5],[X,3.7,Zz],.06,0x8d9089,4).tyc([X,3.7,Zz],[X,1.5,Zz],.03,0x8d9089,4).box(.62,.08,.5,0x9c4a2f,X,1.05,Zz,-a).box(.62,.55,.06,0x9c4a2f,X+c*.25,1.32,Zz+s*.25,-a+PI/2);for(let k=0;k<5;k++){const q=a+k*PI*2/5;d.pridej(new T.SphereGeometry(.42,8,5),k%2?0xd8d2bd:0xc9a83a,mx(X+cos(q)*.42,1.72,Zz+sin(q)*.42,0,-q,.35,1,.12,.55))}}
    const m=sit(d,'karusel');naMiste(m,Z.karusel);kruhy.push([Z.karusel[0],Z.karusel[1],1])}
  if(Z.houpacky){const d=new Dily();for(const x of [-6,-2,2,6]){d.tyc([x,0,-1.8],[x,4.3,0],.09,0x4d7a86,6).tyc([x,0,1.8],[x,4.3,0],.09,0x4d7a86,6)}d.tyc([-6,4.3,0],[6,4.3,0],.09,0x4d7a86,6);[-4,0,4].forEach((x,i)=>{const s=[.12,-.05,.5][i];for(const q of [-.55,.55])for(const e of [-.9,.9])d.tyc([x+q,4.3,0],[x+q,.95,e+s],.025,0x77776f,4);d.pridej(new T.SphereGeometry(1,14,8,0,2*PI,PI/2,PI/2),[0xb0402c,0xc8a02c,0x3a7a8a][i],mx(x,1.05,s,0,PI/2,0,1.5,.6,.62))});naMiste(sit(d,'houpacky'),Z.houpacky);const [x,z]=Z.houpacky;for(const q of [-6,-2,2,6])for(const e of [-1.7,1.7])kruhy.push([x-q,z-e,.18])}

  // ---------- nápisy a znaky na střechách ----------
  const c1=(jm)=>[Z[jm][0],Z[jm][1]];
  naStrese('ПАЛАЦ КУЛЬТУРИ «ЕНЕРГЕТИК»',2.3,'#b9382a',[c1('energetik')[0]-4,okraj('energetik','z',1)-.8],vrch('energetik'),0,.8);
  naStrese('ГОТЕЛЬ ПОЛІССЯ',3,'#c9c4b2',[okraj('polissja','x',-1)+.8,c1('polissja')[1]],vrch('polissja'),-PI/2,.5);
  naStrese('ХАЙ БУДЕ АТОМ РОБІТНИКОМ, А НЕ СОЛДАТОМ!',2.4,'#c23a2a',[okraj('atom','x',1)-.9,c1('atom')[1]],vrch('atom'),PI/2,.8);
  {const t=platno(512,512,kresliZnak);for(const jm of ['erb1','erb2']){const c=cedule(t,8.6,8.6,.35),g=new T.Group();c.position.y=4.9;g.add(c,sit(nosna(new Dily(),7.2,8.2,4),'konstrukce'));g.position.set(okraj(jm,'x',1)-.9,ZEM+vrch(jm),Z[jm][1]);g.rotation.y=PI/2;ko.add(g)}}

  // ---------- přístav: automaty na sodovku u kavárny, jeřáby ----------
  {const [x,z,L,W,a]=Z.kavarna,d=new Dily();for(let i=0;i<4;i++){const X=-2+i*.86,S=i===3?.12:0;d.box(.78,1.75,.62,i===1?0xa8a69c:0xb2b6b4,X,.88,0,S,0,i===3?.06:0).box(.7,.34,.03,0x9c2f22,X,1.5,.32,S).box(.3,.3,.05,0x23211d,X-.08,.95,.31,S).box(.12,.12,.04,0x55534c,X+.24,1.02,.33,S)}
    const c=cos(a),s=sin(a),X=x+s*(W/2+1.3)*-1,Zz=z+c*(W/2+1.3)*-1,m=sit(d,'automaty');m.position.set(X,ZEM,Zz);m.rotation.y=-a+PI;Z.automaty=[X,Zz,3.4,.7,a];for(let i=0;i<4;i++)kruhy.push([X+c*(2-i*.86),Zz+s*(2-i*.86),.45])}
  for(const [x10,z10] of data.body.jerab||[]){const x=x10/10,z=z10/10,d=new Dily(),pristav=vodaV(x,z)<45,Y=pristav?0x8f9a3a:0xb08a2c;
    const mriz=(a,b,s,n)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A).normalize(),u=new T.Vector3(0,1,0).cross(v);if(u.lengthSq()<.01)u.set(1,0,0);u.normalize();const w=v.clone().cross(u),P=(t,i,j)=>A.clone().lerp(B,t).addScaledVector(u,i*s/2).addScaledVector(w,j*s/2).toArray();for(const i of [-1,1])for(const j of [-1,1])d.tyc(P(0,i,j),P(1,i,j),s*.05,Y,4);for(let k=0;k<n;k++)for(const [i,j,e,f] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]])d.tyc(P(k/n,...(k%2?[i,j]:[e,f])),P((k+1)/n,...(k%2?[e,f]:[i,j])),s*.03,Y,3)};
    if(pristav){for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){d.tyc([i*3.4,0,j*3.4],[i*1.6,6.5,j*1.6],.32,Y,6,.24);kruhy.push([x+i*3.3,z+j*3.3,.5])}d.box(4.2,.6,4.2,Y,0,6.6,0).box(3,3.1,5,Y,0,8.5,-.6).box(1.6,2,1.5,0x9aa7a4,1.4,8.2,2.4).box(2.8,1.6,2.2,0x77736a,0,9,-3.6);mriz([0,9.4,1.6],[0,22.5,17],1.2,14);mriz([0,10,-1],[0,16.5,-1.5],1.3,6);d.tyc([0,16.5,-1.5],[0,22.5,17],.05,0x44423c,4).tyc([0,22.5,17],[0,6,17],.03,0x44423c,3)}
    else{mriz([0,0,0],[0,30,0],1.6,18);mriz([0,28.5,-8],[0,28.5,24],1.2,22);d.box(2.2,1.6,2.2,0x77736a,0,27.6,-7).box(1.4,1.8,1.4,0x9aa7a4,1.2,27,1.2).tyc([0,34,0],[0,29,23],.04,0x44423c,3).tyc([0,34,0],[0,29,-8],.04,0x44423c,3).tyc([0,30,0],[0,34,0],.2,Y,4).box(4.5,.9,4.5,0x8d8a80,0,.4,0);kruhy.push([x,z,2.4])}
    const m=sit(d,'jerab');m.position.set(x,ZEM,z);m.rotation.y=pristav?PI/2:x}
  // ---------- stožáry stadionu ----------
  for(const [a,b] of data.body.stozar||[]){const x=a/10,z=b/10,d=new Dily();for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){d.tyc([i*1.1,0,j*1.1],[i*.35,23,j*.35],.07,0x85887f,4);for(let k=0;k<9;k++){const y=k*2.55,s=1.1-.75*y/23,t=1.1-.75*(y+2.55)/23,[p,q]=[[-1,1],[-1,-1],[1,-1],[1,1]][[[-1,-1],[1,-1],[1,1],[-1,1]].findIndex(v=>v[0]===i&&v[1]===j)];d.tyc([i*s,y,j*s],[p*t,y+2.55,q*t],.03,0x85887f,3)}}d.box(3.4,2.3,.16,0x6f716b,0,24.1,0);for(let i=0;i<8;i++)d.pridej(new T.CylinderGeometry(.33,.2,.28,10),0xc9c8bd,mx(-1.2+(i%4)*.8,23.6+(i/4|0),.2,PI/2));
    const m=sit(d,'stozar');m.position.set(x,ZEM,z);const [kx,kz]=[Z.kolo[0],Z.kolo[1]-120];m.rotation.y=Math.atan2(kx-x,kz-z);kruhy.push([x,z,1.4])}
  // ---------- lampy, telefonní budky, lavičky, semafory ----------
  const roj=(d,l,jm)=>{const q=new T.InstancedMesh(d.hotovo(),mk,l.length),p=new T.Object3D();l.forEach(([x,z,ry,rx=0],i)=>{p.position.set(x,ZEM,z);p.rotation.set(rx,ry,0);p.updateMatrix();q.setMatrixAt(i,p.matrix)});q.computeBoundingSphere();q.castShadow=q.receiveShadow=true;q.name=jm;ko.add(q);return q};
  const n=nahoda(77),body=k=>(data.body[k]||[]).map(([a,b])=>[a/10,b/10]);
  {const d=new Dily();d.tyc([0,0,0],[0,7.6,0],.09,0x8b8d86,7,.055).tyc([0,7.6,0],[0,8.2,1.3],.045,0x8b8d86,5).box(.24,.14,.62,0xa9aba3,0,8.22,1.55).tyc([0,0,0],[0,1.1,0],.13,0x7c7a72,7);roj(d,body('lampa').map(([x,z])=>[x,z,natocKUlici(data,x,z),n()<.12?(n()-.5)*.22:0]),'lampy');for(const [x,z] of body('lampa'))kruhy.push([x,z,.14])}
  {const d=new Dily(),B=0x7e8f94;for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])d.box(.06,2.25,.06,B,i*.45,1.12,j*.45);d.box(.98,.1,.98,B,0,2.27,0).box(.9,.7,.03,B,0,.4,-.45).box(.03,.7,.9,B,-.45,.4,0).box(.03,.7,.9,B,.45,.4,0).box(.34,.46,.16,0x8f2f22,0,1.42,-.36).box(.07,.26,.07,0x1e1d1b,.13,1.46,-.25);const B2=[];for(const [x,z] of body('budka')){const s=B2.find(q=>hypot(q[0]-x,q[1]-z)<1.6);if(!s)B2.push([x,z,natocKUlici(data,x,z)]);else B2.push([s[0]+cos(s[2])*1.12,s[1]-sin(s[2])*1.12,s[2]])}roj(d,B2,'budky');for(const [x,z] of B2)kruhy.push([x,z,.55])}
  {const d=new Dily();for(const x of [-.75,.75])d.box(.1,.44,.42,0x8d8a80,x,.22,0);for(const z of [-.15,0,.15])d.box(1.8,.045,.11,0x6d5a3e,0,.46,z);d.box(1.8,.1,.04,0x6d5a3e,0,.75,-.24,0,-.2);roj(d,body('lavicka').map(([x,z])=>[x,z,natocKUlici(data,x,z)]),'lavicky')}
  {const d=new Dily();d.tyc([0,0,0],[0,3.4,0],.06,0x55534c,6).box(.32,.95,.24,0x3b3a35,0,3,.12);[0x9c2a1f,0xb98b24,0x2f7a44].forEach((b,i)=>d.pridej(new T.CylinderGeometry(.1,.1,.06,12),b,mx(0,3.3-i*.3,.25,PI/2)));roj(d,body('semafor').map(([x,z])=>[x,z,natocKUlici(data,x,z)]),'semafory')}

  // ---------- elektrárna na obzoru ----------
  const dnes=new T.Group(),rok86=new T.Group();
  {const d=new Dily();let oblouk=null;for(const [jm,h,b] of data.elektrarna){const v=[];for(let i=0;i<b.length;i+=2)v.push(new T.Vector2(b[i]/10,b[i+1]/10));if(/Confinement/.test(jm)){oblouk=v;continue}if(T.ShapeUtils.area(v)<0)v.reverse();const g=new T.ExtrudeGeometry(new T.Shape(v.map(p=>new T.Vector2(p.x,-p.y))),{depth:h,bevelEnabled:false});g.rotateX(-PI/2);d.pridej(g,/Reactor/.test(jm)?0xaaa89f:0x9b988e)}
    const m=sit(d,'elektrarna');m.castShadow=false;m.position.y=ZEM-3;
    if(oblouk){const cx=oblouk.reduce((a,p)=>a+p.x,0)/oblouk.length,cz=oblouk.reduce((a,p)=>a+p.y,0)/oblouk.length;let a=0,L=0;oblouk.forEach((p,i)=>{const q=oblouk[(i+1)%oblouk.length],l=p.distanceTo(q);if(l>L){L=l;a=Math.atan2(q.y-p.y,q.x-p.x)}});
      // Nový bezpečný sarkofág: oblouk 257 m široký, 162 m dlouhý, 108 m vysoký
      const s=new T.Shape();s.moveTo(-128,0);for(let i=0;i<=24;i++){const q=PI-i*PI/24;s.lineTo(cos(q)*128,108*Math.pow(sin(q),.72))}const g=new T.ExtrudeGeometry(s,{depth:162,bevelEnabled:false});g.translate(0,0,-81);const e=new Dily();e.pridej(g,0xc9cdd0);const q=sit(e,'sarkofag');q.castShadow=false;q.position.set(cx,ZEM-3,cz);q.rotation.y=-a;dnes.add(q);
      const k=new Dily();for(let i=0;i<8;i++)k.pridej(new T.CylinderGeometry(4.6-i*.12,4.7-i*.12,10,14),i%2?0xcfcbc0:0xa53a2a,mx(0,75+i*10,0));k.box(60,70,50,0xa8a69c,0,35,0);const w=sit(k,'komin');w.castShadow=false;w.position.set(cx,ZEM-3,cz);rok86.add(w);Z.elektrarna=[cx,cz,257,162,a]}}
  ko.add(dnes,rok86);rok86.visible=false;
  {const d=new Dily();d.box(1.9,.5,1.9,0x8c887d,0,.25,0).box(1.35,.75,1.35,0x9a968b,0,.85,0).box(1.55,.12,1.55,0x8c887d,0,1.28,0);const m=sit(d,'podstavec');m.position.set(766.8,ZEM,380.1);m.rotation.y=.4;kruhy.push([766.8,380.1,.95])} // podstavec sochy Prométhea před kinem
  // ozářený drapák, kterým se uklízely trosky u reaktoru (bod 3594181349 v OpenStreetMap)
  {const d=new Dily(),R=0x7c4a2c;for(let i=0;i<6;i++){const a=i*PI/3,p=(r,y)=>[cos(a)*r,y,sin(a)*r];d.tyc(p(.32,1.35),p(.95,1.12),.13,R,6,.15).tyc(p(.95,1.12),p(1.12,.55),.15,R,6,.12).tyc(p(1.12,.55),p(.72,.05),.12,R,6,.03).tyc(p(.2,1.95),p(.86,1.2),.05,0x55504a,6)}d.pridej(new T.CylinderGeometry(.42,.5,.42,14),R,mx(0,1.42,0)).pridej(new T.CylinderGeometry(.24,.3,.55,12),0x67462f,mx(0,1.85,0)).pridej(new T.TorusGeometry(.17,.045,8,16),0x55504a,mx(0,2.24,0));const m=sit(d,'drapak');m.position.set(-522.8,ZEM-.03,405);m.rotation.set(.06,.4,.1);kruhy.push([-522.8,405,1.25])}
  // vraky lodí v zátoce
  {const [x,z]=Z.kavarna;const d=new Dily();d.pridej(new T.CylinderGeometry(1.7,1.2,19,10,1,false,0,PI),0x6e4a38,mx(0,.3,0,0,0,PI/2)).box(7,1.9,2.4,0x9a9486,-2,1.5,0).box(2.6,1.5,2,0x8a8478,-3.5,3.1,0);let best=null;for(let r=8;r<80&&!best;r+=4)for(let q=0;q<16;q++){const X=x+cos(q*PI/8)*r,Y=z+sin(q*PI/8)*r;if(vodaV(X,Y)<-9){best=[X,Y];break}}if(best){const m=sit(d,'vrak');dnes.add(m);m.position.set(best[0],VODA-.2,best[1]);m.rotation.set(.24,1.1,.05);Z.vrak=[...best,19,4,1.1]}}
  // Raketa: křídlový člun na lince do Kyjeva (27 m), jen v roce 1986; kotví u břehu před kavárnou
  {const d=new Dily(),B=0xf1f1ec,M=0x2c5f9e,tr=[[-13.4,.5],[-12.5,1.7],[-6,2.15],[4,2.2],[9,1.7],[12,.8],[13.6,.05]];
    const pas=(y0,y1,k0,k1,b)=>{for(let i=0;i<tr.length-1;i++)for(const s of [-1,1]){const g=new T.BufferGeometry(),[a,w]=tr[i],[e,v]=tr[i+1],z=(i+1)/(tr.length-1),n=max(0,i/(tr.length-1)-.55)*1.5,q=max(0,z-.55)*1.5;g.setAttribute('position',new T.Float32BufferAttribute([a,y0+n,s*w*k0,e,y0+q,s*v*k0,e,y1+q,s*v*k1,a,y1+n,s*w*k1],3));g.setIndex(s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]);g.computeVertexNormals();d.pridej(g,b)}};
    pas(-.5,.55,.55,1,0x9c3b2b);pas(.55,.8,1,1.03,M);pas(.8,1.7,1.03,1,B);{const v=tr.map(([x,w],i)=>new T.Vector2(x,w)).concat([...tr].reverse().map(([x,w])=>new T.Vector2(x,-w))),g=new T.ShapeGeometry(new T.Shape(v));g.rotateX(-PI/2);d.pridej(g,B,mx(0,1.7,0))}
    d.box(13,1.25,3.5,B,-2.2,2.3,0).box(12.4,.62,3.56,0x22303a,-2.2,2.42,0).box(12.6,.14,3.7,B,-2.2,2.98,0);for(let i=0;i<12;i++)d.box(.12,.64,3.6,B,-8+i*1.08,2.42,0);d.box(3.2,1.25,2.7,B,3.3,3.3,0).box(2.7,.55,2.76,0x22303a,3.5,3.5,0).box(3.4,.13,2.9,B,3.3,3.98,0).box(1.5,.9,2.2,M,-9.6,2.2,0).tyc([2.4,4,0],[2,6,0],.05,B,6).box(.05,.5,.8,0xb3261c,2,5.6,.42);
    for(const x of [-8,6.5]){d.box(.9,.1,5.2,0x8f9698,x,-.35,0);for(const s of [-1,1])d.tyc([x,-.35,s*2.4],[x,.7,s*1.9],.07,0x8f9698,5)}
    const {k}=RAKETA,m=sit(d,'raketa');m.position.set(k[0],VODA+.45,k[1]);m.rotation.y=k[2];rok86.add(m)}

  return {ko,usecky,kruhy,rok(v){dnes.visible=!v;rok86.visible=!!v}}
}
function natocKUlici(data,x,z){let nej=1e9,u=0;for(const [k,,b] of data.ulice){if(k>4)continue;for(let i=0;i<b.length-2;i+=2){const ax=b[i]/10,az=b[i+1]/10,ex=b[i+2]/10-ax,ez=b[i+3]/10-az,t=max(0,min(1,((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez||1))),dx=ax+ex*t-x,dz=az+ez*t-z,d=hypot(dx,dz);if(d<nej){nej=d;u=Math.atan2(dx,dz)}}}return u}
