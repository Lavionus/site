// Pripjať (Opus 5.6) – zpracování obrazu: světlo v prachu (krokování paprsku přes stínovou mapu slunce),
// zastínění koutů z hloubky (poloviční rozlišení), časové vyhlazení s dopočtem rozlišení, opar podle směru ke slunci, místní kontrast a doostření, záře, přizpůsobení oka a převod do barev obrazovky.
import * as T from '../../lib/three-0.160/three.module.min.js';
const VS='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const HL='precision highp float;varying vec2 u;\n';
const NAH='float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}\n';
export function vytvorPost(r, K){
  const sc=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2));
  const q=new T.Mesh(g);q.frustumCulled=false;sc.add(q);
  const mat=(f,uni,o={})=>new T.ShaderMaterial({vertexShader:VS,fragmentShader:HL+f,uniforms:uni,depthTest:false,depthWrite:false,toneMapped:false,...o});
  const rt=(w,h,o={})=>new T.WebGLRenderTarget(Math.max(1,w|0),Math.max(1,h|0),{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,...o});
  const U=k=>Object.fromEntries(Object.entries(k).map(([a,b])=>[a,{value:b}]));
  let hlavni,sloz,slozP,hist=[],vol,vol2,ao,ao2,mip=[],lum,oko=[rt(1,1),rt(1,1)],W=0,H=0,MW=0,MH=0,faze=0;const slP=new T.Vector3,J=new T.Vector2,JP=new T.Vector2,vpMin=new T.Matrix4,vp=new T.Matrix4,ipk=new T.Matrix4,ipkI=new T.Matrix4;
  const mVol=mat(NAH+`#include <packing>
    uniform sampler2D hloubka,stin,sum1;uniform mat4 inv,ms;uniform vec3 oko,sl,sj,fp,fd,fj,amb;uniform float cas,snimek;uniform vec4 dm,dr,uMrak;uniform vec3 sp;uniform float pom;
    void main(){float z=texture2D(hloubka,u).r;vec4 p=inv*vec4(u*2.-1.,z*2.-1.,1.);p.xyz/=p.w;vec3 d=p.xyz-oko;float L=length(d);d/=L;float M=min(L,34.),j=ign(gl_FragCoord.xy+snimek*5.588),k=M/float(KROKU);
      float c=dot(d,sl),fa=.055+.62*pow(max(0.,c*.5+.5),7.);vec3 s=vec3(0.);vec2 mq=(oko.xz+d.xz*M*.5-uMrak.zw*oko.y+uMrak.xy)*.0011;float mr=mix(1.,.26,smoothstep(.50,.62,textureLod(sum1,mq,0.).g*.8+textureLod(sum1,mq*3.7+.3,0.).g*.2));
      for(int i=0;i<KROKU;i++){float t=(float(i)+j)*k;vec3 q=oko+d*t;
        float uvn=step(-8.3,q.x)*step(q.x,20.3)*step(abs(q.z),12.3);
        vec2 lo=vec2(dot(q.xz-dm.xy,dm.zw),dot(q.xz-dm.xy,vec2(-dm.w,dm.z)));float dum=step(dr.x,lo.x)*step(lo.x,dr.y)*step(dr.z,lo.y)*step(lo.y,dr.w);
        float n=.95;if(max(uvn,dum)>0.)n=textureLod(sum1,q.xz*.07+vec2(q.y*.11+cas*.004,cas*.003),0.).g*textureLod(sum1,q.zy*.05-vec2(cas*.005,0.),0.).g*3.6;
        vec4 e=ms*vec4(q,1.);vec3 h=e.xyz/e.w;float v=1.;if(h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.)v=step(h.z-.0006,unpackRGBAToDepth(textureLod(stin,h.xy,0.)));
        s+=sj*mr*v*fa*n*mix(.17,1.,max(uvn,dum*.13));
        vec3 w=q-fp;float l=length(w);w/=l;float a=dot(w,fd);s+=fj*smoothstep(.905,.985,a)*(.2+n)*.0028/(.35+l*l);
        s+=amb*uvn*.05*n;}
      s*=k*.0066;
      if(sp.z>0.){vec2 g=(sp.xy-u)*vec2(pom,1.);float l=length(g),f=exp(-l*l*5.5)+.35*exp(-l*1.9);if(f>.02){   // paprsky: kolik oblohy je vidět cestou ke slunci
        vec2 q=(sp.xy-u)*min(1.,.62/max(l,1e-3))/10.;float o=0.;for(int i=0;i<10;i++){vec2 e=u+q*(float(i)+j);if(all(greaterThan(e,vec2(0.)))&&all(lessThan(e,vec2(1.))))o+=step(.9999999,textureLod(hloubka,e,0.).r)*(1.-float(i)*.05);else o+=.5;}
        s+=sj*mr*sp.z*f*o*.0052;}}
      gl_FragColor=vec4(s,min(L,200.));}`,U({hloubka:null,stin:null,sum1:null,inv:new T.Matrix4,ms:new T.Matrix4,oko:new T.Vector3,sl:new T.Vector3,sj:new T.Color,fp:new T.Vector3,fd:new T.Vector3,fj:new T.Color,amb:new T.Color,cas:0,snimek:0,sp:new T.Vector3,pom:1,dm:new T.Vector4(0,0,1,0),dr:new T.Vector4(1,0,1,0),uMrak:new T.Vector4}),{defines:{KROKU:K.kroku}});
  const mRoz=mat(`uniform sampler2D t;uniform vec2 s;void main(){vec4 c=texture2D(t,u);vec3 a=c.rgb;float w=1.;
      for(int i=-4;i<=4;i++){if(i==0)continue;vec4 e=texture2D(t,u+s*float(i));float g=exp(-float(i*i)*.09)*exp(-abs(e.a-c.a)*2.5/(1.+c.a*.12));a+=e.rgb*g;w+=g;}gl_FragColor=vec4(a/w,c.a);}`,U({t:null,s:new T.Vector2}));
  // kouty: kolik okolí bodu leží před jeho plochou (poloměr v metrech roste se vzdáleností)
  const mAo=K.ao?mat(NAH+`uniform sampler2D hloubka;uniform mat4 ip;uniform vec2 px,mer;uniform float snimek;
    vec3 bod(vec2 q){float z=texture2D(hloubka,q).r;vec4 p=ip*vec4(q*2.-1.,z*2.-1.,1.);return p.xyz/p.w;}
    void main(){float z=texture2D(hloubka,u).r;if(z>=1.){gl_FragColor=vec4(1.,9999.,0.,1.);return;}
      vec3 P=bod(u),a=bod(u+vec2(px.x,0.))-P,b=P-bod(u-vec2(px.x,0.)),c=bod(u+vec2(0.,px.y))-P,d=P-bod(u-vec2(0.,px.y));
      vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));float D=-P.z;P+=N*D*.0012;
      float s=0.,f=ign(gl_FragCoord.xy+snimek*5.588)*6.2831853;
      for(int k=0;k<2;k++){float R=k==0?clamp(D*.05,.16,1.2):clamp(D*.16,.75,5.);vec2 r=min(mer*R/D,vec2(.22));float q=0.;
        for(int i=0;i<AO_N;i++){float l=(float(i)+.6)/float(AO_N),t=float(i)*2.39996+f+float(k)*1.7;vec3 v=bod(u+vec2(cos(t),sin(t))*r*l)-P;float vv=dot(v,v),vn=dot(v,N);
          q+=max(0.,vn-.03*D*.05-.012)/(vv+.02*R*R+1e-4)*sqrt(vv)*max(0.,1.-vv/(R*R*1.3));}
        s+=q/float(AO_N)*(k==0?1.45:1.25);}
      gl_FragColor=vec4(clamp(1.-s,0.,1.),D,0.,1.);}`,U({hloubka:null,ip:new T.Matrix4,px:new T.Vector2,mer:new T.Vector2,snimek:0}),{defines:{AO_N:K.ao}}):null;
  const mAoR=K.ao?mat(`uniform sampler2D t;uniform vec2 s;void main(){vec2 c=texture2D(t,u).rg;float a=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 e=texture2D(t,u+s*float(i)).rg;float g=exp(-float(i*i)*.12)*step(abs(e.g-c.g),.03*c.g+.02);a+=e.r*g;w+=g;}gl_FragColor=vec4(a/w,c.g,0.,1.);}`,U({t:null,s:new T.Vector2})):null;
  const mDolu=mat(`uniform sampler2D t;uniform vec2 s;uniform float p;vec3 k(vec2 o){vec3 c=texture2D(t,u+o*s).rgb;if(p>0.){float a=c.x-c.z;c=max(vec3(a+c.y,c.x+c.z,a-c.y),vec3(0.));c/=max(.016,1.-max(c.r,max(c.g,c.b)));}c=min(c,vec3(60.));if(p>0.)c/=1.+max(c.r,max(c.g,c.b))*p;return c;}
      void main(){gl_FragColor=vec4(k(vec2(0.))*.25+(k(vec2(-1.,-1.))+k(vec2(1.,-1.))+k(vec2(-1.,1.))+k(vec2(1.,1.)))*.125+(k(vec2(-2.,0.))+k(vec2(2.,0.))+k(vec2(0.,2.))+k(vec2(0.,-2.)))*.0625,1.);}`,U({t:null,s:new T.Vector2,p:0}));
  const mNahoru=mat(`uniform sampler2D t;uniform vec2 s;void main(){vec3 c=texture2D(t,u).rgb*4.;for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2)c+=texture2D(t,u+vec2(x,y)*s).rgb*2.+(texture2D(t,u+vec2(x,0)*s).rgb+texture2D(t,u+vec2(0,y)*s).rgb);gl_FragColor=vec4(c/16.*.82,1.);}`,U({t:null,s:new T.Vector2}),{blending:T.AdditiveBlending,transparent:true});
  const mLum=mat(`uniform sampler2D t;void main(){vec3 c=texture2D(t,u).rgb;vec2 q=u-.5;float w=(.16+exp(-dot(q,q)*9.))*mix(1.,.22,smoothstep(.46,.80,u.y));   // obloha v horní části jas ovlivňuje málo
      gl_FragColor=vec4(log(max(1e-5,dot(c,vec3(.25,.6,.15))))*w,w,0.,1.);}`,U({t:null}));
  const mOko=mat(`uniform sampler2D t,s;uniform float k;void main(){vec2 l=textureLod(t,vec2(.5),9.).rg;float a=l.x/l.y,b=texture2D(s,vec2(.5)).r;if(!(b>-30.&&b<30.))b=a;gl_FragColor=vec4(mix(b,a,k),0.,0.,1.);}`,U({t:null,s:null,k:1}));
  // složení v malém rozlišení: zastínění koutů, opar, světlo v prachu
  const mSloz=mat(`uniform sampler2D t,v,o,h,ka;uniform vec2 px;uniform float mn,mx;uniform vec3 mlha,oko,sl,sj;uniform mat4 inv,ip;uniform float hust;uniform vec4 dm,dr;
      void main(){vec4 c4=texture2D(t,u);vec3 c=c4.rgb;vec4 vv=texture2D(v,u);
        float z=texture2D(h,u).r;vec4 p=inv*vec4(u*2.-1.,z*2.-1.,1.);p.xyz/=p.w;vec3 dv=p.xyz-oko;float D=length(dv);dv/=D;
        #ifdef KOUTY
        if(z<1.){vec2 vk=1./px*.5,q0=u*vk-.5,f=fract(q0);vec2 bz=(floor(q0)+.5)/vk;float a=0.,w=1e-4;vec4 cp=ip*vec4(0.,0.,z*2.-1.,1.);float dz=-cp.z/cp.w;
          for(int i=0;i<4;i++){vec2 o2=vec2(i%2,i/2);vec2 e=texture2D(ka,bz+o2/vk).rg;vec2 g2=mix(1.-f,f,o2);float g=(g2.x*g2.y+.01)*(1./(.02+abs(e.g-dz)/dz*12.));a+=e.r*g;w+=g;}
          a/=w;float j=dot(c,vec3(.25,.65,.1))*exp(-clamp(texture2D(o,vec2(.5)).r,mn,mx));a=mix(a,1.,clamp(j*.22-.12,0.,.62));   // plocha v přímém slunci kouty skoro nemá
          a=mix(a,1.,smoothstep(60.,320.,D));vec3 al=clamp(c/(.35+c),0.,.6);c*=mix(vec3(a),vec3(1.),al*(1.-a)*.6);}
        #endif
        if(z<1.){bool ven=p.x<-8.45||p.x>20.4||abs(p.z)>12.45||p.y>8.4;if(ven){ // opar: u země hustší, proti slunci teplý a jasný, od slunce modravý
          float vy=clamp((p.y+oko.y)*.5,0.,60.),hu=exp(-vy*.030),cs=max(0.,dot(dv,sl));vec3 mb=mlha*mix(vec3(.72,.92,1.22),vec3(1.05,1.,.93),pow(.5+.5*dot(dv,sl),1.5))+sj*(.030*cs*cs+.10*pow(cs,14.));
          float za=min(.90,(1.-exp(-max(0.,D-22.)*.00135*hu))+.22*(1.-exp(-D*.0007)));
          if(hust>0.){vec2 lo=vec2(dot(p.xz-dm.xy,dm.zw),dot(p.xz-dm.xy,vec2(-dm.w,dm.z)));bool vd=lo.x>dr.x&&lo.x<dr.y&&lo.y>dr.z&&lo.y<dr.w;if(!vd)za=1.-(1.-za)*exp(-max(0.,D-3.)*.036*hust*exp(-vy*.010));}   // mlha a dešťová clona; v domě, kde hráč je, není
          c=mix(c,mb,za);}}
        // značky z materiálů (latka, znak): pohyblivé postavy mají zápornou vzdálenost, ruka hráče vzdálenost .02; vyhlazení je drží jen chvilku
        bool ruk=c4.a>.4&&c4.a<.6;float zn=c4.a>.2&&c4.a<.3?-1.:1.;
        c+=vv.rgb;c/=1.+max(c.r,max(c.g,c.b));gl_FragColor=vec4(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)),ruk?.02:min(-(ip*vec4(u*2.-1.,z*2.-1.,1.)).z/(ip*vec4(u*2.-1.,z*2.-1.,1.)).w,60000.)*zn);}`,
      U({t:null,v:null,o:null,h:null,px:new T.Vector2,mn:-9,mx:3,mlha:new T.Color,oko:new T.Vector3,inv:new T.Matrix4,ip:new T.Matrix4,ka:null,sl:new T.Vector3,sj:new T.Color,hust:0}),{defines:{...(K.ao?{KOUTY:1}:{})}});
  // časové vyhlazení s dopočtem rozlišení: každý snímek je posunutý o zlomek pixelu a detail se skládá z několika po sobě.
  // Minulost se hledá podle hloubky a pohybu kamery a ořezává se rozsahem barev v okolí, ať za věcmi nezůstávají stopy.
  // Výsledek je ve stlačených barvách (kr), v alfě je nasbíraná váha.
  // Výsledek i vstup jsou ve stlačených barvách (kr) rozdělených na jas a dvě složky barvy (yc); vstup má v alfě vzdálenost v metrech, výsledek nasbíranou váhu.
  const mCas=mat(`uniform sampler2D t,s,tp;uniform vec2 m,M,J,JP,pj;uniform mat4 zm;uniform float nuluj;
      vec4 kubicky(vec2 p){vec2 q=p*M,c=floor(q-.5)+.5,f=q-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,a=(c-1.)/M,b=(c+w2/w)/M,d=(c+2.)/M;
        vec4 k=vec4(w.x*w0.y,w0.x*w.y,w3.x*w.y,w.x*w3.y);float g=w.x*w.y;
        return (textureLod(s,vec2(b.x,a.y),0.)*k.x+textureLod(s,vec2(a.x,b.y),0.)*k.y+textureLod(s,b,0.)*g+textureLod(s,vec2(d.x,b.y),0.)*k.z+textureLod(s,vec2(b.x,d.y),0.)*k.w)/(g+k.x+k.y+k.z+k.w);}
      void main(){vec2 pl=(u+J)*m;ivec2 c0=ivec2(floor(pl)),mz=ivec2(m)-1;vec2 fr=pl-(vec2(c0)+.5);
        vec3 a=vec3(0.),m1=a,m2=a,mi=vec3(9.),ma=vec3(-9.);float w=0.,z=1e5;bool zi=false;ivec2 qz=c0;
        
        #ifdef KRIZ
        for(int i=0;i<5;i++){int x=i==1?-1:i==2?1:0,y=i==3?-1:i==4?1:0;
        #else
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        #endif
        ivec2 q=clamp(c0+ivec2(x,y),ivec2(0),mz);vec4 C=texelFetch(t,q,0);vec3 c=C.rgb;vec2 d=vec2(x,y)-fr;float g=exp2(-3.75*dot(d,d));a+=c*g;w+=g;m1+=c;m2+=c*c;mi=min(mi,c);ma=max(ma,c);if(abs(C.a)<z){z=abs(C.a);qz=q;zi=C.a<0.;}}
        a/=w;m1/=NV;vec3 sg=sqrt(max(vec3(0.),m2/NV-m1*m1));
        vec2 uz=(vec2(qz)+.5)/m-J;vec4 e=zm*vec4((uz*2.-1.)*pj*z,-z,1.);bool ruk=z<.05;vec2 k=ruk?u:u+e.xy/e.w*.5+.5-uz;
        vec2 dv=fr*M/m;float ja=exp2(-1.9*dot(dv,dv))+.04,W=0.;vec3 v=a;
        if(nuluj<.5&&k.x>0.&&k.x<1.&&k.y>0.&&k.y<1.){vec4 s0=kubicky(k);float poh=length((k-u)*M);
          // co bylo minule zakryté bližší věcí (zárubeň, zbraň v ruce), nemá historii: porovná se vzdálenost v minulém snímku
          float zp=0.;{vec2 kp=(k+JP)*m-.5;ivec2 kc=ivec2(floor(kp));for(int i=0;i<4;i++)zp=max(zp,abs(texelFetch(tp,clamp(kc+ivec2(i%2,i/2),ivec2(0),mz),0).a));zp=ruk?step(zp,.05):smoothstep(.10,.04,(e.w-zp)/e.w);}
          vec3 ro=sg*(zi||ruk?.9:mix(1.6,.9,clamp(poh*.25,0.,1.)))+min(.0015,.02*m1.x+.0001),di=s0.rgb-m1,q=abs(di/ro),hi=s0.rgb;float n=max(q.x,max(q.y,q.z));if(n>1.)hi=m1+di/n;float to=min(.004,.04*m1.x+.0001);hi=clamp(hi,mi-to,ma+to);   // odchylka podle jasu: pevná by v tmavé místnosti pustila i cizí obraz
          W=clamp(s0.a,0.,zi?1.4:ruk?3.:mix(9.,2.6,clamp(poh*.05,0.,1.)))*zp*mix(1.,.45,smoothstep(1.2,4.,n));v=mix(hi,a,ja/(ja+W));}
        gl_FragColor=vec4(v,W+ja);}`,U({t:null,s:null,tp:null,JP:new T.Vector2,m:new T.Vector2,M:new T.Vector2,J:new T.Vector2,pj:new T.Vector2,zm:new T.Matrix4,nuluj:1}),{defines:K.kriz?{KRIZ:1,NV:'5.'}:{NV:'9.'}});
  // barvy: křivka a dobarvení jsou předpočítané v tabulce 40³ (vstup je logaritmus světla), za běhu zbývá doostření, záře a místní kontrast
  const TN=40,LO=-11.5,HI=5.5,tab=(()=>{const D=new Uint8Array(TN**3*4),mu3=(m,c)=>[0,1,2].map(i=>m[i]*c[0]+m[i+3]*c[1]+m[i+6]*c[2]),lum3=c=>.2126*c[0]+.7152*c[1]+.0722*c[2],hl=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
    const A=[.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859],S=[.627403896,.069097289,.016391439,.329283039,.919540395,.088013308,.043313065,.011362316,.895595253],
      I=[1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405],Z=[1.6604910,-.1245505,-.0181508,-.5876411,1.1328999,-.1005789,-.0728499,-.0083494,1.1187297];
    let i=0;for(let b=0;b<TN;b++)for(let g=0;g<TN;g++)for(let r0=0;r0<TN;r0++){let c=[r0,g,b].map(v=>v?2**(LO+(HI-LO)*v/(TN-1)):0);
      const L=.2*c[0]+.7*c[1]+.1*c[2],w=hl(-.02,.09,L)*.35+.65;c=[.82,.95,1.25].map((k,q)=>L*k*(1-w)+c[q]*w);                     // ve tmě oko ztrácí barvy
      c=mu3(A,mu3(S,c)).map(v=>{const x=Math.min(1,Math.max(0,(Math.log2(Math.max(v,1e-10))+12.47393)/16.5)),q=x*x,p=q*q;return Math.max(0,15.5*p*q-40.14*p*x+31.96*p-6.868*q*x+.4298*q+.1191*x-.00232)});
      const l=lum3(c);c=c.map(v=>v**1.49);c=c.map(v=>l+(v-l)*1.20);{const t=hl(.08,.62,l),k=[[.965,1.025],[1,1],[1.055,.965]];c=c.map((v,q)=>v*(k[q][0]*(1-t)+k[q][1]*t))}
      c=mu3(Z,mu3(I,c).map(v=>Math.max(0,v)**2.2)).map((v,q)=>v*[1.025,.985,1.01][q]);for(const v of c)D[i++]=Math.round(255*Math.min(1,Math.max(0,v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)));D[i++]=255}
    const t=new T.Data3DTexture(D,TN,TN,TN);t.format=T.RGBAFormat;t.type=T.UnsignedByteType;t.minFilter=t.magFilter=T.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;return t})();
  for(const j of ['dm','dr'])mSloz.uniforms[j]=mVol.uniforms[j];
  // déšť: tři válce kapek kolem oka. Kreslí se až po časovém vyhlazení, které by čáry rozmazalo; zakryje ho všechno, co je blíž než jeho vrstva, a uvnitř domů neprší.
  const DEST=`uniform sampler2D vz,bl;uniform vec2 des;uniform vec3 desB,oko,sm,fd,fj;uniform mat4 invK;uniform vec4 dm,dr;uniform float uhPx;
      float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void prsi(inout vec3 c,vec2 u,float ex){vec4 p4=invK*vec4(u*2.-1.,.5,1.);vec3 d=normalize(p4.xyz/p4.w-oko);float hz=max(length(d.xz),.12),z=abs(texture2D(vz,u).a),co=dot(d,sm),a=atan(d.x,d.z)/6.2831853+.5,S=0.,B=0.,bk=smoothstep(.90,.985,dot(d,fd));
        for(int i=0;i<3;i++){float f=float(i),r=i==0?1.6:i==1?4.:9.5,l=r/hz;if(l*co>z)continue;vec3 w=oko+d*l;if(w.x>-8.3&&w.x<20.3&&abs(w.z)<12.3&&w.y<9.||w.y<-.86+texture2D(bl,w.xz/96.).g*12.75)continue;   // střecha z bloků (Přežití)
          vec2 lo=vec2(dot(w.xz-dm.xy,dm.zw),dot(w.xz-dm.xy,vec2(-dm.w,dm.z)));if(lo.x>dr.x&&lo.x<dr.y&&lo.y>dr.z&&lo.y<dr.w)continue;
          float bu=.05+.035*f,n=floor(6.2831853*r/bu),q=a*n+w.y*.07/bu,id=floor(q),h=hs(vec2(id,f*7.+1.)),de=1.1+.7*h,y=(w.y+des.y*(8.+2.5*h))/de+h*19.,h2=hs(vec2(id+f*131.,floor(y)));if(h2>des.x*.62)continue;
          float hw=max(.0016+.0006*f,uhPx*l*.75),x=abs(fract(q)-.5-(hs(vec2(id,floor(y)+.5))-.5)*.7)*bu,fy=fract(y),s=smoothstep(hw,hw*.25,x)*smoothstep(0.,.05,fy)*smoothstep(.34,.12,fy)*(.0016+.0006*f)/hw;S+=s*(1.-.12*f);B+=s*bk/(1.+l*l*.10);}
        c=mix(c,desB*.62+c*.35,min(.55,S*.62))+fj*min(1.,B)*.012;}
      `;
  const mKonec=mat(NAH+DEST+`uniform sampler2D t,b;uniform mediump sampler3D tab;uniform vec2 px;uniform float cas,zare;varying float ex;
      vec3 cy(vec3 c){float a=c.x-c.z;return vec3(a+c.y,c.x+c.z,a-c.y);}
      void main(){vec3 s=texture2D(t,u).rgb;
        {vec3 a=texture2D(t,u+vec2(px.x,0.)).rgb,b1=texture2D(t,u-vec2(px.x,0.)).rgb,d=texture2D(t,u+vec2(0.,px.y)).rgb,e1=texture2D(t,u-vec2(0.,px.y)).rgb;vec4 q=vec4(a.x,b1.x,d.x,e1.x);
          float mi=min(s.x,min(min(q.x,q.y),min(q.z,q.w))),ma=max(s.x,max(max(q.x,q.y),max(q.z,q.w))),y=clamp(s.x+(s.x-dot(q,vec4(.25)))*OSTRE,mi*.88,min(ma*1.06,.995));s*=y/max(s.x,1e-4);}
        vec3 c=max(cy(s),vec3(0.)),bl=texture2D(b,u).rgb;c/=max(.004,1.-max(c.r,max(c.g,c.b)));c=mix(c,bl,zare);if(des.x>.01)prsi(c,u,ex);
        float l0=dot(c,vec3(.25,.65,.1))+1e-5,l1=dot(bl,vec3(.25,.65,.1))*.26+1e-5;c*=clamp(pow(l0/l1,.16),.72,1.30);   // místní kontrast proti rozmazanému okolí
        vec2 q=u-.5;c*=ex*(1.-.56*dot(q,q));
        c=texture(tab,clamp((log2(max(c,vec3(1e-6)))-(LO))/(HI-(LO)),0.,1.)*((TN-1.)/TN)+.5/TN).rgb;
        float g=ign(gl_FragCoord.xy+fract(cas)*61.)-.5,l=dot(c,vec3(.2,.7,.1));c+=g*(.014+.016*(1.-l*l));gl_FragColor=vec4(c,1.);}`.replace(/\bTN\b/g,TN.toFixed(1)).replace(/\bLO\b/g,LO.toFixed(2)).replace(/\bHI\b/g,HI.toFixed(2)),
      U({t:null,b:null,o:null,tab,vz:null,bl:null,des:new T.Vector2,desB:new T.Color,sm:new T.Vector3,invK:new T.Matrix4,uhPx:.001,px:new T.Vector2,cas:0,ev:1,mn:-9,mx:3,zare:.036}),{vertexShader:'varying vec2 u;varying float ex;uniform sampler2D o;uniform float ev,mn,mx;void main(){u=uv;ex=exp(-clamp(texture2D(o,vec2(.5)).r,mn,mx))*.172*ev;gl_Position=vec4(position.xy,0.,1.);}',defines:{OSTRE:K.ostre.toFixed(2)}});
  for(const j of ['dm','dr','fd','fj','oko'])mKonec.uniforms[j]=mVol.uniforms[j];
  const kresli=(m,cil)=>{q.material=m;r.setRenderTarget(cil);r.render(sc,cam)};
  let prvni=true, n=0, nuluj=true;
  const halton=(i,b)=>{let f=1,v=0;while(i>0){f/=b;v+=f*(i%b);i=i/b|0}return v};
  return {
    get cil(){return hlavni}, konec:mKonec.uniforms, opar:mSloz.uniforms, svetlo:mVol.uniforms,
    materialy:[mVol,mRoz,mDolu,mNahoru,mLum,mOko,mSloz,mCas,mKonec,mAo,mAoR].filter(Boolean), scena:sc, kamera:cam, ctverec:q,
    // w × h = v jakém rozlišení se kreslí scéna, mw × mh = rozlišení obrazu
    rozmer(w,h,mw=w,mh=h){
      if(w!==W||h!==H){W=w;H=h;for(const x of [hlavni,sloz,slozP,vol,vol2,ao,ao2])x&&(x.depthTexture?.dispose(),x.dispose());
        hlavni=rt(w,h,{depthBuffer:true,minFilter:T.NearestFilter,magFilter:T.NearestFilter});hlavni.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);sloz=rt(w,h,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});slozP=rt(w,h,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});nuluj=true;
        const d=K.volDel;vol=rt(w/d,h/d);vol2=rt(w/d,h/d);if(K.ao){const o={type:T.HalfFloatType,format:T.RGFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter};ao=rt(w/2,h/2,o);ao2=rt(w/2,h/2,o)}mSloz.uniforms.px.value.set(1/w,1/h);mCas.uniforms.m.value.set(w,h)}
      if(mw!==MW||mh!==MH){MW=mw;MH=mh;for(const x of [...hist,lum,...mip])x?.dispose();hist=[rt(mw,mh),rt(mw,mh)];nuluj=true;mKonec.uniforms.px.value.set(1/mw,1/mh);mCas.uniforms.M.value.set(mw,mh);
        mip=[];let a=mw,b=mh;for(let i=0;i<6;i++){a/=2;b/=2;if(Math.min(a,b)<4)break;mip.push(rt(a,b))}lum=rt(64,64,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})}
    },
    hned(){prvni=nuluj=true},
    // posune promítání o zlomek pixelu; po vykreslení scény a proved() vrátí uvolni()
    posun(kam){const N=Math.min(48,Math.max(8,Math.round(8*(MW*MH)/(W*H))));faze=(faze+1)%N;J.set(halton(faze+1,2)-.5,halton(faze+1,3)-.5);J.x/=W;J.y/=H;ipk.copy(kam.projectionMatrix);const e=kam.projectionMatrix.elements;e[8]-=2*J.x;e[9]-=2*J.y;kam.projectionMatrixInverse.copy(kam.projectionMatrix).invert()},
    uvolni(kam){kam.projectionMatrix.copy(ipk);kam.projectionMatrixInverse.copy(ipk).invert()},
    proved(kam,cas,dt,cil=null){
      n=(n+1)%64;const inv=mVol.uniforms.inv.value.multiplyMatrices(kam.matrixWorld,kam.projectionMatrixInverse);
      Object.assign(mVol.uniforms.hloubka,{value:hlavni.depthTexture});mVol.uniforms.oko.value.copy(kam.position);{const sm=mVol.uniforms.sl.value,p=slP.copy(sm).multiplyScalar(4000).add(kam.position).applyMatrix4(kam.matrixWorldInverse),vp=p.z<0;if(vp)p.applyMatrix4(kam.projectionMatrix);const X=p.x*.5+.5,Y=p.y*.5+.5,kr=Math.max(0,1-Math.max(0,Math.abs(X-.5)-.5,Math.abs(Y-.5)-.5)/.45);mVol.uniforms.sp.value.set(X,Y,vp&&sm.y>-.02?kr:0);mVol.uniforms.pom.value=W/H}mVol.uniforms.cas.value=cas;mVol.uniforms.snimek.value=n;kresli(mVol,vol);
      mRoz.uniforms.t.value=vol.texture;mRoz.uniforms.s.value.set(1/vol.width,0);kresli(mRoz,vol2);mRoz.uniforms.t.value=vol2.texture;mRoz.uniforms.s.value.set(0,1/vol.height);kresli(mRoz,vol);
      const l=mSloz.uniforms;
      if(K.ao){const a=mAo.uniforms,b=mAoR.uniforms;a.hloubka.value=hlavni.depthTexture;a.snimek.value=n;a.ip.value.copy(kam.projectionMatrixInverse);a.px.value.set(1/ao.width,1/ao.height);a.mer.value.set(kam.projectionMatrix.elements[0]*.5,kam.projectionMatrix.elements[5]*.5);kresli(mAo,ao);
        b.t.value=ao.texture;b.s.value.set(1/ao.width,0);kresli(mAoR,ao2);b.t.value=ao2.texture;b.s.value.set(0,1/ao.height);kresli(mAoR,ao);l.ka.value=ao.texture;}
      const k=mKonec.uniforms;l.t.value=hlavni.texture;l.v.value=vol.texture;l.o.value=oko[0].texture;l.h.value=hlavni.depthTexture;l.mn.value=k.mn.value;l.mx.value=k.mx.value;l.inv.value.copy(inv);l.ip.value.copy(kam.projectionMatrixInverse);l.oko.value.copy(kam.position);kresli(mSloz,sloz);
      vp.multiplyMatrices(ipk,kam.matrixWorldInverse);const c=mCas.uniforms;c.t.value=sloz.texture;c.s.value=hist[0].texture;c.J.value.copy(J);c.pj.value.set(1/ipk.elements[0],1/ipk.elements[5]);c.zm.value.multiplyMatrices(vpMin,kam.matrixWorld);c.nuluj.value=nuluj?1:0;nuluj=false;c.tp.value=slozP.texture;c.JP.value.copy(JP);kresli(mCas,hist[1]);hist.reverse();vpMin.copy(vp);JP.copy(J);[sloz,slozP]=[slozP,sloz];
      let z=hist[0];mip.forEach((m,i)=>{mDolu.uniforms.t.value=z.texture;mDolu.uniforms.s.value.set(1/z.width,1/z.height);mDolu.uniforms.p.value=i?0:.02;kresli(mDolu,m);z=m});
      mLum.uniforms.t.value=mip[Math.min(2,mip.length-1)].texture;kresli(mLum,lum);
      mOko.uniforms.t.value=lum.texture;mOko.uniforms.s.value=oko[0].texture;mOko.uniforms.k.value=prvni?1:1-Math.exp(-dt*2.2);kresli(mOko,oko[1]);oko.reverse();prvni=false;
      const ac=r.autoClear;r.autoClear=false;for(let i=mip.length-1;i>0;i--){mNahoru.uniforms.t.value=mip[i].texture;mNahoru.uniforms.s.value.set(1/mip[i].width,1/mip[i].height);kresli(mNahoru,mip[i-1])}r.autoClear=ac;
      k.vz.value=slozP.texture;if(k.des.value.x>.01){k.invK.value.multiplyMatrices(kam.matrixWorld,ipkI.copy(ipk).invert());k.sm.value.set(0,0,-1).transformDirection(kam.matrixWorld);k.uhPx.value=2/ipk.elements[5]/MH}
      k.t.value=hist[0].texture;k.b.value=mip[0].texture;k.o.value=oko[0].texture;k.cas.value=cas;kresli(mKonec,cil);r.setRenderTarget(null);
    }
  };
}
