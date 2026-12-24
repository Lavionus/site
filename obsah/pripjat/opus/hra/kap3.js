// Poslední zvonění, 3. kapitola „Zpáteční cesta“ – výprava domy města: batoh, tři díly vysílačky, volání z výšky a loď v přístavu.
import * as B from '../boj/pravidla.js';
import {vytvorBoj} from '../boj/boj.js';
import {MISTA3,DILY,VOLANI_PATRO,PRISTAV} from './pribeh.js';
import {vytvorLod} from './lod.js';
const {hypot}=Math;

// Místnost s věcí z příběhu: dá se do ní dojít a je v domě vždycky stejná
export function mistnostVeci(D,q){const l=D.mist.filter(m=>D.dosah(q.n).has(m.id)&&q.typ.includes(m.typ));if(!l.length)return null;const pl=m=>(m.cis.a1-m.cis.a0)*(m.cis.b1-m.cis.b0),v=D.vchody[0];l.sort((a,b)=>q.typ.indexOf(a.typ)-q.typ.indexOf(b.typ)||(D.koren(b.id)===D.koren(v.m))-(D.koren(a.id)===D.koren(v.m))||pl(b)-pl(a)||a.id-b.id);return l[0]}
export const zvlastVeci=(D,n)=>{const q=MISTA3.find(m=>m.bi===D.bi&&m.n===n);if(!q)return null;const m=mistnostVeci(D,q);return m?{[m.id]:['batoh']}:null};

export function vytvorKap3(k){
  const {c,ui}=k,S=k.stav,mesto=c.mesto,domy=c.domy,poz=c.poz,f=()=>S().fakta;let vchodRada=0;
  const boj=vytvorBoj(c,{ui,stav:S,uloz:k.uloz,klid:()=>!f().batoh||!!f().konec||lod.konci,
    porazka(){boj.nep.zakaz=true;c.zvuk.varovani();ui.porazka(()=>{B.porazka(S().boj);S().navraty++;boj.nep.vycisti();c.postav({x:10.8,z:-18,u:0,s:0});boj.nep.zakaz=false;if(lod.je&&!lod.konci)lod.zacni();k.uloz()})},
    zvlast:{obsazeni:(D,n)=>{const q=MISTA3.find(m=>m.bi===D.bi&&m.n===n);return q?q.kdo:MISTA3[0].bi===D.bi?[]:null},
      model:(D,n,u)=>u.typ==='batoh'?zMista(D,n)?.vec:null,
      vec(D,n,u){if(u.typ!=='batoh')return null;const q=zMista(D,n);if(!q)return null;return {popis:()=>f()[q.vec]?null:q.vec==='batoh'?'Vzít batoh':'Vzít díl do vysílačky',akce(){seber(q)}}}}});
  const zMista=(D,n)=>{const q=MISTA3.find(m=>m.bi===D.bi&&m.n===n);return q&&!f()[q.vec]?q:null};
  function seber(q){const s=S(),b=s.boj;s.fakta[q.vec]=true;c.zvuk.sebrat();
    if(q.vec==='batoh'){b.batoh=true;const n=[['nuz',1],['obvaz',2],['jod',1]].map(([j,m])=>[j,B.pridej(b,j,m)]).filter(w=>w[1]);k.hotovo();boj.vystav(domy.n);ui.dokument('navod',()=>{if(S()===s)boj.ukazNalez(n,[])});return}
    const zb=Object.keys(DILY).filter(j=>!s.fakta[j]).length;if(!zb)s.fakta.dily=true;k.hotovo(zb?'Další díl máš. Vysílačka ještě není celá.':'Vysílačka je celá. Teď vysoko nad střechy.',5);boj.vystav(domy.n)}

  // ---------- volání a loď ----------
  let sum=0;const volani={doba:3.2,popis:()=>'Zavolat vysílačkou',drzet:()=>true,akce(){},toc(dt){if((sum-=dt)<0){sum=.5;c.zvuk.vysilacka();boj.hluk(9)}},hotovo(){const s=S();s.fakta.volani=true;c.zvuk.vysilacka(1);k.hotovo('Slyším tě! Za chvíli jsem v přístavu. Drž se u vody.',7);boj.hluk(30)}};
  const muzuVolat=()=>f().dily&&!f().volani&&(domy.D?domy.n>=VOLANI_PATRO:!!c.strecha());
  const lod=vytvorLod({c,ui,nep:()=>boj.nep,trvani:()=>S().obt==='klid'?22:62,vlny:()=>S().obt==='klid'?[[10,'nuz',1]]:[[56,'pes',2],[38,'nuz',1],[20,'strelec',1],[12,'pes',1]],
    nastoupil(){S().fakta.konec=true;boj.nep.zakaz=true;boj.nep.vycisti();k.finale()}});

  return {boj,DUM:MISTA3,cekej:0,
    get CILE(){return lod.cil(boj.cile)},
    volny:()=>muzuVolat()?volani:null,
    async nacti(){domy.vyjdi();domy.zapomen();domy.zvlast=zvlastVeci;await boj.nacti()},
    start(){boj.start();if(f().pristav&&!f().konec)lod.zacni()},
    klavesa:kod=>boj.klavesa(kod),
    vesel(D){boj.vesel(D);const q=MISTA3.find(m=>m.bi===D.bi);if(q&&!f()[q.vec]&&(q.vec==='batoh'||f().batoh)){const m=mistnostVeci(D,q),t=domy.mistnostZ();if(m&&t&&D.koren(m.id)!==D.koren(t.id))vchodRada=1.2}},
    vysel(){boj.vysel()},
    znacky(){const o=[];for(const q of MISTA3)if(!f()[q.vec]&&(q.vec==='batoh'||f().batoh))o.push({x:q.misto[0],z:q.misto[1]});if(f().volani)o.push({x:PRISTAV[0],z:PRISTAV[1]});else if(f().dily)o.push({x:112,z:185});return o},
    krok(dt,h){
      const s=S();boj.krok(dt,h);if(S()!==s)return;if(vchodRada>0&&(vchodRada-=dt)<=0)ui.hlaska('Odsud se k věci nedostaneš. Zkus jiný vchod.',5);
      if(f().volani&&!f().pristav&&lod.uPristavu(20)){s.fakta.pristav=true;lod.zacni();k.hotovo('Na obzoru je loď. Vydrž, než přirazí.',6)}
      lod.krok(dt)},
    odpluj:t=>lod.odpluj(t),
    zrus(){boj.zrus();lod.zrus();domy.vyjdi();domy.zapomen()}}}
