/* ============================================================
   Hodinový stroj – geometrie (bez DOM, běží i v node).
   Souřadnice v mm, y nahoru; mnohoúhelníky jsou pole bodů [x, y].
   Kreslí se, vyřezává i měří pořád TATÁŽ geometrie: animace, šablony a kontroly berou obrysy odsud.

   par(z, n, m, o)      – cykloidní ozubení kolo + pastorek (hlavy epicykloidy, paty radiální)
   krok(o)              – krokové kolo + kotva (Grahamův klidový / zpětný krok), stav(t, T)
   mezeraParu, prunikKroku – měření vůle a průniku skutečných obrysů
   odsad, koloOdsad, zubOdsad, volnostParu – tytéž obrysy s výrobními chybami a jejich vůle
   vyrezy, zaobli, obrysPole – odlehčení kol, zaoblení rohů, obrys platiny z pole vzdáleností
   ============================================================ */
(function () {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI, ST = PI / 180;
  const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const otoc = (b, a) => { const c = Math.cos(a), s = Math.sin(a); return b.map(([x, y]) => [x * c - y * s, x * s + y * c]); };
  const posun = (b, dx, dy) => b.map(([x, y]) => [x + dx, y + dy]);
  const plocha = b => { let s = 0; for (let i = 0; i < b.length; i++) { const p = b[i], q = b[(i + 1) % b.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
  const kruh = (r, n = 64, x = 0, y = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(TAU * i / n), y + r * Math.sin(TAU * i / n)]);
  const uvnitr = (q, b) => { let v = false; for (let i = 0, j = b.length - 1; i < b.length; j = i++) { const a = b[i], c = b[j]; if ((a[1] > q[1]) !== (c[1] > q[1]) && q[0] < (c[0] - a[0]) * (q[1] - a[1]) / (c[1] - a[1]) + a[0]) v = !v; } return v; };
  function odUsecky(q, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], d2 = dx * dx + dy * dy, t = d2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / d2)) : 0; return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); }
  const odObrysu = (q, b) => { let d = Infinity; for (let i = 0; i < b.length; i++) d = Math.min(d, odUsecky(q, b[i], b[(i + 1) % b.length])); return d; };
  /** Zahustí obrys tak, aby žádná hrana nebyla delší než krok. */
  function zahusti(b, krok) { const v = []; for (let i = 0; i < b.length; i++) { const p = b[i], q = b[(i + 1) % b.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / krok)); for (let k = 0; k < n; k++) v.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); } return v; }
  /** Zaoblí rohy: r = číslo nebo pole poloměrů pro jednotlivé body (0 = ostrý roh). */
  function zaobli(b, r) {
    const v = [], n = b.length;
    for (let i = 0; i < n; i++) {
      const A = b[(i + n - 1) % n], B = b[i], C = b[(i + 1) % n]; let R = Array.isArray(r) ? r[i] || 0 : r;
      const u = [A[0] - B[0], A[1] - B[1]], w = [C[0] - B[0], C[1] - B[1]], lu = Math.hypot(...u), lw = Math.hypot(...w);
      if (!R || lu < 1e-9 || lw < 1e-9) { v.push(B); continue; }
      u[0] /= lu; u[1] /= lu; w[0] /= lw; w[1] /= lw;
      const uhel = Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1]))); if (uhel > PI - 0.02 || uhel < 0.02) { v.push(B); continue; }
      let t = R / Math.tan(uhel / 2); const tm = 0.48 * Math.min(lu, lw); if (t > tm) { t = tm; R = t * Math.tan(uhel / 2); }
      const s = R / Math.sin(uhel / 2), bx = u[0] + w[0], by = u[1] + w[1], bl = Math.hypot(bx, by), S = [B[0] + bx / bl * s, B[1] + by / bl * s];
      const a0 = Math.atan2(B[1] + u[1] * t - S[1], B[0] + u[0] * t - S[0]); let a1 = Math.atan2(B[1] + w[1] * t - S[1], B[0] + w[0] * t - S[0]) - a0; while (a1 > PI) a1 -= TAU; while (a1 < -PI) a1 += TAU;
      const k = Math.max(3, Math.ceil(Math.abs(a1) * Math.sqrt(R) * 3)); for (let j = 0; j <= k; j++) v.push([S[0] + R * Math.cos(a0 + a1 * j / k), S[1] + R * Math.sin(a0 + a1 * j / k)]);
    }
    return v;
  }

  /* ============================================================ cykloidní ozubení ============================================================
     Hlavu zubu kreslí bod kružnice o poloměru ro valící se po roztečné kružnici (epicykloida), patu protikusu tatáž kružnice uvnitř jeho roztečné
     kružnice. Když je ro polovina roztečného poloměru protikusu, je pata přímka do středu. Dvojice je tak přesně sdružená (stálý převod). */
  function epi(r, ro, R) {   // úhel, o který se bok na poloměru R odkloní od začátku na roztečné kružnici
    const s = r + ro, c = (s * s + ro * ro - R * R) / (2 * s * ro), u = Math.acos(Math.max(-1, Math.min(1, c)));   // u = natočení valící se kružnice kolem svého středu
    const t = u * ro / r, x = s * Math.cos(t) - ro * Math.cos(t + u), y = s * Math.sin(t) - ro * Math.sin(t + u);
    return { a: Math.atan2(y, x), u };
  }
  /** Největší výška hlavy, při které zbude na špičce plocha aspoň `spicka` mm. */
  function vyskaHlavy(r, ro, s, spicka, max) {
    let a = 0, b = Math.min(max, 1.95 * ro); const sirka = h => 2 * (r + h) * (s / (2 * r) - epi(r, ro, r + h).a);
    if (sirka(b) >= spicka) return b;
    for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (sirka(c) >= spicka) a = c; else b = c; }
    return a;
  }
  function obrysKola(k) {   // k = {z, r, ro, s, ha, hf, frez}
    const { z, r, ro, s } = k, ra = r + k.ha, rf = r - k.hf, half = s / (2 * r), p = TAU / z, g = p / 2 - half;   // g = půlka mezery (pata je radiální → stejný úhel až dolů)
    let q = Math.min(k.frez / 2, rf * Math.sin(g) / (1 - Math.sin(g))); if (!(q > 0)) q = 0.01;
    const sm = Math.asin(q / (rf + q)), rt = Math.sqrt((rf + q) ** 2 - q * q), bok = [];   // zaoblení paty: kružnice q tečná k boku i k patní kružnici
    // pravý bok zubu 0 (úhel −half) od paty nahoru
    const nf = 5, S = pol(rf + q, -half - sm);
    for (let i = 0; i <= nf; i++) { const a0 = Math.atan2(Math.sin(half + sm), -Math.cos(half + sm)), a1 = -half + PI / 2; let d = a1 - a0; while (d > PI) d -= TAU; while (d < -PI) d += TAU; const a = a0 + d * i / nf; bok.push([S[0] + q * Math.cos(a), S[1] + q * Math.sin(a)]); }
    if (rt < r) for (let i = 1; i <= 4; i++) bok.push(pol(rt + (r - rt) * i / 4, -half));
    const nh = 14; for (let i = 1; i <= nh; i++) { const R = r + k.ha * (i / nh) ** 1.6; bok.push(pol(R, -half + epi(r, ro, R).a)); }
    const zub = bok.concat(bok.slice().reverse().map(([x, y]) => [x, -y])), b = [], dno = g - sm;
    for (let i = 0; i < z; i++) { for (const q of otoc(zub, i * p)) { const u = b[b.length - 1]; if (!u || Math.hypot(q[0] - u[0], q[1] - u[1]) > 1e-6) b.push(q); } if (dno > 0.02) for (let j = 1; j < 3; j++) b.push(pol(rf, i * p + half + sm + 2 * dno * j / 3)); }
    if (Math.hypot(b[0][0] - b[b.length - 1][0], b[0][1] - b[b.length - 1][1]) < 1e-6) b.pop();   // paty sousedních zubů na sebe mohou přesně navazovat
    // půlka tloušťky zubu (úhel) jako funkce poloměru – pro měření vůle
    const prof = zub.slice(nf, bok.length).map(([x, y]) => [Math.hypot(x, y), -Math.atan2(y, x)]);
    return { b, zub, prof, ra, rf, rt, q, mezera: 2 * rf * Math.sin(g), dnoMezery: 2 * q };
  }
  /** Dvojice kolo–pastorek. o = {vule (obvodová, mm), podil (tloušťka zubu pastorku / rozteč), frez (Ø frézy, mm)}. */
  function par(z, n, m, o = {}) {
    const vule = o.vule ?? 0.3, frez = o.frez ?? 3, podil = o.podil ?? 0.42, R = z * m / 2, r = n * m / 2, p = PI * m, spicka = Math.max(0.4, 0.16 * m);
    const sp = podil * p, sk = p - sp - vule, roK = r / 2, roP = R / 2;   // hlava kola se valí s kružnicí pastorku a naopak
    const haK = vyskaHlavy(R, roK, sk, spicka, 1.6 * m), haP = vyskaHlavy(r, roP, sp, spicka, 1.1 * m), c = Math.max(0.3, 0.22 * m);
    const kolo = Object.assign({ z, m, r: R, ro: roK, s: sk, ha: haK, hf: haP + c, frez }, {}), past = { z: n, m, r, ro: roP, s: sp, ha: haP, hf: haK + c, frez };
    Object.assign(kolo, obrysKola(kolo)); Object.assign(past, obrysKola(past));
    // součinitel záběru: dráha záběru leží na obou valících se kružnicích
    const u1 = epi(R, roK, kolo.ra).u * roK / r, u2 = epi(r, roP, past.ra).u * roP / r, zaber = (u1 + u2) / (TAU / n);
    return { z, n, m, kolo, past, a: R + r, vule, zaber, c };
  }
  const pulka = (k, R) => { const f = k.prof; if (R <= f[0][0]) return f[0][1]; if (R > f[f.length - 1][0]) return null; for (let i = 1; i < f.length; i++) if (R <= f[i][0]) { const [a, x] = f[i - 1], [b, y] = f[i]; return b - a < 1e-9 ? y : x + (y - x) * (R - a) / (b - a); } return null; };
  /** Natočení hnaného kola při natočení hnacího fi1 (kladné = proti směru hodin); chi = směr od hnacího k hnanému, smer1 = smysl otáčení hnacího.
      Hnané kolo se opírá o hnací (vůle je celá na odvrácené straně). */
  function natoceniHnaneho(z1, z2, fi1, chi, smer1, vule, r2) { return chi + PI + PI / z2 - (z1 / z2) * (fi1 - chi) + smer1 * (vule / 2) / r2; }
  /** Vůle dvojice na hnací a odvrácené straně zubů (mm na obvodu; záporná = průnik) při natočení f1, f2. Měří se obrys proti obrysu oběma směry. */
  function mezeraParu(A, B, a, f1, f2, chi = 0, hustota = 0.12) {
    const vys = { plus: Infinity, minus: Infinity, hlava: Infinity };
    const mer = (X, Y, fx, fy, smer) => {   // body obrysu X v soustavě kola Y
      const bx = X._h && X._hk === hustota ? X._h : (X._hk = hustota, X._h = (() => { const z = zahusti(X.zub, hustota); z.length -= Math.ceil(Math.hypot(X.zub[0][0] - X.zub[X.zub.length - 1][0], X.zub[0][1] - X.zub[X.zub.length - 1][1]) / hustota) - 1; return z; })());
      const px = TAU / X.z, py = TAU / Y.z, k0 = Math.round((smer - fx) / px);
      for (let k = k0 - 2; k <= k0 + 2; k++) {
        const c = Math.cos(fx + k * px), s = Math.sin(fx + k * px);
        for (const [x, y] of bx) {
          const X1 = x * c - y * s - a * Math.cos(smer), Y1 = x * s + y * c - a * Math.sin(smer), R = Math.hypot(X1, Y1); if (R > Y.ra) continue;
          if (R < Y.rt) { vys.hlava = Math.min(vys.hlava, R - Y.rf); if (R < Y.rf) continue; }
          const h = pulka(Y, R); if (h == null) continue;
          let u = Math.atan2(Y1, X1) - fy - py / 2; u -= Math.round(u / py) * py;   // odchylka od středu nejbližší mezery
          const g = py / 2 - h; vys.plus = Math.min(vys.plus, (g - u) * R); vys.minus = Math.min(vys.minus, (g + u) * R);   // plus = o kolik se hnané kolo smí pootočit po směru hodin
        }
      }
    };
    mer(A, B, f1, f2, chi); mer(B, A, f2, f1, chi + PI);
    return vys;
  }
  /** Projede záběr po jedné rozteči hnacího kola (nebo celou otáčku) a změří vůle a stálost převodu. */
  function merZaber(P, hnaciKolo = true, kroku = 40, rozteci = 1) {
    const A = hnaciKolo ? P.kolo : P.past, B = hnaciKolo ? P.past : P.kolo; let mn = Infinity, hl = Infinity, op = Infinity, mx = -Infinity, vMin = Infinity, vMax = -Infinity;
    for (let i = 0; i < kroku; i++) {
      const f1 = TAU / A.z * rozteci * i / kroku, f2 = natoceniHnaneho(A.z, B.z, f1, 0, 1, P.vule, B.r), v = mezeraParu(A, B, P.a, f1, f2);
      mn = Math.min(mn, v.plus, v.minus); hl = Math.min(hl, v.hlava);
      const dotyk = Math.min(v.plus, v.minus), druha = Math.max(v.plus, v.minus); op = Math.min(op, druha); mx = Math.max(mx, dotyk); vMin = Math.min(vMin, dotyk); vMax = Math.max(vMax, dotyk);
    }
    return { min: mn, dotykMax: mx, chybaPrevodu: (vMax - vMin) / B.r / ST, zadni: op, hlava: hl };
  }

  /* ============================================================ odlehčení kol ============================================================ */
  function vyrezy(rNaboj, rVenec, ramen, sirka, zaob) {
    const v = []; if (ramen < 2 || rVenec - rNaboj < 8) return v;
    let q = Math.min(zaob, (rVenec - rNaboj) / 4); const h = sirka / 2 + q; rNaboj = Math.max(rNaboj, h / Math.sin(Math.max(0.05, PI / ramen - 0.12)) - q); if (rVenec - rNaboj < 8) return v;   // u víc ramen se náboj zvětší, aby se mezi ně výřez vešel
    const r0 = rNaboj + q, r1 = rVenec - q, p = TAU / ramen;
    const a0 = Math.asin(Math.min(1, h / r0)), a1 = Math.asin(Math.min(1, h / r1)); if (p - 2 * a0 < 0.15 || p - 2 * a1 < 0.15) return v;
    const obl = (S, u0, u1, n) => Array.from({ length: n + 1 }, (_, i) => [S[0] + q * Math.cos(u0 + (u1 - u0) * i / n), S[1] + q * Math.sin(u0 + (u1 - u0) * i / n)]);
    for (let k = 0; k < ramen; k++) {
      const b = [], n1 = Math.max(4, Math.ceil((p - 2 * a1) * r1 / 3)), n0 = Math.max(3, Math.ceil((p - 2 * a0) * r0 / 3));
      b.push(...obl(pol(r1, a1), -PI / 2, a1, 5)); for (let i = 1; i < n1; i++) b.push(pol(rVenec, a1 + (p - 2 * a1) * i / n1));
      b.push(...obl(pol(r1, p - a1), p - a1, p + PI / 2, 5));
      b.push(...obl(pol(r0, p - a0), p + PI / 2, p - a0 + PI, 5)); for (let i = 1; i < n0; i++) b.push(pol(rNaboj, p - a0 - (p - 2 * a0) * i / n0));
      b.push(...obl(pol(r0, a0), a0 + PI, 1.5 * PI, 5));
      v.push(otoc(b, k * p));
    }
    return v;
  }

  /* ============================================================ krok ============================================================
     Krokové kolo se točí po směru hodin, střed E = (0, 0); osa kotvy P = (0, D). Úhel psi = poloha na kole od svislice po směru hodin.
     alfa = natočení kotvy, kladné po směru hodin (levé rameno nahoru). Vstupní čelist je vlevo, výstupní vpravo.
     Zub dopadne na vstup v psiA, projde silou šířku w, spadne o volný pád a chytí ho výstup v psiB = psiA + (m + ½) rozteče. */
  function krok(o) {
    const { N, R } = o, druh = o.druh || 'graham', p = TAU / N, m = o.rozpeti, gam = (m + 0.5) * p / 2, D = R / Math.cos(gam);
    const plos = o.plocha / R, pad = o.pad * ST, w = p / 2 - pad - plos, A = o.amplituda * ST, lam = o.zdvih * ST, zam = druh === 'graham' ? o.zamek * ST : 0;
    const a = (lam - zam) / 2, b = (lam + zam) / 2, psiA = -gam - w / 2, psiB = gam - w / 2;
    const bod = psi => [R * Math.sin(psi), R * Math.cos(psi)], ro = psi => Math.sqrt(R * R + D * D - 2 * R * D * Math.cos(psi)), be = psi => Math.atan2(R * Math.sin(psi), D - R * Math.cos(psi));
    const kP = (r, u) => [r * Math.sin(u), -r * Math.cos(u)];   // polární → kartézské v soustavě kotvy (počátek P, u = 0 dolů, + vpravo)
    const vKotve = (psi, al) => kP(ro(psi), be(psi) + al);
    // silová plocha: přímka v soustavě kotvy mezi dotykem na začátku a na konci impulsu (vstup: alfa roste −a → +b, výstup: klesá +a → −b; zpětný krok a = b)
    const V1 = vKotve(psiA, -a), V2 = vKotve(psiA + w, b), X1 = vKotve(psiB, a), X2 = vKotve(psiB + w, -b);
    const strana = (L1, L2, q) => (L2[0] - L1[0]) * (q[1] - L1[1]) - (L2[1] - L1[1]) * (q[0] - L1[0]);
    function naPrimce(L1, L2, al, od, do_) { let x = od, y = do_, f = strana(L1, L2, vKotve(x, al)); if (f * strana(L1, L2, vKotve(y, al)) > 0) return null; for (let i = 0; i < 46; i++) { const c = (x + y) / 2, g = strana(L1, L2, vKotve(c, al)); if ((g > 0) === (f > 0)) x = c; else y = c; } return (x + y) / 2; }
    const zpet = 0.8 * p;
    /** Poloha špičky na vstupní / výstupní čelisti (relativně k dopadu) při natočení kotvy al; null = zub je volný. */
    function vstup(al) { if (al > b) return null; if (druh === 'graham' && al < -a) return 0; if (al >= b) return w; const x = naPrimce(V1, V2, al, druh === 'graham' ? psiA : psiA - zpet, psiA + w); return x == null ? (al > 0 ? w : 0) : x - psiA; }
    function vystup(al) { if (al < -b) return null; if (druh === 'graham' && al > a) return 0; if (al <= -b) return w; const x = naPrimce(X1, X2, al, druh === 'graham' ? psiB : psiB - zpet, psiB + w); return x == null ? (al < 0 ? w : 0) : x - psiB; }
    // konce ploch: u klidového kroku klidová hrana, u zpětného prodloužení plochy pro ráz při plné výchylce
    const Am = A + 0.6 * ST; let V0 = V1, X0 = X1;
    if (druh !== 'graham') { const x = vstup(-Am), y = vystup(Am); V0 = vKotve(psiA + x, -Am); X0 = vKotve(psiB + y, Am); }
    // hloubka, do které čelist zajede mezi zuby
    const hl = (q, al) => { const c = Math.cos(al), s = Math.sin(al); return R - Math.hypot(q[0] * c + q[1] * s, -q[0] * s + q[1] * c + D); };
    const hloubka = Math.max(hl(V2, -A), hl(X2, A), hl(V0, -A), hl(X0, A)), vz = hloubka + Math.max(1.8, 0.03 * R), Rf = R - vz;
    // zub: vedoucí roh na poloměru R; klidový krok má čelo podříznuté (dotýká se jen špička), zpětný ho má skloněné dozadu
    const u = (druh === 'graham' ? 1 : -1) * o.sklon * ST, naR = (tg) => { let x = 0, y = vz * 3; for (let i = 0; i < 50; i++) { const h = (x + y) / 2; if (Math.hypot(h * tg, R - h) > Rf) x = h; else y = h; } return [-x * tg, R - x]; };
    const celo = naR(Math.tan(u)), psi = q => Math.atan2(q[0], q[1]), psC = psi(celo), sirZ = 0.46 * p, zada = psC - sirZ, zub = [], qr = Math.min(o.frez / 2, 0.3 * (p - sirZ) * Rf);
    const bk = (r, x) => [r * Math.sin(x), r * Math.cos(x)], obrys = [], rad = [];
    for (let i = 0; i < N; i++) { const f = i * p; for (const [q, z] of [[bk(Rf, zada), qr], [bk(R, -plos), 0], [bk(R, 0), 0], [bk(Rf, psC), qr]]) { const c = Math.cos(f), s = Math.sin(f); obrys.push([q[0] * c + q[1] * s, -q[0] * s + q[1] * c]); rad.push(z); } }
    const zub4 = [bk(Rf, zada), bk(R, -plos), bk(R, 0), bk(Rf, psC)];   // zub 0: záda, špička, čelo (bez zaoblení paty)
    const kolo = zaobli(obrys, rad).reverse(), nb = kolo.length / N;   // proti směru hodin
    // kotva
    const zdv = Math.max(ro(psiB + w), ro(psiA)) * Math.sin(A) + 1.8, Rin = R + zdv, rs = o.naboj, na = (q) => Math.atan2(q[0], -q[1]);
    const oblouk = (r, u0, smer) => { const v = []; let x = u0; for (let i = 0; i < 4000; i++) { const q = kP(r, x); v.push(q); if (Math.hypot(q[0], q[1] + D) >= Rin) break; x += smer * 0.35 / r; } return v; };
    const levVen = oblouk(Math.hypot(...V0), na(V0), -1), levVnit = oblouk(Math.hypot(...V2), na(V2), -1), prVnit = oblouk(Math.hypot(...X0), na(X0), 1), prVen = oblouk(Math.hypot(...X2), na(X2), 1);
    const trojbod = (A1, B1, C1, n) => {   // oblouk kružnice A → B → C
      const [ax, ay] = A1, [bx, by] = B1, [cx, cy] = C1, d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); if (Math.abs(d) < 1e-9) return [A1, B1, C1];
      const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy, S = [(a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d, (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d], r = Math.hypot(ax - S[0], ay - S[1]);
      const f0 = Math.atan2(ay - S[1], ax - S[0]), md = x => ((x % TAU) + TAU) % TAU, s1 = md(Math.atan2(cy - S[1], cx - S[0]) - f0), sb = md(Math.atan2(by - S[1], bx - S[0]) - f0), rozs = sb < s1 ? s1 : s1 - TAU;
      return Array.from({ length: n + 1 }, (_, i) => [S[0] + r * Math.cos(f0 + rozs * i / n), S[1] + r * Math.sin(f0 + rozs * i / n)]);
    };
    const kon = v => v[v.length - 1], yIn = Math.max(Rin - D, -rs - 6), vnitr = trojbod(kon(levVnit), [0, yIn], kon(prVnit), 48);
    const ven = q => { const l = Math.hypot(q[0], q[1] + D), k = (l + 3) / l; return [q[0] * k, (q[1] + D) * k - D]; }, QL = ven(kon(levVen)), QP = ven(kon(prVen)), vnejsi = trojbod(QP, [0, rs], QL, 56);
    const kotva = levVnit.concat(vnitr.slice(1, -1), prVnit.slice().reverse(), prVen, vnejsi, levVen.slice().reverse());   // V2 → oblouk → vnitřek → X0 | X2 → vnějšek → V0
    const kot = plocha(kotva) < 0 ? kotva.slice().reverse() : kotva;
    const raz = al => { const x = vystup(al); return x == null ? 0 : x; };
    const K = {
      zub4, druh, N, R, Rf, D, p, gam, w, plos, pad, lam, zam, a, b, A, psiA, psiB, hloubka, vz, kolo, nb, kotva: kot, body: { V0, V1, V2, X0, X1, X2 }, vstup, vystup, vKotve, bod, P: [0, D],
      celist: Math.min(Math.hypot(...V0) - Math.hypot(...V2), Math.hypot(...X2) - Math.hypot(...X0)), rCelisti: R * Math.tan(gam), dosah: Math.max(...kot.map(q => Math.hypot(...q))),
      raz: druh === 'graham' ? 0 : -raz(A), padMm: pad * R,
    };
    /** Stav kroku v čase t (s) při periodě T: alfa kotvy, theta = celkové natočení kola po směru hodin (0 = zub leží na vstupu), fáze.
        Kolo se smí pohnout jen tak, jak ho kotva pustí. Volný pád trvá krátkou chvíli `dt`. */
    const dt = T => Math.min(0.02, 0.012 * T);
    K.iV = b < A ? Math.asin(b / A) / TAU : 0.25;   // část periody, kdy kotva pouští zub
    K.stav = (t, T, vych) => {   // vych = jiná výchylka kyvadla (rad), než na jakou je kotva navržená
      const A = vych || K.A, iV = vych ? Math.min(0.25, b < A ? Math.asin(b / A) / TAU : 0.25) : K.iV; const uu = t / T, n = Math.floor(uu + 0.25), f = uu - n, al = A * Math.sin(TAU * uu); let th, faze;   // f v <−¼, ¾)
      const chod = (g, zaklad, na1, nb1, x, jm) => {   // g = čas od poloviny kyvu, x = natočení ve směru uvolnění
        if (x < b || g < iV) { const r = na1(al); return [zaklad + (r == null ? w : r), x < -a - 1e-12 ? (druh === 'graham' ? 'klid ' + jm : 'ráz ' + jm) : 'impuls ' + jm]; }
        const s = Math.min(1, ((g - iV) * T / dt(T))) ** 2, cil = p / 2 + (nb1(al) ?? 0);
        return s < 1 ? [zaklad + w + (cil - w) * s, 'pád'] : [zaklad + cil, null];
      };
      if (f < 0.25) { [th, faze] = chod(f, 0, vstup, vystup, al, 'vstup'); if (!faze) faze = (druh === 'graham' ? 'klid ' : 'ráz ') + 'výstup'; }
      else { [th, faze] = chod(f - 0.5, p / 2, vystup, vstup, -al, 'výstup'); if (!faze) faze = (druh === 'graham' ? 'klid ' : 'ráz ') + 'vstup'; }
      return { alfa: al, theta: n * p + th, faze, kyv: 2 * n + (f >= 0.25 ? 1 : 0) + ((f < 0.25 ? f : f - 0.5) >= iV ? 1 : 0) };
    };
    /** Obrys kola pro natočení theta (zub 0 leží na psiA + theta), v souřadnicích se středem kola v počátku. */
    K.koloV = th => otoc(kolo, -(psiA + th)); K.kotvaV = al => posun(otoc(kot, -al), 0, D);
    return K;
  }
  /** Největší průnik kotvy a kola (mm; ≤ 0 = nic) při natočení th, al. Měří body kola v kotvě i body kotvy v zubech, jen v okolí čelistí. */
  function prunikKroku(K, th, al) {
    if (!K._zub) {
      const z = K.kolo.slice(0, K.nb); K._zubH = null;
      K._hkolo = zahusti(K.kolo, 0.5).map(q => [Math.hypot(q[0], q[1]), Math.atan2(q[0], q[1])]).filter(q => q[0] > K.Rf + 0.2);
      const dno = Math.min(K.body.V0[1], K.body.V2[1], K.body.X0[1], K.body.X2[1]); K._cel = zahusti(K.kotva, 0.5).filter(q => q[1] < dno + 14); K._zub = z;
    }
    let mx = 0; const rot = K.psiA + th, ca = Math.cos(al), sa = Math.sin(al), lim = K.gam + 1.7 * K.p;
    for (const [r, ps] of K._hkolo) {
      let x = ps + rot; x -= Math.round(x / TAU) * TAU; if (Math.abs(x) > lim || Math.abs(Math.abs(x) - K.gam) > 1.7 * K.p) continue;
      const X = r * Math.sin(x), Y = r * Math.cos(x) - K.D, q = [X * ca - Y * sa, X * sa + Y * ca];   // do soustavy kotvy (otočení zpět proti směru hodin)
      if (uvnitr(q, K.kotva)) mx = Math.max(mx, odObrysu(q, K.kotva));
    }
    const cr = Math.cos(rot), sr = Math.sin(rot);
    for (const q of K._cel) {
      const X = q[0] * ca + q[1] * sa, Y = -q[0] * sa + q[1] * ca + K.D, r = Math.hypot(X, Y); if (r > K.R) continue;
      const Q = [X * cr - Y * sr, X * sr + Y * cr]; if (uvnitr(Q, K.kolo)) mx = Math.max(mx, odObrysu(Q, K.kolo));
    }
    return mx;
  }
  /** Projede krok: `period` period po `kroku` krocích. Vrací největší průnik a kontrolu, že kolo nepředběhne (při pootočení o kousek dál už musí narazit). */
  function merKrok(K, period = 1, kroku = 240, T = 1) {
    let mx = 0, kde = null; for (let i = 0; i < period * kroku; i++) { const t = (i + 0.37) / kroku * T, s = K.stav(t, T), d = prunikKroku(K, s.theta, s.alfa); if (d > mx) { mx = d; kde = s; } }
    return { max: mx, kde };
  }


  /* ============================================================ nepřesná výroba ============================================================
     Tytéž obrysy posunuté o d (řez vedle čáry), s odchylkami dělení zub po zubu a s kolem posazeným mimo osu. Nic se neodhaduje, vůle se znovu měří. */
  /** Souběžný obrys uzavřeného mnohoúhelníku (proti směru hodin): d > 0 = díl je větší. */
  function odsad(b, d) {
    const n = b.length; return b.map((q, i) => {
      const a = b[(i + n - 1) % n], c = b[(i + 1) % n], u = [q[0] - a[0], q[1] - a[1]], w = [c[0] - q[0], c[1] - q[1]], lu = Math.hypot(...u) || 1, lw = Math.hypot(...w) || 1;
      const x = u[1] / lu + w[1] / lw, y = -u[0] / lu - w[0] / lw, l2 = x * x + y * y, k = l2 > 0.5 ? 2 / l2 : 4 / Math.sqrt(l2 || 1) / 2; return [q[0] + x * k * d, q[1] + y * k * d];
    });
  }
  /** Ozubené kolo vyříznuté o d mm vedle čáry (d > 0 = zuby tlustší a vyšší). */
  function koloOdsad(k, d) {
    if (!d) return k; const nf = 5, n = k.zub.length / 2, bok = k.zub.slice(0, n), v = [];   // pravý bok od paty ke špičce
    for (let i = 0; i < n; i++) { const a = bok[Math.max(0, i - 1)], c = bok[Math.min(n - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; v.push([bok[i][0] + (c[1] - a[1]) / l * d, bok[i][1] - (c[0] - a[0]) / l * d]); }
    const ra = k.ra + d, o = v.slice(0, nf + 1); let R = Math.hypot(...o[nf]);
    for (let i = nf + 1; i < n; i++) { const r = Math.hypot(...v[i]); if (r <= R + 1e-9) continue; const p = o[o.length - 1]; if (v[i][1] > -0.02) break; if (r >= ra) { const t = (ra - R) / (r - R); o.push([p[0] + (v[i][0] - p[0]) * t, p[1] + (v[i][1] - p[1]) * t]); R = ra; break; } o.push(v[i]); R = r; }
    if (R < ra - 1e-6) { const p = o[o.length - 1], q = o[o.length - 2], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, s = [p[0] + (p[0] - q[0]) / l * (ra - R), p[1] + (p[1] - q[1]) / l * (ra - R)]; if (s[1] < -0.02) { o.push(s); R = Math.hypot(...s); } }
    const zub = o.concat(o.slice().reverse().map(([x, y]) => [x, -y])), prof = o.slice(nf).map(([x, y]) => [Math.hypot(x, y), -Math.atan2(y, x)]);
    return Object.assign({}, k, { zub, prof, ra: R, rf: k.rf + d, rt: prof[0][0], b: null, _h: null, _b: null });
  }
  /** Volnost dvojice s chybami (mm na obvodu): o kolik se smí hnané kolo hnout tam (plus) a zpět (minus); hlava = místo mezi špičkou a dnem mezery.
      eA, eB = úhlové odchylky jednotlivých zubů (rad). Součet plus + minus pod nulou = zuby se zasekly. */
  function volnostParu(A, B, a, f1, f2, chi, eA, eB, hustota = 0.25) {
    const v = { plus: Infinity, minus: Infinity, hlava: Infinity };
    const mer = (X, Y, fx, fy, smer, ex, ey) => {
      const pb = X._b || (X._b = Float64Array.from(zahusti(X.zub, hustota).filter(q => Math.hypot(q[0], q[1]) >= X.rt - 0.01).flat())), px = TAU / X.z, py = TAU / Y.z, k0 = Math.round((smer - fx) / px), ra2 = Y.ra * Y.ra, F = Y.prof, nF = F.length;
      for (let k = k0 - 2; k <= k0 + 2; k++) {
        const kx = ((k % X.z) + X.z) % X.z, f = fx + k * px + (ex ? ex[kx] : 0) - smer, c = Math.cos(f), s = Math.sin(f); if (X.ra * X.ra + a * a - 2 * X.ra * a * c > (Y.ra + 0.4 * X.m) ** 2) continue; let n = 1;
        for (let i = 0; i < pb.length; i += 2) {
          const X1 = pb[i] * c - pb[i + 1] * s - a, Y1 = pb[i] * s + pb[i + 1] * c, R2 = X1 * X1 + Y1 * Y1; if (R2 > ra2) continue; const R = Math.sqrt(R2); if (R < Y.rt) { v.hlava = Math.min(v.hlava, R - Y.rf); if (R < Y.rf) continue; }
          let h; if (R <= F[0][0]) h = F[0][1]; else { while (n > 1 && F[n - 1][0] > R) n--; while (n < nF - 1 && F[n][0] < R) n++; const [r0, h0] = F[n - 1], [r1, h1] = F[n]; h = r1 - r0 < 1e-9 ? h1 : h0 + (h1 - h0) * (R - r0) / (r1 - r0); }   // půlka zubu na poloměru R (jako pulka(), jen s pamětí místa)
          const fi = Math.atan2(Y1, X1) + smer - fy, cis = q => ((q % Y.z) + Y.z) % Y.z; let j = Math.floor(fi / py); if (ey) { if (fi < j * py + ey[cis(j)]) j--; else if (fi > (j + 1) * py + ey[cis(j + 1)]) j++; }   // mezera mezi skutečně posunutými zuby
          const j0 = cis(j), j1 = cis(j + 1), p = ((j + 1) * py + (ey ? ey[j1] : 0) - fi - h) * Y.r, m = (fi - j * py - (ey ? ey[j0] : 0) - h) * Y.r;   // úhel převedený na roztečnou kružnici, aby se obě kola sčítala ve stejné míře
          if (p < v.plus) v.plus = p; if (m < v.minus) v.minus = m;
        }
      }
    };
    mer(A, B, f1, f2, chi, eA, eB); mer(B, A, f2, f1, chi + PI, eB, eA); return v;
  }
  /** Špička krokového zubu vyříznutá o d vedle čáry: [záda dole, špička vzadu, špička vpředu, čelo dole] pro zub 0. */
  function zubOdsad(K, d) {
    const [A, B, C, D] = K.zub4, pr = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l * d, (q[0] - p[0]) / l * d]; return [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]]]; };   // zub jde po směru hodin, ven = vlevo
    const x = ([p, q], [r, s]) => { const a = q[0] - p[0], b = q[1] - p[1], c = s[0] - r[0], e = s[1] - r[1], t = ((r[0] - p[0]) * e - (r[1] - p[1]) * c) / (a * e - b * c); return [p[0] + a * t, p[1] + b * t]; };
    const za = pr(A, B), sp = pr(B, C), ce = pr(C, D), P = x(za, sp), Q = x(sp, ce); if (P[0] < Q[0]) return [za[0], P, Q, ce[1]]; const S = x(za, ce); return [za[0], S, S, ce[1]];   // příliš ubraná špička je hrot
  }

  /* ============================================================ obrys z pole vzdáleností (platina) ============================================================ */
  function obrysPole(f, x0, y0, x1, y1, h) {   // čtvercová síť, f < 0 uvnitř; vrací uzavřené smyčky
    const nx = Math.ceil((x1 - x0) / h), ny = Math.ceil((y1 - y0) / h), F = new Float64Array((nx + 1) * (ny + 1)), id = (i, j) => j * (nx + 1) + i;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let v = f(x0 + i * h, y0 + j * h); if (Math.abs(v) < 1e-9) v = 1e-9; F[id(i, j)] = v; }
    const dalsi = new Map(), body = new Map();
    const hr = (i, j, sv) => { const k = id(i, j) * 2 + sv; if (!body.has(k)) { const a = F[id(i, j)], b = sv ? F[id(i, j + 1)] : F[id(i + 1, j)], t = a / (a - b); body.set(k, [x0 + (i + (sv ? 0 : t)) * h, y0 + (j + (sv ? t : 0)) * h]); } return k; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = F[id(i, j)] < 0, b = F[id(i + 1, j)] < 0, c = F[id(i + 1, j + 1)] < 0, d = F[id(i, j + 1)] < 0, k = a + 2 * b + 4 * c + 8 * d; if (!k || k === 15) continue;
      const S = () => hr(i, j, 0), J = () => hr(i + 1, j, 1), V = () => hr(i, j + 1, 0), Z = () => hr(i, j, 1), H = (p, q) => dalsi.set(p, q);   // vnitřek vlevo
      if (k === 1) H(S(), Z()); else if (k === 2) H(J(), S()); else if (k === 3) H(J(), Z()); else if (k === 4) H(V(), J()); else if (k === 6) H(V(), S()); else if (k === 7) H(V(), Z());
      else if (k === 8) H(Z(), V()); else if (k === 9) H(S(), V()); else if (k === 11) H(J(), V()); else if (k === 12) H(Z(), J()); else if (k === 13) H(S(), J()); else if (k === 14) H(Z(), S());
      else if (k === 5) { H(S(), J()); H(V(), Z()); } else if (k === 10) { H(Z(), S()); H(J(), V()); }
    }
    const smycky = []; while (dalsi.size) { const [z] = dalsi.keys(), v = []; let k = z; while (dalsi.has(k)) { v.push(body.get(k)); const n = dalsi.get(k); dalsi.delete(k); k = n; } if (v.length > 8) smycky.push(v); }
    return smycky.sort((a, b) => Math.abs(plocha(b)) - Math.abs(plocha(a)));
  }
  const kapsle = (x, y, a, b, r) => odUsecky([x, y], a, b) - r;
  const hladkeMin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
  /** Vynechá body, které leží na přímce (odchylka pod tol). */
  function zjednodus(b, tol) { const v = [b[0]]; let i = 0; while (i < b.length - 1) { let j = Math.min(b.length - 1, i + 12); for (; j > i + 1; j--) { let ok = true; for (let k = i + 1; k < j; k++) if (odUsecky(b[k], b[i], b[j]) > tol) { ok = false; break; } if (ok) break; } v.push(b[j]); i = j; } if (v.length > 3 && Math.hypot(v[0][0] - v[v.length - 1][0], v[0][1] - v[v.length - 1][1]) < 1e-6) v.pop(); return v; }

  const API = { PI, TAU, ST, pol, otoc, posun, plocha, kruh, uvnitr, odUsecky, odObrysu, zahusti, zaobli, epi, par, pulka, natoceniHnaneho, mezeraParu, merZaber, vyrezy, krok, prunikKroku, merKrok, odsad, koloOdsad, volnostParu, zubOdsad, obrysPole, kapsle, hladkeMin, zjednodus };
  if (typeof module !== 'undefined') module.exports = API; else window.HSTROJ_G = API;
})();
