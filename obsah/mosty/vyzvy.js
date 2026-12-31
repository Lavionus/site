/* ============================================================
   Mostní dílna – výzva dne a vlastní úkoly (bez DOM).
   Výzva dne vzniká jen z data: všem stejná a vždy splnitelná, protože
   rozpočet se odvozuje od mostu, který dílna sama postavila a zkouškou
   vozidlem ověřila (_test/mosty_test.js vyzvy projde celý rok).
   Vlastní úkol = staveniště z volné dílny + pravidla, posílá se odkazem.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'), require('./ulohy.js'), require('./optimal.js'));
  else koren.MOSTY_VYZVY = tovarna(koren.MOSTY, koren.MOSTY_ULOHY, koren.MOSTY_OPTIMAL);
})(typeof self !== 'undefined' ? self : this, function (M, U, O) {
  'use strict';
  const D = M.RADY.drevo, A = M.RADY.s235, B = M.RADY.s355, L = M.RADY.lano;
  function nahoda(text) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Náročnost podle dne v týdnu (0 = neděle): začátek týdne je snadný, víkend pro zkušené.
  const NAROCNOST = [3, 1, 1, 2, 2, 2, 3];
  const ROZSAHY = { 1: { L: [8, 10, 12, 14], voz: ['pruvod', 'osobni', 'dodavka', 'traktor'] }, 2: { L: [14, 16, 18, 20], voz: ['traktor', 'autobus', 'nakladak', 'dodavka'] }, 3: { L: [22, 24, 26, 28, 30, 32], voz: ['nakladak', 'autobus', 'jerab', 'kamion', 'lokomotiva'] } };
  const DRUHY = {
    volno: { nazev: 'Volné rozpětí', text: 'Žádná past, jen rozpočet. Hlídejte pruty s malým využitím – tam se dá ušetřit.' },
    dole: { nazev: 'Nic nad silnicí', text: 'Nad mostovku dnes nesmí nic. Nosník se musí schovat pod ni.' },
    prujezd: { nazev: 'Průjezd pro lodě', text: 'Pod mostem musí zůstat volno, konstrukce patří nad silnici.' },
    kotvy: { nazev: 'Kotvy ve skále', text: 'Ve skále pod silnicí jsou dvě pevné kotvy navíc. Vyplatí se je použít?' },
    svah: { nazev: 'Do kopce', text: 'Pravý břeh je výš a mostovka stoupá, jak nejvíc smí: metr na čtyři metry.' },
    tuhy: { nazev: 'Skoro se neprohne', text: 'Únosnost nestačí, rozhoduje průhyb. Pomáhá vysoký nosník a silné pásy.' },
    lana: { nazev: 'Kotvy za břehem', text: 'Za oběma břehy jsou kotvy pro lana. Lano unese jen tah, zato je lehké.' },
  };

  /** Výzva pro den 'RRRR-MM-DD': úkol ve stejném tvaru jako v ulohy.js, navíc druh: 'den', datum, narocnost. */
  const sklad = new Map();
  function den(datum) {
    if (sklad.has(datum)) return sklad.get(datum); if (!platny(datum)) return null;
    const tyden = new Date(datum + 'T12:00:00Z').getUTCDay(), nar = NAROCNOST[tyden], roz = ROZSAHY[nar]; let u = null;
    for (let pokus = 0; !u; pokus++) {     // nejde-li zadání postavit, vezme se další; prosté rozpětí jde vždy
      const R = nahoda(`mosty ${datum} ${pokus}`), z = p => p[Math.floor(R() * p.length)], druhy = nar === 1 ? ['volno', 'dole', 'prujezd', 'kotvy'] : nar === 2 ? ['volno', 'dole', 'prujezd', 'svah', 'tuhy', 'kotvy'] : ['volno', 'dole', 'prujezd', 'tuhy', 'kotvy', 'lana'];
      const druh = pokus > 12 ? 'volno' : z(druhy); let l = z(roz.L); const vozidlo = pokus > 12 ? 'dodavka' : z(roz.voz), v = M.VOZIDLA[vozidlo]; if (druh === 'svah') l = l > 18 ? 20 : l > 14 ? 16 : 12; if (druh === 'lana' && l % 4) l += 2;
      const krok = l > 20 ? 2 : 1, h = Math.max(6, Math.round(l / 3)), st = { L: l, krok, hloubka: h, ymax: Math.max(4, Math.ceil(l / 3 / krok) * krok), vozidlo, krajina: Math.floor(R() * 4) }; let pruhyb = 0;
      if (druh === 'dole') { st.ymax = 0; st.ymin = -Math.max(2, Math.ceil(l / 6 / krok) * krok); st.hloubka = Math.max(h, -st.ymin + 3); }
      if (druh === 'prujezd') st.prekazky = [[krok, -h + 1, l - krok, 0, 'plavební průjezd']];
      if (druh === 'kotvy') { const y = -Math.max(3, Math.round(l / 4 / krok) * krok); st.hloubka = -y + 4; st.ymin = y - krok; st.kotvy = [[0, 0, 'p'], [l, 0, 'k'], [0, y, 'p'], [l, y, 'p']]; }
      if (druh === 'svah') { st.y1 = l / 4; st.ymax = st.y1 + 5; }
      if (druh === 'tuhy') pruhyb = z([500, 600, 800]);
      if (druh === 'lana') { const k = Math.round(l / 3 / krok) * krok; Object.assign(st, { xmin: -k - krok, xmax: l + k + krok, ymin: 0, ymax: Math.ceil(l / 2 / krok) * krok, kotvy: [[0, 0, 'p'], [l, 0, 'k'], [-k, 0, 'p'], [l + k, 0, 'p']] }); }
      const lehke = v.hmotnost < 11, deck = v.vlak ? ['m3'] : lehke ? ['m1', 'm2'] : ['m2'], mat = lehke && R() < 0.6 ? D : nar === 3 ? [...A, ...B] : R() < 0.35 && !v.vlak ? [...D, ...A] : A;
      const n = { id: 'den-' + datum, druh: 'den', datum, narocnost: nar, nazev: DRUHY[druh].nazev, text: DRUHY[druh].text, zadani: druh, povolene: [...deck, ...mat, ...(druh === 'lana' ? L : [])], pruhyb, st };
      const r = vzorove(n); if (!r) continue; n.reseni = () => { const m = U.zaklad(n); m.uzly = r.uzly.map(q => q.slice()); m.pruty = r.pruty.map(q => q.slice()); return m; };
      u = U.meze(n, M.cena(r).celkem, nar === 1 ? 1.4 : nar === 2 ? 1.3 : 1.22);
    }
    sklad.set(datum, u); return u;
  }
  /** Nejlevnější vzorový most, který zadání splní a který vozidlo opravdu přejede. */
  function vzorove(u) {
    const z = U.zaklad(u), pov = u.povolene, mats = ['drevo', 's235', 's355'].filter(k => M.RADY[k].some(id => pov.includes(id))), kand = [];
    const vz = O.vzory(z, Object.assign({ povolene: pov, mostovka: true }, u.st.L > 20 ? { vysky: [1 / 9, 1 / 6], pole: 3 } : { vysky: [1 / 8, 1 / 5] }));
    for (const tvar of vz) { const q = M.navrhni(tvar, { povolene: pov, materialy: mats, mostovka: true }); if (q.ok) kand.push([M.cena(q.most).celkem, q.most]); }
    kand.sort((a, b) => a[0] - b[0]);
    for (const [, m] of kand) {
      const s = m; if (u.pruhyb) for (let k = 0; k < 30; k++) {       // zesilovat nejvyužitější pásy, dokud průhyb nevyhoví
        const ob = M.obalka(s, 2); if (!ob.ok || ob.pruhyb <= u.st.L / u.pruhyb) break;
        let b = null; s.pruty.forEach((p, i) => { const pr = M.PROFILY[p[2]], r = pr.deck ? null : M.RADY[pr.mat], id = r && r[r.indexOf(p[2]) + 1]; if (!id || !pov.includes(id)) return; const w = Math.max(Math.abs(ob.pruty[i].Nmax), Math.abs(ob.pruty[i].Nmin)) ** 2 * M.delka(s, p) / (pr.E * pr.A) / ((M.PROFILY[id].cena - pr.cena) || 1); if (!b || w > b.w) b = { w, i, id }; }); if (!b) break; s.pruty[b.i][2] = b.id;
      }
      if (!M.zkouska(s, { povolene: pov, pruhyb: u.pruhyb }).ok) continue; const j = M.prejezd(s); if (j.ok && (!u.pruhyb || j.pruhyb <= u.st.L / u.pruhyb)) return s;
    }
    return null;
  }
  /** Je 'RRRR-MM-DD' opravdový den? (31. února projde v Chromiu, ve Firefoxu ne) */
  const platny = datum => { const d = /^\d{4}-\d\d-\d\d$/.test(datum) ? new Date(datum + 'T12:00:00Z') : NaN; return !isNaN(d) && d.toISOString().slice(0, 10) === datum; };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const posun = (datum, n) => { const d = new Date(datum + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  /** Kolik dní v řadě je splněných; dnešek nesplněný řadu ještě neruší. */
  function serie(zaznamy, dnes) { let n = 0, d = zaznamy[dnes] && zaznamy[dnes].h ? dnes : posun(dnes, -1); while (zaznamy[d] && zaznamy[d].h) { n++; d = posun(d, -1); } return n; }

  /* ---------------- vlastní úkoly ---------------- */
  const SKUPINY = ['drevo', 's235', 's355', 'lano'];
  /** Zadání z mostu, který jeho autor postavil. p: { nazev, text, rozpocet, pruhyb, materialy }. Vyhodí chybu, když ho autorův most sám nesplní. */
  function zMostu(m, p) {
    const pov = [...M.RADY.deck, ...SKUPINY.filter(k => p.materialy.includes(k)).flatMap(k => M.RADY[k])], cena = M.cena(m).celkem, z = M.zkouska(m, { povolene: pov, pruhyb: p.pruhyb, rozpocet: p.rozpocet });
    if (!z.ok) throw new Error({ stavba: z.chyby && z.chyby[0].text, mechanismus: z.duvod, zriceni: 'Váš most vozidlo neunese. Zadat jde jen úkol, který je splnitelný.', pruhyb: 'Váš most se prohne víc, než zadání dovoluje.', rozpocet: 'Rozpočet je nižší než cena vašeho mostu.' }[z.druh] || 'Váš most zadání nesplní.');
    const st = { teren: m.teren, krok: m.krok, kotvy: m.kotvy, prekazky: m.prekazky, vozidlo: m.vozidlo }; for (const k of ['dyn', 'gG', 'gQ']) if (m[k] && m[k] !== 1) st[k] = m[k]; for (const k of ['vitr', 'tPlus', 'tMinus', 'krajina']) if (m[k]) st[k] = m[k]; if (m.vitr) st.sirka = m.sirka;
    return prevezmi({ typ: 'mosty-ukol', v: 1, n: p.nazev, t: p.text, m: p.materialy, r: p.rozpocet, d: p.pruhyb, c: cena, st: JSON.parse(JSON.stringify(st)) });
  }
  /** Zkontroluje data úkolu (z odkazu nebo úložiště) a udělá z nich úkol. */
  function prevezmi(d) {
    if (!d || d.typ !== 'mosty-ukol' || !d.st || !Array.isArray(d.m)) throw new Error('Odkaz neobsahuje úkol z Mostní dílny.');
    const m = M.over(Object.assign({}, d.st, { uzly: [], pruty: [] })), mat = SKUPINY.filter(k => d.m.includes(k)); if (!mat.length) throw new Error('Úkol nemá povolený žádný materiál.');
    const c = Math.round(Math.min(1e9, Math.max(1000, +d.c || 1000))), r = Math.round(Math.min(1e9, Math.max(c, +d.r || c))), t = m.teren;
    const st = { L: t.L, y1: t.y1, hloubka: t.hloubka, voda: t.voda, xmin: t.xmin, xmax: t.xmax, ymin: t.ymin, ymax: t.ymax, pilire: t.pilire, krok: m.krok, kotvy: m.kotvy, prekazky: m.prekazky, vozidlo: m.vozidlo, dyn: m.dyn, gG: m.gG, gQ: m.gQ, vitr: m.vitr, tPlus: m.tPlus, tMinus: m.tMinus, sirka: m.sirka, krajina: m.krajina };
    const nazev = String(d.n || '').trim().slice(0, 60) || 'Vlastní úkol', data = { typ: 'mosty-ukol', v: 1, n: nazev, t: String(d.t || '').trim().slice(0, 300), m: mat, r, d: Math.min(2000, Math.max(0, Math.round(+d.d || 0))), c, st: JSON.parse(JSON.stringify(Object.assign({ teren: t }, st, { L: undefined }))) };
    const text = JSON.stringify([data.n, data.t, data.m, data.r, data.d, data.c, st]); let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return { id: 'vl-' + (h >>> 0).toString(36), druh: 'vlastni', nazev, text: data.t, povolene: [...M.RADY.deck, ...mat.flatMap(k => M.RADY[k])], pruhyb: data.d || 0, st, vzor: c, tri: c, rozpocet: r, dve: Math.round((c + r) / 2), data };
  }
  return { den, DRUHY, vzorove, platny, iso, posun, serie, zMostu, prevezmi, nahoda };
});
