/* ============================================================
   Erbovní dílna – blason_slovnik.js (bez DOM)
   (přípona _slovnik: česká slova jsou výstup, nástroje překladu je přeskakují; hlášky
   rozboru jsou proto v jadro.js ve VETY_ROZBORU)
   blason(erb)  → český heraldický popis (strany z pohledu štítonoše)
   rozbor(text) → { erb, chyby: [{slovo, od, co}], pozn: […] }
   Názvosloví podle Heraldické terminologické konvence a příruček uvedených
   v nápovědě stránky: dělený = vodorovně, polcený = svisle, kosmo = zprava
   shora doleva dolů, pořadí štít → přilba → přikryvadla → klenot → heslo.
   ============================================================ */
(function (kam) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const J = kam.ERBY || require('./jadro.js'), OZ = kam.ERBY_OZDOBY || require('./ozdoby.js');
  const FIG = J.FIG, VL = kam.ERBY_VLASTNI || require('./vlastni.js');

  /* ================= skloňování ================= */
  const KMEN = { zlata: 'zlat', stribrna: 'stříbrn', cervena: 'červen', modra: 'modr', zelena: 'zelen', cerna: 'čern', purpurova: 'purpurov', hermelin: 'hermelínov', popelcina: 'popelčinov' };
  const PRISL = { zlata: 'zlatě', stribrna: 'stříbrně', cervena: 'červeně', modra: 'modře', zelena: 'zeleně', cerna: 'černě', purpurova: 'purpurově', hermelin: 'hermelínově', popelcina: 'popelčinově' };
  /** Tvrdé přídavné jméno: kmen, pád (1 | 2 | 6 | 7), rod (mz mn f n), množné číslo. */
  function adj(k, pad, rod, mn) {
    if (mn) return k + (pad === 1 ? (rod === 'mz' ? 'í' : rod === 'n' ? 'á' : 'é') : pad === 7 ? 'ými' : 'ých').replace(/^í$/, () => 'í');
    return k + (pad === 1 ? (rod === 'f' ? 'á' : rod === 'n' ? 'é' : 'ý') : pad === 6 ? (rod === 'f' ? 'é' : 'ém') : pad === 7 ? (rod === 'f' ? 'ou' : 'ým') : (rod === 'f' ? 'é' : 'ého'));
  }
  const mekce = (k, pad, rod, mn) => mn && pad === 1 && rod === 'mz' && k.endsWith('r') ? k.slice(0, -1) + 'ří' : adj(k, pad, rod, mn);
  const T = (t, pad, rod, mn) => mekce(KMEN[t], pad, rod, mn);
  const jeden = (pad, rod, mn) => mn ? (pad === 1 ? 'í' : pad === 7 ? 'ími' : 'ích') : pad === 1 ? 'í' : pad === 7 || pad === 6 ? (rod === 'f' ? 'í' : 'ím') : rod === 'f' ? 'í' : 'ího';   // měkké vzor jarní
  const dvoj = (seznam) => seznam.slice(0, -1).map(t => KMEN[t] + 'o').join('-') + '-' + PRISL[seznam[seznam.length - 1]];
  const CISLA1 = ['', '', 'dva', 'tři', 'čtyři', 'pět', 'šest', 'sedm', 'osm', 'devět', 'deset', 'jedenáct', 'dvanáct'], CISLA7 = ['', '', 'dvěma', 'třemi', 'čtyřmi', 'pěti', 'šesti', 'sedmi', 'osmi', 'devíti', 'deseti', 'jedenácti', 'dvanácti'];
  const DRUH1 = ['', '', 'dvoje', 'troje', 'čtvery', 'patery', 'šestery'], DRUH7 = ['', '', 'dvojími', 'trojími', 'čtverými', 'paterými', 'šesterými'];
  const cislo = (n, pad, rod, mnoz) => n < 2 ? '' : mnoz ? (pad === 7 ? DRUH7 : DRUH1)[n] : pad === 7 ? CISLA7[n] : n === 2 && (rod === 'f' || rod === 'n') ? 'dvě' : CISLA1[n];
  const KRAT = ['', '', 'dvakrát', 'třikrát', 'čtyřikrát', 'pětkrát', 'šestkrát', 'sedmkrát', 'osmkrát', 'devětkrát'];
  const se = s => (/^(z|s|š|ž|tř|čt|dv[ěo])/.test(s) ? 'se ' : 's ') + s, ve = s => (/^(stř|zl|čtv|tř|dru|v|zv|sní)/i.test(s) ? 've ' : 'v ') + s;
  const velke = s => s.charAt(0).toUpperCase() + s.slice(1);
  /** Tvar podstatného jména podle počtu: n = [1.j, 1.mn, 2.mn, 7.j, 7.mn]; vrací {tvar, pad, mn} pro shodu přídavných jmen. */
  const pocetni = (n, pad, mnoz) => pad === 7 ? { i: n > 1 || mnoz ? 4 : 3, pad: 7, mn: n > 1 || !!mnoz } : n > 4 ? { i: 2, pad: 2, mn: true } : { i: n > 1 || mnoz ? 1 : 0, pad: 1, mn: n > 1 || !!mnoz };

  /* ================= slovník částí a heroldských figur ================= */
  const KORUNY_CS = { listy3: ['zlatá', 'se třemi listy'], listy5: ['zlatá', 's pěti listy'], perly5: ['zlatá', 's pěti perlami'], perly7: ['zlatá', 'se sedmi perlami'], perly9: ['zlatá', 's devíti perlami'], cepice: ['zlatá', 's červenou čepicí'], oblouky: ['zavřená zlatá', 's oblouky a křížkem'], hradebni: ['zlatá hradební', ''] };
  const CASTI = {
    'zbroj': ['f', 'zbrojí'], 'koruna': ['f', 'korunou'], 'roh': ['mn', 'rohem'], 'paroží': ['n', 'parožím'], 'rohy': ['+', 'rohy'], 'houžev': ['f', 'houžví'], 'perizonium': ['n', 'perizoniem'], 'hřebínek a lalok': ['mn', 'hřebínkem a lalokem'], 'prsten': ['mn', 'prstenem'], 'zobák': ['mn', 'zobákem'], 'ratolest': ['f', 'ratolestí'], 'ploutve': ['+', 'ploutvemi'], 'jazyk': ['mn', 'jazykem'], 'křídla': ['+', 'křídly'], 'semeník': ['mn', 'semeníkem'], 'kališní lístky': ['+', 'kališními lístky'], 'spona': ['f', 'sponou'], 'žaludy': ['+', 'žaludy'], 'povříslo': ['n', 'povříslem'], 'list a stonek': ['mn', 'listem a stonkem'], 'kmen': ['mn', 'kmenem'], 'drahokamy': ['+', 'drahokamy'], 'desky': ['+', 'deskami'], 'srdce zvonu': ['n', 'srdcem'], 'meč': ['mn', 'mečem'], 'jílec': ['mn', 'jílcem'], 'topůrko': ['n', 'topůrkem'], 'žerď': ['f', 'žerdí'], 'opeření': ['n', 'opeřením'], 'šíp': ['mn', 'šípem'], 'rukojeť': ['f', 'rukojetí'], 'lem': ['mn', 'lemem'], 'násady': ['+', 'násadami'], 'násada': ['f', 'násadou'], 'struny': ['+', 'strunami'], 'řemen a kování': ['mn', 'řemenem a kováním'], 'plachta': ['f', 'plachtou'], 'vlajka': ['f', 'vlajkou'], 'plamen': ['mn', 'plamenem'], 'brána a okna': ['f', 'branou a okny'], 'střecha': ['f', 'střechou'], 'střechy': ['+', 'střechami'], 'doplňky': ['+', 'doplňky'], 'detaily': ['+', 'detaily'], 'okna a dveře': ['+', 'okny a dveřmi'], 'mříž': ['f', 'mříží'],
  };
  const HER = {
    brevno: { r: 'n', n: ['břevno', 'břevna', 'břeven', 'břevnem', 'břevny'] }, kosme: { r: 'n', k: 'kosm', n: ['břevno', 'břevna', 'břeven', 'břevnem', 'břevny'] }, sikme: { r: 'n', k: 'šikm', n: ['břevno', 'břevna', 'břeven', 'břevnem', 'břevny'] },
    kul: { r: 'mn', n: ['kůl', 'kůly', 'kůlů', 'kůlem', 'kůly'] }, krokev: { r: 'f', n: ['krokev', 'krokve', 'krokví', 'krokví', 'krokvemi'] }, kriz: { r: 'mn', n: ['kříž', 'kříže', 'křížů', 'křížem', 'kříži'] }, ondrejsky: { r: 'mn', k: 'ondřejsk', n: ['kříž', 'kříže', 'křížů', 'křížem', 'kříži'] },
    hrot: { r: 'mn', n: ['hrot', 'hroty', 'hrotů', 'hrotem', 'hroty'] }, klin: { r: 'mn', n: ['klín', 'klíny', 'klínů', 'klínem', 'klíny'] }, bok_p: { r: 'mn', k: 'prav', n: ['bok', 'boky', 'boků', 'bokem', 'boky'] }, bok_l: { r: 'mn', k: 'lev', n: ['bok', 'boky', 'boků', 'bokem', 'boky'] },
  };
  const MODK = { snizene: 'snížen', zvysene: 'zvýšen', zuzene: 'zúžen', prevracene: 'převrácen', vydute: 'vydut', zkracene: 'zkrácen' };
  const REZK = { vlnity: 'vlnit', cimburovy: 'cimbuřov', pilovity: 'pilovit', oblakovy: 'oblakov', oblouckovy: 'obloučkov', oblouk: 'obloukov' };
  const JEN_NAHORE = ['cimburovy', 'oblakovy', 'oblouckovy'];
  const DELK = { deleny: 'dělen', polceny: 'polcen', ctvrceny: 'čtvrcen', kosmo: 'kosmo dělen', sikmo: 'šikmo dělen', kosmo_ctvrceny: 'kosmo čtvrcen', deleny2: 'dvakrát dělen', polceny2: 'dvakrát polcen' };
  const POLOZKY = { deleny: ['horn', 'doln'], kosmo: ['horn', 'doln'], sikmo: ['horn', 'doln'], polceny: ['prav', 'lev'], ctvrceny: ['prvn', 'druh', 'třet', 'čtvrt'], kosmo_ctvrceny: ['horn', 'prav', 'lev', 'doln'], deleny2: ['horn', 'prostředn', 'doln'], polceny2: ['prav', 'prostředn', 'lev'], del_dole: ['horn', 'prav doln', 'lev doln'], del_nahore: ['prav horn', 'lev horn', 'doln'], pol_vlevo: ['prav', 'lev horn', 'lev doln'] };
  const MEKKE = ['horn', 'doln', 'prostředn', 'prvn', 'třet'];
  const poradi = (deleni, i, pad) => POLOZKY[deleni][i].split(' ').map(k => k + (MEKKE.includes(k) ? jeden(pad, 'n') : adj('', pad, 'n'))).join(' ');

  /* ================= popis figury ================= */
  const DOLEVA = ['kráčející', 'běžící', 'letící', 'plovoucí'];
  const jadroJmena = f => f.n[0].replace(/^.*\^/, '');
  /** Postoj se musí uvést, jen když by bez něj šlo o jinou figuru (lev × kráčející lev). */
  const S_KORUNOU = { lev: 'lev_koruna', lev_dvouocasy: 'lev_cesky' };      // „lev s korunou“ je jiná kresba téže figury
  const dvojniciPostoje = {}; 
  const zapisDvojnika = f => { const k = jadroJmena(f); (dvojniciPostoje[k] = dvojniciPostoje[k] || []).push(f.id); }; Object.values(FIG).forEach(zapisDvojnika);
  function jmeno(g, i) { const [p, j] = FIG[g.id].n[i].includes('^') ? FIG[g.id].n[i].split('^') : ['', FIG[g.id].n[i]]; return { postoj: p, j }; }
  function castiFigury(g) {
    const f = FIG[g.id], tt = J.tinkturyFigury(g), v = [];
    for (const k of ['b', 'c']) { const c = f.casti[k]; if (!c) continue; const mlci = c.vzdy ? null : c.mlci || (c.vych === 'cerna' ? 'cerna' : c.vych ? null : g.t); if (tt[k] === 'opacna' || tt[k] === mlci) continue; const [r, s] = CASTI[c.co]; v.push(`${T(tt[k], 7, r === '+' ? 'mn' : r, r === '+')} ${s}`); }
    return v.length ? se(v.join(' a ')) : '';
  }
  /** Fráze pro skupinu figur v 1. nebo 7. pádě. */
  function fraze(g, pad, volby) {
    volby = volby || {}; const f = FIG[g.id], p = pocetni(g.n, pad, f.mnoz), jm = jmeno(g, p.i), s = [], A = (k, r) => mekce(k, p.pad, r || f.r, p.mn);
    s.push(cislo(g.n, pad, f.r, f.mnoz));
    if (volby.rady != null) { if (volby.rady) s.push(volby.rady); } else if (g.rozm.includes(',')) s.push(`(${g.rozm.split(',').join(', ')})`);
    if (g.rozm === 'kriz') s.push(A('zkřížen'));
    if (g.t !== 'opacna' && !volby.bezTinktury) s.push(T(g.t, p.pad, f.r, p.mn));
    if (g.rost) s.push('rostouc' + jeden(p.pad, f.r, p.mn));
    let postoj = jm.postoj; const kratky = postoj.split(' ')[0];
    if ((g.rost || volby.kratce) && dvojniciPostoje[jadroJmena(f)].length < 2) postoj = '';
    if (g.pol || g.rozm === 'kriz') { if (/^vztyčen/.test(postoj)) postoj = ''; }
    if (g.zrc) { if (postoj && DOLEVA.some(d => kratky.startsWith(d.slice(0, -1))) && !g.pol) s.push('doleva'); else s.push('doleva', A('obrácen')); }
    if (g.pol) s.push(...({ kosmo: ['kosmo', A('položen')], sikmo: ['šikmo', A('položen')], lezici: ['vodorovně', A('položen')], dolu: ['dolů', A('obrácen')] })[g.pol]);
    s.push(postoj, g.rost ? jm.j.replace(' ve skoku', '') : jm.j);      // rostoucí figura už není ve skoku
    if (g.t === 'opacna') s.push('opačných tinktur');
    const roz = { vedle: 'vedle sebe', pod: 'pod sebou', kosmo: 'kosmo za sebou', sikmo: 'šikmo za sebou', kruh: 'do kruhu' }[g.rozm]; if (roz) s.push(roz);
    if (!volby.bezCasti) s.push(castiFigury(g));
    return s.filter(Boolean).join(' ');
  }
  function frazeHer(h, pad) {
    const d = HER[h.typ], p = pocetni(h.n, pad), s = [cislo(h.n, pad, d.r), T(h.t, p.pad, d.r, p.mn)], A = k => mekce(k, p.pad, d.r, p.mn);
    if (h.mod) s.push(A(MODK[h.mod])); if (h.rez !== 'rovny') s.push(JEN_NAHORE.includes(h.rez) ? 'nahoře' : '', A(REZK[h.rez])); if (d.k) s.push(A(d.k)); s.push(d.n[p.i]);
    return { t: s.filter(Boolean).join(' '), r: d.r, p };
  }
  const STRANY = [['nahore', 'nahoře'], ['vpravo', 'vpravo'], ['vlevo', 'vlevo'], ['dole', 'dole']];
  /** Závorka u figur kolem heroldské figury říká, kolik jich je po které straně; když je to jasné, mlčí. */
  function radyKolem(h, g) {
    const k = J.kolemKolik(h, g.n, g.rozm); if (!k) return g.rozm.includes(',') ? `(${g.rozm.split(',').join(', ')})` : ''; const p = Object.values(k);
    if (g.n < 2 || p.every(x => x === 1)) return ''; if (g.n === 3 && k.nahore === 2 && k.dole === 1 && h.typ !== 'kriz') return '(2, 1)';
    return `(${STRANY.filter(([m]) => k[m]).map(([m, n]) => `${k[m]} ${n}`).join(', ')})`;
  }
  const frazeLimce = (l, pad) => `${T(l.t, pad, 'mn')} ${pad === 7 ? 'turnajským límcem' : 'turnajský límec'} ${se(CISLA7[l.n])} laloky`;
  function frazeKus(k, o, pad) { const s = [T(o.t, pad, 'f'), o.rez !== 'rovny' ? adj(REZK[o.rez], pad, 'f') : '', { hlava: { 1: 'hlava', 6: 'hlavě', 7: 'hlavou' }, pata: { 1: 'pata', 6: 'patě', 7: 'patou' } }[k][pad]].filter(Boolean).join(' '); return o.fig ? s + ' ' + se(fraze(o.fig, 7)) : s; }

  /* ================= popis pole a štítu ================= */
  /** Přídavné jméno pole: „modrém, červeně lemovaném“, „pětkrát červeno-stříbrně děleném“. zaklad = hotový základ. */
  function pridavne(o, pad, rod, zaklad) {
    const s = []; const y = o.vyp, A = k => adj(k, pad, rod);
    if (zaklad) s.push(zaklad); else if (y.vz === 'plna') s.push(T(y.a, pad, rod));
    else { const ab = dvoj([y.a, y.b]); s.push({ sach: () => `${ab} ${A('šachovan')}`, rout: () => `${ab} ${A('routovan')}`, sten: () => `${ab} ${A('štenýřovan')}` }[y.vz] ? { sach: `${ab} ${A('šachovan')}`, rout: `${ab} ${A('routovan')}`, sten: `${ab} ${A('štenýřovan')}` }[y.vz] : [KRAT[y.n], ab, y.rez !== 'rovny' ? REZK[y.rez] + 'ě' : '', { kos: 'kosmo', sik: 'šikmo' }[y.vz], A(y.vz === 'pol' ? 'polcen' : 'dělen')].filter(Boolean).join(' ')); }
    if (o.poset) s.push(`${T(o.poset.t, 7, FIG[o.poset.id].r, true)} ${(q => (q.postoj && dvojniciPostoje[jadroJmena(FIG[o.poset.id])].length > 1 ? q.postoj + ' ' : '') + q.j)(jmeno({ id: o.poset.id }, 4))} ${A('poset')}`);
    if (o.lem) s.push(`${PRISL[o.lem.t]} ${A('lemovan')}`);
    return s.join(', ');
  }
  function popisObsahu(o) {
    const s = [], hl = o.her || o.figs.length;
    if (!hl) { const k = ['hlava', 'pata'].filter(x => o[x]).map(x => frazeKus(x, o[x], 1)); if (o.limec) k.unshift(frazeLimce(o.limec, 1)); return k.join(' a '); }
    if (o.limec) s.push('pod ' + frazeLimce(o.limec, 7)); if (o.hlava) s.push('pod ' + frazeKus('hlava', o.hlava, 7)); if (o.pata) s.push('nad ' + frazeKus('pata', o.pata, 7));
    let v = s.join(' a '); if (v) v += ' ';
    const vm = m => o.figs.filter(g => g.misto === m); let shoda = null;
    if (o.her) { const h = frazeHer(o.her, 1); v += h.t; shoda = { r: h.r, p: h.p }; const na = vm('na'); if (na.length) v += `, na ${o.her.n > 1 ? 'nich' : h.r === 'f' ? 'ní' : 'něm'} ` + na.map(g => fraze(g, 1)).join(' a '); const pr = vm('pres'); if (pr.length) v += `, ${mekce('přeložen', h.p.pad, h.r, h.p.mn)} ` + pr.map(g => fraze(g, 7)).join(' a '); }
    else { const st = vm('stred')[0]; if (st) { v += fraze(st, 1); const f = FIG[st.id]; shoda = { r: f.r, p: pocetni(st.n, 1, f.mnoz) }; } }
    const dal = [], pad = shoda ? 7 : 1; const kol = vm('kolem'); if (kol.length) dal.push(kol.map(g => fraze(g, 7, o.her ? { rady: radyKolem(o.her, g) } : null)).join(' a '));
    for (const [m, n] of [['nahore', 'nahoře'], ['vpravo', 'vpravo'], ['vlevo', 'vlevo'], ['dole', 'dole']]) { const g = vm(m); if (g.length) dal.push(n + ' ' + g.map(x => fraze(x, pad)).join(' a ')); }
    if (dal.length) v += shoda ? `, ${mekce('provázen', shoda.p.pad, shoda.r, shoda.p.mn)} ${dal.join(', ')}` : dal.join(', ');
    return v;
  }
  /** „červeno-modře polcen“ + koncovka */
  function delici(e, pad, tinktury, rod) {
    const A = k => k.replace(/(děl|polc|čtvrc)en$/, z => z) && k, rez = e.rez !== 'rovny' ? REZK[e.rez] + 'ě ' : '', d = e.deleni;
    let t = ''; if (tinktury) { const p = e.pole.map(x => x.vyp.a); t = dvoj(p.length === 4 && p[0] === p[3] && p[1] === p[2] ? p.slice(0, 2) : p) + ' '; }
    const K = k => adj(A(k), pad, rod || 'mn');
    const [kr, zb] = /^dvakrát/.test(DELK[d] || '') ? ['dvakrát ', DELK[d].slice(8)] : ['', DELK[d]];
    if (d === 'del_dole') return t + rez + `${K('dělen')} a dole ${K('polcen')}`; if (d === 'del_nahore') return t + rez + `${K('dělen')} a nahoře ${K('polcen')}`; if (d === 'pol_vlevo') return t + rez + `${K('polcen')} a vlevo ${K('dělen')}`;
    return kr + t + rez + K(zb);
  }
  const bezLemu = o => !o.limec && !o.hlava && !o.pata && !o.her && !o.figs.length;
  /** Vzor pro „jako ve štítě“: první figura téhož druhu ve štítě. */
  const obsahy = e => { const v = [], jdi = o => { if (!o || !o.figs) return; v.push(o); if (o.pod) { o.pod.pole.forEach(jdi); jdi(o.pod.stredni); } }; e.pole.forEach(jdi); jdi(e.celek); jdi(e.stredni); return v; };
  function vzorVeStitu(e, id) { for (const o of obsahy(e)) for (const g of o.figs) if (g.id === id && g.t !== 'opacna') return g; return null; }
  const stejne = (a, b) => ['id', 't', 'b', 'c', 'zrc', 'pol'].every(k => a[k] === b[k]);

  /** Jedno pole, celý štít nebo štítek. uvod(pád) = „pravé“ / „pravém“, druh = '' | 'stit' | 'stitek', hl = patro dělení.
      Dál dělené pole: „Pravé pole čtvrcené: v prvním …; ve druhém …; přes celé pole …“, hlouběji v závorkách. */
  function vetaPole(o, uvod, druh, hl) {
    const ro = druh ? 'mn' : 'n', P = p => p === 1 ? (druh === 'stit' ? '' : druh === 'stitek' ? 'střední štítek' : uvod(1) + ' pole') : '', prosta = o.pod && !o.pod.stredni && o.pod.pole.every(J.prosty), zk = p => prosta ? delici(o.pod, p, true, ro) : '';
    if (!o.pod || prosta) {
      if (bezLemu(o)) return druh === 'stit' ? `${pridavne(o, 1, ro)} štít` : `${P(1)} ${pridavne(o, 1, ro, zk(1))}`;
      return druh === 'stit' ? `${ve(pridavne(o, 6, ro) + ' štítě')} ${popisObsahu(o)}` : druh === 'stitek' ? `${ve(pridavne(o, 6, ro, zk(6)) + ' středním štítku')} ${popisObsahu(o)}` : `${ve(uvod(6))} ${pridavne(o, 6, ro, zk(6))} poli ${popisObsahu(o)}`;
    }
    const c = vetyPoli(o.pod, hl + 1), kde = druh === 'stitek' ? 'štítku' : 'pole', cele = druh === 'stitek' ? 'celý štítek' : 'celé pole';
    for (const k of ['hlava', 'pata']) if (o[k]) c.push(vetaKusu(k, o[k], kde));
    if (o.her || o.figs.length || o.limec) c.push(`přes ${cele} ${popisObsahu(Object.assign({}, o, { hlava: null, pata: null }))}`);
    if (o.pod.stredni) c.push(vetaPole(o.pod.stredni, null, 'stitek', hl + 1));
    const t = `${P(1)} ${pridavne(o, 1, ro, delici(o.pod, 1, false, ro))}`; return hl > 1 ? `${t} (${c.join('; ')})` : `${t}: ${c.join('; ')}`;
  }
  /** Pole jednoho dělení po řadě; stejná pole čtvrceného štítu se spojí. */
  function vetyPoli(p, hl) { const v = [], hot = {}; p.pole.forEach((o, i) => { if (hot[i]) return; const st = [i]; if (p.pole.length === 4) p.pole.forEach((q, j) => { if (j > i && JSON.stringify(q) === JSON.stringify(o)) { st.push(j); hot[j] = 1; } }); v.push(vetaPole(o, pad => st.map(j => poradi(p.deleni, j, pad)).join(', ').replace(/, ([^,]*)$/, ' a $1'), '', hl)); }); return v; }
  function vetaKusu(k, o, kde) { return o.fig ? `${ve(frazeKus(k, { t: o.t, rez: o.rez }, 6))} ${kde} ${fraze(o.fig, 1)}` : `${k} ${kde} ${T(o.t, 1, 'f')}${o.rez !== 'rovny' ? ', ' + adj(REZK[o.rez], 1, 'f') : ''}`; }
  const jakoSkupina = g => J.skupina(Object.assign({}, g, { n: 1 }), 'stred');
  /** Řádový odznak, koruna a štítonoši. na = kde stojí koruna. */
  function vnejsi(e, na) {
    const v = [], o = e.odznak, st = e.stitonosi;
    if (o) { const f = p => fraze(jakoSkupina(o.fig), p); v.push({ retez: () => `Štít obtočený ${T(o.t, 7, 'mn')} řetězem se zavěšen${{ f: 'ou', n: 'ým' }[FIG[o.fig.id].r] || 'ým'} ${f(7)}.`, stuha: () => `Pod štítem na ${T(o.t, 6, 'f')} stuze ${f(1)}.`, kriz: () => `Za štítem ${f(1)}.`, zkrizene: () => `Za štítem ${fraze(J.skupina(Object.assign({}, o.fig, { n: 2, rozm: 'kriz' }), 'stred'), 1)}.` }[o.typ]()); }
    if (e.koruna) { const [a, b] = KORUNY_CS[e.koruna.typ]; v.push(velke(`${na} ${a} koruna${b ? ' ' + b : ''}.`)); }
    if (st) {
      const { p, l } = st, stej = p && l && JSON.stringify(p) === JSON.stringify(l); let t = stej ? 'Štítonoši ' + fraze(J.skupina(Object.assign({}, p, { n: 2 }), 'stred'), 1).replace(/ vedle sebe/, '') : p && l ? `Štítonoši vpravo ${fraze(jakoSkupina(p), 1)}, vlevo ${fraze(jakoSkupina(l), 1)}` : `Štítonoš ${p ? 'vpravo' : 'vlevo'} ${fraze(jakoSkupina(p || l), 1)}`;
      if (st.puda) t += st.puda.typ === 'travnik' ? `, na ${T(st.puda.t, 6, 'mn')} trávníku` : `, na ${T(st.puda.t, 6, 'f')} arabesce`; v.push(t + '.');
    }
    return v;
  }
  /** Celý popis jako pole vět (kvůli zobrazení po řádcích). */
  function vety(e, volby) {
    e = J.normalizuj(e); volby = volby || {}; const v = [], konec = s => { v.push(velke(s.trim()) + '.'); };
    if (e.druhy) {
      const cast = (q, uv) => { const t = vety(Object.assign({}, q, { heslo: '', vlastni: e.vlastni, v: e.v }), volby); v.push(uv + ': ' + t[0], ...t.slice(1)); };
      v.push('Dva štíty vedle sebe.'); cast(Object.assign({}, e, { druhy: null, koruna: null, odznak: null, stitonosi: null }), 'První erb'); cast(e.druhy, 'Druhý erb'); if (volby.jenStit) return v;
      const sp = vnejsi(e, 'nad oběma štíty'); if (e.heslo) sp.push(`Heslo „${e.heslo}“.`); if (sp.length) v.push('Společně: ' + sp[0], ...sp.slice(1)); return v;
    }
    const pole = (o, uvod, druh) => konec(vetaPole(o, uvod, druh, 1));
    if (e.pole.length === 1) pole(e.pole[0], null, 'stit');
    else {
      const prosta = e.pole.every(J.prosty), lem = e.celek.lem, L = p => lem ? `, ${PRISL[lem.t]} ${adj('lemovan', p, 'mn')}` : '';
      if (prosta) { if (bezLemu(e.celek)) konec(`${delici(e, 1, true)}${L(1)} štít`); else konec(`${ve(delici(e, 6, true))}${L(6)} štítě ${popisObsahu(e.celek)}`); }
      else {
        konec(`${delici(e, 1, false)}${L(1)} štít`); vetyPoli(e, 1).forEach(konec);
        for (const k of ['hlava', 'pata']) if (e.celek[k]) konec(vetaKusu(k, e.celek[k], 'štítu'));
        if (e.celek.her || e.celek.figs.length || e.celek.limec) konec('přes vše ' + popisObsahu(Object.assign({}, e.celek, { hlava: null, pata: null })));
      }
    }
    if (e.stredni) pole(e.stredni, null, 'stitek');
    if (volby.jenStit) return v; const vn = vnejsi(e, 'na štítě'), sto = e.stitonosi ? vn.pop() : null; v.push(...vn);
    if (e.prilba !== 'zadna') {
      const { a, b } = e.pokryv, ab = (pad, r, mn) => a === b ? T(a, pad, r, mn) : `${KMEN[a]}o-${T(b, pad, r, mn)}`;
      konec(`${e.koruna ? 'na koruně' : 'na štítě'} ${OZ.PRILBY[e.prilba].popis[0]} ${se(e.ozdoba === 'tocenice' ? `${ab(7, 'f')} točenicí a přikryvadly` : e.ozdoba === 'korunka' ? `zlatou korunkou a ${ab(7, 'mn', true)} přikryvadly` : `${ab(7, 'mn', true)} přikryvadly`)}`);
      if (e.klenot) konec('v klenotu ' + popisKlenotu(e));
    }
    if (sto) v.push(sto);
    if (e.heslo) v.push(`Heslo „${e.heslo}“.`);
    return v;
  }
  function popisKlenotu(e) {
    const k = e.klenot, g = k.fig, D = { kridla: ['orl', 'křídlo', 'křídla', 'křídly', 'křídlem', 'n'], rohy: ['buvol', 'roh', 'rohy', 'rohy', 'rohem', 'mn'] }[k.doplnek]; let f = '', d = '';
    if (g) { const vz = vzorVeStitu(e, g.id); f = vz && stejne(vz, g) && vz.n === 1 ? fraze(Object.assign({}, g, { zrc: 0, pol: '' }), 1, { bezTinktury: 1, bezCasti: 1, kratce: 1 }) + ' jako ve štítě' : fraze(g, 1); }
    if (D) { const [km, j1, mn1, mn7, j7, r] = D; d = k.da === k.db ? (g ? `mezi dvěma ${T(k.da, 7, r, true)} ${km}ími ${mn7}` : `${r === 'n' ? 'dvě' : 'dva'} ${T(k.da, 1, r, true)} ${km}í ${mn1}`) : g ? `mezi ${T(k.da, 7, r)} a ${T(k.db, 7, r)} ${km}ím ${j7}` : `${T(k.da, 1, r)} a ${T(k.db, 1, r)} ${km}í ${j1}`; }
    else if (k.doplnek === 'pera') { const ab = (pad) => k.da === k.db ? T(k.da, pad, 'n', true) : `${KMEN[k.da]}o-${T(k.db, pad, 'n', true)}`; d = g ? `před pěti ${ab(7)} pštrosími pery` : `pět ${ab(2)} pštrosích per`; }
    return [f, d].filter(Boolean).join(' ');
  }
  const blason = (e, volby) => vety(e, volby).join(' ');

  /* ================= rozbor textu ================= */
  const bez = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const KON = '(y|a|e|i|ych|em|ym|ou|ymi|eho|emu)', jeA = (tok, k) => new RegExp('^' + bez(k) + KON + '$').test(tok), jeM = (tok, k) => new RegExp('^' + bez(k) + '(i|im|ich|imi|iho|imu)$').test(tok);
  const TA = Object.entries(KMEN).map(([t, k]) => [t, new RegExp('^' + bez(k) + KON + '$')]).concat([['stribrna', /^bil(y|a|e|i|ych|em|ym|ou|ymi)$/], ['zlata', /^zlut(y|a|e|i|ych|em|ym|ou|ymi)$/]]);
  const tinkt = tok => { const q = TA.find(x => x[1].test(tok)); return q ? q[0] : null; };
  const kmenTin = k => (Object.entries(KMEN).find(([, m]) => bez(m) === k) || [])[0];
  /** „cerveno-modre“, „modro-zlatymi“ → [t…] nebo null */
  function slozene(tok) { if (!tok.includes('-')) return null; const p = tok.split('-'), v = []; for (let i = 0; i < p.length - 1; i++) { const t = p[i].endsWith('o') && kmenTin(p[i].slice(0, -1)); if (!t) return null; v.push(t); } const z = p[p.length - 1], t = tinkt(z); if (!t) return null; v.push(t); return v; }
  const POCTY = {}; CISLA1.forEach((s, i) => { if (i > 1) POCTY[bez(s)] = i; }); CISLA7.forEach((s, i) => { if (i > 1) POCTY[bez(s)] = i; }); DRUH1.forEach((s, i) => { if (i > 1) POCTY[bez(s)] = i; }); DRUH7.forEach((s, i) => { if (i > 1) POCTY[bez(s)] = i; });
  Object.assign(POCTY, { dve: 2, dvou: 2, tri: 3, tremi: 3, jeden: 1, jedna: 1, jedno: 1, jednim: 1, jednou: 1 });
  const REZT = Object.entries(REZK);
  const rezTok = tok => { const q = REZT.find(([, k]) => jeA(tok, k) || tok === bez(k) + 'e'); if (q) return q[0]; if (/^vlnkovit/.test(tok)) return 'vlnity'; if (/^cimburovit/.test(tok)) return 'cimburovy'; if (/^pilov/.test(tok)) return 'pilovity'; return null; };
  // rejstřík figur: podstatné jméno → [{id, adj, suf, i}]
  const REJ = {}, PRID = new Set();
  const doRejstriku = f => f.n.forEach((s, i) => { const w = bez(s.replace('^', ' ')).split(' '); let m = w.findIndex((x, j) => j && ['s', 'se', 've', 'o', 'a'].includes(x)); if (m < 0) m = w.length; const j = w[m - 1], z = { id: f.id, adj: w.slice(0, m - 1), suf: w.slice(m), i }; z.adj.forEach(a => PRID.add(a)); (REJ[j] = REJ[j] || []).push(z); }); Object.values(FIG).forEach(doRejstriku); J.poRegistraci.push(f => { zapisDvojnika(f); doRejstriku(f); });
  const CAST7 = {}; for (const [k, [, s]] of Object.entries(CASTI)) CAST7[k] = bez(s).split(' ');
  const HERJ = {}; for (const [k, d] of Object.entries(HER)) d.n.forEach((s, i) => { const b = bez(s); (HERJ[b] = HERJ[b] || new Set()).add(k); void i; });
  const PORADI_VL = []; J.poRegistraci.push(f => PORADI_VL.push(f.id));       // stejnojmenné vlastní figury: platí naposledy přidaná
  const POR = { prv: 0, druh: 1, tret: 2, ctvrt: 3 };

  /* ---------- překlepy ----------
     Slovo, které dílna nezná, se porovná se všemi tvary, kterým rozumí; oprava projde, jen když je od nich
     jediný překlep daleko (písmeno navíc, chybějící, jiné, dvě prohozená) a nedá se vyložit dvojím způsobem. */
  let TVARY = null; J.poRegistraci.push(() => { TVARY = null; });
  const RODY = ['mz', 'mn', 'f', 'n'], tvaryAdj = (k, fce) => { const v = new Set(); for (const mn of [false, true]) for (const pad of [1, 2, 6, 7]) for (const r of RODY) v.add((fce || mekce)(k, pad, r, mn)); return v; };
  function tvary() {
    if (TVARY) return TVARY; TVARY = new Map(); const dej = (w, klic) => { const b = bez(w); if (b.length > 2 && !TVARY.has(b)) TVARY.set(b, { klic, w }); };
    for (const [t, k] of Object.entries(KMEN)) { tvaryAdj(k).forEach(w => dej(w, 't:' + t)); dej(PRISL[t], 't:' + t); dej(k + 'o', 'o:' + t); }
    for (const k of [...Object.values(REZK), ...Object.values(MODK), 'dělen', 'polcen', 'čtvrcen', 'šachovan', 'routovan', 'štenýřovan', 'lemovan', 'poset', 'provázen', 'přeložen', 'převýšen', 'obrácen', 'položen', 'zkřížen', 'převrácen', 'kosm', 'šikm', 'ondřejsk', 'prav', 'lev', 'druh', 'čtvrt', 'turnajsk']) tvaryAdj(k).forEach(w => dej(w, 'a:' + k));
    for (const k of ['horn', 'doln', 'prostředn', 'středn', 'prvn', 'třet', 'rostouc']) tvaryAdj(k, (q, pad, r, mn) => q + jeden(pad, r, mn)).forEach(w => dej(w, 'a:' + k));
    for (const k of Object.values(REZK)) dej(k + 'ě', 'a:' + k);
    const slova = (n, zn) => { const z = n[0].split(/[ ^]/); n.forEach(q => q.split(/[ ^]/).forEach((w, j, v) => dej(w, zn + (v.length === z.length ? z[j] : w)))); };
    Object.values(FIG).forEach(f => slova(f.n, 'f:')); Object.values(HER).forEach(h => slova(h.n, 'f:')); Object.values(CASTI).forEach(c => slova([c[1]], 'c:'));
    [CISLA1, CISLA7, DRUH1, DRUH7].forEach(q => q.forEach((w, i) => w && dej(w, 'n:' + i))); KRAT.forEach((w, i) => w && dej(w, 'k:' + i));
    for (const [k, w] of Object.entries({ stit: 'štít štítě štítu štítem', stitek: 'štítek štítku', pole: 'pole poli polích', hlava: 'hlava hlavě hlavou', pata: 'pata patě patou', travnik: 'trávník trávníku trávníkem', navrsi: 'návrší', nahore: 'nahoře', dole: 'dole', vpravo: 'vpravo', vlevo: 'vlevo', mezi: 'mezi', kosmo: 'kosmo', sikmo: 'šikmo', doleva: 'doleva', klenot: 'klenot klenotu', prilba: 'přilba přilbou', kolci: 'kolčí', mrizkova: 'mřížková', kbelikova: 'kbelíková', prikryvadla: 'přikryvadly přikryvadla', tocenice: 'točenicí', koruna: 'korunkou', stitonosi: 'štítonoši štítonoš', stuha: 'stuze', retez: 'řetězem', perla: 'perlami', limec: 'límec límcem', laloky: 'laloky', opacnych: 'opačných', tinktur: 'tinktur', vedle: 'vedle', kridla: 'křídly křídla', rohy: 'rohy', pera: 'pery', orlimi: 'orlími orlí', buvoli: 'buvolí buvolím buvolími', pstrosi: 'pštrosí pštrosími' })) w.split(' ').forEach(q => dej(q, 'z:' + k));
    return TVARY;
  }
  /** Jsou slova od sebe nejvýš jeden překlep? */
  function preklep(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; let x = a.length, y = b.length; while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
    return x - i <= 1 && y - i <= 1 || x - i === 2 && y - i === 2 && a[i] === b[i + 1] && a[i + 1] === b[i];
  }
  const ZNAM = /^(ve?|na|nad|pod|za|se?|do|od|po|je|jsou|jako|pres|ktery.*|n[ei].*|vse|oboji|ob[ae]|obema|cel[ey].*|spolecn.*|rad.*|zaves.*|obtocen.*|stoj.*|lalok.*|cip.*|pruh.*|listy|hradebni|zaven.*|zavren.*|zden.*|oblouk.*|krizk.*|arabes.*|stuhou|erb.*|stity|stitech|stitov.*|sebou|sebe|kruhu|hrotem|cipy|rohem)$/;
  /** Skutečná slova, která se od slov dílny liší jen jedním písmenem – ta se neopravují. */
  const JINA_SLOVA = /^(podloz|nahoru|celou|celne|privrac|stin|ramen|kozl|stred|strech|kamen|pramen|kotel|kotl|lezic|drahok|hlaven|mokr|zelezn|svitek|krouz|kos[aeyou]$|kosy|kost|kovov|ostrov|koren|hrob|sestr|brad|branil|desti?$|dest[en]|druh(u|y|em|ov)$|mesto|mestem|vlak|hajek|lavic|cihl|tvar|dveri|perut|patro|patra|rukoj|kolmo|kolme|sosn|rizen|vcelk)/;
  const zaklad = s => s.replace(/(ych|ymi|eho|emu|imi|ich|ami|em|ym|ou|im|um|y|a|e|i|u|o)$/, '');
  function oprava(s) {
    const tv = tvary(); if (s.length < 4 || tv.has(s) || JINA_SLOVA.test(s) || ZNAM.test(s) || PRID.has(s) || REJ[s] || HERJ[s] || POCTY[s] || tinkt(s) || rezTok(s) || KRAT.some(k => k && bez(k) === s)) return null;
    const ej = /ej$/.test(s) && tv.get(s.slice(0, -2) + 'y'); if (ej) return ej.w;                     // „zlatej“
    const zdv = tv.get(s.replace(/(.)\1/g, '$1')); if (zdv) return zdv.w;                               // „leev“
    // chybějící nebo prohozené písmeno od pěti písmen, písmeno navíc nebo jiné od šesti – krátká slova se od sebe liší příliš málo
    const k = [...tv].filter(([b]) => b[0] === s[0] && Math.max(b.length, s.length) >= (b.length > s.length || b.length === s.length && [...b].sort().join() === [...s].sort().join() ? 5 : 6) && preklep(s, b)); if (!k.length || k.some(q => q[1].klic !== k[0][1].klic)) return null;
    return (k.find(([b]) => b.slice(-2) === s.slice(-2)) || k[0])[1].w;
  }

  /** Popis dvou erbů se rozdělí na „První erb: … Druhý erb: … Společně: …“ a každá část se čte zvlášť. */
  function rozbor(vstup) {
    const s = String(vstup || '').slice(0, 9000), m = /((?:^|[.\s])prvn[ií] erb\s*:)([\s\S]*?)([.\s]druh[yý] erb\s*:)([\s\S]*?)(?:([.\s]spole[cč]n[eě]\s*:)([\s\S]*))?$/i.exec(s);
    if (!m) return rozborJeden(s);
    const z1 = m.index + m[1].length, z2 = z1 + m[2].length + m[3].length, z3 = z2 + m[4].length + (m[5] || '').length, a = rozborJeden(m[2]), b = rozborJeden(m[4]), c = rozborJeden(m[6] || '', true);
    for (const [q, d] of [[a, z1], [b, z2], [c, z3]]) q.chyby.forEach(x => { x.od += d; });
    const e = Object.assign({}, a.erb, { druhy: b.erb, vlastni: Object.assign({}, a.erb.vlastni, b.erb.vlastni, c.erb.vlastni), heslo: c.erb.heslo || a.erb.heslo || b.erb.heslo, koruna: c.erb.koruna, stitonosi: c.erb.stitonosi }); delete e.odznak;
    return { erb: J.normalizuj(e), chyby: [...a.chyby, ...b.chyby, ...c.chyby], pozn: [...a.pozn, ...b.pozn, ...c.pozn], prazdne: false };
  }
  function rozborJeden(vstup, jenVnejsi) {
    const R = J.VETY_ROZBORU, chyby = [], pozn = [], pz = (v, p) => { if (!pozn.some(q => q.v === v && JSON.stringify(q.p) === JSON.stringify(p || {}))) pozn.push({ v, p: p || {} }); }, e = { stit: 'spanelsky', deleni: 'plny', rez: 'rovny', pole: [{ vyp: { vz: 'plna', a: null }, figs: [] }], celek: { figs: [] }, stredni: null, prilba: 'zadna', heslo: '' };
    let zdroj = String(vstup || '').slice(0, 9000).replace(/[‐‑–—]/g, '-');
    zdroj = zdroj.replace(/heslo\s*:?\s*[„"“”»']([^"“”«']*)[“”"«']?\s*\.?/i, (c, h) => { e.heslo = h.trim(); return ' '.repeat(c.length); });
    const tok = [], re = /(\d+)\.(?=\s*(?:,|a\b|[a-zěščřžýáíéůú]))|[a-zA-ZÀ-ž]+(?:\s*-\s*[a-zA-ZÀ-ž]+)*|\d+|[(),;.:]/g; let m;
    while ((m = re.exec(zdroj))) tok.push({ s: m[1] ? 'por' + m[1] : bez(m[0].replace(/\s+/g, '')).replace(/^leknov/, 'lekninov').replace(/^sestihrot.*/, 'sesticip').replace(/^erb(u?)$/, 'stit$1'), p: m[0], od: m.index });
    // „červeno modře“ bez spojovníku
    for (let i = 0; i + 1 < tok.length; i++) if (/o$/.test(tok[i].s) && !tok[i].s.includes('-') && kmenTin(tok[i].s.slice(0, -1)) && tinkt(tok[i + 1].s.split('-')[0].replace(/o$/, 'e'))) { tok[i] = { s: tok[i].s + '-' + tok[i + 1].s, p: tok[i].p + ' ' + tok[i + 1].p, od: tok[i].od }; tok.splice(i + 1, 1); }
    // hovorové a méně obvyklé tvary, překlepy, tinktury mimo heraldiku
    const PREV = [[/^(delen|polcen|ctvrcen|sachovan|routovan|stenyrovan|lemovan|poset|posypan|provazen|prelozen|prevysen|obracen|zkrizen)$/, '$1y'], [/^(delen|polcen|ctvrcen|sachovan|routovan|stenyrovan|lemovan|poset|posypan|provazen)o$/, '$1e'], [/^(?:do|ob)provazen(y|a|e|i|ych|ym|ou|ymi)$/, 'provazen$1'], [/^obklopen(y|a|e|i|ych|ym|ou|ymi)$/, 'provazen$1'], [/^(pet|sest|osm)icip(y|a|e|ych|ym|ou|ymi)$/, (c, a, b) => a === 'sest' ? c : a + 'ihrot' + b], [/^rud(y|a|e|i|ych|em|ym|ou|ymi)$/, 'cerven$1'], [/^(azurov|blankytn)(y|a|e|i|ych|em|ym|ou|ymi)$/, 'modr$2'], [/^fialov(y|a|e|i|ych|em|ym|ou|ymi)$/, 'purpurov$1']];
    const ZVIRECI = /^(lv|orl|medved|vlc|ps|jelen|byc|kanc|divoc|koz|kozl|konsk|volsk|tur|beran|ryb|had|drac|gryf|ptac|krkavc|havran|labut|hus|kohout|lisc|jednoroz|sov|zajec|muzsk|zensk|lidsk|mourenin(sk)?|saracensk|devc)(i|ich|im|imi|a|e|y|ou|ych|ymi)$/;
    const ZVIRETE = { kance: 'kanci', jelena: 'jeleni', byka: 'byci', lva: 'lvi', orla: 'orli', orlice: 'orli', medveda: 'medvedi', vlka: 'vlci', psa: 'psi', kozla: 'kozli', kone: 'konska', vola: 'volska', tura: 'turi', berana: 'berani', gryfa: 'gryfi', draka: 'draci', havrana: 'havrani', krkavce: 'krkavci', jednorozce: 'jednorozci', mourenina: 'moureninska', muze: 'muzska', zeny: 'zenska' };
    for (let i = 0; i < tok.length; i++) {
      const q = tok[i]; for (const [a, b] of PREV) if (a.test(q.s)) { q.s = q.s.replace(a, b); break; }
      if (/^(hned|sed|oranzov|ruzov|telov|bronzov)(y|a|e|i|ych|em|ym|ou|ymi)$/.test(q.s) || /^prirozen/.test(q.s) && /^bar(vy|ev|vach|ve)$/.test((tok[i + 1] || q).s)) { const n = /^prirozen/.test(q.s) ? 2 : 1; chyby.push({ slovo: tok.slice(i, i + n).map(x => x.p).join(' '), od: q.od, co: { v: R.tinktura, p: {} } }); tok.splice(i--, n); continue; }
      if (/^petilist/.test(q.s) && /^ruz/.test((tok[i + 1] || q).s)) { tok.splice(i--, 1); continue; }      // růže je pětilistá vždycky
      if (/^(obracen|opacn)ych$/.test(q.s) && /^barev$/.test((tok[i + 1] || q).s)) { q.s = 'opacnych'; tok[i + 1].s = 'tinktur'; continue; }
      // „hlava kančí“, „lví hlava“, „hlava berana“: jméno figury, ne hlava štítu; hlavy, které dílna nemá, jsou jedno neznámé slovo
      if (/^hlav(a|y|u|ou|ami)?$/.test(q.s) || ZVIRECI.test(q.s)) {
        const r = tok[i + 1], h = /^hlav/.test(q.s), a = h ? r : q, j = h ? q : r;
        if (r && (h ? ZVIRECI.test(r.s) && (!/[ei]$/.test(r.s) || /[íé]$/.test(r.p) || !/[ěščřžýáíéúů]/i.test(zdroj)) || ZVIRETE[r.s] : /^hlav(a|y|u|ou|ami)?$/.test(r.s))) {
          const pr = h && ZVIRETE[a.s] || a.s, umi = (REJ[j.s] || []).some(k => k.adj.includes(pr));
          if (umi) { if (h) { tok[i] = { s: pr, p: a.p, od: a.od }; tok[i + 1] = j; } i++; } else tok.splice(i, 2, { s: 'zviratkohlava', p: q.p + ' ' + r.p, od: q.od });
          continue;
        }
      }
      if (/^[,;.:()]$|^\d|^por\d/.test(q.s)) continue;
      const cast = q.s.split('-'), o = cast.map(oprava); if (o.some(Boolean)) { const w = cast.map((c, k) => o[k] || (q.p.split(/\s*-\s*/)[k] || c).toLowerCase()), novy = w.map(bez).join('-'); if (cast.length < 2 || slozene(novy)) { if (zaklad(novy) !== zaklad(q.s) && zaklad(q.s) !== novy) pz(R.preklep, { a: q.p, b: w.join('-') }); q.s = novy; } }
    }
    let poslT = null;                            // poslední přečtená tinktura („téže barvy“)
    const t = i => (tok[i] || { s: '' }).s, vyt = (i, co) => { if (tok[i]) chyby.push({ slovo: tok[i].p, od: tok[i].od, co: co.v ? co : { v: co, p: {} } }); };
    const konec = i => i >= tok.length || t(i) === '.';
    const HRANICE = /^([,;:()]|a|se?|ve?|nad|pod|na|o|po|do|mezi|jako|pres|provazen.*|prelozen.*|prevysen.*|nahore|dole|vpravo|vlevo|kosmo|sikmo|vodorovne|vedle|doleva|hrotem|teze|stejne)$/, naHranici = i => konec(i) || HRANICE.test(t(i));
    /** Přívlastky za jménem: „lev zlatý“, „hlava kančí černá“. Platí, jen když za nimi věta pokračuje dál (jinak patří k dalšímu jménu). */
    function zaJmenem(i, jeste) { let tin = null; const pri = []; for (; !konec(i); i++) { const s = t(i), x = tinkt(s); if (x && !tin) tin = x; else if (PRID.has(s) && !REJ[s] || jeA(s, 'zkřížen') || jeste && jeste(s)) pri.push(s); else break; } return (tin || pri.length) && naHranici(i) ? { tin, pri, i } : null; }
    let popsano = false, cekaTin = [];

    /* ---------- skupina figur ---------- */
    function figP(i0) {
      let i = i0, n = 0, rady = '', poStranach = false, tin = null, zrc = 0, pol = '', rost = 0, kriz = false, korunka = null; const pri = [];
      for (; !konec(i); i++) {
        const s = t(i), x = tinkt(s);
        if (POCTY[s] && !n) n = POCTY[s]; else if (/^\d+$/.test(s) && !n && +s > 0 && +s <= J.MAX_POCET) n = +s;
        else if (s === '(') { const r = []; let str = false; for (i++; !konec(i) && t(i) !== ')'; i++) if (/^\d+$/.test(t(i))) r.push(t(i)); else if (/^(nahore|dole|vpravo|vlevo)$/.test(t(i))) str = true; rady = r.join(','); poStranach = str; }
        else if (x && jeA(t(i + 1), 'korunovan') && (/ě$/.test(tok[i].p) || /[rř]e$/.test(tok[i].p))) korunka = x; else if (s === ',' && tin && tinkt(t(i + 1)) && jeA(t(i + 2), 'korunovan')) continue;
        else if (x) tin = x;
        else if (s === 'zkrizen' || jeA(s, 'zkřížen')) { kriz = true; pri.push(s); }
        else if (s === 'doleva' || s === 'vlevo' && jeA(t(i + 1), 'obrácen')) { zrc = 1; if (jeA(t(i + 1), 'obrácen') || jeA(t(i + 1), 'otočen') || /^hledic/.test(t(i + 1))) i++; }
        else if (s === 'dolu' && jeA(t(i + 1), 'obrácen')) { pol = 'dolu'; i++; } else if (jeA(s, 'převrácen')) pol = 'dolu';
        else if ((s === 'kosmo' || s === 'sikmo' || s === 'vodorovne') && (jeA(t(i + 1), 'položen') || jeA(t(i + 1), 'postaven'))) { pol = s === 'vodorovne' ? 'lezici' : s; i++; }
        else if ((s === 'kosmo' || s === 'sikmo') && (tinkt(t(i + 1)) || REJ[t(i + 1)])) pol = s;
        else if (/^(rostouc|vyrustajic)(i|im|ich|imi)$/.test(s)) rost = 1;
        else if (REJ[s] && !(PRID.has(s) && REJ[t(i + 1)])) break;
        else if (PRID.has(s)) pri.push(s);
        else return null;
      }
      const kand = REJ[t(i)]; if (!kand) return null;
      const za = zaJmenem(i + 1); if (za) { if (za.tin && tin) za.i = i + 1; else { tin = tin || za.tin; za.pri.forEach(s => { if (jeA(s, 'zkřížen')) kriz = true; pri.push(s); }); } }
      // nejlépe odpovídající figura: shoda přívlastků a dovětku
      let nej = null; const seen = new Set();
      for (const k of kand) { let sk = 0; const zb = pri.slice(); for (const a of k.adj) { const q = zb.findIndex(z => z === a || z.slice(0, -1) === a.slice(0, -1) || z.replace(/(y|a|e|i|ych|ym|ou|ymi|ich|im|imi)$/, '') === a.replace(/(y|a|e|i|ych|ym|ou|ymi|ich|im|imi)$/, '')); if (q >= 0) { zb.splice(q, 1); sk += 4; } else sk -= 1; } const suf = k.suf.length && k.suf.every((w, j) => t(i + 1 + j) === w); if (k.suf.length) sk += suf ? 6 : -1.5; sk -= zb.filter(z => !/^zkrizen/.test(z)).length * 3; if (['lev', 'orlice', 'hvezda', 'vez'].includes(k.id)) sk += 0.1; if (FIG[k.id].def) sk += 0.05 + PORADI_VL.indexOf(k.id) * 1e-4; if (!nej || sk > nej.sk) nej = { sk, k, suf, zb }; seen.add(k.id); }
      let f = FIG[nej.k.id]; const g = { id: f.id, t: tin, n: n || 1, misto: 'stred', zrc, pol, rost, rozm: rady }; if (poStranach) g.str = 1; if (korunka && Object.values(S_KORUNOU).includes(f.id)) g.c = korunka; const slovo = i; i++; if (nej.suf) i += nej.k.suf.length; else if (za) i = za.i;
      const vJmene = !kand.some(k => k.id === f.id && k.i > 2);      // „lev“, ne „lvem“: vše za „s“ patří k němu
      if (kriz && f.id !== 'kladivka') { g.rozm = 'kriz'; g.n = 2; if (n > 2) pz(R.kriz); }
      const zbyle = nej.zb.filter(z => !/^zkrizen/.test(z)); if (zbyle.length) pz(R.privlastek, { p: zbyle.map(z => (tok.find(q => q.s === z) || { p: z }).p).join(' '), f: jadroJmena(f) });
      if (!n && !kriz && [1, 2, 4].includes(nej.k.i) && ![0, 3].some(q => bez(f.n[q].replace('^', ' ')) === bez(f.n[nej.k.i].replace('^', ' '))) && !f.mnoz && kand.every(k => k.id !== f.id || ![0, 3].includes(k.i))) { g.n = rady ? rady.split(',').reduce((a, x) => a + +x, 0) : 2; }
      // dovětky
      for (;;) {
        const s = t(i);
        if (s === 'vedle' && t(i + 1) === 'sebe') { g.rozm = 'vedle'; i += 2; } else if ((s === 'pod' || s === 'nad') && t(i + 1) === 'sebou') { g.rozm = 'pod'; i += 2; }
        else if ((s === 'kosmo' || s === 'sikmo') && t(i + 1) === 'za' && t(i + 2) === 'sebou') { g.rozm = s; i += 3; } else if ((s === 'do' || s === 'v') && /^kruhu$/.test(t(i + 1))) { g.rozm = 'kruh'; i += 2; }
        else if (s === '(' && /^\d+$/.test(t(i + 1))) { const r = []; for (i++; !konec(i) && t(i) !== ')'; i++) if (/^\d+$/.test(t(i))) r.push(t(i)); i++; g.rozm = r.join(','); }
        else if ((s === ',' || s === '(' || POCTY[s]) && (q => POCTY[t(q)] && t(q + 1) === 'nad' && POCTY[t(q + 2)] && POCTY[t(q)] + POCTY[t(q + 2)] === g.n)(POCTY[s] ? i : i + 1)) { const q = POCTY[s] ? i : i + 1; g.rozm = `${POCTY[t(q)]},${POCTY[t(q + 2)]}`; i = q + 3; if (s === '(' && t(i) === ')') i++; }     // „dvě nad jednou“
        else if ((s === ',' || s === '(' || POCTY[s]) && (q => POCTY[t(q)] && t(q + 1) === 'nahore' && /^(a|,)$/.test(t(q + 2)) && POCTY[t(q + 3)] && t(q + 4) === 'dole' && POCTY[t(q)] + POCTY[t(q + 3)] === g.n)(POCTY[s] ? i : i + 1)) { const q = POCTY[s] ? i : i + 1; g.rozm = `${POCTY[t(q)]},${POCTY[t(q + 3)]}`; i = q + 5; if (s === '(' && t(i) === ')') i++; }     // „dvě nahoře a jedna dole“
        else if (/^(hledic|obracen|otocen)/.test(s) && /^(doleva|vlevo|doprava|vpravo)$/.test(t(i + 1))) { if (/^(dolev|vlev)/.test(t(i + 1))) g.zrc = 1; i += 2; }
        else if (s === 'doleva' && naHranici(i + 1)) { g.zrc = 1; i++; }
        else if (/^(teze|stejne)$/.test(s) && /^(barvy|tinktury)$/.test(t(i + 1))) { if (!g.t) g.t = poslT; i += 2; }
        else if (s === 'hrotem' && /^(dolu|nahoru|vzhuru)$/.test(t(i + 1))) { if (t(i + 1) === 'dolu') g.pol = 'dolu'; i += 2; }
        else if (s === 've' && t(i + 1) === 'skoku' && !nej.suf) { if (/^kracejici|^bezici/.test(bez(f.n[0]))) pz(R.privlastek, { p: 've skoku', f: jadroJmena(f) }); i += 2; }      // lev, gryf a jednorožec jsou ve skoku vždycky
        else if (s === 'o' && (POCTY[t(i + 1)] || /^\d+$/.test(t(i + 1))) && !konec(i + 2)) { const n1 = POCTY[t(i + 1)] || +t(i + 1), hv = /^hvezda/.test(f.id) && /^(hrot|cip)/.test(t(i + 2)) && { 5: 'hvezda5', 6: 'hvezda', 8: 'hvezda8' }[n1]; if (hv) { f = FIG[hv]; g.id = hv; } else pz(R.podrobnost, { p: [0, 1, 2].map(q => tok[i + q].p).join(' ') }); i += 3; }
        else if (/^opacn(ych|e)$/.test(s) && /^tinktur/.test(t(i + 1))) { g.t = 'opacna'; i += 2; }
        else if (s === 'jako' && /^ve?$/.test(t(i + 1)) && /^stit/.test(t(i + 2))) { g.jako = 1; i += 3; }
        else if ((s === 'doleva' || s === 'vlevo') && jeA(t(i + 1), 'obrácen') && (konec(i + 2) || /^(,|;|a|s|se|v|ve|nad|pod)$/.test(t(i + 2)))) { g.zrc = 1; i += 2; }
        else if ((s === 's' || s === 'se') && !g.cast) {
          let j = i + 1, neco = false, ded = null; const jeCast = q => { while (!konec(q) && tinkt(t(q))) q++; return Object.values(CAST7).some(w => w.includes(t(q)) && t(q) !== 'a') ? q : -1; };
          for (;;) {
            let r = castP(f, j, ded);
            // orlice „s perizoniem“ a lev „se zlatou korunou“ jsou jiné kresby téže figury
            if (!r) { const jina = dvojniciPostoje[jadroJmena(f)].concat(vJmene && S_KORUNOU[f.id] || []).map(x => FIG[x]).find(x => x !== f && castP(x, j, ded)); if (jina) { f = jina; g.id = f.id; r = castP(f, j, ded); } }
            if (r) { neco = true; g[r.k] = ded = r.t; j = r.i; }
            else if (vJmene && t(j) === 'cimburim' && ['vez', 'hrad', 'hradba', 'brana', 'most'].includes(f.id)) { neco = true; j++; }
            else if ((!neco || vJmene) && tinkt(t(j)) && (!neco || jeCast(j) > 0)) { let q = j; while (!konec(q) && (tinkt(t(q)) || t(q) === 'a')) q++; ded = tinkt(t(j)); vyt(q, { v: R.cast, p: { f: jadroJmena(f) } }); neco = true; j = Math.min(q + 1, tok.length); }
            else if (vJmene && jeCast(j) === j) { if (!Object.values(f.casti).some(c => CAST7[c.co].includes(t(j)) || c.co === 'zbroj' && ZBROJ.includes(t(j)))) if (S_KORUNOU[f.id] && t(j) === 'korunou') { f = FIG[S_KORUNOU[f.id]]; g.id = f.id; } else vyt(j, { v: R.cast, p: { f: jadroJmena(f) } }); neco = true; j++; }
            else break;
            if ((t(j) === 'a' || t(j) === ',') && (castP(f, j + 1, ded) || dvojniciPostoje[jadroJmena(f)].some(x => castP(FIG[x], j + 1, ded)) || vJmene && (jeCast(j + 1) > 0 || t(j + 1) === 'cimburim'))) j++; else break;
          }
          if (!neco) break; i = j; g.cast = 1;
        } else break;
      }
      if (g.t) poslT = g.t; else if (!g.jako) cekaTin.push(g); delete g.cast; void slovo; void seen; void i0;
      return { g, i };
    }
    const ZBROJ = ['jazykem', 'drapy', 'zobakem', 'paraty', 'spary', 'kly', 'kopyty'];
    function castP(f, i, ded) {                  // „červenou zbrojí“, „zlatým semeníkem“, „jazykem červeným“; ded = tinktura předchozí části („korunou a zbrojí“)
      const pred = tinkt(t(i)), z = pred ? i + 1 : i;
      for (const k of ['b', 'c']) {
        const c = f.casti[k]; if (!c) continue; const w = CAST7[c.co]; let q = -1;
        if (w.every((x, j) => t(z + j) === x)) q = z + w.length;
        else if (w.includes('a') && w.includes(t(z)) && t(z) !== 'a') q = t(z + 1) === 'a' && w.includes(t(z + 2)) ? z + 3 : z + 1;      // „černou branou“ místo „branou a okny“
        else if (c.co === 'zbroj' && ZBROJ.includes(t(z))) q = z + 1;
        if (q < 0) continue; const za = !pred && tinkt(t(q)) && naHranici(q + 1) ? tinkt(t(q++)) : null, tt = pred || za || ded; if (!tt) return null;
        if (c.co === 'zbroj' && t(q) === 'a' && t(q + 1) === 'jazykem') q += 2; return { k, t: tt, i: q };
      }
      return null;
    }

    /* ---------- přídavná jména štítu a polí ---------- */
    function pridP(i, poCarku) {
      const v = { tin: [], krat: 0, rez: '', smer: '', typ: '', dal: '', pos: [], lem: null, poset: null, stredni: false, i }; let cur = '';
      for (; !konec(v.i); v.i++) {
        const j = v.i, s = t(j), x = tinkt(s), sl = slozene(s);
        if (s === ',' && poCarku) break; if (s === ',' || s === 'cely' || s === 'celem') continue;
        if (jeA(t(j + 1), 'lemovan') && (x || sl)) { v.lem = { t: x || sl[0] }; v.i++; continue; }
        if (x && /ymi$/.test(s) || POCTY[s]) { const z = cekaTin.length, r = figP(j); cekaTin.length = z; if (r && (jeA(t(r.i), 'poset') || jeA(t(r.i), 'posypan'))) { v.poset = { id: r.g.id, t: r.g.t || 'zlata' }; v.i = r.i; continue; } break; }
        if (x && /[eě]$/.test(tok[j].p) && ['a', ','].includes(t(j + 1)) && tinkt(t(j + 2)) && /[eě]$/.test(tok[j + 2].p)) { v.tin = [x]; while (['a', ','].includes(t(v.i + 1)) && tinkt(t(v.i + 2))) { v.tin.push(tinkt(t(v.i + 2))); v.i += 2; } continue; }      // „stříbrně a modře“
        if (sl) { v.tin = sl; continue; } if (x) { v.tin = [x]; continue; }
        const kr = KRAT.findIndex(k => k && bez(k) === s); if (kr > 0) { v.krat = kr; continue; } if (/krat$/.test(s)) { v.krat = 9; continue; }
        if (s === 'kosmo' || s === 'sikmo') { v.smer = s; continue; }
        const ty = ['dělen', 'polcen', 'čtvrcen', 'šachovan', 'routovan', 'štenýřovan'].find(k => jeA(s, k)); if (ty) { if (v.typ && v.dal) v.dal += ' ' + bez(ty); else v.typ = bez(ty); continue; }
        if (s === 'a' && ['dole', 'nahore', 'vlevo', 'vpravo'].includes(t(j + 1)) && v.typ) { v.dal = t(j + 1); v.i++; continue; }
        if (rezTok(s)) { v.rez = rezTok(s); continue; }
        const p = poz(s); if (p) { if (p.por != null) { v.pos.push({ por: p.por }); cur = ''; } else if (cur && v.pos.length) v.pos[v.pos.length - 1].k += ' ' + p.k; else { v.pos.push({ k: p.k }); cur = p.k; } continue; }
        if (s === 'a' && v.pos.length && poz(t(j + 1))) { cur = ''; continue; }
        if (jeM(s, 'středn')) { v.stredni = true; continue; }
        break;
      }
      return v;
    }
    function poz(s) { if (/^por\d+$/.test(s)) return { por: +s.slice(3) - 1 }; for (const k of ['horn', 'doln', 'prostredn']) if (jeM(s, k)) return { k }; for (const k of ['prav', 'lev']) if (jeA(s, k)) return { k }; for (const k in POR) if (jeA(s, k) || jeM(s, k) || k === 'prv' && jeM(s, 'prvn')) return { por: POR[k] }; return null; }
    /** Zkusí přečíst „v … štítě / poli / středním štítku / hlavě štítu“ nebo totéž v 1. pádě. */
    function cil(i) {
      const v = pridP(/^(v|ve|na)$/.test(t(i)) ? i + 1 : i), h = t(v.i); let co = null, dl = 1;
      if (/^stit(e|u)?$/.test(h)) co = 'stit'; else if (/^(pole|poli|polich)$/.test(h)) co = 'pole'; else if (/^(stitek|stitk(u|em))$/.test(h) && v.stredni) co = 'stredni'; else if (/^(hlava|hlave|pata|pate)$/.test(h) && /^(stitu|pole|stitku)$/.test(t(v.i + 1))) { co = /^h/.test(h) ? 'hlava' : 'pata'; dl = 2; }
      if (!co) return null; v.co = co; v.i += dl; if (/^(je|jsou)$/.test(t(v.i)) && (co === 'stit' || co === 'pole')) v.i++;
      // „pole modré“, „štítek modrý“, „hlava štítu červená“ – přívlastky za jménem
      if (!v.tin.length && v.typ && slozene(t(v.i)) && naHranici(v.i + 1)) v.tin = slozene(t(v.i++));      // „dvakrát dělený štít černo-stříbrno-červený“
      if (!v.tin.length && !v.typ && !konec(v.i)) { let z = pridP(v.i); if (z.pos.length || !konec(z.i) && !/^[,;:()a]$/.test(t(z.i)) && t(z.i - 1) !== ',') z = pridP(v.i, true); if ((z.tin.length || z.typ) && !z.pos.length) { const kon = z.i; if (konec(kon) || [',', ';', 'a', ':', '(', ')', 's', 'se'].includes(t(kon)) || t(kon - 1) === ',') for (const k of ['tin', 'krat', 'rez', 'smer', 'typ', 'dal', 'lem', 'poset']) { if (z[k] && (k !== 'tin' || z.tin.length)) v[k] = z[k]; v.i = kon; } } }
      if (!v.lem && t(v.i) === ',' && tinkt(t(v.i + 1)) && jeA(t(v.i + 2), 'lemovan')) { v.lem = { t: tinkt(t(v.i + 1)) }; v.i += 3; }      // „dělený štít, zlatě lemovaný“
      return v;
    }
    /** Pole bez slova „pole“: „v levém modrém zlatá hvězda“, „horní zlaté, dolní červené“, „nahoře zlatý, dole červený“; pos = už přečtené strany. */
    function zkratka(i, pos) {
      const vF = /^ve?$/.test(t(i)); if (vF) i++; if (!pos) { pos = []; for (let nova = true; ; i++) { const p = poz(t(i)); if (p) { if (p.por != null || nova) pos.push(Object.assign({}, p)); else pos[pos.length - 1].k += ' ' + p.k; nova = p.por != null; } else if ((t(i) === 'a' || t(i) === ',') && pos.length && poz(t(i + 1)) && !(t(i) === ',' && !vF)) nova = true; else break; } }
      if (!pos.length) return null; let v = pridP(i, true);
      if ((v.tin.length || v.typ) && !v.pos.length && !v.stredni && (konec(v.i) || /^([,;:()]|a|se?)$/.test(t(v.i)) || v.typ && !tinkt(t(v.i)))) { /* celé přívlastky */ } else if (vF && tinkt(t(i)) && /em$/.test(t(i))) v = Object.assign(pridP(tok.length), { tin: [tinkt(t(i))], i: i + 1 }); else if (vF && !tinkt(t(i)) && (REJ[t(i)] || HERJ[t(i)] || PRID.has(t(i)))) v = Object.assign(pridP(tok.length), { i }); else return null;
      v.pos = pos; v.co = 'pole'; return v;
    }
    function vypln(v, o) {                       // přívlastky → výplň pole
      if (v.lem) o.lem = v.lem; if (v.poset) o.poset = v.poset;
      const tt = v.tin; if (v.typ && /^(sachovan|routovan|stenyrovan)$/.test(v.typ)) { o.vyp = { vz: { sachovan: 'sach', routovan: 'rout', stenyrovan: 'sten' }[v.typ], a: tt[0] || 'stribrna', b: tt[1] || 'cervena' }; return true; }
      if (v.typ && v.krat > 2) { if (v.typ === 'ctvrcen') return false; o.vyp = { vz: v.smer === 'kosmo' ? 'kos' : v.smer === 'sikmo' ? 'sik' : v.typ === 'polcen' ? 'pol' : 'del', a: tt[0] || 'stribrna', b: tt[1] || 'cervena', n: v.krat, rez: v.rez || 'rovny' }; return true; }
      if (v.typ) return false; if (tt.length) o.vyp = { vz: 'plna', a: tt[0] }; return true;
    }
    const druhDeleni = v => { const d = v.typ; return v.dal ? ({ 'delen dole polcen': 'del_dole', 'delen nahore polcen': 'del_nahore', 'polcen vlevo delen': 'pol_vlevo' })[d + ' ' + v.dal] : v.krat === 2 ? (v.smer ? '' : { delen: 'deleny2', polcen: 'polceny2' }[d]) : v.smer ? { delen: v.smer, ctvrcen: v.smer === 'kosmo' ? 'kosmo_ctvrceny' : '' }[d] : { delen: 'deleny', polcen: 'polceny', ctvrcen: 'ctvrceny' }[d]; };
    const tinPoli = (v, pole) => { const n = pole.length, k = v.tin; if (!k.length) return; const q = n === 4 && k.length === 2 ? [k[0], k[1], k[1], k[0]] : k; if (k.length === 1) pz(R.dve); if (q.length !== n && k.length > 1 && !(n === 3 && k.length === 2)) pz(R.pocet, { a: k.length, b: n }); pole.forEach((p, i) => { p.vyp.a = q[i % q.length]; }); };
    /** Pole nebo štítek se dál dělí: založí o.pod; bez tinktur čekají popisy jeho polí, dokud neskončí věta nebo závorka. */
    function poddel(v, o, i0) {
      const kl = druhDeleni(v); if (!kl) { vyt(i0, R.deleni); return; }
      const p = o.pod = { deleni: kl, rez: v.rez || 'rovny', pole: Array.from({ length: J.DELENI[kl].n }, noveP) }; tinPoli(v, p.pole);
      if (!v.tin.length) { if (patra.length >= J.MAX_HLOUBKA) vyt(i0, R.poddeleni); patra.push({ o, zav: t(v.i) === '(' }); if (/^[:(]$/.test(t(v.i))) v.i++; }
    }
    const noveP = () => ({ vyp: { vz: 'plna', a: null }, figs: [] });
    let ctx = e.pole[0]; const patra = [];     // patra = rozepsaná dál dělená pole [{o: obsah s .pod, zav: v závorce}]
    function pouzij(v, i0) {
      const pat = patra.length ? patra[patra.length - 1].o : null, uz = pat ? pat.pod : e;
      if (v.co === 'pole' && !v.pos.length && !pat && e.pole.length === 1) v.co = 'stit';
      if (v.co === 'stit') {
        popsano = true; const o = e.pole[0];
        if (vypln(v, o)) { ctx = o; return; }
        const kl = druhDeleni(v);
        if (!kl) { vyt(i0, R.deleni); ctx = o; return; }
        const n = J.DELENI[kl].n; e.deleni = kl; if (v.rez) e.rez = v.rez; const old = e.pole[0]; e.pole = Array.from({ length: n }, noveP); if (old.figs.length || old.her) e.celek = Object.assign(old, {}); delete e.celek.vyp; delete e.celek.lem; delete e.celek.poset; if (v.lem) e.celek.lem = v.lem;
        tinPoli(v, e.pole);
        ctx = e.celek; return;
      }
      if (v.co === 'stredni') { const o = uz.stredni = uz.stredni || noveP(); if (!vypln(v, o)) poddel(v, o, i0); ctx = o; return; }
      if (v.co === 'hlava' || v.co === 'pata') { const cil = pat || (e.pole.length === 1 ? e.pole[0] : e.celek); cil[v.co] = { t: v.tin[0] || 'stribrna', rez: v.rez || 'rovny', fig: null }; ctx = { kus: cil[v.co], figs: [] }; return; }
      // pole děleného štítu
      const map = POLOZKY[uz.deleni] || [], idx = v.pos.map(p => p.por != null ? (p.por < uz.pole.length ? p.por : -1) : map.findIndex(m => bez(m) === p.k || bez(m).split(' ').sort().join(' ') === p.k.split(' ').sort().join(' ')));
      if (!idx.length || idx.includes(-1)) { vyt(i0, uz.pole.length === 1 ? R.nedeleny : R.pole); ctx = noveP(); return; }
      const o = noveP(), stara = uz.pole[idx[0]].vyp.a; idx.forEach(k => { uz.pole[k] = o; }); if (!vypln(v, o)) poddel(v, o, i0); if (!v.tin.length) o.vyp.a = stara; ctx = o;
    }

    /* ---------- hlava, pata, heroldská figura ---------- */
    function kusP(i, jen) {
      let tin = null, rez = 'rovny'; for (; !konec(i); i++) { const s = t(i), x = tinkt(s); if (x) tin = x; else if (rezTok(s)) rez = rezTok(s); else break; }
      const s = t(i); let k = /^hlav(a|ou|u|y|e)$/.test(s) ? 'hlava' : /^pat(a|ou|u|y|e)$/.test(s) ? 'pata' : null; if (/^(troj|dvoj|ctyr)vrsi(m)?$/.test(s) && (!jen || jen === 'pata')) { k = 'pata'; rez = 'oblouk'; tin = tin || 'zelena'; pz(R.trojvrsi, { p: tok[i].p }); } if (/^travnik(em|u)?$/.test(s)) { k = 'pata'; tin = tin || 'zelena'; } if (/^(navrsi|pahorek|pahorku|kopec|kopce|kopci|vrch|vrchu)m?$/.test(s)) { k = 'pata'; rez = 'oblouk'; tin = tin || 'zelena'; }
      if (!k || jen && k !== jen || REJ[s] && REJ[s].some(q => q.adj.includes(t(i + 1)))) return null; i++; if (/^(stitu|pole)$/.test(t(i))) i++; if (!tin) { const z = zaJmenem(i, rezTok); if (z && z.tin) { tin = z.tin; z.pri.forEach(q => { rez = rezTok(q) || rez; }); i = z.i; } } const o = { t: tin || (k === 'pata' ? 'zelena' : 'stribrna'), rez, fig: null };
      if (/^se?$/.test(t(i))) { const z = cekaTin.length, r = figP(i + 1); if (r) { o.fig = r.g; i = r.i; } else cekaTin.length = z; }
      return { k, o, i };
    }
    function herP(i) {
      let n = 1, tin = null, rez = 'rovny', mod = '', k = '';
      for (; !konec(i); i++) {
        const s = t(i), x = tinkt(s); if (POCTY[s]) n = POCTY[s]; else if (x) tin = x; else if (s === 'nahore' && rezTok(t(i + 1))) continue; else if (jeA(s, 'kosm')) k = 'kosme'; else if (jeA(s, 'šikm')) k = 'sikme'; else if (jeA(s, 'ondřejsk')) k = 'ondrejsky'; else if (jeA(s, 'prav')) k = 'bok_p'; else if (jeA(s, 'lev')) k = 'bok_l'; else if (rezTok(s) && rezTok(s) !== 'oblouk') rez = rezTok(s); else { const q = Object.entries(MODK).find(z => jeA(s, z[1])); if (q) { mod = q[0]; continue; } if (jeA(s, 'heroldsk')) continue; break; }
      }
      const kan = HERJ[t(i)]; if (!kan) return null; let typ = kan.has(k) ? k : [...kan].find(q => !HER[q].k); if (!typ || k && typ !== k) return null; if (typ === 'ondrejsky' && mod === 'zkracene') return null;
      const za = zaJmenem(i + 1, q => rezTok(q) && rezTok(q) !== 'oblouk' || Object.values(MODK).some(z => jeA(q, z)));
      if (za && !(tin && za.tin)) { tin = tin || za.tin; for (const q of za.pri) { if (rezTok(q)) rez = rezTok(q); const md = Object.entries(MODK).find(z => jeA(q, z[1])); if (md) mod = md[0]; } i = za.i - 1; }
      if (tin) poslT = tin;
      return { h: { typ, t: tin, n, rez, mod }, i: i + 1 };
    }

    /* ---------- přilba a klenot ---------- */
    function prilbaP(i) {
      let sl = null, typ = ''; for (; !konec(i); i++) {
        const s = t(i); if (/^klenot/.test(s) || s === 'v' && /^klenot/.test(t(i + 1))) break; if (/^kolc/.test(s)) typ = 'kolci'; else if (/^(mrizkov|turnaj)/.test(s)) typ = 'mrizkova'; else if (/^(kbelikov|hrncov)/.test(s)) typ = 'kbelikova'; else if (/^korun/.test(s)) e.ozdoba = 'korunka'; else if (/^tocenic/.test(s)) { e.ozdoba = 'tocenice'; if (sl) e.pokryv = { a: sl[0], b: sl[1] || sl[0] }; } else if (/^(prikryvadl|pokryvadl|prikryvk)/.test(s)) { if (!sl && slozene(t(i + 1))) sl = slozene(t(++i)); if (sl) e.pokryv = { a: sl[0], b: sl[1] || sl[0] }; }
        else if (slozene(s)) sl = slozene(s); else if (tinkt(s)) sl = [tinkt(s)]; else if (!/^(prilb|helm|na|stit|s|se|a|,|:)/.test(s)) vyt(i, R.prilba);
      }
      e.prilba = typ || (e.prilba === 'zadna' ? 'kolci' : e.prilba); return i;
    }
    function limecP(i) { let tin = null, n = 3; if (tinkt(t(i))) tin = tinkt(t(i++)); if (!/^turnaj(sk|ov)/.test(t(i)) || !/^lim(ec|ce|cem)$/.test(t(i + 1))) return null; i += 2; if (!tin && tinkt(t(i))) tin = tinkt(t(i++)); if (/^se?$/.test(t(i)) && (POCTY[t(i + 1)] || /^\d$/.test(t(i + 1))) && /^(lalok|cip|pruh)/.test(t(i + 2))) { n = POCTY[t(i + 1)] || +t(i + 1); i += 3; } return { l: { t: tin || 'cervena', n }, i }; }
    const vetaMa = (i, re) => { for (; !konec(i); i++) if (re.test(t(i))) return true; return false; };
    function korunaP(i) {
      const w = []; for (; !konec(i); i++) w.push(t(i)); const s = ' ' + w.join(' ') + ' '; const P = { 3: 3, tremi: 3, 5: 5, peti: 5, 7: 7, sedmi: 7, 9: 9, deviti: 9 }, m = / (\S+) (listy|perlami) /.exec(s), n = m && P[m[1]];
      const typ = /oblouk/.test(s) || / zavren/.test(s) ? 'oblouky' : / hradebni | zden/.test(s) ? 'hradebni' : /cepici/.test(s) ? 'cepice' : m && m[2] === 'perlami' && n > 4 ? 'perly' + n : m && m[2] === 'listy' && n < 6 ? 'listy' + n : !m ? 'listy5' : ''; if (typ) e.koruna = { typ }; else vyt(i - 1, R.koruna); return i;
    }
    /** „Štít obtočený …“, „Pod štítem na … stuze …“, „Za štítem …“ */
    function odznakP(i, typ) {
      let tin = null; if (typ === 'retez') { for (; !konec(i) && !/^zaves/.test(t(i)); i++) if (tinkt(t(i))) tin = tinkt(t(i)); i++; } else if (typ === 'stuha') { i += 2; if (t(i) === 'na') { if (tinkt(t(i + 1))) tin = tinkt(t(i + 1)); while (!konec(i) && !/^stu(ze|hou)/.test(t(i))) i++; i++; } if (/^zaves/.test(t(i))) i++; } else i += 2;
      const r = konec(i) ? null : figP(i); if (!r) { if (!konec(i)) vyt(i, R.odznak); while (!konec(i)) i++; if (typ !== 'kriz') e.odznak = { typ, t: tin }; return i; }
      e.odznak = { typ: typ === 'kriz' && r.g.rozm === 'kriz' ? 'zkrizene' : typ, t: tin, fig: r.g }; return dojed(r.i, R.odznak);
    }
    function dojed(i, co) { while ([',', 'a'].includes(t(i))) i++; if (!konec(i)) { vyt(i, co); while (!konec(i)) i++; } return i; }
    function stitonosP(i) {
      const s = { p: null, l: null, puda: null }; let kde = '', byl = false; i++;
      while (!konec(i)) {
        const q = t(i); if ([',', 'a', 'jsou', 'je', ':'].includes(q)) { i++; continue; } if (q === 'vpravo') { kde = 'p'; i++; continue; } if (q === 'vlevo') { kde = 'l'; i++; continue; }
        if (q === 'na' || /^stojic/.test(q)) { if (q !== 'na') i++; const tt = tinkt(t(i + 1)), j = tt ? i + 2 : i + 1; if (/^travnik/.test(t(j))) s.puda = { typ: 'travnik', t: tt || 'zelena' }; else if (/^arabesce/.test(t(j))) s.puda = { typ: 'arabeska', t: tt || 'zlata' }; else vyt(j, R.stitonos); i = j + 1; continue; }
        const r = figP(i); if (!r) { vyt(i, R.stitonos); while (!konec(i)) i++; break; } if (!J.STITONOSI.includes(r.g.id) && FIG[r.g.id].sk !== 'vlastni') { vyt(i, { v: R.stitonosFig, p: { f: jadroJmena(FIG[r.g.id]) } }); i = r.i; continue; }
        if (kde) s[kde] = r.g; else if (!byl) s.p = s.l = r.g; else s.l = r.g; byl = true; i = r.i;
      }
      if (byl) e.stitonosi = s; return i;
    }
    function klenotP(i) {
      while (/^(:|je|tvori)$/.test(t(i))) i++;
      const k = { doplnek: 'zadny', fig: null }; const dop = i0 => { // křídla, rohy, pera
        let j = i0, tin = []; for (; !konec(j); j++) { const s = t(j), x = tinkt(s), sl = slozene(s); if (sl) tin = sl; else if (x) tin.push(x); else if (POCTY[s] || s === 'a' || /^(orl|buvol|pstros)i/.test(s)) continue; else break; }
        const s = t(j), d = /^kridl/.test(s) ? 'kridla' : /^roh/.test(s) ? 'rohy' : /^per/.test(s) ? 'pera' : null; if (!d || !/^(orl|buvol|pstros)/.test(t(j - 1))) return null; return { d, tin, i: j + 1 };
      };
      let d = dop(i); const vic = d && (d.tin.length === 2 || POCTY[t(i)]);
      if (d && vic) i = d.i; else { d = null; const r = figP(i); if (r) { k.fig = r.g; i = r.i; } if (/^(mezi|pred)$/.test(t(i))) { d = dop(i + 1); if (d) i = d.i; } }
      if (d) { k.doplnek = d.d; k.da = d.tin[0]; k.db = d.tin[1] || d.tin[0]; }
      if (k.fig && k.fig.jako) { const vz = vzorVeStitu({ pole: e.pole, celek: e.celek, stredni: e.stredni }, k.fig.id) || (obsahy(e).flatMap(o => o.figs || [])[0]); if (vz) k.fig = Object.assign({}, vz, { rost: k.fig.rost, n: 1, rozm: '' }); }
      if (k.fig || d) e.klenot = k; if (!konec(i)) { vyt(i, R.klenot); while (!konec(i)) i++; } return i;
    }

    /* ---------- hlavní průchod ---------- */
    let i = 0, zac = true, misto = 'stred', dalsi = [], posledni = null, mezi = false; const SMERY = { nahore: 'horn', dole: 'doln', vpravo: 'prav', vlevo: 'lev', uprostred: 'prostredn' };
    while (i < tok.length) {
      const s = t(i);
      if (s === '.') { i++; zac = true; misto = 'stred'; if (ctx.kus || patra.length) ctx = e.pole.length > 1 ? e.celek : e.pole[0]; patra.length = 0; continue; }
      if (patra.length && (s === ';' || s === ')')) { i++; if (s === ')' && patra[patra.length - 1].zav) patra.pop(); zac = true; misto = 'stred'; posledni = null; ctx = patra.length ? patra[patra.length - 1].o : e.pole.length > 1 ? e.celek : e.pole[0]; continue; }
      if (s === ',' || s === ';' || s === ')' || s === '(' || s === ':') { i++; continue; }
      if (zac && /^stitonos/.test(s)) { i = stitonosP(i); continue; }
      if (zac && s === 'stit' && /^(obtocen|ovinut)/.test(t(i + 1))) { i = odznakP(i + 2, 'retez'); continue; } if (zac && (s === 'za' || s === 'pod') && t(i + 1) === 'stitem') { i = odznakP(i, s === 'za' ? 'kriz' : 'stuha'); continue; }
      if (zac && /^(na|nad)$/.test(s) && (/^stit/.test(t(i + 1)) || t(i + 1) === 'obema' && /^stit/.test(t(i + 2))) && vetaMa(i, /^korun/) && !vetaMa(i, /^(prilb|klenot)/)) { i = korunaP(i); continue; }
      if (zac && s === 'na' && /^korun/.test(t(i + 1))) { i = prilbaP(i + 2); continue; }
      if (s === 'a' || s === 'je' || s === 'jsou') { i++; continue; }
      if (zac && /^(na|nad)$/.test(s) && /^stit/.test(t(i + 1)) || /^(kolci|mrizkova|turnajova|turnajska|kbelikova|hrncova)$/.test(s) && /^(prilb|helm)/.test(t(i + 1)) || zac && /^(prilb|helm|prikryvadl|pokryvadl)/.test(s)) { i = prilbaP(i); continue; }
      if (/^klenot/.test(s) || /^v$/.test(s) && /^klenot/.test(t(i + 1))) { i = klenotP(i + (s === 'v' ? 2 : 1)); continue; }
      if (s === 'pres' && /^(vse|celek|cely|cele)$/.test(t(i + 1))) { ctx = patra.length ? patra[patra.length - 1].o : e.pole.length > 1 ? e.celek : e.pole[0]; misto = 'stred'; i += /^(stit|pole)/.test(t(i + 2)) ? 3 : 2; zac = false; continue; }
      // „pod ním“, „nad ní“; „na zeleném trávníku“; „v hrotu“, „na břevnu“
      if ((s === 'pod' || s === 'nad') && /^(nim|ni|nimi|ktery.*)$/.test(t(i + 1))) { misto = s === 'pod' ? 'dole' : 'nahore'; i += 2; continue; }
      if (/^(na|z|ze)$/.test(s)) { const r = kusP(i + 1, 'pata'); if (r) { ctx.pata = r.o; i = r.i; continue; } }
      if (/^(na|v|ve)$/.test(s) && ctx.her && /^(brevn[eu]|brevnech|kulu|kulech|krokvi|krokvich|krizi|hrotu|klinu)$/.test(t(i + 1))) { misto = 'na'; i += 2; continue; }
      if (/^(na|v|ve)$/.test(s) && !ctx.her && !ctx.kus) { const z = cekaTin.length, h = herP(i + 1); if (h && h.h.t && /^(brevn|kul|krokv|kriz|hrot|klin)/.test(t(h.i - 1))) { ctx.her = h.h; misto = 'na'; i = h.i; zac = false; continue; } cekaTin.length = z; }      // „na zlatém břevnu tři hvězdy“
      if (/^(vse|oboji|obe|oba)$/.test(s) && jeA(t(i + 1), 'provázen')) { i++; continue; }
      // „v něm“, „na ní“, „v ní“
      if (/^(na|v|ve)$/.test(s) && /^(nem|nemz|ni|niz|nich|nichz)$/.test(t(i + 1))) { if (ctx.her) misto = 'na'; else if (posledni) ctx = posledni; else misto = 'stred'; i += 2; continue; }
      if (/^(se?|uprostred)$/.test(s)) { const v = pridP(i + 1); if (/^(stitek|stitkem)$/.test(t(v.i)) && !v.pos.length && (v.stredni || s === 'uprostred')) { v.co = 'stredni'; v.i++; pouzij(v, i); posledni = null; misto = 'stred'; i = v.i; zac = false; continue; } }
      // „vpravo v červeném poli …“, „nahoře zlatý, dole červený“, „v levém modrém …“
      const uzel = patra.length ? patra[patra.length - 1].o.pod : e;
      if (uzel.pole.length > 1 && (SMERY[s] || poz(s) || /^ve?$/.test(s) && poz(t(i + 1)))) {
        let j = i; const k = []; while (SMERY[t(j)]) k.push(SMERY[t(j++)]); let v = k.length ? cil(j) : null; if (v && (v.co !== 'pole' || v.pos.length)) v = null; if (v) v.pos = [{ k: k.join(' ') }];
        if (!v && !cil(i)) v = zkratka(j, k.length ? [{ k: k.join(' ') }] : null);
        if (v) { pouzij(v, i); posledni = null; misto = 'stred'; i = v.i; zac = false; continue; }
      }
      if (zac && !popsano && !cil(i)) { const v = pridP(i, true); if (v.typ && !v.pos.length && naHranici(v.i)) { v.co = 'stit'; pouzij(v, i); i = v.i; zac = false; continue; } }      // „Polceno, vpravo …“
      if (/^(v|ve|na)$/.test(s) || zac || poz(s) || jeM(s, 'středn')) { const v = cil(i); if (v) { pouzij(v, i); posledni = null; misto = 'stred'; i = v.i; zac = false; continue; } }
      zac = false;
      if (s === 'pod' && !ctx.kus) { const r = limecP(i + 1); if (r) { ctx.limec = r.l; i = r.i; continue; } }
      if (!ctx.kus && (tinkt(s) || /^turnaj/.test(s))) { const r = limecP(i); if (r) { ctx.limec = r.l; i = r.i; continue; } }
      if (s === 'pod' || s === 'nad') { const r = kusP(i + 1, s === 'pod' ? 'hlava' : 'pata'); if (r) { ctx[r.k] = r.o; i = r.i; continue; } }
      // „zlatá hvězda nad stříbrným břevnem“, „pod zlatou korunou stříbrný lev“
      if ((s === 'pod' || s === 'nad') && !ctx.kus) {
        const h = ctx.her || !ctx.figs.length ? null : herP(i + 1); if (h) { ctx.figs[ctx.figs.length - 1].misto = s === 'nad' ? 'nahore' : 'dole'; ctx.her = h.h; if (!h.h.t) cekaTin.push(h.h); i = h.i; continue; }
        const f = figP(i + 1); if (f && !f.g.str) { f.g.misto = s === 'nad' ? 'dole' : 'nahore'; ctx.figs.push(f.g); misto = 'stred'; i = f.i; continue; }
      }
      if (/^(vse|oboji|obe|oba)$/.test(s) && t(i + 1) === 'opacnych') { cekaTin.forEach(g => { g.t = 'opacna'; }); cekaTin = []; i += t(i + 2) === 'tinktur' ? 3 : 2; continue; }
      if (/^(vse|oboji|obe|oba)$/.test(s) && tinkt(t(i + 1))) { const x = tinkt(t(i + 1)); cekaTin.forEach(g => { g.t = x; }); cekaTin = []; if (ctx.her && !ctx.her.t) ctx.her.t = x; i += 2; continue; }
      // „v pravém horním rohu“, „v rozích“, „provázená nahoře dvěma a dole jednou stříbrnou hvězdou“
      if (/^ve?$/.test(s) && /^(rozich|koutech|uhlech)$/.test(t(i + 1))) { misto = 'kolem'; i += 2; continue; }
      if (/^ve?$/.test(s) && poz(t(i + 1))) { let j = i + 1; const k = []; while (poz(t(j)) && poz(t(j)).k) k.push(poz(t(j++)).k); if (k.length && /^(rohu|kraji|okraji|koute|casti|polovine)$/.test(t(j))) { misto = k.includes('horn') ? 'nahore' : k.includes('doln') ? 'dole' : k[0] === 'prav' ? 'vpravo' : 'vlevo'; if (k.length > 1) pz(R.podrobnost, { p: tok.slice(i, j + 1).map(q => q.p).join(' ') }); i = j + 1; continue; } }
      if (POCTY[s] && /^(a|,)$/.test(t(i + 1)) && SMERY[t(i + 2)] && POCTY[t(i + 3)] && !ctx.kus) { const r = figP(i + 3); if (r && !r.g.str) { const k = Object.assign({}, r.g, { n: POCTY[s], misto }); if (!k.t) cekaTin.push(k); r.g.misto = t(i + 2) === 'uprostred' ? 'stred' : t(i + 2); ctx.figs.push(k, r.g); i = r.i; continue; } }
      if (s === 'mezi') { misto = 'kolem'; mezi = true; i++; continue; } if (s === 'uprostred') { misto = 'stred'; i++; continue; }
      if (/^se?$/.test(s) && !ctx.kus) { const z = cekaTin.length, p = pozn.length, ano = kusP(i + 1) || herP(i + 1) || figP(i + 1); cekaTin.length = z; pozn.length = p; if (ano) { i++; continue; } }      // „modrý štít se zlatým lvem“
      if (jeA(s, 'provázen') || s === 'provazen') { misto = 'kolem'; i++; if (t(i) === 'po' && /^stran/.test(t(i + 1))) i += 2; continue; }
      if (jeA(s, 'přeložen')) { misto = 'pres'; i++; continue; } if (jeA(s, 'převýšen')) { misto = 'nahore'; i++; continue; }
      if (s === 'po' && /^stran/.test(t(i + 1))) { misto = 'kolem'; i += 2; continue; }
      if (/^(nahore|dole|vpravo|vlevo)$/.test(s) && !(s === 'nahore' && rezTok(t(i + 1)) && herP(i)) && !(s === 'vlevo' && jeA(t(i + 1), 'obrácen'))) { misto = s; i++; dalsi = []; while (t(i) === 'a' && /^(nahore|dole|vpravo|vlevo)$/.test(t(i + 1)) || t(i) === ',' && /^(nahore|dole|vpravo|vlevo)$/.test(t(i + 1))) { dalsi.push(misto); misto = t(i + 1); i += 2; } continue; }
      if (!ctx.kus) { const r = kusP(i); if (r) { ctx[r.k] = r.o; posledni = { kus: r.o, figs: [] }; i = r.i; continue; } const h = ctx.her ? null : herP(i); if (h) { ctx.her = h.h; if (!h.h.t) cekaTin.push(h.h); if (misto !== 'stred' && misto !== 'pres') misto = 'stred'; i = h.i; continue; } }
      const r = figP(i);
      if (r && r.g.str) { const g = r.g; delete g.str; if (ctx.her && misto === 'kolem') { const k = J.kolemKolik(ctx.her, g.n, ''), v = k && Object.values(k).filter(Boolean).join(); if (v === g.rozm || !/^\d+,\d+$/.test(g.rozm)) g.rozm = ''; } else g.rozm = ''; }
      if (r) { r.g.misto = misto; if (ctx.kus) { if (ctx.kus.fig) pz(R.hlava); else ctx.kus.fig = r.g; } else { ctx.figs.push(r.g); dalsi.forEach(q => { const k = Object.assign({}, r.g, { misto: q }); if (!k.t) cekaTin.push(k); ctx.figs.push(k); }); dalsi = []; } i = r.i; if (mezi && t(i) !== 'a') { mezi = false; misto = 'stred'; } continue; }
      // „zlatý kráčející krokodýl“: tinktura, počet a postoj jsou v pořádku, ukázat na slovo za nimi
      let zlo = i; while (!konec(zlo) && (tinkt(t(zlo)) || POCTY[t(zlo)] || /^\d+$/.test(t(zlo)) || PRID.has(t(zlo)) && !REJ[t(zlo)] || /^(rostouc|vyrustajic)/.test(t(zlo)))) zlo++;
      if (konec(zlo) || [',', ';', '(', ')'].includes(t(zlo))) zlo = i; if (slozene(t(zlo))) { vyt(zlo, R.jednaTin); i = zlo + (/^(sachovan|routovan|polcen|delen|ctvrcen)/.test(t(zlo + 1)) ? 2 : 1); continue; }
      vyt(zlo, R.slovo); i = zlo + 1; if (/^hlav/.test(t(i))) i++;      // „kozlí hlava“ není hlava štítu
      // po neznámém slově nehlásit každé další zvlášť
      while (!konec(i) && ![',', ';'].includes(t(i)) && !/^(v|ve|a|pod|nad|nahore|dole|vpravo|vlevo|provazen.*)$/.test(t(i)) && !tinkt(t(i)) && !POCTY[t(i)] && !REJ[t(i)] && !HERJ[t(i)]) i++;
    }
    // doplnění chybějících tinktur, ať je co ukázat
    const VYCH = ['modra', 'stribrna', 'stribrna', 'modra']; let chybiPole = false;
    e.pole.forEach((p, k) => { if (!p.vyp.a) { p.vyp.a = VYCH[k]; if (!p.pod) chybiPole = true; } }); if (e.stredni && !e.stredni.vyp.a) { e.stredni.vyp.a = 'stribrna'; }
    if (tok.length && !popsano) { if (!jenVnejsi) pz(R.zacatek); } else if (chybiPole && tok.length) pz(R.tinPole);
    const proti = (p) => J.KOVY.includes(p) || p === 'hermelin' ? 'cervena' : 'zlata';
    const dopln = (o, pp) => { if (!o) return; if (o.pod) { o.pod.pole.forEach((p, k) => { if (!p.vyp.a) { p.vyp.a = VYCH[k]; if (!p.pod) pz(R.tinPole); } dopln(p, p.vyp.a); }); if (o.pod.stredni) { const q = o.pod.stredni; if (!q.vyp.a) q.vyp.a = 'stribrna'; dopln(q, q.vyp.a); } } if (o.her && !o.her.t) { o.her.t = proti(pp); pz(R.tinHer); } (o.figs || []).concat(o.hlava && o.hlava.fig || [], o.pata && o.pata.fig || []).forEach(g => { if (!g.t) { g.t = proti(g.misto === 'na' && o.her ? o.her.t : pp); pz(R.tinFig, { f: jadroJmena(FIG[g.id]) }); } }); };
    e.pole.forEach(p => dopln(p, p.vyp.a)); dopln(e.celek, e.pole[0].vyp.a); if (e.stredni) dopln(e.stredni, e.stredni.vyp.a); if (e.klenot && e.klenot.fig && !e.klenot.fig.t) e.klenot.fig.t = 'zlata';
    if (!e.pokryv && e.prilba !== 'zadna') { const tt = obsahy(e).flatMap(p => [(p.vyp || {}).a, ...p.figs.map(g => g.t)]).filter(x => J.TINKTURY[x]); e.pokryv = { a: tt.find(x => J.BARVY.includes(x)) || 'modra', b: tt.find(x => J.KOVY.includes(x)) || 'stribrna' }; }
    return { erb: J.normalizuj(e), chyby, pozn, prazdne: !tok.length };
  }

  /* ================= odhad skloňování ================= */
  function sklonuj(jm, r) {
    const s = VL.slovo(jm).split(' '), pod = s.pop() || '', PR = { y: { mz: ['ý', 'í', 'ých', 'ým', 'ými'], mn: ['ý', 'é', 'ých', 'ým', 'ými'], f: ['á', 'é', 'ých', 'ou', 'ými'], n: ['é', 'á', 'ých', 'ým', 'ými'] } };
    const pri = s.map(w => { const p = PR.y[r]; if (w.endsWith(p[0])) { const k = w.slice(0, -1); return p.map((q, i) => i === 1 && r === 'mz' ? k.replace(/r$/, 'ř').replace(/k$/, 'c').replace(/ck$/, 'čt') + q : k + q); } if (w.endsWith('í')) return [w, w, w + 'ch', r === 'f' ? w : w + 'm', w + 'mi']; return [w, w, w, w, w]; });
    const mek = /[šžčřcjťďňŠŽČŘ]$|tel$/.test(pod), k = /[^aeiouyáéíóúůý]e[kc]$/.test(pod) ? pod.slice(0, -2) + pod.slice(-1) : pod, vlo = x => /[^aeiouyáéíóúůýěrl][kbnlrvm]$/.test(x) && !/(st|št)$/.test(x) ? x.slice(0, -1) + 'e' + x.slice(-1) : x; let t;
    if (r === 'mz') { const m1 = mek || /c$/.test(k) ? k + 'i' : k.replace(/ch$/, 'š').replace(/k$/, 'c').replace(/h$/, 'z').replace(/r$/, 'ř') + 'i'; t = [pod, m1, k + 'ů', k + 'em', k + (mek || /c$/.test(k) ? 'i' : 'y')]; }
    else if (r === 'mn') t = mek || /c$/.test(k) ? [pod, k + 'e', k + 'ů', k + 'em', k + 'i'] : [pod, k + 'y', k + 'ů', k + 'em', k + 'y'];
    else if (r === 'f') t = /a$/.test(pod) ? [pod, pod.slice(0, -1) + (/[šžčřcjťďň]a$/.test(pod) ? 'i' : 'y'), vlo(pod.slice(0, -1)), pod.slice(0, -1) + 'ou', pod.slice(0, -1) + 'ami'] : /[eě]$/.test(pod) ? [pod, pod, pod.slice(0, -1) + (/ice$/.test(pod) ? '' : 'í'), pod.slice(0, -1) + 'í', pod + 'mi'] : (q => [pod, q + 'i', q + 'í', q + 'í', q + 'emi'])(pod.replace(/ď$/, 'd').replace(/ť$/, 't').replace(/ň$/, 'n'));
    else t = /o$/.test(pod) ? [pod, pod.slice(0, -1) + 'a', vlo(pod.slice(0, -1)), pod.slice(0, -1) + 'em', pod.slice(0, -1) + 'y'] : /í$/.test(pod) ? [pod, pod, pod, pod + 'm', pod + 'mi'] : /[eě]$/.test(pod) ? [pod, pod, pod.slice(0, -1) + 'í', pod + 'm', pod.slice(0, -1) + 'i'] : [pod, pod + 'a', pod, pod + 'em', pod + 'y'];
    return t.map((q, i) => [...pri.map(p => p[i]), q].join(' ').trim());
  }

  const X = { oprava, sklonuj, obsahy, STRANY, blason, vety, rozbor, fraze, frazeHer, T, KMEN, PRISL, jadroJmena, jmeno, poradi, POLOZKY, CASTI, bez, vzorVeStitu };
  if (uzel) module.exports = X;
  kam.ERBY_BLASON = X;
})(typeof globalThis !== 'undefined' ? globalThis : this);
