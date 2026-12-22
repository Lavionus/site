/* kaligrafie/jadro.js – cvičné listy na krasopis: linky podle šířky pera a sklonu, tahy k nácviku, vlastní text k obtažení. Bez DOM, i v node. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR, T = uzel ? require('../papir2d/pismo.js') : window.PAPIR_PISMO;
  const RAD = Math.PI / 180;
  // poměry v šířkách pera (ploché pero) nebo v násobcích střední výšky (hrot); sklon = odklon od svislice
  const STYLY = {
    italika: { nazev: 'Italika', pero: 'ploche', x: 5, nah: 4, dol: 4, sklon: 7, uhel: 45, font: 'fondamento' }, humanisticke: { nazev: 'Humanistické písmo', pero: 'ploche', x: 4.5, nah: 3, dol: 3, sklon: 0, uhel: 30, font: 'fondamento' },
    unciala: { nazev: 'Unciála', pero: 'ploche', x: 4, nah: 1.5, dol: 1.5, sklon: 0, uhel: 20, font: 'medieval' }, gotika: { nazev: 'Gotické písmo', pero: 'ploche', x: 5, nah: 2, dol: 2, sklon: 0, uhel: 40, font: 'pirata' }, svabach: { nazev: 'Český švabach', pero: 'ploche', x: 4.5, nah: 2.5, dol: 2.5, sklon: 0, uhel: 40, font: 'ceskysvabach' },
    anglicka: { nazev: 'Anglická kurzíva', pero: 'hrot', x: 6, nah: 1.5, dol: 1.5, sklon: 35, uhel: 0, font: 'pinyon' }, moderni: { nazev: 'Moderní psané', pero: 'hrot', x: 7, nah: 1.1, dol: 1.1, sklon: 25, uhel: 0, font: 'greatvibes' }, skolni: { nazev: 'Rovné tiskací', pero: 'hrot', x: 7, nah: 0.6, dol: 0.6, sklon: 0, uhel: 0, font: 'patrick' },
  };
  /** Tah plochým perem: hrana délky w pod úhlem u se táhne po čáře → plocha. */
  function tahPera(cara, w, u) { const a = [w / 2 * Math.cos(u), -w / 2 * Math.sin(u)], t = 0.12, n = [Math.sin(u) * t, Math.cos(u) * t], V = []; for (let i = 1; i < cara.length; i++) { const p = cara[i - 1], q = cara[i], B = []; for (const z of [p, q]) for (const s of [1, -1]) for (const k of [1, -1]) B.push([z[0] + s * a[0] + k * n[0], z[1] + s * a[1] + k * n[1]]); V.push(obalka(B)); } return Q.sjednot(V); }
  function obalka(B) { B = B.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), pul = X => { const V = []; for (const b of X) { while (V.length > 1 && kr(V[V.length - 2], V[V.length - 1], b) <= 0) V.pop(); V.push(b); } V.pop(); return V; }; return pul(B).concat(pul(B.slice().reverse())); }
  const obl = (cx, cy, rx, ry, a, b, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const u = (a + (b - a) * i / n) * RAD; return [cx + rx * Math.cos(u), cy + ry * Math.sin(u)]; });
  /** Základní tahy v rámci střední výšky: y 0 = účaří, −1 = horní linka; šířka v násobcích střední výšky. */
  const TAHY = [
    { s: 0.45, c: [[0.2, -1], [0.2, 0]] }, { s: 0.75, c: obl(0.38, -0.5, 0.3, 0.42, 300, 60, 26).reverse().map(b => b) }, { s: 0.75, c: obl(0.38, -0.5, 0.3, 0.42, -120, 120, 26) }, { s: 0.7, c: [[0.12, 0]].concat([[0.12, -0.6]], obl(0.36, -0.62, 0.24, 0.32, 180, 360, 18), [[0.6, 0]]) },
    { s: 0.7, c: [[0.12, -1], [0.12, -0.38]].concat(obl(0.36, -0.36, 0.24, 0.32, 180, 0, 18), [[0.6, -1]]) }, { s: 0.6, c: [[0.1, -0.85], [0.5, -0.15]] }, { s: 0.6, c: [[0.5, -0.95], [0.1, 0]] }, { s: 1.1, c: Array.from({ length: 30 }, (_, i) => [0.1 + 0.9 * i / 29, -0.5 - 0.3 * Math.sin(i / 29 * 2 * Math.PI)]) }, { s: 0.85, c: obl(0.4, -0.5, 0.33, 0.42, -90, 270, 40) }];
  function linky(p) { const s = STYLY[p.styl], pl = p.pero === 'ploche', x = pl ? p.sirkaPera * p.xvyska : p.xvyska, nah = pl ? p.sirkaPera * p.nahoru : p.xvyska * p.nahoru, dol = pl ? p.sirkaPera * p.dolu : p.xvyska * p.dolu; return { x, nah, dol, vys: x + nah + dol, s }; }
  function radek(a, p, L, y) { // y = horní dotažnice; vrací y účaří
    const l = p.okraj, r = a.w - p.okraj, y1 = y + L.nah, y0 = y1 + L.x, y2 = y0 + L.dol, st = { barva: '#7d8794', sila: 0.15 };
    a.prvky.push(P.tisk([...P.usecka(l, y0, r, y0)], { barva: '#3c4654', sila: 0.3 }), P.tisk(P.usecka(l, y1, r, y1), { barva: '#3c4654', sila: 0.2 }), P.tisk([...P.usecka(l, y, r, y), ...P.usecka(l, y2, r, y2)], Object.assign({ carka: '1.6 1.2' }, st)));
    if (p.sikme) { const t = Math.tan(p.sklon * RAD), c = [], kr = Math.max(4, p.krokSikmych); for (let x = l - (t > 0 ? 0 : (y2 - y) * t); x < r + (y2 - y) * Math.abs(t); x += kr) { let xa = x, ya = y2, xb = x + (y2 - y) * t, yb = y; if (xb > r) { if (xa >= r) continue; yb = y2 - (r - xa) / t; xb = r; } if (xa < l) continue; if (xb < l) continue; c.push(...P.usecka(xa, ya, xb, yb)); } a.prvky.push(P.tisk(c, { barva: '#c3cbd6', sila: 0.12 })); }
    if (p.pero === 'ploche' && p.stupnice) for (let i = 0, yy = y0; yy > y + p.sirkaPera * 0.4; i++) { yy = y0 - i * p.sirkaPera; if (yy - p.sirkaPera < y - 0.01) break; a.prvky.push(P.tisk(P.obdelnik(l - 2 - (i % 2 ? p.sirkaPera : 0) - p.sirkaPera, yy - p.sirkaPera, p.sirkaPera, p.sirkaPera), { vypln: '#9aa5b4', sila: 0 })); }
    return y0;
  }
  const VZHLED = { vzor: { vypln: '#2a313b', sila: 0 }, stin: { vypln: '#cfd6df', sila: 0 }, obrys: { barva: '#8a94a3', sila: 0.18 }, tecky: { barva: '#6d7785', sila: 0.42, carka: '0.12 0.9', tecky: true } };
  function slova(p, L, font, sir) { // zalomení textu na řádky podle skutečné šířky
    const m = meritko(font, L), V = []; for (const o of p.text.split('\n')) { let r = ''; for (const s of o.split(' ')) { const z = r ? r + ' ' + s : s; if (r && T.obrys(font, z, m).sirka > sir) { V.push(r); r = s; } else r = z; } V.push(r); } return V.slice(0, 80);
  }
  const xvys = f => { const g = f.charToGlyph('x').getBoundingBox(), h = f.charToGlyph('H').getBoundingBox(); return (g.y2 || h.y2 * 0.7) / h.y2; };
  const meritko = (f, L) => L.x / xvys(f);   // výška verzálek tak, aby malé x sedělo mezi linkami
  function radekTextu(a, p, L, font, t, y0, vz) { const o = T.obrys(font, t, meritko(font, L)), c = o.znaky.flatMap(z => P.oblast(z.O.map(r => Q.zjednodus(r, 0.02)))); if (c.length) a.prvky.push(P.tisk(P.posun(c, p.okraj + 2, y0), VZHLED[vz])); return o.sirka; }
  const tr = s => (typeof window !== 'undefined' && window.I18N && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const ABECEDA = 'a b c č d ď e ě f g h i j k l m\nn ň o p q r ř s š t ť u ů v w x\ny ý z ž\nA B C D E F G H I J K L M\nN O P Q R S T U V W X Y Z\n0 1 2 3 4 5 6 7 8 9';
  const PANGRAM = 'Příliš žluťoučký kůň úpěl ďábelské ódy';
  function sestav(p, S) {
    const font = S && S.font, L = linky(p), archy = [], HL = []; let a = null, y = 0;
    const novy = () => { a = P.arch(p.format, p.naSirku, 'cvičný list ' + (archy.length + 1)); archy.push(a); y = p.okraj + 4; a.prvky.push(P.text(p.okraj, p.okraj, `${STYLY[p.styl].nazev}`, 3.4), P.text(a.w - p.okraj, p.okraj, p.pero === 'ploche' ? `pero ${des(p.sirkaPera)} mm · držet ${Math.round(p.uhelPera)}°` : `sklon ${Math.round(90 - p.sklon)}°`, 3, { kotva: 'end' })); };
    const dalsi = () => { if (!a || y + L.vys > a.h - p.okraj) { if (archy.length >= 30) return null; novy(); if (y + L.vys > a.h - p.okraj) { HL.push({ uroven: 'chyba', text: 'Řádek je vyšší než list – zmenšete pero nebo střední výšku.', pole: ['xvyska', 'sirkaPera'] }); return null; } } const y0 = radek(a, p, L, y); y += L.vys + p.mezera; return y0; };
    if (p.obsah === 'linky') { novy(); while (y + L.vys <= a.h - p.okraj) { const y0 = radek(a, p, L, y); void y0; y += L.vys + p.mezera; } } else if (p.obsah === 'tahy') {
      for (const t of TAHY) { const y0 = dalsi(); if (y0 == null) break; const w = a.w - 2 * p.okraj, sk = Math.tan(p.sklon * RAD); let x = p.okraj + 3, i = 0; while (x + t.s * L.x + L.x * sk < p.okraj + w) { const c = t.c.map(([u, v]) => [x + u * L.x - v * L.x * sk, y0 + v * L.x]); if (i < 1 + p.opakovani * 2) { if (p.pero === 'ploche') a.prvky.push(P.tisk(P.oblast(tahPera(c, p.sirkaPera * 0.98, p.uhelPera * RAD)), VZHLED[i ? 'stin' : 'vzor'])); else a.prvky.push(P.tisk(P.lomena(c), { barva: i ? '#c3cbd6' : '#2a313b', sila: i ? 0.8 : 0.9 })); } i++; x += t.s * L.x * 1.35 + 1; } }
    } else if (!font) { novy(); HL.push({ uroven: 'info', text: 'Načítá se písmo…' }); } else {
      const q = Object.assign({}, p, { text: p.obsah === 'abeceda' ? tr(ABECEDA) : p.text.trim() || tr(PANGRAM) }), a0 = P.arch(p.format, p.naSirku), R = slova(q, L, font, a0.w - 2 * p.okraj - 4); let siroky = false;
      for (const t of R) { if (!t.trim()) continue; const V = ['vzor', ...Array(p.opakovani).fill(p.vzhled), ...Array(p.prazdne).fill('')]; for (const v of V.slice(p.jenObtah ? 1 : 0)) { const y0 = dalsi(); if (y0 == null) break; if (v && radekTextu(a, p, L, font, t, y0, v) > a0.w - 2 * p.okraj) siroky = true; } }
      if (siroky) HL.push({ uroven: 'varovani', text: 'Některé slovo je širší než list – zmenšete písmo nebo otočte papír na šířku.', pole: ['xvyska', 'naSirku'] });
      if (archy.length >= 30) HL.push({ uroven: 'info', text: 'Zobrazuje se nejvýš 30 listů.' });
    }
    if (!archy.length) novy();
    return { archy, hlaseni: HL, vysledky: [['Střední výška', des(L.x) + ' mm'], ['Celý řádek', des(L.vys) + ' mm'], ['Sklon písma', Math.round(90 - p.sklon) + '°', p.pero === 'ploche' ? `pero držet pod ${Math.round(p.uhelPera)}°` : 'od vodorovné linky'], ['Listů', String(archy.length)]] };
  }
  const des = x => String(Math.round(x * 10) / 10).replace('.', ',');
  const zeStylu = k => { const s = STYLY[k]; return { styl: k, pero: s.pero, xvyska: s.x, nahoru: s.nah, dolu: s.dol, sklon: s.sklon, uhelPera: s.uhel, font: s.font }; };
  const VYCHOZI = Object.assign({ obsah: 'text', text: tr('Příliš žluťoučký kůň'), sirkaPera: 2, opakovani: 2, prazdne: 1, vzhled: 'stin', jenObtah: false, sikme: true, krokSikmych: 8, stupnice: true, mezera: 5, okraj: 14, format: 'A4', naSirku: false }, zeStylu('italika'));
  const API = { STYLY, VYCHOZI, linky, tahPera, sestav, zeStylu, ABECEDA, PANGRAM };
  if (uzel) module.exports = API; else window.KALIGRAFIE = API;
})();
