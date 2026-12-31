/* Malovaný les – dílna: tisk na plátno s náhledem na zdi, série obrazů do ZIPu a video vzniku malby. */
(function () {
'use strict';
const L = window.LES, U = window.LES_UI, { el, T, Malir, stahni, jmeno, novySeed } = U, $ = id => document.getElementById(id), KLIC = 'webapp_malovany_les_dilna';
const cis = v => String(v).replace('.', document.documentElement.lang === 'en' ? '.' : ',');
let ul = {}; try { ul = JSON.parse(localStorage.getItem(KLIC)) || {}; } catch (e) { /* výchozí */ }
const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(ul)); } catch (e) { /* plné úložiště nevadí */ } };
const cislo = (v, a, b, z) => Number.isFinite(+v) && v !== '' && v !== null ? L.mez(+v, a, b) : z;
const prepis = { image_png: 'png', image_jpeg: 'jpg', image_webp: 'webp' }, prip = b => prepis[b.type.replace('/', '_')] || 'png';

/* průběh práce v dialogu: tlačítko se změní na Zrušit */
function prace(d) {
  const r = d.querySelector('.postup'), t = r.querySelector('span'), c = r.querySelector('i'); let bezi = null;
  return {
    get bezi() { return !!bezi; }, zrus() { if (bezi) bezi.zruseno = true; if (bezi && bezi.zrusFn) bezi.zrusFn(); },
    async spust(fn) {
      if (bezi) return; const b = bezi = { zruseno: false }; r.hidden = false; c.style.width = '0'; t.textContent = T('Připravuji…'); d.querySelectorAll('[data-hotovit]').forEach(x => { x.disabled = true; });
      try { await fn(b, (podil, text) => { c.style.width = Math.round(podil * 100) + '%'; if (text) t.textContent = text; }); }
      catch (e) { if (!b.zruseno) Dialog.chyba(T('Uložení se nepovedlo:') + ' ' + (e && e.message || e)); }
      finally { bezi = null; r.hidden = true; d.querySelectorAll('[data-hotovit]').forEach(x => { x.disabled = false; }); }
    }
  };
}

// ── tisk na plátno ──────────────────────────────────────────
const ROZMERY = [[20, 30], [30, 40], [30, 45], [40, 60], [50, 70], [60, 90], [70, 100], [80, 120], [21, 29.7], [29.7, 42], [42, 59.4], [50, 50], [70, 70], [90, 30], [150, 60]];
const ZDI = ['#d9d4ca', '#f1efea', '#8fa39a', '#5d6b7a', '#c9a58a', '#3a3b40'];
const tisk = $('oknoTisk'), tiskPrace = prace(tisk), malirNahledu = new Malir(), malirTisku = new Malir();
let obraz = null, obrazKlic = '', tiskCas = 0;
const tk = () => ({ sir: cislo($('tSir').value, 5, 300, 50), vys: cislo($('tVys').value, 5, 300, 70), dpi: +$('tDpi').value, presah: cislo($('tPresah').value, 0, 8, 0), dily: +$('tDily').value, mezera: cislo($('tMezera').value, 0, 15, 3) });
function tiskStav(p) {      // obraz se přemaluje přesně na poměr plátna; tmavý okraj plátna by na hraně rámu vadil
  const s = L.klon(U.s), r = L.rozmery(s); if (Math.abs(r.W / r.H / (p.sir / p.vys) - 1) > .004) s.format = p.format; if (s.malba.ram === 'platno') s.malba.ram = 'nic'; return L.normalizuj(s);
}
function tiskZmena() {
  const z = tk(), p = L.tiskPlan(z), pom = Math.max(z.sir / z.vys, z.vys / z.sir); $('tMezeraR').hidden = z.dily < 2;
  document.querySelectorAll('#tRozmery .cip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.r === z.sir + 'x' + z.vys)));
  ul.tisk = { ...z, typ: $('tTyp').value, zed: ul.tisk && ul.tisk.zed }; uloz();
  const dobre = p && pom <= 4; document.querySelectorAll('#oknoTisk [data-hotovit]').forEach(b => { b.disabled = !dobre || tiskPrace.bezi; });
  if (!dobre) { $('tInfo').textContent = T(pom > 4 ? 'Poměr stran může být nejvýš 4 : 1.' : 'Díly by byly užší než 4 cm.'); return null; }
  const kw = p.kusy[0].w + 2 * p.b, kh = p.h + 2 * p.b, u = v => cis(+v.toFixed(1));
  $('tInfo').replaceChildren(...[`${p.dily > 1 ? p.dily + ' × ' : ''}${T('plátno')} ${u(p.kus)} × ${u(p.vys)} cm${p.presah ? `, ${T('s přesahem')} ${u(p.kus + 2 * p.presah)} × ${u(p.vys + 2 * p.presah)} cm` : ''}`, `${kw} × ${kh} px, ${p.dpi} DPI`, p.snizeno ? T('Rozlišení je snížené, aby se obraz vešel do paměti. Na plátno stačí 100–150 DPI.') : ''].filter(Boolean).map(t => el('div', { text: t })));
  return p;
}
async function tiskNahled() {
  const p = tiskZmena(); if (!p) return; kresliZed(p); const s = tiskStav(p), k = JSON.stringify(s); if (k === obrazKlic) return;
  clearTimeout(tiskCas); tiskCas = setTimeout(async () => {
    let m; try { m = await malirNahledu.maluj(s, { delsi: 900, detail: .7 }); } catch (e) { return Dialog.chyba(e.message); } if (!m) return;
    if (obraz && obraz.close) obraz.close(); obraz = m.bitmapa; obrazKlic = k; const q = L.tiskPlan(tk()); if (q) kresliZed(q);
  }, obraz ? 350 : 0);
}
function kresliZed(p) {     // zeď 260 cm vysoká, pohovka 210 cm; velké obrazy scénu oddálí
  const c = $('tZed'), W = c.width, H = c.height, x = c.getContext('2d'), sirka = Math.max(340, p.sir * 1.35), vyska = sirka * H / W, m = W / sirka, zem = H - 34 * m, zed = (ul.tisk && ul.tisk.zed) || ZDI[0];
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = zed; x.fillRect(0, 0, W, H); let g = x.createRadialGradient(W * .4, H * .2, 0, W * .4, H * .2, W * .8); g.addColorStop(0, 'rgba(255,250,235,.28)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#8a6a4c'; x.fillRect(0, zem, W, H - zem); x.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 1; i < 4; i++) x.fillRect(0, zem + (H - zem) * i / 4, W, 1.2); x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(0, zem - 8 * m, W, 8 * m);
  // pohovka
  const sx = W / 2 - 105 * m, sy = zem + 10 * m, ob = (a, b, w, h, r, f) => { x.fillStyle = f; x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };
  const horni = sy - 82 * m, stred = Math.max(p.vys / 2 * m + 12 * m, Math.min(horni - 16 * m - p.vys * m / 2, H - 34 * m - 145 * m)), X0 = W / 2 - p.sir * m / 2, Y0 = stred - p.vys * m / 2, kw = p.kus * m;
  p.kusy.forEach((k, i) => {
    const X = X0 + i * (p.kus + p.mezera) * m; x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 5 * m; x.shadowOffsetX = 2 * m; x.shadowOffsetY = 3 * m; x.fillStyle = '#777'; x.fillRect(X, Y0, kw, p.vys * m); x.restore();
    if (obraz) x.drawImage(obraz, k.x / p.w * obraz.width, 0, k.w / p.w * obraz.width, obraz.height, X, Y0, kw, p.vys * m); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.strokeRect(X + .5, Y0 + .5, kw - 1, p.vys * m - 1);
  });
  x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 9 * m; ob(sx, sy - 82 * m, 210 * m, 60 * m, 9 * m, '#59606b'); x.restore();
  ob(sx + 16 * m, sy - 76 * m, 87 * m, 44 * m, 7 * m, '#666e7a'); ob(sx + 107 * m, sy - 76 * m, 87 * m, 44 * m, 7 * m, '#666e7a'); ob(sx + 12 * m, sy - 42 * m, 186 * m, 24 * m, 6 * m, '#707987'); ob(sx - 4 * m, sy - 60 * m, 22 * m, 52 * m, 8 * m, '#515862'); ob(sx + 192 * m, sy - 60 * m, 22 * m, 52 * m, 8 * m, '#515862'); ob(sx + 10 * m, sy - 20 * m, 190 * m, 13 * m, 3 * m, '#4b515b');
  x.fillStyle = '#2c2420'; for (const a of [12, 190]) x.fillRect(sx + a * m, sy - 8 * m, 7 * m, 9 * m);
}
function tiskOtevri() {
  const v = ul.tisk || {}, r = L.rozmery(U.s), cm = L.pomerCm(U.s.format), nej = cm || ROZMERY.map(q => r.W > r.H && q[0] < q[1] ? [q[1], q[0]] : q).filter(q => q[0] * q[1] > 1700).sort((a, b) => Math.abs(Math.log(a[0] / a[1] * r.H / r.W)) - Math.abs(Math.log(b[0] / b[1] * r.H / r.W)))[0];
  $('tSir').value = nej[0]; $('tVys').value = nej[1]; $('tDpi').value = [100, 150, 200, 300].includes(v.dpi) ? v.dpi : 150; $('tPresah').value = v.presah ?? 0; $('tDily').value = v.dily >= 1 && v.dily <= 5 ? v.dily : 1; $('tMezera').value = v.mezera ?? 3; if (v.typ) $('tTyp').value = v.typ; if (!$('tTyp').value) $('tTyp').value = 'pdf';
  tisk.showModal(); tiskNahled();
}
$('tRozmery').append(...ROZMERY.map(([a, b]) => { const c = el('button', { className: 'cip', type: 'button', text: `${cis(a)} × ${cis(b)}`, onclick: () => { $('tSir').value = a; $('tVys').value = b; tiskNahled(); } }); c.dataset.r = a + 'x' + b; c.dataset.i18n = 'ne'; return c; }));
$('tZdi').append(...ZDI.map(z => el('button', { className: 'zed', type: 'button', style: `background:${z}`, title: 'Barva zdi', 'aria-label': T('Barva zdi') + ' ' + z, onclick: () => { ul.tisk = { ...ul.tisk, zed: z }; uloz(); const p = L.tiskPlan(tk()); if (p) kresliZed(p); } })));
for (const i of tisk.querySelectorAll('input,select')) i.addEventListener('input', tiskNahled);
$('tOtoc').onclick = () => { const a = $('tSir').value; $('tSir').value = $('tVys').value; $('tVys').value = a; tiskNahled(); };
async function tiskSoubory(zpr, b) {
  const p = L.tiskPlan(tk()), typ = $('tTyp').value, m = await malirTisku.maluj(tiskStav(p), { tisk: p, detail: 1, blob: typ === 'png' ? 'image/png' : 'image/jpeg', kvalita: .95, prubeh: u => { if (u.typ === 'prubeh') zpr(u.podil * .95, `${T('Maluji pro tisk')} ${p.w} × ${p.h} px`); else if (u.bitmapa) u.bitmapa.close(); } });
  if (!m || (b && b.zruseno)) return null; zpr(.97, T('Ukládám…'));
  const zaklad = `${jmeno()}_${p.format}cm`, sm = p.kus + 2 * p.presah, vm = p.vys + 2 * p.presah;
  if (typ === 'pdf') {
    if (!await U.knihovnaPdf()) return null; const or = sm > vm ? 'l' : 'p', d = new window.jspdf.jsPDF({ orientation: or, unit: 'mm', format: [sm * 10, vm * 10] });
    for (let i = 0; i < m.bloby.length; i++) { if (i) d.addPage([sm * 10, vm * 10], or); d.addImage(new Uint8Array(await m.bloby[i].arrayBuffer()), 'JPEG', 0, 0, sm * 10, vm * 10); }
    return { blob: d.output('blob'), jmeno: zaklad + '.pdf', p };
  }
  if (m.bloby.length === 1) return { blob: m.bloby[0], jmeno: `${zaklad}.${prip(m.bloby[0])}`, p };
  const f = []; for (let i = 0; i < m.bloby.length; i++) f.push({ jmeno: `${zaklad}_${i + 1}.${prip(m.bloby[i])}`, data: new Uint8Array(await m.bloby[i].arrayBuffer()) });
  return { blob: new Blob(L.zip(f), { type: 'application/zip' }), jmeno: zaklad + '.zip', p };
}
$('tUloz').onclick = () => tiskPrace.spust(async (b, zpr) => { b.zrusFn = () => malirTisku.zrus(); const v = await tiskSoubory(zpr, b); if (v) stahni(v.blob, v.jmeno); }).then(tiskZmena);

// ── série obrazů ────────────────────────────────────────────
const serie = $('oknoSerie'), seriePrace = prace(serie), malirSerie = new Malir();
function serieOtevri() { const v = ul.serie || {}; if (v.pocet) $('sPocet').value = v.pocet; if (v.px) $('sPx').value = v.px; if (v.typ) $('sTyp').value = v.typ; $('sVse').checked = !!v.vse; serie.showModal(); }
async function serieSoubory(o, zpr, b) {
  const f = [], arch = [], jm = [], stavy = []; let kde = null;
  for (let i = 0; i < o.pocet; i++) {
    const seed = novySeed(), s = o.vse ? { ...L.prekvap(seed, L.nahoda(seed + '|prekvap')), format: U.s.format } : { ...L.klon(U.s), seed }; if (o.vse) { s.malba.ram = U.s.malba.ram; s.malba.podpis = U.s.malba.podpis; }
    const m = await malirSerie.maluj(L.normalizuj(s), { delsi: o.px, detail: 1, blob: o.typ, kvalita: .93, prubeh: u => { if (u.typ === 'prubeh') zpr((i + u.podil) / o.pocet, `${T('Obraz')} ${i + 1} / ${o.pocet}`); else if (u.bitmapa) u.bitmapa.close(); } });
    if (!m || (b && b.zruseno)) return null;
    f.push({ jmeno: `${String(i + 1).padStart(2, '0')}_${seed.normalize('NFD').replace(/[^\w-]+/g, '')}.${prip(m.blob)}`, data: new Uint8Array(await m.blob.arrayBuffer()) }); stavy.push(s); jm.push(seed);
    const n = await createImageBitmap(m.blob, { resizeWidth: Math.round(m.w * 320 / Math.max(m.w, m.h)), resizeHeight: Math.round(m.h * 320 / Math.max(m.w, m.h)), resizeQuality: 'high' }); arch.push(n);
  }
  // přehledový arch se seedy, ať jde vybraný obraz znovu najít
  const sl = Math.ceil(Math.sqrt(arch.length * arch[0].height / arch[0].width)), bw = arch[0].width + 20, bh = arch[0].height + 44, c = el('canvas', { width: sl * bw + 20, height: Math.ceil(arch.length / sl) * bh + 20 }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.font = '16px sans-serif'; x.fillStyle = '#222'; x.textAlign = 'center';
  arch.forEach((n, i) => { const X = 20 + i % sl * bw, Y = 20 + Math.floor(i / sl) * bh; x.drawImage(n, X, Y); x.fillText(`${i + 1}. ${jm[i]}`, X + n.width / 2, Y + n.height + 22); n.close(); });
  kde = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); f.push({ jmeno: '00_prehled.jpg', data: new Uint8Array(await kde.arrayBuffer()) });
  stavy.forEach((s, i) => f.push({ jmeno: `nastaveni/${f[i].jmeno.replace(/\.\w+$/, '')}.json`, data: new TextEncoder().encode(JSON.stringify({ aplikace: 'malovany_les', stav: s }, null, 1)) }));
  return new Blob(L.zip(f), { type: 'application/zip' });
}
$('sUloz').onclick = () => seriePrace.spust(async (b, zpr) => { const o = { pocet: Math.round(cislo($('sPocet').value, 2, 40, 8)), px: +$('sPx').value, typ: $('sTyp').value, vse: $('sVse').checked }; $('sPocet').value = o.pocet; ul.serie = o; uloz(); b.zrusFn = () => malirSerie.zrus(); const v = await serieSoubory(o, zpr, b); if (v) stahni(v, `les_serie_${o.pocet}.zip`); });

// ── video vzniku malby ──────────────────────────────────────
const video = $('oknoVideo'), videoPrace = prace(video), malirVidea = new Malir(); let videoBlob = null;
const typVidea = () => window.MediaRecorder ? ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) : null;
function videoOtevri() { if (!typVidea() || !HTMLCanvasElement.prototype.captureStream) return Dialog.info(T('Tenhle prohlížeč video nahrávat neumí.')); $('vHotovo').hidden = true; video.showModal(); }
/* smyčka živého obrazu: délka je celistvý počet kol, konec navazuje na začátek */
async function videoZive(sek, delsi, zpr, b) {
  let [w, h] = L.pixely(U.s, delsi); w -= w % 2; h -= h % 2; const s = L.klon(U.s), c = el('canvas', { width: w, height: h }), x = c.getContext('2d');
  const m = await malirVidea.maluj(LES_ZIVE.podklad(s), { delsi, detail: 1, prubeh: u => { if (u.typ === 'prubeh') zpr(u.podil * .3, T('Maluji obraz…')); else if (u.bitmapa) u.bitmapa.close(); } }); if (!m || b.zruseno) return null;
  const Z = LES_ZIVE.vytvor(m.bitmapa, s, w, h), kol = Math.max(1, Math.round(sek / LES_ZIVE.KOLO)), typ = typVidea(), kusy = []; Z.kresli(x, 0);
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: typ, videoBitsPerSecond: 16e6 }), konec = new Promise((r, z) => { rec.onstop = r; rec.onerror = e => z(e.error || new Error('MediaRecorder')); }); rec.ondataavailable = e => { if (e.data.size) kusy.push(e.data); }; rec.start(500); const t0 = performance.now(); let n = 0;
  for (;;) { const t = (performance.now() - t0) / 1000; if (t >= sek || b.zruseno) break; Z.kresli(x, t / sek * kol % 1); n++; zpr(.3 + .7 * t / sek, T('Nahrávám video, nech kartu otevřenou…')); await new Promise(r => setTimeout(r, Math.max(4, 33 - ((performance.now() - t0) % 33)))); }
  rec.stop(); await konec; Z.znic(); return b.zruseno ? null : { blob: new Blob(kusy, { type: typ.split(';')[0] }), snimku: n };
}
async function videoVyrob(sek, delsi, zpr, b) {
  let [w, h] = L.pixely(U.s, delsi); w -= w % 2; h -= h % 2; const c = el('canvas', { width: w, height: h }), x = c.getContext('2d'), snimky = [], faze = [], sk = el('canvas', { width: w, height: h }), sx = sk.getContext('2d'); let rada = Promise.resolve();
  const uber = (bm, f) => { faze.push(f); rada = rada.then(async () => { sx.drawImage(bm, 0, 0, w, h); bm.close && bm.close(); snimky.push(await new Promise(r => sk.toBlob(r, 'image/jpeg', .94))); }); };
  const m = await malirVidea.maluj(L.klon(U.s), { delsi, detail: 1, snimky: 0, prubeh: u => { if (u.typ === 'snimek') uber(u.bitmapa, u.faze); else zpr(u.podil * .4, T('Maluji snímky…')); } }); if (!m || b.zruseno) return null;
  uber(m.bitmapa, 'hotovo'); await rada;
  const typ = typVidea(), kusy = [], rec = new MediaRecorder(c.captureStream(30), { mimeType: typ, videoBitsPerSecond: 14e6 }), konec = new Promise((r, z) => { rec.onstop = r; rec.onerror = e => z(e.error || new Error('MediaRecorder')); }); rec.ondataavailable = e => { if (e.data.size) kusy.push(e.data); };
  // čas podle dění: růst lesa dostane tři čtvrtiny, přemalba štětcem zbytek
  const n = snimky.length, prem = faze.map((f, i) => i > 0 && ['technika', 'dokonceni', 'hotovo'].includes(f)), np = prem.filter(Boolean).length, nr = n - 1 - np, cas = [0]; for (let i = 1; i < n; i++) cas.push(cas[i - 1] + (prem[i] ? (nr ? .26 : 1) / np : (np ? .74 : 1) / nr));
  const obr = new Map(), vem = async i => { if (!obr.has(i)) obr.set(i, await createImageBitmap(snimky[i])); for (const [k, v] of obr) if (k < i - 1) { v.close(); obr.delete(k); } return obr.get(i); };
  x.drawImage(await vem(0), 0, 0); await vem(Math.min(1, n - 1)); rec.start(500); let kde = 0; const t0 = performance.now(), drz = Math.min(3, sek * .22) * 1000, del = sek * 1000 - drz;
  for (;;) {      // časovač místo requestAnimationFrame, ten se na skryté kartě zastaví úplně
    const t = performance.now() - t0; if (t > sek * 1000 || b.zruseno) break; const c0 = Math.min(1, t / del) * cas[n - 1]; while (kde < n - 1 && cas[kde + 1] <= c0) kde++; const i = kde, p = i < n - 1 ? i + (c0 - cas[i]) / (cas[i + 1] - cas[i]) : i, a = await vem(i), d = i < n - 1 ? await vem(i + 1) : null;
    x.globalAlpha = 1; x.drawImage(a, 0, 0); if (d) { x.globalAlpha = p - i; x.drawImage(d, 0, 0); } zpr(.4 + .6 * t / sek / 1000, T('Nahrávám video, nech kartu otevřenou…')); await new Promise(r => setTimeout(r, 25));
  }
  rec.stop(); await konec; for (const v of obr.values()) v.close(); return b.zruseno ? null : { blob: new Blob(kusy, { type: typ.split(';')[0] }), snimku: n };
}
$('vNahraj').onclick = () => videoPrace.spust(async (b, zpr) => {
  $('vHotovo').hidden = true; b.zrusFn = () => malirVidea.zrus(); const v = await ($('vDruh').value === 'zive' ? videoZive : videoVyrob)(+$('vSek').value, +$('vPx').value, zpr, b); if (!v) return; videoBlob = v.blob; const e = $('vVideo'); if (e.src) URL.revokeObjectURL(e.src); e.src = URL.createObjectURL(v.blob); $('vHotovo').hidden = false; $('vVel').textContent = cis((v.blob.size / 1e6).toFixed(1)) + ' MB'; e.play().catch(() => 0);
});
$('vUloz').onclick = () => { if (videoBlob) stahni(videoBlob, jmeno() + ($('vDruh').value === 'zive' ? '_zivy' : '') + (videoBlob.type.includes('mp4') ? '.mp4' : '.webm')); };

// ── čtyři podoby lesa: roční období, nebo denní doba ──────────────────────────────────────
const rok = $('oknoRok'), rokPrace = prace(rok), malirRoku = new Malir(), malirRokuNahled = new Malir(); let rokBeh = 0; const rokSada = () => $('rDruh').value === 'doba' ? { sez: L.DOBY, fn: L.doba, jm: 'denni_doba' } : { sez: L.OBDOBI, fn: L.obdobi, jm: 'rocni_obdobi' };
async function rokOtevri() {
  const beh = ++rokBeh, zaklad = L.klon(U.s), S = rokSada(); if (!rok.open) rok.showModal();
  const kar = S.sez.map(([id, n]) => { const c = el('canvas', { width: 2, height: 2 }), b = el('button', { className: 'var rocni', type: 'button', title: T('Otevřít'), onclick: () => { rok.close(); U.nastav(S.fn(zaklad, id), true); } }, c); return [id, c, el('div', {}, b, el('span', { text: n }))]; }); $('rObrazy').replaceChildren(...kar.map(k => k[2]));
  for (const [id, c] of kar) { let m; try { m = await malirRokuNahled.maluj(S.fn(zaklad, id), { delsi: 620, detail: .7 }); } catch (e) { return Dialog.chyba(e.message); } if (!m || beh !== rokBeh) return; c.width = m.w; c.height = m.h; c.getContext('2d').drawImage(m.bitmapa, 0, 0); if (m.bitmapa.close) m.bitmapa.close(); }
}
async function rokSoubor(jak, px, zpr, b) {
  const zaklad = L.klon(U.s), S = rokSada(), [w, h] = L.pixely(zaklad, px), f = [], mez = Math.round(Math.max(w, h) * .03), sl = jak === 'pas' ? 4 : 2, rad = 4 / sl, c = jak === 'zip' ? null : el('canvas', { width: sl * w + (sl + 1) * mez, height: rad * h + (rad + 1) * mez }), x = c && c.getContext('2d'); if (x) { x.fillStyle = '#f7f5f0'; x.fillRect(0, 0, c.width, c.height); }
  for (let i = 0; i < 4; i++) {
    const m = await malirRoku.maluj(S.fn(zaklad, S.sez[i][0]), { delsi: px, detail: 1, blob: c ? undefined : 'image/jpeg', kvalita: .94, prubeh: u => { if (u.typ === 'prubeh') zpr((i + u.podil) / 4, `${T('Obraz')} ${i + 1} / 4`); else if (u.bitmapa) u.bitmapa.close(); } }); if (!m || (b && b.zruseno)) return null;
    if (c) { x.drawImage(m.bitmapa, mez + i % sl * (w + mez), mez + Math.floor(i / sl) * (h + mez)); if (m.bitmapa.close) m.bitmapa.close(); } else f.push({ jmeno: `${i + 1}_${S.sez[i][0]}.jpg`, data: new Uint8Array(await m.blob.arrayBuffer()) });
  }
  if (!c) return new Blob(L.zip(f), { type: 'application/zip' }); const o = await new Promise(r => c.toBlob(r, 'image/jpeg', .94)); if (!o) throw new Error(T('obraz je na tento prohlížeč moc velký')); return o;
}
$('rUloz').onclick = () => rokPrace.spust(async (b, zpr) => { b.zrusFn = () => malirRoku.zrus(); const jak = $('rJak').value, v = await rokSoubor(jak, +$('rPx').value, zpr, b); if (v) stahni(v, jmeno() + '_' + rokSada().jm + '.' + (jak === 'zip' ? 'zip' : 'jpg')); });
$('rDruh').onchange = rokOtevri;
rok.addEventListener('close', () => { rokBeh++; malirRokuNahled.zrus(); });

for (const [d, p] of [[rok, rokPrace], [tisk, tiskPrace], [serie, seriePrace], [video, videoPrace]]) { d.querySelector('[data-zrus]').onclick = () => p.zrus(); d.addEventListener('close', () => { p.zrus(); if (d === video) $('vVideo').pause(); }); }
window.LES_DILNA = { tisk: tiskOtevri, serie: serieOtevri, video: videoOtevri, rok: rokOtevri, _: { videoZive, rokSoubor, tiskSoubory, serieSoubory, videoVyrob, tk } };
})();
