/* Městečko na vodě – nepravidelná mřížka: šestiúhelník z trojúhelníků → náhodné slučování na čtyřúhelníky →
   dělení → uvolnění do skoro čtverců. Stejné semínko = stejná mřížka (závisí na ní uložená městečka a odkazy). */
(function (koren) {
'use strict';
function nahoda(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mriz(N = 7, seed = 20261224) {
  const R = nahoda(seed), body = [], idx = new Map(), kl = (q, r) => q + ',' + r;
  for (let q = -N; q <= N; q++) for (let r = Math.max(-N, -q - N); r <= Math.min(N, -q + N); r++) { idx.set(kl(q, r), body.length); body.push({ x: q + r / 2, z: r * Math.sqrt(3) / 2 }); }
  const tr = []; for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++) { const a = idx.get(kl(q, r)), b = idx.get(kl(q + 1, r)), c = idx.get(kl(q, r + 1)), d = idx.get(kl(q + 1, r - 1)); if (a !== undefined && b !== undefined && c !== undefined) tr.push([a, b, c]); if (a !== undefined && b !== undefined && d !== undefined) tr.push([a, d, b]); }
  // slučování trojúhelníků přes společnou hranu
  const hr = new Map(), hk = (a, b) => a < b ? a + '-' + b : b + '-' + a; tr.forEach((t, i) => { for (let k = 0; k < 3; k++) { const h = hk(t[k], t[(k + 1) % 3]); (hr.get(h) || hr.set(h, []).get(h)).push(i); } });
  const pary = [...hr.entries()].filter(e => e[1].length === 2); for (let i = pary.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pary[i], pary[j]] = [pary[j], pary[i]]; }
  const pryc = new Set(), mnoho = []; for (const [h, [i, j]] of pary) { if (pryc.has(i) || pryc.has(j)) continue; pryc.add(i); pryc.add(j); const [a, b] = h.split('-').map(Number), c = tr[i].find(v => v !== a && v !== b), d = tr[j].find(v => v !== a && v !== b); mnoho.push([a, c, b, d]); } tr.forEach((t, i) => { if (!pryc.has(i)) mnoho.push(t); });
  // dělení: střed a poloviny hran
  const pul = new Map(), mid = (a, b) => { const h = hk(a, b); if (!pul.has(h)) { pul.set(h, body.length); body.push({ x: (body[a].x + body[b].x) / 2, z: (body[a].z + body[b].z) / 2 }); } return pul.get(h); }, bunky = [];
  for (const m of mnoho) { const s = body.length, n = m.length; body.push({ x: m.reduce((q, i) => q + body[i].x, 0) / n, z: m.reduce((q, i) => q + body[i].z, 0) / n }); for (let k = 0; k < n; k++) bunky.push([m[k], mid(m[k], m[(k + 1) % n]), s, mid(m[(k + n - 1) % n], m[k])]); }
  const ploch = b => { let p = 0; for (let k = 0; k < 4; k++) { const u = body[b[k]], v = body[b[(k + 1) % 4]]; p += u.x * v.z - v.x * u.z; } return p / 2; }; for (const b of bunky) if (ploch(b) > 0) b.reverse();        // shora proti směru hodin (z míří k pozorovateli)
  // uvolnění: každá buňka táhne rohy ke čtverci
  const str = .5; for (let it = 0; it < 90; it++) { const s = body.map(() => [0, 0, 0]); for (const b of bunky) { let cx = 0, cz = 0; for (const i of b) { cx += body[i].x / 4; cz += body[i].z / 4; } let vx = 0, vz = 0; for (let k = 0; k < 4; k++) { let x = body[b[k]].x - cx, z = body[b[k]].z - cz; for (let q = 0; q < k; q++) [x, z] = [-z, x]; vx += x / 4; vz += z / 4; } const l = Math.hypot(vx, vz) || 1, c = str * .707 / l * .55 + .45; vx *= c; vz *= c; for (let k = 0; k < 4; k++) { const q = s[b[k]]; q[0] += cx + vx - body[b[k]].x; q[1] += cz + vz - body[b[k]].z; q[2]++; [vx, vz] = [vz, -vx]; } } body.forEach((p, i) => { p.x += s[i][0] / s[i][2] * .5; p.z += s[i][1] / s[i][2] * .5; }); }
  let d = 0, n = 0; for (const b of bunky) for (let k = 0; k < 4; k++) { d += Math.hypot(body[b[k]].x - body[b[(k + 1) % 4]].x, body[b[k]].z - body[b[(k + 1) % 4]].z); n++; } const m = n / d; let sx = 0, sz = 0; for (const p of body) { sx += p.x / body.length; sz += p.z / body.length; } for (const p of body) { p.x = (p.x - sx) * m; p.z = (p.z - sz) * m; }
  const kolem = body.map(() => []), hrany = new Map(); bunky.forEach((b, i) => b.forEach((v, k) => { kolem[v].push(i); const h = hk(v, b[(k + 1) % 4]); (hrany.get(h) || hrany.set(h, []).get(h)).push(i); }));
  const C = bunky.map((b, i) => { const sous = b.map((v, k) => { const q = hrany.get(hk(v, b[(k + 1) % 4])); const j = q.find(t => t !== i); return j === undefined ? -1 : j; }), ok = new Set(); b.forEach(v => kolem[v].forEach(j => { if (j !== i) ok.add(j); })); return { i, v: b, sous, okoli: [...ok], x: b.reduce((q, v) => q + body[v].x, 0) / 4, z: b.reduce((q, v) => q + body[v].z, 0) / 4 }; });
  const pol = Math.max(...body.map(p => Math.hypot(p.x, p.z)));
  const uvnitr = (c, x, z) => { for (let k = 0; k < 4; k++) { const a = body[c.v[k]], b = body[c.v[(k + 1) % 4]]; if ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x) > 1e-9) return false; } return true; };
  const kos = new Map(), kk = (x, z) => Math.floor(x) + ',' + Math.floor(z); for (const c of C) { const xs = c.v.map(v => body[v].x), zs = c.v.map(v => body[v].z); for (let x = Math.floor(Math.min(...xs)); x <= Math.floor(Math.max(...xs)); x++) for (let z = Math.floor(Math.min(...zs)); z <= Math.floor(Math.max(...zs)); z++) { const k = x + ',' + z; (kos.get(k) || kos.set(k, []).get(k)).push(c); } }
  return { body, bunky: C, kolem, polomer: pol, bunkaV: (x, z) => { const q = kos.get(kk(x, z)); const c = q && q.find(c => uvnitr(c, x, z)); return c ? c.i : -1; } };
}
koren.MESTO_MRIZ = { mriz, nahoda };
if (typeof module !== 'undefined') module.exports = koren.MESTO_MRIZ;
})(typeof window !== 'undefined' ? window : globalThis);
