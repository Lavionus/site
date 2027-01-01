// Pripjať (Opus 5.6) – postavy protivníků: načtení sítě s kostrou (tools/pripjat/postavy.mjs) a pohyby počítané za běhu.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka} from '../mesto/latky.js';
import {tvarVeci,latkaVeci} from './modely.js';

const CESTA=new URL('.',import.meta.url).href,{sin,cos,PI,min,max,abs,exp}=Math,TY={2:Uint16Array,4:Uint32Array};
const sliby={};
// soubor 'postavy' = maroděr a pes, 'mrtvi' = nemrtví a hrubé verze všech postav (jméno_h)
export const nactiPostavy=(soubor='postavy')=>sliby[soubor]||(sliby[soubor]=(async()=>{const o=await fetch(CESTA+soubor+'.bin.gz');if(!o.ok){delete sliby[soubor];throw new Error(soubor+' '+o.status)}let b=await o.arrayBuffer();const u=new Uint8Array(b);if(u[0]===31&&u[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),Z=4+n,r={};
  for(const [j,M] of Object.entries(h)){const g=new T.BufferGeometry(),q=new Int16Array(b,Z+M.p[0],M.p[1]),P=new Float32Array(M.n*3);for(let i=0;i<M.n;i++)for(let k=0;k<3;k++)P[i*3+k]=q[i*4+k]/16000;
    g.setAttribute('position',new T.BufferAttribute(P,3));const n4=new Int8Array(b,Z+M.n8[0],M.n8[1]),N=new Int8Array(M.n*3),ao=new Uint8Array(M.n);for(let i=0;i<M.n;i++){for(let k=0;k<3;k++)N[i*3+k]=n4[i*4+k];ao[i]=n4[i*4+3]*2}g.setAttribute('normal',new T.BufferAttribute(N,3,true));g.setAttribute('aAO',new T.BufferAttribute(ao,1,true));
    g.setAttribute('aC',new T.BufferAttribute(new Uint8Array(b,Z+M.c[0],M.c[1]),4,true));g.setAttribute('skinIndex',new T.BufferAttribute(new Uint8Array(b,Z+M.s[0],M.s[1]),4));g.setAttribute('skinWeight',new T.BufferAttribute(new Uint8Array(b,Z+M.w[0],M.w[1]),4,true));g.setIndex(new T.BufferAttribute(new TY[M.i[2]](b,Z+M.i[0],M.i[1]),1));
    r[j]={g,kosti:M.kosti,vyska:M.vyska}}return r})());

const TELO=`vec3 q=vMist,b0=vC.rgb*vC.rgb,an=abs(vNm);float mm=floor(vMat+.5),w=length(fwidth(q));vec4 n=S1(q.xy*1.7+q.z+uTon.w),m=S1(q.zy*6.3+q.x*3.);vec3 c=b0;vec2 pp=an.x>an.z?q.zy:q.xy;float vy=0.;
  if(mm<.5){vec4 k=FO(F_NATERC,pp/.6);c=b0*(.45+k.rgb*1.5);vy=k.a*.0006;}   // kůže a guma
  else if(mm<1.5){vec4 k=FO(F_REZ,pp/.55);float rz=smoothstep(.25,.6,(k.r-k.b)/max(.02,k.r))*smoothstep(.45,.62,n.r);c=mix(b0*(.55+k.g*1.5),k.rgb*vec3(.8,.62,.5),rz*.45);}
  else if(mm<2.5){ // plátno: vazba, sepraná místa, špína odspodu
    vec4 l=FO(F_LATKA,pp/.24);vec3 t=b0*uTon.rgb;t=mix(vec3(dot(t,vec3(.35,.5,.15)))*vec3(.94,1.,.98),t,.58);c=t*mix(1.,l.g*2.8,.75);vec4 b2=FO(F_BETON,pp/.9+uTon.w);c*=mix(1.,b2.g*2.6,.6)*(.72+.5*n.g);c=mix(c,c*1.55+.012,smoothstep(.72,.98,vAO)*smoothstep(.45,.7,m.g)*.5);
    c=mix(c,vec3(.12,.10,.075)*(.6+.8*l.g),smoothstep(.62,.0,q.y)*.75*smoothstep(.32,.6,n.b));vy=l.a*.0010;}
  else if(mm<3.5){ // srst: prameny od hlavy k ocasu a po nohou dolů
    vec2 s=q.y<.42?vec2(pp.x*70.,q.y*7.):vec2(q.y*62.+sin(q.z*9.)*3.,q.z*8.);float a=S1(s*.055+q.x*.4).g,b=S1(s*.13+.4).b;c=b0*(.35+1.25*mix(.5,a*.65+b*.35,1.-smoothstep(.004,.02,w))*1.)*(.75+.5*n.g);c=mix(c,vec3(dot(c,vec3(.4,.4,.2))),.25);vy=(a+b)*.0022;}
  else if(mm>4.5&&mm<5.5&&uZivy>.5){ // živé oči: bělmo ve stínu víčka, hnědá duhovka, zornička
    vec2 oc=vec2(abs(q.x)-.0305,q.y-1.6728);float r=length(oc);c=vec3(.40,.37,.33)*smoothstep(.0062,.0005,oc.y);c=mix(c,vec3(.085,.042,.018)*(1.+.8*smoothstep(.0,-.004,oc.y)),smoothstep(.0061,.0053,r));c=mix(c,vec3(.004),smoothstep(.0029,.0022,r));}
  else if(mm>5.5&&mm<6.5&&uZivy>.5){ // živá kůže (Věra): teplý tón, ruměnec na tvářích, tmavší oči a rty
    vec4 k=FO(F_NATERC,pp/.21);c=vec3(.36,.215,.150)*(.80+k.g*.75)*(.90+.2*n.g);float hl=step(1.5,q.y)*step(.03,q.z);vec2 oc=vec2(abs(q.x)-.0305,q.y-1.673);c=mix(c,c*vec3(.72,.58,.55),hl*smoothstep(.024,.010,length(oc*vec2(.8,1.25)))*.75);float ry=.0062-oc.x*oc.x*22.;c=mix(c,vec3(.030,.018,.014),hl*smoothstep(.0026,.0008,abs(oc.y-ry))*step(abs(oc.x),.0145)*.9);c=mix(c,vec3(.085,.050,.032),hl*smoothstep(.0042,.0018,abs(oc.y-.0225+oc.x*oc.x*12.))*smoothstep(.020,.014,abs(oc.x))*.72);
    float rt=q.y-1.5992;c=mix(c,vec3(.29,.105,.085),hl*smoothstep(.0105,.0070,abs(rt)+q.x*q.x*16.)*step(abs(q.x),.022)*.85);c=mix(c,vec3(.085,.030,.026),hl*smoothstep(.0016,.0005,abs(rt+.0002-q.x*q.x*3.))*step(abs(q.x),.019)*.85);c=mix(c,c*vec3(1.18,.92,.90),hl*smoothstep(.035,.0,length(vec2(abs(q.x)-.040,q.y-1.632))));vy=k.a*.0004;}
  else if(mm>5.5&&mm<6.5){ // mrtvá kůže: skvrny, žilky, podlitiny kolem očí a krev u úst
    vec4 k=FO(F_NATERC,pp/.21+uTon.w);float zi=abs(m.r-.5),sk=smoothstep(.42,.66,n.g);c=b0*(.42+k.g*1.75);c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.80,.94,.78),.45);c*=mix(1.,.55,sk);c=mix(c,vec3(.075,.030,.045),(1.-smoothstep(.0,.045,zi))*.45*smoothstep(.4,.6,n.b));
    vec2 oc=vec2(abs(q.x)-.031,q.y-1.674);float hl=step(1.5,q.y);c=mix(c,vec3(.030,.014,.016),hl*step(.04,q.z)*smoothstep(.036,.014,length(oc*vec2(.85,1.15)))*.88);
    float us=smoothstep(.060,.016,length((q.xy-vec2(.004,1.588-.012*m.b))*vec2(1.,.85)))*step(.04,q.z);c=mix(c,vec3(.042,.008,.006),hl*us*smoothstep(.38,.62,m.g+us*.30)*.92);c=mix(c,vec3(.070,.012,.008),(1.-hl)*step(q.y,.97)*step(.7,q.y)*smoothstep(.48,.60,m.b+n.r*.2)*.85);vy=(k.a*.8+m.g*.5)*.0011;}
  else if(mm>6.5){float a=S1(vec2(q.x*9.+q.z*7.,q.y*.9)).g;c=b0*(.35+1.5*a);vy=a*.002;}
  if(uKrev>0.&&mm>1.5&&mm<2.5){float kr=smoothstep(.56,.66,S1(q.xy*vec2(1.5,1.1)+uTon.w*3.).r*.7+m.g*.3+.10*smoothstep(1.0,1.42,q.y)*step(0.,q.z))*uKrev;c=mix(c,vec3(.040,.010,.007)*(.6+.8*m.b),kr*.80);}
  #if KVALITA>0
  relief(vy,w);
  #endif
  vec3 V=normalize(vSvet-cameraPosition),R=reflect(V,gN);float F=pow(1.-max(0.,dot(-V,gN)),4.);gAO=vAO;vec3 ok=mix(vec3(1.12,1.,.80)*dot(okoli,vec3(.3,.5,.2)),okoli,smoothstep(.25,1.,uL)*.75);gEm=ok*uL*vAO*c*(.62+.38*gN.y);if(mm>4.5&&mm<5.5)gEm+=ok*uL*(.10+.8*F)*smoothstep(-.1,.5,R.y);else gEm+=ok*uL*F*.05*vAO;c=mix(c,vec3(.25,.03,.02),uZasah*.35);diffuseColor.rgb=c*mix(1.,vAO,.5);`;

// pohyb zvěře: trysk = od kolika m/s skáče, fb/fc = kmit v trysku a v kroku, krok/skok = rozkyv nohou, pase/cenich = o kolik skloní krk a hlavu, dolu = pokrčení předku, pulka = půlka šířky těla (leží na boku), osa = výška osy
const ZVIRE={srna:{trysk:3,fb:1.25,fc:4.0,krok:.34,skok:.95,vys:.10,pase:1.62,cenich:.10,dolu:.34,natah:.25,pulka:.11,osa:.45},divocak:{trysk:2.8,fb:1.75,fc:4.4,krok:.33,skok:.72,vys:.05,pase:.28,cenich:.34,dolu:.12,natah:.10,pulka:.17,osa:.40},zajic:{trysk:.5,fb:2.9,fc:7,krok:.5,skok:1.05,vys:.07,pase:.75,cenich:.45,dolu:.12,natah:.35,pulka:.055,osa:.12,skoky:1}};
// Jedna postava. poza: 'chod'|'mir'|'utok'|'mrtvy'|'rozhled' (hodnoty 0–1 se plynule prolínají)
export class Postava{
  constructor(data,typ,{ton=[1,1,1],zbran=null,mrtvak=false,velikost=1,zivy=false}={}){
    const M=data[typ];this.typ=typ;this.svit={value:1};this.zasah={value:0};this.faze=Math.random()*6;this.cas=Math.random()*9;this.v=0;this.b={mir:0,utok:0,mrtvy:0,cihat:0,rozhled:0,strazi:0,plazi:0,rev:0};this.mrtvak=mrtvak;this.zivy=zivy;this.povaha=[Math.random(),Math.random(),Math.random()];this.uk=0;
    const m=latka('postava',{znak:.25,def:{VNITREK:2},okoliK:0,uni:{uL:this.svit,uZasah:this.zasah,uKrev:{value:mrtvak?.55+Math.random()*.45:0},uZivy:{value:zivy?1:0},uTon:{value:new T.Vector4(...ton,Math.random()*3)}},vPars:'flat varying float vMat;attribute float aAO;attribute vec4 aC;varying float vAO;varying vec4 vC;varying vec3 vMist,vNm;',vTelo:'vAO=aAO;vC=aC;vMist=position;vNm=normal;vMat=aC.a*255./32.;',pars:'flat varying float vMat;varying float vAO;varying vec4 vC;varying vec3 vMist,vNm;uniform vec4 uTon;uniform float uL,uZasah,uKrev,uZivy;',telo:TELO});
    this.k={};const l=M.kosti.map(([j,,p])=>{const b=new T.Bone();b.name=j;b.sv=p;this.k[j]=b;return b});M.kosti.forEach(([,r,p],i)=>{const o=r<0?[0,0,0]:M.kosti[r][2];l[i].position.set(p[0]-o[0],p[1]-o[1],p[2]-o[2]);l[i].y0=l[i].position.y;if(r>=0)l[r].add(l[i])});
    this.ko=new T.Group();this.telo=new T.Group();this.ko.add(this.telo);const s=new T.SkinnedMesh(M.g,m);s.add(l[0]);this.telo.add(s);this.ko.updateMatrixWorld(true);s.bind(new T.Skeleton(l));s.castShadow=s.receiveShadow=true;s.frustumCulled=false;s.renderOrder=2;this.sit=s;const H=data[typ+'_h'];if(H){const d=new T.SkinnedMesh(H.g,m);this.telo.add(d);d.updateMatrixWorld(true);d.bind(s.skeleton,s.bindMatrix);d.castShadow=d.receiveShadow=true;d.frustumCulled=false;d.renderOrder=2;d.visible=false;this.dal=d}this.ko.scale.setScalar(velikost);this.velikost=velikost;this.ko.name='postava_'+typ;
    if(zbran){const z=new T.Mesh(tvarVeci(zbran),latkaVeci({svit:this.svit,znak:.25}));z.position.set(-.045,-.335,.092);z.rotation.set(-PI/2+(zbran==='pistole'?.05:.9),0,0);z.castShadow=true;z.frustumCulled=false;z.renderOrder=2;this.k.predP.add(z);this.zbran=z}}
  // z dálky stačí hrubá síť; přepíná se s rezervou, ať na hranici neproblikává
  podrobne(d){if(!this.dal)return;const h=this.dal.visible?d>10.5:d>12.5;this.dal.visible=h;this.sit.visible=!h}
  // svetovy bod ústí nebo hlavy
  bod(j,x=0,y=0,z=0){return this.k[j].localToWorld(new T.Vector3(x,y,z))}
  hybej(dt,{rychlost=0,poza='chod',utok=null,cihat=0,strazi=0,rev=0}={}){
    const k=this.k,b=this.b,n=(j,c,r=8)=>{b[j]+=(c-b[j])*(1-exp(-dt*r))};this.cas+=dt;this.v+=(rychlost-this.v)*(1-exp(-dt*8));n('mir',poza==='mir'?1:0,9);n('rozhled',poza==='rozhled'?1:0,4);n('cihat',cihat,5);n('strazi',strazi,5);n('rev',rev,7);if(utok!=null)b.utok=utok;else n('utok',0,10);if(poza==='mrtvy')b.mrtvy=min(1,b.mrtvy+dt*1.9);else b.mrtvy=0;this.zasah.value=max(0,this.zasah.value-dt*4);
    n('plazi',this.plazi?1:0,4);this.typ==='pes'?this.pes(k,b):ZVIRE[this.typ]?this.zvire(k,b,ZVIRE[this.typ]):this.mrtvak?this.nemrtvy(k,b):this.clovek(k,b);const v=this.v/this.velikost;this.faze+=dt*(this.typ==='pes'?(v>3?v*2.1:v*4.6):ZVIRE[this.typ]?(v>ZVIRE[this.typ].trysk?v*ZVIRE[this.typ].fb:v*ZVIRE[this.typ].fc):this.mrtvak?(b.plazi>.5?v*4.2:v>2.4?v*2.5:v*4.1):v>2.6?v*2.35:v*3.6)}
  // Nemrtvý: jedna noha se vleče, trup visí dopředu a houpe se, ruce visí, při útoku sahají před sebe. plazi = bez nohou po břiše
  nemrtvy(k,b){
    const v=this.v/this.velikost,f=this.faze,t=this.cas,[p1,p2,p3]=this.povaha,be=min(1,max(0,(v-2)/1.4)),A=min(1,v/.45)*(.24+.13*min(v,2)+.16*be),s=sin(f),c=cos(f),q=b.mrtvy,e=q*q*(3-2*q),d=1-e,m=b.mir,z=this.zasah.value,u=b.utok,P=b.plazi*d,S=1-P,L=p1<.5?1:-1,kul=.45+.35*p2,h=sin(t*.9+p3*9),trh=max(0,sin(t*2.3+p2*7)-.93)*6;
    k.panev.position.y=k.panev.y0-(.035+.03*abs(s)*A*2+.05*b.cihat)*S+be*.03*abs(c);k.panev.rotation.set(0,s*.16*A*2*S,(c*.10*A*2+.03*L)*S);
    for(const [j,l,n,o] of [['stehL','lytL','nohaL',1],['stehP','lytP','nohaP',-1]]){const vl=o===L&&be<.5,am=vl?1-kul*(1-be):1,sv=(-A*1.05*s*o*am-.06-(vl?.0:.04))*S,ko=(.10+(vl?.10:0)+A*(1.05+be)*max(0,c*o)*am)*S;
      k[j].rotation.set(sv*d+P*(.10*s*o),(vl?-.32*o:.06*o)*d*S,(.035*o+.02*(vl?1:0)*o)*d+P*.12*o);k[l].rotation.set(ko*d+P*.12+e*(o>0?.45:.12),0,0);k[n].rotation.set((-sv-ko)*.6*d*S+P*1.0+(vl?.16*d*S:0),0,0)}
    const ut=sin(min(1,u)*PI);k.trup.rotation.set((.24+.10*p2+be*.16+ut*.34+.02*h-z*.42+b.cihat*.08)*S*d-P*.30,(-s*.12*A*2+.09*h*(1-m))*d,(-c*.11*A*2+.07*L+.03*h)*S*d);
    k.hlava.rotation.set((-.16-.10*p2-be*.12-ut*.30+trh*.12+z*.45)*S*d-P*.75,(b.rozhled*h*.55+(p3-.5)*.35*(1-m)+trh*.2)*d,((p1-.5)*.62+.08*h)*d);
    if(b.rev>.01){const R=b.rev*d*S;k.trup.rotation.x-=(.62+.03*sin(t*31))*R;k.hlava.rotation.x-=(.45+.04*sin(t*37))*R;k.hlava.rotation.z*=1-R}
    const el=.42+.35*p3;for(const [a,l,o] of [['pazeL','predL',1],['pazeP','predP',-1]]){const w=o===L?1:.8,kl=(-.28-.22*w+A*.55*s*o+.05*h)*(1-m),na=-(1.30+.16*sin(t*2.1+o)+.10*w)*m,ra=ut*(-.35+.5*u);
      k[a].rotation.set(((kl+na+ra)*S+P*(-2.55+.55*s*o))*d-e*.5,m*.10*sin(t*1.7+o*2)*d*S,(-.17*(1-m)-(.34+.05*sin(t*1.3+o))*m)*o*d*S+e*.9*o+P*.05*o);k[l].rotation.set((-el*w*(1-m)-(.30+.25*(1-ut)+.10*sin(t*2.6+o))*m)*d*S-P*(.55+.45*c*o)*d-e*.25,0,0)}
    const pad=this.padP??(this.padP=Math.random()<.55?1:-1);if(P>.3)this.padP=1;const ro=P*1.46+e*(pad>0?1.50-P*1.46:-1.50);this.telo.rotation.x=ro;this.telo.rotation.z=S*0+P*s*.05;this.telo.position.y=P*.17*d+e*(pad>0?.16:.24)-sin(q*PI)*.08*S;this.telo.position.z=-P*.95*d-e*(pad>0?.55:-.35)*1;if(e)k.hlava.rotation.y=.7*e*L}
  clovek(k,b){
    const v=this.v,f=this.faze,be=min(1,max(0,(v-2)/1.6)),A=min(1,v/.7)*(.30+.10*min(v,2)+.22*be),s=sin(f),c=cos(f),t=this.cas,d=1-b.mrtvy,kl=b.cihat*.5,m=b.mir,z=this.zasah.value;
    k.panev.position.y=k.panev.y0-kl*.20-A*.05*abs(s)+be*.04*abs(c);k.panev.rotation.set(0,s*.10*A*2,0);
    for(const [j,l,n,q] of [['stehL','lytL','nohaL',1],['stehP','lytP','nohaP',-1]]){const sv=-A*1.15*s*q-kl*.75,kol=.06+A*(1.25+be*.9)*max(0,c*q)+kl*1.35;k[j].rotation.set(sv*d-.03,0,.02*q);k[l].rotation.set(kol*d+b.mrtvy*(q>0?.35:.1),0,0);k[n].rotation.set((-sv-kol)*.55*d,0,0)}
    k.trup.rotation.set(.05+be*.20+kl*.35+sin(t*1.7)*.012-z*.25,-s*.14*A*2*(1-m),0);k.hlava.rotation.set(-.04-be*.14-kl*.25+z*.3,b.rozhled*sin(t*1.15)*.85+b.strazi*sin(t*.5)*.4,0);
    const el=.32+be*1.0;k.pazeL.rotation.set(A*.95*s*(1-m)-m*1.28,m*-.32,(.02+.03*sin(t*1.7))*(1-m)+m*.12);k.predL.rotation.set(-el*(1-m)-m*.42,0,0);k.pazeP.rotation.set(-A*.95*s*(1-m)-m*1.40-.10,m*.16,-.02);k.predP.rotation.set(-el*(1-m)-m*.12,0,0);
    if(this.zbran&&!m){k.pazeP.rotation.x-=.18;k.predP.rotation.x-=.35}
    const u=b.utok;if(u>0&&!m){const na=min(1,u/.5),sek=max(0,(u-.5)/.5);k.pazeP.rotation.x=-.5-1.9*na+1.9*Math.min(1,sek*1.7);k.pazeP.rotation.z=.25*na-.7*sek;k.predP.rotation.x=-1.1*na+.7*sek;k.trup.rotation.y=.45*na-.95*sek;k.trup.rotation.x+=.22*sek}
    if(this.zivy){k.pazeL.rotation.z-=.15;k.pazeP.rotation.z+=.15;if(!this.sedi)k.hlava.rotation.y+=(this.pohled||0)*.7}
    if(this.sedi===2){ // sedí s rukama v klíně a dívá se na hráče
      k.panev.position.y=k.panev.y0;for(const [j,l,n,o] of [['stehL','lytL','nohaL',1],['stehP','lytP','nohaP',-1]]){k[j].rotation.set(-1.46,0,.05*o);k[l].rotation.set(1.42,0,0);k[n].rotation.set(.04,0,0)}
      const dy=sin(t*1.5)*.016;k.trup.rotation.set(.20+dy,(this.pohled||0)*.15,0);k.hlava.rotation.set(.04-dy+(this.pohled?-.14:.16),(this.pohled||0)*.8,.05*sin(t*.4));for(const [a,l,o] of [['pazeL','predL',1],['pazeP','predP',-1]]){k[a].rotation.set(-.40,0,-.13*o);k[l].rotation.set(-.98,-.50*o,0)}return}
    if(this.sedi){ // sedí na lavici u kormidla, levá ruka vzad na rukojeti motoru
      k.panev.position.y=k.panev.y0;for(const [j,l,n,o] of [['stehL','lytL','nohaL',1],['stehP','lytP','nohaP',-1]]){k[j].rotation.set(-1.42,0,.10*o);k[l].rotation.set(1.05,0,0);k[n].rotation.set(.30,0,0)}
      k.trup.rotation.set(.16+sin(t*1.7)*.012,.12,0);k.hlava.rotation.set(-.10,sin(t*.4)*.35,0);k.pazeL.rotation.set(.75,0,.22);k.predL.rotation.set(-.35,0,0);k.pazeP.rotation.set(-.62,0,-.06);k.predP.rotation.set(-.75,0,0);return}
    const q=b.mrtvy,e=q*q*(3-2*q);this.telo.rotation.x=-e*1.50;this.telo.position.y=e*.27-sin(q*PI)*.10;if(q){k.pazeL.rotation.z=.9*e;k.pazeP.rotation.z=-1.1*e;k.pazeP.rotation.x=-.2;k.pazeL.rotation.x=-.3;k.hlava.rotation.y=.5*e;k.hlava.rotation.x=-.1}}
  pes(k,b){
    const v=this.v,f=this.faze,g=min(1,max(0,(v-2.8)/1.2)),A=min(1,v/.5)*(.32+.09*min(v,3)+.22*g),t=this.cas,d=1-b.mrtvy,kl=b.cihat,z=this.zasah.value,R=(a,w)=>a*(1-g)+w*g;
    const n=[['pL','pL2',R(f,f),1],['pP','pP2',R(f+PI,f+.5),1],['zL','zL2',R(f+PI,f+2.7),0],['zP','zP2',R(f,f+3.1),0]];
    k.zad.position.y=k.zad.y0-kl*.05+abs(sin(f+.6))*.03*A-g*.02;k.zad.rotation.set(g*.13*sin(f+1.2)*A*1.5+kl*.03,0,0);k.hrud.rotation.set(-g*.26*sin(f+1.2)*A*1.4+kl*.06,sin(f)*.05*(1-g)*A,0);
    for(const [j,l,p,pr] of n){const s=sin(p),c=cos(p),sv=-A*(1.05+.35*g)*s;k[j].rotation.set((sv+(pr?-kl*.12:kl*.10))*d,0,0);k[l].rotation.set(((pr?1:-1)*0+(pr?A*1.35*max(0,c):-A*.9*max(0,c)*.6+A*.5*max(0,-c)*0)+kl*(pr?.2:-.15))*d,0,0)}
    k.hlava.rotation.set(.10+kl*.42+g*.18-b.rozhled*.15+sin(t*1.3)*.02-b.utok*.35+z*.4,b.rozhled*sin(t*1.6)*.7+b.strazi*sin(t*.6)*.3,0);k.celist.rotation.set(max(0,max(this.stek||0,b.utok*.55)+g*.16+.03*sin(t*7)),0,0);k.ocas.rotation.set(-.25+kl*.35-g*.9+b.strazi*.2,sin(t*(3+v))*.22*(1-kl),0);this.stek=max(0,(this.stek||0)-.03);
    const q=b.mrtvy,e=q*q*(3-2*q);this.telo.rotation.z=e*1.48;this.telo.position.y=e*.10;this.telo.position.x=e*.25;if(q){for(const j of ['pL','pP'])k[j].rotation.x=-.5*e;for(const j of ['zL','zP'])k[j].rotation.x=.4*e;k.hlava.rotation.set(.2,.0,-.35*e);k.celist.rotation.x=.15}}
  // zvěř: kosti jako pes a navíc krk; b.mir = pase se, b.rozhled = zvedne hlavu a rozhlíží se, utok = ryje hlavou vzhůru
  zvire(k,b,Z){
    const v=this.v,f=this.faze,g=min(1,max(0,(v-Z.trysk*.8)/(Z.trysk*.35))),A=min(1,v/.4)*(Z.krok+(Z.skok-Z.krok)*g),t=this.cas,d=1-b.mrtvy,z=this.zasah.value,R=(a,w)=>a*(1-g)+w*g,pa=b.mir*d*(1-min(1,v)),sp=Z.skoky?1:g,zv=.5+.5*sin(t*.9+this.povaha[0]*9);
    const n=[['pL','pL2',R(f,f),1],['pP','pP2',R(f+PI,f+.35),1],['zL','zL2',R(f+PI,f+2.9),0],['zP','zP2',R(f,f+3.15),0]];
    k.zad.position.y=k.zad.y0+abs(sin(f+.6))*Z.vys*A*(.35+sp)-pa*Z.dolu*.25;k.zad.rotation.set(sp*.20*sin(f+1.2)*A*1.4+pa*Z.dolu*.9,0,0);k.hrud.rotation.set(-sp*.34*sin(f+1.2)*A*1.4+pa*Z.dolu*.4,sin(f)*.04*(1-g)*A,0);
    for(const [j,l,p,pr] of n){const s=sin(p),c=cos(p),sv=-A*s*(pr?1:1.1);k[j].rotation.set((sv-pa*Z.dolu*(pr?1.25:.9))*d,0,0);k[l].rotation.set((pr?A*1.5*max(0,c):-A*1.15*max(0,c))*d,0,0)}
    const ot=(b.rozhled*sin(t*.8+this.povaha[1]*6)*.75+(1-b.rozhled)*(1-pa)*sin(t*.37)*.2)*d;
    k.krk.rotation.set((pa*(Z.pase-.10*zv)+g*Z.natah-b.rozhled*.12+sin(t*1.1)*.015-b.utok*.3+z*.3)*d,ot*.5,0);k.hlava.rotation.set((pa*Z.cenich-g*Z.natah*.55+b.utok*-.55)*d,ot*.6,0);k.celist.rotation.set((pa*.14*max(0,sin(t*7.5))+b.utok*.35)*d,0,0);k.ocas.rotation.set(-g*.9,sin(t*(2.2+v))*.25,0);
    const q=b.mrtvy,e=q*q*(3-2*q);this.telo.rotation.z=e*1.50;this.telo.position.y=e*Z.pulka-sin(q*PI)*Z.vys;this.telo.position.x=e*Z.osa;if(q){for(const j of ['pL','pP'])k[j].rotation.x=-.45*e*(j==='pL'?1:.6);for(const j of ['zL','zP'])k[j].rotation.x=.38*e*(j==='zL'?1:.5);k.krk.rotation.set(.35*e,0,-.18*e);k.hlava.rotation.set(-.1,0,-.22*e);k.celist.rotation.x=.10}}
  zrus(){this.ko.parent?.remove(this.ko);this.sit.skeleton.dispose();this.sit.material.dispose()}
}
