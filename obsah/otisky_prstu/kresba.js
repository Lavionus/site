/* ============================================================
   Otisky prstů – kreslení na plátno: obraz z šedotónového pole, značky, plocha s přiblížením a otáčením.
   ============================================================ */
(function () {
  'use strict';
  const PI = Math.PI;
  const BARVY = { ok: '#0b8f4d', spatne: '#d3202f', chybi: '#c76a00', moje: '#1f63d6', jadro: '#b3148c', delta: '#0a7f96', cara: '#e02424', nahoda: '#7a52c7', skoda: '#a0522d' };
  /* prvních sedm druhů je ve všech cvičeních od střední úrovně, poslední dva jen u poškozeného prstu */
  const DRUHY = {
    ukonceni: { nazev: 'Začátek nebo ukončení', kratce: 'ukončení', znak: 'U' }, vidlice: { nazev: 'Vidlice', kratce: 'vidlice', znak: 'V' }, ocko: { nazev: 'Očko', kratce: 'očko', znak: 'O' },
    hacek: { nazev: 'Háček', kratce: 'háček', znak: 'H' }, mustek: { nazev: 'Můstek', kratce: 'můstek', znak: 'M' }, carka: { nazev: 'Krátká čárka', kratce: 'krátká čárka', znak: 'K' }, bod: { nazev: 'Bod', kratce: 'bod', znak: 'B' },
    trojita: { nazev: 'Trojitá vidlice', kratce: 'trojitá vidlice', znak: 'T' }, krizeni: { nazev: 'Překřížení', kratce: 'překřížení', znak: 'X' }
  };
  const TYPY = {
    oblouk: { nazev: 'Oblouk', delt: 'bez delty' }, klenuty: { nazev: 'Klenutý oblouk', delt: 'jedna delta pod jádrem' }, smycka_l: { nazev: 'Smyčka vlevo', delt: 'jedna delta vpravo' }, smycka_p: { nazev: 'Smyčka vpravo', delt: 'jedna delta vlevo' },
    zavit: { nazev: 'Závit', delt: 'dvě delty' }, kapsa: { nazev: 'Závit se střední kapsou', delt: 'dvě delty, jedna těsně u jádra' }, dvojita: { nazev: 'Dvojitá smyčka', delt: 'dvě delty, dvě jádra proti sobě' }
  };

  /* obraz: {obratit, kontrast 0–1} */
  function obraz(O, u) {
    u = u || {}; const c = document.createElement('canvas'); c.width = O.w; c.height = O.h; const x = c.getContext('2d'), d = x.createImageData(O.w, O.h), q = d.data, L = new Uint8ClampedArray(256), k = 1 + (u.kontrast || 0) * 1.6;
    for (let i = 0; i < 256; i++) { const v = u.obratit ? 255 - i : i; L[i] = 128 + (v - 128) * k; }
    for (let i = 0, p = 0; i < O.data.length; i++, p += 4) { const v = L[O.data[i]]; q[p] = v; q[p + 1] = v; q[p + 2] = v; q[p + 3] = 255; }
    x.putImageData(d, 0, 0); return c;
  }
  function obtah(x, b, s, cesta) { x.beginPath(); cesta(); x.lineWidth = s + 2.4; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke(); x.lineWidth = s; x.strokeStyle = b; x.stroke(); }
  function stitek(x, t, X, Y, b, vel) {
    x.font = '700 ' + vel + 'px system-ui, sans-serif'; const w = x.measureText(t).width + vel * 0.6; x.fillStyle = b; x.beginPath(); x.roundRect ? x.roundRect(X - w / 2, Y - vel * 0.66, w, vel * 1.32, vel * 0.3) : x.rect(X - w / 2, Y - vel * 0.66, w, vel * 1.32); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X, Y + vel * 0.05);
  }
  /* kroužek kolem markantu s popiskem; k = násobek velikosti (tisk má jemnější rozlišení) */
  function znacka(x, X, Y, b, popis, k, carkovane) {
    k = k || 1; x.save(); if (carkovane) x.setLineDash([4 * k, 3 * k]); obtah(x, b, 2 * k, () => x.arc(X, Y, 10 * k, 0, 2 * PI)); x.restore(); if (popis !== undefined && popis !== '') stitek(x, String(popis), X + 13 * k, Y - 12 * k, b, 11 * k);
  }
  function jadro(x, X, Y, k, popis) { k = k || 1; obtah(x, BARVY.jadro, 2.2 * k, () => { x.arc(X, Y, 7 * k, 0, 2 * PI); x.moveTo(X - 11 * k, Y); x.lineTo(X + 11 * k, Y); x.moveTo(X, Y - 11 * k); x.lineTo(X, Y + 11 * k); }); if (popis) stitek(x, popis, X + 18 * k, Y - 15 * k, BARVY.jadro, 11 * k); }
  function delta(x, X, Y, k, popis) { k = k || 1; obtah(x, BARVY.delta, 2.2 * k, () => { x.moveTo(X, Y - 12 * k); x.lineTo(X + 11 * k, Y + 8 * k); x.lineTo(X - 11 * k, Y + 8 * k); x.closePath(); }); if (popis) stitek(x, popis, X + 18 * k, Y + 17 * k, BARVY.delta, 11 * k); }
  function usecka(x, a, b, barva, s) { obtah(x, barva || BARVY.cara, s || 1.8, () => { x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); }); }

  /* poškození prstu, jen kde se kůže dotkla podložky: čára jizvy (plná), vrásky (tečkovaná), obrys opotřebeného místa (čárkovaný); p převádí bod otisku na plátno */
  function skody(x, O, p, k) {
    k = k || 1; for (const s of O.skody || []) { x.save(); if (s.druh !== 'jizva') x.setLineDash(s.druh === 'oter' ? [7 * k, 5 * k] : [2 * k, 5 * k]); obtah(x, BARVY.skoda, 2.4 * k, () => { s.body.forEach((b, i) => { const q = p(b.x, b.y); if (i && b.v !== 0 && s.body[i - 1].v !== 0) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); if (s.druh === 'oter') x.closePath(); }); x.restore(); }
  }

  /* Plocha s obrazem: posun tažením, přiblížení kolečkem, prsty a tlačítky, otočení. klik(x, y) dostane bod v jednotkách otisku. */
  class Plocha {
    constructor(cv, o) {
      this.cv = cv; this.o = o || {}; this.z = 1; this.px = 0; this.py = 0; this.uhel = 0; this.uprava = {}; this.prsty = new Map(); this.O = null;
      cv.addEventListener('pointerdown', e => this.dolu(e)); cv.addEventListener('pointermove', e => this.pohyb(e)); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => this.nahoru(e, t === 'pointercancel'));
      cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); this.priblizit(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
      cv.addEventListener('keydown', e => this.klavesa(e)); cv.addEventListener('blur', () => this.kresli());
      new ResizeObserver(() => { this.velikost(); }).observe(cv);
    }
    /* zaměřovač pro klávesnici: šipky posouvají (se Shiftem jemně), mezerník klepne; u kraje se posune obraz */
    klavesa(e) {
      const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!this.O || !this.w || e.ctrlKey || e.metaKey || e.altKey || !(s || e.key === ' ')) return; e.preventDefault(); if (!this.kur) { this.kur = [this.w / 2, this.h / 2]; this.kresli(); return; }
      if (!s) { if (!e.repeat && this.o.klik) { const b = this.dovnitr(...this.kur); this.o.klik(b[0], b[1]); } return; }
      const k = e.shiftKey ? 2 : 12, m = [this.w, this.h], posun = [0, 0]; for (const i of [0, 1]) { const n = this.kur[i] + s[i] * k, c = Math.max(14, Math.min(m[i] - 14, n)); posun[i] = c - n; this.kur[i] = c; } if (!this.celek && (posun[0] || posun[1])) { this.px += posun[0]; this.py += posun[1]; this.meze(); } this.kresli();
    }
    nastav(O, zachovat) { this.O = O; this.kur = null; this.kan = O ? obraz(O, this.uprava) : null; if (!zachovat) { this.uhel = 0; this.vejit(); } this.kresli(); }
    upravit(u) { Object.assign(this.uprava, u); if (this.O) { this.kan = obraz(this.O, this.uprava); this.kresli(); } }
    velikost() { const w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return; const cely = this.celek; this.w = w; this.h = h; const d = Math.min(3, window.devicePixelRatio || 1); this.d = d; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); if (cely || !this.z0) this.vejit(); this.kresli(); }
    vejit() { if (!this.O || !this.w) { this.celek = true; return; } const W = this.O.w / this.O.meritko, H = this.O.h / this.O.meritko, c = Math.abs(Math.cos(this.uhel)), s = Math.abs(Math.sin(this.uhel)); this.z = this.z0 = Math.min(this.w / (W * c + H * s), this.h / (W * s + H * c)) * 0.99; this.px = this.py = 0; this.celek = true; }
    // bod otisku → bod plátna a zpět
    ven(x, y) { const W = this.O.w / this.O.meritko, H = this.O.h / this.O.meritko, a = (x - W / 2) * this.z, b = (y - H / 2) * this.z, c = Math.cos(this.uhel), s = Math.sin(this.uhel); return [this.w / 2 + this.px + a * c - b * s, this.h / 2 + this.py + a * s + b * c]; }
    dovnitr(X, Y) { const W = this.O.w / this.O.meritko, H = this.O.h / this.O.meritko, a = X - this.w / 2 - this.px, b = Y - this.h / 2 - this.py, c = Math.cos(this.uhel), s = Math.sin(this.uhel); return [W / 2 + (a * c + b * s) / this.z, H / 2 + (-a * s + b * c) / this.z]; }
    priblizit(k, X, Y) { if (!this.O) return; if (X === undefined) { X = this.w / 2; Y = this.h / 2; } const p = this.dovnitr(X, Y); this.z = Math.max(this.z0 * 0.8, Math.min(this.z0 * 14, this.z * k)); const q = this.ven(p[0], p[1]); this.px += X - q[0]; this.py += Y - q[1]; this.meze(); this.celek = false; this.kresli(); }
    meze() { const r = Math.max(this.O.w, this.O.h) / this.O.meritko * this.z * 0.55; this.px = Math.max(-r, Math.min(r, this.px)); this.py = Math.max(-r, Math.min(r, this.py)); }
    otocit(du) { if (!this.O) return; const p = this.celek ? null : this.dovnitr(this.w / 2, this.h / 2); this.uhel += du; if (!p) this.vejit(); else { const q = this.ven(p[0], p[1]); this.px += this.w / 2 - q[0]; this.py += this.h / 2 - q[1]; } this.kresli(); }
    pootoc(u) { this.uhel = u; this.vejit(); this.kresli(); }
    naBod(x, y, z) { this.z = Math.max(this.z, this.z0 * (z || 2.5)); this.px = this.py = 0; const q = this.ven(x, y); this.px = this.w / 2 - q[0]; this.py = this.h / 2 - q[1]; this.meze(); this.celek = false; this.kresli(); }
    dolu(e) { if (!this.O || e.button > 1) return; this.kur = null; this.cv.setPointerCapture(e.pointerId); this.prsty.set(e.pointerId, [e.clientX, e.clientY]); if (this.prsty.size === 1) { this.zac = [e.clientX, e.clientY]; this.tah = false; } else this.tah = true; }
    pohyb(e) {
      const p = this.prsty.get(e.pointerId); if (!p) return; const n = [e.clientX, e.clientY];
      if (this.prsty.size === 1) { if (!this.tah && Math.hypot(n[0] - this.zac[0], n[1] - this.zac[1]) < 6) return; this.tah = true; this.px += n[0] - p[0]; this.py += n[1] - p[1]; this.meze(); this.celek = false; this.prsty.set(e.pointerId, n); this.kresli(); }
      else if (this.prsty.size === 2) { const j = [...this.prsty.entries()].find(q => q[0] !== e.pointerId)[1], r = this.cv.getBoundingClientRect(), k = Math.hypot(n[0] - j[0], n[1] - j[1]) / Math.max(8, Math.hypot(p[0] - j[0], p[1] - j[1])); this.px += (n[0] - p[0]) / 2; this.py += (n[1] - p[1]) / 2; this.prsty.set(e.pointerId, n); this.priblizit(k, (n[0] + j[0]) / 2 - r.left, (n[1] + j[1]) / 2 - r.top); }
    }
    nahoru(e, zrus) {
      if (!this.prsty.delete(e.pointerId) || zrus || this.tah || this.prsty.size) return;
      // dvojité klepnutí na totéž místo je jedno klepnutí; druhé by právě položenou značku zase smazalo
      const p = this.posl; if (p && e.timeStamp - p[2] < 350 && Math.hypot(e.clientX - p[0], e.clientY - p[1]) < 8) { p[2] = e.timeStamp; return; } this.posl = [e.clientX, e.clientY, e.timeStamp];
      const r = this.cv.getBoundingClientRect(), b = this.dovnitr(e.clientX - r.left, e.clientY - r.top); if (this.o.klik) this.o.klik(b[0], b[1]);
    }
    kresli() { if (this.ceka) return; this.ceka = true; requestAnimationFrame(() => { this.ceka = false; this.hned(); }); }
    hned() {
      const x = this.cv.getContext('2d'); x.setTransform(this.d || 1, 0, 0, this.d || 1, 0, 0); x.clearRect(0, 0, this.w, this.h); if (!this.O || !this.w) return;
      const M = this.O.meritko, z = this.z / M; x.save(); x.translate(this.w / 2 + this.px, this.h / 2 + this.py); x.rotate(this.uhel); x.scale(z, z); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(this.kan, -this.O.w / 2, -this.O.h / 2); x.restore();
      if (this.o.vrstva) this.o.vrstva(x, (a, b) => this.ven(a, b), this);
      if (this.kur && document.activeElement === this.cv) { const [X, Y] = this.kur; obtah(x, BARVY.cara, 2, () => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(X + 4 * a, Y + 4 * b); x.lineTo(X + 15 * a, Y + 15 * b); } }); }
    }
  }
  window.OTISKY_KRESBA = { skody, BARVY, DRUHY, TYPY, obraz, znacka, stitek, jadro, delta, usecka, obtah, Plocha };
})();
