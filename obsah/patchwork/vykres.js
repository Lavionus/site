/* Patchwork – kresby a archy k tisku (bez DOM). Archy a prvky popisuje papir2d/vystup.js (PAPIR): mm, osa y dolů.
   prehled(), rezani(), siti() → listy k dece; sablony() a papir() → archy 1:1. Předloha pro šití přes papír je zrcadlová:
   látka leží na nepotištěné straně, hotový díl se tedy čte z rubu papíru. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const J = uzel ? require('./jadro.js') : window.PATCH, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR, A = uzel ? require('../papir2d/archy.js') : window.ARCHY;
  const { tisk, rez, text, lomena, usecka, obdelnik } = P;
  const jaz = () => !uzel && window.I18N && I18N.jazyk && I18N.jazyk !== 'cs';   // eslint-disable-line no-undef
  const tr = s => (!uzel && window.I18N && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const teckou = s => (jaz() ? s.replace(/(\d),(\d)/g, '$1.$2') : s);
  const mira = (v, pr, bez) => teckou(J.delkaText(v, pr.jednotky, bez));
  /** Velké rozměry (celá deka) na celé milimetry nebo osminy palce. */
  const miraV = (v, pr, bez) => mira(pr.jednotky === 'palce' ? Math.round(v / 3.175) * 3.175 : Math.round(v), pr, bez);
  const metry = (v, pr) => (pr.jednotky === 'palce' ? teckou(String(Math.ceil(v / 914.4 * 8 - 1e-6) / 8).replace('.', ',')) + ' yd' : teckou((v / 1000).toFixed(1).replace('.', ',')) + ' m');
  const uz = (x, y, t, vel, o) => text(x, y, t, vel, Object.assign({ uziv: true }, o));
  const ZN = 0.52, zkrat = (s, n) => (s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s);
  const zalom = (t, n) => { const R = []; let r = ''; for (const s of String(t).split(' ')) { if (r && (r + ' ' + s).length > n) { R.push(r); r = s; } else r = r ? r + ' ' + s : s; } return R.concat(r ? [r] : []); };
  const SEDA = '#666666', KRAJ = 11;

  /* ---------- popisy ---------- */
  /** Jak se díl řeže, slovy. */
  function popis(p, pr) {
    const f = v => mira(v, pr), g = v => mira(v, pr, true), ct = v => J.nahoru(v, J.KROK[pr.jednotky]);
    if (p.smer) {   // látka se směrem vzoru: rozměry v pořadí napříč × po délce látky
      if (p.druh === 'obd' && Math.abs(p.a - p.b) > 0.01) return `obdélník ${g(p.wh[0])} × ${f(p.wh[1])}, druhý rozměr po délce látky`; if (p.druh === 'hst') return `čtverec ${f(ct(p.s))}, rozříznout úhlopříčkou ${p.sklon} na 2 trojúhelníky, vzor po délce`; if (p.druh === 'sab') return 'podle šablony, vzor po délce látky'; }
    if (p.druh === 'obd') return Math.abs(p.a - p.b) < 0.01 ? `čtverec ${f(p.a)}` : `obdélník ${g(p.a)} × ${f(p.b)}`;
    if (p.druh === 'hst') return `čtverec ${f(ct(p.s))}, rozříznout úhlopříčkou na 2 trojúhelníky`;
    if (p.druh === 'qst') return `čtverec ${f(ct(p.s))}, rozříznout oběma úhlopříčkami na 4 trojúhelníky`;
    if (p.druh === 'roh') return Math.abs(p.a - p.b) < 0.01 ? `čtverec ${f(p.a)}, uříznout rohy ${f(p.odrez)} od kraje (${p.rohu}×)` : `obdélník ${g(p.a)} × ${f(p.b)}, uříznout rohy ${f(p.odrez)} od kraje (${p.rohu}×)`;
    if (p.druh === 'sab' && p.oblouk) return 'podle šablony, s obloukem'; if (p.druh === 'sab') { const n = p.hotovo.length; return `podle šablony, ${n === 3 ? 'trojúhelník' : n === 4 ? 'čtyřúhelník' : 'mnohoúhelník'}`; }
    if (p.druh === 'pas') return `pruh široký ${f(p.h)}, sešít na délku ${miraV(Math.ceil(p.celkem), pr)}`;
    if (p.druh === 'lem') return `lemovací pruh široký ${f(p.h)}, celkem ${miraV(Math.ceil(p.celkem), pr)}`;
    if (p.druh === 'zadni') return `zadní díl, pás přes celou šířku dlouhý ${miraV(p.panel[1], pr)}`;
    return '';
  }
  const KDE = { prouzek: 'proužky', roh: 'rohy proužků', okraj: 'okraj', rohokraje: 'rohy okraje', krajni: 'krajní trojúhelníky', rohovy: 'rohové trojúhelníky', lem: 'lem', zadni: 'zadní díl' };
  /** Písmena dílů bloku: {pismeno: [podle dílu], seznam: [{pis, r, rez, n}]}; stejný tvar a stejná látka = stejné písmeno. */
  function pismena(B, D, s) {
    const M = new Map(), pismeno = [];
    B.dily.forEach(d => { const r = J.rezDilu(B, d, D / B.n, s), k = d.r + '|' + r.key; if (!M.has(k)) M.set(k, { r: d.r, rez: r, n: 0, vzor: d }); M.get(k).n++; pismeno.push(k); });
    const S = [...M.entries()].sort((a, b) => a[1].r - b[1].r); S.forEach(([, v], i) => { v.pis = i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(39 + i); });
    return { pismeno: pismeno.map(k => M.get(k).pis), seznam: S.map(q => q[1]) };
  }
  const nazevBloku = z => (z.nazev ? z.nazev : tr(J.defBloku(z).nazev));
  /** Které látky se u bloku {i, D} v dece opravdu objevily, podle rolí: [Set]. */
  function latkyRoli(Q, u) { const R = []; for (const b of Q.bunky) if (b.b === u.i && (b.D || Q.D) === u.D) b.barvy.forEach((l, r) => { (R[r] = R[r] || new Set()).add(l); }); return R; }
  /** Kde se položka řezného plánu používá: [text…]. */
  function pouziti(pr, N, l, p) {
    const R = Object.keys(p.kde).filter(k => k !== 'blok').map(k => tr(KDE[k]));
    if (p.kde.blok) { const BL = new Map(); for (const u of J.pouziteV(pr, N.Q)) { const z = pr.bloky[u.i], role = latkyRoli(N.Q, u), S = pismena(J.defBloku(z), u.D, pr.svy).seznam.filter(q => (p.klice ? p.klice.has(q.rez.key) : q.rez.key === p.key) && role[q.r].has(l)); if (S.length) { const n = nazevBloku(z); BL.set(n, new Set([...(BL.get(n) || []), ...S.map(q => q.pis)])); } } for (const [n, S] of BL) R.unshift(n + ' ' + [...S].sort().join(', ')); }
    return R;
  }
  /** Popis řezu dílu q v soupisu bloku. Díl z látky se směrem vzoru se podle polohy v dece řeže různě, tam platí plán řezání. L = látky role. */
  function popisDilu(pr, N, q, L) {
    const smer = [...L].map(id => { const l = N.latky.find(x => x.l.id === id); return !!l && !!l.l.smer && l.polozky.some(p => p.smer && p.klice && p.klice.has(q.rez.key) && popis(p, pr) !== popis(q.rez, pr)); });
    return !smer.includes(true) ? tr(popis(q.rez, pr)) : smer.includes(false) ? tr(popis(q.rez, pr)) + '; ' + tr('látku se směrem vzoru podle plánu řezání') : tr('podle plánu řezání, záleží na směru vzoru');
  }
  const barvaR = (pr, z) => r => J.latka(pr, (z.barvy[r] || [])[0]).barva;
  const jasna = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140; };
  const cestaB = b => lomena(b, true);
  const plna = (b, barva, sila = 0.15, cara = '#555555') => tisk(cestaB(b), { vypln: barva, sila, barva: cara });
  const ctverecB = B => [[0, 0], [B.n, 0], [B.n, B.n], [0, B.n]];
  /** Díl bloku převedený funkcí f; u podkladu pod talířem se nekreslí pomocný řez od středu. */
  const plnaD = (B, d, f, barva) => (d.podklad ? [tisk(cestaB(f(d.b)), { vypln: barva, sila: 0 }), tisk(cestaB(f(ctverecB(B))), { sila: 0.15, barva: '#555555' })] : [plna(f(d.b), barva)]);
  const naList = (b, x, y, k) => b.map(([a, c]) => [x + a * k, y + c * k]);

  /** Největší místo pro písmeno: těžiště a poloměr vepsaný od těžiště. */
  function misto(b) { if (b.length > 14) return J.vnitrniBod(b); const t = J.teziste(b); let r = Infinity; b.forEach((p, i) => { const q = b[(i + 1) % b.length]; r = Math.min(r, Math.abs((q[0] - p[0]) * (t[1] - p[1]) - (q[1] - p[1]) * (t[0] - p[0])) / J.delka(p, q)); }); return { t, r }; }
  /** Blok do čtverce velikosti v: díly s barvou a případně písmeny. */
  function kresbaBloku(B, x, y, v, barva, pis) {
    const k = v / B.n, R = []; B.dily.forEach((d, i) => { const b = naList(d.b, x, y, k); R.push(...plnaD(B, d, q => naList(q, x, y, k), barva(d.r))); if (pis) { const m = misto(b), h = Math.min(4, m.r * 1.5); if (h > 1.1) R.push(uz(m.t[0], m.t[1] + h * 0.36, pis[i], h, { kotva: 'middle', barva: jasna(barva(d.r)) ? '#111111' : '#ffffff' })); } }); return R;
  }

  /* ---------- skládání listů ---------- */
  function sazec(pr, nadpis, o) {
    const F = P.arch(o.format || 'A4', false).w, H = P.arch(o.format || 'A4', false).h, L = [], sirka = F - 2 * KRAJ; let a = null, y = 0;
    const novy = () => { a = P.arch(o.format || 'A4', false, nadpis); L.push(a); a.prvky.push(uz(KRAJ, KRAJ + 3, tr(nadpis), 4.6, { tucne: true }), uz(F - KRAJ, KRAJ + 3, zkrat(pr.nazev, 40), 3.2, { kotva: 'end', barva: SEDA }), tisk(usecka(KRAJ, KRAJ + 5.5, F - KRAJ, KRAJ + 5.5), { sila: 0.25, barva: '#999999' })); y = KRAJ + 9; };
    const misto = h => { if (!a || y + h > H - KRAJ) novy(); return y; }, dal = h => { y += h; };
    const radek = (t, vel = 3.4, op) => { misto(vel * 1.45); a.prvky.push(uz(KRAJ + ((op || {}).x || 0), y + vel, t, vel, op)); dal(vel * 1.45); };
    const odstavec = (t, vel = 3.4, op) => { const x = (op || {}).x || 0, n = Math.floor((sirka - x) / (vel * ZN)); let r = ''; for (const s of String(t).split(' ')) { if ((r + ' ' + s).length > n && r) { radek(r, vel, op); r = s; } else r = r ? r + ' ' + s : s; } if (r) radek(r, vel, op); };
    return { L, F, H, sirka, misto, dal, radek, odstavec, dej: (...p) => a.prvky.push(...p), get y() { return y; }, novy };
  }
  /** Tabulka: sloupce [{t, w (podíl), k?: 'end'}], řádky [[…]], barvy = barva políčka na začátku řádku. */
  function tabulka(S, sl, radky, barvy) {
    const w = sl.reduce((q, s) => q + s.w, 0), X = [], x0 = KRAJ; let x = x0; for (const s of sl) { X.push(x); x += s.w / w * S.sirka; } X.push(x);
    const bunka = (t, i) => { const n = Math.max(3, Math.floor((X[i + 1] - X[i] - 2) / (3.1 * ZN))), R = []; let r = ''; for (const s of String(t).split(' ')) { if (r && (r + ' ' + s).length > n) { R.push(r); r = s; } else r = r ? r + ' ' + s : s; } R.push(r); return R.map(q => zkrat(q, n + 2)); };
    const hlava = () => { S.misto(22); sl.forEach((s, i) => S.dej(uz(s.k === 'end' ? X[i + 1] - 1.5 : X[i] + (barvy && !i ? 6 : 0.5), S.y + 3, tr(s.t), 2.7, { kotva: s.k === 'end' ? 'end' : 'start', barva: SEDA }))); S.dal(4.2); S.dej(tisk(usecka(x0, S.y, x0 + S.sirka, S.y), { sila: 0.2, barva: '#999999' })); };
    hlava();
    radky.forEach((r, j) => {
      const C = r.map((t, i) => bunka(t, i)), h = Math.max(...C.map(c => c.length)) * 4 + 1.4, L0 = S.L.length; S.misto(h); if (S.L.length !== L0) hlava(); const y = S.y;
      if (barvy) S.dej(tisk(obdelnik(x0 + 0.5, y + 1, 4, 3.4), { vypln: barvy[j], sila: 0.15 }));
      C.forEach((c, i) => c.forEach((t, k) => S.dej(uz(sl[i].k === 'end' ? X[i + 1] - 1.5 : X[i] + (barvy && !i ? 6 : 0.5), y + 3.9 + k * 4, t, 3.1, { kotva: sl[i].k === 'end' ? 'end' : 'start' }))));
      S.dal(h); S.dej(tisk(usecka(x0, S.y, x0 + S.sirka, S.y), { sila: 0.1, barva: '#cccccc' }));
    });
    S.dal(3);
  }

  /* ---------- list s dekou ---------- */
  function kresbaDeky(pr, Q, x, y, w, h, o = {}) {
    const k = Math.min(w / Q.w, h / Q.h), x0 = x + (w - Q.w * k) / 2, tenka = Math.min(0.12, 2.2 * k), R = [], C = new Map();
    for (const d of Q.dily) { const b = o.bila || J.latka(pr, d.l).barva; if (d.obrys) { R.push(tisk(cestaB(naList(d.b, x0, y, k)), { vypln: b, sila: 0 }), tisk(cestaB(naList(d.obrys, x0, y, k)), { sila: tenka, barva: '#777777' })); continue; } if (!C.has(b)) C.set(b, []); C.get(b).push(...cestaB(naList(d.b, x0, y, k))); }
    for (const [b, c] of C) R.push(tisk(c, { vypln: b, sila: tenka, barva: '#777777' }));
    R.push(tisk(obdelnik(x0, y, Q.w * k, Q.h * k), { sila: 0.3, barva: o.bila ? '#777777' : J.latka(pr, pr.lem.latka).barva })); return { prvky: R, k, x0, vyska: Q.h * k };
  }
  const koupit = (l, pr) => (!l.plan.pruhy.length && !l.plan.nevejde.length ? 'stačí zbytky' : l.list ? `${l.kusu}× čtvrtka ${mira(l.W, pr, true)} × ${mira(l.list, pr)}` : l.koupit < 1 ? 'máte doma' : metry(l.koupit, pr)), delkaPlanu = (l, pr) => (!l.plan.pruhy.length ? '–' : l.list ? tr(`${l.plan.listu} ks`) : miraV(l.plan.vyska, pr));
  function prehled(pr, N, o = {}) {
    const S = sazec(pr, 'Deka', o), Q = N.Q; S.misto(140); const K = kresbaDeky(pr, Q, KRAJ, S.y, S.sirka, Math.min(150, S.H * 0.5)); S.dej(...K.prvky); S.dal(K.vyska + 6);
    S.radek(tr(`Hotový rozměr ${miraV(Q.w, pr, true)} × ${miraV(Q.h, pr)}`), 4, { tucne: true });
    if (Q.med) S.odstavec(tr(`Středový blok ${mira(Q.bunky[0].D, pr)}, ostatní bloky ${mira(pr.D, pr)}.`)); S.odstavec(tr(`Bloků ${Q.bunky.length}, velikost bloku ${mira(pr.D, pr)}, přídavek na švy ${mira(pr.svy, pr)}, dílů ${N.dilu}.`)); S.dal(2);
    tabulka(S, [{ t: 'Látka', w: 5 }, { t: 'Šířka', w: 2, k: 'end' }, { t: 'Koupit', w: 4, k: 'end' }, { t: 'Vyjde plán', w: 2.4, k: 'end' }], N.latky.map(l => [l.l.nazev, mira(l.l.sirka || (l.list ? 550 : pr.sirkaLatky), pr), tr(koupit(l, pr)), delkaPlanu(l, pr)]), N.latky.map(l => l.l.barva));
    S.odstavec(tr(`Výplň: ${miraV(N.vypln.w, pr, true)} × ${miraV(N.vypln.h, pr)} (přesah ${mira(pr.zadni.presah, pr)} na každé straně).`));
    if (N.zadni) S.odstavec(tr(`Zadní díl: ${N.zadni.kusu}× pás dlouhý ${miraV(N.zadni.delka, pr)}, sešít vedle sebe.`));
    S.odstavec(tr(N.latky.some(l => l.list) ? `U metráže je v množství ke koupi rezerva ${pr.rezerva} % a zaokrouhlení nahoru, u čtvrtek jen celé kusy.` : `V množství ke koupi je rezerva ${pr.rezerva} % a zaokrouhlení nahoru.`), 3, { barva: SEDA });
    return S.L;
  }

  /* ---------- řezný plán ---------- */
  /** Jeden nařezaný kus i s čarami, podle kterých se dělí, a s číslem položky. f = převod do listu, k = měřítko. */
  function kresbaKusu(L, q, f, k, B, tm) {
    const R = [];
    const I = L.polozky[q.id], b = q.b ? f(q.b) : f([[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]]); R.push(plna(b, B, 0.12));
    if (I.druh === 'hst' || I.druh === 'qst') { const u = I.sklon === '/'; if (!u) R.push(tisk(usecka(b[0][0], b[0][1], b[2][0], b[2][1]), { sila: 0.1, barva: tm })); if (u || I.druh === 'qst') R.push(tisk(usecka(b[1][0], b[1][1], b[3][0], b[3][1]), { sila: 0.1, barva: tm })); }
    if (I.druh === 'roh') { const c = I.odrez * k, V = [[b[0], 1, 1], [b[1], -1, 1], [b[2], -1, -1], [b[3], 1, -1]], ot = q.w < q.h - 1e-6 ? 1 : 0; for (const r of I.ktere) { const [u, sx, sy] = V[(r + ot) % 4]; R.push(tisk(usecka(u[0] + sx * c, u[1], u[0], u[1] + sy * c), { sila: 0.1, barva: tm })); } }   // ot: kus položený na výšku je otočený o 90°
    const v = Math.min(3.2, q.h * k * 0.6, q.w * k * 0.6), t = q.b ? misto(b).t : [b[0][0] + (I.druh === 'qst' ? q.w * k / 2 : q.w * k * (I.druh === 'hst' ? (I.sklon === '/' ? 0.3 : 0.7) : 0.5)), b[0][1] + q.h * k * (I.druh === 'qst' ? 0.25 : I.druh === 'hst' ? 0.35 : 0.5)]; if (v > 0.9) R.push(uz(t[0], t[1] + v * 0.36, String(q.id + 1), v, { kotva: 'middle', barva: tm }));
    return R;
  }
  /** Zbytky z domova s nařezanými kusy, vedle sebe do šířky W: {prvky, h}. Popis nad každým: rozměr. */
  function kresbaZbytku(pr, L, x, y, W) {
    const B = L.l.barva, tm = jasna(B) ? '#111111' : '#ffffff', R = [], mx = Math.max(...L.zbytky.map(l => Math.max(l.w, 1))), k = Math.min(0.2, W / mx); let px = x, py = y, rh = 0;
    for (const l of L.zbytky) {
      const w = Math.max(l.w * k, 22), h = l.h * k; if (px > x && px + w > x + W + 1e-6) { px = x; py += rh + 7; rh = 0; }
      R.push(uz(px, py + 3, `${mira(l.w, pr, true)} × ${mira(l.h, pr)}`, 2.5, { barva: SEDA }), tisk(obdelnik(px, py + 4, l.w * k, h), { vypln: '#eeeeee', sila: 0.15, barva: '#888888' })); for (const q of l.kusy) R.push(...kresbaKusu(L, q, b => naList(b, px, py + 4, k), k, B, tm)); px += w + 4; rh = Math.max(rh, h);
    }
    return { prvky: R, h: py + rh + 7 - y, k };
  }
  /** Kresba plánu jedné látky: {prvky, w, h}. Do kusů se píše číslo položky. */
  function kresbaPlanu(pr, L, x, y, k, odY = 0, doY = Infinity, list = 0) {
    const R = [], B = L.l.barva, tm = jasna(B) ? '#111111' : '#ffffff', h = Math.min(doY, L.list || L.plan.vyska) - odY; R.push(tisk(obdelnik(x, y, L.W * k, h * k), { vypln: '#eeeeee', sila: 0.15, barva: '#888888' }));
    for (const p of L.plan.pruhy) {
      if ((L.list ? p.list : 0) !== list || p.y < odY - 1e-6 || p.y >= doY - 1e-6) continue; const f = b => naList(b.map(([a, c]) => [a, c - odY]), x, y, k);
      for (const q of p.kusy) R.push(...kresbaKusu(L, q, f, k, B, tm));
      if (p.x < 1e-6) R.push(tisk(usecka(x, y + (p.y + p.h - odY) * k, x + L.W * k, y + (p.y + p.h - odY) * k), { sila: 0.18, barva: '#444444' }));
    }
    return { prvky: R, w: L.W * k, h: h * k };
  }
  const jeZadni = (L, p) => p.kusy.every(q => L.polozky[q.id].druh === 'zadni');
  /** Pruhy přes celou šířku k napsání: [{h, n, y}] v pořadí řezání; pásy zadního dílu zvlášť (zadni(L)), nekreslí se v měřítku. */
  const zadniPasy = L => L.plan.pruhy.filter(p => jeZadni(L, p));
  const pruhyPres = L => { const R = []; for (const p of L.plan.pruhy.filter(q => q.x < 1e-6 && !jeZadni(L, q)).sort((a, b) => a.list - b.list || a.y - b.y)) { const z = R[R.length - 1]; if (z && Math.abs(z.h - p.h) < 0.01 && z.list === p.list) z.n++; else R.push({ h: p.h, n: 1, y: p.y, list: p.list }); } return R; };
  const radkyPlanu = (pr, N, L) => L.polozky.map(p => [`${p.id + 1}`, tr(popis(p, pr)), p.zeZbytku ? tr(p.ctvercu ? `${p.ctvercu} ks → ${p.n} ks, ze zbytků ${p.zeZbytku} ks` : `${p.n} ks, ze zbytků ${p.zeZbytku} ks`) : p.druh === 'hst' || p.druh === 'qst' ? tr(`${p.ctvercu} ks → ${p.n} ks`) : p.druh === 'pas' ? tr(`${p.pasu || 0} ks → ${p.n} ks`) : p.druh === 'lem' ? tr(`${p.pasu || 0} ks`) : `${p.n}`, pouziti(pr, N, L.l.id, p).join('; ')]);
  function rezani(pr, N, o = {}) {
    const S = sazec(pr, 'Plán řezání', o);
    S.odstavec(tr('Řezané rozměry už mají přídavek na švy. Napřed pruhy přes celou šířku látky, z nich díly. Čísla v kresbě odpovídají tabulce.'), 3.2, { barva: SEDA }); S.dal(2);
    N.latky.forEach(L => {
      const prvni = pruhyPres(L)[0], vys = L.zbytky.length ? 5 + kresbaZbytku(pr, Object.assign({}, L, { zbytky: L.zbytky.slice(0, 1) }), KRAJ, 0, S.sirka).h : L.list ? L.list * 0.12 + 3 : zadniPasy(L).length ? 12 : prvni ? 4 + prvni.h * Math.min((S.sirka - 26) / L.W, 0.5) : 0;
      S.misto(Math.max(50, Math.min(S.H - 2 * KRAJ - 10, 8.5 + vys))); const y = S.y;   // nadpis látky nesmí zůstat sám dole
      S.dej(tisk(obdelnik(KRAJ, y, 5, 5), { vypln: L.l.barva, sila: 0.2 }), uz(KRAJ + 7, y + 4.2, zkrat(L.l.nazev, 40), 4.2, { tucne: true }), uz(S.F - KRAJ, y + 4.2, tr(`využitelná šířka ${mira(L.W, pr)}, délka ${delkaPlanu(L, pr)}`), 3.1, { kotva: 'end', barva: SEDA })); S.dal(8);
      if (L.zbytky.length) { S.radek(tr('Ze zbytků, které máte doma'), 3.2, { tucne: true }); let i = 0; while (i < L.zbytky.length) { let j = i + 1; const kr = m => kresbaZbytku(pr, Object.assign({}, L, { zbytky: L.zbytky.slice(i, m) }), KRAJ, 0, S.sirka).h; if (kr(j) > S.H - KRAJ - S.y) S.novy(); while (j < L.zbytky.length && kr(j + 1) <= S.H - KRAJ - S.y) j++; const q = kresbaZbytku(pr, Object.assign({}, L, { zbytky: L.zbytky.slice(i, j) }), KRAJ, S.y, S.sirka); S.dej(...q.prvky); S.dal(q.h); i = j; } S.dal(2); }
      const k = Math.min((S.sirka - 26) / L.W, 0.5);
      if (L.list) { const sl = Math.max(1, Math.floor(S.sirka / (L.W * 0.12 + 4))); for (let i = 0; i < L.plan.listu; i += sl) { const v = L.list * 0.12; S.misto(v + 3); for (let j = i; j < Math.min(L.plan.listu, i + sl); j++) S.dej(...kresbaPlanu(pr, L, KRAJ + (j - i) * (L.W * 0.12 + 4), S.y, 0.12, 0, L.list, j).prvky); S.dal(v + 3); } } else {
        const Z = zadniPasy(L); if (Z.length) { S.misto(12); S.dej(plna([[KRAJ, S.y], [KRAJ + L.W * k, S.y], [KRAJ + L.W * k, S.y + 9], [KRAJ, S.y + 9]], L.l.barva), uz(KRAJ + L.W * k / 2, S.y + 5.7, tr(`${Z[0].kusy[0].id + 1} – zadní díl, ${Z.length}× ${miraV(Z[0].h, pr)}, není v měřítku`), 3, { kotva: 'middle', barva: jasna(L.l.barva) ? '#111111' : '#ffffff' })); S.dal(12); }
        const R = pruhyPres(L); let i = 0, volno = S.H - KRAJ - S.y; const max = (S.H - 2 * KRAJ - 12) / k;
        while (i < R.length) {
          const od = R[i].y, cely = volno >= S.H - 2 * KRAJ - 24; let kon = od, j = i, kk = k;
          for (; j < R.length; j++) {
            const c = R[j], zb = volno - 4 - (kon - od) * k, n = Math.floor(zb / (c.h * k) + 1e-6);
            if (n < c.n) { if (n < 1 || (n < 2 && j > i)) break; R.splice(j, 1, Object.assign({}, c, { n }), Object.assign({}, c, { n: c.n - n, y: c.y + n * c.h })); kon += n * c.h; j++; break; }
            kon += c.h * c.n;
          }
          if (j === i) { if (!cely) { S.novy(); volno = S.H - KRAJ - S.y; continue; } const c = R[i]; if (c.n > 1) R.splice(i, 1, Object.assign({}, c, { n: 1 }), Object.assign({}, c, { n: c.n - 1, y: c.y + c.h })); kon = od + c.h; kk = Math.min(k, max / c.h * k, (volno - 4) / c.h); j = i + 1; }
          const q = kresbaPlanu(pr, L, KRAJ, S.y, kk, od, kon); S.dej(...q.prvky); let py = -9; for (let m = i; m < j; m++) { const yy = Math.max(py + 3.2, S.y + (R[m].y - od + R[m].h * R[m].n / 2) * kk + 1); S.dej(uz(KRAJ + q.w + 1.5, yy, `${R[m].n}× ${mira(R[m].h, pr)}`, 2.7)); py = yy; } S.dal(Math.max(q.h, py - S.y) + 3); i = j; volno = S.H - KRAJ - S.y;
        }
      }
      tabulka(S, [{ t: 'Č.', w: 0.7 }, { t: 'Nařezat', w: 6 }, { t: 'Počet', w: 2.6 }, { t: 'Kam patří', w: 4 }], radkyPlanu(pr, N, L)); S.dal(3);
    });
    return S.L;
  }

  /* ---------- postup šití ---------- */
  /** Kresba kroku: části odsunuté od sebe. Vrací {prvky(x, y, k), w, h} v jednotkách mřížky. */
  function kresbaKroku(B, K, barva, pis, mezera) {
    const u = K.uzel, V = []; mezera = mezera == null ? Math.max(u.w, u.h) * 0.1 : mezera;
    if (u.typ === 'aplikace' || u.typ === 'oblouk') { let px = 0; const o0 = J.obal(u.I.flatMap(i => B.dily[i].b)), H = o0[3] - o0[1]; u.deti.forEach(d => { const pod = d.typ === 'dil' && B.dily[d.i].podklad, o = pod ? [0, 0, B.n, B.n] : J.obal(d.I.flatMap(i => B.dily[i].b)), dx = px - o[0], dy = (H - (o[3] - o[1])) / 2 - o[1]; d.I.forEach(i => V.push({ i, b: B.dily[i].b.map(([x, y]) => [x + dx, y + dy]), cely: pod ? ctverecB(B).map(([x, y]) => [x + dx, y + dy]) : null, sam: d.I.length === 1 })); px += o[2] - o[0] + mezera; }); } else if (u.typ === 'spoj') u.deti.forEach((d, j) => d.I.forEach(i => V.push({ i, b: B.dily[i].b.map(([x, y]) => [x + u.nx * j * mezera, y + u.ny * j * mezera]), sam: d.I.length === 1 }))); else { const o = J.obal(u.I.flatMap(i => B.dily[i].b)), cx = (o[0] + o[2]) / 2, cy = (o[1] + o[3]) / 2; u.I.forEach(i => { const t = J.teziste(B.dily[i].b); V.push({ i, sam: true, b: B.dily[i].b.map(([x, y]) => [x + (t[0] - cx) * 0.18, y + (t[1] - cy) * 0.18]) }); }); }
    const o = J.obal(V.flatMap(v => v.cely || v.b));
    return { w: o[2] - o[0], h: o[3] - o[1], prvky: (x, y, k) => V.flatMap(v => { const na = q => q.map(([a, c]) => [x + (a - o[0]) * k, y + (c - o[1]) * k]), b = na(v.b), bar = barva(B.dily[v.i].r), R = [plna(v.cely ? na(v.cely) : b, bar)]; if (v.sam) { const m = misto(b), h = Math.min(4, m.r * 1.5); if (h > 1.1) R.push(uz(m.t[0], m.t[1] + h * 0.36, pis[v.i], h, { kotva: 'middle', barva: jasna(barva(B.dily[v.i].r)) ? '#111111' : '#ffffff' })); } return R; }) };
  }
  /** Kroky bloku se slovy: [{cislo, pocet, K, co, rozmer, pozn}]. */
  function postupBloku(pr, B) {
    const R = J.rozbor(B), pis = pismena(B, pr.D, pr.svy).pismeno, c = new Map(), j = pr.D / B.n;
    return R.kroky.map((K, n) => {
      c.set(K.klic, n + 1); const u = K.uzel, obd = Math.abs(u.I.reduce((a, i) => a + Math.abs(J.plocha(B.dily[i].b)), 0) - u.w * u.h) < 1e-6;
      const deti = u.typ !== 'vsad' ? u.deti.map(d => (d.typ === 'dil' ? pis[d.i] : tr(`krok ${c.get(d.klic)}`))) : [...new Set(u.I.map(i => pis[i]))];
      const sikmo = u.typ === 'spoj' && Math.abs(u.nx) > 1e-6 && Math.abs(u.ny) > 1e-6;
      return { cislo: n + 1, pocet: K.pocet, K, deti, sikmo, vsad: K.vsad, typ: u.typ, bodu: K.vsad ? u.body.length : 0, rozmer: obd ? `${mira(u.w * j + 2 * pr.svy, pr, true)} × ${mira(u.h * j + 2 * pr.svy, pr)}` : '' };
    });
  }
  const vetaKroku = k => (k.typ === 'oblouk' ? tr(`Sešijte po oblouku ${k.deti.join(' + ')}.`) : k.typ === 'aplikace' ? tr(k.deti.length > 2 ? `Doprostřed podkladu ${k.deti[0]} našijte ${k.deti[1]}, navrch střed ${k.deti.slice(2).join(', ')}.` : `Na podklad ${k.deti[0]} našijte ${k.deti[1]}.`) : k.vsad ? tr(`Vsazovaný šev: díly ${k.deti.join(', ')} sešijte postupně po dvojicích.`) : k.deti.length > 1 ? tr(`Sešijte ${k.deti.join(' + ')}.`) : tr(`Připravte ${k.deti.join(' + ')}.`));
  const VSAD = 'U vsazovaného švu šijte jen od značky ke značce: v bodě, kde se potkávají tři díly, skončete přesně na čáře švu, zapošijte, přídavek nechte volný, díly pootočte a pokračujte další stranou.';
  const OBLOUK = 'Oblouk: k sobě patří značky na obou dílech. Napřed sešpendlete středy a konce, potom mezi nimi. Přídavek vydutého dílu nastřihněte kousek před čáru švu. Šijte pomalu, vydutý díl nahoře, a přídavky žehlete k vydutému dílu nebo k tmavší látce.';
  const APLIKACE = 'Našití: podklad přeložte napůl na obě strany a záhyby zažehlete, talíř vystřeďte podle nich. Vnější okraj podehněte o přídavek na švy, připíchněte a přišijte ručně skrytým stehem nebo na stroji těsně u kraje. Střed přišijte stejně.';
  /** Sešití celé deky: [věty]. */
  function sesazeni(pr, N) {
    /* Na špičku s proužky je odvěsna krajního trojúhelníku o proužek delší než blok, sahá tedy přes řadu i přes jeden pás. V horní části deky přes pás nad řadou, v dolní přes pás pod ní.
       U deky, která není do čtverce, mají prostřední řady jeden konec takový a druhý onaký; tam se jeden trojúhelník napřed přišije jen kouskem. */
    const spickaSProuzky = () => {
      const C = ro.sloupcu, R = ro.radku, m = Math.min(C, R) + 1, M = Math.max(C, R), n = C + R - 1;
      V.push(`Bloky rozložte podle náhledu do šikmých řad a proložte je proužky ${g(ps + s2)} × ${f(pr.D + s2)}. Proužek patří i na oba konce řady.`, `Z proužků a čtverečků ${g(ps + s2)} × ${f(ps + s2)} sešijte pásy mezi řady, nad první řadu a pod poslední. Pás musí zakrýt obě sousední řady.`);
      if (n < 2) { V.push('Pásy přišijte nahoru a dolů, pak přišijte čtyři rohové trojúhelníky.'); return; }
      V.push('Řady počítejte od levého horního rohu. Krajní trojúhelníky patří na jejich konce, delší stranou ven. Každý sahá přes řadu i přes pás vedle ní.');
      if (M >= m) V.push(m === M ? (C > R ? `U řady ${M} začněte trojúhelníkem vlevo dole.` : `U řady ${M} začněte trojúhelníkem vpravo nahoře.`) : C > R ? `U řad ${m} až ${M} začněte trojúhelníkem vlevo dole.` : `U řad ${m} až ${M} začněte trojúhelníkem vpravo nahoře.`, `Přišijte ho jen k řadě, přes její spodní okraj o ${f(ps)} přečnívá. Tenhle kousek došijte, až k němu přijde pás.`);
      V.push(M < n ? `K řadám 1 až ${M} přišijte pás, který je nad nimi, k řadám dál pás pod nimi. Řada ${M} dostane oba.` : `Ke každé řadě přišijte pás, který je nad ní, k poslední i ten pod ní.`, 'Potom přišijte ostatní krajní trojúhelníky, řady spojte a nakonec přišijte čtyři rohové trojúhelníky.');
    };
    const Q = N.Q, f = v => mira(v, pr), g = v => mira(v, pr, true), s2 = 2 * pr.svy, ro = pr.rozl, ps = pr.prouzky.zap ? pr.prouzky.sirka : 0, V = [];
    if (Q.med) {   // medailon se šije od středu ven
      const D2 = Q.bunky[0].D, m = pr.rozl; V.push(`Střed zarovnejte na ${g(D2 + s2)} × ${f(D2 + s2)}, ostatní bloky na ${g(pr.D + s2)} × ${f(pr.D + s2)}.`, 'Dál se šije od středu ven. Každý další díl odměřte podle skutečné velikosti středu, změřte ho uprostřed, ne po kraji.'); let w = D2, h = D2;
      Q.med.kola.forEach((k, i) => { const c = Math.round(w / pr.D), r = Math.round(h / pr.D); if (k.typ === 'pas') { V.push(`Kolo ${i + 1}: na boky přišijte 2× pruh ${g(h + s2)} × ${f(k.sirka + s2)}.`, m.kola[i].rohy ? `Nahoru a dolů 2× pruh ${g(w + s2)} × ${f(k.sirka + s2)}, na jehož konce napřed přišijete rohové čtverce.` : `Nahoru a dolů 2× pruh ${g(w + 2 * k.sirka + s2)} × ${f(k.sirka + s2)}.`); } else if (m.kola[i].kde === 'svisle') V.push(`Kolo ${i + 1}: sešijte 2 řady po ${c} blocích a přišijte je nahoru a dolů.`); else V.push(`Kolo ${i + 1}: sešijte 2 sloupce po ${r} blocích a přišijte je na boky.`, `Potom sešijte 2 řady po ${c + 2} blocích a přišijte je nahoru a dolů.`); w = k.w; h = k.h; });
    } else { V.push(`Všechny bloky zarovnejte na ${g(pr.D + s2)} × ${f(pr.D + s2)} (hotová velikost ${f(pr.D)} a přídavky).`);
    if (Q.spicka) { if (ps) spickaSProuzky(); else V.push('Bloky rozložte podle náhledu do šikmých řad. Na konce řad patří krajní trojúhelníky, delší stranou ven.', 'Sešijte šikmé řady, spojte je k sobě a nakonec přišijte čtyři rohové trojúhelníky.'); } else {
      V.push(ps ? (pr.prouzky.vnejsi ? `V každé řadě střídejte bloky a svislé proužky ${g(ps + s2)} × ${f(pr.D + s2)}, proužek je i na obou koncích.` : `V každé řadě střídejte bloky a svislé proužky ${g(ps + s2)} × ${f(pr.D + s2)}.`) : `Sešijte bloky do řad po ${ro.sloupcu}.`);
      if (ps) V.push(pr.prouzky.vnejsi ? `Mezi řady, nad první a pod poslední připravte pásy z proužků ${g(pr.D + s2)} × ${f(ps + s2)} a čtverečků ${g(ps + s2)} × ${f(ps + s2)}.` : `Mezi řady připravte pásy z proužků ${g(pr.D + s2)} × ${f(ps + s2)} a čtverečků ${g(ps + s2)} × ${f(ps + s2)}.`);
      V.push(`Řady spojte. Přídavky sousedních řad žehlete na opačné strany, aby do sebe švy zapadly.`);
    }
    }
    V.push(`Vnitřek má po sešití ${g(Q.vw + s2)} × ${f(Q.vh + s2)} i s přídavky.`);
    Q.okraje.forEach(o => { V.push(`Okraj ${o.i + 1}: napřed boky, 2× pruh ${g(o.bok + s2)} × ${f(o.t + s2)}.`); V.push(o.rohy ? `Pak nahoru a dolů 2× pruh ${g(o.vod + s2)} × ${f(o.t + s2)}, na jehož konce napřed přišijete rohové čtverce.` : `Pak nahoru a dolů 2× pruh ${g(o.vod + s2)} × ${f(o.t + s2)}.`); });
    if (N.zadni) V.push(N.zadni.kusu > 1 ? `Zadní díl sešijte z pásů přes celou šířku látky (${N.zadni.kusu}× ${miraV(N.zadni.delka, pr)}) se švem ${f(J.SEV_ZADNI)} a zařízněte na ${miraV(N.zadni.sirka, pr, true)} × ${miraV(N.zadni.vyska, pr)}.` : `Zadní díl zařízněte na ${miraV(N.zadni.sirka, pr, true)} × ${miraV(N.zadni.vyska, pr)}.`);
    V.push('Zadní díl položte rubem nahoru, na něj výplň a vršek lícem nahoru. Vrstvy sepněte špendlíky a prošijte.');
    if (N.lem) V.push(`Přesahy odřízněte. Lemovací pruhy (${N.lem.pasu || 0}× ${f(N.lem.h)}) sešijte šikmým švem do jednoho pásu, podélně přeložte napůl a přišijte kolem dokola, celkem ${miraV(N.obvod, pr)}.`);
    return V;
  }
  function siti(pr, N, o = {}) {
    const S = sazec(pr, 'Postup šití', o);
    if (jeMapa(pr, N.Q)) S.odstavec(tr('Kde je která látka, ukazuje mapa barev na dalších listech.'));
    for (const vb of J.pouziteV(pr, N.Q)) {
      const i = vb.i, prB = vb.pr, z = pr.bloky[i], B = J.defBloku(z), pi = pismena(B, vb.D, pr.svy), bar = barvaR(pr, z), pocet = vb.n; S.misto(75); const y = S.y; S.dej(uz(KRAJ, y + 4.4, nazevBloku(z) + (N.Q.med ? ` ${mira(vb.D, pr)}` : ''), 4.6, { tucne: true }), uz(S.F - KRAJ, y + 4.4, tr(`${pocet}× v dece`), 3.4, { kotva: 'end', barva: SEDA })); S.dal(8); S.dej(...kresbaBloku(B, KRAJ, S.y, 52, bar, pi.pismeno));
      let ty = S.y + 3, dole = S.y + 56; const role = latkyRoli(N.Q, vb), zn = v => Math.floor((S.sirka - 62) / (v * ZN));
      for (const q of pi.seznam) {   // dlouhý popis se zalomí, dlouhý soupis pokračuje na dalším listu
        const L = [...role[q.r]].map(id => J.latka(pr, id)), T = zalom(`${q.pis}  ${q.n}×  ${popisDilu(pr, N, q, role[q.r])}`, zn(2.9)), U = zalom(tr(B.role[q.r]) + ' – ' + L.map(l => l.nazev).join(', '), zn(2.6)), h = T.length * 3.9 + U.length * 3.6 + 1; if (ty + h - 3 > S.H - KRAJ) { S.novy(); ty = S.y + 3; dole = 0; }
        S.dej(tisk(obdelnik(KRAJ + 57, ty - 2.6, 3.4, 3.2), { vypln: L[0] ? L[0].barva : '#cccccc', sila: 0.15 })); T.forEach(t => { S.dej(uz(KRAJ + 62, ty, t, 2.9)); ty += 3.9; }); U.forEach(t => { S.dej(uz(KRAJ + 62, ty, t, 2.6, { barva: SEDA })); ty += 3.6; }); ty += 1;
      }
      S.dal(Math.max(dole - S.y, ty - S.y + 2));
      const KR = postupBloku(prB, B), sl = 3, sw = S.sirka / sl; for (let j = 0; j < KR.length; j += sl) { const R = KR.slice(j, j + sl), V = R.map(k => zalom(vetaKroku(k), Math.floor((sw - 3) / (2.8 * ZN)))), vy = 43 + 3.7 * Math.max(...V.map(v => v.length)); S.misto(vy); R.forEach((k, m) => { const kr = kresbaKroku(B, k.K, bar, pi.pismeno), me = Math.min(26 / kr.h, (sw - 10) / kr.w), x = KRAJ + m * sw; S.dej(uz(x, S.y + 3.4, tr(`Krok ${k.cislo}, ${k.pocet}×`), 3.3, { tucne: true }), ...kr.prvky(x + 2, S.y + 6, me), ...V[m].map((v, i) => uz(x, S.y + 37 + i * 3.7, v, 2.8)), ...(k.rozmer ? [uz(x, S.y + 37.3 + V[m].length * 3.7, tr(`Má mít ${k.rozmer}`), 2.7, { barva: SEDA })] : [])); }); S.dal(vy - 1); }
      if (KR.some(k => k.vsad)) S.odstavec(tr(VSAD), 3); if (KR.some(k => k.typ === 'oblouk')) S.odstavec(tr(OBLOUK), 3); if (KR.some(k => k.typ === 'aplikace')) S.odstavec(tr(APLIKACE), 3); S.dal(4);
    }
    S.misto(30); S.radek(tr('Sešití deky'), 4.6, { tucne: true }); S.dal(1); sesazeni(pr, N).forEach((v, i) => { S.odstavec(`${i + 1}. ${tr(v)}`, 3.3); S.dal(1); });
    return S.L.concat(jeMapa(pr, N.Q) ? mapa(pr, N, o) : []);
  }
  /** Má smysl mapa barev? Ano u rovné deky z drobných bloků, kde se látky určují blok po bloku (deka z fotky). */
  const jeMapa = (pr, Q) => pr.rozl.typ === 'rovne' && Q.bunky.length >= 30 && Q.bunky.some(u => ((pr.rozl.zmeny || {})[u.id] || {}).l) && Q.bunky.every(u => J.defBloku(pr.bloky[u.b]).dily.length <= 2);
  /** Mapa barev: v každém poli číslo látky, řady a sloupce očíslované. Velká deka se rozdělí na víc listů. */
  function mapa(pr, N, o = {}) {
    const F = P.arch(o.format || 'A4', false), x0 = KRAJ + 6, y0 = KRAJ + 24, C = pr.rozl.sloupcu, R = pr.rozl.radku, vej = Math.min((F.w - KRAJ - x0) / C, (F.h - KRAJ - y0) / R), v = vej >= 5.5 ? Math.min(8, vej - 1e-6) : 8,   /* co se dá číst na jednom listu, zůstane na jednom */ nc = Math.floor((F.w - KRAJ - x0) / v), nr = Math.floor((F.h - KRAJ - y0) / v), M = new Map(N.Q.bunky.map(u => [u.r + ',' + u.c, u])), cis = new Map(N.latky.map((l, i) => [l.l.id, i + 1])), L = [];
    for (let r0 = 0; r0 < R; r0 += nr) for (let c0 = 0; c0 < C; c0 += nc) {
      const a = P.arch(o.format || 'A4', false, 'Mapa barev'), r1 = Math.min(R, r0 + nr), c1 = Math.min(C, c0 + nc); a.prvky.push(uz(KRAJ, KRAJ + 3, tr('Mapa barev'), 4.6, { tucne: true }), uz(F.w - KRAJ, KRAJ + 3, tr(`sloupce ${c0 + 1}–${c1}, řady ${r0 + 1}–${r1}`), 3.2, { kotva: 'end', barva: SEDA }), uz(KRAJ, KRAJ + 9, tr('Číslo v poli je číslo látky ze seznamu, pole dělené úhlopříčkou má dvě.'), 2.8, { barva: SEDA }));
      for (let c = c0; c < c1; c++) a.prvky.push(uz(x0 + (c - c0 + 0.5) * v, y0 - 1.5, String(c + 1), 2.3, { kotva: 'middle', barva: SEDA })); for (let r = r0; r < r1; r++) { a.prvky.push(uz(x0 - 1.2, y0 + (r - r0 + 0.62) * v, String(r + 1), 2.3, { kotva: 'end', barva: SEDA }));
        for (let c = c0; c < c1; c++) { const u = M.get(r + ',' + c), B = J.defBloku(pr.bloky[u.b]); B.dily.forEach(d => { const b = naList(J.otocBody(d.b, B.n, u.o), x0 + (c - c0) * v, y0 + (r - r0) * v, v / B.n), l = u.barvy[d.r], h = J.latka(pr, l).barva, m = misto(b), vel = (B.dily.length > 1 ? 2.1 : 3.1) * v / 8; a.prvky.push(plna(b, h, 0.12), uz(m.t[0], m.t[1] + vel * 0.36, String(cis.get(l) || ''), vel, { kotva: 'middle', barva: jasna(h) ? '#111111' : '#ffffff' })); }); } }
      L.push(a);
    }
    const S = sazec(pr, 'Mapa barev: látky', o); tabulka(S, [{ t: 'Látka', w: 5 }, { t: 'Číslo', w: 1, k: 'end' }, { t: 'Koupit', w: 3, k: 'end' }], N.latky.map((l, i) => [l.l.nazev, String(i + 1), tr(koupit(l, pr))]), N.latky.map(l => l.l.barva)); return L.concat(S.L);
  }

  /* ---------- archy 1:1 ---------- */
  function cestaVRamu(p, x0, y0, x1, y1) {   // ořízne lomené čáry a plochy do rámu
    if (p.t === 'text') return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 ? p : null; const C = [];
    for (const q of P.lomeneBody(p.c)) {
      if (p.vypln && q.z) { let b = J.kladne(q.b); b = J.orez(J.orez(J.orez(J.orez(b, 1, 0, x1), -1, 0, -x0), 0, 1, y1), 0, -1, -y0); if (b.length > 2) C.push(...lomena(b, true)); continue; }
      const B = q.z ? q.b.concat([q.b[0]]) : q.b;
      for (let i = 1; i < B.length; i++) { let [ax, ay] = B[i - 1], [bx, by] = B[i], t0 = 0, t1 = 1, ok = true; const dx = bx - ax, dy = by - ay; for (const [d, r] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (Math.abs(d) < 1e-12) { if (r < 0) ok = false; } else { const t = r / d; if (d < 0) { if (t > t1) ok = false; else if (t > t0) t0 = t; } else if (t < t0) ok = false; else if (t < t1) t1 = t; } } if (ok && t1 > t0) C.push(...usecka(ax + dx * t0, ay + dy * t0, ax + dx * t1, ay + dy * t1)); }
    }
    return C.length ? Object.assign({}, p, { c: C }) : null;
  }
  /** Obrysy {nazev, w, h, prvky} na archy; co se nevejde, rozdělí se na víc listů ke slepení. */
  function naArchy(K, nadpis, o) {
    const F = P.arch(o.format || 'A4', false), kr = 9, hl = 9, W = F.w - 2 * kr, H = F.h - 2 * kr - hl - 6, male = K.filter(q => q.w <= W && q.h <= H), velke = K.filter(q => !male.includes(q)), L = [];
    const hlava = (a, t) => a.prvky.push(uz(kr, kr + 3, t, 3.6, { tucne: true }), ...P.meritko(kr, F.h - kr + 1));
    if (male.length) male.push({ nazev: '', w: 51, h: 51, kontrola: true, prvky: [tisk(obdelnik(0.5, 0.5, 50, 50), { sila: 0.2, barva: SEDA }), uz(25.5, 24.5, '50 × 50 mm', 3.4, { kotva: 'middle', barva: SEDA }), text(25.5, 29.5, 'kontrolní čtverec', 2.6, { kotva: 'middle', barva: SEDA })] });
    if (male.length) A.rozloz(male, { w: W, h: H, okraj: 0, mezera: 5 }).archy.forEach(D => { const a = P.arch(o.format || 'A4', false, nadpis); hlava(a, tr(nadpis)); for (const d of D) { const q = male[d.i]; a.prvky.push(...(d.otoc ? P.presun(q.prvky, kr + d.x + q.h, kr + hl + d.y, 90) : P.presun(q.prvky, kr + d.x, kr + hl + d.y))); } L.push(a); });
    for (const q of velke) {
      const otoc = Math.ceil(q.h / W) * Math.ceil(q.w / H) < Math.ceil(q.w / W) * Math.ceil(q.h / H), w = otoc ? q.h : q.w, h = otoc ? q.w : q.h, pv = otoc ? P.presun(q.prvky, q.h, 0, 90) : q.prvky, sl = Math.ceil(w / W - 1e-9), ra = Math.ceil(h / H - 1e-9);
      for (let r = 0; r < ra; r++) for (let c = 0; c < sl; c++) {
        const a = P.arch(o.format || 'A4', false, nadpis); hlava(a, `${q.nazev} – ${tr(`list ${r * sl + c + 1} ze ${sl * ra}, řada ${r + 1}, sloupec ${c + 1}`)}`);
        a.prvky.push(...P.presun(pv, kr - c * W, kr + hl - r * H).map(p => cestaVRamu(p, kr, kr + hl, kr + W, kr + hl + H)).filter(Boolean), tisk(obdelnik(kr, kr + hl, W, H), { sila: 0.15, barva: '#1f5fbf', carka: '2 1.5' }), uz(kr + W, kr + hl - 1.2, tr('slepit na sraz podle modrého rámečku'), 2.4, { kotva: 'end', barva: '#1f5fbf' }), uz(F.w - kr, F.h - kr + 2, `${tr(nadpis)}, ${tr(`rámeček ${Math.round(W)} × ${Math.round(H)} mm`)}`, 2.4, { kotva: 'end', barva: SEDA })); L.push(a);
      }
    }
    return L;
  }
  const kPocatku = (V, m = 0) => { const o = J.obal(V.flat()); return { f: b => b.map(([x, y]) => [x - o[0] + m, y - o[1] + m]), w: o[2] - o[0] + 2 * m, h: o[3] - o[1] + 2 * m }; };
  /** Směr nitě dílu v soupisu bloku: u dílu podle šablony stejný, s jakým ho počítá plán řezání, u ostatních podle toho, jak se řežou. */
  const nit = q => { if (q.rez.nit != null) return q.rez.nit; if (q.rez.druh === 'qst') { const b = q.vzor.b; let j = 0; b.forEach((p, i) => { if (J.delka(p, b[(i + 1) % b.length]) > J.delka(b[j], b[(j + 1) % b.length])) j = i; }); const c = b[(j + 1) % b.length]; return Math.atan2(c[1] - b[j][1], c[0] - b[j][0]); } return J.smerNite(q.vzor.o || J.ocisti(q.vzor.b)); };
  /** Šipka směru nitě přes střed m dílu b. Uprostřed má mezeru na písmeno výšky v; konce drží kus od čáry švu. */
  function sipkaNite(b, m, v, u) {
    let c = Math.cos(u), s = Math.sin(u); if (s > 1e-9 || (Math.abs(s) < 1e-9 && c < 0)) { c = -c; s = -s; } const [x, y] = m.t, nad = 1 / Math.hypot(c / (v * 1.9), s / (v * 1.4)), pod = 1 / Math.hypot(c / (v * 1.9), s / (v * 1.7)), R = [];
    const kam = z => { let n = Infinity; b.forEach((p, i) => { const q = b[(i + 1) % b.length], dx = q[0] - p[0], dy = q[1] - p[1], k = z * (c * dy - s * dx); if (Math.abs(k) < 1e-9) return; const t = ((p[0] - x) * dy - (p[1] - y) * dx) / k, w = ((p[0] - x) * z * s - (p[1] - y) * z * c) / k; if (t > 1e-6 && w > -1e-6 && w < 1 + 1e-6) n = Math.min(n, t); }); return Math.min(25, n * 0.88); };
    for (const [z, od] of [[1, nad], [-1, pod]]) { const k = kam(z); if (k - od < 1.2) continue; const X = x + z * c * k, Y = y + z * s * k, h = Math.min(2, (k - od) * 0.6); R.push(['M', x + z * c * od, y + z * s * od], ['L', X, Y]); for (const t of [1, -1]) R.push(['M', X - z * c * h - t * s * h * 0.55, Y - z * s * h + t * c * h * 0.55], ['L', X, Y]); }
    return R.length ? [tisk(R, { sila: 0.2, barva: SEDA })] : [];
  }
  /** Šablony k obkreslení na líc látky, s přídavkem a s čárou švu. */
  function sablonyTvary(pr, z) {
    const B = J.defBloku(z), pi = pismena(B, pr.D, pr.svy), k = pr.D / B.n;
    return pi.seznam.filter(q => !q.vzor.podklad).map(q => {   // podklad pod talířem je celý čtverec, řeže se pravítkem
      const b = q.vzor.o ? J.obrysMm(B, q.vzor, k) : J.kladne(J.ocisti(J.naMm(q.vzor.b, k))), s = J.sPridavkem(b, pr.svy, true), t = kPocatku([s], 0.3), Z = J.znacky(q.vzor, k).map(m => t.f([m.p, [m.p[0] + m.n[0] * pr.svy, m.p[1] + m.n[1] * pr.svy]])), hot = t.f(b), rezb = t.f(s), m = misto(hot), v = Math.max(1.8, Math.min(5, m.r * 0.5)), L = (z.barvy[q.r] || []).map(id => J.latka(pr, id).nazev).join(', ');
      return { nazev: `${nazevBloku(z)} ${q.pis}`, pis: q.pis, w: t.w, h: t.h, hotovo: hot, rezb, znacky: Z, prvky: [rez(cestaB(rezb)), tisk(cestaB(hot), { carka: '2 1.4', sila: 0.2, barva: '#1f5fbf' }), ...Z.map(([p, r]) => tisk(usecka(...p, ...r), { sila: 0.35, barva: '#000000' })), uz(m.t[0], m.t[1] - v * 0.1, `${q.pis}  ${q.n}×`, v, { kotva: 'middle', tucne: true }), ...(m.r > 7 ? [uz(m.t[0], m.t[1] + v * 0.9, zkrat(L, Math.max(4, Math.floor(m.r * 1.8 / (v * 0.6 * ZN)))), v * 0.6, { kotva: 'middle', barva: SEDA })] : []), ...sipkaNite(hot, m, v, nit(q))], nit: nit(q) };
    });
  }
  const sablony = (pr, z, o = {}) => naArchy(sablonyTvary(pr, z), 'Šablony 1:1, přikládat na líc látky', o);
  /** Části pro šití přes papír: [{nazev, w, h, dily: [{i, cislo, b (na papíře)}], obrys, prvky}], zrcadlově. */
  function papirTvary(pr, z, o = {}) {
    const B = J.defBloku(z), F = P.arch(o.format || 'A4', false), kk = pr.D / B.n, S = J.sekce(B.dily, null, [(F.w - 19 - 2 * pr.svy) / kk, (F.h - 38 - 2 * pr.svy) / kk]); if (!S) return null; const pi = pismena(B, pr.D, pr.svy).pismeno, k = pr.D / B.n, bar = barvaR(pr, z), zr = b => b.map(([x, y]) => [pr.D - x, y]);
    return S.map((q, n) => {
      const D = (q.jadro ? q.jadro.map(i => ({ i, cislo: 1, jadro: true })) : []).concat(q.poradi.map((i, j) => ({ i, cislo: j + 1 + (q.jadro ? 1 : 0) }))).map(d => Object.assign(d, { b: zr(J.naMm(B.dily[d.i].b, k)) }));
      const ob = J.ocisti(obalka(D.flatMap(d => d.b))), venku = J.sPridavkem(ob, pr.svy, true), t = kPocatku([venku], 0.4); D.forEach(d => { d.b = t.f(d.b); }); const pism = S.length > 25 ? String(n + 1) : String.fromCharCode(65 + n), R = [tisk(cestaB(t.f(venku)), { carka: '2 1.4', sila: 0.2, barva: '#1f5fbf' })];
      for (const d of D) { R.push(d.jadro ? tisk(cestaB(d.b), { sila: 0.12, barva: '#999999', carka: '0.8 0.8' }) : rez(cestaB(d.b), { v: 'tisk', barva: '#000000', sila: 0.35 })); const m = misto(d.b), v = Math.max(1.6, Math.min(5, m.r * 0.7)); if (!d.jadro || d.i === q.jadro[0]) R.push(uz(m.t[0], m.t[1] + v * 0.36, String(d.cislo), v, { kotva: 'middle', tucne: true })); if (!d.jadro && m.r > 6) R.push(tisk(obdelnik(m.t[0] - 1.6 - pi[d.i].length, m.t[1] + v * 0.75, 2.4, 2.4), { vypln: bar(B.dily[d.i].r), sila: 0.1 }), uz(m.t[0] + 1.6, m.t[1] + v * 0.75 + 2.2, pi[d.i], 2.6, { barva: SEDA })); }
      return { nazev: `${nazevBloku(z)} ${pism}`, pism, w: t.w, h: t.h, dily: D, jadro: !!q.jadro, obrys: t.f(ob), prvky: R };
    });
  }
  /** Konvexní obálka. */
  function obalka(V) { const S = V.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), kr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), pul = L => { const H = []; for (const p of L) { while (H.length > 1 && kr(H[H.length - 2], H[H.length - 1], p) <= 1e-7) H.pop(); H.push(p); } H.pop(); return H; }; return pul(S).concat(pul(S.slice().reverse())); }
  function papir(pr, z, o = {}) { const T = papirTvary(pr, z, o); if (!T) return []; T.forEach(t => { t.prvky = P.presun(t.prvky, 0, 4); t.h += 4; t.prvky.push(uz(0.5, 2.6, t.nazev, 2.8, { barva: SEDA })); }); return naArchy(T, 'Šití přes papír: potištěná strana, zrcadlově', o); }

  const API = { nit, popisDilu, mapa, jeMapa, latkyRoli, kresbaZbytku, delkaPlanu, naArchy, sazec, plnaD, OBLOUK, APLIKACE, KRAJ, uz, mira, metry, popis, KDE, pismena, pouziti, nazevBloku, koupit, prehled, rezani, siti, sablony, sablonyTvary, papir, papirTvary, postupBloku, vetaKroku, sesazeni, kresbaBloku, kresbaKroku, kresbaPlanu, kresbaDeky, miraV, pruhyPres, zadniPasy, radkyPlanu, VSAD, misto, jasna, tr };
  if (uzel) module.exports = API; else window.PATCH_VYKRES = API;
})();
