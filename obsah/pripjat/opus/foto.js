// Pripjať (Opus 5.6) – fotografické povrchy: jedno pole 16 bezešvých dlaždic (tools/pripjat/foto.py), barva + výška v alfě.
// U vrstvy NATER je v alfě vzdálenost od hrany loupání, takže jde oprýskání plynule přidávat a ubírat.
import * as T from '../../lib/three-0.160/three.module.min.js';
export const VRSTVY=['nater','naterc','omitka','tapeta1','tapeta2','cihly','drevo','beton','sut','mech','asfalt','hrabanka','trava','fasada','rez','latka'];
export const foto={value:null};
export const FOTO_F=`
uniform mediump sampler2DArray foto;uniform float uMip;
${VRSTVY.map((j,i)=>`#define F_${j.toUpperCase()} ${i}.`).join('\n')}
#define FO(v,p) texture(foto,vec3(p,v),uMip)
vec2 otoc(vec2 p,float h){float a=floor(h*4.);p=a<1.?p:a<2.?vec2(p.y,-p.x):a<3.?-p:vec2(-p.y,p.x);return p+vec2(fract(h*13.7),fract(h*37.1));}
// dvě natočené dlaždice prolnuté podle šumu a výšky: opakování se ztratí
#if KVALITA<2
#define FP(v,p,m) FO(v,p)
#else
vec4 FP(float v,vec2 p,float m){vec4 a=FO(v,p),b=FO(v,vec2(p.y,-p.x)*.83+.37);return mix(b,a,smoothstep(-.12,.12,m-.5+(a.a-b.a)*.22));}
#endif
// loupající se nátěr: t 0 = celý, 1 = holá omítka; pm = kde barva drží, lem = zvednutý okraj
vec3 malba(vec2 p,vec3 barva,float t,out float pm,out float lem){
  vec4 A=FO(F_NATER,p/1.9),O=FO(F_OMITKA,p/2.3+.21);vec3 B=FO(F_NATERC,p/1.7+.13).rgb;float w=fwidth(A.a)+.02,k=mix(-.08,1.08,t);
  pm=smoothstep(k-w,k+w,A.a);lem=smoothstep(k+.16,k+.01,A.a)*pm;float puv=smoothstep(.46,.54,A.a),st=smoothstep(.02,-.13,A.a-k+.03);
  vec3 om=mix(A.rgb,O.rgb,smoothstep(.10,.30,abs(k-.5)))*vec3(1.02,.97,.87);om*=1.-.42*smoothstep(-.13,-.01,A.a-k)*(1.-pm);
  vec3 na=mix(B,A.rgb*1.04,puv*.6)*2.5*barva;na*=1.+.20*lem;return mix(om,na,pm);}
`;
// Složí pole textur: barvy a výšky (jeden obrázek 4×4) do jednoho bloku RGBA. Běží v pomocném vlákně, ať se načítání nezasekává.
async function slozFoto({cesta,jmena,r},krok){
  const platno=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(r,r):Object.assign(document.createElement('canvas'),{width:r,height:r}),x=platno.getContext('2d',{willReadFrequently:true}),n=jmena.length,D=new Uint8Array(r*r*4*n);
  const img=async j=>{const o=await fetch(cesta+j+'.webp');if(!o.ok)throw new Error(j+' '+o.status);return createImageBitmap(await o.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'})};
  const slozka=jmena.map(img),V=await img('vysky'),vr=V.width/4;x.imageSmoothingQuality='high';
  for(let i=0;i<n;i++){const o=await slozka[i];x.drawImage(o,0,0,r,r);o.close();const a=x.getImageData(0,0,r,r).data;x.drawImage(V,i%4*vr,(i>>2)*vr,vr,vr,0,0,r,r);const b=x.getImageData(0,0,r,r).data;for(let k=0;k<a.length;k+=4)a[k+3]=b[k];D.set(a,i*r*r*4);krok()}
  return D}
// r = strana dlaždice
export async function nactiFoto(cesta,r,aniz,krok=()=>{}){
  const zadani={cesta,jmena:VRSTVY,r};let D=null;
  try{D=await new Promise((ok,ne)=>{const u=URL.createObjectURL(new Blob([slozFoto.toString()+';onmessage=e=>slozFoto(e.data,()=>postMessage(0)).then(D=>postMessage(D,[D.buffer]),e=>postMessage(String(e)))'],{type:'text/javascript'})),w=new Worker(u),konec=()=>{w.terminate();URL.revokeObjectURL(u)};
    w.onmessage=e=>{if(e.data===0)return krok();konec();e.data instanceof Uint8Array?ok(e.data):ne(new Error(e.data))};w.onerror=e=>{konec();ne(e)};w.postMessage(zadani)})}
  catch(e){console.warn('foto: bez pomocného vlákna',e);D=await slozFoto(zadani,krok)}
  const n=VRSTVY.length,t=new T.DataArrayTexture(D,r,r,n);t.format=T.RGBAFormat;t.type=T.UnsignedByteType;t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=aniz;t.needsUpdate=true;foto.value=t;return t}
