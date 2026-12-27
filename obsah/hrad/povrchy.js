/* Kamenný pán – povrchy: shadery staveb, terénu, stromů, trávy, vody a závěrečného obrazu.
   Zásady kvůli rychlosti: stíny porovnává karta (sampler2DShadow), barva terénu je předem upečená do textury,
   obraz se počítá v menším rozlišení a nakonec se doostří na celé plátno. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};

  // společné úryvky three.js: kreslí se do mezitextury, proto si tónování a převod barev děláme sami
  function kousky(THREE) {
    const C = THREE.ShaderChunk;
    C.tonemapping_fragment = '{ vec3 c=gl_FragColor.rgb*1.9; c=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*c; c=(c*(c+0.0245786)-0.000090537)/(c*(0.983729*c+0.4329510)+0.238081); gl_FragColor.rgb=clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*c,0.,1.); }';
    C.colorspace_fragment = 'gl_FragColor.rgb=mix(pow(gl_FragColor.rgb,vec3(0.41666))*1.055-0.055,gl_FragColor.rgb*12.92,vec3(lessThanEqual(gl_FragColor.rgb,vec3(0.0031308))));';
    C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,pow(fogColor,vec3(.4545)),smoothstep(fogNear,fogFar,vFogDepth));\n#endif';
  }
  const STIN = `
    float getShadow(sampler2D nic,vec2 vel,float bias,float r,vec4 c){ c.xyz/=c.w; c.z+=bias; vec2 k=abs(c.xy-.5)*2.; float o=max(k.x,k.y); float s=1.;
      if(o<1.&&c.z<=1.){ vec2 t=1./vel;
      #ifdef STIN9
        s=0.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++) s+=texture(uStin,vec3(c.xy+vec2(i,j)*t*1.35,c.z)); s/=9.;
      #else
        s=(texture(uStin,vec3(c.xy+vec2(.35,1.05)*t,c.z))+texture(uStin,vec3(c.xy+vec2(-1.05,.35)*t,c.z))+texture(uStin,vec3(c.xy+vec2(-.35,-1.05)*t,c.z))+texture(uStin,vec3(c.xy+vec2(1.05,-.35)*t,c.z)))*.25;
      #endif
        s=mix(s,1.,smoothstep(.9,1.,o)); }
      return s*(1.-vMr); }`;
  const VS0 = `#include <common>
    precision highp sampler2DArray; uniform sampler2DArray uPole; uniform sampler2D uVyska; uniform float uCas,uMraky; varying float vMr;
    float mrakV(vec2 p){ if(p.x<-500.) return 0.; p=p*.052+uCas*vec2(.036,.013); float a=sin(p.x+1.7*sin(p.y*.63+.4))+sin(p.y*1.31+1.3*sin(p.x*.71))+.5*sin(p.x*2.3-p.y*1.9); return uMraky*smoothstep(.1,1.1,a); }`;
  const FS0 = `#include <common>
    precision highp sampler2DArray; precision highp sampler2DShadow; uniform sampler2DArray uPole,uNorm; uniform sampler2DShadow uStin; uniform float uSnih,uMokro,uNoc,uRezim,uCas; uniform vec3 uObl; varying float vMr;`;

  /* ---------- stavby ---------- */
  const zemV = V => `textureLod(uVyska,(vSP.xz+.5)/${V}.,0.).r`;
  const BARVA = ['#include <color_vertex>', '#ifdef USE_COLOR_ALPHA\n vColor=vec4(color.rgb*color.rgb*2.,1.);\n#else\n#include <color_vertex>\n#endif'];
  const VS_ST = V => t => t.replace(...BARVA).replace('#include <common>', VS0 + '\ninvariant gl_Position; attribute vec3 aV; varying vec3 vV; varying vec2 vUs; varying vec3 vSP; varying vec3 vSN; varying float vZe;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vSP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      #else
      vSP=(modelMatrix*vec4(position,1.)).xyz;
      #endif
      vV=vec3(aV.x,aV.y/255.,aV.z*.01); vUs=uv; vSN=normalize(mat3(modelMatrix)*normal); vMr=mrakV(vSP.xz); vZe=${zemV(V)};`);
  const PRO_ST = 'varying vec3 vV; varying vec2 vUs; varying vec3 vSP; varying vec3 vSN; varying float vZe;';
  const RELIEF = `#ifdef RELIEF
      { vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vUs),s1=dFdy(vUs); vec3 a=cross(q1,normal),b=cross(normal,q0),T=a*s0.x+b*s1.x,Bt=a*s0.y+b*s1.y; float d=max(dot(T,T),dot(Bt,Bt)); if(d>0.){ vec2 nn=(texture(uNorm,vec3(vUs,vrs)).xy*2.-1.)*SILA; float s=inversesqrt(d); normal=normalize(normal*sqrt(max(.05,1.-dot(nn,nn)))+T*(nn.x*s)+Bt*(nn.y*s)); } }
    #endif`;
  const FS_ST = t => t.replace('#include <common>', FS0 + PRO_ST)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float vrs=floor(vV.x+.5); vec4 tx=texture(uPole,vec3(vUs,vrs)); diffuseColor.rgb*=tx.rgb*1.24;
      float ps=1.-clamp(vV.y,0.,1.), kamen=(vrs>2.5&&vrs<4.5)?1.:0.; vec3 mk=texture(uPole,vec3(vUs*.19+.37,10.)).rgb; diffuseColor.rgb*=.80+.42*mk.g;
      if(ps>.06){ vec3 kz=texture(uPole,vec3(vUs*.8,10.)).rgb;
        diffuseColor.rgb*=1.-kz.r*smoothstep(.12,.6,ps)*.78; diffuseColor.rgb*=1.-smoothstep(.62-ps*.34,.66-ps*.3,kz.b)*smoothstep(.3,.7,ps)*kamen*.55;
        float me=smoothstep(.62-ps*.42,.72-ps*.32,kz.g)*smoothstep(.08,.45,ps)*(vV.x>.5?1.:0.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.15,.045)*(tx.g*1.3),me*.72); }
      #ifdef ZEM
      float hz=vSP.y-vZe, sp0=smoothstep(.62,-.02,hz+(mk.b-.5)*.7); if(vV.z<.3){ diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.55,.44),sp0*.85); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.125,.04)*(tx.g*1.2),kamen*smoothstep(.95,.1,hz)*smoothstep(.5,.66,mk.g)*.5); diffuseColor.rgb*=mix(.58,1.,smoothstep(-.05,.5,hz)); }
      #endif
      diffuseColor.rgb*=1.-uMokro*.30;
      float sn=smoothstep(.34,.62,vSN.y+(mk.b-.5)*.22+(tx.g-.75)*.25)*min(1.,uSnih*1.06); if(vrs!=11.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.96)*(.9+.1*tx.g),sn*(vV.z>.3?0.:1.));
      if(uRezim>.5&&uRezim<1.5){ float g=dot(diffuseColor.rgb,vec3(.3,.6,.1)); vec3 b=vV.y>.7?mix(vec3(.85,.72,.12),vec3(.12,.62,.2),(vV.y-.7)/.3):mix(vec3(.85,.08,.05),vec3(.85,.72,.12),clamp((vV.y-.25)/.45,0.,1.)); diffuseColor.rgb=mix(vec3(g),b,.72);}
      if(uRezim>1.5){ float g=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(g*1.1),.75);}`)
    .replace('#include <normal_fragment_maps>', RELIEF.replace('SILA', '1.15'))
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(vV.z>1.5) totalEmissiveRadiance+=vec3(1.,.36,.08)*(.7+.25*sin(uCas*9.+vSP.x*3.)+uNoc); else if(vV.z>.3) totalEmissiveRadiance+=vec3(1.,.58,.2)*uNoc*vV.z*1.25;')
    .replace('#include <opaque_fragment>', `{ float f=1.-max(0.,dot(normalize(vViewPosition),normal)); f*=f; outgoingLight+=uObl*f*(vV.z>.9&&vV.z<1.1?.34:uMokro*.055*smoothstep(.3,.8,vSN.y)); }
      #include <opaque_fragment>`);

  /* ---------- stromy ---------- */
  const VS_STR = t => t.replace(...BARVA).replace('#include <common>', VS0 + '\nattribute vec3 aV; varying vec3 vV; varying vec2 vUs; varying vec3 vSP; varying vec3 vSN; varying float vHa; uniform float uVitr,uList;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vV=vec3(aV.x,aV.y/255.,aV.z*.01); vUs=uv; vSN=normal; mat4 iM=instanceMatrix; vec2 iP=vec2(iM[3].x,iM[3].z); vHa=iP.x<-500.?0.:fract(sin(dot(floor(iP*3.),vec2(12.99,78.23)))*43758.5); vMr=mrakV(iP); if(iP.x<-500.) iP=vec2(0.);
      #ifdef LISTI
      vec3 str=vec3(0.,1.55,0.); transformed=str+(transformed-str)*uList;
      #endif
      float oh=max(0.,transformed.y-.6)*.035*uVitr; transformed.x+=sin(uCas*1.3+iP.x*.35+iP.y*.2)*oh; transformed.z+=cos(uCas*1.1+iP.y*.31)*oh*.7;
      #ifdef ALFA
      transformed+=normal*sin(uCas*3.1+position.x*9.+position.z*7.+iP.x)*.016*uVitr;
      #endif
      vSP=transformed;`);
  const ALFA = `float al=tx.a; { vec2 dx=dFdx(vUs)*512.,dy=dFdy(vUs)*512.; al*=1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.24; } al=clamp((al-.5)/max(fwidth(al),.02)+.5,0.,1.); if(al<.1) discard;`;
  const FS_STR = t => t.replace('#include <common>', FS0 + 'varying vec3 vV; varying vec2 vUs; varying vec3 vSP; varying vec3 vSN; varying float vHa; uniform vec3 uKor; uniform float uPodz;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float vrs=floor(vV.x+.5); vec4 tx=texture(uPole,vec3(vUs,vrs));
      #ifdef ALFA
      ${ALFA}
      #endif
      diffuseColor.rgb*=tx.rgb*1.3;
      #ifdef LISTI
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1)))*vec3(1.05,1.02,.80),.30); diffuseColor.rgb*=uKor*mix(vec3(1.),mix(vec3(1.22,.62,.45),vec3(1.1,1.12,.7),fract(vHa*7.)),uPodz*vHa)*mix(vec3(.86,.94,.80),vec3(1.10,1.04,.86),vHa);
      #else
      diffuseColor.rgb*=.84+.32*vHa;
      #endif
      diffuseColor.rgb*=1.-uMokro*.2; float sn=smoothstep(.28,.62,vSN.y+(tx.g-.6)*.6)*min(1.,uSnih*1.06); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.96),sn);
      if(uRezim>.5){ float g=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(g*1.1),.75);}`)
    .replace('#include <normal_fragment_begin>', '#ifdef ALFA\n vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;\n#else\n#include <normal_fragment_begin>\n#endif')
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef ALFA\n gl_FragColor.a=al;\n#endif');

  /* ---------- vzdálené stromy: obrázek modelu vyfocený z úhlu kamery (atlas 5 druhů × 2 natočení) ---------- */
  const DALNE = { vs: N => `#include <common>
      attribute vec4 iT; attribute vec2 iD; uniform vec3 uPr,uNa,uKm; uniform float uBl,uCas,uVitr,uMraky,uPodz; uniform sampler2D uOkoli; varying vec2 vQ; varying vec3 vTon; varying float vFogDepth;` + VS0.slice(VS0.indexOf('float mrakV')) + `
      void main(){ vec3 s=iT.xyz+vec3(0.,1.3*iT.w,0.); float r=distance(uKm,s)<uBl?0.:1.65*iT.w, h=fract(iD.y*.5), v=position.y*.5+.5; vec3 p=s+(uPr*position.x+uNa*position.y)*r; p.xz+=vec2(sin(uCas*1.3+iT.x*.35+iT.z*.2),cos(uCas*1.1+iT.z*.31))*v*.05*uVitr;
        vQ=(vec2(iD.x,floor(mod(iD.y,2.)))+vec2(position.x*.5+.5,v))/vec2(5.,2.); float les=textureLod(uOkoli,iT.xz/${N}.,0.).g; vec3 li=mix(vec3(1.),vec3(1.28,1.10,1.08),h)*mix(vec3(1.),mix(vec3(1.22,.62,.45),vec3(1.1,1.12,.7),fract(h*7.)),uPodz*h); vec3 je=vec3(.86+.36*h); vTon=pow((iD.x<.5?je:li)*(1.-mrakV(iT.xz)*.62)*mix(1.,mix(.42,1.06,smoothstep(.12,.75,v)),les),vec3(.4545));
        vec4 m=viewMatrix*vec4(p,1.); vFogDepth=-m.z; gl_Position=projectionMatrix*m; }`,
    fs: `uniform sampler2D uAt; uniform vec3 fogColor; uniform float fogNear,fogFar; varying vec2 vQ; varying vec3 vTon; varying float vFogDepth;
      void main(){ vec4 t=texture2D(uAt,vQ); if(t.a<.1) discard; vec3 c=t.rgb/t.a*vTon; c=mix(c,pow(fogColor,vec3(.4545)),smoothstep(fogNear,fogFar,vFogDepth)); vec2 dx=dFdx(vQ)*vec2(1280.,512.),dy=dFdy(vQ)*vec2(1280.,512.); float a=t.a*(1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.16); gl_FragColor=vec4(c,clamp((a-.45)/max(fwidth(a),.05)+.5,0.,1.)); }`,
    // stín stromu: jeden čtverec natočený ke slunci s obrysem koruny
    stinVs: `attribute vec4 iT; attribute vec2 iD; uniform vec3 uS; uniform float uList; varying vec3 vT; void main(){ vec3 a=normalize(cross(vec3(0.,1.,0.),uS)),b=cross(uS,a); float r=1.25*iT.w; vec3 p=iT.xyz+vec3(0.,(iD.x<.5?1.22:iD.x>3.5?.2:1.45)*iT.w,0.)-uS*.32*iT.w+(a*position.x+b*position.y)*r; vT=vec3(position.xy,iD.x>.5&&uList<.5?9.:iD.x); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    stinFs: `varying vec3 vT; void main(){ vec2 q=vT.xy; float u=atan(q.y,q.x),l=length(q)*1.25, z=.07*sin(u*9.)+.05*sin(u*17.+1.); if(vT.z>8.){ if(abs(q.x+.12*sin(q.y*9.))>.07&&abs(abs(q.x)-(q.y+.2)*.6)>.05) discard; } else if(vT.z<.5){ if(abs(q.x)*1.25>(1.-q.y)*.47+z*.6||q.y<-.92) discard; } else if(l>(vT.z>3.5?.42:vT.z>2.5?.66:vT.z>1.5?.80:.98)+z) discard; gl_FragColor=vec4(1.); }` };

  /* ---------- tráva a květy: poloha z terénu, barva z upečené země ---------- */
  const VS_TR = (N, V) => t => t.replace('#include <common>', VS0 + '\nattribute vec4 iT; varying vec2 vUs; varying vec3 vBa; varying float vDr; uniform sampler2D uZem,uZem2; uniform float uVitr,uTrD,uSnih; float hv(vec2 p){ return textureLod(uVyska,(p+.5)/' + V + '.,0.).r; }')
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(normal.x*.25,1.,normal.z*.25));')
    .replace('#include <begin_vertex>', `vUs=uv; vDr=floor(iT.w); float vel=fract(iT.w)*2.; vec2 zu=iT.xy/${N}.; vec4 za=textureLod(uZem,zu,1.),zv=textureLod(uZem2,zu,1.); vBa=za.rgb*za.rgb;
      vel*=(1.-smoothstep(.68,1.,distance(cameraPosition,vec3(iT.x,0.,iT.y))/uTrD))*(1.-smoothstep(.25,.5,max(zv.r,zv.g)))*(1.-smoothstep(.25,.6,uSnih))*smoothstep(.55,.8,zv.b); if(vDr>0.5) vel*=1.35;
      float c0=cos(iT.z),s0=sin(iT.z); vec3 tr=position*vec3(vel,vel*(vDr>1.5?2.3:1.),vel); tr.xz=vec2(tr.x*c0+tr.z*s0,-tr.x*s0+tr.z*c0); float oh=tr.y*tr.y*.55*uVitr; tr.x+=sin(uCas*1.9+iT.x*.6+iT.y*.4)*oh; tr.z+=cos(uCas*1.6+iT.y*.7)*oh*.6;
      vec3 transformed=tr+vec3(iT.x,hv(iT.xy+tr.xz)-.03*vel,iT.y); vMr=mrakV(iT.xy);`);
  const FS_TR = t => t.replace('#include <common>', FS0 + 'varying vec2 vUs; varying vec3 vBa; varying float vDr;')
    .replace('#include <color_fragment>', `vec4 tx=texture(uPole,vec3(vUs,vDr>.5&&vDr<1.5?18.:15.)); ${ALFA} diffuseColor.rgb=vDr>.5&&vDr<1.5?tx.rgb*tx.rgb*.95:vBa*tx.rgb*(vDr>1.5?vec3(1.25,1.12,.78):vec3(1.55,1.5,1.35))*(.62+.55*vUs.y); diffuseColor.rgb*=1.-uMokro*.2; if(uRezim>.5){ float g=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=vec3(g); }`)
    .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=al;');

  /* ---------- země ---------- */
  // společný výpočet barvy: peče se jednou do textury (mapa), okolí za okrajem ho počítá rovnou
  const ZEME = N => `
    uniform sampler2D uPovrch,uOkoli; uniform vec3 uTr1,uTr2;
    // vrací barvu (lineární) a váhy: skála, hlína, zastínění, sníh
    vec3 zeme(vec2 q,float ny,float y,out vec4 w){
      vec3 m1=texture(uPole,vec3(q*.0131,10.)).rgb, m2=texture(uPole,vec3(q.yx*.047+.31,10.)).rgb, m3=texture(uPole,vec3(q*.23,16.)).rgb; float ve=(m1.g-.5)*2.4, st=(m2.g-.5)*2.4, dr=(m3.g-.72)*2.6;
      vec2 u=q/${N}.; vec4 pv=texture(uPovrch,u+vec2(st,m2.b*2.-1.)*.55/${N}.), ok=texture(uOkoli,u); float mimo=max(max(-q.x,q.x-${N}.),max(-q.y,q.y-${N}.)); if(mimo>0.){ float z=smoothstep(14.,0.,mimo); ok=mix(vec4(1.,smoothstep(.55,.75,m1.b)*.5,0.,1.),ok,z); pv=mix(vec4(0.),pv,smoothstep(26.,4.,mimo+st*6.)); }
      vec3 tr=mix(uTr1,uTr2,clamp(.5+ve*.55+st*.35,0.,1.)); tr=mix(tr,tr*vec3(1.30,1.12,.74),smoothstep(.15,.9,st+dr*.5)*.55); tr=mix(tr,tr*vec3(.70,.86,.72),smoothstep(.2,.9,-ve+dr*.4)*.5);
      float les=smoothstep(.15,.85,ok.g+dr*.12); tr=mix(tr,vec3(.115,.092,.045)*(.9+dr*.3),les*.62);
      vec3 hli=vec3(.27,.185,.108)*(1.+dr*.22+st*.10), ska=mix(vec3(.37,.345,.305),vec3(.42,.19,.095),smoothstep(.25,.6,pv.a))*(1.+st*.13);
      float sk=smoothstep(.38,.58,max(pv.r,pv.a)+dr*.13+(m2.b-.5)*.22); sk=max(sk,smoothstep(.82,.68,ny+dr*.03));
      float ce=smoothstep(.30,.60,pv.g+dr*.17+(m2.b-.5)*.2), ho=smoothstep(.25,.85,pv.b+dr*.22+st*.12);
      vec3 b=mix(tr,hli*.86,ho*.80); b=mix(b,hli*1.24,ce); b=mix(b,hli*vec3(.72,.74,.62),smoothstep(.15,.5,sk)*(1.-sk)*1.4); b=mix(b,ska,sk);
      float br=smoothstep(.55,.12,y+dr*.10), pi=smoothstep(.34,.10,y+dr*.05); b=mix(b,vec3(.40,.325,.205)*(1.+dr*.2),br*.8*(1.-sk*.6)); b=mix(b,vec3(.17,.135,.085),pi*.75); if(y<0.) b*=mix(1.,.42,clamp(-y,0.,1.));
      float ao=ok.r; b*=mix(vec3(.50,.47,.45),vec3(1.),ao);
      float sn=uSnih*smoothstep(.55,.8,ny+dr*.05)*(1.-ce*.55)*(1.-les*.25)*smoothstep(-.02,.2,y)*(.5+.5*smoothstep(-.9,.1,dr+st+uSnih)); b=mix(b,vec3(.84,.885,.95)*(1.-.05*ve)*mix(.78,1.,ao),sn);
      w=vec4(sk,max(max(ce,ho*.85),max(br,les*.6)),ao*(1.-pi),sn); return max(b,0.); }`;
  const PECENI = (N, V) => `precision highp float; precision highp sampler2DArray; varying vec2 vUv; uniform sampler2DArray uPole; uniform sampler2D uVyska; uniform float uSnih; uniform int uCo; uniform vec2 uRoz;` + ZEME(N) + `
    float hv(vec2 p){ return texture(uVyska,(p+.5)/${V}.).r; }
    void main(){ vec2 q=uRoz.x+vUv*uRoz.y; float y=hv(q); vec3 n=normalize(vec3(hv(q-vec2(.6,0.))-hv(q+vec2(.6,0.)),1.2,hv(q-vec2(0.,.6))-hv(q+vec2(0.,.6)))); vec4 w; vec3 b=zeme(q,n.y,y,w); gl_FragColor=uCo==0?vec4(sqrt(b),w.a):w; }`;
  const VS_TE = t => t.replace('#include <common>', VS0 + '\nvarying vec3 vSP; varying vec3 vSN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position; vSN=normal; vMr=mrakV(position.xz);');
  const FS_TE = N => t => t.replace('#include <common>', FS0 + 'uniform sampler2D uPokr,uZem,uZem2,uZemO,uZemO2; varying vec3 vSP; varying vec3 vSN;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q=vSP.xz;
      #ifdef OKOLI
      vec2 uz=(q+88.)/${N + 176}.; vec4 za=texture2D(uZemO,uz), w=texture2D(uZemO2,uz);
      #else
      vec4 za=texture2D(uZem,q/${N}.), w=texture2D(uZem2,q/${N}.);
      #endif
      vec3 b=za.rgb*za.rgb; float sne=za.a; vec3 an=abs(vSN); float ks=smoothstep(.86,.66,an.y); vec2 ur=q*.2, us=(an.x>an.z?vec2(q.y,vSP.y):vec2(q.x,vSP.y))*.2+.37, ut=q*.40;
      vec2 de=texture(uPole,vec3(ut,16.)).rg; vec3 dt=vec3(mix(de.r,de.g,w.g))*1.33; if(w.r>.02){ vec3 sk=texture(uPole,vec3(ur,9.)).rgb; if(ks>0.) sk=mix(sk,texture(uPole,vec3(us,9.)).rgb,ks); dt=mix(dt,sk*1.5,w.r); }
      b*=mix(dt,vec3(1.),sne*.72); b*=1.-uMokro*.28;
      if(uRezim>.5){ float g=dot(b,vec3(.3,.6,.1)); b=mix(b,vec3(g),.72); if(uRezim>1.5){ float k=texture2D(uPokr,q/${N}.).r*255.; if(k<.5) b=mix(b,vec3(.5,.06,.04),.42); else b=mix(b,mix(vec3(.75,.55,.08),vec3(.08,.42,.55),clamp((k-1.)/14.,0.,1.)),.62);} }
      diffuseColor.rgb=b;`)
    .replace('#include <normal_fragment_maps>', `#ifdef RELIEF
      { bool sk=w.r>.5,st=sk&&ks>.5; vec2 nn=texture(uNorm,sk?vec3(st?us:ur,9.):vec3(ut,16.)).xy*2.-1.; nn*=(sk?.95:.62)*(1.-sne*.6); normal=normalize(normal+mat3(viewMatrix)*(st?(an.x>an.z?vec3(0.,nn.y,nn.x):vec3(nn.x,nn.y,0.)):vec3(nn.x,0.,nn.y))); }
      #endif`);

  /* ---------- voda ---------- */
  const VODA = V => ({
    vs: '#include <fog_pars_vertex>\nvarying vec3 vP; void main(){ vP=position; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fs: `#include <fog_pars_fragment>
      precision highp sampler2DArray; uniform sampler2DArray uNorm,uPole; uniform sampler2D uVyska; uniform float uCas,uSnih,uNoc,uMokro; uniform vec3 uS,uSB,uOb,uZen; varying vec3 vP;
      void main(){ vec2 q=vP.xz; float h=texture2D(uVyska,clamp((q+.5)/${V}.,0.,1.)).r; if(h>.3) discard; float hl=clamp(-h/.85,0.,1.);
        vec3 a=texture(uNorm,vec3(q*.062+vec2(uCas*.0085,uCas*.0135),17.)).xyz, b=texture(uNorm,vec3(q.yx*.137-vec2(uCas*.021,uCas*.011),17.)).xyz; vec2 s=(a.xy+b.xy-1.)*(1.+uMokro*.8); vec3 n=normalize(vec3(s.x*.62,1.,s.y*.62));
        vec3 o=normalize(cameraPosition-vP); float f=pow(1.-max(dot(o,n),0.),4.)*.92+.045; vec3 r=reflect(-o,n);
        vec3 dno=mix(vec3(.20,.165,.095),vec3(.050,.105,.082),smoothstep(0.,.45,hl)); dno=mix(dno,vec3(.012,.050,.062),smoothstep(.3,1.,hl)); vec3 v=dno*(uSB*.62+uOb*.55); v=mix(v,mix(uOb*1.05,uZen*1.15,clamp(r.y*1.1,0.,1.)),clamp(f+.10*(a.z+b.z-1.),0.,1.));
        float sp=max(dot(reflect(-uS,n),o),0.); v+=uSB*(pow(sp,240.)*2.2+pow(sp,28.)*.10);
        float vl=a.z*.6+b.z*.5, pas=sin((h*17.+uCas*.75)+vl*5.)*.5+.5, pe=smoothstep(-.26,-.01,h)*smoothstep(.55,.95,pas*.62+b.z*.62); v=mix(v,vec3(.78,.83,.82)*(uSB*.45+uOb*.5),pe*.55);
        float led=uSnih*smoothstep(.62,.15,hl+(texture(uPole,vec3(q*.05,10.)).g-.5)*.9); v=mix(v,vec3(.70,.79,.87)*(uSB*.34+uOb*.75)*(.92+.16*a.z),led*.92);
        gl_FragColor=vec4(v,max(smoothstep(.02,-.34,h)*.93,led*step(h,.03)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });

  /* ---------- obloha a závěr ---------- */
  const OBLOHA = { vs: 'varying vec3 vS; uniform vec2 uTan; void main(){ gl_Position=vec4(position.xy,.99999,1.); vS=(vec4(position.x*uTan.x,position.y*uTan.y,-1.,0.)*viewMatrix).xyz; }',
    fs: `precision highp sampler2DArray; uniform sampler2DArray uPole; uniform vec3 uHor,uZen,uS,uSB; uniform float uCas,uNoc,uZat; varying vec3 vS;
      void main(){ vec3 d=normalize(vS); float y=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-y*4.2)); float s=max(dot(d,uS),0.); c+=uSB*(pow(s,8.)*.06+pow(s,420.)*1.2)*(1.-uZat); if(y>.015){ vec2 p=d.xz/(y+.12); float m=texture(uPole,vec3(p*.055+uCas*.0012,10.)).g*.65+texture(uPole,vec3(p*.17+uCas*.0021,10.)).b*.35; float k=smoothstep(.62-uZat*.35,.80-uZat*.2,m)*smoothstep(.015,.16,y); c=mix(c,(uSB*.42+uHor*.62)*(1.-uZat*.35),k*.75); } gl_FragColor=vec4(pow(c,vec3(.4545)),1.); }` };
  // převod na plátno: vyhlazení hran (FXAA, když scéna nemá vícenásobné vzorky), jemné doostření omezené sousedy a ztmavení okrajů
  const ZAVER = `precision highp float; varying vec2 vUv; uniform sampler2D uO; uniform vec2 uVel; uniform float uOstr,uKraj,uHrany;
    float j(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
    void main(){ vec2 t=1./uVel,p=gl_FragCoord.xy*t; vec3 c=texture2D(uO,p).rgb;
      vec3 a=texture2D(uO,p+vec2(-1.,0.)*t).rgb,b=texture2D(uO,p+vec2(1.,0.)*t).rgb,d=texture2D(uO,p+vec2(0.,-1.)*t).rgb,e=texture2D(uO,p+vec2(0.,1.)*t).rgb; float C=j(c),A=j(a),B=j(b),D=j(d),E=j(e),lo=min(C,min(min(A,B),min(D,E))),hi=max(C,max(max(A,B),max(D,E))),kon=hi-lo;
      if(uHrany>.5&&kon>max(.045,hi*.13)){
        float NW=j(texture2D(uO,p+vec2(-1.,1.)*t).rgb),NE=j(texture2D(uO,p+vec2(1.,1.)*t).rgb),SW=j(texture2D(uO,p+vec2(-1.,-1.)*t).rgb),SE=j(texture2D(uO,p+vec2(1.,-1.)*t).rgb);
        vec2 s=vec2(-((NW+NE)-(SW+SE))-2.*(E-D),((NW+SW)-(NE+SE))+2.*(A-B)); float r=1./(min(abs(s.x),abs(s.y))+max((NW+NE+SW+SE)*.03,.008)); s=clamp(s*r,-6.,6.)*t;
        vec3 q=.5*(texture2D(uO,p-s*.16667).rgb+texture2D(uO,p+s*.16667).rgb),w=q*.5+.25*(texture2D(uO,p-s*.5).rgb+texture2D(uO,p+s*.5).rgb); float W=j(w); c=W<lo||W>hi?q:w; }
      else c+=(c*4.-a-b-d-e)*uOstr*.5*(1.-smoothstep(.02,.16,kon)*.6);
      vec2 k=vUv-.5; c*=1.-dot(k,k)*uKraj; gl_FragColor=vec4(clamp(c,0.,1.),1.); }`;

  // upraví materiál three.js; všechny sdílejí stejné uniformy U
  function uprav(mat, vs, fs, klic, U, dalsi) {
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U, dalsi || {}); s.vertexShader = vs(s.vertexShader); if (fs) s.fragmentShader = fs(s.fragmentShader).replace('#include <shadowmap_pars_fragment>', G.THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(', 'float getShadowPuv(') + STIN); };
    mat.customProgramCacheKey = () => klic; return mat;
  }
  H.Povrchy = { kousky, uprav, VS0, FS0, VS_ST, FS_ST, VS_STR, FS_STR, DALNE, VS_TR, FS_TR, VS_TE, FS_TE, PECENI, VODA, OBLOHA, ZAVER };
})(typeof window !== 'undefined' ? window : globalThis);
