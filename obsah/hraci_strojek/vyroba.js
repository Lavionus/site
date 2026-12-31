/* hraci_strojek/vyroba.js – pásek jako archy pro PAPIR (papir2d/vystup.js): tisk, plotr, laser (HRACI_VYROBA). Bez DOM, i v node.
   o = {format: 'A4'|'A3'|'Letter'|'role', sirka, roztec, okraj, dira, doba (mm), presah, zavod, dobeh, basDole, nazvy, mrizka, krizky} */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports, H = uzel ? require('./jadro.js') : window.HRACI, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
const OKRAJ = 10, MEZ = 5;
const vychozi = s => { const t = H.strojek(s); return { format: 'A4', sirka: t.sirka, roztec: t.roztec, okraj: t.okraj, dira: t.dira, doba: t.doba, presah: 10, zavod: 50, dobeh: 30, basDole: true, nazvy: true, mrizka: true, krizky: true }; };
/** Pásek, který zahraje postupně všechny tóny – k ověření rozměrů a toho, kde má strojek basy. */
const zkusebni = s => ({ n: 'Zkušební pásek', a: '', s, t: 150, m: 4, p: 0, k: 0, d: H.strojek(s).tony.map((m, i) => [i * H.TPD, m]) });
function pasek(skl, o) {
  const T = H.strojek(skl.s).tony, n = T.length; let L = o.zavod + H.konec(skl) / H.TPD * o.doba + o.dobeh, y = i => o.basDole ? o.sirka - o.okraj - i * o.roztec : o.okraj + i * o.roztec;
  const diry = skl.d.map(([t, m]) => [o.zavod + t / H.TPD * o.doba, y(T.indexOf(m)), T.indexOf(m)]).filter(d => d[2] >= 0);
  const role = o.format === 'role', st = role ? null : P.arch(o.format, true), W = role ? L + 2 * OKRAJ : st.w, U = W - 2 * OKRAJ, krok = U - o.presah; let kusu = L <= U ? 1 : Math.ceil((L - o.presah) / krok);
  /* kvůli kousku volného konce se nelepí další kus, konec se zkrátí (aspoň 5 mm zůstane) */
  { const zb = L - (kusu - 1) * krok - o.presah; if (kusu > 1 && zb <= o.dobeh - 5) { L -= zb; o = { ...o, dobeh: o.dobeh - zb }; kusu--; } }
  const naArch = role ? 1 : Math.max(1, Math.floor((st.h - 2 * OKRAJ - 8 + MEZ) / (o.sirka + MEZ))), archy = [];
  for (let i = 0; i < kusu; i++) {
    const j = i % naArch; if (!j) archy.push(role ? { w: W, h: o.sirka + 2 * OKRAJ + 8, nazev: 'pásek', prvky: [] } : P.arch(o.format, true, `pásek ${Math.floor(i / naArch) + 1}`));
    const a = archy[archy.length - 1], od = i * krok, po = Math.min(L, od + U), X = OKRAJ - od, Y = OKRAJ + j * (o.sirka + MEZ), Q = a.prvky, je = x => x >= od - 1e-6 && x <= po + 1e-6, c = i ? 0 : Math.min(6, o.sirka / 5);
    if (o.mrizka) {
      const xa = Math.max(od, o.zavod), xb = Math.min(po, L - o.dobeh); if (xb > xa) {
        for (let r = 0; r < n; r++) Q.push(P.tisk(P.usecka(X + xa, Y + y(r), X + xb, Y + y(r)), { barva: T[r] % 12 === 0 ? '#8a8a8a' : '#c9c9c9', sila: T[r] % 12 === 0 ? .18 : .1 }));
        const dob = Math.round((L - o.dobeh - o.zavod) / o.doba); for (let b = 0; b <= dob; b++) { const x = o.zavod + b * o.doba; if (!je(x)) continue; const pr = (((b - (skl.p || 0)) % skl.m) + skl.m) % skl.m < 1e-6; Q.push(P.tisk(P.usecka(X + x, Y + y(0), X + x, Y + y(n - 1)), { barva: pr ? '#777777' : '#d2d2d2', sila: pr ? .2 : .1 })); if (pr && po - x > 6) Q.push(P.text(X + x + .4, Y + Math.min(y(0), y(n - 1)) - 1.2, String(Math.round((b - (skl.p || 0)) / skl.m) + 1), 2, { barva: '#777777', uziv: true })); }
      }
    }
    if (o.nazvy) { const x = i ? od + o.presah + 1 : o.zavod - 5; if (je(x + 4)) T.forEach((m, r) => Q.push(P.text(X + x, Y + y(r) + .55, H.nazev(m, false), 1.7, { barva: '#555555', uziv: true }))); }
    if (!i) { const s = Y + o.sirka / 2; Q.push(P.tisk([['M', X + 14, s - 3], ['L', X + 6, s], ['L', X + 14, s + 3], ['M', X + 6, s], ['L', X + 22, s]], { sila: .35 }), P.text(X + 6, s - 6, 'tímto koncem do strojku', 2.4)); if (skl.n) Q.push(P.text(X + 6, s + 8, skl.n.slice(0, 22), 3, { uziv: true, tucne: true })); }
    if (i) { Q.push(P.pomoc(P.usecka(X + od + o.presah, Y, X + od + o.presah, Y + o.sirka), { carka: '1.5 1.2' }), P.text(X + od + 1, Y + 2.6, String(i + 1), 2.4, { uziv: true })); }
    if (i < kusu - 1) Q.push(P.pomoc(P.usecka(X + po - o.presah, Y, X + po - o.presah, Y + o.sirka), { carka: '1.5 1.2' }), P.text(X + po - 1, Y + o.sirka - 1, `sem přilepit kus ${i + 2}`, 1.8, { kotva: 'end', barva: '#777777' }));
    Q.push(P.rez([['M', X + od + c, Y], ['L', X + po, Y], ['L', X + po, Y + o.sirka], ['L', X + od + c, Y + o.sirka], ...(c ? [['L', X + od, Y + o.sirka - c], ['L', X + od, Y + c]] : []), ['Z']]));
    for (const [x, yy] of diry) if (x - o.dira / 2 >= od - 1e-6 && x + o.dira / 2 <= po + 1e-6) { Q.push(P.rez(P.kruh(X + x, Y + yy, o.dira / 2), { dira: 1 })); if (o.krizky) Q.push(P.tisk([['M', X + x - .35, Y + yy], ['L', X + x + .35, Y + yy], ['M', X + x, Y + yy - .35], ['L', X + x, Y + yy + .35]], { sila: .12 })); }
    if (!j) Q.push(...P.meritko(OKRAJ, a.h - 6));
  }
  return { archy, delka: L, kusu, diry, naArch };
}
const API = { vychozi, zkusebni, pasek, OKRAJ }; if (uzel) module.exports = API; else window.HRACI_VYROBA = API;
})();
