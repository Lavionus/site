/* Západ slunce – obloha, moře a pláž na grafické kartě (ZAPAD_GL).
   ZAPAD_GL(platno) vrátí vykreslovač, nebo null (bez WebGL 2, softwarová grafika) – stránka pak kreslí postaru do 2D plátna.

   Pořadí v každém snímku:
     1. mraky   – paprsek prochází vrstvou kupovitých mraků a dvěma vysokými vrstvami; ukládá se jen, kolik světla mrak dostal,
                  barvu dodá až krok 3. Mraky plují pomalu, takže se počítá jeden pruh za snímek a dvě hotové verze se prolínají.
     2. paprsky – stíny mraků ve svitu slunce (jen po dokončení mraků)
     3. nebe    – barvy z palety stránky + mraky + paprsky + Mléčná dráha; má mipmapy, protože se odráží ve vodě
     4. obraz   – nebe, slunce, měsíc, ostrovy, voda, písek; přes to hvězdy jako body
   Souřadnice jsou v bodech stránky stejně jako ve 2D plátně, takže ptáci, loď i palmy (kreslené postaru navrch) sedí na místě. */
(function () {
'use strict';
const HL = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
#define PI 3.14159265
float nas(float x){return clamp(x,0.,1.);}
float ss(float a,float b,float x){float u=clamp((x-a)/(b-a),0.,1.);return u*u*(3.-2.*u);}
uvec3 hs(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(ivec3 p){return vec3(hs(uvec3(p+4096)))/4294967295.;}
`;
const VS = `#version 300 es
out vec2 uv; void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;

/* opakovatelný prostorový šum: R = kupy, G = jemné kudrlinky, B = hladký šum */
const SUM3 = HL + `in vec2 uv; out vec4 o; uniform float uZ;
float wo(vec3 p,int n){p*=float(n);ivec3 c=ivec3(floor(p));vec3 f=fract(p);float d=9.;for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec3 q=ivec3(x,y,z);vec3 r=vec3(q)+h3((c+q+n)%n+n*7)-f;d=min(d,dot(r,r));}return 1.-min(1.,sqrt(d));}
float gn(vec3 p,int n){p*=float(n);ivec3 c=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float v=0.;for(int i=0;i<8;i++){ivec3 q=ivec3(i&1,(i>>1)&1,i>>2);vec3 g=h3((c+q)%n+n*13)*2.-1.,w=mix(1.-u,u,vec3(q));v+=dot(g,f-vec3(q))*w.x*w.y*w.z;}return v;}
void main(){vec3 p=vec3(uv,uZ);float g=gn(p,4)*.62+gn(p,8)*.31+gn(p,16)*.16+gn(p,32)*.08,w=wo(p,4)*.6+wo(p,8)*.28+wo(p,16)*.12;
float pe=nas(.5+g*.85);o=vec4(nas((pe-(1.-w)*.72)/(1.-(1.-w)*.72)*.65+w*.42),wo(p,8)*.58+wo(p,16)*.28+wo(p,28)*.14,pe,1.);}`;

/* sklony vln: R,G = sklon do stran a do dálky, B = výška, A = čtverec sklonu (z mipmap vyjde drsnost hladiny v dálce) */
const VLNY = HL + `in vec2 uv; out vec4 o;
void main(){vec2 s=vec2(0.);float h=0.;for(int i=0;i<72;i++){vec3 r=h3(ivec3(i,17,5)),q=h3(ivec3(i,3,91));float f=2.*pow(26.,pow(float(i)/71.,.9)),a=(r.x-.5)*2.5;ivec2 k=ivec2(round(vec2(sin(a),cos(a))*f));if(k==ivec2(0))continue;
float kk=length(vec2(k)),am=pow(kk,-1.55)*(.5+q.x),fa=6.2831853*(dot(vec2(k),uv)+q.y),si=sin(fa),os=exp(1.4*(si-1.));h+=am*(os*2.-1.);s+=vec2(k)*am*2.8*os*cos(fa);}
s*=.62;o=vec4(s*.25+.5,h*.25+.5,sqrt(dot(s,s)*.5)*.5);}`;

/* pěna a písek: R = krajka pěny, G = zrnka, B = hladký šum, A = vlnky v písku */
const PENA = HL + `in vec2 uv; out vec4 o;
vec2 vo(vec2 p,int n,int s){p*=float(n);ivec2 c=ivec2(floor(p));vec2 f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 q=ivec2(x,y);vec2 r=vec2(q)+h3(ivec3((c+q+n)%n,s)).xy-f;float d=length(r);if(d<a){b=a;a=d;}else b=min(b,d);}return vec2(a,b);}
float vn(vec2 p,int n,int s){p*=float(n);ivec2 c=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h3(ivec3(c%n,s)).x,h3(ivec3((c+ivec2(1,0))%n,s)).x,f.x),mix(h3(ivec3((c+ivec2(0,1))%n,s)).x,h3(ivec3((c+1)%n,s)).x,f.x),f.y);}
float fb(vec2 p,int n,int s){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vn(p,n,s+i);a*=.5;n*=2;}return v;}
void main(){vec2 w=uv+.075*vec2(fb(uv,5,3)-.5,fb(uv,5,9)-.5)+.022*vec2(fb(uv,22,13)-.5,fb(uv,22,19)-.5);vec2 a=vo(w,8,1),b=vo(w,19,2),c=vo(w,44,4);float l=ss(.16,.74,a.x)*.62+ss(.14,.80,b.x)*.42+ss(.2,.9,c.x)*.22;l*=.55+.75*fb(uv,7,61);
float r=fb(uv,5,21),v=.5+.5*sin(6.2831853*(uv.y*26.+3.*(fb(uv,3,31)*2.)+uv.x*2.));o=vec4(l,vn(uv,256,40)*.5+vn(uv,128,41)*.5,r,pow(v,1.4)*(.35+.65*fb(uv,8,50)));}`;

/* ---------- 1. mraky ---------- */
const MRAKY = HL + `in vec2 uv; out vec4 o; uniform sampler3D uN; uniform vec4 uOkno; uniform vec3 uR; uniform vec2 uSl,uPosun; uniform vec4 uPoc; uniform float uT,uBod; uniform vec2 uBour;
const float Rz=6371.;
float vzd(float se,float h){return -Rz*se+sqrt(Rz*Rz*se*se+2.*Rz*h+h*h);}
float hg(float c,float g){float d=1.+g*g-2.*g*c;return (1.-g*g)/(d*sqrt(d));}
float vy(vec3 p){return p.y+dot(p.xz,p.xz)/(2.*Rz);}
/* kupa: rovná základna, nahoře kypí; uPoc.x = kolik oblohy zakrývají */
float gUb=0.;   // o kolik méně mraků v tomhle směru: průhled u slunce
float kryt(vec2 q){float c=textureLod(uN,vec3(q/30.,.37),0.).b+(textureLod(uN,vec3(q/11.+.3,.71),0.).b-.5)*.42;return ss(.84-uPoc.x*.5+gUb,1.20-uPoc.x*.5+gUb,c);}
float hus(vec3 p,float h,float lod,bool jem){float hn=(h-1.9)/2.7;if(hn<0.||hn>1.)return 0.;vec2 q=p.xz+uPosun;float c=kryt(q);if(c<=0.)return 0.;
 float b=textureLod(uN,vec3(q.x,h*1.25,q.y)/6.1+vec3(0.,uT*.0006,0.),lod).r,d=c*1.16-hn*1.10+(b-.64)*1.30*(.30+.70*nas(c*2.2));if(d<=0.)return 0.;
 if(jem){float g=textureLod(uN,vec3(q.x,h*1.2,q.y)/1.9-vec3(0.,uT*.002,0.),lod+.5).g*.58+textureLod(uN,vec3(q.y,h,q.x)/.63,lod+1.5).g*.42;d-=(1.-g)*.60*(1.-nas(d*1.15));}return nas(d*4.2)*ss(0.,.035,hn);}
/* bouřkový mrak: věž a kovadlina */
float bour(vec3 p,float h,float lod){vec2 q=p.xz-uBour.x*vec2(1.,0.)-vec2(0.,uBour.y);float r=h<9.2?mix(7.2,4.4,ss(.8,6.5,h)):mix(4.4,15.,ss(9.2,11.6,h));q.x-=ss(8.5,12.,h)*6.;
 float n=textureLod(uN,vec3(q.x,h,q.y)/9.5+.2,lod).r*.75+textureLod(uN,vec3(q.x,h,q.y)/3.3,lod).g*.35,k=1.-length(q*vec2(1.,.8))/r;
 float d=k*1.25+(n-.62)*mix(1.55,.75,ss(9.,11.,h));return nas(d*2.6)*ss(.75,1.15,h)*ss(12.6,11.2,h+(n-.5)*1.2);}
void main(){vec2 p=vec2(mix(uOkno.x,uOkno.z,uv.x),mix(uOkno.w,uOkno.y,uv.y));float az=(p.x-uR.x*.5)/uR.z,e=max((uR.y-p.y)/uR.z,.0008),se=sin(e),ce=cos(e);
 vec3 rd=vec3(sin(az)*ce,se,cos(az)*ce),sd=vec3(sin(uSl.x)*cos(uSl.y),sin(uSl.y),cos(uSl.x)*cos(uSl.y));float cs=dot(rd,sd);
 float fz=.42+.20*hg(cs,.55)+.028*hg(cs,.88),T=1.,L=0.,A=0.,G=0.,ji=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 {float u=(az-uSl.x)/.15,w=(e-uSl.y)/.16;gUb=.15*exp(-u*u-w*w*step(0.,w))+.10*ss(.13,.30,e)+.05*ss(.035,.0,e);}
 if(uPoc.x>.02){float t0=vzd(se,1.9),t1=min(vzd(se,4.6),t0+48.);if(t0<130.){float t=t0,kr=.10+t0*.0042;t+=kr*ji;
  for(int i=0;i<96;i++){if(t>t1)break;vec3 q=rd*t;if(kryt(q.xz+uPosun)<=0.){t+=kr*2.6;continue;}float h=vy(q),lod=max(0.,log2(t*uBod*64./6.1)),d=hus(q,h,lod,true);
   if(d>.004){float tau=0.,st=.15,l=0.;for(int j=0;j<5;j++){l+=st;vec3 k=q+sd*l;tau+=hus(k,vy(k),lod+.6,j<2)*st*4.4;st*=1.85;}
    float sv=max(exp(-tau),.30*exp(-tau*.20))*(1.-.40*exp(-d*6.)),a=1.-exp(-d*kr*6.),v=exp(-t/95.),hn=(h-1.9)/2.7;L+=T*a*sv*fz*v*1.3;A+=T*a*(.16+.46*hn)*v;T*=1.-a*v;if(T<.015){T=0.;break;}}
   t+=kr;}}}
 if(uPoc.w>.5){float a0=atan(uBour.x,uBour.y);if(abs(az-a0-.06)<.42){float N=40.,t0=uBour.y-9.,dt=20./N,t=t0+dt*ji;for(float i=0.;i<N;i++){vec3 q=rd*t;float h=vy(q);if(h<12.6){float d=bour(q,h,1.);if(d>.004){float tau=0.,st=.45,l=0.;for(int j=0;j<4;j++){l+=st;vec3 k=q+sd*l;tau+=bour(k,vy(k),2.)*st*1.6;st*=1.8;}
    float sv=max(exp(-tau),.30*exp(-tau*.18)),a=1.-exp(-d*dt*2.6),v=.80;L+=T*a*sv*fz*v;A+=T*a*(.16+.62*nas(h/11.))*v;T*=1.-a*mix(v,.97,ss(3.,9.,h));}
    else if(h<1.1){float r=ss(6.4,2.,length(q.xz-uBour))*textureLod(uN,vec3(q.x/2.6-h*.12,.3,q.z/9.),1.).b;T*=1.-nas(r*dt*.16);A+=T*r*dt*.02;}}if(T<.02){T=0.;break;}t+=dt;}}}
 /* beránky v 5,5 km a řasy v 9 km */
 float Th=1.;if(T>.01){vec2 ds=normalize(sd.xz);
  if(uPoc.y>.01){float t=vzd(se,5.6);vec2 q=(rd*t).xz+uPosun*.7;float lod=max(0.,log2(t*uBod*64./7.)),m=ss(.50,.74,textureLod(uN,vec3(q/78.+.1,.55),0.).b*.8+textureLod(uN,vec3(q/27.+.6,.15),0.).b*.35-.07+uPoc.y*.10);
   if(m>0.){vec2 w=q+vec2(textureLod(uN,vec3(q/15.,.2),0.).b*1.6);float a=textureLod(uN,vec3(w/vec2(5.6,5.0),.13),lod).r,a2=textureLod(uN,vec3(w/2.1,.77),lod+1.2).g,d=nas((a*.72+a2*.42-.60+m*.16)*2.7)*m,b=textureLod(uN,vec3((w+ds*.42)/vec2(5.6,5.0),.13),lod).r*.72+a2*.42-.60+m*.16;
    float sv=1.-.72*nas(b*2.4),v=exp(-t/95.);d*=v;G+=T*d*(sv*fz*1.10+.04);A+=T*d*.16;Th*=1.-d*.66;}}
  if(uPoc.z>.01){float t=vzd(se,9.2);vec2 q=(rd*t).xz+uPosun*1.3;float m=ss(.44,.76,textureLod(uN,vec3(q/92.+.4,.9),0.).b);vec2 w=vec2(q.x*.92+q.y*.38,q.y*.92-q.x*.38);w.y+=textureLod(uN,vec3(q/38.,.45),0.).b*9.;
   float a=textureLod(uN,vec3(w.x/58.,w.y/9.5,.3),0.).b*.6+textureLod(uN,vec3(w.x/19.,w.y/3.6,.6),0.).b*.4,d=pow(ss(.40,.80,a),1.6)*m*uPoc.z*exp(-t/150.);G+=T*Th*d*fz*.62;A+=T*Th*d*.10;Th*=1.-d*.55;}}
 o=vec4(L,G,A,T*Th);}`;

/* ---------- 2. paprsky mezi mraky ---------- */
const PAPRSKY = HL + `float n1(float x){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(h3(ivec3(int(i),7,3)).x,h3(ivec3(int(i)+1,7,3)).x,f);}
in vec2 uv; out vec4 o; uniform sampler2D uM; uniform vec4 uOkno; uniform vec2 uS; uniform float uT,uFan;
void main(){vec2 p=vec2(mix(uOkno.x,uOkno.z,uv.x),mix(uOkno.w,uOkno.y,uv.y)),d=uS-p;float s=0.,w=0.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 for(int i=0;i<28;i++){float u=(float(i)+j)/28.;vec2 q=p+d*u,t=vec2((q.x-uOkno.x)/(uOkno.z-uOkno.x),(uOkno.w-q.y)/(uOkno.w-uOkno.y));float k=1.-.55*u;s+=k*textureLod(uM,vec2(t.x,max(t.y,.004)),2.5).a;w+=k;}
 float a=atan(d.x,abs(d.y)+1e-4),f=n1(a*5.+uT*.006)*.5+n1(a*12.-uT*.009+40.)*.32+n1(a*27.+uT*.012+90.)*.18;
 o=vec4(s/w*mix(1.,.25+1.25*ss(.25,.80,f),uFan),0.,0.,1.);}`;

/* ---------- 3. nebe ---------- */
const BARVY = `uniform vec3 uZen,uHor,uDol,uObz,uSlC; uniform vec3 uR; uniform vec4 uOkno; uniform vec2 uS; uniform vec4 uZar;
vec3 preliv(float v){vec3 c=v<.45?mix(uZen,uHor,ss(0.,1.,v/.45)*.55+v/.45*.45):v<.82?mix(uHor,uDol,(v-.45)/.37):mix(uDol,uObz,(v-.82)/.18);return c;}
`;
const NEBE = HL + BARVY + `in vec2 uv; out vec4 o; uniform sampler2D uM0,uM1,uP,uMl; uniform float uK,uNoc; uniform vec3 uLit,uLitH,uAmb; uniform vec4 uMlP; uniform vec3 uBl; uniform vec2 uMs; uniform float uMsS;
void main(){vec2 p=vec2(mix(uOkno.x,uOkno.z,uv.x),mix(uOkno.w,uOkno.y,uv.y));float v=nas(p.y/uR.y);vec3 c=preliv(v);
 vec2 d=(p-uS)/uR.y;float az=abs(d.x),r=length(d*vec2(1.,1.12)),ho=1.-v;
 /* strana od slunce je chladnější a tmavší, u obzoru zemský stín a růžový pás nad ním */
 float od=ss(.35,1.7,az);c=mix(c,c*vec3(.80,.86,1.04),od*uZar.w);c+=uDol*vec3(.30,.12,.22)*od*uZar.w*exp(-pow((ho-.20)/.10,2.))*.8;
 vec2 tx=.75/vec2(textureSize(uM1,0));vec4 m=vec4(0.);for(int i=0;i<4;i++){vec2 k=uv+tx*vec2(i<2?-1.:1.,(i&1)==0?-1.:1.);m+=mix(texture(uM0,k),texture(uM1,k),uK)*.25;}float pa=texture(uP,uv).r;
 float ohn=exp(-r*4.2)*.85+exp(-r*13.)*1.1,pas=exp(-ho*9.)*exp(-az*1.35);
 vec3 z=uSlC*(ohn*uZar.x+pas*uZar.y);c+=z*(.30+.85*pa*pa);c+=uSlC*uZar.z*exp(-r*1.5)*(pa*pa-.42)*.75*ss(0.,.25,r);c=max(c,vec3(0.));
 if(uNoc>.02){vec2 q=p-uMlP.xy;float s=sin(uMlP.z),k=cos(uMlP.z);q=vec2(q.x*k+q.y*s,-q.x*s+q.y*k)+uMlP.xy;vec2 t=vec2(q.x/uR.x,q.y/uMlP.w);t=(t-vec2(-.75,-.85))/1.8;if(all(greaterThan(t,vec2(0.)))&&all(lessThan(t,vec2(1.)))){vec4 w=texture(uMl,t);c+=w.rgb*w.a*uNoc*.30*ss(0.,.22,ho);}}
 float ms=length(p-uMs)/uR.y;c+=vec3(.34,.40,.55)*uMsS*(exp(-ms*16.)*.10+exp(-ms*5.)*.022);
 vec3 mr=uLit*m.r+uLitH*m.g+uAmb*m.b;mr+=vec3(.30,.36,.52)*uMsS*(1.-m.a)*exp(-ms*4.)*.20;
 c=c*m.a+mr;
 if(uBl.z>.01){float b=length((p-uBl.xy)/uR.y*vec2(.8,1.));c+=vec3(.62,.58,1.)*uBl.z*((1.-m.a)*(.25+m.b*1.6)*exp(-b*b*16.)*1.7+exp(-b*3.)*.10);}
 o=vec4(c,m.a);}`;

/* ---------- 4. obraz ---------- */
/* tři programy z jednoho zdroje (NEBE, VODA, PLAZ): malé programy běží na kartě rychleji než jeden velký */
const OBRAZ = BARVY + `in vec2 uv; out vec4 o; uniform sampler2D uNe,uV,uPe,uOs; uniform vec4 uRoz,uTr,uVo,uVo2; uniform vec2 uCam,uSl,uMsA; uniform vec4 uMs; uniform vec3 uMfar,uMnear,uOst,uTyrk,uPis,uAmb; uniform float uT,uSr,uEl,uNoc,uDen,uOhs,uFlip; uniform vec4 uMaj,uOpar; uniform vec3 uOpB; uniform vec4 uVl,uCr[3]; uniform vec4 uOh; uniform vec2 uTex;
vec2 kn(vec2 p){return vec2((p.x-uOkno.x)/(uOkno.z-uOkno.x),(uOkno.w-p.y)/(uOkno.w-uOkno.y));}
vec3 ne(vec2 p,float l){return textureLod(uNe,kn(p),l).rgb;}
float ostrov(float x){return textureLod(uOs,vec2((x-uOkno.x)/(uOkno.z-uOkno.x),.5),0.).r;}
vec3 zem(vec2 p,float h){float k=nas((uR.y-p.y)/max(h,1.)),n=textureLod(uPe,p/vec2(190.,120.),0.).b*.7+textureLod(uPe,p/46.,0.).b*.5;vec3 b=uOst*(.62+.72*n)*(.85+.25*k);return mix(b,mix(uObz,uDol,.4),.20*(1.-k)*(1.-uNoc*.6)+.02);}
/* D = mikroplošky natočené přesně tak, aby odrazily světlo k oku */
float lesk(vec3 v,vec2 l,vec2 m,float s2){vec3 h=normalize(v+vec3(sin(l.x)*cos(l.y),sin(l.y),cos(l.x)*cos(l.y)));vec2 q=-h.xz/max(h.y,.04)-m;return exp(-dot(q,q)/(2.*s2))/(6.2832*s2);}
float breh(float x){return uR.x>0.?uRoz.y*.80+uRoz.y*.018*sin(x/uR.x*3.1+.6):0.;}
vec4 vl(vec4 a){return vec4((a.xyz-.5)*4.,a.w*a.w*4.);}
vec3 voda(vec2 p,float prid,float Ts){
 float dep=max((p.y-uR.y)/uR.z,.00025),az=(p.x-uR.x*.5)/uR.z,z=uVo.x/tan(dep),st=1./(sin(dep)*sin(dep)),bod=1./(uR.z*uRoz.z);
 vec2 X=vec2(az*z,z),dx=vec2(z*bod,0.),dy=vec2(az,1.)*uVo.x*st*bod;vec2 s=vec2(0.);float s2=0.,hh=0.;
 vec4 a;float L=uVo.y;a=vl(textureGrad(uV,(X+uT*vec2(.35,-1.)*uVo.w)/L,dx/L,dy/L));s+=a.xy;s2+=max(0.,a.w-dot(a.xy,a.xy)*.5);hh+=a.z;
 L=uVo.y*.291;vec2 Y=vec2(X.x*.88-X.y*.47,X.x*.47+X.y*.88),ex=vec2(dx.x*.88,dx.x*.47)/L,ey=vec2(dy.x*.88-dy.y*.47,dy.x*.47+dy.y*.88)/L;a=vl(textureGrad(uV,(Y+uT*vec2(-.2,-.62)*uVo.w)/L,ex,ey));s+=vec2(a.x*.88+a.y*.47,-a.x*.47+a.y*.88)*.62;s2+=max(0.,a.w-dot(a.xy,a.xy)*.5)*.38;hh+=a.z*.3;
 L=uVo.y*.083;if(abs(dy.y)>L*1.6)a=vec4(0.,0.,0.,.42);else a=vl(textureGrad(uV,(X.yx*vec2(1.,-1.)+uT*vec2(-.42,.16)*uVo.w)/L,dx.yx*vec2(1.,-1.)/L,dy.yx*vec2(1.,-1.)/L));s+=vec2(-a.y,a.x)*.40;s2+=max(0.,a.w-dot(a.xy,a.xy)*.5)*.16;
 /* poryvy: místy je hladina čeřená víc a míň */
 float por=.62+.75*textureLod(uPe,X/vec2(uVo.y*9.,uVo.y*16.)+uT*.004,0.).b;s*=uVo.z*por;s2=s2*uVo.z*uVo.z*por*por+.00006+uVo2.x*.00003;s.y+=prid;
 vec3 v=vec3(-sin(az)*cos(dep),sin(dep),-cos(az)*cos(dep)),n=normalize(vec3(-s.x,1.,-s.y));float cv=max(dot(n,v),.03);vec3 r=reflect(-v,n);r.y=abs(r.y)+.004;
 float er=asin(min(1.,r.y))+sqrt(s2)*.55,ar=atan(r.x,r.z);ar=az+clamp(ar-az,-.55,.55);vec2 q=vec2(uR.x*.5+ar*uR.z,uR.y-er*uR.z);
 float lod=log2(max(1.,sqrt(s2)*1.3*uR.z*uTex.x/(uOkno.z-uOkno.x)));vec3 ob=ne(q,lod);float oh=ostrov(q.x);if(oh>.5){float k=1.-ss(oh-2.-sqrt(s2)*uR.z*.4,oh+2.+sqrt(s2)*uR.z*.4,uR.y-q.y);ob=mix(ob,uOst*1.15,k*.92);}
 float F=.02+.98*pow(1.-cv,5.)/(1.+8.*sqrt(s2));F=mix(F,1.,ss(.02,.0,dep)*.25);
 F*=mix(1.,.74,uDen);vec3 tel=mix(uMfar*.42,uMnear*.58,ss(.0,.16,dep));tel+=uTyrk*(.30+.55*nas(hh*.9+.25))*uDen;
 vec3 c=mix(tel,ob,F);
 vec3 sv=vec3(0.);if(uVo2.y>.001)sv+=uSlC*lesk(v,uSl,s,s2)*uVo2.y*Ts;if(uMs.w>.01)sv+=vec3(.62,.70,.92)*lesk(v,uMsA,s,s2)*uMs.w*.034;if(uMaj.z>.01)sv+=vec3(1.,.82,.5)*lesk(v,uMaj.xy,s,s2*.5)*uMaj.z*.01;
 c+=min(sv*(.06+F),vec3(5.));
 /* bílé čepičky na otevřeném moři */
 if(uVo2.x>.5){float f=ss(.62,1.25,hh*uVo.z*3.4*por)*ss(.42,.62,texture(uPe,X/7.).r+texture(uPe,X/40.).b*.3);c=mix(c,(uDol*.5+uObz*.25+uAmb*.4),f*.62*ss(.004,.03,dep)*(1.-uNoc*.75));}
 return c;}
/* pláž: uVl = (dosah vody, semínko, mokro, síla pěny), uCr = přicházející hřebeny (vzdálenost od břehu, výška, semínko, pěna) */
vec3 plaz(vec2 p,vec2 pw,float Ts){
 float b=breh(p.x),H=uRoz.y;vec2 g=vec2(p.x-uR.x*.5,p.y*2.6)/H;g.x*=1.-.42*(p.y/H-.8);float sy=p.y;
 float sr=textureLod(uPe,vec2(p.x/H*1.1,uVl.y*.13),0.).b-.5,jed=textureLod(uPe,vec2(p.x/H*4.,uVl.y*.31),0.).b-.5,ce=b+uVl.x+(sr*.075+jed*.018)*H*nas(uVl.x/(H*.03)),vz=(ce-sy)/H,sk=0.;
 vec3 c=vec3(0.),zrc=vec3(0.);float F=0.;bool suchy=sy>b-H*.013,mokry=vz>-.0015;
 vec3 pB=(uDol*.40+uAmb*.36+vec3(.16)*uDen+uObz*.10)*(1.-uNoc*.35)+uSlC*uZar.x*.14+vec3(.010,.13,.20)*uNoc*(.15+.55*uVl.w);
 if(suchy){
  /* písek osvětlený nízkým sluncem: odvrácené svahy vlnek jsou ve stínu */
  vec2 e=vec2(0.,.004);float lo=1.2/uRoz.z;vec4 t1=textureLod(uPe,g*1.35,lo*.4),t2=textureLod(uPe,g*5.1+.3,lo*2.);vec2 t3=textureLod(uPe,(g-e)*1.35,lo*.4).ba;float t4=textureLod(uPe,(g-e)*5.1+.3,lo*2.).b;
  sk=((t1.a-t3.y)*.55+(t1.b-t3.x)*1.7+(t2.b-t4)*.5)*5.;vec4 t5=textureLod(uPe,g*13.,lo*2.6);float zr=t2.g+t5.g-1.;
  c=uPis*(.92+.15*clamp(sk,-1.,1.4)*(.35+uZar.x*.9)+zr*.34+(t1.b-.5)*.50);c+=uSlC*uPis*max(0.,sk)*uZar.x*.26;c*=1.-.38*ss(.84,1.02,p.y/H);
  /* zrcadlo mokrého písku */
  float mok=(1.-ss(-.012,.012,(sy-b-uVl.z-sr*.05*H)/H))*step(b-2.,sy);
  if(mok>.004||mokry){float dep=(p.y-uR.y)/uR.z;vec2 nk=(textureLod(uPe,g*2.3+uT*.002,1.).ba-.5)*.5;zrc=ne(vec2(p.x+nk.x*18.,2.*uR.y-p.y*1.06+nk.y*22.),3.2);F=.05+.95*pow(1.-sin(dep),7.);
   vec3 mp=mix(c*.46,zrc,F*.92);mp+=uSlC*uVo2.y*Ts*exp(-pow((p.x-uS.x)/H/.085,2.))*.16*(.6+.8*t2.b);c=mix(c,mp,mok*mix(.55,1.,ss(.10,.0,(sy-ce)/H)));}
 }
 float me=ss(-.0012,.0012,vz);
 if(mokry){
  float pod=ss(b-H*.012,b+H*.012,p.y);vec3 m=vec3(0.),w;float pe=0.;
  if(pod<.999||suchy){float pr=0.,pros=0.;for(int i=0;i<3;i++){vec4 k=uCr[i];if(k.y<=0.)continue;float y0=b-k.x*H,r=k.y*H*.011*(1.+1.6*nas(1.-k.x/.09));if(abs(p.y-y0)>r*4.+H*.03)continue;float w=textureLod(uPe,vec2(p.x/H*.55+k.z*.17,k.z*.37),0.).b-.5,y=y0-k.x*H*w*.5-w*H*.02,u=(p.y-y)/r;
    pr+=k.y*(exp(-u*u*.7)*.40*sign(u)*min(abs(u)*1.5,1.));pros+=exp(-pow(u-.4,2.)*1.2)*k.y;
    if(k.w>.01&&u<1.2){float la=textureLod(uPe,vec2(p.x/H*2.6+k.z,(p.y-y)/H*13.),1.).r,lm=ss(.50,.70,textureLod(uPe,vec2(p.x/H*.8+k.z*.7,.3),0.).b+k.w*.34);pe+=k.w*lm*(ss(-.95,.15,-abs(u+.15)+.1)*.95+step(u,0.)*exp(u*1.05)*ss(.34,.80,la)*.80);}}
   m=voda(pw,-pr,Ts);float mel=ss(.13,.0,(b-p.y)/H);m=mix(m,m*.62+uTyrk*.46*uDen+uPis*.10,mel*.62);m+=(uTyrk*1.1+uSlC*.16*uZar.x)*pros*.55*uDen;}
  w=m;if(pod>0.)w=mix(m,mix(mix(c*.60,m,.42),zrc*.95,F*.60),pod);
  if(vz<.30&&uVl.w>.01){float hl=textureLod(uPe,vec2(p.x/H*2.1,(p.y-uVl.x*.55)/H*5.6),.5).r,bl=textureLod(uPe,vec2(p.x/H*5.3,(p.y-uVl.x*.55)/H*13.),1.5).r,kr=ss(.0,.003,vz)*exp(-vz*75.),kra=ss(.62-.34*exp(-vz*20.),1.02-.22*exp(-vz*20.),hl*.85+bl*.50)*exp(-vz*15.)*.72;w=mix(w,pB,nas((kr*.95+kra)*uVl.w)*step(0.,vz));}
  w=mix(w,pB,nas(pe)*(1.-pod));c=mix(c,w,me);
 }else c*=1.-.35*ss(-.007,0.,vz)*uVl.w;
 if(uOh.z>.01){vec2 q=(p-uOh.xy)*vec2(1.,2.7)/H;float r=length(q)+.012;c+=vec3(1.,.36,.08)*uOh.z*(uPis*2.2+vec3(.050,.040,.030))*(.028/(r*r+.010))*(.72+.55*clamp(sk*sign(-q.y+.001),-1.,1.))*(1.-me*.6);}
 return c;}
void main(){vec2 s=vec2(uv.x,1.-uv.y)*uRoz.xy;if(uFlip>.5)s.x=uRoz.x-s.x;vec2 c0=vec2(uRoz.x*.5,uRoz.y*.8),q=s-c0;q=vec2(q.x*uTr.x+q.y*uTr.y,-q.x*uTr.y+q.y*uTr.x);vec2 p=q+c0-uTr.zw;vec3 c;float hor=(p.y-uR.y)*uRoz.z;

 #ifdef NEBE
 {vec4 n0=textureLod(uNe,kn(p),0.);c=n0.rgb;float Tm=n0.a;
  /* měsíc: srpek přivrácený ke slunci, zbytek kotouče v popelavém svitu */
  vec2 d=(p-uMs.xy)/uMs.z;float r=length(d);if(r<1.15&&uMs.w>.01){vec2 k=normalize(uS-uMs.xy);float a=dot(d,k),b=dot(d,vec2(-k.y,k.x)),w=sqrt(max(0.,1.-b*b)),h=ss(-.10,.10,a-w*.60),kr=1.-ss(1.-1.6/(uMs.z*uRoz.z),1.+.6/(uMs.z*uRoz.z),r),mo=textureLod(uPe,d*.16+.4,0.).b;
   c=mix(c,c*.55+vec3(.050,.060,.095)*(.6+.8*mo),kr*.75*uMs.w*Tm);c+=vec3(1.,.95,.82)*1.15*(.72+.5*mo)*h*kr*uMs.w*Tm;}
  /* slunce: u obzoru zploštělé a rozvlněné teplým vzduchem */
  float bl=nas(1.-(uR.y-p.y)/(uSr*2.4)),ch=ss(2.4,0.,uEl)*bl;vec2 e=p-uS;e.x+=(sin(p.y*.9+uT*5.)*1.1+sin(p.y*.31-uT*2.2)*.9)*ch;e.y/=1.-.24*ss(3.,0.,uEl);float rs=length(e)/uSr;
  if(rs<7.){float px=1./(uSr*uRoz.z),k=1.-ss(1.-px,1.+px,rs),mu=sqrt(max(0.,1.-rs*rs));vec3 jd=mix(uSlC*1.5,mix(vec3(1.,.93,.70),vec3(1.,.97,.88),ss(3.,9.,uEl))*2.1,.62+.26*mu)*(.92+.25*mu)*mix(vec3(1.),vec3(1.1,.80-.1*nas(e.y/uSr),.52),ss(4.,-.5,uEl));float Ts=.25+.75*Tm;Ts*=Ts;c=mix(c,jd,k*(.10+.90*Ts)*step(.02,uZar.x));c+=uSlC*(exp(-(rs-1.)*2.1)*.75+exp(-(rs-1.)*.70)*.20)*(1.-k)*uZar.x*(.12+.88*Ts)*step(1.-px,rs);
   float hk=(uR.y-(uS.y-uSr*.76))/uSr;if(hk>0.&&hk<.18&&rs<1.02)c=mix(c,vec3(.12,1.3,.35),.85*k);}
  float oh=ostrov(p.x);if(oh>.4){float k=ss(-.7,.7,(oh-(uR.y-p.y))*uRoz.z);c=mix(c,zem(p,oh),k);c+=uSlC*uZar.x*.20*k*(1.-ss(0.,2.4,(oh-(uR.y-p.y))*uRoz.z*.5))*exp(-abs(p.x-uS.x)/uRoz.y*1.6);}
 }
 #else
 if(hor<.5)discard;{float Ts=textureLod(uNe,kn(vec2(uS.x,min(uS.y,uR.y-3.))),1.5).a;Ts=.06+.94*Ts*Ts;
  #ifdef PLAZ
  vec2 f=s-vec2(uCam.x,uCam.y*.5);if(f.y>breh(f.x)-uRoz.y*.17)c=plaz(f,p,Ts);else c=voda(p,0.,Ts);
  #else
  c=voda(p,0.,Ts);
  #endif

  if(hor<3.5)c=mix(ne(vec2(p.x,uR.y-1.5),1.5),c,.45+.55*ss(0.,3.5,hor));}
 #endif
 if(uOpar.x>.005){float d=(p.y-uR.y)/uRoz.y,n=textureLod(uPe,vec2(p.x/uRoz.y*.22+uT*.0016,d*.9+.2),0.).b*.65+textureLod(uPe,vec2(p.x/uRoz.y*.55-uT*.0025,d*2.3+.6),0.).b*.5;c=mix(c,uOpB,nas(uOpar.x*(exp(-pow((d-.012)/.028,2.))*.85+exp(-pow((d-.075)/.055,2.))*.6)*ss(.22,.75,n)*1.5));}
 {vec2 q=vec2(uv.x-.5,(.45-uv.y)*uRoz.y/uRoz.x)*uRoz.x;float m=min(uRoz.x,uRoz.y)*.35,k=nas((length(q)-m)/(length(uRoz.xy)*.62-m));c*=1.-.62*k*k*(1.6-.6*k);}   /* vinětace */
 c=max(c,0.);float mx=max(c.r,max(c.g,c.b));if(mx>.78){float k=.78+.22*(1.-exp(-(mx-.78)/.42));c=c*(k/mx)+vec3(1.,.93,.80)*max(0.,mx-1.)*.09;}
 c=pow(min(c,1.),vec3(1./2.2));float zn=fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(fract(uT)*32.)*5.588,vec2(.06711056,.00583715))));o=vec4(c+(zn-.5)/200.,1.);}`;

const HVEZDY_V = HL + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aB; uniform vec4 uRoz,uTr,uStr,uOkno; uniform vec3 uR; uniform float uT,uSila,uFlip,uOdr; uniform sampler2D uNe; out vec4 b; out float os;
void main(){vec2 p=uStr.xy+vec2(aP.x*uStr.z-aP.y*uStr.w,aP.x*uStr.w+aP.y*uStr.z);float vy=uR.y-p.y;vec2 k=vec2((p.x-uOkno.x)/(uOkno.z-uOkno.x),(uOkno.w-p.y)/(uOkno.w-uOkno.y));float T=textureLod(uNe,k,0.).a,e=vy/uR.z;
 float a=aB.a*uSila*T*T*(1.-.86*exp(-e*13.))*(.74+.26*sin(uT*aP.w+aP.x)*(1.+exp(-e*9.)));if(uOdr>0.){a*=uOdr*(.55+.45*sin(uT*1.7+aP.y));p.y=2.*uR.y-p.y;p.x+=sin(uT*.8+p.y*.05)*2.;}
 vec2 c0=vec2(uRoz.x*.5,uRoz.y*.8),q=p+uTr.zw-c0;q=vec2(q.x*uTr.x-q.y*uTr.y,q.x*uTr.y+q.y*uTr.x)+c0;if(uFlip>.5)q.x=uRoz.x-q.x;bool pryc=vy<1.||!(a>.02);gl_Position=pryc?vec4(2.,2.,2.,1.):vec4(q.x/uRoz.x*2.-1.,1.-q.y/uRoz.y*2.,0.,1.);
 gl_PointSize=pryc?1.:clamp((aP.z*1.9+a*2.2)*uRoz.z,2.,14.);os=mix(1.1,5.5,ss(2.5,8.,gl_PointSize));b=vec4(aB.rgb,a);}`;
const HVEZDY_F = HL + `in vec4 b; in float os; out vec4 o; void main(){vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);o=vec4(b.rgb*b.a*(exp(-r*os)*1.1+exp(-r*18.)*.6)*step(r,1.3),0.);}`;

const lin = c => c.map(v => Math.pow(Math.max(0, v) / 255, 2.2));
window.ZAPAD_GL = function (cv, jen) {
  const g = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!g) return null;
  { const e = g.getExtension('WEBGL_debug_renderer_info'), r = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''); if (!jen && /llvmpipe|softpipe|swiftshader|software|basic render/i.test(r)) return null; }
  if (!g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float')) return null;
  const an = g.getExtension('EXT_texture_filter_anisotropic'), par = g.getExtension('KHR_parallel_shader_compile');
  const preloz = (v, f) => { const p = g.createProgram(); for (const [t, z] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const s = g.createShader(t); g.shaderSource(s, z); g.compileShader(s); g.attachShader(p, s); } g.linkProgram(p); return p; };
  const zdroje = { sum3: [VS, SUM3], vlny: [VS, VLNY], pena: [VS, PENA], mraky: [VS, MRAKY], paprsky: [VS, PAPRSKY], nebe: [VS, NEBE], obrNEBE: [VS, HL + '#define NEBE\n' + OBRAZ], obrVODA: [VS, HL + OBRAZ], obrPLAZ: [VS, HL + '#define PLAZ\n' + OBRAZ], hvezdy: [HVEZDY_V, HVEZDY_F] };
  const P = {}, zacniPreklad = k => { if (!P[k]) P[k] = { p: preloz(...zdroje[k]), u: null }; };
  /* překlad programů trvá při první návštěvě i několik vteřin. Dokud běží, čeká na kartu i každé 2D plátno, proto se spouští
     až v kroku načítání, kdy nikdo jiný nekreslí: naráz, když to prohlížeč umí na pozadí, jinak po jednom s nádechem mezi nimi */
  async function prelozVse(nejdele) {
    const od = performance.now(), nadech = ms => new Promise(o => setTimeout(o, ms));
    if (par) { for (const k in zdroje) zacniPreklad(k); while (!ztraceno && performance.now() - od < nejdele && !Object.values(P).every(o => g.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR))) await nadech(30); }
    else for (const k in zdroje) { if (ztraceno) return; zacniPreklad(k); g.getProgramParameter(P[k].p, g.LINK_STATUS); await nadech(0); }
  }
  const chyba = k => { const s = g.getAttachedShaders(P[k].p).map(x => g.getShaderInfoLog(x)).filter(Boolean).join('\n'); return new Error('Shader ' + k + ': ' + (s || g.getProgramInfoLog(P[k].p))); };
  const U = {}; let akt = null;
  const zac = k => { akt = P[k]; g.useProgram(akt.p); if (!akt.u) { akt.u = {}; const n = g.getProgramParameter(akt.p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = g.getActiveUniform(akt.p, i), j = a.name.replace('[0]', ''); akt.u[j] = { l: g.getUniformLocation(akt.p, a.name), t: a.type }; } } };
  const u = (j, ...v) => { const o = akt.u[j]; if (!o) return; const a = v.length === 1 && v[0].length ? v[0] : v; if (o.t === g.FLOAT) g.uniform1f(o.l, a[0]); else if (o.t === g.FLOAT_VEC2) g.uniform2fv(o.l, a); else if (o.t === g.FLOAT_VEC3) g.uniform3fv(o.l, a); else g.uniform4fv(o.l, a); };
  const tex = (j, t, n, druh = g.TEXTURE_2D) => { const o = akt.u[j]; if (!o) return; g.activeTexture(g.TEXTURE0 + n); g.bindTexture(druh, t); g.uniform1i(o.l, n); };
  const fb = g.createFramebuffer(); g.bindVertexArray(null); const prazdne = g.createVertexArray();
  const textura = (w, h, f = g.RGBA16F, mip = false, opak = g.CLAMP_TO_EDGE) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, opak); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, opak); t.w = w; t.h = h; return t; };
  const do_ = (t, x = 0, y = 0, w = t.w, h = t.h) => { g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, t.w, t.h); if (h !== t.h) { g.enable(g.SCISSOR_TEST); g.scissor(x, y, w, h); } else g.disable(g.SCISSOR_TEST); };
  const kresli = () => { g.bindVertexArray(prazdne); g.drawArrays(g.TRIANGLES, 0, 3); };
  let T3, TV, TP, TM = [], TPa, TN, TMl = null, TO = null, R = null, hotovo = false, pruh = 0, prvni = true, jedna = true, posl = null, bufH = null, vaoH = null, pocH = 0, zmraz = null, ztraceno = false; let lichy = 0; const PRUHU = 36;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ztraceno = true; });

  function zaklady() {                       // jednou: šumy a vlny; počítá je karta, trvá to pár milisekund
    for (const k in zdroje) zacniPreklad(k); for (const k in P) if (!g.getProgramParameter(P[k].p, g.LINK_STATUS)) throw chyba(k);
    const n = 64; T3 = g.createTexture(); g.bindTexture(g.TEXTURE_3D, T3); g.texStorage3D(g.TEXTURE_3D, 7, g.RGBA8, n, n, n); for (const [k, v] of [[g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT], [g.TEXTURE_WRAP_R, g.REPEAT]]) g.texParameteri(g.TEXTURE_3D, k, v);
    zac('sum3'); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.disable(g.SCISSOR_TEST); g.viewport(0, 0, n, n); for (let z = 0; z < n; z++) { g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, T3, 0, z); u('uZ', (z + .5) / n); kresli(); } g.bindTexture(g.TEXTURE_3D, T3); g.generateMipmap(g.TEXTURE_3D);
    TV = textura(512, 512, g.RGBA8, true, g.REPEAT); zac('vlny'); do_(TV); kresli(); g.bindTexture(g.TEXTURE_2D, TV); g.generateMipmap(g.TEXTURE_2D); if (an) g.texParameterf(g.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    TP = textura(512, 512, g.RGBA8, true, g.REPEAT); zac('pena'); do_(TP); kresli(); g.bindTexture(g.TEXTURE_2D, TP); g.generateMipmap(g.TEXTURE_2D); if (an) g.texParameterf(g.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    TPa = textura(384, 160, g.RGBA16F); hotovo = true;
  }
  const VODA = {   // výška oka (m), délka vln (m), sklon, rychlost | čepičky, lesk
    prib: [2.6, 9, .27, 1, 0], klid: [2.4, 6, .085, .5, 0], utes: [22, 34, .33, 3.2, 1], vlnobiti: [3.4, 12, .25, 1.5, 0], zrcadlo: [1.8, 5, .013, .3, 0] };
  /* rozvržení: {W, H, hY, ppd, dpr, voda, plaz, hvezdy, C, mlecna, ostrov(x), pocasi, seminko, bourka} */
  function rozvrz(r) {
    const okr = Math.max(r.W, r.H) * (r.voda === 'vlnobiti' ? .07 : .03), okno = [-okr, -okr, r.W + okr, r.hY], sir = Math.round(Math.min(1536, Math.max(560, (okno[2] - okno[0]) * Math.min(1, r.dpr * .85)))), vys = Math.max(64, Math.round(sir * (okno[3] - okno[1]) / (okno[2] - okno[0])));
    cv.width = Math.round(r.W * r.dpr); cv.height = Math.round(r.H * r.dpr); const jina = !TN || TN.w !== sir || TN.h !== vys; if (!hotovo) zaklady();
    if (jina) { for (const t of TM.concat(TN || [])) g.deleteTexture(t); TM = [0, 1, 2].map(() => textura(sir, vys, g.RGBA16F, true)); TN = textura(sir, vys, g.RGBA16F, true); }
    R = Object.assign({}, r, { okno }); if (r.jenOstrost && !jina) return; prvni = true;
    if (r.jenOstrost) return;
    { const n = 1024, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r.ostrov(okno[0] + (okno[2] - okno[0]) * (i + .5) / n); if (TO) g.deleteTexture(TO); TO = g.createTexture(); g.bindTexture(g.TEXTURE_2D, TO); g.texStorage2D(g.TEXTURE_2D, 1, g.R16F, n, 1); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, n, 1, g.RED, g.FLOAT, d); for (const [k, v] of [[g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); }
    if (TMl) g.deleteTexture(TMl); TMl = g.createTexture(); g.bindTexture(g.TEXTURE_2D, TMl); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, r.mlecna); for (const [k, v] of [[g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    { const d = new Float32Array(r.hvezdy.length * 8); r.hvezdy.forEach((h, i) => { d.set([h.x, h.y, h.s, h.f, ...lin(h.c), h.b], i * 8); }); pocH = r.hvezdy.length; if (!bufH) { bufH = g.createBuffer(); vaoH = g.createVertexArray(); g.bindVertexArray(vaoH); g.bindBuffer(g.ARRAY_BUFFER, bufH); for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, i * 16); } } g.bindVertexArray(vaoH); g.bindBuffer(g.ARRAY_BUFFER, bufH); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW); }
  }
  function mrakyPruh(K, od, kolik) {         // rozpočítané mraky: poloha slunce i čas platí pro celý průchod
    zac('mraky'); tex('uN', T3, 0, g.TEXTURE_3D); const o = R.okno, z = zmraz, sir = 1 / (R.ppd * 57.2958), PO = { jasno: [0, 0, .85, 0], polo: [.60, .75, .7, 0], bourka: [.52, .35, .5, 1] }[R.pocasi];
    u('uOkno', o); u('uR', R.W, R.hY, R.ppd * 57.2958); u('uSl', z.sl); u('uPosun', z.posun); u('uPoc', PO); u('uT', z.t); u('uBod', (o[2] - o[0]) / TN.w * sir); u('uBour', R.bourka);
    do_(TM[2], 0, od, TN.w, kolik); kresli(); g.disable(g.SCISSOR_TEST);
  }
  function obnovMraky(K) {
    const novy = () => { zmraz = { sl: [K.slA[0], Math.max(-.045, K.slA[1])], t: K.t, posun: [R.seminko[0] - K.t * .0065, R.seminko[1] - K.t * .0012] }; };
    const hotov = () => { TM.push(TM.shift()); g.bindTexture(g.TEXTURE_2D, TM[1]); g.generateMipmap(g.TEXTURE_2D); zac('paprsky'); tex('uM', TM[1], 0); u('uOkno', R.okno); u('uS', K.sl[0], Math.min(K.sl[1], R.hY + R.ppd * .4)); u('uT', K.t); u('uFan', K.vejir); do_(TPa); kresli(); };
    if (zmraz && Math.abs(zmraz.sl[1] - Math.max(-.045, K.slA[1])) > .035) prvni = true;   // posunul se čas: hned všechno znovu
    if (prvni) { prvni = false; jedna = true; pruh = 0; novy(); mrakyPruh(K, 0, TN.h); hotov(); return; }
    if (!pruh) novy(); const v = Math.ceil(TN.h / PRUHU); mrakyPruh(K, pruh * v, Math.min(v, TN.h - pruh * v)); if (++pruh >= PRUHU || pruh * v >= TN.h) { pruh = 0; hotov(); jedna = false; }
  }
  function snimek(K) {
    if (ztraceno || !R) return false; posl = K; g.disable(g.BLEND); obnovMraky(K); obrazek(K); return true;
  }
  function spolecne(K) {
    u('uR', R.W, R.hY, R.ppd * 57.2958); u('uOkno', R.okno); u('uZen', lin(K.zen)); u('uHor', lin(K.hor)); u('uDol', lin(K.dol)); u('uObz', lin(K.obz)); u('uSlC', lin(K.slC)); u('uS', K.sl); u('uZar', K.zar); u('uT', K.t % 3600); u('uNoc', K.noc); u('uAmb', lin(K.amb));
  }
  function obrazek(K) {
    if (jedna || pruh < 2 || K.blesk[2] > .01 || !(lichy++ & 1)) {   // nebe se mění pomalu, stačí ob snímek
    zac('nebe'); spolecne(K); tex('uM0', TM[jedna ? 1 : 0], 0); tex('uM1', TM[1], 1); tex('uP', TPa, 2); tex('uMl', TMl, 3); u('uK', pruh / PRUHU); u('uLit', lin(K.lit)); u('uLitH', lin(K.litH)); u('uNoc', Math.max(0, (K.noc - .3) / .7)); u('uMlP', R.C[0], R.C[1], K.otoceni, R.H); u('uBl', K.blesk); u('uMs', K.mesic[0], K.mesic[1]); u('uMsS', K.mesicSila * K.noc); do_(TN); kresli(); g.bindTexture(g.TEXTURE_2D, TN); g.generateMipmap(g.TEXTURE_2D); }
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, cv.width, cv.height); const V = VODA[R.voda], tr = [Math.cos(K.naklon), Math.sin(K.naklon), K.posun[0], K.posun[1]], roz = [R.W, R.H, R.dpr, 0];
    /* vodorovný řez u obzoru; na lodi se obzor naklání, tam se oba kusy překryjí */
    const nakl = Math.abs(Math.sin(K.naklon)) * R.W * .55 + Math.abs(K.posun[1]) + 3, ry = y => Math.round(cv.height * (1 - y / R.H));
    g.enable(g.SCISSOR_TEST); for (const [cast, y0, y1] of [['obrNEBE', 0, R.hY + nakl], [R.plaz ? 'obrPLAZ' : 'obrVODA', R.hY - nakl, R.H]]) { g.scissor(0, Math.max(0, ry(y1)), cv.width, ry(y0) - Math.max(0, ry(y1)));
    zac(cast); spolecne(K); tex('uNe', TN, 0); tex('uV', TV, 1); tex('uPe', TP, 2); tex('uOs', TO, 3); u('uRoz', roz); u('uTr', tr); u('uVo', V[0], V[1], V[2] * (.8 + .35 * K.zdvih), V[3] * (K.pomalu ? .3 : 1)); u('uVo2', V[4], K.lesk, R.plaz ? 1 : 0, 0); u('uCam', K.cam); u('uSl', K.slA); u('uMsA', K.mesicA); u('uMs', K.mesic[0], K.mesic[1], K.mesic[2], K.mesicSila); u('uMfar', lin(K.mFar)); u('uMnear', lin(K.mNear)); u('uOst', lin(K.ostrovC)); u('uTyrk', K.tyrkys); u('uPis', lin(K.pisek)); u('uSr', K.sr); u('uEl', K.el); u('uDen', K.den); u('uFlip', K.flip ? 1 : 0); u('uMaj', K.majak); u('uOpar', K.opar, 0, 0, 0); u('uOpB', lin(K.oparC)); u('uVl', K.vl); u('uCr', K.hrebeny); u('uOh', K.ohen); u('uTex', TN.w, TN.h); kresli(); } g.disable(g.SCISSOR_TEST);
    if (K.hvezdy > .01) { zac('hvezdy'); tex('uNe', TN, 0); u('uRoz', roz); u('uTr', tr); u('uStr', R.C[0], R.C[1], Math.cos(K.otoceni), Math.sin(K.otoceni)); u('uOkno', R.okno); u('uR', R.W, R.hY, R.ppd * 57.2958); u('uT', K.t % 3600); u('uSila', K.hvezdy); u('uFlip', K.flip ? 1 : 0); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.bindVertexArray(vaoH); u('uOdr', 0); g.drawArrays(g.POINTS, 0, pocH); if (R.voda === 'zrcadlo') { u('uOdr', .5); g.drawArrays(g.POINTS, 0, pocH); } g.disable(g.BLEND); }
  }
  return { rozvrz, snimek, znovu: () => { if (posl && !ztraceno && R) obrazek(posl); }, mrakyZnovu: () => { prvni = true; }, prelozVse, over: zaklady, ztraceno: () => ztraceno, lin };
};
})();
