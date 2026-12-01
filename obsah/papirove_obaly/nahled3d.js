/* ============================================================
   papirove_obaly/nahled3d.js – 3D náhled složení na 2D plátně (bez WebGL, malířův algoritmus).
   Každý panel je ve 3D tuhý mnohoúhelník → potisk z rozvinu se na něj mapuje afinně (přesně
   při kolmém promítání). Zakřivené díly (polštářek) se rozdělí mřížkou na malé plošky.
   const n = PAPOBAL_3D.vytvor(canvas)
   n.nastav({ model, textura: {canvas, k, x0, y0} | null, barvaVnejsi, barvaVnitrni }); n.slozeni(0…1)
   ============================================================ */
(function (koren) {
  'use strict';
  const J = koren.PAPOBAL;
  const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const ease = (x) => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;

  // ořez mnohoúhelníku obdélníkem (Sutherland–Hodgman)
  function orizni(poly, x0, y0, x1, y1) {
    let out = poly;
    const hrany = [[(p) => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]],
      [(p) => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
      [(p) => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]],
      [(p) => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]]];
    for (const [uvn, prus] of hrany) {
      const vst = out; out = [];
      for (let i = 0; i < vst.length; i++) {
        const a = vst[i], b = vst[(i + 1) % vst.length], ia = uvn(a), ib = uvn(b);
        if (ia) out.push(a);
        if (ia !== ib) out.push(prus(a, b));
      }
      if (!out.length) return out;
    }
    return out;
  }
  // skryté hrany (pomyslné klouby zakřivených ploch) – nekreslit obrys
  function skryteHrany(d) {
    if (d._skryte) return d._skryte;
    const virt = d.panely.filter(p => p.virt && p.kloub).map(p => p.kloub);
    const naUsecce = (q, a, b) => J.vzdUsecka(q, a, b) < 1e-4;
    const m = new Map();
    for (const p of d.panely) m.set(p.id, p.poly.map((a, i) => { const b = p.poly[(i + 1) % p.poly.length]; return virt.some(([u, v]) => naUsecce(a, u, v) && naUsecce(b, u, v)); }));
    d._skryte = m; return m;
  }

  // otvory (okénka, ucha) přiřazené panelu, ve kterém leží
  function diryPanelu(d) {
    if (d._diryP) return d._diryP;
    const m = new Map();
    for (const h of d.diry) {
      const c = J.teziste(h), p = d.panely.find(pp => J.uvnitr(c, pp.poly));
      if (!p) continue;
      if (!m.has(p.id)) m.set(p.id, []);
      m.get(p.id).push(h);
    }
    d._diryP = m; return m;
  }
  // mnohoúhelník na obrazovce lehce zvětšený od těžiště (bez švů mezi sousedními ploškami)
  function zvetsi(sc, o) {
    let cx = 0, cy = 0; for (const q of sc) { cx += q[0]; cy += q[1]; } cx /= sc.length; cy /= sc.length;
    return sc.map(q => { const dx = q[0] - cx, dy = q[1] - cy, l = Math.hypot(dx, dy) || 1; return [q[0] + dx / l * o, q[1] + dy / l * o]; });
  }
  function vytvor(canvas) {
    const ctx = canvas.getContext('2d');
    let model = null, tex = null, s = 1, yaw = -0.62, pitch = -0.5, zoom = 1, panX = 0, panY = 0;
    let barvaVnejsi = '#f4f1ea', barvaVnitrni = '#e4dccb';
    let stred = [0, 0, 0], polomer = 100, cache = null, ceka = false;

    // plošky scény při složení s: [{pts3, pts2 (rozvin), potisk, skryte, n}]
    function plosky(sv) {
      const out = [], t = model.P.t;
      for (const z of model.dily) {
        const d = z.dil;
        const svet = d.svet ? d.svet(sv) : J.mI();
        if (d.vlastni3d) {
          const u = ease(Math.max(0, Math.min(1, sv)));
          const [nx, ny] = d.mrizka3d || [8, 8];
          for (const p of d.panely) {
            const bb = J.bbox(p.poly), sx = bb.w / nx, sy = bb.h / ny;
            for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
              const kus = orizni(p.poly, bb.minx + i * sx, bb.miny + j * sy, bb.minx + (i + 1) * sx, bb.miny + (j + 1) * sy);
              if (kus.length < 3 || Math.abs(J.plochaPoly(kus)) < 1e-3) continue;
              const st = J.teziste(kus);
              const ploche = (q) => [q[0] - (d.stredRozvinu || 0), q[1], 0];
              const pts3 = kus.map(q => J.mBod(svet, lerp3(ploche(q), d.vlastni3d(q, p.id), u)));
              out.push({ pts3, pts2: kus, potisk: p.potisk, mrizka: true });
            }
          }
          continue;
        }
        const P3 = J.panely3d(d, sv, t);
        const sk = skryteHrany(d), dp = diryPanelu(d);
        for (const x of P3) {
          const diry2 = dp.get(x.p.id) || [];
          out.push({ pts3: x.pts3.map(q => J.mBod(svet, q)), pts2: x.p.poly, potisk: x.p.potisk, skryte: sk.get(x.p.id), n: J.v3norm(J.mSmer(svet, x.n)),
            diry3: diry2.map(h => h.map(q => J.mBod(svet, J.mBod(x.m, [q[0], q[1], x.z])))), diry2 });
        }
      }
      return out;
    }
    function nastav(o) {
      if ('model' in o && o.model !== model) {
        model = o.model; cache = null;
        if (model) {
          // střed ze složeného stavu, poloměr i z rozložených (kamera se při animaci neklepe a nic neuteče ze záběru)
          const rozsah = (sv) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const f of plosky(sv)) for (const q of f.pts3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } return { lo, hi, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 }; };
          const r1 = rozsah(1), r5 = rozsah(0.5), r0 = rozsah(0);
          stred = [(r1.lo[0] + r1.hi[0]) / 2, (r1.lo[1] + r1.hi[1]) / 2, (r1.lo[2] + r1.hi[2]) / 2];
          polomer = Math.max(r1.r, r5.r * 0.8, r0.r * 0.6, 10);
        }
      }
      if ('textura' in o) tex = o.textura;
      if (o.barvaVnejsi) barvaVnejsi = o.barvaVnejsi;
      if (o.barvaVnitrni) barvaVnitrni = o.barvaVnitrni;
      if ('s' in o && o.s !== s) { s = o.s; cache = null; }
    }
    function kresli() {
      const dpr = Math.min(2, koren.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!model) return;
      if (!cache) cache = plosky(s);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const k = Math.min(w, h) * 0.45 / polomer * zoom;
      // kamera: otočení kolem svislé osy (y dolů), pak náklon
      const rot = (v) => { const x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy; return [x1, v[1] * cp - z1 * sp, v[1] * sp + z1 * cp]; };
      const pr = (q) => { const r = rot([q[0] - stred[0], q[1] - stred[1], q[2] - stred[2]]); return [w / 2 + panX + r[0] * k, h / 2 + panY + r[1] * k, r[2]]; };
      const L = J.v3norm([-0.35, -0.8, 0.5]);
      const pol = cache.map(f => {
        const sc = f.pts3.map(pr);
        let n = f.n;
        if (!n || f.mrizka) { // normála z plošky (rozvin je v rovině, potisk = +z)
          const a = f.pts3[0]; let best = null, ba = 0;
          for (let i = 1; i + 1 < f.pts3.length; i++) { const c = J.v3cross(J.v3sub(f.pts3[i], a), J.v3sub(f.pts3[i + 1], a)); const l = Math.hypot(...c); if (l > ba) { ba = l; best = c; } }
          n = best ? J.v3norm(best) : [0, 0, 1];
          if (J.plochaPoly(f.pts2) < 0) n = [-n[0], -n[1], -n[2]];
        }
        const nr = rot(n);
        let cvx = 0, cvy = 0, cvz = 0; for (const q of f.pts3) { const r = rot([q[0] - stred[0], q[1] - stred[1], q[2] - stred[2]]); cvx += r[0]; cvy += r[1]; cvz += r[2]; }
        const m = f.pts3.length, bx = J.bbox(sc);
        return { f, sc, z: cvz / m, cv: [cvx / m, cvy / m, cvz / m], nr, bx, svetlo: 0.5 + 0.5 * Math.abs(J.v3dot(n, L)), dsc: (f.diry3 || []).map(h => h.map(pr)) };
      });
      pol.sort((a, b) => a.z - b.z);
      // rovnoběžné překrývající se vrstvy (chlopně za stěnou, lem uvnitř tašky): vzadu dřív, i když těžiště říká jinak
      const usporadej = () => {
        let zmena = false;
        for (let i = 0; i < pol.length; i++) for (let j = i + 1; j < pol.length; j++) {
          const a = pol[i], b = pol[j];
          if (a.f.mrizka || b.f.mrizka) continue;
          if (Math.abs(Math.abs(J.v3dot(a.nr, b.nr)) - 1) > 2e-3 || Math.abs(a.nr[2]) < 0.05) continue;
          if (a.bx.maxx < b.bx.minx || b.bx.maxx < a.bx.minx || a.bx.maxy < b.bx.miny || b.bx.maxy < a.bx.miny) continue;
          const dz = J.v3dot(J.v3sub(b.cv, a.cv), a.nr) / a.nr[2]; // > 0 → b je blíž (správně)
          if (dz < -1e-6) { pol.splice(j, 1); pol.splice(i, 0, b); zmena = true; }
        }
        return zmena;
      };
      for (let k2 = 0; k2 < 4 && usporadej(); k2++);
      for (const p of pol) {
        const { f, sc } = p;
        if (sc.length < 3) continue;
        const venku = p.nr[2] > 0; // vidíme stranu potisku
        const obr = zvetsi(sc, f.mrizka ? 0.6 : 0.25);
        const cesta = () => { ctx.beginPath(); ctx.moveTo(obr[0][0], obr[0][1]); for (let i = 1; i < obr.length; i++) ctx.lineTo(obr[i][0], obr[i][1]); ctx.closePath(); for (const h of p.dsc) { ctx.moveTo(h[0][0], h[0][1]); for (let i = 1; i < h.length; i++) ctx.lineTo(h[i][0], h[i][1]); ctx.closePath(); } };
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cesta(); ctx.fillStyle = venku ? barvaVnejsi : barvaVnitrni; ctx.fill('evenodd');
        if (venku && tex && f.potisk !== false) texturuj(f, sc, obr, p.dsc, dpr);
        const tma = 1 - p.svetlo * (venku ? 1 : 0.85);
        if (tma > 0.01) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); cesta(); ctx.fillStyle = 'rgba(20,16,10,' + tma.toFixed(3) + ')'; ctx.fill('evenodd'); }
        if (f.mrizka) continue;
        ctx.strokeStyle = 'rgba(30,24,16,0.55)'; ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let i = 0; i < sc.length; i++) { if (f.skryte && f.skryte[i]) continue; const a = sc[i], b = sc[(i + 1) % sc.length]; ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
        for (const h of p.dsc) { ctx.moveTo(h[0][0], h[0][1]); for (let i = 1; i < h.length; i++) ctx.lineTo(h[i][0], h[i][1]); ctx.closePath(); }
        ctx.stroke();
      }
    }
    // afinní mapování textury rozvinu na promítnutý panel
    function texturuj(f, sc, obr, dsc, dpr) {
      const P2 = f.pts2.map(q => [(q[0] - tex.x0) * tex.k, (q[1] - tex.y0) * tex.k]);
      // tři body s největší plochou
      let i0 = 0, i1 = 1, i2 = 2, best = 0;
      const n = P2.length, krok = Math.max(1, Math.floor(n / 12));
      for (let a = 0; a < n; a += krok) for (let b = a + 1; b < n; b += krok) for (let c = b + 1; c < n; c += krok) {
        const ar = Math.abs((P2[b][0] - P2[a][0]) * (P2[c][1] - P2[a][1]) - (P2[c][0] - P2[a][0]) * (P2[b][1] - P2[a][1]));
        if (ar > best) { best = ar; i0 = a; i1 = b; i2 = c; }
      }
      if (best < 1e-6) return;
      const u0 = P2[i0], u1 = P2[i1], u2 = P2[i2], s0 = sc[i0], s1 = sc[i1], s2 = sc[i2];
      const du1 = [u1[0] - u0[0], u1[1] - u0[1]], du2 = [u2[0] - u0[0], u2[1] - u0[1]];
      const ds1 = [s1[0] - s0[0], s1[1] - s0[1]], ds2 = [s2[0] - s0[0], s2[1] - s0[1]];
      const det = du1[0] * du2[1] - du2[0] * du1[1]; if (Math.abs(det) < 1e-9) return;
      const iA = [du2[1] / det, -du1[1] / det, -du2[0] / det, du1[0] / det]; // inverze [du1 du2] (sloupce) – řádkově [a b; c d]
      const a = ds1[0] * iA[0] + ds2[0] * iA[1], c = ds1[0] * iA[2] + ds2[0] * iA[3];
      const b = ds1[1] * iA[0] + ds2[1] * iA[1], d = ds1[1] * iA[2] + ds2[1] * iA[3];
      const e = s0[0] - a * u0[0] - c * u0[1], ff = s0[1] - b * u0[0] - d * u0[1];
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath(); ctx.moveTo(obr[0][0], obr[0][1]); for (let i = 1; i < obr.length; i++) ctx.lineTo(obr[i][0], obr[i][1]); ctx.closePath();
      for (const h of dsc) { ctx.moveTo(h[0][0], h[0][1]); for (let i = 1; i < h.length; i++) ctx.lineTo(h[i][0], h[i][1]); ctx.closePath(); }
      ctx.clip('evenodd');
      ctx.setTransform(a * dpr, b * dpr, c * dpr, d * dpr, e * dpr, ff * dpr);
      ctx.drawImage(tex.canvas, 0, 0);
      ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function prekresli() { if (ceka) return; ceka = true; requestAnimationFrame(() => { ceka = false; kresli(); }); }

    // ovládání: tažení = otáčení, Shift/pravé = posun, kolečko / dva prsty = zoom
    const uk = new Map(); let tah = null, pinch = null;
    canvas.addEventListener('pointerdown', (e) => {
      uk.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId);
      if (uk.size === 2) { const [a, b] = [...uk.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; tah = null; return; }
      tah = { x: e.clientX, y: e.clientY, posun: e.button === 2 || e.shiftKey };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!uk.has(e.pointerId)) return;
      uk.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && uk.size === 2) { const [a, b] = [...uk.values()]; zoom = Math.max(0.3, Math.min(6, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch.d || 1))); prekresli(); return; }
      if (!tah) return;
      const dx = e.clientX - tah.x, dy = e.clientY - tah.y; tah.x = e.clientX; tah.y = e.clientY;
      if (tah.posun) { panX += dx; panY += dy; } else { yaw += dx * 0.01; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.01)); }
      prekresli();
    });
    const konec = (e) => { uk.delete(e.pointerId); if (uk.size < 2) pinch = null; tah = null; };
    canvas.addEventListener('pointerup', konec); canvas.addEventListener('pointercancel', konec);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.3, Math.min(6, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); prekresli(); }, { passive: false });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => prekresli()).observe(canvas);

    return {
      nastav, kresli, prekresli,
      slozeni(x) { nastav({ s: Math.max(0, Math.min(1, x)) }); prekresli(); },
      pohled(jak) {
        if (jak === 'zepredu') { yaw = 0; pitch = 0; } else if (jak === 'shora') { yaw = 0; pitch = -1.5; } else if (jak === 'zboku') { yaw = -Math.PI / 2; pitch = 0; } else { yaw = -0.62; pitch = -0.5; }
        zoom = 1; panX = 0; panY = 0; prekresli();
      },
      get s() { return s; }
    };
  }
  koren.PAPOBAL_3D = { vytvor, orizni };
})(typeof self !== 'undefined' ? self : this);
