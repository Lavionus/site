// Pripjať, 4. kapitola – útočiště ve scéně: postavené vybavení (truhla, vařič, lampa, sud, plechovky), budík a voda z řeky. Pravidla jsou v tabor.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as B from '../boj/pravidla.js';
import * as U from './tabor.js';
import {vec,latkaVeci} from '../boj/modely.js';
import {Dily} from '../mesto/latky.js';
import {castice} from './castice.js';
const {hypot,sin,cos,atan2,min,max,abs,PI,floor,exp}=Math;
import {RECEPTY,jdeVyrobit} from './preziti.js';
const VYS={truhla:.5,varic:.22,lampa:.2,sud:.9,alarm:.24,ohniste:.35,ponk:.95,vyhen:1.0},POLOMER={truhla:.46,varic:.16,lampa:.12,sud:.36,alarm:.1,ohniste:.40,ponk:.62,vyhen:.52},OTEVRIT={truhla:'Otevřít truhlu',varic:'Použít vařič',lampa:'Lampa',sud:'Sud na dešťovku',alarm:'Sebrat plechovky',ohniste:'Vařit na ohništi',ponk:'Pracovat na ponku',vyhen:'Použít výheň'};
export const BUDIK={cas:14,dosah:46};

// k = {c,ui,stav,uloz,nep(),tisk,strana}
export function vytvorUtociste(k){
  const {c,ui}=k,S=k.stav,domy=c.domy,mesto=c.mesto,poz=c.poz,ko=new T.Group();ko.name='utociste';c.svet.add(ko);
  let kusy=[],zvoni=[],svetlo=null,jas=0,zaSvit=0,posl=null;
  const tady=q=>(domy.D?.bi??null)===q.bi,patro=q=>q.bi==null||q.n===domy.n;

  function obnov(){for(const m of kusy)m.removeFromParent();kusy=S().pz.vec.map(q=>{const m=vec(q.typ,{value:q.bi==null?.9:.35});m.position.set(q.x,q.y+.003,q.z);m.rotation.y=q.u||0;m.q=q;ko.add(m);
      if(q.typ==='lampa'){m.plamen=castice('plamen');m.plamen.position.y=.136;m.add(m.plamen)}
      if(q.typ==='ohniste'||q.typ==='vyhen'){m.plamen=castice('plamen');m.plamen.scale.setScalar(1);const U=m.plamen.material.uniforms,o=q.typ==='ohniste';U.roz.value=o?.17:.14;U.vys.value=o?.52:.26;U.vel.value=o?.26:.2;U.vitr.value=o?.10:0;m.plamen.geometry.instanceCount=o?22:16;m.plamen.position.set(0,o?.10:.12,o?0:.16);m.add(m.plamen)}
      if(q.typ==='sud'){const d=new Dily();d.pridej(new T.CircleGeometry(.262,26).rotateX(-PI/2),0x26352f);m.voda=new T.Mesh(d.hotovo(),latkaVeci({svit:m.svit}));m.voda.renderOrder=1;m.add(m.voda)}return m})}
  // místo před hráčem; null = nevejde se
  function misto(typ){const D=domy.D,kde=U.STAVBY[typ].kde,r=POLOMER[typ],u=c.kde().uhel,d=typ==='alarm'?.95:.75+r;if(kde==='d'&&!D){ui.hlaska('Tohle patří dovnitř. Postav to v domě.',3);return null}if(kde==='v'&&D){ui.hlaska('Tohle patří ven, pod širé nebe.',3);return null}
    const x=poz.x-sin(u)*d,z=poz.z-cos(u)*d,ne=()=>{ui.hlaska('Tady není místo.',2);return null};if(c.strecha?.()||c.vSkole(poz.x,poz.z)||c.vSkole(x,z))return ne();
    if(D){if(!domy.vidi(poz.x,poz.z,x,z))return ne();const [a,b]=D.mistni(x,z),p={a,b};domy.patroP(domy.n).vytlac(p);if(hypot(p.a-a,p.b-b)>r*.8+.05)return ne()}else if(mesto.dum(x,z)<r||mesto.vodaV(x,z)<.6||!mesto.smiVen(x,z)||!mesto.volno(x,z,r*.8))return ne();
    if(S().pz.vec.some(q=>tady(q)&&patro(q)&&abs(q.y-poz.y)<1.5&&hypot(q.x-x,q.z-z)<r+POLOMER[q.typ]))return ne();const y=D?D.y0+domy.n*D.fh:k.podlaha?.(x,z,poz.y)??mesto.vyska(x,z);if(!D&&(abs(y-poz.y)>1.3||k.plno?.(x,z,y)))return ne();return {x,z,y,u,bi:D?D.bi:null,n:D?domy.n:0}}
  function postavVec(typ){const s=S();if(!B.kolik(s.boj,typ))return false;if(U.pocetStaveb(s,typ)>=U.STAVBY[typ].max){ui.hlaska(typ==='truhla'?'Truhlu už máš. Nejdřív ji vyprázdni a sbal.':'Víc už jich nepotřebuješ.',3);return false}const m=misto(typ);if(!m||!U.postav(s,typ,m))return false;c.zvuk.narazDo();obnov();k.uloz();if(typ==='sud')ui.hlaska('Sud se naplní, až začne pršet.',4);return true}
  function sbal(q){if(!U.sbal(S(),q)){ui.hlaska(q.typ==='truhla'&&U.vTruhle(S())+Object.keys(S().pz.truhla).length?'Truhla není prázdná.':'Batoh to nepobere.',3);return false}c.zvuk.sebrat();obnov();k.uloz();return true}

  // ---------- okna ----------
  const hotovo=(ok,zvuk,text)=>{if(ok){c.zvuk[zvuk]();if(text)ui.hlaska(text,3);k.uloz()}};
  function pouzij(q){const s=S(),b=s.boj,ma=j=>B.kolik(b,j);
    if(q.typ==='alarm'){if(sbal(q))ui.hlaska('Plechovky máš zpátky v batohu.',2.5);return}
    if(q.typ==='truhla'){c.zvuk.dvere();ui.truhla(s,{kg:k.kg,obrazky:k.obrazky(),uloz:(j,n)=>{const v=U.uloz(s,j,n);if(v)c.zvuk.sebrat();k.uloz();return v},vyndej:(j,n)=>{const v=U.vyndej(s,j,n);if(v)c.zvuk.sebrat();else ui.hlaska('Batoh je plný.',2);k.uloz();return v},sbal:()=>sbal(q)});return}
    if(U.PRACE.includes(q.typ)){pracuj(q);return}
    const bal={text:'Sbalit do batohu',fn:()=>sbal(q)};
    ui.zarizeni(()=>{const lih=['Líh v batohu',String(ma('lih'))],oh=q.typ==='ohniste',dolit=oh?{text:'Přiložit 2 dřeva',vyp:ma('drevo')<2||q.palivo>U.PALIVO,fn(){hotovo(U.prilej(s,q),'vzplanuti')}}:{text:'Dolít líh',vyp:!ma('lih')||q.palivo>(q.typ==='lampa'?U.LAMPA_H:U.PALIVO),fn(){hotovo(U.prilej(s,q),'nabrat')}};
      if(q.typ==='varic'||oh)return {nadpis:oh?'Ohniště':'Lihový vařič',radky:[['Zbývá vaření',String(q.palivo)],oh?['Dřevo v batohu',String(ma('drevo'))]:lih,['Voda z řeky',String(ma('kalna'))],['Konzervy',String(ma('konzerva'))],['Čaj',String(ma('caj'))]],
        tl:[{text:'Převařit vodu',hlavni:true,vyp:!ma('kalna')||!q.palivo,fn(){const n=U.prevar(s,q);hotovo(n,'bublani','Voda je čistá.');if(n){k.nep().hluk(5);if(oh)k.stopa?.(6)}}},{text:'Ohřát a sníst konzervu',vyp:!ma('konzerva')||!q.palivo||s.pz.jidlo>=97,fn(){hotovo(U.ohrej(s,q),'bublani','Teplé jídlo zasytí víc a vrátí síly.')}},{text:'Uvařit čaj',vyp:!ma('caj')||!ma('voda')||!q.palivo||s.pz.sily>=97&&s.pz.voda>=97,fn(){hotovo(U.uvarCaj(s,q),'bublani','Horký čaj postaví na nohy.')}},dolit,bal],pozn:oh?'Dvě dřeva stačí na dvě vaření. Kouř je cítit daleko.':'Jeden líh stačí na čtyři vaření. Prázdné láhve naplníš v řece.'};
      if(q.typ==='lampa')return {nadpis:'Lihová lampa',radky:[['Vydrží ještě',q.palivo>=1?`${floor(q.palivo)} h`:q.palivo>0?'méně než 1 h':'0 h'],lih],
        tl:[{text:q.sviti?'Zhasnout':'Rozsvítit',hlavni:true,vyp:!q.sviti&&q.palivo<=0,fn(){q.sviti=!q.sviti;hotovo(true,'klik')}},dolit,bal],pozn:'V noci je světlo z přízemí vidět ven a přiláká je.'};
      const l=floor(q.voda);return {nadpis:'Sud na dešťovku',radky:[['Láhví vody v sudu',`${l} / ${U.SUD_MAX}`],['Prázdné láhve',String(ma('lahev'))]],
        tl:[{text:'Naplnit láhve',hlavni:true,vyp:!l||!ma('lahev'),fn(){const n=U.naberZeSudu(s,q);if(!n)ui.hlaska('Batoh je plný.',2);hotovo(n,'nabrat')}},{text:'Napít se',vyp:!l||s.pz.voda>=97,fn(){hotovo(U.napijSe(s,q),'nabrat')}},bal],pozn:'Dešťovka je čistá, převařovat ji nemusíš.'}})}

  // ponk a výheň: vlevo co jde vyrobit, vpravo fronta a hotové kusy
  function pracuj(q){const s=S();ui.pracoviste(()=>({s,q,obrazky:k.obrazky(),recepty:Object.entries(RECEPTY).filter(([,R])=>R.u===q.typ),max:U.FRONTA,jde:j=>jdeVyrobit(s.boj,j)&&q.fronta.length<U.FRONTA,kutil:s.boj.um.includes('kutil'),
      zadej(j){if(U.zadej(s,q,j,RECEPTY[j])){c.zvuk[q.typ==='vyhen'?'vzplanuti':'kladivo']();k.nep().hluk(12);k.uloz()}else c.zvuk.nejde()},
      vezmi(){const r=U.vyzvedni(s,q);if(r.nalez.length){k.xp?.(r.nalez);k.nalez?.(r.nalez)}if(r.zbylo.length)ui.hlaska('Víc neuneseš.',2.5);k.uloz()},sbal:()=>sbal(q)}))}

  // ---------- budík ----------
  function zazvon(p){const D=domy.D,m=vec('budik',{value:D?.4:.8}),y=D?D.y0+domy.n*D.fh:mesto.vyska(p.x,p.z);m.position.set(p.x,y,p.z);m.rotation.y=Math.random()*6;ko.add(m);zvoni.push({m,x:p.x,y,z:p.z,t:0,za:.25,bi:D?D.bi:null})}
  function krokBudiku(dt){for(const w of [...zvoni]){w.t+=dt;const tu=(domy.D?.bi??null)===w.bi;w.m.visible=tu;if(w.t>BUDIK.cas+3||!tu&&w.t>2){w.m.removeFromParent();zvoni=zvoni.filter(q=>q!==w);continue}if(w.t>BUDIK.cas)continue;w.m.rotation.z=sin(w.t*90)*.06;if((w.za-=dt)<0){w.za=.52;if(tu){c.zvuk.zvoneni(k.tisk(w.x,w.z,w.y),k.strana(w.x,w.z));k.nep().laka(BUDIK.dosah,w.x,w.z,w.y)}}}}

  const reka={popis:()=>'Nabrat vodu z řeky',akce(){const n=U.naberZReky(S());if(!n){ui.hlaska('Batoh je plný.',2);return}c.zvuk.nabrat();ui.hlaska('Takhle ji nepij. Převař ji na vařiči.',4);k.nep().hluk(5);k.uloz()}};
  return {obnov,postav:postavVec,sbal,zazvon,get svetlo(){return svetlo},get kusy(){return kusy},get zvoni(){return zvoni},
    reka:()=>!domy.D&&!c.strecha?.()&&!c.vSkole(poz.x,poz.z)&&mesto.vodaV(poz.x,poz.z)<2.2&&B.kolik(S().boj,'lahev')?reka:null,
    cile(o){S().pz.vec.forEach((q,i)=>{if(!tady(q)||!patro(q)||hypot(q.x-poz.x,q.z-poz.z)>3.6)return;if(domy.D&&hypot(q.x-poz.x,q.z-poz.z)>1.3&&!domy.vidi(poz.x,poz.z,q.x,q.z))return;o['u_'+i]={p:[q.x,q.y+VYS[q.typ]*.7,q.z],vys:[q.y+.04,q.y+VYS[q.typ]+.1],dosah:2.3,popis:()=>S().pz.vec.includes(q)?OTEVRIT[q.typ]:null,akce(){pouzij(q)}}})},
    // rozsvícená lampa v přízemí je v noci vidět zvenku
    vidno:()=>!!domy.D&&S().pz.vec.some(q=>q.typ==='lampa'&&q.sviti&&q.n===0&&tady(q)),
    alarmDole:bi=>S().pz.vec.some(q=>q.typ==='alarm'&&q.bi===bi&&q.n===0),
    krok(dt){krokBudiku(dt);const nove=(zaSvit-=dt)<0;if(nove)zaSvit=.4;let L=null,mv=11;
      for(const m of kusy){const q=m.q,tu=tady(q),d=hypot(q.x-poz.x,q.z-poz.z);m.visible=tu&&d<90&&(q.bi==null||abs(q.n-domy.n)<2);if(!m.visible)continue;
        if(nove&&q.bi!=null){const bl=svetlo?.lampa?max(0,1-hypot(svetlo.x-q.x,svetlo.z-q.z)/7)*.5:0;m.svit.value=q.n===domy.n?min(1,domy.svit(q.x,q.y+.4,q.z)*1.1+.03+bl):.2}
        if(m.plamen){const ho=q.typ==='lampa'?q.sviti:q.typ==='ohniste'?q.palivo>0:q.fronta.length>0;m.plamen.visible=ho;m.plamen.jas.value=q.typ==='lampa'?min(1,q.palivo*2+.3):.9;if(ho&&nove&&d<9)c.zvuk[q.typ==='lampa'?'nic':'ohen']?.(k.tisk(q.x,q.z,q.y)*.35);if(ho&&patro(q)&&d<mv&&(d<1.2||domy.vidi(poz.x,poz.z,q.x,q.z))){mv=d;L=q}}
        if(m.voda){m.voda.visible=q.voda>.05;m.voda.position.y=.12+.70*q.voda/U.SUD_MAX}
        if(q.typ==='alarm'&&patro(q)){m.zv=(m.zv||0)-dt;if(m.zv<0)for(const w of k.nep().okolo(q.x,q.z,.85,q.bi,q.n)){if(w.v<.15)continue;m.zv=5;c.zvuk.plechovky(max(.35,k.tisk(q.x,q.z,q.y)),k.strana(q.x,q.z));ui.hlaska('Zachrastily plechovky.',3);break}if(m.zv>4)m.rotation.z=sin(m.zv*40)*.02*(m.zv-4)}
        if(patro(q)&&POLOMER[q.typ]>.3&&abs(q.y-poz.y)<1){const R=POLOMER[q.typ]+.2;if(d<R&&d>.01){const x=q.x+(poz.x-q.x)/d*R,z=q.z+(poz.z-q.z)/d*R;if(domy.D){const [a,b]=domy.D.mistni(x,z),p={a,b};domy.patroP(domy.n).vytlac(p);[poz.x,poz.z]=domy.D.svet(p.a,p.b)}else{const p={x,z};mesto.vytlac(p);poz.x=p.x;poz.z=p.z}}}}
      // světlo je jedno: plynule přejde, když se hráč přesune k jiné lampě
      if(L&&posl!==L&&jas>.03)jas=max(0,jas-dt*4);else{if(L)posl=L;jas+=((L?1:0)-jas)*(1-exp(-dt*6))}if(posl&&!tady(posl)){jas=0;posl=null}svetlo=posl&&jas>.02?{x:posl.x,y:posl.y+.66,z:posl.z,j:jas*(posl.typ==='ohniste'?1.15:.85),lampa:1}:null},
    zrus(){c.svet.remove(ko);for(const m of kusy)m.removeFromParent();kusy=[];zvoni=[]}}}
