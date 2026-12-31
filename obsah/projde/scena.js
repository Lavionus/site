/* Projde to? – 3D pohled: překážka jako model v řezu, věc a místo, kde se to tře. Potřebuje THREE (r160) a PROJDE.
   Svět výpočtu má z nahoru, proto je kamera otočená (up = z) a nic se nepřevádí. */
(function () {
  'use strict';
  const T3 = window.THREE, P = window.PROJDE, TL = 10;

  // ---------------------------------------------------------------- povrchy
  function platno(w, h, kresli) { const c = document.createElement('canvas'); c.width = w; c.height = h; kresli(c.getContext('2d'), P.nahoda(w * 7 + h)); const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 4; return t; }
  const parkety = () => platno(512, 512, (g, n) => {
    for (let r = 0; r < 8; r++) for (let x = -(r % 2) * 128; x < 512; x += 256) { const s = 58 + n() * 9; g.fillStyle = `hsl(${29 + n() * 5} ${36 + n() * 8}% ${s}%)`; g.fillRect(x, r * 64, 256, 64); for (let i = 0; i < 26; i++) { g.strokeStyle = `hsla(26 45% ${s - 16}% / ${.05 + n() * .11})`; const y = r * 64 + n() * 64; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 80, y + n() * 6 - 3, x + 170, y + n() * 6 - 3, x + 256, y); g.stroke(); } g.strokeStyle = 'rgba(70,42,20,.35)'; g.lineWidth = 1.4; g.strokeRect(x + .7, r * 64 + .7, 256, 64); g.lineWidth = 1; }
  });
  const dlazba = () => platno(256, 256, (g, n) => { g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, 256, 256); for (const x of [0, 128]) for (const y of [0, 128]) { g.fillStyle = `hsl(38 11% ${80 + n() * 5}%)`; g.fillRect(x + 2, y + 2, 124, 124); for (let i = 0; i < 60; i++) { g.fillStyle = `hsla(35 10% ${60 + n() * 30}% / .16)`; g.fillRect(x + 2 + n() * 120, y + 2 + n() * 120, 1 + n() * 4, 1 + n() * 3); } } });
  const latka = () => platno(256, 256, (g, n) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 2) for (let x = 0; x < 256; x += 2) { const s = 226 + n() * 29 | 0; g.fillStyle = `rgb(${s},${s},${s})`; g.fillRect(x, y, 2, (x + y) % 4 ? 2 : 1); } });
  const drevo = () => platno(256, 256, (g, n) => { g.fillStyle = '#c79a66'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 150; i++) { g.strokeStyle = `hsla(${24 + n() * 8} 45% ${34 + n() * 26}% / .2)`; const y = n() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + n() * 14 - 7, 170, y + n() * 14 - 7, 256, y); g.stroke(); } });

  /* kvádr se zaoblenými hranami */
  function oblyKvadr(w, d, h, r) {
    r = Math.max(.2, Math.min(r, w / 2 - .05, d / 2 - .05, h / 2 - .05)); const n = r > 1.2 ? 5 : 3, g = new T3.BoxGeometry(w, d, h, n, n, n), p = g.attributes.position, q = g.attributes.normal, v = new T3.Vector3(), c = new T3.Vector3(), m = [w / 2, d / 2, h / 2];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const a = [v.x, v.y, v.z].map((x, k) => { const t = x / m[k], q = Math.abs(t); return Math.sign(t) * (q > .95 ? m[k] : q > .5 ? m[k] - r * .45 : m[k] - r); });   // okraj, přechod, rovná část
      v.set(a[0], a[1], a[2]); c.set(Math.max(-m[0] + r, Math.min(m[0] - r, v.x)), Math.max(-m[1] + r, Math.min(m[1] - r, v.y)), Math.max(-m[2] + r, Math.min(m[2] - r, v.z))); const s = v.clone().sub(c); if (s.lengthSq() < 1e-6) s.fromBufferAttribute(q, i); s.normalize(); v.copy(c).addScaledVector(s, r); p.setXYZ(i, v.x, v.y, v.z); q.setXYZ(i, s.x, s.y, s.z);
    }
    return g;
  }

  // ---------------------------------------------------------------- věc
  function model(vec, tex) {
    const g = new T3.Group(), r = vec.r, d = vec.druh, bez = vec.bezNoh, mat = (c, o = {}) => new T3.MeshStandardMaterial(Object.assign({ color: c, roughness: .85, metalness: 0 }, o));
    const kv = (x0, x1, y0, y1, z0, z1, m, ob = 2) => { if (x1 - x0 < .3 || y1 - y0 < .3 || z1 - z0 < .3) return null; const o = new T3.Mesh(oblyKvadr(x1 - x0, y1 - y0, z1 - z0, ob), m); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const box = P.kvadry(d, r, bez), s = r.s / 2;
    if (d === 'pohovka' || d === 'kreslo' || d === 'rohova') {
      const c = d === 'kreslo' ? 0xc9713f : 0x3f7f86, lt = mat(c, { map: tex.latka }), sv = mat(new T3.Color(c).lerp(new T3.Color(0xffffff), .13), { map: tex.latka }), nz = bez ? 0 : Math.min(r.nohy, r.sedak - 6), noha = mat(0x5b3a22), podl = nz;
      const [z0] = box, se = z0[5], pol = Math.max(3, (se - podl) * .45), top = Math.max(...box.map(q => q[5])), op = Math.min(r.operadlo, r.h - 1);
      if (d !== 'rohova') {
        const a = Math.min(20, s / 2), h = r.h, ps = Math.max(1, Math.min(4, Math.round((r.s - 2 * a) / 75))), w = (r.s - 2 * a) / ps, po = box.length > 2 ? box[box.length - 1][5] : se;
        kv(-s, s, 0, h, podl, se - pol, lt, 2.5); for (let i = 0; i < ps; i++) kv(-s + a + i * w + .4, -s + a + (i + 1) * w - .4, .3, h - op, se - pol, se, sv, 4.5);
        kv(-s, s, h - op, h, se - pol - 1, top, lt, 5); for (let i = 0; i < ps; i++) kv(-s + a + i * w + .6, -s + a + (i + 1) * w - .6, h - op - Math.min(3, op * .2), h - op * .45, se + .2, top - 3, sv, 5); kv(-s, -s + a, 0, h, podl, po, lt, 5); kv(s - a, s, 0, h, podl, po, lt, 5);
        if (nz > 1) for (const x of [-s + 8, s - 8]) for (const y of [8, h - 8]) { const n = new T3.Mesh(new T3.CylinderGeometry(2.6, 1.8, nz, 12), noha); n.rotation.x = Math.PI / 2; n.position.set(x, y, nz / 2); n.castShadow = true; g.add(n); }
      } else {
        const l = z0[3], h = Math.min(r.h, r.s), lx = s - h; kv(-s, s, l - r.h, l, podl, se - pol, lt, 2.5); if (l > r.h) kv(lx, s, 0, l - r.h + 3, podl, se - pol, lt, 2.5);
        const ps = Math.max(1, Math.round((r.s - h) / 80)), w = (r.s - h) / ps; for (let i = 0; i < ps; i++) { kv(-s + i * w + .4, -s + (i + 1) * w - .4, l - r.h + .3, l - op, se - pol, se, sv, 4.5); kv(-s + i * w + .6, -s + (i + 1) * w - .6, l - op - 3, l - op * .45, se + .2, top - 3, sv, 5); }
        kv(lx + .4, s - op, .3, l - op, se - pol, se, sv, 4.5); kv(-s, s, l - op, l, se - pol - 1, top, lt, 5); kv(s - op, s, 0, l - op + 3, se - pol - 1, top, lt, 5);
        if (nz > 1) for (const [x, y] of [[-s + 8, l - 8], [-s + 8, l - r.h + 8], [s - 8, l - 8], [s - 8, 8], [lx + 8, 8]]) { const n = new T3.Mesh(new T3.CylinderGeometry(2.6, 1.8, nz, 12), noha); n.rotation.x = Math.PI / 2; n.position.set(x, y, nz / 2); n.castShadow = true; g.add(n); }
      }
    } else if (d === 'skrin' || d === 'komoda') {
      const m = mat(0xffffff, { map: tex.drevo, roughness: .6 }), tm = mat(0xe9dccb, { map: tex.drevo, roughness: .55 }), ko = mat(0x5a5f66, { metalness: .7, roughness: .35 }), h = r.h, v = r.v; kv(-s, s, 1.6, h, 0, v, m, .5);
      if (d === 'skrin') { const n = Math.max(1, Math.round(r.s / 50)), w = r.s / n; for (let i = 0; i < n; i++) { kv(-s + i * w + .5, -s + (i + 1) * w - .5, .7, 2.4, 4, v - 1, tm, .4); const x = -s + (i + (i % 2 ? .1 : .9)) * w; kv(x - .8, x + .8, 0, 1.2, v * .45, v * .45 + 16, ko, .4); } }
      else { const n = Math.max(1, Math.round(v / 26)), w = v / n; for (let i = 0; i < n; i++) { kv(-s + .8, s - .8, .7, 2.4, i * w + .7, (i + 1) * w - .5, tm, .4); kv(-9, 9, 0, 1.2, (i + .5) * w - .7, (i + .5) * w + .7, ko, .4); } }
    } else if (d === 'postel') {
      const m = mat(0xffffff, { map: tex.drevo, roughness: .6 }), c = Math.min(r.celo, r.h - 1), ra = Math.min(r.ram, r.v); kv(-s, s, 0, r.h - c, 0, ra * .75, m, .8); kv(-s, -s + 4, 0, r.h, 0, ra, m, .6); kv(s - 4, s, 0, r.h, 0, ra, m, .6); kv(-s, s, 0, 4, 0, ra, m, .6); kv(-s, s, r.h - c, r.h, 0, r.v, m, 1);
      for (let y = 10; y < r.h - c - 6; y += 13) kv(-s + 4, s - 4, y, y + 7, ra * .75, ra * .75 + 1.6, mat(0xe7cfa6), .3);
    } else if (d === 'matrace') { kv(-s, s, 0, r.h, 0, r.v, mat(0xf4f1ea, { map: tex.latka }), Math.min(4, r.v / 3)); kv(-s - .02, s + .02, -.02, r.h + .02, r.v * .44, r.v * .56, mat(0x8fb3c9), .3); } else if (d === 'stul') {
      const m = mat(0xffffff, { map: tex.drevo, roughness: .5 }); box.forEach((q, i) => kv(...q, m, i || bez ? 1 : .9)); if (bez) g.children[0].material = m;
    } else if (d === 'lednice') {
      const m = mat(0xe9edf0, { roughness: .32, metalness: .15 }), ko = mat(0x9aa3ab, { metalness: .8, roughness: .3 }), v = r.v, dl = v > 120 ? v * .36 : 0; kv(-s, s, 3, r.h, 0, v, m, 1.5); if (dl) kv(-s + .3, s - .3, 1, 3.6, 3, dl - .5, m, 1.2); kv(-s + .3, s - .3, 1, 3.6, dl + (dl ? .5 : 3), v - .4, m, 1.2); kv(-s + 4, -s + 6, 0, 1.4, dl + 10, Math.min(v - 6, dl + 48), ko, .6); if (dl) kv(-s + 4, -s + 6, 0, 1.4, dl - 34, dl - 8, ko, .6);
    } else if (d === 'pracka') {
      const m = mat(0xf3f5f6, { roughness: .35 }), v = r.v; kv(-s, s, 1.5, r.h, 0, v, m, 1.5); kv(-s + 3, s - 3, .8, 2, v - 14, v - 3, mat(0xcfd6db), .5); const kr = Math.min(s * .68, (v - 20) * .42), z = (v - 16) / 2 + 1;
      for (const [q, c, y, o] of [[kr, 0x8d979f, .9, {}], [kr * .78, 0x223040, .6, { roughness: .12, metalness: .3 }]]) { const w = new T3.Mesh(new T3.CylinderGeometry(q, q, 1.4, 40), mat(c, o)); w.position.set(0, y, z); g.add(w); }
    } else if (d === 'pianino') {
      const m = mat(0x17181b, { roughness: .16, metalness: .1 }), v = r.v, h = r.h, kl = v * .56, hl = h * .55; kv(-s, s, hl, h, 0, v, m, 1); kv(-s, s, 4, hl + 1, kl - 9, kl, m, 1); kv(-s, -s + 5, 4, hl + 1, 0, kl, m, .8); kv(s - 5, s, 4, hl + 1, 0, kl, m, .8); kv(-s, s, 0, 6, 0, 4, m, .5); kv(-s + 5, s - 5, 6, hl, kl, kl + 1.2, mat(0xf6f3ea, { roughness: .3 }), .3); for (let i = 0, x = -s + 7; x < s - 7; x += 2.35, i++) if (![2, 6].includes(i % 7)) kv(x + 1.5, x + 2.8, hl * .5, hl, kl + 1.1, kl + 2.4, m, .2);
      const dk = mat(0x17181b, { transparent: true, opacity: .13 }); kv(-s, s, 0, h, 0, v, dk, .5).castShadow = false;
    } else { const m = mat(0xc79a62, { roughness: .95 }); kv(-s, s, 0, r.h, 0, r.v, m, .6); const p = mat(0xe6cf9f, { roughness: .5 }), w = Math.min(6, r.s / 5); if (r.v > 4 && r.h > 4) { kv(-w / 2, w / 2, -.05, r.h + .05, -.05, r.v + .05, p, .1); } }
    // střed obálky do počátku
    const o = [0, 1, 2].map(i => (Math.min(...box.map(q => q[2 * i])) + Math.max(...box.map(q => q[2 * i + 1]))) / 2); for (const c of g.children) { c.position.x -= o[0]; c.position.y -= o[1]; c.position.z -= o[2]; }
    const obal = new T3.Group(); obal.add(g); return obal;
  }

  // ---------------------------------------------------------------- překážka
  /* kudy se věc hýbe: obdélník, který má smysl kreslit */
  function rozsah(T, E, sn) {
    const b = [1e9, -1e9, 1e9, -1e9], z = [1e9, -1e9]; const rh = T.roz.map(q => q / 2);
    for (let i = 0; i < sn.length; i += Math.max(1, Math.floor(sn.length / 60))) { const s = sn[i], R = P.matice(s[3], s[4], s[5]), e = [0, 1, 2].map(k => Math.abs(R[k][0]) * rh[0] + Math.abs(R[k][1]) * rh[1] + Math.abs(R[k][2]) * rh[2]); b[0] = Math.min(b[0], s[0] - e[0]); b[1] = Math.max(b[1], s[0] + e[0]); b[2] = Math.min(b[2], s[1] - e[1]); b[3] = Math.max(b[3], s[1] + e[1]); z[0] = Math.min(z[0], s[2] - e[2]); z[1] = Math.max(z[1], s[2] + e[2]); }
    if (!sn.length) { const k = Math.min(T.L / 2, 90); b[0] = E.xs[0] - k; b[1] = E.xs[E.xs.length - 1] + k; b[2] = E.ys[0] - k; b[3] = E.ys[E.ys.length - 1] + k; }
    return [b[0] - 25, b[1] + 25, b[2] - 25, b[3] + 25];
  }
  function stavba(z, T, E, sn, tex) {
    const g = new T3.Group(), zdi = []; let [x0, x1, y0, y1] = rozsah(T, E, sn); const mZ = () => new T3.MeshStandardMaterial({ color: 0xefe7da, roughness: .95, transparent: true, opacity: 1 }), rez = new T3.MeshBasicMaterial({ color: 0x4b4540 }), zr = !!E.zrcadlo, X = x => zr ? -x : x;
    const kab = z.typ === 'vytah' || z.typ === 'auto', schody = z.typ === 'schody', tan = schody ? z.stupenV / z.stupenH : 0;
    const pridej = (geo, mat, x, y, zz, stin = true) => { const m = new T3.Mesh(geo, mat); m.position.set(x, y, zz); m.castShadow = false; m.receiveShadow = stin; g.add(m); return m; };
    const kv = (a, b, c, d, e, f, mat) => { if (b - a < .1 || d - c < .1 || f - e < .1) return null; return pridej(new T3.BoxGeometry(b - a, d - c, f - e), mat, (a + b) / 2, (c + d) / 2, (e + f) / 2); };
    const zed = (a, b, c, d, e, f, barva, hlavni) => { const m = mZ(); if (barva) m.color.set(barva); const o = kv(a, b, c, d, e, f, m); if (!o) return; const h = new T3.LineSegments(new T3.EdgesGeometry(o.geometry), new T3.LineBasicMaterial({ color: 0x6b6056, transparent: true, opacity: .55 })); h.position.copy(o.position); g.add(h); zdi.push({ m, box: new T3.Box3(new T3.Vector3(a, c, e), new T3.Vector3(b, d, f)), min: hlavni ? .34 : .13 }); return o; };
    const podlaha = (a, b, c, d, zz, t, jed) => { if (b - a < 1 || d - c < 1) return; const tx = t.clone(); tx.needsUpdate = true; tx.repeat.set((b - a) / jed, (d - c) / jed); kv(a, b, c, d, zz - 6, zz, [rez, rez, rez, rez, new T3.MeshStandardMaterial({ map: tx, roughness: .8 }), rez]); };
    const vyska = z.typ === 'auto' ? z.kabV : z.typ === 'vytah' ? z.kabV : z.strop;
    if (z.typ === 'pokoj') { const k = T.L / 2 + 70; x0 = -k; x1 = k; y0 = -k; y1 = k; podlaha(x0, x1, y0, y1, 0, tex.parkety, 180); zed(x0 - TL, x1 + TL, y1, y1 + TL, 0, vyska); zed(x0 - TL, x0, y0, y1, 0, vyska); const st = new T3.Mesh(new T3.PlaneGeometry(x1 - x0, y1 - y0), new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .13, side: T3.DoubleSide, depthWrite: false })); st.position.z = vyska; g.add(st); const o = new T3.LineLoop(new T3.BufferGeometry().setFromPoints([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(q => new T3.Vector3(q[0], q[1], vyska))), new T3.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .7 })); g.add(o); }
    else if (!schody && z.typ !== 'roh') {
      const s = z.s / 2, t = z.typ === 'vytah' ? 12 : z.typ === 'auto' ? 4 : z.t, W = z.typ === 'auto' ? 1e4 : z.chodba, hl = kab ? z.kabH : z.za, zl = z.typ === 'dvere' ? Math.max(x0, -W / 2) : x0, zp = z.typ === 'dvere' ? Math.min(x1, W / 2) : x1, yp = z.typ === 'dvere' || z.typ === 'auto' ? y0 : Math.max(y0, -W), yk = Math.min(y1, t + hl);
      const plna = z.typ === 'auto' ? vyska + 12 : kab ? z.v + 45 : z.strop, k0 = kab ? -z.kabS / 2 : x0, k1 = kab ? z.kabS / 2 : x1, bar = z.typ === 'auto' ? 0x5d7fa3 : z.typ === 'vytah' ? 0xb9c0c6 : 0, xl = z.typ === 'auto' ? Math.min(k0, -s) - 14 : x0, xp = z.typ === 'auto' ? Math.max(k1, s) + 14 : x1;
      podlaha(zl, zp, yp, 0, 0, tex.dlazba, 80); podlaha(-s, s, 0, t, 0, tex.drevo, 90); podlaha(k0, k1, t, yk, 0, kab ? tex.dlazba : tex.parkety, kab ? 60 : 180);
      zed(xl, -s, 0, t, 0, plna, bar, 1); zed(s, xp, 0, t, 0, plna, bar, 1); zed(-s, s, 0, t, z.v, plna, bar, 1);
      const ram = new T3.MeshStandardMaterial({ color: kab ? 0x8f989f : 0xffffff, roughness: .5, metalness: kab ? .4 : 0 }); for (const y of [-1.2, t]) { kv(-s - 7, -s, y, y + 1.2, 0, z.v + 7, ram); kv(s, s + 7, y, y + 1.2, 0, z.v + 7, ram); kv(-s, s, y, y + 1.2, z.v, z.v + 7, ram); }
      if (kab) { zed(k0 - 6, k0, t, yk, 0, vyska, bar); zed(k1, k1 + 6, t, yk, 0, vyska, bar); zed(k0 - 6, k1 + 6, t + hl, t + hl + 6, 0, vyska, bar); } else if (y1 > t + hl) zed(x0, x1, t + hl, t + hl + TL, 0, vyska);
      if (z.typ === 'dvere') { zed(zl - TL, zl, y0, 0, 0, vyska); zed(zp, zp + TL, y0, 0, 0, vyska); } else if (z.typ !== 'auto' && y0 < -W) zed(x0, x1, -W - TL, -W, 0, vyska);
    } else if (z.typ === 'roh') {
      const R = (a, b, c, d, f) => { [a, b] = [X(a), X(b)].sort((p, q) => p - q); return f(a, b, c, d); }, xa = zr ? -x1 : x0, xb = Math.min(zr ? -x0 : x1, z.b), ya = Math.max(y0, -z.a), yb = y1;
      R(xa, 0, ya, 0, (a, b, c, d) => podlaha(a, b, c, d, 0, tex.dlazba, 80)); R(0, xb, ya, yb, (a, b, c, d) => podlaha(a, b, c, d, 0, tex.dlazba, 80));
      R(xa, 0, 0, TL, (a, b, c, d) => zed(a, b, c, d, 0, vyska)); R(-TL, 0, TL, yb, (a, b, c, d) => zed(a, b, c, d, 0, vyska)); if (y0 < -z.a) R(xa, xb, -z.a - TL, -z.a, (a, b, c, d) => zed(a, b, c, d, 0, vyska)); if ((zr ? -x0 : x1) > z.b) R(z.b, z.b + TL, -z.a - TL, yb, (a, b, c, d) => zed(a, b, c, d, 0, vyska));
    } else {
      const s = z.s, ot = +z.otocka, V = z.stupenV, H = z.stupenH, pd = z.podesta, xs1 = s + z.mezera, xs2 = 2 * s + z.mezera, st = new T3.MeshStandardMaterial({ color: 0xffffff, map: tex.drevo, roughness: .7 }), dole = Math.max(y0, -(T.L + 120)), R = (a, b, f) => { [a, b] = [X(a), X(b)].sort((p, q) => p - q); return f(a, b); };
      const n1 = Math.min(16, Math.ceil(-dole / H)); for (let k = 0; k < n1; k++) R(0, s, (a, b) => kv(a, b, -(k + 1) * H, -k * H, -(k + 1) * V - V - 8, -(k + 1) * V, st));
      const stena = (body, x, sirka) => { const sh = new T3.Shape(body.map(q => new T3.Vector2(q[0], q[1]))), ge = new T3.ExtrudeGeometry(sh, { depth: sirka, bevelEnabled: false }), m = mZ(), o = new T3.Mesh(ge, m); o.matrixAutoUpdate = false; o.matrix.set(0, 0, 1, x, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1); o.receiveShadow = true; g.add(o); const h = new T3.LineSegments(new T3.EdgesGeometry(ge), new T3.LineBasicMaterial({ color: 0x6b6056, transparent: true, opacity: .55 })); h.matrixAutoUpdate = false; h.matrix.copy(o.matrix); g.add(h); const zs = body.map(q => q[1]), ys = body.map(q => q[0]); zdi.push({ m, box: new T3.Box3(new T3.Vector3(x, Math.min(...ys), Math.min(...zs)), new T3.Vector3(x + sirka, Math.max(...ys), Math.max(...zs))) }); };
      const yd = -n1 * H, hs = z.strop, vedle = zr ? 0 : -TL;   // vnější zeď po straně nástupního ramene
      const dal = ot === 180 ? pd : ot === 90 ? pd : Math.min(y1, T.L + 80);
      stena([[yd, yd * tan - V - 8], [0, -V - 8], [dal, -8], [dal, hs], [0, hs], [yd, hs + yd * tan]], vedle, TL);
      if (ot === 0) { R(0, s, (a, b) => podlaha(a, b, 0, dal, 0, tex.dlazba, 80)); stena([[yd, yd * tan - V - 8], [0, -V - 8], [dal, -8], [dal, hs], [0, hs], [yd, hs + yd * tan]], zr ? -s - TL : s, TL); }
      if (ot === 180) {
        R(0, xs2, (a, b) => { podlaha(a, b, 0, pd, 0, tex.dlazba, 80); zed(a - TL, b + TL, pd, pd + TL, -8, hs); }); const n2 = Math.min(16, n1); for (let k = 0; k < n2; k++) R(xs1, xs2, (a, b) => kv(a, b, -(k + 1) * H, -k * H, k * V - V - 8, k * V, st));
        const yh = -n2 * H; stena([[yh, -yh * tan - V - 8], [0, -V - 8], [pd, -8], [pd, hs], [0, hs], [yh, hs - yh * tan]], zr ? -xs2 - TL : xs2, TL);
      }
      if (ot === 90) { const n2 = Math.min(16, Math.ceil((T.L + 60) / H)); podlaha(...(zr ? [-s, 0] : [0, s]), 0, pd, 0, tex.dlazba, 80); for (let k = 0; k < n2; k++) R(s + k * H, s + (k + 1) * H, (a, b) => kv(a, b, 0, pd, k * V - V - 8, k * V, st)); R(-TL, s, (a, b) => zed(a, b, pd, pd + TL, -8, hs)); for (let k = 0; k < n2; k += 4) R(s + k * H, s + (k + 4) * H, (a, b) => zed(a, b, pd, pd + TL, k * V - 20, hs + k * V)); }
      if (ot && z.zabradli > 0) {
        const m = new T3.MeshStandardMaterial({ color: 0x3b4046, roughness: .4, metalness: .6 }), tyc = (a, b, r) => { const v = new T3.Vector3(...b).sub(new T3.Vector3(...a)), c = new T3.Mesh(new T3.CylinderGeometry(r, r, v.length(), 8), m); c.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); c.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), v.normalize()); c.castShadow = true; g.add(c); };
        const zb = z.zabradli; for (const [x, sm] of ot === 180 ? [[s, 1], [xs1, -1]] : [[s, 1]]) { tyc([X(x), 0, zb], [X(x), yd, zb + sm * yd * tan], 2); for (let y = 0; y >= yd; y -= H) tyc([X(x), y, sm * y * tan - 4], [X(x), y, sm * y * tan + zb], y ? .8 : 1.8); } if (ot === 180) tyc([X(s), 0, zb], [X(xs1), 0, zb], 2); if (ot === 90) { const k = Math.min(16, Math.ceil((T.L + 60) / H)); tyc([X(s), 0, zb], [X(s + k * H), 0, zb + k * V], 2); for (let i = 1; i <= k; i++) tyc([X(s + i * H), 0, i * V - 4], [X(s + i * H), 0, i * V + zb], .8); }
      } else if (ot) { if (ot === 180) R(s, xs1, (a, b) => { stena([[yd, yd * tan - V - 8], [0, -V - 8], [0, hs], [yd, hs]], a - (b - a < 4 ? 2 : 0), Math.max(4, b - a)); }); else R(s, s + T.L, (a, b) => zed(a, b, -TL, 0, -V, hs)); }
    }
    return { g, zdi, mez: [x0, x1, y0, y1], vyska: schody ? z.strop * .5 : vyska };
  }

  // ---------------------------------------------------------------- pohled
  function vytvor(canvas) {
    let R; try { R = new T3.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false }); } catch (e) { return null; }
    R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap; R.toneMapping = T3.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    const S = new T3.Scene(), K = new T3.PerspectiveCamera(34, 1.6, 10, 6000), tex = { parkety: parkety(), dlazba: dlazba(), latka: latka(), drevo: drevo() }; K.up.set(0, 0, 1);
    S.add(new T3.HemisphereLight(0xfff6e8, 0x8a8378, 1.5)); const sl = new T3.DirectionalLight(0xfff0d8, 2.5); sl.castShadow = true; sl.shadow.mapSize.set(2048, 2048); sl.shadow.bias = -.0006; sl.shadow.normalBias = 1.2; S.add(sl, sl.target); const pr = new T3.DirectionalLight(0xcfe0ff, .55); pr.position.set(-300, -500, 300); S.add(pr);
    const koule = new T3.Mesh(new T3.SphereGeometry(1, 20, 14), new T3.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: .85, depthTest: false })); koule.renderOrder = 9; koule.visible = false; S.add(koule); const kruh = new T3.Mesh(new T3.RingGeometry(1.7, 2.3, 40), new T3.MeshBasicMaterial({ transparent: true, opacity: .9, depthTest: false, side: T3.DoubleSide })); kruh.renderOrder = 9; koule.add(kruh); kruh.material.color = koule.material.color;
    let vec = null, st = null, tel = null, env = null, sn = [], uh = { a: -.6, e: .82, d: 700, c: new T3.Vector3() }, cinna = null, ceka = 0; const naZmenu = [];
    const zahod = o => o.traverse(q => { if (q.geometry) q.geometry.dispose(); if (q.material) for (const m of [].concat(q.material)) { if (m.map && !Object.values(tex).includes(m.map)) m.map.dispose(); m.dispose(); } });
    function nastav(novaVec, z, snimky) {
      if (vec) { S.remove(vec); zahod(vec); } if (st) { S.remove(st.g); zahod(st.g); }
      tel = P.teleso(novaVec.druh, novaVec.r, novaVec.bezNoh); env = P.prostredi(z, tel); sn = snimky || []; vec = model(novaVec, tex); S.add(vec); st = stavba(z, tel, env, sn, tex); S.add(st.g); cinna = z;
      const [a, b, c, d] = st.mez; body = bodyZaberu(z); const bok = env.zrcadlo ? -1 : 1; Object.assign(uh, z.typ === 'schody' ? { a: -.62 * bok, e: .62 } : z.typ === 'pokoj' ? { a: .55, e: .3 } : z.typ === 'roh' ? { a: .5 * bok, e: .95 } : { a: -.55, e: .8 }); zaber();
      const m = Math.max(b - a, d - c) * .75 + 80; sl.position.set(uh.c.x - m * .5, uh.c.y - m * .8, 900); sl.target.position.copy(uh.c); Object.assign(sl.shadow.camera, { left: -m, right: m, top: m, bottom: -m, near: 100, far: 2200 }); sl.shadow.camera.updateProjectionMatrix();
      for (const w of st.zdi) w.op = 1; uloz(sn[0] || [0, 0, tel.L / 2, 0, tel.sklon0, 0, 1]); if (!sn.length) vec.visible = false;
    }
    /* co musí být vidět: věc na své cestě (konce daleko od překážky smějí z obrazu) a překážka sama */
    let body = [];
    function bodyZaberu(z) {
      const o = [], h = tel.roz.map(q => q / 2), dal = tel.L * .55 + 90, k = Math.max(1, Math.floor(sn.length / 50)); for (let i = 0; i < sn.length; i += k) { const s = sn[i], q = P.matice(s[3], s[4], s[5]); if (z.typ !== 'pokoj' && Math.hypot(s[0], s[1]) > dal) continue; for (let n = 0; n < 8; n++) { const v = [n & 1 ? h[0] : -h[0], n & 2 ? h[1] : -h[1], n & 4 ? h[2] : -h[2]]; o.push(new T3.Vector3(...[0, 1, 2].map(r => s[r] + q[r][0] * v[0] + q[r][1] * v[1] + q[r][2] * v[2]))); } }
      const zr = env.zrcadlo ? -1 : 1, b = (x, y, zz) => o.push(new T3.Vector3(x, y, zz)); if (z.typ === 'roh') for (const [x, y] of [[-60, 0], [-60, -z.a], [z.b, -z.a], [0, 60], [z.b, 60]]) { b(x * zr, y, 0); b(x * zr, y, 60); } else if (z.typ === 'schody') { b(0, -130, -80); b(z.s * zr, 0, z.zabradli || 0); if (+z.otocka === 180) b((2 * z.s + z.mezera) * zr, z.podesta, 0); } else if (z.typ === 'pokoj') { for (const x of st.mez.slice(0, 2)) for (const y of st.mez.slice(2)) { b(x, y, 0); if (y > 0) b(x, y, z.strop); } } else { const x = z.s / 2 + 7; for (const q of [-x, x]) { b(q, 0, 0); b(q, 0, z.v + 7); } if (z.kabS) for (const q of [-1, 1]) b(q * z.kabS / 2, z.kabH + 10, 0); }
      return o;
    }
    /* nejbližší kamera, ze které se všechny body vejdou do obrazu */
    function spoctiZaber(pomer) {
      const ca = Math.cos(uh.a), sa = Math.sin(uh.a), ce = Math.cos(uh.e), se = Math.sin(uh.e), r = new T3.Vector3(ca, sa, 0), b = new T3.Vector3(ce * sa, -ce * ca, se), u = new T3.Vector3(-se * sa, se * ca, ce), tv = Math.tan(K.fov * Math.PI / 360) * .9, th = tv * pomer; let xp = -1e9, xm = -1e9, yp = -1e9, ym = -1e9, zs = 0;
      for (const p of body) { const x = p.dot(r), y = p.dot(u), z = p.dot(b); xp = Math.max(xp, x + th * z); xm = Math.max(xm, -x + th * z); yp = Math.max(yp, y + tv * z); ym = Math.max(ym, -y + tv * z); zs += z / body.length; }
      const D = Math.max((xp + xm) / 2 / th, (yp + ym) / 2 / tv); return { c: r.multiplyScalar((xp - xm) / 2).addScaledVector(u, (yp - ym) / 2).addScaledVector(b, zs), d: Math.max(120, D - zs) };
    }
    const zaber = () => { if (body.length) Object.assign(uh, spoctiZaber(K.aspect)); };
    const M4 = new T3.Matrix4(), ML = new T3.Matrix4(); let posl = null, dot = null;
    function uloz(s, dotyk) {
      posl = s; const q = P.matice(s[3], s[4], s[5]), m = tel.M; vec.visible = true; M4.set(q[0][0], q[0][1], q[0][2], s[0], q[1][0], q[1][1], q[1][2], s[1], q[2][0], q[2][1], q[2][2], s[2], 0, 0, 0, 1); ML.set(m[0][0], m[0][1], m[0][2], 0, m[1][0], m[1][1], m[1][2], 0, m[2][0], m[2][1], m[2][2], 0, 0, 0, 0, 1);
      vec.matrixAutoUpdate = false; vec.matrix.multiplyMatrices(M4, ML); vec.matrixWorldNeedsUpdate = true;
      dot = dotyk || null; koule.visible = !!dot; if (dot) { koule.position.set(...dot.bod); koule.material.color.setHex(s[6] < 0 ? 0xff3b2f : s[6] < 1 ? 0xff8c1a : 0xffd23a); } kresli();
    }
    const pap = new T3.Ray(), pom = new T3.Vector3(), bx = new T3.Box3();
    function snimek() {
      ceka = 0; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || !st) return; const pmr = Math.min(window.devicePixelRatio || 1, 2); if (canvas.width !== Math.round(w * pmr) || canvas.height !== Math.round(h * pmr)) { R.setPixelRatio(pmr); R.setSize(w, h, false); } if (Math.abs(K.aspect - w / h) > .01) { K.aspect = w / h; zaber(); }
      const d = uh.d; K.position.set(uh.c.x + d * Math.cos(uh.e) * Math.sin(uh.a), uh.c.y - d * Math.cos(uh.e) * Math.cos(uh.a), uh.c.z + d * Math.sin(uh.e)); K.lookAt(uh.c); K.near = Math.max(5, d / 30); K.far = d * 5; K.updateProjectionMatrix(); K.updateMatrixWorld();
      // zeď mezi kamerou a věcí zprůhlední
      let hybe = false; const cile = []; if (posl) { const Rm = P.matice(posl[3], posl[4], posl[5]), hx = tel.roz[0] / 2 * .85; for (const k of [-1, -.5, 0, .5, 1]) cile.push(new T3.Vector3(posl[0] + Rm[0][0] * hx * k, posl[1] + Rm[1][0] * hx * k, posl[2] + Rm[2][0] * hx * k)); } cile.push(uh.c);
      for (const q of st.zdi) { let kryje = false; for (const c of cile) { pap.origin.copy(K.position); pap.direction.copy(c).sub(K.position); const L = pap.direction.length(); pap.direction.normalize(); bx.copy(q.box).expandByScalar(12); const p = pap.intersectBox(bx, pom); if (p && p.distanceTo(K.position) < L - 4) kryje = true; } const cil = kryje ? q.min || .16 : 1; q.op += (cil - q.op) * .22; if (Math.abs(cil - q.op) < .02) q.op = cil; else hybe = true; q.m.opacity = q.op; q.m.depthWrite = q.op > .9; }
      if (dot) { koule.scale.setScalar(d * .0085); koule.quaternion.copy(K.quaternion); } R.render(S, K); if (hybe) kresli(); for (const f of naZmenu) f();
    }
    const kresli = () => { if (!ceka) ceka = requestAnimationFrame(snimek); };
    /* otáčení tažením, přiblížení kolečkem nebo dvěma prsty */
    const prsty = new Map(); let roz0 = 0;
    canvas.addEventListener('pointerdown', e => { prsty.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      const p = prsty.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; prsty.set(e.pointerId, [e.clientX, e.clientY]);
      if (prsty.size === 2) { const [a, b] = [...prsty.values()], r = Math.hypot(a[0] - b[0], a[1] - b[1]); if (roz0) uh.d = Math.max(120, Math.min(3500, uh.d * roz0 / r)); roz0 = r; } else { uh.a -= dx * .007; uh.e = Math.max(.05, Math.min(1.53, uh.e + dy * .006)); } kresli();
    });
    for (const u of ['pointerup', 'pointercancel']) canvas.addEventListener(u, e => { prsty.delete(e.pointerId); roz0 = 0; });
    canvas.addEventListener('wheel', e => { e.preventDefault(); uh.d = Math.max(120, Math.min(3500, uh.d * Math.exp(e.deltaY * .0012))); kresli(); }, { passive: false });
    const pohled = p => { if (p === 'shora') { uh.e = 1.53; uh.a = 0; } else if (p === 'bok') { uh.e = .12; uh.a = cinna.typ === 'schody' ? Math.PI / 2 * (env.zrcadlo ? 1 : -1) : 0; } else if (typeof p === 'number') uh.a += p; else return; zaber(); kresli(); };
    return {
      nastav, uloz, kresli, pohled, naZmenu: f => naZmenu.push(f), dotyk: s => P.dotyk(tel, env, s), teleso: () => tel, prostredi: () => env,
      naObraz: b => { const v = new T3.Vector3(...b).project(K); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight]; },
      /* obrázek do návodu na papír: vlastní rozměr a světlé pozadí */
      foto(s, w, h, bod) { const st0 = posl, d0 = dot; uloz(s, bod); cancelAnimationFrame(ceka); ceka = 0; const pr0 = R.getPixelRatio(), v = new T3.Vector2(); R.getSize(v); R.setPixelRatio(1); R.setSize(w, h, false); R.setClearColor(0xffffff, 1); const { c, d } = spoctiZaber(w / h), pa = K.aspect; K.aspect = w / h; for (const q of st.zdi) { q.m.opacity = .35; q.m.depthWrite = false; } K.position.set(c.x + d * Math.cos(uh.e) * Math.sin(uh.a), c.y - d * Math.cos(uh.e) * Math.cos(uh.a), c.z + d * Math.sin(uh.e)); K.lookAt(c); K.near = Math.max(5, d / 30); K.far = d * 5; K.updateProjectionMatrix(); if (dot) { koule.scale.setScalar(d * .012); koule.quaternion.copy(K.quaternion); } R.render(S, K); const u = canvas.toDataURL('image/jpeg', .85); R.setClearColor(0, 0); R.setPixelRatio(pr0); R.setSize(v.x, v.y, false); canvas.width = 1; K.aspect = pa; if (st0) uloz(st0, d0); return u; },
      kamera: () => uh, zdi: () => st && st.zdi,
    };
  }
  window.PROJDE_SCENA = { vytvor };
})();
