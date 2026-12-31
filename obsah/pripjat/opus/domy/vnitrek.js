// Pripjať (Opus 5.6) – vnitřky domů ve scéně: vchody, vstup dovnitř a ven, stavba pater za chůze, kolize a otevírání dveří.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {viditelne,pridejOkna} from './viditelnost.js';
import {latka,mu,Dily,ZEM} from '../mesto/latky.js';
import {nahoda,planDomu,vyberVchody,vyskaV,patroZ,mistnost,stenyDomu,DRUHY,TELO} from './plan.js';
import {spolecne} from '../materialy.js';
import {vybavPatro,oknaMistnosti,VYSKA_TELA,sitPatra} from './vybaveni.js';
import {patro,Sit} from './stavba.js';

const {min,max,abs,hypot,floor,cos,sin,PI}=Math,NAZVY={kuchyn:'Kuchyň',obyvak:'Obývací pokoj',loznice:'Ložnice',predsin:'Předsíň',koupelna:'Koupelna',komora:'Komora',sklad:'Sklad',dilna:'Dílna',prodejna:'Prodejna',ordinace:'Ordinace',pokoj:'Nemocniční pokoj',hotelovy:'Hotelový pokoj',ustredna:'Telefonní ústředna',trida:'Třída',kabinet:'Kabinet',kancelar:'Kancelář',chodba:'Chodba',schody:'Schodiště',vestibul:'Vstupní hala',satna:'Šatna',kinosal:'Kinosál',sal:'Sál'};
const uSm={value:new T.Vector4},uOsa={value:new T.Vector4(1,0,0,0)},SV_PARS='attribute float aL;attribute vec4 aS,aU;varying float vL;varying vec4 vS,vU;',SV_TELO='vL=aL;vS=aS;vU=aU;',
  SVIT='gEm=diffuseColor.rgb*(mix(okoli,vec3(1.08,1.,.87)*dot(okoli,vec3(.3,.5,.2)),.62)*vL*(.80+1.1*vL)*gAO+uSlJas*dot(vS,uSm)*.26*(.4+.6*gAO));';
const ZDI_F=`
vec4 A=vU;float dr=floor(vB.x+.5),sd=vB.y,u=A.x,v=A.y,W=A.z,H=A.w,st=1.-uRok,w=max(fwidth(u),fwidth(v));vec3 N0=gN;
vec4 n1=S1(vec2(u,v)*.13+sd*3.1),n2=S1(vec2(u,v)*.61+sd*1.7);
float h1=hash(vec2(sd,1.3)),h2=hash(vec2(sd,7.7)),ko=min(min(u,W-u),min(v,H-v));gAO=dr>11.5||dr>7.5&&W<4.?.95:mix(.74,1.,smoothstep(0.,.55,ko));
vec2 pp=vec2(u,v)+vec2(fract(sd*7.31)+gN.x*1.37+gN.z*2.71,fract(sd*3.17))*3.;                          // každá stěna má jiný výřez povrchů
vec3 c;float pm=1.,lem=0.,vy=0.,od=n1.r*.62+n2.r*.38;
if(dr<4.5){if(v>H-.05)gN=N0=vec3(0.,-1.,0.); // stěny; v hraně u stropu slunce nesvítí
  float t=clamp((od-.455)*3.1+.16*exp(-v*2.4)+.30*exp(-(H-v)*2.2)*smoothstep(.35,.7,n1.g),0.,1.)*st;
  if(dr<.5){vec3 b=h1<.25?vec3(.19,.33,.33):h1<.5?vec3(.25,.35,.22):h1<.72?vec3(.50,.37,.16):h1<.88?vec3(.15,.27,.41):vec3(.44,.23,.18),bi=vec3(.62,.60,.54);float ho=1.42+.2*h2,li=smoothstep(ho-w,ho+w,v);
    vec3 ba=mix(b,bi,li);ba=mix(ba,vec3(.17,.12,.08),smoothstep(.02+w,.012,abs(v-ho))*.8);c=malba(pp,ba,t*mix(1.,.85,li),pm,lem);c=mix(c,ba*(.94+.1*n2.g),uRok*.8);vy=pm*.0016+lem*.0022;}
  else if(dr<1.5){vec3 a=h1<.2?vec3(.62,.52,.36):h1<.4?vec3(.44,.50,.37):h1<.6?vec3(.58,.44,.36):h1<.8?vec3(.42,.47,.52):vec3(.60,.55,.42);
    vec3 ta=h2<.5?FO(F_TAPETA1,vec2(u,v)/1.06+sd).rgb:FO(F_TAPETA2,vec2(u,v)/1.06+sd).rgb;ta=mix(vec3(dot(ta,vec3(.3,.6,.1))),ta,.8)*2.6*a;float sv=abs(mod(u,.53)-.265);ta*=1.-.22*smoothstep(.006+w,.001,.265-sv);
    float pas=hash(vec2(floor(u/.53),sd)),vis=.25+1.25*pas+.5*(n1.r-.5),tr=FO(F_NATER,pp/1.6+.4).a,sh=H-v+(tr-.5)*.55,vi=step(.52,pas)*st,pr=smoothstep(vis+.02,vis,sh)*vi,kr=smoothstep(vis+.16,vis+.02,sh)*(1.-pr)*vi;  // pásy odchlíplé od stropu a jejich přehnutý okraj
    float dz=clamp((od-.52)*2.6,0.,1.)*st,dp=smoothstep(dz-.06,dz-.03,tr);pm=min(1.-pr,mix(1.,dp,st));lem=max(kr,smoothstep(dz+.10,dz,tr)*step(.02,dz)*pm);
    vec3 om=FP(F_OMITKA,pp/2.1,n2.r).rgb*vec3(1.05,.97,.84);om=mix(om,om*vec3(.86,.76,.58),smoothstep(.45,.6,n2.g));om*=1.-.4*smoothstep(dz-.2,dz-.05,tr)*(1.-pm)*(1.-pr);c=mix(om,mix(ta,vec3(.62,.58,.48),kr*.75),pm);c*=1.+.12*lem;
    c=mix(c,c*vec3(.62,.50,.34),smoothstep(.50,.80,S2(vec2(u,v)*.45+sd).g)*.75*st);vy=pm*.0009+kr*.004;}
  else if(dr<2.5){float ho=1.95,li=smoothstep(ho-w,ho+w,v);vec2 q=vec2(u,v)/.15,f=abs(fract(q)-.5),id=floor(q);float hs=hash(id+sd),sp=smoothstep(.482-w*3.,.495,max(f.x,f.y))*(1.-smoothstep(.02,.06,w));
    vec3 sn=FO(F_NATERC,pp/1.4+.2*hash2(id)*step(w,.01)).rgb*2.5,om=FP(F_OMITKA,pp/2.1,n2.r).rgb;vec3 k=(h1<.4?vec3(.66,.67,.63):h1<.7?vec3(.47,.58,.59):vec3(.56,.60,.47))*(.90+.18*hs)*mix(vec3(1.),sn,.55*st);k=mix(k,vec3(.24,.225,.19),sp*.85);float nic=step(hs,(.05+.55*smoothstep(.50,.68,od))*st);k=mix(k,om*.8*(1.-.35*sp),nic);
    vec3 b=malba(pp,vec3(.60,.585,.53),t,pm,lem);c=mix(k,b,li);pm=mix(1.-nic,pm,li);vy=mix((1.-sp)*(1.-nic)*.0025,pm*.0016+lem*.002,li);if(li<.5)gEm+=okoli*vL*(1.-nic)*(1.-sp)*.10*pow(1.-max(0.,dot(normalize(cameraPosition-vSvet),gN)),3.);}
  else{vec4 ci=FO(F_CIHLY,pp/1.15);c=malba(pp,vec3(.60,.59,.54),clamp(t*1.3+.12,0.,1.),pm,lem);c=mix(mix(ci.rgb*1.6,c,smoothstep(.52,.44,od)),c,pm);vy=pm*.002+ci.a*.004*(1.-pm);}
  float vl=smoothstep(.42,.75,S2(vec2(u*.35+sd,v*.09)).g)*smoothstep(H-1.4,H,v+n1.g*.8);c*=1.-st*.50*vl;   // zatékání od stropu, plíseň, mokro u země
  float pl=smoothstep(.60,.80,n1.g*.55+n2.b*.5-.2*smoothstep(.0,1.1,min(v,H-v)));c=mix(c,vec3(.060,.070,.045)*(.5+n2.b),st*pl*.8*smoothstep(.30,.62,FO(F_NATERC,pp*1.1).a));
  c*=1.-st*.38*exp(-v*5.)*(.6+.6*n1.b);
}else if(dr<9.5){ // podlahy
  if(dr<5.5){vec2 q=vec2(u,v)/.42,g=fract(q);float o=mod(floor(q.x)+floor(q.y),2.);if(o>.5)g=g.yx;float l=floor(g.x*6.),hs=hash(vec2(l,o)+floor(q)*3.+sd),sp=smoothstep(.38,.49,abs(fract(g.x*6.)-.5))*(1.-smoothstep(.01,.05,w)),kn=smoothstep(.47,.495,abs(g.y-.5))*(1.-smoothstep(.01,.05,w));
    vec2 wp=g*.42/.62+vec2(hs*7.3,fract(hs*31.)*5.),dx=dFdx(vec2(u,v))/.62,dy=dFdy(vec2(u,v))/.62;vec4 dv=textureGrad(foto,vec3(wp,F_DREVO),dx,dy);c=dv.rgb*mix(vec3(.72,.46,.25),vec3(1.12,.76,.44),hs);float ch=step(hs,(.10*smoothstep(.46,.6,od)+.012)*st);c=mix(c,vec3(.085,.07,.055),max(sp*.65,max(kn*.5,ch)));vy=dv.a*.0012-sp*.002-ch*.006;
    gN=normalize(gN+vec3(hs-.5,0.,fract(hs*7.)-.5)*.14*st*smoothstep(.42,.58,n1.g));c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),.30*uRok);}
  else if(dr<6.5){vec2 q=vec2(u,v)/.3;float o=mod(floor(q.x)+floor(q.y),2.);c=h1<.5?mix(vec3(.31,.17,.10),vec3(.43,.31,.20),o):mix(vec3(.20,.24,.19),vec3(.37,.38,.30),o);c*=mix(vec3(1.),FO(F_NATERC,pp/1.6).rgb*2.5,.8*st);vec4 be=FP(F_BETON,pp/2.,n2.r);float dz=clamp((od-.50)*3.,0.,1.)*st,tr=FO(F_NATER,pp/2.3).a;pm=mix(1.,smoothstep(dz-.06,dz-.03,tr),st);c=mix(be.rgb*.85,c*(1.+.25*smoothstep(dz+.08,dz,tr)*step(.02,dz)),pm);vy=pm*.002;}
  else if(dr<7.5){vec2 q=vec2(u,v)/.2,f=abs(fract(q)-.5);float hs=hash(floor(q)+sd),o=mod(floor(q.x)+floor(q.y),2.),sp=smoothstep(.478-w*2.,.495,max(f.x,f.y))*(1.-smoothstep(.02,.07,w));c=(h1<.5?mix(vec3(.38,.235,.155),vec3(.50,.455,.35),o):mix(vec3(.33,.35,.33),vec3(.53,.52,.47),o))*(.85+.25*hs)*mix(vec3(1.),FO(F_NATERC,pp/1.5).rgb*2.5,.75*st);c=mix(c,vec3(.17,.155,.13),sp*.85);
    float nic=step(hs,(.03+.35*smoothstep(.52,.68,od))*st);c=mix(c,FO(F_BETON,pp/2.).rgb*.65,nic);vy=(1.-sp)*(1.-nic)*.002+(hs-.5)*.001;}
  else if(dr<8.5){vec4 be=FP(F_BETON,pp/2.2,n1.b);c=be.rgb;vy=be.a*.0015;}
  else{float q=u/.135,hs=hash(vec2(floor(q),sd)),sp=smoothstep(.42,.49,abs(fract(q)-.5))*(1.-smoothstep(.015,.05,w));vec2 wp=vec2(u/.9+hs*3.7,v/1.7+hs*9.1),dx=dFdx(vec2(u/.9,v/1.7)),dy=dFdy(vec2(u/.9,v/1.7));vec4 dv=textureGrad(foto,vec3(wp,F_DREVO),dx,dy);
    vec3 na=mix(vec3(.36,.135,.060),vec3(.42,.19,.085),hs);float dz=clamp((od-.38)*2.6+.25*(dv.a-.5),0.,1.)*st,tr=FO(F_NATER,vec2(pp.x,pp.y*.45)/1.4).a;pm=mix(1.,smoothstep(dz-.05,dz-.01,tr),st);c=mix(dv.rgb*vec3(.92,.80,.64),na*mix(vec3(1.),FO(F_NATERC,pp/1.6).rgb*2.5,.7*st),pm);c=mix(c,vec3(.04,.036,.03),sp*.9);vy=pm*.0008+dv.a*.0012*(1.-pm)-sp*.004;}
  // prach, opadaná omítka, střepy a listí z fotografie; u stěn a pod vlhkými stropy víc, zarůstá mechem
  float okr=1.-smoothstep(0.,1.1,min(min(u,W-u),min(v,H-v)));vec4 su=FP(F_SUT,pp/1.9,n2.g);float ps=st*(clamp((n1.g-.47)*2.6,0.,.6)+.40*okr*smoothstep(.35,.6,n2.r+.1)+.30*clamp((n1.b-.54)*4.,0.,1.));
  float m=smoothstep(.74-ps*.95,.84-ps*.95,su.a*.8+.2*n2.r);c=mix(c,su.rgb*vec3(1.02,.97,.88),m*.94);vy=mix(vy,su.a*.006,m);c=mix(c,vec3(.32,.29,.235)*(.7+.6*n2.b),st*(.14+.34*smoothstep(.38,.62,n1.g))*(1.-m));
  vec4 me=FO(F_MECH,pp/.62);float mm=st*smoothstep(.0,.16,(n1.r*.7+n2.b*.28+.40*smoothstep(.10,.5,vL)+.12*okr)-.86+(me.a-.5)*.30);c=mix(c,me.rgb*vec3(1.15,1.05,.9)*(.75+.5*n2.g),mm);vy=mix(vy,.006+me.a*.005,mm);c*=1.-.35*st*smoothstep(.0,.5,mm)*(1.-mm);
}else if(dr<10.5){float t=clamp((od-.43)*2.9,0.,1.)*st;vec4 m2=S2(vec2(u,v)*.45+sd);c=malba(pp,vec3(.64,.63,.585),t,pm,lem);float kap=smoothstep(.55,.8,m2.g),ok=smoothstep(.35,.5,m2.g)*(1.-smoothstep(.55,.62,m2.g));c=mix(c,c*vec3(.60,.42,.22),st*(ok*.75+kap*.5));c=mix(c,vec3(.06,.07,.045),st*smoothstep(.66,.82,n1.g+.2*(n2.b-.5))*.8);vy=pm*.0016+lem*.003;}
else if(dr<11.5){c=malba(pp*1.3,vec3(.58,.57,.52),clamp((od-.38)*2.4,0.,1.)*st,pm,lem);vy=pm*.001;}
else c=FO(F_BETON,pp/2.).rgb*.85;
#if KVALITA>0
relief(vy,w);
#endif
gAO*=1.+.9*dot(gN-N0,vec3(.35,.75,.25));
diffuseColor.rgb=c;${SVIT}`;
const KUSY_F=`
vec3 b0=mix(vec3(dot(vU.rgb,vec3(.3,.55,.15))),vU.rgb,.95),q=vSvet,N0=gN;float m=floor(vU.a+.5),st=1.-uRok,nahore=smoothstep(.6,.95,gN.y),w=max(fwidth(q.x)+fwidth(q.z),fwidth(q.y));vec3 c=b0;
vec2 ho=vec2(dot(q.xz,uOsa.xy),dot(q.xz,vec2(-uOsa.y,uOsa.x)));vec3 tn=vec3(-gN.z,0.,gN.x);vec2 pp=abs(gN.y)>.75?ho.yx:vec2(dot(q,tn)/max(.2,length(tn)),q.y);                        // povrch leží na ploše: vodorovné v osách domu, svislé podél stěny
vec4 n1=S1((q.xz+q.yy)*.29),n2=S1(pp*1.3);float od=n1.r*.5+n2.r*.5,vy=0.;
if(m<.5){float dr=smoothstep(.22,.5,1.-min(vU.r,min(vU.g,vU.b))/max(.01,max(vU.r,max(vU.g,vU.b))));vec4 dv=FO(F_DREVO,pp/vec2(.55,.9));vec3 pi=FO(F_NATERC,pp/1.1).rgb*2.5;c=b0*mix(pi,dv.rgb*2.9,dr);c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),.18*dr*st);float t=clamp((od-.50)*3.,0.,1.)*st,tr=FO(F_NATER,pp/.8).a,o=smoothstep(t-.05,t-.02,tr);c=mix(c,FO(F_DREVO,pp/vec2(.4,.8)+.3).rgb*vec3(.82,.72,.58),(1.-o)*st);vy=o*.0008+dv.a*.0006;}
else if(m<1.5){vec4 rz=FO(F_REZ,pp/.9);float ch=smoothstep(.10,.38,(rz.r-rz.b)/max(.02,rz.r)),kr=clamp((od-.42)*4.,0.,1.)*st;ch=smoothstep(.55,.75,ch*.6+kr*.55)*st;c=mix(b0*mix(vec3(1.),vec3(dot(rz.rgb,vec3(3.2))*.34),.6*st),rz.rgb*vec3(1.05,.88,.75)*.8,ch);vy=-ch*.0008+rz.a*.0006;}
else if(m<2.5){vec4 la=FO(F_LATKA,pp/.45);c=b0*la.rgb*2.8;c*=mix(vec3(1.),FO(F_NATERC,pp/1.3).rgb*2.5,.6*st);c=mix(c,vec3(.13,.115,.085),st*smoothstep(.5,.78,n1.g)*.45);vy=la.a*.0012;}
else if(m<3.5)c=b0*(.65+.6*n2.b);
else if(m<4.5){vec3 pi=FO(F_NATERC,pp/.9).rgb*2.5;c=b0*mix(vec3(1.),pi,.45*st);c=mix(c,vec3(.25,.14,.07),st*smoothstep(.62,.70,od)*.9);vec3 R=normalize(cameraPosition-q);gEm+=okoli*vL*(.05+.35*pow(1.-max(0.,dot(R,gN)),4.));}
else c=vec3(.02,.024,.026)+.05*n2.b;
#if KVALITA>0
relief(vy,w);
#endif
{vec4 su=FO(F_SUT,ho/1.1);float ps=st*nahore*(m>1.5&&m<2.5?.35:.62);c=mix(c,su.rgb*vec3(1.05,.98,.86),ps*smoothstep(.75,.45,1.-n2.g*.9+.15*su.a));}
gAO=1.+.9*dot(gN-N0,vec3(.35,.75,.25));diffuseColor.rgb=c;vec3 zb=gEm;${SVIT}gEm+=zb;`;

export function vytvorDomy({svet,mesto,data,Q,poz,volnoOd}){
  const m={zdi:latka('dumZdi',{def:{VNITREK:1},kvalita:Q,okoliK:0,uni:{uSm},vPars:'attribute vec2 aB;varying vec2 vB;'+SV_PARS,vTelo:'vB=aB;'+SV_TELO,pars:'uniform vec4 uSm;varying vec2 vB;varying float vL;varying vec4 vS,vU;',telo:ZDI_F}),
    kusy:latka('dumKusy',{def:{VNITREK:1},kvalita:Q,okoliK:0,dvoj:true,uni:{uSm,uOsa},vPars:SV_PARS,vTelo:SV_TELO,pars:'uniform vec4 uSm,uOsa;varying float vL;varying vec4 vS,vU;',telo:KUSY_F}),
    sklo:latka('dumSklo',{kvalita:Q,okoliK:0,dvoj:true,transparent:true,depthWrite:false,uni:{uSm},vPars:SV_PARS,vTelo:SV_TELO,pars:'uniform vec4 uSm;varying float vL;varying vec4 vS,vU;',telo:`vec4 n=S1(vec2(vSvet.x+vSvet.z,vSvet.y)*.9);float sp=smoothstep(.3,.9,n.g*.7+S2(vec2(vSvet.x-vSvet.z,vSvet.y*.4)).g*.45);diffuseColor=vec4(vec3(.5,.5,.42),.12+.55*sp);gEm=vec3(.40,.41,.36)*okoli*.62;`}),
    stiny:new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'attribute vec4 aU;varying vec4 u;void main(){u=aU;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec4 u;void main(){vec2 d=(1.-abs(u.xy))*u.zw;float a=smoothstep(0.,.22,d.x)*smoothstep(0.,.22,d.y);gl_FragColor=vec4(vec3(0.),a*.62);}'})};
  // ---------- plány ----------
  const plany=new Map(),stredy=data.budovy.map(([d,,,z,,,K])=>{if(z||d>3)return null;let x=0,y=0,a=1e9,b=-1e9,e=1e9,f=-1e9;const l=K[0],n=l.length/2|0;let px=0,py=0;for(let i=0;i<l.length;i+=2){px+=l[i];py+=l[i+1];a=min(a,px);b=max(b,px);e=min(e,py);f=max(f,py)}return {x:(a+b)/20,z:(e+f)/20,r:hypot(b-a,f-e)/20,n}});
  const volno=(x,z)=>{const q={x,z};mesto.vytlac(q,.3,true);return hypot(q.x-x,q.z-z)<.05&&!mesto.vDome(x,z)&&mesto.smiVen(x,z)&&!(volnoOd&&volnoOd(x,z))};
  function plan(bi){if(plany.has(bi))return plany.get(bi);let D=planDomu(data,bi,{ZEM,mimo:mesto.vSkole});if(D){vyberVchody(D,volno);if(!D.vchody.length)D=null;else D.patraV=new Map()}plany.set(bi,D);return D}
  // ---------- vchody zvenku ----------
  const kv=new T.Group();kv.name='vchodyDomu';svet.add(kv);const gV=(()=>{const d=new Dily();d.box(2,3.1,.1,0x2b2925,0,1.5,.05).box(.12,2.5,.24,0x7f7a6e,-.98,1.25,.1).box(.12,2.5,.24,0x7f7a6e,.98,1.25,.1).box(2.1,.55,.2,0x8d887b,0,2.8,.09).box(.86,2.1,.05,0x5f4a34,-.44,1.13,.11).box(.86,2.1,.05,0x554331,.42,1.13,.09,-.12).box(.5,.7,.02,0x181a19,-.44,1.35,.14).box(.05,.3,.05,0x9a9d95,-.1,1.1,.16).box(2.5,.14,1.3,0x96917f,0,2.62,.62).box(2.3,.16,1.15,0x8a867b,0,.02,.55);return d.hotovo()})();
  let mV=null;const modely=new Map();
  function vchodyKolem(x,z){let nej=null,nd=1e9;for(let bi=0;bi<stredy.length;bi++){const s=stredy[bi];if(!s)continue;const d=hypot(s.x-x,s.z-z)-s.r;if(d>130){if(modely.has(bi)){kv.remove(modely.get(bi));modely.delete(bi)}continue}if(d<95&&!modely.has(bi)&&d<nd&&plany.get(bi)!==null){nd=d;nej=bi}}
    if(nej===null)return;const D=plan(nej);if(!D)return;const g=new T.InstancedMesh(gV,mV,D.vchody.length),o=new T.Object3D();D.vchody.forEach((e,i)=>{o.position.set(e.x+e.nx*.02,mesto.vyska(e.ven[0],e.ven[1]),e.z+e.nz*.02);o.rotation.y=Math.atan2(e.nx,e.nz);o.updateMatrix();g.setMatrixAt(i,o.matrix)});g.computeBoundingSphere();g.castShadow=g.receiveShadow=true;g.renderOrder=3;g.name='vchod';kv.add(g);modely.set(nej,g)}
  const vchodU=(x,z,u,dosah=2.1)=>{let nej=null,m=dosah;for(const bi of modely.keys()){const D=plany.get(bi);if(hypot(D.ox-x,D.oz-z)>stredy[bi].r+12)continue;for(const e of D.vchody){const d=hypot(e.x+e.nx*.7-x,e.z+e.nz*.7-z);if(d<m&&(u==null||(-sin(u)*e.nx-cos(u)*e.nz)<.2)){m=d;nej={D,e}}}}return nej};

  // ---------- uvnitř ----------
  let D=null,ko=null,n=0,fronta=null,stare=0;const uDum=mu.uDum;
  const geo=(s,B)=>{const g=new T.BufferGeometry();const at=(p,k)=>new T.BufferAttribute(p.kopie(),k);g.setAttribute('position',at(s.p,3));if(s.n.length){const n=new Int8Array(s.n.length),d=s.n.d;for(let i=0;i<n.length;i++)n[i]=d[i]*127;g.setAttribute('normal',new T.BufferAttribute(n,3,true))}if(s.b.length)g.setAttribute('aB',at(s.b,2));g.setAttribute('aU',at(s.u,4));if(s.l.length){g.setAttribute('aL',at(s.l,1));g.setAttribute('aS',at(s.s,4))}g.setIndex(s.p.length>196600?at(s.i,1):new T.BufferAttribute(new Uint16Array(s.i.pole),1));return g};
  function site(s,mat,ko,{stin=true,poradi=0}={}){ // velká patra rozdělit po 18 m, ať jde vynechat, co není vidět
    if(!s.i.length)return [];const g=geo(s),I=s.i.pole,P=s.p.pole,nt=I.length/3,kde=new Int32Array(nt),bu=new Map();for(let t=0;t<nt;t++){const a=I[t*3]*3,k=floor(P[a]/18)*999+floor(P[a+2]/18);kde[t]=k;const o=bu.get(k);if(o)o.n+=3;else bu.set(k,{n:3,k:0,b:[1e9,1e9,1e9,-1e9,-1e9,-1e9]})}
    const TI=g.index.array.constructor;for(const o of bu.values())o.i=new TI(o.n);for(let t=0;t<nt;t++){const o=bu.get(kde[t]),b=o.b;for(let e=0;e<3;e++){const v=o.i[o.k++]=I[t*3+e],x=P[v*3],y=P[v*3+1],z=P[v*3+2];if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(z<b[2])b[2]=z;if(x>b[3])b[3]=x;if(y>b[4])b[4]=y;if(z>b[5])b[5]=z}}
    return [...bu.values()].map(l=>{const h=new T.BufferGeometry();for(const k in g.attributes)h.setAttribute(k,g.attributes[k]);h.setIndex(new T.BufferAttribute(l.i,1));const b=new T.Box3(new T.Vector3(l.b[0],l.b[1],l.b[2]),new T.Vector3(l.b[3],l.b[4],l.b[5]));h.boundingBox=b;h.boundingSphere=b.getBoundingSphere(new T.Sphere());const q=new T.Mesh(h,mat);q.castShadow=stin;q.receiveShadow=true;q.renderOrder=poradi;ko.add(q);return q})}
  // nábytek po místnostech: kreslí se jen v těch, kam je vidět (viditelnost.js)
  function siteMistnosti(s,mat,ko,poradi){if(!s.i.length)return new Map();const g=geo(s),I=s.i.pole,P=s.p.pole,TI=g.index.array.constructor,po=new Map();for(const [m,z,k] of s.useky){const o=po.get(m);if(o){o.k+=k;o.l.push([z,k])}else po.set(m,{k,l:[[z,k]]})}
    for(const [m,o] of po){const i=new TI(o.k),b=new T.Box3(),v=new T.Vector3();let j=0;for(const [z,k] of o.l)for(let e=z;e<z+k;e++){const w=I[e];i[j++]=w;b.expandByPoint(v.set(P[w*3],P[w*3+1],P[w*3+2]))}
      const h=new T.BufferGeometry();for(const k in g.attributes)h.setAttribute(k,g.attributes[k]);h.setIndex(new T.BufferAttribute(i,1));h.boundingBox=b;h.boundingSphere=b.getBoundingSphere(new T.Sphere());const q=new T.Mesh(h,mat);q.castShadow=q.receiveShadow=true;q.renderOrder=poradi;ko.add(q);po.set(m,q)}return po}
  let vidKde=null;
  function vidMistnosti(a,b){const P=D.patraV.get(n),q=mistnost(D,a,b),k=vidKde;if(!P?.ko)return;if(k&&k.P===P&&k.o===P.otvory&&hypot(k.a-a,k.b-b)<.12&&!k.znovu)return;
    const V=q?pridejOkna(D,viditelne(P,q.id,a,b)):null;vidKde={P,a,b,V,znovu:!P.otvory};if(P.otvory)vidKde.o=P.otvory;
    for(const [i,R] of D.patraV){if(!R.ko||!R.poM)continue;let W=V;if(i!==n){W=new Set();for(const s of D.mist)if(s.typ==='schody'){W.add(s.id);for(const v of viditelne(R,s.id,(s.a0+s.a1)/2,(s.b0+s.b1)/2,{hloubka:2,rezerva:.6}))W.add(v)}}for(const [id,o] of R.poM)o.visible=!W||W.has(id)}}
  const prekDveri=q=>({x:q.osa==='a'?[q.t0,q.t1,q.v-.07,q.v+.07]:[q.v-.07,q.v+.07,q.t0,q.t1],s:0,dvere:q}),uhelK=q=>q.uhel??1.35+(q.id*37%10)*.06;
  let zvlast=()=>null,poPatre=()=>{},stavy=()=>null;
  const popis=(n)=>{let P=D.patraV.get(n);if(!P){P=vybavPatro(D,n,{zvlast:zvlast(D,n)});const o=stavy(D,n);if(o){for(const q of P.dvere)if(o[q.id]!=null){P.prek=P.prek.filter(k=>k.dvere!==q);q.stav=['pryc','zavrene','zabedneno'].includes(o[q.id])?o[q.id]:'dokoran';if(q.stav==='zavrene'||q.stav==='zabedneno')P.prek.push(prekDveri(q))}P.prekazky()}D.patraV.set(n,P)}return P};
  function*stav(n){const P=popis(n);if(P.ko)return P;const g=patro(D,P);let r;while(!(r=g.next()).done)yield;const S=r.value,k=new T.Group();k.visible=false;site(S.zdi,m.zdi,k);yield;P.poM=siteMistnosti(S.kusy,m.kusy,k,1);yield;site(S.sklo,m.sklo,k,{stin:false,poradi:6});site(S.stiny,m.stiny,k,{stin:false,poradi:2});
    P.krid=()=>{for(const q of P.kridM||[]){k.remove(q);q.geometry.dispose()}P.kridM=site(S.dvere(),m.kusy,k,{poradi:1})};P.krid();P.ko=k;vidKde=null;ko.add(k);k.updateMatrixWorld(true);return P}
  const dokonci=g=>{let r;while(!(r=g.next()).done);return r.value};
  const uSchodu=(a,b)=>D.patra>1&&D.mist.some(q=>q.typ==='schody'&&D.pristupne.has(q.id)&&a>q.a0-5&&a<q.a1+5&&b>q.b0-5&&b<q.b1+5);
  function ukaz(a,b){vidMistnosti(a,b);const s=uSchodu(a,b);for(const [i,P] of D.patraV)if(P.ko)P.ko.visible=i===n||s&&abs(i-n)===1}
  function smaz(P,k,pr){const y0=D.y0+k*D.fh,krid=new Set(P.kridM||[]);P.ko.traverse(q=>{if(!q.isMesh||krid.has(q)||q.material!==m.kusy&&q.material!==m.stiny&&q.material!==m.sklo)return;const st=q.material===m.stiny,I=q.geometry.index,A=I.array,V=q.geometry.attributes.position.array;let zm=false;
      for(const u of pr){const o=st?.12:.012,[a0,a1,b0,b1]=u.x,bb=q.geometry.boundingBox;if(bb&&(bb.min.x>a1+o||bb.max.x<a0-o||bb.min.z>b1+o||bb.max.z<b0-o))continue;for(let t=0;t<A.length;t+=3){const a=A[t]*3,b=A[t+1]*3,c=A[t+2]*3,x=(V[a]+V[b]+V[c])/3,z=(V[a+2]+V[b+2]+V[c+2])/3,y=(V[a+1]+V[b+1]+V[c+1])/3-y0;if(x>a0-o&&x<a1+o&&z>b0-o&&z<b1+o&&y>(st?-.1:.004)&&y<(u.h||1)+.45){A[t+1]=A[t+2]=A[t];zm=true}}}if(zm)I.needsUpdate=true})}
  function zavri(){if(!D)return;svet.remove(ko);ko.traverse(q=>q.geometry?.dispose());for(const P of D.patraV.values()){P.ko=null;P.kridM=null;P.poM=null}D=null;ko=null;fronta=null;vidKde=null;uDum.value=-9;api.zmena?.()}
  const api={
    get D(){return D},get n(){return n},get P(){return D?popis(n):null},plan,vchodU,plany,stredy,mat:m,NAZVY,
    set zvlast(f){zvlast=f},set stavy(f){stavy=f},set poPatre(f){poPatre=f},get poPatre(){return poPatre},zmena:null,
    nastav(o){mV=o},
    // vstup do domu bi vchodem e nebo na místo {x,y,z}
    vejdi(bi,kde){const N=plan(bi);if(!N)return false;zavri();D=N;ko=new T.Group();ko.position.set(D.ox,0,D.oz);ko.rotation.y=-D.uhel;ko.name='vnitrek';svet.add(ko);ko.updateMatrixWorld(true);uDum.value=bi;
      if(kde.dov){const [x,z]=D.svet(...kde.dov);poz.set(x,D.y0,z)}else poz.set(kde.x,kde.y,kde.z);const [a,b]=D.mistni(poz.x,poz.z);n=patroZ(D,poz.y);poz.y=vyskaV(D,a,b,poz.y);dokonci(stav(n));poPatre(n);ukaz(a,b);api.zmena?.();return true},
    vyjdi(){zavri()},
    krok(x,z){if(!D){vchodyKolem(x,z);return}const [a,b]=D.mistni(x,z),k=patroZ(D,poz.y);if(k!==n){n=k;if(!popis(n).ko){dokonci(stav(n));fronta=null}poPatre(n);api.zmena?.()}
      if(uSchodu(a,b)&&!fronta)for(const i of [n+1,n-1])if(i>=0&&i<D.patra&&!popis(i).ko){fronta=stav(i);break}
      if(fronta){const t=performance.now();while(performance.now()-t<4){if(fronta.next().done){fronta=null;api.zmena?.();poPatre(n);break}}}
      {const q=mistnost(D,a,b),b0=api.byl(n);if(q&&!b0.has(q.id)){b0.add(q.id);api.navstiveno?.(D,n,b0)}}
      ukaz(a,b);for(const [i,P] of D.patraV)if(P.ko&&abs(i-n)>3){ko.remove(P.ko);P.ko.traverse(q=>q.geometry?.dispose());P.ko=null}},
    slunce(s){if(!D)return;uOsa.value.set(D.c,D.s,0,0);const f=(a,b)=>{const nx=a*D.c-b*D.s,nz=a*D.s+b*D.c;return max(0,nx*s.x+nz*s.z)};uSm.value.set(f(-1,0),f(1,0),f(0,-1),f(0,1))},
    vyska(x,z){const [a,b]=D.mistni(x,z);return vyskaV(D,a,b,poz.y)},
    strop(x,z){const [a,b]=D.mistni(x,z),q=mistnost(D,a,b);return q&&q.typ==='schody'?vyskaV(D,a,b,poz.y)+2.05:D.y0+n*D.fh+D.fh-.26},
    mistnostZ(x=poz.x,z=poz.z){const [a,b]=D.mistni(x,z);return mistnost(D,a,b)},
    kusy(x,z,telo=VYSKA_TELA.stoj){const [a,b]=D.mistni(x,z),P=popis(n),y=D.y0+n*D.fh;return P.kusyV(a,b,telo).map(t=>t===undefined?undefined:t+y)},
    vytlac(){const [a,b]=D.mistni(poz.x,poz.z),p={a,b};if(popis(n).vytlac(p))return false;[poz.x,poz.z]=D.svet(p.a,p.b);return true},
    volnoTelo(telo,x=poz.x,z=poz.z){return !api.kusy(x,z,telo).some(t=>t===undefined||t>poz.y+.26)},
    vidi(x0,z0,x1,z1){const p=D.mistni(x0,z0),q=D.mistni(x1,z1);return popis(n).vidi(p[0],p[1],q[0],q[1])},
    dvereU(x,z,u,dosah=1.7){const [a,b]=D.mistni(x,z),P=popis(n);let nej=null,mm=dosah;for(const q of P.dvere){if(!['zavrene','zatlucene','zabedneno'].includes(q.stav)&&!q.otevrene)continue;const s=(q.t0+q.t1)/2,[c,d]=q.osa==='a'?[s,q.v]:[q.v,s],e=hypot(c-a,d-b);if(e>=mm)continue;const [wx,wz]=D.svet(c,d),k=(-sin(u)*(wx-x)-cos(u)*(wz-z))/(e||1);if(k<.55&&e>.5)continue;mm=e;nej=q}return nej},
    otevri(q,stav='dokoran'){const P=popis(n),r=q.stav==='zavrene';q.stav=stav;q.otevrene=true;P.prek=P.prek.filter(k=>k.dvere!==q);P.prekazky();P.sit=P.otvory=null;vidKde=null;api.otevreno?.(D,n,q,stav);if(r&&stav==='dokoran'){q.uhel=max(.02,q.uhel||0);q.cil=1.45;if(!(api.pohyb||=[]).includes(q))api.pohyb.push(q)}P.krid?.();api.zmena?.()},
    // přibít prkny (Přežití): průchod drží zavřený, dokud barikáda nepovolí
    zabedni(q){const P=popis(n);q.stav='zabedneno';q.uhel=0;q.otevrene=false;api.pohyb=(api.pohyb||[]).filter(w=>w!==q);if(!P.prek.some(k=>k.dvere===q))P.prek.push(prekDveri(q));P.prekazky();P.sit=P.otvory=null;vidKde=null;api.otevreno?.(D,n,q,'zabedneno');P.krid?.();api.zmena?.()},
    // rozebraný nábytek (Přežití): zmizí z překážek i ze sítě patra; trojúhelníky uvnitř jeho obrysu se složí do bodu
    odeberKus(k,ids){const P=popis(k),pr=P.kusy.filter(u=>ids.includes(u.id));if(!pr.length)return false;P.kusy=P.kusy.filter(u=>!pr.includes(u));P.prekazky();P.sit=null;if(P.ko)smaz(P,k,pr);api.zmena?.();return true},
    odbedni(q){q.stav='zavrene';q.uhel=0;api.otevreno?.(D,n,q,'zavrene');popis(n).krid?.();api.zmena?.()},
    // dveře, které jde přibouchnout: otevřené křídlo před hráčem, který nestojí mezi futry
    kZavreni(x,z,u){const [a,b]=D.mistni(x,z);let nej=null,mm=1.75;for(const q of popis(n).dvere){if(q.stav!=='dokoran'||!D.dosah(n).has(q.i)||q.t1-q.t0>1.3)continue;const s=(q.t0+q.t1)/2,[c,d]=q.osa==='a'?[s,q.v]:[q.v,s],e=hypot(c-a,d-b);if(e>=mm||abs(q.osa==='a'?b-q.v:a-q.v)<.42)continue;const [wx,wz]=D.svet(c,d);if((-sin(u)*(wx-x)-cos(u)*(wz-z))/e<.9)continue;mm=e;nej=q}return nej},
    zavriDvere(q){const P=popis(n);q.uhel=uhelK(q);q.cil=0;q.stav='zavrene';q.otevrene=false;P.prek=P.prek.filter(k=>k.dvere!==q);P.prek.push(prekDveri(q));P.prekazky();P.sit=null;api.otevreno?.(D,n,q,'zavrene');if(!(api.pohyb||=[]).includes(q))api.pohyb.push(q)},
    animuj(dt){if(!api.pohyb?.length)return;for(const q of api.pohyb)q.uhel+=(q.cil-q.uhel)*(1-Math.exp(-dt*6));api.pohyb=api.pohyb.filter(q=>abs(q.cil-q.uhel)>.02);if(D)popis(n).krid?.();if(!api.pohyb.length){if(D)popis(n).otvory=null;vidKde=null;api.zmena?.()}},
    vyjitU(x,z,u){if(!D||n)return null;let nej=null,mm=1.9;for(const e of D.vchody){const d=hypot(e.x-x,e.z-z);if(d<mm&&(sin(u)*-e.nx+cos(u)*-e.nz)>.15){mm=d;nej=e}}return nej},
    // okno v přízemí, kterým se dá prolézt: {ven:[x,z], dov:[x,z]}
    oknoU(x,z,u,uvnitr){const N=D||null,vyber=(N,x,z)=>{const [a,b]=N.mistni(x,z);let nej=null,mm=uvnitr?1.25:1.5;for(const q of N.mist){if(!N.pristupne.has(q.id)||q.typ==='schody'||a<q.a0-2||a>q.a1+2||b<q.b0-2||b>q.b1+2)continue;for(const st of ['a0','a1','b0','b1'])if(q.ven[st].length)for(const w of oknaMistnosti(N,q,st,0)){if(w[1]-w[0]<.6||w[2]>(uvnitr?1.7:1.75-N.zak))continue;const osa=st[0]==='b',s=(osa?q.cis.a0:q.cis.b0)+max(w[0]+.4,min(w[1]-.4,(osa?a:b)-(osa?q.cis.a0:q.cis.b0))),sm=st[1]==='0'?-1:1,v=q[st],[c,d]=osa?[s,v]:[v,s],e=hypot(c-a,d-b);if(e>=mm)continue;const [nx,nz]=osa?[-sm*N.s*1,sm*N.c]:[sm*N.c,sm*N.s],k=(-sin(u)*nx-cos(u)*nz)*(uvnitr?1:-1);if(k<.6)continue;const f=o=>N.svet(osa?s:v+sm*o,osa?v+sm*o:s),ven=f(.75);if(!volno(...ven))continue;mm=e;nej={D:N,ven,dov:osa?[s,v-sm*.75]:[v-sm*.75,s]}}}return nej};
      if(uvnitr)return D&&!n?vyber(D,x,z):null;let r=null;for(const [bi,N] of plany)if(N&&hypot(stredy[bi].x-x,stredy[bi].z-z)<stredy[bi].r+3)r=r||vyber(N,x,z);return r},
    svit(x,y,z){const [a,b]=D.mistni(x,z),P=popis(n),q=mistnost(D,a,b);if(!q||!P.svit||!D.dosah(n).has(q.id))return .1;const h=y-D.y0-n*D.fh,f=(e,g,k)=>P.svit(q.id,a,h,b,e,g,k);const o=P.svetla[q.id].o,s=uSm.value,sj=mu.uSlJas.value,ok=spolecne.okoli.value,bl=(o[0]*s.x+o[1]*s.y+o[2]*s.z+o[3]*s.w)*.26*(sj.r*.3+sj.g*.5+sj.b*.2)/max(.001,ok.r*.3+ok.g*.5+ok.b*.2);return min(1.2,bl)+f(0,1,0)*.4+.6*max(f(1,0,0),f(-1,0,0),f(0,0,1),f(0,0,-1))},
    sit(k=n){const P=popis(k);return P.sit||(P.sit=sitPatra(D,P))},patroP:k=>popis(k),
    zapomen(){zavri();for(const N of plany.values())if(N){N.patraV?.clear();N.byl=null}},otevreno:null,
    // kudy hráč v patře prošel (plánek); bylo(D,n) dodá uložený seznam
    byl(k=n){const B=D.byl||(D.byl=new Map());let s=B.get(k);if(!s)B.set(k,s=new Set(api.bylo?.(D,k)||[]));return s},navstiveno:null,bylo:null,
    // malá ukázka všech materiálů, aby se shadery přeložily dřív, než hráč vejde
    vzorky(){const g=new T.Group();for(const [j,q] of [['zdi',m.zdi],['kusy',m.kusy],['sklo',m.sklo],['stiny',m.stiny]]){const s=new Sit();for(const [x,y] of [[0,0],[.01,0],[0,.01]]){s.p.push(x,y,0);if(j!=='stiny'){s.n.push(0,0,1);s.l.push(.1);s.s.push(0,0,0,0)}s.u.push(0,0,1,1);if(j==='zdi')s.b.push(0,0)}s.i.push(0,1,2);const w=new T.Mesh(geo(s),q);w.receiveShadow=w.castShadow=j!=='sklo'&&j!=='stiny';w.frustumCulled=false;g.add(w)}return g},
    // stínová mapa slunce potřebuje celé patro: před jejím kreslením vse(true), potom vse(false)
    vse(v){if(!D)return;if(v){for(const R of D.patraV.values())if(R.ko&&R.poM)for(const o of R.poM.values())o.visible=true}else{vidKde=null;const [a,b]=D.mistni(poz.x,poz.z);vidMistnosti(a,b)}},
    skupina:()=>ko,popisDomu:()=>D?DRUHY[D.ucel]:''};
  return api}
