/* ============================================================
   obraz.js – hlídač plynulosti a ostrosti relaxačních her (OBRAZ).
   Načíst hned za nacitani.js:  <script src="relax/obraz.js"></script>

   Stránka si grafickou kartu vybrat neumí, může o silnější jen požádat. Na displeji 4K se škálováním 200 % se ale
   kreslí čtyřikrát víc bodů než ve Full HD a integrovaná karta to nestíhá. Hlídač proto měří skutečné snímky a ubere
   rozlišení plátna – jen tolik, kolik je potřeba, a jen když to pomáhá. Písmo a tlačítka zůstávají ostré vždy.

   OBRAZ.dpr(max)       – hustota bodů, ve které má hra kreslit (nejvýš max)
   OBRAZ.zmena(f)       – f() po každé změně kvality: hra si má znovu vzít OBRAZ.dpr() a předělat jen velikost plátna
   OBRAZ.panel(prvek)   – volba kvality, která karta kreslí a co s tím (je v nabídce 🔊)
   OBRAZ.stav()         – pro testy
   ============================================================ */
(function () {
'use strict';
const KLIC = 'webapp_relax_obraz', STRANKA = (location.pathname.split('/').pop() || 'x').replace(/\.html$/, '');
const REZIMY = { auto: 'Automaticky – ať to plyne', plny: 'Vždy nejostřejší', uspora: 'Úsporně (šetří baterii)' };
const CIL = 18.5, KLID = 1300, OKNO = 45;                                // ms na snímek, prodleva po změně, snímků v jednom měření
let nast = {}; try { nast = JSON.parse(localStorage.getItem(KLIC) || '{}') || {}; } catch { /* nevadí */ } if (typeof nast !== 'object') nast = {};
const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(nast)); } catch { /* plné nebo zakázané úložiště */ } };
if (!REZIMY[nast.rezim]) nast.rezim = 'auto'; if (!nast.hry || typeof nast.hry !== 'object') nast.hry = {};
const hust = () => window.devicePixelRatio || 1, obrazovka = () => `${screen.width}x${screen.height}@${+hust().toFixed(2)}`;
const posluchaci = []; let maxHry = 2, q = 1, strop = 1, pokusu = 0, karta = null, okno = [], pred = 0, od = 0, mereni = 0, zkouska = null, zamceno = 0, perioda = 0, vsechny = [], pomalu = false;
/* nejmenší podíl: na jemném displeji nejhůř jeden bod kresby na bod stránky (jako běžný monitor), na běžném 0,7 */
const plna = () => Math.min(hust(), maxHry), nejmin = () => Math.min(1, plna() > 1.05 ? 1 / plna() : .7);
{ const z = nast.hry[STRANKA]; if (z && z.o === obrazovka() && z.q > 0 && z.q <= 1) { q = strop = z.q; karta = z.k || null; } }
const podil = () => nast.rezim === 'plny' ? 1 : nast.rezim === 'uspora' ? nejmin() * .8 : Math.max(nejmin(), q);
function dpr(max = 2) { maxHry = max; return +(Math.min(hust(), max) * podil()).toFixed(3); }
function zapis() { nast.hry[STRANKA] = { q: +q.toFixed(3), o: obrazovka(), k: karta }; uloz(); }
function oznam() { okno = []; od = performance.now() + KLID; for (const f of posluchaci) f(); }
function nastavQ(n) { n = Math.min(1, Math.max(nejmin(), n)); if (Math.abs(n - q) < .015) return false; q = n; zapis(); oznam(); return true; }

/* prostřední polovina snímků: jednotlivé zaškubnutí (ukládání, úklid paměti) výsledek nezkreslí */
const stred = a => { const s = a.slice().sort((x, y) => x - y), n = s.length >> 2, v = s.slice(n, s.length - n); return v.reduce((x, y) => x + y, 0) / v.length; };
function vyhodnot() {
  const ms = stred(okno), nejr = okno.slice().sort((a, b) => a - b)[okno.length >> 3], t = performance.now(); okno = []; mereni = ms; pomalu = false;
  perioda = perioda ? Math.min(perioda, Math.max(4, nejr)) : Math.max(4, nejr); if (nast.rezim !== 'auto' || !posluchaci.length) return;
  if (zkouska) {                                                         // co udělala poslední změna?
    const z = zkouska; zkouska = null;
    if (z.nahoru) { if (ms > CIL) { strop = z.z; pokusu++; zamceno = t + 60000 * 2 ** pokusu; nastavQ(z.z); return; } }
    else if (ms > CIL && ms > z.ms * .9) {                               // skoro nepomohlo: zkusit rovnou nejmenší; když nepomůže ani to, brzdí procesor a ostrost se vrátí
      if (!z.dno && nastavQ(nejmin())) { zkouska = { ms: z.ms, z: z.z, dno: true }; return; }
      if (z.dno || q <= nejmin() + .01) { zamceno = t + 120000; strop = 1; nastavQ(z.z); return; }
    }
  }
  if (t < zamceno && ms > CIL) { pomalu = true; return; }
  if (ms > CIL) { const z = q; if (nastavQ(q * Math.min(.9, Math.max(.62, Math.sqrt(14.5 / ms))))) { zkouska = { ms, z }; strop = q; } else pomalu = ms > 28; return; }
  /* je z čeho přidat: rychlejší displej to ukáže přímo, na 60 Hz se to po chvíli zkusí a při nezdaru vrátí */
  if (q < 1 && t > zamceno && (ms < 12 || ms < perioda * 1.1 && t - od > 15000)) { const z = q; if (nastavQ(q * (ms < 10 ? 1.25 : 1.12))) zkouska = { ms, z, nahoru: true }; }
}
let fps = 0;
function snimek(t) {
  requestAnimationFrame(snimek); const d = t - pred; pred = t; if (document.hidden || d > 250 || d <= 0) { okno = []; return; }
  fps += (1000 / d - fps) * .04; if (t < od || !od && !(od = t + KLID) || window.NACITANI && NACITANI.bezi) return; okno.push(d); if (okno.length >= OKNO) vyhodnot();
}
requestAnimationFrame(snimek); document.addEventListener('visibilitychange', () => { okno = []; od = performance.now() + KLID; });
addEventListener('resize', () => { okno = []; od = Math.max(od, performance.now() + KLID); });

/* ---------- která karta kreslí ---------- */
function zjistiKartu() {
  let g = null; try { g = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }) || document.createElement('canvas').getContext('webgl'); } catch { /* zakázané */ }
  if (!g) return ''; const e = g.getExtension('WEBGL_debug_renderer_info'); let r = '';
  try { r = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''); } catch { /* skryté */ }
  const z = g.getExtension('WEBGL_lose_context'); if (z) z.loseContext(); return r.replace(/^ANGLE \((.*)\)$/, '$1').replace(/, or similar$/, '').replace(/\/PCIe.*$/, '').trim().slice(0, 90);
}
const druh = r => !r ? 'bez' : /llvmpipe|softpipe|swiftshader|basic render|software/i.test(r) ? 'procesor' : /nvidia|geforce|quadro|radeon (rx|pro)|\barc\b/i.test(r) ? 'silna' : /intel|uhd|iris|adreno|mali|powervr|radeon/i.test(r) ? 'slaba' : 'neznama';
/* jiná karta než minule (třeba po přepnutí na silnější) = začíná se zase od plné ostrosti */
function overKartu() { const k = zjistiKartu(), jina = karta !== null && karta !== k; karta = k; if (jina && q < 1) { strop = 1; pokusu = 0; zamceno = 0; zkouska = null; nastavQ(1); } else if (nast.hry[STRANKA]) zapis(); }
setTimeout(() => { if (karta === null || nast.hry[STRANKA]) overKartu(); }, 4000);

/* ---------- panel ---------- */
const el = (t, o = {}, ...d) => { const e = document.createElement(t); for (const k in o) if (k === 'text') e.textContent = o[k]; else e[k] = o[k]; e.append(...d); return e; };
function panel(p) {
  if (karta === null) overKartu(); const D = druh(karta), jm = { bez: 'karta není dostupná', procesor: 'procesor (bez grafické karty)' }[D] || karta;
  const s = el('select'); s.setAttribute('aria-label', 'Kvalita obrazu'); for (const k in REZIMY) s.append(el('option', { value: k, text: REZIMY[k] })); s.value = nast.rezim;
  s.onchange = () => { nast.rezim = s.value; if (nast.rezim === 'auto') { q = strop = 1; pokusu = 0; zamceno = 0; zkouska = null; } uloz(); oznam(); };
  const f = el('b'), b = el('b'), radek = el('p', { className: 'rx-obraz' }, el('span', { text: 'Kreslí' }), ' ', el('b', { text: jm }), el('br'), f, ' ', el('span', { text: 'snímků za sekundu' })); if (posluchaci.length) radek.append(' · ', el('span', { text: 'ostrost' }), ' ', b);
  const ukaz = () => { f.textContent = Math.round(fps); b.textContent = Math.round(podil() * 100) + ' %'; }; ukaz(); const c = setInterval(() => { if (!radek.isConnected) { clearInterval(c); return; } ukaz(); }, 500);
  p.append(el('h3', { text: 'Obraz' })); if (posluchaci.length) p.append(s); p.append(radek);
  if (D !== 'silna') p.append(el('details', { className: 'rx-rada' }, el('summary', { text: 'Jak zapnout silnější grafiku' }),
    el('p', { text: 'Stránka si kartu vybrat neumí, určuje ji prohlížeč a systém.' }),
    el('ul', {}, ...['V nastavení prohlížeče zapni hardwarovou akceleraci a prohlížeč spusť znovu.',
      'Windows: Nastavení → Displej → Grafika → přidej prohlížeč → Vysoký výkon.',
      'Linux s kartou NVIDIA: spusť prohlížeč příkazem prime-run (například prime-run firefox). Předtím zavři všechna jeho okna.',
      'Notebook připoj k napájení, na baterii se karta zpomaluje.'].map(t => el('li', { text: t })))));
}
window.OBRAZ = { dpr, zmena: f => { posluchaci.push(f); }, panel, stav: () => ({ q, strop, rezim: nast.rezim, ms: mereni, fps, karta, druh: karta === null ? null : druh(karta), pomalu, podil: podil(), perioda, zkouska: !!zkouska }), vyhodnot(a) { okno = a.slice(); vyhodnot(); }, nastav(r) { nast.rezim = r; uloz(); oznam(); } };
})();
