/* ============================================================
   mechanicke_hracky/jadro.js – hračka na kliku: vačková hřídel v krabičce, tyčky skrz víko a figurky nahoře. Bez DOM.

   MECHHRA.sestav(p) → {dily, stanice, ram, tyce, hlaseni, vysledky, kusovnik}
     souřadnice sestavy: x = podél hřídele (klika vpravo, x roste ke klice), y = do hloubky (divák je na −y), z = nahoru, z = 0 je vršek dna
     díl = {id, nazev, O: prstence v rovině dílu, t: tloušťka, mat: 'ram'|'vacka'|'figura'|'tyc', kusu, barva,
            osy: [[ox, oy, oz], ex, ey, en], pohyb?: θ → osy, popisky, sk}   (těleso = O vytažené o t ve směru en)
   Vačka se počítá opěrnou funkcí h(ψ): plochý talířek na ní leží vždy ve výšce h, takže zdvih přesně odpovídá zadanému pohybu:
     bod profilu = h·n + h′·t, vypuklý profil ⇔ h + h″ > 0. Skutečný zdvih se zpětně měří na hotovém mnohoúhelníku (zdvihNaVacce).
   Klikou se točí po směru hodinových ručiček při pohledu od kliky. θ = natočení hřídele v radiánech.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY, F = uzel ? require('./figury.js') : window.HRACKY_FIGURY;
  const PI = Math.PI, TAU = 2 * PI, G = 9810, N = 360;
  const cz = (x, d = 0) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('cs-CZ', { maximumFractionDigits: d });

  /* ---------- pohybové zákony f(φ) ∈ ⟨0; 1⟩, φ = 0…2π je jedna otáčka ---------- */
  const poly = t => t * t * t * (10 - 15 * t + 6 * t * t);                      // rozběh a doběh bez rázu (3-4-5)
  const usek = (φ, a, b) => Math.max(0, Math.min(1, (φ - a) / (b - a)));
  const st = x => x * PI / 180;
  const hrb = (φ, a, b, c, d) => { const f = ((φ % TAU) + TAU) % TAU; return f < st(c) ? poly(usek(f, st(a), st(b))) : 1 - poly(usek(f, st(c), st(d))); };
  const ZAKONY = {
    excentr: { nazev: 'Plynule nahoru a dolů', kratce: 'kolečko mimo střed', f: φ => (1 - Math.cos(φ)) / 2 },
    dva: { nazev: 'Dvakrát za otáčku', kratce: 'oválná vačka', f: φ => (1 - Math.cos(2 * φ)) / 2 },
    tri: { nazev: 'Třikrát za otáčku', kratce: 'trojlístek', f: φ => (1 - Math.cos(3 * φ)) / 2 },
    vydrz: { nazev: 'Vyjet, počkat, sjet, počkat', kratce: 'schovávaná', f: φ => hrb(φ, 0, 100, 180, 280) },
    kyvnuti: { nazev: 'Pomalu nahoru, rychle dolů', kratce: 'skok a dopad', f: φ => hrb(φ, 0, 230, 240, 345) },
    uder: { nazev: 'Dvojitý úder', kratce: 'tlukot srdce', f: φ => Math.max(hrb(φ, 0, 75, 75, 150), 0.55 * hrb(φ, 150, 215, 215, 290)) },
    spad: { nazev: 'Pomalu nahoru a spadnout', kratce: 'šneková vačka', f: φ => (((φ % TAU) + TAU) % TAU) / TAU },
    vlastni: { nazev: 'Vlastní průběh', kratce: 'nakreslíte ho v grafu', f: null },
  };
  /** Vlastní průběh: periodická křivka přes 12 nebo 36 hodnot (0–100 %), vyhlazená kosinovou řadou do 5. (8.) násobku – má spojité zrychlení. */
  function vlastni(body) {
    const n = body.length, A = [];
    const kM = n > 12 ? 8 : 5, kT = n > 12 ? 60 : 40; for (let k = 0; k <= kM; k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += body[i] * Math.cos(TAU * k * i / n); b += body[i] * Math.sin(TAU * k * i / n); } const tl = Math.exp(-k * k / kT); A.push([a * (k ? 2 : 1) / n * tl, b * (k ? 2 : 1) / n * tl]); }
    const g = φ => A.reduce((s, [a, b], k) => s + a * Math.cos(k * φ) + b * Math.sin(k * φ), 0);
    let mi = Infinity, ma = -Infinity; for (let i = 0; i < 720; i++) { const v = g(TAU * i / 720); mi = Math.min(mi, v); ma = Math.max(ma, v); }
    const r = Math.max(1e-6, ma - mi), rozsah = Math.max(...body) - Math.min(...body);
    return rozsah < 1 ? () => 0 : φ => (g(φ) - mi) / r;
  }
  const zakon = s => (s.zakon === 'vlastni' ? vlastni(s.body) : (ZAKONY[s.zakon] || ZAKONY.excentr).f);

  /* ---------- vačka ---------- */
  const RHO = 3;   // nejmenší křivost profilu, aby hrana nebyla špička
  /** {O (profil v rovině vačky: x = hloubka y, y = výška z při θ = 0), r0, zdvih, hP: max|h′|, Rmax, h: φ → výška} */
  function vacka(s, rMin, w = 6) {
    const f = zakon(s), z = s.zdvih, faze = st(s.faze), n = 720, dd = TAU / n, spad = s.zakon === 'spad';
    const v = Array.from({ length: n }, (_, i) => z * f(TAU * i / n));
    let r0 = rMin, hP = 0; const d1 = [], d2 = [];
    if (spad) { hP = z / TAU; for (let i = 0; i < n; i++) { d1.push(hP); d2.push(0); } } else {
      for (let i = 0; i < n; i++) { const a = v[(i + 1) % n], b = v[(i + n - 1) % n]; d1.push((a - b) / (2 * dd)); d2.push((a - 2 * v[i] + b) / (dd * dd)); }
      for (let i = 0; i < n; i++) { r0 = Math.max(r0, RHO - v[i] - d2[i]); hP = Math.max(hP, Math.abs(d1[i])); }
    }
    // hřídel se točí o −θ (po směru), nahoře je tedy v soustavě vačky směr 90° + θ; fáze pohyb o tolik stupňů zpozdí
    const O = [];
    for (let i = 0; i < n; i += 2) { const ψ = PI / 2 + TAU * i / n + faze, h = r0 + v[i], c = Math.cos(ψ), q = Math.sin(ψ); O.push([h * c - d1[i] * q, h * q + d1[i] * c]); }
    if (spad) { const ψ = PI / 2 + TAU + faze, h = r0 + z, c = Math.cos(ψ), q = Math.sin(ψ); const C = [h * c - hP * q, h * q + hP * c]; O.push(C);
      // stupeň je podříznutý, aby z něj talířek (polovina šířky w) spadl naráz a nesjížděl po hraně
      const R = Math.hypot(C[0], C[1]), δ = Math.asin(Math.min(0.9, w / R)) + st(6), ax = -C[0] / R, ay = -C[1] / R, u = [ax * Math.cos(δ) - ay * Math.sin(δ), ax * Math.sin(δ) + ay * Math.cos(δ)];
      const pul = C[0] * u[0] + C[1] * u[1], dis = pul * pul - (R * R - r0 * r0), L = dis > 0 ? -pul - Math.sqrt(dis) : -pul, B = [C[0] + L * u[0], C[1] + L * u[1]]; O.push(B);
      let a0 = Math.atan2(B[1], B[0]), a1 = Math.atan2(O[0][1], O[0][0]); while (a1 < a0) a1 += TAU; const rb = Math.hypot(B[0], B[1]), re = Math.hypot(O[0][0], O[0][1]);
      if (a1 - a0 < PI) for (let k = 1; k < 10; k++) { const a = a0 + (a1 - a0) * k / 10, q1 = rb + (re - rb) * k / 10; O.push([q1 * Math.cos(a), q1 * Math.sin(a)]); }
    }
    const Rmax = Math.max(...O.map(b => Math.hypot(b[0], b[1])));
    return { O, r0, zdvih: z, hP, Rmax, spad, d2 };
  }
  /** Výška talířku nad osou: nejvyšší bod natočeného profilu v pruhu |y| ≤ w (tak talířek na vačce opravdu leží). */
  function zdvihNaVacce(O, θ, w) {
    const c = Math.cos(θ), s = Math.sin(θ); let m = -Infinity, kde = 0, p = O[O.length - 1], a = p[0] * c + p[1] * s, b = -p[0] * s + p[1] * c;
    for (const q of O) {
      const x = q[0] * c + q[1] * s, y = -q[0] * s + q[1] * c;
      if (Math.abs(x) <= w && y > m) { m = y; kde = x; }
      for (const g of [-w, w]) if ((a - g) * (x - g) < 0) { const h = b + (y - b) * (g - a) / (x - a); if (h > m) { m = h; kde = g; } }
      a = x; b = y;
    }
    return [m, kde];
  }

  /* ---------- kolíkový převod do pravého úhlu ----------
     Svislé kolo na hřídeli má kolíky podél hřídele (kruh RA), vodorovné kolo na tyčce kolíky dolů (kruh RB). Osy dotýkajících se kolíků jsou na sebe kolmé,
     natočení se počítá z jejich skutečné vzdálenosti: každý kolík na hřídeli tlačí před sebou nejbližší kolík vodorovného kola.
     Vrací i to, jestli se některý kolík nezapíchne zezadu do vedlejšího (jam). Kolíků na hřídeli je kA z nA míst: kA < nA = pohyb po krocích. */
  function chodKoliku(nA, kA, nB, r, mez, dB, tA, vu, K) {
    const t = 4 * r + mez, RA = nA * t / TAU, RB = nB * t / TAU, pA = TAU / nA, pB = TAU / nB, krok = TAU / K, T = new Float64Array(K), r2 = 4 * r * r, vz = (2 * r + vu) * (2 * r + vu); let al = (2 * r + 0.2) / RB, jam = 0, skok = 0, start = 0;
    const DB = Math.acos(Math.max(-1, 1 - (dB + 2 * r + vu) / RA)), MB = Math.acos(Math.max(0, 1 - (tA + 2 * r + vu) / RB));      // dál od vrcholu se kolíky nepotkají
    for (let ot = 0; ot < 3; ot++) {
      if (ot === 2) { start = al; jam = 0; skok = 0; }
      for (let k = 0; k < K; k++) {
        const θ = krok * k, a0 = al;
        for (let it = 0; it < 6; it++) {
          let zm = false;
          for (let i = 0; i < kA; i++) {
            let q = ((θ - i * pA) % TAU + TAU) % TAU; if (q > PI) q -= TAU; if (Math.abs(q) > DB) continue;
            const yA = RA * Math.sin(q), dz = Math.max(0, -dB - RA * Math.cos(q) + RA);
            for (let j = 0; j < nB; j++) {
              let b = ((al + j * pB) % TAU + TAU) % TAU; if (b > PI) b -= TAU; if (Math.abs(b) > MB) continue;
              const dx = Math.max(0, RB - RB * Math.cos(b) - tA), dy = RB * Math.sin(b) - yA, zb = dx * dx + dz * dz;
              if (dy > 0) { if (zb >= r2) continue; const need = Math.sqrt(r2 - zb); if (dy >= need - 1e-6) continue; const s = (yA + need) / RB; if (s >= 1) { jam = 99; continue; } const add = Math.asin(s) - b; if (add > 1e-7) { al += add; zm = true; } } else if (zb < vz) jam = Math.max(jam, Math.sqrt(vz - zb) + dy);
            }
          }
          if (!zm) break;
        }
        T[k] = al; skok = Math.max(skok, (al - a0) / krok);
      }
    }
    return { RA, RB, jam, kroku: (al - start) / pB, posun: al - start, T, skok: skok * nB / nA };
  }
  const mezKol = new Map();
  /** Najde délky kolíků a mezeru, se kterými převod nedrhne. Délky kolíků vyjdou v celých milimetrech. */
  function kolikovyPrevod(prevod, zuby, r, rMin, tv, vu, krokem) {
    const klic = [prevod, zuby, r, rMin, tv, vu, krokem].map(x => (typeof x === 'number' ? x.toFixed(3) : x)).join(); if (mezKol.has(klic)) return mezKol.get(klic);
    let nej = null;
    for (const [mez, navic] of [[3, 0], [4, 0], [5, 0], [6, 0], [4, 1], [4, 2], [5, 3], [4, 4]]) {
      const t = 4 * r + mez, nMin = Math.max(8, Math.ceil(rMin * TAU / t)); let nB = zuby + navic, nA = krokem ? Math.max(12, nMin) : Math.round(prevod * nB); while (!krokem && nA < nMin && nB < 40) nA = Math.round(prevod * ++nB);
      if (nA < nMin) nA = nMin; const kA = krokem ? Math.max(1, Math.min(nA - 4, Math.round(prevod * nB) - 1)) : nA, La0 = tv + r + 1, Lb0 = tv + r + 4, La = Math.ceil(La0 + 1.5 * r);
      for (let Lb = Math.ceil(Lb0 + 0.6 * r); Lb <= Lb0 + 3.4 * r; Lb++) {
        const q = chodKoliku(nA, kA, nB, r, mez, Lb - Lb0, La - La0, vu, 360); if (q.jam > 0 || Math.abs(q.kroku - Math.round(q.kroku)) > 2e-3 || (!krokem && Math.round(q.kroku) !== nA)) continue;
        if (!nej || q.skok < nej.skok - 0.01) nej = { nA, kA, nB, mez, dB: Lb - Lb0, tA: La - La0, La, Lb, skok: q.skok };
      }
      if (nej && nej.skok < 1.45) break;
    }
    if (nej) Object.assign(nej, chodKoliku(nej.nA, nej.kA, nej.nB, r, nej.mez, nej.dB, nej.tA, 0, 1440));
    if (mezKol.size > 60) mezKol.clear(); mezKol.set(klic, nej); return nej;
  }

  /* ---------- drobné tvary ---------- */
  const kruh = (x, y, r) => Q.kruh(x, y, r, Math.max(32, Math.min(120, Math.round(r * 5))));
  const obd = (x, y, w, h) => Q.obdelnik(x, y, w, h);
  const otoc = (O, a) => Q.mapuj(O, (x, y) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
  const zaobl = (x, y, w, h, r) => { const B = []; for (const [cx, cy, a] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]) for (let i = 0; i <= 6; i++) { const u = st(a + 15 * i); B.push([cx + r * Math.cos(u), cy + r * Math.sin(u)]); } return B; };
  const otvorHridele = (p, vule) => (p.hridelTvar === 'ctverec' ? [obd(-(p.hridel + vule) / 2, -(p.hridel + vule) / 2, p.hridel + vule, p.hridel + vule)] : [kruh(0, 0, (p.hridel + vule) / 2)]);
  const ztuh = p => (p.hridelTvar === 'ctverec' ? p.hridel * Math.SQRT2 : p.hridel) / 2;   // poloměr opsaný hřídeli
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], mX = [-1, 0, 0], mY = [0, -1, 0];

  const POHYBY = {
    zdvih: { nazev: 'Nahoru a dolů', ikona: '↕️', vacka: true },
    otaceni: { nazev: 'Otáčení', ikona: '🔄' },
    oboji: { nazev: 'Otáčení se zdvihem', ikona: '🌀', vacka: true },
    kolebka: { nazev: 'Kolébání', ikona: '⛵', vacka: true },
    houpani: { nazev: 'Houpání vpřed a vzad', ikona: '🐎' },
    kridla: { nazev: 'Mávání křídly', ikona: '🦉', vacka: true },
  };
  const POHONY = { treni: 'třením – jednoduché, přibližný převod', koliky: 'kolíky – přesný převod', krok: 'kolíky po krocích – pootočí se a čeká' };
  const KULISY = { zadna: 'bez kulisy', vlny: 'vlny', trava: 'tráva', mraky: 'mraky', kopce: 'kopce' };
  const STAN = { pohyb: 'zdvih', zakon: 'excentr', zdvih: 16, faze: 0, prevod: 1, vykyv: 12, figura: 'hvezda', vel: 55, zrcadlo: false, barva: '#d95f3b', talir: 0, kusu: 4, pohon: 'treni', zuby: 12, kridlo: 60, kridloTvar: 'ptaci', vlastni: [], body: [0, 20, 60, 95, 100, 70, 40, 45, 60, 35, 10, 0] };
  const VYCHOZI = {
    nazev: '', pocet: 3, tk: 6, tv: 6, tf: 4, hridel: 8, hridelTvar: 'ctverec', tyc: 10, kolik: 5, vule: 0.4, lepeni: 0.1, rezka: 0, hloubka: 0, rozestup: 0,
    kulisa: 'zadna', kulisaVyska: 22, kulisaBarva: '#6fa8c9', barvaRam: '#d9b98a', format: 'A4', popisky: true,
    s1: Object.assign({}, STAN, { figura: 'zajic', barva: '#c98b52' }), s2: Object.assign({}, STAN, { figura: 'liska', faze: 120, barva: '#d9682f' }),
    s3: Object.assign({}, STAN, { figura: 'medved', faze: 240, barva: '#7d5a3c', vel: 62 }), s4: Object.assign({}, STAN, { figura: 'ptak', faze: 60, barva: '#4d7fb8' }),
  };
  const MEZE = { pocet: [1, 4, true], tk: [3, 18], tv: [3, 18], tf: [2, 10], hridel: [5, 16], tyc: [6, 16], kolik: [3, 8], vule: [0.1, 1.5], lepeni: [0, 0.6], rezka: [0, 0.6], hloubka: [0, 300], rozestup: [0, 200], kulisaVyska: [8, 80] };
  for (const s of ['s1', 's2', 's3', 's4']) Object.assign(MEZE, { [s + '.zdvih']: [2, 40], [s + '.faze']: [0, 360], [s + '.prevod']: [0.1, 3], [s + '.vykyv']: [3, 30], [s + '.vel']: [15, 160], [s + '.talir']: [0, 160], [s + '.kusu']: [1, 8, true], [s + '.zuby']: [8, 24, true], [s + '.kridlo']: [20, 200] });
  const BARVA = /^#[0-9a-f]{6}$/i, barvu = (o, k, vych) => { if (!BARVA.test(o[k])) o[k] = vych; };   // jde do SVG, z cizího odkazu tam nesmí nic jiného
  function uprav(p) { barvu(p, 'kulisaBarva', VYCHOZI.kulisaBarva); barvu(p, 'barvaRam', VYCHOZI.barvaRam); for (const k of ['s1', 's2', 's3', 's4']) { barvu(p[k], 'barva', VYCHOZI[k].barva); const b = Array.isArray(p[k].body) ? p[k].body : []; p[k].body = Array.from({ length: b.length === 36 ? 36 : 12 }, (_, i) => Math.max(0, Math.min(100, Math.round(Number.isFinite(+b[i]) ? +b[i] : 0)))); if (p[k].pohon !== 'krok') p[k].prevod = Math.max(0.3, p[k].prevod); p[k].vlastni = F.overVlastni(p[k].vlastni); if (p[k].figura === 'vlastni' && !p[k].vlastni.length) p[k].figura = 'hvezda'; } }

  const MAX_HOUP = 25;   // ° – výstředník i víko rostou s 1/(1 − 2·sin), u 30° už nade všechny meze
  const HUSTOTA = 0.65e-3;   // g/mm³, překližka i smrkové tyčky zhruba
  const ZAREZ = 15;   // hloubka zářezu v tyčce pro figurku
  /** Figurka s jazýčkem do zářezu tyčky; jazýček sahá až tam, kde je silueta nad tyčkou plná. */
  function krk(O, w, vel) {   // do jaké výšky sahá spojka od paty: kde je silueta v celé šířce w plná, jinak aspoň tam, kde na ni vůbec dosáhne
    for (let y = 0; y < vel * 0.7; y += 0.5) if ([-1, -0.5, 0, 0.5, 1].every(k => Q.uvnitr(O, k * w / 2 * 0.98, y + 0.01))) return y;
    for (let y = 0; y < vel; y += 0.5) if (Q.uvnitr(O, 0, y + 0.01)) return Math.max(vel * 0.7, y + 2);
    return vel * 0.7;
  }
  function sJazykem(p, s, sirka, hloubka) {
    let O = F.tvar(s.figura, s.vel, s.vlastni); if (s.zrcadlo) O = O.map(r => r.map(b => [-b[0], b[1]]).reverse());
    const y = krk(O, sirka, s.vel);
    const R = Q.sjednot([O[0]].map(kladne), [obd(-sirka / 2, -hloubka, sirka, hloubka + y + 2)]), D = O.slice(1).map(kladne);
    const k = Q.kusy(D.length ? Q.rozdil(R, D) : R)[0]; return { O: [k.obrys, ...k.diry], krk: y };
  }
  const kladne = r => (Q.obsah(r) < 0 ? r.slice().reverse() : r);
  /** Plocha S, těžiště x, y a polární moment I (k počátku) obrysu s otvory. */
  function teziste(O) {
    let S = 0, x = 0, y = 0, I = 0; O.forEach((r0, i) => { const r = i ? kladne(r0).slice().reverse() : kladne(r0); for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const a = r[j], b = r[k], w = a[0] * b[1] - b[0] * a[1]; S += w / 2; x += (a[0] + b[0]) * w / 6; y += (a[1] + b[1]) * w / 6; I += w * (a[0] * a[0] + a[0] * b[0] + b[0] * b[0] + a[1] * a[1] + a[1] * b[1] + b[1] * b[1]) / 12; } });
    return { S, x: x / S, y: y / S, I };
  }

  function kulisaTvar(druh, W, v) {
    const B = [], n = Math.max(2, Math.round(W / (v * 1.9)));
    if (druh === 'vlny') for (let i = 0; i < n; i++) { const x = -W / 2 + W * i / n, w = W / n; for (let k = 0; k < 12; k++) { const t = k / 12; B.push([x + w * (t + 0.10 * Math.sin(TAU * t)), v * (0.66 + 0.34 * (Math.cos(TAU * t)))]); } }
    else if (druh === 'trava') { const m = Math.round(W / 7), r = Q.nahoda(7); for (let i = 0; i < m; i++) { const x = -W / 2 + W * i / m, w = W / m; B.push([x, v * 0.45], [x + w * (0.3 + 0.5 * r()), v * (0.7 + 0.3 * r())]); } }
    else if (druh === 'mraky') for (let i = 0; i < n; i++) { const x = -W / 2 + W * i / n, w = W / n; for (let k = 0; k < 14; k++) { const a = PI - PI * k / 14; B.push([x + w / 2 + w / 2 * Math.cos(a), v * ((i % 2 ? 0.45 : 0.55) + (i % 2 ? 0.55 : 0.4) * Math.sin(a))]); } }
    else for (let i = 0; i <= 80; i++) { const x = i / 80; B.push([-W / 2 + W * x, v * (0.62 + 0.24 * Math.sin(5.1 * x + 0.6) + 0.14 * Math.sin(11.3 * x + 2))]); }
    B.push([W / 2, B[0][1]], [W / 2, 0], [-W / 2, 0]); return kladne(B);
  }

  function sestav(p) {
    const H = [], hl = (typ, text, pole, oprava) => H.push({ uroven: typ, text, pole: pole || null, oprava }), dily = [], tyce = [], pr = d => { if (d.O.length) dily.push(Object.assign({ kusu: 1, sk: 0 }, d)); };   // prázdný obrys = zářez ukrojil celou tyčku, hlásí kontrola
    const n = p.pocet, rh = ztuh(p), rMin = rh + 4, d = p.tyc, tv = p.tv, tk = p.tk, tf = p.tf, vu = p.vule, le = p.lepeni, S = [];

    /* ---------- 1. každá stanice sama za sebe: mechanismus a jeho krajní meze ---------- */
    for (let i = 0; i < n; i++) {
      const s = p['s' + (i + 1)], c = 's' + (i + 1), q = { i, s, c, pohyb: s.pohyb, nazev: `${i + 1}. ${(F.seznam.find(f => f[0] === s.figura) || ['', '📷 Vlastní silueta'])[1]}` }; S.push(q);
      q.vaz = POHYBY[s.pohyb].vacka;
      if (s.pohyb === 'houpani') {
        q.w = Math.max(10, d);                       // šířka táhla z překližky
        q.H0 = 0; q.sin = Math.sin(st(Math.min(MAX_HOUP, s.vykyv)));      // výstřednost se dopočítá, až bude známá výška víka
      } else if (s.pohyb === 'otaceni' && s.pohon !== 'treni' && (q.kol = kolikovyPrevod(s.prevod, s.zuby, p.kolik / 2, rh + 8 + 2 * p.kolik, tv, vu, s.pohon === 'krok'))) {
        const k = q.kol, r = q.rk = p.kolik / 2; q.Rk = k.RA + r + 3; q.rp = k.RB + r + 3; q.a = k.RB + r + 1 + tv / 2; q.hmin = q.hmax = k.RA + r + 4; q.Rdole = q.Rk; q.xc = k.RB; q.vyska = () => q.hmin; q.otacka = k.posun / TAU;
        const n = k.T.length, f = st(s.faze); q.natoc = θ => { const u = (θ - f) / TAU, c0 = Math.floor(u), w = (u - c0) * n, j = Math.min(n - 1, Math.floor(w)), a = k.T[j], b = j + 1 < n ? k.T[j + 1] : k.T[0] + k.posun; return -(c0 * k.posun + a + (b - a) * (w - j)); };
        if (q.Rk > 60 || q.rp > 60) hl('varovani', `${q.nazev}: větší z obou kol má průměr ${cz(2 * Math.max(q.Rk, q.rp))} mm. Uberte kolíky nebo zvolte převod blíž k jedné.`, c + '.zuby', s.zuby > 8 ? { text: 'Osm kolíků', pole: c + '.zuby', hodnota: 8 } : { text: 'Převod blíž k jedné', pole: c + '.prevod', hodnota: Math.round((s.prevod + 1) * 5) / 10 });
        if (Math.abs(q.otacka - s.prevod) > 0.02 * s.prevod) hl('info', `${q.nazev}: s celým počtem kolíků vyjde ${cz(q.otacka, 2)} otáčky na jednu otáčku kliky.`, c + '.prevod');
      } else if (s.pohyb === 'otaceni') {
        if (s.pohon !== 'treni') hl('varovani', `${q.nazev}: s tímto převodem by se kolíky zasekly, figurka se proto otáčí třením. Zkuste jiný převod nebo počet kolíků.`, c + '.prevod');
        q.a = Math.max(d / 2 + tv / 2 + 3, rMin / s.prevod); q.Rk = q.a * s.prevod;                          // kolo na hřídeli, talířek leží na jeho okraji
        q.rp = q.a + tv / 2 + 3; q.hmin = q.hmax = q.Rk; q.Rdole = q.Rk; q.xc = q.a; q.vyska = () => q.Rk;
        q.natoc = θ => -θ * s.prevod;
        if (q.Rk > 60) hl('varovani', `${q.nazev}: kolo na hřídeli má průměr ${cz(2 * q.Rk)} mm – menší převod krabičku zmenší.`, c + '.prevod');
      } else {
        const v = q.v = vacka(s, rMin, Math.max(d / 2 + 1, s.zdvih / TAU + 2)); q.spad = v.spad; q.Rdole = v.Rmax;
        q.wy = v.spad ? Math.max(d / 2 + 1, v.hP + 2) : Math.max(d / 2 + 2, v.hP + 3);                       // polovina talířku do hloubky
        q.a = s.pohyb === 'oboji' ? d / 2 + tv / 2 + 3 : 0;
        if (s.pohyb === 'oboji') { q.rp = Math.hypot(q.a + tv / 2, v.hP) + 3; q.wy = v.spad ? q.wy : q.rp; }
        q.tab = Array.from({ length: N }, (_, k) => zdvihNaVacce(v.O, TAU * k / N, s.pohyb === 'oboji' ? Math.sqrt(q.rp * q.rp - (q.a - tv / 2) * (q.a - tv / 2)) : q.wy));
        q.vyska = θ => { const u = ((θ / TAU % 1) + 1) % 1 * N, k = Math.floor(u) % N, t = u - Math.floor(u); return q.tab[k][0] * (1 - t) + q.tab[(k + 1) % N][0] * t; };
        q.hmin = Math.min(...q.tab.map(t => t[0])); q.hmax = Math.max(...q.tab.map(t => t[0])); q.xc = Math.hypot(q.a, Math.max(...q.tab.map(t => Math.abs(t[1]))));
        if (s.pohyb === 'oboji') {                   // třením o vačku mimo osu se talířek otáčí: obvodová rychlost v místě dotyku / rameno
          const K = [0]; for (let k = 0; k < N; k++) { const [h, y] = q.tab[k]; K.push(K[k] + h * q.a / (q.a * q.a + y * y) * TAU / N); }
          q.otacka = K[N]; q.natoc = θ => { const u = θ / TAU, c0 = Math.floor(u), k = (u - c0) * N, j = Math.min(N - 1, Math.floor(k)); return -(c0 * K[N] + K[j] + (K[j + 1] - K[j]) * (k - j)); };
        }
        if (v.Rmax > 48) hl('varovani', `${q.nazev}: vačka má poloměr ${cz(v.Rmax)} mm. Zmenšete zdvih nebo zvolte klidnější průběh.`, c + '.zdvih', { text: 'Zmenšit zdvih o třetinu', pole: c + '.zdvih', hodnota: Math.max(2, Math.round(s.zdvih * 0.66)) });
        if (v.spad) hl('info', `${q.nazev}: šneková vačka snese otáčení jen jedním směrem (po směru hodin od kliky). Opačně se talířek zasekne o její stupeň.`, c + '.zakon');
      }
    }
    if (p.hridelTvar === 'kruh' && S.filter(q => q.vaz || q.pohyb === 'houpani').length > 1) hl('info', 'Na kulaté hřídeli musíte vačky pootočit sami podle rysek na šablonách. Čtvercová hřídel je natočí sama.', 'hridelTvar', { text: 'Použít čtvercovou', pole: 'hridelTvar', hodnota: 'ctverec' });

    /* ---------- 2. vedení tyček: dost dlouhé, aby se nepříčily ---------- */
    const svisle = S.filter(q => q.pohyb !== 'houpani'), xc = Math.max(0, ...svisle.map(q => q.xc));
    const Lpot = svisle.length ? Math.max(2.2 * d, 1.1 * xc) : 0, nVod = svisle.length ? Math.max(1, Math.ceil((Lpot - tk) / tk - 1e-9)) : 0, Lved = tk * (1 + nVod);

    /* ---------- 3. výšky: osa hřídele, víko; houpání se dopočítá iterací (výstřednost ↔ výška víka) ---------- */
    let zS = 0, zV = 0;
    for (let it = 0; it < 400; it++) {
      zS = Math.max(rh + 8, ...S.map(q => (q.pohyb === 'houpani' ? q.Rr || 0 : q.Rdole))) + 4;
      const nad = Math.max(0, ...svisle.map(q => q.hmax)), hou = Math.max(0, ...S.filter(q => q.pohyb === 'houpani').map(q => (q.Rr || 0) + 3));
      zV = zS + Math.max(svisle.length ? nad + tv + 2 + nVod * tk : 0, hou);
      let zm = 0;
      for (const q of S) if (q.pohyb === 'houpani') { const e = q.sin * (zV + tk / 2 - zS); zm = Math.max(zm, Math.abs(e - (q.e || 0))); q.e = e; q.Re = e + rh + 4; q.Ri = q.Re + vu / 2; q.Ro = q.Ri + 8; q.Rr = q.Ro + e; }
      if (zm < 1e-6) break;
    }
    const zN = zV + tk;   // horní plocha víka
    zS = Math.round(zS * 1000) / 1000;
    for (const q of S) if (q.pohyb === 'houpani') {
      const pole = q.c + '.vykyv', mensi = Math.max(3, Math.min(18, Math.round(q.s.vykyv * 0.7))), oprava = { text: `Náklon ${mensi}°`, pole, hodnota: mensi };
      if (q.s.vykyv > MAX_HOUP) hl('chyba', `${q.nazev}: houpání o ${cz(q.s.vykyv)}° se do krabičky nevejde, model je spočítaný jen pro ${MAX_HOUP}°.`, pole, oprava);
      else if (q.Re > 48) hl('varovani', `${q.nazev}: výstředník má poloměr ${cz(q.Re)} mm a krabička je kvůli němu vysoká. Zmenšete náklon.`, pole, oprava);
    }

    /* ---------- 4. nahoře: figurky a jejich rozsah do stran ---------- */
    for (const q of S) {
      const s = q.s, dz = d;
      if (q.pohyb === 'houpani') {
        const fig = F.tvar(s.figura, s.vel, s.vlastni), fO = s.zrcadlo ? fig.map(r => r.map(b => [-b[0], b[1]]).reverse()) : fig, b = Q.obal(fO), hw = Math.max(Math.abs(b[0]), Math.abs(b[2])), Hh = zV + tk / 2 - zS;
        q.stav = θ => { const cy = q.e * Math.sin(θ), cz0 = q.e * Math.cos(θ), β = Math.atan2(-cy, Hh - cz0); return { cy, cz: cz0, β }; };     // β = odklon táhla od svislice (kladný = dozadu, +y)
        // délka táhla: ani nakloněná pata figurky nesmí škrtnout o víko
        let L = 0; for (let k = 0; k < N; k++) { const { cz: c0, β } = q.stav(TAU * k / N); L = Math.max(L, (zN + 2.5 - zS - c0 + hw * Math.abs(Math.sin(β))) / Math.cos(β)); }
        q.L = L; let sl = 0; q.uhel = 0; for (let k = 0; k < N; k++) { const { β } = q.stav(TAU * k / N); q.uhel = Math.max(q.uhel, Math.abs(β)); sl = Math.max(sl, q.w / 2 / Math.cos(β) + tk / 2 * Math.tan(Math.abs(β))); }
        q.sterbina = sl + vu / 2; q.zdvihM = 2 * q.e;
        // figurka je zvlášť a lepí se z boku na táhlo až nad víkem: vcelku by neprošla štěrbinou ani figurka shora, ani prstenec zdola
        const y0 = krk(fO, q.w, s.vel); let lep = 0; while (lep < 28 && [-1, 0, 1].every(k => Q.uvnitr(fO, k * q.w / 2 * 0.98, y0 + lep + 1))) lep += 1; q.yL = y0; q.lep = Math.max(14, lep);
        const ks = Q.kusy(Q.rozdil(Q.sjednot([kruh(0, 0, q.Ro)], [obd(-q.w / 2, 0, q.w, L + y0 + q.lep)]), [kruh(0, 0, q.Ri)]))[0]; q.O = [ks.obrys, ...ks.diry]; q.F = fO;
        q.lepPlocha = Q.prunik(fO.map((r, i) => (i ? kladne(r).slice().reverse() : kladne(r))), [obd(-q.w / 2, 0, q.w, y0 + q.lep)]).reduce((x, r) => x + Q.obsah(r), 0);
        q.mechL = q.mechP = tv / 2 + tf + 0.5; q.nahL = tv / 2 + 1; q.nahP = tv / 2 + tf + 1;
        const dosah = Math.max(...Array.from({ length: 72 }, (_, k) => { const { cy, β } = q.stav(TAU * k / 72); return Math.max(...fO[0].map(b1 => Math.abs(cy + (b1[1] + L) * Math.sin(β) + b1[0] * Math.cos(β)))); }));
        q.hloub = Math.max(q.Rr, q.sterbina); q.hloubNahore = dosah;
        continue;
      }
      const pad = q.rp ? q.rp : q.wy; q.hloub = Math.max(q.Rdole, pad);
      q.mechL = Math.max(q.rp || tv / 2 + 3, d / 2 + 6, q.a + tv / 2); q.mechP = q.mechL;       // a > 0: vačka je vlevo od tyčky
      if (q.pohyb === 'kolebka') {
        const h0 = (q.hmin + q.hmax) / 2, m = (q.hmax - q.hmin) / 2; q.b = Math.max(d + 8, m / Math.tan(st(s.vykyv))); q.zc = zN + 6 + m + 8; // výška čepu ve střední poloze
        q.naklon = θ => Math.atan2(q.vyska(θ) - h0, q.b); q.uhel = Math.atan2(m, q.b); q.h0 = h0;
        const bx = -q.b / 2, fig = F.tvar(s.figura, s.vel, s.vlastni), fO = s.zrcadlo ? fig.map(r => r.map(b => [-b[0], b[1]]).reverse()) : fig;
        // vahadlo a figurka v jednom kuse: počátek v pevném čepu (vlevo), druhý čep tyčky jezdí v podélné drážce
        const rc = 1.6, dr = q.b / Math.cos(q.uhel), hv = 6; const y0 = krk(fO, 12, s.vel);
        const nos = [zaobl(-10, -hv, q.b + 20 + (dr - q.b), 2 * hv, hv - 0.1)], zv = hv - 1, sije = [obd(q.b / 2 - 7, 0, 14, zv + y0 + 2)];
        const V = Q.rozdil(Q.sjednot(nos, sije, [kladne(Q.mapuj([fO[0]], (x, y) => [x + q.b / 2, y + zv])[0])]), [kruh(0, 0, rc + 0.1), zaobl(q.b - rc - 0.25, -rc - 0.1, dr - q.b + 2 * rc + 0.5, 2 * rc + 0.2, rc + 0.05), ...Q.mapuj(fO.slice(1), (x, y) => [x + q.b / 2, y + zv]).map(kladne)]);
        const ks = Q.kusy(V)[0]; q.O = [ks.obrys, ...ks.diry]; q.rc = rc; q.bx = bx;
        let L = d / 2, R = d / 2; for (const a of [-q.uhel, 0, q.uhel]) for (const b of q.O[0]) { const x = -q.b + b[0] * Math.cos(a) - b[1] * Math.sin(a); L = Math.max(L, -x); R = Math.max(R, x); }
        q.nahL = L; q.nahP = R; q.mechL = Math.max(q.mechL, q.b + d / 2 + 2); q.hloubNahore = d / 2; continue;
      }
      if (q.pohyb === 'kridla') {
        // dvě křídla na pevných sloupcích, vnitřní konce drží společný čep v tyčce: tyčka nahoru = křídla dolů, tělo se veze na tyčce
        const h0 = (q.hmin + q.hmax) / 2, m = (q.hmax - q.hmin) / 2, rc = 1.6, hv = 6, nad = 8; q.h0 = h0; q.b = Math.max(d + 8, m / Math.tan(st(s.vykyv))); q.uhel = Math.atan2(m, q.b); q.rc = rc; q.mezK = 0.3; q.naklon = θ => Math.atan2(q.vyska(θ) - h0, q.b);
        const dr = q.b / Math.cos(q.uhel), kr = Q.kusy(Q.rozdil(Q.sjednot([zaobl(-dr - 7, -hv, dr + 7 + 14, 2 * hv, hv - 0.1)], F.kridlo(s.kridloTvar, s.kridlo).map(kladne)), [kruh(0, 0, rc + 0.1), zaobl(-dr - rc - 0.25, -rc - 0.1, dr - q.b + 2 * rc + 0.5, 2 * rc + 0.2, rc + 0.05)]))[0];
        q.K = [kr.obrys, ...kr.diry]; q.K2 = q.K.map(r => r.map(b => [-b[0], b[1]]).reverse());
        let dole = 0, ven = 0; for (const a of [-q.uhel, 0, q.uhel]) for (const b of q.K[0]) { dole = Math.min(dole, -b[0] * Math.sin(a) + b[1] * Math.cos(a)); ven = Math.max(ven, b[0] * Math.cos(a) + b[1] * Math.sin(a)); }
        q.zc = zN + Math.max(12 + m, 3 - dole); q.sloupek = q.zc + nad - zV; q.mechL = q.mechP = Math.max(q.mechL, q.b + d / 2 + 2);
        const j = sJazykem(p, s, dz, ZAREZ); q.O = j.O; const o = Q.obal(q.O);
        // tělo co nejníž u křídel: čep projde i jeho jazýčkem; široké tělo ale musí zůstat nad sloupky
        const volno = X0 => j.O[0].every(b => b[1] < 0 || b[1] - m + X0 > nad + 1.5 || Math.abs(b[0]) < q.b - d / 2 - 1); q.nadCep = Math.max(m + nad + 2, ZAREZ + 7); for (let X0 = hv + 3; X0 <= ZAREZ - 4; X0 += 0.5) if (volno(X0)) { q.nadCep = X0; q.O = Q.rozdil(j.O, [kruh(0, -X0, rc + 0.1)]); break; }
        q.nahL = Math.max(q.b + ven, -o[0]); q.nahP = Math.max(q.b + ven, o[2]); q.hloubNahore = d / 2 + q.mezK + tf + 2;
        continue;
      }
      const talir = s.talir > 0 && (q.pohyb === 'otaceni' || q.pohyb === 'oboji');
      if (talir) {
        const R = Math.max(s.talir / 2, d / 2 + 14); q.R = R; q.rf = R - 7; const o = Q.obal(F.tvar(s.figura, s.vel, s.vlastni)), hw = Math.max(-o[0], o[2]);
        q.nahL = q.nahP = q.hloubNahore = Math.max(R, Math.hypot(q.rf + tf / 2, hw)); const jz = Math.min(12, hw * 1.2);
        const j = sJazykem(p, s, jz, tf); q.O = j.O; q.jz = jz;
        const roztec = 2 * q.rf * Math.sin(PI / Math.max(2, s.kusu)); const rozpad = s.kusu > 1 && (q.rf - tf / 2 - le) * Math.tan(PI / s.kusu) < jz / 2 + 1.5; if (rozpad) hl('chyba', `${q.nazev}: zářezy pro ${s.kusu} figurek by talíř Ø ${cz(2 * R)} mm rozřízly.`, c0(q, 'talir'), { text: 'Méně figurek', pole: q.c + '.kusu', hodnota: Math.max(1, s.kusu - 1) }); else if (s.kusu > 1 && roztec < 2 * hw * Math.cos(PI / s.kusu) + 2) hl('chyba', `${q.nazev}: ${s.kusu} figurek se na talíř Ø ${cz(2 * R)} mm nevejde vedle sebe, překrývají se.`, c0(q, 'talir'), { text: 'Méně figurek', pole: q.c + '.kusu', hodnota: Math.max(1, s.kusu - 1) });
      } else {
        const j = sJazykem(p, s, dz, ZAREZ); q.O = j.O; const o = Q.obal(q.O), hw = Math.max(-o[0], o[2]);
        if (q.pohyb === 'zdvih') { q.nahL = Math.max(d / 2, -o[0]); q.nahP = Math.max(d / 2, o[2]); q.hloubNahore = d / 2; } else q.nahL = q.nahP = q.hloubNahore = Math.max(d / 2, hw);
      }
    }
    function c0(q, k) { return q.c + '.' + k; }

    /* ---------- 5. rozestupy a rozměry krabičky ---------- */
    for (const q of S) if (q.kol) { const R = d / 2 + 6; q.nahL = Math.max(q.nahL || 0, R); q.nahP = Math.max(q.nahP || 0, R); }   // závěsný kroužek nad víkem nesmí pod talíř souseda
    const lim = rh + 5, kr = tv + 1.5;   // pojistné kroužky u bočnic
    let x = kr + S[0].mechL + 3; S[0].x = x;
    for (let i = 1; i < n; i++) { const a = S[i - 1], b = S[i], nut = Math.max(a.mechP + b.mechL + 4, a.nahP + b.nahL + 3); b.x = a.x + Math.max(nut, p.rozestup); if (p.rozestup > 0 && p.rozestup < nut - 0.01) b.nuceny = nut; }
    const W = S[n - 1].x + S[n - 1].mechP + 3 + kr;
    if (S.some(q => q.nuceny)) hl('info', `Rozestup ${cz(p.rozestup)} mm nestačí, aby se figurky ani vačky nedotkly. Kde bylo potřeba, je větší.`, 'rozestup');
    const kul = p.kulisa !== 'zadna';
    const hl1 = Math.max(...S.map(q => q.hloub)) + 6, hl2 = kul ? Math.max(...S.map(q => q.hloubNahore)) + tf + 5 : 0, Dmin = 2 * Math.max(hl1, hl2, 26), D = Math.max(Dmin, p.hloubka);
    if (p.hloubka > 0 && p.hloubka < Dmin - 0.01) hl('info', `Hloubka ${cz(p.hloubka)} mm nestačí vačkám${kul && hl2 > hl1 ? ' a kulise' : ''}, krabička je hluboká ${cz(Dmin)} mm.`, 'hloubka');
    const presah = 8, Wv = W + 2 * tk + 2 * presah, cepW = Math.max(16, D * 0.4), xM = W / 2;

    /* ---------- 6. díly krabičky (z = 0 vršek dna, bočnice od z = 0 do zV) ---------- */
    const barvaR = p.barvaRam, sterb = (cx, cy, w, h) => obd(cx - (w + le) / 2, cy - (h + le) / 2, w + le, h + le), zaklad = zaobl(-tk - presah, -D / 2 - (presah - 2), Wv, D + 2 * (presah - 2), 6);
    pr({ id: 'dno', nazev: 'Dno', mat: 'ram', t: tk, barva: barvaR, O: [zaklad, sterb(-tk / 2, 0, tk, cepW), sterb(W + tk / 2, 0, tk, cepW)], osy: [[0, 0, -tk], X, Y, Z] });
    const diryV = [sterb(-tk / 2, 0, tk, cepW), sterb(W + tk / 2, 0, tk, cepW)];
    for (const q of S) {
      if (q.pohyb === 'houpani') { diryV.push(obd(q.x - tv / 2 - vu / 2, -q.sterbina, tv + vu, 2 * q.sterbina)); continue; }
      const kul0 = q.pohyb === 'otaceni' || q.pohyb === 'oboji'; q.tycTvar = kul0 ? 'kruh' : 'ctverec'; const r = (d + vu) / 2; q.dira = (cx, cy) => (kul0 ? kruh(cx, cy, r) : obd(cx - r, cy - r, 2 * r, 2 * r)); diryV.push(q.dira(q.x, 0));
      if (q.pohyb === 'kolebka' || q.pohyb === 'kridla') diryV.push(kruh(q.x - q.b, 0, (d + le) / 2)); if (q.pohyb === 'kridla') diryV.push(kruh(q.x + q.b, 0, (d + le) / 2));
    }
    const yK = -(D / 2 - 2 - tf / 2), cepK = Math.min(30, W * 0.2), kulX = kul ? [xM - W * 0.3, xM + W * 0.3] : [];
    for (const kx of kulX) diryV.push(sterb(kx, yK, cepK, tf));
    pr({ id: 'viko', nazev: 'Víko', mat: 'ram', t: tk, barva: barvaR, O: [zaklad, ...diryV], osy: [[0, 0, zV], X, Y, Z] });
    const rLoz = p.hridelTvar === 'ctverec' ? rh + vu / 2 : (p.hridel + vu) / 2;
    const bocni = Q.sjednot([obd(-D / 2, 0, D, zV)], [obd(-cepW / 2, -tk, cepW, tk + 1)], [obd(-cepW / 2, zV - 1, cepW, tk + 1)]);
    const bO = [bocni[0], kruh(0, zS, rLoz)];
    pr({ id: 'bocL', nazev: 'Bočnice', mat: 'ram', t: tk, barva: barvaR, O: bO, kusu: 2, osy: [[-tk, 0, 0], Y, Z, X] });
    pr({ id: 'bocP', nazev: 'Bočnice', mat: 'ram', t: tk, barva: barvaR, O: bO, stejny: 'bocL', osy: [[W, 0, 0], Y, Z, X] });
    if (kul) { const T = kulisaTvar(p.kulisa, Wv - 4, p.kulisaVyska); pr({ id: 'kulisa', nazev: 'Kulisa', mat: 'figura', t: tf, barva: p.kulisaBarva, O: Q.sjednot([T], ...kulX.map(kx => [obd(kx - xM - cepK / 2, -tk, cepK, tk + 1)])), osy: [[xM, yK + tf / 2, zN], X, Z, mY] }); }

    /* ---------- 7. hřídel, klika ---------- */
    const toc = (ox, extra = 0) => θ => { const a = θ + extra, c = Math.cos(a), s = Math.sin(a); return [[ox, 0, zS], [0, c, -s], [0, s, c], X]; };   // rovina vačky (y, z) natočená po směru hodin od kliky
    const rameno = Math.max(18, Math.min(38, zS + tk - 9)), xKl = W + tk + presah + 2, xHr = [-tk - 1.5, xKl + tv], Lh = xHr[1] - xHr[0];
    const hrO = p.hridelTvar === 'ctverec' ? [obd(-p.hridel / 2, -p.hridel / 2, p.hridel, p.hridel)] : [kruh(0, 0, p.hridel / 2)];
    pr({ id: 'hridel', nazev: 'Hřídel', mat: 'tyc', t: Lh, barva: '#b98d57', O: hrO, pohyb: toc(xHr[0]) });
    tyce.push({ nazev: 'Hřídel', prurez: p.hridelTvar, d: p.hridel, L: Lh, kusu: 1, pozn: p.hridelTvar === 'ctverec' ? 'konce v bočnicích lehce srazte brusným papírem' : 'vačky nalepte podle rysek' });
    const krO = Q.rozdil([kruh(0, 0, lim)], otvorHridele(p, le));
    pr({ id: 'krouzekL', nazev: 'Pojistný kroužek', mat: 'vacka', t: tv, barva: '#c9a26b', O: krO, kusu: 2, pohyb: toc(0.75) });
    pr({ id: 'krouzekP', nazev: 'Pojistný kroužek', mat: 'vacka', t: tv, barva: '#c9a26b', O: krO, stejny: 'krouzekL', pohyb: toc(W - 0.75 - tv) });
    const rk = d / 2 + 4, kO = Q.rozdil(Q.sjednot([kruh(0, 0, lim)], [kruh(0, rameno, rk)], [obd(-rk * 0.8, 0, rk * 1.6, rameno)]), [...otvorHridele(p, le), kruh(0, rameno, (d + le) / 2)]);
    pr({ id: 'klika', nazev: 'Klika', mat: 'vacka', t: tv, barva: '#c9a26b', O: kO, pohyb: toc(xKl) });
    pr({ id: 'rukojet', nazev: 'Rukojeť', mat: 'tyc', t: tv + 28, barva: '#a5552f', O: [kruh(0, rameno, d / 2)], pohyb: toc(xKl) });
    tyce.push({ nazev: 'Rukojeť kliky', prurez: 'kruh', d, L: tv + 28, kusu: 1, pozn: 'vlepit do kliky' });

    /* ---------- 8. stanice ---------- */
    const barvaV = ['#c9a26b', '#bf9560', '#d2ad78', '#b88c55'];
    for (const q of S) {
      const { s, i } = q, cisl = i + 1, bv = barvaV[i];
      if (q.pohyb === 'houpani') {
        const f = st(s.faze), ex = O => Q.mapuj(O, (y, z) => [y - q.e * Math.sin(f), z + q.e * Math.cos(f)]);   // při θ + fáze = 0 je střed nahoře
        const θs = θ => θ - f, dilO = Q.rozdil(ex([kruh(0, 0, q.Re)]), otvorHridele(p, le));
        pr({ id: 'exc' + cisl, nazev: `Výstředník ${cisl}`, mat: 'vacka', t: tv, barva: bv, O: dilO, sk: cisl, ryska: s.faze, pohyb: toc(q.x - tv / 2) });
        const cO = Q.rozdil(ex([kruh(0, 0, q.Re + 5)]), otvorHridele(p, le));
        pr({ id: 'cel' + cisl + 'a', nazev: `Čelo výstředníku ${cisl}`, mat: 'figura', t: tf, barva: '#dcc094', O: cO, kusu: 2, sk: cisl, pohyb: toc(q.x - tv / 2 - tf - 0.25) });
        pr({ id: 'cel' + cisl + 'b', nazev: `Čelo výstředníku ${cisl}`, mat: 'figura', t: tf, barva: '#dcc094', O: cO, stejny: 'cel' + cisl + 'a', sk: cisl, pohyb: toc(q.x + tv / 2 + 0.25) });
        q.tahlo = θ => { const { cy, cz: c1, β } = q.stav(θs(θ)), c = Math.cos(β), si = Math.sin(β); return [[q.x - tv / 2, cy, zS + c1], [0, c, -si], [0, si, c], X]; };
        pr({ id: 'tahlo' + cisl, nazev: `Táhlo ${cisl}`, mat: 'vacka', t: tv, barva: '#c79a63', O: q.O, sk: cisl, pata: q.L, sirka: q.w, pohyb: q.tahlo });
        pr({ id: 'fig' + cisl, nazev: `Figurka ${cisl}`, mat: 'figura', t: tf, barva: s.barva, O: q.F, sk: cisl, pohyb: θ => { const [o, a, b] = q.tahlo(θ); return [[q.x + tv / 2, o[1] + b[1] * q.L, o[2] + b[2] * q.L], a, b, X]; } });
        q.graf = θ => q.stav(θs(θ)).β * 180 / PI; q.grafJedn = '°'; continue;
      }
      const naKolo = (r, n, k, f, smer) => Array.from({ length: k }, (_, i) => { const a = -TAU * i / n - f; return smer ? [-r * Math.cos(a), -r * Math.sin(a)] : [r * Math.sin(a), r * Math.cos(a)]; }); let kB = [];
      if (q.kol) {
        const k = q.kol, r = q.rk, A = naKolo(k.RA, k.nA, k.kA, st(s.faze)); kB = naKolo(k.RB, k.nB, k.nB, 0, true);
        pr({ id: 'kolo' + cisl, nazev: `Kolíkové kolo ${cisl}`, mat: 'vacka', t: tv, barva: bv, O: Q.rozdil([kruh(0, 0, q.Rk)], [...otvorHridele(p, le), ...A.map(b => kruh(b[0], b[1], r + le / 2))]), sk: cisl, ryska: s.faze, diry: true, pohyb: toc(q.x - q.a - tv / 2) });
        A.forEach((b, i) => pr({ id: `kolA${cisl}_${i}`, soucast: true, mat: 'tyc', t: k.La, barva: '#a9743c', O: [kruh(b[0], b[1], r)], sk: cisl, pohyb: toc(q.x - q.a - tv / 2) }));
        tyce.push({ nazev: `Kolíky do svislého kola ${cisl}`, prurez: 'kruh', d: p.kolik, L: k.La, kusu: k.kA, pozn: 'vlepit do kola na hřídeli, vyčnívají ke klice' }, { nazev: `Kolíky do vodorovného kola ${cisl}`, prurez: 'kruh', d: p.kolik, L: k.Lb, kusu: k.nB, pozn: 'vlepit do kola na tyčce, vyčnívají dolů' });
      } else if (q.pohyb === 'otaceni') pr({ id: 'kolo' + cisl, nazev: `Třecí kolo ${cisl}`, mat: 'vacka', t: tv, barva: bv, O: Q.rozdil([kruh(0, 0, q.Rk)], otvorHridele(p, le)), sk: cisl, pohyb: toc(q.x - q.a - tv / 2) });
      else pr({ id: 'vacka' + cisl, nazev: `Vačka ${cisl}`, mat: 'vacka', t: tv, barva: bv, O: Q.rozdil([kladne(q.v.O)], otvorHridele(p, le)), sk: cisl, ryska: s.faze, pohyb: toc(q.x - q.a - tv / 2) });
      const ot = q.natoc ? θ => q.natoc(θ) : () => 0, z = θ => zS + q.vyska(θ);
      // vodorovná rovina dílu na tyčce ve výšce v nad spodkem talířku; talířek se shora točí po směru hodin (dotyk vlevo od osy, vršek kola jde od diváka)
      const naTyci = v => θ => { const a = ot(θ), c = Math.cos(a), si = Math.sin(a); return [[q.x, 0, z(θ) + v], [c, si, 0], [-si, c, 0], Z]; };
      const dO = q.tycTvar === 'kruh' ? [kruh(0, 0, (d + le) / 2)] : [obd(-(d + le) / 2, -(d + le) / 2, d + le, d + le)];
      const padO = Q.rozdil(q.rp ? [kruh(0, 0, q.rp)] : [zaobl(-Math.max(tv / 2 + 4, d / 2 + 4), -q.wy, 2 * Math.max(tv / 2 + 4, d / 2 + 4), 2 * q.wy, Math.min(2, q.wy / 3))], [...dO, ...kB.map(b => kruh(b[0], b[1], q.rk + le / 2))]);
      pr({ id: 'talirek' + cisl, nazev: q.kol ? `Vodorovné kolo ${cisl}` : `Talířek ${cisl}`, mat: 'vacka', t: tv, barva: '#e0c391', O: padO, sk: cisl, diry: !!q.kol, pohyb: naTyci(0) });
      if (q.kol) {
        kB.forEach((b, i) => pr({ id: `kolB${cisl}_${i}`, soucast: true, mat: 'tyc', t: q.kol.Lb, barva: '#a9743c', O: [kruh(b[0], b[1], q.rk)], sk: cisl, pohyb: naTyci(tv - q.kol.Lb) }));
        pr({ id: 'krouzH' + cisl, nazev: `Závěsný kroužek ${cisl}`, mat: 'vacka', t: tv, barva: '#c9a26b', O: Q.rozdil([kruh(0, 0, d / 2 + 6)], dO), sk: cisl, pohyb: naTyci(zN - zS - q.hmin) });
      }
      for (let k = 0; k < nVod; k++) { const hr = Math.max(d + 12, 20) / 2; pr({ id: 'vodit' + cisl + '_' + k, nazev: `Vodítko ${cisl}`, mat: 'ram', t: tk, barva: '#cfac79', O: Q.rozdil([zaobl(-hr, -hr, 2 * hr, 2 * hr, 3)], [q.dira(0, 0)]), kusu: k ? 1 : nVod, stejny: k ? 'vodit' + cisl + '_0' : undefined, sk: cisl, osy: [[q.x, 0, zV - (k + 1) * tk], X, Y, Z] }); }
      const prO = q.tycTvar === 'kruh' ? [kruh(0, 0, d / 2)] : [obd(-d / 2, -d / 2, d, d)], celist = yy => Q.prunik(prO.map(kladne), [obd(-d, yy > 0 ? tf / 2 + le / 2 : -d, 2 * d, d - tf / 2 - le / 2)]);
      if (q.pohyb === 'kolebka') {
        const nad = 8, zar = nad + 6 + 4 + Math.ceil(d / 2 * Math.tan(q.uhel)), Lt = q.zc + nad - (zS + q.h0), Lp = q.zc + nad - zV; // celá délka, z toho nahoře zářez
        pr({ id: 'tyc' + cisl, nazev: `Tyčka ${cisl}`, mat: 'tyc', t: Lt - zar, barva: '#c79a63', O: prO, sk: cisl, pohyb: naTyci(0) });
        pr({ id: 'sloup' + cisl, nazev: `Sloupek ${cisl}`, mat: 'tyc', t: Lp - zar, barva: '#c79a63', O: [kruh(0, 0, d / 2)], sk: cisl, osy: [[q.x - q.b, 0, zV], X, Y, Z] });
        const kc = [kruh(0, 0, d / 2)], cel2 = yy => Q.prunik(kc, [obd(-d, yy > 0 ? tf / 2 + le / 2 : -d, 2 * d, d - tf / 2 - le / 2)]);
        for (const y of [-1, 1]) { pr({ id: 'tycc' + cisl + y, soucast: true, mat: 'tyc', t: zar, barva: '#c79a63', O: celist(y), sk: cisl, pohyb: naTyci(Lt - zar) }); pr({ id: 'sloupc' + cisl + y, soucast: true, mat: 'tyc', t: zar, barva: '#c79a63', O: cel2(y), sk: cisl, osy: [[q.x - q.b, 0, zV + Lp - zar], X, Y, Z] }); }
        pr({ id: 'vahadlo' + cisl, nazev: `Vahadlo s figurkou ${cisl}`, mat: 'figura', t: tf, barva: s.barva, O: q.O, sk: cisl, pohyb: θ => { const a = q.naklon(θ), c = Math.cos(a), si = Math.sin(a); return [[q.x - q.b, tf / 2, q.zc], [c, 0, si], [-si, 0, c], mY]; } });
        pr({ id: 'cepP' + cisl, nazev: 'Čep Ø 3', mat: 'drat', t: d, barva: '#8b8f96', O: [kruh(0, 0, 1.5)], sk: cisl, osy: [[q.x - q.b, d / 2, q.zc], X, Z, mY] });
        pr({ id: 'cepT' + cisl, nazev: 'Čep Ø 3', mat: 'drat', t: d, barva: '#8b8f96', O: [kruh(0, 0, 1.5)], sk: cisl, pohyb: θ => [[q.x, d / 2, z(θ) + Lt - nad], X, Z, mY] });
        tyce.push({ nazev: `Tyčka ${cisl}`, prurez: q.tycTvar, d, L: Lt, kusu: 1, zarez: zar, cep: nad, pozn: `zářez ${cz(tf + le, 1)} × ${cz(zar)} mm a dírka Ø 3 mm ${nad} mm od horního konce` }, { nazev: `Sloupek ${cisl}`, prurez: 'kruh', d, L: Lp, kusu: 1, zarez: zar, cep: nad, pozn: 'zářez a dírka stejné jako u tyčky, vlepit do víka' }, { nazev: `Čepy ${cisl}`, prurez: 'kruh', d: 3, L: d, kusu: 2, pozn: 'hřebík nebo drát Ø 3 mm' });
        q.graf = θ => q.naklon(θ) * 180 / PI; q.grafJedn = '°'; continue;
      }
      const talir = q.R > 0, vyc = (q.kol ? tv + 3 : 5) + (talir ? 0 : ZAREZ), horniMin = q.pohyb === 'kridla' ? q.zc - (q.hmax - q.hmin) / 2 + q.nadCep : zN + vyc, Lt = horniMin + (talir ? tf : 0) - (zS + q.hmin); // horní konec při nejnižší poloze
      const zar = talir ? 0 : ZAREZ;
      pr({ id: 'tyc' + cisl, nazev: `Tyčka ${cisl}`, mat: 'tyc', t: Lt - zar, barva: '#c79a63', O: prO, sk: cisl, pohyb: naTyci(0) });
      if (talir) {
        const m = s.kusu, dT = Array.from({ length: m }, (_, k) => kladne(otoc([sterb(0, -q.rf, q.jz, tf)], TAU * k / m)[0]));
        pr({ id: 'talir' + cisl, nazev: `Talíř ${cisl}`, mat: 'figura', t: tf, barva: '#e6cf9f', O: Q.rozdil([kruh(0, 0, q.R)], [...dT, ...dO]), sk: cisl, pohyb: naTyci(Lt - tf) });
        for (let k = 0; k < m; k++) pr({ id: 'fig' + cisl + '_' + k, nazev: `Figurka ${cisl}`, mat: 'figura', t: tf, barva: s.barva, O: q.O, kusu: k ? 1 : m, stejny: k ? 'fig' + cisl + '_0' : undefined, sk: cisl, pohyb: θ => { const a = ot(θ) + TAU * k / m, c = Math.cos(a), si = Math.sin(a), r = -(q.rf - tf / 2); return [[q.x - r * si, r * c, z(θ) + Lt], [c, si, 0], Z, [si, -c, 0]]; } });
      } else {
        for (const y of [-1, 1]) pr({ id: 'tycc' + cisl + y, soucast: true, mat: 'tyc', t: zar, barva: '#c79a63', O: celist(y), sk: cisl, pohyb: naTyci(Lt - zar) });
        pr({ id: 'fig' + cisl, nazev: `Figurka ${cisl}`, mat: 'figura', t: tf, barva: s.barva, O: q.O, sk: cisl, pohyb: θ => { const a = ot(θ), c = Math.cos(a), si = Math.sin(a); return [[q.x - si * tf / 2, c * tf / 2, z(θ) + Lt], [c, si, 0], Z, [si, -c, 0]]; } });
      }
      if (q.pohyb === 'kridla') {
        const y0 = d / 2 + q.mezK + tf, Lc = 2 * y0 + 2, Ls = d + q.mezK + tf + 1; q.cepOdHora = q.nadCep;
        for (const [zn, id] of [[1, 'P'], [-1, 'L']]) {
          const cx = q.x + zn * q.b;
          pr({ id: 'sloup' + cisl + id, nazev: `Sloupek ${cisl}`, mat: 'tyc', t: q.sloupek, barva: '#c79a63', O: [kruh(0, 0, d / 2)], sk: cisl, osy: [[cx, 0, zV], X, Y, Z] });
          pr({ id: 'kridlo' + cisl + id, nazev: `Křídlo ${cisl} ${zn > 0 ? 'pravé' : 'levé'}`, mat: 'figura', t: tf, barva: s.barva, O: zn > 0 ? q.K : q.K2, sk: cisl, pohyb: θ => { const a = -zn * q.naklon(θ), c = Math.cos(a), si = Math.sin(a); return [[cx, zn > 0 ? y0 : -d / 2 - q.mezK, q.zc], [c, 0, si], [-si, 0, c], mY]; } });
          pr({ id: 'cepP' + cisl + id, nazev: 'Čep Ø 3', mat: 'drat', t: Ls, barva: '#8b8f96', O: [kruh(0, 0, 1.5)], sk: cisl, osy: [[cx, zn > 0 ? Ls - d / 2 : d / 2, q.zc], X, Z, mY] });
        }
        pr({ id: 'cepT' + cisl, nazev: 'Čep Ø 3', mat: 'drat', t: Lc, barva: '#8b8f96', O: [kruh(0, 0, 1.5)], sk: cisl, pohyb: θ => [[q.x, Lc / 2, z(θ) + Lt - q.nadCep], X, Z, mY] });
        tyce.push({ nazev: `Sloupky ${cisl}`, prurez: 'kruh', d, L: q.sloupek, kusu: 2, cep: 8, pozn: 'dírka Ø 3 mm 8 mm od horního konce, vlepit do víka' }, { nazev: `Čep křídel v tyčce ${cisl}`, prurez: 'kruh', d: 3, L: Lc, kusu: 1, pozn: 'hřebík nebo drát Ø 3 mm' }, { nazev: `Čepy křídel ve sloupcích ${cisl}`, prurez: 'kruh', d: 3, L: Ls, kusu: 2, pozn: 'hřebík nebo drát Ø 3 mm' });
      }
      tyce.push({ nazev: `Tyčka ${cisl}`, prurez: q.tycTvar, d, L: Lt, kusu: 1, zarez: zar, cep: q.cepOdHora, pozn: q.pohyb === 'kridla' ? `nahoře zářez ${cz(tf + le, 1)} × ${ZAREZ} mm pro tělo, dírka Ø 3 mm ${cz(q.nadCep, 1)} mm od horního konce${q.nadCep < ZAREZ ? ' skrz tyčku i jazýček těla' : ''}` : zar ? `nahoře zářez ${cz(tf + le, 1)} × ${ZAREZ} mm pro figurku` : 'nahoře nasadit talíř' });
      if (q.pohyb === 'otaceni') { q.graf = θ => (((-q.natoc(θ) * 180 / PI) % 360) + 360) % 360; q.grafJedn = '°'; } else { q.graf = θ => q.vyska(θ) - q.hmin; q.grafJedn = 'mm'; }
    }
    for (const x1 of dily) if (!x1.pohyb) { const o = x1.osy; x1.pohyb = () => o; x1.stoji = true; }

    /* ---------- 9. kontroly ---------- */
    for (const q of S) {
      if (q.s.figura === 'vlastni') { const O = F.tvar('vlastni', q.s.vel, q.s.vlastni).map((r, i) => (i ? kladne(r).slice().reverse() : kladne(r))), uz = Q.odsad(O, -0.75), pryc = Q.kusy(Q.rozdil(O, Q.odsad(uz, 1)))[0]; if (Q.kusy(uz).length > 1 || (pryc && pryc.plocha > 8)) hl('varovani', `${q.nazev}: silueta má místa užší než 1,5 mm, snadno se ulomí.`, q.c + '.vel', { text: 'Zvětšit figurku', pole: q.c + '.vel', hodnota: Math.min(160, Math.round(q.s.vel * 1.4)) }); }
      if (q.pohyb === 'houpani' && q.lepPlocha < 60) hl('varovani', `${q.nazev}: silueta se táhla skoro nedotýká, není ji za co přilepit. Zvolte jinou nebo větší.`, q.c + '.figura');
    }
    if (svisle.some(q => q.pohyb !== 'otaceni' || !(q.R > 0)) && (d - tf) / 2 < 2.4) hl('chyba', `V tyčce ${cz(d)} mm zbude vedle zářezu na figurku jen ${cz(Math.max(0, d - tf - le) / 2, 1)} mm dřeva – ulomí se.`, ['tyc', 'tf'], { text: `Tyčka ${Math.ceil(tf + 5)} mm`, pole: 'tyc', hodnota: Math.ceil(tf + 5) });
    if (p.hridel < 6 && Lh > 160) hl('varovani', `Hřídel ${cz(p.hridel)} mm je na délku ${cz(Lh)} mm tenká a bude se kroutit.`, 'hridel', { text: 'Hřídel 8 mm', pole: 'hridel', hodnota: 8 });
    if (Lh > 330) hl('varovani', `Hřídel má ${cz(Lh)} mm. Uprostřed ji podepřete další příčkou, nebo uberte figurky.`, 'pocet');
    for (const q of S) if ((q.pohyb === 'otaceni' && !q.kol) || q.pohyb === 'oboji') { hl('info', `${q.nazev}: otáčí se jen třením, převod je proto přibližný. Na hranu ${q.pohyb === 'otaceni' ? 'kola' : 'vačky'} nalepte proužek jemného brusného papíru nebo gumy.`, q.c + '.pohyb'); break; }
    for (const q of S) if ((q.pohyb === 'kolebka' || q.pohyb === 'kridla') && Math.abs(q.uhel - st(q.s.vykyv)) > st(1)) hl('info', `${q.nazev}: při zdvihu ${cz(q.s.zdvih)} mm vyjde náklon ${cz(q.uhel * 180 / PI, 1)}° na každou stranu. Větší náklon dá větší zdvih.`, q.c + '.vykyv');
    if (vu < 0.2) hl('varovani', 'Vůle pod 0,2 mm: tyčky se po nalakování nebo ve vlhku zadřou.', 'vule', { text: 'Vůle 0,4 mm', pole: 'vule', hodnota: 0.4 });
    if (zS + tk < rameno + rk) hl('info', 'Klika sahá pod spodek krabičky – hračku postavte na kraj stolu nebo ji podložte.', 'pocet');

    /* ---------- 10. hmotnost a odpor kliky (jen tíha, bez tření) ---------- */
    const obsahO = O => Math.abs(Q.obsah(O[0])) - O.slice(1).reduce((x, r) => x + Math.abs(Q.obsah(r)), 0), vaha = x => obsahO(x.O) * x.t * (x.mat === 'drat' ? 7.8e-3 : HUSTOTA); let celkem = 0; for (const x1 of dily) celkem += vaha(x1);
    for (const q of S) {
      if (!q.vaz) continue; const cisl = q.i + 1, mT = dily.filter(x1 => x1.sk === cisl && /^(tyc|talirek|fig|talir|cepT)/.test(x1.id)).reduce((x, y) => x + vaha(y), 0), D2 = q.v.d2, n = D2.length;
      // síla = jakou tíhou tyčka tlačí dolů při náklonu a, setr = hmotnost, kterou musí rozhýbat (páka přepočtená na tyčku)
      let sila = () => mT, setr = mT; q.zavazi = 0;
      if (q.pohyb === 'kolebka') { const T = teziste(q.O), m = T.S * tf * HUSTOTA; sila = (a, b = q.b) => mT + m * ((T.x + (b - q.b) / 2) * Math.cos(a) - T.y * Math.sin(a)) / b; setr = mT + T.I * tf * HUSTOTA / (q.b * q.b); }
      if (q.pohyb === 'kridla') {   // křídla jsou těžší vně než uvnitř, proto tyčku nadlehčují
        const T = teziste(q.K), m = T.S * tf * HUSTOTA, nadl = a => 2 * m * (T.x * Math.cos(a) + T.y * Math.sin(a)) / q.b, nej = Math.max(0, nadl(-q.uhel), nadl(0), nadl(q.uhel)); setr = mT + 2 * T.I * tf * HUSTOTA / (q.b * q.b);
        let z = Math.max(0, nej * 1.3 - mT); const A = q.spad ? 0 : TAU * TAU * Math.max(0, ...D2.map(x => -x)) / G; if (A < 0.8) z = Math.max(z, Math.min(80, (setr * A - mT + nej) / (1 - A)));   // ať jde točit aspoň jednou za sekundu
        q.zavazi = Math.ceil(z - 0.05); setr += q.zavazi; sila = a => mT + q.zavazi - nadl(a);
        if (q.zavazi) hl('info', `${q.nazev}: křídla tyčku nadlehčují, zezadu na tělo figurky přilepte závaží aspoň ${q.zavazi} g. Matice M10 váží asi 11 g.`, q.c + '.kridlo');
      }
      celkem += q.zavazi; q.silaMin = q.uhel ? Math.min(sila(-q.uhel), sila(0), sila(q.uhel)) : mT; q.hmotnost = Math.max(0, q.silaMin); q.tyckaHm = mT;
      if (q.pohyb === 'kolebka' && q.silaMin < 0.3 * mT) {
        const m = (q.hmax - q.hmin) / 2; let v = 0; for (let k = Math.ceil(q.uhel * 180 / PI) - 1; k >= 3 && !v; k--) { const b = Math.max(d + 8, m / Math.tan(st(k))); if (sila(Math.atan2(m, b), b) > 0.4 * mT) v = k; }
        hl('varovani', `${q.nazev}: vysoká figurka se při náklonu ${cz(q.uhel * 180 / PI)}° převáží a tyčka nemusí spadnout zpátky dolů.`, q.c + '.vykyv', v ? { text: `Náklon ${v}°`, pole: q.c + '.vykyv', hodnota: v } : { text: 'Zmenšit figurku', pole: q.c + '.vel', hodnota: Math.max(15, Math.round(q.s.vel * 0.7)) });
      }
      // nejvyšší otáčky, při nichž tyčka ještě padá za vačkou
      if (!q.spad) { let w2 = Infinity; for (let i = 0; i < n; i++) if (D2[i] < -1e-6) w2 = Math.min(w2, Math.max(0, sila(q.uhel ? Math.atan2(q.vyska(TAU * i / n + st(q.s.faze)) - q.h0, q.b) : 0)) * G / (setr * -D2[i])); q.ot = Math.sqrt(w2) / TAU * 60; }
    }
    const ot = Math.min(Infinity, ...S.filter(q => q.ot).map(q => q.ot));
    if (ot < 60) { const q = S.find(k => k.ot === ot), naklon0 = Math.min(q.s.vykyv, (q.uhel || 0) * 180 / PI); hl('varovani', `${q.nazev}: nad ${cz(ot)} otáček za minutu nestihne tyčka padat za vačkou a začne poskakovat.`, q.c + '.zakon',
      // u páky (kolébání, křídla) brzdí setrvačnost: menší zdvih by rameno ještě zkrátil, pomůže menší náklon
      /^(kolebka|kridla)$/.test(q.pohyb) && naklon0 > 3 ? { text: `Náklon ${Math.max(3, Math.round(naklon0 * 0.66))}°`, pole: q.c + '.vykyv', hodnota: Math.max(3, Math.round(naklon0 * 0.66)) } : q.s.zdvih > 2 ? { text: 'Zmenšit zdvih o třetinu', pole: q.c + '.zdvih', hodnota: Math.max(2, Math.round(q.s.zdvih * 0.66)) } : { text: 'Zmenšit figurku', pole: q.c + '.vel', hodnota: Math.max(15, Math.round(q.s.vel * 0.7)) }); }
    let Mk = 0; for (let k = 0; k < 180; k++) { const a = TAU * k / 180, b = TAU * (k + 1) / 180; let M = 0; for (const q of S) if (q.hmotnost) { const dh = q.vyska(b) - q.vyska(a); if (Math.abs(dh) < q.s.zdvih * 0.2) M += q.hmotnost * dh / (TAU / 180); } Mk = Math.max(Mk, M); }
    let nejv = zN; for (const x1 of dily) if (/^(fig|tahlo|vahadlo|kulisa|kridlo)/.test(x1.id)) for (let k = 0; k < 36; k++) { const [o, a, b] = x1.pohyb(TAU * k / 36); for (const q of x1.O[0]) nejv = Math.max(nejv, o[2] + a[2] * q[0] + b[2] * q[1]); if (x1.stoji) break; }
    const vyska = nejv + tk;
    const ram = { W, D, zS, zV, zN, Wv, Dv: D + 2 * (presah - 2), Lved, nVod, Lpot, Lh, rameno, ot, vyska, presah, hmotnost: celkem, odpor: Mk / rameno };
    const hc = dily.find(x1 => x1.id === 'hridel').pohyb(0)[0][0], naHrideli = dily.filter(x1 => /^(krouzek|vacka|kolo\d|exc|cel\d|klika)/.test(x1.id)).map(x1 => ({ id: x1.id, vzor: x1.stejny || x1.id, nazev: x1.nazev, od: x1.pohyb(0)[0][0] - hc, t: x1.t })).sort((a, b) => a.od - b.od);   // levý kraj dílu od levého konce hřídele
    return { p, dily, stanice: S, ram, tyce, naHrideli, hlaseni: H, vysledky: [['Krabička', `${cz(Wv)} × ${cz(ram.Dv)} × ${cz(zN + tk)} mm`, 'šířka × hloubka × výška'], ['Celková výška', cz(vyska) + ' mm', 'i s figurkami nahoře'], ['Hřídel', cz(Lh) + ' mm', p.hridelTvar === 'ctverec' ? `hranolek ${cz(p.hridel)} × ${cz(p.hridel)}` : `kulatina Ø ${cz(p.hridel)}`], ['Vedení tyček', svisle.length ? cz(Lved) + ' mm' : '–', svisle.length ? `aby se nepříčily, stačí ${cz(Lpot)} mm` : 'žádná svislá tyčka'], ['Točit nejvýš', Number.isFinite(ot) ? cz(Math.min(ot, 300)) + ' ot/min' : 'libovolně', Number.isFinite(ot) ? 'pak tyčky nestíhají padat' : ''], ['Hmotnost', cz(celkem) + ' g', 'odhad pro překližku a smrk']] };
  }

  /** Kolik otáček kliky trvá, než se hračka vrátí do stejné polohy (pro smyčku videa); null = ani za 8 otáček. */
  function smycka(r) {
    for (let n = 1; n <= 8; n++) if (r.stanice.every(q => { if (!q.natoc) return true; const o = Math.abs(q.natoc(TAU * n) - q.natoc(0)) / TAU * (q.R ? q.s.kusu : 1); return Math.abs(o - Math.round(o)) < 0.012; })) return n;
    return null;
  }
  /** Kusovník: [{nazev, kusu, mat, rozmer, plocha}] deskových dílů + tyče. */
  function kusovnik(r) {
    return r.dily.filter(d => !d.stejny && !d.soucast && d.mat !== 'tyc' && d.mat !== 'drat').map(d => { const b = Q.obal(d.O), S = Math.abs(Q.obsah(d.O[0])) - d.O.slice(1).reduce((s, x) => s + Math.abs(Q.obsah(x)), 0); return { id: d.id, nazev: d.nazev, kusu: d.kusu, t: d.t, w: b[2] - b[0], h: b[3] - b[1], plocha: S }; });
  }
  const API = { teziste, VYCHOZI, MEZE, STAN, ZAKONY, POHYBY, POHONY, KULISY, HUSTOTA, smycka, kolikovyPrevod, ZAREZ, uprav, sestav, kusovnik, vacka, zdvihNaVacce, vlastni, zakon, cz };
  if (uzel) module.exports = API; else window.MECHHRA = API;
})();
