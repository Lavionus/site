// Poslední zvonění – ovládací vrstva hry: ukazatele, deník, dokumenty, klavír, zámek s kódem a závěr.
import {DOKUMENTY,VZPOMINKY,VZPOMINKY2,PISNICKA,ZAVER,ZAVER2,SNIMKY} from './pribeh.js';
import {ukol,ukoly,kapsa,rady,vysledek,veci,vzpominky,jeFoto,radaFoto,radyFoto} from './jadro.js';
import {vytvorMapu} from '../mapa.js';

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
      const u=ukol(s),t=u?u.text:s.kap===2?'Vzpomínky na město':'Vzpomínky na školu';if(ui._u!==t){ui._u=t;$('#ukolText').textContent=t;hud.classList.remove('novy');void hud.offsetWidth;hud.classList.add('novy')}
      const kl=s.obt==='klid';$('#ukBaterie').hidden=$('#ukDavka').hidden=kl;if(!kl){$('#ukBaterie i').style.width=s.baterie+'%';$('#ukBaterie').classList.toggle('malo',s.baterie<=20);$('#ukBaterie b').textContent='+'+s.nahradni;$('#ukDavka i').style.width=s.davka+'%';$('#ukDavka').classList.toggle('malo',s.davka>=80);$('#ukDavka b').textContent=Math.round(s.davka)+' %'}
      $('#ukVzpominky b').textContent=`${s.vzpominky.length} / ${Object.keys(vzpominky(s)).length}`},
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
    denik(s,{napoved,poz,zalozka='ukoly',k2,mesto,uloz,prejdi,vyber}){
      const telo=el('div','telo'),lista=el('div','zalozky'),z={ukoly:'Úkoly',kapsa:'Batoh',vzpominky:'Vzpomínky',planek:'Plánek'};if(k2){z.planek='Mapa';z.snimky='Snímky'}if(zalozka==='mapa')zalozka='planek';
      const kresli=k=>{[...lista.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===k)));telo.replaceChildren(...cast[k]())};
      const cast={
        ukoly(){const o=[],a=ukol(s);for(const u of ukoly(s)){const h=!!s.fakta[u.fakt];if(!h&&u!==a)break;const r=el('div','radek'+(h?' hotovo':''));r.append(el('span','znak',h?'✓':'▸'),el('span',null,u.text));o.push(r)}
          if(a){const l=rady(s);const b=el('ol','rady',null,...l.map(r=>el('li',null,r)));o.push(b);if(l.length<a.rady.length)o.push(tl(l.length?'Další nápověda':'Poradit',()=>{napoved();kresli('ukoly')}))}return o},
        kapsa(){const m=el('div','mrizka');for(const k of kapsa(s)){const d=veci(s)[k],b=d.dokument?tl('',()=>ui.dokument(d.dokument)):el('div');b.className='vec';b.append(ikona(d.ikona),el('span',null,d.nazev));m.append(b)}return [m,el('p','drobne',k2?'Dopisy si můžeš znovu přečíst kliknutím.':'Dopisy a sešit si můžeš znovu přečíst kliknutím.')]},
        vzpominky(){const m=el('div','mrizka');for(const [k,d] of Object.entries(vzpominky(s))){const je=s.vzpominky.includes(k),b=je?tl('',()=>ui.vzpominka(k,s.vzpominky.length)):el('div');b.className='vec'+(je?'':' skryta');b.append(je?(d.obraz?Object.assign(el('img'),{src:CESTA+d.obraz,alt:''}):ikona(d.ikona)):ikona(null),el('span',null,je?d.nazev:'Zatím nenalezeno'));m.append(b)}return [m]},
        snimky(){const m=el('div','filmy');for(const [id,o] of Object.entries(SNIMKY)){const je=jeFoto(s,id),r=el('div','film'+(je?' hotovo':'')),im=Object.assign(el('img'),{src:k2.f86[id]||'',alt:''}),t=el('div');
            if(je){t.append(el('b',null,o.nazev),el('span','noty',`${o.cas} – ${o.cislo}`));const b=tl('Porovnat',()=>ui.snimek(id,k2.f86[id],k2.f26[id],k2.rub(id)));t.append(b)}
            else{const l=radyFoto(s,id);t.append(el('b',null,k2.vybrany===id?'Vybraný snímek':'Neznámé místo'),...l.map(q=>el('p','drobne',q)));const d=el('div','tlacitka');if(l.length<3)d.append(tl(l.length?'Další nápověda':'Poradit',()=>{radaFoto(s,id);uloz();kresli('snimky')}));if(k2.vybrany!==id)d.append(tl('Hledat tenhle',()=>vyber(id)));t.append(d)}
            r.append(im,t);m.append(r)}return [m]},
        planek(){if(k2)return [vytvorMapu({data:mesto.data,poz,mista:s.mista,znacky:k2.znacky(),prejdi})];const w=document.createElementNS('http://www.w3.org/2000/svg','svg');w.setAttribute('viewBox','-9 -13 30 26');w.setAttribute('role','img');w.setAttribute('aria-label','Plánek školy');
          let h='<g fill="none" stroke="currentColor" stroke-width=".18"><rect x="-8.2" y="-12.2" width="28.4" height="24.4"/><path d="M8.15-12.2V-1.5M8.15 1.5V12.2M12.1-12.2V-6.6M12.1-5.4V5.4M12.1 6.6V12.2M12.1 0H17.9M18.9 0H20.2"/><rect x="-5" y="-9" width="10" height="18" stroke-width=".1"/><path stroke-width=".08" d="M-5 3H5M-5-5H5"/></g>';
          for(const [k,v] of Object.entries(s.mapa)){if(v<.6)continue;const [x,y]=k.split(',').map(Number),a=Math.min(.8,.12+v*.075);if(!Number.isFinite(x+y+a))continue;h+=`<rect x="${x-.5}" y="${y-.5}" width="1" height="1" fill="#f08a2c" opacity="${a.toFixed(2)}"/>`}
          h+=`<g transform="translate(${poz.x.toFixed(2)} ${poz.z.toFixed(2)}) rotate(${(-poz.uhel*180/Math.PI).toFixed(0)})"><path d="M0-.9L.55.55 0 .25-.55.55Z" fill="var(--zl)"/></g>`;w.innerHTML=h;
          const p=el('div','planek',null,w);for(const [t,x,y] of [['Plavecká hala',30,50],['Chodba',63.5,50],['101',84,75],['102',84,25]]){const q=el('span',null,t);q.style.left=x+'%';q.style.top=y+'%';p.append(q)}
          return [p,el('p','drobne','Oranžová místa naměřil dozimetr. Čím sytější barva, tím rychleji tam přibývá dávka.')]}};
      for(const [k,t] of Object.entries(z)){const b=tl(t,()=>kresli(k));b.dataset.k=k;if(k===zalozka)b.dataset.prvni='';lista.append(b)}
      otevri('denik',[lista,telo],{nadpis:'Deník',trida:'denik'+(k2?' siroky':'')});kresli(zalozka)},
    mapa(o){otevri('mapa',[vytvorMapu(o)],{nadpis:'Mapa města',trida:'denik siroky'})},
    // Porovnání tehdy a dnes: tažením se odkrývá starší snímek
    snimek(id,stary,novy,rub,pri){
      const o=SNIMKY[id],p=el('div','porovnani'),a=Object.assign(el('img'),{src:novy,alt:'Dnes'}),b=Object.assign(el('img','stary'),{src:stary,alt:'1986'}),r=Object.assign(el('input'),{type:'range',min:0,max:100,value:50});r.setAttribute('aria-label','Porovnat 1986 a dnes');r.dataset.prvni='';const n=()=>p.style.setProperty('--d',r.value+'%');r.oninput=n;p.append(a,b,el('i'),el('span','vlevo','1986'),el('span','vpravo','Dnes'),r);n();
      const zp=el('div','zprava',null,el('b',null,'Olena'),el('p',null,o.text),el('p','noty',rub.split(' · ')[0]+' – '+o.cislo));const d=tl('Pokračovat',()=>zavri(),'hlavni');otevri('snimek',[p,zp,d],{nadpis:o.nazev,trida:'foto',pri})},
    zaver2(s,k2,{znovu,volne}){
      const v=vysledek(s),d=el('dl','vysledek'),r=(a,b)=>d.append(el('dt',null,a),el('dd',null,b));r('Čas',minuty(v.cas));r('Vzpomínky',`${v.vzpominek} / ${v.zVzpominek}`);if(s.obt!=='klid')r('Denní dávka',v.davka+' %');r('Použité nápovědy',String(v.rad));
      const c=el('canvas','arch');c.setAttribute('role','img');c.setAttribute('aria-label','Sedm snímků');archFotek(c,k2,s);
      const t=el('div','tlacitka',null,tl('Uložit snímky',()=>c.toBlob(b=>{const a=el('a');a.href=URL.createObjectURL(b);a.download='sest-snimku.jpg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)},'image/jpeg',.9)),tl('Hrát znovu',()=>{naZavreni=null;znovu()}),tl('Zůstat ve městě',()=>{naZavreni=null;volne()},'hlavni'));t.lastChild.dataset.prvni='';
      otevri('zaver',[c,el('div','text',null,...ZAVER2.map(q=>el('p',null,q))),d,t],{nadpis:'Šest snímků',trida:'zaver siroky',pri:volne})},
    zaver(s,{znovu,dal,volne}){
      const v=vysledek(s),d=el('dl','vysledek');const r=(a,b)=>d.append(el('dt',null,a),el('dd',null,b));r('Čas',minuty(v.cas));r('Vzpomínky',`${v.vzpominek} / ${v.zVzpominek}`);if(s.obt!=='klid')r('Denní dávka',v.davka+' %');r('Použité nápovědy',String(v.rad));
      const t=el('div','tlacitka',null,tl('Hrát znovu',()=>{naZavreni=null;znovu()}),tl('Zůstat ve škole',()=>{naZavreni=null;volne()}),tl('Druhá kapitola',()=>{naZavreni=null;dal()},'hlavni'));t.lastChild.dataset.prvni='';
      otevri('zaver',[foto('zaver.webp',''),el('div','text',null,...ZAVER.map(q=>el('p',null,q))),d,t],{nadpis:'Poslední zvonění',trida:'zaver',pri:volne})},
  };
  return ui;
}
