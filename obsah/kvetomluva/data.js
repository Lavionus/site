/* kvetomluva/data.js – květiny, jejich významy a slovník pocitů (KVETODATA). Bez DOM, i v node.
   Významy podle knihy Kate Greenaway: Language of Flowers (1884), Project Gutenberg #31591; `o` = původní znění [heslo, význam].
   t: 1 = význam v té knize není, jde o pozdější zvyk. v = věta, kterou květ říká. vel = poloměr hlavy v kytici (cm), zelen/vypln = kam patří.
   varianty: [id, název, věta, [heslo, význam], barvy, další vlastnosti {ot: největší rozevření, pozor, dnes, t}] */
(function () {
'use strict';
const K = [
  { id: 'ruze', n: 'Růže', lat: 'Rosa', m: [6, 7, 8, 9], vel: 3.5, var: [
    ['c', 'červená', 'Miluji tě.', ['Rose', 'Love'], ['#5a0410', '#ab0f23', '#bd2036']], ['b', 'bílá', 'Chci si tě zasloužit.', ['Rose, White', 'I am worthy of you'], ['#e9dfc0', '#fbf6e8']], ['r', 'růžová', 'Posílám ti svou lásku.', ['Rose, Cabbage', 'Ambassador of love'], ['#d9607e', '#f3a6b8', '#f9c9d3']],
    ['z', 'žlutá', 'Žárlím.', ['Rose, Yellow', 'Decrease of love. Jealousy'], ['#e0a01c', '#f8d95a'], { pozor: 1, dnes: 'Dnes se dává spíš na znamení přátelství.' }], ['p', 'červené poupě', 'Vidím v tobě čistou krásu.', ['Rosebud, Red', 'Pure and lovely'], ['#7a0817', '#cf2036'], { ot: .36 }], ['m', 'mechové poupě', 'Mám pro tebe vyznání.', ['Rosebud, Moss', 'Confession of love'], ['#c94a6c', '#ee93a9', '', 1], { ot: .42 }]] },
  { id: 'tulipan', n: 'Tulipán', lat: 'Tulipa', m: [4, 5], vel: 2.4, var: [['c', 'červený', 'Vyznávám ti lásku.', ['Tulip, Red', 'Declaration of love'], ['#8f0d12', '#d8232a']], ['z', 'žlutý', 'Miluji tě, i když bez naděje.', ['Tulip, Yellow', 'Hopeless love'], ['#d99a10', '#fbd63a'], { pozor: 1 }], ['s', 'žíhaný', 'Máš krásné oči.', ['Tulip, Variegated', 'Beautiful eyes'], ['#f0e3c8', '#fdf7ea', '#b3182f']]] },
  { id: 'pivonka', n: 'Pivoňka', lat: 'Paeonia', m: [5, 6], vel: 4.2, var: [['r', 'růžová', 'Stydím se.', ['Peony', 'Shame. Bashfulness'], ['#d4557f', '#f7b9cc']]] },
  { id: 'pryskyrnik', n: 'Pryskyřník', lat: 'Ranunculus asiaticus', m: [4, 5, 6], vel: 2.7, jed: 1, var: [['o', 'meruňkový', 'Záříš půvabem.', ['Ranunculus', 'You are radiant with charms'], ['#e8743a', '#f9b98a']]] },
  { id: 'kamelie', n: 'Kamélie', lat: 'Camellia japonica', m: [2, 3, 4], vel: 3.1, var: [['b', 'bílá', 'Jsi dokonalost sama.', ['Camellia Japonica, White', 'Perfected loveliness'], ['#efe7d2', '#fffdf6']], ['c', 'červená', 'Vynikáš a nechlubíš se tím.', ['Camellia Japonica, Red', 'Unpretending excellence'], ['#9c1226', '#dc3a4c']]] },
  { id: 'karafiat', n: 'Karafiát', lat: 'Dianthus caryophyllus', m: [6, 7, 8, 9], vel: 2.7, var: [['c', 'tmavě červený', 'Mé ubohé srdce!', ['Carnation, Deep Red', 'Alas! for my poor heart'], ['#5e0713', '#a8142c']], ['s', 'pruhovaný', 'Ne, děkuji.', ['Carnation, Striped', 'Refusal'], ['#f6e7e4', '#fffaf5', '#c0203c'], { pozor: 1 }], ['z', 'žlutý', 'Pohrdám tebou.', ['Carnation, Yellow', 'Disdain'], ['#dcae2a', '#f8e27a'], { pozor: 1 }]] },
  { id: 'chryzantema', n: 'Chryzantéma', lat: 'Chrysanthemum', m: [9, 10, 11], vel: 3.7, dnes: 'U nás patří hlavně na hroby, v živé kytici může zaskočit.', var: [['c', 'červená', 'Miluji.', ['Chrysanthemum, Red', 'I love'], ['#74121a', '#c03a35']], ['b', 'bílá', 'Říkám ti pravdu.', ['Chrysanthemum, White', 'Truth'], ['#e5e3b8', '#fdfcf0']], ['z', 'žlutá', 'Moje láska zůstala bez odezvy.', ['Chrysanthemum, Yellow', 'Slighted love'], ['#cf8f10', '#f7cf3a'], { pozor: 1 }]] },
  { id: 'cinie', n: 'Cínie', lat: 'Zinnia elegans', m: [7, 8, 9, 10], vel: 3.1, var: [['o', 'korálová', 'Stýská se mi po tobě.', ['Zinnia', 'Thoughts of absent friends'], ['#c2352c', '#f07a5e']]] },
  { id: 'slunecnice', n: 'Slunečnice', lat: 'Helianthus annuus', m: [7, 8, 9], vel: 5, var: [['z', 'nízká', 'Zbožňuji tě.', ['Sunflower, Dwarf', 'Adoration'], []]], dnes: 'Vysoká slunečnice znamená v téže knize povýšenost.' },
  { id: 'kopretina', n: 'Kopretina', lat: 'Leucanthemum vulgare', m: [5, 6, 7, 8, 9], vel: 2.7, var: [['b', 'bílá', 'Myslím to upřímně a nevinně.', ['Daisy', 'Innocence'], ['#fffdf5']]] },
  { id: 'hvezdnice', tvar: 'kopretina', n: 'Hvězdnice', lat: 'Symphyotrichum', m: [9, 10], vel: 2.2, var: [['f', 'fialová', 'Loučím se.', ['Daisy, Michaelmas', 'Farewell'], ['#8a6bc8', 38, 1.9, .17, .5]]] },
  { id: 'mesicek', n: 'Měsíček', lat: 'Calendula officinalis', m: [6, 7, 8, 9, 10], vel: 2.7, var: [['o', 'oranžový', 'Je mi smutno.', ['Marigold', 'Grief'], ['#dd6a08', '#fba21c']]] },
  { id: 'slamenka', n: 'Slaměnka', lat: 'Xerochrysum bracteatum', m: [7, 8, 9], vel: 2.1, var: [['r', 'růžová', 'Nikdy nezapomenu.', ['Everlasting', 'Never-ceasing remembrance'], ['#c2456e', '#f0a0ae']]] },
  { id: 'chrpa', n: 'Chrpa', lat: 'Centaurea cyanus', m: [6, 7, 8, 9], vel: 1.9, var: [['m', 'modrá', 'Jsi jemná duše.', ['Bluebottle (Centaury)', 'Delicacy'], ['#2a44b8', '#5b7df0']]] },
  { id: 'sasanka', n: 'Sasanka', lat: 'Anemone coronaria', m: [3, 4, 5], vel: 2.6, jed: 1, var: [['c', 'červená', 'Cítím se opuštěně.', ['Garden Anemone', 'Forsaken'], ['#f5e9ea', '#c81f3a']], ['f', 'fialová', 'Cítím se opuštěně.', ['Garden Anemone', 'Forsaken'], ['#efe8fb', '#5a3bb0']]] },
  { id: 'mak', n: 'Vlčí mák', lat: 'Papaver rhoeas', m: [5, 6, 7], vel: 3, var: [['c', 'červený', 'Chci tě utěšit.', ['Poppy, Red', 'Consolation'], ['#b30f0c', '#ea3a22']]], dnes: 'Ve váze rychle opadá.' },
  { id: 'cemerice', n: 'Čemeřice', lat: 'Helleborus niger', m: [12, 1, 2, 3], vel: 2.4, jed: 1, var: [['b', 'bílá', 'Uklidni můj strach.', ['Rose, Christmas', 'Tranquillize my anxiety'], ['#f3ecd9', '#fffaf2']]] },
  { id: 'lilie', n: 'Lilie', lat: 'Lilium', m: [6, 7, 8], vel: 4.8, dnes: 'Pro kočky je prudce jedovatá, i pyl a voda z vázy.', var: [['b', 'bílá', 'Máš čisté srdce.', ['Lily, White', 'Purity. Sweetness'], ['#fbf8ea', '#ffffff']], ['z', 'žlutá', 'Neber to vážně.', ['Lily, Yellow', 'Falsehood. Gaiety'], ['#e6b01e', '#f9dc5c'], { pozor: 1 }]] },
  { id: 'narcis', n: 'Žlutý narcis', lat: 'Narcissus pseudonarcissus', m: [3, 4], vel: 2.8, jed: 1, var: [['z', '', 'Vážím si tě.', ['Daffodil', 'Regard'], ['#f7d63c', '#f3a50e']]] },
  { id: 'kosatec', n: 'Kosatec', lat: 'Iris', m: [5, 6], vel: 4.2, jed: 1, var: [['f', 'fialový', 'Mám pro tebe zprávu.', ['Iris', 'Message'], ['#8b7ae0', '#4a2f9c']]] },
  { id: 'maceska', n: 'Maceška', lat: 'Viola × wittrockiana', m: [3, 4, 5, 6, 9, 10], vel: 2.5, var: [['f', 'fialová', 'Myslím na tebe.', ['Pansy', 'Thoughts'], ['#4b1f8a', '#d9c9f2', '#efe3fa']]] },
  { id: 'fialka', n: 'Fialka', lat: 'Viola odorata', m: [3, 4], vel: 2.3, var: [['m', 'modrá', 'Zůstanu ti nablízku.', ['Violet, Blue', 'Faithfulness'], ['#6a45c4', '#2c1a70']]] },
  { id: 'pomnenka', n: 'Pomněnka', lat: 'Myosotis', m: [4, 5, 6], vel: 2.6, var: [['m', '', 'Nezapomeň na mě.', ['Forget Me Not', 'True love. Forget me not'], ['#5a92e6']]] },
  { id: 'barvinek', n: 'Barvínek', lat: 'Vinca minor', m: [4, 5], vel: 2.4, jed: 1, var: [['m', 'modrý', 'Jsme přátelé odjakživa.', ['Periwinkle, Blue', 'Early friendship'], ['#6a6fd8']]] },
  { id: 'snezenka', n: 'Sněženka', lat: 'Galanthus nivalis', m: [2, 3], vel: 2.6, jed: 1, var: [['b', '', 'Mám naději.', ['Snowdrop', 'Hope'], []]], dnes: 'V přírodě je chráněná, trhat jen ze zahrady.' },
  { id: 'konvalinka', n: 'Konvalinka', lat: 'Convallaria majalis', m: [5], vel: 2, jed: 1, var: [['b', '', 'Štěstí se zase vrátí.', ['Lily of the Valley', 'Return of happiness'], []]] },
  { id: 'zvonek', n: 'Zvonek', lat: 'Campanula', m: [6, 7, 8], vel: 2.7, var: [['b', 'bílý', 'Děkuji ti.', ['Bell Flower (small white)', 'Gratitude'], ['#f2efe2', '#ffffff']], ['m', 'modrý', 'Nezměním se.', ['Bell Flower, Pyramidal', 'Constancy'], ['#a9a6ec', '#5a5ccc']]] },
  { id: 'hyacint', n: 'Hyacint', lat: 'Hyacinthus orientalis', m: [3, 4], vel: 1.9, jed: 1, var: [['f', 'purpurový', 'Promiň mi to.', ['', ''], ['#5c2a86', '#9a62c0'], { t: 1 }], ['b', 'bílý', 'Máš nenápadný půvab.', ['Hyacinth, White', 'Unobtrusive loveliness'], ['#eef0dc', '#ffffff']]] },
  { id: 'serik', n: 'Šeřík', lat: 'Syringa vulgaris', m: [5], vel: 2.7, var: [['f', 'fialový', 'Začínám se zamilovávat.', ['Lilac, Purple', 'First emotions of love'], ['#7e52a8', '#c39ade']], ['b', 'bílý', 'Zůstal v tobě kus dětství.', ['Lilac, White', 'Youthful Innocence'], ['#eef0dd', '#ffffff']]] },
  { id: 'levandule', n: 'Levandule', lat: 'Lavandula angustifolia', m: [6, 7, 8], vel: 1.7, vypln: 1, var: [['f', '', 'Nevím, jestli ti mám věřit.', ['Lavender', 'Distrust'], ['#5b4a96', '#9a80d8'], { pozor: 1, dnes: 'Dnes ji lidé dávají hlavně pro vůni.' }]] },
  { id: 'zavoj', n: 'Nevěstin závoj', lat: 'Gypsophila paniculata', m: [6, 7, 8], vel: 3.6, vypln: 1, var: [['b', '', '', ['', ''], [], { t: 1, dnes: 'V knize není. Nic neříká, jen kytici zjemní.' }]] },
  { id: 'brectan', n: 'Břečťan', lat: 'Hedera helix', m: [], zelen: 1, vel: 2, jed: 1, var: [['', '', 'Budu ti věrně po boku.', ['Ivy', 'Fidelity. Marriage'], []]] },
  { id: 'kapradi', n: 'Kapradí', lat: 'Dryopteris', m: [], zelen: 1, vel: 2, var: [['', '', 'Okouzluješ mě.', ['Fern', 'Fascination'], []]] },
  { id: 'rozmaryn', n: 'Rozmarýn', lat: 'Salvia rosmarinus', m: [], zelen: 1, vel: 1.6, var: [['', '', 'Vzpomínám.', ['Rosemary', 'Remembrance'], []]] },
  { id: 'myrta', n: 'Myrta', lat: 'Myrtus communis', m: [], zelen: 1, vel: 1.6, var: [['', '', 'Patříme k sobě.', ['Myrtle', 'Love'], []]] },
  { id: 'oliva', n: 'Oliva', lat: 'Olea europaea', m: [], zelen: 1, vel: 1.8, var: [['', '', 'Ať je mezi námi mír.', ['Olive', 'Peace'], []]] },
  { id: 'bazalka', n: 'Bazalka', lat: 'Ocimum basilicum', m: [], zelen: 1, vel: 1.8, var: [['', '', 'Přeji ti všechno dobré.', ['Sweet Basil', 'Good wishes'], []]], dnes: 'Kniha má i heslo „Basil“ a u něj stojí nenávist. Sladká bazalka je na tom líp.' },
  { id: 'vavrin', n: 'Vavřín', lat: 'Laurus nobilis', m: [], zelen: 1, vel: 2, var: [['', '', 'Gratuluji k úspěchu.', ['Laurel', 'Glory'], []]] },
  { id: 'dub', n: 'Dubová ratolest', lat: 'Quercus', m: [], zelen: 1, vel: 2.4, var: [['', '', 'Máš odvahu.', ['Oak Leaves', 'Bravery'], []]] },
  { id: 'ctyrlistek', n: 'Čtyřlístek', lat: 'Trifolium repens', m: [], zelen: 1, vel: 1.8, var: [['', '', 'Buď se mnou.', ['Clover, Four-leaved', 'Be mine'], []]] },
  { id: 'psenice', n: 'Klas pšenice', lat: 'Triticum aestivum', m: [], zelen: 1, vel: 1.6, var: [['', '', 'Ať máš všeho dostatek.', ['Wheat Stalk', 'Riches'], []]] },
];
/* pocity: název, květy (první = hlavní), kořeny slov bez diakritiky pro psaní vlastní větou, _ = mezera */
const P = [
  ['laska', '❤️', 'Miluji tě', ['ruze.c', 'ruze.r', 'myrta'], 'milu[jv]|laska|lasko|miluji|srdc|i_love'],
  ['vyznani', '💌', 'Chci ti něco vyznat', ['tulipan.c', 'ruze.m', 'kosatec.f'], 'vyzna|prizna|rict_ti|vzkaz|zprav'],
  ['zacatek', '🦋', 'Začínám se zamilovávat', ['serik.f', 'pryskyrnik.o'], 'zamilov|zakouk|motyl|okouzl|libis'],
  ['krasa', '✨', 'Jsi krásná duše', ['chrpa.m', 'pryskyrnik.o', 'kamelie.b', 'tulipan.s'], 'kras|hezk|puvab|nadhern|dokonal|oci|usmev|jemn'],
  ['obdiv', '🌻', 'Obdivuji tě', ['slunecnice.z', 'kamelie.c', 'narcis.z'], 'obdiv|zboznu|vazim|uct|respekt|skvel|uzasn'],
  ['styskani', '🕊️', 'Stýská se mi', ['cinie.o', 'maceska.f', 'rozmaryn'], 'styska|chybis|chybi_mi|daleko|dalk|bez_tebe|chybel'],
  ['myslim', '💭', 'Myslím na tebe', ['maceska.f', 'pomnenka.m'], 'myslim|mysl_na|na_tebe_mysl'],
  ['nezapomen', '🔵', 'Nezapomeň na mě', ['pomnenka.m', 'slamenka.r', 'rozmaryn'], 'zapome|vzpom|pamat'],
  ['vernost', '🤝', 'Zůstanu s tebou', ['brectan', 'fialka.m', 'zvonek.m'], 'vern|zustan|navzdy|vzdycky|porad_s|svatb|manzel|vyroc'],
  ['bud', '🍀', 'Buď se mnou', ['ctyrlistek', 'myrta'], 'bud_mo|bud_muj|bud_se_mnou|chod_se_mnou|vezmes|vezmi'],
  ['pratelstvi', '👫', 'Jsi můj člověk', ['barvinek.m', 'narcis.z'], 'prate|pritel|muj_clovek|kamarad|kamos|parta'],
  ['diky', '🙏', 'Děkuji', ['zvonek.b', 'narcis.z'], 'dekuj|dik|vdecn|podekov|diky'],
  ['promin', '💜', 'Promiň', ['hyacint.f', 'oliva', 'pivonka.r'], 'promin|omlouv|omluv|odpust|mrzi|lituj|litost|usmir|hadk'],
  ['uteseni', '🤍', 'Chci tě utěšit', ['mak.c', 'konvalinka.b', 'cemerice.b'], 'utes|soustras|drz_se|smut|boli|bolest|trap|ztrat|nemoc|uzdrav|strach|bojis'],
  ['nadeje', '🌱', 'Bude líp', ['snezenka.b', 'konvalinka.b'], 'nadej|bude_lip|lepsi|stest|verim|optim'],
  ['prani', '🎂', 'Všechno nejlepší', ['bazalka', 'psenice', 'pryskyrnik.o'], 'preji|prani|nejlepsi|narozen|svatek|svatku|hodne|bohat|zdrav'],
  ['uspech', '🏆', 'Gratuluji', ['vavrin', 'dub', 'kamelie.c'], 'gratul|uspech|zvladl|zvlad|zkousk|matur|promoc|vyhr|dokazal|hrdy|hrda|pysn'],
  ['odvaha', '🦁', 'Drž se, zvládneš to', ['dub', 'snezenka.b'], 'odvah|statecn|zvladnes|sil[auy]|bojuj|vydrz'],
  ['pravda', '🕯️', 'Myslím to upřímně', ['kopretina.b', 'chryzantema.b'], 'uprimn|pravd|nevinn|vazne|opravdu'],
  ['louceni', '🍂', 'Loučím se', ['hvezdnice.f', 'rozmaryn'], 'louc|sbohem|nashled|odchaz|odjizd|konec|rozchod'],
  ['smutek', '🌧️', 'Je mi smutno', ['mesicek.o', 'sasanka.f', 'karafiat.c'], 'smutno|smutn|sam[ao]?_|opusten|samot|zlomen'],
  ['odmitnuti', '✋', 'Ne, děkuji', ['karafiat.s', 'tulipan.z'], 'nechci|odmit|nemuzu|bohuzel|nemiluj'],
];
/* totéž pro anglickou verzi stránky */
const EN = { laska: 'love|adore|heart', vyznani: 'confess|tell you|message', zacatek: 'falling|crush|butterfl', krasa: 'beaut|pretty|gorgeous|lovely|eyes|smile|charm', obdiv: 'admir|respect|amaz|awesome', styskani: 'miss|far away|without you', myslim: 'thinking|think of', nezapomen: 'forget|remember|memor', vernost: 'faithful|forever|always|stay|wedding|marri|anniver', bud: 'be mine|be my|be with me|marry', pratelstvi: 'friend|buddy|mate', diky: 'thank|grateful|gratitude', promin: 'sorry|forgiv|apolog|regret', uteseni: 'condol|comfort|consol|loss|pain|sick|get well|afraid|fear', nadeje: 'hope|get better|luck', prani: 'birthday|wish|all the best|happy', uspech: 'congrat|success|exam|graduat|proud|well done', odvaha: 'brave|courage|hang in|strong|you can', pravda: 'honest|truth|sincere|mean it', louceni: 'goodbye|farewell|leaving|bye', smutek: 'sad|lonely|alone|broken', odmitnuti: 'no thank|refuse|cannot|can t' };
const RADA = Object.fromEntries(K.map(k => [k.id, k]));
/** 'ruze.c' → {druh, v: {id, n, veta, o, barvy, …}} nebo null */
function najdi(kl) { const [a, b = ''] = String(kl).split('.'), k = RADA[a]; if (!k) return null; const q = k.var.find(x => x[0] === b) || (b === '' && k.var.length === 1 ? k.var[0] : null); if (!q) return null; return { kl: k.id + (q[0] ? '.' + q[0] : ''), druh: k, tvar: k.tvar || k.id, v: { id: q[0], n: q[1], veta: q[2], o: q[3], barvy: q[4], ot: 1, ...(q[5] || {}) } }; }
const vse = () => K.flatMap(k => k.var.map(v => k.id + (v[0] ? '.' + v[0] : '')));
const API = { K, P, EN, najdi, vse }; if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.KVETODATA = API;
})();
