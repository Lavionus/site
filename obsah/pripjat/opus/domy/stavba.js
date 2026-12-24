// Pripjať (Opus 5.6) – z plánu patra (plan.js, vybaveni.js) poskládá sítě: zdi s okny, podlahy, stropy, schody, dveře, nábytek a sklo.
// Bez three.js, jen pole čísel. Světlo z oken se spočítá pro každý vrchol zvlášť: aL = podíl oblohy, aS = odraz slunce podle čtyř stran domu.
import {nahoda,schodiste,KROK,PRICKA,ZDI} from './plan.js';
import {oknaMistnosti,KUSY} from './vybaveni.js';
import {tvar,Tvar,VARIANT,maModel} from './nabytek.js';
import {drobnosti} from './drobnosti.js';

const {min,max,abs,hypot,floor,ceil,PI,sin,cos,sqrt}=Math,SMER={a0:[1,0],a1:[-1,0],b0:[0,1],b1:[0,-1]},RHO=.42;
const tmavsi=b=>(((b>>16&255)*.78|0)<<16)|(((b>>8&255)*.78|0)<<8)|((b&255)*.78|0);
export const STROP=.24,DVERE=2.08;
// povrchy: 0 olejový nátěr, 1 tapeta, 2 obklad, 3 vápno, 5 parkety, 6 linoleum, 7 dlažba, 8 beton, 9 prkna, 10 strop, 11 omítka
const STENY={kuchyn:0,obyvak:1,loznice:1,predsin:1,koupelna:2,komora:3,sklad:3,dilna:3,prodejna:2,ordinace:2,pokoj:0,hotelovy:1,ustredna:0},PODLAHY={kuchyn:6,obyvak:5,loznice:5,predsin:6,koupelna:7,komora:6,sklad:8,dilna:8,prodejna:7,ordinace:7,pokoj:6,hotelovy:5,trida:9,kabinet:9,kancelar:6,chodba:8,schody:8,vestibul:7,satna:7,ustredna:6,kinosal:9,sal:5};

// rostoucí typované pole: patro má statisíce vrcholů a z běžných polí by se do karty převádělo půl vteřiny
export class Pole{
  constructor(T=Float32Array){this.T=T;this.d=new T(3072);this.length=0}
  misto(n){const k=this.length+n;if(k>this.d.length){const d=new this.T(max(k,this.d.length*2));d.set(this.d.subarray(0,this.length));this.d=d}return this.d}
  push(...v){const d=this.misto(v.length);let k=this.length;for(const x of v)d[k++]=x;this.length=k}
  get pole(){return this.d.subarray(0,this.length)}
  kopie(){return this.d.slice(0,this.length)}}
export class Sit{ // rostoucí síť s atributy navíc
  constructor(){this.p=new Pole();this.n=new Pole();this.u=new Pole();this.b=new Pole();this.l=new Pole();this.s=new Pole();this.i=new Pole(Uint32Array)}
  get v(){return this.p.length/3}}

// ---------- světlo ----------
function svetla(D,n){
  const S=D.mist.map(m=>{const c=m.cis,A=c.a1-c.a0,B=c.b1-c.b0,H=D.fh-STROP,z=[],o4=[0,0,0,0];let Aw=0;
    for(const [k,st] of ['a0','a1','b0','b1'].entries()){const [na,nb]=SMER[st],osaA=st[0]==='b',v=c[st],zak=osaA?c.a0:c.b0;
      for(const w of m.okna[st]){const s=(w[1]-w[0])*(w[3]-w[2])*.8,u=zak+(w[0]+w[1])/2,y=(w[2]+w[3])/2,L=w[1]-w[0],d=L>2.6?[-L/4,L/4]:[0];for(const e of d)z.push([osaA?u+e:v-na*.1,y,osaA?v-nb*.1:u+e,na,nb,s/d.length]);Aw+=s;o4[k]+=s}}
    return {z,Aw,o4,S:2*(A*B+(A+B)*H),E:0,H}});
  for(const s of S){s.E=s.Aw*.7/(s.S*(1-RHO));s.o=s.o4.map(v=>v*RHO/(s.S*(1-RHO)))}
  // světlo prochází dveřmi: několik kol výměny mezi sousedy
  const dv=D.dvere.map(q=>({q,A:(q.t1-q.t0)*(q.druh==='dira'?.8:2)}));for(let k=0;k<5;k++)for(const {q,A} of dv){const p=S[q.i],r=S[q.j],d=(p.E-r.E)*A*.5;p.E-=d/(p.S*(1-RHO))*.6;r.E+=d/(r.S*(1-RHO))*.6}
  for(const {q,A} of dv)for(const [i,j] of [[q.i,q.j],[q.j,q.i]]){const p=S[j],m=(q.t0+q.t1)/2,na=q.osa==='b'?(D.mist[i].a0+D.mist[i].a1>2*q.v?1:-1):0,nb=q.osa==='a'?(D.mist[i].b0+D.mist[i].b1>2*q.v?1:-1):0;if(p.E>S[i].E*.6)S[i].z.push([q.osa==='a'?m:q.v-na*.05,1,q.osa==='a'?q.v-nb*.05:m,na,nb,A*min(1,p.E*1.3)])}
  return S}
const svit=(s,x,y,z,nx,ny,nz)=>{let L=s.E*RHO*1.7+.008;for(const w of s.z){const dx=w[0]-x,dy=w[1]-y,dz=w[2]-z,r2=dx*dx+dy*dy+dz*dz,r=sqrt(r2)+1e-4,cw=-(dx*w[3]+dz*w[4])/r;if(cw<=.02)continue;const cs=(dx*nx+dy*ny+dz*nz)/r;if(cs<=0)continue;L+=.72*w[5]*cs*cw/(PI*r2+w[5])}return L};

// ---------- patro ----------
// Generátor: yield po každé místnosti, aby se dalo stavět po částech během chůze. Na konci vrací {zdi,kusy,sklo,stiny,dvere()}
export function* patro(D,P){
  const n=P.n,fy=D.y0+n*D.fh,zdi=new Sit(),kusy=new Sit(),sklo=new Sit(),stiny=new Sit(),je=D.dosah(n),vch=n?[]:D.vchody,H=D.fh-STROP;
  const strany=['a0','a1','b0','b1'];
  for(const m of D.mist){m.okna={};for(const st of strany){const osa=st[0]==='a'?'b':'a',z=m.cis[osa+0],e=vch.find(e=>e.m===m.id&&e.k===st),u=e&&(osa==='a'?e.a:e.b)-z;m.okna[st]=oknaMistnosti(D,m,st,n).filter(w=>!e||w[1]<u-.75||w[0]>u+.75);if(e)m.okna[st].push([u-.65,u+.65,0,2.15,1])}}
  const S=svetla(D,n);P.svetla=S;P.svit=(m,x,y,z,a=0,b=1,c=0)=>svit(S[m],x,y,z,a,b,c);
  const vrch=(s,m,x,y,z,nx,ny,nz,U,B,k=1)=>{const q=S[m];s.p.push(x,fy+y,z);s.n.push(nx,ny,nz);s.u.push(...U);s.b.push(...B);s.l.push(min(1.2,svit(q,x,y,z,nx,ny,nz))*k);s.s.push(...q.o)};
  const rezy=(L,body,kr)=>{const r=[0,L,...body.filter(v=>v>.01&&v<L-.01)].sort((a,b)=>a-b),o=[r[0]];for(let i=1;i<r.length;i++){const d=r[i]-o.at(-1);if(d<.012)continue;const k=ceil(d/kr);for(let j=1;j<k;j++)o.push(r[i]-d+d*j/k);o.push(r[i])}return o};
  // plocha s otvory: O počátek, e, f směry, N normála
  function plocha(m,O,e,f,W,V,N,druh,sem,diry=[],kr=1.1,posun=[0,0,0,0]){
    const U=rezy(W,diry.flatMap(q=>[q[0],q[1]]),kr),Y=rezy(V,diry.flatMap(q=>[q[2],q[3]]),kr),i0=zdi.v,nu=U.length,k=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],pr=k[0]*N[0]+k[1]*N[1]+k[2]*N[2]>0;
    for(const y of Y)for(const u of U)vrch(zdi,m,O[0]+e[0]*u+f[0]*y,O[1]+e[1]*u+f[1]*y,O[2]+e[2]*u+f[2]*y,N[0],N[1],N[2],[u+posun[0],y+posun[1],posun[2]||W,posun[3]||V],[druh,sem]);
    for(let j=0;j<Y.length-1;j++)for(let i=0;i<nu-1;i++){const x=(U[i]+U[i+1])/2,y=(Y[j]+Y[j+1])/2;if(diry.some(q=>x>q[0]&&x<q[1]&&y>q[2]&&y<q[3]))continue;const a=i0+j*nu+i,b=a+1,c=a+nu+1,d=a+nu;pr?zdi.i.push(a,b,c,a,c,d):zdi.i.push(a,c,b,a,d,c)}}
  // díl z nabytek.js na místo; r = otočení po 90°, natoc = volný úhel
  function vloz(t,m,a,y,b,r=0,natoc=0,ton=[1,1,1],s=kusy){
    const u=-r*PI/2-natoc,co=cos(u),si=sin(u),i0=s.v,q=S[m],nv=t.P.length/3,sp=s.p.misto(nv*3),sn=s.n.misto(nv*3),su=s.u.misto(nv*4),sl=s.l.misto(nv),ss=s.s.misto(nv*4),[o0,o1,o2,o3]=q.o;let a3=s.p.length,b3=s.n.length,c4=s.u.length,d1=s.l.length,e4=s.s.length;for(let i=0,k=0;i<t.P.length;i+=3,k+=4){const x=t.P[i],z=t.P[i+2],nx=t.N[i],nz=t.N[i+2],X=a+x*co+z*-si,Z=b+x*si+z*co,Nx=nx*co-nz*si,Nz=nx*si+nz*co,Y=y+t.P[i+1];
      sp[a3++]=X;sp[a3++]=fy+Y;sp[a3++]=Z;sn[b3++]=Nx;sn[b3++]=t.N[i+1];sn[b3++]=Nz;su[c4++]=t.C[k]*ton[0];su[c4++]=t.C[k+1]*ton[1];su[c4++]=t.C[k+2]*ton[2];su[c4++]=t.C[k+3];const z0=t.zapeceno||t.P[i+1]>=.5?1:.72+.56*t.P[i+1];sl[d1++]=min(1.2,svit(q,X,Y,Z,Nx,t.N[i+1],Nz))*z0;ss[e4++]=o0;ss[e4++]=o1;ss[e4++]=o2;ss[e4++]=o3}
    s.p.length=a3;s.n.length=b3;s.u.length=c4;s.l.length=d1;s.s.length=e4;{const L=s.useky||(s.useky=[]),p=L.at(-1);if(p&&p[0]===m)p[2]+=t.I.length;else L.push([m,s.i.length,t.I.length])}const I=t.I,si2=s.i.misto(I.length);let j=s.i.length;for(let k=0;k<I.length;k++)si2[j++]=i0+I[k];s.i.length=j}
  // ostění otvoru ve zdi: u0,u1 podél osy, o0..o1 tloušťka, y0..y1
  const osteni=(m,osa,u0,u1,o0,o1,y0,y1,druh,prah=true)=>{const T=o1-o0,b=(u,o)=>osa==='a'?[u,o]:[o,u],f=(m,u,N)=>{const [a,c]=b(u,o0),e=osa==='a'?[0,0,1]:[1,0,0];plocha(m,[a,y0,c],e,[0,1,0],T,y1-y0,osa==='a'?[N,0,0]:[0,0,N],druh,m,[],2)};f(m,u0,1);f(m,u1,-1);const [a,c]=b(u0,o0),e=osa==='a'?[1,0,0]:[0,0,1],g=osa==='a'?[0,0,1]:[1,0,0];plocha(m,[a,y1,c],e,g,u1-u0,T,[0,-1,0],druh,m,[],2);if(prah)plocha(m,[a,y0,c],e,g,u1-u0,T,[0,1,0],prah===2?8:druh,m,[],2)};

  for(const m of D.mist){if(!je.has(m.id))continue;const c=m.cis,A=c.a1-c.a0,B=c.b1-c.b0,id=m.id,sch=m.typ==='schody'&&D.patra>1,posl=n===D.patra-1,Hm=sch&&!posl?D.fh:H,R=nahoda(D.sem*3+D.bi*71+id*17+(m.byt||0)),sem=((m.byt||m.sekce)*7.31+D.bi*1.7+(m.typ==='koupelna'?3:0))%97+id*.013,kr=max(1.1,sqrt(A*B)/22);
    const wd=STENY[m.typ]??0;
    for(const st of strany){const osaA=st[0]==='b',u0=osaA?c.a0:c.b0,W=osaA?A:B,[na,nb]=SMER[st],diry=m.okna[st].map(w=>w.slice(0,4));
      for(const q of P.dvere)if((q.i===id||q.j===id)&&q.osa===(osaA?'a':'b')&&abs(q.v-m[st])<.04)diry.push([q.t0-u0,q.t1-u0,0,q.druh==='dira'?.95:q.druh==='otvor'&&q.t1-q.t0>1.5?min(2.4,H-.15):DVERE]);
      plocha(id,osaA?[c.a0,0,c[st]]:[c[st],0,c.b0],osaA?[1,0,0]:[0,0,1],[0,1,0],W,Hm,[na,0,nb],wd,sem,diry,kr);
      {const o=m.ven[st].length?(c[st]+m[st])/2:m[st];const z=u0-(osaA?m.a0:m.b0),K=osaA?m.a1-m.a0:m.b1-m.b0;plocha(id,osaA?[m.a0,-.2,o]:[o,-.2,m.b0],osaA?[1,0,0]:[0,0,1],[0,1,0],K,Hm+.3,[na,0,nb],wd,sem,diry.map(w=>[w[0]+z,w[1]+z,w[2]+.2,w[3]+.2]),9)}   // jádro zdi: jen vrhá stín, ať v rozích a u podlahy neprosvítá slunce
      // okna: špaleta, parapet, rám a sklo
      for(const w of m.okna[st]){const o=c[st],v=m[st],[o0,o1]=o<v?[o,v]:[v,o],a0=u0+w[0],a1=u0+w[1];osteni(id,osaA?'a':'b',a0,a1,o0,o1,w[2],w[3],11,w[4]?2:true);const L=w[1]-w[0],V=w[3]-w[2],r={b0:0,a0:3,b1:2,a1:1}[st],st0=osaA?[(a0+a1)/2,v+nb*.1]:[v+na*.1,(a0+a1)/2];
        if(w[4]){const t=new Tvar();t.box(.05,V,.09,-L/2+.025,0,0,0x4c5a52,1).box(.05,V,.09,L/2-.025,0,0,0x4c5a52,1).box(L,.05,.09,0,V-.05,0,0x4c5a52,1);t.dvirka(L*.92,V-.1,-L/2+.06,.02,.03,1,1.75,0x5a665c,1,.045);vloz(t,id,st0[0],0,st0[1],{b0:0,a0:3,b1:2,a1:1}[st]);continue}
        const t=new Tvar(),ra=.05,bar=wd===2||D.druh===2?0x6b706c:0xa8a496,np=max(1,min(8,Math.round(L/(D.druh===3?.8:.68)))),ny=V>2?2:1;
        t.box(L,ra,.06,0,0,0,bar).box(L,ra,.06,0,V-ra,0,bar).box(ra,V,.06,-L/2+ra/2,0,0,bar).box(ra,V,.06,L/2-ra/2,0,0,bar);for(let i=1;i<np;i++)t.box(ra*.9,V-2*ra,.05,-L/2+L*i/np,ra,0,bar);if(ny>1)t.box(L-2*ra,ra*.9,.05,0,V*.68,0,bar);
        if(w[2]>.5)t.box(L+.1,.035,.26,0,-.035,.13,0xa39e90,4);vloz(t,id,st0[0],w[2],st0[1],r);
        for(let i=0;i<np;i++)for(let j=0;j<ny;j++){const x=R();if(x<(n<2?.62:.42))continue;const g=new Tvar(),y0=ny>1&&j?V*.7:ra,y1=ny>1&&!j?V*.67:V-ra,xa=-L/2+L*i/np+.03,xb=-L/2+L*(i+1)/np-.03;if(x>.86)g.ctyr([[xa,y0,0],[xb,y0,0],[xb,y1,0],[xa,y1,0]],[0,0,1],0xffffff,x);else{const k=y0+(y1-y0)*(.25+R()*.5),l=y0+(y1-y0)*R()*.6;g.ctyr([[xa,y0,0],[xb,y0,0],[xb,l,0],[xa,k,0]],[0,0,1],0xffffff,x)}vloz(g,id,st0[0],w[2],st0[1],r,0,[1,1,1],sklo)}}}
    const pd=PODLAHY[m.typ]??8,fl=(a,b,W,V,y,N,druh,dal)=>plocha(id,[a,y,b],[1,0,0],[0,0,1],W,V,[0,N,0],druh,sem,[],kr,dal);
    if(sch)schody(m,id,sem,posl);else{fl(c.a0,c.b0,A,B,0,1,pd);fl(c.a0,c.b0,A,B,H-.006,-1,10);for(const v of [.1,STROP-.03])plocha(id,[c.a0-.3,H+v,c.b0-.3],[1,0,0],[0,0,1],A+.6,B+.6,[0,-1,0],10,sem,[],9)}   // druhá deska nad stropem: jen aby pod strop neprosvítalo slunce
    if(!sch&&D.ucel!=='dilna'&&R()<.8){const lu=maModel('s_lustr')?R():-1;if(lu>=0)vloz(tvar('s_lustr',m.typ==='obyvak'&&lu<.45?2:['obyvak','loznice','kuchyn','hotelovy','predsin'].includes(m.typ)&&lu<.7?1:0),id,(c.a0+c.a1)/2,H,(c.b0+c.b1)/2,0,lu*6);else{const t=new Tvar();t.tyc([0,0,0],[0,-.28-R()*.2,0],.008,0x2a2826,1,4).tyc([0,-.5,0],[0,-.42,0],.05,0xb8b4a8,4,7,.02);vloz(t,id,(c.a0+c.a1)/2,H,(c.b0+c.b1)/2)}}
    yield}
  function schody(m,id,sem,posl){
    const q=m.sch||(m.sch=schodiste(m)),h=q.sir/2,fh=D.fh,kon=q.del-KROK,r={a0:[0],a1:[0]},bod=(w,t)=>q.svet(w,t),pl=(w0,w1,t0,t1,y,N,druh)=>{const [a,b]=bod(w0,t0),[e,f]=bod(w1,t1),x=min(a,e),z=min(b,f);plocha(id,[x,y,z],[1,0,0],[0,0,1],abs(e-a),abs(f-b),[0,N,0],druh,sem,[],1.4)},
      sv=(w0,w1,t,y0,y1,s)=>{const [a,b]=bod(w0,t),[e,f]=bod(w1,t),[p,o]=bod(w0,t+1),d=[(p-a)*s,0,(o-b)*s];plocha(id,[min(a,e),y0,min(b,f)],q.podelA?[0,0,1]:[1,0,0],[0,1,0],w1-w0,y1-y0,d,12,sem,[],1.4)};   // svislá plocha napříč ramenem, s = +1 čelem k podestě patra… směr t
    if(n===0)pl(0,q.sir,0,q.del,0,1,8);else{pl(0,q.sir,0,KROK,0,1,8);pl(0,q.sir,0,KROK,-.2,-1,10);sv(0,q.sir,KROK,-.2,0,1)}
    if(posl){const c=m.cis;plocha(id,[c.a0,H,c.b0],[1,0,0],[0,0,1],c.a1-c.a0,c.b1-c.b0,[0,-1,0],10,sem,[],1.4);if(n)zabr([[0,KROK,0],[h,KROK,0]]);return}
    const N=Math.round(fh/2/.165),dy=fh/2/N,dt=(kon-KROK)/N;
    for(let i=0;i<N;i++){const t=KROK+i*dt;pl(0,h-.03,t,t+dt,(i+1)*dy,1,8);sv(0,h-.03,t,i*dy,(i+1)*dy,-1);const u=kon-i*dt;pl(h+.03,q.sir,u-dt,u,fh/2+(i+1)*dy,1,8);sv(h+.03,q.sir,u,fh/2+i*dy,fh/2+(i+1)*dy,1)}
    pl(0,q.sir,kon,q.del,fh/2,1,8);pl(0,q.sir,kon,q.del,fh/2-.18,-1,10);
    // spodní strany ramen a jejich boky
    for(const [w0,w1,ya,yb] of [[0,h-.03,-.16,fh/2-.16],[h+.03,q.sir,fh-.16,fh/2-.16]]){if(n===0&&ya<0){bok(h-.03,KROK,kon,ya,yb);continue}const [a,b]=bod(w0,KROK),[e,f]=bod(w1,KROK),[g,k]=bod(w0,kon),L=hypot(kon-KROK,yb-ya),d=[(g-a)/L,(yb-ya)/L,(k-b)/L],s=[(e-a)/(w1-w0),0,(f-b)/(w1-w0)];let N=[s[1]*d[2]-s[2]*d[1],s[2]*d[0]-s[0]*d[2],s[0]*d[1]-s[1]*d[0]];if(N[1]>0)N=N.map(v=>-v);plocha(id,[a,ya,b],s,d,w1-w0,L,N,10,sem,[],1.4);bok(ya<0?h-.03:h+.03,KROK,kon,ya,yb)}
    zabr([[h,KROK,0],[h,kon,fh/2]]);zabr([[h,kon,fh/2],[h,KROK,fh]]);
    if(n===0){const [a,b]=bod(h,KROK),[e,f]=bod(q.sir,KROK),[p,o]=bod(h,KROK-1),d=[p-a,0,o-b];plocha(id,[min(a,e),0,min(b,f)],q.podelA?[0,0,1]:[1,0,0],[0,1,0],q.sir-h,fh-.17,d,0,sem,[],1.4)}
    function bok(w,t0,t1,y0,y1){const s=w<h?1:-1,t=new Tvar(),[a,b]=bod(w,t0),[e,f]=bod(w,t1),[p,o]=bod(w+s,t0),v=[p-a,0,o-b],q4=[[a,y0-.0,b],[e,y1,f],[e,y1+.26,f],[a,y0+.26,b]],cr=(q4[1][0]-a)*0;t.ctyr(q4,v,0x9a958a,3);t.ctyr([...q4].reverse(),v,0x9a958a,3);vloz(t,id,0,0,0)}
    function zabr(l){const t=new Tvar(),[[w0,t0,y0],[w1,t1,y1]]=l,L=hypot(w1-w0,t1-t0),k=max(2,Math.round(L/.24)),B=f=>{const [a,b]=bod(w0+(w1-w0)*f,t0+(t1-t0)*f);return [a,y0+(y1-y0)*f,b]},v=(p,y)=>[p[0],p[1]+y,p[2]];t.tyc(v(B(0),.95),v(B(1),.95),.026,0x6b3a24,0,6).tyc(v(B(0),.12),v(B(1),.12),.012,0x4a5652,1,4);for(let i=0;i<=k;i++){const p=B(i/k);t.tyc(v(p,0),v(p,.95),i%k?.007:.018,0x4a5652,1,4)}vloz(t,id,0,0,0)}}

  // dveřní otvory: ostění a zárubně
  for(const q of P.dvere){if(!je.has(q.i))continue;const w=q.t1-q.t0,dir=q.druh==='dira',vy=dir?.95:q.druh==='otvor'&&w>1.5?min(2.4,H-.15):DVERE,m=q.i;osteni(m,q.osa,q.t0,q.t1,q.o0,q.o1,0,vy,dir?3:11,2);const t=new Tvar(),T=q.o1-q.o0+.05,mid=(q.o0+q.o1)/2,st=(q.t0+q.t1)/2;
    if(dir){const R=nahoda(q.id*31+n+7);for(let i=0;i<14;i++){const s=i<6?-1:1,k=i%6;i<12?t.box(.12+R()*.1,.07,T*.9,s*(w/2-R()*.07),k*.155,0,[0x7a4a34,0x8a5a40,0x8f8a7c][k%3],3,(R()-.5)*.3):t.box(.24,.08,T,(i-12.5)*.5,.9-R()*.05,0,0x7a4a34,3)}vloz(tvar('sut',q.id%VARIANT),m,...(q.osa==='a'?[st,0,q.o1+.35]:[q.o1+.35,0,st]),0)}
    else if(q.druh!=='otvor'||w<1.3){const b=D.ucel==='byty'?0xa59a80:0x9a9a8c;for(const s of [-1,1])t.box(.05,vy,T,s*(w/2-.02),0,0,b).box(.09,vy+.06,.02,s*(w/2+.04),0,T/2,b).box(.09,vy+.06,.02,s*(w/2+.04),0,-T/2,b);t.box(w,.04,T,0,vy-.04,0,b).box(w+.16,.08,.02,0,vy-.01,T/2,b).box(w+.16,.08,.02,0,vy-.01,-T/2,b)}
    if(t.n)vloz(t,m,...(q.osa==='a'?[st,0,mid]:[mid,0,st]),q.osa==='a'?0:1)}
  yield;
  // nábytek a stín pod ním
  const hrube=P.kusy.length>700;let i=0;for(const k of P.kusy){if(k.typ==='batoh')continue;const v=(k.a*7.3+k.b*3.1+D.bi*3+n*5|0)%VARIANT,va=v<0?v+VARIANT:v,x=((k.a*37.1+k.b*17.7)%1+1)%1,ton=[.84+.3*x,.86+.24*x,.84+.22*((x*7)%1)];vloz(tvar(k.typ,va,hrube&&(k.typ==='zidle'||k.typ==='sut'||k.typ==='radiator')),k.m,k.a,0,k.b,k.r,k.natoc||0,ton);
    if(!k.zed&&k.typ!=='sloup'||k.typ==='radiator'||k.typ==='sut'){const K=KUSY[k.typ],w=K.w/2+.16,d=K.d/2+.16,s=stiny.v,u=-k.r*PI/2-(k.natoc||0),co=cos(u),si=sin(u);for(const [e,f] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const x=e*w,z=f*d;stiny.p.push(k.a+x*co-z*si,fy+.006,k.b+x*si+z*co);stiny.u.push(e,f,w,d)}stiny.i.push(s,s+2,s+1,s,s+3,s+2)}
    if(++i%10===0)yield}
  // drobnosti po podlaze a po zdech: jen na pohled, bez srážek
  for(const q of drobnosti(D,P,H)){const t=tvar(q.typ,q.v);vloz(t,q.m,q.a,q.y,q.b,q.r||0,q.natoc||0,q.ton);if(!q.y&&q.typ!=='d_papiry'&&q.typ!=='d_mech'){const s=stiny.v,co=cos(-(q.natoc||0)),si=sin(-(q.natoc||0)),w=t.pul[0]+.1,d=t.pul[1]+.1;for(const [e,f] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const x=e*w,z=f*d;stiny.p.push(q.a+x*co-z*si,fy+.006,q.b+x*si+z*co);stiny.u.push(e,f,w,d)}stiny.i.push(s,s+2,s+1,s,s+3,s+2)}
    if(++i%14===0)yield}
  // křídla dveří jde kdykoli přestavět (otevírání)
  const dvere=()=>{const s=new Sit();for(const q of P.dvere){if(!je.has(q.i)||!['dokoran','zavrene','zatlucene','zabedneno'].includes(q.stav))continue;const w=q.t1-q.t0-.1,st=(q.t0+q.t1)/2,mid=(q.o0+q.o1)/2,b=D.ucel==='byty'?(q.w>=9||q.w<3?0x6b4a30:0xaaa28c):0x9fa596,t=new Tvar(),uh=q.uhel??(q.stav==='dokoran'?1.35+(q.id*37%10)*.06:0),li=new Tvar();
      li.box(w,2,.04,w/2,.02,0,b).box(w-.24,.7,.05,w/2,.2,0,tmavsi(b)).box(w-.24,.75,.05,w/2,1.08,0,b).box(.1,.02,.09,w-.09,1,0,0x8f9490,1).box(.03,.09,.055,w-.06,.96,0,0x8f9490,1);
      const mi=q.osa==='a'?q.i===undefined?q.i:q.i:q.i;const s1=q.pant*(q.osa==='a'?1:1),r0=q.osa==='a'?0:1;   // pant na t0 (1) nebo t1 (−1)
      const pa=q.osa==='a'?[st-s1*w/2,mid]:[mid,st-s1*w/2],zak=q.osa==='a'?(s1>0?0:PI):(s1>0?PI/2:-PI/2),sm=zak+uh*q.strana*(s1)*(q.osa==='a'?1:-1);
      if(q.stav==='zabedneno')for(let k=0;k<6;k++)t.box(1.3,.15,.032,0,.34+(k>>1)*.62+(k%2)*.05,(k%2?1:-1)*(q.o1-q.o0+.07)/2,[0xa08658,0x8a7048,0x9a8058][k%3],0,0,0,(q.id*13+k*7)%10*.026-.12);
      if(q.stav==='zatlucene'){for(let k=0;k<4;k++)t.box(1.25,.14,.03,0,.68+k*.36,(k%2?1:-1)*(q.o1-q.o0+.06)/2,[0x8a7048,0x9a8058,0x7a6240,0x8f7650][k],0,0,0,(q.id*13+k*7)%10*.03-.14)}
      const room=q.strana>0===(q.osa==='a'?D.mist[q.j].b0>D.mist[q.i].b0:D.mist[q.j].a0>D.mist[q.i].a0)?q.j:q.i,ko=s===s?s:null;vlozDo(s,li,room,pa[0],pa[1],sm);if(t.n)vlozDo(s,t,q.i,q.osa==='a'?st:mid,q.osa==='a'?mid:st,q.osa==='a'?0:PI/2)}return s};
  const vlozDo=(s,t,m,a,b,u)=>vloz(t,m,a,0,b,0,-u,[1,1,1],s);
  return {zdi,kusy,sklo,stiny,dvere}}
