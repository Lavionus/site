/* Modelář 3D – držák na cokoliv: lůžko podle tvaru předmětu (bez DOM, jde ve workeru i v node).
   M.luzkoPredmetu(w, m, volby) → prostor, který musí v držáku zůstat volný: předmět zvětšený o vůli a protažený ve
     směru vyndání (nic ho nezachytí). Počítá se po vrstvách: průmět všeho, co je pod vrstvou, zvětšený o vůli – tedy
     vždy na straně většího prostoru; stupínek je nejvýš krok (0,3 mm, u velkých předmětů až 1 mm).
   M.postavDrzak(luzko, volby, dok) → uzly držáku (tělo, záda, lůžko a díry na šrouby) kolem předmětu na jeho místě.
   Záda jsou vždy na straně +Y. Směr 'nahoru' = předmět se vyndává vzhůru, 'dopredu' = k sobě (−Y). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const r6 = x => { const r = Math.round(x * 1e6) / 1e6; return r === 0 ? 0 : r; };
  const r3 = x => Math.round(x * 1000) / 1000;              // meze dílů držáku na tisíciny: části pak přesně lícují
  const plocha = k => { let s = 0; for (let i = 0; i < k.length; i++) { const a = k[i], b = k[(i + 1) % k.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const TOL = 0.02;                                      // odchylka zjednodušených obrysů (mm)
  const PRESAH = 0.03;                                   // o tolik smí průřez přerůst předchozí vrstvu, než dostane vlastní (mm)
  const MAX_BODU = 1300;                                 // nejvíc bodů obrysů lůžka: přesné jádro (zaoblení hran držáku, STEP) zvládne síť do 6 000 trojúhelníků
  const USTUP = 0.3;                                     // záda o kousek za lůžkem: splývající plochy o setinu vedle sebe by kazily úpravy hran (mm)
  const UZAVRIT = 1;                                      // štěrbiny užší než 2 mm v lůžku se zaplní (tenká žebra by se lámala)

  /** Sloučí vrstvy tak, aby obrysy měly dohromady nejvýš max bodů: zmizí ty, kde se lůžko zvětší nejméně (nižší vrstva
      převezme větší obrys té nad ní, předmět se tedy vejde vždy). */
  function proridit(ur, max) {
    const bodu = u => u.k.reduce((n, q) => n + q.length, 0), obsah = u => u.k.reduce((n, q) => n + plocha(q), 0), A = ur.map(obsah);
    let n = ur.reduce((x, u) => x + bodu(u), 0);
    while (n > max && ur.length > 2) {
      let i = 0, nej = Infinity;
      for (let j = 0; j + 1 < ur.length; j++) { const c = (A[j + 1] - A[j]) * (ur[j + 1].z - ur[j].z); if (c < nej) { nej = c; i = j; } }
      n -= bodu(ur[i]); ur[i + 1].z = ur[i].z; ur.splice(i, 1); A.splice(i, 1);
    }
  }

  /** m = Manifold předmětu ve světě. volby {smer, vule, zapusteni (0 = navrhnout)}. Vrací {sit (svět), smer, vule, zapusteni, urovne: [{z, k: obrysy}], obalka, krok}.
      Podle tvaru jde lůžko jen do výšky držáku, výš pokračuje rovně (co je nad ním, držáku se netýká a schůdky by jen vadily úpravám hran).
      Úrovně jsou v soustavě vyndání: osa z = směr vyndání, obrysy [x, y'] ('dopredu': y' = světové Z, z = −Y). */
  M.luzkoPredmetu = function (w, m, volby = {}) {
    const { CrossSection, Manifold } = w, vule = Math.max(0, volby.vule || 0), dopredu = volby.smer === 'dopredu', vse = [];
    const s = o => { vse.push(o); return o; };
    try {
      const ob = m.boundingBox();
      const cely = s(dopredu ? m.rotate([-90, 0, 0]) : m.translate([0, 0, 0]));
      const b = cely.boundingBox(), z0 = b.min[2], z1 = b.max[2], krok = Math.min(1, Math.max(0.3, (z1 - z0) / 150)), n = Math.max(1, Math.ceil((z1 - z0) / krok - 1e-6));
      const urovne = [];
      let suma = null, plochaDosud = 0, dosud = null;
      // rozřezat na vrstvy půlením (každý řez pracuje jen se svou částí sítě), od spodu nahoru
      const rezy = (t, i0, i1) => {
        if (t.isEmpty()) return;
        if (i1 - i0 === 1) { vrstva(t, i0); return; }
        const i = (i0 + i1) >> 1, [nad, dole] = t.splitByPlane([0, 0, 1], z0 + i * krok);
        s(nad); s(dole);
        rezy(dole, i0, i); rezy(nad, i, i1);
      };
      const vrstva = (pod, i) => {
        // průmět závitu nebo jemné sítě má tisíce drobných vrcholů: zjednodušit (o TOL se pak zvětší i vůle)
        const pr = s(s(pod.project()).simplify(TOL));
        suma = suma ? s(suma.add(pr)) : pr;
        const A = suma.area();
        // rozhoduje, jak daleko průřez přerostl, ne o kolik plochy: ostrý roh má plochu malou, ale sahá daleko
        if (urovne.length && (A - plochaDosud < 1e-4 || s(suma.subtract(dosud)).area() < 1e-4)) return;
        plochaDosud = A; dosud = s(suma.offset(PRESAH, 'Round', 2, 16));
        const cs = s(s(suma.offset(vule + TOL + PRESAH + UZAVRIT, 'Round', 2, 32)).offset(-UZAVRIT, 'Round', 2, 32)), k = s(cs.simplify(TOL)).toPolygons().map(q => q.map(a => [a[0], a[1]])).filter(q => plocha(q) > 0.01);
        if (k.length) urovne.push({ z: z0 + i * krok - vule, k });          // jen vnější obrysy: sloupky uvnitř dutin předmětu ne
      };
      rezy(cely, 0, n);
      if (!urovne.length) throw new Error('předmět nemá žádný objem');
      const obalka = { min: ob.min.slice(), max: ob.max.slice() }, smer = dopredu ? 'dopredu' : 'nahoru', zp = M.zapusteniDrzaku({ smer, obalka }), zapusteni = M.omez(volby.zapusteni > 0 ? volby.zapusteni : zp.navrh, 0.5, zp.max);
      while (urovne.length > 1 && urovne[urovne.length - 1].z > urovne[0].z + vule + zapusteni + 1e-6) urovne.pop();
      proridit(urovne, MAX_BODU);
      // každá vrstva jen kousek do té další (ta ji celou zakryje): hranoly až nahoru by měly stovky splývajících stěn a sjednocení by se zaseklo
      const vrch = z1 + vule + 2, horni = i => i + 1 < urovne.length ? urovne[i + 1].z + 0.3 : vrch;
      const kusy = urovne.map((u, i) => s(s(s(new CrossSection(u.k, 'NonZero')).extrude(horni(i) - u.z)).translate([0, 0, u.z])));
      let t = kusy.length > 1 ? s(Manifold.union(kusy)) : kusy[0];
      if (dopredu) t = s(t.rotate([90, 0, 0]));
      const mesh = t.getMesh(), poz = new Float32Array(mesh.numProp === 3 ? mesh.vertProperties : 0);
      return { sit: { poz, idx: new Uint32Array(mesh.triVerts) }, smer, vule, zapusteni, urovne, krok, obalka };
    } finally { for (const o of vse) { try { o.delete(); } catch (e) { /* už smazané */ } } }
  };

  const obalkaObrysu = k => { const o = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of k) for (const [x, y] of q) { o[0] = Math.min(o[0], x); o[1] = Math.min(o[1], y); o[2] = Math.max(o[2], x); o[3] = Math.max(o[3], y); } return o; };
  /** Obrysy zvětšené o r (kulaté rohy), volitelně sjednocené s obdélníkem [x0, y0, x1, y1]; jen vnější obrysy. */
  function odsad(k, r, obdelnik) {
    const C = globalThis.ClipperLib, S = 1000, na = q => q.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }));
    const co = new C.ClipperOffset(2, 0.02 * S), out = new C.Paths();
    co.AddPaths(k.map(na), C.JoinType.jtRound, C.EndType.etClosedPolygon);
    co.Execute(out, r * S);
    const c = new C.Clipper(), vys = new C.Paths();
    c.AddPaths(out, C.PolyType.ptSubject, true);
    if (obdelnik) { const [a, b, d, e] = obdelnik; c.AddPath(na([[a, b], [d, b], [d, e], [a, e]]), C.PolyType.ptSubject, true); }
    c.Execute(C.ClipType.ctUnion, vys, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
    return C.Clipper.CleanPolygons(vys, 0.02 * S).filter(q => q.length > 2 && C.Clipper.Area(q) > 0).map(q => q.map(b => [b.X / S, b.Y / S]));
  }
  /** Body obrysu blízko dané přímky (x nebo y = h) přesně na ni a bez zdvojených bodů: tělo pak lícuje se zády. */
  function prichyt(k, osa, hodnoty) {
    return k.map(q => {
      const b = q.map(p => { const n = p.slice(), h = hodnoty.find(x => Math.abs(x - p[osa]) < 0.06); if (h !== undefined) n[osa] = h; return n; });
      const jine = b.filter((p, i) => { const d = b[(i + 1) % b.length]; return Math.hypot(p[0] - d[0], p[1] - d[1]) > 0.05; });
      return jine.filter((p, i) => { const a = jine[(i + jine.length - 1) % jine.length], c = jine[(i + 1) % jine.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); return l < 1e-6 || Math.abs((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0])) / l > 1e-4; });
    }).filter(q => q.length > 2);
  }

  M.DRZAK_VYCHOZI = { smer: 'nahoru', kam: 'zed', vule: 0.4, stena: 2.4, dno: 3, zada: 5, tvar: 'obrys', sroub: 'M4', sroubu: 0, vyrez: false, otvor: 0 };
  /** Nejvyšší rozumné zapuštění (mm) a návrh. */
  M.zapusteniDrzaku = l => { const i = l.smer === 'dopredu' ? 1 : 2, h = l.obalka.max[i] - l.obalka.min[i]; return { max: h, navrh: Math.max(1, Math.round(Math.min(h, Math.max(0.45 * h, Math.min(h, 12))))) }; };

  /** Uzly držáku ve světě kolem předmětu (zapuštění je dané lůžkem): {uzly, zadaY, rozmer, varovani}. První uzel je tělo. */
  M.postavDrzak = function (l, volby = {}, dok = null) {
    const v = Object.assign({}, M.DRZAK_VYCHOZI, volby), varovani = [], uzly = [], barva = v.barva || '#3f7fbf', o = { min: l.obalka.min.map(r3), max: l.obalka.max.map(r3) }, zed = v.kam === 'zed', dopredu = l.smer === 'dopredu';
    const H = l.zapusteni;
    const hl = zed && v.sroubu >= 0 ? M.rozmeryDiry({ velikost: v.sroub, druh: 'kuzelova', vule: 0.2, delka: 1000 }) : null;
    let zada = zed ? v.zada : v.stena;
    if (hl && zada < hl.hloubka + 1) { zada = Math.ceil((hl.hloubka + 1) * 2) / 2; varovani.push(`záda musí mít kvůli hlavě šroubu aspoň ${M.mm(zada, 1)} mm`); }
    const spodek = r3(l.urovne[0].z + l.vule), rez = l.urovne[l.urovne.length - 1], [x0, y0, x1, y1] = obalkaObrysu(rez.k).map(r3), t = v.stena;
    const kv = (nazev, a, b, dalsi = {}) => M.novyUzel('kvadr', Object.assign({ nazev, barva, rozmer: a.map((x, i) => r6(b[i] - x)), poloha: a.map((x, i) => r6((x + b[i]) / 2)) }, dalsi));
    const dira = (x, y, zz) => M.dilNaPlose('diraSroub', { velikost: v.sroub, druh: 'kuzelova', delka: zada, vule: 0.2 }, { bod: [x, y, zz], normala: [0, -1, 0] }, { role: 'dira', nazev: 'Díra do zdi' });
    /** Tělo z obrysu: vytažená skica (výška i obrys jdou upravit). */
    const zObrysu = (k, vyska, prepis) => {
      const s = M.novaSkica({ rezim: 'vytazeni', vyska: r6(vyska), tvary: [{ typ: 'polygony', x: 0, y: 0, meritko: 1, kontury: k, op: '+' }] }, { nazev: 'Tělo držáku', barva });
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(prepis.rotace || [0, 0, 0]).map(a => a * Math.PI / 180), 'XYZ')), c = new THREE.Vector3(...s.stred).applyQuaternion(q);
      return M.normalizujUzel(Object.assign({}, s, { rotace: prepis.rotace || [0, 0, 0], poloha: prepis.pocatek.map((x, i) => r6(x + c.getComponent(i))) }));
    };
    let bx0, bx1, zadaY;
    if (!dopredu) {
      // předmět se vyndává nahoru; záda celou výškou za předmětem (i za jeho nejširším místem nad držákem)
      const dolni = r3(spodek - l.vule - v.dno), horni = r3(spodek + H);
      zadaY = r3(zed ? Math.max(o.max[1] + l.vule, y1) + USTUP + zada : y1 + t);
      bx0 = r3(x0 - t); bx1 = r3(x1 + t);
      if (v.tvar === 'obrys') uzly.push(zObrysu(zed ? prichyt(prichyt(odsad(rez.k, t, [bx0, (y0 + y1) / 2, bx1, zadaY]), 0, [bx0, bx1]), 1, [zadaY]) : odsad(rez.k, t), horni - dolni, { pocatek: [0, 0, dolni] }));
      else uzly.push(kv('Tělo držáku', [bx0, y0 - t, dolni], [bx1, zadaY, horni]));
      if (hl) {
        const ucho = 2 * hl.R + 8, siroky = bx1 - bx0 >= 4 * hl.R + 16, pocet = v.sroubu > 0 ? v.sroubu : 2, dvaVedle = pocet === 4 || (pocet === 2 && siroky), dole = pocet === 4 || (pocet === 2 && !siroky);
        const cx = (bx0 + bx1) / 2, potreba = dvaVedle ? 4 * hl.R + 16 : 2 * hl.R + 8, w = potreba > bx1 - bx0 + 1 ? potreba : bx1 - bx0, dx = dvaVedle ? w / 2 - hl.R - 4 : 0;
        const [wx0, wx1] = w > bx1 - bx0 ? [cx - w / 2, cx + w / 2] : [bx0, bx1];
        uzly.push(kv('Záda držáku', [wx0, zadaY - zada, dolni - (dole ? ucho : 0)], [wx1, zadaY, horni + ucho]));
        for (const zz of dole ? [horni + ucho / 2, dolni - ucho / 2] : [horni + ucho / 2]) for (const x of dx ? [cx - dx, cx + dx] : [cx]) uzly.push(dira(x, zadaY, zz));
      }
      if (v.vyrez) uzly.push(kv('Výřez vpředu', [(x0 + x1) / 2 - (x1 - x0) / 4, y0 - t - 1, spodek - l.vule], [(x0 + x1) / 2 + (x1 - x0) / 4, (y0 + y1) / 2, horni + 1], { role: 'dira' }));
      if (v.otvor > 0) { const c = obalkaObrysu(l.urovne[0].k); uzly.push(M.novyUzel('valec', { role: 'dira', nazev: 'Otvor ve dně', rozmer: [v.otvor, v.otvor, v.dno + 4], poloha: [r6((c[0] + c[2]) / 2), r6((c[1] + c[3]) / 2), r6(dolni - 1 + (v.dno + 4) / 2)] })); }
      if (!zed && horni - dolni > 2.2 * Math.min(x1 - x0, y1 - y0) + 4 * t) varovani.push('na stole bude vysoký a úzký – může se převrhnout');
    } else {
      // předmět se vyndává k sobě: obrys v rovině XZ, tělo jde od zad dopředu
      const celo = r3(o.max[1] - H);
      zadaY = r3(o.max[1] + l.vule + USTUP + zada);
      bx0 = r3(x0 - t); bx1 = r3(x1 + t);
      if (v.tvar === 'obrys') uzly.push(zObrysu(odsad(rez.k, t), zadaY - celo, { rotace: [90, 0, 0], pocatek: [0, zadaY, 0] }));
      else uzly.push(kv('Tělo držáku', [bx0, celo, y0 - t], [bx1, zadaY, y1 + t]));
      if (hl) {
        const ucho = 2 * hl.R + 8, cz = (y0 + y1) / 2, pocet = v.sroubu > 0 ? v.sroubu : 2, vys = Math.max(ucho, pocet === 4 ? Math.max(0.7 * (y1 - y0), 4 * hl.R + 16) : 0), dz = pocet === 4 ? vys / 2 - hl.R - 4 : 0;
        if (pocet === 1) { uzly.push(kv('Záda držáku', [(bx0 + bx1) / 2 - ucho / 2, zadaY - zada, cz], [(bx0 + bx1) / 2 + ucho / 2, zadaY, y1 + t + ucho])); uzly.push(dira((bx0 + bx1) / 2, zadaY, y1 + t + ucho / 2)); }
        else {
          uzly.push(kv('Záda držáku', [bx0 - ucho, zadaY - zada, cz - vys / 2], [bx1 + ucho, zadaY, cz + vys / 2]));
          for (const x of [bx0 - ucho / 2, bx1 + ucho / 2]) for (const zz of dz ? [cz - dz, cz + dz] : [cz]) uzly.push(dira(x, zadaY, zz));
        }
        varovani.push('na svislé zdi drží předmět jen tření – zvětši zapuštění nebo přidej gumičku');
      }
      if (v.vyrez) uzly.push(kv('Výřez po stranách', [bx0 - 1, celo - 1, (y0 + y1) / 2 - (y1 - y0) / 4], [bx1 + 1, o.max[1] + l.vule, (y0 + y1) / 2 + (y1 - y0) / 4], { role: 'dira' }));
      if (v.otvor > 0) uzly.push(M.novyUzel('valec', { role: 'dira', nazev: 'Otvor v zádech', rozmer: [v.otvor, v.otvor, zada + 4], rotace: [90, 0, 0], poloha: [r6((x0 + x1) / 2), r6(zadaY + 1 - (zada + 4) / 2), r6((y0 + y1) / 2)] }));
    }
    // lůžko: síť jako díra
    const b = M.obalkaSite(l.sit), c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2), zaklad = [0, 1, 2].map(i => b.max[i] - b.min[i]);
    if (!l.zdroj) { const poz = new Float32Array(l.sit.poz); for (let i = 0; i < poz.length; i++) poz[i] -= c[i % 3]; l.zdroj = M.pridejZdroj({ poz, idx: l.sit.idx }, 'Lůžko', 'luzko'); }
    uzly.push(M.normalizujUzel({ druh: 'sit', zdroj: l.zdroj, zaklad, rozmer: zaklad, nazev: 'Lůžko', role: 'dira', poloha: c.map(r6) }));
    // výřez a otvor až za plnými částmi (na pořadí děr nezáleží), tělo zůstává první
    const ob = M.obalkaVice(uzly.filter(u => u.role !== 'dira'));
    return { uzly, zapusteni: H, rozmer: [0, 1, 2].map(i => ob.max[i] - ob.min[i]), obalka: ob, varovani };
  };
  /** Držák jako skupina vedle předmětu na desce, položený pro tisk. Vrací {dok, id}. */
  M.pridejDrzak = function (dok, l, volby, predmet) {
    const r = M.postavDrzak(l, volby, dok), g = M.seskupUzly(M.pridejUzly(dok, r.uzly), r.uzly.map(u => u.id), { nazev: volby.nazev || 'Držák' });
    let u = M.najdiUzel(g.dok, g.id);
    if (l.smer === 'dopredu') u = M.normalizujUzel(Object.assign({}, u, { rotace: [-90, 0, 0] }));      // zády na desku
    const b = M.obalkaUzlu(u), max = Math.max(...dok.uzly.filter(x => !x.skryto).map(x => M.obalkaUzlu(x).max[0]), l.obalka.max[0]);
    const poloha = [r6(u.poloha[0] + max + 10 - b.min[0]), u.poloha[1], r6(u.poloha[2] - b.min[2])];
    return { dok: M.upravUzly(g.dok, [g.id], { rotace: u.rotace, poloha, barva: volby.barva || '#3f7fbf' }), id: g.id, varovani: r.varovani };
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
