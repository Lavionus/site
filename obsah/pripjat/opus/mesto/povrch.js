// Pripjať (Opus 5.6) – zem a voda. Ulice, chodníky a stezky jsou v maskách jako vzdálenost od okraje, takže mají ostrou hranu i zblízka.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {latka,mu,teren,TEREN,VODA} from './latky.js';

const ZEM_T=`
vec2 p=vSvet.xz,mk=naMasku(p);float w=max(fwidth(p.x),fwidth(p.y)),st=1.-uRok;bool vRam=all(greaterThan(mk,vec2(.002)))&&all(lessThan(mk,vec2(.998)));
vec4 M=vRam?texture2D(maska,mk):vec4(1.),O=vRam?texture2D(porost,mk):vec4(1.,.7,1.,1.);
float a=(M.r-.502)*15.94,s=(M.g-.502)*15.94,dd=M.b*15.94,c=(M.a-.502)*15.94,les=O.g,vo=(O.b-.502)*63.75;
vec4 n1=S1(p*.031),n2=S1(p*.17+.3),n3=S1(p*.83);float zub=(n2.r-.5)*1.5+(n3.r-.5)*.5;           // zarostlé, rozlámané kraje
float k1=st*(.55+zub),A=smoothstep(.05+w,-.05-w,a+k1),S=smoothstep(.04+w,-.04-w,s+k1*.8)*(1.-A),C=smoothstep(.35,-.35,c+zub)*(1.-A)*(1.-S)*mix(1.,.4,uRok);
// lesní půda: hrabanka, mech, tráva – fotografie zblízka i zdálky v jiném měřítku
float blizko=1.-smoothstep(.02,.20,w);vec4 H1=FO(F_HRABANKA,p/2.3),T1=FO(F_TRAVA,p/2.7+.4);vec3 H2=FO(F_HRABANKA,p.yx/11.+.3).rgb,T2=FO(F_TRAVA,p.yx/13.+.7).rgb;vec4 Me=FO(F_MECH,p/.9);
vec3 z=mix(H2,H1.rgb,.35+.5*blizko)*mix(vec3(.72,.66,.56),vec3(1.15,1.02,.80),n1.b);
float tr=smoothstep(-.10,.10,(n1.g*.55+n2.g*.35+(1.-les)*.22)-.52+(T1.a-H1.a)*.12);vec3 tv=mix(T2,T1.rgb,.35+.5*blizko)*mix(vec3(.86,1.02,.70),vec3(1.45,1.22,.85),n2.b*.7+n1.r*.3);z=mix(z,tv,tr*.9);
float mo=smoothstep(.0,.14,n1.r*.6+n2.b*.45-.60+(Me.a-.5)*.2)*(.35+.65*les);z=mix(z,Me.rgb*vec3(1.3,1.15,.95),mo*.85);
vec3 zR=mix(vec3(.085,.135,.040),vec3(.15,.19,.06),n2.b)*(.8+.4*n3.b)*mix(1.,T1.a*2.,.5);z=mix(z,zR,uRok*.85);
vec3 b=z;gAO=1.-.42*les*st*(1.-A*.35);float vys=mix(mix(H1.a*.030,T1.a*.034,tr),.012+Me.a*.03,mo)*st+n3.b*.02;
if(C>.003){vec3 h=mix(vec3(.27,.225,.155),H1.rgb*1.9,.45*st)*(.55+.6*n3.b)*(.8+.4*n2.g);b=mix(b,h,C*.85);}
if(S>.003){ // betonové dlaždice
  vec2 q=p/.5;vec2 id=floor(q),f=abs(fract(q)-.5);float sp=max(smoothstep(.455-w,.49,f.x),smoothstep(.455-w,.49,f.y))*(1.-smoothstep(.05,.2,w)),h=hash(id);
  vec4 Be=FO(F_BETON,p/2.1);vec3 dl=mix(vec3(.44,.425,.385)*(.72+.35*n2.g),Be.rgb*1.12*vec3(1.02,1.,.94),.75*st)*(1.+.20*(h-.5)*(1.-smoothstep(.1,.5,w)));dl=mix(dl,mix(Me.rgb,T1.rgb*1.2,n3.b),st*max(sp*.92,smoothstep(.0,.12,n1.r*.5+n2.r*.5-.58+(Me.a-.5)*.25)*.95));dl*=1.-.4*sp*uRok;
  b=mix(b,dl,S);dl=mix(dl,H1.rgb*1.5,st*les*smoothstep(.62,.74,H1.a*.8+n2.g*.35)*.9);vys=mix(vys,-.010*sp*(1.-smoothstep(.006,.03,w))+.006*(h-.5)+Be.a*.003,S);}
if(A>.003){ // asfalt: záplaty, praskliny s mechem, listí
  vec4 Af=FO(F_ASFALT,p/2.6);float zap=smoothstep(.48,.52,S1(p*.061+.27).b);vec3 as=mix(vec3(.13,.128,.124)*(.82+.35*n3.b),Af.rgb*mix(vec3(.95),vec3(1.45,1.42,1.36),n1.g*.7+n2.g*.3)*mix(1.,.82,zap),mix(.5,1.,st));
  float pr=(smoothstep(.10,.55,S2(p*.13).r)+.7*smoothstep(.2,.7,S2(p*.41+.3).r)*blizko)*st;as=mix(as,mix(Me.rgb,T1.rgb,n3.b)*1.1,clamp(pr,0.,1.)*.9);
  float me=smoothstep(.0,.14,n1.r*.45+n2.r*.55+.22*exp(-max(0.,-a)*1.2)-.62+(Me.a-.5)*.25)*st;as=mix(as,mix(Me.rgb*1.1,T1.rgb*1.25,n3.g),me*.92);
  float li=st*smoothstep(.60,.72,H1.a*.75+n2.g*.4-.10*(1.-les));as=mix(as,H1.rgb*vec3(2.1,1.75,1.1),li*.92);vys=mix(vys,Af.a*.006-pr*.01+me*Me.a*.02+li*.006,A);
  b=mix(b,as*mix(1.,.85,uRok),A);gAO=mix(gAO,1.-.25*les*st,A);}
{float ob=smoothstep(.13+w,.10,abs(a+.02-.10))*(1.-smoothstep(.1,.5,w))*step(k1,.62);b=mix(b,vec3(.42,.41,.38)*(.6+.5*n3.b),ob*.8*mix(.8,1.,uRok));}  // obrubník
float ka=smoothstep(.635-.085*uMokro,.665-.075*uMokro,S1(p*.043+.13).g+.03*n2.g)*st*max(A,S*.6);if(uMokro>0.)b*=1.-uMokro*mix(.22,.42,A);                     // kaluže
gAO*=mix(.5,1.,smoothstep(0.,2.6,dd));
if(vo<9.){float bl=smoothstep(3.,-2.,vo);b=mix(b,vec3(.105,.095,.060)*(.7+.5*n3.b),bl);A*=1.-bl;}
gN=normalize(vNorm);
#if KVALITA>0
relief(vys*(1.-ka)*1.4,w*.35);
#endif
if(ka>.01){vec3 D=normalize(vSvet-cameraPosition),R=reflect(D,normalize(vec3(0.,1.,0.)+.012*(1.+2.5*uMokro)*vec3(sin(p.x*21.+uCas*(1.+5.*uMokro)),0.,cos(p.y*19.+uCas*(1.+4.*uMokro)))));float kr=smoothstep(.16,.5,R.y+.25*(S1(R.xz*.8+p*.004).g-.5)-.10*les);gEm+=mix(vec3(.05,.06,.03)*okoli,obloha(R),kr)*(.03+.8*pow(1.-max(0.,-D.y),4.))*ka;b*=1.-.55*ka;}
{vec3 ko=mix(vec3(.075,.095,.032),vec3(.185,.130,.045),smoothstep(.35,.65,n1.g*.6+n2.r*.4))*(.45+.9*n2.g);b=mix(b,ko,smoothstep(.35,1.6,w)*les*smoothstep(.0,3.,min(a,min(s,dd)))*(1.-smoothstep(0.,-4.,vo)*0.)*step(0.,vo)*st);if(!vRam)b=mix(b,ko,smoothstep(.1,.6,w)*st);}  // z výšky a z dálky koruny
diffuseColor.rgb=b;`;

export function postavZem(data,{Q,tx,vodaV,skola=[-8.4,20.35,-12.4,12.4]}){
  const [sx,sz]=data.stred,R=data.r,K=48,cary=(s,extra)=>[...new Set([-3200,-1700,...Array.from({length:Math.round(2*(R+96)/K)+1},(_,i)=>s-R-96+i*K),1700+s*2,3200+s*2,...extra])].sort((a,b)=>a-b);
  const X=cary(sx,skola.slice(0,2)),Z=cary(sz,skola.slice(2)),P=[],N=[],I=[];
  const h=(x,z)=>teren(vodaV(x,z));
  const deska=(x0,x1,z0,z1,n)=>{const i0=P.length/3;for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*j/n;P.push(x,h(x,z),z);if(n>1){const e=2,a=h(x+e,z)-h(x-e,z),b=h(x,z+e)-h(x,z-e),l=Math.hypot(a/4,1,b/4);N.push(-a/4/l,1/l,-b/4/l)}else N.push(0,1,0)}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=i0+j*(n+1)+i,b=a+n+1;I.push(a,b,a+1,a+1,b,b+1)}};
  for(let j=0;j<Z.length-1;j++)for(let i=0;i<X.length-1;i++){const x0=X[i],x1=X[i+1],z0=Z[j],z1=Z[j+1];if(x0>=skola[0]-.01&&x1<=skola[1]+.01&&z0>=skola[2]-.01&&z1<=skola[3]+.01)continue;
    const mala=x1-x0<=K+1&&z1-z0<=K+1;let nej=99;if(mala)for(let a=0;a<=4;a++)for(let b=0;b<=4;b++)nej=Math.min(nej,vodaV(x0+(x1-x0)*a/4,z0+(z1-z0)*b/4));deska(x0,x1,z0,z1,mala&&nej<22?14:1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setIndex(I);
  const m=new T.Mesh(g,latka('zem',{kvalita:Q,telo:ZEM_T}));m.receiveShadow=true;m.name='zem';m.frustumCulled=false;
  // voda zátoky a jezera
  const Pv=[],Iv=[];for(const l of data.voda){const v=[];for(let i=0;i<l.length;i+=2)v.push(new T.Vector2(l[i]/10,l[i+1]/10));if(Math.abs(T.ShapeUtils.area(v))<1500)continue;const i0=Pv.length/3;for(const q of v)Pv.push(q.x,VODA,q.y);for(const [a,b,c] of T.ShapeUtils.triangulateShape(v,[]))Iv.push(i0+a,i0+c,i0+b)}
  const gv=new T.BufferGeometry();gv.setAttribute('position',new T.Float32BufferAttribute(Pv,3));gv.setAttribute('normal',new T.Float32BufferAttribute(Pv.map((_,i)=>i%3===1?1:0),3));gv.setIndex(Iv);
  const mv=latka('voda',{kvalita:Q,dvoj:true,levny:true,telo:`vec2 p=vSvet.xz;float l=length(vSvet-cameraPosition);vec3 D=(vSvet-cameraPosition)/l;float klid=smoothstep(.35,.62,S1(p*.006+uCas*.0015).g+.25*S1(p*.021-uCas*.002).r);   // klidná zrcadlová místa mezi zčeřenými
    vec2 v=(S1(p*.045+uCas*.006).rg+S1(p*.11-uCas*.009).gr-1.)*.05+(S1(p*.6+uCas*.03).rg-.5+(S1(p*2.1-uCas*.05).gr-.5)*.6)*.075*mix(1.,.30,klid)*exp(-l*.012);v*=mix(.16,1.,smoothstep(.0,.30,-D.y));gN=normalize(vec3(v.x,1.,v.y));
    vec3 R=reflect(D,gN);R.y=abs(R.y);float F=.03+.97*pow(1.-max(0.,dot(-D,gN)),5.);
    // odraz protějšího břehu: pás lesa nestejně vysoký podle směru, nahoře roztřepený, zdálky zamlžený
    float az=atan(R.x,R.z),vy=.020+.040*S1(vec2(az*.9,.31)).g+.022*S1(vec2(az*4.7,.62)).r;vec3 le=mix(vec3(.060,.062,.026),vec3(.125,.085,.030),S1(vec2(az*2.3,.17)).b)*okoli*1.9+obloha(vec3(R.x,.02,R.z))*.30;
    vec3 ob=mix(le,obloha(R),smoothstep(vy-.014,vy+.016,R.y));gEm=ob*F;diffuseColor.rgb=vec3(.022,.030,.016);`});
  const v=new T.Mesh(gv,mv);v.name='zatoka';v.receiveShadow=true;v.frustumCulled=false;
  return {zem:m,voda:v}}

// Ploty podle OSM: zeď z betonových panelů, nebo tyčkový plot. Místy pole chybí, takže se dá projít.
export function postavPloty(data,{Q,volnaSkola}){
  const P=[],N=[],U=[],I=[],usecky=[];let s=5;const nh=()=>(s=s*16807%2147483647)/2147483647;
  for(const [typ,...b] of data.ploty)for(let i=0;i<b.length-2;i+=2){const x0=b[i]/10,z0=b[i+1]/10,x1=b[i+2]/10,z1=b[i+3]/10,L=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.round(L/2.5)),nx=(z1-z0)/L,nz=-(x1-x0)/L;
    for(let k=0;k<n;k++){const a=k/n,c=(k+1)/n,ax=x0+(x1-x0)*a,az=z0+(z1-z0)*a,bx=x0+(x1-x0)*c,bz=z0+(z1-z0)*c;if(n>3&&nh()<(typ?.09:.13)||volnaSkola(ax,az,bx,bz))continue;const H=typ?2.2:1.55,nk=(nh()-.5)*(typ?.06:.22),i0=P.length/3;
      P.push(ax,-.95,az,bx,-.95,bz,bx+nx*nk,-.86+H,bz+nz*nk,ax+nx*nk,-.86+H,az+nz*nk);for(let q=0;q<4;q++)N.push(nx,0,nz);const w=L/n;U.push(0,0,typ,w,0,typ,w,H,typ,0,H,typ);I.push(i0,i0+2,i0+1,i0,i0+3,i0+2);usecky.push([ax,az,bx,bz])}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('aP',new T.Float32BufferAttribute(U,3));g.setIndex(I);
  const m=new T.Mesh(g,latka('plot',{kvalita:Q,dvoj:true,vPars:'attribute vec3 aP;varying vec3 vP;',vTelo:'vP=aP;',pars:'varying vec3 vP;',telo:`vec4 n=S1(vSvet.xz*.21+vSvet.y*.2),m=S1(vec2(vSvet.x+vSvet.z,vSvet.y)*1.3);float w=fwidth(vP.x);vec3 b;
    if(vP.z>.5){vec2 q=abs(fract(vec2(vP.x/2.5*4.,vP.y/2.2*3.))-.5);float kos=max(q.x,q.y);b=vec3(.42,.41,.375)*(.6+.55*n.g)*(1.-.35*smoothstep(.40,.47,kos)*(1.-smoothstep(.02,.1,w)));b*=1.-.4*(1.-uRok)*smoothstep(.5,.8,S2(vec2(vSvet.x+vSvet.z,vSvet.y*.3)*.5).g);b=mix(b,vec3(.09,.11,.035),(1.-uRok)*smoothstep(.55,.7,n.r+.25*exp(-vP.y*2.)));}
    else{float t=abs(fract(vP.x/.14)-.5)*.14,pl=1.-smoothstep(.010,.012+w*.5,t);pl=max(pl,step(abs(vP.y-.25),.025)+step(abs(vP.y-1.42),.025));pl=max(pl,step(min(vP.x,2.5-vP.x),.035));if(w>.018){float wy=fwidth(vP.y),ty=clamp((.011+w*.5-t)/w,0.,min(1.,.022/w)),h1=clamp((.025+wy*.5-min(abs(vP.y-.25),abs(vP.y-1.42)))/wy,0.,min(1.,.05/wy));ty=mix(ty,.16,smoothstep(.07,.14,w));pl=max(ty,h1);if(pl<.04+.9*ign(gl_FragCoord.xy+uSnimek*5.588))discard;}else if(pl<.5)discard;
      b=mix(vec3(.24,.12,.055)*(.6+.7*m.b),vec3(.20,.30,.23),mix(smoothstep(.40,.5,m.r*.6+n.r*.4),1.,uRok));}
    diffuseColor.rgb=b;`}));
  m.name='ploty';m.receiveShadow=true;return {sit:m,usecky}}
