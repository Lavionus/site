// Pranostiky – rozhraní stránky obsah/pranostiky.html
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const P = PRANOSTIKY.polozky, DNY = PRANOSTIKY.dny, J = PRANO_JADRO, podle = Object.fromEntries(P.map(p => [p.id, p])), KLIC = 'webapp_pranostiky';
  const el = (tag, vlast, ...deti) => { const e = Object.assign(document.createElement(tag), vlast || {}); e.append(...deti.filter(x => x != null)); return e; };
  const velke = s => s[0].toUpperCase() + s.slice(1);
  const c1 = x => x.toLocaleString('cs', { maximumFractionDigits: 1 }), pct = x => Math.round(x * 100) + ' %';
  const PRAMEN = { H: 'Hrubý, 1880', K: 'Kalendář Zlaté Prahy, 1895', R: 'Mrštíkové, Rok na vsi', S: 'Košťál, 1900', Z: 'Zíbrt, 1889', W: 'Wikicitáty', P: 'Wikipedie' };
  const TEMATA = [['dest', '🌧️ Déšť a vláha'], ['snih', '❄️ Sníh'], ['mraz', '🥶 Mráz a zima'], ['slunce', '☀️ Slunce a teplo'], ['bourka', '⛈️ Bouřky'], ['vitr', '💨 Vítr'], ['mlha', '🌫️ Mlha a rosa'], ['sucho', '🏜️ Sucho'], ['uroda', '🌾 Úroda'], ['vino', '🍇 Víno'], ['zvirata', '🐸 Zvířata'], ['den', '🌗 Délka dne']];
  const TEST = new Map(J.TESTY.map(t => [P.find(p => p.t.includes(t.text)), t]).filter(x => x[0]).map(([p, t]) => [p.id, t]));

  let data;
  try { data = J.ocisti(JSON.parse(localStorage.getItem(KLIC)), P); } catch (e) { data = J.ocisti(null, P); }
  const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(data)); } catch (e) { Dialog.chyba('Nastavení se nepodařilo uložit.'); } };

  /* ---------- záložky ---------- */
  function zalozka(z) {
    $$('main > section').forEach(s => { s.hidden = s.id !== 'zal-' + z; });
    $$('#zalozky button').forEach(b => b.setAttribute('aria-pressed', b.dataset.zal === z));
    $$('.jen-vse').forEach(e => { e.hidden = z !== 'vse'; });
    if (z === 'vse') seznam();
    if (z === 'over') overeni();
    if (z === 'kviz' && !kv) kvizUvod();
    if (z === 'dnes') den();
    scrollTo(0, 0);
  }
  $('#zalozky').onclick = e => { const b = e.target.closest('button'); if (b) zalozka(b.dataset.zal); };

  /* ---------- jedna pranostika ---------- */
  async function kopiruj(t) {
    try { await navigator.clipboard.writeText(t); } catch (e) {
      const a = el('textarea', { value: t }); document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove();
      if (!ok) return Dialog.chyba('Kopírování se nepodařilo.');
    }
    Dialog.info('Zkopírováno');
  }
  function pran(p) {
    const srdce = el('button', { className: 'ikona', type: 'button' });
    const stav = () => { const je = data.oblibene.includes(p.id); srdce.textContent = je ? '♥' : '♡'; srdce.setAttribute('aria-pressed', je); srdce.title = je ? 'Odebrat z oblíbených' : 'Přidat do oblíbených'; srdce.setAttribute('aria-label', srdce.title); };
    stav();
    srdce.onclick = () => { data.oblibene = data.oblibene.includes(p.id) ? data.oblibene.filter(x => x !== p.id) : [...data.oblibene, p.id]; uloz(); stav(); };
    const kop = el('button', { className: 'ikona', type: 'button', textContent: '⧉', title: 'Zkopírovat' }); kop.setAttribute('aria-label', 'Zkopírovat pranostiku'); kop.onclick = () => kopiruj(p.t);
    const t = TEST.get(p.id), slova = (p.s || []).flatMap(([a, b], i) => [i ? '; ' : '', el('b', { textContent: a }), ' – ' + b]);
    let odkaz = null;
    if (t) { odkaz = el('button', { className: 'odkaz', type: 'button', textContent: 'Jak to vychází podle měření?' }); odkaz.onclick = () => { cilTest = t.id; zalozka('over'); }; }
    const e = el('div', { className: 'pran' }, el('p', { className: 't', textContent: p.t }), el('div', { className: 'ovl' }, srdce, kop),
      p.v ? el('p', { className: 'pozn', textContent: p.v }) : null, slova.length ? el('p', { className: 'pozn' }, ...slova) : null,
      odkaz ? el('p', { className: 'pozn' }, odkaz) : null, el('p', { className: 'pozn pram', textContent: [...p.z].map(z => PRAMEN[z]).join(', ') }));
    e.dataset.id = p.id;
    return e;
  }
  const popisDne = k => { if (k[0] === 'E') return DNY[k]; const [m, d] = k.split('-'); return `${d}. ${J.MESICE2[m - 1]}`; };

  /* ---------- dnes ---------- */
  const dnesek = () => { const d = new Date(); return J.cislo(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  let zvoleny = null;                                     // null = dnešek (i po půlnoci)
  const TYDEN = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
  function den() {
    const dnes = dnesek(), n = zvoleny ?? dnes, { r, m, d } = J.datum(n), sem = J.kDatu(P, n), svatky = [...new Set(sem.map(p => DNY[p.d]))];
    $('#denObr').src = `pranostiky/obr/${m}.webp`; $('#denObr').alt = `Josef Mánes: ${J.MESICE[m - 1]}`;
    $('#denDatum').textContent = `${d}. ${J.MESICE2[m - 1]}` + (r !== J.datum(dnes).r ? ` ${r}` : '');
    $('#denSvatek').textContent = [n === dnes ? 'dnes, ' + TYDEN[(n + 4) % 7] : TYDEN[(n + 4) % 7], ...svatky].join(' · ');
    let ukaz = sem;
    if (!sem.length) { const mes = P.filter(p => p.m === m && !p.d); ukaz = [0, 1, 2].map(i => mes[(n * 3 + i) % mes.length]); }
    $('#denUvod').hidden = sem.length > 0; $('#denUvod').textContent = 'K tomuto dni žádnou pranostiku nemáme. O celém měsíci se říká:';
    $('#denSeznam').replaceChildren(...ukaz.map(pran));
    $('#denDnes').hidden = n === dnes;
    $('#denVyber').value = `${r}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    $('#brzyNadpis').textContent = n === dnes ? 'V nejbližších dnech' : 'V dalších dnech';
    $('#brzy').replaceChildren(...J.dalsiDny(P, n, 4).map(({ n: x }) => {
      const k = J.datum(x), vse = J.kDatu(P, x), za = x - dnes, b = el('button', { type: 'button' }, el('b', { textContent: [...new Set(vse.map(p => DNY[p.d]))].join(', ') }),
        el('span', { className: 'kdy', textContent: `${k.d}. ${J.MESICE2[k.m - 1]}` + (n !== dnes ? '' : za === 1 ? ', zítra' : `, za ${za} ${za < 5 ? 'dny' : 'dní'}`) }), el('span', { className: 'cit', textContent: (vse.find(p => p.k) || vse[0]).t }));
      b.onclick = () => { zvoleny = x; den(); scrollTo(0, 0); };
      return b;
    }));
  }
  const jdiDen = k => { zvoleny = (zvoleny ?? dnesek()) + k; if (zvoleny === dnesek()) zvoleny = null; den(); };
  $('#denZpet').onclick = () => jdiDen(-1); $('#denDal').onclick = () => jdiDen(1); $('#denDnes').onclick = () => { zvoleny = null; den(); };
  $('#denVyber').onchange = e => { const [r, m, d] = e.target.value.split('-').map(Number); if (r > 1583 && r < 4000) { zvoleny = J.cislo(r, m, d); den(); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && zvoleny == null && !$('#zal-dnes').hidden) den(); });

  /* ---------- celý rok ---------- */
  const filtr = { text: '', mesic: new Date().getMonth() + 1, tema: '', oblibene: false };
  function seznam() {
    const videne = J.hledej(P, { ...filtr, jen: filtr.oblibene ? new Set(data.oblibene) : null }, DNY), ven = [];
    let mesic = null, klic = null, sk = null;
    for (const p of videne) {
      if (p.m !== mesic) { mesic = p.m; klic = null; ven.push(el('h2', { textContent: mesic ? velke(J.MESICE[mesic - 1]) : 'Kdykoli během roku' })); }
      const k = p.d || 'mesic';
      if (k !== klic) {
        klic = k; const h = el('h3');
        if (!p.d) h.append(mesic ? 'Pro celý měsíc' : 'Obecně');
        else if (p.d[0] === 'E') { const x = J.datum(J.denKlice(p.d, new Date().getFullYear())); h.append(DNY[p.d], el('small', { textContent: `pohyblivý svátek, letos ${x.d}. ${J.MESICE2[x.m - 1]}` })); }
        else h.append(popisDne(p.d), el('small', { textContent: DNY[p.d] }));
        sk = el('section', { className: 'skupina' }, h); ven.push(sk);
      }
      sk.append(pran(p));
    }
    $('#seznam').replaceChildren(...ven);
    const n = videne.length; $('#pocet').textContent = n ? `${n} ${n === 1 ? 'pranostika' : n < 5 ? 'pranostiky' : 'pranostik'}` : '';
    $('#prazdno').hidden = n > 0;
    $$('#mesice button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === filtr.mesic));
    $('#temaNazev').textContent = (TEMATA.find(t => t[0] === filtr.tema) || [0, 'Všechna témata'])[1]; $('#tlOblibene').setAttribute('aria-pressed', filtr.oblibene);
  }
  $('#mesice').append(...[...Array(13).keys()].map(i => {
    const b = el('button', { className: 'mesic', type: 'button' }, i ? el('img', { src: `pranostiky/obr/${i}.webp`, alt: '', width: 62, height: 62 }) : el('span', { className: 'rok', textContent: 'rok' }), el('span', { textContent: i ? J.MESICE[i - 1] : 'celý rok' }));
    b.dataset.m = i; b.onclick = () => { filtr.mesic = i; seznam(); };
    return b;
  }));
  /* hledání, téma a oblíbené procházejí celý rok – jinak by výsledky z jiných měsíců vypadaly, že chybí */
  $('#hledat').oninput = e => { if (!filtr.text && e.target.value) filtr.mesic = 0; filtr.text = e.target.value; seznam(); };
  $('#tlOblibene').onclick = () => { filtr.oblibene = !filtr.oblibene; if (filtr.oblibene) filtr.mesic = 0; seznam(); };
  $('#zrusFiltr').onclick = () => { Object.assign(filtr, { text: '', tema: '', mesic: 0, oblibene: false }); $('#hledat').value = ''; seznam(); };
  $('#tlTisk').onclick = () => print();

  const nab = $('#nabidka'), tlT = $('#tlTema');
  const zavriNab = () => { nab.hidden = true; tlT.setAttribute('aria-expanded', 'false'); };
  tlT.onclick = () => {
    if (!nab.hidden) return zavriNab();
    nab.replaceChildren(...[['', 'Všechna témata'], ...TEMATA].map(([id, nazev]) => {
      const b = el('button', { className: 'tl', type: 'button', textContent: nazev }); b.setAttribute('aria-pressed', filtr.tema === id);
      b.onclick = () => { filtr.tema = id; if (id) filtr.mesic = 0; zavriNab(); tlT.focus(); seznam(); };
      return b;
    }));
    nab.hidden = false; tlT.setAttribute('aria-expanded', 'true');
    const r = tlT.getBoundingClientRect();
    nab.style.top = r.bottom + 4 + 'px'; nab.style.left = Math.max(6, Math.min(r.left, innerWidth - nab.offsetWidth - 6)) + 'px'; nab.style.maxHeight = Math.max(120, innerHeight - r.bottom - 12) + 'px';
    nab.querySelector('button').focus({ preventScroll: true });
  };
  addEventListener('pointerdown', e => { if (!nab.hidden && !nab.contains(e.target) && !tlT.contains(e.target)) zavriNab(); });
  nab.onkeydown = e => {
    if (e.key === 'Escape') { zavriNab(); tlT.focus(); }
    const t = [...nab.querySelectorAll('button')], k = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (k) { e.preventDefault(); t[(t.indexOf(document.activeElement) + k + t.length) % t.length].focus(); }
  };
  addEventListener('scroll', zavriNab, { passive: true });

  /* ---------- ověření ---------- */
  const STANICE = [['klementinum', 'Praha, Klementinum (od 1804)'], ['ruzyne', 'Praha, Ruzyně (od 1946)'], ['brno', 'Brno, Tuřany (od 1959)'], ['ostrava', 'Ostrava, Mošnov (od 1960)'], ['hradec', 'Hradec Králové (od 1932)'], ['cheb', 'Cheb (od 1961)'], ['churanov', 'Churáňov, Šumava, 1118 m (od 1953)']];
  const VERDIKT = { ano: 'Něco na ní je', naopak: 'Spíš naopak', nahoda: 'Nepotvrdila se', malo: 'Málo případů', vetsinou: 'Většinou ano', obcas: 'Občas', malokdy: 'Málokdy' };
  const PORADI = ['ano', 'naopak', 'nahoda', 'malo', 'vetsinou', 'obcas', 'malokdy'];
  if (!STANICE.some(s => s[0] === data.stanice)) data.stanice = 'klementinum';
  $('#stanice').append(...STANICE.map(([id, n]) => el('option', { value: id, textContent: n }))); $('#stanice').value = data.stanice;
  $('#stanice').onchange = e => { data.stanice = e.target.value; uloz(); overeni(); };
  const mereni = {}, vysledky = {};
  function nacti(id) {
    return mereni[id] ||= new Promise((ok, chyba) => {
      const s = el('script', { src: `pranostiky/pocasi/${id}.js` });
      s.onload = () => { const M = J.rozbal(PRANO_POCASI[id]); delete PRANO_POCASI[id]; ok(M); };
      s.onerror = () => { delete mereni[id]; s.remove(); chyba(new Error('měření se nenačetlo')); };
      document.head.append(s);
    });
  }
  const vysledek = async (t, id) => { const M = await nacti(id); return (vysledky[id] ||= {})[t.id] ||= J.over(t, M); };
  let cilTest = null, beh = 0;
  async function overeni() {
    const id = data.stanice, muj = ++beh;
    if (!vysledky[id]) $('#overStav').textContent = 'Načítám měření…';
    let v;
    try { v = await Promise.all(J.TESTY.map(async t => ({ t, v: await vysledek(t, id) }))); } catch (e) { if (muj === beh) { $('#overStav').textContent = 'Měření se nepodařilo načíst. Zkontrolujte připojení a vyberte stanici znovu.'; $('#overSeznam').replaceChildren(); } return; }
    if (muj !== beh) return;
    const pr = v.filter(x => x.t.typ === 'P'), potvrz = pr.filter(x => x.v.verdikt === 'ano').length;
    $('#overStav').textContent = `Z ${pr.length} předpovědí tu měření podpořilo ${potvrz}.`;
    const cast = (nadpis, popis, typ) => [el('h2', { textContent: nadpis }), el('p', { className: 'tlumeny', textContent: popis }), ...v.filter(x => x.t.typ === typ).sort((a, b) => PORADI.indexOf(a.v.verdikt) - PORADI.indexOf(b.v.verdikt)).map(x => karta(x.t, x.v))];
    $('#overSeznam').replaceChildren(...cast('Předpovědi', 'Poznáte z jednoho dne nebo měsíce, jaké počasí přijde?', 'P'), ...cast('Zvláštní dny', 'Je v ty dny opravdu jiné počasí než těsně před nimi a po nich?', 'O'), ...cast('Jak často to nastane', 'Tady stačí spočítat roky.', 'C'));
    if (cilTest) { const e = $(`.test[data-id="${cilTest}"]`); cilTest = null; if (e) { e.querySelector('details').open = true; e.scrollIntoView({ block: 'center' }); } }
  }
  const sloupec = (popis, podil, k, n, vedl) => {
    const i = el('i'); i.style.width = podil * 100 + '%';
    return [el('span', { className: 'pop', textContent: popis }), el('span', { className: 'draha' + (vedl ? ' vedl' : '') }, i), el('span', { className: 'cis', textContent: `${pct(podil)} (${k} z ${n})` })];
  };
  const nahoda = p => (p < 0.001 ? 'méně než 0,1 %' : (p * 100).toLocaleString('cs', { maximumFractionDigits: p < 0.1 ? 1 : 0 }) + ' %');
  function karta(t, v) {
    const p = P.find(x => x.t.includes(t.text)), sl = el('div', { className: 'sloupce' }), vic = [];
    let roky = [], popisRoku = '', popisRoku1;
    if (!v.n) sl.append(el('span', { className: 'nad', textContent: 'Tato stanice k ní nemá potřebné měření.' }));
    else if (t.typ === 'P') {
      sl.append(el('span', { className: 'nad', textContent: `Jak často následoval: ${t.B}` }), ...(v.nA ? sloupec('když ' + t.A, v.pa, v.ka, v.nA) : []), ...(v.nN ? sloupec('když ' + t.neA, v.pn, v.kn, v.nN, true) : []));
      if (v.nA && v.nN) vic.push(`V průměru to bylo ${c1(v.prumA)} ${t.jed}, když ${t.A}, a ${c1(v.prumN)} ${t.jed}, když ${t.neA}.`);
      vic.push(v.verdikt === 'malo' ? `Jedna z možností nastala jen v ${Math.min(v.nA, v.nN)} letech, a to na závěr nestačí.` : `Stejný nebo větší rozdíl by náhodou vyšel v ${nahoda(v.p)} případů.` + (v.verdikt === 'nahoda' ? ' Za potvrzení považujeme až méně než 5 %.' : ''));
      roky = v.roky.filter(x => x.a); popisRoku = `Roky, kdy ${t.A}`;
      popisRoku1 = x => `${x.r}: ${c1(x.h)} ${t.jed}` + (t.mez == null ? `, obvykle ${c1(x.obvykle)}` : '') + (x.splneno ? ' – vyšla' : ' – nevyšla');
    } else if (t.typ === 'O') {
      sl.append(...sloupec(t.co, v.podil, v.k, v.n));
      vic.push(`V průměru byl rozdíl ${v.rozdil > 0 ? '+' : ''}${v.rozdil.toLocaleString('cs', { maximumFractionDigits: 2 }).replace('-', '−')} ${t.jed}. Kdyby ty dny nebyly ničím zvláštní, vyšlo by kolem 50 %.`, `Stejně velkou nebo větší odchylku od 50 % by náhoda udělala v ${nahoda(v.p)} případů.`);
      roky = v.roky; popisRoku = 'Jednotlivé roky'; popisRoku1 = x => `${x.r}: ${x.h > 0 ? '+' : ''}${c1(x.h).replace('-', '−')} ${t.jed}` + (x.splneno ? ' – vyšla' : ' – nevyšla');
    } else {
      sl.append(...sloupec(t.co, v.podil, v.k, v.n)); if (v.n > 30) sl.append(...sloupec('z toho posledních 30 let', v.podil30, Math.round(v.podil30 * 30), 30, true));
      roky = v.roky; popisRoku = 'Jednotlivé roky'; popisRoku1 = x => `${x.r}: ${x.splneno ? 'ano' : 'ne'}`;
    }
    const telo = el('details', {}, el('summary', { textContent: 'Podrobnosti a jednotlivé roky' }));
    telo.addEventListener('toggle', () => {
      if (!telo.open || telo._hotovo) return; telo._hotovo = true;
      telo.append(...vic.map(x => el('p', { textContent: x })));
      if (roky.length) {
        const info = el('p', { className: 'tlumeny', role: 'status', textContent: 'Klepnutím na čtvereček zjistíte podrobnosti.' });
        const pas = el('div', { className: 'roky' }, ...roky.map(x => { const i = el('i', { className: x.splneno ? 'ano' : '', title: popisRoku1(x) }); i._r = x; return i; }));
        pas.setAttribute('role', 'img'); pas.setAttribute('aria-label', `${popisRoku}: vyšla v letech ${roky.filter(x => x.splneno).map(x => x.r).join(', ') || 'žádných'}`);
        pas.onclick = e => { const i = e.target.closest('i'); if (!i) return; pas.querySelectorAll('.vybr').forEach(x => x.classList.remove('vybr')); i.classList.add('vybr'); info.textContent = popisRoku1(i._r); };
        telo.append(el('p', { textContent: `${popisRoku}, od ${roky[0].r} do ${roky[roky.length - 1].r}. Plný čtvereček znamená, že ${t.typ === 'C' ? 'to nastalo' : 'pranostika vyšla'}.` }), pas, info);
      }
      const srov = el('button', { className: 'tl', type: 'button', textContent: 'Srovnat všechny stanice' });
      srov.onclick = async () => {
        srov.disabled = true; srov.textContent = 'Načítám měření…';
        try {
          const radky = []; for (const [id, n] of STANICE) { const w = await vysledek(t, id); radky.push(el('tr', {}, el('td', { textContent: n }), el('td', { textContent: !w.n ? '–' : t.typ === 'P' ? (w.nA ? pct(w.pa) : '–') : pct(w.podil) }), t.typ === 'P' ? el('td', { textContent: w.n && w.nN ? pct(w.pn) : '–' }) : null, el('td', { textContent: VERDIKT[w.verdikt] }))); }
          srov.replaceWith(el('div', { className: 'obal-tab' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Stanice', ...(t.typ === 'P' ? ['když ' + t.A, 'když ' + t.neA] : ['podíl let']), 'Výsledek'].map(x => el('th', { textContent: x })))), el('tbody', {}, ...radky))));
        } catch (e) { srov.disabled = false; srov.textContent = 'Srovnat všechny stanice'; Dialog.chyba('Měření se nepodařilo načíst.'); }
      };
      telo.append(srov);
    });
    const e = el('article', { className: 'test' }, el('div', { className: 'hl' }, el('p', { className: 't', textContent: p.t }), el('span', { className: 'verdikt ' + v.verdikt, textContent: VERDIKT[v.verdikt] })), sl, v.n ? telo : null);
    e.dataset.id = t.id;
    return e;
  }

  /* ---------- kvíz ---------- */
  let kv = null;
  function kvizUvod() {
    kv = null;
    const zn = el('button', { className: 'tl', type: 'button', textContent: 'Známé' }), vs = el('button', { className: 'tl', type: 'button', textContent: 'Všechny (těžší)' });
    const stav = () => { zn.setAttribute('aria-pressed', data.zname); vs.setAttribute('aria-pressed', !data.zname); }; stav();
    zn.onclick = () => { data.zname = true; uloz(); stav(); }; vs.onclick = () => { data.zname = false; uloz(); stav(); };
    const zac = el('button', { className: 'tl hlavni-tl', id: 'kvStart', type: 'button', textContent: 'Začít' });
    zac.onclick = () => { kv = { otazky: J.kviz(P, 10, data.zname), i: 0, body: 0, chyby: [] }; otazka(); };
    $('#kviz').replaceChildren(el('h2', { textContent: 'Jak to bylo dál?' }), el('p', { textContent: 'Dostanete deset začátků. Ke každému vyberte správné dokončení.' }), el('div', { className: 'tlacitka' }, zn, vs), el('p', { className: 'tlumeny', textContent: data.rekord ? `Nejlepší výsledek: ${data.rekord} z 10` : '' }), zac);
  }
  function otazka() {
    const q = kv.otazky[kv.i], p = podle[q.id], dal = el('button', { className: 'tl hlavni-tl', id: 'kvDal', type: 'button', textContent: kv.i === kv.otazky.length - 1 ? 'Výsledek' : 'Další', hidden: true });
    const po = el('p', { className: 'tlumeny', role: 'status' });
    const volby = q.volby.map(t => {
      const b = el('button', { className: 'volba', type: 'button', textContent: t });
      b.onclick = () => {
        volby.forEach(x => { x.disabled = true; if (x.textContent === q.spravne) x.classList.add('dobre'); });
        const ok = t === q.spravne; if (ok) kv.body++; else { b.classList.add('spatne'); kv.chyby.push(p); }
        po.textContent = (ok ? 'Správně. ' : `Správně je: ${q.spravne}. `) + (p.v || ''); dal.hidden = false; dal.focus({ preventScroll: true });
      };
      return b;
    });
    dal.onclick = () => { kv.i++; kv.i < kv.otazky.length ? otazka() : konec(); };
    $('#kviz').replaceChildren(el('div', { className: 'hlava' }, el('span', { textContent: `${kv.i + 1} z ${kv.otazky.length}` }), el('span', { textContent: `Body: ${kv.body}` })), el('p', { className: 'zac', textContent: q.zacatek + ' …' }), el('div', { className: 'volby' }, ...volby), po, dal);
  }
  function konec() {
    const rekord = kv.body > data.rekord; if (rekord) { data.rekord = kv.body; uloz(); }
    const znovu = el('button', { className: 'tl hlavni-tl', type: 'button', textContent: 'Hrát znovu' }), ch = kv.chyby; znovu.onclick = kvizUvod;
    $('#kviz').replaceChildren(el('h2', { textContent: 'Hotovo' }), el('p', { className: 'velke', id: 'kvVysledek', textContent: `${kv.body} z ${kv.otazky.length}` }), el('p', { className: 'tlumeny', textContent: rekord ? 'To je váš nejlepší výsledek.' : `Nejlepší výsledek: ${data.rekord} z 10` }), znovu,
      ch.length ? el('div', { className: 'chyby' }, el('h2', { textContent: 'K zapamatování' }), ...ch.map(pran)) : null);
  }

  window.PRANO_UI = { data: () => data, kviz: () => kv, naDen: (r, m, d) => { zvoleny = J.cislo(r, m, d); den(); } };
  zalozka('dnes');
})();
