/* Texturovací válečky – vzory (výškové mapy jedné dlaždice) bez DOM, běží i v node.
   Každý vzor je funkce f(x, y, p, a) na dlaždici x, y ∈ <0, 1) → 0 (pozadí, dno) … 1 (motiv), dlaždice se opakuje bez švu;
   a = poměr stran dlaždice (výška / šířka). Stejné rozhraní jako knihovna povrch3d/vzory.js (VZORY) – její vzory
   se nabízejí také (načtená jako knihovna, beze změny). Vlastní vzory pro keramiku: šachovnice, plástev, listy, kapky,
   krajka, keltský pruh, nápis (jednotahové / obrysové písmo z pantograf/pismo.js), kachle, kůra, dřevo, obrázek.
   TVAL_VZORY.priprav(vzor) → {f(x, y), pomer, sirkaPrirozena (mm u nápisu), nazev}. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  if (uzel && !globalThis.VZORY) require('../povrch3d/vzory.js');
  const LIB = uzel ? globalThis.VZORY : window.VZORY;
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;

  /* ---------- pomocné funkce (periodický šum) ---------- */
  const fr = v => v - Math.floor(v);
  const md = (v, n) => ((v % n) + n) % n;
  const sstep = (a, b, v) => { if (b <= a) return v < a ? 0 : 1; const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  function hash(i, j, s) {
    let h = (i * 374761393 + j * 668265263 + (s | 0) * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function sum(x, y, P, Q, s) {
    const X = x * P, Y = y * Q, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), h = (a, b) => hash(md(a, P), md(b, Q), s);
    const a0 = h(i, j) + (h(i + 1, j) - h(i, j)) * su, a1 = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * su;
    return a0 + (a1 - a0) * sv;
  }
  function fbm(x, y, P, Q, okt, s) {
    let v = 0, amp = 0.5, c = 0;
    for (let o = 0; o < okt; o++) { v += amp * sum(x, y, P << o, Q << o, s + o * 17); c += amp; amp *= 0.5; }
    return v / c;
  }
  /** Vzdálenost bodu od úsečky. */
  function dUsecka(px, py, ax, ay, bx, by) {
    const ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy;
    const t = l > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * ux + (py - ay) * uy) / l)) : 0;
    return Math.hypot(px - ax - t * ux, py - ay - t * uy);
  }
  const cara = (d, w, hr) => 1 - sstep(w / 2, w / 2 + hr, d);

  /* ---------- vlastní vzory pro keramiku ---------- */
  const VLASTNI = [
    {
      id: 'sachovnice', nazev: 'Šachovnice', ikona: '♟', pomer: 1, popis: 'Střídavě vystouplá a hluboká pole',
      parametry: [
        { id: 'pocet', nazev: 'Polí na šířku dlaždice', min: 2, max: 8, krok: 2, vych: 2 },
        { id: 'zkoseni', nazev: 'Zaoblení hran pole', min: 0, max: 0.15, krok: 0.01, vych: 0.03 },
      ],
      f(x, y, p) {
        const n = Math.max(2, Math.round(p.pocet / 2) * 2), X = x * n, Y = y * n;
        const par = (Math.floor(X) + Math.floor(Y)) % 2;
        const d = Math.min(fr(X), 1 - fr(X), fr(Y), 1 - fr(Y));
        return par ? 0 : sstep(0, p.zkoseni + 1e-3, d);
      },
    },
    {
      id: 'plastev', nazev: 'Plástev (hexagony)', ikona: '🐝', pomer: Math.sqrt(3), popis: 'Šestiúhelníkové buňky – vystouplé stěny nebo buňky',
      parametry: [
        { id: 'pocet', nazev: 'Buněk na šířku dlaždice', min: 1, max: 6, krok: 1, vych: 2 },
        { id: 'stena', nazev: 'Tloušťka stěny (díl buňky)', min: 0.04, max: 0.4, krok: 0.01, vych: 0.12 },
        { id: 'zkoseni', nazev: 'Zaoblení', min: 0, max: 0.15, krok: 0.01, vych: 0.03 },
        { id: 'bunky', nazev: 'Vystouplé buňky (0 = stěny)', min: 0, max: 1, krok: 1, vych: 0 },
      ],
      f(x, y, p, a) {
        const n = Math.round(p.pocet), X = x * n, Y = y * a * n, h3 = Math.sqrt(3) / 2;
        let best = 9;
        const j0 = Math.round(Y / h3);
        for (let j = j0 - 1; j <= j0 + 1; j++) {
          const off = md(j, 2) ? 0.5 : 0, i0 = Math.round(X - off);
          for (let i = i0 - 1; i <= i0 + 1; i++) {
            const dx = X - (i + off), dy = Y - j * h3;
            const hd = Math.max(Math.abs(dx), Math.abs(dx * 0.5 + dy * h3), Math.abs(dx * 0.5 - dy * h3));
            if (hd < best) best = hd;
          }
        }
        const d = 0.5 - best;   // ke stěně buňky (jednotky buňky)
        const stena = cara(d, p.stena, p.zkoseni + 1e-3);
        return p.bunky >= 0.5 ? 1 - stena : stena;
      },
    },
    {
      id: 'listy', nazev: 'Listy', ikona: '🍃', pomer: 1, popis: 'Listy se žilkami ve střídavém natočení',
      parametry: [
        { id: 'pocet', nazev: 'Listů na šířku dlaždice', min: 1, max: 6, krok: 1, vych: 2 },
        { id: 'sirka', nazev: 'Šířka listu (díl délky)', min: 0.2, max: 0.6, krok: 0.02, vych: 0.36 },
        { id: 'zilky', nazev: 'Hloubka žilek', min: 0, max: 1, krok: 0.05, vych: 0.6 },
        { id: 'natoceni', nazev: 'Natočení (°)', min: 0, max: 60, krok: 5, vych: 35 },
      ],
      f(x, y, p) {
        const n = Math.round(p.pocet), X = x * n, Y = y * n, i = Math.floor(X), j = Math.floor(Y);
        const cx = fr(X) - 0.5, cy = fr(Y) - 0.5, uhel = (md(i + j, 2) ? 1 : -1) * p.natoceni * Math.PI / 180;
        const c = Math.cos(uhel), s = Math.sin(uhel), u = cx * c + cy * s, v = -cx * s + cy * c;
        const Lh = 0.44, t = u / Lh;
        if (Math.abs(t) >= 1) return 0;
        const wv = p.sirka * Lh * Math.pow(1 - t * t, 0.75) * (1 + 0.22 * t);
        const e = wv - Math.abs(v);
        if (e <= 0) return 0;
        let h = sstep(0, 0.025, e);
        const zilka = Math.abs(v) < 0.011 && t < 0.92 ? 1 : 0;
        const k = 5, q = t * k * 0.5 + Math.abs(v) / (Lh * p.sirka) * 1.1;
        const bocni = Math.abs(v) > 0.02 && e > 0.02 && Math.min(fr(q), 1 - fr(q)) < 0.06 ? 1 : 0;
        h *= 1 - p.zilky * Math.max(zilka, 0.8 * bocni);
        return h;
      },
    },
    {
      id: 'kapky', nazev: 'Kapky', ikona: '💧', pomer: Math.sqrt(3), popis: 'Kapky ve střídavých řadách',
      parametry: [
        { id: 'pocet', nazev: 'Kapek na šířku dlaždice', min: 1, max: 8, krok: 1, vych: 3 },
        { id: 'velikost', nazev: 'Velikost kapky', min: 0.3, max: 0.95, krok: 0.05, vych: 0.7 },
        { id: 'natoceni', nazev: 'Natočení (°)', min: -90, max: 90, krok: 5, vych: 0 },
      ],
      f(x, y, p, a) {
        const n = Math.round(p.pocet), rad = 2 * n, X = x * n, Y = y * rad, j = Math.floor(Y);
        const off = md(j, 2) ? 0.5 : 0, cx = fr(X + off) - 0.5, cy = (fr(Y) - 0.5) * a / 2;   // buňka 1 × a/2 (jednotky šířky buňky)
        const uhel = (p.natoceni + 90) * Math.PI / 180, c = Math.cos(uhel), s = Math.sin(uhel);
        const u = cx * c + cy * s, v = -cx * s + cy * c;
        const r = 0.22 * p.velikost, L = 1.7 * r, u0 = u + 0.35 * r;
        let hw;
        if (u0 <= 0) hw = Math.sqrt(Math.max(0, r * r - u0 * u0)); else hw = u0 >= L ? 0 : r * Math.pow(1 - u0 / L, 1.3);
        const e = hw - Math.abs(v);
        return e <= 0 ? 0 : sstep(0, 0.35 * r, e);
      },
    },
    {
      id: 'krajka', nazev: 'Krajka (kosočtverce)', ikona: '🕸', pomer: 1, popis: 'Kosočtverečná mřížka s kroužky v uzlech a tečkami',
      parametry: [
        { id: 'pocet', nazev: 'Kosočtverců na šířku', min: 1, max: 8, krok: 1, vych: 3 },
        { id: 'cara', nazev: 'Šířka linky', min: 0.02, max: 0.15, krok: 0.01, vych: 0.05 },
        { id: 'kolecka', nazev: 'Kroužky v uzlech', min: 0, max: 1, krok: 1, vych: 1 },
        { id: 'tecky', nazev: 'Tečky uvnitř', min: 0, max: 1, krok: 1, vych: 1 },
      ],
      f(x, y, p) {
        const n = Math.round(p.pocet), X = x * n, Y = y * n, w = p.cara, hr = 0.012;
        const a1 = X + Y, a2 = X - Y;
        const d1 = Math.min(fr(a1), 1 - fr(a1)) / Math.SQRT2, d2 = Math.min(fr(a2), 1 - fr(a2)) / Math.SQRT2;
        let h = Math.max(cara(d1, w, hr), cara(d2, w, hr));
        // uzly: obě souřadnice celé, nebo obě poloviční
        let dn = 9;
        for (const [qx, qy] of [[Math.round(X), Math.round(Y)], [Math.floor(X) + 0.5, Math.floor(Y) + 0.5]]) dn = Math.min(dn, Math.hypot(X - qx, Y - qy));
        if (p.kolecka >= 0.5) h = Math.max(h, cara(Math.abs(dn - 0.16), w * 0.8, hr));
        if (p.tecky >= 0.5) {
          const tx = Math.min(Math.hypot(X - (Math.round(X)), Y - (Math.floor(Y) + 0.5)), Math.hypot(X - (Math.floor(X) + 0.5), Y - Math.round(Y)));
          h = Math.max(h, 1 - sstep(0.06, 0.06 + hr, tx));
        }
        return h;
      },
    },
    {
      id: 'keltsky', nazev: 'Keltský pruh (pletenec)', ikona: '🪢', pomer: q => 2 * (q.amplituda + q.sirka / 2 + 0.09), popis: 'Dva prameny se střídavě překrývají, s lemem',
      parametry: [
        { id: 'sirka', nazev: 'Šířka pramene', min: 0.08, max: 0.3, krok: 0.01, vych: 0.16 },
        { id: 'amplituda', nazev: 'Rozkmit', min: 0.15, max: 0.4, krok: 0.01, vych: 0.26 },
        { id: 'mezera', nazev: 'Mezera u křížení', min: 0.01, max: 0.08, krok: 0.005, vych: 0.03 },
        { id: 'lem', nazev: 'Lem pruhu', min: 0, max: 1, krok: 1, vych: 1 },
      ],
      f(x, y, p, a) {
        const Y = y * a, yc = a / 2, A = p.amplituda, w = p.sirka, g = p.mezera, hr = 0.01;
        const sn = Math.sin(2 * Math.PI * x), sk = Math.sqrt(1 + Math.pow(2 * Math.PI * A * Math.cos(2 * Math.PI * x), 2));
        const dA = Math.abs(Y - (yc + A * sn)) / sk, dB = Math.abs(Y - (yc - A * sn)) / sk;
        const nahore = Math.cos(2 * Math.PI * x) >= 0 ? 'A' : 'B';   // u x = 0 je navrchu A, u 0,5 B
        let hA = cara(dA, w, hr), hB = cara(dB, w, hr);
        if (nahore === 'A') hB *= sstep(w / 2 + g, w / 2 + g + hr, dA); else hA *= sstep(w / 2 + g, w / 2 + g + hr, dB);
        let h = Math.max(hA, hB);
        // rýha po středu pramene (keltský obrys)
        const dS = nahore === 'A' ? (hA >= hB ? dA : dB) : (hB >= hA ? dB : dA);
        h *= 1 - 0.55 * cara(dS, w * 0.16, hr);
        if (p.lem >= 0.5) {
          const yl = A + w / 2 + 0.045;
          h = Math.max(h, cara(Math.abs(Math.abs(Y - yc) - yl), 0.03, hr));
        }
        return h;
      },
    },
    {
      id: 'kachle', nazev: 'Kachlová dlažba', ikona: '🔳', pomer: 1, popis: 'Kachle se spárou, rámečkem a rozetou',
      parametry: [
        { id: 'pocet', nazev: 'Kachlí na šířku', min: 1, max: 4, krok: 1, vych: 1 },
        { id: 'spara', nazev: 'Spára', min: 0.01, max: 0.12, krok: 0.005, vych: 0.05 },
        { id: 'ram', nazev: 'Rámeček', min: 0, max: 1, krok: 1, vych: 1 },
        { id: 'motiv', nazev: 'Motiv (0 nic, 1 rozeta, 2 kruh)', min: 0, max: 2, krok: 1, vych: 1 },
      ],
      f(x, y, p) {
        const n = Math.round(p.pocet), X = x * n, Y = y * n, u = fr(X) - 0.5, v = fr(Y) - 0.5, hr = 0.012;
        const dOkraj = 0.5 - Math.max(Math.abs(u), Math.abs(v));
        const kachel = sstep(p.spara / 2, p.spara / 2 + hr, dOkraj);
        if (kachel <= 0) return 0;
        let h = 0.6;
        if (p.ram >= 0.5) h = Math.max(h, cara(Math.abs(dOkraj - 0.11), 0.035, hr));
        const r = Math.hypot(u, v), fi = Math.atan2(v, u);
        if (p.motiv === 1) {
          const ok = 0.22 * (0.55 + 0.45 * Math.abs(Math.cos(2 * fi)));
          h = Math.max(h, 1 - sstep(ok - 0.012, ok, r));
          h = Math.min(h, 1 - 0.5 * (1 - sstep(0.03, 0.04, r)));
        } else if (p.motiv === 2) {
          h = Math.max(h, cara(Math.abs(r - 0.2), 0.04, hr));
          h = Math.max(h, 1 - sstep(0.06, 0.07, r));
        }
        return h * kachel;
      },
    },
    {
      id: 'kura', nazev: 'Kůra', ikona: '🌳', pomer: 1, popis: 'Podélné brázdy kůry s nepravidelnými přerušeními',
      parametry: [
        { id: 'pocet', nazev: 'Brázd na šířku', min: 3, max: 30, krok: 1, vych: 9 },
        { id: 'clenitost', nazev: 'Členitost', min: 0, max: 1, krok: 0.05, vych: 0.6 },
        { id: 'seminko', nazev: 'Varianta (číslo)', min: 1, max: 99, krok: 1, vych: 4 },
      ],
      f(x, y, p) {
        const n = Math.round(p.pocet), s = p.seminko;
        const X = x * n + p.clenitost * 1.2 * (fbm(x, y, n, 3, 3, s) - 0.5);
        let h = Math.pow(1 - Math.abs(2 * fr(X) - 1), 0.7);
        const zlom = fbm(x, y, n * 2, 5, 2, s + 31);
        h *= 0.55 + 0.45 * sstep(0.35, 0.6, zlom);
        h += 0.15 * p.clenitost * (fbm(x, y, n * 4, 12, 2, s + 7) - 0.5);
        return Math.max(0, Math.min(1, h));
      },
    },
    {
      id: 'drevo', nazev: 'Dřevo (letokruhy)', ikona: '🪵', pomer: 1, popis: 'Kresba dřeva – zvlněné léty se suky',
      parametry: [
        { id: 'pocet', nazev: 'Let na výšku dlaždice', min: 3, max: 30, krok: 1, vych: 10 },
        { id: 'suky', nazev: 'Suky a zvlnění', min: 0, max: 1, krok: 0.05, vych: 0.5 },
        { id: 'seminko', nazev: 'Varianta (číslo)', min: 1, max: 99, krok: 1, vych: 2 },
      ],
      f(x, y, p) {
        const n = Math.round(p.pocet), s = p.seminko;
        const w = p.suky * 1.6 * (fbm(x, y, 2, 3, 3, s) - 0.5) + p.suky * 0.6 * Math.sin(2 * Math.PI * x) * Math.sin(2 * Math.PI * y);
        const t = fr(y * n + w);
        return Math.pow(1 - Math.abs(2 * t - 1), 2.2) * 0.9 + 0.1 * fbm(x, y, 24, 4, 2, s + 3);
      },
    },
    {
      id: 'napis', nazev: 'Nápis', ikona: '🔤', pomer: null, text: true, popis: 'Jednotahové nebo obrysové písmo, opakuje se po obvodu',
      parametry: [
        { id: 'vyska', nazev: 'Výška písma (mm)', min: 4, max: 60, krok: 1, vych: 12 },
        { id: 'tah', nazev: 'Tloušťka tahu (mm)', min: 0.6, max: 8, krok: 0.1, vych: 1.8 },
        { id: 'mezera', nazev: 'Mezera mezi opakováními (× výška)', min: 0.3, max: 4, krok: 0.1, vych: 1.2 },
        { id: 'radkovani', nazev: 'Řádkování (× výška)', min: 1.2, max: 4, krok: 0.1, vych: 1.8 },
      ],
    },
    {
      id: 'obrazek', nazev: 'Vlastní obrázek', ikona: '🖼', pomer: null, obrazek: true, popis: 'Výšková mapa z jasu obrázku (světlé = motiv)',
      parametry: [
        { id: 'rozmazat', nazev: 'Rozmazat (průchodů)', min: 0, max: 8, krok: 1, vych: 1 },
        { id: 'invertovat', nazev: 'Invertovat (0/1)', min: 0, max: 1, krok: 1, vych: 0 },
        { id: 'kontrast', nazev: 'Kontrast', min: 0.5, max: 3, krok: 0.1, vych: 1 },
      ],
    },
  ];
  // z knihovny povrch3d se nabízí jen to, co dává smysl pro otisk do hlíny (všechny dlaždice jsou bezešvé)
  const Z_KNIHOVNY = ['ryhy', 'rybikost', 'vlny', 'sestiuhelnik', 'cihly', 'dlazba', 'kamen', 'kvadry', 'kostky', 'supiny', 'tkanina', 'vrub', 'slza', 'hrbolky', 'kuze', 'pisek', 'mozaika', 'prkna', 'palisada', 'sindel'];
  const knihovna = () => (LIB ? Z_KNIHOVNY.map(id => LIB.podleId(id)).filter(Boolean) : []);
  const SEZNAM = () => VLASTNI.concat(knihovna());
  const podleId = id => VLASTNI.find(v => v.id === id) || (LIB && Z_KNIHOVNY.includes(id) ? LIB.podleId(id) : null);
  const vlastni = id => VLASTNI.some(v => v.id === id);
  function vychoziParametry(id) {
    const v = podleId(id), o = {};
    if (v) for (const q of v.parametry) o[q.id] = q.vych;
    return o;
  }

  /* ---------- nápis ---------- */
  const cacheTextu = new Map();
  /** Úsečky nápisu jednotahovým písmem v mm (účaří y = 0): {seg: Float64Array [ax, ay, bx, by…], sirka, vyska}. */
  function usecky(text, vyska) {
    const k = text + '|' + vyska;
    if (cacheTextu.has(k)) return cacheTextu.get(k);
    const t = PISMO.text(text, vyska), seg = [];
    for (const l of t.cary) for (let i = 1; i < l.length; i++) seg.push(l[i - 1][0], l[i - 1][1], l[i][0], l[i][1]);
    const r = { seg: Float64Array.from(seg), sirka: t.sirka, vyska };
    if (cacheTextu.size > 20) cacheTextu.delete(cacheTextu.keys().next().value);
    cacheTextu.set(k, r);
    return r;
  }
  /** Čitelné znaky pro jednotahové písmo (bez diakritiky, velká písmena). */
  const znakyPisma = s => PISMO.bezDiakritiky(String(s).toUpperCase()).split('').filter(c => PISMO.ZNAKY[c] !== undefined).join('');

  /* ---------- obrázek ---------- */
  function dekodujB64(b64) {
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') return Uint8Array.from(Buffer.from(b64, 'base64'));
    const s = atob(b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  const cacheObr = new Map();

  /** Připraví vzor projektu: vz = p.vzor ({id, par, text, pismo, obrazek, otocit}). */
  function priprav(vz) {
    const def = podleId(vz.id) || podleId('rybikost') || VLASTNI[0];
    const par = Object.assign(vychoziParametry(def.id), vz.par || {});
    let f, pomer, sirkaPrirozena = null;
    if (def.text) {
      const txt = znakyPisma(vz.text || '') || ' ';
      const U = usecky(txt, par.vyska), S = U.seg, w = par.tah, obrys = vz.pismo === 'obrys';
      const W = Math.max(U.sirka, par.vyska * 0.5) + par.mezera * par.vyska, H = par.vyska * par.radkovani;
      const x0 = par.mezera * par.vyska / 2, y0 = (H - par.vyska) / 2, lo = Math.max(0.5, Math.min(w * 0.35, 1.2)), hr = 0.12;
      sirkaPrirozena = W; pomer = H / W;
      f = (x, y) => {
        const X = x * W - x0, Y = y * H - y0;
        if (X < -w * 2 - 2 || X > U.sirka + w * 2 + 2 || Y < -w * 2 - 2 || Y > U.vyska + w * 2 + 2) return 0;
        let d = 1e9;
        for (let i = 0; i < S.length; i += 4) {
          const mnx = Math.min(S[i], S[i + 2]), mxx = Math.max(S[i], S[i + 2]);
          if (X < mnx - d || X > mxx + d) continue;
          const dd = dUsecka(X, Y, S[i], S[i + 1], S[i + 2], S[i + 3]);
          if (dd < d) d = dd;
        }
        return obrys ? cara(Math.abs(d - w / 2), lo, hr) : cara(d, w, hr);
      };
    } else if (def.obrazek) {
      const o = vz.obrazek;
      if (!o || !o.w || !o.h || !o.d) { f = () => 0; pomer = 1; }
      else {
        const k = o.d.length + '|' + o.d.slice(0, 64) + '|' + par.rozmazat;
        let m = cacheObr.get(k);
        if (!m) {
          const b = dekodujB64(o.d), jas = new Float32Array(o.w * o.h);
          for (let i = 0; i < jas.length; i++) jas[i] = (b[i] || 0) / 255;
          m = LIB.zObrazku(jas, o.w, o.h, { rozmazani: par.rozmazat });
          if (cacheObr.size > 6) cacheObr.delete(cacheObr.keys().next().value);
          cacheObr.set(k, m);
        }
        const inv = par.invertovat >= 0.5, kon = par.kontrast;
        f = (x, y) => { let v = LIB.vzorek(m, x, y); if (inv) v = 1 - v; return Math.max(0, Math.min(1, 0.5 + (v - 0.5) * kon)); };
        pomer = o.h / o.w;
      }
    } else {
      pomer = typeof def.pomer === 'function' ? def.pomer(par) : def.pomer || 1;
      const a = pomer;
      f = (x, y) => { const h = def.f(fr(x), fr(y), par, a); return h < 0 ? 0 : h > 1 ? 1 : h; };
    }
    if (vz.otocit) {   // otočení o 90°: šířka dlaždice = dřívější výška
      const g = f; f = (x, y) => g(fr(y), fr(1 - x));
      if (sirkaPrirozena) sirkaPrirozena *= pomer;
      pomer = 1 / pomer;
    }
    return { f, pomer, sirkaPrirozena, def, par, nazev: def.nazev };
  }

  const API = { VLASTNI, Z_KNIHOVNY, SEZNAM, podleId, vlastni, vychoziParametry, priprav, usecky, znakyPisma, sstep, fbm, hash };
  if (uzel) module.exports = API; else window.TVAL_VZORY = API;
})();
