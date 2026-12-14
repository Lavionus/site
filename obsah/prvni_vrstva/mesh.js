/* Kalibrace první vrstvy – import a rozbor síťového vyrovnání podložky (bed mesh).
   precti(text) pozná uložený profil Klipperu ([bed_mesh default] / #*# SAVE_CONFIG), výpis „Probed Z positions“,
   Marlin G29 T / M420 V (bilineární i UBL s čísly řádků), Prusa G81 a obecnou tabulku čísel.
   analyzuj(p) → rozsah, průměr, směrodatná odchylka, proložená rovina (náklon), prohnutí po odečtení roviny, úprava šroubů.
   Hodnota mesh = výška povrchu podložky (+ = podložka výš, tryska blíž) – opak odchylky z měření tloušťky. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const PRVV = uzel ? require('./jadro.js') : window.PRVV;
  const fmt = PRVV.fmt;
  const CISLO = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

  /** → {body: [[…]…], format, prvniRadek, rozsahXY: {minX, maxX, minY, maxY} | null} nebo vyhodí chybu s vysvětlením. */
  function precti(text) {
    const t = String(text || '').replace(/\r/g, '');
    if (!t.trim()) throw new Error('Vložte výpis síťového vyrovnání.');
    let radky = t.split('\n').map(l => l.replace(/^\s*#\*#\s?/, '').replace(/^\s*\/\/\s?/, ''));
    // Klipper: uložený profil (points = …) – v celém printer.cfg až za hlavičkou [bed_mesh …] (points mají i [quad_gantry_level], [z_tilt])
    const iH = radky.findIndex(l => /^\s*\[bed_mesh\b/i.test(l));
    const odkud = iH >= 0 ? iH : 0;
    let iP = radky.findIndex((l, i) => i > odkud - (iH >= 0 ? 0 : 1) && /^\s*points\s*[=:]/.test(l));
    if (iP >= 0 && iH < 0 && radky.some(l => /^\s*\[(quad_gantry_level|z_tilt|screws_tilt_adjust|bed_screws)\b/i.test(l))) iP = -1;   // points jiné sekce
    if (iP < 0 && radky.some(l => /^\s*\[[a-z_]+(\s[^\]]*)?\]\s*$/i.test(l)) && !/Probed Z positions|Topography|Bilinear|Measured points/i.test(t))
      throw new Error('V printer.cfg není uložená síť [bed_mesh …] – spusťte BED_MESH_CALIBRATE a SAVE_CONFIG, nebo vložte výstup BED_MESH_OUTPUT.');
    if (iP >= 0) {
      const body = [];
      const prvni = radky[iP].split(/[=:]/).slice(1).join(':').trim();
      const cti = l => l.split(/[\s,]+/).filter(Boolean).map(Number);
      if (prvni) body.push(cti(prvni));
      for (let i = iP + 1; i < radky.length; i++) {
        const l = radky[i].trim();
        if (!l) continue;
        if (/[a-z_]+\s*[=:]/i.test(l) || l.startsWith('[')) break;
        body.push(cti(l));
      }
      const zbytek = radky.slice(iP).join('\n');
      const hod = k => { const m = zbytek.match(new RegExp('^\\s*' + k + '\\s*[=:]\\s*([-\\d.]+)', 'mi')); return m ? Number(m[1]) : null; };
      const rx = { minX: hod('min_x'), maxX: hod('max_x'), minY: hod('min_y'), maxY: hod('max_y') };
      return over({ body, format: 'Klipper – uložený profil', prvniRadek: 'vpredu', rozsahXY: Object.values(rx).every(Number.isFinite) ? rx : null });
    }
    const klipperVypis = /Probed Z positions/i.test(t);
    // Klipper BED_MESH_OUTPUT: brát sondou změřené body (zepředu), ne interpolovanou síť „Measured points“ vypsanou odzadu
    if (klipperVypis) {
      const i0 = radky.findIndex(l => /Probed Z positions/i.test(l));
      let i1 = i0 + 1;
      while (i1 < radky.length && /^[\s\d.+\-eE]+$/.test(radky[i1]) && radky[i1].trim()) i1++;
      radky = radky.slice(i0 + 1, i1);
    }
    const ubl = /Topography|Bed Topography/i.test(t);
    const prusa = !klipperVypis && /Measured points|Num X,Y/i.test(t);
    const marlinBil = /Bilinear Leveling Grid/i.test(t);
    // obecně: řádky s čísly (bez závorek [ ] a svislých čar), volitelný štítek řádku
    const kandidati = [];
    for (const l of radky) {
      if (l.includes('|') && !l.replace(/[[\]|]/g, '').trim()) continue;   // oddělovač řádků v lidském výpisu UBL („   |“)
      const tok = l.replace(/[[\]|]/g, ' ').replace(/\(\s*[-\d.]+\s*,\s*[-\d.]+\s*\)/g, ' ').trim().split(/[\s,;]+/).filter(Boolean);
      if (tok.length >= 2 && tok.every(x => CISLO.test(x))) kandidati.push(tok);
      else kandidati.push(null);
    }
    // nejdelší souvislý blok řádků se stejným počtem hodnot (případně + štítek)
    let nej = [], akt = [];
    for (const tok of kandidati.concat([null])) {
      if (tok && (!akt.length || tok.length === akt[0].length)) akt.push(tok);
      else { if (akt.length > nej.length) nej = akt; akt = tok ? [tok] : []; }
    }
    if (nej.length < 2) throw new Error('Ve výpisu není tabulka čísel (aspoň 2 řádky po 2 hodnotách).');
    // záhlaví sloupců 0 1 2 … pryč
    const jeIndex = tok => tok.every((x, i) => Number(x) === i || Number(x) === i + 1);
    let blok = nej;
    if (jeIndex(blok[0])) blok = blok.slice(1);
    // štítek řádku: první sloupec celá čísla tvořící posloupnost
    let stitky = null;
    const prvniSl = blok.map(tok => tok[0]);
    if (blok[0].length >= 3 && prvniSl.every(x => /^\d+$/.test(x))) {
      const n = prvniSl.map(Number), set = new Set(n);
      const posl = set.size === n.length && Math.max(...n) - Math.min(...n) === n.length - 1;
      const ostatniDesetinne = blok.some(tok => tok.slice(1).some(x => /\./.test(x)));
      if (posl && ostatniDesetinne) stitky = n;
    }
    let body = blok.map(tok => (stitky ? tok.slice(1) : tok).map(Number));
    // Prusa G81 vypisuje odzadu (y od MESH_NUM_Y_POINTS − 1 dolů), ostatní bez štítků zepředu
    let prvniRadek = prusa && !stitky ? 'vzadu' : 'vpredu';
    if (stitky) {
      // řádek 0 = přední (Y min) – seřadit podle štítku
      const par = body.map((r, i) => [stitky[i], r]).sort((a, b) => a[0] - b[0]);
      body = par.map(x => x[1]);
    }
    const format = klipperVypis ? 'Klipper – Probed Z positions' : ubl ? 'Marlin UBL' : marlinBil ? 'Marlin – bilineární síť' : prusa ? 'Prusa G81' : stitky ? 'tabulka s čísly řádků' : 'obecná tabulka';
    return over({ body, format, prvniRadek, rozsahXY: null, stitky: !!stitky });
  }
  function over(r) {
    const n = r.body[0] && r.body[0].length;
    if (r.body.length < 2 || !(n >= 2) || r.body.some(x => x.length !== n || x.some(v => !Number.isFinite(v)))) throw new Error('Síť musí být obdélníková tabulka čísel (všechny řádky stejně dlouhé).');
    if (r.body.length > 50 || n > 50) throw new Error('Síť je větší než 50 × 50 bodů.');
    if (r.body.some(x => x.some(v => Math.abs(v) > 10))) throw new Error('Hodnoty přes ±10 mm – nejde o síťové vyrovnání v milimetrech.');
    return r;
  }

  /** Body sítě v souřadnicích stránky (střed tiskové plochy = 0) a výšky z (+ = podložka výš). */
  function body(p) {
    const m = p.mesh, B = m.body;
    if (!B.length) return [];
    const radky = m.prvniRadek === 'vzadu' ? B.slice().reverse() : B;
    const W = p.podlozka.sirka, D = p.podlozka.hloubka, ox = p.podlozka.puvodX + W / 2, oy = p.podlozka.puvodY + D / 2;
    const r = rozsahSite(p), ny = radky.length, nx = radky[0].length, out = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      out.push({ i, j, x: r.minX + (r.maxX - r.minX) * (nx > 1 ? i / (nx - 1) : 0.5) - ox, y: r.minY + (r.maxY - r.minY) * (ny > 1 ? j / (ny - 1) : 0.5) - oy, z: radky[j][i] });
    }
    return out;
  }
  /** Rozsah sítě v souřadnicích tiskárny; nezadaný (vše 0) = tisková plocha bez 10 % na každé straně. */
  function rozsahSite(p) {
    const m = p.mesh;
    if (m.maxX > m.minX && m.maxY > m.minY) return { minX: m.minX, maxX: m.maxX, minY: m.minY, maxY: m.maxY, odhad: false };
    const W = p.podlozka.sirka, D = p.podlozka.hloubka, x0 = p.podlozka.puvodX, y0 = p.podlozka.puvodY;
    return { minX: x0 + 0.1 * W, maxX: x0 + 0.9 * W, minY: y0 + 0.1 * D, maxY: y0 + 0.9 * D, odhad: true };
  }

  function analyzuj(p) {
    const B = body(p);
    if (!B.length) return null;
    const n = B.length, tol = p.vyhodnoceni.tolerance;
    const zs = B.map(b => b.z), min = Math.min(...zs), max = Math.max(...zs), prumer = zs.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(zs.reduce((a, z) => a + (z - prumer) ** 2, 0) / n);
    const xs = B.reduce((a, b) => a + b.x, 0) / n, ys = B.reduce((a, b) => a + b.y, 0) / n;
    let Sxx = 0, Sxy = 0, Syy = 0, Sxz = 0, Syz = 0;
    for (const b of B) { const x = b.x - xs, y = b.y - ys, z = b.z - prumer; Sxx += x * x; Sxy += x * y; Syy += y * y; Sxz += x * z; Syz += y * z; }
    const det = Sxx * Syy - Sxy * Sxy;
    const bx = det > 1e-9 ? (Sxz * Syy - Syz * Sxy) / det : 0, cy = det > 1e-9 ? (Syz * Sxx - Sxz * Sxy) / det : 0;
    const rov = (x, y) => prumer + bx * (x - xs) + cy * (y - ys);
    for (const b of B) b.zbytek = b.z - rov(b.x, b.y);
    const zb = B.map(b => b.zbytek), zbytek = Math.max(...zb) - Math.min(...zb);
    const out = { body: B, n, min, max, rozsah: max - min, prumer, std, rovina: { a: prumer, b: bx, c: cy, xs, ys }, naklonX: bx * p.podlozka.sirka, naklonY: cy * p.podlozka.hloubka, zbytek, srouby: [], hlaseni: [], rozsahXY: rozsahSite(p) };
    // šrouby: podložka v místě šroubu je o (rovina − průměr) výš → snížit o tolik (jen náklon; absolutní výšku řeší sonda)
    if (p.srouby.rozlozeni !== 'zadne') {
      for (const s of PRVV.srouby(p)) {
        const zved = -(rov(s.x, s.y) - prumer), otacek = zved / p.srouby.stoupani;
        const akce = Math.abs(zved) < tol / 2 ? 'nechat' : ((zved > 0) === (p.srouby.smer === 'povolit') ? 'povolit' : 'utáhnout');
        out.srouby.push(Object.assign({}, s, { zved, otacek, uhel: Math.abs(otacek) * 360, akce }));
      }
    }
    const H = out.hlaseni, mm = x => fmt(x, 3) + ' mm';
    H.push({ uroven: out.rozsah <= 0.1 ? 'ok' : out.rozsah <= 0.3 ? 'info' : 'varovani', text: `Rozsah sítě ${mm(out.rozsah)} (nejníž ${mm(min)}, nejvýš ${mm(max)}, směrodatná odchylka ${mm(std)}).` });
    H.push({ uroven: 'info', text: out.rozsah <= 0.1 ? 'Výborně rovná podložka.' : out.rozsah <= 0.3 ? 'Běžné – síťové vyrovnání to dorovná.' : 'Velká nerovnost – vyrovnání ji sice kompenzuje, ale výtisky budou mít proměnlivou první vrstvu; srovnejte podložku.' });
    const nkl = Math.max(Math.abs(out.naklonX), Math.abs(out.naklonY));
    if (nkl > Math.max(tol, 0.05)) {
      H.push({ uroven: 'varovani', text: `Náklon podložky: zleva doprava ${PRVV.znamenko(out.naklonX)} mm, zepředu dozadu ${PRVV.znamenko(out.naklonY)} mm (+ = podložka tam výš).` });
      H.push({ uroven: 'info', text: out.srouby.length ? 'Srovnejte šrouby podle tabulky – síť pak bude menší.' : 'Bez šroubů srovnejte osu X (gantry) nebo podložku podložkami.' });
    }
    else H.push({ uroven: 'ok', text: `Náklon v pořádku (do ${mm(nkl)} na celou délku).` });
    if (zbytek > 0.2) H.push({ uroven: 'varovani', text: `Po odečtení náklonu zbývá prohnutí ${mm(zbytek)} – deska je zkroucená nebo prohnutá; šrouby to nespraví, pomůže jen síťové vyrovnání, rovná deska (sklo, nový plát) nebo podložení.` });
    else H.push({ uroven: 'info', text: `Po odečtení náklonu zbývá prohnutí ${mm(zbytek)} – tohle dorovná síťové vyrovnání.` });
    if (out.rozsahXY.odhad) H.push({ uroven: 'info', text: 'Rozsah sítě na podložce není zadaný – počítá se s plochou bez 10 % od okrajů. Pro přesné otáčky šroubů zadejte min/max X a Y ze sondy (mesh_min / mesh_max).' });
    return out;
  }

  const API = { precti, analyzuj, body, rozsahSite };
  if (uzel) module.exports = API; else window.PRVV_MESH = API;
})();
