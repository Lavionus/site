/* Klínek pod mobil – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro klínek zvláštní: druh dílu, databáze telefonů a nabíječek, viditelnost polí, souhrny, výsledky,
   ergonomie a fyzika, Kontrola s ověřenými opravami a Opravit vše, kusovník, výkres, export). Náhled = KNOF_NAHLED.
   Režimy: sestava (díl s telefonem na stole), díly, tisk (na podložce), kalibrace (vzorek drážky kabelu). */
/* global I18N, KLIN, KLIN_STAVBA, KLIN_FYZ, KLIN_VYK, KLIN_OPRAVY, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui, THREE */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = KLIN.fmt, N = KLIN.NAZVY, O = KLIN_OPRAVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, fyz = null, chybaStavby = '', chybaJadra = '', nalezy = [], casovacOprav = null;
  const stavZobr = { rezim: 'sestava', kontext: true };
  const nahled0 = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });
  // profil leží v rovině x–z (díl se dívá k uživateli osou −x): „zboku“ = pohled podél osy y na profil, „zepředu“ = od uživatele
  const PREMAP = { zboku: 'zepredu', zepredu: 'zboku' };
  const nahled = Object.assign({}, nahled0, { pohled: j => nahled0.pohled(PREMAP[j] || j) });
  const ulFalesny = document.createElement('ul');

  const app = G3D.aplikace({
    typ: 'klinek_mobil', nazev: 'Klínek pod mobil', klic: 'webapp_klinek_mobil', soubor: 'klinek',
    normalizuj: KLIN.normalizuj, vychozi: () => KLIN.predvolba('cteni'),
    ulozProjekt: KLIN.ulozProjekt, nactiProjekt: KLIN.nactiProjekt, popis: KLIN.popis,
    vezmi: KLIN.vezmi, poloz: KLIN.poloz,
    predNaplnenim: q => naplnPolohy(q),
    poNaplneni: q => {
      // výběr z databáze ukazuje „vlastní“, jakmile rozměry neodpovídají žádnému záznamu (zpět/znovu tak zůstane jeden krok)
      const sedi = (t, x) => Math.abs(t.d - x.delka) < 0.01 && Math.abs(t.s - x.sirka) < 0.01 && Math.abs(t.t - x.tloustka) < 0.01;
      const t = KLIN.TELEFONY.find(x => x.id === q.telefon.model && sedi(x, q.telefon)) || KLIN.TELEFONY.find(x => sedi(x, q.telefon));
      $('f_db').value = t ? t.id : 'vlastni';
      const nb = q.nabijecka, n = KLIN.NABIJECKY[nb.model];
      $('f_ndb').value = n && n.D === nb.D && n.tl === nb.tl ? nb.model : 'vlastni';
    },
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Klínek'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', c: 'tKontext' },
    diry: true,
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  moznosti($('f_vzor'), N.vzor);
  moznosti($('f_material'), Object.fromEntries(Object.entries(KLIN.MATERIALY).map(([k, m]) => [k, m.nazev])));
  {
    const sk = {};
    for (const t of KLIN.TELEFONY) (sk[t.sk] = sk[t.sk] || []).push(t);
    const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
    $('f_db').innerHTML = Object.entries(sk).map(([s, a]) => `<optgroup label="${esc(tr(s))}">${a.map(t => `<option value="${t.id}">${esc(tr(t.nazev))} – ${fmt(t.d, 1)} × ${fmt(t.s, 1)} × ${fmt(t.t, 2)}</option>`).join('')}</optgroup>`).join('')
      + '<option value="vlastni">vlastní rozměry</option>';
    $('dbDatum').textContent = `typické rozměry ${KLIN.AKTUALIZACE} – ověřit měřením`;
    $('f_ndb').innerHTML = Object.entries(KLIN.NABIJECKY).map(([k, n]) => `<option value="${k}">${esc(n.nazev)}</option>`).join('') + '<option value="vlastni">vlastní rozměr</option>';
  }
  function naplnPolohy(q) {
    const o2 = KLIN.odvozene(q), sel = $('f_pol');
    const n = o2.konfig.length || 1;
    sel.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${o2.konfig[i] ? `${i + 1}: ${fmt(o2.konfig[i].uhel, 1)}°` : i + 1}</option>`).join('');
  }
  $('f_db').addEventListener('change', e => {
    const t = KLIN.TELEFONY.find(x => x.id === e.target.value);
    app.zmen(q => { q.telefon.model = e.target.value; if (t) { Object.assign(q.telefon, { delka: t.d, sirka: t.s, tloustka: t.t, hmotnost: KLIN.hmotnostSObalem(t.m, q.telefon.obal) }); Object.assign(q.kamera, KLIN.kameraZDb(t)); } });
    app.naplnFormular();
  });
  $('f_ndb').addEventListener('change', e => {
    const n = KLIN.NABIJECKY[e.target.value];
    app.zmen(q => { q.nabijecka.model = e.target.value; if (n) { q.nabijecka.D = n.D; q.nabijecka.tl = n.tl; if (n.Dvnitr) q.nabijecka.Dvnitr = n.Dvnitr; q.nabijecka.typ = n.typ; q.nabijecka.kabel = n.typ === 'puk'; } });
    app.naplnFormular();
  });
  $('f_ktyp').addEventListener('change', () => setTimeout(() => {
    const k = KLIN.KONEKTORY[app.p.kabel.typ];
    if (k) { app.zmen(q => Object.assign(q.kabel, { konW: k.konW, konT: k.konT, konL: k.konL, uhlL: k.uhlL }), 'pole:kabel.typ'); app.naplnFormular(); }
  }, 0));
  $('btnSeed').addEventListener('click', () => { app.zmen(q => { q.vypln.seed = 1 + Math.floor(Math.random() * 99998); }); app.naplnFormular(); });
  // druh dílu (dlaždice)
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.dlazdice;
    app.zmen(q => {
      q.druh = v; q.nahled.poloha = 1;
      if (v === 'otocny') { if (q.sirka.rezim !== 'zadana') { q.sirka.rezim = 'zadana'; q.sirka.W = Math.min(q.sirka.W, 50); } q.text.pouzit = true; q.text.vyska = Math.min(q.text.vyska, 4.5); }
      if (v === 'rampa' && q.kabel.drazka === 'podelna' && q.geom.podRampou < 8) q.geom.podRampou = 8;
      if (v === 'stupne') q.text.vyska = Math.min(q.text.vyska, 5);
    });
    app.naplnFormular();
    nahled.pohled('iso');
  }));
  /* ergonomie: použít ideální úhel */
  function pouzijIdeal(podil) {
    if (!fyz || !fyz.ergo) return;
    const u = Math.round(Math.min(45, Math.max(3, fyz.ergo.ideal * podil)) * 2) / 2;
    app.zmen(q => {
      if (q.druh === 'klinek' || q.druh === 'rampa') { q.geom.zadani = 'uhel'; q.geom.uhel = u; return; }
      const c = q.druh === 'otocny' ? 'uhly' : 'stupne', a = KLIN.seznamUhlu(q.geom[c]);
      let nej = 0; a.forEach((x, i) => { if (Math.abs(x - u) < Math.abs(a[nej] - u)) nej = i; });
      a[nej] = u; q.geom[c] = KLIN.textUhlu(q.druh === 'stupne' ? a.sort((x, y) => x - y) : a);
    });
    app.naplnFormular();
  }
  $('btnIdeal').addEventListener('click', () => pouzijIdeal(1));
  $('btnIdealPul').addEventListener('click', () => pouzijIdeal(0.5));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    o = KLIN.odvozene(p);
    const k = p.kabel, dr = p.druh, rampa = dr === 'rampa';
    const kabel = dr !== 'otocny' && (k.drazka !== 'zadna' || k.spona || (rampa && k.konektor !== 'zadny'));
    const sel = '[data-druh],[data-zadani],[data-nezarazka],[data-zarazka],[data-zarazka-st],[data-sirka],[data-pricka],[data-otvory],[data-vzor],[data-konektor],[data-konvlastni],[data-uhlovy],[data-kabel],[data-zacvak],[data-pricna],[data-drazka],[data-nab],[data-kruzek],[data-puk],[data-noz],[data-tpu],[data-text],[data-nasirku],[data-kamstrana],[data-kapsa],[data-rampacela],[data-rohy],[data-prst]';
    document.querySelectorAll(sel).forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(dr)) vid = false;
      if (d.zadani && d.zadani !== p.geom.zadani) vid = false;
      if (d.nezarazka && p.geom.zarazka) vid = false;
      if (d.zarazka && !p.geom.zarazka) vid = false;
      if (d.zarazkaSt && !(dr === 'stupne' || p.geom.zarazka)) vid = false;
      if (d.sirka && !(d.sirka === p.sirka.rezim && (dr !== 'otocny' || d.sirka !== 'dve'))) vid = false;
      if (d.pricka && !p.sirka.pricka) vid = false;
      if (d.otvory && p.vypln.vzor === 'plny') vid = false;
      if (d.vzor && d.vzor !== p.vypln.vzor) vid = false;
      if (d.konektor && k.konektor === 'zadny') vid = false;
      if (d.konvlastni && (k.konektor === 'zadny' || k.typ !== 'vlastni')) vid = false;
      if (d.uhlovy && k.konektor !== 'uhlovy') vid = false;
      if (d.kabel && !kabel) vid = false;
      if (d.zacvak && !((k.zacvak && k.drazka !== 'zadna') || k.spona)) vid = false;
      if (d.pricna && k.drazka !== 'pricna') vid = false;
      if (d.drazka && k.drazka === 'zadna') vid = false;
      if (d.nab && p.nabijecka.typ === 'zadna') vid = false;
      if (d.kruzek && p.nabijecka.typ !== 'kruzek') vid = false;
      if (d.puk && p.nabijecka.typ !== 'puk') vid = false;
      if (d.noz && !(p.protiskluz.nozicky > 0 && dr !== 'otocny')) vid = false;
      if (d.tpu && !(p.protiskluz.povrch === 'tpu' && (dr === 'klinek' || rampa))) vid = false;
      if (d.text && !p.text.pouzit) vid = false;
      if (d.nasirku && p.telefon.orientace !== 'sirka') vid = false;
      if (d.kamstrana && p.kamera.strana === 'stred') vid = false;
      if (d.kapsa && p.kamera.reseni !== 'kapsa') vid = false;
      if (d.rampacela !== undefined && (d.rampacela === '1') !== !!p.geom.rampaCela) vid = false;
      if (d.rohy && p.geom.zarazkaTvar !== 'rohy') vid = false;
      if (d.prst && !p.geom.prst) vid = false;
      el.hidden = !vid;
    });
    $('lTextPouzit').textContent = dr === 'otocny' ? 'Čísla úhlů u čel (na boku)' : dr === 'stupne' ? 'Čísla úhlů u stupňů (na boku)' : 'Text na boku';
    $('napTelefon').textContent = `S obalem: ${fmt(o.L, 1)} mm ve směru sklonu × ${fmt(o.Wt, 1)} mm napříč × ${fmt(o.T, 1)} mm.`;
    kresliKameru();
    const g = $('napGeom');
    if (o.chyba) { g.textContent = o.chyba; return; }
    const c = o.konfig[0];
    if (dr === 'klinek') g.textContent = `Úhel ${fmt(o.uhel, 1)}°, výška ${fmt(o.vyska, 1)} mm. Položte klínek ${fmt(c.polozit, 0)} mm od spodní hrany telefonu; opora ${fmt(o.kontakt.s0, 0)}–${fmt(o.kontakt.s1, 0)} mm po délce telefonu (do ${fmt(o.kontakt.s1 / o.L * 100, 0)} %).`;
    else if (rampa) g.textContent = `Úhel ${fmt(o.uhel, 1)}°, rampa vysoká ${fmt(o.vyska, 1)} mm a hluboká ${fmt(o.hloubka, 0)} mm. ${o.L > o.Lr ? `Telefon přečnívá ${fmt(o.L - o.Lr, 0)} mm.` : 'Telefon leží celý na rampě.'}`;
    else if (dr === 'otocny') g.textContent = `Hranol ${fmt(o.hloubka, 0)} × ${fmt(o.vyska, 0)} mm. ` + o.konfig.map(x => `${fmt(x.uhel, 0)}°: telefon ${fmt(x.polozit, 0)} mm před hranolem`).join(' · ');
    else g.textContent = `Stupně ${o.stupne.map(s => `${fmt(s.uhel, 0)}° ve výšce ${fmt(s.hB, 1)}`).join(' · ')} mm. Telefon posuňte, až horní hrana dosedne na stupeň.`;
    const kb = o.kabel;
    $('napKabel').textContent = !kb ? (dr === 'otocny' ? 'Otočný klín leží pokaždé na jiném čele – kabel vede kolem.' : 'Bez úprav pro kabel.')
      : [kb.kon ? (kb.kon.druh === 'rovny' ? `Výřez ${fmt(kb.kon.w, 1)} mm v zarážce, žlab ${fmt(kb.kon.delka, 0)} mm dolů po svahu.` : `Žlab pro úhlový konektor a kanál Ø ${fmt(2 * kb.r, 1)} do ${p.kabel.strana === 'vlevo' ? 'levého' : 'pravého'} boku.`) : '',
        kb.podelna || kb.pricna ? `Drážka Ø ${fmt(2 * kb.r, 2)}${kb.zacvak ? `, ústí ${fmt(kb.usti, 2)} mm` : ''}.` : '', kb.spona ? 'Spona vzadu drží kabel napříč za dílem.' : ''].filter(Boolean).join(' ');
    $('napProti').textContent = o.noz ? `Nožičky vyčnívají ${fmt(o.zDno, 1)} mm – díl je o tolik nižší, úhel sedí i s nimi.` : p.protiskluz.povrch === 'tpu' ? 'Vložka vyčnívá 0,3 mm nad plochu – telefon leží na TPU.' : '';
  }

  /** Schéma: ležící telefon shora (vzdálenější konec nahoře, jako ho vidí uživatel), opora, fotomodul a kapsa. */
  function kresliKameru() {
    const svg = $('kameraSchema'), L = o.L, W = o.Wt, km = o.chyba ? null : o.kamera;
    const n1 = x => String(Math.round(x * 10) / 10), m = 14, sk = Math.min(120 / W, 150 / L), sw = W * sk + 2 * m, sh = L * sk + 2 * m + 12;
    const X = y => m + (W / 2 - y) * sk, Yp = sx => m + (L - sx) * sk;
    const obd = (s0, s1, y0, y1, tr, rr = 0) => {
      const a = Math.max(0, Math.min(L, s0)), b = Math.max(0, Math.min(L, s1)), c = Math.max(-W / 2, y0), d = Math.min(W / 2, y1);
      return b > a && d > c ? `<rect class="${tr}" x="${n1(X(d))}" y="${n1(Yp(b))}" width="${n1((d - c) * sk)}" height="${n1((b - a) * sk)}" rx="${rr}"/>` : '';
    };
    let h = `<rect class="tel" x="${m}" y="${m}" width="${n1(W * sk)}" height="${n1(L * sk)}" rx="6"/>`;
    const c = o.chyba ? null : o.konfig[Math.min(o.konfig.length, Math.max(1, p.nahled.poloha)) - 1];
    if (c) for (const [ya, yb] of (p.druh === 'otocny' ? [[-o.W / 2, o.W / 2]] : o.pady)) h += obd(c.s0, Math.min(c.s1, L), ya, yb, 'opora');
    if (km) {
      const koliz = !o.kapsy.length && o.kameraOpora.includes(c);
      h += obd(km.s0, km.s1, km.y0, km.y1, koliz ? 'koliz' : 'kam', 2);
      for (const kp of o.kapsy) if (kp.c === c || (p.druh !== 'otocny' && p.druh !== 'stupne')) h += obd(kp.s0, kp.s1, kp.y0, kp.y1, 'kapsa');
    }
    h += `<text x="${n1(sw / 2)}" y="${n1(sh - 4)}" text-anchor="middle">${esc('k vám (spodní hrana)')}</text>`;
    svg.setAttribute('viewBox', `0 0 ${Math.round(sw)} ${Math.round(sh)}`);
    svg.setAttribute('width', Math.round(sw)); svg.setAttribute('height', Math.round(sh));
    svg.innerHTML = h;
    const nk = $('napKamera');
    if (!km) nk.textContent = 'Bez vyčnívajícího fotoaparátu (vyčnívání 0).';
    else if (!o.kameraOpora.length) nk.textContent = 'Fotoaparát leží mimo oporu – kapsa není potřeba.';
    else if (o.kapsy.length) nk.textContent = `Kapsa ${fmt(o.kapsy[0].s1 - o.kapsy[0].s0, 0)} × ${fmt(o.kapsy[0].y1 - o.kapsy[0].y0, 0)} mm, hloubka ${fmt(o.kapsy[0].d, 1)} mm${o.kapsy.length > 1 ? ` – pro každý úhel zvlášť (${o.kapsy.length}×)` : ''}. Schéma: telefon shora, modře opora, čárkovaně fotoaparát na zádech, zeleně kapsa.`;
    else nk.textContent = 'Fotoaparát leží na opoře (červeně) – telefon se bude kolébat. Zapněte kapsu.';
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = O.nalezy(p);
    o = KLIN.odvozene(p);
    model = null; chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba') || !!o.chyba;
    if (wasm && !o.chyba) {
      try {
        model = KLIN.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' });
        H = H.concat(KLIN_STAVBA.kontrolyModelu(p, model).map(h => Object.assign(h, { id: O.idNalezu(h), skupina: 'Tisk', model: true })));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.';
    // hmotnost dílu pro fyziku: jeden kus podle nastavení sliceru (výplň, stěny), bez TPU vložek
    const mDilu = model ? KLIN.odhadSlicer(model.dily.filter(d => !/^tpu/.test(d.jmeno)), Object.assign({}, p, { tisk: Object.assign({}, p.tisk, { kusu: 1 }) })).g / 1000 : undefined;
    fyz = KLIN_FYZ.spocitej(p, o, mDilu);
    nalezy = H;
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxKlin', 'boxVybava'], ul: ulFalesny });
    vypisKontrolu(null);
    naplanujOpravy();
    souhrny(); vypisVysledky(); vypisFyziku(); vypisTisk(); vypisKusovnik(); exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }

  /* ---------- Kontrola: skupiny, ověřené opravy, Opravit vše ---------- */
  const nazevPole = c => {
    const el = document.querySelector(`[data-p="${c}"]`);
    if (!el) return c;
    const lab = el.id && document.querySelector(`label[for="${el.id}"]`);
    if (lab) return lab.childNodes[0] ? lab.childNodes[0].textContent.trim() : lab.textContent.trim();
    const z = el.closest('.zaskrt');
    return z ? z.textContent.trim() : c;
  };
  const hodnotaPole = (c, v) => {
    if (typeof v === 'boolean') return v ? 'ano' : 'ne';
    if (typeof v === 'number') return fmt(v, 2);
    const el = document.querySelector(`select[data-p="${c}"]`);
    const op = el && [...el.options].find(x => x.value === String(v));
    return op ? op.textContent : String(v);
  };
  const popisVarianty = v => v.popis.map(x => `<span class="zmena">${esc(nazevPole(x.cesta))}: ${esc(hodnotaPole(x.cesta, x.stara))} → <b>${esc(hodnotaPole(x.cesta, x.nova))}</b></span>`).join('');
  function pouzijOpravu(v) {
    app.zmen(q => { for (const [c, h] of Object.entries(v.zmeny)) KLIN.poloz(q, c, h); });
    app.naplnFormular();
  }
  function vypisKontrolu(sOpravami) {
    const el = $('nalezy');
    const H = (sOpravami || nalezy).slice();
    if (chybaStavby && !H.some(h => h.uroven === 'chyba')) H.unshift({ uroven: 'chyba', text: chybaStavby, pole: [], skupina: 'Tisk', model: true });
    const poradi = { chyba: 0, varovani: 1, info: 2 };
    let h2 = '';
    for (const sk of O.SKUPINY) {
      const v = H.filter(h => (h.skupina || 'Tvar a telefon') === sk).sort((a, b) => poradi[a.uroven] - poradi[b.uroven]);
      if (!v.length) continue;
      h2 += `<div class="skupina-nalezu">${esc(sk)}</div><ul class="nalezy">`;
      v.forEach(h => {
        const i = H.indexOf(h);
        const zn = { chyba: '✖', varovani: '⚠', info: 'ℹ' }[h.uroven];
        let var2 = '';
        if (h.uroven !== 'info' || (h.opravy && h.opravy.length)) {
          if (sOpravami && h.opravy) var2 = h.opravy.length ? `<div class="varianty">${h.opravy.map((x, j) => `<button type="button" class="varianta" data-n="${i}" data-v="${j}">🔧 ${popisVarianty(x)}${x.noveChyby ? '<span class="pozor"> – vyvolá jiný nález</span>' : ''}</button>`).join('')}</div>`
            : (h.uroven !== 'info' ? '<div class="bez-opravy">Automatická oprava nenalezena – upravte pole ručně.</div>' : '');
          else if (h.uroven !== 'info' && !h.model) var2 = '<div class="bez-opravy">hledám opravy…</div>';
        }
        h2 += `<li class="${h.uroven}" tabindex="0" data-n="${i}"><span class="uroven">${zn}</span>${esc(h.text)}${var2}</li>`;
      });
      h2 += '</ul>';
    }
    if (!H.some(h => h.uroven !== 'info')) h2 = '<p class="ok-t">✔ Bez chyb a varování.</p>' + h2;
    el.innerHTML = h2;
    el.querySelectorAll('li').forEach(li => {
      const h = H[+li.dataset.n];
      const jdi = () => { if (h.pole && h.pole.length) app.jdiNaPole(h.pole[0]); };
      li.addEventListener('click', e => { if (!e.target.closest('.varianta')) jdi(); });
      li.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === li) jdi(); });
    });
    el.querySelectorAll('.varianta').forEach(b => b.addEventListener('click', () => pouzijOpravu(H[+b.dataset.n].opravy[+b.dataset.v])));
    $('btnOpravitVse').disabled = !H.some(h => h.uroven !== 'info' && !h.model);
  }
  function naplanujOpravy() {
    clearTimeout(casovacOprav);
    if ($('nalezy').closest('[hidden]')) return;
    casovacOprav = setTimeout(() => {
      const H = O.doplnOpravy(app.p, nalezy.filter(h => !h.model).map(h => Object.assign({}, h)));
      vypisKontrolu(H.concat(nalezy.filter(h => h.model)));
    }, 150);
  }
  document.querySelector('[data-zalozka="kontrola"]').addEventListener('click', () => setTimeout(naplanujOpravy, 0));
  $('btnOpravitVse').addEventListener('click', () => {
    $('stavOprav').textContent = 'Opravuji…';
    setTimeout(() => {
      const R = O.opravVse(app.p);
      if (R.kroky.length) app.nahrad(R.p);
      $('souhrnOprav').innerHTML = R.kroky.length
        ? `<div class="souhrn-oprav">Provedeno ${R.kroky.length} ${R.kroky.length === 1 ? 'oprava' : R.kroky.length < 5 ? 'opravy' : 'oprav'} (vrátíte je jedním krokem zpět ↶):<ol>${R.kroky.map(k => `<li>${esc(k.nalez)}<br>${popisVarianty(k.oprava)}</li>`).join('')}</ol>${R.zbyva.length ? `<div>Zbývá ${R.zbyva.length} – bez automatické opravy.</div>` : ''}</div>`
        : '<div class="souhrn-oprav">Nic k automatické opravě.</div>';
      $('stavOprav').textContent = R.zbyva.length ? `zbývá ${R.zbyva.length}` : 'vše opraveno';
    }, 20);
  });

  /* ---------- souhrny a výsledky ---------- */
  const uhlyText = () => (o.konfig || []).map(c => fmt(c.uhel, c.uhel % 1 ? 1 : 0) + '°').join(' / ');
  function souhrny() {
    TrubkyGui.souhrn('sKamera', !o.kamera ? 'bez' : `${fmt(p.kamera.a, 0)} × ${fmt(p.kamera.b, 0)} × ${fmt(p.kamera.h, 1)} mm · ${o.kapsy.length ? 'kapsa' : o.kameraOpora.length ? 'leží na opoře!' : 'mimo oporu'}`, !!o.kapsy.length);
    TrubkyGui.souhrn('sTelefon', `${fmt(o.L, 0)} × ${fmt(o.Wt, 0)} × ${fmt(o.T, 1)} · ${N.orientace[p.telefon.orientace]}`, true);
    TrubkyGui.souhrn('sGeom', o.chyba ? 'chyba' : `${uhlyText()} · výška ${fmt(o.vyska, 0)} mm`, true);
    TrubkyGui.souhrn('sSirka', o.rezim === 'dve' ? `2 × ${fmt(p.sirka.podlozka)} mm${o.pricka ? ' + příčka' : ''}` : `${fmt(o.W, 0)} mm`, true);
    TrubkyGui.souhrn('sVypln', p.vypln.vzor === 'plny' ? 'plný' : `${N.vzor[p.vypln.vzor]} ${fmt(p.vypln.bunka, 0)} mm${model ? ` · ${model.otvoru} otvorů` : ''}`, p.vypln.vzor !== 'plny');
    const kb = o.kabel;
    TrubkyGui.souhrn('sKabel', kb ? [kb.kon ? (kb.kon.druh === 'rovny' ? 'konektor' : 'úhlový') : '', kb.podelna ? 'podélná' : kb.pricna ? 'příčná' : '', kb.spona ? 'spona' : ''].filter(Boolean).join(' · ') + ` · Ø ${fmt(p.kabel.d)}` : 'bez', !!kb);
    TrubkyGui.souhrn('sNab', o.nab ? `${o.nab.typ === 'kruzek' ? 'kroužek' : 'puk'} Ø ${fmt(p.nabijecka.D)}` : 'bez', !!o.nab);
    const pr = [o.noz ? `${o.nozicky.length} nožičky` : '', p.protiskluz.povrch !== 'hladky' && (p.druh === 'klinek' || p.druh === 'rampa' || p.protiskluz.povrch === 'drazky') ? N.povrch[p.protiskluz.povrch] : ''].filter(Boolean).join(' · ');
    TrubkyGui.souhrn('sProti', pr || 'bez', !!pr);
    TrubkyGui.souhrn('sText', p.text.pouzit ? (o.text ? `„${o.text.obsah}“` : 'čísla úhlů') : 'bez', p.text.pouzit);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), tab = $('tabPolohy');
    if (o.chyba) { el.innerHTML = box('Zadání', 'nelze postavit', esc(o.chyba), 'chyba-t'); tab.innerHTML = ''; karta.innerHTML = ''; $('vSit').innerHTML = ''; return; }
    const c = o.konfig[Math.min(o.konfig.length, p.nahled.poloha) - 1];
    let h = box('Druh', N.druhKratce[p.druh], N.rezim[o.rezim]);
    h += box('Úhel displeje', uhlyText(), p.geom.zadani === 'vyska' && (p.druh === 'klinek' || p.druh === 'rampa') ? `dopočteno z výšky ${fmt(p.geom.vyska)} mm` : 'od desky stolu');
    h += box('Výška dílu', `${fmt(o.vyska, 1)} mm`, p.druh === 'klinek' ? `vpředu ${fmt(o.h0, 1)} mm` : p.druh === 'rampa' ? `u zarážky ${fmt(o.zb, 1)} mm` : '');
    h += box('Půdorys', `${fmt(o.hloubka, 0)} × ${fmt(o.W, 0)} mm`, 'hloubka × šířka');
    if (p.druh !== 'rampa') h += box('Kam položit', `${fmt(c.polozit, 0)} mm`, p.druh === 'stupne' ? 'spodní hrana telefonu před dílem (sama, horní hrana na stupni)' : 'od spodní hrany telefonu k přední hraně dílu');
    else h += box('Telefon na rampě', o.L > o.Lr ? `přečnívá ${fmt(o.L - o.Lr, 0)} mm` : 'celý', `rampa ${fmt(o.Lr, 0)} mm, telefon ${fmt(o.L, 0)} mm`);
    if (c.opora !== 'rampa') h += box('Opora', `${fmt(Math.max(0, c.s0) / o.L * 100, 0)}–${fmt(Math.min(c.s1, o.L) / o.L * 100, 0)} %`, 'délky telefonu od spodní hrany');
    if (model) {
      const mat = KLIN.MATERIALY[p.tisk.material], V = model.dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu;
      const od = KLIN.odhadSlicer(model.dily, p), cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
      h += box('Objem', `${fmt(V / 1000, 1)} cm³`, model.otvoru ? `${model.otvoru} otvorů odlehčení` : 'plný díl');
      h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} %, ${p.tisk.steny} ${p.tisk.steny === 1 ? 'stěna' : p.tisk.steny < 5 ? 'stěny' : 'stěn'} · plný ${fmt(od.gPlny, 0)} g`);
      h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
      h += box('Doba tisku', `≈ ${cas(od.minut)}`, `hrubý odhad · plný ≈ ${cas(od.plny.minut)}`);
    } else h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
    h += box('Tisková poloha', o.poloha === 'bok' ? 'na boku' : 'spodkem dolů', o.poloha === 'bok' ? 'profil na podložce, bez podpor' : 'otvory se stříškou 45°');
    el.innerHTML = h;
    if (o.konfig.length > 1) {
      tab.innerHTML = `<thead><tr><th>Poloha</th><th class="c">Úhel</th><th class="c">Výška opory</th><th class="c">Telefon před dílem</th><th class="c">Opora po délce</th>${p.druh === 'stupne' ? '<th class="c">Stupeň nad předchozím</th>' : '<th class="c">Stabilita</th>'}</tr></thead><tbody>`
        + o.konfig.map((x, i) => `<tr class="${i === p.nahled.poloha - 1 ? 'vybrana' : ''}"><td>${i + 1}</td><td class="c">${fmt(x.uhel, 1)}°</td><td class="c">${fmt(x.vyska, 1)} mm</td><td class="c">${fmt(x.polozit, 0)} mm</td><td class="c">${fmt(Math.max(0, x.s0) / o.L * 100, 0)}–${fmt(Math.min(x.s1, o.L) / o.L * 100, 0)} %</td>`
          + (p.druh === 'stupne' ? `<td class="c">${i ? fmt(o.stupne[i].stupen, 1) + ' mm' : '–'}</td>` : `<td class="c ${x.prekryv >= 1.5 ? 'ok-t' : 'chyba-t'}">${x.prekryv >= 1.5 ? `rezerva ${fmt(x.prekryv, 0)} mm` : 'převalí se'}</td>`) + '</tr>').join('') + '</tbody>';
    } else tab.innerHTML = '';
    karta.innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div><b>${uhlyText()}</b> · výška <b>${fmt(o.vyska, 1)}</b> mm<br>${p.druh === 'rampa' ? `rampa <b>${fmt(o.Lr, 0)}</b> mm` : `položit <b>${fmt(c.polozit, 0)}</b> mm od spodní hrany`}`;
    if (model) {
      const kont = model.dily.concat(model.kalibrace).map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
      $('vSit').innerHTML = kont.map(({ d, k: s }) => box('Síť', s.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${s.trojuhelniku} trojúhelníků</span>`, s.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
        + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else $('vSit').innerHTML = '';
  }

  /* ---------- ergonomie a fyzika ---------- */
  const silaText = F => (Number.isFinite(F) ? `${fmt(F, F < 10 ? 2 : 1)} N` : 'nezvedne');
  function vypisFyziku() {
    const el = $('vFyzika'), tab = $('tabFyzika');
    if (!fyz || !fyz.ergo) { el.innerHTML = box('Fyzika', '–', 'opravte zadání'); tab.innerHTML = ''; $('ergoSvg').innerHTML = ''; return; }
    const e = fyz.ergo, iK = Math.min(fyz.polohy.length, p.nahled.poloha) - 1, r = fyz.polohy[iK];
    let h = box('Displej kolmo k pohledu', `${fmt(e.ideal, 0)}°`, `oči ${fmt(p.ergo.oci, 0)} mm nad stolem, ${fmt(p.ergo.vzdalenost, 0)} mm od telefonu`);
    h += box('Odchylka pohledu', `${fmt(Math.abs(e.odchylka), 0)}°`, Math.abs(e.odchylka) <= 15 ? 'díváte se skoro kolmo' : Math.abs(e.odchylka) <= 30 ? 'mírně šikmo – běžné u ležícího telefonu' : 'hodně šikmo', Math.abs(e.odchylka) <= 30 ? 'ok-t' : 'mez-t');
    h += box('Těžiště telefonu', `${fmt(r.rezerva, 0)} mm`, r.rezerva >= 0 ? 'před koncem opory' : 'za koncem opory – překlopí se', r.prevrz ? 'chyba-t' : r.rezerva < 10 ? 'mez-t' : 'ok-t');
    if (r.muPotreba !== undefined) {
      h += box('Spodní hrana na stole', `tření ${fmt(r.muPotreba, 2)}`, `potřeba (s třením o díl ${fmt(r.muZada, 2)}) · k dispozici ${fmt(r.muHrana, 2)}`, r.klouze ? 'chyba-t' : 'ok-t');
      h += box('Díl na stole', `tření ${fmt(r.muDilPotreba, 2)}`, `potřeba · ${o.noz ? 'gumové nožičky' : 'tištěný spodek'} ${fmt(r.muDil, 2)}`, r.posouvaSe ? 'mez-t' : 'ok-t');
    } else h += box('Sklouznutí', 'drží zarážka', `bez zarážky by telefon potřeboval tření ${fmt(r.klouzani.potreba, 2)} (o rampu ${fmt(r.klouzani.muZada, 2)})`);
    h += box('Klepnutí na horní okraj', silaText(r.Fklep), Number.isFinite(r.Fklep) ? 'tolik nadzvedne spodní hranu (ťuknutí ≈ 1 N)' : 'opora sahá ke konci telefonu', !Number.isFinite(r.Fklep) || r.Fklep >= 1.5 ? 'ok-t' : r.Fklep >= 0.5 ? 'mez-t' : 'chyba-t');
    h += box('Hmotnost dílu', `${fmt(e.mKlin * 1000, 0)} g`, model ? 'z modelu, výplň ~60 %' : 'odhad');
    el.innerHTML = h;
    tab.innerHTML = fyz.polohy.length > 1 ? '<thead><tr><th>Úhel</th><th class="c">Těžiště před oporou</th><th class="c">Tření hrany</th><th class="c">Tření dílu</th><th class="c">Klepnutí</th></tr></thead><tbody>'
      + fyz.polohy.map(x => `<tr><td>${fmt(x.uhel, 1)}°</td><td class="c ${x.prevrz ? 'chyba-t' : ''}">${fmt(x.rezerva, 0)} mm</td><td class="c ${x.klouze ? 'chyba-t' : ''}">${fmt(x.muPotreba, 2)} / ${fmt(x.muHrana, 2)}</td><td class="c ${x.posouvaSe ? 'mez-t' : ''}">${fmt(x.muDilPotreba, 2)} / ${fmt(x.muDil, 2)}</td><td class="c">${silaText(x.Fklep)}</td></tr>`).join('') + '</tbody>' : '';
    kresliErgo(r, e);
  }
  /** Schéma z boku: stůl, díl (profil), telefon, oko, směr pohledu a normála displeje. */
  function kresliErgo(r, e) {
    const sv = $('ergoSvg'), c = o.konfig[Math.min(o.konfig.length, p.nahled.poloha) - 1];
    const a = c.alfa, ca = Math.cos(a), sa = Math.sin(a), piv = c.C ? [c.C[0], c.C[1]] : [c.pivot, 0];
    const tel = [piv, [piv[0] + o.L * ca, piv[1] + o.L * sa], [piv[0] + o.L * ca - o.T * sa, piv[1] + o.L * sa + o.T * ca], [piv[0] - o.T * sa, piv[1] + o.T * ca]];
    const stred = [piv[0] + o.L / 2 * ca - o.T * sa, piv[1] + o.L / 2 * sa + o.T * ca];
    const oko = [stred[0] - p.ergo.vzdalenost, p.ergo.oci];
    const xs = [oko[0], ...tel.map(q => q[0]), o.x1 + (c.dx || 0)], x0 = Math.min(...xs) - 20, x1 = Math.max(...xs) + 20, z1 = Math.max(oko[1], ...tel.map(q => q[1])) + 20;
    const m = Math.min(500 / (x1 - x0), 170 / z1), X = x => 10 + (x - x0) * m, Z = z => 185 - z * m;
    const P = q => `${X(q[0]).toFixed(1)},${Z(q[1]).toFixed(1)}`;
    const prof = (p.druh === 'otocny' && model ? (() => { const cs = Math.cos(c.theta), sn = Math.sin(c.theta); return o.P.map(([x, z]) => { let xx = x * cs - z * sn; if (c.flip) xx = -xx; return [xx + c.dx, x * sn + z * cs + c.dz]; }); })() : o.P);
    const n = [-sa, ca], d = Math.min(120, z1 * 0.5);
    sv.innerHTML = `<line class="stul" x1="${X(x0)}" y1="${Z(0)}" x2="${X(x1)}" y2="${Z(0)}"/>`
      + `<polygon class="dil" points="${prof.map(P).join(' ')}"/><polygon class="tel" points="${tel.map(P).join(' ')}"/>`
      + `<line class="pohled" x1="${X(oko[0])}" y1="${Z(oko[1])}" x2="${X(stred[0])}" y2="${Z(stred[1])}"/>`
      + `<line class="normala" x1="${X(stred[0])}" y1="${Z(stred[1])}" x2="${X(stred[0] + n[0] * d)}" y2="${Z(stred[1] + n[1] * d)}"/>`
      + `<circle class="oko" cx="${X(oko[0])}" cy="${Z(oko[1])}" r="5"/>`
      + `<text x="${X(oko[0]) + 9}" y="${Z(oko[1]) + 4}">oko</text><text x="${X(stred[0] + n[0] * d) + 4}" y="${Z(stred[1] + n[1] * d)}">kolmice displeje</text>`
      + `<text x="${X(x0) + 4}" y="196">odchylka pohledu od kolmice ${fmt(Math.abs(e.odchylka), 0)}° · displej ${fmt(c.uhel, 1)}°, kolmo by byl ${fmt(e.ideal, 0)}°</text>`;
    void r;
  }
  function vypisTisk() {
    const mat = KLIN.MATERIALY[p.tisk.material];
    const rz = o.chyba ? [] : KLIN.rozmeryTisku(p, o);
    let h = box('Materiál', mat.nazev, p.protiskluz.povrch === 'tpu' && (p.druh === 'klinek' || p.druh === 'rampa') ? 'vložka z TPU 95A' : '');
    h += box('Poloha', o.poloha === 'bok' ? 'na boku' : 'spodkem dolů', o.poloha === 'bok' ? 'profil na podložce · otvory svisle' : 'otvory se stříškou 45°');
    if (rz.length) h += box('Na podložce', rz.map(r => `${fmt(r.x, 0)} × ${fmt(r.y, 0)}`).join(', ') + ' mm', `výška tisku ${rz.map(r => fmt(r.z, 0)).join(', ')} mm`);
    if (model) {
      const pr = model.dily.map(d => G3D.rozborTisku(d, p.tisk.uhel)), prev = pr.reduce((s, x) => s + x.previs, 0);
      h += box('Převisy', prev < 1 ? 'žádné' : `${fmt(prev, 0)} mm²`, `nad ${fmt(p.tisk.uhel, 0)}° od svislice`, prev < 25 ? 'ok-t' : 'mez-t');
    }
    h += box('Doporučení', '3 perimetry', 'výplň 15–25 %, žebra a písmo ≥ 2 stopy');
    $('vTisk').innerHTML = h;
  }

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = KLIN.kusovnik(p, model);
    $('kusovnik').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>`
      + r.map(x => {
        let roz = '';
        if (x.d) { const b = G3D.obal(x.d.poz); roz = `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}`; }
        return `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${roz}</td><td>${esc(x.pozn)}</td></tr>`;
      }).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl (rozměr v tiskové poloze), 🛒 = nakupovaný díl.</p>';
  }

  /* ---------- náhled ---------- */
  const kusy = () => G3D.tiskoveRozlozeni(model.dily, app.p.tisk.kusu, 6, Math.max(200, app.p.tisk.plochaX));
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model.kalibrace = KLIN.postav(wasm, app.p, { kalibrace: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'dily') nahled.nastav(model.sestava.filter(d => !d.kontext), { novyPohled });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || stavZobr.kontext), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if (r === 'kalibrace') zajistiKalibraci();
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_klinek_mobil_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of KLIN.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = KLIN.predvolba(v.id), a = app.p;
        // telefon, tření, ergonomie a tisk zůstávají uživatelovy (kromě předvoleb, které telefon nebo orientaci samy mění)
        if (!v.p.telefon) q.telefon = KLIN.kopie(a.telefon);
        else if (!v.p.telefon.model) q.telefon = Object.assign(KLIN.kopie(a.telefon), v.p.telefon);
        if (!v.p.telefon || !v.p.telefon.model) q.kamera = KLIN.kopie(a.kamera);
        q.treni = KLIN.kopie(a.treni); q.ergo = KLIN.kopie(a.ergo); q.tisk = KLIN.kopie(a.tisk); q.diry = a.diry;
        app.nahrad(q);
        nahled.pohled('iso');
      });
      $('seznamPredvoleb').appendChild(b);
    }
  }

  /* ---------- export ---------- */
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  function exportVse(co) {
    if (!lzeExport()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'klinek pod mobil - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Klínek'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], app.p.tisk.kusu, 6, 200), 'klinek pod mobil - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200), 'klinek pod mobil - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), mat = KLIN.MATERIALY[app.p.tisk.material];
    const kus = model ? KLIN.kusovnik(app.p, model).map(x => [x.nazev, x.ks, x.pozn]) : [];
    const g = model ? KLIN.odhadSlicer(model.dily, Object.assign({}, app.p, { tisk: Object.assign({}, app.p.tisk, { kusu: 1 }) })).g : 0;
    return KLIN_VYK.vykres(app.p, model ? model.o : KLIN.odvozene(app.p), {
      datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, kusovnik: kus, hmotnost: g, material: mat.nazev, profil: model ? model.profil : null, otvoru: model ? model.otvoru : 0,
    });
  }
  function kresliVykres() {
    if (o && o.chyba) { $('vykresNahled').innerHTML = `<p class="napoveda">${esc(o.chyba)}</p>`; return; }
    $('vykresNahled').innerHTML = KLIN_VYK.svg(vykresTed());
  }
  let pismoSlib = null;
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    if (pismoSlib) return pismoSlib;
    pismoSlib = new Promise(ok => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/LiberationSans-Regular.ttf.js';
      s.onload = () => ok((window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null);
      s.onerror = () => { pismoSlib = null; ok(null); };
      document.head.appendChild(s);
    });
    return pismoSlib;
  }
  async function vykresPdf() {
    if (o && o.chyba) { Dialog.chyba(o.chyba); return; }
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = KLIN_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Klínek' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => { if (o && o.chyba) { Dialog.chyba(o.chyba); return; } app.stahni(KLIN_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  /* kontrolní šablona 1:1 – obrys zad telefonu s fotoaparátem a kapsou */
  const sablonaTed = () => { const d = new Date(); return KLIN_VYK.sablona(app.p, model ? model.o : KLIN.odvozene(app.p), { nazev: app.p.nazev, datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}` }); };
  async function sablonaPdf() {
    if (o && o.chyba) { Dialog.chyba(o.chyba); return; }
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = KLIN_VYK.pdf(window.jspdf.jsPDF, sablonaTed(), { pismo, nazev: 'Kontrolní šablona 1:1' });
      app.stahni(doc.output('blob'), app.jmeno('_sablona.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const sablonaSvg = () => { if (o && o.chyba) { Dialog.chyba(o.chyba); return; } app.stahni(KLIN_VYK.svg(sablonaTed()), app.jmeno('_sablona.svg'), 'image/svg+xml'); };
  for (const id of ['btnSablonaPdf', 'btnSablonaPdf2']) $(id).addEventListener('click', sablonaPdf);
  $('btnSablonaSvg').addEventListener('click', sablonaSvg);
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tKontext', h => { stavZobr.kontext = h; zobraz(false); }, true);
  app.prepinac('tTisk', h => {
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    zobraz(true);
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.KLIN_UI = { sablonaTed, get p() { return app.p; }, get model() { return model; }, get nalezy() { return nalezy; }, get fyz() { return fyz; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim };
})();
