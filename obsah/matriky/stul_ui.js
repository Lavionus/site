/* Pracovní stůl – snímek zápisu a přepis vedle sebe. Snímek zůstává v IndexedDB webapp_matriky_snimky (sklady meta a obr), nikam se neposílá.
   Úpravy obrazu dělá filtr SVG nad plátnem, původní snímek se nemění. Geometrie a data jsou ve stul.js. */
(window.MATRIKY_NASTROJE = window.MATRIKY_NASTROJE || []).push(kit => {
'use strict';
const { $, esc, obsah } = kit, S = MATRIKY_STUL, M = MATRIKY, K = M.K, D = MATRIKY_DATA;
const NEJVIC_BODU = 30e6, MAX_SOUBOR = 80 * 1048576, MAX_JSON = 120 * 1048576;   // uložený soubor je kvůli zápisu obrázku textem o třetinu větší než snímek

/* ---------- úložiště ---------- */
let db_ = null;
const db = () => (db_ = db_ || new Promise((ok, ne) => { const r = indexedDB.open('webapp_matriky_snimky', 1); r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('obr', { keyPath: 'id' }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db_ = null; }; ok(r.result); }; r.onerror = () => ne(r.error); r.onblocked = () => ne(new Error('blokováno')); }).catch(e => { db_ = null; throw e; }));
const naSklad = async (sklady, rezim, f) => { const d = await db(); return new Promise((ok, ne) => { const t = d.transaction(sklady, rezim); let r; try { r = f(t); } catch (e) { return ne(e); } t.oncomplete = () => ok(r && r.result); t.onerror = () => ne(t.error || r && r.error); t.onabort = () => ne(t.error || new DOMException('Úložiště je plné', 'QuotaExceededError')); }); };
const uloziste = {
  seznam: () => naSklad(['meta'], 'readonly', t => t.objectStore('meta').getAll()).then(v => v.sort((a, b) => String(b.snimek.zmeneno).localeCompare(String(a.snimek.zmeneno)))),
  meta: id => naSklad(['meta'], 'readonly', t => t.objectStore('meta').get(id)),
  obr: id => naSklad(['obr'], 'readonly', t => t.objectStore('obr').get(id)),
  /* snímek i přepis v jedné transakci: buď oboje, nebo nic. zaklad = čas změny podoby, ze které vycházíme (null = ještě neuložený).
     Když mezitím jiné okno uložilo svou verzi nebo snímek smazalo, nezapíše nic a vrátí 'jiny' nebo 'chybi', jinak 'ok'. */
  async uloz(snimek, nahled, obraz, zaklad) {
    const v = { stav: 'ok' };
    await naSklad(['meta', 'obr'], 'readwrite', t => {
      const g = t.objectStore('meta').get(snimek.id);
      g.onsuccess = () => {
        const m = g.result; if (m && m.snimek.zmeneno !== zaklad) { v.stav = 'jiny'; return; } if (!m && !obraz) { v.stav = 'chybi'; return; }
        if (obraz) t.objectStore('obr').put({ id: snimek.id, ...obraz }); t.objectStore('meta').put({ id: snimek.id, snimek, nahled });
      };
    });
    return v.stav;
  },
  smaz: id => naSklad(['meta', 'obr'], 'readwrite', t => { t.objectStore('obr').delete(id); return t.objectStore('meta').delete(id); }),
};

/* ---------- stav ---------- */
let sn = null, bmp = null, blob = null, nahled = '', obrUlozen = false, zaklad = null, fronta = Promise.resolve(), hlidam = false, poh = null, sam = true, akt = '', cil = null, panel = false, nahore = false, stav = '', posl = '', zpet = [], znovu = [], skup = '', cas = 0, casovac = 0, kreslim = 0;
const pole = i => sn.pole.find(p => p.id === i);

/* ---------- obrázek ---------- */
async function dekoduj(b) {
  let o; try { o = await createImageBitmap(b); } catch (e) { throw new Error('Tenhle soubor prohlížeč jako obrázek neotevře. Použijte JPG, PNG nebo WebP; z PDF udělejte snímek obrazovky.'); }
  const w = o.width, h = o.height; if (w < 20 || h < 20) { o.close(); throw new Error('Obrázek je příliš malý.'); }
  if (w * h > NEJVIC_BODU) { const k = Math.sqrt(NEJVIC_BODU / (w * h)); try { const m = await createImageBitmap(o, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' }); o.close(); o = m; } catch (e) { /* zůstane v plné velikosti */ } }
  return { o, w, h };
}
const novePlatno = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const doBlobu = (c, typ, q) => new Promise((ok, ne) => c.toBlob(b => (b ? ok(b) : ne(new Error('Obrázek se nepodařilo uložit.'))), typ, q));
const naData = b => new Promise((ok, ne) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ne(r.error); r.readAsDataURL(b); });
/* výřez (nebo celek) i s otočením a úpravami; max = nejdelší strana výsledku */
function vykresli(s, o, r, max) {
  const cely = { ...s, w: r ? r[2] : s.w, h: r ? r[3] : s.h }, [a, b] = S.obrys(cely), z = Math.min(r ? 2 : 1, max / Math.max(a, b)), c = novePlatno(a * z, b * z), x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate(S.uhel(s)); x.scale(z, z);
  const kx = o.width / s.w, ky = o.height / s.h, q = r || [0, 0, s.w, s.h]; x.drawImage(o, q[0] * kx, q[1] * ky, q[2] * kx, q[3] * ky, -q[2] / 2, -q[3] / 2, q[2], q[3]);
  if (S.upraveno(s.uprava)) { const d = x.getImageData(0, 0, c.width, c.height); K.upravPixely(d.data, s.uprava); x.putImageData(d, 0, 0); } return c;
}
const udelejNahled = (s, o) => { const k = Math.min(1, 160 / Math.max(s.w, s.h)), c = novePlatno(s.w * k, s.h * k), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.7); };

/* ---------- uložení ---------- */
const jeZmena = () => sn && (stav === 'ceka' || stav === 'plno' || stav === 'nejde');
/* ukládá se vždy jen jednou naráz, jinak by si vlastní zápisy navzájem připadaly jako cizí změna */
const uloz = () => (fronta = fronta.then(ulozTed, ulozTed));
async function ulozTed() {
  clearTimeout(casovac); if (!sn) return; const s = sn, b = blob;
  try {
    const obraz = obrUlozen ? null : { typ: b.type, data: await b.arrayBuffer() }; if (!sn || sn.id !== s.id) return;   // mezitím zavřený nebo smazaný snímek už neukládat
    const v = await uloziste.uloz(s, nahled, obraz, zaklad); if (!sn || sn.id !== s.id || b !== blob) return;
    if (v === 'chybi') { obrUlozen = false; zaklad = null; return ulozTed(); }   // jiné okno snímek smazalo, ale tady se na něm pracuje dál
    if (v === 'jiny') { odboc(); return ulozTed(); }
    obrUlozen = true; zaklad = s.zmeneno; stav = sn === s ? 'ok' : 'ceka';
  }
  catch (e) { if (sn && sn.id === s.id) stav = S.jePlno(e) ? 'plno' : 'nejde'; }
  ukazStav();
}
/* jiné okno mezitím uložilo svou verzi: naše práce pokračuje jako samostatný snímek, nic se nepřepíše */
function odboc() {
  const i = S.id('n'), nazev = sn.nazev.slice(0, 104) + ' (druhé okno)', jako = t => JSON.stringify({ ...JSON.parse(t), id: i, nazev });
  posl = jako(posl); sn = { ...JSON.parse(posl), zmeneno: new Date().toISOString() }; zpet = zpet.map(jako); znovu = znovu.map(jako); obrUlozen = false; zaklad = null; kit.nast.snimek = i; kit.ulozNast();
  const t = document.querySelector('[data-nabidka="nabStul"] span'); if (t) t.textContent = nazev;
  Dialog.chyba(`Tentýž snímek se mezitím změnil v jiném okně. Vaše úpravy odsud jsme uložili zvlášť jako „${nazev}“, obě podoby najdete v Moje snímky.`);
}
/* návrat do okna: cizí změnu převzít dřív, než by se tu začalo psát do staré podoby */
async function overCizi() {
  if (hlidam || !sn || stav !== 'ok' || document.hidden) return; hlidam = true; const s = sn;
  try {
    const m = await uloziste.meta(s.id); if (sn !== s || stav !== 'ok' || document.querySelector('dialog[open]')) return;
    if (!m) { zavri(); Dialog.info('Snímek byl smazán v jiném okně.'); if (kit.nast.pohled === 'stul') stul(); }
    else if (m.snimek.zmeneno !== zaklad && await zUloziste(s.id)) Dialog.info('Snímek se změnil v jiném okně, načetli jsme novou podobu.');
  } catch (e) { /* bez úložiště není co porovnávat */ } finally { hlidam = false; }
}
addEventListener('focus', overCizi);
const pozdeji = () => { stav = stav === 'plno' || stav === 'nejde' ? stav : 'ceka'; clearTimeout(casovac); casovac = setTimeout(uloz, 500); ukazStav(); };
function ukazStav() {
  const o = $('stStav'), z = $('stVarovani'); if (!o || !sn) return;
  o.textContent = { ok: `uloženo v tomto prohlížeči, ${S.velikost(sn.bajtu)}`, ceka: 'ukládám…', plno: 'neuloženo', nejde: 'neuloženo' }[stav] || '';
  const h = stav === 'plno' ? `<b>Do úložiště prohlížeče se snímek nevešel.</b> Práce drží jen do zavření stránky. <span class="radek" style="margin-top:8px"><button class="btn mini hlavni" data-akce="stSoubor">Uložit do souboru</button><button class="btn mini" data-akce="stZmensit">Zmenšit snímek</button><button class="btn mini" data-akce="stJiny">Smazat jiný snímek…</button><button class="btn mini" data-akce="stZnovu">Zkusit uložit znovu</button></span>`
    : stav === 'nejde' ? '<b>Prohlížeč ukládání nedovolil</b> (třeba v anonymním okně). Práce drží jen do zavření stránky. <span class="radek" style="margin-top:8px"><button class="btn mini hlavni" data-akce="stSoubor">Uložit do souboru</button></span>' : '';
  if (z.dataset.s !== stav) { z.dataset.s = stav; z.innerHTML = h ? `<div class="zprava pozor" role="alert">${h}</div>` : ''; }
}
addEventListener('beforeunload', e => { if (jeZmena()) { uloz(); if (stav !== 'ceka') { e.preventDefault(); e.returnValue = ''; } } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) overCizi(); else if (stav === 'ceka') uloz(); }); addEventListener('pagehide', () => { if (stav === 'ceka') uloz(); });

/* jediná cesta, kterou se snímek mění; s = skupina úprav, které se vracejí naráz (psaní do jednoho pole) */
function zmena(f, s) {
  const n = JSON.parse(posl); f(n); const po = JSON.stringify(n); if (po === posl) return false;
  if (!(s && s === skup && Date.now() - cas < 2000)) { zpet.push(posl); if (zpet.length > 200) zpet.shift(); } znovu = []; skup = s || ''; cas = Date.now(); prijmi(n); return true;
}
function prijmi(n) { sn = n; posl = JSON.stringify(n); sn.zmeneno = new Date().toISOString(); pozdeji(); kit.tlacitka(); }
function krok(z, d) { if (!z.length || !sn) return; d.push(posl); skup = ''; prijmi(S.normalizuj(JSON.parse(z.pop()))); if (!pole(akt)) akt = ''; stulHtml(); }
kit.HISTORIE.stul = { zpet: () => krok(zpet, znovu), znovu: () => krok(znovu, zpet), muze: () => [zpet.length, znovu.length] };

async function otevri(s, b, o, ulozeny, nah) {
  if (jeZmena() && stav !== 'ceka' && !await Dialog.potvrd('Rozdělaná práce na předchozím snímku není uložená. Zahodit ji?')) { o.close(); return false; }
  if (stav === 'ceka') await uloz(); if (bmp) bmp.close();
  sn = s; blob = b; bmp = o; obrUlozen = ulozeny; zaklad = ulozeny ? s.zmeneno : null; nahled = nah || udelejNahled(s, o); poh = null; sam = true; akt = ''; cil = null; posl = JSON.stringify(s); zpet = []; znovu = []; stav = ulozeny ? 'ok' : 'ceka';
  kit.nast.snimek = s.id; kit.ulozNast(); if (!ulozeny) await uloz(); kit.tlacitka(); if (kit.nast.pohled === 'stul') stulHtml(); return true;
}
async function zSoubor(f) {
  if (!f) return;
  try {
    const jeJson = /json$/i.test(f.type) || /\.json$/i.test(f.name || ''), max = jeJson ? MAX_JSON : MAX_SOUBOR; if (f.size > max) throw new Error(`Soubor je příliš velký, nejvýš ${S.velikost(max)}.`);
    if (jeJson) {
      let j; try { j = JSON.parse((await f.text()).replace(/^\ufeff/, '')); } catch (e) { throw new Error('Soubor není platný JSON.'); }
      if (j && j.format === 'matriky-denik') throw new Error('Tohle je záloha deníku, načtěte ji přes Soubor v horní liště.');
      const { snimek, obraz } = S.zeSouboru(j), { typ, bajty } = S.bajtyObrazu(obraz), b = new Blob([bajty], { type: typ }), { o, w, h } = await dekoduj(b); if (w !== snimek.w || h !== snimek.h) throw new Error('Obrázek v souboru nesedí s přepisem.');
      if (sn && sn.id === snimek.id || await uloziste.meta(snimek.id).catch(() => null)) { snimek.id = S.id('n'); snimek.nazev = (snimek.nazev + ' (načteno)').slice(0, 120); } if (await otevri(snimek, b, o, false)) Dialog.info('Přepis i se snímkem načten.'); return;
    }
    const { o, w, h } = await dekoduj(f), s = S.novySnimek({ nazev: (f.name || '').replace(/\.[^.]+$/, '').slice(0, 120).trim() || 'Snímek ' + kit.den(M.naDen(kit.dnes())), w, h, bajtu: f.size, pole: [S.novePole('Celý zápis')] });
    await otevri(s, f, o, false);
  } catch (e) { Dialog.chyba(e.message); }
}
async function zUloziste(id) {
  const m = await uloziste.meta(id), x = await uloziste.obr(id); if (!m || !x) return false;
  const s = S.normalizuj(m.snimek), b = new Blob([x.data], { type: x.typ }), { o } = await dekoduj(b); if (!await otevri(s, b, o, true, m.nahled)) return false; zaklad = m.snimek.zmeneno; return true;
}

/* ---------- ukázka: smyšlený zápis nakreslený v prohlížeči ---------- */
async function ukazka() {
  await Promise.all([document.fonts.load('40px "Wiegel Kurrent"', 'Kalina'), document.fonts.load('40px "Matricni kurziva"', 'Kalina')]).catch(() => {});
  const v = MATRIKY_VZORY.VZORY.find(x => x.id === 'n-de'), W = 1800, r = MATRIKY_TRENINK.mulberry(1868), sl = 3, okraj = 50, sb = (W - 2 * okraj) / sl, FS = 54, LH = 84;
  const jednotky = t => K.prevod(t), c0 = novePlatno(10, 10).getContext('2d'); c0.font = `${FS}px "Wiegel Kurrent"`; const sirka = u => u.reduce((a, x) => a + c0.measureText(x.z).width, 0);
  const radky = (t, max) => { const o = ['']; for (const w of t.split(' ')) { const z = o[o.length - 1]; if (z && sirka(jednotky(z + ' ' + w)) > max) o.push(w); else o[o.length - 1] = z ? z + ' ' + w : w; } return o; };
  const bun = v.pole.map(p => ({ p, l: radky(p[2], sb - 40) })), rad = []; for (let i = 0; i < bun.length; i += sl) rad.push(bun.slice(i, i + sl)); const vys = rad.map(x => 96 + Math.max(...x.map(b => b.l.length)) * LH + 24), H = 170 + vys.reduce((a, b) => a + b, 0) + 70;
  const c = novePlatno(W, H), x = c.getContext('2d'); x.fillStyle = '#e9dcbd'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const px = r() * W, py = r() * H, q = 30 + r() * 170, g = x.createRadialGradient(px, py, 0, px, py, q), a = r() < 0.5 ? '120,84,30' : '255,246,220'; g.addColorStop(0, `rgba(${a},${0.02 + r() * 0.05})`); g.addColorStop(1, `rgba(${a},0)`); x.fillStyle = g; x.fillRect(px - q, py - q, 2 * q, 2 * q); }
  x.fillStyle = '#4a3a22'; x.textAlign = 'center'; x.font = '600 34px Georgia,serif'; x.fillText('SMYŠLENÝ ZÁPIS – UKÁZKA', W / 2, 62); x.font = '24px Georgia,serif'; x.fillText(`Matrika narozených ${v.rok}. Napodobenina počítačovým písmem, osoby ani vsi neexistují.`, W / 2, 104);
  let y = 140; const s = S.novySnimek({ nazev: 'Ukázka: narození ' + v.rok, w: W, h: H, druh: 'N', rok: String(v.rok), zdroj: 'smyšlený vzor', ukazka: true });
  rad.forEach((ra, ri) => {
    ra.forEach((b, i) => {
      const bx = okraj + i * sb; x.strokeStyle = 'rgba(74,58,34,.6)'; x.lineWidth = 2; x.strokeRect(bx, y, sb, vys[ri]); x.fillStyle = '#5a4a30'; x.font = 'italic 22px Georgia,serif'; x.fillText(b.p[0].length > 44 ? b.p[0].slice(0, 43) + '…' : b.p[0], bx + sb / 2, y + 32); x.textAlign = 'left';
      let nej = 0; b.l.forEach((t, li) => {
        let px = bx + 20 + r() * 10; const by = y + 96 + li * LH + 30, u = jednotky(t); x.save(); x.translate(px, by); x.rotate((r() - 0.55) * 0.012); px = 0;
        for (const q of u) { x.fillStyle = `rgba(${40 + r() * 22},${28 + r() * 14},16,${0.8 + r() * 0.2})`; x.font = `${FS}px "Wiegel Kurrent"`; const w = x.measureText(q.z).width; x.fillText(q.z, px, (r() - 0.5) * 2.4); if (q.d) { x.font = `${FS * 0.62}px Georgia,serif`; x.textAlign = 'center'; x.fillText(q.d, px + w / 2, -FS * 0.36); x.textAlign = 'left'; } px += w; } x.restore(); nej = Math.max(nej, px);
      });
      x.textAlign = 'center'; const f = S.novePole(b.p[1], s.pole.length < 3 ? b.p[2] : '', S.omez([bx + 8, y + 62, Math.min(sb - 16, nej + 50), b.l.length * LH + 14], W, H)); s.pole.push(f);
    }); y += vys[ri];
  });
  const b = await doBlobu(c, 'image/jpeg', 0.9), o = await createImageBitmap(b); s.bajtu = b.size; await otevri(s, b, o, false);
}

/* ---------- stránka ---------- */
function stul() {
  if (sn) return stulHtml();
  obsah.innerHTML = '<h2>Pracovní stůl</h2><p class="tise">Načítám…</p>';
  (async () => {
    let ok = false; try { const s = await uloziste.seznam(); if (kit.nast.pohled !== 'stul' || sn) return; const i = (s.find(x => x.id === kit.nast.snimek) || s[0] || {}).id; if (i) ok = await zUloziste(i); } catch (e) { /* bez úložiště se začíná od prázdného stolu */ }
    if (!ok && !sn && kit.nast.pohled === 'stul') prazdny();
  })();
}
const vyberSoubor = () => { const i = document.createElement('input'); i.type = 'file'; i.id = 'stVstup'; i.hidden = true; i.accept = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,.json'; i.onchange = () => { zSoubor(i.files[0]); i.remove(); }; const st = $('stVstup'); if (st) st.remove(); document.body.append(i); i.click(); };
function prazdny() {
  obsah.innerHTML = `<h2>Pracovní stůl</h2><p class="uvod">Snímek zápisu a váš přepis vedle sebe. Přiblížíte si jedno slovo, zvýrazníte vybledlý inkoust a ke každému místu napíšete, co čtete.</p>
    <div class="pusti" id="pusti"><p>Přetáhněte sem snímek, vložte ho ze schránky (Ctrl+V), nebo ho vyberte.</p><div class="radek"><button class="btn hlavni" data-akce="stPridat">Vybrat snímek…</button><button class="btn" data-akce="stUkazka">Vyzkoušet na ukázce</button></div>
    <p class="tise" style="margin-top:16px">Snímek zůstane jen v tomto prohlížeči a nikam se neposílá. Skeny z archivů používejte podle jejich pravidel.</p></div>`;
}
const T_ = (id, zn, nazev, text, x) => `<button class="btn" id="${id}" title="${nazev}"${text ? '' : ` aria-label="${nazev.replace(/ \(.*/, '')}"`}${x || ''}>${zn}${text ? ' ' + text : ''}</button>`;
function stulHtml() {
  const u = sn.uprava, pos = (k, n, min, max, kr, v) => `<label><span>${n} <b id="uv_${k}"></b></span><input type="range" data-u="${k}" min="${min}" max="${max}" step="${kr}" value="${v}" data-meze="ne"></label>`;
  obsah.innerHTML = `<h2>Pracovní stůl</h2>
    <div class="radek" style="justify-content:space-between;margin-bottom:10px"><div class="radek"><button class="btn" data-nabidka="nabStul" aria-expanded="false" title="Snímky, uložení, tisk">📁 <span style="display:inline-block;max-width:min(46vw,320px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom">${esc(sn.nazev)}</span> ▾</button><button class="btn hlavni" data-akce="stDenik">Zapsat do deníku</button></div><span class="tise" id="stStav" role="status"></span></div>
    <div class="nabidka" id="nabStul" hidden><button class="tl" data-akce="stPridat">Přidat snímek…</button><button class="tl" data-akce="stJiny">Moje snímky…</button><button class="tl" data-akce="stNazev">Přejmenovat</button><hr><button class="tl" data-akce="stText">Uložit přepis jako text (TXT)</button><button class="tl" data-akce="stSoubor">Uložit i se snímkem (soubor)</button><button class="tl" data-akce="stTisk">Vytisknout</button><hr><button class="tl" data-akce="stPridat">Načíst uložený soubor…</button><button class="tl" data-akce="stUkazka">Otevřít ukázku</button><button class="tl" data-akce="stZmensit">Zmenšit snímek</button><button class="tl" data-akce="stSmaz">Smazat tento snímek</button></div>
    <div id="stVarovani"></div>
    <div class="stul${nahore ? ' nahore' : ''}"><div>
      <div class="ovl">${T_('stMin', '−', 'Oddálit (−)')}${T_('stPlus', '+', 'Přiblížit (+)')}${T_('stCely', '⛶', 'Celý snímek (0)')}${T_('stVlevo', '↺', 'Otočit vlevo')}${T_('stVpravo', '↻', 'Otočit vpravo (R)')}${T_('stObraz', '◐', 'Jas, kontrast, negativ', 'Obraz', ` aria-pressed="${panel}"`)}${T_('stInv', '◩', 'Negativ (I)', '', ` aria-pressed="${u.inverze}"`)}${T_('stZnac', '⬚', 'Označit místo a přidat k němu pole (M)', 'Označit místo', ' aria-pressed="false"')}${T_('stRoz', '⬓', 'Přepis vedle snímku nebo pod ním', '', ` aria-pressed="${nahore}"`)}</div>
      <div class="posuvniky" id="stPanel"${panel ? '' : ' hidden'}>${pos('jas', 'Jas', -60, 60, 1, u.jas)}${pos('kontrast', 'Kontrast', -60, 100, 1, u.kontrast)}${pos('gama', 'Střední tóny', 0.3, 3, 0.05, u.gama)}${pos('jemne', 'Narovnat', -15, 15, 0.25, sn.jemne)}<div class="radek" style="grid-column:1/-1"><button class="btn mini" id="stAuto">Vytáhnout vybledlé písmo</button><button class="btn mini" id="stSeda" aria-pressed="${u.seda}">Černobíle</button><button class="btn mini" id="stPuv">Původní vzhled</button></div></div>
      <div id="stPokyn"></div>
      <div class="platno" id="platno" tabindex="0" role="application" aria-label="Snímek zápisu. Šipky posouvají, plus a minus mění zvětšení, nula ukáže celý snímek, R otočí, I obrátí barvy."><canvas id="stCanvas"></canvas><svg id="stSvg" aria-hidden="true"></svg></div>
      <svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="stFiltr" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1"></filter></svg></div>
    <div><div class="poles" id="poles"></div>
      <div class="radek" style="margin:10px 0"><button class="btn mini" id="plusPole">+ pole</button><span class="tise">Rubriky</span>${['N', 'O', 'Z'].map(k => `<button class="btn mini" data-rub="${k}">${D.TYPY[k][2].toLowerCase()}</button>`).join('')}</div>
      <details id="stZdroj"${sn.zdroj || sn.pozn ? ' open' : ''}><summary>Odkud snímek je</summary><div class="mriz" style="margin-top:8px"><label class="pole" style="grid-column:1/-1">Archiv, kniha, strana nebo odkaz<input class="vstup" id="stKde" value="${esc(sn.zdroj)}" maxlength="1000"></label><label class="pole">Rok na stránce<input class="vstup" id="stRok" value="${esc(sn.rok)}" inputmode="numeric" maxlength="4"></label><label class="pole" style="grid-column:1/-1">Poznámka<textarea class="vstup" id="stPozn" rows="2" maxlength="5000">${esc(sn.pozn)}</textarea></label></div></details>
      <details id="stSlova"><summary>Přeložit známá slova</summary><div id="stRozbor" style="margin-top:8px"></div></details></div></div>`;
  poleHtml(); pripojPlatno(); filtr(); $('stVarovani').dataset.s = ''; ukazStav();
  const z = k => { const c = rozm(); zmenPohled(S.zvetsi(sn, poh, c[0] / 2, c[1] / 2, k, zMin())); };
  $('stMin').onclick = () => z(1 / 1.35); $('stPlus').onclick = () => z(1.35); $('stCely').onclick = cely; $('stVlevo').onclick = () => otoc(-90); $('stVpravo').onclick = () => otoc(90);
  $('stObraz').onclick = () => { panel = !panel; $('stPanel').hidden = !panel; $('stObraz').setAttribute('aria-pressed', String(panel)); kresli(); }; $('stInv').onclick = negativ;
  $('stZnac').onclick = () => (cil ? zrusZnaceni() : znac('')); $('stRoz').onclick = () => { nahore = !nahore; poh = null; sam = true; stulHtml(); $('stRoz').focus(); };
  $('stPanel').oninput = e => { const k = e.target.dataset.u; if (!k) return; const v = +e.target.value; if (k === 'jemne') { zmena(n => { n.jemne = v; }, 'u:' + k); if (sam) cely(); else zmenPohled(poh); } else zmena(n => { n.uprava[k] = v; }, 'u:' + k); filtr(); };
  $('stAuto').onclick = auto; $('stSeda').onclick = () => { zmena(n => { n.uprava.seda = !n.uprava.seda; }); filtr(); }; $('stPuv').onclick = () => { zmena(n => { n.uprava = { ...S.UPRAVY }; n.jemne = 0; }); if (sam) cely(); else zmenPohled(poh); filtr(); };
  $('plusPole').onclick = () => { const f = S.novePole(''); zmena(n => { n.pole.push(f); }); akt = f.id; poleHtml(); vPoli(f.id, '[data-n]').focus(); };
  obsah.querySelectorAll('[data-rub]').forEach(b => { b.onclick = () => { zmena(n => { Object.assign(n, S.sRubrikami(n, b.dataset.rub)); }); poleHtml(); kresli(); }; });
  $('stKde').oninput = e => zmena(n => { n.zdroj = e.target.value; }, 'zdroj'); $('stPozn').oninput = e => zmena(n => { n.pozn = e.target.value; }, 'pozn'); $('stRok').oninput = e => { const v = e.target.value.trim(); if (!v || /^\d{3,4}$/.test(v)) zmena(n => { n.rok = v; }, 'rok'); };
  $('stSlova').ontoggle = slova;
}
const slova = () => { if ($('stSlova') && $('stSlova').open) { const t = S.celyText(sn); $('stRozbor').innerHTML = t ? kit.rozborHtml(t, +sn.rok || 0) : '<p class="tise">Nejdřív něco přepište.</p>'; } };

/* ---------- pole přepisu ---------- */
const vPoli = (i, s) => $('poles').querySelector(`[data-p="${CSS.escape(i)}"] ${s || 'textarea'}`);
const radku = t => Math.min(8, t.split('\n').reduce((a, r) => a + Math.max(1, Math.ceil(r.length / 40)), 0));
function poleHtml() {
  $('poles').innerHTML = sn.pole.map((p, i) => `<div class="zpole${p.id === akt ? ' akt' : ''}${p.r ? ' maMisto' : ''}" data-p="${esc(p.id)}"><button type="button" class="c" data-jdi ${p.r ? 'title="Ukázat místo na snímku"' : 'disabled title="Bez místa na snímku"'} aria-label="Pole ${i + 1}${p.r ? ', ukázat místo' : ''}">${i + 1}</button><input data-n value="${esc(p.nazev)}" placeholder="Název pole" aria-label="Název pole ${i + 1}" maxlength="120"><button type="button" class="btn mini" data-misto title="${p.r ? 'Označit jiné místo' : 'Označit místo na snímku'}"><span class="dl">${p.r ? 'změnit' : 'označit'} </span>místo</button><button type="button" class="btn mini" data-smaz title="Smazat pole" aria-label="Smazat pole ${i + 1}">✕</button><textarea class="vstup latka" rows="${radku(p.text)}" placeholder="co čtete" aria-label="Přepis: ${esc(p.nazev || 'pole ' + (i + 1))}" spellcheck="false">${esc(p.text)}</textarea></div>`).join('') || '<p class="tise">Přidejte pole, nebo na snímku označte místo.</p>';
  const c = $('poles'), id = e => { const d = e.target.closest('[data-p]'); return d && d.dataset.p; };
  c.oninput = e => { const i = id(e); if (e.target.matches('textarea')) { e.target.rows = Math.max(e.target.rows, radku(e.target.value)); zmena(n => { n.pole.find(p => p.id === i).text = e.target.value; }, 't:' + i); clearTimeout(c.cas); c.cas = setTimeout(slova, 400); } else if (e.target.matches('[data-n]')) zmena(n => { n.pole.find(p => p.id === i).nazev = e.target.value; }, 'n:' + i); };
  c.onfocus = null; c.addEventListener('focusin', e => { if (e.target.matches('textarea')) aktivuj(id(e), !klid); });
  c.onclick = e => { const i = id(e); if (e.target.closest('[data-jdi]')) { aktivuj(i); naMisto(i, true); } else if (e.target.closest('[data-misto]')) { aktivuj(i); znac(i); } else if (e.target.closest('[data-smaz]')) { const p = pole(i); zmena(n => { n.pole = n.pole.filter(x => x.id !== i); }); if (akt === i) akt = ''; poleHtml(); kresli(); if (p.text.trim()) Dialog.info('Pole smazáno. Vrátíte ho tlačítkem ↶.'); } };
}
let klid = false;   // výběr myší přímo v obraze: přejde se do pole, ale obraz zůstane stát
const doPole = o => { klid = true; o.focus({ preventScroll: true }); klid = false; };
function aktivuj(i, posun) { akt = i || ''; $('poles').querySelectorAll('[data-p]').forEach(d => d.classList.toggle('akt', d.dataset.p === akt)); if (posun) naMisto(i); kresli(); }
/* ukáže místo pole; bez vyžádání se obraz hýbe, jen když místo není celé vidět */
function naMisto(i, vzdy) { const p = pole(i); if (!p || !p.r || !poh) return; const [W, H] = rozm(), b = S.mnohouhelnik(sn, poh, p.r); if (!vzdy && b.every(q => q[0] >= 0 && q[0] <= W && q[1] >= 0 && q[1] <= H) && poh.z * Math.max(p.r[2], p.r[3]) > 160) return; sam = false; zmenPohled(S.kMistu(sn, p.r, W, H)); }

/* ---------- plátno ---------- */
const rozm = () => { const p = $('platno'); return [p.clientWidth, p.clientHeight]; }, zMin = () => { const [W, H] = rozm(); return S.celySnimek(sn, W, H).z * 0.5; };
function cely() { const [W, H] = rozm(); sam = true; poh = S.celySnimek(sn, W, H); kresli(); }
function zmenPohled(p) { const [W, H] = rozm(); sam = false; poh = S.drz(sn, p, W, H); kresli(); }
function otoc(o) { const c = rozm(), b = poh && !sam ? S.naSnimek(sn, poh, c[0] / 2, c[1] / 2) : null; zmena(n => { n.otoceni = ((n.otoceni + o) % 360 + 360) % 360; }); if (!b) return cely(); const q = S.naPlatno(sn, poh, b[0], b[1]); zmenPohled({ ...poh, x: poh.x + c[0] / 2 - q[0], y: poh.y + c[1] / 2 - q[1] }); }
function negativ() { zmena(n => { n.uprava.inverze = !n.uprava.inverze; }); filtr(); }
function auto() {   // černý a bílý bod z viditelného výřezu, ať okraj stránky a stůl pod ní výsledek nekazí
  const [W, H] = rozm(), r = S.zPlatna(sn, poh, 0, 0, W, H) || [0, 0, sn.w, sn.h], c = vykresli({ ...sn, uprava: { ...S.UPRAVY }, otoceni: 0, jemne: 0 }, bmp, r, 700), a = K.autoUrovne(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, 0.01);
  zmena(n => { n.uprava.cerna = a.cerna; n.uprava.bila = a.bila; n.uprava.kontrast = Math.max(n.uprava.kontrast, 12); n.uprava.seda = true; }); filtr();
}
/* úpravy obrazu jako filtr SVG se stejnou tabulkou, jakou používá uložený výřez */
function filtr() {
  const u = sn.uprava, t = Array.from(K.tabulkaJasu(u), x => (x / 255).toFixed(3)).join(' '), f = $('stFiltr'); if (!f) return;
  f.innerHTML = (u.seda ? '<feColorMatrix type="matrix" values=".299 .587 .114 0 0 .299 .587 .114 0 0 .299 .587 .114 0 0 0 0 0 1 0"/>' : '') + `<feComponentTransfer>${['R', 'G', 'B'].map(k => `<feFunc${k} type="table" tableValues="${t}"/>`).join('')}</feComponentTransfer>`;
  $('stCanvas').style.filter = S.upraveno(u) ? 'url(#stFiltr)' : ''; $('stInv').setAttribute('aria-pressed', String(u.inverze)); $('stSeda').setAttribute('aria-pressed', String(u.seda));
  for (const [k, v] of Object.entries({ jas: u.jas, kontrast: u.kontrast, gama: u.gama, jemne: sn.jemne })) { $('uv_' + k).textContent = v === (k === 'gama' ? 1 : 0) ? '' : String(v).replace('.', ',') + (k === 'jemne' ? '°' : ''); const i = $('stPanel').querySelector(`[data-u="${k}"]`); if (+i.value !== v) i.value = v; }
}
const kresli = () => { if (!kreslim) kreslim = requestAnimationFrame(() => { kreslim = 0; nakresli(); }); };
let tah = null;
function nakresli() {
  const c = $('stCanvas'); if (!c || !sn || !bmp) return; const [W, H] = rozm(); if (!W || !H) return; if (!poh || sam) poh = S.celySnimek(sn, W, H);
  const k = Math.min(2, devicePixelRatio || 1), cw = Math.round(W * k), ch = Math.round(H * k); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
  const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cw, ch); x.scale(k, k); x.translate(poh.x, poh.y); x.rotate(S.uhel(sn)); x.scale(poh.z, poh.z); x.imageSmoothingEnabled = poh.z < 4; x.imageSmoothingQuality = 'high'; x.drawImage(bmp, -sn.w / 2, -sn.h / 2, sn.w, sn.h);
  $('stSvg').innerHTML = sn.pole.map((p, i) => { if (!p.r) return ''; const b = S.mnohouhelnik(sn, poh, p.r), l = b.reduce((a, q) => (q[0] + q[1] < a[0] + a[1] ? q : a)); return `<polygon data-m="${esc(p.id)}" class="${p.id === akt ? 'akt' : ''}" points="${b.map(q => q.map(n => n.toFixed(1)).join()).join(' ')}"/><circle class="terc" cx="${l[0]}" cy="${l[1]}" r="10"/><text class="cislo" x="${l[0]}" y="${l[1] + 4}">${i + 1}</text>`; }).join('') + (tah && tah.r ? `<rect class="nove" x="${Math.min(tah.x, tah.r[0])}" y="${Math.min(tah.y, tah.r[1])}" width="${Math.abs(tah.r[0] - tah.x)}" height="${Math.abs(tah.r[1] - tah.y)}"/>` : '');
}
function znac(i) {   // i = pole, kterému se místo přiřadí; '' = vznikne nové
  cil = { pole: i }; $('platno').classList.add('znaci'); $('stZnac').setAttribute('aria-pressed', 'true');
  $('stPokyn').innerHTML = `<div class="zprava"><span class="radek">Táhněte přes místo na snímku${i ? `, patří k poli ${sn.pole.findIndex(p => p.id === i) + 1}` : ''}. <button class="btn mini" id="stVidim">Vzít, co je právě vidět</button><button class="btn mini" id="stNe">Zrušit</button></span></div>`;
  $('stVidim').onclick = () => { const [W, H] = rozm(); hotoveMisto(S.zPlatna(sn, poh, 4, 4, W - 4, H - 4)); }; $('stNe').onclick = zrusZnaceni; kresli();
}
function zrusZnaceni() { cil = null; tah = null; $('platno').classList.remove('znaci'); $('stZnac').setAttribute('aria-pressed', 'false'); $('stPokyn').innerHTML = ''; kresli(); }
function hotoveMisto(r) {
  if (!r) return zrusZnaceni(); let i = cil && cil.pole; if (i && pole(i)) zmena(n => { n.pole.find(p => p.id === i).r = r; }); else { const f = S.novePole('', '', r); i = f.id; zmena(n => { n.pole.push(f); }); }
  zrusZnaceni(); akt = i; poleHtml(); const t = vPoli(i); if (t) doPole(t);
}
function pripojPlatno() {
  const p = $('platno'), prsty = new Map(), misto = e => { const r = p.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let stisk = null;
  new ResizeObserver(() => { if (p.isConnected) nakresli(); }).observe(p);
  p.onpointerdown = e => {
    if (e.button > 0) return; const m = misto(e); prsty.set(e.pointerId, m); try { p.setPointerCapture(e.pointerId); } catch (x) { /* umělá událost */ }
    if (prsty.size === 2) { tah = null; stisk = null; const [a, b] = [...prsty.values()]; tah = { stip: Math.hypot(a[0] - b[0], a[1] - b[1]), s: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], poh }; }
    else if (prsty.size === 1) { if (cil || e.shiftKey) { cil = cil || { pole: '' }; tah = { x: m[0], y: m[1], znac: true }; } else { stisk = { m, kde: e.target.closest && e.target.closest('[data-m]') }; tah = { x: m[0], y: m[1], poh }; p.classList.add('tahne'); } }
  };
  p.onpointermove = e => {
    if (!prsty.has(e.pointerId) || !tah) return; const m = misto(e); prsty.set(e.pointerId, m);
    if (tah.stip) { if (prsty.size < 2) return; const [a, b] = [...prsty.values()], s = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z = S.zvetsi(sn, tah.poh, tah.s[0], tah.s[1], Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(10, tah.stip), zMin()); zmenPohled({ ...z, x: z.x + s[0] - tah.s[0], y: z.y + s[1] - tah.s[1] }); }
    else if (tah.znac) { tah.r = m; kresli(); } else { if (stisk && Math.hypot(m[0] - stisk.m[0], m[1] - stisk.m[1]) > 5) stisk = null; if (!stisk) zmenPohled({ ...tah.poh, x: tah.poh.x + m[0] - tah.x, y: tah.poh.y + m[1] - tah.y }); }
  };
  const konec = e => {
    if (!prsty.has(e.pointerId)) return; prsty.delete(e.pointerId); p.classList.remove('tahne'); const t = tah, st = stisk; stisk = null;
    if (prsty.size) { const [a] = prsty.values(); tah = t && t.stip ? { x: a[0], y: a[1], poh } : null; return; } tah = null;
    if (t && t.znac) { if (e.type === 'pointerup' && t.r && Math.abs(t.r[0] - t.x) > 6 && Math.abs(t.r[1] - t.y) > 6) hotoveMisto(S.zPlatna(sn, poh, t.x, t.y, t.r[0], t.r[1])); else kresli(); }
    else if (st && st.kde && e.type === 'pointerup') { const i = st.kde.dataset.m; aktivuj(i); const o = vPoli(i); if (o && e.pointerType === 'mouse') doPole(o); if (o) o.closest('[data-p]').scrollIntoView({ block: 'nearest' }); }
  };
  p.onpointerup = konec; p.onpointercancel = konec;
  p.addEventListener('wheel', e => { e.preventDefault(); const m = misto(e); zmenPohled(S.zvetsi(sn, poh, m[0], m[1], Math.exp(-Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode === 1 ? 30 : 1))) * 0.0018), zMin())); }, { passive: false });
  p.ondblclick = e => { const m = misto(e); zmenPohled(S.zvetsi(sn, poh, m[0], m[1], 2, zMin())); };
  p.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const [W, H] = rozm(), k = e.key, d = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[k];
    if (d) zmenPohled({ ...poh, x: poh.x + d[0], y: poh.y + d[1] }); else if (k === '+' || k === '=') zmenPohled(S.zvetsi(sn, poh, W / 2, H / 2, 1.25, zMin())); else if (k === '-') zmenPohled(S.zvetsi(sn, poh, W / 2, H / 2, 0.8, zMin()));
    else if (k === '0') cely(); else if (k === 'r' || k === 'R') otoc(90); else if (k === 'i' || k === 'I') negativ(); else if (k === 'm' || k === 'M') znac(''); else if (k === 'Escape' && cil) zrusZnaceni(); else return; e.preventDefault();
  };
}
const pocitac = e => kit.nast.pohled === 'stul' && !document.querySelector('dialog[open]') && e;
addEventListener('paste', e => { if (!pocitac(e)) return; const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(x => /^image\//.test(x.type)); if (f) { e.preventDefault(); zSoubor(new File([f], 'Ze schránky', { type: f.type })); } });
addEventListener('dragover', e => { if (!pocitac(e) || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); const z = $('pusti'); if (z) z.classList.add('nad'); });
addEventListener('dragleave', e => { if (!e.relatedTarget && $('pusti')) $('pusti').classList.remove('nad'); });
addEventListener('drop', e => { if (!pocitac(e) || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); if ($('pusti')) $('pusti').classList.remove('nad'); zSoubor(e.dataTransfer.files[0]); });

/* ---------- akce nabídky ---------- */
const jmenoSouboru = () => 'prepis_' + kit.doSouboru(sn.nazev);
const akce = {
  stPridat: vyberSoubor, stUkazka: () => ukazka().catch(e => Dialog.chyba(e.message)),
  async stNazev() { const n = await Dialog.zeptej('Název snímku:', sn.nazev); if (n !== null && n.trim()) { zmena(x => { x.nazev = n.trim().slice(0, 120); }); stulHtml(); } },
  stText() { if (!S.vyplneno(sn)) return Dialog.info('Zatím není co uložit, napište nejdřív přepis.'); kit.stahni(jmenoSouboru() + '.txt', '\ufeff' + S.prepis(sn).replace(/\n/g, '\r\n') + '\r\n', 'text/plain'); },
  async stSoubor() { kit.stahni(jmenoSouboru() + '.json', S.doSouboru(sn, await naData(blob.type ? blob : new Blob([blob], { type: 'image/jpeg' }))), 'application/json'); },
  async stTisk() { const c = vykresli(sn, bmp, null, 1700), u = c.toDataURL('image/jpeg', 0.85), i = new Image(); i.src = u; await i.decode().catch(() => {}); kit.tiskni(`<h1>${esc(sn.nazev)}</h1>${sn.zdroj || sn.rok ? `<p>${esc([sn.zdroj, sn.rok && 'rok ' + sn.rok].filter(Boolean).join(', '))}</p>` : ''}<p><img src="${u}" alt=""></p><table><tbody>${sn.pole.filter(p => p.text.trim()).map(p => `<tr><td style="width:32%">${esc(p.nazev || 'pole ' + (sn.pole.indexOf(p) + 1))}</td><td>${esc(p.text.trim()).replace(/\n/g, '<br>')}</td></tr>`).join('')}</tbody></table>${sn.pozn ? `<p>${esc(sn.pozn).replace(/\n/g, '<br>')}</p>` : ''}`); },
  stDenik() { if (!S.vyplneno(sn)) return Dialog.info('Nejdřív napište aspoň kousek přepisu.'); const url = /https?:\/\/\S+/.exec(sn.zdroj); kit.formHledani({ druh: sn.druh, prepis: S.prepis(sn, true), vysledek: 'nalezeno', od: sn.rok.length === 4 ? sn.rok : '', do: sn.rok.length === 4 ? sn.rok : '', url: url ? url[0] : '', pozn: [url ? '' : sn.zdroj, `Pracovní stůl: ${sn.nazev}`].filter(Boolean).join('\n'), kdy: kit.dnes() }); },
  async stZmensit() {
    const s = S.zmensi(sn, 2200); if (s === sn) return Dialog.info('Snímek už je malý, zmenšení by nic neušetřilo.'); if (!await Dialog.potvrd(`Zmenšit snímek z ${sn.w} × ${sn.h} na ${s.w} × ${s.h} bodů? Drobné písmo může být hůř čitelné a zpátky to nejde. Přepis i označená místa zůstanou.`)) return;
    const c = novePlatno(s.w, s.h), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, s.w, s.h); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, s.w, s.h); const b = await doBlobu(c, 'image/jpeg', 0.85), o = await createImageBitmap(b); bmp.close(); bmp = o; blob = b; obrUlozen = false; nahled = udelejNahled(s, o); s.bajtu = b.size; zpet = []; znovu = []; prijmi(s); poh = null; sam = true; await uloz(); stulHtml();
  },
  stZnovu: uloz,
  async stJiny() {
    if (stav === 'ceka') await uloz(); let s = []; try { s = await uloziste.seznam(); } catch (e) { return Dialog.chyba('Prohlížeč úložiště snímků nedovolil otevřít.'); }
    const celkem = s.reduce((a, x) => a + (x.snimek.bajtu || 0), 0), d = kit.okno(`<div class="telo"><h2>Moje snímky</h2>${s.length ? `<p class="tise">${M.sklon(s.length, 'snímek', 'snímky', 'snímků')}, ${S.velikost(celkem)}. Leží jen v tomto prohlížeči; důležité si uložte i do souboru.</p><ul class="nalez">${s.map(x => `<li data-s="${esc(x.id)}"><div class="radek" style="flex-wrap:nowrap;min-width:0"><img class="nahled" src="${/^data:image\/jpeg;base64,/.test(x.nahled || '') ? x.nahled : ''}" alt=""><div class="txt2" style="min-width:0"><b>${esc(x.snimek.nazev)}</b>${sn && x.id === sn.id ? ' <span class="stav ok">otevřený</span>' : ''}<small>${S.vyplneno(x.snimek)} z ${M.sklon(x.snimek.pole.length, 'pole', 'polí', 'polí')} přepsáno, ${S.velikost(x.snimek.bajtu || 0)}</small></div></div><div class="akce"><button class="btn mini" data-ot>Otevřít</button><button class="btn mini zrus" data-sm>Smazat</button></div></li>`).join('')}</ul>` : '<p>Zatím tu nic není.</p>'}<div class="pata"><button class="btn hlavni" data-akce="stPridat" data-zavri>Přidat snímek…</button><button class="btn" data-zavri>Zavřít</button></div></div>`);
    d.addEventListener('click', async e => {
      const l = e.target.closest('[data-s]'); if (!l) return; const i = l.dataset.s;
      if (e.target.closest('[data-ot]')) { d.close(); if (sn && sn.id === i) return; try { if (!await zUloziste(i)) return; } catch (x) { Dialog.chyba('Snímek se nepodařilo otevřít.'); } }
      else if (e.target.closest('[data-sm]')) { const x = s.find(y => y.id === i); if (!await Dialog.potvrd(`Smazat snímek „${x.snimek.nazev}“ i s přepisem? Tohle vrátit nejde.`)) return; await uloziste.smaz(i); l.remove(); if (sn && sn.id === i) { zavri(); prazdny(); } else if (stav === 'plno') uloz(); }
    });
  },
  async stSmaz() { if (!await Dialog.potvrd(`Smazat snímek „${sn.nazev}“ i s přepisem? Tohle vrátit nejde.`)) return; const i = sn.id; zavri(); try { await uloziste.smaz(i); } catch (e) { /* nebyl uložený */ } Dialog.info('Snímek smazán.'); stul(); },
};
function zavri() { clearTimeout(casovac); if (bmp) bmp.close(); sn = bmp = blob = null; stav = ''; zpet = []; znovu = []; akt = ''; cil = null; kit.nast.snimek = ''; kit.ulozNast(); kit.tlacitka(); }

/* ---------- pro trénink čtení: přepsaná místa ze všech snímků ---------- */
async function vyrezy() { if (stav === 'ceka') await uloz(); let s = []; try { s = await uloziste.seznam(); } catch (e) { /* bez úložiště jen otevřený snímek */ } const v = s.map(x => (sn && x.id === sn.id ? sn : x.snimek)); if (sn && !v.includes(sn)) v.push(sn); return v.flatMap(x => x.pole.filter(p => p.r && p.text.trim().length > 1).map(p => ({ id: `m:${x.id}:${p.id}`, text: p.text.trim(), cs: '', jazyk: '', snimek: x.id, r: p.r }))); }
async function vyrez(u) { if (sn && u.snimek === sn.id) return vykresli(sn, bmp, u.r, 1100).toDataURL('image/jpeg', 0.85); const m = await uloziste.meta(u.snimek), x = await uloziste.obr(u.snimek), s = S.normalizuj(m.snimek), { o } = await dekoduj(new Blob([x.data], { type: x.typ })); try { return vykresli(s, o, u.r, 1100).toDataURL('image/jpeg', 0.85); } finally { o.close(); } }
window.MATRIKY_STUL_UI = { vyrezy, vyrez, uloziste, zSoubor, uloz, get snimek() { return sn; }, get pohled() { return poh; }, get stav() { return stav; } };
return { stul, akce };
});
