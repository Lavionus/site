/* Kamenný pán – průchodnost mapy, hledání cest, úrovně opevnění, ochozy a výhled střelců.
   Vše tady je odvozené ze stavu (W.D), neukládá se; po každé změně staveb se volá prepocti(W). */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, NN = N * N, Tr = H.Teren;
  const SRAZ = 1.05;                       // sklon buňky, přes který se nepřejde
  const OKOLI = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

  const ODX = new Int8Array(OKOLI.map(o => o[0])), ODZ = new Int8Array(OKOLI.map(o => o[1])), ODL = new Float64Array(OKOLI.map(o => o[2]));   // totéž pro rychlé smyčky

  const bunka = (x, z) => Math.max(0, Math.min(N - 1, Math.floor(z))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)));

  function novaD() {
    return {
      podleId: new Map(), cena: new Float32Array(NN), cenaN: new Float32Array(NN), cenaS: new Float32Array(NN),
      zed: new Int32Array(NN), bud: new Int32Array(NN), prikop: new Uint8Array(NN), strop: new Float32Array(NN), stropId: new Int32Array(NN),
      zaklad: null, uroven: new Int8Array(NN), oblast: new Int32Array(NN), nejUroven: 0, pole: new Map(), ochoz: new Map(), verze: 0
    };
  }

  const jeLinie = s => s.typ === 'zed' || s.typ === 'brana';
  const jeHradba = s => s.typ === 'zed' || s.typ === 'brana' || s.typ === 'vez';
  const stoji = s => s.hotovo && !s.trosky;

  function zakladTerenu(W) {
    const T = W.T, z = new Float32Array(NN);
    for (let c = 0; c < NN; c++) {
      const p = T.povrch[c], x = c % N, y = (c / N) | 0;
      if (p === Tr.VODA || x < 1 || y < 1 || x > N - 2 || y > N - 2) { z[c] = 0; continue; }
      if (p === Tr.CESTA || p === Tr.MOST) { z[c] = 0.7; continue; }
      z[c] = T.sklon[c] > SRAZ ? 0 : 1 + T.sklon[c] * 1.3 + (p === Tr.SKALA ? 0.3 : 0);
    }
    return z;
  }

  function prepocti(W) {
    const { S, T } = W, D = W.D || (W.D = novaD());
    if (!D.zaklad) D.zaklad = zakladTerenu(W);
    D.podleId.clear(); D.pole.clear(); D.verze++;
    D.zed.fill(0); D.bud.fill(0); D.prikop.fill(0); D.stropId.fill(0);
    const cena = D.cena, cenaN = D.cenaN, cenaS = D.cenaS;
    for (let c = 0; c < NN; c++) { cena[c] = D.zaklad[c]; D.strop[c] = T.vyska[c]; }
    for (const i in S.pokaceno) { /* pokácené stromy jen uvolní místo */ }
    for (let i = 0; i < T.stromy.length; i++) if (!(i in S.pokaceno)) { const c = T.stromy[i].c; if (cena[c]) cena[c] += 0.5; }
    for (const c of S.cesty) if (cena[c]) cena[c] = 0.7;
    for (let c = 0; c < NN; c++) { cenaN[c] = cena[c]; cenaS[c] = T.sklon[c] > 0.75 && T.povrch[c] !== Tr.CESTA && T.povrch[c] !== Tr.MOST ? 0 : cena[c]; }
    for (const c of S.prikopy) { D.prikop[c] = 1; D.strop[c] -= 0.9; if (cena[c]) { cena[c] = 7; cenaN[c] = 7; cenaS[c] = 0; } }
    for (const s of S.stavby) D.podleId.set(s.id, s);
    // příkop zasypaný útočníky je dočasně průjezdný
    if (S.utok) for (const c of S.utok.zasypano) { if (D.prikop[c]) { cenaN[c] = 2; cenaS[c] = 2; } }
    for (const s of S.stavby) {
      if (s.typ === 'pole') { for (const c of s.b) { if (cena[c]) { cena[c] = 1.3; cenaN[c] = 1.3; } D.bud[c] = s.id; } continue; }
      if (s.trosky) { for (const c of s.b) { if (cena[c] && !D.zed[c]) { cena[c] = 3; cenaN[c] = 3; cenaS[c] = 0; } } continue; }
      if (!s.hotovo) { for (const c of s.b) if (!jeHradba(s)) D.bud[c] = s.id; continue; }
      const v = s.vyska || 2.2;
      for (const c of s.b) {
        const top = T.vyska[c] + v;
        if (top > D.strop[c]) { D.strop[c] = top; D.stropId[c] = s.id; }
      }
      if (jeHradba(s)) {
        // buňky, které už blokuje sousední díl, brána neotevírá
        for (const c of s.b) {
          if (s.typ === 'brana') { if (!D.zed[c]) D.zed[c] = s.id; }
          else D.zed[c] = s.id;
        }
      } else for (const c of s.b) { D.bud[c] = s.id; cena[c] = 0; cenaN[c] = 0; cenaS[c] = 0; }
    }
    // hradby blokují; otevřená brána pouští středem
    for (let c = 0; c < NN; c++) if (D.zed[c]) { cena[c] = 0; cenaN[c] = 0; cenaS[c] = 0; }
    for (const s of S.stavby) if (s.typ === 'brana' && stoji(s)) {
      const pr = prujezd(s);
      if (s.otevrena) for (const c of pr) if (D.zed[c] === s.id || !D.zed[c]) { cena[c] = 0.8; cenaN[c] = 0.8; cenaS[c] = 0.8; }
      if (s.doplnky.most) for (const c of mostBunky(W, s)) if (D.prikop[c]) { const o = s.otevrena; cena[c] = o ? 0.8 : 7; if (o) { cenaN[c] = 0.8; cenaS[c] = 0.8; } }
    }
    oblasti(D);
    urovne(W);
    ochozy(W);
    D.vyhled = null;
  }

  // buňky průjezdu brány (střed dílu)
  function prujezd(s) {
    const mx = (s.a[0] + s.c[0]) / 2, mz = (s.a[1] + s.c[1]) / 2;
    const L = Math.hypot(s.c[0] - s.a[0], s.c[1] - s.a[1]) || 1;
    return s.b.filter(c => {
      const dx = (c % N) + 0.5 - mx, dz = ((c / N) | 0) + 0.5 - mz;
      return Math.abs(dx * (s.c[0] - s.a[0]) / L + dz * (s.c[1] - s.a[1]) / L) <= 0.95;
    });
  }
  // osa před bránou na obě strany (kudy vede hráz nebo most)
  function mostBunky(W, s) {
    const mx = (s.a[0] + s.c[0]) / 2, mz = (s.a[1] + s.c[1]) / 2;
    const dx = s.c[0] - s.a[0], dz = s.c[1] - s.a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    const m = new Set();
    for (let t = -6; t <= 6; t += 0.4) for (const o of [-0.55, 0, 0.55]) m.add(bunka(mx + nx * t + dx / L * o, mz + nz * t + dz / L * o));
    return m;
  }

  const fronta = new Int32Array(NN);
  // souvislé oblasti pro civilisty (rychlé „tam se nedá dojít“)
  function oblasti(D) {
    const o = D.oblast, cena = D.cena; o.fill(0); let k = 0;
    for (let s = 0; s < NN; s++) {
      if (o[s] || !cena[s]) continue;
      k++; let a = 0, b = 0; fronta[b++] = s; o[s] = k;
      while (a < b) {
        const c = fronta[a++];
        for (const d of [1, -1, N, -N]) { const e = c + d; if (e >= 0 && e < NN && !o[e] && cena[e]) { o[e] = k; fronta[b++] = e; } }
      }
    }
  }

  // úroveň 0 = venku, 1 = za jednou hradbou, 2 = za dvěma…; -1 = nepřístupné (sráz, voda)
  // Zavřená i otevřená brána se počítá jako hradba – jde o opevnění, ne o okamžitý průchod.
  function urovne(W) {
    const D = W.D, u = D.uroven.fill(-1), z = D.zaklad, zed = D.zed;
    let vlna = [];
    for (let i = 2; i < N - 2; i++) for (const c of [2 * N + i, (N - 3) * N + i, i * N + 2, i * N + N - 3]) if (z[c] && !zed[c] && u[c] < 0) { u[c] = 0; vlna.push(c); }
    let k = 0; D.nejUroven = 0;
    while (vlna.length) {
      const dal = [];                                   // buňky hradeb na okraji této úrovně
      for (let i = 0; i < vlna.length; i++) {
        const c = vlna[i];
        for (const d of [1, -1, N, -N]) {
          const e = c + d; if (e < 0 || e >= NN || u[e] >= 0) continue;
          if (zed[e]) { u[e] = k; dal.push(e); } else if (z[e]) { u[e] = k; vlna.push(e); }
        }
      }
      // skrz hradbu: projít souvislé buňky zdi na druhou stranu
      const nova = [];
      for (let i = 0; i < dal.length; i++) {
        const c = dal[i];
        for (const d of [1, -1, N, -N]) {
          const e = c + d; if (e < 0 || e >= NN || u[e] >= 0) continue;
          if (zed[e]) { u[e] = k; dal.push(e); } else if (z[e]) { u[e] = k + 1; nova.push(e); }
        }
      }
      vlna = nova; k++;
      if (nova.length) D.nejUroven = k;
      if (k > 6) break;
    }
    // drobné kapsy (pod 12 buněk) nejsou nádvoří – nezvyšují nejvyšší úroveň
    const pocty = []; for (let c = 0; c < NN; c++) if (u[c] > 0 && !zed[c]) pocty[u[c]] = (pocty[u[c]] || 0) + 1;
    while (D.nejUroven > 0 && (pocty[D.nejUroven] || 0) < 12) D.nejUroven--;
    D.pocetUrovne = pocty;
  }

  /* ---------- ochozy ---------- */
  function stred(s) { return s.a ? [(s.a[0] + s.c[0]) / 2, (s.a[1] + s.c[1]) / 2] : [s.x, s.z]; }
  function maOchoz(s) { return jeHradba(s) && stoji(s) && (s.typ !== 'zed' || s.vyska >= DATA.ZED.ochozOd); }

  function ochozy(W) {
    const D = W.D, S = W.S; D.ochoz.clear();
    const dily = S.stavby.filter(maOchoz);
    for (const s of dily) D.ochoz.set(s.id, { s, sousedi: [], pristup: s.typ !== 'zed' || !!s.doplnky.schody });
    const konce = s => s.a ? [s.a, s.c] : [];
    for (let i = 0; i < dily.length; i++) for (let j = i + 1; j < dily.length; j++) {
      const p = dily[i], q = dily[j]; let ano = false;
      if (p.a && q.a) { for (const e of konce(p)) for (const f of konce(q)) if (Math.hypot(e[0] - f[0], e[1] - f[1]) < 0.8) ano = true; }
      else if (p.a || q.a) { const l = p.a ? p : q, v = p.a ? q : p; const r = v.r + 0.8; if (usecka(l.a, l.c, v.x, v.z) < r) ano = true; }
      else if (Math.hypot(p.x - q.x, p.z - q.z) < p.r + q.r + 0.6) ano = true;
      if (ano) { D.ochoz.get(p.id).sousedi.push(q.id); D.ochoz.get(q.id).sousedi.push(p.id); }
    }
    // spojitý ochoz: ke kterému přístupu to má díl nejblíž
    const fr = [];
    for (const [id, o] of D.ochoz) { o.vzdal = o.pristup ? 0 : -1; if (o.pristup) fr.push(id); }
    for (let i = 0; i < fr.length; i++) { const o = D.ochoz.get(fr[i]); for (const n of o.sousedi) { const q = D.ochoz.get(n); if (q.vzdal < 0) { q.vzdal = o.vzdal + 1; fr.push(n); } } }
    // vnější strana dílu a strana hradu
    const tv = S.stavby.find(s => s.typ === 'tvrz'), cx = tv ? tv.x : N / 2, cz = tv ? tv.z : N / 2;
    D.stred = { x: cx, z: cz };
    for (const s of dily) {
      const o = D.ochoz.get(s.id), [mx, mz] = stred(s);
      let nx, nz;
      if (s.a) { const dx = s.c[0] - s.a[0], dz = s.c[1] - s.a[1], L = Math.hypot(dx, dz) || 1; nx = -dz / L; nz = dx / L; }
      else { const L = Math.hypot(mx - cx, mz - cz) || 1; nx = (mx - cx) / L; nz = (mz - cz) / L; }
      const okraj = s.a ? 1.4 : s.r + 1;
      const u = k => { for (let t = okraj; t < okraj + 3; t += 0.7) { const v = D.uroven[bunka(mx + nx * k * t, mz + nz * k * t)], c = bunka(mx + nx * k * t, mz + nz * k * t); if (v >= 0 && !D.zed[c]) return v; } return -1; };
      let up = u(1), um = u(-1);
      // sráz či voda na jedné straně = tam je vnějšek
      let znam = 1;
      if (up < 0 && um >= 0) znam = 1; else if (um < 0 && up >= 0) znam = -1;
      else if (up === um) znam = (mx - cx) * nx + (mz - cz) * nz >= 0 ? 1 : -1;
      else znam = up < um ? 1 : -1;
      if (!s.a) {                                       // věž: vnější směr = kam směřuje nejnižší úroveň okolo
        let sx = 0, sz = 0, n = 0, min = 9;
        for (let a = 0; a < 16; a++) { const px = Math.cos(a * Math.PI / 8), pz = Math.sin(a * Math.PI / 8), v = D.uroven[bunka(mx + px * (s.r + 1.2), mz + pz * (s.r + 1.2))]; if (v < 0) continue; if (v < min) { min = v; sx = 0; sz = 0; n = 0; } if (v === min) { sx += px; sz += pz; n++; } }
        const L = Math.hypot(sx, sz); if (n && L > 0.5) { nx = sx / L; nz = sz / L; } znam = 1;
        up = min === 9 ? 0 : min; um = up;
      }
      o.nx = nx * znam; o.nz = nz * znam;
      o.venku = Math.max(0, Math.min(up < 0 ? 9 : up, um < 0 ? 9 : um)); if (o.venku === 9) o.venku = 0;
      const dx = mx - cx, dz = mz - cz;
      o.strana = o.venku >= 1 ? 4 : Math.abs(dz) > Math.abs(dx) ? (dz < 0 ? 0 : 2) : (dx > 0 ? 1 : 3);
      o.mist = s.typ === 'vez' ? DATA.VEZE[s.druh].mist : s.typ === 'brana' ? 3 : Math.max(1, Math.round(delka(s) * 0.6));
    }
  }
  const delka = s => s.a ? Math.hypot(s.c[0] - s.a[0], s.c[1] - s.a[1]) : s.r * 2;

  function usecka(a, c, x, z) {
    const dx = c[0] - a[0], dz = c[1] - a[1], L = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L));
    return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
  }

  // výška ochozu dílu v bodě
  function vrchol(W, s, x, z) {
    if (!s.a) return zakladVeze(W, s) + s.vyska;
    const dx = s.c[0] - s.a[0], dz = s.c[1] - s.a[1], L = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L));
    return s.ya + (s.yc - s.ya) * t + s.vyska;
  }
  const zakladVeze = (W, s) => s.y;

  // k-té stanoviště na dílu
  function stanoviste(W, s, k) {
    const o = W.D.ochoz.get(s.id), n = o ? o.mist : 1;
    if (s.a) {
      const t = (k % n + 0.5) / n, x = s.a[0] + (s.c[0] - s.a[0]) * t, z = s.a[1] + (s.c[1] - s.a[1]) * t;
      return { x, z, y: vrchol(W, s, x, z) };
    }
    const a = Math.atan2(o ? o.nz : 0, o ? o.nx : 1) + (k % n - (n - 1) / 2) * (4.2 / n), r = s.r * 0.72;
    return { x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r, y: s.y + s.vyska };
  }

  /* ---------- A* pro jednotlivce ---------- */
  const g = new Float32Array(NN), zpet = new Int32Array(NN), razitko = new Int32Array(NN), cilR = new Int32Array(NN), zavreno = new Int32Array(NN);
  let raz = 0; const halda = new H.Halda();

  // cile = pole buněk; vrací plochý seznam bodů [x,z,x,z…] nebo null
  function najdi(W, x0, z0, cile, mapa) {
    const D = W.D, cena = mapa || D.cena; raz++;
    let start = bunka(x0, z0);
    if (!cena[start]) { start = nejblizsiVolna(W, x0, z0, cena); if (start < 0) return null; }
    let ax = 1e9, bx = -1, az = 1e9, bz = -1, dosah = false; const ob = D.oblast[start], overit = cena === D.cena;
    for (const c of cile) {
      if (!cena[c] || (overit && D.oblast[c] !== ob)) continue;
      cilR[c] = raz; dosah = true; const x = c % N, z = (c / N) | 0;
      if (x < ax) ax = x; if (x > bx) bx = x; if (z < az) az = z; if (z > bz) bz = z;
    }
    if (!dosah) return null;
    if (cilR[start] === raz) return [];
    // odhad je mírně nadhodnocený proti cestám (0,7) – trasa je o chlup delší, hledání několikrát rychlejší
    const hx = c => { const x = c % N, z = (c / N) | 0, dx = x < ax ? ax - x : x > bx ? x - bx : 0, dz = z < az ? az - z : z > bz ? z - bz : 0; return dx > dz ? dx + 0.414 * dz : dz + 0.414 * dx; };
    halda.nuluj(); g[start] = 0; zpet[start] = -1; razitko[start] = raz; halda.vloz(start, hx(start));
    let konec = -1;
    while (halda.n) {
      const c = halda.vyber(); if (zavreno[c] === raz) continue; zavreno[c] = raz;
      if (cilR[c] === raz) { konec = c; break; }
      const gc = g[c], kc = cena[c];
      for (let i = 0; i < 8; i++) {
        const dx = ODX[i], dz = ODZ[i] * N, e = c + dx + dz, ke = cena[e]; if (!ke || zavreno[e] === raz) continue;
        if (i > 3 && (!cena[c + dx] || !cena[c + dz])) continue;
        const q = gc + ODL[i] * (kc + ke) * 0.5;
        if (razitko[e] !== raz || q < g[e]) { razitko[e] = raz; g[e] = q; zpet[e] = c; halda.vloz(e, q + hx(e)); }
      }
    }
    if (konec < 0) return null;
    const p = []; for (let c = konec; c >= 0; c = zpet[c]) p.push(c); p.reverse();
    // narovnání: vynechat body, mezi kterými se dá jít přímo stejně levně
    const body = []; let i = 0;
    while (i < p.length - 1) {
      let j = Math.min(p.length - 1, i + 9);
      while (j > i + 1 && !primo(cena, p[i], p[j])) j--;
      body.push(p[j] % N + 0.5, ((p[j] / N) | 0) + 0.5); i = j;
    }
    return body;
  }
  function primo(cena, a, b) {
    const x0 = a % N + 0.5, z0 = ((a / N) | 0) + 0.5, x1 = b % N + 0.5, z1 = ((b / N) | 0) + 0.5;
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L * 3), mez = Math.max(cena[a], cena[b]) + 0.35;
    const nx = -(z1 - z0) / L * 0.3, nz = (x1 - x0) / L * 0.3;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
      const p = cena[bunka(x + nx, z + nz)], q = cena[bunka(x - nx, z - nz)];
      if (!p || !q || p > mez || q > mez) return false;
    }
    return true;
  }
  function nejblizsiVolna(W, x, z, cena, podm) {
    cena = cena || W.D.cena; const cx = Math.floor(x), cz = Math.floor(z);
    for (let r = 0; r < 14; r++) {
      let nej = -1, nd = 1e9;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const a = cx + i, b = cz + j; if (a < 1 || b < 1 || a > N - 2 || b > N - 2) continue;
        const c = b * N + a, d = Math.hypot(a + 0.5 - x, b + 0.5 - z);
        if (cena[c] && d < nd && (!podm || podm(c))) { nd = d; nej = c; }
      }
      if (nej >= 0) return nej;
    }
    return -1;
  }
  // volné buňky těsně u stavby (kam se chodí pracovat); u hradeb se dává přednost vnitřní straně
  function uStavby(W, s) {
    const D = W.D, v = [], bylo = new Set(s.b);
    if (s.typ === 'pole') return s.b.filter(c => D.cena[c]);
    for (const c of s.b) {
      if (!s.hotovo && D.cena[c]) v.push(c);            // staveniště je průchozí
      for (const [dx, dz] of OKOLI) { const e = c + dx + dz * N; if (!bylo.has(e) && e > 0 && e < NN && D.cena[e]) { bylo.add(e); v.push(e); } }
    }
    if (s.a && v.length) {
      const nej = Math.max(...v.map(c => D.uroven[c]));
      const uv = v.filter(c => D.uroven[c] === nej); if (uv.length && nej > 0) return uv;
    }
    return v;
  }

  /* ---------- pole směrů pro nepřátele (Dijkstra od cíle) ---------- */
  // druh: 'pesi' | 'stroj' | 'zed' (hradby jsou drahé, ne neprůchodné → hledá se nejslabší místo)
  function poleSmeru(W, klic, cile, druh, cenaZdi) {
    const D = W.D; let p = D.pole.get(klic); if (p) return p;
    const cena = druh === 'stroj' ? D.cenaS : D.cenaN, d = new Float32Array(NN).fill(1e9), h = new H.Halda(), hot = new Uint8Array(NN);
    for (const c of cile) { d[c] = 0; h.vloz(c, 0); }
    const kr = c => cena[c] || (druh === 'zed' && D.zed[c] ? cenaZdi(c) : 0);
    while (h.n) {
      const c = h.vyber(); if (hot[c]) continue; hot[c] = 1;
      const kc = kr(c) || 1;
      for (let i = 0; i < 8; i++) {
        const dx = ODX[i], dz = ODZ[i] * N, e = c + dx + dz; if (e < 0 || e >= NN || hot[e]) continue;
        const ke = kr(e); if (!ke) continue;
        if (i > 3 && (druh === 'stroj' ? !D.cenaN[c + dx] || !D.cenaN[c + dz] : !kr(c + dx) || !kr(c + dz))) continue;
        const q = d[c] + ODL[i] * (kc + ke) * 0.5;
        if (q < d[e] - 1e-4) { d[e] = q; h.vloz(e, q); }
      }
    }
    p = { d }; D.pole.set(klic, p); return p;
  }
  // další buňka po poli směrů; -1 = u cíle nebo nedostupné
  function dalsi(W, p, c, druh) {
    const D = W.D, cena = druh === 'stroj' ? D.cenaS : D.cenaN; let nej = -1, nd = p.d[c];
    for (let i = 0; i < 8; i++) {
      const dx = ODX[i], dz = ODZ[i] * N, e = c + dx + dz; if (e < 0 || e >= NN || p.d[e] >= nd) continue;
      if (!cena[e] && !(druh === 'zed' && D.zed[e])) continue;
      if (i > 3 && druh !== 'zed' && (!D.cenaN[c + dx] || !D.cenaN[c + dz])) continue;
      nd = p.d[e]; nej = e;
    }
    return nej;
  }

  /* ---------- výhled ---------- */
  // je z bodu (ox,oy,oz) vidět (tx,ty,tz)? vlastní stavba střelce a cílová stavba nestíní
  function vidi(W, ox, oy, oz, tx, ty, tz, moje, ciz) {
    const D = W.D, dx = tx - ox, dz = tz - oz, L = Math.hypot(dx, dz), n = Math.ceil(L / 0.6);
    for (let i = 1; i < n; i++) {
      const t = i / n, c = bunka(ox + dx * t, oz + dz * t), id = D.stropId[c];
      if (id && (id === moje || id === ciz)) continue;
      if (D.strop[c] > oy + (ty - oy) * t + 0.05) return false;
    }
    return true;
  }
  // mrtvý úhel u vlastní paty: dolů pod úhlem zhruba 65° se z ochozu nestřílí
  function dostrelDolu(s, dy, L) { return (s && s.doplnky && s.doplnky.podsebiti) || L > dy * 0.47 + (s && s.a ? (s.tl || 0.5) / 2 : 0); }

  // mapa pokrytí střelbou: kolik stanovišť na buňku vidí (počítá se z každého dílu s přístupem)
  function pokryti(W) {
    const D = W.D; if (D.vyhled) return D.vyhled;
    const p = new Uint8Array(NN), T = W.T, R0 = DATA.VOJACI.strelec.dosah;
    for (const [, o] of D.ochoz) {
      if (o.vzdal < 0) continue;
      const s = o.s, [mx, mz] = stred(s), vaha = o.mist;
      const oy = (s.a ? vrchol(W, s, mx, mz) : s.y + s.vyska) + 0.8, ox = mx + o.nx * (s.a ? 0 : s.r * 0.9), oz = mz + o.nz * (s.a ? 0 : s.r * 0.9);
      const R = R0 + Math.min(4, (oy - T.vyska[bunka(mx, mz)]) * 0.5);
      for (let z = Math.max(1, Math.floor(oz - R)); z < Math.min(N - 1, oz + R); z++) for (let x = Math.max(1, Math.floor(ox - R)); x < Math.min(N - 1, ox + R); x++) {
        const dx = x + 0.5 - ox, dz = z + 0.5 - oz, L = Math.hypot(dx, dz); if (L > R) continue;
        const c = z * N + x; if (D.stropId[c] || p[c] > 200) continue;
        const ty = T.vyska[c] + 0.5;
        if (!dostrelDolu(s, oy - ty, L)) continue;
        if (vidi(W, ox, oy, oz, x + 0.5, ty, z + 0.5, s.id, 0)) p[c] += vaha;
      }
    }
    return (D.vyhled = p);
  }

  /* ---------- buňky pod úsečkou, souvisle po stranách ---------- */
  function rastr(x0, z0, x1, z1) {
    let cx = Math.floor(x0), cz = Math.floor(z0); const ex = Math.floor(x1), ez = Math.floor(z1), v = [cz * N + cx];
    const dx = x1 - x0, dz = z1 - z0, sx = Math.sign(dx), sz = Math.sign(dz);
    let tx = dx ? ((sx > 0 ? cx + 1 : cx) - x0) / dx : 1e9, tz = dz ? ((sz > 0 ? cz + 1 : cz) - z0) / dz : 1e9;
    const px = dx ? Math.abs(1 / dx) : 1e9, pz = dz ? Math.abs(1 / dz) : 1e9;
    for (let i = 0; i < 400 && (cx !== ex || cz !== ez); i++) {
      if (tx < tz) { cx += sx; tx += px; } else { cz += sz; tz += pz; }
      v.push(cz * N + cx);
    }
    return v;
  }

  H.Cesty = { bunka, prepocti, najdi, nejblizsiVolna, uStavby, poleSmeru, dalsi, vidi, dostrelDolu, pokryti, rastr, prujezd, mostBunky,
    stanoviste, vrchol, stred, delka, usecka, maOchoz, jeHradba, jeLinie, stoji, OKOLI, SRAZ, novaD };
})(typeof window !== 'undefined' ? window : globalThis);
