/* Mýdla a svíčky – ovládání stránky. Výpočet a kontrola jsou v jadro.js, texty postupu v postup.js, kresby v kresby.js.
   Bezpečnostní pravidlo UI: co zakáže kontrola (V.stop), to nejde vytisknout, zkopírovat, spustit jako postup, olepit ani zapsat. */
(function () {
  'use strict';
  const D = window.MydlaData, J = window.MydlaJadro, PO = window.MydlaPostup, PR = window.MydlaPriklady.PRIKLADY, K = window.MydlaKresby;
  const $ = (id) => document.getElementById(id), $$ = (s, e) => [...(e || document).querySelectorAll(s)], esc = K.esc, tr = K.tr, F = J.fmt;
  const KL = 'webapp_mydla_svicky_', cti = (k) => { try { return JSON.parse(localStorage.getItem(KL + k) || 'null'); } catch (e) { return null; } };
  let plne = false;                                                  // rozdělaný recept se ukládá po každém písmenu, hláška o plném úložišti stačí jednou
  const pis = (k, v) => { try { localStorage.setItem(KL + k, JSON.stringify(v)); plne = false; return true; } catch (e) { if (k !== 'projekt' || !plne) Dialog.chyba('Úložiště prohlížeče je plné, změny se neuložily.'); plne = true; return false; } };
  /** Uložené recepty; co nemá název a recept (poškozená data), se přeskočí. */
  const recepty = () => { const s = cti('recepty'); return (Array.isArray(s) ? s : []).filter((x) => x && typeof x === 'object' && typeof x.nazev === 'string' && x.recept && typeof x.recept === 'object').map((x) => Object.assign({}, x, { nazev: x.nazev.slice(0, 60), cas: J.cis(x.cas, 0, 0, 8e15), druh: x.druh === 'svicka' ? 'svicka' : 'mydlo' })); };
  const dnes = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const den = K.datum;
  const POHLEDY = ['mydlo', 'svicka', 'postup', 'denik', 'etiketa', 'bezpecnost', 'navrh', 'porovnani', 'roztok', 'sklad', 'zkousky'];
  const ZN = { chyba: '⛔', pozor: '⚠️', tip: '💡', ok: '✅' };

  /* ================================================== stav ================================================== */
  const ETIKETA0 = { nazev: '', pod: '', tvar: 'obd', w: 80, h: 55, styl: 'ramec', barva: '#356b52', inci: 'cs', g: 0, sarze: '', datum: '', hotovo: '', ks: 8, slozeni: '', pozn: '', druh: 'mydlo', zdroj: 'recept', varka: '', zablok: false, rucne: {} };
  const normE = (o) => { o = o && typeof o === 'object' ? o : {}; const z = ETIKETA0, t = (k, n) => String(o[k] == null ? z[k] : o[k]).slice(0, n), v = (k, m) => (m.includes(o[k]) ? o[k] : z[k]);
    return { nazev: t('nazev', 60), pod: t('pod', 80), tvar: v('tvar', ['obd', 'kruh']), w: J.cis(o.w, 80, 30, 180), h: J.cis(o.h, 55, 25, 250), styl: v('styl', ['cista', 'ramec', 'bylinky']), barva: /^#[0-9a-f]{6}$/i.test(o.barva) ? o.barva : z.barva, inci: v('inci', ['cs', 'inci']), g: J.cis(o.g, 0, 0, 20000), sarze: t('sarze', 20), datum: J.jeDatum(o.datum) ? o.datum : '', hotovo: J.jeDatum(o.hotovo) ? o.hotovo : '', ks: Math.round(J.cis(o.ks, 8, 1, 120)), slozeni: t('slozeni', 900), pozn: t('pozn', 400), druh: v('druh', ['mydlo', 'svicka']), zdroj: v('zdroj', ['recept', 'denik']), varka: t('varka', 40), zablok: !!o.zablok, rucne: Object.fromEntries(Object.keys(o.rucne || {}).filter((k) => k in z).map((k) => [k, true])) }; };
  const normP = (o) => { o = o && typeof o === 'object' ? o : {}; return { m: J.normMydlo(o.m || J.MYDLO0), s: J.normSvicka(o.s || J.SVICKA0), e: normE(o.e), druh: o.druh === 'svicka' ? 'svicka' : 'mydlo', jednotka: J.JEDNOTKY[o.jednotka] ? o.jednotka : 'g' }; };
  const ulozene = Object(cti('projekt'));
  let P = normP(ulozene);
  if (!ulozene.m) { P.m.nazev = tr(P.m.nazev); P.s.nazev = tr(P.s.nazev); }
  const vychozi = { mydlo: JSON.stringify(P.m), svicka: JSON.stringify(P.s) }, rozdelane = { get mydlo() { return !!ulozene.m || JSON.stringify(P.m) !== vychozi.mydlo; }, get svicka() { return !!ulozene.m || JSON.stringify(P.s) !== vychozi.svicka; } };
  let pohled = POHLEDY.includes(ulozene.pohled) ? ulozene.pohled : 'mydlo', VM, VS;
  let DU = null;                                                     // dílna (dilna_ui.js), vzniká před startem
  const nactiDenik = () => { const s = cti('denik'); return (Array.isArray(s) ? s : []).map(J.normZapis).filter(Boolean); };
  let denik = nactiDenik();
  const zpet = [], znovu = []; let posledni = '', posledniCas = 0; const otevreneTuky = new Set();
  /** Jediná cesta ke změně receptu: uloží krok pro Zpět, přepočítá a překreslí. klic = pole, jehož psaní se slučuje do jednoho kroku. */
  function zmen(f, klic) {
    const pred = JSON.stringify(P); f(); P = normP(P);
    if (JSON.stringify(P) !== pred) { const t = Date.now(); if (!klic || klic !== posledni || t - posledniCas > 1500) { zpet.push(pred); if (zpet.length > 120) zpet.shift(); } posledni = klic || ''; posledniCas = t; znovu.length = 0; }
    vykresli();
  }
  const krok = (z, kam) => { if (!z.length) return; kam.push(JSON.stringify(P)); P = normP(JSON.parse(z.pop())); posledni = ''; vykresli(true); };
  const V = () => (P.druh === 'svicka' ? VS : VM), dokonci = () => { const a = document.activeElement; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) a.blur(); };
  const stopHlaska = () => { Dialog.chyba('Recept není bezpečný. Nejdřív opravte červená místa v kontrole.'); prepni(P.druh); };
  /* Zapisuje se jen skutečná změna. Zavření nebo přepnutí staršího okna tak nepřepíše recept, který mezitím uložilo jiné okno. */
  let casUloz, ulozP = JSON.stringify(P), ulozPohled = pohled;
  const ulozStav = () => { clearTimeout(casUloz); casUloz = setTimeout(ulozHned, 250); }, ulozHned = () => {
    clearTimeout(casUloz); const s = JSON.stringify(P); if (s === ulozP && pohled === ulozPohled) return;
    const jiny = s === ulozP ? cti('projekt') : null; if (pis('projekt', jiny && jiny.m ? Object.assign(jiny, { pohled }) : Object.assign({ pohled }, P))) { ulozP = s; ulozPohled = pohled; }
  };
  addEventListener('pagehide', ulozHned);

  /* ================================================== formulář ================================================== */
  const cesta = (o, c) => c.split('.').reduce((q, k) => q[k], o), nastavCestu = (o, c, v) => { const k = c.split('.'), p = k.pop(); cesta(o, k.join('.'))[p] = v; };
  const cislice = (x, n) => (isFinite(x) ? String(+(+x).toFixed(n)) : '');
  function podminky() {
    const m = P.m, s = P.s, f = m.forma.tvar, t = s.tvar, zad = m.rezim === 'zadany';
    return { na: m.louh !== 'k', k: m.louh !== 'na', smes: m.louh === 'smes' && !zad, pocitat: !zad, zadany: zad, zadanyNa: zad && m.louh !== 'k', zadanyK: zad && m.louh !== 'na', v_konc: m.voda.typ === 'konc', v_pomer: m.voda.typ === 'pomer', v_proc: m.voda.typ === 'proc', v_g: m.voda.typ === 'g',
      vune: m.vune.typ !== 'zadna', vune_cert: m.vune.typ === 'cert', vune_latka: m.vune.typ === 'latka', kys: m.kys.typ !== 'zadna', f_a: f === 'kvadr' || f === 'pulvalec', f_b: f === 'kvadr', f_d: f === 'valec' || f === 'pulvalec', f_h: f === 'kvadr' || f === 'valec', f_ml: f === 'ml', f_plat: f !== 'ml', reden: m.louh === 'k', tvrde: m.louh !== 'k',
      s_d: t === 'valec' || t === 'kuzel' || t === 'koule', s_a: t === 'kvadr', s_h: t === 'valec' || t === 'kvadr' || t === 'kuzel', s_ml: t === 'ml', s_nadoba: s.typ === 'nadoba', s_vlastni: s.vosk === 'vlastni', s_vrstvy: s.vrstvy.typ === 'ano',
      zas: m.zasoba.typ === 'ano' && !zad, zasNa: m.zasoba.typ === 'ano' && !zad && m.louh !== 'k', zasK: m.zasoba.typ === 'ano' && !zad && m.louh !== 'na', lze_dily: m.louh !== 'k' && !zad, dily: m.faze.typ !== 'ne', dily_stopa: m.faze.typ === 'stopa', dily_zvlast: m.faze.typ === 'zvlast', ma_sklad: !zad && DU.maSklad() };
  }
  function pole(vse) {
    const po = podminky(), akt = vse ? null : document.activeElement;
    for (const e of $$('[data-kdyz]')) e.hidden = !po[e.dataset.kdyz];
    for (const e of $$('[data-p]')) { if (e === akt && e.type !== 'checkbox' && e.tagName !== 'SELECT') continue; const v = cesta(P, e.dataset.p); if (e.type === 'checkbox') e.checked = v; else { const t = String(typeof v === 'number' ? +v.toFixed(4) : v); if (e.value !== t) e.value = t; } }
    for (const g of $$('[data-seg]')) for (const b of $$('button', g)) b.setAttribute('aria-pressed', String(cesta(P, g.dataset.seg) === b.dataset.h));
    $('jednotka').value = P.jednotka;
  }
  const SKUPINY = [['t', 'Tuhé tuky a másla'], ['k', 'Kapalné oleje'], ['v', 'Vosky a stearin']];
  const moznosti = (id) => SKUPINY.map(([sk, n]) => `<optgroup label="${n}">${D.TUKY.filter((t) => t.sk === sk).map((t) => `<option value="${t.id}"${t.id === id ? ' selected' : ''}>${t.n}</option>`).join('')}</optgroup>`).join('') + `<optgroup label="Vlastní"><option value="vl"${id === 'vl' ? ' selected' : ''}>Jiný tuk s vlastním číslem</option></optgroup>`;
  let podpisTuku = '', podpisPrisad = '';
  function tuky(vse) {
    const j = J.JEDNOTKY[P.jednotka], c = VM.celkem, des = P.jednotka === 'g' ? 2 : 4, akt = vse ? null : document.activeElement, T = P.m.tuky;
    const po = T.map((t, i) => t.id + (otevreneTuky.has(i) ? '+' : '')).join() + P.jednotka;
    if (po !== podpisTuku) {
      podpisTuku = po;
      $('tuky').innerHTML = (T.length ? `<div class="tuk zahl"><span>Tuk</span><span>Množství (${P.jednotka})</span><span>Podíl (%)</span><span></span><span></span></div>` : '<p class="pozn" style="padding:8px 0">Recept je prázdný. Přidejte první tuk.</p>') + T.map((t, i) => `<div class="tuk" data-i="${i}">
        <select data-tuk="id" aria-label="Druh tuku">${moznosti(t.id)}</select>
        <input class="g" type="number" data-tuk="g" min="0" step="any" inputmode="decimal" aria-label="Množství"><input type="number" data-tuk="pct" min="0" max="99.9" step="any" inputmode="decimal" aria-label="Podíl v procentech">
        <button class="ikona" data-tukakce="sap" aria-expanded="${otevreneTuky.has(i)}" title="Číslo zmýdelnění" aria-label="Číslo zmýdelnění">⚙</button><button class="ikona" data-tukakce="smaz" title="Odebrat tuk" aria-label="Odebrat tuk">✕</button>
        ${t.id === 'vl' ? '<div class="sap"><label class="p"><span>Název tuku</span><input type="text" data-tuk="n" maxlength="50"></label><label class="p"><span>Číslo zmýdelnění od (mg KOH/g)</span><input type="number" data-tuk="lo" min="0" step="any"></label><label class="p"><span>do (mg KOH/g)</span><input type="number" data-tuk="hi" min="0" step="any"></label></div>' : otevreneTuky.has(i) ? '<div class="sap"><label class="p"><span>Hodnota z listu dodavatele (mg KOH/g)</span><input type="number" data-tuk="vl" min="0" step="any" placeholder="nevyplněno"></label><span class="pozn" data-tuktext style="margin:0"></span></div>' : ''}
        <small></small></div>`).join('');
    }
    for (const r of $$('.tuk[data-i]', $('tuky'))) {
      const t = T[+r.dataset.i], u = J.udajeTuku(t), h = { g: cislice(t.g / j, des), pct: c > 0 ? cislice(t.g / c * 100, 1) : '0', n: t.n, lo: t.lo || '', hi: t.hi || '', vl: t.vl == null ? '' : t.vl, id: t.id };
      for (const e of $$('[data-tuk]', r)) if (e !== akt && e.value !== String(h[e.dataset.tuk])) e.value = h[e.dataset.tuk];
      const tx = r.querySelector('[data-tuktext]'); if (tx) { const z = D.TUKY.find((q) => q.id === t.id); const s = `Zveřejněný rozsah ${z.lo}–${z.hi}, běžné kalkulačky počítají ${F(z.s)}. Zdroj ${z.z}. Uvádí-li list rozmezí, zadejte nižší číslo.`; if (tx.textContent !== s) tx.textContent = s; }
      const m = r.querySelector('small'), s = u.p || ''; if (m.textContent !== s) { m.textContent = s; } m.hidden = !s;
    }
    if ($('celkem') !== akt) $('celkem').value = cislice(c / j, des);
    $('celkemPct').textContent = c > 0 ? '100 %' : '0 %';
    const pp = P.m.prisady.length + ''; if (pp !== podpisPrisad) { podpisPrisad = pp; $('prisady').innerHTML = P.m.prisady.map((x, i) => `<div class="tuk" data-pr="${i}" style="grid-template-columns:minmax(0,1fr) 92px 34px"><input type="text" data-prisada="n" maxlength="50" placeholder="Název přísady" aria-label="Název přísady"><input type="number" data-prisada="g" min="0" max="50000" step="any" aria-label="Gramy" title="Gramy"><button class="ikona" data-tukakce="prSmaz" title="Odebrat přísadu" aria-label="Odebrat přísadu">✕</button></div>`).join(''); }
    for (const r of $$('[data-pr]')) for (const e of $$('[data-prisada]', r)) { const v = String(P.m.prisady[+r.dataset.pr][e.dataset.prisada]); if (e !== akt && e.value !== v) e.value = v; }
  }

  /* ---------- díly mýdla a vrstvy svíčky ---------- */
  const podpisCasti = { m: '', s: '' }, casti = (d) => (d === 'm' ? P.m.faze : P.s.vrstvy).casti;
  function castiHtml(d, vse) {
    const O = $(d === 'm' ? 'dily' : 'vrstvy'), C = casti(d), m = d === 'm', maVuni = m ? P.m.vune.typ !== 'zadna' : true, po = `${C.length}${maVuni}`, akt = vse ? null : document.activeElement;
    const f = (k, n, typ, x) => `<label class="p"><span>${n}</span><input type="${typ}" data-cp="${k}" ${x}></label>`;
    if (po !== podpisCasti[d]) {
      podpisCasti[d] = po;
      O.innerHTML = C.map((_, i) => `<div class="dilek" data-cast="${d}-${i}"><input type="color" data-cp="barva" aria-label="Barva na nákresu" title="Barva na nákresu"><div><div class="pole">${f('n', m ? `Díl ${i + 1}` : `Vrstva ${i + 1}`, 'text', 'maxlength="40"')}${f('dil', 'Poměrná velikost', 'number', 'min="0.1" max="100" step="any"')}</div><div class="pole" style="margin-top:8px">${m ? f('pigN', 'Barvivo', 'text', 'maxlength="50"') + f('pig', 'Barviva (g)', 'number', 'min="0" max="5000" step="any"') : f('barvivo', 'Barvivo (% z vosku)', 'number', 'min="0" max="5" step="any"')}${maVuni ? f('vune', m ? 'Vůně (% z tuků)' : 'Vůně (% z vosku)', 'number', 'min="0" max="30" step="any"') : ''}</div></div><button class="ikona" data-castsmaz ${C.length > 2 ? '' : 'disabled'} title="Odebrat" aria-label="Odebrat">✕</button></div>`).join('');
    }
    for (const r of $$('[data-cast]', O)) { const c = C[+r.dataset.cast.slice(2)]; for (const e of $$('[data-cp]', r)) { const k = e.dataset.cp, v = c[k] == null ? '' : String(c[k]); if (k === 'vune') e.placeholder = F(m ? P.m.vune.proc : P.s.vune.proc); if (e !== akt && e.value !== v) e.value = v; } }
    $(m ? 'sDily' : 'sVrstvy').textContent = (m ? P.m.faze : P.s.vrstvy).typ === 'ne' ? 'jedna barva' : m ? `dílů: ${C.length}` : `vrstev: ${C.length}`;
  }

  /* ================================================== výsledky ================================================== */
  const nalezyHtml = (N) => N.map((n) => `<div class="nalez" data-u="${n.u}"><span aria-hidden="true">${ZN[n.u]}</span><div>${n.d ? `<em class="dil">Díl ${n.d}</em>` : ''}<b>${esc(n.t)}</b>${n.p ? `<small>${esc(n.p)}</small>` : ''}</div></div>`).join('');
  function verdikt(v, druh) {
    const ch = v.nalezy.filter((n) => n.u === 'chyba').length, po = v.nalezy.filter((n) => n.u === 'pozor').length;
    let [t, zn, a, b] = v.stop ? ['stop', '⛔', druh === 'mydlo' ? 'STOP: podle tohoto receptu nevyrábějte' : 'STOP: takhle svíčku nedělejte', 'Tisk, postup, etiketa i zápis jsou zamčené, dokud neopravíte červená místa v kontrole.'] : po ? ['pozor', '⚠️', 'Recept projde, ale má upozornění', 'Přečtěte si je v kontrole, než začnete vážit.'] : ['ok', '✅', druh === 'mydlo' ? 'Recept je v pořádku' : 'Zadání je v pořádku', druh === 'mydlo' ? 'Všechny kontroly prošly i pro nejhorší případ.' : 'Knot a teploty ověřte zkušební svíčkou.'];
    if (druh === 'roztok') { a = v.stop ? 'STOP: takový roztok nemíchejte' : po ? 'Roztok jde namíchat, ale má upozornění' : 'Roztok jde namíchat'; b = v.stop ? 'Navážka, postup i štítek jsou zamčené, dokud neopravíte červená místa.' : po ? 'Přečtěte si je, než začnete vážit.' : 'Síla, váha i nádoba vyhovují.'; }
    return `<div class="verdikt ${t}" role="status" data-stop="${v.stop}" data-chyb="${ch}"><span class="zn" aria-hidden="true">${zn}</span><b>${a}</b><span>${b}</span></div>`;
  }
  const vahaTxt = (g) => F(g, P.m.vaha < 0.1 ? 2 : P.m.vaha < 1 ? 1 : 0) + ' g';
  /** Hmotnost položky navážky: barviva se váží na desetiny gramu, i když má hlavní váha hrubší dílek. */
  const polTxt = (x) => (P.druh === 'svicka' ? F(x.g, x.k === 'prisada' ? 2 : x.g < 10 ? 1 : 0) + ' g' : x.k === 'barva' ? F(x.g, 2) + ' g' : vahaTxt(x.g));
  const dilJmeno = (x) => { const c = x.d && ((P.druh === 'svicka' ? VS.vrstvy : VM.casti) || [])[x.d - 1]; return (c && c.n) || ''; };
  const dilTxt = (x) => (x.d ? `<em class="dil">${P.druh === 'svicka' ? `Vrstva ${x.d}` : `Díl ${x.d}`}</em>` : '');
  const vzorek = (b) => `<i class="vzorek" style="background:${b}"></i>`;
  const tlPostup = '<div class="akce"><button class="btn hlavni" data-prikaz="doPostupu">✅ Začít vyrábět</button><button class="btn" data-prikaz="zapsat">📓 Zapsat várku</button><button class="btn" data-prikaz="tisk">🖨️ Tisk</button></div>';
  function mydlo() {
    const v = VM, R = P.m;
    $('mVerdikt').innerHTML = verdikt(v, 'mydlo');
    const r = [], zam = v.stop ? '🔒' : null, radek = (x) => [x.k === 'louh' ? 'louh' : '', x.k === 'voda' ? 'Voda <small>pokojové teploty, nejlépe destilovaná</small>' : `${esc(x.n)}${x.c ? ` <small>${F(x.c)} %</small>` : ''}`, polTxtM(x)];
    const polTxtM = (x) => (x.k === 'barva' ? F(x.g, 2) + ' g' : vahaTxt(x.g));
    if (v.stop) {
      for (const t of v.tuky) r.push(['', esc(t.u.n), vahaTxt(t.g)]); r.push(['soucetR', 'Tuky celkem', vahaTxt(v.celkem)], ['', 'Voda', zam]);
      if (R.louh !== 'k') r.push(['louh', v.roztok ? 'Zásobní roztok NaOH' : 'Hydroxid sodný (NaOH)', zam]); if (R.louh !== 'na') r.push(['louh', v.roztok ? 'Zásobní roztok KOH' : 'Hydroxid draselný (KOH)', zam]);
    } else {
      const nav = PO.navazka(v), nadpis = (c) => r.push(['dilNadpis', `${vzorek(c.barva)}<span>Díl ${c.i + 1}</span>${c.n ? ` <span data-i18n="ne">${esc(c.n)}</span>` : ''}`, v.zvlast ? '' : vahaTxt(c.smesG)]);
      if (v.zvlast) for (const c of v.casti) { nadpis(c); r.push(...nav.filter((x) => x.d === c.i + 1).map(radek)); }
      else { const t = nav.filter((x) => x.k === 'tuk'); r.push(...t.map(radek), ['soucetR', 'Tuky celkem', vahaTxt(v.celkem)], ...nav.filter((x) => x.k !== 'tuk' && !x.d).map(radek)); if (v.casti) for (const c of v.casti) { nadpis(c); r.push(...nav.filter((x) => x.d === c.i + 1).map(radek)); } }
    }
    $('mVazeni').innerHTML = `<h2>⚖️ Navážka</h2><table class="vazeni"><tbody>${r.map((q) => `<tr class="${q[0]}"><td>${q[1]}</td><td>${q[2]}</td></tr>`).join('')}</tbody></table>${v.stop ? '<p class="pozn">Množství louhu a vody se ukáže, až bude recept bezpečný.</p>' : `<div class="udaje"><div><b>${F(v.konc)} %</b><span>louhu v roztoku</span></div><div><b>1 : ${F(v.pomer, 2)}</b><span>louh ku vodě</span></div><div><b>${F(v.testoG, 0)} g</b><span>celá várka</span></div>${R.louh === 'k' ? `<div><b>${F(v.redenG, 0)} g</b><span>vody na zředění pasty</span></div>` : ''}</div>${v.roztok ? `<p class="pozn">${v.roztok.navic > 0 ? `Zásobní roztok už obsahuje ${F(v.voda - v.roztok.navic, 0)} g vody, dolévá se jen zbytek.` : 'Všechna voda je už v zásobním roztoku, žádnou nepřidávejte.'}</p>` : ''}${tlPostup}`}${DU.cenaHtml('mydlo', v, v.kusu)}`;
    $('mSf').innerHTML = K.pretucneni(v); $('mNalezy').innerHTML = nalezyHtml(v.nalezy);
    $('mForma').innerHTML = R.louh === 'k' ? '' : K.forma(v); $('mRez').innerHTML = v.casti && !v.stop ? K.rezDily(v) : ''; $('mRez').hidden = !(v.casti && !v.stop);
    $('mFormaU').innerHTML = `<div><b>${F(v.testoMl, 0)} ml</b><span>objem směsi</span></div><div><b>${F(v.forma.celkem, 0)} ml</b><span>objem formy</span></div><div><b>${F(v.zaplneni, 0)} %</b><span>zaplnění formy</span></div><div><b>${v.kusu} ks</b><span>${v.kraji ? 'po nakrájení' : 'z formy'}</span></div><div><b>${F(v.kusG, 0)} g</b><span>čerstvý kus, uschne až na ${F(v.kusSuchyG, 0)} g</span></div>`;
    const vl = v.vlastnosti;
    $('mVlastnosti').innerHTML = !vl ? '<p class="pozn">U vlastních tuků složení neznáme, proto vlastnosti neodhadujeme.</p>' : J.VLASTNOSTI.map(([k, n, a, b]) => { const mx = k === 'ins' ? 260 : k === 'jod' ? 140 : 100, x = vl[k]; return `<div class="vl"><span>${n}</span><span class="dr" title="Obvyklé rozmezí ${a}–${b}"><i class="zona" style="left:${a / mx * 100}%;width:${(b - a) / mx * 100}%"></i><i class="bod" style="left:${Math.max(1, Math.min(99, x / mx * 100))}%"></i></span><b>${F(x, 0)}</b></div>`; }).join('') + `<p class="pozn">Zelený pás je obvyklé rozmezí podle SoapCalc. Je to jen odhad ze složení tuků, hotové mýdlo se může lišit.${vl.pokryti < 0.999 ? '</p><p class="pozn">Tuky bez známého složení nejsou započítané.' : ''}</p>`;
    $('sNadobi').textContent = `${F(R.dzban.ml, 0)} ml · ${F(R.hrnec.ml / 1000)} l`; $('sVune').textContent = v.vune > 0 ? `${F(R.vune.proc)} %` : 'bez vůně';
    for (const e of $$('details[data-karta]')) if (v.nalezy.some((n) => n.u === 'chyba' && ({ nadobi: ['nadoba', 'mat', 'vaha'], vune: ['vune', 'kys'], dily: ['faze'] }[e.dataset.karta] || []).includes(n.k))) e.open = true;
  }
  function svicka() {
    const v = VS, S = P.s, G = (x) => F(x, x < 10 ? 1 : 0) + ' g', r = [[v.W.n, G(v.vosk)]];
    $('sVerdikt').innerHTML = verdikt(v, 'svicka');
    if (v.stearin > 0) r.push(['Stearin', G(v.stearin)]); if (v.vune > 0) r.push([esc(S.vune.nazev || 'Vůně'), v.stop ? '🔒' : G(v.vune)]); if (v.barvivo > 0) r.push(['Barvivo do svíček', F(v.barvivo, 2) + ' g']);
    $('sVazeni').innerHTML = `<h2>⚖️ Navážka</h2><table class="vazeni"><tbody>${r.map((q) => `<tr><td>${q[0]}</td><td>${q[1]}</td></tr>`).join('')}<tr class="soucetR"><td>Celkem i s rezervou</td><td>${G(v.celkem)}</td></tr>${v.stop || !v.vrstvy ? '' : v.vrstvy.map((c) => `<tr class="dilNadpis"><td>${vzorek(c.barva)}<span>Vrstva ${c.i + 1}</span>${c.n ? ` <span data-i18n="ne">${esc(c.n)}</span>` : ''}</td><td>${G(c.g)}</td></tr><tr><td>${v.W.n}</td><td>${G(c.vosk)}</td></tr>${c.stearin > 0 ? `<tr><td>Stearin</td><td>${G(c.stearin)}</td></tr>` : ''}${c.vune > 0 ? `<tr><td>${esc(S.vune.nazev || 'Vůně')}</td><td>${G(c.vune)}</td></tr>` : ''}${c.barvivo > 0 ? `<tr><td>Barvivo do svíček</td><td>${F(c.barvivo, 2)} g</td></tr>` : ''}`).reverse().join('')}</tbody></table><div class="udaje"><div><b>${G(v.hmotKus)}</b><span>jeden kus</span></div><div><b>${F(v.objemKus, 0)} ml</b><span>objem kusu</span></div><div><b>${F(v.tekuteMl, 0)} ml</b><span>roztaveného vosku</span></div></div>${v.stop ? '<p class="pozn">Postup, tisk a zápis se odemknou, až bude zadání bezpečné.</p>' : tlPostup}${DU.cenaHtml('svicka', v, S.ks)}`;
    $('sKresba').innerHTML = K.svicka(v);
    const zd = D.ZDROJE.find((z) => z.id === v.knotTab.zdroj);
    $('sKnoty').innerHTML = `${DU.knotTip(v)}<p class="pozn">${v.knot ? `<b style="color:var(--text)">${v.knot}</b> <span>(průměr ${F(v.sirka)} mm)</span>. ` : ''}<span>Orientační tabulka: ${v.knotTab.popis} (${esc(zd.t)}).</span></p><table class="vazeni" style="font-size:.84rem"><tbody>${v.knotTab.rady.map((q) => `<tr${v.knot === q[2] ? ' class="louh"' : ''}><td>${F(q[0])}–${F(q[1])} mm</td><td style="font-size:inherit;white-space:normal">${q[2]}</td></tr>`).join('')}</tbody></table><p class="pozn">Tavit nejvýš na ${S.tOhrev} °C, vůni přidat kolem ${v.W.tVune} °C, nalévat kolem ${v.W.tLiti} °C. Přednost má list výrobce vosku.</p>`;
    $('sNalezy').innerHTML = nalezyHtml(v.nalezy);
  }

  /* ================================================== postup ================================================== */
  const normPS = (o) => { o = o && typeof o === 'object' ? o : {}; const mapa = (x, f) => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([k, v]) => /^\d+(-\d+)?$/.test(k) && f(v)));
    return { klic: typeof o.klic === 'string' ? o.klic : '', brana: Array.isArray(o.brana) ? o.brana.map(Boolean) : [], zac: !!o.zac, hotovo: mapa(o.hotovo, (v) => v === true), vaz: mapa(o.vaz, (v) => v === true), cas: mapa(o.cas, (v) => typeof v === 'number' && v > 0) }; };
  let PS = normPS(cti('postup'));
  const postupDat = () => (P.druh === 'svicka' ? { kroky: PO.svickaKroky(VS), pred: PO.PRED_SVICKA, nazev: P.s.nazev } : { kroky: PO.mydloKroky(VM), pred: PO.PRED_MYDLO, nazev: P.m.nazev });
  const klicPostupu = (kr) => '2' + JSON.stringify([P.druh, kr.map((k) => [k.t, k.p, (k.vaz || []).map((x) => [x.n, x.g])])]);
  /** Rozdělaný postup z první verze stránky má jiné znění kroků; když sedí počet kroků i všechny gramy, je to týž recept. */
  const staryPostup = (a, b) => { if (!a || a[0] !== '[') return false; try { const t = (s) => { const [d, k] = JSON.parse(s); return JSON.stringify([d, k.map((q) => q[2].map((x) => x[1]))]); }; return t(a) === t(b.slice(1)); } catch (e) { return false; } };
  const casTxt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, q = (x) => String(x).padStart(2, '0'); return h ? `${h}:${q(m)}:${q(s % 60)}` : `${q(m)}:${q(s % 60)}`; };
  const minTxt = (m) => (m >= 1440 ? `${F(m / 60, 0)} h` : m >= 60 ? `${F(m / 60)} h` : `${m} min`);
  function postup() {
    const O = $('v_postup'), v = V(); if (pohled !== 'postup') return;
    if (v.stop) { O.innerHTML = `<div class="zamek" data-zamek="1"><h2>⛔ Postup je zamčený</h2><p>Tenhle recept není bezpečný, proto k němu postup nevydáme. Opravte tato místa:</p>${nalezyHtml(v.nalezy.filter((n) => n.u === 'chyba'))}<div class="akce"><button class="btn hlavni" data-prikaz="zpetNaRecept">← Zpět k receptu</button></div></div>`; return; }
    const { kroky, pred, nazev } = postupDat(), kl = klicPostupu(kroky);
    if (PS.klic !== kl && staryPostup(PS.klic, kl)) { PS.klic = kl; pis('postup', PS); }
    if (PS.klic !== kl) { const bylo = PS.zac && Object.keys(PS.hotovo).length; PS = { klic: kl, brana: pred.map(() => false), zac: false, hotovo: {}, vaz: {}, cas: {} }; pis('postup', PS); if (bylo) Dialog.info('Recept se změnil, postup začíná znovu.'); }
    if (!PS.zac) {
      O.innerHTML = `<div class="karta"><h2>✅ <span data-i18n="ne">${esc(nazev)}</span></h2><p class="pozn" style="margin:0 0 4px">Než začnete, potvrďte každý bod. Kroky se ukážou, až budou zaškrtnuté všechny.</p>${pred.map((t, i) => `<label class="chk" style="font-size:1rem"><input type="checkbox" data-brana="${i}"${PS.brana[i] ? ' checked' : ''}><span>${t}</span></label>`).join('')}<div class="akce"><button class="btn hlavni" data-prikaz="zacit" ${PS.brana.every(Boolean) ? '' : 'disabled'}>Začít</button><button class="btn" data-pohled="bezpecnost">🛟 První pomoc</button></div></div><p class="pozn">Podle receptu: ${kroky.length} kroků, ${P.druh === 'svicka' ? `${P.s.ks} ks` : `asi ${VM.kusu} ks`}.</p>`; return;
    }
    const n = kroky.filter((_, i) => PS.hotovo[i]).length, ted = kroky.findIndex((_, i) => !PS.hotovo[i]);
    O.innerHTML = `<div class="karta"><h2>✅ <span data-i18n="ne">${esc(nazev)}</span><span class="vp">${n} / ${kroky.length}</span></h2><div class="prubeh" style="margin:0"><i style="width:${n / kroky.length * 100}%"></i></div><div class="akce"><button class="btn" data-prikaz="znovuPostup">↺ Začít znovu</button><button class="btn" data-prikaz="tisk">🖨️ Tisk</button><button class="btn" data-pohled="bezpecnost">🛟 První pomoc</button></div></div>` + kroky.map((k, i) => `<div class="krok${k.u ? ' pozor' : ''}${PS.hotovo[i] ? ' hotov' : ''}${i === ted ? ' ted' : ''}" data-krok="${i}"><button class="c" data-hotovo="${i}" aria-pressed="${!!PS.hotovo[i]}" aria-label="Hotovo" title="Hotovo">${PS.hotovo[i] ? '✓' : i + 1}</button><h3>${k.t}</h3>${k.min ? `<div class="cas" data-cas="${i}"></div>` : '<span></span>'}${k.vaz && k.vaz.length ? `<div class="odv">${k.vaz.map((x, q) => `<label><input type="checkbox" data-vaz="${i}-${q}"${PS.vaz[i + '-' + q] ? ' checked' : ''}><span>${dilTxt(x)}${esc(x.n)}${x.c ? ` <small>${F(x.c)} %</small>` : ''}</span><b>${polTxt(x)}</b></label>`).join('')}</div>` : ''}<p>${esc(k.p)}</p></div>`).join('') + (ted < 0 ? '<div class="karta"><h2>🎉 Hotovo</h2><p class="pozn" style="margin:0">Zapište si várku, ať víte, kdy bude vyzrálá.</p><div class="akce"><button class="btn hlavni" data-prikaz="zapsat">📓 Zapsat várku</button></div></div>' : '');
    casovace();
  }
  function casovace() {
    if (pohled !== 'postup' || !PS.zac || V().stop) return; const { kroky } = postupDat();
    for (const e of $$('[data-cas]')) {
      const i = +e.dataset.cas, c = PS.cas[i], zb = c ? c - Date.now() : null, st = c == null ? 'klid' : zb > 0 ? 'bezi' : 'konec';
      if (e.dataset.st !== st) { e.dataset.st = st; e.className = 'cas ' + st; e.innerHTML = st === 'klid' ? `<button class="btn" data-casovac="${i}">⏰ ${minTxt(kroky[i].min)}</button>` : `<b data-i18n="ne"></b><button class="btn" data-casovac="${i}" title="Zrušit časovač" aria-label="Zrušit časovač">✕</button>`; }
      const b = e.querySelector('b'); if (b) b.textContent = st === 'konec' ? '⏰ 00:00' : casTxt(zb);
    }
  }
  let zvuk = null; const pripravZvuk = () => { try { zvuk = zvuk || new (window.AudioContext || window.webkitAudioContext)(); if (zvuk.state === 'suspended') zvuk.resume(); } catch (e) { zvuk = null; } };
  function pip() { if (!zvuk) return; try { for (let i = 0; i < 6; i++) { const o = zvuk.createOscillator(), g = zvuk.createGain(), t = zvuk.currentTime + i * 0.45; o.frequency.value = i % 2 ? 660 : 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.connect(g).connect(zvuk.destination); o.start(t); o.stop(t + 0.4); } } catch (e) { /* bez zvuku */ } }
  const ohlaseno = new Set();
  setInterval(() => { casovace(); if (!PS.zac) return; for (const [i, c] of Object.entries(PS.cas)) if (c && c <= Date.now() && !ohlaseno.has(i + '@' + c)) { ohlaseno.add(i + '@' + c); if (Date.now() - c < 6e4) { pip(); Dialog.info(`Časovač doběhl, krok ${+i + 1}.`); } } }, 500);

  /* ================================================== deník ================================================== */
  const ulozDenik = () => pis('denik', denik);
  const slozeniTxt = (inci) => {
    if (P.druh === 'svicka') return [[VS.W.n, VS.vosk], ['Stearin', VS.stearin], [P.s.vune.nazev || 'Vůně', VS.vune], ['Barvivo do svíček', VS.barvivo]].filter((x) => x[1] > 0).map((x) => tr(x[0]).toLocaleLowerCase()).join(', ');
    const v = VM, pr = [...v.tuky.map((t) => [inci ? t.u.inci || t.u.n : tr(t.u.n), t.g])]; const mj = Object.create(null);
    for (const [n, g] of pr) mj[n] = (mj[n] || 0) + g;
    const r = Object.entries(mj); r.push([inci ? 'Aqua' : tr('voda'), v.voda]); if (v.na > 0) r.push([inci ? 'Sodium Hydroxide' : tr('hydroxid sodný'), v.na]); if (v.k > 0) r.push([inci ? 'Potassium Hydroxide' : tr('hydroxid draselný'), v.k]); if (v.kys > 0) r.push([inci ? 'Citric Acid' : tr('kyselina citronová'), v.kys]); if (v.vune > 0) r.push([inci ? 'Parfum' : P.m.vune.nazev || tr('vůně'), v.vune]); for (const p of v.prisady) r.push([p.n || tr('přísada'), p.g]); const bv = Object.create(null); for (const c of v.casti || []) if (c.pig > 0) { const n = c.pigN || tr('barvivo'); bv[n] = (bv[n] || 0) + c.pig; } r.push(...Object.entries(bv));
    return r.sort((a, b) => b[1] - a[1]).map((x) => (inci ? x[0] : x[0].toLocaleLowerCase())).join(', ');
  };
  /** Navážka po řádcích; u svíčky součty za všechny vrstvy. */
  const navazkaRadky = () => (P.druh === 'svicka' ? [[VS.W.n, VS.vosk], ['Stearin', VS.stearin], [P.s.vune.nazev || 'Vůně', VS.vune], ['Barvivo do svíček', VS.barvivo, 2]].filter((x) => x[1] > 0).map(([n, g, m]) => `${tr(n)} ${F(g, m || (g < 10 ? 1 : 0))} g`) : PO.navazka(VM).map((x) => `${x.d ? tr(`Díl ${x.d}`) + (dilJmeno(x) ? ` ${dilJmeno(x)}` : '') + ': ' : ''}${tr(x.n)}${x.c && VM.roztok ? ` ${F(x.c)} %` : ''} ${polTxt(x)}`)), navazkaTxt = () => navazkaRadky().join(', ');
  const terminy = (d, datum) => (d === 'svicka' ? { vyndat: null, hotovo: J.pridejDny(datum, P.s.vune.proc > 0 ? 14 : 1) } : P.m.louh === 'k' ? { vyndat: null, hotovo: J.pridejDny(datum, 14) } : { vyndat: J.pridejDny(datum, VM.oliva >= 0.7 ? 3 : 1), hotovo: J.pridejDny(datum, VM.zraniTydnu * 7) });
  function denikHtml() {
    if (pohled !== 'denik') return; const d = dnes(), s = [...denik].sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0));
    $('v_denik').innerHTML = `<div class="karta"><h2>📓 Deník várek<span class="vp">${denik.length ? `Záznamů: ${denik.length}` : ''}</span></h2><div class="akce" style="margin-top:0"><button class="btn hlavni" data-prikaz="zapsat">+ Zapsat várku z receptu</button><button class="btn" data-prikaz="icsVse" ${s.some((v) => v.hotovo >= d) ? '' : 'disabled'}>📅 Termíny do kalendáře</button><button class="btn" data-prikaz="denikCsv" ${denik.length ? '' : 'disabled'}>📊 CSV</button><button class="btn" data-prikaz="zalohaVse" ${denik.length ? '' : 'disabled'}>⬇ Záloha</button><button class="btn" data-prikaz="otevrit">📂 Načíst zálohu</button></div></div>` + (s.length ? `<div class="varky">${s.map((v) => {
      const cel = Math.max(1, J.rozdilDni(v.datum, v.hotovo)), ub = J.rozdilDni(v.datum, d), zb = J.rozdilDni(d, v.hotovo), hot = zb <= 0, w = v.vahy, uby = w.length > 1 ? (1 - w[w.length - 1].g / w[0].g) * 100 : null;
      return `<article class="varka${hot ? ' hotova' : ''}" data-id="${esc(v.id)}"><h3>${v.druh === 'svicka' ? '🕯️' : '🧼'} <span data-i18n="ne">${esc(v.nazev)}</span></h3><div class="meta"><span data-i18n="ne">${esc(v.sarze)}</span> · ${den(v.datum)} · ${v.ks} ks${v.hodnoceni ? ` · <span data-i18n="ne">${'★'.repeat(v.hodnoceni)}${'☆'.repeat(5 - v.hodnoceni)}</span>` : ''}</div><div class="prubeh"><i style="width:${Math.max(0, Math.min(100, ub / cel * 100))}%"></i></div><b>${hot ? `Hotovo od ${den(v.hotovo)}` : v.vyndat && v.vyndat > d ? `Vyndat z formy ${den(v.vyndat)}` : zb === 1 ? 'Hotovo zítra' : `Hotovo ${den(v.hotovo)}, zbývá ${zb} ${zb < 5 ? 'dny' : 'dní'}`}</b>${w.length ? `<div class="meta"><span>Naposledy ${F(w[w.length - 1].g, 0)} g (${den(w[w.length - 1].d)})</span>${uby != null ? ` · <span>Úbytek ${F(uby)} %</span>` : ''}</div>` : ''}${DU.varkaCena(v)}${nebezpecna(v) ? '<div class="malo" data-nebezpecna="1">⛔ Uložený recept neprošel kontrolou. Mýdlo nebo svíčku nepoužívejte, dokud ho neověříte.</div>' : ''}<div class="sl" data-i18n="ne">${esc(v.slozeni)}</div>${v.pozn ? `<div class="sl" data-i18n="ne">📝 ${esc(v.pozn)}</div>` : ''}<div class="akce"><button class="btn" data-var="uprav">✏️ Upravit</button>${v.druh === 'mydlo' ? '<button class="btn" data-var="vaz">⚖️ Zvážit</button>' : v.recept ? '<button class="btn" data-var="zkouska">🔥 Zkouška hoření</button>' : ''}${DU.varkaHtml(v)}<button class="btn" data-var="etiketa">🏷️ Etiketa</button><button class="btn" data-var="ics" title="Uložit termíny do kalendáře" aria-label="Uložit termíny do kalendáře">📅</button>${v.recept ? '<button class="btn" data-var="recept" title="Otevřít recept várky" aria-label="Otevřít recept várky">↩</button>' : ''}<button class="btn" data-var="smaz" title="Smazat záznam" aria-label="Smazat záznam">🗑</button></div></article>`; }).join('')}</div>` : '<div class="prazdno">Zatím tu nic není. Až mýdlo nalijete do formy, zapište várku a deník vám pohlídá zrání.</div>');
  }
  /** Recept várky mohl přijít ze souboru; co neprojde kontrolou, nedostane etiketu ani výdej ze skladu. */
  const vypocetVarky = (v) => (!v || !v.recept ? null : v.druh === 'svicka' ? J.svicka(v.recept) : J.mydlo(v.recept)), nebezpecna = (v) => { const q = vypocetVarky(v); return !!q && q.stop; };
  let varka = null, rucneTerm = false, rucneSarze = false, bezVah = false;
  function otevriVarku(v, nova) {
    varka = Object.assign(J.kopie(v), { nova }); rucneTerm = rucneSarze = !nova; bezVah = false; $('dvNadpis').textContent = nova ? '📓 Nová várka' : '📓 Upravit várku';
    const f = (k, n, typ, x) => `<label class="p"><span>${n}</span><input type="${typ}" data-dv="${k}" ${x || ''}></label>`;
    $('dvTelo').innerHTML = `<div class="pole">${f('nazev', 'Název', 'text', 'maxlength="60"')}${f('sarze', 'Šarže', 'text', 'maxlength="20"')}${f('datum', 'Vyrobeno', 'date')}${f('ks', 'Počet kusů', 'number', 'min="1" max="5000" step="1"')}${v.druh === 'mydlo' ? f('vyndat', 'Vyndat z formy', 'date') : ''}${f('hotovo', 'Hotovo', 'date')}<label class="p"><span>Hodnocení</span><select data-dv="hodnoceni"><option value="0">zatím ne</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${'★'.repeat(n)}</option>`).join('')}</select></label></div><label class="p" style="margin-top:9px"><span>Navážka</span><textarea data-dv="slozeni" rows="4" maxlength="1500"></textarea></label><label class="p" style="margin-top:9px"><span>Poznámky</span><textarea data-dv="pozn" rows="4" maxlength="3000" placeholder="${esc(tr('teploty, jak rychle houstlo, co příště jinak'))}"></textarea></label>${v.vahy.length ? `<p class="pozn">Vážení <span data-i18n="ne">${v.vahy.map((q) => `${den(q.d)} ${F(q.g, 0)} g`).join(' · ')}</span> <button class="btn" type="button" data-prikaz="smazVahy">Smazat vážení</button></p>` : ''}${nova && DU.maSklad() ? '<label class="chk"><input type="checkbox" id="dvOdecti" checked><span>Odečíst suroviny ze skladu</span></label>' : ''}`;
    for (const e of $$('[data-dv]')) e.value = varka[e.dataset.dv] == null ? '' : varka[e.dataset.dv];
    $('dVarka').showModal();
  }
  $('dvTelo').addEventListener('input', (e) => { const k = e.target.dataset.dv; if (!k) return; if (k === 'vyndat' || k === 'hotovo') rucneTerm = true; if (k === 'sarze') rucneSarze = true; if (k === 'datum' && !rucneSarze && J.jeDatum(e.target.value)) $('dvTelo').querySelector('[data-dv=sarze]').value = J.sarze(e.target.value, denik); if (k === 'datum' && !rucneTerm && J.jeDatum(e.target.value)) { const t = terminy(varka.druh, e.target.value); for (const q of ['vyndat', 'hotovo']) { const el = $('dvTelo').querySelector(`[data-dv=${q}]`); if (el) el.value = t[q] || ''; } } });
  $('dvUloz').addEventListener('click', () => {
    const o = Object.assign({}, varka); for (const e of $$('[data-dv]')) o[e.dataset.dv] = e.value;
    if (!J.jeDatum(o.datum)) { Dialog.chyba('Zadejte datum výroby.'); return; } if (!J.jeDatum(o.hotovo)) { Dialog.chyba('Zadejte datum, od kdy bude hotovo.'); return; } if (o.hotovo < o.datum || (o.vyndat && o.vyndat < o.datum)) { Dialog.chyba('Datum hotovo ani vyndání z formy nemůže být před výrobou.'); return; }
    const i = denik.findIndex((q) => q.id === o.id); if (i >= 0 && !bezVah) { o.vahy = denik[i].vahy; o.vahyKs = denik[i].vahyKs; }
    const z = J.normZapis(o); if (i >= 0) denik[i] = z; else denik.push(z);
    if (ulozDenik()) { const od = $('dvOdecti') && $('dvOdecti').checked && DU.odectiVarku(z); $('dVarka').close(); prepni('denik'); Dialog.info(od ? 'Várka je v deníku a suroviny odečtené ze skladu.' : 'Várka je v deníku.'); }
  });
  const udalosti = (v) => { const d = dnes(), r = []; if (v.vyndat && v.vyndat >= d) r.push({ uid: v.id + '-v', datum: v.vyndat, nazev: `${tr('Vyndat mýdlo z formy')}: ${v.nazev}`, popis: tr('Čerstvé mýdlo ještě leptá, vezměte si rukavice.') }); r.push({ uid: v.id + '-h', datum: v.hotovo, nazev: `${v.druh === 'svicka' ? tr('Svíčka je hotová') : tr('Mýdlo je vyzrálé')}: ${v.nazev}`, popis: v.druh === 'svicka' ? tr('Nejdřív jednu vyzkoušejte pod dohledem.') : tr('Před prvním použitím ho zkontrolujte.') }); return r; };
  const razitko = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

  /* ================================================== etiketa ================================================== */
  function etiketaZReceptu(vse) {
    const e = P.e, s = P.druh === 'svicka', d = dnes(), n = { druh: P.druh, zdroj: 'recept', varka: '', zablok: false, nazev: s ? P.s.nazev : P.m.nazev, pod: s ? tr('ručně litá svíčka') : tr('ručně vyrobené mýdlo'), g: Math.round(s ? VS.hmotKus : VM.kusSuchyG), sarze: J.sarze(e.datum && !vse ? e.datum : d, denik), datum: d, hotovo: terminy(P.druh, d).hotovo, slozeni: slozeniTxt(e.inci === 'inci'), pozn: s ? tr('Nenechávejte hořet bez dozoru. Knot před zapálením zkraťte na 6 mm. Přestaňte svítit, když zbývá 1,5 cm vosku.') : tr('Jen pro vlastní potřebu. Při zasažení očí vypláchněte vodou.') };
    if (vse) e.rucne = {}; for (const k in n) if (!e.rucne[k]) e[k] = n[k];
  }
  function etiketaZVarky(v) { const e = P.e; e.rucne = {}; Object.assign(e, { druh: v.druh, zdroj: 'denik', varka: v.id, zablok: nebezpecna(v), nazev: v.nazev, pod: v.druh === 'svicka' ? tr('ručně litá svíčka') : tr('ručně vyrobené mýdlo'), g: 0, sarze: v.sarze, datum: v.datum, hotovo: v.hotovo, pozn: v.druh === 'svicka' ? tr('Nenechávejte hořet bez dozoru. Knot před zapálením zkraťte na 6 mm. Přestaňte svítit, když zbývá 1,5 cm vosku.') : tr('Jen pro vlastní potřebu. Při zasažení očí vypláchněte vodou.') });
    if (v.recept) { const z = [P.m, P.s, P.druh, VM, VS]; P.druh = v.druh; if (v.druh === 'svicka') { P.s = v.recept; VS = J.svicka(P.s); e.g = Math.round(VS.hmotKus); } else { P.m = v.recept; VM = J.mydlo(P.m); e.g = Math.round(VM.kusSuchyG); } e.slozeni = slozeniTxt(e.inci === 'inci'); [P.m, P.s, P.druh, VM, VS] = z; } else e.slozeni = v.slozeni; if (v.vahy.length) e.g = Math.round(v.vahy[v.vahy.length - 1].g / (v.vahyKs || v.ks)); }
  const etVarka = () => denik.find((v) => (P.e.varka ? v.id === P.e.varka : v.sarze === P.e.sarze)), etStop = () => { if (P.e.zdroj === 'recept') return V().stop; const v = etVarka(); return v && v.recept ? nebezpecna(v) : P.e.zablok; };
  function etiketa(vse) {
    if (pohled !== 'etiketa') return; const e = P.e, akt = vse ? null : document.activeElement;
    for (const x of $$('[data-e]')) if (x !== akt || x.tagName === 'SELECT') { const t = String(e[x.dataset.e]); if (x.value !== t) x.value = t; }
    $('eVyskaP').hidden = e.tvar === 'kruh'; $('eInciP').hidden = e.druh === 'svicka'; $('eSirkaP').textContent = e.tvar === 'kruh' ? 'Průměr (mm)' : 'Šířka (mm)';
    for (const b of $$('#v_etiketa [data-prikaz=etSvg],#v_etiketa [data-prikaz=etPng],#v_etiketa [data-prikaz=tisk]')) b.disabled = etStop();
    if (etStop()) { $('eNahled').innerHTML = ''; $('ePozn').textContent = 'Recept neprošel kontrolou, etiketa k němu nejde vytisknout.'; $('eNahled').hidden = true; } else {
      const s = K.stitek(e); $('eNahled').hidden = false; $('eNahled').innerHTML = s.svg; const q = $('eNahled').firstElementChild, w = Math.min(520, e.w * 6); q.setAttribute('width', w); q.removeAttribute('height');
      $('ePozn').textContent = s.vejde ? (e.zdroj === 'denik' ? 'Údaje jsou z deníku várek.' : 'Údaje se berou z otevřeného receptu, co přepíšete, zůstane vaše.') : 'Text se na štítek nevejde. Zvětšete ho, nebo zkraťte složení či upozornění.'; $('ePozn').style.color = s.vejde ? '' : 'var(--danger)'; }
    $('ePravo').innerHTML = e.druh === 'svicka' ? '<h2>⚖️ Než svíčku prodáte</h2><p class="pozn">Štítek nese jen základní požární zásady. Na vonné svíčky se při prodeji může vztahovat i označování nebezpečných směsí podle nařízení CLP. Ověřte si to u dodavatele vůně.</p><p class="pozn">Pro každou prodávanou svíčku platí nařízení (EU) 2023/988 o obecné bezpečnosti výrobků, použije se od 13. 12. 2024. Výrobce podle článku 9 provede analýzu rizik, technickou dokumentaci uchová 10 let a na výrobek uvede označení šarže, své jméno a poštovní i elektronickou adresu. Přiloží i bezpečnostní pokyny v češtině.</p>' : prodejHtml('h2');
  }
  const prodejHtml = (h) => `<${h}>⚖️ Než mýdlo prodáte</${h}><p class="pozn">Mýdlo na mytí těla je kosmetický přípravek podle nařízení (ES) č. 1223/2009. Platí to i pro prodej na trhu nebo přes internet. Než ho uvedete na trh, potřebujete:</p><ul class="pozn" style="margin:6px 0 0;padding-left:20px"><li>odpovědnou osobu v EU,</li><li>zprávu o bezpečnosti od kvalifikovaného hodnotitele (čl. 10),</li><li>informační dokumentaci, uchovává se 10 let (čl. 11),</li><li>výrobu podle správné výrobní praxe,</li><li>oznámení přípravku na portálu CPNP (čl. 13),</li><li>úplné označení včetně složení INCI (čl. 19).</li></ul><p class="pozn">Pro vonné alergeny platí rozšířený seznam z nařízení (EU) 2023/1545, u oplachovaných výrobků od 0,01 %. Nové přípravky ho musí splnit od 31. 7. 2026, starší zásoby se smí doprodat do 31. 7. 2028. Tahle etiketa zákonné označení nenahrazuje.</p>`;

  /* ================================================== bezpečnost ================================================== */
  function bezpecnost() {
    const z = (s) => (s ? `<sup class="z" data-i18n="ne">[${s}]</sup>` : ''), prav = (p) => `<div class="pravidla">${p.map((x) => `<div><span aria-hidden="true">${x.i}</span><span><b>${x.n}${z(x.z)}</b>${x.p}</span></div>`).join('')}</div>`;
    $('v_bezpecnost').innerHTML = `<h2 class="nadpis">🛟 První pomoc</h2><div class="telefony"><a href="tel:155"><b>155</b>záchranná služba</a><a href="tel:112"><b>112</b>tísňové volání</a><a href="tel:+420${PO.TIS.replace(/ /g, '')}"><b>${PO.TIS}</b>toxikologické středisko, nonstop</a><a href="tel:150"><b>150</b>hasiči</a></div><div class="sos">${PO.POMOC.map((x) => `<div class="karta"><h2>${x.i} ${x.n}${z(x.z)}</h2><ol>${x.k.map((k) => `<li>${k}</li>`).join('')}</ol></div>`).join('')}</div>
      <h2 class="nadpis">🧪 Práce s louhem</h2><div class="karta">${prav(PO.PRAVIDLA)}</div><h2 class="nadpis">🔥 Vosk a oheň</h2><div class="karta">${prav(PO.SVICKY)}</div><h2 class="nadpis">🌸 Vůně a silice</h2><div class="karta">${prav(PO.VUNE)}</div><div class="akce" style="margin:0 0 14px"><button class="btn" data-prikaz="tiskBezpecnost">🖨️ Vytisknout na zeď dílny</button></div>
      <div class="karta">${prodejHtml('h2')}</div>
      <details class="karta"><summary>📏 Jak se počítá louh</summary><p class="pozn">Na každý gram tuku je potřeba tolik miligramů KOH, kolik udává číslo zmýdelnění. Hydroxid sodný má menší molární hmotnost (39,997 proti 56,106 g/mol), proto ho stačí 0,7129krát tolik. Výsledek se dělí čistotou hydroxidu, snižuje o přetučnění a zaokrouhluje dolů na dílek váhy.</p><p class="pozn">Kontrola pak spočítá nejhorší případ: tuky s nejnižším číslem, hydroxid čistší než na etiketě a váhu, která se u každé položky splete o jeden dílek. Když by v něm zbyl volný louh, recept se zamkne.</p><div class="obal-t"><table class="zdr"><tbody><tr><td>Tuk</td><td><b>Rozsah (mg KOH/g)</b></td><td><b>SoapCalc</b></td><td><b>Zdroj</b></td></tr>${D.TUKY.map((t) => `<tr><td style="font-weight:400;color:inherit">${t.n}</td><td>${t.lo}–${t.hi}</td><td>${F(t.s)}</td><td data-i18n="ne">${t.z}</td></tr>`).join('')}</tbody></table></div></details>
      <details class="karta"><summary>📚 Zdroje a data</summary><p class="pozn">Všechny zdroje jsme četli 30. a 31. 12. 2026. Teploty, doby zrání, knoty a pH jsou orientační zkušenost z oboru, ověřte je na své várce.</p><div class="obal-t"><table class="zdr"><tbody>${D.ZDROJE.map((s) => `<tr><td data-i18n="ne">${s.id}</td><td><a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a><br>${s.k}</td><td>${s.d.replace(/^(\d+)\. (\d+)\. (\d{4})$/, (_, a, b, c) => den(`${c}-${b.padStart(2, '0')}-${a.padStart(2, '0')}`))}</td></tr>`).join('')}</tbody></table></div></details>`;
  }

  /* ================================================== tisk ================================================== */
  const pomoc = () => `<div class="ram"><b>Louh v oku nebo na kůži:</b> hned oplachujte proudem vody 10–30 minut, nic neneutralizujte. <b>Napití:</b> nevyvolávejte zvracení. Volejte 155 nebo toxikologické středisko ${PO.TIS}.</div>`;
  function tiskHtml(co) {
    const T = $('tisk'); T.dataset.zakaz = ''; T.className = co;
    if (co === 'vlastni') { T.innerHTML = tiskVl(); return true; }
    if (DU.POHLEDY.includes(co)) { const h = DU.tisk(co); if (h) { T.innerHTML = h; return true; } T.dataset.zakaz = '1'; T.innerHTML = '<div class="zakaz"><h1>STOP: zásobní roztok není bezpečný</h1><p>Kontrola ho zamkla, proto se nic k výrobě netiskne.</p></div>'; return false; }
    if (co === 'bezpecnost') { T.innerHTML = `<h1>Mýdla a svíčky: bezpečnost</h1><div class="ram" style="font-size:14pt"><b>155</b> záchranná služba · <b>112</b> tísňové volání · <b>${PO.TIS}</b> toxikologické středisko · <b>150</b> hasiči</div><h2>První pomoc</h2><div class="dv">${PO.POMOC.map((x) => `<div style="break-inside:avoid"><b>${x.n}</b><ol>${x.k.map((k) => `<li>${k}</li>`).join('')}</ol></div>`).join('')}</div><h2>Práce s louhem</h2><ol>${PO.PRAVIDLA.map((x) => `<li><b>${x.n}</b>. <span>${x.p}</span></li>`).join('')}</ol><h2>Vosk a oheň</h2><ol>${PO.SVICKY.map((x) => `<li><b>${x.n}</b>. <span>${x.p}</span></li>`).join('')}</ol>`; return true; }
    if (co === 'denik') { T.innerHTML = `<h1>Deník várek</h1><table><tr><th>Šarže</th><th>Název</th><th>Vyrobeno</th><th>Hotovo</th><th>Kusů</th><th>Navážka a poznámky</th></tr>${[...denik].sort((a, b) => (a.datum < b.datum ? -1 : 1)).map((v) => `<tr><td data-i18n="ne" style="white-space:nowrap">${esc(v.sarze)}</td><td data-i18n="ne">${esc(v.nazev)}</td><td>${den(v.datum)}</td><td>${den(v.hotovo)}</td><td>${v.ks}</td><td class="mal" data-i18n="ne">${esc(v.slozeni)}${v.pozn ? '<br>' + esc(v.pozn) : ''}</td></tr>`).join('')}</table>`; return true; }
    const zakaz = co === 'etiketa' ? etStop() : V().stop;
    if (zakaz) { T.dataset.zakaz = '1'; T.innerHTML = `<div class="zakaz"><h1>STOP: recept není bezpečný</h1><p>Kontrola ho zamkla, proto se nic k výrobě netiskne. Opravte v aplikaci:</p><ul>${((co === 'etiketa' && P.e.zdroj === 'denik' && vypocetVarky(etVarka())) || V()).nalezy.filter((n) => n.u === 'chyba').map((n) => `<li>${esc(n.t)}</li>`).join('')}</ul></div>`; return false; }
    if (co === 'etiketa') { const s = K.stitek(P.e); T.innerHTML = `<div class="arch" data-i18n="ne">${s.svg.repeat(P.e.ks)}</div>`; return true; }
    const { kroky, pred, nazev } = postupDat(), sv = P.druh === 'svicka', c = '<span class="ct"></span>';
    const nav = sv ? kroky.flatMap((k) => k.vaz || []) : PO.navazka(VM), up = V().nalezy.filter((n) => n.u === 'pozor');
    T.innerHTML = `<h1 data-i18n="ne">${esc(nazev)}</h1><p class="mal">${sv ? `<span>${P.s.ks} ks po ${F(VS.hmotKus, 0)} g.</span>` : `<span>Přetučnění ${F(VM.sf)} %, v nejhorším případě ${F(VM.sfMin)} %.</span> <span>Roztok ${F(VM.konc)} % louhu.</span>${P.m.louh === 'k' ? '' : ` <span>Asi ${VM.kusu} ks.</span>`}`} <span>Vytištěno ${den(dnes())}.</span></p><h2>Navážka</h2><table>${nav.map((x) => `<tr><td>${c}${dilTxt(x)}${dilJmeno(x) ? `<span data-i18n="ne">${esc(dilJmeno(x))}:</span> ` : ''}${esc(x.n)}${x.c ? ` (${F(x.c)} %)` : ''}</td><td class="n">${polTxt(x)}</td></tr>`).join('')}</table>${sv ? '' : pomoc()}${up.length ? `<h2>Upozornění</h2><ul style="margin:0;padding-left:6mm">${up.map((n) => `<li>${n.d ? `<span>Díl ${n.d}</span>: ` : ''}<b>${esc(n.t)}</b>. <span>${esc(n.p)}</span></li>`).join('')}</ul>` : ''}<h2>Než začnete</h2><div class="dv">${pred.map((t) => `<div>${c}${t}</div>`).join('')}</div><h2>Postup</h2><ol>${kroky.map((k) => `<li>${c}<b>${esc(k.t)}</b>. <span>${esc(k.p)}</span>${k.min ? ` <span>(${minTxt(k.min)})</span>` : ''}</li>`).join('')}</ol><h2>Poznámky k várce</h2><div style="height:12mm"></div>`;
    return true;
  }
  let tiskCo = null, tiskVl = null; const coTisknout = () => tiskCo || (['etiketa', 'denik', 'bezpecnost', 'roztok', 'porovnani', 'zkousky', 'sklad'].includes(pohled) ? pohled : 'recept');
  const tiskni = (f) => { tiskCo = 'vlastni'; tiskVl = f; tiskHtml('vlastni'); window.print(); tiskCo = null; };
  addEventListener('beforeprint', () => { dokonci(); tiskHtml(coTisknout()); });

  /* ================================================== soubory a příkazy ================================================== */
  const stahni = (obsah, jmeno, typ) => { const a = document.createElement('a'), u = URL.createObjectURL(obsah instanceof Blob ? obsah : new Blob([obsah], { type: typ })); a.href = u; a.download = jmeno; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  const slug = (s) => (s || 'recept').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'recept';
  const nazev = () => (P.druh === 'svicka' ? P.s.nazev : P.m.nazev), bunka = (x) => { x = String(x == null ? '' : x); if (/^[=+\-@\t]/.test(x) && isNaN(+x.replace(',', '.'))) x = "'" + x; return /[;"\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; }, csv = (r) => '\ufeff' + r.map((q) => q.map(bunka).join(';')).join('\r\n') + '\r\n';
  const b64 = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), zB64 = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
  const dataReceptu = () => ({ format: 'webapp_mydla_svicky', druh: P.druh, recept: J.kopie(P.druh === 'svicka' ? P.s : P.m) });
  const nasadRecept = (druh, r) => { otevreneTuky.clear(); zmen(() => { P.druh = druh; if (druh === 'svicka') P.s = r; else P.m = r; P.e.rucne = {}; P.e.zdroj = 'recept'; }); pole(true); tuky(true); prepni(druh); };
  let mojeSeznam = []; function moje() { const s = mojeSeznam = recepty(); $('mojeTelo').innerHTML = s.length ? s.map((x, i) => `<div class="rec"><button class="jm" data-otevri="${i}"><span data-i18n="ne">${esc(x.nazev)}</span><small>${x.druh === 'svicka' ? 'svíčka' : 'mýdlo'} · ${new Date(x.cas).toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'cs-CZ')}</small></button><button class="btn" data-smaz="${i}" aria-label="Smazat recept" title="Smazat recept">🗑</button></div>`).join('') : '<p>Zatím tu nic není. Recept uložíte klávesami Ctrl+S.</p>'; }
  /** Záloha všeho; opakované načtení nic nezdvojí, vážení se slučují podle data. */
  function nactiZalohu(o) {
    const n = (Array.isArray(o.varky) ? o.varky : []).map(J.normZapis).filter(Boolean); let nv = 0, nr = 0;
    for (const v of n) { const i = denik.findIndex((q) => q.id === v.id); if (i < 0) { denik.push(v); nv++; } else { const m = denik[i].vahy, d = new Set(m.map((q) => q.d)); v.vahy = m.concat(v.vahy.filter((q) => !d.has(q.d))).sort((a, b) => (a.d < b.d ? -1 : 1)); if (m.length) v.vahyKs = denik[i].vahyKs; denik[i] = v; } }
    const s = recepty(); for (const x of (Array.isArray(o.recepty) ? o.recepty : [])) { if (!x || !x.recept || typeof x.recept !== 'object' || !x.nazev) continue; const z = { nazev: String(x.nazev).slice(0, 60), cas: J.cis(x.cas, 0, 0, 1e14), format: 'webapp_mydla_svicky', druh: x.druh === 'svicka' ? 'svicka' : 'mydlo', recept: x.recept }, i = s.findIndex((q) => q.nazev === z.nazev && q.druh === z.druh); if (i < 0) { s.push(z); nr++; } else if (z.cas > s[i].cas) s[i] = z; }
    const ok = [pis('recepty', s), ulozDenik()].every(Boolean), d = DU.nactiZalohu(o); prepni('denik'); if (ok && d.ok) Dialog.info(`Záloha načtená. Nové: várky ${nv}, recepty ${nr}, pohyby skladu ${d.sklad}, zkoušky ${d.zkousky}.`);
  }
  function nactiText(t) {
    let o; try { o = JSON.parse(t); } catch (e) { Dialog.chyba('Soubor není platný JSON.'); return; }
    if (o && o.format === 'webapp_mydla_svicky_denik' && Array.isArray(o.varky)) { const n = o.varky.map(J.normZapis).filter(Boolean); let p = 0; for (const v of n) { const i = denik.findIndex((q) => q.id === v.id); if (i >= 0) denik[i] = v; else { denik.push(v); p++; } } const ok = ulozDenik(); prepni('denik'); if (ok) Dialog.info(`Načteno várek: ${n.length}, nových ${p}.`); return; }
    if (o && o.format === 'webapp_mydla_svicky_zaloha') { nactiZalohu(o); return; }
    if (!o || o.format !== 'webapp_mydla_svicky' || !o.recept) { Dialog.chyba('V souboru není recept ani záloha z této stránky.'); return; }
    nasadRecept(o.druh === 'svicka' ? 'svicka' : 'mydlo', o.recept); Dialog.info('Recept načten.');
  }
  const chranene = (f) => () => { dokonci(); if (V().stop) { stopHlaska(); return; } return f(); };
  const doSchranky = async (t, ok) => { try { await navigator.clipboard.writeText(t); Dialog.info(ok); } catch (e) { await Dialog.zeptej('Zkopírujte text', t); } };
  const PRIK = {
    zpet: () => krok(zpet, znovu), znovu: () => krok(znovu, zpet), napoveda: () => { if (!$('dNapoveda').open) $('dNapoveda').showModal(); }, zpetNaRecept: () => prepni(P.druh),
    pridejTuk: () => zmen(() => { const m = P.m.tuky.map((t) => t.id), n = ['oliva', 'kokos', 'sadlo', 'ricin', 'repka', 'bambucke', 'palma', 'slunecniceHO', 'kakao', 'mandle'].find((x) => !m.includes(x)) || 'vl'; P.m.tuky.push({ id: n, g: n === 'ricin' ? 50 : 100 }); }),
    pridejDil: () => { if (P.m.faze.casti.length >= 6) { Dialog.chyba('Víc dílů než 6 stránka neumí.'); return; } zmen(() => { const c = P.m.faze.casti; c.push({ n: '', dil: 1, barva: J.BARVY[c.length % J.BARVY.length], pigN: '', pig: 0, vune: null }); }); },
    pridejVrstvu: () => { if (P.s.vrstvy.casti.length >= 8) { Dialog.chyba('Víc vrstev než 8 stránka neumí.'); return; } zmen(() => { const c = P.s.vrstvy.casti; c.push({ n: '', dil: 1, barva: J.BARVY[c.length % J.BARVY.length], barvivo: 0, vune: null }); }); },
    podleZasob: () => { dokonci(); if (VM.stop) { stopHlaska(); return; } const q = window.MydlaDilna.podleZasob(DU.sklad, P.m); if (!q) { Dialog.chyba('Některá surovina ve skladu úplně chybí. Doplňte ji, nebo ji z receptu vyřaďte.'); return; } if (q.stop) { Dialog.chyba('Zásoby stačí jen na várku, která by neprošla kontrolou. Je moc malá na váhu.'); return; } zmen(() => { P.m = q.R; }); Dialog.info(`Várka podle zásob: ${F(VM.celkem, 0)} g tuků.`); },
    pridejPrisadu: () => zmen(() => { P.m.prisady.push({ n: '', g: 0 }); }),
    prizpusob: () => { dokonci(); if (!(VM.testoMl > 0) || !(VM.celkem > 0)) { Dialog.chyba('Nejdřív zadejte aspoň jeden tuk.'); return; } zmen(() => { P.m = P.m.rezim === 'zadany' ? J.nasob(P.m, VM.celkem * VM.forma.celkem / VM.testoMl) : J.prizpusobForme(P.m); }); Dialog.info(`Dávka přepočtená na ${F(VM.testoMl, 0)} ml.`); },
    zkontrolovat: () => { zmen(() => { P.druh = 'mydlo'; if (P.m.rezim !== 'zadany') doKontroly(); }); prepni('mydlo'); Dialog.info('Opište tuky, louh a vodu z cizího receptu.'); },
    novy: async () => { if (await Dialog.potvrd('Začít prázdný recept? Rozdělaný vrátíte tlačítkem Zpět.', { ok: 'Nový recept' })) { if (P.druh === 'svicka') nasadRecept('svicka', { nazev: tr('Nová svíčka'), vune: { proc: 0 }, ks: 1 }); else nasadRecept('mydlo', { nazev: tr('Nové mýdlo'), tuky: [] }); } },
    ulozit: async () => { dokonci(); const n = await Dialog.zeptej('Uložit recept pod názvem', nazev()); if (!n || !n.trim()) return; const j = n.trim().slice(0, 60), stejny = (q) => q.nazev === j && q.druh === P.druh; if (recepty().some(stejny) && !await Dialog.potvrd(`Recept „${j}“ už máte. Přepsat ho?`, { ok: 'Přepsat' })) return; zmen(() => { (P.druh === 'svicka' ? P.s : P.m).nazev = j; }); const s = recepty(), z = Object.assign({ nazev: j, cas: Date.now() }, dataReceptu()), i = s.findIndex(stejny); if (i >= 0) s[i] = z; else s.unshift(z); if (pis('recepty', s)) Dialog.info('Recept je uložený.'); },
    moje: () => { moje(); $('dMoje').showModal(); },
    json: () => { dokonci(); stahni(JSON.stringify(dataReceptu(), null, 1), slug(nazev()) + '.json', 'application/json'); }, otevrit: () => $('soubor').click(),
    odkaz: () => { dokonci(); doSchranky(location.href.split('#')[0].split('?')[0] + '#r=' + b64({ d: P.druh, r: P.druh === 'svicka' ? P.s : P.m }), 'Odkaz je ve schránce.'); },
    kopirovat: chranene(() => doSchranky([nazev(), '', ...navazkaRadky(), '', P.druh === 'mydlo' ? `${tr('Přetučnění')} ${F(VM.sf)} %, ${tr('louh v roztoku')} ${F(VM.konc)} %` : `${P.s.ks} ks`, '', ...postupDat().kroky.map((k, i) => `${i + 1}. ${tr(k.t)}. ${tr(k.p)}`)].join('\n'), 'Recept je ve schránce.')),
    csv: chranene(() => { const r = P.druh === 'svicka' ? postupDat().kroky.flatMap((k) => k.vaz || []) : PO.navazka(VM); const dl = r.some((x) => x.d); stahni(csv([[...(dl ? [tr(P.druh === 'svicka' ? 'Vrstva' : 'Díl')] : []), tr('Surovina'), tr('Gramy')], ...r.map((x) => [...(dl ? [x.d || ''] : []), tr(x.n), F(x.g, 2)])]), slug(nazev()) + '.csv', 'text/csv'); }),
    tisk: () => { dokonci(); if (!tiskHtml(coTisknout())) { if (pohled === 'etiketa') Dialog.chyba('Recept neprošel kontrolou, etiketa k němu nejde vytisknout.'); else if (pohled === 'roztok') Dialog.chyba('Zásobní roztok neprošel kontrolou, nejde vytisknout.'); else stopHlaska(); return; } window.print(); },
    tiskBezpecnost: () => { tiskCo = 'bezpecnost'; tiskHtml('bezpecnost'); window.print(); tiskCo = null; },
    doPostupu: chranene(() => prepni('postup')),
    zacit: () => { if (V().stop || !PS.brana.length || !PS.brana.every(Boolean)) return; pripravZvuk(); PS.zac = true; pis('postup', PS); postup(); scrollTo(0, 0); },
    znovuPostup: async () => { if (await Dialog.potvrd('Smazat odškrtnuté kroky a začít od začátku?', { ok: 'Začít znovu' })) { PS.klic = ''; PS.zac = false; postup(); scrollTo(0, 0); } },
    zapsat: chranene(() => { const d = dnes(), t = terminy(P.druh, d); otevriVarku({ id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), druh: P.druh, nazev: nazev() || tr('Várka'), sarze: J.sarze(d, denik), datum: d, vyndat: t.vyndat, hotovo: t.hotovo, ks: P.druh === 'svicka' ? P.s.ks : VM.kusu, slozeni: navazkaTxt(), pozn: '', hodnoceni: 0, recept: J.kopie(P.druh === 'svicka' ? P.s : P.m), vahy: [] }, true); }),
    smazVahy: () => { varka.vahy = []; bezVah = true; Dialog.info('Vážení se smažou po uložení.'); },
    icsVse: () => { const d = dnes(); stahni(J.ics(denik.filter((v) => v.hotovo >= d).flatMap(udalosti), razitko()), tr('zrani-mydel') + '.ics', 'text/calendar'); },
    denikJson: () => stahni(JSON.stringify({ format: 'webapp_mydla_svicky_denik', varky: denik }, null, 1), `${tr('denik-varek')}-${dnes()}.json`, 'application/json'),
    denikCsv: () => stahni(csv([['Šarže', 'Druh', 'Název', 'Vyrobeno', 'Hotovo', 'Kusů', 'Navážka', 'Poznámky'].map(tr), ...denik.map((v) => [v.sarze, tr(v.druh === 'svicka' ? 'svíčka' : 'mýdlo'), v.nazev, v.datum, v.hotovo, v.ks, v.slozeni, v.pozn])]), `${tr('denik-varek')}.csv`, 'text/csv'),
    etZReceptu: () => { zmen(() => { etiketaZReceptu(true); }); etiketa(true); },
    etSvg: () => { dokonci(); if (etStop()) return; stahni(K.stitek(P.e).svg, slug(P.e.nazev) + '.svg', 'image/svg+xml'); },
    etPng: async () => { dokonci(); if (etStop()) return; const s = K.stitek(P.e), k = 600 / 25.4, u = URL.createObjectURL(new Blob([s.svg], { type: 'image/svg+xml' })), i = new Image(); i.src = u; try { await i.decode(); const c = document.createElement('canvas'); c.width = Math.round(s.w * k); c.height = Math.round(s.h * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); c.toBlob((b) => stahni(b, slug(P.e.nazev) + '.png')); } catch (e) { Dialog.chyba('Obrázek se nepodařilo vytvořit.'); } finally { URL.revokeObjectURL(u); } },
  };
  /** Přepnutí do kontroly cizího receptu začíná od spočítaných čísel, aby pole nebyla prázdná. */
  const doKontroly = () => { const m = P.m; m.rezim = 'zadany'; if (!(m.zadNa > 0) && !(m.zadK > 0)) { m.zadNa = +VM.na.toFixed(2); m.zadK = +VM.k.toFixed(2); m.voda.g = +VM.voda.toFixed(2); } };

  /* ================================================== vykreslení a události ================================================== */
  function vykresli(vse) {
    VM = J.mydlo(P.m); VS = J.svicka(P.s); if (pohled === 'etiketa' && P.e.zdroj === 'recept') etiketaZReceptu();
    pole(vse); tuky(vse); castiHtml('m', vse); castiHtml('s', vse); mydlo(); svicka(); postup(); etiketa(vse); $('tlZpet').disabled = !zpet.length; $('tlZnovu').disabled = !znovu.length; if (vse) DU.vykresli(); ulozStav();
  }
  function prepni(p) {
    pohled = p; if (p === 'mydlo' || p === 'svicka') P.druh = p;
    for (const x of POHLEDY) $('v_' + x).hidden = x !== p; for (const b of $$('.lista [data-pohled]')) b.setAttribute('aria-pressed', String(b.dataset.pohled === p)); $('tlDilna').setAttribute('aria-pressed', String(DU.POHLEDY.includes(p))); for (const b of $$('#nabDilna [data-pohled]')) b.setAttribute('aria-pressed', String(b.dataset.pohled === p));
    if (p === 'bezpecnost' && !$('v_bezpecnost').firstChild) bezpecnost(); vykresli(true); if (p === 'denik') denikHtml();
  }
  document.addEventListener('input', (e) => {
    const t = e.target, d = t.dataset; if (DU.zmena(t)) return;
    if (d.cp) { const [k, i] = t.closest('[data-cast]').dataset.cast.split('-'), x = t.type === 'number' ? (t.value === '' ? null : +t.value) : t.value; if (x === null && d.cp !== 'vune') return; zmen(() => { casti(k)[+i][d.cp] = x; }, 'cast' + k + i + d.cp); return; }
    if (d.p) { if (t.type === 'number' && (t.value === '' || !isFinite(+t.value))) return; const v = t.type === 'checkbox' ? t.checked : t.type === 'number' || d.p === 'm.vaha' ? +t.value : t.value; zmen(() => nastavCestu(P, d.p, v), t.tagName === 'SELECT' || t.type === 'checkbox' ? '' : d.p); return; }
    if (d.tuk) {
      const i = +t.closest('.tuk').dataset.i, T = P.m.tuky[i], kl = 'tuk' + i + d.tuk, x = +t.value;
      if (d.tuk === 'id') { otevreneTuky.delete(i); zmen(() => { const n = { id: t.value, g: T.g }; if (n.id === 'vl') { n.n = tr('Vlastní tuk'); n.lo = n.hi = 0; } P.m.tuky[i] = n; }); return; }
      if (d.tuk === 'n') { zmen(() => { T.n = t.value; }, kl); return; }
      if (d.tuk === 'vl') { zmen(() => { if (t.value === '') delete T.vl; else T.vl = x; }, kl); return; }
      if (t.value === '' || !isFinite(x) || x < 0) return;
      if (d.tuk === 'g') zmen(() => { T.g = x * J.JEDNOTKY[P.jednotka]; }, kl);
      else if (d.tuk === 'pct') { const c = VM.celkem, o = c - T.g; if (!(o > 0) || x >= 100) return; zmen(() => { const kr = P.m.vaha, z = (g) => +(Math.round(g / kr) * kr).toFixed(2), n = c * x / 100; P.m.tuky.forEach((q, j) => { q.g = j === i ? z(n) : q.g > 0 ? Math.max(kr, z(q.g * (c - n) / o)) : 0; }); }, kl); }
      else if (d.tuk === 'lo') zmen(() => { T.lo = x; if (T.hi < x) T.hi = x; }, kl); else if (d.tuk === 'hi') zmen(() => { T.hi = x; if (T.lo > x || !T.lo) T.lo = x; }, kl);
      return;
    }
    if (d.prisada) { const i = +t.closest('[data-pr]').dataset.pr; if (d.prisada === 'g' && t.value === '') return; zmen(() => { P.m.prisady[i][d.prisada] = d.prisada === 'g' ? +t.value : t.value; }, 'pr' + i + d.prisada); return; }
    if (t.id === 'celkem') { const x = +t.value * J.JEDNOTKY[P.jednotka]; if (x > 0 && VM.celkem > 0) zmen(() => { P.m = J.nasob(P.m, x); }, 'celkem'); return; }
    if (t.id === 'jednotka') { zmen(() => { P.jednotka = t.value; }); return; }
    if (d.e) { if (t.type === 'number' && t.value === '') return; zmen(() => { P.e[d.e] = t.type === 'number' ? +t.value : t.value; if (['nazev', 'pod', 'g', 'sarze', 'datum', 'slozeni', 'pozn'].includes(d.e)) P.e.rucne[d.e] = true; if (d.e === 'inci') { delete P.e.rucne.slozeni; const v = P.e.zdroj === 'denik' && etVarka(); if (v && v.recept) { const z = P.e.pozn, r = P.e.rucne; etiketaZVarky(v); if (r.pozn) P.e.pozn = z; } } if (d.e === 'datum' && P.e.zdroj === 'recept' && J.jeDatum(t.value)) P.e.hotovo = terminy(P.druh, t.value).hotovo, P.e.rucne.hotovo = true; }, t.tagName === 'SELECT' ? '' : 'e' + d.e); return; }
    if (d.brana) { PS.brana[+d.brana] = t.checked; pis('postup', PS); $('v_postup').querySelector('[data-prikaz=zacit]').disabled = !PS.brana.every(Boolean); return; }
    if (d.vaz) { if (t.checked) PS.vaz[d.vaz] = true; else delete PS.vaz[d.vaz]; pis('postup', PS); }
  });
  /* Smazané číslo se nepočítá jako nula, platí dál poslední hodnota. Po opuštění pole se proto zase ukáže. */
  document.addEventListener('focusout', (e) => { const t = e.target; if (t.tagName !== 'INPUT' || t.type !== 'number' || t.id === 'vahaG') return; setTimeout(() => { if (!t.isConnected || t === document.activeElement || DU.srovnej(t) || t.value !== '') return; pole(); tuky(); castiHtml('m'); castiHtml('s'); etiketa(); }, 0); });
  /* Totéž okno dvakrát: deník, sklad a zkoušky jsou společné, převezmou se hned. Rozdělaný recept si každé okno drží svůj. */
  addEventListener('storage', (e) => {
    if (e.key !== null && !e.key.startsWith(KL)) return; const k = e.key === null ? 'vse' : e.key.slice(KL.length), je = (x) => k === 'vse' || k === x;
    if (je('denik')) { denik = nactiDenik(); denikHtml(); }
    if (je('postup')) { const n = normPS(cti('postup')); if (n.klic && n.klic === PS.klic) { PS = n; postup(); } }
    if (je('recepty') && $('dMoje').open) moje();
    if (DU.obnov(je)) { mydlo(); svicka(); denikHtml(); DU.vykresli(); }
  });
  addEventListener('pageshow', (e) => { if (e.persisted) { denik = nactiDenik(); DU.obnov(() => true); vykresli(true); denikHtml(); } });
  let otevrena = null; const zavriNabidky = () => { if (otevrena) { $(otevrena.dataset.nabidka).hidden = true; otevrena.setAttribute('aria-expanded', 'false'); otevrena = null; } };
  document.addEventListener('click', (e) => {
    const q = (s) => e.target.closest(s); let t;
    if ((t = q('[data-nabidka]'))) { const byla = otevrena === t; zavriNabidky(); if (!byla) { const n = $(t.dataset.nabidka), r = t.getBoundingClientRect(); n.hidden = false; n.style.left = Math.max(6, Math.min(innerWidth - n.offsetWidth - 6, r.left)) + 'px'; n.style.top = r.bottom + 4 + 'px'; otevrena = t; t.setAttribute('aria-expanded', 'true'); } return; }
    if (q('[data-zavri]')) { e.target.closest('dialog').close(); return; }
    if ((t = q('[data-prikaz]'))) { zavriNabidky(); const f = PRIK[t.dataset.prikaz]; if (f) f(); return; }
    if ((t = q('[data-priklad]'))) { zavriNabidky(); const p = PR.find((x) => x.id === t.dataset.priklad), r = J.kopie(p.r); r.nazev = tr(r.nazev); if (r.vune) r.vune.nazev = tr(r.vune.nazev || ''); for (const x of r.prisady || []) x.n = tr(x.n); nasadRecept(p.druh, r); return; }
    if (!q('.nabidka')) zavriNabidky();
    if ((t = q('[data-pohled]'))) { zavriNabidky(); dokonci(); prepni(t.dataset.pohled); scrollTo(0, 0); return; }
    if ((t = q('[data-castsmaz]'))) { const [k, i] = t.closest('[data-cast]').dataset.cast.split('-'); podpisCasti[k] = ''; zmen(() => { casti(k).splice(+i, 1); }); return; }
    if (DU.klik(q)) return;
    if ((t = q('[data-seg] button'))) { const c = t.parentNode.dataset.seg; zmen(() => { if (c === 'm.rezim' && t.dataset.h === 'zadany' && P.m.rezim !== 'zadany') doKontroly(); else nastavCestu(P, c, t.dataset.h); }); return; }
    if ((t = q('[data-tukakce]'))) { const a = t.dataset.tukakce; if (a === 'prSmaz') { const i = +t.closest('[data-pr]').dataset.pr; podpisPrisad = ''; zmen(() => { P.m.prisady.splice(i, 1); }); return; } const i = +t.closest('.tuk').dataset.i; if (a === 'smaz') { otevreneTuky.clear(); podpisTuku = ''; zmen(() => { P.m.tuky.splice(i, 1); }); } else if (P.m.tuky[i].id !== 'vl') { if (otevreneTuky.has(i)) otevreneTuky.delete(i); else otevreneTuky.add(i); tuky(); } return; }
    if ((t = q('[data-hotovo]'))) { const i = +t.dataset.hotovo, k = postupDat().kroky[i]; if (PS.hotovo[i]) delete PS.hotovo[i]; else { if ((k.vaz || []).some((_, j) => !PS.vaz[i + '-' + j])) { Dialog.chyba('Nejdřív odškrtněte všechny odvážené položky v tomto kroku.'); return; } PS.hotovo[i] = true; delete PS.cas[i]; } pis('postup', PS); postup(); return; }
    if ((t = q('[data-casovac]'))) { const i = +t.dataset.casovac; pripravZvuk(); if (PS.cas[i]) delete PS.cas[i]; else PS.cas[i] = Date.now() + postupDat().kroky[i].min * 6e4; pis('postup', PS); casovace(); return; }
    if ((t = q('[data-var]'))) { akceVarky(t.dataset.var, denik.find((v) => v.id === t.closest('[data-id]').dataset.id)); return; }
  });
  async function akceVarky(a, v) {
    if (a === 'uprav') otevriVarku(v, false);
    else if (a === 'vaz') DU.otevriVahu(v);
    else if (['odecti', 'vrat', 'zkouska'].includes(a)) DU.akceVarky(a, v);
    else if (a === 'etiketa') { zmen(() => { etiketaZVarky(v); }); prepni('etiketa'); }
    else if (a === 'ics') stahni(J.ics(udalosti(v), razitko()), slug(v.nazev) + '.ics', 'text/calendar');
    else if (a === 'recept') { nasadRecept(v.druh, J.kopie(v.recept)); Dialog.info('Recept várky je otevřený, předchozí vrátí tlačítko Zpět.'); }
    else if (a === 'smaz' && await Dialog.potvrd(`Smazat várku „${v.nazev}“ z deníku?`, { ok: 'Smazat' })) { denik = denik.filter((q) => q.id !== v.id); ulozDenik(); await DU.poSmazani(v); denikHtml(); }
  }
  $('mojeTelo').addEventListener('click', async (e) => { const o = e.target.closest('[data-otevri]'), d = e.target.closest('[data-smaz]'), s = mojeSeznam; if (o) { const x = s[+o.dataset.otevri]; $('dMoje').close(); nasadRecept(x.druh, x.recept); } else if (d && await Dialog.potvrd(`Smazat recept „${s[+d.dataset.smaz].nazev}“?`, { ok: 'Smazat' })) { const x = s[+d.dataset.smaz]; pis('recepty', recepty().filter((q) => !(q.nazev === x.nazev && q.druh === x.druh && q.cas === x.cas))); moje(); } });
  $('soubor').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) nactiText(await f.text()); });
  document.addEventListener('dragover', (e) => e.preventDefault()); document.addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && /json/.test(f.type + f.name)) nactiText(await f.text()); });
  for (const d of $$('dialog.okno')) d.addEventListener('mousedown', (e) => { if (e.target === d && d.id !== 'dVarka') d.close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') zavriNabidky(); if (e.key === 'F1') { e.preventDefault(); PRIK.napoveda(); return; } if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase(), p = /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox';
    if (k === 's') { e.preventDefault(); PRIK.ulozit(); } else if (k === 'p') { e.preventDefault(); PRIK.tisk(); } else if (!p && k === 'z') { e.preventDefault(); PRIK[e.shiftKey ? 'znovu' : 'zpet'](); } else if (!p && k === 'y') { e.preventDefault(); PRIK.znovu(); }
  });

  /* výška lišty kvůli přilepenému verdiktu */
  new ResizeObserver(() => document.documentElement.style.setProperty('--lista', $('lista').offsetHeight + 'px')).observe($('lista'));

  DU = window.MydlaDilnaUI({ $, $$, esc, tr, F, den, dnes, cti, pis, zmen, prepni, recepty, denikHtml, ulozDenik, stahni, csv, nalezyHtml, verdikt, pomoc, tiskni, poTucich: () => { otevreneTuky.clear(); podpisTuku = ''; tuky(true); },
    get P() { return P; }, get VM() { return VM; }, get VS() { return VS; }, get denik() { return denik; }, get pohled() { return pohled; } });
  Object.assign(PRIK, DU.PRIKAZY);

  /* ================================================== start ================================================== */
  $('nabPriklady').innerHTML = PR.map((p, i) => `${i && PR[i - 1].druh !== p.druh ? '<hr>' : ''}<button class="tl" data-priklad="${p.id}"><span aria-hidden="true">${p.i}</span><span>${p.n}<small>${p.p}</small></span></button>`).join('');
  $('latky').innerHTML = D.LATKY.map((l) => `<option value="${l.id}">${l.n} · ${l.kde}</option>`).join('');
  $('vosky').innerHTML = D.VOSKY.map((w) => `<option value="${w.id}">${w.n}</option>`).join('');
  for (const s of $$('[data-nadoby]')) s.innerHTML = Object.entries(J.NADOBY).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  VM = J.mydlo(P.m); VS = J.svicka(P.s); const druh0 = P.druh; prepni(pohled); if (POHLEDY.indexOf(pohled) > 1) P.druh = druh0;
  /** Recept z odkazu nahradí rozdělaný. Zpět funguje jen do zavření stránky, proto se neuložený předchozí odloží do Moje recepty. */
  function zOdkazu() {
    if (!location.hash.startsWith('#r=')) return; let o = null; try { o = zB64(location.hash.slice(3)); } catch (e) { o = null; } history.replaceState(null, '', location.pathname + location.search);
    if (!o || !o.r || typeof o.r !== 'object') { Dialog.chyba('Odkaz s receptem je poškozený.'); return; }
    const druh = o.d === 'svicka' ? 'svicka' : 'mydlo', norm = druh === 'svicka' ? J.normSvicka : J.normMydlo, ted = JSON.stringify(druh === 'svicka' ? P.s : P.m), s = recepty(); let odlozen = false;
    if (rozdelane[druh] && ted !== JSON.stringify(norm(o.r)) && !s.some((q) => q.druh === druh && JSON.stringify(norm(q.recept)) === ted)) { const z = (druh === 'svicka' ? P.s : P.m).nazev.slice(0, 40) || tr('Recept'); let j = z, i = 2; while (s.some((q) => q.druh === druh && q.nazev === j)) j = `${z} (${i++})`; s.unshift({ nazev: j, cas: Date.now(), format: 'webapp_mydla_svicky', druh, recept: JSON.parse(ted) }); odlozen = pis('recepty', s); }
    nasadRecept(druh, o.r); Dialog.info(odlozen ? 'Recept z odkazu je načtený, předchozí najdete v Moje recepty.' : 'Recept z odkazu je načtený, předchozí vrátí tlačítko Zpět.');
  }
  zOdkazu(); addEventListener('hashchange', zOdkazu);
  window.MYDLA_UI = { get P() { return P; }, get VM() { return VM; }, get VS() { return VS; }, get PS() { return PS; }, set PS(x) { PS = x; }, get denik() { return denik; }, get pohled() { return pohled; }, prikaz: PRIK, nactiText, tiskHtml, prepni, get dilna() { return DU; } };
})();
