/* Kamenný pán – období a počasí, jídlo, voda, topení, peníze, spokojenost, přistěhovalci, vztahy, obchod a hrozby. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, N = DATA.N, C = H.Cesty, B = H.Stavby, R = H.N, L = H.Lide;
  const zprava = (W, d, t, o) => H.Zpravy.pridej(W, d, t, o);
  const POCASI = {
    0: [['slunce', 0.5], ['dest', 0.38], ['bourka', 0.12]], 1: [['slunce', 0.68], ['zatazeno', 0.12], ['dest', 0.12], ['bourka', 0.08]],
    2: [['slunce', 0.36], ['zatazeno', 0.22], ['dest', 0.34], ['bourka', 0.08]], 3: [['snih', 0.42], ['mraz', 0.3], ['zatazeno', 0.28]]
  };
  const POCASI_NAZVY = { slunce: ['☀️', 'slunečno'], zatazeno: ['☁️', 'zataženo'], dest: ['🌧️', 'déšť'], bourka: ['⛈️', 'bouřka'], snih: ['🌨️', 'sněžení'], mraz: ['❄️', 'mráz'] };

  function pocasi(W) { const S = W.S; let x = R.dalsi(S); for (const [d, p] of POCASI[S.obdobi]) { x -= p; if (x <= 0) { S.pocasi = { druh: d }; return; } } S.pocasi = { druh: POCASI[S.obdobi][0][0] }; }

  /* ---------- voda: pod obležením jen ze studní a cisteren za hradbou ---------- */
  function vodaStav(W) {
    const S = W.S, D = W.D, obl = S.oblezeni; let pr = 0, kap = 20 + S.lide.length * 1.5, studny = 0;   // sudy a džbány vydrží zhruba den a půl
    for (const s of S.stavby) { if (!C.stoji(s) || (s.typ !== 'studna' && s.typ !== 'cisterna')) continue; const uvnitr = D.uroven[s.b[0]] > 0 || D.nejUroven === 0; if (obl && !uvnitr) continue; if (s.typ === 'studna') { studny++; kap += 30; pr += DATA.BUDOVY.studna.voda * (s.stav > 0.3 ? Math.min(1, 0.35 + s.stav) : 0); } else { kap += DATA.BUDOVY.cisterna.cisterna; if (['dest', 'bourka'].includes(S.pocasi.druh)) pr += 90; else if (S.pocasi.druh === 'snih') pr += 25; else if (!obl) pr += 6; } }
    return { pr, kap, studny, spotreba: S.lide.length * DATA.LIDE.voda };
  }
  function voda(W, dt) { const S = W.S, v = W.vodaS = vodaStav(W); S.voda = Math.max(0, Math.min(Math.max(v.kap, 0), S.voda + (S.oblezeni ? v.pr - v.spotreba : v.pr + 60) * dt / DATA.DEN)); }

  /* ---------- spokojenost ---------- */
  function spokojenost(W) {
    const S = W.S, z = W.zas, d = [], n = S.lide.length || 1, dny = (z.jidlo || 0) / (n * DATA.LIDE.jidlo), ma = t => S.stavby.some(s => s.typ === t && C.stoji(s));
    d.push(['základ', 52]); const dn = DATA.LIDE.danSpok[S.dan]; if (dn) d.push([`daně (${DATA.LIDE.danNazvy[S.dan]})`, dn]);
    if (S.hlad > 0) d.push(['hlad', -Math.min(40, 14 + S.hlad * 8)]); else if (dny > 12) d.push(['plné sýpky', 7]); else if (dny > 5) d.push(['dost jídla', 3]); else if (dny < 2.5) d.push(['málo jídla', -8]);
    if (W.kuchar) d.push(['teplá kuchyně', 5]); if (ma('kaple')) d.push(['kaple', DATA.BUDOVY.kaple.spokojenost]); if (ma('palac')) d.push(['palác', DATA.BUDOVY.palac.spokojenost]); if (ma('lazebna')) d.push(['lazebna', 3]); if (ma('trziste')) d.push(['tržiště', 3]);
    if (S.bezStrechy) d.push(['lidé bez střechy', -Math.min(22, 4 + S.bezStrechy / n * 60)]);
    if (S.zima) d.push(['není čím topit', -14]); if (W.D.nejUroven > 0) d.push(['bezpečí za hradbou', 4]); if (S.zal > 0.5) d.push(['žal po mrtvých', -Math.round(S.zal)]);
    if (S.nalada && Math.abs(S.nalada) >= 1) d.push(['nedávné události', Math.round(S.nalada)]);
    let chatrne = 0, bud = 0; for (const s of S.stavby) if (s.typ === 'domek' && C.stoji(s)) { bud++; if (s.stav < 0.5) chatrne++; } if (bud && chatrne / bud > 0.3) d.push(['zatéká do domků', -6]);
    if (S.dluh) d.push(['nevyplacený žold', -8]);
    S.spokDuvody = d; return Math.max(0, Math.min(100, d.reduce((a, q) => a + q[1], 0)));
  }

  /* ---------- den ---------- */
  function den(W) {
    const S = W.S, LD = DATA.LIDE, n = S.lide.length; W.prepoctiZasoby(); const uc = { den: Math.floor(S.den) };
    const st = Math.floor(S.den) % DATA.ROK, ob = Math.floor(st / DATA.OBDOBI); if (ob !== S.obdobi) { S.obdobi = ob; noveObdobi(W); }
    pocasi(W); B.opotrebuj(W);
    // jídlo
    let kazi = 0; for (const s of S.stavby) if (s.zasoby.jidlo) { const B1 = DATA.BUDOVY[s.typ], U = DATA.UDRZBA; const k = (U.kazeni * (B1.kazi || 1) * (s.typ === 'pole' ? 4 : 1) + (s.stav < 0.6 ? U.kazeniDira * (0.6 - s.stav) : 0)) * (S.obdobi === 3 ? 0.5 : S.obdobi === 1 ? 1.3 : 1); const q = s.zasoby.jidlo * k; s.zasoby.jidlo -= q; kazi += q; if (s.typ === 'pole' && S.obdobi === 3) { kazi += s.zasoby.jidlo * 0.5; s.zasoby.jidlo *= 0.5; } }
    W.kuchar = S.lide.some(p => p.role === 'kuchar' && p.prac && !p.vojak); const chce = n * LD.jidlo * (W.kuchar ? 0.85 : 1), snedl = B.odeber(W, 'jidlo', chce);
    if (snedl < chce - 0.5) { S.hlad++; const k = 1 - snedl / chce; for (const p of S.lide.slice()) { p.zdravi -= (4 + 13 * k) * (0.5 + R.dalsi(S)); if (p.zdravi <= 0) { S.statistika.hladem++; L.zemri(W, p, 'zemřel(a) hlady'); } }
      // od druhého dne hladu lidé odcházejí jinam, dokud se dá projít ven
      if (S.hlad > 1 && !S.oblezeni && !S.utok) { const od = S.lide.filter(p => !L.VOJAK(p)), n = Math.min(od.length, Math.ceil(od.length * 0.12 * k)); for (let i = 0; i < n; i++) { const p = od.splice(R.cele(S, 0, od.length - 1), 1)[0]; L.odejdi(W, p); } if (n) zprava(W, 'zle', `Kvůli hladu ${n === 1 ? 'odešel jeden člověk' : n < 5 ? `odešli ${n} lidé` : `odešlo ${n} lidí`}.`, { klic: 'hlad_odchod' }); } zprava(W, 'zle', S.hlad > 1 ? `Hlad trvá ${S.hlad}. den.` : 'Došlo jídlo, lidé hladoví.', { klic: 'hlad' }); } else S.hlad = Math.max(0, S.hlad - 1);
    // voda pod obležením
    if (S.oblezeni && S.voda <= 0) { zprava(W, 'zle', 'V hradu není voda!', { klic: 'zizen' }); for (const p of S.lide.slice()) { p.zdravi -= 16; if (p.zdravi <= 0) { S.statistika.hladem++; L.zemri(W, p, 'zemřel(a) žízní'); } } }
    // topení
    S.zima = 0; uc.topeni = 0; if (S.obdobi === 3) { const d = n * LD.topeni * (S.pocasi.druh === 'mraz' ? 1.4 : 1), q = B.odeber(W, 'drevo', d); uc.topeni = q; if (q < d * 0.9) { S.zima = 1; for (const p of S.lide) p.zdravi -= 7; zprava(W, 'zle', 'Není čím topit, lidé mrznou.', { klic: 'mraz' }); } }
    // zdraví
    for (const p of S.lide.slice()) { if (!p.domov && S.obdobi === 3) p.zdravi -= 5; if (!S.hlad && !S.zima) p.zdravi = Math.min(100, p.zdravi + (W.maLazebnu ? 14 : 5)); if (p.zdravi <= 0) L.zemri(W, p, 'zemřel(a) zimou'); }
    const spina = S.stavby.filter(s => s.typ === 'studna' && C.stoji(s) && s.stav < 0.45); if (spina.length && R.sance(S, 0.3)) { const k = Math.ceil(S.lide.length * 0.15); for (let i = 0; i < k; i++) { const p = R.vyber(S, S.lide); if (p) p.zdravi = Math.max(12, p.zdravi - 45); } zprava(W, 'zle', `Zanesená studna: onemocnělo ${k} lidí. Opravte ji.`, { id: spina[0].id }); }
    // peníze
    const ci = S.lide.filter(p => !L.VOJAK(p)).length, vo = S.lide.length - ci, dan = ci * LD.dan[S.dan], zold = vo * LD.zold, myto = W.maTrziste ? 4 + S.lide.length * 0.06 : 0; S.penize += dan + myto - zold; uc.dan = dan; uc.zold = zold; uc.myto = myto;
    if (S.penize < 0) { S.penize = 0; S.dluh = (S.dluh || 0) + 1; zprava(W, 'zle', 'Není na žold, vojáci reptají.', { klic: 'zold' }); if (S.dluh > 2) { const p = S.lide.find(L.VOJAK); if (p) L.odejdi(W, p, 'nedostal(a) žold'); } } else S.dluh = 0;
    S.zal = Math.max(0, S.zal * 0.8 - 0.3); S.nalada = (S.nalada || 0) * 0.82; S.zver = Math.min(1, S.zver + 0.045);
    // spokojenost táhne k cíli
    const cil = spokojenost(W); S.spokCil = cil; let su = 0; for (const p of S.lide) { p.spok += (cil + ((p.id * 31) % 13 - 6) - p.spok) * 0.3; p.spok = Math.max(0, Math.min(100, p.spok)); su += p.spok; } S.spok = su / (S.lide.length || 1);
    prichodOdchod(W); L.ubytuj(W); osidleni(W); mistri(W); hrozby(W); H.Udalosti.denne(W);
    for (const q of S.sousede) q.vztah += (q.zaklad - q.vztah) * 0.012;
    uc.jidlo = -snedl; uc.kazi = kazi; W.prepoctiZasoby(); const h = S.historie; h.push({ d: Math.floor(S.den), lide: S.lide.length, jidlo: Math.round(W.zas.jidlo || 0), penize: Math.round(S.penize), spok: Math.round(S.spok), stav: Math.round(prumernyStav(W) * 100) }); if (h.length > 240) h.splice(0, h.length - 240); S.ucet = uc;
    if (!S.lide.length && !S.konec) S.konec = { den: S.den, duvod: 'V hradu nezůstal nikdo živý.' };
    for (const i in S.pokaceno) if (S.pokaceno[i] <= S.den) { delete S.pokaceno[i]; W.udalosti.push({ t: 'stromRoste', i: +i }); }
    W.zmena = true;
  }
  function prumernyStav(W, jen) { let a = 0, n = 0; for (const s of W.S.stavby) if (s.hotovo && s.typ !== 'pole' && (!jen || jen(s))) { a += s.trosky ? 0 : s.stav; n++; } return n ? a / n : 1; }

  function noveObdobi(W) {
    const S = W.S, o = S.obdobi, t = ['Jaro: osejte pole a opravte škody po zimě.', 'Léto: nejlepší čas na velké stavby.', 'Podzim: sklizeň a zásoby na zimu.', 'Zima: malta netuhne, zdivo stojí. Spotřebuje se dřevo na topení.']; zprava(W, 'obdobi', t[o], { obdobi: o });
    if (o === 0) { S.uroda = 0.85 + 0.3 * R.dalsi(S); if (S.den > 1) S.rok++; if (S.vykupnych > 0) S.vykupnych = Math.max(0, S.vykupnych - 0.25); for (const s of S.stavby) if (s.typ === 'pole') { s.osev = 0; s.pece = 0; s.sklizeno = 0; s.faze = 'uhor'; delete s.zasoby.jidlo; } }
    if (o === 3) { let zb = 0; for (const s of S.stavby) if (s.typ === 'pole') { s.faze = 'uhor'; zb += s.zasoby.jidlo || 0; } if (zb > 15) zprava(W, 'zle', `Na polích leží ${Math.round(zb)} jídla pod sněhem a hnije. Chybí místo v sýpkách nebo nosiči.`, {}); } W.verzeScena++;
  }

  /* ---------- příchod a odchod lidí ---------- */
  function prichodOdchod(W) {
    const S = W.S, n = S.lide.length, dny = (W.zas.jidlo || 0) / (n || 1); if (S.oblezeni || S.utok) return;
    if (S.spok < 30 && n > 6 && R.sance(S, 0.6)) { const p = S.lide.slice().sort((a, b) => a.spok - b.spok)[0]; L.odejdi(W, p, 'nespokojenost'); }
    if (S.spok > 48 && dny > (S.obdobi === 3 || S.obdobi === 0 ? 4.5 : 7) && n < DATA.LIDE.nejvic && S.volnaLuzka > 0 && S.hlad === 0) {
      let k = 1 + Math.floor(Math.max(0, S.spok - 50) / 11 + R.dalsi(S) * 1.2) + (W.maTrziste ? 1 : 0); k = Math.min(k, S.volnaLuzka, DATA.LIDE.nejvic - n); const v = W.T.vstupy[R.cele(S, 0, W.T.vstupy.length - 1)];
      if (k > 0 && R.sance(S, 0.85)) { for (let i = 0; i < k; i++) L.novy(W, v.x + 0.5 + i * 0.4, v.z + 0.5); S.statistika.prislo += k; zprava(W, 'dobre', k === 1 ? 'Přišel nový obyvatel.' : `Přišlo ${k} nových obyvatel.`, { tise: true, x: v.x, z: v.z }); L.rozdel(W); }
    }
  }
  // podhradí roste samo: osadníci si postaví domek u cesty
  function osidleni(W) {
    const S = W.S, D = W.D; if (!S.osidlovani || S.volnaLuzka > 0 || S.spok < 54 || S.utok || S.obdobi === 3 || S.lide.length < 14 || S.den - (S.posledniDomek || 0) < 1.5) return; if (S.stavby.some(s => s.typ === 'domek' && !s.hotovo)) return;
    let nej = null, ns = 1e9; for (let i = 0; i < 260; i++) { const x = D.stred.x + (R.dalsi(S) - 0.5) * 62, z = D.stred.z + (R.dalsi(S) - 0.5) * 62, c = C.bunka(x, z); if (D.uroven[c] !== 0 || !D.cena[c]) continue; const d = Math.hypot(x - D.stred.x, z - D.stred.z); if (d < 13) continue;
      let cesta = 9; for (let r = 1; r < 6 && cesta > 8; r++) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const p = W.T.povrch[C.bunka(x + a, z + b)]; if (p === 4) { cesta = r; break; } } let hr = 30; for (const [, o] of D.ochoz) { const [mx, mz] = C.stred(o.s); hr = Math.min(hr, Math.hypot(mx - x, mz - z)); } if (hr < 6) continue;
      const sc = d + cesta * 2.5 + (D.oblast[c] !== D.oblast[C.bunka(S.lide[0].x, S.lide[0].z)] ? 60 : 0); if (sc >= ns) continue; const rot = R.cele(S, 0, 1), pl = B.planBudovy(W, 'domek', x, z, rot); if (pl.chyba) continue; ns = sc; nej = { pl, rot }; }
    if (!nej) return; const s = B.postavBudovu(W, 'domek', nej.pl, nej.rot); s.projekt.potreba = {}; s.sami = true; S.posledniDomek = S.den; zprava(W, 'dobre', 'Osadníci si staví domek v podhradí.', { id: s.id, tise: true });
  }

  /* ---------- mistři ---------- */
  function podminkyMistra(W, id) { const S = W.S; return DATA.MISTRI[id].podminky.map(([d, a, t]) => ({ text: t, ok: d === 'budova' ? S.stavby.some(s => s.typ === a && C.stoji(s)) : d === 'zdi' ? S.stavby.filter(s => C.jeHradba(s) && C.stoji(s) && s.mat !== 'drevo').length >= a : d === 'vojaci' ? S.lide.filter(L.VOJAK).length >= a : S.lide.length >= a })); }
  function mistri(W) { const S = W.S; for (const id in DATA.MISTRI) if (!S.mistri[id] && !S.mistriNabidka[id] && podminkyMistra(W, id).every(p => p.ok)) { S.mistriNabidka[id] = true; const m = DATA.MISTRI[id]; zprava(W, 'dobre', `${m.nazev} by u vás chtěl pracovat za ${m.penize} mincí.`, { panel: 'lide' }); } }

  /* ---------- vztahy ---------- */
  function vztah(W, id, o) { const q = W.S.sousede.find(s => s.id === id); if (q) q.vztah = Math.max(-100, Math.min(100, q.vztah + o)); return q; }

  /* ---------- hrozby ---------- */
  function hrozby(W) {
    const S = W.S, O = DATA.OBTIZNOST[S.obtiznost]; if (S.utok || (!O.sila && !S.hrozba)) return; const roky = S.den / DATA.ROK;
    if (!S.hrozba) {
      if (S.skript) return;
      const kdy = S.statistika.utoku === 0 && !S.posledniUtok ? O.prvni : (S.posledniUtok || S.den) + (9.5 - Math.min(3, roky * 0.35) + R.dalsi(S) * 3) * O.mezera * Math.max(0.65, 1 - 0.1 * (S.vykupnych || 0)) * DATA.CETNOST[S.cetnost].k; let typ = 'lupici', soused = null, duvod = 'Láká je majetek hradu.';
      const nepr = S.sousede.filter(q => q.id !== 'kral').sort((a, b) => a.vztah - b.vztah)[0], kral = S.sousede.find(q => q.id === 'kral');
      if (roky >= 0.8) { const w = { lupici: Math.max(0.25, 1.5 - roky * 0.35), soused: nepr.vztah < 30 ? 1 + Math.max(0, -nepr.vztah) / 40 : 0, zoldneri: roky > 2.2 ? 0.7 + Math.min(1, S.penize / 600) : 0, kral: kral.vztah < -25 ? 1.2 : roky > 5 && kral.vztah < 40 ? 0.5 : 0 }; let x = R.dalsi(S) * Object.values(w).reduce((a, b) => a + b, 0); for (const t in w) { x -= w[t]; if (x <= 0) { typ = t; break; } } }
      const zimni = Math.floor((kdy % DATA.ROK) / DATA.OBDOBI) === 3; if (zimni && typ !== 'lupici') typ = 'lupici'; let jmeno = DATA.VOJSKA[typ].nazev;
      if (typ === 'soused') { soused = nepr.id; jmeno = DATA.SOUSEDE.find(q => q.id === nepr.id).vojsko; duvod = nepr.vztah < -20 ? 'Dlouho se hněvá kvůli starým křivdám.' : 'Chce vaše území.'; } if (typ === 'kral') { soused = 'kral'; duvod = 'Panovník trestá vaši neposlušnost.'; } if (typ === 'zoldneri') duvod = 'Slyšeli o plné pokladně.';
      S.hrozba = { typ, soused, jmeno, duvod, den: Math.max(kdy, S.den + 1.2), vstup: R.cele(S, 0, W.T.vstupy.length - 1), k: S.statistika.utoku === 0 ? 1 : (0.9 + 0.2 * R.dalsi(S)) * (1 + 0.1 * Math.min(5, S.vykupnych || 0)), znamo: 0 };
    }
    const h = S.hrozba, zb = h.den - S.den; if (!h.znamo && zb <= DATA.VOJSKA[h.typ].vystraha + (S.stavby.some(s => s.typ === 'vez' && C.stoji(s)) ? 0.7 : 0)) { h.znamo = 1; if (!h.pocet) h.pocet = H.Boj.velikost(W, h.typ, h.k); zprava(W, 'utok', `Zvědové: ${h.jmeno} se ${DATA.VOJSKA[h.typ].mn ? 'chystají' : 'chystá'} na váš hrad, asi za ${dnu(Math.max(1, Math.round(zb)))}. ${h.duvod}`, { panel: 'obrana' }); }
  }
  function hrozbaKrok(W) { const S = W.S, h = S.hrozba; if (!h || S.utok || S.den < h.den || S.konec) return; if (!h.pocet) h.pocet = H.Boj.velikost(W, h.typ, h.k); S.hrozba = null; H.Boj.zahaj(W, h); }
  const dnu = n => n === 1 ? '1 den' : n < 5 ? `${n} dny` : `${n} dní`;
  function poUtoku(W, u, r) { const S = W.S; S.posledniUtok = S.den; S.hrozba = null; if (u.soused) vztah(W, u.soused, u.vyplacen ? 6 : r.padlo > r.pocet * 0.4 ? 14 : 4); if (!u.vyplacen) S.nalada = (S.nalada || 0) + (r.padlo > r.pocet * 0.35 && r.pruniky.length === 0 ? 8 : 0); S.odrazeno = (S.odrazeno || 0) + 1; }

  /* ---------- obchod: povozy jezdí po cestě ---------- */
  function ceny(W, co) { const S = W.S, c = DATA.SUROVINY[co].cena, t = W.maTrziste, j = S.sousede.find(q => q.id === 'jasena').vztah > 35 ? 0.06 : 0; const k = co === 'jidlo' ? (S.obdobi === 3 ? 1.35 : S.obdobi === 2 ? 0.8 : 1) : 1; return { nakup: c * k * ((t ? 1.2 : 1.4) - j), prodej: c * k * ((t ? 0.8 : 0.62) + j) }; }
  function obchod(W, co, kolik, smer) {
    const S = W.S, q = ceny(W, co); if (S.oblezeni || (S.utok && S.utok.faze !== 'odchod')) return 'Během útoku kupci nejezdí.'; if (S.vozy.length >= 3) return 'Na cestě jsou už tři povozy.';
    if (smer === 'nakup') { const c = Math.ceil(q.nakup * kolik); if (S.penize < c) return `Potřebujete ${c} mincí.`; S.penize -= c; } else { if (B.celkem(W, co) < kolik) return 'Tolik toho nemáte.'; }
    const p = W.T.cesty[R.cele(S, 0, W.T.cesty.length - 1)]; S.vozy.push({ id: S.dalsiId++, co, kolik, smer, i: 0, trasa: W.T.cesty.indexOf(p), penize: Math.floor(q.prodej * kolik), zpet: false, x: p[0] % N + 0.5, z: ((p[0] / N) | 0) + 0.5 }); return null;
  }
  function vozy(W, dt) {
    const S = W.S; for (const v of S.vozy.slice()) {
      const p = W.T.cesty[v.trasa]; v.i += (v.zpet ? -1 : 1) * 2.6 * dt; const cil = p.length - 1; let k = Math.max(0, Math.min(cil, v.i)), a = Math.floor(k), b = Math.min(cil, a + 1); const c = p[a], d = p[b];
      if (!v.zpet && !W.D.cena[d]) v.i = Math.max(v.i, cil);      // brána zavřená nebo hradba: vyloží před ní
      if (!v.zpet && v.i >= cil - 2) { if (v.smer === 'nakup') { const u = B.uloz(W, v.co, v.kolik, v.x, v.z); zprava(W, 'dobre', `Povoz přivezl: ${DATA.SUROVINY[v.co].nazev.toLowerCase()} ${u}.` + (u < v.kolik ? ' Zbytek se nevešel do skladů.' : ''), { x: v.x, z: v.z, tise: true }); if (u < v.kolik) S.penize += Math.floor((v.kolik - u) * DATA.SUROVINY[v.co].cena); } else { const u = Math.floor(B.odeber(W, v.co, v.kolik)); const m = Math.floor(v.penize * u / v.kolik); S.penize += m; zprava(W, 'dobre', `Kupec zaplatil ${m} mincí za ${DATA.SUROVINY[v.co].nazev.toLowerCase()} (${u}).`, { tise: true }); } v.zpet = true; v.i = Math.min(v.i, a); continue; }
      if (v.zpet && v.i <= 0) { S.vozy.splice(S.vozy.indexOf(v), 1); continue; }
      const f = k - a; v.x = (c % N) * (1 - f) + (d % N) * f + 0.5; v.z = ((c / N) | 0) * (1 - f) + ((d / N) | 0) * f + 0.5; v.smer2 = Math.atan2((d % N) - (c % N), ((d / N) | 0) - ((c / N) | 0)) + (v.zpet ? Math.PI : 0);
    }
  }

  H.Svet = { den, noveObdobi, spokojenost, voda, vodaStav, hrozbaKrok, poUtoku, vztah, ceny, obchod, vozy, podminkyMistra, prumernyStav, pocasi, POCASI_NAZVY, dnu };
})(typeof window !== 'undefined' ? window : globalThis);
