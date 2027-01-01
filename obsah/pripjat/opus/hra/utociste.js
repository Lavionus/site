// Pripjať, 4. kapitola – útočiště ve scéně: postavené vybavení (truhla, vařič, lampa, sud, plechovky), budík a voda z řeky. Pravidla jsou v tabor.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as B from '../boj/pravidla.js';
import * as U from './tabor.js';
import {vec,latkaVeci,tvarVeci} from '../boj/modely.js';
import {Dily} from '../mesto/latky.js';
import {castice} from './castice.js';
import * as Z from './zahrada.js';
import * as E from './elektrina.js';
import {doBrasny,zBrasny,vBrasne,KOLO} from './kolo.js';
const {hypot,sin,cos,atan2,min,max,abs,PI,floor,exp}=Math;
import {RECEPTY,jdeVyrobit} from './preziti.js';
import {jakostVyrobku} from './uroven.js';
const VYS={truhla:.5,varic:.22,lampa:.2,sud:.9,alarm:.24,ohniste:.35,ponk:.95,vyhen:1.0,zahon:.3,oko:.2,kolo:.95,generator:.55,reflektor:1.4,samostril:.9},POLOMER={truhla:.46,varic:.16,lampa:.12,sud:.36,alarm:.1,ohniste:.40,ponk:.62,vyhen:.52,zahon:.70,oko:.16,kolo:.42,generator:.40,reflektor:.30,samostril:.38},OTEVRIT={truhla:'Otevřít truhlu',varic:'Použít vařič',lampa:'Lampa',sud:'Sud na dešťovku',alarm:'Sebrat plechovky',ohniste:'Vařit na ohništi',ponk:'Pracovat na ponku',vyhen:'Použít výheň',zahon:'Záhon',oko:'Oko na zajíce',kolo:'Nasednout na kolo',generator:'Elektrocentrála',reflektor:'Reflektor',samostril:'Samostříl'};
const POZN={truhla:'Truhlu už máš. Nejdřív ji vyprázdni a sbal.',kolo:'Kolo už máš. Podívej se na mapu, kde stojí.',generator:'Centrála stačí jedna.'};
export const BUDIK={cas:14,dosah:46};

// k = {c,ui,stav,uloz,nep(),tisk,strana}
export function vytvorUtociste(k){
  const {c,ui}=k,S=k.stav,domy=c.domy,mesto=c.mesto,poz=c.poz,ko=new T.Group();ko.name='utociste';c.svet.add(ko);
  let kusy=[],zvoni=[],svetlo=null,jas=0,zaSvit=0,posl=null;
  const tady=q=>(domy.D?.bi??null)===q.bi,patro=q=>q.bi==null||q.n===domy.n;

  function obnov(){for(const m of kusy)m.removeFromParent();kusy=S().pz.vec.map(q=>{const m=vec(q.typ,{value:q.bi==null?.9:.35});m.position.set(q.x,q.y+.003,q.z);m.rotation.y=q.u||0;m.q=q;ko.add(m);
      if(q.typ==='lampa'){m.plamen=castice('plamen');m.plamen.position.y=.136;m.add(m.plamen)}
      if(q.typ==='ohniste'||q.typ==='vyhen'){m.plamen=castice('plamen');m.plamen.scale.setScalar(1);const U=m.plamen.material.uniforms,o=q.typ==='ohniste';U.roz.value=o?.17:.14;U.vys.value=o?.52:.26;U.vel.value=o?.26:.2;U.vitr.value=o?.10:0;m.plamen.geometry.instanceCount=o?22:16;m.plamen.position.set(0,o?.10:.12,o?0:.16);m.add(m.plamen)}
      if(q.typ==='sud'){const d=new Dily();d.pridej(new T.CircleGeometry(.262,26).rotateX(-PI/2),0x26352f);m.voda=new T.Mesh(d.hotovo(),latkaVeci({svit:m.svit}));m.voda.renderOrder=1;m.add(m.voda)}
      if(q.typ==='reflektor'){m.cocka=new T.Mesh(new T.PlaneGeometry(.22,.14).rotateY(PI),new T.MeshBasicMaterial({color:new T.Color(5,4.6,3.8)}));m.cocka.position.set(0,1.44,-.0575);m.cocka.visible=false;m.add(m.cocka)}if(q.typ==='samostril')m.geometry=tvarVeci('_samoPata');return m});k.postaveno?.()}
  // co na záhonu roste a jestli je v oku zajíc
  function dopln(m){const q=m.q;if(q.typ==='zahon'){const s=Z.stupenRustu(q),kl=s?q.co+s:'';if(m.kl!==kl){m.kl=kl;if(m.rost){m.rost.removeFromParent();m.rost=null}if(s){m.rost=new T.Mesh(tvarVeci('_'+kl),latkaVeci({svit:m.svit}));m.rost.castShadow=m.rost.receiveShadow=true;m.rost.renderOrder=1;m.add(m.rost);c.stin()}}m.svit.value=.62+.3*(1-q.vlaha)}
    if(q.typ==='oko'&&q.chyceno!==!!m.zajic){if(m.zajic){m.zajic.zrus();m.zajic=null}else{const p=k.zajic?.();if(p){m.zajic=p;p.ko.position.set(.05,0,.10);p.ko.rotation.y=1.2;m.add(p.ko)}}}}
  // místo před hráčem; null = nevejde se
  function misto(typ){const D=domy.D,kde=U.STAVBY[typ].kde,r=POLOMER[typ],u=c.kde().uhel,d=typ==='alarm'?.95:.75+r;if(kde==='d'&&!D){ui.hlaska('Tohle patří dovnitř. Postav to v domě.',3);return null}if(kde==='v'&&D){ui.hlaska('Tohle patří ven, pod širé nebe.',3);return null}
    const x=poz.x-sin(u)*d,z=poz.z-cos(u)*d,ne=()=>{ui.hlaska('Tady není místo.',2);return null};if(c.strecha?.()||c.vSkole(poz.x,poz.z)||c.vSkole(x,z))return ne();
    if(D){if(!domy.vidi(poz.x,poz.z,x,z))return ne();const [a,b]=D.mistni(x,z),p={a,b};domy.patroP(domy.n).vytlac(p);if(hypot(p.a-a,p.b-b)>r*.8+.05)return ne()}else if(mesto.dum(x,z)<r||mesto.vodaV(x,z)<.6||!mesto.smiVen(x,z)||!mesto.volno(x,z,r*.8))return ne();
    if(S().pz.vec.some(q=>tady(q)&&patro(q)&&abs(q.y-poz.y)<1.5&&hypot(q.x-x,q.z-z)<r+POLOMER[q.typ]))return ne();const y=D?D.y0+domy.n*D.fh:k.podlaha?.(x,z,poz.y)??mesto.vyska(x,z);if(!D&&(abs(y-poz.y)>1.3||k.plno?.(x,z,y)))return ne();return {x,z,y,u,bi:D?D.bi:null,n:D?domy.n:0}}
  function postavVec(typ){const s=S();if(!B.kolik(s.boj,typ))return false;if(U.pocetStaveb(s,typ)>=U.STAVBY[typ].max){ui.hlaska(POZN[typ]||'Víc už jich nepotřebuješ.',3);return false}const m=misto(typ);if(!m)return false;if(typ==='oko')m.les=mesto.divoko(m.x,m.z);if(!U.postav(s,typ,m))return false;c.zvuk.narazDo();obnov();k.uloz();if(typ==='sud')ui.hlaska('Sud se naplní, až začne pršet.',4);if(typ==='oko')ui.hlaska(m.les>.35?'Dobré místo. Zkontroluj ho ráno.':'Mezi stromy by se zajíc chytil spíš.',4);if(typ==='reflektor'||typ==='samostril')if(!E.centrala(s)||hypot(E.centrala(s).x-m.x,E.centrala(s).z-m.z)>E.DOSAH_EL)ui.hlaska('Potřebuje elektrocentrálu do 16 metrů.',4);return true}
  function sbal(q){if(!U.sbal(S(),q)){ui.hlaska(q.typ==='truhla'&&U.vTruhle(S())+Object.keys(S().pz.truhla).length?'Truhla není prázdná.':q.typ==='kolo'&&Object.keys(q.zas).length?'Nejdřív vyndej věci z brašny.':q.naboje>0?'Nejdřív vyndej náboje.':q.fronta?.length||q.hotovo&&Object.keys(q.hotovo).length?'Nejdřív dovař a vezmi si jídlo.':'Batoh to nepobere.',3);return false}c.zvuk.sebrat();obnov();k.uloz();return true}

  // ---------- okna ----------
  const hotovo=(ok,zvuk,text)=>{if(ok){c.zvuk[zvuk]();if(text)ui.hlaska(text,3);k.uloz()}};
  function pouzij(q){const s=S(),b=s.boj,ma=j=>B.kolik(b,j);
    if(q.typ==='alarm'){if(sbal(q))ui.hlaska('Plechovky máš zpátky v batohu.',2.5);return}
    if(q.typ==='truhla'){c.zvuk.dvere();ui.truhla(s,{kg:k.kg,obrazky:k.obrazky(),uloz:(j,n)=>{const v=U.uloz(s,j,n);if(v)c.zvuk.sebrat();k.uloz();return v},vyndej:(j,n)=>{const v=U.vyndej(s,j,n);if(v)c.zvuk.sebrat();else ui.hlaska('Batoh je plný.',2);k.uloz();return v},sbal:()=>sbal(q)});return}
    if(U.PRACE.includes(q.typ)){pracuj(q);return}
    if(q.typ==='kolo'){k.nasedni(q);return}
    if(q.typ==='oko'&&q.chyceno){const r=Z.vyberOko(s,q);c.zvuk.hrabani();k.nalez?.(r.nalez);k.zkus?.(12);if(r.zbylo.length)k.naZem?.(r.zbylo,q);if(r.prasklo){s.pz.vec.splice(s.pz.vec.indexOf(q),1);obnov();ui.hlaska('V oku je zajíc, ale provázek praskl.',4)}else ui.hlaska('V oku je zajíc. Oko je znovu nastražené.',4);k.uloz();return}
    if(q.typ==='zahon'&&Z.zraly(q)){const co=q.co,r=Z.sklid(s,q);c.zvuk.hrabani();k.nalez?.(r.nalez);k.zkus?.(14);if(r.zbylo.length)k.naZem?.(r.zbylo,q);else ui.hlaska(Z.PLODINY[co].zpet?'Sklizeno. Semínko na další setbu máš v batohu.':'Sklizeno. Jednu bramboru si nech na sadbu.',4);k.uloz();return}
    const bal={text:'Sbalit do batohu',fn:()=>sbal(q)};
    if(q.typ==='zahon'){ui.zarizeni(()=>{const P0=Z.PLODINY,P=P0[q.co],voda=Z.cimZalit(s),zal={text:'Zalít',vyp:!voda||q.vlaha>.85,hlavni:!!P,fn(){hotovo(Z.zalij(s,q),'nabrat','Zalito. Láhev ti zůstala.')}},zb=P?(1-q.rust)*P.doba/(s.boj.um.includes('zahradnik')?1.33:1):0;
      return P?{nadpis:P.nazev,radky:[['Vyrostlo',Math.round(q.rust*100)+' %'],['Zbývá při zalévání',`${max(1,Math.round(zb))} h`],['Vláha',Math.round(q.vlaha*100)+' %'],['Voda z řeky',String(ma('kalna'))],['Čistá voda',String(ma('voda'))]],tl:[zal,{text:'Vytrhat',fn(){q.co=null;q.rust=0;hotovo(true,'hrabani')}}],pozn:'Jedno zalití vydrží asi den. Déšť zalije sám. V suchu rostliny skoro nerostou.'}
        :{nadpis:'Prázdný záhon',radky:[['Vláha',Math.round(q.vlaha*100)+' %'],...Object.values(P0).map(p=>[B.VECI[p.osivo].nazev,String(ma(p.osivo))])],tl:[...Object.entries(P0).map(([j,p],i)=>({text:p.sadit,hlavni:!i,vyp:!ma(p.osivo),fn(){hotovo(Z.zasad(s,q,j),'kopani')}})),zal,bal],pozn:'Semínka bývají v kuchyních a v dílnách. Něco má i Hryhorij.'}});return}
    if(q.typ==='oko'){ui.zarizeni(()=>({nadpis:'Oko na zajíce',radky:[['Místo',q.les>.35?'dobré, kolem jsou stromy':'slabé, kolem je málo stromů']],tl:[bal],pozn:'Zatím prázdné. Zajíci chodí nejvíc v noci.'}));return}
    if(q.typ==='generator'){ui.zarizeni(()=>{const na=s.pz.vec.filter(w=>(w.typ==='reflektor'||w.typ==='samostril')&&hypot(w.x-q.x,w.z-q.z)<=E.DOSAH_EL).length;return {nadpis:'Elektrocentrála',radky:[['Benzin v nádrži',`${q.palivo.toFixed(1).replace('.',document.documentElement.lang==='en'?'.':',')} / ${E.NADRZ} l`],['Vydrží ještě',`${floor(E.vydrzi(s,q))} h`],['Benzin v batohu',String(ma('benzin'))],['Připojeno',String(na)]],tl:[{text:q.bezi?'Vypnout':'Nastartovat',hlavni:true,vyp:!q.bezi&&q.palivo<=0,fn(){const r=E.prepniCentralu(q);if(r&&q.bezi)k.nep().hluk(30,q.x,q.z,q.y);hotovo(r,'plechRana')}},{text:'Dolít benzin',vyp:!ma('benzin')||q.palivo>E.NADRZ-1,fn(){hotovo(E.natankuj(s,q),'nabrat')}},bal],pozn:'Napájí reflektory, samostříly a elektrický drát do 16 metrů. Motor je slyšet a časem někoho přiláká.'}});return}
    if(q.typ==='reflektor'){ui.zarizeni(()=>({nadpis:'Reflektor',radky:[['Proud',E.napajeno(s,q.x,q.z)?'je':'není']],tl:[{text:q.sviti?'Zhasnout':'Rozsvítit',hlavni:true,fn(){q.sviti=!q.sviti;hotovo(true,'klik')}},bal],pozn:'Svítí, když běží elektrocentrála do 16 metrů. V noci je vidět zdaleka.'}));return}
    if(q.typ==='samostril'){ui.zarizeni(()=>({nadpis:'Samostříl',radky:[['Proud',E.napajeno(s,q.x,q.z)?'je':'není'],['Náboje',`${q.naboje} / ${E.SAMOSTRIL.max}`],['Náboje v batohu',String(ma('naboje'))]],tl:[{text:'Doplnit náboje',hlavni:true,vyp:!ma('naboje')||q.naboje>=E.SAMOSTRIL.max,fn(){hotovo(E.nabijSamostril(s,q),'zamek')}},{text:q.zap?'Vypnout hlídání':'Zapnout hlídání',fn(){q.zap=!q.zap;hotovo(true,'klik')}},{text:'Vyndat náboje',vyp:!q.naboje,fn(){hotovo(E.vybijSamostril(s,q),'zamek')}},bal],pozn:'Střílí jen po mrtvých, na které vidí, do 15 metrů. Výstřely jsou slyšet daleko.'}));return}
    ui.zarizeni(()=>{const lih=['Líh v batohu',String(ma('lih'))],oh=q.typ==='ohniste',dolit=oh?{text:'Přiložit 2 dřeva',vyp:ma('drevo')<2||q.palivo>U.PALIVO,fn(){hotovo(U.prilej(s,q),'vzplanuti')}}:{text:'Dolít líh',vyp:!ma('lih')||q.palivo>(q.typ==='lampa'?U.LAMPA_H:U.PALIVO),fn(){hotovo(U.prilej(s,q),'nabrat')}};
      if(q.typ==='varic'||oh)return {nadpis:oh?'Ohniště':'Lihový vařič',radky:[['Zbývá vaření',String(q.palivo)],oh?['Dřevo v batohu',String(ma('drevo'))]:lih,['Voda z řeky',String(ma('kalna'))],['Konzervy',String(ma('konzerva'))],['Čaj',String(ma('caj'))]],
        tl:[...(oh?[{text:'Vařit jídlo',hlavni:true,fn(){pracuj(q)}}]:[]),{text:'Převařit vodu',hlavni:!oh,vyp:!ma('kalna')||!q.palivo,fn(){const n=U.prevar(s,q);hotovo(n,'bublani','Voda je čistá.');if(n){k.nep().hluk(5);if(oh)k.stopa?.(6)}}},{text:'Ohřát a sníst konzervu',vyp:!ma('konzerva')||!q.palivo||s.pz.jidlo>=97,fn(){hotovo(U.ohrej(s,q),'bublani','Teplé jídlo zasytí víc a vrátí síly.')}},{text:'Uvařit čaj',vyp:!ma('caj')||!ma('voda')||!q.palivo||s.pz.sily>=97&&s.pz.voda>=97,fn(){hotovo(U.uvarCaj(s,q),'bublani','Horký čaj postaví na nohy.')}},dolit,bal],pozn:oh?'Dvě dřeva stačí na dvě vaření. Kouř je cítit daleko.':'Jeden líh stačí na čtyři vaření. Prázdné láhve naplníš v řece.'};
      if(q.typ==='lampa')return {nadpis:'Lihová lampa',radky:[['Vydrží ještě',q.palivo>=1?`${floor(q.palivo)} h`:q.palivo>0?'méně než 1 h':'0 h'],lih],
        tl:[{text:q.sviti?'Zhasnout':'Rozsvítit',hlavni:true,vyp:!q.sviti&&q.palivo<=0,fn(){q.sviti=!q.sviti;hotovo(true,'klik')}},dolit,bal],pozn:'V noci je světlo z přízemí vidět ven a přiláká je.'};
      const l=floor(q.voda);return {nadpis:'Sud na dešťovku',radky:[['Láhví vody v sudu',`${l} / ${U.SUD_MAX}`],['Prázdné láhve',String(ma('lahev'))]],
        tl:[{text:'Naplnit láhve',hlavni:true,vyp:!l||!ma('lahev'),fn(){const n=U.naberZeSudu(s,q);if(!n)ui.hlaska('Batoh je plný.',2);hotovo(n,'nabrat')}},{text:'Napít se',vyp:!l||s.pz.voda>=97,fn(){hotovo(U.napijSe(s,q),'nabrat')}},bal],pozn:'Dešťovka je čistá, převařovat ji nemusíš.'}})}

  function brasna(q){const s=S();c.zvuk.klik();ui.truhla(s,{nadpis:'Brašna na kole',misto:'V brašně',veci:q.zas,obsazeno:()=>`${k.kg(vBrasne(q))} / ${k.kg(KOLO.brasna)} kg`,pozn:'Klepnutím přesuneš jeden kus, materiál a náboje celé. Kolo s plnou brašnou se rozjíždí pomaleji.',kg:k.kg,obrazky:k.obrazky(),uloz:(j,n)=>{const v=doBrasny(s,q,j,n);if(v)c.zvuk.sebrat();else ui.hlaska('Brašna je plná.',2);k.uloz();return v},vyndej:(j,n)=>{const v=zBrasny(s,q,j,n);if(v)c.zvuk.sebrat();else ui.hlaska('Batoh je plný.',2);k.uloz();return v},sbal:()=>sbal(q),sbalText:'Sbalit kolo do batohu'})}
  // ponk a výheň: vlevo co jde vyrobit, vpravo fronta a hotové kusy
  function pracuj(q){const s=S(),lepsi=j=>B.VECI[j].druh!=='zbran'||B.lepsiKus(s.boj,j,jakostVyrobku(s))&&!q.fronta.some(f=>f.j===j)&&!q.hotovo[j];ui.pracoviste(()=>({s,q,obrazky:k.obrazky(),recepty:Object.entries(RECEPTY).filter(([,R])=>R.u===q.typ),max:U.FRONTA,jde:j=>jdeVyrobit(s.boj,j)&&lepsi(j)&&q.fronta.length<U.FRONTA&&(q.typ!=='ohniste'||q.palivo>0),kutil:q.typ!=='ohniste'&&s.boj.um.includes('kutil'),prilej:q.typ==='ohniste'?{text:'Přiložit 2 dřeva',vyp:B.kolik(s.boj,'drevo')<2||q.palivo>U.PALIVO,fn(){hotovo(U.prilej(s,q),'vzplanuti')}}:null,
      zadej(j){if(U.zadej(s,q,j,RECEPTY[j])){c.zvuk[q.typ==='vyhen'?'vzplanuti':q.typ==='ohniste'?'bublani':'kladivo']();k.nep().hluk(q.typ==='ohniste'?5:12);if(q.typ==='ohniste')k.stopa?.(4);k.uloz()}else c.zvuk.nejde()},
      vezmi(){const r=U.vyzvedni(s,q);if(r.nalez.length){k.xp?.(r.nalez);k.nalez?.(r.nalez)}const zb=r.zbylo.filter(([j])=>B.VECI[j].druh==='zbran');for(const [j] of zb)delete q.hotovo[j];if(zb.length)k.naZem?.(zb,q,jakostVyrobku(s));else if(r.zbylo.length)ui.hlaska('Víc neuneseš.',2.5);k.uloz()},
      jak:jakostVyrobku(s),opravy:q.typ==='ponk'?s.boj.zbrane.filter(z=>B.stavZbrane(s.boj,z)<95).map(z=>({z,stav:B.stavZbrane(s.boj,z),cena:B.cenaOpravy(s.boj,z),jde:B.jdeOpravit(s.boj,z),fn(){if(B.opravZbran(s.boj,z)){c.zvuk.kladivo();k.nep().hluk(10);k.uloz()}}})):null,sbal:()=>sbal(q)}))}

  // ---------- budík ----------
  function zazvon(p){const D=domy.D,m=vec('budik',{value:D?.4:.8}),y=D?D.y0+domy.n*D.fh:mesto.vyska(p.x,p.z);m.position.set(p.x,y,p.z);m.rotation.y=Math.random()*6;ko.add(m);zvoni.push({m,x:p.x,y,z:p.z,t:0,za:.25,bi:D?D.bi:null})}
  function krokBudiku(dt){for(const w of [...zvoni]){w.t+=dt;const tu=(domy.D?.bi??null)===w.bi;w.m.visible=tu;if(w.t>BUDIK.cas+3||!tu&&w.t>2){w.m.removeFromParent();zvoni=zvoni.filter(q=>q!==w);continue}if(w.t>BUDIK.cas)continue;w.m.rotation.z=sin(w.t*90)*.06;if((w.za-=dt)<0){w.za=.52;if(tu){c.zvuk.zvoneni(k.tisk(w.x,w.z,w.y),k.strana(w.x,w.z));k.nep().laka(BUDIK.dosah,w.x,w.z,w.y)}}}}

  const reka={popis:()=>'Nabrat vodu z řeky',akce(){const n=U.naberZReky(S());if(!n){ui.hlaska('Batoh je plný.',2);return}c.zvuk.nabrat();ui.hlaska('Takhle ji nepij. Převař ji na vařiči.',4);k.nep().hluk(5);k.uloz()}};
  return {obnov,postav:postavVec,sbal,zazvon,get svetlo(){return svetlo},get kusy(){return kusy},brasna,get zvoni(){return zvoni},
    reka:()=>!domy.D&&!c.strecha?.()&&!c.vSkole(poz.x,poz.z)&&mesto.vodaV(poz.x,poz.z)<2.2&&B.kolik(S().boj,'lahev')?reka:null,
    cile(o){S().pz.vec.forEach((q,i)=>{if(q===k.jedu?.()||!tady(q)||!patro(q)||hypot(q.x-poz.x,q.z-poz.z)>3.6)return;if(domy.D&&hypot(q.x-poz.x,q.z-poz.z)>1.3&&!domy.vidi(poz.x,poz.z,q.x,q.z))return;o['u_'+i]={p:[q.x,q.y+VYS[q.typ]*.7,q.z],vys:[q.y+.04,q.y+VYS[q.typ]+.1],dosah:2.3,popis:()=>S().pz.vec.includes(q)?OTEVRIT[q.typ]:null,akce(){pouzij(q)}};
      if(q.typ==='oko'||q.typ==='zahon')o['u_'+i].popis=()=>!S().pz.vec.includes(q)?null:q.typ==='oko'?q.chyceno?'Vybrat zajíce z oka':OTEVRIT.oko:Z.zraly(q)?'Sklidit úrodu':q.co?'Záhon':'Osít záhon';
      if(q.typ==='kolo'){const u=q.u||0;Object.assign(o['u_'+i],{p:[q.x-sin(u)*.25,q.y+.85,q.z-cos(u)*.25]});o['b_'+i]={p:[q.x+sin(u)*.52,q.y+.85,q.z+cos(u)*.52],vys:[q.y+.5,q.y+1.1],dosah:2.3,popis:()=>S().pz.vec.includes(q)?'Otevřít brašnu':null,akce(){brasna(q)}}}})},
    // rozsvícená lampa v přízemí je v noci vidět zvenku
    vidno:()=>!!domy.D&&S().pz.vec.some(q=>(q.typ==='lampa'&&q.sviti||q.typ==='reflektor'&&q.sviti&&E.napajeno(S(),q.x,q.z))&&q.n===0&&tady(q)),
    alarmDole:bi=>S().pz.vec.some(q=>q.typ==='alarm'&&q.bi===bi&&q.n===0),
    krok(dt){krokBudiku(dt);const nove=(zaSvit-=dt)<0;if(nove)zaSvit=.4;let L=null,mv=11;
      for(const m of kusy){const q=m.q,tu=tady(q),d=hypot(q.x-poz.x,q.z-poz.z);m.visible=tu&&d<90&&(q.bi==null||abs(q.n-domy.n)<2)&&q!==k.jedu?.();if(!m.visible)continue;if(nove&&d<60&&(q.typ==='zahon'||q.typ==='oko'))dopln(m);if(m.cocka){const ho=q.sviti&&E.napajeno(S(),q.x,q.z);m.cocka.visible=ho;if(ho&&patro(q)&&d<mv&&(d<1.2||!domy.D||domy.vidi(poz.x,poz.z,q.x,q.z))){mv=d;L=q}}if(q.typ==='generator'&&q.bezi)m.rotation.z=sin(performance.now()*.09)*.004;
        if(nove&&q.bi!=null){const bl=svetlo?.lampa?max(0,1-hypot(svetlo.x-q.x,svetlo.z-q.z)/7)*.5:0;m.svit.value=q.n===domy.n?min(1,domy.svit(q.x,q.y+.4,q.z)*1.1+.03+bl):.2}
        if(m.plamen){const ho=q.typ==='lampa'?q.sviti:q.typ==='ohniste'?q.palivo>0||q.fronta.length>0:q.fronta.length>0;m.plamen.visible=ho;m.plamen.jas.value=q.typ==='lampa'?min(1,q.palivo*2+.3):.9;if(ho&&nove&&d<9)c.zvuk[q.typ==='lampa'?'nic':'ohen']?.(k.tisk(q.x,q.z,q.y)*.35);if(ho&&patro(q)&&d<mv&&(d<1.2||!domy.D||domy.vidi(poz.x,poz.z,q.x,q.z))){mv=d;L=q}}
        if(m.voda){m.voda.visible=q.voda>.05;m.voda.position.y=.12+.70*q.voda/U.SUD_MAX}
        if(q.typ==='alarm'&&patro(q)){m.zv=(m.zv||0)-dt;if(m.zv<0)for(const w of k.nep().okolo(q.x,q.z,.85,q.bi,q.n)){if(w.v<.15)continue;m.zv=5;c.zvuk.plechovky(max(.35,k.tisk(q.x,q.z,q.y)),k.strana(q.x,q.z));ui.hlaska('Zachrastily plechovky.',3);break}if(m.zv>4)m.rotation.z=sin(m.zv*40)*.02*(m.zv-4)}
        if(patro(q)&&POLOMER[q.typ]>.3&&abs(q.y-poz.y)<1){const R=POLOMER[q.typ]+.2;if(d<R&&d>.01){const x=q.x+(poz.x-q.x)/d*R,z=q.z+(poz.z-q.z)/d*R;if(domy.D){const [a,b]=domy.D.mistni(x,z),p={a,b};domy.patroP(domy.n).vytlac(p);[poz.x,poz.z]=domy.D.svet(p.a,p.b)}else{const p={x,z};mesto.vytlac(p);poz.x=p.x;poz.z=p.z}}}}
      // světlo je jedno: plynule přejde, když se hráč přesune k jiné lampě
      if(L&&posl!==L&&jas>.03)jas=max(0,jas-dt*4);else{if(L)posl=L;jas+=((L?1:0)-jas)*(1-exp(-dt*6))}if(posl&&!tady(posl)){jas=0;posl=null}svetlo=posl&&jas>.02?posl.typ==='reflektor'?{x:posl.x-sin(posl.u||0)*.8,y:posl.y+1.55,z:posl.z-cos(posl.u||0)*.8,j:jas*1.9,lampa:1}:{x:posl.x,y:posl.y+.66,z:posl.z,j:jas*(posl.typ==='ohniste'?1.15:.85),lampa:1}:null},
    zrus(){c.svet.remove(ko);for(const m of kusy)m.removeFromParent();kusy=[];zvoni=[]}}}
