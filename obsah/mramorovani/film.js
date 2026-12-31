/* ============================================================
   mramorovani/film.js – vznik papíru jako film: jeden časový plán pro přehrávání i pro video
   Stav před krokem a po něm spočítají dělníci přesně, mezi nimi se snímek pokřivuje týmž krokem
   s rostoucí silou (MRAMOR.castKroku). Čas je jen vstup, takže stejné kroky dají vždy stejné snímky.
   window.MRAMOR_FILM
   ============================================================ */
(function () {
  'use strict';
  const M = window.MRAMOR, K = window.MRAMOR_KRESLENI, U = window.MRAMOR_UI, POSTUPNE = ['kapka', 'stylus', 'vir'];
  const platiOtisk = k => k.t === 'otisk' && !k.skryty;
  const delka = s => { const n = s.do - s.od; return { podklad: 700, hod: 1300, hreben: 2100, vir: 1100 * Math.sqrt(n), vlneni: 1800, prstence: 2200, linka: 1200, kapka: Math.min(3200, 500 + 90 * n), stylus: Math.min(4200, 800 + 130 * n), otisk: 1500, maska: 1300 }[s.t] || 1200; };

  /* úseky filmu: skupiny kroků; za vrstvou s maskou následuje položení papíru, kde se maska objeví */
  function plan(p) {
    const v = [], sk = U.skupiny(p).filter(s => !s.skryty), text = s => (p.kroky[s.od].popis || U.NAZVY[s.t]); let vr = 0;
    for (const s of sk) { if (s.t === 'otisk') { const k = p.kroky[s.od]; v.push({ t: 'otisk', od: s.od, do: s.do, vrstva: vr, maska: !!k.maska, text: k.maska ? 'Papír se zakrytým místem se položí na hladinu, sejme a nechá uschnout. Další barvy přijdou na čistou hladinu.' : 'Papír se položí na hladinu, sejme a nechá uschnout. Další barvy přijdou na čistou hladinu.', nazev: U.NAZVY.otisk }); vr++; } else v.push({ t: s.t, od: s.od, do: s.do, vrstva: vr, text: text(s), nazev: U.NAZVY[s.t] }); }
    if (p.maska) v.push({ t: 'maska', od: p.kroky.length, do: p.kroky.length, vrstva: vr, maska: true, nazev: 'Položení papíru', text: 'Zakryté místo barvu nepřijme.' });
    for (const u of v) u.delka = delka(u); return v;
  }

  /* přesný obraz archu po daném počtu kroků; r = {w, h, mm, ss}; bezMasky = tak, jak vypadá hladina, než se papír položí */
  async function obraz(p, kroku, r, rezim, riz) {
    const c = U.platno(r.w, r.h), x = c.getContext('2d', { willReadFrequently: true }), pr = K.vykresli(K.scena(p, kroku), { x0: 0, y0: 0, mm: r.mm, w: r.w, h: r.h, ss: rezim === 'hladina' ? 1 : r.ss || 2, rezim }, (d, y, hh) => x.putImageData(new ImageData(d, r.w, hh), 0, y));
    if (riz) riz.zrus = () => pr.zrus(); return await pr.slib === false ? null : c;
  }
  const data = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  const rozmery = (p, bodu) => { const mm = Math.sqrt(p.sirka * p.vyska / bodu); return { mm, w: Math.ceil(p.sirka / mm), h: Math.ceil(p.vyska / mm), ss: 2 }; };

  /* Úsek připravený ke kreslení: snimek(t 0…1) → plátno; pred = plátno stavu před úsekem, po = slib stavu po něm */
  async function usek(p, u, pred, r, riz) {
    if (u.t === 'maska' || u.t === 'otisk') {     // položení papíru: prolnutí do stavu s maskou
      const po = await obraz(p, u.od, r, undefined, riz); if (!po) return null; const c = U.platno(r.w, r.h), x = c.getContext('2d');
      return { po, snimek: async t => { x.globalAlpha = 1; x.drawImage(pred, 0, 0); x.globalAlpha = Math.max(0, Math.min(1, t * 1.6 - 0.3)); x.drawImage(po, 0, 0); return c; }, konec() {} };
    }
    const poSlib = obraz(p, u.do, r, 'bezMasky', riz); let podklad = null, zdroj = pred; const horni = p.kroky.slice(0, u.od).filter(platiOtisk).pop();
    if (horni) { const [hl, pod] = await Promise.all([obraz(p, u.od, r, 'hladina'), obraz(p, u.od, r, 'pod')]); zdroj = hl; podklad = { pod, kryti: horni.kryti }; }
    const po = await poSlib; if (!po) return null;
    const S = U.Snimek(r.w, r.h, 0, 0, r.mm, data(zdroj), false, podklad), n = u.do - u.od, kr = p.kroky.slice(u.od, u.do).filter(k => !k.skryty);
    const cast = t => { if (!POSTUPNE.includes(u.t)) return kr.map(k => M.castKroku(k, t)); const v = [], f = t * n; for (let i = 0; i < kr.length && i < f; i++) v.push(i + 1 <= f ? kr[i] : M.castKroku(kr[i], f - i)); return v; };
    let posl = -1, pc = pred;
    return { po, konec: S.konec, async snimek(t) { t = u.t === 'hod' ? Math.ceil(t * 9) / 9 : t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); if (t <= 0) return pred; if (t === posl) return pc; const v = await S.pouzij(cast(t)); if (!v) return pc; posl = t; return (pc = v.c); } };
  }
  window.MRAMOR_FILM = { plan, usek, obraz, rozmery };
})();
