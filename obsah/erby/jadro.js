/* ============================================================
   Erbovní dílna – jadro.js (bez DOM, jde načíst v node)
   Model erbu, tinktury, geometrie polí a heroldských figur, rozmístění
   obecných figur, kontrola pravidla tinktur a náhodný erb ze semínka.

   erb = { v, nazev, heslo, stit, deleni, rez, pole: [obsah…], celek: obsah, stredni: obsah|null,
           prilba, pokryv: {a,b}, ozdoba: ''|'tocenice'|'korunka', klenot: {doplnek, da, db, fig}|null }
   obsah = { vyp: {vz, a, b, n, rez}, poset: {id,t}|null, lem: {t}|null,
             hlava: {t,rez,fig}|null, pata: {t,rez,fig}|null, her: {typ,t,n,mod,rez}|null, figs: [skupina…] }
   skupina = { id, t, b, c, n, rozm, misto, zrc, pol, rost, vel, dx, dy }
     t = tinktura | 'opacna'; b, c = tinktury částí (null = výchozí); misto viz MISTA
   Profi verze (30. 12. 2026) – klíče navíc, zapisují se jen když v erbu jsou:
     obsah.pod     = { deleni, rez, pole: [obsah…], stredni? } pole dál dělené (nejvýš MAX_HLOUBKA pater);
                     lem, hlava, pata, her, figs a limec pak platí přes celé dělené pole
     obsah.limec   = { t, n } turnajský límec
     erb.druhy     = druhý erb vedle prvního (aliance), erb.koruna = { typ }, erb.odznak = { typ, t, fig },
     erb.stitonosi = { p: figura|null, l: figura|null, puda: {typ, t}|null }, erb.vlastni = { id: figura ze SVG (vlastni.js) }
   erb.v: 1 = rozmístění figur kolem a na krokvi postaru (erby uložené dřív se nesmí změnit), 2 = nové.
   Strany jsou v datech heraldické (vpravo = z pohledu štítonoše = vlevo pro diváka).
   Souřadnice: štít šířka 400, vlevo nahoře [0, 0].
   ============================================================ */
(function (kam) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const V = kam.ERBY_TVARY || require('./tvary.js'), F = kam.ERBY_FIGURY || require('./figury.js'), OZ = kam.ERBY_OZDOBY || require('./ozdoby.js');
  const CL = kam.ClipperLib || (uzel ? require('../lib/clipper.min.js') : null);
  const FIG = F.FIGURY, VL = kam.ERBY_VLASTNI || require('./vlastni.js');

  /* ================= tinktury ================= */
  const TINKTURY = {
    zlata: { nazev: 'zlatá', druh: 'kov' }, stribrna: { nazev: 'stříbrná', druh: 'kov' },
    cervena: { nazev: 'červená', druh: 'barva' }, modra: { nazev: 'modrá', druh: 'barva' }, zelena: { nazev: 'zelená', druh: 'barva' }, cerna: { nazev: 'černá', druh: 'barva' }, purpurova: { nazev: 'purpurová', druh: 'barva' },
    hermelin: { nazev: 'hermelín', druh: 'kozesina' }, popelcina: { nazev: 'popelčina', druh: 'kozesina' },
  };
  const TIN = Object.keys(TINKTURY), KOVY = ['zlata', 'stribrna'], BARVY = ['cervena', 'modra', 'zelena', 'cerna', 'purpurova'];

  /* ================= číselníky ================= */
  const DELENI = {
    plny: { nazev: 'Nedělený', n: 1 }, deleny: { nazev: 'Dělený (vodorovně)', n: 2 }, polceny: { nazev: 'Polcený (svisle)', n: 2 }, ctvrceny: { nazev: 'Čtvrcený', n: 4 },
    kosmo: { nazev: 'Kosmo dělený', n: 2 }, sikmo: { nazev: 'Šikmo dělený', n: 2 }, kosmo_ctvrceny: { nazev: 'Kosmo čtvrcený', n: 4 },
    deleny2: { nazev: 'Dvakrát dělený', n: 3 }, polceny2: { nazev: 'Dvakrát polcený', n: 3 },
    del_dole: { nazev: 'Dělený a dole polcený', n: 3 }, del_nahore: { nazev: 'Dělený a nahoře polcený', n: 3 }, pol_vlevo: { nazev: 'Polcený a vlevo dělený', n: 3 },
  };
  const REZY = { rovny: { nazev: 'Přímý' }, vlnity: { nazev: 'Vlnitý' }, cimburovy: { nazev: 'Cimbuřový' }, pilovity: { nazev: 'Pilovitý' }, oblakovy: { nazev: 'Oblakový' }, oblouckovy: { nazev: 'Obloučkový' } };
  const VYPLNE = { plna: { nazev: 'Jedna tinktura' }, sach: { nazev: 'Šachované' }, rout: { nazev: 'Routované' }, sten: { nazev: 'Štenýř (8 kusů)' }, del: { nazev: 'Několikrát dělené', cary: 1 }, pol: { nazev: 'Několikrát polcené', cary: 1 }, kos: { nazev: 'Několikrát kosmo dělené', cary: 1 }, sik: { nazev: 'Několikrát šikmo dělené', cary: 1 } };
  const HEROLD = {
    brevno: { nazev: 'Břevno', max: 3, mod: ['snizene', 'zvysene', 'zuzene'], rez: ['vlnity', 'pilovity', 'cimburovy', 'oblakovy', 'oblouckovy'], mista: ['nahore', 'dole'] },
    kul: { nazev: 'Kůl', max: 3, mod: ['zuzene'], rez: ['vlnity', 'pilovity'], mista: ['vpravo', 'vlevo'] },
    kosme: { nazev: 'Kosmé břevno', max: 3, mod: ['zuzene'], rez: ['vlnity', 'pilovity', 'cimburovy'], mista: ['nahore', 'dole'] },
    sikme: { nazev: 'Šikmé břevno', max: 3, mod: ['zuzene'], rez: ['vlnity', 'pilovity', 'cimburovy'], mista: ['nahore', 'dole'] },
    krokev: { nazev: 'Krokev', max: 3, mod: ['prevracene', 'snizene'], rez: [], mista: ['nahore', 'dole'] },
    kriz: { nazev: 'Kříž (heroldský)', max: 1, mod: ['zuzene'], rez: ['vlnity', 'pilovity'], mista: ['nahore', 'dole'] },
    ondrejsky: { nazev: 'Ondřejský kříž', max: 1, mod: ['zuzene'], rez: [], mista: ['nahore', 'dole', 'vpravo', 'vlevo'] },
    hrot: { nazev: 'Hrot', max: 1, mod: ['snizene', 'vydute'], rez: [], mista: ['vpravo', 'vlevo'] },
    klin: { nazev: 'Klín', max: 1, mod: ['zkracene'], rez: [], mista: ['vpravo', 'vlevo'] },
    bok_p: { nazev: 'Pravý bok', max: 1, mod: [], rez: ['vlnity', 'pilovity'], mista: ['vlevo'], volny: 1 },
    bok_l: { nazev: 'Levý bok', max: 1, mod: [], rez: ['vlnity', 'pilovity'], mista: ['vpravo'], volny: 1 },
  };
  const MODY = { snizene: 'snížené', zvysene: 'zvýšené', zuzene: 'zúžené', prevracene: 'převrácené', vydute: 'vyduté', zkracene: 'zkrácené' };
  const MISTA = ['stred', 'na', 'pres', 'kolem', 'nahore', 'vpravo', 'vlevo', 'dole'];
  const POLOHY = { '': 'vzpřímeně', kosmo: 'kosmo', sikmo: 'šikmo', lezici: 'naležato', dolu: 'dolů' };
  const MAX_POCET = 12, MAX_HLOUBKA = 3, ZKRIZIT = ['mec', 'sekera', 'halapartna', 'sip', 'palcat', 'klic', 'klas', 'kladivo', 'srp', 'pochoden', 'roh', 'ryba', 'ostrev', 'lipova_ratolest', 'dubova_ratolest'];

  /* ================= čištění dat ================= */
  const jeT = (t, zal) => typeof t === 'string' && Object.prototype.hasOwnProperty.call(TINKTURY, t) ? t : zal;      // ne „constructor“ apod. z cizího souboru
  const cis = (x, a, b, zal) => { x = Number(x); return Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : zal; };
  const text = (x, max) => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, max) : '';
  const maKlic = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const RADY = { 1: '1', 2: '2', 3: '2,1', 4: '2,2', 5: '2,1,2', 6: '3,2,1', 7: '3,3,1', 8: '3,3,2', 9: '3,3,3', 10: '4,3,2,1', 11: '4,4,3', 12: '4,4,4' };
  /** Jaké rozmístění má skupina na svém místě; '' = obvyklé pro to místo (v blasonu se neuvádí). */
  function rozmisteni(g) {
    const n = g.n, r = String(g.rozm || '');
    if (n < 2) return '';
    if (r === 'kriz') return n === 2 && g.misto !== 'na' && g.misto !== 'kolem' ? 'kriz' : rozmisteni({ n, misto: g.misto });
    if (g.misto === 'na' || g.misto === 'pas') return '';
    const siroke = g.misto === 'nahore' || g.misto === 'dole', uzke = g.misto === 'vpravo' || g.misto === 'vlevo';
    if (r === 'vedle') return siroke || n === 2 && !uzke || g.misto === 'kolem' ? (g.misto === 'kolem' && n > 2 ? RADY[n] : '') : 'vedle';
    if (r === 'pod') return uzke ? '' : g.misto === 'kolem' ? (n > 2 ? RADY[n] : '') : 'pod';
    if (['kosmo', 'sikmo', 'kruh'].includes(r) && !siroke && !uzke && g.misto !== 'kolem') return r === 'kruh' && n < 3 ? '' : r;
    if (/^\d+(,\d+)+$/.test(r)) { const a = r.split(',').map(Number); if (a.every(x => x > 0 && x <= 6) && a.reduce((s, x) => s + x, 0) === n) return a.every(x => x === 1) ? rozmisteni({ n, misto: g.misto, rozm: 'pod' }) : r; }
    return siroke || uzke || n === 2 ? '' : RADY[n];
  }
  let mapaVl = {};
  function skupina(g, misto) {
    if (g && maKlic(mapaVl, g.id)) g = Object.assign({}, g, { id: mapaVl[g.id] });
    if (!g || !maKlic(FIG, g.id)) return null;
    const f = FIG[g.id], v = { id: g.id, t: g.t === 'opacna' ? 'opacna' : jeT(g.t, 'zlata'), b: null, c: null, n: Math.round(cis(g.n, 1, MAX_POCET, 1)), rozm: '', misto: MISTA.includes(g.misto) ? g.misto : 'stred', zrc: g.zrc ? 1 : 0, pol: maKlic(POLOHY, g.pol) ? g.pol : '', rost: g.rost && ['zver', 'baje', 'ptaci', 'vlastni'].includes(f.sk) ? 1 : 0, vel: Math.round(cis(g.vel, 0.4, 1.4, 1) * 100) / 100, dx: Math.round(cis(g.dx, -200, 200, 0)), dy: Math.round(cis(g.dy, -240, 240, 0)) };
    if (misto) v.misto = misto;
    for (const k of ['b', 'c']) if (f.casti[k] && jeT(g[k], null) && g[k] !== vychoziCast(f, k, v.t)) v[k] = g[k];
    v.rozm = rozmisteni(Object.assign({}, v, { rozm: g.rozm === 'kriz' && v.id === 'kladivka' ? '' : g.rozm }));
    if (v.rozm === 'kriz') v.pol = '';
    if (f.mnoz && v.n > 6) v.n = 6, v.rozm = rozmisteni(v);
    return v;
  }
  /** Výchozí tinktura části figury: předepsaná (růže má zlatý semeník), jinak stejná jako figura. */
  const vychoziCast = (f, k, t) => f.casti[k].vych || (t === 'opacna' ? 'opacna' : t);
  /** Skutečné tinktury skupiny {a, b, c}. */
  function tinkturyFigury(g) { const f = FIG[g.id], v = { a: g.t }; for (const k of Object.keys(f.casti)) v[k] = g[k] || vychoziCast(f, k, g.t); return v; }

  /** Dál dělené pole. */
  function podpole(p, vol) {
    const n = DELENI[p.deleni].n, q = Array.isArray(p.pole) ? p.pole : [], v = { deleni: p.deleni, rez: maKlic(REZY, p.rez) ? p.rez : 'rovny', pole: [] };
    for (let i = 0; i < n; i++) v.pole.push(obsah(q[i] || { vyp: { vz: 'plna', a: ['modra', 'stribrna', 'cervena', 'zlata'][i % 4] } }, false, vol));
    if (p.stredni) v.stredni = obsah(p.stredni, false, vol);
    return v;
  }
  const jeDelene = p => !!p && typeof p === 'object' && maKlic(DELENI, p.deleni) && DELENI[p.deleni].n > 1;
  function obsah(o, celek, vol) {
    o = o && typeof o === 'object' ? o : {}; vol = Object.assign({ v: 2, hl: 0 }, vol);
    const y = o.vyp || {}, vz = maKlic(VYPLNE, y.vz) ? y.vz : 'plna', a = jeT(y.a, 'modra');
    const v = { vyp: { vz, a }, poset: null, lem: null, hlava: null, pata: null, her: null, figs: [] };
    if (vz !== 'plna') { v.vyp.b = jeT(y.b, 'stribrna'); if (v.vyp.b === a) v.vyp.b = KOVY.includes(a) ? 'cervena' : 'stribrna'; }
    if (VYPLNE[vz].cary) { v.vyp.n = Math.round(cis(y.n, 3, 9, 5)); v.vyp.rez = maKlic(REZY, y.rez) ? y.rez : 'rovny'; }
    if (celek) v.vyp = { vz: 'plna', a: 'modra' };
    if (!celek && vz === 'plna' && o.poset && maKlic(FIG, o.poset.id)) v.poset = { id: o.poset.id === 'orlice_perizonium' ? 'orlice' : o.poset.id, t: jeT(o.poset.t, 'zlata') };
    if (!celek && jeDelene(o.pod) && vol.hl < MAX_HLOUBKA) { v.pod = podpole(o.pod, { v: vol.v, hl: vol.hl + 1 }); v.vyp = { vz: 'plna', a: v.pod.pole[0].vyp.a }; v.poset = null; }
    if (o.limec) v.limec = { t: jeT(o.limec.t, 'cervena'), n: Math.round(cis(o.limec.n, 3, 5, 3)) };
    const opac = celek || !!v.pod && !!dveTinktury(v.pod);
    if (o.lem) v.lem = { t: jeT(o.lem.t, 'cervena') };
    for (const k of ['hlava', 'pata']) if (o[k]) { v[k] = { t: jeT(o[k].t, k === 'pata' ? 'zelena' : 'stribrna'), rez: maKlic(REZY, o[k].rez) ? o[k].rez : 'rovny', fig: skupina(o[k].fig, 'pas') }; if (k === 'pata' && o[k].rez === 'oblouk') v[k].rez = 'oblouk'; if (v[k].fig && v[k].fig.t === 'opacna') v[k].fig.t = 'zlata'; }
    if (o.her && maKlic(HEROLD, o.her.typ)) { const h = o.her, d = HEROLD[h.typ]; v.her = { typ: h.typ, t: jeT(h.t, 'stribrna'), n: Math.round(cis(h.n, 1, d.max, 1)), mod: d.mod.includes(h.mod) ? h.mod : '', rez: d.rez.includes(h.rez) ? h.rez : 'rovny' }; if (v.her.n > 1 && h.typ !== 'krokev') v.her.mod = ''; if (v.her.n > 1 && v.her.mod === 'snizene') v.her.mod = ''; }
    // místa figur podle toho, jestli je v poli heroldská figura
    const zdroj = (Array.isArray(o.figs) ? o.figs : []).slice(0, 8);
    let stred = false;
    for (const g of zdroj) {
      const m = g && g.misto;
      let kde = MISTA.includes(m) ? m : 'stred';
      if (v.her) { if (kde === 'stred') kde = 'pres'; if (['nahore', 'dole', 'vpravo', 'vlevo'].includes(kde) && !HEROLD[v.her.typ].mista.includes(kde)) kde = HEROLD[v.her.typ].mista[kde === 'dole' || kde === 'vlevo' ? HEROLD[v.her.typ].mista.length - 1 : 0]; if (kde === 'na' && /^bok/.test(v.her.typ)) kde = 'pres'; }
      else if (kde === 'na' || kde === 'pres') kde = 'stred';
      if (kde === 'stred' && stred) kde = 'dole';
      const s = skupina(g && kde === 'na' && ['kriz', 'ondrejsky', 'krokev'].includes(v.her.typ) ? Object.assign({}, g, { n: Math.min(g.n, (v.her.typ === 'krokev' && vol.v > 1 ? 7 : 5) * v.her.n) }) : g, kde); if (s) { if (kde === 'stred') stred = true; if (s.t === 'opacna' && !opac) s.t = 'zlata'; v.figs.push(s); }
    }
    if (!v.her && !stred) v.figs.forEach(g => { if (g.misto === 'kolem' && !stred) { stred = true; Object.assign(g, skupina(g, 'stred')); } else if (g.misto === 'kolem') Object.assign(g, skupina(g, 'dole')); });
    v.figs.forEach((g, i) => { g._p = i; }); v.figs.sort((p, q) => MISTA.indexOf(p.misto) - MISTA.indexOf(q.misto) || p._p - q._p); v.figs.forEach(g => delete g._p);
    return v;
  }
  const prazdny = o => !o.pod && !o.limec && !o.lem && !o.hlava && !o.pata && !o.her && !o.figs.length;
  /** Rostoucí může být jen celé zvíře nebo pták, ne hlava, křídlo či spár. */
  const muzeRust = id => ['zver', 'baje', 'ptaci', 'vlastni'].includes(FIG[id].sk) && !/_hlava$|^orli_kridlo$|^spar$/.test(id);
  const prosty = o => o.vyp.vz === 'plna' && !o.poset && prazdny(o);

  function normalizuj(e) { return normal(e, 0); }
  function normal(e, uroven) {
    e = e && typeof e === 'object' ? e : {};
    if (!uroven) { mapaVl = {}; if (e.vlastni && typeof e.vlastni === 'object') for (const [id, d] of Object.entries(e.vlastni).slice(0, 60)) { const n = registruj(d); if (n && n !== id) mapaVl[id] = n; } }
    // nedělený štít s dál děleným polem je prostě dělený štít
    if (Array.isArray(e.pole) && !(maKlic(DELENI, e.deleni) && DELENI[e.deleni].n > 1) && e.pole[0] && jeDelene(e.pole[0].pod)) { const { pod, vyp, poset, ...zb } = e.pole[0]; void vyp; void poset; e = Object.assign({}, e, { deleni: pod.deleni, rez: pod.rez, pole: pod.pole, celek: zb, stredni: e.stredni || pod.stredni || null }); }
    const vol = { v: e.v === 1 ? 1 : 2, hl: 0 };
    const v = { v: vol.v, nazev: text(e.nazev, 80), heslo: text(e.heslo, 60).trim(), stit: maKlic(OZ.STITY, e.stit) ? e.stit : 'spanelsky', deleni: maKlic(DELENI, e.deleni) ? e.deleni : 'plny', rez: 'rovny', pole: [], celek: null, stredni: null };
    const n = DELENI[v.deleni].n; if (n > 1 && maKlic(REZY, e.rez)) v.rez = e.rez;
    const p = Array.isArray(e.pole) ? e.pole : [];
    for (let i = 0; i < n; i++) v.pole.push(obsah(p[i] || { vyp: { vz: 'plna', a: ['modra', 'stribrna', 'cervena', 'zlata'][i % 4] } }, false, vol));
    v.celek = obsah(n > 1 ? e.celek : null, true, vol);
    // opačné tinktury mají smysl jen přes štít složený z právě dvou tinktur
    const tt = dveTinktury(v);
    v.celek.figs.forEach(g => { if (g.t === 'opacna' && !tt) { g.t = 'zlata'; g.b = g.c = null; } });
    if (e.stredni) v.stredni = obsah(e.stredni, false, vol);
    v.prilba = maKlic(OZ.PRILBY, e.prilba) ? e.prilba : 'zadna';
    const k = e.pokryv || {}; v.pokryv = { a: jeT(k.a, 'modra'), b: jeT(k.b, 'zlata') };
    v.ozdoba = ['tocenice', 'korunka'].includes(e.ozdoba) ? e.ozdoba : '';
    v.klenot = null;
    if (v.prilba === 'zadna') v.ozdoba = '';
    else if (e.klenot) { const q = e.klenot, d = maKlic(OZ.DOPLNKY, q.doplnek) ? q.doplnek : 'zadny', f = skupina(q.fig, 'stred'); if (f) { f.n = 1; f.rozm = ''; if (f.t === 'opacna') f.t = 'zlata'; } if (f || d !== 'zadny') v.klenot = { doplnek: d, da: jeT(q.da, v.pokryv.a), db: jeT(q.db, v.pokryv.b), fig: f }; }
    if (uroven) return v;
    /* ---------- mimo štít ---------- */
    if (e.druhy && typeof e.druhy === 'object') { v.druhy = normal(Object.assign({}, e.druhy, { heslo: '', v: vol.v }), 1); delete v.druhy.v; }
    const jedna = (g, sm) => { const s = skupina(g, 'stred'); if (!s || sm && !sm(FIG[s.id])) return null; const q = { id: s.id, t: s.t === 'opacna' ? 'zlata' : s.t }; for (const k of ['b', 'c']) if (s[k] && s[k] !== 'opacna') q[k] = s[k]; return q; };
    if (e.koruna && maKlic(OZ.KORUNY, e.koruna.typ) && !(v.druhy && (v.prilba !== 'zadna' || v.druhy.prilba !== 'zadna'))) v.koruna = { typ: e.koruna.typ };
    if (e.odznak && maKlic(OZ.ODZNAKY, e.odznak.typ) && !v.druhy) { const o = e.odznak, za = o.typ === 'zkrizene', f = jedna(o.fig, x => za ? ZKRIZIT.includes(x.id) : o.typ === 'kriz' ? ZA_STIT.includes(x.id) : ['krize', 'nebe', 'vlastni'].includes(x.sk)) || (za ? { id: 'mec', t: 'stribrna', b: 'zlata' } : { id: 'kriz_tlapaty', t: 'cervena' }); v.odznak = { typ: o.typ, fig: f }; if (['retez', 'stuha'].includes(o.typ)) v.odznak.t = jeT(o.t, o.typ === 'retez' ? 'zlata' : 'cervena'); }
    if (e.stitonosi && typeof e.stitonosi === 'object') { const q = e.stitonosi, sm = x => STITONOSI.includes(x.id) || x.sk === 'vlastni', p = jedna(q.p, sm), l = jedna(q.l, sm); if (p || l) { v.stitonosi = { p, l, puda: null }; if (q.puda && maKlic(OZ.PUDY, q.puda.typ)) v.stitonosi.puda = { typ: q.puda.typ, t: jeT(q.puda.t, q.puda.typ === 'travnik' ? 'zelena' : 'zlata') }; } }
    const pouz = pouziteVlastni(v); if (pouz.length) { v.vlastni = {}; for (const id of pouz) v.vlastni[id] = FIG[id].def; }
    return v;
  }
  const STITONOSI = ['lev', 'lev_koruna', 'lev_dvouocasy', 'lev_cesky', 'gryf', 'vlk', 'kun', 'jednorozec', 'jelen', 'drak', 'cap', 'havran', 'kohout', 'sova'], ZA_STIT = ['kriz_tlapaty', 'kriz_maltezsky', 'kriz_jetelovy', 'kriz_liliovy', 'kriz_kotvovy', 'kriz_recky'];
  /** Všechny figury v erbu (skupiny i jednotlivé) – funkce dostane každou jednou. */
  function kazdaFigura(e, f) {
    const obs = o => { if (!o) return; o.figs.forEach(f); for (const k of ['hlava', 'pata']) if (o[k] && o[k].fig) f(o[k].fig); if (o.poset) f(o.poset); if (o.pod) { o.pod.pole.forEach(obs); obs(o.pod.stredni); } };
    for (const x of [e, e.druhy]) if (x) { x.pole.forEach(obs); obs(x.celek); obs(x.stredni); if (x.klenot && x.klenot.fig) f(x.klenot.fig); }
    if (e.stitonosi) for (const k of ['p', 'l']) if (e.stitonosi[k]) f(e.stitonosi[k]); if (e.odznak) f(e.odznak.fig);
  }
  function pouziteVlastni(e) { const s = new Set(); kazdaFigura(e, g => { if (FIG[g.id].def) s.add(g.id); }); return [...s].sort(); }
  const poRegistraci = [];
  /** Zařadí figuru převedenou ze SVG mezi ostatní; vrací její id (otisk obsahu) nebo null. */
  function registruj(d) { const f = VL.figura(d); if (!f) return null; if (!maKlic(FIG, f.id)) { FIG[f.id] = f; poRegistraci.forEach(q => q(f)); } return f.id; }

  /* ================= spojení dvou erbů ================= */
  /** Štít erbu jako obsah jednoho pole. */
  function jakoPole(e) { e = normalizuj(e); if (e.pole.length === 1) return kopie(e.pole[0]); const p = Object.assign(kopie(e.celek), { pod: { deleni: e.deleni, rez: e.rez, pole: kopie(e.pole) } }); if (e.stredni) p.pod.stredni = kopie(e.stredni); return p; }
  const kopie = o => JSON.parse(JSON.stringify(o));
  const SMEROVE = f => ['zver', 'baje', 'ptaci', 'voda'].includes(f.sk) && !['jeleni_hlava', 'byci_hlava', 'sova', 'rak', 'musle', 'vcela'].includes(f.id);
  /** Heraldická kurtoazie: zvířata prvního erbu se obrátí ke druhému. */
  function obrat(e) { e = kopie(normalizuj(e)); kazdaFigura(e, g => { if (SMEROVE(FIG[g.id]) && 'zrc' in g) g.zrc = g.zrc ? 0 : 1; }); return normalizuj(e); }
  const SPOJENI = { vedle: { nazev: 'Dva štíty vedle sebe' }, polcene: { nazev: 'Polcený štít' }, ctvrcene: { nazev: 'Čtvrcený štít' }, stitek: { nazev: 'Druhý erb ve středním štítku' } };
  function spoj(a, b, jak, volby) {
    a = kopie(normalizuj(a)); b = kopie(normalizuj(b)); if (volby && volby.kurtoazie) a = kopie(obrat(a));
    const nazev = [a.nazev, b.nazev].filter(Boolean).join(' a '), vl = Object.assign({}, a.vlastni, b.vlastni), zb = Object.assign({}, a, { nazev, vlastni: vl, v: 2 }); delete zb.druhy;
    if (jak === 'vedle') { const d = Object.assign({}, b); for (const k of ['druhy', 'koruna', 'odznak', 'stitonosi', 'vlastni', 'v']) delete d[k]; delete zb.odznak; return normalizuj(Object.assign(zb, { druhy: d })); }
    if (jak === 'stitek') return normalizuj(Object.assign(zb, { stredni: jakoPole(b) }));
    const p = jakoPole(a), q = jakoPole(b); return normalizuj(Object.assign(zb, { deleni: jak === 'ctvrcene' ? 'ctvrceny' : 'polceny', rez: 'rovny', pole: jak === 'ctvrcene' ? [p, q, q, p] : [p, q], celek: null, stredni: null }));
  }
  /** Jsou-li pole štítu prostá a dohromady přesně dvou tinktur, vrátí [t1, t2]. */
  function dveTinktury(e) { if (e.pole.length < 2 || !e.pole.every(prosty)) return null; const s = [...new Set(e.pole.map(p => p.vyp.a))]; return s.length === 2 ? s : null; }
  const novy = () => normalizuj({ pole: [{ vyp: { vz: 'plna', a: 'modra' }, figs: [{ id: 'lev', t: 'zlata', b: 'cervena' }] }] });

  /* ================= oblasti (mnohoúhelníky přes Clipper) ================= */
  const MER = 100;
  const doC = r => r.map(p => p.map(q => ({ X: Math.round(q[0] * MER), Y: Math.round(q[1] * MER) }))), zC = r => r.map(p => p.map(q => [q.X / MER, q.Y / MER]));
  function op(a, b, typ) { if (!a.length) return typ === 1 ? b : []; const c = new CL.Clipper(), v = new CL.Paths(); c.AddPaths(doC(a), CL.PolyType.ptSubject, true); if (b.length) c.AddPaths(doC(b), CL.PolyType.ptClip, true); c.Execute([CL.ClipType.ctIntersection, CL.ClipType.ctUnion, CL.ClipType.ctDifference][typ], v, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero); return zC(v); }
  const prunik = (a, b) => op(a, b, 0), sjednot = (a, b) => op(a, b, 1), rozdil = (a, b) => op(a, b, 2);
  function zmensi(r, d) { const c = new CL.ClipperOffset(4, 0.25 * MER), v = new CL.Paths(); c.AddPaths(CL.Clipper.SimplifyPolygons(doC(r), CL.PolyFillType.pftNonZero), CL.JoinType.jtMiter, CL.EndType.etClosedPolygon); c.Execute(v, -d * MER); return zC(v); }
  const plochaMn = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
  const plocha = r => r.reduce((s, p) => s + plochaMn(p), 0);
  function obal(r) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of r) for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; }
  function teziste(r) { let a = 0, x = 0, y = 0; for (const p of r) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const k = p[j][0] * p[i][1] - p[i][0] * p[j][1]; a += k; x += (p[j][0] + p[i][0]) * k; y += (p[j][1] + p[i][1]) * k; } return a ? [x / 3 / a, y / 3 / a] : [0, 0]; }
  function uvnitr(r, x, y) { let c = false; for (const p of r) for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
  const cesta = r => r.map(p => p.map((q, i) => (i ? 'L' : 'M') + Math.round(q[0] * 10) / 10 + ' ' + Math.round(q[1] * 10) / 10).join('') + 'Z').join('');
  /** Souvislé části (díry se připojí ke svému vnějšímu obrysu). */
  function casti(r) { const ven = r.filter(p => plochaMn(p) > 0).map(p => [p]), diry = r.filter(p => plochaMn(p) < 0); for (const d of diry) { const k = ven.find(v => uvnitr([v[0]], d[0][0], d[0][1])); if (k) k.push(d); } return ven; }
  const obdelnik = (x, y, w, h) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];

  /** Oblast štítu jako mnohoúhelník. */
  const pamet = {};
  function stitOblast(id) { return pamet[id] || (pamet[id] = op(V.lomena(V.D(OZ.STITY[id].d), 14).map(l => l.b), [], 1)); }

  /* ---------- řezy ---------- */
  /** Tvar řezu: t = poloha po čáře v periodách → [podél (v periodách), kolmo (v amplitudách, + = k horní straně)]. */
  const TVAR = {
    vlnity: { p: 1, a: 0.17, k: 16, f: t => [t, Math.sin(t * 2 * Math.PI)] },
    cimburovy: { p: 1, a: 0.24, b: [[0, -1], [0.5, -1], [0.5, 1], [1, 1], [1, -1]], posun: 0.25 },
    pilovity: { p: 0.8, a: 0.36, b: [[0, -1], [0.5, 1]] },
    oblakovy: { p: 1.25, a: 0.2, k: 28, f: t => [t - 0.13 * Math.sin(t * 4 * Math.PI), Math.sin(t * 2 * Math.PI)] },
    oblouckovy: { p: 0.9, a: 0.3, k: 10, f: t => [t, 1 - 2 * Math.abs(Math.sin(t * Math.PI))] },
  };
  /** Lomená čára z P do Q daného řezu, přetažená daleko za oba konce; per = délka periody, faze v periodách. */
  function rezana(P, Q, rez, per, faze) {
    const d = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, u = [(Q[0] - P[0]) / d, (Q[1] - P[1]) / d], n = [u[1], -u[0]], S = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], E = 900;
    const b = (s, k) => [S[0] + u[0] * s + n[0] * k, S[1] + u[1] * s + n[1] * k], tv = TVAR[rez];
    if (!tv) return { c: [b(-E, 0), b(E, 0)], n, u };
    const p = per * tv.p, a = p * tv.a, m = Math.ceil(E / p), c = [];
    for (let i = -m; i < m; i++) { if (tv.b) for (const [t, k] of tv.b) c.push(b((i + t + (faze || 0) + (tv.posun || 0)) * p, k * a)); else for (let j = 0; j < tv.k; j++) { const [t, k] = tv.f(j / tv.k); c.push(b((i + t + (faze || 0)) * p, k * a)); } }
    return { c, n, u };
  }
  /** Polorovina nad řezem (na straně normály: u čáry zleva doprava nahoře, shora dolů vpravo pro diváka). */
  function nad(P, Q, rez, per, faze) { const r = rezana(P, Q, rez, per, faze), c = r.c, z = c[c.length - 1], s = c[0], E = 1200, m = [...c, [z[0] + r.n[0] * E, z[1] + r.n[1] * E], [s[0] + r.n[0] * E, s[1] + r.n[1] * E]]; return op([plochaMn(m) < 0 ? m.reverse() : m], [], 1); }
  /** Pás kolem osy P–Q šířky w. Vlnitý má kraje souběžné, pilovitý proti sobě, ostatní řezy jen na horním kraji. */
  function pas(P, Q, w, rez, per) {
    const d = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, n = [(Q[1] - P[1]) / d * w / 2, -(Q[0] - P[0]) / d * w / 2];
    const po = (z, r, f) => nad([P[0] + n[0] * z, P[1] + n[1] * z], [Q[0] + n[0] * z, Q[1] + n[1] * z], r, per, f), dol = rez === 'vlnity' ? 'vlnity' : rez === 'pilovity' ? 'pilovity' : 'rovny';
    return rozdil(po(-1, dol, dol === 'pilovity' ? 0.5 : 0), po(1, rez, 0));
  }

  /* ---------- dělení štítu na pole ---------- */
  function rozdel(R, typ, rez) {
    const b = obal(R), [tx, ty] = teziste(R), L = b.x0, W = b.w, H = b.h, per = Math.max(W, 200) / 6.5, k = Math.min(W, H);
    const vod = y => nad([L, y], [L + W, y], rez, per), svi = x => nad([x, b.y0], [x, b.y1], rez, per);   // svi = divákovo vpravo
    const a = (...r) => r.reduce((p, q) => prunik(p, q), R), bez = (p, q) => rozdil(p, q);
    const KOS = () => nad([L, b.y0], [L + W, b.y0 + (H >= W ? W : k)], rez, per), SIK = () => nad([L, b.y0 + (H >= W ? W : k)], [L + W, b.y0], rez, per);
    switch (typ) {
      case 'deleny': { const h = vod(ty); return [a(h), bez(R, h)]; }
      case 'polceny': { const l = svi(tx); return [bez(R, l), a(l)]; }
      case 'ctvrceny': { const h = vod(ty), l = svi(tx); return [bez(a(h), l), a(h, l), bez(bez(R, h), l), bez(a(l), h)]; }
      case 'kosmo': { const h = KOS(); return [a(h), bez(R, h)]; }
      case 'sikmo': { const h = SIK(); return [a(h), bez(R, h)]; }
      case 'kosmo_ctvrceny': { const p = KOS(), q = SIK(); return [a(p, q), bez(a(q), p), bez(a(p), q), bez(bez(R, p), q)]; }
      case 'deleny2': { const h1 = vod(b.y0 + H * 0.31), h2 = vod(b.y0 + H * 0.62); return [a(h1), bez(a(h2), h1), bez(R, h2)]; }
      case 'polceny2': { const l1 = svi(L + W / 3), l2 = svi(L + W * 2 / 3); return [bez(R, l1), bez(a(l1), l2), a(l2)]; }
      case 'del_dole': { const h = vod(ty), l = nad([tx, b.y0], [tx, b.y1], 'rovny', per), d = bez(R, h); return [a(h), bez(d, l), prunik(d, l)]; }
      case 'del_nahore': { const h = vod(ty), l = nad([tx, b.y0], [tx, b.y1], 'rovny', per), d = a(h); return [bez(d, l), prunik(d, l), bez(R, h)]; }
      case 'pol_vlevo': { const l = svi(tx), h = nad([L, ty], [L + W, ty], 'rovny', per), d = a(l); return [bez(R, l), prunik(d, h), bez(d, h)]; }
      default: return [R];
    }
  }

  /* ---------- výplň pole: vrací [{t, r}] ---------- */
  function vyplnit(R, y) {
    const v = [{ t: y.a, r: R }]; if (y.vz === 'plna') return v;
    const b = obal(R), [tx, ty] = teziste(R), m = [];
    if (y.vz === 'sach') { const s = Math.max(b.w, b.h * 0.8) / 6, x0 = b.cx - s * 3; for (let i = -1; i < 8; i++) for (let j = 0; j * s < b.h; j++) if ((i + j) & 1) m.push(obdelnik(x0 + i * s, b.y0 + j * s, s, s)[0]); }
    else if (y.vz === 'rout') { const w = Math.max(b.w, b.h * 0.7) / 5, h = w * 1.45; for (let i = -1; i < 7; i++) for (let j = -1; (j - 1) * h < b.h; j++) { const x = b.cx - w * 2.5 + i * w, q = b.y0 + j * h + h / 2; m.push([[x, q - h / 2], [x + w / 2, q], [x, q + h / 2], [x - w / 2, q]]); } }
    else if (y.vz === 'sten') { const E = 1500, k = Math.min(1, b.h / b.w), u = [[-1, 0], [-1, -k], [0, -1], [1, -k], [1, 0], [1, k], [0, 1], [-1, k]].map(([p, q]) => [tx + p * E, ty + q * E]); for (let i = 0; i < 8; i += 2) m.push([[tx, ty], u[i], u[(i + 1) % 8]]); }
    else {
      const n = y.n, per = Math.max(b.w, 160) / 6.5, kus = [];
      const cara = y.vz === 'del' ? i => nad([b.x0, b.y0 + b.h * i / (n + 1)], [b.x1, b.y0 + b.h * i / (n + 1)], y.rez, per)
        : y.vz === 'pol' ? i => nad([b.x1 - b.w * (n + 1 - i) / (n + 1), b.y1], [b.x1 - b.w * (n + 1 - i) / (n + 1), b.y0], y.rez, per)
          : i => { const q = -0.5 + i / (n + 1), s = (b.w + b.h) * 0.8 * q, h = Math.min(b.w, b.h), z = y.vz === 'kos' ? 1 : -1; const c = [b.cx + (z > 0 ? -1 : 1) * s * 0.7071, b.y0 + b.h * 0.47 + s * 0.7071]; return nad([c[0] - h, c[1] - h * z], [c[0] + h, c[1] + h * z], y.rez, per); };
      for (let i = 1; i <= n; i += 2) kus.push(i < n ? rozdil(cara(i + 1), cara(i)) : rozdil(obdelnik(b.x0 - 900, b.y0 - 900, b.w + 1800, b.h + 1800), cara(i)));
      v.push({ t: y.b, r: prunik(R, kus.reduce((p, q) => sjednot(p, q))) }); return v;
    }
    v.push({ t: y.b, r: prunik(R, op(m.map(p => plochaMn(p) < 0 ? p.reverse() : p), [], 1)) }); return v;
  }

  /* ---------- heroldské figury ---------- */
  let VER = 2, STIT = 'spanelsky';            // verze rozmístění a tvar štítu právě sestavovaného erbu (nastavuje scena)
  const tlKrokve = (n, nabita) => (nabita && VER > 1 ? [0, 0.26, 0.17, 0.125] : [0, 0.26, 0.15, 0.1])[n];
  /** nabita = nese figury (víc krokví pak zesílí, aby na nich figury byly vidět). */
  function herold(R, h, nabita) {
    const b = obal(R), [tx, ty] = teziste(R), W = b.w, H = b.h, n = h.n, uz = h.mod === 'zuzene' ? 0.5 : 1, per = Math.max(W, 200) / 6.5, kr = Math.min(W, H);
    const s = [0, 0.28, 0.17, 0.115][n] * uz, r = [0, 0, 0.32, 0.25][n], osy = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * r);
    const vse = p => prunik(R, p.reduce((a, q) => sjednot(a, q)));
    switch (h.typ) {
      case 'brevno': { const y = h.mod === 'snizene' ? b.y0 + H * 0.62 : h.mod === 'zvysene' ? b.y0 + H * 0.3 : ty; return vse(osy.map(o => pas([b.x0, y + o * H], [b.x1, y + o * H], s * H, h.rez, per))); }
      case 'kul': return vse(osy.map(o => pas([tx + o * W, b.y0], [tx + o * W, b.y1], s * W * 1.04, h.rez, per)));
      case 'kosme': case 'sikme': { const z = h.typ === 'kosme' ? 1 : -1, k = H >= W ? W : kr, P = z > 0 ? [b.x0, b.y0] : [b.x0, b.y0 + k], Q = z > 0 ? [b.x1, b.y0 + k] : [b.x1, b.y0], d = Math.hypot(W, k), nx = (Q[1] - P[1]) / d, ny = -W / d; return vse(osy.map(o => { const q = -o * kr * 1.05; return pas([P[0] + nx * q, P[1] + ny * q], [Q[0] + nx * q, Q[1] + ny * q], s * kr * 0.94, h.rez, per); })); }
      case 'krokev': {
        const pre = h.mod === 'prevracene', t = tlKrokve(n, nabita) * H, kk = [0, 0, 0.27, 0.2][n] * H, y0 = h.mod === 'snizene' ? 0.24 * H : -0.025 * H, sk = H * 0.62, m = [];
        for (let i = 0; i < n; i++) { const y = y0 + i * kk, yb = q => pre ? b.y1 - q : b.y0 + q, u = 3; const p = [[tx, yb(y)], [tx + W / 2 * u, yb(y + sk * u)], [tx + W / 2 * u, yb(y + t + sk * u)], [tx, yb(y + t)], [tx - W / 2 * u, yb(y + t + sk * u)], [tx - W / 2 * u, yb(y + sk * u)]]; m.push([plochaMn(p) < 0 ? p.reverse() : p]); }
        return vse(m);
      }
      case 'kriz': return vse([pas([tx, b.y0], [tx, b.y1], 0.23 * W * uz, h.rez, per), pas([b.x0, ty], [b.x1, ty], 0.23 * kr * uz, h.rez, per)]);
      case 'ondrejsky': { const k = H >= W ? W : kr, w = 0.2 * kr * uz; return vse([pas([b.x0, b.y0], [b.x1, b.y0 + k], w, 'rovny', per), pas([b.x0, b.y0 + k], [b.x1, b.y0], w, 'rovny', per)]); }
      case 'hrot': case 'klin': {
        const kl = h.typ === 'klin', v0 = kl ? (h.mod === 'zkracene' ? b.y0 + H * 0.6 : b.y1) : h.mod === 'snizene' ? b.y0 + H * 0.45 : b.y0, z0 = kl ? b.y0 - 1 : b.y1 + 1, p = [[tx, v0 === b.y0 ? v0 - 1 : v0]], N = 14, vy = h.mod === 'vydute';
        // vydutý hrot: strany prohnuté dovnitř
        const bok = zn => Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [tx + zn * W / 2 * (vy ? Math.pow(t, 2.4) * 0.9 + t * 0.1 : t), v0 + (z0 - v0) * (vy ? 1 - Math.pow(1 - t, 1.35) : t)]; });
        const m = [...p, ...bok(1).slice(1), ...bok(-1).slice(1).reverse()]; return prunik(R, [plochaMn(m) < 0 ? m.reverse() : m]);
      }
      case 'bok_p': return rozdil(R, nad([b.x0 + W * 0.25, b.y0], [b.x0 + W * 0.25, b.y1], h.rez, per));
      case 'bok_l': return prunik(R, nad([b.x1 - W * 0.25, b.y0], [b.x1 - W * 0.25, b.y1], h.rez, per));
    }
    return [];
  }

  /* ================= rozmístění obecných figur ================= */
  const obrysy = {};
  /** Konvexní obal a střed figury (v jejích souřadnicích), po otočení/zrcadlení; normalizováno na větší rozměr 1. */
  function tvarFigury(id, zrc, uhel, rost) {
    const kl = [id, zrc, uhel, rost].join('|'); if (obrysy[kl]) return obrysy[kl];
    let z = obrysy['_' + id]; if (!z) { const c = FIG[id].kresba().flatMap(q => q.p); z = obrysy['_' + id] = { b: V.konvexni(c.flatMap(q => V.lomena(q, 5).flatMap(l => l.b))), o: V.obal(c), v: c.flatMap(q => V.lomena(q, 3).flatMap(l => l.b)) }; }
    let o = z.o, h = z.b; if (rost) { const y1 = o.y0 + o.h * 0.6, u = z.v.filter(p => p[1] <= y1); h = V.konvexni(u); const xs = u.map(p => p[0]); o = { x0: Math.min(...xs), x1: Math.max(...xs), y0: o.y0, y1 }; }
    const cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2, m = V.matice({ zrc, uhel }), b = h.map(p => V.naBod(m, p[0] - cx, p[1] - cy));
    const x0 = Math.min(...b.map(p => p[0])), x1 = Math.max(...b.map(p => p[0])), y0 = Math.min(...b.map(p => p[1])), y1 = Math.max(...b.map(p => p[1])), k = 1 / Math.max(x1 - x0, y1 - y0), sx = (x0 + x1) / 2, sy = (y0 + y1) / 2;
    const s = Math.max(1, Math.floor(b.length / 26)), hul = b.filter((_, i) => i % s === 0 || b.length < 30).map(p => [(p[0] - sx) * k, (p[1] - sy) * k]);
    return obrysy[kl] = { h: hul, w: (x1 - x0) * k, v: (y1 - y0) * k, plnost: Math.abs(plochaMn(b)) * k * k / ((x1 - x0) * k * (y1 - y0) * k), k, cx, cy, sx, sy, zrc, uhel, rost: rost ? o.y1 : null };
  }
  /** Matice pro figuru: střed v bodě [x, y], velikost vel (větší rozměr v jednotkách štítu). */
  function maticeFigury(tv, x, y, vel) { const k = vel * tv.k, m = V.matice({ k, zrc: tv.zrc, uhel: tv.uhel }); return [m[0], m[1], m[2], m[3], x - tv.sx * k - (m[0] * tv.cx + m[2] * tv.cy), y - tv.sy * k - (m[1] * tv.cx + m[3] * tv.cy)]; }
  const UHLY = { '': 0, kosmo: -45, sikmo: 45, lezici: -90, dolu: 180 };

  /** Polohy v násobcích velikosti: [{x, y, u}] pro n figur a rozmístění. */
  function mrizka(n, rozm, w, h) {
    const mz = 0.2 * Math.max(w, h) * (n > 6 ? 0.7 : 1), sx = w + mz, sy = h + mz * 0.8, v = [];
    if (rozm === 'kriz') return [{ x: 0, y: 0, u: -45 }, { x: 0, y: 0, u: 45 }];
    if (rozm === 'kosmo' || rozm === 'sikmo') { const z = rozm === 'kosmo' ? 1 : -1, s = Math.min(Math.max(w, h) * 1.02, Math.hypot(w, h) * 0.86); for (let i = 0; i < n; i++) v.push({ x: z * (i - (n - 1) / 2) * s * 0.75, y: (i - (n - 1) / 2) * s * 0.88 }); return v; }
    if (rozm === 'kruh') { const s = Math.max(w, h) * 1.12, r = s / 2 / Math.sin(Math.PI / n); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + 2 * Math.PI * i / n; v.push({ x: Math.cos(a) * r, y: Math.sin(a) * r }); } return v; }
    const rady = rozm === 'pod' ? Array(n).fill(1) : rozm === 'vedle' || !rozm ? [n] : rozm.split(',').map(Number);
    rady.forEach((p, j) => { for (let i = 0; i < p; i++) v.push({ x: (i - (p - 1) / 2) * sx, y: (j - (rady.length - 1) / 2) * sy }); });
    return v;
  }
  /** Největší velikost, při které se rozmístění vejde do oblasti. Vrací {k, x, y}. */
  function najdi(R, body, pevne) {
    const b = obal(R), [tx, ty] = teziste(R); if (!R.length || b.w < 2 || b.h < 2) return { k: 0, x: tx, y: ty };
    const sedi = (k, x, y) => { for (const [px, py] of body) if (!uvnitr(R, x + px * k, y + py * k)) return false; return true; };
    const roz = body.reduce((m, p) => Math.max(m, Math.abs(p[0]), Math.abs(p[1])), 0.01), kMax = Math.max(b.w, b.h) / roz;
    let nej = { k: 0, x: tx, y: ty };
    const zkus = (x, y) => { if (nej.k && !sedi(nej.k * 1.004, x, y)) return; let a = nej.k * 1.004 || 0, c = kMax; if (!a && !sedi(0.01, x, y)) return; for (let i = 0; i < 13; i++) { const s = (a + c) / 2; if (sedi(s, x, y)) a = s; else c = s; } if (a > nej.k) nej = { k: a, x, y }; };
    if (pevne) { zkus(pevne[0], pevne[1]); return nej; }
    zkus(tx, ty); const N = 10; let dx = b.w / N, dy = b.h / N;
    const sour = Math.abs(tx - b.cx) < b.w * 0.012;            // souměrná oblast → figury drž na ose
    for (let j = 1; j < N; j++) { const y = b.y0 + dy * j; if (sour) zkus(b.cx, y); else for (let i = 1; i < N; i++) zkus(b.x0 + dx * i, y); }
    for (let kr = 0; kr < 5; kr++) { dx /= 2; dy /= 2; const { x, y } = nej; for (const [i, j] of sour ? [[0, -1], [0, 1]] : [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, 1], [-1, 1], [1, -1]]) zkus(x + i * dx, y + j * dy); }
    // u úzkých oblastí je stejně dobrých míst víc: posuň se co nejblíž těžišti, dokud se to (skoro) vejde
    if (nej.k) { let prv = null; for (const u of [0.975, 0.94, 0.9]) for (let i = 0; i <= 12; i++) { const s = 1 - i / 12, x = nej.x + (tx - nej.x) * s, y = nej.y + (ty - nej.y) * s; if (sedi(nej.k * u, x, y)) { const v = { k: nej.k * u, x, y }; prv = prv || v; if (Math.hypot(x - tx, (y - ty) * 0.6) < 0.07 * Math.min(b.w, b.h)) return v; break; } } if (prv) return prv; }
    return nej;
  }
  const okraj = R => { const b = obal(R); return Math.max(2.5, Math.min(15, 0.06 * Math.min(b.w, b.h))); };
  /** Rozmístí skupinu do jedné oblasti → [{x, y, vel, tv}]. */
  function doOblasti(R, g, n, rozm, volby) {
    volby = volby || {};
    const zakl = tvarFigury(g.id, g.zrc, UHLY[g.pol] || 0, g.rost);
    const uzsi = zmensi(R, okraj(R) * (volby.okraj == null ? 1 : volby.okraj)), O = uzsi.length ? uzsi : R;
    const mr = volby.body || mrizka(n, rozm, zakl.w, zakl.v), tv = mr.map(p => p.u ? tvarFigury(g.id, p.u > 0 && maZrcadlit(g.id) ? 1 - g.zrc : g.zrc, p.u, 0) : zakl);
    let v;
    if (volby.body) { v = { k: Infinity }; mr.forEach((p, i) => { const q = najdi(O, tv[i].h, [p.x, p.y]); v.k = Math.min(v.k, q.k); }); v.x = v.y = 0; }
    else { const body = []; mr.forEach((p, i) => { for (const q of tv[i].h) body.push([p.x + q[0], p.y + q[1]]); }); v = najdi(O, V.konvexni(body).concat(mr.flatMap((p, i) => [[p.x, p.y], ...tv[i].h.filter((_, j) => j % 4 === 0).map(q => [p.x + q[0] * 0.55, p.y + q[1] * 0.55])])), volby.pevne); }
    if (!(v.k > 0) || !Number.isFinite(v.k)) v = nouzove(R, mr, tv, !!volby.body);
    const zmen = (n === 1 ? (zakl.plnost > 0.72 && volby.velka ? 0.8 : volby.velka ? 0.95 : 0.86) : 0.95) * (g.vel || 1);
    const kk = v.k * zmen;
    // zmenšená skupina drží rozestupy z plné velikosti, ať je pole vyplněné rovnoměrně
    const roz = volby.body ? 1 : v.k * (0.5 + 0.5 * Math.min(1.1, g.vel || 1));
    return mr.map((p, i) => ({ x: v.x + p.x * roz + (g.dx || 0), y: v.y + p.y * roz + (g.dy || 0), vel: kk, tv: tv[i] }));
  }
  /** Když se do úzkého kousku nic nevejde, nakreslí se skupina aspoň drobně u těžiště – popis a obraz musí souhlasit. */
  function nouzove(R, mr, tv, pevne) { const c = casti(R).sort((p, q) => plocha(q) - plocha(p))[0] || R, b = obal(c), [x, y] = teziste(c), roz = Math.max(1, ...mr.map(p => Math.max(Math.abs(p.x), Math.abs(p.y)) * 2 + 1)); return { k: Math.max(4, Math.min(b.w, b.h) * 0.5 / (pevne ? 3 : roz)), x: pevne ? 0 : x, y: pevne ? 0 : y }; }
  const maZrcadlit = id => ['klic', 'sekera', 'halapartna', 'srp', 'pochoden', 'roh', 'ryba', 'lipova_ratolest', 'dubova_ratolest', 'ostrev', 'klas'].includes(id);

  /** Kolik figur „kolem“ stojí po které straně heroldské figury (nezávisle na tvaru štítu, řídí se tím kresba i popis);
      null = jediný zbylý kus pole, platí obvyklé řady. */
  function kolemKolik(h, n, rozm) {
    const r = /^\d+,\d+$/.test(rozm || '') ? rozm.split(',').map(Number) : null, pul = Math.ceil(n / 2);
    switch (h.typ) {
      case 'brevno': case 'kosme': case 'sikme': return r ? { nahore: r[0], dole: r[1] } : { nahore: pul, dole: n - pul };
      case 'kul': case 'hrot': case 'klin': return r ? { vpravo: r[0], vlevo: r[1] } : { vpravo: pul, vlevo: n - pul };
      case 'krokev': { const boky = r && !(r[0] & 1) ? r[0] : n < 2 ? 0 : 2 * Math.round(n / 3); return h.mod === 'prevracene' ? { nahore: n - boky, dole: boky } : { nahore: boky, dole: n - boky }; }
      case 'kriz': { const c = Math.floor(n / 4), z = n % 4; return { nahore: 2 * c + Math.min(2, z), dole: 2 * c + Math.max(0, z - 2) }; }
      case 'ondrejsky': { const c = Math.floor(n / 4), z = n % 4; return { nahore: c + (z & 1), vpravo: c + (z > 1 ? 1 : 0), vlevo: c + (z > 1 ? 1 : 0), dole: c }; }
      default: return null;
    }
  }
  /** Rozmístí všechny skupiny obsahu do oblasti R; H = oblast heroldské figury nebo null. Vrací [{g, i, mista}]. */
  function rozmistit(R, H, o) {
    const b = obal(R), v = [];
    const kusyBez = h => casti(rozdil(R, h)).filter(p => plocha(p) > plocha(R) * 0.012); let kusy = H ? kusyBez(H) : null;
    if (H && VER > 1) { const k = kusyBez(zmensi(H, -0.5)); if (k.length > kusy.length) kusy = k; }   // figura přesně k okraji štítu: kusy by zůstaly spojené čarou nulové šířky
    const T = kusy && kusy.map(p => { const [x, y] = teziste(p); return { p, x, y }; });
    const [tx, ty] = teziste(H || R), h = o.her;
    const jsou = k => o.figs.some(g => g.misto === k), kol = o.figs.find(g => g.misto === 'kolem');
    const strana = m => {                       // které kusy zbylé vedle heroldské figury patří k danému místu
      const t = h.typ; if (t === 'ondrejsky') { const s = [...T]; const por = { nahore: (p, q) => p.y - q.y, dole: (p, q) => q.y - p.y, vpravo: (p, q) => p.x - q.x, vlevo: (p, q) => q.x - p.x }; return [s.sort(por[m])[0]].filter(Boolean); }
      if (t === 'krokev' && h.n >= 1) { const vnitrni = T.filter(q => Math.abs(q.x - tx) < b.w * 0.06).sort((p, q) => q.y - p.y), vnejsi = T.filter(q => Math.abs(q.x - tx) >= b.w * 0.06); const horni = h.mod === 'prevracene' ? vnitrni.slice(-1) : [...vnejsi.filter(q => q.y < b.y0 + b.h * 0.6)], dolni = h.mod === 'prevracene' ? vnejsi : vnitrni.slice(0, 1); const hh = h.mod !== 'prevracene' && h.mod === 'snizene' && vnitrni.length > 1 ? vnitrni.slice(-1) : horni; const v = m === 'nahore' ? hh : dolni, por = [...T].sort((p, q) => p.y - q.y); return v.length || !por.length ? v : [m === 'nahore' ? por[0] : por[por.length - 1]]; }
      if (['brevno', 'kosme', 'sikme'].includes(t)) { const s = [...T].sort((p, q) => t === 'brevno' ? p.y - q.y : t === 'kosme' ? (p.y - p.x) - (q.y - q.x) : (p.y + p.x) - (q.y + q.x)); return s.length > 1 ? [m === 'nahore' ? s[0] : s[s.length - 1]] : s; }
      if (t === 'kriz') return T.filter(q => m === 'nahore' ? q.y < ty : q.y > ty);
      const s = [...T].sort((p, q) => p.x - q.x); return s.length > 1 ? [m === 'vpravo' ? s[0] : s[s.length - 1]] : s;
    };
    const radit = s => [...s].sort((p, q) => Math.abs(p.y - q.y) > b.h * 0.12 ? p.y - q.y : p.x - q.x);
    // figury v různě velkých kusech mají být skoro stejné; úzký kout ale nesmí zmenšit i ty ostatní k nepoznání
    const mez = v => VER > 1 ? Math.max(Math.min(...v) * 1.12, Math.min(Math.max(...v), 70) * 0.62) : Math.min(...v) * 1.12;
    const poKusech = (g, s, rady) => {          // rozdělí n figur na kusy
      s = radit(s); if (!s.length) return doOblasti(R, g, g.n, g.rozm || (g.n > 1 ? RADY[g.n] : ''), {}); let poc;
      if (rady && rady.length === s.length) poc = rady; else if (g.n % s.length === 0) poc = s.map(() => g.n / s.length);
      else { const c = s.reduce((a, q) => a + plocha(q.p), 0); poc = s.map(q => Math.floor(g.n * plocha(q.p) / c)); let z = g.n - poc.reduce((a, x) => a + x, 0); for (let i = 0; z > 0; i = (i + 1) % s.length, z--) poc[i]++; }
      const m = s.map((q, i) => { if (!poc[i]) return []; const o2 = obal(q.p); return doOblasti(q.p, g, poc[i], rozmKus(g, poc[i], o2), {}); }), min = mez(m.filter(q => q.length).map(q => q[0].vel)); m.forEach(q => q.forEach(p => { p.vel = Math.min(p.vel, min); })); return m.flat();
    };
    // „provázené dole šesti (3, 2, 1) růžemi“ – rozmístění platí uvnitř kusu, jinak podle jeho tvaru
    const rozmKus = (g, n, o2) => g.misto !== 'kolem' && g.rozm && n === g.n ? g.rozm : n === 1 ? '' : o2.w > o2.h * 1.15 ? 'vedle' : o2.h > o2.w * 1.6 ? 'pod' : n === 2 ? 'vedle' : RADY[n];
    // bez heroldské figury: okrajové pásy pro doprovodné figury
    const nah = jsou('nahore') || kol && (kol.n > 2 || kol.rozm), dol = jsou('dole') || kol && kol.rozm && kol.rozm.includes(','), pr = jsou('vpravo') || kol && kol.n === 2 && !kol.rozm, le = jsou('vlevo') || kol && kol.n === 2 && !kol.rozm, stred = o.figs.find(g => g.misto === 'stred');
    const yN = b.y0 + b.h * (stred ? 0.27 : dol ? 0.5 : 0.42), yD = b.y0 + b.h * (stred ? 0.72 : nah ? 0.5 : 0.55), xP = b.x0 + b.w * (stred ? 0.26 : 0.5), xL = b.x1 - b.w * (stred ? 0.26 : 0.5);
    const vyrez = (x0, y0, x1, y1) => prunik(R, obdelnik(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)));
    const E = 50, stredY0 = nah ? yN : b.y0 - E, stredY1 = dol ? yD : b.y1 + E, pasy = { nahore: () => vyrez(b.x0 - E, b.y0 - E, b.x1 + E, yN), dole: () => vyrez(b.x0 - E, yD, b.x1 + E, b.y1 + E), vpravo: () => vyrez(b.x0 - E, stredY0, xP, stredY1), vlevo: () => vyrez(xL, stredY0, b.x1 + E, stredY1) };
    /** Víc skupin na téže straně heroldské figury: každá dostane svůj díl kusu, aby se nepřekryly. */
    const dil = (g, str, s) => {
      if (VER < 2) return s; const sp = o.figs.filter(q => q.misto === str || q.misto === 'kolem' && (kolemKolik(h, q.n, q.rozm) || {})[str]), k = sp.indexOf(g); if (sp.length < 2) return s;
      return s.map(q => { const c = obal(q.p), d = 1 / sp.length, p = c.w >= c.h ? prunik(q.p, obdelnik(c.x0 + c.w * k * d, c.y0 - 1, c.w * d, c.h + 2)) : prunik(q.p, obdelnik(c.x0 - 1, c.y0 + c.h * k * d, c.w + 2, c.h * d)); if (!p.length) return q; const [x, y] = teziste(p); return { p, x, y }; });
    };
    const okoloH = g => {
      const k = kolemKolik(h, g.n, g.rozm); if (!k) { const p = [...T].sort((a, c) => plocha(c.p) - plocha(a.p))[0]; return doOblasti(p ? p.p : R, g, g.n, g.rozm || RADY[g.n] || '', {}); }
      const m = Object.entries(k).filter(q => q[1]).map(([str, n]) => poKusech(Object.assign({}, g, { n, rozm: '' }), dil(g, str, strana(str)), null)).filter(q => q.length), mi = mez(m.flat().map(p => p.vel)); m.flat().forEach(p => { p.vel = Math.min(p.vel, mi); }); return m.flat();
    };
    o.figs.forEach((g, i) => {
      let m = [];
      if (g.misto === 'na') m = naHerold(R, H, h, g);
      else if (g.misto === 'pres') m = doOblasti(R, g, g.n, g.rozm || 'vedle', { velka: 1 });
      else if (H && g.misto === 'kolem' && VER > 1) m = okoloH(g);
      else if (H) m = g.misto === 'kolem' ? poKusech(g, h.typ === 'krokev' ? [...strana('nahore'), ...strana('dole')] : T, g.rozm.includes(',') ? g.rozm.split(',').map(Number) : null) : poKusech(g, dil(g, g.misto, strana(g.misto)));
      else if (g.misto === 'stred') m = doOblasti(vyrez(pr ? xP : b.x0 - E, stredY0, le ? xL : b.x1 + E, stredY1), g, g.n, g.rozm || 'vedle', { velka: 1 });
      else if (g.misto === 'kolem') {
        if (g.n === 2 && !g.rozm) { const p = doOblasti(pasy.vpravo(), g, 1, '', {}), q = doOblasti(pasy.vlevo(), g, 1, '', {}); m = [...p, ...q]; }
        else { const r = (g.rozm.includes(',') ? g.rozm : RADY[g.n]).split(',').map(Number), pos = r[r.length - 1], p1 = r.slice(0, -1); m = [...doOblasti(pasy.nahore(), g, p1.reduce((a, x) => a + x, 0), p1.join(','), {}), ...doOblasti(pasy.dole(), g, pos, 'vedle', {})]; const mi = Math.min(...m.map(p => p.vel)); m.forEach(p => { p.vel = mi; }); }
      } else {                                  // víc skupin na stejném místě stojí vedle sebe
        const st = o.figs.filter(q => q.misto === g.misto), k = st.indexOf(g), pp = pasy[g.misto](), pb = obal(pp); let kus = pp;
        if (st.length > 1) { const sv = g.misto === 'vpravo' || g.misto === 'vlevo', d = 1 / st.length; kus = sv ? prunik(pp, obdelnik(pb.x0 - 1, pb.y0 + pb.h * k * d, pb.w + 2, pb.h * d)) : prunik(pp, obdelnik(pb.x0 + pb.w * k * d, pb.y0 - 1, pb.w * d, pb.h + 2)); }
        m = doOblasti(kus, g, g.n, g.rozm || (g.misto === 'vpravo' || g.misto === 'vlevo' ? 'pod' : 'vedle'), {});
      }
      v.push({ g, i, mista: m });
    });
    return v;
  }
  /** Figury na heroldské figuře (podél její osy). */
  function naHerold(R, H, h, g) {
    const b = obal(R), [tx, ty] = teziste(R), k = casti(H).sort((p, q) => { const a = teziste(p), c = teziste(q); return h.typ === 'kul' ? a[0] - c[0] : a[1] - c[1]; }), vol = { okraj: 0.55 }, n = g.n;
    if (['brevno', 'kul', 'kosme', 'sikme', 'krokev'].includes(h.typ) && k.length > 1 && h.n > 1) {
      const poc = k.map((_, i) => Math.floor(n / k.length) + (i < n % k.length ? 1 : 0)), m = k.map((p, i) => poc[i] ? naJednu(p, poc[i]) : []), mi = Math.min(...m.flat().map(p => p.vel)); m.flat().forEach(p => { p.vel = mi; }); return m.flat();
    }
    return naJednu(H, n);
    function naJednu(P, n) {
      if (h.typ === 'krokev' && VER > 1) return naKrokvi(P, n);
      if (h.typ === 'brevno') return doOblasti(P, g, n, 'vedle', vol);
      if (h.typ === 'kul') return doOblasti(P, g, n, 'pod', vol);
      if (h.typ === 'kosme' || h.typ === 'sikme') return n === 1 ? doOblasti(P, g, 1, '', vol) : doOblasti(P, g, n, 'x', { okraj: 0.55, body: poOse(P, n, h.typ === 'kosme' ? 1 : -1) });
      if (n > 1 && ['kriz', 'ondrejsky'].includes(h.typ) || h.typ === 'krokev') {
        const o = obal(P), K = Math.min(o.w, o.h), bd = []; const pr = h.mod === 'prevracene' ? -1 : 1;
        if (h.typ === 'kriz') { const r = [[0, 0], [0, -0.33], [0, 0.4], [-0.35, 0], [0.35, 0]], pl = n === 2 ? [3, 4] : n === 3 ? [3, 0, 4] : n === 4 ? [1, 3, 4, 2] : [0, 1, 2, 3, 4]; for (const i of pl) bd.push({ x: tx + r[i][0] * K, y: ty + r[i][1] * K }); }
        else if (h.typ === 'ondrejsky') { const s = b.y0 + (b.h >= b.w ? b.w : K) / 2, r = 0.29 * K, l = [[-r, -r], [r, -r], [0, 0], [-r * 0.86, r * 0.86], [r * 0.86, r * 0.86]], pl = n === 2 ? [0, 1] : n === 3 ? [0, 1, 2] : n === 4 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4]; for (const i of pl) bd.push({ x: b.cx + l[i][0], y: s + l[i][1] }); }
        else { const t = [0, 0.26, 0.15, 0.1][h.n] * b.h, yy = pr > 0 ? o.y0 - (o.y0 - b.y0 < 1 ? 0.025 * b.h : 0) : o.y1 + (b.y1 - o.y1 < 1 ? 0.025 * b.h : 0), bod = q => ({ x: tx + q * b.w / 2, y: yy + pr * (t / 2 + Math.abs(q) * b.h * 0.62 + (q ? 0 : t * 0.14)) }); (n === 1 ? [0] : n === 2 ? [-0.45, 0.45] : n === 3 ? [0, -0.52, 0.52] : [0, -0.35, 0.35, -0.68, 0.68]).slice(0, n).forEach(q => bd.push(bod(q))); }
        return doOblasti(P, g, bd.length, 'x', { okraj: 0.4, body: bd });
      }
      return doOblasti(P, g, n, n === 1 ? '' : g.n > 2 ? RADY[n] : h.typ === 'hrot' ? 'pod' : 'vedle', vol);
    }
    /** Figury souměrně podél obou ramen: hledá se rozpětí, při kterém vyjdou co největší a nedotknou se. */
    function naKrokvi(P, n) {
      const o = obal(P), pr = h.mod === 'prevracene' ? -1 : 1, t = tlKrokve(h.n, true) * b.h, tv = tvarFigury(g.id, g.zrc, UHLY[g.pol] || 0, g.rost), uz = zmensi(P, okraj(P) * 0.4), O = uz.length ? uz : P;
      // vrchol krokve bývá uříznutý okrajem štítu, vnitřní hrana ne – osa se počítá od ní
      const X = tx + 0.013, hr = P.flatMap(p => p.map((q, i) => [q, p[(i + 1) % p.length]])).filter(([c, d]) => c[0] > X !== d[0] > X).map(([c, d]) => c[1] + (d[1] - c[1]) * (X - c[0]) / (d[0] - c[0]));
      const yy = !hr.length ? (pr > 0 ? o.y0 : o.y1) : pr > 0 ? Math.max(...hr) - t : Math.min(...hr) + t, bod = q => [tx + q * b.w / 2, yy + pr * (t / 2 + Math.abs(q) * b.h * 0.62 + (q ? 0 : t * 0.14))];
      let nej = null; for (let Q = n < 2 ? 0 : 0.36; Q < 0.9; Q += n < 2 ? 1 : 0.045) {
        const bd = Array.from({ length: n }, (_, i) => bod(n < 2 ? 0 : Math.abs(i - (n - 1) / 2) < 1e-9 ? 0 : -Q + 2 * Q * i / (n - 1))); let k = Infinity;
        for (let i = 1; i < n; i++) k = Math.min(k, 0.94 * Math.max(Math.abs(bd[i][0] - bd[i - 1][0]) / tv.w, Math.abs(bd[i][1] - bd[i - 1][1]) / tv.v));
        for (const p of bd) { if (nej && k <= nej.k) break; k = Math.min(k, najdi(O, tv.h, p).k); }
        if (!nej || k > nej.k * 1.001) nej = { k, bd };
      }
      const vel = Math.max(nej.k, 4) * 0.95 * (g.vel || 1); return nej.bd.map(p => ({ x: p[0] + (g.dx || 0), y: p[1] + (g.dy || 0), vel, tv }));
    }
    function poOse(P, n, z) { const o = obal(P), L = []; // střed pásu v n bodech podél osy
      for (let i = 0; i < n; i++) { const q = (i + 0.5) / n * 0.92 + 0.02, x = o.x0 + o.w * q; let a = null, c = null; for (let y = o.y0 - 1; y <= o.y1 + 1; y += o.h / 160) if (uvnitr(P, x, y)) { if (a == null) a = y; c = y; } L.push({ x, y: a != null ? (a + c) / 2 : o.y0 + o.h * (z > 0 ? q : 1 - q) }); } if (z < 0) L.reverse(); return L; }
  }

  /* ================= scéna: co se má nakreslit (bez stylu) =================
     p = plocha {o:'p', r, t, kde}, f = figura {o:'f', id, m, tin, kde, rost?, r? (ořez)} */
  function sestavObsah(R, o, kde, ops, poli) {
    let r = R, obl = null; const b = obal(R), per = Math.max(b.w, 200) / 6.5, casti2 = {};
    if (o.lem) { const vn = zmensi(R, 0.075 * Math.min(b.w, b.h)); casti2.lem = rozdil(R, vn); r = vn; }
    const c = obal(r);
    if (o.hlava) { const y = c.y0 + c.h * 0.285, h = nad([c.x0, y], [c.x1, y], o.hlava.rez, per); casti2.hlava = prunik(r, h); r = rozdil(r, h); }
    if (o.pata) { const y = c.y0 + c.h * (o.pata.rez === 'oblouk' ? 0.69 : 0.75); let h; if (o.pata.rez === 'oblouk') { const p = []; for (let i = 0; i <= 40; i++) { const t = -1 + i / 20; p.push([c.cx + t * c.w * 0.62, y + t * t * c.h * 0.2]); } p.push([c.cx + c.w, c.y1 + 99], [c.cx - c.w, c.y1 + 99]); h = prunik(r, [p]); } else h = rozdil(r, nad([c.x0, y], [c.x1, y], o.pata.rez, per)); casti2.pata = h; r = rozdil(r, h); }
    if (poli) obl = poli(r); else if (o.pod) obl = delPole(r, o.pod, kde + '.pod', ops); else {
      for (const v of vyplnit(r, o.vyp)) ops.push({ o: 'p', r: v.r, t: v.t, kde: kde + '.vyp' });
      if (o.poset) posej(r, o.poset, kde, ops);
    }
    for (const k of ['lem', 'hlava', 'pata']) if (casti2[k]) ops.push({ o: 'p', r: casti2[k], t: o[k].t, kde: kde + '.' + k });
    let H = null; if (o.her) { H = herold(r, o.her, o.figs.some(g => g.misto === 'na')); ops.push({ o: 'p', r: H, t: o.her.t, kde: kde + '.her' }); }
    let rf = r; if (o.limec) { const q = obal(r), l = rozdil(r, obdelnik(q.x0 - 9, q.y0 - 9, q.w + 18, 9 + q.h * 0.27)); if (!H && l.length) rf = l; }
    for (const s of rozmistit(rf, H, o)) figura(s.g, s.mista, kde + '.figs.' + s.i, ops, obl);
    if (o.limec) ops.push({ o: 'p', r: limec(r, o.limec.n), t: o.limec.t, kde: kde + '.limec' });
    for (const k of ['hlava', 'pata']) if (casti2[k] && o[k].fig) { const g = o[k].fig; figura(g, doOblasti(casti2[k], g, g.n, 'vedle', { okraj: 0.7 }), kde + '.' + k + '.fig', ops); }
    if (o.pod && o.pod.stredni) stitek(r, o.pod.stredni, kde + '.pod.stredni', ops, 0.42);
    return r;
  }
  /** Rozdělí oblast na pole a sestaví je; vrací oblasti polí s jejich tinkturou (pro opačné tinktury). */
  function delPole(r, p, kde, ops) { const q = rozdel(r, p.deleni, p.rez), v = q.map((x, i) => ({ r: x, t: p.pole[i].vyp.a })); q.forEach((x, i) => { if (x.length) sestavObsah(x, p.pole[i], kde + '.pole.' + i, ops); }); return dveTinktury(p) ? v : null; }
  /** Štítek tvaru štítu ve středu oblasti; dil = podíl šířky a výšky oblasti. */
  function stitek(R, o, kde, ops, dil) { const S = stitOblast(STIT), s = obal(S), b = obal(R), [tx, ty] = teziste(R), k = dil * Math.min(b.w / s.w, b.h / s.h), r = S.map(p => p.map(q => [tx + (q[0] - s.cx) * k, ty + (q[1] - s.cy) * k])); ops.push({ o: 'p', r, t: o.vyp.a, kde: kde + '.vyp', silny: 1 }); sestavObsah(r, o, kde, ops); }
  /** Turnajský límec: břevno přes celou šířku s kónickými laloky. */
  function limec(R, n) {
    const b = obal(R), y = b.y0 + b.h * 0.075, w = b.h * 0.05, d = b.h * 0.115, W = b.w, m = [obdelnik(b.x0 - 9, y, W + 18, w)];
    for (let i = 0; i < n; i++) { const x = b.x0 + W * (i + 0.5) / n, a = W * 0.035 * 3 / n + W * 0.01, c = a * 1.75; m.push([[[x - a, y + w * 0.5], [x + a, y + w * 0.5], [x + c, y + w + d], [x - c, y + w + d]]]); }
    return prunik(R, m.reduce((p, q) => sjednot(p, q)));
  }
  function figura(g, mista, kde, ops, oblasti) {
    const tin = tinkturyFigury(g);
    for (const p of mista) {
      if (!(p.vel > 0.2)) continue;
      const z = { o: 'f', id: g.id, m: maticeFigury(p.tv, p.x, p.y, p.vel), tin, kde, vel: p.vel, x: p.x, y: p.y, w: p.tv.w * p.vel, h: p.tv.v * p.vel }; if (p.tv.rost != null) z.rost = p.tv.rost;
      if (g.t === 'opacna' && oblasti) { const s = [...new Set(oblasti.map(q => q.t))]; for (const t of s) { const jina = s.find(q => q !== t), r = oblasti.filter(q => q.t === t).map(q => q.r).reduce((a, q) => a.concat(q), []); ops.push(Object.assign({}, z, { tin: { a: jina, b: g.b || jina, c: g.c || jina }, r })); for (const k of ['b', 'c']) { const cc = FIG[g.id].casti[k]; if (cc && cc.vych && !g[k]) ops[ops.length - 1].tin[k] = cc.vych; } } } else ops.push(z);
    }
  }
  function posej(R, p, kde, ops) {              // posetí: figury v řadách ob půl, okraj je ořezává
    const b = obal(R), tv = tvarFigury(p.id, 0, 0, 0), s = Math.max(b.w, b.h * 0.8) / 6.2, vel = s * 0.66 / Math.max(tv.w, tv.v * 0.8), ry = s * 0.92, tin = tinkturyFigury({ id: p.id, t: p.t });
    for (let j = 0, y = b.y0 + ry * 0.55; y - ry / 2 < b.y1; y += ry, j++) for (let i = -4; i <= 4; i++) { const x = b.cx + (i + (j & 1 ? 0.5 : 0)) * s, w = tv.w * vel / 2, h = tv.v * vel / 2; if (![[0, 0], [-w, -h], [w, -h], [-w, h], [w, h]].some(q => uvnitr(R, x + q[0], y + q[1]))) continue; ops.push({ o: 'f', id: p.id, m: maticeFigury(tv, x, y, vel), tin, kde: kde + '.poset', vel, x, y, w: w * 2, h: h * 2, r: R, drobne: 1 }); }
  }
  /** Celý štít → {ops, stit (oblast), pole: [{r}], spolecna}. */
  function scena(e, oblast) {
    e = normalizuj(e); const S = oblast || stitOblast(e.stit), ops = [], poleR = []; VER = e.v; STIT = e.stit;
    if (e.pole.length === 1) { poleR.push(S); sestavObsah(S, e.pole[0], 'pole.0', ops); }
    else sestavObsah(S, e.celek, 'celek', ops, r => { const q = rozdel(r, e.deleni, e.rez); q.forEach((x, i) => { poleR.push(x); if (x.length) sestavObsah(x, e.pole[i], 'pole.' + i, ops); }); return q.map((x, i) => ({ r: x, t: e.pole[i].vyp.a })); });
    if (e.stredni) {
      if (oblast) stitek(S, e.stredni, 'stredni', ops, 0.36);
      else { const [tx, ty] = teziste(S), k = 0.32, o = obal(S), r = S.map(p => p.map(q => [tx + (q[0] - o.cx) * k, ty + (q[1] - o.cy) * k])); ops.push({ o: 'p', r, t: e.stredni.vyp.a, kde: 'stredni.vyp', silny: 1 }); sestavObsah(r, e.stredni, 'stredni', ops); }
    }
    VER = 2;
    return { e, stit: S, ops, pole: poleR };
  }

  /** Skupiny, které vyšly tak malé, že nejsou poznat → [{kde, id}]. */
  function drobne(e) { const v = {}; for (const [x, pre] of [[e, ''], [e.druhy && Object.assign({}, e.druhy, { v: e.v, vlastni: e.vlastni }), 'druhy.']]) if (x) for (const o of scena(x).ops) if (o.o === 'f' && !o.drobne && o.vel < 20) v[pre + o.kde] = o.id; return Object.entries(v).map(([kde, id]) => ({ kde, id })); }

  /* ================= kontrola pravidla tinktur ================= */
  function kontrola(e) {
    e = normalizuj(e); const v = [], druh = t => (TINKTURY[t] || {}).druh;
    const zapis = (uroven, kod, kde, d) => v.push(Object.assign({ uroven, kod, kde }, d));
    const proti = (t, podklad, kde, co) => {      // t = tinktura figury, podklad = [tinktury]
      if (t === 'opacna') return; const p = [...new Set(podklad)];
      if (p.length > 1) { if (p.includes(t)) zapis('pozn', 'castecne', kde, { co, t, p: t }); return; }   // vícetinkturní podklad je z pravidla vyňat
      const q = p[0]; if (q === t) return zapis('chyba', 'splyva', kde, { co, t, p: q });
      const a = druh(t), b = druh(q); if (a === 'kozesina' && b === 'kozesina') return zapis('pozn', 'kozesiny', kde, { co, t, p: q }); if (a === b && a !== 'kozesina') zapis('chyba', a === 'kov' ? 'kov' : 'barva', kde, { co, t, p: q });
    };
    const fig = (g, podklad, kde) => { proti(g.t, podklad, kde, { fig: g.id }); const f = FIG[g.id], tt = tinkturyFigury(g); if (f.casti.b && f.casti.b.co === 'zbroj' && g.t !== 'opacna' && podklad.length === 1 && tt.b === podklad[0] && tt.b !== g.t) zapis('pozn', 'zbroj', kde, { co: { fig: g.id }, t: tt.b, p: podklad[0] }); };
    const obs = (o, podklad, kde) => {
      if (o.pod) { podklad = tinPoli(o.pod); polePod(o.pod, kde + '.pod'); }
      if (o.poset) proti(o.poset.t, podklad, kde + '.poset', { fig: o.poset.id });
      if (o.her && !HEROLD[o.her.typ].volny) proti(o.her.t, podklad, kde + '.her', { her: o.her.typ });
      o.figs.forEach((g, i) => fig(g, g.misto === 'na' ? [o.her.t] : podklad, kde + '.figs.' + i));
      for (const k of ['hlava', 'pata']) if (o[k]) { if (o[k].fig) fig(o[k].fig, [o[k].t], kde + '.' + k + '.fig'); if (podklad.length === 1 && podklad[0] === o[k].t) zapis('chyba', 'splyva', kde + '.' + k, { co: { cast: k }, t: o[k].t, p: o[k].t }); }
      if (o.limec && podklad.length === 1 && podklad[0] === o.limec.t) zapis('chyba', 'splyva', kde + '.limec', { co: { cast: 'limec' }, t: o.limec.t, p: o.limec.t });
      if (o.lem && podklad.length === 1 && podklad[0] === o.lem.t) zapis('chyba', 'splyva', kde + '.lem', { co: { cast: 'lem' }, t: o.lem.t, p: o.lem.t });
    };
    const tv = y => y.vz === 'plna' ? [y.a] : [y.a, y.b], tinPoli = p => p.pole.flatMap(q => q.pod ? tinPoli(q.pod) : tv(q.vyp));
    const stejna = p => p.every(q => !q.pod && !q.poset) && new Set(p.map(q => JSON.stringify(q.vyp))).size === 1;
    const polePod = (p, kde) => { p.pole.forEach((q, i) => obs(q, tv(q.vyp), kde + '.pole.' + i)); if (stejna(p.pole)) zapis('chyba', 'deleni', kde + '.pole.0', { t: p.pole[0].vyp.a, p: p.pole[0].vyp.a }); if (p.stredni) obs(p.stredni, tv(p.stredni.vyp), kde + '.stredni'); };
    e.pole.forEach((p, i) => obs(p, tv(p.vyp), 'pole.' + i));
    if (e.pole.length > 1) { obs(e.celek, tinPoli(e), 'celek'); if (stejna(e.pole)) zapis('chyba', 'deleni', 'pole', { t: e.pole[0].vyp.a, p: e.pole[0].vyp.a }); }
    if (e.stredni) obs(e.stredni, tv(e.stredni.vyp), 'stredni');
    if (e.prilba !== 'zadna') { const { a, b } = e.pokryv; if (a === b) zapis('pozn', 'pokryv1', 'pokryv', { t: a, p: b }); else if (druh(a) === druh(b) || druh(a) === 'kov' && druh(b) === 'barva') zapis('pozn', 'pokryv2', 'pokryv', { t: a, p: b }); }
    if (e.druhy) for (const x of kontrola(Object.assign({}, e.druhy, { vlastni: e.vlastni, v: e.v }))) v.push(Object.assign(x, { kde: 'druhy.' + x.kde }));
    return v;
  }
  const VETY_KONTROLY = {
    kov: 'Kov na kovu: {t} na podkladu {p}.', barva: 'Barva na barvě: {t} na podkladu {p}.', splyva: 'Stejná tinktura jako podklad ({t}) – není vidět.', castecne: 'Část figury splyne s podkladem stejné tinktury ({t}).',
    kozesiny: 'Kožešina na kožešině – v tom se příručky rozcházejí.', zbroj: 'Zbroj má stejnou tinkturu jako pole ({t}).', deleni: 'Všechna pole mají stejnou tinkturu, dělení není vidět.',
    pokryv1: 'Přikryvadla mají obě strany stejné tinktury.', pokryv2: 'Přikryvadla mívají zvenku barvu a zevnitř kov.',
  };

  /** Hlášky rozboru popisu (blason_slovnik.js). */
  const VETY_ROZBORU = {
    kriz: 'Zkřížit umím jen dvě figury.',
    privlastek: 'Přívlastek „{p}“ u figury „{f}“ neznám, vynechávám ho.',
    cast: 'Figura „{f}“ takovou část nemá.',
    deleni: 'Takové dělení štítu dílna neumí.',
    dve: 'Dělené pole nebo štít potřebuje aspoň dvě tinktury.',
    pocet: 'Počet tinktur ({a}) neodpovídá počtu polí ({b}).',
    odznak: 'Tomuto místu v popisu řádového odznaku nerozumím.',
    koruna: 'Takovou korunu dílna nemá.',
    stitonos: 'Tomuto místu v popisu štítonošů nerozumím.',
    stitonosFig: 'Figura „{f}“ jako štítonoš stát neumí.',
    nedeleny: 'Štít není dělený, takové pole v něm není.',
    pole: 'Takové pole v tomto dělení není.',
    poddeleni: 'Tak hluboko dělené pole dílna neumí.',
    prilba: 'Tomuto slovu v popisu přilby nerozumím.',
    klenot: 'Tomuto místu v popisu klenotu nerozumím.',
    hlava: 'Do hlavy a paty se vejde jen jeden druh figury.',
    slovo: 'Tomuto slovu nerozumím.',
    tinktura: 'Takovou tinkturu dílna nemá, jen zlatou, stříbrnou, červenou, modrou, zelenou, černou, purpurovou a dvě kožešiny.',
    jednaTin: 'Figuru dílna umí jen v jedné tinktuře, dělené a šachované figury ne.',
    preklep: 'Slovo „{a}“ čtu jako „{b}“.',
    podrobnost: 'Podrobnost „{p}“ dílna nekreslí, vynechávám ji.',
    trojvrsi: 'Figuru „{p}“ dílna nekreslí, místo ní dává obloukovou patu.',
    zacatek: 'Popis má začínat štítem, například „V modrém štítě zlatý lev“.',
    tinPole: 'U některého pole chybí tinktura, dílna ji doplnila.',
    tinHer: 'U heroldské figury chybí tinktura, dílna ji doplnila.',
    tinFig: 'U figury „{f}“ chybí tinktura, dílna ji doplnila.',
  };

  /* ================= náhodný erb ze semínka ================= */
  function nahoda(sem) { let a = 2166136261; for (const z of String(sem)) { a ^= z.codePointAt(0); a = Math.imul(a, 16777619); } a >>>= 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function nahodny(sem, volby) {
    volby = volby || {}; const r = nahoda(sem), z = p => p[Math.floor(r() * p.length)], sance = p => r() < p, vaha = o => { const k = Object.keys(o), s = k.reduce((a, x) => a + o[x], 0); let q = r() * s; for (const x of k) { q -= o[x]; if (q < 0) return x; } return k[0]; };
    const barva = () => vaha({ cervena: 30, modra: 30, zelena: 13, cerna: 15, purpurova: 2 }), kov = () => vaha({ zlata: 50, stribrna: 50 }), tin = () => sance(0.62) ? barva() : kov();
    const proti = t => KOVY.includes(t) ? barva() : BARVY.includes(t) ? kov() : z(['cervena', 'cerna']);
    const id = Object.keys(FIG), velke = id.filter(i => ['zver', 'baje', 'ptaci', 'stavby', 'voda'].includes(FIG[i].sk)), drobne = id.filter(i => ['nebe', 'rostliny', 'krize', 'odznaky', 'naradi', 'zbrane', 'voda'].includes(FIG[i].sk) && !['strom', 'jedle', 'snop', 'mesic', 'lod'].includes(i));
    const nejde = (a, ...b) => { for (let i = 0; i < 9; i++) { const t = a(); if (!b.includes(t)) return t; } return b.includes('cervena') ? 'cerna' : 'cervena'; };
    const mkFig = (podklad, sk, n, misto) => { const i = z(sk), f = FIG[i], t = proti(podklad), g = { id: i, t, n: f.mnoz ? 1 : n, misto }; for (const k of ['b', 'c']) if (f.casti[k] && !f.casti[k].vych && sance(k === 'b' ? 0.75 : 0.5)) g[k] = nejde(() => KOVY.includes(podklad) ? barva() : sance(0.5) ? barva() : kov(), t, podklad); return g; };
    const obsahN = (velky) => {
      const a = tin(), o = { vyp: { vz: 'plna', a }, figs: [] }, p = proti(a), zp = r();
      if (zp < 0.09) { o.vyp = { vz: z(['sach', 'rout', 'del', 'pol', 'kos']), a, b: p, n: z([3, 5, 5, 7]), rez: 'rovny' }; return o; }
      if (zp < 0.4 && velky) {
        const typ = vaha({ brevno: 6, kul: 3, kosme: 4, sikme: 1, krokev: 4, kriz: 3, ondrejsky: 2, hrot: 2, klin: 1 }), d = HEROLD[typ];
        o.her = { typ, t: p, n: d.max > 1 && sance(0.2) ? 2 : 1, rez: d.rez.length && sance(0.3) ? z(d.rez) : 'rovny', mod: '' };
        if (sance(0.45)) o.figs.push(mkFig(p, drobne.filter(i => FIG[i].kresba && !['had', 'vahy'].includes(i)), typ === 'brevno' || typ === 'kosme' || typ === 'sikme' || typ === 'krokev' ? 3 : typ === 'kul' ? 3 : 1, 'na'));
        else if (sance(0.75)) { const n = { brevno: 3, kosme: 2, sikme: 2, krokev: 3, kul: 2, kriz: 4, ondrejsky: 4, hrot: 2, klin: 2 }[typ]; o.figs.push(mkFig(a, drobne, n, 'kolem')); }
      } else if (zp < 0.82 || !velky) { o.figs.push(mkFig(a, sance(0.72) ? velke : drobne, 1, 'stred')); if (velky && sance(0.22)) o.figs.push(mkFig(a, ['hvezda', 'ruze', 'lilie', 'hvezda5', 'jetel', 'kriz_tlapaty'], z([2, 3]), z(['nahore', 'kolem']))); }
      else if (zp < 0.9) o.figs.push(Object.assign(mkFig(a, ZKRIZIT.slice(0, 10), 2, 'stred'), { rozm: 'kriz' }));
      else o.figs.push(mkFig(a, drobne, z([3, 3, 6]), 'stred'));
      if (velky && !o.her) { const q = r(); if (q < 0.13) { const t = nejde(tin, a); o.hlava = { t, rez: sance(0.35) ? z(['vlnity', 'cimburovy', 'pilovity']) : 'rovny', fig: sance(0.6) ? mkFig(t, ['hvezda', 'ruze', 'lilie', 'musle', 'jetel', 'kriz_tlapaty', 'kotouc'], 3) : null }; } else if (q < 0.23) o.pata = { t: a === 'zelena' ? 'stribrna' : 'zelena', rez: sance(0.4) ? 'oblouk' : 'rovny' }; else if (q < 0.29) o.lem = { t: nejde(tin, a) }; }
      return o;
    };
    const e = { stit: volby.stit || vaha({ goticky: 4, spanelsky: 6, kolci: 2, renesancni: 2, francouzsky: 1 }), deleni: vaha({ plny: 56, polceny: 12, deleny: 12, ctvrceny: 11, kosmo: 4, sikmo: 1, del_dole: 2 }), rez: 'rovny' };
    const n = DELENI[e.deleni].n;
    if (n === 1) e.pole = [obsahN(true)];
    else if (sance(0.45) && n !== 3) { const a = barva(), b = kov(); e.pole = n === 2 ? [a, b] : [a, b, b, a]; if (sance(0.5) && n === 2) e.pole.reverse(); e.pole = e.pole.map(t => ({ vyp: { vz: 'plna', a: t } })); if (n === 2 && sance(0.3)) e.rez = z(['vlnity', 'cimburovy', 'pilovity']); if (sance(0.8)) e.celek = { figs: [{ id: z(sance(0.7) ? velke : drobne), t: 'opacna' }] }; if (e.celek && sance(0.5)) { e.celek.figs[0].t = nejde(() => sance(0.5) ? barva() : kov(), a, b); } }
    else { e.pole = Array.from({ length: n }, () => obsahN(false)); if (n === 4) { e.pole[3] = e.pole[0]; e.pole[2] = e.pole[1]; } const t = e.pole[0].vyp.a; if (e.pole[1].vyp.a === t && e.pole[1].vyp.vz === 'plna') { const p2 = proti(t); e.pole[1] = { vyp: { vz: 'plna', a: p2 }, figs: [mkFig(p2, velke, 1, 'stred')] }; if (n === 4) e.pole[2] = e.pole[1]; } }
    if (volby.klenot !== false) {
      const p0 = e.pole[0].vyp.a, d = e.pole.flatMap(p => [p.vyp.a, ...(p.figs || []).map(g => g.t)]).filter(t => TINKTURY[t]); const ba = d.find(t => BARVY.includes(t)) || barva(), ko = d.find(t => KOVY.includes(t)) || kov(); void p0;
      e.prilba = z(['kolci', 'kolci', 'mrizkova', 'kbelikova']); e.pokryv = { a: ba, b: ko }; e.ozdoba = z(['tocenice', 'korunka']);
      const hl = (e.celek && e.celek.figs[0]) || e.pole.flatMap(p => p.figs || []).find(g => g.misto === 'stred' && (g.n || 1) === 1); const kf = hl && sance(0.6) ? Object.assign({}, hl, { t: hl.t === 'opacna' ? ko : hl.t }) : mkFig(ba, velke.filter(i => FIG[i].sk !== 'voda'), 1); if (['zver', 'baje'].includes(FIG[kf.id].sk) && sance(0.55) && muzeRust(kf.id)) kf.rost = 1; kf.rozm = ''; kf.n = 1;
      e.klenot = { doplnek: z(['zadny', 'zadny', 'kridla', 'rohy', 'pera']), da: ba, db: ko, fig: kf };
    } else e.prilba = 'zadna';
    return normalizuj(e);
  }

  /* ================= pečetní a razítkový podklad: siluety jako mnohoúhelníky ================= */
  /** Vrstvy figury po transformaci → {tvar: sjednocený obrys, cary: vyříznuté detaily} v souřadnicích štítu. */
  function silueta(f, cara) {
    let tvar = [], det = []; const w = cara || 2.2;
    for (const q of FIG[f.id].kresba()) {
      const p = q.p.map(c => V.promen(c, f.m)); let r = []; if (q.eo) { const c = new CL.Clipper(), v = new CL.Paths(); c.AddPaths(doC(p.flatMap(x => V.lomena(x, 7).map(l => l.b))), CL.PolyType.ptSubject, true); c.Execute(CL.ClipType.ctUnion, v, CL.PolyFillType.pftEvenOdd, CL.PolyFillType.pftEvenOdd); r = zC(v); } else for (const x of p) r = sjednot(r, op(V.lomena(x, 7).map(l => srovnej(l.b)), [], 1));
      if (tvar.length && !q.bez) { const v = zmensi(r, -w * 0.75); det = rozdil(det, v); det = sjednot(det, prunik(tvar, rozdil(v, r))); }
      tvar = sjednot(tvar, r);
      for (const c of [...(q.c || []).flatMap(c => V.tah(V.promen(c, f.m), w)), ...(q.i || []).map(c => V.promen(c, f.m))]) det = sjednot(det, op(V.lomena(c, 5).map(l => srovnej(l.b)), [], 1));
    }
    if (f.rost != null) { const o = f.rost, y = q => V.naBod(f.m, q[0], q[1]), m = [y([-900, -900]), y([900, -900]), y([900, o]), y([-900, o])]; const k = [srovnej(m)]; tvar = prunik(tvar, k); det = prunik(det, k); }
    if (f.r) { tvar = prunik(tvar, f.r); det = prunik(det, f.r); }
    return { tvar, det };
  }
  const srovnej = p => plochaMn(p) < 0 ? p.slice().reverse() : p;

  const X = { muzeRust, registruj, poRegistraci, pouziteVlastni, kazdaFigura, kolemKolik, spoj, SPOJENI, obrat, jakoPole, STITONOSI, ZA_STIT, MAX_HLOUBKA, jeDelene, TINKTURY, TIN, KOVY, BARVY, DELENI, REZY, VYPLNE, HEROLD, MODY, MISTA, POLOHY, RADY, ZKRIZIT, MAX_POCET, FIG, normalizuj, novy, obsah, skupina, rozmisteni, vychoziCast, tinkturyFigury, prosty, prazdny, dveTinktury, scena, drobne, stitOblast, rozdel, vyplnit, herold, kontrola, VETY_KONTROLY, VETY_ROZBORU, nahodny, nahoda, silueta, prunik, sjednot, rozdil, zmensi, plocha, obal, teziste, uvnitr, cesta, casti, pas, nad, tvarFigury, maticeFigury };
  if (uzel) module.exports = X;
  kam.ERBY = X;
})(typeof globalThis !== 'undefined' ? globalThis : this);
