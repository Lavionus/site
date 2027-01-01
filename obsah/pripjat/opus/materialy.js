// Pripjať (Opus 5.6) – materiály. Povrchy se počítají v shaderu ze souřadnic světa (v metrech) a dvou šumových
// textur, takže se vzor nikde neopakuje. Odražené světlo je zapečené (tools/pripjat/scena.py), přímé slunce
// a baterka se počítají živě.
import * as T from '../../lib/three-0.160/three.module.min.js';
import {foto,FOTO_F} from './foto.js';

export const spolecne = {
  uRok:{value:0},                          // 0 = dnes, 1 = duben 1986 (sdílí ji město)
  foto, uMip:{value:0}, uSnimek:{value:0}, uMrak:{value:new T.Vector4(0,0,0,0)}, // uMrak: posun mraků x, z a sklon slunce x/y, z/y
            // posun mipmap a číslo snímku pro časové vyhlazení
  sum1:{value:null}, sum2:{value:null}, svetloL:{value:null}, svetloV:{value:null}, sonda:{value:null},
  sondaPoz:{value:new T.Vector3(0,2.2,1)}, sondaJas:{value:1}, uCas:{value:0}, uMokro:{value:0}, uBloky:{value:(()=>{const t=new T.DataTexture(new Uint8Array(96*96*4),96,96);t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;return t})()}, okoli:{value:new T.Color()}, zemLom:{value:new T.Color()},
  uVoda:{value:new T.Color()}, hladina:{value:-2.52}
};

// Polostín podle vzdálenosti překážky (slunce: poloměr < 1 = šířka polostínu na jednotku hloubky), jinak měkká hrana v texelech.
export const GLSL_STIN = `
#if defined(VNITREK) && VNITREK>1
uniform float uDum;
#endif
uniform float uSnimek;float gStin,gOdv=1.,gBat=1.;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 vogel(int i,int n,float f){float r=sqrt((float(i)+.5)/float(n)),t=float(i)*2.39996323+f;return vec2(cos(t),sin(t))*r;}
float stinBlizky(sampler2D m,vec2 rozmer,float bias,float polomer,vec4 c){
  gStin=1.;
  #ifdef VNITREK
  // sklon plochy ve stinove mape, jinak na sikmo osvetlene stene vznika teckovany vzor
  vec3 sX=dFdx(c.xyz/c.w),sY=dFdy(c.xyz/c.w);float sD=sX.x*sY.y-sX.y*sY.x;vec2 sK=abs(sD)>1e-14?vec2(sY.y*sX.z-sX.y*sY.z,sX.x*sY.z-sY.x*sX.z)/sD:vec2(0.);sK*=min(1.,1.3/(length(sK)+1e-6));
  #else
  const vec2 sK=vec2(0.);
  #endif
  if(polomer>=1.&&gBat<=0.)return 1.;
  c.xyz/=c.w;
  #ifdef VNITREK
  c.z+=bias*.35;
  #else
  c.z+=bias;
  #endif
  if(c.x<=0.||c.x>=1.||c.y<=0.||c.y>=1.||c.z>1.)return 1.;
  float f=ign(gl_FragCoord.xy+uSnimek*5.588)*6.2831853,r;
  if(polomer<1.){
    if(gOdv<=0.)return gStin=0.;
    float s=0.,n=0.,hR=polomer*.22,hS=.30;

    #if defined(VNITREK) && VNITREK>1
    if(uDum>-1.){hR=.004;hS=.05;}
    #elif defined(VNITREK)
    hR=.004;hS=.05;
    #endif
    for(int i=0;i<STIN_H;i++){vec2 o=vogel(i,STIN_H,f)*hR;float d=unpackRGBAToDepth(texture2D(m,c.xy+o));if(d<c.z+min(0.,dot(sK,o))-length(o)*hS){s+=d;n+=1.;}}
    #if KVALITA<2
    if(n<.5)return hS<.1?step(c.z,unpackRGBAToDepth(texture2D(m,c.xy))):1.;if(n>float(STIN_H)-.5)return gStin=0.;
    #endif
    
    #if defined(VNITREK) && VNITREK>1
    if(uDum>-1.){r=clamp((n*c.z-s+.008)/(n+1.2)*polomer,.75/rozmer.x,.004);c.z-=r*.02;}
    else{r=clamp((n*c.z-s+.12)/(n+1.2)*polomer,.75/rozmer.x,.012);c.z-=r*.30;}
    #elif defined(VNITREK)
    r=clamp((n*c.z-s+.008)/(n+1.2)*polomer,.75/rozmer.x,.004);c.z-=r*.02;
    #else
    r=clamp((n*c.z-s+.12)/(n+1.2)*polomer,.75/rozmer.x,.012);c.z-=r*.30;
    #endif

  }else r=polomer/rozmer.x;
  float s=0.;
  #ifdef VNITREK
  float cS=c.z-length(sK)*2.6/rozmer.x-.00004;   // hloubka pro kontrolu přímo v bodě (viz níž)
  #endif
  if(polomer<1.)c.z-=length(sK)*.6/rozmer.x;
  for(int i=0;i<STIN_F;i++){vec2 o=vogel(i,STIN_F,f)*r;s+=step(c.z+(polomer<1.?min(0.,dot(sK,o)):0.),unpackRGBAToDepth(texture2D(m,c.xy+o)));}
  s/=float(STIN_F);
  #ifdef VNITREK
  // v koutech ukazuje sklon plochy vedlejsim vzorkum mimo zed, proto rozhoduje i to, co kryje samotny bod
  if(polomer<1.&&s>0.
  #if VNITREK>1
    &&uDum>-1.
  #endif
  ){vec2 t=vec2(.75,-.75)/rozmer.x;s*=.25*(step(cS,unpackRGBAToDepth(texture2D(m,c.xy+t.xx)))+step(cS,unpackRGBAToDepth(texture2D(m,c.xy+t.xy)))+step(cS,unpackRGBAToDepth(texture2D(m,c.xy+t.yx)))+step(cS,unpackRGBAToDepth(texture2D(m,c.xy+t.yy))));}
  #endif
  return gStin=polomer<1.?s*smoothstep(0.,.3,s):s;
}
#ifdef MESTO
// Venku: kolem chodce ostrá mapa, dál řídká mapa celé čtvrti (mesto/mesto.js)
uniform sampler2D mapaDal;uniform mat4 maDal;uniform float uDal;
float stinDal(){vec3 e=(maDal*vec4(vSvet,1.)).xyz;if(uDal<.5||e.x<=0.||e.x>=1.||e.y<=0.||e.y>=1.||e.z>1.)return 1.;
  #ifdef LEVNY
  return step(e.z-.0016,unpackRGBAToDepth(texture2D(mapaDal,e.xy)));
  #else
  float s=0.,f=ign(gl_FragCoord.xy+uSnimek*5.588)*6.2831853;const int ND=KVALITA<2?2:4;for(int i=0;i<ND;i++)s+=step(e.z-.0016,unpackRGBAToDepth(texture2D(mapaDal,e.xy+vogel(i,ND,f)*.0011)));return s/float(ND);
  #endif
}
#endif
// Stíny mraků plynou po krajině: šum promítnutý podél slunečních paprsků
#ifdef MRAKY
uniform vec4 uMrak;
float mraky(){vec2 q=(vSvet.xz-uMrak.zw*vSvet.y+uMrak.xy)*.0011;return mix(1.,.26,smoothstep(.50,.62,texture2D(sum1,q).g*.8+texture2D(sum1,q*3.7+.3).g*.2));}
#endif
#ifdef STIN_V
varying float vStin;   // tráva: stín spočítaný ve vrcholech (mesto/porost.js), hladký a levný
#endif
float stinSlunce(sampler2D m,vec2 rozmer,float bias,float polomer,vec4 c){
  #ifdef STIN_V
  if(polomer<1.)return gStin=vStin;
  #endif
  #ifdef MESTO
  if(polomer<1.){vec2 e=abs(c.xy/c.w-.5);float w=smoothstep(.5,.46,max(e.x,e.y)),d=w<1.?stinDal():1.;if(w<=0.)return gStin=d;
    #ifdef LEVNY
    vec3 q=c.xyz/c.w;float n=step(q.z+bias*4.,unpackRGBAToDepth(texture2D(m,q.xy+vogel(1,3,ign(gl_FragCoord.xy+uSnimek*5.588)*6.28)*.0016)));
    #else
    float n=stinBlizky(m,rozmer,bias,polomer,c);
    #endif
    return gStin=mix(d,n,w);}
  #endif
  return stinBlizky(m,rozmer,bias,polomer,c);
}
float getShadow(sampler2D m,vec2 rozmer,float bias,float polomer,vec4 c){
  float s=stinSlunce(m,rozmer,bias,polomer,c);
  #ifdef MRAKY
  if(polomer<1.&&s>0.)gStin=s*=mraky();
  #endif
  return s;
}
`;
{
  // nahradit původní getShadow (závorky se počítají, ať nezáleží na délce funkce)
  const j='shadowmap_pars_fragment', s=T.ShaderChunk[j], a=s.indexOf('float getShadow(');
  let i=s.indexOf('{',a), h=0;
  do{ if(s[i]==='{')h++; if(s[i]==='}')h--; i++ }while(h);
  T.ShaderChunk[j]=s.slice(0,a)+GLSL_STIN+s.slice(i);
}

const PARS = `
uniform sampler2D sum1,sum2,svetloL,svetloV; uniform samplerCube sonda;
uniform vec3 sondaPoz,okoli,zemLom; uniform float sondaJas,uCas,hladina,uRok;
varying vec3 vSvet,vNorm;
float gHrub,gVlhko; vec3 gN;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){return vec2(hash(p),hash(p+37.7));}
#define S1(p) texture2D(sum1,p)
#define S2(p) texture2D(sum2,p)
${FOTO_F}`;

// Každý povrch: povrch(p, w) → barva, drsnost, výška v metrech; w = velikost pixelu v metrech.
const POV = `
struct Pov{vec3 c;float r;float h;};
vec3 cihly(vec2 p,out float h){vec2 g=p/vec2(.26,.077);g.x+=.5*mod(floor(g.y),2.);vec2 f=abs(fract(g)-.5);float m=smoothstep(.46,.42,f.x)*smoothstep(.44,.36,f.y);h=m*.006;
  return mix(vec3(.33,.31,.27),mix(vec3(.30,.115,.065),vec3(.42,.20,.12),hash(floor(g))),m)*(.65+.6*S1(p*1.7).b);}
// a = hrana dlaždice, spára, míra rozbití
Pov dlazdice(vec2 p,float w,float a,vec3 barva,float ztrata,float lesk){
  Pov o;vec2 g=p/a,id=floor(g),f=fract(g)-.5;float pw=w/a,hs=hash(id),d=.5-max(abs(f.x),abs(f.y)),k=1.-smoothstep(.25,.9,pw);
  vec4 n=S1(p*.13+.31),j=S1(p*.61);float oblast=smoothstep(.60,.80,n.g);
  float chybi=step(hs,ztrata*.10+oblast*ztrata)*k,sp=mix(.86,smoothstep(.014-pw*.5,.030+pw*.6,d),k);
  float roh=step(hash(id+9.),.10+oblast*.3)*smoothstep(.05,.04,abs(f.x*(hs>.5?1.:-1.)+f.y*(fract(hs*7.)>.5?1.:-1.)-.93+.25*j.r)-.12)*k; // uražené rohy
  vec3 c=barva*(1.+(hs-.5)*.17*k);
  c*=1.-.32*smoothstep(.35,.0,S2(p*1.9+hs*k).r-.0)*0.;
  c*=1.-.35*S2(p*.9+hash2(id)*k).r;                                       // praskliny glazury
  vec3 malta=vec3(.30,.285,.25)*(.6+.75*j.b);
  float nic=max(chybi,roh);
  c*=mix(vec3(1.),FO(F_NATERC,p/1.6+hash2(id)*k).rgb*2.5,.5);c=mix(malta*.62,c,sp);c=mix(c,FO(F_OMITKA,p/1.9).rgb*.95*(.6+.5*j.b),nic);
  vec2 sk=(hash2(id)-.5)*f*.006*a/.15;                                     // každá dlaždice sedí trochu jinak
  o.h=mix(-.0022+.0008*j.b,(sk.x+sk.y)*k+.0012*smoothstep(.02,.10,d),sp);o.h=mix(o.h,-.006+.004*j.b,nic);
  o.r=mix(.95,lesk+.10*S1(p*2.3).g,sp*(1.-nic));o.c=c;return o;}
// loupající se nátěr: podklad omítka, místy cihly
Pov nater(vec2 p,float w,vec3 barva,float prah,float lesk,float cihla){
  Pov o;vec4 n=S1(p/2.7),v=S1(p/7.3+.17),m=S1(p*1.3+.5);float t=clamp(prah+(v.g-.5)*.95,0.,.93),pole=n.r*.86+m.r*.14;
  float aa=.012+w*.35,l=smoothstep(t-aa,t+aa,pole),okraj=smoothstep(t+.075,t+.01,pole)*l;
  vec4 s2=S2(p/1.9);float ze=S1(p*3.1).b;
  float od=n.r*.62+m.r*.38,tt=clamp((t-od)*2.1+.42,0.,1.)*smoothstep(-.02,.22,t-od+.16),pm,lem;vec3 mal=malba(p,barva,tt,pm,lem);l=pm;okraj=lem;
  vec3 om=mal/max(1e-3,1.);vec4 cf=FO(F_CIHLY,p/1.15);float hc=cf.a*.004;vec3 ci=cf.rgb*1.5;float hl=smoothstep(cihla+.02,cihla-.03,n.r*.7+m.r*.3+(.5-v.g)*.9);
  om=mix(om,ci,hl);
  float star=S1(p*.37+.6).g;
  vec3 c=mal*(.84+.30*star);c=mix(c,c*vec3(.72,.66,.52),smoothstep(.5,.85,S1(p*.21).g)*.55);
  c=mix(c,c*1.18+.02,okraj*.7);
  o.c=mix(om,c,l);o.c*=1.-.30*s2.r*(1.-hl);
  o.h=l*(.0012+.0014*okraj)+(1.-l)*(ze*.0022-hl*.012+hc*hl)-s2.r*.002+.0006*ze;
  o.r=mix(.96,lesk+.2*star,l);return o;}
`;

const DRUH = {
dlazba:`Pov povrch(vec2 p,float w){Pov o=dlazdice(p,w,.2,vec3(.60,.575,.50),.42,.20);
  float pr=S1(p*.19).g,zr=S1(p*1.6).b;float prach=smoothstep(.32,.72,pr*.75+zr*.25);o.c=mix(o.c,vec3(.30,.27,.215)*(.7+.5*zr),prach*.55);o.r=mix(o.r,.92,prach*.8);
  vec2 q=(vSvet.xz-vec2(6.5,6.7))/vec2(1.7,2.3);float di=length(q);
  float kal=smoothstep(.50,.53,S1(p*.085+.02).g+.16*exp(-di*di*.5)-.02*S1(p*.8).g)*step(vSvet.x,8.);
  float mech=smoothstep(.55,.75,S1(p*.55).g*.5+S1(p*2.3).g*.18+.42*exp(-di*di*1.1)+.22*exp(-(vSvet.x+8.)*2.2));
  o.c=mix(o.c,o.c*.55,smoothstep(.47,.52,S1(p*.085+.02).g+.16*exp(-di*di*.5))*step(vSvet.x,8.));
  o.h=mix(o.h,.0,kal);o.r=mix(o.r,.035,kal);gVlhko=max(gVlhko,kal);
  o.c=mix(o.c,mix(vec3(.045,.060,.012),vec3(.13,.17,.035),S1(p*5.).b*1.4-.2),mech*(1.-kal));o.h+=mech*(1.-kal)*(.006+.012*S1(p*5.).b);o.r=mix(o.r,1.,mech*(1.-kal));return o;}`,
bazen:`Pov povrch(vec2 p,float w){vec3 s=vSvet;bool vod=abs(vNorm.y)>.5;vec3 b=vec3(.50,.66,.665);
  float x=abs(mod(s.x+5.,2.5)-1.25),q=step(abs(s.x),4.9);
  float pruh=vod?step(x,.15)*step(-8.2,s.z)*step(s.z,7.9)+step(x,.45)*(step(abs(s.z+8.05),.15)+step(abs(s.z-7.75),.15)):(abs(vNorm.z)>.5&&abs(s.z)>8.8?step(x,.15)*step(s.y,-.45)+step(x,.45)*step(abs(s.y+.95),.15):0.);
  if(s.y<-.0||abs(s.x)<4.9)b=mix(b,vec3(.035,.115,.20),clamp(pruh,0.,1.)*q*step(s.y,-.2));
  if(s.y>-.155)b=vec3(.06,.27,.33);
  Pov o=dlazdice(p,w,.1,b,.30,.13);
  float n=S1(p*.21).g,zr=S1(p*1.7).b;
  float usaz=smoothstep(1.5,.0,s.y-hladina+n*1.2-.35);                         // špinavý lem po hladině
  o.c=mix(o.c,o.c*vec3(.40,.42,.27)+vec3(.012,.014,.004),usaz*.85);
  float lem=0.;for(int i=0;i<3;i++)lem+=smoothstep(.035,.0,abs(s.y-hladina-.16-float(i)*.23-.05*n))*.4;o.c*=1.-lem*.6*(1.-float(vod)*.5);
  if(vod){float pr=smoothstep(.36,.75,n*.8+zr*.2);o.c=mix(o.c,vec3(.25,.225,.17)*(.7+.5*zr),pr*.55);o.r=mix(o.r,.9,pr*.75);}
  else{float st=S2(vec2(p.x*.6,p.y*.35)).g;o.c*=1.-.45*smoothstep(.52,.85,st);o.r+=.25*st;}
  float mk=smoothstep(.22,.03,s.y-hladina-.06*n);o.c*=1.-.42*mk;o.r=mix(o.r,.06,mk);gVlhko=max(gVlhko,mk);return o;}`,
zed:`Pov povrch(vec2 p,float w){vec3 s=vSvet;Pov o;float hala=step(s.x,8.02)*step(-8.05,s.x),y=s.y;
  float vr=hala>.5?2.2:1.55;vec3 dol,hor;
  if(hala>.5){hor=vec3(.60,.60,.50);dol=vec3(.62,.61,.54);}
  else if(s.x<12.13){dol=vec3(.115,.245,.185);hor=vec3(.60,.575,.46);}
  else if(s.z>0.){dol=vec3(.10,.235,.31);hor=vec3(.585,.60,.555);}
  else{dol=vec3(.40,.255,.095);hor=vec3(.60,.56,.44);}
  float strop=hala>.5?8.:3.5,kraj=exp(-y*3.2)*.30+exp(-(strop-y)*1.6)*.34;
  if(hala>.5&&y<vr){o=dlazdice(p,w,.15,dol,.34,.16);if(y>vr-.15)o.c*=vec3(.24,.52,.56);
    float st=S2(vec2(p.x*.5,p.y*.22)).g;o.c*=1.-.5*smoothstep(.5,.85,st);o.r+=.3*st;}
  else{bool d=y<vr;o=nater(p,w,d?dol:hor,(d?.17:.27)+kraj,d?.30:.72,.07+kraj*.45);
    if(abs(y-vr)<.018&&o.h>.0012)o.c=dol*.35;
    float st=S2(vec2(p.x*.42,p.y*.11+.3)).g;o.c*=1.-.62*smoothstep(.50,.9,st)*smoothstep(strop-5.2,strop,y+S1(p*.2).g);}
  o.c*=1.-.35*exp(-y*7.);
  float pl=smoothstep(.62,.8,S1(p*.17+.4).g)*smoothstep(1.1,.0,y);o.c=mix(o.c,o.c*vec3(.45,.55,.30),pl);return o;}`,
strop:`Pov povrch(vec2 p,float w){float hala=step(vSvet.x,8.02);vec2 q=(vSvet.xz-vec2(6.4,6.7))/2.6;
  Pov o=nater(p,w,vec3(.66,.655,.59),.30+.4*exp(-dot(q,q))*hala,.85,-1.);
  vec2 f=abs(fract(p/vec2(4.,1.5))-.5);float sp=smoothstep(.006+w*.2,.0,(.5-f.y)*1.5);o.c*=1.-.55*sp;o.h-=sp*.004;
  float k=S1(p*.31+.2).g,kr=smoothstep(.03,.0,abs(k-.60))*.5+smoothstep(.60,.72,k)*.45;o.c=mix(o.c,o.c*vec3(.62,.47,.29),kr);return o;}`,
prkna:`Pov povrch(vec2 p,float w){Pov o;float a=.118,g=p.x/a,id=floor(g),f=fract(g)-.5,hs=hash(vec2(id,3.)),L=2.6,yy=p.y/L+hs*5.,iy=floor(yy),hh=hash(vec2(id,iy));
  float d=min((.5-abs(f))*a,(.5-abs(fract(yy)-.5))*L),sp=smoothstep(.0008,.004+w*.6,d);
  vec4 l=S2(vec2(p.x*1.15+hh*3.,p.y*.42+hh*9.));vec4 n=S1(p/1.9),v=S1(p/6.1+.3);
  float cesta=.38*exp(-pow((abs(vSvet.z-6.*sign(vSvet.z))),2.)*.5)*exp(-(vSvet.x-12.2)*.35);
  float t=clamp(.42+cesta+(v.g-.5)*1.1,.04,.95),pole=n.r*.6+S1(vec2(p.x*2.3,p.y*.33)).r*.4,aa=.02+w*.4,m=smoothstep(t-aa,t+aa,pole);
  vec4 dv=textureGrad(foto,vec3(vec2(p.x/.9+hh*3.7,p.y/1.7+hh*9.1),F_DREVO),dFdx(p)/1.3,dFdy(p)/1.3);vec3 dr=dv.rgb*vec3(.86,.74,.58)*(.75+.5*hh);vec3 na=vec3(.205,.092,.055)*(.75+.5*hh)*(.8+.4*n.g)*(.6+dv.a*.8);
  float okr=smoothstep(t+.08,t,pole)*m;o.c=mix(dr,na*(1.+okr*.5),m);
  float pr=smoothstep(.35,.8,S1(p*.33).g);o.c=mix(o.c,vec3(.27,.245,.20)*(.7+.5*n.b),pr*.42);
  o.c*=mix(.10,1.,sp);o.h=sp*.004-f*f*.006*(hh-.2)+m*.0012+okr*.001+(1.-m)*l.b*.0022;o.r=mix(.93,.42+.3*n.g,m*(1.-pr*.8));return o;}`,
beton:`Pov povrch(vec2 p,float w){Pov o;
  if(vNorm.y>.5&&vSvet.y>3.6){vec4 a=S1(p*.09),b=S1(p*.7);float me=smoothstep(.45,.72,a.r*.6+b.g*.4);o.c=mix(mix(vec3(.13,.125,.12),vec3(.23,.22,.20),a.g*.6+b.b*.4),mix(vec3(.07,.085,.025),vec3(.16,.15,.06),b.b),me);o.h=me*b.b*.02;o.r=.95;return o;}  // střecha: lepenka a mech
  if(abs(vSvet.z)>12.35||vSvet.x<-8.35||vSvet.x>20.3){ // venkovní obklad jako na okolních domech
    float v=vSvet.y+.86,sr=1.-uRok;vec4 n1=S1(p*.11+.3),n2=S1(p*.63);vec3 c=vec3(.60,.585,.53);float jem=1.-smoothstep(.006,.022,w);vec2 q=abs(fract(p/vec2(.12,.06))-.5);c*=1.-.22*jem*max(smoothstep(.44,.49,q.x),smoothstep(.40,.48,q.y));c*=1.+.12*jem*(hash(floor(p/vec2(.12,.06)))-.5);
    vec2 g=abs(fract((p-vec2(.4,.0))/vec2(3.,3.05))-.5)*vec2(3.,3.05);float sp=max(smoothstep(1.482-w,1.496,g.x),smoothstep(1.507-w,1.521,g.y));c*=1.-.55*sp;
    float te=S2(vec2(p.x*.23,p.y*.045+.4)).g;c*=1.-.5*sr*smoothstep(.5,.9,te);c=mix(c,c*vec3(.80,.74,.62),sr*smoothstep(.45,.75,n1.g)*.6);c*=mix(vec3(1.),FP(F_FASADA,p/3.4,n2.g).rgb*2.4,sr);float dz=clamp((n1.r*.66+n2.r*.34-.53)*3.4,0.,.95),tr=FO(F_NATER,p/2.6).a,op=sr*smoothstep(dz-.02,dz-.05-w*.4,tr);c=mix(c*(1.+.16*sr*smoothstep(dz+.10,dz,tr)*step(.02,dz)),FO(F_BETON,p/2.4).rgb*vec3(.80,.76,.68),op);
    c=mix(c,vec3(.27,.265,.25)*(.75+.4*n2.b),smoothstep(.85,.80,v));c*=1.-.35*sr*S2(p*.35).r;c=mix(c,c*vec3(.45,.55,.30),sr*smoothstep(.5,.8,n1.g)*exp(-v*.8));o.c=c;o.h=-op*.004-sp*.006;o.r=.85;return o;}
  vec4 n=S1(p/3.),m=S1(p*1.4),bf=FP(F_BETON,p/2.2,m.g);o.c=bf.rgb*vec3(1.05,1.,.92)*(.55+.75*n.g);o.c*=1.-.45*smoothstep(.5,.9,S2(vec2(p.x*.4,p.y*.12)).g);o.c*=1.-.5*S2(p/2.).r;o.h=m.b*.003;o.r=.95;return o;}`,
chodba:`Pov povrch(vec2 p,float w){vec2 id=floor(p/.3);vec3 b=mod(id.x+id.y,2.)<.5?vec3(.33,.15,.075):vec3(.55,.43,.255);
  Pov o=dlazdice(p,w,.3,b,.55,.26);float zr=S1(p*1.8).b,pr=smoothstep(.28,.70,S1(p*.23+.7).g*.8+zr*.2);
  float okraj=exp(-(vSvet.x-8.3)*2.6)+exp(-(12.-vSvet.x)*2.6);pr=clamp(pr+okraj*.7,0.,1.);
  o.c=mix(o.c,vec3(.31,.285,.235)*(.65+.6*zr),pr*.68);o.r=mix(o.r,.95,pr);o.h+=pr*zr*.002;return o;}`,
mozaika:`uniform sampler2D mapaM;Pov povrch(vec2 p,float w){Pov o;vec2 r=vec2(10.2,3.9),u=(vSvet.xy-vec2(-5.1,2.8)),g=u/.03,id=floor(g),f=fract(g)-.5;float pw=w/.03,k=1.-smoothstep(.3,1.,pw),hs=hash(id);
  vec2 q=mix(u,(id+.5)*.03,k)/r;if(abs(vNorm.z)<.5)q=u/r;vec3 c=texture2D(mapaM,vec2(q.x,1.-q.y)).rgb;
  float d=.5-max(abs(f.x),abs(f.y)),sp=mix(.85,smoothstep(.02,.11+pw*.5,d),k);
  float n=S1(p/2.3+.1).r,v=S1(p/6.+.55).g,ch=smoothstep(.02,-.02,n-(v-.40)*1.15);
  float z=S1(p*3.).b;c*=(1.+(hs-.5)*.42*k);c=mix(vec3(.30,.285,.25),c,sp);vec3 ma=vec3(.36,.34,.295)*(.6+.7*z);ma*=1.-.35*k*(1.-sp);
  c=mix(c,ma,ch);c=mix(c,c*vec3(.6,.55,.45),smoothstep(.55,.85,S2(vec2(p.x*.4,p.y*.12)).g)*.8);
  vec2 sk=(hash2(id)-.5)*f*.0045;o.c=c;o.h=mix(-.002,(sk.x+sk.y)*k,sp)*(1.-ch)-ch*(.005-.003*z);o.r=mix(.92,.17+.25*hs*k,sp*(1.-ch));return o;}`
};

const HLAVA_V = `varying vec3 vSvet,vNorm;`;
const SVET_V = `
#ifdef USE_INSTANCING
  vSvet=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vNorm=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
#else
  vSvet=(modelMatrix*vec4(transformed,1.)).xyz; vNorm=normalize(mat3(modelMatrix)*objectNormal);
#endif`;
// Odraz haly z krychlové mapy s opravou na rozměry místnosti
const ODRAZ = `
  if(vSvet.x<8.2&&vSvet.x>-8.1){
    vec3 smV=normalize(vSvet-cameraPosition),nW=inverseTransformDirection(normal,viewMatrix),R=reflect(smV,nW);
    vec3 a=(vec3(8.,8.,12.)-vSvet)/R,b=(vec3(-8.,hladina,-12.)-vSvet)/R,m=max(a,b);float t=max(.0,min(m.x,min(m.y,m.z)));
    float dr=material.roughness;vec3 od=textureLod(sonda,vSvet+R*t-sondaPoz,sqrt(dr)*7.5).rgb;
    float zast=clamp(dot(gLm,vec3(.33))/max(1e-5,sondaJas),0.,1.);radiance+=od*mix(zast,1.,.25*(1.-dr))*mix(1.,.6,dr);
  }`;

export function uprav(mat, {druh, teleso, venku, kyv, propust=0, uni={}}, kvalita){
  mat.defines={...(mat.defines||{}), MRAKY:1, STIN_H:[3,3,6,10][kvalita], STIN_F:[4,5,10,20][kvalita]};
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, spolecne, uni);
    let v=sh.vertexShader, f=sh.fragmentShader;
    v = HLAVA_V+(druh?'attribute vec2 l;varying vec2 vL;':'')+(teleso?'attribute float s;uniform sampler2D svetloV;varying vec3 vSv;':'')+(uni.telo?'varying vec2 vUvK;':'')+(kyv?'uniform float uCas;':'')+'\n'+v
      .replace('#include <project_vertex>', (kyv?KYV[kyv]:'')+'\n#include <project_vertex>\n'+SVET_V+(druh?'\nvL=l;':'')+(uni.telo?'\nvUvK=uv;':'')+(teleso?'\nint si=int(s+.5);vSv=texelFetch(svetloV,ivec2(si%512,si/512),0).rgb;':''));
    f = f.replace('#include <common>', '#include <common>\n'+PARS+(druh?'varying vec2 vL;\n'+POV+DRUH[druh]:'')+(teleso?'varying vec3 vSv;':'')+'\nvec3 gLm;\n'+(uni.telo?'varying vec2 vUvK;uniform sampler2D mapaA,mapaR,mapaL;\n':'')+(uni.pars||''));
    if(druh){
      f = f.replace('#include <map_fragment>', `
        gVlhko=0.;vec3 an=abs(vNorm),Tx=an.x>.5?vec3(0,0,1):vec3(1,0,0),Ty=an.y>.5?vec3(0,0,1):vec3(0,1,0);
        vec2 pp=vec2(dot(vSvet,Tx),dot(vSvet,Ty));vec2 fw=fwidth(pp);float w=max(fw.x,fw.y);
        Pov po=povrch(pp,w);gN=normalize(vNorm);
        #if KVALITA==1
        {vec3 sx=dFdx(vSvet),sy=dFdy(vSvet),R1=cross(sy,gN),R2=cross(gN,sx);float de=dot(sx,R1);vec2 dh=vec2(dFdx(po.h),dFdy(po.h))*(1.-smoothstep(.004,.03,w));
         vec3 g=sign(de)*(dh.x*R1+dh.y*R2)/max(1e-9,abs(de));g*=min(1.,.75/max(1e-4,length(g)));gN=normalize(gN-g);}
        #elif KVALITA>1
        {float e=max(.0016,w*.7);float hx=povrch(pp+vec2(e,0.),w).h,hy=povrch(pp+vec2(0.,e),w).h;
         vec2 gr=vec2(hx-po.h,hy-po.h)/e;gr*=min(1.,.75/max(1e-4,length(gr)));gN=normalize(gN-(Tx*gr.x+Ty*gr.y)*(1.-smoothstep(.006,.05,w)));}
        #endif
        diffuseColor.rgb=po.c;gHrub=clamp(po.r+smoothstep(.002,.03,w)*.1*(1.-gVlhko),.03,1.);`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=gHrub;')
        .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
    } else if(uni.telo) f = f.replace('#include <map_fragment>', uni.telo).replace('#include <color_fragment>','').replace('#include <roughnessmap_fragment>','float roughnessFactor=gHrub;');
    if(mat.defines.LIST!==undefined) f=f.replace('#include <alphatest_fragment>',`{vec2 q=fwidth(vMapUv)*vec2(2048.,1536.);if(diffuseColor.a<.48+(ign(gl_FragCoord.xy+uSnimek*5.588)-.5)*clamp(max(q.x,q.y)*.42-.06,.12,.78))discard;}`);   // listí zblízka ostře, zdálky podle pokrytí (viz prah v mesto/porost.js)
    const smer = kyv==='latka'?'normal=-normal;':(kyv||uni.jm==='les')?'normal=normalize(vNormal);':'';
    if(smer) f = f.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n'+smer);
    const zdroj = druh ? 'texture2D(svetloL,vL).rgb' : teleso ? 'max(vSv,vec3(0.))' : venku ? venku : 'vec3(0.)';
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        gLm=${zdroj};irradiance+=gLm*PI;
        ${druh&&druh!=='beton'&&druh!=='prkna'&&druh!=='chodba'?ODRAZ:teleso?'radiance+=gLm*mix(.9,.6,material.roughness);':''}`);
    f = f.replace('#include <lights_fragment_begin>', `
        #if NUM_DIR_LIGHTS>0
        ${propust?'':'gOdv=dot(normal,directionalLights[0].direction);'}
        #endif
        #if NUM_SPOT_LIGHTS>0
        gBat=spotLights[0].color.r;
        #endif
        #include <lights_fragment_begin>`);
    if(propust) f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS>0
        {float zpet=max(0.,-dot(normal,directionalLights[0].direction));reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*gStin*zpet*${propust.toFixed(2)}*RECIPROCAL_PI;${kyv==='strom'?'reflectedLight.directSpecular*=.08;reflectedLight.indirectSpecular*=.3;':''}}
        #endif`);
    sh.vertexShader=v; sh.fragmentShader=f;
  };
  mat.defines.KVALITA=kvalita;
  mat.customProgramCacheKey=()=>[druh,teleso,venku,kyv,propust,uni.jm,kvalita].join('|');
  return mat;
}
export const KYV = {
  strom:`{vec4 k0=instanceMatrix*vec4(0.,0.,0.,1.);float vy=position.y*.09;float f=uCas*.9+k0.x*.7+k0.z*.4;transformed.x+=sin(f)*vy*vy*.10;transformed.z+=cos(f*.8)*vy*vy*.07;
    #ifdef LIST
    transformed+=normal*.035*sin(uCas*3.1+position.x*4.+position.y*3.+position.z*5.);
    #endif
  }`,
  trava:`{vec4 k0=instanceMatrix*vec4(0.,0.,0.,1.);transformed.x+=position.y*position.y*.12*sin(uCas*1.7+k0.x*2.+k0.z);}`,
  latka:`{float q=clamp((3.15-position.y)*.5,0.,1.);transformed.x-=q*q*(.05+.05*sin(uCas*1.1+position.z*3.)+.018*sin(uCas*2.7+position.z*9.+position.y*4.));}`
};

// Materiály těles: v = barva po vrcholech, uv v metrech
export const TELA = {
  kov:`vec3 b0=vColor.rgb;vec2 q=vUvK;vec4 n=S1(q*1.3+.2),m=S1(q*4.3);float jeRez=step(b0.b*2.4,b0.r);float t=.30+.5*S1(q*.31).g-.12,l=smoothstep(t-.04,t+.04,n.r*.65+m.r*.35);
    vec3 rz=texture2D(mapaR,q*1.7).rgb;diffuseColor.rgb=mix(rz,b0*(.72+.5*m.b),l*(1.-jeRez*.75));gHrub=mix(.86,.42,l*(1.-jeRez));`,
  drevo:`vec4 n=S1(vUvK*.9),l=S2(vec2(vUvK.y*1.6,vUvK.x*.45));float m=smoothstep(.36,.44,n.r+.35*(S1(vUvK*.23).g-.5));
    vec3 sede=mix(vec3(.15,.125,.10),vec3(.40,.335,.26),l.b);diffuseColor.rgb=mix(sede,vColor.rgb*(.62+.62*l.b),m)*(.75+.4*n.g);gHrub=mix(.95,.55,m);`,
  sut:`vec4 n=S1(vUvK*2.1);diffuseColor.rgb=mix(vColor.rgb,vec3(.33,.30,.25),.45)*(.45+.45*n.g)*(.75+.5*n.b);gHrub=.95;`,
  guma:`vec4 n=S1(vUvK*3.+vSvet.xz*.3);float pr=smoothstep(.25,1.,normalize(vNorm).y)*(.15+.6*n.g*n.g);diffuseColor.rgb=mix(vColor.rgb*(.7+.4*n.g),vec3(.33,.30,.25),pr*.6);gHrub=mix(.56,.92,pr);`,
  latka:`vec4 n=S1(vUvK*.8);float ut=sin(vUvK.x*1900.)*sin(vUvK.y*1900.);diffuseColor.rgb=vColor.rgb*(.55+.6*n.g)*(.95+.05*ut);if(n.r<.10*smoothstep(1.6,.0,vUvK.y))discard;gHrub=.95;`,
  tisk:`diffuseColor.rgb=texture2D(mapaA,vec2(vUvK.x,1.-vUvK.y)).rgb*vColor.rgb*1.45;gHrub=.72;`,
  listi:`vec4 li=texture2D(mapaL,vUvK);if(li.a<.5)discard;diffuseColor.rgb=li.rgb*vColor.rgb*.85;gHrub=.7;`
};
