/* vlocky/jadro.js – papírové vločky (skládaný klín) a řetězy figurek (harmonika). Bez DOM, i v node.
   Klín: vrchol v počátku, jedna hrana na ose x (úhel 0), druhá pod úhlem A = 180°/cípů; obě hrany jsou přehyby.
   Zářezy = mnohoúhelníky v jednotkách poloměru (1 = okraj vločky). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const FIGURKY = { panacek: 'panáček', panenka: 'panenka', andel: 'andílek', stromecek: 'stromeček', snehulak: 'sněhulák', srdce: 'srdce', hvezda: 'hvězda', kocka: 'kočka', domek: 'domek', kytka: 'kytička' };
  const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];

  /* ---------- vločka ---------- */
  function klin(p) {
    const A = Math.PI / p.cipy, n = 24, b = [[0, 0]];
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = A * t; let r = 1;
      if (p.okraj === 'hvezda') { const u = pol(1, 0), v = pol(p.cipy <= 5 ? 0.5 : 0.66, A), x = u[0] + (v[0] - u[0]) * t, y = u[1] + (v[1] - u[1]) * t; b.push([x, y]); continue; }
      if (p.okraj === 'zuby') r = 1 - 0.09 * Math.abs(((t * 3) % 1) * 2 - 1); else if (p.okraj === 'vlnky') r = 0.95 + 0.05 * Math.cos(t * 4 * Math.PI);
      b.push(pol(r, a));
    }
    return b;
  }
  function autoZarezy(p) {
    const r = Q.nahoda(p.seed), A = Math.PI / p.cipy, Z = [], poc = Math.round(2 + p.hustota / 100 * 5), st = p.styl;
    const tvar = (h, a, s, d) => {   // zářez od hrany h (0 / 1): střed a na poloměru, šířka s, hloubka d
      const u = h ? [Math.cos(A), Math.sin(A)] : [1, 0], v = h ? [Math.sin(A), -Math.cos(A)] : [0, 1], b = (x, y) => [u[0] * x + v[0] * y, u[1] * x + v[1] * y], z = -0.02;
      const k = st === 'mix' ? ['krystal', 'oblouky', 'sipky', 'listky'][Math.floor(r() * 4)] : st;
      if (k === 'oblouky') return [b(a - s / 2, z), ...Array.from({ length: 13 }, (_, i) => b(a - s / 2 * Math.cos(Math.PI * i / 12), d * Math.sin(Math.PI * i / 12))), b(a + s / 2, z)];
      if (k === 'sipky') return [b(a - s * 0.75, z), b(a + s * 0.15, d), b(a + s * 0.45, d), b(a + s * 0.1, z)];
      if (k === 'listky') return [b(a - s / 2, z), ...Array.from({ length: 9 }, (_, i) => { const t = i / 8; return b(a - s / 2 + s * t, d * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8)); }), b(a + s / 2, z)];
      return [b(a - s / 2, z), b(a, d), b(a + s / 2, z)];
    };
    const od = 0.2, kr = (0.98 - od) / poc;   // hrany se střídají, aby šly zářezy hluboko a nesetkaly se
    for (let h = 0; h < 2; h++) for (let i = 0; i < poc; i++) {
      const a = od + kr * (i + (h ? 0.75 : 0.25) + (r() - 0.5) * 0.16), sir = 2 * a * Math.tan(A / 2);
      Z.push(tvar(h, a, Math.min(kr * (0.72 + 0.33 * r()), sir * 1.6), sir * (0.5 + 0.34 * r())));
    }
    return Z;
  }
  const stred = p => (p.stred === 'kruh' ? [Q.kruh(0, 0, 0.09, 48)] : p.stred === 'hvezda' ? [[[0, 0], pol(0.16, 0), pol(0.07, Math.PI / p.cipy)], [[0, 0], pol(0.16, 0), pol(0.07, -Math.PI / p.cipy)]] : []);
  /** Rozloží klín na celou vločku; nech = jen největší souvislý kus. */
  function rozloz(K, p) {
    const V = [], A = Math.PI / p.cipy, siroky = Q.odsad(K, 0.03, false);
    for (let i = 0; i < p.cipy; i++) for (const z of [1, -1]) { const a = 2 * A * i, c = Math.cos(a), s = Math.sin(a); V.push(siroky.map(r => { const q = r.map(([x, y]) => [x * c - y * z * s, x * s + y * z * c]); return z < 0 ? q.reverse() : q; })); }
    return Q.sjednot(...V.map(o => o.filter(r => Q.obsah(r) > 0)), []).length ? kusyKlinu(V) : [];
  }
  function kusyKlinu(V) { // sjednocení včetně děr: vnější a díry každého dílu zvlášť
    const vne = V.flatMap(o => o.filter(r => Q.obsah(r) > 0)), dir = V.flatMap(o => o.filter(r => Q.obsah(r) < 0));
    return Q.kusy(Q.rozdil(Q.sjednot(vne), dir));
  }
  /** Přidává zářezy po jednom; který by vločku přestřihl nebo zúžil pod můstek, zmenší nebo vynechá.
      Stačí hlídat klín se zrcadlovými sousedy: celá vločka drží, když drží on a dotýká se obou přehybů. */
  function pridavej(p, Z, pevne) {
    const A = Math.PI / p.cipy, R = p.prumer / 2, d = p.mustek / 2 + 0.03, ca = Math.cos(2 * A), sa = Math.sin(2 * A), obr = O => O.map(r => r.slice().reverse()), mm = O => Q.mapuj(O, (x, y) => [x * R, y * R]), cely = mm([klin(p)]);
    const drzi = O => {
      const s = Q.odsad(O, 0.03, false), V = [s, obr(Q.mapuj(s, (x, y) => [x, -y])), obr(Q.mapuj(s, (x, y) => [x * ca + y * sa, x * sa - y * ca]))];
      const k = Q.kusy(Q.prunik(Q.odsad(Q.rozdil(Q.sjednot(V.flatMap(o => o.filter(r => Q.obsah(r) > 0))), V.flatMap(o => o.filter(r => Q.obsah(r) < 0))), -d), cely)).filter(x => x.plocha > 0.05);
      return k.length === 1 && k[0].obrys.some(b => b[1] < 0.02 && b[0] > 0.1 * R) && k[0].obrys.some(b => Math.abs(b[0] * Math.sin(A) - b[1] * Math.cos(A)) < 0.02 && b[0] > 0.1 * R);
    };
    let O = Q.rozdil(cely, mm(pevne)); const ven = [];
    if (!drzi(O)) return ven;
    Z.forEach((z, i) => {
      const u = i < Z.length / 2 ? [1, 0] : [Math.cos(A), Math.sin(A)], m = z.reduce((s, b) => s + (b[0] * u[0] + b[1] * u[1]) / z.length, 0), h = [m * u[0], m * u[1]];
      for (const k of [1, 0.82, 0.66, 0.5, 0.36]) { const q = z.map(b => [h[0] + (b[0] - h[0]) * k, h[1] + (b[1] - h[1]) * k]), N = Q.rozdil(O, mm([q])); if (drzi(N)) { O = N; ven.push(q); break; } }
    });
    return ven;
  }
  function vlocka(p) {
    const R = p.prumer / 2, mm = O => Q.mapuj(O, (x, y) => [x * R, y * R]), zaklad = mm([klin(p)]);
    const rucni = p.rucni || [], stredy = stred(p), pevne = [...rucni, ...stredy];
    let zar = p.auto ? pridavej(p, autoZarezy(p), pevne) : [];
    let K, kusy;
    for (;;) { // u špičky klínu odhad přes sousedy nestačí – kdyby střed upadl, vynechat zářez, který je mu nejblíž
      K = Q.rozdil(zaklad, mm([...zar, ...pevne])); kusy = rozloz(K, p); if (kusy.length < 2 || !zar.length) break;
      const v = zar.map(z => Math.min(...z.map(b => Math.hypot(b[0], b[1])))), k = v.indexOf(Math.min(...v)); zar = zar.filter((_, i) => i !== k);
    }
    const hl = kusy[0], ztr = kusy.slice(1).reduce((s, k) => s + k.plocha, 0);
    if (!hl) throw new Error('Z vločky nic nezbylo – uberte zářezy.');
    const O = [hl.obrys, ...hl.diry].map(r => Q.zjednodus(r, 0.04)).filter(r => r.length > 2 && Math.abs(Q.obsah(r)) > 0.05);
    const uz = Q.kusy(Q.odsad(O, -p.mustek / 2));
    return { obrys: O, klin: K, zaklad, zarezy: mm([...zar, ...rucni, ...stredy]), plocha: hl.plocha, ztraceno: ztr, uzke: !uz.length || uz[0].plocha < 0.93 * uz.reduce((s, k) => s + k.plocha, 0) || uz.reduce((s, k) => s + k.plocha, 0) < 1};
  }

  /* ---------- figurky do řetězu: výška 100, střed x = 0, ruce sahají za okraj dílu ---------- */
  function figurka(druh, W) {
    const k = Q.kruh, o = Q.obdelnik, pr = Q.pruh, h = W / 2 + 4, zr = b => b.concat(b.slice().reverse().map(([x, y]) => [-x, y]));
    const D = {
      panacek: () => [[k(0, 12, 12)], [o(-9, 22, 18, 40)], pr([[-h, 34], [0, 30], [h, 34]], 9), pr([[-5, 60], [-13, 96]], 10), pr([[5, 60], [13, 96]], 10), [o(-21, 92, 14, 8)], [o(7, 92, 14, 8)]],
      panenka: () => [[k(0, 13, 12)], pr([[-11, 12], [-18, 22]], 6), pr([[11, 12], [18, 22]], 6), [[[-7, 23], [7, 23], [8, 42], [24, 80], [-24, 80], [-8, 42]]], pr([[-h, 40], [0, 31], [h, 40]], 8), pr([[-8, 78], [-8, 96]], 8), pr([[8, 78], [8, 96]], 8), [o(-16, 92, 12, 8)], [o(4, 92, 12, 8)]],
      andel: () => [[k(0, 18, 11)], Q.rozdil([k(0, 5, 9)], [k(0, 5, 5.5)]), [o(-1.5, 5, 3, 8)], [[[-7, 27], [7, 27], [26, 98], [-26, 98]]], [Q.hladka(zr([[4, 34], [h * 0.6, 26], [h, 40], [h, 52], [h * 0.55, 62], [8, 56]]), true, 8)]],
      stromecek: () => [[[[0, 0], [16, 24], [9, 24], [25, 50], [15, 50], [h, 82], [-h, 82], [-15, 50], [-25, 50], [-9, 24], [-16, 24]]], [o(-6, 80, 12, 20)]],
      snehulak: () => [[k(0, 18, 12)], [k(0, 44, 18)], [k(0, 78, 22)], [o(-14, 5, 28, 4)], [o(-9, -4, 18, 11)], pr([[-h, 38], [0, 42], [h, 38]], 5)],
      srdce: () => [[Q.hladka([[0, 22], [14, 6], [h * 0.8, 10], [h, 30], [h * 0.86, 52], [0, 98], [-h * 0.86, 52], [-h, 30], [-h * 0.8, 10], [-14, 6]], true, 10)]],
      hvezda: () => [[Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 23 : 52; return [r * Math.cos(a), 52 + r * Math.sin(a)]; })], pr([[-h, 38], [h, 38]], 8)],
      kocka: () => [[k(0, 26, 17)], [[[-16, 24], [-15, 0], [-3, 12]]], [[[16, 24], [15, 0], [3, 12]]], [Q.hladka(zr([[9, 38], [18, 60], [21, 86], [16, 99], [2, 99]]), true, 8)], pr([[-h, 88], [0, 92], [h, 88]], 7)],
      domek: () => [[[[-20, 40], [0, 14], [20, 40], [20, 100], [-20, 100]]], [o(8, 14, 7, 20)], [o(-h, 88, 2 * h, 12)], ],
      kytka: () => [...Array.from({ length: 6 }, (_, i) => [k(16 * Math.cos(i * Math.PI / 3), 26 + 16 * Math.sin(i * Math.PI / 3), 10, 32)]), [k(0, 26, 12)], [o(-2.5, 40, 5, 60)], [Q.hladka(zr([[2, 72], [h * 0.6, 56], [h, 60], [h, 68], [h * 0.5, 80], [2, 84]]), true, 8)]],
    };
    let T = Q.sjednot(...(D[druh] || D.panacek)());
    if (druh === 'domek') T = Q.rozdil(T, [Q.obdelnik(-14, 48, 11, 13), Q.obdelnik(3, 48, 11, 13), Q.obdelnik(-5, 70, 10, 18)]);
    if (druh === 'snehulak') T = Q.mapuj(T, (x, y) => [x, y + 0]);
    if (druh === 'srdce') T = Q.sjednot(T, [o(-h, 24, 2 * h, 9)]), T = Q.rozdil(T, [Q.hladka([[0, 36], [8, 27], [17, 30], [18, 42], [0, 68], [-18, 42], [-17, 30], [-8, 27]], true, 8)]);
    if (druh === 'hvezda') T = Q.rozdil(T, [Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 20; return [r * Math.cos(a), 52 + r * Math.sin(a)]; })]);
    return T;
  }
  function retez(p) {
    const [aw, ah] = arch(p), sir = aw - 16, dil = p.dil, n = Math.max(2, Math.floor(sir / dil)), H = Math.min(p.vyskaFigurky, ah - 40), m = H / 104, W = dil / m;
    const f = Q.mapuj(Q.prunik(figurka(p.figurka, W), [Q.obdelnik(-W / 2, -6, W, 110)]), (x, y) => [(x + W / 2) * m, (y + 4) * m]);
    const dily = Array.from({ length: n }, (_, i) => Q.mapuj(f, (x, y) => [x + i * dil + (i ? -0.02 : 0), y])), vne = dily.flatMap(o => o.filter(r => Q.obsah(r) > 0)), dir = dily.flatMap(o => o.filter(r => Q.obsah(r) < 0));
    const cely = Q.rozdil(Q.sjednot(vne.map(r => r.map(([x, y]) => [x, y]))), dir), kusy = Q.kusy(Q.odsad(cely, 0.03, false));
    return { f, cely: kusy.length ? [kusy[0].obrys, ...kusy[0].diry].map(r => Q.zjednodus(r, 0.05)) : [], n, H, dil, kusu: kusy.length };
  }

  function arch(p) { const [a, b] = P.FORMATY[p.format] || P.FORMATY.A4; return p.druh === 'retez' ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)]; }
  const KROKY = { 4: 'Přeložte napůl, znovu napůl a pak rohem k rohu do trojúhelníku.', 8: 'Přeložte napůl, znovu napůl, do trojúhelníku a ještě jednou napůl.', 6: 'Přeložte napůl, pak na třetiny podle čar a celé ještě jednou napůl.', 12: 'Přeložte napůl, na třetiny podle čar, napůl a ještě jednou napůl.' };

  function sestav(p) {
    const archy = [], H = [], [w, h] = arch(p), novy = nazev => { const a = { w, h, nazev, prvky: [] }; archy.push(a); return a; };
    if (p.druh === 'retez') {
      const r = retez(p), a = novy(p.rozvrzeni === 'sablona' ? 'harmonika ke stříhání' : 'hotový řetěz'), pas = Math.max(1, Math.floor((h - 16) / (r.H + 6))), pocet = Math.min(pas, p.kusu);
      for (let i = 0; i < pocet; i++) {
        const x = (w - r.n * r.dil) / 2, y = 8 + i * (r.H + 6);
        if (p.rozvrzeni === 'sablona') {
          a.prvky.push(P.rez(P.obdelnik(x, y, r.n * r.dil, r.H)), P.tisk(P.posun(P.oblast(r.f), x, y), { vypln: '#dfe7f2', sila: 0.3 }));
          for (let j = 1; j < r.n; j++) a.prvky.push((j % 2 ? P.udoli : P.hora)(P.usecka(x + j * r.dil, y, x + j * r.dil, y + r.H)));
        } else { a.prvky.push(P.rez(P.posun(P.oblast(r.cely), x, y))); if (p.prehyby) for (let j = 1; j < r.n; j++) a.prvky.push(...prehybVe(r.cely, j * r.dil, r.H).map(([s, e]) => (j % 2 ? P.udoli : P.hora)(P.usecka(x + j * r.dil, y + s, x + j * r.dil, y + e)))); }
      }
      if (r.kusu !== 1) H.push({ uroven: 'varovani', text: 'Figurka se do tak úzkého dílu nevejde a řetěz se rozpadne – zvětšete šířku dílu, nebo zmenšete výšku.', pole: ['dil'] });
      if (p.vyskaFigurky > r.H + 0.01) H.push({ uroven: 'info', text: `Výška je omezená archem na ${Math.round(r.H)} mm.`, pole: ['vyskaFigurky'] });
      if (r.n > 8 && p.rozvrzeni === 'sablona') H.push({ uroven: 'varovani', text: `Harmonika bude mít ${r.n} vrstev – přes tolik papíru se špatně stříhá. Zvětšete šířku dílu.`, pole: ['dil'] });
      return { archy, hlaseni: H, vysledky: [['Figurek v řadě', String(r.n), `šířka dílu ${Math.round(r.dil)} mm`], ['Řad na archu', String(pocet)], ['Délka řady', `${Math.round(r.n * r.dil)} mm`]], retez: r };
    }
    const v = vlocka(p), R = p.prumer / 2;
    if (p.rozvrzeni !== 'sablona') {
      const o = Q.obal(v.obrys), s = Math.max(o[2] - o[0], o[3] - o[1]), sl = Math.max(1, Math.floor((w - 10) / (s + 3))), rad = Math.max(1, Math.floor((h - 10) / (s + 3))), na = sl * rad;
      const seedy = p.ruzne && p.auto; let i = 0;
      while (i < p.kusu) {
        const a = novy('hotové vločky');
        for (let k = 0; k < na && i < p.kusu; k++, i++) { const x = w / 2 + ((k % sl) - (sl - 1) / 2) * (s + 3), y = h / 2 + (Math.floor(k / sl) - (rad - 1) / 2) * (s + 3), q = seedy && i ? vlocka(Object.assign({}, p, { seed: p.seed + i })) : v; a.prvky.push(P.rez(P.posun(P.oblast(q.obrys), x, y))); }
      }
      if (s > w - 4) H.push({ uroven: 'varovani', text: `Vločka ${Math.round(s)} mm je širší než arch.`, pole: ['prumer'], oprava: { text: `nastavit ${Math.floor(w - 12)} mm`, pole: 'prumer', hodnota: Math.floor(w - 12) } });
    }
    if (p.rozvrzeni !== 'hotova') {
      const a = novy('papír ke složení a stříhání'), S = Math.min(w - 12, 2 * R + 6), cx = w / 2, cy = 8 + S / 2, m = Math.min(1, (S / 2 - 1) / R), A = Math.PI / p.cipy;
      a.prvky.push(P.rez(P.obdelnik(cx - S / 2, cy - S / 2, S, S)));
      for (let i = 0; i < 2 * p.cipy; i++) { const u = i * A - Math.PI / 2, d = S / 2 / Math.max(Math.abs(Math.cos(u)), Math.abs(Math.sin(u))); a.prvky.push((i % 2 ? P.hora : P.udoli)(P.usecka(cx, cy, cx + d * Math.cos(u), cy + d * Math.sin(u)))); }
      const c = Math.cos(-Math.PI / 2), s = Math.sin(-Math.PI / 2), otoc = O => Q.mapuj(O, (x, y) => [cx + (x * c - y * s) * m, cy + (x * s + y * c) * m]);
      const vystrih = Q.rozdil(v.zaklad, v.klin); a.prvky.push(P.tisk(P.oblast(otoc(vystrih)), { vypln: '#c9cfd8', sila: 0.2 }), P.tisk(P.oblast(otoc(v.klin)), { sila: 0.35 }));
      const kr = ['1. Vystřihněte čtverec.', '2. ' + (KROKY[p.cipy] || 'Skládejte střídavě podle čar jako vějíř se středem ve špičce.'), '3. Potištěný klín nechte navrchu a vystřihněte šedá místa přes všechny vrstvy.', '4. Odstřihněte i okraj za klínem, opatrně rozložte a vyžehlete mezi papíry.'];
      kr.forEach((t, i) => a.prvky.push(P.text(cx - S / 2, cy + S / 2 + 10 + i * 6.5, t, 3.8)));
      if (2 * p.cipy > 16) H.push({ uroven: 'varovani', text: `Složený papír bude mít ${2 * p.cipy} vrstev – použijte tenký papír, nebo ubrat cípy.`, pole: ['cipy'] });
      if (m < 0.999) H.push({ uroven: 'info', text: 'Vločka ke složení je zmenšená, aby se čtverec vešel na arch.', pole: ['prumer'] });
    }
    if (v.uzke) H.push({ uroven: 'varovani', text: `Některé spoje jsou užší než ${String(p.mustek).replace('.', ',')} mm a mohou se utrhnout.`, pole: ['mustek'] });
    if (v.ztraceno > v.plocha * 0.02) H.push({ uroven: 'varovani', text: 'Část vločky zářezy úplně oddělily, zůstal jen největší kus.', pole: ['hustota'] });
    if (p.prumer < 50 && p.rozvrzeni !== 'hotova') H.push({ uroven: 'info', text: 'Malou vločku je snazší vyříznout plotrem než stříhat ze složeného papíru.' });
    return { archy, hlaseni: H, vlocka: v, vysledky: [['Průměr', `${Math.round(p.prumer)} mm`], ['Cípů', String(p.cipy), `klín ${String(Math.round(1800 / p.cipy) / 10).replace('.', ',')}°, ${2 * p.cipy} vrstev papíru`], ['Zbude papíru', `${Math.round(100 * v.plocha / (Math.PI * R * R))} %`, 'z plochy kruhu'], ['Archů', String(archy.length)]] };
  }
  /** Úseky svislice x uvnitř oblasti (přehyb jen tam, kde je papír). */
  function prehybVe(O, x, H) { const y = []; for (const r of O) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][0] > x) !== (r[j][0] > x)) y.push(r[j][1] + (r[i][1] - r[j][1]) * (x - r[j][0]) / (r[i][0] - r[j][0])); y.sort((a, b) => a - b); const v = []; for (let i = 0; i + 1 < y.length; i += 2) if (y[i + 1] - y[i] > 0.3) v.push([y[i], Math.min(H, y[i + 1])]); return v; }
  function uprav(p) {
    p.rucni = (Array.isArray(p.rucni) ? p.rucni : []).slice(0, 80).map(z => (Array.isArray(z) ? z.slice(0, 300).filter(b => Array.isArray(b) && Number.isFinite(b[0]) && Number.isFinite(b[1])).map(b => [Math.max(-1, Math.min(2, b[0])), Math.max(-1, Math.min(2, b[1]))]) : [])).filter(z => z.length > 2);
  }
  const VYCHOZI = { druh: 'vlocka', cipy: 6, prumer: 180, okraj: 'hvezda', stred: 'ne', auto: true, styl: 'mix', hustota: 55, seed: 3, mustek: 2, rucni: [], rozvrzeni: 'oboje', kusu: 1, ruzne: true, format: 'A4', figurka: 'panacek', dil: 45, vyskaFigurky: 90, prehyby: true };
  const API = { FIGURKY, VYCHOZI, klin, autoZarezy, vlocka, figurka, retez, sestav, uprav };
  if (uzel) module.exports = API; else window.VLOCKY = API;
})();
