/* Držák telefonu na prsty – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro držák zvláštní: počet prstů (dlaždice), viditelnost polí, schéma profilu, souhrny, výsledky,
   síly a stabilita, kalibrace s „Nejlépe sedí č.“ → Použít, Kontrola s ověřenými opravami a „Opravit vše“, kusovník,
   výkres, export). Náhled = KNOF_NAHLED. Režimy náhledu: sestava (s průsvitným telefonem), tisk (na podložce), kalibrace. */
/* global I18N, DRZP, DRZP_STAVBA, DRZP_OPRAVY, DRZP_VYK, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const K = DRZP, fmt = K.fmt, N = K.NAZVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  // věta po větě: překlad sedí jen na celou šablonu, ne na slepené věty
  const vety = (...a) => a.filter(Boolean).map(tr).join(' ');
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', nalezy = [];
  const stavZobr = { rezim: 'sestava', telefon: true };
  const KLIC_KAL = 'webapp_drzak_na_prsty_kalibrace';
  const nejlepe = (() => { try { return JSON.parse(localStorage.getItem(KLIC_KAL)) || {}; } catch (e) { return {}; } })();
  const ulozKal = () => { try { localStorage.setItem(KLIC_KAL, JSON.stringify(nejlepe)); } catch (e) { /* plné úložiště – výběr se jen nezapamatuje */ } };
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });
  const KRYTI_TELEFONU = 0.35;

  /** Vše na podložku: držáky v zadaném počtu a pojistné kroužky na jednu soustavu. */
  function kusy() {
    const n = app.p.tisk.kusu, pj = model.pojistka, vse = [];
    for (let i = 0; i < n; i++) for (const d of model.dily) vse.push(Object.assign({}, d, { nazev: d.nazev + (n > 1 ? ` ${i + 1}` : '') }));
    if (pj) for (let i = 0; i < pj.ks; i++) vse.push(Object.assign({}, pj, { nazev: `${pj.nazev} ${i + 1}` }));
    return G3D.tiskoveRozlozeni(vse, 1, pj ? 5 : 8, app.p.tisk.podlozka);
  }
  /** Odhad tisku držáků i s pojistnými kroužky. */
  function odhad() {
    const a = K.odhadSlicer(model.dily, p), pj = model.pojistka;
    if (pj) { const b = K.odhadSlicer([pj], Object.assign({}, p, { tisk: Object.assign({}, p.tisk, { kusu: pj.ks }) })); for (const k of ['g', 'metru', 'minut', 'V']) a[k] += b[k]; a.minut = Math.round(a.minut); }
    return a;
  }
  const app = G3D.aplikace({
    typ: 'drzak_na_prsty', nazev: 'Držák telefonu na prsty', klic: 'webapp_drzak_na_prsty', soubor: 'drzak_na_prsty',
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('nacrt'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Držák'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', t: 'tTelefon' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  const moznosti = (sel, obj) => { sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); };
  moznosti($('f_material'), Object.fromEntries(Object.entries(K.MATERIALY).map(([k, m]) => [k, m.nazev])));
  moznosti($('f_vb'), Object.fromEntries(Object.entries(K.BARVY).map(([k, m]) => [k, m.nazev])));
  for (const t of K.TLOUSTKY) {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = `${tr(t.nazev)} ${fmt(t.t, 1)}`; b.title = tr('Typická hodnota – ověřte posuvkou nebo měrkou');
    b.addEventListener('click', () => { app.zmen(q => { q.telefon.tloustka = t.t; }); app.naplnFormular(); });
    $('rychlaTloustka').appendChild(b);
  }
  document.querySelectorAll('#paletaPrstu button').forEach(b => b.addEventListener('click', () => {
    const n = Number(b.dataset.prstu);
    if (n === app.p.prsty.pocet) return;
    app.zmen(q => { q.prsty.pocet = n; });
    app.naplnFormular();
  }));

  /** „v patě Ø 5, na patce 2 × Ø 3,4“ – stejné otvory pohromadě. */
  function popisMalych() {
    const sk = new Map(), f1 = x => fmt(x, 1);
    for (const m of o.male) { const k = m.druh + '|' + f1(2 * m.r); sk.set(k, (sk.get(k) || 0) + 1); }
    return [...sk].map(([k, n]) => { const [d, r] = k.split('|'); return `${tr(N.male[d] || d)} ${n > 1 ? n + ' × ' : ''}Ø ${r}`; }).join(', ');
  }
  function viditelnost() {
    p = app.p;
    o = K.odvozene(p);
    const vic = p.prsty.pocet > 1;
    document.querySelectorAll('[data-vic-prstu],[data-male],[data-hrana],[data-rezim-pole],[data-soustava],[data-pojistky],[data-operka],[data-odlehceni]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.vicPrstu && !vic) vid = false;
      if (d.male && (!p.male[d.male] || (d.male === 'mezi' && !vic))) vid = false;
      if (d.hrana && p.hrany.druh === 'ostra') vid = false;
      if (d.rezimPole && d.rezimPole !== p.pata.rezim) vid = false;
      if (d.soustava && p.soustava.kusu < 2) vid = false;
      if (d.pojistky && (p.soustava.kusu < 2 || !p.soustava.pojistky)) vid = false;
      if (d.operka && !p.operka.zapnuto) vid = false;
      if (d.odlehceni && !p.odlehceni.zapnuto) vid = false;
      el.hidden = !vid;
    });
    document.querySelectorAll('#paletaPrstu button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.prstu) === p.prsty.pocet)));
    const f1 = x => fmt(x, 1), D = K.prumery(p);
    $('napPrsty').textContent = vety(
      vic ? `Otvory Ø ${D.map(f1).join(' / ')} mm, kroužky Ø ${o.R.map(r => f1(2 * r)).join(' / ')} mm.` : `Otvor Ø ${f1(D[0])} mm, kroužek Ø ${f1(2 * o.R[0])} mm.`,
      K.oporaTelefonu(p, o).oCo === 'operka' ? 'Telefon se opírá o opěrku.' : `Telefon se opírá o ${o.telefon.oporou === 'krk' ? 'krk' : o.telefon.oporou === 'ouško' ? 'ouško' : 'kroužek'}.`,
      `Sloupek je vysoký ${f1(o.vyskaSloupku)} mm.`);
    const nm = o.male.length, nv = o.vynechane.length;
    $('napMale').textContent = vety(nm ? `Umístěno ${nm} – ${popisMalych()}.` : 'Žádný malý otvor.',
      nv ? `Vynechané (nevejdou se): ${nv} – viz Kontrola.` : '');
    $('napDeska').textContent = vety(`Hrany se zaoblí ${fmt(o.rHran, 2)} mm (nejvýš polovina nejtenčí stěny).`,
      p.pata.sirka > p.deska.tloustka ? `Patka je široká ${f1(p.pata.sirka)} mm (deska ${f1(p.deska.tloustka)} mm).` : '');
    const kanal = p.telefon.tloustka + p.telefon.vule;
    $('napTelefon').textContent = vety(`Kanál háčku je ${fmt(kanal, 2)} mm (telefon ${fmt(p.telefon.tloustka, 2)} + vůle ${fmt(p.telefon.vule, 2)}).`,
      'Rychlá volba tloušťky je jen typická – změřte posuvkou nebo měrkou.');
    const lz = K.nalezato(p, o), dl = p.telefon.poloha === 'sirka' ? 'široký' : 'dlouhý';
    $('napNaStole').textContent = !lz.lze ? tr('Naležato se tenhle tvar nehodí – na stůl by nedosáhl žádný telefon.') : vety(`Naležato je tvar vhodný pro telefon ${dl} aspoň ${fmt(Math.ceil(lz.minDelka), 0)} mm.`,
      lz.ok ? `Váš má ${f1(lz.L)} mm – stojí na své hraně a na patě držáku, displej ${f1(lz.displej)}° od stolu.`
        : `Váš má ${f1(lz.L)} mm – hrana by visela ${f1(lz.visi)} mm nad stolem a držák by se kolíbal přes kroužek.`);
    const aL = lz.ok ? null : K.alfaNalezato(p, lz.L - 1, o.alfa);
    if (!lz.ok && aL === null) $('napNaStole').textContent += ' ' + tr('Samotný úhel α nepomůže – zmenšete kroužky, jejich počet nebo odstup od patky.');
    $('btnNaStole').hidden = aL === null; if (aL !== null) $('btnNaStole').textContent = tr(`Nastavit úhel α ${f1(aL)}°`);
    const rz = o.rezimDelka;
    $('napUhel').textContent = p.pata.rezim === 'delka'
      ? (rz && rz.lze ? vety(`Pro délku patky ${f1(p.pata.delka)} mm vychází úhel α ${f1(o.alfa)}°.`) : vety(`Délka patky jde jen ${f1(rz ? rz.min : 0)}–${f1(rz ? rz.max : 0)} mm.`))
      : vety(`Pro úhel α ${f1(o.alfa)}° vychází délka patky ${f1(o.delkaPatky)} mm.`);
    $('napOperka').textContent = o.operka ? (o.operka.body ? vety(`Opěrka ${f1(o.operka.sirka)} × ${f1(o.operka.vyska)} mm, nahoře ${f1(o.operka.hornaSirka)} mm.`, 'Čelo leží v rovině zad telefonu – telefon se o ni opře i dole.') : tr('Opěrka se nevejde – viz Kontrola.'))
      : tr('Blok na patce, o který se telefon opře zády i dole – hodí se, když držák leží na stole jako klínek.');
    $('napHak').textContent = vety(`Lem ${f1(o.hak.Llem)} mm nad dnem kanálu.`,
      o.hak.presah > 0.05 ? `Zobáček přesahuje přes čelo telefonu o ${fmt(o.hak.presah, 2)} mm – telefon se zasune z boku.` : 'Bez zobáčku – telefon se vloží shora.');
    const mz = K.mezeraUOka(p, o);
    $('napMezera').textContent = !(mz.m > 0) ? tr('Mezera u kroužku 0 = telefon leží přímo na kroužku. Větší odsune drážku, aby bylo u oka místo na prst.')
      : mz.zbyva > 0 ? vety(`Mezera u kroužku ${f1(mz.m)} mm, po opření telefonu o opěrku a lem zbyde asi ${f1(mz.zbyva)} mm.`, 'Víc jí zbyde s vyšší opěrkou nebo menší vůlí kanálu.')
        : tr('Bez opěrky se telefon zakloní až na kroužek a mezera zmizí – zapněte Opěrku pod telefonem.');
    const so = K.soustava(p, o);
    $('napSoustava').textContent = so
      ? vety(`Držáků v soustavě: ${so.kusu}, rozpětí ${f1(so.rozpeti)} mm.`,
        so.otvory.length ? `Špejle: ${so.otvory.length} ks Ø ${f1(p.soustava.spejle)} × ${fmt(so.delkaSpejle, 0)} mm.` : 'Chybí otvory na špejle – zapněte otvory na patce.',
        so.pojistky ? `Z obou stran každého držáku nacvakněte pojistný kroužek (${so.pojistky.ks} ks, tisknou se s držáky) – bez lepidla a jde to rozebrat.` : 'Držáky navlékněte na špejle, srovnejte na rozestup a konce špejlí zajistěte kapkou lepidla.', so.pojistky ? 'Správné sevření ověřte předem zkušebními kroužky v záložce Kalibrace.' : '')
      : vety('Jeden samostatný držák.', 'Pro tablet nastavte 2–3 držáky – spojí se špejlemi přes malé otvory.');
    const nap = K.rozvrhNapisu(p, o);
    $('napNapis').textContent = !nap ? tr('Velká písmena bez diakritiky, číslice a , . : -')
      : nap.nevejde ? tr(`Nápis „${nap.text}“ se nevejde.`) : vety(`Nápis „${nap.text}“ písmem ${f1(nap.h)} mm.`, 'Velká písmena bez diakritiky, číslice a , . : -');
    const od = K.odlehceni(p, o);
    $('napOdlehceni').textContent = !p.odlehceni.zapnuto ? tr('Kruhové otvory tam, kde ušetří materiál a díl zůstane dost pevný.')
      : od.pocet ? vety(`Otvorů: ${od.pocet}, Ø ${f1(od.od)}–${f1(od.do)} mm, úspora asi ${f1(od.uspora)} g na držák.`, od.sila ? `Kvůli pevnosti vynecháno: ${od.sila}.` : '')
        : tr(od.sila ? 'Každý otvor by díl příliš oslabil – zůstává plný.' : 'Žádný otvor by nic neušetřil – díl zůstává plný.');
    kresliSchema();
  }
  /** Malé schéma profilu (obrys, kroužky, otvory a telefon čárkovaně) – osa y nahoru. */
  function kresliSchema() {
    const sv = $('profilSchema'), A = K.nastroje2D, tel = o.telefon;
    const vrch = A.pridej(tel.P, tel.uv, Math.min(tel.L, A.sk(A.odeber(tel.S, tel.P), tel.uv) + 25));
    const tel4 = [tel.P, A.pridej(tel.P, tel.nv, tel.t), A.pridej(A.pridej(tel.P, tel.nv, tel.t), tel.uv, A.sk(A.odeber(vrch, tel.P), tel.uv)), vrch];
    const vse = [...o.obrys, ...o.kruhy.flatMap(k => k.body), ...(o.ousko ? o.ousko.body : []), ...(o.operka && o.operka.body ? o.operka.body : []), ...tel4];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of vse) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    const s = Math.min(290 / (x1 - x0), 140 / (y1 - y0)), ox = 5 + (290 - (x1 - x0) * s) / 2, oy = 5;
    const P = q => `${(ox + (q[0] - x0) * s).toFixed(1)},${(oy + (y1 - q[1]) * s).toFixed(1)}`;
    const pl = (b, cl) => `<polygon class="${cl}" points="${b.map(P).join(' ')}"/>`;
    let h = o.kruhy.map(k => pl(k.body, 'telo')).join('') + (o.ousko ? pl(o.ousko.body, 'telo') : '') + pl(o.obrys, 'telo') + (o.operka && o.operka.body ? pl(o.operka.body, 'telo') : '');
    h += o.diry.concat(o.male, o.odlehceni).map(d => pl(d.body, 'dira')).join('');
    h += pl(tel4, 'tel');
    const Pp = P(tel.P).split(',');
    h += `<text x="${(+Pp[0] + 6).toFixed(1)}" y="${(+Pp[1] - 14).toFixed(1)}">α ${fmt(o.alfa, 1)}°</text>`;
    sv.innerHTML = h;
  }

  /* ---------- přepočet ---------- */
  let klicKal = '', casovacOprav = 0;
  function prepocitej() {
    p = app.p;
    // výběr „Nejlépe sedí č.“ patří k řadě hodnot – po změně rozsahu kalibrace by ukazoval na jiné číslo
    const kk = JSON.stringify(p.kalibrace);
    if (klicKal && kk !== klicKal) { for (const k of Object.keys(nejlepe)) delete nejlepe[k]; ulozKal(); }
    klicKal = kk;
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = K.kontroly(p);
    o = K.odvozene(p);
    model = null; chybaStavby = chybaJadra;
    if (wasm) {
      try {
        model = K.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' });
        for (const d of model.sestava) if (d.kontext && !d.spejle) d.kryti = KRYTI_TELEFONU;
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    // neověřené opravy z kontrol se nenabízejí – ověřené doplní DRZP_OPRAVY (krátce po změně, ať psaní nezdržuje)
    const modelH = model ? DRZP_STAVBA.kontrolyModelu(p, model).map(h => Object.assign(h, { model: true })) : [];
    nalezy = H.map(h => Object.assign({}, h, { oprava: h.uroven === 'info' ? h.oprava : undefined })).concat(modelH);
    vypisKontrolu(nalezy);
    clearTimeout(casovacOprav);
    const pro = JSON.stringify(p);
    casovacOprav = setTimeout(() => {
      if (JSON.stringify(app.p) !== pro) return;
      const H2 = DRZP_OPRAVY.doplnOpravy(app.p, H.map(h => Object.assign({}, h)));
      nalezy = H2.concat(modelH);
      vypisKontrolu(nalezy);
    }, 120);
    souhrny(); vypisVysledky(); vypisSily(); vypisKalibraci(); vypisTisk(); vypisKusovnik();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function vypisKontrolu(H) {
    const chyby = H.some(h => h.uroven === 'chyba');
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxTelo', 'boxTelefon'] });
    $('btnOpravitVse').disabled = !H.some(h => h.uroven !== 'info' && !h.model);
  }

  /* ---------- souhrny a výsledky ---------- */
  function souhrny() {
    const D = K.prumery(p), f1 = x => fmt(x, 1);
    TrubkyGui.souhrn('sPrsty', `${p.prsty.pocet} × Ø ${D.map(f1).join('/')} · ${tr(N.hrbet[p.hrbet.tvar])}`, true);
    TrubkyGui.souhrn('sMale', o.male.length ? `${o.male.length} × Ø ${[...new Set(o.male.map(m => f1(2 * m.r)))].join('/')}` + (o.vynechane.length ? ` · ${tr('vynecháno')} ${o.vynechane.length}` : '') : tr('bez'), o.male.length > 0);
    TrubkyGui.souhrn('sDeska', `T ${f1(p.deska.tloustka)} · ${tr(N.hrany[p.hrany.druh])}` + (p.hrany.druh !== 'ostra' ? ` ${fmt(o.rHran, 1)}` : ''), true);
    TrubkyGui.souhrn('sTelefon', `${f1(p.telefon.tloustka)} + ${fmt(p.telefon.vule, 2)} mm · ${tr(N.poloha[p.telefon.poloha])}`, true);
    TrubkyGui.souhrn('sOdlehceni', o.odlehceni.length ? `${o.odlehceni.length} × · −${f1(K.odlehceni(p, o).uspora)} g` : tr('bez'), o.odlehceni.length > 0);
    TrubkyGui.souhrn('sUhel', `α ${f1(o.alfa)}° · ${tr('patka')} ${f1(o.delkaPatky)} mm`, true);
    TrubkyGui.souhrn('sHak', `${tr('lem')} ${f1(o.hak.Llem)} × ${f1(p.hak.tloustka)}` + (o.hak.presah > 0.05 ? ` · ${tr('zobáček')} ${fmt(o.hak.presah, 1)}` : ''), true);
    const nap = K.rozvrhNapisu(p, o);
    TrubkyGui.souhrn('sSoustava', p.soustava.kusu > 1 ? `${p.soustava.kusu} × ${tr('po')} ${f1(p.soustava.rozestup)} mm` : tr('jeden držák'), p.soustava.kusu > 1);
    TrubkyGui.souhrn('sNapis', nap ? `„${nap.text}“ ${tr(N.kde[p.napis.kde])}` : tr('bez'), !!nap);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), D = K.prumery(p), f1 = x => fmt(x, 1);
    let h = box('Úhel α', `${f1(o.alfa)}°`, p.pata.rezim === 'delka' ? 'dopočtený z délky patky' : 'záda telefonu – hřbet');
    h += box('Délka patky', `${f1(o.delkaPatky)} mm`, `úhel patky γ ${fmt(p.pata.uhel, 0)}°`);
    h += box('Otvory pro prsty', `${p.prsty.pocet} × Ø ${D.map(f1).join(' / ')}`, `lem ${f1(p.prsty.lem)} mm`);
    h += box('Kanál háčku', `${fmt(p.telefon.tloustka + p.telefon.vule, 2)} mm`, `telefon ${fmt(p.telefon.tloustka, 2)} + vůle ${fmt(p.telefon.vule, 2)}`);
    const so = K.soustava(p, o);
    if (so) h += box('Soustava', `${so.kusu} × ${tr('držák')}`, `rozpětí ${f1(so.rozpeti)} mm · špejle ${so.otvory.length} × ${fmt(so.delkaSpejle, 0)} mm`, so.otvory.length ? 'ok-t' : 'chyba-t');
    const lz = K.nalezato(p, o);
    h += box('Naležato na stole', lz.lze ? `od ${fmt(Math.ceil(lz.minDelka), 0)} mm` : 'nejde', lz.ok ? 'nejmenší délka telefonu – váš stačí' : lz.lze ? `telefonu ${f1(lz.L)} mm chybí ${f1(lz.chybi)} mm – kolíbá se` : 'na stůl nedosáhne žádný telefon', lz.ok ? 'ok-t' : 'mez-t');
    h += box('Malé otvory', `${o.male.length}`, o.vynechane.length ? `vynecháno ${o.vynechane.length}` : 'všechny zapnuté se vešly', o.vynechane.length ? 'mez-t' : 'ok-t');
    if (model) {
      const mat = K.MATERIALY[p.tisk.material];
      const V = model.dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu + (model.pojistka ? model.pojistka.objem * model.pojistka.ks : 0), od = odhad();
      const q = G3D.obal(model.dily[0].poz);
      h += box('Rozměry dílu', `${f1(q[3] - q[0])} × ${f1(q[4] - q[1])} × ${f1(q[5] - q[2])} mm`, 'v tiskové poloze');
      h += box('Objem', `${fmt(V / 1000, 2)} cm³`, `kusů: ${p.tisk.kusu}`);
      h += box('Hmotnost', `${f1(od.g)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} %`);
      h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
      h += box('Doba tisku', `≈ ${cas(od.minut)}`, 'hrubý odhad');
    } else h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
    el.innerHTML = h;
    karta.innerHTML = `<div class="titul">${esc(tr('Držák na prsty'))}</div>`
      + `<span>α</span> <b>${f1(o.alfa)}°</b> · <span>${esc(tr('patka'))}</span> <b>${f1(o.delkaPatky)}</b> mm<br>`
      + `<span>${esc(tr('prsty'))}</span> <b>${p.prsty.pocet} × Ø ${D.map(f1).join('/')}</b> mm<br>`
      + `<span>${esc(tr('kanál'))}</span> <b>${fmt(p.telefon.tloustka + p.telefon.vule, 2)}</b> mm`;
    if (model) {
      const kont = model.dily.concat(model.pojistka || [], model.kalibrace).map(d => ({ d, s: KRAB.kontrolaSite(d.poz, d.idx), r: G3D.rozborTisku(d, p.tisk.uhel) }));
      $('vSit').innerHTML = kont.map(({ d, s, r }) => {
        const dobra = s.uzavrena && d.teles === 1;
        return box(d.nazev, dobra ? '✔ těsná síť' : '✖ netěsná', [`${s.trojuhelniku} trojúhelníků`, `převis ${fmt(r.previs, 1)} mm²`].map(tr).join(' · '), dobra && r.previs < 1 ? 'ok-t' : 'chyba-t');
      }).join('') + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else $('vSit').innerHTML = '';
  }
  function vypisSily() {
    const f = K.fyzika(p, o), el = $('vSily'), s = f.stul, f1 = x => fmt(x, 1);
    const tridaK = k => (k >= 2 ? 'ok-t' : k >= 1 ? 'mez-t' : 'chyba-t');
    let h = box('Hmotnost', `${f1(f.hmotnostDrzaku)} g + ${fmt(f.hmotnostTelefonu, 0)} g`, 'držák (odhad) + telefon');
    if (f.kusu > 1) h += box('Na jeden držák', `${fmt(f.naDrzak, 0)} g`, `soustava ${f.kusu} držáků – síly níže počítají s tímto dílem`);
    h += box('Stojánek na stole', s.stoji ? 'stojí' : 'převrhne se', s.stoji ? `rezerva dozadu ${f1(s.vzad)} mm, dopředu ${f1(s.vpred)} mm` : 'těžiště je mimo patku', s.stoji ? (Math.min(s.vzad, s.vpred) > 5 ? 'ok-t' : 'mez-t') : 'chyba-t');
    h += box('Do strany', `${f1(s.bok)}°`, `náklon, při kterém se převáží · opora ${f1(s.sirkaOpory)} mm`, s.bok > 8 ? 'ok-t' : 'mez-t');
    if (s.stoji) h += box('Náklon stolu', `${f1(Math.min(s.naklonStoluVzad, s.naklonStoluVpred))}°`, `dozadu ${f1(s.naklonStoluVzad)}°, dopředu ${f1(s.naklonStoluVpred)}°`, Math.min(s.naklonStoluVzad, s.naklonStoluVpred) > 8 ? 'ok-t' : 'mez-t');
    h += box('Displej na stole', `${f1(s.odStolu)}°`, 'od desky stolu');
    const lz = K.nalezato(p, o);
    h += box('Naležato na stole', lz.ok ? 'nekolíbá se' : 'kolíbá se', lz.ok ? `stojí na hraně telefonu a patě, rozvor ${f1(lz.rozvor)} mm · displej ${f1(lz.displej)}°` : lz.lze ? `telefon nedosáhne na stůl, chybí ${f1(lz.chybi)} mm` : 'na stůl nedosáhne žádný telefon', lz.ok ? 'ok-t' : 'mez-t');
    h += box('V ruce', `${fmt(f.ruka.moment, 0)} N·mm`, `tíha ${fmt(f.ruka.sila, 2)} N na rameni ${f1(f.ruka.rameno)} mm`);
    for (const x of f.polozky) h += box(x.nazev, `${f1(x.sigma)} MPa`, `bezpečnost ${f1(Math.min(x.k, 99))}× · ráz ${f1(Math.min(x.kRaz, 99))}× · ${esc(tr(x.pozn))}`, tridaK(x.kRaz));
    h += box('Průhyb lemu', `${fmt(f.pruhybLemu, 2)} mm`, `pod tíhou telefonu (${K.MATERIALY[p.tisk.material].nazev})`, f.pruhybLemu < 0.3 ? 'ok-t' : 'mez-t');
    if (f.nejslabsi) h += box('Nejslabší místo', esc(tr(f.nejslabsi.nazev)), `bezpečnost ${f1(Math.min(f.nejslabsi.k, 99))}×`, tridaK(f.nejslabsi.kRaz));
    el.innerHTML = h;
    // telefon na výšku × na šířku vedle sebe
    const R = K.polohy(p), bunka = (x, cl) => `<td class="c ${cl || ''}">${esc(x)}</td>`, ted = p.telefon.poloha;
    const radek = (nazev, f2) => `<tr><td>${esc(tr(nazev))}</td>${R.map(f2).join('')}</tr>`;
    const tri = (x, dobre) => (x >= dobre ? 'ok-t' : x > 0 ? 'mez-t' : 'chyba-t');
    $('vPolohy').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>${esc(tr('Stojánek na stole'))}</th>${R.map(r => `<th class="c">${esc(tr(N.poloha[r.poloha]))}${r.poloha === ted ? ' ✓' : ''}</th>`).join('')}</tr></thead><tbody>`
      + radek('Telefon v držáku', r => bunka(`${fmt(r.L, 0)} × ${fmt(r.W, 0)} mm`))
      + radek('Opírá se o', r => bunka(tr(r.opora.oCo === 'operka' ? 'opěrku' : r.opora.dost ? 'kroužek' : 'nic – je krátký'), r.opora.dost ? 'ok-t' : 'chyba-t'))
      + radek('Náklon dozadu', r => bunka(r.stul.stoji ? `${f1(r.stul.naklonStoluVzad)}°` : tr('převrhne se'), r.stul.stoji ? tri(r.stul.naklonStoluVzad, 8) : 'chyba-t'))
      + radek('Náklon dopředu', r => bunka(r.stul.stoji ? `${f1(r.stul.naklonStoluVpred)}°` : tr('převrhne se'), r.stul.stoji ? tri(r.stul.naklonStoluVpred, 8) : 'chyba-t'))
      + radek('Naležato: nejmenší délka', r => bunka(r.lezi.lze ? `${fmt(Math.ceil(r.lezi.minDelka), 0)} mm` : tr('nejde'), r.lezi.ok ? 'ok-t' : 'mez-t'))
      + radek('Náklon do strany', r => bunka(`${f1(r.stul.bok)}°`, tri(r.stul.bok, 8)))
      + '</tbody></table></div>';
  }

  /* ---------- kalibrace ---------- */
  function vypisKalibraci() {
    const R = K.kalibrace(p), el = $('kalRady');
    el.innerHTML = R.map(r => {
      const nej = nejlepe[r.id] || 0, akt = K.vezmi(p, r.pole);
      const stav = (r.id === 'prsty' ? tr(`nyní průměr ${fmt(akt, 2)} mm`) : r.id === 'spejle' ? tr(`nyní sevření ${fmt(akt, 2)} mm`) : tr(`nyní tloušťka ${fmt(akt, 2)} mm`)) + (nej ? ` → ${fmt(r.hodnoty[nej - 1], 2)} mm` : '');
      return `<div class="kal-rada" data-rada="${r.id}"><h4>${esc(tr(r.nazev))}</h4><div class="napoveda">${esc(tr(r.navod))}</div>`
        + `<div class="hodnoty">${r.hodnoty.map((x, i) => `<span class="${nej === i + 1 ? 'vybrano' : ''}">${i + 1}: ${fmt(x, 2)}</span>`).join('')}<span>${esc(tr(r.jednotka))}</span></div>`
        + `<div class="radek"><label>${esc(tr('Nejlépe sedí č.'))} <select data-kalr="${r.id}" aria-label="${esc(tr('Nejlépe sedí'))} – ${esc(tr(r.nazev))}"><option value="0">–</option>${r.hodnoty.map((_, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalp="${r.id}"${nej ? '' : ' disabled'}>✔ ${esc(tr('Použít'))}</button><span class="napoveda">${esc(stav)}</span></div></div>`;
    }).join('');
    el.querySelectorAll('[data-kalr]').forEach(s => s.addEventListener('change', () => { nejlepe[s.dataset.kalr] = Number(s.value); ulozKal(); vypisKalibraci(); }));
    el.querySelectorAll('[data-kalp]').forEach(b => b.addEventListener('click', () => {
      const r = K.kalibrace(app.p).find(x => x.id === b.dataset.kalp), i = nejlepe[r.id];
      if (!i) return;
      const h = r.hodnoty[i - 1];
      app.zmen(q => K.poloz(q, r.pole, h));
      app.naplnFormular();
      Dialog.info(r.id === 'prsty' ? `Nastaven průměr otvoru ${fmt(h, 2)} mm (kroužek č. ${i}). Vrátíte ho tlačítkem Zpět.` : r.id === 'spejle' ? `Nastaveno sevření kroužku ${fmt(h, 2)} mm (kroužek č. ${i}). Vrátíte ho tlačítkem Zpět.` : `Nastavena tloušťka telefonu ${fmt(h, 2)} mm (měrka č. ${i}). Vrátíte ji tlačítkem Zpět.`);
    }));
  }

  function vypisTisk() {
    const mat = K.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, p.tisk.material === 'tpu' ? 'na držák příliš měkké' : 'PETG houževnatější, PLA tužší', p.tisk.material === 'tpu' ? 'mez-t' : 'ok-t');
    if (model) {
      const pr = model.dily.map(d => G3D.rozborTisku(d, p.tisk.uhel)), prev = pr.reduce((s, x) => s + x.previs, 0), most = pr.reduce((s, x) => s + x.most, 0);
      h += box('Převisy', prev < 1 ? 'žádné' : `${fmt(prev, 0)} mm²`, most > 1 ? `mosty ${fmt(most, 0)} mm²` : `nad ${fmt(p.tisk.uhel, 0)}° od svislice`, prev < 1 ? 'ok-t' : 'mez-t');
      const q = G3D.obal(model.dily[0].poz), dl = Math.max(q[3] - q[0], q[4] - q[1]);
      h += box('Podložka', `${fmt(dl, 0)} / ${fmt(p.tisk.podlozka, 0)} mm`, 'nejdelší strana dílu', dl <= p.tisk.podlozka ? 'ok-t' : 'chyba-t');
      h += box('Výška tisku', `${fmt(q[5] - q[2], 1)} mm`, `${Math.round((q[5] - q[2]) / p.tisk.vrstva)} vrstev po ${fmt(p.tisk.vrstva, 2)} mm`);
    }
    $('vTisk').innerHTML = h;
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = `<p class="napoveda">${esc(tr('Kusovník se ukáže po sestavení modelu.'))}</p>`; return; }
    const r = K.kusovnik(p, model);
    $('kusovnik').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>`
      + r.map(x => {
        const b = x.d ? G3D.obal(x.d.poz) : null, roz = b ? `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}` : x.rozmer;
        return `<tr class="${x.druh}"><td>${esc(tr(x.nazev))}</td><td class="c">${x.ks}</td><td class="c">${roz}</td><td>${esc(tr(x.pozn))}</td></tr>`;
      }).join('') + `</tbody></table></div><p class="napoveda">${esc(tr('🖨 = tištěný díl (rozměr v tiskové poloze), 🎯 = kalibrační díl (jen když je náhled v režimu Kalibrace).'))}</p>`;
  }

  /* ---------- Kontrola: Opravit vše ---------- */
  $('btnOpravitVse').addEventListener('click', () => {
    $('stavOprav').textContent = tr('Opravuji…');
    setTimeout(() => {
      const R = DRZP_OPRAVY.opravVse(app.p);
      if (R.kroky.length) app.nahrad(R.p);
      $('souhrnOprav').innerHTML = R.kroky.length
        ? `<div class="souhrn-oprav">${esc(tr('Provedené opravy (vrátíte je Zpět ↶)'))}:<ol>${R.kroky.map(k => `<li>${esc(tr(k.nalez))} → <b>${esc(tr(k.oprava.text))}</b></li>`).join('')}</ol>${R.zbyva.length ? `<div>${esc(tr(`Zbývá bez automatické opravy: ${R.zbyva.length}`))}</div>` : ''}</div>`
        : `<div class="souhrn-oprav">${esc(tr('Nic k automatické opravě.'))}</div>`;
      $('stavOprav').textContent = R.zbyva.length ? tr(`zbývá ${R.zbyva.length}`) : tr('vše opraveno');
      souhrnPro = JSON.stringify(app.p);
    }, 20);
  });
  // souhrn oprav patří k zadání, pro které vznikl – po další změně zmizí
  let souhrnPro = null;
  document.addEventListener('input', () => setTimeout(() => { if (souhrnPro && souhrnPro !== JSON.stringify(app.p)) { souhrnPro = null; $('souhrnOprav').innerHTML = ''; $('stavOprav').textContent = ''; } }, 0));

  /* ---------- náhled ---------- */
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model.kalibrace = K.postav(wasm, app.p, { kalibrace: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační díly nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    const r = stavZobr.rezim;
    $('nakres').hidden = r !== 'nakres'; $('karta3d').hidden = r === 'nakres'; document.querySelector('.nahled-tip').hidden = r === 'nakres';
    if (r === 'nakres') { $('legPrevisy').hidden = true; nakres.kresli(); return; }
    if (!model) { nahled.nastav(null); return; }
    if (r === 'stul') { nahled.nastav(DRZP_STAVBA.naStul(p, model).filter(d => !d.kontext || d.spejle || d.stul || stavZobr.telefon), { novyPohled }); $('legPrevisy').hidden = true; return; }
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 6, p.tisk.podlozka) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || d.spejle || stavZobr.telefon), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if (r === 'kalibrace') { zajistiKalibraci(); vypisKusovnik(); vypisVysledky(); }
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  const nakres = DRZP_NAKRES.vytvor($('nakres'), { projekt: () => app.p, tr,
    uloz: (q, slouceni) => { app.zmen(x => { Object.keys(x).forEach(k => delete x[k]); Object.assign(x, K.kopie(q)); }, slouceni); app.naplnFormular(); } });
  document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('btnNaStole').addEventListener('click', () => {
    const a = K.alfaNalezato(app.p, o.telefon.L - 1, o.alfa);
    if (a === null) return;
    app.zmen(q => { q.telefon.naStole = true; if (q.pata.rezim === 'delka') q.pata.delka = Math.ceil(K.geometrie(q, { alfa: a, lehka: true }).delkaPatky * 10) / 10; else q.uhel = a; });
    app.naplnFormular();
  });
  $('f_tns').addEventListener('change', e => nastavRezim(e.target.checked ? 'stul' : 'sestava'));
  $('btnKalNahled').addEventListener('click', () => nastavRezim('kalibrace'));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_drzak_na_prsty_gui', pohled: j => nahled.pohled(j) });
  let pred = null;   // telefon a počet kusů uživatele, než je přepsala předvolba (tablet, odolný obal…)
  for (const v of K.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => {
      // předvolba mění tvar: vůle (z kalibrace), tisk, rozsah kalibrace a barva zůstanou; telefon jen když ho předvolba určuje
      const q = K.predvolba(v.id), a = app.p;
      const otisk = x => JSON.stringify([Object.assign({}, x.telefon, { vule: 0 }), x.tisk.kusu]);
      // hodnoty z minulé předvolby, které uživatel nezměnil, se vrátí na jeho původní
      const zaklad = pred && pred.otisk === otisk(a) ? pred : { telefon: K.kopie(a.telefon), kusu: a.tisk.kusu };
      q.telefon = Object.assign(K.kopie(zaklad.telefon), v.p.telefon || {}, { vule: a.telefon.vule });
      q.tisk = Object.assign(K.kopie(a.tisk), { kusu: v.p.tisk && v.p.tisk.kusu ? v.p.tisk.kusu : zaklad.kusu });
      q.kalibrace = K.kopie(a.kalibrace); q.vzhled = K.kopie(a.vzhled);
      if (!K.PREDVOLBY.some(x => K.predvolba(x.id).nazev === a.nazev)) q.nazev = a.nazev;
      const nova = K.normalizuj(q).p;
      pred = { telefon: zaklad.telefon, kusu: zaklad.kusu, otisk: otisk(nova) };
      app.nahrad(nova);
      if (stavZobr.rezim === 'kalibrace') nastavRezim('sestava');
      nahled.pohled('iso');
    });
    $('seznamPredvoleb').appendChild(b);
  }

  /* ---------- export ---------- */
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  function exportVse(co) {
    if (!lzeExport()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'drzak na prsty - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Držák'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportKalibrace(co) {
    if (!lzeExport() || !zajistiKalibraci()) return;
    const dily = G3D.tiskoveRozlozeni(model.kalibrace, 1, 6, app.p.tisk.podlozka);
    if (co === '3mf') app.stahni(KRAB.soubor3mf(dily, 'Kalibrace – držák na prsty'), app.jmeno('_kalibrace.3mf'), 'model/3mf');
    else app.stahni(KRAB.stlBinarni(dily, 'drzak na prsty - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', () => exportKalibrace('stl'));
  $('btnKalibrace3mf').addEventListener('click', () => exportKalibrace('3mf'));
  $('btnKalibrace2').addEventListener('click', () => exportKalibrace('stl'));

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), mat = K.MATERIALY[app.p.tisk.material];
    let profil = null;
    if (wasm) { try { profil = K.postav(wasm, app.p, { pohledy: true }).profil; } catch (e) { /* výkres z obrysu jádra */ } }
    const kus = model ? K.kusovnik(app.p, model).filter(x => x.druh === 'tisk').map(x => [x.nazev, x.ks, x.pozn]) : [];
    const g = model ? K.odhadSlicer(model.dily, Object.assign({}, app.p, { tisk: Object.assign({}, app.p.tisk, { kusu: 1 }) })).g : 0;
    return DRZP_VYK.vykres(app.p, K.odvozene(app.p), { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, profil, kusovnik: kus, hmotnost: g, material: mat.nazev });
  }
  function sablonaTed() {
    let profil = null;
    if (wasm) { try { profil = K.postav(wasm, app.p, { pohledy: true }).profil; } catch (e) { /* šablona z obrysu jádra */ } }
    return DRZP_VYK.sablona(app.p, K.odvozene(app.p), { profil });
  }
  const jeSablona = () => $('vykresCo').value === 'sablona';
  function kresliVykres() {
    const s = jeSablona();
    $('vykresNahled').classList.toggle('sablona', s); $('napSablona').hidden = !s;
    $('vykresNahled').innerHTML = s ? sablonaTed().map(DRZP_VYK.svg).join('') : DRZP_VYK.svg(vykresTed());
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
  async function vykresPdf(sablona) {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = DRZP_VYK.pdf(window.jspdf.jsPDF, sablona ? sablonaTed() : vykresTed(), { pismo, nazev: app.p.nazev || 'Držák telefonu na prsty' });
      app.stahni(doc.output('blob'), app.jmeno(sablona ? '_sablona_1-1.pdf' : '_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(DRZP_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
  /** Šablona může mít víc listů – každý je vlastní SVG. */
  const sablonaSvg = () => sablonaTed().forEach((l, i, vse) => app.stahni(DRZP_VYK.svg(l), app.jmeno(vse.length > 1 ? `_sablona_1-1_${i + 1}.svg` : '_sablona_1-1.svg'), 'image/svg+xml'));
  $('btnVykresPdf').addEventListener('click', () => vykresPdf(false)); $('btnVykresPdf2').addEventListener('click', () => vykresPdf(jeSablona()));
  $('btnSablonaPdf').addEventListener('click', () => vykresPdf(true));
  $('vykresCo').addEventListener('change', kresliVykres);
  $('btnSablonaZobraz').addEventListener('click', () => { $('vykresCo').value = 'sablona'; TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', () => (jeSablona() ? sablonaSvg() : vykresSvg()));
  $('btnVykresZobraz').addEventListener('click', () => { $('vykresCo').value = 'vykres'; TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tTelefon', h => { stavZobr.telefon = h; zobraz(false); }, true);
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
  window.DRZP_UI = { get p() { return app.p; }, get model() { return model; }, get nalezy() { return nalezy; }, prepocitej, nahled, app, nastavRezim, vykresTed, sablonaTed, stavZobr };
})();
