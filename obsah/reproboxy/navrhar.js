/* ============================================================
   Reproboxy na míru – hledání návrhu podle zadání (bez DOM, běží i v node).

   hledej(zad, menice, zaklad, vz) je generátor: průběžně vydává {hotovo: 0–1}, nakonec vrací {navrhy, duvody, zkouseno}.
   zad = {typy: ['uzavrena', 'reflex', 'pasivni', 'pasmova'], f3 (nejvýš, Hz), L (dB v 1 m, poloprostor), fmin (Hz), prikon (nejvýš W zesilovače),
          objem (nejvýš l čistého objemu, obě komory), maxW, maxH, maxD (vnější mm), vaha (0 = co nejmenší bedna … 1 = co nejhlubší bas)}
   zaklad = současný návrh; přebírá se materiál, spoje, tloušťky, výška, výplň a vysokotónový reproduktor.
   propust(n, měnič), sZaricem(n, měnič) – převod návrhu na jiný typ bedny se vším, co k němu patří.
   Nabídne se jen bedna, kterou kontrola pustí bez jediné chyby i upozornění: vejde se, dá se postavit a měnič, zářič ani nátrubek nepřekročí mez.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, R = uzel ? require('./jadro.js') : window.REPRO, B = uzel ? require('./bedna.js') : window.REPRO_BEDNA, PR = uzel ? require('./priklady.js') : window.REPRO_PRIKLADY, PI = Math.PI;
  const POMERY = [[1, 1.6, 0.6], [1, 1.25, 0.8], [1, 1.6, 1], [1, 2, 1.25], [1, 1.35, 1.35], [1, 2.6, 1.3], [1.25, 1, 0.8], [1, 1.2, 1.7]], SIROKE = [[1, 1.1, 1.05], [1.3, 1.1, 1.35], [1.5, 1, 1.5], [1.9, 1, 1.85]], TRUBKY = [[1, 34], [1, 44], [1, 57], [1, 68], [1, 75], [1, 100], [1, 125], [2, 100], [1, 150], [2, 125], [2, 150], [3, 150]], STERB = [15, 20, 25, 30, 38];

  /** Rychlý odhad: f3 a převýšení z řídké mřížky (stejný obvod jako meze). */
  function rychle(S) {
    const F = R.rada(S.m.fs / 3, S.m.fs * 12, 70), r = R.pRef(S), G = F.map((f) => R.db(R.K.abs(R.bod(S, f, true).p) / r)); let sp = -Infinity, is = 0; G.forEach((x, i) => { if (x > sp) { sp = x; is = i; } });
    const pas = S.typ === 'pasmova', ref = pas ? sp : 0, cis = (i) => F[i - 1] * Math.pow(F[i] / F[i - 1], (ref - 3.01 - G[i - 1]) / (G[i] - G[i - 1])); let f3 = NaN; for (let i = pas ? is : 69; i > 0; i--) if (G[i - 1] < ref - 3.01 && G[i] >= ref - 3.01) { f3 = cis(i); break; }
    let f3h = Infinity; if (pas) for (let i = is + 1; i < 70; i++) if (G[i] < ref - 3.01) { f3h = F[i - 1]; break; }
    return { f3, f3h, spicka: pas ? 0 : Math.max(0, sp) };
  }
  /** Příkon (W), při kterém nejslabší místo od fmin do fmax zahraje L dB. */
  function prikonPro(S, fmin, fmax, L) { let m = Infinity; for (const f of R.rada(fmin, fmax, 40)) m = Math.min(m, R.velicinyBodu(S, f).spl); return (S.N.prikon || 1) * Math.pow(10, (L - m) / 10); }

  function* hledej(zad, menice, zaklad, vz = R.vzduch()) {
    const out = [], duv = { hloubka: 0, hlasitost: 0, rozmery: 0, stavba: 0 }, kf = B.VYPLN[zaklad.vypln === 'plna' ? 'lehka' : zaklad.vypln].k; let zk = 0, krok = 0; const celk = menice.length * zad.typy.length;
    for (const ts of menice) for (const typ of zad.typy) {
      yield { hotovo: krok++ / celk }; const m = R.skupina(R.menic(ts, vz), 1); if (!m.fs || !ts.vnejsi || !ts.hloubka || !m.xmax || !m.pmax) continue; const lad = typ === 'reflex' || typ === 'pasivni'; if (lad && (m.qts > 0.6 || m.ebp < 50)) continue; if (typ === 'pasmova' && m.qts > 0.75) continue;
      const V0 = m.Vas * 1000, kand = [], zaklN = (o) => PR.slij(PR.novyNavrh(zaklad), Object.assign({ menic: ts.id, pocet: 1, iso: false, zapojeni: 'p', typ, prikon: 1, fmin: zad.fmin, vMax: Math.min(17, zaklad.vMax), rg: zaklad.rg, vypln: zaklad.vypln === 'plna' ? 'lehka' : zaklad.vypln, hp: { rad: 0, f: 30 }, lt: { je: false }, eq: { a: { typ: '' }, b: { typ: '' }, c: { typ: '' } }, skryty: false }, o));
      const objemy = R.rada(Math.max(0.5, V0 * 0.12), Math.max(1, Math.min(zad.objem, V0 * 2.5)), 9).filter((v) => v <= zad.objem * 1.0001 && v >= V0 * 0.1), S = (n) => R.soustava(m, Object.assign({}, n, { vypln: n.typ === 'pasmova' ? B.VYPLN[n.vypln].k : kf, sp: 0 }), vz);
      // pásmová propust musí sahat aspoň do 70 Hz, jinak na ni nenaváže další bedna
      const zkus = (n) => { zk++; const s = S(n), q = rychle(s); if (!isFinite(q.f3) || q.spicka > 1.2 || q.f3h < 70) return; if (q.f3 > zad.f3 * 1.02) { duv.hloubka++; return; } const P = prikonPro(s, zad.fmin, typ === 'pasmova' ? Math.max(zad.fmin * 1.2, n.fb * 1.1) : 200, zad.L); n.prikon = +Math.max(0.1, P * 1.02).toPrecision(3); const s2 = S(n), U = R.souhrn(s2, zad.fmin); if (n.prikon > zad.prikon || U.pBezp < n.prikon) { duv.hlasitost++; return; }
        const V = n.vb + (typ === 'pasmova' ? n.vp : 0); kand.push({ n, V, f3: q.f3, U, z: (1 - zad.vaha) * Math.log2(V / 10) + zad.vaha * 3 * Math.log2(q.f3 / 40) + q.spicka * 0.15 }); };
      if (typ === 'uzavrena') for (const vb of objemy) { const n = zaklN({ vb: +vb.toPrecision(3), qmc: B.VYPLN[zaklad.vypln].qmc }); if (S(n).qtc <= 1) zkus(n); yield { hotovo: (krok - 0.8) / celk }; }
      if (typ === 'reflex') for (const vb of objemy) for (const h of [0.75, 0.85, 0.95, 1.05, 1.15, 1.3]) for (const hp of [0, 2]) { const fb = +(m.fs * h).toFixed(1); zkus(zaklN({ vb: +vb.toPrecision(3), fb, hp: { rad: hp, f: Math.max(8, Math.round(fb * 0.75)) } })); yield { hotovo: (krok - 0.8) / celk }; }
      if (typ === 'pasivni') for (const vb of objemy) for (const z of PR.ZARICE) for (const kus of [1, 2]) { if (kus * z.sd * z.xmax < 1.5 * ts.sd * ts.xmax || kus * z.sd > 5 * ts.sd) continue; for (const h of [0.85, 0.95, 1.1, 1.25]) { const fb = +(m.fs * h).toFixed(1), n = zaklN({ vb: +vb.toPrecision(3), fb, hp: { rad: 2, f: Math.max(8, Math.round(fb * 0.75)) }, pz: PR.zaric(z.id, { n: kus, kde: kus === 2 ? 'obe' : 'zada' }) }); if (S(n).pridat >= 0) zkus(n); yield { hotovo: (krok - 0.8) / celk }; } }
      if (typ === 'pasmova') for (const s of [0.7, 0.6]) for (const q of [0.6, 0.7, 0.8, 0.95, 1.1]) { const a = R.naladeniPasmove(m.qts, s, q); if (!a) continue; const vb = m.Vas * 1000 * a.vb / B.VYPLN[zaklad.vypln].k, vp = m.Vas * 1000 * a.vp; if (vb + vp <= zad.objem && vb > 1) zkus(zaklN({ vb: +vb.toPrecision(3), vp: +vp.toPrecision(3), fb: +(a.h * m.fs).toFixed(1), pasS: s, pasQ: q, qmc: B.VYPLN[zaklad.vypln].qmc })); }
      // nejlepší kandidáti: skutečná bedna, nátrubek a celá kontrola
      kand.sort((a, b) => a.z - b.z); let mam = 0;
      const vzato = [];
      for (const k of kand) { if (mam >= 2 || vzato.length >= 14) break; if (vzato.some((q) => Math.abs(q.V / k.V - 1) < 0.2 && Math.abs(q.f3 / k.f3 - 1) < 0.08 && (q.hotov || q.n.hp.rad === k.n.hp.rad))) continue; vzato.push(k); const r = yield* postav(k, zad, ts, m, vz, krok, celk); if (r.ok) { k.hotov = true; out.push(r.ok); mam++; } else duv[r.proc]++; }
    }
    out.sort((a, b) => a.z - b.z); return { navrhy: out.slice(0, 8), duvody: duv, zkouseno: zk };
  }

  /** Najde k akustickému návrhu tvar bedny a nátrubek, které projdou celou kontrolou. */
  function* postav(k, zad, ts, m, vz, krok, celk) {
    const typ = k.n.typ, trub = typ === 'reflex' || typ === 'pasmova'; let porty = [null], proc = 'stavba';
    if (trub) {   // objemový tok nátrubkem je na průřezu nezávislý → rovnou nejmenší průřez s rezervou v rychlosti
      const tok = R.souhrn(R.soustava(m, Object.assign({}, k.n, { vypln: B.VYPLN[k.n.vypln].k, sp: 1 }), vz), k.n.fmin).v, Smin = Math.max(tok / (0.8 * k.n.vMax), 0.3 * R.plochaSmall(k.n.fb, m.vd));
      porty = TRUBKY.filter(([n, d]) => n * PI * d * d / 4e6 >= Smin).slice(0, 4).map(([n, d]) => ({ druh: 'trubka', n, d, stena: d < 80 ? 2 : 3, konec: 'priruba', kde: 'celo' })); if (typ === 'reflex') porty.push(...STERB.map((h) => ({ druh: 'sterbina', h, Smin })));
    }
    for (const [pw, ph, pd] of typ === 'pasmova' ? [...POMERY, ...SIROKE] : POMERY) for (const port of porty) {
      yield { hotovo: (krok - 0.3) / celk };
      const n = PR.kopie(k.n); if (port) { const { Smin, ...q } = port; Object.assign(n.port, q); } Object.assign(n.bedna, { rezim: 'pomer', pomer: 'vlastni', pw, ph, pd, posun: 0, vyztuhy: typ === 'pasmova' ? 0 : n.vb > 45 ? 1 : 0 });
      const b = B.spocti(n, ts, vz); if (b.chyba || (port && port.Smin && b.P.S < port.Smin)) continue; if (b.W > zad.maxW || b.H > zad.maxH || b.D > zad.maxD) { proc = 'rozmery'; continue; }
      const S = R.soustava(m, Object.assign({}, n, { vypln: B.VYPLN[n.vypln].k, sp: b.P ? b.P.S : 0 }), vz), rychlyU = Object.assign({}, k.U, { v: 0 }); if (B.kontroly(n, ts, m, S, rychlyU, b, vz).some((q) => q.u === 'chyba')) continue;
      const U = R.souhrn(S, n.fmin); if (U.f3 > zad.f3 * 1.001 || U.pBezp < n.prikon) continue;
      if (B.kontroly(n, ts, m, S, U, b, vz).some((q) => q.u === 'chyba' || q.u === 'pozor')) continue;
      return { ok: { n, ts, f3: U.f3, f3h: U.f3h, V: k.V, vnejsi: [b.W, b.H, b.D], prikon: n.prikon, rezerva: 10 * Math.log10(U.pBezp / n.prikon), z: (1 - zad.vaha) * Math.log2(b.W * b.H * b.D / 1e7) + zad.vaha * 3 * Math.log2(U.f3 / 40) } };
    }
    return { proc };
  }
  /* ============================================================ přepnutí typu bedny ============================================================ */
  function posud(n, ts, vz) { const m = R.skupina(R.menic(ts, vz), n.pocet, n.zapojeni, n.iso), S0 = R.soustava(m, Object.assign({}, n, { vypln: B.VYPLN[n.vypln].k, sp: 0 }), vz); return { m, S0, qts: S0.qts }; }
  /** Zkusí současný tvar bedny a pak hotové poměry stran; varianty = úpravy návrhu. Vrátí nejlepší návrh (nejméně chyb a upozornění). */
  function nejlepsi(n, ts, vz, varianty) {
    const tvary = [null, ...POMERY, ...(n.typ === 'pasmova' ? SIROKE : [])]; let nej = null;     // propust potřebuje půdorys aspoň na velikost koše
    for (const [i, u] of varianty.entries()) {
      const a = PR.slij(PR.kopie(n), u), m = R.skupina(R.menic(ts, vz), a.pocet, a.zapojeni, a.iso), kf = B.VYPLN[a.vypln].k, trub = a.typ === 'pasmova' || a.typ === 'reflex'; let U = null;
      for (const [j, t] of tvary.entries()) { const b = PR.kopie(a); if (t) Object.assign(b.bedna, { rezim: 'pomer', pomer: 'vlastni', pw: t[0], ph: t[1], pd: t[2], posun: 0 }); const bed = B.spocti(b, ts, vz); if (bed.chyba) continue; const S = R.soustava(m, Object.assign({}, b, { vypln: kf, sp: trub && bed.P ? bed.P.S : 0 }), vz); if (!U || (b.port.druh === 'sterbina' && trub)) U = R.souhrn(S, b.fmin);
        const k = B.kontroly(b, ts, m, S, U, bed, vz), z = k.filter((q) => q.u === 'chyba').length * 100 + k.filter((q) => q.u === 'pozor').length * 10 + i * 0.5 + j * 0.1; if (!nej || z < nej.z) nej = { n: b, z }; if (z < 10) return b; }
    }
    return nej && nej.n;
  }
  /** Průměry trubky, ve kterých proudění nepřekročí mez (od nejmenší), jako úpravy návrhu. */
  function trubky(n, m, vz) {
    const tok = R.souhrn(R.soustava(m, Object.assign({}, n, { vypln: B.VYPLN[n.vypln].k, sp: 1 }), vz), n.fmin).v, pl = ([k, d]) => k * PI * d * d / 4e6, S = [...TRUBKY].sort((a, b) => pl(a) - pl(b)), od = S.findIndex((q) => pl(q) >= tok / (0.95 * n.vMax)), i = od < 0 ? S.length : od, t = [...S.slice(i), ...S.slice(0, i).reverse()];     // nejdřív dost široké, pak užší (raději foukání než nesmyslná délka)
    return t.flatMap(([k, d]) => ['celo', 'zada'].map((kde) => ({ port: { druh: 'trubka', n: k, d, stena: d < 80 ? 2 : 3, konec: 'priruba', kde } })));
  }
  /** Když se návrh po přepnutí typu nedá postavit, najde mu jiný tvar bedny (a u bassreflexu nátrubek). */
  function srovnej(n, ts, vz = R.vzduch()) { const m = R.skupina(R.menic(ts, vz), n.pocet, n.zapojeni, n.iso); return nejlepsi(n, ts, vz, [{}, ...(n.typ === 'reflex' ? trubky(n, m, vz) : [])]) || n; }
  /** Komory, ladění a nátrubek pásmové propusti podle pasS a pasQ; null, když to s měničem nejde. */
  function propust(n0, ts, vz = R.vzduch()) {
    const n = Object.assign(PR.kopie(n0), { typ: 'pasmova' }), { m, qts } = posud(Object.assign({}, n, { typ: 'uzavrena' }), ts, vz); let q = n.pasQ; if (q < qts * 1.1) q = Math.ceil(qts * 1.4 * 20) / 20; const a = q <= 2 ? R.naladeniPasmove(qts, n.pasS, q) : null; if (!a) return null; n.pasQ = q;
    n.vb = +(m.Vas * 1000 * a.vb / B.VYPLN[n.vypln].k).toPrecision(3); n.vp = +(m.Vas * 1000 * a.vp).toPrecision(3); n.fb = +(a.h * m.fs).toFixed(1); if (!(n.vb >= 0.3 && n.vb <= 1000 && n.vp >= 0.3 && n.vp <= 1000)) return null;
    return nejlepsi(n, ts, vz, trubky(n, m, vz));
  }
  /** Převede návrh na bednu s pasivním zářičem: objem a ladění převezme (z uzavřené spočítá) a vybere zářič, který stačí. */
  function sZaricem(n0, ts, vz = R.vzduch()) {
    const n = PR.kopie(n0), { m, qts } = posud(Object.assign({}, n, { typ: 'uzavrena' }), ts, vz), uz = n.typ === 'uzavrena' || n.typ === 'pasmova'; n.typ = 'pasivni'; if (uz) { const q = R.naladeni(qts, n.ql); if (q) { n.vb = +Math.min(1000, m.Vas / q.alfa * 1000 / B.VYPLN[n.vypln].k).toPrecision(3); n.fb = +(q.h * m.fs).toFixed(1); } }
    const v = []; for (const z of PR.ZARICE) for (const k of z.id === 'z25' ? [1, 2, 4] : [1, 2]) for (const kde of k > 1 ? ['obe', 'zada'] : ['celo', 'zada']) { if (k * z.sd * z.xmax >= 1.5 * m.vd * 1e7) v.push({ pz: PR.zaric(z.id, { n: k, kde }) }); }
    if (!v.length) v.push({ pz: PR.zaric('z25', { n: 2, kde: 'obe' }) }, { pz: PR.zaric('z25', { n: 4, kde: 'obe' }) }); for (const q of [...v]) { const S = R.soustava(m, Object.assign({}, n, { vypln: B.VYPLN[n.vypln].k }, q), vz); if (S.pridat < 0) v.push(Object.assign({ fb: +(S.fbBez * 0.985).toFixed(1) }, q)); }   // příliš těžký zářič: raději naladit o něco níž
    return nejlepsi(n, ts, vz, v) || Object.assign(n, { pz: v[0].pz });
  }

  /** Dokončí hledání naráz (pro testy). */
  function vse(...a) { const g = hledej(...a); let r = g.next(); while (!r.done) r = g.next(); return r.value; }

  const API = { srovnej, propust, sZaricem, hledej, vse, rychle, prikonPro };
  if (uzel) module.exports = API; else window.REPRO_NAVRHAR = API;
})();
