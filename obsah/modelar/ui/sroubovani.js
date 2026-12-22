/* Modelář 3D – sešroubovat dva díly (Úpravy → 🔩) a zkušební výřez (Dílna → 🧪): klik na plochu, panel, náhled. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);

  M.vytvorSroubovani = function (S) {
    let useky = new Map();                               // mezipaměť úseků pro stejné místo (psaní do pole nemá procházet sítě znovu)
    let site = new Map(), klicDok = null;
    const sit = id => { if (klicDok !== M.app.dok) { site = new Map(); useky = new Map(); klicDok = M.app.dok; } if (!site.has(id)) site.set(id, S.telesa.svetovaSit(id)); return site.get(id); };
    const naOse = (id, bod, smer) => { const s = sit(id), k = id + '|' + bod.map(x => x.toFixed(3)).join(); if (!useky.has(k)) useky.set(k, s ? M.usekyPaprsku(s, bod, smer) : []); return useky.get(k); };
    const N = M.panelNaPlose(S, {
      id: 'sro', nadpis: '🔩 Sešroubovat dva díly', navod: 'sesroubovat', tesneTeleso: true, dalsi: true, ok: 'Vytvořit díry',
      rezimy: { sesroubovat: 'Sešroubovat: klikni na díl, ze kterého půjde hlava šroubu' },
      telo: `<div class="radek"><label for="sroVelikost">Šroub</label><select id="sroVelikost" data-i18n="ne">${M.volbyHtml(['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8'].map(x => [x, x.replace('.', ',')]), 'M3')}</select></div>
        <div class="radek"><label for="sroHlava">Hlava</label><select id="sroHlava"><option value="zahloubena">Válcová, zapuštěná</option><option value="kuzelova">Kuželová, zapuštěná</option><option value="prosta">Na povrchu</option></select></div>
        <div class="radek"><label for="sroKonec">Ve druhém dílu</label><select id="sroKonec"><option value="matice">Matice v kapse</option><option value="vlozka">Zatavovací vložka</option><option value="samorez">Šroub přímo do plastu</option><option value="skrz">Skrz, matice venku</option></select></div>
        <div class="radek"><label for="sroDelka">Délka šroubu</label><select id="sroDelka"><option value="0">Navrhnout</option>${M.DELKY_SROUBU.map(x => `<option value="${x}">${x} mm</option>`).join('')}</select></div>
        <div class="radek"><label for="sroKolik">Rozmístění</label><select id="sroKolik"><option value="1">Jeden šroub</option><option value="2x">Dva vedle sebe</option><option value="2y">Dva nad sebou</option><option value="4">Čtyři do rohů</option></select></div>
        <div class="radek"><label for="sroVule">Vůle na stranu</label><input id="sroVule" inputmode="decimal"> mm</div>`,
      pripravit() { const v = M.mojeVule(); $('sroVule').value = M.mm(v != null ? v : 0.2, 2); },
      spocti(m) {
        const kolik = $('sroKolik').value, varovani = [], xy = [[m.x, m.y]], smer = m.normala.map(x => -x);
        if (kolik === '2x' || kolik === '4') xy.push([-m.x, m.y]);
        if (kolik === '2y' || kolik === '4') xy.push([m.x, -m.y]);
        if (kolik === '4') xy.push([-m.x, -m.y]);
        const v = { velikost: $('sroVelikost').value, hlava: $('sroHlava').value, konec: $('sroKonec').value, vule: M.cisloPole('sroVule', 'Vůle', 0, 2), delka: +$('sroDelka').value };
        const ostatni = M.app.dok.uzly.filter(u => u.id !== m.id && !u.skryto && u.role !== 'dira' && !(M.jeVenku && M.jeVenku(M.app.dok, u.id)));
        let druhy = null;
        const mista = xy.map(([x, y]) => {
          const bod = m.bod(x, y), ua = naOse(m.id, bod, smer);
          // druhý díl: nejbližší těleso pod prvním
          let nej = null;
          for (const u of ostatni) { const s = naOse(u.id, bod, smer).filter(q => q[1] > 0.3); if (s.length && (!nej || s[0][0] < nej.s[0][0])) nej = { u, s }; }
          const plan = M.planSroubu(ua, nej ? nej.s : [], v);
          if (nej.u.zamceno) throw new Error(`„${nej.u.nazev}“ je zamčené`);
          if (druhy && druhy.id !== nej.u.id) throw new Error('šrouby by šly do různých těles – posuň místo nebo zvol jeden šroub');
          druhy = nej.u;
          const kraj = m.odKraje(x, y) - plan.RHlavy;
          if (kraj < 0) varovani.push('hlava přesahuje okraj plochy'); else if (kraj < 0.8) varovani.push(`hlava je u kraje, zbývá jen ${M.mm(kraj, 1)} mm`);
          // materiál kolem díry v druhém dílu
          const hl = (plan.spara + plan.spara + plan.dira.delka) / 2, R = plan.Rkonce + 0.8;
          for (let i = 0; i < 8; i++) {
            const b = m.bod(x + R * Math.cos(i * Math.PI / 4), y + R * Math.sin(i * Math.PI / 4));
            if (!naOse(druhy.id, b, smer).some(q => q[0] < hl && q[1] > hl)) { varovani.push('kolem díry ve druhém dílu je málo materiálu'); break; }
          }
          return { plan, bod, normala: m.normala };
        });
        const rmin = Math.min(...xy.slice(1).map(([x, y]) => Math.hypot(x - m.x, y - m.y)));
        if (rmin < 2 * mista[0].plan.RHlavy + 1) throw new Error('šrouby by se překrývaly – klikni dál od středu plochy');
        const p = mista[0].plan, delky = [...new Set(mista.map(x => x.plan.delka))];
        for (const x of mista) for (const t of x.plan.varovani) varovani.push(t);
        const co = { matice: 'matice', vlozka: 'zatavovací vložka', samorez: 'přímo do plastu', skrz: 'matice venku' }[v.konec];
        return { duchy: mista.flatMap(x => { const r = M.derySroubu(x.plan, x.bod, x.normala); return [...r.a, ...r.b]; }), mista, druhy: druhy.id, varovani: [...new Set(varovani)], plan: p,
          info: `${mista.length > 1 ? mista.length + '× ' : ''}${v.velikost.replace('.', ',')} × ${delky.join(' / ')} mm, ${co}` + (p.potopeni > 0.05 ? ` · hlava ${M.mm(p.potopeni, 1)} mm pod povrchem` : '') };
      },
      pridej(v, m) { const r = M.sesroubuj(M.app.dok, m.id, v.druhy, v.mista); return { dok: r.dok, vyber: r.ids, popis: 'Sešroubovat díly', zprava: 'Díry jsou v obou dílech. Potřebuješ: ' + v.info + '.' }; },
    });
    M.otevriSesroubovani = () => N.spust('sesroubovat');
    M.sroubovaniStav = N.stav;
  };

  M.vytvorVyrez = function (S) {
    /** Tělesa, která kvádr výřezu protíná (podle obálek). */
    const sousedi = (m, kv) => { const o = M.obalkaUzlu(kv); return M.app.dok.uzly.filter(u => { if (u.skryto || u.role === 'dira') return false; if (u.id === m.id) return true; if (!$('vyrSousedi').checked) return false; const b = M.obalkaUzlu(u); return [0, 1, 2].every(i => b.min[i] < o.max[i] - 0.05 && b.max[i] > o.min[i] + 0.05); }); };
    const N = M.panelNaPlose(S, {
      id: 'vyr', nadpis: '🧪 Zkušební výřez', navod: 'vyrez', ok: 'Vyříznout',
      rezimy: { vyrez: 'Zkušební výřez: klikni na místo, kde má něco pasovat' },
      telo: `<div class="radek"><label for="vyrA">Šířka</label><input id="vyrA" value="25" inputmode="decimal"> mm</div>
        <div class="radek"><label for="vyrB">Výška</label><input id="vyrB" value="25" inputmode="decimal"> mm</div>
        <div class="radek"><label for="vyrH">Pod povrch</label><input id="vyrH" value="10" inputmode="decimal"> mm</div>
        <div class="radek"><label for="vyrN">Nad povrch</label><input id="vyrN" value="5" inputmode="decimal"> mm</div>
        <label class="zaskrt"><input type="checkbox" id="vyrSousedi" checked> I ostatní díly v tom místě</label>`,
      spocti(m) {
        const v = { a: M.cisloPole('vyrA', 'Šířka', 1, 1000), b: M.cisloPole('vyrB', 'Výška', 1, 1000), hloubka: M.cisloPole('vyrH', 'Pod povrch', 0.4, 1000), nad: M.cisloPole('vyrN', 'Nad povrch', 0, 1000) };
        const kv = M.kvadrVyrezu({ bod: m.bod(), normala: m.normala }, v), u = sousedi(m, kv);
        return { duchy: [kv], kvadr: kv, uzly: u, info: `Vyřízne se: ${u.map(x => x.nazev).join(', ')}. Původní tělesa zůstanou.` };
      },
      async pridej(v) {
        const kusy = [], dok0 = M.app.dok;
        let cely = 0, maly = 0;
        M.cekej('vyrez', 'Vyřezávám kousek…', null, 0);
        try {
          for (const u of v.uzly) {
            const k = M.kusVyrezu(u, v.kvadr), r = await M.sitSkupiny(k);
            if (!r.idx.length || Math.abs(M.objemSite(r)) < 0.5) continue;
            const s = M.prevedSit({ poz: new Float32Array(r.poz), idx: r.idx }, M.maticeUzlu(k)), puv = S.telesa.svetovaSit(u.id);
            maly += Math.abs(M.objemSite(s)); if (puv) cely += Math.abs(M.objemSite(puv));
            kusy.push({ u, s });
          }
        } finally { M.hotovoCekani('vyrez'); }
        if (!kusy.length) throw new Error('v tom místě žádný materiál není – zvětši výřez');
        if (M.app.dok !== dok0) throw new Error('model se mezitím změnil – zkus to znovu');
        // kousky vedle modelu na desce, natočené stejně jako v modelu (stejný směr vrstev)
        let x = Math.max(...dok0.uzly.filter(u => !u.skryto).map(u => M.obalkaUzlu(u).max[0])) + 10;
        const nove = kusy.map(({ u, s }) => {
          const b = M.obalkaSite(s), c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2), zaklad = [0, 1, 2].map(i => b.max[i] - b.min[i]), poz = new Float32Array(s.poz);
          for (let i = 0; i < poz.length; i++) poz[i] -= c[i % 3];
          const n = M.normalizujUzel({ druh: 'sit', zdroj: M.pridejZdroj({ poz, idx: s.idx }, 'Zkušební výřez', 'vyrez'), zaklad, rozmer: zaklad, nazev: 'Zkouška – ' + u.nazev, barva: u.barva, poloha: [x + zaklad[0] / 2, c[1], zaklad[2] / 2] });
          x += zaklad[0] + 5;
          return n;
        });
        const proc = cely > 0 ? Math.max(1, Math.round(100 * maly / cely)) : 0;
        const ids = nove.map(u => u.id);
        return { dok: M.mimoSkupinu(M.pridejUzly(dok0, nove), ids), vyber: dok0.uvnitr ? null : ids, popis: 'Zkušební výřez', zprava: `Kousek na zkoušku leží vedle modelu${proc && proc < 100 ? ` – jen ${proc} % materiálu` : ''}. ` + (dok0.uvnitr ? 'Vybrat a exportovat půjde po zavření skupiny.' : 'Exportuj jen ten vybraný.') };
      },
    });
    M.otevriVyrez = () => N.spust('vyrez');
    M.vyrezStav = N.stav;
  };
})(MDL);
