/* ============================================================
   Reproboxy na míru – akustické jádro (bez DOM, běží i v node).

   Náhradní obvod se soustředěnými prvky podle Thieleho a Smalla: cívka (Re, Le) → síla BL →
   hmota, poddajnost a tření membrány → objem bedny, ztráty a nátrubek. Počítá se v komplexních
   číslech přímo (žádné hotové přenosové vzorce), zapojení odpovídá netlistům W. M. Leache (Georgia Tech).

   Jednotky na vstupu: fs Hz, Vas a objemy litry, Sd cm², Re Ω, Le mH, Xmax mm, Pmax W; uvnitř SI.
   ============================================================ */
(function () {
  'use strict';
  const PI = Math.PI, P0 = 2e-5;

  /* ---------- komplexní čísla [re, im] ---------- */
  const kPlus = (a, b) => [a[0] + b[0], a[1] + b[1]], kMinus = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const kKrat = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const kDel = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const kInv = (a) => { const d = a[0] * a[0] + a[1] * a[1]; return [a[0] / d, -a[1] / d]; };
  const kAbs = (a) => Math.hypot(a[0], a[1]), kNas = (a, k) => [a[0] * k, a[1] * k];
  const kPar = (a, b) => kInv(kPlus(kInv(a), kInv(b)));
  const db = (x) => 20 * Math.log10(x);

  /** Vzduch: hustota a rychlost zvuku podle teploty (°C, tlak 101 325 Pa). */
  function vzduch(t = 20) { const T = t + 273.15; return { rho: 101325 / (287.05 * T), c: 331.3 * Math.sqrt(T / 273.15), t }; }

  /** Kořen spojité funkce půlením (f(a) a f(b) mají opačné znaménko). */
  function pulit(f, a, b, n = 80) { let fa = f(a); for (let i = 0; i < n; i++) { const m = (a + b) / 2, v = f(m); if ((v > 0) === (fa > 0)) { a = m; fa = v; } else b = m; } return (a + b) / 2; }

  /* ============================================================ reproduktor ============================================================ */
  const kladne = (x) => typeof x === 'number' && isFinite(x) && x > 0;

  /** Doplní chybějící z trojice činitelů jakosti (Qts = Qms·Qes / (Qms + Qes)). */
  function doplnQ(ts) {
    const o = Object.assign({}, ts);
    if (kladne(o.qms) && kladne(o.qes)) o.qts = o.qms * o.qes / (o.qms + o.qes);
    else if (kladne(o.qts) && kladne(o.qms) && o.qms > o.qts) o.qes = o.qms * o.qts / (o.qms - o.qts);
    else if (kladne(o.qts) && kladne(o.qes) && o.qes > o.qts) o.qms = o.qes * o.qts / (o.qes - o.qts);
    return o;
  }

  /** Z údajů výrobce odvodí mechanické veličiny jednoho měniče (SI) a citlivost. */
  function menic(ts, vz = vzduch()) {
    const q = doplnQ(ts), chybi = [];
    for (const [k, n] of [['fs', 'fs'], ['qms', 'Qms'], ['qes', 'Qes'], ['vas', 'Vas'], ['sd', 'Sd'], ['re', 'Re']]) if (!kladne(q[k])) chybi.push(n);
    if (chybi.length) return { chybi };
    const Sd = q.sd / 1e4, ws = 2 * PI * q.fs, Vas = q.vas / 1000;
    const Cms = Vas / (vz.rho * vz.c * vz.c * Sd * Sd), Mms = 1 / (ws * ws * Cms), Rms = ws * Mms / q.qms, BL = Math.sqrt(ws * Mms * q.re / q.qes);
    const eta = 4 * PI * PI / Math.pow(vz.c, 3) * Math.pow(q.fs, 3) * Vas / q.qes;
    const pV = vz.rho * BL * Sd / (2 * PI * q.re * Mms);          // Pa na 1 V v 1 m do poloprostoru
    return { chybi, fs: q.fs, qms: q.qms, qes: q.qes, qts: q.qts, Sd, Vas, Cms, Mms, Rms, BL, re: q.re, le: (q.le || 0) / 1000, eta,
      spl1W: db(pV * Math.sqrt(q.re) / P0), spl283: db(pV * 2.83 / P0), ebp: q.fs / q.qes, xmax: (q.xmax || 0) / 1000, pmax: q.pmax || 0, z: q.z || q.re * 1.25,
      vd: Sd * (q.xmax || 0) / 1000 };
  }

  /** Rozdělení N měničů na [v sérii, paralelních větví]; 'sp' = dvojice v sérii, dvojice paralelně (jen sudý počet od 4). */
  const rozdel = (N, zap) => (N < 2 ? [1, 1] : zap === 's' ? [N, 1] : zap === 'sp' && N % 2 === 0 && N >= 4 ? [2, N / 2] : [1, N]);
  /**
   * Více stejných měničů v jedné bedně: n = počet na čele, zapojeni 's' | 'p' | 'sp'.
   * iso = každý je zdvojený čelem k sobě (isobaricky): poloviční Vas a dvojnásobná hmota na jednu vyzařující plochu.
   */
  function skupina(m, n = 1, zapojeni = 'p', iso = false) {
    if (n <= 1 && !iso) return Object.assign({ n: 1, celkem: 1, ns: 1, np: 1 }, m);
    const N = n * (iso ? 2 : 1), [ns, np] = rozdel(N, zapojeni), ze = ns / np;
    return Object.assign({}, m, { n, celkem: N, ns, np, iso, Sd: m.Sd * n, Vas: m.Vas * n * n / N, Cms: m.Cms / N, Mms: m.Mms * N, Rms: m.Rms * N, BL: m.BL * ns, re: m.re * ze, le: m.le * ze, z: m.z * ze,
      eta: m.eta * n * n / N, pmax: m.pmax * N, vd: m.vd * n, spl1W: m.spl1W + 10 * Math.log10(n * n / N), spl283: m.spl283 + 20 * Math.log10(np * n / N) });
  }

  /* ============================================================ náhradní obvod ============================================================ */
  /**
   * Připraví soustavu. m = skupina(menic(…)), N = návrh:
   *  typ 'uzavrena' | 'reflex' | 'pasivni' (pasivní zářič) | 'pasmova' (pásmová propust 4. řádu) | 'stena' (nekonečná ozvučnice), vb (l), vypln (násobek objemu, 1–1,25), qmc (uzavřená), fb, ql, qa, qp (reflex; 0 = beze ztrát),
   *  vp (l, přední komora pásmové propusti), pz {n, sd, fs, qms, vas, xmax} (pasivní zářič bez závaží), lt {je, fp, qp} (Linkwitzova transformace uzavřené bedny), eq {a, b, c: {typ, f, g, q}},
   *  sp (m², celková plocha nátrubku), rg (Ω v sérii: cívka výhybky a kabel), prikon (W do jmenovité impedance), hp {rad, f} (subsonický filtr), leN (exponent cívky, 1 = ideální)
   */
  function soustava(m, N, vz = vzduch()) {
    const S = { m, N, vz, rho: vz.rho, c: vz.c, Rg: N.rg || 0, typ: N.typ };
    S.Vg = Math.sqrt((N.prikon || 1) * m.z);
    S.qes = m.qes * (1 + S.Rg / m.re); S.qts = S.qes * m.qms / (S.qes + m.qms);
    if (N.typ === 'stena') return S;
    S.Vab = N.vb / 1000 * (N.vypln || 1); S.Cab = S.Vab / (vz.rho * vz.c * vz.c); S.alfa = m.Vas / S.Vab;
    if (N.typ === 'uzavrena' || N.typ === 'pasmova') {
      const k = Math.sqrt(1 + S.alfa); S.fc = m.fs * k; S.qec = S.qes * k;
      const Rm = 2 * PI * S.fc * m.Mms;                                         // Mac = Mas (Leach)
      S.qmcMax = m.qms * k; S.qmc = kladne(N.qmc) ? Math.min(N.qmc, S.qmcMax) : S.qmcMax;
      S.Rab = Math.max(0, Rm / S.qmc - m.Rms) / (m.Sd * m.Sd);
      S.qtc = S.qec * S.qmc / (S.qec + S.qmc);
      if (N.typ === 'pasmova') {                                                // uzavřená komora za měničem, laděná před ním; hraje jen nátrubek
        const wb = 2 * PI * N.fb; S.fb = N.fb; S.h = N.fb / m.fs; S.Caf = N.vp / 1000 / (vz.rho * vz.c * vz.c); S.Map = 1 / (wb * wb * S.Caf);
        S.Ral = kladne(N.ql) ? N.ql / (wb * S.Caf) : 0; S.Rap = kladne(N.qp) ? wb * S.Map / N.qp : 0; S.Sp = N.sp || 0;
      }
    } else if (N.typ === 'pasivni') {
      const z = N.pz, wb = 2 * PI * N.fb, k = vz.rho * vz.c * vz.c, s1 = z.sd / 1e4, w0 = 2 * PI * z.fs, C1 = z.vas / 1000 / (k * s1 * s1);
      S.fb = N.fb; S.h = N.fb / m.fs; S.m0 = 1 / (w0 * w0 * C1); S.Cap = z.n * z.vas / 1000 / k;      // hmota zářiče bez závaží, poddajnost závěsů
      S.Map = 1 / (wb * wb * (S.Cab * S.Cap / (S.Cab + S.Cap))); S.m1 = S.Map * z.n * s1 * s1;         // potřebná hmota jednoho zářiče pro ladění fb
      S.Rap = w0 * S.m0 / z.qms / (z.n * s1 * s1); S.pridat = (S.m1 - S.m0) * 1000; S.fNul = z.fs * Math.sqrt(S.m0 / S.m1);
      S.fbBez = wb / (2 * PI) * Math.sqrt(S.m1 / S.m0); S.Spz = z.n * s1; S.Xpz = (z.xmax || 0) / 1000;
      S.Ral = kladne(N.ql) ? N.ql / (wb * S.Cab) : 0; S.Rab = 0;
    } else {
      const wb = 2 * PI * N.fb; S.fb = N.fb; S.h = N.fb / m.fs; S.Map = 1 / (wb * wb * S.Cab);
      S.Ral = kladne(N.ql) ? N.ql / (wb * S.Cab) : 0;                           // netěsnost: paralelně k objemu, 0 = není
      S.Rab = kladne(N.qa) ? 1 / (wb * S.Cab * N.qa) : 0;                       // pohlcování: v sérii s poddajností
      S.Rap = kladne(N.qp) ? wb * S.Map / N.qp : 0;                             // tření v nátrubku
      S.Sp = N.sp || 0;
    }
    return S;
  }

  /** Přenos subsonického filtru (Butterworth, 0 = není). */
  function filtrHP(hp, f) {
    if (!hp || !hp.rad || !kladne(hp.f)) return [1, 0];
    const s = [0, f / hp.f]; let H = [1, 0];
    const n = hp.rad;
    if (n % 2) H = kKrat(H, kDel(s, kPlus(s, [1, 0])));
    for (let i = 0; i < Math.floor(n / 2); i++) { const a = 2 * Math.sin(PI * (2 * i + 1) / (2 * n)), s2 = kKrat(s, s); H = kKrat(H, kDel(s2, kPlus(kPlus(s2, kNas(s, a)), [1, 0]))); }
    return H;
  }

  /** Jedno pásmo ekvalizace: 'vrchol' (zvon), 'nizke' a 'vysoke' (police); g v dB, analogové předlohy 2. řádu. */
  function pasmoEQ(e, f) {
    if (!e || !e.typ || !e.g || !kladne(e.f) || !kladne(e.q)) return [1, 0];
    const A = Math.pow(10, e.g / 40), s = [0, f / e.f], s2 = [-s[1] * s[1], 0], r = Math.sqrt(A) / e.q, k = (a, b, c) => kPlus(kPlus(kNas(s2, a), kNas(s, b)), [c, 0]);
    if (e.typ === 'nizke') return kNas(kDel(k(1, r, A), k(A, r, 1)), A);
    if (e.typ === 'vysoke') return kNas(kDel(k(A, r, 1), k(1, r, A)), A);
    return kDel(k(1, A / e.q, 1), k(1, 1 / (A * e.q), 1));
  }
  /** Linkwitzova transformace: póly bedny (f0, q0) nahradí póly (fp, qp). */
  function prenosLT(f0, q0, fp, qp, f) { const c = (a, q) => [a * a - f * f, a * f / q]; return kDel(c(f0, q0), c(fp, qp)); }
  /** Celý přenos elektrických filtrů před zesilovačem (bezHp = bez subsonického filtru). */
  function filtry(S, f, bezHp = false) {
    const N = S.N; let H = bezHp ? [1, 0] : filtrHP(N.hp, f);
    if (N.lt && N.lt.je && S.typ === 'uzavrena' && kladne(N.lt.fp) && kladne(N.lt.qp)) H = kKrat(H, prenosLT(S.fc, S.qtc, N.lt.fp, N.lt.qp, f));
    if (N.eq) for (const k in N.eq) H = kKrat(H, pasmoEQ(N.eq[k], f));
    return H;
  }

  /** Impedance cívky v akustickém pásmu: jωLe, u ztrátové cívky (leN < 1) se stejnou velikostí na 1 kHz. */
  function zCivky(S, w) {
    const n = S.N.leN || 1, L = S.m.le;
    if (!L) return [0, 0];
    if (n === 1) return [0, w * L];
    const a = L * 2 * PI * 1000 * Math.pow(w / (2 * PI * 1000), n);
    return [a * Math.cos(n * PI / 2), a * Math.sin(n * PI / 2)];
  }

  /** Vyřeší obvod na jednom kmitočtu. Rychlosti a tlak jsou efektivní hodnoty (komplexně). bezLe = pro určení mezních kmitočtů. */
  function bod(S, f, bezLe = false) {
    const m = S.m, w = 2 * PI * f, Vg = kNas(filtry(S, f, bezLe), S.Vg);
    const Zc = kPlus([m.re, 0], bezLe ? [0, 0] : zCivky(S, w)), Ze = kPlus(Zc, [S.Rg, 0]);
    let Zab = [0, 0], Zp = null;
    if (S.typ === 'uzavrena') Zab = [S.Rab, -1 / (w * S.Cab)];
    else if (S.typ === 'pasmova') {
      Zp = [S.Rap, w * S.Map];
      let Y = kPlus([1e-9 * w * S.Caf, w * S.Caf], kInv(Zp));   // nepatrná vodivost: beze ztrát by přesně na fb vyšlo dělení nulou
      if (S.Ral) Y = kPlus(Y, [1 / S.Ral, 0]);
      const Zf = kInv(Y), Zk = kPlus([m.Rms, w * m.Mms - 1 / (w * m.Cms)], kNas(kPlus([S.Rab, -1 / (w * S.Cab)], Zf), m.Sd * m.Sd));
      const uu = kDel(kNas(kDel(Vg, Ze), m.BL), kPlus(Zk, kDel([m.BL * m.BL, 0], Ze))), Udd = kNas(uu, m.Sd), pf = kKrat(Udd, Zf), Upp = kDel(pf, Zp), U = S.Ral ? kPlus(Upp, kNas(pf, 1 / S.Ral)) : Upp;
      return { f, u: uu, Ud: Udd, Up: Upp, U0: U, p: kKrat([0, w * S.rho / (2 * PI)], U), pb: pf, Zvc: kPlus(Zc, kDel([m.BL * m.BL, 0], Zk)) };
    } else if (S.typ === 'reflex' || S.typ === 'pasivni') {
      Zp = [S.Rap, w * S.Map - (S.typ === 'pasivni' ? 1 / (w * S.Cap) : 0)];
      let Y = kPlus(kPlus(kInv([S.Rab, -1 / (w * S.Cab)]), kInv(Zp)), [1e-9 * w * S.Cab, 0]);
      if (S.Ral) Y = kPlus(Y, [1 / S.Ral, 0]);
      Zab = kInv(Y);
    }
    const Zm = kPlus([m.Rms, w * m.Mms - 1 / (w * m.Cms)], kNas(Zab, m.Sd * m.Sd));   // mechanická + zatížení bednou
    const u = kDel(kNas(kDel(Vg, Ze), m.BL), kPlus(Zm, kDel([m.BL * m.BL, 0], Ze)));
    const Ud = kNas(u, m.Sd), pb = kKrat(Ud, Zab);
    let U0 = Ud, Up = [0, 0];
    if (Zp) { Up = kDel(pb, Zp); U0 = kMinus(Ud, Up); if (S.Ral) U0 = kMinus(U0, kNas(pb, 1 / S.Ral)); }
    const p = kKrat([0, w * S.rho / (2 * PI)], U0);                             // 1 m, poloprostor
    const Zvc = kPlus(Zc, kDel([m.BL * m.BL, 0], Zm));
    return { f, u, Ud, Up, U0, p, pb, Zvc };
  }

  /** Tlak v propustném pásmu (nad vlivem bedny, bez indukčnosti) pro stejné buzení. */
  const pRef = (S) => S.rho * S.m.BL * S.m.Sd * S.Vg / (2 * PI * (S.m.re + S.Rg) * S.m.Mms);

  /** Veličiny pro grafy na jednom kmitočtu. */
  function velicinyBodu(S, f) {
    const b = bod(S, f), d = 1e-4, a1 = bod(S, f * (1 - d)).p, a2 = bod(S, f * (1 + d)).p, q = kDel(a2, a1);
    const X = Math.SQRT2 * kAbs(b.u) / (2 * PI * f), v = S.Sp ? Math.SQRT2 * kAbs(b.Up) / S.Sp : 0, xp = S.Spz ? Math.SQRT2 * kAbs(b.Up) / S.Spz / (2 * PI * f) : 0, H = kAbs(filtry(S, f)), V = H * S.Vg;
    const p = S.K ? kKrat(b.p, S.K(f)) : b.p;                                    // S.K = vliv prostoru (ohyb kolem bedny), viz prostor.js
    // nejvyšší hladina: napětí omezené příkonem (i se zdvihem ekvalizace), výchylkou, pasivním zářičem a rychlostí v nátrubku
    let k = S.m.pmax ? Math.sqrt(S.m.pmax * S.m.z) / (S.Vg || 1) / Math.max(1, H) : Infinity, mez = 'P';
    if (S.m.xmax && S.m.xmax / X < k) { k = S.m.xmax / X; mez = 'X'; }
    if (S.Xpz && S.Xpz / xp < k) { k = S.Xpz / xp; mez = 'R'; }
    if (S.Sp && S.N.vMax && S.N.vMax / v < k) { k = S.N.vMax / v; mez = 'V'; }
    return { f, spl: db(kAbs(p) / P0), faze: Math.atan2(p[1], p[0]) * 180 / PI, x: X * 1000, xp: xp * 1000, v, z: kAbs(b.Zvc), zFaze: Math.atan2(b.Zvc[1], b.Zvc[0]) * 180 / PI,
      gd: -Math.atan2(q[1], q[0]) / (2 * PI * f * 2 * d) * 1000, max: isFinite(k) ? db(kAbs(p) * k / P0) : NaN, mez, V };
  }

  /** Mřížka kmitočtů rovnoměrná v logaritmu. */
  const rada = (f0, f1, n) => Array.from({ length: n }, (_, i) => f0 * Math.pow(f1 / f0, i / (n - 1)));
  const krivky = (S, f0 = 10, f1 = 1000, n = 400) => rada(f0, f1, n).map((f) => velicinyBodu(S, f));

  /** Mezní kmitočet (pokles o dB pod propustné pásmo, bez indukčnosti cívky a bez subsonického filtru) a převýšení.
      Pásmová propust: pokles se měří od vrcholu na obě strany (f3 dole, f3h nahoře), zisk = o kolik je vrchol nad samotným měničem. */
  function meze(S) {
    const eq = !!S.N.eq && Object.values(S.N.eq).some((e) => e && e.typ && e.g); if (eq && S.K) return meze(Object.assign({}, S, { N: Object.assign({}, S.N, { eq: null }) }));     // ve volném prostoru zdvih jen vyrovnává ohyb, mez se udává pro samotnou bednu
    const r = pRef(S), g = (f) => db(kAbs(bod(S, f, true).p) / r), F = rada(Math.max(1, S.m.fs / 8), S.m.fs * 40, 700), G = F.map(g);
    let sp = -Infinity, is = 0; G.forEach((x, i) => { if (x > sp) { sp = x; is = i; } });
    if (S.typ === 'pasmova') {
      const dolu = (d) => { for (let i = is; i > 0; i--) if (G[i - 1] < sp - d && G[i] >= sp - d) return pulit((f) => g(f) - sp + d, F[i - 1], F[i]); return NaN; }, nah = (d) => { for (let i = is; i < F.length - 1; i++) if (G[i + 1] < sp - d && G[i] >= sp - d) return pulit((f) => g(f) - sp + d, F[i], F[i + 1]); return NaN; };
      const o = { f3: dolu(3.0102999566), f6: dolu(6.0205999133), f10: dolu(10), f3h: nah(3.0102999566), f10h: nah(10), zisk: sp, fSpicka: F[is] }; o.spicka = Math.max(0, sp - g(Math.sqrt(o.f3 * o.f3h))); if (!isFinite(o.spicka)) o.spicka = 0; return o;
    }
    const najdi = (d) => { for (let i = F.length - 1; i > 0; i--) if (G[i - 1] < -d && G[i] >= -d) return pulit((f) => g(f) + d, F[i - 1], F[i]); return NaN; };
    const o = { f3: najdi(3.0102999566), f6: najdi(6.0205999133), f10: najdi(10), spicka: Math.max(0, sp), fSpicka: F[is] };
    const bez = eq ? meze(Object.assign({}, S, { N: Object.assign({}, S.N, { eq: null }) })) : o; o.spickaB = bez.spicka; o.fSpickaB = bez.fSpicka; return o;     // …B = převýšení samotné bedny bez ekvalizéru
  }

  /** Souhrn návrhu od kmitočtu fmin nahoru (hudební signál). */
  function souhrn(S, fmin = 30) {
    const M = meze(S), F = rada(Math.max(5, fmin), 500, 260).map((f) => velicinyBodu(S, f)), W = S.N.prikon || 1; let x = 0, fx = 0, v = 0, fv = 0, xp = 0, fxp = 0, zMin = Infinity, fz = 0, gd = -Infinity, fgd = 0, H = 1;
    for (const b of F) { if (b.x > x) { x = b.x; fx = b.f; } if (b.v > v) { v = b.v; fv = b.f; } if (b.xp > xp) { xp = b.xp; fxp = b.f; } if (b.z < zMin) { zMin = b.z; fz = b.f; } if (b.gd > gd) { gd = b.gd; fgd = b.f; } H = Math.max(H, b.V / S.Vg); }
    const kx = S.m.xmax ? Math.pow(S.m.xmax * 1000 / x, 2) * W : Infinity;   // příkon, při kterém výchylka dosáhne Xmax
    const kv = S.Sp && S.N.vMax ? Math.pow(S.N.vMax / v, 2) * W : Infinity, kr = S.Xpz ? Math.pow(S.Xpz * 1000 / xp, 2) * W : Infinity, kp = S.m.pmax ? S.m.pmax / (H * H) : Infinity;
    const pBezp = Math.min(kx, kv, kr, kp);
    return Object.assign(M, { x, fx, v, fv, xp, fxp, zMin, fz, gd, fgd, pX: kx, pV: kv, pR: kr, pP: kp, zdvih: H, pBezp, omez: pBezp === kx ? 'X' : pBezp === kv ? 'V' : pBezp === kr ? 'R' : 'P', ref: db(pRef(S) / P0) + (M.zisk || 0) });
  }

  /* ============================================================ naladění ============================================================ */
  /** Objem uzavřené bedny (l, bez výplně) pro zadané Qtc; null = nedosažitelné. */
  function objemProQtc(m, qtc, o = {}) {
    const qes = m.qes * (1 + (o.rg || 0) / m.re);
    const Q = (a) => { const k = Math.sqrt(1 + a), qm = kladne(o.qmc) ? Math.min(o.qmc, m.qms * k) : m.qms * k; return qes * k * qm / (qes * k + qm); };
    if (Q(1e-3) >= qtc || Q(1e4) <= qtc) return null;
    const a = Math.pow(10, pulit((l) => Q(Math.pow(10, l)) - qtc, -3, 4));
    return { alfa: a, vb: m.Vas / a * 1000 / (o.vypln || 1), fc: m.fs * Math.sqrt(1 + a) };
  }

  /** Součinitele jmenovatele 4. řádu bassreflexu (Small; ztráty jen QL). */
  function soucinitele(h, alfa, QT, QL) {
    const s = Math.sqrt(h), l = kladne(QL) ? 1 / QL : 0;
    return { a1: (h + QT * l) / (s * QT), a2: ((1 + alfa + h * h) * QT + h * l) / (h * QT), a3: (1 + h * QT * l) / (s * QT) };
  }

  /**
   * Naladění bassreflexu s plochou charakteristikou pro dané Qts a QL.
   * |G|² = 1 / (1 + A3 x² + A2 x⁴ + A1 x⁶ + x⁸), x = f0/f;  B4: A1 = A2 = A3 = 0;  QB3: A2 = A3 = 0, A1 > 0;  C4: Čebyšev se zvlněním e.
   */
  function naladeni(QT, QL) {
    if (!(QT > 0.1 && QT < 1.2)) return null;
    const a13 = (h) => soucinitele(h, 0, QT, QL), l = kladne(QL) ? 1 / QL : 0;
    const zAlfa = (h, a2) => (a2 * h * QT - h * l) / QT - 1 - h * h;
    const qb3 = () => {   // A3 = 0 → a2 = a3²/2; A2 = 0 → a2² + 2 = 2 a1 a3
      const g = (h) => { const { a1, a3 } = a13(h), a2 = a3 * a3 / 2; return a2 * a2 + 2 - 2 * a1 * a3; };
      const h = pulit(g, 0.05, 30), { a1, a3 } = a13(h), a2 = a3 * a3 / 2;
      return { h, a1, a2, a3, A1: a1 * a1 - 2 * a2, A2: 0, A3: 0 };
    };
    let R = qb3(), typ = 'QB3', zvlneni = 0;
    if (Math.abs(R.A1) < 2e-3) typ = 'B4';
    else if (R.A1 < 0) {
      typ = 'C4';
      // neznámé h a e; z podmínek A1, A3 plyne h (vnitřní půlení), z A2 plyne e
      const A = (e) => ({ A1: -2 * Math.pow(e, 0.25), A2: 1.25 * Math.sqrt(e), A3: -0.25 * Math.pow(e, 0.75) });
      const hz = (e) => { const { A1, A3 } = A(e), g = (h) => { const { a1, a3 } = a13(h); return a1 * a1 - a3 * a3 + A3 - A1; }; return pulit(g, 0.05, 5); };
      const g = (e) => { const h = hz(e), { a1, a3 } = a13(h), { A2, A3 } = A(e), a2 = (a3 * a3 - A3) / 2; return a2 * a2 + 2 - 2 * a1 * a3 - A2; };
      let e0 = 1e-9, ge = g(e0), e1 = null; for (let L = -9; L < 1.8; L += 0.05) { const e = Math.pow(10, L), v = g(e); if ((v > 0) !== (ge > 0)) { e1 = e; break; } e0 = e; ge = v; }
      if (e1 === null) return null;
      const e = pulit(g, e0, e1), h = hz(e), { a1, a3 } = a13(h), q = A(e), eps = e / 64;       // eps = ε²/(1+ε²)
      R = { h, a1, a3, a2: (a3 * a3 - q.A3) / 2, A1: q.A1, A2: q.A2, A3: q.A3 };
      zvlneni = eps < 1 ? -10 * Math.log10(1 - eps) : Infinity;
    }
    const alfa = zAlfa(R.h, R.a2); if (!(alfa > 0)) return null;
    // mezní kmitočet vůči f0 = fs·√h: x⁸ + A1 x⁶ + A2 x⁴ + A3 x² = 1, první průchod shora (malé x)
    const F = (x) => Math.pow(x, 8) + R.A1 * Math.pow(x, 6) + R.A2 * Math.pow(x, 4) + R.A3 * x * x - 1; let x = 0.2; while (F(x) < 0 && x < 6) x += 0.01; x = pulit(F, x - 0.01, x);
    return { typ, h: R.h, alfa, f3: Math.sqrt(R.h) / x, zvlneni };
  }

  /** Ladění pro pevně daný objem: nejnižší f3 při převýšení nejvýš `mezDb`. */
  function najdiFb(m, N, vz, mezDb = 0.5) {
    let nej = null;
    for (let h = 0.35; h <= 2.2; h += 0.01) { const S = soustava(m, Object.assign({}, N, { eq: null, fb: m.fs * h, typ: N.typ === 'pasivni' ? 'pasivni' : 'reflex' }), vz), M = meze(S); if (M.spicka <= mezDb && isFinite(M.f3) && (!nej || M.f3 < nej.f3 - 1e-6)) nej = { fb: m.fs * h, f3: M.f3, spicka: M.spicka }; }
    return nej;
  }

  /**
   * Pásmová propust 4. řádu, souměrné naladění (Dickason; vzorce shodně Audio Judgement a AJ Design):
   * s = 0,7 beze zvlnění, 0,6 ≈ 0,35 dB, 0,5 ≈ 1,25 dB; qbp = činitel jakosti měniče v zadní komoře (vyšší = výš a hlasitěji).
   */
  function naladeniPasmove(QT, s = 0.7, qbp = 0.7) { return qbp > QT * 1.02 && QT > 0 ? { vb: 1 / (Math.pow(qbp / QT, 2) - 1), vp: Math.pow(2 * s * QT, 2), h: qbp / QT } : null; }

  /* ============================================================ nátrubek ============================================================ */
  // koncové opravy v násobcích ekvivalentního poloměru √(S/π): příruba 0,8488, volný konec 0,6132 (Leach, ECE 4445)
  const KONCE = { priruba: { nazev: 'jeden konec v čele, druhý volný', k: 0.8488 + 0.6132 }, volny: { nazev: 'oba konce volné', k: 2 * 0.6132 }, dve: { nazev: 'oba konce v desce (trychtýř na vnitřním konci)', k: 2 * 0.8488 }, sterbina: { nazev: 'štěrbina u dna (odhad zrcadlením)', k: 0.8488 + 0.6132 * Math.SQRT2 } };
  /** Délka nátrubku (m) pro ladění fb; sp1 = plocha jednoho (m²), n = počet, Vab (m³). */
  function delkaNatrubku(fb, Vab, sp1, n, k, vz) { return Math.pow(vz.c / (2 * PI * fb), 2) * sp1 * n / Vab - k * Math.sqrt(sp1 / PI); }
  function ladeniNatrubku(L, Vab, sp1, n, k, vz) { return vz.c / (2 * PI) * Math.sqrt(sp1 * n / (Vab * (L + k * Math.sqrt(sp1 / PI)))); }
  /** Nejmenší plocha nátrubku podle Smalla (m²): Sv ≥ 0,8·fb·Vd. */
  const plochaSmall = (fb, Vd) => 0.8 * fb * Vd;
  /** První podélná rezonance nátrubku (půlvlna na délce i s koncovými opravami). */
  const rezonanceNatrubku = (L, sp1, k, vz) => vz.c / (2 * (L + k * Math.sqrt(sp1 / PI)));

  /** Stojaté vlny v kvádru (vnitřní rozměry mm) do fmax. */
  function stojateVlny(w, h, d, fmax, vz) {
    const o = [], a = [w, h, d].map((x) => vz.c / 2 / (x / 1000));
    for (let i = 0; i * a[0] <= fmax; i++) for (let j = 0; j * a[1] <= fmax; j++) for (let k = 0; k * a[2] <= fmax; k++) { if (!(i + j + k)) continue; const f = Math.hypot(i * a[0], j * a[1], k * a[2]); if (f <= fmax) o.push({ f, n: [i, j, k], druh: (i > 0) + (j > 0) + (k > 0) }); }
    return o.sort((p, q) => p.f - q.f);
  }

  /** Základní kmitočet podepřené desky (Hz): rozměry a, b (mm), tloušťka (mm), E (GPa), ρ (kg/m³). */
  const deskaHz = (a, b, t, E, ro) => PI / 2 * Math.sqrt(E * 1e9 * Math.pow(t / 1000, 2) / (12 * (1 - 0.09) * ro)) * (1e6 / (a * a) + 1e6 / (b * b));

  /* ============================================================ měření vlastního reproduktoru ============================================================ */
  /** Z impedanční křivky volného měniče: Re, fs, Zmax a kmitočty f1 < fs < f2, kde |Z| = √(Re·Zmax). */
  function zImpedance({ re, fs, zmax, f1, f2 }) {
    if (![re, fs, zmax, f1, f2].every(kladne) || zmax <= re || !(f1 < fs && fs < f2)) return null;
    const r0 = zmax / re, qms = fs * Math.sqrt(r0) / (f2 - f1), qes = qms / (r0 - 1);
    return { qms, qes, qts: qms * qes / (qms + qes), soumer: Math.sqrt(f1 * f2) / fs };
  }
  /** Vas metodou přidané hmoty: gramy na membráně sníží rezonanci z fs na f. */
  function vasHmotou({ fs, fm, hmota, sd }, vz = vzduch()) {
    if (![fs, fm, hmota, sd].every(kladne) || fm >= fs) return null;
    const M = hmota / 1000 / (Math.pow(fs / fm, 2) - 1), C = 1 / (Math.pow(2 * PI * fs, 2) * M), S = sd / 1e4;
    return { mms: M * 1000, vas: vz.rho * vz.c * vz.c * S * S * C * 1000 };
  }

  /** Přečte parametry z vloženého textu datového listu (Fs = 38 Hz, Vas 1,13 ft³, Sd 0.0137 m²…). Vrací jen to, co našel. */
  function zTextu(text) {
    const t = String(text || '').replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/(\d),(?=\d{3}\.\d)/g, '$1').replace(/(\d),(\d)/g, '$1.$2').replace(/[−–]/g, '-').replace(/([a-z])[_-](?=(?:[mte]s|as|max|nom|dc|[sde])(?![a-z]))/gi, '$1'), o = {};   // V_as, X-max → Vas, Xmax
    const VZ = [['fs', 'f\\s?s|f\\s?0|resonan[ct][a-zíy]*(?:\\s+frequency)?|rezonanční\\s+kmitočet', '(m?hz)?'], ['qms', 'q\\s?ms', ''], ['qes', 'q\\s?es', ''], ['qts', 'q\\s?ts', ''],
      ['vas', 'v\\s?as', '(l(?:itr\\w*|iter\\w*)?|dm3|dm³|m3|m³|cu\\.?\\s?ft\\.?|ft3|ft³|cu\\.?\\s?in\\.?|in3|in³)?'], ['sd', 's\\s?d', '(cm2|cm²|m2|m²|mm2|mm²|in2|in²)?'], ['re', 'r\\s?e|r\\s?dc|dcr?', '(ohm\\w*|Ω|Ω)?'], ['le', 'l\\s?e(?:\\s?@?\\s?1\\s?khz)?', '(mh|µh|μh|uh)?'],
      ['xmax', 'x\\s?max', '(mm|cm|in)?'], ['pmax', 'p\\s?e|p\\s?max|p\\s?nom|rated\\s+power|rms\\s+power|power(?:\\s+handling)?|zatížitelnost', '(w)?'], ['z', 'z\\s?nom|z\\s?n|nominal\\s+impedance|(?:jmenovitá\\s+)?impedance|z', '(ohm\\w*|Ω|Ω)?']];
    for (const [k, jm, jed] of VZ) {
      const m = t.match(new RegExp('(?:^|[^\\p{L}\\d])(?:' + jm + ')(?![\\p{L}])[)\\]]?\\s*(?:[([]([^)\\]]*)[)\\]])?\\s*[:=]?\\s*(?:±|\\+\\/?-)?\\s*(?:\\d\\s*[x×]\\s*)?(\\d+(?:\\.\\d+)?)\\s*' + jed, 'iu')); if (!m) continue;
      let v = +m[2]; const j = (m[3] || m[1] || '').trim().toLowerCase();   // jednotka za číslem, jinak v závorce za názvem: Vas (ft³) 1,13
      if (k === 'vas') { if (/ft/.test(j)) v *= 28.3168466; else if (/^in|^cu\.?\s?in/.test(j)) v *= 0.0163871; else if (/^m/.test(j)) v *= 1000; }
      if (k === 'sd') { if (/^m[2²]/.test(j) || (!/^[cmi]/.test(j) && v < 1)) v *= 1e4; else if (/^mm/.test(j)) v /= 100; else if (/^in/.test(j)) v *= 6.4516; }
      if (k === 'le' && /^[µμu]h/.test(j)) v /= 1000; if (k === 'pmax' && /\.\d{3}$/.test(m[2])) v *= 1000;   // 1,000 W
      if (k === 'xmax') { if (j === 'cm') v *= 10; else if (j === 'in') v *= 25.4; }
      if (v > 0) o[k] = +v.toPrecision(5);
    }
    return o;
  }

  /* ============================================================ výhybka ============================================================ */
  const TYPY_VYH = { bw1: { nazev: '1. řád (6 dB/okt.)', p: [1, 1] }, bw2: { nazev: 'Butterworth 2. řádu (12 dB/okt.)', p: [1, Math.SQRT2, 1] }, lr2: { nazev: 'Linkwitz–Riley 2. řádu (12 dB/okt.)', p: [1, 2, 1] },
    bw3: { nazev: 'Butterworth 3. řádu (18 dB/okt.)', p: [1, 2, 2, 1] }, lr4: { nazev: 'Linkwitz–Riley 4. řádu (24 dB/okt.)', p: [1, 2 * Math.SQRT2, 4, 2 * Math.SQRT2, 1] } };
  /** Normované prvky příčkového článku od zdroje k zátěži (řetězový zlomek polynomu, zdroj bez odporu, zátěž 1 Ω). */
  function prvkyClanku(p) {
    const n = p.length - 1; let A = p.filter((_, i) => i % 2 === 0), B = p.filter((_, i) => i % 2 === 1); const g = [];   // A = členy s^n, s^(n-2)…; B = s^(n-1)…
    for (let i = 0; i < n; i++) { const q = A[0] / B[0]; g.push(q); const Z = A.slice(1).map((x, j) => x - q * (B[j + 1] || 0)); A = B; B = Z; }
    return g.reverse();
  }
  /** Součástky výhybky: f Hz, R zátěže Ω. Vrací pole {druh 'L'|'C', kde 'serie'|'paralelne', h (H nebo F)}. */
  function vyhybka(typ, cast, f, R) {
    const g = prvkyClanku(TYPY_VYH[typ].p), w = 2 * PI * f, lp = cast === 'dolni', n = g.length;
    return g.map((x, i) => { const serie = i % 2 === 0;   // první prvek u zdroje je vždy podélný
      return lp ? (serie ? { druh: 'L', kde: 'serie', h: x * R / w } : { druh: 'C', kde: 'paralelne', h: x / (w * R) }) : (serie ? { druh: 'C', kde: 'serie', h: 1 / (x * w * R) } : { druh: 'L', kde: 'paralelne', h: R / (x * w) }); });
  }
  /** Přenos příčkového článku do komplexní zátěže Z(f); rL = stejnosměrný odpor cívek (Ω). */
  function prenosClanku(prvky, f, Zz, rL = 0) {
    const w = 2 * PI * f; let Z = Zz, H = [1, 0];
    for (let i = prvky.length - 1; i >= 0; i--) { const p = prvky[i], X = p.druh === 'L' ? [p.kde === 'serie' ? rL : 0, w * p.h] : [0, -1 / (w * p.h)]; if (p.kde === 'paralelne') Z = kPar(Z, X); else { const T = kPlus(Z, X); H = kKrat(H, kDel(Z, T)); Z = T; } }
    return { H, Z };
  }
  /** Zobelův článek: vyrovná indukčnost cívky; Rz ≈ 1,25·Re, C = Le/Rz². */
  const zobel = (re, leMh) => ({ r: 1.25 * re, c: leMh / 1000 / Math.pow(1.25 * re, 2) });
  /** Útlumový článek (L-pad) o `utlum` dB při zachování zátěže R. */
  function lpad(R, utlum) { const k = Math.pow(10, -Math.abs(utlum) / 20); return utlum ? { rs: R * (1 - k), rp: R * k / (1 - k) } : { rs: 0, rp: Infinity }; }
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2, 10];
  function vyrabena(x) { const e = Math.floor(Math.log10(x)), z = Math.pow(10, e); let n = E12[0]; for (const q of E12) if (Math.abs(Math.log(x / z / q)) < Math.abs(Math.log(x / z / n))) n = q; return n * z; }

  const API = { vzduch, pulit, doplnQ, menic, rozdel, skupina, pasmoEQ, prenosLT, filtry, naladeniPasmove, soustava, bod, velicinyBodu, krivky, rada, meze, souhrn, pRef, filtrHP, objemProQtc, soucinitele, naladeni, najdiFb,
    KONCE, delkaNatrubku, ladeniNatrubku, plochaSmall, rezonanceNatrubku, stojateVlny, deskaHz, zImpedance, vasHmotou, zTextu, TYPY_VYH, prvkyClanku, vyhybka, prenosClanku, zobel, lpad, vyrabena,
    K: { plus: kPlus, krat: kKrat, del: kDel, abs: kAbs, par: kPar, inv: kInv, minus: kMinus }, db, kladne };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.REPRO = API;
})();
