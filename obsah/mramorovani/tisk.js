/* ============================================================
   mramorovani/tisk.js – výstupy: PNG libovolné velikosti proudem, dlaždice, předsádka (PDF, tisk), obálka
   Každý výstup projde celý postup znovu v cílovém rozlišení. Nic se nezvětšuje.
   ============================================================ */
(function () {
  'use strict';
  const M = window.MRAMOR, K = window.MRAMOR_KRESLENI, R = window.MRAMOR_RECEPTY, U = window.MRAMOR_UI, { $, T, cis } = U;
  const stahni = (blob, jmeno) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = jmeno; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); U.posledni = { jmeno, blob }; };
  const soubJmeno = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'mramorovani';
  const jmeno = (pripona, dal) => soubJmeno(T(U.p.nazev)) + (dal ? '-' + dal : '') + '.' + pripona;

  /* ---------- PNG po řádcích ---------- */
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (d, c) => { c = c === undefined ? 0xFFFFFFFF : c; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return c; };
  function kus(typ, data) { const v = new Uint8Array(12 + data.length), dv = new DataView(v.buffer); dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) v[4 + i] = typ.charCodeAt(i); v.set(data, 8); dv.setUint32(8 + data.length, (crc(v.subarray(4, 8 + data.length)) ^ 0xFFFFFFFF) >>> 0); return v; }
  function ihdr(w, h) { const d = new Uint8Array(13), v = new DataView(d.buffer); v.setUint32(0, w); v.setUint32(4, h); d[8] = 8; d[9] = 2; return kus('IHDR', d); }
  function phys(mmx, mmy) { const d = new Uint8Array(9), v = new DataView(d.buffer); v.setUint32(0, Math.round(1000 / mmx)); v.setUint32(4, Math.round(1000 / mmy)); d[8] = 1; return kus('pHYs', d); }

  /* o = {x0, y0, mm, mmy?, w, h, ss}; prubeh(0…1); vrací Blob, nebo null při zrušení */
  async function png(projekt, o, prubeh, rizeni) {
    const { w, h } = o, sc = K.scena(projekt), t0 = performance.now();
    if (typeof CompressionStream === 'undefined') { const c = await platnoZ(projekt, o, prubeh, rizeni); return c && new Promise(r => c.toBlob(r, 'image/png')); }
    const cs = new CompressionStream('deflate'), pis = cs.writable.getWriter(), casti = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ihdr(w, h), phys(o.mm, o.mmy || o.mm), kus('sRGB', new Uint8Array([0]))];
    const cteni = (async () => { const r = cs.readable.getReader(); for (;;) { const { value, done } = await r.read(); if (done) break; casti.push(kus('IDAT', value)); } })();
    const ceka = new Map(); let dalsi = 0, hotovo = 0, retez = Promise.resolve();
    const pas = Math.max(8, Math.min(128, Math.round(2.4e5 / (w * o.ss * o.ss))));
    const pr = K.vykresli(sc, o, (d, y, hh) => {
      const v = new Uint8Array((3 * w + 1) * hh);          // filtr Sub: v ploškách barev komprimuje nejlíp
      for (let j = 0, q = 0, s = 0; j < hh; j++) { v[q++] = 1; let a = 0, b = 0, c = 0; for (let i = 0; i < w; i++, s += 4) { const r = d[s], g = d[s + 1], m = d[s + 2]; v[q++] = r - a; v[q++] = g - b; v[q++] = m - c; a = r; b = g; c = m; } }
      ceka.set(y, [v, hh]); while (ceka.has(dalsi)) { const [u, n] = ceka.get(dalsi); ceka.delete(dalsi); dalsi += n; retez = retez.then(() => pis.write(u)); } hotovo += hh; prubeh && prubeh(hotovo / h, performance.now() - t0);
    }, { pas, poradi: true });
    if (rizeni) rizeni.zrus = () => pr.zrus(); const ok = await pr.slib; await retez; if (ok === false) { pis.abort().catch(() => {}); cteni.catch(() => {}); return null; }
    await pis.close(); await cteni; casti.push(kus('IEND', new Uint8Array(0))); return new Blob(casti, { type: 'image/png' });
  }
  async function platnoZ(projekt, o, prubeh, rizeni) {     // do plátna (PDF, JPG); otoc = 90°
    const { w, h } = o, c = U.platno(w, h), x = c.getContext('2d'); let jde = !!x; try { x.fillRect(w - 1, h - 1, 1, 1); jde = !!x.getImageData(w - 1, h - 1, 1, 1).data[3]; } catch (e) { jde = false; } if (!jde) throw new Error(T('Tak velký obrázek prohlížeč neudělá. Zvolte nižší rozlišení.')); let hotovo = 0; const t0 = performance.now();      // příliš velké plátno zůstane prázdné nebo selže beze slova, proto zkušební bod ještě před výpočtem
    const pr = K.vykresli(K.scena(projekt), o, (d, y, hh) => { x.putImageData(new ImageData(d, w, hh), 0, y); hotovo += hh; prubeh && prubeh(hotovo / h, performance.now() - t0); }, { poradi: true }); if (rizeni) rizeni.zrus = () => pr.zrus();
    if (await pr.slib === false) return null; if (!o.otoc) return c;
    const q = U.platno(h, w), z = q.getContext('2d'); z.translate(h, 0); z.rotate(Math.PI / 2); z.drawImage(c, 0, 0); c.width = 1; return q;
  }
  const NEJ_PLATNO = 1.2e8;                       // víc bodů některé prohlížeče do jednoho plátna nedají a paměť by nestačila
  /* ZIP bez komprese (PNG už stlačené je): [[jméno, Uint8Array]] */
  function zip(f) {
    const c = [], stred = []; let kde = 0; const te = new TextEncoder(), dt = new Date(), cas = dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1, den = Math.max(0, dt.getFullYear() - 1980) << 9 | (dt.getMonth() + 1) << 5 | dt.getDate();
    for (const [j, d] of f) { const n = te.encode(j), k = (crc(d) ^ 0xFFFFFFFF) >>> 0, h = new DataView(new ArrayBuffer(30)), s = new DataView(new ArrayBuffer(46)); h.setUint32(0, 0x04034b50, true); [20, 0x800, 0, cas, den].forEach((x, i) => { h.setUint16(4 + 2 * i, x, true); s.setUint16(6 + 2 * i, x, true); }); s.setUint32(0, 0x02014b50, true); s.setUint16(4, 20, true); for (const [v, o] of [[h, 14], [s, 16]]) { v.setUint32(o, k, true); v.setUint32(o + 4, d.length, true); v.setUint32(o + 8, d.length, true); v.setUint16(o + 12, n.length, true); } s.setUint32(42, kde, true); c.push(new Uint8Array(h.buffer), n, d); stred.push(new Uint8Array(s.buffer), n); kde += 30 + n.length + d.length; }
    const vel = stred.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, f.length, true); e.setUint16(10, f.length, true); e.setUint32(12, vel, true); e.setUint32(16, kde, true); return new Blob([...c, ...stred, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }
  /* tisk vlastního obsahu ze skrytého rámu */
  function tiskni(nazev, strana, styl, telo) {
    const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
    f.srcdoc = `<!DOCTYPE html><meta charset="utf-8"><title>${U.esc(nazev)}</title><style>@page{size:${strana};margin:0}html,body{margin:0;background:#fff;color:#000}${styl}</style>${telo}`; U.posledniTisk = f.srcdoc;
    f.onload = async () => { try { await Promise.all([...f.contentDocument.images].map(i => i.decode())); } catch (e) { /* vytiskne se i tak */ } f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 120000); }; document.body.append(f);
  }

  /* výřez a × b mm ze středu archu; otoceny = vzor o 90° (počítá se přehozený, plátno se otočí) */
  function vyrez(p, a, b, dpi, ot, ss) { const A = ot ? b : a, B = ot ? a : b, mm = 25.4 / dpi, w = Math.round(A / mm), h = Math.round(B / mm); return { x0: (p.sirka - w * mm) / 2, y0: (p.vyska - h * mm) / 2, mm, w, h, ss: ss || 2, otoc: ot }; }
  const lepeOtocit = (p, a, b) => Math.min(p.sirka / a, p.vyska / b, 1) < Math.min(p.vyska / a, p.sirka / b, 1) - 0.01;

  /* společné ovládání průběhu */
  async function prace(pre, tlac, fn) {
    const i = $(pre + 'Prubeh'), z = $(pre + 'Zrus'), info = $(pre + 'Info'), riz = {}; U.zrusJemne(); U.stop(); i.hidden = z.hidden = false; tlac.forEach(t => { $(t).disabled = true; }); let konec = false; z.onclick = () => { konec = true; riz.zrus && riz.zrus(); }; riz.konec = () => konec;
    const pr = (f, ms) => { i.firstElementChild.style.width = (100 * f).toFixed(1) + '%'; if (ms > 1500 && f > 0.03) info.textContent = T('Zbývá asi {s} s', { s: Math.ceil(ms / f * (1 - f) / 1000) }); };
    try { const r = await fn(pr, riz); if (r === null || konec) Dialog.info(T('Zrušeno.')); } catch (e) { console.error(e); Dialog.chyba(T('Nepovedlo se: {chyba}', { chyba: e.message })); }
    i.hidden = z.hidden = true; i.firstElementChild.style.width = 0; tlac.forEach(t => { $(t).disabled = false; }); U['info_' + pre] && U['info_' + pre](); U.jemne(50);
  }

  /* ---------- PNG a dlaždice ---------- */
  function rozmerObr(q, d) { const p = q || U.p, dpi = d || +$('obDpi').value, mm = 25.4 / dpi, ss = dpi <= 100 ? 4 : dpi <= 150 ? 3 : 2, w = Math.round(p.sirka / mm), h = Math.round(p.vyska / mm); return p.dlazdice ? { x0: 0, y0: 0, mm: p.sirka / w, mmy: p.vyska / h, w, h, ss } : { x0: 0, y0: 0, mm, w, h, ss }; }
  U.info_ob = () => { const o = rozmerObr(), p = U.p; $('hObraz').textContent = p.dlazdice ? '▦ Bezešvá dlaždice PNG' : '🖼️ Obrázek PNG'; const s = U.mereni.vzorek ? o.w * o.h * o.ss * o.ss * U.mereni.vzorek / 1000 : 0; $('obInfo').textContent = T('{w} × {h} bodů ({mpx} Mpx) pro {a} × {b} mm.', { w: cis(o.w, 0), h: cis(o.h, 0), mpx: cis(o.w * o.h / 1e6), a: cis(p.sirka), b: cis(p.vyska) }) + (s > 4 ? ' ' + T('Výpočet potrvá asi {s} s.', { s: Math.ceil(s) }) : ''); };
  $('obDpi').onchange = U.info_ob;
  $('obUloz').onclick = () => prace('ob', ['obUloz', 'obDpi'], async (pr, riz) => { const b = await png(U.p, rozmerObr(), pr, riz); if (b) { stahni(b, jmeno('png', (U.p.dlazdice ? 'dlazdice-' : '') + $('obDpi').value + 'dpi')); $('dObraz').close(); } return b; });

  /* ---------- předsádka: dvojlist = dva listy vedle sebe, uprostřed přehyb ---------- */
  const KNIHY = [['a5', 'A5 (148 × 210 mm)', 148, 210], ['b6', 'B6 (125 × 176 mm)', 125, 176], ['f1320', '13 × 20 cm', 130, 200], ['b5', 'B5 (176 × 250 mm)', 176, 250], ['a4', 'A4 (210 × 297 mm)', 210, 297], ['a6', 'A6 (105 × 148 mm)', 105, 148]];
  $('prFormat').innerHTML = KNIHY.map(k => `<option value="${k[0]}">${k[1]}</option>`).join('') + '<option value="">vlastní</option>';
  const PAPIRY = { a4: [297, 210], a3: [420, 297], a2: [594, 420] };
  function predsadka() {
    const s = M.mez(+$('prS').value || 148, 40, 420), v = M.mez(+$('prV').value || 210, 40, 594), sp = M.mez(+$('prSpad').value || 0, 0, 10), zn = $('prZnacky').checked, a = 2 * s + 2 * sp, b = v + 2 * sp, okraj = zn ? 9 : 0, pa = PAPIRY[$('prPapir').value], W = pa ? pa[0] : a + 2 * okraj, H = pa ? pa[1] : b + 2 * okraj;
    return { s, v, sp, a, b, zn, W, H, x: (W - a) / 2, y: (H - b) / 2, vejde: 2 * s <= W + 0.01 && v <= H + 0.01, znVejde: (W - a) / 2 >= 5 && (H - b) / 2 >= 5, ot: $('prOtoc').checked };
  }
  let nahledCislo = 0, casN = 0;
  function projektPred(i) { if (!i) return U.p; const p = JSON.parse(JSON.stringify(U.p)); p.seed = (p.seed + 1) >>> 0; return p; }
  U.info_pr = () => {
    const q = predsadka(), p = U.p, A = q.ot ? q.b : q.a, B = q.ot ? q.a : q.b; const t = [T('Dvojlist {a} × {b} mm, se spadávkou {c} × {d} mm.', { a: cis(2 * q.s), b: cis(q.v), c: cis(q.a), d: cis(q.b) })];
    if (!q.vejde) t.push(T('Na tento papír se dvojlist nevejde.')); else if (q.zn && !q.znVejde) t.push(T('Pro ořezové značky není na papíru místo, vynechají se.'));
    if (A > p.sirka + 0.5 || B > p.vyska + 0.5) t.push(T('Dvojlist je větší než váš arch {a} × {b} mm. Vzor plynule pokračuje i za jeho okrajem, jen kapky nakreslené rukou tam nebudou.', { a: cis(p.sirka), b: cis(p.vyska) }));
    const moc = q.a * q.b * (+$('prDpi').value / 25.4) ** 2 > NEJ_PLATNO; if (moc) t.push(T('Tak velký obrázek prohlížeč neudělá. Zvolte nižší rozlišení.'));
    $('prInfo').textContent = t.join(' '); $('prPdf').disabled = $('prTisk').disabled = !q.vejde || moc; clearTimeout(casN); casN = setTimeout(nahledPred, 80);
  };
  async function nahledPred() {
    const q = predsadka(), ja = ++nahledCislo, dv = $('prDve').checked ? 2 : 1, m = Math.max(q.W / 620, q.H / 420), c = $('prNahled'), gap = 14, hs = dv === 2 && q.W > q.H * 0.9; const w = Math.round(q.W / m), h = Math.round(q.H / m), sl = [];
    for (let i = 0; i < dv; i++) { const o = vyrez(U.p, q.a, q.b, 25.4 / m, q.ot, 2); sl.push(platnoZ(projektPred(i), o)); }
    const k = await Promise.all(sl); if (ja !== nahledCislo) return; c.width = hs ? w : w * dv + gap * (dv - 1); c.height = hs ? h * dv + gap * (dv - 1) : h; const x = c.getContext('2d');
    k.forEach((obr, i) => { x.save(); x.translate(hs ? 0 : i * (w + gap), hs ? i * (h + gap) : 0); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.drawImage(obr, q.x / m, q.y / m, q.a / m, q.b / m); x.strokeStyle = 'rgba(255,255,255,.9)'; x.setLineDash([5, 4]); x.strokeRect((q.x + q.sp) / m, (q.y + q.sp) / m, 2 * q.s / m, q.v / m); x.beginPath(); x.moveTo(w / 2, q.y / m); x.lineTo(w / 2, (q.y + q.b) / m); x.stroke(); x.setLineDash([]); if (q.zn && q.znVejde) { x.strokeStyle = '#000'; x.lineWidth = 1; znacky(q, (a, b, cc, d) => { x.beginPath(); x.moveTo(a / m, b / m); x.lineTo(cc / m, d / m); x.stroke(); }); } x.restore(); });
  }
  function znacky(q, cara) { const X0 = q.x + q.sp, X1 = X0 + 2 * q.s, Y0 = q.y + q.sp, Y1 = Y0 + q.v, d0 = q.sp + 1, d1 = q.sp + 5, S = (X0 + X1) / 2; for (const x of [X0, X1]) { cara(x, Y0 - d1, x, Y0 - d0); cara(x, Y1 + d0, x, Y1 + d1); } for (const y of [Y0, Y1]) { cara(X0 - d1, y, X0 - d0, y); cara(X1 + d0, y, X1 + d1, y); } for (const z of [-1, 1]) for (let i = 0; i < 3; i++) { const y = z < 0 ? Y0 - d1 + i * 1.6 : Y1 + d0 + i * 1.6; cara(S, y, S, y + 0.8); } }
  async function listy(pr, riz) {
    const q = predsadka(), n = $('prDve').checked ? 2 : 1, dpi = +$('prDpi').value, v = [];
    for (let i = 0; i < n; i++) { const c = await platnoZ(projektPred(i), vyrez(U.p, q.a, q.b, dpi, q.ot), (f, ms) => pr((i + f) / n, ms * (i + f) / (f || 1)), riz); if (!c || riz.konec()) return null; const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.94)); if (!b) throw new Error(T('Tak velký obrázek prohlížeč neudělá. Zvolte nižší rozlišení.')); v.push(await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); })); c.width = 1; }
    return { q, v };
  }
  const skript = src => new Promise((ok, zle) => { if (window.jspdf) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => zle(new Error(T('Knihovna PDF se nenačetla.'))); document.head.append(s); });
  $('prPdf').onclick = () => prace('pr', ['prPdf', 'prTisk'], async (pr, riz) => {
    await skript('lib/jspdf.umd.min.js'); const l = await listy(pr, riz); if (!l) return null; const { q, v } = l, sm = q.W >= q.H ? 'landscape' : 'portrait', d = new window.jspdf.jsPDF({ unit: 'mm', format: [q.W, q.H], orientation: sm, compress: true });
    d.setProperties({ title: T(U.p.nazev || 'Mramorovaný papír') });
    v.forEach((o, i) => { if (i) d.addPage([q.W, q.H], sm); d.addImage(o, 'JPEG', q.x, q.y, q.a, q.b, 'l' + i, 'NONE'); if (q.zn && q.znVejde) { d.setLineWidth(0.1); znacky(q, (a, b, c, e) => d.line(a, b, c, e)); } });
    stahni(d.output('blob'), jmeno('pdf', 'predsadka')); return l;
  });
  $('prTisk').onclick = () => prace('pr', ['prPdf', 'prTisk'], async (pr, riz) => {
    const l = await listy(pr, riz); if (!l) return null; const { q, v } = l; let zn = ''; if (q.zn && q.znVejde) znacky(q, (a, b, c, d) => { zn += `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`; });
    const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
    f.srcdoc = `<!DOCTYPE html><meta charset="utf-8"><title>${U.esc(T(U.p.nazev))}</title><style>@page{size:${q.W}mm ${q.H}mm;margin:0}html,body{margin:0}div{position:relative;width:${q.W}mm;height:${q.H}mm;overflow:hidden;break-after:page}div:last-child{break-after:auto}img{position:absolute;left:${q.x}mm;top:${q.y}mm;width:${q.a}mm;height:${q.b}mm}svg{position:absolute;inset:0;width:100%;height:100%;stroke:#000;stroke-width:.1}</style>` + v.map(o => `<div><img src="${o}"><svg viewBox="0 0 ${q.W} ${q.H}">${zn}</svg></div>`).join('');
    U.posledniTisk = f.srcdoc; f.onload = async () => { try { await Promise.all([...f.contentDocument.images].map(i => i.decode())); } catch (e) { /* vytiskne se i tak */ } f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 120000); }; document.body.append(f); return l;
  });
  $('prFormat').onchange = e => { const k = KNIHY.find(x => x[0] === e.target.value); if (k) { $('prS').value = k[2]; $('prV').value = k[3]; const q = predsadka(); $('prOtoc').checked = lepeOtocit(U.p, q.a, q.b); } U.info_pr(); };
  for (const i of ['prS', 'prV']) $(i).oninput = () => { const k = KNIHY.find(x => x[2] === +$('prS').value && x[3] === +$('prV').value); $('prFormat').value = k ? k[0] : ''; U.info_pr(); };
  for (const i of ['prSpad', 'prPapir', 'prOtoc', 'prDve', 'prZnacky', 'prDpi']) $(i).onchange = () => U.info_pr();

  /* ---------- obálka: soubor návrhu, který Obálka knihy umí načíst ---------- */
  function obalka() { const s = M.mez(+$('oaS').value || 148, 50, 400), v = M.mez(+$('oaV').value || 210, 50, 500), st = M.mez(+$('oaStran').value || 240, 4, 2000), hr = st / 2 * 0.1 + 0.5, a = 2 * s + hr + 6, b = v + 6; let dpi = 300; while (a * b * (dpi / 25.4) ** 2 > 15.5e6) dpi -= 5; return { s, v, st, hr, a, b, dpi, ot: $('oaOtoc').checked }; }
  U.info_oa = () => { const o = obalka(); $('oaInfo').textContent = T('Arch obálky asi {a} × {b} mm, hřbet {h} mm, obrázek {dpi} DPI. Přesný hřbet podle papíru dopočítá Obálka knihy a obrázek se mu přizpůsobí.', { a: cis(o.a), b: cis(o.b), h: cis(o.hr), dpi: o.dpi }); };
  for (const i of ['oaS', 'oaV', 'oaStran', 'oaOtoc']) $(i).oninput = () => U.info_oa();
  async function jpgObalky(pr, riz) { const o = obalka(), c = await platnoZ(U.p, vyrez(U.p, o.a, o.b, o.dpi, o.ot), pr, riz); return c && { o, b: await new Promise(r => c.toBlob(r, 'image/jpeg', 0.93)) }; }
  $('oaJpg').onclick = () => prace('oa', ['oaUloz', 'oaJpg'], async (pr, riz) => { const r = await jpgObalky(pr, riz); if (r) stahni(r.b, jmeno('jpg', 'obalka')); return r; });
  $('oaUloz').onclick = () => prace('oa', ['oaUloz', 'oaJpg'], async (pr, riz) => {
    const r = await jpgObalky(pr, riz); if (!r) return null; const data = await new Promise(k => { const f = new FileReader(); f.onload = () => k(f.result); f.readAsDataURL(r.b); }), id = 'mramor_' + Date.now().toString(36), o = r.o, zn = KNIHY.find(k => k[2] === o.s && k[3] === o.v && ['a5', 'b6', 'f1320'].includes(k[0]));
    const navrh = { kniha: { format: zn ? zn[0] : 'vlastni', sirka: o.s, vyska: o.v, strany: o.st }, pozadi: { typ: 'barva', barva1: U.p.papir.barva, barva2: U.p.papir.barva, uhel: 0 }, obrArch: { id, zoom: 1, posX: 0, posY: 0, kryti: 100 } };
    stahni(new Blob([JSON.stringify({ format: 'obalka_knihy', verze: 1, nazev: T(U.p.nazev || 'Můj papír'), navrh, obrazky: { [id]: { nazev: T(U.p.nazev || 'Můj papír'), data } } })], { type: 'application/json' }), jmeno('json', 'obalka')); return r;
  });

  U.stahni = stahni; U.jmeno = jmeno; U.png = png; U.platnoZ = platnoZ; U.vyrez = vyrez; U.lepeOtocit = lepeOtocit; U.predsadka = predsadka; U.rozmerObr = rozmerObr; U.zip = zip; U.tiskni = tiskni; U.soubJmeno = soubJmeno; U.prace = prace; U.skript = skript;
  U.otevriPred = () => { const q0 = $('prS').value ? null : KNIHY[0]; if (q0) { $('prFormat').value = q0[0]; $('prS').value = q0[2]; $('prV').value = q0[3]; $('prSpad').value = 3; } const q = predsadka(); $('prOtoc').checked = lepeOtocit(U.p, q.a, q.b); U.info_pr(); };
  U.otevriObalku = () => { const o = obalka(); $('oaOtoc').checked = lepeOtocit(U.p, o.a, o.b); U.info_oa(); };
  void R;
})();
