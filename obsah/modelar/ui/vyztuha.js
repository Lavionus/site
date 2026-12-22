/* Modelář 3D – výztuha mezi stěny (Úpravy → 📐 …): klik na první stěnu, klik na druhou, panel s rozměry
   a živým náhledem. Výsledek je díl „Výztuha“ sloučený s tělesem (nebo volně vedle), jeden krok historie. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);

  M.vytvorVyztuhu = function (S) {
    const okno = document.createElement('dialog');
    okno.id = 'oknoVyztuha'; okno.className = 'okno vedle'; okno.setAttribute('aria-labelledby', 'vyzNadpis');
    okno.innerHTML = `<h2 id="vyzNadpis">📐 Výztuha mezi stěny <button type="button" class="tl tl-navod" data-navod="vyztuha" title="Názorný návod">❔ Návod</button></h2>
      <div class="radek"><label for="vyzA">Rameno na 1. stěně</label><input id="vyzA" inputmode="decimal"> mm</div>
      <div class="radek"><label for="vyzB">Rameno na 2. stěně</label><input id="vyzB" inputmode="decimal"> mm</div>
      <div class="radek"><label for="vyzT">Tloušťka</label><input id="vyzT" inputmode="decimal"> mm</div>
      <div class="radek"><label for="vyzProfil">Přepona</label><select id="vyzProfil"><option value="rovny">Rovná</option><option value="vyduty">Vydutá (lehčí)</option></select></div>
      <div class="radek"><label for="vyzPocet">Počet žeber</label><input id="vyzPocet" value="1" inputmode="numeric"></div>
      <div class="radek"><label for="vyzRoztec">Rozteč</label><input id="vyzRoztec" value="" placeholder="auto" title="Prázdné = rovnoměrně po délce koutu" inputmode="decimal"> mm</div>
      <div class="radek"><label for="vyzPosun">Posun podél koutu</label><input id="vyzPosun" value="0" inputmode="decimal"> mm</div>
      <label class="zaskrt"><input type="checkbox" id="vyzSloucit" checked> Sloučit s tělesem</label>
      <p class="poznamka" id="vyzInfo" aria-live="polite"></p>
      <div class="tlacitka"><button type="button" class="tl" id="vyzZnovu">Jiné stěny</button><button type="button" class="tl" id="vyzZrusit">Zrušit</button><button type="button" class="tl hlavni-tl" id="vyzOk">Přidat</button></div>`;
    document.body.appendChild(okno);
    let prvni = null, ed = null, vrstvy = [];            // ed = {a, b (stěny), vysledek}
    const mat = new THREE.MeshBasicMaterial({ color: 0xf39c12, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    function zhasni() { for (const m of vrstvy) { S.scena.remove(m); m.geometry.dispose(); } vrstvy = []; M.prekresli(); }

    /** Rovná stěna pod kliknutím: {id, bod, normala, body (obrys ve světě)} + zvýraznění; oblá = null. */
    function stena(zasah) {
      const sit = S.telesa.svetovaSit(zasah.id);
      if (!sit) return null;
      let p;
      try { p = M.oblastPlochy(sit, zasah.trojuhelnik); } catch (e) { return null; }
      if (!p.oblast.length) return null;
      const u = new THREE.Vector3(...p.u), v = new THREE.Vector3(...p.v), b = new THREE.Vector3(...p.bod);
      const body = p.oblast[0].map(([x, y]) => b.clone().addScaledVector(u, x).addScaledVector(v, y).toArray());
      const tvar = new THREE.Shape(p.oblast[0].map(q => new THREE.Vector2(...q)));
      for (const d of p.oblast.slice(1)) tvar.holes.push(new THREE.Path(d.map(q => new THREE.Vector2(...q))));
      const g = new THREE.ShapeGeometry(tvar);
      g.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, new THREE.Vector3(...p.normala)).setPosition(b));
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 6; m.userData.prekryv = true;
      // místo kliknutí srovnané přesně do roviny stěny
      const n = new THREE.Vector3(...p.normala), bod = zasah.bod.clone().addScaledVector(n, b.clone().sub(zasah.bod).dot(n));
      return { id: zasah.id, bod: bod.toArray(), normala: p.normala, body, mesh: m };
    }

    /** Klik v režimu vyztuha / vyztuha2 (z vyber.js). */
    M.klikVyztuha = function (zasah) {
      if (!zasah) { Dialog.info('Klikni na rovnou stěnu tělesa.'); return; }
      const u = M.najdiUzel(M.app.dok, zasah.id);
      if (!u || u.zamceno) { Dialog.chyba('Těleso je zamčené.'); return; }
      const s = stena(zasah);
      if (!s) { Dialog.info('Výztuha jde jen mezi rovné stěny.'); return; }
      if (!prvni) {
        prvni = s; vrstvy.push(s.mesh); S.scena.add(s.mesh);
        M.nastavRezim('vyztuha2');
        return;
      }
      let navrh;
      try { navrh = M.vyztuhaMeziStenami(prvni, s, {}, M.app.dok); }
      catch (e) { s.mesh.geometry.dispose(); Dialog.chyba('Výztuha: ' + e.message + '.'); return; }
      vrstvy.push(s.mesh); S.scena.add(s.mesh);
      const a = prvni;
      M.otevriPanel(okno);
      ed = { a, b: s };
      M.nastavRezim(null);
      prvni = null;
      const p = navrh.uzel.param;
      $('vyzA').value = M.mm(p.a, 2); $('vyzB').value = M.mm(p.b, 2); $('vyzT').value = M.mm(p.tloustka, 2);
      $('vyzPosun').value = '0';
      $('vyzSloucit').checked = a.id === s.id;
      $('vyzA').focus(); $('vyzA').select();
      prepocitej();
    };

    function prepocitej() {
      if (!ed) return;
      ed.vysledek = null;
      try {
        const c = (id, popis, min, max) => { const v = M.prectiCislo($(id).value); if (!isFinite(v) || v < min || v > max) throw new Error(`${popis}: číslo ${M.mm(min)} až ${M.mm(max)}`); return v; };
        const v = { a: c('vyzA', 'Rameno', 1, 1000), b: c('vyzB', 'Rameno', 1, 1000), tloustka: c('vyzT', 'Tloušťka', 0.4, 200), profil: $('vyzProfil').value,
          pocet: Math.round(c('vyzPocet', 'Počet žeber', 1, 100)), roztec: $('vyzRoztec').value.trim() ? c('vyzRoztec', 'Rozteč', 1, 1000) : 0, posun: c('vyzPosun', 'Posun', -10000, 10000) };
        // zapuštění nesmí tenkou stěnou prorazit na druhou stranu
        v.presah = Math.min(0.5, ...[ed.a, ed.b].map(s => { const u = M.najdiUzel(M.app.dok, s.id); return u ? tloustkaPod(s) * 0.5 : 0.5; }));
        const r = M.vyztuhaMeziStenami(ed.a, ed.b, v, M.app.dok);
        ed.vysledek = r.uzel;
        $('vyzInfo').textContent = (r.varovani.length ? '⚠ ' + r.varovani.join(' · ') + ' · ' : '') + `Kout: délka ${M.mm(r.delka, 1)} mm, úhel ${M.mm(r.uzel.param.uhel, 1)}°` + (v.pocet > 1 ? ` · rozteč ${M.mm(r.uzel.param.roztec, 2)} mm` : '');
      } catch (e) { $('vyzInfo').textContent = '⚠ ' + e.message; }
      $('vyzOk').disabled = !ed.vysledek;
      S.telesa.ukazDuchy('vyztuha', ed.vysledek ? [ed.vysledek] : [], 'nahled');
    }
    /** Tloušťka materiálu pod stěnou v místě kliknutí (paprsek dovnitř tělesa). */
    function tloustkaPod(s) {
      if (s.tloustka) return s.tloustka;
      const sit = S.telesa.svetovaSit(s.id), g = new THREE.BufferGeometry();
      if (!sit) return 1;
      g.setAttribute('position', new THREE.BufferAttribute(sit.poz, 3));
      const n = new THREE.Vector3(...s.normala).normalize(), ray = new THREE.Raycaster(new THREE.Vector3(...s.bod).addScaledVector(n, -1e-3), n.clone().negate());
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), z = ray.intersectObject(m, false).filter(x => x.distance > 0.01)[0];
      m.material.dispose(); g.dispose();
      return s.tloustka = z ? z.distance : 1;
    }
    function zavri() {
      const byl = ed || prvni;
      ed = null; prvni = null;
      zhasni();
      S.telesa.ukazDuchy('vyztuha', []);
      if (okno.open) okno.close();
      if (byl && (M.app.rezim === 'vyztuha' || M.app.rezim === 'vyztuha2')) M.nastavRezim(null);
    }
    function pridej() {
      prepocitej();
      if (!ed || !ed.vysledek) return;
      const sloucit = $('vyzSloucit').checked, ids = [...new Set([ed.a.id, ed.b.id])];
      if (ids.some(id => !M.najdiUzel(M.app.dok, id))) { zavri(); return; }
      const cil = M.najdiUzel(M.app.dok, ids[0]), z = M.normalizujUzel(Object.assign({}, ed.vysledek, sloucit ? { barva: cil.barva } : {}));
      let dok = M.pridejUzly(M.app.dok, [z]), vyber = z.id;
      if (sloucit) {
        const r = M.seskupUzly(dok, ids.concat(z.id), { nazev: cil.nazev, barevne: cil.druh === 'skupina' && cil.barevne });
        if (r.id) { dok = M.upravUzly(r.dok, [r.id], { barva: cil.barva }); vyber = r.id; }
      }
      zavri();
      M.zmenDokument(dok, 'Výztuha mezi stěny');
      M.nastavVyber([vyber]);
    }
    M.prepniVyztuhu = function () {
      const byl = M.app.rezim === 'vyztuha' || M.app.rezim === 'vyztuha2';
      zavri();
      if (!byl) M.nastavRezim('vyztuha');
    };
    M.vyztuhaStav = () => ({ rezim: M.app.rezim, prvni: !!prvni, panel: !!ed, vysledek: ed && ed.vysledek });

    for (const i of ['vyzA', 'vyzB', 'vyzT', 'vyzPocet', 'vyzRoztec', 'vyzPosun']) {
      $(i).addEventListener('input', prepocitej);
      $(i).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pridej(); } });
    }
    $('vyzProfil').addEventListener('change', prepocitej);
    $('vyzOk').onclick = pridej;
    $('vyzZrusit').onclick = zavri;
    $('vyzZnovu').onclick = () => { zavri(); M.nastavRezim('vyztuha'); };
    okno.addEventListener('cancel', e => { e.preventDefault(); zavri(); });
    okno.addEventListener('close', () => { if (ed) zavri(); });
    M.na('rezim', r => { if (prvni && r !== 'vyztuha2') { prvni = null; if (!ed) zhasni(); } });
    // těleso se změnilo (Zpět, posun): vybrané stěny už neplatí
    M.na('dokument', e => { if ((ed || prvni) && !(e && e.docasne)) zavri(); });
  };
})(MDL);
