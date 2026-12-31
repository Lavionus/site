/* ============================================================
   Otisky prstů – jádro: růst umělých papilárních linií a rozbor předlohy.
   Bez DOM, běží ve workeru, na stránce i v node (require).

   Postup (vlastní zápis známé myšlenky „orientační pole + opakovaný orientovaný filtr“):
     1. typ vzoru → poloha jader a delt (nuly a póly pole směrů) + hladké úpravy, které jejich počet nemění,
     2. náhodný šum se opakovaně filtruje podél místního směru – linie „dorostou“ a markanty vzniknou samy
        tam, kde se narostlé kusy setkají (nejdřív v polovičním rozlišení, pak dočistit v plném),
     3. na vybraná místa se dvojicí fázových poruch vloží složené markanty (očko, bod, háček, můstek…),
     4. nejasná místa (skoro spojené linie) se rozhodnou na jednu stranu,
     5. z výsledku se linie ztenčí a přečtou se markanty – to je pravda, proti které se hodnotí cvičení.
   Žádný krok nevychází z otisku skutečné osoby.

   Souřadnice: body předlohy při 500 dpi, 1 bod = 0,0508 mm, osa y dolů.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./filtr.js'));
  else koren.OTISKY = tovarna(koren.OTISKY_FILTR);
})(typeof self !== 'undefined' ? self : this, function (FILTR) {
  'use strict';
  const PI = Math.PI, W = 420, H = 560, MM = 25.4 / 500;

  /* ---------- náhoda ---------- */
  function nahoda(seed) {           // mulberry32 – Math.imul drží 32 bitů přesně
    let a = seed >>> 0;
    const r = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.preskoc = n => { a = (a + Math.imul(n, 0x6D2B79F5)) >>> 0; };      // n hodnot se jen odpočítá – co se nebude kreslit, nemusí se počítat
    r.stav = s => { if (s !== undefined) a = s >>> 0; return a; };
    r.mezi = (x, y) => x + (y - x) * r();
    r.cele = (x, y) => Math.floor(x + (y - x + 1) * r());
    r.gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * PI * r());
    r.znam = () => (r() < 0.5 ? -1 : 1);
    r.vyber = p => p[Math.floor(r() * p.length)];
    r.zamichej = p => { const q = p.slice(); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } return q; };
    return r;
  }
  function seedZ(text) {            // FNV-1a z libovolného textu nebo čísla
    let h = 0x811C9DC5; const s = String(text);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  }
  const smisej = (a, b) => seedZ(a + '/' + b);

  /* hladký šum: náhodná mřížka s krokem k bodů, prokládaná kubicky (B-spline) */
  const pocetSumu = (w, h, k) => 2 * (Math.ceil(w / k) + 4) * (Math.ceil(h / k) + 4);      // kolik náhodných čísel šum spotřebuje
  function hladkySum(r, w, h, k) {
    const nx = Math.ceil(w / k) + 4, ny = Math.ceil(h / k) + 4, g = new Float32Array(nx * ny);
    for (let i = 0; i < g.length; i++) g[i] = r.gauss();
    const vahy = (t, o, p) => { o[p] = (1 - t) ** 3 / 6; o[p + 1] = (3 * t ** 3 - 6 * t * t + 4) / 6; o[p + 2] = (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6; o[p + 3] = t ** 3 / 6; };
    // váhy závisejí jen na jedné souřadnici; pro celé body se spočítají jednou a pak se jen čtou
    const osa = (N, n) => { const V = new Float64Array(4 * (N + 1)), I = new Int32Array(N + 1); for (let c = 0; c <= N; c++) { let u = c / k; u = u > n - 4 ? n - 4 : u; I[c] = Math.min(Math.floor(u), n - 4); vahy(u - I[c], V, 4 * c); } return [V, I]; };
    const Nx = Math.ceil(w), Ny = Math.ceil(h), a1 = new Float64Array(4), b1 = new Float64Array(4); let X = null, Y = null;
    return function (x, y) {
      let a, b, pa, pb, i, j;
      if (x >= 0 && x <= Nx && x === Math.floor(x)) { if (!X) X = osa(Nx, nx); a = X[0]; pa = 4 * x; i = X[1][x]; } else { let u = x / k; u = u < 0 ? 0 : u > nx - 4 ? nx - 4 : u; i = Math.min(Math.floor(u), nx - 4); vahy(u - i, a1, 0); a = a1; pa = 0; }
      if (y >= 0 && y <= Ny && y === Math.floor(y)) { if (!Y) Y = osa(Ny, ny); b = Y[0]; pb = 4 * y; j = Y[1][y]; } else { let v = y / k; v = v < 0 ? 0 : v > ny - 4 ? ny - 4 : v; j = Math.min(Math.floor(v), ny - 4); vahy(v - j, b1, 0); b = b1; pb = 0; }
      const a0 = a[pa], a_ = a[pa + 1], a2 = a[pa + 2], a3 = a[pa + 3]; let s = 0, q = j * nx + i;
      for (let m = 0; m < 4; m++, q += nx) { const c = b[pb + m]; s += c * a0 * g[q]; s += c * a_ * g[q + 1]; s += c * a2 * g[q + 2]; s += c * a3 * g[q + 3]; }
      return s * 1.9;               // B-spline tlumí rozptyl, tohle ho vrací zhruba na 1
    };
  }

  /* ---------- typy vzorů ---------- */
  // delt = počet delt, skupina = trojice základních vzorů; L/P u smyček = strana obrazu, kam linie vybíhají
  const TYPY = {
    oblouk:   { skupina: 'oblouk', delt: 0, jader: 0 },
    klenuty:  { skupina: 'oblouk', delt: 1, jader: 1 },
    smycka_l: { skupina: 'smycka', delt: 1, jader: 1 },
    smycka_p: { skupina: 'smycka', delt: 1, jader: 1 },
    zavit:    { skupina: 'zavit', delt: 2, jader: 2 },
    kapsa:    { skupina: 'zavit', delt: 2, jader: 2 },
    dvojita:  { skupina: 'zavit', delt: 2, jader: 2 }
  };

  /* Rozvržení vzoru: jádra, delty (v bodech předlohy) a tvarové parametry. */
  function rozvrh(typ, r) {
    const T = TYPY[typ]; if (!T) throw new Error('neznámý typ ' + typ);
    const x0 = W / 2 + r.mezi(-12, 12), m = r.mezi;
    const v = { typ, jadra: [], delty: [], bumpy: [], x0, klenba: m(0.62, 0.86), sklon: m(-0.05, 0.05) };
    if (typ === 'oblouk') { v.vrch = { x: x0, y: 300 + m(-18, 18), a: m(0.5, 0.78), s: m(62, 82), sy: m(120, 160) }; }
    else if (typ === 'klenuty') {
      const y = 262 + m(-15, 15), d = m(62, 100), k = m(-5, 5);
      v.jadra = [{ x: x0, y }]; v.delty = [{ x: x0 + k, y: y + d }];
    } else if (typ === 'smycka_l' || typ === 'smycka_p') {
      const z = typ === 'smycka_l' ? 1 : -1, y = 262 + m(-18, 18);   // delta je na opačné straně, než kam smyčka vybíhá
      const dx = m(66, 112), dy = m(74, 122);
      v.jadra = [{ x: x0 - z * 14, y }]; v.delty = [{ x: x0 - z * 14 + z * dx, y: y + dy }];
    } else if (typ === 'zavit') {
      // spirála musí mít obě jádra těsně u sebe; natočené linie mezi vzdálenými jádry by daly esíčko, tedy dvojitou smyčku
      const y = 262 + m(-16, 16), sp = r() < 0.4, h = sp ? m(9.5, 12.5) : m(15, 34), n = m(-0.35, 0.35);
      v.jadra = [{ x: x0 + Math.sin(n) * h, y: y - Math.cos(n) * h }, { x: x0 - Math.sin(n) * h, y: y + Math.cos(n) * h }];
      v.delty = [{ x: x0 - m(92, 122), y: y + m(82, 122) }, { x: x0 + m(92, 122), y: y + m(82, 122) }];
      if (sp) v.bumpy.push({ x: x0, y, d: r.znam() * m(0.18, 0.36), s: h + 32 });
    } else if (typ === 'kapsa') {
      // střední kapsa: smyčka, jejíž vnitřní linie se zavírají; druhá delta je těsně pod kapsou
      const z = r.znam(), y = 244 + m(-10, 10), h = m(13, 18);
      const c = { x: x0 - z * 10, y }, u = PI / 2 + z * m(0.42, 0.6);  // osa kapsy míří dolů a do strany výběhu
      v.jadra = [{ x: c.x - Math.cos(u) * h, y: c.y - Math.sin(u) * h }, { x: c.x + Math.cos(u) * h, y: c.y + Math.sin(u) * h }];
      const dd = h + m(34, 44);
      v.delty = [{ x: c.x + Math.cos(u) * dd, y: c.y + Math.sin(u) * dd }, { x: c.x + z * m(92, 118), y: c.y + m(96, 126) }];
      v.vybeh = z > 0 ? 'l' : 'p';
    } else if (typ === 'dvojita') {
      const z = r.znam(), y = 266 + m(-12, 12), h = m(30, 40), n = z * m(0.35, 0.75);
      v.jadra = [{ x: x0 + Math.sin(n) * h, y: y - Math.cos(n) * h }, { x: x0 - Math.sin(n) * h, y: y + Math.cos(n) * h }];
      v.delty = [{ x: x0 - m(104, 128), y: y + m(88, 122) }, { x: x0 + m(104, 128), y: y + m(88, 122) }];
      v.bumpy.push({ x: x0, y, d: z * m(0.62, 0.85), s: h + 26 });
    }
    v.delty.sort((a, b) => a.x - b.x);
    // osa jádra = směr jeho vypouklé strany; u smyčky plyne z polohy delty (tam se obě poloviny pole musí potkat)
    if (v.jadra.length === 1) { const c = v.jadra[0], d = v.delty[0]; c.osa = PI - Math.atan2(-(c.y - d.y), c.x - d.x) + 2 * v.sklon; c.kul = typ === 'klenuty' ? m(0.25, 0.5) : m(0.5, 0.75); }
    return v;
  }

  /* Pole směrů (úhel tečny linie, matematicky – osa y nahoru) v bodě (x, y) předlohy. */
  function smerFn(v, r) {
    const s1 = hladkySum(r, W, H, 130), sila = 0.075;
    const yRef = v.jadra.length ? v.jadra[0].y : v.vrch.y;
    return function (x, y) {
      let t = v.sklon;
      for (const c of v.jadra) {
        const dx = x - c.x, dy = y - c.y; t += 0.5 * Math.atan2(-dy, dx);
        // zakulacení vrcholu smyčky a rovnoběžnější ramena: k·sin β je periodické, index jádra (+1/2) nemění
        if (c.kul) { const b = Math.atan2(-dy, dx) - c.osa; t += 0.5 * c.kul * Math.sin(b) * Math.exp(-(dx * dx + dy * dy) / 20000); }
      }
      for (const d of v.delty) t -= 0.5 * Math.atan2(-(y - d.y), x - d.x);
      // klenutí nad jádrem: tečna oblouku se středem hluboko pod vzorem, k bříšku slábne
      const hy = (yRef + 60 - y) / 260, a = v.klenba * hladce(0, 1, hy);
      if (a > 0) t += a * (Math.atan2(yRef + 215 - y, x - v.x0) - PI / 2);
      // nad patou článku se linie na krajích mírně stáčejí dolů
      const dl = hladce(0.35, 1, (y - yRef) / 260); t += -0.16 * dl * (x - v.x0) / 200;
      if (v.vrch) {                 // prostý oblouk: vlna bez zlomu, tečna kopce
        const q = v.vrch, u = (x - q.x) / q.s, g = Math.exp(-(((y - q.y) / q.sy) ** 2));
        t += -Math.atan(q.a * 1.65 * u * Math.exp(-u * u / 2)) * (0.25 + 0.75 * g);
      }
      for (const b of v.bumpy) { const q = ((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.s * b.s); if (q < 9) t += b.d * Math.exp(-q); }
      return t + sila * s1(x, y);
    };
  }
  function hladce(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  /* Rozteč linií v bodech: základ prstu, širší nad jádrem a u paty, drobná místní proměnlivost. */
  function roztecFn(v, r, zaklad) {
    const s = hladkySum(r, W, H, 95), y0 = v.jadra.length ? Math.min(...v.jadra.map(c => c.y)) : v.vrch.y - 20;
    const y1 = v.delty.length ? Math.max(...v.delty.map(d => d.y)) : y0 + 130;
    return (x, y) => zaklad * (1 + 0.10 * hladce(30, 170, y0 - y) + 0.12 * hladce(10, 130, y - y1) + 0.045 * s(x, y));
  }

  /* ---------- růst linií ---------- */
  const NS = 96, NL = 14;                        // směrů a roztečí v bance filtrů
  const banky = new Map();
  /* Filtry pro jednu rozteč, všechny směry za sebou: ks sudé váhy, os liché, ds posuny v poli, zac kde který směr začíná.
     Schránka má klíč podle přesné rozteče, takže výsledek nezáleží na tom, co se v témže okně počítalo dřív. */
  function banka(lam, sp, sv, w) {
    const klic = lam + '|' + sp + '|' + sv + '|' + w; let v = banky.get(klic); if (v) { banky.delete(klic); banky.set(klic, v); return v; }
    const n = Math.ceil(1.3 * lam), d = 2 * n + 1, M = d * d * NS, ks = new Float32Array(M), os = new Float32Array(M), ds = new Int32Array(M), zac = new Int32Array(NS + 1), G = new Float64Array(d * d), K = new Float64Array(d * d), O = new Float64Array(d * d); let z0 = 0;
    for (let q = 0; q < NS; q++) {
      const t = q * PI / NS, c = Math.cos(t), s = Math.sin(t); let sg = 0, sc = 0, N = 0;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
        const u = i * c - j * s, z = i * s + j * c, g = Math.exp(-u * u / (2 * (sp * lam) ** 2) - z * z / (2 * (sv * lam) ** 2)); if (g < 0.03) continue;
        const k = g * Math.cos(2 * PI * z / lam); G[N] = g; K[N] = k; O[N] = g * Math.sin(2 * PI * z / lam); ds[z0 + N] = j * w + i; N++; sg += g; sc += k;
      }
      let e = 0; const m = sc / sg;               // bez stejnosměrné složky, jinak by linie tloustly
      for (let p = 0; p < N; p++) { K[p] -= m * G[p]; e += Math.abs(K[p]); }
      for (let p = 0; p < N; p++) { ks[z0 + p] = K[p] / e; os[z0 + p] = O[p] / e; } z0 += N; zac[q + 1] = z0;
    }
    // posuny leží v řádcích za sebou: us = [posun, délka] každého úseku, zu = kde začínají úseky daného směru
    const us = [], zu = new Int32Array(NS + 1); for (let q = 0; q < NS; q++) { for (let i = zac[q]; i < zac[q + 1]; i++) if (i > zac[q] && ds[i] === ds[i - 1] + 1) us[us.length - 1]++; else us.push(ds[i], 1); zu[q + 1] = us.length / 2; }
    v = { n, zac, k: ks.slice(0, z0), o: os.slice(0, z0), d: ds.slice(0, z0), us: Int32Array.from(us), zu }; if (banky.size >= 32) banky.delete(banky.keys().next().value); banky.set(klic, v); return v;
  }
  /* Paměť roztečí jednoho zadání. První verze stránky brala u roztečí shodných na setinu bodu filtry prstu, který vznikl dřív; u prahových míst
     na tom záleží, zda je markant konec, nebo vidlice. Aby staré číslo zadání dalo týž otisk, jde ta posloupnost s sebou – a protože se dá spočítat
     i bez růstu linií (zapamatuj), mohou prsty jednoho zadání vznikat souběžně. */
  const pamet = z => new Map(z || []);
  function skutecna(lam, sp, sv, w, P) { const k = lam.toFixed(2) + '|' + sp + '|' + sv + '|' + w; if (P.has(k)) return P.get(k); if (P.size > 60) P.clear(); P.set(k, lam); return lam; }
  const VRSTVY = [[2, 0.62, 0.42], [1, 0.5, 0.40]];   // hrubá a jemná mřížka: krok, protažení filtru podél a napříč
  function zapamatuj(volby, P) {                 // projde paměť tak, jako kdyby prst vznikl
    const seed = volby.seed >>> 0, rp = nahoda(smisej(volby.seedPole === undefined ? seed : volby.seedPole, 'pole')), v = rozvrh(volby.typ, rp), zaklad = volby.roztec || rp.mezi(8.3, 9.9);
    rp.preskoc(pocetSumu(W, H, 130)); const roztec = roztecFn(v, rp, zaklad);
    for (const [krok, sp, sv] of VRSTVY) { let l0 = 99, l1 = 0; for (let y = 0; y < H; y += krok) for (let x = 0; x < W; x += krok) if (obrysC(x, y) <= 1.12) { const m = roztec(x, y) / krok; if (m < l0) l0 = m; if (m > l1) l1 = m; } const dl = Math.max(1e-6, (l1 - l0) / (NL - 1)); for (let i = 0; i < NL; i++) skutecna(l0 + i * dl, sp, sv, W / krok, P); }
  }
  /* Připraví pro mřížku w×h čísla filtrů. SM a RO = směr a rozteč v bodech předlohy (null mimo plochu růstu je RO = 0), krok = kolik bodů předlohy na bod mřížky. */
  function pripravFiltry(w, h, [krok, sp, sv], SM, RO, P) {
    const idx = new Uint8Array(w * h), lix = new Uint8Array(w * h).fill(255), lam = new Float32Array(w * h); let l0 = 99, l1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, q = y * krok * W + x * krok; if (!RO[q]) continue;
      let t = SM[q] / PI; t -= Math.floor(t); idx[p] = Math.round(t * NS) % NS;
      const l = RO[q] / krok; lam[p] = l; if (l < l0) l0 = l; if (l > l1) l1 = l;
    }
    const dl = Math.max(1e-6, (l1 - l0) / (NL - 1)), b = [];
    for (let i = 0; i < NL; i++) b.push(banka(skutecna(l0 + i * dl, sp, sv, w, P), sp, sv, w));
    for (let p = 0; p < w * h; p++) if (lam[p]) lix[p] = Math.round((lam[p] - l0) / dl);
    return { w, h, idx, lix, b };
  }
  let rychly = null, rychlyF = null;             // filtry naposledy nahrané do WebAssembly
  function filtruj(F, zdroj, cil, licha) {
    if (FILTR && !filtruj.jenJS) { if (rychlyF !== F) { rychly = FILTR.pripoj(F); rychlyF = F; } if (rychly && rychly(zdroj, cil, licha)) return; }
    const { w, h, idx, lix, b } = F;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, l = lix[p]; if (l === 255) { cil[p] = 0; if (licha) licha[p] = 0; continue; }
      const B = b[l], q = idx[p], od = B.zac[q], po = B.zac[q + 1], n = B.n;
      if (x < n || y < n || x + n >= w || y + n >= h) kraj(B, od, po, zdroj, cil, licha, p, x, w, w * h);
      else if (licha) { cil[p] = soucet(B.k, B.d, zdroj, p, od, po); licha[p] = soucet(B.o, B.d, zdroj, p, od, po); }
      else cil[p] = soucet(B.k, B.d, zdroj, p, od, po);
    }
  }
  /* čtyři nezávislé dílčí součty: procesor je počítá souběžně, místo aby na každé sčítání čekal */
  function soucet(k, d, f, p, od, po) {
    let a = 0, b = 0, c = 0, e = 0, i = od; for (const m = po - 3; i < m; i += 4) { a += k[i] * f[p + d[i]]; b += k[i + 1] * f[p + d[i + 1]]; c += k[i + 2] * f[p + d[i + 2]]; e += k[i + 3] * f[p + d[i + 3]]; }
    for (; i < po; i++) a += k[i] * f[p + d[i]]; return (a + b) + (c + e);
  }
  function kraj(B, od, po, zdroj, cil, licha, p, x, w, V) {       // u kraje: co je mimo pole, to se nepočítá
    const { k, o, d, n } = B; let s = 0, z = 0;
    for (let i = od; i < po; i++) { const q = p + d[i]; if (q < 0 || q >= V || Math.abs(q % w - x) > n) continue; s += k[i] * zdroj[q]; z += o[i] * zdroj[q]; } cil[p] = s; if (licha) licha[p] = z;
  }
  const sytost = (f, k) => { for (let i = 0; i < f.length; i++) f[i] = Math.tanh(k * f[i]); };

  /* kubické (Catmull-Rom) čtení pole */
  function kubicky(f, w, h, x, y) {
    if (x < 1) x = 1; else if (x > w - 2.001) x = w - 2.001; if (y < 1) y = 1; else if (y > h - 2.001) y = h - 2.001;
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    const a0 = u * (-0.5 + u * (1 - 0.5 * u)), a1 = 1 + u * u * (1.5 * u - 2.5), a2 = u * (0.5 + u * (2 - 1.5 * u)), a3 = u * u * (0.5 * u - 0.5);
    const b0 = v * (-0.5 + v * (1 - 0.5 * v)), b1 = 1 + v * v * (1.5 * v - 2.5), b2 = v * (0.5 + v * (2 - 1.5 * v)), b3 = v * v * (0.5 * v - 0.5);
    let p = (j - 1) * w + i - 1; const r0 = a0 * f[p] + a1 * f[p + 1] + a2 * f[p + 2] + a3 * f[p + 3]; p += w;
    const r1 = a0 * f[p] + a1 * f[p + 1] + a2 * f[p + 2] + a3 * f[p + 3]; p += w;
    const r2 = a0 * f[p] + a1 * f[p + 1] + a2 * f[p + 2] + a3 * f[p + 3]; p += w;
    return b0 * r0 + b1 * r1 + b2 * r2 + b3 * (a0 * f[p] + a1 * f[p + 1] + a2 * f[p + 2] + a3 * f[p + 3]);
  }

  /* plocha článku prstu, kde linie rostou (na otisku z ní bývá vidět jen část) */
  const obrys = (x, y) => { const u = (x - W / 2) / (W / 2 - 4), v = y < 250 ? (250 - y) / 244 : (y - 250) / 330; return Math.pow(Math.abs(u), 2.4) + Math.pow(v, 2.4); };
  let obrysT = null;                             // táž hodnota v celých bodech, spočítaná jen jednou
  const obrysC = (x, y) => { if (!obrysT) { obrysT = new Float64Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) obrysT[j * W + i] = obrys(i, j); } return obrysT[y * W + x]; };
  const naPrstu = (x, y) => obrysC(x, y) <= 1;

  function rust(v, r, volby) {
    const smer = smerFn(v, r), roztec = roztecFn(v, r, volby.roztec);
    const w = W >> 1, h = H >> 1; let a = new Float32Array(w * h), b = new Float32Array(w * h);
    const m1 = (x, y) => obrysC(x, y) <= 1.12, SM = new Float64Array(W * H), RO = new Float64Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m1(x, y)) { SM[y * W + x] = smer(x, y); RO[y * W + x] = roztec(x, y); }
    for (let i = 0; i < a.length; i++) a[i] = volby.sum.gauss() * 0.5;
    const F1 = pripravFiltry(w, h, VRSTVY[0], SM, RO, volby.pamet);
    for (let i = 0; i < volby.kroku; i++) { filtruj(F1, a, b); sytost(b, i < 2 ? 8 : 4); [a, b] = [b, a]; }
    let f = new Float32Array(W * H), g = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m1(x, y)) f[y * W + x] = kubicky(a, w, h, x / 2, y / 2);
    const F2 = pripravFiltry(W, H, VRSTVY[1], SM, RO, volby.pamet);
    filtruj(F2, f, g); sytost(g, 3.2); f = g;
    let sl = 0, n = 0; for (let y = 20; y < H; y += 8) for (let x = 8; x < W; x += 8) if (obrysC(x, y) < 0.8) { sl += RO[y * W + x]; n++; }
    return { pole: f, smer, roztec, F2, soucetLam: sl, poctLam: n };
  }

  /* ---------- vyjasnění: žádné kritické místo pole blízko prahu ----------
     Tvar množiny {f > T} se při změně T mění jen v kritických bodech pole (vrchol, dno, sedlo). Když žádný nemá
     hodnotu v (−JAS, JAS), zůstane druh i počet markantů stejný pro každý přítlak v těchto mezích. */
  const JAS = 0.3;
  function vyjasni(f, w, h, plati, lam, kol) {
    const R = Math.ceil(lam * 0.8), kr = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(q => q[1] * w + q[0]); let zbyva = 0;
    for (let k = 0; k < kol; k++) {
      const uprav = [];
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
        const p = y * w + x, a = f[p]; if (a >= JAS || a <= -JAS || !plati(x, y)) continue;
        let zmen = 0, poz = 0, pr = f[p + kr[7]] >= a;
        for (let i = 0; i < 8; i++) { const c = f[p + kr[i]] >= a; if (c !== pr) zmen++; if (c) poz++; pr = c; }
        if (zmen >= 4) uprav.push([x, y, a >= 0 ? 1 : -1, JAS + 0.08 - Math.abs(a)]);
        else if (poz === 0) uprav.push([x, y, -1, a + JAS + 0.08]);
        else if (poz === 8) uprav.push([x, y, 1, JAS + 0.08 - a]);
      }
      zbyva = uprav.length; if (!zbyva) break;
      const s2 = 2 * (lam * (k < 8 ? 0.26 : 0.36)) ** 2;
      const hotovo = [];
      for (const [x, y, z, o] of uprav) {
        if (hotovo.some(q => Math.abs(q[0] - x) < 3 && Math.abs(q[1] - y) < 3)) continue; hotovo.push([x, y]);
        for (let j = Math.max(0, y - R); j <= Math.min(h - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(w - 1, x + R); i++) f[j * w + i] += z * o * Math.exp(-((i - x) ** 2 + (j - y) ** 2) / s2);
      }
    }
    return zbyva;
  }

  /* ---------- ztenčení ----------
     Postupné loupání okraje ze čtyř stran, maže se jen bod, bez kterého zůstane okolí souvislé (Yokoiho číslo = 1).
     Konec linie je chráněný – běžný Zhang–Suen u šikmých linií konce ukusuje a markant by pak ležel jinde než v kresbě. */
  function ztenci(b, w, h) {
    const o0 = 1, o1 = 1 - w, o2 = -w, o3 = -w - 1, o4 = -1, o5 = w - 1, o6 = w, o7 = w + 1, kdy = new Uint8Array(b.length); let N = 0, kolo = 0;
    for (let x = 0; x < w; x++) b[x] = b[(h - 1) * w + x] = 0; for (let y = 0; y < h; y++) b[y * w] = b[y * w + w - 1] = 0;
    for (let p = 0; p < b.length; p++) if (b[p]) N++;
    const akt = new Int32Array(N), okraj = new Int32Array(N), pred = new Uint8Array(N); N = 0; for (let p = 0; p < b.length; p++) if (b[p]) akt[N++] = p;
    for (let zmena = true; zmena;) {
      zmena = false; kolo++;
      for (let k = 0; k < 4; k++) {              // sever, jih, východ, západ
        const ok = k === 0 ? o2 : k === 1 ? o6 : k === 2 ? o0 : o4; let K = 0;
        for (let a = 0; a < N; a++) { const p = akt[a]; if (b[p] && !b[p + ok]) { okraj[K] = p; pred[K++] = b[p + o0] + b[p + o1] + b[p + o2] + b[p + o3] + b[p + o4] + b[p + o5] + b[p + o6] + b[p + o7]; } }   // konec linie = jediný soused už na začátku průchodu
        for (let j = 0; j < K; j++) {
          if (pred[j] < 2) continue; const p = okraj[j], n0 = b[p + o0], n1 = b[p + o1], n2 = b[p + o2], n3 = b[p + o3], n4 = b[p + o4], n5 = b[p + o5], n6 = b[p + o6], n7 = b[p + o7], s = n0 + n1 + n2 + n3 + n4 + n5 + n6 + n7;
          if (!s) continue; if (s === 2 && (kdy[p + o0] === kolo || kdy[p + o1] === kolo || kdy[p + o2] === kolo || kdy[p + o3] === kolo || kdy[p + o4] === kolo || kdy[p + o5] === kolo || kdy[p + o6] === kolo || kdy[p + o7] === kolo)) continue;   // konec se smí v jednom kole zkrátit nejvýš o bod
          if ((n0 ? 0 : n1 | n2) + (n2 ? 0 : n3 | n4) + (n4 ? 0 : n5 | n6) + (n6 ? 0 : n7 | n0) !== 1) continue;
          b[p] = 0; kdy[p] = kolo; zmena = true;
        }
      }
      let M = 0; for (let a = 0; a < N; a++) if (b[akt[a]]) akt[M++] = akt[a]; N = M;
    }
    return b;
  }

  /* ---------- síť linií: uzly (konce, větvení) a úseky mezi nimi ---------- */
  function sitLinii(k, w, h) {
    const o = [1, w, -1, -w, 1 - w, -w - 1, w - 1, w + 1], uzel = new Int32Array(k.length).fill(-1), uzly = [], useky = [], body = [];
    const sous = p => { let s = 0; for (const d of o) s += k[p + d]; return s; };
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (k[y * w + x]) body.push(y * w + x);
    const novy = b => { const u = { id: uzly.length, body: b, useky: [] }; u.x = b.reduce((a, q) => a + q % w, 0) / b.length; u.y = b.reduce((a, q) => a + Math.floor(q / w), 0) / b.length; for (const q of b) uzel[q] = u.id; uzly.push(u); return u; };
    // větvení = shluk bodů s aspoň třemi sousedy; co po jeho odebrání zbude, jsou prosté cesty
    for (const p of body) { if (uzel[p] >= 0 || sous(p) < 3) continue; const b = [p]; uzel[p] = 1e6; for (let i = 0; i < b.length; i++) for (const d of o) { const q = b[i] + d; if (k[q] && uzel[q] < 0 && sous(q) >= 3) { uzel[q] = 1e6; b.push(q); } } novy(b); }
    const bylo = new Uint8Array(k.length), dalsi = p => o.map(d => p + d).filter(q => k[q] && uzel[q] < 0 && !bylo[q]), uzlyU = p => o.map(d => p + d).filter(q => k[q] && uzel[q] >= 0);
    const vJ = new Set(uzly.flatMap(u => u.body)), stupC = p => o.filter(d => k[p + d] && !vJ.has(p + d)).length;
    for (const p of body) {
      if (vJ.has(p) || bylo[p] || uzel[p] >= 0 || stupC(p) > 1) continue;   // začíná se od kraje cesty; uzavřené kružnice nemají markant
      const c = [p]; bylo[p] = 1; for (let q = p; ;) { const n = dalsi(q); if (!n.length) break; q = n[0]; bylo[q] = 1; c.push(q); }
      const pripoj = (q, krome) => { const m = uzlyU(q).filter(n => vJ.has(n) && uzel[n] !== krome); return m.length ? m[0] : -1; };
      const A = pripoj(p, -1), posl = c[c.length - 1], B = c.length === 1 ? pripoj(p, A < 0 ? -1 : uzel[A]) : pripoj(posl, -1);
      if (c.length === 1 && A < 0) { novy([p]); continue; }                // osamocený bod
      const cesta = c.slice(); let ua, ub;
      if (A >= 0) { ua = uzel[A]; cesta.unshift(A); } else ua = novy([p]).id;
      if (B >= 0) { ub = uzel[B]; cesta.push(B); } else ub = novy([posl]).id;
      let L = 0; for (let i = 1; i < cesta.length; i++) L += Math.hypot(cesta[i] % w - cesta[i - 1] % w, Math.floor(cesta[i] / w) - Math.floor(cesta[i - 1] / w));
      const z = { id: useky.length, a: ua, b: ub, L, cesta }; useky.push(z); uzly[ua].useky.push(z.id); uzly[ub].useky.push(z.id);
    }
    return { uzly, useky };
  }
  function orezVybezky(k, w, h, mez) {          // krátké výběžky jsou jen drsnost okraje, ne markanty
    for (let kolo = 0; kolo < 3; kolo++) {
      const S = sitLinii(k, w, h); let n = 0;
      const hotove = new Set();                 // z jednoho větvení nejvýš jeden výběžek naráz, jinak by zmizel i konec linie
      for (const z of S.useky.slice().sort((p, q) => p.L - q.L)) {
        const a = S.uzly[z.a], b = S.uzly[z.b], ka = a.useky.length === 1, kb = b.useky.length === 1; if (ka === kb || z.L >= mez) continue;
        const u = ka ? b : a; if (hotove.has(u.id)) continue; hotove.add(u.id); for (const p of z.cesta) if (!u.body.includes(p)) k[p] = 0; n++;
      }
      if (!n) return S; ztenci(k, w, h);
    }
    return sitLinii(k, w, h);
  }
  function smerUseku(z, uid, w, delka) {        // směr, kterým úsek z uzlu vychází (matematický úhel)
    const c = z.a === uid ? z.cesta : z.cesta.slice().reverse(), i = Math.min(c.length - 1, delka), p = c[0], q = c[i];
    return Math.atan2(-(Math.floor(q / w) - Math.floor(p / w)), q % w - p % w);
  }
  const rozdilUhlu = (a, b) => { let d = (a - b) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return Math.abs(d); };

  /* Druhy markantů. Složené se poznají z tvaru sítě, délky jsou v násobcích rozteče linií. */
  const DRUHY = ['ukonceni', 'vidlice', 'ocko', 'hacek', 'mustek', 'carka', 'bod'], VZACNE = ['trojita', 'krizeni'];
  /* Místo, kde se sejdou čtyři větve (jeden uzel nebo dva těsně u sebe): 1 + 3 je trojitá vidlice, 2 + 2 překřížení. Rozhoduje, na kterou stranu
     podél linie větve míří. Hledá se jen u prstů, do kterých se vzácné markanty vkládají – starší zadání musí zůstat, jak byla. */
  function vzacny(S, w, lam, u, z) {
    const { uzly, useky } = S, b = z ? uzly[z.a === u.id ? z.b : z.a] : null, st = b ? { x: (u.x + b.x) / 2, y: (u.y + b.y) / 2 } : u, sm = [];
    for (const q of b ? [u, b] : [u]) for (const i of q.useky) { if (z && i === z.id) continue; const e = useky[i]; if (e.a === e.b) return null; const c = e.a === q.id ? e.cesta : e.cesta.slice().reverse(); if (e.L < 1.6 * lam && uzly[e.a === q.id ? e.b : e.a].useky.length === 1) return null; const p = c[Math.min(c.length - 1, Math.round(1.7 * lam))]; sm.push(Math.atan2(-(Math.floor(p / w) - st.y), p % w - st.x)); }
    if (sm.length !== 4) return null; let osa = 0, sx = 0, sy = 0; for (const a of sm) { sx += Math.cos(2 * a); sy += Math.sin(2 * a); } osa = Math.atan2(sy, sx) / 2;      // společná osa linií bez ohledu na smysl
    const kam = sm.map(a => Math.cos(a - osa)); if (kam.some(k => Math.abs(k) < 0.45)) return null; const n = kam.filter(k => k > 0).length; if (n === 0 || n === 4) return null;
    return { druh: n === 2 ? 'krizeni' : 'trojita', x: st.x, y: st.y, uhel: n === 1 ? osa + PI : osa };
  }
  function markanty(S, w, lam, plati, vzacne) {
    const { uzly, useky } = S, vys = [], pouzit = new Set(), n = uzly.map(u => u.useky.length);
    const pridej = (druh, uu, x, y, uhel, delka) => { for (const u of uu) pouzit.add(u.id); if (plati(x, y)) vys.push({ x, y, druh, uhel, delka: delka || 0, casti: uu.map(u => ({ x: u.x, y: u.y, druh: n[u.id] >= 3 ? 'vidlice' : 'ukonceni' })) }); };
    const stred = (a, b) => [(a.x + b.x) / 2, (a.y + b.y) / 2];
    for (const u of uzly) if (n[u.id] === 0) pridej('bod', [u], u.x, u.y, 0, 1);
    const volny = u => !pouzit.has(u.id);
    if (vzacne) {
      for (const u of uzly) if (n[u.id] === 4) { const v = vzacny(S, w, lam, u, null); if (v) pridej(v.druh, [u], v.x, v.y, v.uhel); }
      for (const z of useky.slice().sort((p, q) => p.L - q.L)) { const a = uzly[z.a], b = uzly[z.b]; if (a === b || z.L > 0.85 * lam || n[a.id] !== 3 || n[b.id] !== 3 || !volny(a) || !volny(b)) continue; const v = vzacny(S, w, lam, a, z); if (v) pridej(v.druh, [a, b], v.x, v.y, v.uhel, z.L); }
    }
    for (const z of useky) {                    // bod a krátká čárka: úsek s oběma konci volnými
      const a = uzly[z.a], b = uzly[z.b]; if (a === b || n[a.id] !== 1 || n[b.id] !== 1 || z.L > 3.2 * lam) continue;
      pridej(z.L < 0.75 * lam ? 'bod' : 'carka', [a, b], ...stred(a, b), smerUseku(z, a.id, w, 99), z.L);
    }
    for (const z of useky) {                    // očko: dvě větvení spojená dvěma krátkými úseky
      const a = uzly[z.a], b = uzly[z.b]; if (a === b || n[a.id] !== 3 || n[b.id] !== 3 || !volny(a) || !volny(b)) continue;
      const z2 = useky.find(q => q.id > z.id && ((q.a === z.a && q.b === z.b) || (q.a === z.b && q.b === z.a))); if (!z2 || z.L > 6 * lam || z2.L > 6 * lam) continue;
      pridej('ocko', [a, b], ...stred(a, b), Math.atan2(-(b.y - a.y), b.x - a.x), Math.hypot(a.x - b.x, a.y - b.y));
    }
    for (const z of useky) {                    // můstek: krátká spojka mezi dvěma průběžnými liniemi
      const a = uzly[z.a], b = uzly[z.b]; if (a === b || n[a.id] !== 3 || n[b.id] !== 3 || z.L > 2.4 * lam || !volny(a) || !volny(b)) continue;
      const pruchozi = u => { const q = u.useky.filter(i => i !== z.id).map(i => smerUseku(useky[i], u.id, w, 9)); return q.length === 2 && rozdilUhlu(q[0], q[1]) > 2.2; };
      if (pruchozi(a) && pruchozi(b)) pridej('mustek', [a, b], ...stred(a, b), smerUseku(z, a.id, w, 99), z.L);
    }
    for (const z of useky) {                    // háček: krátká větev, která brzy skončí
      const a = uzly[z.a], b = uzly[z.b]; if (a === b || z.L > 2.8 * lam) continue; const v = n[a.id] === 3 ? a : b, k = v === a ? b : a;
      if (n[v.id] === 3 && n[k.id] === 1 && volny(v) && volny(k)) pridej('hacek', [v, k], ...stred(v, k), smerUseku(z, v.id, w, 99), z.L);
    }
    for (const u of uzly) {
      if (!volny(u)) continue;
      if (n[u.id] === 1) pridej('ukonceni', [u], u.x, u.y, smerUseku(useky[u.useky[0]], u.id, w, 9));
      else if (n[u.id] >= 3) {                  // směr vidlice = mezi rameny, která spolu svírají nejmenší úhel
        const q = u.useky.map(i => { const z = useky[i]; return z.a === z.b ? 0 : smerUseku(z, u.id, w, 9); }); let nej = [9, 0];
        for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) { const d = rozdilUhlu(q[i], q[j]); if (d < nej[0]) nej = [d, Math.atan2(Math.sin(q[i]) + Math.sin(q[j]), Math.cos(q[i]) + Math.cos(q[j]))]; }
        pridej('vidlice', [u], u.x, u.y, nej[1]);
      }
    }
    return vys;
  }
  function rozbor(f, w, h, lam, plati) {
    const b = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (f[y * w + x] > 0 && plati(x, y)) b[y * w + x] = 1;
    const kostra = ztenci(b, w, h), sit = orezVybezky(kostra, w, h, 0.8 * lam); return { kostra, sit };
  }

  /* ---------- vložení složeného markantu dvojicí fázových poruch ---------- */
  function vlozSlozeny(P, druh, r, zakazane) {
    const { pole: f, licha, F2, lamStr: lam } = P, w = W, h = H, R = Math.round(5.4 * lam), dd = 2 * R + 1;
    const DELKY = { bod: [0.45, 0.75], carka: [1.3, 2.3], ocko: [1.7, 3.4], hacek: [1.4, 2.4], mustek: [0.9, 1.9] }[druh];
    for (let pokus = 0; pokus < 60; pokus++) {
      const x = r.cele(60, W - 60), y = r.cele(70, H - 90); if (obrys(x, y) > 0.42) continue;
      if (zakazane.some(z => Math.hypot(z.x - x, z.y - y) < z.r)) continue;
      const t0 = F2.idx[y * w + x] * PI / NS, T = [Math.cos(t0), -Math.sin(t0)], N = [Math.sin(t0), Math.cos(t0)];
      const A = new Float32Array(dd * dd), fi = new Float32Array(dd * dd);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const p = (y + j) * w + x + i, q = (j + R) * dd + i + R; let e = f[p], o = -licha[p]; const t = F2.idx[p] * PI / NS;
        if (Math.sin(t) * N[0] + Math.cos(t) * N[1] < 0) o = -o; A[q] = Math.hypot(e, o); fi[q] = Math.atan2(o, e);
      }
      const L = r.mezi(DELKY[0], DELKY[1]) * lam, zkus = [];
      for (let q = 0; q < 8; q++) for (const z of [1, -1]) for (const k of druh === 'mustek' ? [1, -1, 0.6, -0.6] : [0, 0.35, -0.35]) zkus.push([q / 8, z, k]);
      for (const [q, z, k] of r.zamichej(zkus)) {
        const c = [q * lam * N[0], q * lam * N[1]], a = [c[0] - T[0] * L / 2 - N[0] * k * lam / 2, c[1] - T[1] * L / 2 - N[1] * k * lam / 2], b = [c[0] + T[0] * L / 2 + N[0] * k * lam / 2, c[1] + T[1] * L / 2 + N[1] * k * lam / 2];
        const g = new Float32Array(dd * dd);
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
          const p = (j + R) * dd + i + R, m = 1 - hladce(2.1 * lam, 4.6 * lam, Math.hypot(i, j)); if (m <= 0) { g[p] = f[(y + j) * w + x + i]; continue; }
          const ux = i - a[0], uy = j - a[1], vx = i - b[0], vy = j - b[1], psi = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy), ut = m * Math.tanh(Math.hypot(ux, uy) / (0.3 * lam)) * Math.tanh(Math.hypot(vx, vy) / (0.3 * lam)) + 1 - m;
          g[p] = A[p] * ut * Math.cos(fi[p] + z * m * psi) * (1 + 0.15 * m);
        }
        const uvnitr = (i, j) => Math.hypot(i - R, j - R) < R - 2;
        if (vyjasni(g, dd, dd, uvnitr, lam, 10)) continue;
        const S = rozbor(g, dd, dd, lam, uvnitr), M = markanty(S.sit, dd, lam, (i, j) => Math.hypot(i - R, j - R) < R - 0.9 * lam);
        if (M.length !== 1 || M[0].druh !== druh || Math.hypot(M[0].x - R - c[0], M[0].y - R - c[1]) > 1.6 * lam) continue;
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) < 4.7 * lam) f[(y + j) * w + x + i] = g[(j + R) * dd + i + R];
        return { x: x + c[0], y: y + c[1], r: 8 * lam };
      }
    }
    return null;
  }

  /* ---------- vzácné markanty ----------
     Překřížení: dvě sousední linie se v jednom místě stáhnou k sobě, až splynou. Trojitá vidlice: vedle jedné linie začnou po obou stranách dvě nové,
     což jsou dvě stejné fázové poruchy; protější dvě leží o pár roztečí dál, takže tam vzniknou dva obyčejné markanty. Co opravdu vzniklo, řekne až rozbor. */
  function vlozVzacny(P, druh, r, zakazane) {
    const { pole: f, licha, F2, lamStr: lam } = P, w = W, kr = druh === 'krizeni', R = Math.round((kr ? 5.2 : 6.4) * lam), dd = 2 * R + 1, vn = (kr ? 2.2 : 3.5) * lam, ve = (kr ? 4.2 : 5.6) * lam, volno = (kr ? 3 : 4) * lam;
    for (let pokus = 0; pokus < 400; pokus++) {
      const x = r.cele(R + 4, W - R - 5), y = r.cele(R + 4, H - R - 5); if (obrys(x, y) > 0.34 || zakazane.some(z => Math.hypot(z.x - x, z.y - y) < z.r + volno)) continue;
      const t0 = F2.idx[y * w + x] * PI / NS, T = [Math.cos(t0), -Math.sin(t0)], N = [Math.sin(t0), Math.cos(t0)], A = new Float32Array(dd * dd), fi = new Float32Array(dd * dd); let rovne = true;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const p = (y + j) * w + x + i, q = (j + R) * dd + i + R, e = f[p]; let o = -licha[p]; const t = F2.idx[p] * PI / NS, c = Math.sin(t) * N[0] + Math.cos(t) * N[1]; if (Math.abs(c) < 0.8 && i * i + j * j < vn * vn) rovne = false;
        if (c < 0) o = -o; A[q] = Math.hypot(e, o); fi[q] = Math.atan2(o, e);
      }
      if (!rovne) continue; const uvnitr = (i, j) => Math.hypot(i - R, j - R) < R - 2, zkus = [], kde = (i, j) => Math.hypot(i - R, j - R) < R - 0.9 * lam;
      const g0 = new Float32Array(dd * dd); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) g0[(j + R) * dd + i + R] = f[(y + j) * w + x + i]; vyjasni(g0, dd, dd, uvnitr, lam, 12); const M0 = markanty(rozbor(g0, dd, dd, lam, uvnitr).sit, dd, lam, kde, true);
      for (let q = 0; q < 8; q++) for (const z of [1, -1]) zkus.push([q / 8, z]);
      for (const [q, z] of r.zamichej(zkus)) {
        const c = [q * lam * N[0], q * lam * N[1]], g = new Float32Array(dd * dd), L1 = r.mezi(2.5, 3.1) * lam, L2 = r.mezi(2.5, 3.1) * lam;
        const S1 = kr ? null : [[c[0] + 0.22 * lam * N[0], c[1] + 0.22 * lam * N[1], c[0] + z * T[0] * L1 + 0.75 * lam * N[0], c[1] + z * T[1] * L1 + 0.75 * lam * N[1], 1], [c[0] - 0.22 * lam * N[0], c[1] - 0.22 * lam * N[1], c[0] + z * T[0] * L2 - 0.75 * lam * N[0], c[1] + z * T[1] * L2 - 0.75 * lam * N[1], -1]];
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
          const p = (j + R) * dd + i + R, m = 1 - hladce(vn, ve, Math.hypot(i, j)); if (m <= 0) { g[p] = f[(y + j) * w + x + i]; continue; }
          if (kr) {
            const a = i - c[0], b = j - c[1], u = a * T[0] + b * T[1], v = a * N[0] + b * N[1], s = 0.44 * lam * Math.exp(-u * u / (2 * (0.8 * lam) ** 2)) * Math.exp(-Math.abs(v) / (1.5 * lam)) * m * Math.tanh(v / (0.2 * lam)); g[p] = kubicky(f, W, H, x + i + s * N[0], y + j + s * N[1]) + 1.9 * m * Math.exp(-u * u / (2 * (0.62 * lam) ** 2) - v * v / (2 * (0.24 * lam) ** 2)); continue;
          }
          let psi = 0, ut = 1; for (const [ax, ay, bx, by] of S1) { const ux = i - ax, uy = j - ay, vx = i - bx, vy = j - by; psi += Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); ut *= Math.tanh(Math.hypot(ux, uy) / (0.3 * lam)) * Math.tanh(Math.hypot(vx, vy) / (0.3 * lam)); }
          g[p] = A[p] * (m * ut + 1 - m) * Math.cos(fi[p] + z * m * psi) * (1 + 0.15 * m);
        }
        if (vyjasni(g, dd, dd, uvnitr, lam, 12)) continue;
        const S = rozbor(g, dd, dd, lam, uvnitr), M = markanty(S.sit, dd, lam, kde, true), hl = M.filter(m => m.druh === druh && Math.hypot(m.x - R - c[0], m.y - R - c[1]) < 1.2 * lam); if (hl.length !== 1) continue;
        // co v okolí bylo, musí zůstat; přibýt smí jen hledaný markant a u trojité vidlice dva obyčejné, aspoň dvě rozteče od ní
        const zbyle = M.filter(m => m !== hl[0]); let chybi = 0; for (const q of M0) { const k = zbyle.findIndex(m => m.druh === q.druh && Math.hypot(m.x - q.x, m.y - q.y) < 0.8 * lam); if (k >= 0) zbyle.splice(k, 1); else if (Math.hypot(q.x - R, q.y - R) < R - 2 * lam) chybi++; }
        if (chybi || zbyle.length !== (kr ? 0 : 2) || zbyle.some(m => (m.druh !== 'ukonceni' && m.druh !== 'vidlice') || Math.hypot(m.x - hl[0].x, m.y - hl[0].y) < 2 * lam)) continue;
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) < ve + 0.1 * lam) f[(y + j) * w + x + i] = g[(j + R) * dd + i + R];
        return { x: x + c[0], y: y + c[1], r: 4.5 * lam };
      }
    }
    return null;
  }

  /* ---------- předloha prstu ---------- */
  /* volby: typ, seed, roztec (body, 9 = 0,46 mm), slozene (kolik složených markantů vložit), stejnePole (seed pole směrů –
     dva různé prsty se stejným celkovým vzorem, ale jinými liniemi) */
  function predloha(volby, P0) {
    const seed = volby.seed >>> 0, rp = nahoda(smisej(volby.seedPole === undefined ? seed : volby.seedPole, 'pole')), r = nahoda(smisej(seed, 'linie'));
    const v = rozvrh(volby.typ, rp), zaklad = volby.roztec || rp.mezi(8.3, 9.9);
    const P = rust(v, rp, { roztec: zaklad, kroku: 28, sum: r, pamet: P0 || pamet() });
    const lam = P.lamStr = P.soucetLam / P.poctLam;
    const licha = P.licha = new Float32Array(W * H), g = new Float32Array(W * H); filtruj(P.F2, P.pole, g, licha); let m = 0, k = 0;
    for (let p = 0; p < g.length; p++) if (g[p]) { m += Math.hypot(g[p], licha[p]); k++; } m = 1 / (m / k); for (let p = 0; p < g.length; p++) { g[p] *= m; licha[p] *= m; } P.pole = g;
    // složené markanty: poměr zhruba podle toho, co je v terminologii běžné, počty jsou volba stránky
    const zak = v.jadra.concat(v.delty).map(b => ({ x: b.x, y: b.y, r: 5.2 * lam })), chci = volby.slozene === undefined ? 6 : volby.slozene, poradi = [];
    while (poradi.length < chci) poradi.push(...r.zamichej(['ocko', 'hacek', 'carka', 'mustek', 'bod', 'ocko', 'carka', 'hacek'])); poradi.length = chci;
    const v1 = rozbor(g, W, H, lam, naPrstu); for (const u of v1.sit.uzly) if (u.useky.length !== 2) zak.push({ x: u.x, y: u.y, r: 3.9 * lam });
    let vlozeno = 0; for (const d of poradi) { const z = vlozSlozeny(P, d, r, zak); if (z) { zak.push(z); vlozeno++; } }
    let vzacnych = 0; if (volby.vzacne) {        // vlastní náhoda, ať zbytek prstu zůstane týž jako bez nich
      const rv = nahoda(smisej(seed, 'vzacne')), po = rv.zamichej(VZACNE); zak.length = v.jadra.length + v.delty.length; for (const u of rozbor(g, W, H, lam, naPrstu).sit.uzly) if (u.useky.length !== 2) zak.push({ x: u.x, y: u.y, r: 0 });
      for (let i = 0; i < volby.vzacne; i++) { const z = vlozVzacny(P, po[i % 2], rv, zak); if (z) { zak.push(z); vzacnych++; } }
    }
    const nejasne = vyjasni(g, W, H, (x, y) => obrysC(x, y) <= 1.02, lam, 30);
    const { kostra, sit } = rozbor(g, W, H, lam, naPrstu), M = markanty(sit, W, lam, (x, y) => obrys(x, y) < 0.9, !!volby.vzacne);
    M.sort((a, b) => a.y - b.y || a.x - b.x).forEach((q, i) => { q.id = i; });
    // těsně u jádra a delty se linie stáčejí tak prudce, že druh markantu bývá sporný i pro člověka – nehodnotí se
    for (const q of M) q.sporny = v.jadra.concat(v.delty).some(b => q.casti.some(c => Math.hypot(c.x - b.x, c.y - b.y) < 1.8 * lam));
    const po = pory(kostra, sit, r), F = { typ: volby.typ, seed, W, H, pole: g, lam, zaklad, jadra: v.jadra, delty: v.delty, vybeh: volby.typ === 'smycka_l' ? 'l' : volby.typ === 'smycka_p' ? 'p' : v.vybeh || null, kostra, markanty: M, pory: po, vlozeno, vzacnych, nejasne, smer: P.smer, roztec: P.roztec };
    F.pocitani = pocetLinii(F); return F;
  }
  /* póry: na hřebenu linie, 9–18 na centimetr délky, průměr 0,07–0,13 mm */
  function pory(kostra, sit, r) {
    const v = [];
    for (const z of sit.useky) { let d = r.mezi(3, 15); for (let i = 1; i < z.cesta.length; i++) { d -= 1.15; if (d > 0) continue; const p = z.cesta[i], K = Math.min(i, z.cesta.length - 1 - i); d = r.mezi(11, 21.5); if (K > 3) v.push({ x: p % W + r.mezi(-0.5, 0.5), y: Math.floor(p / W) + r.mezi(-0.5, 0.5), r: r.mezi(0.7, 1.25) }); } }
    return v;
  }
  /* Počet linií mezi deltou a jádrem (smyčky): oba body se posadí na nejbližší linii a samy se nepočítají. */
  function pocetLinii(F) {
    if (F.typ !== 'smycka_l' && F.typ !== 'smycka_p') return null;
    const naLinii = b => { let n = null, d = 1e9; const R = 12; for (let y = Math.round(b.y) - R; y <= b.y + R; y++) for (let x = Math.round(b.x) - R; x <= b.x + R; x++) if (F.kostra[y * W + x]) { const q = Math.hypot(x - b.x, y - b.y); if (q < d) { d = q; n = { x, y }; } } return n; };
    const C = naLinii(F.jadra[0]), D = naLinii(F.delty[0]); if (!C || !D) return null;
    const L = Math.hypot(C.x - D.x, C.y - D.y), n = Math.ceil(L * 4), pruseciky = []; let zac = -1, prvni = true;
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = D.x + (C.x - D.x) * u, y = D.y + (C.y - D.y) * u, na = kubicky(F.pole, W, H, x, y) > 0;
      if (na && zac < 0) zac = i; else if (!na && zac >= 0) { if (!prvni) { const s = (zac + i) / 2 / n; pruseciky.push({ x: D.x + (C.x - D.x) * s, y: D.y + (C.y - D.y) * s }); } prvni = false; zac = -1; }
    }
    return { C, D, pocet: pruseciky.length, pruseciky };
  }

  return { W, H, MM, JAS, DRUHY, VZACNE, pamet, zapamatuj, predloha, vyjasni, ztenci, sitLinii, markanty, rozbor, pocetLinii, rozdilUhlu, TYPY, nahoda, seedZ, smisej, hladkySum, pocetSumu, rozvrh, smerFn, roztecFn, rust, filtruj, sytost, kubicky, obrys, naPrstu, hladce };
});
