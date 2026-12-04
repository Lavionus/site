/* Štukové šablony – profil lišty (bez DOM, běží i v node).
   Souřadnice profilu v mm: x = vyložení (vzdálenost od podkladu – stěny, stropu, desky stolu), y = podél podkladu
   (u stěny nahoru, u rotační šablony poloměr od začátku profilu). Podklad je přímka x = 0, profil začíná v (0, 0).
   Prvky klasické architektury se řetězí od začátku: každý posune konec o (p, v) – p = změna vyložení, v = výška podél podkladu.
   Hmota lišty leží VLEVO od směru kreslení (mezi profilem a podkladem), vně = vpravo (pravá normála).
   podklad 'stena' – lišta na jedné rovině (stěna, strop, stůl): konec se vrátí k podkladu vodorovnou horní plochou,
   podklad 'kout'  – stěna + strop: poslední bod leží na stropě y = U, strop je podklad (koutová / korunní římsa).
   Tažitelnost: šablona se k profilu přikládá a sjímá kolmo od podkladu (u koutu úhlopříčně od rohu) – souřadnice podél
   podkladu musí po profilu neklesat; jinak je úsek podříznutý.
   Import: SVG (path/polyline/polygon/line/rect, oblouky A, Bézier) a DXF (LWPOLYLINE s bulge, POLYLINE, LINE, ARC, SPLINE). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const TAU = 2 * Math.PI;

  /** Druhy prvků. pole = která čísla prvek používá; vych = výchozí hodnoty nového prvku. */
  const TYPY = {
    vlys: { nazev: 'vlys / páska', zkr: 'vlys', pole: ['p', 'v'], vych: { p: 4, v: 10 }, popis: 'předsazení p a rovné čelo výšky v' },
    rovina: { nazev: 'rovný úsek', zkr: 'rovina', pole: ['p', 'v'], vych: { p: 0, v: 20 }, popis: 'přímka o p ven a v nahoru' },
    zkoseni: { nazev: 'zkosení / faseta', zkr: 'zkosení', pole: ['p', 'v'], vych: { p: 8, v: 8 }, popis: 'šikmá plocha, 45° při p = v' },
    oblounek: { nazev: 'oblounek (torus)', zkr: 'oblounek', pole: ['p', 'v', 'd'], vych: { p: 0, v: 16, d: 8 }, popis: 'vypuklý půlkruh, d = vypouklost' },
    astragal: { nazev: 'astragal (prutek s páskami)', zkr: 'astragal', pole: ['p', 'v', 'd'], vych: { p: 2, v: 12, d: 4 }, popis: 'malý oblounek mezi dvěma páskami' },
    ovolo: { nazev: 'čtvrtoblouk (ovolo)', zkr: 'ovolo', pole: ['p', 'v'], vych: { p: 12, v: 12 }, popis: 'vypuklá čtvrtina elipsy' },
    kavetto: { nazev: 'výžlabek (kavetto, fabion)', zkr: 'výžlabek', pole: ['p', 'v'], vych: { p: 15, v: 15 }, popis: 'dutá čtvrtina elipsy' },
    cyma_recta: { nazev: 'esovka cyma recta (ogee)', zkr: 'cyma recta', pole: ['p', 'v'], vych: { p: 16, v: 22 }, popis: 'dole vypuklá, nahoře dutá' },
    cyma_reversa: { nazev: 'esovka cyma reversa (talon)', zkr: 'cyma reversa', pole: ['p', 'v'], vych: { p: 12, v: 20 }, popis: 'dole dutá, nahoře vypuklá' },
    skocie: { nazev: 'skocie (scotia)', zkr: 'skocie', pole: ['p', 'v', 'd'], vych: { p: 0, v: 14, d: 6 }, popis: 'hluboký dutý žlábek, d = hloubka' },
    body: { nazev: 'body (kreslené / import)', zkr: 'body', pole: [], vych: { body: [[10, 10]] }, popis: 'lomená čára z myši nebo ze souboru' },
  };
  const KRIVKY = ['oblounek', 'astragal', 'ovolo', 'kavetto', 'cyma_recta', 'cyma_reversa', 'skocie'];
  const MEZE_PRVKU = { p: [-300, 300], v: [0, 400], d: [0, 150] };
  const MAX_PRVKU = 60, MAX_BODU = 1500;

  const r2 = x => Math.round(x * 100) / 100;
  const segmentu = delka => Math.max(4, Math.min(48, Math.ceil(delka / 0.8)));

  /** Čtvrtina elipsy z S do E (osy rovnoběžné s x, y). vypukla = vyboulení vpravo (ven z hmoty). */
  function ctvrtina(S, E, vypukla, out) {
    const p = E[0] - S[0], v = E[1] - S[1];
    // oblouk kolem rohu C1 = (S.x, E.y) se vyboulí vpravo právě když p·v > 0
    const c1 = (p * v > 0) === vypukla;
    const n = segmentu(Math.PI / 2 * Math.hypot(p, v) * 0.75);
    for (let i = 1; i <= n; i++) {
      const t = Math.PI / 2 * i / n;
      out.push(c1 ? [S[0] + p * Math.sin(t), E[1] - v * Math.cos(t)] : [E[0] - p * Math.cos(t), S[1] + v * Math.sin(t)]);
    }
  }
  /** Půlelipsa nad tětivou S→E vyboulená kolmo od podkladu o d (vypukla = ven, jinak dovnitř) – souřadnice podél podkladu roste. */
  function pulka(S, E, d, vypukla, out) {
    const cx = E[0] - S[0], cy = E[1] - S[1], s = vypukla ? 1 : -1;
    const n = segmentu(Math.PI * Math.max(Math.hypot(cx, cy) / 2, d));
    for (let i = 1; i <= n; i++) {
      const t = Math.PI * i / n, k = (1 - Math.cos(t)) / 2;
      out.push([S[0] + cx * k + s * d * Math.sin(t), S[1] + cy * k]);
    }
  }
  /** Body jednoho prvku (bez počátečního bodu S). */
  function bodyPrvku(q, S) {
    const out = [], p = q.p || 0, v = q.v || 0, d = q.d || 0;
    const E = [S[0] + p, S[1] + v];
    switch (q.typ) {
      case 'vlys': out.push([S[0] + p, S[1]], E); break;
      case 'rovina': case 'zkoseni': out.push(E); break;
      case 'oblounek': pulka(S, E, d, true, out); break;
      case 'skocie': pulka(S, E, d, false, out); break;
      case 'astragal': {
        const A = [S[0] + p, S[1]], B = [A[0], S[1] + 0.2 * v], C = [A[0], S[1] + 0.8 * v];
        out.push(A, B); pulka(B, C, d, true, out); out.push(E);
        break;
      }
      case 'ovolo': ctvrtina(S, E, true, out); break;
      case 'kavetto': ctvrtina(S, E, false, out); break;
      case 'cyma_recta': case 'cyma_reversa': {
        const M = [S[0] + p / 2, S[1] + v / 2], prvni = q.typ === 'cyma_recta';
        ctvrtina(S, M, prvni, out); ctvrtina(M, E, !prvni, out);
        break;
      }
      case 'body': for (const b of q.body || []) out.push([S[0] + b[0], S[1] + b[1]]); break;
      default: out.push(E);
    }
    return out;
  }
  /** Konec prvku (relativně k začátku). */
  function posunPrvku(q) {
    if (q.typ === 'body') { const b = q.body || []; return b.length ? b[b.length - 1].slice() : [0, 0]; }
    return [q.p || 0, q.v || 0];
  }

  /** Řetěz prvků → body profilu {B: [[x,y]…], prvek: [index prvku bodu], konce: [[x,y] konec každého prvku], zacatky}. */
  function retez(prvky) {
    const B = [[0, 0]], prvek = [-1], konce = [], zacatky = [];
    let S = [0, 0];
    prvky.forEach((q, i) => {
      zacatky.push(S.slice());
      for (const b of bodyPrvku(q, S)) {
        const z = B[B.length - 1];
        if (Math.hypot(b[0] - z[0], b[1] - z[1]) < 1e-6) continue;
        B.push(b); prvek.push(i);
      }
      const d = posunPrvku(q);
      S = [S[0] + d[0], S[1] + d[1]];
      konce.push(S.slice());
    });
    return { B, prvek, konce, zacatky };
  }

  /* ---------------- geometrie mnohoúhelníků ---------------- */
  function plocha(P) {
    let a = 0;
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return a / 2;
  }
  function teziste(P) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1];
      a += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c;
    }
    a /= 2;
    return Math.abs(a) < 1e-12 ? [0, 0] : [cx / (6 * a), cy / (6 * a)];
  }
  const delkaCary = P => { let s = 0; for (let i = 1; i < P.length; i++) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return s; };
  /** Vzdálenost bodu od úsečky. */
  function vzdUsecky(q, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
  }
  /** Vzdálenost bodu od lomené čáry (uzavrena = i úsečka poslední → první). */
  function vzdCary(q, P, uzavrena) {
    let m = Infinity;
    const n = uzavrena ? P.length : P.length - 1;
    for (let i = 0; i < n; i++) m = Math.min(m, vzdUsecky(q, P[i], P[(i + 1) % P.length]));
    return m;
  }
  /** Bod uvnitř mnohoúhelníku (sudý-lichý). */
  function uvnitr(q, P) {
    let s = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j];
      if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) s = !s;
    }
    return s;
  }
  function protinajiSe(a, b, c, d) {
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
    return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
  }
  /** Samoprotnutí uzavřeného mnohoúhelníku → první dvojice úseček [i, j] nebo null. */
  function samoprotnuti(P) {
    const n = P.length;
    const bx = P.map((p, i) => { const q = P[(i + 1) % n]; return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; });
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = bx[i], b = bx[j];
      if (a[1] < b[0] || b[1] < a[0] || a[3] < b[2] || b[3] < a[2]) continue;
      if (protinajiSe(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return [i, j];
    }
    return null;
  }

  /** Směr podél podkladu (tažitelnost: souřadnice v tomto směru nesmí po profilu klesat). */
  const smerPodkladu = podklad => (podklad === 'kout' ? [Math.SQRT1_2, Math.SQRT1_2] : [0, 1]);

  /** Podříznutá místa: úseky, kde souřadnice podél podkladu klesá pod dosažené maximum (víc než tol). */
  function podriznuti(Pv, prvekBodu, podklad, tol = 0.02) {
    const e = smerPodkladu(podklad), out = [];
    let smax = -Infinity, hloubka = 0;
    for (let i = 0; i < Pv.length; i++) {
      const s = Pv[i][0] * e[0] + Pv[i][1] * e[1];
      if (s < smax - tol) {
        const pr = prvekBodu[i];
        const z = out.find(x => x.prvek === pr);
        if (z) z.hloubka = Math.max(z.hloubka, smax - s); else out.push({ prvek: pr, hloubka: smax - s, bod: i });
        hloubka = Math.max(hloubka, smax - s);
      }
      smax = Math.max(smax, s);
    }
    return { mista: out, hloubka };
  }
  /** Narovná podříznutí v bodech: posune body ve směru podkladu tak, aby souřadnice neklesala (pro kreslené / importované body). */
  function narovnej(body, start, podklad) {
    const e = smerPodkladu(podklad);
    let smax = start[0] * e[0] + start[1] * e[1];
    return body.map(b => {
      const x = start[0] + b[0], y = start[1] + b[1], s = x * e[0] + y * e[1];
      if (s < smax) { const k = smax - s; return [r2(b[0] + k * e[0]), r2(b[1] + k * e[1])]; }
      smax = s;
      return b.slice();
    });
  }

  /**
   * Odvozené veličiny profilu.
   * prof = {podklad, prvky}, volby = {rotace: bool} (u rotační šablony se úsečky na ose y = 0 nepočítají jako viditelné).
   * → {B, prvekBodu, konce, Pv, prvekPv, M, U, xmax, xe, A, tez, rozvinuta, chyby, podriznuti, protnuti, zaPodkladem, nadStropem}
   */
  function odvod(prof, volby = {}) {
    const r = retez(prof.prvky || []);
    const B = r.B, kout = prof.podklad === 'kout';
    const posl = B[B.length - 1];
    const U = posl[1];
    const Pv = B.slice(), prvekPv = r.prvek.slice();
    if (!kout && posl[0] > 1e-6) { Pv.push([0, U]); prvekPv.push(-2); }   // horní plocha zpět k podkladu
    // průřez lišty: viditelný profil + podklad (u koutu přes roh stěna–strop)
    const M = Pv.slice();
    if (kout) M.push([0, U]);
    const Mc = M.filter((q, i) => i === 0 || Math.hypot(q[0] - M[i - 1][0], q[1] - M[i - 1][1]) > 1e-9);
    if (Mc.length > 2 && Math.hypot(Mc[0][0] - Mc[Mc.length - 1][0], Mc[0][1] - Mc[Mc.length - 1][1]) < 1e-9) Mc.pop();
    let xmax = 0, ymin = 0, ymax = 0, xmin = 0;
    for (const q of B) { xmax = Math.max(xmax, q[0]); xmin = Math.min(xmin, q[0]); ymin = Math.min(ymin, q[1]); ymax = Math.max(ymax, q[1]); }
    const A = Mc.length >= 3 ? plocha(Mc) : 0;
    const tez = Mc.length >= 3 ? teziste(Mc) : [0, 0];
    // viditelné úsečky (rozvinutá délka): bez úseček na podkladu x = 0, u rotace bez úseček na ose y = 0
    const vid = [];
    let rozvinuta = 0, momentKrivky = 0;
    for (let i = 1; i < Pv.length; i++) {
      const a = Pv[i - 1], b = Pv[i];
      if (Math.abs(a[0]) < 1e-6 && Math.abs(b[0]) < 1e-6) continue;
      if (volby.rotace && Math.abs(a[1]) < 1e-6 && Math.abs(b[1]) < 1e-6) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      rozvinuta += l; momentKrivky += l * (a[1] + b[1]) / 2;
      vid.push(i);
    }
    const pod = podriznuti(Pv, prvekPv, prof.podklad);
    const protnuti = Mc.length >= 3 ? samoprotnuti(Mc) : null;
    const zaPodkladem = xmin < -0.01;
    const nadStropem = kout && ymax > U + 0.01;
    const podDnem = ymin < -0.01;
    return {
      B, prvekBodu: r.prvek, konce: r.konce, zacatky: r.zacatky, Pv, prvekPv, M: Mc, U, xmax, xe: posl[0], ymin, ymax, xmin,
      A, tez, rozvinuta, momentKrivky, viditelne: vid, podriznuti: pod, protnuti, zaPodkladem, nadStropem, podDnem, kout,
    };
  }

  /* ---------------- normalizace prvků ---------------- */
  function cislo(x, d) { const n = typeof x === 'number' ? x : Number(String(x).replace(',', '.').replace('−', '-')); return Number.isFinite(n) ? n : d; }
  /** Normalizuje seznam prvků; vrací {prvky, hlaseni}. */
  function normalizujPrvky(vstup) {
    const H = [], out = [];
    const a = Array.isArray(vstup) ? vstup : [];
    if (a.length > MAX_PRVKU) H.push(`profil: víc než ${MAX_PRVKU} prvků – zbytek vynechán`);
    a.slice(0, MAX_PRVKU).forEach((q, i) => {
      if (!q || typeof q !== 'object') return;
      const typ = TYPY[q.typ] ? q.typ : null;
      if (!typ) { H.push(`profil.prvky.${i}: neznámý prvek „${q.typ}“ – vynechán`); return; }
      const T = TYPY[typ], x = { typ };
      if (typ === 'body') {
        const b = (Array.isArray(q.body) ? q.body : []).filter(z => Array.isArray(z) && z.length >= 2)
          .map(z => [cislo(z[0], NaN), cislo(z[1], NaN)]).filter(z => Number.isFinite(z[0]) && Number.isFinite(z[1]) && Math.abs(z[0]) <= 1000 && Math.abs(z[1]) <= 1000)
          .map(z => [r2(z[0]), r2(z[1])]);
        if (b.length > MAX_BODU) H.push(`profil.prvky.${i}: víc než ${MAX_BODU} bodů – zbytek vynechán`);
        x.body = b.slice(0, MAX_BODU);
        if (!x.body.length) { H.push(`profil.prvky.${i}: prvek bez bodů – vynechán`); return; }
      } else {
        for (const k of ['p', 'v', 'd']) {
          if (!T.pole.includes(k)) continue;
          let h = cislo(q[k], T.vych[k]);
          const m = MEZE_PRVKU[k];
          if (h < m[0] || h > m[1]) { const y = Math.min(m[1], Math.max(m[0], h)); H.push(`profil.prvky.${i}.${k}: ${h} mimo rozsah → ${y}`); h = y; }
          x[k] = r2(h);
        }
      }
      out.push(x);
    });
    return { prvky: out, hlaseni: H };
  }
  /** Nový prvek daného typu s výchozími rozměry. */
  function novyPrvek(typ) { const T = TYPY[typ] || TYPY.rovina; return Object.assign({ typ: TYPY[typ] ? typ : 'rovina' }, JSON.parse(JSON.stringify(T.vych))); }
  /** Zvětší / zmenší celý profil (všechny rozměry prvků) koeficientem k. */
  function skaluj(prvky, k) {
    return prvky.map(q => {
      const x = Object.assign({}, q);
      for (const c of ['p', 'v', 'd']) if (typeof x[c] === 'number') x[c] = r2(x[c] * k);
      if (x.body) x.body = x.body.map(b => [r2(b[0] * k), r2(b[1] * k)]);
      return x;
    });
  }
  /** Prvky → jeden prvek „body“ (pro ruční úpravu tvaru). */
  function naBody(prvky) {
    const r = retez(prvky);
    return [{ typ: 'body', body: r.B.slice(1).map(b => [r2(b[0]), r2(b[1])]) }];
  }

  /* ---------------- předlohy profilů ---------------- */
  const V = (p, v) => ({ typ: 'vlys', p, v });
  const PREDLOHY = {
    jednoducha: { nazev: 'Jednoduchá římsa', podklad: 'stena', popis: 'páska, výžlabek, věnec – 52 × 30 mm',
      prvky: [V(4, 8), { typ: 'kavetto', p: 16, v: 16 }, V(2, 4), { typ: 'rovina', p: 0, v: 12 }, { typ: 'ovolo', p: 6, v: 8 }, V(2, 4)] },
    korunni: { nazev: 'Korunní římsa 120 mm', podklad: 'kout', popis: 'kout stěna–strop, talon, ovolo, věnec, sima – 120 × 68 mm',
      prvky: [V(4, 8), { typ: 'cyma_reversa', p: 14, v: 22 }, V(3, 4), { typ: 'ovolo', p: 12, v: 14 }, V(2, 20), V(3, 4), { typ: 'cyma_recta', p: 26, v: 30 }, V(4, 18)] },
    kordonova: { nazev: 'Kordonová římsa', podklad: 'stena', popis: 'fasádní pás s okapním sklonem – 80 × 23 mm',
      prvky: [V(4, 10), { typ: 'ovolo', p: 14, v: 14 }, V(3, 4), { typ: 'rovina', p: 0, v: 30 }, V(2, 3), { typ: 'zkoseni', p: -18, v: 12 }, V(0, 7)] },
    sambrana: { nazev: 'Šambrána okna', podklad: 'stena', popis: 'dvě fascie a talon, šířka 113 mm, vyložení 22 mm',
      prvky: [V(8, 55), V(4, 40), { typ: 'cyma_reversa', p: 8, v: 12 }, V(2, 6)] },
    sokl: { nazev: 'Sokl (patka)', podklad: 'stena', popis: 'plintus, oblounek, skocie a astragal – 95 × 34 mm',
      prvky: [V(27, 30), { typ: 'oblounek', p: 0, v: 16, d: 7 }, V(-3, 3), { typ: 'skocie', p: -4, v: 14, d: 6 }, V(-2, 3), { typ: 'astragal', p: 0, v: 10, d: 3 }, { typ: 'zkoseni', p: -10, v: 19 }] },
    fabion: { nazev: 'Stropní lišta s fabionem', podklad: 'kout', popis: 'velký výžlabek do stropu, páska a čtvrtoblouk – 82 × 72 mm',
      prvky: [V(4, 10), { typ: 'ovolo', p: 6, v: 8 }, V(2, 4), { typ: 'kavetto', p: 60, v: 60 }] },
    rustika: { nazev: 'Rustika (bosáž)', podklad: 'stena', popis: 'kvádr se zkosenými hranami – 100 × 12 mm',
      prvky: [{ typ: 'zkoseni', p: 10, v: 10 }, V(2, 2), { typ: 'rovina', p: 0, v: 76 }, V(-2, 2), { typ: 'zkoseni', p: -10, v: 10 }] },
    rozeta: { nazev: 'Rozeta Ø 160 (rotační)', podklad: 'stena', popis: 'střed, oblounek, výžlabek a talon k okraji – poloměr 80',
      prvky: [V(30, 10), { typ: 'oblounek', p: 0, v: 14, d: 6 }, { typ: 'kavetto', p: -12, v: 22 }, V(-3, 6), { typ: 'cyma_reversa', p: -9, v: 18 }, V(-2, 10)] },
  };

  /* ---------------- import SVG / DXF ---------------- */
  /** Bézier, oblouky a polygony → lomené čáry. */
  function obloukSvg(x1, y1, rx, ry, fi, fa, fs, x2, y2, out) {
    if (rx === 0 || ry === 0) { out.push([x2, y2]); return; }
    rx = Math.abs(rx); ry = Math.abs(ry);
    const c = Math.cos(fi), s = Math.sin(fi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = c * dx + s * dy, y1p = -s * dx + c * dy;
    const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const zn = (fa === fs ? -1 : 1);
    const ci = Math.max(0, (rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p) / (rx * rx * y1p * y1p + ry * ry * x1p * x1p));
    const k = zn * Math.sqrt(ci), cxp = k * rx * y1p / ry, cyp = -k * ry * x1p / rx;
    const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dt > 0) dt -= TAU; else if (fs && dt < 0) dt += TAU;
    const n = Math.max(4, Math.ceil(Math.abs(dt) / (Math.PI / 24)));
    for (let i = 1; i <= n; i++) {
      const t = t1 + dt * i / n;
      out.push([cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c]);
    }
  }
  function cestaSvg(d) {
    const tok = String(d).match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
    const cary = [];
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, akt = null, px = 0, py = 0;
    const cis = () => Number(tok[i++]);
    const jeCis = () => i < tok.length && !/[a-zA-Z]/.test(tok[i]);
    const nova = () => { akt = [[x, y]]; cary.push(akt); };
    while (i < tok.length) {
      if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      if (C === 'Z') { if (akt) { akt.push([sx, sy]); akt.zavrena = true; } x = sx; y = sy; akt = null; continue; }
      if (!jeCis()) { i++; continue; }
      if (C === 'M') { const a = cis(), b = cis(); x = rel ? x + a : a; y = rel ? y + b : b; sx = x; sy = y; nova(); cmd = rel ? 'l' : 'L'; px = x; py = y; continue; }
      if (!akt) nova();
      if (C === 'L') { const a = cis(), b = cis(); x = rel ? x + a : a; y = rel ? y + b : b; akt.push([x, y]); px = x; py = y; }
      else if (C === 'H') { const a = cis(); x = rel ? x + a : a; akt.push([x, y]); px = x; py = y; }
      else if (C === 'V') { const a = cis(); y = rel ? y + a : a; akt.push([x, y]); px = x; py = y; }
      else if (C === 'C' || C === 'S' || C === 'Q' || C === 'T') {
        let c1x, c1y, c2x, c2y, ex, ey;
        if (C === 'C') { c1x = cis(); c1y = cis(); c2x = cis(); c2y = cis(); ex = cis(); ey = cis(); if (rel) { c1x += x; c1y += y; c2x += x; c2y += y; ex += x; ey += y; } }
        else if (C === 'S') { c1x = 2 * x - px; c1y = 2 * y - py; c2x = cis(); c2y = cis(); ex = cis(); ey = cis(); if (rel) { c2x += x; c2y += y; ex += x; ey += y; } }
        else if (C === 'Q') { const qx = cis() + (rel ? x : 0), qy = cis() + (rel ? y : 0); ex = cis() + (rel ? x : 0); ey = cis() + (rel ? y : 0); c1x = x + 2 / 3 * (qx - x); c1y = y + 2 / 3 * (qy - y); c2x = ex + 2 / 3 * (qx - ex); c2y = ey + 2 / 3 * (qy - ey); }
        else { const qx = 2 * x - px, qy = 2 * y - py; ex = cis() + (rel ? x : 0); ey = cis() + (rel ? y : 0); c1x = x + 2 / 3 * (qx - x); c1y = y + 2 / 3 * (qy - y); c2x = ex + 2 / 3 * (qx - ex); c2y = ey + 2 / 3 * (qy - ey); }
        for (let k = 1; k <= 16; k++) {
          const t = k / 16, u = 1 - t;
          akt.push([u * u * u * x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex, u * u * u * y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey]);
        }
        px = C === 'Q' || C === 'T' ? ex + (c2x - ex) * 1.5 : c2x; py = C === 'Q' || C === 'T' ? ey + (c2y - ey) * 1.5 : c2y;
        x = ex; y = ey;
      } else if (C === 'A') {
        const rx = cis(), ry = cis(), fi = cis() * Math.PI / 180, fa = !!cis(), fs = !!cis();
        let ex = cis(), ey = cis(); if (rel) { ex += x; ey += y; }
        obloukSvg(x, y, rx, ry, fi, fa, fs, ex, ey, akt);
        x = ex; y = ey; px = x; py = y;
      } else i++;
    }
    return cary.filter(c => c.length > 1);
  }
  function maticeSvg(t) {
    let m = [1, 0, 0, 1, 0, 0];
    const nasob = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    const re = /(matrix|translate|scale|rotate)\s*\(([^)]*)\)/g;
    let r;
    while ((r = re.exec(t || ''))) {
      const v = r[2].split(/[\s,]+/).filter(Boolean).map(Number);
      let n = [1, 0, 0, 1, 0, 0];
      if (r[1] === 'matrix' && v.length === 6) n = v;
      else if (r[1] === 'translate') n = [1, 0, 0, 1, v[0] || 0, v[1] || 0];
      else if (r[1] === 'scale') n = [v[0], 0, 0, v.length > 1 ? v[1] : v[0], 0, 0];
      else if (r[1] === 'rotate') {
        const a = (v[0] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), cx = v[1] || 0, cy = v[2] || 0;
        n = nasob(nasob([1, 0, 0, 1, cx, cy], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
      }
      m = nasob(m, n);
    }
    return m;
  }
  const atr = (s, jm) => { const r = new RegExp(`\\s${jm}\\s*=\\s*["']([^"']*)["']`, 'i').exec(s); return r ? r[1] : null; };
  /** SVG text → {cary: [[[x,y]…]], meritko (mm na jednotku)}. Souřadnice v mm, y nahoru. */
  function ctiSvg(text) {
    const t = String(text);
    const root = /<svg\b[^>]*>/i.exec(t);
    let mer = 25.4 / 96;
    if (root) {
      const vb = atr(root[0], 'viewBox'), w = atr(root[0], 'width');
      const jed = w && /([\d.]+)\s*(mm|cm|in|pt|px)?/i.exec(w);
      if (vb && jed) {
        const sirka = Number(vb.split(/[\s,]+/)[2]), k = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: 25.4 / 96 }[(jed[2] || 'px').toLowerCase()];
        if (sirka > 0) mer = Number(jed[1]) * k / sirka;
      } else if (vb && !w) mer = 1;
    }
    const cary = [];
    const prvky = t.match(/<(path|polyline|polygon|line|rect)\b[^>]*>/gi) || [];
    for (const el of prvky) {
      const jm = /<(\w+)/.exec(el)[1].toLowerCase(), m = maticeSvg(atr(el, 'transform'));
      let c = [];
      if (jm === 'path') c = cestaSvg(atr(el, 'd') || '');
      else if (jm === 'polyline' || jm === 'polygon') {
        const n = (atr(el, 'points') || '').split(/[\s,]+/).filter(Boolean).map(Number);
        const b = []; for (let i = 0; i + 1 < n.length; i += 2) b.push([n[i], n[i + 1]]);
        if (jm === 'polygon' && b.length) { b.push(b[0].slice()); b.zavrena = true; }
        c = [b];
      } else if (jm === 'line') c = [[[+atr(el, 'x1') || 0, +atr(el, 'y1') || 0], [+atr(el, 'x2') || 0, +atr(el, 'y2') || 0]]];
      else if (jm === 'rect') { const x = +atr(el, 'x') || 0, y = +atr(el, 'y') || 0, w = +atr(el, 'width') || 0, h = +atr(el, 'height') || 0; const b = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]; b.zavrena = true; c = [b]; }
      for (const b of c) {
        const z = b.map(([x, y]) => [(m[0] * x + m[2] * y + m[4]) * mer, -(m[1] * x + m[3] * y + m[5]) * mer]);
        z.zavrena = b.zavrena;
        if (z.length > 1) cary.push(z);
      }
    }
    return { cary, meritko: mer };
  }
  /** DXF text → {cary}. */
  function ctiDxf(text) {
    const r = String(text).split(/\r?\n/);
    const par = [];
    for (let i = 0; i + 1 < r.length; i += 2) par.push([parseInt(r[i].trim(), 10), r[i + 1].trim()]);
    let jed = 1;
    for (let i = 0; i < par.length - 1; i++) if (par[i][0] === 9 && par[i][1] === '$INSUNITS' && par[i + 1][0] === 70) jed = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[par[i + 1][1]] || 1;
    // entity
    const ent = [];
    let ve = false, akt = null;
    for (const [k, h] of par) {
      if (k === 0 && h === 'SECTION') continue;
      if (k === 2 && h === 'ENTITIES') { ve = true; continue; }
      if (k === 0 && h === 'ENDSEC') { if (akt) ent.push(akt); akt = null; ve = false; continue; }
      if (!ve) continue;
      if (k === 0) { if (akt) ent.push(akt); akt = { typ: h, kody: [] }; continue; }
      if (akt) akt.kody.push([k, h]);
    }
    if (akt && ve) ent.push(akt);
    const cary = [], useky = [];
    const zBulge = (a, b, bu, out) => {
      if (!bu) { out.push(b); return; }
      const th = 4 * Math.atan(bu), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < 1e-12) return;
      const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, h = d / 2 / Math.tan(th / 2);
      const cx = (a[0] + b[0]) / 2 - uy * h, cy = (a[1] + b[1]) / 2 + ux * h, R = Math.hypot(a[0] - cx, a[1] - cy);
      const a0 = Math.atan2(a[1] - cy, a[0] - cx), n = Math.max(4, Math.ceil(Math.abs(th) / (Math.PI / 24)));
      for (let i = 1; i < n; i++) { const t = a0 + th * i / n; out.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); }
      out.push(b.slice());
    };
    let poly = null;
    for (const e of ent) {
      const K = e.kody, val = c => { const x = K.find(q => q[0] === c); return x ? Number(x[1]) : 0; };
      if (e.typ === 'LWPOLYLINE') {
        const v = []; let cur = null;
        for (const [k, h] of K) {
          if (k === 10) { cur = [Number(h), 0, 0]; v.push(cur); } else if (k === 20 && cur) cur[1] = Number(h); else if (k === 42 && cur) cur[2] = Number(h);
        }
        const zav = (val(70) & 1) === 1, b = [];
        v.forEach((q, i) => { if (!i) b.push([q[0], q[1]]); else zBulge(b[b.length - 1], [q[0], q[1]], v[i - 1][2], b); });
        if (zav && v.length > 1) { zBulge(b[b.length - 1], [v[0][0], v[0][1]], v[v.length - 1][2], b); b.zavrena = true; }
        cary.push(b);
      } else if (e.typ === 'POLYLINE') { poly = { b: [], bu: [], zav: (val(70) & 1) === 1 }; }
      else if (e.typ === 'VERTEX' && poly) { poly.b.push([val(10), val(20)]); poly.bu.push(val(42)); }
      else if (e.typ === 'SEQEND' && poly) {
        const b = [];
        poly.b.forEach((q, i) => { if (!i) b.push(q.slice()); else zBulge(b[b.length - 1], q, poly.bu[i - 1], b); });
        if (poly.zav && poly.b.length > 1) { zBulge(b[b.length - 1], poly.b[0], poly.bu[poly.b.length - 1], b); b.zavrena = true; }
        cary.push(b); poly = null;
      } else if (e.typ === 'LINE') useky.push([[val(10), val(20)], [val(11), val(21)]]);
      else if (e.typ === 'ARC') {
        const cx = val(10), cy = val(20), R = val(40);
        let a0 = val(50) * Math.PI / 180, a1 = val(51) * Math.PI / 180;
        if (a1 <= a0) a1 += TAU;
        const n = Math.max(4, Math.ceil((a1 - a0) / (Math.PI / 24))), b = [];
        for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; b.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); }
        useky.push(b);
      } else if (e.typ === 'SPLINE') {
        const fit = [], kon = []; let c = null, f = null;
        for (const [k, h] of K) {
          if (k === 10) { c = [Number(h), 0]; kon.push(c); } else if (k === 20 && c) c[1] = Number(h);
          else if (k === 11) { f = [Number(h), 0]; fit.push(f); } else if (k === 21 && f) f[1] = Number(h);
        }
        const b = fit.length > 1 ? fit : kon;
        if (b.length > 1) useky.push(b);
      }
    }
    // řetězení úseček a oblouků podle koncových bodů
    const tol = 0.01, blizko = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;
    const zbyva = useky.slice();
    while (zbyva.length) {
      let c = zbyva.shift().slice(), zmena = true;
      while (zmena) {
        zmena = false;
        for (let i = 0; i < zbyva.length; i++) {
          const u = zbyva[i];
          if (blizko(c[c.length - 1], u[0])) c = c.concat(u.slice(1));
          else if (blizko(c[c.length - 1], u[u.length - 1])) c = c.concat(u.slice().reverse().slice(1));
          else if (blizko(c[0], u[u.length - 1])) c = u.slice(0, -1).concat(c);
          else if (blizko(c[0], u[0])) c = u.slice().reverse().slice(0, -1).concat(c);
          else continue;
          zbyva.splice(i, 1); zmena = true; break;
        }
      }
      if (c.length > 2 && blizko(c[0], c[c.length - 1])) c.zavrena = true;
      cary.push(c);
    }
    return { cary: cary.map(c => { const z = c.map(([x, y]) => [x * jed, y * jed]); z.zavrena = c.zavrena; return z; }), meritko: jed };
  }
  /** Douglas–Peucker. */
  function zjednodus(P, tol) {
    if (P.length < 3) return P.slice();
    const drz = new Uint8Array(P.length); drz[0] = drz[P.length - 1] = 1;
    const zas = [[0, P.length - 1]];
    while (zas.length) {
      const [a, b] = zas.pop();
      let m = -1, mi = -1;
      for (let i = a + 1; i < b; i++) { const d = vzdUsecky(P[i], P[a], P[b]); if (d > m) { m = d; mi = i; } }
      if (m > tol) { drz[mi] = 1; zas.push([a, mi], [mi, b]); }
    }
    return P.filter((_, i) => drz[i]);
  }
  /**
   * Čáry ze souboru → prvek „body“. strana = kde je v souboru podklad: 'vlevo' | 'dole' | 'vpravo' | 'nahore'.
   * Vezme nejdelší čáru, otočí ji tak, aby byl podklad vlevo (x = 0), u uzavřeného obrysu vynechá úsek na podkladu,
   * profil vede zdola nahoru a začíná v (0, 0). → {prvek, info} nebo vyhodí chybu.
   */
  function zImportu(cary, strana = 'vlevo') {
    if (!cary || !cary.length) throw new Error('V souboru není žádná čára.');
    let c = cary.reduce((a, b) => (delkaCary(b) > delkaCary(a) ? b : a));
    const zav = !!c.zavrena;
    const rot = { vlevo: ([x, y]) => [x, y], dole: ([x, y]) => [y, -x], vpravo: ([x, y]) => [-x, -y], nahore: ([x, y]) => [-y, x] }[strana] || (q => q);
    let P = c.map(rot);
    const minx = Math.min(...P.map(q => q[0]));
    P = P.map(([x, y]) => [x - minx, y]);
    const tol = Math.max(0.05, 0.002 * delkaCary(P));
    if (zav) {
      if (Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1e-6) P.pop();
      // najít nejdelší souvislý úsek na podkladu (x ≈ 0) a obrys rozříznout tam
      const na = P.map(q => q[0] < tol);
      let nej = -1, nejDel = -1;
      for (let i = 0; i < P.length; i++) {
        const j = (i + 1) % P.length;
        if (na[i] && na[j]) { const d = Math.abs(P[j][1] - P[i][1]); if (d > nejDel) { nejDel = d; nej = i; } }
      }
      if (nej < 0) throw new Error('Uzavřený obrys nemá rovný úsek na podkladu – zvolte, na které straně je podklad.');
      const j = (nej + 1) % P.length;
      P = P.slice(j).concat(P.slice(0, j));   // začíná za podkladem, končí před ním
    }
    if (P[P.length - 1][1] < P[0][1]) P.reverse();
    const y0 = P[0][1];
    P = P.map(([x, y]) => [x, y - y0]);
    P = zjednodus(P, 0.02);
    if (P[0][0] > tol) P.unshift([0, 0]);
    const S = P[0];
    const body = P.slice(1).map(([x, y]) => [r2(x - S[0]), r2(y - S[1])]).filter((b, i, a) => i === 0 || b[0] !== a[i - 1][0] || b[1] !== a[i - 1][1]);
    if (body.length > MAX_BODU) throw new Error(`Čára má po zjednodušení ${body.length} bodů (nejvýš ${MAX_BODU}).`);
    const prvky = [];
    if (S[0] > 0.01) prvky.push({ typ: 'vlys', p: r2(S[0]), v: 0 });
    prvky.push({ typ: 'body', body });
    return { prvky, info: { bodu: body.length + 1, vyska: r2(Math.max(...P.map(q => q[1]))), vylozeni: r2(Math.max(...P.map(q => q[0]))), zavrena: zav } };
  }

  const API = {
    TYPY, KRIVKY, MEZE_PRVKU, MAX_PRVKU, MAX_BODU, PREDLOHY,
    retez, bodyPrvku, posunPrvku, odvod, normalizujPrvky, novyPrvek, skaluj, naBody, narovnej, podriznuti, smerPodkladu,
    plocha, teziste, delkaCary, vzdUsecky, vzdCary, uvnitr, samoprotnuti,
    ctiSvg, ctiDxf, cestaSvg, zImportu, zjednodus,
  };
  if (uzel) module.exports = API; else window.STUK_PROFIL = API;
})();
