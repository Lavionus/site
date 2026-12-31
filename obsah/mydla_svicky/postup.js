/* Mýdla a svíčky – bezpečnostní texty a kroky postupu. Bez DOM, jde `require` v node.
   Zásada: kroky se vydají jen pro recept, který kontrola nezablokovala (V.stop) – jinak vrací funkce null. */
(function () {
  'use strict';
  const J = typeof module !== 'undefined' ? require('./jadro.js') : window.MydlaJadro;

  /* ---------- první pomoc: bezpečnostní list PENTA (8. 4. 2026) + Toxikologické informační středisko ---------- */
  const TIS = '224 91 92 93';
  const POMOC = [
    { id: 'oko', i: '👁️', n: 'Louh v oku', k: ['Ihned vyplachujte proudem tekoucí vody 10–30 minut. Rozevřete víčka, třeba i násilím.', 'Vodu veďte od vnitřního koutku k vnějšímu, aby nezasáhla druhé oko. Kontaktní čočky vyjměte.', 'Nic neneutralizujte. Volejte 155 nebo 112. Lékař musí vidět i malé zasažení.'], z: 'P' },
    { id: 'kuze', i: '✋', n: 'Louh na kůži', k: ['Svlékněte potřísněný oděv, sundejte prstýnky, hodinky a náramky.', 'Oplachujte proudem vlažné vody 10–30 minut. Bez kartáče a bez mýdla.', 'Žádný ocet ani kyselina: neutralizace na kůži se nedělá. Nechte se ošetřit u lékaře.'], z: 'P' },
    { id: 'poziti', i: '👄', n: 'Napití louhu', k: ['Nevyvolávejte zvracení. Hned vypláchněte ústa vodou.', 'Dejte vypít 2–5 dl chladné vody, ale jen když postižený může a nic ho nebolí. Do pití ho nenuťte.', 'Žádné aktivní uhlí ani neutralizace. Hned volejte 155 nebo toxikologické středisko.'], z: 'P, T' },
    { id: 'dech', i: '🌬️', n: 'Nadýchaný prach', k: ['Vyveďte postiženého na čerstvý vzduch a nenechte ho chodit.', 'Pozor na potřísněný oděv.', 'Volejte lékaře, potíže se mohou objevit i později.'], z: 'P' },
    { id: 'popaleni', i: '🔥', n: 'Popálení voskem', k: ['Chlaďte tekoucí vodou co nejdéle, led nepoužívejte.', 'Přichycený vosk nestrhávejte násilím.', 'U větší popáleniny nebo u dítěte volejte 155.'], z: 'NZ' },
  ];
  const PRAVIDLA = [
    { i: '💧', n: 'Louh vždy do vody, nikdy naopak', p: 'Když vodu nalijete na louh, prudce se ohřeje a vystříkne. Hydroxid sypte po troškách do vody pokojové teploty a míchejte. V horké se začne vařit.', z: 'U, E, DW, CB' },
    { i: '🥽', n: 'Brýle, rukavice, dlouhé rukávy', p: 'Ochranné brýle musí těsnit i z boku. Rukavice volte odolné chemikáliím a mějte zakryté předloktí i nohy.', z: 'P' },
    { i: '🚪', n: 'Děti a zvířata ven z místnosti', p: 'Louh ani čerstvé mýdlo nenechávejte bez dozoru. Nádobu s roztokem popište. Nikdy ho nedávejte do lahve od pití.', z: '' },
    { i: '🪟', n: 'Větrejte a nenaklánějte se nad nádobu', p: 'Při rozpouštění stoupá dráždivá mlha. Pracujte u otevřeného okna nebo pod digestoří.', z: 'P' },
    { i: '🥣', n: 'Jen nerez nebo plast PP a HDPE', p: 'Hliník, zinek a cín louh rozpouští a přitom vzniká hořlavý vodík. Nádobí už nepoužívejte na jídlo.', z: 'PL, E' },
    { i: '🚰', n: 'Předem vědět, kde teče voda', p: 'Dřez mějte volný. Rozsypaný louh smeťte na sucho, zbytek setřete velkým množstvím vody.', z: 'P' },
  ];
  const SVICKY = [
    { i: '👀', n: 'Vosk ani plamen nikdy bez dozoru', p: 'Neodcházejte ani na chvíli. Kdykoli odejdete z místnosti, svíčku zhasněte.', z: 'HZ' },
    { i: '♨️', n: 'Tavte ve vodní lázni', p: 'Přímo na plotně se vosk přehřeje až k bodu vzplanutí. Když se z něj kouří, hned ho odstavte.', z: 'MS' },
    { i: '🚫', n: 'Hořící vosk nikdy nehaste vodou', p: 'Voda se pod voskem změní v páru a rozstříkne ho. Vypněte sporák, plameny přikryjte poklicí a nechte vychladnout. Když to nejde, odejděte a volejte 150.', z: 'HB' },
    { i: '📏', n: '30 cm od všeho, co hoří', p: 'Svíčku postavte na pevnou nehořlavou podložku, stranou od záclon, papíru a průvanu a z dosahu dětí i zvířat.', z: 'HZ, N' },
    { i: '✂️', n: 'Knot před každým zapálením zkraťte na 6 mm', p: 'Dlouhý knot čadí a má vysoký plamen. Svíčky dávejte aspoň 8 cm od sebe.', z: 'N' },
    { i: '🛑', n: 'Přestaňte, když zbývá 1,5 cm vosku', p: 'Dno nádoby se jinak přehřeje a může prasknout. Hořící svíčku nepřenášejte.', z: 'N' },
  ];
  const VUNE = [
    { i: '🧾', n: 'Mez hledejte v certifikátu IFRA', p: 'Mýdlo je kategorie 9, svíčka 12. Procenta v certifikátu platí z hotového výrobku. U silic bez certifikátu nejde dávku ověřit.', z: 'I' },
    { i: '🤧', n: 'Vůně a silice můžou vyvolat alergii', p: 'I přírodní. Když kůže svědí nebo zčervená, mýdlo nepoužívejte. Obdarovaným řekněte, co v něm je.', z: 'A' },
    { i: '🤰', n: 'Těhotné, kojící a malé děti raději bez vůně', p: 'Je to opatrnost, ne úřední mez. O silicích se poraďte s lékařem nebo lékárníkem.', z: '' },
    { i: '☀️', n: 'Bergamot a lisované citrusy jen do mýdla', p: 'Na neopláchnuté kůži můžou na slunci způsobit popálení. Pro mýdlo, které se smývá, IFRA kvůli tomu mez nemá. Stejnou dávku nepřenášejte do krému ani oleje na tělo.', z: 'I' },
  ];
  const PRED_MYDLO = ['Mám těsné ochranné brýle, rukavice a dlouhé rukávy.', 'Děti a zvířata jsou mimo místnost.', 'Větrám a dřez s tekoucí vodou je volný.', 'Nádoby jsou z nerezu nebo plastu PP či HDPE, nic není z hliníku.', 'Vím, že louh se sype do vody, ne voda na louh.'];
  const PRED_ROZTOK = ['Mám těsné ochranné brýle, rukavice a dlouhé rukávy.', 'Děti a zvířata jsou mimo místnost.', 'Větrám a dřez s tekoucí vodou je volný.', 'Mám pevnou nádobu z plastu HDPE nebo PP se šroubovacím uzávěrem. Není od pití ani jídla.', 'Mám připravený štítek a místo pod zámkem, kde bude aspoň 18 °C.'];
  const PRED_SVICKA = ['Tavím ve vodní lázni nebo v tavicím hrnci a mám teploměr.', 'Po ruce je poklice, která hrnec celý zakryje.', 'Kolem plotny není papír, utěrka ani nic jiného, co by chytlo.', 'Od hřejícího se vosku se nevzdálím.'];

  const g = (x, R) => J.fmt(x, R.vaha < 0.1 ? 2 : R.vaha < 1 ? 1 : 0) + ' g';
  /** Položky k odvážení [název, gramy, druh]; pro zablokovaný recept null. */
  function navazka(V) {
    if (V.stop) return null;
    if (V.zvlast) return V.casti.flatMap((c, i) => [...navazka(c.V).map((x) => Object.assign(x, { d: i + 1 })), ...barvivo(c, i)]);
    const r = V.tuky.map((t) => ({ n: t.u.n, g: t.g, k: 'tuk' })), z = V.roztok, voda = z ? z.navic : V.voda;
    if (voda > 0) r.push({ n: 'Voda (pokojové teploty, nejlépe destilovaná)', g: voda, k: 'voda' });
    if (z && z.na > 0) r.push({ n: 'Zásobní roztok NaOH', c: V.R.zasoba.na, g: z.na, k: 'louh' });
    if (z && z.k > 0) r.push({ n: 'Zásobní roztok KOH', c: V.R.zasoba.k, g: z.k, k: 'louh' });
    if (!z && V.na > 0) r.push({ n: 'Hydroxid sodný (NaOH)', c: V.R.cistNa, g: V.na, k: 'louh' });
    if (!z && V.k > 0) r.push({ n: 'Hydroxid draselný (KOH)', c: V.R.cistK, g: V.k, k: 'louh' });
    if (V.kys > 0) r.push({ n: V.R.kys.typ === 'mono' ? 'Kyselina citronová (monohydrát)' : 'Kyselina citronová (bezvodá)', g: V.kys, k: 'prisada' });
    if (V.casti) for (const c of V.casti) { if (c.vune > 0) r.push({ n: V.R.vune.nazev || 'Vůně', g: c.vune, k: 'vune', d: c.i + 1 }); r.push(...barvivo(c, c.i)); }
    else if (V.vune > 0) r.push({ n: V.R.vune.nazev || 'Vůně', g: V.vune, k: 'vune' });
    for (const p of V.prisady) r.push({ n: p.n || 'Přísada', g: p.g, k: 'prisada' });
    return r;
  }
  const barvivo = (c, i) => (c.pig > 0 ? [{ n: c.pigN || 'Barvivo', g: c.pig, k: 'barva', d: i + 1 }] : []);
  /** Položky navážky mají { n název, g gramy, k druh, c čistota nebo síla v %, d číslo dílu }.
      Kroky: { t nadpis, p text, min časovač v minutách, u: 'pozor' u rizikových kroků, vaz: položky k odvážení } */
  function mydloKroky(V) {
    if (V.stop) return null;
    const R = V.R, nav = navazka(V), jen = (k) => nav.filter((x) => k.includes(x.k)), hp = R.postup === 'HP', kal = R.louh === 'k', s = [];
    const zl = V.zvlast, z = V.roztok, voda = jen(['voda']);
    if (zl) s.push({ t: 'Odvažte tuky, každý díl do vlastní nádoby', p: 'Nádoby hned popište číslem dílu. Každou položku odškrtněte hned po odvážení.', vaz: jen(['tuk']) });
    else s.push({ t: 'Odvažte tuky', p: 'Do hrnce dejte nejdřív tuhé tuky, kapalné zvlášť. Každou položku odškrtněte hned po odvážení.', vaz: jen(['tuk']) });
    if (voda.length) s.push({ t: zl ? 'Odvažte vodu pro každý díl zvlášť' : 'Odvažte vodu do nádoby na louh', p: zl ? 'Každý díl má vlastní nádobu na louh, popsanou stejným číslem. Voda má mít pokojovou teplotu.' : 'Voda má mít pokojovou teplotu. V teplé se louh prudce zahřeje a vystříkne.', vaz: voda });
    if (V.kys > 0) s.push({ t: 'Kyselinu citronovou rozpusťte ve vodě', p: 'Nejdřív kyselinu do vody, úplně rozmíchat a teprve potom louh. Suchá kyselina se suchým louhem prudce reaguje.', vaz: nav.filter((x) => x.n.startsWith('Kyselina citronová')) });
    if (z) {
      s.push({ t: 'Nasaďte si brýle a rukavice a odvažte zásobní roztok', p: `Zavřenou zásobu nejdřív krouživě promíchejte. Na dně nesmějí být krystaly: kdyby byly, celou ji ohřejte v teplé lázni, až se rozpustí. Važte v gramech na váze, odměrka by dala skoro o polovinu víc.${zl ? ' Kontrolujte číslo dílu.' : ''}`, u: 'pozor', vaz: jen(['louh']) });
      if (voda.length) s.push({ t: 'Roztok vlijte tenkým proudem do vody', p: 'Nikdy naopak. Lijte pomalu a stále míchejte, směs se znovu zahřeje.', u: 'pozor' });
    } else {
    s.push({ t: 'Nasaďte si brýle a rukavice a odvažte hydroxid', p: 'Važte ho do suché misky až těsně před použitím, na vzduchu vlhne. Obal hned zavřete.', u: 'pozor', vaz: jen(['louh']) });
    s.push({ t: 'Hydroxid sypte po troškách do vody', p: R.cukr ? 'Nikdy naopak. Tekutina s cukrem nebo mlékem má být zmrzlá na kaši. Přidávejte po lžičkách a míchejte, dokud vše neroztaje.' : 'Nikdy naopak. Míchejte nerezovou nebo plastovou lžící, dokud není roztok čirý. Prudce se zahřeje a kouří se z něj, nenaklánějte se nad něj.', u: 'pozor' });
    }
    if (!z || voda.length) s.push({ t: 'Nechte roztok vychladnout asi na 35–45 °C', p: 'Postavte ho na bezpečné místo, třeba do dřezu se studenou vodou. Nádobu popište „LOUH“. Teplotu ověřte teploměrem.', min: 40, u: 'pozor' });
    s.push({ t: 'Roztavte tuhé tuky a přidejte kapalné', p: 'Stačí mírný ohřev. Směs tuků má mít podobnou teplotu jako roztok, tedy asi 35–45 °C.' });
    if (zl) { vlastniDily(); dokonceni(); return s; }
    s.push({ t: 'Roztok louhu vlijte tenkým proudem do tuků', p: 'Lijte přes stěrku, ať nestříká. Mixér zapínejte až ponořený a střídejte ho s mícháním.', u: 'pozor' });
    s.push({ t: hp || kal ? 'Mixujte do zhoustnutí' : 'Mixujte, dokud směs nedrží stopu', p: 'Kapka z mixéru nechá na hladině viditelnou stopu jako řídký pudink. S olivovým olejem to trvá déle než s kokosem.' });
    const prid = nav.filter((x) => x.k === 'vune' || (x.k === 'prisada' && !x.n.startsWith('Kyselina citronová')));
    const casti = V.casti && !kal ? V.casti : null;
    if (casti) prid.splice(0, prid.length, ...prid.filter((x) => !x.d));
    if (!hp && !kal && prid.length) s.push({ t: 'Vmíchejte vůni a přísady', p: 'Míchejte ručně. Některé vůně směs rychle zahustí, formu mějte připravenou.', vaz: prid });
    if (hp || kal) {
      s.push({ t: kal ? 'Pastu vařte ve vodní lázni' : 'Směs vařte ve vodní lázni', p: 'Udržujte ji mírně teplou a každých 15 minut promíchejte. Kyne, proto neodcházejte. Hotová je průsvitná a bez olejových ok.', min: kal ? 180 : 60, u: 'pozor' });
      s.push({ t: 'Zkontrolujte, že nezbyl louh', p: 'Trochu mýdla rozpusťte v destilované vodě a změřte pH proužkem. Mýdlo je vždy zásadité, obvykle pH 9–10. Hodnota kolem 12 a víc znamená zbylý louh: vařte dál a zkoušku opakujte.' });
      if (prid.length) s.push({ t: 'Vmíchejte vůni a přísady', p: 'Počkejte, až směs zchladne pod 60 °C, jinak vůně vyprchá.', vaz: prid });
    }
    if (casti) deleni();
    if (kal) {
      s.push({ t: 'Pastu zřeďte horkou vodou', p: `Na mýdlo s ${J.fmt(R.reden)} % sušiny přidejte asi ${g(V.redenG, Object.assign({}, R, { vaha: 1 }))} destilované vody. Nechte ji přes noc rozpustit. Hustotu dolaďte přidáním další vody.` });
      s.push({ t: 'Nechte tekuté mýdlo odstát', p: `Asi ${V.zraniTydnu} týdny. Nečistoty klesnou ke dnu a mýdlo se vyčeří.` });
    } else dokonceni();
    return s;
    /** Jedna směs rozdělená až po stopě: louh je v ní už rovnoměrně, dělí se jen barva a vůně. */
    function deleni() {
      s.push({ t: `Rozdělte směs do ${casti.length} nádob`, p: 'Dělte ji podle váhy, dokud teče. Poslednímu dílu zůstane zbytek.', vaz: casti.map((c) => ({ n: c.n || 'Směs', g: c.smesG, k: 'smes', d: c.i + 1 })) });
      const b = casti.flatMap((c) => [...barvivo(c, c.i), ...(c.vune > 0 ? [{ n: R.vune.nazev || 'Vůně', g: c.vune, k: 'vune', d: c.i + 1 }] : [])]);
      if (b.length) s.push({ t: 'Každý díl obarvěte a ovoňte', p: `Barvivo předem rozmíchejte v lžičce oleje z receptu. Vůni přidejte až nakonec, směs může rychle zhoustnout.${hp ? ' Počkejte, až směs zchladne pod 60 °C.' : ''}`, vaz: b });
    }
    /** Díly s vlastním louhem: každý se smíchá a nalije samostatně, záměna nádob s louhem by byla nebezpečná. */
    function vlastniDily() {
      V.casti.forEach((c, i) => {
        s.push({ t: `Díl ${i + 1}: louh vlijte do tuků a mixujte`, p: 'Zkontrolujte, že na obou nádobách je stejné číslo dílu. Louh z jiného dílu by v mýdle mohl zbýt volný. Lijte tenkým proudem, mixujte do stopy a nakonec vmíchejte barvu a vůni.', u: 'pozor', vaz: nav.filter((x) => x.d === i + 1 && (['vune', 'barva'].includes(x.k) || (x.k === 'prisada' && !x.n.startsWith('Kyselina citronová')))) });
        if (i < V.casti.length - 1) s.push({ t: `Díl ${i + 1}: nalijte ho do formy a počkejte`, p: 'Další vrstvu lijte, až tahle zhoustne tak, že na ní lžíce nechá jen mělký otisk. Lijte ji přes lžíci těsně nad povrchem.' });
      });
    }
    function dokonceni() {
      if (V.casti && !zl) s.push({ t: R.faze.vzor === 'mramor' ? 'Nalijte díly na střídačku' : 'Nalijte díly po vrstvách', p: `Směsi je asi ${J.fmt(V.testoMl, 0)} ml. ${R.faze.vzor === 'mramor' ? 'Lijte střídavě tenké proudy různých dílů. Nakonec směs jednou nebo dvakrát protáhněte špejlí, víc tahů barvy zašedí.' : 'Začněte dílem 1 a povrch srovnejte. Další lijte přes lžíci těsně nad povrchem, ať spodní vrstvu neprorazí.'}` });
      else s.push({ t: 'Nalijte směs do formy', p: `Směsi je asi ${J.fmt(V.testoMl, 0)} ml. Formu poklepejte o stůl, ať uniknou bubliny.${R.cukr ? ' Nezabalujte ji, mýdlo se hřeje samo.' : ' Přikryjte ji a nechte stát v teple.'}` });
      s.push({ t: 'Nechte ztuhnout', p: 'Nejméně 24 hodin. Měkké mýdlo klidně nechte 2 až 3 dny. Až do vyzrání na něj sahejte v rukavicích.', min: 1440 });
      s.push({ t: V.kraji ? `Vyjměte z formy a nakrájejte asi na ${V.kusu} kusů` : 'Vyjměte kusy z formiček', p: 'Čerstvé mýdlo ještě leptá, rukavice si nechte. Když se láme, je moc tvrdé, když se maže, počkejte den.', u: 'pozor' });
      s.push({ t: V.zraniTydnu >= 26 ? 'Nechte zrát asi půl roku' : `Nechte zrát ${V.zraniTydnu === 6 ? '4 až 6 týdnů' : 'aspoň 2 týdny'}`, p: 'Kusy stavte na výšku s mezerami, ve stínu a na vzduchu. Občas je otočte. Várku si zapište do deníku, hlídá termín za vás.' });
      s.push({ t: 'Před prvním použitím mýdlo zkontrolujte', p: 'Hledejte bílá zrna, kapky tekutiny nebo ostrý zápach. Zkuste pH pěny proužkem: obvykle je 9–10. Mýdlo s hodnotou kolem 12 a víc nebo s kapsami louhu nepoužívejte.' });
    }
  }
  /** Zásobní roztok louhu; pro zablokovaný výpočet null. */
  function roztokNavazka(V) {
    if (V.stop) return null; const na = V.R.louh === 'na';
    return [{ n: 'Voda (pokojové teploty, nejlépe destilovaná)', g: V.voda, k: 'voda' }, { n: na ? 'Hydroxid sodný (NaOH)' : 'Hydroxid draselný (KOH)', c: V.R.cist, g: V.h, k: 'louh' }];
  }
  function roztokKroky(V) {
    if (V.stop) return null; const v = roztokNavazka(V), na = V.R.louh === 'na';
    return [
      { t: 'Odvažte vodu do nádoby', p: 'Voda má mít pokojovou teplotu, nikdy ne teplou. Použijte jen vodu, žádný ocet ani mléko.', vaz: [v[0]] },
      { t: 'Odvažte hydroxid do suché misky', p: 'Brýle a rukavice už máte na sobě. Obal hned zavřete, hydroxid na vzduchu vlhne.', u: 'pozor', vaz: [v[1]] },
      { t: 'Hydroxid sypte po lžičkách do vody', p: 'Nikdy naopak. Stále míchejte, aby se na dně neusadil. Nádobu mějte ve studené lázni a mezi dávkami počkejte, až přestane sálat. Kdyby se roztok začal vařit nebo prskat, přestaňte a ustupte.', u: 'pozor' },
      { t: 'Nechte roztok vychladnout', p: 'Jen volně přikrytý. V těsně zavřené horké nádobě vzniká tlak.', min: 120, u: 'pozor' },
      { t: 'Zvažte hotový roztok', p: `Bez nádoby má vážit asi ${g(V.g, V.R)}. Vodu do něj nedolévejte. Když váží méně než ${g(V.gMin, V.R)}, moc se odpařil a je silnější. Sílu na štítek pak spočítejte: ${J.fmt(V.h * V.R.cist, 0)} děleno váhou roztoku v gramech jsou procenta.` },
      { t: 'Přelijte ho, zavřete a popište', p: `Na štítek napište: ${na ? 'HYDROXID SODNÝ (NaOH)' : 'HYDROXID DRASELNÝ (KOH)'}, ${J.fmt(V.R.konc)} %, ŽÍRAVINA, datum. ${na && V.R.konc >= 33 ? 'Skladujte pod zámkem při 18 °C a víc.' : 'Skladujte pod zámkem.'}`, u: 'pozor' },
    ];
  }
  function svickaKroky(V) {
    if (V.stop) return null;
    const S = V.S, W = V.W, s = [], G = (x) => J.fmt(x, 0) + ' g', vaz = [{ n: W.n, g: V.vosk, k: 'vosk' }];
    if (V.stearin > 0) vaz.push({ n: 'Stearin', g: V.stearin, k: 'vosk' });
    s.push({ t: S.typ === 'nadoba' ? 'Připravte nádoby a knoty' : 'Připravte formu a knoty', p: (S.typ === 'nadoba' ? 'Nádoby umyjte a dokonale vysušte. Knot s plíškem přilepte doprostřed a nahoře ho vystřeďte špejlí.' : 'Knot protáhněte dnem formy, utěsněte ho tmelem a nahoře napněte přes špejli.') + (V.knotDelka ? ` Na kus počítejte asi ${V.knotDelka} mm knotu.` : '') });
    const L = V.vrstvy || null, vv = (c) => [{ n: W.n, g: c.vosk, k: 'vosk', d: c.i + 1 }, ...(c.stearin > 0 ? [{ n: 'Stearin', g: c.stearin, k: 'vosk', d: c.i + 1 }] : [])];
    s.push({ t: L ? 'Odvažte vosk pro každou vrstvu zvlášť' : 'Odvažte vosk', p: `Celkem na ${S.ks} ks i s rezervou ${J.fmt(S.ztraty)} %.`, vaz: L ? L.flatMap(vv) : vaz });
    s.push({ t: 'Vosk roztavte ve vodní lázni', p: `Hřejte ho nejvýš na ${S.tOhrev} °C a pořád měřte teplotu. Vosk taje kolem ${W.tani} °C, vzplanout může kolem ${W.vzpl} °C.`, u: 'pozor' });
    if (L) {
      const poradi = S.typ === 'nadoba' ? L : [...L].reverse();
      poradi.forEach((c, q) => { const po = q < poradi.length - 1;
        s.push({ t: `Vrstva ${c.i + 1}: obarvěte, ovoňte a nalijte asi při ${W.tLiti} °C`, p: `${!q && S.typ !== 'nadoba' ? 'Forma stojí obráceně, proto začínáte vrstvou, která bude nahoře. ' : ''}${c.vune > 0 ? `Vůni vmíchejte mimo plotnu asi při ${W.tVune} °C, je hořlavá. ` : ''}${po ? 'Pak počkejte 45 až 60 minut. Povrch má být pevný, ale ještě teplý. Na vychladlém by další vrstva nedržela, do měkkého by protekla.' : 'Lijte pomalu, ať se vrstvy nepromíchají.'}`, u: c.vune > 0 ? 'pozor' : '', min: po ? 45 : 0,
          vaz: [...(c.barvivo > 0 ? [{ n: 'Barvivo do svíček', g: c.barvivo, k: 'prisada', d: c.i + 1 }] : []), ...(c.vune > 0 ? [{ n: S.vune.nazev || 'Vůně do svíček', g: c.vune, k: 'vune', d: c.i + 1 }] : [])] }); });
    } else {
    if (V.barvivo > 0) s.push({ t: 'Přidejte barvivo', p: 'Barvivo musí být určené do svíček. Pastelky a potravinářské barvy ucpou knot.', vaz: [{ n: 'Barvivo do svíček', g: V.barvivo, k: 'prisada' }] });
    if (V.vune > 0) s.push({ t: `Odstavte z plotny a vmíchejte vůni asi při ${W.tVune} °C`, p: 'Míchejte pomalu asi 2 minuty. Vůně je hořlavá, nelijte ji nad plamenem ani plotnou.', u: 'pozor', vaz: [{ n: S.vune.nazev || 'Vůně do svíček', g: V.vune, k: 'vune' }] });
    s.push({ t: `Nalévejte asi při ${W.tLiti} °C`, p: `Do jednoho kusu přijde asi ${G(V.hmotKus)}. Lijte pomalu. Teplota je orientační, přednost má list výrobce vosku.` });
    }
    s.push({ t: 'Nechte v klidu vychladnout', p: `Mimo průvan a mimo lednici. Vosk se při chladnutí smršťuje (${W.smrst}). Propad kolem knotu dolijte zbytkem vosku.`, min: 240 });
    s.push({ t: S.typ === 'nadoba' ? 'Knot zkraťte na 6 mm' : 'Vyjměte z formy a knot zkraťte na 6 mm', p: 'Vonné svíčky nechte ještě pár dní odležet, sójové obvykle 1 až 2 týdny.' });
    s.push({ t: 'Zkuste jednu svíčku spálit pod dohledem', p: 'Postavte ji na plech. Po 2 až 4 hodinách má být roztavená celá hladina. Zůstává-li okraj tuhý, chce to silnější knot, čadí-li nebo má vysoký plamen, slabší.', u: 'pozor' });
    return s;
  }
  const API = { PRED_ROZTOK, roztokNavazka, roztokKroky, TIS, POMOC, PRAVIDLA, SVICKY, VUNE, PRED_MYDLO, PRED_SVICKA, navazka, mydloKroky, svickaKroky };
  if (typeof module !== 'undefined') module.exports = API; else window.MydlaPostup = API;
})();
