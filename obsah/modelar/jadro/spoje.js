/* Modelář 3D – spojovací a výztužné díly (doplňuje katalog M.DILY z jadro/dily.js; bez DOM, jde ve workeru i v node):
   kolik        – hladký kolík se sraženými konci (spojky v řezu, polohování dílů)
   rybina       – rybinové pero podél osy Y (spojka v řezu)
   zapadka      – pružný jazýček s ozubem; zapadkaDira – okénko nebo kapsa pro ozub (propojená dvojice)
   vyztuha      – trojúhelníkové žebro (jedno nebo řada) mezi dvě stěny
   M.vypocetZapadky(param) → poměrné prodloužení v kořeni jazýčku, dovolená mez materiálu a síla. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const PI = Math.PI, ST = PI / 180;

  /** Úklid pracovních WASM objektů: s(obj) si je zapamatuje, s.konec(m) smaže všechny kromě výsledku. */
  function sklad() {
    const v = [];
    const s = o => { v.push(o); return o; };
    s.konec = m => { for (const o of v) if (o !== m && o.delete) { try { o.delete(); } catch (e) { /* už smazaný */ } } return m; };
    return s;
  }
  const obalkaBodu = b => [Math.min(...b.map(q => q[0])), Math.max(...b.map(q => q[0])), Math.min(...b.map(q => q[1])), Math.max(...b.map(q => q[1]))];
  // obrys (p, q) vytažený o h: (p, q, h) → (h, p, q), tedy obrys v rovině YZ a vytažení podél X
  const NA_YZ = [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1];
  const SEGMENTY = { klic: 'segmentu', popis: 'Hladkost (segmenty)', jednotka: '', min: 12, max: 256, krok: 4, cele: true };
  const mm = (klic, popis, min, max, krok) => ({ klic, popis, jednotka: 'mm', min, max, krok });

  // ------------------------------------------------------------ materiály západek
  /* Dovolené poměrné prodloužení (%) při občasném zacvaknutí a modul pružnosti (MPa) vytištěného dílu, jazýček
     tištěný naležato (vlákna podél ohybu). Jsou to orientační hodnoty – konkrétní filament a tisk se liší. */
  M.MATERIALY_ZAPADKY = {
    pla: { nazev: 'PLA', eps: 1.5, E: 3000 },
    petg: { nazev: 'PETG', eps: 3, E: 1900 },
    abs: { nazev: 'ABS / ASA', eps: 2.5, E: 2000 },
    pa: { nazev: 'Nylon (PA)', eps: 4.5, E: 1500 },
    pp: { nazev: 'PP', eps: 6, E: 1000 },
    pc: { nazev: 'PC', eps: 3, E: 2200 },
  };
  /** Ohyb jazýčku: {eps (% v kořeni), mez (%), sila (N na ohnutí), ok, delkaMin, presahMax (mm)}.
      Vetknutý nosník: ε = t·y / (K·L²), K = 0,67 u stálé tloušťky, 1,09 u zúžení na polovinu. */
  M.vypocetZapadky = function (p) {
    const mat = M.MATERIALY_ZAPADKY[p.material] || M.MATERIALY_ZAPADKY.petg, K = p.zuzeni ? 1.09 : 0.67;
    const L = p.delka, t = p.tloustka, y = p.presah, eps = t * y / (K * L * L);
    return { eps: eps * 100, mez: mat.eps, material: mat.nazev, sila: p.sirka * t * t * mat.E * eps / (6 * L), ok: eps * 100 <= mat.eps + 1e-9,
      delkaMin: Math.sqrt(t * y / (K * mat.eps / 100)), presahMax: mat.eps / 100 * K * L * L / t };
  };

  /** Obrys západky v rovině YZ (y = směr ozubu, z = délka jazýčku), proti směru hodin; konec ozubu z1. */
  function profilZapadky(p) {
    const t = p.tloustka, L = p.delka, h = p.presah, tk = p.zuzeni ? t / 2 : t;      // tk = tloušťka u ozubu
    const r = Math.min(0.5 * t, 0.2 * L), z0 = L + h / Math.tan(p.zpet * ST), z1 = z0 + 0.4, naraz = h + 0.4 * tk;
    const z2 = z1 + naraz / Math.tan(p.nabeh * ST);
    // hřbet jazýčku: y = 0 v kořeni, t − tk u ozubu; vnitřní strana (s ozubem) zůstává rovná v y = t
    const b = [[-r, 0], [t + r, 0], [t, r], [t, L], [t + h, z0], [t + h, z1], [t + h - naraz, z2], [t - tk, z2]];
    // náběh kořene na hřbetu leží na zkosené přímce
    b.push([(t - tk) * r / z2, r]);
    return b.filter((q, i) => { const n = b[(i + 1) % b.length]; return Math.hypot(q[0] - n[0], q[1] - n[1]) > 1e-6; });
  }
  M.profilZapadky = profilZapadky;
  /** Kvádr okénka / kapsy pro ozub ve stejných souřadnicích jako západka. */
  function okenko(p) {
    const b = profilZapadky(p), z2 = Math.max(...b.map(q => q[1])), v = p.vule, y0 = p.tloustka;
    return { x: p.sirka / 2 + v, y0, y1: y0 + (p.druh === 'kapsa' ? p.presah + v : p.stena + p.vuleSteny + 0.5), z0: p.delka - Math.min(v, 0.1), z1: z2 + v };
  }

  const PAR_ZAPADKY = [
    mm('delka', 'Délka jazýčku (po ozub)', 3, 200, 0.5), mm('tloustka', 'Tloušťka v kořeni', 0.6, 20, 0.1),
    mm('sirka', 'Šířka', 1, 200, 0.5), mm('presah', 'Přesah ozubu', 0.2, 10, 0.1),
    { klic: 'nabeh', popis: 'Náběh při zasouvání', jednotka: '°', min: 15, max: 60, krok: 5 },
    { klic: 'zpet', popis: 'Zadní hrana ozubu (90 = nejde vytáhnout)', jednotka: '°', min: 30, max: 90, krok: 5 }];
  const VYCHOZI = { delka: 15, tloustka: 1.8, sirka: 8, presah: 1, nabeh: 30, zpet: 90 };

  Object.assign(M.DILY, {
    kolik: {
      nazev: 'Kolík', ikona: '🪵', barva: '#c9a36a', role: 'teleso', sada: 'dalsi',
      param: { prumer: 6, delka: 16, srazeni: 0.6, konce: 'oba', segmentu: 48 },
      parametry: [mm('prumer', 'Průměr', 1, 200, 0.5), mm('delka', 'Délka', 1, 1000, 1), mm('srazeni', 'Sražení konců', 0, 20, 0.1),
        { klic: 'konce', popis: 'Srazit', volby: [['oba', 'Oba konce'], ['horni', 'Jen horní konec'], ['zadny', 'Nic']] }, SEGMENTY],
      obalka(p) { const r = p.prumer / 2; return { min: [-r, -r, 0], max: [r, r, p.delka], kruh: true }; },
      manifold(w, p) {
        const s = sklad(), r = p.prumer / 2, c = p.konce === 'zadny' ? 0 : Math.min(p.srazeni, 0.8 * r, 0.45 * p.delka), L = p.delka;
        const b = [[0, 0]];
        if (c > 1e-6 && p.konce === 'oba') b.push([r - c, 0], [r, c]); else b.push([r, 0]);
        if (c > 1e-6) b.push([r, L - c], [r - c, L]); else b.push([r, L]);
        b.push([0, L]);
        return s.konec(s(s(new w.CrossSection([b])).revolve(p.segmentu)));
      },
    },
    rybina: {
      nazev: 'Rybinové pero', ikona: '🔷', barva: '#c9a36a', role: 'teleso', sada: 'dalsi',
      tip: 'Jako díra (H) s vůlí udělá drážku, do které pero zajede ze strany.',
      // hrdlo v z = 0, pod ním kořen zapuštěný do tělesa; běží podél osy Y
      param: { sirka: 10, vyska: 5, uhel: 15, delka: 40, koren: 1, vule: 0 },
      parametry: [mm('sirka', 'Šířka hrdla', 1, 500, 0.5), mm('vyska', 'Výška', 0.5, 200, 0.5),
        { klic: 'uhel', popis: 'Rozevření boku', jednotka: '°', min: 0, max: 45, krok: 5 }, mm('delka', 'Délka', 1, 2000, 1),
        mm('koren', 'Zapuštění kořene', 0, 50, 0.5), mm('vule', 'Zvětšit o vůli (pro drážku)', 0, 2, 0.05)],
      obalka(p) { const o = obalkaBodu(profilRybiny(p)); return { min: [o[0], -p.delka / 2, o[2]], max: [o[1], p.delka / 2, o[3]] }; },
      manifold(w, p) {
        const s = sklad();
        return s.konec(s(s(s(s(new w.CrossSection([profilRybiny(p)])).extrude(p.delka)).rotate([90, 0, 0])).translate([0, p.delka / 2, 0])));
      },
    },
    zapadka: {
      nazev: 'Západka s okénkem', ikona: '🪝', barva: '#e5533c', role: 'teleso', sada: 'dalsi',
      tip: 'Kořen (spodek) spoj s jedním dílem, okénko (díru) odečti z druhého. Jazýček tiskni naležato – ohýbaný přes vrstvy se láme.',
      param: Object.assign({}, VYCHOZI, { zuzeni: false, material: 'petg' }),
      parametry: [...PAR_ZAPADKY, { klic: 'zuzeni', popis: 'Zúžit k ozubu na polovinu (ohne se víc)', prepinac: true },
        { klic: 'material', popis: 'Materiál', volby: Object.entries(M.MATERIALY_ZAPADKY).map(([k, m]) => [k, m.nazev]) }],
      obalka(p) { const o = obalkaBodu(profilZapadky(p)); return { min: [-p.sirka / 2, o[0], o[2]], max: [p.sirka / 2, o[1], o[3]] }; },
      manifold(w, p) {
        const s = sklad();
        return s.konec(s(s(s(s(new w.CrossSection([profilZapadky(p)])).extrude(p.sirka)).transform(NA_YZ)).translate([-p.sirka / 2, 0, 0])));
      },
      /** Řádek do inspektoru: ohyb a jestli to materiál vydrží. */
      stav(p) {
        const v = M.vypocetZapadky(p), c = x => M.mm(x, 1);
        return { ok: v.ok, text: [`Prodloužení v kořeni: ${c(v.eps)} %`, `${v.material} snese asi ${c(v.mez)} %`, `síla na ohnutí asi ${c(v.sila)} N`,
          ...(v.ok ? [] : [`jazýček se nejspíš zlomí`, `prodluž ho aspoň na ${M.mm(Math.ceil(v.delkaMin * 2) / 2, 1)} mm nebo zmenši přesah na ${M.mm(Math.floor(v.presahMax * 10) / 10, 1)} mm`])].join(' · ') };
      },
    },
    zapadkaDira: {
      nazev: 'Okénko pro západku', ikona: '🪝', barva: '#8f99a6', role: 'dira', skryty: true,
      param: Object.assign({}, VYCHOZI, { druh: 'okenko', stena: 2, vuleSteny: 0.2, vule: 0.25 }),
      parametry: [{ klic: 'druh', popis: 'Tvar', volby: [['okenko', 'Okénko skrz stěnu'], ['kapsa', 'Kapsa (zvenku není vidět)']] },
        mm('stena', 'Tloušťka stěny', 0.4, 100, 0.2), mm('vuleSteny', 'Mezera mezi jazýčkem a stěnou', 0, 5, 0.05), mm('vule', 'Vůle kolem ozubu', 0, 3, 0.05), ...PAR_ZAPADKY],
      obalka(p) { const o = okenko(p); return { min: [-o.x, o.y0, o.z0], max: [o.x, o.y1, o.z1] }; },
      manifold(w, p) {
        const s = sklad(), o = okenko(p);
        return s.konec(s(s(w.Manifold.cube([2 * o.x, o.y1 - o.y0, o.z1 - o.z0])).translate([-o.x, o.y0, o.z0])));
      },
    },
    vyztuha: {
      nazev: 'Výztuha (žebro)', ikona: '📐', barva: '#5b8fb0', role: 'teleso', sada: 'dalsi',
      tip: 'Do koutu dvou stěn ji postaví Úpravy → Přidat materiál → Výztuha mezi stěny (klikni na obě stěny).',
      // kout v počátku: první stěna je rovina z = 0 (rameno podél X), druhá stoupá pod úhlem; řada žeber podél Y
      param: { a: 15, b: 15, uhel: 90, tloustka: 3, profil: 'rovny', pocet: 1, roztec: 20, presah: 0.5 },
      parametry: [mm('a', 'Rameno 1', 1, 1000, 1), mm('b', 'Rameno 2', 1, 1000, 1),
        { klic: 'uhel', popis: 'Úhel mezi stěnami', jednotka: '°', min: 15, max: 165, krok: 5 }, mm('tloustka', 'Tloušťka', 0.4, 200, 0.2),
        { klic: 'profil', popis: 'Přepona', volby: [['rovny', 'Rovná'], ['vyduty', 'Vydutá (lehčí)']] },
        { klic: 'pocet', popis: 'Počet žeber', jednotka: '', min: 1, max: 100, krok: 1, cele: true }, mm('roztec', 'Rozteč žeber', 1, 1000, 1),
        mm('presah', 'Zapuštění do stěn', 0, 20, 0.1)],
      obalka(p) {
        const o = obalkaBodu(profilVyztuhy(p)), y = ((p.pocet - 1) * p.roztec + p.tloustka) / 2;
        return { min: [o[0], -y, o[2]], max: [o[1], y, o[3]] };
      },
      manifold(w, p) {
        const s = sklad(), zebro = s(s(s(new w.CrossSection([profilVyztuhy(p)])).extrude(p.tloustka)).rotate([90, 0, 0]));
        const y0 = p.tloustka / 2 - (p.pocet - 1) * p.roztec / 2, kusy = [];
        for (let i = 0; i < p.pocet; i++) kusy.push(s(zebro.translate([0, y0 + i * p.roztec, 0])));
        return s.konec(kusy.length === 1 ? kusy[0] : s(w.Manifold.union(kusy)));
      },
    },
  });

  /** Profil rybiny (x, z): kořen pod z = 0, hrdlo v z = 0, nahoře širší o výška · tg(úhel) na stranu; zvětšený o vůli. */
  function profilRybiny(p) {
    const v = p.vule, tg = Math.tan(p.uhel * ST), w0 = p.sirka / 2 + v / Math.cos(p.uhel * ST), h = p.vyska + v, k = p.koren, w1 = w0 + h * tg;
    return k > 1e-6 ? [[-w0, -k], [w0, -k], [w0, 0], [w1, h], [-w1, h], [-w0, 0]] : [[-w0, 0], [w0, 0], [w1, h], [-w1, h]];
  }
  M.profilRybiny = profilRybiny;
  /** Profil výztuhy (x, z) i se zapuštěním do obou stěn. */
  function profilVyztuhy(p) {
    const f = p.uhel * ST, c = Math.cos(f), si = Math.sin(f), q = p.presah, A = [p.a, 0], B = [p.b * c, p.b * si], b = [];
    if (q > 1e-6) b.push([-q * (1 + c) / si, -q], [p.a, -q]); else b.push([0, 0]);
    b.push(A);
    if (p.profil === 'vyduty') {
      const C = [(A[0] + B[0]) * 0.2, (A[1] + B[1]) * 0.2];
      for (let i = 1; i < 24; i++) { const t = i / 24, a = (1 - t) ** 2, d = 2 * t * (1 - t), e = t * t; b.push([a * A[0] + d * C[0] + e * B[0], a * A[1] + d * C[1] + e * B[1]]); }
    }
    b.push(B);
    if (q > 1e-6) b.push([B[0] - q * si, B[1] + q * c]);
    return b;
  }
  M.profilVyztuhy = profilVyztuhy;

  /** Západka a její okénko jako dva propojené uzly ve vzájemné poloze „zacvaknuto“. */
  M.uzlyZapadky = function (prepis = {}, dok = { uzly: [] }) {
    const vazba = 'v' + M.noveId(), a = M.novyUzel('zapadka', Object.assign({}, prepis, { vazba }), dok);
    const spol = {};
    for (const k of Object.keys(VYCHOZI)) spol[k] = a.param[k];
    let b = M.novyUzel('zapadkaDira', { param: Object.assign({}, M.DILY.zapadkaDira.param, spol), rotace: a.rotace.slice(), vazba }, dok);
    // společný počátek dílů: posun podle rozdílu středů jejich obálek
    const d = new THREE.Vector3(...b.stred.map((x, i) => x - a.stred[i])).applyQuaternion(M.quatUzlu(a));
    b = M.normalizujUzel(Object.assign({}, b, { poloha: a.poloha.map((x, i) => Math.round((x + d.getComponent(i)) * 1e6) / 1e6) }));
    return [a, b];
  };

  /** Výztuha do koutu mezi dvě rovné stěny. a, b = {bod (místo kliknutí), normala (ven z materiálu), body: [[x, y, z]…]
      (obrys stěny)} ve světě. v = {a, b, tloustka, profil, pocet, roztec (0 = rovnoměrně po délce koutu), posun, presah};
      ramena a tloušťka 0 nebo chybějící = navrhnout. Vrací {uzel, delka (společná délka koutu), max: [ramena], varovani}.
      Rovnoběžné stěny nebo vnější hrana = česká výjimka. */
  M.vyztuhaMeziStenami = function (a, b, v = {}, dok = { uzly: [] }) {
    const V = THREE.Vector3, n1 = new V(...a.normala).normalize(), n2 = new V(...b.normala).normalize(), p1 = new V(...a.bod), p2 = new V(...b.bod);
    const y = new V().crossVectors(n1, n2), s = y.length();
    if (s < Math.sin(14 * ST)) throw new Error('stěny jsou skoro rovnoběžné – klikni na dvě stěny, které se potkávají v koutě');
    y.multiplyScalar(1 / s);
    // ramena kolmo na kout, od něj ven podél stěn
    const e1 = new V().crossVectors(y, n1), e2 = new V().crossVectors(y, n2);
    if (e1.dot(n2) < 0) e1.negate();
    if (e2.dot(n1) < 0) e2.negate();
    // bod koutu: průsečnice obou rovin, nejblíž místům kliknutí
    const c = n1.dot(n2), d1 = n1.dot(p1), d2 = n2.dot(p2), q = 1 - c * c;
    const p0 = n1.clone().multiplyScalar((d1 - d2 * c) / q).addScaledVector(n2, (d2 - d1 * c) / q);
    const podel = p => new V(...p).sub(p0).dot(y), od = (p, e) => new V(...p).sub(p0).dot(e);
    if (od(a.bod, e1) < 1e-3 || od(b.bod, e2) < 1e-3) throw new Error('stěny tvoří vnější hranu – výztuha patří do vnitřního koutu');
    const meze = (body, f) => body.reduce((m, p) => { const t = f(p); return [Math.min(m[0], t), Math.max(m[1], t)]; }, [Infinity, -Infinity]);
    const A = a.body && a.body.length ? a.body : [a.bod], B = b.body && b.body.length ? b.body : [b.bod];
    const la = meze(A, podel), lb = meze(B, podel), lo = Math.max(la[0], lb[0]), hi = Math.min(la[1], lb[1]);
    if (hi - lo < 0.4) throw new Error('stěny nemají společný úsek, kde by výztuha stála');
    const m1 = meze(A, p => od(p, e1)), m2 = meze(B, p => od(p, e2)), r = x => Math.round(x * 1e6) / 1e6, pul = x => Math.max(1, Math.round(x * 2) / 2);
    const navrh = pul(Math.min(0.6 * m1[1], 0.6 * m2[1], 60)), delka = hi - lo, pocet = Math.max(1, Math.round(v.pocet || 1));
    const tloustka = v.tloustka > 0 ? v.tloustka : Math.min(3, Math.max(0.8, Math.round(delka * 2) / 10));
    const roztec = v.roztec > 0 ? v.roztec : pocet > 1 ? Math.max(1, delka / pocet) : 20;
    const uzel = M.novyUzel('vyztuha', { param: { a: v.a > 0 ? v.a : navrh, b: v.b > 0 ? v.b : navrh, uhel: r(Math.acos(M.omez(e1.dot(e2), -1, 1)) / ST), tloustka, profil: v.profil || 'rovny', pocet, roztec, presah: v.presah != null ? v.presah : 0.5 } }, dok);
    // jedno žebro v místě kliknutí, řada doprostřed koutu
    const sirka = tloustka + (pocet - 1) * roztec, chci = (pocet > 1 ? (lo + hi) / 2 : (podel(a.bod) + podel(b.bod)) / 2) + (v.posun || 0);
    const kde = sirka >= delka ? (lo + hi) / 2 + (v.posun || 0) : M.omez(chci, lo + sirka / 2, hi - sirka / 2);
    // osy dílu: X = rameno 1, Z = normála první stěny, Y = podél koutu
    const kv = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e1, new V().crossVectors(n1, e1), n1));
    const poloha = new V(...uzel.stred).applyQuaternion(kv).add(p0).addScaledVector(y, kde), p = uzel.param, varovani = [];
    if (p.a > m1[1] + 1e-6 || p.b > m2[1] + 1e-6) varovani.push('rameno je delší než stěna');
    if (p.a < m1[0] + 1e-6 || p.b < m2[0] + 1e-6) varovani.push('žebro na stěnu nedosáhne – prodluž rameno');
    if (sirka > delka + 1e-6) varovani.push('žebra se do délky koutu nevejdou');
    if (pocet > 1 && p.roztec <= p.tloustka) varovani.push('žebra splývají – zvětši rozteč');
    return { uzel: M.normalizujUzel(Object.assign({}, uzel, { poloha: poloha.toArray().map(r), rotace: M.rotaceZQuat(kv) })), delka, max: [m1[1], m2[1]], varovani };
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
