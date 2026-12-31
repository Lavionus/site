/* ============================================================
   Mostní dílna – hledání levnějšího (nebo lehčího) mostu. Bez DOM.
   hledej() je generátor: po každém vyzkoušeném mostu vrátí průběh, takže
   běží ve workeru (optimal_worker.js) i po kouskách ve stránce.
   Výsledek projde celou obálkou a ještě opravdovým přejezdem po snímcích;
   co neprojde, se nevrátí.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'));
  else koren.MOSTY_OPTIMAL = tovarna(koren.MOSTY);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const klon = m => JSON.parse(JSON.stringify(m)), stejne = (a, b) => Math.abs(a - b) < 1e-6;

  /** Je most souměrný podle středu rozpětí (tvar, bez profilů)? */
  function soumerny(m) {
    const L = m.teren.L; if (Math.abs(m.teren.y1 || 0) > 1e-6) return false;
    const z = m.uzly.map(u => M.najdiUzel(m, L - u[0], u[1])); return z.every(i => i >= 0) && m.pruty.every(p => M.najdiPrut(m, z[p[0]], z[p[1]]) >= 0);
  }
  function srovnej(m) {                    // zrcadlové pruty dostanou stejný (dražší) profil
    const L = m.teren.L, z = m.uzly.map(u => M.najdiUzel(m, L - u[0], u[1]));
    m.pruty.forEach(p => { const q = m.pruty[M.najdiPrut(m, z[p[0]], z[p[1]])]; if (q && q !== p && M.PROFILY[q[2]].cena < M.PROFILY[p[2]].cena) q[2] = p[2]; }); return m;
  }

  /** Větší přestavba: otočit úhlopříčku ve čtyřúhelníku, sloučit styčník se sousedem, nebo propojit dva blízké styčníky. */
  function prestavba(m0, nah, sym, o) {
    const m = klon(m0), L = m.teren.L, zr = u => [L - u[0], u[1]], c = nah(), deck = p => !!M.PROFILY[p[2]].deck, trasa = new Set(M.trasa(m).useky.flatMap(u => [u.a, u.b]));
    const oba = f => { const v = f(q => q); if (v === false) return null; if (sym) f(zr); return m; }, uz = b => M.najdiUzel(m, b[0], b[1]);
    if (c < 0.45) {                       // úhlopříčka a–b se sousedními trojúhelníky a–b–c, a–b–d → c–d
      const k = m.pruty.filter(p => !deck(p)); if (!k.length) return null; const p = k[Math.floor(nah() * k.length)], sous = i => new Set(m.pruty.flatMap(q => q[0] === i ? [q[1]] : q[1] === i ? [q[0]] : [])), A = sous(p[0]), spol = [...sous(p[1])].filter(x => A.has(x)); if (spol.length !== 2 || M.najdiPrut(m, spol[0], spol[1]) >= 0) return null;
      const a = m.uzly[p[0]].slice(), b = m.uzly[p[1]].slice(), x = m.uzly[spol[0]].slice(), y = m.uzly[spol[1]].slice(), id = p[2]; if (Math.hypot(x[0] - y[0], x[1] - y[1]) > M.PROFILY[id].maxL) return null;
      return oba(g => { const i = M.najdiPrut(m, uz(g(a)), uz(g(b))); if (i < 0) return false; m.pruty.splice(i, 1); M.pridejPrut(m, ...g(x), ...g(y), id); });
    }
    const volne = m.uzly.map((_, i) => i).filter(i => !trasa.has(i) && !M.kotvaV(m, m.uzly[i][0], m.uzly[i][1])); if (!volne.length) return null; const i = volne[Math.floor(nah() * volne.length)], A = m.uzly[i].slice();
    if (c < 0.75) { const s = volne.filter(j => j !== i && M.najdiPrut(m, i, j) >= 0); if (!s.length) return null; const B = m.uzly[s[Math.floor(nah() * s.length)]].slice(); return oba(g => { const j = uz(g(A)); if (j < 0) return false; M.presunUzel(m, j, ...g(B)); }); }
    const blizko = m.uzly.map((u, j) => j).filter(j => j !== i && M.najdiPrut(m, i, j) < 0 && Math.hypot(m.uzly[j][0] - A[0], m.uzly[j][1] - A[1]) < L / 3 + 4); if (!blizko.length) return null;
    const B = m.uzly[blizko[Math.floor(nah() * blizko.length)]].slice(), id = (m.pruty.find(p => !deck(p) && !M.PROFILY[p[2]].lano) || [0, 0, 'a100'])[2]; if (Math.hypot(A[0] - B[0], A[1] - B[1]) > M.PROFILY[id].maxL) return null;
    return oba(g => { M.pridejPrut(m, ...g(A), ...g(B), id); });
  }
  /** Vzorové mosty na staveništi m0 – jen ty, které na něm jde postavit. o.povolene a o.materialy omezují profily, o.vysky výšku (podíl rozpětí), o.pole nejkratší pole. */
  function vzory(m0, o) {
    const r = [], L = m0.teren.L, k = m0.krok, y1 = m0.teren.y1 || 0, vol = id => !(o && o.povolene) || o.povolene.includes(id), materialy = o && o.materialy, voz = M.VOZIDLA[m0.vozidlo];
    const stary = (m0.pruty.find(p => M.PROFILY[p[2]].deck) || [])[2], decky = stary && !(o && o.mostovka) ? [stary] : (voz && voz.vlak ? ['m3'] : voz && voz.hmotnost < 11 ? ['m1', 'm2'] : ['m2']).filter(vol), rada = ['a100', 'b100', 'd18'].filter(id => vol(id) && (!materialy || materialy.includes(M.PROFILY[id].mat))); const pr = rada[0]; if (!pr || !decky.length) return r;
    const nej = Math.max(m0.teren.ymax, -m0.teren.ymin, 0), kot = m0.kotvy.filter(q => q[1] < -1e-6);
    for (const deck of decky) for (let n = 2; n <= L; n++) {
      const a = L / n; if (a > M.PROFILY[deck].maxL || a < (o && o.pole || 2) || Math.abs(a / k - Math.round(a / k)) > 1e-9) continue;
      for (const [typ, poloha] of [['pratt'], ['warrens'], ['warren'], ['howe'], ['parabola'], ['pratt', 'horni'], ['warrens', 'horni'], ['warren', 'horni'], ['howe', 'horni'], ...(kot.length ? [['oblouk'], ['vzperadlo']] : []), ...(n === 2 ? [['vesadlo']] : []), ...(m0.kotvy.some(q => q[0] < -1) && vol('l26') ? [['zaveseny']] : [])]) {
        const vysky = new Set(); for (const q of typ === 'zaveseny' ? [0.25, 0.33] : o && o.vysky || [1 / 12, 1 / 8, 1 / 6, 1 / 4]) { const h = Math.max(k, Math.round(L * q / k) * k); if (h <= nej) vysky.add(h); }
        if (typ === 'vzperadlo') { vysky.clear(); vysky.add(-kot[0][1]); }
        for (const h of vysky) {
          let m; try { m = M.sablona(m0, { typ, poli: n, h, poloha, pata: kot.length ? -kot[0][1] : 0, kotveni: Math.max(0, ...m0.kotvy.map(q => -q[0])), profily: { deck, pas: pr, diag: pr, svis: pr, lano: 'l26' } }); } catch (e) { continue; }
          if (typ === 'oblouk' && h >= -kot[0][1]) continue; if (y1) for (const q of m.uzly) q[1] += Math.round(q[0] * y1 / L / k) * k;
          if (M.kontrola(m, null).some(c => !/profil/.test(c.text))) continue; m.vzor = `${typ}|${poloha || ''}`; r.push(m);
        }
      }
    }
    return r;
  }

  /**
   * volby: { cil: 'cena'|'hmot', tvar: smí posouvat styčníky, ubirat: smí odebírat pruty, soumerne, materialy: ['drevo','s235','s355'] (nic = jako teď),
   *          mostovka: smí měnit mostovku, pruhyb: n → nejvýš L/n (0 = nehlídat), povolene: seznam profilů, jine: zkusit i vzorové mosty na totéž staveniště,
   *          limit: počet vyzkoušených mostů, seme: číslo náhody (stejné zadání dá stejný výsledek) }
   * yield { pocet, nej (hodnota cíle), co }; výsledek { ok, most, pred, po, pocet, prejezd, duvod, puvodniOk }
   */
  function* hledej(m0, volby) {
    const o = Object.assign({ cil: 'cena', tvar: true, ubirat: true, soumerne: true, materialy: null, mostovka: true, pruhyb: 0, povolene: null, jine: false, limit: 2500, seme: 1 }, volby || {});
    const krok = m0.krok, uloha = { povolene: o.povolene, pruhyb: o.pruhyb }, cil = m => { const c = M.cena(m); return o.cil === 'hmot' ? c.hmot : c.celkem; }, sym = o.soumerne && soumerny(m0);
    const mat = !o.materialy || !o.materialy.length ? [null] : [...o.materialy.map(x => [x]), ...(o.materialy.length > 1 ? [o.materialy] : [])], mez = o.pruhyb ? m0.teren.L / o.pruhyb : Infinity;
    let pocet = 0; const cesta = [], pred = M.zkouska(m0, uloha);
    const zapis = (m, c) => { cesta.push({ m, c }); return c; }; let nej = Infinity;
    if (pred.ok) nej = zapis(klon(m0), cil(m0));

    /** Doplní profily tvaru m; vrátí { c, m } vyhovujícího mostu, nebo nic. */
    function* profily(tvar, sady, strop) {  // generátor: dlouhé zesilování kvůli průhybu nesmí bez workeru zmrazit stránku
      if (strop == null) strop = nej;
      let v = null;
      for (const materialy of sady) for (const mostovka of o.mostovka ? [true, false] : [false]) {
        const q = M.navrhni(tvar, { povolene: o.povolene, materialy, mostovka }); pocet++; if (!q.ok) continue; const s = sym ? srovnej(q.most) : q.most;
        for (let k = 0; k < 40 && o.pruhyb; k++) {        // moc se prohýbá: zesílit prut, který průhyb sníží nejlevněji
          const ob = M.obalka(s, 2); if (!ob.ok || ob.pruhyb <= mez) break; yield hlas('průhyb'); const c0 = cil(s); let b = null; if (c0 >= Math.min(strop, v ? v.c : Infinity) - 1e-6) break;   // zesilování jen zdražuje, levnější už nebude
          s.pruty.forEach((p, i) => { const pr = M.PROFILY[p[2]], r = pr.deck ? null : M.RADY[pr.mat], id = r && r[r.indexOf(p[2]) + 1]; if (!id || (o.povolene && !o.povolene.includes(id)) || (sym && s.uzly[p[0]][0] + s.uzly[p[1]][0] > m0.teren.L + 1e-6)) return; const t = klon(s); t.pruty[i][2] = id; const x = M.obalka(t, 4); pocet++; if (!x.ok) return; const zisk = (ob.pruhyb - x.pruhyb) / Math.max(1e-9, cil(t) - c0); if (!b || zisk > b.zisk) b = { zisk, i, id }; });
          if (!b || b.zisk <= 0) break; s.pruty[b.i][2] = b.id; if (sym) srovnej(s);
        }
        const c = cil(s); if ((!v || c < v.c) && c < strop - 1e-6 && M.zkouska(s, uloha).ok) v = { c, m: s };
      }
      return v;
    }
    const prijmi = v => { if (v && v.c < nej - 1e-6) { nej = zapis(v.m, v.c); return true; } return false; };
    const hlas = co => ({ pocet, nej, co });

    prijmi(yield* profily(m0, mat)); yield hlas('profily');
    if ((o.tvar || o.ubirat) && !M.kontrola(m0, null).some(c => c.trasa)) {
      let zdroj = cesta.length ? cesta[cesta.length - 1].m : klon(m0);
      const L = m0.teren.L, zrc = (m, x, y) => sym && !stejne(x, L / 2) ? M.najdiUzel(m, L - x, y) : -1, platny = t => t && t.uzly.length > 2 && !M.kontrola(t, null).some(c => !/profil/.test(c.text));
      /** Všechny drobné změny tvaru jako funkce most → most (nebo nic). */
      const zmeny = m => {
        const cestaU = new Set(M.trasa(m).useky.flatMap(u => [u.a, u.b])), r = [], volne = m.uzly.map((u, i) => i).filter(i => !cestaU.has(i) && !M.kotvaV(m, m.uzly[i][0], m.uzly[i][1]));
        if (o.tvar) {
          for (const strana of [1, -1]) { const skup = volne.filter(i => strana > 0 ? m.uzly[i][1] > 0 : m.uzly[i][1] < 0); if (skup.length > 1) for (const d of [krok, -krok]) r.push(() => { const t = klon(m); skup.forEach(i => { t.uzly[i][1] += d; }); const kl = new Set(t.uzly.map(String)); return kl.size === t.uzly.length && t.uzly.every((u, i) => !skup.includes(i) || !t.pruty.some(p => M.naUsecce(u, t.uzly[p[0]], t.uzly[p[1]]))) ? t : null; }); }
          for (const i of volne) { const [x, y] = m.uzly[i]; if (sym && x > L / 2 + 1e-6) continue; for (const [dx, dy] of [[0, krok], [0, -krok], [krok, 0], [-krok, 0]]) { if (sym && dx && stejne(x, L / 2)) continue; r.push(() => { const t = klon(m), z = zrc(t, x, y); if (z === i) return null; const n = t.uzly.length; if (M.najdiUzel(t, x + dx, y + dy) >= 0) return null; M.presunUzel(t, i, x + dx, y + dy); if (z >= 0) { const j = M.najdiUzel(t, L - x, y); if (j < 0 || M.najdiUzel(t, L - x - dx, y + dy) >= 0) return null; M.presunUzel(t, j, L - x - dx, y + dy); } return t.uzly.length === n ? t : null; }); } }
        }
        if (o.ubirat) {
          m.pruty.forEach((p, i) => { if (M.PROFILY[p[2]].deck) return; const A = m.uzly[p[0]], B = m.uzly[p[1]]; if (sym && A[0] + B[0] > L + 1e-6) return; r.push(() => { const t = klon(m), z = sym ? M.najdiPrut(t, M.najdiUzel(t, L - A[0], A[1]), M.najdiUzel(t, L - B[0], B[1])) : -1; M.smazPruty(t, z >= 0 && z !== i ? [i, z] : [i]); return t; }); });
          for (const i of volne) { const [x, y] = m.uzly[i]; if (sym && x > L / 2 + 1e-6) continue; r.push(() => { const t = klon(m), z = zrc(t, x, y); M.smazPruty(t, t.pruty.map((p, j) => [i, z].includes(p[0]) || [i, z].includes(p[1]) ? j : -1).filter(j => j >= 0)); return t; }); }
        }
        return r;
      };
      const sestup = function* (dokud) {   // dokud drobná změna pomáhá, brát první lepší
        for (let kolo = 0; kolo < 40 && pocet < dokud; kolo++) {
          let lepsi = false;
          for (const f of zmeny(zdroj)) { if (pocet >= dokud) break; let t = null; try { t = f(); } catch (e) { t = null; } if (!platny(t)) { pocet++; continue; } const v = yield* profily(t, mat.slice(-1)); yield hlas('tvar'); if (prijmi(v)) { zdroj = v.m; lepsi = true; break; } }
          if (!lepsi) break;
        }
      };
      if (o.jine && o.tvar) for (const t of vzory(m0, o)) { const v = yield* profily(t, mat); yield hlas('vzory'); if (prijmi(v)) zdroj = v.m; }
      yield* sestup(o.limit * 0.3);
      // žíhání: občas přijmout i o něco horší tvar, ať se hledání nezasekne u prvního dobrého
      if (cesta.length && o.tvar) {
        let R = o.seme >>> 0; const nah = () => { R = (R + 0x6D2B79F5) >>> 0; let t = Math.imul(R ^ (R >>> 15), 1 | R); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        const z0 = pocet, konec = o.limit * 0.9; let ted = cesta[cesta.length - 1]; let bez = 0;
        while (pocet < konec) {
          const T = 0.05 * Math.pow(0.05, (pocet - z0) / Math.max(1, konec - z0)), f = nah() < 0.35 && !sym ? null : zmeny(ted.m); let t = null; pocet++;
          try { t = f && nah() < 0.75 ? f[Math.floor(nah() * f.length)]() : prestavba(ted.m, nah, sym, o); } catch (e) { t = null; }
          if (!platny(t)) { if (pocet % 50 === 0) yield hlas('tvar'); continue; }
          const v = yield* profily(t, mat.slice(-1), ted.c * (1 - T * Math.log(1 - nah() * 0.999))); if (v) { ted = v; prijmi(v); bez = 0; } else if (++bez > 250) { ted = cesta[cesta.length - 1]; bez = 0; } yield hlas('tvar');
        }
        zdroj = cesta[cesta.length - 1].m; yield* sestup(o.limit);
      }
    }
    // dočištění: jeden prut (nebo zrcadlový pár) o stupeň slabší
    for (let zmena = true; zmena && cesta.length && pocet < o.limit * 1.5;) {
      zmena = false; const s = cesta[cesta.length - 1].m;
      for (let i = 0; i < s.pruty.length; i++) {
        const p = s.pruty[i], pr = M.PROFILY[p[2]], r = M.RADY[pr.deck ? 'deck' : pr.mat], id = r[r.indexOf(p[2]) - 1]; if (!id || (pr.deck && !o.mostovka) || (o.povolene && !o.povolene.includes(id)) || M.PROFILY[id].maxL < M.delka(s, p)) continue;
        const t = klon(s); t.pruty[i][2] = id; if (sym) { const L = m0.teren.L, z = M.najdiPrut(t, M.najdiUzel(t, L - t.uzly[p[0]][0], t.uzly[p[0]][1]), M.najdiUzel(t, L - t.uzly[p[1]][0], t.uzly[p[1]][1])); if (z >= 0) t.pruty[z][2] = id; }
        pocet++; const c = cil(t); if (c < nej - 1e-6 && M.zkouska(t, uloha).ok) { nej = zapis(t, c); zmena = true; break; }
      }
      yield hlas('dočištění');
    }
    // vrátit smí jen most, který vozidlo opravdu přejede; jinak se zkusí předchozí v pořadí
    while (cesta.length) {
      const k = cesta.pop(), z = M.zkouska(k.m, uloha), j = z.ok ? M.prejezd(k.m) : null; yield hlas('přejezd');
      if (j && j.ok && j.pruhyb <= mez) return { ok: true, most: k.m, pred: cil(m0), po: k.c, puvodniOk: pred.ok, pocet, prejezd: j, zkouska: z };
    }
    return { ok: false, pocet, puvodniOk: pred.ok, duvod: pred.druh === 'mechanismus' ? pred.duvod : 'Žádná zkoušená podoba mostu vozidlo neunese. Změňte tvar: vyšší nosník, kratší pole.' };
  }
  /** Celé hledání najednou (testy, worker bez hlášení). */
  function najdi(m, volby, prubeh) { const g = hledej(m, volby); for (;;) { const k = g.next(); if (k.done) return k.value; if (prubeh) prubeh(k.value); } }
  return { hledej, najdi, soumerny, vzory };
});
