/* Malovaný les – příprava pro tisk: rozvržení plátna na díly, zrcadlený přesah přes blind rám, rozlišení zapsané v souboru
   a zabalení víc souborů do ZIPu. Běží ve workeru, na stránce i v node. */
(function (root) {
'use strict';
const L = root.LES, MEZ_MPX = 60;
/* z = { sir, vys: cm celé sestavy včetně mezer, dpi, presah: cm na každé straně, dily, mezera: cm }
   → plátno w × h px, kusy [{ x, w }], b = přesah px, dpi skutečné (velké formáty se sníží, ať se vejdou do paměti) */
function tiskPlan(z) {
  const cm = 2.54, dily = Math.max(1, Math.min(6, Math.round(z.dily || 1))), mezera = dily > 1 ? Math.max(0, z.mezera || 0) : 0, presah = Math.max(0, z.presah || 0);
  const kus = (z.sir - mezera * (dily - 1)) / dily; if (!(kus >= 4) || !(z.vys >= 4)) return null;
  let dpi = z.dpi; const mpx = () => (z.sir / cm * dpi) * (z.vys / cm * dpi) / 1e6; if (mpx() > MEZ_MPX) dpi = Math.floor(dpi * Math.sqrt(MEZ_MPX / mpx()));
  const p = v => Math.round(v / cm * dpi), w = p(z.sir), h = p(z.vys), kw = p(kus);
  const kusy = Array.from({ length: dily }, (_, i) => ({ x: Math.min(w - kw, p(i * (kus + mezera))), w: kw }));
  return { w, h, dpi, snizeno: dpi < z.dpi, kusy, b: Math.min(p(presah), kw, h), kus, vys: z.vys, sir: z.sir, presah, mezera, dily, format: `${+z.sir.toFixed(1)}x${+z.vys.toFixed(1)}` };
}
/* vyřízne díl a dokola přidá zrcadlený okraj na ohnutí */
function vyrizni(c, k, h, b) {
  const o = L.novePlatno(k.w + 2 * b, h + 2 * b), x = o.getContext('2d');
  for (const [i, zx] of [[0, 1], [-1, -1], [1, -1]]) for (const [j, zy] of [[0, 1], [-1, -1], [1, -1]]) {
    if (!b && (i || j)) continue;
    const w = i ? b : k.w, v = j ? b : h, sx = k.x + (i > 0 ? k.w - b : 0), sy = j > 0 ? h - b : 0, dx = i < 0 ? 0 : i ? b + k.w : b, dy = j < 0 ? 0 : j ? b + h : b;
    x.setTransform(zx, 0, 0, zy, zx < 0 ? dx + w : dx, zy < 0 ? dy + v : dy); x.drawImage(c, sx, sy, w, v, 0, 0, w, v);
  }
  return o;
}
let crcT = null;
function crc(d, od, po) { if (!crcT) { crcT = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[i] = c; } } let c = 0xffffffff; for (let i = od || 0; i < (po ?? d.length); i++) c = crcT[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/* zapíše do PNG / JPEG rozlišení, ať tiskárna i editor znají rozměr v cm */
function sDpi(d, dpi) {
  if (d[0] === 0x89 && d[1] === 0x50) {
    const b = new Uint8Array(21), v = new DataView(b.buffer), m = Math.round(dpi / .0254); v.setUint32(0, 9); b.set([112, 72, 89, 115], 4); v.setUint32(8, m); v.setUint32(12, m); b[16] = 1; v.setUint32(17, crc(b, 4, 17));
    let i = 33; const D = new DataView(d.buffer, d.byteOffset, d.length); let kon = 33;      // případný původní pHYs vynechat
    while (i < d.length) { const n = D.getUint32(i), t = String.fromCharCode(...d.subarray(i + 4, i + 8)); if (t === 'pHYs') { kon = i + 12 + n; break; } if (t === 'IDAT') { i = 33; break; } i += 12 + n; }
    const pred = kon > 33 ? d.subarray(0, i) : d.subarray(0, 33), za = kon > 33 ? d.subarray(kon) : d.subarray(33), o = new Uint8Array(pred.length + 21 + za.length); o.set(pred); o.set(b, pred.length); o.set(za, pred.length + 21); return o;
  }
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff && d[3] === 0xe0 && d[6] === 74) { const o = d.slice(), q = Math.round(dpi); o[13] = 1; o[14] = q >> 8; o[15] = q & 255; o[16] = q >> 8; o[17] = q & 255; return o; }
  return d;
}
/* ZIP bez komprese (obrázky už komprimované jsou): [{ jmeno, data: Uint8Array }] → pole částí pro Blob */
function zip(soubory) {
  const casti = [], stred = []; let poz = 0, sd = 0; const t = new Date(), cas = t.getHours() << 11 | t.getMinutes() << 5 | t.getSeconds() >> 1, den = Math.max(0, t.getFullYear() - 1980) << 9 | (t.getMonth() + 1) << 5 | t.getDate();
  for (const f of soubory) {
    const j = new TextEncoder().encode(f.jmeno), c = crc(f.data), n = f.data.length, hl = new Uint8Array(30 + j.length), v = new DataView(hl.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(10, cas, true); v.setUint16(12, den, true); v.setUint32(14, c, true); v.setUint32(18, n, true); v.setUint32(22, n, true); v.setUint16(26, j.length, true); hl.set(j, 30);
    const s = new Uint8Array(46 + j.length), q = new DataView(s.buffer); q.setUint32(0, 0x02014b50, true); q.setUint16(4, 20, true); q.setUint16(6, 20, true); s.set(hl.subarray(6, 30), 8); q.setUint32(42, poz, true); s.set(j, 46);
    casti.push(hl, f.data); stred.push(s); poz += hl.length + n; sd += s.length;
  }
  const k = new Uint8Array(22), v = new DataView(k.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, soubory.length, true); v.setUint16(10, soubory.length, true); v.setUint32(12, sd, true); v.setUint32(16, poz, true); return [...casti, ...stred, k];
}
/* písmo pro podpis; cesta záleží na tom, kdo volá (stránka × worker) */
let pismo = null;
async function pismoPodpisu(cesta) { if (pismo) return pismo; return pismo = (async () => { try { const f = new FontFace('LesPodpis', `url(${cesta})`); await f.load(); (root.fonts || document.fonts).add(f); } catch (e) { pismo = null; } })(); }
Object.assign(L, { tiskPlan, vyrizni, sDpi, zip, crc32: crc, pismoPodpisu, MEZ_MPX });
})(typeof self !== 'undefined' ? self : globalThis);
