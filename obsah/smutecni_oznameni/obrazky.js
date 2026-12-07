/* Generátor smutečních oznámení – obrázky.
   Úložiště v IndexedDB (fotka = data URL pod svým id), import souboru (zmenšení, rozpoznání průhlednosti),
   „upečení“ upraveného obrázku na plátně (ořez, otočení o 90°, zrcadlení, filtry, jas, kontrast,
   měkké okraje do tvaru) – všechno do bitmapy, protože html2canvas neumí CSS filter ani object-fit –
   a modální dialog ořezu s táhly. */
(function () {
'use strict';
const DB = 'webapp_smutecni_oznameni';

/* ---------- IndexedDB ---------- */
function otevri() {
  return new Promise((ok, chyba) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fotky');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => chyba(r.error);
  });
}
async function op(rezim, fn) {
  const db = await otevri();
  return new Promise((ok, chyba) => {
    let tx, r;
    try { tx = db.transaction('fotky', rezim); r = fn(tx.objectStore('fotky')); }
    catch (e) { db.close(); chyba(e); return; }
    tx.oncomplete = () => { db.close(); ok(r && r.result); };
    // plné úložiště (QuotaExceededError) transakci jen přeruší – bez onabort by slib nikdy neskončil
    tx.onerror = tx.onabort = () => { db.close(); chyba(tx.error || new Error('Transakce přerušena')); };
  });
}
const uloz = (id, url) => op('readwrite', st => st.put(url, id));
const nacti = id => op('readonly', st => st.get(id));
const klice = () => op('readonly', st => st.getAllKeys());
const smaz = id => { zapomen(id); return op('readwrite', st => st.delete(id)); };
/** uvolní z paměti dekódovaný obrázek, jeho otočené kopie i upečené verze */
function zapomen(id) {
  zdroje.delete(id);
  for (const k of [...otocene.keys()]) if (k.startsWith(id + '|')) otocene.delete(k);
  for (const k of [...peceno.keys()]) if (k.startsWith(id + '|')) { pecenoDelka -= peceno.get(k).length; peceno.delete(k); }
}

const obrazek = url => new Promise((ok, chyba) => { const i = new Image(); i.onload = () => ok(i); i.onerror = chyba; i.src = url; });

/* ---------- zdroje (načtené fotky) ---------- */
const zdroje = new Map();          // id → { img, url, w, h }
async function zdroj(id) {
  if (!id) return null;
  if (zdroje.has(id)) return zdroje.get(id);
  try {
    const url = await nacti(id);
    if (!url) return null;
    const img = await obrazek(url);
    const z = { img, url, w: img.naturalWidth, h: img.naturalHeight };
    zdroje.set(id, z);
    return z;
  } catch (e) { return null; }
}
const zdrojHned = id => zdroje.get(id) || null;

/** soubor nebo data URL → uložená fotka { id, alfa, w, h } */
async function importuj(vstup) {
  const url0 = typeof vstup === 'string' ? vstup
    : await new Promise((ok, chyba) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = chyba; r.readAsDataURL(vstup); });
  const img = await obrazek(url0);
  const max = 2000, s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, c.width, c.height);
  let alfa = false;
  try {
    const p = g.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < p.length; i += 16) if (p[i] < 250) { alfa = true; break; }
  } catch (e) { alfa = false; }
  let url;
  if (alfa) url = c.toDataURL('image/png');
  else {
    const c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height;
    const g2 = c2.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, c.width, c.height); g2.drawImage(c, 0, 0);
    url = c2.toDataURL('image/jpeg', 0.92);
  }
  const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await uloz(id, url);
  const im2 = await obrazek(url);
  zdroje.set(id, { img: im2, url, w: im2.naturalWidth, h: im2.naturalHeight });
  return { id, alfa, w: im2.naturalWidth, h: im2.naturalHeight };
}

/* ---------- úprava na plátně ---------- */
const otocene = new Map();
function otocenyZdroj(id, otoc) {
  const z = zdroje.get(id);
  if (!z) return null;
  otoc = ((+otoc || 0) % 360 + 360) % 360;
  if (!otoc) return { el: z.img, w: z.w, h: z.h };
  const k = id + '|' + otoc;
  if (otocene.has(k)) return otocene.get(k);
  const c = document.createElement('canvas'), bok = otoc === 90 || otoc === 270;
  c.width = bok ? z.h : z.w; c.height = bok ? z.w : z.h;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2); g.rotate(otoc * Math.PI / 180); g.drawImage(z.img, -z.w / 2, -z.h / 2);
  const v = { el: c, w: c.width, h: c.height };
  otocene.set(k, v);
  return v;
}
/** poměr výška/šířka výřezu v pixelech (null, když zdroj ještě není načtený) */
function pomer(id, o) {
  const s = otocenyZdroj(id, o.otoc);
  if (!s) return null;
  const r = o.orez || { x: 0, y: 0, w: 1, h: 1 };
  return (r.h * s.h) / Math.max(1e-6, r.w * s.w);
}
function cestaTvaru(g, tvar, x, y, w, h) {
  g.beginPath();
  if (tvar === 'oval' || tvar === 'kruh') g.ellipse(x + w / 2, y + h / 2, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2);
  else if (tvar === 'zaobleny') {
    const r = Math.min(w, h) * 0.08;
    if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  } else g.rect(x, y, w, h);
}
const peceno = new Map();
let pecenoDelka = 0;                // součet délek data URL v mezipaměti (PNG mají i několik MB)
/** o = { otoc, zrcadlo, orez, filtr, jas, kontrast, tvar, mekke, alfa }; vrací data URL nebo '' */
function upec(id, o, pxW) {
  const s = otocenyZdroj(id, o.otoc);
  if (!s) return '';
  const r = o.orez || { x: 0, y: 0, w: 1, h: 1 };
  const cw = Math.max(1, r.w * s.w), ch = Math.max(1, r.h * s.h);
  const outW = Math.round(Math.min(2400, Math.max(80, pxW || 800), cw * 1.05));
  const outH = Math.max(1, Math.round(outW * ch / cw));
  const mekke = Math.max(0, +o.mekke || 0);
  const klic = [id, o.otoc || 0, o.zrcadlo ? 1 : 0, r.x, r.y, r.w, r.h, o.filtr || '', o.jas || 0, o.kontrast || 0, mekke ? o.tvar : '', mekke, outW].join('|');
  if (peceno.has(klic)) return peceno.get(klic);
  const c = document.createElement('canvas'); c.width = outW; c.height = outH;
  const g = c.getContext('2d');
  g.save();
  if (o.zrcadlo) { g.translate(outW, 0); g.scale(-1, 1); }
  g.drawImage(s.el, r.x * s.w, r.y * s.h, cw, ch, 0, 0, outW, outH);
  g.restore();
  const jas = +o.jas || 0, kon = +o.kontrast || 0, filtr = o.filtr || 'zadny';
  if (jas || kon || filtr !== 'zadny') {
    const data = g.getImageData(0, 0, outW, outH), p = data.data;
    const C = kon * 128, f = (259 * (C + 255)) / (255 * (259 - C)), J = jas * 110;
    for (let i = 0; i < p.length; i += 4) {
      let R = p[i], G = p[i + 1], B = p[i + 2];
      if (filtr === 'cb' || filtr === 'vybledly') { const l = 0.299 * R + 0.587 * G + 0.114 * B; if (filtr === 'cb') R = G = B = l; else { R = (R + l) / 2 + 60; G = (G + l) / 2 + 60; B = (B + l) / 2 + 60; } }
      else if (filtr === 'sepie') { const r0 = R, g0 = G, b0 = B; R = 0.393 * r0 + 0.769 * g0 + 0.189 * b0; G = 0.349 * r0 + 0.686 * g0 + 0.168 * b0; B = 0.272 * r0 + 0.534 * g0 + 0.131 * b0; }
      R = f * (R + J - 128) + 128; G = f * (G + J - 128) + 128; B = f * (B + J - 128) + 128;
      p[i] = R < 0 ? 0 : R > 255 ? 255 : R; p[i + 1] = G < 0 ? 0 : G > 255 ? 255 : G; p[i + 2] = B < 0 ? 0 : B > 255 ? 255 : B;
    }
    g.putImageData(data, 0, 0);
  }
  if (mekke > 0) {
    // měkké okraje: maska ze soustředných tvarů (bez ctx.filter – ten Safari dlouho neuměl)
    const m = document.createElement('canvas'); m.width = outW; m.height = outH;
    const mg = m.getContext('2d'), F = mekke * Math.min(outW, outH) * 0.3, N = 18;
    mg.fillStyle = '#000';
    for (let i = 0; i < N; i++) {
      const vs = F * (1 - i / N);      // nejvnější vrstva je F/N od kraje – hrana tak začíná na nule
      mg.globalAlpha = 0.16;
      cestaTvaru(mg, o.tvar, vs, vs, outW - 2 * vs, outH - 2 * vs); mg.fill();
    }
    mg.globalAlpha = 1; cestaTvaru(mg, o.tvar, F, F, outW - 2 * F, outH - 2 * F); mg.fill();
    g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over';
  }
  const url = (o.alfa || mekke > 0) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92);
  peceno.set(klic, url); pecenoDelka += url.length;
  while (peceno.size > 1 && (peceno.size > 60 || pecenoDelka > 60e6)) {
    const k = peceno.keys().next().value;
    pecenoDelka -= peceno.get(k).length; peceno.delete(k);
  }
  return url;
}

/* ---------- dialog ořezu ---------- */
const POMERY = [['volny', 'Volný poměr', 0], ['3:4', 'Na výšku 3 : 4', 4 / 3], ['2:3', 'Na výšku 2 : 3', 3 / 2], ['1:1', 'Čtverec 1 : 1', 1],
  ['4:3', 'Na šířku 4 : 3', 3 / 4], ['3:2', 'Na šířku 3 : 2', 2 / 3], ['16:9', 'Na šířku 16 : 9', 9 / 16]];
let dlg = null;
function postavDialog() {
  const bg = document.createElement('div');
  bg.className = 'modal-bg orez-bg';
  bg.innerHTML = `<div class="modal orez-modal" role="dialog" aria-modal="true" aria-label="Oříznout a otočit obrázek">
    <h2>✂️ Oříznout a otočit</h2>
    <div class="orez-lista">
      <select class="tl" data-o="pomer" aria-label="Poměr stran"></select>
      <button type="button" class="tl" data-o="vlevo" title="Otočit doleva">⟲ 90°</button>
      <button type="button" class="tl" data-o="vpravo" title="Otočit doprava">⟳ 90°</button>
      <button type="button" class="tl" data-o="zrcadlo" title="Zrcadlit vodorovně">⇋ Zrcadlit</button>
      <button type="button" class="tl" data-o="cely" title="Vybrat celý obrázek">⛶ Celý</button>
    </div>
    <div class="orez-plocha"><canvas></canvas><div class="orez-ramec">
      ${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => `<i data-h="${h}"></i>`).join('')}</div></div>
    <div class="hint">Táhněte výřez nebo jeho úchyty. Mimo výřez je obrázek ztmavený.</div>
    <div class="orez-tlacitka"><button type="button" class="tl" data-o="zrusit">Zrušit</button><button type="button" class="tl hlavni-tl" data-o="pouzit">✓ Použít</button></div>
  </div>`;
  document.body.appendChild(bg);
  return bg;
}
function orezDialog(id, o, volby) {
  volby = volby || {};
  if (!dlg) dlg = postavDialog();
  const bg = dlg, cv = bg.querySelector('canvas'), ram = bg.querySelector('.orez-ramec'), sel = bg.querySelector('[data-o="pomer"]');
  const pomery = POMERY.slice();
  if (volby.pomerStrany) pomery.splice(1, 0, ['strana', 'Jako stránka oznámení', volby.pomerStrany]);
  if (volby.pomerTvaru) pomery.splice(1, 0, ['tvar', 'Podle tvaru', volby.pomerTvaru]);
  sel.innerHTML = pomery.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('');
  let otoc = ((+o.otoc || 0) % 360 + 360) % 360, zrc = !!o.zrcadlo;
  let r = Object.assign({ x: 0, y: 0, w: 1, h: 1 }, o.orez || {});
  if (zrc) r.x = 1 - r.x - r.w;                    // v dialogu se pracuje se zobrazeným (zrcadleným) obrázkem
  let pomer = 0, src = null, S = 1;
  sel.value = volby.vychoziPomer && pomery.some(p => p[0] === volby.vychoziPomer) ? volby.vychoziPomer : 'volny';
  const aktualniPomer = () => (pomery.find(p => p[0] === sel.value) || [0, 0, 0])[2];

  function kresli() {
    src = otocenyZdroj(id, otoc);
    if (!src) return;
    const maxW = Math.min(820, innerWidth - 70), maxH = Math.max(200, innerHeight * 0.58);
    S = Math.min(maxW / src.w, maxH / src.h, 1.5);
    cv.width = Math.round(src.w * S); cv.height = Math.round(src.h * S);
    const g = cv.getContext('2d');
    g.save(); if (zrc) { g.translate(cv.width, 0); g.scale(-1, 1); }
    g.drawImage(src.el, 0, 0, cv.width, cv.height); g.restore();
    rozmisti();
  }
  function rozmisti() {
    ram.style.left = (r.x * cv.width) + 'px'; ram.style.top = (r.y * cv.height) + 'px';
    ram.style.width = (r.w * cv.width) + 'px'; ram.style.height = (r.h * cv.height) + 'px';
    ram.classList.toggle('zamceno', !!pomer);
  }
  /** pomer = výška/šířka v pixelech; převede na zlomky obrázku a vycentruje do současného výřezu */
  function nastavPomer() {
    pomer = aktualniPomer();
    if (!pomer || !src) { rozmisti(); return; }
    const k = pomer * src.w / src.h;               // h/w ve zlomcích
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    let w = r.w, h = w * k;
    if (h > r.h) { h = r.h; w = h / k; }
    if (w < 0.15 && h < 0.15) { w = Math.min(1, 1 / k * 0.9); h = w * k; if (h > 1) { h = 1; w = h / k; } }
    r = omez({ x: cx - w / 2, y: cy - h / 2, w, h });
    rozmisti();
  }
  function omez(q) {
    q.w = Math.min(1, Math.max(0.03, q.w)); q.h = Math.min(1, Math.max(0.03, q.h));
    q.x = Math.min(1 - q.w, Math.max(0, q.x)); q.y = Math.min(1 - q.h, Math.max(0, q.y));
    return q;
  }
  let tah = null;
  ram.onpointerdown = e => {
    e.preventDefault();
    try { ram.setPointerCapture(e.pointerId); } catch (_) { /* syntetická událost */ }
    tah = { h: e.target.dataset.h || 'posun', x: e.clientX, y: e.clientY, r0: Object.assign({}, r) };
  };
  ram.onpointermove = e => {
    if (!tah) return;
    const dx = (e.clientX - tah.x) / cv.width, dy = (e.clientY - tah.y) / cv.height, a = tah.r0;
    if (tah.h === 'posun') { r = omez({ x: a.x + dx, y: a.y + dy, w: a.w, h: a.h }); rozmisti(); return; }
    const h = tah.h, kE = h.includes('e'), kW = h.includes('w'), kN = h.includes('n'), kS = h.includes('s');
    if (pomer && src) {
      const k = pomer * src.w / src.h;             // výška/šířka ve zlomcích obrázku
      const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
      let w;
      if ((kE || kW) && (kN || kS)) {              // roh: kotva v protějším rohu
        const nw = a.w + (kE ? dx : -dx), nh = a.h + (kS ? dy : -dy);
        w = Math.max(nw, nh / k);
        const maxW = Math.min(kE ? 1 - a.x : a.x + a.w, (kS ? 1 - a.y : a.y + a.h) / k);
        w = Math.max(0.03, Math.min(w, maxW));
        const hh = w * k;
        r = { x: kE ? a.x : a.x + a.w - w, y: kS ? a.y : a.y + a.h - hh, w, h: hh };
      } else if (kE || kW) {                       // bok: šířka po své ose, výška souměrně kolem středu
        w = a.w + (kE ? dx : -dx);
        w = Math.max(0.03, Math.min(w, kE ? 1 - a.x : a.x + a.w, 1 / k));
        const hh = w * k;
        r = { x: kE ? a.x : a.x + a.w - w, y: Math.min(1 - hh, Math.max(0, cy - hh / 2)), w, h: hh };
      } else {
        let hh = a.h + (kS ? dy : -dy);
        hh = Math.max(0.03, Math.min(hh, kS ? 1 - a.y : a.y + a.h, k));
        w = hh / k;
        r = { x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: kS ? a.y : a.y + a.h - hh, w, h: hh };
      }
      rozmisti();
      return;
    }
    let x0 = a.x, y0 = a.y, x1 = a.x + a.w, y1 = a.y + a.h;
    if (kW) x0 = Math.min(x1 - 0.03, Math.max(0, a.x + dx));
    if (kE) x1 = Math.max(x0 + 0.03, Math.min(1, a.x + a.w + dx));
    if (kN) y0 = Math.min(y1 - 0.03, Math.max(0, a.y + dy));
    if (kS) y1 = Math.max(y0 + 0.03, Math.min(1, a.y + a.h + dy));
    r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    rozmisti();
  };
  ram.onpointerup = ram.onpointercancel = () => { tah = null; };

  return new Promise(hotovo => {
    const konec = vysledek => { bg.classList.remove('zobraz'); bg.onclick = null; sel.onchange = null; removeEventListener('keydown', klav, true); hotovo(vysledek); };
    const klav = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); konec(null); return; }
      if (e.key !== 'Enter') return;
      // Enter na tlačítku dialogu patří tomu tlačítku (Zrušit, otočit…); jinde = Použít
      if (bg.contains(e.target) && (e.target.tagName === 'BUTTON' || e.target.tagName === 'SELECT')) return;
      e.preventDefault(); e.stopPropagation(); bg.querySelector('[data-o="pouzit"]').click();
    };
    addEventListener('keydown', klav, true);
    sel.onchange = nastavPomer;
    bg.onclick = e => {
      const b = e.target.closest('[data-o]');
      if (!b || b.tagName === 'SELECT') return;
      const a = b.dataset.o;
      if (a === 'zrusit') return konec(null);
      if (a === 'pouzit') {
        const v = Object.assign({}, r);
        if (zrc) v.x = 1 - v.x - v.w;
        const s = otocenyZdroj(id, otoc);
        return konec({ otoc, zrcadlo: zrc, orez: v, pomer: s ? (v.h * s.h) / (v.w * s.w) : 1, pomerVolba: sel.value });
      }
      // zobrazení = zrcadlo(otočení(zdroj)) – při zrcadlení se směr otáčení zdroje obrací
      if (a === 'vlevo' || a === 'vpravo') { otoc = (otoc + ((a === 'vpravo') !== zrc ? 90 : 270)) % 360; r = { x: 0, y: 0, w: 1, h: 1 }; kresli(); nastavPomer(); }
      if (a === 'zrcadlo') { zrc = !zrc; r.x = 1 - r.x - r.w; kresli(); }
      if (a === 'cely') { r = { x: 0, y: 0, w: 1, h: 1 }; nastavPomer(); }
    };
    bg.classList.add('zobraz');
    kresli();
    bg.querySelector('[data-o="pouzit"]').focus();
    pomer = aktualniPomer();
    if (pomer && volby.vychoziPomer) nastavPomer(); else rozmisti();
  });
}

window.OBRAZKY = { uloz, nacti, klice, smaz, zapomen, zdroj, zdrojHned, importuj, upec, pomer, otocenyZdroj, orezDialog, POMERY };
})();
