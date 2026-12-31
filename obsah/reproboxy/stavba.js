/* ============================================================
   Reproboxy na míru – seznam materiálu a postup stavby (bez DOM, běží i v node).
   material(V, soucastky) → [{id, nazev, mn, jed, pozn}] na všechny bedny návrhu; spotřeba lepidla, vrutů a rouna je orientační.
   postup(V) → [{id, t: text, d: díly na obrázku, n: díly, které v kroku přibudou}]
   V = {n (návrh), ts (měnič), m, S, U, bed, vyh}
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, B = uzel ? require('./bedna.js') : window.REPRO_BEDNA, F = B.F, PI = Math.PI;
  const VRUTY = (d) => (d < 130 ? 4 : d < 260 ? 6 : 8);

  /** Délka lepených spár (m) jedné bedny: rohy korpusu, čelo, záda, příčka, výztuhy, štěrbina. */
  function spary(b) { const hl = b.D, ob = 2 * (b.Wi + b.Hi), vod = 2 * (b.Wi + b.Di); return (4 * hl + 2 * ob + (b.yPr ? vod : 0) + b.vy.length * vod + (b.ster ? 2 * b.ster.delka + 2 * b.Wi : 0)) / 1000; }
  function hmotnost(V) { const { n, ts, bed } = V, k = n.pocet * (n.iso ? 2 : 1); return { drevo: bed.hmotnost, menice: (ts.hmot || 0) * k, zarice: n.typ === 'pasivni' && V.S.m1 ? V.S.m1 * n.pz.n : 0, uplna: !!ts.hmot }; }

  function material(V, soucastky = []) {
    const { n, ts, bed: b } = V, ks = n.ks, o = [], dej = (id, nazev, mn, jed, pozn = '') => { if (mn > 0) o.push({ id, nazev, mn, jed, pozn }); }, zd = n.pocet * (n.iso ? 2 : 1);
    const tl = {}; for (const d of b.dily) tl[d.tl] = (tl[d.tl] || 0) + d.ks * d.delka * d.sirka / 1e6;
    for (const t of Object.keys(tl).sort((x, y) => x - y)) dej('deska' + t, `${b.mat.nazev} ${F(+t, t % 1 ? 1 : 0)} mm`, +(tl[t] * ks * 1.15).toFixed(2), 'm²', 'i s 15 % na prořez');
    dej('menic', 'Basový reproduktor', zd * ks, 'ks', ts.nazev);
    if (n.typ === 'pasivni') { dej('zaric', 'Pasivní zářič', n.pz.n * ks, 'ks', `otvor ⌀ ${F(n.pz.vyrez)} mm`); dej('zavazi', 'Závaží na zářič', +(Math.max(0, V.S.pridat) * n.pz.n * ks).toFixed(0), 'g', 'podložky pod šroub ve středu zářiče'); }
    if (n.vyskac.je && n.typ !== 'pasmova') dej('vyskac', 'Vysokotónový reproduktor', ks, 'ks');
    if (b.P && b.P.druh === 'trubka') dej('trubka', `Trubka ⌀ ${F(n.port.d, n.port.d % 1 ? 1 : 0)} mm uvnitř`, +(Math.max(1, b.P.Lz) * 1.2 * b.P.n * ks / 1000).toFixed(2), 'm', 'o pětinu delší, zkrátí se při ladění');
    if (n.bedna.svorky) dej('svorky', 'Svorkovnice', ks, 'ks', `otvor ⌀ ${F(n.bedna.svorky)} mm`);
    const sp = spary(b); dej('lepidlo', 'Lepidlo na dřevo', Math.ceil(sp * b.bedna.tl / 1000 * 200 * 1.5 * ks / 10) * 10, 'g', 'orientačně 200 g na m² spáry');
    dej('vruty', 'Vruty do spár (nebo svěrky)', Math.ceil(sp / 0.15) * ks, 'ks', 'po 15 cm, předvrtat');
    const obv = zd * PI * ts.vyrez + (n.typ === 'pasivni' ? n.pz.n * PI * n.pz.vyrez : 0) + (n.vyskac.je && n.typ !== 'pasmova' ? PI * n.vyskac.vyrez : 0) + (n.bedna.svorky ? PI * n.bedna.svorky : 0); dej('tesneni', 'Samolepicí těsnění pod příruby', +(obv * ks * 1.1 / 1000).toFixed(1), 'm');
    dej('srouby', 'Šrouby na reproduktory', (zd * VRUTY(ts.vnejsi) + (n.typ === 'pasivni' ? n.pz.n * VRUTY(n.pz.vnejsi) : 0) + (n.vyskac.je && n.typ !== 'pasmova' ? 4 : 0) + (n.bedna.svorky ? 4 : 0)) * ks, 'ks', 'počet a průměr podle otvorů v koši');
    if (n.vypln === 'lehka') dej('rouno', 'Tlumicí rouno 3 cm', +(b.vnitrniPlocha * 0.8 * ks).toFixed(2), 'm²'); else if (n.vypln === 'plna') dej('vata', 'Tlumicí vata', +(n.vb * 0.012 * ks).toFixed(1), 'kg', 'orientačně 12 g na litr');
    dej('kabel', 'Dvoulinka 2 × 1,5 mm²', +((b.H + b.D) * 2 * zd * ks / 1000).toFixed(1), 'm');
    for (const q of soucastky) dej('vyh' + q.znacka, `${q.znacka} – ${q.hodnota}`, ks, 'ks', q.w > 0 ? `Rezistor, trvalý tón ho zatíží až ${Math.max(1, Math.ceil(q.w))} W` : q.druh);
    return o;
  }

  function postup(V) {
    const { n, bed: b, S } = V, k = [], q = b.bedna; if (b.chyba) return [];
    const kor = ['bok', 'dno'], vn = [...(b.vy.length ? ['vyztuha'] : []), ...(b.yPr ? ['pricka'] : [])], st = b.ster ? ['sterb', 'sterb2'] : [], D = B.DESKY; let mam = []; const dej = (id, t, nove, d) => { if (nove) mam = [...mam, ...nove]; k.push({ id, t, n: nove || [], d: d === false ? null : [...mam] }); };
    dej('mer', 'Změřte vlastní reproduktor, nebo si ověřte údaje výrobce. Výřez a hloubku zkontrolujte na skutečném kusu.', null, false);
    dej('rez', `Nařežte díly podle seznamu přířezů. Korpus je ${B.SPOJE[q.spoj]}, čelo ${D[q.celo].replace('ná', 'né')}, záda ${D[q.zada]}.`, null, false);
    if (q.celo === 'falc' || q.zada === 'falc') dej('falc', `Do vnitřních hran korpusu vyfrézujte polodrážku hlubokou ${b.r} mm a širokou podle tloušťky vkládané desky.`, null, false);
    dej('otvory', 'Vyfrézujte otvory ještě před lepením: podle šablony 1 : 1, nebo frézkou s kružítkem. Příruby měničů zapusťte, omezíte ohyb zvuku na hraně.', null, false);
    dej('korpus', 'Slepte boky se dnem a víkem, stáhněte je a zkontrolujte shodné úhlopříčky.', kor);
    if (b.vy.length) dej('vyztuhy', `Vlepte výztužné rámy do výšky ${b.vy.join(', ')} mm (střed rámu od spodku bedny).`, ['vyztuha']);
    if (b.ster) dej('sterb', b.ster.lom ? 'Vlepte vodorovnou desku štěrbiny, na její konec svislou desku. Všechny spáry štěrbiny utěsněte lepidlem.' : 'Vlepte desku štěrbiny a její spáry utěsněte lepidlem.', st);
    if (b.yPr) dej('pricka', `Vlepte příčku, spodní plochou ${b.yPr} mm od spodku bedny. Mezi komorami nesmí zůstat ani malá netěsnost.`, ['pricka']);
    dej('celo', 'Přilepte čelo a všechny vnitřní spáry přetáhněte lepidlem nebo tmelem. Netěsnost připraví bas o hloubku.', ['celo']);
    if (n.vypln === 'lehka') dej('vypln', b.yPr ? 'Stěny horní komory obložte 2 až 4 cm rouna. Dolní komora zůstane prázdná.' : n.typ === 'pasivni' ? 'Boky, víko a záda obložte 2 až 4 cm rouna. Prostor za zářičem nechte volný.' : n.typ === 'reflex' ? 'Boky, víko a záda obložte 2 až 4 cm rouna. Konec nátrubku a prostor za ním nechte volné.' : 'Stěny kromě čela obložte 2 až 4 cm rouna.', null); else if (n.vypln === 'plna') dej('vypln', b.yPr ? 'Horní komoru vyplňte vatou rovnoměrně, bez pěchování. Dolní zůstane prázdná.' : 'Bednu vyplňte vatou rovnoměrně, bez pěchování. Zajistěte ji, aby se neopírala o membránu.', null);
    if (b.yPr) dej('bas', 'Měnič přišroubujte shora na příčku, magnetem nahoru. Vkládá se zezadu, proto záda nelepte, jen je přišroubujte přes těsnění.', ['bas']);
    if (b.yPr && n.iso) dej('iso', 'Druhý měnič přišroubujte na příčku zdola, čelem k prvnímu, a zapojte ho s opačnou polaritou.', ['bas2']);
    if (b.P && b.P.druh === 'trubka' && b.P.L >= 1) dej('trubka', `Trubku uřízněte na ${Math.round(b.P.Lz * 1.2)} mm (o pětinu delší) a zasuňte ji do otvoru, zatím bez lepidla.`, ['natrubek']);
    if (V.vyh) dej('vyhybka', 'Výhybku přišroubujte na záda nebo dno. Cívky dejte dál od sebe a osami navzájem kolmo.', null);
    dej('zada', b.yPr ? 'Přišroubujte záda se svorkovnicí. Těsnění nalepte po obvodu i na hranu příčky.' : 'Osaďte svorkovnici a přilepte záda. Kabely protáhněte předem.', ['zada', 'svorky']);
    if (!b.yPr) dej('osad', 'Zapojte svorky podle polarity, reproduktory podtěsněte a šroubujte křížem.', ['bas', 'vyskac']);
    if (n.iso && !b.yPr) dej('iso', 'Druhý měnič přišroubujte zvenku čelem k prvnímu a zapojte ho s opačnou polaritou.', ['bas2']);
    if (n.typ === 'pasivni') dej('zavazi', `Na střed ${n.pz.n > 1 ? 'každého zářiče' : 'zářiče'} přidejte závaží ${F(Math.max(0, S.pridat), S.pridat < 20 ? 1 : 0)} g a pak ${n.pz.n > 1 ? 'zářiče' : 'zářič'} osaďte.`, ['pasiv']); if (n.typ === 'pasivni') dej('ladeni', `Zkontrolujte ladění: minimum impedance mezi dvěma vrcholy má ležet u ${F(n.fb, 1)} Hz. Víc závaží ho posune níž.`, null);
    if (b.P && b.P.druh === 'trubka' && b.P.L >= 1) dej('ladeni', `Změřte kmitočet minima impedance mezi dvěma vrcholy a trubku zkracujte k ${b.P.Lz} mm, až minimum padne na ${F(n.fb, 1)} Hz. Pak ji zalepte.`, null); else if (b.ster) dej('ladeni', `Změřte minimum impedance mezi dvěma vrcholy. Má ležet u ${F(n.fb, 1)} Hz, doladíte ho klínem nebo destičkou v ústí štěrbiny.`, null);
    dej('zkouska', 'Bednu vyzkoušejte nejdřív potichu a pomalu přidávejte. Bzučení prozradí netěsnost nebo volný díl.', null); return k;
  }
  const API = { material, postup, hmotnost, spary };
  if (uzel) module.exports = API; else window.REPRO_STAVBA = API;
})();
