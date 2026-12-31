(function () {
'use strict';

/* ============================================================
   Půdorys a rozvody – interaktivní návrhář.

   Vnitřní jednotka je centimetr, osa y míří dolů (jako na obrazovce).
   Stěny tvoří rovinný graf: uzly + stěny mezi nimi. Po každé úpravě
   geometrie se graf „znormalizuje“ (spojí blízké uzly, rozdělí stěny
   v kříženích a napojeních), takže rohy, T-spoje i místnosti se
   dopočítají samy.

   Vše, co se kreslí, vzniká jako seznam primitiv (polygon/čára, text,
   kružnice). Ze stejného seznamu se staví SVG na obrazovce, SVG/PNG
   i PDF export a DXF – výstupy proto vypadají stejně jako plocha.
   ============================================================ */

const KLIC = 'webapp_pudorys';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

const {
  V, prusecikPrimek, prusecikUsecek, projekce, plochaPoly, obvodPoly, bodVPoly, stredPopisku, orizni, zaokr, cl, esc, citacId, noveId, TYPY_STEN, PRESETY_TL, TYPY_OTVORU, SIRKY_DVERI, TYPY_ROZVODU, SKUPINY_ROZVODU, PRVKY, KAT_PRVKU, NABYTEK, SKUPINY_NABYTKU, PODLAHY, BARVY_PODLAH, novePatro, novyProjekt, fmtCislo, parseCislo, fmtM2, fmtM, stupen, stenyUzlu, stenaDle, novyUzel, rozdelStenu, uzelNaBode, pridejStenu, normalizuj, uklid, posunUzelLogicky, napojeniNaStenu, trasaStenami, zjednodusTrasu, bodCesty, trasaZCesty, prepocitejTrasy, geometrie, bodSteny, vyskaSteny, kotvaBod, oblouk, transformace, bod, obdel, elipsa, tvaryPrvku, tvaryNabytku,
} = window.PUDJADRO;
const W = window.PUDVYPOCTY, { SABLONY, vzorovyProjekt } = window.PUDSABLONY;

let proj = novyProjekt();
const P = () => proj.patra[proj.aktivni];
/* Rozměr pro kótu v jednotkách projektu. */
function fmtRozmer(cm) {
  const j = proj.jednotky;
  if (j === 'mm') return String(Math.round(cm * 10));
  if (j === 'm') return (Math.round(cm) / 100).toFixed(2).replace('.', ',');
  return fmtCislo(cm, 1);
}
function jednotkaTxt() { return proj.jednotky; }
function naCm(v) { return proj.jednotky === 'mm' ? v / 10 : proj.jednotky === 'm' ? v * 100 : v; }
function zCm(v) { return proj.jednotky === 'mm' ? v * 10 : proj.jednotky === 'm' ? v / 100 : v; }

/* ============================================================
   Primitiva a barvy
   ============================================================ */
const PALETA_TISK = {
  papir: '#ffffff', mrizka: '#eeeeee', mrizka2: '#dddddd', cara: '#111111', tenka: '#3a3f45', kota: '#1d1d1d',
  text: '#111111', zed_obv: '#9ea6b0', zed_nos: '#b6bcc3', zed_pri: '#cdd1d6', zed_sdk: '#dde1e5',
  mistnost: '#f7f9fc', mistnost2: '#eaf1fb', nabytek: '#5f666e', sklo: '#2f6fce', duch: '#e3e3e3',
  vyber: '#e67e00', nahled: '#2f6fce', vodit: '#d6249f', pruhl: 'none', slaby: '#b9bfc6', zona: '#f3d9a8',
};
function barvaObrazovka(k) { if (!k) return 'none'; if (k[0] === '#' || k === 'none') return k; if (k === 'pruhl') return 'transparent'; return 'var(--pl-' + k + ')'; }
function barvaTisk(k) { if (!k) return 'none'; if (k[0] === '#' || k === 'none') return k; return PALETA_TISK[k] || '#000000'; }

const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;

/* Převod primitiv na SVG. */
function doSvg(prims, o) {
  const px = o.px;
  let out = '';
  for (const q of prims) {
    const data = q.k ? ` data-k="${q.k}" data-id="${esc(q.id)}"${q.i != null ? ` data-i="${q.i}"` : ''}` : '';
    if (q.t === 'p') {
      if (q.pts.length < 2) continue;
      const d = 'M' + q.pts.map(p => r2(p.x) + ' ' + r2(p.y)).join('L') + (q.z ? 'Z' : '');
      let st = 'fill:' + (q.f ? o.barva(q.f) : 'none') + ';stroke:' + (q.s ? o.barva(q.s) : 'none');
      if (q.s) st += ';stroke-width:' + r3((q.w || 1) * px);
      if (q.d) st += ';stroke-dasharray:' + q.d.map(x => r3(x * px)).join(' ');
      if (q.op != null) st += ';opacity:' + q.op;
      st += ';stroke-linejoin:round;stroke-linecap:' + (q.d ? 'butt' : 'round');
      if (q.np) st += ';pointer-events:none';
      out += `<path d="${d}" style="${st}"${data}/>`;
      if (q.hit && !o.tisk) out += `<path d="${d}" style="fill:none;stroke:transparent;stroke-width:${r3(12 * px)}"${data}/>`;
    } else if (q.t === 'c') {
      let st = 'fill:' + (q.f ? o.barva(q.f) : 'none') + ';stroke:' + (q.s ? o.barva(q.s) : 'none');
      if (q.s) st += ';stroke-width:' + r3((q.w || 1) * px);
      if (q.op != null) st += ';opacity:' + q.op;
      if (q.np) st += ';pointer-events:none';
      const r = q.rpx ? q.rpx * px : q.r;
      out += `<circle cx="${r2(q.x)}" cy="${r2(q.y)}" r="${r3(r)}" style="${st}"${data}/>`;
    } else if (q.t === 't') {
      const vel = q.sw || (q.s || 11) * px;
      const tr = q.r ? ` transform="rotate(${r2(q.r)} ${r2(q.x)} ${r2(q.y)})"` : '';
      let st = 'fill:' + o.barva(q.f || 'text') + ';font-size:' + r3(vel) + 'px' + (q.b ? ';font-weight:bold' : '');
      if (q.halo) st += ';paint-order:stroke;stroke:' + o.barva('papir') + ';stroke-width:' + r3(vel * 0.28) + ';stroke-linejoin:round';
      if (q.np) st += ';pointer-events:none';
      out += `<text x="${r2(q.x)}" y="${r2(q.y)}" text-anchor="${q.a || 'middle'}" style="${st}"${tr}${data}>${esc(q.txt)}</text>`;
    } else if (q.t === 'img') {
      out += `<image href="${q.src}" x="${r2(q.x)}" y="${r2(q.y)}" width="${r2(q.w)}" height="${r2(q.h)}" opacity="${q.op}" preserveAspectRatio="none" style="pointer-events:none"/>`;
    }
  }
  return out;
}

/* Šířka textu – odhad pro rozmístění kót (Arial ~0,55 em na znak). */
const sirkaTextu = (txt, vel) => String(txt).length * vel * 0.56;

/* ============================================================
   Kóty
   ============================================================ */
function kresliKotu(prims, K, o, zvyr) {
  const px = o.px;
  const P1 = K.P1, P2 = K.P2, u = K.u, nn = K.nn;
  const D1 = V.add(P1, V.mul(nn, K.off));
  const D2 = V.add(P2, V.mul(nn, K.off - V.dot(V.sub(P2, P1), nn)));
  const barva = zvyr ? 'vyber' : 'kota';
  const L = 'KOTY';
  for (const [P, D] of [[P1, D1], [P2, D2]]) {
    const dd = V.dot(V.sub(D, P), nn);
    if (Math.abs(dd) < 4 * px) continue;
    const sg = Math.sign(dd);
    prims.push({ t: 'p', pts: [V.add(P, V.mul(nn, sg * Math.min(3 * px, Math.abs(dd) / 3))), V.add(D, V.mul(nn, sg * 3 * px))], s: barva, w: 0.7, L, np: true });
  }
  prims.push({ t: 'p', pts: [V.sub(D1, V.mul(u, 4 * px)), V.add(D2, V.mul(u, 4 * px))], s: barva, w: 0.8, L, k: 'kota', id: K.key, hit: true });
  const sikmo = V.norm(V.add(u, V.mul(nn, -1)));
  for (const D of [D1, D2]) prims.push({ t: 'p', pts: [V.sub(D, V.mul(sikmo, 4 * px)), V.add(D, V.mul(sikmo, 4 * px))], s: barva, w: 1.6, L, np: true });
  if (K.mezi) for (const D of K.mezi) {
    const Dm = V.add(D, V.mul(nn, K.off - V.dot(V.sub(D, P1), nn)));
    prims.push({ t: 'p', pts: [V.sub(Dm, V.mul(sikmo, 4 * px)), V.add(Dm, V.mul(sikmo, 4 * px))], s: barva, w: 1.6, L, np: true });
  }
  const t = textKoty(K, px);
  prims.push({ t: 't', x: t.x, y: t.y, txt: t.txt, s: VEL_KOTY, r: t.a, f: barva, L, k: 'kotaT', id: K.key, halo: true });
}
const VEL_KOTY = 10.5;
/* Kde stojí číslo kóty (a kolik místa zabere) – potřebuje to kreslení i hledání volného místa. */
function textKoty(K, px, off, varianta) {
  const { P1, P2, u, nn } = K;
  if (off == null) off = K.off;
  const v = varianta != null ? varianta : K.varianta || 0;      // 1 = krátký úsek popsat z druhého konce, 2 = číslo pod čárou
  const D1 = V.add(P1, V.mul(nn, off)), D2 = V.add(P2, V.mul(nn, off - V.dot(V.sub(P2, P1), nn)));
  const txt = K.text != null ? K.text : fmtRozmer(K.hodnota);
  let a = Math.atan2(u.y, u.x) * 180 / Math.PI;
  if (a > 90.5 || a <= -89.5) a -= 180;
  if (a <= -180) a += 360;
  const ar = a * Math.PI / 180;
  const nahoru = { x: Math.sin(ar), y: -Math.cos(ar) };
  const vel = VEL_KOTY;
  let M = V.lerp(D1, D2, 0.5);
  const delka = V.dist(D1, D2);
  const tw = sirkaTextu(txt, vel * px);
  if (tw + 6 * px > delka) {
    // krátký úsek – číslo vedle, ve směru čtení
    let smer = V.dot(u, { x: Math.cos(ar), y: Math.sin(ar) }) > 0 ? 1 : -1;
    if (v & 1) smer = -smer;
    M = V.add(smer > 0 ? D2 : D1, V.mul(u, smer * (tw / 2 + 5 * px)));
  }
  M = V.add(M, V.mul(nahoru, v & 2 ? -(vel * 0.8 + 2) * px : 2.5 * px));
  return { x: M.x, y: M.y, a, txt, box: boxTextu(M.x, M.y, txt, vel * px, a) };
}
/* ---------- volné místo pro popisky ---------- */
/* Obdélník [x0, y0, x1, y1] textu se základnou uprostřed v (x, y), natočeného o a°. */
function boxTextu(x, y, txt, vel, a) {
  const w = sirkaTextu(txt, vel) / 2 + vel * 0.12, ar = (a || 0) * Math.PI / 180, c = Math.cos(ar), s = Math.sin(ar);
  const xs = [], ys = [];
  for (const [px, py] of [[-w, -vel * 0.82], [w, -vel * 0.82], [w, vel * 0.18], [-w, vel * 0.18]]) { xs.push(x + px * c - py * s); ys.push(y + px * s + py * c); }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
const boxPrekryv = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const boxBodu = pts => pts.reduce((b, q) => [Math.min(b[0], q.x), Math.min(b[1], q.y), Math.max(b[2], q.x), Math.max(b[3], q.y)], [Infinity, Infinity, -Infinity, -Infinity]);
/* Vnitřní kóty (bez ručně nastaveného odsazení) si hledají místo, kde se čísla nepřekrývají.
   Na obrazovce se při oddálení kóta bez místa vynechá, do exportu jde vždy. */
function rozmistiKoty(K, o, obsazeno) {
  const px = o.px, skup = new Map();
  for (const k of K) {
    if (!k.vnitrni) { obsazeno.push(textKoty(k, px).box); continue; }
    if (!skup.has(k.stena)) skup.set(k.stena, []);
    skup.get(k.stena).push(k);
  }
  const vynechat = new Set(), krok = 16 * Math.max(0.8, px);
  for (const G of [...skup.values()].sort((a, b) => Math.max(...b.map(k => k.hodnota)) - Math.max(...a.map(k => k.hodnota)))) {
    let nej = null;
    for (let i = 0; i < (G[0].rucni ? 1 : 6); i++) {
      const b = [], va = []; let c = 0;
      for (const j of G.map((_, q) => q).sort((x, y) => G[y].hodnota - G[x].hodnota)) {      // dlouhé úseky mají číslo uprostřed, krátké se přizpůsobí
        let m = null;
        for (const v of [0, 1, 2, 3]) {
          const x = textKoty(G[j], px, G[j].off + i * krok, v).box, cv = obsazeno.reduce((t, y) => t + boxPrekryv(x, y), 0) + b.reduce((t, y) => t + boxPrekryv(x, y), 0);
          if (!m || cv < m.cv - 1e-6) m = { cv, v, x };
          if (cv < 1e-6) break;
        }
        c += m.cv; b.push(m.x); va[j] = m.v;
      }
      if (!nej || c < nej.c - 1e-6) nej = { c, i, b, va };
      if (c < 1e-6) break;
    }
    const jeVyber = o.vyber && G.some(k => o.vyber.has('kota:' + k.key) || o.vyber.has('stena:' + k.stena));
    if (nej.c > 0 && !G[0].rucni && !o.tisk && px > 1.1 && !jeVyber) { G.forEach(k => vynechat.add(k)); continue; }
    G.forEach((k, j) => { k.off += nej.i * krok; k.varianta = nej.va[j]; });
    obsazeno.push(...nej.b);
  }
  return vynechat.size ? K.filter(k => !vynechat.has(k)) : K;
}
/* Popisek místnosti: co nejblíž zvolenému bodu, ale ne přes kóty, prvky a další popisky. */
function mistoPopisku(m, radky, px, obsazeno, mirne) {
  const w = Math.max(...radky.map(([t, v]) => sirkaTextu(t, v * px))) / 2 + 2 * px, box = q => [q.x - w, q.y - 13 * px, q.x + w, q.y + 15 * px];
  const cena = q => {
    const b = box(q), rohy = [bod(b[0], b[1]), bod(b[2], b[1]), bod(b[2], b[3]), bod(b[0], b[3])];
    let c = V.dist(q, m.popis) / 400, pl = (b[2] - b[0]) * (b[3] - b[1]);
    for (const r of rohy) if (!bodVPoly(r, m.rohy)) c += 1.5;
    for (const x of obsazeno) c += 5 * boxPrekryv(b, x) / pl + (boxPrekryv(b, x) > 0 ? 0.4 : 0);
    for (const x of mirne) c += 0.5 * boxPrekryv(b, x) / pl;
    return c;
  };
  let nej = { q: m.popis, c: cena(m.popis) };
  if (m.zaznam && m.zaznam.rucne) { obsazeno.push(box(m.popis)); return m.popis; }
  if (nej.c > 0.01) {
    const B = boxBodu(m.rohy), N = 9;
    for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
      const q = bod(B[0] + (B[2] - B[0]) * i / N, B[1] + (B[3] - B[1]) * j / N);
      if (!bodVPoly(q, m.rohy)) continue;
      const c = cena(q); if (c < nej.c) nej = { q, c };
    }
  }
  obsazeno.push(box(nej.q));
  return nej.q;
}

/* Seznam kót patra (automatické i vlastní) – slouží k vykreslení
   i k úpravám (každá kóta ví, jak změnit výkres). */
function sestavKoty(p, G, o) {
  const K = [];
  const vr = proj.vrstvy;
  if (vr.kotySten) {
    for (const id in G.st) {
      const g = G.st[id], w = g.w;
      const S = g.kotaStrana === 'R' ? -1 : 1;
      const F1 = S > 0 ? g.aL : g.aR, F2 = S > 0 ? g.bL : g.bR;
      const nn = V.mul(g.n, S);
      const off0 = w.kota && w.kota.off != null ? w.kota.off : (g.venkovni ? 60 : 28);
      const otv = p.otvory.filter(x => x.stena === id).sort((a, b) => a.pos - b.pos);
      const hodnota = V.dot(V.sub(F2, F1), g.d);
      // krátké vnitřní úseky bez otvorů (napojení příček) jen zahlcují výkres
      if (!g.venkovni && !otv.length && hodnota < 60 && !(w.kota && w.kota.off != null)) continue;
      // při velkém oddálení jen vnější kóty – vnitřní by se slily (exporty je mají vždy)
      if (!g.venkovni && ((o && !o.tisk && o.px > 2.4) || vr.kotyVnitrni === false)) continue;
      const spol = { stena: id, vnitrni: !g.venkovni, rucni: !!(w.kota && w.kota.off != null) };
      const klicT = id + ':t', klicR = id + ':r';
      const koncovy = uzel => {
        // posouvá se ten konec, který je méně provázaný
        return stupen(p, uzel);
      };
      const upravCelek = nova => {
        const delta = nova - hodnota;
        if (Math.abs(delta) < 1e-6) return;
        if (koncovy(w.a) < koncovy(w.b)) posunUzelLogicky(p, w.a, V.mul(g.d, -delta));
        else posunUzelLogicky(p, w.b, V.mul(g.d, delta));
      };
      if (otv.length && !p.skryteKoty[klicR]) {
        const body = [F1];
        const s0f = V.dot(V.sub(F1, g.A), g.d);
        for (const x of otv) {
          body.push(bodSteny(g, x.pos - x.sirka / 2, S * g.t / 2));
          body.push(bodSteny(g, x.pos + x.sirka / 2, S * g.t / 2));
        }
        body.push(F2);
        for (let i = 0; i < body.length - 1; i++) {
          const hod = V.dot(V.sub(body[i + 1], body[i]), g.d);
          if (hod < 0.5) continue;
          const jeOtvor = i % 2 === 1, oi = Math.floor(i / 2);
          K.push({ ...spol,
            key: klicR + ':' + i, skup: klicR, P1: body[i], P2: body[i + 1], u: g.d, nn, off: off0, hodnota: hod,
            edit: v => {
              const delta = v - hod;
              if (jeOtvor) { const x = otv[oi]; x.sirka = Math.max(20, x.sirka + delta); x.pos += delta / 2; }
              else if (oi < otv.length) otv[oi].pos += delta;
              else otv[otv.length - 1].pos -= delta;
            },
            setOff: v => { w.kota = w.kota || {}; w.kota.off = v; },
            smaz: () => { p.skryteKoty[klicR] = 1; },
            popis: jeOtvor ? 'šířka otvoru' : 'odstup otvoru',
          });
        }
        void s0f;
      }
      if (!p.skryteKoty[klicT]) {
        const retez = otv.length && !p.skryteKoty[klicR];
        K.push({ ...spol,
          key: klicT, P1: F1, P2: F2, u: g.d, nn, off: off0 + (retez ? 28 : 0), hodnota,
          edit: upravCelek,
          setOff: v => { w.kota = w.kota || {}; w.kota.off = v - (retez ? 28 : 0); },
          smaz: () => { p.skryteKoty[klicT] = 1; },
          popis: 'délka líce stěny',
        });
      }
    }
  }
  if (vr.kotyCelk && p.steny.length) {
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const id in G.st) for (const q of G.st[id].poly) { minx = Math.min(minx, q.x); maxx = Math.max(maxx, q.x); miny = Math.min(miny, q.y); maxy = Math.max(maxy, q.y); }
    const off = p.kotyCelkOff != null ? p.kotyCelkOff : 130;
    if (!p.skryteKoty['celk:h']) K.push({
      key: 'celk:h', P1: { x: minx, y: miny }, P2: { x: maxx, y: miny }, u: { x: 1, y: 0 }, nn: { x: 0, y: -1 }, off,
      hodnota: maxx - minx, setOff: v => { p.kotyCelkOff = v; }, smaz: () => { p.skryteKoty['celk:h'] = 1; }, popis: 'celková šířka',
    });
    if (!p.skryteKoty['celk:v']) K.push({
      key: 'celk:v', P1: { x: minx, y: miny }, P2: { x: minx, y: maxy }, u: { x: 0, y: 1 }, nn: { x: -1, y: 0 }, off,
      hodnota: maxy - miny, setOff: v => { p.kotyCelkOff = v; }, smaz: () => { p.skryteKoty['celk:v'] = 1; }, popis: 'celková hloubka',
    });
  }
  if (vr.kotyVlastni) {
    for (const k of p.koty) {
      const A = kotvaBod(p, G, k.a), B = kotvaBod(p, G, k.b);
      if (!A || !B || V.dist(A, B) < 0.1) continue;
      const u = k.smer === 'h' ? { x: A.x <= B.x ? 1 : -1, y: 0 } : k.smer === 'v' ? { x: 0, y: A.y <= B.y ? 1 : -1 } : V.norm(V.sub(B, A));
      const nn = V.perp(u);
      const hod = Math.abs(V.dot(V.sub(B, A), u));
      K.push({
        key: k.id, vlastni: k, P1: A, P2: B, u, nn, off: k.off, hodnota: hod, text: k.text || null,
        edit: v => posunKotvu(p, G, k.b, V.mul(u, v - hod)) || posunKotvu(p, G, k.a, V.mul(u, hod - v)),
        setOff: v => { k.off = v; },
        smaz: () => { p.koty = p.koty.filter(x => x !== k); },
        popis: 'vlastní kóta',
      });
    }
  }
  return K;
}

/* Posune objekt, na který kóta ukazuje. Vrací true, pokud to šlo. */
function posunKotvu(p, G, k, vek) {
  if (!k) return false;
  if (k.n) { posunUzelLogicky(p, k.n, vek); return true; }
  if (k.w) { const g = G.st[k.w]; if (!g) return false; posunUzelLogicky(p, k.c[0] === 'a' ? g.w.a : g.w.b, vek); return true; }
  if (k.o) {
    const o = p.otvory.find(x => x.id === k.o), g = o && G.st[o.stena];
    if (!g) return false;
    const c = V.dot(g.d, vek);
    if (Math.abs(V.dot(g.d, V.norm(vek))) < 0.2) return false;
    o.pos += c; return true;
  }
  if (k.e) { const e = p.prvky.find(x => x.id === k.e); if (!e) return false; e.x += vek.x; e.y += vek.y; return true; }
  if (k.x != null) { k.x += vek.x; k.y += vek.y; return true; }
  return false;
}

/* Značky mají na výkresu čitelnou velikost i v malém měřítku; tělesa a skříně zůstávají ve skutečné. */
const VE_SKUTECNOSTI = ['radiator', 'rozvadec', 'kotel', 'zasobnik', 'rozdelovac', 'vztJednotka', 'plynomer'];
const meritkoZnacky = (e, px) => VE_SKUTECNOSTI.includes(e.typ) ? 1 : cl(px * 1.05, 0.9, 2.2);
/* Souběžné trasy v ose stejné stěny se kreslí vedle sebe (skutečná poloha se nemění). */
const PORADI_SITI = ['elektro', 'el400', 'slabo', 'sv', 'tv', 'cirk', 'odpad', 'top_p', 'top_z', 'plyn', 'vzt', 'destova'];
function pruhyTras(p, px) {
  const mapa = new Map(), videt = p.rozvody.filter(r => TYPY_ROZVODU[r.typ] && proj.vrstvy[TYPY_ROZVODU[r.typ].skup]);
  const klice = [...new Set(videt.filter(r => r.auto).map(r => PORADI_SITI.indexOf(r.typ) * 1000 + (W.okruhTrasy(p, r) ? parseInt(W.okruhTrasy(p, r).replace(/\D/g, ''), 10) || 0 : 0)))].sort((a, b) => a - b);
  const krok = Math.min(2.6 * px, 14 / Math.max(1, klice.length - 1));
  for (const r of videt) if (r.auto) mapa.set(r, (klice.indexOf(PORADI_SITI.indexOf(r.typ) * 1000 + (W.okruhTrasy(p, r) ? parseInt(W.okruhTrasy(p, r).replace(/\D/g, ''), 10) || 0 : 0)) - (klice.length - 1) / 2) * krok);
  return mapa;
}
/* Rovnoběžně odsadí lomenou čáru; krajní body (prvky) zůstanou na místě. Odsazení je vztažené ke
   směru „doprava/dolů“, aby trasy vedené proti sobě neskončily na jedné straně. */
function odsadTrasu(body, off) {
  if (!off || body.length < 3) return body;
  const u = [];
  for (let i = 0; i < body.length - 1; i++) {
    const d = V.norm(V.sub(body[i + 1], body[i])), s = d.x + d.y * 1.0001 >= 0 ? 1 : -1;
    const kraj = i === 0 || i === body.length - 2;
    u.push({ a: V.add(body[i], V.mul(V.perp(d), kraj ? 0 : s * off)), d });
  }
  const out = [body[0]];
  for (let i = 1; i < body.length - 1; i++) out.push(prusecikPrimek(u[i - 1].a, u[i - 1].d, u[i].a, u[i].d) || u[i].a);
  out.push(body[body.length - 1]);
  return out;
}

/* ============================================================
   Sestavení výkresu jednoho patra
   ============================================================ */
function sestavVykres(p, pi, o) {
  const prims = [];
  const G = o.G || geometrie(p, pi);
  prepocitejTrasy(p, G);
  const vr = proj.vrstvy;
  const px = o.px;
  const vyb = o.vyber || new Set();
  const je = (k, id) => vyb.has(k + ':' + id);
  const bNab = vr.ztlumit ? 'slaby' : 'nabytek';

  // podložený obrázek
  if (!o.tisk && vr.podklad && p.podklad) {
    const b = p.podklad;
    prims.push({ t: 'img', src: b.src, x: b.x, y: b.y, w: b.w, h: b.h, op: b.op != null ? b.op : 0.45 });
  }
  // spodní patro jako podklad
  if (vr.duch && !o.tisk) {
    const pod = proj.patra[pi - 1];
    if (pod) {
      const Gp = geometrie(pod, pi - 1);
      for (const id in Gp.st) prims.push({ t: 'p', pts: Gp.st[id].poly, z: true, f: 'duch', np: true });
    }
  }
  // místnosti – výplň
  if (vr.mistnosti) {
    for (const m of G.mistnosti) {
      const sel = m.zaznam && je('mistnost', m.zaznam.id);
      prims.push({ t: 'p', pts: m.rohy, z: true, f: sel ? 'mistnost2' : 'mistnost', L: 'MISTNOSTI', k: 'mistnost', id: m.klic, pl: true });
    }
  }
  // vybavení
  if (vr.nabytek) {
    for (const n of p.nabytek) {
      const T = transformace(n.x, n.y, n.rot || 0);
      const sel = je('nabytek', n.id);
      for (const tv of tvaryNabytku(n)) {
        if (tv.text) { const q = T(bod(tv.x, tv.y)); prims.push({ t: 't', x: q.x, y: q.y, txt: tv.text, sw: tv.vel, r: n.rot || 0, f: bNab, L: 'NABYTEK', np: true }); continue; }
        prims.push({
          t: 'p', pts: tv.pts.map(T), z: tv.z, f: tv.f === 's' ? (sel ? 'vyber' : bNab) : (tv.f || null), s: sel ? 'vyber' : bNab,
          w: tv.w || (tv.hlavni ? 1.1 : 0.8), d: tv.d, L: 'NABYTEK', k: tv.hlavni ? 'nabytek' : null, id: n.id,
        });
      }
    }
  }
  // stěny – výplň
  for (const id in G.st) {
    const g = G.st[id];
    const typ = TYPY_STEN[g.w.typ] || TYPY_STEN.pricka;
    prims.push({ t: 'p', pts: g.poly, z: true, f: typ.barva, L: 'STENY_VYPLN', k: 'stena', id, vypln: true });
  }
  // styk tří a více stěn: tenčí stěna by jinak trčela špičkou do silnější
  for (const id in G.inc) {
    if (G.stupen[id] < 3) continue;
    const nej = G.inc[id].reduce((a, b) => (b.t > a.t ? b : a));
    const typ = TYPY_STEN[nej.g.w.typ] || TYPY_STEN.pricka;
    prims.push({ t: 'p', pts: [].concat(...G.rohy[id]), z: true, f: typ.barva, L: 'STENY_VYPLN', k: 'stena', id: nej.g.w.id, vypln: true });
  }
  // otvory – mezera ve zdi a značka
  const otvPodleSteny = {}, obsazeno = [];
  for (const x of p.otvory) (otvPodleSteny[x.stena] = otvPodleSteny[x.stena] || []).push(x);
  for (const x of p.otvory) {
    const g = G.st[x.stena]; if (!g) continue;
    const t = g.t, s0 = x.pos - x.sirka / 2, s1 = x.pos + x.sirka / 2;
    const sel = je('otvor', x.id);
    const bar = sel ? 'vyber' : 'cara';
    const L = 'OTVORY';
    prims.push({ t: 'p', pts: [bodSteny(g, s0, t / 2 + 0.4), bodSteny(g, s1, t / 2 + 0.4), bodSteny(g, s1, -t / 2 - 0.4), bodSteny(g, s0, -t / 2 - 0.4)], z: true, f: 'papir', k: 'otvor', id: x.id, L: 'OTVORY_VYPLN', vypln: true });
    const S = x.strana || 1;
    if (x.typ === 'okno' || x.typ === 'balkon') {
      prims.push({ t: 'p', pts: [bodSteny(g, s0, t / 2), bodSteny(g, s1, t / 2)], s: bar, w: 0.7, L, np: true });
      prims.push({ t: 'p', pts: [bodSteny(g, s0, -t / 2), bodSteny(g, s1, -t / 2)], s: bar, w: 0.7, L, np: true });
      prims.push({ t: 'p', pts: [bodSteny(g, s0, 2.5), bodSteny(g, s1, 2.5), bodSteny(g, s1, -2.5), bodSteny(g, s0, -2.5)], z: true, s: sel ? 'vyber' : 'sklo', w: 1, L, k: 'otvor', id: x.id });
    }
    if (x.typ === 'dvere' || x.typ === 'balkon' || x.typ === 'dvere2') {
      for (const [sh, smer, sirka] of W.kridlaDveri(x)) {
        const H = bodSteny(g, sh, S * t / 2);
        const na = V.mul(g.n, S), ve = V.mul(g.d, smer);
        const E = V.add(H, V.mul(na, sirka));
        const a0 = Math.atan2(na.y, na.x), a1 = Math.atan2(ve.y, ve.x);
        let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        prims.push({ t: 'p', pts: [H, E], s: bar, w: 1.5, L, k: 'otvor', id: x.id });
        prims.push({ t: 'p', pts: oblouk(H, sirka, a0, a0 + da, 16), s: bar, w: 0.6, d: x.typ === 'balkon' ? [3, 2] : null, L, np: true });
      }
    }
    if (x.typ === 'posuvne') {
      const off1 = S * (t / 2 + 2), off2 = S * (t / 2 + 6);
      const a = s0 + x.sirka * 0.35, b = s1 + x.sirka * 0.35;
      prims.push({ t: 'p', pts: [bodSteny(g, a, off1), bodSteny(g, b, off1), bodSteny(g, b, off2), bodSteny(g, a, off2)], z: true, s: bar, w: 1.2, L, k: 'otvor', id: x.id });
      const m = bodSteny(g, x.pos, S * (t / 2 + 14)), sp = V.mul(g.d, x.sirka * 0.25);
      prims.push({ t: 'p', pts: [V.sub(m, sp), V.add(m, sp)], s: bar, w: 0.8, L, np: true });
      const hr = V.add(m, sp);
      prims.push({ t: 'p', pts: [V.add(V.sub(hr, V.mul(g.d, 5)), V.mul(g.n, 3)), hr, V.sub(V.sub(hr, V.mul(g.d, 5)), V.mul(g.n, 3))], s: bar, w: 0.8, L, np: true });
    }
    if (x.typ === 'pruchod') {
      prims.push({ t: 'p', pts: [bodSteny(g, s0, t / 2), bodSteny(g, s1, t / 2)], s: bar, w: 0.7, d: [4, 3], L, np: true });
      prims.push({ t: 'p', pts: [bodSteny(g, s0, -t / 2), bodSteny(g, s1, -t / 2)], s: bar, w: 0.7, d: [4, 3], L, np: true });
    }
    for (const s of [s0, s1]) prims.push({ t: 'p', pts: [bodSteny(g, s, t / 2), bodSteny(g, s, -t / 2)], s: 'cara', w: 1.6, L: 'STENY', np: true });
    if (vr.popisyOtvoru && !(!o.tisk && o.px > 2.4)) {
      const stranaTxt = (x.typ === 'okno') ? (g.kotaStrana === 'R' ? 1 : -1) : -S;
      const m = bodSteny(g, x.pos, stranaTxt * (t / 2 + 7 * px + 3));
      let a = Math.atan2(g.d.y, g.d.x) * 180 / Math.PI;
      if (a > 90.5 || a <= -89.5) a -= 180;
      const txt = fmtRozmer(x.sirka) + '/' + fmtRozmer(x.vyska) + (x.parapet ? '  P ' + fmtRozmer(x.parapet) : '');
      const ar = a * Math.PI / 180, dol = { x: -Math.sin(ar), y: Math.cos(ar) };
      const posun = V.dot(V.mul(g.n, stranaTxt), dol) > 0 ? 3.5 * px : -1 * px;
      const q = V.add(m, V.mul(dol, posun));
      prims.push({ t: 't', x: q.x, y: q.y, txt, s: 8.5, r: a, f: sel ? 'vyber' : 'tenka', L: 'POPISY', np: true });
      obsazeno.push(boxTextu(q.x, q.y, txt, 8.5 * px, a));
    }
  }
  // stěny – obrysové čáry přerušené otvory
  for (const id in G.st) {
    const g = G.st[id];
    const otv = (otvPodleSteny[id] || []).map(x => [x.pos - x.sirka / 2, x.pos + x.sirka / 2]).sort((a, b) => a[0] - b[0]);
    for (const [zac, kon, off] of [[g.aL, g.bL, g.t / 2], [g.aR, g.bR, -g.t / 2]]) {
      let odb = zac;
      for (const [s0, s1] of otv) {
        prims.push({ t: 'p', pts: [odb, bodSteny(g, s0, off)], s: 'cara', w: 1.6, L: 'STENY', np: true });
        odb = bodSteny(g, s1, off);
      }
      prims.push({ t: 'p', pts: [odb, kon], s: 'cara', w: 1.6, L: 'STENY', np: true });
    }
    if (G.stupen[g.w.a] === 1) prims.push({ t: 'p', pts: [g.aR, g.aL], s: 'cara', w: 1.6, L: 'STENY', np: true });
    if (G.stupen[g.w.b] === 1) prims.push({ t: 'p', pts: [g.bL, g.bR], s: 'cara', w: 1.6, L: 'STENY', np: true });
  }
  for (const id in G.rohy) {
    if (G.stupen[id] < 2) continue;
    for (const arr of G.rohy[id]) if (arr.length === 2) prims.push({ t: 'p', pts: arr, s: 'cara', w: 1.6, L: 'STENY', np: true });
  }
  // kóty si zaberou místo první, popisky místností se jim pak vyhnou
  if (vr.prvky) for (const e of p.prvky) if (PRVKY[e.typ] && vr[PRVKY[e.typ].kat] !== false) {
    const T0 = transformace(e.x, e.y, e.rot || 0), sc = meritkoZnacky(e, px), st = PRVKY[e.typ].stena;
    obsazeno.push(boxBodu([bod(-11 * sc, st ? 0 : -11 * sc), bod(11 * sc, st ? 18 * sc : 11 * sc)].map(T0)));
  }
  const kotyInst = rozmistiKoty(sestavKoty(p, G, o), o, obsazeno);
  // rozvody
  const pruhy = pruhyTras(p, px);
  for (const r of p.rozvody) {
    const def = TYPY_ROZVODU[r.typ]; if (!def || !vr[def.skup]) continue;
    const sel = je('rozvod', r.id), cara = odsadTrasu(r.body, sel ? 0 : pruhy.get(r) || 0);
    if (sel && !o.tisk) prims.push({ t: 'p', pts: cara, s: 'vyber', w: def.w + 5, op: 0.45, np: true });
    prims.push({ t: 'p', pts: cara, s: def.barva, w: def.w, d: def.dash, L: 'ROZVOD_' + r.typ.toUpperCase(), k: 'rozvod', id: r.id, hit: true });
    if (r.popis) {
      let nej = 0, nejL = -1;
      for (let i = 0; i < r.body.length - 1; i++) { const d = V.dist(r.body[i], r.body[i + 1]); if (d > nejL) { nejL = d; nej = i; } }
      const a1 = cara[nej], b1 = cara[nej + 1], dd = V.norm(V.sub(b1, a1));
      let a = Math.atan2(dd.y, dd.x) * 180 / Math.PI; if (a > 90.5 || a <= -89.5) a -= 180;
      const ar = a * Math.PI / 180, m = V.add(V.lerp(a1, b1, 0.5), V.mul({ x: Math.sin(ar), y: -Math.cos(ar) }, 4 * px));
      prims.push({ t: 't', x: m.x, y: m.y, txt: r.popis, s: 8.5, r: a, f: def.barva, L: 'ROZVOD_' + r.typ.toUpperCase(), halo: true, np: true });
    }
  }
  // prvky
  if (vr.prvky) {
    for (const e of p.prvky) {
      const def = PRVKY[e.typ]; if (!def) continue;
      if (vr[def.kat] === false) continue;
      const bar = KAT_PRVKU[def.kat].barva;
      const sel = je('prvek', e.id);
      const T0 = transformace(e.x, e.y, e.rot || 0), sc = meritkoZnacky(e, px), T = q => T0(bod(q.x * sc, q.y * sc));
      let prvni = true;
      for (const tv of tvaryPrvku(e)) {
        if (tv.text) { const q = T(bod(tv.x, tv.y)); prims.push({ t: 't', x: q.x, y: q.y, txt: tv.text, sw: tv.vel * sc, f: sel ? 'vyber' : bar, b: true, L: 'PRVKY', np: true }); continue; }
        prims.push({ t: 'p', pts: tv.pts.map(T), z: tv.z, f: tv.f === 'b' ? (sel ? 'vyber' : bar) : (prvni ? 'pruhl' : null), s: sel ? 'vyber' : bar, w: tv.w, L: 'PRVKY', k: 'prvek', id: e.id });
        prvni = false;
      }
      if (e.okruh && !(!o.tisk && o.px > 2.4)) {
        const q = T(bod(0, def.stena ? 24 : 16));
        obsazeno.push(boxTextu(q.x, q.y + 3 * px, e.okruh, 8.5 * px, 0));
        prims.push({ t: 't', x: q.x, y: q.y + 3 * px, txt: e.okruh, s: 8.5, f: bar, L: 'PRVKY', halo: true, np: true });
      }
    }
  }
  // popisky místností
  const mirne = [];
  if (vr.nabytek) for (const n of p.nabytek) mirne.push(boxBodu(W.obdelnikNabytku(n)));
  for (const x of p.otvory) for (const v of W.vyseceDveri(G, x)) mirne.push(boxBodu(v));
  if (vr.mistnosti) {
    for (const m of G.mistnosti) {
      const z = m.zaznam || {};
      const sel = z.id && je('mistnost', z.id);
      const bar = sel ? 'vyber' : 'text';
      const nazev = (z.cislo !== false ? m.cislo + '  ' : '') + (z.nazev || 'Místnost');
      const q = m.popisek = mistoPopisku(m, [[nazev, 11.5], [fmtM2(m.plocha) + (z.podlaha ? ' · ' + z.podlaha : ''), 10]], px, obsazeno, mirne);
      prims.push({ t: 't', x: q.x, y: q.y - 2 * px, txt: nazev, s: 11.5, b: true, f: bar, L: 'MISTNOSTI', k: 'mistnostP', id: m.klic, halo: true });
      prims.push({ t: 't', x: q.x, y: q.y + 12 * px, txt: fmtM2(m.plocha) + (z.podlaha ? ' · ' + z.podlaha : ''), s: 10, f: bar, L: 'MISTNOSTI', k: 'mistnostP', id: m.klic, halo: true });
    }
  }
  // kóty
  for (const K of kotyInst) kresliKotu(prims, K, o, vyb.has('kota:' + K.key) || (K.skup && vyb.has('kota:' + K.skup)));
  // texty
  if (vr.texty) {
    for (const t of p.texty) {
      const sel = je('text', t.id);
      prims.push({ t: 't', x: t.x, y: t.y, txt: t.text, sw: t.vel || 20, r: t.rot || 0, b: !!t.tucne, f: sel ? 'vyber' : 'text', a: 'middle', L: 'TEXT', k: 'text', id: t.id, halo: true });
    }
  }
  return { prims, G, koty: kotyInst };
}

/* ============================================================
   Stav aplikace, historie, ukládání
   ============================================================ */
const svg = $('#svg'), plocha = $('#plocha');
let pohled = { z: 1, tx: 0, ty: 0 };
let nastroj = 'vyber';
let vyber = new Set();               // 'druh:id'
let vyberVrchol = null;              // { id, i } – bod rozvodu
let posledni = null;                 // { prims, G, koty }
let kresleni = null;                 // rozdělaná akce nástroje
let tah = null;                      // tažení ve výběru
let kurzor = { x: 0, y: 0 };
let klavesy = { shift: false, alt: false, ctrl: false, mezera: false };
/* Ctrl přichytávání dočasně přepne (Blender, CAD); Alt ho vypíná jen mimo tažení,
   při tažení Alt znamená „kopie“. */
function prichytavaniZap() {
  const prepni = klavesy.ctrl || (klavesy.alt && !tah);
  return volby.prichytavani ? !prepni : prepni;
}
function modifikatory(e) {
  klavesy.shift = !!e.shiftKey; klavesy.alt = !!e.altKey; klavesy.ctrl = !!(e.ctrlKey || e.metaKey);
}
let schranka = null;
const volby = {
  stenaTyp: 'obvodova', stenaTl: 44, otvorTyp: 'dvere', otvorSirka: 80, otvorVyska: 197, otvorParapet: 0,
  rozvodTyp: 'sv', prvekKat: 'elektro', prvekTyp: 'zasuvka', nabytekSk: 'bydleni', nabytekTyp: 'postel2',
  kotaSmer: 'auto', rot: 0, textVel: 20, prichytavani: true, kolecko: 'zoom', veStenach: true, mistnostSvetle: false,
  prvekZ: null, prvekOkruh: '', katalogSkryt: false,
};
const KLIC_OVLADANI = 'webapp_pudorys_ovladani';
function ulozOvladani() {
  try { localStorage.setItem(KLIC_OVLADANI, JSON.stringify({ prichytavani: volby.prichytavani, kolecko: volby.kolecko, veStenach: volby.veStenach, katalogSkryt: volby.katalogSkryt })); } catch { /* */ }
}
function nactiOvladani() {
  try {
    const o = JSON.parse(localStorage.getItem(KLIC_OVLADANI) || '{}');
    if (typeof o.prichytavani === 'boolean') volby.prichytavani = o.prichytavani;
    if (o.kolecko === 'posun' || o.kolecko === 'zoom') volby.kolecko = o.kolecko;
    if (typeof o.veStenach === 'boolean') volby.veStenach = o.veStenach;
    volby.katalogSkryt = !!o.katalogSkryt;
  } catch { /* */ }
}
function prepniPrichytavani() {
  volby.prichytavani = !volby.prichytavani;
  ulozOvladani(); aktualizujStav(); lištaVoleb();
  toast('Přichytávání ' + (volby.prichytavani ? 'zapnuto' : 'vypnuto') + ' (S)');
}

const historie = { zas: [], ukaz: -1 };
function ulozStav() {
  const s = JSON.stringify(proj);
  if (historie.zas[historie.ukaz] === s) return;
  historie.zas = historie.zas.slice(0, historie.ukaz + 1);
  historie.zas.push(s);
  if (historie.zas.length > 200) historie.zas.shift();
  historie.ukaz = historie.zas.length - 1;
  autoUloz();
  tlacitkaHistorie();
}
function obnovZHistorie() {
  proj = JSON.parse(historie.zas[historie.ukaz]);
  vyber.clear(); vyberVrchol = null; kresleni = null; tah = null;
  obnovVse(); autoUloz(); tlacitkaHistorie();
}
function zpet() { if (historie.ukaz > 0) { historie.ukaz--; obnovZHistorie(); } }
function vpred() { if (historie.ukaz < historie.zas.length - 1) { historie.ukaz++; obnovZHistorie(); } }
function tlacitkaHistorie() {
  $('#btnZpet').disabled = historie.ukaz <= 0;
  $('#btnVpred').disabled = historie.ukaz >= historie.zas.length - 1;
}
let casUlozeni = null;
function autoUloz() {
  clearTimeout(casUlozeni);
  casUlozeni = setTimeout(() => {
    try { localStorage.setItem(KLIC, JSON.stringify(proj)); }
    catch (e) {
      try {
        // podklady (obrázky) jsou největší – bez nich se projekt vejde
        const bez = JSON.parse(JSON.stringify(proj));
        bez.patra.forEach(pp => { pp.podklad = null; });
        localStorage.setItem(KLIC, JSON.stringify(bez));
        toast('Podložený obrázek je na úložiště prohlížeče moc velký – uložte projekt do souboru.', true);
      } catch { /* úložiště nedostupné */ }
    }
    if (window.PUDPROJEKTY && historie.zas.length > 1) window.PUDPROJEKTY.uloz(proj);      // nedotčená šablona se neukládá
  }, 350);
}
function toast(msg, chyba) {
  if (typeof Dialog !== 'undefined') (chyba ? Dialog.chyba : Dialog.info)(msg);
}
function zmena() { delete proj.netknuty; ulozStav(); prekresli(); panel(); naplanujKontrolu(); }

/* ============================================================
   Pohled (zoom, posun) a vykreslení
   ============================================================ */
function nastavPohled() {
  $('#svet').setAttribute('transform', `matrix(${pohled.z} 0 0 ${pohled.z} ${pohled.tx} ${pohled.ty})`);
  const r = svg.getBoundingClientRect();
  const x0 = -pohled.tx / pohled.z, y0 = -pohled.ty / pohled.z, w = r.width / pohled.z, h = r.height / pohled.z;
  let k1 = proj.mrizka || 10;
  while (k1 * pohled.z < 7) k1 *= 5;
  let k2 = 100;
  while (k2 <= k1) k2 *= 5;
  while (k2 * pohled.z < 25) k2 *= 5;
  const px = 1 / pohled.z;
  for (const [id, k] of [['1', k1], ['2', k2]]) {
    const pat = $('#mrizka' + id), path = $('#mrizka' + id + 'p');
    pat.setAttribute('width', k); pat.setAttribute('height', k);
    path.setAttribute('d', `M${k} 0H0V${k}`);
    path.style.strokeWidth = px * (id === '2' ? 1 : 0.8);
    const rect = $('#mrizkaR' + id);
    const vid = proj.vrstvy.mrizka;
    rect.setAttribute('x', Math.floor(x0 / k2) * k2 - k2); rect.setAttribute('y', Math.floor(y0 / k2) * k2 - k2);
    rect.setAttribute('width', w + 3 * k2); rect.setAttribute('height', h + 3 * k2);
    rect.style.display = vid ? '' : 'none';
  }
}

function vykresliVyberoveUchopy(prims) {
  const px = 1 / pohled.z;
  const p = P(), G = posledni.G;
  const uzly = new Set();
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    if (k === 'stena') { const w = stenaDle(p, id); if (w) { uzly.add(w.a); uzly.add(w.b); const g = G.st[id]; if (g) prims.push({ t: 'p', pts: g.poly, z: true, s: 'vyber', w: 2.2, np: true }); } }
    if (k === 'uzel') uzly.add(id);
    if (k === 'otvor') {
      const x = p.otvory.find(o => o.id === id), g = x && G.st[x.stena];
      if (g) prims.push({ t: 'p', pts: [bodSteny(g, x.pos - x.sirka / 2, g.t / 2 + 3), bodSteny(g, x.pos + x.sirka / 2, g.t / 2 + 3), bodSteny(g, x.pos + x.sirka / 2, -g.t / 2 - 3), bodSteny(g, x.pos - x.sirka / 2, -g.t / 2 - 3)], z: true, s: 'vyber', w: 1.6, d: [4, 3], np: true });
    }
    if (k === 'rozvod') {
      const r = p.rozvody.find(x => x.id === id);
      if (r) r.body.forEach((b, i) => prims.push({ t: 'c', x: b.x, y: b.y, rpx: vyberVrchol && vyberVrchol.id === id && vyberVrchol.i === i ? 6 : 4.5, f: vyberVrchol && vyberVrchol.id === id && vyberVrchol.i === i ? 'vyber' : 'papir', s: 'vyber', w: 1.5, k: 'vrchol', id, i }));
    }
    if (k === 'nabytek' || k === 'prvek' || k === 'text') {
      const bb = obalObjektu(k, id);
      if (bb) prims.push({ t: 'p', pts: bb, z: true, s: 'vyber', w: 1.2, d: [4, 3], np: true });
    }
  }
  for (const id of uzly) {
    const u = p.uzly[id]; if (!u) continue;
    prims.push({ t: 'c', x: u.x, y: u.y, rpx: 5.5, f: vyber.has('uzel:' + id) ? 'vyber' : 'papir', s: 'vyber', w: 1.6, k: 'uzel', id });
  }
  void px;
}
function obalObjektu(k, id) {
  const p = P();
  if (k === 'nabytek') { const n = p.nabytek.find(x => x.id === id); if (!n) return null; const T = transformace(n.x, n.y, n.rot || 0); return obdel(-n.w / 2 - 3, -n.h / 2 - 3, n.w / 2 + 3, n.h / 2 + 3).map(T); }
  if (k === 'prvek') { const e = p.prvky.find(x => x.id === id); if (!e) return null; const T = transformace(e.x, e.y, e.rot || 0); const v = VE_SKUTECNOSTI.includes(e.typ), b = boxBodu([].concat(...tvaryPrvku(e).filter(t => t.pts).map(t => t.pts))), sc = v ? 1 : meritkoZnacky(e, 1 / pohled.z); return obdel(b[0] * sc - 4, b[1] * sc - 4, b[2] * sc + 4, b[3] * sc + 4).map(T); }
  if (k === 'text') { const t = p.texty.find(x => x.id === id); if (!t) return null; const v = t.vel || 20, w = sirkaTextu(t.text, v) / 2 + 4; const T = transformace(t.x, t.y, t.rot || 0); return obdel(-w, -v * 0.85, w, v * 0.3).map(T); }
  return null;
}
const rozdelKlic = s => { const i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; };

function prekresli() {
  const p = P();
  const o = { px: 1 / pohled.z, barva: barvaObrazovka, vyber, tisk: false };
  posledni = sestavVykres(p, proj.aktivni, o);
  const extra = [];
  vykresliVyberoveUchopy(extra);
  $('#vykres').innerHTML = doSvg(posledni.prims, o) + doSvg(extra, o);
  nastavPohled();
  prekresliNahled();
}

/* Při tažení a zoomu kolečkem stačí překreslit jednou za snímek – události
   myši chodí častěji, než stihne velký výkres vzniknout. */
let prekresleniNaplanovano = false;
function naplanujPrekresleni() {
  if (prekresleniNaplanovano) return;
  prekresleniNaplanovano = true;
  requestAnimationFrame(() => { prekresleniNaplanovano = false; prekresli(); });
}

/* ---------- náhled nástroje (lehké překreslení při pohybu myši) ---------- */
let nahledPrims = [];
function prekresliNahled() {
  const o = { px: 1 / pohled.z, barva: barvaObrazovka, tisk: false };
  $('#nahled').innerHTML = doSvg(nahledPrims, o);
}

let celyVykres = null;                // pohled po „celý výkres“; dokud se nezmění, drží se i po změně velikosti plochy
const jeCely = () => !!celyVykres && celyVykres.z === pohled.z && celyVykres.tx === pohled.tx && celyVykres.ty === pohled.ty;
function prizpusobPohled() {
  const p = P();
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  const pridej = q => { minx = Math.min(minx, q.x); maxx = Math.max(maxx, q.x); miny = Math.min(miny, q.y); maxy = Math.max(maxy, q.y); };
  for (const id in p.uzly) pridej(p.uzly[id]);
  for (const e of p.prvky) pridej(e);
  for (const n of p.nabytek) pridej(n);
  for (const r of p.rozvody) r.body.forEach(pridej);
  for (const t of p.texty) pridej(t);
  if (p.podklad && proj.vrstvy.podklad) { pridej(p.podklad); pridej({ x: p.podklad.x + p.podklad.w, y: p.podklad.y + p.podklad.h }); }
  if (!isFinite(minx)) { minx = 0; miny = 0; maxx = 1000; maxy = 800; }
  pohledNa(minx, miny, maxx, maxy, 200);
  celyVykres = { ...pohled, x0: minx - 60 };
}
function pohledNa(minx, miny, maxx, maxy, okraj) {
  const r = svg.getBoundingClientRect();
  const W = Math.max(100, r.width), H = Math.max(100, r.height);
  const z = Math.min(W / (maxx - minx + 2 * okraj), H / (maxy - miny + 2 * okraj));
  pohled.z = cl(z, 0.02, 20);
  pohled.tx = W / 2 - (minx + maxx) / 2 * pohled.z;
  pohled.ty = H / 2 - (miny + maxy) / 2 * pohled.z;
  prekresli();
}
function pohledNaVyber() {
  const p = P(), G = posledni.G;
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  const pr = q => { if (!q) return; minx = Math.min(minx, q.x); maxx = Math.max(maxx, q.x); miny = Math.min(miny, q.y); maxy = Math.max(maxy, q.y); };
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    if (k === 'stena' && G.st[id]) G.st[id].poly.forEach(pr);
    if (k === 'uzel') pr(p.uzly[id]);
    if (k === 'otvor') { const o = p.otvory.find(x => x.id === id), g = o && G.st[o.stena]; if (g) { pr(bodSteny(g, o.pos - o.sirka / 2, 0)); pr(bodSteny(g, o.pos + o.sirka / 2, 0)); } }
    if (k === 'prvek' || k === 'nabytek' || k === 'text') (obalObjektu(k, id) || []).forEach(pr);
    if (k === 'rozvod') { const r = p.rozvody.find(x => x.id === id); if (r) r.body.forEach(pr); }
    if (k === 'mistnost') { const m = G.mistnosti.find(x => x.zaznam && x.zaznam.id === id); if (m) m.rohy.forEach(pr); }
    if (k === 'kota') { const K = posledni.koty.find(x => x.key === id); if (K) { pr(K.P1); pr(K.P2); } }
  }
  if (!isFinite(minx)) return prizpusobPohled();
  pohledNa(minx, miny, maxx, maxy, Math.max(60, Math.max(maxx - minx, maxy - miny) * 0.25));
}
function zoomKolem(sx, sy, k) {
  const z = cl(pohled.z * k, 0.02, 20);
  const wx = (sx - pohled.tx) / pohled.z, wy = (sy - pohled.ty) / pohled.z;
  pohled.z = z;
  pohled.tx = sx - wx * z; pohled.ty = sy - wy * z;
  nastavPohled();            // posun a měřítko hned, tloušťky čar a písmo v dalším snímku
  naplanujPrekresleni();
}
function naSvet(ev) {
  const r = svg.getBoundingClientRect();
  return { x: (ev.clientX - r.left - pohled.tx) / pohled.z, y: (ev.clientY - r.top - pohled.ty) / pohled.z };
}
function naObrazovku(q) { return { x: q.x * pohled.z + pohled.tx, y: q.y * pohled.z + pohled.ty }; }

/* ============================================================
   Přichytávání
   ============================================================ */
/* Vlastní kóty slouží i jako pomocné čáry: chytají se jejich koncové body
   (měřené body i konce kótovací čáry), střed, vzájemné průsečíky, kótovací
   a vynášecí čáry. Kóta navázaná na právě tažený uzel/prvek se vynechá,
   jinak by se objekt chytal sám na sebe. */
function kandidatiKot(opt) {
  const out = { body: [], cary: [] };
  if (!posledni || !proj.vrstvy.kotyVlastni) return out;
  const vyjmuta = k => k && ((k.n && opt.vyjmi && opt.vyjmi.has(k.n)) || (k.e && opt.vyjmiPrvek === k.e));
  const kotovaci = [];
  for (const K of posledni.koty) {
    if (!K.vlastni || vyjmuta(K.vlastni.a) || vyjmuta(K.vlastni.b)) continue;
    const D1 = V.add(K.P1, V.mul(K.nn, K.off));
    const D2 = V.add(K.P2, V.mul(K.nn, K.off - V.dot(V.sub(K.P2, K.P1), K.nn)));
    out.body.push({ p: K.P1, typ: 'kotaBod' }, { p: K.P2, typ: 'kotaBod' }, { p: D1, typ: 'kotaBod' }, { p: D2, typ: 'kotaBod' }, { p: V.lerp(D1, D2, 0.5), typ: 'kotaStred' });
    out.cary.push([D1, D2]);
    if (V.dist(K.P1, D1) > 0.5) out.cary.push([K.P1, D1]);
    if (V.dist(K.P2, D2) > 0.5) out.cary.push([K.P2, D2]);
    kotovaci.push([D1, D2]);
  }
  for (let i = 0; i < kotovaci.length; i++) for (let j = i + 1; j < kotovaci.length; j++) {
    const x = prusecikUsecek(kotovaci[i][0], kotovaci[i][1], kotovaci[j][0], kotovaci[j][1]);
    if (x) out.body.push({ p: x.p, typ: 'kotaPrusecik' });
  }
  return out;
}
/* Přichycení jen ke kótám (pro prvky a vybavení, které se jinak chytají ke stěnám). */
function prichytKeKote(Pm, opt) {
  if (!prichytavaniZap()) return null;
  const tol = 10 / pohled.z, kk = kandidatiKot(opt || {});
  let nej = null, nd = tol;
  for (const c of kk.body) { const d = V.dist(c.p, Pm); if (d < nd) { nd = d; nej = { p: { x: c.p.x, y: c.p.y }, typ: c.typ }; } }
  if (nej) return nej;
  for (const [a, b] of kk.cary) { const pr = projekce(Pm, a, b); if (pr.d < nd) { nd = pr.d; nej = { p: pr.p, typ: 'kota' }; } }
  return nej;
}
function prichyt(Pm, opt) {
  opt = opt || {};
  const p = P(), G = posledni.G;
  const tol = 10 / pohled.z;
  const res = { p: { x: Pm.x, y: Pm.y }, typ: 'volny', vodit: [] };
  if (!prichytavaniZap()) return res;
  let nej = null, nd = tol;
  if (opt.uzly !== false) for (const id in p.uzly) {
    if (opt.vyjmi && opt.vyjmi.has(id)) continue;
    const d = V.dist(p.uzly[id], Pm);
    if (d < nd) { nd = d; nej = { p: { x: p.uzly[id].x, y: p.uzly[id].y }, typ: 'uzel', id, kotva: { n: id } }; }
  }
  if (opt.rohy) {
    for (const id in G.st) {
      const g = G.st[id];
      for (const c of ['aL', 'aR', 'bL', 'bR']) { const d = V.dist(g[c], Pm); if (d < nd) { nd = d; nej = { p: { x: g[c].x, y: g[c].y }, typ: 'roh', kotva: { w: id, c } }; } }
    }
    for (const x of p.otvory) {
      const g = G.st[x.stena]; if (!g) continue;
      for (const e of [0, 1]) for (const s of ['L', 'R']) {
        const q = bodSteny(g, x.pos + (e ? 1 : -1) * x.sirka / 2, (s === 'R' ? -1 : 1) * g.t / 2);
        const d = V.dist(q, Pm);
        if (d < nd) { nd = d; nej = { p: q, typ: 'otvor', kotva: { o: x.id, e, s } }; }
      }
    }
  }
  if (opt.stredy || opt.rohy) for (const id in G.st) {
    const g = G.st[id], m = bodSteny(g, g.len / 2, 0);
    const d = V.dist(m, Pm);
    if (d < nd) { nd = d; nej = { p: m, typ: 'stred', kotva: { x: m.x, y: m.y } }; }
  }
  if (opt.prvky) {
    // rozvody se chytají na prvky přednostně a z větší dálky
    const dosah = opt.dosahPrvku ? Math.max(tol, opt.dosahPrvku) : tol;
    let nejP = null, ndP = dosah;
    for (const e of p.prvky) {
      const d = V.dist(e, Pm);
      if (d < ndP) { ndP = d; nejP = { p: { x: e.x, y: e.y }, typ: 'prvek', id: e.id, kotva: { e: e.id } }; }
    }
    if (nejP && opt.dosahPrvku) return Object.assign(res, nejP);
    if (nejP && ndP < nd) { nd = ndP; nej = nejP; }
  }
  if (opt.rozvody) for (const r of p.rozvody) {
    r.body.forEach((b, i) => {
      if (opt.vyjmiBod && opt.vyjmiBod.id === r.id && opt.vyjmiBod.i === i) return;
      const d = V.dist(b, Pm);
      if (d < nd) { nd = d; nej = { p: { x: b.x, y: b.y }, typ: 'bod' }; }
    });
  }
  const kk = kandidatiKot(opt);
  for (const c of kk.body) {
    const d = V.dist(c.p, Pm);
    if (d < nd) { nd = d; nej = { p: { x: c.p.x, y: c.p.y }, typ: c.typ, kotva: { x: c.p.x, y: c.p.y } }; }
  }
  if (nej) return Object.assign(res, nej);

  let q = { x: Pm.x, y: Pm.y }, smer = null;
  if (opt.od) {
    const v = V.sub(Pm, opt.od);
    if (V.len(v) > 1e-6) {
      const a = Math.atan2(v.y, v.x);
      // rozvody: pravé úhly vždy, Shift je uvolní; stěny: přichycení k 45°, Shift = po 15°
      let krok = Math.PI / 4, rezim;
      if (opt.ortho) rezim = klavesy.shift ? 'ne' : 'vzdy';
      else if (klavesy.shift) { krok = Math.PI / 12; rezim = 'vzdy'; }
      else rezim = 'tol';
      if (opt.osy) { krok = Math.PI / 2; rezim = 'vzdy'; }   // jen vodorovně/svisle
      const as = Math.round(a / krok) * krok;
      if (rezim === 'vzdy' || (rezim === 'tol' && Math.abs(as - a) < 6 * Math.PI / 180)) {
        smer = { x: Math.cos(as), y: Math.sin(as) };
        if (Math.abs(smer.x) < 1e-9) smer.x = 0;
        if (Math.abs(smer.y) < 1e-9) smer.y = 0;
        let L = V.dot(v, smer);
        if (opt.mrizka !== false) L = zaokr(L, proj.mrizka >= 5 ? 1 : proj.mrizka);
        q = V.add(opt.od, V.mul(smer, L));
        res.typ = 'uhel'; res.smer = smer;
      }
    }
  }
  // kótovací a vynášecí čáry vlastních kót (se směrem kreslení → průsečík)
  {
    let nejK = null, ndk = tol;
    for (const [a, b] of kk.cary) {
      const pr = projekce(q, a, b);
      if (pr.d < ndk) { ndk = pr.d; nejK = { a, b, p: pr.p }; }
    }
    if (nejK) {
      let bodK = nejK.p;
      if (smer) {
        const x = prusecikPrimek(opt.od, smer, nejK.a, V.norm(V.sub(nejK.b, nejK.a)));
        if (x && V.dist(x, q) < tol * 2) bodK = x;
      }
      return Object.assign(res, { p: bodK, typ: 'kota', kotva: { x: bodK.x, y: bodK.y } });
    }
  }
  if (opt.steny) {
    let nejW = null, ndw = Infinity;
    for (const id in G.st) {
      const g = G.st[id];
      const pr = projekce(q, g.A, g.B);
      const lim = Math.max(tol, g.t / 2);
      if (pr.d < lim && pr.d < ndw && pr.t > 0 && pr.t < 1) { ndw = pr.d; nejW = { g, pr }; }
    }
    if (nejW) {
      const g = nejW.g;
      let bodW = nejW.pr.p;
      if (smer) {
        const x = prusecikPrimek(opt.od, smer, g.A, g.d);
        if (x && V.dist(x, q) < Math.max(tol, g.t)) { const pr = projekce(x, g.A, g.B); if (pr.t > 0 && pr.t < 1) bodW = x; }
      }
      return Object.assign(res, { p: bodW, typ: 'stena', id: g.w.id });
    }
  }
  // vodítka zarovnání s existujícími uzly
  let zarovX = null, zarovY = null;
  const zarovnani = [];
  for (const id in p.uzly) if (!(opt.vyjmi && opt.vyjmi.has(id))) zarovnani.push(p.uzly[id]);
  for (const c of kk.body) zarovnani.push(c.p);
  for (const u of zarovnani) {
    if (Math.abs(u.x - q.x) < tol * 0.7 && (!zarovX || Math.abs(u.x - q.x) < Math.abs(zarovX.x - q.x))) zarovX = u;
    if (Math.abs(u.y - q.y) < tol * 0.7 && (!zarovY || Math.abs(u.y - q.y) < Math.abs(zarovY.y - q.y))) zarovY = u;
  }
  if (smer) {
    if (zarovX && Math.abs(smer.x) > 0.1) { const t = (zarovX.x - opt.od.x) / smer.x; q = V.add(opt.od, V.mul(smer, t)); res.vodit.push([zarovX, q]); }
    else if (zarovY && Math.abs(smer.y) > 0.1) { const t = (zarovY.y - opt.od.y) / smer.y; q = V.add(opt.od, V.mul(smer, t)); res.vodit.push([zarovY, q]); }
  } else {
    let zar = false;
    if (zarovX) { q.x = zarovX.x; res.vodit.push([zarovX, q]); zar = true; }
    if (zarovY) { q.y = zarovY.y; res.vodit.push([zarovY, q]); zar = true; }
    if (opt.mrizka !== false) {
      const k = proj.mrizka;
      if (!zarovX) q.x = zaokr(q.x, k);
      if (!zarovY) q.y = zaokr(q.y, k);
      if (!zar) res.typ = 'mrizka';
    }
  }
  res.p = q;
  return res;
}

const POPIS_PRICHYCENI = { uzel: 'roh', roh: 'líc', otvor: 'hrana otvoru', prvek: 'prvek', bod: 'bod trasy', stena: 'na stěně', stred: 'střed stěny', kotaBod: 'konec kóty', kotaStred: 'střed kóty', kotaPrusecik: 'průsečík kót', kota: 'na kótě' };
function znackaPrichyceni(prims, sn) {
  const bar = 'nahled';
  if (!sn) return;
  if (POPIS_PRICHYCENI[sn.typ]) prims.push({ t: 't', x: sn.p.x + 11 / pohled.z, y: sn.p.y - 10 / pohled.z, txt: POPIS_PRICHYCENI[sn.typ], s: 10, a: 'start', f: 'vodit', halo: true, np: true });
  if (sn.typ === 'stred' || sn.typ === 'kotaStred') {
    const r = 7 / pohled.z, q = sn.p;
    prims.push({ t: 'p', pts: [bod(q.x, q.y - r), bod(q.x + r, q.y + r * 0.8), bod(q.x - r, q.y + r * 0.8)], z: true, s: 'vodit', w: 1.6, np: true });
    for (const [a, b] of sn.vodit || []) prims.push({ t: 'p', pts: [a, b], s: 'vodit', w: 0.8, d: [4, 4], np: true });
    return;
  }
  for (const [a, b] of sn.vodit || []) prims.push({ t: 'p', pts: [a, b], s: 'vodit', w: 0.8, d: [4, 4], np: true });
  const q = sn.p;
  if (sn.typ === 'uzel' || sn.typ === 'roh' || sn.typ === 'otvor' || sn.typ === 'prvek' || sn.typ === 'bod' || sn.typ === 'kotaBod' || sn.typ === 'kotaPrusecik') {
    const r = 7 / pohled.z;
    prims.push({ t: 'p', pts: obdel(q.x - r, q.y - r, q.x + r, q.y + r), z: true, s: 'vodit', w: 1.6, np: true });
  } else if (sn.typ === 'stena' || sn.typ === 'kota') {
    const r = 7 / pohled.z;
    prims.push({ t: 'p', pts: [bod(q.x - r, q.y - r), bod(q.x + r, q.y + r)], s: 'vodit', w: 1.6, np: true });
    prims.push({ t: 'p', pts: [bod(q.x - r, q.y + r), bod(q.x + r, q.y - r)], s: 'vodit', w: 1.6, np: true });
  } else {
    prims.push({ t: 'c', x: q.x, y: q.y, rpx: 3, f: bar, np: true });
  }
}

/* ============================================================
   Nástroje
   ============================================================ */
const NAPOVEDY = {
  vyber: 'Klik = výběr · <kbd>Shift</kbd>/<kbd>Ctrl</kbd>+klik přidá/ubere · obdélník zleva = celé objekty, zprava = i protnuté · tažení: <kbd>Shift</kbd> osa, <kbd>Ctrl</kbd> bez přichytávání, <kbd>Alt</kbd> kopie · dvojklik / <kbd>Enter</kbd> = zadat rozměr',
  stena: 'Klikáním kreslete stěny · napište délku + <kbd>Enter</kbd> · <kbd>Shift</kbd> úhel po 15° · <kbd>Ctrl</kbd> bez přichytávání · <kbd>Backspace</kbd> vrátit úsek · dvojklik / <kbd>Enter</kbd> / pravé tl. ukončí',
  mistnost: 'Táhněte obdélník místnosti – nebo klikněte na roh a napište rozměr (<kbd>400x300</kbd> + <kbd>Enter</kbd>) · <kbd>Shift</kbd> čtverec · <kbd>Ctrl</kbd> bez přichytávání',
  otvor: 'Najeďte na stěnu a klikněte · strana kurzoru určí, kam se dveře otevírají · <kbd>Ctrl</kbd> bez přichycení ke středu a celým cm',
  kota: '1. a 2. klik = měřené body (rohy, líce, otvory, středy stěn, prvky) · 3. klik = poloha kóty · na vlastní kóty se pak chytají stěny, rozvody i prvky jako na pomocné čáry · <kbd>Ctrl</kbd> bez přichytávání · <kbd>Backspace</kbd> krok zpět',
  rozvod: 'Klikněte na prvek (zásuvku, vypínač, světlo, rozvaděč…) a na další – trasa se sama vede ve stěnách (<kbd>A</kbd> přepne na volné kreslení s pravými úhly) · <kbd>Ctrl</kbd> bez přichytávání · <kbd>Backspace</kbd> vrátit bod · dvojklik / <kbd>Enter</kbd> ukončí',
  prvek: 'Klik = vložit · u stěny se prvek sám natočí a přilepí · <kbd>Q</kbd> otočit · <kbd>Ctrl</kbd> volně (bez stěny a mřížky)',
  nabytek: 'Klik = vložit · u stěny se přilepí zády ke zdi · <kbd>Q</kbd> otočit o 90° · <kbd>Ctrl</kbd> volně',
  text: 'Klikněte, kam se má popisek vložit',
  mereni: 'Klikejte body – ukáže délky úseků a celkem · klik na první bod uzavře obrazec a spočítá plochu · dvojklik / <kbd>Enter</kbd> ukončí · <kbd>Backspace</kbd> vrátit bod · <kbd>Esc</kbd> smazat měření · nic se nezakreslí',
  kalibrace: 'Klikněte na dva body podloženého obrázku, jejichž skutečnou vzdálenost znáte',
};
function nastavNapovedu(html) { $('#napTxt').innerHTML = html || NAPOVEDY[nastroj] || ''; }
function aktualizujStav() {
  const el = $('#stavLista');
  const prich = prichytavaniZap();
  el.innerHTML =
    `<button class="stav${volby.prichytavani ? ' zap' : ''}" data-stav="prich" title="Přichytávání – S, dočasně Ctrl">🧲 přichytávání${volby.prichytavani !== prich ? (prich ? ' (Ctrl: zap)' : ' (Ctrl: vyp)') : ''}</button>` +
    `<button class="stav${proj.vrstvy.mrizka ? ' zap' : ''}" data-stav="mriz" title="Zobrazit mřížku">▦ mřížka ${proj.mrizka} cm</button>` +
    ['Shift', 'Ctrl', 'Alt'].map(k => `<span class="klav${klavesy[k.toLowerCase()] ? ' drzi' : ''}">${k}</span>`).join('');
}
$('#stavLista').addEventListener('click', e => {
  const b = e.target.closest('[data-stav]'); if (!b) return;
  if (b.dataset.stav === 'prich') prepniPrichytavani();
  if (b.dataset.stav === 'mriz') { proj.vrstvy.mrizka = !proj.vrstvy.mrizka; zmena(); aktualizujStav(); }
});
function nastavNastroj(n) {
  if (kresleni && kresleni.typ === 'rozvod') dokonciRozvod();
  kresleni = null; nahledPrims = [];
  nastroj = n;
  svg.style.cursor = '';
  $$('[data-nastroj]').forEach(b => b.classList.toggle('aktivni', b.dataset.nastroj === n));
  plocha.classList.toggle('kurzor-kriz', n !== 'vyber');
  skryjVstup();
  nastavNapovedu();
  aktualizujStav();
  lištaVoleb();
  prekresliNahled();
}

/* ---------- kontextová lišta ---------- */
function lištaVoleb() {
  const el = $('#volby');
  let h = '';
  const tlKat = volby.katalogSkryt ? '<button class="cip" id="vKatalog">☰ Katalog</button>' : '';
  const cip = (akt, data, txt, extra) => `<button class="cip${akt ? ' aktivni' : ''}" ${data}>${extra || ''}${txt}</button>`;
  if (nastroj === 'stena' || nastroj === 'mistnost') {
    h += '<span class="volby-nadpis">Stěna</span>';
    for (const k in TYPY_STEN) h += cip(volby.stenaTyp === k, `data-stena="${k}"`, TYPY_STEN[k].nazev);
    h += `<label>tloušťka <input type="number" id="vTl" min="1" step="0.5" value="${volby.stenaTl}" list="dlTl"> cm</label>`;
    h += `<datalist id="dlTl">${PRESETY_TL.map(v => `<option value="${v}">`).join('')}</datalist>`;
    if (nastroj === 'stena') h += `<button class="cip" id="vHotovo">✔ Hotovo</button>`;
    if (nastroj === 'mistnost') {
      h += '<span class="volby-nadpis">Rozměr</span>';
      h += `<button class="cip${!volby.mistnostSvetle ? ' aktivni' : ''}" data-mrozm="osy" title="Obdélník = osy stěn (navazuje na sousední místnosti)">v osách stěn</button>`;
      h += `<button class="cip${volby.mistnostSvetle ? ' aktivni' : ''}" data-mrozm="svetle" title="Obdélník = vnitřní líc, stěny se přidají vně">světlý (vnitřní)</button>`;
    }
  } else if (nastroj === 'otvor') {
    h += tlKat + `<b>${TYPY_OTVORU[volby.otvorTyp].nazev}</b>`;
    h += `<label>šířka <input type="number" id="vOs" min="20" step="5" value="${volby.otvorSirka}" list="dlOs"> cm</label>`;
    h += `<datalist id="dlOs">${SIRKY_DVERI.map(v => `<option value="${v}">`).join('')}</datalist>`;
    h += `<label>výška <input type="number" id="vOv" min="20" step="5" value="${volby.otvorVyska}"> cm</label>`;
    h += `<label>parapet <input type="number" id="vOp" min="0" step="5" value="${volby.otvorParapet}"> cm</label>`;
  } else if (nastroj === 'kota') {
    for (const [k, t] of [['auto', 'Automaticky'], ['z', 'Zarovnaná'], ['h', 'Vodorovná'], ['v', 'Svislá']]) h += cip(volby.kotaSmer === k, `data-kotasmer="${k}"`, t);
  } else if (nastroj === 'rozvod') {
    const d = TYPY_ROZVODU[volby.rozvodTyp];
    h += tlKat + `<span class="vz" style="display:inline-block;width:26px;border-top:3px ${d.dash ? 'dashed' : 'solid'} ${d.barva}"></span><b>${d.nazev}</b>`;
    h += `<button class="cip${volby.veStenach ? ' aktivni' : ''}" id="vStenami" title="Trasa se sama vede osami stěn mezi kliknutými body (A)">🧱 vést ve stěnách</button>`;
    h += `<button class="cip" id="vHotovo">✔ Hotovo</button>`;
  } else if (nastroj === 'prvek') {
    const d = PRVKY[volby.prvekTyp];
    h += tlKat + `<b>${d.nazev}</b><label>výška od podlahy <input type="number" id="vPz" min="0" step="5" value="${fmtCislo(vyskaNoveho(), 0)}"> cm</label>`;
    if (d.kat === 'elektro' && volby.prvekTyp !== 'rozvadec') h += `<label>okruh <input type="text" id="vPo" style="width:64px;background:var(--bg-input);border:1px solid var(--border);border-radius:5px;padding:3px 5px" value="${esc(volby.prvekOkruh)}" placeholder="Z1"></label>`;
    h += `<button class="cip" id="vOtoc">⟳ otočit (Q)</button>`;
  } else if (nastroj === 'nabytek') {
    h += tlKat + `<b>${NABYTEK[volby.nabytekTyp].nazev}</b><span class="info">${NABYTEK[volby.nabytekTyp].w} × ${NABYTEK[volby.nabytekTyp].h} cm</span>`;
    h += `<button class="cip" id="vOtoc">⟳ otočit (Q)</button>`;
  } else if (nastroj === 'text') {
    h += `<label>velikost <input type="number" id="vTv" min="5" step="1" value="${volby.textVel}"> cm (ve výkresu)</label>`;
  } else {
    h += `<label>mřížka <select id="vMr">${[1, 5, 10, 25, 50, 100].map(v => `<option value="${v}"${proj.mrizka === v ? ' selected' : ''}>${v} cm</option>`).join('')}</select></label>`;
    h += `<label title="S, dočasně Ctrl"><input type="checkbox" id="vPrich"${volby.prichytavani ? ' checked' : ''}> přichytávání</label>`;
    h += `<label>kolečko <select id="vKol"><option value="zoom"${volby.kolecko === 'zoom' ? ' selected' : ''}>přibližuje</option><option value="posun"${volby.kolecko === 'posun' ? ' selected' : ''}>posouvá (touchpad)</option></select></label>`;
    h += `<label>jednotky kót <select id="vJed">${['cm', 'mm', 'm'].map(v => `<option${proj.jednotky === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`;
  }
  el.innerHTML = h;
  el.querySelectorAll('[data-stena]').forEach(b => b.onclick = () => { volby.stenaTyp = b.dataset.stena; volby.stenaTl = TYPY_STEN[volby.stenaTyp].tl; lištaVoleb(); });
  el.querySelectorAll('[data-mrozm]').forEach(b => b.onclick = () => { volby.mistnostSvetle = b.dataset.mrozm === 'svetle'; lištaVoleb(); });
  el.querySelectorAll('[data-kotasmer]').forEach(b => b.onclick = () => { volby.kotaSmer = b.dataset.kotasmer; lištaVoleb(); });
  const cislo = (id, klic) => { const i = el.querySelector(id); if (i) i.onchange = () => { const v = parseCislo(i.value); if (v > 0 || (klic === 'otvorParapet' && v >= 0)) volby[klic] = v; }; };
  cislo('#vTl', 'stenaTl'); cislo('#vOs', 'otvorSirka'); cislo('#vOv', 'otvorVyska'); cislo('#vOp', 'otvorParapet'); cislo('#vTv', 'textVel');
  const pz = el.querySelector('#vPz'); if (pz) pz.onchange = () => { const v = parseCislo(pz.value); if (v >= 0) volby.prvekZ = v; };
  const po = el.querySelector('#vPo'); if (po) po.onchange = () => { volby.prvekOkruh = po.value.trim(); };
  const vk = el.querySelector('#vKatalog'); if (vk) vk.onclick = () => { volby.katalogSkryt = false; ulozOvladani(); lištaVoleb(); };
  katalog();
  const hot = el.querySelector('#vHotovo'); if (hot) hot.onclick = ukonciKresleni;
  const vst = el.querySelector('#vStenami'); if (vst) vst.onclick = prepniVeStenach;
  const ot = el.querySelector('#vOtoc'); if (ot) ot.onclick = () => { volby.rot = (volby.rot + 90) % 360; };
  const mr = el.querySelector('#vMr'); if (mr) mr.onchange = () => { proj.mrizka = +mr.value; zmena(); };
  const pr = el.querySelector('#vPrich'); if (pr) pr.onchange = () => { volby.prichytavani = pr.checked; ulozOvladani(); aktualizujStav(); };
  const kol = el.querySelector('#vKol'); if (kol) kol.onchange = () => { volby.kolecko = kol.value; ulozOvladani(); };
  const jd = el.querySelector('#vJed'); if (jd) jd.onchange = () => { proj.jednotky = jd.value; zmena(); };
}

/* Backspace během kreslení: vrátí poslední úsek stěny / bod trasy / krok kóty. */
function krokZpetKresleni() {
  if (!kresleni) return false;
  const k = kresleni;
  if (k.typ === 'mereni') { if (k.hotovo) k.hotovo = k.uzavreno = false; else if (k.body.length > 1) k.body.pop(); else kresleni = null; }
  else if (k.typ === 'rozvod') { if (k.body.length > 1) { k.body.pop(); if (k.kotvy) k.kotvy.pop(); } else kresleni = null; }
  else if (k.typ === 'kota') { if (k.b) k.b = null; else kresleni = null; }
  else if (k.typ === 'stena') {
    if (k.zpet && k.zpet.length) {
      const od = k.zpet.pop();
      if (historie.ukaz > 0) { historie.ukaz--; proj = JSON.parse(historie.zas[historie.ukaz]); autoUloz(); tlacitkaHistorie(); }
      k.od = od; k.pocet = Math.max(0, k.pocet - 1);
      kresleni = k; vyber.clear();
      prekresli(); panel();
    } else kresleni = null;
  } else return false;
  pohybNahledu();
  return true;
}
function ukonciKresleni() {
  nastavNapovedu();
  if (kresleni && kresleni.typ === 'rozvod') dokonciRozvod();
  kresleni = null; nahledPrims = []; skryjVstup(); prekresliNahled();
}

/* ---------- stěny ---------- */
function klikStena(sn) {
  const p = P();
  if (!kresleni) { kresleni = { typ: 'stena', od: sn.p, prvni: sn.p, pocet: 0 }; return; }
  if (V.dist(kresleni.od, sn.p) < 1) { ukonciKresleni(); return; }  // dvojklik na místě
  const w = pridejStenu(p, kresleni.od, sn.p, { typ: volby.stenaTyp, tl: volby.stenaTl });
  if (w) { ulozStav(); kresleni.pocet++; (kresleni.zpet = kresleni.zpet || []).push(kresleni.od); }
  const uzavreno = V.dist(sn.p, kresleni.prvni) < 0.6 && kresleni.pocet > 1;
  kresleni.od = sn.p;
  prekresli(); panel();
  if (uzavreno || (sn.typ === 'uzel' && kresleni.pocet > 0 && stupen(p, sn.id) > 2)) ukonciKresleni();
}
function nahledSteny(sn) {
  const pr = [];
  if (kresleni && kresleni.typ === 'stena') {
    const a = kresleni.od, b = sn.p, t = volby.stenaTl;
    if (V.dist(a, b) > 0.5) {
      const d = V.norm(V.sub(b, a)), n = V.perp(d);
      pr.push({ t: 'p', pts: [V.add(a, V.mul(n, t / 2)), V.add(b, V.mul(n, t / 2)), V.sub(b, V.mul(n, t / 2)), V.sub(a, V.mul(n, t / 2))], z: true, f: TYPY_STEN[volby.stenaTyp].barva, s: 'nahled', w: 1.5, op: 0.8, np: true });
      kresliKotu(pr, { P1: a, P2: b, u: d, nn: n, off: t / 2 + 25 / pohled.z, hodnota: V.dist(a, b), key: 'nahled' }, { px: 1 / pohled.z });
      const uhel = Math.round(((Math.atan2(-d.y, d.x) * 180 / Math.PI) + 360) % 360 * 10) / 10;
      bublina(sn.p, fmtRozmer(V.dist(a, b)) + ' ' + jednotkaTxt() + ' · ' + fmtCislo(uhel, 1) + '°');
    }
  }
  znackaPrichyceni(pr, sn);
  return pr;
}

/* ---------- místnost obdélníkem ---------- */
/* Obdélník místnosti z protějších rohů. Ve „světlých“ rozměrech je obdélník
   vnitřní líc a osy stěn leží o půl tloušťky vně. */
function obdelnikMistnosti(a, b0) {
  const b = ctverec(a, b0);
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const h = volby.stenaTl / 2;
  if (volby.mistnostSvetle) return { osy: [bod(x0 - h, y0 - h), bod(x1 + h, y1 + h)], svetle: [bod(x0, y0), bod(x1, y1)] };
  return { osy: [bod(x0, y0), bod(x1, y1)], svetle: [bod(x0 + h, y0 + h), bod(x1 - h, y1 - h)] };
}
function dokonciMistnostZ(a, b) {
  const o = obdelnikMistnosti(a, b);
  dokonciMistnost(o.osy[0], o.osy[1]);
  nastavNapovedu();
}
function zadejRozmerMistnosti(prvni) {
  const k = kresleni;
  ukazVstup(naObrazovku(kurzor), prvni, null);
  vstupAkceText = txt => {
    const cast = String(txt).split(/\s*[x×*;]\s*/i).map(parseCislo);
    if (cast.length !== 2 || !(cast[0] > 0) || !(cast[1] > 0)) { toast('Zadejte šířku a hloubku, např. 400x300', true); return; }
    // směr podle toho, kde je kurzor vůči prvnímu rohu
    const sx = kurzor.x >= k.a.x ? 1 : -1, sy = kurzor.y >= k.a.y ? 1 : -1;
    const b = { x: k.a.x + sx * naCm(cast[0]), y: k.a.y + sy * naCm(cast[1]) };
    const a = k.a;
    kresleni = null; nahledPrims = [];
    dokonciMistnostZ(a, b); prekresliNahled();
  };
}
function ctverec(a, b) {
  if (!klavesy.shift) return b;
  const s = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return { x: a.x + (b.x >= a.x ? s : -s), y: a.y + (b.y >= a.y ? s : -s) };
}
function dokonciMistnost(a, b) {
  const p = P();
  if (Math.abs(a.x - b.x) < 20 || Math.abs(a.y - b.y) < 20) return;
  const rohy = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
  for (let i = 0; i < 4; i++) pridejStenu(p, rohy[i], rohy[(i + 1) % 4], { typ: volby.stenaTyp, tl: volby.stenaTl });
  p.mistnosti.push({ id: noveId('m'), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nazev: 'Místnost ' + (p.mistnosti.length + 1), podlaha: '' });
  zmena();
}

/* ---------- otvory ---------- */
function stenaPodKurzorem(Pm, vyjmout) {
  const G = posledni.G;
  const tol = 8 / pohled.z;
  let nej = null, nd = Infinity;
  for (const id in G.st) {
    if (vyjmout && vyjmout === id) continue;
    const g = G.st[id];
    const pr = projekce(Pm, g.A, g.B);
    if (pr.t < 0 || pr.t > 1) continue;
    if (pr.d < g.t / 2 + tol && pr.d < nd) { nd = pr.d; nej = { g, s: pr.t * g.len, strana: V.dot(V.sub(Pm, g.A), g.n) >= 0 ? 1 : -1 }; }
  }
  return nej;
}
function poziceOtvoru(g, s, sirka) {
  const tol = 10 / pohled.z;
  let pos = s;
  if (prichytavaniZap()) { pos = Math.round(s); if (Math.abs(pos - g.len / 2) < tol) pos = g.len / 2; }
  return cl(pos, sirka / 2, g.len - sirka / 2);
}
function nahledOtvoru(Pm) {
  const pr = [];
  const h = stenaPodKurzorem(Pm);
  if (!h) return pr;
  const g = h.g, w = volby.otvorSirka;
  if (g.len < w + 2) { bublina(Pm, 'stěna je na tento otvor krátká'); return pr; }
  const pos = poziceOtvoru(g, h.s, w);
  const t = g.t;
  pr.push({ t: 'p', pts: [bodSteny(g, pos - w / 2, t / 2), bodSteny(g, pos + w / 2, t / 2), bodSteny(g, pos + w / 2, -t / 2), bodSteny(g, pos - w / 2, -t / 2)], z: true, f: 'nahled', op: 0.35, s: 'nahled', w: 1.5, np: true });
  if (volby.otvorTyp.startsWith('dvere') || volby.otvorTyp === 'balkon') {
    const H = bodSteny(g, pos - w / 2, h.strana * t / 2);
    pr.push({ t: 'p', pts: [H, V.add(H, V.mul(g.n, h.strana * w))], s: 'nahled', w: 1.5, np: true });
  }
  // kóty od líců k otvoru – hned vidět, kam otvor padne
  const S = h.strana, F1 = S > 0 ? g.aL : g.aR, F2 = S > 0 ? g.bL : g.bR;
  const o = { px: 1 / pohled.z };
  const off = 18 / pohled.z;
  const e1 = bodSteny(g, pos - w / 2, S * t / 2), e2 = bodSteny(g, pos + w / 2, S * t / 2);
  const nn = V.mul(g.n, S);
  kresliKotu(pr, { P1: F1, P2: e1, u: g.d, nn, off, hodnota: V.dot(V.sub(e1, F1), g.d), key: 'n1' }, o);
  kresliKotu(pr, { P1: e2, P2: F2, u: g.d, nn, off, hodnota: V.dot(V.sub(F2, e2), g.d), key: 'n2' }, o);
  return pr.map(q => Object.assign(q, { np: true, k: null }));
}
function klikOtvor(Pm) {
  const p = P();
  const h = stenaPodKurzorem(Pm);
  if (!h) { toast('Otvor se vkládá do stěny – najeďte kurzorem na stěnu.'); return; }
  const w = volby.otvorSirka;
  if (h.g.len < w + 2) { toast('Stěna je pro otvor šířky ' + w + ' cm krátká.', true); return; }
  const o = {
    id: noveId('o'), stena: h.g.w.id, typ: volby.otvorTyp, pos: poziceOtvoru(h.g, h.s, w),
    sirka: w, vyska: volby.otvorVyska, parapet: volby.otvorParapet, strana: h.strana, zrcadlo: false,
  };
  p.otvory.push(o);
  vyber = new Set(['otvor:' + o.id]);
  zmena();
}

/* ---------- vlastní kóty ---------- */
function nahledKoty(sn) {
  const pr = [];
  znackaPrichyceni(pr, sn);
  if (!kresleni || kresleni.typ !== 'kota') return pr;
  const A = kresleni.a.p;
  if (!kresleni.b) {
    pr.push({ t: 'p', pts: [A, sn.p], s: 'nahled', w: 1, d: [4, 3], np: true });
    bublina(sn.p, fmtRozmer(V.dist(A, sn.p)) + ' ' + jednotkaTxt());
    return pr;
  }
  const K = kotaZBodu(A, kresleni.b.p, kurzor);
  kresliKotu(pr, Object.assign(K, { key: 'nahled' }), { px: 1 / pohled.z });
  return pr.map(q => Object.assign(q, { np: true, k: null }));
}
function kotaZBodu(A, B, M) {
  let smer = volby.kotaSmer;
  if (smer === 'auto') {
    const dx = Math.abs(B.x - A.x), dy = Math.abs(B.y - A.y);
    if (dx < 0.5 || dy < 0.5) smer = 'z';
    else {
      const mimoX = M.x < Math.min(A.x, B.x) || M.x > Math.max(A.x, B.x);
      const mimoY = M.y < Math.min(A.y, B.y) || M.y > Math.max(A.y, B.y);
      smer = mimoX && !mimoY ? 'v' : 'h';
    }
  }
  const u = smer === 'h' ? { x: A.x <= B.x ? 1 : -1, y: 0 } : smer === 'v' ? { x: 0, y: A.y <= B.y ? 1 : -1 } : V.norm(V.sub(B, A));
  const nn = V.perp(u);
  return { P1: A, P2: B, u, nn, off: V.dot(V.sub(M, A), nn), hodnota: Math.abs(V.dot(V.sub(B, A), u)), smer };
}
function klikKota(sn) {
  if (!kresleni) { kresleni = { typ: 'kota', a: sn }; return; }
  if (!kresleni.b) { if (V.dist(kresleni.a.p, sn.p) < 1) return; kresleni.b = sn; return; }
  const K = kotaZBodu(kresleni.a.p, kresleni.b.p, kurzor);
  const kotva = s => s.kotva || { x: s.p.x, y: s.p.y };
  const k = { id: noveId('k'), a: kotva(kresleni.a), b: kotva(kresleni.b), off: K.off, smer: K.smer };
  P().koty.push(k);
  kresleni = null; nahledPrims = [];
  vyber = new Set(['kota:' + k.id]);
  zmena();
}

/* ---------- měření (nic nezakresluje) ---------- */
function mereniOpt() {
  const k = kresleni && kresleni.typ === 'mereni' && !kresleni.hotovo ? kresleni.body[kresleni.body.length - 1] : null;
  return { od: k, rohy: true, stredy: true, prvky: true, rozvody: true };
}
function klikMereni(sn) {
  if (!kresleni || kresleni.typ !== 'mereni' || kresleni.hotovo) { kresleni = { typ: 'mereni', body: [sn.p] }; return; }
  const b = kresleni.body;
  if (b.length >= 3 && V.dist(sn.p, b[0]) < 10 / pohled.z) { kresleni.uzavreno = true; kresleni.hotovo = true; return; }
  if (V.dist(b[b.length - 1], sn.p) < 0.5) { kresleni.hotovo = true; return; }
  b.push(sn.p);
}
function nahledMereni(sn) {
  const pr = [];
  const k = kresleni && kresleni.typ === 'mereni' ? kresleni : null;
  if (!k) { znackaPrichyceni(pr, sn); return pr; }
  const body = k.hotovo ? k.body.slice() : k.body.concat([sn.p]);
  const px = 1 / pohled.z;
  if (k.uzavreno) pr.push({ t: 'p', pts: body, z: true, f: 'vodit', op: 0.12, np: true });
  pr.push({ t: 'p', pts: k.uzavreno ? body.concat([body[0]]) : body, s: 'vodit', w: 2, np: true });
  let L = 0;
  const useky = k.uzavreno ? body.length : body.length - 1;
  for (let i = 0; i < useky; i++) {
    const a = body[i], b = body[(i + 1) % body.length], d = V.dist(a, b);
    L += d;
    if (d * pohled.z < 30) continue;
    const u = V.norm(V.sub(b, a));
    let ang = Math.atan2(u.y, u.x) * 180 / Math.PI; if (ang > 90.5 || ang <= -89.5) ang -= 180;
    const ar = ang * Math.PI / 180, m = V.add(V.lerp(a, b, 0.5), V.mul({ x: Math.sin(ar), y: -Math.cos(ar) }, 4 * px));
    pr.push({ t: 't', x: m.x, y: m.y, txt: fmtRozmer(d), s: 11, r: ang, f: 'vodit', b: true, halo: true, np: true });
  }
  for (const q of body) pr.push({ t: 'c', x: q.x, y: q.y, rpx: 3, f: 'vodit', np: true });
  let txt = 'celkem ' + fmtRozmer(L) + ' ' + jednotkaTxt();
  if (k.uzavreno && body.length >= 3) {
    const S = Math.abs(plochaPoly(body));
    const c = stredPopisku(body);
    pr.push({ t: 't', x: c.x, y: c.y, txt: fmtM2(S), s: 14, f: 'vodit', b: true, halo: true, np: true });
    txt = 'plocha ' + fmtM2(S) + ' · obvod ' + fmtM(L);
  }
  bublina(k.hotovo ? body[body.length - 1] : sn.p, txt);
  if (!k.hotovo) znackaPrichyceni(pr, sn);
  return pr;
}

/* ---------- rozvody ---------- */
function prepniVeStenach() {
  volby.veStenach = !volby.veStenach;
  if (kresleni && kresleni.typ === 'rozvod') kresleni.auto = volby.veStenach;
  ulozOvladani(); lištaVoleb(); pohybNahledu();
  toast(volby.veStenach ? 'Rozvody se vedou ve stěnách' : 'Rozvody se kreslí volně (pravé úhly)');
}
/* Bod trasy pod kurzorem. Ve stěnách: prvek (z dálky) → bod jiné trasy → osa stěny
   do 80 cm; jinak volně (stropní svítidlo apod.). */
function bodRozvodu(Pm) {
  const auto = kresleni && kresleni.typ === 'rozvod' ? kresleni.auto : volby.veStenach;
  const dosahPrvku = Math.max(22 / pohled.z, 30);
  if (!auto) {
    const od = kresleni && kresleni.body[kresleni.body.length - 1];
    return prichyt(Pm, { od, ortho: true, prvky: true, rozvody: true, uzly: false, dosahPrvku });
  }
  const sn = prichyt(Pm, { prvky: true, rozvody: true, uzly: false, dosahPrvku, mrizka: false });
  if (sn.typ === 'prvek' || sn.typ === 'bod' || sn.typ.startsWith('kota') || !prichytavaniZap()) return sn;
  const n = napojeniNaStenu(posledni.G, Pm);
  if (n && n.d < 80) return Object.assign(sn, { p: { x: Math.round(n.bod.x * 10) / 10, y: Math.round(n.bod.y * 10) / 10 }, typ: 'stena', vodit: [] });
  return sn;
}
function klikRozvod(sn) {
  const kotva = sn.typ === 'prvek' ? { e: sn.id, x: sn.p.x, y: sn.p.y } : { x: sn.p.x, y: sn.p.y };
  if (!kresleni) { kresleni = { typ: 'rozvod', rtyp: volby.rozvodTyp, body: [sn.p], kotvy: [kotva], auto: volby.veStenach }; return; }
  const posl = kresleni.body[kresleni.body.length - 1];
  if (V.dist(posl, sn.p) < 1) { dokonciRozvod(); kresleni = null; nahledPrims = []; prekresliNahled(); return; }
  kresleni.body.push(sn.p);
  kresleni.kotvy.push(kotva);
  // trasa končící na prvku je hotová, jen když začala na prvku (vypínač → světlo)
}
function dokonciRozvod() {
  if (!kresleni || kresleni.typ !== 'rozvod') return;
  if (kresleni.body.length >= 2) {
    const def = TYPY_ROZVODU[kresleni.rtyp];
    const k = kresleni;
    const kotvy = k.kotvy && k.kotvy.length === k.body.length ? k.kotvy : k.body.map(b => ({ x: b.x, y: b.y }));
    const r = { id: noveId('r'), typ: k.rtyp, body: k.auto ? trasaZCesty(P(), posledni.G, kotvy) : k.body, z: k.auto ? W.vyskaVedeni(P(), k.rtyp) : def.z, dim: def.dim, popis: '', navic: 0 };
    if (k.auto) { r.auto = true; r.cesta = JSON.parse(JSON.stringify(kotvy)); }
    P().rozvody.push(r);
    vyber = new Set(['rozvod:' + r.id]);
    kresleni = null;
    zmena();
  }
  kresleni = null;
}
function nahledRozvodu(sn) {
  const pr = [];
  if (kresleni && kresleni.typ === 'rozvod') {
    const def = TYPY_ROZVODU[kresleni.rtyp];
    let body = kresleni.body.concat([sn.p]);
    if (kresleni.auto) {
      const kot = kresleni.kotvy.concat([{ x: sn.p.x, y: sn.p.y }]);
      body = trasaZCesty(P(), posledni.G, kot);
      // body kliknutí jako malé kroužky
      for (const q of kresleni.body) pr.push({ t: 'c', x: q.x, y: q.y, rpx: 3, f: def.barva, np: true });
    }
    pr.push({ t: 'p', pts: body, s: def.barva, w: def.w, d: def.dash, np: true, op: 0.85 });
    let L = 0; for (let i = 0; i < body.length - 1; i++) L += V.dist(body[i], body[i + 1]);
    bublina(sn.p, (kresleni.auto ? 've stěnách · ' : fmtRozmer(V.dist(body[body.length - 2], sn.p)) + ' ' + jednotkaTxt() + ' · ') + 'celkem ' + fmtM(L));
  }
  znackaPrichyceni(pr, sn);
  return pr;
}

/* ---------- prvky a vybavení u stěny ---------- */
function kStene(Pm, dosah) {
  const G = posledni.G;
  let nej = null, nd = dosah;
  for (const id in G.st) {
    const g = G.st[id];
    const pr = projekce(Pm, g.A, g.B);
    if (pr.t <= 0 || pr.t >= 1) continue;
    const strana = V.dot(V.sub(Pm, g.A), g.n) >= 0 ? 1 : -1;
    const dl = pr.d - g.t / 2;
    if (dl < nd && dl > -g.t / 2) { nd = dl; nej = { g, s: pr.t * g.len, strana }; }
  }
  if (!nej) return null;
  const { g, s, strana } = nej;
  const nr = V.mul(g.n, strana);
  const F = bodSteny(g, Math.round(s), strana * g.t / 2);
  return { F, nr, rot: Math.round(Math.atan2(-nr.x, nr.y) * 180 / Math.PI * 100) / 100, g };
}
function umisteniPrvku(Pm, typ, bezSteny, vyjmi) {
  const def = PRVKY[typ];
  if (def.stena && prichytavaniZap() && !bezSteny) {
    const k = kStene(Pm, 45);
    if (k) return { x: k.F.x, y: k.F.y, rot: k.rot, kStene: true };
  }
  const kq = prichytKeKote(Pm, { vyjmiPrvek: vyjmi });
  const q = kq ? kq.p : !prichytavaniZap() ? Pm : { x: zaokr(Pm.x, 5), y: zaokr(Pm.y, 5) };
  return { x: q.x, y: q.y, rot: volby.rot, sn: kq };
}
function umisteniNabytku(Pm, typ, rot0, bezSteny) {
  const d = NABYTEK[typ];
  if (prichytavaniZap() && !bezSteny && typ !== 'sloup' && typ !== 'stulK') {
    const k = kStene(Pm, Math.max(d.h, 40));
    if (k) {
      const c = V.add(k.F, V.mul(k.nr, d.h / 2));
      return { x: c.x, y: c.y, rot: k.rot, kStene: true };
    }
  }
  const kq = prichytKeKote(Pm);
  const q = kq ? kq.p : !prichytavaniZap() ? Pm : { x: zaokr(Pm.x, 5), y: zaokr(Pm.y, 5) };
  return { x: q.x, y: q.y, rot: rot0 != null ? rot0 : volby.rot, sn: kq };
}
function nahledPrvku(Pm) {
  const u = umisteniPrvku(Pm, volby.prvekTyp);
  const e = { typ: volby.prvekTyp, x: u.x, y: u.y, rot: u.rot, delka: PRVKY[volby.prvekTyp].delka };
  const T0 = transformace(e.x, e.y, e.rot), sc = meritkoZnacky(e, 1 / pohled.z), T = q => T0(bod(q.x * sc, q.y * sc));
  const bar = KAT_PRVKU[PRVKY[e.typ].kat].barva;
  const pr = tvaryPrvku(e).filter(t => !t.text).map(t => ({ t: 'p', pts: t.pts.map(T), z: t.z, s: bar, f: t.f === 'b' ? bar : null, w: t.w, op: 0.7, np: true }));
  if (u.sn) znackaPrichyceni(pr, u.sn);
  return pr;
}
function nahledNabytku(Pm) {
  const d = NABYTEK[volby.nabytekTyp];
  const u = umisteniNabytku(Pm, volby.nabytekTyp);
  const n = { typ: volby.nabytekTyp, x: u.x, y: u.y, rot: u.rot, w: d.w, h: d.h };
  const T = transformace(n.x, n.y, n.rot);
  const pr = tvaryNabytku(n).filter(t => !t.text).map(t => ({ t: 'p', pts: t.pts.map(T), z: t.z, s: 'nahled', w: 1, np: true, op: 0.8 }));
  if (u.sn) znackaPrichyceni(pr, u.sn);
  return pr;
}
/* Výška nového prvku: zadaná v liště, jinak podle typu (stropní prvky těsně pod strop). */
function vyskaNoveho() {
  const d = PRVKY[volby.prvekTyp];
  return volby.prvekZ != null ? volby.prvekZ : !d.stena && d.z >= 200 ? Math.max(200, P().vyska - 5) : d.z;
}
function klikPrvek(Pm) {
  const u = umisteniPrvku(Pm, volby.prvekTyp);
  const def = PRVKY[volby.prvekTyp];
  const e = { id: noveId('e'), typ: volby.prvekTyp, x: u.x, y: u.y, rot: u.rot, z: vyskaNoveho(), okruh: def.kat === 'elektro' && volby.prvekTyp !== 'rozvadec' ? volby.prvekOkruh : '', popis: '' };
  if (def.delka) e.delka = def.delka;
  P().prvky.push(e);
  vyber = new Set(['prvek:' + e.id]);
  zmena();
}
function klikNabytek(Pm) {
  const d = NABYTEK[volby.nabytekTyp];
  const u = umisteniNabytku(Pm, volby.nabytekTyp);
  const n = { id: noveId('n'), typ: volby.nabytekTyp, x: u.x, y: u.y, rot: u.rot, w: d.w, h: d.h };
  P().nabytek.push(n);
  vyber = new Set(['nabytek:' + n.id]);
  zmena();
}
async function klikText(Pm) {
  const t = await Dialog.zeptej('Text popisku', '');
  if (!t) return;
  const x = { id: noveId('t'), x: Pm.x, y: Pm.y, text: t, vel: volby.textVel, rot: 0 };
  P().texty.push(x);
  vyber = new Set(['text:' + x.id]);
  nastavNastroj('vyber');
  zmena();
}

/* ---------- bublina u kurzoru a vstup délky ---------- */
function bublina(q, txt) {
  const b = $('#bublina');
  if (!txt) { b.style.display = 'none'; return; }
  const s = naObrazovku(q);
  b.textContent = txt; b.style.display = 'block';
  b.style.left = (s.x + 16) + 'px'; b.style.top = (s.y + 14) + 'px';
}
let vstupAkce = null, vstupAkceText = null;
function ukazVstup(scr, hodnota, akce) {
  const i = $('#vstupHodnoty');
  const r = plocha.getBoundingClientRect();
  i.style.display = 'block';
  i.style.left = cl(scr.x - 55, 4, r.width - 118) + 'px';
  i.style.top = cl(scr.y - 16, 4, r.height - 36) + 'px';
  i.value = hodnota;
  vstupAkce = akce;
  i.focus(); i.select();
}
function skryjVstup() { const i = $('#vstupHodnoty'); i.style.display = 'none'; vstupAkce = null; vstupAkceText = null; }
$('#vstupHodnoty').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    const raw = e.target.value, at = vstupAkceText, a = vstupAkce;
    skryjVstup();
    if (at) { at(raw); return; }
    const v = parseCislo(raw);
    if (a && Number.isFinite(v)) a(v);
  }
  if (e.key === 'Escape') skryjVstup();
});
$('#vstupHodnoty').addEventListener('blur', () => setTimeout(skryjVstup, 150));

/* Délka napsaná během kreslení stěny / rozvodu */
function zadejDelku(prvniZnak) {
  const od = kresleni.typ === 'stena' ? kresleni.od : kresleni.body[kresleni.body.length - 1];
  const sn = kresleni.posledniSn;
  let smer = sn && sn.smer ? sn.smer : V.norm(V.sub(kurzor, od));
  if (V.len(V.sub(kurzor, od)) < 1e-6) smer = { x: 1, y: 0 };
  ukazVstup(naObrazovku(kurzor), prvniZnak, v => {
    const L = naCm(v);
    if (!(L > 0)) return;
    const cil = V.add(od, V.mul(smer, L));
    const q = { p: { x: Math.round(cil.x * 100) / 100, y: Math.round(cil.y * 100) / 100 }, typ: 'volny' };
    if (kresleni && kresleni.typ === 'stena') klikStena(q);
    else if (kresleni && kresleni.typ === 'rozvod') { kresleni.body.push(q.p); if (kresleni.kotvy) kresleni.kotvy.push({ x: q.p.x, y: q.p.y }); }
    nahledPrims = []; prekresli();
  });
}

/* ============================================================
   Ovládání myší a dotykem
   ============================================================ */
const ukazatele = new Map();   // pointerId → {x, y} (obrazovka)
let gesto = null;              // dva prsty: { d, sx, sy }
let posun = null;              // posun plochy
let posledniKlik = { t: 0, x: 0, y: 0 };

function cilUdalosti(ev) {
  const el = ev.target.closest ? ev.target.closest('[data-k]') : null;
  if (!el) return null;
  return { k: el.dataset.k, id: el.dataset.id, i: el.dataset.i != null ? +el.dataset.i : null };
}
function najdiUzel(Pm) {
  const p = P(), tol = 8 / pohled.z;
  let nej = null, nd = tol;
  for (const id in p.uzly) { const d = V.dist(p.uzly[id], Pm); if (d < nd) { nd = d; nej = id; } }
  return nej;
}

svg.addEventListener('contextmenu', e => { e.preventDefault(); });
svg.addEventListener('wheel', e => {
  e.preventDefault();
  const r = svg.getBoundingClientRect();
  const nas = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 400 : 1;
  const dx = e.deltaX * nas, dy = e.deltaY * nas;
  if (e.ctrlKey || e.metaKey) {           // Ctrl+kolečko i sevření prstů na touchpadu
    zoomKolem(e.clientX - r.left, e.clientY - r.top, Math.exp(-dy * 0.004));
    return;
  }
  if (e.shiftKey) { pohled.tx -= dy || dx; nastavPohled(); return; }
  // touchpad (vodorovná složka) nebo volba „kolečko posouvá“ → posun
  if (volby.kolecko === 'posun' || Math.abs(dx) > 0.5) { pohled.tx -= dx; pohled.ty -= dy; nastavPohled(); return; }
  zoomKolem(e.clientX - r.left, e.clientY - r.top, Math.exp(-dy * 0.0015));
}, { passive: false });
let posledniUkazatel = null;   // pro okamžitou odezvu na stisk Shift/Ctrl/Alt
function praveTlacitko() {
  if (kresleni) { if (kresleni.typ === 'rozvod') dokonciRozvod(); ukonciKresleni(); prekresli(); return; }
  if (vyber.size) { vyber.clear(); vyberVrchol = null; prekresli(); panel(); return; }
  if (nastroj !== 'vyber') nastavNastroj('vyber');
}

svg.addEventListener('pointerdown', e => {
  try { svg.setPointerCapture(e.pointerId); } catch { /* syntetická událost */ }
  ukazatele.set(e.pointerId, { x: e.clientX, y: e.clientY });
  modifikatory(e);
  if (ukazatele.size === 2) {
    // druhý prst: zrušit rozdělanou akci a přejít na gesto
    if (tah && tah.pohnuto) obnovZHistorie();
    tah = null;
    const [a, b] = Array.from(ukazatele.values());
    gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), sx: (a.x + b.x) / 2, sy: (a.y + b.y) / 2 };
    return;
  }
  // prostřední / pravé tlačítko nebo mezerník = posun plochy (pravý klik bez tažení = ukončit/zrušit)
  if (e.button === 1 || e.button === 2 || klavesy.mezera) {
    posun = { x: e.clientX, y: e.clientY, tx: pohled.tx, ty: pohled.ty, prave: e.button === 2, pohnuto: false };
    if (!posun.prave) plocha.classList.add('kurzor-tah');
    return;
  }
  const Pm = naSvet(e);
  kurzor = Pm;
  if (e.button !== 0) return;

  // dvojklik (vlastní detekce – funguje i na dotyku)
  const ted = performance.now();
  const dvoj = ted - posledniKlik.t < 380 && Math.hypot(e.clientX - posledniKlik.x, e.clientY - posledniKlik.y) < 8;
  posledniKlik = { t: dvoj ? 0 : ted, x: e.clientX, y: e.clientY };
  if (dvoj && dvojklik(e, Pm)) return;

  switch (nastroj) {
    case 'vyber': zacniVyber(e, Pm); break;
    case 'stena': { const sn = prichyt(Pm, { od: kresleni && kresleni.od, steny: true, stredy: true }); klikStena(sn); break; }
    case 'mistnost': {
      const sn = prichyt(Pm, {});
      if (kresleni && kresleni.typ === 'mistnost' && !kresleni.stisk) { const a = kresleni.a; kresleni = null; nahledPrims = []; dokonciMistnostZ(a, sn.p); prekresliNahled(); break; }
      kresleni = { typ: 'mistnost', a: sn.p, stisk: true, scr: { x: e.clientX, y: e.clientY } };
      break;
    }
    case 'otvor': klikOtvor(Pm); break;
    case 'kota': klikKota(prichyt(Pm, { rohy: true, prvky: true })); break;
    case 'rozvod': {
      klikRozvod(bodRozvodu(Pm));
      break;
    }
    case 'prvek': klikPrvek(Pm); break;
    case 'nabytek': klikNabytek(Pm); break;
    case 'text': klikText(Pm); break;
    case 'kalibrace': klikKalibrace(Pm); break;
    case 'mereni': klikMereni(prichyt(Pm, mereniOpt())); break;
  }
  pohybNahledu(e);
});

svg.addEventListener('pointermove', e => {
  if (ukazatele.has(e.pointerId)) ukazatele.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesto && ukazatele.size >= 2) {
    const [a, b] = Array.from(ukazatele.values());
    const d = Math.hypot(a.x - b.x, a.y - b.y), sx = (a.x + b.x) / 2, sy = (a.y + b.y) / 2;
    pohled.tx += sx - gesto.sx; pohled.ty += sy - gesto.sy;
    const r = svg.getBoundingClientRect();
    if (gesto.d > 10) zoomKolem(sx - r.left, sy - r.top, d / gesto.d); else prekresli();
    gesto = { d, sx, sy };
    return;
  }
  if (posun) {
    if (!posun.pohnuto && Math.hypot(e.clientX - posun.x, e.clientY - posun.y) < 4) return;
    if (!posun.pohnuto) { posun.pohnuto = true; plocha.classList.add('kurzor-tah'); }
    pohled.tx = posun.tx + e.clientX - posun.x; pohled.ty = posun.ty + e.clientY - posun.y;
    nastavPohled();
    return;
  }
  const zmenaKlaves = klavesy.shift !== e.shiftKey || klavesy.ctrl !== (e.ctrlKey || e.metaKey) || klavesy.alt !== e.altKey;
  modifikatory(e);
  if (zmenaKlaves) aktualizujStav();
  posledniUkazatel = { clientX: e.clientX, clientY: e.clientY };
  const Pm = naSvet(e);
  kurzor = Pm;
  $('#souradnice').textContent = `x ${fmtRozmer(Pm.x)}  y ${fmtRozmer(Pm.y)} ${jednotkaTxt()}  ·  ${Math.round(pohled.z * 100)} %`;
  if (tah) { pohybTahu(e, Pm); return; }
  pohybNahledu(e);
});

function konecUkazatele(e) {
  ukazatele.delete(e.pointerId);
  if (e.type === 'pointerup') modifikatory(e);
  if (gesto) { if (ukazatele.size < 2) gesto = null; return; }
  if (posun) {
    const klik = posun.prave && !posun.pohnuto;
    posun = null; plocha.classList.remove('kurzor-tah'); prekresli();
    if (klik) praveTlacitko();
    return;
  }
  if (tah) { dokonciTah(e); return; }
  if (kresleni && kresleni.typ === 'mistnost' && kresleni.stisk) {
    if (Math.hypot(e.clientX - kresleni.scr.x, e.clientY - kresleni.scr.y) < 6) {
      // jen klik: čekat na druhý roh nebo napsaný rozměr
      kresleni.stisk = false;
      nastavNapovedu('Klikněte na protější roh, nebo napište rozměr (např. <kbd>400x300</kbd>) a <kbd>Enter</kbd> · <kbd>Esc</kbd> zrušit');
      return;
    }
    const a = kresleni.a;
    kresleni = null; nahledPrims = [];
    dokonciMistnostZ(a, prichyt(naSvet(e), {}).p);
    prekresliNahled();
  }
}
svg.addEventListener('pointerup', konecUkazatele);
svg.addEventListener('pointercancel', konecUkazatele);
svg.addEventListener('pointerleave', () => { svg.style.cursor = ''; if (!tah && !kresleni) { nahledPrims = []; prekresliNahled(); bublina(null); } });

/* Nástroj Výběr: obrys objektu pod kurzorem a kurzor „posunout“. */
const TAHNUTELNE = ['stena', 'uzel', 'otvor', 'prvek', 'nabytek', 'text', 'rozvod', 'vrchol', 'kota', 'kotaT', 'mistnostP'];
function zvyrazneniPodKurzorem(e) {
  if (!e || !e.target || tah) return null;
  let c = cilUdalosti(e);
  const uz = (!c || !['vrchol', 'kota', 'kotaT'].includes(c.k)) ? najdiUzel(kurzor) : null;
  if (uz) c = { k: 'uzel', id: uz };
  svg.style.cursor = c ? (TAHNUTELNE.includes(c.k) ? 'move' : 'pointer') : '';
  if (!c) return [];
  const p = P(), G = posledni.G, pr = [];
  const st = { s: 'nahled', w: 2, op: 0.75, np: true };
  switch (c.k) {
    case 'stena': if (G.st[c.id] && !vyber.has('stena:' + c.id)) pr.push(Object.assign({ t: 'p', pts: G.st[c.id].poly, z: true }, st)); break;
    case 'uzel': { const u = p.uzly[c.id]; if (u) pr.push({ t: 'c', x: u.x, y: u.y, rpx: 7, s: 'nahled', w: 2, np: true }); break; }
    case 'otvor': {
      const o = p.otvory.find(x => x.id === c.id), g = o && G.st[o.stena];
      if (g && !vyber.has('otvor:' + o.id)) pr.push(Object.assign({ t: 'p', z: true, pts: [bodSteny(g, o.pos - o.sirka / 2, g.t / 2 + 3), bodSteny(g, o.pos + o.sirka / 2, g.t / 2 + 3), bodSteny(g, o.pos + o.sirka / 2, -g.t / 2 - 3), bodSteny(g, o.pos - o.sirka / 2, -g.t / 2 - 3)] }, st));
      break;
    }
    case 'prvek': case 'nabytek': case 'text': { const ob = !vyber.has(c.k + ':' + c.id) && obalObjektu(c.k, c.id); if (ob) pr.push(Object.assign({ t: 'p', pts: ob, z: true }, st)); break; }
    case 'rozvod': case 'vrchol': { const r = p.rozvody.find(x => x.id === c.id); if (r) pr.push({ t: 'p', pts: r.body, s: 'nahled', w: 6, op: 0.3, np: true }); break; }
    case 'kota': case 'kotaT': {
      const K = posledni.koty.find(k => k.key === c.id);
      if (K) {
        const D1 = V.add(K.P1, V.mul(K.nn, K.off)), D2 = V.add(K.P2, V.mul(K.nn, K.off - V.dot(V.sub(K.P2, K.P1), K.nn)));
        pr.push({ t: 'p', pts: [D1, D2], s: 'nahled', w: 5, op: 0.35, np: true });
      }
      break;
    }
    case 'mistnost': case 'mistnostP': { const m = G.mistnosti.find(x => x.klic === c.id); if (m) pr.push(Object.assign({ t: 'p', pts: m.rohy, z: true }, st, { w: 1.5, d: [5, 4] })); break; }
  }
  return pr;
}

function pohybNahledu(e) {
  const Pm = kurzor;
  bublina(null);
  let pr = [];
  switch (nastroj) {
    case 'vyber': { const h = zvyrazneniPodKurzorem(e); if (h === null) return; pr = h; break; }
    case 'mereni': pr = nahledMereni(prichyt(Pm, mereniOpt())); break;
    case 'stena': { const sn = prichyt(Pm, { od: kresleni && kresleni.od, steny: true, stredy: true }); if (kresleni) kresleni.posledniSn = sn; pr = nahledSteny(sn); break; }
    case 'mistnost': {
      const sn = prichyt(Pm, {});
      if (kresleni && kresleni.typ === 'mistnost') {
        const o = obdelnikMistnosti(kresleni.a, sn.p);
        const [A, B] = o.osy, [C, D] = o.svetle;
        pr.push({ t: 'p', pts: [A, { x: B.x, y: A.y }, B, { x: A.x, y: B.y }], z: true, s: 'nahled', w: volby.stenaTl * pohled.z, op: 0.35, np: true });
        pr.push({ t: 'p', pts: [C, { x: D.x, y: C.y }, D, { x: C.x, y: D.y }], z: true, f: 'nahled', op: 0.12, s: 'nahled', w: 1, d: [4, 3], np: true });
        const svetle = Math.max(0, D.x - C.x), hl = Math.max(0, D.y - C.y);
        bublina(sn.p, 'světlé ' + fmtRozmer(svetle) + ' × ' + fmtRozmer(hl) + ' · osy ' + fmtRozmer(B.x - A.x) + ' × ' + fmtRozmer(B.y - A.y) + ' ' + jednotkaTxt() + ' · ' + fmtM2(svetle * hl));
      }
      znackaPrichyceni(pr, sn);
      break;
    }
    case 'otvor': pr = nahledOtvoru(Pm); break;
    case 'kota': pr = nahledKoty(prichyt(Pm, { rohy: true, prvky: true })); break;
    case 'rozvod': {
      const sn = bodRozvodu(Pm);
      if (kresleni) kresleni.posledniSn = sn;
      pr = nahledRozvodu(sn);
      break;
    }
    case 'prvek': pr = nahledPrvku(Pm); break;
    case 'nabytek': pr = nahledNabytku(Pm); break;
    case 'kalibrace': if (kresleni && kresleni.a) { pr.push({ t: 'p', pts: [kresleni.a, Pm], s: 'vodit', w: 1.5, np: true }); } break;
    default: break;
  }
  nahledPrims = pr;
  prekresliNahled();
  void e;
}

/* ---------- dvojklik ---------- */
function dvojklik(e, Pm) {
  if (nastroj === 'stena' || nastroj === 'rozvod') { ukonciKresleni(); prekresli(); return true; }
  if (nastroj === 'mereni') { if (kresleni && kresleni.typ === 'mereni') { kresleni.hotovo = true; pohybNahledu(); } return true; }
  if (nastroj !== 'vyber') return false;
  const c = cilUdalosti(e);
  if (!c) return false;
  if (c.k === 'kotaT' || c.k === 'kota') { upravKotu(c.id, naObrazovku(Pm)); return true; }
  if (c.k === 'rozvod') {
    const r = P().rozvody.find(x => x.id === c.id);
    r.auto = false;
    let nej = 0, nd = Infinity, bodVlozeni = null;
    for (let i = 0; i < r.body.length - 1; i++) { const pr = projekce(Pm, r.body[i], r.body[i + 1]); if (pr.d < nd) { nd = pr.d; nej = i; bodVlozeni = pr.p; } }
    r.body.splice(nej + 1, 0, { x: Math.round(bodVlozeni.x), y: Math.round(bodVlozeni.y) });
    vyber = new Set(['rozvod:' + r.id]); vyberVrchol = { id: r.id, i: nej + 1 };
    zmena(); return true;
  }
  if (c.k === 'mistnost' || c.k === 'mistnostP') {
    const z = zaznamMistnosti(c.id, true);
    vyber = new Set(['mistnost:' + z.id]); zmena();
    setTimeout(() => { const i = $('#panel input'); if (i) { otevriPanel(); i.focus(); i.select(); } }, 30);
    return true;
  }
  if (c.k === 'text') {
    const t = P().texty.find(x => x.id === c.id);
    Dialog.zeptej('Text popisku', t.text).then(v => { if (v) { t.text = v; zmena(); } });
    return true;
  }
  if (c.k === 'stena') {
    const g = posledni.G.st[c.id];
    if (g) upravDelkuSteny(g, naObrazovku(Pm));
    return true;
  }
  return false;
}
function upravKotu(key, scr) {
  const K = posledni.koty.find(k => k.key === key);
  if (!K || !K.edit) { toast('Tato kóta je jen informativní – měří celý výkres.'); return; }
  ukazVstup(scr, fmtRozmer(K.hodnota), v => {
    const cm = naCm(v);
    if (!(cm > 0)) return;
    K.edit(cm);
    normalizuj(P());
    zmena();
  });
}
function upravDelkuSteny(g, scr) {
  ukazVstup(scr, fmtRozmer(g.len), v => { nastavDelkuSteny(g.w, naCm(v)); zmena(); });
}
function nastavDelkuSteny(w, nova) {
  const p = P();
  const A = p.uzly[w.a], B = p.uzly[w.b];
  const L = V.dist(A, B);
  if (!(nova > 1) || Math.abs(nova - L) < 1e-6) return;
  const d = V.norm(V.sub(B, A));
  if (stupen(p, w.a) < stupen(p, w.b)) posunUzelLogicky(p, w.a, V.mul(d, -(nova - L)));
  else posunUzelLogicky(p, w.b, V.mul(d, nova - L));
  normalizuj(p);
}
function zaznamMistnosti(klic, vytvor) {
  const p = P();
  let z = p.mistnosti.find(m => m.id === klic);
  if (z || !vytvor) return z;
  const m = posledni.G.mistnosti.find(x => x.klic === klic);
  if (!m) return null;
  z = { id: noveId('m'), x: Math.round(m.popis.x), y: Math.round(m.popis.y), nazev: 'Místnost', podlaha: '' };
  p.mistnosti.push(z);
  return z;
}

/* ---------- výběr a tažení ----------
   Modifikátory jako v CAD a grafických editorech:
   Shift = zamknout směr (vodorovně/svisle), Ctrl = dočasně bez přichytávání,
   Alt při puštění = na původním místě zůstane kopie. */
const NAPOVEDA_TAHU = {
  stena: 'Stěna se posouvá kolmo · <kbd>Shift</kbd> volně (vodorovně/svisle) · <kbd>Ctrl</kbd> bez přichytávání · <kbd>Alt</kbd> při puštění = rovnoběžná kopie',
  uzel: 'Posun rohu · <kbd>Shift</kbd> jen vodorovně/svisle · <kbd>Ctrl</kbd> bez přichytávání · puštění na jiný roh = spojení',
  otvor: 'Otvor klouže po stěně, jde přetáhnout i na jinou · <kbd>Ctrl</kbd> bez přichycení ke středu a celým cm',
  kota: 'Tažením se mění odsazení kóty · <kbd>Ctrl</kbd> plynule',
  vrchol: 'Bod trasy drží pravé úhly · <kbd>Shift</kbd> volně · <kbd>Ctrl</kbd> bez přichytávání',
  obecne: 'Posun · <kbd>Shift</kbd> jen vodorovně/svisle · <kbd>Ctrl</kbd> bez přichytávání · <kbd>Alt</kbd> při puštění = kopie',
  obdelnik: 'Zleva doprava = jen celé objekty · zprava doleva = i protnuté · <kbd>Shift</kbd> přidat k výběru · <kbd>Ctrl</kbd> odebrat z výběru',
};
const KOPIROVATELNE = ['stena', 'prvek', 'nabytek', 'text', 'rozvod'];
function lzeKopirovat(t) {
  if (t.typ === 'rozvod' && vyberVrchol) return false;
  return KOPIROVATELNE.includes(t.typ) && [...vyber].every(s => KOPIROVATELNE.includes(rozdelKlic(s)[0]) || s.startsWith('otvor:'));
}
function zamkniOsu(d) { if (!klavesy.shift) return d; return Math.abs(d.x) >= Math.abs(d.y) ? { x: d.x, y: 0 } : { x: 0, y: d.y }; }
function mrizkaPosunu(d) { return prichytavaniZap() ? { x: zaokr(d.x, proj.mrizka), y: zaokr(d.y, proj.mrizka) } : d; }
function bublinaPosunu(q, d, t) {
  bublina(q, `Δx ${fmtRozmer(d.x)} · Δy ${fmtRozmer(d.y)} · ${fmtRozmer(V.len(d))} ${jednotkaTxt()}` + (klavesy.alt && lzeKopirovat(t) ? '  + kopie' : ''));
}

function zacniVyber(e, Pm) {
  const p = P();
  const pridat = e.shiftKey || e.ctrlKey || e.metaKey;
  let c = cilUdalosti(e);
  const uz = (!c || (c.k !== 'vrchol' && c.k !== 'kota' && c.k !== 'kotaT')) ? najdiUzel(Pm) : null;
  if (uz) c = { k: 'uzel', id: uz };
  if (!c) {
    if (!pridat) { vyber.clear(); vyberVrchol = null; }
    tah = { typ: 'obdelnik', start: Pm, scr: { x: e.clientX, y: e.clientY }, pohnuto: false };
    prekresli(); panel();
    return;
  }
  let klic;
  if (c.k === 'vrchol') { vyberVrchol = { id: c.id, i: c.i }; klic = 'rozvod:' + c.id; }
  else if (c.k === 'kotaT' || c.k === 'kota') klic = 'kota:' + c.id;
  else if (c.k === 'mistnost' || c.k === 'mistnostP') {
    const z = zaznamMistnosti(c.id, true);
    klic = 'mistnost:' + z.id;
    c = { k: c.k, id: z.id };
  }
  else { klic = c.k + ':' + c.id; if (c.k === 'rozvod') vyberVrchol = null; }
  // Shift/Ctrl+klik na vybraný objekt ho odebere – ale až při puštění bez tažení,
  // aby šel výběr s modifikátorem i posouvat
  let odebrat = null;
  if (pridat && c.k !== 'vrchol') { if (vyber.has(klic)) odebrat = klic; else vyber.add(klic); }
  else if (!vyber.has(klic)) { vyber = new Set([klic]); }
  // stav před tažením
  tah = { typ: c.k, id: c.id, i: c.i, start: Pm, scr: { x: e.clientX, y: e.clientY }, pohnuto: false, puvodni: JSON.parse(JSON.stringify(p)) };
  tah.odebrat = odebrat;
  if (c.k === 'otvor') { const o = p.otvory.find(x => x.id === c.id); const g = posledni.G.st[o.stena]; tah.uchop = g ? V.dot(V.sub(Pm, g.A), g.d) - o.pos : 0; }
  if (c.k === 'mistnostP' || c.k === 'mistnost') { tah.typ = c.k === 'mistnostP' ? 'popisMistnosti' : 'mistnost'; }
  prekresli(); panel();
}

function pohybTahu(e, Pm) {
  if (!tah.pohnuto && Math.hypot(e.clientX - tah.scr.x, e.clientY - tah.scr.y) < 4) return;
  if (!tah.pohnuto) {
    tah.pohnuto = true;
    const vice = vyber.size > 1 && tah.typ !== 'obdelnik';
    nastavNapovedu(NAPOVEDA_TAHU[vice ? 'obecne' : tah.typ === 'kotaT' ? 'kota' : tah.typ] || NAPOVEDA_TAHU.obecne);
  }
  const p = P(), puv = tah.puvodni;
  const d = V.sub(Pm, tah.start);
  bublina(null);
  if (tah.typ === 'obdelnik') {
    const a = tah.start, b = Pm;
    const krizem = b.x < a.x;
    nahledPrims = [{ t: 'p', pts: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], z: true, f: krizem ? '#4caf7d' : 'nahled', op: krizem ? 0.16 : 0.12, s: krizem ? '#4caf7d' : 'nahled', w: 1, d: krizem ? [5, 3] : null, np: true }];
    prekresliNahled();
    return;
  }
  // tažení více objektů najednou
  if (vyber.size > 1 && ['stena', 'uzel', 'prvek', 'nabytek', 'text', 'rozvod'].includes(tah.typ) && !(tah.typ === 'rozvod' && vyberVrchol)) {
    const dd = mrizkaPosunu(zamkniOsu(d));
    posunVyber(p, puv, dd);
    bublinaPosunu(Pm, dd, tah);
    naplanujPrekresleni(); return;
  }
  switch (tah.typ) {
    case 'uzel': {
      const u0 = puv.uzly[tah.id];
      const sn = klavesy.shift
        ? prichyt(Pm, { od: u0, osy: true, uzly: false, vyjmi: new Set([tah.id]) })
        : prichyt(Pm, { vyjmi: new Set([tah.id]), steny: false, stredy: true });
      if (klavesy.shift && !prichytavaniZap()) sn.p = V.add(u0, zamkniOsu(V.sub(Pm, u0)));
      p.uzly[tah.id] = { x: sn.p.x, y: sn.p.y };
      nahledPrims = []; znackaPrichyceni(nahledPrims, sn);
      if (klavesy.shift) nahledPrims.push({ t: 'p', pts: [u0, sn.p], s: 'vodit', w: 0.8, d: [4, 4], np: true });
      const dd = V.sub(sn.p, u0);
      bublina(sn.p, `x ${fmtRozmer(sn.p.x)} · y ${fmtRozmer(sn.p.y)}  (Δ ${fmtRozmer(dd.x)}; ${fmtRozmer(dd.y)})`);
      break;
    }
    case 'stena': {
      const w = puv.steny.find(x => x.id === tah.id);
      const A = puv.uzly[w.a], B = puv.uzly[w.b];
      const n = V.perp(V.norm(V.sub(B, A)));
      let v;
      if (klavesy.shift) { v = mrizkaPosunu(zamkniOsu(d)); bublinaPosunu(Pm, v, tah); }
      else {
        let s = V.dot(d, n);
        if (prichytavaniZap()) s = zaokr(s, proj.mrizka >= 5 ? 1 : proj.mrizka);
        v = V.mul(n, s);
        bublina(Pm, 'posun ' + fmtRozmer(Math.abs(s)) + ' ' + jednotkaTxt() + (klavesy.alt ? '  + kopie' : ''));
      }
      p.uzly[w.a] = V.add(A, v); p.uzly[w.b] = V.add(B, v);
      break;
    }
    case 'otvor': {
      const o = p.otvory.find(x => x.id === tah.id);
      const h = stenaPodKurzorem(Pm);
      if (h && h.g.len >= o.sirka + 2) {
        if (o.stena !== h.g.w.id) { o.stena = h.g.w.id; tah.uchop = 0; }
        o.pos = poziceOtvoru(h.g, h.s - tah.uchop, o.sirka);
        const g = h.g, S = g.kotaStrana === 'R' ? -1 : 1;
        bublina(Pm, 'od líce ' + fmtRozmer(o.pos - o.sirka / 2 - V.dot(V.sub(S > 0 ? g.aL : g.aR, g.A), g.d)) + ' · do líce ' + fmtRozmer(V.dot(V.sub(S > 0 ? g.bL : g.bR, g.A), g.d) - o.pos - o.sirka / 2));
      }
      break;
    }
    case 'prvek': {
      const e0 = puv.prvky.find(x => x.id === tah.id), el = p.prvky.find(x => x.id === tah.id);
      const u = umisteniPrvku(V.add(e0, zamkniOsu(d)), el.typ, klavesy.shift, el.id);
      el.x = u.x; el.y = u.y; el.rot = u.kStene ? u.rot : e0.rot;
      nahledPrims = []; if (u.sn) znackaPrichyceni(nahledPrims, u.sn);
      bublinaPosunu(Pm, V.sub(el, e0), tah);
      break;
    }
    case 'nabytek': {
      const n0 = puv.nabytek.find(x => x.id === tah.id), n = p.nabytek.find(x => x.id === tah.id);
      const u = umisteniNabytku(V.add(n0, zamkniOsu(d)), n.typ, n0.rot, klavesy.shift);
      n.x = u.x; n.y = u.y; n.rot = u.rot;
      nahledPrims = []; if (u.sn) znackaPrichyceni(nahledPrims, u.sn);
      bublinaPosunu(Pm, V.sub(n, n0), tah);
      break;
    }
    case 'text': {
      const t0 = puv.texty.find(x => x.id === tah.id), t = p.texty.find(x => x.id === tah.id);
      const dd = mrizkaPosunu(zamkniOsu(d));
      t.x = t0.x + dd.x; t.y = t0.y + dd.y;
      bublinaPosunu(Pm, dd, tah);
      break;
    }
    case 'vrchol': {
      const r = p.rozvody.find(x => x.id === tah.id);
      if (r.auto) { r.auto = false; toast('Trasa převedena na ruční – body teď upravujete přímo.'); }
      const soused = r.body[tah.i - 1] || r.body[tah.i + 1];
      const sn = prichyt(Pm, { od: soused, ortho: true, prvky: true, rozvody: true, uzly: false, vyjmiBod: { id: r.id, i: tah.i } });
      r.body[tah.i] = sn.p;
      nahledPrims = []; znackaPrichyceni(nahledPrims, sn);
      break;
    }
    case 'rozvod': {
      const r0 = puv.rozvody.find(x => x.id === tah.id), r = p.rozvody.find(x => x.id === tah.id);
      const dd = mrizkaPosunu(zamkniOsu(d));
      r.body = r0.body.map(b => V.add(b, dd));
      if (r0.auto) r.cesta = r0.cesta.map(k => k.e ? k : { x: k.x + dd.x, y: k.y + dd.y });
      bublinaPosunu(Pm, dd, tah);
      break;
    }
    case 'kota': case 'kotaT': {
      const K = posledni.koty.find(k => k.key === tah.id);
      if (K && K.setOff) { let off = V.dot(V.sub(Pm, K.P1), K.nn); if (prichytavaniZap()) off = zaokr(off, 5); K.setOff(off); }
      break;
    }
    case 'popisMistnosti': {
      const z = p.mistnosti.find(x => x.id === tah.id), z0 = puv.mistnosti.find(x => x.id === tah.id);
      const dd = zamkniOsu(d);
      if (z && z0) { z.x = z0.x + dd.x; z.y = z0.y + dd.y; }
      break;
    }
    default: break;
  }
  naplanujPrekresleni();
}

function posunVyber(p, puv, d) {
  const uzly = new Set();
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    if (k === 'stena') { const w = puv.steny.find(x => x.id === id); if (w) { uzly.add(w.a); uzly.add(w.b); } }
    if (k === 'uzel') uzly.add(id);
    if (k === 'prvek') { const a = puv.prvky.find(x => x.id === id), b = p.prvky.find(x => x.id === id); if (a && b) { b.x = a.x + d.x; b.y = a.y + d.y; } }
    if (k === 'nabytek') { const a = puv.nabytek.find(x => x.id === id), b = p.nabytek.find(x => x.id === id); if (a && b) { b.x = a.x + d.x; b.y = a.y + d.y; } }
    if (k === 'text') { const a = puv.texty.find(x => x.id === id), b = p.texty.find(x => x.id === id); if (a && b) { b.x = a.x + d.x; b.y = a.y + d.y; } }
    if (k === 'rozvod') {
      const a = puv.rozvody.find(x => x.id === id), b = p.rozvody.find(x => x.id === id);
      if (a && b) { b.body = a.body.map(q => V.add(q, d)); if (a.auto) b.cesta = a.cesta.map(q => (q.e && vyber.has('prvek:' + q.e)) || !q.e ? { x: q.x + d.x, y: q.y + d.y, e: q.e } : q); }
    }
    if (k === 'mistnost') { const a = puv.mistnosti.find(x => x.id === id), b = p.mistnosti.find(x => x.id === id); if (a && b) { b.x = a.x + d.x; b.y = a.y + d.y; } }
  }
  for (const id of uzly) if (puv.uzly[id]) p.uzly[id] = V.add(puv.uzly[id], d);
}

function useckaVObdelniku(a, b, v, R) {
  if (v(a) || v(b)) return true;
  for (let i = 0; i < 4; i++) if (prusecikUsecek(a, b, R[i], R[(i + 1) % 4])) return true;
  return false;
}
function vyberObdelnikem(a, b) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const krizem = b.x < a.x;            // zprava doleva = i protnuté (jako v CADu)
  const v = q => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
  const R = [bod(x0, y0), bod(x1, y0), bod(x1, y1), bod(x0, y1)];
  const zasah = (pts, uzavreny) => {
    if (!krizem) return pts.every(v);
    const n = pts.length;
    for (let i = 0; i < (uzavreny ? n : n - 1); i++) if (useckaVObdelniku(pts[i], pts[(i + 1) % n], v, R)) return true;
    return n === 1 && v(pts[0]);
  };
  const odeber = klavesy.ctrl;
  const zmen = k => { if (odeber) vyber.delete(k); else vyber.add(k); };
  const p = P();
  for (const w of p.steny) if (zasah([p.uzly[w.a], p.uzly[w.b]])) zmen('stena:' + w.id);
  for (const o of p.otvory) { const g = posledni.G.st[o.stena]; if (g && v(bodSteny(g, o.pos, 0)) && !vyber.has('stena:' + o.stena)) zmen('otvor:' + o.id); }
  for (const x of p.prvky) if (v(x)) zmen('prvek:' + x.id);
  for (const x of p.nabytek) { const ob = obalObjektu('nabytek', x.id); if (ob && zasah(ob, true)) zmen('nabytek:' + x.id); }
  for (const x of p.texty) if (v(x)) zmen('text:' + x.id);
  for (const x of p.rozvody) if (zasah(x.body)) zmen('rozvod:' + x.id);
  for (const k of p.koty) if (krizem) { const K = posledni.koty.find(q => q.key === k.id); if (K && (v(K.P1) || v(K.P2))) zmen('kota:' + k.id); }
}

function dokonciTah(e) {
  const t = tah; tah = null;
  nahledPrims = []; bublina(null);
  nastavNapovedu();
  if (t.typ === 'obdelnik') {
    if (t.pohnuto) vyberObdelnikem(t.start, naSvet(e));
    prekresliNahled(); prekresli(); panel();
    return;
  }
  if (t.pohnuto) {
    if (klavesy.alt && lzeKopirovat(t)) {
      // Alt: přesunutý stav se vloží jako kopie, originál se vrátí na místo
      const puvSchranka = schranka;
      if (kopirujVyber()) {
        proj.patra[proj.aktivni] = t.puvodni;
        vlozSchranku({ x: 0, y: 0 });
      }
      schranka = puvSchranka;
      return;
    }
    if (['uzel', 'stena'].includes(t.typ) || vyber.size > 1) normalizuj(P());
    zmena();
  } else if (t.odebrat) { vyber.delete(t.odebrat); vyberVrchol = null; prekresli(); panel(); }
  else { prekresliNahled(); }
}

/* ============================================================
   Mazání, duplikace, schránka, otáčení
   ============================================================ */
function smazVyber() {
  const p = P();
  if (vyberVrchol) {
    const r = p.rozvody.find(x => x.id === vyberVrchol.id);
    if (r && r.body.length > 2) { r.auto = false; r.body.splice(vyberVrchol.i, 1); vyberVrchol = null; zmena(); return; }
  }
  let zmeneno = false;
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    const pryc = (pole) => { const n = p[pole].length; p[pole] = p[pole].filter(x => x.id !== id); if (p[pole].length !== n) zmeneno = true; };
    if (k === 'stena') { pryc('steny'); p.otvory = p.otvory.filter(o => o.stena !== id); }
    if (k === 'uzel') { p.steny = p.steny.filter(w => w.a !== id && w.b !== id); delete p.uzly[id]; zmeneno = true; }
    if (k === 'otvor') pryc('otvory');
    if (k === 'prvek') pryc('prvky');
    if (k === 'nabytek') pryc('nabytek');
    if (k === 'text') pryc('texty');
    if (k === 'rozvod') pryc('rozvody');
    if (k === 'mistnost') pryc('mistnosti');
    if (k === 'kota') { const K = posledni.koty.find(x => x.key === id); if (K && K.smaz) { K.smaz(); zmeneno = true; } }
  }
  vyber.clear(); vyberVrchol = null;
  if (zmeneno) { uklid(p); zmena(); }
}

function kopirujVyber() {
  const p = P();
  const out = { uzly: {}, steny: [], otvory: [], prvky: [], nabytek: [], texty: [], rozvody: [] };
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    if (k === 'stena') {
      const w = stenaDle(p, id); if (!w) continue;
      out.steny.push(w); out.uzly[w.a] = p.uzly[w.a]; out.uzly[w.b] = p.uzly[w.b];
      for (const o of p.otvory) if (o.stena === id) out.otvory.push(o);
    }
    if (k === 'prvek') out.prvky.push(p.prvky.find(x => x.id === id));
    if (k === 'nabytek') out.nabytek.push(p.nabytek.find(x => x.id === id));
    if (k === 'text') out.texty.push(p.texty.find(x => x.id === id));
    if (k === 'rozvod') out.rozvody.push(p.rozvody.find(x => x.id === id));
  }
  const pocet = out.steny.length + out.prvky.length + out.nabytek.length + out.texty.length + out.rozvody.length;
  if (!pocet) return false;
  schranka = JSON.parse(JSON.stringify(out));
  schranka.patro = P().id;
  return true;
}
function vlozSchranku(posun) {
  if (!schranka) return;
  const p = P();
  const s = JSON.parse(JSON.stringify(schranka));
  const d0 = posun != null ? posun : (s.patro === p.id ? 30 : 0);
  const D = typeof d0 === 'number' ? { x: d0, y: d0 } : d0;
  const mapa = {}, mapaSten = {};
  vyber.clear();
  for (const id in s.uzly) mapa[id] = novyUzel(p, { x: s.uzly[id].x + D.x, y: s.uzly[id].y + D.y });
  for (const w of s.steny) { const n = Object.assign({}, w, { id: noveId('w'), a: mapa[w.a], b: mapa[w.b] }); mapaSten[w.id] = n.id; p.steny.push(n); vyber.add('stena:' + n.id); }
  for (const o of s.otvory) p.otvory.push(Object.assign({}, o, { id: noveId('o'), stena: mapaSten[o.stena] }));
  for (const [pole, pf, druh] of [['prvky', 'e', 'prvek'], ['nabytek', 'n', 'nabytek'], ['texty', 't', 'text']]) {
    for (const x of s[pole]) { const n = Object.assign({}, x, { id: noveId(pf), x: x.x + D.x, y: x.y + D.y }); p[pole].push(n); vyber.add(druh + ':' + n.id); }
  }
  for (const r of s.rozvody) { const n = Object.assign({}, r, { id: noveId('r'), body: r.body.map(b => ({ x: b.x + D.x, y: b.y + D.y })), cesta: r.cesta && r.cesta.map(k => ({ x: k.x + D.x, y: k.y + D.y })) }); p.rozvody.push(n); vyber.add('rozvod:' + n.id); }
  normalizuj(p);
  zmena();
}
function otocVyber(uhel) {
  const p = P(); let n = 0;
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    const obj = k === 'prvek' ? p.prvky.find(x => x.id === id) : k === 'nabytek' ? p.nabytek.find(x => x.id === id) : k === 'text' ? p.texty.find(x => x.id === id) : null;
    if (obj) { obj.rot = ((obj.rot || 0) + uhel + 360) % 360; n++; }
  }
  if (n) zmena();
  return n > 0;
}

/* ============================================================
   Klávesnice
   ============================================================ */
const KLAVESY_NASTROJU = { v: 'vyber', w: 'stena', r: 'mistnost', d: 'otvor', k: 'kota', m: 'mereni', i: 'rozvod', e: 'prvek', n: 'nabytek', t: 'text' };
function vPoli(e) { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }
const KLAVESY_MODIF = ['Shift', 'Control', 'Alt', 'Meta'];
function odezvaModifikatoru() {
  aktualizujStav();
  if (tah && posledniUkazatel) pohybTahu(posledniUkazatel, kurzor);
  else if (!tah && nastroj !== 'vyber') pohybNahledu();
}
function upravRozmerVyberu() {
  if (vyber.size !== 1) return false;
  const [k, id] = rozdelKlic([...vyber][0]);
  if (k === 'kota') {
    const el = $(`#vykres [data-k="kotaT"][data-id="${CSS.escape(id)}"]`);
    const r = el ? el.getBoundingClientRect() : null, rs = svg.getBoundingClientRect();
    upravKotu(id, r ? { x: r.left + r.width / 2 - rs.left, y: r.top + r.height / 2 - rs.top } : naObrazovku(kurzor));
    return true;
  }
  if (k === 'stena') { const g = posledni.G.st[id]; if (g) { upravDelkuSteny(g, naObrazovku(bodSteny(g, g.len / 2, 0))); return true; } }
  return false;
}
function zoomStred(k) { const r = svg.getBoundingClientRect(); zoomKolem(r.width / 2, r.height / 2, k); }

document.addEventListener('keydown', e => {
  const drzel = { ...klavesy };
  modifikatory(e);
  if (KLAVESY_MODIF.includes(e.key)) {
    if (e.key === 'Alt') e.preventDefault();          // jinak Alt skočí do nabídky prohlížeče
    if (drzel.shift !== klavesy.shift || drzel.ctrl !== klavesy.ctrl || drzel.alt !== klavesy.alt) odezvaModifikatoru();
    return;
  }
  if (vPoli(e)) return;
  if ($('dialog[open]')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); zpet(); return; }
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); vpred(); return; }
  if (ctrl && k === 'd') { e.preventDefault(); if (kopirujVyber()) vlozSchranku(30); return; }
  if (ctrl && k === 'c') { if (kopirujVyber()) toast('Zkopírováno – vložíte Ctrl+V (i do jiného patra).'); return; }
  if (ctrl && k === 'x') { e.preventDefault(); if (kopirujVyber()) { smazVyber(); toast('Vyjmuto – vložíte Ctrl+V.'); } return; }
  if (ctrl && k === 'v') { e.preventDefault(); vlozSchranku(); return; }
  if (ctrl && k === 's') { e.preventDefault(); ulozSoubor(); return; }
  if (ctrl && k === 'o') { e.preventDefault(); $('#soubor').click(); return; }
  if (ctrl && (k === 'p' || k === 'e')) { e.preventDefault(); otevriExport(); return; }
  if (ctrl && k === 'a') { e.preventDefault(); vyberVse(); return; }
  if (ctrl && (k === '0')) { e.preventDefault(); prizpusobPohled(); return; }
  if (ctrl && (k === '+' || k === '=')) { e.preventDefault(); zoomStred(1.3); return; }
  if (ctrl && k === '-') { e.preventDefault(); zoomStred(1 / 1.3); return; }
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const sx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, sy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!vyber.size) {                       // bez výběru šipky posouvají plochu
      const krok = e.shiftKey ? 240 : 80;
      pohled.tx -= sx * krok; pohled.ty -= sy * krok; nastavPohled();
      return;
    }
    const krok = ctrl ? 1 : (proj.mrizka || 10) * (e.shiftKey ? 10 : 1);
    const d = { x: sx * krok, y: sy * krok };
    const p = P();
    const jenOtvory = [...vyber].every(s => s.startsWith('otvor:'));
    if (jenOtvory) {
      for (const s of vyber) { const o = p.otvory.find(x => x.id === rozdelKlic(s)[1]); const g = posledni.G.st[o.stena]; if (g) o.pos += V.dot(d, g.d); }
      uklid(p);
    } else { posunVyber(p, JSON.parse(JSON.stringify(p)), d); normalizuj(p); }
    zmena(); return;
  }
  if (ctrl) return;
  if (e.key === ' ') { klavesy.mezera = true; plocha.classList.add('kurzor-ruka'); e.preventDefault(); return; }
  if (kresleni && (kresleni.typ === 'stena' || kresleni.typ === 'rozvod') && /^[0-9]$/.test(e.key)) { e.preventDefault(); zadejDelku(e.key); return; }
  if (kresleni && kresleni.typ === 'mistnost' && !kresleni.stisk && /^[0-9]$/.test(e.key)) { e.preventDefault(); zadejRozmerMistnosti(e.key); return; }
  if (e.key === 'Escape') {
    if (kresleni) { if (kresleni.typ === 'rozvod') { kresleni = null; } ukonciKresleni(); prekresli(); return; }
    if (tah) { if (tah.pohnuto) obnovZHistorie(); tah = null; nastavNapovedu(); return; }
    if (vyber.size) { vyber.clear(); vyberVrchol = null; prekresli(); panel(); return; }
    if (nastroj !== 'vyber') nastavNastroj('vyber');
    return;
  }
  if (e.key === 'Enter') {
    if (kresleni && kresleni.typ === 'mereni') { kresleni.hotovo = true; pohybNahledu(); return; }
    if (kresleni && kresleni.typ === 'mistnost' && !kresleni.stisk) { zadejRozmerMistnosti(''); return; }
    if (kresleni) { ukonciKresleni(); prekresli(); return; }
    if (upravRozmerVyberu()) e.preventDefault();
    return;
  }
  if (e.key === 'Backspace' && kresleni) { e.preventDefault(); krokZpetKresleni(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); smazVyber(); return; }
  if (e.key === '+' || e.key === '=') { zoomStred(1.3); return; }
  if (e.key === '-' || e.key === '_') { zoomStred(1 / 1.3); return; }
  if (e.key === '0' || e.key === 'Home') { prizpusobPohled(); return; }
  if (k === 'q') { if (!otocVyber(e.shiftKey ? -90 : 90)) volby.rot = (volby.rot + (e.shiftKey ? 270 : 90)) % 360; pohybNahledu(); return; }
  if (k === 'b') { window.PUDPOHLEDY.otevri(); return; }
  if (k === 's') { prepniPrichytavani(); pohybNahledu(); return; }
  if (k === 'a' && nastroj === 'rozvod') { prepniVeStenach(); return; }
  if (k === 'f') {
    if (e.shiftKey) { pohledNaVyber(); return; }
    const o = otvorVeVyberu();
    if (o) { o.strana = -(o.strana || 1); zmena(); } else prizpusobPohled();
    return;
  }
  if (k === 'g') { const o = otvorVeVyberu(); if (o) { o.zrcadlo = !o.zrcadlo; zmena(); } return; }
  if (KLAVESY_NASTROJU[k]) { nastavNastroj(KLAVESY_NASTROJU[k]); return; }
});
document.addEventListener('keyup', e => {
  const drzel = { ...klavesy };
  modifikatory(e);
  if (e.key === ' ') { klavesy.mezera = false; plocha.classList.remove('kurzor-ruka'); }
  if (drzel.shift !== klavesy.shift || drzel.ctrl !== klavesy.ctrl || drzel.alt !== klavesy.alt) odezvaModifikatoru();
});
window.addEventListener('blur', () => { klavesy = { shift: false, alt: false, ctrl: false, mezera: false }; plocha.classList.remove('kurzor-ruka'); aktualizujStav(); });
function otvorVeVyberu() {
  if (vyber.size !== 1) return null;
  const [k, id] = rozdelKlic([...vyber][0]);
  return k === 'otvor' ? P().otvory.find(x => x.id === id) : null;
}
function vyberVse() {
  const p = P();
  vyber = new Set([
    ...p.steny.map(x => 'stena:' + x.id), ...p.prvky.map(x => 'prvek:' + x.id), ...p.nabytek.map(x => 'nabytek:' + x.id),
    ...p.texty.map(x => 'text:' + x.id), ...p.rozvody.map(x => 'rozvod:' + x.id),
  ]);
  prekresli(); panel();
}

/* ============================================================
   Panel vlastností
   ============================================================ */
function otevriPanel() { $('#panel').classList.add('otevreny'); }
const fmtVstup = cm => fmtCislo(zCm(cm), proj.jednotky === 'm' ? 3 : proj.jednotky === 'mm' ? 0 : 2);

function pridejHtml(el, html) { el.insertAdjacentHTML('beforeend', html); return el.lastElementChild; }
function poleCislo(el, popis, cm, nastav, o) {
  o = o || {};
  const jed = o.jednotka != null ? o.jednotka : jednotkaTxt();
  const hod = cm == null ? '' : (o.jednotka != null ? fmtCislo(cm, 2) : fmtVstup(cm));
  const lab = pridejHtml(el, `<label class="pole"><span>${popis}</span><span class="jed"><input type="text" inputmode="decimal" value="${hod}" placeholder="${o.placeholder || ''}"${o.jenCteni ? ' readonly' : ''}><i>${jed}</i></span></label>`);
  const inp = lab.querySelector('input');
  if (o.list) inp.setAttribute('list', o.list);
  inp.addEventListener('change', () => {
    if (inp.value.trim() === '' && o.prazdne) { o.prazdne(); zmena(); return; }
    const v = parseCislo(inp.value);
    if (!Number.isFinite(v)) { inp.value = hod; return; }
    nastav(o.jednotka != null ? v : naCm(v));
    zmena();
  });
  return inp;
}
function poleText(el, popis, hodnota, nastav, o) {
  o = o || {};
  const lab = pridejHtml(el, `<label class="pole${o.cele ? ' cele' : ''}"><span>${popis}</span>${o.area ? '<textarea rows="2"></textarea>' : '<input type="text">'}</label>`);
  const inp = lab.querySelector('input,textarea');
  inp.value = hodnota || '';
  if (o.list) inp.setAttribute('list', o.list);
  inp.addEventListener('change', () => { nastav(inp.value); zmena(); });
  return inp;
}
function poleVyber(el, popis, hodnota, moznosti, nastav) {
  const lab = pridejHtml(el, `<label class="pole"><span>${popis}</span><select>${moznosti.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(hodnota) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`);
  const s = lab.querySelector('select');
  s.addEventListener('change', () => { nastav(s.value); zmena(); });
  return s;
}
function poleZatrh(el, popis, hodnota, nastav) {
  const lab = pridejHtml(el, `<label class="pole"><span>${popis}</span><input type="checkbox"${hodnota ? ' checked' : ''}></label>`);
  const c = lab.querySelector('input');
  c.addEventListener('change', () => { nastav(c.checked); zmena(); });
}
function tlacitka(el, seznam) {
  const box = pridejHtml(el, '<div class="tlacitka"></div>');
  for (const [txt, fn, trida] of seznam) {
    const b = document.createElement('button');
    b.className = 'tl' + (trida ? ' ' + trida : ''); b.innerHTML = txt;
    b.onclick = fn; box.appendChild(b);
  }
}

/* ============================================================
   Souhrn výpočtů pro aktuální stav (okruhy, topení, kontrola)
   ============================================================ */
let pamet = { klic: null };
const E = () => window.ElektroJadro;
function souhrn() {
  const k = historie.zas[historie.ukaz];
  if (pamet.klic !== k) pamet = { klic: k };
  const m = pamet;
  return {
    get okruhy() { return m.o || (m.o = W.okruhy(proj)); },
    get teplo() { return m.t || (m.t = W.teplo(proj)); },
    get kontrola() { return m.k || (m.k = W.kontrola(proj)); },
  };
}
let casKontroly = null;
function naplanujKontrolu() {
  clearTimeout(casKontroly);
  casKontroly = setTimeout(() => {
    const N = souhrn().kontrola, vaz = N.filter(n => n.u !== 'tip').length, el = $('#pocetNalezu');
    el.hidden = !vaz; el.textContent = vaz; el.classList.toggle('chyba', N.some(n => n.u === 'chyba'));
    $('#btnKontrola').title = 'Kontrola návrhu: ' + (vaz ? 'k řešení ' + vaz : 'bez závad');
  }, 250);
}

/* ============================================================
   Profese – které vrstvy ukazuje výkres dané profese
   ============================================================ */
const PROFESE = {
  vse:     { nazev: '👁 Vše', site: Object.keys(SKUPINY_ROZVODU) },
  stavba:  { nazev: '🏗️ Stavba', site: [] },
  elektro: { nazev: '⚡ Elektro', site: ['elektro'] },
  slabo:   { nazev: '📶 Slaboproud', site: ['slabo'] },
  voda:    { nazev: '💧 Voda a odpad', site: ['voda', 'odpad'] },
  topeni:  { nazev: '♨️ Topení', site: ['topeni'] },
  plyn:    { nazev: '🔥 Plyn', site: ['plyn'] },
  vzt:     { nazev: '🌀 Vzduchotechnika', site: ['vzt'] },
};
const jmenoProfese = id => PROFESE[id].nazev.replace(/^\S+\s/, '');
function vrstvyProfese(id, vr) {
  const v = Object.assign({}, vr), stavba = id === 'vse' || id === 'stavba';
  for (const k in SKUPINY_ROZVODU) v[k] = PROFESE[id].site.includes(k);
  v.prvky = id !== 'stavba'; v.nabytek = v.mistnosti = v.texty = v.kotyCelk = v.kotyVlastni = true;
  v.ztlumit = !stavba; v.kotySten = v.kotyVnitrni = v.popisyOtvoru = stavba;
  return v;
}
function nastavProfesi(id) { proj.vrstvy = vrstvyProfese(id, proj.vrstvy); proj.profese = id; vykresliPatra(); zmena(); }
/* Má profese v patře co ukázat? */
function maProfesi(p, id) {
  if (id === 'stavba') return p.steny.length > 0;
  return p.rozvody.some(r => TYPY_ROZVODU[r.typ] && PROFESE[id].site.includes(TYPY_ROZVODU[r.typ].skup)) || p.prvky.some(e => PRVKY[e.typ] && PROFESE[id].site.includes(PRVKY[e.typ].kat));
}

/* ============================================================
   Katalog značek, vybavení, otvorů a sítí
   ============================================================ */
function ikonaTvaru(tvary, barva, w, h) {
  const b = boxBodu([].concat(...tvary.filter(t => t.pts).map(t => t.pts))), ok = Math.max(b[2] - b[0], b[3] - b[1]) * 0.06 + 1;
  const o = { px: Math.max((b[2] - b[0]) / w, (b[3] - b[1]) / h) * 1.15, barva: k => (!k || k === 'none' ? 'none' : k === 'pruhl' ? 'transparent' : 'currentColor'), tisk: true };
  const pr = tvary.map(t => t.text ? { t: 't', x: t.x, y: t.y, txt: t.text, sw: t.vel, f: 'b', b: true } : { t: 'p', pts: t.pts, z: t.z, s: 'b', f: t.f === 'b' || t.f === 's' ? 'b' : null, w: Math.min(1.4, t.w || 1.2), d: t.d });
  return `<svg viewBox="${r2(b[0] - ok)} ${r2(b[1] - ok)} ${r2(b[2] - b[0] + 2 * ok)} ${r2(b[3] - b[1] + 2 * ok)}" style="color:${barva}" aria-hidden="true">${doSvg(pr, o)}</svg>`;
}
let hledaniKatalogu = '';
const KATALOGY = {
  prvek: {
    skupiny: () => Object.entries(KAT_PRVKU).map(([k, d]) => [k, d.nazev]), skup: 'prvekKat', typ: 'prvekTyp', kat: k => PRVKY[k].kat, vse: PRVKY,
    ikona: k => ikonaTvaru(tvaryPrvku({ typ: k, rot: 0, delka: 60 }), KAT_PRVKU[PRVKY[k].kat].barva, 40, 34),
  },
  nabytek: {
    skupiny: () => Object.entries(SKUPINY_NABYTKU), skup: 'nabytekSk', typ: 'nabytekTyp', kat: k => NABYTEK[k].sk, vse: NABYTEK,
    ikona: k => ikonaTvaru(tvaryNabytku({ typ: k, w: NABYTEK[k].w, h: NABYTEK[k].h, rot: 0 }), 'var(--text)', 40, 34),
  },
};
function dlazkyKatalogu() {
  const K = KATALOGY[nastroj], q = W.bezDia(hledaniKatalogu).trim();
  const klice = Object.keys(K.vse).filter(k => (q ? W.bezDia(K.vse[k].nazev).includes(q) : K.kat(k) === volby[K.skup]));
  return klice.length ? `<div class="dlazky">${klice.map(k => `<button class="dlazka${volby[K.typ] === k ? ' aktivni' : ''}" data-dl="${k}" title="${esc(K.vse[k].nazev)}">${K.ikona(k)}<span>${esc(K.vse[k].nazev)}</span></button>`).join('')}</div>` : '<p class="info">Nic takového tu není.</p>';
}
/* Katalog si bere místo vedle plochy; výkres přitom zůstane na obrazovce tam, kde byl. */
function katalog() {
  const a = plocha.getBoundingClientRect(), cely = jeCely();
  obsahKatalogu();
  const b = plocha.getBoundingClientRect();
  if (cely && b.width < a.width && celyVykres.x0 * pohled.z + pohled.tx + a.left - b.left < 0) return prizpusobPohled();
  if (a.left !== b.left || a.top !== b.top) { pohled.tx += a.left - b.left; pohled.ty += a.top - b.top; nastavPohled(); }
}
function obsahKatalogu() {
  const el = $('#katalog'), K = KATALOGY[nastroj];
  el.hidden = volby.katalogSkryt || !(K || nastroj === 'otvor' || nastroj === 'rozvod');
  if (el.hidden) { el.innerHTML = ''; return; }
  const zavri = '<button class="tl" data-katzavri title="Skrýt katalog">✕</button>';
  if (K) {
    el.innerHTML = `<div class="kat-hlava"><input type="search" placeholder="Hledat…" aria-label="Hledat v katalogu" value="${esc(hledaniKatalogu)}">${zavri}</div>` +
      `<div class="kat-skup">${K.skupiny().map(([k, t]) => `<button class="cip${volby[K.skup] === k && !hledaniKatalogu ? ' aktivni' : ''}" data-dsk="${k}">${t}</button>`).join('')}</div><div class="kat-telo">${dlazkyKatalogu()}</div>`;
    el.querySelector('input').oninput = e => { hledaniKatalogu = e.target.value; el.querySelector('.kat-telo').innerHTML = dlazkyKatalogu(); };
  } else if (nastroj === 'otvor') {
    el.innerHTML = `<div class="kat-hlava"><b style="flex:1">Dveře a okna</b>${zavri}</div><div class="kat-telo"><div class="dlazky">` +
      Object.entries(TYPY_OTVORU).map(([k, d]) => `<button class="dlazka${volby.otvorTyp === k ? ' aktivni' : ''}" data-otvor="${k}"><span class="ik">${d.ik}</span><span>${d.nazev}</span></button>`).join('') + '</div></div>';
  } else {
    let skup = '', h = '';
    for (const k in TYPY_ROZVODU) {
      const d = TYPY_ROZVODU[k];
      if (d.skup !== skup) { skup = d.skup; h += `<div class="kat-nadpis">${SKUPINY_ROZVODU[skup]}</div>`; }
      h += `<button class="radek-site${volby.rozvodTyp === k ? ' aktivni' : ''}" data-rozvod="${k}"><span class="vz" style="border-color:${d.barva};${d.dash ? 'border-top-style:dashed' : ''}"></span>${d.nazev}<small>${esc(d.dim)}</small></button>`;
    }
    el.innerHTML = `<div class="kat-hlava"><b style="flex:1">Sítě</b>${zavri}</div><div class="kat-telo">${h}</div>`;
  }
}
$('#katalog').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const K = KATALOGY[nastroj], d = b.dataset;
  if ('katzavri' in d) { volby.katalogSkryt = true; ulozOvladani(); lištaVoleb(); return; }
  if (d.dsk) { hledaniKatalogu = ''; volby[K.skup] = d.dsk; volby[K.typ] = Object.keys(K.vse).find(k => K.kat(k) === d.dsk); volby.prvekZ = null; }
  if (d.dl) { volby[K.typ] = d.dl; volby[K.skup] = K.kat(d.dl); volby.prvekZ = null; }
  if (d.otvor) { const t = TYPY_OTVORU[d.otvor]; volby.otvorTyp = d.otvor; volby.otvorSirka = t.sirka; volby.otvorVyska = t.vyska; volby.otvorParapet = t.parapet; }
  if (d.rozvod) { volby.rozvodTyp = d.rozvod; if (kresleni && kresleni.typ === 'rozvod') kresleni.rtyp = d.rozvod; }
  const posun = $('#katalog .kat-telo') ? $('#katalog .kat-telo').scrollTop : 0;
  lištaVoleb();
  if (!d.dsk && $('#katalog .kat-telo')) $('#katalog .kat-telo').scrollTop = posun;
});

/* ============================================================
   Panel vpravo – záložky
   ============================================================ */
const ZALOZKY = { vlastnosti: 'Vlastnosti', vrstvy: 'Vrstvy', okruhy: 'Okruhy', kontrola: 'Kontrola' };
let zalozka = 'vlastnosti', klicVyberu = '', vybranyOkruh = null, filtrKontroly = '';
/* Změní výběr, ale nechá otevřenou současnou záložku (skok z kontroly nebo okruhů). */
function vyberPotichu(klice) { vyber = new Set(klice); vyberVrchol = null; klicVyberu = [...vyber].join('|'); }
function ukazZalozku(z) { zalozka = z; klicVyberu = [...vyber].join('|'); otevriPanel(); panel(); $('#panelTelo').scrollTop = 0; }
$('#zalozkyPanelu').addEventListener('click', e => { const b = e.target.closest('[data-zal]'); if (b) ukazZalozku(b.dataset.zal); });
function panel() {
  const kv = [...vyber].join('|');
  if (kv !== klicVyberu) { klicVyberu = kv; if (kv) zalozka = 'vlastnosti'; }
  $('#zalozkyPanelu').innerHTML = Object.entries(ZALOZKY).map(([k, t]) => `<button role="tab" data-zal="${k}" aria-selected="${k === zalozka}">${t}</button>`).join('');
  const el = $('#panelTelo');
  // po překreslení vrátit kurzor do pole, ve kterém uživatel byl
  const pole = Array.from(el.querySelectorAll('input,select,textarea'));
  const fokus = pole.indexOf(document.activeElement);
  const scroll = el.scrollTop;
  el.innerHTML = '';
  ({ vrstvy: panelVrstvy, okruhy: panelOkruhy, kontrola: panelKontrola }[zalozka] || vyplnPanel)(el);
  el.scrollTop = scroll;
  if (fokus >= 0) { const nove = el.querySelectorAll('input,select,textarea')[fokus]; if (nove) nove.focus(); }
}

function panelVrstvy(el) {
  const p = P(), vr = proj.vrstvy;
  pridejHtml(el, '<h3>🗂️ Co je vidět</h3>');
  const pr = pridejHtml(el, `<div class="pruhy-tlac">${Object.entries(PROFESE).map(([k, d]) => `<button class="cip${proj.profese === k ? ' aktivni' : ''}" data-prof="${k}">${d.nazev}</button>`).join('')}</div>`);
  pr.onclick = e => { const b = e.target.closest('[data-prof]'); if (b) nastavProfesi(b.dataset.prof); };
  const skupina = (nadpis, seznam) => {
    pridejHtml(el, `<h4>${nadpis}</h4>`);
    const box = pridejHtml(el, '<div class="vrstvy"></div>');
    for (const [k, t, b] of seznam) {
      const l = pridejHtml(box, `<label><input type="checkbox"${vr[k] ? ' checked' : ''}>${b ? `<span class="vz" style="border-color:${b}"></span>` : ''}${t}</label>`);
      l.querySelector('input').onchange = e => { vr[k] = e.target.checked; proj.profese = ''; vykresliPatra(); zmena(); };
    }
  };
  skupina('Stavba', [['mistnosti', 'Místnosti a plochy'], ['nabytek', 'Vybavení'], ['ztlumit', 'Vybavení šedě'], ['popisyOtvoru', 'Rozměry otvorů'], ['texty', 'Popisky']]);
  skupina('Kóty', [['kotySten', 'Kóty stěn a otvorů'], ['kotyVnitrni', 'Kóty vnitřních stěn'], ['kotyCelk', 'Celkové kóty'], ['kotyVlastni', 'Vlastní kóty']]);
  skupina('Instalace', [['prvky', 'Prvky (zásuvky, výtoky…)']].concat(Object.keys(SKUPINY_ROZVODU).map(k => [k, SKUPINY_ROZVODU[k], Object.values(TYPY_ROZVODU).find(x => x.skup === k).barva])));
  skupina('Podklad', [['mrizka', 'Mřížka'], ['duch', 'Patro pod jako podklad'], ['podklad', 'Podložený obrázek']]);
  const skryte = Object.keys(p.skryteKoty).length;
  if (skryte) {
    pridejHtml(el, `<h4>Skryté kóty</h4><p class="info">${skryte} automatických kót je skrytých.</p>`);
    tlacitka(el, [['↺ Zobrazit všechny', () => { p.skryteKoty = {}; zmena(); }]]);
  }
  if (p.podklad) {
    pridejHtml(el, '<h4>Podložený obrázek</h4>');
    poleCislo(el, 'Vlevo (x)', p.podklad.x, v => { p.podklad.x = v; });
    poleCislo(el, 'Nahoře (y)', p.podklad.y, v => { p.podklad.y = v; });
    poleCislo(el, 'Šířka', p.podklad.w, v => { if (v > 1) { const k = v / p.podklad.w; p.podklad.w = v; p.podklad.h *= k; } });
    poleCislo(el, 'Průhlednost', Math.round((p.podklad.op != null ? p.podklad.op : 0.45) * 100), v => { p.podklad.op = cl(v, 5, 100) / 100; }, { jednotka: '%' });
    tlacitka(el, [['📏 Nastavit měřítko', zacniKalibraci], ['✖ Odebrat', () => { p.podklad = null; zmena(); }, 'nebezpecne']]);
  }
}

/* ---------- okruhy ---------- */
const IK_STAVU = { ok: '✔', var: '⚠', chyba: '✖', info: 'ℹ' };
function vyberOkruh(ozn) {
  const o = souhrn().okruhy.seznam.find(x => x.ozn === ozn); if (!o) return;
  const vse = o.prvky.map(x => ({ pi: x.pi, k: 'prvek:' + x.e.id })).concat(o.trasy.map(x => ({ pi: x.pi, k: 'rozvod:' + x.r.id })));
  if (vse.length && !vse.some(x => x.pi === proj.aktivni)) { proj.aktivni = vse[0].pi; vykresliPatra(); }
  vyberPotichu(vse.filter(x => x.pi === proj.aktivni).map(x => x.k));
}
function prejmenujOkruh(stare, nove) {
  nove = String(nove || '').trim(); if (!nove || nove === stare) return;
  for (const p of proj.patra) {
    p.prvky.forEach(e => { if (e.okruh === stare) e.okruh = nove; });
    p.rozvody.forEach(r => { if (r.okruh === stare) r.okruh = nove; if (r.popis === stare) r.popis = nove; });
  }
  if (proj.okruhy[stare]) { proj.okruhy[nove] = Object.assign(proj.okruhy[nove] || {}, proj.okruhy[stare]); delete proj.okruhy[stare]; }
  vybranyOkruh = nove;
}
function panelOkruhy(el) {
  const O = souhrn().okruhy;
  pridejHtml(el, '<h3>⚡ Elektrické okruhy</h3>');
  tlacitka(el, [['🪄 Zařadit prvky', () => automat('okruhy')], ['〰️ Propojit', () => automat('propojit')], ['📋 Rozvaděč', () => ukazVykaz('elektro')]]);
  if (!O.seznam.length) { pridejHtml(el, '<p class="info" style="margin-top:12px">Zatím tu žádný okruh není. Vložte zásuvky, vypínače a světla a zařaďte je do okruhů tlačítkem nahoře, nebo prvku napište označení okruhu (např. Z1) ve Vlastnostech.</p>'); return; }
  const box = pridejHtml(el, '<div style="margin-top:10px"></div>');
  for (const o of O.seznam) {
    const r = o.rozbor;
    const b = pridejHtml(box, `<button class="okr ${r.stav}${vybranyOkruh === o.ozn ? ' aktivni' : ''}"><b>${esc(o.ozn)}</b><span>${o.el.ch}${o.el.In} · ${o.kabel}</span><span>${fmtM(o.delka)}</span><small>${[o.kdeText, o.faze, r.rcd ? (r.rcd.rcbo ? 'RCBO' : r.rcd.nazev) : 'bez chrániče'].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join(' · ')} · <span>úbytek</span> ${fmtCislo(r.duCelk, 1)} %</small></button>`);
    b.onclick = () => { if (vybranyOkruh === o.ozn) { vybranyOkruh = null; vyberPotichu([]); } else { vybranyOkruh = o.ozn; vyberOkruh(o.ozn); } prekresli(); panel(); };
    if (vybranyOkruh === o.ozn) detailOkruhu(box, o);
  }
  const sit = E().normSit(proj.sit), S = (k, v) => { proj.sit = Object.assign({}, sit, { [k]: v }); };
  const det = pridejHtml(el, `<details class="sbal"${panelOkruhy.sit ? ' open' : ''}><summary>Přívod a hlavní jistič</summary></details>`);
  det.ontoggle = () => { panelOkruhy.sit = det.open; };
  poleVyber(det, 'Hlavní jistič', sit.hlIn, E().JISTICE.map(v => [v, v + ' A']), v => S('hlIn', +v));
  poleVyber(det, 'Charakteristika', sit.hlChar, E().CHAR.map(v => [v, v]), v => S('hlChar', v));
  poleCislo(det, 'Délka přívodu', sit.privodDelka, v => S('privodDelka', v), { jednotka: 'm' });
  poleVyber(det, 'Průřez přívodu', sit.privodS, E().PRUREZY.map(v => [v, fmtCislo(v, 1) + ' mm²']), v => S('privodS', +v));
  poleCislo(det, 'Impedance sítě Ze', sit.Ze, v => S('Ze', v), { jednotka: 'Ω' });
  for (const k of E().kontrolaSit(O.pel, O.sd)) pridejHtml(det, `<p class="info" style="margin:4px 0">${IK_STAVU[k.u]} ${esc(k.t)}</p>`);
  pridejHtml(el, '<p class="info" style="margin-top:12px">Výpočet je orientační. Zapojení a revizi musí udělat elektrikář.</p>');
}
function detailOkruhu(box, o) {
  const el = pridejHtml(box, '<div style="padding:4px 2px 12px"></div>'), J = E(), x = o.el;
  const S = (k, v) => { proj.okruhy[o.ozn] = Object.assign({}, proj.okruhy[o.ozn], { [k]: v }); };
  poleText(el, 'Označení', o.ozn, v => prejmenujOkruh(o.ozn, v));
  poleText(el, 'Název okruhu', (proj.okruhy[o.ozn] || {}).nazev || '', v => S('nazev', v || undefined));
  poleVyber(el, 'Druh', x.druh, Object.entries(J.DRUHY).map(([k, d]) => [k, d.nazev]), v => { const s = proj.okruhy[o.ozn] || {}; proj.okruhy[o.ozn] = { druh: v, rcd: s.rcd, nazev: s.nazev, uloz: s.uloz }; });
  poleVyber(el, 'Jistič', x.In, J.JISTICE.map(v => [v, v + ' A']), v => S('In', +v));
  poleVyber(el, 'Charakteristika', x.ch, J.CHAR.map(v => [v, v]), v => S('ch', v));
  poleVyber(el, 'Průřez', x.S, J.PRUREZY.map(v => [v, fmtCislo(v, 1) + ' mm²']), v => S('S', +v));
  poleVyber(el, 'Chránič 30 mA', x.rcd, [['', 'bez chrániče'], ['FI1', 'FI1'], ['FI2', 'FI2'], ['FI3', 'FI3'], ['FI4', 'FI4'], ['rcbo', 'vlastní (RCBO)']], v => S('rcd', v));
  if (!J.trojfaz(x)) poleVyber(el, 'Fáze', x.faze, [['auto', 'automaticky (' + o.faze + ')'], ['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3']], v => S('faze', v));
  poleCislo(el, 'Příkon', x.P, v => S('P', Math.max(0, v)), { jednotka: 'W' });
  poleVyber(el, 'Uložení', x.uloz, J.ULOZENI.map(u => [u.id, u.nazev]), v => S('uloz', v));
  pridejHtml(el, `<p class="info" style="margin:6px 0">${o.vyvody ? `<span>Zásuvek</span> <b>${o.vyvody}</b> · ` : ''}${o.svetla ? `<span>Svítidel</span> <b>${o.svetla}</b> · ` : ''}<span>Nejdelší cesta</span> <b>${fmtM(o.delkaVypoctu)}</b> · <span>kabelu celkem</span> <b>${fmtM(o.delka)}</b></p>` +
    o.rozbor.body.map(k => `<p class="info" style="margin:3px 0">${IK_STAVU[k.u]} ${esc(k.t)}</p>`).join('') + (o.nepripojene.length ? `<p class="info" style="margin:3px 0">⚠ Nepropojeno s rozvaděčem: ${o.nepripojene.length} z ${o.prvky.length} prvků.</p>` : ''));
  tlacitka(el, [
    ['〰️ Propojit', () => { let n = 0; proj.patra.forEach((_, pi) => { n += W.propojOkruh(proj, pi, o.ozn); }); if (!n) return chybiRozvadec(); vyberPotichu([]); zmena(); vyberOkruh(o.ozn); prekresli(); }],
    ['📐 Navrhnout průřez', () => { const v = J.navrhni(souhrn().okruhy.pel, o.el, souhrn().okruhy.sd); if (!v) return toast('Vhodný průřez se nenašel – zkraťte trasu nebo okruh rozdělte.', true); S('In', v.In); S('S', v.S); zmena(); toast(`Okruh ${o.ozn}: jistič ${v.In} A, průřez ${fmtCislo(v.S, 1)} mm².`); }],
    ['✖ Zrušit okruh', () => { for (const p of proj.patra) { p.prvky.forEach(e => { if (e.okruh === o.ozn) e.okruh = ''; }); p.rozvody = p.rozvody.filter(r => !(r.gen && r.okruh === o.ozn)); p.rozvody.forEach(r => { if (r.okruh === o.ozn) r.okruh = ''; }); } delete proj.okruhy[o.ozn]; vybranyOkruh = null; vyberPotichu([]); zmena(); }, 'nebezpecne'],
  ]);
}

/* ---------- kontrola ---------- */
function panelKontrola(el) {
  const N = souhrn().kontrola, obory = [...new Set(N.map(n => n.obor))];
  if (filtrKontroly && !obory.includes(filtrKontroly)) filtrKontroly = '';
  pridejHtml(el, '<h3>✅ Kontrola návrhu</h3>');
  if (!N.length) { pridejHtml(el, '<p class="info">Nenašla se žádná závada.</p>'); }
  else {
    const c = pridejHtml(el, `<div class="pruhy-tlac">${[''].concat(obory).map(o => `<button class="cip${filtrKontroly === o ? ' aktivni' : ''}" data-obor="${esc(o)}">${o ? esc(o) : 'Vše'} ${o ? N.filter(n => n.obor === o).length : N.length}</button>`).join('')}</div>`);
    c.onclick = e => { const b = e.target.closest('[data-obor]'); if (b) { filtrKontroly = b.dataset.obor; panel(); } };
    for (const n of N) {
      if (filtrKontroly && n.obor !== filtrKontroly) continue;
      const b = pridejHtml(el, `<button class="nalez ${n.u}"><span>${{ chyba: '✖', var: '⚠', tip: '💡' }[n.u]}</span><span>${n.okr ? `<b>${esc(n.okr)}</b> – ` : ''}<span>${esc(n.text)}</span><small>${esc(n.obor)}${n.patro ? ' · ' + esc(n.patro) : ''}</small></span></button>`);
      b.onclick = () => prejdiNa(n);
    }
  }
  pridejHtml(el, '<p class="info" style="margin-top:10px">Kontrola hlídá časté chyby, projekt od odborníka nenahrazuje.</p>');
}
function prejdiNa(n) {
  if (proj.patra[n.pi] && n.pi !== proj.aktivni) { proj.aktivni = n.pi; vykresliPatra(); prekresli(); }
  let cil = n.cil;
  if (cil && cil.startsWith('mistnost:')) { const z = zaznamMistnosti(cil.slice(9), true); cil = z ? 'mistnost:' + z.id : null; }
  vyberPotichu(cil ? [cil] : []);
  if (n.bod) {
    const r = svg.getBoundingClientRect();
    pohled.z = Math.max(pohled.z, 1.1);
    pohled.tx = r.width / 2 - n.bod.x * pohled.z; pohled.ty = r.height / 2 - n.bod.y * pohled.z;
  }
  prekresli(); panel();
}

/* ============================================================
   Automatické osazení a propojení
   ============================================================ */
function chybiRozvadec() {
  volby.prvekKat = 'elektro'; volby.prvekTyp = 'rozvadec'; volby.katalogSkryt = false; nastavNastroj('prvek');
  toast('Nejdřív umístěte rozvaděč – je připravený v katalogu, stačí kliknout ke stěně.', true);
}
const JMENA_SITI = { sv: 'Studená voda', tv: 'Teplá voda', odpad: 'Odpady', slabo: 'Data a televize', plyn: 'Plyn', topeni: 'Topení' };
function automat(a) {
  const pi = proj.aktivni, p = P();
  if (kresleni) ukonciKresleni();
  if (a === 'osadit') {
    if (!posledni.G.mistnosti.length) return toast('Nejdřív nakreslete aspoň jednu uzavřenou místnost.', true);
    let n = 0;
    for (const m of posledni.G.mistnosti) n += W.osadMistnost(proj, pi, m.klic).length;
    if (!n) return toast('Místnosti už světla, vypínače, zásuvky i radiátory mají.');
    W.navrhniOkruhy(proj, pi); vyber.clear(); zmena();
    return toast(`Přidáno prvků: ${n}. Elektrické jsou zařazené do okruhů.`);
  }
  if (a === 'okruhy') {
    const n = W.navrhniOkruhy(proj, pi);
    zmena(); ukazZalozku('okruhy');
    return toast(n ? `Zařazeno do okruhů: ${n}.` : 'Všechny zásuvky, vypínače a světla už okruh mají.');
  }
  if (a === 'propojit') {
    if (!proj.patra.some(q => q.prvky.some(e => e.typ === 'rozvadec'))) return chybiRozvadec();
    const ozn = [...new Set(p.prvky.filter(e => e.okruh && e.typ !== 'rozvadec').map(e => e.okruh))];
    if (!ozn.length) return toast('Žádný prvek zatím nemá okruh – nejdřív prvky rozdělte do okruhů.', true);
    let n = 0; for (const o of ozn) n += W.propojOkruh(proj, pi, o);
    vyber.clear(); zmena();
    return toast(`Propojeno okruhů: ${ozn.length}, tras: ${n}.`);
  }
  if (a === 'smazat') {
    const n = p.rozvody.length; p.rozvody = p.rozvody.filter(r => !r.gen);
    vyber.clear(); zmena();
    return toast(`Smazáno automatických tras: ${n - p.rozvody.length}.`);
  }
  let v = null;
  for (const t of a === 'topeni' ? ['top_p', 'top_z'] : [a]) v = W.propojSit(proj, pi, t);
  if (!v.n) return toast(JMENA_SITI[a] + ' – ' + v.duvod.toLowerCase() + (v.chybi ? ': ' + v.chybi.join(' / ') : ''), true);
  proj.vrstvy[TYPY_ROZVODU[a === 'topeni' ? 'top_p' : a].skup] = true;
  vyber.clear(); zmena();
  toast(`${JMENA_SITI[a]}: připojeno ${v.n}.`);
}

/* ---------- úpravy celého výběru ---------- */
/* Zobrazí všechny vybrané objekty bodovým zobrazením f; uhel(rot) přepočte natočení, zrcadlo = převrácení. */
function transformujVyber(f, uhel, zrcadlo) {
  const p = P(), G = posledni.G, uzly = new Set(), steny = new Set();
  const b = q => { const n = f(q); q.x = Math.round(n.x * 1000) / 1000; q.y = Math.round(n.y * 1000) / 1000; };
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    if (k === 'stena') { const w = stenaDle(p, id); if (w) { uzly.add(w.a); uzly.add(w.b); steny.add(id); } }
    if (k === 'uzel') uzly.add(id);
    const o = k === 'prvek' ? p.prvky.find(x => x.id === id) : k === 'nabytek' ? p.nabytek.find(x => x.id === id) : k === 'text' ? p.texty.find(x => x.id === id) : null;
    if (o) { b(o); if (k !== 'text') o.rot = ((uhel(o.rot || 0) % 360) + 360) % 360; }
    if (k === 'rozvod') { const r = p.rozvody.find(x => x.id === id); if (r) { r.body.forEach(b); if (r.cesta) r.cesta.forEach(c => { if (!c.e) b(c); }); } }
  }
  for (const m of G.mistnosti) if (m.zaznam && m.hrany.every(h => steny.has(h.g.w.id))) b(m.zaznam);
  uzly.forEach(id => b(p.uzly[id]));
  if (zrcadlo) for (const o of p.otvory) if (steny.has(o.stena)) o.strana = -(o.strana || 1);
  normalizuj(p); zmena();
}
function obalVyberu() {
  const p = P(), body = [];
  for (const s of vyber) {
    const [k, id] = rozdelKlic(s);
    if (k === 'stena') { const w = stenaDle(p, id); if (w) body.push(p.uzly[w.a], p.uzly[w.b]); }
    else if (k === 'uzel') body.push(p.uzly[id]);
    else if (k === 'rozvod') { const r = p.rozvody.find(x => x.id === id); if (r) body.push(...r.body); }
    else { const o = k === 'prvek' ? p.prvky.find(x => x.id === id) : k === 'nabytek' ? p.nabytek.find(x => x.id === id) : k === 'text' ? p.texty.find(x => x.id === id) : null; if (o) body.push(o); }
  }
  return body.length ? boxBodu(body) : null;
}
function otocCelek(st) {
  const o = obalVyberu(); if (!o) return;
  const C = bod((o[0] + o[2]) / 2, (o[1] + o[3]) / 2), s = st > 0 ? 1 : -1;
  transformujVyber(q => bod(C.x - s * (q.y - C.y), C.y + s * (q.x - C.x)), r => r + st, false);
}
function zrcadliCelek(svisle) {
  const o = obalVyberu(); if (!o) return;
  const cx = o[0] + o[2], cy = o[1] + o[3];
  transformujVyber(q => svisle ? bod(q.x, cy - q.y) : bod(cx - q.x, q.y), r => svisle ? 180 - r : -r, true);
}
const posuvneObjekty = () => [...vyber].map(s => { const [k, id] = rozdelKlic(s), p = P(); return k === 'prvek' ? p.prvky.find(x => x.id === id) : k === 'nabytek' ? p.nabytek.find(x => x.id === id) : k === 'text' ? p.texty.find(x => x.id === id) : null; }).filter(Boolean);
function zarovnejVyber(osa) { const O = posuvneObjekty(); if (O.length < 2) return; O.forEach(o => { o[osa] = O[0][osa]; }); zmena(); }
function rozmistiVyber() {
  const O = posuvneObjekty(); if (O.length < 3) return toast('K rozmístění vyberte aspoň tři prvky nebo kusy vybavení.', true);
  const b = boxBodu(O), osa = b[2] - b[0] >= b[3] - b[1] ? 'x' : 'y';
  O.sort((a, c) => a[osa] - c[osa]); const od = O[0][osa], k = (O[O.length - 1][osa] - od) / (O.length - 1);
  O.forEach((o, i) => { o[osa] = Math.round((od + k * i) * 100) / 100; }); zmena();
}

function vyplnPanel(el) {
  const polozky = [...vyber];
  if (!polozky.length) return panelProjekt(el);
  if (polozky.length > 1) return panelVice(el, polozky);
  const [k, id] = rozdelKlic(polozky[0]);
  const f = { stena: panelStena, uzel: panelUzel, otvor: panelOtvor, prvek: panelPrvek, nabytek: panelNabytek, text: panelText, rozvod: panelRozvod, kota: panelKota, mistnost: panelMistnost }[k];
  if (!f || f(el, id) === false) { vyber.clear(); panelProjekt(el); }
}

function panelProjekt(el) {
  const p = P();
  pridejHtml(el, '<h3>🏠 Projekt</h3>');
  poleText(el, 'Název', proj.nazev, v => { proj.nazev = v; vykresliPatra(); });
  poleText(el, 'Autor', proj.autor, v => { proj.autor = v; });
  poleText(el, 'Investor', proj.investor, v => { proj.investor = v; });
  poleText(el, 'Místo stavby', proj.misto, v => { proj.misto = v; });
  poleText(el, 'Číslo výkresu', proj.cislo, v => { proj.cislo = v; });
  pridejHtml(el, `<h4>Patro – ${esc(p.nazev)}</h4>`);
  poleText(el, 'Název patra', p.nazev, v => { p.nazev = v || 'Patro'; vykresliPatra(); });
  poleCislo(el, 'Konstrukční výška', p.vyska, v => { if (v > 50) p.vyska = v; });
  poleCislo(el, 'Úroveň podlahy', p.uroven, v => { p.uroven = v; });
  tlacitka(el, [
    ['➕ Nové patro', () => noveP(false)],
    ['⧉ Kopie patra', () => noveP(true)],
    ['🗑 Smazat patro', smazPatro, 'nebezpecne'],
  ]);
  const G = posledni.G;
  if (G.mistnosti.length) {
    pridejHtml(el, '<h4>Místnosti</h4>');
    let s = 0, h = '<table class="vykaz"><tbody>';
    for (const m of G.mistnosti.slice().sort((a, b) => a.cislo.localeCompare(b.cislo))) {
      s += m.plocha;
      h += `<tr data-mkl="${esc(m.klic)}" style="cursor:pointer"><td>${m.cislo}</td><td>${esc((m.zaznam && m.zaznam.nazev) || 'Místnost')}</td><td class="c">${fmtM2(m.plocha)}</td></tr>`;
    }
    h += `</tbody><tfoot><tr><td></td><td>Celkem</td><td class="c">${fmtM2(s)}</td></tr></tfoot></table>`;
    const t = pridejHtml(el, h);
    t.querySelectorAll('[data-mkl]').forEach(r => r.onclick = () => { const z = zaznamMistnosti(r.dataset.mkl, true); vyber = new Set(['mistnost:' + z.id]); zmena(); });
  }
  pridejHtml(el, '<p class="info" style="margin-top:14px">Tip: kliknutím vyberete stěnu, otvor, kótu či místnost a tady upravíte její rozměry. Dvojklik na kótu = rovnou napsat nový rozměr.</p>');
}

function panelVice(el, polozky) {
  const p = P();
  const pocty = {};
  for (const s of polozky) { const k = rozdelKlic(s)[0]; pocty[k] = (pocty[k] || 0) + 1; }
  const nazvy = { stena: 'stěn', otvor: 'otvorů', prvek: 'prvků', nabytek: 'kusů vybavení', text: 'popisků', rozvod: 'rozvodů', uzel: 'uzlů', kota: 'kót', mistnost: 'místností' };
  pridejHtml(el, `<h3>☑️ Vybráno ${polozky.length}</h3><p class="info">${Object.entries(pocty).map(([k, n]) => `<span>${n} ${nazvy[k] || k}</span>`).join(', ')}</p>`);
  const steny = polozky.filter(s => s.startsWith('stena:')).map(s => stenaDle(p, rozdelKlic(s)[1])).filter(Boolean);
  if (steny.length) {
    pridejHtml(el, '<h4>Všem vybraným stěnám</h4>');
    poleVyber(el, 'Typ', steny[0].typ, [['', '—']].concat(Object.entries(TYPY_STEN).map(([k, d]) => [k, d.nazev])), v => { if (v) steny.forEach(w => { w.typ = v; }); });
    poleCislo(el, 'Tloušťka', steny.every(w => w.tl === steny[0].tl) ? steny[0].tl : null, v => { if (v > 0) steny.forEach(w => { w.tl = v; }); }, { list: 'dlTlP', placeholder: 'různé' });
    poleCislo(el, 'Výška', steny.every(w => w.v === steny[0].v) ? steny[0].v : null, v => { steny.forEach(w => { w.v = v > 0 ? v : null; }); }, { placeholder: 'dle patra', prazdne: () => steny.forEach(w => { w.v = null; }) });
    pridejHtml(el, `<datalist id="dlTlP">${PRESETY_TL.map(v => `<option value="${fmtVstup(v)}">`).join('')}</datalist>`);
  }
  const prvky = polozky.filter(s => s.startsWith('prvek:')).map(s => p.prvky.find(x => x.id === rozdelKlic(s)[1])).filter(Boolean);
  if (prvky.length) {
    pridejHtml(el, '<h4>Všem vybraným prvkům</h4>');
    poleCislo(el, 'Montážní výška', prvky.every(e => e.z === prvky[0].z) ? prvky[0].z : null, v => prvky.forEach(e => { e.z = v; }), { placeholder: 'různé' });
    poleText(el, 'Okruh / označení', prvky.every(e => e.okruh === prvky[0].okruh) ? prvky[0].okruh : '', v => prvky.forEach(e => { e.okruh = v; }));
  }
  tlacitka(el, [
    ['⧉ Duplikovat', () => { if (kopirujVyber()) vlozSchranku(30); }],
    ['🗑 Smazat', smazVyber, 'nebezpecne'],
  ]);
  pridejHtml(el, '<h4>Celý výběr</h4>');
  tlacitka(el, [['⟲ Otočit vlevo', () => otocCelek(-90)], ['⟳ Otočit vpravo', () => otocCelek(90)], ['⇋ Zrcadlit vodorovně', () => zrcadliCelek(false)], ['⥮ Zrcadlit svisle', () => zrcadliCelek(true)]]);
  if (posuvneObjekty().length > 1) {
    pridejHtml(el, '<h4>Zarovnat prvky a vybavení</h4>');
    tlacitka(el, [['↕ Pod sebe', () => zarovnejVyber('x')], ['↔ Do řady', () => zarovnejVyber('y')], ['⋯ Rozmístit stejně', rozmistiVyber]]);
  }
}

function panelStena(el, id) {
  const p = P(), w = stenaDle(p, id), g = posledni.G.st[id];
  if (!w || !g) return false;
  pridejHtml(el, '<h3>🧱 Stěna</h3>');
  poleVyber(el, 'Typ', w.typ, Object.entries(TYPY_STEN).map(([k, d]) => [k, d.nazev]), v => { w.typ = v; });
  poleCislo(el, 'Tloušťka', w.tl, v => { if (v > 0) w.tl = v; }, { list: 'dlTlP' });
  pridejHtml(el, `<datalist id="dlTlP">${PRESETY_TL.map(v => `<option value="${fmtVstup(v)}">`).join('')}</datalist>`);
  poleCislo(el, 'Délka v ose', g.len, v => nastavDelkuSteny(w, v));
  poleCislo(el, 'Výška', w.v, v => { w.v = v > 0 ? v : null; }, { placeholder: fmtVstup(p.vyska) + ' (patro)', prazdne: () => { w.v = null; } });
  const lL = V.dot(V.sub(g.bL, g.aL), g.d), lR = V.dot(V.sub(g.bR, g.aR), g.d);
  const H = vyskaSteny(p, w);
  let otvPl = 0; for (const o of p.otvory) if (o.stena === id) otvPl += o.sirka * Math.min(o.vyska, H);
  const pl = g.len * H - otvPl;
  pridejHtml(el, `<p class="info">Líce: <b>${fmtRozmer(lL)}</b> a <b>${fmtRozmer(lR)}</b> ${jednotkaTxt()}<br>
    ${g.venkovni ? 'Obvodová (jedna strana ven)' : 'Vnitřní'} · plocha bez otvorů <b>${fmtM2(pl)}</b><br>
    objem zdiva <b>${fmtCislo(pl * w.tl / 1e6, 2)} m³</b></p>`);
  if (g.venkovni) poleZatrh(el, 'Za stěnou je vytápěno', w.vytapeno, v => { w.vytapeno = v || undefined; });
  pridejHtml(el, '<h4>Kóty této stěny</h4>');
  poleVyber(el, 'Strana kóty', (w.kota && w.kota.strana) || '', [['', 'automaticky'], ['L', 'strana A'], ['R', 'strana B']], v => { w.kota = w.kota || {}; w.kota.strana = v || null; });
  poleCislo(el, 'Odsazení kóty', w.kota && w.kota.off != null ? w.kota.off : null, v => { w.kota = w.kota || {}; w.kota.off = v; }, { placeholder: 'auto', prazdne: () => { if (w.kota) w.kota.off = null; } });
  const skr = !!p.skryteKoty[id + ':t'] || !!p.skryteKoty[id + ':r'];
  if (skr) tlacitka(el, [['↺ Zobrazit skryté kóty', () => { delete p.skryteKoty[id + ':t']; delete p.skryteKoty[id + ':r']; zmena(); }]]);
  pridejHtml(el, '<h4>Akce</h4>');
  tlacitka(el, [
    ['🚪 Dveře doprostřed', () => vlozOtvorDoprostred(w, g, 'dvere')],
    ['🪟 Okno doprostřed', () => vlozOtvorDoprostred(w, g, 'okno')],
    ['✂ Rozdělit v půlce', () => { rozdelStenu(p, w, bodSteny(g, g.len / 2, 0)); zmena(); }],
    ['🗑 Smazat', smazVyber, 'nebezpecne'],
  ]);
}
function vlozOtvorDoprostred(w, g, typ) {
  const d = TYPY_OTVORU[typ];
  if (g.len < d.sirka + 2) { toast('Stěna je na otvor krátká.', true); return; }
  const o = { id: noveId('o'), stena: w.id, typ, pos: g.len / 2, sirka: d.sirka, vyska: d.vyska, parapet: d.parapet, strana: g.strana.L === 'ven' ? -1 : 1, zrcadlo: false };
  P().otvory.push(o);
  vyber = new Set(['otvor:' + o.id]);
  zmena();
}

function panelUzel(el, id) {
  const p = P(), u = p.uzly[id];
  if (!u) return false;
  pridejHtml(el, '<h3>⚫ Uzel (roh)</h3>');
  poleCislo(el, 'X', u.x, v => { u.x = v; normalizuj(p); });
  poleCislo(el, 'Y', u.y, v => { u.y = v; normalizuj(p); });
  const st = stenyUzlu(p, id);
  pridejHtml(el, `<p class="info">Schází se tu ${st.length} ${st.length === 1 ? 'stěna' : st.length < 5 ? 'stěny' : 'stěn'}.</p>`);
  const akce = [];
  if (st.length === 2) {
    const d1 = V.norm(V.sub(p.uzly[st[0].a === id ? st[0].b : st[0].a], u)), d2 = V.norm(V.sub(p.uzly[st[1].a === id ? st[1].b : st[1].a], u));
    if (V.dot(d1, d2) < -0.999) akce.push(['🔗 Sloučit stěny', () => { sloucitVUzlu(p, id); vyber.clear(); zmena(); }]);
  }
  akce.push(['🗑 Smazat roh se stěnami', smazVyber, 'nebezpecne']);
  tlacitka(el, akce);
}
function prevedOtvor(p, o, gStara, wNova) {
  const A = p.uzly[wNova.a], B = p.uzly[wNova.b];
  const d = V.norm(V.sub(B, A)), n = V.perp(d);
  const C = bodSteny(gStara, o.pos, 0);
  const Ns = V.mul(gStara.n, o.strana || 1);
  o.pos = V.dot(V.sub(C, A), d);
  o.strana = V.dot(Ns, n) >= 0 ? 1 : -1;
  if (V.dot(gStara.d, d) < 0) o.zrcadlo = !o.zrcadlo;
  o.stena = wNova.id;
}
function sloucitVUzlu(p, id) {
  const [w1, w2] = stenyUzlu(p, id);
  const G = geometrie(p, proj.aktivni);
  const o1 = w1.a === id ? w1.b : w1.a, o2 = w2.a === id ? w2.b : w2.a;
  const g1 = G.st[w1.id], g2 = G.st[w2.id];
  const nova = Object.assign({}, w1, { a: o1, b: o2 });
  w1.a = o1; w1.b = o2;
  for (const o of p.otvory) {
    if (o.stena === g1.w.id) prevedOtvor(p, o, g1, nova);
    else if (o.stena === g2.w.id) prevedOtvor(p, o, g2, nova);
  }
  p.steny = p.steny.filter(w => w !== w2);
  delete p.uzly[id];
  uklid(p);
}

function panelOtvor(el, id) {
  const p = P(), o = p.otvory.find(x => x.id === id), g = o && posledni.G.st[o.stena];
  if (!o || !g) return false;
  const d = TYPY_OTVORU[o.typ];
  pridejHtml(el, `<h3>${d.ik} ${d.nazev}</h3>`);
  poleVyber(el, 'Typ', o.typ, Object.entries(TYPY_OTVORU).map(([k, x]) => [k, x.nazev]), v => { o.typ = v; if (v !== 'okno' && o.parapet && TYPY_OTVORU[v].parapet === 0) o.parapet = 0; });
  poleCislo(el, 'Šířka', o.sirka, v => { if (v >= 20) o.sirka = v; uklid(p); }, { list: 'dlOsP' });
  pridejHtml(el, `<datalist id="dlOsP">${SIRKY_DVERI.map(v => `<option value="${fmtVstup(v)}">`).join('')}</datalist>`);
  poleCislo(el, 'Výška', o.vyska, v => { if (v > 10) o.vyska = v; });
  poleCislo(el, 'Parapet', o.parapet, v => { o.parapet = Math.max(0, v); });
  const S = g.kotaStrana === 'R' ? -1 : 1;
  const sF1 = V.dot(V.sub(S > 0 ? g.aL : g.aR, g.A), g.d), sF2 = V.dot(V.sub(S > 0 ? g.bL : g.bR, g.A), g.d);
  poleCislo(el, 'Odstup od líce – začátek', o.pos - o.sirka / 2 - sF1, v => { o.pos = sF1 + v + o.sirka / 2; uklid(p); });
  poleCislo(el, 'Odstup od líce – konec', sF2 - o.pos - o.sirka / 2, v => { o.pos = sF2 - v - o.sirka / 2; uklid(p); });
  pridejHtml(el, `<p class="info">Plocha otvoru <b>${fmtM2(o.sirka * o.vyska)}</b>${o.parapet ? ` · horní hrana ve výšce <b>${fmtRozmer(o.parapet + o.vyska)}</b> ${jednotkaTxt()}` : ''}</p>`);
  tlacitka(el, [
    ['⇔ Na střed', () => { o.pos = (sF1 + sF2) / 2; zmena(); }],
    ['↻ Otevírání na druhou stranu (F)', () => { o.strana = -(o.strana || 1); zmena(); }],
    ['⇋ Závěs vlevo/vpravo (G)', () => { o.zrcadlo = !o.zrcadlo; zmena(); }],
    ['🗑 Smazat', smazVyber, 'nebezpecne'],
  ]);
}

function panelPrvek(el, id) {
  const p = P(), e = p.prvky.find(x => x.id === id);
  if (!e) return false;
  const def = PRVKY[e.typ];
  pridejHtml(el, `<h3>🔌 ${def.nazev}</h3>`);
  const moz = [];
  for (const k in PRVKY) moz.push([k, W.preloz(KAT_PRVKU[PRVKY[k].kat].nazev.split(' ').slice(1).join(' ')) + ' – ' + W.preloz(PRVKY[k].nazev)]);
  poleVyber(el, 'Typ', e.typ, moz, v => { e.typ = v; if (PRVKY[v].delka && !e.delka) e.delka = PRVKY[v].delka; });
  poleCislo(el, 'Montážní výška', e.z, v => { e.z = v; });
  poleCislo(el, 'Natočení', e.rot || 0, v => { e.rot = ((v % 360) + 360) % 360; }, { jednotka: '°' });
  if (e.typ === 'radiator') {
    poleCislo(el, 'Délka tělesa', e.delka || 80, v => { if (v > 10) e.delka = v; });
    const m = W.mistnostPrvku(posledni.G, e), T = W.tepelne(proj), ti = m ? W.teplotaMistnosti(m) : 20;
    poleCislo(el, 'Výkon', e.vykon || null, v => { e.vykon = v > 0 ? v : undefined; }, { jednotka: 'W', placeholder: String(Math.round(W.vykonRadiatoru(Object.assign({}, e, { vykon: 0 }), ti, T))), prazdne: () => { e.vykon = undefined; } });
  }
  poleText(el, 'Okruh / označení', e.okruh, v => { e.okruh = v; }, { list: 'dlOkruhy' });
  const okruhy = [...new Set(proj.patra.flatMap(pp => pp.prvky.map(x => x.okruh).filter(Boolean)))];
  pridejHtml(el, `<datalist id="dlOkruhy">${okruhy.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`);
  poleText(el, 'Poznámka', e.popis, v => { e.popis = v; }, { cele: true, area: true });
  tlacitka(el, [['⟳ Otočit (Q)', () => otocVyber(90)], ...(def.kat === 'elektro' && e.typ !== 'rozvadec' ? [['➕ Nový okruh', () => { e.okruh = W.noveOznaceni(proj, W.JE_SVETLO[e.typ] || W.JE_VYPINAC[e.typ] ? 'L' : 'Z'); zmena(); }]] : []), ...(def.stena ? [['🧭 Pohled na stěnu', () => window.PUDPOHLEDY.otevri(e.id)]] : []), ['🗑 Smazat', smazVyber, 'nebezpecne']]);
}
function panelNabytek(el, id) {
  const p = P(), n = p.nabytek.find(x => x.id === id);
  if (!n) return false;
  pridejHtml(el, `<h3>🛋️ ${NABYTEK[n.typ].nazev}</h3>`);
  poleVyber(el, 'Typ', n.typ, Object.entries(NABYTEK).map(([k, d]) => [k, d.nazev]), v => { n.typ = v; n.w = NABYTEK[v].w; n.h = NABYTEK[v].h; });
  poleCislo(el, 'Šířka', n.w, v => { if (v > 1) n.w = v; });
  poleCislo(el, 'Hloubka', n.h, v => { if (v > 1) n.h = v; });
  poleCislo(el, 'Výška (3D)', n.v, v => { n.v = v > 0 ? v : null; }, { placeholder: fmtVstup(NABYTEK[n.typ].v), prazdne: () => { n.v = null; } });
  poleCislo(el, 'Natočení', n.rot || 0, v => { n.rot = ((v % 360) + 360) % 360; }, { jednotka: '°' });
  poleZatrh(el, 'Nehlásit překryv', n.bezKolize, v => { n.bezKolize = v || undefined; });
  tlacitka(el, [['⟳ Otočit (Q)', () => otocVyber(90)], ['⧉ Duplikovat', () => { if (kopirujVyber()) vlozSchranku(30); }], ['🗑 Smazat', smazVyber, 'nebezpecne']]);
}
function panelText(el, id) {
  const p = P(), t = p.texty.find(x => x.id === id);
  if (!t) return false;
  pridejHtml(el, '<h3>🔤 Popisek</h3>');
  poleText(el, 'Text', t.text, v => { if (v) t.text = v; }, { cele: true });
  poleCislo(el, 'Velikost', t.vel || 20, v => { if (v > 1) t.vel = v; });
  poleCislo(el, 'Natočení', t.rot || 0, v => { t.rot = v; }, { jednotka: '°' });
  poleZatrh(el, 'Tučně', t.tucne, v => { t.tucne = v; });
  tlacitka(el, [['🗑 Smazat', smazVyber, 'nebezpecne']]);
}
function panelRozvod(el, id) {
  const p = P(), r = p.rozvody.find(x => x.id === id);
  if (!r) return false;
  const def = TYPY_ROZVODU[r.typ];
  pridejHtml(el, `<h3><span class="vz" style="display:inline-block;width:22px;border-top:3px ${def.dash ? 'dashed' : 'solid'} ${def.barva}"></span> ${def.nazev}</h3>`);
  poleVyber(el, 'Síť', r.typ, Object.entries(TYPY_ROZVODU).map(([k, d]) => [k, d.nazev]), v => { r.typ = v; });
  poleText(el, 'Dimenze / kabel', r.dim, v => { r.dim = v; });
  poleCislo(el, 'Výška vedení', r.z, v => { r.z = v; });
  poleCislo(el, 'Délka navíc', r.navic || 0, v => { r.navic = Math.max(0, v); });
  poleText(el, 'Popisek ve výkresu', r.popis, v => { r.popis = v; });
  poleZatrh(el, 'Vést ve stěnách', !!r.auto, v => {
    if (v) {
      // kotvy z koncových bodů; konec na prvku se k němu přiváže
      if (!r.cesta) r.cesta = [r.body[0], r.body[r.body.length - 1]].map(b => {
        const e = p.prvky.find(x => V.dist(x, b) < 1);
        return e ? { e: e.id, x: e.x, y: e.y } : { x: b.x, y: b.y };
      });
      r.auto = true;
    } else r.auto = false;
  });
  if (def.skup === 'elektro') poleText(el, 'Okruh', r.okruh || W.okruhTrasy(p, r), v => { r.okruh = v; });
  if (def.skup === 'odpad') poleCislo(el, 'Sklon', r.sklon || 3, v => { if (v >= 0) r.sklon = v; }, { jednotka: '%' });
  poleZatrh(el, 'Počítat svislé úseky', !r.bezSvislych, v => { r.bezSvislych = !v; });
  const D = W.delkaTrasy(p, r), spad = def.skup === 'odpad' ? D.plan * (r.sklon || 3) / 100 : 0;
  pridejHtml(el, `<p class="info">V půdorysu <b>${fmtM(D.plan)}</b>${D.svisle ? `<br>svisle k prvkům <b>${fmtM(D.svisle)}</b>` : ''}${D.navic ? `<br>navíc <b>${fmtM(D.navic)}</b>` : ''}<br>Celkem <b>${fmtM(D.celkem)}</b>${spad ? ` · spád ${fmtCislo(spad, 1)} cm` : ''}<br>${r.body.length} bodů · ${r.body.length - 2} lomů</p>`);
  if (vyberVrchol && vyberVrchol.id === id) {
    const b = r.body[vyberVrchol.i];
    if (b) {
      pridejHtml(el, `<h4>Bod ${vyberVrchol.i + 1}</h4>`);
      poleCislo(el, 'X', b.x, v => { b.x = v; });
      poleCislo(el, 'Y', b.y, v => { b.y = v; });
    }
  }
  pridejHtml(el, r.auto
    ? '<p class="info">Trasa se vede osami stěn a přepočítá se sama, když posunete stěnu nebo připojený prvek. Úpravou bodů se převede na ruční.</p>'
    : '<p class="info">Dvojklik na úsek přidá bod, vybraný bod smaže <kbd>Delete</kbd>.</p>');
  tlacitka(el, [
    ['⇄ Obrátit směr', () => { r.body.reverse(); if (r.cesta) r.cesta.reverse(); vyberVrchol = null; zmena(); }],
    ['🗑 Smazat trasu', () => { vyberVrchol = null; smazVyber(); }, 'nebezpecne'],
  ]);
}
function panelKota(el, key) {
  const K = posledni.koty.find(k => k.key === key);
  if (!K) return false;
  pridejHtml(el, `<h3>📏 Kóta</h3><p class="info">${esc(K.popis || '')}</p>`);
  if (K.edit) poleCislo(el, 'Rozměr', K.hodnota, v => { if (v > 0) { K.edit(v); normalizuj(P()); } });
  else pridejHtml(el, `<p class="info">Rozměr <b>${fmtRozmer(K.hodnota)} ${jednotkaTxt()}</b> (jen informativní)</p>`);
  if (K.setOff) poleCislo(el, 'Odsazení', K.off, v => K.setOff(v));
  if (K.vlastni) {
    const k = K.vlastni;
    poleVyber(el, 'Směr', k.smer || 'z', [['z', 'zarovnaná'], ['h', 'vodorovná'], ['v', 'svislá']], v => { k.smer = v; });
    poleText(el, 'Vlastní text', k.text, v => { k.text = v; });
  }
  pridejHtml(el, '<p class="info">Kótu posunete tažením. Nový rozměr zapíšete i dvojklikem přímo na číslo – výkres se podle něj upraví.</p>');
  tlacitka(el, [[K.vlastni ? '🗑 Smazat kótu' : '🙈 Skrýt kótu', smazVyber, 'nebezpecne']]);
}
function panelMistnost(el, id) {
  const p = P(), z = p.mistnosti.find(x => x.id === id);
  if (!z) return false;
  const m = posledni.G.mistnosti.find(x => x.zaznam === z);
  pridejHtml(el, `<h3>🏠 ${m ? m.cislo + ' ' : ''}${esc(z.nazev || 'Místnost')}</h3>`);
  poleText(el, 'Název', z.nazev, v => { z.nazev = v; }, { list: 'dlNazvy' });
  pridejHtml(el, `<datalist id="dlNazvy">${['Obývací pokoj', 'Kuchyň', 'Ložnice', 'Pokoj', 'Dětský pokoj', 'Pracovna', 'Koupelna', 'WC', 'Předsíň', 'Chodba', 'Šatna', 'Spíž', 'Technická místnost', 'Garáž', 'Sklep', 'Schodiště', 'Terasa', 'Balkon'].map(v => `<option value="${v}">`).join('')}</datalist>`);
  poleVyber(el, 'Podlaha', z.podlaha || '', PODLAHY.map(v => [v, v || '—']), v => { z.podlaha = v; });
  poleZatrh(el, 'Zobrazit číslo', z.cislo !== false, v => { z.cislo = v ? undefined : false; });
  poleText(el, 'Poznámka', z.poznamka, v => { z.poznamka = v; }, { cele: true, area: true });
  if (m) {
    const H = p.vyska;
    let lista = m.obvod, otvPl = 0, nOtv = 0;
    for (const h of m.hrany) for (const o of p.otvory) {
      if (o.stena !== h.g.w.id) continue;
      nOtv++;
      otvPl += o.sirka * Math.min(o.vyska, H);
      if (o.parapet === 0) lista -= o.sirka;
    }
    pridejHtml(el, `<h4>Výměry</h4><p class="info">
      Čistá plocha <b>${fmtM2(m.plocha)}</b><br>
      Obvod <b>${fmtM(m.obvod)}</b> · světlá výška <b>${fmtM(H)}</b><br>
      Objem <b>${fmtCislo(m.plocha * H / 1e6, 2)} m³</b><br>
      Podlahová lišta ≈ <b>${fmtM(Math.max(0, lista))}</b><br>
      Stěny k malování ≈ <b>${fmtM2(Math.max(0, m.obvod * H - otvPl))}</b> (bez ${nOtv} otvorů)<br>
      Strop <b>${fmtM2(m.plocha)}</b></p>`);
    pridejHtml(el, '<h4>Topení</h4>');
    poleCislo(el, 'Teplota', W.teplotaMistnosti(m), v => { z.ti = v; }, { jednotka: '°C', placeholder: 'nevytápí se', prazdne: () => { delete z.ti; } });
    poleZatrh(el, 'Podlahové topení', z.podlahovka, v => { z.podlahovka = v || undefined; });
    if (z.podlahovka) poleCislo(el, 'Výkon podlahy', z.podlahovkaW || 60, v => { if (v > 0) z.podlahovkaW = v; }, { jednotka: 'W/m²' });
    const t = souhrn().teplo.radky.find(x => x.pi === proj.aktivni && x.m.klic === m.klic);
    if (t && t.ti != null) pridejHtml(el, `<p class="info">Tepelná ztráta ≈ <b>${Math.round(t.Q)} W</b><br>Výkon těles ≈ <b>${Math.round(t.vykon)} W</b></p>`);
    tlacitka(el, [
      ['🪄 Osadit místnost', () => { const n = W.osadMistnost(proj, proj.aktivni, m.klic).length; if (n) W.navrhniOkruhy(proj, proj.aktivni); zmena(); toast(n ? `Přidáno prvků: ${n}.` : 'Místnost už světla, vypínač, zásuvky i radiátor má.'); }],
      ['🧭 Pohledy na stěny', () => window.PUDPOHLEDY.otevri(null, m.klic)],
    ]);
  } else pridejHtml(el, '<p class="info">Popisek neleží v žádném uzavřeném prostoru.</p>');
  tlacitka(el, [['🗑 Odebrat název', smazVyber, 'nebezpecne']]);
}

/* ============================================================
   Patra
   ============================================================ */
function vykresliPatra() {
  const el = $('#patra');
  el.innerHTML = `<button id="jmenoProjektu" title="Údaje o projektu">${esc(proj.nazev)}</button>` + proj.patra.map((pp, i) => `<button data-patro="${i}" class="${i === proj.aktivni ? 'aktivni' : ''}">${esc(pp.nazev)}</button>`).join('') + '<button id="patroPlus" title="Přidat patro">+ patro</button>' +
    `<label class="profese">Profese <select id="vyberProfese">${proj.profese ? '' : '<option value="">vlastní výběr</option>'}${Object.entries(PROFESE).map(([k, d]) => `<option value="${k}"${proj.profese === k ? ' selected' : ''}>${d.nazev}</option>`).join('')}</select></label>`;
  $('#jmenoProjektu').onclick = () => { vyber.clear(); prekresli(); ukazZalozku('vlastnosti'); };
  $('#vyberProfese').onchange = e => { if (e.target.value) nastavProfesi(e.target.value); };
  el.querySelectorAll('[data-patro]').forEach(b => b.onclick = () => {
    const i = +b.dataset.patro;
    if (i === proj.aktivni) { vyber.clear(); panel(); return; }
    proj.aktivni = i; vyber.clear(); vyberVrchol = null; kresleni = null;
    vykresliPatra(); prekresli(); panel();
  });
  $('#patroPlus').onclick = () => noveP(false);
}
async function noveP(kopie) {
  const zdroj = P();
  let obvod = false;
  if (!kopie && zdroj.steny.length) obvod = await Dialog.potvrd('Převzít obvodové stěny z patra „' + zdroj.nazev + '“?');
  const idx = proj.aktivni + 1;
  const n = kopie ? JSON.parse(JSON.stringify(zdroj)) : novePatro(proj.patra.length === 1 ? '1. NP' : (proj.patra.length) + '. NP', 0);
  n.id = noveId('p');
  n.uroven = zdroj.uroven + zdroj.vyska;
  if (kopie) n.nazev = zdroj.nazev + ' (kopie)';
  else n.vyska = zdroj.vyska;
  if (obvod) {
    const G = geometrie(zdroj, proj.aktivni);
    for (const id in G.st) {
      const g = G.st[id];
      if (!g.venkovni) continue;
      const w = g.w;
      n.uzly[w.a] = Object.assign({}, zdroj.uzly[w.a]); n.uzly[w.b] = Object.assign({}, zdroj.uzly[w.b]);
      n.steny.push(Object.assign({}, w, { kota: {} }));
    }
  }
  proj.patra.splice(idx, 0, n);
  proj.aktivni = idx;
  vyber.clear();
  vykresliPatra(); zmena();
}
async function smazPatro() {
  if (proj.patra.length < 2) { toast('Projekt musí mít aspoň jedno patro.', true); return; }
  if (!await Dialog.potvrd('Smazat patro „' + P().nazev + '“ se vším, co na něm je?')) return;
  proj.patra.splice(proj.aktivni, 1);
  proj.aktivni = Math.max(0, proj.aktivni - 1);
  vyber.clear(); vykresliPatra(); zmena();
}

/* ============================================================
   Výkaz
   ============================================================ */
function sestavVykaz() {
  const T = [];   // { nadpis, hlavicka, radky, pata }
  const mist = [], steny = {}, otvory = {}, rozvody = {}, prvky = {}, okruhy = {}, vyb = {};
  let celkPl = 0;
  proj.patra.forEach((p, pi) => {
    const G = geometrie(p, pi);
    prepocitejTrasy(p, G);
    for (const m of G.mistnosti.slice().sort((a, b) => a.cislo.localeCompare(b.cislo))) {
      const z = m.zaznam || {};
      celkPl += m.plocha;
      mist.push([p.nazev, m.cislo, z.nazev || 'Místnost', z.podlaha || '', fmtCislo(m.plocha / 1e4, 2), fmtCislo(m.obvod / 100, 2), fmtCislo(p.vyska / 100, 2), fmtCislo(m.plocha * p.vyska / 1e6, 2)]);
    }
    for (const id in G.st) {
      const g = G.st[id], w = g.w, H = vyskaSteny(p, w);
      const k = (TYPY_STEN[w.typ] || TYPY_STEN.pricka).nazev + ' ' + fmtCislo(w.tl, 1) + ' cm';
      let otvPl = 0; for (const o of p.otvory) if (o.stena === id) otvPl += o.sirka * Math.min(o.vyska, H);
      const s = steny[k] = steny[k] || { L: 0, pl: 0, obj: 0 };
      s.L += g.len; s.pl += g.len * H - otvPl; s.obj += (g.len * H - otvPl) * w.tl;
    }
    for (const o of p.otvory) {
      const k = TYPY_OTVORU[o.typ].nazev + '|' + fmtCislo(o.sirka, 1) + ' × ' + fmtCislo(o.vyska, 1) + (o.parapet ? ', parapet ' + fmtCislo(o.parapet, 1) : '');
      otvory[k] = (otvory[k] || 0) + 1;
    }
    for (const r of p.rozvody) {
      const k = TYPY_ROZVODU[r.typ].nazev + '|' + (r.dim || '');
      rozvody[k] = (rozvody[k] || 0) + W.delkaTrasy(p, r).celkem;
    }
    for (const e of p.prvky) {
      const k = PRVKY[e.typ].nazev;
      prvky[k] = (prvky[k] || 0) + 1;
      if (e.okruh) { const kk = e.okruh + '|' + k; okruhy[kk] = (okruhy[kk] || 0) + 1; }
    }
    for (const n of p.nabytek) { const k = NABYTEK[n.typ].nazev + ' ' + fmtCislo(n.w, 0) + '×' + fmtCislo(n.h, 0); vyb[k] = (vyb[k] || 0) + 1; }
  });
  for (const o of souhrn().okruhy.seznam) for (const s of o.stoupani) { const k = TYPY_ROZVODU[s.typ].nazev + '|' + s.dim; rozvody[k] = (rozvody[k] || 0) + s.delka; }
  T.push({ nadpis: 'Místnosti', hlavicka: ['Patro', 'Č.', 'Název', 'Podlaha', 'Plocha m²', 'Obvod m', 'Výška m', 'Objem m³'], radky: mist, pata: ['', '', 'Celkem', '', fmtCislo(celkPl / 1e4, 2), '', '', ''], cisla: [4, 5, 6, 7] });
  T.push({ nadpis: 'Stěny', hlavicka: ['Typ', 'Délka v ose m', 'Plocha bez otvorů m²', 'Objem m³'], radky: Object.entries(steny).map(([k, s]) => [k, fmtCislo(s.L / 100, 2), fmtCislo(s.pl / 1e4, 2), fmtCislo(s.obj / 1e6, 2)]), cisla: [1, 2, 3] });
  T.push({ nadpis: 'Otvory', hlavicka: ['Typ', 'Rozměr cm', 'Kusů'], radky: Object.entries(otvory).map(([k, n]) => k.split('|').concat([String(n)])), cisla: [2] });
  T.push({ nadpis: 'Rozvody', hlavicka: ['Síť', 'Dimenze', 'Délka vč. svislých m'], radky: Object.entries(rozvody).map(([k, L]) => k.split('|').concat([fmtCislo(L / 100, 2)])), cisla: [2] });
  T.push({ nadpis: 'Prvky', hlavicka: ['Prvek', 'Kusů'], radky: Object.entries(prvky).map(([k, n]) => [k, String(n)]), cisla: [1] });
  if (Object.keys(okruhy).length) T.push({ nadpis: 'Prvky podle okruhů', hlavicka: ['Okruh', 'Prvek', 'Kusů'], radky: Object.entries(okruhy).sort().map(([k, n]) => k.split('|').concat([String(n)])), cisla: [2] });
  T.push({ nadpis: 'Vybavení', hlavicka: ['Položka', 'Kusů'], radky: Object.entries(vyb).map(([k, n]) => [k, String(n)]), cisla: [1] });
  T.forEach(t => { t.karta = 'vymery'; });
  return T.concat(vykazInstalaci());
}
/* Materiál pro ceník: položky s množstvím; klíč drží cenu uživatele v projektu. */
function material() {
  const m = new Map(), rez = 1 + (proj.rezerva == null ? 10 : proj.rezerva) / 100;
  const pridej = (sk, nazev, mn, jed) => { const k = sk + '|' + nazev, x = m.get(k) || { klic: k, sk, nazev, mn: 0, jed }; x.mn += mn; m.set(k, x); };
  proj.patra.forEach((p, pi) => {
    const G = geometrie(p, pi);
    for (const id in G.st) {
      const w = G.st[id].w, H = vyskaSteny(p, w); let otv = 0;
      for (const o of p.otvory) if (o.stena === id) otv += o.sirka * Math.min(o.vyska, H);
      pridej('Stěny', (TYPY_STEN[w.typ] || TYPY_STEN.pricka).nazev + ' ' + fmtCislo(w.tl, 1) + ' cm', (G.st[id].len * H - otv) / 1e4, 'm²');
    }
    for (const q of G.mistnosti) if (q.zaznam && q.zaznam.podlaha) pridej('Podlahy', q.zaznam.podlaha, q.plocha / 1e4, 'm²');
    for (const o of p.otvory) if (o.typ !== 'pruchod') pridej('Otvory', TYPY_OTVORU[o.typ].nazev + ' ' + fmtCislo(o.sirka, 1) + ' × ' + fmtCislo(o.vyska, 1), 1, 'ks');
    for (const r of p.rozvody) pridej('Rozvody', TYPY_ROZVODU[r.typ].nazev + (r.dim ? ' ' + r.dim : ''), W.delkaTrasy(p, r).celkem / 100 * rez, 'm');
    for (const e of p.prvky) if (e.typ !== 'rozvadec') pridej('Prvky', PRVKY[e.typ].nazev + (e.typ === 'radiator' ? ' ' + fmtCislo(e.delka || 80, 0) + ' cm' : ''), 1, 'ks');
    for (const n of p.nabytek) pridej('Vybavení', NABYTEK[n.typ].nazev, 1, 'ks');
  });
  const O = souhrn().okruhy;
  for (const o of O.seznam) for (const s of o.stoupani) pridej('Rozvody', TYPY_ROZVODU[s.typ].nazev + (s.dim ? ' ' + s.dim : ''), s.delka / 100 * rez, 'm');
  if (O.seznam.length && proj.patra.some(p => p.prvky.some(e => e.typ === 'rozvadec')))
    for (const x of E().kusovnik(O.pel)) if (x.skupina !== 'Kabely') pridej('Rozvaděč', x.nazev, x.mnozstvi, x.jednotka);
  const out = [...m.values()];
  for (const x of out) { x.mn = x.jed === 'ks' ? x.mn : Math.ceil(x.mn * 10) / 10; x.cena = (proj.cenik || {})[x.klic] || 0; }
  return out;
}
const fmtKc = v => Math.round(v).toLocaleString('cs-CZ') + ' Kč';
function tabulkaHtml(t) {
  let h = `<h3 style="margin:6px 0 8px">${esc(t.nadpis)}</h3><div class="siroka-tab"><table class="vykaz"><thead><tr>${t.hlavicka.map((x, i) => `<th${t.cisla.includes(i) ? ' class="c"' : ''}>${esc(x)}</th>`).join('')}</tr></thead><tbody>`;
  for (const r of t.radky) h += `<tr>${r.map((x, i) => `<td${t.cisla.includes(i) ? ' class="c"' : ''}>${esc(x)}</td>`).join('')}</tr>`;
  h += '</tbody>';
  if (t.pata) h += `<tfoot><tr>${t.pata.map((x, i) => `<td${t.cisla.includes(i) ? ' class="c"' : ''}>${esc(x)}</td>`).join('')}</tr></tfoot>`;
  return h + '</table></div>';
}
let kartaVykazu = 'vymery';
function ukazVykaz(karta) {
  if (typeof karta === 'string') kartaVykazu = karta;
  $$('#vykazZalozky [data-vykaz]').forEach(b => { b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', b.dataset.vykaz === kartaVykazu); });
  const el = $('#vykazTelo'), tab = sestavVykaz().filter(t => t.karta === kartaVykazu && t.radky.length).map(tabulkaHtml).join('');
  if (kartaVykazu === 'elektro') {
    const O = souhrn().okruhy;
    if (O.seznam.length) {
      const s = window.PUDSCHEMA.schema(proj, O);
      el.innerHTML = `<div class="schema" data-i18n-platno="ne">${svgSchematu(s)}</div><p class="info">Jednopólové schéma podle návrhu okruhů. Jističe, průřezy a chrániče změníte v panelu na záložce Okruhy.</p>` + tab;
    } else el.innerHTML = '<p class="info">Projekt zatím nemá žádný elektrický okruh. Vložte prvky a použijte nabídku Automaticky.</p>';
  } else if (kartaVykazu === 'teplo') vykazTeplo(el, tab);
  else if (kartaVykazu === 'ceny') vykazCeny(el);
  else el.innerHTML = tab || '<p class="info">Výkres je zatím prázdný.</p>';
  if (!$('#oknoVykaz').open) $('#oknoVykaz').showModal();
}
function svgSchematu(s) {
  const o = { px: MM_NA_PX, barva: barvaTisk, tisk: true };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r2(s.w)} ${r2(s.h)}" style="width:${Math.round(s.w * 3.4)}px;height:${Math.round(s.h * 3.4)}px">${doSvg(s.prims, o)}</svg>`;
}
function vykazTeplo(el, tab) {
  const T = W.tepelne(proj), nast = (k, v) => { proj.tepelne = Object.assign({}, proj.tepelne, { [k]: v }); ulozStav(); panel(); naplanujKontrolu(); ukazVykaz('teplo'); };
  const pole = [['te', 'Venkovní teplota', '°C'], ['uStena', 'U obvodových stěn', 'W/m²K'], ['uOkno', 'U oken', 'W/m²K'], ['uDvere', 'U vchodových dveří', 'W/m²K'], ['uPodlaha', 'U podlahy', 'W/m²K'], ['uStrop', 'U stropu', 'W/m²K'], ['n', 'Výměna vzduchu', '1/h'], ['tPrivod', 'Přívod topení', '°C'], ['tZpatecka', 'Zpátečka', '°C']];
  el.innerHTML = `<div class="exp-nast">${pole.map(([k, n, j]) => `<label>${n} <input class="cena" style="width:64px" type="text" inputmode="decimal" data-t="${k}" value="${fmtCislo(T[k], 2)}"> ${j}</label>`).join('')}
    <label><input type="checkbox" data-tz="podlaha"${T.podlaha ? ' checked' : ''}> pod nejnižším patrem je země</label><label><input type="checkbox" data-tz="strop"${T.strop ? ' checked' : ''}> nad nejvyšším patrem je střecha</label></div>${tab || '<p class="info">Projekt zatím nemá žádnou místnost.</p>'}
    <p class="info">Zjednodušený výpočet: prostup obálkou a větrání, bez tepelných mostů a zátopu. Výkon těles vychází z deskového radiátoru typu 22 výšky 60 cm (1 679 W/m při 75/65/20 °C). Teplotu místnosti, podlahové topení a vytápěný prostor za stěnou nastavíte ve Vlastnostech.</p>`;
  el.querySelectorAll('[data-t]').forEach(i => { i.onchange = () => { const v = parseCislo(i.value); if (Number.isFinite(v) && (i.dataset.t === 'te' || v >= 0)) nast(i.dataset.t, v); else i.value = fmtCislo(T[i.dataset.t], 2); }; });
  el.querySelectorAll('[data-tz]').forEach(i => { i.onchange = () => nast(i.dataset.tz, i.checked); });
}
function vykazCeny(el) {
  const M = material();
  if (!M.length) { el.innerHTML = '<p class="info">Výkres je zatím prázdný.</p>'; return; }
  let sk = '', h = `<div class="exp-nast"><label>Rezerva na prořez rozvodů <input class="cena" style="width:56px" type="text" inputmode="decimal" id="cenRezerva" value="${fmtCislo(proj.rezerva == null ? 10 : proj.rezerva, 0)}"> %</label></div>
    <div class="siroka-tab"><table class="vykaz"><thead><tr><th>Položka</th><th class="c">Množství</th><th class="c">Cena za jednotku</th><th class="c">Celkem</th></tr></thead><tbody>`;
  M.forEach((x, i) => {
    if (x.sk !== sk) { sk = x.sk; h += `<tr><td colspan="4" style="font-weight:600;padding-top:10px">${sk}</td></tr>`; }
    h += `<tr><td>${esc(x.nazev)}</td><td class="c">${fmtCislo(x.mn, 1)} ${x.jed}</td><td class="c"><input class="cena" type="text" inputmode="decimal" data-cena="${i}" aria-label="Cena: ${esc(x.nazev)}" value="${x.cena ? fmtCislo(x.cena, 2) : ''}" placeholder="Kč/${x.jed}"></td><td class="c" data-celk="${i}">${x.cena ? fmtKc(x.cena * x.mn) : ''}</td></tr>`;
  });
  el.innerHTML = h + '</tbody><tfoot><tr><td>Celkem</td><td></td><td></td><td class="c" id="cenCelkem"></td></tr></tfoot></table></div><p class="info">Ceny doplňte podle svých dodavatelů – uloží se s projektem. Položky bez ceny se do součtu nepočítají. Práce v ceně není.</p>';
  const soucet = () => { $('#cenCelkem').textContent = fmtKc(M.reduce((s, x) => s + x.cena * x.mn, 0)); };
  soucet();
  $('#cenRezerva').onchange = e => { const v = parseCislo(e.target.value); if (v >= 0 && v <= 100) proj.rezerva = v; ulozStav(); ukazVykaz('ceny'); };
  el.querySelectorAll('[data-cena]').forEach(i => { i.onchange = () => {
    const x = M[+i.dataset.cena], v = parseCislo(i.value);
    x.cena = v > 0 ? v : 0; proj.cenik = Object.assign({}, proj.cenik); if (x.cena) proj.cenik[x.klic] = x.cena; else delete proj.cenik[x.klic];
    i.value = x.cena ? fmtCislo(x.cena, 2) : ''; el.querySelector(`[data-celk="${i.dataset.cena}"]`).textContent = x.cena ? fmtKc(x.cena * x.mn) : ''; soucet(); ulozStav();
  }; });
}
/* Tabulky navíc k výměrám: okruhy, topení, ceny. */
function vykazInstalaci() {
  const T = [], O = souhrn().okruhy, TT = souhrn().teplo, stav = { ok: 'v pořádku', var: 'upozornění', chyba: 'chyba' };
  if (O.seznam.length) T.push({ karta: 'elektro', nadpis: 'Elektrické okruhy', hlavicka: ['Okruh', 'Místnosti', 'Jistič', 'Kabel', 'Chránič', 'Fáze', 'Kabelu m', 'Nejdelší m', 'Úbytek %', 'Stav'], cisla: [6, 7, 8],
    radky: O.seznam.map(o => [o.ozn, o.kdeText, o.el.ch + o.el.In, o.kabel, o.rozbor.rcd ? (o.rozbor.rcd.rcbo ? 'RCBO' : o.rozbor.rcd.nazev) : '', o.faze, fmtCislo(o.delka / 100, 1), fmtCislo(o.delkaVypoctu / 100, 1), fmtCislo(o.rozbor.duCelk, 2), stav[o.rozbor.stav] || '']) });
  const tr = TT.radky.filter(r => r.ti != null);
  if (tr.length) T.push({ karta: 'teplo', nadpis: 'Tepelné ztráty a tělesa', hlavicka: ['Č.', 'Místnost', 'Teplota °C', 'Stěny W', 'Okna a dveře W', 'Podlaha a strop W', 'Větrání W', 'Ztráta W', 'Tělesa W'], cisla: [2, 3, 4, 5, 6, 7, 8],
    radky: tr.map(r => [r.m.cislo, W.nazevM(r.m), fmtCislo(r.ti, 0)].concat([r.stena, r.okna, r.podlaha + r.strop, r.vetrani, r.Q, r.vykon].map(v => String(Math.round(v))))),
    pata: ['', 'Celkem', '', '', '', '', '', String(Math.round(TT.Q)), String(Math.round(TT.vykon))] });
  const M = material().filter(x => x.cena);
  if (M.length) T.push({ karta: 'ceny', nadpis: 'Materiál a ceny', hlavicka: ['Skupina', 'Položka', 'Množství', 'Jednotka', 'Cena Kč', 'Celkem Kč'], cisla: [2, 4, 5],
    radky: M.map(x => [x.sk, x.nazev, fmtCislo(x.mn, 1), x.jed, fmtCislo(x.cena, 2), fmtCislo(x.cena * x.mn, 0)]), pata: ['', 'Celkem', '', '', '', fmtCislo(M.reduce((s, x) => s + x.cena * x.mn, 0), 0)] });
  return T;
}
function vykazCsv() {
  const T = sestavVykaz();
  const q = s => /[;"\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s;
  let out = '﻿' + q(proj.nazev) + '\n\n';
  for (const t of T) {
    if (!t.radky.length) continue;
    out += q(t.nadpis) + '\n' + t.hlavicka.map(q).join(';') + '\n';
    for (const r of t.radky) out += r.map(q).join(';') + '\n';
    if (t.pata) out += t.pata.map(q).join(';') + '\n';
    out += '\n';
  }
  stahni(new Blob([out], { type: 'text/csv;charset=utf-8' }), nazevSouboru('vykaz') + '.csv');
}

/* ============================================================
   Soubory a export
   ============================================================ */
function nazevSouboru(pripona) {
  const z = (proj.nazev || 'pudorys').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'pudorys';
  return z + (pripona ? '_' + pripona : '');
}
function stahni(blob, jmeno) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = jmeno;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function ulozSoubor() {
  stahni(new Blob([JSON.stringify(proj, null, 1)], { type: 'application/json' }), nazevSouboru() + '.json');
}
function doplnProjekt(x) {
  const zaklad = novyProjekt();
  x.vrstvy = Object.assign({}, zaklad.vrstvy, x.vrstvy || {});
  x.jednotky = x.jednotky || 'cm'; x.mrizka = x.mrizka || 10;
  x.patra = (x.patra || []).map(pp => Object.assign(novePatro(pp.nazev, pp.uroven), pp));
  if (!x.patra.length) x.patra = zaklad.patra;
  x.aktivni = cl(x.aktivni || 0, 0, x.patra.length - 1);
  for (const k of ['okruhy', 'sit', 'tepelne', 'cenik']) if (!x[k] || typeof x[k] !== 'object') x[k] = {};
  x.id = x.id || noveId('proj') + Date.now().toString(36);
  if (x.profese == null) x.profese = Object.keys(SKUPINY_ROZVODU).every(k => x.vrstvy[k]) ? 'vse' : '';
  // starší projekty měly svislé úseky zadané ručně – nepočítat je podruhé
  if ((x.verze || 1) < 2) x.patra.forEach(pp => pp.rozvody.forEach(r => { if (r.navic > 0) r.bezSvislych = true; }));
  x.verze = 2;
  x.patra.forEach(pp => { pp.otvory.forEach(o => { if (!o.strana) o.strana = 1; }); pp.steny.forEach(w => { w.kota = w.kota || {}; }); });
  return x;
}
/* Přepne na jiný projekt; dosavadní zůstává v „Moje projekty“. */
function nactiProjekt(x) {
  proj = doplnProjekt(x);
  vyber.clear(); vyberVrchol = null; kresleni = null; vybranyOkruh = null;
  historie.zas = []; historie.ukaz = -1;
  obnovVse(); ulozStav(); prizpusobPohled();
}
function otevriSoubor(soubor) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const x = JSON.parse(r.result);
      if (!x || !Array.isArray(x.patra)) throw new Error('není to projekt půdorysu');
      delete x.id;                       // soubor se otevře jako samostatný projekt
      window.PUDPROJEKTY.otevriProjekt(x).then(() => { toast('Projekt načten.'); });
    } catch (e) { toast('Soubor nejde načíst: ' + e.message, true); }
  };
  r.readAsText(soubor);
}

/* Výkres pro výstup: světlá paleta, tloušťky čar v mm papíru. */
const MM_NA_PX = 0.25;
function exportniVykres(pi, meritko) {
  const p = proj.patra[pi];
  const k = 10 / meritko;               // mm papíru na cm skutečnosti
  const o = { px: MM_NA_PX / k, barva: barvaTisk, tisk: true, vyber: new Set() };
  const r = sestavVykres(p, pi, o);
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  const pr = q => { minx = Math.min(minx, q.x); maxx = Math.max(maxx, q.x); miny = Math.min(miny, q.y); maxy = Math.max(maxy, q.y); };
  for (const q of r.prims) {
    if (q.t === 'p') q.pts.forEach(pr);
    else if (q.t === 'c') { pr({ x: q.x - q.r, y: q.y - q.r }); pr({ x: q.x + q.r, y: q.y + q.r }); }
    else if (q.t === 't') { const v = q.sw || q.s * o.px, w = sirkaTextu(q.txt, v) / 2 + v; pr({ x: q.x - w, y: q.y - w }); pr({ x: q.x + w, y: q.y + w }); }
  }
  if (!isFinite(minx)) { minx = 0; miny = 0; maxx = 100; maxy = 100; }
  const okraj = 8 / k;   // 8 mm
  return { prims: r.prims.filter(q => !(q.pl && q.f === 'mistnost') || true), o, k, bb: { x: minx - okraj, y: miny - okraj, w: maxx - minx + 2 * okraj, h: maxy - miny + 2 * okraj } };
}
const MERITKA = [10, 20, 25, 50, 75, 100, 150, 200, 250, 500, 1000];
function vhodneMeritko(pi, sirkaMm, vyskaMm) {
  for (const m of MERITKA) {
    const e = exportniVykres(pi, m);
    if (e.bb.w * e.k <= sirkaMm && e.bb.h * e.k <= vyskaMm) return m;
  }
  return 1000;
}

function svgText(pi, meritko, razitko) {
  const e = exportniVykres(pi, meritko);
  const { bb, k, o } = e;
  let extra = '';
  let h = bb.h;
  if (razitko) {
    const v = 3 / k;
    extra = `<text x="${r2(bb.x + 8 / k)}" y="${r2(bb.y + bb.h + 4 / k)}" style="font-size:${r3(v)}px;fill:#111">${esc(proj.nazev + ' – ' + proj.patra[pi].nazev + ' – M 1:' + meritko)}</text>`;
    h += 8 / k;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${r2(bb.w * k)}mm" height="${r2(h * k)}mm" viewBox="${r2(bb.x)} ${r2(bb.y)} ${r2(bb.w)} ${r2(h)}">\n<rect x="${r2(bb.x)}" y="${r2(bb.y)}" width="${r2(bb.w)}" height="${r2(h)}" fill="#ffffff"/>\n<g font-family="Arial, Helvetica, sans-serif">${doSvg(e.prims, o)}${extra}</g>\n</svg>`;
}
function meritkoExportu(pi) {
  let m = +$('#expMeritko').value;
  if (!m) m = vhodneMeritko(pi, 390, 270);
  return m;
}
function exportSvg() {
  const pi = proj.aktivni, m = meritkoExportu(pi);
  stahni(new Blob([svgText(pi, m, $('#expRazitko').checked)], { type: 'image/svg+xml' }), nazevSouboru(proj.patra[pi].nazev) + '.svg');
}
function exportPng() {
  const pi = proj.aktivni, m = meritkoExportu(pi);
  const s = svgText(pi, m, $('#expRazitko').checked);
  const sirMm = parseFloat(s.match(/width="([\d.]+)mm"/)[1]), vysMm = parseFloat(s.match(/height="([\d.]+)mm"/)[1]);
  let dpi = +$('#expDpi').value;
  const maxPx = 12000;
  dpi = Math.min(dpi, maxPx / (Math.max(sirMm, vysMm) / 25.4));
  const W = Math.round(sirMm / 25.4 * dpi), H = Math.round(vysMm / 25.4 * dpi);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H);
    URL.revokeObjectURL(url);
    c.toBlob(b => stahni(b, nazevSouboru(proj.patra[pi].nazev) + '.png'), 'image/png');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('PNG se nepodařilo vytvořit.', true); };
  img.src = url;
}

/* ---------- PDF ---------- */
let pismoPdf = null;
async function nactiPismoPdf() {
  if (pismoPdf !== null) return pismoPdf;
  try {
    const r = await fetch('fonty/LiberationSans-Bold.ttf');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    pismoPdf = btoa(bin);
  } catch { pismoPdf = ''; }
  return pismoPdf;
}
const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[²]/g, '2').replace(/[×]/g, 'x');
function hexRgb(h) {
  if (!h || h[0] !== '#') return [0, 0, 0];
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
const PAPIRY = { a4: [210, 297], a3: [297, 420], a2: [420, 594], a1: [594, 841] };
/* Vykreslí primitiva do PDF; X, Y převádějí bod výkresu na mm, k = mm papíru na jednotku výkresu. */
function kresliPrimsPdf(doc, prims, X, Y, k, px, txt) {
  for (const q of prims) {
    if (q.t === 'p') {
      if (q.pts.length < 2) continue;
      const f = q.f ? barvaTisk(q.f) : 'none', s = q.s ? barvaTisk(q.s) : 'none';
      if (f === 'none' && s === 'none') continue;
      if (f !== 'none') doc.setFillColor(...hexRgb(f));
      if (s !== 'none') { doc.setDrawColor(...hexRgb(s)); doc.setLineWidth((q.w || 1) * MM_NA_PX); }
      doc.setLineDashPattern(q.d && s !== 'none' ? q.d.map(x => x * MM_NA_PX) : [], 0);
      const x0 = X(q.pts[0]), y0 = Y(q.pts[0]);
      const rel = [];
      for (let i = 1; i < q.pts.length; i++) rel.push([X(q.pts[i]) - X(q.pts[i - 1]), Y(q.pts[i]) - Y(q.pts[i - 1])]);
      doc.lines(rel, x0, y0, [1, 1], f !== 'none' && s !== 'none' ? 'FD' : f !== 'none' ? 'F' : 'S', !!q.z);
    } else if (q.t === 'c') {
      const f = q.f ? barvaTisk(q.f) : 'none', s = q.s ? barvaTisk(q.s) : 'none';
      if (f !== 'none') doc.setFillColor(...hexRgb(f));
      if (s !== 'none') { doc.setDrawColor(...hexRgb(s)); doc.setLineWidth((q.w || 1) * MM_NA_PX); }
      doc.setLineDashPattern([], 0);
      doc.circle(X(q), Y(q), (q.rpx ? q.rpx * px : q.r) * k, f !== 'none' && s !== 'none' ? 'FD' : f !== 'none' ? 'F' : 'S');
    } else if (q.t === 't') {
      doc.setFontSize((q.sw ? q.sw * k : (q.s || 11) * MM_NA_PX) / 0.3528);
      doc.setTextColor(...hexRgb(barvaTisk(q.f || 'text')));
      const t = txt(q.txt), w = doc.getTextWidth(t), r = (q.r || 0) * Math.PI / 180;
      const posun = q.a === 'start' ? 0 : q.a === 'end' ? w : w / 2;
      doc.text(t, X(q) - Math.cos(r) * posun, Y(q) - Math.sin(r) * posun, { angle: -(q.r || 0) });
    }
  }
}
/* Rozdělaný dokument: strana(š, v) založí další list, txt upraví text podle dostupného písma. */
async function novyPdf() {
  if (!window.jspdf) throw new Error('Knihovna PDF se nenačetla – zkuste stránku obnovit.');
  const { jsPDF } = window.jspdf, pismo = await nactiPismoPdf(), D = { doc: null, txt: s => pismo ? String(s) : bezDiakritiky(s) };
  D.strana = (PW, PH) => {
    const or = PW >= PH ? 'landscape' : 'portrait';
    if (!D.doc) {
      D.doc = new jsPDF({ unit: 'mm', format: [PW, PH], orientation: or, compress: true });
      if (pismo) { D.doc.addFileToVFS('LiberationSans-Bold.ttf', pismo); D.doc.addFont('LiberationSans-Bold.ttf', 'LS', 'normal'); }
    } else D.doc.addPage([PW, PH], or);
    D.doc.setFont(pismo ? 'LS' : 'helvetica', 'normal');
    return D.doc;
  };
  return D;
}
const vyskaRazitka = 34;
/* Jeden list s půdorysem patra; profese = přepne vrstvy (jen po dobu kreslení). */
function listPudorysu(D, pi, profese, papir, razitko, cisloListu) {
  const puv = proj.vrstvy; let zmena = '';
  if (profese) proj.vrstvy = vrstvyProfese(profese, puv);
  try {
    const e0 = exportniVykres(pi, 100), naSirku = e0.bb.w >= e0.bb.h;
    const PW = naSirku ? papir[1] : papir[0], PH = naSirku ? papir[0] : papir[1];
    const okraj = 10, dostW = PW - 2 * okraj, dostH = PH - 2 * okraj - (razitko ? vyskaRazitka + 6 : 0);
    let m = +$('#expMeritko').value; const auto = !m;
    if (auto) m = vhodneMeritko(pi, dostW, dostH);
    let e = exportniVykres(pi, m);
    if (!auto && (e.bb.w * e.k > dostW || e.bb.h * e.k > dostH)) { m = vhodneMeritko(pi, dostW, dostH); zmena = proj.patra[pi].nazev + ' → 1:' + m; e = exportniVykres(pi, m); }
    const doc = D.strana(PW, PH), { bb, k } = e;
    const ox = okraj + (dostW - bb.w * k) / 2, oy = okraj + (dostH - bb.h * k) / 2;
    kresliPrimsPdf(doc, e.prims, q => ox + (q.x - bb.x) * k, q => oy + (q.y - bb.y) * k, k, e.o.px, D.txt);
    if (razitko) { kresliRazitko(doc, 'Půdorys – ' + proj.patra[pi].nazev + (profese ? ' – ' + W.preloz(jmenoProfese(profese)) : ''), 'M 1 : ' + m, PW, PH, okraj, D.txt, cisloListu); kresliLegendu(doc, pi, PW, PH, okraj, D.txt); }
  } finally { proj.vrstvy = puv; }
  return zmena;
}
function volbySady() {
  const out = [];
  for (const id in PROFESE) if (id !== 'vse' && proj.patra.some(p => maProfesi(p, id))) out.push([id, PROFESE[id].nazev]);
  if (souhrn().okruhy.seznam.length) out.push(['schema', '🗄️ Schéma rozvaděče']);
  if (proj.patra.some((p, pi) => geometrie(p, pi).mistnosti.length && p.prvky.some(e => PRVKY[e.typ] && PRVKY[e.typ].stena))) out.push(['pohledy', '🧭 Pohledy na stěny']);
  return out;
}
const sadaVypnute = new Set();
function vykresliVolbySady() {
  const el = $('#expSada'); el.hidden = $('#expObsah').value !== 'sada';
  el.innerHTML = volbySady().map(([k, t]) => `<label><input type="checkbox" data-sada="${k}"${sadaVypnute.has(k) ? '' : ' checked'}> ${t}</label>`).join('') || '<span class="info">Projekt je zatím prázdný.</span>';
  el.querySelectorAll('[data-sada]').forEach(i => { i.onchange = () => { if (i.checked) sadaVypnute.delete(i.dataset.sada); else sadaVypnute.add(i.dataset.sada); }; });
}
async function exportPdf() {
  const D = await novyPdf(), sada = $('#expObsah').value === 'sada';
  const papir = PAPIRY[$('#expPapir').value], razitko = $('#expRazitko').checked;
  const patra = sada || $('#expPatra').value === 'vse' ? proj.patra.map((_, i) => i) : [proj.aktivni];
  const chce = sada ? volbySady().map(x => x[0]).filter(k => !sadaVypnute.has(k)) : [];
  const listy = [];
  if (!sada) patra.forEach(pi => listy.push([pi, null]));
  else for (const id of chce) if (PROFESE[id]) patra.forEach(pi => { if (maProfesi(proj.patra[pi], id)) listy.push([pi, id]); });
  const maSchema = chce.includes('schema'), celkem = listy.length + (maSchema ? 1 : 0), zmenena = [];
  listy.forEach(([pi, prof], i) => { const z = listPudorysu(D, pi, prof, papir, razitko, celkem > 1 ? (i + 1) + '/' + celkem : ''); if (z && !zmenena.includes(z)) zmenena.push(z); });
  if (maSchema) {
    const s = window.PUDSCHEMA.schema(proj, souhrn().okruhy), PW = papir[1], PH = papir[0], k = Math.min(1, (PW - 20) / s.w, (PH - 26 - vyskaRazitka) / s.h);
    const doc = D.strana(PW, PH);
    kresliPrimsPdf(doc, s.prims.map(q => q.t === 't' ? Object.assign({}, q, { sw: q.sw || q.s * MM_NA_PX }) : q), q => 10 + q.x * k, q => 10 + q.y * k, k, MM_NA_PX, D.txt);
    if (razitko) kresliRazitko(doc, 'Jednopólové schéma rozvaděče', '', PW, PH, 10, D.txt, celkem > 1 ? celkem + '/' + celkem : '');
  }
  if (chce.includes('pohledy')) window.PUDPOHLEDY.listyPdf(D, proj.patra.map((_, i) => i));
  if ($('#expVykaz').checked) pridejVykazDoPdf(D);
  if (!D.doc) { toast('Není co exportovat – vyberte aspoň jeden výkres.', true); return; }
  D.doc.save(nazevSouboru(sada ? 'sada' : patra.length > 1 ? 'vse' : proj.patra[patra[0]].nazev) + '.pdf');
  if (zmenena.length) toast('Výkres se do zvoleného měřítka nevešel, použito: ' + zmenena.join(', '));
}
function kresliRazitko(doc, nadpis, meritko, PW, PH, okraj, txt, cisloListu) {
  const w = 128, h = vyskaRazitka, x = PW - okraj - w, y = PH - okraj - h, sl = x + 88;
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(20, 20, 20); doc.setLineWidth(0.35);
  doc.rect(x, y, w, h);
  for (const r of [10, 18, 26]) doc.line(x, y + r, x + w, y + r);
  doc.line(sl, y, sl, y + h);
  doc.setTextColor(20, 20, 20);
  const pis = (s, xx, yy, vel, sir) => { let v = vel; const t = txt(s); doc.setFontSize(v); while (v > 5 && doc.getTextWidth(t) > sir) doc.setFontSize(v -= 0.5); doc.text(t, xx, yy); };
  pis(proj.nazev || 'Projekt', x + 3, y + 7, 12, 82);
  pis(nadpis, x + 3, y + 15.4, 9.5, 82);
  pis([proj.misto && 'Místo: ' + proj.misto, proj.investor && 'Investor: ' + proj.investor].filter(Boolean).join(' · ') || 'Kóty v ' + (proj.jednotky === 'm' ? 'metrech' : proj.jednotky === 'mm' ? 'milimetrech' : 'centimetrech'), x + 3, y + 23.4, 8, 82);
  pis(proj.autor ? 'Vypracoval: ' + proj.autor : '', x + 3, y + 31.4, 8, 82);
  pis([proj.cislo && 'Č. ' + proj.cislo, cisloListu && 'List ' + cisloListu].filter(Boolean).join(' · '), sl + 3, y + 7, 9, 35);
  pis(meritko, sl + 3, y + 15.4, 9.5, 35);
  pis('Kóty: ' + proj.jednotky, sl + 3, y + 23.4, 8, 35);
  pis(new Date().toLocaleDateString('cs-CZ'), sl + 3, y + 31.4, 8, 35);
}
/* Legenda použitých sítí a značek ve spodním pruhu vlevo od razítka. */
function kresliLegendu(doc, pi, PW, PH, okraj, txt) {
  const p = proj.patra[pi], x = PW - okraj - 128;
  const site = [...new Set(p.rozvody.map(r => r.typ))].filter(t => proj.vrstvy[TYPY_ROZVODU[t].skup]);
  const znacky = proj.vrstvy.prvky ? [...new Set(p.prvky.map(e => e.typ))].filter(t => PRVKY[t] && proj.vrstvy[PRVKY[t].kat] !== false) : [];
  const polozky = site.map(t => ({ rozvod: t })).concat(znacky.map(t => ({ prvek: t })));
  if (!polozky.length) return;
  const sloupec = 56, radek = 5, pruhNahore = PH - okraj - vyskaRazitka, spodek = PH - okraj;
  let lx = x - 4 - sloupec, ly = pruhNahore + 3;
  doc.setFontSize(7.5);
  doc.setTextColor(40, 40, 40);
  for (const it of polozky) {
    if (ly > spodek) { ly = pruhNahore + 3; lx -= sloupec; }
    if (lx < okraj) break;
    if (it.rozvod) {
      const d = TYPY_ROZVODU[it.rozvod];
      doc.setDrawColor(...hexRgb(d.barva)); doc.setLineWidth(d.w * MM_NA_PX);
      doc.setLineDashPattern(d.dash ? d.dash.map(v => v * MM_NA_PX) : [], 0);
      doc.line(lx, ly - 1.2, lx + 12, ly - 1.2);
      doc.setLineDashPattern([], 0);
      doc.text(txt(d.nazev), lx + 15, ly);
    } else {
      kresliZnackuPdf(doc, it.prvek, lx + 6, ly - 1.4);
      doc.setTextColor(40, 40, 40);
      doc.text(txt(PRVKY[it.prvek].nazev), lx + 15, ly);
    }
    ly += radek;
  }
}
/* Značka prvku zmenšená do legendy (střed cx, cy v mm, nejvýš 10 × 4,4 mm). */
function kresliZnackuPdf(doc, typ, cx, cy) {
  const e = { typ, rot: 0, delka: 40 };
  const tvary = tvaryPrvku(e);
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const t of tvary) if (t.pts) for (const q of t.pts) { minx = Math.min(minx, q.x); maxx = Math.max(maxx, q.x); miny = Math.min(miny, q.y); maxy = Math.max(maxy, q.y); }
  const k = Math.min(0.3, 10 / (maxx - minx || 1), 4.4 / (maxy - miny || 1));
  const ox = cx - (minx + maxx) / 2 * k, oy = cy - (miny + maxy) / 2 * k;
  const bar = hexRgb(KAT_PRVKU[PRVKY[typ].kat].barva);
  doc.setDrawColor(...bar); doc.setFillColor(...bar);
  for (const t of tvary) {
    if (t.text) {
      doc.setFontSize(Math.max(3, t.vel * k / 0.3528)); doc.setTextColor(...bar);
      const tw = doc.getTextWidth(t.text);
      doc.text(t.text, ox + t.x * k - tw / 2, oy + t.y * k);
      continue;
    }
    doc.setLineWidth((t.w || 1) * 0.12);
    const rel = [];
    for (let i = 1; i < t.pts.length; i++) rel.push([(t.pts[i].x - t.pts[i - 1].x) * k, (t.pts[i].y - t.pts[i - 1].y) * k]);
    doc.lines(rel, ox + t.pts[0].x * k, oy + t.pts[0].y * k, [1, 1], t.f === 'b' ? 'FD' : 'S', !!t.z);
  }
  doc.setFontSize(7.5);
}
/* Výkaz jako tabulky na samostatných stránkách A4. */
function pridejVykazDoPdf(D) {
  const T = sestavVykaz().filter(t => t.radky.length), txt = D.txt;
  if (!T.length) return;
  const doc = D.strana(210, 297);
  let y = 18;
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(14); doc.text(txt('Výkaz – ' + (proj.nazev || 'projekt')), 15, y); y += 9;
  for (const t of T) {
    const radky = [t.hlavicka].concat(t.radky, t.pata ? [t.pata] : []);
    const sirky = t.hlavicka.map((_, i) => Math.max(...radky.map(r => String(r[i] || '').length)));
    const soucet = sirky.reduce((a, b) => a + b, 0) || 1;
    const sw = sirky.map(v => Math.max(12, 180 * v / soucet));
    const kor = 180 / sw.reduce((a, b) => a + b, 0);
    for (let i = 0; i < sw.length; i++) sw[i] *= kor;
    if (y > 260) { doc.addPage([210, 297], 'portrait'); y = 18; }
    doc.setFontSize(11); doc.text(txt(t.nadpis), 15, y); y += 6;
    doc.setFontSize(8);
    radky.forEach((r, ri) => {
      if (y > 285) { doc.addPage([210, 297], 'portrait'); y = 18; }
      let x = 15;
      if (ri === 0 || (t.pata && ri === radky.length - 1)) { doc.setFillColor(236, 239, 243); doc.rect(15, y - 3.6, 180, 5, 'F'); }
      r.forEach((c, ci) => {
        const s = txt(String(c == null ? '' : c));
        if (t.cisla.includes(ci)) doc.text(s, x + sw[ci] - 1.5 - doc.getTextWidth(s), y);
        else doc.text(s, x + 1.5, y);
        x += sw[ci];
      });
      doc.setDrawColor(210, 214, 220); doc.setLineWidth(0.15); doc.line(15, y + 1.4, 195, y + 1.4);
      y += 5;
    });
    y += 5;
  }
}

/* ---------- DXF (R12, milimetry) ---------- */
const BARVY_HLADIN = { STENY: 7, STENY_VYPLN: 8, OTVORY: 5, OTVORY_VYPLN: 8, KOTY: 3, MISTNOSTI: 2, NABYTEK: 8, PRVKY: 6, TEXT: 7, POPISY: 8 };
function dxfText(s) {
  return String(s).replace(/[^\x20-\x7e]/g, c => '\\U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
}
function exportDxf() {
  const pi = proj.aktivni;
  const e = exportniVykres(pi, 50);
  const S = 10;   // cm → mm
  const X = q => r3(q.x * S), Y = q => r3(-q.y * S);
  const out = [];
  const w = (kod, hod) => { out.push(String(kod), String(hod)); };
  const hladiny = new Set(['0']);
  for (const q of e.prims) if (q.L) hladiny.add(q.L);
  const barvaHl = L => {
    if (BARVY_HLADIN[L]) return BARVY_HLADIN[L];
    if (L.startsWith('ROZVOD_')) { const d = TYPY_ROZVODU[L.slice(7).toLowerCase()]; return d ? d.aci : 7; }
    return 7;
  };
  w(0, 'SECTION'); w(2, 'HEADER'); w(9, '$ACADVER'); w(1, 'AC1009'); w(9, '$INSUNITS'); w(70, 4); w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'TABLES');
  w(0, 'TABLE'); w(2, 'LTYPE'); w(70, 2);
  w(0, 'LTYPE'); w(2, 'CONTINUOUS'); w(70, 0); w(3, 'Solid line'); w(72, 65); w(73, 0); w(40, 0);
  w(0, 'LTYPE'); w(2, 'DASHED'); w(70, 0); w(3, '__ __ __'); w(72, 65); w(73, 2); w(40, 150); w(49, 100); w(49, -50);
  w(0, 'ENDTAB');
  w(0, 'TABLE'); w(2, 'LAYER'); w(70, hladiny.size);
  for (const L of hladiny) { w(0, 'LAYER'); w(2, L); w(70, 0); w(62, barvaHl(L)); w(6, 'CONTINUOUS'); }
  w(0, 'ENDTAB');
  w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'ENTITIES');
  for (const q of e.prims) {
    const L = q.L || '0';
    if (q.t === 'p') {
      if (!q.s || q.pts.length < 2) continue;   // výplně se do DXF nepřenášejí
      const lt = q.d ? 'DASHED' : null;
      if (q.pts.length === 2 && !q.z) {
        w(0, 'LINE'); w(8, L); if (lt) w(6, lt);
        w(10, X(q.pts[0])); w(20, Y(q.pts[0])); w(30, 0); w(11, X(q.pts[1])); w(21, Y(q.pts[1])); w(31, 0);
      } else {
        w(0, 'POLYLINE'); w(8, L); if (lt) w(6, lt); w(66, 1); w(10, 0); w(20, 0); w(30, 0); w(70, q.z ? 1 : 0);
        for (const b of q.pts) { w(0, 'VERTEX'); w(8, L); w(10, X(b)); w(20, Y(b)); w(30, 0); }
        w(0, 'SEQEND'); w(8, L);
      }
    } else if (q.t === 'c') {
      const r = q.rpx ? q.rpx * e.o.px : q.r;
      w(0, 'CIRCLE'); w(8, L); w(10, X(q)); w(20, Y(q)); w(30, 0); w(40, r3(r * S));
    } else if (q.t === 't') {
      const v = (q.sw || (q.s || 11) * e.o.px) * S * 0.72;
      const al = q.a === 'start' ? 0 : q.a === 'end' ? 2 : 1;
      w(0, 'TEXT'); w(8, L); w(10, X(q)); w(20, Y(q)); w(30, 0); w(40, r3(v)); w(1, dxfText(q.txt)); w(50, r3(-(q.r || 0)));
      if (al) { w(72, al); w(11, X(q)); w(21, Y(q)); w(31, 0); }
    }
  }
  w(0, 'ENDSEC'); w(0, 'EOF');
  stahni(new Blob([out.join('\r\n') + '\r\n'], { type: 'application/dxf' }), nazevSouboru(proj.patra[pi].nazev) + '.dxf');
}

/* ============================================================
   Podložený obrázek a kalibrace měřítka
   ============================================================ */
function nactiPodklad(soubor) {
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      // zmenšit velké skeny, ať se projekt vejde do úložiště
      const max = 2400, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const src = c.toDataURL('image/jpeg', 0.82);
      const p = P();
      p.podklad = { src, x: 0, y: 0, w: 1000, h: 1000 * c.height / c.width, op: 0.45 };
      proj.vrstvy.podklad = true;
      zmena(); prizpusobPohled();
      zacniKalibraci();
    };
    img.src = r.result;
  };
  r.readAsDataURL(soubor);
}
function zacniKalibraci() {
  if (!P().podklad) return;
  nastavNastroj('kalibrace');
  kresleni = { typ: 'kalibrace', a: null };
  toast('Klikněte na dva body obrázku se známou vzdáleností (třeba kótovanou stěnu).');
}
async function klikKalibrace(Pm) {
  if (!kresleni || kresleni.typ !== 'kalibrace') kresleni = { typ: 'kalibrace', a: null };
  if (!kresleni.a) { kresleni.a = Pm; return; }
  const a = kresleni.a, b = Pm;
  kresleni = null; nahledPrims = []; prekresliNahled();
  const d = V.dist(a, b);
  if (d < 1) { nastavNastroj('vyber'); return; }
  const v = await Dialog.zeptej('Skutečná vzdálenost bodů (' + jednotkaTxt() + ')', fmtRozmer(d));
  const skut = naCm(parseCislo(v));
  nastavNastroj('vyber');
  if (!(skut > 0)) return;
  const k = skut / d, pd = P().podklad;
  pd.x = a.x + (pd.x - a.x) * k; pd.y = a.y + (pd.y - a.y) * k; pd.w *= k; pd.h *= k;
  zmena(); prizpusobPohled();
  toast('Měřítko obrázku nastaveno. Teď můžete obkreslovat stěny.');
}

/* ============================================================
   Nabídka, dialogy, start
   ============================================================ */
function obnovVse() { pamet = { klic: null }; vykresliPatra(); prekresli(); panel(); lištaVoleb(); tlacitkaHistorie(); naplanujKontrolu(); }

function zavriNabidky() {
  $$('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
  $$('[data-nabidka]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
$$('[data-nabidka]').forEach(b => {
  b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-haspopup', 'true');
  b.addEventListener('click', e => {
    e.stopPropagation();
    const n = $('#' + b.dataset.nabidka), bylo = !n.hidden;
    zavriNabidky(); if (bylo) return;
    n.hidden = false; b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect();
    n.style.left = Math.max(8, Math.min(r.left, innerWidth - n.offsetWidth - 8)) + 'px'; n.style.top = (r.bottom + 4) + 'px';
  });
});
document.addEventListener('click', e => { if (!e.target.closest('.nabidka')) zavriNabidky(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('.nabidka:not([hidden])')) { e.stopImmediatePropagation(); zavriNabidky(); } }, true);
$$('#nabProjekt [data-akce]').forEach(b => b.onclick = () => {
  zavriNabidky();
  const a = b.dataset.akce;
  if (a === 'novy' || a === 'moje') window.PUDPROJEKTY.otevri(a);
  if (a === 'otevrit') $('#soubor').click();
  if (a === 'ulozit') ulozSoubor();
  if (a === 'podklad') $('#souborObr').click();
  if (a === 'podkladPryc') { P().podklad = null; zmena(); }
  if (a === 'elektro') { try { localStorage.setItem(KLIC, JSON.stringify(proj)); } catch { /* */ } window.open('elektroinstalace.html', '_blank'); }
});
$$('#nabAuto [data-auto]').forEach(b => b.onclick = () => { zavriNabidky(); automat(b.dataset.auto); });
function otevriExport() { vykresliVolbySady(); $('#oknoExport').showModal(); }
$('#expObsah').onchange = vykresliVolbySady;
$$('#vykazZalozky [data-vykaz]').forEach(b => b.onclick = () => ukazVykaz(b.dataset.vykaz));
$('#btnKontrola').onclick = () => { if (zalozka === 'kontrola' && $('#panel').classList.contains('otevreny') && innerWidth <= 760) $('#panel').classList.remove('otevreny'); else ukazZalozku('kontrola'); };
$('#btnPohledy').onclick = () => window.PUDPOHLEDY.otevri();
$('#soubor').onchange = e => { const f = e.target.files[0]; if (f) otevriSoubor(f); e.target.value = ''; };
$('#souborObr').onchange = e => { const f = e.target.files[0]; if (f) nactiPodklad(f); e.target.value = ''; };
$('#btnZpet').onclick = zpet;
$('#btnVpred').onclick = vpred;
$$('[data-nastroj]').forEach(b => b.onclick = () => nastavNastroj(b.dataset.nastroj));
$('#btnVykaz').onclick = () => ukazVykaz();
$('#vykazCsv').onclick = vykazCsv;
$('#btnExport').onclick = otevriExport;
$('#btn3d').onclick = () => window.PUDPROSTOR.otevri();
$('#btnNapoveda').onclick = () => $('#oknoNapoveda').showModal();
$('#panelBtn').onclick = () => $('#panel').classList.toggle('otevreny');
$('#zPlus').onclick = () => { const r = svg.getBoundingClientRect(); zoomKolem(r.width / 2, r.height / 2, 1.3); };
$('#zMinus').onclick = () => { const r = svg.getBoundingClientRect(); zoomKolem(r.width / 2, r.height / 2, 1 / 1.3); };
$('#zFit').onclick = prizpusobPohled;
$$('[data-zavrit]').forEach(b => b.onclick = () => b.closest('dialog').close());
$$('dialog.okno').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'okno3d') d.close(); }));
$$('[data-exp]').forEach(b => b.onclick = async () => {
  const f = b.dataset.exp;
  try {
    if (f === 'pdf') await exportPdf();
    if (f === 'svg') exportSvg();
    if (f === 'png') exportPng();
    if (f === 'dxf') exportDxf();
    if (f === 'json') ulozSoubor();
    if (f === 'csv') vykazCsv();
  } catch (e) { console.error(e); toast('Export selhal: ' + e.message, true); }
});
window.addEventListener('resize', () => { if (jeCely()) prizpusobPohled(); else nastavPohled(); });

function start() {
  nactiOvladani();
  let nacteno = false;
  try {
    const s = localStorage.getItem(KLIC);
    if (s) { const x = JSON.parse(s); if (x && Array.isArray(x.patra) && x.patra.length) { proj = doplnProjekt(x); nacteno = true; } }
  } catch { /* poškozená data nebo zakázané úložiště */ }
  if (!nacteno) { proj = doplnProjekt(vzorovyProjekt()); proj.netknuty = true; }
  ulozStav();
  vykresliPatra();
  nastavNastroj('vyber');
  prekresli(); panel(); aktualizujStav(); naplanujKontrolu();
  requestAnimationFrame(prizpusobPohled);
}

/* Rozhraní pro moduly pohledy.js, prostor.js, uloziste.js a pro testy */
window.PUDORYS = {
  get proj() { return proj; }, set proj(v) { proj = doplnProjekt(v); obnovVse(); },
  geometrie, normalizuj, pridejStenu, sestavVykres, sestavKoty, sestavVykaz, svgText, exportniVykres, vzorovyProjekt,
  prekresli, panel, zmena, obnovVse, posledni: () => posledni, vyber: () => vyber, nastavNastroj, pohled: () => pohled,
  naObrazovku, P, V, stupen, klavesy: () => klavesy, volby, nastavDelkuSteny, prizpusobPohled, vykazCsv, exportDxf, exportPdf, sloucitVUzlu,
  $, $$, W, doSvg, barvaObrazovka, barvaTisk, kresliKotu, kresliPrimsPdf, novyPdf, boxBodu, sirkaTextu, fmtRozmer, jednotkaTxt, naCm, zCm, fmtVstup, poleCislo, pridejHtml, toast, stahni,
  nazevSouboru, souhrn, nactiProjekt, automat, ukazZalozku, ukazVykaz, nastavProfesi, vrstvyProfese, vyberPotichu, prejdiNa, otocCelek, zrcadliCelek, material, nactiPismoPdf, MM_NA_PX, historie,
};

start();
})();
