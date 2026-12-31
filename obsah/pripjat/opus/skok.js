// Pripjať (Opus 5.6) – skok, seskok a vylezení na okraj. Čistá pravidla bez DOM a bez three.js (testuje _test/pripjat_skok_test.js).
// k = {poz, rych, vyska(x,z) = podlaha bez nábytku, prekazky() = [[x0,x1,z0,z1,vršek?]] nebo kusy(x,z) = [vršky v bodě, undefined = plné], uvnitr(x,z) = ve škole nebo v domě,
// naVezi(), slez() = konec věže, vDome() = stěny hlídá domy/vnitrek.js, pristup(x,z) = nestojí mezi námi zeď, strop(x,z) = nejvyšší místo pro temeno,
// venku() = stojí se venku na postavených blocích (Přežití): podlaha tam má zápornou výšku a nikdy se nevyskakuje z bloku nahoru samo}
export const G=9.81, VYSKOK=3.13, SCHOD=.24, DOSAH=1.45;     // 3,13 m/s = výskok 0,5 m; vylézt jde do 1,45 m (hrana mělčiny je 1,25)
const {sin,cos,min,max,abs,hypot,sqrt}=Math, OKOLI=[[.24,0],[-.24,0],[0,.24],[0,-.24]], hladce=t=>t*t*(3-2*t);
export const PRKNO={x:.36,z0:-11.05,z1:-6.95};               // kde se dá stát na skokanské věži

export function vytvorSkok(k){
  const {poz,rych}=k;let vzduch=false,vy=0,lezu=null,splh=null,pruz=0,pruzV=0,px=poz.x,py=poz.y,pz=poz.z;
  const v=(p,x,z)=>x>p[0]&&x<p[1]&&z>p[2]&&z<p[3];
  const kusy=k.kusy||((x,z)=>{const o=[];for(const p of k.prekazky())if(v(p,x,z))o.push(p[4]);return o}),dum=()=>!!k.vDome?.();
  // nejvyšší plocha, na které se v daném bodě dá stát, když mám nohy ve výšce y
  const vrsek=(x,z,y=1e3)=>{let h=k.vyska(x,z);if(k.uvnitr(x,z)&&!k.naVezi())for(const t of kusy(x,z))if(t>h&&t<=y+SCHOD)h=t;return h};
  const pevna=(x,z,y)=>kusy(x,z).some(t=>!(t<=y+SCHOD));
  const stena=(x,z,a,b)=>k.vyska(x+a,z+b)-poz.y>.42;
  // těsně u stěny se nesmí dál k ní, pryč nebo podél ano
  const kestene=(x,z)=>!dum()&&OKOLI.some(([a,b])=>stena(x,z,a,b)&&(!stena(poz.x,poz.z,a,b)||(x-poz.x)*a+(z-poz.z)*b>0));
  // smí se tělo ve výšce poz.y posunout na x, z? (ve vzduchu a na nábytku; po podlaze chodí main.js sám)
  function smi(x,z){
    if(k.naVezi())return abs(x)<PRKNO.x&&z>PRKNO.z0;
    if(!k.uvnitr(x,z))return k.vyska(x,z)<=poz.y+SCHOD&&!pevna(x,z,poz.y);
    return !(vrsek(x,z,poz.y)>poz.y+SCHOD||pevna(x,z,poz.y)&&!pevna(poz.x,poz.z,poz.y)||kestene(x,z))}
  const vpred=u=>[-sin(u),-cos(u)];
  // hrana před očima, na kterou jde vylézt: {x,z,y} cíle, nebo {vysoko:true}
  function hrana(u){
    if(k.naVezi()||!k.uvnitr(poz.x,poz.z))return null;const [fx,fz]=vpred(u);
    let h0=0;for(let d=.05;d<=.8;d+=.05){const x=poz.x+fx*d,z=poz.z+fz*d;if(!k.uvnitr(x,z)||kusy(x,z).some(t=>!t))return null;
      const h=vrsek(x,z)-poz.y,skokem=h-h0>.25;h0=h;if(!skokem||h<=.3)continue;   // schody a šikmé dno nejsou hrana
      if(h>DOSAH)return {vysoko:true};if(k.pristup&&!k.pristup(x,z))return null;
      for(const o of [.22,.14,.06]){const cx=x+fx*o,cz=z+fz*o,y=poz.y+h;if(k.uvnitr(cx,cz)&&!pevna(cx,cz,y)&&abs(vrsek(cx,cz)-y)<.05)return {x:cx,z:cz,y}}return null}
    return null}
  // sráz před očima: hloubka v metrech, nebo 0
  function sraz(u){
    if(!k.uvnitr(poz.x,poz.z))return 0;const [fx,fz]=vpred(u);if(k.naVezi())return fz>.6&&poz.z>-8.9?poz.y-k.pod(poz.x+fx,PRKNO.z1+.9):0;
    let m=0,h0=0;for(let d=.05;d<=.95;d+=.05){const x=poz.x+fx*d,z=poz.z+fz*d;if(!k.uvnitr(x,z)||pevna(x,z,poz.y)||k.pristup&&!k.pristup(x,z))break;const h=poz.y-vrsek(x,z,poz.y);if(m||h-h0>.35)m=max(m,h);h0=h}return m}
  function lez(h){lezu={t:0,T:.32+.42*(h.y-poz.y),x0:poz.x,y0:poz.y,z0:poz.z,...h};vzduch=false;vy=0;rych.x=rych.z=0}
  const api={
    get vzduch(){return vzduch},get leze(){return !!lezu},get plosina(){const h=vrsek(poz.x,poz.z,poz.y);return !vzduch&&h>k.vyska(poz.x,poz.z)+.01?h:0},
    get naBloku(){return !vzduch&&!!k.venku?.()&&vrsek(poz.x,poz.z,poz.y)>k.vyska(poz.x,poz.z)+.01},
    // žebřík: po dobu snímku neplatí tíže, v = rychlost nahoru
    splhej(v){splh=v},
    get oci(){return pruz},hrana,sraz,smi,vrsek,
    nul(){vzduch=false;vy=0;lezu=splh=null;pruz=pruzV=0;px=poz.x;py=poz.y;pz=poz.z},
    // přenesení jinam (nabídka míst, žebřík, uložená hra): konec skoku
    presun(){if(hypot(poz.x-px,poz.y-py,poz.z-pz)<1)return false;api.nul();return true},
    // mezerník: 'leze' | 'skok' | 'vysoko' | ''
    skoc(u,{voda=false}={}){
      if(lezu)return '';const h=hrana(u);if(h&&!h.vysoko&&(vzduch||h.y-poz.y>.52||poz.y<-.3)){lez(h);return 'leze'}if(vzduch)return '';
      const [fx,fz]=vpred(u),s=sraz(u),vp=rych.x*fx+rych.z*fz;vzduch=true;vy=VYSKOK*(voda?.82:1);
      const chci=s&&k.naVezi()?max(1.7,(PRKNO.z1+.2-poz.z)/.6):1.7;if((s||h&&!h.vysoko)&&vp<chci){const c=chci-max(0,vp);rych.x+=fx*c;rych.z+=fz*c}
      return h?.vysoko&&poz.y<-.3?'vysoko':'skok'},
    // chodba po nábytku a let; vrací true, když vodorovný pohyb řeší skok (ne main.js)
    get ridi(){return vzduch||!!lezu||(k.venku?.()?api.naBloku:api.plosina>0)},
    posun(dx,dz){const x=poz.x+dx,z=poz.z+dz;if(smi(x,poz.z))poz.x=x;else rych.x*=.3;if(smi(poz.x,z))poz.z=z;else rych.z*=.3},
    // svislý pohyb za snímek; vrací rychlost dopadu v m/s, jinak 0
    krok(dt){
      let dopad=0;
      if(lezu){const l=lezu;l.t=min(1,l.t+dt/l.T);poz.y=l.y0+(l.y-l.y0)*hladce(min(1,l.t/.72));const s=hladce(max(0,(l.t-.45)/.55));poz.x=l.x0+(l.x-l.x0)*s;poz.z=l.z0+(l.z-l.z0)*s;if(l.t>=1){lezu=null;pruzV-=.5}}
      else if(splh!=null){const st=k.strop?.(poz.x,poz.z),f=vrsek(poz.x,poz.z,poz.y);let y=poz.y+splh*dt;if(st)y=min(y,st-1.8);poz.y=max(f,y);vzduch=false;vy=0;splh=null}
      else{
        if(k.naVezi()&&vzduch&&poz.z>PRKNO.z1)k.slez();
        if(!vzduch&&!k.naVezi()&&!k.venku?.()&&k.uvnitr(poz.x,poz.z)&&pevna(poz.x,poz.z,poz.y)){const h=vrsek(poz.x,poz.z);if(!pevna(poz.x,poz.z,h))poz.y=h}   // uložená pozice na nábytku
        const pod=vrsek(poz.x,poz.z,poz.y);if(!vzduch&&poz.y-pod>.36){vzduch=true;vy=0}
        if(vzduch){const n=max(1,Math.ceil(dt/.01));for(let i=0;i<n&&vzduch;i++){const h=dt/n;vy-=G*h;poz.y+=vy*h;{const st=k.strop?.(poz.x,poz.z);if(st&&poz.y+1.8>st&&vy>0){poz.y=st-1.8;vy=0}}const f=vrsek(poz.x,poz.z,poz.y);if(vy<=0&&poz.y<=f){dopad=-vy;poz.y=f;vzduch=false;vy=0}}
          if(dopad)pruzV-=min(7,dopad*.75)}
        else poz.y+=(pod-poz.y)*(1-Math.exp(-dt*14));
        // odtlačit od stěny bazénu, pod kterou padám nebo stojím moc těsně
        if(k.uvnitr(poz.x,poz.z)&&!k.naVezi()&&!dum())for(const [a,b] of OKOLI)if(stena(poz.x,poz.z,a,b)){const x=poz.x-Math.sign(a)*dt*1.6,z=poz.z-Math.sign(b)*dt*1.6;if(!pevna(x,z,poz.y)&&k.vyska(x,z)<=poz.y+SCHOD){poz.x=x;poz.z=z}}}
      for(let i=0,n=max(1,Math.ceil(dt/.01));i<n;i++){const h=dt/n;pruzV+=(-90*pruz-15*pruzV)*h;pruz+=pruzV*h}
      px=poz.x;py=poz.y;pz=poz.z;return dopad}};
  return api;
}
export const dobaPadu=h=>sqrt(2*h/G);
