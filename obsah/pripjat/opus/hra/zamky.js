// Pripjať, 4. kapitola – nebezpečí domů, zamčené skrýše, trezory a šperháky. Bez DOM a bez 3D, testuje _test/pripjat_zamky_test.js.
// Co je zamčené, určuje číslo skrýše (vždy stejně); s.pz.zamky = {id:1} jsou už odemčené. Obsah řeší obsahSkryse v boj/pravidla.js (druh 'zam_…' a 'trezor').
import {kolik,uber,semeno} from '../boj/pravidla.js';
const {min,max}=Math;
// 1 = obyčejný byt, 5 = nemocnice a velké budovy; podle toho je v domě víc nemrtvých a lepší kořist
const ZAKLAD={byty:1,urad:2,skola:2,obchod:2,dilna:3,kino:3,posta:3,hotel:3,kultura:4,nemocnice:4};
export const stupenDomu=D=>max(1,min(5,(ZAKLAD[D.ucel]||1)+(D.patra>=9?1:0)+(D.ucel!=='byty'&&D.patra>=4?1:0)));
export const NA_ZAMEK=['skrin','sklad','bedna','pult','naradi','lekarna','skrinky'];
const SANCE=[0,7,14,20,26,32];                                  // kolik skrýší ze sta je zamčených
const jde=u=>!!u.hledat&&!u.zed&&!u.zvlast&&NA_ZAMEK.includes(u.hledat);
// trezor: nejvýš jeden v domě od druhého stupně (v panelácích jen v každém třetím), v nejvyšším patře, kam se dá dojít
export function trezorVPatre(D,n,kusy){if(stupenDomu(D)<2||n!==D.patra-1||D.ucel==='byty'&&semeno('dum',D.bi)%3)return null;let nej=null,m=1e12;for(const u of kusy)if(jde(u)){const v=semeno('trezor',D.bi,u.id);if(v<m){m=v;nej=u}}return nej?.id??null}
// null = nezamčená, jinak {id,trezor,st,druh}
export function zamek(D,n,u,kusy){if(!jde(u))return null;const st=stupenDomu(D),t=trezorVPatre(D,n,kusy)===u.id;if(!t&&semeno('zamek',D.bi,u.id)%100>=SANCE[st])return null;return {id:u.id,trezor:t,st,druh:t?'trezor':'zam_'+u.hledat}}
export const odemceno=(s,id)=>!!s.pz.zamky?.[id];
// čím se dá zámek dostat násilím: co hráč drží v ruce; cas v sekundách, hluk v metrech
export const SILOU={pacidlo:{cas:2.8,hluk:17},krumpac:{cas:4.2,hluk:32},kladivo:{cas:5,hluk:28},sekera:{cas:5,hluk:30},palka:{cas:7,hluk:28},sekerka:{cas:8,hluk:28}};
export const SPERHAK={cas:2.6,hluk:2.5};
// co se stane, když hráč zámek podrží: {jak:'silou'|'sperhak',cas,hluk} nebo null, když nemá čím
export function cimOdemknout(s,Z){const b=s.boj,k=(Z.trezor?1.7:1)*(1+.08*(Z.st-1)),z=SILOU[b.ruka];if(z)return {jak:'silou',cas:z.cas*k,hluk:z.hluk};if(kolik(b,'sperhak'))return {jak:'sperhak',cas:SPERHAK.cas*k*(b.um.includes('zamecnik')?.5:1),hluk:SPERHAK.hluk};return null}
// pokusů = kolikrát se u tohohle zámku už šperhák zlomil; s každým pokusem je šance větší
export const sanceSperhaku=(s,Z,pokusu=0)=>max(.15,min(.97,.62-.06*(Z.st-1)-(Z.trezor?.14:0)+.16*pokusu+(s.boj.um.includes('zamecnik')?.3:0)));
export function otevri(s,Z,jak,{R=Math.random,pokusu=0}={}){if(jak==='sperhak'){if(!kolik(s.boj,'sperhak'))return false;if(R()>=sanceSperhaku(s,Z,pokusu)){uber(s.boj,'sperhak');return false}}(s.pz.zamky||={})[Z.id]=1;return true}
export const XP_ZAMEK=Z=>Z.trezor?30+8*Z.st:8+3*Z.st;
export const noveZamky=()=>({zamky:{}});
export function opravZamky(p,o){p.zamky={};if(o.zamky&&typeof o.zamky==='object')for(const k of Object.keys(o.zamky).slice(0,4000))if(o.zamky[k])p.zamky[k]=1;return p}
