// Mudry – rozhraní stránky obsah/mudry.html
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const P = MUDRY.polozky, J = MUDRY_JADRO, podle = Object.fromEntries(P.map(m => [m.id, m]));
  const KLIC = 'webapp_mudry';
  const tr = x => (window.I18N && I18N.t ? I18N.t(x) : x);
  const obr = id => `mudry/obr/${id}.webp`;
  const el = (tag, vlast, ...deti) => { const e = Object.assign(document.createElement(tag), vlast || {}); e.append(...deti.filter(x => x != null)); return e; };

  let data;
  try { data = J.ocisti(JSON.parse(localStorage.getItem(KLIC)), P); } catch (e) { data = J.ocisti(null, P); }
  const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(data)); } catch (e) { Dialog.chyba('Nastavení se nepodařilo uložit.'); } };

  /* ---------- záložky ---------- */
  function zalozka(z) {
    $$('main > section').forEach(s => { s.hidden = s.id !== 'zal-' + z; });
    $$('#zalozky button').forEach(b => b.setAttribute('aria-pressed', b.dataset.zal === z));
    $$('.jen-prehled').forEach(e => { e.hidden = z !== 'prehled'; });
    if (z === 'kviz' && !kv) kvizUvod();
    scrollTo(0, 0);
  }
  $('#zalozky').onclick = e => { const b = e.target.closest('button'); if (b) zalozka(b.dataset.zal); };

  /* ---------- přehled ---------- */
  const filtr = { text: '', sk: '', ruce: '', oblibene: false };
  let videne = [];
  function dlazdice(m, seznam) {
    const b = el('button', { className: 'dlazdice', type: 'button' },
      el('img', { src: obr(m.id), alt: '', loading: 'lazy', width: 480, height: 480 }),
      el('span', { className: 'n', textContent: m.nazev }), el('span', { className: 'v', textContent: m.vyznam }),
      data.oblibene.includes(m.id) ? el('span', { className: 'srdce', textContent: '♥' }) : null);
    b.dataset.id = m.id;
    b.onclick = () => detail(m.id, seznam);
    return b;
  }
  function prehled() {
    videne = J.hledej(P, { ...filtr, jen: filtr.oblibene ? new Set(data.oblibene) : null }, tr);
    $('#mrizka').replaceChildren(...videne.map(m => dlazdice(m, videne)));
    $('#prazdno').hidden = videne.length > 0;
    $('#denni').hidden = !!(filtr.text || filtr.sk || filtr.ruce || filtr.oblibene);
    const sk = MUDRY.skupiny.find(s => s.id === filtr.sk);
    $('#popisSk').hidden = !sk; $('#popisSk').textContent = sk ? sk.popis : '';
    $('#filtrNazev').textContent = sk ? sk.nazev : filtr.ruce === '1' ? 'Jednou rukou' : filtr.ruce === '2' ? 'Oběma rukama' : 'Všechny druhy';
    $('#tlOblibene').setAttribute('aria-pressed', filtr.oblibene);
  }
  $('#hledat').oninput = e => { filtr.text = e.target.value; prehled(); };
  $('#tlOblibene').onclick = () => { filtr.oblibene = !filtr.oblibene; prehled(); };
  $('#zrusFiltr').onclick = () => { Object.assign(filtr, { text: '', sk: '', ruce: '', oblibene: false }); $('#hledat').value = ''; prehled(); };
  $('#tlTisk').onclick = () => { $$('#mrizka img').forEach(i => { i.loading = 'eager'; }); Promise.all($$('#mrizka img').map(i => i.decode().catch(() => {}))).then(() => print()); };

  const nab = $('#nabidka'), tlF = $('#tlFiltr');
  const zavriNab = () => { nab.hidden = true; tlF.setAttribute('aria-expanded', 'false'); };
  tlF.onclick = () => {
    if (!nab.hidden) return zavriNab();
    const polozka = (text, sk, ruce) => { const b = el('button', { className: 'tl', type: 'button', textContent: text }); b.setAttribute('aria-pressed', filtr.sk === sk && filtr.ruce === ruce); b.onclick = () => { filtr.sk = sk; filtr.ruce = ruce; zavriNab(); prehled(); tlF.focus(); }; return b; };
    nab.replaceChildren(polozka('Všechny druhy', '', ''), ...MUDRY.skupiny.map(s => polozka(s.ikona + ' ' + s.nazev, s.id, '')), el('hr'), polozka('Jednou rukou', '', '1'), polozka('Oběma rukama', '', '2'));
    nab.hidden = false; tlF.setAttribute('aria-expanded', 'true');
    const r = tlF.getBoundingClientRect();
    nab.style.top = r.bottom + 4 + 'px'; nab.style.left = Math.max(6, Math.min(r.left, innerWidth - nab.offsetWidth - 6)) + 'px';
    nab.querySelector('button').focus();
  };
  addEventListener('pointerdown', e => { if (!nab.hidden && !nab.contains(e.target) && !tlF.contains(e.target)) zavriNab(); });
  addEventListener('scroll', zavriNab, { passive: true });

  { const d = new Date(), m = P[Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) % P.length];
    $('#denni').append(el('img', { src: obr(m.id), alt: '' }), el('span', {}, el('small', { textContent: 'Mudra na dnešní den' }), el('b', { textContent: m.nazev }), el('small', { textContent: m.popis })));
    $('#denni').onclick = () => detail(m.id, P); }

  /* ---------- detail ---------- */
  const dlg = $('#detail');
  function detail(id, seznam) {
    const m = podle[id], i = seznam.indexOf(m), sk = MUDRY.skupiny.find(s => s.id === m.sk);
    const tl = (text, fce, popis) => { const b = el('button', { className: 'tl', type: 'button', textContent: text }); b.onclick = fce; if (popis) { b.title = popis; b.setAttribute('aria-label', popis); } return b; };
    const jdi = k => detail(seznam[(i + k + seznam.length) % seznam.length].id, seznam);
    dlg._jdi = jdi;
    const je = data.oblibene.includes(id);
    const srdce = tl(je ? '♥ V oblíbených' : '♡ Do oblíbených', () => {
      data.oblibene = je ? data.oblibene.filter(x => x !== id) : [...data.oblibene, id]; uloz(); prehled(); detail(id, seznam);
    });
    srdce.id = 'dSrdce'; srdce.setAttribute('aria-pressed', je);
    const sans = el('p', { className: 'sans', textContent: `${m.deva} · ${m.iast}` }); sans.dataset.i18n = 'ne'; sans.lang = 'sa';
    const minuty = el('span', {}, el('span', { textContent: 'Doporučeno minut:', style: 'all:unset' }), ` ${m.min}`);
    $('#detailTelo').replaceChildren(
      el('div', { className: 'nahore' }, el('div', {}, tl('◀', () => jdi(-1), 'Předchozí mudra'), tl('▶', () => jdi(1), 'Další mudra')), tl('✕', () => dlg.close(), 'Zavřít')),
      el('div', {}, el('img', { className: 'obr', src: obr(id), alt: m.nazev }),
        el('div', { className: 'tlacitka' }, srdce, tl('➕ Do sestavy', () => { data.sestava.push([id, m.min]); zmenaSestavy(); Dialog.info('Přidáno do sestavy v záložce Cvičení'); }))),
      el('div', {}, el('h2', { id: 'dNazev', textContent: m.nazev }), sans, el('p', {}, el('b', { textContent: m.vyznam })),
        el('div', { className: 'stitky' }, el('span', { textContent: sk.nazev }), el('span', { textContent: m.ruce === 1 ? 'Jednou rukou' : 'Oběma rukama' }), m.sk === 'tanec' ? null : minuty),
        el('p', { textContent: m.popis }),
        el('h3', { textContent: 'Jak na to' }), el('ol', {}, ...m.postup.map(x => el('li', { textContent: x }))),
        el('h3', { textContent: 'Tradiční výklad' }), el('p', { textContent: m.tradice }),
        m.pozor ? el('p', { className: 'pozor', textContent: m.pozor }) : null));
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
  dlg.onkeydown = e => { if (e.key === 'ArrowLeft') dlg._jdi(-1); if (e.key === 'ArrowRight') dlg._jdi(1); };

  /* ---------- podle prstů ---------- */
  // pravá ruka dlaní k divákovi: zleva malík, prsteník, prostředník, ukazovák, vpravo palec
  const PRSTY = [{ n: 'Ukazovák', x: 172, h: 118 }, { n: 'Prostředník', x: 134, h: 134 }, { n: 'Prsteník', x: 96, h: 120 }, { n: 'Malík', x: 58, h: 92 }];
  const STAVY = { N: 'natažený', T: 'dotýká se palce', O: 'ohnutý do dlaně' };
  let stav = ['T', 'N', 'N', 'N'];
  const nastavPrst = (i, z) => { stav[i] = z; prsty(); };
  function prsty() {
    const Y = 165;
    const kus = (p, i) => {
      const s = stav[i], v = s === 'N' ? p.h : s === 'T' ? 58 : 26;
      return `<g class="prst ${s}" data-i="${i}" tabindex="0" role="button" aria-label="${tr(p.n)}: ${tr(STAVY[s])}"><rect class="plocha" x="${p.x - 19}" y="${Y - 140}" width="38" height="170"/>` +
        `<rect class="kuze" x="${p.x - 17}" y="${Y - v}" width="34" height="${v + 26}" rx="17"/>` +
        (s === 'O' ? `<rect class="kuze" x="${p.x - 14}" y="${Y - 14}" width="28" height="58" rx="14"/>` : '') + '</g>';
    };
    const spoje = PRSTY.map((p, i) => stav[i] === 'T' ? `<path class="spoj" d="M${p.x} ${Y - 44} Q ${(p.x + 236) / 2} ${Y - 78} 236 ${Y + 8}"/>` : '').join('');
    const fokus = document.activeElement && document.activeElement.closest('#ruka .prst'), fi = fokus && fokus.dataset.i;
    $('#ruka').innerHTML = `<svg viewBox="0 0 280 340"><path class="kuze" d="M76 335 L76 290 Q36 250 40 170 L190 170 Q198 200 190 262 Q178 285 172 335 Z"/>` +
      `<path class="kuze" d="M168 268 Q198 238 214 180 Q220 158 238 163 Q256 169 250 194 Q238 252 184 296 Z"/>${PRSTY.map(kus).join('')}${spoje}</svg>`;
    if (fi != null) $(`#ruka .prst[data-i="${fi}"]`).focus();
    $('#prstyStav').replaceChildren(...PRSTY.map((p, i) => {
      const s = el('select', { className: 'vstup' }, ...Object.entries(STAVY).map(([k, t]) => el('option', { value: k, textContent: t })));
      s.value = stav[i]; s.onchange = () => { nastavPrst(i, s.value); $$('#prstyStav select')[i].focus(); };
      return el('label', {}, el('span', { textContent: MUDRY.zivly[i + 1].ikona + ' ' + p.n }), s);
    }));
    const r = J.podlePrstu(P, stav.join(''));
    $('#presne').replaceChildren(...(r.presne.length ? r.presne.map(m => dlazdice(m, r.presne)) : [el('p', { className: 'tlumeny', textContent: 'Takovou mudru tu nemáme.' })]));
    $('#podobneObal').hidden = !r.podobne.length;
    $('#podobne').replaceChildren(...r.podobne.map(m => dlazdice(m, r.podobne)));
  }
  const dalsiStav = g => nastavPrst(+g.dataset.i, 'NTO'['NTO'.indexOf(stav[g.dataset.i]) + 1] || 'N');
  $('#ruka').onclick = e => { const g = e.target.closest('.prst'); if (g) dalsiStav(g); };
  $('#ruka').onkeydown = e => { const g = e.target.closest('.prst'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dalsiStav(g); } };

  /* ---------- cvičení ---------- */
  // beh = {kroky, od (čas startu), pauza (uplynulé ms, když stojí), krok}
  let beh = null, tik = 0, zamek = null, zvukCtx = null;
  function gong() {
    if (!data.zvuk) return;
    try {
      zvukCtx = zvukCtx || new (window.AudioContext || window.webkitAudioContext)(); zvukCtx.resume();
      const t = zvukCtx.currentTime;
      [[196, .3, 5], [392.8, .16, 3.5], [530, .1, 2.6], [789, .05, 1.6]].forEach(([f, h, d]) => {
        const o = zvukCtx.createOscillator(), g = zvukCtx.createGain(); o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(h, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d);
        o.connect(g).connect(zvukCtx.destination); o.start(t); o.stop(t + d);
      });
    } catch (e) { /* bez zvuku */ }
  }
  async function bdelost(ano) {
    try {
      if (ano && !zamek && navigator.wakeLock) { const z = await navigator.wakeLock.request('screen'); z.onrelease = () => { if (zamek === z) zamek = null; }; if (beh && beh.pauza == null) zamek = z; else z.release(); }
      if (!ano && zamek) { const z = zamek; zamek = null; z.release(); }
    } catch (e) { /* zámek obrazovky není nutný */ }
  }
  const uplynulo = () => beh.pauza != null ? beh.pauza : Date.now() - beh.od;
  function kresliCviceni() {
    const kroky = beh ? beh.kroky : data.sestava, p = beh ? J.poloha(kroky, uplynulo()) : { krok: 0, zbyva: kroky.length ? kroky[0][1] * 60000 : 0, celkem: 1 };
    const m = kroky.length ? podle[kroky[p.krok][0]] : podle.dhjana;
    if ($('#cvObr').dataset.id !== m.id) { $('#cvObr').dataset.id = m.id; $('#cvObr').src = obr(m.id); }
    const nazev = kroky.length ? m.nazev : 'Vyberte sestavu', popis = kroky.length ? m.popis : 'Zvolte hotovou sestavu nebo si složte vlastní.';
    if ($('#cvNazev').dataset.cs !== nazev) { $('#cvNazev').dataset.cs = nazev; $('#cvNazev').textContent = nazev; $('#cvPopis').textContent = popis; }
    $('#cvCas').textContent = J.mmss(p.zbyva);
    $('#oblouk').style.strokeDasharray = `${beh ? 100 - p.zbyva / p.celkem * 100 : 0} 100`;
    const text = !beh ? '▶ Začít' : beh.pauza != null ? '▶ Pokračovat' : '⏸ Pauza';
    if ($('#cvStart').dataset.cs !== text) { $('#cvStart').dataset.cs = text; $('#cvStart').textContent = text; }
    $('#cvStart').disabled = !kroky.length;
    $('#cvZpet').disabled = $('#cvDal').disabled = $('#cvStop').disabled = !beh;
    $$('#sestava li').forEach((li, i) => li.classList.toggle('ted', !!beh && i === p.krok));
    return p;
  }
  function krokCasu() {
    if (!beh || beh.pauza != null) return;
    const p = J.poloha(beh.kroky, uplynulo());
    if (p.hotovo) { gong(); konec(); Dialog.info('Cvičení je hotové. Chvíli ještě zůstaňte v klidu.'); return; }
    if (p.krok !== beh.krok) { beh.krok = p.krok; gong(); }
    kresliCviceni();
  }
  function konec() { clearInterval(tik); beh = null; bdelost(false); kresliSestavu(); }
  $('#cvStart').onclick = () => {
    if (!beh) { beh = { kroky: data.sestava.map(k => k.slice()), od: Date.now(), pauza: null, krok: 0 }; tik = setInterval(krokCasu, 250); gong(); bdelost(true); kresliSestavu(); }
    else if (beh.pauza != null) { beh.od = Date.now() - beh.pauza; beh.pauza = null; bdelost(true); }
    else { beh.pauza = uplynulo(); bdelost(false); }
    kresliCviceni();
  };
  function skoc(k) {
    const i = J.poloha(beh.kroky, uplynulo()).krok + k;
    if (i >= beh.kroky.length) return konec();
    const ms = J.zacatek(beh.kroky, Math.max(0, i)); beh.krok = Math.max(0, i);
    if (beh.pauza != null) beh.pauza = ms; else { beh.od = Date.now() - ms; gong(); }
    kresliCviceni();
  }
  $('#cvZpet').onclick = () => skoc(-1); $('#cvDal').onclick = () => skoc(1); $('#cvStop').onclick = konec;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && beh && beh.pauza == null) { bdelost(true); krokCasu(); } });

  // změna sestavy během cvičení by rozhodila čas, proto se úpravy na tu dobu zamknou
  function kresliSestavu() {
    const radky = data.sestava.map(([id, min], i) => {
      const cislo = el('input', { type: 'number', className: 'vstup', min: 1, max: 60, value: min, disabled: !!beh }); cislo.setAttribute('aria-label', 'Minuty');
      cislo.onchange = () => { data.sestava[i][1] = Math.max(1, Math.min(60, Math.round(+cislo.value) || 1)); zmenaSestavy(); };
      const tl = (t, popis, f, vyp) => { const b = el('button', { className: 'tl', type: 'button', textContent: t, title: popis, disabled: vyp || !!beh }); b.setAttribute('aria-label', popis); b.onclick = () => { f(); zmenaSestavy(); }; return b; };
      return el('li', {}, el('img', { src: obr(id), alt: '' }), el('span', { className: 'n', textContent: podle[id].nazev }), cislo, el('span', { className: 'tlumeny', textContent: 'min' }),
        tl('▲', 'Posunout nahoru', () => { data.sestava.splice(i - 1, 0, data.sestava.splice(i, 1)[0]); }, i === 0), tl('✕', 'Odebrat', () => data.sestava.splice(i, 1)));
    });
    $('#sestava').replaceChildren(...(radky.length ? radky : [el('li', { className: 'prazdna', textContent: 'Zatím prázdná.' })]));
    $('#celkem').textContent = data.sestava.reduce((a, k) => a + k[1], 0);
    $$('#hotove button,#pridej,#vyprazdni').forEach(b => { b.disabled = !!beh; });
    kresliCviceni();
  }
  function zmenaSestavy() { uloz(); kresliSestavu(); }
  $('#hotove').append(...MUDRY.sestavy.map(s => { const b = el('button', { className: 'tl', type: 'button', textContent: s.nazev }); b.onclick = async () => {
    const stejna = MUDRY.sestavy.some(x => JSON.stringify(x.kroky) === JSON.stringify(data.sestava));
    if (data.sestava.length && !stejna && !await Dialog.potvrd('Nahradit vaši sestavu touto?')) return;
    data.sestava = s.kroky.map(k => k.slice()); zmenaSestavy(); }; return b; }));
  $('#pridejVyber').append(...MUDRY.skupiny.filter(s => s.id !== 'tanec').map(s => el('optgroup', { label: s.nazev }, ...P.filter(m => m.sk === s.id).map(m => el('option', { value: m.id, textContent: m.nazev })))));
  $('#pridej').onclick = () => { const id = $('#pridejVyber').value; data.sestava.push([id, podle[id].min]); zmenaSestavy(); };
  $('#vyprazdni').onclick = async () => { if (data.sestava.length && await Dialog.potvrd('Vyprázdnit celou sestavu?')) { data.sestava = []; zmenaSestavy(); } };
  $('#zvuk').checked = data.zvuk; $('#zvuk').onchange = e => { data.zvuk = e.target.checked; uloz(); };

  /* ---------- kvíz ---------- */
  let kv = null;
  const POCET = 10;
  const rekord = () => el('p', { className: 'tlumeny' }, el('span', { textContent: 'Nejlepší výsledek z deseti:' }), ` ${data.rekord}`);
  function kvizUvod() {
    const b = el('button', { className: 'tl hlavni-tl', id: 'kvStart', type: 'button', textContent: 'Začít kvíz' }); b.onclick = kvizStart;
    $('#kviz').replaceChildren(el('h2', { textContent: 'Poznáte mudru?' }), el('p', { textContent: 'Deset otázek: střídavě hledáte název k obrázku a obrázek k názvu.' }), rekord(), b);
  }
  function kvizStart() { kv = { otazky: J.kviz(P, POCET), i: 0, body: 0 }; otazka(); }
  function otazka() {
    const q = kv.otazky[kv.i], m = podle[q.spravne], obrazky = q.typ === 'obrazky';
    const dal = el('button', { className: 'tl hlavni-tl', id: 'kvDal', type: 'button', textContent: kv.i + 1 < POCET ? 'Další otázka' : 'Výsledek' }); dal.style.visibility = 'hidden';
    const vysl = el('p'); vysl.setAttribute('aria-live', 'polite'); vysl.style.minHeight = '1.5em';
    const volby = q.moznosti.map((id, n) => {
      const b = el('button', { className: 'volba', type: 'button' }, obrazky ? el('img', { src: obr(id), alt: '' }) : podle[id].nazev);
      if (obrazky) b.setAttribute('aria-label', 'Obrázek ' + (n + 1));
      b.dataset.id = id;
      b.onclick = () => {
        const dobre = id === m.id; if (dobre) kv.body++;
        volby.forEach(v => { v.disabled = true; if (v.dataset.id === m.id) v.classList.add('dobre'); }); if (!dobre) b.classList.add('spatne');
        vysl.replaceChildren(el('b', { textContent: dobre ? '✓ Správně.' : '✗ Vedle.' }), ' ', el('span', { textContent: m.vyznam }));
        $('#kvBody').textContent = kv.body; dal.style.visibility = ''; dal.focus({ preventScroll: true });
      };
      return b;
    });
    dal.onclick = () => { if (++kv.i < POCET) otazka(); else vysledek(); };
    $('#kviz').replaceChildren(el('div', { className: 'hlava' }, el('span', {}, el('span', { textContent: 'Otázka' }), ` ${kv.i + 1} / ${POCET}`), el('span', {}, el('span', { textContent: 'Body:' }), ' ', el('b', { id: 'kvBody', textContent: kv.body }))),
      ...(obrazky ? [el('p', { textContent: 'Který obrázek ukazuje toto gesto?' }), el('h2', { textContent: m.nazev })] : [el('img', { className: 'otazka', src: obr(m.id), alt: '' }), el('p', { textContent: 'Jak se toto gesto jmenuje?' })]),
      el('div', { className: 'volby' }, ...volby), vysl, dal);
  }
  function vysledek() {
    const b = el('button', { className: 'tl hlavni-tl', type: 'button', textContent: 'Hrát znovu' }); b.onclick = kvizStart;
    if (kv.body > data.rekord) { data.rekord = kv.body; uloz(); }
    $('#kviz').replaceChildren(el('h2', { textContent: 'Hotovo' }), el('div', { className: 'velke', id: 'kvVysledek', textContent: `${kv.body} / ${POCET}` }),
      el('p', { textContent: kv.body === POCET ? 'Bez jediné chyby!' : kv.body >= 6 ? 'Pěkný výsledek.' : 'Projděte si přehled a zkuste to znovu.' }), rekord(), b);
  }

  /* ---------- o mudrách ---------- */
  $('#zivly').append(el('tbody', {}, ...MUDRY.zivly.map(z => el('tr', {}, el('td', { textContent: z.prst }), el('td', { textContent: z.ikona + ' ' + z.zivel })))));

  prehled(); prsty(); kresliSestavu(); zalozka('prehled');
  window.MUDRY_UI = { data: () => data, beh: () => beh, kviz: () => kv, posun: ms => { beh.od -= ms; krokCasu(); } };
})();
