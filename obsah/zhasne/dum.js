/* Když zhasne – obrázek domu v řezu (Canvas 2D). Podklad je malovaný za denního světla; tmu a lampy dělá „mapa světla“:
   malé plátno, kam se nakreslí okolní světlo a všechny svítící zdroje, a tím se podklad vynásobí. Navrch se přičítá záře.
   Souřadnice pokojů jsou v bodech zdrojového obrázku domu, převádí je posun x0,y0 a měřítko s do scény 1600×900. */
(function () {
  'use strict';
  const W = 1600, H = 900, KDE = 'zhasne/obr/';
  const obd = (x, y, x2, y2) => [[x, y], [x2, y], [x2, y2], [x, y2]];
  const DOMY = {
    dum: {
      obr: 'dum.webp', vyrez: [60, 45, 1225, 915], x0: -28, y0: 63, s: 0.83,
      obrys: [[66, 413], [645, 66], [672, 50], [700, 66], [1279, 415], [1262, 448], [1207, 446], [1210, 957], [130, 957], [135, 447], [82, 445]],
      okna: [obd(362, 589, 414, 712), obd(424, 589, 477, 712)],
      pokoje: [
        { p: [[164, 440], [500, 255], [500, 517], [164, 517]], lampy: [[372, 338, 250, 1]] },
        { p: obd(502, 236, 813, 519), lampy: [[658, 278, 270, 1]] },
        { p: [[815, 262], [1178, 448], [1178, 519], [815, 519]], lampy: [[833, 402, 300]], den: .75 },
        { p: obd(160, 540, 834, 940), lampy: [[657, 652, 380], [415, 546, 360, 1]], den: 1, obyvak: true },
        { p: obd(836, 540, 1182, 940), lampy: [[985, 546, 340, 1]], den: .8 },
        { p: [[500, 250], [672, 105], [845, 250]], lampy: [], den: .5 }
      ],
      tv: [513, 663, 104, 65], ohen: [705, 785, 56, 40], bezKamen: true, lucerna: [462, 742, 1], telefon: [762, 414], louze: [235, 918, 90],
      mista: { lampa: [657, 640], radiator: [562, 772], kohoutek: [409, 735], lednice: [226, 720], sporak: [296, 790], wc: [582, 455], postel: [960, 440], telefon: [762, 400], kamna: [733, 800], dum: [672, 85], vysilac: null }
    },
    chata: {
      obr: 'chata.webp', vyrez: [160, 70, 1040, 877], x0: -28, y0: 72, s: 0.83,
      obrys: [[166, 415], [650, 98], [677, 74], [704, 98], [1194, 415], [1165, 448], [1106, 440], [1106, 943], [250, 943], [256, 440], [190, 448]],
      okna: [obd(708, 513, 782, 582), obd(792, 513, 867, 582), obd(708, 590, 782, 650), obd(792, 590, 867, 650)],
      pokoje: [
        { p: obd(256, 462, 1106, 915), lampy: [[640, 474, 470, 1]], den: 1, obyvak: true },
        { p: [[270, 440], [677, 130], [1090, 440]], lampy: [], den: .5 }
      ],
      ohen: [487, 752, 60, 58], lucerna: [691, 728, 0], telefon: [812, 762], louze: [620, 838, 80],
      mista: { lampa: [691, 712], radiator: [350, 600], kohoutek: [768, 645], lednice: [620, 640], sporak: [866, 700], wc: [1000, 560], postel: [900, 790], telefon: [830, 760], kamna: [500, 770], dum: [677, 110], vysilac: null }
    },
    byt: {
      obr: 'byt.webp', vyrez: [80, 104, 1376, 447], x0: -37, y0: 244, s: 0.765,
      obrys: [[82, -400], [1454, -400], [1454, 834], [82, 834]], maska: [26, 0, 1049, 882],
      okna: [obd(577, 210, 630, 252), obd(637, 210, 689, 252), obd(577, 261, 630, 364), obd(637, 261, 689, 364), obd(865, 210, 916, 252), obd(923, 210, 975, 252), obd(865, 261, 916, 364), obd(923, 261, 975, 364)],
      pokoje: [
        { p: obd(106, 134, 436, 527), lampy: [[308, 142, 380, 1]], den: .7 }, { p: obd(452, 134, 780, 527), lampy: [[742, 325, 330]], den: 1, obyvak: true },
        { p: obd(798, 134, 1100, 527), lampy: [[948, 142, 340, 1]], den: .95 }, { p: obd(1116, 134, 1430, 527), lampy: [[1324, 376, 320]], den: .55 }
      ],
      lucerna: [630, 456, 1], telefon: [1374, 455], louze: [180, 522, 70],
      mista: { lampa: [742, 300], radiator: [632, 420], kohoutek: [400, 355], lednice: [180, 345], sporak: [252, 440], wc: [1005, 440], postel: [1230, 440], telefon: [1374, 440], dum: [760, 90], vysilac: null },
      pred: panelak, svetla: panelakSvetla
    }
  };
  /* Panelový dům kolem bytu: patro nad ním a pod ním. Okna zůstávají světlá, rozsvítí nebo zhasne je mapa světla. */
  const PAN = { x: 26, w: 1049, patra: [[-6, 330, 1], [662, 220, 0]], okna: [[95, 150], [383, 150], [605, 150], [860, 150]] };
  function panelak(z, patro, obdobi_) {
    const q = nahoda(13); z.save(); z.fillStyle = '#b9b4a8'; z.fillRect(PAN.x, 0, PAN.w, 882);
    const pr = z.createLinearGradient(PAN.x, 0, PAN.x + PAN.w, 0); pr.addColorStop(0, 'rgba(255,250,235,.22)'); pr.addColorStop(1, 'rgba(60,60,75,.2)'); z.fillStyle = pr; z.fillRect(PAN.x, 0, PAN.w, 882);
    for (let i = 0; i < 2600; i++) { z.fillStyle = `rgba(${q() < .5 ? '60,56,50' : '255,252,244'},${q() * .1})`; z.fillRect(PAN.x + q() * PAN.w, q() * 882, 1 + q() * 2.4, 1 + q() * 2.4); }
    for (const [y, v, nad] of PAN.patra) {
      z.fillStyle = 'rgba(50,48,46,.5)'; z.fillRect(PAN.x, y + v - 2, PAN.w, 3); for (let k = 1; k < 4; k++) z.fillRect(PAN.x + PAN.w * k / 4 - 1, y, 2.5, v);
      PAN.okna.forEach(([x, w], k) => {
        const Y = y + (nad ? 96 : 48), H_ = nad ? 146 : 112; if (!nad && k === 2) { z.fillStyle = '#6d7f86'; z.fillRect(x + PAN.x + 20, Y - 6, 112, v - 46); z.fillStyle = '#cfdbe0'; z.fillRect(x + PAN.x + 30, Y + 4, 42, v - 66); z.fillRect(x + PAN.x + 80, Y + 4, 42, v - 66); z.fillStyle = '#8b8a86'; z.fillRect(x + PAN.x + 4, Y - 18, 144, 9); return; }
        z.fillStyle = 'rgba(40,40,46,.35)'; z.fillRect(PAN.x + x - 4, Y - 3, w + 10, H_ + 12); z.fillStyle = '#f1efe9'; z.fillRect(PAN.x + x - 6, Y - 6, w + 12, H_ + 12);
        for (const s of [0, 1]) { const X = PAN.x + x + 2 + s * (w / 2 + 1); z.fillStyle = '#d9dfe6'; z.fillRect(X, Y + 2, w / 2 - 5, H_ - 4); z.fillStyle = ['#e9d9bd', '#c9d6cf', '#e4cfc6', '#d6d3e2'][(k + s + nad) % 4]; const zav = w / 2 * (.24 + q() * .16); z.fillRect(s ? X + w / 2 - 5 - zav : X, Y + 2, zav, H_ - 4); }
        z.fillStyle = obdobi_ === 'zima' ? '#eef3f8' : '#a8a49b'; z.fillRect(PAN.x + x - 9, Y + H_ + 5, w + 18, 6);
      });
    }
    z.restore();
  }
  function panelakSvetla(m, o) {
    PAN.patra.forEach(([y, , nad], p) => PAN.okna.forEach(([x, w], k) => {
      const on = o.sit * (1 - o.den) * ([[1, 0, 1, 1], [1, 1, .6, 0]][p][k]) * (o.h > 6 && o.h < [22, 0, 23, 21.5, 22.5, 23, 24, 0][p * 4 + k] ? 1 : 0), Y = y + (nad ? 96 : 48);
      const dvere = !nad && k === 2, X = PAN.x + x + (dvere ? 30 : 0), S = dvere ? 92 : w, V = dvere ? 158 : nad ? 146 : 112, teplo = [[1, .8, .5], [1, .86, .62], [.95, .78, .5], [1, .74, .44]][(k + p) % 4];
      m.save(); m.beginPath(); m.rect(X, Y, S, V); m.clip(); m.globalCompositeOperation = 'source-over'; m.fillStyle = o.rgb([.05 + .8 * o.den, .055 + .82 * o.den, .09 + .85 * o.den]); m.fillRect(X, Y, S, V); m.globalCompositeOperation = 'lighter'; m.fillStyle = o.rgb(teplo, on * .5); m.fillRect(X, Y, S, V); o.zar(m, X + S * (.35 + .3 * (k % 2)), Y + V * .4, 210, teplo, on * .5); m.restore();
    }));
  }
  const VYSILAC = { zima: [1247, 450], leto: [1247, 418], podzim: [1247, 416] };
  const obdobi = m => m === 12 || m <= 2 ? 'zima' : m >= 5 && m <= 9 ? 'leto' : 'podzim';
  function nahoda(s) { return () => { s = Math.imul(s, 1664525) + 1013904223 >>> 0; return s / 4294967296; }; }
  const smes = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const rgb = (c, a = 1) => `rgba(${c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)).join()},${a})`;

  function vytvor(cv) {
    const g = cv.getContext('2d', { alpha: false }), mapa = document.createElement('canvas'), m = mapa.getContext('2d'); mapa.width = W / 2; mapa.height = H / 2;
    const zaklad = document.createElement('canvas'), z = zaklad.getContext('2d'), nebe = document.createElement('canvas'), n = nebe.getContext('2d');
    const obr = {}; let r = null, typ = 'dum', obd_ = 'zima', D = DOMY.dum, klic = '', hotovo = null, hotov = false, skala = 1, patro = 4;
    function nacti(j) { if (obr[j]) return obr[j]; const i = new Image(); obr[j] = new Promise(ok => { i.onload = () => { obr[j].i = i; ok(i); }; i.onerror = () => ok(null); }); i.src = KDE + j; return obr[j]; }
    const bod = ([x, y]) => [D.x0 + x * D.s, D.y0 + y * D.s];
    function cesta(c, body) { c.beginPath(); body.forEach((b, i) => { const [x, y] = bod(b); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); }
    const bezKamen = () => D.bezKamen && r && !ZHASNE.maKamna(r.d);

    /* Statický podklad: krajina, dům, výhled z oken. Kreslí se znovu jen při změně domu, období nebo velikosti. */
    async function podklad() {
      const k = [typ, obd_, cv.width, bezKamen(), typ === 'byt' ? patro : 0].join();
      if (k === klic) return hotovo;
      klic = k; hotov = false;
      return hotovo = (async () => {
        const [poz, dum] = await Promise.all([nacti(obd_ + '.webp'), nacti(D.obr)]), kam = bezKamen() ? await nacti('dum_bez.webp') : null;
        if (k !== klic) return;
        zaklad.width = cv.width; zaklad.height = cv.height; z.setTransform(skala, 0, 0, skala, 0, 0);
        z.fillStyle = '#9aa4b4'; z.fillRect(0, 0, W, H);
        if (poz) z.drawImage(poz, 0, 0, W, H);
        if (D.pred) D.pred(z, patro, obd_);
        // stín, aby dům stál na zemi
        const [xa, ya] = bod([D.obrys[0][0], 957]), [xb] = bod([D.obrys[4] ? D.obrys[4][0] : 1200, 0]);
        if (!D.pred) { const st = z.createRadialGradient((xa + xb) / 2, 0, 10, (xa + xb) / 2, 0, (xb - xa) / 1.9); st.addColorStop(0, 'rgba(20,24,34,.55)'); st.addColorStop(1, 'rgba(20,24,34,0)'); z.save(); z.translate(0, ya - 4); z.scale(1, .06); z.fillStyle = st; z.fillRect(xa - 90, -700, xb - xa + 180, 1400); z.restore(); }
        if (dum) z.drawImage(dum, D.x0 + D.vyrez[0] * D.s, D.y0 + D.vyrez[1] * D.s, D.vyrez[2] * D.s, D.vyrez[3] * D.s);
        for (const p of D.pokoje) for (const [x, y, , strop] of p.lampy) if (strop) { const [X, Y] = bod([x, y]); z.fillStyle = '#c9c2b2'; z.beginPath(); z.ellipse(X, Y - 3, 17, 4, 0, 0, 7); z.fill(); z.fillStyle = '#fbf6e8'; z.beginPath(); z.ellipse(X, Y - 1, 14, 6.5, 0, 0, Math.PI); z.fill(); }
        if (kam) z.drawImage(kam, D.x0 + 664 * D.s, D.y0 + 536 * D.s, 140 * D.s, 350 * D.s);
        if (poz) for (const o of D.okna) { z.save(); cesta(z, o); z.clip(); z.globalCompositeOperation = 'multiply'; const [x, y] = bod(o[0]), [x2, y2] = bod(o[2]), vy = (y2 - y) * 1.5; z.drawImage(poz, 1010, 540, 420, 270, x - 10, y2 - vy + 6, vy * 1.55, vy); z.restore(); }
        hvezdy(dum); hotov = true;
      })();
    }
    /* Hvězdy a Mléčná dráha – jen nad obzorem a mimo dům. */
    function hvezdy(dum) {
      nebe.width = cv.width; nebe.height = Math.round(cv.height * .68); n.setTransform(skala, 0, 0, skala, 0, 0); n.clearRect(0, 0, W, H);
      const q = nahoda(77);
      n.save(); n.translate(1130, 190); n.rotate(-.62);
      for (let i = 0; i < 260; i++) { const x = (q() - .5) * 1700, y = (q() + q() + q() - 1.5) * 105, p = 26 + q() * 75, gr = n.createRadialGradient(x, y, 0, x, y, p); gr.addColorStop(0, `rgba(${170 + q() * 40 | 0},${180 + q() * 25 | 0},235,.05)`); gr.addColorStop(1, 'rgba(160,175,235,0)'); n.fillStyle = gr; n.fillRect(x - p, y - p, 2 * p, 2 * p); }
      for (let i = 0; i < 900; i++) { n.fillStyle = `rgba(225,232,255,${.15 + q() * .4})`; const x = (q() - .5) * 1700, y = (q() + q() + q() - 1.5) * 120; n.fillRect(x, y, 1, 1); }
      n.restore();
      for (let i = 0; i < 520; i++) { const v = q() ** 7, x = q() * W, y = q() * H * .66, p = .55 + v * 1.7; n.fillStyle = `rgba(${215 + q() * 40 | 0},${225 + q() * 20 | 0},255,${.35 + q() * .6})`; n.beginPath(); n.arc(x, y, p, 0, 7); n.fill(); }
      n.globalCompositeOperation = 'destination-out'; const f = n.createLinearGradient(0, H * .3, 0, H * .62); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000'); n.fillStyle = f; n.fillRect(0, H * .3, W, H);
      if (dum) n.drawImage(dum, D.x0 + D.vyrez[0] * D.s, D.y0 + D.vyrez[1] * D.s, D.vyrez[2] * D.s, D.vyrez[3] * D.s);
      if (D.maska) { n.fillStyle = '#000'; n.fillRect(...D.maska); }
      n.globalCompositeOperation = 'source-over';
    }
    /* Okna vesnice: pevně rozházená, zhasínají po částech zleva doprava. */
    const okna = (() => { const q = nahoda(5), o = []; for (let i = 0; i < 95; i++) { const x = 20 + q() * 1560; o.push({ x, y: 722 + q() * 50 - (Math.abs(x - 740) < 130 ? 18 * q() : 0), p: .9 + q() * 1.1, zona: Math.floor(x / 230) * .16 + q() * .12, svicka: q() < .13, od: 5.2 + q() * 1.8, do_: 21 + q() * 3.2, b: q() }); } return o; })();
    const vlocky = Array.from({ length: 90 }, ((q) => () => ({ x: q() * W, y: q() * H, v: 26 + q() * 40, p: .8 + q() * 1.7, f: q() * 7 }))(nahoda(9)));

    function zar(c, x, y, p, barva, sila) { if (sila <= 0) return; const gr = c.createRadialGradient(x, y, 0, x, y, p); gr.addColorStop(0, rgb(barva, sila)); gr.addColorStop(.35, rgb(barva, sila * .5)); gr.addColorStop(1, rgb(barva, 0)); c.fillStyle = gr; c.fillRect(x - p, y - p, 2 * p, 2 * p); }
    let posl = 0;
    /* t = hodiny od výpadku, proud = jde/nejde, od = sekundy od přepnutí, cas = běžící čas pro plápolání */
    function kresli(t, proud, od, cas) {
      if (!r || !zaklad.width) return;
      const Z = ZHASNE, d = r.d, i = Z.idx(t), h = Z.hodinaDne(d, t), den = Z.svetlo(d, t), noc = 1 - den, dt = Math.min(.1, Math.max(0, cas - posl)); posl = cas;
      const mistni = d.rozsah === 'mistni', snih = obd_ === 'zima' && d.tvenku < 3, bdi = h >= 6 && h < 22, T = proud ? d.tdoma : r.T[i], ma = r.svetlo[i] > 0 && (d.svitilny > 0 || d.stanice > 0);
      // mžik při výpadku: světla dvakrát bliknou a jsou pryč
      const sit = proud ? Math.min(1, od * 2.5) : od < .5 ? (od < .08 || od > .16 && od < .24 ? .7 : 0) : 0;
      const okoli = v => proud || mistni ? 1 : od < .35 + v ? 1 : 0;
      const lampaOn = sit * (den < .8 ? Math.min(1, (.95 - den) * 1.6) : 0) * (bdi || h < 23.2 && h > 6 ? 1 : .12);
      const planouci = .9 + .06 * Math.sin(cas * 9.1) + .05 * Math.sin(cas * 5.3 + 1), ohenOn = (proud ? Z.topiSe(d) : r.topi[i]) ? planouci * (bdi ? 1 : .5) : 0;
      const lucOn = !proud && od > 1.2 && ma && den < .5 && bdi ? Math.min(1, (od - 1.2) * 1.5) * (.96 + .04 * planouci) * Math.min(1, (.5 - den) * 5) : 0;
      const sveta = okoli(.5);   // světelný závoj obce
      const nocV = snih ? [.115, .135, .22] : [.075, .09, .16], ven = smes(smes(nocV, [.17, .165, .2], sveta * .55), [1, 1, 1], den);
      // ---- mapa světla
      m.setTransform(.5, 0, 0, .5, 0, 0); m.globalCompositeOperation = 'source-over'; m.fillStyle = rgb(ven); m.fillRect(0, 0, W, H);
      const zima = Math.max(0, Math.min(1, (17 - T) / 14));
      for (const p of D.pokoje) {
        m.save(); cesta(m, p.p); m.clip();
        const dn = den * (p.den || .6) * .82, zak = smes([.05, .055, .085], [.96, .97, 1], dn), am = smes(zak, [.98, .86, .66], lampaOn * (p.lampy.length ? .42 : .1));
        const b = smes(am, [am[0] * .72, am[1] * .88, Math.min(1, am[2] * 1.12)], zima * .8); m.globalCompositeOperation = 'source-over'; m.fillStyle = rgb(b); m.fillRect(0, 0, W, H);
        m.globalCompositeOperation = 'lighter';
        for (const [x, y, q] of p.lampy) { const [X, Y] = bod([x, y]); zar(m, X, Y, q * D.s, [1, .84, .58], lampaOn * .95); }
        if (p.obyvak) {
          if (D.tv) { const [X, Y] = bod([D.tv[0] + 50, D.tv[1] + 40]); zar(m, X, Y, 210 * D.s, [.45, .6, 1], sit * noc * (h >= 16.5 && h < 23 ? .4 + .06 * Math.sin(cas * 3) : 0)); }
          const [lx, ly] = bod(D.lucerna); zar(m, lx, ly - 14, 520 * D.s, [1, .9, .7], lucOn);
          if (D.ohen) { const [X, Y] = bod([D.ohen[0] + D.ohen[2] / 2, D.ohen[1] + 20]); zar(m, X, Y, 420 * D.s, [1, .5, .18], ohenOn * .85); zar(m, X, Y + 40, 180 * D.s, [1, .55, .2], ohenOn * .6); }
        }
        const [px, py] = bod(D.telefon); if (!proud && r.telefon[i] > 0 && d.telefony) zar(m, px, py, 95 * D.s, [.5, .68, 1], .55 * noc * Math.min(1, od));
        m.restore();
      }
      for (const o of D.okna) { m.save(); cesta(m, o); m.clip(); m.globalCompositeOperation = 'source-over'; m.fillStyle = rgb(smes(smes(nocV, [.2, .2, .26], .5), [1, 1, 1], den)); m.fillRect(0, 0, W, H); m.restore(); }
      if (D.svetla) D.svetla(m, { sit: okoli(0) * (proud ? 1 : mistni ? 0 : sit), den, h, patro, rgb, zar });
      // ---- skládání
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.drawImage(zaklad, 0, 0);
      g.setTransform(skala, 0, 0, skala, 0, 0); g.globalCompositeOperation = 'multiply'; g.imageSmoothingQuality = 'high'; g.drawImage(mapa, 0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const jas = Math.max(0, noc - .35) / .65; if (jas > 0) { g.globalAlpha = jas * (sveta > .5 ? .22 : 1); g.drawImage(nebe, 0, 0, W, nebe.height / skala); g.globalAlpha = 1; }
      // soumrak a svítání nad obzorem, oranžový závoj obce
      const soumrak = Math.max(0, 1 - Math.abs(den - .38) / .38), pruh = (y, v, c, a) => { if (a <= 0) return; g.save(); g.beginPath(); g.rect(0, 0, W, H); cesta2(g, D.obrys); g.clip('evenodd'); const q = g.createLinearGradient(0, y - v, 0, y + 60); q.addColorStop(0, rgb(c, 0)); q.addColorStop(.85, rgb(c, a)); q.addColorStop(1, rgb(c, 0)); g.fillStyle = q; g.fillRect(0, y - v, W, v + 60); g.restore(); };
      pruh(640, 330, [1, .5, .26], soumrak * .3); pruh(690, 220, [1, .62, .3], noc * sveta * .16);
      for (const o of okna) {
        const sv = okoli(o.zona) * (h > o.od && h < o.do_ || h < o.do_ - 24 ? 1 : .08) + (okoli(o.zona) ? 0 : o.svicka && od > 3 && bdi ? .33 * planouci : 0), a = noc * sv; if (a < .04 || uvnitr(o.x, o.y)) continue;
        g.fillStyle = rgb([1, .8, .48], a); g.fillRect(o.x - o.p, o.y - o.p * 1.2, o.p * 2, o.p * 2.4); zar(g, o.x, o.y, 15, [1, .66, .3], a * .3);
      }
      // vysílač: červené světlo, dokud má baterie
      const V = VYSILAC[obd_]; { const s = proud ? 1 : r.signal[i], bl = .5 + .5 * Math.sin(cas * 2.6); if (s > 0) { zar(g, V[0], V[1], 26, [1, .16, .1], (.25 + .75 * noc) * bl * (.35 + .65 * s)); g.globalCompositeOperation = 'source-over'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { const f = (cas * .45 + k / 3) % 1; g.strokeStyle = `rgba(150,205,255,${(1 - f) * .5 * s})`; for (const st of [0, Math.PI]) { g.beginPath(); g.arc(V[0], V[1] + 6, 12 + f * 46, st - .6, st + .6); g.stroke(); } } g.globalCompositeOperation = 'lighter'; } }
      // zdroje světla v domě
      for (const p of D.pokoje) for (const [x, y] of p.lampy) { const [X, Y] = bod([x, y]); zar(g, X, Y, 46, [1, .86, .6], lampaOn * .5); }
      if (D.tv && sit > 0 && h >= 16.5 && h < 23) { const [X, Y] = bod([D.tv[0], D.tv[1]]), q = .5 + .1 * Math.sin(cas * 2.1); g.fillStyle = rgb([.3, .48, .8], sit * q); g.fillRect(X, Y, D.tv[2] * D.s, D.tv[3] * D.s); g.fillStyle = rgb([.7, .5, .3], sit * .3); g.fillRect(X, Y + D.tv[3] * D.s * .6, D.tv[2] * D.s, D.tv[3] * D.s * .4); }
      if (D.ohen && !bezKamen()) { const [X, Y] = bod(D.ohen), w = D.ohen[2] * D.s, v = D.ohen[3] * D.s; if (ohenOn <= 0) { g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(10,9,10,.88)'; g.fillRect(X, Y, w, v); g.globalCompositeOperation = 'lighter'; } else for (let k = 0; k < 5; k++) { const fx = X + w * (.2 + .15 * k), fv = v * (.5 + .3 * Math.sin(cas * 6 + k * 2.1)); zar(g, fx, Y + v - fv * .35, fv * .55, [1, .42, .1], ohenOn * .6); } }
      const [lx, ly] = bod(D.lucerna); if (lucOn > 0) {
        if (D.lucerna[2]) { g.globalCompositeOperation = 'source-over'; g.fillStyle = '#4c5a50'; g.fillRect(lx - 7, ly - 4, 14, 5); g.fillRect(lx - 6, ly - 25, 12, 4); g.fillStyle = '#fff3cf'; g.fillRect(lx - 5, ly - 21, 10, 17); g.globalCompositeOperation = 'lighter'; }
        zar(g, lx, ly - 13, 60, [1, .84, .55], lucOn * .75);
      }
      if (!proud && d.telefony && r.telefon[i] > 0) { const [px, py] = bod(D.telefon); zar(g, px, py, 16, [.5, .7, 1], .5 * noc); }
      g.globalCompositeOperation = 'source-over';
      // jinovatka na oknech, louže pod mrazákem
      if (T < 9 && d.tvenku < 4) for (const o of D.okna) { g.save(); cesta(g, o); g.clip(); const [x, y] = bod(o[0]), [x2, y2] = bod(o[2]), a = Math.min(1, (9 - T) / 9) * (.18 + .5 * den), q = g.createRadialGradient((x + x2) / 2, (y + y2) / 2, 3, (x + x2) / 2, (y + y2) / 2, (y2 - y) * .62); q.addColorStop(0, 'rgba(235,245,255,0)'); q.addColorStop(1, `rgba(235,245,255,${a})`); g.fillStyle = q; g.fillRect(x, y, x2 - x, y2 - y); g.restore(); }
      if (!proud && r.mrazak[i] > .85) { const [x, y] = bod(D.louze), k = Math.min(1, (r.mrazak[i] - .85) / .15); g.fillStyle = `rgba(170,205,235,${.1 + .28 * den + .15 * lucOn})`; g.beginPath(); g.ellipse(x + 14, y, D.louze[2] * D.s * k, 8 * k, 0, 0, 7); g.fill(); }
      if (snih && den > .02) { g.save(); g.beginPath(); g.rect(0, 0, W, H); cesta2(g, D.obrys); g.clip('evenodd'); g.fillStyle = `rgba(240,246,255,${.78 * den})`; for (const v of vlocky) { v.y += v.v * dt; v.x += Math.sin(cas * .7 + v.f) * 9 * dt; if (v.y > H) { v.y = -4; v.x = (v.x + 377) % W; } g.beginPath(); g.arc(v.x, v.y, v.p, 0, 7); g.fill(); } g.restore(); }
    }
    function cesta2(c, body) { body.forEach((b, i) => { const [x, y] = bod(b); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); }
    function uvnitr(x, y) { let u = false; const b = D.obrys.map(bod); for (let i = 0, j = b.length - 1; i < b.length; j = i++) if (b[i][1] > y !== b[j][1] > y && x < (b[j][0] - b[i][0]) * (y - b[i][1]) / (b[j][1] - b[i][1]) + b[i][0]) u = !u; return u; }

    return {
      nastav(vysl) { r = vysl; typ = DOMY[r.d.typ] ? r.d.typ : 'dum'; D = DOMY[typ]; patro = r.d.patro; obd_ = obdobi(r.d.mesic); return podklad(); },
      velikost(w) { const dpr = Math.min(2, window.devicePixelRatio || 1), s = Math.max(320, Math.min(W * 1.5, w * dpr)); if (Math.abs(cv.width - s) < 1) return; cv.width = Math.round(s); cv.height = Math.round(s * H / W); skala = cv.width / W; klic = ''; if (r) return podklad(); },
      kresli, pripraveno: () => hotov,
      /* místo ve scéně v procentech – pro štítky nad plátnem */
      misto(k) { const b = k === 'vysilac' ? VYSILAC[obd_] : D.mista[k] ? bod(D.mista[k]) : [W / 2, 60]; return [b[0] / W * 100, b[1] / H * 100]; }
    };
  }
  window.ZHASNE_DUM = { vytvor, DOMY, VYSILAC, obdobi };
})();
