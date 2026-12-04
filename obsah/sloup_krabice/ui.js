/* Sloup → krabice – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro díl zvláštní: druh dílu, tvar sloupu, sedlo, tabulky, viditelnost polí, souhrny, výsledky,
   mechanika, Kontrola s ověřenými opravami a Opravit vše, kusovník, výkres, DXF, export). Náhled = KNOF_NAHLED.
   Režimy: sestava (svislý sloup se ukáže svisle), díly, tisk (na podložce), kalibrace. */
/* global SLK, SLK_MECH, SLK_VYK, SLK_OPRAVY, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui, THREE */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = SLK.fmt, N = SLK.NAZVY, O = SLK_OPRAVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, mech = null, chybaStavby = '', chybaJadra = '', nalezy = [], casovacOprav = null;
  const stavZobr = { rezim: 'sestava', kontext: true };
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'));
  const ulFalesny = document.createElement('ul');

  const app = G3D.aplikace({
    typ: 'sloup_krabice', nazev: 'Sloup → krabice', klic: 'webapp_sloup_krabice', soubor: 'podlozka',
    normalizuj: SLK.normalizuj, vychozi: () => SLK.predvolba('plot48_100'),
    ulozProjekt: SLK.ulozProjekt, nactiProjekt: SLK.nactiProjekt, popis: SLK.popis,
    vezmi: SLK.vezmi, poloz: SLK.poloz,
    predNaplnenim: q => {
      const druh = q.upev.druh;
      moznosti($('f_upaska'), Object.assign(Object.fromEntries(Object.entries(SLK.PASKY).filter(([, v]) => v.druh === druh || (druh !== 'spona' && druh !== 'stahovaci')).map(([k, v]) => [k, v.nazev])), { vlastni: 'vlastní rozměr' }));
    },
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Podložka'), pripona: '.3mf' } : null),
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
  const zav = a => Object.fromEntries(a.map(z => [z, z]));
  moznosti($('f_drazky'), N.drazky); moznosti($('f_sloup'), N.sloup); moznosti($('f_boky'), N.boky);
  moznosti($('f_udruh'), N.upev); moznosti($('f_uzavit'), zav(SLK.ZAVITY_TRMEN)); moznosti($('f_unz'), zav(SLK.ZAVITY_NYT));
  moznosti($('f_kvzor'), N.vzor); moznosti($('f_kprvek'), N.prvek); moznosti($('f_kzavit'), zav(SLK.ZAVITY));
  moznosti($('f_kabs'), N.smer); moznosti($('f_oz'), zav(SLK.ZAVITY_OBJ)); moznosti($('f_om'), N.maticeObj); moznosti($('f_dt'), N.tvarDesky);
  moznosti($('f_mt'), Object.fromEntries(Object.entries(SLK.TRENI).map(([k, v]) => [k, `${v.nazev} (μ ${fmt(v.mu, 2)})`])));
  moznosti($('f_material'), Object.fromEntries(Object.entries(SLK.MATERIALY).map(([k, m]) => [k, `${m.nazev} – venku ${m.venku}`])));
  $('f_dbSloup').innerHTML = `<option value="">— vybrat (${SLK.AKTUALIZACE}) —</option>` + SLK.SLOUPY.map(s => `<option value="${s.id}">${esc(s.nazev)}</option>`).join('');
  $('f_dbKrab').innerHTML = `<option value="">— vybrat (${SLK.AKTUALIZACE}) —</option>` + SLK.KRABICE.map(s => `<option value="${s.id}">${esc(s.nazev)}</option>`).join('');
  $('f_dbSloup').addEventListener('change', e => {
    const s = SLK.SLOUPY.find(x => x.id === e.target.value); e.target.value = '';
    if (!s) return;
    app.zmen(q => {
      q.sloup.tvar = s.tvar || 'kruh';
      if (s.D) q.sedlo.D = s.D;
      if (s.tvar === 'hranol') { q.sloup.a = s.a; q.sloup.b = s.b; q.sloup.rRohu = s.r; }
      if (s.tvar === 'polygon') q.sloup.n = s.n;
      if (q.druh === 'v' && s.D) { q.sedlo.Dmin = Math.min(q.sedlo.Dmin, s.D); q.sedlo.Dmax = Math.max(q.sedlo.Dmax, s.D); }
      const pr = /^pryz/.test(q.mech.treni) ? 'pryz_' : 'plast_';
      q.mech.treni = pr + (s.povrch === 'drevo' ? 'drevo' : s.povrch === 'plast' ? 'plast' : 'ocel');
      if (s.povrch === 'drevo') { if (q.upev.druh === 'zadne' || q.upev.druh === 'magnety' || q.upev.druh === 'nyt') q.upev.druh = 'vruty'; if (s.tvar === 'drevo') q.vule.sedlo = Math.max(q.vule.sedlo, 3); }
    });
    app.naplnFormular();
  });
  $('f_dbKrab').addEventListener('change', e => {
    const k = SLK.KRABICE.find(x => x.id === e.target.value); e.target.value = '';
    if (!k) return;
    app.zmen(q => {
      q.deska.W = k.W; q.deska.H = k.H; q.krab.sirka = 0; q.krab.vyska = 0; q.krab.posun = 0; q.krab.pocet = 1;
      Object.assign(q.krab, { vzor: k.vzor, a: k.a || q.krab.a, b: k.b || q.krab.b, zavit: k.zavit });
      if (k.n) q.krab.n = k.n;
      if (k.natoceni !== undefined) q.krab.natoceni = k.natoceni;
      if (k.vzor === 'kruh') { q.deska.tvar = 'kruh'; q.deska.r = Math.min(k.W, k.H) / 2; }
    });
    app.naplnFormular();
  });
  $('f_upaska').addEventListener('change', e => {
    const v = e.target.value, pa = SLK.PASKY[v];
    app.zmen(q => { q.upev.paska = v; if (pa) { q.upev.sirka = pa.w; q.upev.tl = pa.t; } });
    app.naplnFormular();
  });
  $('f_udruh').addEventListener('change', e => {
    const v = e.target.value;
    app.zmen(q => {
      q.upev.druh = v;
      const pa = SLK.PASKY[q.upev.paska];
      if ((v === 'spona' || v === 'stahovaci') && (!pa || pa.druh !== v)) { const id = v === 'spona' ? 'spona12' : 'stah48'; q.upev.paska = id; q.upev.sirka = SLK.PASKY[id].w; q.upev.tl = SLK.PASKY[id].t; }
      if (v === 'vruty' && !/drevo/.test(q.mech.treni)) q.mech.treni = 'plast_drevo';
      if ((v === 'magnety' || v === 'nyt') && /(drevo|plast)$/.test(q.mech.treni)) q.mech.treni = 'plast_ocel';
    });
    app.naplnFormular();
  });
  ['f_usirka', 'f_utl'].forEach(id => $(id).addEventListener('change', () => {
    const pa = SLK.PASKY[app.p.upev.paska];
    if (pa && (pa.w !== app.p.upev.sirka || pa.t !== app.p.upev.tl)) { app.zmen(q => { q.upev.paska = 'vlastni'; }); app.naplnFormular(); }
  }));
  // dlaždice: druh dílu, tvar sloupu, druh sedla
  const dlazdice = (idPalety, f) => document.querySelectorAll(`#${idPalety} button`).forEach(b => b.addEventListener('click', () => { app.zmen(q => f(q, b.dataset.dlazdice)); app.naplnFormular(); }));
  dlazdice('paletaDilu', (q, v) => {
    q.dil = v;
    if (v === 'objimka' || v === 'klip') q.druh = 'valec';
    if (v === 'klip') { if (q.sedlo.D > 60) q.sedlo.D = 32; if (q.upev.druh !== 'stahovaci') q.upev.druh = 'zadne'; q.telo.boky = 'plne'; if (!['kruh', 'kuzel', 'drevo'].includes(q.sloup.tvar)) q.sloup.tvar = 'kruh'; }
    if (v === 'objimka') q.telo.boky = 'plne';
    if (v === 'sklon' && q.deska.sklon < 1) q.deska.sklon = 20;
  });
  dlazdice('paletaTvaru', (q, v) => {
    q.sloup.tvar = v;
    if (v === 'drevo') { q.vule.sedlo = Math.max(q.vule.sedlo, 3); q.mech.treni = q.mech.treni.replace(/(ocel|nerez|plast)$/, 'drevo'); }
    if (v === 'kuzel' && q.sloup.ubytek <= 0) q.sloup.ubytek = 12;
    if ((v === 'hranol' || v === 'polygon') && q.dil === 'klip') q.dil = 'podlozka';
  });
  dlazdice('paletaDruhu', (q, druh) => {
    q.druh = druh;
    if (druh === 'v' && (q.sedlo.D < q.sedlo.Dmin || q.sedlo.D > q.sedlo.Dmax)) { q.sedlo.Dmin = Math.max(10, Math.round(q.sedlo.D * 0.8)); q.sedlo.Dmax = Math.round(q.sedlo.D * 1.6); }
    if (druh === 'stupne' && ![q.sedlo.s1, q.sedlo.s2, q.sedlo.s3].some(x => Math.abs(x - q.sedlo.D) < 1)) { q.sedlo.s2 = q.sedlo.D; q.sedlo.s1 = Math.round(q.sedlo.D * 0.8); q.sedlo.s3 = Math.round(q.sedlo.D * 1.25); }
  });

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    o = SLK.odvozene(p);
    const ud = p.upev.druh, sl = p.sloup;
    const kulaty = ['kruh', 'kuzel', 'drevo'].includes(sl.tvar);
    const sel = '[data-druh],[data-upev],[data-vzor],[data-prvek],[data-kabel],[data-kanal],[data-zebra],[data-drazky],[data-vlozka],[data-paskova],[data-dil],[data-nedil],[data-tvar],[data-netvar],[data-kulate-sedlo],[data-striska],[data-tesneni],[data-stitek],[data-rychlo],[data-sady],[data-magnety],[data-tvar-desky]';
    document.querySelectorAll(sel).forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(o.druh)) vid = false;
      if (d.upev && !seznam(d.upev).includes(ud)) vid = false;
      if (d.vzor && !seznam(d.vzor).includes(p.krab.vzor)) vid = false;
      if (d.prvek && (!seznam(d.prvek).includes(p.krab.prvek) || p.krab.vzor === 'zadne')) vid = false;
      if (d.kabel && !p.kabel.pouzit) vid = false;
      if (d.kanal && !(p.kabel.pouzit && p.kabel.kanal)) vid = false;
      if (d.zebra && (p.telo.boky !== 'zebra' || p.dil === 'sklon')) vid = false;
      if (d.drazky && p.sedlo.drazky === 'zadne') vid = false;
      if (d.vlozka && !(p.sedlo.vlozka > 0)) vid = false;
      if (d.paskova && !(ud === 'spona' || ud === 'stahovaci')) vid = false;
      if (d.dil && !seznam(d.dil).includes(p.dil)) vid = false;
      if (d.nedil && seznam(d.nedil).includes(p.dil)) vid = false;
      if (d.tvar && !seznam(d.tvar).includes(sl.tvar)) vid = false;
      if (d.netvar && seznam(d.netvar).includes(sl.tvar)) vid = false;
      if (d.kulateSedlo && !(kulaty && p.dil !== 'objimka' && p.dil !== 'klip')) vid = false;
      if (d.striska && !p.striska.pouzit) vid = false;
      if (d.tesneni && !p.tesneni.pouzit) vid = false;
      if (d.stitek && !p.stitek.pouzit) vid = false;
      if (d.rychlo && !p.rychlo.pouzit) vid = false;
      if (d.sady && !(p.krab.pocet > 1)) vid = false;
      if (d.magnety && ud !== 'magnety') vid = false;
      if (d.tvarDesky && !seznam(d.tvarDesky).includes(p.deska.tvar)) vid = false;
      el.hidden = !vid;
    });
    $('lA').textContent = p.krab.vzor === 'kruh' ? 'Roztečný průměr' : 'Rozteč a';
    $('lD').textContent = sl.tvar === 'polygon' ? 'Rozměr přes plochy' : 'Průměr sloupu';
    $('lZapust').textContent = ud === 'trmen' ? 'Zapustit matice třmenu pod líc desky' : 'Zahloubit hlavy vrutů';
    const sd = p.sedlo, opas = fmt(o.alfa * 180 / Math.PI, 0);
    if (o.druh === 'valec') {
      $('napSedlo').innerHTML = `<span>${sd.vlozka ? `Sedlo Ø ${fmt(2 * o.Rs, 2)} (sloup ${fmt(sd.D)} + vložka 2 × ${fmt(sd.vlozka, 1)} + vůle ${fmt(p.vule.sedlo, 2)}), opásání ±${opas}°, hloubka ${fmt(-o.ze, 1)} mm.`
        : `Sedlo Ø ${fmt(2 * o.Rs, 2)} (sloup ${fmt(sd.D)} + vůle ${fmt(p.vule.sedlo, 2)}), opásání ±${opas}°, hloubka ${fmt(-o.ze, 1)} mm.`}</span>`
        + (o.oriznuto ? ' <span>Šířka desky sedlo omezila na mělkou výseč.</span>' : '') + (o.kuzel ? ' <span>Kuželové sedlo – tenčí konec nahoře.</span>' : '');
    } else if (o.druh === 'v') $('napSedlo').textContent = `V ${fmt(sd.uhelV, 0)}° pro Ø ${fmt(sd.Dmin)}–${fmt(sd.Dmax)}: šířka ${fmt(2 * o.xe, 1)} mm, hloubka ${fmt(-o.ze, 1)} mm. Sloup Ø ${fmt(sd.D)} má desku ${fmt(o.hNadOsou, 1)} mm nad osou.`;
    else if (o.druh === 'stupne') $('napSedlo').textContent = `Stupně Ø ${o.stupne.map(x => fmt(x)).join(' / ')}: každý průměr se opře o vlastní oblouk, opásání ±${opas}°.`;
    else $('napSedlo').textContent = sl.naRoh ? `Sedlo podle obrysu sloupu na roh, šířka ${fmt(2 * o.xe, 1)} mm, hloubka ${fmt(-o.ze, 1)} mm.` : `Sedlo podle obrysu sloupu, šířka ${fmt(2 * o.xe, 1)} mm, hloubka ${fmt(-o.ze, 1)} mm.`;
    const tab = $('tabV');
    if (o.druh !== 'v' && o.druh !== 'stupne') { tab.innerHTML = ''; $('obalTabV').hidden = true; }
    else {
      $('obalTabV').hidden = false;
      const Ds = o.druh === 'v' ? [...new Set([sd.Dmin, ...SLK.SLOUPY.filter(s => s.D && !s.tvar).map(s => s.D).filter(D => D > sd.Dmin && D < sd.Dmax), sd.Dmax])].sort((a, b) => a - b) : o.stupne;
      tab.innerHTML = '<thead><tr><th>Sloup</th><th class="c">Deska nad osou (mm)</th><th class="c">Mezera u hrotu</th></tr></thead><tbody>'
        + Ds.map(D => { const d = SLK.dosedani(p, o, D); const jm = (SLK.SLOUPY.find(s => s.D === D) || {}).nazev; return d.sedi ? `<tr${Math.abs(D - sd.D) < 0.6 ? ' class="ok-t"' : ''}><td>Ø ${fmt(D)}${jm ? ` <span class="pozn">${esc(jm)}</span>` : ''}</td><td class="c">${fmt(d.h, 1)}</td><td class="c">${o.druh === 'v' ? fmt(d.vuleVrchol, 1) + ' mm' : d.stupen + '. stupeň'}</td></tr>` : ''; }).join('') + '</tbody>';
    }
    $('napDeska').textContent = `Deska ${fmt(o.Lx, 0)} mm napříč a ${fmt(o.Ly, 0)} mm podél sloupu, líc ${fmt(o.hNadOsou, 1)} mm od osy sloupu.`;
    $('napTelo').textContent = o.boky === 'zebra'
      ? (o.strecha && o.strecha.duto ? 'Pod deskou žebra; jádro nad sedlem je duté – skořepina sedla, střecha 44° a svislá stěna uprostřed, kolem tunelů plný pás.' : 'Pod deskou žebra; jádro nad sedlem zůstává plné (u V nad 90° by duté jádro potřebovalo podpory).')
      : 'Plné boky od hrany sedla k okraji desky – nejtužší, ale nejvíc materiálu.';
    if (o.obj) $('napObjimka').textContent = `Šrouby ${o.obj.zavit} v rozteči ${fmt(2 * o.obj.xs, 1)} mm, ${o.obj.ys.length} na stranu; horní půlka se tiskne deskou dolů, dolní ${o.obj.deskaDole ? 'také deskou dolů' : 'dělicí plochou dolů'}.`;
    if (o.klip) $('napKlip').textContent = `Otvor ${fmt(o.klip.otvor, 1)} mm na Ø ${fmt(sd.D)} – ramena se rozevřou o ${fmt(o.klip.delta, 1)} mm, přetvoření ${fmt(o.klip.eps * 100, 1)} % (${SLK.MATERIALY[p.tisk.material].nazev} snese ≈ ${fmt(SLK.MATERIALY[p.tisk.material].eps * 100, 1)} %).`;
    const u = o.upev;
    $('napUpev').textContent = ud === 'spona' || ud === 'stahovaci'
      ? `Tunel ${fmt(u.wt, 1)} × ${fmt(u.ht, 1)} mm ${fmt(u.zt0, 1)} mm nad vrcholem sedla, ${u.rady.length} ${u.rady.length === 1 ? 'řada' : 'řady'}. Páska obejme sloup a projde podložkou.`
      : ud === 'trmen' ? `Nohy třmenu ${p.upev.zavit} v rozteči ${fmt(2 * u.xL, 1)} mm, otvor Ø ${fmt(u.dOtv, 1)}.`
        : ud === 'vruty' ? `Vruty Ø ${fmt(u.d)} v ose sedla, otvor Ø ${fmt(u.dOtv, 1)}${p.upev.zapust ? ', zápustná hlava 90°' : ''}.`
          : ud === 'nyt' ? `Šrouby ${u.zavit} s válcovou hlavou do nýtovacích matic ve sloupu, zahloubení Ø ${fmt(2 * u.rHlavy, 1)}.`
            : ud === 'magnety' ? `${u.pozice.length * u.rady.length} kapes pro magnety Ø ${fmt(u.Dm)} × ${fmt(u.hm)} mm, lícem ke sloupu.`
              : ud === 'vhb' ? `Sedlo o ${fmt(u.vhbTl || p.upev.vhbTl, 1)} mm větší pro pásku VHB.` : 'Bez upevnění – lepení nebo vlastní řešení.';
    const kb = o.krab;
    $('napKrab').textContent = p.krab.vzor === 'zadne' ? 'Bez otvorů – vyvrtáte si sami, nebo krabici přilepte.'
      : o.rychlo ? 'Otvory krabice jsou v adaptéru (matice v kapsách), deska má rybinovou drážku.'
        : p.krab.prvek === 'matice' ? `Šachta matice ${p.krab.zavit} s ${fmt(kb.S, 2)} mm, matice se vloží zespodu a opře o stěnu ${fmt(p.krab.stena, 1)} mm pod lícem; otvor Ø ${fmt(kb.dS, 2)}.`
          : p.krab.prvek === 'vlozka' ? `Otvor Ø ${fmt(kb.D, 2)} × ${fmt(kb.hl, 1)} mm pro zatavovací vložku ${p.krab.zavit} (vložka Ø ${fmt(kb.Dv0, 1)} × ${fmt(kb.Lv0, 1)}, typické – ověřit).`
            : p.krab.prvek === 'samorez' ? `Předvrtání Ø ${fmt(kb.D, 2)} × ${fmt(kb.hl, 1)} mm pro samořezný šroub Ø ${fmt(kb.d)}.`
              : p.krab.prvek === 'keyhole' ? `Klíčové dírky pro hlavy Ø ${fmt(kb.dc - 0.6, 1)} mm, posun ${fmt(kb.Lk, 1)} mm dolů.` : `Průchozí otvory Ø ${fmt(kb.dS, 2)}.`;
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    for (const [pal, v] of [['paletaDilu', p.dil], ['paletaTvaru', p.sloup.tvar], ['paletaDruhu', p.druh]]) document.querySelectorAll(`#${pal} button`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === v)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = O.nalezy(p);
    o = SLK.odvozene(p);
    model = null; chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    if (wasm && !chyby) {
      try {
        model = SLK.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace', obrysy: true });
        o = model.o;
        H = H.concat(SLK.kontrolyModelu(p, model).map(h => Object.assign(h, { id: O.idNalezu(h), skupina: 'Tisk', model: true })));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.';
    mech = SLK_MECH.spocitej(p, o);
    nalezy = H;
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxSedlo', 'boxUpev'], ul: ulFalesny });
    vypisKontrolu(null);
    naplanujOpravy();
    souhrny(); vypisVysledky(); vypisMechaniku(); vypisTisk(); vypisKusovnik(); exportDilu();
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
  function popisVarianty(v) {
    return v.popis.map(x => `<span class="zmena">${esc(nazevPole(x.cesta))}: ${esc(hodnotaPole(x.cesta, x.stara))} → <b>${esc(hodnotaPole(x.cesta, x.nova))}</b></span>`).join('');
  }
  function pouzijOpravu(v) {
    app.zmen(q => { for (const [c, h] of Object.entries(v.zmeny)) SLK.poloz(q, c, h); });
    app.naplnFormular();
  }
  let znacka = null;
  function ukazMisto(h) {
    if (znacka) { nahled.scena.remove(znacka); znacka.geometry.dispose(); znacka = null; }
    if (!h.misto || typeof THREE === 'undefined') return;
    let [x, y, z] = h.misto;
    if (stavZobr.rezim === 'sestava') { const q = natocBod(x, y, z); [x, y, z] = q; }
    znacka = new THREE.Mesh(new THREE.SphereGeometry(Math.max(2, o.Lx / 40), 16, 12), new THREE.MeshBasicMaterial({ color: 0xe0302a, depthTest: false, transparent: true, opacity: 0.85 }));
    znacka.position.set(x, y, z); znacka.renderOrder = 10;
    nahled.scena.add(znacka); nahled.prekresli();
  }
  function vypisKontrolu(sOpravami) {
    const el = $('nalezy');
    const H = (sOpravami || nalezy).slice();
    if (chybaStavby && !H.some(h => h.uroven === 'chyba')) H.unshift({ uroven: 'chyba', text: chybaStavby, pole: [], skupina: 'Tisk', model: true });
    const poradi = { chyba: 0, varovani: 1, info: 2 };
    let h2 = '';
    for (const sk of O.SKUPINY) {
      const v = H.filter(h => (h.skupina || 'Sloup a upevnění') === sk).sort((a, b) => poradi[a.uroven] - poradi[b.uroven]);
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
      const jdi = () => { if (h.pole && h.pole.length) app.jdiNaPole(h.pole[0]); ukazMisto(h); };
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

  function souhrny() {
    const s = p.sedlo, u = o.upev;
    TrubkyGui.souhrn('sSedlo', p.sloup.tvar === 'hranol' ? `${fmt(p.sloup.a)} × ${fmt(p.sloup.b)}` : o.druh === 'v' ? `V Ø ${fmt(s.Dmin)}–${fmt(s.Dmax)}` : o.druh === 'stupne' ? `Ø ${o.stupne.map(x => fmt(x)).join('/')}` : `Ø ${fmt(s.D)}`, true);
    TrubkyGui.souhrn('sDeska', `${fmt(p.deska.W)} × ${fmt(p.deska.H)} · ${fmt(o.hNadOsou, 1)} nad osou`, true);
    TrubkyGui.souhrn('sTelo', N.boky[o.boky], o.boky === 'zebra');
    if (o.obj) TrubkyGui.souhrn('sObjimka', `${o.obj.ys.length * 2} × ${o.obj.zavit}${o.obj.deskaDole ? ' · 2 desky' : ''}`, true);
    if (o.klip) TrubkyGui.souhrn('sKlip', `${fmt(p.klip.uhel, 0)}° · ${fmt(o.klip.eps * 100, 1)} %`, true);
    TrubkyGui.souhrn('sKonzola', `${fmt(p.konzola.odstup)} mm${p.konzola.bocne ? ` · ${fmt(p.konzola.bocne)} do strany` : ''}`, true);
    TrubkyGui.souhrn('sUpev', u.druh === 'spona' || u.druh === 'stahovaci' ? `${u.rady.length} × ${fmt(u.w, 1)} mm` : u.druh === 'trmen' ? `${u.rady.length} × ${p.upev.zavit}` : u.druh === 'vruty' ? `${u.rady.length} × Ø ${fmt(u.d)}` : N.upev[u.druh] || '', u.druh !== 'zadne');
    TrubkyGui.souhrn('sKrab', p.krab.vzor === 'zadne' ? 'bez otvorů' : `${o.krab.otvory.filter(h => h.role !== 'striska').length} × ${p.krab.zavit} · ${N.prvek[p.krab.prvek]}${o.rychlo ? ' · rybina' : ''}`, p.krab.vzor !== 'zadne');
    TrubkyGui.souhrn('sKabel', o.kabel ? `Ø ${fmt(p.kabel.d)}${o.kabel.kanal ? ' · kanálek' : ''}` : 'bez', !!o.kabel);
    TrubkyGui.souhrn('sVule', `sedlo ${fmt(p.vule.sedlo, 2)} · matice ${fmt(p.vule.matice, 2)}`, true);
    const dop = [p.striska.pouzit ? 'stříška' : '', p.tesneni.pouzit ? 'těsnění' : '', p.stitek.pouzit ? 'štítek' : '', o.deleni ? 'dělení' : ''].filter(Boolean).join(' · ');
    TrubkyGui.souhrn('sDoplnky', dop || 'nic', !!dop);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const tridaVyuziti = x => (x > 1 ? 'chyba-t' : x > 0.7 ? 'mez-t' : 'ok-t');
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), kb = o.krab, u = o.upev;
    const r = [];
    if (o.druh === 'valec') r.push(['Sedlo', `Ø ${fmt(2 * o.Rs, 2)}`, p.sedlo.vlozka ? `sloup ${fmt(p.sedlo.D)} + vůle ${fmt(p.vule.sedlo, 2)} + vložka 2 × ${fmt(p.sedlo.vlozka, 1)}` : `sloup ${fmt(p.sedlo.D)} + vůle ${fmt(p.vule.sedlo, 2)}`]);
    if (o.druh === 'v') r.push(['V-sedlo', `${fmt(p.sedlo.uhelV, 0)}°`, `Ø ${fmt(p.sedlo.Dmin)}–${fmt(p.sedlo.Dmax)}, šířka ${fmt(2 * o.xe, 1)}`]);
    if (o.druh === 'stupne') r.push(['Stupně', o.stupne.map(x => 'Ø ' + fmt(x)).join(' / '), `vůle ${fmt(p.vule.sedlo, 2)}`]);
    if (o.druh === 'tvar') r.push(['Sedlo podle tvaru', `${fmt(2 * o.xe, 1)} × ${fmt(-o.ze, 1)}`, `vůle ${fmt(p.vule.sedlo, 2)}`]);
    if (o.klip) r.push(['Otvor klipu', `${fmt(o.klip.otvor, 1)}`, `opásání ${fmt(p.klip.uhel, 0)}°`]);
    if (o.obj) r.push(['Šrouby objímky', `${o.obj.zavit}`, `rozteč ${fmt(2 * o.obj.xs, 1)}, mezera ${fmt(o.obj.mezeraSkut, 1)}`]);
    if (u.wt) r.push(['Tunel pásky', `${fmt(u.wt, 1)} × ${fmt(u.ht, 1)}`, `${u.rady.length}×, ${fmt(u.zt0, 1)} mm nad vrcholem sedla`]);
    if (u.druh === 'trmen') r.push(['Otvory třmenu', `Ø ${fmt(u.dOtv, 1)}`, p.upev.zapust ? `rozteč ${fmt(2 * u.xL, 1)}, zapuštění Ø ${fmt(2 * u.rZap, 1)} × ${fmt(u.hZap, 1)}` : `rozteč ${fmt(2 * u.xL, 1)}`]);
    if (u.druh === 'vruty' || u.druh === 'nyt') r.push([u.druh === 'nyt' ? 'Otvory šroubů' : 'Otvory vrutů', `Ø ${fmt(u.dOtv, 1)}`, `zahloubení Ø ${fmt(2 * u.rHlavy, 1)}`]);
    if (u.druh === 'magnety') r.push(['Kapsy magnetů', `Ø ${fmt(2 * u.rK, 2)}`, `hloubka ${fmt(u.hK, 1)}`]);
    if (kb.otvory.length) {
      if (p.krab.prvek === 'matice') r.push([`Šachta matice ${p.krab.zavit}`, `s ${fmt(kb.S, 2)}`, `${fmt(kb.s, 1)} + vůle; otvor Ø ${fmt(kb.dS, 2)}`]);
      else if (p.krab.prvek === 'pruchozi') r.push(['Otvor šroubu', `Ø ${fmt(kb.dS, 2)}`, 'průchozí']);
      else if (p.krab.prvek === 'keyhole') r.push(['Klíčová dírka', `Ø ${fmt(kb.dc, 2)}`, `drážka ${fmt(kb.wk, 2)} × ${fmt(kb.Lk, 1)}`]);
      else r.push([p.krab.prvek === 'vlozka' ? `Otvor vložky ${p.krab.zavit}` : 'Předvrtání samořezu', `Ø ${fmt(kb.D, 2)}`, `hloubka ${fmt(kb.hl, 1)} + kužel`]);
    }
    if (o.kabel) r.push(['Průchod kabelu', `Ø ${fmt(2 * o.kabel.r, 1)}`, o.kabel.kanal ? `kanálek ${N.smer[p.kabel.smer]}` : 'do sedla']);
    $('tabRozmery').innerHTML = '<tr><th>Lícovaný prvek</th><th class="c">Rozměr</th><th>Pozn.</th></tr>' + r.map(x => `<tr><td>${esc(x[0])}</td><td class="c">${x[1]}</td><td>${esc(x[2])}</td></tr>`).join('');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; return; }
    const mat = SLK.MATERIALY[p.tisk.material], dily = model.dily;
    const V = dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu;
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length * p.tisk.kusu });
    let h = box('Díl', N.dil[p.dil], `sloup ${N.tvar[p.sloup.tvar]}${dily.length > 1 ? `, ${dily.length} tištěné díly` : ''}`);
    h += box('Deska', `${fmt(p.deska.W)} × ${fmt(p.deska.H)} mm`, `výška dílu ${fmt(o.vyska, 1)} mm`);
    h += box('Deska nad osou', `${fmt(o.hNadOsou, 1)} mm`, p.sloup.tvar === 'hranol' ? `jekl ${fmt(p.sloup.a)} × ${fmt(p.sloup.b)}` : `sloup Ø ${fmt(p.sedlo.D)}`);
    h += box('Upevnění', mech.Tpotr !== undefined ? `${fmt(mech.Tpotr, 0)} N` : `${fmt((mech.vyuziti || 0) * 100, 0)} %`, mech.Tpotr !== undefined ? `potřeba v pásce · ${esc(mech.prvek)} ${fmt(mech.Tdov, 0)} N` : esc(mech.prvek), tridaVyuziti(mech.vyuziti || 0));
    h += box('Objem', `${fmt(V / 1000, 1)} cm³`, p.tisk.kusu > 1 ? `${p.tisk.kusu} kusy, plné díly` : 'plné díly');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plné díly`);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    h += box('Tisková poloha', 'lícem desky dolů', 'bez podpor');
    el.innerHTML = h;
    const tit = { sestava: 'Sestava', dily: 'Díly', tisk: 'Díly k tisku', kalibrace: 'Kalibrační vzorek' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${tit}</div><b>${fmt(p.deska.W)} × ${fmt(p.deska.H)}</b> mm · ${esc(N.dil[p.dil])}<br>sloup <b>${p.sloup.tvar === 'hranol' ? `${fmt(p.sloup.a)} × ${fmt(p.sloup.b)}` : 'Ø ' + fmt(p.sedlo.D)}</b> · deska <b>${fmt(o.hNadOsou, 1)}</b> nad osou<br>${esc(N.upev[o.upev.druh] || 'šrouby objímky')}`;
    const kont = model.dily.concat(model.kalibrace).map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisMechaniku() {
    const m = mech;
    let h = box('Tíha krabice', `${fmt(m.G, 0)} N`, `${fmt(p.mech.hmotnost, 1)} kg`);
    h += box('Rameno', `${fmt(m.a, 0)} mm`, `deska nad osou ${fmt(o.hNadOsou, 1)} + těžiště ${fmt(p.mech.vylozeni)}`);
    h += box('Tření', `μ ${fmt(m.mu, 2)}`, `klín sedla × ${fmt(m.kSedla, 2)}`);
    if (m.Fv > 0) h += box('Vítr', `${fmt(m.Fv, 0)} N`, `${fmt(p.mech.vitr, 0)} m/s na krabici`);
    if (m.Tpotr !== undefined) h += box('Potřebná síla v pásce', `${fmt(m.Tpotr, 0)} N`, `${esc(m.prvek)}: použitelně ${fmt(m.Tdov, 0)} N`, tridaVyuziti(m.vyuziti));
    else h += box('Využití upevnění', `${fmt((m.vyuziti || 0) * 100, 0)} %`, esc(m.prvek), tridaVyuziti(m.vyuziti || 0));
    if (m.krabice) h += box('Úchyty krabice', `${fmt(m.krabice.vyuziti * 100, 0)} %`, `${fmt(m.krabice.Ftah, 0)} N z ${fmt(m.krabice.kap, 0)} N`, tridaVyuziti(m.krabice.vyuziti));
    h += box('Doporučený tisk', `${m.perimetru} perimetrů`, `výplň ${m.vypln} % · pevnost ≈ ${fmt(m.kT * 100, 0)} % plného`);
    $('vMech').innerHTML = h;
    $('tabMech').innerHTML = '<thead><tr><th>Posouzení</th><th class="c">Potřeba</th><th class="c">Únosnost</th><th class="c">Využití</th><th>Pozn.</th></tr></thead><tbody>'
      + m.radky.map(x => `<tr><td>${esc(x.nazev)}</td><td class="c">${fmt(x.hodnota, x.jedn === 'N' ? 0 : 2)} ${x.jedn}</td><td class="c">${fmt(x.mez, x.jedn === 'N' ? 0 : 1)} ${x.jedn}</td><td class="c ${tridaVyuziti(x.vyuziti)}">${fmt(x.vyuziti * 100, 0)} %</td><td>${esc(x.pozn)}</td></tr>`).join('') + '</tbody>';
    $('napMech').innerHTML = `<span>${m.svisly ? 'Svislý sloup: krabice tíhou táhne podložku dolů (sesunutí) a horní hranu od sloupu (překlopení); boční síla ji pootáčí.' : 'Vodorovné zábradlí: krabice z boku pootáčí podložkou kolem trubky momentem tíhy, boční síla ji posouvá.'}</span> `
      + '<span>Tření podložky a pásky na sloupu je typické (ověřit); pryžová vložka ho zvýší asi 2,5×. Síla pásky je použitelná hodnota, ne mez pevnosti – spony utahujte momentem podle výrobce.</span> '
      + '<span>Plast pod stažením časem sedá – po týdnu pásky dotáhněte.</span>';
  }
  function vypisTisk() {
    const mat = SLK.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, `venku: ${mat.venku} · do ${mat.tmax} °C`, p.tisk.venku && p.tisk.material === 'PLA' ? 'chyba-t' : '');
    h += box('Poloha', 'lícem desky dolů', o.obj && !o.obj.deskaDole ? 'dolní půlka dělicí plochou dolů' : 'sedlo nahoru');
    h += box('Rozměr na podložce', `${fmt(o.Lx, 0)} × ${fmt(o.deleni ? o.Ly / 2 + 8 : o.Ly, 0)} mm`, `výška ${fmt(o.vyska, 1)} mm · tiskárna ${fmt(p.tisk.plochaX, 0)} × ${fmt(p.tisk.plochaY, 0)} × ${fmt(p.tisk.plochaZ, 0)}`);
    h += box('Pevnost výtisku', `≈ ${fmt(mech.kT * 100, 0)} %`, `${p.tisk.perimetru} perimetrů, výplň ${fmt(p.tisk.vypln, 0)} %`);
    h += box('Doporučení', `${mech.perimetru} perimetrů`, `výplň ${mech.vypln} % · kolem matic plně`);
    $('vTisk').innerHTML = h;
  }

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = SLK.kusovnik(p, model);
    $('kusovnik').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>`
      + r.map(x => {
        let roz = '';
        if (x.d) { const b = G3D.obal(x.d.poz); roz = `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}`; }
        return `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${roz}</td><td>${esc(x.pozn)}</td></tr>`;
      }).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaný díl. Venku nerezové nebo zinkované spojovací prvky.</p>';
  }

  /* ---------- náhled ---------- */
  const kusy = () => G3D.tiskoveRozlozeni(model.dily, app.p.tisk.kusu, 6, Math.max(220, app.p.tisk.plochaX));
  function natocBod(x, y, z) {
    if (app.p.orient.sloup === 'svisly') return [x, -z, y];
    return [y, -z, -x];
  }
  function natoc(d) {
    const P = new Float32Array(d.poz.length), Q = d.poz;
    for (let i = 0; i < Q.length; i += 3) { const q = natocBod(Q[i], Q[i + 1], Q[i + 2]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; }
    return Object.assign({}, d, { poz: P });
  }
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model = Object.assign(model, { kalibrace: SLK.postav(wasm, app.p, { kalibrace: true }).kalibrace }); } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (znacka) { nahled.scena.remove(znacka); znacka.geometry.dispose(); znacka = null; }
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 400) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'dily') nahled.nastav(model.dily, { novyPohled });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || stavZobr.kontext).map(natoc), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if (r === 'kalibrace') zajistiKalibraci();
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_sloup_krabice_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of SLK.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = SLK.predvolba(v.id);
        q.tisk = Object.assign(SLK.kopie(app.p.tisk), v.p.tisk || {}); q.vule = Object.assign(SLK.kopie(app.p.vule), v.p.vule || {});
        q.mech = Object.assign(SLK.kopie(app.p.mech), v.p.mech || {});
        q.diry = app.p.diry;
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'sloup krabice - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Podložka'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], app.p.tisk.kusu, 6, 220), 'sloup krabice - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 400), 'sloup krabice - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), mat = SLK.MATERIALY[app.p.tisk.material];
    const kus = model ? SLK.kusovnik(app.p, model).map(x => [x.nazev, x.ks, x.pozn]) : [];
    const g = model ? model.dily.reduce((s, x) => s + x.objem * mat.hustota / 1000, 0) : 0;
    return SLK_VYK.vykres(app.p, model ? model.o : SLK.odvozene(app.p), {
      datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, kusovnik: kus, hmotnost: g, material: mat.nazev, obrysy: model ? model.obrysy : null,
    });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = SLK_VYK.svg(vykresTed()); }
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
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = SLK_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Podložka' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(SLK_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
  const vykresDxf = () => app.stahni(SLK_VYK.dxf(app.p, model ? model.o : SLK.odvozene(app.p)), app.jmeno('_deska.dxf'), 'application/dxf');
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnDxf').addEventListener('click', vykresDxf); $('btnDxf2').addEventListener('click', vykresDxf);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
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
    if (model) vypisVysledky();
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.SLK_UI = { get p() { return app.p; }, get model() { return model; }, get nalezy() { return nalezy; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim };
})();
