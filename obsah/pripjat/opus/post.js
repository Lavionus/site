// Pripjať (Opus 5.6) – zpracování obrazu: světlo v prachu (krokování paprsku přes stínovou mapu slunce),
// záře, přizpůsobení oka a převod do barev obrazovky.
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
  let hlavni,vol,vol2,mip=[],lum,oko=[rt(1,1),rt(1,1)],W=0,H=0;
  const mVol=mat(NAH+`#include <packing>
    uniform sampler2D hloubka,stin,sum1;uniform mat4 inv,ms;uniform vec3 oko,sl,sj,fp,fd,fj,amb;uniform float cas,snimek;
    void main(){float z=texture2D(hloubka,u).r;vec4 p=inv*vec4(u*2.-1.,z*2.-1.,1.);p.xyz/=p.w;vec3 d=p.xyz-oko;float L=length(d);d/=L;float M=min(L,34.),j=ign(gl_FragCoord.xy+snimek*5.588),k=M/float(KROKU);
      float c=dot(d,sl),fa=.055+.62*pow(max(0.,c*.5+.5),7.);vec3 s=vec3(0.);
      for(int i=0;i<KROKU;i++){float t=(float(i)+j)*k;vec3 q=oko+d*t;
        float uvn=step(-8.3,q.x)*step(q.x,20.3)*step(abs(q.z),12.3);
        float n=texture2D(sum1,q.xz*.07+vec2(q.y*.11+cas*.004,cas*.003)).g*texture2D(sum1,q.zy*.05-vec2(cas*.005,0.)).g*3.6;
        vec4 e=ms*vec4(q,1.);vec3 h=e.xyz/e.w;float v=1.;if(h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.)v=step(h.z-.0006,unpackRGBAToDepth(texture2D(stin,h.xy)));
        s+=sj*v*fa*n*mix(.12,1.,uvn);
        vec3 w=q-fp;float l=length(w);w/=l;float a=dot(w,fd);s+=fj*smoothstep(.905,.985,a)*(.2+n)*.0028/(.35+l*l);
        s+=amb*uvn*.05*n;}
      gl_FragColor=vec4(s*k*.0066,min(L,200.));}`,U({hloubka:null,stin:null,sum1:null,inv:new T.Matrix4,ms:new T.Matrix4,oko:new T.Vector3,sl:new T.Vector3,sj:new T.Color,fp:new T.Vector3,fd:new T.Vector3,fj:new T.Color,amb:new T.Color,cas:0,snimek:0}),{defines:{KROKU:K.kroku}});
  const mRoz=mat(`uniform sampler2D t;uniform vec2 s;void main(){vec4 c=texture2D(t,u);vec3 a=c.rgb;float w=1.;
      for(int i=-4;i<=4;i++){if(i==0)continue;vec4 e=texture2D(t,u+s*float(i));float g=exp(-float(i*i)*.09)*exp(-abs(e.a-c.a)*2.5/(1.+c.a*.12));a+=e.rgb*g;w+=g;}gl_FragColor=vec4(a/w,c.a);}`,U({t:null,s:new T.Vector2}));
  const mDolu=mat(`uniform sampler2D t;uniform vec2 s;uniform float p;vec3 k(vec2 o){vec3 c=min(texture2D(t,u+o*s).rgb,vec3(60.));if(p>0.)c/=1.+max(c.r,max(c.g,c.b))*p;return c;}
      void main(){gl_FragColor=vec4(k(vec2(0.))*.25+(k(vec2(-1.,-1.))+k(vec2(1.,-1.))+k(vec2(-1.,1.))+k(vec2(1.,1.)))*.125+(k(vec2(-2.,0.))+k(vec2(2.,0.))+k(vec2(0.,2.))+k(vec2(0.,-2.)))*.0625,1.);}`,U({t:null,s:new T.Vector2,p:0}));
  const mNahoru=mat(`uniform sampler2D t;uniform vec2 s;void main(){vec3 c=texture2D(t,u).rgb*4.;for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2)c+=texture2D(t,u+vec2(x,y)*s).rgb*2.+(texture2D(t,u+vec2(x,0)*s).rgb+texture2D(t,u+vec2(0,y)*s).rgb);gl_FragColor=vec4(c/16.*.82,1.);}`,U({t:null,s:new T.Vector2}),{blending:T.AdditiveBlending,transparent:true});
  const mLum=mat(`uniform sampler2D t;void main(){vec3 c=texture2D(t,u).rgb;vec2 q=u-.5;float w=.16+exp(-dot(q,q)*9.);gl_FragColor=vec4(log(max(1e-5,dot(c,vec3(.25,.6,.15))))*w,w,0.,1.);}`,U({t:null}));
  const mOko=mat(`uniform sampler2D t,s;uniform float k;void main(){vec2 l=textureLod(t,vec2(.5),9.).rg;float a=l.x/l.y,b=texture2D(s,vec2(.5)).r;if(!(b>-30.&&b<30.))b=a;gl_FragColor=vec4(mix(b,a,k),0.,0.,1.);}`,U({t:null,s:null,k:1}));
  const mKonec=mat(NAH+`uniform sampler2D t,v,b,o,h;uniform vec2 px;uniform float cas,ev,mn,mx,zare;uniform vec3 mlha,oko;uniform mat4 inv;
      vec3 agx(vec3 c){const mat3 A=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859);
        const mat3 S=mat3(.627403896,.069097289,.016391439,.329283039,.919540395,.088013308,.043313065,.011362316,.895595253);c=A*(S*c);c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);
        vec3 x2=c*c,x4=x2*x2;return 15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;}
      vec3 zpet(vec3 c){const mat3 I=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);
        const mat3 S=mat3(1.6604910,-.1245505,-.0181508,-.5876411,1.1328999,-.1005789,-.0728499,-.0083494,1.1187297);c=I*c;c=pow(max(c,0.),vec3(2.2));return S*c;}
      void main(){vec3 c=texture2D(t,u).rgb;vec4 vv=texture2D(v,u);
        float z=texture2D(h,u).r;vec4 p=inv*vec4(u*2.-1.,z*2.-1.,1.);p.xyz/=p.w;float D=length(p.xyz-oko);
        if(z<1.){bool ven=p.x<-8.45||p.x>20.4||abs(p.z)>12.45||p.y>8.4;if(ven)c=mix(c,mlha,.40*(1.-exp(-max(0.,D-10.)*.0045))+.50*(1.-exp(-D*.00024)));}
        c+=vv.rgb;c=mix(c,texture2D(b,u).rgb,zare);
        float e=exp(-clamp(texture2D(o,vec2(.5)).r,mn,mx))*.15*ev;c*=e;
        vec2 q=u-.5;c*=1.-.55*dot(q,q)*1.3;
        float L=dot(c,vec3(.2,.7,.1));c=mix(vec3(L)*vec3(.82,.95,1.25),c,smoothstep(-.02,.09,L)*.35+.65);      // ve tmě oko ztrácí barvy
        c=agx(c);float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.38));c=l+(c-l)*1.27;c=zpet(c)*vec3(1.025,.985,1.01);
        c=mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
        float g=ign(gl_FragCoord.xy+fract(cas)*61.)-.5;c+=g*(.014+.016*(1.-l));gl_FragColor=vec4(c,1.);}`,
      U({t:null,v:null,b:null,o:null,h:null,px:new T.Vector2,cas:0,ev:1,mn:-9,mx:3,zare:.055,mlha:new T.Color,oko:new T.Vector3,inv:new T.Matrix4}));
  const kresli=(m,cil)=>{q.material=m;r.setRenderTarget(cil);r.render(sc,cam)};
  let prvni=true, n=0;
  return {
    get cil(){return hlavni}, konec:mKonec.uniforms, svetlo:mVol.uniforms,
    materialy:[mVol,mRoz,mDolu,mNahoru,mLum,mOko,mKonec], scena:sc, kamera:cam, ctverec:q,
    rozmer(w,h){
      if(w===W&&h===H)return;W=w;H=h;for(const x of [hlavni,vol,vol2,lum,...mip])x&&(x.depthTexture?.dispose(),x.dispose());
      hlavni=rt(w,h,{depthBuffer:true,samples:K.msaa});hlavni.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
      const d=K.volDel;vol=rt(w/d,h/d);vol2=rt(w/d,h/d);mip=[];let a=w,b=h;for(let i=0;i<6;i++){a/=2;b/=2;if(Math.min(a,b)<4)break;mip.push(rt(a,b))}
      lum=rt(64,64,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    },
    hned(){prvni=true},
    proved(kam,cas,dt,cil=null){
      n=(n+1)%64;const inv=mVol.uniforms.inv.value.multiplyMatrices(kam.matrixWorld,kam.projectionMatrixInverse);
      Object.assign(mVol.uniforms.hloubka,{value:hlavni.depthTexture});mVol.uniforms.oko.value.copy(kam.position);mVol.uniforms.cas.value=cas;mVol.uniforms.snimek.value=n%8;kresli(mVol,vol);
      mRoz.uniforms.t.value=vol.texture;mRoz.uniforms.s.value.set(1/vol.width,0);kresli(mRoz,vol2);mRoz.uniforms.t.value=vol2.texture;mRoz.uniforms.s.value.set(0,1/vol.height);kresli(mRoz,vol);
      let z=hlavni;mip.forEach((m,i)=>{mDolu.uniforms.t.value=z.texture;mDolu.uniforms.s.value.set(1/z.width,1/z.height);mDolu.uniforms.p.value=i?0:.02;kresli(mDolu,m);z=m});
      mLum.uniforms.t.value=mip[Math.min(2,mip.length-1)].texture;kresli(mLum,lum);
      mOko.uniforms.t.value=lum.texture;mOko.uniforms.s.value=oko[0].texture;mOko.uniforms.k.value=prvni?1:1-Math.exp(-dt*2.2);kresli(mOko,oko[1]);oko.reverse();prvni=false;
      const ac=r.autoClear;r.autoClear=false;for(let i=mip.length-1;i>0;i--){mNahoru.uniforms.t.value=mip[i].texture;mNahoru.uniforms.s.value.set(1/mip[i].width,1/mip[i].height);kresli(mNahoru,mip[i-1])}r.autoClear=ac;
      const k=mKonec.uniforms;k.t.value=hlavni.texture;k.v.value=vol.texture;k.b.value=mip[0].texture;k.o.value=oko[0].texture;k.h.value=hlavni.depthTexture;k.cas.value=cas;k.inv.value.copy(inv);k.oko.value.copy(kam.position);
      kresli(mKonec,cil);r.setRenderTarget(null);
    }
  };
}
