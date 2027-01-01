// Pripjať, 4. kapitola – batoh ve scéně: věci odložené na zem, ukryté zásoby, rychlé sloty, světlice a co se s kterou věcí dá dělat. Pravidla jsou v batoh.js.
import * as B from '../boj/pravidla.js';
import * as U from './tabor.js';
import * as Z from './batoh.js';
import {vec} from '../boj/modely.js';
import {castice} from './castice.js';
import * as T from '../../../lib/three-0.160/three.module.min.js';
const {hypot,sin,cos,min,max,abs,PI}=Math,$=s=>document.querySelector(s);
export const SVETLICE={cas:45,dosah:24};
const VELKE={truhla:.45,sud:.42,vesta:.8,krosna:.85,alarm:.5};

// k = {c,ui,stav,uloz,nep(),boj(),tisk,strana, lehni(), hod(j), past(), postav(j), tlumic()}
export function vytvorNosic(k){
  const {c,ui}=k,S=k.stav,domy=c.domy,mesto=c.mesto,poz=c.poz,ko=new T.Group();ko.name='batoh';c.svet.add(ko);
  let kusy=[],svetlice=[],svetlo=null,zaSvit=0,hudKlic='',tezky=false;
  const tady=h=>(domy.D?.bi??null)===h.bi,patro=h=>h.bi==null||h.n===domy.n,mist=j=>B.VECI[j];

  // ---------- hromádky na zemi ----------
  function obnov(){for(const g of kusy)g.removeFromParent();kusy=S().pz.zem.map(h=>{const g=new T.Group();g.h=h;g.position.set(h.x,h.y+.004,h.z);g.rotation.y=(h.x*7+h.z*3)%6;g.svit={value:h.bi==null?.85:.35};
      const l=h.poklad?['krosna','spacak']:Z.PORADI_VECI.filter(j=>h.veci[j]).slice(0,6);l.forEach((j,i)=>{const m=vec(j,g.svit),a=i*2.4+.5,r=l.length<2?0:h.poklad?i*.34:.13+.045*i,z=mist(j).druh==='zbran',v=VELKE[j]||1;m.position.set(cos(a)*r,z?.02:0,sin(a)*r);m.scale.setScalar(h.poklad?1:v);if(z)m.rotation.set(0,a,PI/2,'YXZ');else m.rotation.y=a*1.7;g.add(m)});ko.add(g);return g})}
  // kam odložit: kousek před hráče, ve stísněném místě k nohám
  function kde(){const D=domy.D,u=c.kde().uhel,skola=!D&&(c.vSkole(poz.x,poz.z)||!!c.strecha?.());let x=poz.x-sin(u)*.75,z=poz.z-cos(u)*.75;if(D){const [a,b]=D.mistni(x,z),p={a,b};if(domy.vidi(poz.x,poz.z,x,z))domy.patroP(domy.n).vytlac(p);[x,z]=domy.vidi(poz.x,poz.z,x,z)?D.svet(p.a,p.b):[poz.x,poz.z];if(!domy.vidi(poz.x,poz.z,x,z)){x=poz.x;z=poz.z}}else if(skola||mesto.dum(x,z)<.25||mesto.vodaV(x,z)<.3){x=poz.x;z=poz.z}
    return {x,z,y:D?D.y0+domy.n*D.fh:skola?poz.y:mesto.vyska(x,z),bi:D?D.bi:null,n:D?domy.n:0}}
  function odloz(j,n=1){const s=S(),r=s.boj.ruka,v=Z.odloz(s,j,n,kde());if(!v){ui.hlaska('Tady není místo.',2);return 0}if(r!==s.boj.ruka)k.boj().znovuVyber();c.zvuk.narazDo();obnov();k.uloz();return v}
  function polozZbytek(l,p,jak){for(const [j,n] of l){const h=Z.polozNaZem(S(),j,n,p);if(h&&jak&&mist(j).druh==='zbran')(h.zbr=h.zbr||{})[j]={jak,mody:[]}}obnov()}
  const hmotnost=h=>Object.entries(h.veci).reduce((a,[j,n])=>a+mist(j).kg*n,0);
  function seberKus(h,j,n){const v=Z.seber(S(),h,j,n);if(v){c.zvuk.sebrat();if(mist(j).druh==='zbran')k.boj().znovuVyber()}else ui.hlaska(mist(j).druh==='zbran'||mist(j).max===1?'Tohle už máš.':'Víc neuneseš.',2);obnov();k.uloz();return v}
  function seberVse(h){const r=Z.seberVse(S(),h);k.boj().ukazNalez(r.nalez,r.zbylo);obnov();k.uloz();return r}
  function otevri(h){const s=S(),b=s.boj;if(B.vaha(b)+hmotnost(h)<=B.nosnost(b)&&!Object.keys(h.veci).some(j=>b.zbrane.includes(j)||mist(j).max===1&&B.kolik(b,j))){seberVse(h);return}
    ui.naZemi(s,h,{kg,obrazky:k.boj().obrazky,odloz:(j,n)=>{const r=b.ruka,v=Z.odloz(s,j,n,h);if(v){c.zvuk.narazDo();if(r!==b.ruka)k.boj().znovuVyber();obnov();k.uloz()}return v},seber:(j,n)=>seberKus(h,j,n),vse:()=>seberVse(h)})}
  function cile(o){for(const [i,h] of S().pz.zem.entries()){if(!tady(h)||!patro(h)||hypot(h.x-poz.x,h.z-poz.z)>3.6||abs(h.y-poz.y)>1.4)continue;if(domy.D&&hypot(h.x-poz.x,h.z-poz.z)>1&&!domy.vidi(poz.x,poz.z,h.x,h.z))continue;const zije=()=>S()?.pz.zem.includes(h),zak={p:[h.x,h.y+.18,h.z],vys:[h.y+.02,h.y+(h.poklad?.7:.3)],dosah:2.4};
      if(h.poklad){let t=0;o['z_'+i]={...zak,doba:1.5,popis:()=>zije()?'Otevřít úkryt':null,drzet:()=>true,akce(){},toc(dt){if((t-=dt)<0){t=.45;c.zvuk.hrabani();k.nep().hluk(4)}},hotovo(){delete h.poklad;h.x+=.3;ui.hlaska('Někdo si to tu schoval a už se nevrátil.',4);const r=seberVse(h);if(r.zbylo.length)obnov()}}}
      else o['z_'+i]={...zak,popis:()=>zije()?'Sebrat věci ze země':null,akce(){if(zije())otevri(h)}}}}

  // ---------- světlice ----------
  function zapal(p){const D=domy.D,y=D?D.y0+domy.n*D.fh:mesto.vyska(p.x,p.z),m=vec('svetlice',{value:.9}),o=castice('svetlice');m.position.set(p.x,y,p.z);m.rotation.y=Math.random()*6;o.position.set(p.x,y+.05,p.z);ko.add(m,o);svetlice.push({m,o,x:p.x,y,z:p.z,t:0,za:.2,bi:D?D.bi:null,n:D?domy.n:0});c.zvuk.vzplanuti()}
  function krokSvetlic(dt){svetlo=null;let mv=30;for(const w of [...svetlice]){w.t+=dt;const tu=(domy.D?.bi??null)===w.bi,ja=min(1,w.t*3,(SVETLICE.cas-w.t)*.4);w.m.visible=w.o.visible=tu;if(w.t>=SVETLICE.cas){w.m.removeFromParent();w.o.removeFromParent();w.o.geometry.dispose();w.o.material.dispose();svetlice=svetlice.filter(q=>q!==w);continue}w.o.jas.value=ja*(.85+.15*sin(w.t*31));if(!tu)continue;
      const d=hypot(w.x-poz.x,w.z-poz.z);if((w.bi==null||w.n===domy.n)&&d<mv){mv=d;svetlo={x:w.x,y:w.y,z:w.z,j:.5*ja,barva:0xff7452}}if((w.za-=dt)<0){w.za=1.6;k.nep().laka(SVETLICE.dosah,w.x,w.z,w.y);c.zvuk.ohen(k.tisk(w.x,w.z,w.y)*.5)}}}

  // ---------- co se s věcí dá dělat ----------
  const hot=(zvuk,text)=>{c.zvuk[zvuk]();if(text)ui.hlaska(text,3);obnovHud();k.uloz()};
  function mapka(){const m=k.nep().misto(70,200)||k.nep().misto(40,240);if(!m){ui.hlaska('Tady se v ní nevyznáš. Zkus to jinde.',3);return false}const h=Z.rozlusti(S(),{x:m[0],y:mesto.vyska(m[0],m[1]),z:m[1]});if(!h)return false;obnov();hot('papir','Úkryt máš označený na mapě města.');return true}
  function spat(){k.lehni()}
  // použije věc hned; volá slot i batoh
  function pouzij(j){const s=S(),b=s.boj,V=mist(j);if(!V)return false;if(V.druh==='stavivo')return k.stavivo(j);if(j==='molotov'||j==='budik'||j==='svetlice')return k.hod(j);if(j==='past')return k.past();if(!B.kolik(b,j)){ui.hlaska('Tuhle věc teď nemáš.',2);return false}
    if(V.druh==='leceni')return k.boj().lec(j);if(V.druh==='stavba')return k.postav(j);if(V.druh==='vystroj'){if(Z.oblec(s,j)){hot('sebrat');masky()}return true}
    switch(j){case 'spacak':spat();return true;case 'tlumic':return k.tlumic();case 'plan':return mapka();case 'filtr':if(Z.vymenFiltr(s))hot('zamek','Maska má nový filtr.');return true;
      case 'prirucka':if(Z.precti(s))hot('papir','Máš bod zkušeností. Vybereš si v deníku.');return true;case 'cistici':{const n=Z.vycisti(s);if(n)hot('bublani','Voda je čistá.');else ui.hlaska('Nemáš vodu, kterou by šlo vyčistit.',2.5);return true}}return false}
  function slot(i){const j=S().pz.sloty[i];if(!j){ui.hlaska('Slot je prázdný. Věc do něj dáš v batohu.',3);return}pouzij(j)}
  // tlačítka do okna batohu; fn vrací true, když se má okno zavřít
  function akce(j,naTele){const s=S(),b=s.boj,V=mist(j),n=B.kolik(b,j),o=[],zav=f=>()=>{ui.zavri();f();return true};
    if(naTele)return [{text:'Svléknout',hlavni:true,fn(){Z.svlec(s,V.kam);hot('sebrat');masky()}}];
    if(V.druh==='zbran'){const st=B.stavZbrane(b,j),dr=b.ruka===j;o.push({text:dr?'Schovat':'Vzít do ruky',hlavni:true,fn(){k.boj().vezmi(j);k.uloz()}},{text:B.ZBRANE[j].zasobnik?'Vyčistit sadou':'Nabrousit sadou',vyp:st>90||!B.kolik(b,'sada'),fn(){if(B.udrzuj(b,j))hot('zamek','Zbraň je zase v pořádku.')}},...Object.keys(B.UPRAVY).filter(m=>B.kolik(b,m)&&B.UPRAVY[m].na.includes(j)&&!B.mody(b,j).includes(m)).map(m=>({text:'Nasadit:',vec:m,vyp:B.mistNaUpravy(b,j)<1,fn(){nasad(j,m)}})),{text:'Odložit na zem',fn(){odloz(j)}});return o}
    if(V.druh==='uprava'){for(const z of B.UPRAVY[j].na)if(B.jdeNasadit(b,z,j))o.push({text:'Nasadit na:',vec:z,hlavni:!o.length,fn(){nasad(z,j)}});if(!o.length)o.push({text:'Žádná zbraň na to nemá místo',vyp:true,fn(){}})}
    if(V.druh==='leceni')o.push({text:V.jidlo?'Sníst':V.voda?'Napít se':'Použít',hlavni:true,vyp:!B.uzitek(b,j,s),fn:zav(()=>k.boj().lec(j))});
    if(j==='kalna'||j==='cistici')o.push({text:'Vyčistit vodu tabletou',hlavni:j==='cistici',vyp:!B.kolik(b,'cistici')||!B.kolik(b,'kalna'),fn(){pouzij('cistici')}});
    if(V.druh==='stavivo')o.push({text:'Stavět',hlavni:true,vyp:!!domy.D,fn:zav(()=>k.stavivo(j))});if(V.druh==='stavba')o.push({text:'Postavit před sebe',hlavni:true,fn:zav(()=>k.postav(j))});if(V.druh==='vystroj')o.push({text:'Vzít na sebe',hlavni:true,fn(){pouzij(j)}});
    const t={molotov:'Hodit',budik:'Natáhnout a hodit',svetlice:'Zapálit a hodit',past:'Položit před sebe',spacak:'Rozložit a spát'}[j];if(t)o.push({text:t,hlavni:true,fn:zav(()=>pouzij(j))});
    if(j==='tlumic')o.push({text:'Nasadit na pistoli',hlavni:true,vyp:!b.zbrane.includes('pistole')||b.tlumic>=B.TLUMIC,fn(){k.tlumic()}});if(j==='filtr')o.push({text:'Vyměnit v masce',hlavni:true,vyp:!B.nosi(b,'maska')||b.filtr>85,fn(){pouzij(j)}});
    if(j==='prirucka')o.push({text:'Přečíst',hlavni:true,fn(){pouzij(j)}});if(j==='plan')o.push({text:'Rozluštit',hlavni:true,fn(){pouzij(j)}});
    if(Z.ROZBOR[j])o.push({text:'Rozebrat na materiál',fn(){const r=Z.rozloz(s,j);if(r){hot('trisk');k.boj().ukazNalez(r,[])}}});
    o.push({text:'Odložit',fn(){odloz(j,1)}});if(n>1)o.push({text:'Odložit všechno',fn(){odloz(j,n)}});return o}
  function nasad(z,m){if(B.nasadUpravu(S().boj,z,m))hot('zamek','Úprava drží.')}
  function sundejUpravu(z,m){if(B.sundejUpravu(S().boj,z,m))hot('zamek')}
  function prisij(){if(!Z.prisij(S()))return false;hot('papir','Batoh má novou kapsu.');return true}

  // ---------- ukazatele ----------
  const kg=v=>v.toFixed(1).replace('.',document.documentElement.lang==='en'?'.':',');
  function obnovHud(){hudKlic='';hud()}
  function masky(){document.body.classList.toggle('sMaskou',B.nosi(S().boj,'maska'))}
  function hud(){const s=S(),b=s.boj,v=B.vaha(b),m=B.nosnost(b),kl=[v,m,...s.pz.sloty.map(j=>j+':'+(j?B.kolik(b,j):0))].join('|');if(kl===hudKlic)return;hudKlic=kl;const e=$('#ukVaha');e.hidden=v<m*.75;e.querySelector('i').style.width=min(100,v/m*100)+'%';e.querySelector('b').textContent=kg(v)+' kg';e.classList.toggle('malo',v>m);
    const l=$('#sloty'),O=k.boj().obrazky;l.replaceChildren(...s.pz.sloty.map((j,i)=>{const n=j?B.kolik(b,j):0,t=document.createElement('button'),q=document.createElement('kbd');t.type='button';t.tabIndex=-1;t.className=j?n?'':'dosel':'prazdny';q.textContent=i+Z.PRVNI_SLOT;t.append(q);if(j){const o=document.createElement('img'),x=document.createElement('b');o.src=O[j];o.alt=t.title=mist(j).nazev;x.textContent=n;t.append(o,x)}t.onpointerdown=ev=>{ev.preventDefault();ev.stopPropagation();if(!ui.otevreno)slot(i)};return t}));
    const te=v>m;if(te&&!tezky)ui.hlaska('Neseš moc. Jde se ti pomalu a běhat nemůžeš.',4);tezky=te}

  return {obnov,hud,obnovHud,masky,odloz,polozZbytek,akce,pouzij,slot,prisij,sundejUpravu,zapal,cile,otevri,kg,get svetlo(){return svetlo},get svetlic(){return svetlice},get kusy(){return kusy},
    dalekohled:()=>B.kolik(S().boj,'dalekohled')>0,
    // úkryty z mapek a větší odložené hromádky
    znacky(){const o=[];for(const h of S().pz.zem)if(h.poklad)o.push({x:h.x,z:h.z,znak:'❌'});else if(hmotnost(h)>=2&&!o.some(q=>q.znak==='🎒'&&hypot(q.x-h.x,q.z-h.z)<14))o.push({x:h.x,z:h.z,znak:'🎒'});return o},
    krok(dt){krokSvetlic(dt);if((zaSvit-=dt)>0)return;zaSvit=.4;for(const g of kusy){const h=g.h,tu=tady(h),d=hypot(h.x-poz.x,h.z-poz.z);g.visible=tu&&d<70&&(h.bi==null||abs(h.n-domy.n)<2);if(g.visible&&h.bi!=null){const L=k.lampa?.();g.svit.value=h.n===domy.n?min(1,domy.svit(h.x,h.y+.4,h.z)*1.1+.03+(L?max(0,1-hypot(L.x-h.x,L.z-h.z)/7)*.5:0)):.2}}},
    zrus(){c.svet.remove(ko);kusy=[];svetlice=[];$('#sloty').replaceChildren();document.body.classList.remove('sMaskou')}}}
