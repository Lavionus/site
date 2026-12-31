/* ============================================================
   mramorovani/okna.js – nabídky, galerie receptů, soubor, klávesy, start
   ============================================================ */
(function () {
  'use strict';
  const K = window.MRAMOR_KRESLENI, R = window.MRAMOR_RECEPTY, U = window.MRAMOR_UI, { $, T, esc } = U;

  /* ---------- okna ---------- */
  const otevri = id => { U.zavriNabidku(); const d = $(id); if (!d.open) d.showModal(); const t = d.querySelector('.telo'); if (t) t.scrollTop = 0; };
  document.addEventListener('click', e => { const z = e.target.closest('[data-zavri]'); if (z) z.closest('dialog').close(); else if (e.target.tagName === 'DIALOG' && e.target.classList.contains('okno')) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); } });

  /* ---------- nabídky ---------- */
  let nabTl = null; const nab = $('nabidka');
  U.zavriNabidku = zpet => { if (nab.hidden) return; nab.hidden = true; if (nabTl) { nabTl.setAttribute('aria-expanded', 'false'); if (zpet === true) nabTl.focus(); } nabTl = null; };
  function nabidka(b, pol) {
    if (nabTl === b) return U.zavriNabidku(); U.zavriNabidku(); nab.textContent = '';
    for (const q of pol) { if (!q) { nab.append(document.createElement('hr')); continue; } const t = document.createElement('button'); t.className = 'tl'; t.setAttribute('role', 'menuitem'); const s = document.createElement('span'); s.textContent = q[0]; t.append(s); if (q[2]) { const k = document.createElement('kbd'); k.textContent = q[2]; t.append(k); } t.onclick = () => { U.zavriNabidku(); q[1](); }; nab.append(t); }
    nab.hidden = false; nabTl = b; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); nab.style.left = Math.max(6, Math.min(r.left, innerWidth - nab.offsetWidth - 6)) + 'px'; nab.style.top = r.bottom + 4 + 'px'; nab.querySelector('.tl').focus();
  }
  document.addEventListener('pointerdown', e => { if (!nab.hidden && !nab.contains(e.target) && !(nabTl && nabTl.contains(e.target))) U.zavriNabidku(); });
  nab.onkeydown = e => { const t = [...nab.querySelectorAll('.tl')], i = t.indexOf(document.activeElement); if (e.key === 'ArrowDown') { t[(i + 1) % t.length].focus(); e.preventDefault(); } else if (e.key === 'ArrowUp') { t[(i - 1 + t.length) % t.length].focus(); e.preventDefault(); } else if (e.key === 'Escape') { U.zavriNabidku(true); e.stopPropagation(); } };

  $('tlProjekt').onclick = e => nabidka(e.currentTarget, [
    ['📄 Čistá hladina', () => { const p = U.p; U.nacti({ sirka: p.sirka, vyska: p.vyska, seed: U.nahodne(), papir: Object.assign({}, p.papir, { prenos: 'zadny' }), paleta: p.paleta, dlazdice: p.dlazdice, kroky: [] }); }], ['📖 Začít od receptu…', recepty, 'G'], null,
    ['💾 Uložit do Mých papírů…', () => U.ulozit(), 'Ctrl+S'], ['🗂️ Moje papíry…', () => U.moje(), 'Ctrl+O'], null, ['⬇️ Uložit do souboru', () => U.stahni(new Blob([JSON.stringify(U.p)], { type: 'application/json' }), U.jmeno('json'))], ['⬆️ Otevřít soubor…', () => $('soubor').click()], ['🔗 Zkopírovat odkaz', () => U.kopirujOdkaz()], null, ['🎴 Sada sladěných archů…', () => U.sada()]]);
  $('tlVystup').onclick = e => nabidka(e.currentTarget, [
    [U.p.dlazdice ? '▦ Bezešvá dlaždice PNG…' : '🖼️ Obrázek PNG…', obrazek, 'Ctrl+E'], U.p.dlazdice ? ['🖼️ Zrušit opakování a uložit arch…', () => { $('dlazdice').click(); obrazek(); }] : ['▦ Udělat z archu bezešvou dlaždici…', () => { $('dlazdice').click(); if ($('zOpak').getAttribute('aria-pressed') === 'false') $('zOpak').click(); }], null,
    ['📕 Předsádka knihy: PDF a tisk…', () => { otevri('dPred'); U.otevriPred(); }, 'Ctrl+P'], ['📚 Do Obálky knihy…', () => { otevri('dObalka'); U.otevriObalku(); }], null, ['🎬 Video vzniku…', () => U.video()], ['🧾 Postup k tisku…', () => U.tiskPostupu()]]);
  function obrazek() { otevri('dObraz'); U.info_ob(); }
  $('tlDoma').onclick = () => otevri('dDoma'); $('tlNapoveda').onclick = () => otevri('dNapoveda');
  $('soubor').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const d = JSON.parse(await f.text()); if (d && d.format === 'mramorovani_sbirka' && Array.isArray(d.papiry)) return U.nactiSbirku(d); if (!d || d.format !== 'mramorovani' || !Array.isArray(d.kroky)) throw new Error('format'); U.nacti(d); Dialog.info(T('Papír je otevřený.')); } catch (x) { Dialog.chyba(T('Tohle není soubor mramorovaného papíru.')); } };

  /* ---------- galerie receptů: živě počítané ukázky ---------- */
  let vybrany = null; const hotove = new Map(); let fronta = [], jede = false;
  const vlastni = $('kartyR');
  const PRVNI = ['kytice', 'nonpareil', 'pavi', 'turecky', 'lastura', 'viry', 'hatip', 'suminagasi', 'lale'];
  const poradi = PRVNI.map(id => R.seznam.find(r => r.id === id)).concat(R.seznam.filter(r => !PRVNI.includes(r.id)));
  vlastni.innerHTML = poradi.map(r => `<button class="karta" data-r="${r.id}" aria-pressed="false"><canvas width="192" height="256"></canvas><b>${r.nazev}</b><small>${r.obdobi}</small></button>`).join('');
  async function ukazka(c, projekt, w) { const h = Math.round(w * 4 / 3), sc = K.scena(projekt), x = c.getContext('2d'), v = new Uint8ClampedArray(w * h * 4); const ok = await K.vykresli(sc, { x0: 0, y0: 0, mm: projekt.sirka / w, w, h, ss: 2 }, (d, y) => v.set(d, y * w * 4)).slib; if (ok === false) return; c.width = w; c.height = h; x.putImageData(new ImageData(v, w, h), 0, 0); }
  async function krokFronty() { if (jede) return; jede = true; while (fronta.length && $('dRecepty').open) { const c = fronta.shift(); if (hotove.has(c)) continue; await ukazka(c, U.osad(R.projekt(c.parentNode.dataset.r, { sirka: 105, vyska: 140, seed: 7 })), 192); hotove.set(c, 1); } jede = false; }
  const videt = new IntersectionObserver(z => { for (const q of z) if (q.isIntersecting && !hotove.has(q.target)) fronta.push(q.target); krokFronty(); }, { root: $('dRecepty').querySelector('.telo'), rootMargin: '150px' });
  vlastni.querySelectorAll('canvas').forEach(c => videt.observe(c));
  U.naplnPalety($('paletaR'));
  function vyber(id, paleta) {
    vybrany = R.seznam.find(r => r.id === id); vlastni.querySelectorAll('.karta').forEach(k => k.setAttribute('aria-pressed', k.dataset.r === id)); $('nazevR').textContent = vybrany.nazev; $('udajeR').textContent = '';
    for (const t of [vybrany.jinak, vybrany.obdobi, ['', 'snadné', 'středně těžké', 'náročné'][vybrany.obtiznost]]) { const s = document.createElement('span'); s.textContent = t; if ($('udajeR').childNodes.length) $('udajeR').append(' · '); $('udajeR').append(s); }
    $('textR').textContent = vybrany.popis; $('zdrojR').href = vybrany.zdroj || R.UW; $('paletaR').value = paleta || vybrany.paleta; velka();
  }
  let cisloV = 0; async function velka() { const ja = ++cisloV, c = document.createElement('canvas'); await ukazka(c, projektR(150, 200, 7), 480); if (ja !== cisloV) return; const v = $('velkyR'); v.width = c.width; v.height = c.height; v.getContext('2d').drawImage(c, 0, 0); }
  const projektR = (w, h, seed) => { const pr = $('paletaR').value, z = U.osad(R.projekt(vybrany.id, { sirka: w, vyska: h, seed, paleta: pr, dlazdice: U.p.dlazdice })); return z; };
  vlastni.onclick = e => { const k = e.target.closest('.karta'); if (k) vyber(k.dataset.r); }; vlastni.ondblclick = e => { if (e.target.closest('.karta')) $('pouzitR').click(); }; $('paletaR').onchange = velka;
  function recepty() { otevri('dRecepty'); if (!vybrany) vyber(R.seznam.some(r => r.id === U.p.recept) ? U.p.recept : 'kytice'); krokFronty(); }
  $('tlRecepty').onclick = recepty; const pouzij = () => { U.nacti(projektR(U.p.sirka, U.p.vyska, 7)); $('dRecepty').close(); };
  $('pouzitR').onclick = pouzij; $('prehratR').onclick = () => { pouzij(); U.prehraj(0); };
  $('tlNahodny').onclick = () => { const r = R.seznam[Math.floor(Math.random() * R.seznam.length)], pal = Object.keys(R.PALETY); vyber(r.id, r.prisady || ['lale', 'hatip', 'suminagasi'].includes(r.id) ? r.paleta : pal[Math.floor(Math.random() * pal.length)]); vlastni.querySelector(`[data-r="${r.id}"]`).scrollIntoView({ block: 'nearest' }); };

  /* ---------- klávesy ---------- */
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return; const vPoli = e.target.closest('input:not([type=range]):not([type=checkbox]), textarea, select'), ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), dej = f => { e.preventDefault(); f(); };
    if (ctrl) { if (k === 's') return dej(U.ulozit); if (k === 'o') return dej(U.moje); if (k === 'e') return dej(obrazek); if (k === 'p') return dej(() => { otevri('dPred'); U.otevriPred(); }); if (vPoli) return; if (k === 'y' || (k === 'z' && e.shiftKey)) return dej(() => U.historie(1)); if (k === 'z') return dej(() => U.historie(-1)); return; }
    if (e.key === 'F1') return dej(() => otevri('dNapoveda')); if (e.key === 'Escape') { U.zavriNabidku(true); U.stop(); return; } if (vPoli || e.altKey) return;
    if (k === ' ' && !e.target.closest('button,summary,a')) { e.preventDefault(); if (!e.repeat) { mez = performance.now(); posunuto = false; U.mezernik = true; } return; }
    const n = [...$('nastroje').querySelectorAll('[data-n]')]; if (/^[1-9]$/.test(k) && n[k - 1]) return dej(() => U.vyberNastroj(n[k - 1].dataset.n)); if (k === '0') return dej(() => $('zVse').click()); if (k === '+' || k === '=') return dej(() => U.priblizit(1.4)); if (k === '-') return dej(() => U.priblizit(1 / 1.4)); if (k === 'g') return dej(recepty); if (k === 'r') return dej(() => U.seed(U.nahodne()));
  });
  let mez = 0, posunuto = false; $('nad').addEventListener('pointerdown', () => { posunuto = true; });
  document.addEventListener('keyup', e => { if (e.key !== ' ') return; U.mezernik = false; if (mez && !posunuto && performance.now() - mez < 350) $('tlPrehrat').click(); mez = 0; });

  U.recepty = recepty; U.otevri = otevri; U.start().then(() => U.zAdresy());
})();
