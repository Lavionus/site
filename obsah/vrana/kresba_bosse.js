/* ============================================================
   Vrána v pasti – kresba bosse Zatopeného kláštera (prohlížeč).
   Varhany s varhaníkem (kulisa na kůru), píšťaly ve zdi (rozsvícené =
   varování), měchy, zvukové vlny. Bez načtené grafiky náhrada kódem.
   ============================================================ */
(function (V) {
  'use strict';
  const T = V.T;
  V.kresliBosse = function (g, st, ox, oy) {
    const G = V.GRAFIKA, t = performance.now() / 1000;
    for (const p of st.pasti) {
      if (p.mistnost !== st.mistnost) continue;
      if (p.druh === 'varhany') {
        const cx = p.x + p.w / 2 - ox, pata = p.y + p.h - oy;
        if (!(G && G.snimek(g, 'varhany', cx + 6, pata, 1, {}))) { g.fillStyle = '#4a3020'; g.fillRect(cx - 14, pata - 40, 28, 40); }
        const sn = p.stav === 'porazen' ? 'varhanikPoraz' : p.zniceno > 0 && (t * 2 | 0) % 3 === 0 ? 'varhanikZly' : (t * 4 | 0) % 2 ? 'varhanik1' : 'varhanik2';
        if (!(G && G.snimek(g, sn, cx - 6, pata, 1, {}))) { g.fillStyle = '#1a1414'; g.fillRect(cx - 14, pata - 18, 12, 18); }
        // vlny: tyrkysové chvějící se kruhy
        for (const w of p.vlny) {
          const x = w.x - ox, y = w.y - oy;
          g.fillStyle = 'rgba(80,240,220,.35)'; g.fillRect(x - 2, y - 1, w.w + 4, w.h + 2);
          g.fillStyle = '#b0fff0'; g.fillRect(x, y + (Math.sin(t * 30 + w.x) > 0 ? 0 : 1), w.w, w.h - 1);
        }
      } else if (p.druh === 'pistala' && p.stav !== 'pryc') {
        const sviti = p.stav === 'sviti';
        if (!(G && G.obd(g, sviti ? 'pistalaSviti' : 'pistala', p.x - ox, p.y - oy, T, T))) {
          g.fillStyle = '#c8a040'; g.fillRect(p.x - ox + 1, p.y - oy + 1, T - 2, T - 2);
          if (sviti) { g.fillStyle = '#80f0e0'; g.fillRect(p.x - ox + 2, p.y - oy + 2, T - 4, T - 4); }
        }
        if (sviti) { g.fillStyle = `rgba(80,240,220,${0.25 + 0.2 * Math.sin(t * 20)})`; g.fillRect(p.x - ox - 3, p.y - oy - 1, T + 6, T + 2); }
      } else if (p.druh === 'kapitan') {
        const cx = p.x + p.w / 2 - ox, pata = p.y + p.h - oy;
        // bomby: stín na místě dopadu (nápověda), let, blikající doutnák
        for (const b of p.bomby) {
          if (b.stav === 'leti') { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(b.cil - ox, b.ycil - oy - 0.5, 6, 1.6, 0, 0, Math.PI * 2); g.fill(); }
          const bx = b.x - ox + 2, by = b.y - oy + 2;
          g.fillStyle = '#26262a'; g.beginPath(); g.arc(bx, by, 2.6, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#6a6e74'; g.fillRect(bx - 1.5, by - 1.5, 1, 1);
          if ((t * (b.stav === 'lezi' ? 14 : 6) | 0) % 2) { g.fillStyle = '#ffd060'; g.fillRect(bx + 1, by - 4, 1.5, 1.5); }
        }
        const sn = p.stav === 'porazen' ? 'kapitanPoraz' : p.stav === 'napriah' ? 'kapitanHod' : ((p.x / 6) | 0) % 2 ? 'kapitan1' : 'kapitan2';
        const blik = p.stav === 'zasah' && (t * 16 | 0) % 2;
        if (!blik && !(G && G.snimek(g, sn, cx, pata, p.smer, {}))) {
          g.fillStyle = '#2a3a5a'; g.fillRect(cx - 5, pata - 22, 10, 16); g.fillStyle = '#c8946a'; g.fillRect(cx - 3, pata - 26, 6, 4);
          g.fillStyle = '#7d838c'; g.fillRect(cx + (p.smer > 0 ? 3 : -7), pata - 18, 4, 9);
        }
        if (p.stav === 'napriah' && (t * 8 | 0) % 2) { g.fillStyle = '#ff5030'; g.fillRect(cx - 1, pata - 34, 2, 4); g.fillRect(cx - 1, pata - 29, 2, 1); }
      } else if (p.druh === 'obr') {
        const cx = p.x + p.w / 2 - ox, pata = p.y + p.h - oy;
        for (const w of p.vlny) {   // rázová vlna po podlaze
          const x = w.x - ox, y = w.y - oy;
          g.fillStyle = 'rgba(255,200,120,.45)'; g.fillRect(x - 2, y - 2, w.w + 4, w.h + 2);
          g.fillStyle = '#ffe0a0'; g.fillRect(x, y + (Math.sin(t * 40 + w.x) > 0 ? 0 : 1), w.w, w.h - 1);
        }
        const sn = p.stav === 'porazen' ? 'obrPoraz' : p.stav === 'otevreno' || p.stav === 'zasah' ? 'obrOtevreny' : 'obr';
        const blik = p.stav === 'zasah' && (t * 16 | 0) % 2;
        if (!blik && !(G && G.snimek(g, sn, cx, pata, p.smer, {}))) {
          g.fillStyle = '#5a5a60'; g.fillRect(cx - 14, pata - 40, 28, 40);
          g.fillStyle = '#a08a50'; g.fillRect(cx - 10, pata - 36, 20, 8);
        }
        if (p.stav === 'otevreno' || p.stav === 'para') {
          const j = V.jadroObra(p);
          g.fillStyle = p.stav === 'otevreno' ? `rgba(80,240,220,${0.5 + 0.3 * Math.sin(t * 12)})` : 'rgba(230,230,230,.5)';
          g.fillRect(j.x - ox, j.y - oy, j.w, j.h);
        }
      } else if (p.druh === 'mech') {
        const cx = p.x + p.w / 2 - ox, pata = p.y + p.h - oy;
        const dech = p.cely ? 1 + Math.sin(t * 3 + p.id) * 0.03 : 1;
        if (!(G && G.snimek(g, p.cely ? 'mech' : 'mechZnic', cx, pata, 1, { meritko: dech }))) {
          g.fillStyle = p.cely ? '#8a5030' : '#4a2a18'; g.fillRect(cx - 8, pata - (p.cely ? 12 : 5), 16, p.cely ? 12 : 5);
        }
      }
    }
  };
})(VRANA);
