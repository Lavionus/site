/* ============================================================
   Vrána v pasti – načítání grafiky a kreslení z atlasu (prohlížeč).
   Atlas (atlas.js, generovaný) má rozměry v px při REF px na logický
   pixel; kreslí se v logických souřadnicích (plátno má transformaci K).
   Když obrázek ještě není načtený, kreslicí funkce vrátí false a volající
   nakreslí náhradu kódem.
   ============================================================ */
(function (V) {
  'use strict';
  const A = V.ATLAS || { REF: 4, archy: {}, textury: [], obrazy: [] };
  const REF = A.REF;
  const img = {}, hotovo = {};
  let poNacteni = () => {};

  function nacti(jmeno) {
    const i = new Image();
    i.onload = () => { hotovo[jmeno] = true; poNacteni(jmeno); };
    i.onerror = () => { /* chybějící obrázek = zůstane kresba kódem */ };
    i.src = 'vrana/img/' + jmeno + '.webp';
    img[jmeno] = i;
  }
  for (const a of Object.keys(A.archy)) nacti(a);
  for (const t of A.textury) nacti(t);
  for (const o of A.obrazy) nacti(o);

  // kde se snímek najde: hledá ve všech archech
  function najdi(snimek) {
    for (const [arch, s] of Object.entries(A.archy)) if (s[snimek] && hotovo[arch]) return [arch, s[snimek]];
    return null;
  }
  const vzory = new Map();   // CanvasPattern podle (kontext, textura)

  // sada textur a pozadí podle světa (výchozí jeskyně)
  V.SVET_GRAFIKA = Object.assign({ klaster: 'klaster', dul: 'dul', vzducholod: 'vzducholod', tovarna: 'tovarna' }, V.SVET_GRAFIKA || {});
  V.GRAFIKA = {
    REF,
    pripravena: jmeno => !!hotovo[jmeno],
    ma: snimek => !!najdi(snimek),
    rozmer(snimek) { const f = najdi(snimek); return f ? [f[1][2] / REF, f[1][3] / REF] : null; },
    poNacteni(fn) { poNacteni = fn; },
    obraz: jmeno => hotovo[jmeno] ? img[jmeno] : null,
    /* nakreslí snímek ukotvený vodorovně na cx (střed, nebo záda při kotva='zada') a spodkem na yPata;
       smer < 0 = zrcadlit (archy jsou otočené doprava) */
    snimek(g, snimek, cx, yPata, smer, o) {
      const f = najdi(snimek);
      if (!f) return false;
      o = o || {};
      const [x, y, w, h] = f[1], dw = w / REF * (o.meritko || 1), dh = h / REF * (o.meritko || 1);
      g.save();
      g.translate(cx, yPata);
      if (o.uhel) g.rotate(o.uhel);
      if (smer < 0) g.scale(-1, 1);
      if (o.alfa !== undefined) g.globalAlpha *= o.alfa;
      const x0 = o.kotva === 'zada' ? -(o.zada || 4) : o.kotva === 'stred' ? -dw / 2 : -dw / 2;
      const y0 = o.kotva === 'stred' ? -dh / 2 : -dh;
      g.drawImage(img[f[0]], x, y, w, h, x0, y0, dw, dh);
      g.restore();
      return true;
    },
    // snímek natažený do obdélníku (dlaždice: prkno, žebřík, páka…)
    obd(g, snimek, x, y, w, h) {
      const f = najdi(snimek);
      if (!f) return false;
      g.drawImage(img[f[0]], f[1][0], f[1][1], f[1][2], f[1][3], x, y, w, h);
      return true;
    },
    // vzor textury (opakuje se po 256 px = 64 logických px)
    vzor(g, textura) {
      if (!hotovo[textura]) return null;
      let m = vzory.get(g);
      if (!m) { m = {}; vzory.set(g, m); }
      if (!m[textura]) {
        const p = g.createPattern(img[textura], 'repeat');
        if (p.setTransform) p.setTransform(new DOMMatrix().scale(1 / REF));
        m[textura] = p;
      }
      return m[textura];
    },
  };
})(VRANA);
