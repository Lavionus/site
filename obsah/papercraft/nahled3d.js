/* ============================================================
   papercraft/nahled3d.js – 3D náhled modelu na plátně 2D (bez WebGL,
   malířův algoritmus). Barvy dílů jako na střihu, švy (spoje) tmavě,
   výběr stěny/hrany kliknutím, animace složení (rozložení ↔ model).
   const n = PAPERCRAFT_3D.vytvor(canvas, { naVyber(cil), naDvojklik(cil) })
     n.nastav({ vysl, barvy: 'dily'|'model', vyber, slozeni }) ; n.kresli()
     cil = { typ: 'hrana', e } | { typ: 'dil', isl, f } | null
   ============================================================ */
(function (koren) {
  'use strict';
  const J = koren.PAPERCRAFT;
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vnorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const EK = (i, j) => i < j ? i + '_' + j : j + '_' + i;

  function vytvor(canvas, cb) {
    cb = cb || {};
    const ctx = canvas.getContext('2d');
    let rotX = -0.45, rotY = 0.7, zoom = 1, panX = 0, panY = 0;
    let vysl = null, barvy = 'dily', vyber = null, s = 1, body = null, stred = [0, 0, 0], polomer = 1;
    let proj = [];   // promítnuté stěny v pořadí kreslení (pro výběr)
    let cekaKresleni = false;

    function nastav(o) {
      if ('vysl' in o && o.vysl !== vysl) {
        vysl = o.vysl; body = null;
        if (vysl) {
          const lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0];
          for (const v of vysl.V) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
          stred = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
          polomer = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 || 1;
        }
      }
      if ('barvy' in o) barvy = o.barvy;
      if ('vyber' in o) vyber = o.vyber;
      if ('slozeni' in o && o.slozeni !== s) { s = o.slozeni; body = null; }
    }
    // stěny ve 3D při aktuální míře složení
    function stenyBody() {
      if (body) return body;
      body = s >= 1 ? vysl.T.map(t => t.map(v => vysl.V[v])) : J.slozeni(vysl, s);
      return body;
    }
    function barvaPozadi() {
      const c = getComputedStyle(canvas).getPropertyValue('--bg-deep').trim();
      return c || '#121212';
    }
    function kresli() {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = barvaPozadi(); ctx.fillRect(0, 0, w, h);
      proj = [];
      if (!vysl) return;
      const B = stenyBody();
      const cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
      const R = polomer * (s < 1 ? 1.6 : 1), C = stred;
      const scale = Math.min(w, h) * 0.42 / R * zoom;
      const pr = v => {
        const x = v[0] - C[0], y = v[1] - C[1], z = v[2] - C[2];
        const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
        const y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
        const f = 1 / (1 + z2 / (4 * R));
        return [w / 2 + panX + x1 * f * scale, h / 2 + panY - y1 * f * scale, z2];
      };
      const rotN = n => { const nz1 = -n[0] * sy + n[2] * cy; return [n[0] * cy + n[2] * sy, n[1] * cx - nz1 * sx, n[1] * sx + nz1 * cx]; };
      const L = vnorm([0.4, 0.6, -0.7]);
      const P = B.map(t => t.map(pr));
      const order = P.map((p, i) => ({ i, z: (p[0][2] + p[1][2] + p[2][2]) / 3 })).sort((a, b) => b.z - a.z);
      const vybDil = vyber && vyber.typ === 'dil' ? vyber.isl : -1;
      const vybE = vyber && vyber.typ === 'hrana' ? vyber.e : null;
      const fi2isl = vysl.faceIsl, T = vysl.T, hrany = vysl.hrany;
      const velke = T.length > 6000;
      for (const { i } of order) {
        const p = P[i], b = B[i];
        const n = rotN(vnorm(vcross(vsub(b[1], b[0]), vsub(b[2], b[0]))));
        const lam = 0.35 + 0.65 * Math.abs(n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
        const isl = fi2isl[i];
        let fill;
        if (barvy === 'model' && vysl.barvy && vysl.barvy[i]) {
          const c = vysl.barvy[i].map(x => Math.round(x * 255 * (0.45 + 0.55 * lam)));
          fill = `rgb(${c[0]},${c[1]},${c[2]})`;
        } else {
          const svetl = vybDil >= 0 && isl !== vybDil ? 0.62 : 1;
          fill = `hsl(${J.islHue(isl)},${vybDil >= 0 && isl !== vybDil ? 25 : 55}%,${Math.round(lam * 62 * svetl + (isl === vybDil ? 10 : 0))}%)`;
        }
        ctx.fillStyle = fill;
        ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.lineTo(p[2][0], p[2][1]); ctx.closePath();
        ctx.fill();
        if (!velke) { ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 0.5; ctx.stroke(); }
        // švy (spoje a okraje) tmavě, vybraná hrana oranžově
        const t = T[i];
        for (let e = 0; e < 3; e++) {
          const k = EK(t[e], t[(e + 1) % 3]), hr = hrany.get(k);
          const a = p[e], q = p[(e + 1) % 3];
          if (k === vybE) { ctx.strokeStyle = '#ff8c00'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.setLineDash(hr && hr.typ === 'ohyb' ? [6, 4] : []); }
          else if (hr && hr.typ !== 'ohyb') { ctx.strokeStyle = 'rgba(10,12,20,0.85)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.setLineDash([]); }
          else continue;
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
        }
        ctx.setLineDash([]);
        proj.push({ i, p });
      }
    }
    function prekresli() {
      if (cekaKresleni) return;
      cekaKresleni = true;
      requestAnimationFrame(() => { cekaKresleni = false; kresli(); });
    }
    // výběr: nejbližší stěna pod kurzorem, u hrany do 7 px vybere hranu
    function najdi(x, y) {
      const uvnitr = (p, t) => {
        const c = (a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        const d1 = c(t[0], t[1]), d2 = c(t[1], t[2]), d3 = c(t[2], t[0]);
        return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
      };
      const vzd = (p, a, b) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
        return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
      };
      for (let k = proj.length - 1; k >= 0; k--) {
        const { i, p } = proj[k];
        if (!uvnitr([x, y], p)) continue;
        let best = -1, bd = 7;
        for (let e = 0; e < 3; e++) { const d = vzd([x, y], p[e], p[(e + 1) % 3]); if (d < bd) { bd = d; best = e; } }
        if (best >= 0) { const t = vysl.T[i]; return { typ: 'hrana', e: EK(t[best], t[(best + 1) % 3]), f: i }; }
        return { typ: 'dil', isl: vysl.faceIsl[i], f: i };
      }
      return null;
    }

    // ovládání: tažení = otáčení, pravé tl./Shift = posun, kolečko = zoom, dva prsty = zoom
    const ukazatele = new Map();
    let tah = null, pinch = null;
    canvas.addEventListener('pointerdown', e => {
      ukazatele.set(e.pointerId, [e.clientX, e.clientY]);
      canvas.setPointerCapture(e.pointerId);
      if (ukazatele.size === 2) { const [a, b] = [...ukazatele.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; tah = null; return; }
      tah = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, posun: e.button === 2 || e.shiftKey, pohyb: false };
    });
    canvas.addEventListener('pointermove', e => {
      if (!ukazatele.has(e.pointerId)) return;
      ukazatele.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && ukazatele.size === 2) {
        const [a, b] = [...ukazatele.values()];
        zoom = Math.max(0.2, Math.min(8, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch.d || 1))); prekresli(); return;
      }
      if (!tah) return;
      if (Math.hypot(e.clientX - tah.x0, e.clientY - tah.y0) > 4) tah.pohyb = true;
      if (!tah.pohyb) return;
      const dx = e.clientX - tah.x, dy = e.clientY - tah.y;
      if (tah.posun) { panX += dx; panY += dy; }
      else { rotY -= dx * 0.01; rotX -= dy * 0.01; rotX = Math.max(-1.55, Math.min(1.55, rotX)); }
      tah.x = e.clientX; tah.y = e.clientY; prekresli();
    });
    const konec = e => {
      ukazatele.delete(e.pointerId);
      if (ukazatele.size < 2) pinch = null;
      if (tah && !tah.pohyb && e.type === 'pointerup') {
        const r = canvas.getBoundingClientRect();
        const cil = najdi(e.clientX - r.left, e.clientY - r.top);
        if (cb.naVyber) cb.naVyber(cil);
      }
      tah = null;
    };
    canvas.addEventListener('pointerup', konec);
    canvas.addEventListener('pointercancel', konec);
    canvas.addEventListener('dblclick', e => {
      const r = canvas.getBoundingClientRect();
      const cil = najdi(e.clientX - r.left, e.clientY - r.top);
      if (cil && cb.naDvojklik) cb.naDvojklik(cil);
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom *= e.deltaY < 0 ? 1.1 : 0.9; zoom = Math.max(0.2, Math.min(8, zoom)); prekresli(); }, { passive: false });

    return {
      nastav, kresli, prekresli, najdi,
      pohled(jak) { if (jak === 'zpet') { rotX = -0.45; rotY = 0.7; zoom = 1; panX = 0; panY = 0; } prekresli(); },
      get slozeni() { return s; },
    };
  }
  koren.PAPERCRAFT_3D = { vytvor };
})(typeof self !== 'undefined' ? self : this);
