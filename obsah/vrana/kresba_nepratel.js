/* ============================================================
   Vrána v pasti – kresba nepřátel (prohlížeč, dočasná grafika kódem).
   Vlastní postavy: pašerák s kyjem (červený šátek), pašerák s puškou
   (plnovous, dlouhý kabát), netopýr, pašerákův pes.
   ============================================================ */
(function (V) {
  'use strict';

  function hvezdy(g, x, y, t) {        // omráčení: hvězdičky kolem hlavy
    for (let i = 0; i < 3; i++) {
      const u = t * 6 + i * 2.1;
      g.fillStyle = i % 2 ? '#fff2a0' : '#ffffff';
      g.fillRect(Math.round(x + Math.cos(u) * 5), Math.round(y + Math.sin(u) * 1.5), 1, 1);
    }
  }

  // pomocník pro zrcadlení podle směru
  function stetec(g, x, y, w, smer) {
    return (dx, dy, ww, hh, c) => { g.fillStyle = c; g.fillRect(smer > 0 ? x + dx : x + w - dx - ww, y + dy, ww, hh); };
  }

  const KR = {
    hlidka(g, n, x, y, t) {
      const R = stetec(g, x, y, n.w, n.smer);
      const f = n.omracen > 0 ? 0 : ((n.x / 4) | 0) % 4;
      R(1, 0, 6, 3, '#14110e');                      // vlasy
      R(1, 2, 6, 2, '#b02a20'); R(0, 3, 2, 2, '#b02a20');   // šátek s uzlem vzadu
      R(3, 4, 4, 3, '#c8946a'); R(6, 5, 1, 1, '#1a0f08');   // obličej
      R(1, 7, 6, 7, '#4a4a46'); R(1, 7, 1, 7, '#34342f');   // kabát
      R(2, 11, 5, 1, '#2a1a10');                      // opasek
      // kyj v ruce
      const zved = n.poplach > 0 ? -3 : 0;
      R(6, 8 + zved, 2, 3, '#c8946a'); R(7, 2 + zved, 2, 7, '#6b4a2a'); R(7, 1 + zved, 3, 2, '#7d5a34');
      const k = [[0, 0], [2, -2], [0, 0], [-2, 2]][f];
      R(2 + k[0], 14, 2, 5, '#4a3a28'); R(4 + k[1], 14, 2, 5, '#4a3a28');
      R(2 + k[0], 19, 3, 1, '#1a1410'); R(4 + k[1], 19, 3, 1, '#1a1410');
      if (n.omracen > 0) hvezdy(g, x + 4, y - 2, t);
    },
    strelec(g, n, x, y, t) {
      const R = stetec(g, x, y, n.w, n.smer);
      R(1, 0, 6, 3, '#3a2a1a');                      // čepice-beranice
      R(3, 3, 4, 2, '#c8946a'); R(6, 3, 1, 1, '#1a0f08');
      R(2, 5, 5, 2, '#2a1a10');                      // plnovous
      R(0, 7, 8, 10, '#6a4a2c'); R(0, 7, 1, 10, '#4e3620');   // dlouhý kabát
      R(1, 17, 2, 2, '#2a2420'); R(5, 17, 2, 2, '#2a2420');
      R(1, 19, 3, 1, '#14100c'); R(5, 19, 3, 1, '#14100c');
      if (n.stav === 'miri') {
        R(5, 8, 3, 2, '#c8946a'); R(6, 7, 8, 1, '#2a2a2e'); R(4, 8, 3, 2, '#6b4a2a');   // puška u líce
        if ((t * 8 | 0) % 2) { g.fillStyle = '#ff5030'; g.fillRect(x + 2, y - 6, 2, 4); g.fillRect(x + 2, y - 1, 2, 1); }   // „!“
      } else {
        R(6, 9, 2, 2, '#c8946a'); R(7, 6, 1, 9, '#2a2a2e'); R(6, 13, 2, 3, '#6b4a2a');   // puška podél těla
      }
      if (n.omracen > 0) hvezdy(g, x + 4, y - 2, t);
    },
    netopyr(g, n, x, y, t) {
      if (n.stav === 'spi') {             // visí hlavou dolů, zabalený do křídel
        g.fillStyle = '#3a2a40'; g.fillRect(x + 2, y, 4, 6); g.fillRect(x + 3, y + 6, 2, 1);
        g.fillStyle = '#4e3a56'; g.fillRect(x + 3, y + 1, 1, 3);
        g.fillStyle = '#1a1018'; g.fillRect(x + 3, y, 2, 1);
        return;
      }
      const mav = (t * 14 | 0) % 2;
      g.fillStyle = '#3a2a40'; g.fillRect(x + 3, y + 1, 3, 4);
      g.fillStyle = '#4e3a56';
      if (mav) { g.fillRect(x - 2, y, 5, 2); g.fillRect(x + 6, y, 5, 2); g.fillRect(x - 3, y - 1, 2, 1); g.fillRect(x + 10, y - 1, 2, 1); }
      else { g.fillRect(x - 2, y + 3, 5, 2); g.fillRect(x + 6, y + 3, 5, 2); g.fillRect(x - 3, y + 5, 2, 1); g.fillRect(x + 10, y + 5, 2, 1); }
      g.fillStyle = '#ff4030'; g.fillRect(x + (n.smer > 0 ? 5 : 3), y + 2, 1, 1);
      if (n.omracen > 0) hvezdy(g, x + 4, y - 3, t);
    },
    automat(g, n, x, y, t) {
      const R = stetec(g, x, y, n.w, n.smer);
      R(1, 2, 8, 10, '#8a7a50'); R(2, 12, 6, 4, '#5a5a60'); R(2, 16, 2, 4, '#3a3a40'); R(6, 16, 2, 4, '#3a3a40');
      R(3, 0, 4, 3, '#a08a50');
      const oci = n.stav === 'natah' || n.stav === 'vypad' ? '#ffb030' : '#806040';
      R(6, 4, 2, 2, oci);
      if (n.omracen > 0) hvezdy(g, x + 5, y - 2, t);
    },
    pes(g, n, x, y, t) {
      const R = stetec(g, x, y, n.w, n.smer);
      const b = '#7a4a24', t2 = '#5a3418';
      if (n.stav === 'klid' && n.omracen <= 0) {      // sedí
        R(1, 3, 6, 7, b); R(0, 2, 2, 3, t2); R(6, 0, 5, 5, b); R(10, 2, 2, 2, b); R(7, 0, 2, 2, t2);
        R(9, 1, 1, 1, '#140c06'); R(3, 5, 2, 2, '#c8a070'); R(1, 9, 8, 1, t2);
        return;
      }
      const f = n.stav === 'honi' ? ((n.x / 3) | 0) % 2 : 0;
      R(0, 3, 2, 2, t2);                               // ocas
      R(1, 3, 8, 4, b); R(3, 4, 3, 2, '#c8a070');      // tělo se světlou skvrnou
      R(7, 0, 5, 5, b); R(8, 0, 2, 2, t2);             // hlava, ucho
      R(10, 1, 1, 1, '#140c06');
      if (n.stav === 'vrci') { R(11, 3, 1, 1, '#ffffff'); R(10, 4, 2, 1, '#e0e0e0'); }   // cení zuby
      R(1 + f, 7, 2, 3, t2); R(7 - f, 7, 2, 3, t2);
      if (n.omracen > 0) hvezdy(g, x + 9, y - 2, t);
    },
  };
  V.KRESBA_NEPRATEL = KR;

  // snímek z atlasu podle stavu nepřítele
  function snimekNepritele(n, t) {
    const krok = ((n.x / 6) | 0) % 2 + 1;
    if (n.druh === 'hlidka') return n.omracen > 0 ? 'hlidkaOmr' : n.poplach > 0 && (t * 4 | 0) % 2 ? 'hlidkaKyj' : 'hlidka' + krok;
    if (n.druh === 'strelec') return n.omracen > 0 ? 'strelecOmr' : n.stav === 'miri' ? 'strelecMiri' : n.stav === 'nabiji' ? 'strelecNabiji' : 'strelecStoji';
    if (n.druh === 'netopyr') return n.stav === 'spi' ? 'netopyrSpi' : n.omracen > 0 ? 'netopyrOmr' : (t * 12 | 0) % 2 ? 'netopyr1' : 'netopyr2';
    if (n.druh === 'automat') return n.stav === 'natah' || n.stav === 'vypad' ? 'automatNatah' : 'automat1';
    if (n.druh === 'mnich') return n.omracen > 0 ? 'mnichOmr' : n.stav === 'uder' || (n.stav === 'napriah' && (t * 10 | 0) % 2) ? 'mnichUder' : 'mnich' + krok;
    if (n.druh === 'pes') return n.stav === 'klid' || n.omracen > 0 ? 'pesSedi' : n.stav === 'vrci' ? 'pesVrci' : 'pes' + (((n.x / 5) | 0) % 2 + 1);
    return null;
  }
  function nepritelObr(g, n, ox, oy, t, uhel) {
    const G = V.GRAFIKA, sn = snimekNepritele(n, t);
    if (!G || !sn || !G.ma(sn)) return false;
    const cx = n.x + n.w / 2 - ox;
    if (n.druh === 'netopyr') {
      if (n.stav === 'spi') return G.snimek(g, sn, cx, n.y - oy + G.rozmer(sn)[1], 1, {});   // visí od stropu
      return G.snimek(g, sn, cx, n.y + n.h / 2 - oy, n.smer, { kotva: 'stred', uhel });
    }
    G.snimek(g, sn, cx, n.y + n.h - oy, n.smer, { uhel });
    if (n.druh === 'strelec' && n.stav === 'miri' && (t * 8 | 0) % 2) { g.fillStyle = '#ff5030'; g.fillRect(cx - 1, n.y - oy - 9, 2, 4); g.fillRect(cx - 1, n.y - oy - 4, 2, 1); }
    if (n.omracen > 0 && n.druh === 'pes') hvezdy(g, cx + 3 * n.smer, n.y - oy - 3, t);
    return true;
  }

  V.kresliNepratele = function (g, st, ox, oy) {
    const t = performance.now() / 1000;
    for (const n of st.nepratele) {
      if (n.mistnost !== st.mistnost || n.stav === 'pryc') continue;
      const x = Math.round(n.x - ox), y = Math.round(n.y - oy);
      if (n.stav === 'mrtvy' && (n.t * 12 | 0) % 2) continue;
      if (nepritelObr(g, n.stav === 'mrtvy' ? Object.assign({}, n, { stav: 'honi', omracen: 0 }) : n, ox, oy, t, n.stav === 'mrtvy' ? Math.PI / 2 * -Math.sign(n.smer || 1) : 0)) {
        for (const s of n.strely) { g.fillStyle = '#ffd060'; g.fillRect(s.x - ox, s.y - oy, s.w, s.h); }
        continue;
      }
      if (n.stav === 'mrtvy') {          // padá a bliká
        if ((n.t * 12 | 0) % 2) continue;
        g.save(); g.translate(x + n.w / 2, y + n.h / 2); g.rotate(Math.PI / 2 * Math.sign(n.smer || 1)); g.translate(-n.w / 2, -n.h / 2);
        KR[n.druh](g, Object.assign({}, n, { stav: 'honi', omracen: 0 }), 0, 0, t);
        g.restore();
        continue;
      }
      KR[n.druh](g, n, x, y, t);
      for (const s of n.strely) { g.fillStyle = '#ffd060'; g.fillRect(Math.round(s.x - ox), Math.round(s.y - oy), s.w, s.h); }
    }
  };
})(VRANA);
