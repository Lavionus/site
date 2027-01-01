// Pripjať (Opus 5.6) – domy podle půdorysů a počtu podlaží z OpenStreetMap. Fasády počítá shader: okna mají hloubku,
// za rozbitou tabulkou je vidět pokoj. Druh: 0 bytový dům, 1 škola a úřad, 2 obchod, 3 průmysl, 4 garáž a trafo, 5 přístřešek, 6 skleník, 7 nedostavěno, 8 velké sklo, 9 střecha, 10 holá zeď
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka,mu,mx,Dily,nahoda,omsely,ZEM} from './latky.js';
import {naBody,uvnitr,semeno,VELKE} from './pudorys.js';

const FASADA=`
vec4 A=vA,B=vB;{float bi=floor((B.w+.5)/10.);B.w-=bi*10.;if(!gl_FrontFacing&&abs(bi-uDum)<.5)discard;}float d=B.x,sd=B.y,u=A.x,v=A.y,W=A.z,H=A.w,N0=mod(B.z,100.);
float w=max(fwidth(u),fwidth(v));vec3 N=gN,Tn=vec3(-N.z,0.,N.x),D=normalize(vSvet-cameraPosition);
vec4 n1=S1(vec2(u,v)*.11+sd*3.),n2=S1(vec2(u,v)*.63+sd);float stary=1.-uRok;
if(d>8.5&&d<9.5){ // střecha
  vec2 p=vSvet.xz;vec4 a=S1(p*.09),b=S1(p*.7);vec4 Af=FP(F_ASFALT,p/3.1,b.g),Me=FO(F_MECH,p/1.1);vec3 c=mix(vec3(.13,.125,.12),vec3(.24,.23,.21),a.g*.6+b.b*.4);c=mix(c,Af.rgb*(1.1+.9*a.g),.7);c*=1.-.35*smoothstep(.47,.49,abs(fract(p.x)-.5))*(1.-smoothstep(.05,.25,w));float me=smoothstep(.0,.16,a.r*.6+b.g*.4-.56+(Me.a-.5)*.25)*stary;c=mix(c,mix(Me.rgb*1.2,FO(F_TRAVA,p/2.6).rgb*1.2,b.b),me);
  c*=1.-.4*S2(p*.21).r;diffuseColor.rgb=c;float ka=smoothstep(.62,.66,S1(p*.05+.4).g)*stary;gN=normalize(mix(gN+vec3(b.r-.5,0.,b.g-.5)*.25*(1.-ka),vec3(0.,1.,0.),ka));if(ka>.01){vec3 R=reflect(D,vec3(0.,1.,0.));gEm+=obloha(R)*ka*(.05+.6*pow(1.-max(0.,-D.y),4.));diffuseColor.rgb*=1.-.6*ka;}
}else{
  vec3 bila=vec3(.60,.59,.54),zed;float kk=hash(vec2(sd*91.,2.));
  if(d<.5)zed=kk<.45?bila:kk<.75?vec3(.53,.54,.53):vec3(.59,.545,.45);else if(d<1.5)zed=kk<.6?vec3(.62,.60,.55):vec3(.55,.45,.36);else if(d<2.5||d>7.5&&d<8.5)zed=kk<.5?vec3(.58,.57,.53):vec3(.50,.47,.41);else if(d<3.5)zed=vec3(.47,.46,.43);else if(d<4.5)zed=kk<.5?vec3(.50,.47,.42):vec3(.40,.22,.15);else zed=vec3(.44,.42,.38);
  if(B.w>.5)zed=B.w<1.5?vec3(.63,.52,.30):B.w<2.5?vec3(.42,.50,.37):vec3(.40,.51,.58);
  float bt=3.2,fh=2.8,zak=1.;if(d>.5&&d<1.5){bt=3.;fh=3.4;zak=.75;}else if(d>1.5&&d<2.5){bt=3.;fh=3.6;zak=.2;}else if(d>2.5&&d<3.5){bt=6.;fh=4.4;zak=.9;}else if(d>5.5&&d<6.5){bt=.9;fh=H;zak=.4;}else if(d>6.5&&d<7.5){fh=3.4;zak=.6;}else if(d>7.5){bt=1.6;fh=H-.9;zak=.45;N0=1.;}
  float bw=W/max(1.,floor(W/bt+.5)),ci=floor(u/bw),fx=u-ci*bw,vv=v-zak,ri=floor(vv/fh),fy=vv-ri*fh;vec4 o=vec4(0.);vec2 pr=vec2(1.);  // o = okno x0,x1,y0,y1; pr = dělení
  float hc=hash(vec2(mod(ci,4.)+sd*17.,3.));bool ma=ri>=0.&&ri<N0&&W>2.2&&B.x<8.6&&!(d>3.5&&d<4.5)&&!(d>4.5&&d<5.5);
  if(d<.5){float s=hc<.5?.92:hc<.75?.58:1.05;o=vec4(bw*.5-s,bw*.5+s,.85,2.32);pr=vec2(hc<.75&&hc>=.5?2.:3.,1.);if(W<16.){float st=floor(W/bw*.5);ma=ma&&ci==st&&hash(vec2(sd,W))>.45;o=vec4(bw*.5-.5,bw*.5+.5,.9,2.2);pr=vec2(2.,1.);}}
  else if(d<1.5){o=vec4(.28,bw-.28,.85,2.85);pr=vec2(3.,2.);if(W<7.)ma=ma&&hash(vec2(sd,W))>.5;}
  else if(d<2.5){o=ri<.5?vec4(.10,bw-.10,.25,2.9):vec4(.2,bw-.2,.9,2.7);pr=vec2(2.,2.);if(W<8.)ma=ma&&hash(vec2(sd,W))>.6;}
  else if(d<3.5){o=vec4(.35,bw-.35,1.6,3.7);pr=vec2(8.,3.);}
  else if(d>5.5&&d<6.5){o=vec4(.03,bw-.03,.0,H-1.);pr=vec2(1.,floor(H/1.1));}
  else if(d>6.5&&d<7.5){o=vec4(.6,bw-.6,.8,2.5);}
  else if(d>7.5){o=vec4(.05,bw-.05,.0,fh-.25);pr=vec2(1.,max(1.,floor(fh/1.7)));}
  vec3 c=zed;
  // obklad, spáry panelů, zatékání, plíseň, opadané dlaždice
  vec2 sp=vec2(min(fx,bw-fx),min(fy,fh-fy));float vod=ri>=0.&&ri<=N0?1.:0.;float spar=max(smoothstep(.018+w,.004,sp.y)*vod,smoothstep(.018+w,.004,sp.x)*step(d,3.5));
  float jem=1.-smoothstep(.006,.022,w);if(jem>.01&&d<2.5){vec2 q=abs(fract(vec2(u,v)/vec2(.12,.06))-.5);c*=1.-.22*jem*max(smoothstep(.44,.49,q.x),smoothstep(.40,.48,q.y));c*=1.+.12*jem*(hash(floor(vec2(u,v)/vec2(.12,.06)))-.5);}
  c*=1.+.10*(hash(vec2(ci,ri)+sd*31.)-.5);c*=1.-mix(.25,.55,stary)*spar;
  float te=S2(vec2(u*.23+sd*5.,v*.045+sd)).g,te2=S2(vec2(u*.9+sd*2.,v*.12)).g;c*=1.-stary*(.50*smoothstep(.5,.9,te)+.22*smoothstep(.45,.85,te2));c=mix(c,c*vec3(.80,.74,.62),stary*smoothstep(.45,.75,n1.g)*.6);
  vec2 fp=vec2(u,v)+vec2(fract(sd*7.7)*9.+N.x*2.3,fract(sd*3.3)*5.);vec4 Fa=FP(F_FASADA,fp/3.4,n2.g);c*=mix(vec3(1.),Fa.rgb*2.45,.92*stary);   // skutečná omšelá omítka: šmouhy, praskliny, zatékání
  float dz=clamp((n1.r*.66+n2.r*.34-.53)*3.4,0.,.95)*stary,tr=FO(F_NATER,fp/2.6).a,op=stary*smoothstep(dz-.02,dz-.05-w*.4,tr);vec4 Bo=FO(F_BETON,fp/2.4);c=mix(c*(1.+.16*smoothstep(dz+.10,dz,tr)*step(.02,dz)),Bo.rgb*vec3(.80,.76,.68),op*smoothstep(.30,.02,w));
  if(ma){float pd=smoothstep(o.z-1.1,o.z-.02,fy)*step(fy,o.z),rh=min(abs(fx-o.x),abs(fx-o.y));c*=1.-stary*pd*(.38*exp(-rh*7.)+.30*smoothstep(.5,.75,S1(vec2(u*1.9+sd,v*.10)).g)*step(o.x,fx)*step(fx,o.y));}   // stružky pod parapety
  #if KVALITA>0
  relief((1.-op)*.003+Bo.a*op*.002-spar*.010,w);
  #endif

  c=mix(c,vec3(.27,.265,.25)*(.75+.4*n2.b),smoothstep(zak-.1+w,zak-.14,v)*step(d,3.5)*.85);
  if(d>1.5&&d<2.5&&v>zak+N0*fh-.45)c=mix(c,mix(vec3(.10,.22,.34),vec3(.34,.16,.10),step(.5,kk)),.7*(1.-op));
  if(d>.5&&d<1.5&&fy<.8&&ri>=0.)c=mix(c,kk<.3?vec3(.20,.33,.42):kk<.55?vec3(.50,.40,.20):c,.55*(1.-op));
  gAO=mix(.62,1.,smoothstep(-.2,2.6,v));c*=mix(1.,.72,exp(-max(v,0.)*1.6)*stary);
  if(d>3.5&&d<4.5){ // vrata garáží a dveře trafostanic
    float gw=W/max(1.,floor(W/3.4+.5)),gx=u-floor(u/gw)*gw,hh=hash(vec2(floor(u/gw),sd*7.));float vr=W<5.?.55:1.25,m=smoothstep(vr+w,vr,abs(gx-gw*.5))*smoothstep(2.35+w,2.35,v)*step(.1,v)*step(.35,hh)*step(3.,W);
    vec3 nat=hh<.6?vec3(.17,.25,.20):hh<.8?vec3(.20,.27,.36):vec3(.36,.18,.10);float re=smoothstep(.36,.5,n2.r*.6+n1.r*.4+uRok);nat=mix(vec3(.24,.11,.05)*(.7+.6*n2.b),nat*(.7+.5*n2.g),re);nat*=1.-.7*smoothstep(.03+w,.0,abs(gx-gw*.5));c=mix(c,nat,m);}
  float bre=0.;if(stary>.5&&v<13.&&d<8.6){ // břečťan a psí víno
    float x=S1(vec2(u*.045+sd*13.,v*.02)).g+.25*n1.r+.12*n2.g-.045*max(v,0.)-.46-.25*hash(vec2(sd,W));x+=(S1(vec2(u,v)*.62+sd*3.).r-.5)*.34;bre=smoothstep(.0,.05,x);}
  if(ma&&bre<.9){
    vec2 p=vec2(fx,fy);bool bl=w<.22;vec2 pa=bl?vec2(dot(D,Tn),D.y)/max(.10,-dot(D,N)):vec2(0.);
    float m=smoothstep(o.x-w,o.x+w,fx)*smoothstep(o.y+w,o.y-w,fx)*smoothstep(o.z-w,o.z+w,fy)*smoothstep(o.w+w,o.w-w,fy);
    if(m>.004){
      vec2 g=p+pa*.17;vec3 k=vec3(0.),em=vec3(0.),nn=gN;float ob=min(min(g.x-o.x,o.y-g.x),min(g.y-o.z,o.w-g.y));
      vec2 r=o.yw-o.xz,q=clamp((g-o.xz)/r,0.,.9999)*pr,id=floor(q);vec2 fq=abs(fract(q)-.5)*r/pr;vec2 rz=.5*r/pr-fq;float ram=min(rz.x,rz.y);
      float hs=hash(id*3.7+vec2(ci,ri)*7.3+sd*57.),celed=hash(vec2(ci,ri)*2.3+sd*11.);bool dira=stary>.5&&(hs<(ri<1.5?.74:.52)||celed<.22)||d>6.5&&d<7.5;
      float sirR=d>5.5&&d<6.5?.025:d>7.5?.045:.042;float raM=celed<.12&&stary>.5||d>6.5&&d<7.5?0.:smoothstep(sirR+w*.6,sirR-w*.4,ram)*(bl?1.:.8);
      if(ob<0.){k=c*.62;if(g.y<o.z)k=c*.85;if(g.y>o.w)k*=.55;}
      else{
        if(dira){ // pokoj za oknem
          float Dp=d>1.5&&d<4.?8.:d>7.5?12.:4.;vec2 rm=vec2(bw,fh);if(d>7.5||d>1.5&&d<3.5)rm.x=bw*5.;float gx=d>7.5||d>1.5&&d<3.5?g.x+mod(ci,5.)*bw:g.x;
          vec2 t=(mix(vec2(-gx,-g.y),rm-vec2(gx,g.y),step(0.,pa)))/(pa+(step(0.,pa)*2.-1.)*1e-3);float ho=min(min(t.x,t.y),Dp);
          vec3 st=hash(vec2(ci,ri)+sd*3.)<.5?vec3(.34,.36,.30):hash(vec2(ci,ri)+sd*5.)<.5?vec3(.25,.34,.40):vec3(.44,.36,.24),ka=t.y<t.x&&t.y<Dp?(pa.y<0.?vec3(.17,.14,.11):vec3(.40,.39,.35)):st*(Dp<=min(t.x,t.y)?.8:1.);
          vec2 hp=vec2(gx,g.y)+pa*ho;ka*=.55+.8*S1(hp*.31+ho*.2+sd).b;em=bl?okoli*ka*(.75/(1.+ho*ho*.22))*(.6+.4*smoothstep(Dp,.0,ho)):okoli*st*.16;
        }else{ // sklo: odraz oblohy a korun, špína, před rokem 1986 záclony
          vec3 nw=normalize(N+vec3(hash(id+ci*3.+ri)-.5,hash(id.yx+ri*5.+ci)-.5,hash(id+9.+ci)-.5)*.05),R=reflect(D,nw);float F=.07+.75*pow(1.-max(0.,dot(-D,nw)),4.),sm=smoothstep(.02,.32,R.y+.12*(S1(R.xz*1.3+sd).g-.5));
          vec3 od=mix(vec3(.05,.06,.03)*okoli*1.4,obloha(R),sm);em=od*F*mix(.55,1.,uRok);float sp2=smoothstep(.35,.8,n2.g*.6+S2(vec2(u,v)*.5).g*.5);k=mix(vec3(.012,.013,.013),vec3(.21,.195,.155),mix(.04,.16+.5*sp2,stary));
          if(uRok>.5&&d<1.5&&hash(vec2(ci,ri)+sd)<.75){float zc=.5+.5*sin(g.x*38.+sin(g.y*3.)*.6);k+=vec3(.42,.40,.35)*(.6+.4*zc)*.75;}
          if(d>7.5&&stary>.5)k*=1.2;}
        vec3 rb=(d>1.5&&d<3.5||d>5.5?vec3(.36,.37,.36):vec3(.50,.485,.44))*mix(.45+.55*n2.g,1.15,uRok);k=mix(k,rb,raM);em*=1.-raM;em*=mix(.45,1.,smoothstep(0.,.35,ob));
        float vy=mix(1.,smoothstep(-.02,.22,o.w-g.y),.5);k*=vy;}
      c=mix(c,k,m);gEm+=em*m;}
  }
  if(bre>0.){float li=S1(vec2(u,v)*2.7+sd).b,li2=S1(vec2(u,v)*.083+sd*5.).g*.75+S1(vec2(v,u)*.31+sd).r*.25;vec3 b=mix(vec3(.085,.115,.036),vec3(.24,.075,.035),smoothstep(.46,.66,li2)*.9);b=mix(b,vec3(.27,.20,.065),smoothstep(.5,.75,n1.b)*.6)*(.45+1.3*li);{float ch=S1(vec2(u,v)*.47+sd*2.).g,cj=S1(vec2(v,u)*1.3+sd).r;b=mix(b,b.brg*vec3(1.6,1.,.7)+vec3(.05,.045,.0),smoothstep(.52,.75,cj)*.35);b*=mix(1.,(.35+1.2*ch)*(.5+1.*cj),smoothstep(.025,.14,w)*.85+.15);}b*=mix(1.,FO(F_HRABANKA,vec2(u,v)/1.5).g*7.+.15,1.-smoothstep(.03,.15,w));c=mix(c,b,bre);gEm*=1.-bre;gN=normalize(gN+(Tn*(S1(vec2(u,v)*1.9).r-.5)+vec3(0.,1.,0.)*(li-.45))*bre*1.3);}
  if(!gl_FrontFacing){c=vec3(.33,.32,.29)*(.7+.5*n2.g);gEm=vec3(0.);}
  diffuseColor.rgb=c;}
`;
const {max}=Math;
const klic=(x,z)=>Math.floor(x/128)+','+Math.floor(z/128);
export {naBody,uvnitr};

export function postavBudovy(data,{Q,uni={}}){
  const bloky=new Map(),usecky=[],strechy=[],nah=nahoda(4711),hash=(a,b)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s)};
  const blok=(x,z)=>{const k=klic(x,z);let b=bloky.get(k);if(!b)bloky.set(k,b={P:[],N:[],A:[],B:[],I:[],balk:[],vch:[],kus:new Dily()});return b};
  const stena=(b,x0,z0,x1,z1,y0,y1,nx,nz,A,B)=>{const i=b.P.length/3,W=Math.hypot(x1-x0,z1-z0);b.P.push(x0,ZEM+y0,z0,x1,ZEM+y0,z1,x1,ZEM+y1,z1,x0,ZEM+y1,z0);for(let k=0;k<4;k++){b.N.push(nx*127,0,nz*127);b.B.push(...B)}b.A.push(0,y0,W,A,W,y0,W,A,W,y1,W,A,0,y1,W,A);b.I.push(i,i+2,i+1,i,i+3,i+2)};
  data.budovy.forEach(([druh,pat,h10,z10,barva,sem,kruhy,odk,jmeno],bi)=>{
    const H=h10/10,Z=z10/10,sd=semeno(sem,bi),K=kruhy.map(naBody),[cx,cz]=K[0].reduce((a,p)=>[a[0]+p[0]/K[0].length,a[1]+p[1]/K[0].length],[0,0]),b=blok(cx,cz);
    if(!jmeno&&Math.max(...K[0].map(p=>Math.hypot(p[0]-cx,p[1]-cz)))<2.6&&(data.body.budka||[]).some(([a,c])=>Math.hypot(a/10-cx,c/10-cz)<1.6))return;   // obrys telefonní budky, model staví pamatky.js
    const velke=VELKE.includes(jmeno)&&druh!==5;
    if(druh===5){ // přístřešek: deska na sloupech
      const y=Z+H;K.forEach(P=>P.forEach(([x0,z0],i)=>{const [x1,z1]=P[(i+1)%P.length],L=Math.hypot(x1-x0,z1-z0)||1,nx=(z1-z0)/L,nz=-(x1-x0)/L;stena(b,x0,z0,x1,z1,y-.4,y,nx,nz,y,[10,sd,1,0]);
        const n=Math.max(1,Math.round(L/5));for(let k=0;k<n;k++){const t=(k+.5)/n,x=x0+(x1-x0)*t-nx*.5,z=z0+(z1-z0)*t-nz*.5;b.kus.box(.28,y-.4,.28,0x97938a,x,ZEM+(y-.4)/2,z,Math.atan2(nx,nz));usecky.push([x-.16,z,x+.16,z],[x,z-.16,x,z+.16])}}));
      strecha(b,K,y,sd);strecha(b,K,y-.4,sd,true);return}
    K.forEach((P,ki)=>P.forEach(([x0,z0],i)=>{const o=odk[ki][i],[x1,z1]=P[(i+1)%P.length],L=Math.hypot(x1-x0,z1-z0);if(L<.03)return;if(!Z)usecky.push([x0,z0,x1,z1]);if(o<0)return;const nx=(z1-z0)/L,nz=-(x1-x0)/L,y0=Z+Math.max(0,o/10-.3);
      stena(b,x0,z0,x1,z1,o?y0:Z?Z:-.4,H,nx,nz,H,[velke&&L>9?8:druh,sd,pat,barva+10*bi]);
      if(druh===0&&L>15&&!o&&!Z){ // balkony a vchody
        const n=Math.max(1,Math.floor(L/3.2+.5)),bw=L/n,str=hash(bi,i),tx=(x1-x0)/L,tz=(z1-z0)/L,ry=Math.atan2(nx,nz),vzor=str<.5?[1,2]:[0,3],bal=K[0].length<14?str>.28:str>.4;
        for(let c=0;c<n;c++){const u=(c+.5)*bw,x=x0+tx*u,z=z0+tz*u;
          if(bal&&vzor.includes(c%4))for(let r=1;r<pat;r++){if(hash(bi*7+c,r+i)<.035)continue;b.balk.push([x,ZEM+1+r*2.8+.02,z,ry,hash(bi,c%4+r*0)])}
}}}));
    strecha(b,K,Z+H-(druh===4||Z?.02:.45),sd,false,bi);const N=[];
    if(druh===0&&pat>=9&&!Z){const xs=K[0].map(p=>p[0]),zs=K[0].map(p=>p[1]),dl=Math.max(...xs)-Math.min(...xs)>Math.max(...zs)-Math.min(...zs),L=dl?Math.max(...xs)-Math.min(...xs):Math.max(...zs)-Math.min(...zs),n=Math.max(1,Math.round(L/24));
      for(let k=0;k<n;k++){const t=(k+.5)/n,x=dl?Math.min(...xs)+L*t:cx,z=dl?cz:Math.min(...zs)+L*t;if(![[3,2],[-3,2],[3,-2],[-3,-2]].every(([a,c])=>uvnitr(K[0],x+(dl?a:c),z+(dl?c:a))))continue;const a=dl?2.8:1.9,c=dl?1.9:2.8,y=H-.45,yh=H+2.3;N.push([[x-a,z-c],[x+a,z-c],[x+a,z+c],[x-a,z+c]]);
        for(const [p,q,r,s,nx,nz] of [[x-a,z-c,x+a,z-c,0,-1],[x+a,z-c,x+a,z+c,1,0],[x+a,z+c,x-a,z+c,0,1],[x-a,z+c,x-a,z-c,-1,0]])stena(b,p,q,r,s,y,yh,nx,nz,yh,[10,sd,1,10*bi]);strecha(b,[[[x-a,z-c],[x+a,z-c],[x+a,z+c],[x-a,z+c]]],yh,sd,false,bi);b.kus.tyc([x+a*.6,ZEM+yh,z],[x+a*.6,ZEM+yh+2.6+hash(bi,k)*2,z],.03,0x55524c,4)}}
    if(!Z&&druh!==4)strechy.push({P:K[0],D:K.slice(1),N,y:ZEM+H-.45,jmeno,druh,pat,cx,cz});
  });
  function strecha(b,K,y,sd,dolu=false,bi=-1){
    const V=K.map(P=>P.map(p=>new T.Vector2(...p))),pl=V.flat(),I=T.ShapeUtils.triangulateShape(V[0],V.slice(1)),i0=b.P.length/3;
    for(const p of pl){b.P.push(p.x,ZEM+y,p.y);b.N.push(0,dolu?-127:127,0);b.A.push(p.x,y,1,1);b.B.push(dolu?10:9,sd,1,max(0,bi)*10)}
    for(const [a,c,d] of I){const A=pl[a],C=pl[c],D=pl[d],k=(C.x-A.x)*(D.y-A.y)-(C.y-A.y)*(D.x-A.x);b.I.push(...((k<0)!==dolu?[i0+a,i0+c,i0+d]:[i0+a,i0+d,i0+c]))}}

  const m=latka('fasada',{kvalita:Q,dvoj:true,uni,vPars:'attribute vec4 aA,aB;varying vec4 vA,vB;',vTelo:'vA=aA;vB=aB;',pars:'varying vec4 vA,vB;uniform float uDum;',telo:FASADA});
  // stínová mapa slunce i baterky vynechá dům, ve kterém hráč je: světlo do něj pouštějí okna vnitřku
  const hl=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});hl.onBeforeCompile=s=>{s.uniforms.uDum=mu.uDum;s.vertexShader='attribute vec4 aB;varying float vBi;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBi=aB.w;');s.fragmentShader='varying float vBi;uniform float uDum;\n'+s.fragmentShader.replace('#include <map_fragment>','if(abs(floor((vBi+.5)/10.)-uDum)<.5)discard;\n#include <map_fragment>')};
  const mk=latka('beton',{kvalita:Q,vertexColors:true,telo:omsely}),mb=latka('balkon',{kvalita:Q,vertexColors:true,telo:`vec3 b0=vColor.rgb;vec4 n=S1(vec2(vSvet.x+vSvet.z,vSvet.y)*.31),m=S1(vec2(vSvet.x+vSvet.z,vSvet.y)*1.7);float st=1.-uRok;b0*=mix(vec3(1.),FO(F_FASADA,naPlochu()/2.1).rgb*2.4,st);
    b0*=1.-st*.45*smoothstep(.45,.85,S2(vec2((vSvet.x+vSvet.z)*.7,vSvet.y*.2)).g);diffuseColor.rgb=mix(b0,vec3(.30,.28,.25)*(.6+.5*m.b),st*smoothstep(.56,.62,n.r*.6+m.r*.4));gAO=.9;`});
  // balkon: deska, plné zábradlí, boky
  const gb=(()=>{const d=new Dily();d.box(2.9,.13,1.1,0x9a968c,0,.06,.55).box(2.9,.86,.06,0xffffff,0,.66,1.07).box(.07,.95,1.05,0xb8b4a8,-1.43,.6,.52).box(.07,.95,1.05,0xb8b4a8,1.43,.6,.52);return d.hotovo()})();
  const gv=(()=>{const d=new Dily();d.box(1.7,2.2,.1,0x2c2a26,0,1.55,.03).box(.78,2.05,.05,0x6d5238,-.42,1.5,.11).box(3,.16,1.7,0x9a968c,0,2.85,.8).box(.18,2.4,1.5,0xa39e92,-1.4,1.6,.75).box(3,.42,1.7,0x86827a,0,.2,.85).box(2.2,.2,.5,0x86827a,0,.1,1.9);return d.hotovo()})();
  const BB=[0xc9c4b4,0xb9c2c4,0x9fb0a0,0xc2a87c,0x9a5f4a,0x7f97a8,0xd4cfc0];
  const vysl=[],pom=new T.Object3D(),col=new T.Color();
  for(const [k,b] of bloky){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.P,3));g.setAttribute('normal',new T.BufferAttribute(new Int8Array(b.N),3,true));g.setAttribute('aA',new T.Float32BufferAttribute(b.A,4));g.setAttribute('aB',new T.Float32BufferAttribute(b.B,4));g.setIndex(b.I);g.computeBoundingSphere();
    const o={klic:k,dum:new T.Mesh(g,m),drobne:[]};o.dum.name='dum';o.dum.customDepthMaterial=hl;
    if(b.kus.n){const q=new T.Mesh(b.kus.hotovo(),mk);q.name='kusy';o.drobne.push(q)}
    for(const [l,gg,mm,bar] of [[b.balk,gb,mb,1],[b.vch,gv,mk,0]])if(l.length){const q=new T.InstancedMesh(gg,mm,l.length);l.forEach(([x,y,z,ry,h],i)=>{pom.position.set(x,y,z);pom.rotation.y=ry;pom.updateMatrix();q.setMatrixAt(i,pom.matrix);if(bar)q.setColorAt(i,col.set(BB[Math.floor(h*BB.length)]))});q.computeBoundingSphere();q.name=bar?'balkony':'vchody';o.drobne.push(q)}
    o.stred=g.boundingSphere.center;o.R=g.boundingSphere.radius;vysl.push(o)}
  return {bloky:vysl,usecky,strechy,material:m,materialKusy:mk};
}
