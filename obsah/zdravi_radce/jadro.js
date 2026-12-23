/* Zdravotní rádce – jádro bez DOM (test: _test/zdravi_radce_test.js).
   Orientační zařazení hodnot do pásem a plán preventivních prohlídek.
   Úrovně: ok, pozor, vysoke, akutni, nizke, info. */
(function (g) {
  'use strict';

  const cislo = v => {
    if (v === '' || v === null || v === undefined) return NaN;
    const x = Number(String(v).trim().replace(',', '.'));
    return Number.isFinite(x) ? x : NaN;
  };
  const je = Number.isFinite;

  const ROZSAH = { vek: [18, 110], sys: [60, 280], dia: [30, 180], ldl: [0.3, 15], hdl: [0.2, 5], tg: [0.2, 60], gly: [1, 50], hba1c: [15, 180],
    vyska: [120, 230], vaha: [30, 350], pas: [40, 220], egfr: [3, 200], acr: [0, 1000] };
  const RIZIKO = { nizke: 3, stredni: 2.6, vysoke: 1.8, velmi: 1.4 };

  function nacti(v) {
    v = v || {};
    const p = { pohlavi: v.pohlavi === 'z' ? 'z' : 'm', kde: v.kde === 'ordinace' ? 'ordinace' : 'doma',
      riziko: RIZIKO[v.riziko] ? v.riziko : '', cukrovka: !!v.cukrovka, faktory: !!v.faktory };
    const mimo = [];
    for (const k in ROZSAH) {
      const x = cislo(v[k]), prazdne = v[k] === undefined || v[k] === null || String(v[k]).trim() === '';
      if (je(x) && x >= ROZSAH[k][0] && x <= ROZSAH[k][1]) p[k] = x;
      else { p[k] = NaN; if (!prazdne) mimo.push(k); }
    }
    if (je(p.sys) && je(p.dia) && p.dia >= p.sys) { p.sys = p.dia = NaN; mimo.push('dia'); }
    return { p, mimo };
  }

  function tlak(s, d, kde) {
    if (!je(s) || !je(d)) return null;
    const m = kde === 'ordinace' ? [140, 90] : [135, 85];
    if (s >= 180 || d >= 110) return { uroven: 'akutni', stav: 'Velmi vysoký tlak', rada: 'Zůstaňte v klidu a za 15–30 minut změřte znovu. Trvá-li hodnota, zavolejte lékaři ještě dnes. Při bolesti na hrudi, dušnosti, poruše řeči, vidění nebo hybnosti volejte ihned 155.' };
    if (s >= m[0] || d >= m[1]) return { uroven: 'vysoke', stav: 'Pásmo hypertenze', rada: 'Jedno měření nestačí. Měřte týden ráno i večer a s průměrem se objednejte k lékaři.' };
    if (s < 90 || d < 60) return { uroven: 'nizke', stav: 'Nízký tlak', rada: 'Bez potíží obvykle nevadí. Máte-li závratě, omdléváte nebo berete léky na tlak, poraďte se s lékařem.' };
    if (s >= 120 || d >= 70) return { uroven: 'pozor', stav: 'Zvýšený tlak', rada: 'Ještě to není hypertenze. Pomůže méně soli, pohyb a zhubnutí. Máte-li cukrovku, nemocné ledviny nebo srdce, proberte hodnotu s lékařem. Při léčbě je naopak 120–129 / 70–79 obvyklý cíl.' };
    return { uroven: 'ok', stav: 'Nezvýšený tlak', rada: 'V pořádku. Do 40 let ho stačí změřit jednou za 3 roky, později každý rok.' };
  }

  function ldl(x, riziko) {
    if (!je(x)) return null;
    if (x >= 4.9) return { uroven: 'vysoke', stav: 'Velmi vysoký LDL', rada: 'Tak vysoká hodnota si zaslouží vyšetření u lékaře bez ohledu na věk. Může jít o dědičnou poruchu, která se týká i příbuzných.' };
    const cil = RIZIKO[riziko];
    if (cil) {
      return x < cil
        ? { uroven: 'ok', stav: 'LDL je v cíli', rada: 'Odpovídá zvolenému riziku. Berete-li léky, pokračujte v nich.' }
        : { uroven: x >= cil + 1 ? 'vysoke' : 'pozor', stav: 'LDL je nad cílem', rada: 'Pro zvolené riziko má být hodnota nižší. Upravte tuky v jídle a proberte s lékařem, zda jsou vhodné léky.' };
    }
    if (x < 1.4) return { uroven: 'ok', stav: 'Nízký LDL', rada: 'Vyhovuje i cíli pro velmi vysoké riziko.' };
    if (x < 3) return { uroven: 'info', stav: 'Záleží na riziku', rada: 'Zdravému člověku s nízkým rizikem vyhovuje. Po infarktu, s cukrovkou nebo nemocnými ledvinami má být nižší. Riziko spočítá SCORE2.' };
    return { uroven: 'pozor', stav: 'LDL je zvýšený', rada: 'Je nad cílem i pro nízké riziko. Upravte tuky v jídle, zjistěte své celkové riziko a výsledek proberte s lékařem.' };
  }

  function hdl(x, pohlavi) {
    if (!je(x)) return null;
    return x > (pohlavi === 'z' ? 1.2 : 1.0)
      ? { uroven: 'ok', stav: 'HDL v pořádku', rada: 'Vysoký HDL ale nevyváží vysoký LDL.' }
      : { uroven: 'pozor', stav: 'Nízký HDL', rada: 'Bývá při nadváze, kouření a malém pohybu. Ukazuje na vyšší riziko, samotné číslo se neléčí.' };
  }

  function tg(x) {
    if (!je(x)) return null;
    if (x >= 10) return { uroven: 'akutni', stav: 'Velmi vysoké triglyceridy', rada: 'Hrozí zánět slinivky. Vynechte alkohol a zavolejte lékaři co nejdřív. Při silné bolesti břicha volejte 155.' };
    if (x >= 1.7) return { uroven: x >= 5 ? 'vysoke' : 'pozor', stav: 'Zvýšené triglyceridy', rada: 'Nejvíc pomůže omezit alkohol a sladké a zhubnout. Nebyl-li odběr nalačno, může být hodnota přechodně vyšší.' };
    return { uroven: 'ok', stav: 'Triglyceridy v pořádku', rada: 'Není potřeba nic měnit.' };
  }

  function glykemie(x, dm) {
    if (!je(x)) return null;
    if (x < 3.9) return { uroven: x < 3 ? 'akutni' : 'nizke', stav: 'Nízký cukr', rada: 'Při třesu, pocení nebo slabosti si hned dejte rychlý cukr a za 15 minut změřte znovu. Berete-li inzulin nebo léky na cukrovku, řekněte to lékaři.' };
    if (x >= 15) return { uroven: 'akutni', stav: 'Velmi vysoký cukr', rada: 'Zavolejte lékaři ještě dnes. Při zvracení, zrychleném dýchání, ospalosti nebo zmatenosti volejte 155.' };
    if (dm) return { uroven: 'info', stav: 'Porovnejte se svým cílem', rada: 'S léčenou cukrovkou platí cíl domluvený s lékařem. Důležitější než jedno měření je dlouhodobý průměr HbA1c.' };
    if (x >= 7) return { uroven: 'vysoke', stav: 'Podezření na cukrovku', rada: 'Objednejte se k lékaři. Diagnózu musí potvrdit další odběr ze žíly.' };
    if (x >= 5.6) return { uroven: 'pozor', stav: 'Pásmo prediabetu', rada: 'Vývoj jde často zvrátit zhubnutím a pohybem. Lékař může doplnit zátěžový test.' };
    return { uroven: 'ok', stav: 'Cukr v pořádku', rada: 'Kontrola stačí při preventivní prohlídce jednou za 2 roky.' };
  }

  function hba1c(x, dm) {
    if (!je(x)) return null;
    if (dm) return x < 53
      ? { uroven: 'ok', stav: 'Pod obvyklým cílem 53', rada: 'Dobrá dlouhodobá kompenzace. Máte-li časté nízké cukry, řekněte to lékaři.' }
      : { uroven: x >= 75 ? 'vysoke' : 'pozor', stav: 'Nad obvyklým cílem 53', rada: 'Váš osobní cíl může být mírnější, například ve vyšším věku. Proberte úpravu léčby s lékařem.' };
    if (x >= 48) return { uroven: 'vysoke', stav: 'Podezření na cukrovku', rada: 'Objednejte se k lékaři. Diagnózu musí potvrdit další odběr ze žíly.' };
    if (x >= 39) return { uroven: 'pozor', stav: 'Pásmo prediabetu', rada: 'Vývoj jde často zvrátit zhubnutím a pohybem. Lékař může doplnit zátěžový test.' };
    return { uroven: 'ok', stav: 'HbA1c v normě', rada: 'Při chudokrevnosti nebo nemoci ledvin může být výsledek nepřesný.' };
  }

  function bmi(vaha, vyska) {
    if (!je(vaha) || !je(vyska)) return null;
    const h = vaha / Math.pow(vyska / 100, 2);
    const o = h < 18.5 ? { uroven: 'nizke', stav: 'Podváha', rada: 'Hubnete-li bez snahy, navštivte lékaře.' }
      : h < 25 ? { uroven: 'ok', stav: 'Zdravé rozmezí', rada: 'Udržujte si váhu a svaly.' }
      : h < 30 ? { uroven: 'pozor', stav: 'Nadváha', rada: 'Prvním cílem může být úbytek 5 % hmotnosti. Nejste-li svalnatý sportovec, zkontrolujte i pas.' }
      : { uroven: 'vysoke', stav: 'Obezita', rada: 'Řekněte si lékaři o pomoc: vedle režimu existují účinné léky i operace.' };
    o.hodnota = h;
    return o;
  }

  function pas(x, pohlavi, vyska) {
    if (!je(x)) return null;
    const m = pohlavi === 'z' ? [80, 88] : [94, 102];
    if (x >= m[1]) return { uroven: 'vysoke', stav: 'Výrazně zvýšené riziko', rada: 'Tuk v břiše zvyšuje riziko cukrovky a infarktu. Ubývá při hubnutí i pravidelném pohybu.' };
    if (x >= m[0] || (je(vyska) && x >= vyska / 2)) return { uroven: 'pozor', stav: 'Zvýšené riziko', rada: 'Cílem je pas menší než polovina výšky.' };
    return { uroven: 'ok', stav: 'Pas v pořádku', rada: 'Držte ho pod polovinou výšky.' };
  }

  function egfr(x) {
    if (!je(x)) return null;
    if (x < 15) return { uroven: 'akutni', stav: 'Velmi nízká funkce ledvin', rada: 'Nemáte-li už péči nefrologa, zavolejte lékaři ještě dnes.' };
    if (x < 60) return { uroven: x < 45 ? 'vysoke' : 'pozor', stav: 'Snížená funkce ledvin', rada: 'Odběr je třeba zopakovat a doplnit vyšetření moči (ACR). Trvá-li stav přes 3 měsíce, jde o chronickou nemoc ledvin.' };
    return { uroven: 'ok', stav: 'Funkce ledvin v pořádku', rada: 'Úplný obraz dá až spolu s vyšetřením moči (ACR).' };
  }

  function acr(x) {
    if (!je(x)) return null;
    if (x >= 3) return { uroven: x > 30 ? 'vysoke' : 'pozor', stav: 'Bílkovina v moči', rada: 'Opakujte odběr z první ranní moči. Hodnotu přechodně zvýší i horečka, infekce nebo větší námaha.' };
    return { uroven: 'ok', stav: 'Moč v pořádku', rada: 'Ledviny bílkovinu nepropouštějí.' };
  }

  /* Vrátí { polozky: [{ id, tema, uroven, stav, rada, hodnota? }], mimo: [klíče polí mimo rozsah] }. */
  function vyhodnot(v) {
    const { p, mimo } = nacti(v), vse = [
      ['tlak', 'tlak', tlak(p.sys, p.dia, p.kde)], ['ldl', 'cholesterol', ldl(p.ldl, p.riziko)], ['hdl', 'cholesterol', hdl(p.hdl, p.pohlavi)],
      ['tg', 'cholesterol', tg(p.tg)], ['gly', 'cukrovka', glykemie(p.gly, p.cukrovka)], ['hba1c', 'cukrovka', hba1c(p.hba1c, p.cukrovka)],
      ['bmi', 'obezita', bmi(p.vaha, p.vyska)], ['pas', 'obezita', pas(p.pas, p.pohlavi, p.vyska)], ['egfr', 'ledviny', egfr(p.egfr)], ['acr', 'ledviny', acr(p.acr)]
    ];
    return { polozky: vse.filter(x => x[2]).map(x => Object.assign({ id: x[0], tema: x[1] }, x[2])), mimo };
  }

  /* Preventivní vyšetření podle vyhlášky 70/2012 Sb. ve znění od 1. 1. 2026.
     stav: 'ted' = v tomto věku patří do prohlídky, 'pozdeji' = teprve přijde (od = věk). Už neplatná se nevrací. */
  function prohlidky(vek, pohlavi, faktory) {
    if (!je(vek) || vek < 18) return [];
    const s = [];
    const dej = (nazev, jak, od, doKdy, pozn) => {
      if (doKdy && vek > doKdy) return;
      s.push({ nazev, jak, pozn: pozn || '', od, stav: vek >= od ? 'ted' : 'pozdeji' });
    };
    dej('Prohlídka u praktického lékaře', 'jednou za 2 roky', 18, 0, 'Měří se tlak, probírá se rodinná zátěž, očkování a životní styl.');
    dej('Glykemie (cukr v krvi)', 'jednou za 2 roky', 18, 0);
    dej('Lipoprotein(a)', 'jednou při vstupní prohlídce', 18, 0, pohlavi === 'z' ? 'Po menopauze se odběr zopakuje.' : '');
    if (vek < 40) dej('Lipidogram (cholesterol) a krevní obraz', 've 25 a 30 letech, pak jednou za 4 roky', 25, 0, 'Od 40 let jednou za 2 roky.');
    else dej('Lipidogram (cholesterol) a krevní obraz', 'jednou za 2 roky', 40, 0);
    if (faktory) {
      if (vek < 40) dej('EKG', 've 30 letech, pak jednou za 4 roky', 30, 0, 'Od 40 let jednou za 2 roky.');
      else dej('EKG', 'jednou za 2 roky', 40, 0);
      dej('Jaterní testy', 'jednou za 2 roky', 45, 0, 'Jen při riziku chronického onemocnění jater.');
    } else dej('EKG', 've 40 letech, pak jednou za 4 roky', 40, 0);
    dej('Ledviny: kreatinin, eGFR a ACR z moči', 'jednou za 2 roky', 50, 0, 'S cukrovkou, vysokým tlakem nebo nemocí srdce bez ohledu na věk.');
    dej('NT-proBNP (záchyt srdečního selhání)', 'jednou za 2 roky', faktory ? 50 : 60, 0,
      faktory ? 'V 50 letech při dvou rizikových faktorech srdečního selhání, od 60 stačí jeden.' : 'Jen při rizikovém faktoru srdečního selhání.');
    dej('Oční vyšetření', 'jednou za 4 roky', 45, 61);
    dej('Screening rakoviny tlustého střeva', 'test stolice jednou za 2 roky, nebo kolonoskopie jednou za 10 let', 45, 74);
    if (pohlavi === 'z') {
      dej('Gynekologická prohlídka', 'jednou ročně', 18, 0, 'Včetně screeningu rakoviny děložního hrdla.');
      dej('Mamografie', 'jednou za 2 roky', 45, 0);
    }
    return s.sort((a, b) => (a.stav === b.stav ? 0 : a.stav === 'ted' ? -1 : 1) || (a.stav === 'pozdeji' ? a.od - b.od : 0));
  }

  const api = { ROZSAH, RIZIKO, cislo, tlak, ldl, hdl, tg, glykemie, hba1c, bmi, pas, egfr, acr, vyhodnot, prohlidky };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.ZdraviJadro = api;
})(typeof window !== 'undefined' ? window : globalThis);
