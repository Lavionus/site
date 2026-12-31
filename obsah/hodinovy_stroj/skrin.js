/* ============================================================
   Hodinový stroj – skříň hodin (bez DOM, běží i v node).
   obal(M)  → všechno, co ve skříni zabírá místo: skutečné obrysy dílů, kyvadlo v plném rozkyvu, závaží nahoře i dole (body x, y a hloubka z)
   navrh(M) → vnitřní prostor, desky, dveře, sklo, rozpěrky, otvory ve dně budky a naměřené mezery ke stěnám
   Souřadnice jako stroj: střed číselníku = 0; 0, y nahoru, z dopředu od vnitřní strany zadní platiny.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', J = uzel ? require('./jadro.js') : window.HSTROJ, G = J.G, { ST, TAU } = G, f = J.f;
  const nahoru5 = x => Math.ceil(x / 5 - 1e-9) * 5;

  /** Kyvadlo jako tělesa: tyč (obdélník) a čočka (kruh) při natočení al (po směru hodin). */
  function kyvadloV(M, al) {
    const p = M.p, ky = M.kyvadlo, [x, y] = M.osy[4]; if (ky.chyba) return null; const s = p.tycS / 2, na = b => G.posun(G.otoc(b, -al), x, y);
    return { tyc: na([[-s, 20 - ky.delkaTyce], [s, 20 - ky.delkaTyce], [s, 20], [-s, 20]]), stred: na([[0, -ky.x]])[0], r: p.cockaD / 2 };
  }
  /** Tloušťka mosazné čočky (parabolický řez), mm. */
  const tlCocky = p => Math.max(p.tycT, 2 * p.cockaM / (8500 * Math.PI * (p.cockaD / 2000) ** 2) * 1000);
  /** Výchylka, se kterou se skříň počítá: větší z nastavené a odhadnuté, nejvýš co krok snese, a půl stupně navíc. */
  const rozkyv = M => Math.max(M.krok.A, Math.min(M.snese, M.pohon.rozkyv || 0)) + 0.5 * ST;

  function obal(M) {
    const { p, osy: O, vrstvy: Z } = M, v = [], add = (n, b, z0, z1, x) => v.push(Object.assign({ n, b, z0, z1 }, x)), kr = (n, i, r, z0, z1) => add(n, G.kruh(r, 48, O[i][0], O[i][1]), z0, z1);
    const JM = { z1: 'hnací kolo', z2: 'minutové kolo', z3: 'mezikolo', zm: 'střídavé kolo', zh: 'hodinové kolo' }; for (const k of M.kola) if (JM[k.id]) kr(JM[k.id], k.i, k.dv.ra, k.zs - k.t / 2, k.zs + k.t / 2);
    kr('krokové kolo', 3, p.R, Z.krok - p.tK / 2, Z.krok + p.tK / 2); for (const al of [-M.krok.A, 0, M.krok.A]) add('kotva', G.posun(M.krok.kotvaV(al), O[4][0], O[4][1] - M.krok.D), Z.krok - Z.tp / 2, Z.krok + Z.tp / 2);
    add('zadní platina', M.platiny.zadni.b, -p.tP, 0); add('přední platina', M.platiny.predni.b, Z.H, Z.H + p.tP); add('číselník', G.kruh(p.cifernik / 2, 120), Z.cif, Z.cif + Z.tCif); add('ručky', G.kruh(p.cifernik * 0.43, 60), Z.cif + Z.tCif, Z.konec);
    add('hřídel kotvy', G.kruh(p.hridel / 2, 12, ...O[4]), -p.tP - 25, 0);
    const A = rozkyv(M), zk = -p.tP - J.ZA, t = tlCocky(p) / 2; if (!M.kyvadlo.chyba) for (let i = 0; i <= 24; i++) { const k = kyvadloV(M, A * (i / 12 - 1)); add('tyč kyvadla', k.tyc, zk - p.tycT / 2, zk + p.tycT / 2, { kyv: 1 }); add('čočka kyvadla', G.kruh(k.r, 72, ...k.stred), zk - t, zk + t, { kyv: 1 }); }
    const W = M.zavesy; for (const [n, q] of [['závaží', W], ['protizávaží', W.protiz]]) if (q) for (const y of [q.y, q.yDole]) add(n, [[q.x - q.r, y - q.h], [q.x + q.r, y - q.h], [q.x + q.r, y], [q.x - q.r, y]], Math.min(W.zHore, W.zDole) - q.r, Math.max(W.zHore, W.zDole) + q.r, { zav: 1 });   // provaz se po bubnu posouvá i se závažím
    return v;
  }
  const meze = v => { const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 }, kdo = {}; for (const q of v) { const u = (k, x, s) => { if (s * x > s * b[k]) { b[k] = x; kdo[k] = q.n; } }; for (const [x, y] of q.b) { u('x0', x, -1); u('x1', x, 1); u('y0', y, -1); u('y1', y, 1); } u('z0', q.z0, -1); u('z1', q.z1, 1); } return { b, kdo }; };

  function navrh(M) {
    const { p, osy: O, vrstvy: Z } = M, typ = p.skrin, tS = p.tS, vu = p.vuleS, tZ = 9, tl = tlCocky(p), vse = obal(M), budka = typ === 'budka', yStroj = Math.min(...vse.filter(q => !q.kyv && !q.zav).flatMap(q => q.b.map(c => c[1])));
    const uvnitr = budka ? vse.filter(q => !q.zav).map(q => (q.kyv ? Object.assign({}, q, { b: orizni(q.b, yStroj - vu) }) : q)).filter(q => q.b.length) : vse, { b } = meze(uvnitr), S = { typ, tS, tZ, budka };
    // vnitřek: souměrný kolem svislé osy číselníku, protože na ní visí kyvadlo
    const W = nahoru5(2 * (Math.max(-b.x0, b.x1) + vu)), y1 = b.y1 + vu, yb = budka ? yStroj - vu : b.y0 - vu, H = nahoru5(y1 - yb), y0 = y1 - H, z0 = Math.min(b.z0, -p.tP - J.ZA - tl / 2) - 12, z1 = b.z1 + 12, D = nahoru5(z1 - z0), zc = z0 + D;
    Object.assign(S, { W, H, D, x0: -W / 2, x1: W / 2, y0, y1, z0, z1: zc, sokl: typ === 'stojaci' ? p.sokl : 0 });
    S.sirka = W + 2 * tS; S.vyska = H + 2 * tS + S.sokl; S.hloubka = D + tZ + tS; S.osaCiselniku = tS + S.sokl - y0;   // střed číselníku nad spodní hranou
    // dveře: rám tak široký, aby celý číselník zůstal vidět
    const ram = Math.max(22, Math.min(60, Math.floor(tS + (W - p.cifernik) / 2 - 3))), pricka = H > 1000 && !budka, yPr = -p.cifernik / 2 - 4 - ram; S.dvere = { ram, tl: tS, w: S.sirka, h: H + 2 * tS, svetlo: S.sirka - 2 * ram, pricka: pricka ? yPr : null };
    const horni = y1 + tS - ram, dolni = y0 - tS + ram; S.skla = (pricka ? [[yPr + ram, horni], [dolni, yPr]] : [[dolni, horni]]).map(([a, c]) => ({ w: S.dvere.svetlo + 14, h: c - a + 14, y0: a, y1: c }));
    S.ciselnikVidet = (S.dvere.svetlo - p.cifernik) / 2;
    // rozpěrky mezi zády skříně a zadní platinou stojí v ose sloupků; mezi nimi projde kyvadlo
    S.rozperka = -p.tP - z0; S.rozperky = M.platiny.sloupky; let mk = Infinity; if (!M.kyvadlo.chyba) for (let i = 0; i <= 40; i++) { const k = kyvadloV(M, rozkyv(M) * (i / 20 - 1)); for (const s of S.rozperky) mk = Math.min(mk, G.uvnitr(s, k.tyc) ? 0 : G.odObrysu(s, k.tyc) - 6, Math.hypot(s[0] - k.stred[0], s[1] - k.stred[1]) - k.r - 6); } S.mezeraRozperek = mk;
    // naměřené mezery: každý bod každého dílu proti vnitřním stěnám
    const { b: m, kdo } = meze(uvnitr); S.mezery = [['Levý bok', m.x0 - S.x0, kdo.x0], ['Pravý bok', S.x1 - m.x1, kdo.x1], ['Strop', S.y1 - m.y1, kdo.y1], budka ? ['Dno', yStroj - S.y0, vse.filter(q => !q.kyv && !q.zav).reduce((a, q) => { const y = Math.min(...q.b.map(c => c[1])); return y < a[0] ? [y, q.n] : a; }, [1e9, ''])[1]] : ['Dno', m.y0 - S.y0, kdo.y0], ['Záda', m.z0 - S.z0, kdo.z0], ['Sklo', S.z1 - m.z1, kdo.z1]].map(([stena, mm, dil]) => ({ stena, mm, dil }));
    if (budka) {   // ve dně výřez pro tyč kyvadla a pro provazy, pod budkou místo pro kyvadlo a závaží
      const A = rozkyv(M), hl = O[4][1] - (y0 - tS), xk = Math.tan(A) * hl + p.tycS / 2 / Math.cos(A) + 8, zk = -p.tP - J.ZA, q = M.zavesy, rl = p.buben + p.snura / 2, xs = (M.pohon.huygens ? [-rl, rl] : M.pohon.previs === 2 ? [-rl, -rl - 2 * q.rk] : [-rl]), zs = Z.poh.lana;
      S.otvory = [{ n: 'tyč kyvadla', x0: -xk, x1: xk, z0: zk - p.tycT / 2 - 5, z1: zk + p.tycT / 2 + 5 }, { n: 'provaz', x0: Math.min(...xs) - p.snura - 6, x1: Math.max(...xs) + p.snura + 6, z0: Math.min(...zs) - p.snura - 8 - (M.pohon.huygens ? 0 : M.pohon.sirB / 2), z1: Math.max(...zs) + p.snura + 8 + (M.pohon.huygens ? 0 : M.pohon.sirB / 2) }];
      const spod = Math.min(...vse.flatMap(k => k.b.map(c => c[1]))); S.podBudkou = y0 - tS - spod; S.zavaziPodDnem = y0 - tS - q.y; const o = S.otvory; S.mustek = o[1].z0 - o[0].z1;
    } else S.podBudkou = 0;
    S.dily = dily(S, p.tP); return S;
  }
  /** Část mnohoúhelníku nad vodorovnou přímkou y. */
  function orizni(b, y) { const v = []; b.forEach((p, i) => { const q = b[(i + 1) % b.length]; if (p[1] >= y) v.push(p); if ((p[1] >= y) !== (q[1] >= y)) v.push([p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]), y]); }); return v; }

  /* spoje: boky přes celou výšku, dno a strop mezi nimi na kolíky, záda v polodrážce 9 × 9 mm, dveře naložené zepředu */
  function dily(S, tP) {
    const { tS, tZ, W, H, D } = S, v = [], add = (nazev, ks, delka, sirka, tl, material, pozn = '') => v.push({ nazev, ks, delka: Math.round(delka * 10) / 10, sirka: Math.round(sirka * 10) / 10, tl, material, pozn });
    add('Bok', 2, H + 2 * tS + S.sokl, D + tZ, tS, 'masiv nebo spárovka', S.sokl ? 'dole vyříznout nožku, vzadu polodrážka 9 × 9 mm' : 'vzadu polodrážka 9 × 9 mm'); add('Strop', 1, W, D, tS, 'masiv nebo spárovka', 'mezi boky na kolíky'); add('Dno', 1, W, D, tS, 'masiv nebo spárovka', S.budka ? 's výřezy pro kyvadlo a provaz' : 'mezi boky na kolíky');
    if (S.sokl) add('Čelo soklu', 1, W, S.sokl, tS, 'masiv nebo spárovka', 'mezi boky, zapuštěné o 20 mm');
    add('Záda', 1, H + 2 * tS - 1, W + 18 - 1, tZ, 'překližka', 'do polodrážky; nesou stroj'); const d = S.dvere; add('Svislý vlys dveří', 2, d.h - 2, d.ram, tS, 'masiv', 'polodrážka 7 mm na sklo'); add('Vodorovný vlys dveří', d.pricka == null ? 2 : 3, d.svetlo - 2 + 50, d.ram, tS, 'masiv', 'z toho čepy 2 × 25 mm');
    S.skla.forEach((s, i) => add(S.skla.length > 1 ? (i ? 'Sklo dolní' : 'Sklo horní') : 'Sklo', 1, s.h - 2, s.w - 2, 3, 'sklo nebo plexisklo', 'v polodrážce s vůlí 1 mm dokola'));
    add('Rozpěrka stroje', 4, S.rozperka, 12, 12, 'kulatina Ø 12', `v ose sloupků, skrz ni šroub Ø 6 × ${Math.ceil((tZ + S.rozperka + tP + 18) / 5) * 5} mm`); return v;
  }
  function kontroly(M, S) {
    const v = [], ko = (stav, text, detail = '') => v.push({ stav, text, detail }), n = S.mezery.reduce((a, b) => (b.mm < a.mm ? b : a));
    ko(n.mm < 8 ? 'chyba' : 'ok', S.budka ? 'Stroj se do budky vejde' : 'Stroj, kyvadlo v plném rozkyvu i závaží nahoře a dole se vejdou', `nejtěsněji ${n.dil} – ${n.stena.toLowerCase()}: ${f(n.mm, 1)} mm`);
    if (S.mezeraRozperek < 0) ko('chyba', 'Kyvadlo naráží do rozpěrek stroje', 'Pomůže menší výchylka, užší tyč nebo větší poloměr bubnu.'); else ko(S.mezeraRozperek < 5 ? 'mez' : 'ok', 'Kyvadlo projde mezi rozpěrkami stroje', `zbývá ${f(S.mezeraRozperek, 1)} mm`);
    if (S.ciselnikVidet < 0) ko('mez', 'Rám dveří zakrývá kraj číselníku', `${f(-S.ciselnikVidet, 0)} mm po každé straně – přidejte volno kolem stroje`); else ko('ok', 'Číselník je ve dveřích celý vidět', `kolem zbývá ${f(S.ciselnikVidet, 0)} mm`);
    if (S.budka) { if (S.zavaziPodDnem < 0) ko('mez', 'Natažené závaží by zajelo do dna budky', `natahujte ho nejvýš po značku ${f(-S.zavaziPodDnem + 10, 0)} mm níž`); else ko('ok', 'Natažené závaží zůstane pod dnem', `${f(S.zavaziPodDnem, 0)} mm`); if (S.mustek < 6) ko('mez', 'Výřezy pro kyvadlo a provaz se spojí v jeden', ''); }
    if (S.vyska > 2300) ko('mez', `Skříň je vysoká ${f(S.vyska / 10, 0)} cm`, 'Změřte strop; kratší dráha závaží nebo kladka výšku zmenší.');
    if (S.osaCiselniku < 1200 && S.typ === 'stojaci') ko('mez', `Střed číselníku bude jen ${f(S.osaCiselniku / 10, 0)} cm nad podlahou`, 'Přidejte sokl, nebo zvolte nástěnnou skříň.');
    return v;
  }
  /** Kusovník pro stránku Řezný plán (formát kusovnik-v1). */
  function proReznyPlan(M, S) {
    const desky = new Map(), jm = d => `${d.material} ${f(d.tl)} mm`, dilce = S.dily.filter(d => !/sklo|kulatina/.test(d.material)).map(d => { if (!desky.has(jm(d))) desky.set(jm(d), { material: jm(d), delka: d.material === 'překližka' ? 2500 : 2400, sirka: d.material === 'překližka' ? 1250 : 600, tloustka: d.tl, vlakna: d.material !== 'překližka' }); return { nazev: d.nazev, delka: d.delka, sirka: d.sirka, ks: d.ks, material: jm(d), vlakna: d.material !== 'překližka', hrany: { d1: '', d2: '', s1: '', s2: '' }, pozn: d.pozn }; });
    return { format: 'kusovnik-v1', zdroj: 'Hodinový stroj', projekt: `${M.p.nazev} – skříň`, dilce, tyce: [{ nazev: 'Rozpěrka stroje', delka: Math.round(S.rozperka * 10) / 10, ks: 4, profil: 'kulatina Ø 12' }], desky: [...desky.values()] };
  }
  const API = { obal, meze, navrh, kontroly, kyvadloV, rozkyv, tlCocky, proReznyPlan, TAU }; if (uzel) module.exports = API; else window.HSTROJ_S = API;
})();
