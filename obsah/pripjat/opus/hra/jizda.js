// Pripjať, 4. kapitola – jízda na kole ve scéně: nasednutí, řídítka před očima, zvonek, náraz a pád. Fyzika je v kolo.js, kolo samo stojí v útočišti (utociste.js).
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {jed,noveJizda,vBrasne,KOLO} from './kolo.js';
import {tvarVeci,latkaVeci,ruceTvar} from '../boj/modely.js';
const {sin,cos,min,max,abs,hypot,exp,tan,atan2,PI,random}=Math,M=.4,uhl=a=>atan2(sin(a),cos(a));

// k = {c,ui,stav,uloz,nep(),boj(),uto(),tisk,strana}
export function vytvorJizdu(k){
  const {c,ui}=k,S=k.stav,poz=c.poz,mesto=c.mesto;let q=null,j=null,zaCvak=0,zaVitr=0,zaUloz=0,zaZvon=0,cas=0,kde=[0,0],kroky=0;
  const svit={value:.95},uSl={value:.5},uBat={value:0},lat=latkaVeci({pohled:true,svit,uni:{uSl,uBat}}),g=new T.Group(),d=new T.Group(),rid=new T.Group();g.name='riditka';g.visible=false;g.add(d);d.add(rid);c.svet.add(g);
  const mesh=(t,o)=>{const m=new T.Mesh(t,lat);m.frustumCulled=false;m.renderOrder=-1;o.add(m);return m};mesh(tvarVeci('_riditka'),rid);for(const s of [-1,1]){const r=mesh(ruceTvar(false),rid);r.scale.set(s<0?-1:1,1,1);r.position.set(s*.270,.030,.022);r.rotation.set(.62,0,s*PI/2)}lat.side=T.DoubleSide;
  function nasedni(w){if(q)return false;if(k.boj().zanepr){return false}q=w;j=noveJizda(w.u||0);poz.x=w.x;poz.z=w.z;poz.y=mesto.vyska(w.x,w.z);c.otoc(w.u||0);k.boj().ruka.vyber(null);k.stavba().vypni();c.postoj(0);c.zvuk.klik();zaUloz=2;return true}
  // kolo zůstane stát vedle; kam = null, když se hráč mezitím ocitl jinde
  function sesedni(pad=false){if(!q)return;const w=q,b=k.boj();w.u=j.u;const px=cos(j.u),pz=-sin(j.u);w.x=poz.x;w.z=poz.z;w.y=mesto.vyska(w.x,w.z);for(const s of [-.75,.75,0]){const p={x:poz.x+px*s,z:poz.z+pz*s};if(mesto.dum(p.x,p.z)<.35||!mesto.volno(p.x,p.z,.25)||mesto.vodaV(p.x,p.z)<.5)continue;poz.x=p.x;poz.z=p.z;break}
    q=null;j=null;g.visible=false;c.zastav();b.ruka.vyber(S().boj.ruka);k.uto().obnov();if(pad){c.zvuk.plechRana();c.trhni((random()-.5)*.3,-.12)}else c.zvuk.klik();k.uloz()}
  const slez={popis:()=>'Sesednout z kola',akce:()=>sesedni()};
  return {nasedni,sesedni,slez,get jede(){return !!q},get kolo(){return q},get j(){return j},get v(){return j?abs(j.v):0},
    zazvon(){if(zaZvon>0||!q)return;zaZvon=.5;c.zvuk.zvonekKola();k.nep().hluk(26)},
    // vrací rychlost ve světě [vx,vz]; main.js s ní hráče posune
    pohyb(dt,{plyn,sprint,kam}){const x=poz.x-sin(j.u)*1.1,z=poz.z-cos(j.u)*1.1,svah=(mesto.vyska(x,z)-mesto.vyska(poz.x,poz.z))/1.1;j.v0=j.v;jed(j,dt,{plyn,sprint,kam,trava:mesto.povrch(poz.x,poz.z)==='trava',voda:mesto.vodaV(poz.x,poz.z)<0,svah:max(-.25,min(.25,svah)),naklad:vBrasne(q)/KOLO.brasna*.25});kde=[poz.x,poz.z];return [-sin(j.u)*j.v,-cos(j.u)*j.v]},
    // po posunu: kolik se doopravdy ujelo; náraz zastaví
    poPohybu(dt){const s=hypot(poz.x-kde[0],poz.z-kde[1]),ma=abs(j.v)*dt;if(ma>.002&&s<ma*.55){const v=abs(j.v);j.v*=s<ma*.2?.12:.6;if(v>3.2&&!(j.zaN>0)){j.zaN=.6;c.zvuk.plechRana();c.trhni((random()-.5)*.06,.03);k.nep().hluk(20);if(v>7.2){ui.hlaska('Pozor na zatáčky!',2.5)}}}j.zaN=(j.zaN||0)-dt;kroky+=s;
      q.x=poz.x;q.z=poz.z;q.y=poz.y;q.u=j.u},
    krok(dt){if(!q)return;cas+=dt;zaZvon-=dt;const v=abs(j.v);
      if(v>.6&&(zaCvak-=dt)<0){zaCvak=max(.05,.34/max(1,v));const t=mesto.povrch(poz.x,poz.z)==='trava';c.zvuk.koloJede(min(1,v/8),t)}
      if((zaUloz-=dt)<0){zaUloz=8;k.uloz()}
      // řídítka: natočení podle kola, sklon jen napůl podle pohledu, ať jsou vidět
      const K=c.kam,u=uhl(j.u-c.kde().uhel),sk=c.kde().sklon,t=tan(K.fov*PI/360)/tan(c.zaklad()*PI/360),ven=max(.08,min(1,(c.den().v+5)/13));g.visible=true;g.position.copy(K.position);g.quaternion.setFromEuler(new T.Euler(sk*.42,c.kde().uhel+u*.92,j.nak*.55,'YXZ'));g.scale.set(M*t,M*t,M);
      d.position.set(0,-.40+sin(cas*17)*.0025*min(1,v/4),-.66);rid.rotation.set(0,j.rid*.75,0);svit.value+=(.95*ven+.03-svit.value)*(1-exp(-dt*5));uSl.value+=((ven>.5?.5:0)-uSl.value)*(1-exp(-dt*4));uBat.value=k.sviti()?.05:0},
    zrus(){g.visible=false;c.svet.remove(g);q=null}}}
