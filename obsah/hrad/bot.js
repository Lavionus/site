/* Kamenný pán – hráč pro testy vyvážení (na web nejde). Hraje jen přes HRAD.Prikazy, stejně jako člověk.
   volby: {udrzba: bool, taktika: 'vyvazena'|'jen_zdi'|'jen_vojsko'|'jen_hospodarstvi'} */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, C = H.Cesty, B = H.Stavby, L = H.Lide;

  function novy(o) { return { udrzba: true, taktika: 'vyvazena', krok: 0, hotove: {}, ...o }; }
  function hraj(W, b) {
    const S = W.S, P = H.Prikazy, V = H.Vzory; if (S.konec) return; b.krok++;
    if (!b.zac) { b.zac = true; if (!b.udrzba) { P.opravy(W, { rezim: 'ne', obnova: false }); } }
    if (S.udalost) { const m = H.Udalosti.moznosti(W), i = m.findIndex(q => q.ok); P.volba(W, i < 0 ? m.length - 1 : i); }
    for (const id in S.mistriNabidka) if (!S.mistri[id] && S.penize > DATA.MISTRI[id].penize + 40) P.mistr(W, id);
    if (S.utok) { boj(W, b); return; }
    const z = W.zas, n = S.lide.length, poc = t => S.stavby.filter(s => s.typ === t).length, stoji = t => S.stavby.some(s => s.typ === t && C.stoji(s)), roz = S.stavby.filter(s => s.projekt && ['stavba', 'prestavba', 'vykop', 'doplnek'].includes(s.projekt.druh)).length;
    if (b.krok % 15 === 0) P.rozumne(W);
    const voj = S.lide.filter(p => L.VOJAK(p)).length, vojChci = b.taktika === 'jen_vojsko' ? n * 0.36 : b.taktika === 'jen_zdi' ? 2 : b.taktika === 'jen_hospodarstvi' ? 2 : Math.max(3, n * 0.24);
    if (voj < vojChci && S.penize > 45) P.najmi(W, S.lide.filter(p => p.vojak === 'strelec').length <= voj * 0.6 ? 'strelec' : 'kopinik', 1);
    // obchod: přebytky prodat, nedostatek dokoupit
    if (b.krok % 9 === 0 && !S.vozy.length) { if (z.jidlo < n * 4 && S.penize > 60) P.obchod(W, 'jidlo', Math.min(240, Math.max(40, Math.floor((S.penize - 60) / 3))), 'nakup'); else if (z.zbrane < 2 && voj < vojChci && S.penize > 90) P.obchod(W, 'zbrane', 4, 'nakup'); else if (z.sipy < 60 && S.penize > 60) P.obchod(W, 'sipy', 80, 'nakup'); else if (z.kamen > 260) P.obchod(W, 'kamen', 60, 'prodej'); else if (z.jidlo > n * 22) P.obchod(W, 'jidlo', 60, 'prodej'); }
    if (S.penize > 260 && b.krok % 40 === 0) { P.dar(W, S.sousede.slice().sort((x, y) => x.vztah - y.vztah)[0].id); }
    if (S.spok < 44 && S.dan > 1) P.dan(W, S.dan - 1); else if (S.spok > 66 && S.dan < 2) P.dan(W, 2);
    if (roz > 9) return; const jednou = (k, f) => { if (!b.hotove[k] && (b.pokus = b.pokus || {}, (b.pokus[k] = (b.pokus[k] || 0) + 1) < 6)) { if (f()) b.hotove[k] = true; return true; } return false; };
    const zdi = b.taktika !== 'jen_vojsko' && b.taktika !== 'jen_hospodarstvi', bv = (t, o) => V.postav(W, t, o);
    if (zdi && jednou('okruh', () => { b.r = 11; b.okruh = V.okruh(W, { r: 11, mat: 'drevo', vyska: 2, tl: 0.5 }); return b.okruh.ids.length; })) return;
    if (jednou('drevo', () => { const s = V.uZdroje(W, 'drevorubna'); if (s) P.priorita(W, s.id, 2); return s; })) return;
    if (jednou('lov', () => V.uZdroje(W, 'lovci'))) return;
    if (jednou('ryby', () => V.uZdroje(W, 'rybari'))) return;
    const uv = { uvnitr: zdi, ohrada: 9.5, max: 11 };
    if (poc('domek') < 2 && jednou('dom' + poc('domek'), () => bv('domek', uv))) return;
    if (jednou('pole1', () => bv('pole', { venku: 13, max: 34 }))) return; if (jednou('pole2', () => bv('pole', { venku: 13, max: 34 }))) return;
    if (jednou('sypka', () => bv('sypka', uv))) return;
    if (zdi && b.okruh && !b.hotove.schody) { let i = 0, k = 0; for (const id of b.okruh.ids) { const s = S.stavby.find(q => q.id === id); if (!s || s.typ !== 'zed' || i++ % 4 !== 2) continue; if (s.doplnky.schody) { k++; continue; } if (P.doplnek(W, id, 'schody').ok) k++; } if (k >= Math.floor(b.okruh.ids.length / 4) - 1) b.hotove.schody = true; }
    if (jednou('studna', () => bv('studna', uv))) return;
    if (poc('pole') < n / 8 && poc('pole') < 20 && jednou('pole' + (poc('pole') + 10), () => bv('pole', { venku: 13, max: 36 }))) return;
    if (S.volnaLuzka < 3 && n < 90 && S.stavby.filter(s => s.typ === 'domek' && !s.hotovo).length < 2 && jednou('domek' + poc('domek'), () => bv('domek', poc('domek') < 5 ? uv : { venku: 14, max: 30 }) || bv('domek', { venku: 14, max: 32 }))) return;
    if (n > 60 && jednou('lov2', () => V.uZdroje(W, 'lovci'))) return; if (n > 75 && jednou('ryby2', () => V.uZdroje(W, 'rybari'))) return;
    if (jednou('lom', () => V.uZdroje(W, 'lom'))) return; if (!stoji('lom')) return;
    if (jednou('vapenka', () => bv('vapenka', { venku: zdi ? 13 : 6, max: 26 }))) return;
    if (jednou('dul', () => V.uZdroje(W, 'dul'))) return; if (jednou('kovarna', () => bv('kovarna', uv) || bv('kovarna', { max: 26 }))) return;
    if (jednou('kuchyne', () => bv('kuchyne', uv) || bv('kuchyne', { max: 26 }))) return; if (jednou('sklad', () => bv('sklad', uv) || bv('sklad', { max: 26 }))) return;
    if (jednou('kasarna', () => bv('kasarna', uv) || bv('kasarna', { max: 26 }))) return;
    // kamenný okruh: přestavba palisády díl po dílu
    if (zdi && b.okruh && z.kamen > 50 && z.vapno > 14 && S.obdobi !== 3) {
      const k = b.okruh.ids.map(id => S.stavby.find(s => s.id === id)).filter(s => s && C.stoji(s) && !s.projekt && s.mat === 'drevo'); const p = S.stavby.filter(s => s.projekt && s.projekt.druh === 'prestavba').length;
      if (k.length && p < 3) { P.prestavba(W, k[0].id, { mat: 'lomovy', vyska: 3, tl: 0.8 }); return; }
      if (!k.length && b.okruh.ids.length) { for (const id of b.okruh.ids) { const s = S.stavby.find(q => q.id === id); if (s && C.stoji(s) && !s.projekt && !s.doplnky.cimburi && roz < 4) { P.doplnek(W, id, 'cimburi'); return; } } }
    }
    if (stoji('lom') && jednou('kaple', () => bv('kaple', { max: 30 }))) return; if (jednou('trziste', () => bv('trziste', { venku: 13, max: 30 }))) return; if (jednou('lazebna', () => bv('lazebna', { max: 30 }))) return; if (jednou('sypka2', () => bv('sypka', uv) || bv('sypka', { max: 30 }))) return;
    if (zdi && b.okruh && z.kamen > 90 && z.vapno > 20 && S.obdobi !== 3 && S.stavby.filter(s => s.typ === 'vez').length < 5) { const i = S.stavby.filter(s => s.typ === 'vez').length; if (jednou('vez' + i, () => { const v = b.okruh.v[Math.floor(i * b.okruh.v.length / 5)]; return P.vez(W, v[0], v[1], 'hranata').ok; })) return; }
    if (jednou('dilna', () => bv('dilna', { max: 30 }))) return; if (jednou('zbrojnice', () => bv('zbrojnice', { max: 30 }))) return; if (z.kamen > 140 && jednou('palac', () => bv('palac', { max: 30 }))) return; if (jednou('staje', () => bv('staje', { max: 32 }))) return;
    if (stoji('dilna')) for (const s of S.stavby) if (s.typ === 'vez' && C.stoji(s) && !s.projekt && !s.doplnky.balista && z.zelezo > 8) { P.doplnek(W, s.id, 'balista'); return; }
    if (zdi && b.okruh && S.den > 30 && jednou('prikop', () => { const s = W.D.stred, v = []; const o = b.okruh.v; for (let i = 0; i < o.length; i++) { const a = o[i], c = o[(i + 1) % o.length], pos = p => { const d = Math.hypot(p[0] - s.x, p[1] - s.z), k = (d + 2.6) / d; return [s.x + (p[0] - s.x) * k, s.z + (p[1] - s.z) * k]; }, p = pos(a), q = pos(c); v.push(...C.rastr(p[0], p[1], q[0], q[1])); } return P.vykop(W, 'prikop', v).ok; })) return;
  }
  function boj(W, b) {
    const S = W.S, u = S.utok, P = H.Prikazy; if (u.faze === 'odchod') return; if (S.stavby.some(s => s.trosky && C.jeHradba(s) && (!s.projekt || s.projekt.druh !== 'zataras')) && b.udrzba) P.zatarasit(W);
    if (!S.vypad && S.lide.filter(p => p.vojak === 'kopinik' && p.zdravi > 60).length >= 6 && (u.stroje.some(s => s.hotov && s.typ !== 'vez' && s.zivot > 0) || (u.podkop && u.podkop.slyset)) && u.nep.length < S.lide.filter(p => p.vojak).length * 2.2) P.vypad(W, 6);
    const c = H.Boj.cenaMiru(W); if (c && !c.odmita && u.typ !== 'lupici' && S.penize > (c.penize || 0) * 1.4 && u.nep.length > S.lide.filter(p => p.vojak).length * 2.5) P.mir(W);
    if (S.sousede.find(q => q.id === 'jasena').vztah >= 40 && S.penize > 60 && !u.spojenec && u.typ !== 'lupici') P.spojenec(W);
  }
  function odehraj(o, dni) {                               // celá hra bez obrazu; vrací souhrn
    const W = H.Hra.nova(o), b = novy(o.bot); const max = Math.round(dni * 600); for (let i = 0; i < max && !W.S.konec; i++) { H.Hra.krok(W); W.udalosti.length = 0; if (i % 20 === 0) hraj(W, b); if (o.poKroku) o.poKroku(W, i); } return { W, b };
  }
  H.Bot = { novy, hraj, odehraj };
})(typeof window !== 'undefined' ? window : globalThis);
