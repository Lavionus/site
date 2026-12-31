/* Vývod předků bez DOM (prohlížeč: window.MATRIKY_VYVOD, node: require).
   Kekulovo číslování: 1 = výchozí osoba, otec osoby k má číslo 2k, matka 2k + 1. */
(function (koren) {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports;
const P = uzel ? require('./denik.js') : koren.MATRIKY_DENIK;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gen = k => Math.floor(Math.log2(k)) + 1;

/* je a předkem osoby b? (hlídá i data s kruhem) */
function jePredek(p, a, b) {
  const os = P.podleId(p), videno = new Set(), fronta = [b];
  while (fronta.length) { const o = os.get(fronta.pop()); if (!o || videno.has(o.id)) continue; videno.add(o.id); for (const r of [o.otec, o.matka]) { if (r === a) return true; if (r) fronta.push(r); } }
  return false;
}
/* → { gen, mista: Map(k → {k, gen, stav:'osoba'|'mezera'|'opak'|'kruh', o, stejny, dal}) }
   opak = týž předek už stojí jinde (sňatek příbuzných), jeho rodiče se podruhé nerozepisují; kruh = chyba v datech; dal = nad poslední generací ještě někdo je */
function sestav(p, id, gen_) {
  const os = P.podleId(p), mista = new Map(), kde = new Map(); gen_ = Math.max(2, Math.min(8, gen_ | 0 || 4));
  if (!os.has(id)) return { gen: gen_, mista };
  mista.set(1, { k: 1, gen: 1, stav: 'osoba', o: os.get(id) }); kde.set(id, 1);
  for (let k = 1; k < 2 ** (gen_ - 1); k++) {
    const m = mista.get(k); if (!m || m.stav !== 'osoba') continue;
    for (const [r, x] of [['otec', 2 * k], ['matka', 2 * k + 1]]) {
      const o = os.get(m.o[r]); if (!o) { mista.set(x, { k: x, gen: gen(x), stav: 'mezera', o: null }); continue; }
      let kruh = false; for (let y = k; y >= 1; y = Math.floor(y / 2)) if (mista.get(y).o.id === o.id) kruh = true;
      mista.set(x, kruh ? { k: x, gen: gen(x), stav: 'kruh', o } : kde.has(o.id) ? { k: x, gen: gen(x), stav: 'opak', o, stejny: kde.get(o.id) } : { k: x, gen: gen(x), stav: 'osoba', o });
      if (!kruh && !kde.has(o.id)) kde.set(o.id, x);
    }
  }
  for (const m of mista.values()) if (m.gen === gen_ && m.stav === 'osoba') m.dal = !!(m.o.otec || m.o.matka);
  return { gen: gen_, mista };
}
/* po generacích: kolik předků známe z kolika možných */
function uplnost(v) { return Array.from({ length: v.gen }, (_, i) => ({ gen: i + 1, celkem: 2 ** i, zname: [...v.mista.values()].filter(m => m.gen === i + 1 && (m.stav === 'osoba' || m.stav === 'opak')).length })); }
/* 1 → „výchozí osoba“, 2 → „otec“, 5 → „matka otce“, 12 → „otec otce matky“ */
function vztah(k) {
  if (k < 2) return 'výchozí osoba';
  const c = []; for (let x = k; x > 1; x = Math.floor(x / 2)) c.push(x % 2);   // od předka k výchozí osobě
  return c.map((b, i) => (i ? ['otce', 'matky'] : ['otec', 'matka'])[b]).join(' ');
}
const GENERACE = ['', 'výchozí osoba', 'rodiče', 'prarodiče', 'praprarodiče', '5. generace', '6. generace', '7. generace', '8. generace'];

/* rozložení: generace = sloupec, listy pod sebou, rodič uprostřed mezi svými rodiči */
const SIRKA = 178, VYSKA = 46, SLOUPEC = 206, RADEK = 54;
function rozvrh(v) {
  const boxy = []; let y = 0;
  const jdi = k => {
    const m = v.mista.get(k); if (!m) return null;
    const a = jdi(2 * k), b = jdi(2 * k + 1), cy = a !== null && b !== null ? (a + b) / 2 : (y += RADEK) - RADEK / 2;
    boxy.push({ ...m, x: (m.gen - 1) * SLOUPEC + 2, y: cy - VYSKA / 2, cy }); return cy;
  };
  jdi(1); const max = Math.max(1, ...boxy.map(b => b.gen));
  return { boxy, w: (max - 1) * SLOUPEC + SIRKA + 4, h: y + 4 };
}
const zkrat = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
function popisy(m) {
  if (m.stav === 'mezera') return [m.k % 2 ? 'matka?' : 'otec?', 'doplnit'];
  const o = m.o, rodne = o.rodne && o.rodne !== o.prijmeni;   // předkyně se ve vývodu píší rodným příjmením
  return [rodne ? [o.jmeno, 'roz. ' + o.rodne].filter(Boolean).join(' ') : P.jmeno(o), m.stav === 'opak' ? `viz č. ${m.stejny}` : m.stav === 'kruh' ? 'chyba: kruh v rodičích' : P.leta(o) || o.bydliste || o.narMisto || 'bez dat'];
}
/* pevne = barvy natvrdo pro soubor a tisk (bez proměnných stránky) */
function svg(v, pevne) {
  const r = rozvrh(v), B = pevne ? { p: '#ffffff', t: '#1b1b1b', s: '#5c5c5c', l: '#8a8a8a', a: '#2f6db5', c: '#b3261e' } : { p: 'var(--bg-panel)', t: 'var(--text)', s: 'var(--text-muted)', l: 'var(--border-strong)', a: 'var(--accent)', c: 'var(--danger)' };
  const m = new Map(r.boxy.map(b => [b.k, b])), cary = r.boxy.filter(b => b.k > 1).map(b => { const d = m.get(Math.floor(b.k / 2)), x1 = d.x + SIRKA, xs = (x1 + b.x) / 2; return `<path d="M${x1} ${d.cy}H${xs}V${b.cy}H${b.x}" fill="none" stroke="${B.l}" stroke-width="1.3"/>`; }).join('');
  const boxy = r.boxy.map(b => { const [a, c] = popisy(b), mez = b.stav === 'mezera', chy = b.stav === 'kruh', kl = !pevne; return `<g${kl ? ` class="predek m-${b.stav}" data-k="${b.k}" tabindex="0" role="button" aria-label="${esc(`${b.k}. ${a}, ${c}`)}"` : ''}><title>${esc(`${b.k} · ${vztah(b.k)} · ${a}, ${c}`)}</title><rect x="${b.x}" y="${b.y}" width="${SIRKA}" height="${VYSKA}" rx="7" fill="${mez ? 'none' : B.p}" stroke="${chy ? B.c : mez ? B.a : B.l}" stroke-width="1.3"${mez ? ' stroke-dasharray="5 4"' : ''}/><text x="${b.x + 9}" y="${b.y + 19}" font-size="12.5" font-weight="600" fill="${mez ? B.a : B.t}">${esc(zkrat(a, 23))}</text><text x="${b.x + 9}" y="${b.y + 36}" font-size="11.5" fill="${chy ? B.c : B.s}">${esc(zkrat(c, 24))}</text><text x="${b.x + SIRKA - 7}" y="${b.y + 36}" font-size="10" text-anchor="end" fill="${B.s}">${b.k}${b.dal ? ' ▸' : ''}</text></g>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r.w} ${r.h}" width="${r.w}" height="${r.h}" font-family="system-ui,'Segoe UI',Arial,sans-serif">${pevne ? `<rect width="100%" height="100%" fill="#fff"/>` : ''}${cary}${boxy}</svg>`;
}
/* kdo může být doplněn jako rodič osoby: ne ona sama, ne její potomek, ne opačné pohlaví */
function kandidati(p, diteId, role) { return p.osoby.filter(o => o.id !== diteId && o.pohlavi !== (role === 'otec' ? 'z' : 'm') && !jePredek(p, diteId, o.id)); }
const api = { sestav, uplnost, vztah, rozvrh, svg, popisy, jePredek, kandidati, GENERACE, gen, SIRKA, VYSKA };
if (uzel) module.exports = api; else koren.MATRIKY_VYVOD = api;
})(typeof window !== 'undefined' ? window : globalThis);
