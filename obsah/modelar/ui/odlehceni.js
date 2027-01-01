/* Modelář 3D – panel Odlehčit díl (Úpravy → Odlehčení → Odlehčit díl); výpočet jadro/tvar.js.
   Panel ukáže nalezené otvory (zeleně) a plochy, které mají zůstat (oranžově, klikají se do tělesa bez odlehčení).
   Výsledek se počítá na pozadí a ve scéně nahradí těleso náhledem, původní tvar zůstane čárkovaně. Použít = jeden krok
   historie. Čtyři hotové úrovně (UROVNE) nastaví tuhost, jezdec ji doladí; „Porovnat úrovně“ je spočítá souběžně ve vedlejších
   workerech a ukáže úsporu každé (materiál, cena, čas). Zatížení: modře místa, kde díl drží, růžově zatížená se šipkou síly; pak
   panel odhadne i nosnost podle materiálu. „Obarvit podle namáhání“ obarví náhled z mapy, kterou vrátil výpočet. Hotové odlehčení jde změnit z inspektoru, z postupu stavby nebo stejným příkazem. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);

  /** Úrovně odlehčení: kolik tuhosti zůstane (%). */
  const UROVNE = [{ nazev: 'Jemné', tuhost: 90 }, { nazev: 'Vyvážené', tuhost: 80 }, { nazev: 'Výrazné', tuhost: 65 }, { nazev: 'Maximální', tuhost: 50 }];

  M.vytvorOdlehceni = function (S) {
    const okno = document.createElement('dialog');
    okno.id = 'oknoOdlehceni'; okno.className = 'okno vedle'; okno.setAttribute('aria-labelledby', 'odlNadpis');
    okno.innerHTML = `<h2 id="odlNadpis">🦴 Odlehčit díl</h2>
      <p class="poznamka" id="odlOtvory" aria-live="polite"></p>
      <div class="odl-urovne" id="odlUrovne" role="group" aria-label="Úroveň odlehčení">${UROVNE.map(x => `<button type="button" class="tl" data-tuhost="${x.tuhost}" aria-pressed="false"><b>${x.nazev}</b><span class="odl-uspora"></span><span class="odl-tuhost">tuhost ${x.tuhost} %</span><span class="odl-detail"></span></button>`).join('')}</div>
      <p class="poznamka" id="odlInfo" aria-live="polite"></p>
      <div class="radek"><button type="button" class="tl" id="odlPorovnat">⚖ Porovnat úrovně</button></div>
      <div class="radek"><label for="odlTuhost">Zachovat tuhost</label><input type="range" id="odlTuhost" min="40" max="98" step="1" value="80" aria-describedby="odlInfo"> <output id="odlTuhostHod" for="odlTuhost">80 %</output></div>
      <div class="radek"><label for="odlOkraj">Stěna kolem otvorů</label><input id="odlOkraj" value="4" inputmode="decimal"> mm</div>
      <fieldset><legend>Ubírat</legend>
        <label><input type="radio" name="odlSmer" value="tisk" checked> tak, aby šel vytisknout bez podpěr</label>
        <label><input type="radio" name="odlSmer" value="vse"> ze všech stran (nejlehčí, může chtít podpěry)</label>
        <label><input type="radio" name="odlSmer" value="boky"> jen z boků (svislé stěny)</label>
      </fieldset>
      <fieldset class="odl-zat"><legend>Zatížení</legend>
        <label><input type="radio" name="odlZat" value="nevim" checked> neznám – síly ze všech směrů</label>
        <label><input type="radio" name="odlZat" value="sam"> zadám sám (lehčí díl a odhad nosnosti)</label>
        <div id="odlZatizeni" hidden>
          <button type="button" class="tl" id="odlDrzi" aria-pressed="false">📌 Označit, kde díl drží</button>
          <p class="poznamka" id="odlDrziInfo"></p>
          <button type="button" class="tl" id="odlSila" aria-pressed="false">➡ Přidat sílu</button>
          <ul id="odlSily"></ul>
          <div class="radek"><label for="odlMaterial">Materiál</label><select id="odlMaterial"></select></div>
          <p class="poznamka">Nosnost je odhad s trojnásobnou rezervou: plná výplň, tisk v poloze, v jaké díl leží. Nárazy, horko ani roky pod zátěží nezahrnuje.</p>
        </div>
      </fieldset>
      <div class="radek"><button type="button" class="tl" id="odlKlikat" aria-pressed="false">👆 Označit plochy, které mají zůstat</button></div>
      <p class="poznamka" id="odlPlochy"></p>
      <label class="zaskrt"><input type="checkbox" id="odlNahled" checked> Ukázat náhled ve scéně</label>
      <label class="zaskrt"><input type="checkbox" id="odlMapa"> Obarvit podle namáhání</label>
      <div id="odlLegenda" class="odl-legenda" hidden><span>skoro nic</span><i></i><span id="odlLegendaMax">nejvíc</span></div>
      <p class="poznamka">Všechno je odhad z výpočtu. Nosný díl před použitím vyzkoušej.</p>
      <div class="tlacitka"><button type="button" class="tl" id="odlZrusit">Zrušit</button><button type="button" class="tl hlavni-tl" id="odlOk">Použít</button></div>`;
    document.body.append(okno);

    let ed = null;            // {id, uzel, upravuje, plochy, verze, vysledek, ram: {klic, uzel, poz, idx, R, objem, otvory, mesh}, odklad, pocita}
    let vrstvy = [], nahled = null;
    const vyplnMat = barva => new THREE.MeshBasicMaterial({ color: barva, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const matOtvor = vyplnMat(0x2ecc71), matNechat = vyplnMat(0xf39c12), matDrzi = vyplnMat(0x3498db), matSila = vyplnMat(0xe84393);
    const info = (text, lze) => {
      const prvek = t => { const x = document.createElement('span'); x.textContent = t; return x; };
      $('odlInfo').replaceChildren(...(Array.isArray(text) ? text : [text]).flatMap((t, i) => (i ? [' · '] : []).concat(Array.isArray(t) ? [prvek(t[0]), ' ', prvek(t[1])] : prvek(t))));
      $('odlOk').disabled = !lze;
    };
    const volba = jmeno => okno.querySelector(`input[name="${jmeno}"]:checked`).value, zvol = (jmeno, h) => { okno.querySelector(`input[name="${jmeno}"][value="${h}"]`).checked = true; };
    const smer = () => okno.querySelector('input[name="odlSmer"]:checked').value;
    function zPanelu() {
      const okraj = M.prectiCislo($('odlOkraj').value);
      if (!isFinite(okraj)) throw new Error('Stěna kolem otvorů: zadej číslo');
      if (okraj < 0.8 || okraj > 50) throw new Error(`Stěna kolem otvorů: ${M.mm(0.8)} až ${M.mm(50)}`);
      return M.normalizujSitUpravu({ typ: 'tvar', tuhost: +$('odlTuhost').value, okraj, smer: smer(), plochy: ed.plochy, nahoru: ed.ram ? M.osaVektoru(doDilu([0, 0, 1])) : undefined,
        zatizeni: volba('odlZat') === 'sam' ? { drzi: ed.drzi, sily: ed.sily } : undefined });
    }
    /** Směr ve světě → směr v osách dílu (jednotkový). */
    const doDilu = v => new THREE.Vector3(...v).transformDirection(M.maticeUzlu(ed.ram.uzel).clone().invert()).toArray();
    /** Zadání pro výpočet: tvar i namáhání závisí jen na poměru sil, proto se počítá s největší silou 1 kg (změna jediné síly nic nepřepočítá). */
    function proVypocet(s) {
      if (!s.zatizeni) return s;
      const nej = Math.max(...s.zatizeni.sily.map(q => q.kg));
      return M.normalizujSitUpravu(Object.assign({}, s, { zatizeni: { drzi: s.zatizeni.drzi, sily: s.zatizeni.sily.map(q => Object.assign({}, q, { kg: q.kg / nej })) } }));
    }
    /** Co ještě chybí v zadání zatížení (text), nebo null. */
    function chybiZatizeni() {
      if (!ed || volba('odlZat') !== 'sam') return null;
      if (!ed.drzi.length) return 'Označ na tělese, kde díl drží (šrouby, zeď, deska stolu).';
      return ed.sily.length ? null : 'Přidej sílu: klikni na otvor nebo plochu, kam se tlačí nebo táhne.';
    }
    /** Díry vyvrtané do odlehčeného dílu patří pod odlehčení – pak dostanou i svou stěnu. */
    const srovnany = u => M.odlehceniNavrch(u);
    const hotove = u => M.upravaSite(srovnany(u), 'tvar');

    /** Hodnoty uloženého odlehčení do panelu. */
    function doPanelu(s) {
      $('odlTuhost').value = s.tuhost; $('odlTuhostHod').textContent = M.mm(+$('odlTuhost').value, 0) + ' %';
      $('odlOkraj').value = M.mm(s.okraj, 3);
      zvol('odlSmer', s.smer);
      zvol('odlZat', s.zatizeni ? 'sam' : 'nevim');
    }
    const mistaZ = s => ({ plochy: s ? s.plochy.slice() : [], drzi: s && s.zatizeni ? s.zatizeni.drzi.slice() : [], sily: s && s.zatizeni ? s.zatizeni.sily.slice() : [] });

    // ------------------------------------------------ výsledky a úrovně
    /* ed.vysledky: klíč (těleso + nastavení) → {sit, objem}; ed.slib: rozběhlé výpočty; ed.chteny = klíč zvoleného nastavení (počítá ho
       hlavní worker, co není chtěné, fronta výpočtů zruší); ed.vedle: úrovně počítané na pozadí, klíč → {zrus}; ed.podily: postup. */
    const MAX_VYSLEDKU = 16;
    const klicVysledku = s => ed.ram.klic + JSON.stringify(proVypocet(s));
    function spocti(e, u, s, vedle = false) {
      const klic = klicVysledku(s), mam = e.vysledky.get(klic);
      if (mam) return Promise.resolve(mam);
      if (e.slib.has(klic)) return e.slib.get(klic);
      const telo = M.bezUpravy(M.obalSitUpravou(u, proVypocet(s)));
      let p;
      if (vedle) {
        const uloha = M.sitZvlast(telo, podil => { e.podily.set(klic, podil); if (ed === e) { kresliUrovne(); if (e.pocita && e.chteny === klic) infoPrubeh(podil); } });
        e.vedle.set(klic, uloha);
        p = uloha.slib;
      } else p = M.sitSkupiny(telo, () => ed === e && e.chteny === klic);
      p = p.then(sit => {
        const v = { sit, objem: Math.abs(M.objemSite(sit)) };
        e.vysledky.set(klic, v);
        if (e.vysledky.size > MAX_VYSLEDKU) e.vysledky.delete(e.vysledky.keys().next().value);
        return v;
      });
      const konec = () => { e.slib.delete(klic); e.vedle.delete(klic); e.podily.delete(klic); };
      e.slib.set(klic, p);
      p.then(konec, konec);
      return p;
    }
    /** Ukončí výpočty na pozadí, které nejsou v seznamu nech (klíče). */
    function zrusVedle(e, nech = []) { for (const [klic, uloha] of [...e.vedle]) if (!nech.includes(klic)) { e.slib.delete(klic); e.vedle.delete(klic); uloha.zrus(); } }
    const klika = () => M.app.rezim === 'nechatPlochy';
    const pripraveno = () => !!(ed && ed.ram && (ed.ram.otvory.length || ed.plochy.length || ed.drzi.length) && !klika() && !chybiZatizeni());
    const nastaveniUrovne = x => Object.assign(zPanelu(), { tuhost: x.tuhost });
    const infoPrubeh = podil => { $('odlInfo').textContent = `⏳ Počítám, kudy dílem jdou síly… ${Math.round(podil * 100)} %`; };
    const kolik = (x, jednotka) => `−${M.mm(x, x < 10 ? 1 : 0)} ${jednotka}`;
    const kila = x => `${M.mm(x, x < 10 ? 1 : 0)} kg`;
    const nejSila = s => Math.max(...s.zatizeni.sily.map(q => q.kg));
    /** Co úroveň ušetří při nastavení z Kontroly tisku: [„−12 g“, „−6 Kč“, „−29 min“, „unese 8 kg“]. */
    function uspory(v, s) {
      const n = M.nastaveniTisku(), g = V => M.udajeTisku(V, n.material, n.prumer, n.vypln).hmotnost * meritkoObjemu(), d = Math.max(0, g(ed.ram.objem) - g(v.objem));
      const out = [kolik(d, 'g')], kc = M.cenaTisku(d, n.cena), p = v.sit.odhad && v.sit.odhad.pevnost;
      if (n.cena > 0) out.push(kolik(kc, 'Kč'));
      out.push('−' + M.dobaSlovy(M.casTisku(d, n.vykon)));
      if (p && s.zatizeni.sily.length === 1) out.push('unese ' + kila(M.nosnost(p.ted, p.pruhyb, n.material).kg));
      return out;
    }
    /** Objem se počítá v osách dílu; roztažený díl má ve světě jiný. */
    const meritkoObjemu = () => M.meritkoUzlu(ed.ram.uzel).reduce((a, x) => a * Math.abs(x), 1);
    function kresliUrovne() {
      const t = +$('odlTuhost').value;
      okno.querySelectorAll('#odlUrovne button').forEach((b, i) => {
        b.setAttribute('aria-pressed', t === UROVNE[i].tuhost ? 'true' : 'false');
        let text = '', detail = [];
        if (pripraveno()) try {
          const s = nastaveniUrovne(UROVNE[i]), k = klicVysledku(s), v = ed.vysledky.get(k), podil = ed.podily.get(k) || 0;
          if (v) { text = `−${M.mm(Math.max(0, 1 - v.objem / ed.ram.objem) * 100, 0)} %`; detail = uspory(v, s); }
          else text = ed.chyby.has(k) ? 'nejde spočítat' : ed.slib.has(k) ? (podil > 0 ? `⏳ ${Math.round(podil * 100)} %` : '⏳') : ed.porovnava ? '…' : '';
        } catch (e) { /* nesmyslné číslo v panelu hlásí výpočet */ }
        b.querySelector('.odl-uspora').textContent = text;
        b.querySelector('.odl-detail').replaceChildren(...detail.map(x => { const q = document.createElement('span'); q.textContent = x; return q; }));
        b.title = detail.length ? 'Ušetřený materiál, cena a hrubý odhad času podle nastavení v Kontrole tisku' : '';
      });
      const p = $('odlPorovnat'), a = !!(ed && ed.porovnava);
      p.textContent = a ? '✕ Zastavit porovnání' : '⚖ Porovnat úrovně';
      p.disabled = !pripraveno();
    }
    /** Rozběhne nespočítané úrovně: souběžně na pozadí, bez vedlejších workerů (stránka z disku) po jedné, když neběží nic důležitějšího. */
    function dalsiUroven() {
      const e = ed;
      if (!e || !e.porovnava || !pripraveno()) { kresliUrovne(); return; }
      let zbyva = [];
      try { zbyva = UROVNE.map(nastaveniUrovne).filter(s => { const k = klicVysledku(s); return !e.vysledky.has(k) && !e.chyby.has(k); }); } catch (ch) { /* číslo v panelu není v mezích */ }
      if (!zbyva.length) { e.porovnava = false; kresliUrovne(); return; }
      const mist = M.soubeznychVypoctu();
      for (const s of zbyva) {
        const klic = klicVysledku(s);
        if (e.slib.has(klic)) continue;
        if (mist ? e.vedle.size >= mist : e.pocita || e.slib.size) break;
        if (!mist) e.chteny = klic;                      // (jinak by ho fronta zahodila jako nechtěný)
        const konec = ch => {
          if (ch && !ch.zastarale) e.chyby.add(klic);
          if (ed === e) dalsiUroven();
        };
        spocti(e, e.uzel, s, !!mist).then(() => konec(null), konec);
      }
      kresliUrovne();
    }
    function zvolTuhost(t) {
      $('odlTuhost').value = t; $('odlTuhostHod').textContent = t + ' %';
      kresliUrovne();
      prepocitej();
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
    function zhasni() { for (const v of vrstvy) { S.scena.remove(v); v.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } vrstvy = []; M.prekresli(); }
    /** Trojúhelníky označeného místa: celý otvor, nebo plocha; null = v tělese už není. */
    function trojMista(h) {
      const { poz, idx, R, jeOtvor, otvory } = ed.ram, v = M.plochaTvaru(poz, idx, 3, R, h);
      if (!v || !jeOtvor[v[0]]) return v;
      const o = otvory.find(x => x.troj.includes(v[0]));
      return o ? o.troj : null;
    }
    /** Šipka síly ve světě: u tlaku do plochy končí na ní, jinak z místa vychází. */
    function sipka(q, troj) {
      const { poz, idx, uzel, jeOtvor } = ed.ram, mat = M.maticeUzlu(uzel), o = M.obalkaSite({ poz });
      const stred = new THREE.Vector3();
      let S0 = 0;
      for (const f of troj) { const [a, b, c] = [0, 1, 2].map(j => new THREE.Vector3().fromArray(poz, idx[f * 3 + j] * 3)), w = b.clone().sub(a).cross(c.clone().sub(a)).length(); stred.addScaledVector(a.add(b).add(c), w / 3); S0 += w; }
      stred.multiplyScalar(1 / (S0 || 1)).applyMatrix4(mat);
      const d = new THREE.Vector3(...q.smer).transformDirection(mat), L = 0.35 * new THREE.Vector3(...o.max).sub(new THREE.Vector3(...o.min)).length();
      if (!jeOtvor[troj[0]] && q.smer.reduce((a, x, i) => a + x * q.normala[i], 0) < -0.05) stred.addScaledVector(d, -L);
      const g = new THREE.ArrowHelper(d, stred, L, 0xe84393, 0.28 * L, 0.14 * L);
      g.traverse(x => { x.renderOrder = 8; x.userData.prekryv = true; x.raycast = () => {}; if (x.material) { x.material.depthTest = false; x.material.transparent = true; } });
      return g;
    }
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
      const sam = volba('odlZat') === 'sam', drzi = sam ? ed.drzi.flatMap(h => trojMista(h) || []) : [], tlaci = sam ? ed.sily.map(h => trojMista(h) || []) : [], jine = new Set([...drzi, ...tlaci.flat()]);
      pridej(otvory.flatMap(o => o.troj).filter(f => !jine.has(f)), matOtvor);
      pridej(ed.plochy.flatMap(h => M.plochaTvaru(poz, idx, 3, R, h) || []).filter(f => !jine.has(f)), matNechat);
      pridej(drzi, matDrzi); pridej([...new Set(tlaci.flat())], matSila);
      tlaci.forEach((troj, i) => { if (troj.length) { const g = sipka(ed.sily[i], troj); S.scena.add(g); vrstvy.push(g); } });
      const n = otvory.length;
      $('odlOtvory').textContent = n ? `Nalezené otvory: ${n} (zeleně). Nic se jich nedotkne.` : 'Díl nemá otvory. Označ plochy, které mají zůstat.';
      $('odlPlochy').textContent = ed.plochy.length ? `Označené plochy: ${ed.plochy.length}` : 'Zatím žádná. Označ třeba stěnu, kterou díl dosedá.';
      $('odlDrziInfo').textContent = ed.drzi.length ? `Míst, kde díl drží: ${ed.drzi.length} (modře)` : 'Zatím žádné.';
      M.prekresli();
    }
    function zrusNahled() {
      if (nahled) { S.scena.remove(nahled); nahled.geometry.dispose(); if (nahled.material.userData.textura) nahled.material.userData.textura.dispose(); nahled.material.dispose(); nahled = null; }
      S.telesa.schovej(null);
      S.telesa.ukazDuchy('odlehceni', []);
      M.prekresli();
    }
    function ukazNahled() {
      zrusNahled();
      // při označování ploch je vidět těleso bez odlehčení (na něm se kliká), jinak výsledek
      const oznacuje = klika(), v = ed && (oznacuje ? ed.ram && { sit: ed.ram, novy: ed.ram.uzel, uzel: ed.uzel } : ed.vysledek);
      const mapa = !!v && !oznacuje && $('odlNahled').checked && $('odlMapa').checked && !!(v.sit.odhad && v.sit.odhad.mapa);
      $('odlLegenda').hidden = !mapa;
      if (!v || (!oznacuje && !$('odlNahled').checked)) return;
      nahled = new THREE.Mesh(M.geometrieProZobrazeni({ poz: v.sit.poz, idx: v.sit.idx }, 30), mapa ? matNamahani(v.sit.odhad, v.nastaveni) : new THREE.MeshStandardMaterial({ color: v.uzel.barva, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      nahled.matrixAutoUpdate = false;
      M.maticeUzlu(v.novy, nahled.matrix);
      nahled.matrixWorldNeedsUpdate = true;
      nahled.raycast = () => {};
      S.scena.add(nahled);
      S.telesa.schovej(ed.id);
      S.telesa.ukazDuchy('odlehceni', [M.normalizujUzel(Object.assign({}, ed.ram.uzel, { id: 'odlehceni-puvodni' }))], 'puvodni');
    }
    // ------------------------------------------------ zatížení: seznam sil
    const SMERY = [['dolů k zemi', [0, 0, -1]], ['nahoru', [0, 0, 1]], ['doleva', [-1, 0, 0]], ['doprava', [1, 0, 0]], ['dopředu k sobě', [0, -1, 0]], ['dozadu', [0, 1, 0]]];
    const stejny = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > 0.9999;
    /** Nabídka směrů pro sílu: u rovné plochy napřed kolmo, pak osy scény. [{nazev, smer (v osách dílu)}] */
    function smeryPro(q) {
      const v = trojMista(q), otvor = !!v && !!ed.ram.jeOtvor[v[0]], out = otvor ? [] : [{ nazev: 'tlačí do plochy', smer: q.normala.map(x => -x) }, { nazev: 'táhne od plochy', smer: q.normala.slice() }];
      for (const [nazev, w] of SMERY) out.push({ nazev, smer: doDilu(w) });
      if (!out.some(x => stejny(x.smer, q.smer))) out.push({ nazev: 'vlastní směr', smer: q.smer.slice() });
      return out;
    }
    function kresliSily() {
      const sam = volba('odlZat') === 'sam';
      $('odlZatizeni').hidden = !sam;
      if (!sam || !ed || !ed.ram) return;
      $('odlSily').replaceChildren(...ed.sily.map((q, i) => {
        const li = document.createElement('li'), vyb = document.createElement('select'), kg = document.createElement('input'), x = document.createElement('button'), jed = document.createElement('span'), nab = smeryPro(q);
        nab.forEach((n, j) => { const o = document.createElement('option'); o.value = j; o.textContent = n.nazev; vyb.append(o); });
        vyb.value = nab.findIndex(n => stejny(n.smer, q.smer));
        vyb.setAttribute('aria-label', 'Směr síly'); kg.setAttribute('aria-label', 'Velikost síly v kilogramech');
        kg.value = M.mm(q.kg, 2); kg.inputMode = 'decimal'; jed.textContent = 'kg';
        x.type = 'button'; x.className = 'tl ik'; x.textContent = '✕'; x.title = 'Odebrat sílu'; x.setAttribute('aria-label', 'Odebrat sílu');
        vyb.onchange = () => { ed.sily = ed.sily.map((a, j) => j === i ? Object.assign({}, a, { smer: nab[+vyb.value].smer }) : a); rozsvit(); prepocitej(); };
        kg.oninput = () => {
          const h = M.prectiCislo(kg.value), dobre = isFinite(h) && h >= 0.01 && h <= 10000;
          kg.classList.toggle('chybny', !dobre); kg.setAttribute('aria-invalid', String(!dobre));
          if (dobre) { ed.sily = ed.sily.map((a, j) => j === i ? Object.assign({}, a, { kg: h }) : a); odloz(); }
        };
        x.onclick = () => { ed.sily = ed.sily.filter((a, j) => j !== i); kresliSily(); rozsvit(); $('odlSila').focus(); prepocitej(); };
        li.append(vyb, kg, jed, x);
        return li;
      }));
      $('odlSila').disabled = ed.sily.length >= M.MAX_SIL;
      $('odlMaterial').value = M.nastaveniTisku().material;
    }

    // ------------------------------------------------ obarvení podle namáhání
    /** Barva pro hodnotu 0–1 (modrá → zelená → žlutá → červená), stejná ve scéně i v legendě. */
    const BARVY = [[0.19, 0.27, 0.78], [0.13, 0.62, 0.9], [0.2, 0.78, 0.45], [0.96, 0.84, 0.2], [0.93, 0.47, 0.13], [0.82, 0.1, 0.1]];
    /** Hodnoty mapy převedené na 0–1 (1 = nejvíc namáhané místo) a popisek nejvyšší hodnoty. */
    function namahani(odhad, s) {
      const m = odhad.mapa, N = m.vm.length, a = new Float32Array(N);
      let text = 'nejvíc';
      if (odhad.pevnost && s.zatizeni) {
        const mat = M.MATERIALY[M.nastaveniTisku().material], n = M.nosnost(odhad.pevnost.ted, 0, M.nastaveniTisku().material);
        for (let i = 0; i < N; i++) a[i] = Math.max(m.vm[i] / mat.pevnost[0], m.mezi[i] / mat.pevnost[1]) * n.kg * M.REZERVA_NOSNOSTI;
        text = `nejvíc ${M.mm(nejSila(s) / n.kg / M.REZERVA_NOSNOSTI * 100, 0)} % pevnosti`;
      } else {
        const v = Array.from(m.vm).filter(x => x > 0).sort((x, y) => y - x), nej = v[Math.floor(0.002 * v.length)] || 1;
        for (let i = 0; i < N; i++) a[i] = m.vm[i] / nej;
      }
      return { a, text };
    }
    function matNamahani(odhad, s) {
      const m = odhad.mapa, { a, text } = namahani(odhad, s), t = new THREE.Data3DTexture(Uint8Array.from(a, x => Math.round(255 * Math.min(1, x))), m.n[0], m.n[1], m.n[2]);
      t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const osy = m.osy || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      mat.userData.textura = t;
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { mMapa: { value: t }, mOd: { value: new THREE.Vector3(...m.o) }, mDelka: { value: new THREE.Vector3(...m.n.map((x, i) => x * m.h[i])) }, mOsy: { value: new THREE.Matrix3().set(...osy.flat()) }, mBarvy: { value: BARVY.map(b => new THREE.Color().setRGB(...b, THREE.SRGBColorSpace)) } });
        sh.vertexShader = 'varying vec3 vMisto;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMisto = position;');
        sh.fragmentShader = `precision highp sampler3D;\nuniform sampler3D mMapa; uniform vec3 mOd, mDelka; uniform mat3 mOsy; uniform vec3 mBarvy[${BARVY.length}]; varying vec3 vMisto;\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          { float q = texture(mMapa, (mOsy * vMisto - mOd) / mDelka).r * ${(BARVY.length - 1).toFixed(1)}; vec3 c = mBarvy[0];
            for (int i = 1; i < ${BARVY.length}; i++) c = mix(c, mBarvy[i], clamp(q - float(i - 1), 0.0, 1.0));
            diffuseColor.rgb = c; }`);
      };
      mat.customProgramCacheKey = () => 'odlehceni-namahani';
      $('odlLegendaMax').textContent = text;
      return mat;
    }
    $('odlLegenda').querySelector('i').style.background = `linear-gradient(90deg, ${BARVY.map(b => `rgb(${b.map(x => Math.round(x * 255)).join(' ')})`).join(', ')})`;

    /** Rozměry výsledku podél os dílu a o kolik je výš jeho nejnižší místo než u původního dílu (mm). */
    function rozmery(ram, novy, sit) {
      const o = M.obalkaSite(sit), k = M.meritkoUzlu(novy);
      const spodek = (poz, u) => { const e = M.maticeUzlu(u).elements; let z = Infinity; for (let i = 0; i < poz.length; i += 3) z = Math.min(z, e[2] * poz[i] + e[6] * poz[i + 1] + e[10] * poz[i + 2] + e[14]); return z; };
      return { rozmer: o.max.map((x, c) => (x - o.min[c]) * k[c]), nad: spodek(sit.poz, novy) - spodek(ram.poz, ram.uzel) };
    }
    /** Výsledek po částech (každá vlastní prvek – překládají se jednotlivě). */
    function popis(V0, V1, o, r, s) {
      const casti = [`Objem ${M.mm(V0 / 1000, 1)} → ${M.mm(V1 / 1000, 1)} cm³`, `úspora ${M.mm(Math.max(0, 1 - V1 / V0) * 100, 0)} %`];
      if (!o || o.mist < 2) casti.push('pevnost se nepočítala: díl drží jen za jedno místo. Zůstala stěna kolem něj; označ další plochy, které díl potřebuje.');
      else casti.push(`tuhost asi ${M.mm(o.tuhost, 0)} % původní`, `nejvyšší namáhání asi ${M.mm(o.namahani / 100, 2)}× původní`);
      if (o && o.pevnost && s.zatizeni) {
        const mat = M.nastaveniTisku().material, n = M.nosnost(o.pevnost.ted, o.pevnost.pruhyb, mat), n0 = M.nosnost(o.pevnost.puvodni, o.pevnost.pruhyb0, mat), nej = nejSila(s);
        casti.push([s.zatizeni.sily.length === 1 ? 'unese asi' : 'největší ze sil smí být asi', kila(n.kg)], ['před odlehčením', kila(n0.kg)], ['průhyb při zadané síle asi', `${M.mm(n.pruhyb * nej, 2)} mm`]);
        if (nej > n.kg) casti.push('⚠ zadaná síla je nad bezpečnou mezí. Zvyš tuhost, zesil díl nebo zvol pevnější materiál.');
      }
      if (o && o.previsy != null && s.smer !== 'boky') {
        if (o.previsy > 20) casti.push([s.smer === 'tisk' ? '⚠ převisy, které se odstranit nepovedlo' : 'nové převisy, které chtějí podpěry', `${M.mm(o.previsy / 100, 1)} cm²`]);
        else casti.push('nové plochy jdou vytisknout bez podpěr');
      }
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
      if (u.id !== e.id) { e.id = u.id; const x = hotove(u); e.upravuje = !!x; Object.assign(e, mistaZ(x)); e.okrajRucne = false; zrusVedle(e); if (x) doPanelu(x); else zvol('odlZat', 'nevim'); }
      e.uzel = u; e.chteny = null;
      kresliUrovne();
      info('⏳ Hledám otvory…', false);
      try {
        const ram = await nactiRam(u);
        if (!plati()) return;
        // plocha, kterou díl po pozdější změně nemá, by v seznamu jen strašila
        e.plochy = e.plochy.filter(h => { const v = M.plochaTvaru(ram.poz, ram.idx, 3, ram.R, h); return v && !ram.jeOtvor[v[0]]; });
        const pred = e.drzi.length + e.sily.length;
        e.drzi = e.drzi.filter(trojMista); e.sily = e.sily.filter(trojMista);
        const ztraceno = pred > e.drzi.length + e.sily.length;
        kresliSily(); rozsvit();
        let s;
        try { s = zPanelu(); } catch (ch) { info('⚠ ' + ch.message, false); return; }
        if (klika()) { ukazNahled(); info(M.textOdlehceni(), false); return; }
        const chybi = chybiZatizeni();
        if (chybi) { info([ztraceno ? '⚠ Označené místo už v tělese není.' : '', chybi].filter(Boolean), false); return; }
        if (!ram.otvory.length && !s.plochy.length && !s.zatizeni) { info('Klikni na „Označit plochy, které mají zůstat“ a vyber je na tělese.', false); return; }
        const klic = e.chteny = klicVysledku(s);
        if (!e.vysledky.has(klic)) {
          e.pocita = true;
          info('⏳ Počítám, kudy dílem jdou síly…', false);
        }
        // na pozadí zůstane jen to, co se ještě hodí (jiné nastavení = jiné úrovně)
        zrusVedle(e, [klic, ...(e.porovnava ? UROVNE.map(x => klicVysledku(nastaveniUrovne(x))) : [])]);
        const slib = spocti(e, u, s);
        kresliUrovne();
        const { sit, objem } = await slib, novy = M.obalSitUpravou(u, s);
        if (!plati()) return;
        e.pocita = false;
        e.vysledek = { novy, uzel: u, sit, objem, nastaveni: s, s: JSON.stringify(s) };
        ukazPopis();
        ukazNahled();
      } catch (ch) { if (plati()) { e.pocita = false; if (!ch.zastarale) info('⚠ ' + String(ch.message || ch), false); } }
      finally { if (plati()) dalsiUroven(); }
    }
    /** Text výsledku (znovu i po změně materiálu). */
    function ukazPopis() { const v = ed.vysledek, k = meritkoObjemu(); info(popis(ed.ram.objem * k, v.objem * k, v.sit.odhad, rozmery(ed.ram, v.novy, v.sit), v.nastaveni), true); }
    const odloz = (ms = 450) => { if (ed) { clearTimeout(ed.odklad); ed.verze++; ed.odklad = setTimeout(prepocitej, ms); } };

    const TL = { odlKlikat: ['nechat', '👆 Označit plochy, které mají zůstat', '✔ Hotovo – spočítat'], odlDrzi: ['drzi', '📌 Označit, kde díl drží', '✔ Hotovo – spočítat'], odlSila: ['sila', '➡ Přidat sílu', '✕ Zrušit přidání síly'] };
    function tlKlikat() {
      for (const [id, [co, klid, bezi]] of Object.entries(TL)) {
        const a = klika() && ed && ed.klika === co;
        $(id).setAttribute('aria-pressed', a ? 'true' : 'false');
        $(id).textContent = a ? bezi : klid;
      }
    }
    /** Co se právě kliká (stavový řádek i panel). */
    M.textOdlehceni = () => ({ drzi: 'Klikej na otvory a plochy, kde je díl přišroubovaný, přilepený nebo opřený. Další klik místo vrátí.', sila: 'Klikni na otvor nebo plochu, kam síla působí.' })[ed && ed.klika] || 'Klikej na plochy, které mají zůstat. Až je budeš mít všechny, klikni na Hotovo.';
    function zavri() {
      if (!ed) return;
      const e = ed;
      clearTimeout(e.odklad);
      ed = null;
      zrusVedle(e);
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
      M.vlozVysledek(r.novy, r.sit);
      // stejný tvar najde i příští otevření panelu (počítá se na 1 kg největší síly)
      if (r.nastaveni.zatizeni) M.vlozSit(M.bezUpravy(M.obalSitUpravou(r.uzel, proVypocet(r.nastaveni))), r.sit);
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
      ed = Object.assign({ id: u.id, upravuje: !!s, klika: null, verze: 0, vysledky: new Map(), slib: new Map(), vedle: new Map(), podily: new Map(), chyby: new Set(), chteny: null, porovnava: false }, mistaZ(s));
      if (s) doPanelu(s); else zvol('odlZat', 'nevim');
      kresliSily();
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
      const bod = { stred: z.point.clone().applyMatrix4(mesh.matrixWorld.clone().invert()).toArray(), normala: R.plochy[R.ktera[z.faceIndex]].n.slice() };
      if (ed.klika === 'drzi' || ed.klika === 'sila') {
        const co = ed.klika, na = h => (trojMista(h) || []).includes(z.faceIndex), sila = ed.sily.some(na), drzi = ed.drzi.some(na);
        if (co === 'drzi') {
          if (sila) { info('Na tohle místo už působí síla. Držet musí jiné.', false); return; }
          ed.drzi = drzi ? ed.drzi.filter(h => !na(h)) : ed.drzi.concat(bod);
          rozsvit(); info(M.textOdlehceni(), false);
          return;
        }
        if (drzi) { info('Tohle místo díl drží. Sílu dej jinam.', false); return; }
        ed.sily = ed.sily.concat(Object.assign(bod, { smer: jeOtvor[z.faceIndex] ? doDilu([0, 0, -1]) : bod.normala.map(x => -x), kg: ed.sily.length ? ed.sily[ed.sily.length - 1].kg : 5 }));
        M.nastavRezim(null);                            // jedno kliknutí = jedna síla; směr a velikost se doladí v panelu
        const radky = $('odlSily').querySelectorAll('select');
        if (radky.length) radky[radky.length - 1].focus();
        return;
      }
      if (jeOtvor[z.faceIndex]) { info('Tohle je otvor, ten zůstane sám.', false); return; }
      const i = R.ktera[z.faceIndex], jina = ed.plochy.filter(h => !(M.plochaTvaru(poz, idx, 3, R, h) || []).some(f => R.ktera[f] === i));
      if (jina.length < ed.plochy.length) ed.plochy = jina;
      else ed.plochy = ed.plochy.concat(bod);
      rozsvit();
      info(M.textOdlehceni(), false);
    };
    M.odlehceniStav = () => ed && { id: ed.id, upravuje: ed.upravuje, plochy: ed.plochy.length, drzi: ed.drzi.length, sil: ed.sily.length, bezi: ed.vedle.size, otvoru: ed.ram ? ed.ram.otvory.length : -1, hotovo: !!ed.vysledek, pocita: !!ed.pocita, nahled: !!nahled, porovnava: ed.porovnava, spocitano: ed.vysledky.size, odhad: ed.vysledek ? ed.vysledek.sit.odhad : null };

    for (const [id, [co]] of Object.entries(TL)) $(id).onclick = () => {
      if (!ed) return;
      const konec = klika() && ed.klika === co;
      ed.klika = konec ? null : co;
      M.nastavRezim(konec ? null : 'nechatPlochy');
    };
    $('odlMaterial').innerHTML = Object.entries(M.MATERIALY).map(([k, m]) => `<option value="${k}">${m.nazev}</option>`).join('');
    $('odlMaterial').onchange = () => { M.nastaveniTisku({ material: $('odlMaterial').value }); kresliUrovne(); if (ed && ed.vysledek) { ukazPopis(); ukazNahled(); } };
    okno.querySelectorAll('input[name="odlZat"]').forEach(r => r.addEventListener('change', () => { if (!ed) return; if (klika() && ed.klika !== 'nechat') M.nastavRezim(null); kresliSily(); rozsvit(); prepocitej(); }));
    $('odlMapa').addEventListener('change', () => { if ($('odlMapa').checked) $('odlNahled').checked = true; ukazNahled(); });
    $('odlTuhost').addEventListener('input', () => { $('odlTuhostHod').textContent = $('odlTuhost').value + ' %'; kresliUrovne(); odloz(); });
    okno.querySelectorAll('#odlUrovne button').forEach(b => { b.onclick = () => zvolTuhost(+b.dataset.tuhost); });
    $('odlPorovnat').onclick = () => {
      if (!ed) return;
      ed.porovnava = !ed.porovnava;
      if (!ed.porovnava) zrusVedle(ed, [ed.chteny]); else ed.chyby.clear();
      dalsiUroven();
    };
    $('odlOkraj').addEventListener('input', () => { if (ed) ed.okrajRucne = true; odloz(); });
    $('odlOkraj').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pouzij(); } });
    okno.querySelectorAll('input[name="odlSmer"]').forEach(r => r.addEventListener('change', () => prepocitej()));
    $('odlNahled').addEventListener('change', ukazNahled);
    $('odlOk').onclick = pouzij;
    $('odlZrusit').onclick = zavri;
    okno.addEventListener('cancel', e => { e.preventDefault(); zavri(); });
    okno.addEventListener('close', () => { if (ed) zavri(); });
    M.na('prubeh', p => {
      if (!ed || !(p.podil > 0) || !ed.chteny || ed.vedle.has(ed.chteny)) return;
      ed.podily.set(ed.chteny, p.podil);
      kresliUrovne();
      if (ed.pocita) infoPrubeh(p.podil);
    });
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
