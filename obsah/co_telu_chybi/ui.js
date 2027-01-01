/* Co telu chybí? – rozhraní stránky obsah/co_telu_chybi.html. Texty se skládají z celých uzlů, aby je přeložil i18n.js. */
'use strict';
(function () {
  const D = window.ChybiData, P = window.ChybiPotize, J = window.ChybiJadro, $ = id => document.getElementById(id);
  const KLIC = 'webapp_co_telu_chybi', obal = $('obal');
  const tr = x => (window.I18N && I18N.t ? I18N.t(x) : x);
  const cislo = (x, d) => x.toLocaleString((window.I18N && I18N.locale) || 'cs', { maximumFractionDigits: d === undefined ? 1 : d });
  const obr = id => `co_telu_chybi/obr/${id}.webp`;

  const stav = { potize: [], rizika: [], pohlavi: 'z', jidlo: ['fe', 'mg'], bez: '' };
  try {
    const u = JSON.parse(localStorage.getItem(KLIC) || '{}') || {};
    if (Array.isArray(u.potize)) stav.potize = u.potize.filter(J.potiz);
    if (Array.isArray(u.rizika)) stav.rizika = u.rizika.filter(id => D.RIZIKA.some(r => r.id === id));
    if (Array.isArray(u.jidlo)) stav.jidlo = u.jidlo.filter(J.maJidla);
    if (u.pohlavi === 'm') stav.pohlavi = 'm';
    if (['maso', 'zivocisne'].includes(u.bez)) stav.bez = u.bez;
  } catch (e) { /* poškozená data = začít znovu */ }
  const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(stav)); } catch (e) { /* bez úložiště to funguje dál */ } pocet(); };
  const pocet = () => { $('pocet').hidden = !stav.potize.length; $('pocet').textContent = stav.potize.length; };
  const prepni = (pole, x) => { const i = pole.indexOf(x); if (i < 0) pole.push(x); else pole.splice(i, 1); return i < 0; };

  /* el('p.trida', 'text' | uzel | [..], {atributy}) – texty jdou vždy jako text, ne HTML */
  function el(co, obsah, atr) {
    const [tag, ...tr_] = co.split('.'), e = document.createElement(tag);
    if (tr_.length) e.className = tr_.join(' ');
    for (const k in atr || {}) if (k.startsWith('on')) e.addEventListener(k.slice(2), atr[k]); else if (atr[k] !== null) e.setAttribute(k, atr[k]);
    for (const o of [].concat(obsah === undefined ? [] : obsah)) if (o !== null && o !== undefined) e.append(o);
    return e;
  }
  const seznam = (body, tag) => el(tag || 'ul', body.map(b => el('li', b)));
  const panel = (nadpis, obsah, trida) => el('section.panel' + (trida || ''), [nadpis ? el('h3', nadpis) : null].concat(obsah));
  const tl = (text, akce, trida, atr) => el('button.tl.vetsi' + (trida || ''), text, Object.assign({ type: 'button', onclick: akce }, atr));
  const kam = (id, obsah, trida) => el('button' + trida, obsah, { type: 'button', onclick: () => jdi(id) });
  const cip = (text, akce, zap) => el('button.cip', text, { type: 'button', onclick: akce, 'aria-pressed': zap === undefined ? null : String(zap) });
  const sila = n => [el('span.tecky', '●'.repeat(n) + '○'.repeat(3 - n), { 'aria-hidden': 'true' }), ' ', el('span', D.SILA[n].nazev)];
  const ikonaText = (i, t) => [i + ' ', el('span', t)];
  const upozorneni = () => el('div.pozn', 'Stránka je pro dospělé a nenahrazuje lékaře. Podle příznaků se nedostatek určit nedá, jen odhadnout, na co se zeptat. Léky nevysazujte a vysoké dávky doplňků neberte bez porady.', { role: 'note' });
  function odkazy(s) {
    return el('div.odkazy', s.map(([soubor, nazev]) => el('a', nazev, { href: soubor, onclick: e => {
      if (window.parent !== window && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); window.parent.postMessage({ otevri: 'obsah/' + soubor }, '*'); }
    } })));
  }
  function pohlavi(zmena) {
    return el('span.rada', [el('span.drobne', 'Denní dávka pro:')].concat([['z', 'Ženu'], ['m', 'Muže']].map(([h, t]) => cip(t, () => { stav.pohlavi = h; uloz(); zmena(); }, stav.pohlavi === h))));
  }
  const pruh = (nazev, pod, pct) => el('div.pruh', [el('span', [el('span', nazev), pod ? el('small', pod) : null]), el('span.draha', el('i', [], { style: `width:${Math.min(100, pct)}%` }), { 'aria-hidden': 'true' }), el('span.pct', cislo(pct, 0) + ' %')]);

  function kartaPotize(p) {
    const top = p.chybi.filter(c => c[1] > 1).slice(0, 4);
    return el('button.karta', [el('img', [], { src: obr(p.id), alt: '', width: 400, height: 400, loading: 'lazy' }), el('b', p.nazev),
      el('span.tokeny', top.map(c => el('span.mini', J.zivina(c[0]).zn, { 'data-i18n': 'ne' }))),
      stav.potize.includes(p.id) ? el('span.vybr', '✓', { title: 'V mých potížích' }) : null], { type: 'button', onclick: () => jdi(p.id) });
  }

  // ---------- mapa těla ----------
  let oblast = '', dotaz = '';
  function prehled() {
    const karty = el('div.karty'), nadpis = el('h3', '', { 'aria-live': 'polite' }), zivinyH = el('div.rada'), prazdno = el('p.prazdno', 'Nic takového tu není. Zkuste jiné slovo, třeba „vlasy“ nebo „únava“.');
    const telo = el('div.telo', el('img', [], { src: obr('telo'), alt: 'Postava s místy, kde se potíže projevují', width: 800, height: 1200 }));
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 150'); svg.setAttribute('aria-hidden', 'true');
    const cary = {};
    for (const o of D.OBLASTI) {
      const gr = document.createElementNS(NS, 'g'), l = document.createElementNS(NS, 'line'), c = document.createElementNS(NS, 'circle');
      const at = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); };
      at(l, { x1: o.x, y1: o.y * 1.5, x2: o.x, y2: o.y * 1.5 }); at(c, { cx: o.x, cy: o.y * 1.5, r: 1.1, 'stroke-width': .4 });
      gr.append(l, c); svg.append(gr); cary[o.id] = gr;
    }
    telo.append(svg, ...D.OBLASTI.map(o => el('button.bod.' + o.strana, o.nazev, { type: 'button', style: `top:${o.v}%`, 'data-oblast': o.id, onclick: () => {
      oblast = oblast === o.id ? '' : o.id; dotaz = pole.value = ''; kresli();
      if (oblast && innerWidth <= 820) nadpis.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    } })));
    // čára začíná u skutečného okraje popisku (šířka se mění s jazykem i displejem)
    new ResizeObserver(() => {
      const r = telo.getBoundingClientRect(); if (!r.width) return;
      telo.querySelectorAll('.bod').forEach(b => { const q = b.getBoundingClientRect(), l = cary[b.dataset.oblast].firstChild; l.setAttribute('x1', ((b.classList.contains('l') ? q.right : q.left) - r.left) / r.width * 100); l.setAttribute('y1', (q.top + q.height / 2 - r.top) / r.height * 150); });
    }).observe(telo);
    const pole = el('input.vstup', [], { type: 'search', placeholder: 'Co vás trápí? Třeba studené ruce', 'aria-label': 'Hledat potíž nebo živinu', autocomplete: 'off', oninput: () => { dotaz = pole.value; oblast = ''; kresli(); } });
    pole.value = dotaz;
    function kresli() {
      const o = D.OBLASTI.find(x => x.id === oblast), q = dotaz.trim(), vyb = q ? J.hledej(q, tr) : o ? P.filter(p => p.ob.includes(o.id)) : P;
      const ziv = q.length > 1 ? D.ZIVINY.filter(z => J.bezDia(tr(z.nazev) + ' ' + z.nazev + ' ' + z.zn).includes(J.bezDia(q))) : [];
      nadpis.replaceChildren(q ? 'Nalezené potíže' : o ? el('span', ikonaText(o.ikona, o.nazev)) : 'Všechny potíže');
      zivinyH.replaceChildren(...ziv.map(z => kam('z-' + z.id, [el('span', z.nazev), ' →'], '.cip'))); zivinyH.hidden = !ziv.length;
      karty.replaceChildren(...vyb.map(kartaPotize)); prazdno.hidden = !!(vyb.length || ziv.length); nadpis.hidden = !vyb.length;
      telo.querySelectorAll('.bod').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.oblast === oblast)));
      for (const id in cary) cary[id].classList.toggle('akt', id === oblast);
      if (pohled === 'prehled') adresa(oblast ? 'telo-' + oblast : '');
    }
    setTimeout(kresli);
    return [
      el('h2', 'Co vám tělo naznačuje?'),
      el('p.uvod', 'Klepněte na místo, které vás trápí. U každé potíže uvidíte, které vitamíny a minerály za ní mohou stát, jak dobře je to doložené a jaké jiné příčiny bývají častější.'),
      el('div.uvodni', [telo, el('div.vedle', [
        el('div.hledani', pole),
        el('div.rada', [tl('📋 Mám víc potíží najednou', () => jdi('moje'), '.hlavni'), tl('🤔 Pravda, nebo mýtus?', () => jdi('myty')), tl('▦ Velká tabulka', () => jdi('tabulka'))]),
        zivinyH, nadpis, prazdno, karty])]),
      upozorneni()
    ];
  }

  // ---------- strom možností ----------
  function strom(koren, vetve) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('aria-hidden', 'true');
    const s = el('div.strom', [svg, koren, el('div.vetve', vetve)]);
    const kresli = () => {
      const b = s.getBoundingClientRect(); if (!b.width) return;
      const k = koren.querySelector('img').getBoundingClientRect(), uzka = getComputedStyle(s).gridTemplateColumns.split(' ').length < 2;
      const kmen = document.createElementNS(NS, 'path'); kmen.setAttribute('class', 'kmen');
      if (uzka) { const u = vetve[vetve.length - 1].querySelector('.uzel').getBoundingClientRect(); kmen.setAttribute('d', `M14 ${k.bottom - b.top} V${u.top + u.height / 2 - b.top - 12}`); }
      svg.replaceChildren(kmen, ...vetve.map(v => {
        const u = v.querySelector('.uzel').getBoundingClientRect(), p = document.createElementNS(NS, 'path'), x = u.left - b.left, y = u.top + u.height / 2 - b.top;
        if (uzka) { const x0 = 14; p.setAttribute('d', `M${x0} ${y - 12} Q${x0} ${y} ${x0 + 12} ${y} H${x}`); }
        else { const x0 = k.right - b.left, y0 = k.top + k.height / 2 - b.top, m = (x - x0) * .55; p.setAttribute('d', `M${x0} ${y0} C${x0 + m} ${y0} ${x - m} ${y} ${x} ${y}`); }
        const c = getComputedStyle(v); p.style.stroke = c.getPropertyValue('--s'); p.style.strokeWidth = c.getPropertyValue('--t');
        if (v.classList.contains('s0')) p.style.strokeDasharray = '3 6';
        return p;
      }));
    };
    new ResizeObserver(kresli).observe(s);
    addEventListener('beforeprint', kresli);
    s._kresli = kresli;
    return s;
  }

  const zpet = [];
  function detail(p) {
    const je = () => stav.potize.includes(p.id);
    const pridej = tl('', () => { prepni(stav.potize, p.id); uloz(); popis(); }, '.netisk');
    const popis = () => { pridej.replaceChildren(je() ? '✓ V mých potížích' : '➕ Přidat k mým potížím'); pridej.setAttribute('aria-pressed', String(je())); };
    popis();
    const vetve = p.chybi.slice().sort((a, b) => b[1] - a[1]).map(([id, s, proc]) => {
      const z = J.zivina(id), j = J.bezneZdroje(id, stav.pohlavi);
      return el('div.vetev.s' + s, [
        el('button.uzel', [el('span.zn', z.zn, { 'data-i18n': 'ne' }), el('b', z.nazev), el('small', sila(s))], { type: 'button', onclick: () => jdi('z-' + id) }),
        el('div.listy', [el('span', proc), s && j.length ? el('span.jidla', ['🍽️ '].concat(j.flatMap((x, i) => [i ? ', ' : null, el('span', x.jidlo[0])]))) : null])]);
    });
    vetve.push(el('div.vetev.jine.sj', [el('div.uzel', [el('span.zn', '🔍', { 'aria-hidden': 'true' }), el('b', 'Jiné příčiny'), el('small', 'Často běžnější než nedostatek')]), el('ul.cipy', p.jine.map(x => el('li.cip', x)))]));
    const silne = Math.max(...p.chybi.map(c => c[1]));
    const ob = D.OBLASTI.find(o => o.id === p.ob[0]), dalsi = P.filter(x => x !== p && x.ob.includes(p.ob[0])).slice(0, 6);
    return [
      el('div.hlavicka', [el('img', [], { src: obr(p.id), alt: '', width: 400, height: 400 }), el('div', [el('h2', p.nazev), el('p', p.kratce), el('div.rada', [pridej, tl('🖨️ Vytisknout', () => window.print(), '.netisk')])])]),
      p.hned ? el('div.hned', [el('b', '🚑 Nečekejte:'), ' ', el('span', p.hned)], { role: 'note' }) : null,
      panel('Strom možných příčin', [strom(el('div.koren', [el('img', [], { src: obr(p.id), alt: '' }), el('span', p.nazev)]), vetve),
        el('p.drobne', silne < 2 ? 'Silná souvislost s vitamíny tu doložená není. Začněte větví Jiné příčiny.' : 'Čím silnější větev, tím lépe je souvislost doložená. Klepnutím na živinu uvidíte zdroje, dávky a rizika.')]),
      el('div.dvojice', [panel('🏠 Co vyzkoušet doma', seznam(p.doma)), panel('🩺 Kdy k lékaři', seznam(p.lekar), '.pozor')]),
      p.testy.length ? panel('🧪 Co nechat vyšetřit', [el('div.cipy', p.testy.map(t => cip(D.TESTY.find(x => x.id === t).nazev, () => jdi('test-' + t)))), el('p.drobne', 'O rozsahu odběru rozhoduje lékař. Seznam je pomůcka, na co se zeptat.')]) : null,
      el('div.netisk', [el('h3', ['Další potíže:', ' ', el('span', ob.nazev)]), el('div.karty', dalsi.map(kartaPotize))]),
      upozorneni()
    ];
  }

  // ---------- živiny ----------
  const DRUHY = [['vitamin', 'Vitamíny'], ['mineral', 'Minerály a stopové prvky'], ['ostatni', 'Další nezbytné látky']];
  function ziviny() {
    return [
      el('h2', 'Vitamíny a minerály'), el('p.uvod', 'Plně vybarvená značka znamená, že nedostatek je v Česku častý. Šedá živina chybí zdravému člověku s běžnou stravou jen vzácně.'),
      ...DRUHY.map(([d, n]) => el('section', [el('h3', n), el('div.tabulkaz', D.ZIVINY.filter(z => z.druh === d).sort((a, b) => b.cast - a.cast).map(z =>
        el('button.token.c' + z.cast, [el('span.zn', z.zn, { 'data-i18n': 'ne' }), el('b', z.nazev), el('small', z.kratce)], { type: 'button', onclick: () => jdi('z-' + z.id) })))])),
      upozorneni()
    ];
  }
  function zivina(z) {
    const jidla = el('section.panel');
    const kresliJidla = () => {
      const s = J.zdrojeZiviny(z.id, stav.pohlavi, 12);
      jidla.replaceChildren(el('h3', '🍽️ Kolik dodá jedna porce'), el('div.netisk', pohlavi(() => { kresliJidla(); udaje(); })), el('div.pruhy', s.map(x => pruh(x.jidlo[0], x.jidlo[1], x.pct)), { style: 'margin-top:10px' }),
        el('p.drobne', 'Podíl denní dávky. Skutečný obsah kolísá podle odrůdy, půdy a přípravy.'));
      if (z.id === 'se') jidla.append(el('p.drobne', 'U para ořechů je rozptyl obrovský, jeden kus může mít jednotky i stovky mikrogramů.'));
      if (z.id === 'omega') jidla.append(el('p.drobne', 'Počítá se jen EPA a DHA, rostlinná forma v tabulce není.'));
    };
    const ud = el('div.udaje');
    const dop = i => [cislo(z.dop[i]), ' ', z.j];
    const udaje = () => ud.replaceChildren(
      el('div.udaj', [el('span', 'Denně potřebuje žena'), el('b', dop(1))]), el('div.udaj', [el('span', 'Denně potřebuje muž'), el('b', dop(0))]),
      el('div.udaj', [el('span', 'Horní mez'), el('b.text', z.mez)]), el('div.udaj', [el('span', 'Jak často chybí'), el('b.text', D.CASTOST[z.cast])]));
    udaje();
    if (J.maJidla(z.id)) kresliJidla();
    const s = J.potizeZiviny(z.id), t = D.TESTY.find(x => x.id === z.test), kb = D.KOMBINACE.filter(k => k.z.includes(z.id));
    return [
      el('div.hlavicka', [el('img', [], { src: obr('z-' + z.id), alt: '', width: 400, height: 400 }), el('div', [el('h2', z.nazev), el('p', z.kratce)])]),
      ud, z.dopPozn ? el('p.drobne', z.dopPozn) : null,
      el('div.hned', [el('b', '⚠️ Než začnete doplňovat:'), ' ', el('span', z.pozor)], { role: 'note' }),
      panel('Kde se nedostatek může projevit', strom(el('div.koren', [el('img', [], { src: obr('z-' + z.id), alt: '' }), el('span', z.nazev)]),
        s.map(x => el('div.vetev.s' + x.sila, [el('button.uzel', [el('img.zn', [], { src: obr(x.potiz.id), alt: '' }), el('b', x.potiz.nazev), el('small', sila(x.sila))], { type: 'button', onclick: () => jdi(x.potiz.id) }), el('div.listy', x.proc)])))),
      el('div.dvojice', [panel('👥 Komu hrozí nedostatek', seznam(z.kdo)), panel('💡 Jak na to', seznam(z.tipy))]),
      J.maJidla(z.id) ? jidla : null,
      kb.length || t ? el('div.dvojice', [kb.length ? panel('🔗 Kombinace', kb.map(kombi)) : null, t ? kartaTestu(t) : null].filter(Boolean)) : null,
      upozorneni()
    ];
  }

  // ---------- co jíst ----------
  function jidlo() {
    const vys = el('section.panel', [], { 'aria-live': 'polite' }), volby = el('div.panel.netisk');
    const kresli = () => {
      volby.replaceChildren(el('h3', 'Co chcete doplnit?'), el('div.cipy', D.ZIVINY.filter(z => J.maJidla(z.id)).map(z => cip(z.nazev, () => { prepni(stav.jidlo, z.id); uloz(); kresli(); }, stav.jidlo.includes(z.id)))),
        el('div.rada', [pohlavi(kresli), el('span.drobne', 'Jídelníček:')].concat([['', 'Všechno'], ['maso', 'Bez masa a ryb'], ['zivocisne', 'Jen rostlinné']].map(([h, t]) => cip(t, () => { stav.bez = h; uloz(); kresli(); }, stav.bez === h))), { style: 'margin-top:12px' }));
      const s = J.jidla(stav.jidlo, stav.pohlavi, stav.bez, 15);
      vys.replaceChildren(el('h3', 'Nejlepší potraviny pro váš výběr'), ...(s.length ? [seznamJidel(s, stav.jidlo.length), el('p.drobne', 'Pruh ukazuje, jak dobře jedna porce pokryje celý výběr. Každá živina se počítá nejvýš do 100 % dne.')] : [el('p', stav.jidlo.length ? 'V tomto jídelníčku žádná potravina z přehledu výběr nepokryje. Zvažte obohacené potraviny nebo doplněk.' : 'Vyberte aspoň jednu živinu.')]));
      if (stav.jidlo.includes('a')) vys.append(el('p.drobne', 'Játra jezte nejvýš jednou týdně, v těhotenství vůbec. Mají příliš vitaminu A.'));
      if (stav.bez === 'zivocisne') vys.append(el('p.drobne', 'Vitamin B12 v rostlinné stravě není, doplněk je nutný.'));
    };
    kresli();
    return [el('h2', 'Co jíst'), el('p.uvod', 'Vyberte živiny a seřadíme potraviny, které jich v běžné porci dodají nejvíc najednou.'), volby, vys, el('div.netisk', odkazy([['potraviny.html', '🥗 Deník jídla'], ['sezonni_potraviny.html', '🍓 Co je zrovna v sezoně']])), upozorneni()];
  }
  const seznamJidel = (s, n) => el('div.pruhy', s.map(x => el('div', [pruh(x.jidlo[0], x.jidlo[1], x.body / Math.max(1, n)),
    el('div.tokeny', x.casti.map(c => el('span.mini', [el('span', J.zivina(c.id).nazev), ' ' + cislo(c.pct, 0) + ' %'])), { style: 'margin-top:3px' })])));

  // ---------- moje potíže ----------
  function moje() {
    const vys = el('div.vysl', [], { 'aria-live': 'polite' }), volby = el('div.panel.netisk');
    const SH = [null, ['s1', 'Slabá shoda'], ['s2', 'Stojí za pozornost'], ['s3', 'Výrazná shoda']];
    function kresli() {
      const pv = stav.potize.map(J.potiz), pr = J.prunik(stav.potize, stav.rizika), max = pr.length ? Math.max(pr[0].body, 6) : 1;
      if (!pr.length) { vys.replaceChildren(el('div.prazdno', stav.potize.length ? 'Na vybrané potíže žádná živina doloženě neukazuje.' : 'Vyberte své potíže a okolnosti. Tady se ukáže, které živiny mají společné, co jíst a na co se zeptat lékaře.')); if (!stav.potize.length) return; }
      const hlavni = pr.filter((x, i) => i < 8), nej = pr.filter(x => x.shoda > 1 && J.maJidla(x.zivina.id)).slice(0, 4).map(x => x.zivina.id);
      const t = J.testy(stav.potize), hned = pv.filter(p => p.hned), rp = D.RIZIKA.filter(r => r.pozn && stav.rizika.includes(r.id));
      vys.replaceChildren(...[
        pr.length ? el('h3', 'Co mají vaše potíže společného') : vys.firstChild,
        ...hlavni.map(x => {
          const [tr_, text] = SH[x.shoda];
          return el('article.nalez.' + tr_, [el('span.zn', x.zivina.zn, { 'data-i18n': 'ne' }),
            el('header', [el('b', x.zivina.nazev), el('span.drobne', text), el('button.tl.netisk', 'Podrobnosti →', { type: 'button', onclick: () => jdi('z-' + x.zivina.id) })]),
            el('div.duvody', x.potize.map(q => el('span.mini', [el('span', q.potiz.nazev), ' ' + '●'.repeat(q.sila)])).concat(x.rizika.map(r => el('span.mini', [r.ikona + ' ', el('span', r.nazev)])))),
            el('div.draha', el('i', [], { style: `width:${x.body / max * 100}%` }), { 'aria-hidden': 'true' })]);
        }),
        pr.length ? el('p.drobne', 'Shoda není pravděpodobnost ani diagnóza. Řadí živiny podle toho, kolik vašich potíží s nimi souvisí, jak silně a jak často v Česku chybějí.') : null,
        ...rp.map(r => el('div.pozn', [r.ikona + ' ', el('span', r.pozn)])),
        t.length ? panel('🧪 Na co se zeptat lékaře', [el('div.cipy', t.slice(0, 8).map(x => cip(D.TESTY.find(y => y.id === x.test.id).nazev, () => jdi('test-' + x.test.id)))), el('p.drobne', 'Seřazeno podle toho, kolika vybraných potíží se vyšetření týká. Doplňky, hlavně železo a B12, nezačínejte brát před odběrem.')]) : null,
        nej.length ? panel('🍽️ Potraviny, které míří na víc věcí najednou', seznamJidel(J.jidla(nej, stav.pohlavi, stav.rizika.includes('vegan') ? 'zivocisne' : stav.rizika.includes('vegetarian') ? 'maso' : '', 6), nej.length)) : null,
        hned.length ? panel('🚑 Kdy nečekat', el('ul', hned.map(p => el('li', [el('b', p.nazev), ': ', el('span', p.hned)]))), '.pozor') : null,
        el('div.rada.netisk', [tl('🖨️ Vytisknout pro lékaře', () => window.print()), tl('🗑️ Vymazat výběr', () => { stav.potize = []; stav.rizika = []; uloz(); kresliVolby(); kresli(); })])
      ].filter(Boolean));
    }
    function kresliVolby() {
      const pouzite = new Set();
      volby.replaceChildren(el('h3', '1. Co vás trápí?'),
        ...D.OBLASTI.slice().sort((a, b) => a.v - b.v).map(o => {
          const s = P.filter(p => p.ob[0] === o.id && !pouzite.has(p.id)); s.forEach(p => pouzite.add(p.id));
          return s.length ? el('fieldset.skupina', [el('legend', ikonaText(o.ikona, o.nazev)), el('div.cipy', s.map(p => volba(p.nazev, stav.potize, p.id)))]) : null;
        }).filter(Boolean),
        el('h3', '2. Co se vás týká?'), el('div.cipy', D.RIZIKA.map(r => volba([r.ikona + ' ', el('span', r.nazev)], stav.rizika, r.id))));
    }
    const volba = (text, pole, id) => { const c = cip(text, () => { c.setAttribute('aria-pressed', String(prepni(pole, id))); uloz(); kresli(); }, pole.includes(id)); return c; };
    kresliVolby(); kresli();
    return [
      el('h2', 'Moje potíže'), el('p.uvod', 'Jedna potíž má desítky příčin, několik dohromady napoví víc. Označte, co vás trápí a co se vás týká. Výběr zůstává jen v tomto prohlížeči.'),
      el('div.moje', [volby, vys]), upozorneni()
    ];
  }

  // ---------- velká tabulka ----------
  function tabulka() {
    const z = D.ZIVINY.map(x => [x, J.potizeZiviny(x.id).reduce((s, y) => s + y.sila, 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    return [
      el('h2', 'Velká tabulka souvislostí'), el('p.uvod', 'Všechny potíže a živiny na jednom místě. Čím větší tečka, tím lépe je souvislost doložená, křížek znamená mýtus.'),
      el('div.ramtab', el('table.velka', [
        el('thead', el('tr', [el('th', '')].concat(z.map(x => el('th', el('button', x.zn, { type: 'button', title: x.nazev, 'aria-label': x.nazev, onclick: () => jdi('z-' + x.id) }), { scope: 'col' }))))),
        el('tbody', P.map(p => el('tr', [el('th', el('button', p.nazev, { type: 'button', onclick: () => jdi(p.id) }), { scope: 'row' })].concat(z.map(x => {
          const c = p.chybi.find(y => y[0] === x.id);
          return el('td', c ? el('i.b' + c[1], c[1] ? '' : '×', { role: 'img', 'aria-label': D.SILA[c[1]].nazev, title: D.SILA[c[1]].nazev }) : '');
        })))))
      ]), { tabindex: 0, role: 'region', 'aria-label': 'Velká tabulka souvislostí' }),
      el('div.legenda', D.SILA.map((s, i) => el('div.s' + i, [el('span.tecky', i ? '●'.repeat(i) : '×', { 'aria-hidden': 'true' }), ' ', el('b', s.nazev), ': ', el('span', s.popis)])).reverse())
    ];
  }

  // ---------- testy, kombinace, mýty, zdroje ----------
  const kartaTestu = (t, id) => el('section.panel.test', [el('h3', ['🧪 ', el('span', t.nazev)]), el('dl', [el('dt', 'Co ukáže'), el('dd', t.co), el('dt', 'Na co pozor'), el('dd', t.pozor)])], { id: id || null });
  function testy(vybrany) {
    setTimeout(() => { const e = vybrany && $('t-' + vybrany); if (e) { e.classList.add('akt'); e.scrollIntoView({ block: 'center' }); } });
    return [
      el('h2', 'Krevní testy'), el('p.uvod', 'Co který odběr prozradí a čím se dá jeho výsledek pokazit. Meze se mezi laboratořemi liší, rozhodují ty na vaší zprávě.'),
      el('div.dvojice', D.TESTY.map(t => { const k = kartaTestu(t, 't-' + t.id); k.append(el('h4', 'Hodí se při potížích'), el('div.cipy', P.filter(p => p.testy.includes(t.id)).slice(0, 8).map(p => cip(p.nazev, () => jdi(p.id))))); return k; })),
      el('div.netisk', odkazy([['zdravi_radce.html', '🩺 Zdravotní rádce: tlak, cholesterol, cukr'], ['terminy.html', '⏰ Hlídat termíny prohlídek']])), upozorneni()
    ];
  }
  const ZNAK = { dobre: '➕', zle: '⛔', lek: '💊' };
  const kombi = k => el('div.kombi', [el('div.spoj', [el('span', k.co[0]), el('span.znak', ZNAK[k.typ], { 'aria-hidden': 'true' }), el('span', k.co[1])]), el('p', k.text)]);
  function kombinace() {
    const c = (t, n, tr_) => panel(n, D.KOMBINACE.filter(k => k.typ === t).map(kombi), tr_);
    return [el('h2', 'Co spolu a co ne'), el('p.uvod', 'Stejná tableta může pomoci, nebo vyjít naprázdno. Rozhoduje, s čím ji berete.'),
      el('div.dvojice', [c('dobre', '✅ Pomáhají si'), c('zle', '↔️ Raději oddělit')]), c('lek', '💊 Pozor při užívání léků', '.pozor'),
      panel('Než si koupíte doplněk', seznam(['Sečtěte stejné živiny ze všech přípravků, které berete.', 'Porovnejte dávku s horní mezí, kterou najdete u každé živiny.', 'Vyhněte se přípravkům se stovkami až tisíci procent denní dávky.', 'Seznam doplňků ukažte lékaři i lékárníkovi a před operací je nahlaste.', 'Nečekejte zázrak za týden. Železo se doplňuje měsíce, nehty a vlasy půl roku.'])), upozorneni()];
  }
  let kv = null;
  function myty() {
    if (!kv || kv.i >= kv.poradi.length) { const p = D.MYTY.map((_, i) => i); for (let i = p.length - 1; i; i--) { const k = Math.floor(Math.random() * (i + 1)); [p[i], p[k]] = [p[k], p[i]]; } kv = { poradi: p, i: 0, dobre: 0, chyby: [] }; }
    const box = el('section.panel.kviz');
    function otazka() {
      const m = D.MYTY[kv.poradi[kv.i]], vys = el('div', [], { 'aria-live': 'polite' });
      const odpovez = o => {
        const ok = o === m.p; if (ok) kv.dobre++; else kv.chyby.push(m);
        tlac.forEach((b, i) => { b.disabled = true; if ((i === 0) === m.p) b.classList.add('spravna'); else if (!ok) b.classList.add('chybna'); });
        kv.i++;
        const dal = tl(kv.i < kv.poradi.length ? 'Další tvrzení →' : 'Zobrazit výsledek', () => kv.i < kv.poradi.length ? otazka() : konec(), '.hlavni');
        vys.replaceChildren(el('p', [el('b', ok ? '✅ Správně.' : '❌ Kdepak.'), ' ', el('span', m.proc)]), el('div.rada', [dal, tl('Víc o tom', () => jdi(m.kam))], { style: 'justify-content:center;margin-top:12px' }));
        dal.focus({ preventScroll: true });
      };
      const tlac = [el('button.odp', '👍 Pravda', { type: 'button', onclick: () => odpovez(true) }), el('button.odp', '👎 Mýtus', { type: 'button', onclick: () => odpovez(false) })];
      box.replaceChildren(el('span.drobne', `${kv.i + 1} / ${kv.poradi.length}`), el('blockquote', m.v), el('div.odpovedi', tlac), vys);
    }
    function konec() {
      box.replaceChildren(el('h3', 'Váš výsledek'), el('blockquote', `${kv.dobre} / ${kv.poradi.length}`),
        kv.chyby.length ? el('div', [el('h4', 'K zapamatování'), el('ul', kv.chyby.map(m => el('li', [el('b', m.v), ' ', el('span', m.proc)])), { style: 'text-align:left' })]) : el('p', 'Všechno správně. Na reklamu na doplňky vás jen tak nikdo nenachytá.'),
        el('div', tl('🔁 Zkusit znovu', () => { kv = null; jdi('myty'); }, '.hlavni')));
    }
    otazka();
    return [el('h2', 'Pravda, nebo mýtus?'), el('p.uvod', 'Šestnáct tvrzení, která slyšíte od známých i z reklam. Kolik jich rozpoznáte?'), box];
  }
  function zdroje() {
    return [
      el('h2', 'Zdroje a omezení'),
      panel('Jak stránku číst', seznam([
        'Stránku nenapsal ani neposoudil lékař. Shrnuje obecně přijímané poznatky a doporučení pro dospělé.',
        'Tři tečky znamenají, že nedostatek potíž prokazatelně působí. Neznamenají, že ji působí právě u vás.',
        'Většina uvedených potíží má častější příčinu než chybějící vitamín.',
        'Denní dávky jsou evropské hodnoty EFSA. Na obalech bývají procenta z jiné referenční hodnoty, proto se mohou lišit.',
        'Síla souvislosti je naše zařazení podle přehledů a učebnicových příznaků, ne výsledek jednoho měření.',
        'Obsah živin pochází hlavně z americké databáze USDA, jod a selen z francouzské CIQUAL. České potraviny se mohou lišit.'])),
      panel('Zdroje', [el('ul', D.ZDROJE.map(([n, u]) => el('li', el('a', n, { href: u, target: '_blank', rel: 'noopener noreferrer' })))), el('p.drobne', ['Ověřeno:', ' ' + D.OVERENO])]),
      panel('Obrázky', el('p', 'Ilustrace vytvořila umělá inteligence. Jsou jen orientační, podle nich se potíže neurčují.'))
    ];
  }

  // ---------- navigace ----------
  const POHLEDY = { prehled, moje, ziviny, jidlo, tabulka, testy, kombinace, myty, zdroje };
  let pohled = 'prehled';
  const adresa = h => { try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* nevadí */ } };
  function jdi(id, bezHistorie) {
    let cil = id || 'prehled', obsah;
    const pos = $('main').scrollTop;
    if (cil.startsWith('telo-')) { oblast = D.OBLASTI.some(o => o.id === cil.slice(5)) ? cil.slice(5) : ''; dotaz = ''; cil = 'prehled'; }
    else if (cil === 'prehled' && !bezHistorie) { oblast = ''; dotaz = ''; }
    const p = J.potiz(cil), z = cil.startsWith('z-') && J.zivina(cil.slice(2)), t = cil.startsWith('test-') && D.TESTY.some(x => x.id === cil.slice(5));
    if (!p && !z && !t && !Object.hasOwn(POHLEDY, cil)) cil = 'prehled';
    if (!bezHistorie && obal.firstChild && pohled !== cil) { zpet.push([pohled, pos]); if (zpet.length > 40) zpet.shift(); }
    pohled = cil;
    obsah = p ? detail(p) : z ? zivina(z) : t ? testy(cil.slice(5)) : POHLEDY[cil]();
    obal.replaceChildren(...[zpet.length ? el('div.netisk', tl('← Zpět', () => { const [k, y] = zpet.pop(); jdi(k, true); requestAnimationFrame(() => requestAnimationFrame(() => { $('main').scrollTop = y; })); })) : null].concat(obsah).filter(Boolean));
    obal.querySelectorAll('.strom').forEach(s => requestAnimationFrame(s._kresli));
    document.querySelectorAll('[data-pohled]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pohled === (t ? 'testy' : z ? 'ziviny' : cil))));
    zavri();
    $('main').scrollTop = 0; window.scrollTo(0, 0);
    if (!bezHistorie && document.activeElement === document.body) $('main').focus({ preventScroll: true });
    adresa(cil === 'prehled' ? (oblast ? 'telo-' + oblast : '') : cil);
  }
  function zavri() {
    document.querySelectorAll('.nabidka').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  $('nabOblasti').append(...D.OBLASTI.map(o => el('button.tl', ikonaText(o.ikona, o.nazev), { type: 'button', onclick: () => jdi('telo-' + o.id) })));
  document.addEventListener('click', async e => {
    const n = e.target.closest('[data-nabidka]'), p = e.target.closest('[data-pohled]'), a = e.target.closest('[data-prikaz]');
    if (n) {
      const m = $(n.dataset.nabidka), otevrit = m.hidden;
      zavri();
      if (otevrit) {
        const r = n.getBoundingClientRect();
        m.hidden = false; n.setAttribute('aria-expanded', 'true');
        m.style.top = r.bottom + 4 + 'px'; m.style.maxHeight = innerHeight - r.bottom - 12 + 'px';
        m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
        m.querySelector('button').focus({ preventScroll: true });
      }
      return;
    }
    if (p) return jdi(p.dataset.pohled);
    if (!e.target.closest('.nabidka') || a) zavri();
    if (a && a.dataset.prikaz === 'tisk') window.print();
    if (a && a.dataset.prikaz === 'smaz' && await Dialog.potvrd('Vymazat vybrané potíže, okolnosti i nastavení?')) {
      Object.assign(stav, { potize: [], rizika: [], pohlavi: 'z', jidlo: ['fe', 'mg'], bez: '' });
      try { localStorage.removeItem(KLIC); } catch (x) { /* nevadí */ }
      pocet(); jdi(pohled, true);
    }
  });
  document.addEventListener('keydown', e => {
    const m = document.querySelector('.nabidka:not([hidden])'); if (!m) return;
    if (e.key === 'Escape') { const b = document.querySelector(`[data-nabidka="${m.id}"]`); zavri(); b.focus(); }
    const k = { ArrowDown: 1, ArrowUp: -1 }[e.key], t = [...m.querySelectorAll('button')];
    if (k) { e.preventDefault(); t[(t.indexOf(document.activeElement) + k + t.length) % t.length].focus(); }
  });
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== pohled) jdi(h); });
  pocet();
  jdi(location.hash.slice(1) || 'prehled');
})();
