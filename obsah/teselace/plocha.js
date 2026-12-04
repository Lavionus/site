/* Teselace – plocha 2D jako grafika a editor hran.
   Grafika: dláždění přes celé plátno (dílky dodá cfg.dlazdice(obdélník světa)), palety, obrys, stínování, vnitřní kresba,
   shluk k tisku zvýrazněný s čísly, metamorfóza (pás, kde se buňka plynule mění v motiv – cfg.metamorfoza(posun)),
   omalovánky (jen obrysy), vykreslení plakátu do libovolného plátna (PNG) a SVG.
   Editor (escherovská teselace): uzly hran táhnout myší / prstem, vybraný uzel má táhla tečny (Bézier) – ostrý / hladký,
   dvojklik na hranu = nový uzel, dvojklik / pravé tlačítko na uzel = smazat, přichytávání do mřížky,
   režim kreslení vnitřní kresby myší (tahy v souřadnicích buňky), kolečko = zoom, tažení mimo uzly = posun. */
/* global TESEL_GEOM */
(function () {
  'use strict';
  const TG = () => window.TESEL_GEOM;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const PISMENA = 'ABCD';
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const tmavsi = (h, k) => { const c = hex(h); return `rgb(${c.map(x => Math.round(x * k)).join(',')})`; };
  const svetlejsi = (h, k) => { const c = hex(h); return `rgb(${c.map(x => Math.round(x + (255 - x) * k)).join(',')})`; };

  /** Vykreslí scénu do kontextu g (W × H px): pohled {s, cx, cy}, volby {p, o, dilky, paleta, omalovanky, okoli, cisla, k (měřítko čar)}. */
  function vykresliScenu(g, W, H, pohled, v) {
    const k = v.k || 1, p = v.p, o = v.o, pal = v.paleta, G = TG();
    const naObr = q => [pohled.cx + q[0] * pohled.s, pohled.cy - q[1] * pohled.s];
    const cesta = P => { g.beginPath(); P.forEach((q, i) => { const [x, y] = naObr(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.fillStyle = v.pozadi || '#fff'; g.fillRect(0, 0, W, H);
    const obrys = Math.max(0.6, p.grafika.obrys) * k, kresbaW = Math.max(1.3 * k, Math.min(6 * k, p.kresba.sirka * pohled.s * 0.85));
    const tah = v.omalovanky ? '#111' : (v.tah || '#1d1d24');
    const vShluku = new Set(o.shluk);
    const kresliDilek = (d, alfa, zvyr) => {
      const P = d.poly, barva = pal[(d.barva || 0) % pal.length];
      cesta(P);
      if (v.omalovanky) g.fillStyle = '#fff';
      else if (p.grafika.stin) {
        const b = G.obal(P), [x0, y0] = naObr([b[0], b[3]]), [x1, y1] = naObr([b[2], b[1]]);
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, svetlejsi(barva, 0.22)); gr.addColorStop(1, tmavsi(barva, 0.86));
        g.fillStyle = gr;
      } else g.fillStyle = barva;
      g.globalAlpha = alfa; g.fill();
      if (p.grafika.stin && !v.omalovanky) {   // vnitřní stín podél obrysu
        g.save(); g.clip(); g.lineWidth = 5 * k; g.strokeStyle = 'rgba(0,0,0,0.13)'; g.stroke(); g.restore();
      }
      // vnitřní kresba
      if (p.grafika.kresba && d.kresba) {
        const t = d.t === undefined ? 1 : d.t;
        if (t > 0.05) {
          g.globalAlpha = alfa * Math.min(1, t * 1.4);
          g.strokeStyle = v.omalovanky ? '#111' : tmavsi(barva, 0.38); g.fillStyle = g.strokeStyle; g.lineWidth = kresbaW; g.lineCap = 'round'; g.lineJoin = 'round';
          for (const C of d.kresba.cary) { g.beginPath(); C.forEach((q, i) => { const [x, y] = naObr(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
          for (const b of d.kresba.body) { const [x, y] = naObr(b); g.beginPath(); g.arc(x, y, Math.max(kresbaW * 0.7, b[2] * pohled.s), 0, 2 * Math.PI); g.fill(); }
        }
      }
      g.globalAlpha = alfa;
      cesta(P); g.strokeStyle = tah; g.lineWidth = zvyr ? obrys * 1.6 : obrys; g.lineJoin = 'round'; g.stroke();
      g.globalAlpha = 1;
    };
    if (v.dilky) for (const d of v.dilky) if (!vShluku.has(d)) kresliDilek(d, v.okoli === false ? 0 : 1, false);
    if (o.oblast && !v.metamorfoza) { cesta(o.oblast); g.setLineDash([6 * k, 4 * k]); g.strokeStyle = tah; g.lineWidth = 1.2 * k; g.stroke(); g.setLineDash([]); }
    if (!v.metamorfoza) for (const d of o.shluk) kresliDilek(d, 1, v.zvyraznitShluk);
    if (v.cisla && !v.metamorfoza) {
      g.font = `600 ${Math.round(12 * k)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const d of o.shluk) {
        const tr = o.tridy[d.tr], c = d.M && tr && tr.stredVepsany ? G.iso.bod(d.M, tr.stredVepsany) : d.c, [x, y] = naObr(c);
        const t = p.druh === 'kalibrace' ? String(d.vule).replace('.', ',') : String(d.cislo);
        g.lineWidth = 3 * k; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.strokeText(t, x, y); g.fillStyle = '#111'; g.fillText(t, x, y);
      }
    }
  }
  /** SVG plakátu (vektor): dílky s výplní a obrysem, kresba; obdélník světa ob → šířka sirkaMm. */
  function svgSceny(v, ob, sirkaMm) {
    const k = sirkaMm / (ob[2] - ob[0]), W = sirkaMm, H = (ob[3] - ob[1]) * k, n = x => (Math.round(x * 100) / 100).toString();
    const X = q => n((q[0] - ob[0]) * k), Y = q => n((ob[3] - q[1]) * k), pal = v.paleta, p = v.p;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}"><rect width="100%" height="100%" fill="#fff"/><g stroke-linejoin="round" stroke-linecap="round">`;
    const sw = n(Math.max(0.15, p.grafika.obrys * 0.18)), kw = n(Math.max(0.2, p.kresba.sirka * k * 0.6));
    for (const d of v.dilky) {
      const barva = v.omalovanky ? '#fff' : pal[(d.barva || 0) % pal.length];
      s += `<polygon points="${d.poly.map(q => X(q) + ',' + Y(q)).join(' ')}" fill="${barva}" stroke="#111" stroke-width="${sw}"/>`;
      if (p.grafika.kresba && d.kresba && (d.t === undefined || d.t > 0.05)) {
        const kc = v.omalovanky ? '#111' : tmavsi(barva, 0.38), op = d.t === undefined ? 1 : Math.min(1, d.t * 1.4);
        for (const C of d.kresba.cary) s += `<polyline points="${C.map(q => X(q) + ',' + Y(q)).join(' ')}" fill="none" stroke="${kc}" stroke-width="${kw}" opacity="${n(op)}"/>`;
        for (const b of d.kresba.body) s += `<circle cx="${X(b)}" cy="${Y(b)}" r="${n(Math.max(b[2] * k, 0.3))}" fill="${kc}" opacity="${n(op)}"/>`;
      }
    }
    return s + '</g></svg>';
  }

  function vytvor(platno, cfg) {
    const g = platno.getContext('2d');
    const stav = { okoli: true, cisla: true, k: 0, j: -1, hover: null, kreslit: false, prichytit: false, omalovanky: false, posun: 0 };
    let p = null, o = null, pohled = null, klicPohledu = '', tah = null, dilky = null, klicDilku = '';

    const dpr = () => window.devicePixelRatio || 1;
    function prizpusob() {
      const r = platno.getBoundingClientRect(), k = dpr();
      const w = Math.max(10, Math.round(r.width * k)), h = Math.max(10, Math.round(r.height * k));
      if (platno.width !== w || platno.height !== h) { platno.width = w; platno.height = h; }
    }
    const naObr = q => [pohled.cx + q[0] * pohled.s, pohled.cy - q[1] * pohled.s];
    const naSvet = (x, y) => [(x - pohled.cx) / pohled.s, (pohled.cy - y) / pohled.s];
    function vejdi(b) {
      const W = platno.width, H = platno.height, k = dpr();
      const sx = (W - 40 * k) / Math.max(1, b[2] - b[0]), sy = (H - 90 * k) / Math.max(1, b[3] - b[1]);
      const s = Math.max(0.05, Math.min(sx, sy));
      pohled = { s, cx: W / 2 - s * (b[0] + b[2]) / 2, cy: H / 2 + 20 * k + s * (b[1] + b[3]) / 2 };
    }
    const oblastPohledu = () => { const a = naSvet(0, platno.height), b = naSvet(platno.width, 0); return [a[0], a[1], b[0], b[1]]; };
    const R = () => (o && o.R) || [1, 0, 0, 1, 0, 0];
    const Ri = () => TG().iso.inv(R());
    /** Upravitelné hrany: [{k, i, va, vb, C}] (k = křivka, i = hrana základní buňky; va, vb v souřadnicích buňky). */
    function hranyEditoru() {
      if (!o || !o.zaklad) return [];
      const z = o.zaklad, out = [];
      z.H.forEach((h, i) => { const k = h.volna !== undefined ? h.volna : h.C; if (k !== undefined) out.push({ k, i, va: z.V[i], vb: z.V[(i + 1) % z.V.length], C: h.C !== undefined }); });
      return out;
    }
    const bodHrany = (e, q) => TG().iso.bod(R(), TG().naHranu(e.va, e.vb, [[q[0], q[1]]])[0]);
    const snap = x => (stav.prichytit ? Math.round(x * 40) / 40 : x);
    function uwZeSveta(e, q0) {
      const q = TG().iso.bod(Ri(), q0), dx = e.vb[0] - e.va[0], dy = e.vb[1] - e.va[1], l2 = dx * dx + dy * dy;
      let u = ((q[0] - e.va[0]) * dx + (q[1] - e.va[1]) * dy) / l2, w = ((q[0] - e.va[0]) * -dy + (q[1] - e.va[1]) * dx) / l2;
      if (e.C && u > 0.5) { u = 1 - u; w = -w; }
      u = snap(Math.min(e.C ? 0.49 : 0.99, Math.max(0.01, u))); w = snap(Math.min(0.6, Math.max(-0.6, w)));
      return [Math.round(u * 1e4) / 1e4, Math.round(w * 1e4) / 1e4];
    }
    /** Táhlo tečny vybraného uzlu (Bézierův kontrolní bod = uzel ± tečna / 3), souřadnice hrany. */
    function tecna(e, j) {
      const B = [[0, 0]].concat(p.escher.krivky[e.k] || [], [[1, 0]]);
      return TG().tecnaUzlu(B, j + 1);
    }
    const tahla = (e, j) => {
      const q = p.escher.krivky[e.k][j], t = tecna(e, j);
      return [[q[0] + t[0] / 3, q[1] + t[1] / 3], [q[0] - t[0] / 3, q[1] - t[1] / 3]];
    };

    function kresli(p2, o2, novyPohled) {
      if (p2) p = p2;
      if (o2) o = o2;
      if (!p || !o) return;
      prizpusob();
      const k = dpr(), W = platno.width, H = platno.height;
      const kl = p.druh + '|' + (p.druh === 'sada' ? p.sada.typ : '') + '|' + Math.round(o.velikost || 0);
      if (!pohled || novyPohled || kl !== klicPohledu) {
        const b = o.oblast ? TG().obal(o.oblast) : o.obalShluku, m = (b[2] - b[0] + b[3] - b[1]) * 0.12;
        vejdi([b[0] - m, b[1] - m, b[2] + m, b[3] + m]);
        klicPohledu = kl;
      }
      const meta = p.druh === 'escher' && p.grafika.metamorfoza && cfg.metamorfoza;
      // dílky přes celé plátno (při změně pohledu / projektu znovu)
      const ob = oblastPohledu(), okraj = Math.sqrt(o.plochaPrumer || 100) * 1.5;
      const klD = JSON.stringify([ob.map(x => Math.round(x / okraj)), o.shluk.length, o.plochaShluku, meta ? stav.posun : 0, p.grafika, p.escher.kresba.length, p.escher.krivky]);
      if (meta) dilky = cfg.metamorfoza(stav.posun) || [];
      else if (klD !== klicDilku || !dilky) dilky = cfg.dlazdice ? cfg.dlazdice([ob[0] - okraj, ob[1] - okraj, ob[2] + okraj, ob[3] + okraj]) : o.vse;
      klicDilku = klD;
      if (meta && !novyPohled && dilky.length && kl + 'm' !== klicPohledu) {
        const b = [Infinity, Infinity, -Infinity, -Infinity];
        for (const d of dilky) { const x = TG().obal(d.poly); b[0] = Math.min(b[0], x[0]); b[1] = Math.min(b[1], x[1]); b[2] = Math.max(b[2], x[2]); b[3] = Math.max(b[3], x[3]); }
        vejdi(b); klicPohledu = kl + 'm';
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      vykresliScenu(g, W, H, pohled, { p, o, dilky, paleta: o.paleta, omalovanky: stav.omalovanky, okoli: stav.okoli, cisla: stav.cisla && !stav.kreslit, k, zvyraznitShluk: stav.okoli, metamorfoza: !!meta, pozadi: css('--bg-input') || '#fff', tah: '#1d1d24' });
      // editor hran escherovské teselace
      const tx = css('--text') || '#222', bg = css('--bg') || '#fff', akc = css('--accent') || '#36c', chyba = css('--danger') || '#c33';
      if (p.druh === 'escher' && o.zaklad && !meta) {
        const z = o.zaklad, Rm = R(), w = q => TG().iso.bod(Rm, q);
        const cestaS = P => { g.beginPath(); P.forEach((q, i) => { const [x, y] = naObr(w(q)); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); };
        cestaS(z.V); g.closePath(); g.setLineDash([4 * k, 4 * k]); g.strokeStyle = tx; g.globalAlpha = 0.6; g.lineWidth = 1 * k; g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
        const jedn = TG().jednoduchy(z.poly);
        const E = hranyEditoru(), edit = new Set(E.map(e => e.i));
        z.hrany.forEach((L, i) => {
          cestaS(L);
          const vyb = E.find(e => e.i === i && e.k === stav.k);
          g.strokeStyle = jedn ? akc : chyba; g.lineWidth = (vyb ? 3.4 : edit.has(i) ? 2.2 : 1.5) * k; g.setLineDash(edit.has(i) ? [] : [5 * k, 3 * k]); g.stroke(); g.setLineDash([]);
          const h = z.H[i], m = L[Math.floor(L.length / 2)], [x, y] = naObr(w(m));
          const t = h.volna !== undefined ? PISMENA[h.volna] : h.C !== undefined ? PISMENA[h.C] + '⟲' : PISMENA[(z.H[h.obraz].volna !== undefined ? z.H[h.obraz].volna : 0)] + '′';
          g.font = `600 ${Math.round(11 * k)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 3 * k; g.strokeStyle = bg; g.strokeText(t, x + 10 * k, y - 10 * k); g.fillStyle = akc; g.fillText(t, x + 10 * k, y - 10 * k);
        });
        if (!stav.kreslit) for (const e of E) {
          (p.escher.krivky[e.k] || []).forEach((q, j) => {
            const [x, y] = naObr(bodHrany(e, q)), vyb = e.k === stav.k, hov = stav.hover && stav.hover.k === e.k && stav.hover.j === j && !stav.hover.tahlo;
            const r = (vyb ? (hov ? 6 : 4.2) : 2.8) * k;
            g.beginPath();
            if (q.length === 3) g.rect(x - r, y - r, 2 * r, 2 * r); else g.arc(x, y, r, 0, 2 * Math.PI);
            g.fillStyle = vyb ? (j === stav.j ? tx : akc) : bg; g.fill(); g.lineWidth = 1.6 * k; g.strokeStyle = vyb ? bg : akc; g.stroke();
          });
          // táhla tečny vybraného uzlu
          if (e.k === stav.k && stav.j >= 0 && p.escher.krivky[e.k] && p.escher.krivky[e.k][stav.j] && p.escher.krivky[e.k][stav.j].length !== 3) {
            const q = p.escher.krivky[e.k][stav.j], [x0, y0] = naObr(bodHrany(e, q));
            for (const t of tahla(e, stav.j)) {
              const [x, y] = naObr(bodHrany(e, t));
              g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.strokeStyle = tx; g.lineWidth = 1.2 * k; g.stroke();
              g.beginPath(); g.arc(x, y, 4.5 * k, 0, 2 * Math.PI); g.fillStyle = bg; g.fill(); g.strokeStyle = tx; g.stroke();
            }
          }
        }
        for (const q of z.V) { const [x, y] = naObr(w(q)); g.beginPath(); g.arc(x, y, 3 * k, 0, 2 * Math.PI); g.fillStyle = tx; g.fill(); }
        if (stav.kreslit && tah && tah.kresba) {
          g.beginPath(); tah.kresba.forEach((q, i) => { const [x, y] = naObr(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
          g.strokeStyle = akc; g.lineWidth = 2.5 * k; g.lineCap = 'round'; g.stroke();
        }
      }
      // měřítko
      const mm = [5, 10, 20, 50, 100, 200, 500].find(x => x * pohled.s > 60 * k) || 1000;
      const x0 = 14 * k, y0 = H - 16 * k;
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x0 - 6 * k, y0 - 18 * k, mm * pohled.s + 60 * k, 24 * k);
      g.strokeStyle = '#111'; g.lineWidth = 1.5 * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + mm * pohled.s, y0); g.moveTo(x0, y0 - 4 * k); g.lineTo(x0, y0 + 2 * k); g.moveTo(x0 + mm * pohled.s, y0 - 4 * k); g.lineTo(x0 + mm * pohled.s, y0 + 2 * k); g.stroke();
      g.font = `${Math.round(11 * k)}px system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillStyle = '#111'; g.fillText(`${mm} mm`, x0 + 4 * k, y0 - 4 * k);
    }

    /* ---------- ovládání myší / dotykem ---------- */
    function zasah(x, y) {
      if (!p || p.druh !== 'escher' || !o || !o.zaklad || stav.kreslit) return null;
      const k = dpr();
      let best = null, bd = 11 * k;
      for (const e of hranyEditoru()) {
        (p.escher.krivky[e.k] || []).forEach((q, j) => {
          const [sx, sy] = naObr(bodHrany(e, q)), d = Math.hypot(sx - x, sy - y);
          if (d < bd + (e.k === stav.k ? 2 * k : 0)) { bd = d; best = { k: e.k, j, e }; }
        });
        if (e.k === stav.k && stav.j >= 0 && p.escher.krivky[e.k] && p.escher.krivky[e.k][stav.j] && p.escher.krivky[e.k][stav.j].length !== 3) {
          tahla(e, stav.j).forEach((t, s) => { const [sx, sy] = naObr(bodHrany(e, t)), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = { k: e.k, j: stav.j, e, tahlo: s ? -1 : 1 }; } });
        }
      }
      return best;
    }
    function hranaUBodu(x, y) {
      if (!p || p.druh !== 'escher' || !o || !o.zaklad) return null;
      const k = dpr(), q = TG().iso.bod(Ri(), naSvet(x, y)), z = o.zaklad;
      let best = null, bd = 10 * k / pohled.s;
      for (const e of hranyEditoru()) {
        const L = z.hrany[e.i];
        for (let i = 0; i < L.length - 1; i++) { const d = TG().dUsecky(q, L[i], L[i + 1]); if (d < bd) { bd = d; best = e; } }
      }
      return best;
    }
    const pozice = ev => { const r = platno.getBoundingClientRect(), k = dpr(); return [(ev.clientX - r.left) * k, (ev.clientY - r.top) * k]; };
    platno.addEventListener('pointerdown', ev => {
      if (ev.button === 2) return;
      const [x, y] = pozice(ev);
      platno.setPointerCapture(ev.pointerId);
      if (stav.kreslit && p && p.druh === 'escher') { tah = { kresba: [naSvet(x, y)], x, y }; ev.preventDefault(); return; }
      const h = zasah(x, y);
      if (h) { stav.k = h.k; if (!h.tahlo) stav.j = h.j; tah = { bod: h, x, y }; if (cfg.vybrano) cfg.vybrano(h.k, stav.j); kresli(); }
      else tah = { pan: true, x, y, cx: pohled.cx, cy: pohled.cy };
      ev.preventDefault();
    });
    platno.addEventListener('pointermove', ev => {
      const [x, y] = pozice(ev);
      if (!tah) {
        const h = zasah(x, y), pred = stav.hover;
        stav.hover = h;
        platno.style.cursor = stav.kreslit ? 'crosshair' : h ? 'grab' : hranaUBodu(x, y) ? 'copy' : 'default';
        if ((pred && !h) || (h && (!pred || pred.k !== h.k || pred.j !== h.j))) kresli();
        return;
      }
      if (tah.kresba) { const q = naSvet(x, y), l = tah.kresba[tah.kresba.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) * pohled.s > 3 * dpr()) { tah.kresba.push(q); kresli(); } return; }
      if (tah.pan) { pohled.cx = tah.cx + x - tah.x; pohled.cy = tah.cy + y - tah.y; kresli(); return; }
      platno.style.cursor = 'grabbing';
      const b = tah.bod, uw = uwZeSveta(b.e, naSvet(x, y)), q = p.escher.krivky[b.k][b.j];
      if (b.tahlo) {   // táhlo: tečna = 3 × (táhlo − uzel), druhé táhlo souměrně
        const t = [b.tahlo * 3 * (uw[0] - q[0]), b.tahlo * 3 * (uw[1] - q[1])].map(v => Math.round(Math.max(-2, Math.min(2, v)) * 1e4) / 1e4);
        cfg.zmenBod(b.k, b.j, [q[0], q[1], t[0], t[1]]);
      } else cfg.zmenBod(b.k, b.j, uw.concat(q.slice(2)));
    });
    const konec = () => {
      if (tah && tah.kresba && tah.kresba.length >= 2 && cfg.pridejTah) {
        const Rm = Ri(), a = p.escher.a;
        const B = TG().zjednodusLomenou(tah.kresba.map(q => TG().iso.bod(Rm, q)), 0.25).map(q => [Math.round(q[0] / a * 1e4) / 1e4, Math.round(q[1] / a * 1e4) / 1e4]);
        cfg.pridejTah(B);
      } else if (tah && tah.kresba && cfg.pridejTah) {   // klik = tečka (oko)
        const q = TG().iso.bod(Ri(), tah.kresba[0]), a = p.escher.a;
        cfg.pridejTah(null, { x: Math.round(q[0] / a * 1e4) / 1e4, y: Math.round(q[1] / a * 1e4) / 1e4, r: 0.03 });
      }
      if (tah && tah.bod && cfg.konecTahu) cfg.konecTahu();
      tah = null; kresli();
    };
    platno.addEventListener('pointerup', konec);
    platno.addEventListener('pointercancel', konec);
    platno.addEventListener('dblclick', ev => {
      if (stav.kreslit) return;
      const [x, y] = pozice(ev), h = zasah(x, y);
      if (h && !h.tahlo) { cfg.smazBod(h.k, h.j); stav.hover = null; stav.j = -1; return; }
      const e = hranaUBodu(x, y);
      if (!e) return;
      const q = uwZeSveta(e, naSvet(x, y)), B = p.escher.krivky[e.k] || [];
      let j = B.findIndex(b => b[0] > q[0]); if (j < 0) j = B.length;
      stav.k = e.k; stav.j = j; if (cfg.vybrano) cfg.vybrano(e.k, j);
      cfg.pridejBod(e.k, j, q);
    });
    platno.addEventListener('contextmenu', ev => {
      const [x, y] = pozice(ev), h = zasah(x, y);
      if (h && !h.tahlo) { ev.preventDefault(); cfg.smazBod(h.k, h.j); stav.hover = null; stav.j = -1; }
    });
    platno.addEventListener('wheel', ev => {
      if (!pohled) return;
      ev.preventDefault();
      const [x, y] = pozice(ev), f = Math.exp(-ev.deltaY * 0.0015), s2 = Math.min(400, Math.max(0.02, pohled.s * f)), r = s2 / pohled.s;
      pohled.cx = x - (x - pohled.cx) * r; pohled.cy = y - (y - pohled.cy) * r; pohled.s = s2;
      kresli();
    }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(() => { if (!platno.closest('[hidden]') && !platno.hidden) kresli(); }).observe(platno);

    /** Plakát: vykreslí aktuální výřez do plátna šířky W px (poměr stran plátna) – PNG; SVG ve vektoru. */
    function plakat(W, omalovanky) {
      const H = Math.round(W * platno.height / platno.width), c = document.createElement('canvas'); c.width = W; c.height = H;
      const k = W / platno.width, pv = { s: pohled.s * k, cx: pohled.cx * k, cy: pohled.cy * k };
      vykresliScenu(c.getContext('2d'), W, H, pv, { p, o, dilky, paleta: o.paleta, omalovanky, okoli: true, cisla: false, k: k * dpr() / dpr(), metamorfoza: p.druh === 'escher' && p.grafika.metamorfoza, pozadi: '#fff' });
      return c;
    }
    const svg = (sirkaMm, omalovanky) => svgSceny({ p, dilky: (dilky || []).concat(p.grafika.metamorfoza ? [] : o.shluk.filter(d => !(dilky || []).includes(d))), paleta: o.paleta, omalovanky }, oblastPohledu(), sirkaMm);
    return { kresli, prizpusob, stav, vejdi: () => kresli(null, null, true), naObr: q => (pohled ? naObr(q) : null), hranyEditoru, bodHrany, uwZeSveta, zasah, hranaUBodu, plakat, svg, oblastPohledu, get dilky() { return dilky; } };
  }
  window.TESEL_PLOCHA = { vytvor, vykresliScenu, svgSceny };
})();
