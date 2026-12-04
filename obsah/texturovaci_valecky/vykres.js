/* Texturovací válečky – výkres A4 naležato ve formátu pantograf/sablona.js ({W, H, prvky}; kreslí PANTO_SAB.svgStrana / pdfStranky):
   podélný profil válečku s kótami (Ø vrcholů, Ø základu, kroužky, díra, délky), tabulka parametrů a výpočtů,
   OTISK V HLÍNĚ 1:1 (obrysy motivu v polovině hloubky – kontrola velikosti vzoru proti vytištěnému měřítku 50 mm).
   Bez DOM, běží i v node. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.TVAL;
  const fmt = (x, d = 1) => K.fmt(x, d);

  /** Obrysy výškové mapy na úrovni lvl (marching squares) → úsečky [[x0, y0, x1, y1]…] v jednotkách mřížky. */
  function obrysy(data, w, h, lvl, i0 = 0, j0 = 0, i1 = w - 1, j1 = h - 1) {
    const out = [];
    const v = (i, j) => data[j * w + i];
    const bod = (ia, ja, ib, jb) => { const a = v(ia, ja), b = v(ib, jb), t = Math.abs(b - a) < 1e-12 ? 0.5 : (lvl - a) / (b - a); return [ia + (ib - ia) * t, ja + (jb - ja) * t]; };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const c = (v(i, j) > lvl ? 1 : 0) | (v(i + 1, j) > lvl ? 2 : 0) | (v(i + 1, j + 1) > lvl ? 4 : 0) | (v(i, j + 1) > lvl ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const e = [bod(i, j, i + 1, j), bod(i + 1, j, i + 1, j + 1), bod(i, j + 1, i + 1, j + 1), bod(i, j, i, j + 1)];   // dole, vpravo, nahoře, vlevo
      const par = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 2], [0, 1]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 3], [1, 2]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[0, 3]] }[c];
      for (const [a, b] of par) out.push([e[a][0], e[a][1], e[b][0], e[b][1]]);
    }
    return out;
  }

  function stranka(p, model, meta = {}) {
    const W = 297, H = 210, P = [], o = model.o;
    const cara = (b, s = 0.3, z = false, d) => P.push({ t: 'l', b, s, z, d });
    const text = (x, y, txt, h = 2.6, a = 'l', b = false) => P.push({ t: 'txt', x, y, h, txt: String(txt), a, b, rot: 0 });
    cara([[8, 8], [W - 8, 8], [W - 8, H - 8], [8, H - 8]], 0.4, true);
    text(12, 15, `${p.nazev || 'Texturovací váleček'} – ${K.NAZVY.druh[p.druh]}`, 4.2, 'l', true);
    text(W - 12, 15, meta.datum || '', 2.6, 'r');
    // ---- tabulka vpravo
    const def = K.VZ.podleId(p.vzor.id), radky = [];
    if (K.valcovy(p.druh)) {
      radky.push(['Ø vrcholů reliéfu', `${fmt(o.D, 2)} mm`], ['Ø základu', `${fmt(2 * o.Rb, 2)} mm`], ['Délka', `${fmt(o.L, 1)} mm`], ['Díra', `Ø ${fmt(2 * o.rb, 2)} mm`]);
      if (o.kruzky) radky.push(['Kroužky', `Ø ${fmt(2 * o.Rk, 2)} × ${fmt(p.kruzky.sirka, 1)} mm`], ['Tloušťka plátu', `${fmt(o.plat, 1)} mm (pod otiskem ${fmt(o.podOtiskem, 1)})`]);
      radky.push(['Obvod (vrcholy)', `${fmt(o.C, 1)} mm`], ['Otisk na otáčku', `${fmt(o.delkaOtacky, 1)} mm`]);
      if (o.segmentu > 1) radky.push(['Segmenty', `${o.segmentu} × ${fmt(o.Ls, 1)} mm${o.zamek ? ', zámek' : ''}`]);
    }
    if (p.druh === 'deska') radky.push(['Deska', `${fmt(o.desW, 1)} × ${fmt(o.desL, 1)} × ${fmt(p.deska.tl, 1)} mm`]);
    if (p.druh !== 'kalibrace') {
      radky.push(['Vzor', `${def.nazev}${def.text ? ` „${p.vzor.text}“` : ''}`], ['Opakování po obvodu', `${o.n}× · dlaždice ${fmt(o.tileW, 2)} mm`]);
      radky.push(['Hloubka · úkos', `${fmt(p.relief.hloubka, 2)} mm · ${fmt(p.relief.ukos, 0)}°`], ['Polarita', K.NAZVY.polarita[p.relief.polarita].split(' –')[0]]);
      radky.push([`Po výpalu (−${fmt(p.hlina.smrsteni, 0)} %)`, `dlaždice ${fmt(o.po.tileW, 2)} mm, hloubka ${fmt(o.po.h, 2)} mm`]);
    } else radky.push(['Hloubky', o.kal.hloubky.map(x => fmt(x, 1)).join(' · ') + ' mm'], ['Šířky žeber', o.kal.zebra.map(x => fmt(x, 1)).join(' · ') + ' mm'], ['Úkos boků', `${fmt(p.relief.ukos, 0)}°`]);
    let y = 26;
    const xT = 168;
    for (const [a, b] of radky) { text(xT, y, a, 2.6); text(W - 12, y, b, 2.6, 'r', true); cara([[xT, y + 1.4], [W - 12, y + 1.4]], 0.1); y += 6; }
    // ---- profil válečku (osa vodorovně), měřítko podle místa
    if (K.valcovy(p.druh)) {
      const bx0 = 14, bx1 = 158, by0 = 24, by1 = 118, Rmax = Math.max(o.R, o.kruzky ? o.Rk : 0);
      const M = Math.min(1, (bx1 - bx0 - 24) / o.L, (by1 - by0 - 18) / (2 * Rmax));
      const cx = bx0 + 12, cy = (by0 + by1) / 2;
      const X = z => cx + z * M, Y = r => cy - r * M;
      const profil = [].concat(o.dolni, [[o.za, o.Rb]], [[o.za + 0.01, o.R], [o.zb - 0.01, o.R]], [[o.zb, o.Rb]], o.horni);
      const nahore = profil.map(([z, r]) => [X(z), Y(r)]), dole = profil.map(([z, r]) => [X(z), Y(-r)]);
      cara(nahore, 0.45); cara(dole, 0.45);
      cara([nahore[0], dole[0]], 0.45); cara([nahore[nahore.length - 1], dole[dole.length - 1]], 0.45);
      cara([[X(o.za), Y(o.Rb)], [X(o.zb), Y(o.Rb)]], 0.2, false, 'c'); cara([[X(o.za), Y(-o.Rb)], [X(o.zb), Y(-o.Rb)]], 0.2, false, 'c');
      cara([[X(0), Y(o.rb)], [X(o.L), Y(o.rb)]], 0.2, false, 'c'); cara([[X(0), Y(-o.rb)], [X(o.L), Y(-o.rb)]], 0.2, false, 'c');
      cara([[X(-4), cy], [X(o.L + 4), cy]], 0.15, false, 'o');
      // šrafa pásma reliéfu
      for (let z = o.za + 2; z < o.zb; z += Math.max(2, 3 / M)) { cara([[X(z), Y(o.R)], [X(Math.min(o.zb, z + 1.5)), Y(o.Rb)]], 0.12); cara([[X(z), Y(-o.R)], [X(Math.min(o.zb, z + 1.5)), Y(-o.Rb)]], 0.12); }
      if (o.segmentu > 1) for (let k = 1; k < o.segmentu; k++) cara([[X(k * o.Ls), Y(Rmax + 2)], [X(k * o.Ls), Y(-Rmax - 2)]], 0.25, false, 'c');
      // kóty
      const kotaV = (x, r0, r1, txt) => { cara([[x, Y(r0)], [x, Y(r1)]], 0.15); cara([[x - 1, Y(r0)], [x + 1, Y(r0)]], 0.15); cara([[x - 1, Y(r1)], [x + 1, Y(r1)]], 0.15); text(x + 1.5, (Y(r0) + Y(r1)) / 2 + 1, txt, 2.4); };
      kotaV(X(o.L) + 6, -o.R, o.R, `Ø ${fmt(o.D, 1)}`);
      if (o.kruzky) kotaV(X(o.L) + 18, -o.Rk, o.Rk, `Ø ${fmt(2 * o.Rk, 1)}`);
      const yk = Y(-Rmax) + 7;
      cara([[X(0), yk], [X(o.L), yk]], 0.15); cara([[X(0), yk - 1], [X(0), yk + 1]], 0.15); cara([[X(o.L), yk - 1], [X(o.L), yk + 1]], 0.15);
      text((X(0) + X(o.L)) / 2, yk - 1, `${fmt(o.L, 1)}`, 2.4, 'c');
      text(bx0, by1 + 2, `Podélný řez – M ${M >= 0.999 ? '1:1' : '1:' + fmt(1 / M, 2)} · čárkovaně základ reliéfu a díra Ø ${fmt(2 * o.rb, 2)}`, 2.3);
    } else {
      const sir = p.druh === 'deska' ? o.desW : o.kal.W, del = p.druh === 'deska' ? o.desL : o.kal.H, tl = p.druh === 'deska' ? p.deska.tl : p.kalibrace.tl;
      const M = Math.min(1, 130 / sir, 80 / del), x0 = 16, y0 = 26;
      cara([[x0, y0], [x0 + sir * M, y0], [x0 + sir * M, y0 + del * M], [x0, y0 + del * M]], 0.45, true);
      if (p.druh === 'kalibrace') {   // pole s hloubkami (sloupce) a šířkami žeber (řádky), pohled shora
        const k = o.kal, X = x => x0 + x * M, Y = y => y0 + (k.H - y) * M;
        k.hloubky.forEach((hd, c) => {
          const fx = k.okraj + k.stitekX + c * (k.fw + k.mez);
          text(X(fx + k.fw / 2), Y(k.H - k.okraj - k.stitekY / 2) + 1, `${fmt(hd, 1)}`, 2.4, 'c', true);
          k.zebra.forEach((wz, r) => { const fy = k.okraj + (k.zebra.length - 1 - r) * (k.fh + k.mez); cara([[X(fx), Y(fy)], [X(fx + k.fw), Y(fy)], [X(fx + k.fw), Y(fy + k.fh)], [X(fx), Y(fy + k.fh)]], 0.2, true); });
        });
        k.zebra.forEach((wz, r) => text(X(k.okraj + k.stitekX / 2), Y(k.okraj + (k.zebra.length - 1 - r) * (k.fh + k.mez) + k.fh / 2) + 1, `${fmt(wz, 1)}`, 2.4, 'c', true));
        text(X(k.okraj), Y(k.H) - 2, 'hloubka (mm) →  ·  šířka žebra nahoře (mm) ↓', 2.2);
      }
      text(x0, y0 + del * M + 6, `Půdorys ${fmt(sir, 1)} × ${fmt(del, 1)} mm, tloušťka ${fmt(tl, 1)} + reliéf – M ${M >= 0.999 ? '1:1' : '1:' + fmt(1 / M, 2)}`, 2.3);
    }
    // ---- otisk 1:1 (výřez)
    const kal = p.druh === 'kalibrace', mp = model.mapa;
    let ot = kal ? { w: mp.NX, h: mp.NY, mmX: mp.dx, mmY: mp.dy, hloubka: 0.3, valec: false, data: (() => {   // žebra shora, nezrcadleně
      const d = new Float32Array(mp.NX * mp.NY);
      for (let j = 0; j < mp.NY; j++) for (let i = 0; i < mp.NX; i++) d[(mp.NY - 1 - j) * mp.NX + i] = mp.data[j * mp.NX + i];
      return d;
    })() } : K.otisk(model);
    const ox0 = 14, oy0 = 128, ow = 200, oh = 64;
    text(ox0, oy0 - 2, kal ? 'Žebra shora 1:1 (obrys paty 0,15 mm nad podkladem) – výřez' : 'Otisk v hlíně 1:1 (pohled shora, obrys motivu v polovině hloubky) – výřez', 2.6, 'l', true);
    cara([[ox0, oy0], [ox0 + ow, oy0], [ox0 + ow, oy0 + oh], [ox0, oy0 + oh]], 0.3, true);
    if (ot && ot.valec) {   // válec: otáčky za sebou, aby výřez vyplnil okno
      const w2 = Math.min(Math.ceil(ow / ot.mmX) + 2, ot.w * 4), d2 = new Float32Array(w2 * ot.h);
      for (let j = 0; j < ot.h; j++) for (let i = 0; i < w2; i++) d2[j * w2 + i] = ot.data[j * ot.w + (i % ot.w)];
      ot = Object.assign({}, ot, { w: w2, data: d2 });
    }
    if (ot) {
      const ni = Math.min(ot.w - 1, Math.floor(ow / ot.mmX)), nj = Math.min(ot.h - 1, Math.floor(oh / ot.mmY));
      const seg = obrysy(ot.data, ot.w, ot.h, kal ? 0.15 : ot.hloubka / 2, 0, 0, ni, nj);
      for (const [a, b, c, d] of seg) cara([[ox0 + a * ot.mmX, oy0 + b * ot.mmY], [ox0 + c * ot.mmX, oy0 + d * ot.mmY]], 0.2);
      if (ot.valec) { text(ox0 + ow + 3, oy0 + 4, `jedna otáčka = ${fmt(o.C, 1)} mm`, 2.3); if (o.C < ow) cara([[ox0 + o.C, oy0], [ox0 + o.C, oy0 + oh]], 0.2, false, 'c'); }
    }
    // měřítko 50 mm + kontrolní čtverec
    const mx = ox0 + ow + 12, my = oy0 + 20;
    cara([[mx, my], [mx + 50, my]], 0.5);
    for (let k = 0; k <= 5; k++) cara([[mx + 10 * k, my - (k % 5 ? 1.2 : 2.5)], [mx + 10 * k, my]], 0.3);
    text(mx, my + 4, 'měřítko 50 mm – zkontrolujte tisk 100 %', 2.2);
    cara([[mx, my + 10], [mx + 30, my + 10], [mx + 30, my + 40], [mx, my + 40]], 0.3, true);
    text(mx + 15, my + 26, '30 × 30', 2.4, 'c');
    text(12, H - 11, `Smrštění hlíny ${fmt(p.hlina.smrsteni, 0)} % typické – ověřit (${K.AKTUALIZACE}). PLA/PETG nejsou bez úprav potravinově bezpečné.`, 2.2);
    return { W, H, prvky: P };
  }

  const API = { stranka, obrysy };
  if (uzel) module.exports = API; else window.TVAL_VYK = API;
})();
