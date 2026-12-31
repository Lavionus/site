/* Mýdla a svíčky – dílna bez DOM (jde `require` v node): sklad a cena, zrání, zkoušky hoření, návrh receptu.
   Bezpečnost: nic tu nepočítá louh. Co odsud vypadne jako recept, prošlo přes J.mydlo() a zablokované recepty se zahazují. */
(function () {
  'use strict';
  const NODE = typeof module !== 'undefined', D = NODE ? require('./data.js') : window.MydlaData, J = NODE ? require('./jadro.js') : window.MydlaJadro;
  const cis = J.cis, txt = (v, n) => String(v == null ? '' : v).slice(0, n), z2 = (x) => Math.round(x * 100) / 100, z4 = (x) => Math.round(x * 1e4) / 1e4;
  const slug = (s) => txt(s, 60).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /* ================================================== sklad ==================================================
     Sklad je kniha pohybů; stav se vždy počítá z ní, takže nic nejde odečíst dvakrát a vše jde vrátit.
     pohyb = { id, typ, datum, varka, nazev, zruseno, radky: [{ k klíč suroviny, n název, g, kc }] }
     typ: prijem (+g, kc = cena celkem nebo null) · vydej (−g, kc = cena v době výdeje) · stav (inventura: g = nové množství) · priprava (zásobní roztok) */
  const TYPY = ['prijem', 'vydej', 'stav', 'priprava'];
  const SKLAD0 = { pohyby: [], min: {}, naklady: { kus: 0, varka: 0 } };
  /** Klíč suroviny: včelí vosk i stearin mají ve mýdle i svíčce týž klíč. */
  function klic(druh, id) {
    if (druh === 'tuk') return id === 'vcelivosk' ? 'vosk:vcela' : 'tuk:' + id;
    if (druh === 'roztok') return 'roztok:' + id;
    if (druh === 'louh' || druh === 'vosk' || druh === 'kys') return druh + ':' + id;
    return 'jine:' + slug(id);
  }
  /** Český název suroviny podle klíče (u vlastních jmen z knihy). */
  function nazevKlice(k, zaloha) {
    const [a, b, c] = k.split(':');
    if (a === 'tuk' && J.TUK[b]) return J.TUK[b].n; if (a === 'vosk' && J.VOSK[b]) return J.VOSK[b].n;
    if (a === 'louh') return b === 'na' ? 'Hydroxid sodný (NaOH)' : 'Hydroxid draselný (KOH)';
    if (a === 'roztok') return `Zásobní roztok ${b === 'na' ? 'NaOH' : 'KOH'} ${J.fmt(+c)} %`; if (a === 'kys') return 'Kyselina citronová';
    return zaloha || b;
  }
  const jeKlic = (k) => typeof k === 'string' && /^(tuk|louh|vosk|jine|kys):[\w-]{1,60}$|^roztok:(na|k):\d{1,2}(\.\d+)?$/.test(k);
  function normPohyb(p) {
    if (!p || typeof p !== 'object' || !TYPY.includes(p.typ) || !J.jeDatum(p.datum)) return null;
    const radky = (Array.isArray(p.radky) ? p.radky : []).slice(0, 60).filter((r) => r && jeKlic(r.k)).map((r) => ({ k: r.k, n: txt(r.n, 60), g: cis(r.g, 0, -1e7, 1e7), kc: r.kc == null ? null : cis(r.kc, null, 0, 1e8) }));
    return radky.length ? { id: J.jeId(p.id, 80) ? p.id : 'p' + Math.random().toString(36).slice(2, 10), typ: p.typ, datum: p.datum, varka: txt(p.varka, 40), nazev: txt(p.nazev, 60), zruseno: !!p.zruseno, radky } : null;
  }
  function normSklad(s) {
    s = s && typeof s === 'object' ? s : {}; const n = s.naklady || {}, vid = new Set();
    return { pohyby: (Array.isArray(s.pohyby) ? s.pohyby : []).map(normPohyb).filter((p) => p && !vid.has(p.id) && vid.add(p.id)), min: Object.fromEntries(Object.entries(s.min || {}).filter(([k, v]) => jeKlic(k) && +v > 0).map(([k, v]) => [k, +v])), naklady: { kus: cis(n.kus, 0, 0, 1e5), varka: cis(n.varka, 0, 0, 1e6) } };
  }
  /** Platné pohyby: bez zrušených; u jedné várky platí jen první výdej (kdyby zálohy ze dvou zařízení daly dva). */
  function platne(s) { const v = new Set(); return s.pohyby.filter((p) => !p.zruseno && !(p.typ === 'vydej' && p.varka && (v.has(p.varka) || !v.add(p.varka)))); }
  /** Stav: { klíč: { k, n, g, cena Kč/g nebo null, hodnota } }; cena je vážený průměr nákupů. */
  function stav(s) {
    const S = J.tabulka({}), daj = (r) => S[r.k] || (S[r.k] = { k: r.k, n: r.n || nazevKlice(r.k), g: 0, cena: null });
    for (const p of platne(s)) for (const r of p.radky) {
      const x = daj(r); if (r.n) x.n = r.n;
      if (p.typ === 'stav') x.g = r.g;
      else if (p.typ === 'vydej') x.g -= r.g;
      else { if (r.g > 0 && r.kc != null) { const mam = x.cena == null ? 0 : Math.max(0, x.g); x.cena = (mam * (x.cena || 0) + r.kc) / (mam + r.g); } x.g += r.g; }
    }
    for (const x of Object.values(S)) { x.g = z4(x.g); x.hodnota = x.cena == null ? null : Math.max(0, x.g) * x.cena; }
    return S;
  }
  const prevod = (R, k) => (R[k] || (R[k] = { k, n: '', g: 0 }));
  /** Co várka spotřebuje. Voda se nevede. Zablokovaný recept nespotřebuje nic (null). */
  function suroviny(druh, V) {
    if (!V || V.stop) return null; const M = {}, plus = (k, n, g) => { if (g > 0) { const x = prevod(M, k); x.g = z4(x.g + g); if (n) x.n = n; } };
    if (druh === 'svicka') { plus(klic('vosk', V.S.vosk), V.W.n, V.vosk); plus('tuk:stearin', J.TUK.stearin.n, V.stearin); plus(klic('jine', V.S.vune.nazev || 'Vůně'), V.S.vune.nazev || 'Vůně', V.vune); plus(klic('jine', 'Barvivo do svíček'), 'Barvivo do svíček', V.barvivo); return Object.values(M); }
    const R = V.R;
    for (const t of V.tuky) plus(t.r.id === 'vl' ? klic('jine', t.u.n) : klic('tuk', t.r.id), t.u.n, t.g);
    if (V.roztok) { plus(klic('roztok', 'na:' + R.zasoba.na), nazevKlice('roztok:na:' + R.zasoba.na), V.roztok.na); plus(klic('roztok', 'k:' + R.zasoba.k), nazevKlice('roztok:k:' + R.zasoba.k), V.roztok.k); }
    else { plus('louh:na', nazevKlice('louh:na'), V.na); plus('louh:k', nazevKlice('louh:k'), V.k); }
    plus('kys:citronova', 'Kyselina citronová', V.kys); plus(klic('jine', R.vune.nazev || 'Vůně'), R.vune.nazev || 'Vůně', V.vune);
    for (const p of V.prisady) plus(klic('jine', p.n || 'Přísada'), p.n || 'Přísada', p.g);
    for (const c of V.casti || []) plus(klic('jine', c.pigN || 'Barvivo'), c.pigN || 'Barvivo', c.pig);
    return Object.values(M);
  }
  /** Cena várky podle průměrných cen ve skladu; bezCeny = suroviny, které cenu nemají (součet je pak neúplný). */
  function cena(s, radky, ks) {
    const S = stav(s), bezCeny = []; let mat = 0;
    const r = radky.map((x) => { const c = S[x.k] && S[x.k].cena, kc = c == null ? null : x.g * c; if (kc == null) bezCeny.push(x.n || nazevKlice(x.k)); else mat += kc; return Object.assign({}, x, { kc }); });
    const rezie = s.naklady.varka + s.naklady.kus * ks; return { radky: r, material: mat, rezie, celkem: mat + rezie, kus: (mat + rezie) / Math.max(1, ks), bezCeny };
  }
  const chybi = (s, radky) => { const S = stav(s); return radky.map((x) => ({ k: x.k, n: x.n || nazevKlice(x.k), g: z4(x.g - (S[x.k] ? S[x.k].g : 0)) })).filter((x) => x.g > 1e-6); };
  const vydejVarky = (s, id) => platne(s).find((p) => p.typ === 'vydej' && p.varka === id) || null;
  /** Odečte várku právě jednou; když už odečtená je, vrátí false a nic nezmění. */
  function odecti(s, varka, nazev, datum, radky, ks) {
    if (!varka || !radky || !radky.length || vydejVarky(s, varka)) return false;
    const n = s.pohyby.filter((p) => p.typ === 'vydej' && p.varka === varka).length, c = cena(s, radky, ks || 1);
    s.pohyby.push({ id: `vydej-${varka}-${n}`, typ: 'vydej', datum, varka, nazev: txt(nazev, 60), zruseno: false, radky: c.radky.map((r) => ({ k: r.k, n: r.n, g: r.g, kc: r.kc == null ? null : z4(r.kc) })) }); return true;
  }
  function zrus(s, id) { const p = s.pohyby.find((q) => q.id === id); if (!p || p.zruseno) return false; p.zruseno = true; return true; }
  /** Cena vydané várky je zmrazená v době výdeje; režie na kus se počítá z aktuálního počtu kusů. */
  function cenaVydeje(s, p, ks) { const mat = p.radky.reduce((a, r) => a + (r.kc || 0), 0), rezie = s.naklady.varka + s.naklady.kus * ks; return { material: mat, celkem: mat + rezie, kus: (mat + rezie) / Math.max(1, ks), bezCeny: p.radky.filter((r) => r.kc == null).map((r) => r.n || nazevKlice(r.k)) }; }
  /** Příprava zásobního roztoku: ubere hydroxid, přidá roztok a cenu hydroxidu přenese na něj. V = J.zasobni(). */
  function pripravRoztok(s, id, datum, V) {
    if (V.stop || s.pohyby.some((p) => p.id === id)) return false; const l = 'louh:' + V.R.louh, r = `roztok:${V.R.louh}:${V.R.konc}`, x = stav(s)[l], kc = x && x.cena != null ? z4(x.cena * V.h) : null;
    s.pohyby.push({ id, typ: 'priprava', datum, varka: '', nazev: '', zruseno: false, radky: [{ k: l, n: nazevKlice(l), g: -V.h, kc: null }, { k: r, n: nazevKlice(r), g: V.g, kc }] }); return true;
  }
  /** Sloučí zálohu: týž pohyb se nepřidá dvakrát, zrušení vždy vyhrává. */
  function slucSklad(s, jiny) { const o = normSklad(jiny); let n = 0; for (const p of o.pohyby) { const q = s.pohyby.find((x) => x.id === p.id); if (q) q.zruseno = q.zruseno || p.zruseno; else { s.pohyby.push(p); n++; } } for (const k in o.min) if (!s.min[k]) s.min[k] = o.min[k]; if (!s.naklady.kus && !s.naklady.varka) s.naklady = o.naklady; return n; }
  /** Největší várka, na kterou stačí zásoby (jen to, co sklad vede). null = recept je zablokovaný nebo něco chybí úplně. */
  function podleZasob(s, R) {
    let V = J.mydlo(R); const S = stav(s); if (V.stop) return null; let r = R;
    for (let i = 0; i < 12; i++) {
      const p = suroviny('mydlo', V); if (!p) return null; const k = Math.min(...p.map((x) => (S[x.k] ? S[x.k].g : 0) / x.g)); if (!(k > 0)) return null;
      if (k >= 1 && k < 1.004 || (i > 6 && k >= 1)) return { R: r, V, celkem: V.celkem };
      r = J.normMydlo(J.nasob(r, Math.max(r.vaha, V.celkem * k * (i > 3 ? 0.997 : 1)))); V = J.mydlo(r); if (V.stop) return { R: r, V, celkem: V.celkem, stop: true };
    }
    return chybi(s, suroviny('mydlo', V)).length ? null : { R: r, V, celkem: V.celkem };
  }

  /* ================================================== zrání: úbytek hmotnosti z vlastních vážení ================================================== */
  /** vahy [{d, g}] → { body: [{ t dny, g, ub % }], tyden = úbytek za týden v % podle posledních dvou vážení, ustaleno, model }.
      Model m(t) = a + b·e^(−k·t) proložený nejmenšími čtverci; od–do = krajní předpovědi všech křivek, které sedí skoro stejně dobře. */
  function zrani(vahy, dolni) {
    const v = [...(vahy || [])].filter((q) => J.jeDatum(q.d) && q.g > 0).sort((a, b) => (a.d < b.d ? -1 : 1)); if (!v.length) return null;
    const body = v.map((q) => ({ d: q.d, t: J.rozdilDni(v[0].d, q.d), g: q.g, ub: (1 - q.g / v[0].g) * 100 })), n = body.length, L = body[n - 1], P = body[n - 2];
    const V = { body, tyden: P && L.t > P.t ? (1 - L.g / P.g) / (L.t - P.t) * 700 : null, model: null }; V.ustaleno = V.tyden != null && V.tyden < 1 && L.t - P.t >= 5 && L.t >= 14;
    if (n < 3 || L.t < 5 || !(body[0].g > L.g)) return V;
    const dno = Math.min(dolni > 0 ? dolni : 0, L.g), kr = []; let nej = null;
    for (let i = 0; i <= 260; i++) {
      const k = 0.008 * Math.pow(0.9 / 0.008, i / 260), e = body.map((q) => Math.exp(-k * q.t)); let s1 = 0, s2 = 0, y1 = 0, y2 = 0; e.forEach((x, j) => { s1 += x; s2 += x * x; y1 += body[j].g; y2 += body[j].g * x; });
      const det = n * s2 - s1 * s1; if (Math.abs(det) < 1e-12) continue; let b = (n * y2 - s1 * y1) / det, a = (y1 - b * s1) / n;
      if (a < dno) { a = dno; b = (y2 - a * s1) / s2; } if (!(b > 0)) continue;
      const m = { k, a, b, chyba: e.reduce((c, x, j) => c + (a + b * x - body[j].g) ** 2, 0) }; kr.push(m); if (!nej || m.chyba < nej.chyba) nej = m;
    }
    if (!nej) return V; const dil = Math.max(1, body[0].g * 0.001), pust = kr.filter((m) => m.chyba <= nej.chyba * 2 + n * dil * dil * 0.5), f = (m, t) => m.a + m.b * Math.exp(-m.k * t);
    V.model = { k: nej.k, a: nej.a, b: nej.b, g: (t) => f(nej, t), rozsah: (t) => { const x = pust.map((m) => f(m, t)); const s = f(nej, t), r = body[0].g * 0.005; return [Math.max(dno, Math.min(s - r, ...x)), Math.min(body[0].g, Math.max(s + r, ...x))]; }, smerodatna: Math.sqrt(nej.chyba / n) }; return V;
  }

  /* ================================================== zkouška hoření ================================================== */
  const CYKLU = 4, LIM = { okraj: 6, hloubka: 13, plamen: 50, plamenStop: 75 };
  const normCyklus = (c) => { c = c || {}; return { h: cis(c.h, 4, 0, 12), okraj: cis(c.okraj, null, 0, 200), hloubka: cis(c.hloubka, null, 0, 100), plamen: cis(c.plamen, null, 0, 300), saze: Math.round(cis(c.saze, 0, 0, 2)), hrib: Math.round(cis(c.hrib, 0, 0, 2)), nadoba: ['ok', 'horka', 'praskla'].includes(c.nadoba) ? c.nadoba : 'ok', zhasla: !!c.zhasla, vzplanuti: !!c.vzplanuti }; };
  function normZkouska(o) {
    if (!o || typeof o !== 'object' || !J.jeDatum(o.datum)) return null;
    return { id: J.jeId(o.id, 40) ? o.id : 'z' + Math.random().toString(36).slice(2, 10), datum: o.datum, nazev: txt(o.nazev || 'Zkouška', 60), typ: o.typ === 'forma' ? 'forma' : 'nadoba', vosk: J.VOSK[o.vosk] ? o.vosk : 'soja', sirka: cis(o.sirka, 70, 5, 500), knot: txt(o.knot, 40), vune: cis(o.vune, 0, 0, 40), konec: !!o.konec, pozn: txt(o.pozn, 1500), cykly: (Array.isArray(o.cykly) ? o.cykly : []).slice(0, 40).map(normCyklus) };
  }
  /** Řady knotů z tabulky pro daný vosk: [[název řady, [[od, do, knot]…]]…]; „CD 4 nebo ECO 4“ jsou dvě řady. */
  function radyKnotu(vosk, typ) {
    const W = J.VOSK[vosk] || J.VOSK.soja, kt = W.knot === 'parafin' && typ === 'forma' ? 'parafinLita' : W.knot, rady = {};
    for (const [a, b, s] of D.KNOTY[kt].rady) for (const x of s.split(/ nebo |, případně /)) { const m = x.match(/^(CD|ECO|LX) \d+$/); if (m) (rady[m[1]] = rady[m[1]] || []).push([a, b, x]); else if (!/^(CD|ECO|LX|dva)/.test(x)) (rady[''] = rady[''] || []).push([a, b, s]); }
    if (rady['']) { const v = new Set(); rady[''] = rady[''].filter((r) => !v.has(r[2]) && v.add(r[2])); }
    return { tab: kt, rady: Object.entries(rady) };
  }
  /** Vyhodnocení: { v: 'stop' | 'mensi' | 'vetsi' | 'spor' | 'ok' | 'malo', predbezne, duvody: [text], dalsi: knot nebo null, konecRady } */
  function vyhodnot(Z, ostatni) {
    const d = [], C = Z.cykly, stop = [], mene = [], vic = []; const F = J.fmt;
    if (!C.length) return { v: 'malo', predbezne: true, duvody: [], dalsi: null };
    C.forEach((c, i) => { const n = i + 1;
      if (c.vzplanuti) stop.push(`Cyklus ${n}: vzplanul druhý plamen nebo hladina vosku`); if (c.nadoba === 'praskla') stop.push(`Cyklus ${n}: nádoba praskla`); if (c.plamen > LIM.plamenStop) stop.push(`Cyklus ${n}: plamen ${F(c.plamen)} mm je nad mezí 75 mm`);
      if (c.plamen > LIM.plamen && c.plamen <= LIM.plamenStop) mene.push(`Cyklus ${n}: plamen ${F(c.plamen)} mm je vyšší než obvyklých 25 až 50 mm`);
      if (c.saze === 2) mene.push(`Cyklus ${n}: hodně sazí`); if (c.hrib === 2) mene.push(`Cyklus ${n}: z knotu odpadává uhlíková hlavička`); if (c.nadoba === 'horka') mene.push(`Cyklus ${n}: nádoba se přehřívá`);
      if (c.hloubka > LIM.hloubka) mene.push(`Cyklus ${n}: roztavený vosk je hluboký ${F(c.hloubka)} mm, obvykle bývá 6 až 13 mm`);
      if (c.zhasla) vic.push(`Cyklus ${n}: plamen se topí ve vosku nebo zhasl sám`);
      if (n >= CYKLU && c.h >= 3 && c.okraj > LIM.okraj) vic.push(`Cyklus ${n}: u stěny zbývá ${F(c.okraj)} mm tuhého vosku`); });
    const i0 = C.findIndex((c) => c.okraj > LIM.okraj && c.h >= 3), brzy = !vic.length && i0 >= 0 && C.length < CYKLU, predbezne = C.length < CYKLU;
    let v = stop.length ? 'stop' : mene.length && vic.length ? 'spor' : mene.length ? 'mensi' : vic.length ? 'vetsi' : predbezne ? 'malo' : 'ok';
    if (v === 'malo' && brzy) d.push(`Zatím zbývá u stěny ${F(C[i0].okraj)} mm vosku. V prvních cyklech to nevadí, rozhodne až čtvrtý.`);
    const V = { v, predbezne: predbezne && v !== 'stop', duvody: [...stop, ...mene, ...vic, ...d], dalsi: null, konecRady: false, uzZkousen: false };
    if (v === 'mensi' || v === 'vetsi' || v === 'stop') {
      const { rady } = radyKnotu(Z.vosk, Z.typ), r = rady.find(([, x]) => x.some((q) => q[2] === Z.knot));
      if (r) { const i = r[1].findIndex((q) => q[2] === Z.knot), n = r[1][i + (v === 'vetsi' ? 1 : -1)]; if (n) V.dalsi = n[2]; else V.konecRady = true; }
      if (V.dalsi && v !== 'stop') { const opak = v === 'mensi' ? 'vetsi' : 'mensi', jina = (ostatni || []).find((q) => q.id !== Z.id && q.vosk === Z.vosk && q.typ === Z.typ && Math.abs(q.sirka - Z.sirka) <= 3 && q.knot === V.dalsi && vyhodnot(q).v === opak); if (jina) V.uzZkousen = true; }
    }
    return V;
  }
  /** Jak dlouho má trvat jeden cyklus: hodina na každý palec průměru, nejvýš 4 h. */
  const delkaCyklu = (sirka) => Math.min(4, Math.max(1, Math.round(sirka / 25.4 * 2) / 2));
  /** Knot, který u téhle šířky a vosku prošel vlastní zkouškou. */
  const overenyKnot = (zk, S, sirka) => (sirka == null ? null : (zk || []).filter((z) => z.vosk === S.vosk && z.typ === S.typ && z.konec && Math.abs(z.sirka - sirka) <= 3 && Math.abs(z.vune - S.vune.proc) <= 2 && vyhodnot(z).v === 'ok').sort((a, b) => (a.datum < b.datum ? 1 : -1))[0] || null);

  /* ================================================== návrh receptu podle vlastností ================================================== */
  const CILE = J.tabulka({
    univerzal: { n: 'Univerzální na celé tělo', p: 'všechny vlastnosti v obvyklém rozmezí', r: { tvrdost: [32, 48], cisteni: [12, 19], pece: [48, 65], bubliny: [16, 40], krem: [18, 42], jod: [45, 68] } },
    jemne: { n: 'Jemné na pleť', p: 'málo odmašťuje, hodně pečuje', r: { tvrdost: [28, 42], cisteni: [3, 11], pece: [56, 72], bubliny: [8, 22], krem: [20, 45], jod: [48, 72] } },
    tvrde: { n: 'Tvrdé, dlouho vydrží', p: 'pomalu se rozmočí', r: { tvrdost: [44, 60], cisteni: [10, 20], pece: [38, 55], bubliny: [12, 30], krem: [28, 52], jod: [35, 56] } },
    penive: { n: 'Hodně pění', p: 'velké bubliny', r: { tvrdost: [30, 48], cisteni: [15, 21], pece: [46, 64], bubliny: [25, 40], krem: [18, 40], jod: [42, 68] } },
    kuchyn: { n: 'Na špinavé ruce', p: 'silně myje, na tělo spíš vysušuje', r: { tvrdost: [36, 58], cisteni: [18, 24], pece: [38, 58], bubliny: [18, 34], krem: [16, 40], jod: [38, 66] } },
  });
  /* Stropy podílu v % – zkušenost z oboru (odhad), stejné meze používají poznámky u tuků a kontrola receptu. */
  const ZLUKNE = ['slunecnice', 'hrozno', 'soja', 'kukurice', 'len', 'konopi', 'svetlice', 'vlasak', 'dyne', 'sipek', 'kmin'];
  const STROP = Object.assign({ ricin: 8, stearin: 5, jojoba: 3, vcelivosk: 3, kokos: 30, palmojadro: 30, babassu: 30 }, Object.fromEntries(ZLUKNE.map((k) => [k, 15])));
  const ZVIRECI = ['sadlo', 'luj', 'vcelivosk'], PALMA = ['palma', 'palmojadro'], BEZNE = ['oliva', 'kokos', 'sadlo', 'repka', 'ricin', 'slunecniceHO', 'bambucke', 'palma'];
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const strop = (id, zas, celkem) => Math.min(STROP[id] == null ? 80 : STROP[id], zas ? Math.floor((zas[id] || 0) / celkem * 100 + 1e-9) : 100);
  /** Najde až `kolik` různých receptů. o = { cil: {vlastnost: [od, do]}, tuky: [id], celkem g, R základ receptu, zasoby: {id: g} nebo null }.
      Vrací jen recepty, které prošly J.mydlo() bez zákazu: [{ podily: {id: %}, tuky, V, odchylka, mimo: [vlastnosti mimo cíl] }]. */
  function navrhni(o, kolik) {
    const ids = [...new Set(o.tuky)].filter((id) => J.TUK[id] && id !== 'jojoba'), max = Object.fromEntries(ids.map((id) => [id, strop(id, o.zasoby, o.celkem)])), pouz = ids.filter((id) => max[id] >= 2); if (!pouz.length) return [];
    const LAUR = ['kokos', 'palmojadro', 'babassu'], nej = Object.entries(o.cil), T = pouz.map((id) => ({ u: J.TUK[id], id })), N = T.length;
    const hodn = (p) => { let s = 0, laur = 0, zl = 0, poc = 0; const tk = T.map((t, i) => ({ g: p[i], u: t.u })).filter((t) => t.g > 0), vl = J.vlastnosti(tk); if (!vl) return 1e9;
      for (const [k, [a, b]] of nej) { const x = vl[k], od = x < a ? (a - x) / 10 : x > b ? (x - b) / 10 : 0; s += od * od * 10 + od; }
      p.forEach((x, i) => { if (!x) return; poc++; if (LAUR.includes(pouz[i])) laur += x; if (ZLUKNE.includes(pouz[i])) zl += x; if (x > max[pouz[i]]) s += (x - max[pouz[i]]) * 5; if (x < 5 && !['ricin', 'stearin', 'vcelivosk'].includes(pouz[i])) s += 0.6; });
      if (laur > 30) s += (laur - 30) * 3; if (zl > 15) s += (zl - 15) * 3; return s + Math.max(0, poc - 3) * 0.12; };
    const rnd = mulberry(20261230 + N), vys = new Map();
    for (let st = 0; st < 26; st++) {
      let p = pouz.map(() => 0), zb = 100; for (let i = 0; i < 400 && zb > 0; i++) { const j = st < N && i === 0 ? st : Math.floor(rnd() * N), q = Math.min(5, zb, max[pouz[j]] - p[j]); if (q > 0) { p[j] += q; zb -= q; } } if (zb > 0) { for (let j = 0; j < N && zb > 0; j++) { const q = Math.min(zb, max[pouz[j]] - p[j]); if (q > 0) { p[j] += q; zb -= q; } } } if (zb > 0) continue;
      let h = hodn(p);
      for (const kr of [20, 10, 5, 2, 1]) for (let zlep = true, it = 0; zlep && it < 60; it++) { zlep = false; let nl = null; for (let a = 0; a < N; a++) if (p[a] >= kr) for (let b = 0; b < N; b++) if (a !== b && p[b] + kr <= max[pouz[b]]) { p[a] -= kr; p[b] += kr; const x = hodn(p); if (x < h - 1e-9 && (!nl || x < nl[0])) nl = [x, a, b]; p[a] += kr; p[b] -= kr; } if (nl) { h = nl[0]; p[nl[1]] -= kr; p[nl[2]] += kr; zlep = true; } }
      vys.set(p.join(), [h, p]);
    }
    const out = [];
    for (const [h, p] of [...vys.values()].sort((a, b) => a[0] - b[0])) {
      if (out.length >= (kolik || 3)) break; if (out.some((q) => q.p.reduce((s, x, i) => s + Math.abs(x - p[i]), 0) < 20)) continue;
      if (LAUR.reduce((s, id) => s + (p[pouz.indexOf(id)] || 0), 0) > 30.01) continue;
      const kr = o.R.vaha, tuky = pouz.map((id, i) => ({ id, pct: p[i], g: +(Math.floor(o.celkem * p[i] / 100 / kr + 1e-9) * kr).toFixed(2) })).filter((t) => t.g > 0).sort((a, b) => b.g - a.g);
      const R = J.normMydlo(Object.assign({}, J.kopie(o.R), { tuky: tuky.map((t) => ({ id: t.id, g: t.g })), rezim: 'pocitat' })), V = J.mydlo(R); if (V.stop) { out.zablokovane = V; continue; }      // stejná kontrola jako u ručně psaného receptu
      const mimo = nej.filter(([k, [a, b]]) => V.vlastnosti[k] < a - 0.5 || V.vlastnosti[k] > b + 0.5).map(([k]) => k); out.push({ p, podily: Object.fromEntries(tuky.map((t) => [t.id, t.pct])), tuky: R.tuky, R, V, odchylka: h, mimo });
    }
    return out;
  }

  const API = { SKLAD0, klic, nazevKlice, jeKlic, normSklad, normPohyb, platne, stav, suroviny, cena, chybi, vydejVarky, odecti, zrus, cenaVydeje, pripravRoztok, slucSklad, podleZasob, zrani, CYKLU, LIM, normCyklus, normZkouska, radyKnotu, vyhodnot, delkaCyklu, overenyKnot, CILE, STROP, ZVIRECI, PALMA, BEZNE, navrhni, slug, z2 };
  if (NODE) module.exports = API; else window.MydlaDilna = API;
})();
