/* Modelář 3D – panel Odlehčit díl (Úpravy → Odlehčit díl); výpočet jadro/tvar.js.
   Panel ukáže nalezené otvory (zeleně) a plochy, které mají zůstat (oranžově, klikají se do tělesa bez odlehčení).
   Výsledek se počítá na pozadí a ve scéně nahradí těleso náhledem, původní tvar zůstane čárkovaně. Použít = jeden krok
   historie; hotové odlehčení jde změnit z inspektoru, z postupu stavby nebo stejným příkazem. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);

  M.vytvorOdlehceni = function (S) {
    const okno = document.createElement('dialog');
    okno.id = 'oknoOdlehceni'; okno.className = 'okno vedle'; okno.setAttribute('aria-labelledby', 'odlNadpis');
    okno.innerHTML = `<h2 id="odlNadpis">🦴 Odlehčit díl</h2>
      <p class="poznamka" id="odlOtvory" aria-live="polite"></p>
      <div class="radek"><label for="odlTuhost">Zachovat tuhost</label><input type="range" id="odlTuhost" min="40" max="98" step="1" value="80" aria-describedby="odlInfo"> <output id="odlTuhostHod" for="odlTuhost">80 %</output></div>
      <div class="radek"><label for="odlOkraj">Stěna kolem otvorů</label><input id="odlOkraj" value="4" inputmode="decimal"> mm</div>
      <fieldset><legend>Ubírat</legend>
        <label><input type="radio" name="odlSmer" value="vse" checked> ze všech stran (nejlehčí)</label>
        <label><input type="radio" name="odlSmer" value="boky"> jen z boků (svislé stěny, tisk bez podpěr)</label>
      </fieldset>
      <div class="radek"><button type="button" class="tl" id="odlKlikat" aria-pressed="false">👆 Označit plochy, které mají zůstat</button></div>
      <p class="poznamka" id="odlPlochy"></p>
      <label class="zaskrt"><input type="checkbox" id="odlNahled" checked> Ukázat náhled ve scéně</label>
      <p class="poznamka" id="odlInfo" aria-live="polite"></p>
      <p class="poznamka">Pevnost je odhad pro síly mezi otvory a označenými plochami. Nosný díl před použitím vyzkoušej.</p>
      <div class="tlacitka"><button type="button" class="tl" id="odlZrusit">Zrušit</button><button type="button" class="tl hlavni-tl" id="odlOk">Použít</button></div>`;
    document.body.append(okno);

    let ed = null;            // {id, uzel, upravuje, plochy, verze, vysledek, ram: {klic, uzel, poz, idx, R, objem, otvory, mesh}, odklad, pocita}
    let vrstvy = [], nahled = null;
    const vyplnMat = barva => new THREE.MeshBasicMaterial({ color: barva, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const matOtvor = vyplnMat(0x2ecc71), matNechat = vyplnMat(0xf39c12);
    const info = (text, lze) => {
      const prvek = t => { const x = document.createElement('span'); x.textContent = t; return x; };
      $('odlInfo').replaceChildren(...(Array.isArray(text) ? text : [text]).flatMap((t, i) => (i ? [' · '] : []).concat(Array.isArray(t) ? [prvek(t[0]), ' ', prvek(t[1])] : prvek(t))));
      $('odlOk').disabled = !lze;
    };
    const smer = () => okno.querySelector('input[name="odlSmer"]:checked').value;
    function zPanelu() {
      const okraj = M.prectiCislo($('odlOkraj').value);
      if (!isFinite(okraj)) throw new Error('Stěna kolem otvorů: zadej číslo');
      if (okraj < 0.8 || okraj > 50) throw new Error(`Stěna kolem otvorů: ${M.mm(0.8)} až ${M.mm(50)}`);
      return M.normalizujSitUpravu({ typ: 'tvar', tuhost: +$('odlTuhost').value, okraj, smer: smer(), plochy: ed.plochy });
    }
    /** Díry vyvrtané do odlehčeného dílu patří pod odlehčení – pak dostanou i svou stěnu. */
    const srovnany = u => M.odlehceniNavrch(u);
    const hotove = u => M.upravaSite(srovnany(u), 'tvar');

    /** Hodnoty uloženého odlehčení do panelu. */
    function doPanelu(s) {
      $('odlTuhost').value = s.tuhost; $('odlTuhostHod').textContent = M.mm(+$('odlTuhost').value, 0) + ' %';
      $('odlOkraj').value = M.mm(s.okraj, 3);
      okno.querySelector(`input[name="odlSmer"][value="${s.smer}"]`).checked = true;
    }

    async function nactiRam(u) {
      const ram = M.ramUkosu(u, 'tvar'), klic = M.klicGeometrie(ram);
      if (ed.ram && ed.ram.klic === klic) { ed.ram.uzel = ram; return ed.ram; }
      const e = ed, r = await M.sitSkupiny(ram), s = M.svarSit(r.poz, r.idx, 1e-5);
      if (ed !== e) return null;
      const idx = s.idx instanceof Uint32Array ? s.idx : new Uint32Array(s.idx), geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(s.poz, 3));
      geom.setIndex(new THREE.BufferAttribute(idx, 1));
      const R = M.rovinnePlochySite(s.poz, idx, 3), { otvory, jeOtvor } = M.stenyOtvoru(s.poz, 3, idx, R);
      if (e.ram) { e.ram.mesh.geometry.dispose(); e.ram.mesh.material.dispose(); }
      e.ram = { klic, uzel: ram, poz: s.poz, idx, R, otvory, jeOtvor, objem: Math.abs(M.objemSite(s)), mesh: new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })) };
      // stěna podle velikosti otvorů (pod hlavu šroubu stačí asi 0,4 průměru), dokud ji uživatel nezměnil
      if (!e.upravuje && !e.okrajRucne && otvory.length) {
        const d = otvory.map(o => [0, 1, 2].map(c => o.max[c] - o.min[c]).sort((a, b) => a - b)[1]).sort((a, b) => a - b);
        $('odlOkraj').value = M.mm(Math.round(M.omez(0.4 * d[Math.floor(d.length / 2)], 2.5, 6) * 2) / 2, 1);
      }
      return e.ram;
    }
    function zhasni() { for (const v of vrstvy) { S.scena.remove(v); v.geometry.dispose(); } vrstvy = []; M.prekresli(); }
    function rozsvit() {
      zhasni();
      if (!ed || !ed.ram) return;
      const { poz, idx, R, uzel, otvory } = ed.ram;
      const pridej = (troj, mat) => {
        if (!troj.length) return;
        const out = new Float32Array(troj.length * 9);
        troj.forEach((f, i) => { for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) out[i * 9 + j * 3 + c] = poz[idx[f * 3 + j] * 3 + c]; });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(out, 3));
        g.applyMatrix4(M.maticeUzlu(uzel));
        const v = new THREE.Mesh(g, mat);
        v.renderOrder = 6; v.userData.prekryv = true;
        S.scena.add(v); vrstvy.push(v);
      };
      pridej(otvory.flatMap(o => o.troj), matOtvor);
      pridej(ed.plochy.flatMap(h => M.plochaTvaru(poz, idx, 3, R, h) || []), matNechat);
      const n = otvory.length;
      $('odlOtvory').textContent = n ? `Nalezené otvory: ${n} (zeleně). Nic se jich nedotkne.` : 'Díl nemá otvory. Označ plochy, které mají zůstat.';
      $('odlPlochy').textContent = ed.plochy.length ? `Označené plochy: ${ed.plochy.length}` : 'Zatím žádná. Označ třeba stěnu, kterou díl dosedá.';
      M.prekresli();
    }
    function zrusNahled() {
      if (nahled) { S.scena.remove(nahled); nahled.geometry.dispose(); nahled.material.dispose(); nahled = null; }
      S.telesa.schovej(null);
      S.telesa.ukazDuchy('odlehceni', []);
      M.prekresli();
    }
    function ukazNahled() {
      zrusNahled();
      // při označování ploch je vidět těleso bez odlehčení (na něm se kliká), jinak výsledek
      const klika = M.app.rezim === 'nechatPlochy', v = ed && (klika ? ed.ram && { sit: ed.ram, novy: ed.ram.uzel, uzel: ed.uzel } : ed.vysledek);
      if (!v || (!klika && !$('odlNahled').checked)) return;
      nahled = new THREE.Mesh(M.geometrieProZobrazeni({ poz: v.sit.poz, idx: v.sit.idx }, 30), new THREE.MeshStandardMaterial({ color: v.uzel.barva, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      nahled.matrixAutoUpdate = false;
      M.maticeUzlu(v.novy, nahled.matrix);
      nahled.matrixWorldNeedsUpdate = true;
      nahled.raycast = () => {};
      S.scena.add(nahled);
      S.telesa.schovej(ed.id);
      S.telesa.ukazDuchy('odlehceni', [M.normalizujUzel(Object.assign({}, ed.ram.uzel, { id: 'odlehceni-puvodni' }))], 'puvodni');
    }
    /** Rozměry výsledku podél os dílu a o kolik je výš jeho nejnižší místo než u původního dílu (mm). */
    function rozmery(ram, novy, sit) {
      const o = M.obalkaSite(sit), k = M.meritkoUzlu(novy);
      const spodek = (poz, u) => { const e = M.maticeUzlu(u).elements; let z = Infinity; for (let i = 0; i < poz.length; i += 3) z = Math.min(z, e[2] * poz[i] + e[6] * poz[i + 1] + e[10] * poz[i + 2] + e[14]); return z; };
      return { rozmer: o.max.map((x, c) => (x - o.min[c]) * k[c]), nad: spodek(sit.poz, novy) - spodek(ram.poz, ram.uzel) };
    }
    /** Výsledek po částech (každá vlastní prvek – překládají se jednotlivě). */
    function popis(V0, V1, o, r) {
      const casti = [`Objem ${M.mm(V0 / 1000, 1)} → ${M.mm(V1 / 1000, 1)} cm³`, `úspora ${M.mm(Math.max(0, 1 - V1 / V0) * 100, 0)} %`];
      if (!o || o.mist < 2) casti.push('pevnost se nepočítala: díl drží jen za jedno místo. Zůstala stěna kolem něj; označ další plochy, které díl potřebuje.');
      else casti.push(`tuhost asi ${M.mm(o.tuhost, 0)} % původní`, `nejvyšší namáhání asi ${M.mm(o.namahani / 100, 2)}× původní`);
      casti.push(['skutečný rozměr', `${r.rozmer.map(x => M.mm(x, 1)).join(' × ')} mm`]);
      if (o && o.kusu > o.kusuPred) casti.push(`⚠ díl se rozpadl, počet kusů: ${o.kusu}. Zvyš tuhost nebo označ další plochy.`);
      if (r.nad > 0.05) casti.push(`spodek ubraný o ${M.mm(r.nad, 1)} mm. Má-li díl stát na desce, označ spodní plochu.`);
      return casti;
    }

    async function prepocitej() {
      if (!ed) return;
      clearTimeout(ed.odklad);
      const e = ed, verze = ++e.verze, plati = () => ed === e && verze === e.verze;
      e.vysledek = null; e.pocita = false;
      const v = M.vybraneVolne(), u = v.length === 1 ? v[0] : null;
      zrusNahled();
      if (!u) { zhasni(); info('Vyber jedno (nezamčené) těleso.', false); return; }
      if (u.id !== e.id) { e.id = u.id; const x = hotove(u); e.upravuje = !!x; e.plochy = x ? x.plochy.slice() : []; e.okrajRucne = false; if (x) doPanelu(x); }
      e.uzel = u;
      info('⏳ Hledám otvory…', false);
      try {
        const ram = await nactiRam(u);
        if (!plati()) return;
        // plocha, kterou díl po pozdější změně nemá, by v seznamu jen strašila
        e.plochy = e.plochy.filter(h => { const v = M.plochaTvaru(ram.poz, ram.idx, 3, ram.R, h); return v && !ram.jeOtvor[v[0]]; });
        rozsvit();
        let s;
        try { s = zPanelu(); } catch (ch) { info('⚠ ' + ch.message, false); return; }
        if (!ram.otvory.length && !s.plochy.length) { info('Klikni na „Označit plochy, které mají zůstat“ a vyber je na tělese.', false); return; }
        if (M.app.rezim === 'nechatPlochy') { ukazNahled(); info('Klikej na plochy, které mají zůstat. Až je budeš mít všechny, klikni na Hotovo.', false); return; }
        info('⏳ Počítám, kudy dílem jdou síly…', false);
        e.pocita = true;
        const novy = M.obalSitUpravou(u, s), sit = await M.sitSkupiny(M.bezUpravy(novy), plati);
        if (!plati()) return;
        e.pocita = false;
        e.vysledek = { novy, uzel: u, sit, s: JSON.stringify(s) };
        info(popis(ram.objem, Math.abs(M.objemSite(sit)), sit.odhad, rozmery(ram, novy, sit)), true);
        ukazNahled();
      } catch (ch) { if (plati()) { e.pocita = false; if (!ch.zastarale) info('⚠ ' + String(ch.message || ch), false); } }
    }
    const odloz = (ms = 450) => { if (ed) { clearTimeout(ed.odklad); ed.verze++; ed.odklad = setTimeout(prepocitej, ms); } };

    function tlKlikat() {
      const a = M.app.rezim === 'nechatPlochy', t = $('odlKlikat');
      t.setAttribute('aria-pressed', a ? 'true' : 'false');
      t.textContent = a ? '✔ Hotovo – spočítat' : '👆 Označit plochy, které mají zůstat';
    }
    function zavri() {
      if (!ed) return;
      const e = ed;
      clearTimeout(e.odklad);
      ed = null;
      zhasni(); zrusNahled();
      if (e.ram) { e.ram.mesh.geometry.dispose(); e.ram.mesh.material.dispose(); }
      if (okno.open) okno.close();
      if (M.app.rezim === 'nechatPlochy') M.nastavRezim(null);
    }
    async function pouzij() {
      if (!ed) return;
      let s;
      try { s = JSON.stringify(zPanelu()); } catch (e) { info('⚠ ' + e.message, false); return; }
      if (!ed.vysledek || ed.vysledek.s !== s) await prepocitej();
      const r = ed && ed.vysledek;
      if (!r) return;
      if (M.najdiUzel(M.app.dok, r.uzel.id) !== r.uzel) { prepocitej(); return; }
      zavri();
      M.zmenDokument(Object.assign({}, M.app.dok, { uzly: M.app.dok.uzly.map(x => x.id === r.uzel.id ? r.novy : x) }), 'Odlehčit díl');
      M.nastavVyber([r.uzel.id]);
    }

    M.otevriOdlehceni = function () {
      const v = M.vybraneVolne();
      if (v.length !== 1) { Dialog.chyba('Vyber jedno (nezamčené) těleso.'); return; }
      if (v[0].role === 'dira') { Dialog.chyba('Díra se odlehčit nedá – vyber těleso, ze kterého se odečítá.'); return; }
      const u = v[0], s = hotove(u);
      M.otevriPanel(okno);
      zavri();
      if (M.app.rezim) M.nastavRezim(null);
      ed = { id: u.id, upravuje: !!s, plochy: s ? s.plochy.slice() : [], verze: 0 };
      if (s) doPanelu(s);
      tlKlikat();
      if (!okno.open) okno.show();
      $('odlTuhost').focus();
      prepocitej();
    };
    /** Klik v režimu označování ploch (z vyber.js): paprskem do tělesa bez odlehčení. */
    M.klikNechat = function (px, py) {
      if (!ed || !ed.ram) return;
      const { mesh, uzel, R, poz, idx, jeOtvor } = ed.ram, ray = new THREE.Raycaster();
      mesh.matrixWorld.copy(M.maticeUzlu(uzel));
      ray.ray.copy(S.kamera.paprsek(px, py));
      const z = ray.intersectObject(mesh, false)[0];
      if (!z) { info('Klikni na plochu vybraného tělesa.', false); return; }
      if (jeOtvor[z.faceIndex]) { info('Tohle je otvor, ten zůstane sám.', false); return; }
      const i = R.ktera[z.faceIndex], jina = ed.plochy.filter(h => !(M.plochaTvaru(poz, idx, 3, R, h) || []).some(f => R.ktera[f] === i));
      if (jina.length < ed.plochy.length) ed.plochy = jina;
      else { const b = z.point.clone().applyMatrix4(mesh.matrixWorld.clone().invert()); ed.plochy = ed.plochy.concat({ stred: b.toArray(), normala: R.plochy[i].n.slice() }); }
      rozsvit();
      info('Klikej na plochy, které mají zůstat. Až je budeš mít všechny, klikni na Hotovo.', false);
    };
    M.odlehceniStav = () => ed && { id: ed.id, upravuje: ed.upravuje, plochy: ed.plochy.length, otvoru: ed.ram ? ed.ram.otvory.length : -1, hotovo: !!ed.vysledek, pocita: !!ed.pocita, nahled: !!nahled, odhad: ed.vysledek ? ed.vysledek.sit.odhad : null };

    $('odlKlikat').onclick = () => { const a = M.app.rezim !== 'nechatPlochy'; M.nastavRezim(a ? 'nechatPlochy' : null); };
    $('odlTuhost').addEventListener('input', () => { $('odlTuhostHod').textContent = $('odlTuhost').value + ' %'; odloz(); });
    $('odlOkraj').addEventListener('input', () => { if (ed) ed.okrajRucne = true; odloz(); });
    $('odlOkraj').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pouzij(); } });
    okno.querySelectorAll('input[name="odlSmer"]').forEach(r => r.addEventListener('change', () => prepocitej()));
    $('odlNahled').addEventListener('change', ukazNahled);
    $('odlOk').onclick = pouzij;
    $('odlZrusit').onclick = zavri;
    okno.addEventListener('cancel', e => { e.preventDefault(); zavri(); });
    okno.addEventListener('close', () => { if (ed) zavri(); });
    M.na('prubeh', p => { if (ed && ed.pocita && p.podil > 0) $('odlInfo').textContent = `⏳ Počítám, kudy dílem jdou síly… ${Math.round(p.podil * 100)} %`; });
    // jiný nástroj panel zavře; konec označování ploch (tlačítkem i Esc) spustí výpočet
    M.na('rezim', r => {
      if (!ed) return;
      if (r && r !== 'nechatPlochy') { zavri(); return; }
      tlKlikat();
      prepocitej();
    });
    M.na('vyber', () => { if (ed && !(M.vybraneVolne().length === 1 && M.vybraneVolne()[0].id === ed.id)) odloz(); });
    M.na('dokument', e => { if (ed && !(e && e.docasne) && M.najdiUzel(M.app.dok, ed.id) !== ed.uzel) odloz(); });
  };
})(MDL);
