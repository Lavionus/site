import * as T from '../lib/three-0.160/three.module.min.js';

const $ = s => document.querySelector(s);
const canvas = $('#scena'), svet = new T.Scene(), kamera = new T.PerspectiveCamera(73,1,.045,85);
const gl = canvas.getContext('webgl2',{antialias:true}) || canvas.getContext('webgl',{antialias:true});
if (!gl){
  $('#stav').textContent = 'Prohlídka potřebuje WebGL.';
  $('nav').hidden=true;
  throw new Error('WebGL unavailable');
}
const renderer = new T.WebGLRenderer({canvas,context:gl,antialias:true});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
svet.background = new T.Color(0xffefd0);
svet.fog = new T.FogExp2(0xb4bba9,.024);
const obloha = new T.HemisphereLight(0xe3f4ff,0xa9a292,1.3);
const slunce = new T.DirectionalLight(0xffe0ae,4);
const baterka = new T.SpotLight(0xffefd0,0,32,.41,.8,1.48);
svet.add(obloha,slunce,slunce.target,baterka,baterka.target);
slunce.target.position.x=5;
Object.assign(slunce.shadow.camera,{left:-19,right:19,top:19,bottom:-19,near:1,far:68});
slunce.shadow.mapSize.set(2048,2048);
slunce.shadow.autoUpdate=false;
for(const zdroj of [slunce,baterka]){
  zdroj.castShadow=true;
  zdroj.shadow.normalBias=.023;
  zdroj.shadow.bias=-.00015;
}
baterka.shadow.camera.near=.08;
baterka.shadow.autoUpdate=false;
const smer = {value:new T.Vector3()}, jas = {value:1};
function osvetli(){
  const v=Number($('#slunce').value)/100;
  smer.value.set(-1,.11+v*.74,.36-v*1.14);
  slunce.position.copy(smer.value).multiplyScalar(27).add(slunce.target.position);
  slunce.shadow.needsUpdate=true;
  jas.value=Math.min(1,v*5);
  slunce.intensity=jas.value*(3.4+v*1.6);
  slunce.color.set(0xff9348).lerp(new T.Color(0xfff3d9),Math.sqrt(v));
  obloha.intensity=.12+1.45*Math.sqrt(v);
  svet.background.set(0x263346).lerp(new T.Color(0xfff2d3),jas.value);
  svet.fog.color.set(0x142035).lerp(new T.Color(0xbac0af),jas.value);
}
$('#slunce').oninput=osvetli;
osvetli();

// Odhad rozptylu světla v prachu podél paprsku od oka k povrchu.
// Průsečík se západní stěnou musí ležet v jednom ze šesti oken.
function rozptyl(shader){
  Object.assign(shader.uniforms,{smer,jas});
  shader.vertexShader='varying vec3 bod;\n'+shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n bod=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying vec3 bod; uniform vec3 smer; uniform float jas;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
    // Ztmavení koutů, kde se stýká podlaha a stěna.
    float okraj=min(abs(abs(bod.x)-7.84),abs(abs(bod.z)-11.84));
    float vana=min(abs(abs(bod.x)-5.),abs(abs(bod.z)-9.));
    float kout=min(length(vec2(okraj,bod.y)),length(vec2(vana,bod.y+2.)));
    gl_FragColor.rgb*=.64+.36*smoothstep(0.,.75,kout);
    if(bod.x>8. && bod.x<20.){
      float okno=smoothstep(12.,20.,bod.x);
      gl_FragColor.rgb*=.75+.65*okno;
    }
    #include <fog_fragment>
    vec3 trasa=bod-cameraPosition;
    if(cameraPosition.x<8. && jas>0.){
      float suma=0.;
      float sum=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      for(int i=0;i<16;i++){
        vec3 p=cameraPosition+trasa*((float(i)+sum)/16.);
        vec3 q=p+smer*(p.x+8.);
        float d=abs(mod(q.z,4.)-2.);
        if(p.x>-8. && p.x<8. && abs(q.z)<12. && q.y>1. && q.y<7. && d<1.78 && d>.055)
          suma+=1.;
      }
      float k=suma*length(trasa)*.00082*jas;
      gl_FragColor.rgb+=vec3(1.,.84,.53)*k*(1.-gl_FragColor.rgb);
    }
    gl_FragColor.rgb*=1.-.23*pow(length(gl_FragCoord.xy/velikost-.5)*1.4,2.);
  `);
  shader.uniforms.velikost={value:rozmer};
  shader.fragmentShader='uniform vec2 velikost;\n'+shader.fragmentShader;
}
const rozmer=new T.Vector2();
let seed=1986;
function nah(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const mezi=(a,b)=>a+(b-a)*nah();
const vyber=a=>a[Math.floor(nah()*a.length)];
// Tenký list se čtyřmi vrcholy místo plného válce.
const list=new T.BufferGeometry();
list.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.08,.04,.5,.5,0,0,.08,.04,-.5],3));
list.setIndex([0,1,2,0,2,3]);
list.computeVertexNormals();
const koruna=new T.IcosahedronGeometry(.63,0);
koruna.setIndex(Array.from({length:koruna.attributes.position.count},(_,i)=>i));
const skupiny={}, prekazky=[];
const kostka=new T.BoxGeometry(), valec=new T.CylinderGeometry(.5,.5,1,8);
const matice=new T.Matrix4(), bod=new T.Vector3(), normal=new T.Vector3(), barva=new T.Color();
// Statickou geometrii sloučíme po texturách. Měřítko UV odpovídá metrům.
function dil(x,y,z,w,h,d,c=0xffffff,typ='beton',ry=0,rz=0,rx=0,g=kostka){
  const s=skupiny[typ]??={p:[],n:[],uv:[],rgb:[],idx:[]};
  const zac=s.p.length/3, a=g.attributes;
  matice.makeRotationFromEuler(new T.Euler(rx,ry,rz));
  barva.set(c);
  const m={dlazba:3.2,drevo:2,zed:5}[typ]||4;
  for(let i=0;i<a.position.count;i++){
    bod.fromBufferAttribute(a.position,i);
    bod.set(bod.x*w,bod.y*h,bod.z*d);
    normal.fromBufferAttribute(a.normal,i);
    s.uv.push((Math.abs(normal.x)>.5?bod.z:bod.x)/m+x*.17,(Math.abs(normal.y)>.5?bod.z:bod.y)/m+z*.14);
    bod.applyMatrix4(matice);
    s.p.push(bod.x+x,bod.y+y,bod.z+z);
    normal.applyMatrix4(matice);
    s.n.push(normal.x,normal.y,normal.z);
    s.rgb.push(barva.r,barva.g,barva.b);
  }
  for(const i of g.index.array)s.idx.push(zac+i);
}
function sestav(){
  for(const [typ,s] of Object.entries(skupiny)){
    const g=new T.BufferGeometry();
    for(const [k,v,n] of [['position',s.p,3],['normal',s.n,3],['uv',s.uv,2],['color',s.rgb,3]])
      g.setAttribute(k,new T.Float32BufferAttribute(v,n));
    g.setIndex(s.idx);
    const map=typ==='listy'?null:new T.TextureLoader().load('pripjat/'+typ+'.webp');
    if(map){
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=4;
    }
    const mat=new T.MeshLambertMaterial({map,vertexColors:true});
    mat.onBeforeCompile=rozptyl;
    const mesh=new T.Mesh(g,mat);
    mesh.castShadow=typ!=='listy';
    mesh.receiveShadow=true;
    svet.add(mesh);
    delete skupiny[typ];
  }
}
function blok(x,z,w,d){prekazky.push([x-w/2-.23,x+w/2+.23,z-d/2-.23,z+d/2+.23])}
const rez=0x9c623f, kov=0x50605b, modra=0x237984, bila=0xfffaec;
function zed(x,z,w,d,v=4){
  blok(x,z,w,d);
  dil(x,.87,z,w,1.74,d,0x78b8ad,'zed');
  dil(x,1.77,z,w,.06,d,kov);
  dil(x,(v+1.8)/2,z,w,v-1.8,d,bila,'zed');
  dil(x,.09,z,w+.035,.18,d+.035,kov);
}
function napis(text,x,y,z,w,h,ot=0,pozadi='#164649',inkoust='#e7e2c7'){
  const c=document.createElement('canvas');
  c.width=1024;c.height=Math.round(1024*h/w);
  const ctx=c.getContext('2d');
  ctx.fillStyle=pozadi;ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle=inkoust;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+c.height*.69+'px sans-serif';
  ctx.fillText(text,512,c.height*.54,950);
  for(let i=0;i<15000;i++){
    ctx.fillStyle=nah()<.5?'#120f0a37':'#efeacc25';
    ctx.fillRect(nah()*1024,nah()*c.height,nah()*5,nah()*4);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map}));
  panel.position.set(x,y,z); panel.rotation.y=ot;panel.receiveShadow=true;svet.add(panel);
}
// Hala a vana. Volný pruh u jižního okraje tvoří schodiště.
for(const i of [-1,1]){
  dil(6.5*i,-.12,0,3,.24,24,bila,'dlazba');
  dil(0,-.12,10.5*i,10,.24,3,bila,'dlazba');
  dil(5.1*i,-1,0,.2,2,18,bila,'dlazba');
  dil(0,-1,9.1*i,10,2,.2,bila,'dlazba');
  dil(5.08*i,.03,0,.23,.06,18.3,modra,'dlazba');
  if(i<0)dil(0,.03,-9.08,10,.06,.23,modra,'dlazba');
  else for(const strana of [-1,1])dil(3*strana,.03,9.08,4,.06,.23,modra,'dlazba');
  zed(0,12*i,16,.32,8);
  zed(8,i*6.75,.32,10.5,8);
}
dil(0,-2.1,0,10,.2,18,bila,'dlazba');
for(let i=0;i<10;i++)dil(0,-1-i*.1,8.85-i*.3,2,2-i*.2,.3,bila,'dlazba');
for(let i=-3;i<=3;i+=2){
  dil(i,-1.993,0,.18,.012,16,0x164c60,'dlazba');
  for(const k of [-1,1]){
    dil(i,-1.99,8*k,1,.014,.18,0x164c60,'dlazba');
    dil(i,-1,8.99*k,.16,2,.015,modra);
  }
  dil(i,.27,-9.6,.47,.54,.5,bila,'dlazba');
  dil(i,.58,-9.6,.7,.09,.75,modra);
  napis(String((i+5)/2),i,.3,-9.34,.32,.32);
  blok(i,-9.6,.65,.7);
}
dil(0,8.1,0,16,.2,24,0xb6b8ae,'zed');
dil(-8,.5,0,.36,1,24,bila,'dlazba');
dil(-8,7.5,0,.36,1,24,bila,'zed');
blok(-8,0,.36,24);
for(let z=-12;z<=12;z+=4){
  dil(-7.88,4,z,.64,8,.44,bila,'zed');
  dil(0,7.55,z,16,.9,.42,0xd1d0be,'zed');
  dil(0,6.99,z,16,.12,.19,rez);
  for(let j=-7;j<8;j+=2)dil(j,7.24,z,.08,2.1,.08,kov,'beton',0,j%4===1?1.32:-1.32);
  if(z===12)break;
  dil(-7.86,1,z+2,.65,.13,3.7,bila);
  for(let j=-1;j<=1;j++)dil(-8,4,z+2+j*.9,.14,6,j===0?.105:.055,kov);
  for(let j=1;j<=5;j++)dil(-8,1+j,z+2,.13,.06,3.6,kov);
}
for(const x of [-5,5])for(const y of [6.8,6.98])dil(x,y,0,.11,24,.11,rez,'beton',0,0,Math.PI/2,valec);
napis('Б А С Е Й Н',0,4.35,-11.82,7,1.1);
for(const k of [-1,1]){
  for(let i=0;i<12;i++)dil(k*(3.9+i*.28),4.35,-11.81,.27,.54+.5*Math.sin(i*.65),.04,i%3?modra:0xdfa759,'dlazba');
}
// Tmavé praskliny a obnažené cihly na koncových zdech.
for(const k of [-1,1]){
  for(let i=0;i<19;i++){
    let x=mezi(-7,7),y=mezi(2,8);
    for(let j=0;j<12;j++){
      const a=mezi(-.95,.95),d=mezi(.08,.27);
      const dx=Math.sin(a)*d,dy=Math.cos(a)*d;
      dil(x+dx/2,y-dy/2,k*11.83,.012+.018*(1-j/12),d+.02,.012,0x443b34,'beton',0,a);
      x+=dx;y-=dy;
    }
  }
  for(const [x,y] of [[-5,2.4],[5.9,5.75],[2.5,1.8],[-1.3,6.6]]){
    for(let j=-4;j<=4;j++)for(let n=-4;n<=4;n++){
      if(j*j+n*n>mezi(7,24))continue;
      dil(x+n*.32+(j%2)*.16,y+j*.14,11.816*k,.31,.127,.046,vyber([0x975139,0x89503c,0x915e41,0x634337]),'zed');
    }
  }
}
// Žebříky a lavičky pod okny
for(const z of [-5,5]){
  for(const dz of [-.32,.32]){
    dil(-4.78,-.51,z+dz,.052,2.7,.052,rez,'beton',0,0,0,valec);
    dil(-5,.82,z+dz,.5,.055,.055,rez);
    dil(-5.23,.42,z+dz,.055,.85,.055,rez);
  }
  for(let i=0;i<6;i++)dil(-4.78,-.29*i,z,.056,.055,.66,kov);
  for(const dz of [-1,1])dil(-7,.23,z+dz,.44,.46,.085,kov);
  for(let j=0;j<3;j++)dil(-7.17+j*.18,.47,z,.16,.07,2.8,bila,'drevo');
  blok(-7,z,.54,2.8);
}
// Chodba a dvě třídy
dil(8,5.4,0,.32,5.2,3,bila,'zed');
dil(10,-.1,0,4,.2,24,0xbab5a5,'dlazba');
dil(16,-.1,0,8,.2,24,bila,'drevo');
dil(14,4.12,0,12,.24,24,bila,'zed');
zed(16,0,8,.25);
zed(12,0,.25,9.8);
napis('←  102     •     101  →',11.86,2.25,0,3,.48,-Math.PI/2);
napis('Б А С Е Й Н',8.18,3.2,0,3,.54,Math.PI/2);
for(const k of [-1,1]){
  zed(14,k*12,12,.32);
  zed(12,k*9.55,.25,4.9);
  dil(12,3.35,k*6,.25,1.3,2.2,bila,'zed');
  napis(k===1?'101':'102',11.86,3,k*6,.76,.35,-Math.PI/2);
  dil(20,.55,k*6,.3,1.1,12,bila,'zed');
  dil(20,3.75,k*6,.3,.5,12,bila,'zed');
  blok(20,k*6,.3,12);
  for(let i=0;i<12;i++){
    dil(20,2.3,k*i,.24,2.4,i%3?.07:.31,kov);
    dil(19.72,.56,k*i,.24,.92,.78,0xcbbb99);
  }
  dil(16,1.85,k*11.76,4.4,1.7,.12,bila,'drevo');
  napis(k>0?'a² + b² = c²':'А Б В Г Д Е',16,1.85,k*11.68,4.26,1.56,k>0?Math.PI:0,'#1a3731','#aaa994');
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){
    const x=13.75+j*2.15+mezi(-.13,.13),z=k*(2.3+i*2.65);
    if(k<0&&j===0&&i===1)continue;
    blok(x,z-k*.31,1.42,1.29);
    dil(x,.76,z,1.41,.09,.67,bila,'drevo');
    dil(x,.55,z+k*.27,1.37,.35,.055,0xc6bc97,'drevo');
    for(const a of [-1,1])for(const b of [-1,1]){
      dil(x+a*.62,.36,z+b*.26,.044,.72,.044,kov);
      dil(x+a*.2,.21,z+k*(-.8+b*.2),.034,.42,.034,rez);
    }
    dil(x,.44,z-k*.8,.49,.05,.49,bila,'drevo');
    dil(x,.72,z-k*1.03,.49,.55,.055,bila,'drevo');
    if(nah()<.7)dil(x+.23,.814,z,.3,.01,.21,0xeee1c4,'listy',nah());
  }
  for(let j=0;j<9;j++){
    const z=k*(7.6+j*.43);
    dil(8.43,1,z,.46,2,.41,vyber([0x729692,0x88aa99,0xb19174]),'zed');
    for(let i=0;i<4;i++)dil(8.67,1.8-i*.05,z,.015,.022,.23,0x192727);
  }
  blok(8.43,k*9.32,.5,3.9);
  for(let j=0;j<3;j++){
    const z=k*(2+j*4);
    const visici=j===1;
    dil(10,visici?3.29:3.81,z,.33,.16,1.8,kov,'beton',0,0,visici?.6:0);
    for(const x of [9.93,10.07])dil(x,visici?3.22:3.72,z,.05,.05,1.72,bila,'dlazba',0,0,visici?.6:0);
    if(visici)dil(10,3.4,z+.71,.018,1.2,.018,kov);
  }
  for(let j=0;j<16;j++)dil(10+Math.cos(j)*.68,.016+j*.001,k*(3.52+Math.sin(j)*1.3),.24,.006,.3,bila,'listy',j);
  // Utržená dvířka pod řadou skříněk.
  dil(9,.15,9*k,.43,.04,1.87,0x729692,'zed',.23,.57);
}
// Shluky listí, úlomky omítky, spadlé desky
for(let j=0;j<290;j++){
  const cx=mezi(-7.9,19.9),cz=mezi(-12,12);
  for(let i=0;i<24;i++){
    const x=cx+mezi(-1,1)*nah(),z=cz+mezi(-1,1)*nah();
    if(Math.abs(x)<1.1&&z>6&&z<9)continue;
    const y=Math.abs(x)<5&&Math.abs(z)<9?-1.98:.008;
    const l=mezi(.04,.18);
    if(nah()<.23)dil(x,y+.012,z,l,.035,l*nah(),vyber([bila,0x938776,0xc2bdb2]),'beton',nah()*6,.11);
    else dil(x,y+.008,z,l,.006,l*.58,vyber([0x774524,0xae692a,0x654425,0xd0953c,0x796125]),'listy',nah()*6,mezi(-.25,.25),.15,list);
  }
}
for(let i=0;i<22;i++)dil(mezi(-3.8,3.8),-1.94,mezi(-7,5),mezi(.6,2.4),.06,.16,bila,'drevo',nah()*6,.05);
// Břízy za okny
for(const k of [-1,1])for(let i=0;i<42;i++){
  const x=k<0?mezi(-22,-10):mezi(22,31),z=mezi(-28,28),v=mezi(6,19);
  dil(x,v*.5-3,z,.21,v,.23,0xc8bc99,'zed',0,mezi(-.09,.09),0,valec);
  for(let j=0;j<13;j++){
    const a=nah()*6.28,y=v-3-mezi(0,6),dx=Math.cos(a),dz=-Math.sin(a);
    dil(x+dx,y,z+dz,3,.055,.061,0x483524,'beton',a,.74);
    for(let n=0;n<9;n++)dil(x+dx*2+mezi(-1,1),y+mezi(.2,2),z+dz*2+mezi(-1,1),mezi(.35,1.6),.32,.8,vyber([0x8c853c,0x545e2e,0xb79942,0x747134]),'listy',nah()*6,nah()-.5,nah(),koruna);
  }
}
sestav();
const klavesy=new Set(), packa=$('#packa'), panel=$('aside');
let minX,minY,uhel,sklon,oblast,prst,ovladac,dx=0,dz=0;
function start(){
  kamera.position.set(4.4,1.66,10.55);
  uhel=.53;sklon=-.13;panel.hidden=true;
}
start();
function otoc(x,y){
  uhel-=x*.004;
  sklon=T.MathUtils.clamp(sklon-y*.004,-1.49,1.49);
}
canvas.onpointerdown=e=>{
  panel.hidden=true;
  document.activeElement.blur();
  canvas.setPointerCapture(e.pointerId);
  if(e.pointerType==='touch'&&e.clientX<innerWidth*.45){
    ovladac=e.pointerId;
    packa.style.left=e.clientX-46+'px';
    packa.style.top=e.clientY-46+'px';
  }else {prst=e.pointerId;minX=e.clientX;minY=e.clientY}
};
canvas.onpointermove=e=>{
  if(e.pointerId===ovladac){
    const r=packa.getBoundingClientRect();
    dx=e.clientX-r.left-46; dz=e.clientY-r.top-46;
    const delka=Math.max(32,Math.hypot(dx,dz));
    dx/=delka;dz/=delka;
    packa.firstChild.style.transform='translate('+dx*32+'px,'+dz*32+'px)';
  }else if(e.pointerId===prst&&!document.pointerLockElement){
    otoc(e.clientX-minX,e.clientY-minY);
    minX=e.clientX;minY=e.clientY;
  }
};
function uvolni(){
  dx=dz=0;ovladac=null;
  packa.style.cssText=packa.firstChild.style.cssText='';
}
canvas.onlostpointercapture=e=>{
  if(e.pointerId===ovladac)uvolni();
  if(e.pointerId===prst)prst=null;
};
canvas.ondblclick=()=>canvas.requestPointerLock?.();
document.onmousemove=e=>{if(document.pointerLockElement===canvas)otoc(e.movementX,e.movementY)};
window.onblur=()=>{klavesy.clear();uvolni();prst=null};
$('#pomoc').onclick=()=>panel.hidden=!panel.hidden;
$('#domu').onclick=start;
$('#cele').hidden=!document.fullscreenEnabled;
$('#cele').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
$('#svit').onclick=()=>{
  baterka.intensity=baterka.intensity?0:115;
  baterka.shadow.autoUpdate=!!baterka.intensity;
  $('#svit').setAttribute('aria-pressed',String(!!baterka.intensity));
};
window.onkeydown=e=>{
  if(e.code==='Escape')panel.hidden=true;
  if(e.code==='KeyF'&&!e.repeat)$('#svit').click();
  if(e.code.startsWith('Arrow')){
    if(e.target.type==='range')return;
    e.preventDefault();
  }
  klavesy.add(e.code);
};
window.onkeyup=e=>klavesy.delete(e.code);
const stisk=(...a)=>Number(a.some(k=>klavesy.has(k)));
function vyska(x,z){
  if(Math.abs(x)>=5||Math.abs(z)>=9)return 0;
  if(Math.abs(x)<1&&z>=6)return (z-9)*2/3;
  return -2;
}
const p=kamera.position;
function volno(x,z){
  if(Math.abs(vyska(x,z)-vyska(p.x,p.z))>.24)return false;
  return !prekazky.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d);
}
function krok(dt){
  const a=dx+stisk('KeyD','ArrowRight')-stisk('KeyA','ArrowLeft');
  const b=dz+stisk('KeyS','ArrowDown')-stisk('KeyW','ArrowUp');
  const rychlost=dt*(stisk('ShiftLeft','ShiftRight')?5:2.9)/Math.max(1,Math.hypot(a,b));
  const x=p.x+(a*Math.cos(uhel)+b*Math.sin(uhel))*rychlost;
  const z=p.z+(b*Math.cos(uhel)-a*Math.sin(uhel))*rychlost;
  if(volno(x,p.z))p.x=x;
  if(volno(p.x,z))p.z=z;
  p.y=1.66+vyska(p.x,p.z);
  kamera.rotation.set(sklon,uhel,0,'YXZ');
  const misto=p.x<8?(p.y<1?'Dno bazénu':'Plavecká hala'):p.x<12?'Chodba':p.z>0?'Třída 101':'Třída 102';
  if(oblast!==misto){oblast=misto;$('#mistnost').textContent=misto}
  baterka.position.copy(p);
  kamera.getWorldDirection(baterka.target.position).add(p);
}
function zmenRozmer(){
  kamera.aspect=innerWidth/innerHeight;
  kamera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(2100000/(innerWidth*innerHeight))));
  renderer.setSize(innerWidth,innerHeight);
  renderer.getDrawingBufferSize(rozmer);
}
window.onresize=()=>{posledni='';zmenRozmer()};
canvas.addEventListener('webglcontextrestored',()=>{
  posledni='';
  slunce.shadow.needsUpdate=true;
});
zmenRozmer();
const cas=new T.Clock();
// Při zastavení nechat GPU odpočívat. Změny textur a stínů vynutí překreslení.
let posledni='',nacteno=0;
T.DefaultLoadingManager.onLoad=()=>nacteno++;
function snimek(){
  krok(Math.min(.06,cas.getDelta()));
  const stav=[p.x,p.z,uhel,sklon,rozmer.x,rozmer.y,baterka.intensity,nacteno].join(',');
  if(stav!==posledni||slunce.shadow.needsUpdate){
    renderer.render(svet,kamera);
    posledni=stav;
  }
  $('#stav').hidden=true;
  requestAnimationFrame(snimek);
}
snimek();
