/* ============================================================
   Otisky prstů – postup ACE-V: co se kdy zapsalo, zamčený rozbor, vyhodnocení a slepé ověření. Bez DOM.
   Odpověď: {faze: 'A'|'C', zn: [{x, y, j: 1 jistý / 0 nejistý, d: 1 doplněný až po otevření otisků}], trida, kand, roz, dv: [[{z, b}]], ne: [[{z, v}]], zaver: []}
     dv = dvojice (z = číslo značky ve stopě), ne = místa, která nesedí (v: 1 vysvětlitelný rozdíl).
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'), require('./cviceni.js'));
  else koren.OTISKY_POSTUP = tovarna(koren.OTISKY, koren.OTISKY_CVICENI);
})(typeof self !== 'undefined' ? self : this, function (J, C) {
  'use strict';
  const TRIDY = ['dost', 'castecne', 'malo'];
  const prazdna = u => ({ faze: 'A', zn: [], trida: null, kand: 0, roz: null, dv: u.kandidati.map(() => []), ne: u.kandidati.map(() => []), zaver: u.kandidati.map(() => null) });
  const najdi = (o, x, y, r) => { let n = -1, d = r; o.zn.forEach((z, i) => { const e = Math.hypot(z.x - x, z.y - y); if (e < d) { d = e; n = i; } }); return n; };
  /* klepnutí do stopy: v rozboru značka vznikne, změní jistotu, zmizí; po uzavření se jen vybírá nebo doplňuje */
  function klepniStopa(o, x, y, r, jisty) {
    const i = najdi(o, x, y, r); if (o.faze === 'A') { if (i < 0) o.zn.push({ x, y, j: jisty ? 1 : 0, d: 0 }); else if (!!o.zn[i].j === !!jisty) o.zn.splice(i, 1); else o.zn[i].j = jisty ? 1 : 0; return; }
    if (i >= 0) o.roz = i; else { o.zn.push({ x, y, j: 1, d: 1 }); o.roz = o.zn.length - 1; }
  }
  function klepniOtisk(o, x, y) { if (o.roz === null) return false; const k = o.dv[o.kand], i = k.findIndex(d => d.z === o.roz); if (i >= 0) k.splice(i, 1); k.push({ z: o.roz, b: { x, y } }); o.ne[o.kand] = o.ne[o.kand].filter(q => q.z !== o.roz); o.roz = null; return true; }
  function nesedi(o) { if (o.roz === null) return false; const k = o.ne[o.kand]; if (!k.some(q => q.z === o.roz)) k.push({ z: o.roz, v: 0 }); o.dv[o.kand] = o.dv[o.kand].filter(d => d.z !== o.roz); o.roz = null; return true; }
  /* doplněná značka, na kterou nic neodkazuje, se smí zrušit; značky z rozboru ne */
  function zrusDoplnenou(o, i) { if (!o.zn[i] || !o.zn[i].d) return false; o.zn.splice(i, 1); const p = q => q.filter(d => d.z !== i).map(d => ({ ...d, z: d.z > i ? d.z - 1 : d.z })); o.dv = o.dv.map(p); o.ne = o.ne.map(p); o.roz = null; return true; }
  const lzeUzavrit = o => !!o.trida && (o.zn.length > 0 || o.trida === 'malo');
  function uzavri(o) { if (!lzeUzavrit(o)) return false; o.faze = 'C'; o.roz = null; return true; }
  const doplneno = (o, i) => o.dv[i].filter(d => o.zn[d.z].d).length;

  function vyhodnot(u, o) {
    const zavery = u.kandidati.map((k, i) => C.vyhodnotZaver(u, i, o.zaver[i], o.dv[i].map(d => ({ a: o.zn[d.z], b: d.b }))));
    const zn = o.zn.map(z => { const m = C.nejblizsi(u.stopa, z.x, z.y, q => q.citelny) || C.nejblizsi(u.stopa, z.x, z.y), v = m ? null : C.vada(u.stopa, z.x, z.y); return { ...z, stav: m ? (m.citelny ? 'ok' : 'sporny') : v ? (v.puvod === 'oter' || !v.puvod ? 'sporny' : 'vada') : C.vObraze(u.stopa, z.x, z.y) ? 'sporny' : 'nic', id: m ? m.id : null }; });
    const R = zn.filter(z => !z.d), jiste = R.filter(z => z.j), v = { zavery, zn, trida: u.trida, tridaOk: o.trida === u.trida, jistych: jiste.length, jistychOk: jiste.filter(z => z.stav === 'ok' || z.stav === 'sporny').length, nejistych: R.length - jiste.length, nejistychOk: R.filter(z => !z.j && (z.stav === 'ok' || z.stav === 'sporny')).length, doplnenych: zn.length - R.length, nalezeno: new Set(R.filter(z => z.stav === 'ok').map(z => z.id)).size, celkem: C.citelne(u.stopa).length };
    const zz = zavery.reduce((a, q) => a + q.body, 0) / zavery.length, vedle = Math.min(1, v.nalezeno / Math.min(10, Math.max(1, v.celkem))) * (jiste.length ? v.jistychOk / jiste.length : u.trida === 'malo' ? 1 : 0);
    // závěry rozhodují; zbytek je za poctivý rozbor. Mylné ztotožnění maže všechno.
    v.body = zavery.some(q => q.stav === 'falesna') ? 0 : Math.round(0.7 * zz + 10 * (v.tridaOk ? 1 : 0) + 20 * vedle); return v;
  }
  const podrobnosti = v => ({ z: v.zavery.map(q => [q.stejny ? 1 : 0, q.zaver, q.stav]), t: v.tridaOk ? 1 : 0, j: [v.jistychOk, v.jistych], d: v.doplnenych });

  /* ---------- slepé ověření ----------
     Kód nese jen číslo a úroveň zadání, promíchané, aby se z odkazu nedalo přečíst, o které zadání jde. Závěr prvního člověka v něm není a zůstává jen v jeho prohlížeči.
     Ověřovatel dostane stopu pootočenou a otisky v jiném pořadí. */
  const P = 4000037, A = 2654437, B = 1234577, inv = (() => { let [r0, r1, s0, s1] = [P, A, 0, 1]; while (r1) { const q = Math.floor(r0 / r1);[r0, r1] = [r1, r0 - q * r1];[s0, s1] = [s1, s0 - q * s1]; } return ((s0 % P) + P) % P; })();
  const nas = (a, b) => Number(BigInt(a) * BigInt(b) % BigInt(P));
  function kod(uroven, seed) { return ((nas(seed * 4 + uroven - 1, A) + B) % P).toString(36).padStart(5, '0'); }
  function zKodu(k) { if (!/^[0-9a-z]{4,6}$/.test(k)) return null; const c = parseInt(k, 36); if (!(c < P)) return null; const n = nas((c - B + P) % P, inv), s = Math.floor(n / 4); return s >= 1 && s <= 999999 ? { uroven: n % 4 + 1, seed: s } : null; }
  function zamichani(k, n) { const r = J.nahoda(J.smisej(parseInt(k, 36), 'overeni')), p = Array.from({ length: n }, (_, i) => i); let q = p; for (let i = 0; i < 9 && q.every((v, j) => v === j); i++) q = r.zamichej(p.slice()); return { poradi: q, otoceni: r.znam() * r.mezi(0.7, 2.6) }; }
  function proOverovatele(u, k) { const z = zamichani(k, u.kandidati.length); return { ...u, druh: 'acev', kod: k, poradi: z.poradi, otoceni: z.otoceni, kandidati: z.poradi.map(i => u.kandidati[i]) }; }
  /* Pečeť: první závěr leží v úložišti promíchaný, aby ho ověřovatel nepřečetl ani náhodou. Není to šifra proti někomu, kdo ji schválně rozebere. */
  const michej = (k, t) => { const r = J.nahoda(J.smisej(k, 'pecet')); return Array.from(t, c => String.fromCharCode(c.charCodeAt(0) ^ r.cele(0, 255))).join(''); };
  const zapecet = (k, d) => btoa(michej(k, JSON.stringify(d)));
  function odpecet(k, p) { try { const d = JSON.parse(michej(k, atob(p))); return Array.isArray(d.zaver) && (d.zaver.length === 2 || d.zaver.length === 3) && d.zaver.every(z => ['shoda', 'vylouceni', 'nepr'].includes(z)) && Number.isFinite(d.b) && d.b >= 0 && d.b <= 100 ? { zaver: d.zaver, b: Math.round(d.b), x: d.x } : null; } catch (e) { return null; } }
  const den = t => typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t) ? t : '';
  /* záznam z úložiště: číslo a úroveň se berou z kódu; záznam z první profi verze měl závěr čitelný, ten se hned zapečetí */
  function pecetOk(z) { const c = typeof z.k === 'string' ? zKodu(z.k) : null; if (!c) return null; const p = typeof z.p === 'string' ? z.p : zapecet(z.k, { zaver: z.zaver, b: z.b, x: z.x }); const q = odpecet(z.k, p); return q && q.zaver.length === (c.uroven === 1 ? 2 : 3) ? { k: z.k, u: c.uroven, s: c.seed, t: den(z.t), po: Number.isInteger(z.po) && z.po >= 0 ? z.po : 0, znovu: z.znovu ? 1 : 0, p } : null; }
  /* zamčený rozbor {k: které zadání, zn: [[x, y, jistý]], trida}: přežije znovunačtení i druhé okno, dokud se zadání nevyhodnotí */
  const klicRozboru = u => u.kod ? 'overeni-' + u.kod : 'acev-' + u.uroven + '-' + u.seed;
  const zamek = (u, o) => ({ k: klicRozboru(u), zn: o.zn.filter(z => !z.d).map(z => [+z.x.toFixed(2), +z.y.toFixed(2), z.j ? 1 : 0]), trida: o.trida });
  function rozborOk(z) { return typeof z.k === 'string' && /^(acev-[1-4]-\d{1,6}|overeni-[0-9a-z]{4,6})$/.test(z.k) && TRIDY.includes(z.trida) && Array.isArray(z.zn) && z.zn.length <= 400 && z.zn.every(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]) && Math.abs(q[0]) < 2000 && Math.abs(q[1]) < 2000) && (z.zn.length || z.trida === 'malo') ? { k: z.k, zn: z.zn.map(q => [q[0], q[1], q[2] ? 1 : 0]), trida: z.trida } : null; }
  function zeZamku(u, z) { const o = prazdna(u); o.zn = z.zn.map(q => ({ x: q[0], y: q[1], j: q[2], d: 0 })); o.trida = z.trida; o.faze = 'C'; return o; }
  /* sám sebe smí člověk ověřit, až když mezitím udělal dvě jiná zadání nebo uplynul den */
  const smimSam = (zaz, vysledku, dnes) => vysledku - zaz.po >= 2 || dnes > zaz.t;
  /* porovná oba závěry v původním pořadí kandidátů */
  function srovnej(zaz, poradi, zaver2, stejny2) { return zaz.zaver.map((z, i) => { const j = poradi.indexOf(i); return { prvni: z, druhy: zaver2[j], stejny: stejny2[j], shoda: z === zaver2[j] }; }); }
  return { TRIDY, prazdna, najdi, klepniStopa, klepniOtisk, nesedi, zrusDoplnenou, lzeUzavrit, uzavri, doplneno, vyhodnot, podrobnosti, kod, zKodu, zamichani, proOverovatele, smimSam, srovnej, zapecet, odpecet, pecetOk, klicRozboru, zamek, rozborOk, zeZamku };
});
