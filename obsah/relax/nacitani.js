/* ============================================================
   nacitani.js – ukazatel, že se relaxační hra chystá (NACITANI).
   Načíst jako úplně první skript v <head>, hned za <title>:
     <script src="relax/nacitani.js" data-barva="#e0793f"></script>
   Překryv se ukáže, jen když chystání trvá déle než okamžik; rychlé stránky ho neukážou vůbec.

   NACITANI.plan({klic: ms, …})        – kroky po sobě a jak dlouho asi trvají (příště se použijí časy změřené tady)
   await NACITANI.krok('klic', 'Text') – začíná krok; vrátí se, až je ukazatel nakreslený. Pruh se pak posouvá
                                         sám (CSS přechod), i když krok stránku na chvíli zablokuje.
   NACITANI.hotovo()                   – konec; RELAX.smycka ho volá sama po prvních snímcích
   Vlastní styl má v sobě, protože musí být vidět dřív, než se stáhne relax.css.
   ============================================================ */
(function () {
'use strict';
const KLIC = 'webapp_relax_nacitani', STRANKA = (location.pathname.split('/').pop() || 'x').replace(/\.html$/, ''), ja = document.currentScript;
const UVOD = .12, ZACATEK = performance.now(), PRODLEVA = 140;           // podíl pruhu na stažení souborů; za jak dlouho se překryv ukáže (ms)
let mira = {}; try { mira = JSON.parse(localStorage.getItem(KLIC) || '{}') || {}; } catch { /* nevadí */ }
let kroky = [], kde = 0, krokOd = 0, krokKlic = '', konec = false; const zmereno = {};
const titul = document.title.trim(), m = /^(\S+)\s+(.+)$/.exec(titul), znak = m && !/[\p{L}\d]/u.test(m[1]) ? m[1] : '', jmeno = znak ? m[2] : titul;

const styl = document.createElement('style');
styl.textContent = `#nacitani{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;box-sizing:border-box;text-align:center;font-family:var(--font,system-ui,sans-serif);color:var(--text,#e8e4da);background:var(--bg,#171b1c);opacity:0;animation:nac-videt .25s ${PRODLEVA}ms forwards;transition:opacity .4s}
#nacitani.pryc{opacity:0!important;animation:none;pointer-events:none}
#nacitani .nac-znak{position:relative;width:96px;height:96px;display:grid;place-items:center;font-size:44px;line-height:1}
#nacitani .nac-znak i{position:absolute;inset:0;border-radius:50%;border:2px solid var(--nac);opacity:0;animation:nac-kruh 3s ease-out infinite}
#nacitani .nac-znak i:nth-child(2){animation-delay:1s}#nacitani .nac-znak i:nth-child(3){animation-delay:2s}
#nacitani b{font-size:1.25rem;font-weight:600}
#nacitani .nac-pruh{width:min(280px,70vw);height:6px;border-radius:3px;overflow:hidden;background:var(--bg-control,rgba(255,255,255,.14))}
#nacitani .nac-pruh i{display:block;height:100%;border-radius:3px;background:var(--nac);transform-origin:0 50%;transform:scaleX(0);will-change:transform}
#nacitani small{font-size:.92rem;min-height:1.4em;color:var(--text-muted,#b9b6ac)}
#nacitani button{font:inherit;font-size:.92rem;padding:8px 16px;border-radius:8px;border:1px solid var(--border,#555);background:var(--bg-control,#333);color:inherit;cursor:pointer}
@keyframes nac-videt{to{opacity:1}}@keyframes nac-kruh{0%{transform:scale(.45);opacity:0}18%{opacity:.6}100%{transform:scale(1.25);opacity:0}}
@media (prefers-reduced-motion:reduce){#nacitani .nac-znak i{animation:none;opacity:.35}}`;
const p = document.createElement('div'); p.id = 'nacitani'; p.setAttribute('role', 'progressbar'); p.setAttribute('aria-label', 'Načítání'); p.style.setProperty('--nac', ja && ja.dataset.barva || 'var(--accent,#6aa6fd)');
const novy = (t, tr, tx) => { const e = document.createElement(t); if (tr) e.className = tr; if (tx) e.textContent = tx; return e; };
const zn = novy('div', 'nac-znak'), pruh = novy('div', 'nac-pruh'), cara = novy('i'), text = novy('small', '', 'Načítám…'); zn.setAttribute('aria-hidden', 'true'); zn.append(novy('i'), novy('i'), novy('i'), novy('span', '', znak || '🌿')); pruh.append(cara); p.append(zn, novy('b', '', jmeno), pruh, text);
document.documentElement.append(styl, p);
const posun = (do_, ms) => { kde = Math.min(1, do_); cara.style.transition = `transform ${Math.round(ms)}ms cubic-bezier(.25,.6,.4,1)`; cara.style.transform = `scaleX(${kde.toFixed(4)})`; };
void cara.offsetWidth; posun(UVOD, 2500);

/* po vykreslení; skrytá záložka snímky nedostává, tam stačí chvilka */
const poSnimku = () => new Promise(ok => { let byl = false; const f = () => { if (!byl) { byl = true; ok(); } }; if (document.hidden) { setTimeout(f, 0); return; } requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 250); });
const zavriKrok = () => { if (krokKlic) zmereno[krokKlic] = Math.round(performance.now() - krokOd); krokKlic = ''; };
function plan(o) { const z = mira[STRANKA] || {}; kroky = Object.entries(o).map(([k, ms]) => ({ k, ms: Math.max(30, Math.min(20000, z[k] > 0 ? z[k] : ms)) })); }
async function krok(k, t) {
  if (konec) return; zavriKrok(); const i = kroky.findIndex(q => q.k === k), celkem = kroky.reduce((s, q) => s + q.ms, 0) || 1; let pred = 0; for (let j = 0; j < i; j++) pred += kroky[j].ms;
  if (t) { text.textContent = t; p.setAttribute('aria-valuetext', t); } if (i >= 0) { const u = x => UVOD + (1 - UVOD) * x / celkem; posun(Math.max(kde, u(pred + kroky[i].ms * .96)), Math.max(180, kroky[i].ms * 1.15)); }
  await poSnimku(); krokOd = performance.now(); krokKlic = k;
}
function hotovo() {
  if (konec) return; konec = true; zavriKrok(); clearTimeout(pojistka);
  if (Object.keys(zmereno).length) try { mira[STRANKA] = Object.assign({}, mira[STRANKA], zmereno); localStorage.setItem(KLIC, JSON.stringify(mira)); } catch { /* nevadí */ }
  if (performance.now() - ZACATEK < PRODLEVA) { p.remove(); styl.remove(); return; }
  posun(1, 200); p.style.opacity = getComputedStyle(p).opacity; void p.offsetWidth; p.classList.add('pryc'); setTimeout(() => { p.remove(); styl.remove(); }, 450);
}
/* chyba při chystání nesmí nechat hru schovanou; nestažený soubor nabídne obnovení */
addEventListener('error', e => { if (konec) return; const s = e.target; if (s && s.tagName === 'SCRIPT') { text.textContent = 'Část hry se nestáhla. Zkontroluj připojení a zkus to znovu.'; if (!p.querySelector('button')) { const b = novy('button', '', 'Načíst znovu'); b.onclick = () => location.reload(); p.append(b); } } else if (e.message !== undefined && !/ResizeObserver/.test(e.message)) hotovo(); }, true);
addEventListener('unhandledrejection', () => hotovo());
const pojistka = setTimeout(hotovo, 60000);
window.NACITANI = { plan, krok, hotovo, get bezi() { return !konec; }, mereno: zmereno };
})();
