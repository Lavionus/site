// Pripjať, 4. kapitola – okno batohu: váha, výstroj na sobě, roztříděné věci a vpravo podrobnosti s tím, co se dá s věcí dělat.
import {VECI,ZBRANE,kolik,vaha,nosnost,stavZbrane,klavesaZ,KAPSY,JAKOST,UPRAVY,jakost,mody,silaZbrane,zasobnik,casRany,vydrzZbrane} from '../boj/pravidla.js';
import {SEKCE,TELO,POPIS,PORADI_VECI,sekce,ucinky,doSlotuJde,doSlotu,PRVNI_SLOT,SLOTU,KAPSY_CENA,jdePrisit} from './batoh.js';

// štítek s jakostí zbraně: barva a slovo
export const jakStitek=(el,J)=>el('small','jak jak'+J,null,el('span',null,'jakost'),' '+J);
// h = {el,tl,ui,s,k3,kresli,pribeh} ; vrací prvky do záložky Batoh
export function panelBatoh({el,tl,ui,s,k3,kresli,pribeh}){
  const b=s.boj,O=k3.boj.obrazky,N=k3.nosic,kg=N.kg,obr=(j,t='')=>{const i=el('img');i.src=O[j];i.alt=t;return i},hmot=j=>VECI[j].kg<1?`${Math.round(VECI[j].kg*1000)} g`:`${kg(VECI[j].kg)} kg`;
  const ma=j=>VECI[j].druh==='zbran'?b.zbrane.includes(j):kolik(b,j)>0;let v=ui._vec;if(v&&!(v.telo?b.nosi[v.telo]===v.j:ma(v.j)))v=null;ui._vec=v;
  const znova=()=>{kresli();const e=document.querySelector('.batohSeznam [aria-pressed=true]')||document.querySelector('.zalozky [aria-pressed=true]');e?.focus({preventScroll:true})},vyber=(j,telo)=>{ui._vec=v&&v.j===j&&v.telo===telo?null:{j,telo};znova()};
  // hlava: kolik nesu
  const w=vaha(b),m=nosnost(b),hl=el('div','batohHlava'),pr=el('span','pruh',null,el('i'));pr.firstChild.style.width=Math.min(100,w/m*100)+'%';const t=el('div','vaha'+(w>m?' malo':''));t.append(el('span',null,'Neseš'),el('b',null,`${kg(w)} / ${kg(m)} kg`),pr);hl.append(t);
  if(b.kapsy<KAPSY){const a=tl('Přišít kapsu',()=>{if(N.prisij())znova()});a.disabled=!jdePrisit(b);const c=el('div','suroviny');for(const [j,n] of Object.entries(KAPSY_CENA)){const e=el('span',kolik(b,j)>=n?'':'chybi',null,obr(j));e.append(el('span',null,VECI[j].nazev),el('b',null,`${kolik(b,j)} / ${n}`));c.append(e)}hl.append(el('div','kapsy',null,a,c))}
  if(w>m)hl.append(el('p','drobne','Neseš moc. Něco sněz, odlož na zem nebo ulož do truhly.'));
  // na sobě
  const na=el('div','naTele');for(const [k,nazev] of TELO){const j=b.nosi[k],e=j?tl('',()=>vyber(j,k)):el('div');e.className='vec kus'+(j?'':' skryta');e.append(el('small',null,nazev));if(j){e.append(obr(j),el('span',null,VECI[j].nazev));if(j==='maska')e.append(el('b',null,`${Math.ceil(b.filtr)} %`));e.setAttribute('aria-pressed',String(v?.telo===k))}else e.append(el('i'),el('span',null,'Nic'));na.append(e)}
  // seznam
  const sez=el('div','batohSeznam');sez.append(el('h3',null,'Na sobě'),na);
  for(const [id,nazev] of SEKCE){const l=PORADI_VECI.filter(j=>ma(j)&&sekce(j)===id);if(id==='munice'&&s.nahradni)l.push('baterie');if(!l.length){if(id==='zbrane')sez.append(el('h3',null,nazev),el('p','drobne','Zatím žádná. Nože bývají v kuchyních a sekery na hasičských štítech.'));continue}
    const g=el('div','mrizka mala');for(const j of l){const jen=j==='baterie',e=jen?el('div'):tl('',()=>vyber(j)),zb=VECI[j].druh==='zbran',Z=ZBRANE[j],i=s.pz.sloty.indexOf(j);e.className='vec zasoba'+(b.ruka===j?' vRuce':'');e.append(obr(j),el('span',null,VECI[j].nazev),...(zb?[jakStitek(el,jakost(b,j))]:[]),el('b',null,zb?Z.zasobnik?`${b.nabito[j]} + ${kolik(b,Z.naboj)}${j==='pistole'&&b.tlumic?' 🔇':''}`:'':'×'+(jen?s.nahradni:kolik(b,j))));if(!jen){e.setAttribute('aria-pressed',String(v?.j===j&&!v.telo));e.ondblclick=()=>{const a=N.akce(j).find(q=>q.hlavni&&!q.vyp);if(a&&!a.fn())znova()}}
      if(i>=0||zb)e.append(el('kbd',null,String(zb?klavesaZ(j):i+PRVNI_SLOT)));if(zb&&stavZbrane(b,j)<90){const q=el('span','pruh',null,el('i'));q.firstChild.style.width=stavZbrane(b,j)+'%';q.classList.toggle('malo',stavZbrane(b,j)<40);e.append(q)}g.append(e)}sez.append(el('h3',null,nazev),g)}
  if(pribeh.children.length)sez.append(el('h3',null,'Věci na cestu'),pribeh);
  // podrobnosti
  const d=el('aside','batohDetail');
  if(!v)d.append(el('p','drobne','Vyber věc a tady uvidíš, k čemu je a co se s ní dá dělat.'));
  else{const j=v.j,V=VECI[j],Z=ZBRANE[j],n=v.telo?1:V.druh==='zbran'?1:kolik(b,j),h=el('div','detailHlava',null,obr(j)),q=el('div');q.append(el('strong',null,V.nazev),...(Z?[jakStitek(el,jakost(b,j))]:[]),el('small',null,n>1?`${n} × ${hmot(j)}`:hmot(j)));h.append(q);d.append(h,el('p',null,POPIS[j]));
    const c=el('dl','vysledek'),r=(a,x)=>c.append(el('dt',null,a),el('dd',null,x));for(const [a,x] of ucinky(j))r(a,x);if(UPRAVY[j])r(...UPRAVY[j].popis);if(Z){r('Jakost',JAKOST[jakost(b,j)].nazev);r('Síla rány',String(Math.round(Z.dmg*silaZbrane(b,j))));if(Z.zasobnik)r('Zásobník',String(zasobnik(b,j)));else{r('Ran za minutu',String(Math.round(60/casRany(b,j))));r('Dosah',`${kg(Z.dosah)} m`)}r('Vydrží ran',String(Math.round(vydrzZbrane(b,j))));r('Hluk do',`${Math.round(Z.hluk)} m`);r('Stav',`${Math.round(stavZbrane(b,j))} %`)}if(j==='maska'&&v.telo)r('Filtr',`${Math.ceil(b.filtr)} %`);if(c.children.length)d.append(c);
    // místa na úpravy: obsazené jdou sundat klepnutím
    if(Z){const l=mody(b,j),m=JAKOST[jakost(b,j)].mist,g=el('div','upravy');g.append(el('h4',null,'Úpravy'));if(!m)g.append(el('p','drobne','Mizerná zbraň úpravy neudrží.'));for(let i=0;i<m;i++){const u=l[i],e=u?tl('',()=>{N.sundejUpravu(j,u);znova()}):el('div');e.className='vec kus'+(u?'':' skryta');if(u){e.append(obr(u),el('span',null,VECI[u].nazev));e.title='Sundat úpravu'}else e.append(el('i'),el('span',null,'Volné místo'));g.append(e)}d.append(g)}
    const a=el('div','tlacitka svisle');for(const x of N.akce(j,!!v.telo)){const e=tl(x.text,()=>{if(!x.fn())znova()},x.hlavni?'hlavni':'');if(x.vec){e.classList.add('sVeci');e.append(obr(x.vec),el('span',null,VECI[x.vec].nazev))}e.disabled=!!x.vyp;a.append(e)}d.append(a);
    if(!v.telo&&doSlotuJde(j)){const l=el('div','sloty');l.append(el('span',null,'Rychlý slot'));for(let i=0;i<SLOTU;i++){const e=tl(String(i+PRVNI_SLOT),()=>{doSlotu(s,i,j);N.obnovHud();znova()});e.setAttribute('aria-pressed',String(s.pz.sloty[i]===j));e.title=s.pz.sloty[i]?VECI[s.pz.sloty[i]].nazev:'';l.append(e)}d.append(l)}}
  ui.klavesaBatohu=kod=>{const x=/^(?:Digit|Numpad)([5-9])$/.exec(kod),y=ui._vec;if(!x||!document.querySelector('.batohSeznam'))return false;if(y&&!y.telo&&doSlotu(s,x[1]-PRVNI_SLOT,y.j)){N.obnovHud();znova()}return true};
  return [hl,el('div','batohTelo'+(v?' sDetailem':''),null,sez,d)]}
