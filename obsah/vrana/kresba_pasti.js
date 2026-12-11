/* ============================================================
   Vrána v pasti – kresba pastí (prohlížeč, dočasná grafika kódem).
   1) kresliDlazdiciPasti – pevné dlaždice pastí do předkreslené obrazovky
   2) kresliStopyPasti   – nápovědy odvozené z pastí (koleje, stopa vody,
      rýhy pod drtičem, prasklina nad kamenem) do předkreslené obrazovky
   3) kresliPasti        – pohyblivé části každý snímek
   Zásada: každá past má vidět svou nápovědu ještě předtím, než zabije.
   ============================================================ */
(function (V) {
  'use strict';
  const T = V.T;

  // ---------- 1) dlaždice ----------
  // p = kontext předkreslení; vrací true, když dlaždici nakreslila
  V.kresliDlazdiciPasti = function (p, c, px, py, n) {
    const G = V.GRAFIKA;
    if (c === 'o') { kamen(p, px, py, n); return true; }   // píšťala – kreslí se v kresba_bosse.js
    if (c === ',') {   // mraky pod vzducholodí: obláčky přes propast
      p.fillStyle = 'rgba(235,240,250,.55)';
      p.beginPath(); p.arc(px + 2 + n * 4, py + 5, 4 + n * 2, 0, Math.PI * 2); p.arc(px + 6, py + 7, 3.5, 0, Math.PI * 2); p.fill();
      p.fillStyle = 'rgba(255,255,255,.35)'; p.fillRect(px, py + 6, T, 2);
      return true;
    }
    if (c === '<' || c === '>') {   // pás: kovový rám, gumový povrch (pruhy se kreslí za běhu)
      p.fillStyle = '#3a3a40'; p.fillRect(px, py, T, T);
      p.fillStyle = '#1e1e22'; p.fillRect(px, py, T, 3);
      p.fillStyle = '#6a6e74'; p.fillRect(px, py + 3, T, 1); p.fillRect(px + 3, py + 5, 2, 2);
      return true;
    }
    if (G && c === '~' && G.obd(p, 'propadlo', px, py, T, T)) return true;
    if (G && c === '-' && G.obd(p, 'shnile', px, py, T, 5)) return true;
    if (G && c === 'O' && G.ma('pruduch')) {
      kamen(p, px, py, n); G.obd(p, 'pruduch', px - 1, py - 1, T + 2, T + 1);
      return true;
    }
    if (c === '_') {          // deska: kámen podlahy s vyvýšenou deskou (deska sama se kreslí dynamicky)
      kamen(p, px, py, n);
      p.fillStyle = '#211a13'; p.fillRect(px, py, T, 1);
      return true;
    }
    if (c === 'S') {          // vrhač šípů: skála s tmavou dírou uprostřed
      kamen(p, px, py, n);
      p.fillStyle = '#0a0806'; p.fillRect(px + 2, py + 3, 4, 3);
      p.fillStyle = '#3a2f22'; p.fillRect(px + 2, py + 2, 4, 1);
      return true;
    }
    if (c === 'v') {          // podlaha s dírkami (vysouvací hroty)
      kamen(p, px, py, n);
      p.fillStyle = '#7d6a4f'; p.fillRect(px, py, T, 1);
      p.fillStyle = '#0d0a07'; p.fillRect(px + 1, py + 1, 1, 1); p.fillRect(px + 4, py + 1, 1, 1); p.fillRect(px + 6, py + 1, 1, 1);
      return true;
    }
    if (c === '~') {          // propadlo: jinak barevná deska s rovnou rýhou
      p.fillStyle = '#5e5040'; p.fillRect(px, py, T, T);
      p.fillStyle = '#6e5e4a'; p.fillRect(px, py, T, 2);
      p.fillStyle = '#1a140e'; p.fillRect(px, py, 1, T); p.fillRect(px + T - 1, py, 1, T); p.fillRect(px, py + T - 1, T, 1);
      p.fillStyle = '#8a7a60'; p.fillRect(px + 3, py + 3, 2, 1);
      return true;
    }
    if (c === 'O') {          // průduch: mřížka v podlaze se zelenými skvrnami kolem
      kamen(p, px, py, n);
      p.fillStyle = '#7d6a4f'; p.fillRect(px, py, T, 1);
      p.fillStyle = '#0d0a07'; p.fillRect(px + 1, py + 1, 6, 3);
      p.fillStyle = '#4a4e55'; p.fillRect(px + 2, py + 1, 1, 3); p.fillRect(px + 5, py + 1, 1, 3);
      p.fillStyle = 'rgba(120,200,60,.45)';
      p.fillRect(px - 3, py - 1, 3, 1); p.fillRect(px + T, py - 1, 2, 1); p.fillRect(px - 1, py, 1, 2); p.fillRect(px + T, py + 1, 1, 1);
      return true;
    }
    if (c === '-') {          // shnilé prkno: tmavé, prohnuté, s prasklinou
      p.fillStyle = '#4a3420'; p.fillRect(px, py + 1, T, 3);
      p.fillStyle = '#5a4028'; p.fillRect(px, py + 1, T, 1);
      p.fillStyle = '#2a1c10'; p.fillRect(px + 3 + (n * 3 | 0), py + 1, 1, 3);
      p.fillStyle = '#3a2818'; p.fillRect(px + 2, py + 4, 4, 1);
      return true;
    }
    return false;
  };
  function kamen(p, px, py, n) {
    const vz = V.GRAFIKA && V.GRAFIKA.vzor(p, ((V.SVET_GRAFIKA && V._st && V.SVET_GRAFIKA[V._st.id]) || 'sluj') + '_skala');
    p.fillStyle = vz || (n < 0.33 ? '#5a4a38' : n < 0.66 ? '#544433' : '#4e3f30'); p.fillRect(px, py, T, T);
  }

  // ---------- 2) nápovědy odvozené z pastí ----------
  V.kresliStopyPasti = function (p, st, rx, ry) {
    const ox = rx * V.SL * T, oy = ry * V.RA * T, klic = rx + ',' + ry;
    for (const q of st.pasti) {
      if (q.mistnost !== klic) continue;
      if (q.druh === 'vozik') {
        // koleje po podlaze oběma směry až ke zdi
        const ty = Math.floor((q.y + q.h) / T);
        let a = Math.floor(q.x / T), b = a + 1;
        while (!V.pevna(V.dlazdice(st, a - 1, ty - 1)) && V.pevna(V.dlazdice(st, a - 1, ty))) a--;
        while (!V.pevna(V.dlazdice(st, b + 1, ty - 1)) && V.pevna(V.dlazdice(st, b + 1, ty))) b++;
        const y = ty * T - oy;
        p.fillStyle = '#6a6e74'; p.fillRect(a * T - ox, y - 2, (b - a + 1) * T, 1);
        p.fillStyle = '#3a2a1a';
        for (let x = a; x <= b; x++) { p.fillRect(x * T - ox + 1, y - 1, 2, 1); p.fillRect(x * T - ox + 5, y - 1, 2, 1); }
      } else if (q.druh === 'voda') {
        // stopa vody na zdech: zelená čára + řasy přes skálu ve výšce maxima
        const y = q.max - oy;
        for (let x = 0; x < V.SL; x++) {
          if (!V.pevna(V.dlazdice(st, rx * V.SL + x, Math.floor(q.max / T)))) {
            // i na vzdálené stěně sálu zůstala tečkovaná stopa
            p.fillStyle = 'rgba(90,140,80,.35)'; p.fillRect(x * T + 1, y, 2, 1); p.fillRect(x * T + 5, y, 1, 1);
            continue;
          }
          p.fillStyle = 'rgba(90,140,80,.55)'; p.fillRect(x * T, y, T, 1);
          p.fillStyle = 'rgba(60,100,60,.35)'; p.fillRect(x * T, y + 1, T, 2);
          if ((x * 7) % 3 === 0) { p.fillStyle = 'rgba(80,130,70,.5)'; p.fillRect(x * T + 3, y + 3, 1, 2); }
        }
      } else if (q.druh === 'drtic') {
        // rýhy a promáčkliny v podlaze pod drtičem
        let ty = Math.floor(q.y0 / T) + 1;
        while (ty < st.vyska && !V.pevna(V.dlazdice(st, Math.floor(q.x / T), ty))) ty++;
        const y = ty * T - oy;
        p.fillStyle = '#2a2017'; p.fillRect(q.x - ox + 1, y, q.w - 2, 1); p.fillRect(q.x - ox + 3, y + 1, 2, 1); p.fillRect(q.x - ox + 10, y + 1, 3, 1);
        p.fillStyle = 'rgba(0,0,0,.3)'; p.fillRect(q.x - ox - 1, y - 1, 1, 1); p.fillRect(q.x - ox + q.w, y - 1, 1, 1);
      } else if (q.druh === 'kolo') {
        // rýha v podlaze, po které kolo jezdí (nápověda)
        const zar = (st.zarazky || []).filter(z => z.ty === q.ty).map(z => z.tx);
        if (zar.length) {
          const a = Math.min(q.tx, ...zar) * T + 2, b = (Math.max(q.tx, ...zar) + 1) * T - 2, y = (q.ty + 1) * T - oy;
          p.fillStyle = '#1a1612'; p.fillRect(a - ox, y, b - a, 1.5);
          p.fillStyle = 'rgba(255,220,150,.15)'; p.fillRect(a - ox, y + 1.5, b - a, 0.5);
        }
      } else if (q.druh === 'kamen') {
        // prasklina ve stropě nad kamenem
        const x = q.x - ox, y = q.y - oy - 1;
        p.fillStyle = '#1a130c';
        p.fillRect(x - 3, y, 3, 1); p.fillRect(x - 1, y - 1, 2, 1); p.fillRect(x + q.w, y, 3, 1); p.fillRect(x + q.w + 2, y - 1, 2, 1);
      }
    }
  };

  // ---------- 3) pohyblivé části ----------
  const KR = {
    deska(g, q, ox, oy) {
      const x = q.x - ox, y = q.y - oy;
      if (V.GRAFIKA && V.GRAFIKA.obd(g, 'deska', x, y - (q.dole ? 0.5 : 2), T, 3)) return;
      g.fillStyle = q.dole ? '#4e4030' : '#8a7858'; g.fillRect(x + 1, y - (q.dole ? 0 : 1), 6, q.dole ? 1 : 2);
      if (!q.dole) { g.fillStyle = '#a89878'; g.fillRect(x + 1, y - 1, 6, 1); }
    },
    sipy(g, q, ox, oy) {
      for (const s of q.sipy) {
        const x = Math.round(s.x - ox), y = Math.round(s.y - oy);
        g.fillStyle = '#8a6238'; g.fillRect(x, y, 6, 1);
        g.fillStyle = '#c8c8c8'; g.fillRect(s.vx < 0 ? x - 1 : x + 6, y, 1, 1);
        g.fillStyle = '#e8e0d0'; g.fillRect(s.vx < 0 ? x + 5 : x, y - 1, 1, 3);
      }
    },
    hroty(g, q, ox, oy) {
      const x = q.x - ox, y = q.y - oy;
      let v = 0;
      if (q.stav === 'tres') v = 1;                          // špičky vykouknou – poslední varování
      else if (q.stav === 'venku') v = 7;
      else if (q.stav === 'zpet') v = Math.max(0, Math.round(7 * (q.t - 0.9) / 0.3));
      if (!v) return;
      for (const k of [1, 4, 6]) {
        g.fillStyle = '#9aa0a8'; g.fillRect(x + k, y - v, 1, v);
        g.fillStyle = '#e0e4e8'; g.fillRect(x + k, y - v, 1, 1);
      }
    },
    propadlo(g, q, ox, oy) {
      if (!q.otevreno) return;
      const x = q.x - ox, y = q.y - oy;                    // sklopená deska visí na pantu
      g.fillStyle = '#5e5040'; g.fillRect(x, y, 2, T);
      g.fillStyle = '#3a3a40'; g.fillRect(x, y, 2, 1);
    },
    kamen(g, q, ox, oy) {
      if (q.stav === 'pryc') return;
      const tres = q.stav === 'tres' ? Math.round(Math.sin(performance.now() / 25)) : 0;
      const x = Math.round(q.x - ox) + tres, y = Math.round(q.y - oy);
      if (V.GRAFIKA && V.GRAFIKA.snimek(g, 'kamen', x + q.w / 2, y + q.h, 1, {})) return;
      g.fillStyle = '#6a5a46'; g.fillRect(x, y, q.w, q.h - 1);
      g.fillStyle = '#8a7a60'; g.fillRect(x + 1, y + 1, 3, 1);
      g.fillStyle = '#3a2e22'; g.fillRect(x, y + q.h - 2, q.w, 1); g.fillRect(x + q.w - 1, y, 1, q.h - 1);
    },
    balvan(g, q, ox, oy) {
      if (q.stav === 'pryc') return;
      const x = Math.round(q.x - ox), y = Math.round(q.y - oy);
      if (V.GRAFIKA && V.GRAFIKA.snimek(g, 'balvan', q.x - ox + 8, q.y - oy + 8, 1, { kotva: 'stred', uhel: (q.x - (q.x0 ?? (q.x0 = q.x))) / 8 })) return;
      g.fillStyle = '#5c5048';
      g.fillRect(x + 3, y, 10, 16); g.fillRect(x, y + 3, 16, 10); g.fillRect(x + 1, y + 1, 14, 14);
      g.fillStyle = '#7a6c60'; g.fillRect(x + 3, y + 2, 6, 3); g.fillRect(x + 2, y + 4, 2, 4);
      g.fillStyle = '#3e342e'; g.fillRect(x + 10, y + 11, 4, 3); g.fillRect(x + 13, y + 6, 2, 6);
      // otáčení: rýha se posouvá podle polohy
      const f = ((q.x / 3) | 0) % 4;
      g.fillStyle = '#2e2620';
      if (f === 0) g.fillRect(x + 5, y + 7, 6, 1); else if (f === 1) { g.fillRect(x + 6, y + 5, 1, 2); g.fillRect(x + 8, y + 8, 1, 2); }
      else if (f === 2) g.fillRect(x + 7, y + 4, 1, 7); else { g.fillRect(x + 9, y + 5, 1, 2); g.fillRect(x + 6, y + 8, 1, 2); }
    },
    vozik(g, q, ox, oy) {
      if (q.stav === 'pryc') return;
      const x = Math.round(q.x - ox), y = Math.round(q.y - oy);
      if (V.GRAFIKA && V.GRAFIKA.snimek(g, 'vozik', q.x - ox + q.w / 2, q.y - oy + q.h, q.vx < 0 ? -1 : 1, {})) return;
      g.fillStyle = '#5a4a3a'; g.fillRect(x, y + 1, 16, 6);
      g.fillStyle = '#7a6a50'; g.fillRect(x, y + 1, 16, 1);
      g.fillStyle = '#3a3a40'; g.fillRect(x, y, 1, 7); g.fillRect(x + 15, y, 1, 7); g.fillRect(x + 7, y + 2, 2, 5);
      g.fillStyle = '#6a6a50'; g.fillRect(x + 2, y - 1, 5, 2); g.fillRect(x + 9, y, 4, 1);   // náklad rudy
      const k = ((q.x / 2) | 0) % 2;
      g.fillStyle = '#202024'; g.fillRect(x + 2, y + 7, 3, 3); g.fillRect(x + 11, y + 7, 3, 3);
      g.fillStyle = '#7d838c'; g.fillRect(x + 3 + k, y + 8, 1, 1); g.fillRect(x + 12 + k, y + 8, 1, 1);
    },
    drtic(g, q, ox, oy) {
      const x = Math.round(q.x - ox), y = Math.round(q.y - oy);
      // řetěz od stropu
      let top = q.y0 - oy;
      while (top > 0 && !V.pevna(V.dlazdice(V._st, Math.floor((q.x + 7) / T), Math.floor((top + oy - 1) / T)))) top -= T;
      g.fillStyle = '#5c6168';
      for (let yy = top; yy < y; yy += 3) g.fillRect(x + 7, yy, 2, 2);
      if (V.GRAFIKA && V.GRAFIKA.obd(g, 'drtic', q.x - ox, q.y - oy - 2, q.w, q.h + 2)) return;
      g.fillStyle = '#6a6460'; g.fillRect(x, y, q.w, q.h);
      g.fillStyle = '#8a847e'; g.fillRect(x, y, q.w, 1); g.fillRect(x + 2, y + 3, 4, 1);
      g.fillStyle = '#3a3634'; g.fillRect(x, y + q.h - 1, q.w, 1); g.fillRect(x + 11, y + 4, 3, 1);
      g.fillStyle = '#4a4440'; for (let i = 1; i < q.w; i += 3) g.fillRect(x + i, y + q.h - 3, 1, 2);
    },
    kyvadlo(g, q, ox, oy) {
      if (q.L === null) return;
      const ax = q.ax - ox, ay = q.ay - oy;
      // trám a řetěz ke stropu
      let top = ay;
      while (top > 0 && !V.pevna(V.dlazdice(V._st, Math.floor(q.ax / T), Math.floor((top + oy - 1) / T)))) top -= T;
      g.fillStyle = '#5c6168'; for (let yy = top; yy < ay; yy += 3) g.fillRect(ax - 1, yy, 2, 2);
      g.fillStyle = '#6b4a2a'; g.fillRect(ax - 6, ay - 2, 12, 3);
      // tyč
      const bx = q.bx - ox, by = q.by - oy, kroku = Math.ceil(q.L / 2);
      g.fillStyle = '#7d838c';
      for (let i = 0; i <= kroku; i++) g.fillRect(Math.round(ax + (bx - ax) * i / kroku), Math.round(ay + (by - ay) * i / kroku), 1, 1);
      // ostří: z archu natočené podle výkyvu, jinak půlměsíc kolmo k tyči
      if (V.GRAFIKA && V.GRAFIKA.snimek(g, 'ostri', bx, by, 1, { kotva: 'stred', uhel: -Math.atan2(bx - ax, by - ay) })) return;
      const ux = (bx - ax) / q.L, uy = (by - ay) / q.L;
      for (let k = -5; k <= 5; k++) {
        const zakriveni = 2 - Math.abs(k) * 0.4;
        g.fillStyle = Math.abs(k) > 3 ? '#e8ecf0' : '#b8bec6';
        g.fillRect(Math.round(bx - uy * k + ux * zakriveni), Math.round(by + ux * k + uy * zakriveni), 1, 2);
      }
    },
    mriz(g, q, ox, oy) {
      const x = q.x - ox, y0 = q.ty * T - oy;
      if (q.stav === 'nahore') {
        // hroty mříže vykukují u stropu
        g.fillStyle = '#7d838c'; g.fillRect(x + 1, y0, 1, 3); g.fillRect(x + 5, y0, 1, 3);
        g.fillStyle = '#c8ccd2'; g.fillRect(x + 1, y0 + 3, 1, 1); g.fillRect(x + 5, y0 + 3, 1, 1);
        g.fillStyle = '#5c6168'; g.fillRect(x, y0, T, 1);
      } else if (q.stav === 'pada') {
        const h = Math.round(q.spodek - q.ty * T);
        g.fillStyle = '#4a4e55'; g.fillRect(x + 1, y0, 1, h); g.fillRect(x + 5, y0, 1, h);
        g.fillStyle = '#7d838c'; g.fillRect(x + 2, y0, 1, h); g.fillRect(x + 6, y0, 1, h);
        g.fillStyle = '#c8ccd2'; g.fillRect(x + 1, y0 + h - 1, 2, 2); g.fillRect(x + 5, y0 + h - 1, 2, 2);
      }
    },
    voda(g, q, ox, oy) {
      if (q.hladina === null || q.hladina >= q.dno) return;
      const y = Math.round(q.hladina - oy), t = performance.now() / 1000;
      g.fillStyle = 'rgba(40,90,120,.55)'; g.fillRect(0, y, V.SL * T, q.dno - q.hladina);
      g.fillStyle = 'rgba(150,200,220,.7)';
      for (let x = 0; x < V.SL * T; x += 4) g.fillRect(x, y + (Math.sin(t * 4 + x * 0.3) > 0 ? 0 : 1), 3, 1);
      const h = V._st.hrac;
      if (q.podVodou > 0) {    // bubliny nad hlavou tonoucího
        g.fillStyle = '#d0f0ff';
        for (let i = 0; i < 3; i++) g.fillRect(Math.round(h.x - ox + 3 + Math.sin(t * 6 + i) * 2), Math.round(h.y - oy - 3 - ((t * 20 + i * 6) % 14)), 1, 1);
      }
    },
    plyn(g, q, ox, oy) {
      if (q.stav !== 'syci' && q.stav !== 'mizi') return;
      const m = V.mrakPlynu(q), t = performance.now() / 1000;
      const a = q.stav === 'mizi' ? q.mrak * 0.5 : 0.5;
      for (let i = 0; i < 26; i++) {
        const fx = (Math.sin(i * 12.9 + t * 1.3) * 0.5 + 0.5), fy = (Math.sin(i * 7.7 + t * 0.9) * 0.5 + 0.5);
        const r = 3 + (i % 3);
        g.fillStyle = `rgba(${110 + (i % 3) * 20},${190 + (i % 2) * 30},70,${a * (0.5 + (i % 4) * 0.12)})`;
        g.fillRect(Math.round(m.x - ox + fx * (m.w - r)), Math.round(m.y - oy + fy * Math.max(1, m.h - r)), r, r);
      }
    },
    vitr(g, q, ox, oy) {
      const x = q.x - ox + T / 2, y = q.y - oy + T, t = performance.now() / 1000;
      const mavani = q.stav === 'klid' ? 0.5 : q.stav === 'varuje' ? 3 : 1.5;
      if (!(V.GRAFIKA && V.GRAFIKA.snimek(g, 'praporek', x, y, q.smer, { uhel: Math.sin(t * 8 * mavani) * 0.04 * mavani }))) {
        g.fillStyle = '#6a5a40'; g.fillRect(x, y - 14, 1, 14);
        g.fillStyle = '#c03028'; g.fillRect(x + (q.smer > 0 ? 1 : -7), y - 14 + Math.sin(t * 10 * mavani), 6, 3);
      }
      if (q.stav === 'fouka') {   // proužky větru přes obrazovku
        g.fillStyle = 'rgba(230,240,255,.45)';
        for (let i = 0; i < 14; i++) {
          const yy = (i * 37) % (V.RA * T - 30) + 12, xx = ((t * 260 * q.smer + i * 97) % (V.SL * T) + V.SL * T) % (V.SL * T);
          g.fillRect(xx, yy, 14, 0.7);
        }
      }
    },
    vrtule(g, q, ox, oy) {
      const x = q.cx - ox, y = q.cy - oy;
      g.fillStyle = '#3a3a40'; g.fillRect(x - 1, y, 2, V.RA * T);   // osa do podlahy
      if (V.GRAFIKA && V.GRAFIKA.snimek(g, 'vrtule', x, y, 1, { kotva: 'stred', uhel: q.uhel })) return;
      g.fillStyle = q.stav === 'toci' ? '#c8a040' : '#9a7a30';
      for (let k = 0; k < 4; k++) {
        const u = q.uhel + k * Math.PI / 2;
        for (let r = 2; r < q.r; r++) g.fillRect(x + Math.cos(u) * r - 1, y + Math.sin(u) * r - 1, 2, 2);
      }
      g.fillStyle = '#5a4a30'; g.fillRect(x - 1.5, y - 1.5, 3, 3);
    },
    kolo(g, q, ox, oy) {
      const x = q.cx - ox, y = q.cy - oy;
      if (V.GRAFIKA && V.GRAFIKA.snimek(g, 'kolo', x, y, 1, { kotva: 'stred', uhel: q.uhel })) return;
      g.fillStyle = '#6a6e74'; g.beginPath(); g.arc(x, y, q.r - 1.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8a8e94';
      for (let k = 0; k < 10; k++) { const u = q.uhel + k * Math.PI / 5; g.fillRect(x + Math.cos(u) * q.r - 1, y + Math.sin(u) * q.r - 1, 2, 2); }
      g.fillStyle = '#3a3a40'; g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill();
    },
    zaval(g, q, ox, oy) {
      if (q.stav !== 'bezi') return;
      const x = q.fx - ox, t = performance.now() / 1000;
      // stěna prachu a kamení za čelem
      const gr = g.createLinearGradient(x, 0, x - q.smer * 60, 0);
      gr.addColorStop(0, 'rgba(90,70,50,.0)'); gr.addColorStop(0.25, 'rgba(70,55,40,.75)'); gr.addColorStop(1, 'rgba(30,24,18,.95)');
      g.fillStyle = gr; g.fillRect(q.smer > 0 ? x - 60 : x, 0, 60, V.RA * T);
      g.fillStyle = '#5a4a38';
      for (let i = 0; i < 10; i++) {
        const yy = ((t * 140 + i * 31) % (V.RA * T)), xx = x - q.smer * (4 + (i * 7) % 24);
        g.fillRect(xx, yy, 2 + i % 3, 2 + i % 2);
      }
    },
    most(g, q, ox, oy) {
      if (q.pryc || q.t < 0) return;
      // praská: prkno se chvěje a sype třísky
      const x = q.x - ox, y = q.y - oy;
      g.fillStyle = '#2a1c10'; g.fillRect(x + 2, y + 1, 1, 3); g.fillRect(x + 5, y + 2, 1, 2);
      if ((performance.now() / 60 | 0) % 2) { g.fillStyle = '#6a4a2a'; g.fillRect(x + 3, y + 5, 1, 1); }
    },
  };
  V.KRESBA_PASTI = KR;

  // pohyblivé plošiny: klec (svislá) a plošina (vodorovná); pásy: běžící pruhy
  V.kresliPlosiny = function (g, st, ox, oy) {
    const G = V.GRAFIKA, t = performance.now() / 1000;
    for (const p of st.plosiny || []) {
      if (p.mistnost !== st.mistnost) continue;
      const x = p.x - ox, y = p.y - oy;
      if (p.osa === 'v') {
        // lano ke stropu
        let top = y;
        while (top > 0 && !V.pevna(V.dlazdice(st, Math.floor((p.x + 8) / T), Math.floor((top + oy - 1) / T)))) top -= T;
        g.fillStyle = '#6a5a40'; g.fillRect(x + 7.5, top, 1, y - 18 - top);
        if (!(G && G.obd(g, 'klec', x - 1, y - 20, p.w + 2, 24))) {
          g.fillStyle = '#4a4e55'; g.fillRect(x, y, p.w, 3);
          g.fillStyle = '#7d838c'; g.fillRect(x, y, p.w, 1);
          g.fillStyle = '#5c6168'; for (const k of [0, 5, 10, 15]) g.fillRect(x + k, y - 18, 1, 18);
          g.fillRect(x, y - 18, p.w, 1); g.fillRect(x, y - 9, p.w, 0.6);
        }
      } else if (!(G && G.obd(g, 'plosina', x - 1, y - 1, p.w + 2, 6))) {
        g.fillStyle = '#7a5530'; g.fillRect(x, y, p.w, 3);
        g.fillStyle = '#9a7040'; g.fillRect(x, y, p.w, 1);
        g.fillStyle = '#4a4e55'; g.fillRect(x, y + 3, p.w, 1); g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x + p.w - 2, y + 1, 1, 1);
      }
    }
    // pásy v obrazovce: pruhy se posouvají ve směru pásu
    const [rx, ry] = st.mistnost.split(',').map(Number);
    const posun = (t * V.PAS) % 4;
    for (let y = ry * V.RA; y < (ry + 1) * V.RA; y++) for (let x = rx * V.SL; x < (rx + 1) * V.SL; x++) {
      const c = st.dlazdice[y * st.sirka + x];
      if (c !== '<' && c !== '>') continue;
      const px = x * T - ox, py = y * T - oy, sm = c === '>' ? 1 : -1;
      g.fillStyle = '#4a4a50';
      for (let k = -4; k < T; k += 4) { const xx = px + ((k + sm * posun) % 8 + 8) % 8; if (xx < px + T - 1) g.fillRect(xx, py, 1.2, 2.5); }
    }
  };
  V.kresliPasti = function (g, st, ox, oy) {
    V._st = st;
    for (const q of st.pasti) if (q.mistnost === st.mistnost && KR[q.druh] && q.druh !== 'voda') KR[q.druh](g, q, ox, oy);
  };
  V.kresliVodu = function (g, st, ox, oy) {    // voda až přes hrdinu
    V._st = st;
    for (const q of st.pasti) if (q.mistnost === st.mistnost && q.druh === 'voda') KR.voda(g, q, ox, oy);
  };
})(VRANA);
