/* ============================================================
   Mostní dílna – kreslení staveniště (pruty, síly, vozidla, zřícení,
   výuka). Nic nepočítá, jen ukazuje předaný stav. Krajina je na
   samostatném plátně pod mostem a překresluje se jen při změně pohledu;
   při jízdě se rozlišení plátna s mostem samo přizpůsobí rychlosti stroje.
   ============================================================ */
(function (koren) {
  'use strict';
  const M = koren.MOSTY;
  // barvy z proměnných webu, jen tah/tlak a materiály mají vlastní proměnné stránky (viz <style>)
  const JMENA = ['bg', 'bg-deep', 'bg-panel', 'bg-elevated', 'bg-control', 'text', 'text-muted', 'text-faint', 'border', 'border-strong', 'accent', 'on-accent', 'ok', 'warn', 'danger', 'tah', 'tlak', 'nula', 'drevo', 'voda'];
  const STROP_PX = 3.2e6;                 // nejvýš tolik bodů kreslit v pohybu (4K se tím zmenší asi na 2,6K)

  function platno(cv) {
    const hlavni = cv.getContext('2d'), zadni = document.createElement('canvas'), zc = zadni.getContext('2d', { alpha: false }); zadni.className = 'pozadi'; zadni.setAttribute('aria-hidden', 'true'); cv.before(zadni);
    let cx = hlavni, bok = null, B = {}, rgb = {}, z = 30, ox = 0, oy = 0, W = 0, H = 0, dpr = 1, meritko = 1, kvalita = 1, svetle = false, podpis = '', kraj = null, vozy = null, stavVoz = {}, popisky = [], vynechane = 0, dokresli = 0, naposled = '';
    function barvy() {
      const s = document.createElement('span'); s.style.display = 'none'; document.body.appendChild(s); const p = document.createElement('canvas'); p.width = p.height = 1; const c = p.getContext('2d', { willReadFrequently: true });
      for (const j of JMENA) { s.style.color = ''; s.style.color = `var(--${j})`; c.clearRect(0, 0, 1, 1); c.fillStyle = getComputedStyle(s).color; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; rgb[j] = [d[0], d[1], d[2]]; B[j] = `rgb(${d[0]},${d[1]},${d[2]})`; }
      s.remove(); svetle = document.documentElement.dataset.theme === 'light'; podpis = ''; vozy = null;
    }
    const mix = (a, b, t) => { const p = rgb[a], q = rgb[b]; t = Math.max(0, Math.min(1, t)); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`; };
    const pru = (a, t) => `rgba(${rgb[a].join(',')},${t})`, tmav = (b, t) => { const p = b.match(/\d+/g).map(Number); return `rgb(${p.slice(0, 3).map(v => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t)).join(',')})`; };
    const X = x => x * z + ox, Y = y => -y * z + oy, doSveta = (px, py) => [(px - ox) / z, -(py - oy) / z];
    function rozmer(pohyb) {
      const r = cv.getBoundingClientRect(); dpr = Math.min(3, devicePixelRatio || 1); W = Math.max(1, r.width); H = Math.max(1, r.height);
      meritko = dpr * (pohyb ? Math.min(1, Math.sqrt(STROP_PX / (W * H * dpr * dpr))) * kvalita : 1); const w = Math.round(W * meritko), h = Math.round(H * meritko);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; return true; } return false;
    }
    /** Hlášení délky snímků za jízdy: pomalý stroj dostane hrubší plátno. */
    let snimky = [];
    function mereni(ms) { if (ms > 250) return; snimky.push(ms); if (snimky.length < 24) return; const s = snimky.sort((a, b) => a - b)[12]; snimky = []; if (s > 25 && kvalita > 0.5) kvalita = Math.max(0.5, kvalita * 0.8); }
    function celek(m, dole) {              // celé staveniště do okna; dole = výška pruhu s ovládáním
      rozmer(); const t = m.teren, nej = m.uzly.reduce((a, u) => Math.max(a, u[1]), 0), nejm = m.uzly.reduce((a, u) => Math.min(a, u[1]), 0), kot = m.kotvy.map(k => k[1]);
      const x0 = Math.min(t.xmin, 0) - Math.max(1.5, t.L * 0.09), x1 = Math.max(t.xmax, t.L) + Math.max(1.5, t.L * 0.09), y0 = Math.max(-t.hloubka - 0.4, Math.min(nejm, -t.voda, ...kot) - 1.6), y1 = Math.max(Math.min(t.ymax, t.L * 0.3) + 0.8, nej + 1.2, (t.y1 || 0) + 3.2, 3.2);
      const v = H - (dole || 0); z = Math.min(W / (x1 - x0), (v - 44) / (y1 - y0)); ox = W / 2 - z * (x0 + x1) / 2; oy = 40 + (v - 44) / 2 + z * (y0 + y1) / 2;
    }
    function lupa(px, py, k) { const [x, y] = doSveta(px, py); z = Math.max(4, Math.min(220, z * k)); ox = px - x * z; oy = py + y * z; }
    function posun(dx, dy) { ox += dx; oy += dy; }

    /* ---------- krajina na zadním plátně ---------- */
    function pozadi(m) {
      const mista = JSON.stringify([m.teren, m.kotvy, m.krajina, m.vozidlo === 'vlak' || m.vozidlo === 'lokomotiva', svetle]), pohled = [z, ox, oy, W, H, dpr].join(), sig = mista + pohled; if (sig === podpis) return;
      // při posouvání a přibližování hrubší obraz, po chvilce klidu přesný
      const tahne = podpis && naposled !== pohled && performance.now() - dokresli < 140; naposled = pohled; dokresli = performance.now(); podpis = sig;
      const k = dpr * Math.min(1, Math.sqrt((tahne ? 0.7e6 : 9e6) / (W * H * dpr * dpr))), w = Math.round(W * k), h = Math.round(H * k); if (zadni.width !== w || zadni.height !== h) { zadni.width = w; zadni.height = h; }
      zc.setTransform(k, 0, 0, k, 0, 0); zc.lineCap = 'butt'; zc.setLineDash([]); kraj = koren.MOSTY_KRAJINA.nakresli({ cx: zc, m, X, Y, z, ox, W, H, svetle, pozadi: B['bg'] });
      if (tahne) { clearTimeout(pozadi.cas); pozadi.cas = setTimeout(() => { podpis = ''; dokresli = 0; pozadi(m); }, 160); }
    }

    const cara = (b, sirka, barva, zav) => { cx.beginPath(); b.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); if (zav) cx.closePath(); cx.lineWidth = sirka; cx.strokeStyle = barva; cx.stroke(); };
    const plocha = (b, barva) => { cx.beginPath(); b.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); cx.closePath(); cx.fillStyle = barva; cx.fill(); };
    const kruh = (x, y, r, vypln, obrys, w) => { cx.beginPath(); cx.arc(x, y, r, 0, 7); if (vypln) { cx.fillStyle = vypln; cx.fill(); } if (obrys) { cx.strokeStyle = obrys; cx.lineWidth = w || 1.6; cx.stroke(); } };
    const pismo = o => `${o.tuc ? '700 ' : '600 '}${o.v || 11}px system-ui, sans-serif`;
    function popisek(t, x, y, o) {
      o = o || {}; cx.font = pismo(o); cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const w = cx.measureText(t).width + 8, h = (o.v || 11) + 6;
      if (o.x0 != null) x = Math.max(o.x0 + w / 2, Math.min(W - w / 2 - 2, x));
      cx.fillStyle = o.pozadi || pru('bg-panel', 0.88); cx.beginPath(); cx.roundRect(x - w / 2, y - h / 2, w, h, 4); cx.fill();
      if (o.ram) { cx.strokeStyle = o.ram; cx.lineWidth = 1; cx.stroke(); }
      cx.fillStyle = o.barva || B.text; cx.fillText(t, x, y + 0.5);
    }

    /* ---------- voda v pohybu, zakázaný prostor, mřížka, podpory ---------- */
    function vlnky(m, cas) {
      if (!kraj) return; const t = m.teren, a = Math.max(-5, X(0)), b = Math.min(W + 5, X(t.L)), s = b - a; if (s < 20 || kraj.dno - kraj.hv < 6) return; cx.strokeStyle = svetle ? 'rgba(255,255,255,.5)' : 'rgba(170,205,235,.22)'; cx.lineWidth = 1.4; cx.lineCap = 'round'; cx.beginPath();
      for (let i = 0; i < 16; i++) { const px = a + ((i * 97.3 + cas * (5 + i % 3 * 4)) % s), py = kraj.hv + (i % 2 ? 3 + (i * 37 % 100) / 100 * Math.min(26, (kraj.dno - kraj.hv) * 0.5) : -2 - (i * 53 % 100) / 100 * Math.min(18, z * 0.6)), d = Math.min(b - px, 10 + i % 4 * 6); cx.moveTo(px, py); cx.lineTo(px + d, py); } cx.stroke(); cx.lineCap = 'butt';
    }
    function prekazky(m) {
      for (const o of m.prekazky || []) { const a = X(Math.min(o[0], o[2])), b = X(Math.max(o[0], o[2])), c = Y(Math.max(o[1], o[3])), d = Y(Math.min(o[1], o[3])); cx.save(); cx.beginPath(); cx.rect(a, c, b - a, d - c); cx.clip(); cx.strokeStyle = pru('warn', 0.18); cx.lineWidth = 6; for (let x = a - (d - c); x < b; x += 22) { cx.beginPath(); cx.moveTo(x, d); cx.lineTo(x + d - c, c); cx.stroke(); } cx.restore(); cx.setLineDash([7, 5]); cx.strokeStyle = B.warn; cx.lineWidth = 1.5; cx.strokeRect(a, c + 1, b - a, d - c); cx.setLineDash([]); if (o[4]) popisek(o[4], (a + b) / 2, Math.min(d - 12, Y(-m.teren.voda) - 14), { barva: B.warn }); }
    }
    function mrizka(m) {
      const t = m.teren, r = Math.max(1.1, Math.min(2.2, z * 0.045)); if (m.krok * z < 7) return; cx.fillStyle = svetle ? 'rgba(20,30,45,.38)' : 'rgba(225,235,250,.42)'; cx.beginPath();
      for (let x = Math.ceil(t.xmin / m.krok) * m.krok; x <= t.xmax + 1e-6; x += m.krok) for (let y = Math.ceil(t.ymin / m.krok) * m.krok; y <= t.ymax + 1e-6; y += m.krok) if (!M.vTerenu(m, x, y) && !(m.prekazky || []).some(o => x > Math.min(o[0], o[2]) && x < Math.max(o[0], o[2]) && y > Math.min(o[1], o[3]) && y < Math.max(o[1], o[3]))) { cx.moveTo(X(x) + r, Y(y)); cx.arc(X(x), Y(y), r, 0, 7); }
      cx.fill();
    }
    function podpory(m) {
      for (const [x, y, typ] of m.kotvy) {
        const px = X(x), py = Y(y), v = Math.max(9, Math.min(17, z * 0.42)), uz = M.najdiUzel(m, x, y) >= 0; cx.globalAlpha = uz ? 1 : 0.8;
        cx.beginPath(); cx.moveTo(px, py); cx.lineTo(px - v * 0.62, py + v); cx.lineTo(px + v * 0.62, py + v); cx.closePath(); cx.fillStyle = B['bg-panel']; cx.fill(); cx.strokeStyle = B.text; cx.lineWidth = 1.8; cx.stroke();
        if (typ === 'k') { for (const q of [-0.36, 0, 0.36]) kruh(px + q * v, py + v + 2.6, 2, B['bg-panel'], B.text, 1.3); cara([[px - v * 0.75, py + v + 5.4], [px + v * 0.75, py + v + 5.4]], 1.8, B.text); }
        else for (let i = -2; i <= 2; i++) cara([[px + i * v * 0.3, py + v], [px + i * v * 0.3 - 4, py + v + 5]], 1.2, B.text);
        kruh(px, py, uz ? 3 : 5, uz ? B.text : B['bg-panel'], B.text, 1.8); cx.globalAlpha = 1;
      }
    }

    /* ---------- pruty ---------- */
    const sirkaPrutu = q => q.lano ? Math.max(2, Math.min(4, q.vyska * z * 1.6)) : Math.max(3.5, Math.min(26, q.vyska * z));
    function prut(a, b, q, o) {
      const w = sirkaPrutu(q), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; let nx = -dy / l, ny = dx / l; if (ny > 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; }   // normála míří vzhůru (ke světlu)
      const zakl = q.mat === 'drevo' ? 'drevo' : 'nula'; let f = B[zakl]; const u = d => [[a[0] + nx * d, a[1] + ny * d], [b[0] + nx * d, b[1] + ny * d]];
      if (o.v != null && o.N != null && Math.abs(o.N) > 50) f = mix(zakl, o.N > 0 ? 'tah' : 'tlak', 0.3 + 0.7 * Math.min(1, o.v));
      const obrys = svetle ? 'rgba(25,30,40,.85)' : 'rgba(5,8,14,.9)'; cx.lineCap = q.lano ? 'round' : 'butt';
      if (q.deck) {                         // podélník a na něm vozovka
        const h = Math.max(5, w), p1 = u(-h * 0.25), p2 = u(-h); plocha([p1[0], p1[1], p2[1], p2[0]], f); cara(u(-h * 0.42), Math.max(1, h * 0.16), tmav(f, 0.35)); cara(u(-h * 0.92), Math.max(1, h * 0.16), tmav(f, -0.35)); cara([p1[0], p1[1], p2[1], p2[0]], 1.1, obrys, true);
        cara(u(0), Math.max(3, h * 0.42), svetle ? '#4b4f58' : '#23262d'); cara(u(Math.max(1.5, h * 0.2)), 1.2, svetle ? '#9aa0ab' : '#5d6572');
      } else {
        cara([a, b], w + 2.2, o.vybran ? B.accent : obrys); cara([a, b], Math.max(1.5, w), f);
        if (q.lano) cara([a, b], 1, 'rgba(255,255,255,.35)');
        else if (w >= 4) {
          cara(u(w * 0.27), Math.max(1, w * 0.2), tmav(f, 0.36)); cara(u(-w * 0.36), Math.max(1, w * 0.22), tmav(f, -0.3));
          if (q.mat === 'drevo' && w > 6) { cx.setLineDash([9, 6, 3, 5]); cara(u(-w * 0.05), 1, 'rgba(60,35,15,.55)'); cx.setLineDash([]); } else if (q.mat === 's355' && w > 5) cara([a, b], 1.3, svetle ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.55)');
        }
      }
      if (o.vybran) { cx.setLineDash([6, 4]); cara([a, b], w + 9, pru('accent', 0.55)); cx.setLineDash([]); }
      if (o.v > 1) { cx.globalAlpha = 0.45 + 0.4 * Math.sin(o.cas * 7); cara([a, b], w + 8, B.danger); cx.globalAlpha = 1; }
      cx.lineCap = 'butt';
    }
    /** Druhý (zadní) nosník a plocha mostovky: jen při jízdě a zřícení, při stavbě by rušily. seznam = [{a, b, q}] v bodech plátna. */
    const zadX = () => z * 0.62, zadY = () => -z * 0.3;
    function hloubka(seznam) {
      const dx = zadX(), dy = zadY(), barvaZ = svetle ? 'rgba(92,102,118,.8)' : 'rgba(70,82,100,.8)', p = c => [c[0] + dx, c[1] + dy];
      for (const s of seznam) if (!s.q.deck) cara([p(s.a), p(s.b)], Math.max(2, sirkaPrutu(s.q) * 0.75), s.q.mat === 'drevo' ? (svetle ? 'rgba(140,108,70,.85)' : 'rgba(100,78,52,.85)') : barvaZ);
      for (const s of seznam) if (s.q.deck) { plocha([s.a, s.b, p(s.b), p(s.a)], svetle ? '#646972' : '#2c3038'); cara([[s.a[0] + dx * 0.5, s.a[1] + dy * 0.5], [s.b[0] + dx * 0.5, s.b[1] + dy * 0.5]], 1, 'rgba(255,255,255,.28)'); cara([p(s.a), p(s.b)], Math.max(2, z * 0.07), svetle ? '#8d949e' : '#4b5360'); cara([s.a, p(s.a)], 1, 'rgba(0,0,0,.35)'); }
    }

    /* ---------- vozidla ---------- */
    /** kola = pole [x,y] dotyku náprav (ve světě), typ vozidla */
    function vozidlo(typ, kola, cas, dxPx, dyPx) {
      const v = M.VOZIDLA[typ]; if (!v) return; if (!vozy || stavVoz.cx !== cx || stavVoz.svetle !== svetle) { stavVoz = { cx, svetle, krok: 0 }; vozy = koren.MOSTY_VOZIDLA(cx, stavVoz); } stavVoz.krok = cas; cx.save(); cx.translate(dxPx || 0, dyPx || 0);
      const lezi = kola[0], zad = kola[kola.length - 1]; if (kola.length > 1 && typ !== 'pruvod') { cx.strokeStyle = 'rgba(0,0,0,.32)'; cx.lineWidth = Math.max(2, z * 0.13); cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(X(zad[0]) - z * 0.4, Y(zad[1]) - 1); for (let i = kola.length - 1; i >= 0; i--) cx.lineTo(X(kola[i][0]), Y(kola[i][1]) - 1); cx.lineTo(X(lezi[0]) + z * 0.6, Y(lezi[1]) - 1); cx.stroke(); cx.lineCap = 'butt'; }
      v.casti.slice().reverse().forEach((cast, ri) => {
        const ci = v.casti.length - 1 - ri, p = kola[cast[0]], q = kola[cast[cast.length - 1]]; if (!p) return;
        const uhel = cast.length > 1 ? Math.atan2(p[1] - q[1], p[0] - q[0]) : typ === 'traktor' && ci ? Math.atan2(kola[1][1] - p[1], kola[1][0] - p[0]) : 0, r = typ === 'pruvod' ? 0 : typ === 'osobni' ? 0.33 : v.vlak ? 0.46 : 0.48;
        cx.save(); cx.translate(X(p[0]), Y(p[1])); cx.scale(z, -z); cx.rotate(uhel); const T = vozy[typ + ci] || vozy[typ]; if (T) T(typ === 'pruvod' ? cast[0] : 0); cx.restore(); cx.lineCap = 'butt';
        if (r) for (const i of cast) {
          const k = kola[i], rr = (typ === 'traktor' && i === 1 ? 0.8 : r) * z, px = X(k[0]), py = Y(k[1]) - rr, a = -k[0] / (rr / z);
          kruh(px, py, rr, v.vlak ? (svetle ? '#6c737d' : '#4a525d') : '#1b1d22', svetle ? '#0f1115' : '#05070a', Math.max(1, z * 0.035)); if (!v.vlak) kruh(px, py, rr * 0.8, null, 'rgba(255,255,255,.12)', 1);
          kruh(px, py, rr * (v.vlak ? 0.78 : 0.56), typ === 'traktor' ? '#e0b43a' : svetle ? '#c3c9d1' : '#8c96a3', 'rgba(0,0,0,.5)', 1); if (rr > 5) { cx.strokeStyle = 'rgba(0,0,0,.45)'; cx.lineWidth = Math.max(1, rr * 0.1); cx.beginPath(); for (let n = 0; n < 5; n++) { const w = a + n * Math.PI * 0.4; cx.moveTo(px + Math.cos(w) * rr * 0.16, py + Math.sin(w) * rr * 0.16); cx.lineTo(px + Math.cos(w) * rr * 0.5, py + Math.sin(w) * rr * 0.5); } cx.stroke(); } kruh(px, py, rr * 0.15, '#2b2f36');
        }
      });
      cx.restore();
    }

    /* ---------- čísla sil: nejdůležitější první, nic se nesmí překrývat ---------- */
    function cislaSil(o, bod) {
      const m = o.most, obs = [], jen = o.vyuka && o.vyuka.cisla, kand = []; popisky = []; vynechane = 0; const mensi = W < 520 ? 10 : 11;
      m.pruty.forEach((p, i) => { if (jen && !jen.has(i)) return; const N = jen && o.vyuka.hodnoty && o.vyuka.hodnoty.has(i) ? o.vyuka.hodnoty.get(i) : o.st.N[i], q = M.PROFILY[p[2]]; if (Math.abs(N) < 50 && !q.deck && o.vybrPrut !== i && !jen) return; const a = bod(p[0]), b = bod(p[1]); kand.push({ i, N, deck: q.deck, a, b, l: Math.hypot(a[0] - b[0], a[1] - b[1]), w: sirkaPrutu(q), d: (o.vybrPrut === i ? 1e6 : 0) + (jen ? 1e3 : 0) + (o.st.vyuziti[i].v === Infinity ? 1e3 : o.st.vyuziti[i].v) }); });
      kand.sort((a, b) => b.d - a.d); for (const q of m.uzly.keys()) { const [px, py] = bod(q); obs.push([px - 4, py - 4, px + 4, py + 4]); }
      for (const k of kand) {
        const text = o.cisloSily(k.N), v = k.l < 60 ? Math.min(10, mensi) : mensi; cx.font = pismo({ v }); const w = cx.measureText(text).width + 8, h = v + 6, sx = k.b[0] - k.a[0], sy = k.b[1] - k.a[1]; let misto = null;
        const nx = -sy / (k.l || 1), ny = sx / (k.l || 1), pod = k.w + h / 2 + 3; if (k.l >= 16) for (const t of [0.5, 0.4, 0.6, 0.3, 0.7]) { for (const [ex, ey] of k.deck ? [[0, pod], [0, pod + h + 2], [0, -h]] : [[0, 0], [nx * h * 0.8, ny * h * 0.8], [-nx * h * 0.8, -ny * h * 0.8]]) { const x = k.a[0] + sx * t + ex, y = k.a[1] + sy * t + ey, r = [x - w / 2 - 1, y - h / 2 - 1, x + w / 2 + 1, y + h / 2 + 1]; if (r[0] < 0 || r[2] > W || r[1] < 0 || r[3] > H) continue; if (!obs.some(q => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1])) { misto = { x, y, r }; break; } } if (misto) break; }
        if (!misto) { const mx = (k.a[0] + k.b[0]) / 2, my = (k.a[1] + k.b[1]) / 2; if (mx > 0 && mx < W && my > 0 && my < H) vynechane++; continue; }
        obs.push(misto.r); popisky.push({ prut: k.i, r: misto.r, text }); popisek(text, misto.x, misto.y, { barva: Math.abs(k.N) < 500 ? B['text-muted'] : k.N > 0 ? B.tah : B.tlak, v, ram: o.vybrPrut === k.i ? B.accent : null });
      }
    }

    /* ---------- výuka: šipky sil, řez, příčinková čára ---------- */
    function sipka(x, y, dx, dy, barva, text) {   // od bodu ve směru (dx, dy) v bodech plátna
      const l = Math.hypot(dx, dy); if (l < 1) return; const ux = dx / l, uy = dy / l, ex = x + dx, ey = y + dy; cx.lineCap = 'round'; cara([[x, y], [ex - ux * 7, ey - uy * 7]], 6.5, pru('bg-panel', 0.85)); cara([[x, y], [ex - ux * 7, ey - uy * 7]], 3.4, barva); cx.lineCap = 'butt'; plocha([[ex, ey], [ex - ux * 12 - uy * 6, ey - uy * 12 + ux * 6], [ex - ux * 12 + uy * 6, ey - uy * 12 - ux * 6]], barva); if (text) popisek(text, ex + ux * 16 + (Math.abs(ux) < 0.3 ? 26 : 0), ey + uy * 12, { barva, tuc: true, x0: 2 });
    }
    function vyukaNad(v) {
      if (v.rez) { const b = v.rez.map(q => [X(q[0]), Y(q[1])]).sort((a, c) => a[1] - c[1]), p = b[0], q = b[b.length - 1], sm = b.length > 1 && Math.hypot(q[0] - p[0], q[1] - p[1]) > 1 ? [(q[0] - p[0]) / Math.hypot(q[0] - p[0], q[1] - p[1]), (q[1] - p[1]) / Math.hypot(q[0] - p[0], q[1] - p[1])] : [0, 1], c = [[p[0] - sm[0] * 46, p[1] - sm[1] * 46], ...b, [q[0] + sm[0] * 46, q[1] + sm[1] * 46]]; cara(c, 7, pru('bg-panel', 0.8)); cx.setLineDash([14, 5, 3, 5]); cara(c, 3, B.warn); cx.setLineDash([]); }
      if (v.bod) { const x = X(v.bod[0]), y = Y(v.bod[1]); kruh(x, y, 9, pru('bg-panel', 0.85), B.warn, 2.5); kruh(x, y, 3, B.warn); if (x > -20 && x < W + 20) popisek('O', x + 16, y - 14, { barva: B.warn, tuc: true, v: 13 }); }
      if (v.uzel != null && v.poloha) kruh(X(v.poloha[0]), Y(v.poloha[1]), 13, null, B.accent, 3);
      for (const s of v.sipky || []) { const l = Math.hypot(s.F[0], s.F[1]); if (l < 1) continue; const d = 30 + 44 * Math.min(1, l / (v.nejF || l)), x = X(s.od[0]), y = Y(s.od[1]), ux = s.F[0] / l, uy = -s.F[1] / l, k = s.k ? 14 : 0; if (s.k) sipka(x - ux * (d + k), y - uy * (d + k), ux * d, uy * d, B[s.barva], s.text); else sipka(x + ux * 9, y + uy * 9, ux * d, uy * d, B[s.barva], s.text); }
      if (v.cara) {
        const b = v.cara, ma = Math.max(1e-6, ...b.map(q => Math.abs(q[1]))), vy = Math.min(H * 0.17, 90), nula = Math.min(H - vy - 64, Math.max(...b.map(q => Y(0)), 0) + vy + 26), yy = e => nula - e / ma * vy;
        cx.fillStyle = pru('bg-panel', 0.72); cx.beginPath(); cx.roundRect(X(b[0][0]) - 10, nula - vy - 12, X(b[b.length - 1][0]) - X(b[0][0]) + 20, 2 * vy + 24, 8); cx.fill();
        for (const zn of [1, -1]) { cx.save(); cx.beginPath(); cx.rect(-10, zn > 0 ? nula - vy - 4 : nula, W + 20, vy + 4); cx.clip(); plocha([[X(b[0][0]), nula], ...b.map(q => [X(q[0]), yy(q[1])]), [X(b[b.length - 1][0]), nula]], pru(zn > 0 ? 'tah' : 'tlak', 0.42)); cx.restore(); }
        cara([[X(b[0][0]), nula], [X(b[b.length - 1][0]), nula]], 1.4, B['text-muted']); cara(b.map(q => [X(q[0]), yy(q[1])]), 2.6, B.text); for (const q of b) kruh(X(q[0]), yy(q[1]), 2.6, B.text);
        let min = -1e9; for (const n of (v.napravy || []).slice().sort((p, q) => p.x - q.x)) { const x = X(n.x), y = yy(n.eta); cx.setLineDash([3, 4]); cara([[x, Y(0)], [x, y]], 1.2, B.accent); cx.setLineDash([]); kruh(x, y, 4.5, B.accent, B['bg-panel'], 1.5); if (x - min > 40) { popisek(o_cislo(n.eta), x, y + (n.eta >= 0 ? -14 : 15), { v: 10.5, barva: B.accent }); min = x; } }
      }
    }
    let o_cislo = e => e.toFixed(2);

    /* ---------- celý obraz ----------
       o = { most, st (statika), poloha, volby:{sily,cisla,pruhyb,mrizka}, zvetseni, vybrPrut, vybrUzel, nahled:{a,b,pid,ok,text}, kurzor, mechanismus, zriceni, castice, cas,
             stavba, pohyb (běží animace), chybne:Set, posunuti: [[ux,uy]…] v metrech (tvar kmitu), vyuka: {…} } */
    function kresli(o) {
      rozmer(o.pohyb); const m = o.most, cas = o.cas; pozadi(m); if (o.cisloEta) o_cislo = o.cisloEta;
      cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); cx.setTransform(meritko, 0, 0, meritko, 0, 0); cx.lineJoin = 'round'; vlnky(m, cas); prekazky(m);
      if (o.stavba && o.volby.mrizka && !o.vyuka) mrizka(m);
      const zv = o.zvetseni || 0, u = o.st && o.st.ok ? o.st.u : null, P = o.posunuti, bod = i => P ? [X(m.uzly[i][0] + P[i][0]), Y(m.uzly[i][1] + P[i][1])] : u && zv ? [X(m.uzly[i][0] + u[2 * i] * zv), Y(m.uzly[i][1] + u[2 * i + 1] * zv)] : [X(m.uzly[i][0]), Y(m.uzly[i][1])], V = o.vyuka; popisky = []; vynechane = 0;
      if (o.zriceni) { zriceni(o); }
      else {
        const jede = !o.stavba && o.poloha != null, ma = o.poloha != null && M.VOZIDLA[m.vozidlo];
        if (jede) hloubka(m.pruty.map(p => ({ a: bod(p[0]), b: bod(p[1]), q: M.PROFILY[p[2]] })));
        if (((u && zv) || P) && o.stavba) { cx.setLineDash([4, 5]); for (const p of m.pruty) cara([[X(m.uzly[p[0]][0]), Y(m.uzly[p[0]][1])], [X(m.uzly[p[1]][0]), Y(m.uzly[p[1]][1])]], 1.2, svetle ? 'rgba(20,30,45,.5)' : 'rgba(230,238,250,.45)'); cx.setLineDash([]); }
        if (jede && ma) vozidlo(m.vozidlo, kolaNa(o, zv, u), cas, zadX() * 0.5, zadY() * 0.5);
        podpory(m);
        const poradi = m.pruty.map((p, i) => i).sort((a, b) => (M.PROFILY[m.pruty[a][2]].deck ? 1 : 0) - (M.PROFILY[m.pruty[b][2]].deck ? 1 : 0));
        for (const i of poradi) { const p = m.pruty[i]; if (V && V.jasne && !V.jasne.has(i)) cx.globalAlpha = 0.3; prut(bod(p[0]), bod(p[1]), M.PROFILY[p[2]], { N: u ? (V && V.jasne && !V.jasne.has(i) ? 0 : o.st.N[i]) : null, v: u && !P ? Math.min(o.st.vyuziti[i].v, V ? 1 : Infinity) : o.chybne && o.chybne.has(i) ? 2 : null, vybran: o.vybrPrut === i, cas }); cx.globalAlpha = 1; if (V && V.nezname && V.nezname.has(i)) { cx.setLineDash([7, 5]); cara([bod(p[0]), bod(p[1])], sirkaPrutu(M.PROFILY[p[2]]) + 8, pru('accent', 0.8)); cx.setLineDash([]); } }
        if (o.mechanismus && o.stavba) { const k = 0.9 * Math.sin(cas * 2.2); cx.setLineDash([6, 5]); for (const p of m.pruty) { const f = i => [X(m.uzly[i][0] + o.mechanismus[i][0] * k), Y(m.uzly[i][1] + o.mechanismus[i][1] * k)]; cara([f(p[0]), f(p[1])], 2.4, B.danger); } cx.setLineDash([]); }
        m.uzly.forEach((q, i) => styk(...bod(i), o.vybrUzel === i, o.stavba));
        if (ma && o.stavba && !P) {          // při stavbě průsvitné, ať jsou vidět pruty za ním
          if (o.poloha > 0) {
            bok = bok || document.createElement('canvas'); if (bok.width !== cv.width || bok.height !== cv.height) { bok.width = cv.width; bok.height = cv.height; }
            const puv = cx; cx = bok.getContext('2d'); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, bok.width, bok.height); cx.setTransform(meritko, 0, 0, meritko, 0, 0); cx.lineJoin = 'round'; vozidlo(m.vozidlo, kolaNa(o, zv, u), cas); cx = puv; cx.globalAlpha = V ? 0.35 : 0.66; cx.drawImage(bok, 0, 0, W, H); cx.globalAlpha = 1;
          } else vozidlo(m.vozidlo, kolaNa(o, zv, u), cas);
        }
        if (V) vyukaNad(V);
        if ((V ? V.cisla : o.volby.sily) && u && !P) { cislaSil(o, bod); }
        if (o.volby.cisla || (V && V.uzly)) m.uzly.forEach((q, i) => { const [px, py] = bod(i); popisek(String(i + 1), px + 11, py - 13, { v: 10, barva: B['text-muted'] }); });
      }
      for (const c of o.castice || []) { cx.globalAlpha = Math.max(0, Math.min(1, c.z)); cx.fillStyle = c.barva || (c.b === 'voda' ? (svetle ? '#e4f3fa' : '#8fc3df') : B[c.b]); cx.beginPath(); if (c.hran) cx.rect(X(c.x) - c.r, Y(c.y) - c.r * 0.6, c.r * 2, c.r * 1.2 * Math.abs(Math.sin(cas * 6 + c.r))); else cx.arc(X(c.x), Y(c.y), c.r, 0, 7); cx.fill(); } cx.globalAlpha = 1;
      if (o.nahled) { const a = o.nahled.a, b = o.nahled.b; kruh(X(a[0]), Y(a[1]), 8, null, B.accent, 2.5); if (b && (a[0] !== b[0] || a[1] !== b[1])) { const bar = o.nahled.ok ? B.accent : B.danger; cx.setLineDash([8, 5]); cara([[X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])]], 4, bar); cx.setLineDash([]); kruh(X(b[0]), Y(b[1]), 6, bar); popisek(o.nahled.text, (X(a[0]) + X(b[0])) / 2, (Y(a[1]) + Y(b[1])) / 2 - 16, { barva: bar, ram: bar, x0: 2 }); } }
      if (o.kurzor) kruh(X(o.kurzor[0]), Y(o.kurzor[1]), 6, null, B.accent, 2);
    }
    function styk(px, py, vybran, stavba) {        // styčníkový plech se šroubem
      const r = Math.max(3, Math.min(7, z * 0.13)); kruh(px, py, r, stavba ? B['bg-panel'] : svetle ? '#aab1bb' : '#6d7785', svetle ? '#1f242d' : stavba ? B.text : '#0a0d13', 1.6); if (!stavba && r > 3.5) kruh(px, py, r * 0.4, svetle ? '#4c545f' : '#262c35'); if (vybran) kruh(px, py, r + 6, null, B.accent, 2.5);
    }
    function kolaNa(o, zv, u) {
      const m = o.most, t = m.teren, tr = o.st && o.st.trasa || M.trasa(m);
      return M.VOZIDLA[m.vozidlo].napravy.map(([d]) => { const x = o.poloha - d; if (x <= 0) return [x, 0]; if (x >= t.L) return [x, t.y1 || 0]; const q = tr.ok && M.usekV(tr.useky, x); if (!q) return [x, 0]; const k = (x - q.x0) / (q.x1 - q.x0), w = i => u ? u[2 * i + 1] * zv : 0; return [x, q.y0 + w(q.a) + (q.y1 + w(q.b) - q.y0 - w(q.a)) * k]; });
    }
    function zriceni(o) {
      const s = o.zriceni, m = o.most, b = s.body, P = q => [X(q.x), Y(q.y)], zive = s.vazby.filter(v => v.cela && v.prut >= 0), R = koren.MOSTY_ZRICENI.R; hloubka(zive.map(v => ({ a: P(b[v.a]), b: P(b[v.b]), q: M.PROFILY[v.pid] })));
      if (s.kola.length) vozidlo(m.vozidlo, s.kola.map(i => [b[i].x, b[i].y - R]), o.cas, zadX() * 0.5, zadY() * 0.5); podpory(m);
      for (const deck of [false, true]) for (const v of zive) if (v.deck === deck) prut(P(b[v.a]), P(b[v.b]), M.PROFILY[v.pid], { N: v.N, v: v.kus ? 0 : v.N > 0 ? Math.min(1, v.N / v.tah) : v.tlak ? Math.min(1, -v.N / v.tlak) : 0, cas: 0 });
      for (const q of b) if (q.druh === 'uzel') styk(X(q.x), Y(q.y), false, false);
      const t = m.teren; cx.fillStyle = pru('voda', 0.5); cx.fillRect(X(0), Y(-t.voda), t.L * z, (t.hloubka - t.voda) * z);
    }
    /** Krajina i most v jednom obrázku (PNG). */
    function obrazek() { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const k = c.getContext('2d'); k.drawImage(zadni, 0, 0, c.width, c.height); k.drawImage(cv, 0, 0); return c; }
    return { cv, kresli, barvy, celek, lupa, posun, rozmer, doSveta, mereni, obrazek, naPlatno: (x, y) => [X(x), Y(y)], get z() { return z; }, get W() { return W; }, get H() { return H; }, get popisky() { return popisky; }, get vynechane() { return vynechane; }, get kvalita() { return kvalita; }, set kvalita(k) { kvalita = k; }, get zadni() { return zadni; } };
  }
  koren.MOSTY_KRESBA = { platno };
})(window);
