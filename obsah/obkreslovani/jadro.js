/* Obkreslování kamerou – jádro bez DOM (testy: node _test/obkreslovani_test.js).
   Body jsou {x, y} v CSS pixelech scény, rohy předlohy v pořadí
   levý horní, pravý horní, pravý dolní, levý dolní. */
(function (koren) {
  'use strict';

  // ---------- geometrie ----------

  /** Homografie zobrazující 4 body `z` na 4 body `na` (h8 = 1). Vrací 9 čísel nebo null. */
  function homografie(z, na) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const { x, y } = z[i], u = na[i].x, v = na[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const h = resSoustavu(A, b);
    return h ? [...h, 1] : null;
  }

  /** Gaussova eliminace s výběrem hlavního prvku. */
  function resSoustavu(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let s = 0; s < n; s++) {
      let max = s;
      for (let r = s + 1; r < n; r++) if (Math.abs(M[r][s]) > Math.abs(M[max][s])) max = r;
      if (Math.abs(M[max][s]) < 1e-12) return null;
      [M[s], M[max]] = [M[max], M[s]];
      for (let r = 0; r < n; r++) {
        if (r === s) continue;
        const f = M[r][s] / M[s][s];
        if (f) for (let c = s; c <= n; c++) M[r][c] -= f * M[s][c];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  /** Použije homografii na bod. */
  function promitni(h, p) {
    const w = h[6] * p.x + h[7] * p.y + h[8];
    return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
  }

  /** CSS matrix3d pro prvek w×h (transform-origin 0 0), jehož rohy mají skončit v `rohy`. */
  function matice3d(w, h, rohy) {
    const H = homografie([{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }], rohy);
    if (!H) return null;
    const c = [H[0], H[3], 0, H[6], H[1], H[4], 0, H[7], 0, 0, 1, 0, H[2], H[5], 0, H[8]];
    return 'matrix3d(' + c.map(v => +v.toPrecision(10)).join(',') + ')';
  }

  /** Je čtyřúhelník konvexní (a nedegenerovaný)? Jen takový má smysl jako perspektiva. */
  function jeKonvexni(r) {
    let znam = 0;
    for (let i = 0; i < 4; i++) {
      const a = r[i], b = r[(i + 1) % 4], c = r[(i + 2) % 4];
      const k = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(k) < 1e-6) return false;
      const s = Math.sign(k);
      if (znam && s !== znam) return false;
      znam = s;
    }
    return true;
  }

  /** Rohy obrázku w×h vystředěné ve scéně W×H, zabírající podíl `podil` (0–1). */
  function rohyNaStred(w, h, W, H, podil = 0.9) {
    const s = Math.min(W * podil / w, H * podil / h);
    const sw = w * s, sh = h * s, x = (W - sw) / 2, y = (H - sh) / 2;
    return [{ x, y }, { x: x + sw, y }, { x: x + sw, y: y + sh }, { x, y: y + sh }];
  }

  /** Podobnostní zobrazení (posun + měřítko + otočení) dané dvojicí bodů před a po. */
  function podobnost(a1, a2, b1, b2) {
    const ax = a2.x - a1.x, ay = a2.y - a1.y, bx = b2.x - b1.x, by = b2.y - b1.y;
    const d = ax * ax + ay * ay;
    if (d < 1e-6) return p => ({ x: p.x + b1.x - a1.x, y: p.y + b1.y - a1.y });
    // s = (b2-b1)/(a2-a1) v komplexních číslech
    const sr = (bx * ax + by * ay) / d, si = (by * ax - bx * ay) / d;
    return p => {
      const dx = p.x - a1.x, dy = p.y - a1.y;
      return { x: b1.x + sr * dx - si * dy, y: b1.y + si * dx + sr * dy };
    };
  }

  /** Zvětšení `f` a otočení o `uhel` (rad) kolem bodu `s`. */
  function kolemBodu(s, f, uhel) {
    const c = Math.cos(uhel) * f, n = Math.sin(uhel) * f;
    return p => {
      const dx = p.x - s.x, dy = p.y - s.y;
      return { x: s.x + c * dx - n * dy, y: s.y + n * dx + c * dy };
    };
  }

  const teziste = r => ({ x: r.reduce((a, p) => a + p.x, 0) / r.length, y: r.reduce((a, p) => a + p.y, 0) / r.length });
  const vzd = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  /** Zruší perspektivu: obdélník s poměrem w:h, se stejným těžištěm, otočením horní hrany a podobnou velikostí. */
  function bezPerspektivy(r, w, h) {
    const t = teziste(r);
    const uhel = Math.atan2(r[1].y - r[0].y + r[2].y - r[3].y, r[1].x - r[0].x + r[2].x - r[3].x);
    const sirka = (vzd(r[0], r[1]) + vzd(r[3], r[2])) / 2, vyska = (vzd(r[0], r[3]) + vzd(r[1], r[2])) / 2;
    const s = Math.sqrt(sirka * vyska / (w * h)) || 1;
    const hw = w * s / 2, hh = h * s / 2, c = Math.cos(uhel), n = Math.sin(uhel);
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ({ x: t.x + c * x - n * y, y: t.y + n * x + c * y }));
  }

  /** Otočení předlohy o 90° kolem jejího těžiště (smer = 1 doprava, -1 doleva). */
  function otoc90(r, smer) {
    return r.map(kolemBodu(teziste(r), 1, smer * Math.PI / 2));
  }

  /** Přepočet rohů po změně velikosti scény z (W1,H1) na (W2,H2): kolem středu, stejným měřítkem. */
  function preskaluj(r, W1, H1, W2, H2) {
    if (!(W1 > 0 && H1 > 0)) return r;
    const s = Math.min(W2 / W1, H2 / H1);
    return r.map(p => ({ x: W2 / 2 + (p.x - W1 / 2) * s, y: H2 / 2 + (p.y - H1 / 2) * s }));
  }

  /** Zobrazení videa vw×vh v rámu W×H s object-fit: cover → {k, ox, oy}. */
  function pokryti(vw, vh, W, H) {
    const k = Math.max(W / vw, H / vh);
    return { k, ox: (W - vw * k) / 2, oy: (H - vh * k) / 2, vw, vh };
  }

  /**
   * Přepočet bodů scény, aby zůstaly na stejném místě obrazu kamery při změně mapování videa.
   * Počítá v poměrných souřadnicích záběru (0–1), takže sedí i po změně rozlišení téže kamery
   * (720p → 1080p má stejný záběr, ale jiné pixely).
   */
  function podleVidea(r, m1, m2) {
    const sx1 = m1.k * (m1.vw || 1), sy1 = m1.k * (m1.vh || 1), sx2 = m2.k * (m2.vw || 1), sy2 = m2.k * (m2.vh || 1);
    return r.map(p => ({ x: (p.x - m1.ox) / sx1 * sx2 + m2.ox, y: (p.y - m1.oy) / sy1 * sy2 + m2.oy }));
  }

  /** Je bod uvnitř konvexního čtyřúhelníku? */
  function uvnitr(r, p) {
    let znam = 0;
    for (let i = 0; i < 4; i++) {
      const a = r[i], b = r[(i + 1) % 4];
      const s = Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
      if (!s) continue;
      if (znam && s !== znam) return false;
      znam = s;
    }
    return true;
  }

  // ---------- úprava obrazu ----------

  const jas = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  function hexNaRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = m ? parseInt(m[1], 16) : 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /** Faktor kontrastu pro hodnotu -100…100. */
  function faktorKontrastu(k) {
    const c = Math.max(-100, Math.min(100, +k || 0)) * 2.55;
    return (259 * (c + 255)) / (255 * (259 - c));
  }

  /** Rozmazání 3×3 jasové mapy (potlačí šum před hledáním hran). */
  function rozmaz(L, w, h) {
    const V = new Float32Array(L.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          s += L[yy * w + xx]; n++;
        }
      }
      V[y * w + x] = s / n;
    }
    return V;
  }

  /** Zesílení čar: maximum alfy v okolí o poloměru r. */
  function zesil(A, w, h, r) {
    if (r < 1) return A;
    // oddělitelný maximový filtr: řádky, pak sloupce
    const T = new Uint8ClampedArray(A.length), V = new Uint8ClampedArray(A.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let m = 0;
      for (let d = -r; d <= r; d++) { const xx = x + d; if (xx >= 0 && xx < w && A[y * w + xx] > m) m = A[y * w + xx]; }
      T[y * w + x] = m;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let m = 0;
      for (let d = -r; d <= r; d++) { const yy = y + d; if (yy >= 0 && yy < h && T[yy * w + x] > m) m = T[yy * w + x]; }
      V[y * w + x] = m;
    }
    return V;
  }

  /**
   * Úprava předlohy. `d` = RGBA pole w×h (Uint8ClampedArray), mění se na místě.
   * n.rezim: 'original' | 'seda' | 'obrys' | 'cary' | 'zony'
   * n.kontrast -100…100, n.jas -100…100, n.negativ (original, seda),
   * n.prah 0…255 (obrys, cary), n.tloustka 0…3 (obrys, cary, obrysy zón),
   * n.barva '#rrggbb' (čáry, obrysy zón), n.invert (cary: obtahuje světlé),
   * n.urovne 2…8 a n.obrysyZon (zony = tónové zóny pro malíře).
   */
  function uprav(d, w, h, n) {
    const rezim = n.rezim || 'original';
    if (rezim === 'original' || rezim === 'seda') {
      const f = faktorKontrastu(n.kontrast), posun = Math.max(-100, Math.min(100, +n.jas || 0)) * 2.55;
      const neg = !!n.negativ;
      if (f === 1 && !posun && !neg && rezim === 'original') return d;
      for (let i = 0; i < d.length; i += 4) {
        if (rezim === 'seda') { const l = jas(d, i); d[i] = d[i + 1] = d[i + 2] = l; }
        for (let k = 0; k < 3; k++) {
          let v = f * (d[i + k] - 128) + 128 + posun;
          if (neg) v = 255 - v;
          d[i + k] = v;
        }
      }
      return d;
    }
    const N = w * h, L = new Float32Array(N);
    for (let p = 0, i = 0; p < N; p++, i += 4) {
      // průhledné části předlohy (PNG) ber jako bílý papír
      const a = d[i + 3] / 255;
      L[p] = jas(d, i) * a + 255 * (1 - a);
    }
    const prah = Math.max(0, Math.min(255, +n.prah || 0));
    let A = new Uint8ClampedArray(N);
    if (rezim === 'zony') return zony(d, w, h, L, n);
    if (rezim === 'cary') {
      for (let p = 0; p < N; p++) {
        const tmave = n.invert ? L[p] - prah : prah - L[p];   // kladné = obtahovat
        A[p] = Math.max(0, Math.min(255, tmave * 8 + 128));     // měkký okraj ±16 úrovní
      }
      A = zesil(A, w, h, Math.round(+n.tloustka || 0));
    } else {
      A = hrany(L, w, h, n);
      // tloušťka čar podle velikosti zpracovaného obrázku, ať je na displeji podobná
      const r = Math.round((+n.tloustka || 0) * Math.max(1, Math.max(w, h) / 900));
      A = zesil(A, w, h, r);
      if (r > 0) { const V = rozmaz(Float32Array.from(A), w, h); for (let p = 0; p < N; p++) A[p] = Math.min(255, V[p] * 1.6); }
    }
    const [r, gg, b] = hexNaRgb(n.barva || '#ff2a2a');
    for (let p = 0, i = 0; p < N; p++, i += 4) { d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = A[p]; }
    return d;
  }

  /** Gaussovo rozmazání (oddělitelné), sigma v pixelech. */
  function gauss(L, w, h, sigma) {
    if (!(sigma > 0.3)) return L;
    const r = Math.max(1, Math.ceil(sigma * 2.5)), k = new Float32Array(2 * r + 1);
    let soucet = 0;
    for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); soucet += k[i + r]; }
    for (let i = 0; i < k.length; i++) k[i] /= soucet;
    const T = new Float32Array(w * h), V = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const ry = y * w;
      for (let x = 0; x < w; x++) {
        let t = 0;
        for (let i = -r; i <= r; i++) { const xx = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i; t += L[ry + xx] * k[i + r]; }
        T[ry + x] = t;
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let t = 0;
      for (let i = -r; i <= r; i++) { const yy = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i; t += T[yy * w + x] * k[i + r]; }
      V[y * w + x] = t;
    }
    return V;
  }

  /**
   * Detekce hran po vzoru Cannyho: Gauss (n.vyhlazeni = sigma) → Sobel → velikost normovaná
   * podle 99. percentilu (citlivost nezávisí na kontrastu fotky) → ztenčení na jednu linku
   * (potlačení nemaxim) → dvojitý práh s propojením (n.prah = horní 0–255, dolní 45 %)
   * → odstranění drobných útržků kratších než n.drobnosti px. Vrací alfu 0/255.
   */
  function hrany(L, w, h, n) {
    const N = w * h, B = gauss(L, w, h, n.vyhlazeni == null ? 1.4 : +n.vyhlazeni);
    const M = new Float32Array(N), D = new Uint8Array(N);
    let max = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const gx = B[p - w + 1] + 2 * B[p + 1] + B[p + w + 1] - B[p - w - 1] - 2 * B[p - 1] - B[p + w - 1];
      const gy = B[p + w - 1] + 2 * B[p + w] + B[p + w + 1] - B[p - w - 1] - 2 * B[p - w] - B[p - w + 1];
      const m = Math.hypot(gx, gy);
      M[p] = m; if (m > max) max = m;
      // směr gradientu do 4 sektorů: 0 = vodorovně, 1 = 45°, 2 = svisle, 3 = 135°
      let u = Math.atan2(gy, gx) * 4 / Math.PI; if (u < 0) u += 4;
      D[p] = Math.round(u) % 4;
    }
    const A = new Uint8ClampedArray(N);
    if (max < 1e-6) return A;
    // 99. percentil nenulových velikostí → 255
    const KOSE = 1024, hist = new Uint32Array(KOSE);
    let nenul = 0;
    for (let p = 0; p < N; p++) if (M[p] > 0) { hist[Math.min(KOSE - 1, (M[p] / max * KOSE) | 0)]++; nenul++; }
    let k = 0, kum = 0;
    while (k < KOSE - 1 && kum + hist[k] < nenul * 0.99) kum += hist[k++];
    // ploché obrázky: percentil nesmí zesílit šum – drží se aspoň 8 % maxima a 20 jednotek jasu
    const q = Math.max((k + 1) / KOSE * max, max * 0.08, 80);
    const S = 255 / q;
    // ztenčení: bod zůstane, jen když je maximem ve směru gradientu
    const T = new Float32Array(N);
    const sousede = [[1, 0], [1, 1], [0, 1], [-1, 1]];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x, m = M[p];
      if (!m) continue;
      const [dx, dy] = sousede[D[p]], o = dy * w + dx;
      if (m >= M[p + o] && m > M[p - o]) T[p] = Math.min(255, m * S);
    }
    const hi = Math.max(0, Math.min(255, +n.prah || 0)), lo = hi * 0.45;
    // dvojitý práh: silné body jsou semínka, slabé se přidají, jen když na ně navazují
    const fronta = new Int32Array(N);
    let ko = 0;
    for (let p = 0; p < N; p++) if (T[p] > hi && hi < 255) { A[p] = 255; fronta[ko++] = p; }
    for (let hl = 0; hl < ko; hl++) {
      const p = fronta[hl], x = p % w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx; if (xx < 0 || xx >= w) continue;
        const q2 = p + dy * w + dx; if (q2 < 0 || q2 >= N) continue;
        if (!A[q2] && T[q2] > lo) { A[q2] = 255; fronta[ko++] = q2; }
      }
    }
    // drobnosti: souvislé útržky menší než n.drobnosti bodů pryč
    const min = Math.max(0, Math.round(+n.drobnosti || 0));
    if (min > 1) {
      const vid = new Uint8Array(N), komp = new Int32Array(N);
      for (let s = 0; s < N; s++) {
        if (!A[s] || vid[s]) continue;
        let hl = 0, kk = 0; komp[kk++] = s; vid[s] = 1;
        while (hl < kk) {
          const p = komp[hl++], x = p % w;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= w) continue;
            const q2 = p + dy * w + dx; if (q2 < 0 || q2 >= N) continue;
            if (A[q2] && !vid[q2]) { vid[q2] = 1; komp[kk++] = q2; }
          }
        }
        if (kk < min) for (let i = 0; i < kk; i++) A[komp[i]] = 0;
      }
    }
    return A;
  }

  /**
   * Barva do průhlednosti (jako „Color to Alpha“ v GIMPu): z každého pixelu odečte co nejvíc klíčové
   * barvy, zbytek je průhledný – měkké okraje a antialiasing zůstanou čisté. `prah` 0–1:
   * co má po odečtení krytí pod prahem, zmizí úplně (zbytek se roztáhne na 0–1).
   */
  function barvaDoPruhlednosti(d, hex, prah = 0) {
    const kl = hexNaRgb(hex), t = Math.max(0, Math.min(0.99, +prah || 0));
    for (let i = 0; i < d.length; i += 4) {
      let a = 0;
      for (let c = 0; c < 3; c++) {
        const v = d[i + c] / 255, k = kl[c] / 255;
        const ac = v > k ? (v - k) / (1 - k || 1) : v < k ? (k - v) / (k || 1) : 0;
        if (ac > a) a = ac;
      }
      let a2 = t > 0 ? Math.max(0, (a - t) / (1 - t)) : a;
      if (a > 1e-4) for (let c = 0; c < 3; c++) {
        const k = kl[c] / 255;
        d[i + c] = Math.max(0, Math.min(255, ((d[i + c] / 255 - k) / a + k) * 255));
      }
      d[i + 3] = Math.round(d[i + 3] * Math.min(1, a2));
    }
    return d;
  }

  /** Tónové zóny: jas rozdělený do n.urovne stupňů šedi (zóny pro malbu), volitelně s obrysy hranic zón. */
  function zony(d, w, h, L, n) {
    const u = Math.max(2, Math.min(8, Math.round(+n.urovne || 4)));
    const B = rozmaz(rozmaz(L, w, h), w, h), Z = new Uint8Array(w * h);
    for (let p = 0; p < Z.length; p++) Z[p] = Math.min(u - 1, Math.floor(B[p] / 256 * u));
    let A = new Uint8ClampedArray(w * h);
    if (n.obrysyZon) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if ((x + 1 < w && Z[p + 1] !== Z[p]) || (y + 1 < h && Z[p + w] !== Z[p])) A[p] = 255;
      }
      // tloušťka jako u obrysu: úměrná velikosti obrázku, ať čára po zmenšení na displej nezmizí
      A = zesil(A, w, h, Math.max(0, Math.round((+n.tloustka || 0) * Math.max(1, Math.max(w, h) / 900)) - 1));
    }
    const [r, g, b] = hexNaRgb(n.barva || '#ff2a2a');
    for (let p = 0, i = 0; p < Z.length; p++, i += 4) {
      const t = A[p] / 255, v = Math.round(Z[p] * 255 / (u - 1));
      d[i] = v + (r - v) * t; d[i + 1] = v + (g - v) * t; d[i + 2] = v + (b - v) * t; d[i + 3] = 255;
    }
    return d;
  }

  /** Rozměr zpracovávaného obrázku: delší strana nejvýš `max`. */
  function zmensi(w, h, max) {
    const s = Math.min(1, max / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
  }

  /** Čáry mřížky: předloha rozdělená na `sl` stejných sloupců a `ra` stejných řádků (bez okrajů). */
  function mrizka(w, h, sl, ra) {
    sl = Math.max(0, Math.round(+sl || 0)); ra = ra == null ? sl : Math.max(0, Math.round(+ra || 0));
    if (!sl || !ra) return { svisle: [], vodorovne: [], aktivni: false };
    const svisle = [], vodorovne = [];
    for (let i = 1; i < sl; i++) svisle.push(w * i / sl);
    for (let j = 1; j < ra; j++) vodorovne.push(h * j / ra);
    return { svisle, vodorovne, aktivni: true, sloupcu: sl, radku: ra };
  }

  /** Hranice buněk mřížky včetně 0 a okraje. */
  function bunky(w, h, sl, ra) {
    const m = mrizka(w, h, sl, ra);
    return { sloupce: [0, ...m.svisle, w], radky: [0, ...m.vodorovne, h] };
  }

  /** Osy předlohy (svislá a vodorovná středem) jako dvojice bodů v pixelech předlohy. */
  function osy(w, h) {
    return [[{ x: w / 2, y: 0 }, { x: w / 2, y: h }], [{ x: 0, y: h / 2 }, { x: w, y: h / 2 }]];
  }

  /** Popisek pole jako v šachu/tabulce: sloupec písmenem (A…Z, AA…), řádek číslem od 1. */
  function popisPole(i, j) {
    let s = '', n = i;
    do { s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return s + (j + 1);
  }

  /** Rohy pole (i, j) v pixelech předlohy. */
  function rohyPole(w, h, sl, ra, i, j) {
    const b = bunky(w, h, sl, ra);
    const x0 = b.sloupce[i], x1 = b.sloupce[i + 1], y0 = b.radky[j], y1 = b.radky[j + 1];
    if (x1 === undefined || y1 === undefined) return null;
    return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  }

  /** Pole mřížky pod bodem (v pixelech předlohy), nebo null mimo předlohu. */
  function poleVBode(w, h, sl, ra, p) {
    if (!mrizka(w, h, sl, ra).aktivni || p.x < 0 || p.y < 0 || p.x > w || p.y > h) return null;
    const b = bunky(w, h, sl, ra);
    let i = 0, j = 0;
    while (i < b.sloupce.length - 2 && p.x >= b.sloupce[i + 1]) i++;
    while (j < b.radky.length - 2 && p.y >= b.radky[j + 1]) j++;
    return { i, j };
  }

  /** Další / předchozí pole po řádcích (krok ±1), s přetečením na začátek. */
  function dalsiPole(w, h, sl, ra, akt, krok) {
    const b = bunky(w, h, sl, ra), S = b.sloupce.length - 1, R = b.radky.length - 1, N = S * R;
    const k = (((akt ? akt.j * S + akt.i : -1) + krok) % N + N) % N;
    return { i: k % S, j: Math.floor(k / S) };
  }

  // ---------- rozměry a papír ----------

  /** Formáty papíru v mm (šířka × výška na výšku). */
  const FORMATY = {
    A6: [105, 148], A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841],
    B5: [176, 250], B4: [250, 353], Letter: [215.9, 279.4], Legal: [215.9, 355.6]
  };
  const obdelnik = (w, h) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];

  /** Střed, šířka, výška (průměry protějších hran) a úhel horní hrany čtyřúhelníku. */
  function rozmery(r) {
    const t = teziste(r);
    return {
      x: t.x, y: t.y,
      sirka: (vzd(r[0], r[1]) + vzd(r[3], r[2])) / 2,
      vyska: (vzd(r[0], r[3]) + vzd(r[1], r[2])) / 2,
      uhel: Math.atan2(r[1].y - r[0].y + r[2].y - r[3].y, r[1].x - r[0].x + r[2].x - r[3].x)
    };
  }

  /** Obdélník daný středem, rozměry a úhlem. */
  function rohyZRozmeru(x, y, sirka, vyska, uhel) {
    const c = Math.cos(uhel), n = Math.sin(uhel), hw = sirka / 2, hh = vyska / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([a, b]) => ({ x: x + c * a - n * b, y: y + n * a + c * b }));
  }

  /** Zmenšená šedá mapa jasu z RGBA (pro hledání papíru a hlídání posunu). */
  function sedaMapa(d, w, h, cilW) {
    const s = Math.min(1, cilW / w), sw = Math.max(1, Math.round(w * s)), sh = Math.max(1, Math.round(h * s));
    const L = new Float32Array(sw * sh), krok = w / sw;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      // průměr bloku (stačí řídké vzorky 2×2)
      let t = 0, n = 0;
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const xx = Math.min(w - 1, Math.floor((x + (a + 0.5) / 2) * krok)), yy = Math.min(h - 1, Math.floor((y + (b + 0.5) / 2) * krok));
        t += jas(d, (yy * w + xx) * 4); n++;
      }
      L[y * sw + x] = t / n;
    }
    return { L, w: sw, h: sh, meritko: krok };
  }

  /** Otsuův práh histogramu jasu. */
  function otsu(L) {
    const hist = new Float64Array(256);
    for (let i = 0; i < L.length; i++) hist[Math.max(0, Math.min(255, L[i] | 0))]++;
    let soucet = 0; for (let i = 0; i < 256; i++) soucet += i * hist[i];
    let wB = 0, sB = 0, max = -1, prah = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      const wF = L.length - wB; if (!wF) break;
      sB += t * hist[t];
      const mB = sB / wB, mF = (soucet - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > max) { max = v; prah = t; }
    }
    return prah;
  }

  /** Konvexní obal (monotónní řetězec), body proti směru hodinových ručiček v osách obrazovky. */
  function obal(body) {
    const b = body.slice().sort((p, q) => p.x - q.x || p.y - q.y);
    if (b.length < 3) return b;
    const kriz = (o, a, c) => (a.x - o.x) * (c.y - o.y) - (a.y - o.y) * (c.x - o.x);
    const dol = [], hor = [];
    for (const p of b) { while (dol.length >= 2 && kriz(dol[dol.length - 2], dol[dol.length - 1], p) <= 0) dol.pop(); dol.push(p); }
    for (let i = b.length - 1; i >= 0; i--) { const p = b[i]; while (hor.length >= 2 && kriz(hor[hor.length - 2], hor[hor.length - 1], p) <= 0) hor.pop(); hor.push(p); }
    dol.pop(); hor.pop();
    return dol.concat(hor);
  }

  const plocha = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };

  /** Čtyřúhelník s co největší plochou z vrcholů konvexního obalu (úhlopříčka + zlepšování po vrcholech). */
  function ctyruhelnik(H) {
    if (H.length < 4) return null;
    let a = 0, c = 0, max = -1;
    for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) { const d = vzd(H[i], H[j]); if (d > max) { max = d; a = i; c = j; } }
    const strana = (i0, i1) => {   // nejvzdálenější bod od úhlopříčky na oblouku i0 → i1
      let best = -1, bi = -1;
      for (let k = (i0 + 1) % H.length; k !== i1; k = (k + 1) % H.length) {
        const d = Math.abs((H[i1].x - H[i0].x) * (H[i0].y - H[k].y) - (H[i0].x - H[k].x) * (H[i1].y - H[i0].y));
        if (d > best) { best = d; bi = k; }
      }
      return bi;
    };
    let idx = [a, strana(a, c), c, strana(c, a)];
    if (idx.includes(-1)) return null;
    for (let kolo = 0; kolo < 6; kolo++) {
      let zmena = false;
      for (let v = 0; v < 4; v++) {
        const od = idx[(v + 3) % 4], po = idx[(v + 1) % 4];
        let best = plocha(idx.map(i => H[i])), bi = idx[v];
        for (let k = (od + 1) % H.length; k !== po; k = (k + 1) % H.length) {
          const zk = idx.slice(); zk[v] = k;
          const pl = plocha(zk.map(i => H[i]));
          if (pl > best + 1e-9) { best = pl; bi = k; }
        }
        if (bi !== idx[v]) { idx[v] = bi; zmena = true; }
      }
      if (!zmena) break;
    }
    return idx.map(i => H[i]);
  }

  /** Seřadí rohy na levý horní, pravý horní, pravý dolní, levý dolní (osy obrazovky, y dolů). */
  function seradRohy(r) {
    const t = teziste(r);
    const s = r.slice().sort((a, b) => Math.atan2(a.y - t.y, a.x - t.x) - Math.atan2(b.y - t.y, b.x - t.x));
    let k = 0;
    for (let i = 1; i < 4; i++) if (s[i].x + s[i].y < s[k].x + s[k].y) k = i;
    return [0, 1, 2, 3].map(i => s[(k + i) % 4]);
  }

  /**
   * Najde v šedé mapě světlý papír na tmavším podkladu: Otsu → největší světlá souvislá oblast
   * → konvexní obal → čtyřúhelník. Vrací {rohy, podil, prah} v pixelech mapy, nebo null.
   */
  function najdiPapir(L, w, h) {
    const prah = otsu(L), N = w * h, oznac = new Int32Array(N).fill(-1);
    let nejvetsi = null;
    const fronta = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (oznac[s] !== -1 || L[s] <= prah) continue;
      let hl = 0, ko = 0, pocet = 0; fronta[ko++] = s; oznac[s] = s;
      const body = [];
      while (hl < ko) {
        const p = fronta[hl++], x = p % w, y = (p - x) / w; pocet++;
        // hranice oblasti stačí na obal
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || L[p - 1] <= prah || L[p + 1] <= prah || L[p - w] <= prah || L[p + w] <= prah) body.push({ x: x + 0.5, y: y + 0.5 });
        if (x > 0 && oznac[p - 1] === -1 && L[p - 1] > prah) { oznac[p - 1] = s; fronta[ko++] = p - 1; }
        if (x < w - 1 && oznac[p + 1] === -1 && L[p + 1] > prah) { oznac[p + 1] = s; fronta[ko++] = p + 1; }
        if (y > 0 && oznac[p - w] === -1 && L[p - w] > prah) { oznac[p - w] = s; fronta[ko++] = p - w; }
        if (y < h - 1 && oznac[p + w] === -1 && L[p + w] > prah) { oznac[p + w] = s; fronta[ko++] = p + w; }
      }
      if (!nejvetsi || pocet > nejvetsi.pocet) nejvetsi = { pocet, body };
    }
    if (!nejvetsi || nejvetsi.pocet < N * 0.04) return null;
    const q = ctyruhelnik(obal(nejvetsi.body));
    if (!q || !jeKonvexni(q)) return null;
    const rohy = seradRohy(q);
    // papír vyplňuje svůj čtyřúhelník téměř celý – jinak to není papír
    if (nejvetsi.pocet < plocha(rohy) * 0.8) return null;
    return { rohy, podil: plocha(rohy) / N, prah };
  }

  // ---------- hlídání posunu telefonu ----------

  /** Mapa hran (|dx| + |dy|) – papír, okraje a čáry; jas osvětlení na ní nezáleží. */
  function mapaHran(L, w, h) {
    const G = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      G[p] = Math.abs(L[p + 1] - L[p - 1]) + Math.abs(L[p + w] - L[p - w]);
    }
    return G;
  }

  function polovina(G, w, h) {
    const w2 = w >> 1, h2 = h >> 1, V = new Float32Array(w2 * h2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const p = 2 * y * w + 2 * x;
      V[y * w2 + x] = (G[p] + G[p + 1] + G[p + w] + G[p + w + 1]) / 4;
    }
    return { G: V, w: w2, h: h2 };
  }

  /** Průměrná (useknutá) odchylka B(x,y) od A(x−dx, y−dy) na překryvu; useknutí tlumí ruku v záběru. */
  function cena(A, B, w, h, dx, dy, T) {
    const okraj = 2;
    const x0 = Math.max(okraj, dx + okraj), x1 = Math.min(w - okraj, w + dx - okraj);
    const y0 = Math.max(okraj, dy + okraj), y1 = Math.min(h - okraj, h + dy - okraj);
    if (x1 - x0 < w / 3 || y1 - y0 < h / 3) return Infinity;
    let s = 0, n = 0;
    for (let y = y0; y < y1; y++) {
      const rb = y * w, ra = (y - dy) * w - dx;
      for (let x = x0; x < x1; x++) { const d = Math.abs(B[rb + x] - A[ra + x]); s += d < T ? d : T; n++; }
    }
    return s / n;
  }

  /**
   * Odhad posunu obrazu B vůči A (mapy hran w×h): {dx, dy, kvalita 0–1}.
   * Hrubě na poloviční mapě, pak zpřesnění ±2 px. Kladné dx = obsah se posunul doprava.
   */
  function odhadPosunu(A, B, w, h, max = 16, T = 40) {
    const a2 = polovina(A, w, h), b2 = polovina(B, w, h), m2 = Math.ceil(max / 2);
    let best = { c: Infinity, dx: 0, dy: 0 };
    for (let dy = -m2; dy <= m2; dy++) for (let dx = -m2; dx <= m2; dx++) {
      const c = cena(a2.G, b2.G, a2.w, a2.h, dx, dy, T);
      if (c < best.c) best = { c, dx, dy };
    }
    let jemne = { c: Infinity, dx: 0, dy: 0 };
    for (let dy = best.dy * 2 - 2; dy <= best.dy * 2 + 2; dy++) for (let dx = best.dx * 2 - 2; dx <= best.dx * 2 + 2; dx++) {
      if (Math.abs(dx) > max || Math.abs(dy) > max) continue;
      const c = cena(A, B, w, h, dx, dy, T);
      if (c < jemne.c) jemne = { c, dx, dy };
    }
    const nula = cena(A, B, w, h, 0, 0, T);
    // zpřesnění pod pixel: parabola přes sousední ceny v každé ose
    const para = (cm, c0, cp) => { const d = cm - 2 * c0 + cp; return d > 1e-9 && isFinite(cm) && isFinite(cp) ? Math.max(-0.5, Math.min(0.5, (cm - cp) / (2 * d))) : 0; };
    const sx = para(cena(A, B, w, h, jemne.dx - 1, jemne.dy, T), jemne.c, cena(A, B, w, h, jemne.dx + 1, jemne.dy, T));
    const sy = para(cena(A, B, w, h, jemne.dx, jemne.dy - 1, T), jemne.c, cena(A, B, w, h, jemne.dx, jemne.dy + 1, T));
    return { dx: jemne.dx + sx, dy: jemne.dy + sy, celeDx: jemne.dx, celeDy: jemne.dy, kvalita: nula > 0 ? Math.max(0, (nula - jemne.c) / nula) : 0, cena: jemne.c, nula };
  }

  // ---------- pravítko a sken papíru ----------

  /** Rysky pravítka podél horního a levého okraje papíru (mm): po 5 mm, delší po 1 cm, popisky po 5 cm. */
  function pravitko(wmm, hmm) {
    const cary = [], popisky = [];
    const ryska = mm => mm % 50 === 0 ? 6 : mm % 10 === 0 ? 4 : 2;
    for (let x = 5; x < wmm - 0.1; x += 5) {
      cary.push([{ x, y: 0 }, { x, y: ryska(x) }]);
      if (x % 50 === 0) popisky.push({ x, y: 9, text: String(x / 10) });
    }
    for (let y = 5; y < hmm - 0.1; y += 5) {
      cary.push([{ x: 0, y }, { x: ryska(y), y }]);
      if (y % 50 === 0) popisky.push({ x: 10, y, text: String(y / 10) });
    }
    return { cary, popisky };
  }

  /** Čáry mřížky po `krok` mm přes papír; každá pátá je výrazná. */
  function mrizkaPapiru(wmm, hmm, krok = 10) {
    const slabe = [], silne = [];
    for (let i = 1, x = krok; x < wmm - 0.1; i++, x += krok) (i % 5 ? slabe : silne).push([{ x, y: 0 }, { x, y: hmm }]);
    for (let i = 1, y = krok; y < hmm - 0.1; i++, y += krok) (i % 5 ? slabe : silne).push([{ x: 0, y }, { x: wmm, y }]);
    return { slabe, silne };
  }

  /**
   * Srovná papír do roviny: pro každý pixel výstupu (pxNaMm) najde bod ve snímku
   * přes homografii Hmm (mm → pixely snímku) a vzorkuje bilineárně. Vrací {data, w, h}.
   */
  function srovnejPapir(src, sw, sh, Hmm, wmm, hmm, pxNaMm) {
    const w = Math.max(1, Math.round(wmm * pxNaMm)), h = Math.max(1, Math.round(hmm * pxNaMm));
    const out = new Uint8ClampedArray(w * h * 4), k = 1 / pxNaMm;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const mx = (x + 0.5) * k, my = (y + 0.5) * k;
      const q = Hmm[6] * mx + Hmm[7] * my + Hmm[8];
      let u = (Hmm[0] * mx + Hmm[1] * my + Hmm[2]) / q - 0.5, v = (Hmm[3] * mx + Hmm[4] * my + Hmm[5]) / q - 0.5;
      const o = (y * w + x) * 4;
      if (u < 0) u = 0; if (v < 0) v = 0; if (u > sw - 1) u = sw - 1; if (v > sh - 1) v = sh - 1;
      const x0 = u | 0, y0 = v | 0, x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1), fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      for (let c = 0; c < 3; c++) {
        out[o + c] = (src[i00 + c] * (1 - fx) + src[i10 + c] * fx) * (1 - fy) + (src[i01 + c] * (1 - fx) + src[i11 + c] * fx) * fy;
      }
      out[o + 3] = 255;
    }
    return { data: out, w, h };
  }

  /** Afinní matice canvasu [a,b,c,d,e,f], která pošle obdélník w×h na rohy r (podle tří rohů). */
  function afinniNaRohy(w, h, r) {
    return [(r[1].x - r[0].x) / w, (r[1].y - r[0].y) / w, (r[3].x - r[0].x) / h, (r[3].y - r[0].y) / h, r[0].x, r[0].y];
  }

  const OBKRESLOVANI = {
    homografie, promitni, matice3d, jeKonvexni, rohyNaStred, podobnost, kolemBodu,
    teziste, bezPerspektivy, otoc90, preskaluj, pokryti, podleVidea, uvnitr,
    uprav, faktorKontrastu, hexNaRgb, zmensi, mrizka,
    bunky, osy, popisPole, rohyPole, poleVBode, dalsiPole, gauss, hrany, barvaDoPruhlednosti,
    FORMATY, obdelnik, rozmery, rohyZRozmeru,
    sedaMapa, otsu, obal, ctyruhelnik, seradRohy, najdiPapir, plocha,
    mapaHran, odhadPosunu, pravitko, mrizkaPapiru, srovnejPapir, afinniNaRohy
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = OBKRESLOVANI;
  else koren.OBKRESLOVANI = OBKRESLOVANI;
})(typeof window !== 'undefined' ? window : globalThis);
