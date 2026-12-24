// Poslední zvonění – ovládací vrstva hry: ukazatele, deník, dokumenty, klavír, zámek s kódem a závěr.
import {DOKUMENTY,VZPOMINKY,VZPOMINKY2,PISNICKA,ZAVER,ZAVER2,ZAVER3,ZAVER4,SMRTI,SNIMKY,DILY} from './pribeh.js';
import {ukol,ukoly,kapsa,rady,vysledek,veci,vzpominky,jeFoto,radaFoto,radyFoto} from './jadro.js';
import {vytvorMapu} from '../mapa.js';
import {vytvorPlanek,patroMesto} from '../domy/planek.js';
import {RECEPTY,jdeVyrobit,CIL_NOCI} from './preziti.js';
import {VECI as BVECI,PORADI,kapacita,obsazeno,kolik,MIST,jePrazdna} from '../boj/pravidla.js';

const CESTA=new URL('.',import.meta.url).href, $=s=>document.querySelector(s);
export const el=(tag,trida,text,...deti)=>{const e=document.createElement(tag);if(trida)e.className=trida;if(text!=null)e.textContent=text;e.append(...deti);return e};
const tl=(text,fn,trida='')=>{const b=el('button',trida,text);b.type='button';b.onclick=fn;return b};
const ikona=i=>{const e=el('i','ikona');if(i==null)e.classList.add('zadna');else e.style.backgroundPosition=`${i%4*100/3}% ${(i/4|0)*50}%`;return e};
export const minuty=s=>`${s/60|0}:${String(Math.round(s)%60).padStart(2,'0')}`;

// Společný list: šest dvojic podle hodin a sedmý snímek přes celou šířku
async function archFotek(c,k2,s){
  const im=u=>new Promise(f=>{const i=new Image();i.onload=()=>f(i);i.onerror=()=>f(null);i.src=u||''}),l=Object.entries(SNIMKY).sort((a,b)=>a[1].cas<b[1].cas?-1:1),W=1560,F=480,V=320,O=30;c.width=W;c.height=O+2*(2*V+84)+780;const x=c.getContext('2d');x.fillStyle='#ece5d3';x.fillRect(0,0,W,c.height);
  const obr=await Promise.all(l.flatMap(([id])=>[im(k2.f86[id]),im(k2.f26[id])])),sed=await im(k2.f26.sedmy);
  l.forEach(([,o],i)=>{const X=O+(i%3)*(F+O),Y=O+(i/3|0)*(2*V+84);[0,1].forEach(k=>{const q=obr[i*2+k];if(q)x.drawImage(q,X,Y+k*(V+6),F,V)});x.fillStyle='#2b2417';x.textAlign='left';x.font='600 22px Georgia,serif';x.fillText(o.nazev,X,Y+2*V+36);x.textAlign='right';x.font='20px Georgia,serif';x.fillText('1986 / dnes',X+F,Y+2*V+36)});
  const Y=O+2*(2*V+84),H=680;if(sed){const w=W-2*O,p=sed.width/sed.height,h=w/p;x.save();x.beginPath();x.rect(O,Y,w,H);x.clip();x.drawImage(sed,O,Y+(H-h)*.45,w,h);x.restore()}x.fillStyle='#2b2417';x.textAlign='left';x.font='600 26px Georgia,serif';x.fillText('Sedmý snímek',O,Y+H+42);x.textAlign='right';x.font='20px Georgia,serif';x.fillText('Pripjať, mapová data © OpenStreetMap',W-O,Y+H+42)}

export function vytvorUi({priZavreni}){
  const hud=$('#hud'),vrstva=$('#okno');let otevrene=null,naZavreni=null,casHlasky=0,predtim=null;
  function otevri(jm,obsah,{nadpis,trida='',pri}={}){
    if(!otevrene)predtim=document.activeElement;naZavreni=pri||null;otevrene=jm;const p=el('div','panel '+trida);p.setAttribute('role','dialog');p.setAttribute('aria-modal','true');
    const h=el('div','hlava');const n=el('h2',null,nadpis||'');n.id='oknoNadpis';p.setAttribute('aria-labelledby','oknoNadpis');const z=tl('✕',()=>zavri(),'zavrit');z.setAttribute('aria-label','Zavřít');z.title='Zavřít (Esc)';h.append(n,z);p.append(h,...obsah);
    vrstva.replaceChildren(p);vrstva.hidden=false;(p.querySelector('[data-prvni]')||z).focus({preventScroll:true})}
  function zavri(){if(!otevrene)return;const f=naZavreni;otevrene=naZavreni=null;vrstva.hidden=true;vrstva.replaceChildren();predtim?.isConnected&&predtim!==document.body?predtim.blur():0;f?.();if(!otevrene)priZavreni()}
  vrstva.addEventListener('pointerdown',e=>{if(e.target===vrstva&&otevrene!=='zaver')zavri()});
  vrstva.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const l=[...vrstva.querySelectorAll('button:not([disabled]),input')].filter(x=>x.offsetParent),i=l.indexOf(document.activeElement);if(!l.length)return;e.preventDefault();l[(i+(e.shiftKey?-1:1)+l.length)%l.length].focus()});

  function strany(d,trida){                                    // listování v dokumentu
    let i=0;const t=el('div','text '+(d.styl||'')),nav=el('div','listovani'),zp=tl('Předchozí strana',()=>{i--;kresli()}),da=tl('Další strana',()=>{i++;kresli()}),c=el('span','cislo');da.dataset.prvni='';
    const kresli=()=>{t.replaceChildren(...d.strany[i].map(r=>el('p',/^[\d ]+$/.test(r)?'noty':null,r)));c.textContent=`${i+1} / ${d.strany.length}`;zp.disabled=!i;da.disabled=i===d.strany.length-1};kresli();
    nav.append(zp,c,da);return d.strany.length>1?[t,nav]:[t]}
  const foto=(j,popis)=>{const f=el('figure'),im=el('img');im.src=CESTA+j;im.alt=popis||'';f.append(im);if(popis)f.append(el('figcaption',null,popis));return f};

  const ui={
    get otevreno(){return otevrene},zavri,
    ukazHud(v){hud.hidden=!v;if(!v)$('#znacky').replaceChildren()},
    hud(s,uroven){
      const u=ukol(s),t=u?u.text:s.kap===4?'Přežij co nejvíc nocí':s.kap===3?'Průzkum města':s.kap===2?'Vzpomínky na město':'Vzpomínky na školu';if(ui._u!==t){ui._u=t;$('#ukolText').textContent=t;hud.classList.remove('novy');void hud.offsetWidth;hud.classList.add('novy')}
      const kl=s.obt==='klid';$('#ukBaterie').hidden=$('#ukDavka').hidden=kl;if(!kl){$('#ukBaterie i').style.width=s.baterie+'%';$('#ukBaterie').classList.toggle('malo',s.baterie<=20);$('#ukBaterie b').textContent='+'+s.nahradni;$('#ukDavka i').style.width=s.davka+'%';$('#ukDavka').classList.toggle('malo',s.davka>=80);$('#ukDavka b').textContent=Math.round(s.davka)+' %'}
      $('#ukVzpominky').hidden=s.kap>=3;$('#ukVzpominky b').textContent=`${s.vzpominky.length} / ${Object.keys(vzpominky(s)).length}`},
    hlaska(text,s=4,navic){const h=$('#hlaska');h.replaceChildren(el('span',null,text),...(navic?[' ',el('strong',null,navic)]:[]));h.classList.add('je');clearTimeout(casHlasky);casHlasky=setTimeout(()=>h.classList.remove('je'),s*1000)},
    drzeni(p){const d=$('#drzeni');d.hidden=p==null;if(p!=null)d.style.setProperty('--p',p)},
    znacky(l){const k=$('#znacky');while(k.children.length<l.length)k.append(el('i'));[...k.children].forEach((e,i)=>{const q=l[i];e.hidden=!q;if(q){e.style.transform=`translate(${q.x}px,${q.y}px)`;e.style.opacity=q.a;e.className=q.cil?'cil':''}})},
    dokument(k,pri){const d=DOKUMENTY[k];otevri('dokument',[...(d.obraz?[foto(d.obraz,d.popis)]:[]),...strany(d)],{nadpis:d.nadpis,trida:'papirovy',pri})},
    vzpominka(k,pocet,pri){const V=k in VZPOMINKY2?VZPOMINKY2:VZPOMINKY,d=V[k];const o=[];if(d.obraz)o.push(foto(d.obraz,''));else if(d.ikona!=null)o.push(ikona(d.ikona));o.push(el('div','text',null,...d.text.map(r=>el('p',null,r))));const p=el('p','drobne');p.append(el('span',null,'Nalezené vzpomínky:'),` ${pocet} / ${Object.keys(V).length}`);const a=tl('Pokračovat',()=>zavri(),'hlavni');a.dataset.prvni='';otevri('vzpominka',[...o,p,a],{nadpis:d.nazev,trida:'vzpominka'+(d.obraz?' sObrazem':''),pri})},
    klavir(s,hraj){
      const r=el('div','klaviatura'),mam=!!s.fakta.sesit;const zapis=el('p','noty',mam?PISNICKA.join(' '):'');
      for(let n=1;n<=8;n++){const b=tl(String(n),()=>{b.classList.add('dole');setTimeout(()=>b.classList.remove('dole'),160);hraj(n)});b.setAttribute('aria-label','Klávesa '+n);if(n===1)b.dataset.prvni='';r.append(b)}
      otevri('klavir',[el('p',null,mam?'V sešitě stojí:':'Klávesy ještě drží. Něco by se na nich dalo zahrát.'),zapis,r,el('p','drobne','Hraj myší nebo klávesami 1–8.')],{nadpis:'Starý klavír',trida:'klavir'})},
    zamek(zkus,n=4){
      const c=Array(n).fill(0),r=el('div','kolecka'+(n>4?' hodne':'')),v=c.map((_,i)=>{const o=el('output',null,'0'),ot=k=>{c[i]=(c[i]+k+10)%10;o.textContent=c[i];r.classList.remove('spatne');zkus.klik()},a=tl('▲',()=>ot(1)),b=tl('▼',()=>ot(-1));a.setAttribute('aria-label',`Zvýšit ${i+1}. číslici`);b.setAttribute('aria-label',`Snížit ${i+1}. číslici`);if(!i)a.dataset.prvni='';const k=el('div',null,null,a,o,b);k.addEventListener('wheel',e=>{e.preventDefault();ot(e.deltaY<0?1:-1)},{passive:false});return k});r.append(...v);
      otevri('zamek',[r,tl('Otevřít zámek',()=>{if(!zkus(c)){r.classList.remove('spatne');void r.offsetWidth;r.classList.add('spatne')}},'hlavni')],{nadpis:'Zámek s číselným kódem',trida:'uzky'})},
    limit(pri,venku){const a=tl('Pokračovat',()=>zavri(),'hlavni');a.dataset.prvni='';otevri('limit',[el('p',null,'Dozimetr se rozječel a ty víš, že dál to nejde. Vyběhneš na čerstvý vzduch a chvíli jen dýcháš.'),el('p',null,venku?'Vracíš se ke škole. Mechu a místům, kde dozimetr rychle praská, se příště vyhni obloukem.':'Do školy se vracíš hlavním vchodem. Místům, kde dozimetr rychle praská, se příště vyhni obloukem.'),a],{nadpis:'Denní limit vyčerpán',trida:'uzky',pri})},
    denik(s,{napoved,poz,zalozka='ukoly',k2,k3,mesto,domy,uloz,prejdi,vyber}){
      const telo=el('div','telo'),lista=el('div','zalozky'),z={ukoly:'Úkoly',kapsa:'Batoh',vzpominky:'Vzpomínky',planek:'Plánek'};if(k2){z.planek='Mapa';z.snimky='Snímky'}if(k3){z.planek='Mapa';delete z.vzpominky}if(k3?.vyrob){delete z.planek;z.vyroba='Výroba';z.planek='Mapa'}if(zalozka==='mapa')zalozka='planek';
      const kresli=k=>{[...lista.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===k)));telo.replaceChildren(...cast[k]())};
      // batoh ve 3. kapitole: zbraně, zásoby a věci z příběhu
      const batoh=()=>{const b=s.boj,O=k3.boj.obrazky,karta=(j,text,fn,nav='',akt)=>{const e=fn?tl('',fn):el('div'),i=el('img');i.src=O[j];i.alt='';e.className='vec zasoba'+(akt?' vRuce':'');e.append(i,el('span',null,text),el('b',null,nav));if(akt!=null&&fn)e.setAttribute('aria-pressed',String(!!akt));return e},zb=el('div','mrizka'),za=el('div','mrizka'),p=el('div','mrizka');
        for(const j of PORADI)if(b.zbrane.includes(j)){const n=j==='pistole'?'naboje':j==='brokovnice'?'patrony':null;zb.append(karta(j,BVECI[j].nazev,()=>{k3.boj.vezmi(j);kresli('kapsa')},n?`${b.nabito[j]} + ${kolik(b,n)}`:'',b.ruka===j))}
        for(const j of ['obvaz','lekarnicka','antibiotika','konzerva','suchary','voda','jod'])if(kolik(b,j))za.append(karta(j,BVECI[j].nazev,()=>{ui.zavri();k3.boj.lec(j)},'×'+kolik(b,j)));if(k3.vyrob){if(kolik(b,'molotov'))za.append(karta('molotov',BVECI.molotov.nazev,()=>{ui.zavri();k3.hodLahev()},'×'+kolik(b,'molotov')));if(kolik(b,'past'))za.append(karta('past',BVECI.past.nazev,()=>{ui.zavri();k3.polozPast()},'×'+kolik(b,'past')))}
        for(const j of ['naboje','patrony','prkna','hrebiky','latka','lih'])if(kolik(b,j))za.append(karta(j,BVECI[j].nazev,null,'×'+kolik(b,j)));if(s.nahradni)za.append(karta('baterie',BVECI.baterie.nazev,null,'×'+s.nahradni));
        for(const [j,t] of Object.entries(DILY))if(s.fakta[j])p.append(karta(j,t));if(s.fakta.batoh&&s.kap===3)p.append(karta('vysilacka',s.fakta.dily?'Vysílačka':'Neúplná vysílačka'));for(const k of kapsa(s)){const d=veci(s)[k];p.append(karta('mapka',d.nazev,()=>ui.dokument(d.dokument)))}
        const o=[],h=(t,m,pr)=>o.push(el('h3',null,t),m.children.length?m:el('p','drobne',pr)),mi=el('p','drobne misto');mi.append(el('span',null,b.batoh?'Místo v batohu:':'Místo v kapsách:'),` ${obsazeno(b)} / ${kapacita(b)}`);h('Zbraně',zb,'Zatím žádná. Nože bývají v kuchyních a sekery na hasičských štítech.');h('Zásoby',za,'Prohledávej skříně, zásuvky a lékárničky.');o.push(mi);h('Věci na cestu',p,'');return o};
      const cast={
        ukoly(){const o=[],a=ukol(s);for(const u of ukoly(s)){const h=!!s.fakta[u.fakt];if(!h&&u!==a)break;const r=el('div','radek'+(h?' hotovo':''));r.append(el('span','znak',h?'✓':'▸'),el('span',null,u.text));o.push(r)}
          if(a){const l=rady(s);const b=el('ol','rady',null,...l.map(r=>el('li',null,r)));o.push(b);if(l.length<a.rady.length)o.push(tl(l.length?'Další nápověda':'Poradit',()=>{napoved();kresli('ukoly')}))}return o},
        kapsa(){if(k3)return batoh();const m=el('div','mrizka');for(const k of kapsa(s)){const d=veci(s)[k],b=d.dokument?tl('',()=>ui.dokument(d.dokument)):el('div');b.className='vec';b.append(ikona(d.ikona),el('span',null,d.nazev));m.append(b)}return [m,el('p','drobne',k2?'Dopisy si můžeš znovu přečíst kliknutím.':'Dopisy a sešit si můžeš znovu přečíst kliknutím.')]},
        vyroba(){const o=[],b=s.boj,O=k3.boj.obrazky;for(const [j,R] of Object.entries(RECEPTY)){const r=el('div','recept'),i=el('img'),t=el('div'),z=el('div','suroviny');i.src=O[j];i.alt='';for(const [q,n] of Object.entries(R.z)){const e=el('span',kolik(b,q)>=n?'':'chybi'),w=el('img');w.src=O[q];w.alt='';e.append(w,el('span',null,BVECI[q].nazev),el('b',null,`${kolik(b,q)} / ${n}`));z.append(e)}
            t.append(el('strong',null,BVECI[j].nazev),z);const a=tl('Vyrobit',()=>{if(!k3.vyrob(j))ui.hlaska('Není to kam dát.',3);kresli('vyroba')});a.disabled=!jdeVyrobit(b,j);r.append(i,t,a);o.push(r)}
          o.push(el('p','drobne','Prkna a hřebíky potřebuješ i na zatloukání vchodů a dveří. Jedna vrstva stojí 2 prkna a 2 hřebíky.'));return o},
        vzpominky(){const m=el('div','mrizka');for(const [k,d] of Object.entries(vzpominky(s))){const je=s.vzpominky.includes(k),b=je?tl('',()=>ui.vzpominka(k,s.vzpominky.length)):el('div');b.className='vec'+(je?'':' skryta');b.append(je?(d.obraz?Object.assign(el('img'),{src:CESTA+d.obraz,alt:''}):ikona(d.ikona)):ikona(null),el('span',null,je?d.nazev:'Zatím nenalezeno'));m.append(b)}return [m]},
        snimky(){const m=el('div','filmy');for(const [id,o] of Object.entries(SNIMKY)){const je=jeFoto(s,id),r=el('div','film'+(je?' hotovo':'')),im=Object.assign(el('img'),{src:k2.f86[id]||'',alt:''}),t=el('div');
            if(je){t.append(el('b',null,o.nazev),el('span','noty',`${o.cas} – ${o.cislo}`));const b=tl('Porovnat',()=>ui.snimek(id,k2.f86[id],k2.f26[id],k2.rub(id)));t.append(b)}
            else{const l=radyFoto(s,id);t.append(el('b',null,k2.vybrany===id?'Vybraný snímek':'Neznámé místo'),...l.map(q=>el('p','drobne',q)));const d=el('div','tlacitka');if(l.length<3)d.append(tl(l.length?'Další nápověda':'Poradit',()=>{radaFoto(s,id);uloz();kresli('snimky')}));if(k2.vybrany!==id)d.append(tl('Hledat tenhle',()=>vyber(id)));t.append(d)}
            r.append(im,t);m.append(r)}return [m]},
        planek(){const mapa=k3?()=>vytvorMapu({data:mesto.data,poz,mista:[],pesky:true,znacky:k3.znacky()}):k2?()=>vytvorMapu({data:mesto.data,poz,mista:s.mista,znacky:k2.znacky(),prejdi}):null;if(domy?.D)return patroMesto(()=>vytvorPlanek({domy,poz,prazdna:k3?id=>jePrazdna(s.boj,id):null}),mapa||(()=>el('p','drobne','Mapu města dostaneš ve druhé kapitole.')));if(mapa)return [mapa()];const w=document.createElementNS('http://www.w3.org/2000/svg','svg');w.setAttribute('viewBox','-9 -13 30 26');w.setAttribute('role','img');w.setAttribute('aria-label','Plánek školy');
          let h='<g fill="none" stroke="currentColor" stroke-width=".18"><rect x="-8.2" y="-12.2" width="28.4" height="24.4"/><path d="M8.15-12.2V-1.5M8.15 1.5V12.2M12.1-12.2V-6.6M12.1-5.4V5.4M12.1 6.6V12.2M12.1 0H17.9M18.9 0H20.2"/><rect x="-5" y="-9" width="10" height="18" stroke-width=".1"/><path stroke-width=".08" d="M-5 3H5M-5-5H5"/></g>';
          for(const [k,v] of Object.entries(s.mapa)){if(v<.6)continue;const [x,y]=k.split(',').map(Number),a=Math.min(.8,.12+v*.075);if(!Number.isFinite(x+y+a))continue;h+=`<rect x="${x-.5}" y="${y-.5}" width="1" height="1" fill="#f08a2c" opacity="${a.toFixed(2)}"/>`}
          h+=`<g transform="translate(${poz.x.toFixed(2)} ${poz.z.toFixed(2)}) rotate(${(-poz.uhel*180/Math.PI).toFixed(0)})"><path d="M0-.9L.55.55 0 .25-.55.55Z" fill="var(--zl)"/></g>`;w.innerHTML=h;
          const p=el('div','planek',null,w);for(const [t,x,y] of [['Plavecká hala',30,50],['Chodba',63.5,50],['101',84,75],['102',84,25]]){const q=el('span',null,t);q.style.left=x+'%';q.style.top=y+'%';p.append(q)}
          return [p,el('p','drobne','Oranžová místa naměřil dozimetr. Čím sytější barva, tím rychleji tam přibývá dávka.')]}};
      for(const [k,t] of Object.entries(z)){const b=tl(t,()=>kresli(k));b.dataset.k=k;if(k===zalozka)b.dataset.prvni='';lista.append(b)}
      otevri('denik',[lista,telo],{nadpis:'Deník',trida:'denik'+(k2||k3?' siroky':'')});kresli(zalozka)},
    mapa(o){otevri('mapa',o.domy?.D?patroMesto(()=>vytvorPlanek({domy:o.domy,poz:o.poz}),()=>vytvorMapu(o)):[vytvorMapu(o)],{nadpis:'Mapa města',trida:'denik siroky'})},
    // Porovnání tehdy a dnes: tažením se odkrývá starší snímek
    snimek(id,stary,novy,rub,pri){
      const o=SNIMKY[id],p=el('div','porovnani'),a=Object.assign(el('img'),{src:novy,alt:'Dnes'}),b=Object.assign(el('img','stary'),{src:stary,alt:'1986'}),r=Object.assign(el('input'),{type:'range',min:0,max:100,value:50});r.setAttribute('aria-label','Porovnat 1986 a dnes');r.dataset.prvni='';const n=()=>p.style.setProperty('--d',r.value+'%');r.oninput=n;p.append(a,b,el('i'),el('span','vlevo','1986'),el('span','vpravo','Dnes'),r);n();
      const zp=el('div','zprava',null,el('b',null,'Olena'),el('p',null,o.text),el('p','noty',rub.split(' · ')[0]+' – '+o.cislo));const d=tl('Pokračovat',()=>zavri(),'hlavni');otevri('snimek',[p,zp,d],{nadpis:o.nazev,trida:'foto',pri})},
    zaver2(s,k2,{znovu,volne}){
      const v=vysledek(s),d=el('dl','vysledek'),r=(a,b)=>d.append(el('dt',null,a),el('dd',null,b));r('Čas',minuty(v.cas));r('Vzpomínky',`${v.vzpominek} / ${v.zVzpominek}`);if(s.obt!=='klid')r('Denní dávka',v.davka+' %');r('Použité nápovědy',String(v.rad));
      const c=el('canvas','arch');c.setAttribute('role','img');c.setAttribute('aria-label','Sedm snímků');archFotek(c,k2,s);
      const t=el('div','tlacitka',null,tl('Uložit snímky',()=>c.toBlob(b=>{const a=el('a');a.href=URL.createObjectURL(b);a.download='sest-snimku.jpg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)},'image/jpeg',.9)),tl('Hrát znovu',()=>{naZavreni=null;znovu()}),tl('Zůstat ve městě',()=>{naZavreni=null;zavri();volne()},'hlavni'));t.lastChild.dataset.prvni='';
      otevri('zaver',[c,el('div','text',null,...ZAVER2.map(q=>el('p',null,q))),d,t],{nadpis:'Šest snímků',trida:'zaver siroky',pri:volne})},
    porazka(pri){const a=tl('Pokračovat',()=>zavri(),'hlavni');a.dataset.prvni='';otevri('porazka',[el('p',null,'Podlomila se ti kolena a pak už byla jen tma. Probouzíš se u školy a hlavu máš jako střep.'),el('p',null,'Věci ti zůstaly, jen nábojů je polovina. Zkus to příště potichu: v dřepu tě hůř vidí i slyší a vleže skoro vůbec.'),a],{nadpis:'Tohle bylo moc',trida:'uzky',pri})},
    // ---------- Přežití ----------
    spanek({vchodu,zatluceno,noc,pozde},spi){const vol=(t,h,tr)=>tl(t,()=>{naZavreni=null;zavri();spi(h)},tr),a=vol(pozde?'Spát do rána':'Zdřímnout si 3 hodiny',pozde?14:3,'hlavni');a.dataset.prvni='';const r=el('p');r.append(el('span',null,'Zatlučené vchody:'),` ${zatluceno} / ${vchodu}`);
      otevri('spanek',[r,el('p',null,zatluceno>=vchodu?'Prkna něco vydrží. Uložíš si tu i postup hry.':noc||pozde?'Otevřeným vchodem může v noci kdokoli přijít. Spánek uloží postup hry.':'Ve dne je tu klid, ale jistota to není. Spánek uloží postup hry.'),el('div','tlacitka',null,a,...(noc?[vol('Zdřímnout si 3 hodiny',3)]:[]),tl('Ještě ne',()=>zavri()))],{nadpis:'Odpočinek',trida:'uzky'})},
    smrt(s,proc,{rekord,novy,nacti,znovu,konec}){const p=s.pz,d=el('dl','vysledek'),r=(a,b)=>d.append(el('dt',null,a),el('dd',null,b));r('Přežité noci',String(p.noci));r('Zneškodnění nemrtví',String(p.zabito));r('Prohledané skrýše',String(s.boj.hledano));r('Čas',minuty(s.cas));if(rekord&&!novy)r('Nejvíc nocí',String(rekord.noci));
      const g=f=>()=>{naZavreni=null;zavri();f()},t=el('div','tlacitka',null,...(nacti?[tl('Zpět k poslednímu odpočinku',g(nacti),'hlavni')]:[]),tl('Začít znovu',g(znovu)),tl('Skončit',g(konec)));t.firstChild.dataset.prvni='';otevri('zaver',[...(novy&&p.noci?[el('p','novyRekord','Nový osobní rekord')]:[]),el('div','text',null,...SMRTI[proc in SMRTI?proc:'mrtvi'].map(q=>el('p',null,q))),d,t],{nadpis:'Zóna si tě nechala',trida:'zaver uzky smrt',pri:konec})},
    zaver4(s,rekord,{znovu,volne}){const p=s.pz,d=el('dl','vysledek'),r=(a,b)=>d.append(el('dt',null,a),el('dd',null,b));r('Čas',minuty(s.cas));r('Přežité noci',String(p.noci));r('Zneškodnění nemrtví',String(p.zabito));r('Prohledané skrýše',String(s.boj.hledano));if(rekord)r('Nejvíc nocí',String(rekord.noci));
      const t=el('div','tlacitka',null,tl('Hrát znovu',()=>{naZavreni=null;znovu()}),tl('Zůstat a přežívat dál',()=>{naZavreni=null;zavri();volne()},'hlavni'));t.lastChild.dataset.prvni='';otevri('zaver',[el('div','text',null,...ZAVER4.map(q=>el('p',null,q))),d,t],{nadpis:'Přežití',trida:'zaver',pri:volne})},
    zaver3(s,{znovu,volne}){const v=vysledek(s),d=el('dl','vysledek'),r=(a,b)=>d.append(el('dt',null,a),el('dd',null,b));r('Čas',minuty(v.cas));r('Prohledané skrýše',String(s.boj.hledano));r('Bezvědomí',String(s.boj.porazeno));if(s.obt!=='klid')r('Denní dávka',v.davka+' %');r('Použité nápovědy',String(v.rad));
      const t=el('div','tlacitka',null,tl('Hrát znovu',()=>{naZavreni=null;znovu()}),tl('Zůstat ve městě',()=>{naZavreni=null;zavri();volne()},'hlavni'));t.lastChild.dataset.prvni='';otevri('zaver',[el('div','text',null,...ZAVER3.map(q=>el('p',null,q))),d,t],{nadpis:'Zpáteční cesta',trida:'zaver',pri:volne})},
    zaver(s,{znovu,dal,volne}){
      const v=vysledek(s),d=el('dl','vysledek');const r=(a,b)=>d.append(el('dt',null,a),el('dd',null,b));r('Čas',minuty(v.cas));r('Vzpomínky',`${v.vzpominek} / ${v.zVzpominek}`);if(s.obt!=='klid')r('Denní dávka',v.davka+' %');r('Použité nápovědy',String(v.rad));
      const t=el('div','tlacitka',null,tl('Hrát znovu',()=>{naZavreni=null;znovu()}),tl('Zůstat ve škole',()=>{naZavreni=null;zavri();volne()}),tl('Druhá kapitola',()=>{naZavreni=null;dal()},'hlavni'));t.lastChild.dataset.prvni='';
      otevri('zaver',[foto('zaver.webp',''),el('div','text',null,...ZAVER.map(q=>el('p',null,q))),d,t],{nadpis:'Poslední zvonění',trida:'zaver',pri:volne})},
  };
  return ui;
}
