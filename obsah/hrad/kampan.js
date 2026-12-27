/* Kamenný pán – kampaň: pět úkolů, které postupně učí stavbu, zásobování, údržbu a obranu. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, C = H.Cesty, B = H.Stavby, L = H.Lide, S0 = W => W.S;
  const ma = (W, t) => S0(W).stavby.some(s => s.typ === t && C.stoji(s)), poc = (W, f) => S0(W).stavby.filter(f).length;
  const vojaku = W => S0(W).lide.filter(L.VOJAK).length, chranena = W => W.D.uroven[C.bunka(W.D.stred.x + 3.5, W.D.stred.z)] > 0 || W.D.nejUroven > 0;
  const hradby = W => Math.round(H.Svet.prumernyStav(W, C.jeHradba) * 100);

  function presun(W, den) {                                // začít v jiný den roku
    const S = W.S; S.tik = Math.round(den * DATA.DEN / DATA.DT); H.Hra.cas(S); S.obdobi = Math.floor((Math.floor(den) % DATA.ROK) / DATA.OBDOBI); S.rok = 1 + Math.floor(den / DATA.ROK); H.Svet.pocasi(W);
  }
  function hrozba(W, typ, den, pocet, vstup, soused) { W.S.hrozba = { typ, soused: soused || null, jmeno: soused ? DATA.SOUSEDE.find(q => q.id === soused).vojsko : DATA.VOJSKA[typ].nazev, duvod: '', den, vstup: vstup || 0, k: 1, znamo: 0, pocet }; }
  function lidi(W, n, voj) { const s = W.D.stred, S = W.S; let v = 0; while (S.lide.length < n) { const c = C.nejblizsiVolna(W, s.x + 3 + H.N.dalsi(S) * 5, s.z - 3 + H.N.dalsi(S) * 6); L.novy(W, c % DATA.N + 0.5, ((c / DATA.N) | 0) + 0.5, v < voj ? { vojak: v % 2 ? 'kopinik' : 'strelec', dov: { boj: 1.2 } } : null); v++; } L.ubytuj(W); L.rozdel(W); }
  const zasoby = (W, z) => { const tv = W.S.stavby.find(s => s.typ === 'tvrz'); for (const s of W.S.stavby) if (s !== tv && !DATA.BUDOVY[s.typ]) continue; else if (s !== tv) s.zasoby = {}; tv.zasoby = {}; for (const co in z) B.uloz(W, co, z[co], tv.x, tv.z); W.prepoctiZasoby(); };
  function dvur(W, typy, stav) { for (const t of typy) H.Vzory.postav(W, t, { uvnitr: true, ohrada: 9.5, max: 12, hotovo: true, stav }) || H.Vzory.postav(W, t, { max: 26, hotovo: true, stav }); }
  function okoli(W, typy, stav) { for (const t of typy) { if (DATA.BUDOVY[t].potrebuje) H.Vzory.uZdroje(W, t, { hotovo: true, stav }); else H.Vzory.postav(W, t, { venku: 13, max: 34, hotovo: true, stav }); } }

  const UKOLY = [
    { id: 'kuly', nazev: 'První kůly', uci: 'stavba a jídlo', mapa: 'rovina', seminko: 77, obtiznost: 'lehka',
      uvod: 'Dostali jste do správy dřevěnou tvrz u brodu, patnáct lidí a pár klád. V lesích se potulují lupiči. Do osmi dní musí stát palisáda.',
      priprav(W) { hrozba(W, 'lupici', 8.6, 6, 1); },
      cile: [{ t: 'Tvrz obehnaná hradbou s bránou', f: W => W.D.nejUroven > 0 && ma(W, 'brana') }, { t: 'Zásoba aspoň 120 jídla', f: W => (W.zas.jidlo || 0) >= 120 || W.S.kampan.jidlo, p: W => `${Math.round(W.zas.jidlo || 0)} / 120` }, { t: 'Odrazit první nájezd', f: W => (W.S.odrazeno || 0) >= 1 }],
      kroky: [
        { t: 'Začněte dřevem. V nabídce Stavět → Suroviny vyberte dřevorubecký tábor a postavte ho na kraj lesa.', f: W => poc(W, s => s.typ === 'drevorubna') > 0, zvyrazni: 'drevorubna' },
        { t: 'Teď hradba. Vyberte Stavět → Hradby → Palisáda a tažením po zemi obežeňte tvrz. Konce se samy přichytí.', f: W => poc(W, s => s.typ === 'zed' || s.typ === 'brana') >= 6, zvyrazni: 'zed' },
        { t: 'Lidé musí ven a zase dovnitř. Vyberte bránu a klikněte na díl hradby, kudy vede cesta.', f: W => poc(W, s => s.typ === 'brana') > 0, zvyrazni: 'brana' },
        { t: 'Zajistěte jídlo: lovecká chata u lesa nebo rybáři u řeky dávají jídlo hned, pole až na podzim.', f: W => poc(W, s => s.typ === 'lovci' || s.typ === 'rybari') > 0, zvyrazni: 'lovci' },
        { t: 'Aby se obránci dostali na hradbu, potřebuje schody. Klikněte na hotový díl palisády a přidejte je. Brána má vlastní.', f: W => poc(W, s => s.doplnky.schody || (s.projekt && s.projekt.cil && s.projekt.cil.co === 'schody')) > 0 },
        { t: 'Osejte pole, dokud je jaro. Práci lidí rozdělíte v panelu Lidé.', f: W => poc(W, s => s.typ === 'pole') > 0, zvyrazni: 'pole' },
        { t: 'Lupiči se blíží. V panelu Obrana najměte vojáky. Při poplachu se lidé schovají v tvrzi a část z nich popadne luky.', f: W => (W.S.odrazeno || 0) > 0 }] },
    { id: 'kamen', nazev: 'Kámen a malta', uci: 'suroviny a zdivo', mapa: 'kopec', seminko: 31, obtiznost: 'lehka',
      uvod: 'Palisáda hnije. Než přijde zima, kdy malta netuhne, má mít hrad kamennou hradbu. Je začátek druhého jara.',
      priprav(W) { presun(W, 20.1); H.Vzory.okruh(W, { r: 11, mat: 'drevo', vyska: 2, tl: 0.5, hotovo: true, stav: 0.6, schody: true }); dvur(W, ['domek', 'domek', 'sypka', 'studna', 'sklad'], 0.8); okoli(W, ['drevorubna', 'lovci', 'pole', 'pole'], 0.8); lidi(W, 28, 4); zasoby(W, { drevo: 220, kamen: 60, jidlo: 240, zelezo: 12, zbrane: 5, sipy: 160 }); W.S.penize = 160; hrozba(W, 'lupici', 27, 9, 1); },
      cile: [{ t: 'Dvanáct dílů kamenných hradeb', f: W => poc(W, s => C.jeLinie(s) && C.stoji(s) && s.mat !== 'drevo') >= 12, p: W => `${poc(W, s => C.jeLinie(s) && C.stoji(s) && s.mat !== 'drevo')} / 12` }, { t: 'Kamenná věž', f: W => poc(W, s => s.typ === 'vez' && s.mat !== 'drevo' && C.stoji(s)) > 0 }, { t: 'Stihnout to do konce druhé zimy (den 40)', f: W => W.S.den < 40, prubezny: true }], doDne: 40,
      kroky: [{ t: 'Kamenolom postavte k šedé skále. Lamači pak plní sklad kamenem.', f: W => ma(W, 'lom') }, { t: 'Vápenka pálí maltu z kamene a dřeva. Bez vápna zdivo neroste.', f: W => ma(W, 'vapenka') }, { t: 'Zdivo chce hodně práce. V panelu Lidé mějte aspoň pět stavitelů.', f: W => (W.S.plan.stavitel || 0) >= 5 }, { t: 'Klikněte na díl palisády a zvolte přestavbu do kamene. Během přestavby palisáda dál stojí. Celou stranu vyberete dvojklikem nebo tlačítkem v podrobnostech dílu.', f: W => poc(W, s => C.jeLinie(s) && s.mat !== 'drevo') > 0 }, { t: 'Kamenná věž u rohu hradby vidí podél zdi a odstraní mrtvé úhly. Zapněte si vrstvu Pokrytí střelbou.', f: W => poc(W, s => s.typ === 'vez') > 0 }, { t: 'Pokračujte, dokud nemrzne. V zimě se na zdivu nepracuje.', f: () => false }] },
    { id: 'zima', nazev: 'Dlouhá zima', uci: 'údržba a zásoby', mapa: 'ostrozna', seminko: 12, obtiznost: 'stredni',
      uvod: 'Předchozí správce hrad zanedbal: zdi se drolí a do sýpky zatéká. Začíná podzim. Dostaňte lidi živé do jara.',
      priprav(W) { presun(W, 10.1); H.Vzory.okruh(W, { r: 10.5, mat: 'lomovy', vyska: 3, tl: 0.8, hotovo: true, stav: 0.42, schody: true, veze: 'hranata', pocetVezi: 2 }); dvur(W, ['domek', 'domek', 'domek', 'sypka', 'studna', 'sklad', 'kuchyne'], 0.38); okoli(W, ['drevorubna', 'lovci', 'rybari', 'lom', 'vapenka', 'pole', 'pole', 'pole'], 0.5); for (const s of W.S.stavby) if (s.typ === 'pole') { s.osev = 1; s.pece = 0.7; s.faze = 'roste'; } lidi(W, 32, 6); zasoby(W, { drevo: 60, kamen: 40, vapno: 12, jidlo: 110, zelezo: 8, zbrane: 3, sipy: 140 }); W.S.penize = 110; W.S.opravy.rezim = 'nizka'; hrozba(W, 'lupici', 17.2, 11, 1); },
      cile: [{ t: 'Průměrný stav hradeb aspoň 75 %', f: W => hradby(W) >= 75, p: W => `${hradby(W)} %`, prubezny: true }, { t: 'Nikdo nezemře hladem', f: W => W.S.statistika.hladem === 0, prubezny: true }, { t: 'Přežít do jara (den 20)', f: W => W.S.den >= 20, p: W => `den ${Math.floor(W.S.den)}` }], vyhodnot: W => W.S.den >= 20,
      kroky: [{ t: 'Zapněte vrstvu Stav hradu: tlačítko v panelu Údržba nebo klávesa V. Červené stavby padnou jako první.', f: W => W.S.kampan.vrstva }, { t: 'V panelu Údržba zvyšte režim oprav aspoň na běžný a pohlídejte rezervu materiálu.', f: W => W.S.opravy.rezim !== 'nizka' }, { t: 'Sklizeň nepočká. Do zimy musí být obilí v opravené sýpce, jinak se zkazí.', f: W => W.S.obdobi === 3 }, { t: 'V zimě se topí dřevem a zdivo se neopravuje. Dřevěné stavby ano.', f: () => false }] },
    { id: 'soused', nazev: 'Soused u brány', uci: 'obrana hradeb', mapa: 'kopec', seminko: 58, obtiznost: 'stredni',
      nesmi: W => W.S.vykupnych ? 'Zaplatili jste výkupné. Úkol chtěl hrad ubránit.' : '',
      uvod: 'Pan z Vlkova sbírá vojsko. Za šest dní stane před vaší bránou s žebříky a beranidlem. Najděte slabé místo dřív než on.',
      priprav(W) { presun(W, 25.1); H.Vzory.okruh(W, { r: 11, mat: 'lomovy', vyska: 3, tl: 0.8, hotovo: true, stav: 0.8, schody: true }); const p = W.S.stavby.filter(s => s.typ === 'zed'); for (const s of p.slice(4, 8)) { s.mat = 'drevo'; s.vyska = 2; s.tl = 0.5; s.stav = 0.6; } C.prepocti(W); dvur(W, ['domek', 'domek', 'domek', 'sypka', 'studna', 'kasarna', 'kovarna', 'sklad'], 0.85); okoli(W, ['drevorubna', 'lovci', 'lom', 'vapenka', 'dul', 'pole', 'pole'], 0.8); lidi(W, 42, 9); zasoby(W, { drevo: 200, kamen: 150, vapno: 50, jidlo: 320, zelezo: 26, zbrane: 10, sipy: 260 }); W.S.penize = 220; hrozba(W, 'soused', 31, 34, 0, 'vlkov'); W.S.hrozba.duvod = 'Chce vaše území.'; },
      cile: [{ t: 'Ubránit hrad před vojskem z Vlkova', f: W => (W.S.odrazeno || 0) >= 1 && !W.S.vykupnych }, { t: 'Nepřítel se nedostane za hradbu', bonus: true, f: W => (W.S.odrazeno || 0) >= 1 && !W.S.rozbory.some(r => r.pruniky.some(p => p.druh !== 'kradez')) }],
      kroky: [{ t: 'Zapněte vrstvu Pokrytí střelbou: tlačítko v panelu Obrana nebo klávesa C. Místa bez barvy u paty hradby jsou mrtvé úhly.', f: W => W.S.kampan.vrstva }, { t: 'Čtyři díly na východě jsou jen dřevěné. Přestavte je, nebo před ně vykopejte příkop.', f: W => poc(W, s => C.jeLinie(s) && s.mat === 'drevo' && !(s.projekt && s.projekt.druh === 'prestavba')) === 0 || W.S.prikopy.length > 6 }, { t: 'V panelu Obrana najměte vojáky a zkontrolujte, kolik jich kde stojí.', f: W => vojaku(W) >= 14 }, { t: 'Beranidlo zničí výpad kopiníků nebo balista na věži. Úsekům hradeb můžete za boje dávat rozkazy.', f: W => (W.S.odrazeno || 0) > 0 }] },
    { id: 'kral', nazev: 'Králův hněv', uci: 'velké obléhání', mapa: 'ostrozna', seminko: 9, obtiznost: 'stredni',
      uvod: 'Odmítli jste královskou daň. Za osm dní přitáhne královské vojsko s katapulty a bude mít čas. Hrad na ostrožně je dobrý, ale jen pokud vydrží hladovění.',
      priprav(W) { presun(W, 60.1); H.Vzory.okruh(W, { r: 11, mat: 'lomovy', vyska: 4, tl: 1.1, hotovo: true, stav: 0.85, schody: true, cimburi: true, veze: 'hranata', pocetVezi: 4 }); dvur(W, ['domek', 'domek', 'domek', 'domek', 'sypka', 'studna', 'cisterna', 'kasarna', 'kovarna', 'zbrojnice', 'sklad', 'kuchyne'], 0.85); okoli(W, ['drevorubna', 'lovci', 'rybari', 'lom', 'vapenka', 'dul', 'dilna', 'domek', 'domek', 'domek', 'pole', 'pole', 'pole', 'pole'], 0.8); lidi(W, 62, 18); zasoby(W, { drevo: 260, kamen: 220, vapno: 60, jidlo: 420, zelezo: 34, zbrane: 14, sipy: 480 }); W.S.penize = 340; W.S.sousede.find(q => q.id === 'kral').vztah = -60; W.S.sousede.find(q => q.id === 'jasena').vztah = 32; hrozba(W, 'kral', 68, 64, 0, 'kral'); W.S.hrozba.duvod = 'Panovník trestá vaši neposlušnost.'; },
      cile: [{ t: 'Vydržet královské obléhání', f: W => (W.S.odrazeno || 0) >= 1 }, { t: 'Neplatit výkupné', bonus: true, f: W => (W.S.odrazeno || 0) >= 1 && !W.S.vykupnych }, { t: 'Nikdo nezemře hladem ani žízní', bonus: true, f: W => (W.S.odrazeno || 0) >= 1 && W.S.statistika.hladem === 0 }],
      kroky: [{ t: 'Spočítejte zásoby: jídlo, voda a šípy musí vydržet aspoň šest dní bez dodávek zvenku.', f: W => (W.zas.jidlo || 0) > 520 }, { t: 'Balista na věži ničí katapulty. Klikněte na věž a přidejte ji, tesařská dílna už stojí.', f: W => poc(W, s => s.doplnky.balista) > 0 }, { t: 'Dar paní z Jasené zvedne vztah nad 40. Pak vám za obléhání pošle jezdce.', f: W => W.S.sousede.find(q => q.id === 'jasena').vztah >= 40 }, { t: 'Průlom zatarasíte rozkazem v panelu Obrana. Podkop zastaví jen výpad.', f: W => (W.S.odrazeno || 0) > 0 }] }
  ];
  const ukol = id => UKOLY.find(u => u.id === id);

  function spust(id) {
    const u = ukol(id), W = H.Hra.nova({ mapa: u.mapa, seminko: u.seminko, obtiznost: u.obtiznost, nazev: u.nazev }), S = W.S; S.skript = true; S.bezUdalosti = true; S.kampan = { id, krok: 0, splneno: [], vysledek: null };
    u.priprav(W); C.prepocti(W); H.Hra.priznaky(W); L.ubytuj(W); if (id !== 'kuly') { S.autoPlan = true; H.Prikazy.rozumne(W); if (id === 'kamen') H.Prikazy.plan(W, 'stavitel', 4); else H.Prikazy.plan(W, 'stavitel', 1); } H.Svet.spokojenost(W); S.zpravy.length = 0; W.udalosti.length = 0; H.Boj.rozestav(W); S.voda = H.Svet.vodaStav(W).kap; for (const p of S.lide) if (p.post) { const s = W.D.podleId.get(p.post.id), st = C.stanoviste(W, s, p.post.k); p.x = st.x; p.z = st.z; p.y = st.y; p.top = s.id; }
    H.Zpravy.pridej(W, 'obdobi', u.uvod, {}); W.udalosti.length = 0; return W;   // úvod ukáže okno, bublina by ho opakovala
  }
  function krok(W) {
    const S = W.S, k = S.kampan, u = ukol(k.id); if (!u || k.vysledek) return; if ((W.zas.jidlo || 0) >= 120) k.jidlo = true;
    while (k.krok < u.kroky.length && u.kroky[k.krok].f(W)) k.krok++;
    k.splneno = u.cile.map(c => !!c.f(W)); const hl = u.cile.map((c, i) => c.bonus || k.splneno[i]);
    if (u.doDne && S.den >= u.doDne && !hl.every(Boolean)) { konec(W, 'prohra', 'Čas vypršel.'); return; }
    const ne = u.nesmi && !S.utok ? u.nesmi(W) : ''; if (ne) { konec(W, 'prohra', ne); return; }
    if (u.vyhodnot ? u.vyhodnot(W) : hl.every(Boolean)) { if (S.utok) return; if (hl.every(Boolean)) konec(W, 'vyhra', ''); else konec(W, 'prohra', ['Nesplněno', ...u.cile.filter((c, i) => !hl[i]).map(c => c.t)].join(' · ')); }
  }
  function konec(W, v, proc) { const k = W.S.kampan; k.vysledek = v; k.proc = proc; W.udalosti.push({ t: 'kampan', v }); }
  function volne(W) { const S = W.S; S.skript = false; S.bezUdalosti = false; S.kampan = null; S.posledniUtok = S.den; }   // pokračovat bez úkolů

  H.Kampan = { UKOLY, ukol, spust, krok, volne };
})(typeof window !== 'undefined' ? window : globalThis);
