/* ============================================================
   mramorovani/sada.js – druhé mramorování (další vrstva) a sada sladěných archů
   ============================================================ */
(function () {
  'use strict';
  const U = window.MRAMOR_UI, M = window.MRAMOR, R = window.MRAMOR_RECEPTY, K = window.MRAMOR_KRESLENI, S = window.MRAMOR_SKLAD, { $, T, zaok } = U, klon = x => JSON.parse(JSON.stringify(x));

  async function ukazka(c, projekt, w) { const h = Math.max(8, Math.round(w * projekt.vyska / projekt.sirka)), v = new Uint8ClampedArray(w * h * 4), ok = await K.vykresli(K.scena(projekt), { x0: 0, y0: 0, mm: projekt.sirka / w, w, h, ss: 2 }, (d, y) => v.set(d, y * w * 4)).slib; if (ok === false) return; c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(v, w, h), 0, 0); }

  /* ============================================================  druhé mramorování  ============================================================ */
  $('vrVzor').innerHTML = `<optgroup label="Řídké, první vzor prosvítá">${R.DRUHE.map(q => `<option value="d:${q.id}">${q.nazev}</option>`).join('')}</optgroup><optgroup label="Plné, první vzor zůstane jen pod maskou">${R.seznam.map(q => `<option value="r:${q.id}">${q.nazev}</option>`).join('')}</optgroup>`;
  U.naplnPalety($('vrPaleta'), 'stejné jako první vrstva');
  /* projekt se zavřenou první vrstvou a novými kroky; maska první vrstvy přejde do kroku otisk */
  function druha(p, vzor, paleta, kryti, seed) {
    p = klon(p); const n = p.kroky.length, dal = vzor.slice(2), pp = p.papir, W = p.sirka, H = p.vyska; let kr;
    p.kroky.push(Object.assign({ t: 'otisk', kryti, prenos: pp.prenos, sila: pp.sila, uhel: pp.uhel, krok: pp.krok, popis: 'Papír uschne a znovu se namoří kamencem. Pak přijde na druhou hladinu.' }, p.maska ? { maska: p.maska } : {})); delete p.maska; pp.prenos = 'zadny'; if (vzor === 'nic') return p;
    if (vzor[0] === 'd') kr = R.DRUHE.find(q => q.id === dal).kroky(W, H, M.nahoda(seed)); else { const q = R.projekt(dal, { sirka: W, vyska: H, seed }); kr = q.kroky; paleta = paleta || (p.paleta.length > 6 ? '' : R.seznam.find(z => z.id === dal).paleta); }
    let posun = 0; if (paleta && p.paleta.length + 6 <= 24) { posun = p.paleta.length - 1; p.paleta.push(...R.paleta(paleta).slice(1)); } const b = x => (x === 0 ? 0 : Math.min(p.paleta.length - 1, posun ? x + posun : (x - 1) % Math.max(1, p.paleta.length - 1) + 1));
    kr = klon(kr); kr.forEach((k, i) => { if (k.b !== undefined) k.b = b(k.b); if (k.b2 !== undefined) k.b2 = b(k.b2); k.seed = (seed + i * 13 + 1) >>> 0; }); p.kroky.push(...kr); void n; return p;
  }
  let sem = 5, cisloN = 0;
  const vrstva = () => druha(U.p, $('vrVzor').value, $('vrPaleta').value, +$('vrKryti').value, sem);
  async function nahledVr() { $('vrKrytiC').textContent = Math.round($('vrKryti').value * 100) + ' %'; const ja = ++cisloN, c = document.createElement('canvas'), p = U.osad(vrstva()); await ukazka(c, p, 420); if (ja !== cisloN) return; const n = $('vrNahled'); n.width = c.width; n.height = c.height; n.getContext('2d').drawImage(c, 0, 0); }
  U.druhaVrstva = () => { const n = U.p.kroky.filter(k => k.t === 'otisk').length; if (!U.p.kroky.some(k => k.t !== 'otisk')) return Dialog.info(T('Nejdřív namramorujte první vrstvu.')); if (n >= M.NEJ_VRSTEV - 1) return Dialog.info(T('Papír snese nejvýš tři vrstvy.')); U.kur = null; U.otevri('dVrstva'); nahledVr(); };
  $('vrVzor').onchange = $('vrPaleta').onchange = nahledVr; $('vrKryti').oninput = nahledVr; $('vrJinak').onclick = () => { sem = U.nahodne(); nahledVr(); };
  const pridejVr = p => { $('dVrstva').close(); const nazev = U.p.nazev; U.nacti(p); U.p.nazev = nazev; U.obnov(); };
  $('vrPridej').onclick = () => pridejVr(vrstva()); $('vrSam').onclick = () => pridejVr(druha(U.p, 'nic', '', +$('vrKryti').value, sem));
  U.podPostupem = kam => { const t = document.createElement('div'); t.className = 'tlacitka'; const b = U.tl('+ Druhé mramorování…', U.druhaVrstva); b.id = 'tlVrstva'; b.title = 'Hotový papír uschne a mramoruje se podruhé'; t.append(b); kam.append(t); };
  U.detailKroku = (e, k, hotovo) => {
    if (k.t === 'hreben') { const t = document.createElement('div'); t.className = 'tlacitka'; t.append(U.tl(k.mezery ? 'Upravit hroty…' : 'Vlastní rozteče hrotů…', () => U.hreben(k))); e.append(t); }
    if (k.t !== 'otisk') return; const q = document.createElement('p'); q.className = 'pozn'; q.id = 'vrPodil'; e.append(q); podilVrstvy();
    if (k.maska || U.p.maska) { const t = document.createElement('div'); t.className = 'tlacitka'; t.append(U.tl('Prohodit masku mezi vrstvami', () => { const a = k.maska, b = U.p.maska; if (b) k.maska = b; else delete k.maska; if (a) U.p.maska = a; else delete U.p.maska; hotovo(); })); e.append(t); }
  };
  const podilVrstvy = () => { const q = $('vrPodil'), d = U.dily; if (q) q.textContent = d ? T('Nové barvy zakrývají asi {n} % hladiny.', { n: Math.round(d.kryto * 100) }) : ''; }; U.poDilech = podilVrstvy;

  /* ============================================================  sada sladěných archů  ============================================================ */
  const VZORY = ['nonpareil', 'turecky', 'pera', 'kytice', 'viry', 'hadovity', 'siroky', 'placard', 'pavi', 'dvojity', 'zebra', 'italsky', 'holandsky', 'gelgit', 'virnonpareil', 'antik'];
  /* týž papír s jiným měřítkem vzoru; polohy na archu zůstanou */
  function zmenMeritko(p, m) { p = klon(p); const z = (x, a, b) => zaok(M.mez(x * m, a, b), 100); for (const k of p.kroky) { if (k.r !== undefined) k.r = z(k.r, 0.3, 60); if (k.roztec !== undefined) { k.roztec = z(k.roztec, 0.8, 300); k.tah = z(k.tah, -3000, 3000); } if (k.mezery) { k.mezery = k.mezery.map(x => z(x, 0.8, 300)); k.kde = zaok((k.kde || 0) * m); } if (k.vlna) { k.vlna.a = z(k.vlna.a, -200, 200); k.vlna.l = z(k.vlna.l, 8, 1000); } if (k.t === 'vlneni') { k.sila = z(k.sila, 0, 80); k.velikost = z(k.velikost, 6, 1000); } if (k.oblast) k.oblast.r = z(k.oblast.r, 1, 500); } return p; }
  const zamichej = (v, sem) => { v = v.slice(); const n = M.nahoda(sem); for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(n() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } return v; };
  function clen(druh, i, sem, dalsi) {
    const p = klon(U.p), n = M.nahoda(sem);
    if (druh === 'kapky') { p.seed = Math.floor(n() * 1e6); if (i && R.seznam.some(r => r.id === p.recept) && U.jeRecept()) p.kroky = R.projekt(p.recept, { sirka: p.sirka, vyska: p.vyska, seed: p.seed }).kroky; }
    else if (druh === 'barvy') { const b = p.paleta.map((q, j) => j).filter(j => p.paleta[j].prisada !== 'cira'), s = p.paleta.map(q => q.barva); if (i) { const z = zamichej(b, sem); b.forEach((j, a) => { p.paleta[j].barva = s[z[a]]; p.paleta[j].nazev = U.p.paleta[z[a]].nazev; }); } }
    else if (druh === 'hrubost') { const f = [0.5, 0.7, 1, 1.4, 1.9, 2.4, 0.35, 3][i % 8]; const q = zmenMeritko(p, f); q.nazevDal = f; return q; }
    else {                                        // různé vzory, tytéž barvy; první je dnešní papír
      if (i) { const v = zamichej(VZORY.filter(x => x !== U.p.recept), sada[0].sem), id = v[(i - 1 + dalsi * (sada.length - 1)) % v.length], q = R.projekt(id, { sirka: p.sirka, vyska: p.vyska, seed: Math.floor(n() * 1e6), dlazdice: p.dlazdice }); q.papir = Object.assign({}, p.papir, { prenos: 'zadny' }); const bar = p.paleta.filter(z => z.prisada !== 'cira'); q.paleta = q.paleta.map((z, j) => (j ? Object.assign({}, bar[(j - 1) % bar.length], { prisada: '' }) : z)); if (p.maska) q.maska = p.maska; return q; }
    }
    return p;
  }
  /* nápis, který se na některém archu sady ztrácí ve vzoru, dostane na něm obtažený okraj */
  async function dohlednoNapis(q) {
    const MA = window.MRAMOR_MASKA, m = q.maska; if (!m || m.obtah) return; const w = Math.round(Math.sqrt(1.6e5 * q.sirka / q.vyska)), h = Math.max(8, Math.round(w * q.vyska / q.sirka)), v = new Uint8ClampedArray(w * h * 4);
    try { await MA.nacti(q); if (await K.vykresli(K.scena(q), { x0: 0, y0: 0, mm: q.sirka / w, w, h, ss: 1 }, (d, y) => v.set(d, y * w * 4)).slib === false) return; if (MA.citelnost(v, w, h, q.sirka / w, MA.sestav(MA.dopln({ maska: Object.assign({}, m) }).maska, q.sirka, q.vyska, q.dlazdice)) < MA.DOST) m.obtah = true; } catch (e) { console.warn(e); }
  }
  let sada = [];
  const nazvy = { kapky: 'jiné kapky', barvy: 'prohozené barvy', vzory: 'jiný vzor', hrubost: 'jiné měřítko' };
  async function kresliSadu(jen) {
    const druh = $('sdDruh').value, n = M.mez(+$('sdPocet').value || 4, 2, 8), kam = $('sdKarty'); if (jen === undefined) { sada = Array.from({ length: n }, () => ({ sem: U.nahodne(), dalsi: 0 })); kam.textContent = ''; }
    const cis0 = ++cisloN; sada.forEach((z, i) => { if (jen !== undefined && jen !== i) return; const q = clen(druh, i, z.sem, z.dalsi); q.nazev = `${T(U.p.nazev || 'Můj papír')} ${i + 1}/${n}`; z.p = U.osad(q); if (jen === undefined) { const d = document.createElement('div'); d.className = 'karta'; d.innerHTML = `<canvas></canvas><b></b><div class="tlacitka"><button class="tl" data-a="o">Otevřít</button>${i || druh === 'kapky' ? `<button class="tl" data-a="j" title="Zkusit jinak" aria-label="Zkusit jinak">🎲</button>` : ''}</div>`; d.querySelector('[data-a=o]').onclick = () => { $('dSada').close(); U.nacti(sada[i].p); }; const j = d.querySelector('[data-a=j]'); if (j) j.onclick = () => { if ($('sdDruh').value === 'vzory') sada[i].dalsi++; if (i || $('sdDruh').value !== 'vzory') { const a = sada[0].sem; sada[i].sem = U.nahodne(); if (!i) sada[0].sem = $('sdDruh').value === 'kapky' ? sada[0].sem : a; } kresliSadu(i); }; kam.append(d); z.d = d; } const pop = i === 0 && druh !== 'hrubost' && druh !== 'kapky' ? T('dnešní papír') : druh === 'vzory' ? T((R.seznam.find(r => r.id === z.p.recept) || {}).nazev || nazvy.vzory) : druh === 'hrubost' ? T('vzor × {n}', { n: U.cis(q.nazevDal, 2) }) : T(nazvy[druh]); z.popis = pop; z.d.querySelector('b').textContent = pop; });
    for (const z of sada) { if (jen !== undefined && sada[jen] !== z) continue; await dohlednoNapis(z.p); await ukazka(z.d.querySelector('canvas'), z.p, 200); if (cis0 !== cisloN && jen === undefined) return; }
  }
  U.sada = () => { U.otevri('dSada'); kresliSadu(); }; $('sdDruh').onchange = $('sdPocet').onchange = () => kresliSadu(); $('sdZnovu').onclick = () => kresliSadu(); U._sada = () => sada;
  $('sdUloz').onclick = async () => { const jm = T(U.p.nazev || 'Můj papír') + ' – ' + T('sada'); try { const v = []; for (const [i, z] of sada.entries()) v.push(await U.zaznam(z.p, { sada: jm, nazev: `${z.p.nazev} · ${z.popis}`.slice(0, 80), id: 'm' + (Date.now() + i).toString(36) + i })); await S.zapisVse(v); $('dSada').close(); Dialog.info(T('Sada je v Mých papírech (archů: {n}).', { n: v.length })); } catch (e) { U.nejde(e, sada.map(z => z.p)); } };
  $('sdZip').onclick = () => U.prace('sd', ['sdZip', 'sdUloz', 'sdDruh', 'sdPocet', 'sdZnovu'], async (pr, riz) => {
    const f = [], dpi = +$('sdDpi').value, t0 = performance.now(), pouzita = new Set(); for (const [i, z] of sada.entries()) { const b = await U.png(z.p, U.rozmerObr(z.p, dpi), q => { const c = (i + q) / sada.length; pr(c, performance.now() - t0); }, riz); if (!b || riz.konec()) return null; let j = U.soubJmeno(`${i + 1}-${z.popis}`); while (pouzita.has(j)) j += '-'; pouzita.add(j); f.push([j + '.png', new Uint8Array(await b.arrayBuffer())], [j + '.json', new TextEncoder().encode(JSON.stringify(z.p))]); }
    U.stahni(U.zip(f), U.jmeno('zip', 'sada')); return true;
  });
  U.zmenMeritko = zmenMeritko; U.slozDruhou = druha; U.ukazka = ukazka;
})();
