/* Pohled z boku: ohnivá koule, tlaková vlna a hřib ve skutečném měřítku. ATOM_BOK.kresli(platno, {W, typ}, t) */
const ATOM_BOK = (() => {
  const T = (s, p) => (window.I18N && I18N.t ? I18N.t(s, p) : p ? s.replace(/\{(\w+)\}/g, (_, k) => p[k]) : s);
  const cis = (x, d = 0) => x.toLocaleString(document.documentElement.lang || 'cs', { maximumFractionDigits: d });
  /* stálý „náhodný“ rozptyl obláčků, ať hřib při přehrávání neposkakuje */
  let sem = 7; const nah = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
  const CHUCHVALCE = Array.from({ length: 170 }, () => ({ u: nah() * Math.PI * 2, d: Math.sqrt(nah()), v: nah(), s: 0.75 + nah() * 0.6 }));
  CHUCHVALCE.sort((a, b) => a.d - b.d);
  const michej = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));

  function kresli(cv, { W, typ }, t) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const A = ATOM, konec = A.hrib(W), hob = A.vyska(W, typ), zem = h - 34;
    const m = Math.min((zem - 26) / (Math.max(konec.vrch, hob * 1.6) * 1.06), (w - 60) / (konec.r * 2.5)); // px na km
    const X = w / 2, y = v => zem - v * m;
    const H = A.hribCas(W, typ, t), r0 = A.ohnivaKoule(W, typ), zar = t <= 0 ? 0 : H.zar;

    const ob = c.createLinearGradient(0, 0, 0, zem);
    ob.addColorStop(0, '#0b1430'); ob.addColorStop(.55, '#2c4a78'); ob.addColorStop(1, '#8fa9bd');
    c.fillStyle = ob; c.fillRect(0, 0, w, h);
    if (zar > .02) { // záře ohnivé koule na obloze
      const cy = y((H.vrch + H.spodek) / 2), g = c.createRadialGradient(X, cy, 0, X, cy, Math.max(w, h) * .8);
      g.addColorStop(0, `rgba(255,236,190,${.95 * zar})`); g.addColorStop(.35, `rgba(255,170,90,${.5 * zar})`); g.addColorStop(1, 'rgba(255,130,60,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    // výškové čáry
    const krok = [0.2, 0.5, 1, 2, 5, 10, 20].find(k => k * m > 42) || 50;
    c.font = '12px system-ui,sans-serif'; c.textBaseline = 'middle'; c.lineWidth = 1;
    for (let v = krok; y(v) > 12; v += krok) {
      c.strokeStyle = 'rgba(255,255,255,.13)'; c.beginPath(); c.moveTo(0, y(v)); c.lineTo(w, y(v)); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.textAlign = 'left'; c.fillText(cis(v, 1) + ' km', 8, y(v) - 8);
    }
    // srovnání: hory a letadlo
    const hora = (x, v, nazev) => {
      if (v * m < 9 || v * m > zem - 30) return;
      const s = v * m * .55;
      c.fillStyle = 'rgba(52,66,84,.92)'; c.beginPath(); c.moveTo(x - s, zem); c.lineTo(x - s * .35, y(v * .62)); c.lineTo(x, y(v)); c.lineTo(x + s * .3, y(v * .66)); c.lineTo(x + s, zem); c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(nazev, Math.min(w - 60, Math.max(60, x)), y(v) - 10);
    };
    hora(w * .84, 8.849, T('Mount Everest')); hora(w * .15, 1.603, T('Sněžka'));
    if (y(11) > 20 && 11 * m > 30) { c.textAlign = 'left'; c.fillStyle = '#fff'; c.fillText('✈ ' + T('dopravní letadlo'), 70, y(11)); }

    if (t > 0) {
      // tlaková vlna (a její odraz od země)
      const D = A.delkaVlny(W, typ, t), sila = Math.min(.75, 1.6 / Math.sqrt(1 + D * D * 3 / Math.cbrt(W * W)));
      if (D * m < w * 1.2 && sila > .04) {
        c.save(); c.beginPath(); c.rect(0, 0, w, zem); c.clip();
        c.strokeStyle = `rgba(255,255,255,${sila})`; c.lineWidth = 2.5;
        c.beginPath(); c.arc(X, y(hob), D * m, 0, 7); c.stroke();
        if (hob && D > hob) { c.strokeStyle = `rgba(255,255,255,${sila * .6})`; c.beginPath(); c.arc(X, y(-hob), D * m, 0, 7); c.stroke(); }
        c.restore();
      }
      const cy = (H.vrch + H.spodek) / 2, ry = Math.max(.001, (H.vrch - H.spodek) / 2);
      const prach = typ === 'zem' ? [112, 88, 66] : [176, 166, 158];
      c.save(); c.beginPath(); c.rect(0, 0, w, zem); c.clip();
      // stonek
      const kStonku = Math.min(1, t / (2 + 6 * W ** .2)), rs = Math.max(r0 * .45, H.r * .17) * m;
      if (H.spodek > 0 && kStonku > .02) {
        const vr = y(H.spodek * kStonku + ry * .5 * kStonku), g = c.createLinearGradient(X - rs, 0, X + rs, 0);
        const [a, b, d] = [michej(prach, [40, 34, 32], .45), michej(prach, [255, 235, 215], .2), michej(prach, [40, 34, 32], .6)];
        g.addColorStop(0, `rgb(${a})`); g.addColorStop(.4, `rgb(${b})`); g.addColorStop(1, `rgb(${d})`);
        c.fillStyle = g; c.beginPath(); c.moveTo(X - rs * 2.6, zem);
        c.bezierCurveTo(X - rs * .9, zem - (zem - vr) * .12, X - rs * .7, vr + (zem - vr) * .5, X - rs * 1.25, vr);
        c.lineTo(X + rs * 1.25, vr); c.bezierCurveTo(X + rs * .7, vr + (zem - vr) * .5, X + rs * .9, zem - (zem - vr) * .12, X + rs * 2.6, zem); c.fill();
      }
      // klobouk z chuchvalců, žhavý → prachový
      const vel = Math.min(1, t / (1 + W ** .3));
      for (const p of CHUCHVALCE) {
        const x = Math.cos(p.u) * p.d * H.r * .82, yy = cy + Math.sin(p.u) * p.d * ry * .72 + ry * .12 * vel * Math.cos(x / H.r * 2);
        const pr = Math.max(1.5, p.s * .3 * Math.min(H.r, ry * 2) * m), svetlo = .5 + .5 * Math.sin(p.u) * p.d;
        let b = michej(michej(prach, [38, 32, 32], .5), michej(prach, [255, 246, 236], .55), svetlo * .8 + p.v * .2);
        const z = Math.min(1, zar * 1.15 * (1.15 - p.d * .45 * vel));
        b = michej(b, z > .7 ? [255, 246, 205] : [255, 150, 48], Math.min(1, z * 1.3));
        const g = c.createRadialGradient(X + x * m - pr * .25, y(yy) - pr * .3, 0, X + x * m, y(yy), pr);
        g.addColorStop(0, `rgba(${b},.95)`); g.addColorStop(.65, `rgba(${b},.8)`); g.addColorStop(1, `rgba(${b},0)`);
        c.fillStyle = g; c.beginPath(); c.arc(X + x * m, y(yy), pr, 0, 7); c.fill();
      }
      if (zar > .5) { const R = Math.max(2, H.r * m), g = c.createRadialGradient(X, y(cy), 0, X, y(cy), R * 1.25); g.addColorStop(0, `rgba(255,255,245,${zar})`); g.addColorStop(.7, `rgba(255,240,170,${zar})`); g.addColorStop(1, 'rgba(255,190,80,0)'); c.fillStyle = g; c.beginPath(); c.arc(X, y(cy), R * 1.25, 0, 7); c.fill(); }
      c.restore();
    } else { c.fillStyle = '#ffd21f'; c.beginPath(); c.arc(X, y(hob), 4, 0, 7); c.fill(); }

    c.fillStyle = '#2b2f2a'; c.fillRect(0, zem, w, h - zem);
    // vodorovné měřítko a popis
    const mk = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find(k => k * m > 60) || 50;
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(14, zem + 9); c.lineTo(14, zem + 14); c.lineTo(14 + mk * m, zem + 14); c.lineTo(14 + mk * m, zem + 9); c.stroke();
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(cis(mk, 1) + ' km', 20, zem + 24);
    if (t > 0) { c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = 3; const s = T('vrchol {n} km', { n: cis(H.vrch, H.vrch < 10 ? 1 : 0) }), yy = Math.max(12, y(H.vrch) - 14); c.strokeText(s, X, yy); c.fillText(s, X, yy); }
  }
  return { kresli };
})();
